import os
import uuid
import json
from datetime import datetime, timezone
import io

os.environ["TESTING"] = "1"
os.environ["DATABASE_URL"] = "sqlite+aiosqlite:///./techlura.db"

from fastapi.testclient import TestClient
import pytest
from sqlalchemy import select
from main import app
from models.user import User
from models.application import Application
from models.program import Program
from models.internship_batch import InternshipBatch
from models.intern_enrollment import InternEnrollment
from core.db.session import SessionLocal

client = TestClient(app)

_tokens: dict = {}

def get_auth_headers(role: str = "admin"):
    if role in _tokens:
        return {"Authorization": f"Bearer {_tokens[role]}"}

    credentials = {
        "admin": ("admin@techlura.com", "admin123"),
        "mentor": ("mentor@techlura.com", "mentor123"),
        "intern": ("intern@techlura.com", "intern123"),
    }
    email, password = credentials.get(role, credentials["admin"])
    response = client.post(
        "/api/v1/login/access-token",
        data={"username": email, "password": password},
        headers={"Content-Type": "application/x-www-form-urlencoded"},
    )
    assert response.status_code == 200, f"Login failed for {email}: {response.text}"
    token = response.json()["data"]["access_token"]
    _tokens[role] = token
    return {"Authorization": f"Bearer {token}"}

def create_program(suffix: str = "") -> str:
    admin_headers = get_auth_headers("admin")
    res = client.post(
        "/api/v1/programs/",
        json={"title": f"Test Program {suffix or uuid.uuid4().hex[:4]}", "category": "Tech", "status": "Applications Open"},
        headers=admin_headers,
    )
    assert res.status_code == 200, res.text
    return res.json()["data"]["id"]

@pytest.mark.anyio
async def test_batch_lifecycle():
    program_id = create_program("Lifecycle")
    
    admin_headers = get_auth_headers("admin")
    batch_data = {
        "program_id": program_id,
        "batch_name": "Lifecycle Batch",
        "batch_code": f"LIFE-{uuid.uuid4().hex[:4]}",
        "max_interns": 2,
        "batch_status": "Draft"
    }
    res = client.post("/api/v1/batches/", json=batch_data, headers=admin_headers)
    assert res.status_code == 201, res.text
    batch_id = res.json()["data"]["id"]
    
    res_get = client.get(f"/api/v1/batches/{batch_id}", headers=admin_headers)
    assert res_get.status_code == 200
    assert res_get.json()["data"]["batch_name"] == "Lifecycle Batch"
    
    res_update = client.put(f"/api/v1/batches/{batch_id}", json={"batch_status": "Open"}, headers=admin_headers)
    assert res_update.status_code == 200
    assert res_update.json()["data"]["batch_status"] == "Open"
    
    res_delete = client.delete(f"/api/v1/batches/{batch_id}", headers=admin_headers)
    assert res_delete.status_code == 200

@pytest.mark.anyio
async def test_enrollment_and_capacity():
    program_id = create_program("Capacity")
    
    admin_headers = get_auth_headers("admin")
    batch_data = {
        "program_id": program_id,
        "batch_name": "Capacity Batch",
        "batch_code": f"CAP-{uuid.uuid4().hex[:4]}",
        "max_interns": 1,
        "batch_status": "Open"
    }
    res = client.post("/api/v1/batches/", json=batch_data, headers=admin_headers)
    batch_id = res.json()["data"]["id"]
    
    async with SessionLocal() as db:
        user_res = await db.execute(select(User).where(User.email == "intern@techlura.com"))
        intern_user = user_res.scalar_one()
        intern_id = str(intern_user.id)
        
        user2 = User(
            email=f"intern2_{uuid.uuid4().hex[:4]}@techlura.com",
            hashed_password="hashedpassword",
            full_name="Intern Two",
            supabase_id=f"local-mock-{uuid.uuid4()}",
            is_active=True
        )
        db.add(user2)
        await db.commit()
        intern2_id = str(user2.id)
        
    enroll_res = client.post("/api/v1/enrollments/", json={"batch_id": batch_id, "intern_id": intern_id}, headers=admin_headers)
    assert enroll_res.status_code == 201, enroll_res.text
    
    enroll_res2 = client.post("/api/v1/enrollments/", json={"batch_id": batch_id, "intern_id": intern2_id}, headers=admin_headers)
    assert enroll_res2.status_code in [400, 500]
    assert "capacity" in enroll_res2.json()["message"].lower()

@pytest.mark.anyio
async def test_csv_importer():
    program_id = create_program("CSV")
    admin_headers = get_auth_headers("admin")
    
    batch_data = {
        "program_id": program_id,
        "batch_name": "CSV Batch",
        "batch_code": f"CSV-{uuid.uuid4().hex[:4]}",
        "max_interns": 10,
        "batch_status": "Open"
    }
    res = client.post("/api/v1/batches/", json=batch_data, headers=admin_headers)
    batch_id = res.json()["data"]["id"]
    
    csv_content = "email,full_name,phone\nnew_candidate1@techlura.com,New Candidate One,1234567890\nnew_candidate2@techlura.com,New Candidate Two,9876543210\n"
    
    files = {"file": ("candidates.csv", io.BytesIO(csv_content.encode("utf-8")), "text/csv")}
    data = {"batch_id": batch_id, "mode": "create_new"}
    
    res_upload = client.post("/api/v1/enrollments/csv", data=data, files=files, headers=admin_headers)
    assert res_upload.status_code == 200, res_upload.text
    upload_data = res_upload.json()["data"]
    assert upload_data["total_imported"] == 2
    assert upload_data["enrolled_count"] == 2
    
    async with SessionLocal() as db:
        user_stmt = select(User).where(User.email == "new_candidate1@techlura.com")
        user_res = await db.execute(user_stmt)
        user_obj = user_res.scalar_one_or_none()
        assert user_obj is not None
        assert user_obj.first_login_password_change == True
        
        enroll_stmt = select(InternEnrollment).where(InternEnrollment.batch_id == uuid.UUID(batch_id), InternEnrollment.intern_id == user_obj.id)
        enroll_res = await db.execute(enroll_stmt)
        assert enroll_res.scalar_one_or_none() is not None

@pytest.mark.anyio
async def test_batch_completion_restrictions():
    program_id = create_program("Complete")
    admin_headers = get_auth_headers("admin")
    
    batch_data = {
        "program_id": program_id,
        "batch_name": "Completion Batch",
        "batch_code": f"COMP-{uuid.uuid4().hex[:4]}",
        "max_interns": 10,
        "batch_status": "Open"
    }
    res = client.post("/api/v1/batches/", json=batch_data, headers=admin_headers)
    batch_id = res.json()["data"]["id"]
    
    async with SessionLocal() as db:
        user_res = await db.execute(select(User).where(User.email == "intern@techlura.com"))
        intern_user = user_res.scalar_one()
        intern_id = str(intern_user.id)
        
    enroll_res = client.post("/api/v1/enrollments/", json={"batch_id": batch_id, "intern_id": intern_id}, headers=admin_headers)
    enrollment_id = enroll_res.json()["data"]["id"]
    
    res_complete = client.put(f"/api/v1/batches/{batch_id}", json={"batch_status": "Completed"}, headers=admin_headers)
    assert res_complete.status_code in [400, 500]
    assert "must be in Completed, Dropped, or Suspended status" in res_complete.json()["message"]
    
    res_drop = client.put(f"/api/v1/enrollments/{enrollment_id}", json={"enrollment_status": "Dropped"}, headers=admin_headers)
    assert res_drop.status_code == 200
    
    res_complete2 = client.put(f"/api/v1/batches/{batch_id}", json={"batch_status": "Completed"}, headers=admin_headers)
    assert res_complete2.status_code == 200
    assert res_complete2.json()["data"]["batch_status"] == "Completed"
