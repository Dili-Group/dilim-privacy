import { createHmac } from "node:crypto";
import { describe, expect, it } from "vitest";
import { decrypt, encrypt, subjectKeys, subjectSchema } from "../src/subject.js";

const SECRET = "subject-secret-not-real-0123456789";
const KEY = Buffer.alloc(32, 1);

describe("subjectSchema", () => {
  it("normalises a phone and an email (spec §2)", () => {
    expect(subjectSchema.parse({ phone: "+84 912 345 678", email: "  An@Example.VN " })).toEqual({
      phone: "0912345678",
      email: "an@example.vn",
    });
  });

  it.each([
    [{ phone: "12345" }],
    [{ email: "not-an-email" }],
    [{}],
    [{ phone: "0912345678", name: "extra field" }],
  ])("rejects %j instead of matching loosely", (input) => {
    expect(subjectSchema.safeParse(input).success).toBe(false);
  });
});

describe("subjectKeys", () => {
  it("is p:/e: + HMAC-SHA256 of the prefixed identifier, one key per identifier", () => {
    const hex = (v: string) => createHmac("sha256", SECRET).update(v).digest("hex");
    expect(subjectKeys(SECRET, { phone: "0912345678", email: "a@b.vn" })).toEqual([
      `p:${hex("phone:0912345678")}`,
      `e:${hex("email:a@b.vn")}`,
    ]);
  });

  it("depends on the secret", () => {
    expect(subjectKeys(SECRET, { phone: "0912345678" })).not.toEqual(subjectKeys(`${SECRET}x`, { phone: "0912345678" }));
  });
});

describe("encrypt / decrypt", () => {
  it("round-trips UTF-8 and never repeats a ciphertext", () => {
    const plain = JSON.stringify({ phone: "0912345678", note: "Nguyễn Văn A" });
    const a = encrypt(KEY, "ctx", plain);
    expect(a.startsWith("v1.")).toBe(true);
    expect(a).not.toContain("0912345678");
    expect(decrypt(KEY, "ctx", a)).toBe(plain);
    expect(encrypt(KEY, "ctx", plain)).not.toBe(a);
  });

  it("fails on another context, another key, or a tampered value", () => {
    const sealed = encrypt(KEY, "dsar:1:subject", "secret");
    expect(() => decrypt(KEY, "dsar:2:subject", sealed)).toThrow();
    expect(() => decrypt(Buffer.alloc(32, 2), "dsar:1:subject", sealed)).toThrow();
    const raw = Buffer.from(sealed.slice(3), "base64");
    raw[raw.length - 1] = (raw[raw.length - 1] ?? 0) ^ 1;
    expect(() => decrypt(KEY, "dsar:1:subject", `v1.${raw.toString("base64")}`)).toThrow();
    expect(() => decrypt(KEY, "dsar:1:subject", "v2.abc")).toThrow();
  });
});
