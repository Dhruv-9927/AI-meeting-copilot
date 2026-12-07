CREATE POLICY "Users can view own meetings"
ON public.meetings
FOR SELECT
TO authenticated
USING (user_id = (SELECT auth.uid()));


CREATE POLICY "Users can create own meetings"
ON public.meetings
FOR INSERT
TO authenticated
WITH CHECK (user_id = (SELECT auth.uid()));


CREATE POLICY "Users can update own meetings"
ON public.meetings
FOR UPDATE
TO authenticated
USING (user_id = (SELECT auth.uid()))
WITH CHECK (user_id = (SELECT auth.uid()));


CREATE POLICY "Users can delete own meetings"
ON public.meetings
FOR DELETE
TO authenticated
USING (user_id = (SELECT auth.uid()));