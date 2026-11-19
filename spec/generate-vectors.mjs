// Generates spec/test-vectors.json from the JS implementation (the reference). Every other port
// (packages/privacy-py) must reproduce these outputs byte for byte. CI regenerates the file and fails
// if it is stale, so a JS behaviour change always shows up as a vector diff.
//
//   pnpm build && node spec/generate-vectors.mjs
import { readFileSync, readdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import {
  ERASURE_ACTIONS,
  maskForAI,
  normalizePhone,
  PRIVACY_APP_HEADER,
  PRIVACY_APP_IDS,
  PRIVACY_ERROR_CODES,
  PRIVACY_SIGNATURE_HEADER,
  PRIVACY_SIGNATURE_TOLERANCE_SEC,
  PRIVACY_TIMESTAMP_HEADER,
  PURPOSES,
  redactPIICapturing,
  signPrivacyRequest,
  verifyPrivacyRequest,
} from "../packages/privacy-js/dist/index.js";

const here = dirname(fileURLToPath(import.meta.url));
const testsDir = join(here, "../packages/privacy-js/tests");

/**
 * The v0.1 test files. Their strings feed the redact/mask/phone sections; strings of later test files feed
 * the `detect` section instead, so adding a test file never renumbers (and rewrites) the older vectors.
 */
const LEGACY_TEST_FILES = [
  "mask.test.ts",
  "phone.test.ts",
  "pii-redaction-capturing.test.ts",
  "pii-redaction-linear.test.ts",
  "pii-redaction.test.ts",
];

/** Every double-quoted string literal in the JS tests: a broad, real-world corpus of inputs. */
function corpusFromTests(legacy) {
  const out = new Set();
  const files = readdirSync(testsDir).filter((f) => f.endsWith(".ts") && LEGACY_TEST_FILES.includes(f) === legacy);
  for (const file of files.sort()) {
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

/** Extra pieces for the detection rules: forms of address, family names, anchors, places, near misses. */
const DETECT_PIECES = [
  ...PIECES,
  "chị", "Chị", "anh", "Anh", "em", "bác sĩ", "khách hàng", "Lan", "Minh Tuấn", "Nguyễn Văn An", "Nguyen Van An",
  "Trần Thị Bích", "Lê", "Hồ", "Mai", "Cao Huyết Áp Và Tiểu Đường", "số", "số 12", "ngõ 34", "phố Huế", "45/7",
  "Lê Lợi", "P.3", "Q.1", "TP.HCM", "TP.", "phường Bến Nghé", "quận 1", "xã Tân Phú", "ấp Bình Hòa", "đường",
  "đường huyết", "tỉnh Long An", "Hà Nội", "Huế", "Thanh Hoá", "Bà Rịa", "Hà Thủ Ô", "Anh Quốc", "12A", "hẻm 52",
  "Quốc lộ 13", ".", ";", "-", "/", ", ",
];

function randomTexts(seed, count, pieces = PIECES) {
  const next = rng(seed);
  const out = [];
  for (let i = 0; i < count; i++) {
    const n = 1 + Math.floor(next() * 8);
    let t = "";
    for (let j = 0; j < n; j++) t += pieces[Math.floor(next() * pieces.length)] + (next() < 0.7 ? " " : "");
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

const DETECT_SETS = [{ names: true, addresses: true }, { names: true }, { addresses: true }];

const detectCorpus = JSON.parse(readFileSync(join(here, "detect-corpus.json"), "utf8")).cases.map((c) => c.text);

const redactInputs = [...corpusFromTests(true), ...randomTexts(20260924, 600)];
const maskInputs = [...corpusFromTests(true), ...randomTexts(20261112, 600)];
const detectInputs = [
  ...new Set([...detectCorpus, ...corpusFromTests(false), ...randomTexts(20261119, 500, DETECT_PIECES)]),
];
const phoneInputs = [
  ...new Set([
    ...corpusFromTests(true),
    ...PIECES,
    "", "912345678", "123456789", "091234567", "091234567890", "+84 (0) 912 345 678", "٠٩١٢٣٤٥٦٧٨",
    "0912​345678", "028 3822 1234", "84 28 3822 1234",
  ]),
];

// Fixed secrets and timestamps (test values, not real secrets) so signatures are stable.
const SIGN_INPUTS = [
  { secret: "vector-secret-1", app: "crm", method: "POST", path: "/privacy/v1/erase",
    body: '{"request_id":"0b7e","subject":{"phone":"0912345678"},"dry_run":false}', timestamp: 1795600000 },
  { secret: "vector-secret-1", app: "linh-ai-os", method: "post", path: "/v1/consents/check?debug=1", timestamp: 0 },
  { secret: "khóa-thử", app: "sso", method: "POST", path: "/v1/consents", body: '{"source":"Nguyễn Thị Hoà ✓"}',
    timestamp: 1795600123 },
  { secret: "vector-secret-2", app: "mini-apps", method: "GET", path: "/", body: "", timestamp: 999999999999 },
];

function verifyCases() {
  const base = SIGN_INPUTS[0];
  const headers = signPrivacyRequest(base);
  const ok = { secret: base.secret, method: "POST", path: base.path, rawBody: base.body, headers, now: base.timestamp };
  return [
    ok,
    { ...ok, now: base.timestamp + 300 },
    { ...ok, now: base.timestamp - 301 },
    { ...ok, now: base.timestamp + 60, toleranceSec: 30 },
    { ...ok, path: `${base.path}?trace=1` },
    { ...ok, method: "post" },
    { ...ok, rawBody: base.body.replace("0b7e", "0b7f") },
    { ...ok, path: "/privacy/v1/export" },
    { ...ok, secret: "vector-secret-2" },
    { ...ok, secret: "" },
    { ...ok, headers: Object.fromEntries(Object.entries(headers).map(([k, v]) => [k.toLowerCase(), v])) },
    { ...ok, headers: { [PRIVACY_APP_HEADER]: "crm", [PRIVACY_TIMESTAMP_HEADER]: String(base.timestamp) } },
    { ...ok, headers: { ...headers, [PRIVACY_APP_HEADER]: "erp" } },
    { ...ok, headers: { ...headers, [PRIVACY_APP_HEADER]: ["crm", "crm"] } },
    { ...ok, headers: { ...headers, [PRIVACY_TIMESTAMP_HEADER]: "-1" } },
    { ...ok, headers: { ...headers, [PRIVACY_TIMESTAMP_HEADER]: "1795600000.0" } },
    { ...ok, headers: { ...headers, [PRIVACY_SIGNATURE_HEADER]: headers[PRIVACY_SIGNATURE_HEADER].toUpperCase() } },
    { ...ok, headers: { ...headers, [PRIVACY_SIGNATURE_HEADER]: headers[PRIVACY_SIGNATURE_HEADER].slice(0, -1) } },
  ];
}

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
  detect: detectInputs.map((input, i) => {
    const known = KNOWN_SETS[i % KNOWN_SETS.length];
    const detect = DETECT_SETS[i % DETECT_SETS.length];
    const r = maskForAI(input, { known, detect });
    return { input, known, detect, text: r.text, tokens: r.tokens, redactions: r.redactions, kinds: r.kinds };
  }),
  vocabulary: {
    purposes: PURPOSES,
    appIds: PRIVACY_APP_IDS,
    erasureActions: ERASURE_ACTIONS,
    errorCodes: PRIVACY_ERROR_CODES,
    headers: [PRIVACY_APP_HEADER, PRIVACY_TIMESTAMP_HEADER, PRIVACY_SIGNATURE_HEADER],
    toleranceSec: PRIVACY_SIGNATURE_TOLERANCE_SEC,
  },
  sign: SIGN_INPUTS.map((input) => ({ input, headers: signPrivacyRequest(input) })),
  verify: verifyCases().map((input) => ({ input, result: verifyPrivacyRequest(input) })),
};

writeFileSync(join(here, "test-vectors.json"), `${JSON.stringify(vectors, null, 1)}\n`);
console.log(
  `wrote ${vectors.redact.length} redact, ${vectors.mask.length} mask, ${vectors.phone.length} phone, ` +
    `${vectors.detect.length} detect, ${vectors.sign.length} sign, ${vectors.verify.length} verify vectors`,
);
