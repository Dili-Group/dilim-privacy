# Port of packages/privacy-js/src/types.ts — shared vocabulary of the PII redactor.
# (Originally from dilim-agent-os platform/src/shared/contracts/ports/pii-redactor.port.ts @ 12628f6.)
from __future__ import annotations

from collections.abc import Mapping
from dataclasses import dataclass
from types import MappingProxyType
from typing import Literal

# Kinds of fixed-shape PII the pattern set detects. Logged as counts only, never with the value.
PiiKind = Literal["phone", "email", "national-id", "tax-id", "bank-card", "bank-account"]
PII_KINDS: tuple[PiiKind, ...] = ("phone", "email", "national-id", "tax-id", "bank-card", "bank-account")


@dataclass(frozen=True, slots=True)
class PiiRedactionResult:
    # Redacted text. The ONLY thing that may be used downstream — never reuse the original.
    text: str
    # Number of redacted pieces. 0 = clean.
    redactions: int
    # Kinds that occurred, sorted deterministically.
    kinds: list[PiiKind]


@dataclass(frozen=True, slots=True)
class CapturedPiiValue:
    kind: PiiKind
    # Exact redacted substring, in extraction form (invisibles stripped, NFKC digits). Never log it.
    value: str


@dataclass(frozen=True, slots=True)
class PiiCapturingResult(PiiRedactionResult):
    # Original value of each redaction, left to right in the redacted text.
    captured: list[CapturedPiiValue]


# Non-reversible placeholder each kind renders as in `redact_pii`.
PII_PLACEHOLDERS: Mapping[PiiKind, str] = MappingProxyType(
    {
        "phone": "[đã ẩn: số điện thoại]",
        "email": "[đã ẩn: email]",
        "national-id": "[đã ẩn: số căn cước]",
        "tax-id": "[đã ẩn: mã số thuế]",
        "bank-card": "[đã ẩn: số thẻ]",
        "bank-account": "[đã ẩn: số tài khoản]",
    }
)
