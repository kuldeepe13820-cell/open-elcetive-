#!/bin/bash
cd "$(dirname "$0")"

PY="/Library/Frameworks/Python.framework/Versions/3.14/bin/python3"
if [ ! -x "$PY" ]; then
  PY="$(command -v python3)"
fi

echo "Starting Ex-3 Attendance-cum-Secrecy Memo Studio..."
(sleep 1.2 && open "http://127.0.0.1:5065") &
"$PY" app.py
STATUS=$?
if [ $STATUS -ne 0 ]; then
  echo ""
  echo "Server exited with error code $STATUS."
  read -r -p "Press Enter to close..."
fi
