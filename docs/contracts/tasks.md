# Task Management API Contract

## Authentication

All endpoints require a valid Supabase access token.

Authorization: Bearer ACCESS_TOKEN

Users can only access tasks belonging to meetings they own.

## Task Object

| Field | Type |
|---|---|
| id | UUID |
| meeting_id | UUID |
| meeting_title | string |
| text | string |
| owner_name | string or null |
| due_text | string or null |
| due_at | ISO 8601 datetime or null |
| status | open or done |
| needs_review | boolean |
| evidence_segment_ids | UUID array |
| created_at | ISO 8601 datetime |

## GET /tasks

Returns an array of all tasks belonging to the authenticated user's meetings.

Returns an empty array when no tasks exist.

Success: HTTP 200.

## GET /meetings/{meeting_id}/tasks

Returns an array of tasks belonging to the specified meeting.

Success: HTTP 200.

Meeting not found or not owned by the authenticated user: HTTP 404.

## PATCH /tasks/{task_id}

Updates an existing task.

Allowed fields:

- text
- owner_name
- due_at
- status

All fields are optional, but at least one must be supplied.

Explicit null clears nullable fields.

Returns the updated task object.

Success: HTTP 200.

Invalid input: HTTP 422.

Task not found or unauthorized ownership: HTTP 404.

## POST /tasks/{task_id}/approve

Approves an AI-generated task.

No request body required.

Sets needs_review to false and records the approving user.

Returns the updated task object.

Approval does not change task completion status.

Repeated approval must be safe.

Success: HTTP 200.

## Business Rules

- All AI-generated tasks initially require human review.
- New tasks initially have status open.
- Missing owners remain null.
- Missing or ambiguous deadlines remain null.
- Original AI-extracted deadline text is preserved.
- Deadlines are stored in UTC and displayed in Asia/Kolkata.
- Editing a task's description, owner or deadline requires renewed review.
- Completing a task requires prior approval.
- Duplicate processing must not create duplicate tasks.
- Existing human edits must not be overwritten by repeated AI processing.
- Evidence references must belong to the source meeting.
- Task ownership is determined through the parent meeting.

## Error Responses

401: Missing or invalid authentication.

404: Resource not found or not owned by the user.

409: Operation conflicts with the current task state.

422: Invalid request data.

500: Unexpected server error.