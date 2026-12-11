BEGIN;
INSERT INTO storage.buckets(id,name,public,file_size_limit)
VALUES('meeting-audio','meeting-audio',false,26214400)
ON CONFLICT(id) DO UPDATE SET public=false,file_size_limit=26214400;
COMMIT;
