# Privacy API — contract between the privacy service and DiLiM apps

Status: **v1 draft (2026-11-19)**. Single source for the consent ledger (dilim-privacy#12), data-subject
requests (#13), retention jobs (#20) and free-text masking (#21). The JS package (`@dili-group/privacy`) is the
reference implementation of every helper named here; the Python port must match it through
`spec/test-vectors.json`. Legal parameters (purposes, deadlines, retention periods) are placeholders until a
lawyer approves `compliance/` — they are config, never hard-coded in an app.

Legal basis: Luật Bảo vệ dữ liệu cá nhân 91/2025/QH15, Nghị định 356/2025/NĐ-CP (sanctions: Nghị định
330/2026/NĐ-CP). Article numbers and deadlines are not quoted here on purpose: they live in `compliance/` with
the lawyer's sign-off.

## 1. Actors

| Actor | What it does |
|---|---|
| **Privacy service** (`apps/service`) | Consent ledger (append-only), DSAR orchestration (fan-out to apps, deadlines, audit). Holds the subject-key secret. |
| **App** (crm, office-os, mini-apps, disc, agent-os, linh-ai-os, sso) | Records consent events, checks consent before a consented purpose, implements the three DSAR endpoints over its own data, runs its retention job. |
| **Operator** | A person who registers a data-subject request after verifying the requester's identity (admin token). |

## 2. Subject identity

A data subject is identified by **phone** and/or **email** — the identifiers every DiLiM app already stores.

- Phone: `normalizePhone()` (`0xxxxxxxxx`). An identifier that does not normalise is rejected (400), never
  matched loosely.
- Email: NFKC, trim, lowercase.
- The service stores consent under a **subject key**, never the raw identifier:
  `p:` + hex(HMAC-SHA256(`PRIVACY_SUBJECT_SECRET`, `"phone:" + phone`)) or `e:` + … `"email:" + email`.
  One person with both identifiers has two keys; a check matches if **any** key of the request matches.
  The secret lives only in the service.
- Apps send raw (normalised) identifiers to the service over TLS, and receive them in DSAR calls, because they
  need them to find their own rows. Never log them; log counts and `request_id` only.

## 3. Request signing (both directions)

Every app ⇄ service call is signed with the app's own secret `PRIVACY_APP_SECRET` (one secret per app, the
service keeps the list). Headers:

| Header | Value |
|---|---|
| `X-DiLiM-Privacy-App` | App id: `crm`, `office-os`, `mini-apps`, `disc`, `agent-os`, `linh-ai-os`, `sso` |
| `X-DiLiM-Privacy-Timestamp` | Unix seconds |
| `X-DiLiM-Privacy-Signature` | `v1=` + hex(HMAC-SHA256(secret, `"v1:" + timestamp + ":" + METHOD + ":" + path + ":" + hex(SHA-256(rawBody))`)) |

- `path` is the request path without host and query string, e.g. `/privacy/v1/erase`.
- `rawBody` is the exact bytes sent (empty string for no body). Verify against the raw bytes, before JSON
  parsing.
- Reject when `|now − timestamp| > 300 s`, when the signature does not match (constant-time compare), or when
  a header is missing → **401** `{"error":"PRIVACY_AUTH"}`. Same body for every auth failure.
- Helpers: `signPrivacyRequest()` / `verifyPrivacyRequest()` (JS) and `sign_privacy_request()` /
  `verify_privacy_request()` (Python).
- **Replay:** the signature alone does not stop a captured request from being replayed inside the 300 s
  window. The **service** rejects a signature it has already accepted (401 `PRIVACY_AUTH`): it stores the
  SHA-256 of each accepted signature for 600 s. That matters for consent, where a replayed `grant` could undo a
  later `withdraw`; the check is additionally ordered by `occurred_at`, not arrival time. App endpoints need no
  replay store: lookup/export are read-only over TLS and erase is idempotent (§4). For the same reason the
  service's read-only `POST /v1/consents/check` skips the replay store: the signature has no nonce, so two
  identical checks within one second are byte-identical and must both succeed.
- Bodies are taken as sent: a `Content-Encoding` (gzip, deflate) is refused, never inflated before auth.

## 4. App endpoints (each app implements)

Three routes under the app's public base URL, all `POST`, JSON in and out:

`/privacy/v1/lookup` · `/privacy/v1/export` · `/privacy/v1/erase`

- **Flag:** `PRIVACY_ENDPOINTS_ENABLED` (default `false`). Off ⇒ **404**, the routes look absent.
- Outside the app's normal user auth (the signature is the auth); rate-limit like any public route.
- The route is idempotent per `request_id`: a retried erase returns the same counts or zeros, never an error.

Request body:

```json
{ "request_id": "0b7e…uuid", "subject": { "phone": "0912345678", "email": "a@b.vn" }, "dry_run": false }
```

At least one of `phone` / `email`. `dry_run` is read by `erase` only (count, change nothing).

Responses (200):

```jsonc
// lookup — does the app hold anything about this person?
{ "app": "crm", "request_id": "…", "found": true,
  "categories": [ { "category": "customer_profile", "data_class": "D2", "count": 1 } ] }

// export — the person's own data, machine-readable
{ "app": "crm", "request_id": "…", "generated_at": "2026-11-19T10:00:00Z",
  "categories": [ { "category": "customer_profile", "data_class": "D2", "records": [ { "…": "…" } ] } ] }

// erase
{ "app": "crm", "request_id": "…", "dry_run": false,
  "results": [ { "category": "orders", "count": 3, "action": "anonymized" },
               { "category": "invoices", "count": 2, "action": "retained",
                 "legal_basis": "accounting records retention" } ] }
```

- `category`: app-defined snake_case name, documented in the app's own docs with the tables it covers.
- `data_class`: `D2` own personal data, `D3` sensitive (health, CCCD, bank, salary). Never `D4`: other
  people's data and company secrets are left out of an export.
- `action`: `deleted` (row gone), `anonymized` (row kept for aggregates, every identifying field replaced —
  name ⇒ `"Đã xóa"`, phone/email/address/free-text notes ⇒ `null`), `retained` (kept because another law
  requires it; `legal_basis` is mandatory).
- Errors: 400 `{"error":"PRIVACY_BAD_REQUEST"}`, 401 `PRIVACY_AUTH`, 500 `PRIVACY_INTERNAL`. No stack traces,
  no SQL, no identifiers in error bodies.
- The service waits 30 s per app call and retries a failed app later; the app does not need its own queue.

## 5. Consent

### 5.1 Purposes (closed vocabulary — `PURPOSES`)

| Purpose | Meaning |
|---|---|
| `customer_care` | Answering, order handling, after-sales care |
| `marketing` | Promotions and advertising messages |
| `ai_processing` | Processing by an AI model, including masked text sent to a provider |
| `cross_border_transfer` | Transfer outside Viet Nam (AI providers, cloud hosting abroad) |
| `health_data` | Collecting/processing health information (sensitive data) |
| `employment` | HR records of an employee |
| `meeting_recording` | Recording and transcribing meetings |

Adding a purpose = a new package version; an app never invents one.

### 5.2 Service endpoints (apps call, signed per §3)

- `POST /v1/consents` — append one event:

  ```json
  { "subject": { "phone": "0912345678" }, "purpose": "marketing", "action": "grant",
    "source": "zalo-mini-app", "notice_version": "2026-11-19", "occurred_at": "2026-11-19T10:00:00Z" }
  ```

  `action`: `grant` | `withdraw`. `notice_version`: version of the privacy notice the person saw (#19).
  `source`: free label of the UI/channel (no PII). → 201 `{ "id": "…" }`. Events are never updated or deleted
  (an erase request deletes the subject's events; the DSAR request keeps only their count as the tombstone —
  see §6). An `occurred_at` more than 5 minutes in the future is rejected (400): it would outrank every later
  event.

- `POST /v1/consents/check` — current state per purpose (latest event wins; no event ⇒ not granted):

  ```json
  { "subject": { "phone": "0912345678" }, "purposes": ["marketing", "ai_processing"] }
  ```
  → `{ "results": { "marketing": { "granted": false }, "ai_processing": { "granted": true, "notice_version": "2026-11-19", "at": "…" } } }`

  POST, so identifiers never reach URLs or access logs.

### 5.3 In the app

- `PRIVACY_SERVICE_URL`, `PRIVACY_APP_SECRET`.
- `PRIVACY_CONSENT_ENFORCED` (default `false`): off ⇒ the app records events and may check, but never blocks.
  On ⇒ check before processing a consented purpose; **fail-closed** for that purpose when the service is
  unreachable (skip the marketing message / AI step, log the count, keep serving the rest).
- Client helper: `createConsentClient({ baseUrl, app, secret })` → `record()`, `check()` (JS + Python).

## 6. Data-subject requests (DSAR) — service side

- Operator API (bearer `PRIVACY_ADMIN_TOKEN`, separate from app secrets):
  - `POST /v1/dsar` `{ "type": "lookup"|"export"|"erase", "subject": {…}, "apps": ["crm", …]?, "dry_run": bool? }`
    → 201 `{ "id", "status": "pending", "due_at" }`. Default apps = all registered and enabled. With no app
    to call, the status is `done` at once and the identifiers are not stored.
  - `GET /v1/dsar/:id` → status per app (`pending` / `done` / `failed` / `abandoned` + attempts), counts, `due_at`.
  - `GET /v1/dsar/:id/export` → the merged export bundle (only for `export`, only while the request is open;
    the bundle is deleted when the request is closed). 409 `PRIVACY_NOT_READY` while an app is still pending.
  - `POST /v1/dsar/:id/retry` → re-queues every `failed` call of an open request (`pending`, attempts reset,
    due now, error cleared) and sets the request back to `pending` → 200 `{ "id", "status", "requeued" }`.
    Nothing failed ⇒ 200 with `requeued: 0`, no change. Closed request ⇒ 409 `PRIVACY_NOT_READY`.
  - `POST /v1/dsar/:id/close` → wipes the stored identifiers and export bundle; the request row stays as the
    audit record. Unknown id ⇒ 404 `PRIVACY_NOT_FOUND`. Idempotent.
    - `erase` with any app call not `done` (pending or failed) ⇒ 409 `PRIVACY_NOT_READY`, nothing changes: an
      erase is never silently abandoned. Wait for the calls, or `retry` the failed ones, then close.
    - `lookup` / `export`: always allowed; every call still `pending` becomes `abandoned` (never called
      afterwards, shown by `GET`), `failed` calls stay `failed`.
- Registered apps: `PRIVACY_APPS` = `[{ "id": "crm", "base_url": "https://…" }, …]`. One app id may list several
  endpoints with `"base_urls": [ … ]` (mini-apps = several Workers, one secret): the service calls each URL and
  merges the answers per app (lookup `found` = any, categories / erase results / export categories
  concatenated).
- `due_at` = created + `PRIVACY_DSAR_DUE_DAYS_LOOKUP` / `_EXPORT` / `_ERASE` (config, calendar days; drafts
  10 / 10 / 20 from `compliance/`). `GET` flags `overdue` while the request is still open.
- An `erase` also deletes the subject's consent events in the service (`dry_run`: counts only).
- Audit: every DSAR and every app call is logged with `request_id`, app, status and counts — never the
  identifiers or exported records.

## 7. Retention (#20)

- Each app runs a daily job over its own tables. Periods come from config (one env/JSON per app), values from
  `compliance/` (retention table) — no period is hard-coded.
- `PRIVACY_RETENTION_ENABLED` (default `false`), `PRIVACY_RETENTION_DRY_RUN` (default `true`: count and log,
  change nothing).
- Expired rows are deleted or anonymised exactly as an `erase` would (§4), batch-limited, and the job logs
  counts per category.

## 8. Free-text masking (#21)

`maskForAI(text, { detect: { names: true, addresses: true } })` adds heuristic detection to the existing
pipeline (fixed-shape PII → known values → detected names/addresses). Detected spans use the same tokens
(`[TÊN_n]`, `[ĐỊA_CHỈ_n]`). Heuristics, zero dependencies, identical in JS and Python (test vectors):

- **Names:** 2–4 capitalised Vietnamese syllables whose first syllable is a common Vietnamese family name, or
  1–3 capitalised syllables right after a form of address (`anh`, `chị`, `em`, `cô`, `chú`, `bác`, `ông`,
  `bà`, `bạn`, `khách`, `bác sĩ`, `dược sĩ`…) — 4 when the first of them is a family name. A run of 5+
  capitalised words is a heading, never a name. Province/city names and a small allow-list (product and brand
  names) are never masked.
- **Addresses:** a run that starts at an address anchor (house number, `đường`, `phố`, `ngõ`, `ngách`, `hẻm`,
  `kiệt`, `thôn`, `xóm`, `ấp`, `tổ`, `khu phố`, `phường`, `xã`, `thị trấn`, `quận`, `huyện`, `thị xã`,
  `quốc lộ`, `tỉnh lộ`, `đại lộ`, `P.`, `Q.`…) up to sentence punctuation or a newline. It is masked only
  with an anchor + a number + a capitalised word, or two street-level anchors, or a house number + two
  capitalised words. `số`, `tỉnh`, `thành phố`, `TP` never count alone, so `quận 1`, `tổ 2`, `đường 30` or a
  bare province name are left as they are (decided 2026-11-19: fewer false positives in health Q&A, recall
  measured in the test suite).
- Off by default (`detect` absent) so existing callers keep byte-identical output. Over-masking is the safe
  direction, but each heuristic is measured on a synthetic corpus (precision/recall in the test suite).
