from fastapi.testclient import TestClient

from app.main import app

client = TestClient(app)


def test_health_envelope():
    r = client.get("/api/v1/health", headers={"X-Request-ID": "abc12345"})
    assert r.status_code == 200
    body = r.json()
    assert body["success"] is True
    assert body["path"] == "/api/v1/health"
    assert body["request_id"] == "abc12345" == r.headers["X-Request-ID"]
    assert body["data"]["status"] == "ok"


def test_unknown_route_uses_error_envelope():
    r = client.get("/api/v1/nope")
    assert r.status_code == 404
    body = r.json()
    assert body["success"] is False and body["error_type"] == "HTTPError" and body["request_id"]
