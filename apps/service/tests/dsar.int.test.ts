import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { sql } from "drizzle-orm";
import { consentEvents, dsarAppCalls, dsarExports, dsarRequests } from "../src/db/schema.js";
import {
  ADMIN_TOKEN,
  admin,
  type FakeApp,
  type FakeHandler,
  hasDb,
  logLines,
  makeDue,
  type ReceivedCall,
  resetDb,
  signedPost,
  startFakeApp,
  startService,
  testConfig,
  type TestService,
} from "./helpers.js";

const PHONE = "0912345678";
const DAY_MS = 24 * 60 * 60 * 1000;

/** A correct §4 answer for `app`, with `n` records/rows in one category. */
function answer(app: string, call: ReceivedCall, category: string, n: number): { body: unknown } {
  const type = call.path.split("/").pop();
  const base = { app, request_id: call.body.request_id };
  if (type === "lookup") {
    return { body: { ...base, found: n > 0, categories: n > 0 ? [{ category, data_class: "D2", count: n }] : [] } };
  }
  if (type === "export") {
    const records = Array.from({ length: n }, (_, i) => ({ category, index: i, phone: call.body.subject.phone }));
    return { body: { ...base, generated_at: "2026-11-19T10:00:00Z", categories: [{ category, data_class: "D2", records }] } };
  }
  return {
    body: { ...base, dry_run: call.body.dry_run === true, results: [{ category, count: n, action: "anonymized" }] },
  };
}

/** Sorts category entries by name, for endpoints whose answers arrive in URL order. */
function sortBy(entries: readonly unknown[] | undefined): unknown[] {
  const name = (e: unknown) => (typeof e === "object" && e !== null && "category" in e ? String(e.category) : "");
  return [...(entries ?? [])].sort((a, b) => name(a).localeCompare(name(b)));
}

interface ExportBody {
  request_id: string;
  apps: { app: string; categories: { category: string; records: unknown[] }[] }[];
  failed_apps: string[];
}

describe.skipIf(!hasDb)("DSAR orchestration (DB + fake apps)", () => {
  let svc: TestService;
  let crm: FakeApp;
  let miniA: FakeApp;
  let miniB: FakeApp;
  let disc: FakeApp;
  const handlers: Record<"crm" | "miniA" | "miniB" | "disc", FakeHandler> = {
    crm: () => undefined,
    miniA: () => undefined,
    miniB: () => undefined,
    disc: () => undefined,
  };
  const fakes = () => [crm, miniA, miniB, disc];

  beforeAll(async () => {
    // crm sits under a path prefix; mini-apps has two Workers under one app id.
    crm = await startFakeApp("crm", (c, n) => handlers.crm(c, n), "/api");
    miniA = await startFakeApp("mini-apps", (c, n) => handlers.miniA(c, n));
    miniB = await startFakeApp("mini-apps", (c, n) => handlers.miniB(c, n));
    disc = await startFakeApp("disc", (c, n) => handlers.disc(c, n));
    svc = await startService(
      testConfig({
        PRIVACY_DSAR_MAX_ATTEMPTS: "3",
        PRIVACY_APPS: JSON.stringify([
          { id: "crm", base_url: crm.url },
          { id: "mini-apps", base_urls: [miniA.url, miniB.url] },
          { id: "disc", base_url: disc.url },
        ]),
      }),
    );
  });
  afterAll(async () => {
    await svc?.close();
    await Promise.all(fakes().map((f) => f?.close()));
  });
  beforeEach(async () => {
    await resetDb(svc.db);
    for (const f of fakes()) {
      f.calls.length = 0;
      f.rejected = 0;
    }
    handlers.crm = (c) => answer("crm", c, "customer_profile", 1);
    handlers.miniA = (c) => answer("mini-apps", c, "orders", 2);
    handlers.miniB = (c) => answer("mini-apps", c, "feedback", 0);
    handlers.disc = (c) => answer("disc", c, "disc_results", 1);
  });

  const create = (body: object) => admin(svc.url, "POST", "/v1/dsar", body);

  it("requires the admin bearer token", async () => {
    for (const token of ["", "wrong-token"]) {
      const res = await admin(svc.url, "POST", "/v1/dsar", { type: "lookup", subject: { phone: PHONE } }, token);
      expect(res).toEqual({ status: 401, body: { error: "PRIVACY_AUTH" } });
    }
    expect((await admin(svc.url, "GET", "/v1/dsar/00000000-0000-4000-8000-000000000000", undefined, "x")).status).toBe(401);
  });

  it("fans a lookup out to every endpoint of every registered app, signed, and merges per app", async () => {
    const created = await create({ type: "lookup", subject: { phone: "+84 912 345 678" } });
    expect(created.status).toBe(201);
    expect(created.body).toEqual({ id: expect.any(String), status: "pending", due_at: expect.any(String) });
    const due = Date.parse(created.body.due_at ?? "") - Date.now();
    expect(Math.abs(due - 10 * DAY_MS)).toBeLessThan(60_000);

    expect(await svc.worker.tick()).toBe(4);
    for (const fake of fakes()) {
      expect(fake.rejected).toBe(0);
      expect(fake.calls).toEqual([
        { path: "/privacy/v1/lookup", body: { request_id: created.body.id, subject: { phone: PHONE } } },
      ]);
    }

    const status = await admin(svc.url, "GET", `/v1/dsar/${created.body.id}`);
    expect(status.body).toMatchObject({ status: "done", overdue: false, consent_events_erased: null });
    expect(status.body.apps).toEqual([
      {
        app: "crm",
        status: "done",
        endpoints: 1,
        attempts: 1,
        last_error_code: null,
        found: true,
        categories: [{ category: "customer_profile", data_class: "D2", count: 1 }],
      },
      {
        app: "disc",
        status: "done",
        endpoints: 1,
        attempts: 1,
        last_error_code: null,
        found: true,
        categories: [{ category: "disc_results", data_class: "D2", count: 1 }],
      },
      {
        app: "mini-apps",
        status: "done",
        endpoints: 2,
        attempts: 1,
        last_error_code: null,
        found: true,
        categories: [{ category: "orders", data_class: "D2", count: 2 }],
      },
    ]);
    // Nothing left to do.
    expect(await svc.worker.tick()).toBe(0);
  });

  it("keeps the identifiers encrypted at rest", async () => {
    await create({ type: "lookup", subject: { phone: PHONE, email: "a@b.vn" }, apps: ["crm"] });
    const dump = JSON.stringify(await svc.db.execute(sql`select * from dsar_requests`));
    expect(dump).not.toContain(PHONE);
    expect(dump).not.toContain("a@b.vn");
  });

  it("retries a failed app call with backoff, then completes", async () => {
    handlers.crm = (c, attempt) => (attempt === 1 ? undefined : answer("crm", c, "customer_profile", 1));
    const { body } = await create({ type: "lookup", subject: { phone: PHONE }, apps: ["crm"] });

    await svc.worker.tick();
    let status = await admin(svc.url, "GET", `/v1/dsar/${body.id}`);
    expect(status.body.status).toBe("pending");
    expect(status.body.apps?.[0]).toMatchObject({ status: "pending", attempts: 1, last_error_code: "http_500" });
    // Not due yet: the backoff holds the call.
    expect(await svc.worker.tick()).toBe(0);

    await makeDue(svc.db);
    await svc.worker.tick();
    status = await admin(svc.url, "GET", `/v1/dsar/${body.id}`);
    expect(status.body.status).toBe("done");
    expect(status.body.apps?.[0]).toMatchObject({ status: "done", attempts: 2, last_error_code: null, found: true });
  });

  it("marks the request failed after PRIVACY_DSAR_MAX_ATTEMPTS, and a bad answer counts as a failure", async () => {
    handlers.disc = () => undefined;
    // Answers 200 but about another request: never accepted.
    handlers.crm = () => ({ body: { app: "crm", request_id: "other", found: false, categories: [] } });
    const { body } = await create({ type: "lookup", subject: { phone: PHONE }, apps: ["crm", "disc"] });
    for (let i = 0; i < 3; i++) {
      await makeDue(svc.db);
      await svc.worker.tick();
    }
    const status = await admin(svc.url, "GET", `/v1/dsar/${body.id}`);
    expect(status.body.status).toBe("failed");
    expect(status.body.apps).toEqual([
      expect.objectContaining({ app: "crm", status: "failed", attempts: 3, last_error_code: "bad_response" }),
      expect.objectContaining({ app: "disc", status: "failed", attempts: 3, last_error_code: "http_500" }),
    ]);
    await makeDue(svc.db);
    expect(await svc.worker.tick()).toBe(0);
    expect(disc.calls).toHaveLength(3);
  });

  it("merges the export bundle per app, and close wipes identifiers and exported data", async () => {
    const { body } = await create({ type: "export", subject: { phone: PHONE }, apps: ["crm", "mini-apps"] });
    expect((await admin(svc.url, "GET", `/v1/dsar/${body.id}/export`)).body).toEqual({ error: "PRIVACY_NOT_READY" });

    await svc.worker.tick();
    const status = await admin(svc.url, "GET", `/v1/dsar/${body.id}`);
    expect(status.body.status).toBe("done");
    // The two mini-apps Workers' answers are concatenated (order follows the endpoint URLs).
    expect(sortBy(status.body.apps?.find((a) => a.app === "mini-apps")?.categories)).toEqual([
      { category: "feedback", data_class: "D2", count: 0 },
      { category: "orders", data_class: "D2", count: 2 },
    ]);

    const res = await fetch(`${svc.url}/v1/dsar/${body.id}/export`, { headers: { Authorization: `Bearer ${ADMIN_TOKEN}` } });
    const bundle = (await res.json()) as ExportBody;
    expect(res.status).toBe(200);
    expect(bundle.request_id).toBe(body.id);
    expect(bundle.failed_apps).toEqual([]);
    expect(bundle.apps.map((a) => [a.app, a.categories.map((c) => `${c.category}:${c.records.length}`).sort()])).toEqual([
      ["crm", ["customer_profile:1"]],
      ["mini-apps", ["feedback:0", "orders:2"]],
    ]);
    // Exported records are stored encrypted only.
    const stored = JSON.stringify(await svc.db.select().from(dsarExports));
    expect(stored).not.toContain(PHONE);
    expect(stored).not.toContain("customer_profile");

    expect(await admin(svc.url, "POST", `/v1/dsar/${body.id}/close`)).toEqual({
      status: 200,
      body: { id: body.id, status: "closed" },
    });
    expect(await svc.db.$count(dsarExports)).toBe(0);
    const [row] = await svc.db.select().from(dsarRequests);
    expect(row).toMatchObject({ status: "closed", subjectEnc: null });
    expect(row?.closedAt).toBeInstanceOf(Date);
    expect((await admin(svc.url, "GET", `/v1/dsar/${body.id}/export`)).body).toEqual({ error: "PRIVACY_NOT_FOUND" });
    // Closing twice is fine; the status stays readable as the audit record.
    expect((await admin(svc.url, "POST", `/v1/dsar/${body.id}/close`)).status).toBe(200);
    expect((await admin(svc.url, "GET", `/v1/dsar/${body.id}`)).body).toMatchObject({ status: "closed", overdue: false });
  });

  it("erase: a dry run only counts; a real one deletes the subject's consent events and fans out", async () => {
    const consent = (subject: object, occurred: string) =>
      signedPost(svc.url, "/v1/consents", {
        subject,
        purpose: "marketing",
        action: "grant",
        source: "test",
        notice_version: "1",
        occurred_at: occurred,
      });
    await consent({ phone: PHONE }, "2026-11-19T10:00:00Z");
    await consent({ email: "a@b.vn" }, "2026-11-19T10:01:00Z");
    await consent({ phone: "0987654321" }, "2026-11-19T10:02:00Z");

    const dry = await create({ type: "erase", subject: { phone: PHONE, email: "a@b.vn" }, apps: ["crm"], dry_run: true });
    expect(Math.abs(Date.parse(dry.body.due_at ?? "") - Date.now() - 20 * DAY_MS)).toBeLessThan(60_000);
    expect(await svc.db.$count(consentEvents)).toBe(3);
    await svc.worker.tick();
    expect(crm.calls.at(-1)?.body.dry_run).toBe(true);
    expect((await admin(svc.url, "GET", `/v1/dsar/${dry.body.id}`)).body).toMatchObject({
      status: "done",
      dry_run: true,
      consent_events_erased: 2,
    });

    const real = await create({ type: "erase", subject: { phone: PHONE, email: "a@b.vn" } });
    expect(await svc.db.$count(consentEvents)).toBe(1);
    await svc.worker.tick();
    expect(crm.calls.at(-1)?.body).toEqual({
      request_id: real.body.id,
      subject: { phone: PHONE, email: "a@b.vn" },
      dry_run: false,
    });
    const status = await admin(svc.url, "GET", `/v1/dsar/${real.body.id}`);
    expect(status.body).toMatchObject({ status: "done", dry_run: false, consent_events_erased: 2 });
    expect(sortBy(status.body.apps?.find((a) => a.app === "mini-apps")?.results)).toEqual([
      { category: "feedback", count: 0, action: "anonymized" },
      { category: "orders", count: 2, action: "anonymized" },
    ]);
    const check = await signedPost(svc.url, "/v1/consents/check", { subject: { phone: PHONE }, purposes: ["marketing"] });
    expect(check.body).toEqual({ results: { marketing: { granted: false } } });
  });

  it("flags an overdue request", async () => {
    const { body } = await create({ type: "lookup", subject: { phone: PHONE }, apps: ["crm"] });
    await svc.db.execute(sql`update dsar_requests set due_at = now() - interval '1 day'`);
    expect((await admin(svc.url, "GET", `/v1/dsar/${body.id}`)).body.overdue).toBe(true);
  });

  it("does not call apps for a request closed before the worker ran", async () => {
    const { body } = await create({ type: "lookup", subject: { phone: PHONE }, apps: ["crm"] });
    await admin(svc.url, "POST", `/v1/dsar/${body.id}/close`);
    expect(await svc.worker.tick()).toBe(0);
    expect(crm.calls).toHaveLength(0);
  });

  it("close on a lookup with pending calls marks them abandoned and never calls the apps", async () => {
    const { body } = await create({ type: "lookup", subject: { phone: PHONE }, apps: ["crm", "disc"] });
    // One answered call, one still pending: only the pending one is abandoned.
    await svc.db.execute(sql`update dsar_app_calls set status = 'done', result_counts = '{"found":false,"categories":[]}' where app = 'crm'`);
    expect((await admin(svc.url, "POST", `/v1/dsar/${body.id}/close`)).body).toEqual({ id: body.id, status: "closed" });

    const statuses = await svc.db.select({ app: dsarAppCalls.app, status: dsarAppCalls.status }).from(dsarAppCalls);
    expect(statuses.sort((a, b) => a.app.localeCompare(b.app))).toEqual([
      { app: "crm", status: "done" },
      { app: "disc", status: "abandoned" },
    ]);
    const view = (await admin(svc.url, "GET", `/v1/dsar/${body.id}`)).body;
    expect(view).toMatchObject({ status: "closed", overdue: false });
    expect(view.apps?.map((a) => [a.app, a.status])).toEqual([
      ["crm", "done"],
      ["disc", "abandoned"],
    ]);
    const [row] = await svc.db.select().from(dsarRequests);
    expect(row).toMatchObject({ status: "closed", subjectEnc: null });
    expect(await svc.worker.tick()).toBe(0);
    expect(disc.calls).toHaveLength(0);
    // Repeated close stays idempotent and leaves the audit state alone.
    expect((await admin(svc.url, "POST", `/v1/dsar/${body.id}/close`)).status).toBe(200);
    expect((await svc.db.select({ status: dsarAppCalls.status }).from(dsarAppCalls)).map((c) => c.status).sort()).toEqual([
      "abandoned",
      "done",
    ]);
  });

  it("retry re-queues failed calls of an open request, is idempotent, and is refused once closed", async () => {
    const { body } = await create({ type: "erase", subject: { phone: PHONE }, apps: ["crm", "disc"] });
    expect((await admin(svc.url, "POST", `/v1/dsar/${body.id}/retry`)).body).toMatchObject({ requeued: 0, status: "pending" });
    await svc.db.execute(sql`update dsar_app_calls set status = 'done' where app = 'crm'`);
    await svc.db.execute(
      sql`update dsar_app_calls set status = 'failed', attempts = 3, last_error_code = 'http_500', next_attempt_at = now() + interval '1 day' where app = 'disc'`,
    );
    await svc.db.execute(sql`update dsar_requests set status = 'failed'`);

    expect(await admin(svc.url, "POST", `/v1/dsar/${body.id}/retry`)).toEqual({
      status: 200,
      body: { id: body.id, status: "pending", requeued: 1 },
    });
    const [call] = await svc.db.select().from(dsarAppCalls).where(sql`app = 'disc'`);
    expect(call).toMatchObject({ status: "pending", attempts: 0, lastErrorCode: null });
    expect(call?.nextAttemptAt.getTime()).toBeLessThanOrEqual(Date.now());
    expect((await svc.db.select().from(dsarRequests))[0]?.status).toBe("pending");

    // The worker picks it up again and the erase can finish and close.
    expect(await svc.worker.tick()).toBe(1);
    expect((await admin(svc.url, "GET", `/v1/dsar/${body.id}`)).body.status).toBe("done");
    expect((await admin(svc.url, "POST", `/v1/dsar/${body.id}/retry`)).body).toMatchObject({ requeued: 0, status: "done" });
    expect((await admin(svc.url, "POST", `/v1/dsar/${body.id}/close`)).status).toBe(200);
    expect(await admin(svc.url, "POST", `/v1/dsar/${body.id}/retry`)).toEqual({ status: 409, body: { error: "PRIVACY_NOT_READY" } });
    expect((await admin(svc.url, "POST", `/v1/dsar/${"0".repeat(8)}-0000-4000-8000-000000000000/retry`)).status).toBe(404);
  });

  it("close on an export keeps failed calls failed and abandons the pending ones", async () => {
    const { body } = await create({ type: "export", subject: { phone: PHONE }, apps: ["crm", "disc"] });
    // disc stays pending (not due); crm answers and stores an export payload.
    await svc.db.execute(sql`update dsar_app_calls set next_attempt_at = now() + interval '1 hour' where app = 'disc'`);
    await svc.worker.tick();
    expect(await svc.db.$count(dsarExports)).toBe(1);
    await svc.db.execute(sql`update dsar_app_calls set status = 'failed' where app = 'crm'`);
    expect((await admin(svc.url, "POST", `/v1/dsar/${body.id}/close`)).status).toBe(200);
    expect(await svc.db.$count(dsarExports)).toBe(0);
    const statuses = await svc.db.select({ app: dsarAppCalls.app, status: dsarAppCalls.status }).from(dsarAppCalls);
    expect(statuses.sort((a, b) => a.app.localeCompare(b.app))).toEqual([
      { app: "crm", status: "failed" },
      { app: "disc", status: "abandoned" },
    ]);
  });

  it("refuses to close an erase while a call is not done, and closes it once all are", async () => {
    const { body } = await create({ type: "erase", subject: { phone: PHONE }, apps: ["crm", "disc"] });
    expect(await admin(svc.url, "POST", `/v1/dsar/${body.id}/close`)).toEqual({
      status: 409,
      body: { error: "PRIVACY_NOT_READY" },
    });
    // Nothing changed: still open, identifiers kept, calls still pending for the worker.
    const [row] = await svc.db.select().from(dsarRequests);
    expect(row?.status).toBe("pending");
    expect(row?.subjectEnc).not.toBeNull();
    expect((await svc.db.select({ status: dsarAppCalls.status }).from(dsarAppCalls)).map((c) => c.status)).toEqual([
      "pending",
      "pending",
    ]);

    // A failed call is not done either: the erase stays open.
    await svc.db.execute(sql`update dsar_app_calls set status = 'done' where app = 'crm'`);
    await svc.db.execute(sql`update dsar_app_calls set status = 'failed' where app = 'disc'`);
    expect((await admin(svc.url, "POST", `/v1/dsar/${body.id}/close`)).status).toBe(409);

    await svc.db.execute(sql`update dsar_app_calls set status = 'done', next_attempt_at = now() where app = 'disc'`);
    expect((await admin(svc.url, "POST", `/v1/dsar/${body.id}/close`)).body).toEqual({ id: body.id, status: "closed" });
    expect((await admin(svc.url, "POST", `/v1/dsar/${body.id}/close`)).status).toBe(200);
  });

  it.each([
    ["an unregistered app", { type: "lookup", subject: { phone: PHONE }, apps: ["sso"] }],
    ["an unknown type", { type: "rectify", subject: { phone: PHONE } }],
    ["a bad phone", { type: "lookup", subject: { phone: "123" } }],
  ])("answers 400 to %s", async (_, payload) => {
    expect(await create(payload)).toEqual({ status: 400, body: { error: "PRIVACY_BAD_REQUEST" } });
  });

  it("answers 404 to a malformed or unknown id", async () => {
    for (const id of ["not-a-uuid", "00000000-0000-4000-8000-000000000000"]) {
      expect(await admin(svc.url, "GET", `/v1/dsar/${id}`)).toEqual({ status: 404, body: { error: "PRIVACY_NOT_FOUND" } });
    }
  });

  it("reports health", async () => {
    const res = await fetch(`${svc.url}/health`);
    expect({ status: res.status, body: await res.json() }).toEqual({ status: 200, body: { status: "ok" } });
  });

  it("two service instances never call the same endpoint twice (FOR UPDATE SKIP LOCKED)", async () => {
    const second = await startService(
      testConfig({
        PRIVACY_APPS: JSON.stringify([
          { id: "crm", base_url: crm.url },
          { id: "mini-apps", base_urls: [miniA.url, miniB.url] },
          { id: "disc", base_url: disc.url },
        ]),
      }),
    );
    try {
      for (let i = 0; i < 5; i++) await create({ type: "lookup", subject: { phone: PHONE } });
      const [a, b] = await Promise.all([svc.worker.tick(), second.worker.tick()]);
      const more = (await svc.worker.tick()) + (await second.worker.tick());
      expect((a ?? 0) + (b ?? 0) + more).toBe(20);
      for (const fake of fakes()) {
        const ids = fake.calls.map((c) => c.body.request_id);
        expect(new Set(ids).size).toBe(ids.length);
        expect(ids).toHaveLength(5);
      }
    } finally {
      await second.close();
    }
  });

  it("drops a late result when the call was re-claimed meanwhile (lease expired)", async () => {
    const { body } = await create({ type: "lookup", subject: { phone: PHONE }, apps: ["crm"] });
    handlers.crm = async (c) => {
      // Another worker re-claims the call while this answer is in flight.
      await svc.db.execute(sql`update dsar_app_calls set attempts = attempts + 1`);
      return answer("crm", c, "customer_profile", 1);
    };
    await svc.worker.tick();
    const status = await admin(svc.url, "GET", `/v1/dsar/${body.id}`);
    expect(status.body.status).toBe("pending");
    expect(status.body.apps?.[0]).toMatchObject({ status: "pending", attempts: 2, last_error_code: null });
  });

  it("with no app registered, a request is done at once and keeps no identifiers", async () => {
    const bare = await startService(testConfig());
    try {
      await signedPost(bare.url, "/v1/consents", {
        subject: { phone: PHONE },
        purpose: "marketing",
        action: "grant",
        source: "test",
        notice_version: "1",
        occurred_at: "2026-11-19T10:00:00Z",
      });
      const res = await admin(bare.url, "POST", "/v1/dsar", { type: "erase", subject: { phone: PHONE } });
      expect(res).toMatchObject({ status: 201, body: { status: "done" } });
      expect(await svc.db.$count(consentEvents)).toBe(0);
      const [row] = await svc.db.select().from(dsarRequests);
      expect(row).toMatchObject({ status: "done", subjectEnc: null, consentEventsErased: 1, apps: [] });
    } finally {
      await bare.close();
    }
  });

  it("never logs identifiers, subject keys or records (last in this file)", async () => {
    const logged = logLines.join("\n");
    expect(logged).toMatch(/dsar call id=\S+ app=crm/);
    for (const secret of [PHONE, "912345678", "a@b.vn", "0987654321"]) expect(logged).not.toContain(secret);
    expect(logged).not.toMatch(/[pe]:[0-9a-f]{64}/);
  });
});
