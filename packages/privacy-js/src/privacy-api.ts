// Wire vocabulary of the privacy API (spec/privacy-api.md): app ids, consent purposes, DSAR request and
// response bodies, error codes. JSON keys stay snake_case because these types describe the bytes on the wire,
// which the Python port and every app read too.

/** Apps that sign privacy calls (§3). The service keeps one `PRIVACY_APP_SECRET` per id. */
export const PRIVACY_APP_IDS = ["crm", "office-os", "mini-apps", "disc", "agent-os", "linh-ai-os", "sso"] as const;
export type PrivacyAppId = (typeof PRIVACY_APP_IDS)[number];

export function isPrivacyAppId(v: unknown): v is PrivacyAppId {
  return typeof v === "string" && (PRIVACY_APP_IDS as readonly string[]).includes(v);
}

/**
 * Closed vocabulary of consent purposes (§5.1). Adding one is a new package version: an app that invented
 * its own purpose would record consent nobody else can check.
 */
export const PURPOSES = [
  "customer_care",
  "marketing",
  "ai_processing",
  "cross_border_transfer",
  "health_data",
  "employment",
  "meeting_recording",
] as const;
export type Purpose = (typeof PURPOSES)[number];

export function isPurpose(v: unknown): v is Purpose {
  return typeof v === "string" && (PURPOSES as readonly string[]).includes(v);
}

/** Error bodies (§4): one code per class of failure, never an identifier, SQL or stack trace. */
export const PRIVACY_ERROR_CODES = ["PRIVACY_BAD_REQUEST", "PRIVACY_AUTH", "PRIVACY_INTERNAL"] as const;
export type PrivacyErrorCode = (typeof PRIVACY_ERROR_CODES)[number];

export interface PrivacyErrorBody {
  readonly error: PrivacyErrorCode;
}

/** A data subject (§2): normalised phone (`0xxxxxxxxx`) and/or email (NFKC, trimmed, lowercase). */
export type PrivacySubject =
  | { readonly phone: string; readonly email?: string }
  | { readonly phone?: string; readonly email: string };

/* ─────────────── §4 app endpoints: /privacy/v1/lookup · /export · /erase ─────────────── */

export interface DsarRequest {
  readonly request_id: string;
  readonly subject: PrivacySubject;
  /** Read by `erase` only: count, change nothing. */
  readonly dry_run?: boolean;
}

/** Only own (D2) and sensitive (D3) personal data; other people's data and company secrets (D4) are left out. */
export type DsarDataClass = "D2" | "D3";

export interface DsarLookupCategory {
  /** App-defined snake_case name, documented in the app with the tables it covers. */
  readonly category: string;
  readonly data_class: DsarDataClass;
  readonly count: number;
}

export interface DsarLookupResponse {
  readonly app: PrivacyAppId;
  readonly request_id: string;
  readonly found: boolean;
  readonly categories: readonly DsarLookupCategory[];
}

export interface DsarExportCategory {
  readonly category: string;
  readonly data_class: DsarDataClass;
  readonly records: readonly Readonly<Record<string, unknown>>[];
}

export interface DsarExportResponse {
  readonly app: PrivacyAppId;
  readonly request_id: string;
  /** ISO 8601 UTC. */
  readonly generated_at: string;
  readonly categories: readonly DsarExportCategory[];
}

/** `deleted` row gone · `anonymized` row kept, identifying fields replaced · `retained` kept because another law requires it. */
export const ERASURE_ACTIONS = ["deleted", "anonymized", "retained"] as const;
export type ErasureAction = (typeof ERASURE_ACTIONS)[number];

/** `retained` must say why: the legal basis is mandatory there and absent elsewhere. */
export type DsarEraseResult =
  | { readonly category: string; readonly count: number; readonly action: "deleted" | "anonymized" }
  | { readonly category: string; readonly count: number; readonly action: "retained"; readonly legal_basis: string };

export interface DsarEraseResponse {
  readonly app: PrivacyAppId;
  readonly request_id: string;
  readonly dry_run: boolean;
  readonly results: readonly DsarEraseResult[];
}

/* ─────────────── §5.2 consent ledger (service endpoints) ─────────────── */

export type ConsentAction = "grant" | "withdraw";

/** Body of `POST /v1/consents`. Events are append-only. */
export interface ConsentEvent {
  readonly subject: PrivacySubject;
  readonly purpose: Purpose;
  readonly action: ConsentAction;
  /** Free label of the UI/channel, never PII. */
  readonly source: string;
  /** Version of the privacy notice the person saw. */
  readonly notice_version: string;
  /** ISO 8601. */
  readonly occurred_at: string;
}

export interface ConsentRecordResponse {
  readonly id: string;
}

/** Body of `POST /v1/consents/check` (POST so identifiers never reach URLs or access logs). */
export interface ConsentCheckRequest {
  readonly subject: PrivacySubject;
  readonly purposes: readonly Purpose[];
}

/** Latest event wins; no event ⇒ not granted. */
export type ConsentState =
  | { readonly granted: false }
  | { readonly granted: true; readonly notice_version: string; readonly at: string };

export interface ConsentCheckResponse {
  /** One entry per requested purpose. */
  readonly results: Readonly<Partial<Record<Purpose, ConsentState>>>;
}

/* ─────────────── §6 operator API (service side) ─────────────── */

export type DsarType = "lookup" | "export" | "erase";

/** Body of `POST /v1/dsar` (bearer `PRIVACY_ADMIN_TOKEN`). `apps` defaults to every registered, enabled app. */
export interface DsarCreateRequest {
  readonly type: DsarType;
  readonly subject: PrivacySubject;
  readonly apps?: readonly PrivacyAppId[];
  readonly dry_run?: boolean;
}

export interface DsarCreateResponse {
  readonly id: string;
  /** `done` at once when no app is registered to call. */
  readonly status: "pending" | "done";
  /** ISO 8601: created + `PRIVACY_DSAR_DUE_DAYS_<TYPE>` of the request type. */
  readonly due_at: string;
}
