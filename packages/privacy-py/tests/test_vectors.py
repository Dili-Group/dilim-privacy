# Cross-language contract: every vector in spec/test-vectors.json (generated from the JS reference build by
# spec/generate-vectors.mjs) must be reproduced exactly by this port.
from __future__ import annotations

import json
from pathlib import Path
from typing import Any

import pytest

from dilim_privacy import (
    ERASURE_ACTIONS,
    PRIVACY_APP_HEADER,
    PRIVACY_APP_IDS,
    PRIVACY_ERROR_CODES,
    PRIVACY_SIGNATURE_HEADER,
    PRIVACY_SIGNATURE_TOLERANCE_SEC,
    PRIVACY_TIMESTAMP_HEADER,
    PURPOSES,
    mask_for_ai,
    normalize_phone,
    redact_pii,
    redact_pii_capturing,
    sign_privacy_request,
    verify_privacy_request,
)

_VECTORS_PATH = Path(__file__).resolve().parents[3] / "spec" / "test-vectors.json"
VECTORS: dict[str, Any] = json.loads(_VECTORS_PATH.read_text(encoding="utf-8"))


def _ids(prefix: str, n: int) -> list[str]:
    return [f"{prefix}-{i}" for i in range(n)]


@pytest.mark.parametrize("v", VECTORS["redact"], ids=_ids("redact", len(VECTORS["redact"])))
def test_redact(v: dict[str, Any]) -> None:
    r = redact_pii_capturing(v["input"])
    assert r.text == v["text"]
    assert r.redactions == v["redactions"]
    assert r.kinds == v["kinds"]
    assert [{"kind": c.kind, "value": c.value} for c in r.captured] == v["captured"]
    plain = redact_pii(v["input"])
    assert (plain.text, plain.redactions, plain.kinds) == (r.text, r.redactions, r.kinds)


@pytest.mark.parametrize("v", VECTORS["mask"], ids=_ids("mask", len(VECTORS["mask"])))
def test_mask(v: dict[str, Any]) -> None:
    r = mask_for_ai(v["input"], v["known"])
    assert r.text == v["text"]
    assert r.tokens == v["tokens"]
    assert list(r.tokens) == list(v["tokens"])
    assert r.redactions == v["redactions"]
    assert r.kinds == v["kinds"]


@pytest.mark.parametrize("v", VECTORS["phone"], ids=_ids("phone", len(VECTORS["phone"])))
def test_phone(v: dict[str, Any]) -> None:
    assert normalize_phone(v["input"]) == v["output"]


@pytest.mark.parametrize("v", VECTORS["detect"], ids=_ids("detect", len(VECTORS["detect"])))
def test_detect(v: dict[str, Any]) -> None:
    r = mask_for_ai(v["input"], v["known"], detect=v["detect"])
    assert r.text == v["text"]
    assert r.tokens == v["tokens"]
    assert list(r.tokens) == list(v["tokens"])
    assert r.redactions == v["redactions"]
    assert r.kinds == v["kinds"]


def test_vocabulary() -> None:
    voc = VECTORS["vocabulary"]
    assert list(PURPOSES) == voc["purposes"]
    assert list(PRIVACY_APP_IDS) == voc["appIds"]
    assert list(ERASURE_ACTIONS) == voc["erasureActions"]
    assert list(PRIVACY_ERROR_CODES) == voc["errorCodes"]
    assert [PRIVACY_APP_HEADER, PRIVACY_TIMESTAMP_HEADER, PRIVACY_SIGNATURE_HEADER] == voc["headers"]
    assert PRIVACY_SIGNATURE_TOLERANCE_SEC == voc["toleranceSec"]


@pytest.mark.parametrize("v", VECTORS["sign"], ids=_ids("sign", len(VECTORS["sign"])))
def test_sign(v: dict[str, Any]) -> None:
    i = v["input"]
    headers = sign_privacy_request(
        secret=i["secret"], app=i["app"], method=i["method"], path=i["path"], body=i.get("body", ""), timestamp=i["timestamp"]
    )
    assert headers == v["headers"]


@pytest.mark.parametrize("v", VECTORS["verify"], ids=_ids("verify", len(VECTORS["verify"])))
def test_verify(v: dict[str, Any]) -> None:
    i = v["input"]
    r = verify_privacy_request(
        secret=i["secret"],
        method=i["method"],
        path=i["path"],
        raw_body=i["rawBody"],
        headers=i["headers"],
        now=i["now"],
        tolerance_sec=i.get("toleranceSec", PRIVACY_SIGNATURE_TOLERANCE_SEC),
    )
    expected = v["result"]
    assert (r.ok, r.app, r.reason) == (expected["ok"], expected.get("app"), expected.get("reason"))


def test_vector_file_is_not_empty() -> None:
    assert VECTORS["generatedFrom"] == "packages/privacy-js"
    for section in ("redact", "mask", "phone", "detect", "sign", "verify"):
        assert len(VECTORS[section]) > 0, section
