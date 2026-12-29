import json
import subprocess
import sys
import tempfile
from pathlib import Path
from types import SimpleNamespace

import pytest


ROOT = Path(__file__).parents[3]


@pytest.fixture
def install_cell(tmp_path, monkeypatch):
    monkeypatch.chdir(tmp_path)
    monkeypatch.setattr(tempfile, "tempdir", str(tmp_path))
    notebook = ROOT / "notebooks" / "arr_sac_tool.ipynb"
    cells = json.loads(notebook.read_text(encoding="utf-8"))["cells"]
    install = next(cell for cell in cells if cell["id"] == "arr-sac-3")
    return "".join(install["source"])


def test_notebook_installs_only_the_matching_github_release_by_default(install_cell, monkeypatch):
    version = json.loads((ROOT / "package.json").read_text(encoding="utf-8"))["version"]
    url = f"https://github.com/ymcui/ARR-SAC-Tool/releases/download/v{version}/arr_sac_tool-{version}-py3-none-any.whl"
    requested = []

    def run(args, *, check):
        assert check and args[:4] == [sys.executable, "-m", "pip", "install"]
        requested.append(args[-1])
        if len(requested) > 1:
            raise subprocess.CalledProcessError(1, args)

    monkeypatch.setattr(subprocess, "run", run)
    monkeypatch.setitem(sys.modules, "google.colab", SimpleNamespace(files=None, output=None))
    exec(install_cell, {})
    with pytest.raises(subprocess.CalledProcessError):
        exec(install_cell, {})
    assert requested == [url, url]


def test_notebook_reinstalls_same_wheel_without_colab_renaming_it(install_cell, monkeypatch):
    wheel_name = "arr_sac_tool-1.0.0-py3-none-any.whl"
    installed = []

    def upload(target_dir=""):
        wheel = Path(target_dir) / wheel_name
        if wheel.exists():
            wheel = wheel.with_name(f"{wheel.stem} (1).whl")
        wheel.write_bytes(b"wheel")
        return {str(wheel): b"wheel"}

    def run(args, *, check):
        wheel = Path(args[-1])
        assert check and args[1:4] == ["-m", "pip", "install"]
        assert wheel.name == wheel_name and wheel.read_bytes() == b"wheel"
        installed.append(wheel)

    monkeypatch.setattr(subprocess, "run", run)
    colab = SimpleNamespace(files=SimpleNamespace(upload=upload), output=None)
    monkeypatch.setitem(sys.modules, "google.colab", colab)
    runtime = {}
    upload_cell = install_cell.replace("upload_wheel = False", "upload_wheel = True")
    for _ in range(2):
        exec(upload_cell, runtime)
    assert len(installed) == 2
    assert all(not wheel.exists() for wheel in installed)
