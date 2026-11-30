# Elective Attendance Memo Studio (Ex-3)

A cross-platform local web application (**Windows, macOS, and Linux**) for generating and printing **A4 Ex-3 Attendance-cum-Secrecy Memos** for Open Elective and university examinations directly from Excel/CSV student lists.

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

## Run on Any System (Windows / macOS / Linux)

**Prerequisite:** Python 3.8+ installed.

### One-Command Universal Run (Any OS)
```bash
git clone https://github.com/kuldeepe13820-cell/open-elcetive-.git
cd open-elcetive-
python run.py
```
*(Use `python3 run.py` on macOS/Linux if `python` is not mapped to Python 3.)*

`run.py` automatically creates a local `.venv` (if `Flask` / `openpyxl` are not already installed), installs `requirements.txt`, starts the local server, and opens **http://127.0.0.1:5065** in your browser.

### One-Click OS Launchers
- **Windows**: Double-click `start_windows.bat`
- **macOS**: Double-click `start_attendance_app.command`
- **Linux**: Run `./start_linux.sh`

### Manual Run (Optional)
```bash
pip install -r requirements.txt
python3 app.py
```
To start without auto-opening the browser: `python3 run.py --no-browser` (or set `PORT=8080` to use a custom port).

## Recommended Print Settings

In your browser's Print dialog (`Cmd+P` / `Ctrl+P`):
- **Paper Size**: `A4`
- **Margins**: `Default` or `Minimum`
- **Options**: Enable **Background graphics** and uncheck **Headers and footers**
