"""Slice 3: the days-lost breakdown and slip. The TRD's worked example is the first test (section 8.3)."""
import random
from datetime import datetime
from pathlib import Path

import numpy as np
import pytest

from app.engine.baselines import Baseline
from app.engine.breakdown import EPS, breakdown_turn
from app.engine.loader import load_model
from app.engine.plan import Allowance, PlanStep, TurnPlan
from app.engine.turns import Step, Turn
from app.engine.working_time import WorkingCalendar

ROOT = Path(__file__).resolve().parents[2]
D = datetime
WK = (8.0, 17.0)
CAL = WorkingCalendar({0: WK, 1: WK, 2: WK, 3: WK, 4: WK, 5: None, 6: None}, set())  # Mon to Fri, 9 hour working day
BASE = D(2026, 12, 7, 8)  # a Monday, 08:00


def inst(wd: float) -> datetime:
    """The moment `wd` working days after BASE."""
    return CAL.add_work(BASE, wd)


def step(name, ready, assigned, start, finish):
    return Step(name=name, attempts=[], state="finished", ready=inst(ready), assigned=inst(assigned), start=inst(start), finish=inst(finish),
                resource_name=f"{name} crew", resource_type="internal")


def plan_step(name, planned_ready, p50, level="property_bedroom_band"):
    """`p50` = (assignment lag, start lag, duration) in working days; the planned finish is the chain's."""
    a, s, d = p50
    return PlanStep(name, inst(planned_ready), inst(planned_ready + a + s + d), Baseline(name, a, s, d, d, 50, level))


def make(steps: list[Step], plan_steps: list[PlanStep], allowance_wd: float = 0.0):
    turn = Turn("t", "P1", 1, "U", "N", 2, BASE, {s.name: s for s in steps})
    end = plan_steps[-1].planned_finish
    plan = TurnPlan("t", tuple(plan_steps), Allowance(1.0, 20, "property_bedroom_band", allowance_wd), CAL.add_work(end, allowance_wd))
    return breakdown_turn(turn, plan, CAL), turn, plan


def by(tb, name):
    return next(x for x in tb.steps if x.step == name)


# ---------------------------------------------------------------- the TRD worked example (8.3)
def worked_example():
    # Paint should finish at day 10 and finishes at day 12: 2 days late (its own overrun). Cleaning is assigned half a day after it can
    # start, starts 2 days after that, and takes its normal 1 day. P50s for Cleaning: assignment 0.5, start 1.0, duration 1.0.
    paint = step("Paint", 0, 0, 0, 12)        # ready and started on time, but takes 12 days against its usual 10
    cleaning = step("Cleaning", 12, 12.5, 14.5, 15.5)
    return make([paint, cleaning], [plan_step("Paint", 0, (0, 0, 10)), plan_step("Cleaning", 10, (0.5, 1.0, 1.0))])


def test_worked_example_cleaning_three_days_late():
    tb, *_ = worked_example()
    c = by(tb, "Cleaning")
    assert c.carried_over == pytest.approx(2.0, abs=1e-3)
    assert c.late_assignment == pytest.approx(0.0, abs=1e-3)
    assert c.late_start == pytest.approx(1.0, abs=1e-3)
    assert c.overrun == pytest.approx(0.0, abs=1e-3)
    assert c.gap == pytest.approx(3.0, abs=1e-3) and abs(c.other) < 1e-3          # 2 + 0 + 1 + 0 = 3, nothing left over
    assert c.primary_cause == "late_start" and c.root_step == "Paint"             # the largest own cause; where the carried days began


def test_faster_than_usual_is_recovered_days_that_absorb_carried_over():
    paint = step("Paint", 0, 0, 0, 12)
    cleaning = step("Cleaning", 12, 12.5, 14.5, 15.0)   # 0.5 day faster than the usual 1 day
    tb, *_ = make([paint, cleaning], [plan_step("Paint", 0, (0, 0, 10)), plan_step("Cleaning", 10, (0.5, 1.0, 1.0))])
    c = by(tb, "Cleaning")
    assert c.overrun == pytest.approx(-0.5, abs=1e-3) and c.gap == pytest.approx(2.5, abs=1e-3)
    assert c.days_lost == pytest.approx(1.0, abs=1e-3)                            # only the positive own days count (D24)


def test_assigned_before_the_step_could_start_is_zero_late_assignment_not_negative():
    """S-7: the wait shows up in late start; late assignment is never negative."""
    s = step("Paint", 3, 1, 4, 5)   # assigned at day 1, ready at day 3
    tb, *_ = make([s], [plan_step("Paint", 3, (0.5, 0.5, 1.0))])
    p = by(tb, "Paint")
    assert p.assign_lag == pytest.approx(0.0) and p.late_assignment == pytest.approx(-0.5, abs=1e-3)  # 0 lag against a 0.5 usual lag
    assert p.start_lag == pytest.approx(1.0, abs=1e-3)                                               # measured from when it could start


def test_primary_cause_names():
    on_time = make([step("Paint", 0, 0.5, 1.5, 2.5)], [plan_step("Paint", 0, (0.5, 1.0, 1.0))])[0]
    assert by(on_time, "Paint").primary_cause == "on_time"
    carried = make([step("Paint", 2, 2.5, 3.5, 4.5)], [plan_step("Paint", 0, (0.5, 1.0, 1.0))])[0]
    assert by(carried, "Paint").carried_over == pytest.approx(2.0, abs=1e-3) and by(carried, "Paint").primary_cause == "carried_over_only"


def test_root_step_is_the_largest_own_contribution_and_the_earliest_wins_a_tie():
    a = step("Inspection", 0, 0, 0, 3)      # lost 2 days of its own (usual 1)
    b = step("Paint", 3, 3, 3, 6)           # lost 2 days of its own (usual 1)
    c = step("Cleaning", 6, 6, 6, 7)        # on its usual 1 day, carrying 4
    tb, *_ = make([a, b, c], [plan_step("Inspection", 0, (0, 0, 1)), plan_step("Paint", 1, (0, 0, 1)), plan_step("Cleaning", 2, (0, 0, 1))])
    assert by(tb, "Cleaning").carried_over == pytest.approx(4.0, abs=1e-3)
    assert by(tb, "Cleaning").root_step == "Inspection"                         # a tie at 2.0 each: the earliest step
    assert by(tb, "Paint").root_step == "Inspection"


# ---------------------------------------------------------------- a cause is named only above two hours (D43)
def test_a_loss_of_two_hours_or_less_is_not_named_as_a_cause_but_still_counts_as_days_lost():
    plan = [plan_step("Paint", 0, (0, 0, 1.0))]
    small = make([step("Paint", 0, 0, 0, 1.15)], plan)[0]          # 0.15 working days = 1.35 hours late
    p = by(small, "Paint")
    assert p.primary_cause == "on_time"                            # under 2 hours: no cause
    assert p.days_lost == pytest.approx(0.15, abs=1e-3)            # but the loss still counts in the days-lost totals
    large = make([step("Paint", 0, 0, 0, 1.3)], plan)[0]           # 0.3 working days = 2.7 hours late
    assert by(large, "Paint").primary_cause == "overrun"


def test_the_threshold_is_two_hours_of_this_propertys_working_day():
    plan = [plan_step("Paint", 0, (0, 0, 1.0))]
    day8 = WorkingCalendar({d: (8.0, 16.0) for d in range(5)} | {5: None, 6: None}, set())   # an 8 hour day: 2 hours = 0.25 working days
    from app.engine.breakdown import cause_threshold
    assert cause_threshold(CAL) == pytest.approx(2 / 9) and cause_threshold(day8) == pytest.approx(0.25)


def test_carried_over_under_two_hours_is_not_carried_over_only():
    tiny = make([step("Paint", 0.15, 0.15, 0.15, 1.15)], [plan_step("Paint", 0, (0, 0, 1.0))])[0]   # ready 1.35 hours late, then on its usual time
    assert by(tiny, "Paint").primary_cause == "on_time"
    real = make([step("Paint", 0.5, 0.5, 0.5, 1.5)], [plan_step("Paint", 0, (0, 0, 1.0))])[0]       # 4.5 hours late
    assert by(real, "Paint").primary_cause == "carried_over_only"


def test_the_root_step_must_have_lost_more_than_two_hours():
    a = step("Inspection", 0, 0, 0, 1.15)    # 1.35 hours lost: below the threshold, not a root
    b = step("Cleaning", 1.15, 1.15, 1.15, 2.15)
    tb, *_ = make([a, b], [plan_step("Inspection", 0, (0, 0, 1)), plan_step("Cleaning", 1, (0, 0, 1))])
    assert by(tb, "Cleaning").root_step is None and tb.root_step is None


# ---------------------------------------------------------------- the sum is exact
def test_the_four_components_add_up_to_the_gap_on_random_steps():
    rnd = random.Random(7)
    worst = 0.0
    for _ in range(500):
        t, prev, steps, plans, pr = 0.0, 0.0, [], [], 0.0
        for name in ("Inspection", "Paint", "Flooring", "Cleaning", "Final QA"):
            ready = prev
            assigned = ready + rnd.uniform(-0.5, 2.0)                     # sometimes before it could start (S-7)
            start = max(assigned, ready) + rnd.uniform(0.0, 3.0)
            finish = start + rnd.uniform(0.1, 6.0)
            p50 = (rnd.uniform(0, 0.8), rnd.uniform(0, 1.5), rnd.uniform(0.2, 4.0))
            steps.append(step(name, ready, assigned, start, finish))
            plans.append(plan_step(name, pr, p50))
            pr, prev = pr + sum(p50), finish
        tb, *_ = make(steps, plans, allowance_wd=rnd.uniform(0, 5))
        worst = max(worst, tb.max_abs_other)
        assert tb.complete and sum(tb.slip_by_component.values()) == pytest.approx(tb.slip_wd, abs=1e-3)
    assert worst < 1e-3


def test_a_planned_step_the_turn_did_not_need_is_recovered_plan_time():
    """Cleaning is always in the plan. If a turn never needed it, its plan time is recovered at the next step, and the sum still holds."""
    insp = step("Inspection", 0, 0, 0, 1)
    qa = step("Final QA", 1, 1, 1, 2)
    plans = [plan_step("Inspection", 0, (0, 0, 1)), plan_step("Cleaning", 1, (0, 0, 2)), plan_step("Final QA", 3, (0, 0, 1))]
    tb, turn, plan = make([insp, qa], plans)
    assert by(tb, "Final QA").carried_over == pytest.approx(-2.0, abs=1e-3)       # ready 2 days earlier than the plan expected
    assert tb.slip_by_component["skipped_plan"] == pytest.approx(-2.0, abs=1e-3)
    assert sum(tb.slip_by_component.values()) == pytest.approx(tb.slip_wd, abs=1e-3)


def test_late_is_judged_by_calendar_date_not_by_hours():
    insp = step("Inspection", 0, 0, 0, 1)
    qa = step("Final QA", 1, 1, 1, 1.8)         # planned for day 1.5 (Tue 12:30), done at day 1.8 (Tue 15:12): a few hours late, same date
    tb, turn, plan = make([insp, qa], [plan_step("Inspection", 0, (0, 0, 1)), plan_step("Final QA", 1, (0, 0, 0.5))])
    assert tb.slip_wd > 0 and tb.late is False                                  # later in the day, same date: not late (D12)
    qa2 = step("Final QA", 1, 1, 1, 3)
    tb2, *_ = make([insp, qa2], [plan_step("Inspection", 0, (0, 0, 1)), plan_step("Final QA", 1, (0, 0, 1))])
    assert tb2.late is True


# ---------------------------------------------------------------- against the generated data
OUT = ROOT / "out"
needs_data = pytest.mark.skipif(not (OUT / "turn_index.csv").exists(), reason="generated data not found in ./out")


@pytest.fixture(scope="module")
def model():
    return load_model(OUT, ROOT / "backend" / "config" / "step_map.json")


@needs_data
def test_every_measured_turn_adds_up_exactly(model):
    full = [b for b in model.breakdowns.values() if b.complete]
    assert len(full) > 300
    for b in full:
        assert b.max_abs_other < 1e-3
        assert sum(b.slip_by_component.values()) == pytest.approx(b.slip_wd, abs=1e-3)


@needs_data
def test_late_turns_are_a_minority(model):
    done = [b for b in model.breakdowns.values() if b.slip_wd is not None]
    assert 0.25 < sum(1 for b in done if b.late) / len(done) < 0.45


@needs_data
def test_a_turn_in_progress_has_no_slip_yet(model):
    for tid, t in model.turns.by_id.items():
        if t.status == "in_progress":
            assert model.breakdowns[tid].slip_wd is None and model.breakdowns[tid].late is None


def _mean(vals):
    return float(np.mean(vals)) if vals else 0.0


@needs_data
def test_the_planted_stories_surface_from_the_data_alone(model):
    """The engine reads no ground truth, yet it finds the planted problems in the source tables."""
    lake, other, summit, rest, dan, techs = [], [], [], [], [], []
    for tid, b in model.breakdowns.items():
        t = model.turns.by_id[tid]
        for x in b.steps:
            if not x.complete:
                continue
            if x.step == "Flooring":
                (lake if t.neighborhood == "Lakeside" else other).append(x.overrun)
                (summit if x.resource_name == "Summit Floors" else rest).append(x.late_assignment)
            if x.step == "Inspection":
                (dan if x.resource_name == "Dan Whitfield" else techs).append(x.late_start)
    assert _mean(lake) > _mean(other) + 1.5          # Lakeside flooring overruns
    assert _mean(summit) > _mean(rest) + 1.0         # Summit Floors is assigned late
    assert _mean(dan) > _mean(techs) + 1.0           # Dan Whitfield starts inspections late
