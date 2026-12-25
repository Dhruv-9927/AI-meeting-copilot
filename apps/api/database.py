import os
from pathlib import Path
from dotenv import load_dotenv
from supabase.lib.client_options import SyncClientOptions
from httpx import Client as HttpClient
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
supabase: Client = create_client(url, key, options=SyncClientOptions(persist_session=False, auto_refresh_token=False, postgrest_client_retry=False, postgrest_client_timeout=15, storage_client_timeout=60, httpx_client=HttpClient(timeout=15)))

# Privileged backend client
admin: Client = create_client(url, service_key, options=SyncClientOptions(persist_session=False, auto_refresh_token=False, postgrest_client_retry=False, postgrest_client_timeout=15, storage_client_timeout=60, httpx_client=HttpClient(timeout=15)))