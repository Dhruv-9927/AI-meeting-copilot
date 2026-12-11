"""Report missing configuration names without printing credentials."""
import shutil
from pathlib import Path
from dotenv import dotenv_values

root = Path(__file__).resolve().parents[1]
checks = {
    root / '.env': ['SUPABASE_URL', 'SUPABASE_PUBLISHABLE_KEY', 'SUPABASE_SERVICE_ROLE_KEY',
                   'GROQ_API_KEY', 'GEMINI_API_KEY', 'GEMINI_MODEL', 'FRONTEND_URL'],
    root / 'apps/web/.env.local': ['NEXT_PUBLIC_SUPABASE_URL', 'NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY', 'NEXT_PUBLIC_API_URL'],
}
missing = False
for path, keys in checks.items():
    values = dotenv_values(path) if path.exists() else {}
    for key in keys:
        present = bool(values.get(key))
        missing |= not present
        print(f'{path.relative_to(root)}: {key}: {"configured" if present else "MISSING"}')
print('FFmpeg:', 'available' if shutil.which('ffmpeg') else 'MISSING')
missing |= not bool(shutil.which('ffmpeg'))
print('Database migrations and provider access must be verified separately.')
raise SystemExit(1 if missing else 0)
