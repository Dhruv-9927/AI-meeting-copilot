# Internal beta handoff • 13 December 2026

Ready for Dhruv and Vidhu to test at http://localhost:3000 on the staging PC. Development stopped pending feedback and release approval. This supersedes earlier local status reports. Branch feat/web-mvp-live-recording, base 1166aa399f2fc1ee50b86a3a8c4fa539337b2603 plus uncommitted changes.

## Verified locally

- [x] Migration 016 matched the reviewed SHA-256. Private backups created before applying it. No SQL changes in 001–016.
- [x] Fresh and upgrade from 012 passed 78 checks each in PGlite and native PostgreSQL. Six multi-connection tests passed on each native path.
- [x] Each native run completed 160 reads across eight simulated users plus 96 transcription and 96 intelligence jobs, four concurrent consumers per stage. No repeated claims observed. Fresh 297 ms total and 3.26 ms read p95. Upgrade 327 ms and 6.86 ms. SQL fixtures exclude provider and HTTP time.
- [x] 103 backend tests, frontend lint, containerized Next.js production build and 13 mocked browser workflows passed. The isolated mock runner used a separate built frontend on 3100. The candidate Chrome test used the newly built container on 3000.
- [x] Docker Desktop Linux API, web and both persistent workers started from the current application source. API healthy, web HTTP 200, FFmpeg 5.1.9. Only evaluation scripts, tests and documentation changed after the image build.
- [x] Real local Supabase signup/login, two-account denial checks, WAV and MP4 upload, Groq Whisper Large V3, Gemini 3.1 Flash-Lite, two extracted tasks per file, signed playback byte comparison, task approval, edit, reapproval, completion, Q&A response with one claim, correction with completed ID and stale evidence preserved, meeting export and deletion. Prior model 2.5 Flash returned 404. The local candidate uses 3.1 Flash-Lite with no unverified fallback.
- [x] Real Chrome workflow with a synthetic audio device at 390×844 passed provisional transcription, stop, backup download, save, account export, responsive layout check, final transcript display and deletion. These are synthetic recordings. No human microphone result is claimed. Fixture cleanup returned counts to one pre-existing meeting and one object. No live sessions remained. Synthetic login accounts remain local.
- [ ] Dhruv and Vidhu complete HUMAN_BETA.md. Inspect cited passages, names, missed tasks and deadlines manually. The workflow test verifies response behavior, not full semantic quality. Prior candidate owner score was 5/6 on the principal synthetic commitments. Conservative abstention remains in place.
- [ ] Review remaining human errors, cost and privacy settings. Separately authorize any hosted rehearsal or release. No hosted work, commits, pushes, merges or deployment took place.

## Transcription evaluation

Rescored saved identical audio pairs offline. No new ASR calls for scoring. Reproduce with python eval/score_pairs.py ASR_RESULTS.jsonl eval/beta.jsonl using asr.jsonl from the evaluation bundle. All rates below are word edits divided by reference word count. 48 Roman-reference words across two synthetic mixed clips.

|Evaluation mode|Raw WER|Normalized WER|
|---|---:|---:|
|Automatic, Large V3|97.92%|43.75%|
|English, language en|22.92%|22.92%|
|Hinglish, auto plus static vocabulary|35.42%|14.58%|
|Hindi forced|97.92%|43.75%|
|Turbo auto|95.83%|39.58%|

The earlier US-voice Hinglish fixture remains 37/79 (46.84%) on both measures. It already used Roman text and contains genuine phonetic and ordering differences. It is a separate sample. English remained 1/43 and Indian English 0/48 in all three proposed modes on the saved pairs. This small sample cannot establish general accuracy or non-regression. Leave Automatic as the only default. English forcing damaged KYC. The vocabulary prompt helped terms but previously joined an apparent deadline to an owner. Modes are experiments only, with no UI change.

Normalization converts Devanagari digits, consonants, vowel signs, nasal marks and selected Roman spelling variants to approximate Latin tokens. It does not reorder dates, fuzzy-match names, translate vocabulary or substitute expected answers. It can collapse distinct vowel lengths or penalize legitimate loanwords. The rules were informed by development clips. Use independent consented speech and bilingual review before drawing conclusions. No normalized text reaches stored transcripts, owners or Q&A.

No additional service subscription was purchased. Final live tests used existing provider accounts. Their actual bill was not measured. Earlier per-clip list-price estimates in INTERNAL_BETA.md are illustrative only.

## Local operations

Keep Docker Desktop and the private Supabase containers running. Do not start the earlier stopped CLI containers against the same volumes. The local Compose project is meeting-copilot-staging. The server secret is outside Git in the restricted backup directory. Keep that directory private. Do not share backups, runtime settings or signed URLs. If Windows restarts, start only the private database containers, local Auth, REST, Storage and private gateway, then the four application services. Confirm the local gateway at 127.0.0.1:54321 and app at localhost:3000. Do not run Supabase reset or reapply SQL.
