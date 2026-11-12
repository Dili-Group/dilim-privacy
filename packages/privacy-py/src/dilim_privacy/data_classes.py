# Port of packages/privacy-js/src/data-classes.ts — closed vocabulary of data classes shared by every DiLiM
# app (from dilim-agent-os platform/src/shared/domain-kernel/vocabulary.ts @ 12628f6), so one "D3" means the
# same thing everywhere.
from __future__ import annotations

from typing import Literal, TypeGuard

# D0 public · D1 internal, company-wide · D2 personal data of the asker themself · D3 sensitive personal data
# (salary, CCCD, bank account, health, biometrics) · D4 another person's data / organisational secret.
# The tuple index IS the rank.
DataClass = Literal["D0", "D1", "D2", "D3", "D4"]
DATA_CLASSES: tuple[DataClass, ...] = ("D0", "D1", "D2", "D3", "D4")


def is_data_class(v: object) -> TypeGuard[DataClass]:
    return isinstance(v, str) and v in DATA_CLASSES


def data_class_rank(value: DataClass) -> int:
    """Rank of a class. Unknown values RAISE instead of returning -1: -1 would rank "unknown" below D0, i.e.
    treat it as public — the fail-open direction."""
    if not is_data_class(value):
        raise TypeError(f"Invalid data class: {value!s}")
    return DATA_CLASSES.index(value)
