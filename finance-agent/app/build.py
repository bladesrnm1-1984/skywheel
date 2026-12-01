"""Build Hearth into single self-contained HTML files (no network at runtime).

  dist/hearth.html           full document: used by the iOS/Android shells and local tests
  dist/hearth-artifact.html  page body only: published as the claude.ai web artifact
  ../ios/hearth-html.js      module.exports = JSON string of the native page (see BUILD-NOTE.md)
  ../android/app/src/main/assets/index.html   native page for the Android WebView

Category keywords come from household_finance/data.py so both engines share one list.
"""
import json
import subprocess
import sys
from pathlib import Path

APP = Path(__file__).resolve().parent
ROOT = APP.parent
sys.path.insert(0, str(ROOT))
from household_finance.data import CATEGORY_KEYWORDS, SUBSCRIPTION_CATEGORIES  # noqa: E402

TITLE = "Hearth"
VERSION = (APP / "VERSION").read_text().strip()


def read(name):
    return (APP / "src" / name).read_text()


def script(code):
    # Keep '</script>' sequences in data from closing the tag early.
    return "<script>\n" + code.replace("</script", "<\\/script") + "\n</script>"


PDFJS = APP / "vendor" / "pdfjs-6.5.438"


def pdfjs():
    """pdf.js as two strings the page runs on demand as inline module scripts (no worker, no network).

    The library's final `export{...}` becomes `globalThis.pdfjsLib = {...}`; the worker module already sets
    globalThis.pdfjsWorker, which pdf.js uses to run on the main thread instead of starting a Worker."""
    import re
    lib = (PDFJS / "pdf.min.mjs").read_text()
    m = re.search(r"export\{([^}]*)\};?\s*$", lib)
    assert m, "pdf.js export statement not found"
    pairs = []
    for part in m.group(1).split(","):
        bits = part.strip().split(" as ")
        pairs.append(f"{bits[-1].strip()}:{bits[0].strip()}")
    lib = lib[:m.start()] + "globalThis.pdfjsLib={" + ",".join(pairs) + "};"
    worker = (PDFJS / "pdf.worker.min.mjs").read_text()
    assert worker.rstrip().endswith("export{WorkerMessageHandler};"), "pdf.js worker export changed"
    worker = worker.rstrip()[: -len("export{WorkerMessageHandler};")]
    return {"lib": lib, "worker": worker}


def body():
    subprocess.run([sys.executable, str(ROOT / "sample_data" / "make_sample.py")], check=True, capture_output=True)
    sample = {"csv": (ROOT / "sample_data" / "transactions.csv").read_text(),
              "config": json.loads((ROOT / "sample_data" / "household.json").read_text())}
    data = ("window.HEARTH_VERSION=" + json.dumps(VERSION) + ";\n"
            "window.HEARTH_PDFJS=" + json.dumps(pdfjs()) + ";\n"
            "window.HEARTH_KEYWORDS=" + json.dumps(CATEGORY_KEYWORDS) + ";\n"
            "window.HEARTH_SUB_CATS=" + json.dumps(sorted(SUBSCRIPTION_CATEGORIES)) + ";\n"
            "window.HEARTH_SAMPLE=" + json.dumps(sample) + ";")
    return ("<style>\n" + read("style.css") + "\n</style>\n" + read("shell.html") + "\n"
            + script(data) + "\n" + "\n".join(script(read(f)) for f in ["engine.js", "csv.js", "pdfparse.js", "content.js", "insights.js"])
            + "\n" + script(ui()))


def ui():
    """The UI modules in src/ui/ (numbered for order), wrapped in one private scope."""
    parts = sorted((APP / "src" / "ui").glob("*.js"))
    return ("(function () {\n'use strict';\n"
            + "\n".join(f"/* ---- {p.name} ---- */\n" + p.read_text() for p in parts) + "\n})();")


def main():
    b = body()
    head_meta = (f"<title>{TITLE}</title>\n<meta name=\"claude:viewport-fit-sides\" content=\"cover\">\n"
                 "<meta name=\"description\" content=\"Find forgotten subscriptions, track debt, compare bills and spot unusual spending. On your device.\">\n")
    dist = APP / "dist"
    dist.mkdir(exist_ok=True)
    (dist / "hearth-artifact.html").write_text(head_meta + b)
    full = ("<!doctype html>\n<html lang=\"en\">\n<head>\n<meta charset=\"utf-8\">\n"
            "<meta name=\"viewport\" content=\"width=device-width, initial-scale=1, viewport-fit=cover\">\n"
            "<meta http-equiv=\"Content-Security-Policy\" content=\"default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src data: blob:; connect-src 'none'\">\n"
            + head_meta + "</head>\n<body>\n" + b + "\n</body>\n</html>\n")
    (dist / "hearth.html").write_text(full)
    native = APP.parent / "native"
    if (native / "ios").exists():
        (native / "ios" / "hearth-html.js").write_text("module.exports = " + json.dumps(full) + ";\n")
    if (native / "android").exists():
        assets = native / "android" / "app" / "src" / "main" / "assets"
        assets.mkdir(parents=True, exist_ok=True)
        (assets / "index.html").write_text(full)
    print(f"Built Hearth {VERSION}: {len(full) // 1024} KB")


if __name__ == "__main__":
    main()
