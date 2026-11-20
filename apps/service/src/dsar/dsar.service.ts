// Data-subject requests, operator side (spec §6): create (fan-out rows), status, export bundle, close.
// Identifiers stay encrypted in dsar_requests.subject_enc while the request is open and are wiped on close;
// logs carry ids, apps, statuses and counts only.
import { randomUUID } from "node:crypto";
import { Inject, Injectable, Logger } from "@nestjs/common";
import type { PrivacyAppId } from "@dili-group/privacy";
import { and, arrayOverlaps, asc, eq, ne, sql } from "drizzle-orm";
import type { Config } from "../config.js";
import { Database } from "../db/database.js";
import { consentEvents, dsarAppCalls, dsarExports, dsarRequests } from "../db/schema.js";
import { badRequest, notFound, notReady } from "../http/errors.js";
import { decrypt, encrypt, type Subject, subjectKeys } from "../subject.js";
import { CONFIG } from "../tokens.js";
import { type AppStatus, type DsarType, type ExportPayload, mergeAppStatuses, mergeExports } from "./results.js";

const DAY_MS = 24 * 60 * 60 * 1000;

/** Calendar days after creation; the draft legal deadlines are in config (src/config.ts). */
export function dueAt(createdAt: Date, days: number): Date {
  return new Date(createdAt.getTime() + days * DAY_MS);
}

export const subjectContext = (requestId: string) => `dsar:${requestId}:subject`;
export const exportContext = (requestId: string, callId: string) => `dsar:${requestId}:export:${callId}`;

export interface CreateDsar {
  readonly type: DsarType;
  readonly subject: Subject;
  readonly apps?: readonly PrivacyAppId[] | undefined;
  readonly dryRun: boolean;
}

export interface DsarView {
  readonly id: string;
  readonly type: DsarType;
  readonly dry_run: boolean;
  readonly status: string;
  readonly created_at: string;
  readonly due_at: string;
  readonly closed_at: string | null;
  readonly overdue: boolean;
  /** Erase only: the subject's consent events deleted by the service (counted only on a dry run). */
  readonly consent_events_erased: number | null;
  readonly apps: readonly AppStatus[];
}

@Injectable()
export class DsarService {
  private readonly logger = new Logger("dsar");

  constructor(
    @Inject(CONFIG) private readonly config: Config,
    @Inject(Database) private readonly database: Database,
  ) {}

  /** `done` at once when no app is registered (an erase still clears the service's own consent events). */
  async create(input: CreateDsar): Promise<{ id: string; status: "pending" | "done"; due_at: string }> {
    const registry = new Map(this.config.apps.map((a) => [a.id, a]));
    const apps = input.apps ?? [...registry.keys()];
    // An app without registered endpoints cannot be asked; better a 400 now than a silent gap in the answer.
    if (apps.some((a) => !registry.has(a))) throw badRequest();
    const dryRun = input.type === "erase" && input.dryRun;
    const id = randomUUID();
    const createdAt = new Date();
    const due = dueAt(createdAt, this.config.dsarDueDays[input.type]);
    const calls = apps.flatMap((app) => (registry.get(app)?.baseUrls ?? []).map((baseUrl) => ({ requestId: id, app, baseUrl })));

    const status = calls.length === 0 ? "done" : "pending";
    const erased = await this.database.db.transaction(async (tx) => {
      let consentEventsErased: number | null = null;
      if (input.type === "erase") {
        // The service's own data about the subject: its consent events (spec §6).
        const match = arrayOverlaps(consentEvents.subjectKeys, subjectKeys(this.config.subjectSecret, input.subject));
        const rows = dryRun
          ? await tx.select({ id: consentEvents.id }).from(consentEvents).where(match)
          : await tx.delete(consentEvents).where(match).returning({ id: consentEvents.id });
        consentEventsErased = rows.length;
      }
      await tx.insert(dsarRequests).values({
        id,
        type: input.type,
        dryRun,
        apps: [...apps],
        status,
        dueAt: due,
        createdAt,
        // Kept only for the app calls (retries); with none, the identifiers are never stored.
        subjectEnc: calls.length === 0 ? null : encrypt(this.config.dataKey, subjectContext(id), JSON.stringify(input.subject)),
        consentEventsErased,
      });
      if (calls.length > 0) await tx.insert(dsarAppCalls).values(calls);
      return consentEventsErased;
    });

    this.logger.log(
      `dsar created id=${id} type=${input.type} dry_run=${dryRun} apps=${apps.join(",") || "-"} calls=${calls.length}` +
        (erased === null ? "" : ` consent_events_erased=${erased}`),
    );
    return { id, status, due_at: due.toISOString() };
  }

  async get(id: string): Promise<DsarView> {
    const request = await this.find(id);
    const calls = await this.database.db
      .select()
      .from(dsarAppCalls)
      .where(eq(dsarAppCalls.requestId, id))
      .orderBy(asc(dsarAppCalls.app), asc(dsarAppCalls.baseUrl));
    const open = request.status === "pending" || request.status === "failed";
    return {
      id: request.id,
      type: request.type,
      dry_run: request.dryRun,
      status: request.status,
      created_at: request.createdAt.toISOString(),
      due_at: request.dueAt.toISOString(),
      closed_at: request.closedAt?.toISOString() ?? null,
      overdue: open && request.dueAt.getTime() < Date.now(),
      consent_events_erased: request.consentEventsErased,
      apps: mergeAppStatuses(request.type, calls),
    };
  }

  /** Merged export bundle: only for an export request, only while it is open, once no app is still pending. */
  async exportBundle(id: string) {
    const request = await this.find(id);
    if (request.type !== "export" || request.status === "closed") throw notFound();
    if (request.status === "pending") throw notReady();
    const rows = await this.database.db
      .select({ callId: dsarExports.callId, app: dsarExports.app, payloadEnc: dsarExports.payloadEnc })
      .from(dsarExports)
      .innerJoin(dsarAppCalls, eq(dsarAppCalls.id, dsarExports.callId))
      .where(eq(dsarExports.requestId, id))
      .orderBy(asc(dsarAppCalls.app), asc(dsarAppCalls.baseUrl));
    // Written by this service and authenticated by AES-GCM, so the shape is the one the worker stored.
    const parts = rows.map((r) => ({
      app: r.app,
      payload: JSON.parse(decrypt(this.config.dataKey, exportContext(id, r.callId), r.payloadEnc)) as ExportPayload,
    }));
    const failed = await this.database.db
      .selectDistinct({ app: dsarAppCalls.app })
      .from(dsarAppCalls)
      .where(and(eq(dsarAppCalls.requestId, id), eq(dsarAppCalls.status, "failed")));
    this.logger.log(`dsar export read id=${id} apps=${new Set(parts.map((p) => p.app)).size}`);
    return {
      request_id: id,
      generated_at: new Date().toISOString(),
      apps: mergeExports(parts),
      failed_apps: failed.map((f) => f.app).sort(),
    };
  }

  /**
   * Wipes the identifiers and any export payload; the request row stays as the audit record. Idempotent.
   * An erase with a call not `done` is refused (409): it must not be silently abandoned. For lookup/export the
   * calls still `pending` are marked `abandoned` so they never look pending after the close.
   */
  async close(id: string): Promise<{ id: string; status: "closed" }> {
    await this.find(id);
    const counts = await this.database.db.transaction(async (tx) => {
      // Same lock as the worker's finish(): a result cannot land between the check and the update.
      const [request] = await tx
        .select({ type: dsarRequests.type, status: dsarRequests.status })
        .from(dsarRequests)
        .where(eq(dsarRequests.id, id))
        .for("update");
      if (request === undefined) throw notFound();
      if (request.status === "closed") return { abandoned: 0, exports: 0 };
      if (request.type === "erase") {
        const [notDone] = await tx
          .select({ id: dsarAppCalls.id })
          .from(dsarAppCalls)
          .where(and(eq(dsarAppCalls.requestId, id), ne(dsarAppCalls.status, "done")))
          .limit(1);
        if (notDone !== undefined) throw notReady();
      }
      const abandoned = await tx
        .update(dsarAppCalls)
        .set({ status: "abandoned", updatedAt: sql`now()` })
        .where(and(eq(dsarAppCalls.requestId, id), eq(dsarAppCalls.status, "pending")))
        .returning({ id: dsarAppCalls.id });
      await tx.update(dsarRequests).set({ status: "closed", closedAt: new Date(), subjectEnc: null }).where(eq(dsarRequests.id, id));
      const exports = await tx.delete(dsarExports).where(eq(dsarExports.requestId, id)).returning({ id: dsarExports.callId });
      return { abandoned: abandoned.length, exports: exports.length };
    });
    this.logger.log(`dsar closed id=${id} calls_abandoned=${counts.abandoned} exports_deleted=${counts.exports}`);
    return { id, status: "closed" };
  }

  /** Re-queues every `failed` call of an open request (fresh attempts, due now). Idempotent; 409 once closed. */
  async retry(id: string): Promise<{ id: string; status: string; requeued: number }> {
    await this.find(id);
    const out = await this.database.db.transaction(async (tx) => {
      // Same lock as close() and the worker's finish().
      const [request] = await tx.select({ status: dsarRequests.status }).from(dsarRequests).where(eq(dsarRequests.id, id)).for("update");
      if (request === undefined) throw notFound();
      if (request.status === "closed") throw notReady();
      const rows = await tx
        .update(dsarAppCalls)
        .set({ status: "pending", attempts: 0, nextAttemptAt: sql`now()`, lastErrorCode: null, updatedAt: sql`now()` })
        .where(and(eq(dsarAppCalls.requestId, id), eq(dsarAppCalls.status, "failed")))
        .returning({ id: dsarAppCalls.id });
      if (rows.length === 0) return { status: request.status, requeued: 0 };
      await tx.update(dsarRequests).set({ status: "pending" }).where(eq(dsarRequests.id, id));
      return { status: "pending", requeued: rows.length };
    });
    this.logger.log(`dsar retry id=${id} calls_requeued=${out.requeued}`);
    return { id, ...out };
  }

  private async find(id: string) {
    const [request] = await this.database.db.select().from(dsarRequests).where(eq(dsarRequests.id, id));
    if (request === undefined) throw notFound();
    return request;
  }
}
