// Closed vocabulary of data classes, shared by every DiLiM app. Taken from dilim-agent-os
// (platform/src/shared/domain-kernel/vocabulary.ts @ 12628f6) so one "D3" means the same thing everywhere.

/**
 * D0 public · D1 internal, company-wide · D2 personal data of the asker themself · D3 sensitive personal
 * data (salary, CCCD, bank account, health, biometrics) · D4 another person's data / organisational secret.
 * The array index IS the rank.
 */
export const DATA_CLASSES = ["D0", "D1", "D2", "D3", "D4"] as const;
export type DataClass = (typeof DATA_CLASSES)[number];

export function isDataClass(v: unknown): v is DataClass {
  return typeof v === "string" && (DATA_CLASSES as readonly string[]).includes(v);
}

/**
 * Rank of a class. Unknown values THROW instead of returning −1: −1 would rank "unknown" below D0,
 * i.e. treat it as public — the fail-open direction.
 */
export function dataClassRank(value: DataClass): number {
  const i = (DATA_CLASSES as readonly string[]).indexOf(value);
  if (i < 0) throw new TypeError(`Invalid data class: ${String(value)}`);
  return i;
}
