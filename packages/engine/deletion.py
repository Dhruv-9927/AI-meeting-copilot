"""Leased idempotent cleanup; SQL owns bounded retry scheduling."""
from datetime import datetime, timezone


def finish_deletion(admin, meeting_id, user_id, audio_path):
    token = None
    try:
        claims = admin.rpc('claim_recording_deletion', {'p_meeting_id': meeting_id, 'p_user_id': user_id}).execute().data
        if not claims:
            rows = admin.table('meetings').select('id').eq('id', meeting_id).limit(1).execute().data
            return not rows  # Missing is complete; busy/backoff/exhausted remains pending.
        claim = claims[0]
        token, audio_path = claim['lease_token'], claim['audio_path']
        if audio_path:
            storage = admin.storage.from_('meeting-audio')
            folder, name = audio_path.rsplit('/', 1)
            def exists():
                return any(row.get('name') == name for row in storage.list(folder, {'search': name, 'limit': 100}))
            if exists():
                try:
                    storage.remove([audio_path])
                except Exception:
                    if exists():
                        raise RuntimeError('Storage deletion incomplete') from None
                if exists():
                    raise RuntimeError('Storage deletion not confirmed')
        completed = admin.rpc('finish_recording_deletion', {'p_meeting_id': meeting_id, 'p_user_id': user_id, 'p_token': token}).execute().data
        if completed is not True:
            raise RuntimeError('Cleanup completion rejected')
        return True
    except Exception:
        if token:
            try:
                admin.rpc('fail_recording_deletion', {'p_meeting_id': meeting_id, 'p_token': token}).execute()
            except Exception:
                pass  # Lease expiry permits recovery. Never persist provider text.
        return False


def recover_deletions(admin):
    rows = (admin.table('recording_deletions').select('meeting_id,user_id,audio_path')
            .lt('attempts', 8).lte('next_attempt_at', datetime.now(timezone.utc).isoformat())
            .or_('lease_token.is.null,lease_expires_at.lte.' + datetime.now(timezone.utc).isoformat())
            .order('next_attempt_at').order('meeting_id').limit(5).execute().data)
    for row in rows:
        finish_deletion(admin, **row)
