// Daily meter data: parsing the power-monitoring exports, storing them in the
// browser (IndexedDB) and building forecasting datasets from them.
//
// Expected export layout (one file per meter, .xlsx or .csv):
//   row 1: meter name above each block      e.g. "Gr1.EED_Solar"
//   row 2: headers                          Timestamp | Voltage L-L Avg | Timestamp | Current Avg | ...
//   rows : 15-minute readings (any order)
// Each "Timestamp" column starts a block; the columns after it (up to the next
// "Timestamp") are quantities measured at those timestamps.

export const METERS = {
  "Gr1.Civil_Load_Feeder": { label: "Civil Load Feeder", role: "Load", dataset: "load" },
  "Gr1.EED_Incomer_1": { label: "EED Incomer 1", role: "Incomer", dataset: "load" },
  "Gr1.EED_Incomer_2": { label: "EED Incomer 2", role: "Incomer", dataset: "load" },
  "Gr1.EED_Load_Feeder": { label: "EED Load Feeder", role: "Load", dataset: "load" },
  "Gr1.EED_Research_Wing_Incomer_1": { label: "EED Research Wing Incomer 1", role: "Incomer", dataset: "load" },
  "Gr1.EED_Research_Wing_Incomer_2": { label: "EED Research Wing Incomer 2", role: "Incomer", dataset: "load" },
  "Gr1.EED_Research_Wing_Solar": { label: "EED Research Wing Solar", role: "Solar", dataset: "solar" },
  "Gr1.EED_Solar": { label: "EED Solar", role: "Solar", dataset: "solar" },
};

export const METER_IDS = Object.keys(METERS);
export const SLOTS_PER_DAY = 96; // 15-minute interval

const FIELD_BY_HEADER = {
  "voltage l-l avg": "v",
  "current avg": "a",
  "power factor": "pf",
  "real power": "kw",
  "apparent power": "kva",
  "reactive power": "kvar",
  "real energy into the load": "kwh",
};

export const FIELD_LABELS = {
  v: "Voltage L-L Avg (V)",
  a: "Current Avg (A)",
  pf: "Power Factor",
  kw: "Real Power (kW)",
  kva: "Apparent Power (kVA)",
  kvar: "Reactive Power (kVAr)",
  kwh: "Real Energy Into the Load (kWh)",
};

/* ---------------------------------------------------------------- parsing */

const norm = (s) => String(s ?? "").trim().replace(/\s+/g, " ").toLowerCase();

// Map spellings seen in file names / headers to the canonical meter id.
export function canonicalMeter(raw) {
  const key = norm(raw).replace(/^gr\d+\./, "").replace(/[^a-z0-9]+/g, "");
  if (!key) return null;
  const fixed = key.replace(/rea?s[ea]{1,2}r?a?ch/g, "research").replace("department", "").replace("data", "");
  for (const id of METER_IDS) {
    const k = id.toLowerCase().replace(/^gr\d+\./, "").replace(/[^a-z0-9]+/g, "");
    if (fixed === k || fixed.startsWith(k) || k === fixed.replace(/feeder$/, "loadfeeder")) return id;
  }
  // loose match: every word of the meter id (except "eed") appears in the text;
  // try the most specific meter names first
  const candidates = METER_IDS.map((id) => ({
    id,
    words: id.toLowerCase().replace(/^gr\d+\./, "").split("_").filter((w) => w !== "eed"),
  })).sort((a, b) => b.words.length - a.words.length);
  for (const { id, words } of candidates) {
    if (words.every((w) => fixed.includes(w))) return id;
  }
  return null;
}

const pad = (n) => String(n).padStart(2, "0");

// Returns "YYYY-MM-DD HH:mm" (wall-clock time as written in the export) or null.
export function toTimestamp(value) {
  if (value === null || value === undefined || value === "") return null;
  let y, mo, d, h = 0, mi = 0;
  if (value instanceof Date) {
    if (Number.isNaN(value.getTime())) return null;
    // Spreadsheet readers return the cell's wall-clock time as a UTC date.
    y = value.getUTCFullYear(); mo = value.getUTCMonth() + 1; d = value.getUTCDate();
    h = value.getUTCHours(); mi = value.getUTCMinutes();
    if (value.getUTCSeconds() >= 30) mi += 1;
  } else if (typeof value === "number") {
    // Excel serial date (days since 1899-12-30)
    if (value < 20000 || value > 80000) return null;
    return toTimestamp(new Date(Math.round((value - 25569) * 86400) * 1000));
  } else {
    const s = String(value).trim();
    let m = s.match(/^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})[ T]+(\d{1,2}):(\d{2})(?::(\d{2}))?\s*(am|pm)?/i);
    if (m) {
      [y, mo, d, h, mi] = [m[1], m[2], m[3], m[4], m[5]].map(Number);
    } else {
      // Indian style day-first: 30-10-2026 12:30, 30/10/2026 12:30:00 PM
      m = s.match(/^(\d{1,2})[-/.](\d{1,2})[-/.](\d{4})[ T]+(\d{1,2}):(\d{2})(?::(\d{2}))?\s*(am|pm)?/i);
      if (!m) return null;
      [d, mo, y, h, mi] = [m[1], m[2], m[3], m[4], m[5]].map(Number);
    }
    const ampm = (m[7] || "").toLowerCase();
    if (ampm === "pm" && h < 12) h += 12;
    if (ampm === "am" && h === 12) h = 0;
    if (m[6] && Number(m[6]) >= 30) mi += 1;
  }
  const dt = new Date(Date.UTC(y, mo - 1, d, h, mi));
  if (Number.isNaN(dt.getTime())) return null;
  return `${dt.getUTCFullYear()}-${pad(dt.getUTCMonth() + 1)}-${pad(dt.getUTCDate())} ${pad(dt.getUTCHours())}:${pad(dt.getUTCMinutes())}`;
}

const toNumber = (v) => {
  if (v === null || v === undefined || v === "") return null;
  if (typeof v === "number") return Number.isFinite(v) ? v : null;
  const n = Number(String(v).replace(/,/g, "").trim());
  return Number.isFinite(n) ? n : null;
};

// Parse one sheet (2-D array of cells). Returns { readings, meters, warnings }.
export function parseMeterSheet(rows, fileName = "") {
  const warnings = [];
  const headerIdx = rows.findIndex((r) => (r || []).some((c) => norm(c) === "timestamp"));
  if (headerIdx < 0) {
    return { readings: [], meters: [], warnings: ["No 'Timestamp' header row found — is this a meter export?"] };
  }
  const header = rows[headerIdx].map(norm);
  const meterRow = headerIdx > 0 ? rows[headerIdx - 1] || [] : [];
  const fileMeter = canonicalMeter(fileName.replace(/\.[^.]+$/, ""));

  // Build blocks: timestamp column + quantity columns
  const blocks = [];
  let current = null;
  header.forEach((h, col) => {
    if (h === "timestamp") {
      let meterName = meterRow[col];
      for (let c = col; !meterName && c >= 0; c--) meterName = meterRow[c];
      const meter = canonicalMeter(meterName) || fileMeter;
      current = { tsCol: col, meter, rawMeter: meterName, fields: [] };
      blocks.push(current);
    } else if (current && h) {
      const field = FIELD_BY_HEADER[h];
      if (field) current.fields.push({ col, field });
      else if (!warnings.some((w) => w.includes(h))) warnings.push(`Column "${rows[headerIdx][col]}" not recognised — ignored.`);
    }
  });

  const unknown = blocks.filter((b) => !b.meter);
  if (unknown.length) {
    warnings.push(`Meter name not recognised (${[...new Set(unknown.map((b) => b.rawMeter || "blank"))].join(", ")}) — rename the file after the meter, e.g. EED_Solar.xlsx.`);
  }

  const byKey = new Map();
  let badTs = 0;
  for (let r = headerIdx + 1; r < rows.length; r++) {
    const row = rows[r] || [];
    for (const b of blocks) {
      if (!b.meter) continue;
      const tsRaw = row[b.tsCol];
      if (tsRaw === null || tsRaw === undefined || tsRaw === "") continue;
      const ts = toTimestamp(tsRaw);
      if (!ts) { badTs++; continue; }
      const key = `${b.meter}|${ts}`;
      const rec = byKey.get(key) || { meter: b.meter, ts, date: ts.slice(0, 10) };
      for (const { col, field } of b.fields) {
        const n = toNumber(row[col]);
        if (n !== null) rec[field] = n;
      }
      byKey.set(key, rec);
    }
  }
  if (badTs) warnings.push(`${badTs} timestamp cell(s) could not be read and were skipped.`);

  const readings = [...byKey.values()].sort((a, b) => (a.meter + a.ts).localeCompare(b.meter + b.ts));
  const meters = [...new Set(readings.map((r) => r.meter))];
  return { readings, meters, warnings };
}

// Minimal RFC-4180 CSV reader → 2-D array of strings.
export function parseCsv(text) {
  const rows = [];
  let row = [], cell = "", q = false;
  const s = text.replace(/^\uFEFF/, "");
  for (let i = 0; i < s.length; i++) {
    const ch = s[i];
    if (q) {
      if (ch === '"' && s[i + 1] === '"') { cell += '"'; i++; }
      else if (ch === '"') q = false;
      else cell += ch;
    } else if (ch === '"') q = true;
    else if (ch === "," || ch === ";" || ch === "\t") { row.push(cell); cell = ""; }
    else if (ch === "\n" || ch === "\r") {
      if (ch === "\r" && s[i + 1] === "\n") i++;
      row.push(cell); rows.push(row); row = []; cell = "";
    } else cell += ch;
  }
  if (cell !== "" || row.length) { row.push(cell); rows.push(row); }
  return rows;
}

// Read a File object (xlsx or csv) → { readings, meters, warnings }
export async function readMeterFile(file) {
  const name = file.name || "";
  const ext = name.split(".").pop().toLowerCase();
  if (ext === "csv" || ext === "txt") {
    return parseMeterSheet(parseCsv(await file.text()), name);
  }
  if (ext === "xls") {
    return { readings: [], meters: [], warnings: ["Old .xls format is not supported — open it in Excel and Save As .xlsx (or .csv), then upload again."] };
  }
  const { default: readExcelFile } = await import("read-excel-file/browser");
  const sheets = await readExcelFile(file);
  const out = { readings: [], meters: [], warnings: [] };
  for (const { sheet, data } of sheets) {
    if (!data?.length) continue;
    const res = parseMeterSheet(data, name);
    if (!res.readings.length && sheets.length > 1) continue; // skip notes/empty sheets
    out.readings.push(...res.readings);
    out.warnings.push(...res.warnings.map((w) => (sheets.length > 1 ? `[${sheet}] ${w}` : w)));
  }
  out.meters = [...new Set(out.readings.map((r) => r.meter))];
  return out;
}

/* ---------------------------------------------------------- quality checks */

export function qualityReport(readings) {
  const perMeterDay = {};
  let lowV = 0, highV = 0, offGrid = 0, negSolar = 0;
  for (const r of readings) {
    const k = `${r.meter}|${r.date}`;
    perMeterDay[k] = (perMeterDay[k] || 0) + 1;
    if (r.v !== undefined && r.v < 374) lowV++;
    if (r.v !== undefined && r.v > 457) highV++;
    if (Number(r.ts.slice(14, 16)) % 15 !== 0) offGrid++;
    if (METERS[r.meter]?.role === "Solar" && r.kw !== undefined && r.kw < -0.5) negSolar++;
  }
  const days = Object.entries(perMeterDay).map(([k, n]) => {
    const [meter, date] = k.split("|");
    return { meter, date, count: n, missing: Math.max(0, SLOTS_PER_DAY - n) };
  }).sort((a, b) => (a.date + a.meter).localeCompare(b.date + b.meter));
  const tsSorted = readings.map((r) => r.ts).sort();
  return {
    count: readings.length,
    from: tsSorted[0] || null,
    to: tsSorted[tsSorted.length - 1] || null,
    days,
    lowV, highV, offGrid, negSolar,
  };
}

/* ------------------------------------------------------------- IndexedDB */

const DB_NAME = "nitw-digital-twin";
const DB_VERSION = 1;

function openDb() {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains("readings")) {
        const st = db.createObjectStore("readings", { keyPath: ["meter", "ts"] });
        st.createIndex("date", "date");
      }
      if (!db.objectStoreNames.contains("uploads")) {
        db.createObjectStore("uploads", { keyPath: "id", autoIncrement: true });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

const done = (tx) => new Promise((res, rej) => { tx.oncomplete = res; tx.onerror = () => rej(tx.error); tx.onabort = () => rej(tx.error); });

// Merge readings into the store. Returns { added, updated }.
export async function saveReadings(readings, uploadInfo) {
  const db = await openDb();
  const tx = db.transaction(["readings", "uploads"], "readwrite");
  const st = tx.objectStore("readings");
  let added = 0, updated = 0;
  await Promise.all(readings.map((r) => new Promise((resolve, reject) => {
    const g = st.get([r.meter, r.ts]);
    g.onsuccess = () => {
      if (g.result) { updated++; st.put({ ...g.result, ...r }); } else { added++; st.put(r); }
      resolve();
    };
    g.onerror = () => reject(g.error);
  })));
  if (uploadInfo) tx.objectStore("uploads").add({ ...uploadInfo, added, updated, uploadedAt: new Date().toISOString() });
  await done(tx);
  db.close();
  return { added, updated };
}

export async function loadAllReadings() {
  const db = await openDb();
  const tx = db.transaction("readings", "readonly");
  const req = tx.objectStore("readings").getAll();
  const rows = await new Promise((res, rej) => { req.onsuccess = () => res(req.result); req.onerror = () => rej(req.error); });
  db.close();
  return rows;
}

export async function loadUploadLog() {
  const db = await openDb();
  const tx = db.transaction("uploads", "readonly");
  const req = tx.objectStore("uploads").getAll();
  const rows = await new Promise((res, rej) => { req.onsuccess = () => res(req.result); req.onerror = () => rej(req.error); });
  db.close();
  return rows.reverse();
}

export async function deleteDate(date) {
  const db = await openDb();
  const tx = db.transaction("readings", "readwrite");
  const idx = tx.objectStore("readings").index("date");
  const req = idx.openKeyCursor(IDBKeyRange.only(date));
  req.onsuccess = () => {
    const c = req.result;
    if (c) { tx.objectStore("readings").delete(c.primaryKey); c.continue(); }
  };
  await done(tx);
  db.close();
}

export async function clearAll() {
  const db = await openDb();
  const tx = db.transaction(["readings", "uploads"], "readwrite");
  tx.objectStore("readings").clear();
  tx.objectStore("uploads").clear();
  await done(tx);
  db.close();
}

/* --------------------------------------------------------------- exports */

const csvCell = (v) => {
  if (v === null || v === undefined) return "";
  const s = String(v);
  return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};

export function downloadText(filename, text) {
  const blob = new Blob(["\uFEFF" + text], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

const inRange = (r, from, to) => (!from || r.date >= from) && (!to || r.date <= to);

// Same layout as Load_Data_Merged.xlsx / Solar_Data_Merged.xlsx:
// Date | Time | "<Meter label> - Real Power (kW)" ...
export function datasetCsv(readings, dataset, from, to) {
  const meters = METER_IDS.filter((id) => METERS[id].dataset === dataset)
    .sort((a, b) => METERS[a].label.localeCompare(METERS[b].label));
  const byTs = new Map();
  for (const r of readings) {
    if (METERS[r.meter]?.dataset !== dataset || !inRange(r, from, to) || r.kw === undefined) continue;
    if (!byTs.has(r.ts)) byTs.set(r.ts, {});
    byTs.get(r.ts)[r.meter] = r.kw;
  }
  const header = ["Date", "Time", ...meters.map((m) => `${METERS[m].label} - Real Power (kW)`)];
  const lines = [header.map(csvCell).join(",")];
  [...byTs.keys()].sort().forEach((ts) => {
    const vals = byTs.get(ts);
    lines.push([ts.slice(0, 10), ts.slice(11, 16), ...meters.map((m) => vals[m] ?? "")].map(csvCell).join(","));
  });
  return { text: lines.join("\n"), rows: lines.length - 1 };
}

// Long format with every quantity, one row per meter and timestamp.
export function rawCsv(readings, from, to) {
  const fields = Object.keys(FIELD_LABELS);
  const lines = [["Date", "Time", "Meter", "Source", ...fields.map((f) => FIELD_LABELS[f])].map(csvCell).join(",")];
  readings.filter((r) => inRange(r, from, to))
    .sort((a, b) => (a.ts + a.meter).localeCompare(b.ts + b.meter))
    .forEach((r) => lines.push([r.date, r.ts.slice(11, 16), METERS[r.meter]?.label || r.meter, r.meter, ...fields.map((f) => r[f] ?? "")].map(csvCell).join(",")));
  return { text: lines.join("\n"), rows: lines.length - 1 };
}

// Hourly average real power per meter for one day → chart rows.
export function hourlyProfile(readings, date) {
  const rows = Array.from({ length: 24 }, (_, h) => ({ hour: `${pad(h)}:00` }));
  const acc = {};
  for (const r of readings) {
    if (r.date !== date || r.kw === undefined) continue;
    const h = Number(r.ts.slice(11, 13));
    const k = `${h}|${r.meter}`;
    acc[k] = acc[k] || [0, 0];
    acc[k][0] += r.kw; acc[k][1] += 1;
  }
  for (const [k, [sum, n]] of Object.entries(acc)) {
    const [h, meter] = k.split("|");
    rows[Number(h)][meter] = Math.round((sum / n) * 100) / 100;
  }
  return rows;
}
