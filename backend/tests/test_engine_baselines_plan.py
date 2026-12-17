"""Slice 2 of the derivation engine: baselines (no leakage, scope fallback) and the original plan."""
import bisect
from datetime import date, datetime, timedelta
from pathlib import Path

import pytest

from app.engine.baselines import BaselineIndex, MIN_N, bedroom_band, step_lags
from app.engine.loader import load_model
from app.engine.plan import _Ratios, build_plan, plan_step_names
from app.engine.turns import Attempt, Step, Turn, TurnStore
from app.engine.working_time import WorkingCalendar

ROOT = Path(__file__).resolve().parents[2]
SHARES = ROOT / "backend" / "config" / "reference_shares.json"
D = datetime
WK = (8.0, 17.0)
CAL = WorkingCalendar({0: WK, 1: WK, 2: WK, 3: WK, 4: WK, 5: None, 6: None}, set())  # Mon to Fri, no Saturday: one working day = 9 hours


def at(day: int, hour: float = 8) -> datetime:
    return D(2026, 1, 1) + timedelta(days=day, hours=hour)


# ---------------------------------------------------------------- working time: add and count are inverses
@pytest.mark.parametrize("wd", [0.0, 0.3, 1.0, 2.5, 7.4])
def test_add_work_is_the_inverse_of_wdelta(wd):
    start = D(2026, 12, 11, 10)  # a Friday
    assert CAL.wdelta(start, CAL.add_work(start, wd)) == pytest.approx(wd, abs=1e-3)


def test_add_work_skips_the_weekend():
    assert CAL.add_work(D(2026, 12, 11, 16), 0.5) == D(2026, 12, 14, 11, 30)  # Fri 16:00 + 4.5h = Mon 11:30


# ---------------------------------------------------------------- baselines
def finished_step(name, ready, a=0.1, s=0.2, d=1.0):
    """A finished step whose lags are given in working days (9 hour days, Mon to Fri)."""
    assigned = CAL.add_work(ready, a)
    start = CAL.add_work(assigned, s)
    return Step(name=name, attempts=[], state="finished", ready=ready, assigned=assigned, start=start, finish=CAL.add_work(start, d))


def turn(tid, prop, beds, move_out, steps, ready_extra=0.0, prev=None):
    """A finished turn: Inspection then the given steps then Final QA, each one after the other."""
    out, ready = {}, move_out
    for name, (a, s, d) in steps.items():
        out[name] = finished_step(name, ready, a, s, d)
        ready = out[name].finish
    return Turn(turn_id=tid, property_code=prop, unit_hmy=1, unit_code="U", neighborhood="N", bedrooms=beds, move_out=move_out, steps=out)


def store(turns):
    s = TurnStore({t.turn_id: t for t in turns}, {}, {}, {}, {})
    return s


STEPS_1 = {"Inspection": (0.1, 0.2, 1.0), "Final QA": (0.1, 0.2, 1.0)}


def test_step_lags_in_working_days():
    st = finished_step("Paint", D(2026, 12, 7, 8), a=0.5, s=1.0, d=2.0)
    a, s, d = step_lags(st, CAL)
    assert (round(a, 3), round(s, 3), round(d, 3)) == (0.5, 1.0, 2.0)


def test_a_zero_working_duration_step_is_left_out_of_baselines():
    st = finished_step("Paint", D(2026, 12, 7, 8), d=0.0)
    assert step_lags(st, CAL) is None


def test_baseline_never_uses_a_turn_that_finished_after_the_move_out():
    """Invariant 2: only turns move-in ready BEFORE this turn's move-out count. The future must not leak in."""
    past = [turn(f"p{i}", "P1", 2, at(i), STEPS_1) for i in range(MIN_N + 1)]            # all finish long before day 100
    future = [turn("f1", "P1", 2, at(100), {"Inspection": (0.1, 0.2, 50.0), "Final QA": (0.1, 0.2, 50.0)})]  # absurdly slow, finishes later
    idx = BaselineIndex(store(past + future), {"P1": CAL}, SHARES)
    b = idx.lookup("P1", 2, "Inspection", before=at(90), plan_steps=["Inspection", "Final QA"])
    assert b.n == MIN_N + 1 and b.p50_duration == pytest.approx(1.0, abs=0.01) and b.level == "property_bedroom_band"
    later = idx.lookup("P1", 2, "Inspection", before=at(400), plan_steps=["Inspection", "Final QA"])
    assert later.n == MIN_N + 2  # the slow turn counts only once it is history


def test_scope_falls_back_from_property_bedroom_band_to_property_to_portfolio_to_rule():
    two_bed = [turn(f"a{i}", "P1", 2, at(i), STEPS_1) for i in range(MIN_N)]
    one_bed = [turn(f"b{i}", "P1", 1, at(20 + i), STEPS_1) for i in range(3)]
    other_prop = [turn(f"c{i}", "P2", 2, at(40 + i), STEPS_1) for i in range(MIN_N)]
    cals = {"P1": CAL, "P2": CAL}
    idx = BaselineIndex(store(two_bed + one_bed + other_prop), cals, SHARES)
    plan = ["Inspection", "Final QA"]
    assert idx.lookup("P1", 2, "Inspection", at(300), plan).level == "property_bedroom_band"   # 15 two-bedroom turns at P1
    assert idx.lookup("P1", 1, "Inspection", at(300), plan).level == "property"        # only 3 one-bedroom turns: use the whole property
    assert idx.lookup("P3", 2, "Inspection", at(300), plan).level == "portfolio"       # P3 has no history: use everyone
    assert idx.lookup("P1", 2, "Inspection", at(5), plan).level == "rule"              # almost no history yet: reference shares


def test_rule_baseline_splits_the_median_turn_by_reference_shares():
    idx = BaselineIndex(store([]), {"P1": CAL}, SHARES)
    plan = ["Inspection", "Cleaning", "Final QA"]
    total = sum(idx.lookup("P1", 2, s, at(1), plan).p50_duration + idx.lookup("P1", 2, s, at(1), plan).p50_assign
                + idx.lookup("P1", 2, s, at(1), plan).p50_start for s in plan)
    assert total == pytest.approx(idx.default_turn)  # no history: the default turn length, shared out over the plan


def test_bedroom_bands():
    assert [bedroom_band(b) for b in (0, 1, 2, 3, 4)] == ["0-1", "0-1", "2", "3+", "3+"]


# ---------------------------------------------------------------- the original plan
def many_turns(n=MIN_N + 5):
    steps = {"Inspection": (0.0, 0.0, 1.0), "Paint": (0.0, 0.0, 2.0), "Cleaning": (0.0, 0.0, 1.0), "Final QA": (0.0, 0.0, 1.0)}
    return [turn(f"h{i}", "P1", 2, at(i), steps) for i in range(n)]


def test_plan_chains_the_p50s_in_working_days_from_move_out():
    idx = BaselineIndex(store(many_turns()), {"P1": CAL}, SHARES)
    t = Turn("t", "P1", 9, "U", "N", 2, at(100), steps={n: Step(n, []) for n in ("Inspection", "Paint", "Cleaning", "Final QA")})
    plan = build_plan(t, idx, CAL)
    assert [p.step for p in plan.steps] == ["Inspection", "Paint", "Cleaning", "Final QA"]
    assert plan.steps[0].planned_ready == at(100)                                  # Inspection waits for move-out
    for prev, nxt in zip(plan.steps, plan.steps[1:]):
        assert nxt.planned_ready == prev.planned_finish                            # each step waits for the one before
    assert CAL.wdelta(at(100), plan.planned_move_in_ready) == pytest.approx(5.0, abs=0.01)  # 1 + 2 + 1 + 1 working days


def test_plan_follows_the_turns_own_step_order():
    t = Turn("t", "P1", 9, "U", "N", 2, at(100), steps={n: Step(n, []) for n in ("Inspection", "Cleaning", "Paint", "Final QA")})
    assert plan_step_names(t) == ["Inspection", "Cleaning", "Paint", "Final QA"]  # Cleaning came before Paint in this turn


def test_inspection_cleaning_and_final_qa_are_in_the_plan_before_their_work_orders_exist():
    t = Turn("t", "P1", 9, "U", "N", 2, at(100), steps={"Paint": Step("Paint", [])})
    assert plan_step_names(t) == ["Inspection", "Paint", "Cleaning", "Final QA"]


def test_a_cancelled_step_stays_in_the_plan_until_the_next_step_starts():
    cancelled = Step("Paint", [Attempt("a", "COM Painting", "Canceled", None, None, None, None, None, None, closed=True)])
    nxt = Step("Cleaning", [], start=None)
    t = Turn("t", "P1", 9, "U", "N", 2, at(100), steps={"Inspection": Step("Inspection", []), "Paint": cancelled, "Cleaning": nxt,
                                                          "Final QA": Step("Final QA", [])})
    assert "Paint" in plan_step_names(t)
    nxt.start = at(103)  # the next step has started: the cancelled step leaves the plan
    assert "Paint" not in plan_step_names(t)


# ---------------------------------------------------------------- against the generated data
OUT = ROOT / "out"
needs_data = pytest.mark.skipif(not (OUT / "turn_index.csv").exists(), reason="generated data not found in ./out")


@pytest.fixture(scope="module")
def model():
    return load_model(OUT, ROOT / "backend" / "config" / "step_map.json")


@needs_data
def test_every_turn_has_a_plan_that_starts_at_move_out_and_ends_after_it(model):
    assert set(model.plans) == set(model.turns.by_id)
    for tid, p in model.plans.items():
        t = model.turns.by_id[tid]
        assert p.steps[0].step == "Inspection" and p.steps[-1].step == "Final QA"
        assert p.steps[0].planned_ready == t.move_out and p.planned_move_in_ready > t.move_out


@needs_data
def test_baselines_in_the_plan_only_use_turns_finished_before_the_move_out(model):
    """For every planned step the sample is a count of turns ready before that move-out, so it never exceeds that count."""
    ready = sorted(t.move_in_ready for t in model.turns.by_id.values() if t.move_in_ready)
    import bisect
    for tid, p in list(model.plans.items())[::7]:
        t = model.turns.by_id[tid]
        finished_before = bisect.bisect_left(ready, t.move_out)
        assert all(ps.baseline.n <= finished_before for ps in p.steps)


@needs_data
def test_the_backtest_is_reported_per_property(model):
    bt = model.backtest["BUCK01"]
    assert bt["turns"] > 300 and 0 < bt["median_abs_error_working_days"] < 6


# ---------------------------------------------------------------- the allowance on top of the chain
def test_allowance_ratio_uses_only_turns_ready_before_the_moment_asked():
    r = _Ratios([(at(1), 1.0), (at(2), 1.2), (at(3), 1.4), (at(50), 9.0)])  # the last one is in the future
    value, n = r.p67(before=at(10))
    assert n == 3 and value == pytest.approx(1.2 + 0.67 * 0.2 * 1.0, abs=0.2) and value < 2.0
    assert r.p67(before=at(100))[1] == 4  # it counts only once it is history


@needs_data
def test_the_first_turns_have_too_little_history_for_an_allowance(model):
    first = sorted(model.turns.by_id.values(), key=lambda t: t.move_out)[:5]
    assert all(model.plans[t.turn_id].allowance.level == "none" and model.plans[t.turn_id].allowance.n < 15 for t in first)


@needs_data
def test_a_real_overrun_stays_visible_against_the_unscaled_step_plan(model):
    """The allowance is turn-level, so Lakeside's slow flooring still stands out against Flooring's own P50."""
    import numpy as np
    typical, lake, other = [], [], []
    for tid, t in model.turns.by_id.items():
        st = t.steps.get("Flooring")
        if st and st.state == "finished":
            cal = model.calendars[t.property_code]
            typical.append(model.plans[tid].step("Flooring").baseline.p50_duration)
            (lake if t.neighborhood == "Lakeside" else other).append(cal.wdelta(st.start, st.finish))
    assert np.median(lake) > np.median(typical) + 0.5      # Lakeside runs clearly over the step's typical duration
    assert np.median(lake) > np.median(other) + 1.5


@needs_data
def test_planned_move_in_ready_is_the_chain_end_plus_the_allowance(model):
    for tid, p in model.plans.items():
        t = model.turns.by_id[tid]
        cal = model.calendars[t.property_code]
        assert p.allowance.factor >= 1.0 and p.allowance.working_days >= 0.0
        assert p.planned_move_in_ready == cal.add_work(p.chain_end, p.allowance.working_days)
        if p.allowance.level == "none":
            assert p.allowance.working_days == 0.0 and p.planned_move_in_ready == p.chain_end


@needs_data
def test_allowance_never_uses_a_turn_that_was_not_ready_before_the_move_out(model):
    ready = sorted(t.move_in_ready for t in model.turns.by_id.values() if t.move_in_ready)
    for tid, p in list(model.plans.items())[::5]:
        t = model.turns.by_id[tid]
        assert p.allowance.n <= bisect.bisect_left(ready, t.move_out)


@needs_data
def test_the_allowance_makes_late_a_minority_not_nearly_everything(model):
    bt = model.backtest["BUCK01"]
    assert bt["chain_only"]["late_share"] > 0.6          # the bare chain of P50s makes most turns late
    assert 0.25 < bt["late_share"] < 0.5                 # with the allowance, about a third are late
