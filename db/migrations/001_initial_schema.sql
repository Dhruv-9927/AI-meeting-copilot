BEGIN;

-- Enable vector search for future AI features
CREATE EXTENSION IF NOT EXISTS vector;

-- 1. Meetings Table

CREATE TABLE meetings (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),

    user_id UUID NOT NULL
        REFERENCES auth.users(id) ON DELETE CASCADE,

    title TEXT NOT NULL,

    status TEXT NOT NULL DEFAULT 'recording'
        CHECK (status IN (
            'recording',
            'uploaded',
            'processing',
            'ready',
            'failed'
        )),

    audio_path TEXT,

    consent_at TIMESTAMPTZ NOT NULL,

    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);


-- 2. Transcript Segments Table

CREATE TABLE segments (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),

    meeting_id UUID NOT NULL
        REFERENCES meetings(id) ON DELETE CASCADE,

    start_ms INTEGER NOT NULL
        CHECK (start_ms >= 0),

    end_ms INTEGER NOT NULL
        CHECK (end_ms >= start_ms),

    text TEXT NOT NULL,

    speaker_label TEXT,

    edited BOOLEAN NOT NULL DEFAULT FALSE
);


-- 3. Action Items Table

CREATE TABLE action_items (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),

    meeting_id UUID NOT NULL
        REFERENCES meetings(id) ON DELETE CASCADE,

    text TEXT NOT NULL,

    owner_name TEXT,

    owner_user_id UUID
        REFERENCES auth.users(id) ON DELETE SET NULL,

    due_at TIMESTAMPTZ,

    due_text TEXT,

    status TEXT NOT NULL DEFAULT 'open'
        CHECK (status IN ('open', 'done')),

    needs_review BOOLEAN NOT NULL DEFAULT TRUE,

    evidence_segment_ids UUID[] DEFAULT '{}',

    approved_by UUID
        REFERENCES auth.users(id) ON DELETE SET NULL,

    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);


-- 4. Processing Jobs Table

CREATE TABLE jobs (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),

    meeting_id UUID NOT NULL
        REFERENCES meetings(id) ON DELETE CASCADE,

    status TEXT NOT NULL DEFAULT 'pending'
        CHECK (status IN (
            'pending',
            'processing',
            'completed',
            'failed'
        )),

    attempts INTEGER NOT NULL DEFAULT 0
        CHECK (attempts >= 0),

    error TEXT,

    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);


-- Indexes for faster searching

CREATE INDEX idx_meetings_user
ON meetings(user_id);

CREATE INDEX idx_segments_meeting
ON segments(meeting_id);

CREATE INDEX idx_action_items_meeting
ON action_items(meeting_id);

CREATE INDEX idx_jobs_status
ON jobs(status);

CREATE INDEX idx_jobs_meeting
ON jobs(meeting_id);


-- Enable database security

ALTER TABLE meetings ENABLE ROW LEVEL SECURITY;

ALTER TABLE segments ENABLE ROW LEVEL SECURITY;

ALTER TABLE action_items ENABLE ROW LEVEL SECURITY;

ALTER TABLE jobs ENABLE ROW LEVEL SECURITY;

COMMIT;