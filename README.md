# dilim-privacy

Shared personal-data-protection layer for DiLiM apps (Luật Bảo vệ dữ liệu cá nhân 91/2025/QH15,
Nghị định 356/2025/NĐ-CP, sanctions in Nghị định 330/2026/NĐ-CP). Tracking issue:
[dilim-office-os#210](https://github.com/Dili-Group/dilim-office-os/issues/210).

| Path | What | Status |
|---|---|---|
| `packages/privacy-js` | `@dili-group/privacy`: PII masking before AI calls, phone normalisation, data classes | v0.1.0 |
| `packages/privacy-py` | `dilim-privacy` (Python ≥ 3.12): same API in snake_case, for dilim-linh-ai-os | v0.1.0 |
| `spec/` | `test-vectors.json` generated from the JS build; every port must match it byte for byte | |
| `apps/service` | Consent ledger + data-subject requests (export/erase) across apps | planned (#2) |

## `@dili-group/privacy`

### Install

The package lives on GitHub Packages (private to the `Dili-Group` org). The scope line goes in the
consuming repo; the token line goes in a **user-level** npmrc, because pnpm 11 does not expand
environment variables in credentials from a committed project `.npmrc` (it warns "Ignored project-level
auth setting" and sends no token, so the install 404s):

```ini
# <repo>/.npmrc (committed)
@dili-group:registry=https://npm.pkg.github.com

# ~/.npmrc (user-level, never committed)
//npm.pkg.github.com/:_authToken=${NODE_AUTH_TOKEN}
```

`NODE_AUTH_TOKEN` is a GitHub token with `read:packages` (locally: `gh auth refresh -s read:packages`
then `export NODE_AUTH_TOKEN=$(gh auth token)`). Then `pnpm add @dili-group/privacy`. ESM and CommonJS
builds are both shipped; zero runtime dependencies.

- **CI:** `actions/setup-node` with `registry-url: https://npm.pkg.github.com` and `scope: '@dili-group'`
  writes the user-level line; set `NODE_AUTH_TOKEN: ${{ secrets.GITHUB_TOKEN }}` on the install step and
  `permissions: packages: read`. The package's *Manage Actions access* must list the repo.
- **Docker:** pass the token as a BuildKit secret and write a throwaway user npmrc inside the install step,
  e.g. `RUN --mount=type=secret,id=npm_token NODE_AUTH_TOKEN="$(cat /run/secrets/npm_token)"
  NPM_CONFIG_USERCONFIG=/tmp/npmrc sh -c 'echo "//npm.pkg.github.com/:_authToken=\${NODE_AUTH_TOKEN}" >
  /tmp/npmrc && pnpm install --frozen-lockfile'`, built with `--secret id=npm_token,env=NODE_AUTH_TOKEN`.
  Never put the token in an `ARG`, `ENV` or image layer.

### Mask before every AI call

```ts
import { maskForAI, unmask } from "@dili-group/privacy";

const masked = maskForAI(prompt, {
  known: [
    { kind: "name", value: customer.fullName },
    { kind: "address", value: customer.address },
  ],
});
// masked.text: "Khách [TÊN_1], sđt [SĐT_1], ở [ĐỊA_CHỈ_1] ..."
const answer = await llm.generate(masked.text);
return unmask(answer, masked.tokens);
```

- **Fixed-shape PII** (phone, email, CCCD/CMND, tax ID, bank card, bank account) is caught first by the
  pattern set ported from dilim-agent-os `redactPII` (invisible characters, full-width digits, accounting
  codes, order numbers and hotlines handled).
- **Known values** are what the app already holds about the person (name, address, family names…). Names
  and addresses have no fixed shape, so no regex catches them — pass them in. Matching is whole-word and
  folds case, diacritics and tone placement ("Hoà" = "Hòa" = "hoa"), invisible characters, full-width
  letters and any punctuation between words ("Nguyễn-Văn-An"); longest value first. It never matches inside
  a phone/email already caught, so a value cannot split one. Over-matching only hides more.
- The same value always gets the same token (numbered in order of appearance), so the model can still tell
  two people apart. Tokens already in the input (masked history) are left alone and numbering continues
  after them.
- `masked.tokens` holds raw PII: request-scoped memory only, never log or persist it.
- **Fail-closed:** non-string input throws. Let it abort the AI call — never fall back to the raw text.

Masking reduces exposure; it does not make the data anonymous. Free text such as health complaints is
still personal data when linked back, so consent and the cross-border transfer assessment are still needed.

### Other exports

| Export | Use |
|---|---|
| `normalizePhone(s)` | Canonical `0xxxxxxxxx` form. Same as dilim-crm `phone_normalized` / linh-ai `normalize_phone` on standard forms; also fixes "+84 (0) …", "0084 …" and a 9-digit mobile that lost its 0, and returns `null` instead of raw digits when invalid (see `src/phone.ts`) |
| `redactPII(s)` / `redactPIICapturing(s)` | Non-reversible `[đã ẩn: …]` redaction, byte-identical to dilim-agent-os |
| `DATA_CLASSES`, `isDataClass`, `dataClassRank` | D0 public · D1 internal · D2 own personal · D3 sensitive (salary, CCCD, bank, health, biometrics) · D4 someone else's / org secret |

## Development

```bash
pnpm install
pnpm typecheck && pnpm test && pnpm build
node spec/generate-vectors.mjs          # after any JS behaviour change; commit the diff
cd packages/privacy-py && uv sync && uv run pytest -q
```

The JS package is the reference. Change behaviour there first, regenerate the vectors, then make the
Python port match them (CI fails if the vectors are stale or the port diverges).

## Release

Work happens on `dev`; `prod` only receives releases.

1. Bump `version` in `packages/privacy-js/package.json` on `dev`.
2. Merge `dev` into `prod`.
3. Tag the `prod` commit `privacy-js-v<version>` and push the tag. `.github/workflows/publish-js.yml` checks the
   tag is on `prod` and matches the version, runs the gate and publishes with the workflow's `GITHUB_TOKEN`.
4. Python: bump `version` in `packages/privacy-py/pyproject.toml` in the same release and tag the same `prod`
   commit `privacy-py-v<version>`. Consumers install from that git tag (no package registry).
