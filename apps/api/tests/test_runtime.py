from __future__ import annotations

import asyncio
import json
import os
from pathlib import Path
from threading import Event
from unittest.mock import Mock

import pytest
import uvicorn
from fastapi.testclient import TestClient

import arr_sac_tool
from arr_sac_tool import cli
from arr_sac_tool.main import create_app
from arr_sac_tool.schemas import ViewerInfo


LOCAL = "http://127.0.0.1:8000"
LOGIN = {"username": "test@example.org", "password": "example"}


@pytest.fixture
def frontend(tmp_path, monkeypatch):
    for key in ("ARR_SAC_PUBLIC_ORIGIN", "ARR_SAC_EMBEDDED", "ARR_SAC_COOKIE_SECURE"):
        monkeypatch.delenv(key, raising=False)
    (tmp_path / "index.html").write_text("<title>ARR SAC Tool</title>")
    (tmp_path / "assets").mkdir()
    (tmp_path / "assets" / "app-123.js").write_text("/* Dashboard */" * 200)
    (tmp_path / "assets" / "app-123.css").write_text("body { margin: 0; }")
    return tmp_path


def test_static_app_serves_ui_and_api_without_public_docs_or_cors(frontend):
    with TestClient(create_app(static_dir=frontend), base_url=LOCAL) as client:
        homepage = client.get("/")
        assert "<title>ARR SAC Tool</title>" in homepage.text
        assert homepage.headers["cache-control"] == "no-cache"
        script = client.get("/assets/app-123.js", headers={"accept-encoding": "gzip"})
        assert script.text == "/* Dashboard */" * 200
        assert script.headers["content-type"] == "text/javascript"
        assert client.get("/assets/app-123.css").headers["content-type"] == "text/css"
        assert script.headers["content-encoding"] == "gzip"
        assert "immutable" in script.headers["cache-control"]
        for path in ("/docs", "/redoc", "/openapi.json", "/assets/missing.js", "/api/missing"):
            assert client.get(path).status_code == 404
        health = client.get("/api/health")
        assert health.json()["version"] == arr_sac_tool.application_version()
        assert "access-control-allow-origin" not in health.headers
        assert client.get("/", headers={"host": "untrusted.example"}).status_code == 400
        assert client.get("/api/dashboard?venueId=venue").headers["cache-control"] == "no-store"


@pytest.mark.parametrize("origin", ["http://127.0.0.1:9000", "null"])
def test_same_origin_login_and_logout_cannot_be_triggered_by_other_sites(frontend, origin):
    gateway = Mock()
    gateway.authenticate.return_value = (object(), ViewerInfo(id="~SAC1", fullname="Test SAC"))
    with TestClient(create_app(gateway=gateway, static_dir=frontend), base_url=LOCAL) as client:
        foreign = {"origin": origin}
        assert client.post("/api/session/login", json=LOGIN, headers=foreign).status_code == 403
        gateway.authenticate.assert_not_called()
        login = client.post("/api/session/login", json=LOGIN, headers={"origin": LOCAL})
        assert login.status_code == 200
        assert "HttpOnly" in login.headers["set-cookie"]
        assert "SameSite=lax" in login.headers["set-cookie"]
        assert login.headers["cache-control"] == "no-store"
        assert client.post("/api/session/logout", headers=foreign).status_code == 403
        assert client.get("/api/health").json()["activeSessions"] == 1
        assert client.post("/api/session/logout", headers={"origin": LOCAL}).status_code == 200
        assert client.get("/api/health").json()["activeSessions"] == 0


@pytest.mark.parametrize("embedded", [False, True])
def test_update_guide_uses_the_configured_notebook_mode(frontend, monkeypatch, embedded):
    origin = "https://notebook.example"
    monkeypatch.setenv("ARR_SAC_PUBLIC_ORIGIN", origin)
    monkeypatch.setenv("ARR_SAC_EMBEDDED", "1" if embedded else "0")
    monkeypatch.setattr("arr_sac_tool.updates.check_for_update", lambda: {"version": "4.1.0"})
    with TestClient(create_app(static_dir=frontend), base_url=origin) as client:
        expected = {"version": "4.1.0"}
        if embedded:
            expected["embedded"] = True
        assert client.get("/api/version/latest").json() == expected


@pytest.mark.parametrize("embedded", [True, False])
def test_explicit_https_proxy_uses_secure_session_cookies(frontend, monkeypatch, embedded):
    origin = "https://notebook.example"
    monkeypatch.setenv("ARR_SAC_PUBLIC_ORIGIN", origin)
    if embedded:
        monkeypatch.setenv("ARR_SAC_EMBEDDED", "1")
    gateway = Mock()
    gateway.authenticate.return_value = (object(), ViewerInfo(id="~SAC1", fullname="Test SAC"))
    with TestClient(create_app(gateway=gateway, static_dir=frontend), base_url=origin) as client:
        assert client.get("/").status_code == 200
        probe = client.get("/api/health", headers={"host": "127.0.0.1:8000"})
        assert probe.status_code == 200 and "activeSessions" not in probe.json()
        for path, body in (("login", LOGIN), ("logout", None)):
            response = client.post(f"/api/session/{path}", json=body, headers={"origin": origin})
            assert response.status_code == 200
            cookie = response.headers["set-cookie"]
            assert "Secure" in cookie and "HttpOnly" in cookie
            assert ("SameSite=none" if embedded else "SameSite=lax") in cookie


@pytest.mark.parametrize("origin", ["", "http://insecure.example", "https://*", "https://example.org/path"])
def test_embedded_mode_requires_explicit_https_origin(frontend, monkeypatch, origin):
    monkeypatch.setenv("ARR_SAC_EMBEDDED", "1")
    monkeypatch.setenv("ARR_SAC_PUBLIC_ORIGIN", origin)
    with pytest.raises(ValueError, match="ARR_SAC_PUBLIC_ORIGIN"):
        create_app(static_dir=frontend)


def test_version_uses_checkout_instead_of_unrelated_installed_distribution(monkeypatch, capsys):
    monkeypatch.delenv("ARR_SAC_APP_VERSION", raising=False)
    monkeypatch.setattr(arr_sac_tool.metadata, "version", lambda name: "0.1.0")
    expected = json.loads((Path(__file__).parents[3] / "package.json").read_text())["version"]
    with pytest.raises(SystemExit) as result:
        cli.main(["--version"])
    assert result.value.code == 0
    assert capsys.readouterr().out.strip() == f"arr-sac-tool {expected}"


def test_cli_binds_once_and_only_opens_after_its_own_listener_is_ready(frontend, monkeypatch, capsys):
    monkeypatch.setenv("ARR_SAC_WEB_PORT", "6001")
    monkeypatch.setenv("ARR_SAC_WEB_HOST", "127.0.0.1")
    monkeypatch.setenv("WEB_CONCURRENCY", "4")
    monkeypatch.setenv("BROWSER", "example-browser")
    monkeypatch.setenv("OPENREVIEW_USERNAME", "inherited@example.org")
    monkeypatch.setenv("OPENREVIEW_PASSWORD", "inherited")
    monkeypatch.setattr(cli, "logging", Mock())
    monkeypatch.setattr(uvicorn.Config, "configure_logging", lambda self: None)
    opened = Event()
    browser = Mock(side_effect=lambda url: opened.set() or True)
    monkeypatch.setattr(cli.webbrowser, "open", browser)
    started = False

    async def startup(server, sockets=None):
        assert server.config.workers == 1 and server.config.host == "127.0.0.1"
        assert "OPENREVIEW_USERNAME" not in os.environ and "OPENREVIEW_PASSWORD" not in os.environ
        if not started:
            raise SystemExit(1)
        server.started = True

    monkeypatch.setattr(uvicorn.Server, "startup", startup)
    monkeypatch.setattr(uvicorn.Server, "run", lambda self: asyncio.run(self.startup()))
    args = ["--static-dir", str(frontend)]
    with pytest.raises(SystemExit) as failed:
        cli.main(args)
    assert failed.value.code == 1
    assert "--port" in capsys.readouterr().err
    browser.assert_not_called()
    started = True
    cli.main([*args, "--no-browser"])
    assert "127.0.0.1:6001" in capsys.readouterr().out
    browser.assert_not_called()
    cli.main([*args, "--port", "8200"])
    assert opened.wait(1)
    browser.assert_called_once_with("http://127.0.0.1:8200/")


def test_cli_validates_port_and_static_files_before_launch(tmp_path, monkeypatch):
    run = Mock()
    monkeypatch.setattr(uvicorn.Server, "run", run)
    for args in (["--port", "65536"], ["--static-dir", str(tmp_path)]):
        with pytest.raises(SystemExit) as result:
            cli.main(args)
        assert result.value.code == 2
    run.assert_not_called()
