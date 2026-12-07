# dilim-privacy (Python)

Python port of [`@dili-group/privacy`](../privacy-js): masks Vietnamese PII before text goes to an LLM,
normalises phone numbers, and holds the shared data-class vocabulary. Import package: `dilim_privacy`.
Python ≥ 3.12, one runtime dependency (`regex`), typed (`py.typed`).

**The JS package is the reference.** `spec/test-vectors.json` is generated from the JS build
(`spec/generate-vectors.mjs`), and `tests/test_vectors.py` requires this port to reproduce every vector
exactly (text, counts, kinds, captured values, tokens). If you change behaviour, change the JS first,
regenerate the vectors, then update this port until they pass again.

## Install

```bash
uv add "dilim-privacy @ git+https://github.com/Dili-Group/dilim-privacy@privacy-py-v0.2.2#subdirectory=packages/privacy-py"
# or, without uv:
pip install "dilim-privacy @ git+https://github.com/Dili-Group/dilim-privacy@privacy-py-v0.2.2#subdirectory=packages/privacy-py"
```

The repository is private, so the install needs a GitHub token with read access to it (a fine-grained token
with *Contents: read* on `Dili-Group/dilim-privacy`, or a classic token with `repo`). Locally, `gh auth login`
plus `gh auth setup-git` is enough. In a Docker build (`python:3.12-slim` also needs `git` installed), pass the
token as a BuildKit secret and inject the URL rewrite through environment variables of that one command, so
nothing is written to `~/.gitconfig` or any image layer:

```dockerfile
RUN --mount=type=secret,id=gh_token \
    GIT_CONFIG_COUNT=1 \
    GIT_CONFIG_KEY_0="url.https://x-access-token:$(cat /run/secrets/gh_token)@github.com/.insteadOf" \
    GIT_CONFIG_VALUE_0="https://github.com/" \
    pip install "dilim-privacy @ git+https://github.com/Dili-Group/dilim-privacy@privacy-py-v0.2.2#subdirectory=packages/privacy-py"
```

Build with `docker build --secret id=gh_token,env=GH_TOKEN .`. Never bake the token into an image layer.

## Mask before every AI call

```python
from dilim_privacy import KnownValue, mask_for_ai, unmask

masked = mask_for_ai(
    prompt,
    known=[
        KnownValue("name", customer.full_name),
        KnownValue("address", customer.address),
    ],
)
# masked.text: "Khách [TÊN_1], sđt [SĐT_1], ở [ĐỊA_CHỈ_1] ..."
answer = await llm.generate(masked.text)
return unmask(answer, masked.tokens)
```

`known` also accepts plain mappings (`{"kind": "name", "value": row["full_name"]}`); `value` may be `None`.

- **Fixed-shape PII** (phone, email, CCCD/CMND, tax ID, bank card, bank account) is caught first by the
  pattern set ported from dilim-agent-os `redactPII` (invisible characters, full-width digits, accounting
  codes, order numbers and hotlines handled).
- **Known values** are what the app already holds about the person (name, address, family names…). Names
  and addresses have no fixed shape, so no regex catches them — pass them in. Matching is whole-word and
  folds case, diacritics and tone placement ("Hoà" = "Hòa" = "hoa"), invisible characters, full-width
  letters and any punctuation between words ("Nguyễn-Văn-An"); longest value first. It never matches inside
  a phone/email already caught. Over-matching only hides more.
- The same value always gets the same token (numbered in order of appearance). Tokens already in the input
  (masked history) are left alone and numbering continues after them.
- `masked.tokens` holds raw PII: request-scoped memory only, never log or persist it.
- **Fail-closed:** non-`str` input (including `bytes`, `None`, `bool`) raises `TypeError`. Let it abort the
  AI call — never fall back to the raw text.

Masking reduces exposure; it does not make the data anonymous. Consent and the cross-border transfer
assessment are still needed.

## Free-text detection, request signing, consent client

Same behaviour as the JS package (see the root README for the rules, measured precision/recall and limits);
`spec/test-vectors.json` covers detection, signing and verification.

```python
from dilim_privacy import create_consent_client, mask_for_ai, sign_privacy_request, verify_privacy_request

masked = mask_for_ai(chat_message, known, detect={"names": True, "addresses": True})

headers = sign_privacy_request(secret=secret, app="linh-ai-os", method="POST", path="/v1/consents", body=body_bytes)
result = verify_privacy_request(secret=secret, method="POST", path=path, raw_body=raw_bytes, headers=dict(request.headers))
if not result.ok:  # result.reason is for logs; answer 401 {"error":"PRIVACY_AUTH"}
    ...

consent = create_consent_client(base_url, "linh-ai-os", secret, timeout=5.0)
state = consent.check({"phone": phone}, ["ai_processing"])  # raises PrivacyServiceUnavailableError ⇒ fail closed
```

`verify_privacy_request` compares with `hmac.compare_digest`; `secret` may be a callable `app -> secret | None`.
The consent client is synchronous (`urllib`, no new dependency): run it in a thread from async code. Wire types
(`DsarRequest`, `ConsentEvent`, …) are `TypedDict`s; `PURPOSES`, `PRIVACY_APP_IDS`, `ERASURE_ACTIONS`,
`PRIVACY_ERROR_CODES` and `is_purpose` / `is_privacy_app_id` mirror the JS names in snake_case.

## Other exports

| Export | Use |
|---|---|
| `normalize_phone(s)` | Canonical `0xxxxxxxxx` form, or `None` when invalid (same rules as JS `normalizePhone`) |
| `redact_pii(s)` / `redact_pii_capturing(s)` | Non-reversible `[đã ẩn: …]` redaction; the capturing form adds `captured: list[CapturedPiiValue]` |
| `DATA_CLASSES`, `is_data_class`, `data_class_rank` | D0 public · D1 internal · D2 own personal · D3 sensitive · D4 someone else's / org secret |
| `PII_KINDS`, `PII_PLACEHOLDERS` | Kind vocabulary and the placeholder each kind renders as |

## Development

```bash
cd packages/privacy-py
uv sync
uv run pytest -q
uv run --with mypy --with types-regex mypy --strict src tests
```

Notes for maintainers (where a naive port silently diverges from JS; details in `pii_patterns.py`):
offsets are code points here and UTF-16 units in JS (outputs are identical; the `exempt` context windows
emulate UTF-16); JS `\d`/`\s`/`$` are spelled out explicitly; literal `i` in case-insensitive patterns is
pinned so `İ` doesn't match it; the email pattern uses stdlib `re` because `regex` backtracks it
quadratically.
