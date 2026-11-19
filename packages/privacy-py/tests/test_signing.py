# Port of packages/privacy-js/tests/privacy-signing.test.ts (the cross-language cases live in test_vectors.py).
from __future__ import annotations

import hashlib
import hmac
from collections.abc import Callable

import pytest

from dilim_privacy import (
    PRIVACY_APP_HEADER,
    PRIVACY_SIGNATURE_HEADER,
    PRIVACY_TIMESTAMP_HEADER,
    PrivacyAppId,
    VerifyResult,
    sign_privacy_request,
    verify_privacy_request,
)

SECRET = "test-secret-not-real"
BODY = '{"request_id":"r-1","subject":{"phone":"0912345678"}}'
T = 1_795_600_000


def _signed(body: str | bytes = BODY) -> dict[str, str]:
    return sign_privacy_request(secret=SECRET, app="crm", method="post", path="/privacy/v1/erase", body=body, timestamp=T)


def _with(name: str, value: str | list[str]) -> dict[str, str | list[str]]:
    headers: dict[str, str | list[str]] = dict(_signed())
    headers[name] = value
    return headers


def _verify(
    *,
    secret: str | Callable[[PrivacyAppId], str | None] = SECRET,
    method: str = "POST",
    path: str = "/privacy/v1/erase",
    raw_body: str | bytes = BODY,
    headers: dict[str, str | list[str]] | None = None,
    now: int = T + 10,
) -> VerifyResult:
    return verify_privacy_request(
        secret=secret,
        method=method,
        path=path,
        raw_body=raw_body,
        headers=dict(_signed()) if headers is None else headers,
        now=now,
    )


def test_signs_exactly_the_spec_string() -> None:
    body_hash = hashlib.sha256(BODY.encode()).hexdigest()
    expected = hmac.new(SECRET.encode(), f"v1:{T}:POST:/privacy/v1/erase:{body_hash}".encode(), hashlib.sha256).hexdigest()
    assert _signed() == {
        PRIVACY_APP_HEADER: "crm",
        PRIVACY_TIMESTAMP_HEADER: str(T),
        PRIVACY_SIGNATURE_HEADER: f"v1={expected}",
    }


def test_str_and_utf8_bytes_sign_the_same() -> None:
    body = '{"name":"Nguyễn Thị Hoà"}'
    assert _signed(body) == _signed(body.encode("utf-8"))


def test_sign_rejects_bad_input() -> None:
    with pytest.raises(TypeError):
        sign_privacy_request(secret=SECRET, app="erp", method="POST", path="/x")  # type: ignore[arg-type]
    with pytest.raises(TypeError):
        sign_privacy_request(secret="", app="crm", method="POST", path="/x")
    with pytest.raises(TypeError):
        sign_privacy_request(secret=SECRET, app="crm", method="POST", path="/x", timestamp=-1)
    with pytest.raises(TypeError):
        sign_privacy_request(secret=SECRET, app="crm", method="POST", path="/x", timestamp=True)


def test_accepts_own_signature_any_header_case_and_bytes() -> None:
    lower: dict[str, str | list[str]] = {k.lower(): v for k, v in _signed().items()}
    assert _verify() == VerifyResult(True, app="crm")
    assert _verify(headers=lower, raw_body=BODY.encode(), path="/privacy/v1/erase?trace=1") == VerifyResult(True, app="crm")


def test_secret_lookup_by_app() -> None:
    assert _verify(secret=lambda app: SECRET if app == "crm" else None).ok
    assert _verify(secret=lambda app: None) == VerifyResult(False, reason="unknown_app")


@pytest.mark.parametrize(
    ("call", "reason"),
    [
        (lambda: _verify(raw_body=BODY.replace("r-1", "r-2")), "bad_signature"),
        (lambda: _verify(method="PUT"), "bad_signature"),
        (lambda: _verify(secret="other"), "bad_signature"),
        (lambda: _verify(now=T + 301), "expired"),
        (lambda: _verify(now=T - 301), "expired"),
        (lambda: _verify(headers={PRIVACY_APP_HEADER: "crm"}), "missing_header"),
        (lambda: _verify(headers=_with(PRIVACY_APP_HEADER, ["crm", "disc"])), "missing_header"),
        (lambda: _verify(headers=_with(PRIVACY_APP_HEADER, "erp")), "unknown_app"),
        (lambda: _verify(secret=""), "unknown_app"),
        # Arabic-Indic digits: int() would accept them, the spec's Unix seconds are ASCII.
        (lambda: _verify(headers=_with(PRIVACY_TIMESTAMP_HEADER, "١٧٩٥٦٠٠٠٠٠")), "bad_timestamp"),
    ],
)
def test_rejects(call: Callable[[], VerifyResult], reason: str) -> None:
    result = call()
    assert (result.ok, result.reason) == (False, reason)
