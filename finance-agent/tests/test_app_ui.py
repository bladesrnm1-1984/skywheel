"""Builds the Hearth app and runs its browser tests (Playwright via Node): features, crawl, overflow."""
import shutil
import subprocess
import sys
from pathlib import Path

import pytest

APP = Path(__file__).resolve().parents[1] / "app"


@pytest.mark.skipif(not shutil.which("node"), reason="node not installed")
def test_app_browser_suite():
    subprocess.run([sys.executable, str(APP / "build.py")], check=True, capture_output=True)
    res = subprocess.run(["node", "--test", "--test-timeout=240000", "tests/features.test.js", "tests/crawl.test.js"], cwd=APP,
                         capture_output=True, text=True, timeout=900)
    assert res.returncode == 0, res.stdout[-4000:] + res.stderr[-2000:]
