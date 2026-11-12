# Cross-language contract: every vector in spec/test-vectors.json (generated from the JS reference build by
# spec/generate-vectors.mjs) must be reproduced exactly by this port.
from __future__ import annotations

import json
from pathlib import Path
from typing import Any

import pytest

from dilim_privacy import mask_for_ai, normalize_phone, redact_pii, redact_pii_capturing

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


def test_vector_file_is_not_empty() -> None:
    assert VECTORS["generatedFrom"] == "packages/privacy-js"
    assert len(VECTORS["redact"]) > 0 and len(VECTORS["mask"]) > 0 and len(VECTORS["phone"]) > 0
