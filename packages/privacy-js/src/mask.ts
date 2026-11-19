// maskForAI() — reversible masking for text that is about to leave the company to an AI provider.
//
// One pass over the EXTRACTION view of the text (invisibles stripped, NFKC per cluster, with an offset
// map back to the original — the same view `redactPII` uses):
//   1. Fixed-shape PII (phone, email, ID, tax ID, card, bank account) via the `redactPII` pattern loop.
//      It runs FIRST so a known value can never split a phone number or an email and leave the rest raw.
//   2. KNOWN values the caller already holds (customer name, address, …) on a further-folded copy:
//      lowercase, diacritics removed, đ→d. Names and addresses have no fixed shape, but the app sending the
//      prompt knows exactly which ones are in it; folding makes "Hoà"/"Hòa"/"Hoa", "NGUYỄN-VĂN-AN" and
//      unaccented spellings all match. Over-matching here only hides more, which is the safe direction.
//   3. Opt-in (`detect`): heuristic names and addresses in free text (detect.ts), only where passes 1–2 left
//      nothing. Off by default, so existing callers get byte-identical output.
//   4. All spans are rendered at once onto the ORIGINAL text, so a later match can never land inside an
//      inserted token, and everything outside the spans stays byte-identical.
//
// Each distinct value gets a numbered token ("[TÊN_1]", "[SĐT_2]"); the same value always gets the same
// token, so the model can still tell two people apart. Token-shaped text already in the input (masked
// history fed back in) is left alone and numbering continues after it, so tokens never collide.
// `unmask` puts the originals back into the model's answer. The token map holds raw PII: keep it in
// memory for the request, never log or store it.
//
// FAIL-CLOSED like `redactPII`: non-string input throws; let it abort the AI call.
import { detectSpans, type DetectOptions } from "./detect.js";
import { normalizePhone } from "./phone.js";
import { redactCore } from "./redact.js";
import { extractionView } from "./text-invisibles.js";
import type { PiiKind } from "./types.js";

export type KnownKind = "name" | "address" | "other";

export interface KnownValue {
  readonly kind: KnownKind;
  /** Nullable so DB rows can be passed straight in; values shorter than 2 letters/digits are ignored. */
  readonly value: string | null | undefined;
}

export interface MaskOptions {
  readonly known?: readonly KnownValue[];
  /** Heuristic detection of names/addresses the caller did not pass in (spec §8). Off when absent. */
  readonly detect?: DetectOptions;
}

export interface MaskResult {
  /** Masked text — the only thing that may be sent to the provider. */
  readonly text: string;
  /** token ⇒ original value. Raw PII: request-scoped memory only. */
  readonly tokens: Readonly<Record<string, string>>;
  /** Number of replaced occurrences. */
  readonly redactions: number;
  /** Kinds that occurred, sorted. */
  readonly kinds: readonly (PiiKind | KnownKind)[];
}

const LABELS: Readonly<Record<PiiKind | KnownKind, string>> = {
  phone: "SĐT",
  email: "EMAIL",
  "national-id": "CCCD",
  "tax-id": "MST",
  "bank-card": "THẺ",
  "bank-account": "STK",
  name: "TÊN",
  address: "ĐỊA_CHỈ",
  other: "ẨN",
};

const TOKEN_RE = /\[([\p{Lu}_]+)_(\d+)\]/gu;
/**
 * Anything that is not a letter/digit — or nothing at all — may sit between the words of a known value:
 * "Nguyễn-Văn-An", "12 Lê Lợi, Đà Nẵng" vs "12 Lê Lợi Đà Nẵng", and "Nguyễn<ZWSP>Văn" whose only
 * separator was an invisible character the extraction view dropped. Over-matching only hides more.
 */
const SEPARATORS = String.raw`[^\p{L}\p{N}]*`;

/** A span on the extraction view, [from, to). */
interface Span {
  readonly from: number;
  readonly to: number;
  readonly kind: PiiKind | KnownKind;
  /** Identity of the value: same key ⇒ same token. */
  readonly key: string;
  /** What `unmask` restores. */
  readonly original: string;
}

export function maskForAI(text: unknown, options: MaskOptions = {}): MaskResult {
  if (typeof text !== "string") {
    throw new TypeError(`maskForAI() expects a string, got '${typeof text}'.`);
  }

  const view = extractionView(text);
  const spans: Span[] = [];
  const blocked: { from: number; to: number }[] = [];

  // Tokens already present (masked history): never matched into, numbering continues after them.
  // Numbers longer than 6 digits are blocked but don't move the counter: no real prompt holds a million
  // tokens, and following "[SĐT_99999999999999999999999]" would produce "[SĐT_1e+23]", which unmask can't match.
  const counters = new Map<string, number>();
  for (const m of view.text.matchAll(TOKEN_RE)) {
    const label = m[1] as string;
    const digits = m[2] as string;
    if (digits.length <= 6) counters.set(label, Math.max(counters.get(label) ?? 0, Number(digits)));
    blocked.push({ from: m.index, to: m.index + m[0].length });
  }

  // Pass 1 — fixed-shape PII. Same input ⇒ same extraction view as `view`, so offsets line up.
  const fixed = redactCore(text);
  for (const s of fixed.spans) {
    if (overlaps(blocked, s.from, s.to)) continue;
    const value = fixed.view.slice(s.from, s.to);
    spans.push({ from: s.from, to: s.to, kind: s.kind, key: canonicalKey(s.kind, value), original: value });
    blocked.push({ from: s.from, to: s.to });
  }

  // Pass 2 — known values on the folded view, longest first so "Nguyễn Văn An" wins over "An".
  const folded = foldWithMap(view.text);
  const seen = new Set<string>();
  const known = (options.known ?? [])
    .map((k) => {
      // Runtime check for untyped (plain JS) callers: a bad entry must fail loudly, not silently skip masking.
      if (!["name", "address", "other"].includes(k.kind)) {
        throw new TypeError(`maskForAI() known kind must be name | address | other, got '${String(k.kind)}'.`);
      }
      if (k.value !== null && k.value !== undefined && typeof k.value !== "string") {
        throw new TypeError(`maskForAI() known value must be a string or null, got '${typeof k.value}'.`);
      }
      const value = (k.value ?? "").trim();
      return { kind: k.kind, value, parts: foldParts(value) };
    })
    .filter((k) => {
      const key = k.parts.join(" ");
      if ([...key.replace(/ /g, "")].length < 2 || seen.has(key)) return false;
      seen.add(key);
      return true;
    })
    .sort((a, b) => b.parts.join(" ").length - a.parts.join(" ").length);
  for (const k of known) {
    const body = k.parts.map((p) => p.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join(SEPARATORS);
    const re = new RegExp(String.raw`(?<![\p{L}\p{N}])${body}(?![\p{L}\p{N}])`, "gu");
    for (const m of folded.text.matchAll(re)) {
      const from = folded.map[m.index] as number;
      const last = folded.map[m.index + m[0].length - 1] as number;
      const to = last + ((view.text.codePointAt(last) ?? 0) > 0xffff ? 2 : 1);
      if (overlaps(blocked, from, to)) continue;
      spans.push({ from, to, kind: k.kind, key: k.parts.join(" "), original: k.value });
      blocked.push({ from, to });
    }
  }

  // Pass 3 — detected names/addresses, never over anything already masked. Keyed like known values, so a
  // detected "Nguyen Van An" and a known "Nguyễn Văn An" share one token.
  const detect = readDetect(options.detect);
  if (detect.names === true || detect.addresses === true) {
    for (const s of detectSpans(view.text, blocked, detect)) {
      const original = view.text.slice(s.from, s.to);
      spans.push({ from: s.from, to: s.to, kind: s.kind, key: foldParts(original).join(" "), original });
    }
  }

  // Render left to right onto the ORIGINAL text; tokens are numbered in order of appearance.
  spans.sort((a, b) => a.from - b.from);
  const tokens: Record<string, string> = {};
  const byKey = new Map<string, string>();
  const kinds = new Set<PiiKind | KnownKind>();
  let out = "";
  let cursor = 0;
  for (const s of spans) {
    const label = LABELS[s.kind];
    const mapKey = `${label}\u0000${s.key}`;
    let token = byKey.get(mapKey);
    if (token === undefined) {
      const n = (counters.get(label) ?? 0) + 1;
      counters.set(label, n);
      token = `[${label}_${n}]`;
      byKey.set(mapKey, token);
      tokens[token] = s.original;
    }
    kinds.add(s.kind);
    const [start, end] = view.toOriginal(s.from, s.to);
    const from = Math.max(start, cursor);
    out += text.slice(cursor, from) + token;
    cursor = Math.max(end, from);
  }
  out += text.slice(cursor);

  return { text: out, tokens, redactions: spans.length, kinds: [...kinds].sort() };
}

/** Puts original values back into text produced from masked input (e.g. the model's answer). */
export function unmask(text: string, tokens: Readonly<Record<string, string>>): string {
  return text.replace(TOKEN_RE, (t) => (Object.hasOwn(tokens, t) ? (tokens[t] as string) : t));
}

function overlaps(ranges: readonly { from: number; to: number }[], from: number, to: number): boolean {
  return ranges.some((r) => from < r.to && r.from < to);
}

/** Runtime check for untyped callers: a typo like `detect: { name: true }` must fail loudly, not mask nothing. */
function readDetect(detect: unknown): DetectOptions {
  if (detect === undefined) return {};
  if (typeof detect !== "object" || detect === null || Array.isArray(detect)) {
    throw new TypeError("maskForAI() detect must be an object like { names: true, addresses: true }.");
  }
  const out: { names?: boolean; addresses?: boolean } = {};
  for (const [key, value] of Object.entries(detect)) {
    if ((key !== "names" && key !== "addresses") || (value !== undefined && typeof value !== "boolean")) {
      throw new TypeError(`maskForAI() detect accepts names / addresses booleans, got '${key}'.`);
    }
    if (value !== undefined) out[key] = value;
  }
  return out;
}

/** Folded words of a value: the identity of a known or detected name/address. */
function foldParts(value: string): string[] {
  return fold(value).split(/[^\p{L}\p{N}]+/u).filter((p) => p !== "");
}

/** Lowercase, no diacritics, đ→d: "Hoà" / "Hòa" / "HOA" all fold to "hoa". */
function fold(s: string): string {
  return s.normalize("NFD").replace(/\p{M}/gu, "").replace(/[đĐ]/g, "d").toLowerCase();
}

/** `fold` applied per character, with `map[i]` = index in the input of the character folded-text index i came from. */
function foldWithMap(s: string): { text: string; map: number[] } {
  let text = "";
  const map: number[] = [];
  let i = 0;
  for (const ch of s) {
    const f = fold(ch);
    text += f;
    for (let k = 0; k < f.length; k++) map.push(i);
    i += ch.length;
  }
  return { text, map };
}

/** Same person written two ways ("0912 345 678" / "+84912345678") ⇒ same token. */
function canonicalKey(kind: PiiKind, value: string): string {
  if (kind === "phone") return normalizePhone(value) ?? value;
  if (kind === "email") return value.toLowerCase();
  return value.replace(/\D/g, "") || value;
}
