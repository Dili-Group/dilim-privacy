# Port of packages/privacy-js/tests/privacy-consent-client.test.ts, against a real local HTTP server (urllib).
from __future__ import annotations

import json
import threading
import time
from collections.abc import Callable, Iterator
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

import pytest

from dilim_privacy import (
    ConsentEvent,
    PrivacyRequestError,
    PrivacyServiceUnavailableError,
    create_consent_client,
    verify_privacy_request,
)

SECRET = "test-secret-not-real"
EVENT: ConsentEvent = {
    "subject": {"phone": "+84 912 345 678"},
    "purpose": "marketing",
    "action": "grant",
    "source": "zalo-mini-app",
    "notice_version": "2026-11-19",
    "occurred_at": "2026-11-19T10:00:00Z",
}

Reply = Callable[[], tuple[int, bytes]]


class _Service:
    """A fake privacy service: checks the signature, records the request, answers `reply`."""

    def __init__(self) -> None:
        self.reply: Reply = lambda: (200, b"{}")
        self.calls: list[tuple[str, bytes]] = []
        self.delay = 0.0
        service = self

        class Handler(BaseHTTPRequestHandler):
            def do_POST(self) -> None:
                body = self.rfile.read(int(self.headers.get("Content-Length", "0")))
                service.calls.append((self.path, body))
                time.sleep(service.delay)
                verdict = verify_privacy_request(
                    secret=SECRET, method="POST", path=self.path, raw_body=body, headers=dict(self.headers.items())
                )
                status, payload = service.reply() if verdict.ok else (401, b'{"error":"PRIVACY_AUTH"}')
                self.send_response(status)
                self.send_header("Content-Length", str(len(payload)))
                self.end_headers()
                self.wfile.write(payload)

            def log_message(self, format: str, *args: object) -> None:
                pass

        self.server = ThreadingHTTPServer(("127.0.0.1", 0), Handler)
        self.url = f"http://127.0.0.1:{self.server.server_address[1]}"


@pytest.fixture
def service() -> Iterator[_Service]:
    s = _Service()
    thread = threading.Thread(target=s.server.serve_forever, daemon=True)
    thread.start()
    yield s
    s.server.shutdown()
    s.server.server_close()


def test_records_a_signed_event_with_a_normalised_subject(service: _Service) -> None:
    service.reply = lambda: (201, b'{"id":"c-1"}')
    client = create_consent_client(service.url + "/api/", "mini-apps", SECRET)
    assert client.record(EVENT) == {"id": "c-1"}
    path, body = service.calls[0]
    assert path == "/api/v1/consents"
    assert json.loads(body) == {**EVENT, "subject": {"phone": "0912345678"}}


def test_checks_purposes(service: _Service) -> None:
    results = {"marketing": {"granted": False}, "ai_processing": {"granted": True, "notice_version": "v", "at": "t"}}
    service.reply = lambda: (200, json.dumps({"results": results}).encode())
    client = create_consent_client(service.url, "crm", SECRET)
    assert client.check({"email": " Lan@Example.VN "}, ["marketing", "ai_processing"]) == {"results": results}
    assert json.loads(service.calls[0][1]) == {"subject": {"email": "lan@example.vn"}, "purposes": ["marketing", "ai_processing"]}


@pytest.mark.parametrize(
    "reply",
    [
        lambda: (503, b"down"),
        lambda: (200, b'{"results":{}}'),
        lambda: (200, b'{"results":{"marketing":{"granted":true}}}'),
        lambda: (200, b"<html>"),
    ],
    ids=["503", "missing purpose", "half-granted", "not json"],
)
def test_unavailable_so_the_caller_fails_closed(service: _Service, reply: Reply) -> None:
    service.reply = reply
    client = create_consent_client(service.url, "crm", SECRET)
    with pytest.raises(PrivacyServiceUnavailableError):
        client.check({"phone": "0912345678"}, ["marketing"])


def test_unreachable_and_timeout_are_unavailable(service: _Service) -> None:
    with pytest.raises(PrivacyServiceUnavailableError):
        create_consent_client("http://127.0.0.1:9", "crm", SECRET, timeout=1).check({"phone": "0912345678"}, ["marketing"])
    service.delay = 0.5
    with pytest.raises(PrivacyServiceUnavailableError):
        create_consent_client(service.url, "crm", SECRET, timeout=0.1).check({"phone": "0912345678"}, ["marketing"])


def test_4xx_is_a_request_error_with_the_code(service: _Service) -> None:
    client = create_consent_client(service.url, "crm", "wrong-secret")
    with pytest.raises(PrivacyRequestError) as err:
        client.record(EVENT)
    assert (err.value.status, err.value.code) == (401, "PRIVACY_AUTH")


def test_rejects_bad_input_before_sending(service: _Service) -> None:
    client = create_consent_client(service.url, "crm", SECRET)
    with pytest.raises(TypeError):
        client.record({**EVENT, "purpose": "ads"})  # type: ignore[typeddict-item]
    with pytest.raises(TypeError):
        client.record({**EVENT, "subject": {"phone": "12345"}})
    with pytest.raises(TypeError):
        client.check({"phone": "0912345678"}, [])
    with pytest.raises(TypeError):
        client.check({}, ["marketing"])
    assert service.calls == []
    with pytest.raises(TypeError):
        create_consent_client(service.url, "erp", SECRET)  # type: ignore[arg-type]
    with pytest.raises(TypeError):
        create_consent_client(service.url, "crm", "")
