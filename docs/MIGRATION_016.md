# 016 concurrent claims • local record

Only private-supabase_db_copilot-local-release-1213 in desktop-linux was upgraded in place. Before the change, claim_job and claim_intelligence both used meeting-only locks. The reviewed 016_concurrent_claims.sql hash was 3b42af1a910accfeb4877f63a246cd8eec873f95c7a95df0ae63c208d26d10f4.

Backup under work/local-release/pre016 on the staging machine, outside the repository, with access restricted to the current Windows user. Keep this directory private. It also contains runtime settings that must never be uploaded.

- before.dump is a pg_dump custom-format archive of postgres, SHA-256 d1d34cfadfc899ef30e7d89eb745bc3ebfd8502afe25ef98da47d40d2ff695ec.
- objects.tar is the local Storage /mnt snapshot, SHA-256 4baf3f6a94eefcdbcbab4c76daf711af8541915ce09be13651853670f006f7bb.

pg_restore read the archive to a null output successfully. The tar directory and nonempty content were checked. Neither was restored into a new database. They are separate snapshots, not an atomic cross-service backup. No processing jobs were observed before capture. Cluster-wide roles and server configuration are outside pg_dump.

Applied exactly the reviewed transaction using psql with ON_ERROR_STOP. The two queue functions now lock both meeting and queue rows using FOR NO KEY UPDATE OF m, q SKIP LOCKED. Both were verified in pg_proc. Anonymous and authenticated execution were denied and service_role execution allowed. Existing meeting and Storage metadata fingerprints matched immediately before and after. SQL tests in disposable databases covered fresh and upgrade paths. The local application database did not replay 001–015.

The lock prevents concurrent selection of a row while its claim transaction holds the lock. The queue eligibility predicate is rechecked for a changed row. Ordering is best effort. Lease expiry permits retries. This is not exactly-once delivery to an external provider. Heartbeats and token validation remain necessary.

If recovery is needed, stop intake and workers, preserve the latest local state and reconcile writes since backup. Restore database and media to a separate compatible Supabase installation with matching roles and configuration. Validate auth mappings, grants, RLS, object hashes, task history and queue state. Verify that deleted recordings stay deleted before cutover. Do not overwrite current data with the snapshot. Prefer forward-only migration 017 for any further correction. Any hosted operation requires separate approval.
