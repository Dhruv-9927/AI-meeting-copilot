## Latest staging results

See [RELEASE_RESULTS.md](RELEASE_RESULTS.md) for the completed local Docker run, real service results, known limitations and release decision. The entries below are historical.

## Targeted release checks on 13 December 2026

88 Python tests passed. All 78 migration checks passed in both PGlite and native PostgreSQL, plus six separate-connection checks in native PostgreSQL. All 13 Chrome scenarios passed with synthetic microphone input and mocked services. Earlier frontend build and lint results below belong to the previous audit. No UI implementation changed in this pass.

Migration 015 keeps distinct tasks from one excerpt through correction and reordered regeneration. Ambiguous historical matches still require review. Deletion uses a three-minute lease and eight attempts with jittered exponential delays starting around 30 seconds and capped at one hour. After exhaustion the owner can retry DELETE after cooldown. Stop old API and worker processes before upgrading together. If problems occur, pause processing and use a forward fix. Never replay earlier SQL or discard pending cleanup rows.

Real Supabase Auth, Storage, PostgREST, Gemini, Groq and end-to-end speech validation remain pending. Docker and Linux images have not been tested. See STAGING.md and deploy/README.md.

# Second-pass validation — 13 December 2026

These results apply to the uncommitted second-pass changes on `feat/web-mvp-live-recording`. No hosted database, real provider keys or user recordings were used. No migration was executed against hosted Supabase. Applied migration files 001–012 are unchanged.

| Check | Actual result | Scope |
| --- | --- | --- |
| Backend pytest | **83 passed** | Auth on all authenticated REST routes, foreign-object rejection, task ownership/version conflicts, consent/input validation, source IDs versus semantic verification, mocked provider retries/fallback/error redaction, WebSocket limits/malformed inputs/cleanup, FFmpeg duration/windowing, worker concurrency and simulated crashes |
| PGlite PostgreSQL | **60 checks passed** | Actual migrations 001–014, seeded upgrade from 012 preserving a completed task, history/reconciliation, ordering, RLS, privileged RPCs, atomic queue rollback, leases/fencing, bounded retries, storage policies/deletion recovery and shared live quotas |
| Native PostgreSQL 17.12 | **Same 60 checks + 5 separate-connection checks passed** | Disposable localhost-only database; locked claim skipping, claim-transaction crash rollback, expired-worker publication rejection, upload-policy/delete lock ordering, concurrent live admission |
| Frontend lint | **Passed**, no reported errors/warnings | ESLint on frontend source |
| Production build | **Passed** | Next.js compilation, TypeScript and all 11 prerendered pages; isolated localhost/dummy public configuration; explicit Turbopack root removes prior workspace warnings |
| Browser workflows | **12 passed** | Isolated Chrome, mocked HTTP/WebSocket services and synthetic microphone; task search/statistics/open filtering, deadline precision, task preservation, preview failure recovery, stop/download/save, and mobile overflow |
| Visual review | **Completed** | Desktop overview, recording screen and mobile task dashboard screenshots inspected; existing styling preserved |
| Credential-pattern scan | **No findings** | Working tree and reachable Git history for common provider/private-key patterns; no configured environment files tracked. Heuristic scan is not a proof that all secret formats are absent. |
| Real providers / hosted Supabase | **Not run** | No transcription accuracy, Gemini semantic accuracy, hosted auth/storage race behavior, production latency or cost claims |

## Test isolation and limitations

The database runners stub Supabase auth/storage schemas and omit the unused vector extension. Native PostgreSQL uses real separate connections and row locks, but neither runner starts Supabase Auth, PostgREST or Storage's HTTP/object-store services. Backend auth/service clients and provider calls are mocked. FFmpeg tests use generated sine waves, not human speech. Python worker concurrency tests use a controlled claim store; native SQL tests separately exercise actual database locking.

Grounding tests deliberately return unsupported claims with valid IDs, misleading evidence, contradictions and prompt injection, then mock verifier verdicts. They prove validation/filtering behavior, not that Gemini reliably recognizes these cases. Keyword retrieval may omit relevant counter-evidence outside the retrieved set. The second model call is not a guarantee of entailment.

Browser scenarios now cover the prior overview/task/import/export/Q&A/recording/mobile flows plus task search/statistics/open filtering, unchanged fractional deadline precision, preserved completed tasks after correction, and malformed preview followed by stop/download/save. All 12 scenarios passed in the second-pass run. The inspected screenshots are generated from synthetic fixtures, not user meetings.

The first build attempt caught a non-UTF-8 byte in the extracted task component; it was corrected and the final build passed. Initial legacy tests expected destructive task invalidation and old deletion behavior; those expectations were replaced with preservation/recovery tests. One PGlite rerun failed because a scratch dependency had been removed during test-tool installation; root `npm ci` restored reproducible dependencies and the final PGlite run passed.

## Reproduction

Use a local checkout with no hosted credentials for these tests. Install backend requirements in an isolated virtual environment and run root `npm ci`. The optional native PostgreSQL test dependency is pinned and installs only local test binaries; it does not install a system database service. It uses port 55439 by default, a random password, a fresh `copilot_audit_*` database and an ignored `test-results/postgres-*` directory. It stops the server on completion and leaves synthetic test data for inspection.

```powershell
.\.venv\Scripts\python -m pytest -q
npm run test:db
npm run test:pg
npm --prefix apps/web run lint
$env:NEXT_PUBLIC_SUPABASE_URL='http://localhost:54321'
$env:NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY='offline-test-key'
$env:NEXT_PUBLIC_API_URL='http://localhost:8000'
npm --prefix apps/web run build
```

To repeat browser validation, run the built frontend on localhost port 3100, then in another terminal set `UI_BASE_URL=http://127.0.0.1:3100` and run `npm run test:ui` with installed Playwright Chromium (or `CHROME_PATH` pointing to local Chrome). Service traffic is intercepted and the microphone is synthetic. Do not run this suite against production.

Browser execution was initially rejected by automatic approval review with “blocked by policy”. After the user requested continuation, the normal local-server and browser-test commands were accepted; the suite then passed. No policy bypass or production testing was used.

## Remaining release gates
- With separate permission, apply only new migrations to an isolated staging Supabase installation and validate real Auth/Storage semantics, especially in-flight uploads and deletion retries.
- Validate real configured Gemini fallback models and ASR with synthetic/consented Indian English and Hinglish; measure WER, attribution, extraction precision/recall, semantic citation support, latency and cost.
- Load-test API instances, media resources and worker recovery. Quotas do not replace general API/ingress abuse controls.
- Confirm actual Vercel project settings and deploy the proposed persistent API/worker architecture only after explicit approval.

See [RELIABILITY.md](RELIABILITY.md) for coordinated upgrades, data preservation and recovery, and [DEPLOYMENT.md](DEPLOYMENT.md) for architecture. [LIVE_VALIDATION.md](LIVE_VALIDATION.md) records earlier first-pass real-service work only; it is not a second-pass result.
