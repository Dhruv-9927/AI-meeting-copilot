BEGIN;
ALTER TABLE public.meetings DROP CONSTRAINT meetings_status_check;
ALTER TABLE public.meetings ADD CONSTRAINT meetings_status_check
 CHECK (status IN ('recording','uploaded','processing','ready','failed','deleting'));

CREATE OR REPLACE FUNCTION public.queue_meeting(p_meeting_id uuid,p_user_id uuid)
RETURNS boolean LANGUAGE plpgsql SECURITY INVOKER SET search_path='' AS $$
DECLARE v_status text;
BEGIN
 SELECT status INTO v_status FROM public.meetings WHERE id=p_meeting_id AND user_id=p_user_id FOR NO KEY UPDATE;
 IF NOT FOUND OR v_status NOT IN ('recording','uploaded','failed') THEN RETURN false; END IF;
 IF EXISTS(SELECT 1 FROM public.jobs WHERE meeting_id=p_meeting_id AND attempts>=3) THEN RETURN false; END IF;
 INSERT INTO public.jobs(meeting_id) VALUES(p_meeting_id)
 ON CONFLICT(meeting_id) DO UPDATE SET status='pending',error=NULL WHERE public.jobs.status='failed';
 UPDATE public.meetings SET status='uploaded' WHERE id=p_meeting_id;
 RETURN true;
END $$;

CREATE OR REPLACE FUNCTION public.queue_intelligence(p_meeting_id uuid,p_user_id uuid)
RETURNS boolean LANGUAGE plpgsql SECURITY INVOKER SET search_path='' AS $$
BEGIN
 PERFORM 1 FROM public.meetings WHERE id=p_meeting_id AND user_id=p_user_id AND status='ready' FOR NO KEY UPDATE;
 IF NOT FOUND THEN RETURN false; END IF;
 INSERT INTO public.meeting_intelligence(meeting_id,status) VALUES(p_meeting_id,'pending')
 ON CONFLICT(meeting_id) DO UPDATE SET status='pending',intelligence=NULL,error=NULL,updated_at=now()
 WHERE public.meeting_intelligence.status='failed' AND public.meeting_intelligence.attempts<3;
 RETURN EXISTS(SELECT 1 FROM public.meeting_intelligence WHERE meeting_id=p_meeting_id AND status IN ('pending','processing','ready'));
END $$;

CREATE OR REPLACE FUNCTION public.begin_meeting_delete(p_meeting_id uuid,p_user_id uuid)
RETURNS boolean LANGUAGE plpgsql SECURITY INVOKER SET search_path='' AS $$
BEGIN
 PERFORM 1 FROM public.meetings WHERE id=p_meeting_id AND user_id=p_user_id FOR NO KEY UPDATE;
 IF NOT FOUND THEN RETURN false; END IF;
 PERFORM 1 FROM public.meeting_intelligence WHERE meeting_id=p_meeting_id FOR UPDATE;
 IF EXISTS(SELECT 1 FROM public.jobs WHERE meeting_id=p_meeting_id AND status IN ('pending','processing'))
 OR EXISTS(SELECT 1 FROM public.meeting_intelligence WHERE meeting_id=p_meeting_id AND status='processing')
 THEN RETURN false; END IF;
 -- Pending extraction is safe to cancel; its claimant checks the meeting status.
 DELETE FROM public.meeting_intelligence WHERE meeting_id=p_meeting_id AND status='pending';
 UPDATE public.meetings SET status='deleting' WHERE id=p_meeting_id;
 RETURN true;
END $$;

REVOKE ALL ON FUNCTION public.begin_meeting_delete(uuid,uuid) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.begin_meeting_delete(uuid,uuid) TO service_role;
COMMIT;
