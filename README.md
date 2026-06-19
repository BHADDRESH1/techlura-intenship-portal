# TECHLURA Internship Management Portal

An enterprise-grade, full-stack Internship Management & Learning Management System (ILMS) designed for TECHLURA. This portal manages candidate intake, status transitions, interview scheduling, daily attendance logging, syllabus builder modules, resource assets delivery, checklist learning activities, automated PDF Offer Letters, completion certificates with unique verify lookup hashes and QR verification codes, and metrics analysis dashboards.

---

## Project Features

- **Candidate Application Funnel**: Multi-step application system for candidates with automatic slug and code generation.
- **Syllabus Module Builder**: Sequential unlock controls, date release scheduling, resource files, and course progress tracking.
- **Learning Activities Hub**: Capstone submission engine with auto-save drafts, markdown/rich-text responses, and reviewer comments.
- **Mentor Grading & Auditing**: Unified Grading Console with letter grades, text feedback, and manual completion triggers.
- **Automatic PDF & Document Generation**: Dynamically drafts custom Offer Letters and Completion Certificates with verification QR codes.
- **Attendance & Telemetry**: Checking-in/out digital tracker clock and syllabus asset view telemetry logs.
- **User Directory Administration**: Role-based access control (RBAC), search, filtering, password reset links, and bulk CSV user import.

---

## Technology Stack

- **Frontend**: Next.js 16 (App Router, React 19, TypeScript), Tailwind CSS, TanStack React Query v5, Axios
- **Backend**: FastAPI (Python 3.12), SQLAlchemy 2.0 (Async/asyncio), Alembic (Schema migrations)
- **Database**: PostgreSQL (Production) / SQLite (Local testing & dev)
- **Auth**: JWT session tokens with Supabase Auth integration
- **Storage**: Supabase Storage Buckets (`profile-images`, `program-brochures`, `program-thumbnails`, `program-resources`)
- **Containers**: Docker and Docker Compose

---

## Folder Structure

```text
techlura-portal/
├── backend/
│   ├── api/            # API Router endpoints (v1)
│   ├── core/           # Security, password utility, config environment
│   ├── database/       # DB session helper, base model declarations
│   ├── migrations/     # Alembic schema version tracking migrations
│   ├── models/         # SQLAlchemy DB models declarations
│   ├── repositories/   # Base and model repositories (data access layer)
│   ├── schemas/        # Pydantic schemas for request/response serialization
│   ├── services/       # Core business logic handlers and workflows
│   ├── tests/          # Pytest integration/readiness test suites
│   ├── main.py         # FastAPI main application script entry
│   ├── seed.py         # Local database populator script
│   └── alembic.ini     # Alembic migration configure file
├── frontend/
│   ├── src/
│   │   ├── app/        # Next.js app directory pages and routes
│   │   ├── components/ # Shared React UI widgets and modules
│   │   ├── lib/        # Axios API client, Supabase configs
│   ├── public/         # Static assets and images
│   ├── tsconfig.json   # TypeScript settings
│   └── package.json    # npm scripts and package settings
├── docker-compose.yml  # Multi-stage docker compose deployment file
├── README.md           # Product documentation setup guide
└── LICENSE             # License declaration
```

---

## Environment Variables

### Backend Configuration (`backend/.env`)

| Variable | Description | Example Value |
| :--- | :--- | :--- |
| `DATABASE_URL` | SQLAlchemy async connection URI | `sqlite+aiosqlite:///./techlura.db` |
| `SECRET_KEY` | JWT token signing key | `[Hex-String]` |
| `ALGORITHM` | Hash algorithm for JWT | `HS256` |
| `ACCESS_TOKEN_EXPIRE_MINUTES` | Session validity duration | `60` |
| `SUPABASE_URL` | Supabase endpoint URL | `https://your-proj.supabase.co` |
| `SUPABASE_SERVICE_ROLE_KEY` | Secret database management key | `eyJhbGciOi...` |
| `SMTP_HOST` | Mail transfer host | `smtp.gmail.com` |
| `SMTP_PORT` | Mail transfer port | `587` |
| `SMTP_USERNAME` | SMTP account email | `example@gmail.com` |
| `SMTP_PASSWORD` | App-specific mail password | `abcd-efgh-ijkl-mnop` |
| `SMTP_FROM_EMAIL` | Sender address | `no-reply@techlura.com` |

### Frontend Configuration (`frontend/.env.local`)

| Variable | Description | Example Value |
| :--- | :--- | :--- |
| `NEXT_PUBLIC_API_URL` | Local or remote backend API endpoint | `http://localhost:8000` |
| `NEXT_PUBLIC_SUPABASE_URL` | Public Supabase endpoint URL | `https://your-proj.supabase.co` |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY`| Client anon authentication key | `eyJhbGciOi...` |

---

## Local Verification & Setup Guide

### 1. Prerequisites
- **Python 3.12+**
- **Node.js 18+** & **npm**

### 2. Backend Setup

1. Navigate to the `backend` directory:
   ```bash
   cd backend
   ```
2. Activate your Python virtual environment:
   - **Windows (PowerShell)**:
     ```powershell
     .\.venv\Scripts\activate
     ```
   - **macOS/Linux**:
     ```bash
     source .venv/bin/activate
     ```
3. Run Alembic database migrations:
   ```bash
   alembic upgrade head
   ```
4. Load seed records into the database:
   ```bash
   python seed.py
   ```
5. Start the FastAPI API server:
   ```bash
   uvicorn main:app --reload --port 8000
   ```
   *The Swagger interface will be active at [http://localhost:8000/api/docs](http://localhost:8000/api/docs).*

### 3. Frontend Setup

1. Open a new terminal and navigate to the `frontend` directory:
   ```bash
   cd frontend
   ```
2. Install project package dependencies:
   ```bash
   npm install
   ```
3. Launch the Next.js development server:
   ```bash
   npm run dev
   ```
4. Visit the web console at [http://localhost:3000](http://localhost:3000).

---

## Default Testing Accounts

| Role | Email | Password | Allowed Access / Dashboards |
| :--- | :--- | :--- | :--- |
| **Super Admin** | `admin@techlura.com` | `admin123` | Users, Programs CRUD, Batches, applicant review |
| **Mentor** | `mentor@techlura.com` | `mentor123` | Tasks Creation, Submissions review, grading |
| **Intern** | `intern@techlura.com` | `intern123` | Attendance log, tasks dashboard, syllabus, verify |

---

## Deployment Overview

### Docker & Docker Compose
To build and execute the entire portal stack (Database, API, and Web Portal) in production mode:
```bash
docker-compose up --build
```
This serves:
- Frontend Client Portal on [http://localhost:3000](http://localhost:3000)
- Backend API Server on [http://localhost:8000](http://localhost:8000)
- Postgres Database on port `5432`

---

## Screenshots Placeholder

![Techlura System Dashboard Mockup](/public/dashboard-mockup.png)
*(Replace with active production layout screenshots before deploying to production staging)*

---

## License

This codebase is proprietary and confidential. All rights reserved by TECHLURA.
