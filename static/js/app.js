(() => {
  "use strict";

  const DEFAULT_CU_LOGO_SVG = `
    <svg viewBox="0 0 180 112" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Chandigarh University Logo">
      <rect x="2" y="2" width="176" height="108" rx="4" fill="#ffffff" stroke="#111111" stroke-width="3"/>
      <rect x="8" y="8" width="164" height="44" fill="#111111"/>
      <text x="90" y="36" text-anchor="middle" font-family="Arial, Helvetica, sans-serif" font-weight="900" font-size="21" fill="#ffffff" letter-spacing="0.6">CHANDIGARH</text>
      <rect x="8" y="54" width="164" height="50" fill="#c8102e"/>
      <text x="90" y="81" text-anchor="middle" font-family="Arial, Helvetica, sans-serif" font-weight="900" font-size="21.5" fill="#ffffff" letter-spacing="0.8">UNIVERSITY</text>
      <text x="90" y="97" text-anchor="middle" font-family="Arial, Helvetica, sans-serif" font-weight="700" font-size="8.5" fill="#fde8e8" letter-spacing="0.7">DISCOVER . LEARN . EMPOWER</text>
    </svg>
  `;

  const state = {
    sheets: [],              // Parsed sheets from backend
    programs: [],            // Computed program groups
    selectedKeys: new Set(), // Selected program keys
    programOverrides: {},    // key -> { courseLabel, subjectCode, subjectName, customSubjectOverride, excludedIds: Set, rowEdits: {} }
    customLogoDataUrl: localStorage.getItem("ex3_custom_logo") || "",
    activeModalProgramKey: null,
  };

  const $ = (id) => document.getElementById(id);

  const els = {
    dropZone: $("dropZone"),
    fileInput: $("fileInput"),
    uploadStatus: $("uploadStatus"),
    fileList: $("fileList"),
    fileToolsRow: $("fileToolsRow"),
    btnLoadSample: $("btnLoadSample"),
    btnAddMore: $("btnAddMore"),
    btnMappingModal: $("btnMappingModal"),
    btnClearFiles: $("btnClearFiles"),
    btnEmptyUpload: $("btnEmptyUpload"),
    btnEmptySample: $("btnEmptySample"),

    groupByMode: $("groupByMode"),
    eligibilityFilter: $("eligibilityFilter"),
    eligibilitySummary: $("eligibilitySummary"),
    chkDedupe: $("chkDedupe"),
    chkSortUid: $("chkSortUid"),
    programSearch: $("programSearch"),
    btnSelectAllProg: $("btnSelectAllProg"),
    btnDeselectAllProg: $("btnDeselectAllProg"),
    programList: $("programList"),
    selectedBadge: $("selectedBadge"),

    inpFormCode: $("inpFormCode"),
    inpExamSession: $("inpExamSession"),
    inpMemoTitle: $("inpMemoTitle"),
    inpExamMonth: $("inpExamMonth"),
    inpExamYear: $("inpExamYear"),
    inpCentre: $("inpCentre"),
    inpDate: $("inpDate"),
    inpSubCode: $("inpSubCode"),
    inpSubName: $("inpSubName"),
    inpDefaultBatch: $("inpDefaultBatch"),
    inpDefaultSem: $("inpDefaultSem"),
    inpDefaultType: $("inpDefaultType"),
    selRowsPerPage: $("selRowsPerPage"),
    selSnoMode: $("selSnoMode"),
    inpBatchFormat: $("inpBatchFormat"),
    chkPadRows: $("chkPadRows"),
    chkIncludeName: $("chkIncludeName"),
    chkAutoCount: $("chkAutoCount"),
    chkPageLabel: $("chkPageLabel"),
    logoInput: $("logoInput"),
    btnResetLogo: $("btnResetLogo"),

    statPrograms: $("statPrograms"),
    statStudents: $("statStudents"),
    statPages: $("statPages"),
    zoomRange: $("zoomRange"),
    zoomVal: $("zoomVal"),
    btnPrintA4: $("btnPrintA4"),
    printCanvas: $("printCanvas"),

    programModal: $("programModal"),
    pmTitle: $("pmTitle"),
    pmSub: $("pmSub"),
    pmCourseLabel: $("pmCourseLabel"),
    pmSubjectCode: $("pmSubjectCode"),
    pmSubjectName: $("pmSubjectName"),
    pmCountInfo: $("pmCountInfo"),
    pmTableBody: $("pmTableBody"),
    pmSelectAll: $("pmSelectAll"),
    pmDeselectAll: $("pmDeselectAll"),
    pmClose: $("pmClose"),
    pmDone: $("pmDone"),

    mappingModal: $("mappingModal"),
    mappingModalBody: $("mappingModalBody"),
    mmClose: $("mmClose"),
    mmApply: $("mmApply"),
  };

  function esc(str) {
    return String(str ?? "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  function numberToWords(num) {
    const n = parseInt(num, 10);
    if (!Number.isFinite(n) || n < 0) return "";
    if (n === 0) return "Zero";
    const ones = ["", "One", "Two", "Three", "Four", "Five", "Six", "Seven", "Eight", "Nine",
      "Ten", "Eleven", "Twelve", "Thirteen", "Fourteen", "Fifteen", "Sixteen", "Seventeen", "Eighteen", "Nineteen"];
    const tens = ["", "", "Twenty", "Thirty", "Forty", "Fifty", "Sixty", "Seventy", "Eighty", "Ninety"];
    if (n < 20) return ones[n];
    if (n < 100) return tens[Math.floor(n / 10)] + (n % 10 ? " " + ones[n % 10] : "");
    if (n < 1000) {
      return ones[Math.floor(n / 100)] + " Hundred" + (n % 100 ? " " + numberToWords(n % 100) : "");
    }
    return String(n);
  }

  function showStatus(msg, type = "ok") {
    if (!msg) {
      els.uploadStatus.classList.add("hidden");
      els.uploadStatus.textContent = "";
      return;
    }
    els.uploadStatus.className = `status-banner ${type}`;
    els.uploadStatus.textContent = msg;
    els.uploadStatus.classList.remove("hidden");
  }

  function formatBatch(val) {
    const s = String(val || "").trim();
    if (!s) return "";
    if (els.inpBatchFormat.value === "two_digit") {
      const m = s.match(/^(?:20|19)?(\d{2})$/);
      if (m) return m[1];
    }
    return s;
  }

  function parseUidHintsJS(uid) {
    const u = String(uid || "").trim().toUpperCase().replace(/\s+/g, "");
    const m = u.match(/^(\d{2})([A-Z]{2,5})\d+/);
    if (!m) return { uid_batch: "", uid_prog_code: "", uid_prog_label: "" };
    const yr = parseInt(m[1], 10);
    const fullYr = yr < 80 ? `20${m[1]}` : `19${m[1]}`;
    const code = m[2];
    const map = {
      BCS: "B.E. CSE", BAI: "B.E. CSE (AI & ML)", BDS: "B.E. CSE (Data Science)",
      BCC: "B.E. CSE (Cloud Computing)", BIS: "B.E. CSE (Info. Security)",
      BCY: "B.E. CSE (Cyber Security)", BIO: "B.E. CSE (IoT)",
      BET: "B.E. ECE", BEE: "B.E. EE", BME: "B.E. Mechanical", BCE: "B.E. Civil",
      BBT: "B.E. Biotechnology", BPH: "Bachelor of Pharmacy",
      BCA: "BCA", MCA: "MCA", BBA: "BBA", MBA: "MBA", BCOM: "B.Com", MCOM: "M.Com",
    };
    const friendly = map[code] || code;
    return {
      uid_batch: fullYr,
      uid_prog_code: code,
      uid_prog_label: friendly !== code ? `${friendly} (${code})` : code,
    };
  }

  function isRowDetained(row) {
    const st = String(row.exam_status || "").trim().toLowerCase();
    return st.includes("detain") || st.includes("debar") || st.includes("ineligible");
  }

  function isRowSuspended(row) {
    const susp = String(row.suspension_status || "").trim().toLowerCase();
    if (!susp) return false;
    return !["ok", "clear", "active", "no", "none", "-", "na", "n/a"].includes(susp);
  }

  function isRowPendingDues(row) {
    const ss = String(row.student_status || "").trim().toLowerCase();
    return ss.includes("pending") || ss.includes("dues") || ss.includes("hold");
  }

  function passesEligibilityFilter(row) {
    const mode = els.eligibilityFilter.value;
    if (mode === "all") return true;
    if (isRowDetained(row) || isRowSuspended(row)) return false;
    if (mode === "active_clear" && isRowPendingDues(row)) return false;
    return true;
  }

  /* =========================================================
     UPLOAD & API CALLS
     ========================================================= */
  async function uploadFiles(fileListObj) {
    const files = Array.from(fileListObj || []);
    if (!files.length) return;

    const formData = new FormData();
    files.forEach((f) => formData.append("files", f));
    showStatus(`Reading ${files.length} file(s)...`, "ok");

    try {
      const resp = await fetch("/api/parse", { method: "POST", body: formData });
      const data = await resp.json();
      if (!resp.ok || !data.ok) {
        showStatus(data.error || "Failed to read Excel file(s).", "error");
        return;
      }
      ingestSheets(data.sheets, true);
      if (data.warnings && data.warnings.length) {
        showStatus(`Loaded ${data.sheets.length} sheet(s). Note: ${data.warnings.join(" | ")}`, "warn");
      } else {
        const totalRows = data.sheets.reduce((acc, s) => acc + s.rows.length, 0);
        showStatus(`Loaded ${data.sheets.length} sheet(s) (${totalRows} students).`, "ok");
      }
    } catch (err) {
      showStatus(`Upload failed: ${err.message}`, "error");
    }
  }

  async function loadSampleExcel() {
    showStatus("Loading sample CU Open Elective Excel...", "ok");
    try {
      const resp = await fetch("/api/sample");
      const data = await resp.json();
      if (!resp.ok || !data.ok) {
        showStatus("Could not load sample data.", "error");
        return;
      }
      state.sheets = [];
      state.selectedKeys.clear();
      state.programOverrides = {};
      els.inpSubCode.dataset.userEdited = "";
      els.inpSubName.dataset.userEdited = "";
      els.inpSubCode.value = "";
      els.inpSubName.value = "";
      ingestSheets(data.sheets, false);
      showStatus("Loaded sample Open Elective workbook (3 programs, 26 rows incl. 1 Detained).", "ok");
    } catch (err) {
      showStatus(`Error: ${err.message}`, "error");
    }
  }

  function ingestSheets(newSheets, append) {
    if (!append) {
      state.sheets = newSheets;
    } else {
      state.sheets = state.sheets.concat(newSheets);
    }

    state.sheets.forEach((sh, sIdx) => {
      sh._sheetId = `${sh.file_name}::${sh.sheet_name}::${sIdx}`;
      sh.rows.forEach((r, rIdx) => {
        r._id = `${sh._sheetId}::${rIdx}`;
      });
    });

    autoFillMetaFromSheets(state.sheets);

    rebuildPrograms(true);
    renderFileChips();
    renderProgramList();
    renderPreview();
  }

  function autoFillMetaFromSheets(sheets) {
    const subCodes = new Set();
    const subNames = new Set();
    let foundDate = "";
    let foundCentre = "";
    let foundSession = "";

    for (const sh of sheets) {
      const bm = sh.banner_meta || {};
      if (bm.subject_code) subCodes.add(bm.subject_code);
      if (bm.subject_name) subNames.add(bm.subject_name);
      if (!foundDate && bm.date) foundDate = bm.date;
      if (!foundCentre && bm.centre) foundCentre = bm.centre;
      if (!foundSession && bm.session) foundSession = bm.session;

      for (const r of sh.rows) {
        if (r.subject_code) subCodes.add(r.subject_code);
        if (r.subject_name) subNames.add(r.subject_name);
      }
    }

    if (els.inpSubCode.dataset.userEdited !== "true") {
      if (subCodes.size === 1) els.inpSubCode.value = Array.from(subCodes)[0];
      else if (subCodes.size > 1) els.inpSubCode.value = "";
    }
    if (els.inpSubName.dataset.userEdited !== "true") {
      if (subNames.size === 1) els.inpSubName.value = Array.from(subNames)[0];
      else if (subNames.size > 1) els.inpSubName.value = "";
    }
    if (!els.inpDate.value.trim() && foundDate) els.inpDate.value = foundDate;
    if (!els.inpCentre.value.trim() && foundCentre) els.inpCentre.value = foundCentre;
    if (!els.inpExamSession.value.trim() && foundSession) els.inpExamSession.value = foundSession;
  }

  /* =========================================================
     PROGRAM GROUPING & DEDUPLICATION
     ========================================================= */
  function formatProgramDisplay(row, sheet) {
    const prog = (row.program || "").trim();
    const progCode = (row.program_code || "").trim();
    if (prog && progCode) {
      if (prog.toLowerCase().includes(progCode.toLowerCase())) return prog;
      return `${progCode} — ${prog}`;
    }
    if (prog) return prog;
    if (progCode) return progCode;
    return row.uid_prog_label || sheet.sheet_name || "Unspecified Program";
  }

  function getGroupKeyAndTitle(row, sheet, mode) {
    const progDisplay = formatProgramDisplay(row, sheet);
    const uidLabel = row.uid_prog_label || row.uid_prog_code || progDisplay;
    const sem = (row.semester || "").trim();
    const batch = (row.batch || "").trim();
    const section = (row.section || "").trim();
    const subjCode = (row.subject_code || "").trim();
    const subjName = (row.subject_name || "").trim();
    const subj = subjCode && subjName ? `${subjCode} (${subjName})` : (subjName || subjCode);

    if (mode === "subject_program") {
      const label = subj ? `${subj} | ${progDisplay}` : progDisplay;
      return { key: `sp::${label.toLowerCase()}`, title: label };
    }
    if (mode === "program_batch") {
      const label = batch ? `${progDisplay} | Batch ${batch}` : progDisplay;
      return { key: `pb::${label.toLowerCase()}`, title: label };
    }
    if (mode === "program_sem_batch") {
      const parts = [progDisplay];
      if (sem) parts.push(`Sem ${sem}`);
      if (batch) parts.push(`Batch ${batch}`);
      const title = parts.join(" | ");
      return { key: `psb::${title.toLowerCase()}`, title };
    }
    if (mode === "section") {
      const label = section || progDisplay;
      return { key: `sec::${label.toLowerCase()}`, title: label };
    }
    if (mode === "uid_code") {
      return { key: `uidcode::${uidLabel.toLowerCase()}`, title: uidLabel };
    }
    if (mode === "subject") {
      const label = subj || `${sheet.file_name} — ${sheet.sheet_name}`;
      return { key: `subj::${label.toLowerCase()}`, title: label };
    }
    if (mode === "sheet") {
      const label = `${sheet.file_name} — ${sheet.sheet_name}`;
      return { key: `sheet::${sheet._sheetId}`, title: label };
    }

    // "auto": ProgramCode + ProgramName (fallback UID code -> sheet)
    return { key: `auto::${progDisplay.toLowerCase()}`, title: progDisplay };
  }

  function rebuildPrograms(isNewLoad = false) {
    const mode = els.groupByMode.value;
    const dedupe = els.chkDedupe.checked;
    const sortUid = els.chkSortUid.checked;

    const map = new Map();
    let totalRowsCount = 0;
    let detainedCount = 0;
    let suspendedCount = 0;
    let duesExcludedCount = 0;
    let filteredOutCount = 0;

    for (const sheet of state.sheets) {
      for (const row of sheet.rows) {
        totalRowsCount += 1;
        if (isRowDetained(row)) detainedCount += 1;
        if (isRowSuspended(row)) suspendedCount += 1;
        if (isRowPendingDues(row)) duesExcludedCount += 1;

        const eligible = passesEligibilityFilter(row);
        if (!eligible) filteredOutCount += 1;

        const { key, title } = getGroupKeyAndTitle(row, sheet, mode);
        if (!map.has(key)) {
          map.set(key, {
            key,
            title,
            rows: [],
            seenUids: new Set(),
            sems: new Set(),
            batches: new Set(),
            sections: new Set(),
            subCodes: new Set(),
            subNames: new Set(),
            detainedInGroup: 0,
            suspendedInGroup: 0,
          });
        }
        const grp = map.get(key);
        const uidNorm = (row.uid || "").trim().toUpperCase();
        if (dedupe && uidNorm) {
          if (grp.seenUids.has(uidNorm)) continue;
          grp.seenUids.add(uidNorm);
        }

        if (isRowDetained(row)) grp.detainedInGroup += 1;
        if (isRowSuspended(row)) grp.suspendedInGroup += 1;

        // Keep row in grp.rows (tagged with _autoExcluded) so modal can still inspect/override!
        grp.rows.push({
          ...row,
          _autoExcluded: !eligible,
        });

        if (eligible) {
          if (row.semester) grp.sems.add(row.semester);
          if (row.batch) grp.batches.add(row.batch);
          if (row.section) grp.sections.add(row.section);
          if (row.subject_code) grp.subCodes.add(row.subject_code);
          if (row.subject_name) grp.subNames.add(row.subject_name);
        }
      }
    }

    // Update Eligibility Summary banner
    if (totalRowsCount > 0 && (detainedCount > 0 || suspendedCount > 0 || filteredOutCount > 0)) {
      const notes = [];
      if (detainedCount > 0) notes.push(`${detainedCount} Detained`);
      if (suspendedCount > 0) notes.push(`${suspendedCount} Suspended`);
      if (els.eligibilityFilter.value === "active_clear" && duesExcludedCount > 0) {
        notes.push(`${duesExcludedCount} Pending Dues`);
      }
      if (filteredOutCount > 0) {
        els.eligibilitySummary.textContent = `Auto-excluded ${filteredOutCount} student(s) (${notes.join(", ")}). Change filter above or click "Students / Edit" to include.`;
        els.eligibilitySummary.className = "status-banner warn";
      } else {
        els.eligibilitySummary.textContent = `Including all ${totalRowsCount} students (${notes.join(", ")} shown).`;
        els.eligibilitySummary.className = "status-banner ok";
      }
      els.eligibilitySummary.classList.remove("hidden");
    } else {
      els.eligibilitySummary.classList.add("hidden");
    }

    const programs = Array.from(map.values());

    if (sortUid) {
      programs.forEach((p) => {
        p.rows.sort((a, b) => {
          const ua = a.uid || a.name || "";
          const ub = b.uid || b.name || "";
          return ua.localeCompare(ub, undefined, { numeric: true, sensitivity: "base" });
        });
      });
    }

    programs.sort((a, b) => a.title.localeCompare(b.title, undefined, { numeric: true }));

    programs.forEach((p) => {
      const semStr = Array.from(p.sems).join("/");
      const batchStr = Array.from(p.batches).join("/");
      const pieces = [p.title];
      if (semStr && !p.title.toLowerCase().includes("sem")) pieces.push(`Sem ${semStr}`);
      if (batchStr && !p.title.includes(batchStr)) pieces.push(batchStr);

      const detectedSubCode = p.subCodes.size === 1 ? Array.from(p.subCodes)[0] : "";
      const detectedSubName = p.subNames.size === 1 ? Array.from(p.subNames)[0] : "";

      if (!state.programOverrides[p.key]) {
        state.programOverrides[p.key] = {
          courseLabel: pieces.join(" / "),
          subjectCode: detectedSubCode,
          subjectName: detectedSubName,
          customCourseEdited: false,
          customSubEdited: false,
          excludedIds: new Set(),
          manualIncludeIds: new Set(),
          rowEdits: {},
        };
      } else {
        const ov = state.programOverrides[p.key];
        if (!ov.customCourseEdited) ov.courseLabel = pieces.join(" / ");
        if (!ov.customSubEdited) {
          ov.subjectCode = detectedSubCode;
          ov.subjectName = detectedSubName;
        }
      }
    });

    state.programs = programs;

    const validKeys = new Set(programs.map((p) => p.key));
    state.selectedKeys.forEach((k) => {
      if (!validKeys.has(k)) state.selectedKeys.delete(k);
    });
    if (isNewLoad && programs.length === 1) {
      state.selectedKeys.add(programs[0].key);
    }
  }

  function isRowIncluded(row, ov) {
    if (!ov) return !row._autoExcluded;
    if (ov.excludedIds.has(row._id)) return false;
    if (row._autoExcluded && !ov.manualIncludeIds.has(row._id)) return false;
    return true;
  }

  function getActiveStudents(program) {
    const ov = state.programOverrides[program.key];
    return program.rows
      .filter((r) => isRowIncluded(r, ov))
      .map((r) => {
        const edit = ov && ov.rowEdits[r._id] ? ov.rowEdits[r._id] : {};
        return {
          ...r,
          batch: edit.batch !== undefined ? edit.batch : r.batch,
          semester: edit.semester !== undefined ? edit.semester : r.semester,
          type: edit.type !== undefined ? edit.type : r.type,
          pkt_no: edit.pkt_no !== undefined ? edit.pkt_no : r.pkt_no,
        };
      });
  }

  /* =========================================================
     RENDER SIDEBAR CHIPS & PROGRAM LIST
     ========================================================= */
  function renderFileChips() {
    els.fileList.innerHTML = "";
    if (!state.sheets.length) {
      els.fileToolsRow.classList.add("hidden");
      return;
    }
    els.fileToolsRow.classList.remove("hidden");

    const byFile = new Map();
    state.sheets.forEach((sh, idx) => {
      if (!byFile.has(sh.file_name)) byFile.set(sh.file_name, []);
      byFile.get(sh.file_name).push({ sh, idx });
    });

    byFile.forEach((entries, fileName) => {
      const totalRows = entries.reduce((acc, e) => acc + e.sh.rows.length, 0);
      const chip = document.createElement("div");
      chip.className = "file-chip";
      chip.innerHTML = `
        <div class="file-chip-info">
          <div class="file-chip-name" title="${esc(fileName)}">${esc(fileName)}</div>
          <div class="file-chip-meta">${entries.length} sheet(s) &bull; ${totalRows} rows</div>
        </div>
        <button type="button" class="chip-remove" title="Remove file">&times;</button>
      `;
      chip.querySelector(".chip-remove").addEventListener("click", () => {
        state.sheets = state.sheets.filter((s) => s.file_name !== fileName);
        rebuildPrograms(false);
        renderFileChips();
        renderProgramList();
        renderPreview();
      });
      els.fileList.appendChild(chip);
    });
  }

  function renderProgramList() {
    els.programList.innerHTML = "";
    els.selectedBadge.textContent = `${state.selectedKeys.size} selected`;

    if (!state.programs.length) {
      els.programList.innerHTML = `<div class="empty-hint">Upload Excel file(s) above or click <strong>Load Sample</strong> to see programs here.</div>`;
      return;
    }

    const q = els.programSearch.value.trim().toLowerCase();
    const rowsPerPage = parseInt(els.selRowsPerPage.value, 10) || 15;

    const filtered = state.programs.filter((p) => {
      if (!q) return true;
      const ov = state.programOverrides[p.key];
      const hay = `${p.title} ${ov ? ov.courseLabel : ""} ${Array.from(p.subCodes).join(" ")} ${Array.from(p.subNames).join(" ")}`.toLowerCase();
      return hay.includes(q);
    });

    if (!filtered.length) {
      els.programList.innerHTML = `<div class="empty-hint">No programs match "${esc(q)}".</div>`;
      return;
    }

    filtered.forEach((prog) => {
      const activeStudents = getActiveStudents(prog);
      const sheetsNeeded = Math.max(1, Math.ceil(activeStudents.length / rowsPerPage));
      const isSelected = state.selectedKeys.has(prog.key);
      const semText = Array.from(prog.sems).join(", ");
      const batchText = Array.from(prog.batches).join(", ");
      const subText = Array.from(prog.subCodes).join(", ");
      const metaBits = [
        `${activeStudents.length} eligible`,
        `${sheetsNeeded} A4 sheet${sheetsNeeded === 1 ? "" : "s"}`,
      ];
      if (prog.detainedInGroup > 0) metaBits.push(`${prog.detainedInGroup} detained`);
      if (subText) metaBits.push(subText);
      if (semText) metaBits.push(`Sem ${semText}`);
      if (batchText) metaBits.push(`Batch ${batchText}`);

      const card = document.createElement("div");
      card.className = `prog-card${isSelected ? " selected" : ""}`;
      card.innerHTML = `
        <input type="checkbox" ${isSelected ? "checked" : ""} aria-label="Select ${esc(prog.title)}" />
        <div class="prog-card-body">
          <div class="prog-card-title">${esc(prog.title)}</div>
          <div class="prog-card-meta">${esc(metaBits.join(" • "))}</div>
        </div>
        <div class="prog-card-actions">
          <button type="button" class="prog-edit-btn">Students / Edit</button>
        </div>
      `;

      const cb = card.querySelector('input[type="checkbox"]');
      const editBtn = card.querySelector(".prog-edit-btn");

      card.addEventListener("click", (e) => {
        if (e.target === editBtn) return;
        if (e.target !== cb) cb.checked = !cb.checked;
        if (cb.checked) state.selectedKeys.add(prog.key);
        else state.selectedKeys.delete(prog.key);
        card.classList.toggle("selected", cb.checked);
        els.selectedBadge.textContent = `${state.selectedKeys.size} selected`;
        renderPreview();
      });

      editBtn.addEventListener("click", (e) => {
        e.stopPropagation();
        openProgramModal(prog.key);
      });

      els.programList.appendChild(card);
    });
  }

  /* =========================================================
     A4 EX-3 SHEET BUILDER
     ========================================================= */
  function renderLogoHtml() {
    if (state.customLogoDataUrl) {
      return `<img src="${esc(state.customLogoDataUrl)}" alt="University Logo" />`;
    }
    return DEFAULT_CU_LOGO_SVG;
  }

  function buildEx3SheetHtml(options) {
    const {
      program,
      studentsSlice,
      startSerial,
      sheetIndex,
      totalProgramSheets,
      rowsPerPage,
    } = options;

    const ov = state.programOverrides[program.key] || {};
    const formCode = els.inpFormCode.value.trim() || "Ex-3";
    const memoTitle = els.inpMemoTitle.value.trim() || "Attendance-cum-Secrecy Memo (Open Elective) for Forwarding of Answer-Books";
    const examMonth = els.inpExamMonth.value.trim();
    let examYear = els.inpExamYear.value.trim();
    if (/^20\d{2}$/.test(examYear)) {
      examYear = examYear.slice(2);
    }
    const centre = els.inpCentre.value.trim();
    const examDate = els.inpDate.value.trim();
    const examSession = els.inpExamSession.value.trim();

    // Auto-fetched Subject Code & Subject Name per program unless user explicitly overrides globally or in modal
    const globalSubCode = els.inpSubCode.value.trim();
    const globalSubName = els.inpSubName.value.trim();
    const subCode = ov.customSubEdited
      ? (ov.subjectCode || globalSubCode)
      : (els.inpSubCode.dataset.userEdited === "true" && globalSubCode ? globalSubCode : (ov.subjectCode || globalSubCode));
    const subName = ov.customSubEdited
      ? (ov.subjectName || globalSubName)
      : (els.inpSubName.dataset.userEdited === "true" && globalSubName ? globalSubName : (ov.subjectName || globalSubName));

    const courseLabel = (ov.courseLabel || program.title || "").trim();

    const fallbackBatch = els.inpDefaultBatch.value.trim();
    const fallbackSem = els.inpDefaultSem.value.trim();
    const defaultType = els.inpDefaultType.value.trim();
    const padRows = els.chkPadRows.checked;
    const includeName = els.chkIncludeName.checked;
    const autoCount = els.chkAutoCount.checked;
    const showPageLabel = els.chkPageLabel.checked;
    const snoMode = els.selSnoMode.value;

    const rowCountToRender = padRows ? rowsPerPage : studentsSlice.length;
    const tableClass = rowsPerPage >= 25 ? "memo-table rows-25" : rowsPerPage >= 20 ? "memo-table rows-20" : "memo-table";

    const colGroupHtml = includeName
      ? `
        <colgroup>
          <col style="width: 5.5%;" />
          <col style="width: 7%;" />
          <col style="width: 6%;" />
          <col style="width: 6%;" />
          <col style="width: 14%;" />
          <col style="width: 17.5%;" />
          <col style="width: 11.5%;" />
          <col style="width: 11%;" />
          <col style="width: 14.5%;" />
          <col style="width: 7%;" />
        </colgroup>`
      : `
        <colgroup>
          <col style="width: 6%;" />
          <col style="width: 8%;" />
          <col style="width: 6.5%;" />
          <col style="width: 6.5%;" />
          <col style="width: 19%;" />
          <col style="width: 14.5%;" />
          <col style="width: 13.5%;" />
          <col style="width: 18%;" />
          <col style="width: 8%;" />
        </colgroup>`;

    let rowsHtml = "";
    for (let i = 0; i < rowCountToRender; i++) {
      const st = studentsSlice[i];
      const sno = snoMode === "per_page" ? i + 1 : startSerial + i;
      if (st) {
        const batchVal = formatBatch(st.batch || fallbackBatch);
        const semVal = st.semester || fallbackSem;
        const typeVal = st.type || defaultType;
        const pktVal = st.pkt_no || "";
        rowsHtml += `
          <tr>
            <td>${sno}</td>
            <td>${esc(batchVal)}</td>
            <td>${esc(semVal)}</td>
            <td>${esc(typeVal)}</td>
            <td class="col-uid">${esc(st.uid)}</td>
            ${includeName ? `<td class="col-name">${esc(st.name)}</td>` : ""}
            <td></td>
            <td></td>
            <td></td>
            <td>${esc(pktVal)}</td>
          </tr>`;
      } else {
        rowsHtml += `
          <tr>
            <td>${sno}</td>
            <td></td>
            <td></td>
            <td></td>
            <td></td>
            ${includeName ? `<td></td>` : ""}
            <td></td>
            <td></td>
            <td></td>
            <td></td>
          </tr>`;
      }
    }

    const countVal = autoCount ? String(studentsSlice.length) : "";
    const countWords = autoCount ? numberToWords(studentsSlice.length) : "";

    return `
      <div class="sheet-scale-wrap">
        <article class="a4-sheet">
          <div class="memo-top">
            <div class="memo-header-row">
              <div class="memo-logo-box">${renderLogoHtml()}</div>
              <div class="memo-univ-title">CHANDIGARH UNIVERSITY, GHARUAN &ndash; MOHALI</div>
              <div class="memo-form-code">${esc(formCode)}</div>
            </div>

            <div class="memo-subtitle">${esc(memoTitle)}</div>
            <div class="memo-exam-line">
              Examination <span class="underline-fill">${esc(examMonth)}</span> 20<span class="underline-fill short">${esc(examYear)}</span>
            </div>

            <div class="memo-copies">
              <div>1st Copy for Controller of Examinations : To be sent in the last packet after termination of Examinations</div>
              <div>2nd Copy for Secrecy: Along with the packets of Answer-Books</div>
              <div>3rd Copy for Centre Superintendent's record</div>
            </div>

            <div class="memo-note">
              <div class="memo-note-label">Note</div>
              <div class="memo-note-items">
                <div>1. UID Nos. (a) to (c) should tally with the Answer-Books / Attendance Chart.</div>
                <div>2. There should be no over-writing. All cuttings to be initialed by the Centre Superintendent.</div>
                <div>3. Separate Memo is to be prepared for each subject, if subject is common then Separate Memo may be prepared for each course/branch.</div>
              </div>
            </div>

            <div class="memo-meta-grid">
              <div class="meta-field">
                <span class="meta-label">Centre/Block No.</span>
                <span class="meta-value">${esc(centre)}</span>
              </div>
              <div class="meta-field">
                <span class="meta-label">Date of Exam</span>
                <span class="meta-value">${esc(examDate)}</span>
              </div>
              <div class="meta-field">
                <span class="meta-label">Exam Session (M/E)</span>
                <span class="meta-value">${esc(examSession)}</span>
              </div>
              <div class="meta-field">
                <span class="meta-label">Course/Branch/Sem./Batch :</span>
                <span class="meta-value">${esc(courseLabel)}</span>
              </div>
              <div class="meta-field">
                <span class="meta-label">Subject Code:</span>
                <span class="meta-value">${esc(subCode)}</span>
              </div>
              <div class="meta-field">
                <span class="meta-label">Subject Name:</span>
                <span class="meta-value">${esc(subName)}</span>
              </div>
            </div>

            <table class="${tableClass}">
              ${colGroupHtml}
              <thead>
                <tr>
                  <th>S.<br/>No</th>
                  <th>Batch</th>
                  <th>Sem.</th>
                  <th>Type</th>
                  <th>UID</th>
                  ${includeName ? `<th>Student Name</th>` : ""}
                  <th>Answer<br/>Sheet No.</th>
                  <th>OMR No.</th>
                  <th>Signature</th>
                  <th>Pkt.<br/>No.</th>
                </tr>
              </thead>
              <tbody>
                ${rowsHtml}
              </tbody>
            </table>
          </div>

          <div class="memo-footer">
            <div class="footer-abc">
              <div class="abc-row">
                <span>(a) Total No. of Answer-Books Dispatched (in Figures):</span>
                <span class="abc-line fixed-sm">${esc(countVal)}</span>
                <span>(in words):</span>
                <span class="abc-line">${esc(countWords)}</span>
              </div>
              <div class="abc-row">
                <span>(b) Total No. of Absentees:</span>
                <span class="abc-line fixed-md"></span>
              </div>
              <div class="abc-row">
                <span>(c) Unfair Means Case(s) UID No. (if any : to be sent to Conduct &amp; Exam. Branch ):</span>
                <span class="abc-line"></span>
              </div>
            </div>

            <div class="memo-cert">
              Certified that the UID Nos. (in figure and words) on the answer books have been found correct according to the list of candidates received from the Controller of Examinations and that neither there is any mistake, nor any answer-book is missing.
            </div>

            <div class="memo-signatories">
              <div class="sig-row">
                <div class="sig-cell">Sign and Name of Invigilator(s)</div>
                <div class="sig-cell">Mob. No.</div>
                <div class="sig-cell">Emp ID.</div>
                <div class="sig-cell">Date</div>
              </div>
              <div class="sig-row">
                <div class="sig-cell">Sign and Name of Centre Supdt.</div>
                <div class="sig-cell">Mob. No.</div>
                <div class="sig-cell">Emp ID.</div>
                <div class="sig-cell">Date</div>
              </div>
            </div>

            ${showPageLabel ? `
              <div class="memo-page-tag">
                <span>${esc(program.title)}</span>
                <span>Sheet ${sheetIndex} of ${totalProgramSheets}</span>
              </div>` : ""}
          </div>
        </article>
      </div>
    `;
  }

  function renderPreview() {
    const selectedPrograms = state.programs.filter((p) => state.selectedKeys.has(p.key));
    const rowsPerPage = parseInt(els.selRowsPerPage.value, 10) || 15;

    if (!state.programs.length) {
      els.statPrograms.textContent = "0";
      els.statStudents.textContent = "0";
      els.statPages.textContent = "0";
      els.btnPrintA4.disabled = true;
      els.printCanvas.innerHTML = `
        <div class="empty-preview no-print">
          <div class="empty-card">
            <div class="empty-icon">📄</div>
            <h3>Ready to Generate A4 Attendance Sheets</h3>
            <p>Upload one or more Excel / CSV files on the left, pick the program(s) you want to print, and click <strong>Print A4 Sheets</strong>.</p>
            <div class="empty-cta">
              <button type="button" id="dynUploadBtn" class="btn-primary">Choose Excel Files</button>
              <button type="button" id="dynSampleBtn" class="btn-secondary">Try with Sample Excel</button>
            </div>
          </div>
        </div>
      `;
      $("dynUploadBtn").addEventListener("click", () => els.fileInput.click());
      $("dynSampleBtn").addEventListener("click", loadSampleExcel);
      return;
    }

    if (!selectedPrograms.length) {
      els.statPrograms.textContent = "0";
      els.statStudents.textContent = "0";
      els.statPages.textContent = "0";
      els.btnPrintA4.disabled = true;
      els.printCanvas.innerHTML = `
        <div class="empty-preview no-print">
          <div class="empty-card">
            <div class="empty-icon">✅</div>
            <h3>${state.programs.length} Programs Ready</h3>
            <p>Select any program (or multiple programs) from the left panel under <strong>Step 2: Select Program(s)</strong> to preview and print in A4.</p>
            <div class="empty-cta">
              <button type="button" id="dynSelectAllBtn" class="btn-primary">Select All ${state.programs.length} Programs</button>
            </div>
          </div>
        </div>
      `;
      $("dynSelectAllBtn").addEventListener("click", () => {
        state.programs.forEach((p) => state.selectedKeys.add(p.key));
        renderProgramList();
        renderPreview();
      });
      return;
    }

    let totalStudents = 0;
    let totalPages = 0;
    const chunksHtml = [];

    for (const prog of selectedPrograms) {
      const students = getActiveStudents(prog);
      totalStudents += students.length;
      const sheetCount = Math.max(1, Math.ceil(students.length / rowsPerPage));
      for (let s = 0; s < sheetCount; s++) {
        const startIdx = s * rowsPerPage;
        const slice = students.slice(startIdx, startIdx + rowsPerPage);
        totalPages += 1;
        chunksHtml.push(
          buildEx3SheetHtml({
            program: prog,
            studentsSlice: slice,
            startSerial: startIdx + 1,
            sheetIndex: s + 1,
            totalProgramSheets: sheetCount,
            rowsPerPage,
          })
        );
      }
    }

    els.statPrograms.textContent = String(selectedPrograms.length);
    els.statStudents.textContent = String(totalStudents);
    els.statPages.textContent = String(totalPages);
    els.btnPrintA4.disabled = false;
    els.printCanvas.innerHTML = chunksHtml.join("");
  }

  /* =========================================================
     PROGRAM EDIT / STUDENT FILTER MODAL
     ========================================================= */
  function openProgramModal(progKey) {
    const prog = state.programs.find((p) => p.key === progKey);
    if (!prog) return;
    state.activeModalProgramKey = progKey;
    const ov = state.programOverrides[progKey];

    els.pmTitle.textContent = prog.title;
    els.pmSub.textContent = `${prog.rows.length} student rows found (${prog.detainedInGroup} detained)`;
    els.pmCourseLabel.value = ov.courseLabel || "";
    els.pmSubjectCode.value = ov.subjectCode || "";
    els.pmSubjectName.value = ov.subjectName || "";

    renderProgramModalRows(prog, ov);
    els.programModal.classList.remove("hidden");
  }

  function renderProgramModalRows(prog, ov) {
    const activeCount = prog.rows.filter((r) => isRowIncluded(r, ov)).length;
    els.pmCountInfo.textContent = `${activeCount} of ${prog.rows.length} students included`;

    els.pmTableBody.innerHTML = "";
    prog.rows.forEach((r, idx) => {
      const isIncluded = isRowIncluded(r, ov);
      const edit = ov.rowEdits[r._id] || {};
      const statusText = r.exam_status || "Clear";
      const statusBadgeClass = isRowDetained(r) ? "badge-status badge-detained" : "badge-status badge-clear";
      const duesInfo = [r.student_status, isRowSuspended(r) ? `Susp: ${r.suspension_status}` : ""].filter(Boolean).join(" / ");
      const duesBadge = isRowPendingDues(r) || isRowSuspended(r)
        ? `<span class="badge-status badge-dues" title="${esc(r.remarks || "")}">${esc(duesInfo)}</span>`
        : esc(duesInfo || "—");

      const tr = document.createElement("tr");
      tr.innerHTML = `
        <td><input type="checkbox" class="pm-chk" ${isIncluded ? "checked" : ""} /></td>
        <td>${idx + 1}</td>
        <td><strong>${esc(r.uid)}</strong></td>
        <td>${esc(r.name || "—")}</td>
        <td><span class="${statusBadgeClass}">${esc(statusText)}</span></td>
        <td>${duesBadge}</td>
        <td><input type="text" class="pm-edit" data-field="batch" value="${esc(edit.batch !== undefined ? edit.batch : r.batch)}" /></td>
        <td><input type="text" class="pm-edit" data-field="semester" value="${esc(edit.semester !== undefined ? edit.semester : r.semester)}" /></td>
        <td><input type="text" class="pm-edit" data-field="type" value="${esc(edit.type !== undefined ? edit.type : r.type)}" /></td>
        <td><input type="text" class="pm-edit" data-field="pkt_no" value="${esc(edit.pkt_no !== undefined ? edit.pkt_no : r.pkt_no)}" /></td>
      `;

      const chk = tr.querySelector(".pm-chk");
      chk.addEventListener("change", () => {
        if (chk.checked) {
          ov.excludedIds.delete(r._id);
          if (r._autoExcluded) ov.manualIncludeIds.add(r._id);
        } else {
          ov.excludedIds.add(r._id);
          ov.manualIncludeIds.delete(r._id);
        }
        const nowActive = prog.rows.filter((x) => isRowIncluded(x, ov)).length;
        els.pmCountInfo.textContent = `${nowActive} of ${prog.rows.length} students included`;
      });

      tr.querySelectorAll(".pm-edit").forEach((inp) => {
        inp.addEventListener("input", () => {
          if (!ov.rowEdits[r._id]) ov.rowEdits[r._id] = {};
          ov.rowEdits[r._id][inp.dataset.field] = inp.value;
        });
      });

      els.pmTableBody.appendChild(tr);
    });
  }

  function closeProgramModal() {
    if (state.activeModalProgramKey) {
      const ov = state.programOverrides[state.activeModalProgramKey];
      if (ov) {
        const newCourse = els.pmCourseLabel.value.trim();
        if (newCourse !== ov.courseLabel) ov.customCourseEdited = true;
        ov.courseLabel = newCourse;

        const newSubCode = els.pmSubjectCode.value.trim();
        const newSubName = els.pmSubjectName.value.trim();
        if (newSubCode !== ov.subjectCode || newSubName !== ov.subjectName) {
          ov.customSubEdited = true;
        }
        ov.subjectCode = newSubCode;
        ov.subjectName = newSubName;
      }
    }
    state.activeModalProgramKey = null;
    els.programModal.classList.add("hidden");
    renderProgramList();
    renderPreview();
  }

  /* =========================================================
     COLUMN MAPPING MODAL
     ========================================================= */
  const MAPPING_FIELDS = [
    { key: "uid", label: "UID / Roll No." },
    { key: "program", label: "Program Name" },
    { key: "program_code", label: "Program Code" },
    { key: "subject_code", label: "Subject Code" },
    { key: "subject_name", label: "Subject Name" },
    { key: "batch", label: "Batch" },
    { key: "semester", label: "Semester" },
    { key: "type", label: "Type (Reg / Re)" },
    { key: "name", label: "Student Name" },
    { key: "section", label: "Student Section" },
    { key: "student_status", label: "Student Status (Active / Pending Dues)" },
    { key: "exam_status", label: "Exam STATUS (Clear / Detained)" },
    { key: "suspension_status", label: "Suspension Status" },
    { key: "pkt_no", label: "Pkt. No." },
  ];

  function openMappingModal() {
    if (!state.sheets.length) return;
    els.mappingModalBody.innerHTML = "";

    state.sheets.forEach((sh, sIdx) => {
      const block = document.createElement("div");
      block.style.marginBottom = "18px";
      block.style.paddingBottom = "12px";
      block.style.borderBottom = "1px solid #334155";

      const title = document.createElement("div");
      title.style.fontWeight = "700";
      title.style.fontSize = "13px";
      title.style.marginBottom = "8px";
      title.textContent = `${sh.file_name} — ${sh.sheet_name} (${sh.rows.length} rows)`;
      block.appendChild(title);

      const grid = document.createElement("div");
      grid.className = "grid-2";

      MAPPING_FIELDS.forEach((f) => {
        const row = document.createElement("div");
        row.className = "field-row";
        const currIdx = sh.column_map[f.key];
        const optionsHtml = [
          `<option value="">(Not mapped)</option>`,
          ...sh.headers.map(
            (h, idx) => `<option value="${idx}" ${currIdx === idx ? "selected" : ""}>${esc(h)}</option>`
          ),
        ].join("");

        row.innerHTML = `
          <label>${esc(f.label)}</label>
          <select data-sheet-idx="${sIdx}" data-field="${f.key}">${optionsHtml}</select>
        `;
        grid.appendChild(row);
      });

      block.appendChild(grid);
      els.mappingModalBody.appendChild(block);
    });

    els.mappingModal.classList.remove("hidden");
  }

  function applyColumnMappings() {
    const selects = els.mappingModalBody.querySelectorAll("select[data-sheet-idx]");
    selects.forEach((sel) => {
      const sIdx = parseInt(sel.dataset.sheetIdx, 10);
      const field = sel.dataset.field;
      const colIdx = sel.value === "" ? null : parseInt(sel.value, 10);
      const sh = state.sheets[sIdx];
      if (!sh) return;
      sh.column_map[field] = colIdx;
    });

    state.sheets.forEach((sh) => {
      const cm = sh.column_map;
      sh.rows.forEach((r) => {
        const getVal = (k) => (cm[k] !== null && cm[k] !== undefined ? (r.cells[cm[k]] || "") : "");
        r.uid = getVal("uid").toUpperCase().replace(/\s+/g, "");
        r.program = getVal("program");
        r.program_code = getVal("program_code");
        r.batch = getVal("batch");
        r.semester = getVal("semester");
        r.type = getVal("type");
        r.name = getVal("name");
        r.section = getVal("section");
        r.student_status = getVal("student_status");
        r.exam_status = getVal("exam_status");
        r.suspension_status = getVal("suspension_status");
        if (cm.subject_code !== null && cm.subject_code !== undefined) r.subject_code = getVal("subject_code");
        if (cm.subject_name !== null && cm.subject_name !== undefined) r.subject_name = getVal("subject_name");
        r.pkt_no = getVal("pkt_no");

        const hints = parseUidHintsJS(r.uid);
        r.uid_batch = hints.uid_batch;
        r.uid_prog_code = hints.uid_prog_code;
        r.uid_prog_label = hints.uid_prog_label;
        if (!r.batch && hints.uid_batch) r.batch = hints.uid_batch;
      });
    });

    state.programOverrides = {};
    rebuildPrograms(false);
    renderProgramList();
    renderPreview();
    els.mappingModal.classList.add("hidden");
  }

  /* =========================================================
     EVENT WIRING
     ========================================================= */
  function initEvents() {
    els.dropZone.addEventListener("click", () => els.fileInput.click());
    els.dropZone.addEventListener("keydown", (e) => {
      if (e.key === "Enter" || e.key === " ") {
        e.preventDefault();
        els.fileInput.click();
      }
    });
    els.dropZone.addEventListener("dragover", (e) => {
      e.preventDefault();
      els.dropZone.classList.add("drag-over");
    });
    els.dropZone.addEventListener("dragleave", () => els.dropZone.classList.remove("drag-over"));
    els.dropZone.addEventListener("drop", (e) => {
      e.preventDefault();
      els.dropZone.classList.remove("drag-over");
      if (e.dataTransfer && e.dataTransfer.files) {
        uploadFiles(e.dataTransfer.files);
      }
    });

    els.fileInput.addEventListener("change", () => {
      if (els.fileInput.files && els.fileInput.files.length) {
        uploadFiles(els.fileInput.files);
        els.fileInput.value = "";
      }
    });

    els.btnAddMore.addEventListener("click", () => els.fileInput.click());
    els.btnEmptyUpload.addEventListener("click", () => els.fileInput.click());
    els.btnLoadSample.addEventListener("click", loadSampleExcel);
    els.btnEmptySample.addEventListener("click", loadSampleExcel);

    els.btnClearFiles.addEventListener("click", () => {
      state.sheets = [];
      state.programs = [];
      state.selectedKeys.clear();
      state.programOverrides = {};
      els.inpSubCode.dataset.userEdited = "";
      els.inpSubName.dataset.userEdited = "";
      els.inpSubCode.value = "";
      els.inpSubName.value = "";
      els.eligibilitySummary.classList.add("hidden");
      showStatus("");
      renderFileChips();
      renderProgramList();
      renderPreview();
    });

    els.groupByMode.addEventListener("change", () => {
      state.programOverrides = {};
      state.selectedKeys.clear();
      rebuildPrograms(true);
      renderProgramList();
      renderPreview();
    });

    els.eligibilityFilter.addEventListener("change", () => {
      rebuildPrograms(false);
      renderProgramList();
      renderPreview();
    });

    [els.chkDedupe, els.chkSortUid].forEach((el) => {
      el.addEventListener("change", () => {
        rebuildPrograms(false);
        renderProgramList();
        renderPreview();
      });
    });

    els.programSearch.addEventListener("input", renderProgramList);

    els.btnSelectAllProg.addEventListener("click", () => {
      const q = els.programSearch.value.trim().toLowerCase();
      state.programs.forEach((p) => {
        if (!q || p.title.toLowerCase().includes(q)) {
          state.selectedKeys.add(p.key);
        }
      });
      renderProgramList();
      renderPreview();
    });

    els.btnDeselectAllProg.addEventListener("click", () => {
      state.selectedKeys.clear();
      renderProgramList();
      renderPreview();
    });

    els.inpSubCode.addEventListener("input", () => {
      els.inpSubCode.dataset.userEdited = els.inpSubCode.value.trim() ? "true" : "";
      renderPreview();
    });
    els.inpSubName.addEventListener("input", () => {
      els.inpSubName.dataset.userEdited = els.inpSubName.value.trim() ? "true" : "";
      renderPreview();
    });

    const liveInputs = [
      els.inpFormCode,
      els.inpExamSession,
      els.inpMemoTitle,
      els.inpExamMonth,
      els.inpExamYear,
      els.inpCentre,
      els.inpDate,
      els.inpDefaultBatch,
      els.inpDefaultSem,
      els.inpDefaultType,
    ];
    liveInputs.forEach((inp) => inp.addEventListener("input", renderPreview));

    [
      els.selRowsPerPage,
      els.selSnoMode,
      els.inpBatchFormat,
      els.chkPadRows,
      els.chkIncludeName,
      els.chkAutoCount,
      els.chkPageLabel,
    ].forEach((el) => {
      el.addEventListener("change", () => {
        renderProgramList();
        renderPreview();
      });
    });

    els.zoomRange.addEventListener("input", () => {
      const pct = parseInt(els.zoomRange.value, 10) || 82;
      document.documentElement.style.setProperty("--preview-zoom", (pct / 100).toFixed(2));
      els.zoomVal.textContent = `${pct}%`;
    });

    els.btnPrintA4.addEventListener("click", () => {
      window.print();
    });

    if (state.customLogoDataUrl) {
      els.btnResetLogo.classList.remove("hidden");
    }
    els.logoInput.addEventListener("change", () => {
      const file = els.logoInput.files && els.logoInput.files[0];
      if (!file) return;
      const reader = new FileReader();
      reader.onload = () => {
        state.customLogoDataUrl = String(reader.result || "");
        try {
          localStorage.setItem("ex3_custom_logo", state.customLogoDataUrl);
        } catch (_) {}
        els.btnResetLogo.classList.remove("hidden");
        renderPreview();
      };
      reader.readAsDataURL(file);
    });
    els.btnResetLogo.addEventListener("click", () => {
      state.customLogoDataUrl = "";
      localStorage.removeItem("ex3_custom_logo");
      els.logoInput.value = "";
      els.btnResetLogo.classList.add("hidden");
      renderPreview();
    });

    els.pmSelectAll.addEventListener("click", () => {
      const prog = state.programs.find((p) => p.key === state.activeModalProgramKey);
      const ov = state.programOverrides[state.activeModalProgramKey];
      if (!prog || !ov) return;
      ov.excludedIds.clear();
      prog.rows.forEach((r) => {
        if (r._autoExcluded) ov.manualIncludeIds.add(r._id);
      });
      renderProgramModalRows(prog, ov);
    });
    els.pmDeselectAll.addEventListener("click", () => {
      const prog = state.programs.find((p) => p.key === state.activeModalProgramKey);
      const ov = state.programOverrides[state.activeModalProgramKey];
      if (!prog || !ov) return;
      ov.manualIncludeIds.clear();
      prog.rows.forEach((r) => ov.excludedIds.add(r._id));
      renderProgramModalRows(prog, ov);
    });
    els.pmClose.addEventListener("click", closeProgramModal);
    els.pmDone.addEventListener("click", closeProgramModal);
    els.programModal.addEventListener("click", (e) => {
      if (e.target === els.programModal) closeProgramModal();
    });

    els.btnMappingModal.addEventListener("click", openMappingModal);
    els.mmClose.addEventListener("click", () => els.mappingModal.classList.add("hidden"));
    els.mmApply.addEventListener("click", applyColumnMappings);
    els.mappingModal.addEventListener("click", (e) => {
      if (e.target === els.mappingModal) els.mappingModal.classList.add("hidden");
    });
  }

  initEvents();
})();
