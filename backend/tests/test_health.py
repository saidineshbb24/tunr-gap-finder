from pathlib import Path

import pandas as pd
import pytest
from fastapi.testclient import TestClient

from app.core.config import get_settings
from app.main import app

OUT_EXISTS = (Path(__file__).resolve().parents[2] / "out" / "turn_index.csv").exists()


def test_unknown_route_uses_error_envelope():
    with TestClient(app) as client:
        r = client.get("/api/v1/nope")
    assert r.status_code == 404
    body = r.json()
    assert body["success"] is False and body["error_type"] == "HTTPError" and body["request_id"]


def test_health_envelope_and_request_id():
    with TestClient(app) as client:
        r = client.get("/api/v1/health", headers={"X-Request-ID": "abc12345"})
    body = r.json()
    assert r.status_code == 200 and body["success"] is True
    assert body["path"] == "/api/v1/health" and body["request_id"] == "abc12345" == r.headers["X-Request-ID"]


@pytest.mark.skipif(not OUT_EXISTS, reason="generated data not found in ./out")
def test_health_reports_real_counts_when_data_is_loaded():
    with TestClient(app) as client:
        data = client.get("/api/v1/health").json()["data"]
    assert data["status"] == "ok" and data["data_loaded"] is True
    ref = pd.read_csv(Path(__file__).resolve().parents[2] / "out" / "turn_index.csv")  # the generator's reference for the counts
    assert data["turns"] == len(ref) and data["turns_in_progress"] == int((ref.status == "in_flight").sum())
    assert data["properties"] == ref.property_code.nunique() and data["unmapped_work_type_rows"] == 0


def test_health_surfaces_a_failed_load(monkeypatch, tmp_path):
    monkeypatch.setenv("DATA_DIR", str(tmp_path))  # an empty folder: the model cannot load
    get_settings.cache_clear()
    try:
        import app.main as main
        monkeypatch.setattr(main, "settings", get_settings())
        with TestClient(main.app) as client:
            data = client.get("/api/v1/health").json()["data"]
    finally:
        get_settings.cache_clear()
    assert data["status"] == "degraded" and data["data_loaded"] is False
    assert "missing source table" in data["load_error"]
