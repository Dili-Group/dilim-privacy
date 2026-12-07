# Selected cases from packages/privacy-js/tests/pii-redaction*.test.ts (the full corpus runs through
# test_vectors.py), plus Python-specific edge cases where a naive port silently diverges from JS.
from __future__ import annotations

import pytest

from dilim_privacy import (
    DATA_CLASSES,
    PII_KINDS,
    PII_PLACEHOLDERS,
    CapturedPiiValue,
    data_class_rank,
    is_data_class,
    redact_pii,
    redact_pii_capturing,
)


@pytest.mark.parametrize("bad", [None, 42, {}, ["0912345678"], b"0912345678", True, 3.5])
def test_fail_closed_on_non_string(bad: object) -> None:
    with pytest.raises(TypeError):
        redact_pii(bad)
    with pytest.raises(TypeError):
        redact_pii_capturing(bad)


def test_empty_string() -> None:
    r = redact_pii_capturing("")
    assert (r.text, r.redactions, r.kinds, r.captured) == ("", 0, [], [])


def test_does_not_mask_hotlines() -> None:
    assert redact_pii("Anh gọi 1800.6523 hoặc 19001234 nhé").redactions == 0


def test_masks_every_occurrence() -> None:
    r = redact_pii("gọi 0912345678, không được thì 0987654321")
    assert r.redactions == 2
    assert r.text == "gọi [đã ẩn: số điện thoại], không được thì [đã ẩn: số điện thoại]"


def test_keyword_kept_and_captured_in_extraction_form() -> None:
    r = redact_pii_capturing("CMND số １２３４５６７８９ của chị ấy")
    assert r.text == "CMND số [đã ẩn: số căn cước] của chị ấy"
    assert r.captured == [CapturedPiiValue("national-id", "123456789")]


def test_accounting_codes_and_dates_are_exempt_but_bank_context_is_not() -> None:
    assert redact_pii("tài khoản 1121 1122 tháng 9").redactions == 0
    assert redact_pii("tk 12.09.2025").redactions == 0
    assert redact_pii("tài khoản 190 365 412 ACB").kinds == ["bank-account"]


def test_order_numbers_exempt_unless_bank_nearby() -> None:
    assert redact_pii("đơn 576543210987654321").redactions == 0
    assert redact_pii("CK đơn 21510001234567 BIDV").kinds == ["bank-account"]


def test_dotted_i_bank_codes_count_as_bank_context() -> None:
    # #6: "BİDV" / "vİb" (İ U+0130, ı U+0131) are bank codes too — the number next to them is a real account
    # number, not an accounting code. Same results as the JS build.
    assert redact_pii("stk vib 12345678").text == "stk vib [đã ẩn: số tài khoản]"
    assert redact_pii("stk vİb 12345678").text == "stk vİb [đã ẩn: số tài khoản]"
    assert redact_pii("tài khoản 1121 1122 BIDV").redactions == 1
    assert redact_pii("tài khoản 1121 1122 BİDV").redactions == 1
    assert redact_pii("tài khoản 1121 1122 bıdv").redactions == 1


def test_astral_characters_keep_offsets_consistent() -> None:
    r = redact_pii_capturing("😀😀 gọi 0912 345 678 😀 nhé")
    assert r.text == "😀😀 gọi [đã ẩn: số điện thoại] 😀 nhé"
    assert r.captured == [CapturedPiiValue("phone", "0912 345 678")]


def test_vocabulary() -> None:
    assert PII_KINDS == ("phone", "email", "national-id", "tax-id", "bank-card", "bank-account")
    assert set(PII_PLACEHOLDERS) == set(PII_KINDS)
    assert DATA_CLASSES == ("D0", "D1", "D2", "D3", "D4")
    assert is_data_class("D3") and not is_data_class("D5") and not is_data_class(3)
    assert data_class_rank("D4") == 4
    with pytest.raises(TypeError):
        data_class_rank("D9")  # type: ignore[arg-type]
