export {
  createConsentClient,
  PrivacyRequestError,
  PrivacyServiceUnavailableError,
  type ConsentClient,
  type ConsentClientOptions,
} from "./consent-client.js";
export { DATA_CLASSES, dataClassRank, isDataClass, type DataClass } from "./data-classes.js";
export type { DetectedKind, DetectOptions } from "./detect.js";
export { maskForAI, unmask, type KnownKind, type KnownValue, type MaskOptions, type MaskResult } from "./mask.js";
export { normalizePhone } from "./phone.js";
export {
  ERASURE_ACTIONS,
  isPrivacyAppId,
  isPurpose,
  PRIVACY_APP_IDS,
  PRIVACY_ERROR_CODES,
  PURPOSES,
  type ConsentAction,
  type ConsentCheckRequest,
  type ConsentCheckResponse,
  type ConsentEvent,
  type ConsentRecordResponse,
  type ConsentState,
  type DsarCreateRequest,
  type DsarCreateResponse,
  type DsarDataClass,
  type DsarEraseResponse,
  type DsarEraseResult,
  type DsarExportCategory,
  type DsarExportResponse,
  type DsarLookupCategory,
  type DsarLookupResponse,
  type DsarRequest,
  type DsarType,
  type ErasureAction,
  type PrivacyAppId,
  type PrivacyErrorBody,
  type PrivacyErrorCode,
  type PrivacySubject,
  type Purpose,
} from "./privacy-api.js";
export { redactPII, redactPIICapturing } from "./redact.js";
export {
  PRIVACY_APP_HEADER,
  PRIVACY_SIGNATURE_HEADER,
  PRIVACY_SIGNATURE_TOLERANCE_SEC,
  PRIVACY_TIMESTAMP_HEADER,
  signPrivacyRequest,
  verifyPrivacyRequest,
  type PrivacyAuthFailure,
  type PrivacyHeaderSource,
  type PrivacyRequestHeaders,
  type SignPrivacyRequestInput,
  type VerifyPrivacyRequestInput,
  type VerifyPrivacyRequestResult,
} from "./signing.js";
export { PII_KINDS, PII_PLACEHOLDERS, type CapturedPiiValue, type PiiKind, type PiiRedactionResult } from "./types.js";
