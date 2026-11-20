// Shared fixtures of the DB integration tests: a config, the Nest app on a random port, signed calls, and
// fake app servers that verify the service's signatures with the package, like a real app would.
import { createServer, type IncomingMessage, type Server, type ServerResponse } from "node:http";
import type { AddressInfo } from "node:net";
import { type PrivacyAppId, signPrivacyRequest, verifyPrivacyRequest } from "@dili-group/privacy";
import { Logger, type LoggerService } from "@nestjs/common";
import type { NestExpressApplication } from "@nestjs/platform-express";
import { sql } from "drizzle-orm";
import { createApp } from "../src/app.js";
import { type Config, loadConfig } from "../src/config.js";
import { Database } from "../src/db/database.js";
import { runMigrations } from "../src/db/migrations.js";
import { DsarWorker } from "../src/dsar/dsar.worker.js";

export const TEST_DATABASE_URL = process.env.TEST_DATABASE_URL;
/** Integration files skip without a database; CI sets it (.github/workflows/ci.yml). */
export const hasDb = TEST_DATABASE_URL !== undefined && TEST_DATABASE_URL !== "";

export const APP_SECRETS: Readonly<Partial<Record<PrivacyAppId, string>>> = {
  crm: "crm-test-secret-0123456789abcdef0123",
  "mini-apps": "mini-test-secret-0123456789abcdef012",
  disc: "disc-test-secret-0123456789abcdef0123",
};
export const ADMIN_TOKEN = "admin-test-token-0123456789abcdef0123";

export function testConfig(env: Record<string, string> = {}): Config {
  return loadConfig({
    DATABASE_URL: TEST_DATABASE_URL ?? "",
    PRIVACY_SUBJECT_SECRET: "subject-test-secret-0123456789abcdef",
    PRIVACY_DATA_KEY: Buffer.alloc(32, 7).toString("base64"),
    PRIVACY_ADMIN_TOKEN: ADMIN_TOKEN,
    PRIVACY_APP_SECRET_CRM: APP_SECRETS.crm ?? "",
    PRIVACY_APP_SECRET_MINI_APPS: APP_SECRETS["mini-apps"] ?? "",
    PRIVACY_APP_SECRET_DISC: APP_SECRETS.disc ?? "",
    PRIVACY_DSAR_POLL_MS: "0",
    ...env,
  });
}

export interface TestService {
  readonly app: NestExpressApplication;
  readonly url: string;
  readonly worker: DsarWorker;
  readonly db: Database["db"];
  close(): Promise<void>;
}

/** Every line the service logged in this test file, to prove no identifier ever reaches a log. */
export const logLines: string[] = [];
const capture: LoggerService = {
  log: (m: unknown) => void logLines.push(String(m)),
  warn: (m: unknown) => void logLines.push(String(m)),
  error: (m: unknown) => void logLines.push(String(m)),
};

export async function startService(config: Config): Promise<TestService> {
  Logger.overrideLogger(capture);
  const app = await createApp(config);
  await app.listen(0, "127.0.0.1");
  const { port } = app.getHttpServer().address() as AddressInfo;
  const db = app.get(Database).db;
  return { app, url: `http://127.0.0.1:${port}`, worker: app.get(DsarWorker), db, close: () => app.close() };
}

export async function resetDb(db: Database["db"]): Promise<void> {
  await runMigrations(db);
  await db.execute(sql`truncate consent_events, seen_signatures, dsar_exports, dsar_app_calls, dsar_requests cascade`);
}

/** POST signed as `app` per spec §3; returns status and parsed JSON. */
export async function signedPost(
  baseUrl: string,
  path: string,
  payload: unknown,
  app: PrivacyAppId = "crm",
  headers?: Record<string, string>,
): Promise<{ status: number; body: unknown; sent: Record<string, string> }> {
  const body = JSON.stringify(payload);
  const sent = { ...signPrivacyRequest({ secret: APP_SECRETS[app] ?? "", app, method: "POST", path, body }), ...headers };
  const res = await fetch(baseUrl + path, { method: "POST", headers: { ...sent, "Content-Type": "application/json" }, body });
  return { status: res.status, body: await res.json(), sent };
}

export async function rawPost(baseUrl: string, path: string, body: string, headers: Record<string, string>) {
  const res = await fetch(baseUrl + path, { method: "POST", headers: { ...headers, "Content-Type": "application/json" }, body });
  return { status: res.status, body: await res.json() };
}

/** Operator API answers as the tests read them (fields absent where the route does not send them). */
export interface AdminBody {
  readonly error?: string;
  readonly id?: string;
  readonly status?: string;
  readonly due_at?: string;
  readonly created_at?: string;
  readonly overdue?: boolean;
  readonly dry_run?: boolean;
  readonly consent_events_erased?: number | null;
  readonly apps?: readonly {
    app: string;
    status: string;
    endpoints: number;
    attempts: number;
    last_error_code: string | null;
    found?: boolean;
    categories?: unknown[];
    results?: unknown[];
  }[];
  readonly failed_apps?: readonly string[];
}

export async function admin(
  baseUrl: string,
  method: "GET" | "POST",
  path: string,
  payload?: unknown,
  token = ADMIN_TOKEN,
): Promise<{ status: number; body: AdminBody }> {
  const init: RequestInit = { method, headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" } };
  if (payload !== undefined) init.body = JSON.stringify(payload);
  const res = await fetch(baseUrl + path, init);
  return { status: res.status, body: (await res.json()) as AdminBody };
}

export interface ReceivedCall {
  readonly path: string;
  readonly body: { request_id: string; subject: { phone?: string; email?: string }; dry_run?: boolean };
}

/** Answers one §4 call (after the signature was verified); return undefined to answer 500. */
type FakeAnswer = { status?: number; body: unknown } | undefined;
export type FakeHandler = (call: ReceivedCall, attempt: number) => FakeAnswer | Promise<FakeAnswer>;

export interface FakeApp {
  readonly url: string;
  readonly calls: ReceivedCall[];
  /** Calls whose signature did not verify (must stay 0). */
  rejected: number;
  close(): Promise<void>;
}

export async function startFakeApp(app: PrivacyAppId, handler: FakeHandler, prefix = ""): Promise<FakeApp> {
  const state: { calls: ReceivedCall[]; rejected: number } = { calls: [], rejected: 0 };
  const server: Server = createServer((req: IncomingMessage, res: ServerResponse) => {
    const chunks: Buffer[] = [];
    req.on("data", (c: Buffer) => chunks.push(c));
    req.on("end", async () => {
      const raw = Buffer.concat(chunks);
      const verified = verifyPrivacyRequest({
        secret: APP_SECRETS[app] ?? "",
        method: req.method ?? "",
        path: req.url ?? "",
        rawBody: raw,
        headers: req.headers,
      });
      const reply = (status: number, body: unknown) => {
        res.writeHead(status, { "Content-Type": "application/json" });
        res.end(JSON.stringify(body));
      };
      if (!verified.ok || verified.app !== app) {
        state.rejected += 1;
        return reply(401, { error: "PRIVACY_AUTH" });
      }
      const call: ReceivedCall = { path: (req.url ?? "").slice(prefix.length), body: JSON.parse(raw.toString("utf8")) };
      state.calls.push(call);
      const answer = await handler(call, state.calls.length);
      if (answer === undefined) return reply(500, { error: "PRIVACY_INTERNAL" });
      reply(answer.status ?? 200, answer.body);
    });
  });
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  const { port } = server.address() as AddressInfo;
  return {
    url: `http://127.0.0.1:${port}${prefix}`,
    get calls() {
      return state.calls;
    },
    get rejected() {
      return state.rejected;
    },
    set rejected(v: number) {
      state.rejected = v;
    },
    close: () => new Promise<void>((resolve) => server.close(() => resolve())),
  };
}

/** Makes every pending call of the request due now (skips the backoff in tests). */
export async function makeDue(db: Database["db"]): Promise<void> {
  await db.execute(sql`update dsar_app_calls set next_attempt_at = now() where status = 'pending'`);
}
