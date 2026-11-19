# Port of packages/privacy-js/src/detect.ts — heuristic detection of Vietnamese person names and street
# addresses in free text (spec/privacy-api.md §8), the third pass of `mask_for_ai` after fixed-shape PII and
# known values. Opt-in: `detect` absent ⇒ never runs.
#
# No regex sees the whole text except the word splitter `[\p{L}\p{M}\p{N}]+`: the text is cut into words once,
# and every rule looks at a word, its neighbours and the separator ("gap") in front of it, moving forward with a
# bounded look-ahead, so the pass is linear in the text length (tests/test_detect.py).
#
# Rules (a later rule never takes a word an earlier pass or rule took) — details in the JS module:
#   ADDRESS — a run from an anchor ("số", "đường", "ngõ", "phường", "P.", "TP"…) followed by a number, a
#     capitalised word or another anchor, or from a house number ("12", "45/7", "12A"), over numbers,
#     capitalised words, anchors and ", " / " - " / "/". It counts with an anchor + number + street/place word,
#     two street-level anchors, or a house number + two capitalised words.
#   NAME — 1–3 capitalised syllables after a form of address (4 when the first is a family name), or 2–4
#     capitalised syllables starting with a common family name. Places, an allow-list, a capitalised run right
#     after a street anchor and a run of 5+ capitalised words (a heading) are never names.
#
# Port notes: offsets are code points here and UTF-16 units in JS, consistently within each port, and no rule
# depends on the length of a gap, so outputs match (spec/test-vectors.json). Negative indices must be guarded:
# JS `words[-1]` is undefined, Python's is the last word.
from __future__ import annotations

import unicodedata
from collections.abc import Callable, Mapping, Sequence
from dataclasses import dataclass
from functools import lru_cache
from typing import Literal, TypedDict

import regex

DetectedKind = Literal["name", "address"]


class DetectOptions(TypedDict, total=False):
    names: bool
    addresses: bool


@dataclass(frozen=True, slots=True)
class DetectedSpan:
    """A detected span on the input, [frm, to)."""

    frm: int
    to: int
    kind: DetectedKind


# ~100 common Vietnamese family names. Rare surnames that are also common words (Văn, Hoa, Sơn, Đồng…) are left out.
_FAMILY_NAMES = (
    "nguyễn", "trần", "lê", "phạm", "hoàng", "huỳnh", "phan", "vũ", "võ", "đặng", "bùi", "đỗ", "hồ", "ngô",
    "dương", "lý", "lương", "đinh", "trương", "đoàn", "trịnh", "đào", "mai", "cao", "lâm", "hà", "tô", "tạ",
    "châu", "thái", "phùng", "quách", "lưu", "tăng", "la", "kiều", "từ", "vương", "hứa", "mạc", "triệu", "khúc",
    "lục", "thân", "đàm", "tôn", "thạch", "tiêu", "lã", "lò", "chu", "diệp", "hàn", "khổng", "kim", "lại",
    "ninh", "nghiêm", "ông", "phí", "tào", "tống", "trình", "vi", "âu", "bạch", "cù", "cung", "doãn", "dư",
    "đậu", "giáp", "hầu", "khương", "khưu", "lư", "mã", "nông", "phó", "sầm", "tất", "vưu", "đới", "lữ", "lỗ",
    "mẫn", "ung", "ứng", "bế", "hán", "nhan", "thiều", "khuất", "bành", "cấn", "mạch",
)  # fmt: skip

# Forms of address that precede a name. Two-word forms are tried first ("bác sĩ" before "bác").
_FORMS_OF_ADDRESS = (
    "bác sĩ", "dược sĩ", "y tá", "điều dưỡng", "khách hàng", "cô giáo", "thầy giáo", "anh trai", "chị gái",
    "em gái", "em trai", "anh", "chị", "em", "cô", "chú", "bác", "ông", "bà", "bạn", "khách", "thầy", "cụ",
    "dì", "cậu", "mợ", "thím", "cháu", "con", "chồng", "vợ",
)  # fmt: skip

# Address anchors: (words, weak, abbreviation). `weak` ones join a run but never make it an address on their own:
# "số" is also "number" ("số 3 hộp"), and a province-level anchor names a province, which alone is not an address.
_ADDRESS_ANCHORS: tuple[tuple[str, bool, bool], ...] = (
    ("số nhà", True, False),
    ("số", True, False),
    ("thành phố", True, False),
    ("tỉnh", True, False),
    ("tp", True, True),
    ("tổ dân phố", False, False),
    ("khu dân cư", False, False),
    ("khu đô thị", False, False),
    ("khu phố", False, False),
    ("thị trấn", False, False),
    ("thị xã", False, False),
    ("quốc lộ", False, False),
    ("tỉnh lộ", False, False),
    ("đại lộ", False, False),
    ("chung cư", False, False),
    ("căn hộ", False, False),
    ("đường", False, False),
    ("phố", False, False),
    ("ngõ", False, False),
    ("ngách", False, False),
    ("hẻm", False, False),
    ("kiệt", False, False),
    ("thôn", False, False),
    ("xóm", False, False),
    ("ấp", False, False),
    ("tổ", False, False),
    ("khu", False, False),
    ("lô", False, False),
    ("tầng", False, False),
    ("phường", False, False),
    ("xã", False, False),
    ("quận", False, False),
    ("huyện", False, False),
    ("kp", False, True),
    ("tx", False, True),
    ("tt", False, True),
    ("p", False, True),
    ("q", False, True),
)
# Abbreviations that are only anchors when written with their dot ("P.3", "Q. 1"): bare "p"/"q" are too common.
_DOT_ONLY = frozenset({"p", "q", "tx", "tt"})

# All-caps place abbreviations allowed inside an address run ("TP.HCM", "Q.1, HN").
_PLACE_ABBREVIATIONS = frozenset({"hcm", "tphcm", "hn", "sg", "đn", "dn", "hp", "brvt"})

# The 34 provinces/cities after the 2025 merger, well-known former provinces and cities. Never a name.
_PLACES = (
    # 6 centrally governed cities + 28 provinces (Nghị quyết 202/2025/QH15).
    "Hà Nội", "Huế", "Hải Phòng", "Đà Nẵng", "Hồ Chí Minh", "Cần Thơ",
    "Tuyên Quang", "Cao Bằng", "Lai Châu", "Lào Cai", "Thái Nguyên", "Điện Biên", "Lạng Sơn", "Sơn La", "Phú Thọ",
    "Bắc Ninh", "Quảng Ninh", "Hưng Yên", "Ninh Bình", "Thanh Hóa", "Nghệ An", "Hà Tĩnh", "Quảng Trị",
    "Quảng Ngãi", "Gia Lai", "Khánh Hòa", "Lâm Đồng", "Đắk Lắk", "Đồng Nai", "Tây Ninh", "Vĩnh Long",
    "Đồng Tháp", "Cà Mau", "An Giang",
    # Former provinces, still on every ID card and in most addresses people type.
    "Hà Giang", "Yên Bái", "Bắc Kạn", "Hòa Bình", "Vĩnh Phúc", "Bắc Giang", "Thái Bình", "Hà Nam", "Nam Định",
    "Quảng Bình", "Kon Tum", "Bình Định", "Phú Yên", "Ninh Thuận", "Đắk Nông", "Bình Thuận", "Bình Phước",
    "Bà Rịa", "Vũng Tàu", "Bình Dương", "Long An", "Tiền Giang", "Bến Tre", "Trà Vinh", "Sóc Trăng",
    "Hậu Giang", "Bạc Liêu", "Kiên Giang", "Quảng Nam", "Thừa Thiên Huế", "Thừa Thiên",
    # Well-known cities and names of the country.
    "Sài Gòn", "Thủ Đức", "Biên Hòa", "Nha Trang", "Đà Lạt", "Hạ Long", "Phú Quốc", "Hội An", "Quy Nhơn",
    "Buôn Ma Thuột", "Việt Nam",
)  # fmt: skip

# Capitalised phrases that are not people: countries, continents, herbal products named like a person, brands.
_ALLOWED = (
    "Thái Lan", "Anh Quốc", "Hàn Quốc", "Nhật Bản", "Trung Quốc", "Hoa Kỳ", "Châu Á", "Châu Âu", "Châu Phi", "Châu Mỹ",
    "Hà Thủ Ô", "Đinh Lăng", "Hoàng Kỳ", "Hoàng Liên", "Hoàng Cầm", "Hồng Sâm", "Đỗ Trọng", "Trần Bì",
    "Bạch Truật", "Bạch Chỉ", "Kim Ngân", "Linh Chi", "Đông Trùng Hạ Thảo", "Trà Xanh", "Cao Dán",
    "Dili", "Zalo", "Facebook", "Google", "Shopee", "Lazada", "Tiki", "Momo", "Grab", "Vitamin", "Omega",
    "Canxi", "Collagen", "Glucosamine",
)  # fmt: skip

_WORD_RE = regex.compile(r"[\p{L}\p{M}\p{N}]+")
_CAPITALISED_RE = regex.compile(r"\p{Lu}[\p{Ll}\p{M}]*")
_NUMBER_RE = regex.compile(r"[A-Za-z]?[0-9]+[A-Za-z]?")
_HOUSE_NUMBER_RE = regex.compile(r"[0-9]+[A-Za-z]?")
_ASCII_WORD_RE = regex.compile(r"[A-Za-z]+")
_SPACE_GAP_RE = regex.compile(r"[ \t]+")
_JOIN_GAP_RE = regex.compile(r"[ \t]*[,/-]?[ \t]*")
_DOT_GAP_RE = regex.compile(r"\.[ \t]*")
_WHITESPACE_RE = regex.compile(r"[ \t]")
# A number joined to the next by one of these is a price, decimal or time ("450.000", "1,5", "14:05").
_CHAIN_BREAKER_RE = regex.compile(r"[.,:]")
_MARKS = regex.compile(r"\p{M}")


@dataclass(slots=True)
class _Word:
    frm: int
    to: int
    lower: str
    folded: str
    ascii: bool
    capitalised: bool
    number: bool
    # Text between the previous word (or the start) and this word.
    gap: str
    # Inside an earlier span (fixed-shape PII, known value, existing token) or claimed by an earlier rule.
    taken: bool


@dataclass(frozen=True, slots=True)
class _Entry:
    parts: tuple[str, ...]
    folded: tuple[str, ...]
    weak: bool = False
    abbreviation: bool = False


@lru_cache(maxsize=4096)
def _fold(s: str) -> str:
    """Lowercase, no diacritics, đ→d — same folding as known values in mask.py."""
    return _MARKS.sub("", unicodedata.normalize("NFD", s)).replace("đ", "d").replace("Đ", "d").lower()


def _entry(words: str, weak: bool = False, abbreviation: bool = False) -> _Entry:
    parts = tuple(unicodedata.normalize("NFC", words).split(" "))
    return _Entry(parts, tuple(_fold(p) for p in parts), weak, abbreviation)


@dataclass(frozen=True, slots=True)
class _Entries:
    """Entries sorted longest first, plus their first words: most words start no entry, and checking that with
    two set lookups instead of one call per entry is what keeps this port near the speed of the JS one."""

    entries: tuple[_Entry, ...]
    first: frozenset[str]
    first_folded: frozenset[str]

    def could_start(self, w: _Word) -> bool:
        return w.lower in self.first or w.folded in self.first_folded


def _by_length(entries: Sequence[_Entry]) -> _Entries:
    # Stable, like JS Array.prototype.sort: equal lengths keep list order.
    ordered = tuple(sorted(entries, key=lambda e: -len(e.parts)))
    return _Entries(ordered, frozenset(e.parts[0] for e in ordered), frozenset(e.folded[0] for e in ordered))


def _phrase_index(phrases: Sequence[str]) -> Mapping[str, _Entries]:
    grouped: dict[str, list[_Entry]] = {}
    for e in _by_length([_entry(p.lower()) for p in phrases]).entries:
        grouped.setdefault(e.folded[0], []).append(e)
    return {key: _by_length(group) for key, group in grouped.items()}


_FAMILY_EXACT = frozenset(_FAMILY_NAMES)
_FAMILY_FOLDED = frozenset(_fold(n) for n in _FAMILY_NAMES)
_FORM_ENTRIES = _by_length([_entry(f) for f in _FORMS_OF_ADDRESS])
_SINGLE_FORMS = frozenset(f for f in _FORMS_OF_ADDRESS if " " not in f)
_ANCHOR_ENTRIES = _by_length([_entry(w, weak, abbr) for w, weak, abbr in _ADDRESS_ANCHORS])
# One-word anchors except "số": a capitalised run right after one of these is a place, not a person.
_STREET_WORDS = _by_length([a for a in _ANCHOR_ENTRIES.entries if len(a.parts) == 1 and a.parts[0] != "số"])
_NOT_A_NAME_PHRASES = _phrase_index([*_PLACES, *_ALLOWED])
_ALLOWED_PHRASES = _phrase_index(_ALLOWED)


def detect_spans(text: str, blocked: Sequence[tuple[int, int]], options: DetectOptions) -> list[DetectedSpan]:
    """Spans of names/addresses in `text` that do not touch `blocked` ((frm, to) ranges that do not overlap)."""
    words = _split_words(text, blocked)
    spans: list[DetectedSpan] = []
    if options.get("addresses") is True:
        _find_addresses(words, spans)
    if options.get("names") is True:
        _find_names(words, spans)
    return spans


def _split_words(text: str, blocked: Sequence[tuple[int, int]]) -> list[_Word]:
    ranges = sorted(blocked, key=lambda r: r[0])
    words: list[_Word] = []
    r = 0
    prev_end = 0
    for m in _WORD_RE.finditer(text):
        frm, to = m.start(), m.end()
        while r < len(ranges) and ranges[r][1] <= frm:
            r += 1
        raw = m.group(0)
        lower = raw.lower()
        words.append(
            _Word(
                frm=frm,
                to=to,
                lower=lower,
                folded=_fold(lower),
                ascii=_ASCII_WORD_RE.fullmatch(raw) is not None,
                capitalised=_CAPITALISED_RE.fullmatch(raw) is not None,
                number=_NUMBER_RE.fullmatch(raw) is not None,
                gap=text[prev_end:frm],
                taken=r < len(ranges) and ranges[r][0] < to,
            )
        )
        prev_end = to
    return words


def _at(words: Sequence[_Word], i: int) -> _Word | None:
    return words[i] if 0 <= i < len(words) else None


# ─────────────────────────── addresses ───────────────────────────


def _find_addresses(words: list[_Word], spans: list[DetectedSpan]) -> None:
    i = 0
    while i < len(words):
        house = _is_house_number(words, i)
        if words[i].taken or (not house and _anchor_at(words, i) is None):
            i += 1
            continue
        anchors = strong = caps = 0
        has_number = False
        last = i
        after_abbreviation = False
        k = i
        while True:
            w = words[k]
            anchor = _anchor_at(words, k)
            if anchor is not None:
                anchors += 1
                if not anchor.weak:
                    strong += 1
                k += len(anchor.parts)
                after_abbreviation = anchor.abbreviation
            elif w.number:
                has_number = True
                k += 1
                after_abbreviation = False
            elif (w.capitalised or w.lower in _PLACE_ABBREVIATIONS) and _phrase_at(words, k, _ALLOWED_PHRASES) == 0:
                caps += 1
                k += 1
                after_abbreviation = False
            else:
                break
            last = k - 1
            nxt = _at(words, k)
            if nxt is None or nxt.taken:
                break
            if _JOIN_GAP_RE.fullmatch(nxt.gap) is None and not (
                after_abbreviation and _DOT_GAP_RE.fullmatch(nxt.gap) is not None
            ):
                break
        valid = strong >= 2 or (anchors >= 1 and has_number and caps >= 1) or (house and caps >= 2)
        if valid:
            spans.append(DetectedSpan(words[i].frm, words[last].to, "address"))
            for j in range(i, last + 1):
                words[j].taken = True
        # A run that is not an address has no address inside it either; skipping it keeps the pass linear.
        i = last + 1


def _anchor_at(words: Sequence[_Word], i: int) -> _Entry | None:
    """The anchor at word `i`, when followed by a number, a capitalised/place-abbreviation word or another anchor."""
    w = _at(words, i)
    if w is None or not _ANCHOR_ENTRIES.could_start(w):
        return None
    for a in _ANCHOR_ENTRIES.entries:
        if not _matches(words, i, a, _anchor_test):
            continue
        nxt = _at(words, i + len(a.parts))
        if nxt is None or nxt.taken:
            return None
        dotted = a.abbreviation and _DOT_GAP_RE.fullmatch(nxt.gap) is not None
        if not dotted and (a.parts[0] in _DOT_ONLY or _SPACE_GAP_RE.fullmatch(nxt.gap) is None):
            return None
        follows = (
            nxt.number
            or nxt.capitalised
            or nxt.lower in _PLACE_ABBREVIATIONS
            or _longest_match(words, i + len(a.parts), _ANCHOR_ENTRIES, _anchor_test) > 0
        )
        return a if follows else None
    return None


def _is_house_number(words: Sequence[_Word], i: int) -> bool:
    """A house number starts its own chain ("12", "45/7", "12A"), not the tail of a date, time or price."""
    w = words[i]
    if _HOUSE_NUMBER_RE.fullmatch(w.lower) is None:
        return False
    prev = _at(words, i - 1)
    if prev is not None and prev.number and _WHITESPACE_RE.search(w.gap) is None:
        return False
    parts = 1
    long_part = len(w.lower) >= 4
    for k in range(i + 1, len(words)):
        nxt = words[k]
        if not nxt.number:
            break
        if nxt.gap not in ("/", "-"):
            if _CHAIN_BREAKER_RE.fullmatch(nxt.gap) is not None:
                return False
            break
        parts += 1
        if len(nxt.lower) >= 4:
            long_part = True
    return not (parts >= 2 and long_part)


# ─────────────────────────── names ───────────────────────────


def _find_names(words: list[_Word], spans: list[DetectedSpan]) -> None:
    i = 0
    while i < len(words):
        w = words[i]
        if w.taken:
            i += 1
            continue
        phrase = _phrase_at(words, i, _NOT_A_NAME_PHRASES)
        if phrase > 0:
            i += phrase
            continue
        if w.capitalised and _after_street_word(words, i):
            # "đường Nguyễn Huệ", "phố Bà Triệu", "quận Hai Bà Trưng": the whole capitalised run is a place.
            i = _after_capitalised_run(words, i)
            continue
        form = _longest_match(words, i, _FORM_ENTRIES, _exact_or_ascii)
        if form > 0:
            k = i + form
            first = _at(words, k)
            if (
                first is None
                or first.taken
                or not first.capitalised
                or _SPACE_GAP_RE.fullmatch(first.gap) is None
                or first.lower in _SINGLE_FORMS
                or _phrase_at(words, k, _NOT_A_NAME_PHRASES) > 0
            ):
                i = k
            elif _is_heading(words, k):
                i = _after_capitalised_run(words, k)
            else:
                end = _extend_name(words, k, 4 if _is_family_name(first) else 3)
                _claim(words, spans, k, end)
                i = end + 1
            continue
        if w.capitalised and _is_family_name(w):
            if _is_heading(words, i):
                i = _after_capitalised_run(words, i)
                continue
            end = _extend_name(words, i, 4)
            if end > i:
                _claim(words, spans, i, end)
                i = end + 1
                continue
        i += 1


def _extend_name(words: Sequence[_Word], k: int, max_len: int) -> int:
    """Last index of the name starting at `k`: capitalised words joined by spaces, at most `max_len`, not a place."""
    end = k
    while True:
        nxt = _at(words, end + 1)
        if (
            nxt is None
            or end + 1 - k >= max_len
            or nxt.taken
            or not nxt.capitalised
            or _SPACE_GAP_RE.fullmatch(nxt.gap) is None
            or _phrase_at(words, end + 1, _NOT_A_NAME_PHRASES) > 0
        ):
            return end
        end += 1


def _is_heading(words: Sequence[_Word], k: int) -> bool:
    """Vietnamese names have at most 4–5 syllables; 5+ capitalised words in a row is a heading."""
    n = 1
    while n < 5 and _continues_capitalised_run(_at(words, k + n)):
        n += 1
    return n >= 5


def _after_capitalised_run(words: Sequence[_Word], k: int) -> int:
    """Index after the capitalised, space-joined run starting at `k`."""
    i = k + 1
    while _continues_capitalised_run(_at(words, i)):
        i += 1
    return i


def _continues_capitalised_run(w: _Word | None) -> bool:
    return w is not None and w.capitalised and not w.taken and _SPACE_GAP_RE.fullmatch(w.gap) is not None


def _claim(words: list[_Word], spans: list[DetectedSpan], frm: int, to: int) -> None:
    spans.append(DetectedSpan(words[frm].frm, words[to].to, "name"))
    for j in range(frm, to + 1):
        words[j].taken = True


def _is_family_name(w: _Word) -> bool:
    return w.lower in _FAMILY_EXACT or (w.ascii and w.folded in _FAMILY_FOLDED)


def _after_street_word(words: Sequence[_Word], i: int) -> bool:
    w = words[i]
    if i == 0 or (_SPACE_GAP_RE.fullmatch(w.gap) is None and _DOT_GAP_RE.fullmatch(w.gap) is None):
        return False
    return _longest_match(words, i - 1, _STREET_WORDS, _anchor_test) > 0


# ─────────────────────────── word matching ───────────────────────────

_WordTest = Callable[[_Word, str, str], bool]


def _exact_or_ascii(w: _Word, part: str, folded: str) -> bool:
    """Exact lowercase word, or the same word typed without diacritics."""
    return w.lower == part or (w.ascii and w.folded == folded)


def _anchor_test(w: _Word, part: str, folded: str) -> bool:
    """Like `_exact_or_ascii`, but short unaccented anchors ("to", "so", "lo", "xa") are English words too."""
    return w.lower == part or (w.ascii and len(folded) >= 4 and w.folded == folded)


def _phrase_test(w: _Word, _part: str, folded: str) -> bool:
    # Capitalised only: "anh Quốc Bảo" is a person, "Anh Quốc" a country.
    return w.capitalised and w.folded == folded


def _matches(words: Sequence[_Word], i: int, e: _Entry, test: _WordTest) -> bool:
    """`e` matches words i…i+n-1 (free, joined by spaces)."""
    for p, part in enumerate(e.parts):
        w = _at(words, i + p)
        if w is None or w.taken or (p > 0 and _SPACE_GAP_RE.fullmatch(w.gap) is None):
            return False
        if not test(w, part, e.folded[p]):
            return False
    return True


def _longest_match(words: Sequence[_Word], i: int, entries: _Entries, test: _WordTest) -> int:
    """Number of words of the longest entry matching at `i`, 0 if none."""
    w = _at(words, i)
    if w is None or not entries.could_start(w):
        return 0
    for e in entries.entries:
        if _matches(words, i, e, test):
            return len(e.parts)
    return 0


def _phrase_at(words: Sequence[_Word], i: int, index: Mapping[str, _Entries]) -> int:
    """Capitalised phrase at `i`, compared folded (diacritics and tone placement ignored), longest first; 0 if none."""
    first = _at(words, i)
    group = None if first is None else index.get(first.folded)
    return 0 if group is None else _longest_match(words, i, group, _phrase_test)
