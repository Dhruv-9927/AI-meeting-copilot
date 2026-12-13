import subprocess
import tempfile
import wave
from pathlib import Path
from packages.engine.transcription import transcribe_audio


def transcribe_snapshot(payload: bytes, extension: str, max_duration: float = 1800):
    if extension not in ('webm', 'mp4'):
        raise ValueError('Unsupported live format')
    with tempfile.TemporaryDirectory() as directory:
        source = Path(directory) / ('snapshot.' + extension)
        decoded = Path(directory) / 'decoded.wav'
        tail = Path(directory) / 'tail.wav'
        source.write_bytes(payload)
        # MediaRecorder chunks are not independent files. Decode the accumulated
        # container, then send only its last 30 seconds to ASR to bound provider cost.
        subprocess.run(['ffmpeg','-y','-protocol_whitelist','file,pipe','-format_whitelist','matroska,webm,mov,mp4,m4a,3gp,3g2,mj2,mp3,wav','-i',str(source),'-vn','-ac','1','-ar','16000',
                        '-t',str(max_duration + 1),str(decoded)], check=True,capture_output=True,timeout=45)
        with wave.open(str(decoded), 'rb') as audio:
            rate = audio.getframerate()
            if audio.getnframes() / rate > max_duration:
                raise ValueError("Recording exceeds server duration limit")
            start = max(0, audio.getnframes() - 30 * rate)
            audio.setpos(start)
            frames = audio.readframes(30 * rate)
            with wave.open(str(tail), 'wb') as output:
                output.setparams(audio.getparams())
                output.writeframes(frames)
        offset = round(start * 1000 / rate)
        segments = transcribe_audio(str(tail), live=True)
        for segment in segments:
            segment['start_ms'] += offset
            segment['end_ms'] += offset
        return {'window_start_ms': offset, 'segments': segments}
