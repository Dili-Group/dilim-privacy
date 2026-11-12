# Port of packages/privacy-js/src/phone.ts.
from __future__ import annotations

import regex

from .text_invisibles import normalize_for_extraction

_NON_DIGIT = regex.compile(r"[^0-9]")
_BARE_MOBILE = regex.compile(r"[35789][0-9]{8}")
_NATIONAL = regex.compile(r"0[0-9]{9,10}")


def normalize_phone(value: object) -> str | None:
    """Canonical Vietnamese phone form for matching one person across DiLiM apps: digits only, national `0`
    prefix ("+84 901-234-567" ⇒ "0901234567").

    Same output as dilim-crm `crm_normalize_vn_phone` and dilim-linh-ai-os `normalize_phone` for the standard
    forms (`0…`, `+84…`, `84…`, separators). Deliberately different elsewhere:
    - "+84 (0) 912…" and "0084 912…" give "0912…" (the older helpers return "00912…" / "0084912…");
    - a bare 9-digit mobile with its leading 0 lost to a spreadsheet ("912345678") gets the 0 back;
    - anything that is not a 10-digit mobile / 11-digit landline returns None instead of a raw digit string —
      callers must not build a matching key from a malformed value.
    """
    if not isinstance(value, str):
        return None
    # Extraction form folds invisibles, full-width / Arabic-Indic digits and dash look-alikes first.
    digits = _NON_DIGIT.sub("", normalize_for_extraction(value))
    if digits.startswith("0084"):
        digits = digits[4:]
    elif digits.startswith("84") and len(digits) >= 11:
        digits = digits[2:]
    elif digits.startswith("0"):
        digits = digits[1:]
    elif not _BARE_MOBILE.fullmatch(digits):
        return None
    # "+84 (0) 912 …" keeps a trunk 0 after the country code.
    if digits.startswith("0"):
        digits = digits[1:]
    national = f"0{digits}"
    return national if _NATIONAL.fullmatch(national) else None
