// DSAR fan-out worker (spec §4, §6): an in-process interval claims due app calls with FOR UPDATE SKIP LOCKED
// (safe with several service instances), POSTs the signed §4 request, and retries with exponential backoff
// until PRIVACY_DSAR_MAX_ATTEMPTS. A request is `done` when every call is done, `failed` when none is pending
// and one failed.
import {
  Inject,
  Injectable,
  Logger,
  type OnApplicationBootstrap,
  type OnModuleDestroy,
} from "@nestjs/common";
import { type PrivacyAppId, signPrivacyRequest } from "@dili-group/privacy";
import { and, eq, inArray, lte, sql } from "drizzle-orm";
import { ReplayStore } from "../auth/replay-store.js";
import type { Config } from "../config.js";
import { Database } from "../db/database.js";
import { dsarAppCalls, dsarExports, dsarRequests } from "../db/schema.js";
import { decrypt, encrypt, type Subject, subjectSchema } from "../subject.js";
import { CONFIG } from "../tokens.js";
import { exportContext, subjectContext } from "./dsar.service.js";
import { type DsarType, type ExportPayload, mergeStatus, parseAnswer, type ResultCounts } from "./results.js";

/** Spec §4: the service waits 30 s per app call. */
export const APP_CALL_TIMEOUT_MS = 30_000;
/** A claimed call is invisible to other workers this long; longer than the timeout, so a crash only delays it. */
const LEASE_SEC = 120;
const BATCH = 10;
const BACKOFF_BASE_MS = 60_000;
const BACKOFF_MAX_MS = 6 * 60 * 60 * 1000;
/** Largest app answer read (an export of one person); a bigger one is refused instead of filling memory. */
const MAX_ANSWER_BYTES = 20 * 1024 * 1024;

/** Delay before the next try after `attempts` failed ones: 1 min, 2, 4 … capped at 6 h. */
export function backoffMs(attempts: number): number {
  return Math.min(BACKOFF_BASE_MS * 2 ** Math.max(0, attempts - 1), BACKOFF_MAX_MS);
}

type Claimed = typeof dsarAppCalls.$inferSelect;
type Outcome = { ok: true; counts: ResultCounts; exportPayload: ExportPayload | undefined } | { ok: false; code: string };

@Injectable()
export class DsarWorker implements OnApplicationBootstrap, OnModuleDestroy {
  private readonly logger = new Logger("dsar-worker");
  private timer: NodeJS.Timeout | undefined;
  private running: Promise<number> | undefined;

  constructor(
    @Inject(CONFIG) private readonly config: Config,
    @Inject(Database) private readonly database: Database,
    @Inject(ReplayStore) private readonly replay: ReplayStore,
  ) {}

  onApplicationBootstrap(): void {
    if (this.config.dsarPollMs === 0) return;
    this.timer = setInterval(() => void this.tick().catch(() => this.logger.error("tick failed")), this.config.dsarPollMs);
    this.timer.unref();
  }

  async onModuleDestroy(): Promise<void> {
    clearInterval(this.timer);
    await this.running?.catch(() => undefined);
  }

  /** One pass: prune the replay store, then process due calls. Never overlaps itself. Returns calls processed. */
  tick(): Promise<number> {
    if (this.running !== undefined) return this.running;
    this.running = this.pass().finally(() => {
      this.running = undefined;
    });
    return this.running;
  }

  private async pass(): Promise<number> {
    await this.replay.prune();
    const claimed = await this.claim();
    // allSettled: one failing call must not end the pass while the others are still in flight.
    const results = await Promise.allSettled(claimed.map((call) => this.process(call)));
    if (results.some((r) => r.status === "rejected")) this.logger.error("dsar call bookkeeping failed");
    return claimed.length;
  }

  private async claim(): Promise<Claimed[]> {
    const db = this.database.db;
    const due = db
      .select({ id: dsarAppCalls.id })
      .from(dsarAppCalls)
      .innerJoin(dsarRequests, eq(dsarRequests.id, dsarAppCalls.requestId))
      .where(
        and(
          eq(dsarAppCalls.status, "pending"),
          lte(dsarAppCalls.nextAttemptAt, sql`now()`),
          eq(dsarRequests.status, "pending"),
        ),
      )
      .orderBy(dsarAppCalls.nextAttemptAt)
      .limit(BATCH)
      .for("update", { of: dsarAppCalls, skipLocked: true });
    return db
      .update(dsarAppCalls)
      .set({
        attempts: sql`${dsarAppCalls.attempts} + 1`,
        nextAttemptAt: sql`now() + make_interval(secs => ${LEASE_SEC})`,
        updatedAt: sql`now()`,
      })
      .where(inArray(dsarAppCalls.id, due))
      .returning();
  }

  private async process(call: Claimed): Promise<void> {
    const [request] = await this.database.db
      .select({ type: dsarRequests.type, dryRun: dsarRequests.dryRun, subjectEnc: dsarRequests.subjectEnc })
      .from(dsarRequests)
      .where(eq(dsarRequests.id, call.requestId));
    if (request?.subjectEnc == null) return; // closed meanwhile: identifiers are gone, nothing to send
    let outcome: Outcome;
    try {
      const subject = subjectSchema.parse(JSON.parse(decrypt(this.config.dataKey, subjectContext(call.requestId), request.subjectEnc)));
      outcome = await this.callApp(call, call.app, request.type, request.dryRun, subject);
    } catch {
      outcome = { ok: false, code: "internal" };
    }
    await this.finish(call, outcome);
  }

  private async callApp(call: Claimed, app: PrivacyAppId, type: DsarType, dryRun: boolean, subject: Subject): Promise<Outcome> {
    const secret = this.config.appSecrets.get(app);
    if (secret === undefined) return { ok: false, code: "no_secret" };
    const base = new URL(call.baseUrl);
    const url = new URL(`${base.pathname.replace(/\/+$/, "")}/privacy/v1/${type}`, base);
    const body = JSON.stringify({ request_id: call.requestId, subject, ...(type === "erase" ? { dry_run: dryRun } : {}) });
    let res: Response;
    try {
      res = await fetch(url, {
        method: "POST",
        headers: {
          ...signPrivacyRequest({ secret, app, method: "POST", path: url.pathname, body }),
          "Content-Type": "application/json",
        },
        body,
        redirect: "error",
        signal: AbortSignal.timeout(APP_CALL_TIMEOUT_MS),
      });
    } catch (error) {
      return { ok: false, code: error instanceof Error && error.name === "TimeoutError" ? "timeout" : "network" };
    }
    if (res.status !== 200) {
      await res.body?.cancel();
      return { ok: false, code: `http_${res.status}` };
    }
    const read = await readJsonCapped(res, MAX_ANSWER_BYTES);
    if (!read.ok) return { ok: false, code: read.code };
    const parsed = parseAnswer(type, { app, requestId: call.requestId, dryRun }, read.json);
    if (!parsed.ok) return { ok: false, code: "bad_response" };
    return { ok: true, counts: parsed.counts, exportPayload: parsed.exportPayload };
  }

  private async finish(call: Claimed, outcome: Outcome): Promise<void> {
    const exhausted = !outcome.ok && call.attempts >= this.config.dsarMaxAttempts;
    const status = await this.database.db.transaction(async (tx) => {
      // Lock the request: serialises the "all calls finished?" decision across workers and against close.
      const [request] = await tx
        .select({ status: dsarRequests.status })
        .from(dsarRequests)
        .where(eq(dsarRequests.id, call.requestId))
        .for("update");
      if (request?.status !== "pending") return request?.status ?? "missing";

      // Fence on the claim: if the lease ran out and another worker re-claimed the call (attempts moved on) or
      // finished it, this late result is dropped instead of overwriting the newer state.
      const claimed = and(
        eq(dsarAppCalls.id, call.id),
        eq(dsarAppCalls.status, "pending"),
        eq(dsarAppCalls.attempts, call.attempts),
      );
      if (outcome.ok) {
        const updated = await tx
          .update(dsarAppCalls)
          .set({ status: "done", resultCounts: outcome.counts, lastErrorCode: null, updatedAt: sql`now()` })
          .where(claimed)
          .returning({ id: dsarAppCalls.id });
        if (updated.length === 0) return "stale";
        if (outcome.exportPayload !== undefined) {
          const payloadEnc = encrypt(
            this.config.dataKey,
            exportContext(call.requestId, call.id),
            JSON.stringify(outcome.exportPayload),
          );
          await tx
            .insert(dsarExports)
            .values({ callId: call.id, requestId: call.requestId, app: call.app, payloadEnc })
            .onConflictDoUpdate({ target: dsarExports.callId, set: { payloadEnc } });
        }
      } else {
        const updated = await tx
          .update(dsarAppCalls)
          .set({
            status: exhausted ? "failed" : "pending",
            lastErrorCode: outcome.code,
            nextAttemptAt: new Date(Date.now() + backoffMs(call.attempts)),
            updatedAt: sql`now()`,
          })
          .where(claimed)
          .returning({ id: dsarAppCalls.id });
        if (updated.length === 0) return "stale";
      }

      const calls = await tx
        .select({ status: dsarAppCalls.status })
        .from(dsarAppCalls)
        .where(eq(dsarAppCalls.requestId, call.requestId));
      const next = mergeStatus(calls.map((c) => c.status));
      // `abandoned` only exists on closed requests, which returned above; it cannot be a request status here.
      if (next === "pending" || next === "abandoned") return "pending";
      await tx.update(dsarRequests).set({ status: next }).where(eq(dsarRequests.id, call.requestId));
      return next;
    });

    const result = outcome.ok ? `done ${describeCounts(outcome.counts)}` : `${exhausted ? "failed" : "retry"} error=${outcome.code}`;
    this.logger.log(
      `dsar call id=${call.requestId} app=${call.app} call=${call.id} attempt=${call.attempts} ${result} request_status=${status}`,
    );
  }
}

/** Reads a JSON answer, refusing one over `max` bytes (declared or streamed) before it is buffered. */
async function readJsonCapped(
  res: Response,
  max: number,
): Promise<{ ok: true; json: unknown } | { ok: false; code: "too_large" | "bad_response" }> {
  if (Number(res.headers.get("content-length") ?? "0") > max || res.body === null) {
    await res.body?.cancel();
    return { ok: false, code: res.body === null ? "bad_response" : "too_large" };
  }
  const reader = res.body.getReader();
  const chunks: Uint8Array[] = [];
  let size = 0;
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > max) {
        await reader.cancel();
        return { ok: false, code: "too_large" };
      }
      chunks.push(value);
    }
    return { ok: true, json: JSON.parse(Buffer.concat(chunks).toString("utf8")) };
  } catch {
    return { ok: false, code: "bad_response" };
  }
}

/** Counts only, for the log: never category records. */
function describeCounts(counts: ResultCounts): string {
  if ("found" in counts) return `found=${counts.found} categories=${counts.categories.length}`;
  if ("results" in counts) return `results=${counts.results.map((r) => `${r.category}:${r.action}:${r.count}`).join(",")}`;
  return `categories=${counts.categories.map((c) => `${c.category}:${c.count}`).join(",")}`;
}
