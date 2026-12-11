# Validation report — 11 December 2026

This report distinguishes offline verification from live service validation. No real provider keys, user recordings or hosted Supabase credentials were used during these checks.

| Check | Result | Scope |
| --- | --- | --- |
| Next.js production build | Passed | TypeScript, compilation and prerendering |
| ESLint | Passed | No errors or warnings in the checked source |
| Python tests | 20 passed | Authentication, consent/input validation, ownership checks, stale edits, deletion ordering/failure handling, source-ID grounding, task review gate, IST deadlines, WebSocket handshake/preview, FFmpeg windowing and evaluation metrics |
| PostgreSQL checks | 19 passed | All 12 migrations, private bucket configuration, RLS, privileged RPC access, user-scoped retrieval, edit invalidation, deletion reservation/cascade, retries |
| Browser workflows | 8 passed | Dashboard, task approval/completion, grounded Q&A navigation, transcript import, export, correction, microphone preview/stop/download, mobile overflow |
| Visual review | Completed | Desktop overview, live recording and mobile task screens inspected |

PostgreSQL checks run the actual migration SQL inside PGlite, with minimal Supabase auth/storage schemas. The unused vector extension is omitted. They do not validate Supabase Storage's HTTP service or actual OAuth behavior.

Browser tests use mocked HTTP/WebSocket responses, an isolated synthetic login and Chrome's fake microphone. The live audio unit test uses a generated sine wave and mocked ASR to validate FFmpeg decoding, the 30-second window and timestamp offsets. None of this establishes speech-recognition accuracy.

## Not yet measured

- Real Indian English or Hinglish WER across accents, speakers and noisy recordings.
- Automatic speaker attribution (not implemented).
- Real LLM action-item precision/recall or semantic citation support.
- Real end-to-end transcription/answer latency and cost.
- Hosted Supabase auth, bucket access, migration execution and object deletion.
- Multi-process concurrency/load, crash recovery, enterprise team-role access or production security audit.

No performance or accuracy percentage is claimed. The evaluation scorer and synthetic text references are provided so genuine predictions can be scored later. Aligned-speaker accuracy needs human speaker labels; optional latency_seconds and cost_usd must come from measured runs.

## Release boundaries

The implemented web MVP includes microphone capture, uploads, transcript import/editing, manual speaker labeling, extraction, task review, keyword-based cross-meeting Q&A, status/email draft downloads and account-owned privacy controls.

External integrations and the browser extension are left for the user. Automatic diarization, semantic vector retrieval, persistent contradiction tracking, scheduled notifications, organization RBAC and automatic retention remain future work. See README for operational limits.

Transcript edits intentionally reset extracted tasks; the UI warns before saving. Recordings are private and retained until deletion. Deletion can be retried after storage errors, and active processing blocks deletion. Provider-side retention is separate.


## Follow-up with real credentials

Real-service testing was subsequently performed. See [LIVE_VALIDATION.md](LIVE_VALIDATION.md) for the verified services, applied migrations, Gemini availability failures, and cleanup results. The original table above describes the earlier offline checks only.
