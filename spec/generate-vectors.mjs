// Generates spec/test-vectors.json from the JS implementation (the reference). Every other port
// (packages/privacy-py) must reproduce these outputs byte for byte. CI regenerates the file and fails
// if it is stale, so a JS behaviour change always shows up as a vector diff.
//
//   pnpm build && node spec/generate-vectors.mjs
import { readFileSync, readdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { maskForAI, normalizePhone, redactPIICapturing } from "../packages/privacy-js/dist/index.js";

const here = dirname(fileURLToPath(import.meta.url));
const testsDir = join(here, "../packages/privacy-js/tests");

/** Every double-quoted string literal in the JS tests: a broad, real-world corpus of inputs. */
function corpusFromTests() {
  const out = new Set();
  for (const file of readdirSync(testsDir).filter((f) => f.endsWith(".ts")).sort()) {
    const src = readFileSync(join(testsDir, file), "utf8");
    for (const m of src.matchAll(/"((?:[^"\\\n]|\\.)*)"/g)) {
      try {
        const s = JSON.parse(`"${m[1]}"`);
        if (s.length >= 3) out.add(s);
      } catch {
        // Not a JSON-compatible literal (e.g. a regex escape) — skip it.
      }
    }
  }
  return [...out];
}

/** mulberry32 — deterministic PRNG so the file is stable across runs. */
function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const PIECES = [
  "0912345678", "0987 654 321", "+84 912.345.678", "84912345678", "0084 912 345 678", "(028) 3823 4567",
  "a@b.vn", "lan.nguyen+x@dilim.com.vn", "9704 1234 5678 9012", "001234567890", "001 099 012 345",
  "CCCD 001234567890", "cmnd số 123456789", "căn cước: 123456789", "STK VCB 19036541234018",
  "tài khoản 1121 1122", "tk 12.09.2025", "đơn 576543210987654321", "0312345678-001", "1800.6523",
  "19001234", "450.000đ", "2.000.000.000 đ", "05/06/2026", "14:05", "CoQ10", "Nguyễn Thị Hoà", "Nguyen Thi Hoa",
  "NGUYỄN​THỊ HOÀ", "Hòa", "12 Lê Lợi, Đà Nẵng", "Lan", "[TÊN_1]", "[SĐT_2]", "０９１２３４５６７８", "ạ", ",",
  " ", "\n", "sđt", "email:", "(", ")", "3 hộp", "Đà Nẵng", "đau dạ dày",
];

function randomTexts(seed, count) {
  const next = rng(seed);
  const out = [];
  for (let i = 0; i < count; i++) {
    const n = 1 + Math.floor(next() * 8);
    let t = "";
    for (let j = 0; j < n; j++) t += PIECES[Math.floor(next() * PIECES.length)] + (next() < 0.7 ? " " : "");
    out.push(t);
  }
  return out;
}

const KNOWN_SETS = [
  [],
  [{ kind: "name", value: "Nguyễn Thị Hoà" }, { kind: "address", value: "12 Lê Lợi, Đà Nẵng" }],
  [{ kind: "name", value: "Lan" }, { kind: "name", value: "Hòa" }, { kind: "other", value: "0912" }],
  [{ kind: "name", value: "Tên" }, { kind: "other", value: "CHỈ" }, { kind: "other", value: "x.*y" }],
  [{ kind: "name", value: null }, { kind: "other", value: "a" }, { kind: "address", value: "Đà Nẵng" }],
];

const redactInputs = [...corpusFromTests(), ...randomTexts(20260924, 600)];
const maskInputs = [...corpusFromTests(), ...randomTexts(20261112, 600)];
const phoneInputs = [
  ...new Set([
    ...corpusFromTests(),
    ...PIECES,
    "", "912345678", "123456789", "091234567", "091234567890", "+84 (0) 912 345 678", "٠٩١٢٣٤٥٦٧٨",
    "0912​345678", "028 3822 1234", "84 28 3822 1234",
  ]),
];

const vectors = {
  generatedFrom: "packages/privacy-js",
  redact: redactInputs.map((input) => {
    const r = redactPIICapturing(input);
    return { input, text: r.text, redactions: r.redactions, kinds: r.kinds, captured: r.captured };
  }),
  mask: maskInputs.map((input, i) => {
    const known = KNOWN_SETS[i % KNOWN_SETS.length];
    const r = maskForAI(input, { known });
    return { input, known, text: r.text, tokens: r.tokens, redactions: r.redactions, kinds: r.kinds };
  }),
  phone: phoneInputs.map((input) => ({ input, output: normalizePhone(input) })),
};

writeFileSync(join(here, "test-vectors.json"), `${JSON.stringify(vectors, null, 1)}\n`);
console.log(
  `wrote ${vectors.redact.length} redact, ${vectors.mask.length} mask, ${vectors.phone.length} phone vectors`,
);
