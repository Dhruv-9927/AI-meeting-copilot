# Meeting Intelligence API Contract

## Endpoints

GET /meetings/{id}/intelligence
POST /meetings/{id}/intelligence

Both endpoints require an authenticated user.
Users may only access their own meetings.

## Response

{
  "status": "ready",
  "intelligence": {
    "summary": "Meeting overview",
    "minutes": ["Discussion point"],
    "decisions": [
      {
        "text": "Confirmed decision",
        "evidence_segment_ids": ["segment-uuid"]
      }
    ],
    "action_items": [
      {
        "text": "Complete backend APIs",
        "owner_name": "Dhruv",
        "due_text": "Friday",
        "needs_review": true,
        "evidence_segment_ids": ["segment-uuid"]
      }
    ],
    "open_questions": [
      {
        "text": "Where should the worker be deployed?",
        "evidence_segment_ids": ["segment-uuid"]
      }
    ],
    "async_update": "Short written meeting update"
  }
}

## Intelligence statuses

- pending: Not generated or waiting for worker.
- processing: AI generation in progress.
- ready: Intelligence successfully generated.
- failed: Intelligence generation failed.

For non-ready statuses, intelligence is null.

## Rules

- Never invent tasks, owners or deadlines.
- Missing owners and deadlines must be null.
- Evidence IDs must belong to the current meeting.
- AI-generated tasks require human review.
- POST requests must not create duplicate jobs.
- Intelligence failure must not affect the transcript.
- Relative deadline normalization is deferred to Day 5.
- Generation is explicitly requested through POST in Day 4.