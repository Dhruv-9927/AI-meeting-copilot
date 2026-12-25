import importlib.util
from pathlib import Path
import sys
from threading import Lock, Barrier
from concurrent.futures import ThreadPoolExecutor
from types import SimpleNamespace
from unittest.mock import MagicMock
import pytest

WORKER = Path(__file__).resolve().parents[1] / 'apps' / 'worker'
sys.path.insert(0, str(WORKER))
from lease import Lease
import processor


def test_heartbeat_loss_stops_local_publication():
    admin=MagicMock()
    admin.rpc.return_value.execute.return_value.data=False
    with Lease(admin,'transcription','job','token',interval=0.001) as lease:
        assert lease.lost.wait(1)
        with pytest.raises(RuntimeError): lease.require_current()
    assert not lease.thread.is_alive()


def test_concurrent_workers_only_transcribe_once(monkeypatch):
    lock, start = Lock(), Barrier(2)
    state={'claimed':False,'completed':0}
    admin=MagicMock()
    job={'id':'job','meeting_id':'meeting','lease_token':'current-token'}
    def rpc(name, args):
        def execute():
            with lock:
                if name=='claim_job':
                    rows=[] if state['claimed'] else [job]
                    state['claimed']=True
                    return SimpleNamespace(data=rows)
                if name=='complete_job_v2':
                    assert args['p_token']=='current-token'
                    state['completed']+=1
                    return SimpleNamespace(data=True)
                raise AssertionError('Unexpected RPC '+name)
        return SimpleNamespace(execute=execute)
    admin.rpc.side_effect=rpc
    admin.table.return_value.select.return_value.eq.return_value.single.return_value.execute.return_value.data={'audio_path':'private/recording.wav'}
    admin.storage.from_.return_value.download.return_value=b'fixture'
    transcribe=MagicMock(return_value=[{'text':'test','start_ms':0,'end_ms':1}])
    monkeypatch.setattr(processor,'transcribe_audio',transcribe)
    def run():
        start.wait()
        return processor.process_next_job(admin)
    with ThreadPoolExecutor(max_workers=2) as pool:
        results=list(pool.map(lambda _: run(),range(2)))
    assert sorted(results)==[False,True]
    assert state['completed']==1
    transcribe.assert_called_once()
    assert not any(c.args[0]=='queue_intelligence' for c in admin.rpc.call_args_list)


def test_worker_crash_does_not_fake_failure_or_completion(monkeypatch):
    admin=MagicMock()
    admin.rpc.return_value.execute.return_value.data=[{'id':'job','meeting_id':'meeting','lease_token':'lease'}]
    admin.table.return_value.select.return_value.eq.return_value.single.return_value.execute.return_value.data={'audio_path':'private/recording.wav'}
    admin.storage.from_.return_value.download.return_value=b'fixture'
    monkeypatch.setattr(processor,'transcribe_audio',MagicMock(side_effect=SystemExit('simulated crash')))
    with pytest.raises(SystemExit): processor.process_next_job(admin)
    assert [c.args[0] for c in admin.rpc.call_args_list]==['claim_job']
    # Recovery of this abandoned processing row is covered by the SQL lease tests.


def test_lost_lease_rejects_late_worker_result(monkeypatch):
    admin=MagicMock()
    def rpc(name, args):
        return SimpleNamespace(execute=lambda: SimpleNamespace(data=[{'id':'job','meeting_id':'meeting','lease_token':'expired'}] if name=='claim_job' else False))
    admin.rpc.side_effect=rpc
    admin.table.return_value.select.return_value.eq.return_value.single.return_value.execute.return_value.data={'audio_path':'private/recording.wav'}
    admin.storage.from_.return_value.download.return_value=b'fixture'
    monkeypatch.setattr(processor,'transcribe_audio',MagicMock(return_value=[{'text':'late'}]))
    assert processor.process_next_job(admin)
    assert [c.args[0] for c in admin.rpc.call_args_list]==['claim_job','complete_job_v2','fail_work']
    assert admin.rpc.call_args.args[1]['p_token']=='expired'
