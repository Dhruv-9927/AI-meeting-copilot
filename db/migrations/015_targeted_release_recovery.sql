BEGIN;
ALTER TABLE public.recording_deletions ADD COLUMN attempts integer NOT NULL DEFAULT 0 CHECK(attempts>=0),
 ADD COLUMN lease_token uuid, ADD COLUMN lease_expires_at timestamptz;

CREATE FUNCTION public.claim_recording_deletion(p_meeting_id uuid,p_user_id uuid)
RETURNS SETOF public.recording_deletions LANGUAGE plpgsql SECURITY INVOKER SET search_path='' AS $$
DECLARE d public.recording_deletions%ROWTYPE;
BEGIN
 PERFORM 1 FROM public.meetings WHERE id=p_meeting_id AND user_id=p_user_id AND status='deleting' FOR NO KEY UPDATE SKIP LOCKED;
 IF NOT FOUND THEN RETURN; END IF;
 UPDATE public.recording_deletions SET attempts=attempts+1,lease_token=gen_random_uuid(),lease_expires_at=now()+interval '3 minutes'
 WHERE meeting_id=p_meeting_id AND user_id=p_user_id AND next_attempt_at<=now() AND attempts<8
 AND (lease_token IS NULL OR lease_expires_at<=now()) RETURNING * INTO d;
 IF FOUND THEN RETURN NEXT d; END IF;
END $$;

CREATE FUNCTION public.fail_recording_deletion(p_meeting_id uuid,p_token uuid)
RETURNS boolean LANGUAGE plpgsql SECURITY INVOKER SET search_path='' AS $$
BEGIN
 UPDATE public.recording_deletions SET last_error='Storage or database cleanup incomplete',
 next_attempt_at=now()+make_interval(secs=>LEAST(3600.0,30.0*power(2,LEAST(attempts-1,7))*(0.8+random()*0.4))),
 lease_token=NULL,lease_expires_at=NULL
 WHERE meeting_id=p_meeting_id AND lease_token=p_token AND lease_expires_at>now();
 RETURN FOUND;
END $$;

CREATE FUNCTION public.finish_recording_deletion(p_meeting_id uuid,p_user_id uuid,p_token uuid)
RETURNS boolean LANGUAGE plpgsql SECURITY INVOKER SET search_path='' AS $$
BEGIN
 PERFORM 1 FROM public.meetings WHERE id=p_meeting_id FOR NO KEY UPDATE;
 IF NOT FOUND THEN RETURN true; END IF;
 PERFORM 1 FROM public.recording_deletions WHERE meeting_id=p_meeting_id AND user_id=p_user_id
 AND lease_token=p_token AND lease_expires_at>now() FOR UPDATE;
 IF NOT FOUND THEN RETURN false; END IF;
 RETURN public.finish_meeting_delete(p_meeting_id,p_user_id);
END $$;

-- Explicit owner DELETE restarts an exhausted budget only after its cooldown.
CREATE OR REPLACE FUNCTION public.begin_meeting_delete(p_meeting_id uuid,p_user_id uuid)
RETURNS boolean LANGUAGE plpgsql SECURITY INVOKER SET search_path='' AS $$
DECLARE path text;
BEGIN
 SELECT audio_path INTO path FROM public.meetings WHERE id=p_meeting_id AND user_id=p_user_id FOR UPDATE;
 IF NOT FOUND THEN RETURN false; END IF;
 UPDATE public.jobs SET status='failed',lease_token=NULL,lease_expires_at=NULL,error='Meeting deletion requested' WHERE meeting_id=p_meeting_id AND status IN ('pending','processing');
 UPDATE public.meeting_intelligence SET status='failed',intelligence=NULL,lease_token=NULL,lease_expires_at=NULL,error='Meeting deletion requested' WHERE meeting_id=p_meeting_id AND status IN ('pending','processing');
 UPDATE public.meetings SET status='deleting' WHERE id=p_meeting_id;
 INSERT INTO public.recording_deletions(meeting_id,user_id,audio_path) VALUES(p_meeting_id,p_user_id,path)
 ON CONFLICT(meeting_id) DO UPDATE SET attempts=0,lease_token=NULL,lease_expires_at=NULL
 WHERE public.recording_deletions.attempts>=8 AND public.recording_deletions.next_attempt_at<=now()
 AND (public.recording_deletions.lease_token IS NULL OR public.recording_deletions.lease_expires_at<=now());
 RETURN true;
END $$;

REVOKE ALL ON FUNCTION public.claim_recording_deletion(uuid,uuid),public.fail_recording_deletion(uuid,uuid),public.finish_recording_deletion(uuid,uuid,uuid) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.claim_recording_deletion(uuid,uuid),public.fail_recording_deletion(uuid,uuid),public.finish_recording_deletion(uuid,uuid,uuid) TO service_role;
-- Snapshot historical IDs before extraction: distinct new tasks may share an excerpt.
CREATE OR REPLACE FUNCTION public.save_meeting_tasks(p_meeting_id uuid,p_intelligence jsonb,p_tasks jsonb)
RETURNS integer LANGUAGE plpgsql SECURITY INVOKER SET search_path='' AS $$
DECLARE t jsonb; evidence uuid[]; matches uuid[]; exact_id uuid; matched_id uuid; seen uuid[]:='{}'; historical uuid[]; inserted integer:=0;
BEGIN
 IF jsonb_typeof(p_tasks) IS DISTINCT FROM 'array' OR jsonb_typeof(p_intelligence->'action_items') IS DISTINCT FROM 'array'
 OR jsonb_array_length(p_tasks)<>jsonb_array_length(p_intelligence->'action_items') THEN RAISE EXCEPTION 'Invalid tasks'; END IF;
 SELECT ARRAY(SELECT id FROM public.action_items WHERE meeting_id=p_meeting_id) INTO historical;
 UPDATE public.meeting_intelligence SET reconciliation_suggestions='[]' WHERE meeting_id=p_meeting_id;
 FOR t IN SELECT value FROM jsonb_array_elements(p_tasks) LOOP
  IF nullif(btrim(t->>'text'),'') IS NULL THEN RAISE EXCEPTION 'Empty task'; END IF;
  SELECT ARRAY(SELECT DISTINCT value::uuid FROM jsonb_array_elements_text(t->'evidence_segment_ids') ORDER BY value::uuid) INTO evidence;
  IF cardinality(evidence)=0 OR EXISTS(SELECT 1 FROM unnest(evidence) e WHERE NOT EXISTS(SELECT 1 FROM public.segments s WHERE s.id=e AND s.meeting_id=p_meeting_id)) THEN RAISE EXCEPTION 'Invalid evidence'; END IF;
  SELECT array_agg(id ORDER BY id) INTO matches FROM public.action_items WHERE meeting_id=p_meeting_id AND id=ANY(historical)
  AND (evidence_segment_ids && evidence OR lower(btrim(text))=lower(btrim(t->>'text')));
  exact_id:=NULL;
  SELECT id INTO exact_id FROM public.action_items WHERE meeting_id=p_meeting_id AND lower(btrim(text))=lower(btrim(t->>'text'))
  AND nullif(lower(btrim(owner_name)),'') IS NOT DISTINCT FROM nullif(lower(btrim(t->>'owner_name')),'')
  AND evidence_segment_ids @> evidence AND evidence_segment_ids <@ evidence ORDER BY id LIMIT 1;
  IF exact_id IS NOT NULL AND NOT exact_id=ANY(historical) THEN CONTINUE; END IF;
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

COMMIT;
