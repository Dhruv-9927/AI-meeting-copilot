# Persistent Linux staging configuration

Both Linux images ran locally under Docker Desktop with the WSL 2 backend. No hosted deployment was made. No service executes SQL migrations on startup. See docs/RELEASE_RESULTS.md for test scope and remaining gates. Compose sets SUPABASE_PUBLIC_URL for API playback from the browser Supabase origin. Use a trusted origin without a path that serves the same storage bucket and signing keys as the backend.

The backend image contains FFmpeg, locked Python requirements and the shared packages. Compose runs API, transcription/deletion recovery, and intelligence as separate persistent non-root processes. Runtime secrets are mounted, then loaded by the entrypoint without printing values. The web image receives public build arguments only. Docker context excludes environment files, recordings, keys and generated directories. Keep the server secret outside the repository/build context.

From the source root, set these variables locally (do not put provider keys in the shell command history):

- `STAGING_SERVER_ENV`: absolute path to the private server environment file.
- `STAGING_PUBLIC_SUPABASE_URL`: URL reachable by the browser.
- `STAGING_PUBLIC_SUPABASE_KEY`: public/publishable key only.
- `STAGING_PUBLIC_API_URL`: browser API URL, initially `http://localhost:8000`.

After explicit approval to run this local container environment:

```sh
docker compose -f deploy/compose.yaml config --quiet
docker compose -f deploy/compose.yaml build
docker compose -f deploy/compose.yaml up -d
docker compose -f deploy/compose.yaml ps
```

Do not print expanded Compose configuration with secrets. Protect the secret file with host permissions and ensure it is readable by container UID 10001; local Compose file-backed secrets may retain host permissions. Docker administrators can access containers/secrets. Pin tested base image digests before a production release; tags here are preparation defaults, not immutable production references.

Local Supabase note: inside containers, `localhost` points to the container. Docker Desktop may expose host loopback services through `host.docker.internal`; test it. On Linux, a loopback-bound local Supabase port may not be reachable through the host gateway. Prefer running API/workers directly on the host for fully local Supabase validation, or deliberately configure a private shared Docker network and server endpoint. Do not expose the database publicly to work around routing. Browser and server Supabase URLs may differ; credentials must still identify the same isolated stack.

Ports bind to host loopback only. A Linux staging server needs a separately configured HTTPS reverse proxy. Forward frontend traffic to localhost:3000 and API/WSS to localhost:8000. Configure WebSocket Upgrade/Connection forwarding, at least a 2,000-second socket read timeout for the default session, a 26 MiB request limit, and unbuffered live traffic. Set FRONTEND_URL to the exact HTTPS web origin and public API URL to its HTTPS API origin. TLS certificates/domain provisioning are not performed by this configuration.

Workers are restarted when their processes exit. Monitor pending queue age, leases, failed jobs and exhausted deletion reservations; API health does not prove worker progress. Stop/restart may interrupt work: token fencing and lease expiry recover it. Media temp directories disappear on restart. Backend memory/CPU/tmpfs settings are initial bounds, not load-test results. Logs rotate and must not contain provider text, recordings or tokens.

Stop these services with `docker compose -f deploy/compose.yaml stop`. Do not remove Supabase volumes or reset a database as routine cleanup. Container build, Linux runtime, image vulnerability scans and real provider tests remain release gates.
