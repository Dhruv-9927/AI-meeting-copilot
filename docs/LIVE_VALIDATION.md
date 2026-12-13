# Live service verification — 11 December 2026

Configuration was read from the user-edited README, moved into the project .env and apps/web/.env.local, and removed from the README. Secret values are not included in this report or the downloadable source ZIP.

## Confirmed with real services

- Supabase email/password sign-in with two temporary, email-confirmed test accounts.
- Meeting row isolation and private recording isolation between those accounts.
- Recording upload, download and deletion.
- Groq Whisper transcription of synthetic spoken English.
- Authenticated WebSocket preview using a synthetic WebM recording and real Groq transcription.
- Recording creation, storage upload, queueing, worker processing and timestamped transcript persistence.
- Task approval enforcement and completion against the real database.
- Authenticated meeting export.
- Transcript correction and invalidation of extracted tasks.
- API deletion of recording and dependent meeting data.
- Plain-text transcript import without fabricated timestamps, and cancellation/deletion of its pending extraction.

Migrations 010, 011 and 012 were applied to the configured ai-meeting-copilot-india Supabase project after inspecting its schema. Existing meeting content was not used as test data.

## Gemini: partially verified, currently unreliable

The API key authenticates and lists models. gemini-2.5-flash-lite returned 404 for generation. gemini-3.1-flash-lite successfully extracted two action items and one decision from the synthetic transcript, and is now the configured local model.

Subsequent background extraction attempts failed with provider ServerError responses. Q&A calls also returned provider 503 errors, surfaced by the API as 502. Other listed models tested returned high-demand/temporary availability errors.

Therefore reliable summary generation, persisted AI extraction through the complete worker flow, and live grounded Q&A are NOT signed off. Existing offline tests still verify their application logic, but they do not replace a successful live run.

## Test scope and cleanup

The synthetic speech is a short computer-generated English recording. This is not an Indian-accent/Hinglish benchmark. Actual human microphone permission and capture were not exercised in these service tests; microphone UI capture had previously passed with Chrome's fake microphone.

All temporary test accounts, meetings and stored recordings were removed. Database verification found zero remaining test users and meetings. Existing user meetings were preserved.

## Existing Supabase advisories

These warnings were present before the migrations and remain unchanged:

- [Leaked-password protection is disabled](https://supabase.com/docs/guides/auth/password-security#password-strength-and-leaked-password-protection).
- [The vector extension is installed in the public schema](https://supabase.com/docs/guides/database/database-linter?lint=0014_extension_in_public).

These are separate from the provider availability issue.


## Follow-up retry after Supabase connection confirmation

The direct Gemini Q&A check subsequently passed and returned one source-grounded claim from the synthetic transcript. The independent extraction retry still returned ServerError 503. This establishes that Q&A can succeed with the configured model, but does not establish reliable provider availability or a complete worker extraction pass. The Supabase migration and database results above remain valid.

## Controlled diagnosis

Using the same configured key and gemini-3.1-flash-lite model, with SDK retries disabled for this comparison:

- Basic one-word request: HTTP 503 after 1.56 seconds; provider message reported high demand.
- Simple structured JSON request: passed in 10.62 seconds.
- Full application extraction schema and system prompt: passed in 1.76 seconds, returning two tasks.

This demonstrates intermittent provider availability rather than a consistently invalid extraction schema or key. The full extraction request can succeed unchanged. No project-wide outage or quota exhaustion was established. Google's [API error reference](https://aistudio.google.com/docs/api-errors) describes 503 as temporary overload or unavailability. The existing SDK already retries transient failures; prolonged failures can still exhaust the worker's three job attempts.
