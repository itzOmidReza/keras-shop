import unittest

import httpx
from fastapi import FastAPI
from sqlalchemy.ext.asyncio import async_sessionmaker, create_async_engine

from app.api.deps import get_db, get_optional_user
from app.api.v1.endpoints.articles import router
from app.core.exceptions import DomainException, domain_exception_handler
from app.db.base import Base
from app.models.article import JournalArticle
from app.models.enums import UserRole
from app.models.user import User
from app.main import app as registered_app


class ArticleVisibilityTests(unittest.IsolatedAsyncioTestCase):
    async def test_drafts_are_hidden_from_public_but_available_to_admin(self):
        engine = create_async_engine("sqlite+aiosqlite:///:memory:")
        sessions = async_sessionmaker(engine, expire_on_commit=False)

        try:
            async with engine.begin() as connection:
                await connection.run_sync(Base.metadata.create_all)

            async with sessions() as db:
                db.add_all(
                    [
                        JournalArticle(
                            title="Published",
                            slug="published-story",
                            category="style-guide",
                            category_label="Style",
                            date="today",
                            author={"name": "Editor", "role": "Editor"},
                            cover_image="/published.jpg",
                            excerpt="Published article",
                            status="published",
                            sections=[{"content": "Public content"}],
                        ),
                        JournalArticle(
                            title="Draft",
                            slug="draft-story",
                            category="style-guide",
                            category_label="Style",
                            date="today",
                            author={"name": "Editor", "role": "Editor"},
                            cover_image="/draft.jpg",
                            excerpt="Unpublished article",
                            status="draft",
                            sections=[{"content": "Private content"}],
                        ),
                    ]
                )
                admin = User(phone="09120000000", role=UserRole.ADMIN)
                db.add(admin)
                await db.commit()
                await db.refresh(admin)

            app = FastAPI()
            app.include_router(router)
            app.add_exception_handler(DomainException, domain_exception_handler)

            async def test_db():
                async with sessions() as db:
                    yield db

            app.dependency_overrides[get_db] = test_db
            app.dependency_overrides[get_optional_user] = lambda: None
            async with httpx.AsyncClient(
                transport=httpx.ASGITransport(app=app), base_url="http://test"
            ) as client:
                public_list = await client.get("/articles?status=all")
                self.assertEqual(public_list.status_code, 403)
                public_detail = await client.get("/articles/draft-story")
                self.assertEqual(public_detail.status_code, 404)

                app.dependency_overrides[get_optional_user] = lambda: admin
                admin_list = await client.get("/articles?status=all")
                self.assertEqual(admin_list.status_code, 200)
                self.assertEqual(
                    {article["status"] for article in admin_list.json()},
                    {"published", "draft"},
                )
                admin_detail = await client.get("/articles/draft-story")
                self.assertEqual(admin_detail.status_code, 200)
                self.assertEqual(admin_detail.json()["status"], "draft")
        finally:
            await engine.dispose()


if __name__ == "__main__":
    unittest.main()
