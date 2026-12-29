"""ARR SAC Tool."""

import json
import os
from importlib import metadata
from pathlib import Path


def application_version() -> str:
    configured = os.getenv("ARR_SAC_APP_VERSION", "").strip()
    if configured:
        return configured

    # Running the development server from a checkout does not require installing
    # the wheel. Use that checkout's version even if another build is installed.
    source = Path(__file__).resolve().parent
    if source.parent.parts[-2:] == ("apps", "api"):
        manifest = source.parents[2] / "package.json"
        if manifest.is_file():
            return json.loads(manifest.read_text(encoding="utf-8"))["version"]
    return metadata.version("arr-sac-tool")
