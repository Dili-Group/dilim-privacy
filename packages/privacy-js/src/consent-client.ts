// Consent ledger client for apps (spec/privacy-api.md §5.3): `record()` appends a grant/withdraw event,
// `check()` reads the current state per purpose. Every call is signed per §3.
//
// Errors are typed so callers can fail CLOSED: when `PRIVACY_CONSENT_ENFORCED` is on, any thrown error from
// `check()` means "not granted" for the purposes asked — skip the marketing message / AI step, keep serving
// the rest. `PrivacyServiceUnavailableError` (network, timeout, 5xx, malformed answer) is the expected one;
// `PrivacyRequestError` (4xx) means this app sent something wrong or is misconfigured.
//
// Identifiers are normalised here (§2) so a raw "+84 912 345 678" from a form reaches the service as
// "0912345678" instead of being rejected; a phone that does not normalise throws before anything is sent.
// Zero dependencies: global `fetch`, injectable for tests and older runtimes.
import { normalizePhone } from "./phone.js";
import {
  isPrivacyAppId,
  isPurpose,
  PRIVACY_ERROR_CODES,
  type ConsentCheckResponse,
  type ConsentEvent,
  type ConsentRecordResponse,
  type ConsentState,
  type PrivacyAppId,
  type PrivacyErrorCode,
  type PrivacySubject,
  type Purpose,
} from "./privacy-api.js";
import { signPrivacyRequest } from "./signing.js";

export interface ConsentClientOptions {
  /** `PRIVACY_SERVICE_URL`, e.g. "https://privacy.example.vn" (a path prefix is kept). */
  readonly baseUrl: string;
  readonly app: PrivacyAppId;
  /** `PRIVACY_APP_SECRET`. */
  readonly secret: string;
  readonly fetch?: typeof fetch;
  /** Per call, default 5000. */
  readonly timeoutMs?: number;
}

export interface ConsentClient {
  record(event: ConsentEvent): Promise<ConsentRecordResponse>;
  check(subject: PrivacySubject, purposes: readonly Purpose[]): Promise<ConsentCheckResponse>;
}

/** The service could not give an answer (network, timeout, 5xx, malformed body). Fail closed. */
export class PrivacyServiceUnavailableError extends Error {
  override readonly name = "PrivacyServiceUnavailableError";
  /** HTTP status when the service answered, otherwise undefined. */
  readonly status: number | undefined;

  constructor(message: string, options: { status?: number; cause?: unknown } = {}) {
    super(message, { cause: options.cause });
    this.status = options.status;
  }
}

/** The service rejected the request (4xx): a bug or misconfiguration in this app, not an outage. */
export class PrivacyRequestError extends Error {
  override readonly name = "PrivacyRequestError";
  readonly status: number;
  /** `error` code from the body when it is one of the documented codes. */
  readonly code: PrivacyErrorCode | undefined;

  constructor(status: number, code: PrivacyErrorCode | undefined) {
    super(`Privacy service rejected the request: HTTP ${status}${code === undefined ? "" : ` ${code}`}.`);
    this.status = status;
    this.code = code;
  }
}

const DEFAULT_TIMEOUT_MS = 5000;

export function createConsentClient(options: ConsentClientOptions): ConsentClient {
  if (!isPrivacyAppId(options.app)) throw new TypeError(`Unknown privacy app id '${String(options.app)}'.`);
  if (typeof options.secret !== "string" || options.secret === "") {
    throw new TypeError("createConsentClient() needs a non-empty secret (PRIVACY_APP_SECRET).");
  }
  const base = new URL(options.baseUrl);
  const doFetch = options.fetch ?? globalThis.fetch;
  const timeoutMs = options.timeoutMs ?? DEFAULT_TIMEOUT_MS;

  async function post(route: string, payload: unknown, expected: number): Promise<unknown> {
    const url = new URL(base.pathname.replace(/\/+$/, "") + route, base);
    const body = JSON.stringify(payload);
    const headers = signPrivacyRequest({
      secret: options.secret,
      app: options.app,
      method: "POST",
      path: url.pathname,
      body,
    });
    let res: Response;
    try {
      res = await doFetch(url, {
        method: "POST",
        headers: { ...headers, "Content-Type": "application/json" },
        body,
        signal: AbortSignal.timeout(timeoutMs),
      });
    } catch (cause) {
      throw new PrivacyServiceUnavailableError(`Privacy service unreachable (${route}).`, { cause });
    }
    let parsed: unknown;
    try {
      parsed = await res.json();
    } catch (cause) {
      parsed = undefined;
      if (res.status === expected) {
        throw new PrivacyServiceUnavailableError(`Privacy service sent a malformed body (${route}).`, {
          status: res.status,
          cause,
        });
      }
    }
    if (res.status === expected) return parsed;
    if (res.status >= 400 && res.status < 500) throw new PrivacyRequestError(res.status, errorCode(parsed));
    throw new PrivacyServiceUnavailableError(`Privacy service answered HTTP ${res.status} (${route}).`, {
      status: res.status,
    });
  }

  return {
    async record(event) {
      if (!isPurpose(event.purpose)) throw new TypeError(`Unknown consent purpose '${String(event.purpose)}'.`);
      if (event.action !== "grant" && event.action !== "withdraw") {
        throw new TypeError(`Consent action must be grant | withdraw, got '${String(event.action)}'.`);
      }
      const body = await post("/v1/consents", { ...event, subject: normalizeSubject(event.subject) }, 201);
      if (!isObject(body) || typeof body.id !== "string") {
        throw new PrivacyServiceUnavailableError("Privacy service sent a malformed consent id.", { status: 201 });
      }
      return { id: body.id };
    },

    async check(subject, purposes) {
      if (purposes.length === 0) throw new TypeError("check() needs at least one purpose.");
      for (const p of purposes) {
        if (!isPurpose(p)) throw new TypeError(`Unknown consent purpose '${String(p)}'.`);
      }
      const body = await post("/v1/consents/check", { subject: normalizeSubject(subject), purposes }, 200);
      const results: Partial<Record<Purpose, ConsentState>> = {};
      const raw = isObject(body) ? body.results : undefined;
      // Every purpose asked must come back well-formed; anything else is a broken service, and a broken
      // service must never read as "granted".
      for (const p of purposes) {
        const state = isObject(raw) ? readState(raw[p]) : undefined;
        if (state === undefined) {
          throw new PrivacyServiceUnavailableError(`Privacy service sent no valid state for '${p}'.`, { status: 200 });
        }
        results[p] = state;
      }
      return { results };
    },
  };
}

function normalizeSubject(subject: PrivacySubject): PrivacySubject {
  let phone: string | undefined;
  let email: string | undefined;
  if (subject.phone !== undefined) {
    const normalized = typeof subject.phone === "string" ? normalizePhone(subject.phone) : null;
    if (normalized === null) throw new TypeError("Subject phone does not normalise to a Vietnamese phone number.");
    phone = normalized;
  }
  if (subject.email !== undefined) {
    email = typeof subject.email === "string" ? subject.email.normalize("NFKC").trim().toLowerCase() : "";
    if (!email.includes("@")) throw new TypeError("Subject email is not an email address.");
  }
  if (phone !== undefined) return email === undefined ? { phone } : { phone, email };
  if (email !== undefined) return { email };
  throw new TypeError("A privacy subject needs a phone or an email.");
}

function readState(v: unknown): ConsentState | undefined {
  if (!isObject(v)) return undefined;
  if (v.granted === false) return { granted: false };
  if (v.granted === true && typeof v.notice_version === "string" && typeof v.at === "string") {
    return { granted: true, notice_version: v.notice_version, at: v.at };
  }
  return undefined;
}

function errorCode(body: unknown): PrivacyErrorCode | undefined {
  if (!isObject(body)) return undefined;
  return PRIVACY_ERROR_CODES.find((c) => c === body.error);
}

function isObject(v: unknown): v is Record<string, unknown> {
  return typeof v === "object" && v !== null && !Array.isArray(v);
}
