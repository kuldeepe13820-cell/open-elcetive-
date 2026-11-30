"""
Robust multi-format Excel / CSV / HTML-XLS parser for University Attendance Lists.
Supports CU ERP / Open Elective exports (SrNo, UID, AccountNumber, Name,
SubjectCode, SubjectName, ProgramCode, ProgramName, StudentSection,
studentGroup, StudentStatus, STATUS, Remarks, suspensionstatus) as well as
general multi-sheet attendance workbooks.
"""

from __future__ import annotations

import csv
import datetime as dt
import io
import os
import re
from html.parser import HTMLParser
from typing import Any, Dict, List, Optional, Tuple

import openpyxl


# Common Chandigarh University UID program prefixes -> readable labels (fallback when no ProgramName column exists)
UID_PROGRAM_LABELS: Dict[str, str] = {
    "BCS": "B.E. CSE",
    "BAI": "B.E. CSE (AI & ML)",
    "BDS": "B.E. CSE (Data Science)",
    "BCC": "B.E. CSE (Cloud Computing)",
    "BIS": "B.E. CSE (Info. Security)",
    "BCY": "B.E. CSE (Cyber Security)",
    "BIO": "B.E. CSE (IoT)",
    "BET": "B.E. ECE",
    "BEE": "B.E. EE",
    "BME": "B.E. Mechanical",
    "BCE": "B.E. Civil",
    "BAE": "B.E. Aerospace",
    "BCH": "B.E. Chemical",
    "BBT": "B.E. Biotechnology",
    "BCA": "BCA",
    "MCA": "MCA",
    "BBA": "BBA",
    "MBA": "MBA",
    "BCO": "B.Com",
    "BCOM": "B.Com",
    "MCOM": "M.Com",
    "MCS": "M.E. CSE",
    "BAL": "B.A. LL.B",
    "BBL": "BBA LL.B",
    "LLB": "LL.B",
    "BPH": "Bachelor of Pharmacy",
    "BSC": "B.Sc",
    "MSC": "M.Sc",
    "BHM": "B.Sc (H&HA)",
    "BFD": "B.Design",
    "BJM": "B.A. (JMC)",
}


COLUMN_ALIASES: Dict[str, List[str]] = {
    "uid": [
        "uid",
        "u i d",
        "student uid",
        "roll no",
        "roll number",
        "rollno",
        "uni roll no",
        "university roll no",
        "enrollment no",
        "enrolment no",
        "registration no",
        "reg no",
        "student id",
        "candidate id",
    ],
    "name": [
        "student name",
        "candidate name",
        "name of student",
        "name of candidate",
        "full name",
        "name",
    ],
    "program": [
        "program name",
        "programme name",
        "program",
        "programme",
        "course/branch",
        "course branch",
        "branch",
        "course",
        "degree",
        "stream",
        "discipline",
        "class",
        "department",
        "dept",
    ],
    "program_code": [
        "program code",
        "programme code",
        "branch code",
    ],
    "batch": [
        "batch",
        "admission year",
        "passing year",
        "year",
        "session batch",
    ],
    "semester": [
        "sem",
        "semester",
        "current sem",
        "current semester",
    ],
    "type": [
        "type",
        "exam type",
        "student type",
        "category",
        "reg/reappear",
        "regular/reappear",
        "reg/re",
    ],
    "subject_code": [
        "subject code",
        "sub code",
        "paper code",
        "oe code",
        "course code",
    ],
    "subject_name": [
        "subject name",
        "sub name",
        "subject",
        "paper name",
        "open elective",
        "elective name",
        "course title",
        "course name",
    ],
    "section": [
        "student section",
        "section",
        "sec",
    ],
    "student_group": [
        "student group",
        "group",
    ],
    "student_status": [
        "student status",
        "fee status",
        "dues status",
    ],
    "exam_status": [
        "status",
        "exam status",
        "detained status",
        "eligibility",
    ],
    "remarks": [
        "remarks",
        "remark",
        "comment",
        "notes",
    ],
    "suspension_status": [
        "suspension status",
        "suspensionstatus",
        "suspended",
    ],
    "account_number": [
        "account number",
        "account no",
        "acc no",
    ],
    "centre": [
        "centre",
        "center",
        "centre/block",
        "block",
        "room",
        "room no",
    ],
    "date": [
        "date of exam",
        "exam date",
        "date",
    ],
    "session": [
        "exam session",
        "session",
        "shift",
        "slot",
    ],
    "pkt_no": [
        "pkt no",
        "packet no",
        "packet",
    ],
    "sr_no": [
        "sr no",
        "s no",
        "sno",
        "serial no",
    ],
}


def _norm_header(text: Any) -> str:
    s = str(text or "").strip()
    # Split CamelCase: ProgramName -> Program Name, SrNo -> Sr No, StudentSection -> Student Section
    s = re.sub(r"([a-z0-9])([A-Z])", r"\1 \2", s)
    s = s.lower()
    # Handle common no-space lowercase headers like suspensionstatus
    s = s.replace("suspensionstatus", "suspension status")
    s = s.replace("studentstatus", "student status")
    s = s.replace("studentsection", "student section")
    s = s.replace("studentgroup", "student group")
    s = s.replace("programname", "program name")
    s = s.replace("programcode", "program code")
    s = s.replace("subjectname", "subject name")
    s = s.replace("subjectcode", "subject code")
    s = s.replace("accountnumber", "account number")
    s = s.replace("srno", "sr no")
    s = re.sub(r"[\s_.\-]+", " ", s)
    s = re.sub(r"[^a-z0-9 /]+", "", s)
    return re.sub(r"\s+", " ", s).strip()


def _clean_cell(val: Any) -> str:
    if val is None:
        return ""
    if isinstance(val, bool):
        return str(val)
    if isinstance(val, (dt.datetime, dt.date)):
        return val.strftime("%d-%m-%Y")
    if isinstance(val, int):
        return str(val)
    if isinstance(val, float):
        if val != val:  # NaN
            return ""
        if val.is_integer():
            return str(int(val))
        return str(val).strip()
    s = str(val).strip()
    if s.lower() in {"nan", "none", "null", "nat"}:
        return ""
    if re.fullmatch(r"\d+\.0", s):
        s = s[:-2]
    return re.sub(r"\s+", " ", s)


class _SimpleHTMLTableParser(HTMLParser):
    """Parse HTML table exports (often saved with .xls extension by university ERPs)."""

    def __init__(self) -> None:
        super().__init__()
        self.tables: List[List[List[str]]] = []
        self._in_table = False
        self._in_row = False
        self._in_cell = False
        self._curr_table: List[List[str]] = []
        self._curr_row: List[str] = []
        self._curr_cell: List[str] = []

    def handle_starttag(self, tag: str, attrs: List[Tuple[str, Optional[str]]]) -> None:
        t = tag.lower()
        if t == "table":
            self._in_table = True
            self._curr_table = []
        elif t == "tr" and self._in_table:
            self._in_row = True
            self._curr_row = []
        elif t in ("td", "th") and self._in_row:
            self._in_cell = True
            self._curr_cell = []

    def handle_endtag(self, tag: str) -> None:
        t = tag.lower()
        if t in ("td", "th") and self._in_cell:
            self._in_cell = False
            text = re.sub(r"\s+", " ", "".join(self._curr_cell)).strip()
            self._curr_row.append(text)
        elif t == "tr" and self._in_row:
            self._in_row = False
            if any(c != "" for c in self._curr_row):
                self._curr_table.append(self._curr_row)
        elif t == "table" and self._in_table:
            self._in_table = False
            if self._curr_table:
                self.tables.append(self._curr_table)

    def handle_data(self, data: str) -> None:
        if self._in_cell:
            self._curr_cell.append(data)


def _score_header_row(row: List[str]) -> int:
    """Score how likely a row is to be the real column header."""
    cleaned = [_norm_header(c) for c in row]
    non_empty = [c for c in cleaned if c]
    if len(non_empty) < 2:
        return -1

    score = 0
    matched_fields = set()
    for cell in non_empty:
        for field, aliases in COLUMN_ALIASES.items():
            for alias in aliases:
                na = _norm_header(alias)
                if cell == na:
                    score += 10 if field in ("uid", "program", "program_code", "name", "subject_code", "subject_name", "semester", "batch") else 5
                    matched_fields.add(field)
                    break
                elif len(na) >= 4 and na in cell and len(cell) <= 32:
                    score += 4
                    matched_fields.add(field)
                    break

    if "uid" in matched_fields:
        score += 12
    numeric_cells = sum(1 for c in non_empty if re.fullmatch(r"\d+", c))
    if numeric_cells > len(non_empty) / 2:
        score -= 10
    return score


def _detect_column_mapping(headers: List[str]) -> Dict[str, Optional[int]]:
    """Map semantic fields to header column indices."""
    mapping: Dict[str, Optional[int]] = {k: None for k in COLUMN_ALIASES}
    normed = [_norm_header(h) for h in headers]
    used_indices = set()

    # Exact match pass (order matters: program before program_code, subject_name/code before generic)
    priority_fields = [
        "uid",
        "program",
        "program_code",
        "subject_code",
        "subject_name",
        "batch",
        "semester",
        "type",
        "name",
        "section",
        "student_group",
        "student_status",
        "exam_status",
        "remarks",
        "suspension_status",
        "account_number",
        "pkt_no",
        "centre",
        "date",
        "session",
        "sr_no",
    ]
    for field in priority_fields:
        aliases = COLUMN_ALIASES[field]
        found: Optional[int] = None
        for alias in aliases:
            na = _norm_header(alias)
            for idx, nh in enumerate(normed):
                if idx in used_indices or not nh:
                    continue
                if nh == na:
                    found = idx
                    break
            if found is not None:
                break
        if found is not None:
            mapping[field] = found
            used_indices.add(found)

    # Substring fallback pass
    for field in priority_fields:
        if mapping[field] is not None:
            continue
        aliases = COLUMN_ALIASES[field]
        found = None
        for alias in aliases:
            na = _norm_header(alias)
            if len(na) < 4:
                continue
            for idx, nh in enumerate(normed):
                if idx in used_indices or not nh:
                    continue
                if na in nh or (len(nh) >= 4 and nh in na):
                    found = idx
                    break
            if found is not None:
                break
        if found is not None:
            mapping[field] = found
            used_indices.add(found)

    return mapping


def _extract_banner_meta(banner_rows: List[List[str]]) -> Dict[str, str]:
    """Scan banner rows above the table header for subject/date/centre/session hints."""
    meta: Dict[str, str] = {}
    joined = " | ".join(_clean_cell(c) for r in banner_rows for c in r if _clean_cell(c))

    patterns = {
        "subject_code": r"Subject\s*Code\s*[:\-]?\s*([A-Z0-9\-/]{3,16})",
        "subject_name": r"Subject\s*Name\s*[:\-]?\s*([^|\n]{3,70})",
        "date": r"Date\s*(?:of\s*Exam)?\s*[:\-]?\s*(\d{1,2}[-/.]\d{1,2}[-/.]\d{2,4})",
        "centre": r"Centre\s*/?\s*Block\s*(?:No\.?)?\s*[:\-]?\s*([A-Za-z0-9\- ()]{1,30})",
        "session": r"Exam\s*Session\s*(?:\([^)]*\))?\s*[:\-]?\s*([A-Za-z0-9/ ]{1,15})",
    }
    for key, pat in patterns.items():
        m = re.search(pat, joined, flags=re.IGNORECASE)
        if m:
            meta[key] = m.group(1).strip()
    return meta


def parse_uid_hints(uid: str) -> Dict[str, str]:
    """Extract Batch (e.g. 2023) and Program code (e.g. BPH) from UID like 23BPH10078."""
    u = uid.upper().replace(" ", "")
    m = re.match(r"^(\d{2})([A-Z]{2,5})\d+", u)
    if not m:
        return {"uid_prefix": "", "uid_batch": "", "uid_prog_code": "", "uid_prog_label": ""}
    yr2, code = m.group(1), m.group(2)
    full_year = f"20{yr2}" if int(yr2) < 80 else f"19{yr2}"
    friendly = UID_PROGRAM_LABELS.get(code, code)
    return {
        "uid_prefix": f"{yr2}{code}",
        "uid_batch": full_year,
        "uid_prog_code": code,
        "uid_prog_label": f"{friendly} ({code})" if friendly != code else code,
    }


def _process_grid(
    rows: List[List[str]],
    filename: str,
    sheet_name: str,
) -> Optional[Dict[str, Any]]:
    """Turn a 2D list of strings into structured sheet data."""
    non_empty_rows = [r for r in rows if any(_clean_cell(c) != "" for c in r)]
    if len(non_empty_rows) < 2:
        return None

    best_idx = 0
    best_score = -999
    scan_limit = min(25, len(non_empty_rows) - 1)
    for idx in range(scan_limit):
        sc = _score_header_row(non_empty_rows[idx])
        if sc > best_score:
            best_score = sc
            best_idx = idx

    banner_rows = non_empty_rows[:best_idx]
    banner_meta = _extract_banner_meta(banner_rows)

    raw_headers = non_empty_rows[best_idx]
    max_cols = max(len(raw_headers), max((len(r) for r in non_empty_rows[best_idx + 1 :]), default=0))
    headers: List[str] = []
    seen_names: Dict[str, int] = {}
    for c_idx in range(max_cols):
        h = _clean_cell(raw_headers[c_idx]) if c_idx < len(raw_headers) else ""
        if not h:
            h = f"Column {c_idx + 1}"
        if h in seen_names:
            seen_names[h] += 1
            h = f"{h} ({seen_names[h]})"
        else:
            seen_names[h] = 1
        headers.append(h)

    col_map = _detect_column_mapping(headers)

    def get_col(padded: List[str], field: str, fallback: str = "") -> str:
        idx = col_map.get(field)
        if idx is not None and idx < len(padded):
            return padded[idx]
        return fallback

    records: List[Dict[str, Any]] = []
    for r_idx, raw_r in enumerate(non_empty_rows[best_idx + 1 :], start=1):
        padded = [_clean_cell(raw_r[i]) if i < len(raw_r) else "" for i in range(max_cols)]
        if not any(padded):
            continue

        uid_val = get_col(padded, "uid")
        if uid_val and _norm_header(uid_val) in ("uid", "roll no", "roll number", "enrollment no"):
            continue
        first_non_empty = next((c for c in padded if c), "")
        if first_non_empty.lower().startswith(("total", "certified that", "sign and name")):
            continue

        if col_map["uid"] is not None and not uid_val:
            if not get_col(padded, "name"):
                continue

        rec = {
            "row_index": r_idx,
            "cells": padded,
            "uid": uid_val.upper().replace(" ", "") if uid_val else "",
            "name": get_col(padded, "name"),
            "program": get_col(padded, "program"),
            "program_code": get_col(padded, "program_code"),
            "batch": get_col(padded, "batch"),
            "semester": get_col(padded, "semester"),
            "type": get_col(padded, "type"),
            "subject_code": get_col(padded, "subject_code", banner_meta.get("subject_code", "")),
            "subject_name": get_col(padded, "subject_name", banner_meta.get("subject_name", "")),
            "section": get_col(padded, "section"),
            "student_group": get_col(padded, "student_group"),
            "student_status": get_col(padded, "student_status"),
            "exam_status": get_col(padded, "exam_status"),
            "remarks": get_col(padded, "remarks"),
            "suspension_status": get_col(padded, "suspension_status"),
            "pkt_no": get_col(padded, "pkt_no"),
            "source_file": filename,
            "source_sheet": sheet_name,
        }
        hints = parse_uid_hints(rec["uid"])
        rec.update(hints)
        if not rec["batch"] and hints["uid_batch"]:
            rec["batch"] = hints["uid_batch"]
        records.append(rec)

    if not records:
        return None

    return {
        "file_name": filename,
        "sheet_name": sheet_name,
        "headers": headers,
        "column_map": col_map,
        "banner_meta": banner_meta,
        "row_count": len(records),
        "rows": records,
    }


def parse_uploaded_file(file_bytes: bytes, filename: str) -> List[Dict[str, Any]]:
    """
    Parse .xlsx, .xlsm, .csv, .tsv, or HTML-based .xls into normalized sheet payloads.
    """
    ext = os.path.splitext(filename.lower())[1]
    sheets: List[Dict[str, Any]] = []

    if ext in (".xlsx", ".xlsm"):
        wb = openpyxl.load_workbook(io.BytesIO(file_bytes), read_only=True, data_only=True)
        try:
            for sheet_name in wb.sheetnames:
                ws = wb[sheet_name]
                raw_rows: List[List[str]] = []
                for row in ws.iter_rows(values_only=True):
                    raw_rows.append([_clean_cell(c) for c in row])
                parsed = _process_grid(raw_rows, filename, sheet_name)
                if parsed:
                    sheets.append(parsed)
        finally:
            wb.close()
        return sheets

    if ext in (".csv", ".tsv"):
        text = None
        for enc in ("utf-8-sig", "utf-8", "latin-1"):
            try:
                text = file_bytes.decode(enc)
                break
            except UnicodeDecodeError:
                continue
        if text is None:
            text = file_bytes.decode("utf-8", errors="replace")

        delimiter = "\t" if ext == ".tsv" else ","
        try:
            sample = text[:4096]
            dialect = csv.Sniffer().sniff(sample, delimiters=",\t;|")
            delimiter = dialect.delimiter
        except csv.Error:
            pass

        reader = csv.reader(io.StringIO(text), delimiter=delimiter)
        raw_rows = [[_clean_cell(c) for c in row] for row in reader]
        parsed = _process_grid(raw_rows, filename, os.path.splitext(filename)[0])
        if parsed:
            sheets.append(parsed)
        return sheets

    if ext == ".xls":
        head = file_bytes[:512].lstrip().lower()
        if head.startswith(b"pk\x03\x04"):
            return parse_uploaded_file(file_bytes, filename + "x")
        if b"<html" in head or b"<table" in head or b"<?xml" in head:
            text = file_bytes.decode("utf-8", errors="replace")
            parser = _SimpleHTMLTableParser()
            parser.feed(text)
            for idx, tbl in enumerate(parser.tables, start=1):
                if len(tbl) >= 2:
                    parsed = _process_grid(tbl, filename, f"Table {idx}")
                    if parsed:
                        sheets.append(parsed)
            if sheets:
                return sheets
        raise ValueError(
            f"'{filename}' uses legacy binary .xls format. Please save/export it as .xlsx or .csv in Excel and upload again."
        )

    raise ValueError(f"Unsupported file type '{ext}'. Please upload .xlsx, .xlsm, .csv, or .tsv files.")
