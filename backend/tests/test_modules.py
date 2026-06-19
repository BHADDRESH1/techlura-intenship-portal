import os
import uuid
from datetime import datetime, timedelta, timezone

# Set testing environment variables
os.environ["TESTING"] = "1"
os.environ["DATABASE_URL"] = "sqlite+aiosqlite:///./techlura.db"

from fastapi.testclient import TestClient
import pytest
from sqlalchemy import select
from main import app
from models.user import User
from models.role import Role
from models.program import Program
from models.application import Application
from core.db.session import SessionLocal

client = TestClient(app)

# Cache tokens
_tokens = {}

def get_auth_headers(role="admin"):
    if role in _tokens:
        return {"Authorization": f"Bearer {_tokens[role]}"}
    
    email = "admin@techlura.com"
    password = "admin123"
    
    if role == "mentor":
        email = "mentor@techlura.com"
        password = "mentor123"
    elif role == "intern":
        email = "intern@techlura.com"
        password = "intern123"
        
    response = client.post(
        "/api/v1/login/access-token",
        data={"username": email, "password": password},
        headers={"Content-Type": "application/x-www-form-urlencoded"}
    )
    assert response.status_code == 200, f"Login failed for {email}"
    token = response.json()["data"]["access_token"]
    _tokens[role] = token
    return {"Authorization": f"Bearer {token}"}

@pytest.mark.asyncio
async def test_modules_crud_and_reordering():
    admin_headers = get_auth_headers("admin")
    
    # 1. Create a program
    prog_payload = {
        "title": f"Module Test Program {uuid.uuid4().hex[:6]}",
        "category": "AI",
        "status": "Applications Open"
    }
    prog_res = client.post("/api/v1/programs/", json=prog_payload, headers=admin_headers)
    assert prog_res.status_code == 200
    prog_id = prog_res.json()["data"]["id"]
    
    # 2. Create Module 1
    mod1_payload = {
        "program_id": prog_id,
        "module_title": "Introduction to Neural Networks",
        "module_description": "Foundational math and linear nodes.",
        "estimated_duration": "4 Hours",
        "module_order": 1,
        "unlock_type": "immediate",
        "is_published": False
    }
    mod1_res = client.post("/api/v1/modules/", json=mod1_payload, headers=admin_headers)
    assert mod1_res.status_code == 200
    mod1_id = mod1_res.json()["data"]["id"]
    
    # 3. Create Module 2
    mod2_payload = {
        "program_id": prog_id,
        "module_title": "Backpropagation",
        "module_description": "Chain rule and gradient descent computation.",
        "estimated_duration": "6 Hours",
        "module_order": 2,
        "unlock_type": "sequential",
        "is_published": False,
        "prerequisite_module_id": mod1_id
    }
    mod2_res = client.post("/api/v1/modules/", json=mod2_payload, headers=admin_headers)
    assert mod2_res.status_code == 200
    mod2_id = mod2_res.json()["data"]["id"]
    
    # Update Module 1 (Publish it)
    update_res = client.patch(f"/api/v1/modules/{mod1_id}/publish", json={"is_published": True}, headers=admin_headers)
    assert update_res.status_code == 200
    assert update_res.json()["data"]["is_published"] is True
    
    # Bulk Reorder
    reorder_res = client.patch(
        "/api/v1/modules/reorder",
        json={
            "reorders": [
                {"id": mod1_id, "module_order": 10},
                {"id": mod2_id, "module_order": 20}
            ]
        },
        headers=admin_headers
    )
    assert reorder_res.status_code == 200
    
    # Verify order in listing
    list_res = client.get(f"/api/v1/modules/?program_id={prog_id}", headers=admin_headers)
    assert list_res.status_code == 200
    items = list_res.json()["data"]["items"]
    assert len(items) == 2
    assert items[0]["id"] == mod1_id
    assert items[0]["module_order"] == 10
    
    # Clean up / Soft delete Mod 2
    del_res = client.delete(f"/api/v1/modules/{mod2_id}", headers=admin_headers)
    assert del_res.status_code == 200
    assert del_res.json()["data"]["deleted_at"] is not None

@pytest.mark.asyncio
async def test_resources_and_progress_tracking():
    admin_headers = get_auth_headers("admin")
    intern_headers = get_auth_headers("intern")
    
    # 1. Setup enrolled program for intern
    # Find program_id of an active program
    prog_payload = {
        "title": f"Enrolled Track {uuid.uuid4().hex[:6]}",
        "category": "Web Development",
        "status": "Applications Open"
    }
    prog_res = client.post("/api/v1/programs/", json=prog_payload, headers=admin_headers)
    prog_id = prog_res.json()["data"]["id"]
    
    # Enroll intern via Applications table
    async with SessionLocal() as db:
        # Link intern user and joined application
        from models.user import User
        res_user = await db.execute(select(User).where(User.email == "intern@techlura.com"))
        intern_user = res_user.scalar_one()
        
        app_obj = Application(
            full_name="Bob Intern",
            email="intern@techlura.com",
            program_id=uuid.UUID(prog_id),
            status="Joined",
            declaration=True
        )
        db.add(app_obj)
        await db.commit()

    # 2. Create Module
    mod_payload = {
        "program_id": prog_id,
        "module_title": "React Advanced State Hooks",
        "estimated_duration": "2 Weeks",
        "unlock_type": "immediate",
        "is_published": True
    }
    mod_res = client.post("/api/v1/modules/", json=mod_payload, headers=admin_headers)
    mod_id = mod_res.json()["data"]["id"]
    
    # 3. Add Resources (PDF & Video)
    r1_payload = {
        "resource_title": "Redux Design Patterns Doc",
        "resource_category": "resource",
        "resource_type": "PDF",
        "storage_url": "https://storage/redux.pdf",
        "display_order": 0
    }
    r1_res = client.post(f"/api/v1/modules/{mod_id}/resources", json=r1_payload, headers=admin_headers)
    assert r1_res.status_code == 200
    r1_id = r1_res.json()["data"]["id"]
    
    r2_payload = {
        "resource_title": "Clean Architecture Code walkthrough",
        "resource_category": "activity",
        "resource_type": "GitHub Repository",
        "external_url": "https://github.com/techlura/redux-tutorial",
        "display_order": 1
    }
    r2_res = client.post(f"/api/v1/modules/{mod_id}/resources", json=r2_payload, headers=admin_headers)
    assert r2_res.status_code == 200
    r2_id = r2_res.json()["data"]["id"]

    # 4. Intern fetches module -> Should succeed because enrolled and published
    get_res = client.get(f"/api/v1/modules/{mod_id}", headers=intern_headers)
    assert get_res.status_code == 200
    assert len(get_res.json()["data"]["resources"]) == 2
    assert get_res.json()["data"]["is_unlocked"] is True
    assert get_res.json()["data"]["completion_status"] == "Not Started"
    
    # 5. Intern updates progress on Resource 1 to Completed
    progress_res = client.post(
        f"/api/v1/modules/resources/{r1_id}/progress",
        json={"status": "Completed"},
        headers=intern_headers
    )
    assert progress_res.status_code == 200
    assert progress_res.json()["data"]["status"] == "Completed"
    
    # Fetch module again -> Completion should be "In Progress" because Resource 2 is not completed
    get_res2 = client.get(f"/api/v1/modules/{mod_id}", headers=intern_headers)
    assert get_res2.json()["data"]["completion_status"] == "In Progress"

    # Intern updates progress on Resource 2 to Completed
    progress_res2 = client.post(
        f"/api/v1/modules/resources/{r2_id}/progress",
        json={"status": "Completed"},
        headers=intern_headers
    )
    assert progress_res2.status_code == 200

    # Fetch module again -> Completion should be "Completed"
    get_res3 = client.get(f"/api/v1/modules/{mod_id}", headers=intern_headers)
    assert get_res3.json()["data"]["completion_status"] == "Completed"

@pytest.mark.asyncio
async def test_unlock_logic_date_and_sequential():
    admin_headers = get_auth_headers("admin")
    intern_headers = get_auth_headers("intern")
    
    # 1. Create a program
    prog_payload = {
        "title": f"Unlock Lock Track {uuid.uuid4().hex[:6]}",
        "category": "Python",
        "status": "Applications Open"
    }
    prog_res = client.post("/api/v1/programs/", json=prog_payload, headers=admin_headers)
    prog_id = prog_res.json()["data"]["id"]
    
    # Enroll intern
    async with SessionLocal() as db:
        app_obj = Application(
            full_name="Bob Intern",
            email="intern@techlura.com",
            program_id=uuid.UUID(prog_id),
            status="Joined",
            declaration=True
        )
        db.add(app_obj)
        await db.commit()
        
    # 2. Date Locked Module (Tomorrow)
    tomorrow = (datetime.now(timezone.utc) + timedelta(days=1)).isoformat()
    mod_date_payload = {
        "program_id": prog_id,
        "module_title": "Future Python Tricks",
        "unlock_type": "date_based",
        "unlock_date": tomorrow,
        "is_published": True
    }
    mod_date_res = client.post("/api/v1/modules/", json=mod_date_payload, headers=admin_headers)
    mod_date_id = mod_date_res.json()["data"]["id"]
    
    # Try fetching as intern -> Should fail/be locked
    get_res = client.get(f"/api/v1/modules/{mod_date_id}", headers=intern_headers)
    assert get_res.status_code == 403
    assert "currently locked" in get_res.json()["message"]

    # 3. Sequential Locked Module (Dependent on Module 1)
    mod1_payload = {
        "program_id": prog_id,
        "module_title": "Seq Module 1",
        "unlock_type": "immediate",
        "is_published": True
    }
    mod1_res = client.post("/api/v1/modules/", json=mod1_payload, headers=admin_headers)
    mod1_id = mod1_res.json()["data"]["id"]
    
    # Add a resource to Mod 1
    r_res = client.post(
        f"/api/v1/modules/{mod1_id}/resources",
        json={"resource_title": "Req Doc", "resource_type": "PDF", "display_order": 0},
        headers=admin_headers
    )
    r_id = r_res.json()["data"]["id"]
    
    mod2_payload = {
        "program_id": prog_id,
        "module_title": "Seq Module 2",
        "unlock_type": "sequential",
        "prerequisite_module_id": mod1_id,
        "is_published": True
    }
    mod2_res = client.post("/api/v1/modules/", json=mod2_payload, headers=admin_headers)
    mod2_id = mod2_res.json()["data"]["id"]
    
    # Fetch Mod 2 as intern -> Should get locked since Mod 1 is not completed
    get_res_seq = client.get(f"/api/v1/modules/{mod2_id}", headers=intern_headers)
    assert get_res_seq.status_code == 403
    
    # Complete Resource in Mod 1
    client.post(f"/api/v1/modules/resources/{r_id}/progress", json={"status": "Completed"}, headers=intern_headers)
    
    # Fetch Mod 2 again -> Should now succeed
    get_res_seq2 = client.get(f"/api/v1/modules/{mod2_id}", headers=intern_headers)
    assert get_res_seq2.status_code == 200
    assert get_res_seq2.json()["data"]["is_unlocked"] is True

@pytest.mark.asyncio
async def test_analytics_endpoint():
    admin_headers = get_auth_headers("admin")
    
    # Create program & module
    prog_payload = {
        "title": f"Analytics Test {uuid.uuid4().hex[:6]}",
        "category": "Design",
        "status": "Applications Open"
    }
    prog_res = client.post("/api/v1/programs/", json=prog_payload, headers=admin_headers)
    prog_id = prog_res.json()["data"]["id"]
    
    mod_payload = {
        "program_id": prog_id,
        "module_title": "Typography Layout",
        "unlock_type": "immediate",
        "is_published": True
    }
    mod_res = client.post("/api/v1/modules/", json=mod_payload, headers=admin_headers)
    mod_id = mod_res.json()["data"]["id"]
    
    # Fetch analytics
    an_res = client.get(f"/api/v1/modules/{mod_id}/analytics", headers=admin_headers)
    assert an_res.status_code == 200
    an_data = an_res.json()["data"]
    assert "views" in an_data
    assert "completion_pct" in an_data
    assert "avg_completion_time_hours" in an_data
