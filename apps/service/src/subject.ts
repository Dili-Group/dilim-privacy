// Subject identity (spec §2) and the service's at-rest encryption of identifiers and export payloads.
import { createCipheriv, createDecipheriv, createHmac, randomBytes } from "node:crypto";
import { normalizePhone } from "@dili-group/privacy";
import { z } from "zod";

/** Normalised identifiers of one data subject; at least one is present. */
export interface Subject {
  readonly phone?: string;
  readonly email?: string;
}

/**
 * Wire schema of `subject`: identifiers are normalised here, and one that does not normalise is rejected
 * (400), never matched loosely.
 */
export const subjectSchema = z
  .object({
    phone: z.string().max(64).optional(),
    email: z.string().max(320).optional(),
  })
  .strict()
  .transform((s, ctx): Subject => {
    const out: { phone?: string; email?: string } = {};
    if (s.phone !== undefined) {
      const phone = normalizePhone(s.phone);
      if (phone === null) {
        ctx.addIssue({ code: "custom", path: ["phone"], message: "not a Vietnamese phone number" });
        return z.NEVER;
      }
      out.phone = phone;
    }
    if (s.email !== undefined) {
      const email = s.email.normalize("NFKC").trim().toLowerCase();
      if (!/^[^\s@]+@[^\s@]+$/.test(email)) {
        ctx.addIssue({ code: "custom", path: ["email"], message: "not an email address" });
        return z.NEVER;
      }
      out.email = email;
    }
    if (out.phone === undefined && out.email === undefined) {
      ctx.addIssue({ code: "custom", message: "a subject needs a phone or an email" });
      return z.NEVER;
    }
    return out;
  });

/** `p:` / `e:` + hex(HMAC-SHA256(secret, "phone:…" / "email:…")), one key per identifier present. */
export function subjectKeys(secret: string, subject: Subject): string[] {
  const keys: string[] = [];
  if (subject.phone !== undefined) keys.push(`p:${hmac(secret, `phone:${subject.phone}`)}`);
  if (subject.email !== undefined) keys.push(`e:${hmac(secret, `email:${subject.email}`)}`);
  return keys;
}

function hmac(secret: string, value: string): string {
  return createHmac("sha256", secret).update(value, "utf8").digest("hex");
}

const VERSION = "v1";
const IV_BYTES = 12;
const TAG_BYTES = 16;

/**
 * AES-256-GCM, `v1.` + base64(iv | tag | ciphertext). `context` is bound as additional data, so a value
 * copied to another row (another request, another column) fails to decrypt instead of being read there.
 */
export function encrypt(key: Buffer, context: string, plaintext: string): string {
  const iv = randomBytes(IV_BYTES);
  const cipher = createCipheriv("aes-256-gcm", key, iv);
  cipher.setAAD(Buffer.from(context, "utf8"));
  const body = Buffer.concat([cipher.update(plaintext, "utf8"), cipher.final()]);
  return `${VERSION}.${Buffer.concat([iv, cipher.getAuthTag(), body]).toString("base64")}`;
}

export function decrypt(key: Buffer, context: string, sealed: string): string {
  const [version, data] = sealed.split(".", 2);
  if (version !== VERSION || data === undefined) throw new Error("Unsupported ciphertext format.");
  const raw = Buffer.from(data, "base64");
  if (raw.length < IV_BYTES + TAG_BYTES) throw new Error("Ciphertext too short.");
  const decipher = createDecipheriv("aes-256-gcm", key, raw.subarray(0, IV_BYTES));
  decipher.setAAD(Buffer.from(context, "utf8"));
  decipher.setAuthTag(raw.subarray(IV_BYTES, IV_BYTES + TAG_BYTES));
  return Buffer.concat([decipher.update(raw.subarray(IV_BYTES + TAG_BYTES)), decipher.final()]).toString("utf8");
}
