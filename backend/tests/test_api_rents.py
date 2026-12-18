"""Rent settings and rent-priced money (decision D47): calendar-day rent, unit > type > default, the store and every error case."""
import json
from datetime import date, datetime
from pathlib import Path

import pytest
from fastapi.testclient import TestClient

from app.engine.errors import InvalidRent, RentStoreError, UnitNotFound
from app.engine.prediction import TurnForecast
from app.engine.rents import DEFAULT_MONTHLY_RENT, RentStore, UnitInfo
from app.engine.rollup import rent_days
from app.engine.working_time import WorkingCalendar
from app.main import app

OUT_EXISTS = (Path(__file__).resolve().parents[2] / "out" / "turn_index.csv").exists()
needs_data = pytest.mark.skipif(not OUT_EXISTS, reason="generated data not found in ./out")
P = "/api/v1/properties"
RANGE = {"from": "2026-09-17", "to": "2026-12-16"}
WK = (8.0, 17.0)
CAL = WorkingCalendar({0: WK, 1: WK, 2: WK, 3: WK, 4: WK, 5: None, 6: None}, {date(2026, 12, 25)})  # Mon to Fri, Christmas closed
UNITS = {"A-1": UnitInfo("A-1", "1BR", 1), "A-2": UnitInfo("A-2", "2BR", 2), "A-3": UnitInfo("A-3", "2BR", 2)}


# ------------------------------------------------------------------ calendar-day rent
def test_rent_days_count_weekends_and_holidays():
    # planned Thu 24 Dec 17:00, ready Mon 28 Dec 17:00: one working day late, four calendar days of rent
    fc = TurnForecast("t", datetime(2026, 12, 28, 17), "completed", datetime(2026, 12, 24, 17), datetime(2026, 12, 28, 17), 1.0, True, False)
    slip, ratio = rent_days(fc, datetime(2026, 12, 21, 8), CAL)
    assert CAL.wdelta(fc.planned_move_in_ready, fc.predicted_move_in_ready) == pytest.approx(1.0)
    assert slip == pytest.approx(4.0)
    # move-out Mon 21 Dec 08:00 to Mon 28 Dec 17:00: 7.375 calendar days over 5 working days (Fri is a holiday)
    assert ratio == pytest.approx(7.375 / 5)


def test_rent_days_early_turn_is_zero_and_no_calendar_ratio_is_one():
    fc = TurnForecast("t", datetime(2026, 12, 28), "completed", datetime(2026, 12, 24, 17), datetime(2026, 12, 23, 17), -1.0, False, False)
    assert rent_days(fc, datetime(2026, 12, 21, 8), CAL)[0] == 0.0
    assert rent_days(fc, datetime(2026, 12, 21, 8), None)[1] == 1.0
    same = TurnForecast("t", datetime(2026, 12, 28), "completed", datetime(2026, 12, 26), datetime(2026, 12, 26, 12), 0.0, True, False)
    assert rent_days(same, datetime(2026, 12, 26), CAL)[1] == 1.0  # a Saturday-only span has no working time: the ratio stays 1


# ------------------------------------------------------------------ the store
def test_lookup_order_unit_then_type_then_default(tmp_path):
    s = RentStore(tmp_path / "r.json")
    assert s.get("P").monthly(UNITS["A-2"]) == (DEFAULT_MONTHLY_RENT, "default")
    s.set_rents("P", 2000, {"2BR": 2400}, {"1BR", "2BR"})
    s.set_unit_rent("P", "A-2", 2600, UNITS)
    r = s.get("P")
    assert r.monthly(UNITS["A-1"]) == (2000, "default")
    assert r.monthly(UNITS["A-2"]) == (2600, "unit")
    assert r.monthly(UNITS["A-3"]) == (2400, "type")
    s.set_unit_rent("P", "A-2", None, UNITS)          # clearing a unit falls back to its type
    assert s.get("P").monthly(UNITS["A-2"]) == (2400, "type")
    s.set_rents("P", 2000, {"2BR": None}, {"1BR", "2BR"})  # clearing a type falls back to the default
    assert s.get("P").monthly(UNITS["A-2"]) == (2000, "default")


def test_saved_rents_survive_a_reload(tmp_path):
    path = tmp_path / "r.json"
    s = RentStore(path)
    s.set_rents("P", 1500, {"1BR": 1700}, {"1BR"})
    s.set_unit_rent("P", "A-3", 2100.5, UNITS)
    r = RentStore(path).get("P")
    assert (r.default_monthly, r.by_type, r.by_unit) == (1500, {"1BR": 1700}, {"A-3": 2100.5}) and r.updated_at is not None


@pytest.mark.parametrize("value", [0, -5, "1800", "abc", float("nan"), float("inf"), 100_001, True, None])
def test_bad_amounts_are_rejected(tmp_path, value):
    s = RentStore(tmp_path / "r.json")
    with pytest.raises(InvalidRent):
        s.set_rents("P", value, {}, {"1BR"})
    with pytest.raises(InvalidRent):
        s.set_rents("P", 1800, {"1BR": value if value is not None else "x"}, {"1BR"})
    assert "P" not in s.props and not (tmp_path / "r.json").exists()


def test_unknown_type_and_unit_are_rejected(tmp_path):
    s = RentStore(tmp_path / "r.json")
    with pytest.raises(InvalidRent, match="Unknown unit type 1.5BR"):
        s.set_rents("P", 1800, {"1.5BR": 1900}, {"1BR", "2BR"})
    with pytest.raises(UnitNotFound):
        s.set_unit_rent("P", "Z-9", 1900, UNITS)
    assert s.props == {}


@pytest.mark.parametrize("content", ["not json", "[]", '{"P": {"by_type": {}}}', '{"P": {"default_monthly": -1}}',
                                     '{"P": {"default_monthly": 1800, "by_unit": {"A-1": "x"}}}'])
def test_corrupt_file_is_an_error_not_a_reset(tmp_path, content):
    path = tmp_path / "r.json"
    path.write_text(content)
    with pytest.raises(RentStoreError):
        RentStore(path)
    assert path.read_text() == content


def test_failed_save_changes_nothing(tmp_path):
    blocker = tmp_path / "file"
    blocker.write_text("x")              # a file where a folder should be: the save cannot write
    s = RentStore(blocker / "r.json")
    with pytest.raises(RentStoreError):
        s.set_rents("P", 2000, {}, set())
    assert "P" not in s.props
    ok = RentStore(tmp_path / "ok.json")
    ok.set_rents("P", 2000, {}, set())
    ok.path = blocker / "r.json"
    with pytest.raises(RentStoreError):
        ok.set_unit_rent("P", "A-1", 3000, UNITS)
    assert ok.get("P").by_unit == {} and ok.get("P").default_monthly == 2000


# ------------------------------------------------------------------ the API
@pytest.fixture(scope="module")
def client():
    with TestClient(app) as c:
        yield c


@pytest.fixture
def rents(client, tmp_path):
    """A fresh rent store per test, so tests never read or write the real rents file."""
    book = app.state.model.rents
    old = book.store
    book.store = RentStore(tmp_path / "rents.json")
    yield book.store
    book.store = old


def data(r):
    body = r.json()
    assert r.status_code == 200 and body["success"] is True, body
    return body["data"]


def error(r, status):
    body = r.json()
    assert r.status_code == status and body["success"] is False and body["request_id"], body
    return body["message"]


@needs_data
def test_get_rents_lists_types_and_units(client, rents):
    d = data(client.get(f"{P}/BUCK01/rents"))
    assert d["default_monthly"] == DEFAULT_MONTHLY_RENT and d["updated_at"] is None
    assert [t["unit_type"] for t in d["types"]] == ["Studio", "1BR", "2BR", "3BR", "4BR"]
    assert sum(t["units"] for t in d["types"]) == len(d["units"]) > 0
    u = d["units"][0]
    assert u["monthly"] is None and u["effective_monthly"] == DEFAULT_MONTHLY_RENT and u["source"] == "default"


@needs_data
def test_put_rents_and_unit_rent_round_trip(client, rents):
    d = data(client.put(f"{P}/BUCK01/rents", json={"default_monthly": 2000, "by_type": {"2BR": 2400}}))
    assert d["default_monthly"] == 2000 and next(t for t in d["types"] if t["unit_type"] == "2BR")["monthly"] == 2400
    unit = next(u for u in d["units"] if u["unit_type"] == "2BR")
    assert unit["effective_monthly"] == 2400 and unit["source"] == "type"
    d = data(client.put(f"{P}/BUCK01/rents/units/{unit['unit_code']}", json={"monthly": 2550}))
    assert next(u for u in d["units"] if u["unit_code"] == unit["unit_code"])["source"] == "unit"
    d = data(client.put(f"{P}/BUCK01/rents/units/{unit['unit_code']}", json={"monthly": None}))
    assert next(u for u in d["units"] if u["unit_code"] == unit["unit_code"])["effective_monthly"] == 2400
    assert json.loads(rents.path.read_text())["BUCK01"]["by_type"] == {"2BR": 2400}


@needs_data
@pytest.mark.parametrize("method,path,body,status,text", [
    ("put", "/NOPE/rents", {"default_monthly": 1800}, 404, "Unknown property"),
    ("get", "/NOPE/rents", None, 404, "Unknown property"),
    ("put", "/NOPE/rents/units/LK-101", {"monthly": 1800}, 404, "Unknown property"),
    ("put", "/BUCK01/rents/units/ZZ-999", {"monthly": 1800}, 404, "Unknown unit ZZ-999"),
    ("put", "/BUCK01/rents", {"default_monthly": 0}, 400, "more than 0"),
    ("put", "/BUCK01/rents", {"default_monthly": -10}, 400, "more than 0"),
    ("put", "/BUCK01/rents", {"default_monthly": "abc"}, 400, "must be a number"),
    ("put", "/BUCK01/rents", {"default_monthly": 100_001}, 400, "at most"),
    ("put", "/BUCK01/rents", {}, 400, "Invalid request"),
    ("put", "/BUCK01/rents", {"default_monthly": 1800, "by_type": {"1.5BR": 1900}}, 400, "Unknown unit type 1.5BR"),
    ("put", "/BUCK01/rents", {"default_monthly": 1800, "by_type": {"2BR": 0}}, 400, "more than 0"),
    ("put", "/BUCK01/rents", {"default_monthly": 1800, "by_type": []}, 400, "Invalid request"),
    ("put", "/BUCK01/rents/units/LK-101", {"monthly": -1}, 400, "more than 0"),
])
def test_bad_rent_requests_return_the_error_envelope(client, rents, method, path, body, status, text):
    r = getattr(client, method)(P + path, **({"json": body} if body is not None else {}))
    assert text in error(r, status)
    assert rents.props == {}


@needs_data
def test_failed_save_is_a_500_and_keeps_the_old_rents(client, rents, tmp_path):
    blocker = tmp_path / "file"
    blocker.write_text("x")
    rents.path = blocker / "rents.json"
    r = client.put(f"{P}/BUCK01/rents", json={"default_monthly": 2500})
    assert "could not be saved" in error(r, 500) and r.json()["error_type"] == "RentNotSaved"
    assert data(client.get(f"{P}/BUCK01/rents"))["default_monthly"] == DEFAULT_MONTHLY_RENT


# ------------------------------------------------------------------ money priced per unit
def _late_turns(client):
    rows = data(client.get(f"{P}/BUCK01/turns", params={**RANGE, "status": "late", "size": 200}))["turns"]
    assert rows, "the demo data has late turns in range"
    return rows


@needs_data
def test_money_is_calendar_slip_times_each_units_rent(client, rents):
    m = data(client.get(f"{P}/BUCK01/money", params=RANGE))
    late = _late_turns(client)
    assert m["late_turns"] == len(late)
    assert m["rent_days"] == pytest.approx(sum(t["slip_calendar_days"] for t in late), abs=0.05)
    assert m["rent_days"] >= m["late_slip_days"]
    for t in late:
        assert t["slip_calendar_days"] >= max(0.0, t["slip_days"]) - 0.01
        assert t["rent_per_day"] == pytest.approx(DEFAULT_MONTHLY_RENT / 30)
    assert m["money_at_risk"] == pytest.approx(m["rent_days"] * DEFAULT_MONTHLY_RENT / 30, abs=0.5)
    assert m["value_of_one_day_per_year"] == pytest.approx(m["turns_per_year"] * DEFAULT_MONTHLY_RENT / 30, abs=0.5)


@needs_data
def test_a_type_rent_moves_only_that_types_money(client, rents):
    before = data(client.get(f"{P}/BUCK01/money", params=RANGE))["money_at_risk"]
    view = data(client.get(f"{P}/BUCK01/rents"))
    type_of = {u["unit_code"]: u["unit_type"] for u in view["units"]}
    two = [t for t in _late_turns(client) if type_of[t["unit_code"]] == "2BR"]
    data(client.put(f"{P}/BUCK01/rents", json={"default_monthly": DEFAULT_MONTHLY_RENT, "by_type": {"2BR": 2400}}))
    after = data(client.get(f"{P}/BUCK01/money", params=RANGE))["money_at_risk"]
    expected = sum(t["slip_calendar_days"] for t in two) * (2400 - DEFAULT_MONTHLY_RENT) / 30
    assert after - before == pytest.approx(expected, abs=1.0)


@needs_data
def test_a_unit_rent_changes_only_that_turn(client, rents):
    late = _late_turns(client)
    target = max(late, key=lambda t: t["slip_calendar_days"])
    data(client.put(f"{P}/BUCK01/rents/units/{target['unit_code']}", json={"monthly": 3000}))
    again = {t["turn_id"]: t for t in _late_turns(client)}
    for t in late:
        if t["unit_code"] == target["unit_code"]:
            assert again[t["turn_id"]]["money_at_stake"] == pytest.approx(t["slip_calendar_days"] * 100, abs=0.5)  # days are rounded to 0.01
        else:
            assert again[t["turn_id"]]["money_at_stake"] == t["money_at_stake"]
    detail = data(client.get(f"/api/v1/turns/{target['turn_id']}"))
    assert detail["rent_per_day"] == 100 and detail["slip_calendar_days"] == target["slip_calendar_days"]


@needs_data
def test_summary_money_adds_up_across_neighborhoods(client, rents):
    s = data(client.get(f"{P}/BUCK01/summary", params=RANGE))
    total = sum(c["money"] for c in s["money_by_component"])
    assert total > 0
    assert sum(n["money"] for n in s["neighborhoods"]) == pytest.approx(total, abs=0.1)
    days = sum(c["days"] for c in s["days_lost_by_component"])
    assert total >= days * DEFAULT_MONTHLY_RENT / 30 - 0.1   # calendar days are never fewer than working days


@needs_data
def test_resource_money_is_rent_days_owned_times_rent(client, rents):
    rows = data(client.get(f"{P}/BUCK01/resources", params={**RANGE, "by": "resource"}))["resources"]
    assert rows
    for r in rows:
        assert r["money_owned"] == pytest.approx(r["rent_days_owned"] * DEFAULT_MONTHLY_RENT / 30, abs=0.35)  # days rounded to 0.01
        assert r["rent_days_owned"] >= 0


@needs_data
def test_turns_sort_by_money_at_stake(client, rents):
    late = _late_turns(client)
    cheap = max(late, key=lambda t: t["slip_calendar_days"])
    data(client.put(f"{P}/BUCK01/rents/units/{cheap['unit_code']}", json={"monthly": 1}))   # the longest slip now costs almost nothing
    rows = data(client.get(f"{P}/BUCK01/turns", params={**RANGE, "status": "late", "sort": "money_desc", "size": 200}))["turns"]
    stakes = [t["money_at_stake"] for t in rows]
    assert stakes == sorted(stakes, reverse=True) and rows[0]["unit_code"] != cheap["unit_code"]
