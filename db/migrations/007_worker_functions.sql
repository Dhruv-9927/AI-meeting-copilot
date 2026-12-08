BEGIN;

-- FUNCTION 1: Claim the next pending job

CREATE OR REPLACE FUNCTION public.claim_job()
RETURNS SETOF public.jobs
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = ''
AS $$
DECLARE
    v_job public.jobs%ROWTYPE;
BEGIN
    SELECT j.*
    INTO v_job
    FROM public.jobs j
    JOIN public.meetings m
        ON m.id = j.meeting_id
    WHERE j.status = 'pending'
      AND m.status = 'uploaded'
    ORDER BY j.created_at, j.id
    LIMIT 1
    FOR UPDATE OF j SKIP LOCKED;

    IF NOT FOUND THEN
        RETURN;
    END IF;

    UPDATE public.jobs
    SET status = 'processing',
        attempts = attempts + 1,
        error = NULL
    WHERE id = v_job.id
    RETURNING * INTO v_job;

    UPDATE public.meetings
    SET status = 'processing'
    WHERE id = v_job.meeting_id;

    RETURN NEXT v_job;
END;
$$;


-- FUNCTION 2: Complete a job and save transcript

CREATE OR REPLACE FUNCTION public.complete_job(
    p_job_id UUID,
    p_segments JSONB
)
RETURNS BOOLEAN
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = ''
AS $$
DECLARE
    v_meeting_id UUID;
BEGIN
    SELECT meeting_id
    INTO v_meeting_id
    FROM public.jobs
    WHERE id = p_job_id
      AND status = 'processing'
    FOR UPDATE;

    IF NOT FOUND THEN
        RETURN FALSE;
    END IF;

    IF p_segments IS NULL
       OR jsonb_typeof(p_segments) <> 'array' THEN
        RAISE EXCEPTION 'Invalid transcript segments';
    END IF;

    DELETE FROM public.segments
    WHERE meeting_id = v_meeting_id;

    INSERT INTO public.segments (
        meeting_id,
        start_ms,
        end_ms,
        text,
        speaker_label
    )
    SELECT
        v_meeting_id,
        (segment->>'start_ms')::INTEGER,
        (segment->>'end_ms')::INTEGER,
        segment->>'text',
        segment->>'speaker_label'
    FROM jsonb_array_elements(p_segments) AS segment;

    UPDATE public.jobs
    SET status = 'completed',
        error = NULL
    WHERE id = p_job_id;

    UPDATE public.meetings
    SET status = 'ready'
    WHERE id = v_meeting_id;

    RETURN TRUE;
END;
$$;


-- FUNCTION 3: Mark a job as failed

CREATE OR REPLACE FUNCTION public.fail_job(
    p_job_id UUID,
    p_error TEXT
)
RETURNS BOOLEAN
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = ''
AS $$
DECLARE
    v_meeting_id UUID;
BEGIN
    SELECT meeting_id
    INTO v_meeting_id
    FROM public.jobs
    WHERE id = p_job_id
      AND status = 'processing'
    FOR UPDATE;

    IF NOT FOUND THEN
        RETURN FALSE;
    END IF;

    UPDATE public.jobs
    SET status = 'failed',
        error = LEFT(p_error, 1000)
    WHERE id = p_job_id;

    UPDATE public.meetings
    SET status = 'failed'
    WHERE id = v_meeting_id;

    RETURN TRUE;
END;
$$;


-- SECURITY: Only backend and worker can execute

REVOKE ALL ON FUNCTION public.claim_job()
FROM PUBLIC, anon, authenticated;

REVOKE ALL ON FUNCTION public.complete_job(UUID, JSONB)
FROM PUBLIC, anon, authenticated;

REVOKE ALL ON FUNCTION public.fail_job(UUID, TEXT)
FROM PUBLIC, anon, authenticated;


GRANT EXECUTE ON FUNCTION public.claim_job()
TO service_role;

GRANT EXECUTE ON FUNCTION public.complete_job(UUID, JSONB)
TO service_role;

GRANT EXECUTE ON FUNCTION public.fail_job(UUID, TEXT)
TO service_role;

COMMIT;