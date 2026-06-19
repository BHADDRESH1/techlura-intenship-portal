import os
import uuid
os.environ["TESTING"] = "1"
os.environ["DATABASE_URL"] = "sqlite+aiosqlite:///./techlura.db"

from fastapi.testclient import TestClient
import pytest
from main import app

client = TestClient(app)

# Cache tokens dynamically
_tokens = {}

def get_auth_headers(role="admin"):
    if role in _tokens:
        return {"Authorization": f"Bearer {_tokens[role]}"}
    
    # Map roles to their seed emails/passwords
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
    assert response.status_code == 200
    token = response.json()["data"]["access_token"]
    _tokens[role] = token
    return {"Authorization": f"Bearer {token}"}

def test_authentication_flows():
    # Verify Super Admin / Admin login returns 200
    admin_headers = get_auth_headers("admin")
    assert admin_headers["Authorization"].startswith("Bearer ")

def test_login_failures():
    # Verify incorrect passwords return 401
    response = client.post(
        "/api/v1/login/access-token",
        data={"username": "admin@techlura.com", "password": "wrongpassword"},
        headers={"Content-Type": "application/x-www-form-urlencoded"}
    )
    assert response.status_code == 401
    assert response.json()["success"] is False

def test_profile_and_rbac():
    # Verify accessing /me returns 200 with headers
    admin_headers = get_auth_headers("admin")
    response = client.get("/api/v1/users/me", headers=admin_headers)
    assert response.status_code == 200
    assert response.json()["data"]["email"] == "admin@techlura.com"
    
    # Verify accessing /me without headers returns 401
    response = client.get("/api/v1/users/me")
    assert response.status_code == 401
    
    # Verify Intern is forbidden (403) from Admin application statistics
    intern_headers = get_auth_headers("intern")
    response = client.get("/api/v1/applications/stats", headers=intern_headers)
    assert response.status_code == 403
    
    # Verify Admin has access (200) to statistics
    response = client.get("/api/v1/applications/stats", headers=admin_headers)
    assert response.status_code == 200

def test_programs_crud():
    admin_headers = get_auth_headers("admin")
    
    # 1. CREATE Program (Post request)
    new_program = {
        "title": "Cloud Architecture & DevOps",
        "description": "Learn AWS, Docker, Kubernetes, and CI/CD pipelines.",
        "duration": "3 Months",
        "category": "Web Development",
        "price": 99.0,
        "maximum_seats": 30,
        "status": "active",
        "certificate_included": True,
        "offer_letter_included": True
    }
    response = client.post("/api/v1/programs/", json=new_program, headers=admin_headers)
    assert response.status_code == 200
    res_json = response.json()
    assert res_json["success"] is True
    program_uuid = res_json["data"]["id"]
    assert program_uuid is not None

    # 2. READ Program Details (Get request)
    response = client.get(f"/api/v1/programs/{program_uuid}")
    assert response.status_code == 200
    assert response.json()["data"]["title"] == "Cloud Architecture & DevOps"

    # 3. UPDATE Program Details (Put request)
    update_data = {"price": 149.0, "maximum_seats": 40}
    response = client.put(f"/api/v1/programs/{program_uuid}", json=update_data, headers=admin_headers)
    assert response.status_code == 200
    assert response.json()["data"]["price"] == 149.0
    assert response.json()["data"]["maximum_seats"] == 40

    # 4. DELETE (Soft-Delete) Program (Delete request)
    response = client.delete(f"/api/v1/programs/{program_uuid}", headers=admin_headers)
    assert response.status_code == 200
    
    # Verify reading it now returns 404 (Excluded from query since soft-deleted)
    response = client.get(f"/api/v1/programs/{program_uuid}")
    assert response.status_code == 404

def test_attendance_endpoints():
    intern_headers = get_auth_headers("intern")
    
    # Clock in (Register check-in log)
    clock_in_data = {
        "date": "2026-06-18",
        "time": "09:00:00"
    }
    response = client.post("/api/v1/attendance/check-in", json=clock_in_data, headers=intern_headers)
    assert response.status_code in [200, 400] # 400 if already checked-in
    
    # Get attendance history
    response = client.get("/api/v1/attendance/me", headers=intern_headers)
    assert response.status_code == 200
    assert response.json()["success"] is True
    assert "items" in response.json()["data"]

def test_tasks_and_submissions_flow():
    mentor_headers = get_auth_headers("mentor")
    intern_headers = get_auth_headers("intern")

    # 1. Fetch programs to get a valid program ID
    response = client.get("/api/v1/programs/")
    assert response.status_code == 200
    program_id = response.json()["data"]["items"][0]["id"]
    
    # 2. Mentor: Create a Task Assignment
    new_task = {
        "title": "Configure Docker Production Environment",
        "description": "Write a multi-stage Dockerfile and test local builds.",
        "due_date": "2026-06-25",
        "program_id": program_id,
        "status": "active"
    }
    response = client.post("/api/v1/tasks/", json=new_task, headers=mentor_headers)
    assert response.status_code == 200
    task_id = response.json()["data"]["id"]
    
    # 3. Intern: Submit Project Work
    submission_data = {
        "task_id": task_id,
        "submission_url": "https://github.com/techlura/docker-production-sub"
    }
    response = client.post("/api/v1/tasks/submissions", json=submission_data, headers=intern_headers)
    assert response.status_code == 200
    sub_json = response.json()
    submission_id = sub_json["data"]["id"]
    
    # 4. Mentor: Grade the Deliverable Work
    grade_data = {
        "grade": "A+",
        "feedback": "Perfect multi-stage build caching optimization."
    }
    response = client.put(f"/api/v1/tasks/submissions/{submission_id}/grade", json=grade_data, headers=mentor_headers)
    assert response.status_code == 200
    assert response.json()["data"]["status"] == "Gradaded"

def test_public_certificate_lookup():
    # Lookup using valid seeded certificate verification code
    response = client.get("/api/v1/verify/FS9827B")
    assert response.status_code == 200
    res_data = response.json()
    assert res_data["success"] is True
    assert res_data["data"]["verification_code"] == "FS9827B"
    assert "Bob Intern" in res_data["data"]["full_name"]
    
    # Verify non-existent code returns 404
    response = client.get("/api/v1/verify/INVALID_CODE")
    assert response.status_code == 404

def test_user_management_api():
    admin_headers = get_auth_headers("admin")
    
    # 1. List roles
    res = client.get("/api/v1/users/roles", headers=admin_headers)
    assert res.status_code == 200
    roles = res.json()["data"]
    assert len(roles) > 0
    role_id = roles[0]["id"]
    
    # 2. Get stats
    res = client.get("/api/v1/users/stats", headers=admin_headers)
    assert res.status_code == 200
    stats = res.json()["data"]
    assert "total_users" in stats
    
    # 3. Create a user
    suffix = uuid.uuid4().hex[:8]
    email = f"temp_user_{suffix}@techlura.com"
    new_user = {
        "email": email,
        "password": "TempPassword123",
        "full_name": f"Temporary Test User {suffix}",
        "phone": "+199988877",
        "role_id": role_id,
        "is_active": True,
        "status": "active",
        "department": "Engineering",
        "designation": "Software Intern"
    }
    res = client.post("/api/v1/users/", json=new_user, headers=admin_headers)
    assert res.status_code == 200
    user_data = res.json()["data"]["user"]
    user_uuid = user_data["id"]
    assert user_data["email"] == email
    assert user_data["department"] == "Engineering"
    assert user_data["designation"] == "Software Intern"
    assert user_data["status"] == "active"
    
    # 4. List users with filters
    res = client.get(f"/api/v1/users/?search=temp_user_{suffix}", headers=admin_headers)
    assert res.status_code == 200
    items = res.json()["data"]["items"]
    assert len(items) > 0
    
    # 5. Update user details
    update_data = {
        "full_name": "Temporary Test User Updated",
        "phone": "+199988866",
        "status": "inactive"
    }
    res = client.put(f"/api/v1/users/{user_uuid}", json=update_data, headers=admin_headers)
    assert res.status_code == 200
    updated_user = res.json()["data"]
    assert updated_user["full_name"] == "Temporary Test User Updated"
    assert updated_user["phone"] == "+199988866"
    assert updated_user["status"] == "inactive"
    
    # 6. Reset password
    res = client.post(f"/api/v1/users/{user_uuid}/reset-password", headers=admin_headers)
    assert res.status_code == 200
    assert "reset_link" in res.json()["data"]
    
    # 7. Delete user
    res = client.delete(f"/api/v1/users/{user_uuid}", headers=admin_headers)
    assert res.status_code == 200
    
    # Verify reading user details returns 404
    res = client.get(f"/api/v1/users/{user_uuid}", headers=admin_headers)
    assert res.status_code == 404

def test_import_existing_supabase_user_flow():
    admin_headers = get_auth_headers("admin")
    
    # 1. Fetch available roles
    res = client.get("/api/v1/users/roles", headers=admin_headers)
    assert res.status_code == 200
    roles = res.json()["data"]
    assert len(roles) > 0
    role_id = roles[0]["id"]
    
    # 2. Fetch unlinked Supabase users
    res = client.get("/api/v1/users/supabase-users", headers=admin_headers)
    assert res.status_code == 200
    unlinked = res.json()["data"]
    
    # Verify unlinked users include mock users but exclude already registered admin
    unlinked_ids = {u["id"] for u in unlinked}
    mock1_id = next((uid for uid in unlinked_ids if uid.startswith("mock-supabase-uid-111-")), None)
    mock2_id = next((uid for uid in unlinked_ids if uid.startswith("mock-supabase-uid-222-")), None)
    
    assert mock1_id is not None
    assert mock2_id is not None
    assert "mock-supabase-uid-admin" not in unlinked_ids

    # Find mock user metadata
    mock1 = next(u for u in unlinked if u["id"] == mock1_id)
    mock1_email = mock1["email"]
    assert mock1_email.startswith("imported_test_1_")
    assert mock1["full_name"] == "Mock Supabase User One"
    assert mock1["avatar_url"] == "https://supabase.co/storage/v1/object/public/profile-images/mock1.png"

    # 3. Import mock user
    phone_num = f"+1555{uuid.uuid4().hex[:6]}"
    import_payload = {
        "supabase_id": mock1_id,
        "email": mock1_email,
        "full_name": "Mock Supabase User One",
        "phone": phone_num,
        "role_id": role_id,
        "department": "Engineering",
        "designation": "Systems Architect",
        "status": "active",
        "profile_image_url": mock1["avatar_url"]
    }
    res = client.post("/api/v1/users/import", json=import_payload, headers=admin_headers)
    assert res.status_code == 200
    res_data = res.json()
    assert res_data["success"] is True
    imported_user = res_data["data"]
    assert imported_user["email"] == mock1_email
    assert imported_user["supabase_id"] == mock1_id
    assert imported_user["phone"] == phone_num
    assert imported_user["department"] == "Engineering"
    assert imported_user["designation"] == "Systems Architect"
    assert imported_user["profile_image_url"] == mock1["avatar_url"]
    assert imported_user["status"] == "active"

    # 4. Duplicate protection check (try importing the same user again)
    res = client.post("/api/v1/users/import", json=import_payload, headers=admin_headers)
    assert res.status_code == 400
    assert "already exists" in res.json()["message"]

    # 5. Verify the user is removed from unlinked list
    res = client.get("/api/v1/users/supabase-users", headers=admin_headers)
    assert res.status_code == 200
    unlinked_after = res.json()["data"]
    unlinked_ids_after = {u["id"] for u in unlinked_after}
    assert mock1_id not in unlinked_ids_after

    # 6. Verify duplicate checking by email protection
    import_payload_duplicate_email = {
        "supabase_id": f"mock-supabase-uid-different-{uuid.uuid4().hex[:6]}",
        "email": mock1_email, # existing email
        "role_id": role_id,
        "status": "active"
    }
    res = client.post("/api/v1/users/import", json=import_payload_duplicate_email, headers=admin_headers)
    assert res.status_code == 400
    assert "email address already exists" in res.json()["message"]

    # 7. Verify invalid role_id check
    mock2 = next(u for u in unlinked if u["id"] == mock2_id)
    import_payload_invalid_role = {
        "supabase_id": mock2_id,
        "email": mock2["email"],
        "role_id": "00000000-0000-0000-0000-000000000000",
        "status": "active"
    }
    res = client.post("/api/v1/users/import", json=import_payload_invalid_role, headers=admin_headers)
    assert res.status_code == 400
    assert "role does not exist" in res.json()["message"]

