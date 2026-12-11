# Live microphone protocol

Connect to `/live` using `ws://localhost:8000/live` locally or WSS in deployment. The Origin must match FRONTEND_URL (localhost:3000 is also allowed for development).

Within ten seconds, send a JSON message:

```json
{"token":"SUPABASE_ACCESS_TOKEN","consent":true,"format":"webm"}
```

Supported formats are webm and mp4. Never put tokens in the URL. On successful validation the server replies `{"type":"ready"}`.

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
