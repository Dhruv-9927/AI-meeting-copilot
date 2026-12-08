BEGIN;

REVOKE INSERT, UPDATE, DELETE
ON public.meetings,
   public.jobs,
   public.segments,
   public.action_items
FROM authenticated, anon, PUBLIC;

CREATE UNIQUE INDEX IF NOT EXISTS one_job_per_meeting
ON public.jobs(meeting_id);

COMMIT;