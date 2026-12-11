# AI Meeting Copilot — web MVP

A Next.js + FastAPI application for recording or importing conversations, reviewing extracted commitments, and asking questions with transcript evidence. The browser extension and external integrations are intentionally left for you.

## What is implemented

- Email/password signup and login through Supabase; optional Google sign-in.
- Private audio/video uploads with consent, validation, durable job queue, timestamped Whisper transcription, and automatic extraction queueing.
- Microphone recording in the web app with WebSocket transcript previews, stop/download/save controls, and full-recording transcription after saving.
- Plain-text or timestamped JSON transcript import; actual meeting date/time for relative deadlines.
- Transcript corrections and manual speaker labels with stale-edit protection.
- Summaries, minutes, decisions, unresolved questions, written updates and downloadable follow-up email drafts.
- Persistent task editing, evidence links, approval, completion/reopening, and filters for missing owners/deadlines, overdue tasks, and review status.
- Workspace overview, meeting list and meeting detail screens.
- Account-scoped cross-meeting keyword retrieval and Gemini answers with validated source IDs and original transcript times.
- Private five-minute recording playback links, per-meeting JSON export, account-wide JSON export, and recording/data deletion.
- Responsive UI, setup diagnostics, offline backend tests, PostgreSQL checks, browser workflow tests and an evaluation scoring tool.

## Local setup (Windows PowerShell)

Requires Node.js, Python, FFmpeg on PATH, and a Supabase project. These changes were checked with Node 22 and Python 3.14.

From this project folder:

```powershell
python -m venv .venv
.\.venv\Scripts\python -m pip install -r requirements-lock.txt
Copy-Item .env.example .env
Copy-Item apps/web/.env.example apps/web/.env.local
Set-Location apps/web
npm ci
Set-Location ../..
```

Fill in the root `.env` locally:

```dotenv
SUPABASE_URL=https://YOUR_PROJECT.supabase.co
SUPABASE_PUBLISHABLE_KEY=YOUR_PUBLIC_KEY
SUPABASE_SERVICE_ROLE_KEY=YOUR_SECRET_KEY
GROQ_API_KEY=YOUR_SECRET_KEY
GEMINI_API_KEY=YOUR_SECRET_KEY
GEMINI_MODEL=YOUR_AVAILABLE_GEMINI_MODEL_ID
FRONTEND_URL=gemini-3.5-flash
```

Fill in `apps/web/.env.local`:

```dotenv
NEXT_PUBLIC_SUPABASE_URL=https://YOUR_PROJECT.supabase.co
NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=YOUR_PUBLIC_KEY
NEXT_PUBLIC_API_URL=http://localhost:8000
```

Never place the service-role key, Groq key or Gemini key in a NEXT_PUBLIC variable. The old `GOOGLE_API_KEY` example was incorrect: the code uses `GEMINI_API_KEY`. No OpenAI key is required.

In Supabase:

1. Apply SQL files `db/migrations/001_...` through `012_...` in numeric order using the SQL editor. For an existing installation, apply only migrations not yet applied. These are versioned migrations, not all rerunnable scripts.
2. Migration 012 creates or makes the `meeting-audio` bucket private with a 25 MB file limit.
3. Enable email/password authentication. Configure the site URL as `http://localhost:3000` and allow `http://localhost:3000/auth/callback`.
4. Google sign-in is optional. It requires separate Google OAuth client configuration in Supabase; ordinary email/password login does not.

Check the local configuration without displaying secrets:

```powershell
.\.venv\Scripts\python scripts/check_setup.py
```

Run each service in its own terminal from the project folder:

```powershell
.\scripts\start.ps1 api
.\scripts\start.ps1 transcription
.\scripts\start.ps1 intelligence
.\scripts\start.ps1 web
```

Open http://localhost:3000. API docs are at http://localhost:8000/docs. All four processes are needed for the complete recording-to-intelligence workflow. The API startup script raises the WebSocket message limit to match the upload limit.

## First verification with your credentials

1. Sign up, confirm the email if enabled, and sign in.
2. Import a small synthetic transcript with an explicit owner and deadline. Confirm extraction, evidence links and task approval/completion.
3. Upload a consented short recording. Confirm timestamps and playback.
4. Start a microphone recording after confirming consent. Speak for at least 15 seconds, inspect the provisional preview, stop, optionally download a backup, then save.
5. Ask a specific question; follow the source link and verify its content.
6. Export a meeting, then delete it. Confirm the storage object is gone and that transcript, tasks and intelligence no longer exist.
7. Repeat access checks with two accounts. An account must not access another account's meeting by changing a URL or ID.

## Transcript import

Plain text uses one paragraph per segment and is explicitly untimed. No fabricated timestamps are assigned.

JSON accepts an array:

```json
[
  {
    "text": "Asha will share the draft by Friday.",
    "speaker_label": "Asha",
    "start_ms": 12000,
    "end_ms": 18000,
    "timestamp_verified": true
  }
]
```

Set `timestamp_verified` to true only when times are supplied from an actual recording. The field means supplied timestamps are available, not independently verified by the server. Import is bounded to 900 turns, 60,000 spoken-text characters, and the extraction input budget.

Editing a transcript **clears its AI output and all extracted tasks, including reviewed tasks**, in one transaction. The UI warns and requires confirmation. Export first if task history must be retained, then regenerate the intelligence. Editing is blocked while extraction is running.

## Live recording design

The web app captures the microphone only. It does not capture remote call/tab/system audio. Use the extension you plan to build for platform capture.

Every approximately 12 seconds the client sends an accumulated MediaRecorder container over an authenticated WebSocket. The server decodes it and transcribes only the last 30 seconds, then replaces the overlapping preview region. Accumulation is necessary because individual MediaRecorder chunks are not generally independent playable files (see [MDN](https://developer.mozilla.org/en-US/docs/Web/API/MediaStream_Recording_API)). Preview and final results may differ.

Limits: 30-minute live session, 24 MB local stop threshold, 25 MB upload, eight-second minimum preview request interval. Browser suspension, network delays and provider latency affect update frequency. Live processing repeatedly decodes the accumulated audio and costs more than a single final transcription; it is not a production streaming-ASR implementation. Audio is held locally until save, and temporary preview files are removed after processing. Do not close the page before saving or downloading.

The token is passed in the first WebSocket message, never the URL; the server checks the origin, token and consent before processing audio. In deployed environments use HTTPS/WSS, configure FRONTEND_URL and restrict signup/provider budgets as appropriate.

## Test commands

```powershell
.\.venv\Scripts\python -m pytest -q
Set-Location apps/web
npm run lint
npm run build
Set-Location ../..
npm install
npm run test:db
```

`tests/database.mjs` uses a disposable PGlite PostgreSQL engine. It stubs Supabase's auth/storage schemas and omits the unused vector extension, while executing the actual migrations, RLS policies and RPCs. It is not a hosted Supabase integration test.

For browser checks, start the frontend with dummy public Supabase configuration pointing to `http://localhost:54321`, API URL `http://localhost:8000`, then run `npm run test:ui`. The test intercepts all service requests, seeds an isolated fake login and uses a synthetic microphone; it never calls real providers. Set CHROME_PATH to a Chrome executable or install Playwright Chromium with `npx playwright install chromium`. Do not run these browser fixtures against a production instance. Screenshots go to ignored `test-results/`.

The test suite requires no real keys. `requirements-lock.txt` records the exact Python environment used; `requirements-dev.txt` provides a looser alternative.

## Evaluation and limitations

See `docs/VALIDATION.md` for measured checks and unverified areas. `eval/synthetic_reference.json` contains invented text examples, not a speech dataset. Score independently generated predictions with:

```powershell
.\.venv\Scripts\python eval/evaluate.py --predictions path/to/predictions.json
```

Predictions use the same case IDs and transcript/tasks fields, plus optional `citations: [{"id": "...", "start_ms": 12000}]`. Exact task matching includes text, owner and deadline; paraphrases need human adjudication. Citation scoring checks IDs/timestamps, not semantic entailment.

Still requiring validation or future work:

- No automatic diarization; speaker names are manually editable.
- No benchmark establishes Indian-accent or Hinglish ASR quality. Ambiguous deadlines such as “kal” remain for human review.
- Search is keyword-based, not semantic vector retrieval; global questions may miss relevant phrasing. There is no persistent contradiction or recurring-problem tracker.
- User ownership isolation is implemented; shared organizations, invitations and team-role RBAC are not.
- Overdue/missing-owner/missing-deadline views exist; scheduled notifications and external delivery are not included.
- No external platform integrations or browser extension, by your request.
- No automatic retention policy, worker lease recovery after process crashes, production distributed rate limiter, deployment or enterprise audit log.
- Long transcripts above the extraction budget require splitting; pagination/chunked extraction is not implemented.
- Provider credentials, cloud migrations, real speech quality, end-to-end latency and cost need validation in your environment before production use.

## Extension and integration handoff

Use the authenticated REST API rather than the service-role key:

- POST /meetings → upload to the returned Supabase storage path → POST /meetings/{id}/process.
- GET /meetings/{id}/segments and /intelligence.
- GET /tasks; PATCH /tasks/{id}; POST /tasks/{id}/approve.
- POST /ask with question and optional meeting_id.
- GET /meetings/{id}/export; DELETE /meetings/{id}.

All REST requests require a Supabase bearer access token. The /live handshake is documented in `docs/contracts/live.md`. Any future external send/create action should use reviewed tasks and an explicit user approval flow.
