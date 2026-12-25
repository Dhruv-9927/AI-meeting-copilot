from types import SimpleNamespace
from unittest.mock import MagicMock
from packages.engine.deletion import finish_deletion


def client(claim=True):
    admin = MagicMock()
    def rpc(name, args):
        data = ([{'lease_token':'current','audio_path':'user/meeting/audio.webm'}] if claim else []) if name == 'claim_recording_deletion' else True
        return SimpleNamespace(execute=lambda: SimpleNamespace(data=data))
    admin.rpc.side_effect = rpc
    return admin


def test_already_removed_object_completes_without_delete_request():
    admin=client()
    admin.storage.from_.return_value.list.return_value=[]
    assert finish_deletion(admin,'meeting','user','stale/caller/path')
    admin.storage.from_.return_value.remove.assert_not_called()
    assert admin.rpc.call_args.args[0]=='finish_recording_deletion'


def test_ambiguous_delete_timeout_checks_absence_before_retrying():
    admin=client();storage=admin.storage.from_.return_value
    storage.list.side_effect=[[{'name':'audio.webm'}],[],[]]
    storage.remove.side_effect=TimeoutError('private provider detail')
    assert finish_deletion(admin,'meeting','user',None)
    assert not any(c.args[0]=='fail_recording_deletion' for c in admin.rpc.call_args_list)


def test_busy_cleanup_does_not_delete_or_update_winning_attempt():
    admin=client(False)
    admin.table.return_value.select.return_value.eq.return_value.limit.return_value.execute.return_value.data=[{'id':'meeting'}]
    assert not finish_deletion(admin,'meeting','user',None)
    admin.storage.from_.assert_not_called()
    assert len(admin.rpc.call_args_list)==1


def test_duplicate_completed_cleanup_is_success():
    admin=client(False)
    admin.table.return_value.select.return_value.eq.return_value.limit.return_value.execute.return_value.data=[]
    assert finish_deletion(admin,'meeting','user',None)
    admin.storage.from_.assert_not_called()


def test_storage_failure_records_only_fenced_failure_not_provider_text():
    admin=client();admin.storage.from_.return_value.list.side_effect=RuntimeError('secret')
    assert not finish_deletion(admin,'meeting','user',None)
    name,args=admin.rpc.call_args.args
    assert name=='fail_recording_deletion' and args=={'p_meeting_id':'meeting','p_token':'current'}
