# Port of packages/privacy-js/tests/phone.test.ts.
from __future__ import annotations

import pytest

from dilim_privacy import normalize_phone


@pytest.mark.parametrize(
    ("value", "expected"),
    [
        # Vectors from dilim-linh-ai-os packages/contracts/identifiers/identifiers.json (so_dien_thoai.chuan_hoa).
        ("+84 901 234 567", "0901234567"),
        ("84901234567", "0901234567"),
        ("0912345678", "0912345678"),
        ("0901-234-567", "0901234567"),
        ("(+84) 912.345.678", "0912345678"),
        # Other real-world forms.
        ("0084 912 345 678", "0912345678"),
        ("+84 (0) 912 345 678", "0912345678"),
        ("０９１２３４５６７８", "0912345678"),
        ("028 3822 1234", "02838221234"),
        ("912345678", "0912345678"),
        ("٠٩١٢٣٤٥٦٧٨", "0912345678"),
        ("0912​345678", "0912345678"),
    ],
)
def test_normalizes(value: str, expected: str) -> None:
    assert normalize_phone(value) == expected


@pytest.mark.parametrize("value", ["", "12345", "19001234", "123456789", "091234567", "091234567890", None, 912345678, True])
def test_rejects(value: object) -> None:
    assert normalize_phone(value) is None
