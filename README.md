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
if (-not (Test-Path -LiteralPath .env)) { Copy-Item .env.example .env }
if (-not (Test-Path -LiteralPath apps/web/.env.local)) { Copy-Item apps/web/.env.example apps/web/.env.local }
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
FRONTEND_URL=http://localhost:3000
```

Fill in `apps/web/.env.local`:

```dotenv
NEXT_PUBLIC_SUPABASE_URL=https://YOUR_PROJECT.supabase.co
NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=YOUR_PUBLIC_KEY
NEXT_PUBLIC_API_URL=http://localhost:8000
```

Never place the service-role key, Groq key or Gemini key in a NEXT_PUBLIC variable. The old `GOOGLE_API_KEY` example was incorrect: the code uses `GEMINI_API_KEY`. No OpenAI key is required.

In Supabase:

1. For a new isolated database, apply migrations 001 through 014 in order. For this existing hosted installation, 010, 011 and 012 are reportedly already applied: do not edit or rerun them. New migrations 013 and 014 require explicit owner approval before hosted execution. Read [migration and recovery instructions](docs/RELIABILITY.md) before upgrading; stop the old API/workers for the coordinated change.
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

Editing a transcript preserves task IDs, approved/completed state, manual edits and history. Affected task evidence and previous intelligence become stale; regeneration is queued atomically. Existing tasks receive review suggestions instead of automatic overwrites. Ambiguous matches appear under unresolved task matches, rather than creating duplicate tasks. Review the evidence and approve the current task or edit it explicitly. Running extraction is fenced by its lease and transcript revision. Exports include task history and the previous intelligence snapshot.

New imports preserve paragraph order with `sequence_index`; timestamps remain unverified zero placeholders for API compatibility and are never displayed as real times. Old equal-timestamp rows can only be backfilled in deterministic ID order; their original ordering cannot be reconstructed.

## Live recording design

The web app captures the microphone only. It does not capture remote call/tab/system audio. Use the extension you plan to build for platform capture.

Every approximately 12 seconds the client sends an accumulated MediaRecorder container over an authenticated WebSocket. The server decodes it and transcribes only the last 30 seconds, then replaces the overlapping preview region. Accumulation is necessary because individual MediaRecorder chunks are not generally independent playable files (see [MDN](https://developer.mozilla.org/en-US/docs/Web/API/MediaStream_Recording_API)). Preview and final results may differ.

Defaults: two concurrent preview sessions per user, 7,200 preview seconds per UTC day, 1,800 seconds per session, 24 MB local stop threshold, 25 MB upload and eight seconds between preview requests. Quotas are database-backed across API instances. The server enforces duration and decoded-audio bounds; preview failure leaves local stop/download/save usable. Browser suspension, network delays and provider latency affect update frequency. Live processing repeatedly decodes the accumulated audio and costs more than a single final transcription; it is not a production streaming-ASR implementation. Audio is held locally until save, and temporary preview files are removed after processing. Do not close the page before saving or downloading.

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
- No automatic retention policy, enterprise organization roles, general API abuse limiter or deployed production infrastructure. Live-session quotas and worker leases are implemented, but do not replace ingress connection limits or operational monitoring.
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


## Existing installations and reliability configuration

Keep existing `.env` and `apps/web/.env.local` files. The guarded copy commands above only create missing files. Compare examples manually and add missing variable names; never replace a configured file or commit secrets. Provider keys belong only in the root server environment. No new provider key is required.

Optional settings (defaults shown):

```dotenv
GEMINI_FALLBACK_MODELS=
GEMINI_MAX_ATTEMPTS=3
GEMINI_TIMEOUT_MS=45000
LIVE_USER_CONCURRENCY=2
LIVE_DAILY_SECONDS=7200
LIVE_MAX_SECONDS=1800
LIVE_PROCESS_CONCURRENCY=2
```

Set fallback models to a comma-separated list you have verified in your account. No fallback model name is assumed. SDK retries are disabled; one shared request budget covers primary and fallback models. Transient failures retry with capped exponential backoff and jitter. Jobs retry at most three attempts per cycle; an owner may request up to three additional cycles after the cooldown. Permanent configuration/request errors require correction before manual retry. See [reliability, migrations and recovery](docs/RELIABILITY.md), [deployment assessment](docs/DEPLOYMENT.md), and [actual validation results](docs/VALIDATION.md).

## Internal beta updates

The [Chrome extension](apps/extension/README.md) records consented meetings, captures local chat and can upload audio to the signed-in dashboard. Build it separately with Node 22 in `apps/extension`. Run `npm ci`, `npx playwright install chromium`, `npm test`, `node check-permission.cjs` and `node check-mix.cjs`. Load the generated dist directory in Chrome. Check the exact preview origin in the manifest, shared messages and smoke test, and the API origin in the upload module before changing deployments.

[Local desktop AI](LOCAL-AI.md) runs independently. The optional beta agent uses an outbound WebSocket and the authorized account configured through LAPTOP_USER_ID. Keep the compute relay on the private network as compute:8080. Expose only the authenticated /compute/v1 WebSocket through TLS. Never expose /job or /ready directly. Provision the matching private key outside Git in BRIDGE_KEY_FILE on the relay and ~/.copilot-compute/agent.key on the laptop. Verify the endpoint in laptop_agent.py before connecting. Optional names.txt alongside agent.key supplies one spelling per line. Names are recognition hints and require human review. When the agent is unavailable the beta can fall back to cloud processing.

The deployed smoke tests require an isolated test account and synthetic benchmark/beta0.wav. For the extension checks set COPILOT_TEST_LOGIN_FILE to a private file outside the repository with a heading, protected preview URL, email and password on separate lines. For smoke_deployed.py use COPILOT_TEST_EMAIL, COPILOT_TEST_PASSWORD and NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY. These tests create and delete synthetic meetings. Do not target production.
