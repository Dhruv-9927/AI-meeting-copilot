# Live microphone protocol

Connect to `/live` using `ws://localhost:8000/live` locally or WSS in deployment. The Origin must match FRONTEND_URL (defaults to localhost:3000 when FRONTEND_URL is unset).

Within ten seconds, send a JSON message:

```json
{"token":"SUPABASE_ACCESS_TOKEN","consent":true,"format":"webm"}
```

Supported formats are webm and mp4. Never put tokens in the URL. On successful validation the server replies `{"type":"ready","max_seconds":1800}` (the duration may be shorter when daily quota is nearly exhausted).

Send binary cumulative MediaRecorder containers at most once every eight seconds. The web client sends every twelve seconds, and waits for the previous result. Individual recorder chunks must not be sent as independent containers. Maximum message size is 25 MiB; configure the ASGI server's WebSocket size limit accordingly.

The server replies:

```json
{
  "type": "transcript",
  "window_start_ms": 12000,
  "segments": [{"start_ms":13000,"end_ms":14500,"text":"Example","speaker_label":null}]
}
```

Replace provisional segments overlapping the returned window. Keep earlier segments whose end_ms is at or before window_start_ms. Preview requests do not create persisted meetings. After stopping, use the normal authenticated recording upload and processing endpoints for a final full transcript.

Recoverable processing errors return `{"type":"error","message":"..."}`. A closed preview connection does not discard the local recording. Invalid origin, token or consent closes with 1008; oversized frames close with 1009. Idle connections time out after 120 seconds and sessions are limited to 30 minutes. The browser holds a downloadable recording until navigation; no persistent local recovery is implemented.


Admission uses shared database reservations, defaulting to two sessions per user and 7,200 preview seconds per UTC day. Server configuration can lower these limits. A reservation is renewed while connected and unused time is refunded on close; crashed reservations expire and are reconciled on admission. Sessions end at UTC midnight. Malformed messages close with 1008. Provider/decoder errors are recoverable preview errors, and provider resources have bounded timeouts. Quotas measure preview connection time, not saved recording duration or total provider cost. Local recording can continue after preview admission is denied.
