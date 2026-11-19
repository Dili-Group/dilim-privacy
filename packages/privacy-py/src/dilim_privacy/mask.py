# Port of packages/privacy-js/src/mask.ts — `mask_for_ai()`, reversible masking for text that is about to leave
# the company to an AI provider.
#
# One pass over the EXTRACTION view of the text (invisibles stripped, NFKC per cluster, with an offset map back
# to the original — the same view `redact_pii` uses):
#   1. Fixed-shape PII (phone, email, ID, tax ID, card, bank account) via the `redact_pii` pattern loop. It runs
#      FIRST so a known value can never split a phone number or an email and leave the rest raw.
#   2. KNOWN values the caller already holds (customer name, address, …) on a further-folded copy: lowercase,
#      diacritics removed, đ→d. Names and addresses have no fixed shape, but the app sending the prompt knows
#      exactly which ones are in it; folding makes "Hoà"/"Hòa"/"Hoa", "NGUYỄN-VĂN-AN" and unaccented spellings
#      all match. Over-matching here only hides more, which is the safe direction.
#   3. Opt-in (`detect`): heuristic names and addresses in free text (detect.py), only where passes 1–2 left
#      nothing. Off by default, so existing callers get byte-identical output.
#   4. All spans are rendered at once onto the ORIGINAL text, so a later match can never land inside an
#      inserted token, and everything outside the spans stays byte-identical.
#
# Each distinct value gets a numbered token ("[TÊN_1]", "[SĐT_2]"); the same value always gets the same token,
# so the model can still tell two people apart. Token-shaped text already in the input (masked history fed back
# in) is left alone and numbering continues after it, so tokens never collide. `unmask` puts the originals back
# into the model's answer. The token map holds raw PII: keep it in memory for the request, never log or store it.
#
# FAIL-CLOSED like `redact_pii`: non-string input raises; let it abort the AI call.
from __future__ import annotations

import unicodedata
from collections.abc import Iterable, Mapping
from dataclasses import dataclass
from functools import lru_cache
from typing import Literal, get_args

import regex

from .detect import DetectOptions, detect_spans
from .phone import normalize_phone
from .pii_types import PiiKind
from .redact import redact_core
from .text_invisibles import extraction_view

KnownKind = Literal["name", "address", "other"]
_KNOWN_KINDS: tuple[str, ...] = get_args(KnownKind)


@dataclass(frozen=True, slots=True)
class KnownValue:
    kind: KnownKind
    # Nullable so DB rows can be passed straight in; values shorter than 2 letters/digits are ignored.
    value: str | None


@dataclass(frozen=True, slots=True)
class MaskResult:
    # Masked text — the only thing that may be sent to the provider.
    text: str
    # token ⇒ original value. Raw PII: request-scoped memory only.
    tokens: dict[str, str]
    # Number of replaced occurrences.
    redactions: int
    # Kinds that occurred (PiiKind or KnownKind), sorted.
    kinds: list[str]


_LABELS: Mapping[str, str] = {
    "phone": "SĐT",
    "email": "EMAIL",
    "national-id": "CCCD",
    "tax-id": "MST",
    "bank-card": "THẺ",
    "bank-account": "STK",
    "name": "TÊN",
    "address": "ĐỊA_CHỈ",
    "other": "ẨN",
}

_TOKEN_RE = regex.compile(r"\[([\p{Lu}_]+)_([0-9]+)\]")
# Anything that is not a letter/digit — or nothing at all — may sit between the words of a known value:
# "Nguyễn-Văn-An", "12 Lê Lợi, Đà Nẵng" vs "12 Lê Lợi Đà Nẵng", and "Nguyễn<ZWSP>Văn" whose only separator was
# an invisible character the extraction view dropped. Over-matching only hides more.
_SEPARATORS = r"[^\p{L}\p{N}]*"
_PART_SPLIT = regex.compile(r"[^\p{L}\p{N}]+")
_MARKS = regex.compile(r"\p{M}")
_NON_DIGIT = regex.compile(r"[^0-9]")
# JS `String.prototype.trim` set (WhiteSpace + LineTerminator); Python's `str.strip()` set differs.
JS_TRIM = (
    "\t\n\x0b\x0c\r \xa0            "
    "    　﻿"
)


@dataclass(frozen=True, slots=True)
class _Span:
    """A span on the extraction view, [frm, to)."""

    frm: int
    to: int
    kind: str
    # Identity of the value: same key ⇒ same token.
    key: str
    # What `unmask` restores.
    original: str


@dataclass(frozen=True, slots=True)
class _Known:
    kind: str
    value: str
    parts: list[str]


def _utf16_len(s: str) -> int:
    return len(s) + sum(1 for ch in s if ord(ch) > 0xFFFF)


def _read_known(known: Iterable[KnownValue | Mapping[str, object]] | None) -> list[tuple[str, str]]:
    if known is None:
        return []
    if isinstance(known, (str, bytes)):
        raise TypeError("mask_for_ai() expects `known` to be a sequence of KnownValue or mappings.")
    out: list[tuple[str, str]] = []
    for k in known:
        kind: object
        value: object
        if isinstance(k, KnownValue):
            kind, value = k.kind, k.value
        elif isinstance(k, Mapping):
            kind, value = k.get("kind"), k.get("value")
        else:
            raise TypeError(f"mask_for_ai() known value must be KnownValue or a mapping, got '{type(k).__name__}'.")
        if not isinstance(kind, str) or kind not in _KNOWN_KINDS:
            raise TypeError(f"mask_for_ai() known kind must be one of {_KNOWN_KINDS}, got {kind!r}.")
        if value is None:
            value = ""
        if not isinstance(value, str):
            raise TypeError(f"mask_for_ai() known value must be a string or None, got '{type(value).__name__}'.")
        out.append((kind, value))
    return out


def _read_detect(detect: Mapping[str, object] | None) -> DetectOptions:
    """Runtime check: a typo like `detect={"name": True}` must fail loudly, not mask nothing."""
    if detect is None:
        return {}
    if not isinstance(detect, Mapping):
        raise TypeError(f"mask_for_ai() detect must be a mapping, got '{type(detect).__name__}'.")
    out: DetectOptions = {}
    for key, value in detect.items():
        if key not in ("names", "addresses") or (value is not None and not isinstance(value, bool)):
            raise TypeError(f"mask_for_ai() detect accepts names / addresses booleans, got {key!r}.")
        if value is not None:
            if key == "names":
                out["names"] = value
            else:
                out["addresses"] = value
    return out


def mask_for_ai(
    text: object,
    known: Iterable[KnownValue | Mapping[str, object]] | None = None,
    detect: DetectOptions | Mapping[str, object] | None = None,
) -> MaskResult:
    if not isinstance(text, str):
        raise TypeError(f"mask_for_ai() expects a string, got '{type(text).__name__}'.")
    known_values = _read_known(known)
    detect_options = _read_detect(detect)

    view = extraction_view(text)
    spans: list[_Span] = []
    blocked: list[tuple[int, int]] = []

    # Tokens already present (masked history): never matched into, numbering continues after them.
    # Numbers longer than 6 digits are blocked but don't move the counter: no real prompt holds a million
    # tokens, and following "[SĐT_99999999999999999999999]" would produce a token unmask can't round-trip.
    counters: dict[str, int] = {}
    for m in _TOKEN_RE.finditer(view.text):
        label = m.group(1)
        if len(m.group(2)) <= 6:
            counters[label] = max(counters.get(label, 0), int(m.group(2)))
        blocked.append((m.start(), m.end()))

    # Pass 1 — fixed-shape PII. Same input ⇒ same extraction view as `view`, so offsets line up.
    fixed = redact_core(text)
    for s in fixed.spans:
        if _overlaps(blocked, s.frm, s.to):
            continue
        value = fixed.view[s.frm:s.to]
        spans.append(_Span(s.frm, s.to, s.kind, _canonical_key(s.kind, value), value))
        blocked.append((s.frm, s.to))

    # Pass 2 — known values on the folded view, longest first so "Nguyễn Văn An" wins over "An".
    folded_text, folded_map = _fold_with_map(view.text)
    seen: set[str] = set()
    candidates: list[_Known] = []
    for kind, raw in known_values:
        value = raw.strip(JS_TRIM)
        parts = _fold_parts(value)
        key = " ".join(parts)
        if len(key.replace(" ", "")) < 2 or key in seen:
            continue
        seen.add(key)
        candidates.append(_Known(kind, value, parts))
    # Stable sort by the JS `.length` (UTF-16 units) of the key, longest first.
    candidates.sort(key=lambda c: -_utf16_len(" ".join(c.parts)))
    for c in candidates:
        body = _SEPARATORS.join(regex.escape(p) for p in c.parts)
        pattern = regex.compile(rf"(?<![\p{{L}}\p{{N}}]){body}(?![\p{{L}}\p{{N}}])")
        for m in pattern.finditer(folded_text):
            frm = folded_map[m.start()]
            to = folded_map[m.end() - 1] + 1
            if _overlaps(blocked, frm, to):
                continue
            spans.append(_Span(frm, to, c.kind, " ".join(c.parts), c.value))
            blocked.append((frm, to))

    # Pass 3 — detected names/addresses, never over anything already masked. Keyed like known values, so a
    # detected "Nguyen Van An" and a known "Nguyễn Văn An" share one token.
    if detect_options.get("names") is True or detect_options.get("addresses") is True:
        for d in detect_spans(view.text, blocked, detect_options):
            original = view.text[d.frm:d.to]
            spans.append(_Span(d.frm, d.to, d.kind, " ".join(_fold_parts(original)), original))

    # Render left to right onto the ORIGINAL text; tokens are numbered in order of appearance.
    spans.sort(key=lambda s: s.frm)
    tokens: dict[str, str] = {}
    by_key: dict[str, str] = {}
    kinds: set[str] = set()
    out: list[str] = []
    cursor = 0
    for sp in spans:
        label = _LABELS[sp.kind]
        map_key = f"{label}\0{sp.key}"
        token = by_key.get(map_key)
        if token is None:
            n = counters.get(label, 0) + 1
            counters[label] = n
            token = f"[{label}_{n}]"
            by_key[map_key] = token
            tokens[token] = sp.original
        kinds.add(sp.kind)
        start, end = view.to_original(sp.frm, sp.to)
        frm = max(start, cursor)
        out.append(text[cursor:frm])
        out.append(token)
        cursor = max(end, frm)
    out.append(text[cursor:])

    return MaskResult("".join(out), tokens, len(spans), sorted(kinds))


def unmask(text: str, tokens: Mapping[str, str]) -> str:
    """Puts original values back into text produced from masked input (e.g. the model's answer)."""
    return _TOKEN_RE.sub(lambda m: tokens[m.group(0)] if m.group(0) in tokens else m.group(0), text)


def _overlaps(ranges: list[tuple[int, int]], frm: int, to: int) -> bool:
    return any(frm < r_to and r_from < to for r_from, r_to in ranges)


def _fold_parts(value: str) -> list[str]:
    """Folded words of a value: the identity of a known or detected name/address."""
    return [p for p in _PART_SPLIT.split(_fold(value)) if p != ""]


@lru_cache(maxsize=4096)
def _fold(s: str) -> str:
    """Lowercase, no diacritics, đ→d: "Hoà" / "Hòa" / "HOA" all fold to "hoa"."""
    t = _MARKS.sub("", unicodedata.normalize("NFD", s))
    return t.replace("đ", "d").replace("Đ", "d").lower()


def _fold_with_map(s: str) -> tuple[str, list[int]]:
    """`_fold` per character, with `map[i]` = index in the input of the character folded index i came from."""
    parts: list[str] = []
    mapping: list[int] = []
    for i, ch in enumerate(s):
        f = _fold(ch)
        parts.append(f)
        mapping.extend([i] * len(f))
    return "".join(parts), mapping


def _canonical_key(kind: PiiKind, value: str) -> str:
    """Same person written two ways ("0912 345 678" / "+84912345678") ⇒ same token."""
    if kind == "phone":
        return normalize_phone(value) or value
    if kind == "email":
        return value.lower()
    return _NON_DIGIT.sub("", value) or value
