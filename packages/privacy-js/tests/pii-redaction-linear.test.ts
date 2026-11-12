// Mẫu PII chạy TUYẾN TÍNH (M10, 24/09/2026). `redactPII` chạy trên luồng chính của P1; từ M10 nó nhận chữ
// chiếu của tệp đính kèm (tới 100 000 ký tự) chứ không chỉ tin chat ≤ 1 000 ký tự. Mẫu email cũ
// `[…]+@…` là bậc hai: 100 000 ký tự "x" tốn ~20 giây ⇒ một tệp .txt treo MỌI kênh. Bộ này:
//   1. đầu vào đối kháng 100 KB cho từng mẫu ⇒ mỗi lần < 250 ms (đỏ-nếu-gỡ: mẫu cũ quá giờ vitest);
//   2. bảng so với MẪU CŨ (chép nguyên văn dưới đây) trên email/CCCD thật ⇒ khớp giống hệt từng byte;
//   3. ca khác biệt DUY NHẤT đã chấp nhận (dãy > 64 ký tự trước `@`) được ghi thành test.

import { describe, expect, it } from "vitest";
import { redactPII } from "../src/redact.js";
import { PII_PATTERNS } from "../src/pii-patterns.js";

/** Hai mẫu TRƯỚC khi sửa — chỉ để so hành vi, không dùng ở đâu khác. */
const OLD_EMAIL = /[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g;
const OLD_ID_KEYWORD =
  /((?:cccd|cmnd|cmt|căn\s*cước|chứng\s*minh(?:\s*(?:nhân\s*dân|thư))?)\s*(?:số|no\.?|:)?\s*)(?<!\d)\d{9,12}(?!\d)/gi;

function patternOf(kind: string, index = 0): RegExp {
  return PII_PATTERNS.filter((p) => p.kind === kind)[index]!.pattern;
}

function matches(re: RegExp, text: string): string[] {
  return [...text.matchAll(new RegExp(re.source, re.flags))].map((m) => `${m.index}:${m[0]}`);
}

const N = 100_000;
const ADVERSARIAL: readonly [string, string][] = [
  ["dãy chữ không @", "x".repeat(N)],
  ["dãy ký tự local-part hỗn hợp", "ab.cd-ef_gh%ij+kl".repeat(Math.floor(N / 17))],
  ["a. lặp", "a.".repeat(N / 2)],
  ["a@ lặp", "a@".repeat(N / 2)],
  ["64 ký tự + @ + miền dài không TLD", `${"a".repeat(64)}@${"a.".repeat(N / 2 - 40)}1`],
  ["63 ký tự + @ lặp", `${"a".repeat(63)}@`.repeat(Math.floor(N / 64))],
  ["cccd + 100 000 dấu cách", `cccd${" ".repeat(N)}`],
  ["chứng minh + 100 000 dấu cách", `chứng minh${" ".repeat(N)}`],
  ["cccd lặp", "cccd ".repeat(N / 5)],
  ["chữ số liền", "0".repeat(N)],
  ["0 cách", "0 ".repeat(N / 2)],
  ["+84 lặp", "+84 ".repeat(N / 4)],
  ["nhóm 4 số chấm", "1234.".repeat(N / 5)],
  // 🆕 M14 (PRIVACY-1/2/3) — mẫu STK có từ khoá, STK trần 13–19 số (+ ngoại lệ mã vạch), CCCD nhóm, SĐT (+84)/(028)/gạch dài.
  ["stk + 100 000 dấu cách", `stk${" ".repeat(N)}`],
  ["số tài khoản lặp", "số tài khoản ".repeat(N / 13)],
  ["tk 1 lặp", "tk 1 ".repeat(N / 5)],
  ["mã vạch + dấu cách lặp", "mã vạch   ".repeat(N / 10)],
  ["0 nhóm 3 lặp", "012 345 ".repeat(N / 8)],
  ["(+84) lặp", "(+84) ".repeat(N / 6)],
  ["(028 lặp", "(028".repeat(N / 4)],
  ["gạch dài giữa số", "0\u{2013}".repeat(N / 2)],
  ["chữ toàn độ rộng + ZWSP", "\u{FF10}\u{200B}".repeat(N / 2)],
  // 🆕 M14 vòng 2 (TEXT-5/6/11/12 + dương tính giả PRIVACY-1) — phân cách SĐT rộng hơn, STK có chữ chen, ngoại lệ mã đơn,
  // ngày, tiền nhóm nghìn, chữ số Nd/ký tự trống mà dạng TRÍCH gập.
  ["0 - lặp", "0 - ".repeat(N / 4)],
  ["0 + 3 dấu cách lặp", "0   ".repeat(N / 4)],
  ["0 / lặp", "0/".repeat(N / 2)],
  ["+84 (0) lặp", "+84 (0) ".repeat(N / 8)],
  ["000 nhóm nghìn cách lặp", "000 ".repeat(N / 4)],
  ["000. nhóm nghìn chấm lặp", "000.".repeat(N / 4)],
  ["ngày 05/06/ lặp", "05/06/".repeat(N / 6)],
  ["stk ACB : - lặp", "stk ACB : - ".repeat(N / 12)],
  ["stk + chuỗi mã ngân hàng", `stk${" vcb".repeat(N / 4)}`],
  ["tài khoản là số lặp", "tài khoản là số ".repeat(N / 16)],
  ["đơn tiktok + dãy số", `${"đơn tiktok ".repeat(N / 22)}${"1".repeat(N / 2)}`],
  ["mã đơn lặp + 13 số", "mã đơn 1234567890123 ".repeat(N / 21)],
  ["chữ số Ả Rập-Ấn cách", "\u{0660} ".repeat(N / 2)],
  ["U+2800 giữa số", "0\u{2800}".repeat(N / 2)],
  ["① trước số", "\u{2460}0".repeat(N / 2)],
  ["dấu tổ hợp trên số", "0\u{0323}".repeat(N / 2)],
];

// Đo riêng lẻ (24/09/2026, M1): mọi đầu vào 1–45 ms; mẫu cũ ~20 000 ms trên "x" × 100 000. Lấy MIN của 3 lần
// và trần 500 ms: chạy cùng cả bộ test (máy bận) một lần đo đơn lẻ đã lên 800 ms — min loại nhiễu lịch CPU,
// còn trần vẫn cách bản bậc hai 40 lần.
describe("tuyến tính — đầu vào đối kháng 100 KB", () => {
  it.each(ADVERSARIAL)("%s ⇒ < 500 ms", (_, text) => {
    let best = Number.POSITIVE_INFINITY;
    for (let i = 0; i < 3; i++) {
      const t0 = performance.now();
      redactPII(text);
      best = Math.min(best, performance.now() - t0);
    }
    expect(best).toBeLessThan(500);
  });
});

const EMAIL_CORPUS: readonly string[] = [
  "gửi về an.nguyen@dilim.vn nhé",
  "Email: HR@DILISUPPLEMENT.COM, cc sale+team@mail.co.uk",
  "a@b.co",
  "nhiều: x@y.io;z_1%2@sub.dom-ain.com.vn.",
  "dính liền a@b.com.x@c.com",
  "không phải email: @dilim, a@b, a@.com, a@b.c",
  "thư 'first.last-01@gmail.com' (cá nhân)",
  "kèm đuôi a@b.com123 và a@b.comx",
  `local 64 ký tự ${"k".repeat(64)}@gmail.com`,
  "user@localhost user@dilim.vn",
];

const ID_CORPUS: readonly string[] = [
  "CCCD: 012345678901",
  "cmnd số 123456789",
  "Căn cước  no. 079123456789",
  "chứng minh nhân dân 123456789",
  "chứng minh thư:123456789012",
  "CMT 1234567890123 (13 số — không khớp)",
  "cccd    :   123456789",
  "đơn 123456789 không từ khoá",
];

describe("khớp GIỐNG HỆT mẫu cũ trên chữ thật", () => {
  it.each(EMAIL_CORPUS)("email %j", (text) => {
    expect(matches(patternOf("email"), text)).toEqual(matches(OLD_EMAIL, text));
  });

  it.each(ID_CORPUS)("CCCD có từ khoá %j (kể cả nhóm 1 giữ lại)", (text) => {
    // Mẫu CCCD thứ BA (có từ khoá): M14-PRIVACY-3 chèn mẫu "12 số viết nhóm" vào giữa.
    const now = patternOf("national-id", 2);
    expect(text.replace(new RegExp(now.source, now.flags), "<$1|X>")).toBe(
      text.replace(new RegExp(OLD_ID_KEYWORD.source, OLD_ID_KEYWORD.flags), "<$1|X>"),
    );
  });

  it("redactPII trên câu hỏi thường của sale: kết quả như trước", () => {
    expect(redactPII("Khách an.nguyen@dilim.vn, sđt 0901234567, CCCD 012345678901").text).toBe(
      "Khách [đã ẩn: email], sđt [đã ẩn: số điện thoại], CCCD [đã ẩn: số căn cước]",
    );
  });
});

describe("khác biệt duy nhất đã chấp nhận", () => {
  it("dãy liền > 64 ký tự trước @ (không phải email hợp lệ theo RFC 5321) ⇒ chỉ 64 ký tự cuối bị che", () => {
    const text = `${"p".repeat(6)}${"k".repeat(64)}@gmail.com`;
    expect(redactPII(text).text).toBe(`${"p".repeat(6)}[đã ẩn: email]`);
  });
});
