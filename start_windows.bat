@echo off
cd /d "%~dp0"
if not exist .venv\Scripts\python.exe (echo Run install_windows.bat first. & pause & exit /b 1)
set NEXT_TELEMETRY_DISABLED=1
start "DashGen API" cmd /k "cd /d ""%~dp0backend"" && ..\.venv\Scripts\python.exe -m uvicorn main:app --host 127.0.0.1 --port 8000"
start "DashGen Web" cmd /k "cd /d ""%~dp0frontend"" && npm run dev"
timeout /t 8 /nobreak >nul
start http://127.0.0.1:3000
