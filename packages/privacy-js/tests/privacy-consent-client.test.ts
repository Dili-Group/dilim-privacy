import { describe, expect, it } from "vitest";
import {
  createConsentClient,
  PrivacyRequestError,
  PrivacyServiceUnavailableError,
} from "../src/consent-client.js";
import { verifyPrivacyRequest } from "../src/signing.js";

const SECRET = "test-secret-not-real";

interface Seen {
  url: string;
  body: string;
  headers: Headers;
}

/** A fake service: records the request, checks its signature and answers `reply`. */
function service(reply: (seen: Seen) => Response | Promise<Response>) {
  const calls: Seen[] = [];
  const fetchImpl: typeof fetch = async (input, init) => {
    const seen = { url: String(input), body: String(init?.body), headers: new Headers(init?.headers) };
    calls.push(seen);
    const v = verifyPrivacyRequest({
      secret: SECRET,
      method: init?.method ?? "GET",
      path: new URL(seen.url).pathname,
      rawBody: seen.body,
      headers: seen.headers,
    });
    if (!v.ok) return Response.json({ error: "PRIVACY_AUTH" }, { status: 401 });
    return reply(seen);
  };
  return { calls, fetchImpl };
}

const event = {
  subject: { phone: "+84 912 345 678" },
  purpose: "marketing",
  action: "grant",
  source: "zalo-mini-app",
  notice_version: "2026-11-19",
  occurred_at: "2026-11-19T10:00:00Z",
} as const;

describe("createConsentClient", () => {
  it("records a signed event with a normalised subject, under the base URL's path", async () => {
    const s = service(() => Response.json({ id: "c-1" }, { status: 201 }));
    const client = createConsentClient({ baseUrl: "https://privacy.test/api/", app: "mini-apps", secret: SECRET, fetch: s.fetchImpl });
    await expect(client.record(event)).resolves.toEqual({ id: "c-1" });
    expect(s.calls[0]?.url).toBe("https://privacy.test/api/v1/consents");
    expect(JSON.parse(s.calls[0]?.body ?? "")).toEqual({ ...event, subject: { phone: "0912345678" } });
    expect(s.calls[0]?.headers.get("X-DiLiM-Privacy-App")).toBe("mini-apps");
  });

  it("checks purposes and returns the state of each", async () => {
    const s = service(() =>
      Response.json({
        results: { marketing: { granted: false }, ai_processing: { granted: true, notice_version: "2026-11-19", at: "t" } },
      }),
    );
    const client = createConsentClient({ baseUrl: "https://privacy.test", app: "crm", secret: SECRET, fetch: s.fetchImpl });
    const r = await client.check({ email: " Lan@Example.VN " }, ["marketing", "ai_processing"]);
    expect(r).toEqual({
      results: { marketing: { granted: false }, ai_processing: { granted: true, notice_version: "2026-11-19", at: "t" } },
    });
    expect(s.calls[0]?.url).toBe("https://privacy.test/v1/consents/check");
    expect(JSON.parse(s.calls[0]?.body ?? "")).toEqual({
      subject: { email: "lan@example.vn" },
      purposes: ["marketing", "ai_processing"],
    });
  });

  it.each([
    ["a network error", () => Promise.reject(new TypeError("fetch failed"))],
    ["a 503", () => new Response("down", { status: 503 })],
    ["a 200 without the purpose", () => Response.json({ results: {} })],
    ["a 200 with a half-granted state", () => Response.json({ results: { marketing: { granted: true } } })],
    ["a 200 that is not JSON", () => new Response("<html>", { status: 200 })],
  ])("throws PrivacyServiceUnavailableError on %s, so the caller fails closed", async (_label, reply) => {
    const client = createConsentClient({
      baseUrl: "https://privacy.test",
      app: "crm",
      secret: SECRET,
      fetch: service(reply).fetchImpl,
    });
    await expect(client.check({ phone: "0912345678" }, ["marketing"])).rejects.toBeInstanceOf(PrivacyServiceUnavailableError);
  });

  it("times out as unavailable", async () => {
    const hang: typeof fetch = (_input, init) =>
      new Promise((_resolve, reject) => init?.signal?.addEventListener("abort", () => reject(init.signal?.reason)));
    const client = createConsentClient({ baseUrl: "https://privacy.test", app: "crm", secret: SECRET, fetch: hang, timeoutMs: 20 });
    await expect(client.check({ phone: "0912345678" }, ["marketing"])).rejects.toBeInstanceOf(PrivacyServiceUnavailableError);
  });

  it("throws PrivacyRequestError with the code on a 4xx (here: wrong secret)", async () => {
    const s = service(() => Response.json({ id: "never" }, { status: 201 }));
    const client = createConsentClient({ baseUrl: "https://privacy.test", app: "crm", secret: "wrong", fetch: s.fetchImpl });
    const err = await client.record(event).catch((e: unknown) => e);
    expect(err).toBeInstanceOf(PrivacyRequestError);
    expect(err).toMatchObject({ status: 401, code: "PRIVACY_AUTH" });
  });

  it("rejects bad input before sending anything", async () => {
    const s = service(() => Response.json({ id: "x" }, { status: 201 }));
    const client = createConsentClient({ baseUrl: "https://privacy.test", app: "crm", secret: SECRET, fetch: s.fetchImpl });
    await expect(client.record({ ...event, purpose: "ads" as never })).rejects.toThrow(TypeError);
    await expect(client.record({ ...event, subject: { phone: "12345" } })).rejects.toThrow(TypeError);
    await expect(client.check({ phone: "0912345678" }, [])).rejects.toThrow(TypeError);
    await expect(client.check({} as never, ["marketing"])).rejects.toThrow(TypeError);
    expect(s.calls).toHaveLength(0);
    expect(() => createConsentClient({ baseUrl: "https://privacy.test", app: "erp" as never, secret: SECRET })).toThrow(TypeError);
    expect(() => createConsentClient({ baseUrl: "https://privacy.test", app: "crm", secret: "" })).toThrow(TypeError);
  });
});
