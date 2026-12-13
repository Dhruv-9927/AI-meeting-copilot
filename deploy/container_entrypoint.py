"""Load a mounted server secret at runtime, then replace this process. No migrations."""
import os
import sys
from pathlib import Path
from dotenv import load_dotenv

secret = Path('/run/secrets/server_env')
if not secret.is_file():
    raise SystemExit('Required server environment secret is missing')
load_dotenv(secret, override=True)
os.execv(sys.executable, [sys.executable, *sys.argv[1:]])
