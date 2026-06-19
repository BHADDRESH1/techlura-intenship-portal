import asyncio
import uuid
from sqlalchemy import select
from core.db.session import SessionLocal
from core.security import get_password_hash
from models.role import Role
from models.user import User
from models.program import Program
from models.application import Application
from models.task import Task
from models.notification import Notification
from models.certificate import Certificate
from models.module_resource import ModuleResource

async def seed_data():
    print("Starting enterprise database seeding...")
    async with SessionLocal() as db:
        # 1. Seed Roles
        roles_to_seed = [
            {"name": "super_admin", "description": "System Super Administrator with full access"},
            {"name": "admin", "description": "Administrator with management access"},
            {"name": "hr", "description": "Human Resources Recruiter access"},
            {"name": "mentor", "description": "Intern mentor profile access"},
            {"name": "intern", "description": "Intern profile access"},
        ]
        
        role_map = {}
        for role_data in roles_to_seed:
            stmt = select(Role).where(Role.name == role_data["name"])
            res = await db.execute(stmt)
            existing_role = res.scalar_one_or_none()
            if not existing_role:
                role = Role(name=role_data["name"], description=role_data["description"])
                db.add(role)
                await db.flush() # Populate generated UUID
                role_map[role.name] = role
                print(f"Created role: {role.name} ({role.id})")
            else:
                role_map[existing_role.name] = existing_role
                print(f"Role already exists: {existing_role.name} ({existing_role.id})")

        # 2. Seed Super Admin User
        stmt = select(User).where(User.email == "admin@techlura.com")
        res = await db.execute(stmt)
        admin_user = res.scalar_one_or_none()
        if not admin_user:
            admin_user = User(
                email="admin@techlura.com",
                hashed_password=get_password_hash("admin123"),
                full_name="Super Admin",
                phone="+1234567890",
                is_active=True,
                is_superuser=True,
                first_login_password_change=False,
                role_id=role_map["super_admin"].id
            )
            db.add(admin_user)
            await db.flush()
            print(f"Created super admin: admin@techlura.com ({admin_user.id})")
        else:
            print(f"Super admin user already exists: {admin_user.email} ({admin_user.id})")

        # 2b. Seed a Mentor and an Intern user for workflow testing
        stmt = select(User).where(User.email == "mentor@techlura.com")
        res = await db.execute(stmt)
        mentor_user = res.scalar_one_or_none()
        if not mentor_user:
            mentor_user = User(
                email="mentor@techlura.com",
                hashed_password=get_password_hash("mentor123"),
                full_name="Jane Mentor",
                phone="+15550299",
                is_active=True,
                is_superuser=False,
                first_login_password_change=False,
                role_id=role_map["mentor"].id
            )
            db.add(mentor_user)
            await db.flush()
            print(f"Created mentor user: {mentor_user.email} ({mentor_user.id})")
        else:
            print(f"Mentor user already exists: {mentor_user.email}")

        stmt = select(User).where(User.email == "intern@techlura.com")
        res = await db.execute(stmt)
        intern_user = res.scalar_one_or_none()
        if not intern_user:
            intern_user = User(
                email="intern@techlura.com",
                hashed_password=get_password_hash("intern123"),
                full_name="Bob Intern",
                phone="+15550300",
                is_active=True,
                is_superuser=False,
                first_login_password_change=False,
                role_id=role_map["intern"].id
            )
            db.add(intern_user)
            await db.flush()
            print(f"Created intern user: {intern_user.email} ({intern_user.id})")
        else:
            print(f"Intern user already exists: {intern_user.email}")

        # 3. Seed Programs
        programs_to_seed = [
            {
                "title": "Full-Stack Web Development",
                "code": "WEB-2026-001",
                "slug": "full-stack-web-development",
                "description": "Master frontend and backend web development using React, Node.js, Next.js, and modern databases. Build production-grade projects and learn deployment workflows.",
                "duration": "3 Months",
                "category": "Web Development",
                "mode": "Online",
                "price": 199.0,
                "eligibility": "Basic knowledge of programming and Javascript. Open to CS/IT students and graduates.",
                "skills_required": "HTML, CSS, JavaScript, Git basics",
                "outcome": "Ability to design, build, and deploy complete responsive web applications.",
                "projects_included": "E-Commerce App, Real-Time Chat System, Personal Portfolio Dashboard",
                "certificate_included": True,
                "offer_letter_included": True,
                "maximum_seats": 50,
                "status": "Applications Open"
            },
            {
                "title": "AI & Machine Learning",
                "code": "AI-2026-001",
                "slug": "ai-machine-learning",
                "description": "Dive deep into data analysis, supervised and unsupervised learning, deep learning, and prompt engineering. Work on natural language processing and computer vision models.",
                "duration": "3 Months",
                "category": "AI",
                "mode": "Hybrid",
                "price": 299.0,
                "eligibility": "Strong fundamentals in Python and Mathematics (Linear Algebra, Calculus, Statistics).",
                "skills_required": "Python, basic Numpy and Pandas",
                "outcome": "Build, evaluate, and fine-tune machine learning and AI inference systems.",
                "projects_included": "Predictive Sales Analysis Engine, Image Classification Web App, LLM-powered RAG Bot",
                "certificate_included": True,
                "offer_letter_included": True,
                "maximum_seats": 30,
                "status": "Applications Open"
            },
            {
                "title": "Python Backend Engineering",
                "code": "PY-2026-001",
                "slug": "python-backend-engineering",
                "description": "Learn backend architectures, RESTful API design using FastAPI, database modeling using SQLAlchemy and PostgreSQL, and caching strategies using Redis.",
                "duration": "1 Month",
                "category": "Python",
                "mode": "Online",
                "price": 99.0,
                "eligibility": "Familiarity with Python syntax and object-oriented programming concepts.",
                "skills_required": "Python, basic SQL knowledge",
                "outcome": "Write secure, optimized, and performant backend services and API specifications.",
                "projects_included": "Internship Portal Backend API, REST API with Redis Cache, Task Scheduler Service",
                "certificate_included": True,
                "offer_letter_included": True,
                "maximum_seats": 40,
                "status": "Published"
            },
            {
                "title": "UI/UX Product Design",
                "code": "DES-2026-001",
                "slug": "uiux-product-design",
                "description": "Master design principles, user research, wireframing, prototyping, usability testing, and visual design assets using Figma. Build user journeys for web and mobile applications.",
                "duration": "15 Days",
                "category": "Design",
                "mode": "Offline",
                "price": 49.0,
                "eligibility": "Creative mindset, interest in user interface design. No coding background required.",
                "skills_required": "Curiosity, eye for detail, basic computer operation",
                "outcome": "Create interactive visual high-fidelity prototypes and design systems.",
                "projects_included": "Techlura Portal Redesign UX, Food Delivery App UI, Design System Kit",
                "certificate_included": True,
                "offer_letter_included": True,
                "maximum_seats": 25,
                "status": "Draft"
            }
        ]

        # Get seeded programs
        stmt = select(Program)
        res = await db.execute(stmt)
        existing_programs = res.scalars().all()
        existing_titles = {p.title for p in existing_programs}

        seeded_programs = []
        from models.program_module import ProgramModule
        for prog in programs_to_seed:
            if prog["title"] not in existing_titles:
                program = Program(**prog)
                
                # Add default modules for the new program
                if "Web Development" in program.category:
                    mod1 = ProgramModule(id=uuid.uuid4(), module_title="HTML, CSS & JS Basics", module_description="Learn web structure, styling, and basic client-side programming.", module_order=0, estimated_duration="Week 1", unlock_type="immediate", is_published=True)
                    mod1.resources.append(ModuleResource(id=uuid.uuid4(), resource_title="MDN HTML/CSS Guide", resource_category="reference", resource_type="External URL", external_url="https://developer.mozilla.org", display_order=0))
                    program.modules.append(mod1)

                    mod2 = ProgramModule(id=uuid.uuid4(), module_title="React Framework", module_description="Understand component patterns, hooks, state, and client-side routing.", module_order=1, estimated_duration="Week 2", unlock_type="sequential", is_published=True)
                    mod2.resources.append(ModuleResource(id=uuid.uuid4(), resource_title="React Official Tutorial", resource_category="resource", resource_type="External URL", external_url="https://react.dev", display_order=0))
                    program.modules.append(mod2)
                elif "AI" in program.category:
                    mod1 = ProgramModule(id=uuid.uuid4(), module_title="Python & NumPy", module_description="Scientific computing foundations and matrix manipulation.", module_order=0, estimated_duration="Week 1", unlock_type="immediate", is_published=True)
                    mod1.resources.append(ModuleResource(id=uuid.uuid4(), resource_title="NumPy Cheat Sheet", resource_category="resource", resource_type="External URL", external_url="https://numpy.org", display_order=0))
                    program.modules.append(mod1)

                    mod2 = ProgramModule(id=uuid.uuid4(), module_title="Supervised Learning", module_description="Regression, classification, decision trees, and model scoring.", module_order=1, estimated_duration="Week 2", unlock_type="sequential", is_published=True)
                    mod2.resources.append(ModuleResource(id=uuid.uuid4(), resource_title="Scikit-Learn Regression", resource_category="resource", resource_type="External URL", external_url="https://scikit-learn.org", display_order=0))
                    program.modules.append(mod2)
                else:
                    mod1 = ProgramModule(id=uuid.uuid4(), module_title="Module 1: Foundations", module_description="Introduction to core concepts and environment setup.", module_order=0, estimated_duration="Week 1", unlock_type="immediate", is_published=True)
                    mod1.resources.append(ModuleResource(id=uuid.uuid4(), resource_title="Foundations Doc", resource_category="resource", resource_type="External URL", external_url="https://example.com", display_order=0))
                    program.modules.append(mod1)
                
                db.add(program)
                await db.flush()
                seeded_programs.append(program)
                print(f"Created program: {program.title} ({program.id})")
            else:
                match = next(p for p in existing_programs if p.title == prog["title"])
                seeded_programs.append(match)
                print(f"Program already exists: {prog['title']} ({match.id})")

        # 4. Seed Tasks
        if len(seeded_programs) > 0:
            stmt = select(Task)
            res = await db.execute(stmt)
            existing_tasks = res.scalars().all()
            if not existing_tasks:
                import datetime
                tomorrow = datetime.date.today() + datetime.timedelta(days=1)
                next_week = datetime.date.today() + datetime.timedelta(days=7)
                
                tasks_to_seed = [
                    {
                        "title": "Setup local development environment",
                        "description": "Configure Git credentials, build the frontend development environment, and verify local compilation runs successfully.",
                        "due_date": tomorrow,
                        "program_id": seeded_programs[0].id,
                    },
                    {
                        "title": "Build dynamic API models",
                        "description": "Expose standard schemas using Pydantic, define database index optimizations, and run Alembic migrations.",
                        "due_date": next_week,
                        "program_id": seeded_programs[0].id,
                    },
                    {
                        "title": "Intro to neural networks",
                        "description": "Research basic neural architecture nodes, write gradient descent scripts using PyTorch, and submit clean logs.",
                        "due_date": next_week,
                        "program_id": seeded_programs[1].id,
                    }
                ]
                
                for task_data in tasks_to_seed:
                    t = Task(**task_data)
                    db.add(t)
                    print(f"Created task: {t.title} ({t.id})")
                await db.flush()

        # 5. Seed Mock Applications
        stmt = select(Application)
        res = await db.execute(stmt)
        existing_applications = res.scalars().all()
        if not existing_applications and len(seeded_programs) > 0:
            mock_apps = [
                {
                    "full_name": "Jane Doe",
                    "email": "jane.doe@example.com",
                    "phone": "+15550199",
                    "college": "Stanford University",
                    "branch": "Computer Science",
                    "year": "Final Year",
                    "resume_url": "https://drive.google.com/file/d/jane-doe-resume",
                    "linkedin_url": "https://linkedin.com/in/janedoe",
                    "github_url": "https://github.com/janedoe",
                    "portfolio_url": "https://janedoe.dev",
                    "skills": "React, TypeScript, Tailwind CSS, Python",
                    "experience": "Frontend development intern at Alpha Inc (3 months). Created responsive UI pages.",
                    "preferred_duration": "3 Months",
                    "why_join": "I want to gain hands-on experience in full stack development and work on real projects at Techlura.",
                    "declaration": True,
                    "program_id": seeded_programs[0].id, # Full-Stack
                    "status": "Submitted"
                },
                {
                    "full_name": "John Smith",
                    "email": "john.smith@example.com",
                    "phone": "+15550200",
                    "college": "MIT",
                    "branch": "Electrical Engineering & CS",
                    "year": "Pre-Final Year",
                    "resume_url": "https://drive.google.com/file/d/john-smith-resume",
                    "linkedin_url": "https://linkedin.com/in/johnsmith",
                    "github_url": "https://github.com/johnsmith",
                    "portfolio_url": "",
                    "skills": "Python, PyTorch, SQL, Linear Algebra",
                    "experience": "Class project in machine learning. Implemented CNN for digit recognition.",
                    "preferred_duration": "3 Months",
                    "why_join": "I am passionate about artificial intelligence and want to apply ML concepts to solve real-world problems.",
                    "declaration": True,
                    "program_id": seeded_programs[1].id, # AI & ML
                    "status": "Under Review"
                },
                {
                    "full_name": "Alice Johnson",
                    "email": "alice.j@example.com",
                    "phone": "+15550201",
                    "college": "UC Berkeley",
                    "branch": "Information Technology",
                    "year": "Graduated",
                    "resume_url": "https://drive.google.com/file/d/alice-johnson-resume",
                    "linkedin_url": "https://linkedin.com/in/alicej",
                    "github_url": "https://github.com/alicej",
                    "portfolio_url": "https://alicej.io",
                    "skills": "Python, FastAPI, Postgres, Docker",
                    "experience": "Freelance backend development. Built a small inventory management API.",
                    "preferred_duration": "1 Month",
                    "why_join": "I want to specialize in Python backend systems and learn API deployment best practices.",
                    "declaration": True,
                    "program_id": seeded_programs[2].id, # Python Backend
                    "status": "Selected"
                },
                {
                    "full_name": "Bob Wilson",
                    "email": "bob.w@example.com",
                    "phone": "+15550202",
                    "college": "NYU Tisch",
                    "branch": "Digital Media",
                    "year": "Third Year",
                    "resume_url": "https://drive.google.com/file/d/bob-wilson-resume",
                    "linkedin_url": "https://linkedin.com/in/bobwilson",
                    "github_url": "",
                    "portfolio_url": "https://behance.net/bobwilson",
                    "skills": "Figma, Adobe XD, Illustrator",
                    "experience": "Graphic designer for student newspaper. Redesigned their website layout.",
                    "preferred_duration": "15 Days",
                    "why_join": "I want to understand corporate design requirements and build a solid UX research portfolio.",
                    "declaration": True,
                    "program_id": seeded_programs[3].id, # UI/UX
                    "status": "Rejected"
                }
            ]
            
            for app_data in mock_apps:
                app = Application(**app_data)
                db.add(app)
                print(f"Created mock application for: {app.full_name}")
            await db.flush()

        # 6. Seed Notifications
        if not existing_applications:
            notifs_to_seed = [
                {
                    "title": "Welcome to Techlura Admin Console",
                    "message": "Verify the settings panel, review incoming intern applications, and edit program schedules.",
                    "is_read": False,
                    "user_id": admin_user.id
                },
                {
                    "title": "System Audit Log Initialized",
                    "message": "Database tracking models sync complete. Core migrations execution logs populated.",
                    "is_read": False,
                    "user_id": admin_user.id
                }
            ]
            for n_data in notifs_to_seed:
                notif = Notification(**n_data)
                db.add(notif)
                print(f"Created seed notification: {notif.title}")

        # 7. Seed Certificates
        stmt = select(Certificate)
        res = await db.execute(stmt)
        existing_certs = res.scalars().all()
        if not existing_certs and len(seeded_programs) > 0 and intern_user:
            cert = Certificate(
                certificate_number="CERT-FS-2026-0001",
                verification_code="FS9827B",
                file_url="https://supabase.storage.techlura/certificates/fs-0001.pdf",
                user_id=intern_user.id,
                program_id=seeded_programs[0].id
            )
            db.add(cert)
            print(f"Created sample Certificate: {cert.certificate_number} for Bob Intern")

        await db.commit()
        print("Enterprise Database seeding completed successfully!")

if __name__ == "__main__":
    asyncio.run(seed_data())
