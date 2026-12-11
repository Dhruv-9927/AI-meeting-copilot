# Implemented API contract

FastAPI OpenAPI at /docs is the source for request schemas. All endpoints below except /, /health and /health/database require a Supabase bearer access token. File bytes go directly to private Supabase Storage, not a REST multipart endpoint.

| Method | Path | Behavior |
| --- | --- | --- |
| GET | /auth/me | Current authenticated user ID |
| POST | /meetings | Create upload record: title, extension, consent=true, optional timezone-aware meeting_at |
| GET | /meetings | List the user's meetings |
| GET | /meetings/{id} | Owned meeting metadata |
| POST | /meetings/{id}/process | Validate uploaded object, queue transcription; retry failed jobs up to 3 attempts |
| GET | /meetings/{id}/segments | Ordered transcript excerpts |
| POST | /transcripts | Atomically create a ready meeting, segments and pending extraction |
| PATCH | /meetings/{id}/segments/{sid} | Correct text/speaker using expected_text and expected_speaker; invalidate tasks/intelligence |
| GET | /meetings/{id}/intelligence | status and structured intelligence |
| POST | /meetings/{id}/intelligence | Request extraction or retry, up to 3 attempts |
| GET | /tasks | Tasks belonging to the current user's meetings |
| GET | /meetings/{id}/tasks | Tasks for an owned meeting |
| PATCH | /tasks/{id} | Edit text, owner_name, due_at or status=open/done |
| POST | /tasks/{id}/approve | Human approval; required before completing extracted tasks |
| POST | /ask | question and optional meeting_id; keyword retrieval, grounded claims, evidence |
| GET | /meetings/{id}/audio | Private signed recording URL, valid for 300 seconds |
| GET | /meetings/{id}/export | Meeting, transcript, AI output and task JSON |
| DELETE | /meetings/{id} | Reserve deletion, remove recording, cascade-delete database records |
| WebSocket | /live | Authenticated microphone previews; see live.md |

Task edits clear approval and reopen a task. Updates and approval use optimistic comparisons so concurrent changes produce 409. Transcript edits require a fresh expected text/speaker pair and are rejected while extraction is running.

No /search, /usage, /account-data, /extraction or /action-items routes are implemented. Account-wide export is composed by the frontend from owned meeting exports. No external message is sent by these endpoints.

## Q&A response

```json
{
  "claims": [
    {
      "text": "Asha owns the launch plan.",
      "sources": [
        {"id":"segment UUID","meeting_id":"meeting UUID","title":"Launch review","text":"Source text","start_ms":12000,"end_ms":18000,"speaker_label":"Asha","timestamp_verified":true}
      ]
    }
  ],
  "insufficient_evidence": false,
  "retrieval": "keyword",
  "searched_segments": 1
}
```

An empty claims array with insufficient_evidence=true means there was no sufficient retrieved evidence. Citations are resolved by the server from authorized source rows. Untimed imported text has timestamp_verified=false.

## Errors and dates

Errors use FastAPI's `{"detail":"message"}` format (422 validation errors may have an array of details). Typical statuses: 401 missing/invalid authentication, 404 absent or unowned resource, 409 conflicting edits/processing/retry limits, 422 invalid input, 502/503 unavailable AI output. No production HTTP rate limiter is supplied.

All absolute input datetimes must include a timezone. Storage uses timestamptz; the UI displays IST. Recording timestamps are nonnegative milliseconds. The meeting_at field supplies the reference date for relative task deadlines.
