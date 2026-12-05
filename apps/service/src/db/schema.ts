// Tables of the privacy service (spec/privacy-api.md §3, §5, §6). Never store a raw identifier in clear:
// consent rows carry subject keys (HMAC), a DSAR keeps its identifiers encrypted only while it is open.
import { sql } from "drizzle-orm";
import type { PrivacyAppId } from "@dili-group/privacy";
import type { ResultCounts } from "../dsar/results.js";
import { boolean, check, index, integer, jsonb, pgTable, text, timestamp, uniqueIndex, uuid } from "drizzle-orm/pg-core";

const tz = { withTimezone: true } as const;

/**
 * Append-only consent ledger. One event per call, under every subject key of the request (a person with a
 * phone and an email has two keys; a check matches on any of them). No UPDATE path; the only DELETE is a DSAR
 * erase of the subject.
 */
export const consentEvents = pgTable(
  "consent_events",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    subjectKeys: text("subject_keys").array().notNull(),
    app: text("app").$type<PrivacyAppId>().notNull(),
    purpose: text("purpose").notNull(),
    action: text("action", { enum: ["grant", "withdraw"] }).notNull(),
    source: text("source").notNull(),
    noticeVersion: text("notice_version").notNull(),
    occurredAt: timestamp("occurred_at", tz).notNull(),
    receivedAt: timestamp("received_at", tz).notNull().defaultNow(),
  },
  (t) => [
    index("consent_events_subject_keys_idx").using("gin", t.subjectKeys),
    check("consent_events_action_check", sql`${t.action} in ('grant', 'withdraw')`),
  ],
);

/** SHA-256 of every accepted app signature, kept 600 s so a captured request cannot be replayed (§3). */
export const seenSignatures = pgTable(
  "seen_signatures",
  {
    hash: text("hash").primaryKey(),
    expiresAt: timestamp("expires_at", tz).notNull(),
  },
  (t) => [index("seen_signatures_expires_at_idx").on(t.expiresAt)],
);

export const DSAR_TYPES = ["lookup", "export", "erase"] as const;
export const DSAR_STATUSES = ["pending", "done", "failed", "closed"] as const;
export const CALL_STATUSES = ["pending", "done", "failed", "abandoned"] as const;

export const dsarRequests = pgTable(
  "dsar_requests",
  {
  id: uuid("id").primaryKey().defaultRandom(),
  type: text("type", { enum: DSAR_TYPES }).notNull(),
  dryRun: boolean("dry_run").notNull().default(false),
  apps: text("apps").$type<PrivacyAppId>().array().notNull(),
  status: text("status", { enum: DSAR_STATUSES }).notNull().default("pending"),
  dueAt: timestamp("due_at", tz).notNull(),
  createdAt: timestamp("created_at", tz).notNull().defaultNow(),
  closedAt: timestamp("closed_at", tz),
  /** AES-256-GCM of the subject's identifiers JSON (`PRIVACY_DATA_KEY`), needed for retries; null once closed. */
  subjectEnc: text("subject_enc"),
  /**
   * Erase only: how many of the subject's consent events the service deleted (or would delete, dry run).
   * This count is the tombstone of the erased ledger rows — no subject key survives.
   */
  consentEventsErased: integer("consent_events_erased"),
  },
  (t) => [
    check("dsar_requests_type_check", sql`${t.type} in ('lookup', 'export', 'erase')`),
    check("dsar_requests_status_check", sql`${t.status} in ('pending', 'done', 'failed', 'closed')`),
  ],
);

/** One call per app endpoint: an app id may have several base URLs (mini-apps = several Workers). */
export const dsarAppCalls = pgTable(
  "dsar_app_calls",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    requestId: uuid("request_id")
      .notNull()
      .references(() => dsarRequests.id, { onDelete: "cascade" }),
    app: text("app").$type<PrivacyAppId>().notNull(),
    baseUrl: text("base_url").notNull(),
    status: text("status", { enum: CALL_STATUSES }).notNull().default("pending"),
    attempts: integer("attempts").notNull().default(0),
    nextAttemptAt: timestamp("next_attempt_at", tz).notNull().defaultNow(),
    lastErrorCode: text("last_error_code"),
    /** Counts and actions only (lookup categories, export record counts, erase results) — never records. */
    resultCounts: jsonb("result_counts").$type<ResultCounts>(),
    updatedAt: timestamp("updated_at", tz).notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex("dsar_app_calls_request_app_url_idx").on(t.requestId, t.app, t.baseUrl),
    index("dsar_app_calls_due_idx").on(t.nextAttemptAt).where(sql`${t.status} = 'pending'`),
    check("dsar_app_calls_status_check", sql`${t.status} in ('pending', 'done', 'failed', 'abandoned')`),
  ],
);

/** Encrypted export payload per app endpoint, deleted when the request is closed. */
export const dsarExports = pgTable(
  "dsar_exports",
  {
    callId: uuid("call_id")
      .primaryKey()
      .references(() => dsarAppCalls.id, { onDelete: "cascade" }),
    requestId: uuid("request_id")
      .notNull()
      .references(() => dsarRequests.id, { onDelete: "cascade" }),
    app: text("app").$type<PrivacyAppId>().notNull(),
    payloadEnc: text("payload_enc").notNull(),
  },
  (t) => [index("dsar_exports_request_idx").on(t.requestId)],
);
