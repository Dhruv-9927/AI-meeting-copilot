BEGIN;

ALTER TABLE public.segments ADD COLUMN sequence_index integer;
WITH ordered AS (SELECT id,row_number() OVER(PARTITION BY meeting_id ORDER BY start_ms,id)-1 AS n FROM public.segments)
UPDATE public.segments s SET sequence_index=o.n FROM ordered o WHERE s.id=o.id;
ALTER TABLE public.segments ALTER COLUMN sequence_index SET NOT NULL;
ALTER TABLE public.segments ADD CHECK(sequence_index>=0);
CREATE UNIQUE INDEX segments_sequence ON public.segments(meeting_id,sequence_index);
ALTER TABLE public.meetings ADD COLUMN transcript_revision integer NOT NULL DEFAULT 0;
ALTER TABLE public.action_items ADD COLUMN evidence_stale boolean NOT NULL DEFAULT false,
 ADD COLUMN manually_edited boolean NOT NULL DEFAULT false, ADD COLUMN suggested_update jsonb,
 ADD COLUMN version bigint NOT NULL DEFAULT 0;
ALTER TABLE public.meeting_intelligence ADD COLUMN is_stale boolean NOT NULL DEFAULT false,
 ADD COLUMN last_intelligence jsonb, ADD COLUMN source_revision integer NOT NULL DEFAULT 0,
 ADD COLUMN reconciliation_suggestions jsonb NOT NULL DEFAULT '[]';

-- Uniform lease fields on both durable queues. Old in-flight workers are deliberately fenced.
ALTER TABLE public.jobs ADD COLUMN lease_token uuid, ADD COLUMN lease_expires_at timestamptz,
 ADD COLUMN heartbeat_at timestamptz, ADD COLUMN next_run_at timestamptz NOT NULL DEFAULT now(),
 ADD COLUMN retry_cycles integer NOT NULL DEFAULT 0, ADD COLUMN failure_category text;
ALTER TABLE public.meeting_intelligence ADD COLUMN lease_token uuid, ADD COLUMN lease_expires_at timestamptz,
 ADD COLUMN heartbeat_at timestamptz, ADD COLUMN next_run_at timestamptz NOT NULL DEFAULT now(),
 ADD COLUMN retry_cycles integer NOT NULL DEFAULT 0, ADD COLUMN failure_category text;
CREATE INDEX jobs_recovery ON public.jobs(next_run_at,lease_expires_at) WHERE status IN ('pending','processing');
CREATE INDEX intelligence_recovery ON public.meeting_intelligence(next_run_at,lease_expires_at) WHERE status IN ('pending','processing');

CREATE TABLE public.task_history(id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 task_id uuid NOT NULL REFERENCES public.action_items(id) ON DELETE CASCADE,
 meeting_id uuid NOT NULL REFERENCES public.meetings(id) ON DELETE CASCADE,
 changed_at timestamptz NOT NULL DEFAULT now(), before_state jsonb, after_state jsonb NOT NULL);
ALTER TABLE public.task_history ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.task_history FROM PUBLIC,anon,authenticated;
GRANT ALL ON public.task_history TO service_role;
CREATE INDEX task_history_meeting ON public.task_history(meeting_id,changed_at,id);
CREATE FUNCTION public.bump_task_version() RETURNS trigger LANGUAGE plpgsql SECURITY INVOKER SET search_path='' AS $$
BEGIN NEW.version:=OLD.version+1; RETURN NEW; END $$;
CREATE TRIGGER task_version BEFORE UPDATE ON public.action_items FOR EACH ROW EXECUTE FUNCTION public.bump_task_version();
REVOKE ALL ON FUNCTION public.bump_task_version() FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.bump_task_version() TO service_role;
CREATE FUNCTION public.record_task_history() RETURNS trigger LANGUAGE plpgsql SECURITY INVOKER SET search_path='' AS $$
BEGIN
 IF TG_OP='INSERT' OR to_jsonb(OLD) IS DISTINCT FROM to_jsonb(NEW) THEN
 INSERT INTO public.task_history(task_id,meeting_id,before_state,after_state)
 VALUES(NEW.id,NEW.meeting_id,CASE WHEN TG_OP='UPDATE' THEN to_jsonb(OLD) ELSE NULL END,to_jsonb(NEW)); END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER task_history_changes AFTER INSERT OR UPDATE ON public.action_items FOR EACH ROW EXECUTE FUNCTION public.record_task_history();

CREATE OR REPLACE FUNCTION public.queue_intelligence(p_meeting_id uuid,p_user_id uuid)
RETURNS boolean LANGUAGE plpgsql SECURITY INVOKER SET search_path='' AS $$
BEGIN
 PERFORM 1 FROM public.meetings WHERE id=p_meeting_id AND user_id=p_user_id AND status='ready' FOR NO KEY UPDATE;
 IF NOT FOUND THEN RETURN false; END IF;
 INSERT INTO public.meeting_intelligence(meeting_id) VALUES(p_meeting_id)
 ON CONFLICT(meeting_id) DO UPDATE SET status='pending',intelligence=NULL,error=NULL,
 attempts=0,retry_cycles=public.meeting_intelligence.retry_cycles+1,next_run_at=now(),updated_at=now(),lease_token=NULL
 WHERE public.meeting_intelligence.status='failed' AND public.meeting_intelligence.retry_cycles<3
 AND public.meeting_intelligence.next_run_at<=now();
 RETURN EXISTS(SELECT 1 FROM public.meeting_intelligence WHERE meeting_id=p_meeting_id AND status IN ('pending','processing','ready'));
END $$;

CREATE OR REPLACE FUNCTION public.queue_meeting(p_meeting_id uuid,p_user_id uuid)
RETURNS boolean LANGUAGE plpgsql SECURITY INVOKER SET search_path='' AS $$
BEGIN
 PERFORM 1 FROM public.meetings WHERE id=p_meeting_id AND user_id=p_user_id AND status IN ('recording','uploaded','failed') FOR NO KEY UPDATE;
 IF NOT FOUND THEN RETURN false; END IF;
 INSERT INTO public.jobs(meeting_id) VALUES(p_meeting_id)
 ON CONFLICT(meeting_id) DO UPDATE SET status='pending',error=NULL,attempts=0,
 retry_cycles=public.jobs.retry_cycles+1,next_run_at=now(),lease_token=NULL
 WHERE public.jobs.status='failed' AND public.jobs.retry_cycles<3 AND public.jobs.next_run_at<=now();
 IF NOT EXISTS(SELECT 1 FROM public.jobs WHERE meeting_id=p_meeting_id AND status='pending') THEN RETURN false; END IF;
 UPDATE public.meetings SET status='uploaded' WHERE id=p_meeting_id;
 RETURN true;
END $$;

CREATE OR REPLACE FUNCTION public.import_transcript(p_id uuid,p_user_id uuid,p_title text,p_meeting_at timestamptz,p_segments jsonb)
RETURNS uuid LANGUAGE plpgsql SECURITY INVOKER SET search_path='' AS $$
BEGIN
 INSERT INTO public.meetings(id,user_id,title,status,consent_at,meeting_at,source)
 VALUES(p_id,p_user_id,p_title,'ready',now(),p_meeting_at,'transcript');
 INSERT INTO public.segments(meeting_id,sequence_index,start_ms,end_ms,text,speaker_label,timestamp_verified)
 SELECT p_id,(n-1)::int,COALESCE((s->>'start_ms')::int,0),COALESCE((s->>'end_ms')::int,0),s->>'text',s->>'speaker_label',
 COALESCE((s->>'timestamp_verified')::boolean,false) FROM jsonb_array_elements(p_segments) WITH ORDINALITY x(s,n);
 IF NOT public.queue_intelligence(p_id,p_user_id) THEN RAISE EXCEPTION 'Queue rejected'; END IF;
 RETURN p_id;
END $$;

CREATE OR REPLACE FUNCTION public.edit_segment(p_meeting_id uuid,p_user_id uuid,p_segment_id uuid,p_text text,p_speaker text,p_expected_text text,p_expected_speaker text)
RETURNS boolean LANGUAGE plpgsql SECURITY INVOKER SET search_path='' AS $$
BEGIN
 PERFORM 1 FROM public.meetings WHERE id=p_meeting_id AND user_id=p_user_id AND status='ready' FOR NO KEY UPDATE;
 IF NOT FOUND THEN RETURN false; END IF;
 UPDATE public.segments SET text=p_text,speaker_label=p_speaker,edited=true
 WHERE id=p_segment_id AND meeting_id=p_meeting_id AND text=p_expected_text AND speaker_label IS NOT DISTINCT FROM p_expected_speaker;
 IF NOT FOUND THEN RETURN false; END IF;
 UPDATE public.meetings SET transcript_revision=transcript_revision+1 WHERE id=p_meeting_id;
 UPDATE public.action_items SET evidence_stale=true WHERE meeting_id=p_meeting_id AND p_segment_id=ANY(evidence_segment_ids);
 INSERT INTO public.meeting_intelligence(meeting_id,is_stale) VALUES(p_meeting_id,true)
 ON CONFLICT(meeting_id) DO UPDATE SET last_intelligence=COALESCE(public.meeting_intelligence.intelligence,public.meeting_intelligence.last_intelligence),
 intelligence=NULL,is_stale=true,status='pending',attempts=0,retry_cycles=0,error=NULL,next_run_at=now(),lease_token=NULL,lease_expires_at=NULL,updated_at=now();
 RETURN true;
END $$;

-- Conservative reconciliation: keep historical identities, never overwrite human decisions.
-- Ambiguous overlaps are surfaced as suggestions instead of creating duplicate tasks.
CREATE OR REPLACE FUNCTION public.save_meeting_tasks(p_meeting_id uuid,p_intelligence jsonb,p_tasks jsonb)
RETURNS integer LANGUAGE plpgsql SECURITY INVOKER SET search_path='' AS $$
DECLARE t jsonb; evidence uuid[]; matches uuid[]; exact_id uuid; matched_id uuid; seen uuid[]:='{}'; inserted integer:=0;
BEGIN
 IF jsonb_typeof(p_tasks) IS DISTINCT FROM 'array' OR jsonb_typeof(p_intelligence->'action_items') IS DISTINCT FROM 'array'
 OR jsonb_array_length(p_tasks)<>jsonb_array_length(p_intelligence->'action_items') THEN RAISE EXCEPTION 'Invalid tasks'; END IF;
 UPDATE public.meeting_intelligence SET reconciliation_suggestions='[]' WHERE meeting_id=p_meeting_id;
 FOR t IN SELECT value FROM jsonb_array_elements(p_tasks) LOOP
  IF nullif(btrim(t->>'text'),'') IS NULL THEN RAISE EXCEPTION 'Empty task'; END IF;
  SELECT ARRAY(SELECT DISTINCT value::uuid FROM jsonb_array_elements_text(t->'evidence_segment_ids') ORDER BY value::uuid) INTO evidence;
  IF cardinality(evidence)=0 OR EXISTS(SELECT 1 FROM unnest(evidence) e WHERE NOT EXISTS(SELECT 1 FROM public.segments s WHERE s.id=e AND s.meeting_id=p_meeting_id)) THEN RAISE EXCEPTION 'Invalid evidence'; END IF;
  SELECT array_agg(id ORDER BY id) INTO matches FROM public.action_items WHERE meeting_id=p_meeting_id
  AND (evidence_segment_ids && evidence OR lower(btrim(text))=lower(btrim(t->>'text')));
  exact_id:=NULL;
  SELECT id INTO exact_id FROM public.action_items WHERE meeting_id=p_meeting_id AND lower(btrim(text))=lower(btrim(t->>'text'))
  AND evidence_segment_ids @> evidence AND evidence_segment_ids <@ evidence ORDER BY id LIMIT 1;
  IF exact_id IS NOT NULL OR cardinality(matches)=1 THEN
   matched_id:=COALESCE(exact_id,matches[1]);
   IF matched_id=ANY(seen) THEN
    UPDATE public.meeting_intelligence SET reconciliation_suggestions=reconciliation_suggestions||jsonb_build_array(t) WHERE meeting_id=p_meeting_id;
    CONTINUE;
   END IF;
   seen:=array_append(seen,matched_id);
   -- Even an exact textual match may carry a different owner/deadline: preserve the record.
   UPDATE public.action_items SET suggested_update=t WHERE id=COALESCE(exact_id,matches[1]);
  ELSIF cardinality(matches)>1 THEN
   UPDATE public.meeting_intelligence SET reconciliation_suggestions=reconciliation_suggestions||jsonb_build_array(t) WHERE meeting_id=p_meeting_id;
  ELSE
   INSERT INTO public.action_items(meeting_id,text,owner_name,due_text,due_at,status,needs_review,evidence_segment_ids)
   VALUES(p_meeting_id,btrim(t->>'text'),nullif(btrim(t->>'owner_name'),''),t->>'due_text',(t->>'due_at')::timestamptz,'open',true,evidence);
   inserted:=inserted+1;
  END IF;
 END LOOP;
 RETURN inserted;
END $$;

CREATE OR REPLACE FUNCTION public.claim_job() RETURNS SETOF public.jobs LANGUAGE plpgsql SECURITY INVOKER SET search_path='' AS $$
DECLARE j public.jobs%ROWTYPE;
BEGIN
 SELECT q.* INTO j FROM public.jobs q JOIN public.meetings m ON m.id=q.meeting_id
 WHERE m.status IN ('uploaded','processing') AND ((q.status='pending' AND q.next_run_at<=now()) OR (q.status='processing' AND COALESCE(q.lease_expires_at,'-infinity')<=now()))
 ORDER BY q.created_at,q.id LIMIT 1 FOR NO KEY UPDATE OF m SKIP LOCKED;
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
 ORDER BY q.created_at,q.meeting_id LIMIT 1 FOR NO KEY UPDATE OF m SKIP LOCKED;
 IF NOT FOUND THEN RETURN; END IF;
 IF j.attempts>=3 THEN
  UPDATE public.meeting_intelligence SET status='failed',intelligence=NULL,failure_category='exhausted',error='Worker lease exhausted',next_run_at=now()+interval '1 minute',lease_token=NULL WHERE meeting_id=j.meeting_id; RETURN;
 END IF;
 UPDATE public.meeting_intelligence SET status='processing',attempts=attempts+1,error=NULL,lease_token=gen_random_uuid(),heartbeat_at=now(),lease_expires_at=now()+interval '2 minutes',
 source_revision=(SELECT transcript_revision FROM public.meetings WHERE id=j.meeting_id)
 WHERE meeting_id=j.meeting_id RETURNING * INTO j;
 RETURN NEXT j;
END $$;

CREATE FUNCTION public.heartbeat_job(p_kind text,p_id uuid,p_token uuid) RETURNS boolean LANGUAGE plpgsql SECURITY INVOKER SET search_path='' AS $$
BEGIN
 IF p_kind='transcription' THEN
  UPDATE public.jobs SET heartbeat_at=now(),lease_expires_at=now()+interval '2 minutes' WHERE id=p_id AND lease_token=p_token AND status='processing' AND lease_expires_at>now();
 ELSIF p_kind='intelligence' THEN
  UPDATE public.meeting_intelligence SET heartbeat_at=now(),lease_expires_at=now()+interval '2 minutes' WHERE meeting_id=p_id AND lease_token=p_token AND status='processing' AND lease_expires_at>now();
 ELSE RETURN false; END IF;
 RETURN FOUND;
END $$;

CREATE FUNCTION public.complete_job_v2(p_job_id uuid,p_token uuid,p_segments jsonb) RETURNS boolean LANGUAGE plpgsql SECURITY INVOKER SET search_path='' AS $$
DECLARE mid uuid; uid uuid;
BEGIN
 SELECT meeting_id INTO mid FROM public.jobs WHERE id=p_job_id;
 SELECT user_id INTO uid FROM public.meetings WHERE id=mid AND status='processing' FOR NO KEY UPDATE;
 IF NOT FOUND THEN RETURN false; END IF;
 PERFORM 1 FROM public.jobs WHERE id=p_job_id AND status='processing' AND lease_token=p_token AND lease_expires_at>now() FOR UPDATE;
 IF NOT FOUND THEN RETURN false; END IF;
 IF jsonb_typeof(p_segments) IS DISTINCT FROM 'array' OR jsonb_array_length(p_segments)=0 THEN RAISE EXCEPTION 'Invalid transcript'; END IF;
 -- A transcription job only publishes once. Refuse replacement of an existing transcript.
 IF EXISTS(SELECT 1 FROM public.segments WHERE meeting_id=mid) THEN RAISE EXCEPTION 'Transcript already exists'; END IF;
 INSERT INTO public.segments(meeting_id,sequence_index,start_ms,end_ms,text,speaker_label,timestamp_verified)
 SELECT mid,(n-1)::int,(s->>'start_ms')::int,(s->>'end_ms')::int,s->>'text',s->>'speaker_label',true FROM jsonb_array_elements(p_segments) WITH ORDINALITY x(s,n);
 UPDATE public.jobs SET status='completed',error=NULL,lease_token=NULL,lease_expires_at=NULL WHERE id=p_job_id;
 UPDATE public.meetings SET status='ready',transcript_revision=transcript_revision+1 WHERE id=mid;
 IF NOT public.queue_intelligence(mid,uid) THEN RAISE EXCEPTION 'Extraction queue rejected'; END IF;
 RETURN true;
END $$;

CREATE FUNCTION public.complete_intelligence_v2(p_meeting_id uuid,p_token uuid,p_intelligence jsonb,p_tasks jsonb)
RETURNS boolean LANGUAGE plpgsql SECURITY INVOKER SET search_path='' AS $$
DECLARE revision integer;
BEGIN
 SELECT transcript_revision INTO revision FROM public.meetings WHERE id=p_meeting_id AND status='ready' FOR NO KEY UPDATE;
 IF NOT FOUND THEN RETURN false; END IF;
 PERFORM 1 FROM public.meeting_intelligence WHERE meeting_id=p_meeting_id AND status='processing' AND lease_token=p_token AND lease_expires_at>now() AND source_revision=revision FOR UPDATE;
 IF NOT FOUND THEN RETURN false; END IF;
 PERFORM public.save_meeting_tasks(p_meeting_id,p_intelligence,p_tasks);
 UPDATE public.meeting_intelligence SET status='ready',intelligence=p_intelligence,is_stale=false,error=NULL,updated_at=now(),lease_token=NULL,lease_expires_at=NULL WHERE meeting_id=p_meeting_id;
 RETURN true;
END $$;

CREATE FUNCTION public.fail_work(p_kind text,p_id uuid,p_token uuid,p_category text) RETURNS boolean LANGUAGE plpgsql SECURITY INVOKER SET search_path='' AS $$
DECLARE mid uuid; n integer; state text;
BEGIN
 IF p_kind='transcription' THEN SELECT meeting_id INTO mid FROM public.jobs WHERE id=p_id; ELSE mid:=p_id; END IF;
 PERFORM 1 FROM public.meetings WHERE id=mid FOR NO KEY UPDATE;
 IF p_kind='transcription' THEN
  SELECT attempts INTO n FROM public.jobs WHERE id=p_id AND lease_token=p_token AND status='processing' AND lease_expires_at>now() FOR UPDATE;
 ELSE
  SELECT attempts INTO n FROM public.meeting_intelligence WHERE meeting_id=p_id AND lease_token=p_token AND status='processing' AND lease_expires_at>now() FOR UPDATE;
 END IF;
 IF NOT FOUND THEN RETURN false; END IF;
 state:=CASE WHEN p_category='temporary' AND n<3 THEN 'pending' ELSE 'failed' END;
 IF p_kind='transcription' THEN
  UPDATE public.jobs SET status=state,error='Processing failed',failure_category=p_category,lease_token=NULL,lease_expires_at=NULL,next_run_at=now()+interval '1 minute'*n WHERE id=p_id;
  UPDATE public.meetings SET status=CASE WHEN state='pending' THEN 'uploaded' ELSE 'failed' END WHERE id=mid;
 ELSE
  UPDATE public.meeting_intelligence SET status=state,intelligence=NULL,error='Intelligence failed',failure_category=p_category,lease_token=NULL,lease_expires_at=NULL,next_run_at=now()+interval '1 minute'*n,updated_at=now() WHERE meeting_id=p_id;
 END IF;
 RETURN true;
END $$;

-- Keep legacy signatures available, but never allow unfenced workers to publish.
CREATE OR REPLACE FUNCTION public.complete_job(p_job_id uuid,p_segments jsonb) RETURNS boolean LANGUAGE sql SECURITY INVOKER SET search_path='' AS $$ SELECT false $$;
CREATE OR REPLACE FUNCTION public.fail_job(p_job_id uuid,p_error text) RETURNS boolean LANGUAGE sql SECURITY INVOKER SET search_path='' AS $$ SELECT false $$;
CREATE OR REPLACE FUNCTION public.complete_intelligence(p_meeting_id uuid,p_attempt integer,p_intelligence jsonb,p_tasks jsonb) RETURNS boolean LANGUAGE sql SECURITY INVOKER SET search_path='' AS $$ SELECT false $$;

CREATE OR REPLACE FUNCTION public.search_transcripts(p_user_id uuid,p_query text,p_meeting_id uuid DEFAULT NULL)
RETURNS TABLE(id uuid,meeting_id uuid,title text,start_ms int,end_ms int,text text,speaker_label text,timestamp_verified boolean)
LANGUAGE sql STABLE SECURITY INVOKER SET search_path='' AS $$
 SELECT s.id,s.meeting_id,m.title,s.start_ms,s.end_ms,s.text,s.speaker_label,s.timestamp_verified
 FROM public.segments s JOIN public.meetings m ON m.id=s.meeting_id
 WHERE m.user_id=p_user_id AND m.status='ready' AND (p_meeting_id IS NULL OR m.id=p_meeting_id)
 AND to_tsvector('simple',s.text) @@ websearch_to_tsquery('simple',p_query)
 ORDER BY ts_rank(to_tsvector('simple',s.text),websearch_to_tsquery('simple',p_query)) DESC,m.id,s.sequence_index,s.id LIMIT 30
$$;
REVOKE ALL ON FUNCTION public.record_task_history(),public.heartbeat_job(text,uuid,uuid),public.complete_job_v2(uuid,uuid,jsonb),public.complete_intelligence_v2(uuid,uuid,jsonb,jsonb),public.fail_work(text,uuid,uuid,text) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.record_task_history(),public.heartbeat_job(text,uuid,uuid),public.complete_job_v2(uuid,uuid,jsonb),public.complete_intelligence_v2(uuid,uuid,jsonb,jsonb),public.fail_work(text,uuid,uuid,text) TO service_role;
COMMIT;
