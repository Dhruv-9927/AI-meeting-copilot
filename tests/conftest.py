import sys
from types import ModuleType, SimpleNamespace
from unittest.mock import MagicMock
import pytest
from fastapi.testclient import TestClient

# Never initialize a real Supabase client or read user credentials in offline tests.
database = ModuleType('database')
database.admin = MagicMock()
database.supabase = MagicMock()
sys.modules['database'] = database
from main import app
from auth import current_user

@pytest.fixture
def client():
    app.dependency_overrides[current_user] = lambda: SimpleNamespace(id='11111111-1111-4111-8111-111111111111')
    with TestClient(app) as client:
        yield client
    app.dependency_overrides.clear()

@pytest.fixture(autouse=True)
def reset_db(monkeypatch):
    from routes import workspace, meetings, tasks, live, intelligence
    import auth
    fresh_admin, fresh_auth = MagicMock(), MagicMock()
    for module in (workspace, meetings, tasks, intelligence, live):
        monkeypatch.setattr(module, 'admin', fresh_admin)
    monkeypatch.setattr(auth, 'supabase', fresh_auth)
    monkeypatch.setattr(live, 'supabase', fresh_auth)
