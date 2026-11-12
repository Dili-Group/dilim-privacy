# Port of packages/privacy-js/src/text-invisibles.ts — only the part the PII redactor uses: the invisible /
# blank-lookalike tables and the EXTRACTION view (`normalize_for_extraction`, `extraction_view`).
#
# Offsets: the JS version counts UTF-16 code units; this port counts code points. Every offset produced
# here is consumed by code in this package that also counts code points, so outputs are identical.
#
# ── What counts as invisible ─────────────────────────────────────────────────────────────
# Exactly the Unicode `Default_Ignorable_Code_Point` property (DerivedCoreProperties.txt): code points that
# renderers draw as NOTHING by default. Written out as a table instead of `\p{Default_Ignorable_Code_Point}`
# because (1) the set must be DETERMINISTIC, not dependent on the engine's Unicode version, and (2) the reader
# sees every range and why.
#
# ── Blank look-alikes outside Default_Ignorable (M14-RR-TEXT-4) ─────────────────────────────
# Characters the reader still sees as BLANK (or nothing) that regexes (\s, \d, letters) do not recognise:
#   · "strip" — draws nothing: C0 controls except \t \n \v \f \r, DEL, C1 except NEL, U+FFF9–FFFB.
#   · "space" — draws a blank/line break: \v \f, NEL, U+2028/2029, BRAILLE PATTERN BLANK U+2800 (not JS \s!),
#     IDEOGRAPHIC SPACE U+3000. The EXTRACTION form reads them as " ".
# "Nguyễn<U+2800>Văn<U+2800>B" looks exactly like "Nguyễn Văn B"; "0912<U+2800>345<U+2800>678" reads as a phone.
#
# ── The EXTRACTION form (M14, M14-RR-TEXT-4/5/11) ─────────────────────────────────────────
# Drop every invisible / control character, then NFKC per cluster (full-width / mathematical digits → ASCII,
# "＠" → "@"). Only for MATCHING (numbers, emails, keywords) — never sent anywhere. Per cluster, additionally:
#   · blank look-alikes: "strip" dropped, "space" → " ";
#   · hyphens/dashes/minus that look like "-" (U+2010–2015, U+2212, U+2043, U+02D7, U+FE58, U+FE63) → "-";
#   · EVERY decimal digit (`\p{Nd}`: Arabic-Indic "٠٩١٢", Devanagari… — NFKC does NOT fold them) → ASCII digit,
#     and combining marks on a digit are dropped ("2" + combining dot below is still "2");
#   · do NOT NFKC a character whose NFKC contains a digit unless it is itself a digit (①, ², ½, ㍘…): otherwise
#     "①0912345678" became "10912345678" (11 digits, no phone pattern matches ⇒ phone leaked).
from __future__ import annotations

import bisect
import unicodedata
from collections.abc import Callable
from dataclasses import dataclass
from typing import Literal

import regex

# `Default_Ignorable_Code_Point` — Unicode 16. Ascending, non-overlapping.
INVISIBLE_RANGES: tuple[tuple[int, int, str], ...] = (
    (0x00AD, 0x00AD, "SOFT HYPHEN"),
    (0x034F, 0x034F, "COMBINING GRAPHEME JOINER"),
    (0x061C, 0x061C, "ARABIC LETTER MARK (bidi)"),
    (0x115F, 0x1160, "HANGUL CHOSEONG/JUNGSEONG FILLER"),
    (0x17B4, 0x17B5, "KHMER VOWEL INHERENT AQ/AA"),
    (0x180B, 0x180F, "MONGOLIAN FREE VARIATION SELECTORS + VOWEL SEPARATOR"),
    (0x200B, 0x200F, "ZERO WIDTH SPACE/NON-JOINER/JOINER, LRM, RLM"),
    (0x202A, 0x202E, "BIDI EMBEDDING/OVERRIDE (LRE…RLO)"),
    (0x2060, 0x206F, "WORD JOINER, INVISIBLE OPERATORS, BIDI ISOLATES, DEPRECATED FORMAT"),
    (0x3164, 0x3164, "HANGUL FILLER"),
    (0xFE00, 0xFE0F, "VARIATION SELECTOR 1–16"),
    (0xFEFF, 0xFEFF, "ZERO WIDTH NO-BREAK SPACE (BOM)"),
    (0xFFA0, 0xFFA0, "HALFWIDTH HANGUL FILLER"),
    (0xFFF0, 0xFFF8, "RESERVED (default ignorable)"),
    (0x1BCA0, 0x1BCA3, "SHORTHAND FORMAT CONTROLS"),
    (0x1D173, 0x1D17A, "MUSICAL SYMBOL FORMAT CONTROLS"),
    (0xE0000, 0xE0FFF, "TAG CHARACTERS (E0000–E007F), VARIATION SELECTOR 17–256 (E0100–E01EF), RESERVED"),
)

BlankLookalikeKind = Literal["strip", "space"]

# [from, to] (inclusive), how to read it, name. Ascending, non-overlapping, disjoint from INVISIBLE_RANGES.
BLANK_LOOKALIKE_RANGES: tuple[tuple[int, int, BlankLookalikeKind, str], ...] = (
    (0x0000, 0x0008, "strip", "C0 CONTROL (NUL…BS)"),
    (0x000B, 0x000C, "space", "LINE TABULATION, FORM FEED"),
    (0x000E, 0x001F, "strip", "C0 CONTROL (SO…US)"),
    (0x007F, 0x0084, "strip", "DELETE + C1 CONTROL"),
    (0x0085, 0x0085, "space", "NEXT LINE (NEL)"),
    (0x0086, 0x009F, "strip", "C1 CONTROL"),
    (0x2028, 0x2029, "space", "LINE / PARAGRAPH SEPARATOR"),
    (0x2800, 0x2800, "space", "BRAILLE PATTERN BLANK"),
    (0x3000, 0x3000, "space", "IDEOGRAPHIC SPACE"),
    (0xFFF9, 0xFFFB, "strip", "INTERLINEAR ANNOTATION ANCHOR/SEPARATOR/TERMINATOR"),
)

_INVISIBLE_STARTS = [r[0] for r in INVISIBLE_RANGES]
_BLANK_STARTS = [r[0] for r in BLANK_LOOKALIKE_RANGES]


def is_invisible_code_point(cp: int) -> bool:
    i = bisect.bisect_right(_INVISIBLE_STARTS, cp) - 1
    return i >= 0 and cp <= INVISIBLE_RANGES[i][1]


def blank_lookalike_kind(cp: int) -> BlankLookalikeKind | None:
    """Blank character outside Default_Ignorable ⇒ how to read it; anything else ⇒ None."""
    i = bisect.bisect_right(_BLANK_STARTS, cp) - 1
    if i >= 0 and cp <= BLANK_LOOKALIKE_RANGES[i][1]:
        return BLANK_LOOKALIKE_RANGES[i][2]
    return None


def _class_body(ranges: tuple[tuple[int, int], ...]) -> str:
    return "".join(
        f"\\U{a:08X}" if a == b else f"\\U{a:08X}-\\U{b:08X}" for a, b in ranges
    )


INVISIBLE_CHAR_CLASS: str = _class_body(tuple((a, b) for a, b, _ in INVISIBLE_RANGES))
_BLANK_LOOKALIKE_CLASS = _class_body(
    ((0x00, 0x08), (0x0B, 0x0C), (0x0E, 0x1F), (0x7F, 0x9F), (0x2028, 0x2029), (0x2800, 0x2800),
     (0x3000, 0x3000), (0xFFF9, 0xFFFB))
)

_MARK_RE = regex.compile(r"\p{M}")
_ND_RE = regex.compile(r"\p{Nd}")
_ASCII_DIGIT_RE = regex.compile(r"[0-9]")
# Hyphens/dashes/minus that look like "-" (U+FF0D is already folded by NFKC).
_DASH_LOOKALIKE_RE = regex.compile(r"[˗‐-―⁃−﹘﹣]")
# Anything the EXTRACTION form must change besides NFKC — none of it and NFKC changes nothing ⇒ identity map.
_NEEDS_VIEW_RE = regex.compile(
    f"[{INVISIBLE_CHAR_CLASS}]|[{_BLANK_LOOKALIKE_CLASS}]"
    r"|[˗‐-―⁃−﹘﹣]|(?![0-9])\p{Nd}|[0-9]\p{M}"
)
_EXTRACT_CACHE: dict[str, str] = {}
_EXTRACT_CACHE_MAX = 4096


def _ascii_digit(ch: str) -> str | None:
    """ASCII value of any decimal digit (`\\p{Nd}`), or None. Unicode guarantees every Nd block is a contiguous
    0–9 run starting at zero (adjacent blocks — mathematical digits — are still multiples of 10) ⇒ value =
    distance to the start of the contiguous Nd run, mod 10."""
    if "0" <= ch <= "9":
        return ch
    if not _ND_RE.match(ch):
        return None
    cp = ord(ch)
    run = 0
    while run < 100 and _ND_RE.match(chr(cp - run - 1)):
        run += 1
    return str(run % 10)


def _fold_extraction_unit(unit: str) -> str:
    """Fold ONE cluster (base character + following combining marks) into the EXTRACTION form."""
    hit = _EXTRACT_CACHE.get(unit)
    if hit is not None:
        return hit
    base = unit[0]
    out = _ascii_digit(base)
    if out is None and _DASH_LOOKALIKE_RE.match(base):
        out = "-"
    if out is None:
        k = unicodedata.normalize("NFKC", unit)
        # M14-RR-TEXT-11 — ①/²/½ are not digits: don't let NFKC turn them into digits glued to a neighbour.
        out = unicodedata.normalize("NFC", unit) if _ASCII_DIGIT_RE.search(k) else k
    if len(_EXTRACT_CACHE) < _EXTRACT_CACHE_MAX:
        _EXTRACT_CACHE[unit] = out
    return out


@dataclass(frozen=True, slots=True)
class _Built:
    text: str
    starts: list[int]
    ends: list[int]
    identity: bool


def _build_extraction(text: str, with_map: bool) -> _Built:
    if not _NEEDS_VIEW_RE.search(text) and unicodedata.normalize("NFKC", text) == text:
        return _Built(text, [], [], True)
    starts: list[int] = []
    ends: list[int] = []
    out: list[str] = []
    unit = ""
    unit_start = 0
    unit_end = 0

    def flush() -> None:
        if unit == "":
            return
        folded = _fold_extraction_unit(unit)
        out.append(folded)
        if with_map:
            starts.extend([unit_start] * len(folded))
            ends.extend([unit_end] * len(folded))

    for at, ch in enumerate(text):
        cp = ord(ch)
        if is_invisible_code_point(cp):
            continue
        blank = blank_lookalike_kind(cp)
        if blank == "strip":
            continue
        if blank is None and unit != "" and _MARK_RE.match(ch):
            unit += ch
            unit_end = at + 1
            continue
        flush()
        unit = " " if blank == "space" else ch
        unit_start = at
        unit_end = at + 1
    flush()
    return _Built("".join(out), starts, ends, False)


def normalize_for_extraction(text: str) -> str:
    """EXTRACTION form for matching — exactly `extraction_view(text).text`. Never sent anywhere (NFKC turns
    "ﬁ" into "fi"). Idempotent."""
    return _build_extraction(text, False).text


@dataclass(frozen=True, slots=True)
class ExtractionView:
    # EXTRACTION text (`normalize_for_extraction` per cluster) — for matching only.
    text: str
    # True ⇒ `text` equals the original (offsets coincide, no map).
    identity: bool
    # [start, end) in the ORIGINAL text of the extraction range [from, to) — always whole original clusters
    # (base + combining marks). An invisible character INSIDE the range belongs to it; at the edges it doesn't.
    to_original: Callable[[int, int], tuple[int, int]]


def extraction_view(text: str) -> ExtractionView:
    """EXTRACTION form plus an offset map back to the original. A "cluster" is one base character plus the
    combining marks after it (invisibles/controls are dropped before grouping ⇒ "c<ZWSP>̛" is still one
    cluster); every extraction character remembers the original range of the cluster it came from. Linear."""
    built = _build_extraction(text, True)
    if built.identity:
        return ExtractionView(text, True, lambda a, b: (a, b))
    starts, ends = built.starts, built.ends
    n = len(text)

    def to_original(frm: int, to: int) -> tuple[int, int]:
        if to <= frm or frm >= len(starts):
            p = starts[frm] if frm < len(starts) else n
            return (p, p)
        return (starts[frm], ends[min(to, len(ends)) - 1])

    return ExtractionView(built.text, False, to_original)
