# Internal beta runbook

## Evaluation

Use a private directory outside Git for recordings, references and predictions. Set GROQ_API_KEY and GEMINI_API_KEY privately. Use the locked Python environment from the repository root. No database needed. The CLI sends media to Groq and Q&A/transcript text to Gemini only when explicitly invoked. Predictions contain private text. Set retention before collecting data and erase withdrawn cases and derivatives. Do not repurpose manual test recordings.

For human testing, collect written consent covering each provider, then capture PCM WAV. Use one manifest row per recording. Use opaque IDs. Require distinct consent for transcription and analysis. Example JSONL row, deliberately disabled:

    {"id":"h001","file":"h001.wav","synthetic":false,"group":"mix","consent_groq":false,"consent_gemini":false,"text":"verbatim reference","owner":null,"term":"SLA","question":"What was decided?"}

Use groups en, in and mix. Freeze speaker-disjoint development and held-out sets, room noise, headset, overlap, accent region and script metadata before tuning. Include at least 30 independent speakers per group for an initial directional study. Do not pool results across speakers as independent observations. Have two bilingual reviewers independently transcribe speech, reconcile differences, annotate owner, recipient, uncertainty, deadline, commitment and supporting time span. Store canonical Roman and Devanagari references and accepted transliterations before seeing predictions. Preserve original WER and score a second track by bilingual adjudication of cross-script equivalents. Report names and business terms separately. Never count a guessed name as supported just because it matches a roster. Keep the evaluation glossary independent of reference answers. Split long files below 25 MB before upload and log boundaries.

PowerShell, with the working directory at the source root and an unused output path for each run:

    $env:PYTHONPATH=$PWD.Path
    $env:GEMINI_MODEL='gemini-3.1-flash-lite'
    $env:GEMINI_MAX_ATTEMPTS='1'
    python eval/paired.py ../private/human.jsonl ../private ../private/asr.jsonl eval/context.txt --send-consented
    python eval/score_pairs.py ../private/asr.jsonl
    $env:EVAL_VARIANT='v3-context'
    python eval/measure.py ../private/asr.jsonl ../private/owners.jsonl --send-consented ../private/human.jsonl

For the supplied WAVs use eval/beta.jsonl and the extracted media folder with paired.py. For measure.py use --send-synthetic in place of --send-consented and its manifest. Never pass human predictions in synthetic mode. For the baseline, use the previous release source in a separate folder, copy the evaluation scripts there, set EVAL_VARIANT to v3-auto and reuse the exact ASR file. EVAL_IDS optionally restricts Gemini calls to comma-separated IDs. Failures must be counted and rerun in separate files. Match by ID and audio hash. Exclude incomplete pairs. No accuracy claim without repeat measurements. Cost per successful clip equals the ASR row usd plus the sum of (input × 0.25 + non-input × 1.50) / 1000000 for 3.1 Flash-Lite. Verify current rates first.

Run python -m pytest -q, node tests/database.mjs --fresh, node tests/postgres.mjs --fresh --load and node tests/postgres.mjs --load. These use disposable local stores. The load fixture requires the existing pinned npm dependencies. It does not contact the running app. Before broader release run a separate candidate stack, one then four workers, 1/5/10 simultaneous test accounts, mixed upload sizes, signed playback, reconnects, quota and cancellation tests. Limit provider spending explicitly. Record p50/p95 API and queue latency, failures, duplicate claims, RAM and retry counts. Stop on isolation failure, unauthorized disclosure, duplicate processing, budget cap or sustained throttling. Require no English regression on held-out speakers, no increased unsupported assignments, measured abstentions and a bilingual review of mixed-language output before enabling the glossary.

## Hosted rehearsal only after separate approval

1. Confirm an empty, distinct hosted staging project by reference, region and owner. Use staging-only secrets, private storage and synthetic users. No production connection or production copy. Snapshot ledger, function definitions, grants, object hashes, row counts, task IDs and statuses. Verify backups and object copies separately.
2. Rehearse fresh 001–016 and a second installation upgraded from its verified ledger. Seed synthetic completed and edited tasks, in-flight leases and a deletion reservation. Compare migration checksums. Never replay a recorded migration. For an installation already on 015, only 016 is new. Check actual PostgreSQL version, search paths, function execute grants, RLS and private bucket policies.
3. Pause new writes and drain workers. Apply one reviewed file per step. Stop on any error. Test both claim functions under contention, expired tokens, deterministic transcript ordering and cleanup. Run two-user Auth, Storage, playback, export and deletion checks. Compare preserved task history and object hashes before reopening traffic.
4. Simulate a failed release only on an isolated duplicate. Record incident start, last preserved transaction, recovery duration and missing writes. Restore database and storage to another disposable target. Validate Auth mappings, policies, object access and task IDs. Reconcile writes since backup, stale leases, deletion reservations and orphaned objects before restarting workers. Never resurrect deleted recordings. Do not down-migrate in place. Use a reviewed forward correction from 017 if needed. Require documented recovery time and data-loss targets, sign-off and separate cutover approval. Destroy rehearsal resources only after verifying their identities and receiving authorization.
