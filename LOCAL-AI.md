# Meeting Copilot on this laptop

Open **Start Local Copilot.cmd** with Ollama running. The first launch can take several minutes. Choose a recording up to 25 MiB, including a WebM from the Chrome extension. Confirm consent. The transcript appears first, followed by section summaries, decisions, proposed tasks, open questions and written updates. Ask a question at the bottom and verify the cited excerpts. Export JSON to keep transcripts, minutes, task suggestions and answers. Results otherwise stay in memory. Save before changing files or closing. Treat the export as sensitive data.

**Review every result.** Check names, negation and deadlines against the audio. The model can invent tasks or mistranscribe Hinglish, including names. Local processing does not establish consent. There is no speaker identification. Long recordings are handled section by section. The desktop tool does not reconcile later corrections across sections. Question answering uses keyword-ranked excerpts, so opposing evidence may be outside the selected context. A correct citation ID cannot guarantee the answer is true. The local tool does not synchronize meetings, tasks or accounts with Azure.

## Reinstall on another Windows machine
Use Python 3.11 with Tk, FFmpeg on PATH and Ollama. In PowerShell from this directory run the following. Setup downloads dependencies and models. Subsequent processing uses cached Whisper weights and the loopback Ollama API. Do not enable cloud models or public Ollama access.

```powershell
py -3.11 -m venv .venv
.venv\Scripts\python.exe -m pip install -r requirements-local.txt
ollama pull qwen3:4b
.venv\Scripts\python.exe -c "from faster_whisper import WhisperModel; WhisperModel('small',device='cpu',compute_type='int8')"
.venv\Scripts\python.exe local_copilot.py
```

## Provider settings for developers
The desktop launcher forces COPILOT_AI_MODE=local. Existing API and worker code defaults to cloud. In a separately configured installation with the local dependencies and cached models on that host, local selects only offline models. cloud_then_local selects Gemini and Groq first, then tries local inference on a temporary error such as a quota response. It requires valid cloud configuration and permission to send the meeting to those providers. Permanent errors and schema failures are surfaced to users. There is no automatic local-to-cloud upload. Local inference uses the loopback address on the process host. Setting this flag on Azure cannot connect to the laptop. The beta was not changed.

## Reproduce the benchmark
Use the supplied synthetic benchmark directory. The six fixtures are synthetic, two per group. The saved cloud figures are historical. The benchmark checks the SHA-256 of FFmpeg's mono 16 kHz MP3 stream against those results. Different FFmpeg builds can change the hash. Use the matching FFmpeg version rather than skipping the check. Use a fresh output filename each time.

```powershell
.venv\Scripts\python.exe benchmark_local.py benchmark my-run.jsonl
.venv\Scripts\python.exe smoke_desktop.py benchmark\beta0.wav
```

Raw word error rate uses case-folded tokens and edit distance. The normalized measure uses the existing Roman Hindi and Devanagari normalization function for code-switched clips. Timings depend on model startup and system load. The samples were used to refine prompts, so they do not establish independent generalization. Use separate consented human recordings before making accuracy claims.
