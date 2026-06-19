import os
import asyncio

# Set environment
os.environ["TESTING"] = "1"
os.environ["DATABASE_URL"] = "sqlite+aiosqlite:///./techlura.db"

db_path = "./techlura.db"
if os.path.exists(db_path):
    try:
        os.remove(db_path)
        print("Removed existing sqlite database.")
    except Exception as e:
        print(f"Error removing existing sqlite db: {e}")

from core.db.session import engine
from models import Base
from seed import seed_data

async def main():
    async with engine.begin() as conn:
        print("Creating tables in sqlite database...")
        await conn.run_sync(Base.metadata.create_all)
        print("Tables created successfully.")
    
    print("Seeding database...")
    await seed_data()
    print("Database seeded successfully.")

if __name__ == "__main__":
    asyncio.run(main())
