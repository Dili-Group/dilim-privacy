// What the service keeps from each app's §4 answer, and how answers of one app's several endpoints merge
// (mini-apps answers from several Workers under one app id). Only counts and actions are kept in the clear;
// exported records go to dsar_exports, encrypted.
import type { PrivacyAppId } from "@dili-group/privacy";
import { z } from "zod";
import type { DSAR_TYPES } from "../db/schema.js";

export type DsarType = (typeof DSAR_TYPES)[number];

const category = z.string().min(1).max(100);
const dataClass = z.enum(["D2", "D3"]);
const count = z.number().int().min(0);

const lookupResponse = z.object({
  app: z.string(),
  request_id: z.string(),
  found: z.boolean(),
  categories: z.array(z.object({ category, data_class: dataClass, count })),
});

const exportResponse = z.object({
  app: z.string(),
  request_id: z.string(),
  generated_at: z.iso.datetime({ offset: true }),
  categories: z.array(
    z.object({ category, data_class: dataClass, records: z.array(z.record(z.string(), z.unknown())) }),
  ),
});

const eraseResult = z.discriminatedUnion("action", [
  z.object({ category, count, action: z.enum(["deleted", "anonymized"]) }),
  z.object({ category, count, action: z.literal("retained"), legal_basis: z.string().min(1).max(500) }),
]);

const eraseResponse = z.object({
  app: z.string(),
  request_id: z.string(),
  dry_run: z.boolean(),
  results: z.array(eraseResult),
});

export interface LookupCounts {
  readonly found: boolean;
  readonly categories: readonly { category: string; data_class: "D2" | "D3"; count: number }[];
}
export interface ExportCounts {
  readonly categories: readonly { category: string; data_class: "D2" | "D3"; count: number }[];
}
export interface EraseCounts {
  readonly dry_run: boolean;
  readonly results: readonly z.output<typeof eraseResult>[];
}
export type ResultCounts = LookupCounts | ExportCounts | EraseCounts;

export interface ExportPayload {
  readonly generated_at: string;
  readonly categories: z.output<typeof exportResponse>["categories"];
}

export type ParsedAnswer =
  | { readonly ok: true; readonly counts: ResultCounts; readonly exportPayload?: ExportPayload }
  | { readonly ok: false };

/** Validates an app's 200 answer; it must name the app and request it was asked about. */
export function parseAnswer(
  type: DsarType,
  expected: { app: PrivacyAppId; requestId: string; dryRun: boolean },
  json: unknown,
): ParsedAnswer {
  const schemas = { lookup: lookupResponse, export: exportResponse, erase: eraseResponse } as const;
  const parsed = schemas[type].safeParse(json);
  if (!parsed.success) return { ok: false };
  const answer = parsed.data;
  if (answer.app !== expected.app || answer.request_id !== expected.requestId) return { ok: false };
  if ("found" in answer) return { ok: true, counts: { found: answer.found, categories: answer.categories } };
  if ("generated_at" in answer) {
    return {
      ok: true,
      counts: {
        categories: answer.categories.map((c) => ({ category: c.category, data_class: c.data_class, count: c.records.length })),
      },
      exportPayload: { generated_at: answer.generated_at, categories: answer.categories },
    };
  }
  // An app that ignored dry_run may have changed data while the operator asked for a count only: flag it.
  if (answer.dry_run !== expected.dryRun) return { ok: false };
  return { ok: true, counts: { dry_run: answer.dry_run, results: answer.results } };
}

export type CallStatus = "pending" | "done" | "failed" | "abandoned";

export interface CallRow {
  readonly app: string;
  readonly status: CallStatus;
  readonly attempts: number;
  readonly lastErrorCode: string | null;
  readonly resultCounts: ResultCounts | null;
}

export interface AppStatus {
  readonly app: string;
  readonly status: CallStatus;
  /** Endpoints called for this app (more than one for mini-apps). */
  readonly endpoints: number;
  readonly attempts: number;
  readonly last_error_code: string | null;
  readonly found?: boolean;
  readonly categories?: readonly unknown[];
  readonly results?: readonly unknown[];
}

/** One entry per app: pending while any endpoint is, failed if any failed, results of done endpoints concatenated. */
export function mergeAppStatuses(type: DsarType, calls: readonly CallRow[]): AppStatus[] {
  const byApp = new Map<string, CallRow[]>();
  for (const call of calls) byApp.set(call.app, [...(byApp.get(call.app) ?? []), call]);
  return [...byApp.entries()].map(([app, rows]) => {
    const status = mergeStatus(rows.map((r) => r.status));
    const done = rows.flatMap((r) => (r.status === "done" && r.resultCounts !== null ? [r.resultCounts] : []));
    const base = {
      app,
      status,
      endpoints: rows.length,
      attempts: Math.max(...rows.map((r) => r.attempts)),
      last_error_code: rows.find((r) => r.lastErrorCode !== null)?.lastErrorCode ?? null,
    };
    if (type === "lookup") {
      const counts = done.filter((c): c is LookupCounts => "found" in c);
      return { ...base, found: counts.some((c) => c.found), categories: counts.flatMap((c) => c.categories) };
    }
    if (type === "export") {
      const counts = done.filter((c): c is ExportCounts => !("found" in c) && "categories" in c);
      return { ...base, categories: counts.flatMap((c) => c.categories) };
    }
    return { ...base, results: done.filter((c): c is EraseCounts => "results" in c).flatMap((c) => c.results) };
  });
}

/** Pending while any call is pending, then failed if any failed (never hidden), then abandoned (closed unanswered), otherwise done. */
export function mergeStatus(statuses: readonly CallStatus[]): CallStatus {
  if (statuses.includes("pending")) return "pending";
  if (statuses.includes("failed")) return "failed";
  if (statuses.includes("abandoned")) return "abandoned";
  return "done";
}

/** Export bundle: one entry per app, the categories of its endpoints concatenated. */
export function mergeExports(
  parts: readonly { app: string; payload: ExportPayload }[],
): { app: string; generated_at: string; categories: ExportPayload["categories"] }[] {
  const byApp = new Map<string, { app: string; generated_at: string; categories: ExportPayload["categories"] }>();
  for (const { app, payload } of parts) {
    const prev = byApp.get(app);
    if (prev === undefined) {
      byApp.set(app, { app, generated_at: payload.generated_at, categories: [...payload.categories] });
      continue;
    }
    prev.categories = [...prev.categories, ...payload.categories];
    if (Date.parse(payload.generated_at) > Date.parse(prev.generated_at)) prev.generated_at = payload.generated_at;
  }
  return [...byApp.values()].sort((a, b) => a.app.localeCompare(b.app));
}
