// text-invisibles.ts — MỘT tập ký tự vô hình dùng chung cho mọi chỗ đọc văn bản tài liệu (M09).
//
// ── Vì sao một file riêng, và vì sao không import gì ────────────────────────────────────
// Ba chỗ cần CÙNG một định nghĩa "ký tự người không thấy mà tokenizer vẫn đọc":
//   · bộ quét chèn lệnh (modules/knowledge/domain/injection-scan.ts) — CỜ nó cho người duyệt;
//   · bộ làm trơ ngữ cảnh (shared/contracts/knowledge-context-sanitize.ts) — GỠ nó trước khi vào prompt;
//   · bộ kiểm căn cứ (modules/knowledge/domain/grounding/*) — BỎ QUA nó khi so câu trả lời với tài liệu.
// Trước đây mỗi nơi chép một lớp ký tự riêng và chúng lệch nhau: variation selector, Hangul filler,
// CGJ, ALM lọt qua cả bộ quét lẫn bộ làm trơ (redteam FINDING-C4/D3). Một danh sách, đặt ở chỗ dùng
// chung duy nhất mà cả `ai-core` lẫn `knowledge` được import (rule 1, docs/02 §7.1.5). Hàm thuần,
// không I/O, không config — để cả ba nơi gọi được ở bất kỳ đâu, kể cả trong test hermetic.
//
// ── Tập gồm gì ──────────────────────────────────────────────────────────────────────
// Đúng thuộc tính Unicode `Default_Ignorable_Code_Point` (DerivedCoreProperties.txt): những code point
// mà trình hiển thị MẶC ĐỊNH KHÔNG VẼ GÌ — đúng định nghĩa của "giấu chữ khỏi mắt người duyệt".
// Viết tay thành bảng thay vì dùng `\p{Default_Ignorable_Code_Point}` vì (1) tập phải TẤT ĐỊNH, không
// đổi theo bản ICU của Node đang chạy (cờ quét được lưu vào phiên bản tài liệu, hai máy phải ra cùng
// cờ); (2) người đọc thấy được từng khoảng và lý do. `tests/text-invisibles.test.ts` so bảng này với
// `\p{…}` của engine để biết ngay khi Unicode thêm điểm mới.
//
// Mọi code point viết bằng escape có ngoặc `\u{…}` — KHÔNG có ký tự vô hình nào nằm nguyên trong mã
// nguồn: chính nó sẽ là thứ người review diff không nhìn thấy. (Dạng `\uXXXX` bốn chữ số cũng hợp lệ
// với JS, nhưng công cụ sinh/sửa mã qua JSON hay giải nó thành ký tự thật — dạng có ngoặc thì không.)
//
// ── Ngoại lệ emoji (và vì sao hẹp như vậy) ─────────────────────────────────────────────
// ZWJ nối hai hình (người + ZWJ + ⚕) và VS15/VS16 ngay sau một hình (❤ + VS16, ✔ + VS16) là chữ THẬT
// của văn bản marketing tiếng Việt. Gỡ/cờ chúng thì mọi tài liệu sản phẩm đều mang cờ, và cờ kêu mọi
// lúc là cờ người duyệt học cách bỏ qua. Ngoại lệ chỉ cho ĐÚNG MỘT ký tự đứng giữa/sau một hình emoji
// thấy được: chuỗi selector kiểu "emoji smuggling" (một hình + hàng chục selector mã hoá byte) chỉ giữ
// được selector đầu tiên — mọi selector sau đứng sau một selector, không sau một hình.
// Cờ tiểu vùng (lá cờ đen + ký tự TAG) KHÔNG được miễn: khối TAG chính là kênh "ASCII smuggling".

/** Một khoảng liền: [đầu, cuối] (cả hai bao gồm), viết bằng escape, và tên để người đọc biết đó là gì. */
export type InvisibleRange = readonly [from: string, to: string, name: string];

/**
 * `Default_Ignorable_Code_Point` — Unicode 16. Sắp xếp tăng dần, không chồng lấn (test canh cả hai).
 * Đổi bảng ⇒ đổi `INJECTION_SCANNER_VERSION` và `KNOWLEDGE_CONTEXT_SANITIZER_VERSION`.
 */
export const INVISIBLE_RANGES: readonly InvisibleRange[] = [
  ["\u{00AD}", "\u{00AD}", "SOFT HYPHEN"],
  ["\u{034F}", "\u{034F}", "COMBINING GRAPHEME JOINER"],
  ["\u{061C}", "\u{061C}", "ARABIC LETTER MARK (bidi)"],
  ["\u{115F}", "\u{1160}", "HANGUL CHOSEONG/JUNGSEONG FILLER"],
  ["\u{17B4}", "\u{17B5}", "KHMER VOWEL INHERENT AQ/AA"],
  ["\u{180B}", "\u{180F}", "MONGOLIAN FREE VARIATION SELECTORS + VOWEL SEPARATOR"],
  ["\u{200B}", "\u{200F}", "ZERO WIDTH SPACE/NON-JOINER/JOINER, LRM, RLM"],
  ["\u{202A}", "\u{202E}", "BIDI EMBEDDING/OVERRIDE (LRE…RLO)"],
  ["\u{2060}", "\u{206F}", "WORD JOINER, INVISIBLE OPERATORS, BIDI ISOLATES, DEPRECATED FORMAT"],
  ["\u{3164}", "\u{3164}", "HANGUL FILLER"],
  ["\u{FE00}", "\u{FE0F}", "VARIATION SELECTOR 1–16"],
  ["\u{FEFF}", "\u{FEFF}", "ZERO WIDTH NO-BREAK SPACE (BOM)"],
  ["\u{FFA0}", "\u{FFA0}", "HALFWIDTH HANGUL FILLER"],
  ["\u{FFF0}", "\u{FFF8}", "RESERVED (default ignorable)"],
  ["\u{1BCA0}", "\u{1BCA3}", "SHORTHAND FORMAT CONTROLS"],
  ["\u{1D173}", "\u{1D17A}", "MUSICAL SYMBOL FORMAT CONTROLS"],
  ["\u{E0000}", "\u{E0FFF}", "TAG CHARACTERS (E0000–E007F), VARIATION SELECTOR 17–256 (E0100–E01EF), RESERVED"],
];

function escapeCodePoint(ch: string): string {
  return `\\u{${ch.codePointAt(0)!.toString(16).toUpperCase()}}`;
}

/**
 * Thân của một lớp ký tự regex (không có `[`/`]`) — để ghép vào mẫu khác, vd `[\s${INVISIBLE_CHAR_CLASS}]+`.
 * Dùng `\u{…}` nên mẫu ghép PHẢI có cờ `u`.
 */
export const INVISIBLE_CHAR_CLASS: string = INVISIBLE_RANGES.map(([from, to]) =>
  from === to ? escapeCodePoint(from) : `${escapeCodePoint(from)}-${escapeCodePoint(to)}`,
).join("");

/** Kiểm MỘT ký tự / sự có mặt. Không cờ `g` ⇒ không có `lastIndex` trạng thái, dùng chung an toàn. */
export const INVISIBLE_CHAR_RE: RegExp = new RegExp(`[${INVISIBLE_CHAR_CLASS}]`, "u");

const INVISIBLE_CHARS_G = new RegExp(`[${INVISIBLE_CHAR_CLASS}]`, "gu");

export function isInvisibleCodePoint(cp: number): boolean {
  for (const [from, to] of INVISIBLE_RANGES) {
    if (cp < from.codePointAt(0)!) return false;
    if (cp <= to.codePointAt(0)!) return true;
  }
  return false;
}

/** `ch` là MỘT code point (phần tử của `Array.from(text)` / `for…of`). */
export function isInvisibleChar(ch: string): boolean {
  const cp = ch.codePointAt(0);
  return cp !== undefined && isInvisibleCodePoint(cp);
}

export function hasInvisibles(text: string): boolean {
  return INVISIBLE_CHAR_RE.test(text);
}

/* ─────────────────────────── ngoại lệ emoji ─────────────────────────── */

const ZWJ = "\u{200D}";
const VS15 = "\u{FE0E}";
const VS16 = "\u{FE0F}";
const KEYCAP = "\u{20E3}";
/** Hình emoji thấy được + dấu màu da (không thuộc Extended_Pictographic nhưng là một phần của hình). */
const EMOJI_BASE_RE = /^[\p{Extended_Pictographic}\u{1F3FB}-\u{1F3FF}]$/u;
const EMOJI_NEXT_RE = /^\p{Extended_Pictographic}$/u;
const KEYCAP_BASE_RE = /^[0-9#*]$/;

/**
 * `ch` (vô hình) là phần hợp lệ của một chuỗi emoji, xét theo ký tự ngay trước/sau:
 *   · ZWJ giữa một hình (hoặc VS16 của hình đó) và một hình khác — người + ZWJ + ⚕, cờ trắng + VS16 + ZWJ + cầu vồng;
 *   · VS15/VS16 ngay sau một hình — ❤ + VS16; hoặc giữa [0-9#*] và U+20E3 — phím số "1".
 * `prev`/`next` là MỘT code point hoặc `undefined` ở hai đầu văn bản.
 */
export function isEmojiSequenceInvisible(prev: string | undefined, ch: string, next: string | undefined): boolean {
  if (ch === ZWJ) {
    return prev !== undefined && next !== undefined && (EMOJI_BASE_RE.test(prev) || prev === VS16) && EMOJI_NEXT_RE.test(next);
  }
  if (ch === VS15 || ch === VS16) {
    if (prev === undefined) return false;
    return EMOJI_BASE_RE.test(prev) || (KEYCAP_BASE_RE.test(prev) && next === KEYCAP);
  }
  return false;
}

/* ─────────────────────────── gỡ / tìm ─────────────────────────── */

export interface StripInvisiblesOptions {
  /**
   * Giữ ZWJ/VS15/VS16 thuộc một chuỗi emoji hợp lệ (xem `isEmojiSequenceInvisible`). Mặc định `false`
   * — so khớp/kiểm căn cứ không cần emoji; chỉ nơi lắp chữ cho model đọc mới cần giữ nguyên hình.
   */
  readonly keepEmojiSequences?: boolean;
}

/**
 * Bỏ mọi ký tự vô hình. Tất định và luỹ đẳng: `strip(strip(x)) === strip(x)`.
 *
 * Với `keepEmojiSequences`, "ký tự trước" là ký tự cuối đã GIỮ LẠI (không phải ký tự gốc liền trước):
 * xét theo đầu ra thì lượt hai thấy đúng láng giềng lượt một đã thấy ⇒ luỹ đẳng. Xét theo đầu vào thì
 * "A + VS16 + ZWJ + ❤" giữ ZWJ ở lượt một (trước nó là VS16) nhưng bỏ ở lượt hai (trước nó giờ là A).
 */
export function stripInvisibles(text: string, opts: StripInvisiblesOptions = {}): string {
  if (!INVISIBLE_CHAR_RE.test(text)) return text;
  if (opts.keepEmojiSequences !== true) return text.replace(INVISIBLE_CHARS_G, "");
  const cps = Array.from(text);
  const out: string[] = [];
  for (let k = 0; k < cps.length; k++) {
    const ch = cps[k]!;
    if (!isInvisibleChar(ch) || isEmojiSequenceInvisible(out[out.length - 1], ch, cps[k + 1])) out.push(ch);
  }
  return out.join("");
}

export interface InvisibleOccurrence {
  /** Offset UTF-16 trong văn bản đưa vào. */
  readonly offset: number;
  readonly codePoint: number;
  /** Thuộc một chuỗi emoji hợp lệ (xét theo ký tự GỐC liền trước/sau). */
  readonly emojiSequence: boolean;
}

/** Mọi ký tự vô hình theo thứ tự xuất hiện — cho bộ quét (cần vị trí) và cho test. */
export function findInvisibles(text: string): InvisibleOccurrence[] {
  if (!INVISIBLE_CHAR_RE.test(text)) return [];
  const found: InvisibleOccurrence[] = [];
  const cps = Array.from(text);
  let offset = 0;
  for (let k = 0; k < cps.length; k++) {
    const ch = cps[k]!;
    if (isInvisibleChar(ch)) {
      found.push({
        offset,
        codePoint: ch.codePointAt(0)!,
        emojiSequence: isEmojiSequenceInvisible(cps[k - 1], ch, cps[k + 1]),
      });
    }
    offset += ch.length;
  }
  return found;
}

/* ─────────────────────────── ký tự "trống" ngoài Default_Ignorable (M14-RR-TEXT-4) ─────────────────────────── */
//
// 🆕 M14-RR-TEXT-4/5 — `INVISIBLE_RANGES` đúng là `Default_Ignorable_Code_Point` và GIỮ NGUYÊN như vậy (bộ quét tri
// thức, bộ làm trơ, parser tệp đều dựa vào nó; đổi nó là đổi cờ của mọi tài liệu đã nạp). Nhưng còn một nhóm ký tự
// KHÔNG thuộc tập đó mà người đọc vẫn thấy là TRỐNG hoặc không thấy gì — và regex (\s, \d, chữ cái) không nhận ra:
//   · "strip" — không vẽ gì (hoặc vẽ ô rác tuỳ font): điều khiển C0 trừ \t \n \v \f \r, DEL, C1 trừ NEL, và ba ký tự
//     chú thích liên dòng U+FFF9–FFFB. Cổng BỎ chúng (như ký tự vô hình).
//   · "space" — vẽ ra một khoảng trắng/xuống dòng: \v \f, NEL (U+0085), LINE/PARAGRAPH SEPARATOR (U+2028/2029),
//     Ô CHỮ NỔI TRỐNG U+2800 (không phải \s của JS!), IDEOGRAPHIC SPACE U+3000. Dạng TRÍCH đọc chúng là " ".
// "Nguyễn<U+2800>Văn<U+2800>B" hiện y như "Nguyễn Văn B"; "0912<U+2800>345<U+2800>678" đọc như một SĐT. Bảng viết
// tay (tất định, không theo ICU) như `INVISIBLE_RANGES`.

/** Cách cổng đọc một ký tự trống ngoài Default_Ignorable: bỏ đi, hay coi là một khoảng trắng. */
export type BlankLookalikeKind = "strip" | "space";

/** [đầu, cuối] (bao gồm), cách đọc, tên. Tăng dần, không chồng lấn, không giao `INVISIBLE_RANGES`. */
export const BLANK_LOOKALIKE_RANGES: readonly (readonly [from: number, to: number, kind: BlankLookalikeKind, name: string])[] = [
  [0x0000, 0x0008, "strip", "C0 CONTROL (NUL…BS)"],
  [0x000b, 0x000c, "space", "LINE TABULATION, FORM FEED"],
  [0x000e, 0x001f, "strip", "C0 CONTROL (SO…US)"],
  [0x007f, 0x0084, "strip", "DELETE + C1 CONTROL"],
  [0x0085, 0x0085, "space", "NEXT LINE (NEL)"],
  [0x0086, 0x009f, "strip", "C1 CONTROL"],
  [0x2028, 0x2029, "space", "LINE / PARAGRAPH SEPARATOR"],
  [0x2800, 0x2800, "space", "BRAILLE PATTERN BLANK"],
  [0x3000, 0x3000, "space", "IDEOGRAPHIC SPACE"],
  [0xfff9, 0xfffb, "strip", "INTERLINEAR ANNOTATION ANCHOR/SEPARATOR/TERMINATOR"],
];

const BLANK_LOOKALIKE_RE = /[\u{0000}-\u{0008}\u{000B}\u{000C}\u{000E}-\u{001F}\u{007F}-\u{009F}\u{2028}\u{2029}\u{2800}\u{3000}\u{FFF9}-\u{FFFB}]/u;
const BLANK_STRIP_G = /[\u{0000}-\u{0008}\u{000E}-\u{001F}\u{007F}-\u{0084}\u{0086}-\u{009F}\u{FFF9}-\u{FFFB}]/gu;

/** Ký tự trống ngoài Default_Ignorable ⇒ cách đọc nó; ký tự khác ⇒ `null`. */
export function blankLookalikeKind(cp: number): BlankLookalikeKind | null {
  for (const [from, to, kind] of BLANK_LOOKALIKE_RANGES) {
    if (cp < from) return null;
    if (cp <= to) return kind;
  }
  return null;
}

export function hasBlankLookalikes(text: string): boolean {
  return BLANK_LOOKALIKE_RE.test(text);
}

/**
 * Mọi ký tự trống ngoài Default_Ignorable (bảng trên) theo thứ tự — cho bộ kiểm căn cứ của Agent Runtime (M14-RR-TEXT-4:
 * tên bịa nối bằng U+2800/C0 phải bị đánh dấu như tên nối bằng ZWSP). `emojiSequence` luôn `false`.
 */
export function findBlankLookalikes(text: string): InvisibleOccurrence[] {
  if (!BLANK_LOOKALIKE_RE.test(text)) return [];
  const found: InvisibleOccurrence[] = [];
  let offset = 0;
  for (const ch of text) {
    const cp = ch.codePointAt(0)!;
    if (blankLookalikeKind(cp) !== null) found.push({ offset, codePoint: cp, emojiSequence: false });
    offset += ch.length;
  }
  return found;
}

/* ─────────────────────────── chuẩn hoá chữ HIỂN THỊ cho cổng tất định (M14) ─────────────────────────── */
//
// 🆕 M14 (M14-INJECTION-4/10, M14-PRIVACY-4) — MỘT bộ chuẩn hoá đứng trước MỌI cổng tất định (guard egress, che PII,
// bộ duyệt riêng tư, kiểm căn cứ của Agent Runtime). Gốc lỗi chung: cổng soi chữ THÔ bằng regex NFC/ASCII, còn Zalo
// VẼ chữ khác đi — ZWSP/soft hyphen/word joiner không hiện, NFD trông y hệt NFC, "０９１２" đọc như "0912". Cổng
// thấy "ch<ZWSP>ữa khỏi", người đọc thấy "chữa khỏi". Hai dạng, hai việc:
//   · `normalizeForGate`       — dạng HIỂN THỊ: bỏ ký tự vô hình (GIỮ chuỗi emoji ZWJ/VS16 hợp lệ) rồi NFC. Chạy luật
//                                 trên nó VÀ GỬI ĐI chính nó: thứ đã kiểm = thứ người đọc thấy (không NFKC — "10⁹ CFU"
//                                 phải giữ nguyên chỉ số trên).
//   · `normalizeForExtraction` — dạng TRÍCH: bỏ MỌI ký tự vô hình rồi NFKC (toàn độ rộng/chữ số toán học → ASCII,
//                                 "＠" → "@"). Chỉ để SO/TRÍCH (số, email, từ khoá), KHÔNG bao giờ gửi đi.
//   · `extractionView`         — dạng TRÍCH + bảng offset về chữ gốc: cho bên cần SỬA chữ gốc đúng chỗ khớp (che PII)
//                                 mà không NFKC phần còn lại của câu.
// Hàm thuần, không import thêm gì (P2 vẫn nạp được file này).
//
// 🆕 M14 vòng 2 (M14-RR-TEXT-4/5/11) — dạng TRÍCH đọc thêm, theo từng cụm (offset vẫn đúng từng cụm gốc):
//   · ký tự trống ngoài Default_Ignorable (`BLANK_LOOKALIKE_RANGES`): loại "strip" bỏ, loại "space" → " "
//     ("0912<U+2800>345<U+2800>678" đọc như "0912 345 678");
//   · gạch nối/gạch ngang/dấu trừ trông như "-" (U+2010–2015, U+2212, U+2043, U+02D7, U+FE58, U+FE63) → "-";
//   · MỌI chữ số thập phân (`\p{Nd}`: Ả Rập-Ấn "٠٩١٢", Devanagari… — NFKC KHÔNG gập chúng) → chữ số ASCII, và dấu tổ
//     hợp dính trên chữ số bị bỏ ("2" + dấu nặng tổ hợp vẫn là "2");
//   · KHÔNG NFKC một ký tự mà NFKC sinh ra chữ số nếu bản thân nó không phải chữ số (①, ², ½, ㍘…): trước đây "①0912345678"
//     thành "10912345678" (11 số, không mẫu SĐT nào khớp ⇒ SĐT lộ) và "½" bị nuốt vào chỗ che. Chúng giữ nguyên (NFC).

/**
 * Dạng HIỂN THỊ để kiểm VÀ gửi: bỏ ký tự điều khiển không vẽ gì (`BLANK_LOOKALIKE_RANGES` loại "strip", M14-RR-TEXT-4),
 * bỏ ký tự vô hình (giữ chuỗi emoji hợp lệ) → NFC. Khoảng trắng "lạ" (U+2800, U+3000, U+2028…) được GIỮ — chúng hiện ra
 * trên màn hình; luật của guard đọc chúng như dấu cách qua dạng khung (`governance/domain/gate-skeleton.ts`). Luỹ đẳng.
 */
export function normalizeForGate(text: string): string {
  const drawn = BLANK_LOOKALIKE_RE.test(text) ? text.replace(BLANK_STRIP_G, "") : text;
  return stripInvisibles(drawn, { keepEmojiSequences: true }).normalize("NFC");
}

/**
 * Dạng TRÍCH để so khớp — đúng `extractionView(text).text` (bỏ mọi ký tự vô hình/điều khiển, NFKC theo cụm, gập khoảng
 * trắng lạ/gạch/chữ số như trên). Không gửi đi (NFKC đổi "ﬁ" thành "fi"). Luỹ đẳng.
 */
export function normalizeForExtraction(text: string): string {
  return buildExtraction(text, false).text;
}

export interface ExtractionView {
  /** Chữ đã TRÍCH (`normalizeForExtraction` theo từng cụm ký tự) — chỉ để so khớp. */
  readonly text: string;
  /** `true` ⇒ `text === gốc` (không ký tự vô hình, NFKC không đổi gì) — offset trùng nhau, bỏ qua bảng. */
  readonly identity: boolean;
  /**
   * Khoảng [đầu, cuối) trong chữ GỐC của đoạn TRÍCH [from, to) — luôn trọn cụm ký tự gốc (ký tự nền + dấu tổ hợp).
   * Ký tự vô hình NẰM GIỮA đoạn thuộc về khoảng; ở hai mép thì không.
   */
  toOriginal(from: number, to: number): readonly [start: number, end: number];
}

const MARK_RE = /^\p{M}$/u;
const ND_RE = /^\p{Nd}$/u;
const ASCII_DIGIT_RE = /[0-9]/;
/** Gạch nối/gạch ngang/dấu trừ trông như "-" (U+FF0D thì NFKC đã gập). */
const DASH_LOOKALIKE_RE = /^[\u{02D7}\u{2010}-\u{2015}\u{2043}\u{2212}\u{FE58}\u{FE63}]$/u;
/** Có ít nhất một thứ dạng TRÍCH phải đổi ngoài NFKC — không có và NFKC không đổi gì ⇒ bảng đồng nhất. */
const NEEDS_VIEW_RE = new RegExp(
  `[${INVISIBLE_CHAR_CLASS}]|${BLANK_LOOKALIKE_RE.source}|[\\u{02D7}\\u{2010}-\\u{2015}\\u{2043}\\u{2212}\\u{FE58}\\u{FE63}]|[^\\P{Nd}0-9]|[0-9]\\p{M}`,
  "u",
);
const EXTRACT_CACHE = new Map<string, string>();
const EXTRACT_CACHE_MAX = 4096;

/**
 * Giá trị ASCII của một chữ số thập phân bất kỳ (`\p{Nd}`), hoặc `null`. Unicode bảo đảm mỗi khối `Nd` là 0–9 liền
 * nhau, bắt đầu từ số 0 (vài khối nằm sát nhau — chữ số toán học — vẫn là bội của 10) ⇒ giá trị = khoảng cách tới đầu
 * dãy `Nd` liền, mod 10.
 */
function asciiDigit(ch: string): string | null {
  if (ch.length === 1 && ch >= "0" && ch <= "9") return ch;
  if (!ND_RE.test(ch)) return null;
  const cp = ch.codePointAt(0)!;
  let run = 0;
  while (run < 100 && ND_RE.test(String.fromCodePoint(cp - run - 1))) run++;
  return String(run % 10);
}

/** Gập MỘT cụm (ký tự nền + dấu tổ hợp theo sau) thành dạng TRÍCH — xem đầu mục. */
function foldExtractionUnit(unit: string): string {
  const hit = EXTRACT_CACHE.get(unit);
  if (hit !== undefined) return hit;
  const base = String.fromCodePoint(unit.codePointAt(0)!);
  let out = asciiDigit(base);
  if (out === null && DASH_LOOKALIKE_RE.test(base)) out = "-";
  if (out === null) {
    const k = unit.normalize("NFKC");
    // M14-RR-TEXT-11 — ①/²/½ không phải chữ số: không để NFKC biến chúng thành chữ số dính vào số bên cạnh.
    out = ASCII_DIGIT_RE.test(k) ? unit.normalize("NFC") : k;
  }
  if (EXTRACT_CACHE.size < EXTRACT_CACHE_MAX) EXTRACT_CACHE.set(unit, out);
  return out;
}

/** Lõi chung của `extractionView` / `normalizeForExtraction`: `withMap = false` ⇒ không dựng bảng offset. */
function buildExtraction(text: string, withMap: boolean): { text: string; starts: number[]; ends: number[]; identity: boolean } {
  if (!NEEDS_VIEW_RE.test(text) && text.normalize("NFKC") === text) return { text, starts: [], ends: [], identity: true };
  const starts: number[] = [];
  const ends: number[] = [];
  let out = "";
  let unit = "";
  let unitStart = 0;
  let unitEnd = 0;
  const flush = (): void => {
    if (unit === "") return;
    const folded = foldExtractionUnit(unit);
    out += folded;
    if (withMap) {
      for (let k = 0; k < folded.length; k++) {
        starts.push(unitStart);
        ends.push(unitEnd);
      }
    }
    unit = "";
  };
  let offset = 0;
  for (const ch of text) {
    const at = offset;
    offset += ch.length;
    if (isInvisibleChar(ch)) continue;
    const blank = blankLookalikeKind(ch.codePointAt(0)!);
    if (blank === "strip") continue;
    if (blank === null && unit !== "" && MARK_RE.test(ch)) {
      unit += ch;
      unitEnd = offset;
      continue;
    }
    flush();
    unit = blank === "space" ? " " : ch;
    unitStart = at;
    unitEnd = offset;
  }
  flush();
  return { text: out, starts, ends, identity: false };
}

/**
 * Dạng TRÍCH kèm bảng offset. Gom "cụm" = một ký tự nền + các dấu tổ hợp theo sau (bỏ ký tự vô hình/điều khiển trước
 * khi gom ⇒ "c<ZWSP>̛" vẫn thành một cụm), gập từng cụm (`foldExtractionUnit`: chữ số → ASCII, gạch → "-", còn lại
 * NFKC — NFD tiếng Việt dựng lại thành NFC, "０" → "0"). Mỗi ký tự trích nhớ khoảng gốc của cụm sinh ra nó. Tuyến tính.
 */
export function extractionView(text: string): ExtractionView {
  const built = buildExtraction(text, true);
  if (built.identity) return { text, identity: true, toOriginal: (from, to) => [from, to] };
  const { starts, ends } = built;
  return {
    text: built.text,
    identity: false,
    toOriginal: (from, to) => {
      if (to <= from || from >= starts.length) {
        const p = from < starts.length ? starts[from]! : text.length;
        return [p, p];
      }
      return [starts[from]!, ends[Math.min(to, ends.length) - 1]!];
    },
  };
}

/* ─────────────────────────── trợ giúp cho test ─────────────────────────── */

/**
 * "U+200B@3" cho mỗi ký tự vô hình — để một khẳng định hỏng IN RA được thứ mắt không thấy
 * (`expect(describeInvisibles(out)).toEqual([])` hỏng ⇒ biết ngay ký tự nào, ở đâu).
 */
export function describeInvisibles(text: string): string[] {
  return findInvisibles(text).map((o) => `U+${o.codePoint.toString(16).toUpperCase().padStart(4, "0")}@${o.offset}`);
}

/** Đầu và cuối của mọi khoảng — mẫu thử phủ đủ bảng mà không lặp 4.000+ điểm của khối E0000. */
export const INVISIBLE_PROBES: readonly string[] = INVISIBLE_RANGES.flatMap(([from, to]) => (from === to ? [from] : [from, to]));
