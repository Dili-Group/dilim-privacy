import { normalizeForExtraction } from "./text-invisibles.js";

/**
 * Canonical Vietnamese phone form for matching one person across DiLiM apps: digits only, national `0`
 * prefix ("+84 901-234-567" ⇒ "0901234567").
 *
 * Same output as dilim-crm `crm_normalize_vn_phone` and dilim-linh-ai-os `normalize_phone` for the
 * standard forms (`0…`, `+84…`, `84…`, separators). Deliberately different elsewhere:
 * - "+84 (0) 912…" and "0084 912…" give "0912…" (the older helpers return "00912…" / "0084912…");
 * - a bare 9-digit mobile with its leading 0 lost to a spreadsheet ("912345678") gets the 0 back;
 * - anything that is not a 10-digit mobile / 11-digit landline returns `null` instead of a raw digit
 *   string — callers must not build a matching key from a malformed value.
 */
export function normalizePhone(input: string | null | undefined): string | null {
  if (typeof input !== "string") return null;
  // Extraction form folds invisibles, full-width / Arabic-Indic digits and dash look-alikes first.
  let digits = normalizeForExtraction(input).replace(/\D/g, "");
  if (digits.startsWith("0084")) digits = digits.slice(4);
  else if (digits.startsWith("84") && digits.length >= 11) digits = digits.slice(2);
  else if (digits.startsWith("0")) digits = digits.slice(1);
  else if (!/^[35789]\d{8}$/.test(digits)) return null;
  // "+84 (0) 912 …" keeps a trunk 0 after the country code.
  if (digits.startsWith("0")) digits = digits.slice(1);
  const national = `0${digits}`;
  return /^0\d{9,10}$/.test(national) ? national : null;
}
