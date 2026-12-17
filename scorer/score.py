#!/usr/bin/env python3
"""Accuracy scorer (TRD 13, decision D2). The ONLY code allowed to read ground_truth: it compares the engine's derived days-lost
breakdown with the delays the generator planted. The engine itself never sees them.

Usage:  .venv/bin/python scorer/score.py [--data ./out]
"""
from __future__ import annotations

import argparse
import sys
from pathlib import Path

import numpy as np
import pandas as pd

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "backend"))

from app.engine.breakdown import cause_threshold  # noqa: E402
from app.engine.loader import load_model  # noqa: E402

COMPONENTS = ["carried_over", "late_assignment", "late_start", "overrun"]
OWN = COMPONENTS[1:]
TARGETS = {"component_mae": 0.5, "primary_cause_match": 0.85, "root_step_match": 0.85, "sum_check": 1.0, "backtest": 3.0}


def primary(carried: float, own: dict[str, float], th: float) -> str:
    best = max(OWN, key=lambda c: own[c])
    if own[best] > th:
        return best
    return "carried_over_only" if carried > th else "on_time"


def root(steps: dict[str, dict[str, float]], order: list[str], th: float) -> str | None:
    pool = [(n, sum(steps[n][c] for c in OWN)) for n in order if n in steps]
    pool = [(n, v) for n, v in pool if v > th]
    if not pool:
        return None
    top = max(round(v, 4) for _, v in pool)
    return next(n for n, v in pool if round(v, 4) == top)


def score(data_dir: Path) -> dict:
    model = load_model(data_dir, ROOT / "backend" / "config" / "step_map.json")
    gt = pd.read_csv(data_dir / "ground_truth.csv")          # hidden ground truth: read here and nowhere else
    ref = pd.read_csv(data_dir / "turn_index.csv")           # reference for the grouping (D10)
    key = {(t.unit_hmy, t.move_out.date().isoformat()): tid for tid, t in model.turns.by_id.items()}
    gt_turn_to_engine = {r.turn_id: key.get((r.unit_hmy, r.move_out_date)) for r in ref.itertuples()}
    gt["engine_turn"] = gt.turn_id.map(gt_turn_to_engine)
    wide = gt.pivot_table(index=["engine_turn", "step_name"], columns="component", values="days", aggfunc="sum").reset_index()

    errs = {c: [] for c in COMPONENTS}
    prim_ok = prim_n = 0
    planted_steps: dict[str, dict[str, dict[str, float]]] = {}
    for r in wide.itertuples(index=False):
        d = r._asdict()
        tid, step = d["engine_turn"], d["step_name"]
        if tid is None or pd.isna(tid):
            continue
        planted_steps.setdefault(tid, {})[step] = {c: d[c] for c in COMPONENTS}
        sb = next((x for x in model.breakdowns[tid].steps if x.step == step and x.complete), None)
        if sb is None:
            continue
        for c in COMPONENTS:
            errs[c].append(abs(getattr(sb, c) - d[c]))
        th = cause_threshold(model.calendars[model.turns.by_id[tid].property_code])   # the same 2 hours of working time (D43)
        want = primary(d["carried_over"], {c: d[c] for c in OWN}, th)
        prim_ok += sb.primary_cause == want
        prim_n += 1

    root_ok = root_n = 0
    for tid, steps in planted_steps.items():
        b = model.breakdowns[tid]
        if not b.complete:
            continue
        order = [x.step for x in b.steps]
        want = root(steps, order, cause_threshold(model.calendars[model.turns.by_id[tid].property_code]))
        if want is None:
            continue
        root_n += 1
        root_ok += b.root_step == want

    done = [b for b in model.breakdowns.values() if b.complete]
    sum_ok = sum(1 for b in done if b.max_abs_other < 1e-3) / len(done) if done else 0.0
    bt = model.backtest[next(iter(model.backtest))]
    mae = {c: float(np.mean(v)) for c, v in errs.items()}
    return {"steps_scored": prim_n, "component_mae": mae, "component_mae_overall": float(np.mean([x for v in errs.values() for x in v])),
            "primary_cause_match": prim_ok / prim_n if prim_n else 0.0, "root_step_match": root_ok / root_n if root_n else 0.0,
            "turns_scored_for_root": root_n, "sum_check": sum_ok, "backtest_median_abs_error_wd": bt["median_abs_error_working_days"],
            "late_share": bt["late_share"]}


def report(r: dict) -> str:
    ok = lambda b: "PASS" if b else "MISS"
    rows = [
        ("Component MAE, derived vs planted (working days)", f"{r['component_mae_overall']:.2f}", f"<= {TARGETS['component_mae']}", r["component_mae_overall"] <= TARGETS["component_mae"]),
        ("Primary cause match rate", f"{100 * r['primary_cause_match']:.0f}%", f">= {100 * TARGETS['primary_cause_match']:.0f}%", r["primary_cause_match"] >= TARGETS["primary_cause_match"]),
        ("Root step match rate", f"{100 * r['root_step_match']:.0f}%", f">= {100 * TARGETS['root_step_match']:.0f}%", r["root_step_match"] >= TARGETS["root_step_match"]),
        ("Breakdown sum check (other = 0)", f"{100 * r['sum_check']:.0f}%", "100%", r["sum_check"] >= TARGETS["sum_check"]),
        ("Planned-date backtest, median (working days)", f"{r['backtest_median_abs_error_wd']:.2f}", f"<= {TARGETS['backtest']}", r["backtest_median_abs_error_wd"] <= TARGETS["backtest"]),
    ]
    lines = [f"Steps scored: {r['steps_scored']}, turns scored for root step: {r['turns_scored_for_root']}", ""]
    lines += [f"  [{ok(p)}] {n:52s} {v:>7s}   target {t}" for n, v, t, p in rows]
    lines += ["", "Component MAE by component: " + ", ".join(f"{c} {v:.2f}" for c, v in r["component_mae"].items())]
    return "\n".join(lines)


if __name__ == "__main__":
    ap = argparse.ArgumentParser(description="Score the engine's breakdown against the planted delays")
    ap.add_argument("--data", default=str(ROOT / "out"))
    args = ap.parse_args()
    print(report(score(Path(args.data))))
