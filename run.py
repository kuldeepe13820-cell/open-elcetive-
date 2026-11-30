#!/usr/bin/env python3
"""
Cross-platform launcher for Elective Attendance Memo Studio (Windows / macOS / Linux).
Automatically creates a local .venv and installs requirements if Flask/openpyxl are missing,
then starts the app and opens your default web browser.
"""

from __future__ import annotations

import os
import subprocess
import sys
import venv

ROOT_DIR = os.path.dirname(os.path.abspath(__file__))
VENV_DIR = os.path.join(ROOT_DIR, ".venv")
REQ_FILE = os.path.join(ROOT_DIR, "requirements.txt")
APP_FILE = os.path.join(ROOT_DIR, "app.py")


def _venv_python() -> str:
    if os.name == "nt":
        return os.path.join(VENV_DIR, "Scripts", "python.exe")
    return os.path.join(VENV_DIR, "bin", "python")


def _has_deps(python_exe: str) -> bool:
    try:
        res = subprocess.run(
            [python_exe, "-c", "import flask, openpyxl"],
            stdout=subprocess.DEVNULL,
            stderr=subprocess.DEVNULL,
            check=False,
        )
        return res.returncode == 0
    except OSError:
        return False


def _ensure_environment() -> str:
    # 1. If current Python already has Flask + openpyxl, use it directly
    if _has_deps(sys.executable):
        return sys.executable

    # 2. Check existing .venv
    vpy = _venv_python()
    if os.path.exists(vpy) and _has_deps(vpy):
        return vpy

    # 3. Create .venv and install dependencies cleanly
    if not os.path.exists(vpy):
        print("Setting up local Python virtual environment (.venv)...")
        venv.create(VENV_DIR, with_pip=True)

    print("Installing required packages (Flask, openpyxl)...")
    subprocess.check_call([vpy, "-m", "pip", "install", "--upgrade", "pip"])
    subprocess.check_call([vpy, "-m", "pip", "install", "-r", REQ_FILE])
    return vpy


def main() -> int:
    python_exe = _ensure_environment()
    env = os.environ.copy()
    if "--no-browser" not in sys.argv:
        env.setdefault("OPEN_BROWSER", "1")
    cmd = [python_exe, APP_FILE]
    return subprocess.call(cmd, cwd=ROOT_DIR, env=env)


if __name__ == "__main__":
    raise SystemExit(main())
