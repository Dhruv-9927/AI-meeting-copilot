BEGIN;

ALTER TABLE public.action_items
ADD COLUMN IF NOT EXISTS source_index INTEGER;

ALTER TABLE public.action_items
ADD CONSTRAINT action_items_source_index_check
CHECK (
    source_index IS NULL
    OR source_index >= 0
);

CREATE UNIQUE INDEX IF NOT EXISTS
idx_action_items_unique_source
ON public.action_items (
    meeting_id,
    source_index
);

CREATE INDEX IF NOT EXISTS
idx_action_items_status
ON public.action_items (status);

CREATE INDEX IF NOT EXISTS
idx_action_items_due_at
ON public.action_items (due_at);

ALTER TABLE public.action_items
ENABLE ROW LEVEL SECURITY;

REVOKE INSERT, UPDATE, DELETE
ON public.action_items
FROM PUBLIC, anon, authenticated;

GRANT SELECT
ON public.action_items
TO authenticated;

GRANT SELECT, INSERT, UPDATE, DELETE
ON public.action_items
TO service_role;


CREATE OR REPLACE FUNCTION public.save_meeting_tasks(
    p_meeting_id UUID,
    p_intelligence JSONB,
    p_tasks JSONB
)
RETURNS INTEGER
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = ''
AS $$
DECLARE
    v_task JSONB;
    v_evidence UUID[];
    v_source_index INTEGER;
    v_inserted INTEGER := 0;
    v_rows INTEGER;
BEGIN

    IF jsonb_typeof(p_tasks)
        IS DISTINCT FROM 'array'
    THEN
        RAISE EXCEPTION 'Tasks must be an array';
    END IF;

    IF jsonb_typeof(
        p_intelligence -> 'action_items'
    ) IS DISTINCT FROM 'array'
    THEN
        RAISE EXCEPTION 'Invalid intelligence tasks';
    END IF;

    IF jsonb_array_length(p_tasks) <>
       jsonb_array_length(
           p_intelligence -> 'action_items'
       )
    THEN
        RAISE EXCEPTION 'Task count mismatch';
    END IF;

    FOR v_task, v_source_index IN

        SELECT
            value,
            (ordinality - 1)::INTEGER

        FROM jsonb_array_elements(p_tasks)
        WITH ORDINALITY

    LOOP

        IF NULLIF(
            btrim(v_task ->> 'text'),
            ''
        ) IS NULL
        THEN
            RAISE EXCEPTION 'Task text is required';
        END IF;

        SELECT ARRAY(
            SELECT value::UUID
            FROM jsonb_array_elements_text(
                v_task -> 'evidence_segment_ids'
            )
        )
        INTO v_evidence;

        IF cardinality(v_evidence) = 0 THEN
            RAISE EXCEPTION 'Task evidence is required';
        END IF;

        IF EXISTS (
            SELECT 1
            FROM unnest(v_evidence) AS e(segment_id)
            WHERE NOT EXISTS (
                SELECT 1
                FROM public.segments s
                WHERE s.id = e.segment_id
                AND s.meeting_id = p_meeting_id
            )
        )
        THEN
            RAISE EXCEPTION 'Invalid task evidence';
        END IF;

        INSERT INTO public.action_items (
            meeting_id,
            source_index,
            text,
            owner_name,
            due_text,
            due_at,
            status,
            needs_review,
            evidence_segment_ids
        )
        VALUES (
            p_meeting_id,
            v_source_index,
            btrim(v_task ->> 'text'),
            NULLIF(
                btrim(v_task ->> 'owner_name'),
                ''
            ),
            v_task ->> 'due_text',
            (v_task ->> 'due_at')::TIMESTAMPTZ,
            'open',
            TRUE,
            v_evidence
        )
        ON CONFLICT (
            meeting_id,
            source_index
        )
        DO NOTHING;

        GET DIAGNOSTICS v_rows = ROW_COUNT;

        v_inserted := v_inserted + v_rows;

    END LOOP;

    RETURN v_inserted;

END;
$$;


CREATE OR REPLACE FUNCTION public.complete_intelligence(
    p_meeting_id UUID,
    p_attempt INTEGER,
    p_intelligence JSONB,
    p_tasks JSONB
)
RETURNS BOOLEAN
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = ''
AS $$
BEGIN

    PERFORM 1
    FROM public.meeting_intelligence
    WHERE meeting_id = p_meeting_id
    AND status = 'processing'
    AND attempts = p_attempt
    FOR UPDATE;

    IF NOT FOUND THEN
        RETURN FALSE;
    END IF;

    PERFORM public.save_meeting_tasks(
        p_meeting_id,
        p_intelligence,
        p_tasks
    );

    UPDATE public.meeting_intelligence
    SET
        status = 'ready',
        intelligence = p_intelligence,
        error = NULL,
        updated_at = NOW()
    WHERE meeting_id = p_meeting_id;

    RETURN TRUE;

END;
$$;


CREATE OR REPLACE FUNCTION public.backfill_meeting_tasks(
    p_meeting_id UUID,
    p_intelligence JSONB,
    p_tasks JSONB
)
RETURNS INTEGER
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = ''
AS $$
BEGIN

    PERFORM 1
    FROM public.meeting_intelligence
    WHERE meeting_id = p_meeting_id
    AND status = 'ready'
    AND intelligence = p_intelligence
    FOR UPDATE;

    IF NOT FOUND THEN
        RAISE EXCEPTION
            'Ready intelligence not found or changed';
    END IF;

    RETURN public.save_meeting_tasks(
        p_meeting_id,
        p_intelligence,
        p_tasks
    );

END;
$$;


REVOKE ALL ON FUNCTION
public.save_meeting_tasks(UUID, JSONB, JSONB)
FROM PUBLIC, anon, authenticated;

REVOKE ALL ON FUNCTION
public.complete_intelligence(
    UUID, INTEGER, JSONB, JSONB
)
FROM PUBLIC, anon, authenticated;

REVOKE ALL ON FUNCTION
public.backfill_meeting_tasks(UUID, JSONB, JSONB)
FROM PUBLIC, anon, authenticated;


GRANT EXECUTE ON FUNCTION
public.save_meeting_tasks(UUID, JSONB, JSONB)
TO service_role;

GRANT EXECUTE ON FUNCTION
public.complete_intelligence(
    UUID, INTEGER, JSONB, JSONB
)
TO service_role;

GRANT EXECUTE ON FUNCTION
public.backfill_meeting_tasks(UUID, JSONB, JSONB)
TO service_role;

COMMIT;