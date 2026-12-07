// redactPII() — fixed-shape PII redaction. Ported from dilim-agent-os
// (platform/src/modules/governance/application/redact-pii.use-case.ts @ 12628f6); the only change is that
// the core takes a `render` callback so `maskForAI` can emit numbered, reversible tokens through the same
// matching loop instead of a second copy of it.
//
// FAIL-CLOSED: no branch returns the original text. Non-string input throws; a regex failure throws.
// Callers must let that abort the AI call — "send the raw text if masking failed" is exactly the leak
// this exists to prevent.
//
// Patterns match on the EXTRACTION view (invisibles stripped + NFKC, with an offset map) and the
// replacement lands on the matching range of the ORIGINAL text, so "0912<ZWSP>345678" or full-width
// digits are caught while the rest of the sentence stays byte-identical.
import { PII_PATTERNS } from "./pii-patterns.js";
import { extractionView } from "./text-invisibles.js";
import type { CapturedPiiValue, PiiKind, PiiRedactionResult } from "./types.js";

/** One redaction on the extraction view: [from, to) is the PII part (excludes a keyword kept via `$1`). */
interface Span {
  readonly kind: PiiKind;
  readonly from: number;
  readonly to: number;
  /** "[đã ẩn: …]" — the bracketed part of the rule's placeholder. */
  readonly hidden: string;
}

/** Replaces a span in the output. Receives the kind, the captured value (extraction form) and the default placeholder. */
export type SpanRenderer = (kind: PiiKind, value: string, hidden: string) => string;

export function redactPII(text: unknown): PiiRedactionResult {
  return redactCore(text).result;
}

/**
 * `redactPII` + the original value of each redaction, left to right in the redacted text. `text`,
 * `redactions` and `kinds` are byte-identical to `redactPII` (same loop).
 */
export function redactPIICapturing(
  text: unknown,
): PiiRedactionResult & { readonly captured: readonly CapturedPiiValue[] } {
  const { result, spans, view } = redactCore(text);
  return { ...result, captured: spans.map((s) => ({ kind: s.kind, value: view.slice(s.from, s.to) })) };
}

/**
 * Fill character for already-redacted ranges on the working copy (same length ⇒ offsets don't move).
 * Private Use code point that no PII pattern eats ⇒ a later pattern never re-matches a redacted range.
 */
const FILL = "\u{E000}";

export function redactCore(
  text: unknown,
  render: SpanRenderer = (_kind, _value, hidden) => hidden,
): { readonly result: PiiRedactionResult; readonly spans: readonly Span[]; readonly view: string } {
  // No coercion: `String(undefined)` is a clean "undefined" that would sail through and hide the bug.
  if (typeof text !== "string") {
    throw new TypeError(`redactPII() expects a string, got '${typeof text}'.`);
  }
  if (text === "") return { result: { text: "", redactions: 0, kinds: [] }, spans: [], view: "" };

  const view = extractionView(text);
  // #6: "BİDV", "vİb" (İ U+0130 / ı U+0131) must read as bank codes. JS `iu` folds case simply, so "İ" ≠ "i"; fold
  // both on the working copy only — one UTF-16 unit each, so every offset stays an extraction offset and the output,
  // rebuilt from the original text, keeps the characters as typed.
  let work = view.text.replace(/\u0130/g, "I").replace(/\u0131/g, "i");
  const spans: Span[] = [];
  const kinds = new Set<PiiKind>();

  // Patterns run SEQUENTIALLY (order in `PII_PATTERNS` is part of the design). Redacted ranges are
  // FILLed at equal length instead of inserting the placeholder, so offsets stay extraction offsets.
  for (const rule of PII_PATTERNS) {
    const open = rule.placeholder.indexOf("[");
    const close = rule.placeholder.lastIndexOf("]");
    work = work.replace(rule.pattern, (...args: unknown[]) => {
      const match = String(args[0]);
      // (match, group 1…n, offset, string[, named groups]) — offset is the only NUMBER argument.
      const k = args.findIndex((a) => typeof a === "number");
      const at = args[k] as number;
      const groups = args.slice(1, k) as (string | undefined)[];
      if (rule.exempt?.(match, groups, { input: String(args[k + 1]), index: at }) === true) return match;
      // `placeholder` may contain `$1` (keyword kept in front) — group 1 is the KEYWORD, not PII.
      const expand = (tpl: string): string => tpl.replace(/\$(\d)/g, (_, n: string) => groups[Number(n) - 1] ?? "");
      const prefix = open > 0 ? expand(rule.placeholder.slice(0, open)) : "";
      const suffix = close >= 0 && close < rule.placeholder.length - 1 ? expand(rule.placeholder.slice(close + 1)) : "";
      const from = at + prefix.length;
      const to = at + match.length - suffix.length;
      spans.push({ kind: rule.kind, from, to, hidden: rule.placeholder.slice(open, close + 1) });
      kinds.add(rule.kind);
      return prefix + FILL.repeat(Math.max(0, to - from)) + suffix;
    });
  }

  spans.sort((a, b) => a.from - b.from);
  // Rebuild from the ORIGINAL text: each span replaces exactly its original range.
  let out = "";
  let cursor = 0;
  for (const s of spans) {
    const [start, end] = view.toOriginal(s.from, s.to);
    const from = Math.max(start, cursor);
    out += text.slice(cursor, from) + render(s.kind, view.text.slice(s.from, s.to), s.hidden);
    cursor = Math.max(end, from);
  }
  out += text.slice(cursor);

  return { result: { text: out, redactions: spans.length, kinds: [...kinds].sort() }, spans, view: view.text };
}
