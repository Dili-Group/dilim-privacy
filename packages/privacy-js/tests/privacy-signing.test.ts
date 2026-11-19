import { createHash, createHmac } from "node:crypto";
import { describe, expect, it } from "vitest";
import {
  PRIVACY_APP_HEADER,
  PRIVACY_SIGNATURE_HEADER,
  PRIVACY_TIMESTAMP_HEADER,
  signPrivacyRequest,
  verifyPrivacyRequest,
} from "../src/signing.js";

const SECRET = "test-secret-not-real";
const BODY = '{"request_id":"r-1","subject":{"phone":"0912345678"}}';
const T = 1_795_600_000;

function signed(body: string | Uint8Array = BODY) {
  return signPrivacyRequest({ secret: SECRET, app: "crm", method: "post", path: "/privacy/v1/erase", body, timestamp: T });
}

describe("signPrivacyRequest", () => {
  it("signs exactly the string of spec §3", () => {
    const bodyHash = createHash("sha256").update(BODY).digest("hex");
    const expected = createHmac("sha256", SECRET).update(`v1:${T}:POST:/privacy/v1/erase:${bodyHash}`).digest("hex");
    expect(signed()).toEqual({
      [PRIVACY_APP_HEADER]: "crm",
      [PRIVACY_TIMESTAMP_HEADER]: String(T),
      [PRIVACY_SIGNATURE_HEADER]: `v1=${expected}`,
    });
  });

  it("signs a string as UTF-8, so a string and its bytes give the same signature", () => {
    const body = '{"name":"Nguyễn Thị Hoà"}';
    expect(signed(body)).toEqual(signed(new TextEncoder().encode(body)));
  });

  it("ignores the query string and signs no body as the empty string", () => {
    const a = signPrivacyRequest({ secret: SECRET, app: "crm", method: "POST", path: "/v1/consents?x=1", timestamp: T });
    const b = signPrivacyRequest({ secret: SECRET, app: "crm", method: "POST", path: "/v1/consents", body: "", timestamp: T });
    expect(a).toEqual(b);
  });

  it("rejects an unknown app, an empty secret and a bad timestamp", () => {
    const base = { secret: SECRET, app: "crm", method: "POST", path: "/x" } as const;
    expect(() => signPrivacyRequest({ ...base, app: "erp" as never })).toThrow(TypeError);
    expect(() => signPrivacyRequest({ ...base, secret: "" })).toThrow(TypeError);
    expect(() => signPrivacyRequest({ ...base, timestamp: 1.5 })).toThrow(TypeError);
  });
});

describe("verifyPrivacyRequest", () => {
  const verify = (over: Partial<Parameters<typeof verifyPrivacyRequest>[0]> = {}) =>
    verifyPrivacyRequest({
      secret: SECRET,
      method: "POST",
      path: "/privacy/v1/erase",
      rawBody: BODY,
      headers: signed(),
      now: T + 10,
      ...over,
    });

  it("accepts its own signature and returns the app", () => {
    expect(verify()).toEqual({ ok: true, app: "crm" });
  });

  it("reads Node-style lowercase records and fetch Headers", () => {
    const lower = Object.fromEntries(Object.entries(signed()).map(([k, v]) => [k.toLowerCase(), v]));
    expect(verify({ headers: lower })).toEqual({ ok: true, app: "crm" });
    expect(verify({ headers: new Headers(signed()) })).toEqual({ ok: true, app: "crm" });
  });

  it("verifies against the raw bytes and the path without query", () => {
    expect(verify({ rawBody: new TextEncoder().encode(BODY), path: "/privacy/v1/erase?trace=1" })).toEqual({
      ok: true,
      app: "crm",
    });
  });

  it("looks the secret up by the claimed app (service side)", () => {
    expect(verify({ secret: (app) => (app === "crm" ? SECRET : undefined) })).toEqual({ ok: true, app: "crm" });
    expect(verify({ secret: () => undefined })).toEqual({ ok: false, reason: "unknown_app" });
  });

  it.each([
    ["a changed body", { rawBody: BODY.replace("r-1", "r-2") }, "bad_signature"],
    ["a re-serialised body", { rawBody: JSON.stringify(JSON.parse(BODY), null, 1) }, "bad_signature"],
    ["another path", { path: "/privacy/v1/export" }, "bad_signature"],
    ["another method", { method: "PUT" }, "bad_signature"],
    ["another secret", { secret: "other-secret" }, "bad_signature"],
    ["a clock 301 s ahead", { now: T + 301 }, "expired"],
    ["a clock 301 s behind", { now: T - 301 }, "expired"],
    ["a missing header", { headers: { [PRIVACY_APP_HEADER]: "crm", [PRIVACY_TIMESTAMP_HEADER]: String(T) } }, "missing_header"],
    ["a repeated header", { headers: { ...signed(), [PRIVACY_APP_HEADER]: ["crm", "disc"] } }, "missing_header"],
    ["an unknown app", { headers: { ...signed(), [PRIVACY_APP_HEADER]: "erp" } }, "unknown_app"],
    ["an empty secret", { secret: "" }, "unknown_app"],
    ["a non-numeric timestamp", { headers: { ...signed(), [PRIVACY_TIMESTAMP_HEADER]: "1e9" } }, "bad_timestamp"],
    ["a truncated signature", { headers: { ...signed(), [PRIVACY_SIGNATURE_HEADER]: "v1=abc" } }, "bad_signature"],
  ] as const)("rejects %s", (_label, over, reason) => {
    expect(verify(over)).toEqual({ ok: false, reason });
  });

  it("accepts skew within the tolerance, which is configurable", () => {
    expect(verify({ now: T + 300 }).ok).toBe(true);
    expect(verify({ now: T + 60, toleranceSec: 30 })).toEqual({ ok: false, reason: "expired" });
  });
});
