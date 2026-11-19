// Heuristic detection of Vietnamese person names and street addresses in free text (spec/privacy-api.md §8),
// the third pass of `maskForAI` after fixed-shape PII and known values. Opt-in: `detect` absent ⇒ never runs.
//
// No regex sees the whole text except the word splitter `[\p{L}\p{M}\p{N}]+`: the text is cut into words
// once, and every rule below looks at a word, its neighbours and the separator ("gap") in front of it. Each
// rule moves forward and looks ahead a bounded number of words, so the pass is linear in the text length
// (tests/privacy-detect-linear.test.ts) — no backtracking pattern to blow up on an adversarial message.
//
// Rules, in this order (a later rule never takes a word an earlier pass or rule took):
//   ADDRESS — a run that starts at an anchor ("số", "đường", "ngõ", "phường", "P.", "TP"…) followed by a
//     number, a capitalised word or another anchor, or at a house number ("12", "45/7", "12A"), and goes on
//     over numbers, capitalised words, anchors and ", " / " - " / "/" up to anything else (lowercase word,
//     sentence punctuation, newline). It counts only when it carries an anchor, a number and a street or
//     place word ("ngõ 34 Trường Chinh"), two street-level anchors ("ấp …, xã …"), or a house number followed
//     by two capitalised words ("12 Lê Lợi"): "số 3 hộp", "quận 1" and "tỉnh Long An, thành phố Cần Thơ" are
//     not addresses on their own.
//   NAME — 1–3 capitalised syllables right after a form of address ("chị Lan", "bác sĩ Minh Tuấn"; 4 when
//     the first is a family name), or 2–4 capitalised syllables starting with a common family name
//     ("Nguyễn Thị Hoà"). Province/city names and a small allow-list (countries, herbal products whose name
//     begins with a family name, brands) are never names, a capitalised run right after a street anchor
//     ("đường Nguyễn Huệ") is a place, and a run of 5+ capitalised words is a title-case heading.
//
// Matching is on the lowercase word; an unaccented word ("Nguyen", "chi") also matches the folded entry,
// except short anchors whose folded form is an English word too ("to", "so", "lo"). Place and allow-list
// phrases match folded, so "Thanh Hoá" = "Thanh Hóa" = "Thanh Hoa".
//
// Known limits (measured in tests/privacy-detect.test.ts): ALL-CAPS names, a lone given name with no form
// of address, names that equal a place ("chị Huế") and addresses with neither a number nor two anchors are
// missed; title-case headings and product lines can be over-masked. Over-masking only hides more.

export interface DetectOptions {
  readonly names?: boolean;
  readonly addresses?: boolean;
}

export type DetectedKind = "name" | "address";

/** A detected span on the input, [from, to). */
export interface DetectedSpan {
  readonly from: number;
  readonly to: number;
  readonly kind: DetectedKind;
}

/** ~100 common Vietnamese family names. Rare surnames that are also common words (Văn, Hoa, Sơn, Đồng…) are left out. */
const FAMILY_NAMES = [
  "nguyễn", "trần", "lê", "phạm", "hoàng", "huỳnh", "phan", "vũ", "võ", "đặng", "bùi", "đỗ", "hồ", "ngô",
  "dương", "lý", "lương", "đinh", "trương", "đoàn", "trịnh", "đào", "mai", "cao", "lâm", "hà", "tô", "tạ",
  "châu", "thái", "phùng", "quách", "lưu", "tăng", "la", "kiều", "từ", "vương", "hứa", "mạc", "triệu", "khúc",
  "lục", "thân", "đàm", "tôn", "thạch", "tiêu", "lã", "lò", "chu", "diệp", "hàn", "khổng", "kim", "lại",
  "ninh", "nghiêm", "ông", "phí", "tào", "tống", "trình", "vi", "âu", "bạch", "cù", "cung", "doãn", "dư",
  "đậu", "giáp", "hầu", "khương", "khưu", "lư", "mã", "nông", "phó", "sầm", "tất", "vưu", "đới", "lữ", "lỗ",
  "mẫn", "ung", "ứng", "bế", "hán", "nhan", "thiều", "khuất", "bành", "cấn", "mạch",
];

/** Forms of address that precede a name. Two-word forms are tried first ("bác sĩ" before "bác"). */
const FORMS_OF_ADDRESS = [
  "bác sĩ", "dược sĩ", "y tá", "điều dưỡng", "khách hàng", "cô giáo", "thầy giáo", "anh trai", "chị gái",
  "em gái", "em trai", "anh", "chị", "em", "cô", "chú", "bác", "ông", "bà", "bạn", "khách", "thầy", "cụ",
  "dì", "cậu", "mợ", "thím", "cháu", "con", "chồng", "vợ",
];

/**
 * Address anchors. `weak` ones join a run but never make it an address on their own: "số" is also "number"
 * ("số 3 hộp"), and a province-level anchor ("tỉnh Long An", "thành phố Đà Nẵng") names a province, which
 * on its own is not an address.
 */
const ADDRESS_ANCHORS: readonly { readonly words: string; readonly weak?: true; readonly abbreviation?: true }[] = [
  { words: "số nhà", weak: true },
  { words: "số", weak: true },
  { words: "thành phố", weak: true },
  { words: "tỉnh", weak: true },
  { words: "tp", weak: true, abbreviation: true },
  { words: "tổ dân phố" },
  { words: "khu dân cư" },
  { words: "khu đô thị" },
  { words: "khu phố" },
  { words: "thị trấn" },
  { words: "thị xã" },
  { words: "quốc lộ" },
  { words: "tỉnh lộ" },
  { words: "đại lộ" },
  { words: "chung cư" },
  { words: "căn hộ" },
  { words: "đường" },
  { words: "phố" },
  { words: "ngõ" },
  { words: "ngách" },
  { words: "hẻm" },
  { words: "kiệt" },
  { words: "thôn" },
  { words: "xóm" },
  { words: "ấp" },
  { words: "tổ" },
  { words: "khu" },
  { words: "lô" },
  { words: "tầng" },
  { words: "phường" },
  { words: "xã" },
  { words: "quận" },
  { words: "huyện" },
  { words: "kp", abbreviation: true },
  { words: "tx", abbreviation: true },
  { words: "tt", abbreviation: true },
  { words: "p", abbreviation: true },
  { words: "q", abbreviation: true },
];
/** Abbreviations that are only anchors when written with their dot ("P.3", "Q. 1"): bare "p"/"q" are too common. */
const DOT_ONLY = new Set(["p", "q", "tx", "tt"]);

/** All-caps place abbreviations allowed inside an address run ("TP.HCM", "Q.1, HN"). */
const PLACE_ABBREVIATIONS = new Set(["hcm", "tphcm", "hn", "sg", "đn", "dn", "hp", "brvt"]);

/** The 34 provinces/cities after the 2025 merger, well-known former provinces and cities. Never a name. */
const PLACES = [
  // 6 centrally governed cities + 28 provinces (Nghị quyết 202/2025/QH15).
  "Hà Nội", "Huế", "Hải Phòng", "Đà Nẵng", "Hồ Chí Minh", "Cần Thơ",
  "Tuyên Quang", "Cao Bằng", "Lai Châu", "Lào Cai", "Thái Nguyên", "Điện Biên", "Lạng Sơn", "Sơn La", "Phú Thọ",
  "Bắc Ninh", "Quảng Ninh", "Hưng Yên", "Ninh Bình", "Thanh Hóa", "Nghệ An", "Hà Tĩnh", "Quảng Trị",
  "Quảng Ngãi", "Gia Lai", "Khánh Hòa", "Lâm Đồng", "Đắk Lắk", "Đồng Nai", "Tây Ninh", "Vĩnh Long",
  "Đồng Tháp", "Cà Mau", "An Giang",
  // Former provinces, still on every ID card and in most addresses people type.
  "Hà Giang", "Yên Bái", "Bắc Kạn", "Hòa Bình", "Vĩnh Phúc", "Bắc Giang", "Thái Bình", "Hà Nam", "Nam Định",
  "Quảng Bình", "Kon Tum", "Bình Định", "Phú Yên", "Ninh Thuận", "Đắk Nông", "Bình Thuận", "Bình Phước",
  "Bà Rịa", "Vũng Tàu", "Bình Dương", "Long An", "Tiền Giang", "Bến Tre", "Trà Vinh", "Sóc Trăng",
  "Hậu Giang", "Bạc Liêu", "Kiên Giang", "Quảng Nam", "Thừa Thiên Huế", "Thừa Thiên",
  // Well-known cities and names of the country.
  "Sài Gòn", "Thủ Đức", "Biên Hòa", "Nha Trang", "Đà Lạt", "Hạ Long", "Phú Quốc", "Hội An", "Quy Nhơn",
  "Buôn Ma Thuột", "Việt Nam",
];

/** Capitalised phrases that are not people: countries, continents, herbal products named like a person, brands. */
const ALLOWED = [
  "Thái Lan", "Anh Quốc", "Hàn Quốc", "Nhật Bản", "Trung Quốc", "Hoa Kỳ", "Châu Á", "Châu Âu", "Châu Phi", "Châu Mỹ",
  "Hà Thủ Ô", "Đinh Lăng", "Hoàng Kỳ", "Hoàng Liên", "Hoàng Cầm", "Hồng Sâm", "Đỗ Trọng", "Trần Bì",
  "Bạch Truật", "Bạch Chỉ", "Kim Ngân", "Linh Chi", "Đông Trùng Hạ Thảo", "Trà Xanh", "Cao Dán",
  "Dili", "Zalo", "Facebook", "Google", "Shopee", "Lazada", "Tiki", "Momo", "Grab", "Vitamin", "Omega",
  "Canxi", "Collagen", "Glucosamine",
];

const WORD_RE = /[\p{L}\p{M}\p{N}]+/gu;
const CAPITALISED_RE = /^\p{Lu}[\p{Ll}\p{M}]*$/u;
const NUMBER_RE = /^[A-Za-z]?[0-9]+[A-Za-z]?$/;
const HOUSE_NUMBER_RE = /^[0-9]+[A-Za-z]?$/;
const ASCII_WORD_RE = /^[A-Za-z]+$/;
const SPACE_GAP_RE = /^[ \t]+$/;
const JOIN_GAP_RE = /^[ \t]*[,/-]?[ \t]*$/;
const DOT_GAP_RE = /^\.[ \t]*$/;
const WHITESPACE_RE = /[ \t]/;
/** A number joined to the next by one of these is a price, decimal or time ("450.000", "1,5", "14:05"). */
const CHAIN_BREAKER_RE = /^[.,:]$/;

interface Word {
  readonly from: number;
  readonly to: number;
  readonly lower: string;
  readonly folded: string;
  readonly ascii: boolean;
  readonly capitalised: boolean;
  readonly number: boolean;
  /** Text between the previous word (or the start) and this word. */
  readonly gap: string;
  /** Inside an earlier span (fixed-shape PII, known value, existing token) or claimed by an earlier rule. */
  taken: boolean;
}

interface Entry {
  readonly parts: readonly string[];
  readonly folded: readonly string[];
}

interface AnchorEntry extends Entry {
  readonly weak: boolean;
  readonly abbreviation: boolean;
}

const FAMILY_EXACT = new Set(FAMILY_NAMES);
const FAMILY_FOLDED = new Set(FAMILY_NAMES.map(fold));
const FORM_ENTRIES: readonly Entry[] = byLength(FORMS_OF_ADDRESS.map(entry));
const SINGLE_FORMS = new Set(FORMS_OF_ADDRESS.filter((f) => !f.includes(" ")));
const ANCHOR_ENTRIES: readonly AnchorEntry[] = byLength(
  ADDRESS_ANCHORS.map((a) => ({ ...entry(a.words), weak: a.weak === true, abbreviation: a.abbreviation === true })),
);
/** One-word anchors except "số": a capitalised run right after one of these is a place, not a person. */
const STREET_WORDS: readonly AnchorEntry[] = ANCHOR_ENTRIES.filter((a) => a.parts.length === 1 && a.parts[0] !== "số");
const NOT_A_NAME_PHRASES = phraseIndex([...PLACES, ...ALLOWED]);
const ALLOWED_PHRASES = phraseIndex(ALLOWED);

/** Spans of names/addresses in `text` that do not touch `blocked` (sorted or not, must not overlap each other). */
export function detectSpans(
  text: string,
  blocked: readonly { readonly from: number; readonly to: number }[],
  options: DetectOptions,
): DetectedSpan[] {
  const words = splitWords(text, blocked);
  const spans: DetectedSpan[] = [];
  if (options.addresses === true) findAddresses(words, spans);
  if (options.names === true) findNames(words, spans);
  return spans;
}

function splitWords(text: string, blocked: readonly { readonly from: number; readonly to: number }[]): Word[] {
  const ranges = [...blocked].sort((a, b) => a.from - b.from);
  const words: Word[] = [];
  let r = 0;
  let prevEnd = 0;
  for (const m of text.matchAll(WORD_RE)) {
    const from = m.index;
    const to = from + m[0].length;
    while (r < ranges.length && (ranges[r]?.to ?? 0) <= from) r++;
    const lower = m[0].toLowerCase();
    words.push({
      from,
      to,
      lower,
      folded: fold(lower),
      ascii: ASCII_WORD_RE.test(m[0]),
      capitalised: CAPITALISED_RE.test(m[0]),
      number: NUMBER_RE.test(m[0]),
      gap: text.slice(prevEnd, from),
      taken: r < ranges.length && (ranges[r]?.from ?? to) < to,
    });
    prevEnd = to;
  }
  return words;
}

/* ─────────────────────────── addresses ─────────────────────────── */

function findAddresses(words: Word[], spans: DetectedSpan[]): void {
  let i = 0;
  while (i < words.length) {
    const house = isHouseNumber(words, i);
    if ((words[i] as Word).taken || (!house && anchorAt(words, i) === undefined)) {
      i++;
      continue;
    }
    let anchors = 0;
    let strong = 0;
    let caps = 0;
    let hasNumber = false;
    let last = i;
    let afterAbbreviation = false;
    let k = i;
    for (;;) {
      const w = words[k] as Word;
      const anchor = anchorAt(words, k);
      if (anchor !== undefined) {
        anchors++;
        if (!anchor.weak) strong++;
        k += anchor.parts.length;
        afterAbbreviation = anchor.abbreviation;
      } else if (w.number) {
        hasNumber = true;
        k++;
        afterAbbreviation = false;
      } else if ((w.capitalised || PLACE_ABBREVIATIONS.has(w.lower)) && phraseAt(words, k, ALLOWED_PHRASES) === 0) {
        caps++;
        k++;
        afterAbbreviation = false;
      } else {
        break;
      }
      last = k - 1;
      const next = words[k];
      if (next === undefined || next.taken) break;
      if (!JOIN_GAP_RE.test(next.gap) && !(afterAbbreviation && DOT_GAP_RE.test(next.gap))) break;
    }
    const valid =
      strong >= 2 || (anchors >= 1 && hasNumber && caps >= 1) || (house && caps >= 2);
    if (valid) {
      spans.push({ from: (words[i] as Word).from, to: (words[last] as Word).to, kind: "address" });
      for (let j = i; j <= last; j++) (words[j] as Word).taken = true;
    }
    // A run that is not an address has no address inside it either: every rule above only adds up, and a
    // later start would see a subset of the same words. Skipping it keeps the pass linear.
    i = last + 1;
  }
}

/**
 * The anchor starting at word `i`, when it is followed by something an address continues with (a number, a
 * capitalised or place-abbreviation word, another anchor) — "đường Lê Lợi", not "đường huyết".
 */
function anchorAt(words: readonly Word[], i: number): AnchorEntry | undefined {
  for (const a of ANCHOR_ENTRIES) {
    if (!matches(words, i, a, anchorTest)) continue;
    const next = words[i + a.parts.length];
    if (next === undefined || next.taken) return undefined;
    const dotted = a.abbreviation && DOT_GAP_RE.test(next.gap);
    if (!dotted && (DOT_ONLY.has(a.parts[0] ?? "") || !SPACE_GAP_RE.test(next.gap))) return undefined;
    const follows =
      next.number ||
      next.capitalised ||
      PLACE_ABBREVIATIONS.has(next.lower) ||
      longestMatch(words, i + a.parts.length, ANCHOR_ENTRIES, anchorTest) > 0;
    return follows ? a : undefined;
  }
  return undefined;
}

/**
 * A house number starts its own chain of numbers ("12", "45/7", "12A") — not the tail of a date, time or
 * price ("05/06/2026", "14:05", "450.000"): a chain joined by "." "," ":" or holding a 4-digit part next to
 * another part is not a house number.
 */
function isHouseNumber(words: readonly Word[], i: number): boolean {
  const w = words[i] as Word;
  if (!HOUSE_NUMBER_RE.test(w.lower)) return false;
  const prev = words[i - 1];
  if (prev !== undefined && prev.number && !WHITESPACE_RE.test(w.gap)) return false;
  let parts = 1;
  let longPart = w.lower.length >= 4;
  for (let k = i + 1; k < words.length; k++) {
    const next = words[k] as Word;
    if (!next.number) break;
    if (next.gap !== "/" && next.gap !== "-") {
      if (CHAIN_BREAKER_RE.test(next.gap)) return false;
      break;
    }
    parts++;
    if (next.lower.length >= 4) longPart = true;
  }
  return !(parts >= 2 && longPart);
}

/* ─────────────────────────── names ─────────────────────────── */

function findNames(words: Word[], spans: DetectedSpan[]): void {
  let i = 0;
  while (i < words.length) {
    const w = words[i] as Word;
    if (w.taken) {
      i++;
      continue;
    }
    const phrase = phraseAt(words, i, NOT_A_NAME_PHRASES);
    if (phrase > 0) {
      i += phrase;
      continue;
    }
    if (w.capitalised && afterStreetWord(words, i)) {
      // "đường Nguyễn Huệ", "phố Bà Triệu", "quận Hai Bà Trưng": the whole capitalised run is a place.
      i = afterCapitalisedRun(words, i);
      continue;
    }
    const form = longestMatch(words, i, FORM_ENTRIES, exactOrAscii);
    if (form > 0) {
      const k = i + form;
      const first = words[k];
      if (
        first === undefined ||
        first.taken ||
        !first.capitalised ||
        !SPACE_GAP_RE.test(first.gap) ||
        SINGLE_FORMS.has(first.lower) ||
        phraseAt(words, k, NOT_A_NAME_PHRASES) > 0
      ) {
        i = k;
      } else if (isHeading(words, k)) {
        i = afterCapitalisedRun(words, k);
      } else {
        const end = extendName(words, k, isFamilyName(first) ? 4 : 3);
        claim(words, spans, k, end);
        i = end + 1;
      }
      continue;
    }
    if (w.capitalised && isFamilyName(w)) {
      if (isHeading(words, i)) {
        i = afterCapitalisedRun(words, i);
        continue;
      }
      const end = extendName(words, i, 4);
      if (end > i) {
        claim(words, spans, i, end);
        i = end + 1;
        continue;
      }
    }
    i++;
  }
}

/** Last index of the name starting at `k`: capitalised words joined by spaces, at most `max`, stopping at a place. */
function extendName(words: readonly Word[], k: number, max: number): number {
  let end = k;
  for (;;) {
    const next = words[end + 1];
    if (
      next === undefined ||
      end + 1 - k >= max ||
      next.taken ||
      !next.capitalised ||
      !SPACE_GAP_RE.test(next.gap) ||
      phraseAt(words, end + 1, NOT_A_NAME_PHRASES) > 0
    ) {
      return end;
    }
    end++;
  }
}

/** Vietnamese names have at most 4–5 syllables; 5+ capitalised words in a row is a heading ("Cao Huyết Áp Và Tiểu Đường"). */
function isHeading(words: readonly Word[], k: number): boolean {
  let n = 1;
  while (n < 5 && continuesCapitalisedRun(words[k + n])) n++;
  return n >= 5;
}

/** Index after the capitalised, space-joined run starting at `k`. */
function afterCapitalisedRun(words: readonly Word[], k: number): number {
  let i = k + 1;
  while (continuesCapitalisedRun(words[i])) i++;
  return i;
}

function continuesCapitalisedRun(w: Word | undefined): boolean {
  return w !== undefined && w.capitalised && !w.taken && SPACE_GAP_RE.test(w.gap);
}

function claim(words: Word[], spans: DetectedSpan[], from: number, to: number): void {
  spans.push({ from: (words[from] as Word).from, to: (words[to] as Word).to, kind: "name" });
  for (let j = from; j <= to; j++) (words[j] as Word).taken = true;
}

function isFamilyName(w: Word): boolean {
  return FAMILY_EXACT.has(w.lower) || (w.ascii && FAMILY_FOLDED.has(w.folded));
}

function afterStreetWord(words: readonly Word[], i: number): boolean {
  const w = words[i] as Word;
  if (i === 0 || !(SPACE_GAP_RE.test(w.gap) || DOT_GAP_RE.test(w.gap))) return false;
  return longestMatch(words, i - 1, STREET_WORDS, anchorTest) > 0;
}

/* ─────────────────────────── word matching ─────────────────────────── */

type WordTest = (w: Word, part: string, foldedPart: string) => boolean;

/** Exact lowercase word, or the same word typed without diacritics. */
const exactOrAscii: WordTest = (w, part, folded) => w.lower === part || (w.ascii && w.folded === folded);

/** Like `exactOrAscii`, but short unaccented anchors ("to", "so", "lo", "xa") are English words too: exact only. */
const anchorTest: WordTest = (w, part, folded) => w.lower === part || (w.ascii && folded.length >= 4 && w.folded === folded);

/** `e` matches words i…i+n-1 (free, joined by spaces). */
function matches(words: readonly Word[], i: number, e: Entry, test: WordTest): boolean {
  for (let p = 0; p < e.parts.length; p++) {
    const w = words[i + p];
    if (w === undefined || w.taken || (p > 0 && !SPACE_GAP_RE.test(w.gap))) return false;
    if (!test(w, e.parts[p] ?? "", e.folded[p] ?? "")) return false;
  }
  return true;
}

/** Number of words of the longest entry matching at `i`, 0 if none (`entries` sorted longest first). */
function longestMatch(words: readonly Word[], i: number, entries: readonly Entry[], test: WordTest): number {
  for (const e of entries) if (matches(words, i, e, test)) return e.parts.length;
  return 0;
}

/**
 * Capitalised phrase at `i`, compared folded (diacritics and tone placement ignored), longest first; 0 if none.
 * Capitalised only: "anh Quốc Bảo" is a person, "Anh Quốc" a country.
 */
function phraseAt(words: readonly Word[], i: number, index: ReadonlyMap<string, readonly Entry[]>): number {
  const first = words[i];
  if (first === undefined) return 0;
  return longestMatch(words, i, index.get(first.folded) ?? [], (w, _part, folded) => w.capitalised && w.folded === folded);
}

function phraseIndex(phrases: readonly string[]): ReadonlyMap<string, readonly Entry[]> {
  const index = new Map<string, Entry[]>();
  for (const e of byLength(phrases.map((p) => entry(p.toLowerCase())))) {
    const key = e.folded[0] ?? "";
    index.set(key, [...(index.get(key) ?? []), e]);
  }
  return index;
}

function entry(words: string): Entry {
  const parts = words.normalize("NFC").split(" ");
  return { parts, folded: parts.map(fold) };
}

function byLength<T extends Entry>(entries: readonly T[]): T[] {
  return [...entries].sort((a, b) => b.parts.length - a.parts.length);
}

/** Lowercase, no diacritics, đ→d — same folding as known values in mask.ts. */
function fold(s: string): string {
  return s.normalize("NFD").replace(/\p{M}/gu, "").replace(/[đĐ]/g, "d").toLowerCase();
}
