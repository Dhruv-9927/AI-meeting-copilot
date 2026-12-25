@echo off
cd /d "%~dp0"
if not exist ".venv\Scripts\python.exe" (
  echo Follow LOCAL-AI.md to set up Python first.
  pause
  exit /b 1
)
".venv\Scripts\python.exe" local_copilot.py
if errorlevel 1 pause
