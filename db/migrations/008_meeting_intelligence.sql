BEGIN;

CREATE TABLE public.meeting_intelligence (

    meeting_id UUID PRIMARY KEY
        REFERENCES public.meetings(id)
        ON DELETE CASCADE,

    status TEXT NOT NULL DEFAULT 'pending'
        CHECK (
            status IN (
                'pending',
                'processing',
                'ready',
                'failed'
            )
        ),

    intelligence JSONB,

    attempts INTEGER NOT NULL DEFAULT 0
        CHECK (attempts >= 0),

    error TEXT,

    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),

    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),

    CHECK (
        (status = 'ready'
         AND intelligence IS NOT NULL
         AND jsonb_typeof(intelligence) = 'object')
        OR
        (status <> 'ready'
         AND intelligence IS NULL)
    )

);

CREATE INDEX intelligence_pending_idx
ON public.meeting_intelligence(created_at)
WHERE status = 'pending';


ALTER TABLE public.meeting_intelligence
ENABLE ROW LEVEL SECURITY;


REVOKE ALL ON public.meeting_intelligence
FROM PUBLIC, anon, authenticated;


GRANT SELECT, INSERT, UPDATE, DELETE
ON public.meeting_intelligence
TO service_role;

CREATE OR REPLACE FUNCTION public.queue_intelligence(
    p_meeting_id UUID,
    p_user_id UUID
)

RETURNS BOOLEAN

LANGUAGE plpgsql

SECURITY INVOKER

SET search_path = ''

AS $$

BEGIN

    IF NOT EXISTS (

        SELECT 1
        FROM public.meetings

        WHERE id = p_meeting_id

        AND user_id = p_user_id

        AND status = 'ready'

    ) THEN

        RETURN FALSE;

    END IF;


    INSERT INTO public.meeting_intelligence (
        meeting_id,
        status
    )

    VALUES (
        p_meeting_id,
        'pending'
    )

    ON CONFLICT (meeting_id)

    DO UPDATE SET

        status = 'pending',

        intelligence = NULL,

        error = NULL,

        updated_at = NOW()

    WHERE public.meeting_intelligence.status = 'failed'

    AND public.meeting_intelligence.attempts < 3;


    RETURN EXISTS (

        SELECT 1
        FROM public.meeting_intelligence

        WHERE meeting_id = p_meeting_id

        AND status IN (
            'pending',
            'processing',
            'ready'
        )

    );

END;

$$;
CREATE OR REPLACE FUNCTION public.claim_intelligence()

RETURNS SETOF public.meeting_intelligence

LANGUAGE plpgsql

SECURITY INVOKER

SET search_path = ''

AS $$

DECLARE

    v_meeting_id UUID;

BEGIN

    SELECT mi.meeting_id

    INTO v_meeting_id

    FROM public.meeting_intelligence mi

    JOIN public.meetings m

    ON m.id = mi.meeting_id

    WHERE mi.status = 'pending'

    AND mi.attempts < 3

    AND m.status = 'ready'

    ORDER BY mi.created_at, mi.meeting_id

    LIMIT 1

    FOR UPDATE OF mi SKIP LOCKED;


    IF NOT FOUND THEN

        RETURN;

    END IF;


    RETURN QUERY

    UPDATE public.meeting_intelligence

    SET

        status = 'processing',

        attempts = attempts + 1,

        error = NULL,

        updated_at = NOW()

    WHERE meeting_id = v_meeting_id

    RETURNING *;

END;

$$;
REVOKE ALL ON FUNCTION
public.queue_intelligence(UUID, UUID)
FROM PUBLIC, anon, authenticated;


REVOKE ALL ON FUNCTION
public.claim_intelligence()
FROM PUBLIC, anon, authenticated;


GRANT EXECUTE ON FUNCTION
public.queue_intelligence(UUID, UUID)
TO service_role;


GRANT EXECUTE ON FUNCTION
public.claim_intelligence()
TO service_role;
COMMIT;