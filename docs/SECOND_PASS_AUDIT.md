# AI Meeting Copilot — second-pass engineering audit

**Review date: 13 December 2026. Branch: `feat/web-mvp-live-recording`.**

Implementation and isolated verification are complete for review. Changes are uncommitted. Nothing was pushed, merged or deployed. No hosted Supabase migrations were executed, no user data was edited, and existing configured environment files were not overwritten. Migrations 001–012 are unchanged. No Chrome extension, external integrations or unrelated product features were added.

## Issues found and addressed

| Finding | Change and evidence |
| --- | --- |
| Transcript corrections deleted every task, including completed work. | Corrections now retain task IDs, contents, approval/completion and manual edits. Affected evidence becomes stale; intelligence is invalidated and queued atomically. Regression tests seed a completed pre-upgrade task and prove it survives upgrade, correction and regeneration. |
| Regeneration used positional task indexes, risking duplicate/lost identities. | Conservative text/evidence reconciliation preserves existing tasks and records suggested changes. Ambiguous/repeated matches are retained as intelligence review suggestions rather than silently overwriting human work or creating duplicates. Task snapshots are retained in private history. |
| A stale task screen or concurrent correction could be approved without detecting the intervening change. | Monotonic task versions, optional client `expected_version`, and server compare-and-swap reject changed tasks/evidence with 409. Older request shapes remain accepted. |
| Gemini transient errors lacked a controlled application retry policy. | 429, transient server/transport failures and timeouts use bounded exponential backoff with jitter. Primary/fallback calls share an attempt budget; fallback IDs come only from configuration. Permanent failures are distinguished from temporary ones. |
| SDK and worker retries could multiply unexpectedly. | Gemini SDK retries are disabled; request attempts/timeouts and worker attempts/cycles are bounded. ASR SDK retries are disabled too. Safe failure categories replace raw provider errors. |
| Crashed workers could strand processing jobs; delayed workers could publish obsolete results. | Both queues now have lease tokens, expiry, heartbeats, reclaim and retry scheduling. Completion/failure verifies token/expiry; intelligence also verifies transcript revision. Legacy unfenced publication RPCs fail closed. Native PostgreSQL tests use separate connections. |
| Transcription committed before extraction was queued; a queue failure could make a successful transcript look failed. | Transcript insertion, ready status and intelligence queueing are one checked transaction. A forced queue rejection rolls the whole completion back; duplicate/expired completions are rejected. The worker no longer makes a second queue call. |
| Import RPC return value was ignored. | Import verifies the returned meeting ID; failed/no-result imports are not reported as successful. Database import also checks queue success. |
| Live previews had no cross-instance per-user concurrency/daily controls. | Shared database reservations enforce configurable session count and UTC daily preview seconds, with expiry, heartbeat, close/refund and crashed-session reconciliation. |
| Live duration/payload enforcement and malformed-message handling were incomplete. | Server enforces handshake, binary frames, payload size, request spacing, idle/session deadlines and decoded audio duration. Malformed server preview messages are caught in the browser. Stop/download/save survives preview failure, verified in Chrome. |
| Provider/decoder work could consume unbounded resources or survive without cleanup. | Explicit provider/FFmpeg timeouts, disabled nested retries, a preview semaphore, temporary-directory/client cleanup and a small WebSocket receive queue bound resource use. FFmpeg protocols/demuxers exclude network/playlist input. Disconnected worker threads finish within their operation bounds rather than being falsely described as cancelled. |
| Untimed/equal-timestamp transcript rows sorted by random UUID. | `sequence_index` preserves new import/ASR order. Display, extraction, retrieval tie-breaking and exports are deterministic. Untimed data keeps its unverified placeholders and is not displayed as real timestamps. |
| Vidhu's dashboard improvements were not integrated with the real API. | Adapted her reusable TaskFilters and TaskStats, extracted the existing API-backed TaskCard, retained the shared task type/evidence links/styles, and added search, statistics and open filtering. Mock task data, duplicate types and unused components were not imported. |
| Editing another task field truncated unchanged deadline seconds/fractions. | The editor sends the original ISO deadline when the displayed input is unchanged. Browser test preserves `18:29:59.123456Z` exactly. |
| Exports/listing could silently stop at the database row limit. | Meeting listing and task/history export now paginate, while transcript export retains stable sequence order. Task history and previous intelligence snapshots are included in owned exports. |
| Storage uploads could target arbitrary paths under a user folder and race deletion. | Uploads require an owned recording-state meeting and its exact path. A narrow private policy helper locks the meeting; deletion takes a conflicting lock. Native PostgreSQL verifies lock ordering. Direct client deletion is replaced by the authenticated cleanup protocol. |
| Failed storage removal lacked durable automatic recovery/confirmation. | Deletion reservations survive errors, retry on the transcription worker with backoff, and can be retried by the owner. Storage absence and database metadata are checked before final deletion. New playback links are denied while deleting. |
| Auth/service-role operations lacked comprehensive regression coverage. | Tested anonymous rejection for every authenticated REST route, foreign meeting/task/export/playback/edit/delete/Q&A rejection, SQL RLS and privileged RPC denial. No additional cross-user authorization bypass was found in these checks. Configured frontend origin is used consistently. |
| Valid Q&A source identifiers were conflated with semantic support. | IDs are validated first. A separate structured semantic review checks claims/contradictions and drops rejected claims, failing closed for incomplete verdicts. API/UI explicitly distinguish valid IDs from model-checked support, which is not guaranteed. Adversarial control-flow tests cover misleading citations, unsupported claims, contradictions and injection. |
| Deployment assumptions did not account for runtime constraints. | Documented Vercel's current native WebSocket beta, duration limits, FFmpeg packaging, shared Python imports and persistent worker requirements. Proposed Vercel frontend plus supervised Linux API/worker containers. No hosted deployment settings or production runtime success are claimed. |
| README had a Gemini model name in FRONTEND_URL and unsafe environment-copy commands. | Corrected to `http://localhost:3000`; guarded copies preserve existing environment files. Added migration, recovery, retry/quota configuration, API contract and validation documentation. |
| Frontend build root inference was ambiguous. | Set the repository Turbopack root explicitly; final production build passed without the earlier root warnings. |

## New migrations — prepared, not applied to hosted Supabase

- **013_reliable_workflows.sql:** stable segment order, transcript/task versions, stale intelligence/evidence, task history and reconciliation, both worker lease/recovery/retry systems, fenced completion/failure, atomic transcription/extraction queueing and updated import/search/edit functions.
- **014_live_limits_and_storage.sql:** shared daily live usage/session reservations, live admission/heartbeat/close RPCs, durable deletion recovery, exact-path storage admission with upload/delete locking, and checked final deletion.

Upgrade is coordinated: stop old API/workers, back up, apply only unapplied new migrations with explicit permission, then start matching code. Do not mix old workers with the new schema or reverse the upgrade by dropping history/data. Prefer a new corrective migration starting at 015. Detailed instructions are in `docs/RELIABILITY.md`.

## Actual results

| Validation | Result |
| --- | --- |
| Backend tests | **83 passed** |
| PGlite migration/RLS/workflow checks | **60 passed** |
| Native PostgreSQL 17.12 | **Same 60 passed + 5 real separate-connection concurrency checks passed** |
| Frontend ESLint | **Passed**, no reported errors/warnings |
| Next.js production build | **Passed**, including TypeScript and 11 prerendered pages |
| Chrome browser workflows | **12 passed**, mocked HTTP/WebSocket services, isolated login and synthetic microphone |
| Visual inspection | Desktop overview, recording screen and mobile task dashboard reviewed |
| Git whitespace check | Passed |
| Applied migrations | 001–012 unchanged |
| Secret-pattern checks | No common provider/private-key patterns found in working tree/reachable Git history; no configured `.env` files tracked |
| Real ASR/Gemini/hosted Supabase tests | **Not run in this audit** |

Browser commands were initially rejected by automatic approval review. After the user requested continuation, the normal commands were accepted and all 12 workflows passed. The earlier blocked status has been replaced in VALIDATION.md. The initial UTF-8 build issue and scratch dependency issue were fixed before the final passing runs.

These tests do not establish Indian-accent/Hinglish WER, diarization quality, real action-item precision/recall, actual semantic citation support, latency or cost. Earlier first-pass real-service notes remain historical and are not reused as evidence for these changes.

## Remaining risks and limitations

- Supabase auth/storage HTTP behavior and actual object-store upload/delete races still need isolated staging validation. Local tests use real PostgreSQL locks but simulated Supabase schemas.
- Real provider availability, configured fallback models and semantic accuracy remain unverified. Q&A's second model check increases latency/cost and can itself be wrong. Keyword retrieval can omit counter-evidence.
- Reconciliation is intentionally conservative. Similar tasks and multiple commitments in one excerpt can require manual review; it is not a semantic task-identity guarantee. Unmatched historical tasks remain preserved, not automatically cancelled.
- Historical equal-timestamp paragraph order cannot be reconstructed because it was never stored. New data has stable order.
- Older clients omitting `expected_version` retain API compatibility but do not get screen-level stale-version protection; server read/write compare-and-swap remains in place.
- Signed playback links can remain usable until their five-minute expiry or object removal. Daily usage aggregates and task history have no automatic retention policy beyond account/meeting deletion as applicable.
- Disconnected preview threads can finish bounded work before releasing resources. General API abuse limits, CPU/memory/load validation, monitoring and provider spending controls remain operational requirements; live quotas alone do not cover all API usage.
- The hosted Vercel plan/settings/current deployment were not available in the checkout. Proposed persistent API/worker hosting has not been provisioned or deployed.
- Automatic diarization, organization roles, integrations, extension work and other future features remain outside scope.

## Actions requiring permission

1. **Commit/push:** review this report and the uncommitted diff first; no commit or push was made.
2. **Hosted database:** explicit permission is required before executing 013/014 against hosted Supabase. Do not rerun 010–012.
3. **Production deployment or merge:** not performed and not requested for this audit; a separate instruction is required.
4. **Real-service staging validation:** needs a designated isolated Supabase environment and consented/synthetic provider inputs. No real credentials need to be pasted into chat.

## Files changed

```text
.env.example
README.md
apps/api/database.py
apps/api/main.py
apps/api/routes/intelligence.py
apps/api/routes/live.py
apps/api/routes/meetings.py
apps/api/routes/tasks.py
apps/api/routes/workspace.py
apps/web/next.config.ts
apps/web/src/app/ask/page.tsx
apps/web/src/app/meetings/[id]/page.tsx
apps/web/src/app/tasks/page.tsx
apps/web/src/components/intelligence/IntelligencePanel.tsx
apps/web/src/components/live-recorder.tsx
apps/web/src/components/tasks/TaskCard.tsx
apps/web/src/components/tasks/TaskFilters.tsx
apps/web/src/components/tasks/TaskStats.tsx
apps/web/src/lib/models.ts
apps/worker/database.py
apps/worker/intelligence_worker.py
apps/worker/lease.py
apps/worker/main.py
apps/worker/processor.py
db/migrations/013_reliable_workflows.sql
db/migrations/014_live_limits_and_storage.sql
docs/DEPLOYMENT.md
docs/RELIABILITY.md
docs/SECOND_PASS_AUDIT.md
docs/VALIDATION.md
docs/contracts/live.md
docs/contracts/tasks.md
package-lock.json
package.json
packages/engine/deletion.py
packages/engine/intelligence.py
packages/engine/live.py
packages/engine/provider.py
packages/engine/qa.py
packages/engine/transcription.py
scripts/start.ps1
tests/browser.mjs
tests/conftest.py
tests/database.mjs
tests/postgres.mjs
tests/test_live_audio.py
tests/test_reliability.py
tests/test_workers.py
tests/test_workflows.py
```
