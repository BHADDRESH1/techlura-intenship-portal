import os
os.environ["TESTING"] = "1"
os.environ["DATABASE_URL"] = "sqlite+aiosqlite:///./techlura.db"

from fastapi.testclient import TestClient
from main import app

client = TestClient(app)

def test_health_check():
    response = client.get("/api/v1/health")
    assert response.status_code == 200
    body = response.json()
    assert body["success"] is True
    assert body["message"] == "API server is healthy"
    assert body["data"]["status"] == "ok"
    # environment field is included since we added it
    assert "environment" in body["data"]

def test_root_route():
    response = client.get("/")
    assert response.status_code == 200
    body = response.json()
    assert body["service"] == "TECHLURA Internship Management Portal API"
    assert body["status"] == "running"
    assert "/api/v1/health" in body["health"]
    assert "/api/docs" in body["docs"]


