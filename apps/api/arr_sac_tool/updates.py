"""Check public GitHub releases without using the OpenReview session."""

from __future__ import annotations

import re
from threading import Lock
from time import monotonic
from typing import Optional

import requests
from fastapi import APIRouter

router = APIRouter()
RELEASE_URL = "https://api.github.com/repos/ymcui/ARR-SAC-Tool/releases/latest"
CACHE_SECONDS = 6 * 60 * 60
RETRY_SECONDS = 15 * 60
_check_lock = Lock()
_next_check = 0.0
_cached_version: Optional[str] = None


def release_version(release: object) -> Optional[str]:
    if not isinstance(release, dict) or release.get("draft") is not False or release.get("prerelease") is not False:
        return None
    tag = release.get("tag_name")
    assets = release.get("assets")
    if not isinstance(tag, str) or not isinstance(assets, list):
        return None
    if not re.fullmatch(r"v(?:0|[1-9][0-9]*)(?:\.(?:0|[1-9][0-9]*)){2}", tag):
        return None

    version = tag[1:]
    wheel = f"arr_sac_tool-{version}-py3-none-any.whl"
    for asset in assets:
        if isinstance(asset, dict) and asset.get("state") == "uploaded" and asset.get("name") == wheel:
            return version
    return None


def _fetch_latest_version() -> Optional[str]:
    try:
        with requests.Session() as client:
            client.trust_env = False  # Never attach credentials from .netrc.
            response = client.get(
                RELEASE_URL,
                headers={"Accept": "application/vnd.github+json"},
                timeout=(2, 3),
                allow_redirects=False,
            )
            if response.status_code == 200:
                return release_version(response.json())
    except (requests.RequestException, ValueError):
        pass
    return None


@router.get("/api/version/latest")
def check_for_update() -> dict:
    global _next_check, _cached_version
    # Multiple tabs can open together. Only the first should contact GitHub.
    with _check_lock:
        if monotonic() >= _next_check:
            _cached_version = _fetch_latest_version()
            _next_check = monotonic() + (CACHE_SECONDS if _cached_version else RETRY_SECONDS)
        return {"version": _cached_version}
