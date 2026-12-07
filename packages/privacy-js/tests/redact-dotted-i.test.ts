// #6 — mã ngân hàng gõ bằng chữ İ có chấm (U+0130) / ı không chấm (U+0131) vẫn là dấu hiệu ngân hàng.
// Cờ `iu` của JS gập hoa/thường kiểu đơn giản nên "İ" ≠ "i": trước đây "BİDV"/"vİb" không được nhận ra, và ngoại lệ
// "mã kế toán" giữ nguyên một STK thật đứng cạnh chữ đó.
import { describe, expect, it } from "vitest";
import { redactPII } from "../src/index.js";

describe("mã ngân hàng có chữ İ/ı", () => {
  it("che STK cạnh vİb giống như cạnh vib", () => {
    expect(redactPII("stk vib 12345678").text).toBe("stk vib [đã ẩn: số tài khoản]");
    expect(redactPII("stk vİb 12345678").text).toBe("stk vİb [đã ẩn: số tài khoản]");
  });

  it("STK cạnh BİDV / bıdv không bị coi là mã kế toán", () => {
    expect(redactPII("tài khoản 1121 1122 BIDV").redactions).toBe(1);
    expect(redactPII("tài khoản 1121 1122 BİDV").redactions).toBe(1);
    expect(redactPII("tài khoản 1121 1122 bıdv").redactions).toBe(1);
  });

  it("không có mã ngân hàng thì mã kế toán vẫn giữ nguyên", () => {
    expect(redactPII("tài khoản 1121 1122").redactions).toBe(0);
  });
});
