"""
Ex-3 Attendance-cum-Secrecy Memo Studio — Local Web App
Run with: python3 app.py
"""

from __future__ import annotations

import io
import os
import socket
import threading
import webbrowser
from typing import Any, Dict, List

import openpyxl
from flask import Flask, jsonify, render_template, request, send_file

from excel_parser import parse_uploaded_file


app = Flask(__name__)
app.config["MAX_CONTENT_LENGTH"] = 64 * 1024 * 1024  # 64 MB


def _build_sample_workbook_bytes() -> bytes:
    """Create a realistic multi-program CU ERP Open Elective Excel workbook in memory."""
    wb = openpyxl.Workbook()
    ws = wb.active
    ws.title = "Open Elective List"

    ws.append([
        "SrNo", "UID", "AccountNumber", "Name", "SubjectCode", "SubjectName",
        "ProgramCode", "ProgramName", "StudentSection", "studentGroup",
        "StudentStatus", "STATUS", "Remarks", "suspensionstatus"
    ])

    sample_groups = [
        ("BP201", "Bachelor of Pharmacy", "23BPH", 10078, "PH_AAO-200_1", [
            ("BI IRIE HAROLD CYRIAQUE ZOUGOU", "Active", "Clear", "-", "OK"),
            ("AARAV SHARMA", "Active", "Clear", "-", "OK"),
            ("PRIYA NAIR", "Active", "Clear", "-", "OK"),
            ("ROHAN GUPTA", "Pending Dues", "Clear", "Total Amount pending :12000", "OK"),
            ("ISHITA BANSAL", "Active", "Clear", "-", "OK"),
        ]),
        ("CE201", "Bachelor of Engineering (Civil Engineering)", "24BCE", 10066, "PH_AAO-200_1", [
            ("SAILESH KUMAR MANDAL", "Pending Dues", "Clear", "Total Amount pending :67000", "OK"),
            ("KABIR MEHTA", "Active", "Clear", "-", "OK"),
            ("NEHA THAKUR", "Active", "Clear", "-", "OK"),
            ("SIDDHARTH JOSHI", "Active", "Clear", "-", "OK"),
            ("MUSKAN GARG", "Active", "Clear", "-", "OK"),
            ("YASH TIWARI", "Active", "Clear", "-", "OK"),
            ("TANYA KAPOOR", "Active", "Clear", "-", "OK"),
            ("MANAV CHOUDHARY", "Active", "Clear", "-", "OK"),
            ("RIYA BHATIA", "Active", "Clear", "-", "OK"),
            ("PRANAV SAXENA", "Active", "Clear", "-", "OK"),
            ("SANYA MITTAL", "Active", "Clear", "-", "OK"),
            ("GAURAV CHAUHAN", "Active", "Clear", "-", "OK"),
            ("DIVYA MENON", "Active", "Clear", "-", "OK"),
            ("DEVANSH MALHOTRA", "Active", "Clear", "-", "OK"),
            ("KRITI ARORA", "Active", "Clear", "-", "OK"),
            ("ADITYA KULKARNI", "Active", "Clear", "-", "OK"),
            ("SIMRAN KAUR", "Active", "Clear", "-", "OK"),
        ]),
        ("BS201", "Bachelor of Science (Hons./Hons. with Research) (Biotechnology)", "25BBT", 10264, "PH_AAO-200_1", [
            ("ANSHIT BHUSHAN", "Pending Dues", "Detained", "Total Amount pending :68200", "OK"),
            ("MEERA IYER", "Active", "Clear", "-", "OK"),
            ("KARANJIT GILL", "Active", "Clear", "-", "OK"),
            ("SNEHA REDDY", "Active", "Clear", "-", "OK"),
        ]),
    ]

    sr = 1
    acc = 12300182
    for prog_code, prog_name, uid_prefix, start_num, section, students in sample_groups:
        for i, (name, st_status, status, remarks, susp) in enumerate(students):
            uid = f"{uid_prefix}{start_num + i}"
            ws.append([
                sr,
                uid,
                str(acc + sr),
                name,
                "AAO-200",
                "In-flight and Cabin crew Operations",
                prog_code,
                prog_name,
                section,
                "A",
                st_status,
                status,
                remarks,
                susp,
            ])
            sr += 1

    buf = io.BytesIO()
    wb.save(buf)
    return buf.getvalue()


@app.route("/")
def index() -> str:
    return render_template("index.html")


@app.route("/api/parse", methods=["POST"])
def api_parse() -> Any:
    files = request.files.getlist("files")
    if not files:
        return jsonify({"ok": False, "error": "Please upload at least one Excel or CSV file."}), 400

    all_sheets: List[Dict[str, Any]] = []
    errors: List[str] = []

    for f in files:
        if not f or not f.filename:
            continue
        raw = f.read()
        if not raw:
            errors.append(f"'{f.filename}' is empty.")
            continue
        try:
            parsed_sheets = parse_uploaded_file(raw, f.filename)
            if not parsed_sheets:
                errors.append(f"No readable student table found in '{f.filename}'.")
            else:
                all_sheets.extend(parsed_sheets)
        except Exception as exc:
            errors.append(str(exc))

    if not all_sheets:
        return jsonify({
            "ok": False,
            "error": " | ".join(errors) if errors else "Could not extract any student rows.",
        }), 400

    return jsonify({
        "ok": True,
        "sheets": all_sheets,
        "warnings": errors,
    })


@app.route("/api/sample", methods=["GET"])
def api_sample() -> Any:
    sample_bytes = _build_sample_workbook_bytes()
    parsed = parse_uploaded_file(sample_bytes, "Sample_Open_Elective_Students.xlsx")
    return jsonify({
        "ok": True,
        "sheets": parsed,
        "warnings": [],
    })


@app.route("/api/sample/download", methods=["GET"])
def api_sample_download() -> Any:
    sample_bytes = _build_sample_workbook_bytes()
    return send_file(
        io.BytesIO(sample_bytes),
        mimetype="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        as_attachment=True,
        download_name="Sample_Open_Elective_Students.xlsx",
    )


def _find_open_port(preferred: int = 5065) -> int:
    for port in [preferred, *range(5066, 5085)]:
        with socket.socket(socket.AF_INET, socket.SOCK_STREAM) as s:
            if s.connect_ex(("127.0.0.1", port)) != 0:
                return port
    return preferred


if __name__ == "__main__":
    host = os.environ.get("HOST", "127.0.0.1")
    port = int(os.environ.get("PORT", _find_open_port(5065)))
    url = f"http://{host}:{port}"
    print(f"\n  Attendance-cum-Secrecy Memo Studio running at: {url}\n")
    if os.environ.get("OPEN_BROWSER") == "1":
        threading.Timer(1.0, lambda: webbrowser.open(url)).start()
    app.run(host=host, port=port, debug=False)
