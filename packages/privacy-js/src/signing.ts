// Request signing between apps and the privacy service (spec/privacy-api.md §3), in both directions.
//
//   X-DiLiM-Privacy-Signature: v1=hex(HMAC-SHA256(secret, "v1:" + timestamp + ":" + METHOD + ":" + path + ":" + hex(SHA-256(rawBody))))
//
// The body enters as its SHA-256, so the signed string never holds the body (or the identifiers in it) and
// verification runs on the exact bytes received, before any JSON parsing could normalise them. The query
// string is dropped on both sides: the spec signs the path only, and stripping here means a caller that
// passes `req.url` instead of the bare path still gets the same signature as the sender.
import { createHash, createHmac, timingSafeEqual } from "node:crypto";
import { isPrivacyAppId, type PrivacyAppId } from "./privacy-api.js";

export const PRIVACY_APP_HEADER = "X-DiLiM-Privacy-App";
export const PRIVACY_TIMESTAMP_HEADER = "X-DiLiM-Privacy-Timestamp";
export const PRIVACY_SIGNATURE_HEADER = "X-DiLiM-Privacy-Signature";
/** Allowed clock skew either way, seconds. */
export const PRIVACY_SIGNATURE_TOLERANCE_SEC = 300;

export interface SignPrivacyRequestInput {
  readonly secret: string;
  readonly app: PrivacyAppId;
  readonly method: string;
  /** Request path without host; a query string is ignored. */
  readonly path: string;
  /** Exact bytes that will be sent; omit (or "") for no body. A string is signed as UTF-8. */
  readonly body?: string | Uint8Array;
  /** Unix seconds; defaults to now. */
  readonly timestamp?: number;
}

export type PrivacyRequestHeaders = Readonly<{
  "X-DiLiM-Privacy-App": PrivacyAppId;
  "X-DiLiM-Privacy-Timestamp": string;
  "X-DiLiM-Privacy-Signature": string;
}>;

/** A fetch `Headers` object, or a plain record such as Node's `req.headers` (any key case). */
export type PrivacyHeaderSource =
  | { get(name: string): string | null }
  | Readonly<Record<string, string | readonly string[] | undefined>>;

export interface VerifyPrivacyRequestInput {
  /** The verifier's secret, or a lookup by the claimed app id (the service holds one secret per app). */
  readonly secret: string | ((app: PrivacyAppId) => string | undefined);
  readonly method: string;
  readonly path: string;
  /** Exact bytes received, before JSON parsing. */
  readonly rawBody: string | Uint8Array;
  readonly headers: PrivacyHeaderSource;
  /** Unix seconds; defaults to now. */
  readonly now?: number;
  readonly toleranceSec?: number;
}

/** Why a request was rejected — for logs only; every failure answers the same 401 `PRIVACY_AUTH`. */
export type PrivacyAuthFailure = "missing_header" | "unknown_app" | "bad_timestamp" | "expired" | "bad_signature";

export type VerifyPrivacyRequestResult =
  | { readonly ok: true; readonly app: PrivacyAppId }
  | { readonly ok: false; readonly reason: PrivacyAuthFailure };

export function signPrivacyRequest(input: SignPrivacyRequestInput): PrivacyRequestHeaders {
  if (!isPrivacyAppId(input.app)) throw new TypeError(`Unknown privacy app id '${String(input.app)}'.`);
  requireSecret(input.secret);
  const timestamp = input.timestamp ?? Math.floor(Date.now() / 1000);
  if (!Number.isSafeInteger(timestamp) || timestamp < 0) {
    throw new TypeError("signPrivacyRequest() timestamp must be a non-negative integer of Unix seconds.");
  }
  return {
    [PRIVACY_APP_HEADER]: input.app,
    [PRIVACY_TIMESTAMP_HEADER]: String(timestamp),
    [PRIVACY_SIGNATURE_HEADER]: signature(input.secret, String(timestamp), input.method, input.path, input.body ?? ""),
  };
}

export function verifyPrivacyRequest(input: VerifyPrivacyRequestInput): VerifyPrivacyRequestResult {
  const app = header(input.headers, PRIVACY_APP_HEADER);
  const timestamp = header(input.headers, PRIVACY_TIMESTAMP_HEADER);
  const given = header(input.headers, PRIVACY_SIGNATURE_HEADER);
  if (app === undefined || timestamp === undefined || given === undefined) return fail("missing_header");
  if (!isPrivacyAppId(app)) return fail("unknown_app");
  const secret = typeof input.secret === "function" ? input.secret(app) : input.secret;
  // A missing or empty secret must reject, never verify against "": an HMAC with an empty key is forgeable.
  if (secret === undefined || secret === "") return fail("unknown_app");
  // Up to 12 digits: rejects signs, decimals, exponents and anything Number() would quietly accept.
  if (!/^[0-9]{1,12}$/.test(timestamp)) return fail("bad_timestamp");
  const now = input.now ?? Math.floor(Date.now() / 1000);
  if (Math.abs(now - Number(timestamp)) > (input.toleranceSec ?? PRIVACY_SIGNATURE_TOLERANCE_SEC)) return fail("expired");
  const expected = Buffer.from(signature(secret, timestamp, input.method, input.path, input.rawBody), "utf8");
  const actual = Buffer.from(given, "utf8");
  // timingSafeEqual throws on a length mismatch; the length of a well-formed signature is public anyway.
  if (actual.length !== expected.length || !timingSafeEqual(actual, expected)) return fail("bad_signature");
  return { ok: true, app };
}

function signature(secret: string, timestamp: string, method: string, path: string, body: string | Uint8Array): string {
  const bodyHash = createHash("sha256").update(body).digest("hex");
  const pathOnly = path.split("?", 1)[0] ?? "";
  const payload = `v1:${timestamp}:${method.toUpperCase()}:${pathOnly}:${bodyHash}`;
  return `v1=${createHmac("sha256", secret).update(payload, "utf8").digest("hex")}`;
}

function requireSecret(secret: unknown): void {
  if (typeof secret !== "string" || secret === "") {
    throw new TypeError("Privacy request signing needs a non-empty secret (PRIVACY_APP_SECRET).");
  }
}

/** Single header value, case-insensitive, first match wins; a header given as an array (repeated) counts as missing. */
function header(source: PrivacyHeaderSource, name: string): string | undefined {
  if (isHeaderGetter(source)) {
    const v = source.get(name);
    return typeof v === "string" ? v : undefined;
  }
  const wanted = name.toLowerCase();
  for (const [key, v] of Object.entries(source)) {
    if (key.toLowerCase() === wanted) return typeof v === "string" ? v : undefined;
  }
  return undefined;
}

function isHeaderGetter(source: PrivacyHeaderSource): source is { get(name: string): string | null } {
  return "get" in source && typeof source.get === "function";
}

function fail(reason: PrivacyAuthFailure): VerifyPrivacyRequestResult {
  return { ok: false, reason };
}
