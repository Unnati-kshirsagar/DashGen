@echo off
cd /d "%~dp0"
where python >nul 2>&1 || goto fail
where npm >nul 2>&1 || goto fail
python -m venv .venv || goto fail
.venv\Scripts\python.exe -m pip install -r backend\requirements.txt || goto fail
pushd frontend
call npm install || (popd & goto fail)
popd
where ollama >nul 2>&1 || goto noai
ollama pull qwen2.5:3b || goto noai
:ready
echo Installation complete. Run start_windows.bat.
pause
exit /b 0
:noai
echo Ollama unavailable. Manual dashboards work; install Ollama and pull qwen2.5:3b for AI.
goto ready
:fail
echo Installation failed. Check Python, Node.js and internet connection.
pause
exit /b 1
