#!/bin/bash
cd "$(dirname "$0")"

PY="$(command -v python3 || command -v python)"
if [ -z "$PY" ]; then
  for candidate in /opt/homebrew/bin/python3 /usr/local/bin/python3 /Library/Frameworks/Python.framework/Versions/Current/bin/python3; do
    if [ -x "$candidate" ]; then
      PY="$candidate"
      break
    fi
  done
fi

if [ -z "$PY" ]; then
  echo "Python 3 was not found. Please install Python 3 from https://www.python.org/downloads/"
  read -r -p "Press Enter to close..."
  exit 1
fi

echo "Starting Elective Attendance Memo Studio using: $PY"
"$PY" run.py
STATUS=$?
if [ $STATUS -ne 0 ]; then
  echo ""
  echo "Server exited with error code $STATUS."
  read -r -p "Press Enter to close..."
fi
