# Port of packages/privacy-js/src/pii-patterns.ts (itself ported verbatim from dilim-agent-os
# platform/src/modules/governance/domain/pii-patterns.ts @ 12628f6, minus the egress foreign-script check).
# Ticket/doc references below (INV-9, M14-…, docs/…) point into agent-os. Legal basis today is
# Luật 91/2025/QH15 + NĐ 356/2025 (NĐ 13/2023 was replaced on 01/01/2026). Names and addresses are NOT caught
# here — `mask_for_ai` closes that gap with caller-supplied known values.
#
# ⚠️ THIS FILE CARRIES REAL LEGAL RISK. Changing it changes which personal data may leave the company.
#
# ── Limits of this approach, stated plainly ─────────────────────────────────────────────
# This is a set of PATTERNS, not a classifier. It catches data with a FIXED SHAPE (phone, email, ID number)
# and does NOT catch FULL NAMES or ADDRESSES. A Vietnamese full-name regex would also eat product names and
# disease names and break exactly the questions this system exists to answer.
#
# ── Why ORDER in the list is part of the design ─────────────────────────────────────────
# Patterns run SEQUENTIALLY on the same string; an earlier pattern eats first. The 16-digit card pattern
# must come before the phone pattern, or the phone pattern bites a chunk and leaves the tail exposed —
# half-masking is worse than not masking, because it looks masked.
#
# ── JS → Python regex translation rules (keep when editing) ─────────────────────────────
# · JS `\d` is ASCII ⇒ `[0-9]`; JS `\s` is the fixed set `_WS` below (the `regex` module's `\s` differs).
# · JS `$` without `m` is end-of-input ⇒ `\Z` or `fullmatch` (Python `$` also matches before a final "\n").
# · JS `i` (+`u`) is simple case folding, under which "i" never matches "İ" (U+0130); the `regex` module's
#   IGNORECASE does match it ⇒ every literal "i" in a case-insensitive pattern goes through `_ci`.
#   (ſ / Kelvin sign also differ for non-`u` JS patterns, but NFKC removes them before any pattern runs.)
# · `exempt` windows are measured in UTF-16 code units like JS (`_window_before` / `_window_after`).
from __future__ import annotations

from collections.abc import Callable, Sequence
from dataclasses import dataclass

import re

import regex

from .pii_types import PiiKind

# JS `\s`: WhiteSpace + LineTerminator.
_WS = r"\t\n\x0b\x0c\r \xa0  -     　﻿"
_S = f"[{_WS}]"
_WS_RE = regex.compile(_S)
_WS_RUN_RE = regex.compile(f"{_S}+")


def _ci(src: str) -> str:
    """Make every literal "i" of a case-insensitive pattern match only i/I (see header)."""
    return src.replace("i", "(?-i:[iI])")


@dataclass(frozen=True, slots=True)
class PiiMatchContext:
    """Context of one match: `input` is the string the pattern is scanning (EXTRACTION form, already-redacted
    ranges filled), `index` is the match offset (code points)."""

    input: str
    index: int


ExemptFn = Callable[[str, Sequence[str | None], PiiMatchContext], bool]


@dataclass(frozen=True, slots=True)
class PiiPattern:
    kind: PiiKind
    # Stdlib `re` only where `regex` would be slower and no `regex` feature is needed (see the email pattern).
    pattern: regex.Pattern[str] | re.Pattern[str]
    # Replacement. Deliberately Vietnamese: it goes into the prompt and the model must understand data was hidden.
    placeholder: str
    # M14 round 2 — this match is NOT PII (keep the text). Gets the match, its groups and the context, for
    # exceptions that would make the regex unreadable (and easily quadratic) if written into it. Reads only a
    # bounded window around `index` — stays linear.
    exempt: ExemptFn | None = None


# Banks/wallets that often sit between the keyword and the number ("STK ACB: 12345678", M14-RR-TEXT-6).
# Lower-case folded, matched with IGNORECASE.
BANK_CODES = (
    "vietcombank|vcb|vietinbank|vtb|ctg|bidv|agribank|agr|techcombank|tcb|mbbank|mb|acb|vpbank|vpb|sacombank|stb|"
    "tpbank|tpb|hdbank|hdb|vib|shb|ocb|msb|seabank|eximbank|eib|scb|lpbank|lpb|lienvietpostbank|abbank|abb|namabank|"
    "nab|bacabank|bab|pvcombank|pvb|kienlongbank|klb|vietabank|vab|ncb|pgbank|saigonbank|sgb|baovietbank|bvb|bvbank|"
    "gpbank|oceanbank|cbbank|vietbank|vccb|dongabank|dab|shinhan|woori|hsbc|citibank|uob|momo|zalopay|viettelpay|"
    "viettel money|timo|cake|ubank|tnex"
)

# "tài khoản 1121 1122", "tk 111 112 131": ACCOUNTING account codes — 2 groups of 3–4 digits or 3 groups of 3,
# whitespace-separated. Only the SHAPE; each group must also be a real code (`_is_accounting_code`).
_ACCOUNTING_CODES_RE = regex.compile(f"[0-9]{{3,4}}{_S}[0-9]{{3,4}}|[0-9]{{3}}{_S}[0-9]{{3}}{_S}[0-9]{{3}}")
# M14-R3-TEXT-2 — real level-1 account codes (TT200/2014 ∪ TT133/2016 ∪ 161 of the old QĐ15). Level-1 codes
# never contain 0 and there are only ~75 of them: a 9-digit account number written 3-3-3 whose three groups are
# all real codes is extremely rare (~0.06%).
_ACCOUNTING_L1: frozenset[str] = frozenset(
    (
        "111 112 113 121 128 131 133 136 138 141 151 152 153 154 155 156 157 158 161 171 211 212 213 214 215 217 221 222 "
        "228 229 241 242 243 244 331 333 334 335 336 337 338 341 343 344 347 352 353 356 357 411 412 413 414 417 418 419 "
        "421 441 461 466 511 515 521 611 621 622 623 627 631 632 635 641 642 711 811 821 911"
    ).split(" ")
)


def _is_accounting_code(group: str) -> bool:
    """One group is an accounting code: level 1 (3 digits, listed) or level 2 (level 1 + one digit 1–9)."""
    if len(group) == 3:
        return group in _ACCOUNTING_L1
    return len(group) == 4 and group[:3] in _ACCOUNTING_L1 and group[3] != "0"


# PLAIN keyword — "tài khoản"/"tk" without "số", "ngân hàng" or a bank code.
_ACCOUNTING_LEAD_RE = regex.compile(_ci(f"(?:tài{_S}*khoản|tk)[{_WS}:]*"), regex.IGNORECASE)
# ORDER / marketplace words right before a 13–19 digit run ⇒ order number, not an account number.
_ORDER_CONTEXT = (
    f"mã{_S}?đơn(?:{_S}?hàng)?|đơn(?:{_S}?hàng)?|mã{_S}?vận{_S}?đơn|vận{_S}?đơn|order(?:{_S}?id)?|tracking|"
    f"tiktok(?:{_S}?shop)?|lazada|shopee|tiki|sendo"
)
# Order context RIGHT BEFORE the digits (anchored at the end of the preceding text). Allows ≤ 2 extra
# "số"/"id"/marketplace pieces. Every quantifier bounded ⇒ longest phrase ~50 chars; the caller passes 80.
_ORDER_BEFORE_RE = regex.compile(
    _ci(
        rf"(?<![\p{{L}}\p{{N}}])(?:{_ORDER_CONTEXT})(?:[{_WS}:#.\-]{{1,3}}(?:{_ORDER_CONTEXT}|số|id|no|code)){{0,2}}"
        rf"[{_WS}:#.\-]{{0,3}}\Z"
    ),
    regex.IGNORECASE,
)

# M14-R3-TEXT-2 — BANK sign around a match: "STK" or a bank/wallet code, whole word. Present within ±3 words ⇒
# the number is a real account number and the "accounting code"/"order number" exceptions are dropped. Plain
# "ngân hàng" does not count: account 112 IS "tiền gửi ngân hàng" — accountants write both side by side daily.
_BANK_NEAR_RE = regex.compile(
    _ci(rf"(?<![\p{{L}}\p{{N}}])(?:stk|{BANK_CODES})(?![\p{{L}}\p{{N}}])"), regex.IGNORECASE
)
# Characters (UTF-16 code units, like JS) each side to take ≤ 3 words — bounded ⇒ constant cost per match.
_NEAR_WINDOW = 64


def _units(ch: str) -> int:
    return 2 if ord(ch) > 0xFFFF else 1


def _window_before(s: str, end: int, limit: int) -> tuple[int, bool]:
    """Start (code points) of JS `s.slice(max(0, endUnits - limit), endUnits)`. Second value: the JS start splits a
    surrogate pair — the start returned then INCLUDES that astral character (it stands in for the lone low
    surrogate JS keeps; callers that care must treat it as such)."""
    j, used = end, 0
    while j > 0 and used + _units(s[j - 1]) <= limit:
        used += _units(s[j - 1])
        j -= 1
    if j > 0 and used < limit:
        return j - 1, True
    return j, False


def _window_after(s: str, start: int, limit: int) -> tuple[int, bool]:
    """End (code points) of JS `s.slice(startUnits, min(len, startUnits + limit))`; second value as above."""
    e, used, n = start, 0, len(s)
    while e < n and used + _units(s[e]) <= limit:
        used += _units(s[e])
        e += 1
    if e < n and used < limit:
        return e + 1, True
    return e, False


def _bank_context_near(s: str, frm: int, to: int) -> bool:
    """Is there a bank sign in ≤ 3 words right before `frm` or ≤ 3 words right after `to` (whitespace-split)?"""
    start, split = _window_before(s, frm, _NEAR_WINDOW)
    before = [w for w in _WS_RUN_RE.split(s[start:frm]) if w != ""]
    # Window cut inside a word ⇒ drop the truncated first piece (don't let "xxacb" become "acb").
    # (A split surrogate pair is a cut word too: JS sees a non-space high surrogate before its window.)
    if split or (start > 0 and not _WS_RE.match(s[start - 1])):
        before = before[1:]
    end, split = _window_after(s, to, _NEAR_WINDOW)
    after = [w for w in _WS_RUN_RE.split(s[to:end]) if w != ""]
    if split or (end < len(s) and not _WS_RE.match(s[end])):
        after = after[:-1]
    return bool(_BANK_NEAR_RE.search(" ".join(before[-3:])) or _BANK_NEAR_RE.search(" ".join(after[:3])))


# M14-R3-TEXT-1 — a MONEY tail right before: a thousands/decimal run `\d{1,3}(?:[.,]\d{3})*` + "." or ",".
# Phones/IDs never follow one ("2.000.000.000 đ": tail "000.000.000" opens with 0 — M14-RR-TEXT-12). The
# preceding run must have the exact money shape: start at a boundary (not after a digit, ".", ",", "+" or
# "digit + whitespace") with a first group of ≤ 3 digits, so a list "0903123456,0912345678" pasted from a
# spreadsheet still masks every number. Bounded quantifiers ⇒ constant cost per position.
_AFTER_MONEY_GUARD = rf"(?<!(?<![0-9.,+]|[0-9]{_S})[0-9]{{1,3}}(?:[.,][0-9]{{3}}){{0,8}}[.,])"

# "tk 12.09.2025": a date, not an account number.
_DATE_SHAPE_RE = regex.compile(
    r"(?:0?[1-9]|[12][0-9]|3[01])[./-](?:0?[1-9]|1[0-2])[./-](?:[0-9]{2}|[0-9]{4})"
)


def _hidden(what: str) -> str:
    """The replacement must NOT match any pattern again — otherwise a second scan (conversation history going
    through several turns) masks over itself and the count inflates. No pattern below matches Vietnamese
    letters in square brackets, so this holds."""
    return f"[đã ẩn: {what}]"


def _bank_account_keyword_exempt(match: str, groups: Sequence[str | None], ctx: PiiMatchContext) -> bool:
    lead = groups[0] or ""
    digits = match[len(lead):]
    if _DATE_SHAPE_RE.fullmatch(digits):
        return True
    return (
        _ACCOUNTING_LEAD_RE.fullmatch(lead) is not None
        and _ACCOUNTING_CODES_RE.fullmatch(digits) is not None
        and all(_is_accounting_code(g) for g in _WS_RE.split(digits))
        and not _bank_context_near(ctx.input, ctx.index, ctx.index + len(match))
    )


def _bank_account_bare_exempt(match: str, _groups: Sequence[str | None], ctx: PiiMatchContext) -> bool:
    start, split = _window_before(ctx.input, ctx.index, 80)
    # A lone low surrogate at the JS window start can never be part of an order phrase (≤ ~50 chars) ⇒ drop it.
    start += split
    return _ORDER_BEFORE_RE.search(ctx.input[start:ctx.index]) is not None and not _bank_context_near(
        ctx.input, ctx.index, ctx.index + len(match)
    )


_I = regex.IGNORECASE

PII_PATTERNS: tuple[PiiPattern, ...] = (
    PiiPattern(
        # Email — the least controversial and most common pattern in sales questions.
        #
        # 🔴 The part before `@` is BOUNDED `{1,64}` (RFC 5321: local-part ≤ 64) — that is what makes it LINEAR.
        # The old `[…]+@` was quadratic: 100 000 "x" took ~20 s. With the bound each start position costs
        # ≤ 64 steps ⇒ O(64·n). Identical on every real email; only difference: a run > 64 chars before `@`
        # (not a valid email) gets only its last 64 chars masked. Guarded by tests/test_linear.py.
        #
        # Python port: compiled with stdlib `re`, not `regex`. On "a"×64 + "@" + "a."×50 000 the `regex` module
        # backtracks `[A-Za-z0-9.-]+\.` QUADRATICALLY (measured 24 s on 100 KB) while `re` stays linear (~50 ms).
        # ASCII classes, no flags ⇒ identical semantics in both engines.
        kind="email",
        pattern=re.compile(r"[A-Za-z0-9._%+-]{1,64}@[A-Za-z0-9.-]+\.[A-Za-z]{2,}"),
        placeholder=_hidden("email"),
    ),
    PiiPattern(
        # 16-digit bank card, optionally grouped 4-4-4-4. BEFORE the phone pattern (see header).
        kind="bank-card",
        pattern=regex.compile(rf"(?<![0-9])[0-9]{{4}}(?:[{_WS}.-]?[0-9]{{4}}){{3}}(?![0-9])"),
        placeholder=_hidden("số thẻ"),
    ),
    PiiPattern(
        # CCCD: 12 contiguous digits. 9 bare digits are not taken here — see the keyword pattern below.
        kind="national-id",
        pattern=regex.compile(r"(?<![0-9])[0-9]{12}(?![0-9])"),
        placeholder=_hidden("số căn cước"),
    ),
    PiiPattern(
        # M14-PRIVACY-3 — 12-digit CCCD WRITTEN IN GROUPS 3-3-3-3 ("001 099 012 345") or 4-4-4 ("0790 9200 1234").
        # BEFORE the phone pattern (otherwise it bites the first 9 digits and the last group leaks). Must open with
        # `0` (province code 001–096): "100.000.000.000 đồng" never matches. M14-RR-TEXT-12 / M14-R3-TEXT-1: blocked
        # only after a MONEY tail (`_AFTER_MONEY_GUARD`), so a list "001 203 004 567,001 203 004 568" masks both.
        kind="national-id",
        pattern=regex.compile(
            rf"(?<![0-9]){_AFTER_MONEY_GUARD}0(?:[0-9]{{2}}(?:[{_WS}.-]?[0-9]{{3}}){{3}}|[0-9]{{3}}(?:[{_WS}.-]?[0-9]{{4}}){{2}})(?![0-9])"
        ),
        placeholder=_hidden("số căn cước"),
    ),
    PiiPattern(
        # CMND/CCCD WITH a KEYWORD. The keyword is needed because 9 bare digits share their shape with product
        # codes, order numbers and registration numbers ("tra giúp em đơn 123456789").
        #
        # Whitespace after the keyword is `\s*(?:(?:số|no\.?|:)\s*)?`, not `\s*(?:…)?\s*`: the same set of
        # matches (and group 1), but two adjacent `\s*` competing for one whitespace run is quadratic on
        # "cccd" + 100 000 spaces (M10).
        kind="national-id",
        pattern=regex.compile(
            _ci(
                rf"((?:cccd|cmnd|cmt|căn{_S}*cước|chứng{_S}*minh(?:{_S}*(?:nhân{_S}*dân|thư))?){_S}*(?:(?:số|no\.?|:){_S}*)?)"
                r"(?<![0-9])[0-9]{9,12}(?![0-9])"
            ),
            _I,
        ),
        placeholder=f"$1{_hidden('số căn cước')}",
    ),
    PiiPattern(
        # M14-PRIVACY-1 — bank account number WITH a KEYWORD ("STK 1903 6541 2340 18", "số tài khoản: 0071…",
        # "tk 0351000123456"). Vietnamese account numbers are 6–19 digits ⇒ with a keyword, 6–19 digits, allowing
        # space/dot/dash. Keyword kept via `$1`; left boundary "not a letter/digit" so "tk" never matches mid-word.
        #
        # M14-RR-TEXT-6 — the commonest real form has WORDS between keyword and number: "STK ACB: 12345678",
        # "stk là 1903654123", "Tài khoản VCB - 1903654123". Up to 3 pieces, each "số"/"là"/"ngân hàng"/a bank or
        # wallet code (`BANK_CODES`, whole word) or ":"/"-". NOT any word: "tài khoản khách đã chuyển 500000" is an
        # amount. Each piece is non-empty ⇒ the `\s*` are never adjacent; `{0,3}` ⇒ linear.
        #
        # Exceptions (`exempt`, M14-RR-PRIVACY-1 false positives): "tài khoản 1121 1122 tháng 9" (ACCOUNTING codes)
        # and "tk 12.09.2025" (a date). Only with a PLAIN keyword and 2 groups of 3–4 / 3 groups of 3 digits.
        # M14-R3-TEXT-2 — narrowed: (1) every group must be a real account code (`_is_accounting_code`);
        # (2) "STK"/a bank code within ±3 words ⇒ not exempt. The DATE exception is unchanged.
        kind="bank-account",
        pattern=regex.compile(
            _ci(
                rf"((?<![\p{{L}}\p{{N}}])(?:stk|số{_S}*(?:tài{_S}*khoản|tk)|tài{_S}*khoản(?:{_S}*ngân{_S}*hàng)?|tk)"
                rf"(?:{_S}*(?:(?:số|là|ngân{_S}*hàng|{BANK_CODES})(?![\p{{L}}\p{{N}}])|[:\-])){{0,3}}{_S}*)"
                rf"(?<![0-9])[0-9](?:[{_WS}.-]?[0-9]){{5,18}}(?![0-9])"
            ),
            _I,
        ),
        placeholder=f"$1{_hidden('số tài khoản')}",
        exempt=_bank_account_keyword_exempt,
    ),
    PiiPattern(
        # M14-PRIVACY-1 — 13–19 CONTIGUOUS digits without a keyword ("chuyển về 21510001234567 BIDV"): no
        # phone/ID/tax ID is that long (16-digit cards were eaten earlier), so almost always an account number.
        # Narrow exceptions: product barcodes (EAN-13/GTIN, "mã vạch 8936012345678") and international-dial phones
        # "0084912345678" (left to the phone pattern).
        #
        # M14 round 2 — marketplace order numbers are also 13–19 digits. Exempt ONLY right after an explicit ORDER
        # word (`_ORDER_BEFORE_RE`). Trade-off chosen: mis-masking an order number only degrades a question;
        # missing an account number leaks D3 data. M14-R3-TEXT-2 — the order context moved to `exempt` so a BANK
        # sign nearby ("CK đơn 21510001234567 BIDV") still masks.
        kind="bank-account",
        pattern=regex.compile(
            _ci(
                rf"(?<![0-9])(?=[0-9]{{13,19}}(?![0-9]))(?!0084[0-9]{{9}}(?![0-9]))"
                rf"(?<!(?:mã{_S}?vạch|barcode|ean(?:-?13)?|gtin)[{_WS}:#]{{0,3}})[0-9]{{13,19}}(?![0-9])"
            ),
            _I,
        ),
        placeholder=_hidden("số tài khoản"),
        exempt=_bank_account_bare_exempt,
    ),
    PiiPattern(
        # Personal tax ID in the 10-3 form. Only with the hyphen: 10 bare digits collide with too much else.
        kind="tax-id",
        pattern=regex.compile(r"(?<![0-9])[0-9]{10}-[0-9]{3}(?![0-9])"),
        placeholder=_hidden("mã số thuế"),
    ),
    PiiPattern(
        # Vietnamese phone: `0…` or `+84…`/`84…`, with space/dot/dash separators.
        #
        # Deliberately does NOT take 1800/1900 numbers: published service hotlines, not personal data (the
        # pattern requires a `0` or `84` prefix).
        #
        # M14-PRIVACY-2 — "(+84) 912 345 678", "0084…" (international dial), area code in brackets "(028) 3823 4567",
        # en/em dash "0912–345–678". `0084` comes BEFORE `0` in the alternation.
        #
        # M14-RR-TEXT-5 — "0912 - 345 - 678", "0912  345  678", "+84 (0) 912 …", "0912/345/678", "0912_345_678".
        # Separator between two digits: `\s{1,3}` OR one of `-./_` with ≤ 3 whitespace each side — BOUNDED ⇒
        # linear. Unicode hyphens, U+2800, Arabic-Indic digits, marks on digits are already folded by
        # `extraction_view`.
        #
        # M14-RR-TEXT-12 — no phone right after a MONEY tail (`_AFTER_MONEY_GUARD`); a "0xx.xxx.xxx đ" thousands run
        # followed by a currency unit is not a phone; a date "05/06/2026" (same separator twice, day ≤ 2 digits) is
        # not a phone; and `(?<!\d:)` — "14:05 25/09/2026" is a time, not the phone "0525092026".
        kind="phone",
        pattern=regex.compile(
            _ci(
                rf"(?<![0-9])(?<![0-9]:){_AFTER_MONEY_GUARD}(?!0[0-9]([./-])[0-9]{{1,2}}\1[0-9]{{2,4}}(?![0-9]))"
                rf"(?!0[0-9]{{2}}(?:[{_WS}.,][0-9]{{3}}){{1,6}}{_S}?(?:đồng|đ|₫|vnđ|vnd)(?![\p{{L}}\p{{N}}]))"
                rf"(?:(?:\(\+?84\)|\+?84|0084)(?:{_S}{{0,3}}\(0\))?|\(0[0-9]{{1,3}}\)|0)"
                rf"(?:{_S}{{0,3}}[\-./_–—]{_S}{{0,3}}|{_S}{{1,3}})?[0-9]"
                rf"(?:(?:{_S}{{0,3}}[\-./_–—]{_S}{{0,3}}|{_S}{{1,3}})?[0-9]){{7,9}}(?![0-9])"
            ),
            _I,
        ),
        placeholder=_hidden("số điện thoại"),
    ),
)
