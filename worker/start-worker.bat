@echo off
setlocal enabledelayedexpansion

echo ========================================================================
echo  FrameLens Local Training Worker - Windows Launcher
echo  Target Profile: Intel i5-12400F / NVIDIA RTX 3050 6GB / 16GB RAM
echo  Security: Localhost-only binding (127.0.0.1:8765)
echo ========================================================================

where python >nul 2>nul
if errorlevel 1 (
  echo [ERROR] Python 3.10+ not found on PATH. Install Python and retry.
  pause
  exit /b 1
)

where ffmpeg >nul 2>nul
if errorlevel 1 (
  echo [WARN] FFmpeg not detected on PATH. Install FFmpeg for full video decoding support.
)

if not exist ".venv" (
  echo [SETUP] Creating Python virtual environment .venv...
  python -m venv .venv
)

call .venv\Scripts\activate.bat

echo [SETUP] Installing/verifying requirements...
pip install --upgrade pip >nul
pip install -r requirements.txt

REM Optional: Point REA_VIDEO_PATH to your local clone of https://github.com/JuneYaooo/rea-video
REM set REA_VIDEO_PATH=C:\dev\rea-video

REM Limit thread oversubscription on i5-12400F (6P cores / 12 threads) and 16GB RAM
set OMP_NUM_THREADS=6
set OPENBLAS_NUM_THREADS=6

echo [START] Launching FastAPI worker on http://127.0.0.1:8765 ...
python main.py

pause
