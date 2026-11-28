"""Shared pytest fixtures for SmogWise AI tests."""

from collections.abc import Generator
from pathlib import Path

import pytest
from alembic import command
from alembic.config import Config
from app.config import Settings
from app.db import init_db_engine
from app.main import create_app
from app.security import rate_limiter
from fastapi.testclient import TestClient


@pytest.fixture()
def test_settings(tmp_path: Path) -> Settings:
    """Create isolated test settings with temporary SQLite database."""
    db_path = tmp_path / "test_smogwise.db"
    db_url = f"sqlite:///{db_path.as_posix()}"
    return Settings(
        app_mode="demo",
        database_url=db_url,
        demo_database_url=db_url,
        session_secret="test-secret-key-at-least-32-characters-long-1234",
        cookie_secure=False,
        allowed_origin="http://localhost:3000",
        gemini_api_key="",
    )


@pytest.fixture()
def migrated_db(test_settings: Settings) -> Generator[Settings, None, None]:
    """Run Alembic migrations on a temporary SQLite database."""
    alembic_ini = Path(__file__).resolve().parents[1] / "alembic.ini"
    alembic_cfg = Config(str(alembic_ini))
    alembic_cfg.set_main_option("script_location", str(alembic_ini.parent / "alembic"))
    alembic_cfg.set_main_option("sqlalchemy.url", test_settings.effective_database_url)
    command.upgrade(alembic_cfg, "head")
    init_db_engine(test_settings)
    rate_limiter.reset()
    yield test_settings
    rate_limiter.reset()


@pytest.fixture()
def client(migrated_db: Settings) -> Generator[TestClient, None, None]:
    """Create FastAPI TestClient backed by isolated migrated database."""
    app = create_app(migrated_db)
    with TestClient(app) as tc:
        yield tc
