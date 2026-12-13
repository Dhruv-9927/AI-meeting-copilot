param([ValidateSet('api','transcription','intelligence','web')][string]$Service = 'api')
$ErrorActionPreference = 'Stop'
$projectRoot = Split-Path -Parent $PSScriptRoot
Set-Location -LiteralPath $projectRoot
$python = Join-Path $projectRoot '.venv\Scripts\python.exe'
switch ($Service) {
  'api' { & $python -m uvicorn main:app --app-dir apps/api --host 127.0.0.1 --port 8000 --ws-max-size 26214400 --ws-max-queue 2 }
  'transcription' { & $python apps/worker/main.py }
  'intelligence' { & $python apps/worker/intelligence_worker.py }
  'web' { Set-Location -LiteralPath (Join-Path $projectRoot 'apps/web'); npm.cmd run dev }
}
exit $LASTEXITCODE
