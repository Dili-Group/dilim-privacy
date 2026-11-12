import { describe, expect, it } from "vitest";
import { normalizePhone } from "../src/phone.js";

describe("normalizePhone", () => {
  // Vectors from dilim-linh-ai-os packages/contracts/identifiers/identifiers.json (so_dien_thoai.chuan_hoa).
  it.each([
    ["+84 901 234 567", "0901234567"],
    ["84901234567", "0901234567"],
    ["0912345678", "0912345678"],
    ["0901-234-567", "0901234567"],
    ["(+84) 912.345.678", "0912345678"],
  ])("linh-ai vector %s", (input, expected) => {
    expect(normalizePhone(input)).toBe(expected);
  });

  it.each([
    ["0084 912 345 678", "0912345678"],
    ["+84 (0) 912 345 678", "0912345678"],
    ["０９１２３４５６７８", "0912345678"],
    ["028 3822 1234", "02838221234"],
    ["912345678", "0912345678"],
    ["٠٩١٢٣٤٥٦٧٨", "0912345678"],
    ["0912​345678", "0912345678"],
  ])("other real-world forms %s", (input, expected) => {
    expect(normalizePhone(input)).toBe(expected);
  });

  it.each([[""], ["12345"], ["19001234"], ["123456789"], ["091234567"], ["091234567890"], [null], [undefined]])(
    "rejects %s",
    (input) => {
      expect(normalizePhone(input)).toBeNull();
    },
  );
});
