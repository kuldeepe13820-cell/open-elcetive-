#!/usr/bin/env bash
set -e
cd "$(dirname "$0")"

PY="$(command -v python3 || command -v python || true)"
if [ -z "$PY" ]; then
  echo "Python 3 not found. Please install Python 3 (e.g., sudo apt install python3 python3-venv)."
  exit 1
fi

"$PY" run.py "$@"
