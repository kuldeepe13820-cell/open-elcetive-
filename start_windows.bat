@echo off
cd /d "%~dp0"
echo Starting Elective Attendance Memo Studio...

where py >nul 2>nul
if %errorlevel%==0 (
  py -3 run.py
  goto :end
)

where python >nul 2>nul
if %errorlevel%==0 (
  python run.py
  goto :end
)

where python3 >nul 2>nul
if %errorlevel%==0 (
  python3 run.py
  goto :end
)

echo.
echo Python 3 was not found. Please install Python 3 from https://www.python.org/downloads/
echo (Be sure to check "Add Python to PATH" during installation.)

:end
if %errorlevel% neq 0 (
  echo.
  echo Application exited with error code %errorlevel%.
  pause
)
