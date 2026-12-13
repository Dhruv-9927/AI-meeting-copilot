import shutil
import subprocess
import wave
import pytest
from packages.engine import live

@pytest.mark.skipif(not shutil.which('ffmpeg'), reason='FFmpeg is not installed')
def test_live_snapshot_uses_last_thirty_seconds_with_absolute_timestamps(tmp_path, monkeypatch):
    source = tmp_path / 'synthetic.webm'
    subprocess.run(['ffmpeg','-y','-f','lavfi','-i','sine=frequency=440:duration=35',
                    '-c:a','libopus',str(source)],check=True,capture_output=True)
    def transcribe(path, **kwargs):
        with wave.open(path) as audio:
            assert audio.getnframes()/audio.getframerate() == 30
        return [{'text':'Mocked ASR output','start_ms':1000,'end_ms':2000,'speaker_label':None}]
    monkeypatch.setattr(live,'transcribe_audio',transcribe)
    result = live.transcribe_snapshot(source.read_bytes(),'webm')
    assert 4900 <= result['window_start_ms'] <= 5100
    assert result['segments'][0]['start_ms'] == result['window_start_ms'] + 1000


@pytest.mark.skipif(not shutil.which('ffmpeg'), reason='FFmpeg is not installed')
def test_live_audio_longer_than_server_duration_is_rejected(tmp_path, monkeypatch):
    source = tmp_path / 'long.webm'
    subprocess.run(['ffmpeg','-y','-f','lavfi','-i','sine=duration=3','-c:a','libopus',str(source)],check=True,capture_output=True)
    with pytest.raises(ValueError, match='duration'):
        live.transcribe_snapshot(source.read_bytes(), 'webm', max_duration=1)
