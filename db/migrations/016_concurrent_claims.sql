BEGIN;
-- Lock queue rows as well as meetings so PostgreSQL rechecks eligibility
-- after concurrent updates. SKIP LOCKED avoids waiting on either resource.
CREATE OR REPLACE FUNCTION public.claim_job() RETURNS SETOF public.jobs LANGUAGE plpgsql SECURITY INVOKER SET search_path='' AS $$
DECLARE j public.jobs%ROWTYPE;
BEGIN
 SELECT q.* INTO j FROM public.jobs q JOIN public.meetings m ON m.id=q.meeting_id
 WHERE m.status IN ('uploaded','processing') AND ((q.status='pending' AND q.next_run_at<=now()) OR (q.status='processing' AND COALESCE(q.lease_expires_at,'-infinity')<=now()))
 ORDER BY q.created_at,q.id LIMIT 1 FOR NO KEY UPDATE OF m, q SKIP LOCKED;
 IF NOT FOUND THEN RETURN; END IF;
 IF j.attempts>=3 THEN
  UPDATE public.jobs SET status='failed',failure_category='exhausted',error='Worker lease exhausted',next_run_at=now()+interval '1 minute',lease_token=NULL WHERE id=j.id;
  UPDATE public.meetings SET status='failed' WHERE id=j.meeting_id; RETURN;
 END IF;
 UPDATE public.jobs SET status='processing',attempts=attempts+1,error=NULL,lease_token=gen_random_uuid(),heartbeat_at=now(),lease_expires_at=now()+interval '2 minutes' WHERE id=j.id RETURNING * INTO j;
 UPDATE public.meetings SET status='processing' WHERE id=j.meeting_id;
 RETURN NEXT j;
END $$;
CREATE OR REPLACE FUNCTION public.claim_intelligence() RETURNS SETOF public.meeting_intelligence LANGUAGE plpgsql SECURITY INVOKER SET search_path='' AS $$
DECLARE j public.meeting_intelligence%ROWTYPE;
BEGIN
 SELECT q.* INTO j FROM public.meeting_intelligence q JOIN public.meetings m ON m.id=q.meeting_id
 WHERE m.status='ready' AND ((q.status='pending' AND q.next_run_at<=now()) OR (q.status='processing' AND COALESCE(q.lease_expires_at,'-infinity')<=now()))
 ORDER BY q.created_at,q.meeting_id LIMIT 1 FOR NO KEY UPDATE OF m, q SKIP LOCKED;
 IF NOT FOUND THEN RETURN; END IF;
 IF j.attempts>=3 THEN
  UPDATE public.meeting_intelligence SET status='failed',intelligence=NULL,failure_category='exhausted',error='Worker lease exhausted',next_run_at=now()+interval '1 minute',lease_token=NULL WHERE meeting_id=j.meeting_id; RETURN;
 END IF;
 UPDATE public.meeting_intelligence SET status='processing',attempts=attempts+1,error=NULL,lease_token=gen_random_uuid(),heartbeat_at=now(),lease_expires_at=now()+interval '2 minutes',
 source_revision=(SELECT transcript_revision FROM public.meetings WHERE id=j.meeting_id)
 WHERE meeting_id=j.meeting_id RETURNING * INTO j;
 RETURN NEXT j;
END $$;
COMMIT;
