// Ported verbatim from dilim-agent-os (platform/src/modules/governance/domain/pii-patterns.ts @ 12628f6),
// minus the egress foreign-script check. Ticket/doc references below (INV-9, M14-…, docs/…) point into
// agent-os. Legal basis today is Luật 91/2025/QH15 + NĐ 356/2025 (NĐ 13/2023 was replaced on 01/01/2026).
// Names and addresses are NOT caught here — `maskForAI` closes that gap with caller-supplied known values.
//
// Mẫu nhận diện PII trên đường VÀO (INV-9, `P1-2` phần ingress). Luật thuần, không I/O.
//
// ⚠️ FILE NÀY MANG RỦI RO PHÁP LÝ THẬT — Nghị định 13/2023 (`Q4`, docs/01 §7). Sửa nó là sửa
// ranh giới dữ liệu cá nhân nào được phép rời công ty.
//
// ── Nói thẳng giới hạn của cách làm này ──────────────────────────────────────
// Đây là bộ MẪU, không phải bộ phân loại. Nó bắt được dữ liệu có HÌNH DẠNG cố định (số điện
// thoại, email, số căn cước) và **không** bắt được HỌ TÊN hay ĐỊA CHỈ — hai thứ cũng là dữ
// liệu cá nhân theo Nghị định 13. Ghi rõ ở đây thay vì để người đọc code suy ra, vì khoảng
// cách giữa "đã có redactPII()" và "đã tuân thủ Nghị định 13" là chỗ dễ tự lừa mình nhất.
//
// Hệ quả phải chấp nhận, và nó có ích: một câu hỏi chứa họ tên khách vẫn đi tới nhà cung cấp
// LLM. Cái đóng khoảng cách đó là chính sách sản phẩm (đừng dán hồ sơ khách vào ô chat) +
// đường LLM local (Ollama), không phải thêm regex họ tên — một mẫu bắt họ tên tiếng Việt sẽ
// ăn luôn tên sản phẩm và tên bệnh, và làm hỏng đúng những câu hỏi hệ này sinh ra để phục vụ.
//
// ── Vì sao THỨ TỰ trong mảng là một phần của thiết kế ───────────────────────
// Mẫu chạy TUẦN TỰ trên cùng một chuỗi, mẫu trước ăn trước. Số thẻ 16 chữ số phải đứng trước
// số điện thoại, nếu không mẫu điện thoại sẽ cắn mất một khúc và để lại phần đuôi lộ thiên —
// che một nửa còn tệ hơn không che, vì nó trông như đã che.

import type { PiiKind } from "./types.js";

export interface PiiPattern {
  kind: PiiKind;
  /** Bắt buộc có cờ `g` — `String.replace` cần nó để thay MỌI lần xuất hiện, không chỉ lần đầu. */
  pattern: RegExp;
  /** Chuỗi thay thế. Cố ý nói bằng tiếng Việt: nó đi vào prompt, và model cần hiểu là dữ liệu bị ẩn. */
  placeholder: string;
  /**
   * 🆕 M14 vòng 2 — khớp này KHÔNG phải PII (giữ nguyên chữ). Nhận chuỗi khớp và các nhóm bắt. Cho những ngoại lệ mà
   * viết thẳng vào regex sẽ làm mẫu khó đọc (và dễ bậc hai) — vd mã tài khoản kế toán "1121 1122" sau "tài khoản".
   * Hàm thuần, không regex không trần.
   *
   * 🆕 M14-R3-TEXT-2 — `ctx`: chuỗi ĐANG quét và offset của khớp, để ngoại lệ nhìn ngữ cảnh quanh khớp (mã ngân hàng/"STK"
   * trong ±3 từ ⇒ không miễn). Chỉ đọc một cửa sổ có trần quanh `index` — giữ tuyến tính.
   */
  exempt?: (match: string, groups: readonly (string | undefined)[], ctx: PiiMatchContext) => boolean;
}

/** Ngữ cảnh của một lần khớp: `input` là chuỗi mẫu đang quét (dạng TRÍCH, chỗ đã che bị lấp), `index` là offset khớp. */
export interface PiiMatchContext {
  readonly input: string;
  readonly index: number;
}

/**
 * Ngân hàng/ví hay đứng giữa từ khoá và số ("STK ACB: 12345678", "Tài khoản VCB - 1903…", M14-RR-TEXT-6). Dạng gập
 * chữ thường, không dấu cách thừa; khớp với cờ `i`. Trùng tên người/địa danh không sao: mẫu vẫn cần TỪ KHOÁ STK đứng
 * trước và dãy số ngay sau.
 */
const BANK_CODES = String.raw`vietcombank|vcb|vietinbank|vtb|ctg|bidv|agribank|agr|techcombank|tcb|mbbank|mb|acb|vpbank|vpb|sacombank|stb|tpbank|tpb|hdbank|hdb|vib|shb|ocb|msb|seabank|eximbank|eib|scb|lpbank|lpb|lienvietpostbank|abbank|abb|namabank|nab|bacabank|bab|pvcombank|pvb|kienlongbank|klb|vietabank|vab|ncb|pgbank|saigonbank|sgb|baovietbank|bvb|bvbank|gpbank|oceanbank|cbbank|vietbank|vccb|dongabank|dab|shinhan|woori|hsbc|citibank|uob|momo|zalopay|viettelpay|viettel money|timo|cake|ubank|tnex`;

/**
 * "tài khoản 1121 1122", "tk 111 112 131": mã tài khoản KẾ TOÁN — 2 nhóm 3–4 số hoặc 3 nhóm 3 số, cách bằng khoảng
 * trắng. Chuỗi đã là phần số của một khớp STK (≤ 19 số) ⇒ ngắn. Đây chỉ là HÌNH; từng nhóm còn phải là mã thật
 * (`isAccountingCode`).
 */
const ACCOUNTING_CODES_RE = /^(?:\d{3,4}\s\d{3,4}|\d{3}\s\d{3}\s\d{3})$/;
/**
 * 🆕 M14-R3-TEXT-2 — mã tài khoản CẤP 1 có thật (TT200/2014 ∪ TT133/2016 ∪ 161 của QĐ15 cũ). Trước vòng 3 luật chỉ đòi
 * "số đầu 1–9" ⇒ STK thật "190 365 412", "1903 6541" lọt thành "mã kế toán". Mã cấp 1 không bao giờ chứa số 0, và chỉ
 * có ~75 mã: một STK 9 số viết 3-3-3 mà cả ba nhóm đều trùng mã thật là cực hiếm (~0,06%).
 */
const ACCOUNTING_L1: ReadonlySet<string> = new Set(
  (
    "111 112 113 121 128 131 133 136 138 141 151 152 153 154 155 156 157 158 161 171 211 212 213 214 215 217 221 222 " +
    "228 229 241 242 243 244 331 333 334 335 336 337 338 341 343 344 347 352 353 356 357 411 412 413 414 417 418 419 " +
    "421 441 461 466 511 515 521 611 621 622 623 627 631 632 635 641 642 711 811 821 911"
  ).split(" "),
);
/** Một nhóm là mã TK kế toán: cấp 1 (3 số, có trong danh mục) hoặc cấp 2 (cấp 1 + một số 1–9). */
function isAccountingCode(group: string): boolean {
  if (group.length === 3) return ACCOUNTING_L1.has(group);
  return group.length === 4 && ACCOUNTING_L1.has(group.slice(0, 3)) && group[3] !== "0";
}
/** Từ khoá TRƠN — "tài khoản"/"tk" không kèm "số", "ngân hàng" hay mã ngân hàng. */
const ACCOUNTING_LEAD_RE = /^(?:tài\s*khoản|tk)[\s:]*$/iu;
/** Từ ngữ cảnh ĐƠN HÀNG/sàn TMĐT đứng ngay trước một dãy 13–19 số ⇒ mã đơn, không phải STK (mẫu STK trần bên dưới). */
const ORDER_CONTEXT = String.raw`mã\s?đơn(?:\s?hàng)?|đơn(?:\s?hàng)?|mã\s?vận\s?đơn|vận\s?đơn|order(?:\s?id)?|tracking|tiktok(?:\s?shop)?|lazada|shopee|tiki|sendo`;
/**
 * Ngữ cảnh đơn hàng NGAY TRƯỚC dãy số (neo `$` trên đoạn chữ đứng trước). Cho thêm ≤ 2 mẩu "số"/"id"/tên sàn chen giữa.
 * Mọi lượng từ có trần ⇒ cụm dài nhất ~50 ký tự; người gọi chỉ đưa 80 ký tự đứng trước.
 */
const ORDER_BEFORE_RE = new RegExp(
  String.raw`(?<![\p{L}\p{N}])(?:${ORDER_CONTEXT})(?:[\s:#.\-]{1,3}(?:${ORDER_CONTEXT}|số|id|no|code)){0,2}[\s:#.\-]{0,3}$`,
  "iu",
);

/**
 * 🆕 M14-R3-TEXT-2 — dấu hiệu NGÂN HÀNG quanh một khớp: "STK" hoặc một mã ngân hàng/ví (`BANK_CODES`), trọn từ. Có nó
 * trong ±3 từ ⇒ dãy số là STK thật, mọi ngoại lệ "mã kế toán"/"mã đơn" bị bỏ: "tài khoản 190 365 412 ACB",
 * "STK: tài khoản 1903 6541", "CK đơn 21510001234567 BIDV". Không tính "ngân hàng" trơn: TK 112 CHÍNH LÀ "tiền gửi ngân
 * hàng" — kế toán viết hai chữ đó cạnh mã hằng ngày.
 */
const BANK_NEAR_RE = new RegExp(String.raw`(?<![\p{L}\p{N}])(?:stk|${BANK_CODES})(?![\p{L}\p{N}])`, "iu");
/** Cửa sổ ký tự mỗi bên để lấy ≤ 3 từ — có trần ⇒ chi phí hằng số mỗi khớp. */
const NEAR_WINDOW = 64;

/** ≤ 3 từ ngay trước `from` và ≤ 3 từ ngay sau `to` (tách theo khoảng trắng) có dấu hiệu ngân hàng không. */
function bankContextNear(input: string, from: number, to: number): boolean {
  const start = Math.max(0, from - NEAR_WINDOW);
  const before = input.slice(start, from).split(/\s+/).filter((w) => w !== "");
  // Cửa sổ cắt giữa một từ ⇒ bỏ mẩu cụt đầu tiên (không để "xxacb" thành "acb").
  if (start > 0 && !/\s/.test(input[start - 1] ?? " ")) before.shift();
  const end = Math.min(input.length, to + NEAR_WINDOW);
  const after = input.slice(to, end).split(/\s+/).filter((w) => w !== "");
  if (end < input.length && !/\s/.test(input[end] ?? " ")) after.pop();
  return BANK_NEAR_RE.test(before.slice(-3).join(" ")) || BANK_NEAR_RE.test(after.slice(0, 3).join(" "));
}

/**
 * 🆕 M14-R3-TEXT-1 — "đuôi TIỀN" đứng ngay trước: dãy nhóm-nghìn/thập phân `\d{1,3}(?:[.,]\d{3})*` + "." hoặc ",". SĐT/CCCD
 * không bao giờ dính sau nó ("2.000.000.000 đ": đuôi "000.000.000" mở bằng 0 — M14-RR-TEXT-12). Bản vòng 2 viết
 * `(?<!\d[.,])` (MỌI chữ số + dấu) ⇒ danh sách "0903123456,0912345678" (dán từ Excel/CSV) để lộ mọi số sau số đầu. Nay dãy
 * đứng trước phải ĐÚNG hình tiền: bắt đầu từ ranh giới (không sau chữ số, ".", ",", "+" hay "chữ số + khoảng trắng" — nhóm
 * cuối "567" của "001 203 004 567," hay "678" của "0912 345 678," không phải số tiền) và nhóm đầu ≤ 3 số ("0903123456" 10
 * số liền không phải tiền). Lượng từ có trần ⇒ chi phí hằng số mỗi vị trí.
 */
const AFTER_MONEY_GUARD = String.raw`(?<!(?<![\d.,+]|\d\s)\d{1,3}(?:[.,]\d{3}){0,8}[.,])`;

/** "tk 12.09.2025": ngày tháng, không phải số tài khoản. */
const DATE_SHAPE_RE = /^(?:0?[1-9]|[12]\d|3[01])[./-](?:0?[1-9]|1[0-2])[./-](?:\d{2}|\d{4})$/;

/**
 * Chuỗi thay thế phải KHÔNG khớp lại bất kỳ mẫu nào — nếu không thì lần quét thứ hai (lịch sử
 * hội thoại đi qua nhiều lượt) sẽ che chồng lên chính nó và số đếm phình vô nghĩa. Không mẫu
 * nào dưới đây khớp chữ cái tiếng Việt trong ngoặc vuông, nên tính chất này giữ được.
 */
const HIDDEN = (what: string) => `[đã ẩn: ${what}]`;

export const PII_PATTERNS: PiiPattern[] = [
  {
    // Email — mẫu ít gây tranh cãi nhất và cũng phổ biến nhất trong câu hỏi của sale.
    //
    // 🔴 Phần trước `@` có TRẦN `{1,64}` (RFC 5321: local-part ≤ 64) — đó là thứ làm mẫu TUYẾN TÍNH.
    // Bản cũ `[…]+@` là bậc hai: trên một dãy chữ dài không có `@`, MỖI vị trí bắt đầu ăn hết dãy rồi lùi
    // từng ký tự tìm `@` — 100 000 ký tự "x" tốn ~20 giây trên luồng chính (đo 24/09/2026, M10: tệp đính kèm
    // đưa tới 100 000 ký tự vào đây, tin chat thì ≤ 1 000 nên chưa ai thấy). Với trần, mỗi vị trí tốn
    // ≤ 64 bước ⇒ O(64·n). Khớp GIỐNG HỆT bản cũ trên mọi email thật; chỗ khác duy nhất: một dãy liền
    // > 64 ký tự trước `@` (không phải email hợp lệ) chỉ bị che 64 ký tự cuối. Phần sau `@` không cần
    // trần: miền không chứa `@` nên mỗi miền chỉ bị quét lại bởi ≤ 64 vị trí bắt đầu đứng trước nó.
    // Canh bằng `tests/pii-redaction-linear.test.ts` (bảng so với mẫu cũ + đầu vào đối kháng 100 KB).
    kind: "email",
    pattern: /[A-Za-z0-9._%+-]{1,64}@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g,
    placeholder: HIDDEN("email"),
  },
  {
    // Thẻ ngân hàng 16 chữ số, có thể nhóm 4-4-4-4. ĐỨNG TRƯỚC số điện thoại (xem đầu file).
    kind: "bank-card",
    pattern: /(?<!\d)\d{4}(?:[\s.-]?\d{4}){3}(?!\d)/g,
    placeholder: HIDDEN("số thẻ"),
  },
  {
    // CCCD 12 chữ số liền. Không nhận 9 chữ số trần ở đây — xem mẫu có từ khoá bên dưới.
    kind: "national-id",
    pattern: /(?<!\d)\d{12}(?!\d)/g,
    placeholder: HIDDEN("số căn cước"),
  },
  {
    // 🆕 M14-PRIVACY-3 — CCCD 12 số VIẾT NHÓM 3-3-3-3 ("001 099 012 345") hoặc 4-4-4 ("0790 9200 1234"). ĐỨNG TRƯỚC
    // số điện thoại: trước M14 mẫu SĐT cắn 9 số đầu thành "[đã ẩn: số điện thoại] 345" (nhóm cuối lộ) và kho giá trị
    // lệnh M07 nhận "001 099 012" làm SĐT. Bắt buộc mở bằng `0` (mã tỉnh 001–096): "100.000.000.000 đồng" (tiền,
    // nhóm 3) không bao giờ khớp. Nhóm lặp tất định ⇒ tuyến tính.
    // M14-RR-TEXT-12: "1.000.000.000.000 đồng" (nghìn tỷ) có đuôi "000.000.000.000" mở bằng 0 ⇒ chặn khi đứng sau một
    // "đuôi tiền". 🆕 M14-R3-TEXT-1: CHỈ đuôi tiền (`AFTER_MONEY_GUARD`), không mọi "<số>," — danh sách
    // "001 203 004 567,001 203 004 568" phải che trọn CẢ HAI số, đúng loại căn cước.
    kind: "national-id",
    pattern: new RegExp(
      String.raw`(?<!\d)${AFTER_MONEY_GUARD}0(?:\d{2}(?:[\s.-]?\d{3}){3}|\d{3}(?:[\s.-]?\d{4}){2})(?!\d)`,
      "gu",
    ),
    placeholder: HIDDEN("số căn cước"),
  },
  {
    // CMND/CCCD khi đi kèm TỪ KHOÁ. Cần từ khoá vì 9 chữ số trần trùng hình dạng với mã sản
    // phẩm, mã đơn hàng và số công bố — che hết chúng là làm hỏng đúng loại câu hỏi phổ biến
    // nhất của sale ("tra giúp em đơn 123456789").
    //
    // Khoảng trắng sau từ khoá viết `\s*(?:(?:số|no\.?|:)\s*)?` chứ không `\s*(?:…)?\s*`: cùng MỘT tập
    // chuỗi khớp (và cùng nhóm 1), nhưng bản cũ có hai `\s*` kề nhau tranh cùng dãy khoảng trắng khi từ
    // phụ vắng ⇒ "cccd" + 100 000 dấu cách là bậc hai. Sửa cùng đợt với email (M10).
    kind: "national-id",
    pattern:
      /((?:cccd|cmnd|cmt|căn\s*cước|chứng\s*minh(?:\s*(?:nhân\s*dân|thư))?)\s*(?:(?:số|no\.?|:)\s*)?)(?<!\d)\d{9,12}(?!\d)/gi,
    placeholder: `$1${HIDDEN("số căn cước")}`,
  },
  {
    // 🆕 M14-PRIVACY-1 — số tài khoản ngân hàng khi đi kèm TỪ KHOÁ ("STK 1903 6541 2340 18", "số tài khoản: 0071…",
    // "tk 0351000123456"). STK Việt Nam dài 6–19 số (VCB 13, TCB 14, BIDV 14, MB 10–13, có ngân hàng cho dùng SĐT làm
    // STK) ⇒ có từ khoá thì 6–19 số, cho phép cách/chấm/gạch. Từ khoá giữ lại qua `$1` như mẫu CCCD; biên trái
    // "không phải chữ/số" để "tk" không khớp giữa một từ. Khoảng trắng viết `\s*(?:(?:số|:)\s*)?` (không hai `\s*` kề
    // nhau — cùng lý do mẫu CCCD). Security-model §5: tài khoản ngân hàng là D3.
    //
    // 🆕 M14-RR-TEXT-6 — dạng thật phổ biến nhất có CHỮ CHEN giữa từ khoá và số: "STK ACB: 12345678", "STK VPBank
    // 123456789", "stk là 1903654123", "Tài khoản VCB - 1903654123". Cho tối đa 3 mẩu chen, mỗi mẩu là "số"/"là"/"ngân
    // hàng"/một mã ngân hàng-ví (`BANK_CODES`, trọn từ) hoặc ":"/"-". KHÔNG cho chữ bất kỳ: "tài khoản khách đã chuyển
    // 500000" là số tiền. Mỗi mẩu bắt buộc có chữ/dấu (không rỗng) ⇒ các `\s*` không kề nhau; `{0,3}` ⇒ tuyến tính.
    //
    // Ngoại lệ (`exempt`, M14-RR-PRIVACY-1 dương tính giả): "tài khoản 1121 1122 tháng 9" (mã tài khoản KẾ TOÁN — Office
    // chạy cùng hệ kế toán, "TK 1121" là ngôn ngữ hằng ngày) và "tk 12.09.2025" (ngày). Chỉ khi từ khoá TRƠN ("tài
    // khoản"/"tk" — không "stk", "số tài khoản", "ngân hàng", mã ngân hàng) và số là 2 nhóm 3–4 số hoặc 3 nhóm 3 số, số
    // đầu 1–9. Đánh đổi đã chọn: STK 8 số viết nhóm "1903 6541" sau "tài khoản" trơn KHÔNG bị che (hiếm; STK viết nhóm
    // thường ≥ 10 số, và "STK …"/"số tài khoản …" vẫn che).
    //
    // 🆕 M14-R3-TEXT-2 — ngoại lệ mã kế toán hẹp lại: (1) từng nhóm phải là mã TK có thật (`isAccountingCode`: cấp 1 trong
    // danh mục TT200/TT133, cấp 2 = cấp 1 + một số 1–9) — "190 365 412", "1903 6541" có số 0 nên không bao giờ là mã;
    // (2) có "STK"/mã ngân hàng-ví trong ±3 từ ("tài khoản 190 365 412 ACB", "STK: tài khoản 1903 6541") ⇒ không miễn.
    // Ngoại lệ NGÀY giữ nguyên (hình ngày chặt: ngày ≤ 31, tháng ≤ 12, cùng dấu phân cách) — "tk 12.09.2025 rồi STK …".
    kind: "bank-account",
    pattern: new RegExp(
      String.raw`((?<![\p{L}\p{N}])(?:stk|số\s*(?:tài\s*khoản|tk)|tài\s*khoản(?:\s*ngân\s*hàng)?|tk)(?:\s*(?:(?:số|là|ngân\s*hàng|${BANK_CODES})(?![\p{L}\p{N}])|[:\-]))` +
        String.raw`{0,3}\s*)(?<!\d)\d(?:[\s.-]?\d){5,18}(?!\d)`,
      "giu",
    ),
    placeholder: `$1${HIDDEN("số tài khoản")}`,
    exempt: (match, groups, ctx) => {
      const lead = groups[0] ?? "";
      const digits = match.slice(lead.length);
      if (DATE_SHAPE_RE.test(digits)) return true;
      return (
        ACCOUNTING_LEAD_RE.test(lead) &&
        ACCOUNTING_CODES_RE.test(digits) &&
        digits.split(/\s/).every(isAccountingCode) &&
        !bankContextNear(ctx.input, ctx.index, ctx.index + match.length)
      );
    },
  },
  {
    // 🆕 M14-PRIVACY-1 — dãy 13–19 chữ số LIỀN không từ khoá ("chuyển về 21510001234567 BIDV"): không SĐT/CCCD/MST
    // nào dài thế (thẻ 16 số đã bị mẫu thẻ ăn trước), nên gần như luôn là STK. Ngoại lệ hẹp: mã vạch sản phẩm
    // (EAN-13/GTIN, "mã vạch 8936012345678") — câu hỏi sản phẩm thật của sale; che nó là làm hỏng câu hỏi. Và SĐT
    // quay số quốc tế viết liền "0084912345678" (13 số) để mẫu SĐT bên dưới nhận đúng loại.
    //
    // 🆕 M14 vòng 2 (dương tính giả của M14-PRIVACY-1) — mã đơn sàn TMĐT cũng 13–19 số liền: TikTok "576543210987654321",
    // Lazada "358123456789012". Ngoại lệ CHỈ khi ngay trước là từ ngữ cảnh ĐƠN HÀNG tường minh (đơn/mã đơn/vận đơn/order/
    // tracking/tiktok/lazada/shopee/tiki/sendo, cho thêm ≤ 2 mẩu "số"/"id"/tên sàn chen giữa). Đánh đổi đã chọn: GIỮ luật
    // trần (không đòi ngữ cảnh ngân hàng) — che nhầm một mã đơn chỉ làm câu hỏi kém đi, bỏ sót một STK là lộ dữ liệu D3;
    // mã đơn KHÔNG có từ ngữ cảnh vẫn bị che. Mọi lượng từ trong lookbehind có trần ⇒ chi phí hằng số mỗi vị trí.
    //
    // 🆕 M14-R3-TEXT-2 — ngữ cảnh đơn hàng chuyển từ lookbehind sang `exempt` để xét thêm ngữ cảnh NGÂN HÀNG: "CK đơn
    // 21510001234567 BIDV" có "đơn" đứng trước nhưng "BIDV" ngay sau ⇒ STK thật, che. Cùng tập chuỗi được miễn như cũ khi
    // quanh đó không có "STK"/mã ngân hàng-ví (±3 từ).
    kind: "bank-account",
    pattern: new RegExp(
      String.raw`(?<!\d)(?=\d{13,19}(?!\d))(?!0084\d{9}(?!\d))(?<!(?:mã\s?vạch|barcode|ean(?:-?13)?|gtin)[\s:#]{0,3})\d{13,19}(?!\d)`,
      "giu",
    ),
    placeholder: HIDDEN("số tài khoản"),
    exempt: (match, _groups, ctx) =>
      ORDER_BEFORE_RE.test(ctx.input.slice(Math.max(0, ctx.index - 80), ctx.index)) &&
      !bankContextNear(ctx.input, ctx.index, ctx.index + match.length),
  },
  {
    // Mã số thuế cá nhân dạng 10-3. Chỉ nhận dạng có gạch nối: 10 chữ số trần lẫn với quá
    // nhiều thứ khác (và phần lớn MST bắt đầu bằng 0 nên đã rơi vào mẫu điện thoại).
    kind: "tax-id",
    pattern: /(?<!\d)\d{10}-\d{3}(?!\d)/g,
    placeholder: HIDDEN("mã số thuế"),
  },
  {
    // Số điện thoại Việt Nam: `0…` hoặc `+84…`/`84…`, cho phép dấu cách/chấm/gạch xen giữa.
    //
    // Cố ý KHÔNG bắt đầu số 1800/1900: đó là tổng đài dịch vụ công bố công khai, không phải
    // dữ liệu cá nhân. Che chúng vừa vô ích vừa làm hỏng câu hỏi "tổng đài của mình là gì".
    // Chúng không khớp mẫu này vì mẫu đòi tiền tố `0` hoặc `84`.
    //
    // 🆕 M14-PRIVACY-2 — thêm các dạng thật hay gặp: "(+84) 912 345 678" (danh thiếp/chữ ký email), "0084…" (quay số
    // quốc tế — trước M14 "0084 912 345 678" chỉ che một phần, đuôi "678" lộ), mã vùng trong ngoặc "(028) 3823 4567",
    // và gạch ngang dài "0912–345–678" (bàn phím iOS tự đổi "--"). `0084` đứng TRƯỚC `0` trong phép hoặc.
    //
    // 🆕 M14-RR-TEXT-5 — dạng người Việt gõ thật: "0912 - 345 - 678", hai dấu cách "0912  345  678", "+84 (0) 912 …",
    // "0912/345/678", "0912_345_678". Dấu phân cách giữa hai chữ số: `\s{1,3}` HOẶC một dấu `-./_` có ≤ 3 khoảng trắng
    // mỗi bên — có TRẦN ⇒ tuyến tính. Gạch nối/dấu trừ Unicode (U+2011, U+2212…), U+2800, chữ số Ả Rập-Ấn, dấu tổ hợp
    // trên chữ số đã được `extractionView` gập về "-", " ", ASCII trước khi mẫu chạy.
    //
    // 🆕 M14-RR-TEXT-12 — "Doanh thu 2.000.000.000 đ": đuôi "000.000.000" mở bằng 0 từng bị che thành SĐT. SĐT không
    // bao giờ dính sau một "đuôi tiền" "<nhóm nghìn>." / "<nhóm nghìn>," (`AFTER_MONEY_GUARD`, vòng 3). Và dãy nhóm-nghìn "0xx.xxx.xxx đ" có đơn vị tiền theo sau
    // không phải SĐT. Hai ngoại lệ nữa: ngày "05/06/2026" (dấu "/" mới được nhận làm phân cách — "05/06/2026 10 đơn" không
    // được thành một SĐT) — ngày cùng một dấu phân cách hai lần, ngày ≤ 2 số.
    // Và giờ: `(?<!\d:)` — "14:05 25/09/2026" (biến `{{time}}` của Router) từng thành SĐT "0525092026" vì phút
    // mở bằng 0; SĐT không bao giờ dính ngay sau "<chữ số>:".
    //
    // 🆕 M14-R3-TEXT-1 — chặn "sau <chữ số>." / "sau <chữ số>," của vòng 2 (`(?<!\d[.,])`) thu lại thành `AFTER_MONEY_GUARD`
    // (chỉ khi dãy đứng trước ĐÚNG hình tiền): "sđt 0903123456,0912345678" từng lộ số thứ hai, danh sách ba số lộ hai.
    kind: "phone",
    pattern: new RegExp(
      String.raw`(?<!\d)(?<!\d:)${AFTER_MONEY_GUARD}(?!0\d([./-])\d{1,2}\1\d{2,4}(?!\d))(?!0\d{2}(?:[\s.,]\d{3}){1,6}\s?(?:đồng|đ|₫|vnđ|vnd)(?![\p{L}\p{N}]))` +
        String.raw`(?:(?:\(\+?84\)|\+?84|0084)(?:\s{0,3}\(0\))?|\(0\d{1,3}\)|0)(?:\s{0,3}[-./_\u{2013}\u{2014}]\s{0,3}|\s{1,3})?\d(?:(?:\s{0,3}[-./_\u{2013}\u{2014}]\s{0,3}|\s{1,3})?\d){7,9}(?!\d)`,
      "giu",
    ),
    placeholder: HIDDEN("số điện thoại"),
  },
];
