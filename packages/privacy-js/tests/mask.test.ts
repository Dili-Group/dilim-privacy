import { describe, expect, it } from "vitest";
import { maskForAI, unmask } from "../src/mask.js";

describe("maskForAI — known values (names / addresses the caller holds)", () => {
  it("masks a customer record and restores it in the answer", () => {
    const prompt =
      "Khách Nguyễn Thị Hoà, sđt 0987654321, ở 12 Lê Lợi, Đà Nẵng. Chị Nguyễn Thị Hoà bị đau dạ dày, hỏi CoQ10.";
    const r = maskForAI(prompt, {
      known: [
        { kind: "name", value: "Nguyễn Thị Hoà" },
        { kind: "address", value: "12 Lê Lợi, Đà Nẵng" },
      ],
    });
    expect(r.text).toBe("Khách [TÊN_1], sđt [SĐT_1], ở [ĐỊA_CHỈ_1]. Chị [TÊN_1] bị đau dạ dày, hỏi CoQ10.");
    expect(r.redactions).toBe(4);
    expect(r.kinds).toEqual(["address", "name", "phone"]);
    expect(unmask("Chào [TÊN_1], em gọi lại [SĐT_1] nhé.", r.tokens)).toBe(
      "Chào Nguyễn Thị Hoà, em gọi lại 0987654321 nhé.",
    );
  });

  it("matches case-insensitively, across whitespace and NFD/NFC forms", () => {
    const nfd = "Nguyễn Văn An".normalize("NFD");
    const r = maskForAI(`gặp NGUYỄN  VĂN AN và ${nfd}`, { known: [{ kind: "name", value: "Nguyễn Văn An" }] });
    expect(r.text).toBe("gặp [TÊN_1] và [TÊN_1]");
  });

  it("only matches whole words and longest value first", () => {
    const r = maskForAI("An toàn cho Nguyễn Văn An, anh An Khang", {
      known: [
        { kind: "name", value: "An" },
        { kind: "name", value: "Nguyễn Văn An" },
      ],
    });
    // "An" as a known value is masked wherever it is a whole word — callers decide what to pass.
    // Tokens are numbered in order of appearance.
    expect(r.text).toBe("[TÊN_1] toàn cho [TÊN_2], anh [TÊN_1] Khang");
    expect(r.text).not.toContain("Nguyễn");
  });

  it("ignores empty, null and 1-character values and treats regex characters literally", () => {
    const r = maskForAI("a x.*y d", {
      known: [
        { kind: "other", value: null },
        { kind: "other", value: undefined },
        { kind: "other", value: "  " },
        { kind: "other", value: "a" },
        { kind: "other", value: "x.*y" },
      ],
    });
    expect(r.text).toBe("a [ẨN_1] d");
    expect(r.tokens).toEqual({ "[ẨN_1]": "x.*y" });
  });

  it.each([
    ["zero-width space", "Nguyễn​Văn An"],
    ["soft hyphen", "Nguyễn­Văn An"],
    ["invisible inside a word", "Ng​uyễn Văn An"],
    ["full-width letters", "Ｎｇｕｙễｎ Văn An"],
    ["hyphenated", "Nguyễn-Văn-An"],
    ["unaccented", "Nguyen Van An"],
    ["upper case", "NGUYỄN VĂN AN"],
  ])("defeats obfuscation: %s", (_label, written) => {
    const r = maskForAI(`khách ${written} hỏi`, { known: [{ kind: "name", value: "Nguyễn Văn An" }] });
    expect(r.text).toBe("khách [TÊN_1] hỏi");
    expect(r.tokens).toEqual({ "[TÊN_1]": "Nguyễn Văn An" });
  });

  it("treats old and new tone placement as the same name", () => {
    const r = maskForAI("Hoà và Hòa", { known: [{ kind: "name", value: "Hòa" }] });
    expect(r.text).toBe("[TÊN_1] và [TÊN_1]");
  });

  it("never splits fixed-shape PII: the phone/email pass wins over an overlapping known value", () => {
    const phone = maskForAI("sđt 0912 345 678", { known: [{ kind: "other", value: "0912" }] });
    expect(phone.text).toBe("sđt [SĐT_1]");
    const email = maskForAI("mail lan.nguyen@gmail.com, chị Lan", { known: [{ kind: "name", value: "Lan" }] });
    expect(email.text).toBe("mail [EMAIL_1], chị [TÊN_1]");
    expect(email.tokens).toEqual({ "[EMAIL_1]": "lan.nguyen@gmail.com", "[TÊN_1]": "Lan" });
  });

  it("never matches a known value inside a token", () => {
    const r = maskForAI("Nguyễn Văn An ở 12 Lê Lợi", {
      known: [
        { kind: "name", value: "Nguyễn Văn An" },
        { kind: "address", value: "12 Lê Lợi" },
        { kind: "other", value: "Tên" },
        { kind: "other", value: "CHỈ" },
      ],
    });
    expect(r.text).toBe("[TÊN_1] ở [ĐỊA_CHỈ_1]");
    expect(unmask(r.text, r.tokens)).toBe("Nguyễn Văn An ở 12 Lê Lợi");
  });
});

describe("maskForAI — text that already contains tokens (masked history)", () => {
  it("leaves existing tokens alone and numbers new values after them", () => {
    const r = maskForAI("tiền sử [TÊN_1] gọi [SĐT_3]. Khách Hoà, 0987654321", {
      known: [{ kind: "name", value: "Hoà" }, { kind: "other", value: "Tên" }],
    });
    expect(r.text).toBe("tiền sử [TÊN_1] gọi [SĐT_3]. Khách [TÊN_2], [SĐT_4]");
    expect(r.tokens).toEqual({ "[TÊN_2]": "Hoà", "[SĐT_4]": "0987654321" });
    expect(unmask("[TÊN_1] và [TÊN_2]", r.tokens)).toBe("[TÊN_1] và Hoà");
  });

  it("ignores absurd token numbers for numbering, so new tokens always round-trip", () => {
    const r = maskForAI("[SĐT_99999999999999999999999] và 0912345678");
    expect(r.text).toBe("[SĐT_99999999999999999999999] và [SĐT_1]");
    expect(unmask(r.text, r.tokens)).toBe("[SĐT_99999999999999999999999] và 0912345678");
  });
});

describe("maskForAI — fixed-shape PII", () => {
  it("gives the same token to the same phone written two ways, distinct tokens to different values", () => {
    const r = maskForAI("gọi 0912 345 678 hoặc +84912345678, chồng 0987654321, mail A@B.vn và a@b.vn");
    expect(r.text).toBe("gọi [SĐT_1] hoặc [SĐT_1], chồng [SĐT_2], mail [EMAIL_1] và [EMAIL_1]");
  });

  it("covers every kind redactPII covers", () => {
    const r = maskForAI("CCCD 001234567890, MST 0312345678-001, thẻ 9704 1234 5678 9012, STK VCB 19036541234018");
    expect(r.text).toBe("CCCD [CCCD_1], MST [MST_1], thẻ [THẺ_1], STK VCB [STK_1]");
    expect(Object.values(r.tokens)).toEqual(["001234567890", "0312345678-001", "9704 1234 5678 9012", "19036541234018"]);
  });

  it("leaves hotlines, prices and dosages alone", () => {
    const t = "Gọi 1800.6523, CoQ10 100mg giá 450.000đ, uống 1-2 viên/ngày";
    expect(maskForAI(t)).toEqual({ text: t, tokens: {}, redactions: 0, kinds: [] });
  });

  it("rejects malformed known values from untyped callers", () => {
    const bad = (known: unknown) => () => maskForAI("x", { known: known as never });
    expect(bad([{ kind: "phone", value: "0912345678" }])).toThrow(TypeError);
    expect(bad([{ kind: "name", value: 42 }])).toThrow(TypeError);
  });

  it("is fail-closed on non-string input", () => {
    for (const bad of [undefined, null, 42, {}, ["0912345678"]]) {
      expect(() => maskForAI(bad)).toThrow(TypeError);
    }
  });
});

describe("unmask", () => {
  it("leaves unknown tokens and plain text untouched", () => {
    expect(unmask("[TÊN_9] và [SĐT_1]", { "[SĐT_1]": "0912345678" })).toBe("[TÊN_9] và 0912345678");
  });

  it("does not resolve inherited object keys", () => {
    expect(unmask("[__PROTO___1]", {})).toBe("[__PROTO___1]");
  });
});
