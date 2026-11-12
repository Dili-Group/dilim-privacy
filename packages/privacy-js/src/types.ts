// Shared vocabulary of the PII redactor. Ported from dilim-agent-os
// (platform/src/shared/contracts/ports/pii-redactor.port.ts @ 12628f6).

/** Kinds of fixed-shape PII the pattern set detects. Logged as counts only, never with the value. */
export const PII_KINDS = ["phone", "email", "national-id", "tax-id", "bank-card", "bank-account"] as const;
export type PiiKind = (typeof PII_KINDS)[number];

export interface PiiRedactionResult {
  /** Redacted text. The ONLY thing that may be used downstream — never reuse the original. */
  text: string;
  /** Number of redacted pieces. `0` = clean. */
  redactions: number;
  /** Kinds that occurred, sorted deterministically. */
  kinds: PiiKind[];
}

export interface CapturedPiiValue {
  readonly kind: PiiKind;
  /** Exact redacted substring, in extraction form (invisibles stripped, NFKC digits). Never log it. */
  readonly value: string;
}

/** Non-reversible placeholder each kind renders as in `redactPII`. */
export const PII_PLACEHOLDERS: Readonly<Record<PiiKind, string>> = {
  phone: "[đã ẩn: số điện thoại]",
  email: "[đã ẩn: email]",
  "national-id": "[đã ẩn: số căn cước]",
  "tax-id": "[đã ẩn: mã số thuế]",
  "bank-card": "[đã ẩn: số thẻ]",
  "bank-account": "[đã ẩn: số tài khoản]",
};
