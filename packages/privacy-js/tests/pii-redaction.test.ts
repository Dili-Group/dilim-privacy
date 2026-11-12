// redactPII() — guardrail đường VÀO (INV-9, `P1-2` phần ingress).
//
// Bộ này khoá lại BỐN tính chất, và tính chất thứ tư là thứ hay bị quên nhất:
//
//   1. Bắt được dữ liệu có hình dạng cố định (điện thoại · email · căn cước · MST · thẻ)
//   2. KHÔNG bắt quá tay — tổng đài 1800/1900, số công bố, mã đơn hàng phải sống sót
//   3. Che HẾT mọi lần xuất hiện, không chỉ lần đầu, và không để lại đuôi lộ thiên
//   4. FAIL-CLOSED: đầu vào sai kiểu là NÉM, không phải "ép chuỗi rồi đi tiếp"
//
// Tính chất 2 không phải chuyện thẩm mỹ. Một bộ che quá tay sẽ ăn mất số giấy phép XNQC và
// tổng đài CSKH trong chính câu hỏi của sale, làm hỏng đúng nhóm câu hỏi phổ biến nhất — và
// khi guardrail làm hỏng việc hằng ngày thì người vận hành tắt nó, đúng như bài học docs/07 §3.2.

import { describe, expect, it } from "vitest";
import { redactPII } from "../src/redact.js";

/** Không còn chữ số nào dài liền nhau ⇒ không có mẩu nào bị che một nửa (tính chất 3). */
function noLongDigits(s: string): boolean {
  return !/\d{7,}/.test(s.replace(/\[đã ẩn: [^\]]+\]/g, ""));
}

describe("số điện thoại Việt Nam", () => {
  it("bắt các dạng viết thường gặp", () => {
    for (const num of [
      "0912345678",
      "0912.345.678",
      "0912 345 678",
      "0912-345-678",
      "+84912345678",
      "84912345678",
      "02838221234",
    ]) {
      const r = redactPII(`Số của khách là ${num} ạ`);
      expect(r.redactions, `phải che '${num}'`).toBeGreaterThan(0);
      expect(r.kinds).toContain("phone");
      expect(r.text).not.toContain(num);
      expect(noLongDigits(r.text), `còn sót đuôi trong '${r.text}'`).toBe(true);
    }
  });

  // Tổng đài công bố công khai KHÔNG phải dữ liệu cá nhân, và che nó làm hỏng câu hỏi
  // "tổng đài của mình là gì". Mẫu đòi tiền tố `0`/`84` nên 1800/1900 không khớp.
  it("KHÔNG che tổng đài 1800/1900", () => {
    const r = redactPII("Anh gọi 1800.6523 hoặc 19001234 nhé");
    expect(r.redactions).toBe(0);
    expect(r.text).toContain("1800.6523");
    expect(r.text).toContain("19001234");
  });

  it("KHÔNG che số ngắn, giá tiền, hàm lượng", () => {
    const r = redactPII("CoQ10 100mg, hộp 30 viên, giá 450.000đ, uống 1-2 viên/ngày");
    expect(r.redactions).toBe(0);
  });

  it("che MỌI lần xuất hiện, không chỉ lần đầu", () => {
    const r = redactPII("gọi 0912345678, không được thì 0987654321");
    expect(r.redactions).toBe(2);
    expect(r.text).not.toMatch(/\d{9,}/);
  });
});

describe("email", () => {
  it("che email, giữ nguyên phần còn lại của câu", () => {
    const r = redactPII("Gửi báo giá cho a.nguyen+crm@dilim.com.vn giúp em");
    expect(r.kinds).toContain("email");
    expect(r.text).toBe("Gửi báo giá cho [đã ẩn: email] giúp em");
  });

  it("không nhầm tên miền trần thành email", () => {
    expect(redactPII("xem tại dilim.com.vn nhé").redactions).toBe(0);
  });
});

describe("căn cước / CMND", () => {
  it("che CCCD 12 chữ số liền", () => {
    const r = redactPII("CCCD 001234567890");
    expect(r.kinds).toContain("national-id");
    expect(r.text).not.toContain("001234567890");
  });

  // 9 chữ số trần trùng hình dạng với mã đơn hàng và số công bố — che hết là làm hỏng
  // đúng loại câu hỏi phổ biến nhất của sale.
  it("9 chữ số TRẦN thì KHÔNG che (mã đơn hàng, số công bố)", () => {
    const r = redactPII("tra giúp em đơn 123456789");
    expect(r.kinds).not.toContain("national-id");
  });

  it("9 chữ số CÓ TỪ KHOÁ thì che, và giữ lại từ khoá để câu vẫn đọc được", () => {
    const r = redactPII("CMND số 123456789 của chị ấy");
    expect(r.kinds).toContain("national-id");
    expect(r.text).not.toContain("123456789");
    expect(r.text).toContain("CMND"); // nhóm $1 giữ lại — nó là TỪ KHOÁ, không phải PII
  });
});

describe("mã số thuế và thẻ ngân hàng", () => {
  it("che MST dạng 10-3", () => {
    const r = redactPII("MST 0312345678-001");
    expect(r.kinds).toContain("tax-id");
    expect(r.text).not.toContain("0312345678-001");
  });

  // Thứ tự mẫu là một phần của thiết kế: thẻ phải đứng TRƯỚC điện thoại, nếu không mẫu điện
  // thoại cắn mất một khúc và để lại đuôi lộ thiên — che một nửa còn tệ hơn không che.
  it("che thẻ 16 chữ số TRỌN VẸN, không để lại đuôi", () => {
    for (const card of ["9704 1234 5678 9012", "9704123456789012", "9704-1234-5678-9012"]) {
      const r = redactPII(`thẻ ${card}`);
      expect(r.kinds).toContain("bank-card");
      expect(noLongDigits(r.text), `sót đuôi: '${r.text}'`).toBe(true);
    }
  });
});

describe("văn bản tiếng Việt lẫn lộn", () => {
  it("che nhiều loại trong một câu, đếm đúng, liệt kê loại tất định", () => {
    const r = redactPII(
      "Chị Lan (0912345678, lan@gmail.com) hỏi CoQ10 uống sao ạ? CCCD 001234567890.",
    );
    expect(r.redactions).toBe(3);
    expect(r.kinds).toEqual(["email", "national-id", "phone"]); // đã sắp xếp
    expect(r.text).toContain("CoQ10 uống sao ạ?"); // phần tri thức không bị đụng
  });

  it("giữ nguyên dấu tiếng Việt xung quanh chỗ bị che", () => {
    const r = redactPII("Khách tên Nguyễn Thị Hoà, sđt 0987654321, ở Đà Nẵng");
    expect(r.text).toContain("Nguyễn Thị Hoà");
    expect(r.text).toContain("Đà Nẵng");
  });

  // ⚠️ Giới hạn ĐÃ BIẾT, ghi thành test để nó là một quyết định chứ không phải một lỗ hổng
  // bị bỏ quên: bộ này là bộ MẪU, không phải bộ phân loại. Họ tên và địa chỉ vẫn đi qua.
  it("KHÔNG che họ tên / địa chỉ — giới hạn có chủ đích, xem pii-patterns.ts", () => {
    const r = redactPII("Khách tên Nguyễn Thị Hoà ở 12 Lê Lợi");
    expect(r.redactions).toBe(0);
  });

  it("chuỗi rỗng và text sạch → 0, không sinh nhiễu", () => {
    expect(redactPII("")).toEqual({ text: "", redactions: 0, kinds: [] });
    expect(redactPII("CoQ10 chống chỉ định với ai?").redactions).toBe(0);
  });
});

describe("bất động và fail-closed", () => {
  // Lịch sử hội thoại đi qua hàm này nhiều lượt. Nếu chuỗi thay thế khớp lại một mẫu nào đó
  // thì lượt sau sẽ che chồng lên chính nó và số đếm phình vô nghĩa.
  it("che twice lần cho ra cùng kết quả (chuỗi thay thế không tự khớp lại)", () => {
    const once = redactPII("gọi 0912345678 hoặc mail a@b.vn");
    const twice = redactPII(once.text);
    expect(twice.text).toBe(once.text);
    expect(twice.redactions).toBe(0);
  });

  // `String(undefined)` cho ra `"undefined"` — một chuỗi sạch bong đi tiếp bình thường, và ta
  // mất luôn tín hiệu rằng một chỗ nào đó vừa gửi rác vào guardrail.
  it("đầu vào sai kiểu ⇒ NÉM, không ép chuỗi", () => {
    for (const bad of [undefined, null, 42, {}, ["a"]]) {
      expect(() => redactPII(bad), `phải ném với ${JSON.stringify(bad)}`).toThrow(TypeError);
    }
  });
});
