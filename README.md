# Elective Attendance Memo Studio (Ex-3)

A lightweight local web application for generating and printing **A4 Ex-3 Attendance-cum-Secrecy Memos** for Open Elective and university examinations directly from Excel/CSV student lists.

## Features

- **Multi-File & Multi-Sheet Excel Upload**: Drag and drop one or more `.xlsx`, `.xlsm`, `.csv`, `.tsv`, or HTML-based `.xls` files. Automatically skips top banner rows and detects column headers.
- **Automatic CU ERP Field Extraction**: Automatically parses and populates:
  - `UID` and `Batch` (derived from `Batch` column or UID prefix, e.g. `23BPH10078` → `2023`)
  - `ProgramCode` + `ProgramName` (e.g. `BP201 — Bachelor of Pharmacy`)
  - `SubjectCode` and `SubjectName` per program/sheet
  - `StudentSection`, `StudentStatus` (`Active` / `Pending Dues`), `STATUS` (`Clear` / `Detained`), `Remarks`, and `suspensionstatus`
- **Program-Wise Selection & Filtering**:
  - Group students by **ProgramCode + ProgramName**, **Subject + Program**, **Program + Batch**, **Program + Sem + Batch**, **Section**, **UID Code**, **Subject**, or **Excel Sheet**.
  - Filter eligibility (`Only Clear — Exclude Detained / Suspended`, `All Students`, or `Only Active & Clear`).
  - Search programs, deduplicate UIDs, sort naturally by UID, and customize each program's `Course/Branch/Sem./Batch` header or student list before printing.
- **Print-Ready A4 Ex-3 Layout**:
  - Formatted for A4 portrait (`15` rows per sheet by default, with `20` and `25` row options).
  - Includes university header & logo (with custom logo upload support), copy distribution notes, 3-point instructions, exam metadata grid, signature columns, `(a)/(b)/(c)` summary lines, certification statement, and Invigilator / Centre Superintendent signatory blocks.

## Quick Start

### 1. Install Dependencies
```bash
pip install -r requirements.txt
```

### 2. Run the Application
```bash
python3 app.py
```
Or on macOS, double-click `start_attendance_app.command`.

Then open **http://127.0.0.1:5065** in your browser.

## Recommended Print Settings

In your browser's Print dialog (`Cmd+P` / `Ctrl+P`):
- **Paper Size**: `A4`
- **Margins**: `Default` or `Minimum`
- **Options**: Enable **Background graphics** and uncheck **Headers and footers**
