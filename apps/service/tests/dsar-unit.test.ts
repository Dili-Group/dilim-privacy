import { describe, expect, it } from "vitest";
import { dueAt } from "../src/dsar/dsar.service.js";
import { backoffMs } from "../src/dsar/dsar.worker.js";
import { type CallRow, mergeAppStatuses, mergeExports, parseAnswer } from "../src/dsar/results.js";

describe("dueAt", () => {
  it("adds calendar days", () => {
    const created = new Date("2026-11-19T10:00:00Z");
    expect(dueAt(created, 10).toISOString()).toBe("2026-11-29T10:00:00.000Z");
    expect(dueAt(created, 20).toISOString()).toBe("2026-12-09T10:00:00.000Z");
  });
});

describe("backoffMs", () => {
  it("doubles from 1 minute and caps at 6 hours", () => {
    expect([1, 2, 3, 4].map(backoffMs)).toEqual([60_000, 120_000, 240_000, 480_000]);
    expect(backoffMs(20)).toBe(6 * 60 * 60 * 1000);
  });
});

describe("parseAnswer", () => {
  const expected = { app: "crm" as const, requestId: "r-1", dryRun: false };

  it("keeps counts only from an export and the records apart", () => {
    const parsed = parseAnswer("export", expected, {
      app: "crm",
      request_id: "r-1",
      generated_at: "2026-11-19T10:00:00Z",
      categories: [{ category: "customer_profile", data_class: "D2", records: [{ name: "A" }, { name: "B" }] }],
    });
    expect(parsed).toEqual({
      ok: true,
      counts: { categories: [{ category: "customer_profile", data_class: "D2", count: 2 }] },
      exportPayload: {
        generated_at: "2026-11-19T10:00:00Z",
        categories: [{ category: "customer_profile", data_class: "D2", records: [{ name: "A" }, { name: "B" }] }],
      },
    });
  });

  it.each([
    ["another app", { app: "disc", request_id: "r-1", found: false, categories: [] }],
    ["another request", { app: "crm", request_id: "r-2", found: false, categories: [] }],
    ["a D4 category", { app: "crm", request_id: "r-1", found: true, categories: [{ category: "x", data_class: "D4", count: 1 }] }],
  ])("rejects a lookup answer about %s", (_, body) => {
    expect(parseAnswer("lookup", expected, body)).toEqual({ ok: false });
  });

  it("rejects an erase answer whose dry_run differs from the request, or a retained row without a legal basis", () => {
    const base = { app: "crm", request_id: "r-1" };
    expect(parseAnswer("erase", expected, { ...base, dry_run: true, results: [] })).toEqual({ ok: false });
    expect(
      parseAnswer("erase", expected, { ...base, dry_run: false, results: [{ category: "invoices", count: 1, action: "retained" }] }),
    ).toEqual({ ok: false });
    expect(
      parseAnswer("erase", expected, {
        ...base,
        dry_run: false,
        results: [{ category: "invoices", count: 1, action: "retained", legal_basis: "accounting" }],
      }),
    ).toEqual({
      ok: true,
      counts: { dry_run: false, results: [{ category: "invoices", count: 1, action: "retained", legal_basis: "accounting" }] },
    });
  });
});

describe("mergeAppStatuses", () => {
  const row = (app: string, status: CallRow["status"], resultCounts: CallRow["resultCounts"], attempts = 1): CallRow => ({
    app,
    status,
    attempts,
    lastErrorCode: status === "done" ? null : "http_500",
    resultCounts,
  });

  it("merges one app's endpoints: found = any, categories concatenated, pending wins over failed", () => {
    const merged = mergeAppStatuses("lookup", [
      row("mini-apps", "done", { found: false, categories: [] }),
      row("mini-apps", "done", { found: true, categories: [{ category: "orders", data_class: "D2", count: 2 }] }),
      row("crm", "failed", null, 3),
      row("disc", "failed", null, 2),
      row("disc", "pending", null, 1),
    ]);
    expect(merged).toEqual([
      {
        app: "mini-apps",
        status: "done",
        endpoints: 2,
        attempts: 1,
        last_error_code: null,
        found: true,
        categories: [{ category: "orders", data_class: "D2", count: 2 }],
      },
      { app: "crm", status: "failed", endpoints: 1, attempts: 3, last_error_code: "http_500", found: false, categories: [] },
      { app: "disc", status: "pending", endpoints: 2, attempts: 2, last_error_code: "http_500", found: false, categories: [] },
    ]);
  });

  it("keeps failed visible above abandoned, and reports abandoned above done", () => {
    const merged = mergeAppStatuses("lookup", [row("disc", "failed", null, 3), row("disc", "abandoned", null, 0)]);
    expect(merged.map((m) => m.status)).toEqual(["failed"]);
    expect(mergeAppStatuses("lookup", [row("crm", "done", null), row("crm", "abandoned", null, 0)]).map((m) => m.status)).toEqual([
      "abandoned",
    ]);
  });
});

describe("mergeExports", () => {
  it("concatenates one app's categories and keeps the latest generated_at", () => {
    expect(
      mergeExports([
        { app: "mini-apps", payload: { generated_at: "2026-11-19T10:00:00Z", categories: [{ category: "a", data_class: "D2", records: [] }] } },
        { app: "crm", payload: { generated_at: "2026-11-19T09:00:00Z", categories: [] } },
        { app: "mini-apps", payload: { generated_at: "2026-11-19T11:00:00Z", categories: [{ category: "b", data_class: "D3", records: [] }] } },
      ]),
    ).toEqual([
      { app: "crm", generated_at: "2026-11-19T09:00:00Z", categories: [] },
      {
        app: "mini-apps",
        generated_at: "2026-11-19T11:00:00Z",
        categories: [
          { category: "a", data_class: "D2", records: [] },
          { category: "b", data_class: "D3", records: [] },
        ],
      },
    ]);
  });
});
