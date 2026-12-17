"""Accuracy regression: the engine's breakdown against the planted delays, through the scorer (the only reader of ground truth, D2)."""
import sys
from pathlib import Path

import pytest

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT / "scorer"))
OUT = ROOT / "out"


@pytest.mark.skipif(not (OUT / "ground_truth.csv").exists(), reason="generated data not found in ./out")
def test_engine_breakdown_is_close_to_the_planted_delays():
    import score
    r = score.score(OUT)
    assert r["steps_scored"] > 2000
    assert r["sum_check"] == 1.0                      # TRD 13: the parts add up exactly, always
    assert r["component_mae_overall"] <= 0.5          # TRD 13 target
    assert r["root_step_match"] >= 0.80               # target 0.85; guards against regressions (currently about 0.85)
    assert r["primary_cause_match"] >= 0.78           # target 0.85, with a cause named only above 2 hours (D43); currently about 0.83
