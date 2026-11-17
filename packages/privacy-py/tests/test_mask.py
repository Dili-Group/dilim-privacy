# Port of packages/privacy-js/tests/mask.test.ts.
from __future__ import annotations

import unicodedata

import pytest

from dilim_privacy import KnownValue, MaskResult, mask_for_ai, unmask


def test_masks_a_customer_record_and_restores_it() -> None:
    prompt = "Khách Nguyễn Thị Hoà, sđt 0987654321, ở 12 Lê Lợi, Đà Nẵng. Chị Nguyễn Thị Hoà bị đau dạ dày, hỏi CoQ10."
    r = mask_for_ai(prompt, [KnownValue("name", "Nguyễn Thị Hoà"), KnownValue("address", "12 Lê Lợi, Đà Nẵng")])
    assert r.text == "Khách [TÊN_1], sđt [SĐT_1], ở [ĐỊA_CHỈ_1]. Chị [TÊN_1] bị đau dạ dày, hỏi CoQ10."
    assert r.redactions == 4
    assert r.kinds == ["address", "name", "phone"]
    assert unmask("Chào [TÊN_1], em gọi lại [SĐT_1] nhé.", r.tokens) == "Chào Nguyễn Thị Hoà, em gọi lại 0987654321 nhé."


def test_mappings_and_dataclasses_are_equivalent() -> None:
    a = mask_for_ai("chị Lan gọi", [{"kind": "name", "value": "Lan"}])
    b = mask_for_ai("chị Lan gọi", [KnownValue("name", "Lan")])
    assert a == b == MaskResult("chị [TÊN_1] gọi", {"[TÊN_1]": "Lan"}, 1, ["name"])


def test_matches_case_insensitively_across_whitespace_and_nfd() -> None:
    nfd = unicodedata.normalize("NFD", "Nguyễn Văn An")
    r = mask_for_ai(f"gặp NGUYỄN  VĂN AN và {nfd}", [KnownValue("name", "Nguyễn Văn An")])
    assert r.text == "gặp [TÊN_1] và [TÊN_1]"


def test_whole_words_and_longest_value_first() -> None:
    r = mask_for_ai("An toàn cho Nguyễn Văn An, anh An Khang", [KnownValue("name", "An"), KnownValue("name", "Nguyễn Văn An")])
    assert r.text == "[TÊN_1] toàn cho [TÊN_2], anh [TÊN_1] Khang"


def test_ignores_empty_null_and_short_values_and_escapes_regex() -> None:
    r = mask_for_ai(
        "a x.*y d",
        [{"kind": "other", "value": None}, {"kind": "other"}, KnownValue("other", "  "), KnownValue("other", "a"),
         KnownValue("other", "x.*y")],
    )
    assert r.text == "a [ẨN_1] d"
    assert r.tokens == {"[ẨN_1]": "x.*y"}


@pytest.mark.parametrize(
    "written",
    ["Nguyễn​Văn An", "Nguyễn­Văn An", "Ng​uyễn Văn An", "Ｎｇｕｙễｎ Văn An", "Nguyễn-Văn-An", "Nguyen Van An",
     "NGUYỄN VĂN AN"],
)
def test_defeats_obfuscation(written: str) -> None:
    r = mask_for_ai(f"khách {written} hỏi", [KnownValue("name", "Nguyễn Văn An")])
    assert r.text == "khách [TÊN_1] hỏi"
    assert r.tokens == {"[TÊN_1]": "Nguyễn Văn An"}


def test_fixed_shape_pii_wins_over_overlapping_known_value() -> None:
    assert mask_for_ai("sđt 0912 345 678", [KnownValue("other", "0912")]).text == "sđt [SĐT_1]"
    email = mask_for_ai("mail lan.nguyen@gmail.com, chị Lan", [KnownValue("name", "Lan")])
    assert email.text == "mail [EMAIL_1], chị [TÊN_1]"
    assert email.tokens == {"[EMAIL_1]": "lan.nguyen@gmail.com", "[TÊN_1]": "Lan"}


def test_existing_tokens_are_left_alone_and_numbering_continues() -> None:
    r = mask_for_ai("tiền sử [TÊN_1] gọi [SĐT_3]. Khách Hoà, 0987654321", [KnownValue("name", "Hoà"), KnownValue("other", "Tên")])
    assert r.text == "tiền sử [TÊN_1] gọi [SĐT_3]. Khách [TÊN_2], [SĐT_4]"
    assert r.tokens == {"[TÊN_2]": "Hoà", "[SĐT_4]": "0987654321"}
    assert unmask("[TÊN_1] và [TÊN_2]", r.tokens) == "[TÊN_1] và Hoà"


def test_same_phone_two_ways_same_token() -> None:
    r = mask_for_ai("gọi 0912 345 678 hoặc +84912345678, chồng 0987654321, mail A@B.vn và a@b.vn")
    assert r.text == "gọi [SĐT_1] hoặc [SĐT_1], chồng [SĐT_2], mail [EMAIL_1] và [EMAIL_1]"


def test_covers_every_redact_kind_in_order() -> None:
    r = mask_for_ai("CCCD 001234567890, MST 0312345678-001, thẻ 9704 1234 5678 9012, STK VCB 19036541234018")
    assert r.text == "CCCD [CCCD_1], MST [MST_1], thẻ [THẺ_1], STK VCB [STK_1]"
    assert list(r.tokens.values()) == ["001234567890", "0312345678-001", "9704 1234 5678 9012", "19036541234018"]


def test_leaves_hotlines_prices_and_dosages_alone() -> None:
    t = "Gọi 1800.6523, CoQ10 100mg giá 450.000đ, uống 1-2 viên/ngày"
    assert mask_for_ai(t) == MaskResult(t, {}, 0, [])


@pytest.mark.parametrize("bad", [None, 42, {}, ["0912345678"], b"0912345678", True])
def test_fail_closed_on_non_string(bad: object) -> None:
    with pytest.raises(TypeError):
        mask_for_ai(bad)


def test_rejects_malformed_known_values() -> None:
    with pytest.raises(TypeError):
        mask_for_ai("x", [{"kind": "phone", "value": "0912345678"}])
    with pytest.raises(TypeError):
        mask_for_ai("x", [{"kind": "name", "value": 42}])
    with pytest.raises(TypeError):
        mask_for_ai("x", "Lan")  # type: ignore[arg-type]


def test_unmask_leaves_unknown_tokens() -> None:
    assert unmask("[TÊN_9] và [SĐT_1]", {"[SĐT_1]": "0912345678"}) == "[TÊN_9] và 0912345678"


def test_ignores_absurd_token_numbers_for_numbering() -> None:
    r = mask_for_ai("[SĐT_99999999999999999999999] và 0912345678")
    assert r.text == "[SĐT_99999999999999999999999] và [SĐT_1]"
    assert unmask(r.text, r.tokens) == "[SĐT_99999999999999999999999] và 0912345678"
