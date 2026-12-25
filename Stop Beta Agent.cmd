@echo off
cd /d "%~dp0"
pwsh.exe -NoProfile -NonInteractive -Command "$p=(Resolve-Path 'laptop_agent.py').Path; Get-CimInstance Win32_Process | Where-Object { $_.Name -eq 'pythonw.exe' -and $_.CommandLine.Contains($p) } | ForEach-Object { Stop-Process -Id $_.ProcessId -ErrorAction SilentlyContinue }"
