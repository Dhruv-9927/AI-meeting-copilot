# Release checkpoint | 13 December 2026

Hold release. Branch feat/web-mvp-live-recording, base 1166aa399f2fc1ee50b86a3a8c4fa539337b2603. The patch contains all uncommitted web work since that base. See changes.txt for every path. Apply only to a clean copy of that base.

## Verified

- Python 88 passed. Staging Python dependencies passed pip check. FastAPI /health returned 200 in TestClient without a database request.
- PGlite and native PostgreSQL each passed 78 checks on an empty schema and 78 on a populated 012 upgrade. Each native run passed six extra concurrency checks. Includes RLS, storage policy simulations, completed task preservation, shared evidence and deletion races. Run node tests/database.mjs and node tests/postgres.mjs with and without --fresh. Both use substitute Auth and Storage tables and omit vector.
- Frontend lint and production build passed. Initial Chrome login timed out because the test seeded only localhost. After adding the loopback IP to mocked Auth and session setup, 13 scenarios passed including mobile, preview failure, download, save, export and deletion. Microphone and services were simulated.
- Installed WSL and Docker Desktop. Virtual Machine Platform enabled, restart pending. Compose config --quiet passed with dummy public settings. Host FFmpeg 9.0.1 produced an H.264/AAC fixture. Microsoft David synthesized three scripts with one English voice. These cannot measure Indian accent accuracy.

## Open release gates

- [ ] Restart Windows, complete Docker Desktop onboarding and verify Linux engine. Build both images, verify container FFmpeg and health, restart API and kill each worker during a synthetic job. Verify lease recovery, one published result and no duplicate cleanup.
- [ ] Validate both database paths on separate local Supabase stacks with vector, PostgREST, actual registration and two users. Verify private bucket, object removal, quotas, cross-user denials and in-flight upload races.
- [ ] Configure Gemini and Groq privately, discover models and exercise the full STAGING.md lifecycle. No real-provider or human microphone results. WER, task precision/recall, citation entailment, latency and spend are unmeasured. Inspect ambiguous task matches manually.
- [ ] Review results and obtain explicit approval before any hosted action.

## Operations and recovery

Start with one Linux VM running the four Compose services behind TLS, one replica each, plus managed Supabase in the same region. This limits idle costs but has a single host failure point. Follow deploy/README.md for secrets, ports and commands. Measure peak RAM, temporary media usage and queue age before sizing or splitting workers. Alert on failed jobs, expired leases, exhausted deletions, disk usage and spend. Require a successful restore rehearsal.

For a future approved hosted change, confirm project identity, ledger, SQL checksums and schema drift independently. If 001–012 are confirmed, apply only 013, 014 and 015 in order. Stop on mismatch. Back up database and storage separately, verify restore in isolation, freeze writes and drain old workers. Apply one file at a time, check grants, RLS, constraints, private bucket and job state after each. Start matching API and workers together and smoke test with two synthetic accounts before reopening writes. On failure keep writes paused, preserve pending jobs and objects, record the last successful step and prepare a forward correction from 016. Restore into a separate project only with authorization and reconcile later writes before cutover. Never replay applied SQL or assume a database restore restores deleted media.
