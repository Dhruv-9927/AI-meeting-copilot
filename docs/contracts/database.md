# Database Contract

Database: PostgreSQL (Supabase)

## 1. Meetings Table

Stores information about each meeting.

| Field | Data Type | Description |
|---|---|---|
| id | UUID | Unique meeting ID |
| user_id | UUID | User who owns the meeting |
| title | TEXT | Meeting title |
| status | TEXT | Current meeting status |
| audio_path | TEXT | Audio storage location |
| consent_at | TIMESTAMPTZ | Recording consent timestamp |
| created_at | TIMESTAMPTZ | Meeting creation time |
| meeting_at | TIMESTAMPTZ | Actual meeting time used for deadline interpretation |
| source | TEXT | recording or transcript |

## 2. Segments Table

Stores timestamped parts of a meeting transcript.

| Field | Data Type | Description |
|---|---|---|
| id | UUID | Unique segment ID |
| meeting_id | UUID | Associated meeting |
| start_ms | INTEGER | Starting time in milliseconds |
| end_ms | INTEGER | Ending time in milliseconds |
| text | TEXT | Transcribed text |
| speaker_label | TEXT | Speaker label, if available |
| edited | BOOLEAN | Whether the transcript was edited |
| timestamp_verified | BOOLEAN | Timestamps available; false for plain-text imports |

## 3. Action Items Table

Stores tasks extracted from meetings.

| Field | Data Type | Description |
|---|---|---|
| id | UUID | Unique task ID |
| meeting_id | UUID | Associated meeting |
| text | TEXT | Task description |
| owner_name | TEXT | Assigned person's name |
| owner_user_id | UUID | Assigned user, if known |
| due_at | TIMESTAMPTZ | Confirmed deadline |
| due_text | TEXT | Original deadline mentioned |
| status | TEXT | open or done |
| needs_review | BOOLEAN | Requires human verification |
| evidence_segment_ids | UUID[] | Supporting transcript segments |
| approved_by | UUID | User who approved the task |
| created_at | TIMESTAMPTZ | Task creation time |

## 4. Jobs Table

Tracks background AI processing.

| Field | Data Type | Description |
|---|---|---|
| id | UUID | Unique job ID |
| meeting_id | UUID | Associated meeting |
| status | TEXT | Current job status |
| attempts | INTEGER | Number of processing attempts |
| error | TEXT | Processing error message |
| created_at | TIMESTAMPTZ | Job creation time |

## Relationships

- One user can have multiple meetings.
- One meeting can have multiple transcript segments.
- One meeting can have multiple action items.
- One meeting has at most one transcription job, reused on retry, and one meeting_intelligence record.

## Database Rules

- Use UUIDs for primary keys.
- Use UTC for stored timestamps.
- Use milliseconds for audio timestamps.
- Enable Row Level Security.
- Users must not access other users' private meetings.
- Delete dependent records when a meeting is deleted.
- Keep audio files in private storage.
- Follow the status definitions in statuses.md.
