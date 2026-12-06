# API Contract

## General Rules

- Backend framework: FastAPI
- Local backend URL: http://localhost:8000
- Request and response format: JSON, except file uploads.
- Authentication: Supabase JWT Bearer Token
- All private endpoints require authentication.
- Users can only access authorized meeting data.
- Use UUIDs for resource IDs.
- Use UTC for timestamps.
- Use milliseconds for audio timestamps.

## 1. System API

| Method | Endpoint | Purpose |
|---|---|---|
| GET | /health | Check whether the backend is running |

## 2. Meeting APIs

| Method | Endpoint | Purpose |
|---|---|---|
| POST | /meetings | Create a meeting |
| GET | /meetings | Get all authorized meetings |
| GET | /meetings/{id} | Get meeting details |
| DELETE | /meetings/{id} | Delete a meeting and its data |
| POST | /meetings/{id}/process | Start AI processing |

## 3. Transcript APIs

| Method | Endpoint | Purpose |
|---|---|---|
| GET | /meetings/{id}/segments | Get timestamped transcript segments |

## 4. AI Extraction APIs

| Method | Endpoint | Purpose |
|---|---|---|
| GET | /meetings/{id}/extraction | Get summary, decisions, tasks and open questions |

## 5. Task APIs

| Method | Endpoint | Purpose |
|---|---|---|
| GET | /tasks | Get authorized tasks |
| PATCH | /action-items/{id} | Update a task |
| POST | /action-items/{id}/approve | Approve an AI-generated task |

## 6. AI Search and Chat APIs

| Method | Endpoint | Purpose |
|---|---|---|
| POST | /search | Search previous meetings |
| POST | /ask | Ask questions about meetings |

AI answers must include supporting evidence.
If sufficient evidence is unavailable, return not_found.

## 7. Account and Usage APIs

| Method | Endpoint | Purpose |
|---|---|---|
| GET | /usage | Get account usage |
| DELETE | /account-data | Delete personal application data |

## Example Meeting Response

GET /meetings/{id}

{
  "id": "550e8400-e29b-41d4-a716-446655440000",
  "title": "Project Planning Meeting",
  "status": "ready"
}

## Standard Error Response

{
  "error": {
    "code": "MEETING_NOT_FOUND",
    "message": "Meeting does not exist or is not accessible."
  }
}

## HTTP Status Codes

- 200: Request successful
- 201: Resource created
- 202: Processing accepted
- 400: Invalid request
- 401: Authentication required
- 403: Access denied
- 404: Resource not found
- 409: Conflict
- 422: Validation failed
- 429: Usage limit exceeded
- 500: Internal server error

## Security Rules

- Validate authentication on private endpoints.
- Verify resource ownership and access permissions.
- Never expose secret API keys.
- Require consent before cloud audio processing.
- Never invent task owners, deadlines or meeting evidence.
- Never send external messages without user approval.

## Implementation Note

These endpoints are planned interfaces.
They will be implemented gradually during development.
Detailed request and response schemas will be finalized
before implementing each feature.
