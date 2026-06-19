import os
import uuid
from datetime import datetime, timedelta, timezone

# Set testing environment variables
os.environ["TESTING"] = "1"
os.environ["DATABASE_URL"] = "sqlite+aiosqlite:///./techlura.db"

from fastapi.testclient import TestClient
import pytest
from main import app
from core.security import get_password_hash
from sqlalchemy import select
from models.user import User
from models.role import Role
from core.db.session import SessionLocal

client = TestClient(app)

# Helper to get auth token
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
async def test_create_program_code_and_slug_generation():
    admin_headers = get_auth_headers("admin")
    
    title = f"React Testing Track {uuid.uuid4().hex[:6]}"
    payload = {
        "title": title,
        "description": "Learn frontend component testing.",
        "duration": "1 Month",
        "category": "Web Development",
        "mode": "Online",
        "price": 49.0,
        "maximum_seats": 20,
        "status": "Draft",
        "modules": [
            {
                "module_title": "Introduction to Jest",
                "module_description": "Mocking and assertion libraries basics.",
                "module_order": 0,
                "estimated_duration": "3 Days"
            }
        ]
    }
    
    response = client.post("/api/v1/programs/", json=payload, headers=admin_headers)
    assert response.status_code == 200
    data = response.json()["data"]
    assert data["code"].startswith("WEB-")
    assert data["slug"] is not None
    assert len(data["modules"]) == 1
    assert data["modules"][0]["module_title"] == "Introduction to Jest"

@pytest.mark.asyncio
async def test_program_listing_permissions():
    # Fetch programs as unauthenticated user
    pub_response = client.get("/api/v1/programs/")
    assert pub_response.status_code == 200
    pub_data = pub_response.json()["data"]["items"]
    
    # Non-privileged users should only see Applications Open or Published
    for prog in pub_data:
        assert prog["status"] in ["Applications Open", "Published"]
        
    # Fetch programs as Super Admin
    admin_headers = get_auth_headers("admin")
    admin_response = client.get("/api/v1/programs/", headers=admin_headers)
    assert admin_response.status_code == 200
    admin_data = admin_response.json()["data"]["items"]
    
    # Should be able to see Draft / Archived
    statuses = [p["status"] for p in admin_data]
    assert any(s == "Draft" for s in statuses)

@pytest.mark.asyncio
async def test_archived_program_edit_protection():
    admin_headers = get_auth_headers("admin")
    
    # Create program
    title = f"Archived Demo Track {uuid.uuid4().hex[:6]}"
    payload = {
        "title": title,
        "category": "Design",
        "status": "Draft"
    }
    response = client.post("/api/v1/programs/", json=payload, headers=admin_headers)
    prog_id = response.json()["data"]["id"]
    
    # Transition to Archived
    patch_response = client.patch(
        f"/api/v1/programs/{prog_id}/status",
        json={"status": "Archived"},
        headers=admin_headers
    )
    assert patch_response.status_code == 200
    assert patch_response.json()["data"]["status"] == "Archived"
    
    # Create a normal admin (who is not is_superuser) to test edit restriction
    async with SessionLocal() as db:
        # Check for admin role
        stmt = select(Role).where(Role.name == "admin")
        res = await db.execute(stmt)
        admin_role = res.scalar_one()
        
        test_admin_email = f"testadmin-{uuid.uuid4().hex[:6]}@techlura.com"
        test_admin = User(
            email=test_admin_email,
            hashed_password=get_password_hash("password123"),
            full_name="Regular Admin",
            is_active=True,
            is_superuser=False, # Crucial
            role_id=admin_role.id
        )
        db.add(test_admin)
        await db.commit()
        
    # Authenticate as regular admin
    login_res = client.post(
        "/api/v1/login/access-token",
        data={"username": test_admin_email, "password": "password123"},
        headers={"Content-Type": "application/x-www-form-urlencoded"}
    )
    assert login_res.status_code == 200
    reg_admin_token = login_res.json()["data"]["access_token"]
    reg_admin_headers = {"Authorization": f"Bearer {reg_admin_token}"}
    
    # Try updating Archived program as regular admin -> Should get 403 Forbidden
    update_res = client.put(
        f"/api/v1/programs/{prog_id}",
        json={"title": "Updated Title Locked"},
        headers=reg_admin_headers
    )
    assert update_res.status_code == 403
    assert "restricted to Super Admins only" in update_res.json()["message"]
    
    # Try updating Archived program as Super Admin -> Should succeed
    super_update_res = client.put(
        f"/api/v1/programs/{prog_id}",
        json={"title": "Super Admin Title Update"},
        headers=admin_headers
    )
    assert super_update_res.status_code == 200
    assert super_update_res.json()["data"]["title"] == "Super Admin Title Update"

@pytest.mark.asyncio
async def test_program_duplication():
    admin_headers = get_auth_headers("admin")
    
    # Create original program with a module
    title = f"Orig Program {uuid.uuid4().hex[:6]}"
    payload = {
        "title": title,
        "category": "AI",
        "status": "Applications Open",
        "maximum_seats": 10,
        "modules": [
            {
                "module_title": "TensorFlow Basics",
                "module_order": 0
            }
        ]
    }
    create_res = client.post("/api/v1/programs/", json=payload, headers=admin_headers)
    orig_id = create_res.json()["data"]["id"]
    orig_code = create_res.json()["data"]["code"]
    
    # Duplicate it
    dup_res = client.post(f"/api/v1/programs/{orig_id}/duplicate", headers=admin_headers)
    assert dup_res.status_code == 200
    dup_data = dup_res.json()["data"]
    
    assert dup_data["title"] == f"{title} - Copy"
    assert dup_data["status"] == "Draft"
    assert dup_data["code"] != orig_code
    assert dup_data["certificates_issued"] == 0
    assert len(dup_data["modules"]) == 1
    assert dup_data["modules"][0]["module_title"] == "TensorFlow Basics"

@pytest.mark.asyncio
async def test_application_submission_guards():
    admin_headers = get_auth_headers("admin")
    
    # 1. Create a Draft Program
    draft_title = f"Draft Guard Program {uuid.uuid4().hex[:6]}"
    payload = {
        "title": draft_title,
        "category": "Web Development",
        "status": "Draft",
        "maximum_seats": 5
    }
    create_res = client.post("/api/v1/programs/", json=payload, headers=admin_headers)
    draft_prog_id = create_res.json()["data"]["id"]
    
    # Try applying to Draft program -> Should fail
    app_payload = {
        "full_name": "Test Candidate",
        "email": f"cand-{uuid.uuid4().hex[:6]}@example.com",
        "phone": "+12223334",
        "college": "Oxford University",
        "branch": "Engineering",
        "year": "Final Year",
        "resume_url": "http://resume.pdf",
        "skills": "React",
        "why_join": "Interest",
        "declaration": True,
        "program_id": draft_prog_id
    }
    
    app_res = client.post("/api/v1/applications/", json=app_payload)
    assert app_res.status_code == 400
    assert "not currently accepting applications" in app_res.json()["message"]
    
    # 2. Transition program to "Applications Open"
    client.patch(
        f"/api/v1/programs/{draft_prog_id}/status",
        json={"status": "Applications Open"},
        headers=admin_headers
    )
    
    # Apply now -> Should succeed
    app_res2 = client.post("/api/v1/applications/", json=app_payload)
    assert app_res2.status_code in [200, 201]
    
    # 3. Test dates restriction
    past_date = (datetime.now(timezone.utc) - timedelta(days=5)).isoformat()
    client.put(
        f"/api/v1/programs/{draft_prog_id}",
        json={"closing_date": past_date},
        headers=admin_headers
    )
    
    # Apply with expired deadline -> Should fail
    app_payload["email"] = f"cand-new-{uuid.uuid4().hex[:6]}@example.com"
    app_res3 = client.post("/api/v1/applications/", json=app_payload)
    assert app_res3.status_code == 400
    assert "closed" in app_res3.json()["message"].lower()

@pytest.mark.asyncio
async def test_stats_endpoints():
    admin_headers = get_auth_headers("admin")
    
    # Global Stats
    global_res = client.get("/api/v1/programs/stats", headers=admin_headers)
    assert global_res.status_code == 200
    g_data = global_res.json()["data"]
    assert "total_programs" in g_data
    assert "active_programs" in g_data
    assert "popularity" in g_data
    
    # Create program to check single program stats
    payload = {
        "title": f"Stats Program {uuid.uuid4().hex[:6]}",
        "category": "AI",
        "status": "Applications Open"
    }
    create_res = client.post("/api/v1/programs/", json=payload, headers=admin_headers)
    prog_id = create_res.json()["data"]["id"]
    
    single_res = client.get(f"/api/v1/programs/{prog_id}/stats", headers=admin_headers)
    assert single_res.status_code == 200
    s_data = single_res.json()["data"]
    assert s_data["program_id"] == prog_id
    assert "total_applications" in s_data
    assert "seat_utilization_pct" in s_data
