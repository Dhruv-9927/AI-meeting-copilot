import os

from pathlib import Path
from dotenv import load_dotenv
from supabase import create_client


ROOT = Path(__file__).resolve().parents[2]

load_dotenv(ROOT / ".env")


def get_admin_client():

    url = os.getenv("SUPABASE_URL")

    key = os.getenv("SUPABASE_SERVICE_ROLE_KEY")

    if not url or not key:

        raise ValueError(
            "Missing worker database credentials"
        )

    return create_client(url, key)