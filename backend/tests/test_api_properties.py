"""The property endpoints behind the Property dashboard (TRD 10, 11.2): shape, numbers that agree with each other, and every error case."""
from pathlib import Path

import pytest
from fastapi.testclient import TestClient

from app.core.config import get_settings
from app.main import app

OUT_EXISTS = (Path(__file__).resolve().parents[2] / "out" / "turn_index.csv").exists()
needs_data = pytest.mark.skipif(not OUT_EXISTS, reason="generated data not found in ./out")
P = "/api/v1/properties"
RANGE = {"from": "2026-09-17", "to": "2026-12-16"}


@pytest.fixture(scope="module")
def client():
    with TestClient(app) as c:
        yield c


def data(r):
    body = r.json()
    assert r.status_code == 200 and body["success"] is True, body
    return body["data"]


def error(r, status):
    body = r.json()
    assert r.status_code == status and body["success"] is False and body["request_id"], body
    return body["message"]


# ------------------------------------------------------------------ happy paths
@needs_data
def test_properties_list_names_and_data_date(client):
    d = data(client.get(P))
    assert d["as_of"].startswith("2026-12-16")
    codes = {p["property_code"]: p for p in d["properties"]}
    assert codes["BUCK01"]["name"] == "Buckley" and codes["BUCK01"]["units"] > 0


@needs_data
def test_summary_parts_agree(client):
    d = data(client.get(f"{P}/BUCK01/summary", params=RANGE))
    assert d["filters"] == {**RANGE, "basis": "move_out_date"}
    t = d["tiles"]
    assert t["late"] <= t["turns_in_range"] and t["in_progress"] <= t["turns_in_range"]
    assert isinstance(t["late_prev_range"], int) and t["late_prev_range"] >= 0
    assert "in_progress_last_week" not in t and "at_risk_prev_range" not in t  # point-in-time values the engine cannot know
    weeks = [w["week"] for w in t["trend"]]
    assert weeks == sorted(weeks) and 1 <= len(weeks) <= 8
    months = d["days_lost_by_month"]
    assert len(months) == 6 and months[-1]["month"] == "2026-12" and all(m["days"] >= 0 for m in months)
    assert all("detail" in i for i in d["insights"])


@needs_data
def test_turns_page_rows_and_tabs(client):
    r = client.get(f"{P}/BUCK01/turns", params={**RANGE, "open_only": "true", "size": 5})
    body = r.json()
    assert body["pagination"]["size"] == 5 and len(body["data"]["turns"]) <= 5
    for row in body["data"]["turns"]:
        assert 0 <= row["steps_done"] <= row["steps_total"]
        assert all(set(x) == {"resource_id", "resource_name"} for x in row["resources"])
        assert row["status"] in ("late", "at_risk", "on_track")


@needs_data
def test_turns_status_filter_matches_tile(client):
    tiles = data(client.get(f"{P}/BUCK01/summary", params=RANGE))["tiles"]
    late = client.get(f"{P}/BUCK01/turns", params={**RANGE, "status": "late", "size": 200}).json()
    assert late["pagination"]["total"] == tiles["late"]


@needs_data
def test_calendar_size_200_is_allowed(client):
    assert client.get(f"{P}/BUCK01/turns", params={"size": 200}).json()["pagination"]["size"] == 200


@needs_data
def test_money_scales_with_rent(client):
    a = data(client.get(f"{P}/BUCK01/money", params=RANGE))
    b = data(client.get(f"{P}/BUCK01/money", params={**RANGE, "rent_per_day": 120}))
    assert a["rent_per_day"] == 60 and b["late_slip_days"] == a["late_slip_days"]
    assert b["money_at_risk"] == pytest.approx(a["money_at_risk"] * 2, abs=0.02)


@needs_data
def test_empty_range_is_not_an_error(client):
    t = data(client.get(f"{P}/BUCK01/summary", params={"from": "2020-01-01", "to": "2020-01-31"}))["tiles"]
    assert t["turns_in_range"] == 0 and t["late_pct"] is None and t["avg_slip_days"] is None


# ------------------------------------------------------------------ errors
@needs_data
@pytest.mark.parametrize("path,params,status,text", [
    ("/NOPE/summary", {}, 404, "Unknown property"),
    ("/NOPE/turns", {}, 404, "Unknown property"),
    ("/NOPE/money", {}, 404, "Unknown property"),
    ("/BUCK01/summary", {"from": "2026-12-10", "to": "2026-01-01"}, 400, "from must not be after to"),
    ("/BUCK01/summary", {"from": "yesterday"}, 400, "must be a date"),
    ("/BUCK01/summary", {"step": "Gardening"}, 400, "Unknown step"),
    ("/BUCK01/turns", {"status": "lost"}, 400, "Unknown status"),
    ("/BUCK01/turns", {"sort": "random"}, 400, "sort must be one of"),
    ("/BUCK01/turns", {"component": "other"}, 400, "component must be one of"),
    ("/BUCK01/turns", {"size": 500}, 400, "Invalid request"),
    ("/BUCK01/turns", {"page": 0}, 400, "Invalid request"),
    ("/BUCK01/money", {"rent_per_day": 0}, 400, "positive"),
    ("/BUCK01/money", {"rent_per_day": -5}, 400, "positive"),
    ("/BUCK01/money", {"rent_per_day": "abc"}, 400, "Invalid request"),
])
def test_bad_requests_return_the_error_envelope(client, path, params, status, text):
    assert text in error(client.get(P + path, params=params), status)


def test_every_endpoint_is_503_when_the_data_did_not_load(monkeypatch, tmp_path):
    monkeypatch.setenv("DATA_DIR", str(tmp_path))  # an empty folder: the model cannot load
    get_settings.cache_clear()
    try:
        import app.main as main
        monkeypatch.setattr(main, "settings", get_settings())
        with TestClient(main.app) as c:
            for path in ("", "/BUCK01/summary", "/BUCK01/turns", "/BUCK01/money"):
                assert "not loaded" in error(c.get(P + path), 503)
    finally:
        get_settings.cache_clear()
