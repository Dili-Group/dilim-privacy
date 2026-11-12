# Port of packages/privacy-js/tests/pii-redaction-linear.test.ts — the PII patterns must run in LINEAR time.
# `redact_pii` gets attachment text (up to 100 000 chars), not just ≤ 1 000-char chat messages. The old email
# pattern `[…]+@…` was quadratic: 100 000 "x" took ~20 s and hung every channel. This suite:
#   1. 100 KB adversarial input per pattern ⇒ each run under a generous bound (a quadratic pattern takes 10s+);
#   2. the ONLY accepted difference from the old email pattern (run > 64 chars before `@`) is pinned as a test.
from __future__ import annotations

import time

import pytest

from dilim_privacy import redact_pii

N = 100_000
ADVERSARIAL: list[tuple[str, str]] = [
    ("letters without @", "x" * N),
    ("mixed local-part chars", "ab.cd-ef_gh%ij+kl" * (N // 17)),
    ("a. repeated", "a." * (N // 2)),
    ("a@ repeated", "a@" * (N // 2)),
    ("64 chars + @ + long domain without TLD", f"{'a' * 64}@{'a.' * (N // 2 - 40)}1"),
    ("63 chars + @ repeated", f"{'a' * 63}@" * (N // 64)),
    ("cccd + 100 000 spaces", f"cccd{' ' * N}"),
    ("chứng minh + 100 000 spaces", f"chứng minh{' ' * N}"),
    ("cccd repeated", "cccd " * (N // 5)),
    ("contiguous digits", "0" * N),
    ("0 space", "0 " * (N // 2)),
    ("+84 repeated", "+84 " * (N // 4)),
    ("4-digit groups with dots", "1234." * (N // 5)),
    ("stk + 100 000 spaces", f"stk{' ' * N}"),
    ("số tài khoản repeated", "số tài khoản " * (N // 13)),
    ("tk 1 repeated", "tk 1 " * (N // 5)),
    ("mã vạch + spaces repeated", "mã vạch   " * (N // 10)),
    ("0 groups of 3 repeated", "012 345 " * (N // 8)),
    ("(+84) repeated", "(+84) " * (N // 6)),
    ("(028 repeated", "(028" * (N // 4)),
    ("en dash between digits", "0–" * (N // 2)),
    ("full-width digit + ZWSP", "０​" * (N // 2)),
    ("0 - repeated", "0 - " * (N // 4)),
    ("0 + 3 spaces repeated", "0   " * (N // 4)),
    ("0 / repeated", "0/" * (N // 2)),
    ("+84 (0) repeated", "+84 (0) " * (N // 8)),
    ("000 thousands with spaces", "000 " * (N // 4)),
    ("000. thousands with dots", "000." * (N // 4)),
    ("date 05/06/ repeated", "05/06/" * (N // 6)),
    ("stk ACB : - repeated", "stk ACB : - " * (N // 12)),
    ("stk + bank code run", f"stk{' vcb' * (N // 4)}"),
    ("tài khoản là số repeated", "tài khoản là số " * (N // 16)),
    ("đơn tiktok + digit run", f"{'đơn tiktok ' * (N // 22)}{'1' * (N // 2)}"),
    ("mã đơn repeated + 13 digits", "mã đơn 1234567890123 " * (N // 21)),
    ("Arabic-Indic digit + space", "٠ " * (N // 2)),
    ("U+2800 between digits", "0⠀" * (N // 2)),
    ("① before digit", "①0" * (N // 2)),
    ("combining mark on digit", "0̣" * (N // 2)),
]

# JS bound is 500 ms (V8). CPython + `regex` is slower per step, so the bound is generous; the property under
# test is "not quadratic", and the quadratic email pattern took ~20 s on the first input.
BOUND_S = 3.0


@pytest.mark.parametrize(("label", "text"), ADVERSARIAL, ids=[a[0] for a in ADVERSARIAL])
def test_adversarial_input_is_linear(label: str, text: str) -> None:
    best = float("inf")
    for _ in range(3):
        t0 = time.perf_counter()
        redact_pii(text)
        best = min(best, time.perf_counter() - t0)
    assert best < BOUND_S, f"{label}: {best:.2f}s"


def test_sales_question_unchanged() -> None:
    assert (
        redact_pii("Khách an.nguyen@dilim.vn, sđt 0901234567, CCCD 012345678901").text
        == "Khách [đã ẩn: email], sđt [đã ẩn: số điện thoại], CCCD [đã ẩn: số căn cước]"
    )


def test_only_accepted_difference_long_local_part() -> None:
    # A run > 64 chars before @ (not a valid RFC 5321 email) ⇒ only the last 64 chars are masked.
    text = f"{'p' * 6}{'k' * 64}@gmail.com"
    assert redact_pii(text).text == f"{'p' * 6}[đã ẩn: email]"
