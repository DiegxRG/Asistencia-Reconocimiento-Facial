from email.message import Message
from io import BytesIO
import json
import ssl
from http.client import HTTPSConnection
from ipaddress import IPv4Address
from urllib.parse import parse_qs, urlsplit
from urllib.request import HTTPCookieProcessor, HTTPSHandler, ProxyHandler, build_opener
from urllib.response import addinfourl
from uuid import uuid4

import pytest

from app.integrations.unifi.identity_probe import (
    CAMERAS, CATALOG, HISTORY, LOGIN, ConsoleSession, NoRedirect, ProbeError, Sample,
    compare_sample, group_aliases, run_probe, secure_connection,
)
from collections import Counter
from hashlib import sha256

CAMERA = "camera-fixture"
CONSOLE = IPv4Address("10.20.30.1")


class FixtureHTTPS(HTTPSHandler):
    def __init__(self, replies):
        super().__init__()
        self.replies = iter(replies)
        self.calls = []

    def https_open(self, request):
        expected, status, payload, headers = next(self.replies)
        assert request.host == str(CONSOLE)
        assert urlsplit(request.full_url).path == expected
        assert request.get_method() == ("POST" if expected == LOGIN else "GET")
        self.calls.append(request)
        result_headers = Message()
        result_headers["Content-Type"] = "application/json"
        for name, value in headers.items():
            result_headers[name] = value
        response = addinfourl(BytesIO(json.dumps(payload).encode()), result_headers, request.full_url, status)
        response.msg = "fixture"
        return response


def mocked_session(*responses):
    session = ConsoleSession(CONSOLE, None)
    transport = FixtureHTTPS(responses)
    session.opener = build_opener(ProxyHandler({}), NoRedirect(), HTTPCookieProcessor(session.cookies), transport)
    return session, transport.calls


def successful_login():
    return LOGIN, 200, {}, {
        "Set-Cookie": "UOS_TOKEN=private-fixture-token; Path=/; Secure; HttpOnly",
        "X-CSRF-Token": "private-fixture-csrf",
    }


def event_for(sample, *groups):
    return {"id": str(sample.event), "camera": CAMERA, "start": sample.start_ms, "metadata": {
        "detectedThumbnails": [{"type": "face", "group": {"id": group, "name": "private-fixture-name"}} for group in groups],
    }}


def test_follows_own_cookie_and_correlates_two_detections_without_printing_identity(capsys):
    first = Sample(uuid4(), uuid4(), 1797529590925)
    second = Sample(uuid4(), uuid4(), 1797529600925)
    group = "private-fixture-group"
    session, requests = mocked_session(
        successful_login(), (CAMERAS, 200, [{"id": CAMERA}], {}),
        (CATALOG, 200, {"groups": [{"id": group, "name": "private-fixture-name"}]}, {}),
        (HISTORY, 200, {"events": [event_for(second, "unrelated"), event_for(first, group)]}, {}),
        (HISTORY, 200, {"events": [event_for(second, group)]}, {}),
    )
    assert run_probe(session, "local-fixture", "private-fixture-password", CAMERA, [first, second])
    assert json.loads(requests[0].data)["rememberMe"] is False
    for request in requests[1:]:
        assert request.get_header("Cookie") == "UOS_TOKEN=private-fixture-token"
        assert request.get_header("X-csrf-token") == "private-fixture-csrf"
        assert request.get_header("X-api-key") is None
    query = parse_qs(urlsplit(requests[-1].full_url).query)
    assert query["start"] == [str(second.start_ms - 20_000)]
    assert query["end"] == [str(second.start_ms + 20_000)]
    session.close()
    assert list(session.cookies) == [] and session.csrf is None
    out = capsys.readouterr().out
    assert out.count('"alias": "G-1"') == 2
    assert "private-fixture" not in out and "local-fixture" not in out


@pytest.mark.parametrize(("status", "detail"), [(403, "inicio de sesión"), (302, "Redirección"), (200, "cookie")])
def test_stops_when_login_fails_or_redirects(status, detail, capsys):
    session, calls = mocked_session((LOGIN, status, {"error": "private-fixture"}, {"Location": "https://elsewhere"}))
    with pytest.raises(ProbeError, match=detail):
        run_probe(session, "local", "local-secret", CAMERA, [])
    assert len(calls) == 1
    output = capsys.readouterr().out
    assert f"{LOGIN} -> HTTP {status}" in output and "private-fixture" not in output


@pytest.mark.parametrize(("status", "payload", "detail"), [
    (499, {"code": "MFA_AUTH_REQUIRED"}, "segundo factor"),
    (499, {"data": {"required": "2fa", "mfaCookie": "private-fixture"}}, "segundo factor"),
    (499, {"code": "private-fixture"}, "determinar la causa"),
    (429, {}, "limitó"),
])
def test_login_diagnosis_is_sanitized_and_never_retries(status, payload, detail, capsys):
    session, calls = mocked_session((LOGIN, status, {**payload, "message": "private-fixture"}, {}))
    with pytest.raises(ProbeError, match=detail) as failure:
        run_probe(session, "local", "local-secret", CAMERA, [])
    assert len(calls) == 1
    assert "private-fixture" not in str(failure.value) + capsys.readouterr().out


def test_login_succeeds_but_each_route_can_reject_the_session(capsys):
    sample = Sample(uuid4(), uuid4(), 1797529590925)
    session, calls = mocked_session(
        successful_login(), (CAMERAS, 200, [{"id": CAMERA}], {}),
        (CATALOG, 403, {"private-fixture": "secreto"}, {}),
        (HISTORY, 401, {"private-fixture": "secreto"}, {}),
    )
    assert not run_probe(session, "local", "local-secret", CAMERA, [sample])
    assert len(calls) == 4
    out = capsys.readouterr().out
    assert f"{LOGIN} -> HTTP 200" in out and f"{CATALOG} -> HTTP 403" in out and f"{HISTORY} -> HTTP 401" in out
    assert "private-fixture" not in out


@pytest.mark.parametrize(("groups", "catalog", "outcome"), [
    (["face-A"], {"face-A": 1}, "grupo_catalogado"),
    (["face-A", "face-B"], {"face-A": 1, "face-B": 1}, "requiere_revision"),
    (["face-A", None], {"face-A": 1}, "requiere_revision"),
    (["face-A"], {}, "requiere_revision"),
    (["face-A"], {"face-A": 2}, "requiere_revision"),
])
def test_classifies_only_exact_catalog_matches(groups, catalog, outcome):
    sample = Sample(uuid4(), uuid4(), 1797529590925)
    history = {"events": [event_for(sample, *groups)]}
    result = compare_sample(history, sample, CAMERA, Counter(catalog), group_aliases(CONSOLE, None))
    assert result["resultado"] == outcome
    assert result["rostros_sin_id"] == groups.count(None)


def test_rejects_wrong_camera_and_incompatible_history():
    sample = Sample(uuid4(), uuid4(), 1797529590925)
    result = compare_sample({"events": [event_for(sample, "face-A")]}, sample, "other", Counter(), str)
    assert result["resultado"] == "evento_inconsistente"
    with pytest.raises(ProbeError, match="Esquema incompatible"):
        compare_sample({"groups": []}, sample, CAMERA, Counter(), str)
    assert compare_sample({"events": []}, sample, CAMERA, Counter(), str)["resultado"] == "evento_fuera_de_la_respuesta"


def test_stable_aliases_are_scoped_to_console_and_comparison_key():
    key = bytes(range(32))
    alias = group_aliases(CONSOLE, key)("face-A")
    assert alias == group_aliases(CONSOLE, key)("face-A")
    assert alias != group_aliases(CONSOLE, key)("face-B")
    assert alias != group_aliases(IPv4Address("10.20.30.2"), key)("face-A")
    assert alias != group_aliases(CONSOLE, bytes(32))("face-A")


def test_pinned_connection_requires_matching_certificate_on_that_socket(monkeypatch):
    certificate = b"certificate fixture"

    class Socket:
        closed = False

        def getpeercert(self, binary_form):
            assert binary_form
            return certificate

        def close(self):
            self.closed = True

    socket = Socket()
    monkeypatch.setattr(HTTPSConnection, "connect", lambda connection: setattr(connection, "sock", socket))
    _, accepted = secure_connection(sha256(certificate).hexdigest())
    accepted(str(CONSOLE)).connect()
    assert not socket.closed
    _, rejected = secure_connection("0" * 64)
    with pytest.raises(ssl.SSLError, match="huella"):
        rejected(str(CONSOLE)).connect()
    assert socket.closed
