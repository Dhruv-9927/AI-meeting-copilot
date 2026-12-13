BEGIN;
CREATE TABLE public.live_usage(user_id uuid REFERENCES auth.users(id) ON DELETE CASCADE,
 usage_date date NOT NULL, seconds integer NOT NULL DEFAULT 0 CHECK(seconds>=0), PRIMARY KEY(user_id,usage_date));
CREATE TABLE public.live_sessions(id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE, usage_date date NOT NULL,
 started_at timestamptz NOT NULL DEFAULT now(), expires_at timestamptz NOT NULL,
 deadline timestamptz NOT NULL, reserved_seconds integer NOT NULL CHECK(reserved_seconds>0));
CREATE INDEX live_sessions_user ON public.live_sessions(user_id,expires_at);
ALTER TABLE public.live_usage ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.live_sessions ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.live_usage,public.live_sessions FROM PUBLIC,anon,authenticated;
GRANT ALL ON public.live_usage,public.live_sessions TO service_role;

CREATE FUNCTION public.close_live_session(p_id uuid,p_user_id uuid) RETURNS boolean LANGUAGE plpgsql SECURITY INVOKER SET search_path='' AS $$
DECLARE s public.live_sessions%ROWTYPE; consumed integer;
BEGIN
 PERFORM pg_advisory_xact_lock(hashtextextended(p_user_id::text,0));
 SELECT * INTO s FROM public.live_sessions WHERE id=p_id AND user_id=p_user_id FOR UPDATE;
 IF NOT FOUND THEN RETURN false; END IF;
 consumed:=LEAST(s.reserved_seconds,GREATEST(0,ceil(extract(epoch FROM (LEAST(now(),s.expires_at,s.deadline)-s.started_at)))::int));
 UPDATE public.live_usage SET seconds=GREATEST(0,seconds-(s.reserved_seconds-consumed)) WHERE user_id=s.user_id AND usage_date=s.usage_date;
 DELETE FROM public.live_sessions WHERE id=s.id;
 RETURN true;
END $$;

CREATE FUNCTION public.reserve_live_session(p_user_id uuid,p_concurrent integer,p_daily_seconds integer,p_duration integer)
RETURNS SETOF public.live_sessions LANGUAGE plpgsql SECURITY INVOKER SET search_path='' AS $$
DECLARE s public.live_sessions%ROWTYPE; used integer; duration integer; day date:=(now() AT TIME ZONE 'UTC')::date;
BEGIN
 IF p_concurrent<1 OR p_concurrent>10 OR p_daily_seconds<1 OR p_duration<1 OR p_duration>3600 THEN RAISE EXCEPTION 'Invalid live limits'; END IF;
 PERFORM pg_advisory_xact_lock(hashtextextended(p_user_id::text,0));
 FOR s IN SELECT * FROM public.live_sessions WHERE user_id=p_user_id AND expires_at<=now() LOOP
  PERFORM public.close_live_session(s.id,p_user_id);
 END LOOP;
 IF (SELECT count(*) FROM public.live_sessions WHERE user_id=p_user_id)>=p_concurrent THEN RETURN; END IF;
 INSERT INTO public.live_usage(user_id,usage_date) VALUES(p_user_id,day) ON CONFLICT DO NOTHING;
 SELECT seconds INTO used FROM public.live_usage WHERE user_id=p_user_id AND usage_date=day FOR UPDATE;
 -- End at UTC midnight so one day cannot borrow the next day's quota.
 duration:=LEAST(p_duration,p_daily_seconds-used,ceil(extract(epoch FROM (((day+1)::timestamp AT TIME ZONE 'UTC')-now())))::int);
 IF duration<1 THEN RETURN; END IF;
 UPDATE public.live_usage SET seconds=seconds+duration WHERE user_id=p_user_id AND usage_date=day;
 INSERT INTO public.live_sessions(user_id,usage_date,reserved_seconds,expires_at,deadline)
 VALUES(p_user_id,day,duration,now()+LEAST(interval '2 minutes',duration*interval '1 second'),now()+duration*interval '1 second') RETURNING * INTO s;
 RETURN NEXT s;
END $$;

CREATE FUNCTION public.heartbeat_live_session(p_id uuid,p_user_id uuid) RETURNS boolean LANGUAGE plpgsql SECURITY INVOKER SET search_path='' AS $$
BEGIN
 PERFORM pg_advisory_xact_lock(hashtextextended(p_user_id::text,0));
 UPDATE public.live_sessions SET expires_at=LEAST(deadline,now()+interval '2 minutes')
 WHERE id=p_id AND user_id=p_user_id AND expires_at>now() AND deadline>now();
 RETURN FOUND;
END $$;

-- Deletion reservations persist until both storage and relational cleanup succeed.
CREATE TABLE public.recording_deletions(meeting_id uuid PRIMARY KEY REFERENCES public.meetings(id) ON DELETE CASCADE,
 user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE, audio_path text,
 requested_at timestamptz NOT NULL DEFAULT now(), next_attempt_at timestamptz NOT NULL DEFAULT now(), last_error text);
CREATE INDEX recording_deletions_retry ON public.recording_deletions(next_attempt_at,meeting_id);
ALTER TABLE public.recording_deletions ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.recording_deletions FROM PUBLIC,anon,authenticated;
GRANT ALL ON public.recording_deletions TO service_role;
CREATE OR REPLACE FUNCTION public.begin_meeting_delete(p_meeting_id uuid,p_user_id uuid)
RETURNS boolean LANGUAGE plpgsql SECURITY INVOKER SET search_path='' AS $$
DECLARE path text;
BEGIN
 -- FOR UPDATE conflicts with the upload policy's FOR SHARE lock.
 SELECT audio_path INTO path FROM public.meetings WHERE id=p_meeting_id AND user_id=p_user_id FOR UPDATE;
 IF NOT FOUND THEN RETURN false; END IF;
 UPDATE public.jobs SET status='failed',lease_token=NULL,lease_expires_at=NULL,error='Meeting deletion requested' WHERE meeting_id=p_meeting_id AND status IN ('pending','processing');
 UPDATE public.meeting_intelligence SET status='failed',intelligence=NULL,lease_token=NULL,lease_expires_at=NULL,error='Meeting deletion requested' WHERE meeting_id=p_meeting_id AND status IN ('pending','processing');
 UPDATE public.meetings SET status='deleting' WHERE id=p_meeting_id;
 INSERT INTO public.recording_deletions(meeting_id,user_id,audio_path) VALUES(p_meeting_id,p_user_id,path) ON CONFLICT DO NOTHING;
 RETURN true;
END $$;

CREATE FUNCTION public.finish_meeting_delete(p_meeting_id uuid,p_user_id uuid) RETURNS boolean LANGUAGE plpgsql SECURITY INVOKER SET search_path='' AS $$
BEGIN
 PERFORM 1 FROM public.meetings WHERE id=p_meeting_id AND user_id=p_user_id AND status='deleting' FOR UPDATE;
 IF NOT FOUND THEN RETURN false; END IF;
 IF EXISTS(SELECT 1 FROM storage.objects o JOIN public.recording_deletions d ON o.name=d.audio_path WHERE d.meeting_id=p_meeting_id AND o.bucket_id='meeting-audio') THEN RETURN false; END IF;
 DELETE FROM public.meetings WHERE id=p_meeting_id AND user_id=p_user_id;
 RETURN FOUND;
END $$;

CREATE SCHEMA IF NOT EXISTS private;
REVOKE ALL ON SCHEMA private FROM PUBLIC;
GRANT USAGE ON SCHEMA private TO authenticated;
-- Narrow definer helper is required because clients cannot UPDATE/lock meetings directly.
-- It uses auth.uid(), never a caller-supplied user ID, and is outside exposed API schemas.
CREATE FUNCTION private.can_upload_recording(p_name text) RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
BEGIN
 PERFORM 1 FROM public.meetings WHERE audio_path=p_name AND user_id=(SELECT auth.uid()) AND status='recording' FOR SHARE;
 RETURN FOUND;
END $$;
REVOKE ALL ON FUNCTION private.can_upload_recording(text) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION private.can_upload_recording(text) TO authenticated;
DROP POLICY "Users can upload own recordings" ON storage.objects;
CREATE POLICY "Users can upload own recordings" ON storage.objects FOR INSERT TO authenticated
 WITH CHECK(bucket_id='meeting-audio' AND private.can_upload_recording(name));
-- Deletions go through the API's durable cleanup protocol, never directly from a browser.
DROP POLICY "Users can delete own recordings" ON storage.objects;
DROP POLICY "Users can read own recordings" ON storage.objects;
CREATE POLICY "Users can read own recordings" ON storage.objects FOR SELECT TO authenticated
 USING(bucket_id='meeting-audio' AND EXISTS(SELECT 1 FROM public.meetings m WHERE m.audio_path=name AND m.user_id=(SELECT auth.uid()) AND m.status<>'deleting'));
REVOKE ALL ON FUNCTION public.reserve_live_session(uuid,integer,integer,integer),public.close_live_session(uuid,uuid),public.heartbeat_live_session(uuid,uuid),public.finish_meeting_delete(uuid,uuid) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.reserve_live_session(uuid,integer,integer,integer),public.close_live_session(uuid,uuid),public.heartbeat_live_session(uuid,uuid),public.finish_meeting_delete(uuid,uuid) TO service_role;
COMMIT;
