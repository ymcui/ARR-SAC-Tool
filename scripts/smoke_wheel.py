"""Run with python -I after installing the wheel into a clean environment."""

import json
import os
import re
import signal
import socket
import subprocess
import sys
import sysconfig
import tempfile
import time
from http.client import HTTPConnection
from importlib.metadata import version
from pathlib import Path


HOST = "127.0.0.1"


def get(port, path, status=200, mime=None):
    client = HTTPConnection(HOST, port, timeout=5)
    try:
        client.request("GET", path)
        response = client.getresponse()
        assert response.status == status, (path, response.status)
        if mime:
            assert response.headers.get_content_type() == mime, (path, response.headers)
        if path.startswith("/api/"):
            assert response.headers["Cache-Control"] == "no-store", path
        body = response.read()
        assert body, path
        return body
    finally:
        client.close()


def check_dashboard(port):
    html = get(port, "/", mime="text/html").decode()
    assert "<title>ARR SAC Tool</title>" in html
    script = re.search(r'src="(/assets/[^"]+\.js)"', html)
    style = re.search(r'href="(/assets/[^"]+\.css)"', html)
    assert script and style, html
    get(port, style[1], mime="text/css")
    js = get(port, script[1], mime="text/javascript")
    chart = re.search(rb"analytics-panel-[\w-]+\.js", js)
    assert chart, "Missing lazy Analytics import"
    chart_path = "assets/" + chart[0].decode()
    manifest = json.loads(get(port, "/manifest.json"))
    assert manifest["src/components/analytics-panel.tsx"]["file"] == chart_path
    get(port, "/" + chart_path, mime="text/javascript")
    get(port, "/" + chart_path + "?retry=smoke", mime="text/javascript")
    assert get(port, "/favicon.ico").startswith(b"\x00\x00\x01\x00")
    assert get(port, "/sac-tool.png").startswith(b"\x89PNG")
    for image in ("empty-state", "review-workspace", "venue-arr", "venue-commitment"):
        assert get(port, f"/{image}.webp")[8:12] == b"WEBP", image
    get(port, "/api/session/venues", 401, "application/json")
    get(port, "/api/missing", 404)


def wait_for_listener_shutdown(port, timeout=5):
    # On Windows the venv launcher can exit before its child releases the port.
    deadline = time.monotonic() + timeout
    while (remaining := deadline - time.monotonic()) > 0:
        try:
            with socket.create_connection((HOST, port), timeout=remaining):
                pass
        except ConnectionRefusedError:
            return
        time.sleep(0.1)
    raise AssertionError(f"Dashboard listener survived shutdown on {HOST}:{port} for {timeout}s")


def main():
    installed = version("arr-sac-tool")
    manifest = Path(__file__).resolve().parents[1] / "package.json"
    if manifest.is_file():
        assert json.loads(manifest.read_text(encoding="utf-8"))["version"] == installed
    cli = Path(sysconfig.get_path("scripts")) / ("arr-sac-tool.exe" if os.name == "nt" else "arr-sac-tool")
    env = {k: v for k, v in os.environ.items() if not k.startswith(("ARR_SAC_", "PYTHON", "OPENREVIEW_"))}
    env.update(PATH="", PYTHONNOUSERSITE="1")
    with tempfile.TemporaryDirectory() as cwd:
        run = dict(cwd=cwd, env=env)
        reported = subprocess.check_output([cli, "--version"], **run, text=True, timeout=15)
        assert reported.strip() == f"arr-sac-tool {installed}", reported
        with socket.socket() as reservation:
            reservation.bind((HOST, 0))
            port = reservation.getsockname()[1]
        args = ["--no-browser", "--port", str(port)]
        # Avoid the extra console-script wrapper when managing the server.
        with subprocess.Popen([sys.executable, "-I", "-m", "arr_sac_tool", *args], **run) as server:
            try:
                deadline = time.monotonic() + 20
                while True:
                    assert server.poll() is None, "Dashboard exited before readiness"
                    try:
                        health = json.loads(get(port, "/api/health"))
                        break
                    except ConnectionRefusedError:
                        if time.monotonic() >= deadline:
                            raise
                        time.sleep(0.1)
                assert health["status"] == "ok" and health["version"] == installed, health
                check_dashboard(port)
                conflict = subprocess.run([cli, *args], **run, capture_output=True, text=True, timeout=15)
                assert conflict.returncode and "--port" in conflict.stderr, conflict
                assert server.poll() is None, "Port conflict interrupted the first server"
            finally:
                if server.poll() is None:
                    server.send_signal(signal.SIGTERM if os.name == "nt" else signal.SIGINT)
                    try:
                        server.wait(timeout=10)
                    except subprocess.TimeoutExpired:
                        server.kill()
                        raise
        if os.name != "nt":
            assert server.returncode == 0, server.returncode
        wait_for_listener_shutdown(port)
    print(f"Installed arr-sac-tool {installed} passed the wheel smoke test.")


if __name__ == "__main__":
    main()
