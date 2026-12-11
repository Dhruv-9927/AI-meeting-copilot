BEGIN;

ALTER TABLE public.meetings ADD COLUMN meeting_at timestamptz NOT NULL DEFAULT now();
UPDATE public.meetings SET meeting_at = created_at;
ALTER TABLE public.meetings ADD COLUMN source text NOT NULL DEFAULT 'recording'
  CHECK (source IN ('recording', 'transcript'));
ALTER TABLE public.segments ADD COLUMN timestamp_verified boolean NOT NULL DEFAULT true;

CREATE OR REPLACE FUNCTION public.import_transcript(
  p_id uuid, p_user_id uuid, p_title text, p_meeting_at timestamptz, p_segments jsonb
) RETURNS uuid LANGUAGE plpgsql SECURITY INVOKER SET search_path = '' AS $$
BEGIN
  INSERT INTO public.meetings(id,user_id,title,status,consent_at,meeting_at,source)
  VALUES(p_id,p_user_id,p_title,'ready',now(),p_meeting_at,'transcript');
  INSERT INTO public.segments(meeting_id,start_ms,end_ms,text,speaker_label,timestamp_verified)
  SELECT p_id,(s->>'start_ms')::int,(s->>'end_ms')::int,s->>'text',s->>'speaker_label',
    (s->>'timestamp_verified')::boolean FROM jsonb_array_elements(p_segments) s;
  PERFORM public.queue_intelligence(p_id,p_user_id);
  RETURN p_id;
END $$;

-- Editing and invalidation are one transaction. A running extraction cannot publish stale output.
CREATE OR REPLACE FUNCTION public.edit_segment(
  p_meeting_id uuid,p_user_id uuid,p_segment_id uuid,p_text text,p_speaker text,p_expected_text text,
  p_expected_speaker text
) RETURNS boolean LANGUAGE plpgsql SECURITY INVOKER SET search_path = '' AS $$
BEGIN
  PERFORM 1 FROM public.meetings WHERE id=p_meeting_id AND user_id=p_user_id AND status='ready' FOR NO KEY UPDATE;
  IF NOT FOUND THEN RETURN false; END IF;
  PERFORM 1 FROM public.meeting_intelligence WHERE meeting_id=p_meeting_id FOR UPDATE;
  IF EXISTS(SELECT 1 FROM public.meeting_intelligence WHERE meeting_id=p_meeting_id AND status='processing')
  THEN RETURN false; END IF;
  UPDATE public.segments SET text=p_text,speaker_label=p_speaker,edited=true
  WHERE id=p_segment_id AND meeting_id=p_meeting_id AND text=p_expected_text
    AND speaker_label IS NOT DISTINCT FROM p_expected_speaker;
  IF NOT FOUND THEN RETURN false; END IF;
  DELETE FROM public.action_items WHERE meeting_id=p_meeting_id;
  DELETE FROM public.meeting_intelligence WHERE meeting_id=p_meeting_id;
  RETURN true;
END $$;

CREATE INDEX segments_search_idx ON public.segments USING gin(to_tsvector('simple',text));
CREATE OR REPLACE FUNCTION public.search_transcripts(p_user_id uuid,p_query text,p_meeting_id uuid DEFAULT NULL)
RETURNS TABLE(id uuid,meeting_id uuid,title text,start_ms int,end_ms int,text text,speaker_label text,timestamp_verified boolean)
LANGUAGE sql STABLE SECURITY INVOKER SET search_path = '' AS $$
 SELECT s.id,s.meeting_id,m.title,s.start_ms,s.end_ms,s.text,s.speaker_label,s.timestamp_verified
 FROM public.segments s JOIN public.meetings m ON m.id=s.meeting_id
 WHERE m.user_id=p_user_id AND m.status='ready' AND (p_meeting_id IS NULL OR m.id=p_meeting_id)
 AND to_tsvector('simple',s.text) @@ websearch_to_tsquery('simple',p_query)
 ORDER BY ts_rank(to_tsvector('simple',s.text),websearch_to_tsquery('simple',p_query)) DESC,s.id LIMIT 30
$$;

REVOKE ALL ON FUNCTION public.import_transcript(uuid,uuid,text,timestamptz,jsonb),
 public.edit_segment(uuid,uuid,uuid,text,text,text,text), public.search_transcripts(uuid,text,uuid)
 FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.import_transcript(uuid,uuid,text,timestamptz,jsonb),
 public.edit_segment(uuid,uuid,uuid,text,text,text,text), public.search_transcripts(uuid,text,uuid) TO service_role;
COMMIT;
