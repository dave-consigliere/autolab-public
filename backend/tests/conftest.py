import sys
from pathlib import Path

import pytest
from fastapi.testclient import TestClient


# Ensure repository root is importable so "backend.main" resolves.
REPO_ROOT = Path(__file__).resolve().parents[2]
if str(REPO_ROOT) not in sys.path:
    sys.path.insert(0, str(REPO_ROOT))

from backend.main import app  # noqa: E402


ABS_TOL = 1e-6
REL_TOL = 1e-4


@pytest.fixture(scope="session")
def client() -> TestClient:
    return TestClient(app)


@pytest.fixture(scope="session")
def client_no_raise() -> TestClient:
    return TestClient(app, raise_server_exceptions=False)
