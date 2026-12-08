BEGIN;

CREATE OR REPLACE FUNCTION public.queue_meeting(
    p_meeting_id UUID,
    p_user_id UUID
)
RETURNS BOOLEAN
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = ''
AS $$
DECLARE
    v_status TEXT;
BEGIN
    SELECT status INTO v_status
    FROM public.meetings
    WHERE id = p_meeting_id
      AND user_id = p_user_id
    FOR UPDATE;

    IF NOT FOUND THEN
        RETURN FALSE;
    END IF;

    IF v_status NOT IN ('recording', 'uploaded') THEN
        RETURN FALSE;
    END IF;

    UPDATE public.meetings
    SET status = 'uploaded'
    WHERE id = p_meeting_id;

    INSERT INTO public.jobs (meeting_id)
    VALUES (p_meeting_id)
    ON CONFLICT (meeting_id) DO NOTHING;

    RETURN TRUE;
END;
$$;

REVOKE ALL ON FUNCTION public.queue_meeting(UUID, UUID)
FROM PUBLIC, anon, authenticated;

GRANT EXECUTE ON FUNCTION public.queue_meeting(UUID, UUID)
TO service_role;

COMMIT;