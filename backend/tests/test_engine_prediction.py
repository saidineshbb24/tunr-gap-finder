"""Slice 4: open steps, predicted move-in ready, late and at risk (TRD 8.1 and 9; D12, D19)."""
import random
from datetime import datetime, timedelta
from pathlib import Path

import pytest

from app.engine.baselines import Baseline
from app.engine.loader import load_model
from app.engine.plan import Allowance, PlanStep, TurnPlan
from app.engine.prediction import forecast
from app.engine.turns import Attempt, Step, Turn
from app.engine.working_time import WorkingCalendar

ROOT = Path(__file__).resolve().parents[2]
D = datetime
WK = (8.0, 17.0)
CAL = WorkingCalendar({0: WK, 1: WK, 2: WK, 3: WK, 4: WK, 5: None, 6: None}, set())  # Mon to Fri, 9 hour day
BASE = D(2026, 12, 7, 8)  # a Monday


def inst(wd: float) -> datetime:
    return CAL.add_work(BASE, wd)


def att(i, status, sched=None, start=None, end=None, assigned=None, offer="Accepted", rework=False, sched_end=None):
    f = lambda x: None if x is None else inst(x)
    return Attempt(i, "x", status, f(sched), f(start), f(end), f(assigned), "r1", offer, is_rework=rework, scheduled_end=f(sched_end))


def step(name, attempts, finish=None, state=None):
    started = any(a.actual_start for a in attempts)
    st = state or ("finished" if finish is not None else "in_progress" if started else "not_started")
    return Step(name, attempts, state=st, finish=None if finish is None else inst(finish))


def plan_of(*specs, allowance_wd=0.0):
    """specs: (name, planned_ready, (assign, start, duration) P50s). The chain's planned finish is ready + the P50s."""
    ps = []
    for name, pr, (a, s, d) in specs:
        ps.append(PlanStep(name, inst(pr), inst(pr + a + s + d), Baseline(name, a, s, d, d, 50, "property_bedroom_band")))
    return TurnPlan("t", tuple(ps), Allowance(1.0, 20, "property_bedroom_band", allowance_wd), CAL.add_work(ps[-1].planned_finish, allowance_wd))


def turn_of(*steps):
    return Turn("t", "P1", 1, "U", "N", 2, BASE, {s.name: s for s in steps})


def fc(turn, plan, as_of_wd):
    return forecast(turn, plan, CAL, inst(as_of_wd))


def by(f, name):
    return next(s for s in f.steps if s.step == name)


# ---------------------------------------------------------------- the rules of section 9
def test_a_started_step_finishes_at_start_plus_p50_but_never_before_the_data_date():
    plan = plan_of(("Paint", 0, (0, 0, 2.0)), ("Final QA", 2, (0, 0, 1.0)))
    t = turn_of(step("Paint", [att("a", "In Progress", sched=1, start=1, assigned=0)]))
    early = fc(t, plan, as_of_wd=2.0)
    assert by(early, "Paint").predicted_finish == inst(3.0) and by(early, "Paint").basis == "in_progress"   # 1 + 2 working days
    late = fc(t, plan, as_of_wd=5.0)
    assert by(late, "Paint").predicted_finish == inst(5.0)                          # already overdue: not earlier than the data date


def test_a_booked_start_later_than_the_chain_wins():
    """S-14: booked to start on day 6, but the P50 chain says earlier: the predicted start is day 6."""
    plan = plan_of(("Flooring", 0, (0.5, 1.0, 2.0)), ("Final QA", 3.5, (0, 0, 1.0)))
    t = turn_of(step("Flooring", [att("a", "Scheduled", sched=6, assigned=0.2)]))
    f = fc(t, plan, as_of_wd=1.0)
    fl = by(f, "Flooring")
    assert fl.predicted_start == inst(6.0) and fl.basis == "booked" and fl.predicted_finish == inst(8.0)
    assert f.predicted_move_in_ready == inst(9.0)


def test_a_step_not_started_follows_the_p50_chain_from_the_step_before():
    plan = plan_of(("Paint", 0, (0, 0, 2.0)), ("Cleaning", 2, (0.5, 1.0, 1.0)), ("Final QA", 4.5, (0, 0, 1.0)))
    t = turn_of(step("Paint", [att("a", "In Progress", sched=0, start=0, assigned=0)]))
    f = fc(t, plan, as_of_wd=0.5)
    assert by(f, "Paint").predicted_finish == inst(2.0)
    c = by(f, "Cleaning")                                                         # no work order yet, but always in the plan
    assert c.basis == "chain" and c.predicted_start == inst(2.0 + 0.5 + 1.0) and c.predicted_finish == inst(4.5)
    assert f.predicted_move_in_ready == inst(5.5)


def test_nothing_is_ever_predicted_earlier_than_the_data_date_and_the_chain_never_runs_backwards():
    rnd = random.Random(3)
    for _ in range(300):
        names = ["Inspection", "Paint", "Cleaning", "Final QA"]
        plan = plan_of(*[(n, i * 2.0, (rnd.uniform(0, .5), rnd.uniform(0, 1), rnd.uniform(.3, 2.5))) for i, n in enumerate(names)])
        steps, t0 = [], 0.0
        for n in names[: rnd.randint(0, 4)]:                                      # some steps finished, one maybe running
            st = t0 + rnd.uniform(0, 1)
            en = st + rnd.uniform(.2, 3)
            steps.append(step(n, [att(n, "Completed", sched=st, start=st, end=en, assigned=t0)], finish=en)); t0 = en
        as_of = rnd.uniform(0, 12)
        f = fc(turn_of(*steps), plan, as_of)
        prev = None
        for s in f.steps:
            if s.basis != "actual":
                assert s.predicted_finish >= inst(as_of)
            if prev is not None:
                assert s.predicted_finish >= prev
            prev = s.predicted_finish


def test_asking_about_an_earlier_moment_uses_only_what_was_known_then():
    """A step that finished on day 4 is still running when asked on day 2: the future must not leak in."""
    plan = plan_of(("Paint", 0, (0, 0, 2.0)), ("Final QA", 2, (0, 0, 1.0)))
    t = turn_of(step("Paint", [att("a", "Completed", sched=0, start=0, end=4, assigned=0)], finish=4),
                step("Final QA", [att("q", "Completed", sched=4, start=4, end=5, assigned=3)], finish=5))
    then = fc(t, plan, as_of_wd=2.5)
    assert by(then, "Paint").basis == "in_progress" and by(then, "Paint").predicted_finish == inst(2.5)  # start 0 + 2, floored at as_of
    assert then.state == "in_progress"
    now = fc(t, plan, as_of_wd=6.0)
    assert now.state == "completed" and now.predicted_move_in_ready == inst(5.0)


# ---------------------------------------------------------------- open steps so far
def test_late_assignment_so_far_for_a_step_that_is_ready_but_not_assigned():
    plan = plan_of(("Paint", 0, (0.5, 1.0, 1.0)), ("Final QA", 2.5, (0, 0, 1)))
    t = turn_of(step("Paint", [att("a", "Needs Scheduling", assigned=None)]))
    f = fc(t, plan, as_of_wd=3.0)
    assert by(f, "Paint").late_assignment_so_far == pytest.approx(3.0 - 0.5, abs=1e-2)   # ready at 0, waited 3 days, 0.5 is usual


def test_a_pending_vendor_offer_is_flagged_and_its_wait_counts_as_late_start_so_far():
    """S-15: the step shows Offer pending, and the days it waits are the manager's."""
    plan = plan_of(("Flooring", 0, (0.5, 1.0, 2.0)), ("Final QA", 3.5, (0, 0, 1)))
    t = turn_of(step("Flooring", [att("a", "Needs Scheduling", assigned=0.5, offer="Pending Vendor Action")]))
    f = fc(t, plan, as_of_wd=4.0)
    fl = by(f, "Flooring")
    assert fl.offer_pending and fl.late_start_so_far == pytest.approx(4.0 - 0.5 - 1.0, abs=1e-2)


# ---------------------------------------------------------------- late, at risk, on track (D12)
def test_status_on_track_at_risk_and_late():
    plan = plan_of(("Paint", 0, (0, 0, 4.0)), ("Final QA", 4, (0, 0, 1.0)))     # planned move-in ready: day 5
    running = lambda start: turn_of(step("Paint", [att("a", "In Progress", sched=start, start=start, assigned=0)]))
    ok = fc(running(0), plan, as_of_wd=1.0)
    assert ok.status == "on_track" and not ok.late and not ok.at_risk
    risky = fc(running(3.0), plan, as_of_wd=3.5)          # started late: predicted a few days after plan, plan date not reached
    assert risky.status == "at_risk" and risky.predicted_move_in_ready.date() > plan.planned_move_in_ready.date()
    overdue = fc(running(0), plan, as_of_wd=7.0)          # the planned date has passed and the turn is still open (S-9)
    assert overdue.status == "late" and overdue.slip_wd > 0 and not overdue.at_risk


def test_a_finished_turn_is_late_by_calendar_date_not_by_hours():
    """S-16: planned Friday 12:00, ready Monday 11:00 is 0.89 working days but a later date, so late."""
    steps = [step("Final QA", [att("q", "Completed", sched=0, start=0, end=1.9, assigned=0)], finish=1.9)]
    plan = plan_of(("Final QA", 0, (0, 0, 0.5)))                                # planned finish: Monday 12:30 (day 0.5)
    f_same_day = forecast(turn_of(step("Final QA", [att("q", "Completed", sched=0, start=0, end=0.8, assigned=0)], finish=0.8)), plan, CAL, inst(9))
    assert f_same_day.slip_wd > 0 and f_same_day.late is False                  # same calendar day: not late
    f_next_day = forecast(turn_of(*steps), plan, CAL, inst(9))
    assert f_next_day.late is True


# ---------------------------------------------------------------- failed Final QA with no retry (D21, S-13)
def failed_qa(rework_open: bool):
    walk = att("q1", "Cannot Complete", sched=3, start=3, end=3.5, assigned=2)
    work = att("w1", "In Progress" if rework_open else "Completed", sched=3.6, start=3.6, end=None if rework_open else 4.0, assigned=3.5,
               rework=True, sched_end=5.0)
    return turn_of(step("Final QA", [walk, work], state="in_progress"))


def test_a_failed_final_qa_with_no_retry_stays_in_progress_and_predicts_a_retry():
    plan = plan_of(("Final QA", 3, (0.1, 0.2, 0.5)))
    f = fc(failed_qa(rework_open=False), plan, as_of_wd=4.5)
    qa = by(f, "Final QA")
    assert f.state == "in_progress" and qa.failed_awaiting_retry and qa.basis == "retry"
    assert qa.predicted_finish > inst(4.5)                                       # never ready on the strength of finished follow-up work
    assert qa.predicted_finish == CAL.add_work(inst(4.5), 0.1 + 0.2 + 0.5)       # the usual lags and duration, from the data date


def test_the_retry_waits_for_follow_up_work_still_open():
    plan = plan_of(("Final QA", 3, (0.1, 0.2, 0.5)))
    f = fc(failed_qa(rework_open=True), plan, as_of_wd=4.5)
    qa = by(f, "Final QA")
    assert qa.predicted_start >= inst(5.0)                                       # the follow-up work is booked to end at day 5


# ---------------------------------------------------------------- against the generated data
OUT = ROOT / "out"
needs_data = pytest.mark.skipif(not (OUT / "turn_index.csv").exists(), reason="generated data not found in ./out")


@pytest.fixture(scope="module")
def model():
    return load_model(OUT, ROOT / "backend" / "config" / "step_map.json")


@needs_data
def test_the_data_date_is_fixed_and_shown(model):
    assert model.as_of == D(2026, 12, 16, 17, 0)
    assert model.summary()["data_date"] == "2026-12-16T17:00:00"


@needs_data
def test_every_turn_in_progress_is_predicted_after_the_data_date_and_has_exactly_one_status(model):
    open_ = [f for f in model.forecasts.values() if f.state == "in_progress"]
    assert open_ and all(f.predicted_move_in_ready >= model.as_of for f in open_)
    assert all(f.late + f.at_risk <= 1 for f in open_)
    counts = model.summary()["in_progress"]
    assert sum(counts.values()) == len(open_)
    assert len(open_) == sum(1 for t in model.turns.by_id.values() if t.status == "in_progress")


@needs_data
def test_a_finished_turn_forecast_is_its_actual(model):
    for tid, t in model.turns.by_id.items():
        if t.status == "completed":
            f = model.forecasts[tid]
            assert f.state == "completed" and f.predicted_move_in_ready == t.move_in_ready and not f.at_risk


@needs_data
def test_the_planted_failed_qa_without_retry_is_in_progress_with_a_retry_predicted(model):
    hits = [(tid, f) for tid, f in model.forecasts.items() if any(s.failed_awaiting_retry for s in f.steps)]
    assert hits
    for tid, f in hits:
        assert f.state == "in_progress" and f.predicted_move_in_ready > model.as_of


@needs_data
def test_the_core_prediction_improves_the_further_into_the_turn_it_is_asked(model):
    bt = model.prediction_backtest
    assert bt[4]["mae_days"] > bt[8]["mae_days"] > bt[10]["mae_days"] > 0       # more is known later, so the error shrinks
    assert bt[10]["turns"] > 300
