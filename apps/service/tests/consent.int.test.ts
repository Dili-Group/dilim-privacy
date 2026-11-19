import {
  type ConsentEvent,
  createConsentClient,
  type PrivacySubject,
  PrivacyRequestError,
  signPrivacyRequest,
} from "@dili-group/privacy";
import { consentEvents } from "../src/db/schema.js";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import {
  APP_SECRETS,
  hasDb,
  logLines,
  rawPost,
  resetDb,
  signedPost,
  startService,
  testConfig,
  type TestService,
} from "./helpers.js";

const PHONE = "0912345678";

describe.skipIf(!hasDb)("consent ledger (DB)", () => {
  let svc: TestService;

  beforeAll(async () => {
    svc = await startService(testConfig());
  });
  afterAll(async () => {
    await svc?.close();
  });
  beforeEach(async () => {
    await resetDb(svc.db);
  });

  const event = (
    action: "grant" | "withdraw",
    occurredAt: string,
    subject: PrivacySubject = { phone: PHONE },
  ): ConsentEvent => ({
    subject,
    purpose: "marketing",
    action,
    source: "zalo-mini-app",
    notice_version: "2026-11-19",
    occurred_at: occurredAt,
  });

  it("grant then withdraw: the latest occurred_at wins, even when the withdraw arrives first", async () => {
    const client = createConsentClient({ baseUrl: svc.url, app: "crm", secret: APP_SECRETS.crm ?? "" });
    await client.record({ ...event("withdraw", "2026-11-19T10:05:00Z") });
    await client.record({ ...event("grant", "2026-11-19T10:00:00Z") });
    await client.record({ ...event("grant", "2026-11-19T09:00:00Z"), purpose: "ai_processing" });

    // The package client normalises "+84 …" and checks the service's answer shape.
    const result = await client.check({ phone: "+84 912 345 678" }, ["marketing", "ai_processing", "health_data"]);
    expect(result.results).toEqual({
      marketing: { granted: false },
      ai_processing: { granted: true, notice_version: "2026-11-19", at: "2026-11-19T09:00:00.000Z" },
      health_data: { granted: false },
    });

    await client.record({ ...event("grant", "2026-11-19T10:10:00Z") });
    expect((await client.check({ phone: PHONE }, ["marketing"])).results.marketing).toEqual({
      granted: true,
      notice_version: "2026-11-19",
      at: "2026-11-19T10:10:00.000Z",
    });
  });

  it("matches on any key of the subject, and never across people", async () => {
    const recorded = await signedPost(svc.url, "/v1/consents", event("grant", "2026-11-19T10:00:00Z", { phone: PHONE, email: "a@b.vn" }));
    expect(recorded.status).toBe(201);
    expect(recorded.body).toEqual({ id: expect.any(String) });

    const byEmail = await signedPost(svc.url, "/v1/consents/check", { subject: { email: "A@B.vn" }, purposes: ["marketing"] }, "disc");
    expect(byEmail).toMatchObject({ status: 200, body: { results: { marketing: { granted: true } } } });

    const other = await signedPost(svc.url, "/v1/consents/check", { subject: { phone: "0987654321" }, purposes: ["marketing"] });
    expect(other.body).toEqual({ results: { marketing: { granted: false } } });

    // A withdraw recorded under the email alone overrides the grant for a check that carries the email. A
    // phone-only check cannot know that email, so it still sees the grant (spec §2: keys match, people don't).
    await signedPost(svc.url, "/v1/consents", event("withdraw", "2026-11-19T11:00:00Z", { email: "a@b.vn" }));
    const both = await signedPost(svc.url, "/v1/consents/check", { subject: { phone: PHONE, email: "a@b.vn" }, purposes: ["marketing"] });
    expect(both.body).toEqual({ results: { marketing: { granted: false } } });
    const byPhone = await signedPost(svc.url, "/v1/consents/check", { subject: { phone: PHONE }, purposes: ["marketing"] });
    expect(byPhone.body).toMatchObject({ results: { marketing: { granted: true } } });
  });

  it("stores subject keys, never the identifiers", async () => {
    await signedPost(svc.url, "/v1/consents", event("grant", "2026-11-19T10:00:00Z", { phone: PHONE, email: "a@b.vn" }));
    const dump = JSON.stringify(await svc.db.select().from(consentEvents));
    expect(dump).not.toContain(PHONE);
    expect(dump).not.toContain("a@b.vn");
    expect(dump).toMatch(/"p:[0-9a-f]{64}","e:[0-9a-f]{64}"/);
  });

  it("rejects a replayed request with the same 401 as any auth failure", async () => {
    const body = JSON.stringify(event("grant", "2026-11-19T10:00:00Z"));
    const headers = signPrivacyRequest({ secret: APP_SECRETS.crm ?? "", app: "crm", method: "POST", path: "/v1/consents", body });
    expect((await rawPost(svc.url, "/v1/consents", body, headers)).status).toBe(201);
    expect(await rawPost(svc.url, "/v1/consents", body, headers)).toEqual({ status: 401, body: { error: "PRIVACY_AUTH" } });
    expect(await svc.db.$count(consentEvents)).toBe(1);
  });

  it("accepts the same signed check twice: a read-only route skips the replay store", async () => {
    const body = JSON.stringify({ subject: { phone: PHONE }, purposes: ["marketing"] });
    const path = "/v1/consents/check";
    const headers = signPrivacyRequest({ secret: APP_SECRETS.crm ?? "", app: "crm", method: "POST", path, body });
    expect((await rawPost(svc.url, path, body, headers)).status).toBe(200);
    expect((await rawPost(svc.url, path, body, headers)).status).toBe(200);
  });

  it("refuses a compressed body instead of inflating it before auth", async () => {
    const body = JSON.stringify(event("grant", "2026-11-19T10:00:00Z"));
    const headers = signPrivacyRequest({ secret: APP_SECRETS.crm ?? "", app: "crm", method: "POST", path: "/v1/consents", body });
    const res = await rawPost(svc.url, "/v1/consents", body, { ...headers, "Content-Encoding": "gzip" });
    expect(res).toEqual({ status: 415, body: { error: "PRIVACY_BAD_REQUEST" } });
  });

  it.each([
    ["a wrong secret", { secret: "wrong-secret-0123456789abcdef0123456", app: "crm" as const }],
    ["an app without a configured secret", { secret: "x".repeat(32), app: "sso" as const }],
  ])("rejects %s", async (_, signer) => {
    const body = JSON.stringify(event("grant", "2026-11-19T10:00:00Z"));
    const headers = signPrivacyRequest({ ...signer, method: "POST", path: "/v1/consents", body });
    expect(await rawPost(svc.url, "/v1/consents", body, headers)).toEqual({ status: 401, body: { error: "PRIVACY_AUTH" } });
  });

  it("rejects a body changed after signing, and a missing signature", async () => {
    const body = JSON.stringify(event("grant", "2026-11-19T10:00:00Z"));
    const headers = signPrivacyRequest({ secret: APP_SECRETS.crm ?? "", app: "crm", method: "POST", path: "/v1/consents", body });
    expect((await rawPost(svc.url, "/v1/consents", body.replace("grant", "withdraw"), headers)).status).toBe(401);
    expect((await rawPost(svc.url, "/v1/consents", body, {})).status).toBe(401);
  });

  it.each([
    ["an unknown purpose", { ...event("grant", "2026-11-19T10:00:00Z"), purpose: "profiling" }],
    ["a phone that does not normalise", event("grant", "2026-11-19T10:00:00Z", { phone: "12345" })],
    ["an occurred_at in the future", event("grant", new Date(Date.now() + 3_600_000).toISOString())],
    ["an occurred_at without offset", event("grant", "2026-11-19T10:00:00")],
    ["an unknown field", { ...event("grant", "2026-11-19T10:00:00Z"), note: "x" }],
  ])("answers 400 PRIVACY_BAD_REQUEST to %s, with nothing echoed", async (_, payload) => {
    expect((await signedPost(svc.url, "/v1/consents", payload)).body).toEqual({ error: "PRIVACY_BAD_REQUEST" });
  });

  it("answers 413 with the bare error body to a body over 1 MB", async () => {
    const body = JSON.stringify({ ...event("grant", "2026-11-19T10:00:00Z"), source: "x".repeat(1_100_000) });
    const headers = signPrivacyRequest({ secret: APP_SECRETS.crm ?? "", app: "crm", method: "POST", path: "/v1/consents", body });
    expect(await rawPost(svc.url, "/v1/consents", body, headers)).toEqual({ status: 413, body: { error: "PRIVACY_BAD_REQUEST" } });
  });

  it("answers 400 to malformed JSON (after the signature check) and the client sees a PrivacyRequestError", async () => {
    const body = "{not json";
    const headers = signPrivacyRequest({ secret: APP_SECRETS.crm ?? "", app: "crm", method: "POST", path: "/v1/consents", body });
    expect(await rawPost(svc.url, "/v1/consents", body, headers)).toEqual({ status: 400, body: { error: "PRIVACY_BAD_REQUEST" } });

    const client = createConsentClient({ baseUrl: svc.url, app: "crm", secret: APP_SECRETS.crm ?? "" });
    const future = new Date(Date.now() + 3_600_000).toISOString();
    await expect(client.record({ ...event("grant", future) })).rejects.toBeInstanceOf(PrivacyRequestError);
  });

  it("never logs identifiers or subject keys (last in this file)", () => {
    const logged = logLines.join("\n");
    expect(logged).toMatch(/consent recorded id=\S+ app=crm purpose=marketing/);
    for (const secret of [PHONE, "912345678", "a@b.vn", "0987654321"]) expect(logged).not.toContain(secret);
    expect(logged).not.toMatch(/[pe]:[0-9a-f]{64}/);
  });
});
