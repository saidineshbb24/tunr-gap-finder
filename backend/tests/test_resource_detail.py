"""One resource's own metrics behind the S4 detail panel, and the one-row-per-resource scorecard (TRD 11.5; D23, F11, F15)."""
from datetime import date, datetime
from pathlib import Path

import pytest
from fastapi.testclient import TestClient

from app.engine.queries import work_type_rows
from app.engine.rollup import Filters, ResourceJob, RollupIndex
from app.main import app

P = "P1"
F = Filters(date(2026, 1, 1), date(2026, 12, 16))
URL = "/api/v1/properties/BUCK01/resources"
RANGE = {"from": "2026-09-18", "to": "2026-12-16"}
needs_data = pytest.mark.skipif(not (Path(__file__).resolve().parents[2] / "out" / "turn_index.csv").exists(),
                                reason="generated data not found in ./out")


def job(rid="r1", step="Flooring", dur=2.0, ideal=2.0, on_time=True, a2s=0.1, hood="A", band="2", rework=False):
    return ResourceJob(rid, rid.upper(), "internal", P, step, band, date(2026, 6, 1), a2s, dur, 0.0, dur - ideal, 0.0, on_time, rework,
                       neighborhood=hood)


def index(jobs):
    return RollupIndex.from_facts([], jobs, {P: 100}, None, datetime(2026, 12, 16, 17))


def rows(jobs):
    return {r["step"]: r for r in work_type_rows(jobs)}


# ---------------------------------------------------------------- work types: ideal time and verdict
def test_ideal_time_is_the_usual_time_the_plan_was_built_on():
    r = rows([job(dur=3.0, ideal=2.0), job(dur=4.0, ideal=2.0), job(dur=5.0, ideal=2.0)])["Flooring"]
    assert (r["p50_days"], r["ideal_days"], r["diff_days"]) == (4.0, 2.0, 2.0)


def test_verdict_needs_three_jobs_and_compares_usual_with_ideal():
    r = rows([job(step="Paint", dur=1.0)] * 3 + [job(step="Flooring", dur=3.0)] * 3 + [job(step="Cleaning", dur=2.05)] * 3 + [job(step="Grounds", dur=9.0)] * 2)
    assert r["Paint"]["verdict"] == "specialised"
    assert r["Flooring"]["verdict"] == "slower"
    assert r["Cleaning"]["verdict"] == "usual"           # 0.05 days over is noise, not slower
    assert r["Grounds"]["verdict"] == "too_few_jobs"     # two jobs prove nothing, however long


def test_jobs_on_time_are_counted_per_work_type_and_the_busiest_comes_first():
    js = [job(step="Paint")] + [job(step="Flooring", on_time=i == 0) for i in range(4)]
    out = work_type_rows(js)
    assert [x["step"] for x in out] == ["Flooring", "Paint"]
    assert out[0]["jobs"] == 4 and out[0]["jobs_on_time"] == 1 and out[0]["on_time_pct"] == 0.25


def test_no_jobs_gives_no_work_types():
    assert work_type_rows([]) == []


# ---------------------------------------------------------------- the scorecard, one row per resource
def test_by_resource_gives_one_row_with_every_work_type():
    ix = index([job("a", "Paint")] * 3 + [job("a", "Flooring")] * 2 + [job("b", "Paint")])
    out = {r["resource_id"]: r for r in ix.resources(P, F, by="resource")}
    assert len(out) == 2 and out["a"]["jobs"] == 5 and out["a"]["step"] == "Paint"          # the main work type
    assert out["a"]["work_types"] == [{"step": "Paint", "jobs": 3}, {"step": "Flooring", "jobs": 2}]
    assert len(ix.resources(P, F)) == 3                                                      # the agreed per-step shape is unchanged


def test_step_median_lag_uses_the_resources_own_mix_of_work():
    ix = index([job("a", "Paint", a2s=3.0), job("b", "Paint", a2s=1.0), job("c", "Paint", a2s=1.0), job("a", "Flooring", a2s=2.0)])
    a = next(r for r in ix.resources(P, F, by="resource") if r["resource_id"] == "a")
    assert a["step_p50_assign_to_start"] == 1.5                                              # Paint 1.0 and Flooring 2.0, one job each


def test_the_neighborhood_filter_applies_to_the_scorecard():
    ix = index([job("a", hood="Lakeside")] * 2 + [job("a", hood="Other")] * 3)
    f = Filters(F.date_from, F.date_to, neighborhoods=("Lakeside",))
    assert ix.resources(P, f)[0]["jobs"] == 2


# ---------------------------------------------------------------- the endpoint, on the generated data
@pytest.fixture(scope="module")
def client():
    with TestClient(app) as c:
        yield c


def listed(client, **kw):
    return client.get(URL, params={**RANGE, "by": "resource", **kw}).json()["data"]["resources"]


@needs_data
def test_detail_agrees_with_the_scorecard_for_every_resource(client):
    rs = listed(client)
    assert rs and len({r["resource_id"] for r in rs}) == len(rs)
    for r in rs:
        d = client.get(f"{URL}/{r['resource_id']}", params=RANGE).json()["data"]
        m = d["metrics"]
        assert m["jobs_completed"] == r["jobs"] == sum(w["jobs"] for w in d["work_types"])
        assert m["jobs_on_time"] == sum(w["jobs_on_time"] for w in d["work_types"])
        assert m["on_time_pct"] == r["on_time_pct"]
        assert m["late_turns_open"] <= m["late_turns"] and m["late_turns_root_step"] <= m["late_turns"] <= m["turns"]
        assert len(d["turns"]) == m["late_turns"] + m["at_risk_turns"]


@needs_data
def test_late_and_at_risk_turns_match_the_turn_list(client):
    for r in listed(client)[:4]:
        m = client.get(f"{URL}/{r['resource_id']}", params=RANGE).json()["data"]["metrics"]
        for status, key in (("late", "late_turns"), ("at_risk", "at_risk_turns")):
            q = {**RANGE, "status": status, "resource_id": r["resource_id"], "size": 200}
            assert client.get("/api/v1/properties/BUCK01/turns", params=q).json()["pagination"]["total"] == m[key]


@needs_data
def test_summit_floors_takes_longer_on_flooring(client):
    rid = next(r["resource_id"] for r in listed(client) if r["resource_name"] == "Summit Floors")
    w = client.get(f"{URL}/{rid}", params=RANGE).json()["data"]["work_types"]
    assert [x["step"] for x in w] == ["Flooring"] and w[0]["verdict"] == "slower"


@needs_data
def test_a_resource_with_no_work_in_the_range_is_zeros_not_an_error(client):
    rid = listed(client)[0]["resource_id"]
    r = client.get(f"{URL}/{rid}", params={"from": "2020-01-01", "to": "2020-01-31"})
    d = r.json()["data"]
    assert r.status_code == 200 and d["metrics"]["jobs_completed"] == 0 and d["metrics"]["on_time_pct"] is None
    assert d["work_types"] == [] and d["turns"] == [] and d["overall"] is None


@needs_data
def test_detail_errors(client):
    rid = listed(client)[0]["resource_id"]
    r = client.get(f"{URL}/nobody")
    assert r.status_code == 404 and r.json()["success"] is False and r.json()["request_id"]
    assert client.get(f"/api/v1/properties/NOPE/resources/{rid}").status_code == 404
    assert client.get(URL, params={"by": "team"}).status_code == 400
