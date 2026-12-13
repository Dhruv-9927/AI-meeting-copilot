"""Heartbeat is advisory locally; token/expiry checks in PostgreSQL fence every write."""
from threading import Event, Thread


class Lease:
    def __init__(self, admin, kind, identifier, token, interval=15):
        self.admin, self.kind, self.identifier, self.token = admin, kind, identifier, token
        self.interval = interval
        self.stop = Event()
        self.lost = Event()

    def renew(self):
        while not self.stop.wait(self.interval):
            try:
                ok = self.admin.rpc('heartbeat_job', {'p_kind': self.kind, 'p_id': self.identifier,
                    'p_token': self.token}).execute().data
                if ok is not True:
                    self.lost.set()
                    return
            except Exception:
                self.lost.set()
                return

    def __enter__(self):
        self.thread = Thread(target=self.renew, daemon=True)
        self.thread.start()
        return self

    def __exit__(self, *args):
        self.stop.set()
        self.thread.join(timeout=2)

    def require_current(self):
        if self.lost.is_set():
            raise RuntimeError('Worker lease lost')
