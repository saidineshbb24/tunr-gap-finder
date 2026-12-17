"""Turn detail and override endpoints (TRD 10, S3, D26)."""
from datetime import timedelta
from pathlib import Path

import pytest
from fastapi.testclient import TestClient

from app.engine.overrides import OverrideStore
from app.main import app

OUT = Path(__file__).resolve().parents[2] / "out"
pytestmark = pytest.mark.skipif(not (OUT / "turn_index.csv").exists(), reason="generated data not found in ./out")


@pytest.fixture(scope="module")
def client():
    with TestClient(app) as c:
        yield c


@pytest.fixture()
def tmp_store(client, tmp_path):
    old = app.state.model.overrides
    app.state.model.overrides = OverrideStore(tmp_path / "o.json")
    yield
    app.state.model.overrides = old


def open_turn(client):
    m = app.state.model
    return next(t for t, f in m.forecasts.items() if f.state == "in_progress")


def test_get_turn_detail_envelope(client):
    tid = open_turn(client)
    r = client.get(f"/api/v1/turns/{tid}")
    d = r.json()["data"]
    assert r.status_code == 200 and r.json()["success"] and d["turn_id"] == tid and d["steps"] and "as_of" in d
    assert {"slip_days", "status", "root_step", "contributions", "slip_by_component", "planned_move_in_ready"} <= set(d)
    assert {"step", "state", "gap_days", "components", "planned_finish", "attempts", "override_reason"} <= set(d["steps"][0])


def _x(days, std, value):
    """The chart's clock: working days since the first day opened (nights, weekends and holidays take no width)."""
    day, hour = value[:10], int(value[11:13]) + int(value[14:16]) / 60
    d = next((d for d in days if d["date"] == day), None)
    if d is None:
        nxt = next((d for d in days if d["date"] > day), None)
        return nxt["x"] if nxt else None
    return d["x"] + (min(max(hour, d["open"]), d["close"]) - d["open"]) / std


def test_turn_detail_working_time_axis_matches_the_engine(client):
    m = app.state.model
    tid = next(t for t, f in m.forecasts.items() if f.state == "completed")
    d = client.get(f"/api/v1/turns/{tid}").json()["data"]
    tl = d["timeline"]
    days, std = tl["days"], tl["working_day_hours"]
    assert std == 9.0 and len(days) > 10
    assert all(a["x"] < b["x"] and a["date"] < b["date"] for a, b in zip(days, days[1:]))
    cal = m.calendars[d["property_code"]]
    checked = 0
    for s in d["steps"]:
        if s["start"] and s["finish"]:
            from datetime import datetime
            a, b = datetime.fromisoformat(s["start"]), datetime.fromisoformat(s["finish"])
            assert abs((_x(days, std, s["finish"]) - _x(days, std, s["start"])) - cal.wdelta(a, b)) < 0.01
            checked += 1
    assert checked > 0
    # every moment the chart draws has a day on the axis
    assert _x(days, std, d["planned_move_in_ready"]) is not None and _x(days, std, d["predicted_move_in_ready"]) is not None


def test_unknown_turn_is_404_with_request_id(client):
    r = client.get("/api/v1/turns/T-NOPE", headers={"X-Request-ID": "req12345"})
    assert r.status_code == 404 and r.json()["error_type"] == "NotFound" and r.json()["request_id"] == "req12345"


def test_put_and_delete_override(client, tmp_store):
    tid = open_turn(client)
    d = client.get(f"/api/v1/turns/{tid}").json()["data"]
    step = next(s["step"] for s in d["steps"] if s["state"] != "completed")
    new = (app.state.model.as_of + timedelta(days=9)).isoformat()
    r = client.put(f"/api/v1/turns/{tid}/steps/{step}/planned-finish", json={"planned_finish": new, "reason": "Vendor confirmed"})
    got = r.json()["data"]
    assert r.status_code == 200 and got["managers_plan_move_in_ready"] and got["slip_days"] == d["slip_days"]
    s = next(x for x in got["steps"] if x["step"] == step)
    assert s["override_planned_finish"] and s["override_reason"] == "Vendor confirmed"
    r = client.delete(f"/api/v1/turns/{tid}/steps/{step}/planned-finish")
    assert r.status_code == 200 and r.json()["data"]["managers_plan_move_in_ready"] is None


def test_override_errors(client, tmp_store):
    tid = open_turn(client)
    d = client.get(f"/api/v1/turns/{tid}").json()["data"]
    done = next(s["step"] for s in d["steps"] if s["state"] == "completed")
    todo = next(s["step"] for s in d["steps"] if s["state"] != "completed")
    future = (app.state.model.as_of + timedelta(days=5)).isoformat()
    past = (app.state.model.as_of - timedelta(days=1)).isoformat()
    put = lambda t, s, body: client.put(f"/api/v1/turns/{t}/steps/{s}/planned-finish", json=body)
    assert put(tid, done, {"planned_finish": future, "reason": "x"}).status_code == 409
    assert put(tid, todo, {"planned_finish": past, "reason": "x"}).status_code == 400
    assert put(tid, todo, {"planned_finish": future, "reason": " "}).status_code == 400
    assert put(tid, todo, {"planned_finish": future}).status_code == 400            # missing reason: validation error
    assert put(tid, "Nope", {"planned_finish": future, "reason": "x"}).status_code == 404
    assert put("T-NOPE", todo, {"planned_finish": future, "reason": "x"}).status_code == 404


def test_a_date_with_an_offset_is_read_in_the_property_time_zone(client, tmp_store):
    tid = open_turn(client)
    step = next(s["step"] for s in client.get(f"/api/v1/turns/{tid}").json()["data"]["steps"] if s["state"] != "completed")
    r = client.put(f"/api/v1/turns/{tid}/steps/{step}/planned-finish", json={"planned_finish": "2030-01-10T23:00:00Z", "reason": "x"})
    assert r.status_code == 200
    s = next(x for x in r.json()["data"]["steps"] if x["step"] == step)
    assert s["override_planned_finish"].startswith("2030-01-10T1")                  # 23:00 UTC is mid-afternoon in the US, not 23:00


def test_a_failed_save_is_reported_not_hidden(client, tmp_path):
    old = app.state.model.overrides
    blocker = tmp_path / "f"; blocker.write_text("x")
    app.state.model.overrides = OverrideStore(blocker / "o.json")
    try:
        tid = open_turn(client)
        step = next(s["step"] for s in client.get(f"/api/v1/turns/{tid}").json()["data"]["steps"] if s["state"] != "completed")
        future = (app.state.model.as_of + timedelta(days=5)).isoformat()
        r = client.put(f"/api/v1/turns/{tid}/steps/{step}/planned-finish", json={"planned_finish": future, "reason": "x"})
        assert r.status_code == 500 and r.json()["success"] is False and r.json()["request_id"]
    finally:
        app.state.model.overrides = old


# ---------------------------------------------------------------- the turn list
def test_turn_list_envelope_and_pagination(client):
    r = client.get("/api/v1/properties/BUCK01/turns", params={"size": 5})
    b = r.json()
    assert r.status_code == 200 and b["data"]["as_of"] and len(b["data"]["turns"]) == 5
    assert b["pagination"]["size"] == 5 and b["pagination"]["has_next"] is True
    assert {"turn_id", "unit_code", "status", "open_step", "open_step_label", "primary_cause", "root_step", "slip_days"} <= set(b["data"]["turns"][0])


def test_turn_list_filters_with_repeated_params(client):
    r = client.get("/api/v1/properties/BUCK01/turns", params={"status": ["late", "at_risk"], "neighborhood": ["Lakeside"], "size": 100})
    rows = r.json()["data"]["turns"]
    assert rows and all(x["status"] in ("late", "at_risk") and x["neighborhood_name"] == "Lakeside" for x in rows)
    r = client.get("/api/v1/properties/BUCK01/turns", params={"open_only": True, "size": 100})
    assert r.json()["pagination"]["total"] == sum(1 for f in app.state.model.forecasts.values() if f.state == "in_progress")


def test_turn_list_errors(client):
    assert client.get("/api/v1/properties/NOPE/turns").status_code == 404
    assert client.get("/api/v1/properties/BUCK01/turns", params={"sort": "x"}).status_code == 400
    assert client.get("/api/v1/properties/BUCK01/turns", params={"status": "weird"}).status_code == 400
    assert client.get("/api/v1/properties/BUCK01/turns", params={"size": 500}).status_code == 400
    assert client.get("/api/v1/properties/BUCK01/turns", params={"from": "2026-12-01", "to": "2026-01-01"}).status_code == 400


# ---------------------------------------------------------------- the resource scorecard
def test_resources_scorecard(client):
    r = client.get("/api/v1/properties/BUCK01/resources")
    d = r.json()["data"]
    assert r.status_code == 200 and d["as_of"] and d["resources"]
    assert {"resource_id", "resource_name", "resource_type", "step", "jobs", "p50_assign_to_start", "p50_start_to_finish",
            "peer_p50_start_to_finish", "on_time_pct", "avg_late_start", "avg_overrun", "avg_manager_owned_days",
            "offer_acceptance_pct"} <= set(d["resources"][0])


def test_resources_filters_and_errors(client):
    ext = client.get("/api/v1/properties/BUCK01/resources", params={"resource_type": "external"}).json()["data"]["resources"]
    assert ext and all(x["resource_type"] == "external" for x in ext)
    fl = client.get("/api/v1/properties/BUCK01/resources", params={"step": "Flooring"}).json()["data"]["resources"]
    assert fl and all(x["step"] == "Flooring" for x in fl)
    assert client.get("/api/v1/properties/BUCK01/resources", params={"resource_type": "robot"}).status_code == 400
    assert client.get("/api/v1/properties/BUCK01/resources", params={"step": "Nope"}).status_code == 400
    assert client.get("/api/v1/properties/NOPE/resources").status_code == 404
