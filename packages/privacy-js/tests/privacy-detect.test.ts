import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { detectSpans, type DetectedKind, type DetectedSpan } from "../src/detect.js";
import { maskForAI, unmask } from "../src/mask.js";
import { redactCore } from "../src/redact.js";

const BOTH = { detect: { names: true, addresses: true } } as const;

describe("maskForAI — detect (free-text names and addresses)", () => {
  it("masks names and addresses nobody passed in, with the usual tokens", () => {
    const prompt =
      "Khách Nguyễn Thị Hoà, sđt 0987654321, ở 12 Lê Lợi, Đà Nẵng. Chị Nguyễn Thị Hoà bị đau dạ dày, hỏi CoQ10.";
    const r = maskForAI(prompt, BOTH);
    expect(r.text).toBe("Khách [TÊN_1], sđt [SĐT_1], ở [ĐỊA_CHỈ_1]. Chị [TÊN_1] bị đau dạ dày, hỏi CoQ10.");
    expect(r.tokens).toEqual({ "[TÊN_1]": "Nguyễn Thị Hoà", "[SĐT_1]": "0987654321", "[ĐỊA_CHỈ_1]": "12 Lê Lợi, Đà Nẵng" });
    expect(r.kinds).toEqual(["address", "name", "phone"]);
    expect(unmask("Chào [TÊN_1], giao tới [ĐỊA_CHỈ_1].", r.tokens)).toBe("Chào Nguyễn Thị Hoà, giao tới 12 Lê Lợi, Đà Nẵng.");
  });

  it("is off unless asked: absent or all-false detect leaves free text alone", () => {
    const t = "Dạ chị Lan ơi, giao về số 12 ngõ 34 phố Huế nhé";
    expect(maskForAI(t).text).toBe(t);
    expect(maskForAI(t, { detect: {} }).text).toBe(t);
    expect(maskForAI(t, { detect: { names: false, addresses: false } }).text).toBe(t);
  });

  it("runs each heuristic on its own", () => {
    const t = "Dạ chị Lan ơi, giao về số 12 ngõ 34 phố Huế nhé";
    expect(maskForAI(t, { detect: { names: true } }).text).toBe("Dạ chị [TÊN_1] ơi, giao về số 12 ngõ 34 phố Huế nhé");
    expect(maskForAI(t, { detect: { addresses: true } }).text).toBe("Dạ chị Lan ơi, giao về [ĐỊA_CHỈ_1] nhé");
  });

  it("never overlaps fixed-shape PII, known values or existing tokens", () => {
    const r = maskForAI("[TÊN_1] gọi, anh Nguyễn Văn An ở 5 Lê Lợi, sđt 0912 345 678", {
      known: [{ kind: "address", value: "5 Lê Lợi" }],
      ...BOTH,
    });
    expect(r.text).toBe("[TÊN_1] gọi, anh [TÊN_2] ở [ĐỊA_CHỈ_1], sđt [SĐT_1]");
    expect(r.tokens["[ĐỊA_CHỈ_1]"]).toBe("5 Lê Lợi");
  });

  it("gives a detected value the token of the same known value, however it is spelled", () => {
    const r = maskForAI("Nguyễn Văn An và Nguyen Van An", { known: [{ kind: "name", value: "Nguyễn Văn An" }], ...BOTH });
    expect(r.text).toBe("[TÊN_1] và [TÊN_1]");
    const d = maskForAI("Nguyễn Văn An và Nguyen Van An", BOTH);
    expect(d.text).toBe("[TÊN_1] và [TÊN_1]");
    expect(d.tokens).toEqual({ "[TÊN_1]": "Nguyễn Văn An" });
  });

  it.each([
    ["a province on its own", "Khách ở Hà Nội hỏi phí ship."],
    ["province-level anchors only", "Kho hàng tại tỉnh Long An và thành phố Cần Thơ."],
    ["'số' as a quantity", "Em lấy số 3 hộp như lần trước nhé."],
    ["'đường' as blood sugar", "Đường huyết lúc đói là 7.2, tiểu đường type 2."],
    ["a date before a name-like word", "Ngày 15 Tháng 3 có livestream, hạn 31/12/2026."],
    ["herbal products and countries", "Hà Thủ Ô, Đinh Lăng và Hồng Sâm Hàn Quốc."],
    ["a street name after its anchor", "Cửa hàng nằm trên đường Nguyễn Huệ."],
  ])("leaves %s alone", (_label, text) => {
    expect(maskForAI(text, BOTH).text).toBe(text);
  });

  it("rejects a malformed detect option from untyped callers", () => {
    const bad = (detect: unknown) => () => maskForAI("x", { detect: detect as never });
    expect(bad(null)).toThrow(TypeError);
    expect(bad(true)).toThrow(TypeError);
    expect(bad([])).toThrow(TypeError);
    expect(bad({ name: true })).toThrow(TypeError);
    expect(bad({ names: "yes" })).toThrow(TypeError);
  });
});

/* ─────────────── measured on the synthetic corpus (spec/detect-corpus.json) ─────────────── */

interface CorpusEntity {
  readonly kind: DetectedKind;
  readonly category: string;
  readonly value: string;
}
interface CorpusCase {
  readonly text: string;
  readonly entities: readonly CorpusEntity[];
}

const corpus: { cases: CorpusCase[] } = JSON.parse(
  readFileSync(new URL("../../../spec/detect-corpus.json", import.meta.url), "utf8"),
);

function measure() {
  const byCategory = new Map<string, { total: number; covered: number; sameKind: number }>();
  let detected = 0;
  let correct = 0;
  const misses: string[] = [];
  const falsePositives: string[] = [];
  for (const c of corpus.cases) {
    const blocked = redactCore(c.text).spans.map((s) => ({ from: s.from, to: s.to }));
    const spans = detectSpans(c.text, blocked, { names: true, addresses: true });
    let cursor = 0;
    const located = c.entities.map((e) => {
      const from = c.text.indexOf(e.value, cursor);
      if (from < 0) throw new Error(`corpus: '${e.value}' not found in '${c.text}'`);
      cursor = from + e.value.length;
      return { ...e, from, to: cursor };
    });
    for (const e of located) {
      const stats = byCategory.get(e.category) ?? { total: 0, covered: 0, sameKind: 0 };
      stats.total++;
      if (covered(spans, e.from, e.to)) stats.covered++;
      else misses.push(`${e.category}: ${e.value}`);
      if (spans.some((s) => s.kind === e.kind && s.from <= e.from && e.to <= s.to)) stats.sameKind++;
      byCategory.set(e.category, stats);
    }
    for (const s of spans) {
      detected++;
      if (located.some((e) => s.from < e.to && e.from < s.to)) correct++;
      else falsePositives.push(c.text.slice(s.from, s.to));
    }
  }
  return { byCategory, precision: correct / detected, detected, misses, falsePositives };
}

/** Every character of [from, to) except spaces lies in some detected span. */
function covered(spans: readonly DetectedSpan[], from: number, to: number): boolean {
  for (let i = from; i < to; i++) if (!spans.some((s) => s.from <= i && i < s.to)) return false;
  return true;
}

describe("detect — precision and recall on the synthetic corpus", () => {
  const m = measure();
  const recall = (category: string): number => {
    const s = m.byCategory.get(category);
    return s === undefined ? Number.NaN : s.covered / s.total;
  };

  it("reports the numbers", () => {
    const rows = [...m.byCategory].map(([category, s]) => ({
      category,
      entities: s.total,
      recall: (s.covered / s.total).toFixed(3),
      recallSameKind: (s.sameKind / s.total).toFixed(3),
    }));
    console.log(
      `detect corpus: ${corpus.cases.length} cases, ${m.detected} detected spans, precision ${m.precision.toFixed(3)}`,
    );
    console.table(rows);
    console.log({ misses: m.misses, falsePositives: m.falsePositives });
    expect(rows.length).toBeGreaterThan(0);
  });

  it("recall ≥ 0.9 on names after a form of address and on numbered addresses", () => {
    expect(recall("name_with_form")).toBeGreaterThanOrEqual(0.9);
    expect(recall("address_number")).toBeGreaterThanOrEqual(0.9);
  });

  it("recall ≥ 0.85 on names starting with a family name and on two-anchor addresses", () => {
    expect(recall("name_family")).toBeGreaterThanOrEqual(0.85);
    expect(recall("address_anchors")).toBeGreaterThanOrEqual(0.85);
  });

  it("precision ≥ 0.9 (a detected span that touches no PII counts as wrong)", () => {
    expect(m.precision).toBeGreaterThanOrEqual(0.9);
  });
});
