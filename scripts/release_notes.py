"""Prepare the GitHub release description from the changelog and package version."""

import json
import os
import re
from pathlib import Path


def main():
    root = Path(__file__).resolve().parents[1]
    version = json.loads((root / "package.json").read_text(encoding="utf-8"))["version"]
    tag = f"v{version}"
    if not re.fullmatch(r"v[0-9]+\.[0-9]+\.[0-9]+", tag):
        raise SystemExit(f"Invalid release tag: {tag}")
    if os.environ.get("GITHUB_REF_TYPE") == "tag" and os.environ.get("GITHUB_REF_NAME") != tag:
        raise SystemExit(f"The release tag must match {tag}.")
    web = json.loads((root / "apps/web/package.json").read_text(encoding="utf-8"))
    lock = json.loads((root / "package-lock.json").read_text(encoding="utf-8"))
    if any(item["version"] != version for item in [web, lock, lock["packages"][""], lock["packages"]["apps/web"]]):
        raise SystemExit("The application, workspace and lockfile versions do not match.")

    changelog = (root / "CHANGELOG.md").read_text(encoding="utf-8")
    section = changelog.partition("\n## ")[2].partition("\n## ")[0]
    heading, _, notes = section.partition("\n")
    if not heading.startswith(f"[{version}]") or not notes.strip():
        raise SystemExit(f"Missing changelog entry for {tag}.")

    wheel = f"arr_sac_tool-{version}-py3-none-any.whl"
    print(notes.strip().replace("\n### ", "\n## "))
    print("\n## Install or upgrade\n")
    print("Stop the dashboard with `Ctrl+C` before upgrading. "
          f"Once [v{version} is available on PyPI](https://pypi.org/project/arr-sac-tool/{version}/), "
          "install or upgrade to the latest version in the same Python environment.\n")
    print("```bash\npython -m pip install -U arr-sac-tool\narr-sac-tool\n```")
    print(f"\nTo install **{tag}** directly from GitHub, run\n")
    print(f"```bash\npython -m pip install -U https://github.com/ymcui/ARR-SAC-Tool/releases/download/{tag}/{wheel}\narr-sac-tool\n```")
    print(f"\nSee the [README](https://github.com/ymcui/ARR-SAC-Tool/blob/{tag}/README.md) for details.")


if __name__ == "__main__":
    main()
