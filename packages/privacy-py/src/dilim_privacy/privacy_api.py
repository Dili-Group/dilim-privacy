# Port of packages/privacy-js/src/privacy-api.ts — wire vocabulary of the privacy API (spec/privacy-api.md):
# app ids, consent purposes, DSAR request and response bodies, error codes. JSON keys stay snake_case because
# these types describe the bytes on the wire. TypedDicts, since the bodies are plain JSON objects.
from __future__ import annotations

from typing import Any, Literal, NotRequired, TypedDict, TypeGuard

# Apps that sign privacy calls (§3). The service keeps one PRIVACY_APP_SECRET per id.
PrivacyAppId = Literal["crm", "office-os", "mini-apps", "disc", "agent-os", "linh-ai-os", "sso"]
PRIVACY_APP_IDS: tuple[PrivacyAppId, ...] = ("crm", "office-os", "mini-apps", "disc", "agent-os", "linh-ai-os", "sso")


def is_privacy_app_id(v: object) -> TypeGuard[PrivacyAppId]:
    return isinstance(v, str) and v in PRIVACY_APP_IDS


# Closed vocabulary of consent purposes (§5.1). Adding one is a new package version: an app that invented its own
# purpose would record consent nobody else can check.
Purpose = Literal[
    "customer_care",
    "marketing",
    "ai_processing",
    "cross_border_transfer",
    "health_data",
    "employment",
    "meeting_recording",
]
PURPOSES: tuple[Purpose, ...] = (
    "customer_care",
    "marketing",
    "ai_processing",
    "cross_border_transfer",
    "health_data",
    "employment",
    "meeting_recording",
)


def is_purpose(v: object) -> TypeGuard[Purpose]:
    return isinstance(v, str) and v in PURPOSES


# Error bodies (§4): one code per class of failure, never an identifier, SQL or stack trace.
PrivacyErrorCode = Literal["PRIVACY_BAD_REQUEST", "PRIVACY_AUTH", "PRIVACY_INTERNAL"]
PRIVACY_ERROR_CODES: tuple[PrivacyErrorCode, ...] = ("PRIVACY_BAD_REQUEST", "PRIVACY_AUTH", "PRIVACY_INTERNAL")


class PrivacyErrorBody(TypedDict):
    error: PrivacyErrorCode


class PrivacySubject(TypedDict, total=False):
    """A data subject (§2): normalised phone (0xxxxxxxxx) and/or email (NFKC, trimmed, lowercase); at least one."""

    phone: str
    email: str


# ─────────────── §4 app endpoints: /privacy/v1/lookup · /export · /erase ───────────────


class DsarRequest(TypedDict):
    request_id: str
    subject: PrivacySubject
    # Read by `erase` only: count, change nothing.
    dry_run: NotRequired[bool]


# Only own (D2) and sensitive (D3) personal data; other people's data and company secrets (D4) are left out.
DsarDataClass = Literal["D2", "D3"]


class DsarLookupCategory(TypedDict):
    # App-defined snake_case name, documented in the app with the tables it covers.
    category: str
    data_class: DsarDataClass
    count: int


class DsarLookupResponse(TypedDict):
    app: PrivacyAppId
    request_id: str
    found: bool
    categories: list[DsarLookupCategory]


class DsarExportCategory(TypedDict):
    category: str
    data_class: DsarDataClass
    records: list[dict[str, Any]]


class DsarExportResponse(TypedDict):
    app: PrivacyAppId
    request_id: str
    # ISO 8601 UTC.
    generated_at: str
    categories: list[DsarExportCategory]


# deleted: row gone · anonymized: row kept, identifying fields replaced · retained: another law requires keeping it.
ErasureAction = Literal["deleted", "anonymized", "retained"]
ERASURE_ACTIONS: tuple[ErasureAction, ...] = ("deleted", "anonymized", "retained")


class DsarEraseRemoved(TypedDict):
    category: str
    count: int
    action: Literal["deleted", "anonymized"]


class DsarEraseRetained(TypedDict):
    category: str
    count: int
    action: Literal["retained"]
    # Mandatory here: `retained` must say which law requires keeping the rows.
    legal_basis: str


DsarEraseResult = DsarEraseRemoved | DsarEraseRetained


class DsarEraseResponse(TypedDict):
    app: PrivacyAppId
    request_id: str
    dry_run: bool
    results: list[DsarEraseResult]


# ─────────────── §5.2 consent ledger (service endpoints) ───────────────

ConsentAction = Literal["grant", "withdraw"]


class ConsentEvent(TypedDict):
    """Body of POST /v1/consents. Events are append-only."""

    subject: PrivacySubject
    purpose: Purpose
    action: ConsentAction
    # Free label of the UI/channel, never PII.
    source: str
    # Version of the privacy notice the person saw.
    notice_version: str
    # ISO 8601.
    occurred_at: str


class ConsentRecordResponse(TypedDict):
    id: str


class ConsentCheckRequest(TypedDict):
    """Body of POST /v1/consents/check (POST so identifiers never reach URLs or access logs)."""

    subject: PrivacySubject
    purposes: list[Purpose]


class ConsentState(TypedDict):
    """Latest event wins; no event ⇒ not granted. `notice_version` and `at` are present when granted."""

    granted: bool
    notice_version: NotRequired[str]
    at: NotRequired[str]


class ConsentCheckResponse(TypedDict):
    # One entry per requested purpose.
    results: dict[Purpose, ConsentState]


# ─────────────── §6 operator API (service side) ───────────────

DsarType = Literal["lookup", "export", "erase"]


class DsarCreateRequest(TypedDict):
    """Body of POST /v1/dsar (bearer PRIVACY_ADMIN_TOKEN). `apps` defaults to every registered, enabled app."""

    type: DsarType
    subject: PrivacySubject
    apps: NotRequired[list[PrivacyAppId]]
    dry_run: NotRequired[bool]


class DsarCreateResponse(TypedDict):
    id: str
    status: Literal["pending", "done"]  # "done" at once when no app is registered to call
    # ISO 8601: created + PRIVACY_DSAR_DUE_DAYS_<TYPE> of the request type.
    due_at: str
