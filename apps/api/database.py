import os
from pathlib import Path
from dotenv import load_dotenv
from supabase import create_client, Client

# Load environment variables
env_path = Path(__file__).resolve().parent.parent.parent / ".env"

if env_path.exists():
    load_dotenv(env_path)

# Get Supabase credentials
url = os.getenv("SUPABASE_URL")
key = os.getenv("SUPABASE_PUBLISHABLE_KEY")
service_key = os.getenv("SUPABASE_SERVICE_ROLE_KEY")

# Validate credentials
if not url or not key:
    raise ValueError("Supabase credentials are missing")

if not service_key:
    raise ValueError("Missing server key")

# Normal Supabase client
supabase: Client = create_client(url, key)

# Privileged backend client
admin: Client = create_client(url, service_key)