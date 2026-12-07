# dilim-privacy

Shared personal-data-protection layer for DiLiM apps (Luật Bảo vệ dữ liệu cá nhân 91/2025/QH15,
Nghị định 356/2025/NĐ-CP, sanctions in Nghị định 330/2026/NĐ-CP). Tracking issue:
[dilim-office-os#210](https://github.com/Dili-Group/dilim-office-os/issues/210).

| Path | What | Status |
|---|---|---|
| `packages/privacy-js` | `@dili-group/privacy`: PII masking before AI calls (incl. opt-in free-text detection), request signing, consent client, privacy API types, phone normalisation, data classes | v0.2.2 |
| `packages/privacy-py` | `dilim-privacy` (Python ≥ 3.12): same API in snake_case, for dilim-linh-ai-os | v0.2.2 |
| `spec/` | `privacy-api.md` (the contract between apps and the privacy service); `test-vectors.json` generated from the JS build, every port must match it byte for byte; `detect-corpus.json` (synthetic corpus for detection) | |
| `apps/service` | `@dili-group/privacy-service`: consent ledger + data-subject requests (lookup/export/erase) across apps — NestJS, Drizzle, Postgres | v0.1.0, not deployed (#2) |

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

### Detect names and addresses nobody passed in (opt-in)

```ts
const masked = maskForAI(chatMessage, { known, detect: { names: true, addresses: true } });
// "Dạ chị Lan ơi, giao về số 12 ngõ 34 phố Huế nhé" ⇒ "Dạ chị [TÊN_1] ơi, giao về [ĐỊA_CHỈ_1] nhé"
```

A heuristic third pass (spec §8) after fixed-shape PII and known values; it never touches anything those
passes masked and uses the same tokens, so `unmask` works unchanged. A detected value shares the token of the same
known value however it is spelled. Without `detect` the output is byte-identical to 0.1.

- **Names:** 1–3 capitalised syllables right after a form of address (`anh`, `chị`, `bác sĩ`, `khách hàng`…; 4
  when the first is a family name), or 2–4 capitalised syllables starting with one of ~100 common family names.
  Unaccented text ("Nguyen Van An", "chi Lan") is covered. Province/city names (the 34 post-2025 units, former
  provinces, big cities), countries, herbal products named like a person (Hà Thủ Ô, Đinh Lăng…) and a few brands
  are never names; neither is a capitalised run right after a street anchor ("đường Nguyễn Huệ") or a run of 5+
  capitalised words (a title-case heading).
- **Addresses:** a run from an anchor (`số`, `đường`, `ngõ`, `hẻm`, `ấp`, `phường`, `quận`, `P.`, `Q.`, `TP`…) or a
  house number (`12`, `45/7`, `12A`) over numbers, capitalised words and anchors, up to a lowercase word,
  sentence punctuation or a newline. It counts only with an anchor + a number + a capitalised word, two
  street-level anchors (`ấp …, xã …`), or a house number + two capitalised words. A province alone, `tỉnh …`,
  `thành phố …`, `quận 1` or `số 3 hộp` is not an address; dates, times and prices are not house numbers.
- **Measured** on `spec/detect-corpus.json` (183 synthetic cases, invented people and house numbers; numbers
  printed by `pnpm test`): recall 1.00 on names after a form of address (56), 0.96 on names starting with a
  family name (24), 0.95 on numbered addresses (38), 1.00 on two-anchor addresses (6); precision 0.93 over 130
  detected spans. The corpus doubled as the development set, so expect lower numbers on real traffic.
- **Misses (by design):** names in lowercase or ALL CAPS, a lone given name with no form of address ("Thanh Hương
  đặt hàng"), a name equal to a place ("chị Huế"), landmarks ("gần chợ Bến Thành"), addresses with neither a
  number nor two anchors, lowercase unaccented addresses ("12 le loi"). **Over-masks:** street and landmark names
  standing alone ("Lê Lợi", "Hồ Gươm"), public figures, short title-case product lines. Over-masking only hides
  more; still pass `known` values whenever the app has them.
- Linear time: one word split, then bounded look-ahead per word (100 KB adversarial inputs in the tests).

### Sign every app ⇄ privacy-service call

```ts
import { signPrivacyRequest, verifyPrivacyRequest } from "@dili-group/privacy";

// Sender: sign the exact bytes you send.
const body = JSON.stringify(payload);
const headers = signPrivacyRequest({ secret: env.PRIVACY_APP_SECRET, app: "crm", method: "POST", path: "/v1/consents", body });

// Receiver: verify the raw body BEFORE parsing JSON; any failure ⇒ 401 {"error":"PRIVACY_AUTH"}.
const v = verifyPrivacyRequest({ secret: env.PRIVACY_APP_SECRET, method: req.method, path: req.path, rawBody, headers: req.headers });
if (!v.ok) return res.status(401).json({ error: "PRIVACY_AUTH" }); // log v.reason, never the body
```

HMAC-SHA256 over `v1:<timestamp>:<METHOD>:<path>:<sha256(body)>` (spec §3), headers `X-DiLiM-Privacy-App` /
`-Timestamp` / `-Signature` (exported as `PRIVACY_*_HEADER`), ±300 s clock skew, constant-time compare. The query
string is ignored on both sides. `secret` may be a lookup `(app) => secret | undefined` for the service, which holds
one secret per app. `headers` takes Node's `req.headers` (any case) or a fetch `Headers`. Uses `node:crypto`: server
code only (it would never hold a secret in a browser anyway).

### Consent client

```ts
import { createConsentClient, PrivacyServiceUnavailableError } from "@dili-group/privacy";

const consent = createConsentClient({ baseUrl: env.PRIVACY_SERVICE_URL, app: "crm", secret: env.PRIVACY_APP_SECRET });
await consent.record({ subject: { phone }, purpose: "marketing", action: "grant", source: "web-form",
  notice_version: "2026-11-19", occurred_at: new Date().toISOString() });

let allowed = false;
try {
  allowed = (await consent.check({ phone }, ["marketing"])).results.marketing?.granted === true;
} catch (err) {
  // Fail CLOSED when PRIVACY_CONSENT_ENFORCED is on: skip the message, keep serving the rest.
  if (!(err instanceof PrivacyServiceUnavailableError)) throw err;
}
```

`record()` → `{ id }`, `check()` → `{ results: { [purpose]: { granted, notice_version?, at? } } }` (spec §5).
Phones are normalised (`normalizePhone`) and emails NFKC/trimmed/lowercased before sending; an invalid phone or an
unknown purpose throws `TypeError` before any request. Network errors, timeouts (`timeoutMs`, default 5000), 5xx and
malformed answers throw `PrivacyServiceUnavailableError`; 4xx throws `PrivacyRequestError` (`status`, `code`). Global
`fetch`, injectable via `fetch`. Nothing is logged.

### Other exports

| Export | Use |
|---|---|
| `normalizePhone(s)` | Canonical `0xxxxxxxxx` form. Same as dilim-crm `phone_normalized` / linh-ai `normalize_phone` on standard forms; also fixes "+84 (0) …", "0084 …" and a 9-digit mobile that lost its 0, and returns `null` instead of raw digits when invalid (see `src/phone.ts`) |
| `redactPII(s)` / `redactPIICapturing(s)` | Non-reversible `[đã ẩn: …]` redaction, byte-identical to dilim-agent-os |
| `DATA_CLASSES`, `isDataClass`, `dataClassRank` | D0 public · D1 internal · D2 own personal · D3 sensitive (salary, CCCD, bank, health, biometrics) · D4 someone else's / org secret |
| `PURPOSES`, `isPurpose`, `Purpose` | Closed consent vocabulary of spec §5.1; adding one is a new package version |
| `PRIVACY_APP_IDS`, `isPrivacyAppId`, `PRIVACY_ERROR_CODES`, `ERASURE_ACTIONS` | App ids, error codes and erasure actions of the spec |
| `DsarRequest`, `DsarLookupResponse`, `DsarExportResponse`, `DsarEraseResponse`, `ConsentEvent`, `ConsentCheckRequest`, `ConsentCheckResponse`, `DsarCreateRequest`, … | Wire types of spec §4–§6 (snake_case JSON keys) for the three `/privacy/v1/*` app endpoints, the consent ledger and the operator API |

## Privacy service (`apps/service`)

Implements spec §3 (signing + replay store), §5 (consent ledger) and §6 (DSAR orchestration).

| Route | Auth | What |
|---|---|---|
| `POST /v1/consents` | app signature | Append a grant/withdraw event (201 `{ id }`) |
| `POST /v1/consents/check` | app signature | Current state per purpose; latest `occurred_at` wins |
| `POST /v1/dsar` | bearer `PRIVACY_ADMIN_TOKEN` | Register a lookup/export/erase; fans out to the apps |
| `GET /v1/dsar/:id` | bearer | Status per app, counts, `due_at`, `overdue` |
| `GET /v1/dsar/:id/export` | bearer | Merged export bundle (export only, while open) |
| `POST /v1/dsar/:id/retry` | bearer | Re-queue the `failed` calls of an open request (409 once closed) |
| `POST /v1/dsar/:id/close` | bearer | Wipe identifiers and export payloads; pending calls of a lookup/export become `abandoned`, an erase with a call not `done` is refused (409 `PRIVACY_NOT_READY`) |
| `GET /health` | none | Database reachable |

Tables (`apps/service/drizzle`): `consent_events` (append-only, subject keys only), `seen_signatures` (replay
store, 600 s), `dsar_requests` (identifiers AES-256-GCM-encrypted until close), `dsar_app_calls` (one per app
endpoint: status, attempts, backoff, counts), `dsar_exports` (encrypted, deleted on close). Environment:
`apps/service/.env.example`. The DSAR worker runs in-process (`PRIVACY_DSAR_POLL_MS`), claims due calls with
`FOR UPDATE SKIP LOCKED` and retries with exponential backoff (1 min doubling, max 6 h) up to
`PRIVACY_DSAR_MAX_ATTEMPTS`. Logs carry ids, apps, statuses and counts only.

```bash
pnpm --filter @dili-group/privacy build                 # the service builds on the package's dist
cd apps/service
pnpm db:generate                                        # after a schema change; commit drizzle/
# DB tests need a throwaway Postgres; without TEST_DATABASE_URL they skip
docker run -d --name privacy-svc-test -p 127.0.0.1:5436:5432 -e POSTGRES_PASSWORD=test -e POSTGRES_DB=privacy_test postgres:16-alpine
TEST_DATABASE_URL=postgres://postgres:test@127.0.0.1:5436/privacy_test pnpm test
pnpm build && pnpm migrate && pnpm start                # migrate = node dist/db/migrate.js (DATABASE_URL)
docker build -f apps/service/Dockerfile -t dilim-privacy-service .   # from the repo root
```

## Development

```bash
pnpm install
pnpm typecheck && pnpm test && pnpm build   # typecheck/test build the package first: apps/service uses its dist
node spec/generate-vectors.mjs          # after any JS behaviour change; commit the diff
cd packages/privacy-py && uv sync && uv run pytest -q
```

The JS package is the reference. Change behaviour there first, regenerate the vectors, then make the
Python port match them (the gate fails if the vectors are stale or the port diverges).

The gate runs locally, not on GitHub: commit, then `scripts/ci-local.sh` (or `pnpm ci:local`) runs typecheck/test/build for
the package and service, the drizzle and vector freshness checks and the Python tests, pushes the branch and posts the
`local-ci` commit status. The service tests need `TEST_DATABASE_URL` (a local Postgres); without it the script fails
unless `CI_LOCAL_SKIP_DB=1`. `ci.yml` stays as a manual `workflow_dispatch` run. When work is done, open a PR
`dev → prod` if none is open (`gh pr create --base prod --head dev`); merge it only when releasing.

## Release

Work happens on `dev`; `prod` only receives releases.

`prod` is protected by a ruleset (since 07/12/2026): changes only through a pull request, the `local-ci` status
(posted by `scripts/ci-local.sh` on the PR head) is required, no force-push, no deletion. Tags `privacy-*` can
only be created, moved or deleted by repository admins.

1. Bump `version` in `packages/privacy-js/package.json` on `dev`.
2. Merge the `dev → prod` PR (gate already ran locally via `scripts/ci-local.sh`).
3. Tag the `prod` commit `privacy-js-v<version>` and push the tag. `.github/workflows/publish-js.yml` checks the
   tag is on `prod` and matches the version, runs the gate and publishes with the workflow's `GITHUB_TOKEN`.
4. Python: bump `version` in `packages/privacy-py/pyproject.toml` in the same release and tag the same `prod`
   commit `privacy-py-v<version>`. Consumers install from that git tag (no package registry).
