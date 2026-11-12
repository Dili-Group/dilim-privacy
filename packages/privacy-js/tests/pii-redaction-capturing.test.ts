// redactPIICapturing() — `redactPII` + giá trị gốc cho kho giá trị của Command Engine (M07, agent C; A61).
//
// Ba tính chất, mỗi tính chất một nhóm test:
//   1. CHỮ GIỐNG TỪNG BYTE: `text`/`redactions`/`kinds` bằng đúng `redactPII` — trên mọi fixture của
//      `pii-redaction.test.ts` và trên chuỗi sinh ngẫu nhiên (hạt giống cố định). Lệch một byte là chữ trong
//      `channel_inbox` đổi theo cờ — đúng loại lỗi không ai thấy cho tới khi soi DB.
//   2. VỊ TRÍ ĐÚNG: thay chỗ che thứ i của loại k bằng `captured` thứ i của loại k ⇒ ra lại ĐÚNG chuỗi gốc
//      (kể cả CCCD có hai mẫu chạy hai lượt, chỗ che của lượt sau nằm TRƯỚC chỗ che của lượt trước).
//   3. BẢNG CHỖ CHE của `slot-filling` (bản sao, vì luật ranh giới) khớp chuỗi thật của bộ che.

import { describe, expect, it } from "vitest";
import { redactPII, redactPIICapturing } from "../src/redact.js";
import { PII_KINDS, PII_PLACEHOLDERS, type CapturedPiiValue, type PiiKind } from "../src/types.js";

/** Mọi câu mà `tests/pii-redaction.test.ts` đưa vào `redactPII` + vài câu khó thêm. */
const FIXTURES: readonly string[] = [
  "Số của khách là 0912345678 ạ",
  "Số của khách là 0912.345.678 ạ",
  "Số của khách là 0912 345 678 ạ",
  "Số của khách là 0912-345-678 ạ",
  "Số của khách là +84912345678 ạ",
  "Số của khách là 84912345678 ạ",
  "Số của khách là 02838221234 ạ",
  "Anh gọi 1800.6523 hoặc 19001234 nhé",
  "CoQ10 100mg, hộp 30 viên, giá 450.000đ, uống 1-2 viên/ngày",
  "gọi 0912345678, không được thì 0987654321",
  "Gửi báo giá cho a.nguyen+crm@dilim.com.vn giúp em",
  "xem tại dilim.com.vn nhé",
  "CCCD 001234567890",
  "tra giúp em đơn 123456789",
  "CMND số 123456789 của chị ấy",
  "MST 0312345678-001",
  "thẻ 9704 1234 5678 9012",
  "thẻ 9704123456789012",
  "thẻ 9704-1234-5678-9012",
  "Chị Lan (0912345678, lan@gmail.com) hỏi CoQ10 uống sao ạ? CCCD 001234567890.",
  "Khách tên Nguyễn Thị Hoà, sđt 0987654321, ở Đà Nẵng",
  "Khách tên Nguyễn Thị Hoà ở 12 Lê Lợi",
  "",
  "CoQ10 chống chỉ định với ai?",
  "gọi 0912345678 hoặc mail a@b.vn",
  // Khó: chỗ che của mẫu CCCD-có-từ-khoá (lượt sau) nằm TRƯỚC chỗ che CCCD-12-số (lượt trước).
  "CMND số 123456789 và 001234567890",
  "căn cước: 0791 hay cmnd 123456789, cccd 079123456789, sđt 0901234567, a@b.co, b@c.io",
  "0901234567",
  "tạo sale Nguyễn Văn An, email an.nguyen@example.com, sđt 090 123 4567",
  "[đã ẩn: số điện thoại] 0901234567",
  "MST 0312345678-001 và 0312345678",
];

const PLACEHOLDER_RE = new RegExp(
  PII_KINDS.map((k) => PII_PLACEHOLDERS[k].replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join("|"),
  "g",
);
const KIND_OF = new Map<string, PiiKind>(PII_KINDS.map((k) => [PII_PLACEHOLDERS[k], k]));

/** Thay chỗ che (trái → phải, theo từng loại) bằng giá trị gốc. `null` = thiếu giá trị. */
function restore(redacted: string, captured: readonly CapturedPiiValue[], skipLiteral = 0): string | null {
  const queues = new Map<PiiKind, string[]>();
  for (const c of captured) queues.set(c.kind, [...(queues.get(c.kind) ?? []), c.value]);
  let missing = false;
  let skipped = 0;
  const out = redacted.replace(PLACEHOLDER_RE, (m) => {
    if (skipped < skipLiteral) {
      skipped++;
      return m;
    }
    const v = queues.get(KIND_OF.get(m) as PiiKind)?.shift();
    if (v === undefined) missing = true;
    return v ?? m;
  });
  return missing ? null : out;
}

/** PRNG hạt giống cố định (mulberry32) — test tất định, không phụ thuộc lần chạy. */
function rng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const PIECES: readonly string[] = [
  "0912345678", "0987 654 321", "+84 912.345.678", "84912345678", "a@b.vn", "lan.nguyen+x@dilim.com.vn",
  "9704 1234 5678 9012", "001234567890", "CCCD 001234567890", "cmnd số 123456789", "căn cước: 123456789",
  "0312345678-001", "1800.6523", "19001234", "450.000đ", "đơn 123456789", "CoQ10", "Nguyễn Thị Hoà", "ạ", ",",
  " ", "\n", "sđt", "email:", "(", ")", "25/09", "3 hộp", "Đà Nẵng",
];

describe("redactPIICapturing — chữ giống TỪNG BYTE redactPII", () => {
  it("mọi fixture của bộ che", () => {
    for (const t of FIXTURES) {
      const plain = redactPII(t);
      const cap = redactPIICapturing(t);
      expect({ text: cap.text, redactions: cap.redactions, kinds: cap.kinds }, t).toStrictEqual(plain);
      expect(Buffer.from(cap.text).equals(Buffer.from(plain.text)), t).toBe(true);
      expect(cap.captured.length, t).toBe(plain.redactions);
    }
  });

  it("1 000 chuỗi ghép ngẫu nhiên (hạt giống cố định)", () => {
    const next = rng(20260924);
    for (let i = 0; i < 1000; i++) {
      const n = 1 + Math.floor(next() * 8);
      let t = "";
      for (let j = 0; j < n; j++) t += PIECES[Math.floor(next() * PIECES.length)] + (next() < 0.7 ? " " : "");
      const plain = redactPII(t);
      const cap = redactPIICapturing(t);
      expect({ text: cap.text, redactions: cap.redactions, kinds: cap.kinds }, JSON.stringify(t)).toStrictEqual(plain);
      expect(cap.captured.length).toBe(plain.redactions);
      expect(restore(cap.text, cap.captured, countLiteral(t)), JSON.stringify(t)).toBe(t);
    }
  });

  it("đầu vào sai kiểu vẫn NÉM (fail-closed như redact)", () => {
    for (const bad of [undefined, null, 42, {}, ["0912345678"]]) {
      expect(() => redactPIICapturing(bad)).toThrow(TypeError);
    }
    expect(redactPIICapturing("")).toStrictEqual({ text: "", redactions: 0, kinds: [], captured: [] });
  });
});

/** Số chỗ che do NGƯỜI DÙNG tự gõ trong chuỗi gốc (không phải do bộ che) — `restore` bỏ qua chúng. */
function countLiteral(t: string): number {
  return (t.match(PLACEHOLDER_RE) ?? []).length;
}

describe("redactPIICapturing — vị trí và thứ tự của giá trị gốc", () => {
  it("mọi fixture: thay chỗ che bằng captured ⇒ ra lại đúng chuỗi gốc", () => {
    for (const t of FIXTURES) {
      const cap = redactPIICapturing(t);
      expect(restore(cap.text, cap.captured, countLiteral(t)), t).toBe(t);
    }
  });

  it("CCCD hai mẫu: thứ tự theo VỊ TRÍ trong chữ đã che, không theo thứ tự lượt che", () => {
    const cap = redactPIICapturing("CMND số 123456789 và 001234567890");
    expect(cap.text).toBe("CMND số [đã ẩn: số căn cước] và [đã ẩn: số căn cước]");
    expect(cap.captured).toEqual([
      { kind: "national-id", value: "123456789" },
      { kind: "national-id", value: "001234567890" },
    ]);
  });

  it("giá trị là ĐÚNG đoạn bị che — không gồm từ khoá mà mẫu giữ lại", () => {
    const cap = redactPIICapturing("CCCD 001234567890, cmnd số 123456789, sđt 090 123 4567, mail an@x.vn");
    expect(cap.captured).toEqual([
      { kind: "national-id", value: "001234567890" },
      { kind: "national-id", value: "123456789" },
      { kind: "phone", value: "090 123 4567" },
      { kind: "email", value: "an@x.vn" },
    ]);
  });

  it("ví dụ của chủ dự án: '0901234567' ⇒ chỗ che SĐT + giá trị gốc", () => {
    const cap = redactPIICapturing("0901234567");
    expect(cap.text).toBe("[đã ẩn: số điện thoại]");
    expect(cap.captured).toEqual([{ kind: "phone", value: "0901234567" }]);
  });
});

describe("bảng chỗ che của slot-filling khớp bộ che thật", () => {
  const SAMPLE: Readonly<Record<PiiKind, string>> = {
    phone: "0912345678",
    email: "a@b.vn",
    "national-id": "001234567890",
    "tax-id": "0312345678-001",
    "bank-card": "9704123456789012",
    "bank-account": "19036541234018", // M14-PRIVACY-1: 14 số trần (Techcombank)
  };
  for (const kind of PII_KINDS) {
    it(`${kind}`, () => {
      const r = redactPII(SAMPLE[kind]);
      expect(r.kinds).toEqual([kind]);
      expect(r.text).toBe(PII_PLACEHOLDERS[kind]);
    });
  }
});
