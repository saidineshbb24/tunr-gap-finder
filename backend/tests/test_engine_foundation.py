"""Slice 1 of the derivation engine: working time, step mapping, and turns from source tables."""
from datetime import date, datetime
from pathlib import Path

import pandas as pd
import pytest

from app.engine.sources import FORBIDDEN, SourceError, SourceTables, _read, load_sources
from app.engine.step_map import StepMapper
from app.engine.turns import build_turns
from app.engine.working_time import WorkingCalendar, build_calendars

ROOT = Path(__file__).resolve().parents[2]
MAPPER = StepMapper.from_file(ROOT / "backend" / "config" / "step_map.json")
D = datetime


# ---------------------------------------------------------------- working time
def cal(holidays=()):
    wk = (8.0, 17.0)
    return WorkingCalendar({0: wk, 1: wk, 2: wk, 3: wk, 4: wk, 5: (9.0, 13.0), 6: None}, set(holidays))


def test_standard_day_is_the_most_common_weekday_length():
    assert cal().standard_day == 9.0


def test_working_days_skip_weekends_and_add_up_exactly():
    c = cal()
    fri_8, mon_8 = D(2026, 12, 11, 8), D(2026, 12, 14, 8)
    # Fri 8-17 (9h) + Sat 9-13 (4h) = 13h = 1.444 standard days
    assert c.wdelta(fri_8, mon_8) == pytest.approx(13 / 9)
    mid = D(2026, 12, 12, 10)
    assert c.wdelta(fri_8, mid) + c.wdelta(mid, mon_8) == pytest.approx(c.wdelta(fri_8, mon_8))
    assert c.wdelta(mon_8, fri_8) == pytest.approx(-c.wdelta(fri_8, mon_8))


def test_holiday_counts_no_working_time():
    c = cal(holidays=[date(2026, 12, 25)])
    assert c.wdelta(D(2026, 12, 24, 17), D(2026, 12, 26, 9)) == pytest.approx(0.0)  # Christmas closed, Saturday opens at 09:00
    assert c.wdelta(D(2026, 12, 24, 17), D(2026, 12, 28, 8)) == pytest.approx(4 / 9)  # plus Saturday 09:00 to 13:00


# ---------------------------------------------------------------- step mapping (D8)
@pytest.mark.parametrize("rt,wt,step,unmapped", [
    ("Inspection", "Unit Turn Inspection - 4745LDR", "Inspection", False),
    ("Inspection", "Pre Move Out Inspection - 4745LDR", None, False),    # before move-out: not a step
    ("Inspection", "Final Move Out Inspection - 4745LDR", None, False),  # before move-out: not a step
    ("Technician Work", "Final QA Walk - 4745LDR", "Final QA", False),
    ("Technician Work", "Final Walk Through", "Final QA", False),
    ("Technician Work", "Final QA Work Order - 4745LDR", "Final QA", False),  # failed items: rework (checked separately)
    ("Technician Work", "COM Painting - 4745LDR", "Paint", False),
    ("Technician Work", "COM Flooring - 4745LDR", "Flooring", False),
    ("Technician Work", "COM Cleaning - 4745LDR", "Cleaning", False),
    ("Technician Work", "COM Pest Control - 4745LDR", "Pest Control", False),   # every work order type is its own step
    ("Technician Work", "COM Grounds - 4745LDR", "Grounds", False),
    ("Technician Work", "COM In-House Punch - 4745LDR", "In-House Punch", False),
    ("Technician Work", "COM Re-Key - 4745LDR", "Re-Key", False),
    ("Technician Work", "Preventative Maintenance - 4745LDR", "Preventative Maintenance", False),
    ("Technician Work", "Plumbing Repair", "Repairs", False),
    ("Technician Work", "Pressure Washing", "Repairs", True),            # anything unknown still falls back to Repairs, flagged
])
def test_step_mapping(rt, wt, step, unmapped):
    assert MAPPER.map(rt, wt) == (step, unmapped)


def test_only_the_final_qa_work_order_is_rework_by_name():
    assert MAPPER.is_rework("Technician Work", "Final QA Work Order - 4745LDR")
    assert not MAPPER.is_rework("Technician Work", "Final QA Walk - 4745LDR")


# ---------------------------------------------------------------- turns from source tables
def tables(appts, wo_created=None, li_created=None, sched=None):
    """Minimal in-memory source tables. Each appointment: (id, work_type, record_type, status, sched, start, end, wo, li)."""
    rows = []
    for a in appts:
        rows.append(dict(service_appointment_id=a[0], work_type=a[1], workorder_record_type=a[2], status=a[3], scheduled_start=a[4],
                         scheduled_end=a[4], actual_start=a[5], actual_end=a[6], workorder_identifier=a[7],
                         workorder_line_item_identifier=a[8], move_out_date=date(2026, 12, 2), property_code="P1", unit_hmy=1))
    sa = pd.DataFrame(rows)
    for c in ["scheduled_start", "scheduled_end", "actual_start", "actual_end"]:
        sa[c] = pd.to_datetime(sa[c])
    wo = pd.DataFrame([dict(workorder_identifier=k, created_at=pd.Timestamp(v), record_type="x", work_type="x", unit_hmy=1)
                       for k, v in (wo_created or {}).items()])
    li = pd.DataFrame([dict(workorder_line_item_identifier=k, workorder_identifier="x", status="x", created_at=pd.Timestamp(v))
                       for k, v in (li_created or {}).items()])
    com = pd.DataFrame(sched or [], columns=["service_appointment_id", "resource_id", "resource_type", "offer_status", "scheduled_at", "is_deleted"])
    com["scheduled_at"] = pd.to_datetime(com.scheduled_at)
    unit = pd.DataFrame([dict(unit_hmy=1, unit_code="U-1", number_of_bedrooms=2, neighborhood_name="N", property_code="P1")])
    res = pd.DataFrame([dict(resource_id="r1", name="Tech One", resource_type="internal"),
                        dict(resource_id="r2", name="Vendor Two", resource_type="external")])
    empty = pd.DataFrame()
    return SourceTables(property=empty, unit=unit, work_order=wo, line_item=li, appointments=sa, schedules=com, resource=res,
                        vendor=empty, hours=empty, holidays=empty, managers=empty)


def one_turn(src):
    store = build_turns(src, MAPPER)
    assert len(store.by_id) == 1
    return next(iter(store.by_id.values()))


def test_step_uses_assignment_behind_first_start_and_last_finish():
    src = tables(
        [("a1", "COM Flooring", "Technician Work", "Cannot Complete", "2026-12-09 08:00", "2026-12-09 09:00", "2026-12-10 12:00", "w", "l"),
         ("a2", "COM Flooring", "Technician Work", "Completed", "2026-12-14 08:00", "2026-12-14 09:00", "2026-12-15 12:00", "w", "l")],
        wo_created={"w": "2026-12-03 08:00"}, li_created={"l": "2026-12-03 08:00"},
        sched=[("a1", "r2", "external", "Accepted", "2026-12-08 10:00", False), ("a2", "r1", "internal", "Accepted", "2026-12-11 10:00", False)])
    s = one_turn(src).steps["Flooring"]
    assert s.state == "finished"
    assert s.assigned == D(2026, 12, 8, 10) and s.resource_name == "Vendor Two"  # the assignment behind the first start (D20)
    assert s.start == D(2026, 12, 9, 9) and s.finish == D(2026, 12, 15, 12)       # first start, last finish
    assert len(s.attempts) == 2                                                    # retries are detail rows, not new steps


def test_cancelled_appointments_are_history_not_breakdown():
    src = tables(
        [("a1", "COM Painting", "Technician Work", "Canceled", "2026-12-05 08:00", None, None, "w", "l1"),
         ("a2", "COM Painting", "Technician Work", "Completed", "2026-12-06 08:00", "2026-12-06 08:30", "2026-12-07 10:00", "w", "l2")],
        wo_created={"w": "2026-12-03 08:00"}, li_created={"l1": "2026-12-03 08:00", "l2": "2026-12-03 08:00"},
        sched=[("a1", "r2", "external", "Canceled", "2026-12-04 10:00", True), ("a2", "r1", "internal", "Accepted", "2026-12-05 10:00", False)])
    s = one_turn(src).steps["Paint"]
    assert s.state == "finished" and s.assigned == D(2026, 12, 5, 10) and s.resource_name == "Tech One"
    assert sum(a.closed for a in s.attempts) == 1


def failed_qa_tables(punch_done: bool):
    return tables(
        [("q1", "Final QA Walk", "Technician Work", "Cannot Complete", "2026-12-14 09:00", "2026-12-14 10:00", "2026-12-16 15:00", "wq", "lq"),
         ("p1", "Final QA Work Order", "Technician Work", "Completed" if punch_done else "In Progress", "2026-12-16 15:30",
          "2026-12-16 16:00", "2026-12-17 10:00" if punch_done else None, "wp", "lp")],
        wo_created={"wq": "2026-12-07 08:00", "wp": "2026-12-16 15:00"}, li_created={"lq": "2026-12-07 08:00", "lp": "2026-12-16 15:00"},
        sched=[("q1", "r1", "internal", "Accepted", "2026-12-14 09:00", False), ("p1", "r1", "internal", "Accepted", "2026-12-16 15:00", False)])


@pytest.mark.parametrize("punch_done", [False, True])
def test_failed_final_qa_without_retry_is_not_move_in_ready(punch_done):
    """D21: a Cannot Complete Final QA is a fail even with no retry booked, and later work is Final QA rework.
    Finished rework must never finish the step or set move-in ready."""
    turn = one_turn(failed_qa_tables(punch_done))
    qa = turn.steps["Final QA"]
    assert "Repairs" not in turn.steps                                  # the punch list was folded into Final QA
    assert [a.is_rework for a in qa.attempts] == [False, True]
    assert qa.state == "in_progress" and qa.failed_awaiting_retry
    assert turn.status == "in_progress" and turn.move_in_ready is None


def test_a_retry_walk_that_completes_sets_move_in_ready():
    src = failed_qa_tables(punch_done=True)
    retry = tables([("r1", "Final QA Walk", "Technician Work", "Completed", "2026-12-18 09:00", "2026-12-18 09:30", "2026-12-18 11:00", "wq", "lq")],
                   sched=[("r1", "r1", "internal", "Accepted", "2026-12-17 12:00", False)])
    src.appointments = pd.concat([src.appointments, retry.appointments], ignore_index=True)
    src.schedules = pd.concat([src.schedules, retry.schedules], ignore_index=True)
    turn = one_turn(src)
    assert turn.status == "completed" and turn.move_in_ready == D(2026, 12, 18, 11)
    assert not turn.steps["Final QA"].failed_awaiting_retry


def test_unknown_work_type_is_flagged_but_known_repairs_are_not():
    src = tables([("a1", "Pressure Washing", "Technician Work", "Completed", "2026-12-04 08:00", "2026-12-04 08:30", "2026-12-04 12:00", "w", "l")],
                 wo_created={"w": "2026-12-03 08:00"}, li_created={"l": "2026-12-03 08:00"},
                 sched=[("a1", "r1", "internal", "Accepted", "2026-12-03 09:00", False)])
    assert "unmapped_work_type" in one_turn(src).steps["Repairs"].issues
    known = tables([("a1", "Plumbing Repair", "Technician Work", "Completed", "2026-12-04 08:00", "2026-12-04 08:30", "2026-12-04 12:00", "w", "l")],
                   wo_created={"w": "2026-12-03 08:00"}, li_created={"l": "2026-12-03 08:00"},
                   sched=[("a1", "r1", "internal", "Accepted", "2026-12-03 09:00", False)])
    assert "unmapped_work_type" not in one_turn(known).steps["Repairs"].issues


def test_pending_vendor_offer_is_assigned_but_offer_pending():
    src = tables([("a1", "COM Flooring", "Technician Work", "Needs Scheduling", "2026-12-12 08:00", None, None, "w", "l")],
                 wo_created={"w": "2026-12-03 08:00"}, li_created={"l": "2026-12-03 08:00"},
                 sched=[("a1", "r2", "external", "Pending Vendor Action", "2026-12-10 09:00", False)])
    s = one_turn(src).steps["Flooring"]
    assert s.state == "not_started" and s.offer_pending and s.assigned == D(2026, 12, 10, 9)


def test_ready_time_follows_the_previous_step_present():
    src = tables(
        [("i", "Unit Turn Inspection", "Inspection", "Completed", "2026-12-02 09:00", "2026-12-02 09:00", "2026-12-03 12:00", "wi", "li"),
         ("c", "COM Cleaning", "Technician Work", "Scheduled", "2026-12-10 09:00", None, None, "wc", "lc")],
        wo_created={"wi": "2026-12-02 08:00", "wc": "2026-12-03 08:00"}, li_created={"li": "2026-12-02 08:00", "lc": "2026-12-03 08:00"})
    steps = one_turn(src).steps
    assert steps["Inspection"].ready == D(2026, 12, 2, 8)             # move-out 08:00
    assert steps["Cleaning"].ready == D(2026, 12, 3, 12)              # no Paint or Flooring: Cleaning waits for Inspection (D22)


def test_pre_move_out_inspections_are_history_not_steps():
    src = tables(
        [("pre", "Pre Move Out Inspection", "Inspection", "Completed", "2026-11-24 09:00", "2026-11-24 09:05", "2026-11-24 10:00", "w1", "l1"),
         ("fin", "Final Move Out Inspection", "Inspection", "Completed", "2026-12-01 13:00", "2026-12-01 13:05", "2026-12-01 14:00", "w2", "l2"),
         ("i", "Unit Turn Inspection", "Inspection", "Completed", "2026-12-02 09:00", "2026-12-02 09:10", "2026-12-03 12:00", "w3", "l3")],
        wo_created={"w1": "2026-11-24 08:00", "w2": "2026-12-01 08:00", "w3": "2026-12-02 08:00"},
        li_created={"l1": "2026-11-24 08:00", "l2": "2026-12-01 08:00", "l3": "2026-12-02 08:00"})
    turn = one_turn(src)
    assert list(turn.steps) == ["Inspection"]
    assert turn.steps["Inspection"].start == D(2026, 12, 2, 9, 10)  # not the pre-move-out inspection that came days earlier
    assert [a.work_type for a in turn.pre_move_out] == ["Pre Move Out Inspection", "Final Move Out Inspection"]


def test_a_unit_with_only_pre_move_out_work_has_no_turn_yet():
    src = tables([("pre", "Pre Move Out Inspection", "Inspection", "Completed", "2026-11-24 09:00", "2026-11-24 09:05", "2026-11-24 10:00", "w1", "l1")],
                 wo_created={"w1": "2026-11-24 08:00"}, li_created={"l1": "2026-11-24 08:00"})
    assert build_turns(src, MAPPER).by_id == {}


def _wo(i):  # a completed work order of one appointment, created right after the inspection
    return {f"w{i}": "2026-12-03 08:00"}, {f"l{i}": "2026-12-03 08:00"}


def test_steps_follow_the_order_they_actually_happened():
    """Between Inspection and Final QA the work happens in a varying order, one work order after another (D22)."""
    wo, li = {}, {}
    rows, sched = [], []
    spec = [("i", "Unit Turn Inspection", "Inspection", "2026-12-02 09:00", "2026-12-03 12:00"),
            ("c", "COM Cleaning", "Technician Work", "2026-12-04 08:00", "2026-12-05 12:00"),      # Cleaning first
            ("p", "COM Painting", "Technician Work", "2026-12-07 08:00", "2026-12-09 12:00"),
            ("g", "COM Grounds", "Technician Work", "2026-12-10 08:00", "2026-12-10 16:00"),
            ("f", "COM Flooring", "Technician Work", "2026-12-11 08:00", "2026-12-14 12:00"),
            ("q", "Final QA Walk", "Technician Work", "2026-12-15 08:00", "2026-12-15 11:00")]
    for k, (i, wt, rt, st, en) in enumerate(spec):
        w, l = _wo(i)
        wo.update(w); li.update(l)
        rows.append((i, wt, rt, "Completed", st, st, en, f"w{i}", f"l{i}"))
        sched.append((i, "r1", "internal", "Accepted", "2026-12-02 08:30", False))
    turn = one_turn(tables(rows, wo_created=wo, li_created=li, sched=sched))
    assert list(turn.steps) == ["Inspection", "Cleaning", "Paint", "Grounds", "Flooring", "Final QA"]
    assert turn.steps["Cleaning"].ready == D(2026, 12, 3, 12)       # waits for Inspection
    assert turn.steps["Paint"].ready == D(2026, 12, 5, 12)          # waits for the Cleaning that came before it
    assert turn.steps["Flooring"].ready == D(2026, 12, 10, 16)      # waits for Grounds
    assert turn.steps["Final QA"].ready == D(2026, 12, 14, 12)
    assert turn.move_in_ready == D(2026, 12, 15, 11)


def test_a_repairs_work_order_with_several_work_steps_is_one_step():
    wo, li = {"w": "2026-12-03 08:00"}, {"l1": "2026-12-03 08:00", "l2": "2026-12-03 08:00", "l3": "2026-12-03 08:00"}
    rows = [("a1", "Plumbing Repair", "Technician Work", "Completed", "2026-12-04 08:00", "2026-12-04 08:00", "2026-12-04 12:00", "w", "l1"),
            ("a2", "Drywall Patch", "Technician Work", "Completed", "2026-12-04 13:00", "2026-12-04 13:00", "2026-12-05 10:00", "w", "l2"),
            ("a3", "Door Hardware", "Technician Work", "Completed", "2026-12-05 10:00", "2026-12-05 10:00", "2026-12-05 15:00", "w", "l3")]
    sched = [(x[0], "r1", "internal", "Accepted", "2026-12-03 09:00", False) for x in rows]
    s_ = one_turn(tables(rows, wo_created=wo, li_created=li, sched=sched)).steps["Repairs"]
    assert s_.state == "finished" and len(s_.attempts) == 3                      # the work order is considered as a whole
    assert s_.start == D(2026, 12, 4, 8) and s_.finish == D(2026, 12, 5, 15)     # first start, last finish


def test_final_qa_work_order_never_moves_move_in_ready():
    """Failed-items work finishing after a passed walk must not change the finish, and must not finish a step by itself."""
    src = tables(
        [("q", "Final QA Walk", "Technician Work", "Completed", "2026-12-14 09:00", "2026-12-14 09:30", "2026-12-14 11:00", "wq", "lq"),
         ("f", "Final QA Work Order", "Technician Work", "Completed", "2026-12-15 09:00", "2026-12-15 09:30", "2026-12-15 16:00", "wf", "lf")],
        wo_created={"wq": "2026-12-07 08:00", "wf": "2026-12-14 12:00"}, li_created={"lq": "2026-12-07 08:00", "lf": "2026-12-14 12:00"},
        sched=[("q", "r1", "internal", "Accepted", "2026-12-13 09:00", False), ("f", "r1", "internal", "Accepted", "2026-12-14 12:00", False)])
    turn = one_turn(src)
    assert turn.move_in_ready == D(2026, 12, 14, 11)
    assert [a.is_rework for a in turn.steps["Final QA"].attempts] == [False, True]


# ---------------------------------------------------------------- the engine never reads ground truth (D2)
@pytest.mark.parametrize("table", sorted(FORBIDDEN))
def test_ground_truth_is_refused(table):
    with pytest.raises(SourceError):
        _read(Path("."), table)


def test_missing_data_dir_is_an_error_not_an_empty_model():
    with pytest.raises(SourceError):
        load_sources("/no/such/dir")


# ---------------------------------------------------------------- against the generated data (skipped if not generated)
OUT = ROOT / "out"


@pytest.mark.skipif(not (OUT / "turn_index.csv").exists(), reason="generated data not found in ./out")
def test_turns_match_the_generator_reference_index():
    store = build_turns(load_sources(OUT), MAPPER)
    ref = pd.read_csv(OUT / "turn_index.csv")  # the reference for grouping (D10); the engine itself never reads it
    assert len(store.by_id) == len(ref)
    mine = {(t.unit_hmy, t.move_out.date().isoformat()): t.status for t in store.by_id.values()}
    for r in ref.itertuples():
        want = "completed" if r.status == "completed" else "in_progress"
        assert mine[(r.unit_hmy, r.move_out_date)] == want, (r.turn_id, r.unit_hmy, r.move_out_date)


@pytest.mark.skipif(not (OUT / "turn_index.csv").exists(), reason="generated data not found in ./out")
def test_planted_failed_qa_without_retry_is_in_progress():
    store = build_turns(load_sources(OUT), MAPPER)
    hits = [t for t in store.by_id.values() if t.steps.get("Final QA") and t.steps["Final QA"].failed_awaiting_retry]
    assert hits, "the generator plants one failed Final QA with no retry booked"
    for t in hits:
        assert t.status == "in_progress" and t.move_in_ready is None
        assert any(a.is_rework for a in t.steps["Final QA"].attempts)


@pytest.mark.skipif(not (OUT / "turn_index.csv").exists(), reason="generated data not found in ./out")
def test_calendars_are_built_per_property():
    src = load_sources(OUT)
    cals = build_calendars(src.hours, src.holidays)
    assert set(cals) == set(src.property.property_code)


@pytest.mark.skipif(not (OUT / "turn_index.csv").exists(), reason="generated data not found in ./out")
def test_generated_data_has_no_unmapped_work_types():
    assert build_turns(load_sources(OUT), MAPPER).unmapped_work_types == {}


@pytest.mark.skipif(not (OUT / "turn_index.csv").exists(), reason="generated data not found in ./out")
def test_every_generated_turn_has_its_two_pre_move_out_inspections():
    store = build_turns(load_sources(OUT), MAPPER)
    assert all(len(t.pre_move_out) == 2 for t in store.by_id.values())
    assert all(t.steps["Inspection"].start > t.move_out for t in store.by_id.values() if t.steps["Inspection"].start)


@pytest.mark.skipif(not (OUT / "turn_index.csv").exists(), reason="generated data not found in ./out")
def test_generated_turns_run_strictly_one_step_after_another():
    """Each step starts after the step before it in the turn's own order, and Inspection and Final QA are first and last."""
    store = build_turns(load_sources(OUT), MAPPER)
    orders = set()
    for t in store.by_id.values():
        names = list(t.steps)
        assert names[0] == "Inspection" and names[-1] == "Final QA"
        orders.add(tuple(names))
        prev = None
        for st in t.steps.values():
            if prev is not None and prev.finish and st.start:
                assert st.start >= prev.finish, (t.turn_id, st.name)
            prev = st
    assert len(orders) > 10  # the order really does vary between turns
