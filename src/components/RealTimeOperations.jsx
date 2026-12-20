import React, { useEffect, useState } from "react";
import { Download, AlertTriangle, Radio } from "lucide-react";

const NITW_LAT = 17.9838;
const NITW_LON = 79.5318;

const FEEDER_SNAPSHOT = [
  { source: "Gr1.EED_Research_Wing_Solar", label: "EED Research Wing Solar", role: "Solar", v: 421.51, a: 0.0, kw: 0.0, pf: 1.0, pfType: "Lagging", delta: "-6% vs yesterday" },
  { source: "Gr1.EED_Research_Wing_Incomer_1", label: "EED Research Wing Inc 1", role: "Incomer", v: 421.79, a: 17.52, kw: 12.31, pf: 0.96, pfType: "Leading", delta: "-6% vs yesterday" },
  { source: "Gr1.EED_Research_Wing_Incomer_2", label: "EED Research Wing Inc 2", role: "Incomer", v: 419.85, a: 2.14, kw: 1.37, pf: 0.89, pfType: "Lagging", delta: "-6% vs yesterday" },
  { source: "Gr1.EED_Solar", label: "EED Solar", role: "Solar", v: 416.07, a: 0.0, kw: 0.0, pf: 1.0, pfType: "Leading", delta: "-6% vs yesterday" },
  { source: "Gr1.EED_Incomer_1", label: "EED Incomer 1", role: "Incomer", v: 415.81, a: 18.76, kw: 13.68, pf: 0.99, pfType: "Leading", delta: "-6% vs yesterday" },
  { source: "Gr1.EED_Incomer_2", label: "EED Incomer 2", role: "Incomer", v: 419.54, a: 3.59, kw: 2.28, pf: 0.88, pfType: "Lagging", delta: "-6% vs yesterday" },
  { source: "Gr1.EED_Load_Feeder", label: "EED Load Feeder", role: "Load", v: 416.38, a: 7.09, kw: 5.02, pf: 0.98, pfType: "Lagging", delta: "-6% vs yesterday" },
  { source: "Gr1.Civil_Load_Feeder", label: "Civil Load Feeder", role: "Load", v: 296.61, a: 15.99, kw: 6.38, pf: 0.96, pfType: "Leading", delta: "-6% vs yesterday" },
];

const downloadCsv = (filename, rows) => {
  if (!rows.length) return;
  const headers = Object.keys(rows[0]);
  const csv = [
    headers.join(","),
    ...rows.map((r) => headers.map((h) => JSON.stringify(r[h] ?? "")).join(",")),
  ].join("\n");
  const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
};

export default function RealTimeOperations() {
  const [now, setNow] = useState(new Date());
  const [currentWeather, setCurrentWeather] = useState(null);

  useEffect(() => {
    const timer = setInterval(() => setNow(new Date()), 1000);
    return () => clearInterval(timer);
  }, []);

  useEffect(() => {
    const url =
      `https://api.open-meteo.com/v1/forecast?latitude=${NITW_LAT}&longitude=${NITW_LON}` +
      `&current=temperature_2m,relative_humidity_2m,wind_speed_10m,cloud_cover` +
      `&timezone=Asia%2FKolkata`;

    fetch(url)
      .then((res) => res.json())
      .then((data) => setCurrentWeather(data.current || null))
      .catch(() => {});
  }, []);

  const voltageAlerts = FEEDER_SNAPSHOT.filter((f) => f.v < 374 || f.v > 457);

  const cardStyle = {
    background: "#0f172a",
    border: "1px solid #1e293b",
    borderRadius: "10px",
    padding: "16px",
  };

  return (
    <div style={{ height: "100%", overflowY: "auto", color: "#f8fafc", display: "flex", flexDirection: "column", gap: "18px", paddingRight: "6px" }}>
      {/* Header & Live IST Clock */}
      <div style={cardStyle}>
        <div style={{ display: "flex", alignItems: "center", gap: "10px", marginBottom: "10px" }}>
          <Radio size={22} color="#38bdf8" />
          <h2 style={{ margin: 0, fontSize: "22px" }}>Real-Time Operational Telemetry</h2>
        </div>
        <div style={{ display: "flex", gap: "24px", fontSize: "13px", color: "#94a3b8", flexWrap: "wrap" }}>
          <span>
            System Date:{" "}
            <strong style={{ color: "#e2e8f0" }}>
              {now.toLocaleDateString("en-IN", { weekday: "long", day: "numeric", month: "long", year: "numeric" })}
            </strong>
          </span>
          <span>
            Live System Time:{" "}
            <strong style={{ color: "#38bdf8" }}>
              {now.toLocaleTimeString("en-IN", { hour12: false })} IST
            </strong>
          </span>
        </div>
      </div>

      {/* Current Conditions Strip (Open-Meteo) */}
      <div style={cardStyle}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "12px" }}>
          <h3 style={{ margin: 0, fontSize: "16px" }}>Current Conditions</h3>
          <span style={{ fontSize: "11px", color: "#94a3b8" }}>Source: Open-Meteo (NITW)</span>
        </div>
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(160px, 1fr))", gap: "12px" }}>
          <div style={{ background: "#1e293b", padding: "12px", borderRadius: "8px" }}>
            <div style={{ fontSize: "12px", color: "#94a3b8" }}>Temperature</div>
            <div style={{ fontSize: "24px", fontWeight: 700 }}>{currentWeather?.temperature_2m ?? "--"} °C</div>
          </div>
          <div style={{ background: "#1e293b", padding: "12px", borderRadius: "8px" }}>
            <div style={{ fontSize: "12px", color: "#94a3b8" }}>Humidity</div>
            <div style={{ fontSize: "24px", fontWeight: 700 }}>{currentWeather?.relative_humidity_2m ?? "--"} %</div>
          </div>
          <div style={{ background: "#1e293b", padding: "12px", borderRadius: "8px" }}>
            <div style={{ fontSize: "12px", color: "#94a3b8" }}>Wind</div>
            <div style={{ fontSize: "24px", fontWeight: 700 }}>{currentWeather?.wind_speed_10m ?? "--"} km/h</div>
          </div>
          <div style={{ background: "#1e293b", padding: "12px", borderRadius: "8px" }}>
            <div style={{ fontSize: "12px", color: "#94a3b8" }}>Cloud Cover</div>
            <div style={{ fontSize: "24px", fontWeight: 700 }}>{currentWeather?.cloud_cover ?? "--"} %</div>
          </div>
        </div>
      </div>

      {/* Campus Energy Summary */}
      <div style={cardStyle}>
        <h3 style={{ margin: "0 0 6px", fontSize: "16px" }}>Campus Energy Summary</h3>
        <div style={{ fontSize: "12px", color: "#94a3b8", marginBottom: "14px" }}>
          Grid draw = incomers only; load feeders sit downstream and are excluded to avoid double counting.
        </div>
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(170px, 1fr))", gap: "12px" }}>
          {[
            { title: "Total Demand", value: "1,265 kWh", sub: "↑ 29.6 kW now" },
            { title: "Grid Draw", value: "815 kWh", sub: "↑ 29.6 kW now" },
            { title: "Solar Generation", value: "450 kWh", sub: "↑ 0.0 kW now" },
            { title: "Solar Share", value: "35.6 %", sub: "Today's mix" },
            { title: "Tariff Saving", value: "₹ 2,187", sub: "Estimated today" },
          ].map((kpi) => (
            <div key={kpi.title} style={{ background: "#1e293b", padding: "14px", borderRadius: "8px", border: "1px solid #334155" }}>
              <div style={{ fontSize: "12px", color: "#94a3b8" }}>{kpi.title}</div>
              <div style={{ fontSize: "22px", fontWeight: 700, margin: "6px 0" }}>{kpi.value}</div>
              <div style={{ fontSize: "11px", color: "#34d399" }}>{kpi.sub}</div>
            </div>
          ))}
        </div>
      </div>

      {/* Feeder Health at a Glance */}
      <div style={cardStyle}>
        <h3 style={{ margin: "0 0 12px", fontSize: "16px" }}>Feeder Health at a Glance</h3>
        {voltageAlerts.map((alert) => (
          <div
            key={alert.source}
            style={{
              display: "flex",
              alignItems: "center",
              gap: "8px",
              background: "rgba(153, 27, 27, 0.35)",
              border: "1px solid #991b1b",
              color: "#fca5a5",
              padding: "10px 14px",
              borderRadius: "8px",
              fontSize: "13px",
              marginBottom: "14px",
            }}
          >
            <AlertTriangle size={16} />
            <strong>{alert.label}</strong> — Voltage {Math.round(alert.v)} V outside 374–457 V
          </div>
        ))}

        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(200px, 1fr))", gap: "12px" }}>
          {FEEDER_SNAPSHOT.map((f) => {
            const isAlert = f.v < 374 || f.v > 457;
            return (
              <div key={f.source} style={{ background: "#1e293b", padding: "14px", borderRadius: "8px", border: "1px solid #334155" }}>
                <div style={{ display: "flex", alignItems: "center", gap: "8px", fontSize: "12px", color: "#cbd5e1" }}>
                  <span style={{ width: "9px", height: "9px", borderRadius: "50%", background: isAlert ? "#ef4444" : "#22c55e" }} />
                  {f.label}
                </div>
                <div style={{ fontSize: "22px", fontWeight: 700, margin: "8px 0 4px" }}>{f.kw.toFixed(2)} kW</div>
                <div style={{ fontSize: "11px", color: "#94a3b8" }}>{f.delta}</div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Real Time Data — All Feeder Network Table */}
      <div style={cardStyle}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "12px", flexWrap: "wrap", gap: "10px" }}>
          <h3 style={{ margin: 0, fontSize: "16px" }}>Real Time Data — All Feeder Network</h3>
          <button
            type="button"
            onClick={() => downloadCsv("NITW_Network_Snapshot.csv", FEEDER_SNAPSHOT)}
            style={{
              display: "inline-flex",
              alignItems: "center",
              gap: "6px",
              background: "#1e293b",
              color: "#38bdf8",
              border: "1px solid #334155",
              padding: "6px 12px",
              borderRadius: "6px",
              fontSize: "12px",
              fontWeight: 600,
              cursor: "pointer",
            }}
          >
            <Download size={14} /> Download network snapshot (CSV)
          </button>
        </div>

        <div style={{ overflowX: "auto" }}>
          <table style={{ width: "100%", borderCollapse: "collapse", fontSize: "13px" }}>
            <thead>
              <tr style={{ borderBottom: "1px solid #334155", color: "#94a3b8", textAlign: "left" }}>
                <th style={{ padding: "10px 8px" }}>Source</th>
                <th style={{ padding: "10px 8px" }}>Role</th>
                <th style={{ padding: "10px 8px" }}>Voltage L-L Avg (V)</th>
                <th style={{ padding: "10px 8px" }}>Current Avg (A)</th>
                <th style={{ padding: "10px 8px" }}>Real Power (kW)</th>
                <th style={{ padding: "10px 8px" }}>Power Factor</th>
                <th style={{ padding: "10px 8px" }}>PF Type</th>
              </tr>
            </thead>
            <tbody>
              {FEEDER_SNAPSHOT.map((row) => {
                const badVoltage = row.v < 374 || row.v > 457;
                return (
                  <tr key={row.source} style={{ borderBottom: "1px solid #1e293b" }}>
                    <td style={{ padding: "10px 8px", fontFamily: "monospace" }}>{row.source}</td>
                    <td style={{ padding: "10px 8px" }}>{row.role}</td>
                    <td
                      style={{
                        padding: "10px 8px",
                        background: badVoltage ? "rgba(239, 68, 68, 0.25)" : "transparent",
                        color: badVoltage ? "#fca5a5" : "#f8fafc",
                        fontWeight: badVoltage ? 700 : 400,
                      }}
                    >
                      {row.v.toFixed(2)}
                    </td>
                    <td style={{ padding: "10px 8px" }}>{row.a.toFixed(2)}</td>
                    <td style={{ padding: "10px 8px" }}>{row.kw.toFixed(2)}</td>
                    <td style={{ padding: "10px 8px" }}>{row.pf.toFixed(2)}</td>
                    <td style={{ padding: "10px 8px" }}>{row.pfType}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        <div style={{ fontSize: "11px", color: "#94a3b8", marginTop: "10px" }}>
          Power factor shown as magnitude; sign convention reported separately as leading/lagging. Red = voltage outside ±10% of 415 V.
        </div>
      </div>
    </div>
  );
}