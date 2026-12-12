@echo off
cd /d "%~dp0"
where python >nul 2>&1 || goto fail
where npm >nul 2>&1 || goto fail
python -m venv .venv || goto fail
.venv\Scripts\python.exe -m pip install -r backend\requirements.txt || goto fail
pushd frontend
call npm ci --no-audit --no-fund || (popd & goto fail)
popd
echo Installation complete. Run start_windows.bat.
echo Ollama is optional. See README.md before enabling a local model.
pause
exit /b 0
:fail
echo Installation failed. Check Python, Node.js and internet connection.
pause
exit /b 1
