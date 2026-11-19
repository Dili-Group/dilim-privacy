# Port of packages/privacy-js/src/signing.ts — request signing between apps and the privacy service
# (spec/privacy-api.md §3), in both directions.
#
#   X-DiLiM-Privacy-Signature: v1=hex(HMAC-SHA256(secret, "v1:" + timestamp + ":" + METHOD + ":" + path + ":" + hex(SHA-256(raw_body))))
#
# The body enters as its SHA-256, so the signed string never holds the body (or the identifiers in it), and
# verification runs on the exact bytes received, before JSON parsing. The query string is dropped on both sides,
# so a caller that passes the full request target still gets the sender's signature.
from __future__ import annotations

import hashlib
import hmac
import re
import time
from collections.abc import Callable, Mapping
from dataclasses import dataclass
from typing import Literal

from .privacy_api import PrivacyAppId, is_privacy_app_id

PRIVACY_APP_HEADER = "X-DiLiM-Privacy-App"
PRIVACY_TIMESTAMP_HEADER = "X-DiLiM-Privacy-Timestamp"
PRIVACY_SIGNATURE_HEADER = "X-DiLiM-Privacy-Signature"
# Allowed clock skew either way, seconds.
PRIVACY_SIGNATURE_TOLERANCE_SEC = 300

# Why a request was rejected — for logs only; every failure answers the same 401 PRIVACY_AUTH.
PrivacyAuthFailure = Literal["missing_header", "unknown_app", "bad_timestamp", "expired", "bad_signature"]

# Up to 12 ASCII digits: rejects signs, decimals, exponents and anything int() would quietly accept ("٣", " 1").
_TIMESTAMP_RE = re.compile(r"[0-9]{1,12}")


@dataclass(frozen=True, slots=True)
class VerifyResult:
    ok: bool
    # Set when ok.
    app: PrivacyAppId | None = None
    # Set when not ok.
    reason: PrivacyAuthFailure | None = None


def sign_privacy_request(
    *,
    secret: str,
    app: PrivacyAppId,
    method: str,
    path: str,
    body: str | bytes = "",
    timestamp: int | None = None,
) -> dict[str, str]:
    """Headers for one request. `body` is the exact bytes that will be sent (a str is signed as UTF-8)."""
    if not is_privacy_app_id(app):
        raise TypeError(f"Unknown privacy app id {app!r}.")
    if not isinstance(secret, str) or secret == "":
        raise TypeError("Privacy request signing needs a non-empty secret (PRIVACY_APP_SECRET).")
    ts = int(time.time()) if timestamp is None else timestamp
    # Same range as JS Number.isSafeInteger, so both ports accept the same timestamps.
    if isinstance(ts, bool) or not isinstance(ts, int) or not 0 <= ts <= 2**53 - 1:
        raise TypeError("sign_privacy_request() timestamp must be a non-negative integer of Unix seconds.")
    return {
        PRIVACY_APP_HEADER: app,
        PRIVACY_TIMESTAMP_HEADER: str(ts),
        PRIVACY_SIGNATURE_HEADER: _signature(secret, str(ts), method, path, body),
    }


def verify_privacy_request(
    *,
    secret: str | Callable[[PrivacyAppId], str | None],
    method: str,
    path: str,
    raw_body: str | bytes,
    headers: Mapping[str, str | list[str]],
    now: int | None = None,
    tolerance_sec: int = PRIVACY_SIGNATURE_TOLERANCE_SEC,
) -> VerifyResult:
    """`secret` is the verifier's secret, or a lookup by the claimed app id (the service holds one per app).
    `headers` is any mapping (header names compared case-insensitively, first match wins); a header given as a list
    (repeated) counts as missing."""
    app = _header(headers, PRIVACY_APP_HEADER)
    timestamp = _header(headers, PRIVACY_TIMESTAMP_HEADER)
    given = _header(headers, PRIVACY_SIGNATURE_HEADER)
    if app is None or timestamp is None or given is None:
        return VerifyResult(False, reason="missing_header")
    if not is_privacy_app_id(app):
        return VerifyResult(False, reason="unknown_app")
    key = secret(app) if callable(secret) else secret
    # A missing or empty secret must reject, never verify against "": an HMAC with an empty key is forgeable.
    if not key:
        return VerifyResult(False, reason="unknown_app")
    if _TIMESTAMP_RE.fullmatch(timestamp) is None:
        return VerifyResult(False, reason="bad_timestamp")
    current = int(time.time()) if now is None else now
    if abs(current - int(timestamp)) > tolerance_sec:
        return VerifyResult(False, reason="expired")
    expected = _signature(key, timestamp, method, path, raw_body)
    if not hmac.compare_digest(given.encode("utf-8"), expected.encode("utf-8")):
        return VerifyResult(False, reason="bad_signature")
    return VerifyResult(True, app=app)


def _signature(secret: str, timestamp: str, method: str, path: str, body: str | bytes) -> str:
    raw = body.encode("utf-8") if isinstance(body, str) else body
    body_hash = hashlib.sha256(raw).hexdigest()
    path_only = path.split("?", 1)[0]
    payload = f"v1:{timestamp}:{method.upper()}:{path_only}:{body_hash}"
    return "v1=" + hmac.new(secret.encode("utf-8"), payload.encode("utf-8"), hashlib.sha256).hexdigest()


def _header(headers: Mapping[str, str | list[str]], name: str) -> str | None:
    wanted = name.lower()
    for key, value in headers.items():
        if key.lower() == wanted:
            return value if isinstance(value, str) else None
    return None
