CREATE POLICY "Users can upload own recordings"
ON storage.objects
FOR INSERT
TO authenticated
WITH CHECK (
    bucket_id = 'meeting-audio'
    AND (storage.foldername(name))[1] = (SELECT auth.uid()::text)
);

CREATE POLICY "Users can read own recordings"
ON storage.objects
FOR SELECT
TO authenticated
USING (
    bucket_id = 'meeting-audio'
    AND (storage.foldername(name))[1] = (SELECT auth.uid()::text)
);

CREATE POLICY "Users can delete own recordings"
ON storage.objects
FOR DELETE
TO authenticated
USING (
    bucket_id = 'meeting-audio'
    AND (storage.foldername(name))[1] = (SELECT auth.uid()::text)
);