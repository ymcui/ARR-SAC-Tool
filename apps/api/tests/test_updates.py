import json
from unittest.mock import Mock

import pytest
import requests
from fastapi.testclient import TestClient

from arr_sac_tool import updates
from arr_sac_tool.main import create_app


def release(version="4.1.0"):
    return {
        "tag_name": f"v{version}",
        "draft": False,
        "prerelease": False,
        "assets": [
            {"name": f"arr_sac_tool-{version}.tar.gz", "state": "uploaded"},
            {"name": f"arr_sac_tool-{version}-py3-none-any.whl", "state": "uploaded"},
        ],
    }


@pytest.mark.parametrize("invalid", [
    None,
    {},
    {**release(), "draft": True},
    {**release(), "prerelease": True},
    release("4.1.0rc1"),
    release("4.1.0-rc.1"),
    release("4.1"),
    release("4.1.0/other"),
    {**release(), "tag_name": "4.1.0"},
    {**release(), "assets": []},
    {**release(), "assets": release("4.0.0")["assets"]},
    {**release(), "assets": [{"name": "arr_sac_tool-4.1.0-py3-none-any.whl", "state": "starter"}]},
])
def test_only_announces_a_stable_release_with_its_uploaded_wheel(invalid):
    assert updates.release_version(invalid) is None


@pytest.fixture
def clock(monkeypatch):
    now = Mock(return_value=100.0)
    monkeypatch.setattr(updates, "monotonic", now)
    monkeypatch.setattr(updates, "_next_check", 0.0)
    monkeypatch.setattr(updates, "_cached_version", None)
    return now


def test_anonymous_update_lookup_caches_the_version_for_six_hours(monkeypatch, clock):
    replies = [release(), release("4.2.0")]

    def send(client, request, **options):
        assert not client.trust_env
        assert request.url == "https://api.github.com/repos/ymcui/ARR-SAC-Tool/releases/latest"
        assert request.headers["Accept"] == "application/vnd.github+json"
        assert "Cookie" not in request.headers and "Authorization" not in request.headers
        assert options["allow_redirects"] is False and options["timeout"] == (2, 3)
        response = requests.Response()
        response.status_code = 200
        response._content = json.dumps(replies.pop(0)).encode()
        return response

    monkeypatch.setattr(requests.Session, "send", send)
    # TestClient uses httpx, so only requests to the public release endpoint are mocked.
    with TestClient(create_app()) as client:
        client.cookies.set("arr_sac_session", "private")
        headers = {"Authorization": "Bearer private"}
        assert client.get("/api/version/latest", headers=headers).json() == {"version": "4.1.0"}
        clock.return_value += 6 * 3600 - 1
        assert client.get("/api/version/latest").json() == {"version": "4.1.0"}
        clock.return_value += 1
        assert client.get("/api/version/latest").json() == {"version": "4.2.0"}


@pytest.mark.parametrize("failure", [requests.Timeout(), Mock(status_code=403), Mock(status_code=404),
                                     Mock(status_code=429), Mock(status_code=200, json=Mock(side_effect=ValueError))])
def test_optional_lookup_backs_off_then_recovers(monkeypatch, clock, failure):
    get = Mock(side_effect=[failure, Mock(status_code=200, json=Mock(return_value=release()))])
    monkeypatch.setattr(requests.Session, "get", get)
    assert updates.check_for_update() == {"version": None}
    clock.return_value += 15 * 60 - 1
    assert updates.check_for_update() == {"version": None}
    assert get.call_count == 1
    clock.return_value += 1
    assert updates.check_for_update() == {"version": "4.1.0"}
