# Port of packages/privacy-js/tests/privacy-detect.test.ts and privacy-detect-linear.test.ts. The corpus metrics run
# in JS only; spec/test-vectors.json (test_vectors.py) proves this port gives the same output on that corpus.
from __future__ import annotations

import time

import pytest

from dilim_privacy import mask_for_ai, unmask
from dilim_privacy.detect import DetectOptions

BOTH: DetectOptions = {"names": True, "addresses": True}


def test_masks_names_and_addresses_with_the_usual_tokens() -> None:
    prompt = "Khách Nguyễn Thị Hoà, sđt 0987654321, ở 12 Lê Lợi, Đà Nẵng. Chị Nguyễn Thị Hoà bị đau dạ dày, hỏi CoQ10."
    r = mask_for_ai(prompt, detect=BOTH)
    assert r.text == "Khách [TÊN_1], sđt [SĐT_1], ở [ĐỊA_CHỈ_1]. Chị [TÊN_1] bị đau dạ dày, hỏi CoQ10."
    assert r.kinds == ["address", "name", "phone"]
    assert unmask("Giao tới [ĐỊA_CHỈ_1].", r.tokens) == "Giao tới 12 Lê Lợi, Đà Nẵng."


def test_off_unless_asked() -> None:
    t = "Dạ chị Lan ơi, giao về số 12 ngõ 34 phố Huế nhé"
    assert mask_for_ai(t).text == t
    assert mask_for_ai(t, detect={}).text == t
    assert mask_for_ai(t, detect={"names": False, "addresses": False}).text == t
    assert mask_for_ai(t, detect={"names": True}).text == "Dạ chị [TÊN_1] ơi, giao về số 12 ngõ 34 phố Huế nhé"
    assert mask_for_ai(t, detect={"addresses": True}).text == "Dạ chị Lan ơi, giao về [ĐỊA_CHỈ_1] nhé"


@pytest.mark.parametrize(
    "text",
    [
        "Khách ở Hà Nội hỏi phí ship.",
        "Kho hàng tại tỉnh Long An và thành phố Cần Thơ.",
        "Em lấy số 3 hộp như lần trước nhé.",
        "Đường huyết lúc đói là 7.2, tiểu đường type 2.",
        "Hà Thủ Ô, Đinh Lăng và Hồng Sâm Hàn Quốc.",
    ],
)
def test_leaves_non_pii_alone(text: str) -> None:
    assert mask_for_ai(text, detect=BOTH).text == text


@pytest.mark.parametrize("bad", [True, [], {"name": True}, {"names": "yes"}, {"names": 1}])
def test_rejects_malformed_detect(bad: object) -> None:
    with pytest.raises(TypeError):
        mask_for_ai("x", detect=bad)  # type: ignore[arg-type]


N = 100_000
ADVERSARIAL: list[tuple[str, str]] = [
    ("family name repeated", "Nguyễn " * (N // 7)),
    ("capitalised run (heading)", "Hoa " * (N // 4)),
    ("form of address repeated", "chị " * (N // 4)),
    ("anchor + capitalised, never a number", "đường Lê " * (N // 9)),
    ("weak anchor + capitalised", "số Lê " * (N // 6)),
    ("house number chain", "1/" * (N // 2)),
    ("abbreviation dots", "P.Q." * (N // 4)),
    ("address repeated", "12 Lê Lợi, phường 3, " * (N // 21)),
    ("names and phones interleaved", "chị Lan 0912345678 " * (N // 19)),
]
# Same generous bound as test_linear.py: a quadratic rule takes far longer on 100 KB.
BOUND_S = 3.0


@pytest.mark.parametrize(("label", "text"), ADVERSARIAL, ids=[a[0] for a in ADVERSARIAL])
def test_detection_is_linear(label: str, text: str) -> None:
    best = float("inf")
    for _ in range(3):
        t0 = time.perf_counter()
        mask_for_ai(text, detect=BOTH)
        best = min(best, time.perf_counter() - t0)
    assert best < BOUND_S, f"{label}: {best:.2f}s"
