# Local release validation | 13 December 2026

Branch feat/web-mvp-live-recording at 1166aa399f2fc1ee50b86a3a8c4fa539337b2603 plus uncommitted changes. Ready for supervised internal evaluation. Hold public release. This report supersedes the earlier checkpoint. No hosted access or deployment.

## Passed

- 89 pytest, frontend lint and production Next.js builds. 13 Chrome workflows with mocked services and a synthetic microphone. PGlite and native PostgreSQL each passed 78 checks on fresh and populated upgrade runs, plus six native concurrency checks per path. The final rerun repeated the upgrade suites. These runners substitute Auth and Storage tables.
- Two isolated local Supabase PostgreSQL databases applied identical 001–015 SQL. One started empty. The other received a synthetic user, transcript and completed approved task at 012. The task survived 013–015. Both had RLS on 9/9 public tables, zero unvalidated public constraints, two storage policies and a private 25 MiB bucket. Only the fresh database ran the HTTP lifecycle. No 016 needed.
- Docker Desktop WSL 2 ran the Linux API, both workers, Next.js and FFmpeg 5.1.9. API health returned 200 after restart. Killed each worker during its processing stage, advanced only the test lease to expiry and started the worker. Each finished on attempt two. One meeting produced ten segments and two tasks. This tested accelerated expiry and explicit restart. Unattended host reboot recovery is unverified.
- Real local signup and password login, WAV and MP4 uploads, transcription, structured extraction, two tasks per file, byte-identical signed playback, exports, deletion and invalidated playback. The other account could not read the meeting, recording, tasks, segments, intelligence or export, edit a task, delete the meeting or select its row directly. Broader route coverage remains automated with mocks.
- WAV approval, owner edit, required reapproval, completion, grounded Q&A and transcript correction preserved completed task identity and marked evidence stale. Browser Chrome at 390×844 used synthesized speech through a fake mic, real WebSocket preview, download, save, account export, transcript display and deletion. No horizontal overflow on the tested settings page. Two simultaneous sessions accepted, third denied. A seeded 7200-second daily total was denied. Final fresh stack counts were zero meetings and zero storage objects. Synthetic Auth accounts and the independent upgrade fixture remain local.

## Changes since the checkpoint

The signed playback URL originally pointed at host.docker.internal. Compose now supplies the browser origin to FastAPI, which preserves the signed path and query. Added a regression test with encoded query parameters and the previous behavior when unset. Updated deployment and validation documentation. No UI or SQL edits. See the accompanying changes.txt for all files since the base.

## Operations and release gates

The CLI-published ports initially used wildcard addresses. The Windows firewall change did not complete. Stopped those containers and used private replacement database containers with the same disposable volumes. Only the replacement gateway publishes 127.0.0.1:54321. Never start the original database containers while the replacements own their volumes. Use Docker Desktop to restart the private containers after reboot. Keep the optional Vector log collector stopped because it expected an unsecured Docker TCP endpoint. No insecure Docker listener was enabled. This is separate from PostgreSQL pgvector.

Follow deploy/README.md for Linux Compose, TLS and secrets. Start with one monitored VM, one process per service and managed Supabase in the same region. This saves idle capacity but has a single point of failure. Before rollout measure load, size media scratch space, pin image digests, scan images and test ingress limits. Monitor queue age, exhausted retries, free disk and provider spending.

- [ ] Benchmark consented human Indian English and Hinglish speakers, noisy meetings, semantic citations and cost. Require human owner review. Synthetic results below do not validate accents. No automated speaker diarization.
- [ ] Rehearse hosted recovery in a separately approved environment. Confirm project identity, ledger and checksums. If 001–012 are verified, schedule only 013–015. Freeze writes and drain workers. Back up database and objects separately and verify restore. Apply approved files in order, checking grants, RLS, privacy and constraints at each step. Start matching services together and smoke-test before reopening writes.
- [ ] On failure keep writes paused, preserve pending jobs and objects, identify the last successful migration and prepare a forward fix from 016. Restore to a separate approved target if necessary. Reconcile later writes and storage before cutover. Never rerun applied SQL.
- [ ] Obtain explicit approval for any hosted SQL, Git publication or deployment.


# Real provider checkpoint, 13 December 2026

Direct calls from staging application modules with real keys and synthetic Microsoft David speech. No browser, queue, Supabase or human microphone was involved. Groq whisper-large-v3 returned 10, 9 and 9 timestamped segments respectively. FFmpeg and Groq also processed the English MP4 (10 segments).

|Script|Word edits/reference words|WER|FFmpeg + Groq seconds|Gemini extraction seconds|Correct owners|
|---|---|---|---|---|---|
|English|10/83|12.0%|2.12|4.2|0/2|
|Indian English|9/90|10.0%|0.89|3.4|1/2|
|Hinglish|37/79|46.8%|1.00|3.6|2/2|

Single runs. WER uses lowercase word tokens after stripping speaker prefixes, with date reordering counted as errors. One US voice reading all scripts cannot establish regional accent accuracy. All six task meanings and dates matched, with no extra tasks. Owner names matched case-insensitively for three of six. MyA, NOAA and RUVI replaced Maya, Noah and Ravi. All were flagged for review. Avoid automatic assignment.

Gemini discovery succeeded. Used gemini-2.5-flash as primary with gemini-3.1-flash-lite configured as alternate. Actual per-call routing, usage, cost and forced fallback remain unverified. Structured results included summaries, minutes and decisions. One English Q&A claim about the support pilot was directly supported by the cited text. A budget question returned no claims. No broader accuracy inference is justified.
