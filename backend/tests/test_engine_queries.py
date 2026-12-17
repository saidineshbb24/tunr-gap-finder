"""Slice 6: the turn list, turn detail, action table and overrides (TRD 9, 10, 11.2; D15, D26)."""
from datetime import date, datetime, timedelta
from pathlib import Path
from types import SimpleNamespace

import pytest

from app.engine.baselines import Baseline
from app.engine.errors import InvalidOverride, OverrideConflict, OverrideStoreError, StepNotFound, TurnNotFound
from app.engine.loader import load_model
from app.engine.overrides import Override, OverrideStore
from app.engine.plan import Allowance, PlanStep, TurnPlan
from app.engine.prediction import StepForecast, TurnForecast
from app.engine.queries import TurnQuery, managers_plan, validate_override
from app.engine.rollup import Filters
from app.engine.working_time import WorkingCalendar

ROOT = Path(__file__).resolve().parents[2]
WK = (8.0, 17.0)
CAL = WorkingCalendar({0: WK, 1: WK, 2: WK, 3: WK, 4: WK, 5: None, 6: None}, set())
D = datetime
BASE = D(2026, 12, 7, 8)
AS_OF = D(2026, 12, 9, 12)  # a Wednesday at noon


def inst(wd): return CAL.add_work(BASE, wd)


def tiny_model(forecast_steps, plan_specs, overrides=None):
    """A model of one turn, built by hand: plan_specs = (step, planned_finish_wd, (assign, start, duration)); forecast_steps = (step, basis, predicted_finish_wd)."""
    ps, prev = [], 0.0
    for name, fin, (a, s, d) in plan_specs:
        ps.append(PlanStep(name, inst(prev), inst(fin), Baseline(name, a, s, d, d, 50, "property_bedroom_band")))
        prev = fin
    plan = TurnPlan("t", tuple(ps), Allowance(1.0, 20, "property_bedroom_band", 0.0), inst(plan_specs[-1][1]))
    fc = TurnForecast("t", AS_OF, "in_progress", plan.planned_move_in_ready, inst(forecast_steps[-1][2]), 0.0, False, False,
                      [StepForecast(n, b, None, inst(f), inst(plan_specs[i][1]), 0.0) for i, (n, b, f) in enumerate(forecast_steps)])
    turn = SimpleNamespace(property_code="P1")
    return SimpleNamespace(turns=SimpleNamespace(by_id={"t": turn}), plans={"t": plan}, forecasts={"t": fc}, calendars={"P1": CAL},
                           as_of=AS_OF, overrides=overrides or OverrideStore())


def ov(step, wd, reason="r"): return Override("t", step, inst(wd), reason, AS_OF)


# ---------------------------------------------------------------- the manager's plan (D26)
STEPS3 = [("Paint", 2.0, (0, 0, 2.0)), ("Cleaning", 3.0, (0, 0, 1.0)), ("Final QA", 4.0, (0, 0, 1.0))]
FC3 = [("Paint", "in_progress", 2.5), ("Cleaning", "chain", 3.5), ("Final QA", "chain", 4.5)]


def test_the_managers_plan_chains_from_the_later_of_the_override_and_the_steps_own_predicted_finish():
    m = tiny_model(FC3, STEPS3)
    mp, mir = managers_plan(m, "t", {"Paint": ov("Paint", 5.0)})
    assert mp["Paint"] == inst(5.0)                                   # the override itself
    assert mp["Cleaning"] == inst(6.0) and mp["Final QA"] == inst(7.0)  # chained from the override (5.0), plus each step's P50s
    mp2, _ = managers_plan(m, "t", {"Paint": ov("Paint", 1.0)})       # an override earlier than the predicted finish (2.5)
    assert mp2["Cleaning"] == inst(3.5)                               # chains from the predicted finish, the later of the two


def test_steps_before_the_first_override_keep_the_original_plan_and_no_override_means_no_plan():
    m = tiny_model(FC3, STEPS3)
    mp, _ = managers_plan(m, "t", {"Cleaning": ov("Cleaning", 5.0)})
    assert mp["Paint"] == m.plans["t"].steps[0].planned_finish
    assert managers_plan(m, "t", {}) == ({}, None)


# ---------------------------------------------------------------- validating an override
def test_override_validation_codes():
    m = tiny_model([("Paint", "actual", 2.0), ("Cleaning", "chain", 3.5), ("Final QA", "chain", 4.5)], STEPS3)
    ok = inst(6.0)
    validate_override(m, "t", "Cleaning", ok, "vendor confirmed")                               # fine
    with pytest.raises(TurnNotFound):
        validate_override(m, "nope", "Cleaning", ok, "r")                                       # 404
    with pytest.raises(StepNotFound):
        validate_override(m, "t", "Grounds", ok, "r")                                           # 404: not in this turn's plan
    with pytest.raises(OverrideConflict):
        validate_override(m, "t", "Paint", ok, "r")                                             # 409: already finished
    with pytest.raises(InvalidOverride):
        validate_override(m, "t", "Cleaning", AS_OF - timedelta(hours=1), "r")                  # 400: before the data date
    with pytest.raises(InvalidOverride):
        validate_override(m, "t", "Cleaning", ok, "   ")                                        # 400: a reason is required
    validate_override(m, "t", "Cleaning", None, None, removing=True)                            # removing needs no date or reason


# ---------------------------------------------------------------- the store: latest wins, history kept, a failed save is not a save
def test_latest_override_per_step_wins_and_history_is_kept():
    s = OverrideStore()
    s.add(ov("Cleaning", 5.0, "first")); s.add(ov("Cleaning", 6.0, "second")); s.add(ov("Paint", 3.0))
    assert s.current("t")["Cleaning"].reason == "second" and set(s.current("t")) == {"Cleaning", "Paint"}
    s.add(Override("t", "Cleaning", None, "removed", AS_OF))                    # a removal is recorded, not erased
    assert "Cleaning" not in s.current("t") and len(s.history("t")) == 4


def test_overrides_survive_a_restart(tmp_path):
    f = tmp_path / "data" / "overrides.json"
    OverrideStore(f).add(ov("Cleaning", 5.0, "kept"))
    assert OverrideStore(f).current("t")["Cleaning"].reason == "kept"


def test_a_failed_save_raises_and_leaves_nothing_behind(tmp_path):
    blocker = tmp_path / "blocked"
    blocker.write_text("a file where a folder is needed")
    s = OverrideStore(blocker / "overrides.json")
    with pytest.raises(OverrideStoreError):
        s.add(ov("Cleaning", 5.0))
    assert s.entries == []                                                      # memory matches the file: nothing was saved
    bad = tmp_path / "bad.json"
    bad.write_text("{not json")
    with pytest.raises(OverrideStoreError):
        OverrideStore(bad)                                                      # a corrupt file is an error, not an empty store


# ---------------------------------------------------------------- against the generated data
OUT = ROOT / "out"
needs_data = pytest.mark.skipif(not (OUT / "turn_index.csv").exists(), reason="generated data not found in ./out")


@pytest.fixture(scope="module")
def model():
    return load_model(OUT, ROOT / "backend" / "config" / "step_map.json")   # shared by the read-only tests


@pytest.fixture()
def fresh(tmp_path):
    m = load_model(OUT, ROOT / "backend" / "config" / "step_map.json")      # a model of its own: overrides change state
    m.overrides = OverrideStore(tmp_path / "o.json")
    return m


def F(m): return Filters(m.as_of.date() - timedelta(days=365), m.as_of.date())


@needs_data
def test_list_filters_by_status_neighborhood_step_and_open_only(model):
    f = F(model)
    late = model.list_turns("BUCK01", TurnQuery(Filters(f.date_from, f.date_to, statuses=("late",)), size=100))
    assert late["turns"] and all(r["status"] == "late" for r in late["turns"])
    lake = model.list_turns("BUCK01", TurnQuery(Filters(f.date_from, f.date_to, neighborhoods=("Lakeside",)), size=100))
    assert lake["turns"] and all(r["neighborhood_name"] == "Lakeside" for r in lake["turns"])
    open_ = model.list_turns("BUCK01", TurnQuery(f, open_only=True, size=100))
    assert open_["pagination"]["total"] == sum(1 for t in model.turns.by_id.values() if t.status == "in_progress")
    assert all(r["open_step"] for r in open_["turns"])
    flo = model.list_turns("BUCK01", TurnQuery(Filters(f.date_from, f.date_to, steps=("Flooring",)), size=100))
    assert all("Flooring" in model.turns.by_id[r["turn_id"]].steps for r in flo["turns"])


@needs_data
def test_list_sorts_and_pages(model):
    f = F(model)
    slips = [r["slip_days"] for r in model.list_turns("BUCK01", TurnQuery(f, sort="slip_desc", size=100))["turns"]]
    assert slips == sorted(slips, reverse=True)
    outs = [r["move_out_date"] for r in model.list_turns("BUCK01", TurnQuery(f, sort="move_out_desc", size=100))["turns"]]
    assert outs == sorted(outs, reverse=True)
    preds = [r["predicted_move_in_ready"] for r in model.list_turns("BUCK01", TurnQuery(f, sort="predicted_asc", size=100))["turns"]]
    assert preds == sorted(preds)
    p1 = model.list_turns("BUCK01", TurnQuery(f, size=20, page=1))
    assert len(p1["turns"]) == 20 and p1["pagination"]["has_next"] and not p1["pagination"]["has_previous"]
    last = model.list_turns("BUCK01", TurnQuery(f, size=20, page=999))["pagination"]
    assert last["page"] == last["total_pages"] and not last["has_next"]                    # a page past the end is clamped
    with pytest.raises(ValueError):
        model.list_turns("BUCK01", TurnQuery(f, sort="nonsense"))


@needs_data
def test_component_and_resource_filters(model):
    f = Filters(F(model).date_from, F(model).date_to, steps=("Flooring",))
    r = model.list_turns("BUCK01", TurnQuery(f, component="overrun", size=100))
    assert r["turns"]
    for row in r["turns"]:                                                                  # the Flooring step's primary cause is overrun
        sb = next(x for x in model.breakdowns[row["turn_id"]].steps if x.step == "Flooring")
        assert sb.primary_cause == "overrun"
    summit = next(rid for rid, (n, _t) in model.resource_names.items() if n == "Summit Floors")
    s = model.list_turns("BUCK01", TurnQuery(F(model), resource_id=summit, size=100))
    assert s["turns"] and all(any(x.resource_id == summit for x in model.turns.by_id[r["turn_id"]].steps.values()) for r in s["turns"])


@needs_data
def test_action_table_is_open_turns_that_are_late_at_risk_or_stuck(model):
    a = model.action_table("BUCK01", TurnQuery(F(model), size=100))
    assert a["turns"] and all(model.forecasts[r["turn_id"]].state == "in_progress" for r in a["turns"])     # open turns only (F5)
    for r in a["turns"]:
        assert r["status"] in ("late", "at_risk") or r["open_step_label"] in ("Offer pending", "Ready, not assigned")
    assert a["tabs"]["all"] == len(a["turns"]) and a["tabs"]["at_risk"] == sum(1 for r in a["turns"] if r["status"] == "at_risk")
    slips = [r["slip_days"] for r in a["turns"]]
    assert slips == sorted(slips, reverse=True)


@needs_data
def test_turn_detail_has_what_the_timeline_needs(model):
    tid = next(t for t, f in model.forecasts.items() if f.state == "completed" and model.breakdowns[t].complete and f.late)
    d = model.turn_detail(tid)
    assert d["status"] == "late" and d["as_of"] == model.as_of and d["root_step"] and d["steps"]
    s = next(x for x in d["steps"] if x["state"] == "completed")
    for k in ("planned_ready", "planned_finish", "start", "finish", "ready", "assigned", "gap_days", "components", "label", "attempts", "estimate_level"):
        assert k in s
    assert s["predicted_finish"] is None and s["gap_is_predicted"] is False
    assert abs(sum(v for k, v in d["slip_by_component"].items() if k != "other") - d["slip_days"]) < 0.05    # the parts add up to the slip


@needs_data
def test_turn_detail_of_a_turn_in_progress_adds_up_with_what_is_still_to_come(model):
    for tid, f in model.forecasts.items():
        if f.state != "in_progress":
            continue
        d = model.turn_detail(tid)
        assert "predicted_further" in d["slip_by_component"]
        assert abs(sum(v for k, v in d["slip_by_component"].items() if k != "other") - d["slip_days"]) < 0.05
        assert any(s["predicted_finish"] for s in d["steps"] if s["state"] != "completed")


@needs_data
def test_detail_keeps_cancelled_and_rework_attempts_as_history(model):
    seen_rework = seen_closed = False
    for tid in model.turns.by_id:
        for s in model.turn_detail(tid)["steps"]:
            seen_rework |= any(a["is_rework"] for a in s["attempts"])
            seen_closed |= any(a["closed"] for a in s["attempts"])
    assert seen_rework and seen_closed


@needs_data
def test_an_unknown_turn_is_not_found(model):
    with pytest.raises(TurnNotFound):
        model.turn_detail("T-NOPE")


@needs_data
def test_causes_for_a_turn_in_progress_include_the_open_steps_days_so_far(model):
    seen = False
    for tid, f in model.forecasts.items():
        if f.state == "in_progress":
            for sf in f.steps:
                if sf.basis != "actual" and sf.overrun_so_far + sf.late_start_so_far + sf.late_assignment_so_far > 1.0:
                    c = model.turn_detail(tid)["contributions"]
                    assert any(x["step"] == sf.step for x in c)
                    seen = True
    assert seen


@needs_data
def test_an_override_shows_the_managers_plan_beside_the_original_and_changes_neither_slip_nor_status(fresh):
    model = fresh

    def open_step(t):  # an unfinished step other than Final QA, or None
        return next((s["step"] for s in model.turn_detail(t)["steps"] if s["state"] != "completed" and s["step"] != "Final QA"), None)

    # The first in-progress turn with such a step: a turn whose only open step is Final QA cannot test this.
    tid = next(t for t, f in model.forecasts.items() if f.state == "in_progress" and open_step(t))
    before = model.turn_detail(tid)
    step = open_step(tid)
    new = model.as_of + timedelta(days=9)
    after = model.set_override(tid, step, new, "Vendor confirmed new date", model.as_of)
    got = next(s for s in after["steps"] if s["step"] == step)
    assert got["override_planned_finish"] == new and after["managers_plan_move_in_ready"] is not None
    assert after["slip_days"] == before["slip_days"] and after["status"] == before["status"]                 # the original plan never changes
    assert after["planned_move_in_ready"] == before["planned_move_in_ready"]
    assert got["planned_finish"] == next(s for s in before["steps"] if s["step"] == step)["planned_finish"]
    gone = model.remove_override(tid, step, model.as_of)
    assert gone["managers_plan_move_in_ready"] is None and next(s for s in gone["steps"] if s["step"] == step)["override_planned_finish"] is None
    assert len(gone["overrides"]) == 2                                                                        # history kept: the set and the removal


@needs_data
def test_overrides_on_finished_steps_and_past_dates_are_refused(fresh):
    model = fresh
    tid = next(t for t, f in model.forecasts.items() if f.state == "in_progress")
    d = model.turn_detail(tid)
    done = next(s["step"] for s in d["steps"] if s["state"] == "completed")
    with pytest.raises(OverrideConflict):
        model.set_override(tid, done, model.as_of + timedelta(days=3), "r", model.as_of)
    open_ = next(s["step"] for s in d["steps"] if s["state"] != "completed")
    with pytest.raises(InvalidOverride):
        model.set_override(tid, open_, model.as_of - timedelta(days=1), "r", model.as_of)
    assert model.overrides.entries == []


@needs_data
def test_baselines_are_listed_for_transparency(model):
    rows = model.baselines("BUCK01")
    assert len(rows) == 3 * 11 and all(r["p80_duration"] >= r["p50_duration"] for r in rows)
    assert {r["estimate_level"] for r in rows} <= {"property_bedroom_band", "property", "portfolio", "rule"}
