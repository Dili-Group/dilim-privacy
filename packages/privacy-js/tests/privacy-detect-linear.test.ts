// Detection runs on the same untrusted text as `redactPII` (chat messages, attachment text up to 100 000
// characters), so it must stay LINEAR too. Each input below targets one place where a careless rule would
// rescan: long capitalised runs, anchors that never become an address, number chains, forms of address with
// nothing after them. Same bound and min-of-3 measurement as pii-redaction-linear.test.ts.
import { describe, expect, it } from "vitest";
import { maskForAI } from "../src/mask.js";

const N = 100_000;
const ADVERSARIAL: readonly [string, string][] = [
  ["family name repeated", "Nguyễn ".repeat(N / 7)],
  ["capitalised run (heading)", "Hoa ".repeat(N / 4)],
  ["form of address repeated", "chị ".repeat(N / 4)],
  ["form + family name repeated", "anh Trần ".repeat(N / 9)],
  ["anchor + capitalised, never a number", "đường Lê ".repeat(N / 9)],
  ["weak anchor + capitalised", "số Lê ".repeat(N / 6)],
  ["anchor + lowercase", "đường huyết ".repeat(N / 12)],
  ["house number chain", "1/".repeat(N / 2)],
  ["date-like chain", "05/06/2026 ".repeat(N / 11)],
  ["number + comma join", "1, ".repeat(N / 3)],
  ["abbreviation dots", "P.Q.".repeat(N / 4)],
  ["single capital letters", "A ".repeat(N / 2)],
  ["one long word", "a".repeat(N)],
  ["spaces only", " ".repeat(N)],
  ["province phrase repeated", "Hà Nội ".repeat(N / 7)],
  ["address repeated", "12 Lê Lợi, phường 3, ".repeat(N / 21)],
  ["names and phones interleaved", "chị Lan 0912345678 ".repeat(N / 19)],
];

describe("detect — linear time on 100 KB adversarial input", () => {
  it.each(ADVERSARIAL)("%s ⇒ < 500 ms", (_, text) => {
    let best = Number.POSITIVE_INFINITY;
    for (let i = 0; i < 3; i++) {
      const t0 = performance.now();
      maskForAI(text, { detect: { names: true, addresses: true } });
      best = Math.min(best, performance.now() - t0);
    }
    expect(best).toBeLessThan(500);
  });
});
