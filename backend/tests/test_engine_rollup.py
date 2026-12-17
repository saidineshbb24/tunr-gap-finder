"""Slice 5: dashboard rollups, resource scorecard and insight cards (TRD 10, 11.2, 11.3, 11.5; D17, D23, D24, D28)."""
from datetime import date, datetime, timedelta
from pathlib import Path

import pandas as pd
import pytest

from app.engine.loader import load_model
from app.engine.rollup import Filters, ResourceJob, RollupIndex, TurnFacts, default_filters

ROOT = Path(__file__).resolve().parents[2]
AS_OF = datetime(2026, 12, 16, 17)
P = "P1"
F = Filters(date(2026, 1, 1), date(2026, 12, 16))


def tf(i, hood="A", out=date(2026, 6, 1), completed=True, late=False, at_risk=False, slip=0.0, days=None, steps=("Flooring",), bed=2):
    return TurnFacts(f"t{i}", P, hood, bed, out, completed, late, at_risk, slip, frozenset(steps), days or {}, None, None)


def lost(step="Flooring", overrun=0.0, late_start=0.0, late_assignment=0.0):
    return {step: {"overrun": overrun, "late_start": late_start, "late_assignment": late_assignment}}


def job(rid="r1", name="Crew", typ="internal", step="Flooring", band="2", out=date(2026, 6, 1), a2s=0.1, dur=2.0, ls=0.0, ov=0.0, la=0.0,
        on_time=True, rework=False):
    return ResourceJob(rid, name, typ, P, step, band, out, a2s, dur, ls, ov, la, on_time, rework)


def index(facts=(), jobs=(), units=100, offers=None):
    return RollupIndex.from_facts(list(facts), list(jobs), {P: units}, offers, AS_OF)


# ---------------------------------------------------------------- tiles
def test_tiles_count_in_progress_late_and_at_risk():
    ts = [tf(1, completed=False), tf(2, completed=False, at_risk=True), tf(3, completed=False, late=True), tf(4, late=True), tf(5), tf(6)]
    t = index(ts).tiles(P, F)
    assert (t["turns_in_range"], t["in_progress"], t["late"], t["at_risk"]) == (6, 3, 2, 1)
    assert t["late_pct"] == pytest.approx(2 / 6, abs=0.01)


def test_everything_filters_on_move_out_date():
    ts = [tf(1, out=date(2026, 6, 1)), tf(2, out=date(2025, 6, 1)), tf(3, out=date(2026, 12, 20))]
    assert index(ts).tiles(P, F)["turns_in_range"] == 1


def test_average_slip_is_over_completed_turns_only_and_needs_five():
    ts = [tf(i, slip=2.0) for i in range(4)] + [tf(9, completed=False, slip=50.0)]
    assert index(ts).tiles(P, F)["avg_slip_days"] is None                          # 4 completed turns: not enough data
    ts += [tf(10, slip=4.0)]
    t = index(ts).tiles(P, F)
    assert t["avg_slip_days"] == pytest.approx((4 * 2.0 + 4.0) / 5) and t["n_completed"] == 5   # the unfinished turn is not in it


def test_average_slip_shows_the_change_against_the_previous_equal_range():
    cur = [tf(i, out=date(2026, 8, 1), slip=3.0) for i in range(5)]
    prev = [tf(10 + i, out=date(2026, 2, 1), slip=1.0) for i in range(5)]
    f = Filters(date(2026, 7, 1), date(2026, 12, 16))                               # the previous range is the same length, just before
    t = index(cur + prev).tiles(P, Filters(date(2026, 7, 1), date(2026, 12, 16)))
    assert t["avg_slip_days"] == pytest.approx(3.0)
    long_prev = index(cur + [tf(20 + i, out=date(2026, 3, 1), slip=1.0) for i in range(5)]).tiles(P, f)
    assert long_prev["avg_slip_prev_range"] == pytest.approx(1.0)


# ---------------------------------------------------------------- days lost (D24, F23)
def test_days_lost_counts_positive_own_components_only():
    ts = [tf(1, days=lost(overrun=2.0, late_start=0.5)), tf(2, days=lost(overrun=1.0, late_assignment=0.25))]
    d = {x["component"]: x["days"] for x in index(ts).days_lost(P, F)}
    assert d == {"overrun": 3.0, "late_start": 0.5, "late_assignment": 0.25}     # carried over is never in the facts, recovered days are 0
    assert [x["component"] for x in index(ts).days_lost(P, F)] == ["overrun", "late_start", "late_assignment"]   # largest first


def test_the_step_filter_limits_days_lost_to_those_steps():
    ts = [tf(1, steps=("Flooring", "Paint"), days={**lost("Flooring", overrun=2.0), **lost("Paint", overrun=5.0)})]
    f = Filters(F.date_from, F.date_to, steps=("Flooring",))
    assert {x["component"]: x["days"] for x in index(ts).days_lost(P, f)}["overrun"] == 2.0


def test_late_turns_per_week_of_move_out_with_empty_weeks_as_zero():
    ts = [tf(1, late=True, out=date(2026, 12, 1)), tf(2, late=True, out=date(2026, 12, 2)), tf(3, late=True, out=date(2026, 12, 14)), tf(4, out=date(2026, 12, 8))]
    w = index(ts).late_per_week(P, Filters(date(2026, 11, 30), date(2026, 12, 16)))
    assert w == [{"week": "2026-11-30", "late": 2}, {"week": "2026-12-07", "late": 0}, {"week": "2026-12-14", "late": 1}]


# ---------------------------------------------------------------- neighborhoods and properties
def test_neighborhood_rows_show_late_share_days_lost_and_top_component():
    ts = [tf(i, "Lakeside", late=i < 2, days=lost(overrun=3.0)) for i in range(4)] + [tf(10 + i, "Other", days=lost(late_start=1.0)) for i in range(4)]
    rows = {r["name"]: r for r in index(ts).neighborhoods(P, F)}
    assert rows["Lakeside"]["late_pct"] == 0.5 and rows["Lakeside"]["days_lost"] == 12.0 and rows["Lakeside"]["top_component"] == "overrun"
    assert rows["Other"]["top_component"] == "late_start" and rows["Other"]["days_lost_per_turn"] == 1.0
    assert index(ts).neighborhoods(P, F)[0]["name"] == "Lakeside"                  # most days lost first


def test_property_row_compares_by_rate_per_100_units():
    ts = [tf(i, days=lost(overrun=2.0)) for i in range(5)]
    assert index(ts, units=50).property_row(P, F)["days_lost_per_100_units"] == 20.0     # 10 days over 50 units


# ---------------------------------------------------------------- insight cards (D28)
def hood_turns(name, n, overrun, start=0):
    return [tf(start + i, name, days=lost(overrun=overrun)) for i in range(n)]


def test_an_insight_fires_at_one_and_a_half_times_the_peer_median_with_five_turns():
    ts = hood_turns("Lakeside", 6, 4.0) + hood_turns("B", 6, 1.0, 10) + hood_turns("C", 6, 1.0, 20)
    ins = index(ts).insights(P, F)
    assert len(ins) == 1 and ins[0]["kind"] == "neighborhood_component" and ins[0]["value"] == 4.0
    assert ins[0]["text"] == "Flooring overruns cost Lakeside 4.0x more days per turn than other neighborhoods"
    assert "neighborhood=Lakeside" in ins[0]["link"] and "component=overrun" in ins[0]["link"] and "step=Flooring" in ins[0]["link"]


def test_no_insight_below_the_ratio_or_below_five_turns():
    below = hood_turns("Lakeside", 6, 1.4) + hood_turns("B", 6, 1.0, 10) + hood_turns("C", 6, 1.0, 20)
    assert index(below).insights(P, F) == []                                       # 1.4x: not enough
    few = hood_turns("Lakeside", 4, 9.0) + hood_turns("B", 6, 1.0, 10) + hood_turns("C", 6, 1.0, 20)
    assert index(few).insights(P, F) == []                                         # only 4 turns: too few to say anything


def test_no_insight_when_the_loss_is_too_small_to_matter():
    ts = hood_turns("Lakeside", 6, 0.06) + hood_turns("B", 6, 0.01, 10) + hood_turns("C", 6, 0.01, 20)
    assert index(ts).insights(P, F) == []


def test_only_the_top_three_insights_show_largest_ratio_first():
    ts = []
    for k, name in enumerate(["Hot", "Warm", "Mild", "Cool"]):
        ts += [tf(100 * k + i, name, steps=("Flooring", "Paint", "Cleaning", "Repairs"),
                  days={**lost("Flooring", overrun=2 + 2 * (3 - k)), **lost("Paint", overrun=2 + (3 - k) * 3), **lost("Cleaning", overrun=1.0),
                        **lost("Repairs", overrun=1.0)}) for i in range(6)]
    ts += [tf(900 + i, "Base", steps=("Flooring", "Paint"), days={**lost("Flooring", overrun=1.0), **lost("Paint", overrun=1.0)}) for i in range(6)]
    ins = index(ts).insights(P, F)
    assert len(ins) == 3 and [i["value"] for i in ins] == sorted((i["value"] for i in ins), reverse=True)
    assert [i["id"] for i in ins] == ["ins-1", "ins-2", "ins-3"]


# ---------------------------------------------------------------- resource scorecard (D23)
def test_resource_owned_days_are_late_start_and_overrun_and_late_assignment_is_manager_owned():
    jobs = [job("v", "Vendor", "external", ls=0.5, ov=1.0, la=3.0, dur=3.0, on_time=False) for _ in range(5)]
    jobs += [job("t", "Tech", ls=0.0, ov=0.0, la=0.0, dur=2.0) for _ in range(5)]
    rows = {r["resource_id"]: r for r in index(jobs=jobs).resources(P, F, step="Flooring")}
    v = rows["v"]
    assert v["avg_own_days"] == 1.5 and v["avg_late_start"] == 0.5 and v["avg_overrun"] == 1.0
    assert v["avg_manager_owned_days"] == 3.0                                       # not counted against the vendor
    assert v["on_time_pct"] == 0.0 and rows["t"]["on_time_pct"] == 1.0


def test_peer_p50_excludes_the_resource_itself_and_matches_the_bedroom_band():
    jobs = [job("a", dur=4.0, band="2") for _ in range(3)] + [job("b", dur=2.0, band="2") for _ in range(3)] + [job("c", dur=9.0, band="3+") for _ in range(3)]
    rows = {r["resource_id"]: r for r in index(jobs=jobs).resources(P, F, step="Flooring")}
    assert rows["a"]["peer_p50_start_to_finish"] == 2.0                             # only b is a peer in band 2; c's 3+ homes do not count
    assert rows["b"]["peer_p50_start_to_finish"] == 4.0
    assert rows["c"]["peer_p50_start_to_finish"] is None                           # nobody else works 3+ bedroom homes


def test_rework_after_a_failed_final_qa_is_left_out_of_the_score():
    jobs = [job("q", step="Final QA", dur=0.5) for _ in range(4)] + [job("q", step="Final QA", dur=6.0, ov=5.5, rework=True)]
    row = index(jobs=jobs).resources(P, F, step="Final QA")[0]
    assert row["jobs"] == 4 and row["p50_start_to_finish"] == 0.5 and row["avg_overrun"] == 0.0


def test_offer_acceptance_counts_rejected_and_expired_offers():
    offers = pd.DataFrame({"resource_id": ["v"] * 4, "property_code": [P] * 4, "move_out_date": [date(2026, 6, 1)] * 4, "bad": [False, False, True, False]})
    row = index(jobs=[job("v", "Vendor", "external")] * 2, offers=offers).resources(P, F)[0]
    assert row["offers"] == 4 and row["offers_rejected_or_expired"] == 1 and row["offer_acceptance_pct"] == 0.75
    assert row["offer_reject_or_expire_pct"] == 0.25 and "p50_days_to_accept" not in row           # the agreed field stays; no days to accept (D44)


def test_resource_insight_uses_resource_owned_days_only():
    jobs = [job("slow", "Slow Co", ov=3.0) for _ in range(6)] + [job("a", ov=0.5) for _ in range(6)] + [job("b", ov=0.5) for _ in range(6)]
    ins = index(jobs=jobs).insights(P, F)
    assert len(ins) == 1 and ins[0]["kind"] == "resource_component" and "Slow Co flooring overruns" in ins[0]["text"]
    manager = [job("v", la=9.0) for _ in range(6)] + [job("a", la=0.0) for _ in range(6)] + [job("b", la=0.0) for _ in range(6)]
    assert index(jobs=manager).insights(P, F) == []                                 # late assignment is the manager's, never a resource insight


# ---------------------------------------------------------------- against the generated data
OUT = ROOT / "out"
needs_data = pytest.mark.skipif(not (OUT / "turn_index.csv").exists(), reason="generated data not found in ./out")


@pytest.fixture(scope="module")
def model():
    return load_model(OUT, ROOT / "backend" / "config" / "step_map.json")


@needs_data
def test_default_range_is_the_last_365_days_to_the_data_date(model):
    f = default_filters(model.as_of)
    assert f.date_to == date(2026, 12, 16) and f.date_from == date(2025, 12, 16)


@needs_data
def test_days_lost_equals_the_sum_of_positive_own_components_from_the_breakdowns(model):
    f = default_filters(model.as_of)
    ids = {t.turn_id for t in model.rollup.select("BUCK01", f)}
    manual = sum(max(0.0, getattr(x, c)) for tid in ids for x in model.breakdowns[tid].steps if x.complete
                 for c in ("late_assignment", "late_start", "overrun"))
    assert sum(x["days"] for x in model.rollup.days_lost("BUCK01", f)) == pytest.approx(manual, abs=0.05)


@needs_data
def test_the_planted_stories_surface_in_the_insights_and_the_scorecard(model):
    f = default_filters(model.as_of)
    texts = [i["text"] for i in model.rollup.insights("BUCK01", f)]
    assert any("Flooring overruns cost Lakeside" in t for t in texts)               # the problem neighborhood
    ins = model.rollup.resources("BUCK01", f, step="Inspection")
    dan = next(r for r in ins if r["resource_name"] == "Dan Whitfield")
    assert dan["p50_assign_to_start"] > 1.0 and dan["avg_late_start"] > 1.0
    flo = {r["resource_name"]: r for r in model.rollup.resources("BUCK01", f, step="Flooring")}
    assert flo["Summit Floors"]["avg_manager_owned_days"] == max(r["avg_manager_owned_days"] for r in flo.values())   # late assignment is the manager's
    assert flo["Summit Floors"]["offer_acceptance_pct"] < 0.9


@needs_data
def test_the_summary_has_the_shape_the_api_promises(model):
    s = model.rollup.summary("BUCK01", default_filters(model.as_of))
    assert set(s) == {"filters", "tiles", "days_lost_by_component", "late_per_week", "neighborhoods", "insights", "days_lost_by_month"}
    assert s["filters"]["basis"] == "move_out_date"
    assert {"in_progress", "late", "late_pct", "at_risk", "avg_slip_days", "avg_slip_prev_range", "n_completed"} <= set(s["tiles"])
    assert s["tiles"]["in_progress"] == sum(1 for t in model.turns.by_id.values() if t.status == "in_progress")
    assert len(s["neighborhoods"]) == 4
