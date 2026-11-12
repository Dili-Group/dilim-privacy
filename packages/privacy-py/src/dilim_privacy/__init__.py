# Port of packages/privacy-js/src/index.ts — public API of `dilim-privacy`, the Python mirror of
# `@dili-group/privacy`. The JS package is the reference; spec/test-vectors.json keeps the two in sync.
from .data_classes import DATA_CLASSES, DataClass, data_class_rank, is_data_class
from .mask import KnownKind, KnownValue, MaskResult, mask_for_ai, unmask
from .phone import normalize_phone
from .pii_types import (
    PII_KINDS,
    PII_PLACEHOLDERS,
    CapturedPiiValue,
    PiiCapturingResult,
    PiiKind,
    PiiRedactionResult,
)
from .redact import redact_pii, redact_pii_capturing

__all__ = [
    "DATA_CLASSES",
    "PII_KINDS",
    "PII_PLACEHOLDERS",
    "CapturedPiiValue",
    "DataClass",
    "KnownKind",
    "KnownValue",
    "MaskResult",
    "PiiCapturingResult",
    "PiiKind",
    "PiiRedactionResult",
    "data_class_rank",
    "is_data_class",
    "mask_for_ai",
    "normalize_phone",
    "redact_pii",
    "redact_pii_capturing",
    "unmask",
]
