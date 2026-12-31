import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ResponsiveContainer, LineChart, Line, XAxis, YAxis, Tooltip, CartesianGrid, Legend } from "recharts";
import { UploadCloud, FileSpreadsheet, CheckCircle2, AlertTriangle, Download, Trash2, Database, X, Info } from "lucide-react";
import {
  METERS,
  METER_IDS,
  SLOTS_PER_DAY,
  readMeterFile,
  qualityReport,
  saveReadings,
  loadAllReadings,
  loadUploadLog,
  deleteDate,
  clearAll,
  datasetCsv,
  rawCsv,
  downloadText,
  hourlyProfile,
} from "../utils/meterData";

const COLORS = ["#38bdf8", "#f59e0b", "#a78bfa", "#34d399", "#f472b6", "#fb7185", "#facc15", "#22d3ee"];

const card = { background: "#0f172a", border: "1px solid #1e293b", borderRadius: "10px", padding: "18px" };
const th = { padding: "8px 10px", textAlign: "left", color: "#94a3b8", fontWeight: 600, whiteSpace: "nowrap" };
const td = { padding: "8px 10px", borderTop: "1px solid #1e293b", whiteSpace: "nowrap" };
const btn = (primary = false, danger = false) => ({
  display: "inline-flex",
  alignItems: "center",
  gap: "6px",
  padding: "8px 14px",
  borderRadius: "6px",
  border: primary ? "none" : "1px solid #334155",
  background: primary ? "#0284c7" : danger ? "rgba(153, 27, 27, 0.25)" : "#1e293b",
  color: danger ? "#fca5a5" : primary ? "#f8fafc" : "#38bdf8",
  fontSize: "12px",
  fontWeight: 600,
  cursor: "pointer",
});

const todayIst = () =>
  new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date());

const fmtDate = (d) =>
  d ? new Date(`${d}T00:00:00`).toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" }) : "—";

function coverageColor(n) {
  if (!n) return { bg: "#111827", fg: "#475569" };
  if (n >= SLOTS_PER_DAY) return { bg: "rgba(16, 185, 129, 0.18)", fg: "#34d399" };
  if (n >= SLOTS_PER_DAY * 0.8) return { bg: "rgba(245, 158, 11, 0.18)", fg: "#fbbf24" };
  return { bg: "rgba(239, 68, 68, 0.18)", fg: "#f87171" };
}

export default function DataUpload() {
  const inputRef = useRef(null);
  const [dragOver, setDragOver] = useState(false);
  const [pending, setPending] = useState([]); // [{ name, size, readings, meters, warnings, quality, error }]
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState(null); // { type: "ok" | "error", text }
  const [stored, setStored] = useState([]);
  const [log, setLog] = useState([]);
  const [viewDate, setViewDate] = useState(null);
  const [range, setRange] = useState({ from: "", to: "" });

  const refresh = useCallback(async () => {
    try {
      const [rows, uploads] = await Promise.all([loadAllReadings(), loadUploadLog()]);
      setStored(rows);
      setLog(uploads);
    } catch (e) {
      setMessage({ type: "error", text: `Could not open the browser's data store: ${e?.message || e}` });
    }
  }, []);

  useEffect(() => {
    refresh();
  }, [refresh]);

  /* -------------------------------------------------- reading files */
  const handleFiles = async (fileList) => {
    const files = [...fileList];
    if (!files.length) return;
    setBusy(true);
    setMessage(null);
    const results = [];
    for (const f of files) {
      try {
        const res = await readMeterFile(f);
        results.push({ name: f.name, size: f.size, ...res, quality: qualityReport(res.readings) });
      } catch (e) {
        results.push({ name: f.name, size: f.size, readings: [], meters: [], warnings: [], error: `Could not read this file (${e?.message || e}).` });
      }
    }
    setPending((prev) => {
      const keep = prev.filter((p) => !results.some((r) => r.name === p.name));
      return [...keep, ...results];
    });
    setBusy(false);
    if (inputRef.current) inputRef.current.value = "";
  };

  const pendingReadings = useMemo(() => pending.flatMap((p) => p.readings), [pending]);
  const pendingQuality = useMemo(() => qualityReport(pendingReadings), [pendingReadings]);

  const storedKeys = useMemo(() => new Set(stored.map((r) => `${r.meter}|${r.ts}`)), [stored]);
  const overlap = useMemo(() => pendingReadings.filter((r) => storedKeys.has(`${r.meter}|${r.ts}`)).length, [pendingReadings, storedKeys]);

  const save = async () => {
    if (!pendingReadings.length) return;
    setBusy(true);
    try {
      const { added, updated } = await saveReadings(pendingReadings, {
        files: pending.map((p) => p.name),
        meters: [...new Set(pendingReadings.map((r) => r.meter))],
        from: pendingQuality.from,
        to: pendingQuality.to,
        readings: pendingReadings.length,
      });
      setMessage({ type: "ok", text: `Saved ${added} new reading(s)${updated ? ` and updated ${updated} existing one(s)` : ""}.` });
      const lastDate = pendingQuality.to?.slice(0, 10);
      setPending([]);
      await refresh();
      if (lastDate) setViewDate(lastDate);
    } catch (e) {
      setMessage({ type: "error", text: `Saving failed: ${e?.message || e}` });
    }
    setBusy(false);
  };

  /* -------------------------------------------------- stored data summary */
  const coverage = useMemo(() => {
    const m = {};
    for (const r of stored) {
      m[r.date] = m[r.date] || {};
      m[r.date][r.meter] = (m[r.date][r.meter] || 0) + 1;
    }
    return m;
  }, [stored]);
  const dates = useMemo(() => Object.keys(coverage).sort().reverse(), [coverage]);
  const shownDate = viewDate && coverage[viewDate] ? viewDate : dates[0];
  const profile = useMemo(() => (shownDate ? hourlyProfile(stored, shownDate) : []), [stored, shownDate]);
  const profileMeters = METER_IDS.filter((id) => coverage[shownDate]?.[id]);

  const today = todayIst();
  const todayMeters = coverage[today] || {};
  const pendingTodayMeters = new Set(pendingReadings.filter((r) => r.date === today).map((r) => r.meter));

  const exportFile = (kind) => {
    const { from, to } = range;
    const tag = from || to ? `_${from || "start"}_to_${to || "latest"}` : "";
    const res =
      kind === "raw" ? rawCsv(stored, from, to) : datasetCsv(stored, kind, from, to);
    if (!res.rows) {
      setMessage({ type: "error", text: "No stored readings in that date range." });
      return;
    }
    const name = kind === "load" ? "Load_Data_Upload" : kind === "solar" ? "Solar_Data_Upload" : "Meter_Data_All_Quantities";
    downloadText(`${name}${tag}.csv`, res.text);
  };

  const removeDate = async (d) => {
    // eslint-disable-next-line no-alert
    if (!window.confirm(`Delete all stored readings for ${fmtDate(d)}? This cannot be undone.`)) return;
    await deleteDate(d);
    await refresh();
  };

  const removeAll = async () => {
    // eslint-disable-next-line no-alert
    if (!window.confirm("Delete ALL uploaded meter data stored in this browser? This cannot be undone.")) return;
    await clearAll();
    setViewDate(null);
    await refresh();
  };

  const storedQuality = useMemo(() => qualityReport(stored), [stored]);

  return (
    <>
      {/* ---------------- Upload card ---------------- */}
      <div style={card}>
        <div style={{ display: "flex", alignItems: "center", gap: "8px", marginBottom: "6px" }}>
          <UploadCloud size={20} color="#38bdf8" />
          <h3 style={{ margin: 0, fontSize: "16px" }}>Upload End-of-Day Meter Data</h3>
        </div>
        <div style={{ fontSize: "13px", color: "#94a3b8", marginBottom: "14px" }}>
          Export each meter&apos;s 15-minute data from the power monitoring system (Timestamp, Voltage, Current, Power
          Factor, Real/Apparent/Reactive Power) and drop the files here. Several files can be uploaded at once;
          readings already stored are updated, not duplicated.
        </div>

        <div
          role="button"
          tabIndex={0}
          onClick={() => inputRef.current?.click()}
          onKeyDown={(e) => (e.key === "Enter" || e.key === " ") && inputRef.current?.click()}
          onDragOver={(e) => { e.preventDefault(); setDragOver(true); }}
          onDragLeave={() => setDragOver(false)}
          onDrop={(e) => { e.preventDefault(); setDragOver(false); handleFiles(e.dataTransfer.files); }}
          style={{
            border: `2px dashed ${dragOver ? "#38bdf8" : "#334155"}`,
            background: dragOver ? "rgba(56, 189, 248, 0.08)" : "#0b1220",
            borderRadius: "10px",
            padding: "26px",
            textAlign: "center",
            cursor: "pointer",
            transition: "all 0.15s",
          }}
        >
          <FileSpreadsheet size={30} color="#38bdf8" />
          <div style={{ fontSize: "14px", fontWeight: 600, marginTop: "8px" }}>
            {busy ? "Reading files…" : "Drag & drop meter files here, or click to browse"}
          </div>
          <div style={{ fontSize: "12px", color: "#94a3b8", marginTop: "4px" }}>.xlsx or .csv — one or more files</div>
          <input
            ref={inputRef}
            type="file"
            multiple
            accept=".xlsx,.csv,.xls"
            style={{ display: "none" }}
            onChange={(e) => handleFiles(e.target.files)}
          />
        </div>

        {/* Today's checklist */}
        <div style={{ marginTop: "16px" }}>
          <div style={{ fontSize: "13px", fontWeight: 600, color: "#cbd5e1", marginBottom: "8px" }}>
            Today&apos;s files ({fmtDate(today)}):
          </div>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(230px, 1fr))", gap: "8px" }}>
            {METER_IDS.map((id) => {
              const n = todayMeters[id] || 0;
              const inPending = pendingTodayMeters.has(id);
              const state = n >= SLOTS_PER_DAY ? "complete" : n ? "partial" : inPending ? "ready" : "missing";
              const color = { complete: "#34d399", partial: "#fbbf24", ready: "#38bdf8", missing: "#64748b" }[state];
              const text = { complete: "complete", partial: `${n}/${SLOTS_PER_DAY} slots`, ready: "selected, not saved", missing: "not uploaded" }[state];
              return (
                <div key={id} style={{ display: "flex", alignItems: "center", gap: "8px", background: "#1e293b", borderRadius: "6px", padding: "8px 10px", fontSize: "12px" }}>
                  <span style={{ width: "8px", height: "8px", borderRadius: "50%", background: color, flexShrink: 0 }} />
                  <span style={{ flex: 1, color: "#e2e8f0" }}>{METERS[id].label}</span>
                  <span style={{ color, fontSize: "11px" }}>{text}</span>
                </div>
              );
            })}
          </div>
        </div>

        {message && (
          <div
            style={{
              marginTop: "14px",
              display: "flex",
              alignItems: "center",
              gap: "8px",
              padding: "10px 14px",
              borderRadius: "8px",
              fontSize: "13px",
              background: message.type === "ok" ? "rgba(16, 185, 129, 0.14)" : "rgba(153, 27, 27, 0.35)",
              border: `1px solid ${message.type === "ok" ? "#065f46" : "#991b1b"}`,
              color: message.type === "ok" ? "#6ee7b7" : "#fca5a5",
            }}
          >
            {message.type === "ok" ? <CheckCircle2 size={16} /> : <AlertTriangle size={16} />}
            <span style={{ flex: 1 }}>{message.text}</span>
            <X size={14} style={{ cursor: "pointer" }} onClick={() => setMessage(null)} />
          </div>
        )}
      </div>

      {/* ---------------- Review card ---------------- */}
      {pending.length > 0 && (
        <div style={card}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: "10px", marginBottom: "12px" }}>
            <h3 style={{ margin: 0, fontSize: "16px" }}>Check Before Saving</h3>
            <div style={{ display: "flex", gap: "8px" }}>
              <button type="button" style={btn(false)} onClick={() => setPending([])}>
                <X size={14} /> Discard
              </button>
              <button type="button" style={{ ...btn(true), opacity: pendingReadings.length && !busy ? 1 : 0.5 }} disabled={!pendingReadings.length || busy} onClick={save}>
                <Database size={14} /> Save {pendingReadings.length} reading(s)
              </button>
            </div>
          </div>

          <div style={{ overflowX: "auto" }}>
            <table style={{ width: "100%", borderCollapse: "collapse", fontSize: "13px" }}>
              <thead>
                <tr>
                  <th style={th}>File</th>
                  <th style={th}>Meter</th>
                  <th style={th}>Readings</th>
                  <th style={th}>From</th>
                  <th style={th}>To</th>
                  <th style={th}>Status</th>
                  <th style={th} />
                </tr>
              </thead>
              <tbody>
                {pending.map((p) => {
                  const problems = p.error ? [p.error] : p.warnings;
                  return (
                    <tr key={p.name}>
                      <td style={{ ...td, fontFamily: "monospace", fontSize: "12px" }}>{p.name}</td>
                      <td style={td}>{p.meters.map((m) => METERS[m]?.label || m).join(", ") || "—"}</td>
                      <td style={td}>{p.readings.length}</td>
                      <td style={td}>{p.quality?.from || "—"}</td>
                      <td style={td}>{p.quality?.to || "—"}</td>
                      <td style={{ ...td, whiteSpace: "normal", minWidth: "220px" }}>
                        {problems.length === 0 ? (
                          <span style={{ color: "#34d399", display: "inline-flex", alignItems: "center", gap: "4px" }}>
                            <CheckCircle2 size={14} /> OK
                          </span>
                        ) : (
                          problems.map((w) => (
                            <div key={w} style={{ color: p.readings.length ? "#fbbf24" : "#f87171", fontSize: "12px" }}>
                              {w}
                            </div>
                          ))
                        )}
                      </td>
                      <td style={td}>
                        <X size={14} style={{ cursor: "pointer", color: "#94a3b8" }} onClick={() => setPending((prev) => prev.filter((x) => x.name !== p.name))} />
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          {pendingReadings.length > 0 && (
            <div style={{ marginTop: "14px", display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(280px, 1fr))", gap: "12px" }}>
              <div style={{ background: "#1e293b", borderRadius: "8px", padding: "12px", fontSize: "12px" }}>
                <div style={{ fontWeight: 600, marginBottom: "8px", color: "#cbd5e1" }}>Completeness per day (of {SLOTS_PER_DAY} 15-min slots)</div>
                {pendingQuality.days.map((d) => {
                  const c = coverageColor(d.count);
                  return (
                    <div key={d.meter + d.date} style={{ display: "flex", justifyContent: "space-between", gap: "10px", padding: "2px 0" }}>
                      <span>{fmtDate(d.date)} · {METERS[d.meter]?.label}</span>
                      <span style={{ color: c.fg }}>{d.count}/{SLOTS_PER_DAY}{d.missing ? ` (${d.missing} missing)` : ""}</span>
                    </div>
                  );
                })}
                <div style={{ color: "#94a3b8", marginTop: "6px" }}>A partial first or last day is normal if the export doesn&apos;t start at 00:00.</div>
              </div>
              <div style={{ background: "#1e293b", borderRadius: "8px", padding: "12px", fontSize: "12px", lineHeight: 1.7 }}>
                <div style={{ fontWeight: 600, marginBottom: "4px", color: "#cbd5e1" }}>Checks</div>
                <div>Readings already stored (will be updated): <strong>{overlap}</strong></div>
                <div style={{ color: pendingQuality.lowV + pendingQuality.highV ? "#fbbf24" : "#e2e8f0" }}>
                  Voltage outside 374–457 V: <strong>{pendingQuality.lowV + pendingQuality.highV}</strong>
                </div>
                <div style={{ color: pendingQuality.offGrid ? "#fbbf24" : "#e2e8f0" }}>
                  Timestamps not on a 15-min mark: <strong>{pendingQuality.offGrid}</strong>
                </div>
                <div style={{ color: pendingQuality.negSolar ? "#fbbf24" : "#e2e8f0" }}>
                  Negative solar real power: <strong>{pendingQuality.negSolar}</strong>
                </div>
                <div style={{ color: "#94a3b8", marginTop: "4px" }}>Warnings don&apos;t block saving — they flag readings to check.</div>
              </div>
            </div>
          )}
        </div>
      )}

      {/* ---------------- Stored data card ---------------- */}
      <div style={card}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: "10px", marginBottom: "6px" }}>
          <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
            <Database size={18} color="#a78bfa" />
            <h3 style={{ margin: 0, fontSize: "16px" }}>Stored Meter Data</h3>
          </div>
          {stored.length > 0 && (
            <button type="button" style={btn(false, true)} onClick={removeAll}>
              <Trash2 size={14} /> Clear all
            </button>
          )}
        </div>
        <div style={{ fontSize: "12px", color: "#94a3b8", marginBottom: "14px" }}>
          {stored.length
            ? `${stored.length.toLocaleString("en-IN")} readings · ${dates.length} day(s) · ${storedQuality.from} to ${storedQuality.to}` +
              (log[0] ? ` · last upload ${new Date(log[0].uploadedAt).toLocaleString("en-IN", { hour12: false })}` : "")
            : "No data uploaded yet."}
        </div>

        {dates.length > 0 && (
          <div style={{ overflowX: "auto", maxHeight: "360px", overflowY: "auto" }}>
            <table style={{ width: "100%", borderCollapse: "collapse", fontSize: "12px" }}>
              <thead style={{ position: "sticky", top: 0, background: "#0f172a" }}>
                <tr>
                  <th style={th}>Date</th>
                  {METER_IDS.map((id) => (
                    <th key={id} style={{ ...th, textAlign: "center", whiteSpace: "normal", minWidth: "84px" }}>{METERS[id].label}</th>
                  ))}
                  <th style={th} />
                </tr>
              </thead>
              <tbody>
                {dates.map((d) => (
                  <tr key={d} style={{ background: d === shownDate ? "rgba(56, 189, 248, 0.07)" : "transparent" }}>
                    <td style={{ ...td, cursor: "pointer", color: "#38bdf8", fontWeight: d === shownDate ? 700 : 400 }} onClick={() => setViewDate(d)}>
                      {fmtDate(d)}
                    </td>
                    {METER_IDS.map((id) => {
                      const n = coverage[d][id] || 0;
                      const c = coverageColor(n);
                      return (
                        <td key={id} style={{ ...td, textAlign: "center" }}>
                          <span style={{ display: "inline-block", minWidth: "52px", padding: "2px 6px", borderRadius: "4px", background: c.bg, color: c.fg }}>
                            {n ? `${Math.round((Math.min(n, SLOTS_PER_DAY) / SLOTS_PER_DAY) * 100)}%` : "—"}
                          </span>
                        </td>
                      );
                    })}
                    <td style={td}>
                      <Trash2 size={14} style={{ cursor: "pointer", color: "#94a3b8" }} onClick={() => removeDate(d)} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {shownDate && (
          <div style={{ marginTop: "18px" }}>
            <div style={{ fontSize: "13px", fontWeight: 600, marginBottom: "10px" }}>
              Hourly average real power — {fmtDate(shownDate)} (kW)
            </div>
            <ResponsiveContainer width="100%" height={280}>
              <LineChart data={profile}>
                <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" />
                <XAxis dataKey="hour" stroke="#94a3b8" fontSize={12} />
                <YAxis stroke="#94a3b8" fontSize={12} />
                <Tooltip contentStyle={{ background: "#0f172a", border: "1px solid #334155", fontSize: "12px" }} />
                <Legend wrapperStyle={{ fontSize: "12px" }} />
                {profileMeters.map((id, i) => (
                  <Line key={id} type="monotone" dataKey={id} name={METERS[id].label} stroke={COLORS[i % COLORS.length]} dot={false} strokeWidth={2} connectNulls />
                ))}
              </LineChart>
            </ResponsiveContainer>
          </div>
        )}
      </div>

      {/* ---------------- Export card ---------------- */}
      <div style={card}>
        <div style={{ display: "flex", alignItems: "center", gap: "8px", marginBottom: "6px" }}>
          <Download size={18} color="#34d399" />
          <h3 style={{ margin: 0, fontSize: "16px" }}>Download Data for Forecasting Models</h3>
        </div>
        <div style={{ fontSize: "12px", color: "#94a3b8", marginBottom: "14px" }}>
          The load and solar files use the same columns as Load_Data_Merged.xlsx and Solar_Data_Merged.xlsx
          (Date, Time, one Real Power column per meter, 15-min rows), so they can be appended to the training data directly.
        </div>
        <div style={{ display: "flex", gap: "16px", flexWrap: "wrap", alignItems: "flex-end", marginBottom: "14px" }}>
          {["from", "to"].map((k) => (
            <label key={k} style={{ fontSize: "12px", color: "#cbd5e1", display: "flex", flexDirection: "column", gap: "4px" }}>
              {k === "from" ? "From date" : "To date"}
              <input
                type="date"
                value={range[k]}
                onChange={(e) => setRange((r) => ({ ...r, [k]: e.target.value }))}
                style={{ background: "#1e293b", color: "#f8fafc", border: "1px solid #334155", borderRadius: "6px", padding: "6px 8px", fontSize: "13px" }}
              />
            </label>
          ))}
          <button type="button" style={btn(false)} onClick={() => setRange({ from: today, to: today })}>Today only</button>
          <button type="button" style={btn(false)} onClick={() => setRange({ from: "", to: "" })}>All dates</button>
        </div>
        <div style={{ display: "flex", gap: "10px", flexWrap: "wrap" }}>
          <button type="button" style={btn(true)} disabled={!stored.length} onClick={() => exportFile("load")}>
            <Download size={14} /> Load data (CSV)
          </button>
          <button type="button" style={btn(true)} disabled={!stored.length} onClick={() => exportFile("solar")}>
            <Download size={14} /> Solar data (CSV)
          </button>
          <button type="button" style={btn(false)} disabled={!stored.length} onClick={() => exportFile("raw")}>
            <Download size={14} /> All quantities (CSV)
          </button>
        </div>
        <div style={{ display: "flex", gap: "8px", alignItems: "flex-start", marginTop: "14px", fontSize: "12px", color: "#94a3b8" }}>
          <Info size={14} style={{ flexShrink: 0, marginTop: "2px" }} />
          <span>
            Uploaded data is kept in this browser on this computer (it stays after closing the page). Other computers
            won&apos;t see it, and clearing the browser&apos;s site data removes it — download the CSVs regularly as a backup.
          </span>
        </div>
      </div>
    </>
  );
}
