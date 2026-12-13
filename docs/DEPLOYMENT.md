# Deployment compatibility assessment — 12 December 2026

No deployment was performed. This checkout has no Vercel project configuration/link metadata, Docker image or persistent-worker service manifest. The hosted project's plan, root directory, environment values, logs and currently deployed commit were not available for inspection. This is a code/configuration compatibility assessment, not a successful hosted runtime test.

## Current constraints

| Component | Assessment |
| --- | --- |
| Next.js frontend | Appropriate for a Vercel web project rooted at `apps/web`; production build is tested separately in VALIDATION.md. Set the public API URL to the external API origin and use only the public Supabase key. |
| FastAPI WebSocket route | Current Vercel documentation says native WebSockets, including Python/FastAPI, are available in public beta. The old blanket claim that Vercel cannot host WebSockets is no longer correct. The current application's accumulated-audio sessions still need duration, frame-size, reconnect and resource testing on the specific project. |
| Session lifetime | Documented Fluid limits are 300 seconds on Hobby; Pro/Enterprise can configure 800 seconds, with a 1,800-second extended maximum in beta. A default 30-minute preview therefore does not fit ordinary defaults, and disconnects remain expected. Local recording survives preview disconnects. |
| FFmpeg | The code invokes a system `ffmpeg` executable and writes temporary media. The repository does not bundle a Linux binary or prove it exists on the deployed runtime. Explicitly package and test the binary/libraries, temporary-disk budget, memory and subprocess behavior. A successful Next.js build proves none of these. |
| Shared Python modules | API and worker code import `packages.engine`/`packages.schemas` from the repository root; API/worker entrypoints also use local `database` imports. Deploying only `apps/api` without the shared packages and root requirements breaks this layout. Bundle from the repository root with a documented entrypoint. |
| Workers | The two existing programs use persistent polling loops. They need supervised processes with shutdown/restart handling. The current repository does not wire these loops into a Vercel background-worker product. Do not start them inside an HTTP request or assume an ordinary function invocation persists indefinitely. |
| Database and storage | Supabase remains the shared durable queue/lease/quota store and private object store. New migrations need a coordinated, explicitly approved rollout before new API/workers start. |

Platform details above were checked against [Vercel WebSocket guidance](https://vercel.com/kb/guide/do-vercel-serverless-functions-support-websocket-connections), [function limits](https://vercel.com/docs/functions/limitations) and [Python runtime documentation](https://vercel.com/docs/functions/runtimes/python). Beta capabilities and project settings must be rechecked before deployment. Python bundles currently have a documented 500 MB standard limit, with larger bundles in beta; this does not guarantee FFmpeg compatibility.

## Proposed architecture

Keep Next.js on Vercel. Run the FastAPI ASGI API as a supervised Linux container behind HTTPS/WSS ingress supporting the configured session duration and 25 MiB WebSocket frames. Run transcription/deletion recovery and intelligence as separate persistent worker services from the same versioned image. Include pinned Python requirements, the whole `packages` directory and FFmpeg in that image. Use ephemeral per-job disk, constrained CPU/memory and a non-root runtime. Use Supabase for auth, private storage, metadata, leases and shared quotas. No new managed queue is required for this MVP.

API command from the repository root:

```sh
python -m uvicorn main:app --app-dir apps/api --host 0.0.0.0 --port 8000 --ws-max-size 26214400 --ws-max-queue 2
```

Worker commands from the same root:

```sh
python apps/worker/main.py
python apps/worker/intelligence_worker.py
```

Use a container host with persistent services; choosing/provisioning a vendor is outside this audit. Set `FRONTEND_URL` to the actual HTTPS frontend origin and `NEXT_PUBLIC_API_URL` to the API's HTTPS origin. Do not place service/provider keys in the frontend build. Configure ingress connection limits and API request timeouts for bounded Q&A retries. Monitor lease age, queue delay, exhausted jobs, deletion reservations, live admission failures and provider costs without logging content or tokens.

Before any production approval: verify the current Vercel plan/settings, run isolated staging auth/storage and real-provider checks with consented synthetic recordings, perform load/resource tests, prove storage deletion under real concurrent uploads, establish backup/recovery procedures, and review migration results. No deployment or hosted migration should be triggered by this document.
