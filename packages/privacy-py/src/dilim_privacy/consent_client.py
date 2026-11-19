# Port of packages/privacy-js/src/consent-client.ts — consent ledger client for apps (spec/privacy-api.md §5.3):
# `record()` appends a grant/withdraw event, `check()` reads the current state per purpose. Every call is signed
# per §3.
#
# Errors are typed so callers can fail CLOSED: when PRIVACY_CONSENT_ENFORCED is on, any exception from `check()`
# means "not granted" for the purposes asked — skip the marketing message / AI step, keep serving the rest.
# `PrivacyServiceUnavailableError` (network, timeout, 5xx, malformed answer) is the expected one;
# `PrivacyRequestError` (4xx) means this app sent something wrong or is misconfigured.
#
# Identifiers are normalised here (§2): a phone that does not normalise raises before anything is sent.
# Synchronous and dependency-free (urllib); run it in a thread from async code.
from __future__ import annotations

import http.client
import json
import unicodedata
import urllib.error
import urllib.request
from collections.abc import Mapping, Sequence
from urllib.parse import urlsplit, urlunsplit

from .mask import JS_TRIM
from .phone import normalize_phone
from .privacy_api import (
    PRIVACY_ERROR_CODES,
    ConsentCheckResponse,
    ConsentEvent,
    ConsentRecordResponse,
    ConsentState,
    PrivacyAppId,
    PrivacyErrorCode,
    PrivacySubject,
    Purpose,
    is_privacy_app_id,
    is_purpose,
)
from .signing import sign_privacy_request

_DEFAULT_TIMEOUT_S = 5.0


class PrivacyServiceUnavailableError(Exception):
    """The service could not give an answer (network, timeout, 5xx, malformed body). Fail closed."""

    def __init__(self, message: str, status: int | None = None) -> None:
        super().__init__(message)
        # HTTP status when the service answered, otherwise None.
        self.status = status


class PrivacyRequestError(Exception):
    """The service rejected the request (4xx): a bug or misconfiguration in this app, not an outage."""

    def __init__(self, status: int, code: PrivacyErrorCode | None) -> None:
        super().__init__(f"Privacy service rejected the request: HTTP {status}{'' if code is None else ' ' + code}.")
        self.status = status
        # `error` code from the body when it is one of the documented codes.
        self.code = code


class ConsentClient:
    def __init__(self, base_url: str, app: PrivacyAppId, secret: str, timeout: float = _DEFAULT_TIMEOUT_S) -> None:
        if not is_privacy_app_id(app):
            raise TypeError(f"Unknown privacy app id {app!r}.")
        if not isinstance(secret, str) or secret == "":
            raise TypeError("create_consent_client() needs a non-empty secret (PRIVACY_APP_SECRET).")
        parts = urlsplit(base_url)
        if parts.scheme not in ("http", "https") or not parts.netloc:
            raise TypeError("create_consent_client() needs an absolute http(s) base_url (PRIVACY_SERVICE_URL).")
        self._scheme = parts.scheme
        self._netloc = parts.netloc
        # A path prefix in the base URL is kept, like the JS client ("https://host/api/" ⇒ "/api/v1/consents").
        self._prefix = parts.path.rstrip("/")
        self._app: PrivacyAppId = app
        self._secret = secret
        self._timeout = timeout

    def record(self, event: ConsentEvent) -> ConsentRecordResponse:
        if not is_purpose(event.get("purpose")):
            raise TypeError(f"Unknown consent purpose {event.get('purpose')!r}.")
        if event.get("action") not in ("grant", "withdraw"):
            raise TypeError(f"Consent action must be grant | withdraw, got {event.get('action')!r}.")
        body = self._post("/v1/consents", {**event, "subject": _normalize_subject(event["subject"])}, 201)
        if not isinstance(body, dict) or not isinstance(body.get("id"), str):
            raise PrivacyServiceUnavailableError("Privacy service sent a malformed consent id.", 201)
        return {"id": body["id"]}

    def check(self, subject: PrivacySubject, purposes: Sequence[Purpose]) -> ConsentCheckResponse:
        if isinstance(purposes, str) or len(purposes) == 0:
            raise TypeError("check() needs a non-empty list of purposes.")
        for p in purposes:
            if not is_purpose(p):
                raise TypeError(f"Unknown consent purpose {p!r}.")
        body = self._post("/v1/consents/check", {"subject": _normalize_subject(subject), "purposes": list(purposes)}, 200)
        raw = body.get("results") if isinstance(body, dict) else None
        results: dict[Purpose, ConsentState] = {}
        # Every purpose asked must come back well-formed; anything else is a broken service, and a broken service
        # must never read as "granted".
        for p in purposes:
            state = _read_state(raw.get(p)) if isinstance(raw, dict) else None
            if state is None:
                raise PrivacyServiceUnavailableError(f"Privacy service sent no valid state for '{p}'.", 200)
            results[p] = state
        return {"results": results}

    def _post(self, route: str, payload: object, expected: int) -> object:
        path = self._prefix + route
        url = urlunsplit((self._scheme, self._netloc, path, "", ""))
        body = json.dumps(payload, ensure_ascii=False, separators=(",", ":")).encode("utf-8")
        headers = sign_privacy_request(secret=self._secret, app=self._app, method="POST", path=path, body=body)
        request = urllib.request.Request(url, data=body, method="POST", headers={**headers, "Content-Type": "application/json"})
        try:
            with urllib.request.urlopen(request, timeout=self._timeout) as res:
                status: int = res.status
                text = res.read()
        except urllib.error.HTTPError as err:
            status = err.code
            text = err.read()
        except (urllib.error.URLError, http.client.HTTPException, TimeoutError, OSError) as err:
            raise PrivacyServiceUnavailableError(f"Privacy service unreachable ({route}).") from err
        try:
            parsed: object = json.loads(text)
        except ValueError as err:
            if status == expected:
                raise PrivacyServiceUnavailableError(f"Privacy service sent a malformed body ({route}).", status) from err
            parsed = None
        if status == expected:
            return parsed
        if 400 <= status < 500:
            raise PrivacyRequestError(status, _error_code(parsed))
        raise PrivacyServiceUnavailableError(f"Privacy service answered HTTP {status} ({route}).", status)


def create_consent_client(
    base_url: str, app: PrivacyAppId, secret: str, timeout: float = _DEFAULT_TIMEOUT_S
) -> ConsentClient:
    """`base_url` = PRIVACY_SERVICE_URL, `secret` = PRIVACY_APP_SECRET, `timeout` in seconds per call."""
    return ConsentClient(base_url, app, secret, timeout)


def _normalize_subject(subject: Mapping[str, object]) -> PrivacySubject:
    out: PrivacySubject = {}
    phone = subject.get("phone")
    email = subject.get("email")
    if phone is not None:
        normalized = normalize_phone(phone) if isinstance(phone, str) else None
        if normalized is None:
            raise TypeError("Subject phone does not normalise to a Vietnamese phone number.")
        out["phone"] = normalized
    if email is not None:
        # JS `trim()` set, not `str.strip()`: both ports must send the same identifier for the same input.
        folded = unicodedata.normalize("NFKC", email).strip(JS_TRIM).lower() if isinstance(email, str) else ""
        if "@" not in folded:
            raise TypeError("Subject email is not an email address.")
        out["email"] = folded
    if not out:
        raise TypeError("A privacy subject needs a phone or an email.")
    return out


def _read_state(v: object) -> ConsentState | None:
    if not isinstance(v, dict):
        return None
    if v.get("granted") is False:
        return {"granted": False}
    notice_version, at = v.get("notice_version"), v.get("at")
    if v.get("granted") is True and isinstance(notice_version, str) and isinstance(at, str):
        return {"granted": True, "notice_version": notice_version, "at": at}
    return None


def _error_code(body: object) -> PrivacyErrorCode | None:
    if not isinstance(body, dict):
        return None
    code = body.get("error")
    return next((c for c in PRIVACY_ERROR_CODES if c == code), None)
