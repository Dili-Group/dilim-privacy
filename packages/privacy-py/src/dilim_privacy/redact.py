# Port of packages/privacy-js/src/redact.ts — `redact_pii()`, fixed-shape PII redaction (originally
# dilim-agent-os platform/src/modules/governance/application/redact-pii.use-case.ts @ 12628f6). The core takes
# a `render` callback so `mask_for_ai` can emit numbered, reversible tokens through the same matching loop
# instead of a second copy of it.
#
# FAIL-CLOSED: no branch returns the original text. Non-string input raises; a regex failure raises. Callers
# must let that abort the AI call — "send the raw text if masking failed" is exactly the leak this prevents.
#
# Patterns match on the EXTRACTION view (invisibles stripped + NFKC, with an offset map) and the replacement
# lands on the matching range of the ORIGINAL text, so "0912<ZWSP>345678" or full-width digits are caught
# while the rest of the sentence stays byte-identical.
from __future__ import annotations

import re
from collections.abc import Callable
from dataclasses import dataclass

import regex

from .pii_patterns import PII_PATTERNS, PiiMatchContext, PiiPattern
from .pii_types import CapturedPiiValue, PiiCapturingResult, PiiKind, PiiRedactionResult
from .text_invisibles import extraction_view

# Replaces a span in the output. Gets the kind, the captured value (extraction form) and the default placeholder.
SpanRenderer = Callable[[PiiKind, str, str], str]

# Fill character for already-redacted ranges on the working copy (same length ⇒ offsets don't move). Private
# Use code point that no PII pattern eats ⇒ a later pattern never re-matches a redacted range.
_FILL = ""
_GROUP_REF = regex.compile(r"\$([0-9])")
# Patterns are `regex` patterns except the email one (stdlib `re`, see pii_patterns.py).
_AnyMatch = regex.Match[str] | re.Match[str]


@dataclass(frozen=True, slots=True)
class Span:
    """One redaction on the extraction view: [frm, to) is the PII part (excludes a keyword kept via `$1`)."""

    kind: PiiKind
    frm: int
    to: int
    # "[đã ẩn: …]" — the bracketed part of the rule's placeholder.
    hidden: str


@dataclass(frozen=True, slots=True)
class RedactCoreResult:
    result: PiiRedactionResult
    spans: list[Span]
    view: str


def redact_pii(text: object) -> PiiRedactionResult:
    return redact_core(text).result


def redact_pii_capturing(text: object) -> PiiCapturingResult:
    """`redact_pii` + the original value of each redaction, left to right in the redacted text. `text`,
    `redactions` and `kinds` are identical to `redact_pii` (same loop)."""
    core = redact_core(text)
    r = core.result
    return PiiCapturingResult(
        r.text, r.redactions, r.kinds, [CapturedPiiValue(s.kind, core.view[s.frm:s.to]) for s in core.spans]
    )


def _default_render(_kind: PiiKind, _value: str, hidden: str) -> str:
    return hidden


def redact_core(text: object, render: SpanRenderer = _default_render) -> RedactCoreResult:
    # No coercion: `str(None)` is a clean "None" that would sail through and hide the bug.
    if not isinstance(text, str):
        raise TypeError(f"redact_pii() expects a string, got '{type(text).__name__}'.")
    if text == "":
        return RedactCoreResult(PiiRedactionResult("", 0, []), [], "")

    view = extraction_view(text)
    # #6: "BİDV", "vİb" (İ U+0130 / ı U+0131) read as bank codes, same as JS. Folded on the working copy only —
    # one code point each, so offsets are unchanged and the output keeps the characters as typed.
    work = view.text.replace("\u0130", "I").replace("\u0131", "i")
    spans: list[Span] = []
    kinds: set[PiiKind] = set()

    # Patterns run SEQUENTIALLY (order in `PII_PATTERNS` is part of the design). Redacted ranges are FILLed at
    # equal length instead of inserting the placeholder, so offsets stay extraction offsets.
    for rule in PII_PATTERNS:
        work = rule.pattern.sub(_replacer(rule, spans, kinds), work)

    spans.sort(key=lambda s: s.frm)
    # Rebuild from the ORIGINAL text: each span replaces exactly its original range.
    out: list[str] = []
    cursor = 0
    for s in spans:
        start, end = view.to_original(s.frm, s.to)
        frm = max(start, cursor)
        out.append(text[cursor:frm])
        out.append(render(s.kind, view.text[s.frm:s.to], s.hidden))
        cursor = max(end, frm)
    out.append(text[cursor:])

    return RedactCoreResult(PiiRedactionResult("".join(out), len(spans), sorted(kinds)), spans, view.text)


def _replacer(rule: PiiPattern, spans: list[Span], kinds: set[PiiKind]) -> Callable[[_AnyMatch], str]:
    ph = rule.placeholder
    open_ = ph.find("[")
    close = ph.rfind("]")

    def replace(m: _AnyMatch) -> str:
        match = m.group(0)
        at = m.start()
        groups: tuple[str | None, ...] = m.groups()
        # `m.string` is the string this pass scans (like the JS callback's `input` argument).
        if rule.exempt is not None and rule.exempt(match, groups, PiiMatchContext(m.string, at)):
            return match

        # `placeholder` may contain `$1` (keyword kept in front) — group 1 is the KEYWORD, not PII.
        def expand(tpl: str) -> str:
            def ref(g: regex.Match[str]) -> str:
                n = int(g.group(1))
                return (groups[n - 1] or "") if 1 <= n <= len(groups) else ""

            return _GROUP_REF.sub(ref, tpl)

        prefix = expand(ph[:open_]) if open_ > 0 else ""
        suffix = expand(ph[close + 1:]) if 0 <= close < len(ph) - 1 else ""
        frm = at + len(prefix)
        to = at + len(match) - len(suffix)
        spans.append(Span(rule.kind, frm, to, ph[open_:close + 1]))
        kinds.add(rule.kind)
        return prefix + _FILL * max(0, to - frm) + suffix

    return replace
