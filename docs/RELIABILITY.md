# Reliability upgrade and recovery

This is a forward-only upgrade on `feat/web-mvp-live-recording`. No hosted migration, production deployment, merge or commit is authorized by this audit. Existing hosted migrations 010, 011 and 012 must not be edited or rerun.

## New migrations

**013_reliable_workflows.sql** adds stable transcript sequence indexes, transcript revisions, stale evidence and task suggestions, private task history, job lease tokens/expiry/heartbeats, retry schedules and retry-cycle limits. It replaces transcript editing with history-preserving invalidation, reconciles regenerated tasks conservatively, and commits transcription plus intelligence queueing atomically. Worker completion/failure operations require a live lease. Legacy unfenced completion RPC signatures remain present but return false.

**014_live_limits_and_storage.sql** adds private daily usage/session reservations, shared admission/heartbeat/close RPCs, durable recording-deletion reservations and retry scheduling. Uploads require an owned meeting in `recording` state and its exact reserved object path. A narrow helper in the non-exposed `private` schema uses `auth.uid()` and locks the parent meeting; deletion uses a conflicting lock. Client storage deletion is removed: use the existing authenticated API deletion endpoint. Final row deletion checks that storage metadata is gone.

All new public tables have RLS enabled and are denied to anonymous/authenticated direct clients. New operational RPCs are service-role only. The upload-policy helper is the single new SECURITY DEFINER function, necessary because authenticated clients cannot lock/update meeting rows themselves. It has an empty search path, a fixed operation, no caller-supplied user ID, and is not in an exposed API schema. Keep `private` out of Supabase's exposed schemas.

## Safe upgrade sequence (requires permission for hosted execution)

1. Verify migration history and take a restorable database backup plus a storage inventory. Validate this upgrade on an isolated staging copy with synthetic data first.
2. Stop old API and worker processes and pause ingestion. Do not mix old workers with the new schema: old intelligence failure code writes rows directly and does not understand lease fencing. Do not run the old backfill script during this upgrade.
3. With explicit owner permission, apply only 013 then 014, once. Each file is transactional. Record completion in the installation's migration history. Never rerun 010–012.
4. Install the updated API and both worker programs together. Preserve existing environment files; add optional reliability variables manually. Keep all service keys on the server.
5. Verify owner/foreign-owner reads, a synthetic import, extraction, task approval/completion, correction, lease expiry recovery and storage deletion. Review live quotas with two API instances. Re-enable ingestion only after these checks pass.

The migration backfills old segment ordering with `(start_ms,id)`. New imports retain their array order and recordings retain ASR segment order. Original paragraph order for historical equal-timestamp rows was never stored and cannot be recovered. Unverified timestamps stay zero placeholders for API compatibility; UI labels them as untimed.

## Recovery and rollback

- Prefer a corrective migration starting at 015. Do not reverse migrations by dropping history, sequence columns, tasks or recordings. Do not blindly roll application code back to the old unfenced workers.
- If an upgrade fails before a transaction commits, PostgreSQL rolls back that migration. Check the migration ledger and schema before retrying; do not assume both files failed.
- If new code needs to be stopped, stop ingestion/workers and keep the schema/data intact. Restore a backup only under a separate approved recovery plan: it would discard changes made after the backup and requires coordinating object storage.
- Abandoned jobs become claimable after a two-minute lease expires. Workers renew every 15 seconds. A stale token cannot renew, complete or fail its replacement. Three attempts exhaust a cycle. Temporary failures are delayed; configuration/request errors fail without automatic retry. The existing retry endpoints allow three additional owner-requested cycles after cooldown. No unlimited retry endpoint is added.
- A completed transcription cannot be downgraded by a later queue call: queueing is part of its completion transaction. If queueing rejects, the entire completion rolls back and the job remains retryable/failed according to the worker result. No partial ready meeting is published.
- Transcript corrections retain task IDs, approval/completion, edits and prior snapshots. Existing tasks receive suggestions; ambiguous matches remain visible in intelligence. Matching is conservative text/evidence matching, not semantic identity proof. Distinct commitments in the same excerpt can need human reconciliation. Unmatched historical tasks remain in place; do not infer they are cancelled.
- Deletion immediately reserves the meeting and fences processing. Storage removal precedes final relational deletion. If storage/DB cleanup fails, the reservation remains with a redacted error. The transcription worker retries due reservations in bounded batches; the owner can retry DELETE too. Existing signed playback URLs can remain usable until their five-minute expiry or object removal. Actual object-store HTTP races still require staging validation.

## Runtime budgets and cleanup

Gemini uses one request budget across primary/fallback models (default three, hard cap six), a per-request timeout (45 seconds default, cap 120 seconds), and exponential delays with jitter capped at eight seconds. SDK retries are disabled. Configure fallback IDs explicitly; no model availability is assumed. 429, transient server errors, transport failures and timeouts are temporary. Invalid credentials/request configuration are permanent. A missing configured model may try a configured fallback. Q&A uses a generation call and a separate semantic review call, each with its own bounded budget; this increases cost and latency.

Live defaults: two simultaneous sessions/user, 7,200 seconds/day (UTC), 1,800 seconds/session, 25 MiB/frame, eight seconds between previews, 120-second idle timeout. Reservations are shared across API instances and end at UTC midnight. Heartbeats renew them; closing refunds unused time. Crashed reservations expire and are reconciled on the next admission. Quotas cover preview connection time, not final uploads or all provider spending. Daily aggregate rows contain no transcript/audio, but have no automatic retention policy.

FFmpeg accepts only supported media demuxers and file/pipe protocols, blocking network/playlist inputs. Preview decoding is bounded to allowed elapsed duration plus a small container grace; oversized decoded input is rejected before ASR. Decoder/provider timeouts bound work. A process-wide semaphore limits active previews. Python cannot cancel a running thread on WebSocket disconnect: a bounded operation may finish after disconnect; its semaphore and temporary files are released in `finally`/context managers. Use container CPU/memory limits and ingress connection limits for broader abuse protection.

## Security and grounding boundaries

Every authenticated REST route checks the current user. Meeting operations use owned parent rows; task lookups join owned meetings. Service-role queue/edit/delete RPCs receive user IDs from authentication, never client input. RLS is defense in depth for direct clients; service-role calls still require API checks. Tests cover anonymous access, foreign-object rejection and SQL RLS, but do not replace a live Supabase auth/storage audit.

Source-ID validation proves only that a source was retrieved. Q&A separately asks a model to verify entailment and contradictions, rejects missing/duplicate verification indexes, and drops rejected claims. `evidence_validation` reports `source_ids_valid` separately from `semantic_support=model_checked_not_guaranteed`. Prompt-injection and misleading-citation tests exercise this control flow with mocked models. They do not measure adversarial robustness or establish actual semantic accuracy. Always retain source inspection and human review.

Operational logging stores safe categories and identifiers rather than transcripts, tokens, signed URLs or provider exception text. Do not enable HTTP debug logging in environments with credentials. Secret-pattern checks are useful but cannot prove that every possible secret format is absent.
