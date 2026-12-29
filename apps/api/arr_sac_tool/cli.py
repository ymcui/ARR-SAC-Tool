"""Start the installed dashboard without Node.js or a source checkout."""

from __future__ import annotations

import argparse
import logging
import os
import sys
import threading
import webbrowser
from pathlib import Path

import uvicorn

from arr_sac_tool import application_version


def _open_browser(url: str) -> None:
    try:
        if webbrowser.open(url):
            return
    except (webbrowser.Error, OSError):
        pass
    print(f"Could not open a browser automatically. Open {url} in your browser.", file=sys.stderr)


class DashboardServer(uvicorn.Server):
    def __init__(self, config: uvicorn.Config, *, open_browser: bool):
        super().__init__(config)
        self.open_browser = open_browser

    async def startup(self, sockets=None) -> None:
        # ASGI lifespan starts before Uvicorn binds. Wait for our own listener
        # so a port collision can never open another app's login page.
        await super().startup(sockets=sockets)
        if not self.started:
            return
        url = f"http://{self.config.host}:{self.config.port}/"
        print(f"ARR SAC Tool is running at {url} (Ctrl+C to stop)", flush=True)
        if self.open_browser:
            threading.Thread(target=_open_browser, args=(url,), daemon=True).start()


def main(argv: list[str] | None = None) -> None:
    parser = argparse.ArgumentParser(prog="arr-sac-tool", description="Run ARR SAC Tool locally.")
    parser.add_argument("--version", action="version", version=f"%(prog)s {application_version()}")
    parser.add_argument(
        "--port", type=int, default=os.getenv("ARR_SAC_WEB_PORT", "8000"), help="Local port (default 8000)"
    )
    parser.add_argument("--no-browser", action="store_true", help="Do not open the browser automatically")
    parser.add_argument("--static-dir", type=Path, default=Path(__file__).parent / "static", help=argparse.SUPPRESS)
    args = parser.parse_args(argv)

    host = os.getenv("ARR_SAC_WEB_HOST", "127.0.0.1").strip() or "127.0.0.1"
    if host not in {"127.0.0.1", "localhost"}:
        parser.error("ARR_SAC_WEB_HOST must be 127.0.0.1 or localhost.")
    if not 1 <= args.port <= 65535:
        parser.error("--port must be between 1 and 65535.")
    if not (args.static_dir / "index.html").is_file():
        parser.error("Dashboard files are missing. Reinstall arr-sac-tool or run npm run build in the checkout.")

    # The SDK otherwise attempts to log in with environment credentials as
    # soon as a client is constructed, before processing the sign-in form.
    os.environ.pop("OPENREVIEW_USERNAME", None)
    os.environ.pop("OPENREVIEW_PASSWORD", None)

    from arr_sac_tool.main import create_app

    try:
        app = create_app(static_dir=args.static_dir.resolve())
    except ValueError as exc:
        parser.error(str(exc))

    # Keep request URLs and detailed OpenReview diagnostics out of user logs.
    logging.getLogger("arr_sac_tool").setLevel(logging.ERROR)
    config = uvicorn.Config(
        app,
        host=host,
        port=args.port,
        workers=1,
        access_log=False,
        log_level="warning",
        forwarded_allow_ips="127.0.0.1",
    )
    server = DashboardServer(config, open_browser=not args.no_browser)
    try:
        server.run()
    except KeyboardInterrupt:
        return
    except SystemExit as exc:
        if exc.code and not server.started:
            parser.exit(1, f"Could not start on {host}:{args.port}. Try a different port with --port.\n")
        raise
    if not server.started:
        parser.exit(1, "Dashboard startup failed.\n")
