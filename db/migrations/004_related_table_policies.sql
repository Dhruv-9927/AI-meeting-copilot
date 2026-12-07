CREATE POLICY "Users can view own meeting segments"
ON public.segments
FOR SELECT
TO authenticated
USING (
    EXISTS (
        SELECT 1 FROM public.meetings
        WHERE meetings.id = segments.meeting_id
        AND meetings.user_id = (SELECT auth.uid())
    )
);

CREATE POLICY "Users can view own action items"
ON public.action_items
FOR SELECT
TO authenticated
USING (
    EXISTS (
        SELECT 1 FROM public.meetings
        WHERE meetings.id = action_items.meeting_id
        AND meetings.user_id = (SELECT auth.uid())
    )
);

CREATE POLICY "Users can view own processing jobs"
ON public.jobs
FOR SELECT
TO authenticated
USING (
    EXISTS (
        SELECT 1 FROM public.meetings
        WHERE meetings.id = jobs.meeting_id
        AND meetings.user_id = (SELECT auth.uid())
    )
);