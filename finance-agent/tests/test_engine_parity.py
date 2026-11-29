"""Checks the on-device JS engine (app/src/engine.js) against the Python reference on the sample data."""

import json
import shutil
import subprocess
import sys
from pathlib import Path

import pytest

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))
from household_finance import analysis  # noqa: E402
from household_finance.data import CATEGORY_KEYWORDS, SUBSCRIPTION_CATEGORIES, load_config, load_transactions  # noqa: E402

SAMPLE = ROOT / "sample_data"
NODE = shutil.which("node")

JS = r"""
const fs = require('fs');
const [kw, subs, csvPath, cfgPath] = process.argv.slice(2);
globalThis.HEARTH_KEYWORDS = JSON.parse(fs.readFileSync(kw, 'utf8'));
globalThis.HEARTH_SUB_CATS = JSON.parse(fs.readFileSync(subs, 'utf8'));
require(process.env.APP + '/src/engine.js');
require(process.env.APP + '/src/csv.js');
const E = globalThis.HearthEngine, C = globalThis.HearthCSV;
const t = C.parseCSV(fs.readFileSync(csvPath, 'utf8'), 'transactions', false).transactions;
const cfg = JSON.parse(fs.readFileSync(cfgPath, 'utf8'));
console.log(JSON.stringify({
  merchants: t.map(x => [x.merchant, x.category]),
  overview: E.overview(t), recurring: E.findRecurring(t), subscriptions: E.findSubscriptions(t, cfg),
  debts: E.trackDebts(t, cfg), compare: E.compareRecurring(t), unusual: E.findUnusual(t, cfg),
}));
"""


def _diff(py, js, path, errs, maxerr, ignore):
    if path.split(".")[-1] in ignore:
        return
    if isinstance(py, dict):
        for k, v in py.items():
            if k in ignore:
                continue
            if k not in js:
                errs.append(f"{path}.{k} missing in JS")
            else:
                _diff(v, js[k], f"{path}.{k}", errs, maxerr, ignore)
    elif isinstance(py, (list, tuple)):
        if len(py) != len(js):
            errs.append(f"{path}: length {len(py)} vs {len(js)}")
        for i, (a, b) in enumerate(zip(py, js)):
            _diff(a, b, f"{path}[{i}]", errs, maxerr, ignore)
    elif isinstance(py, bool) or py is None or isinstance(py, str):
        if py != js:
            errs.append(f"{path}: {py!r} vs {js!r}")
    elif isinstance(py, (int, float)):
        e = abs(py - js)
        maxerr[0] = max(maxerr[0], e)
        if e > 0.011:
            errs.append(f"{path}: {py} vs {js}")


@pytest.mark.skipif(not NODE, reason="node not installed")
def test_js_matches_python(tmp_path):
    subprocess.run([sys.executable, str(SAMPLE / "make_sample.py")], check=True, capture_output=True)
    (tmp_path / "kw.json").write_text(json.dumps(CATEGORY_KEYWORDS))
    (tmp_path / "subs.json").write_text(json.dumps(sorted(SUBSCRIPTION_CATEGORIES)))
    (tmp_path / "p.js").write_text(JS)
    res = subprocess.run([NODE, str(tmp_path / "p.js"), str(tmp_path / "kw.json"), str(tmp_path / "subs.json"),
                          str(SAMPLE / "transactions.csv"), str(SAMPLE / "household.json")],
                         capture_output=True, text=True, env={"APP": str(ROOT / "app")}, check=True)
    js = json.loads(res.stdout)
    txns, cfg = load_transactions(SAMPLE / "transactions.csv"), load_config(SAMPLE / "household.json")
    py = {
        "merchants": [[t.merchant, t.category] for t in txns],
        "overview": analysis.overview(txns), "recurring": analysis.find_recurring(txns),
        "subscriptions": analysis.find_subscriptions(txns, cfg), "debts": analysis.track_debts(txns, cfg),
        "compare": analysis.compare_recurring(txns), "unusual": analysis.find_unusual(txns, cfg),
    }
    errs, maxerr = [], [0.0]
    # note/hint/scoring are explanatory strings only in Python; account is the file stem in both.
    _diff(py, js, "", errs, maxerr, ignore={"note", "hint", "scoring"})
    print(f"max numeric error: {maxerr[0]:.6f}")
    assert not errs, "\n".join(errs[:30])
