# Status definitions

## Meetings

- recording: record created, upload not yet queued. This does not indicate an active browser microphone session.
- uploaded: uploaded recording queued for processing.
- processing: transcription worker has claimed the job.
- ready: transcript available; intelligence has its own independent status.
- failed: transcription failed; retry up to the job's three-attempt cap.
- deleting: deletion reserved; new processing is blocked. If storage removal fails, retry deletion.

## Jobs

pending → processing → completed or failed. One transcription job exists per meeting. Retrying a failed job reuses it and preserves its attempt count. A process crash can leave a job processing; lease-based recovery is not implemented.

## Intelligence

pending → processing → ready or failed. Failed extraction can be retried up to three attempts. Import and successful transcription queue extraction automatically. Transcript correction removes the old intelligence and tasks, requiring fresh extraction.

## Tasks

open or done, with an independent needs_review flag. Extracted and edited tasks need approval. Reviewed tasks can be completed or reopened. Changes to text, owner or deadline reopen the task and remove its approval.
