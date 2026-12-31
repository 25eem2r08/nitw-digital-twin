import React, { useEffect, useState } from "react";
import {
  ResponsiveContainer,
  LineChart,
  Line,
  BarChart,
  Bar,
  ComposedChart,
  Area,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
  Legend,
} from "recharts";
import { TrendingUp, Zap, Sun, ClipboardList, Download, CloudSun, Thermometer, CloudRain, Clock, UploadCloud } from "lucide-react";
import DataUpload from "./DataUpload";

const NITW_LAT = 17.9838;
const NITW_LON = 79.5318;

const HOURLY_24H_DATA = [
  { hour: "00:00", predLoad: 45, actLoad: 43, predSolar: 0, actSolar: 0 },
  { hour: "01:00", predLoad: 42, actLoad: 41, predSolar: 0, actSolar: 0 },
  { hour: "02:00", predLoad: 40, actLoad: 39, predSolar: 0, actSolar: 0 },
  { hour: "03:00", predLoad: 38, actLoad: 38, predSolar: 0, actSolar: 0 },
  { hour: "04:00", predLoad: 41, actLoad: 42, predSolar: 0, actSolar: 0 },
  { hour: "05:00", predLoad: 55, actLoad: 53, predSolar: 2, actSolar: 1 },
  { hour: "06:00", predLoad: 78, actLoad: 75, predSolar: 8, actSolar: 7 },
  { hour: "07:00", predLoad: 110, actLoad: 108, predSolar: 18, actSolar: 16 },
  { hour: "08:00", predLoad: 135, actLoad: 132, predSolar: 28, actSolar: 26 },
  { hour: "09:00", predLoad: 140, actLoad: 138, predSolar: 34, actSolar: 33 },
  { hour: "10:00", predLoad: 138, actLoad: 136, predSolar: 38, actSolar: 37 },
  { hour: "11:00", predLoad: 142, actLoad: 141, predSolar: 36, actSolar: 34 },
  { hour: "12:00", predLoad: 145, actLoad: 143, predSolar: 32, actSolar: 30 },
  { hour: "13:00", predLoad: 145, actLoad: 142, predSolar: 25, actSolar: 23 },
  { hour: "14:00", predLoad: 132, actLoad: 130, predSolar: 15, actSolar: 14 },
  { hour: "15:00", predLoad: 124, actLoad: 122, predSolar: 6, actSolar: 5 },
  { hour: "16:00", predLoad: 118, actLoad: null, predSolar: 1, actSolar: null },
  { hour: "17:00", predLoad: 100, actLoad: null, predSolar: 0, actSolar: null },
  { hour: "18:00", predLoad: 88, actLoad: null, predSolar: 0, actSolar: null },
  { hour: "19:00", predLoad: 75, actLoad: null, predSolar: 0, actSolar: null },
  { hour: "20:00", predLoad: 68, actLoad: null, predSolar: 0, actSolar: null },
  { hour: "21:00", predLoad: 61, actLoad: null, predSolar: 0, actSolar: null },
  { hour: "22:00", predLoad: 55, actLoad: null, predSolar: 0, actSolar: null },
  { hour: "23:00", predLoad: 51, actLoad: null, predSolar: 0, actSolar: null },
];

const OUTLOOK_7D_DATA = [
  { day: "Mon", peakLoad: 148, peakSolar: 39 },
  { day: "Tue", peakLoad: 152, peakSolar: 41 },
  { day: "Wed", peakLoad: 145, peakSolar: 37 },
  { day: "Thu", peakLoad: 150, peakSolar: 40 },
  { day: "Fri", peakLoad: 146, peakSolar: 38 },
  { day: "Sat", peakLoad: 128, peakSolar: 42 },
  { day: "Sun", peakLoad: 121, peakSolar: 41 },
];

const downloadCsv = (filename, rows) => {
  if (!rows.length) return;
  const headers = Object.keys(rows[0]);
  const csv = [
    headers.join(","),
    ...rows.map((r) => headers.map((h) => r[h] ?? "").join(",")),
  ].join("\n");
  const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
};

export default function ForecastingView() {
  const [activeSubTab, setActiveSubTab] = useState("power");
  const [horizon, setHorizon] = useState("24h");
  const [weatherChartTab, setWeatherChartTab] = useState("solar");
  const [weather, setWeather] = useState(null);
  const [now, setNow] = useState(new Date());

  useEffect(() => {
    const timer = setInterval(() => setNow(new Date()), 1000);
    return () => clearInterval(timer);
  }, []);

  useEffect(() => {
    // Request 8 days so we have Today + 7 full days starting from Tomorrow
    const url =
      `https://api.open-meteo.com/v1/forecast?latitude=${NITW_LAT}&longitude=${NITW_LON}` +
      `&hourly=shortwave_radiation,direct_radiation,diffuse_radiation,cloud_cover,temperature_2m,relative_humidity_2m,precipitation,wind_speed_10m` +
      `&daily=temperature_2m_max,temperature_2m_min,sunrise,sunset,precipitation_probability_max,precipitation_sum,shortwave_radiation_sum` +
      `&timezone=Asia%2FKolkata&forecast_days=8`;

    fetch(url)
      .then((res) => res.json())
      .then((data) => {
        const currentDate = new Date();
        const istParts = new Intl.DateTimeFormat("en-CA", {
          timeZone: "Asia/Kolkata",
          year: "numeric",
          month: "2-digit",
          day: "2-digit",
          hour: "2-digit",
          hour12: false,
        }).formatToParts(currentDate);

        const getPart = (type) => istParts.find((p) => p.type === type)?.value;
        const todayStr = `${getPart("year")}-${getPart("month")}-${getPart("day")}`;
        const currentHour = parseInt(getPart("hour"), 10);

        const allHourly = (data.hourly?.time || []).map((t, i) => {
          const [datePart, timePart] = t.split("T");
          const hourNum = parseInt(timePart.slice(0, 2), 10);
          return {
            date: datePart,
            hourNum,
            hourLabel: timePart,
            time: t.slice(5, 16).replace("T", " "),
            ghi: data.hourly.shortwave_radiation[i],
            direct: data.hourly.direct_radiation[i],
            diffuse: data.hourly.diffuse_radiation[i],
            cloud: data.hourly.cloud_cover[i],
            temp: data.hourly.temperature_2m[i],
            humidity: data.hourly.relative_humidity_2m[i],
            rain: data.hourly.precipitation[i],
            wind: data.hourly.wind_speed_10m[i],
          };
        });

        // Today: from the next hour through 23:00 (midnight)
        const todayRemaining = allHourly.filter(
          (h) => h.date === todayStr && h.hourNum > currentHour
        );

        // Next 7 days: strictly starting from tomorrow 00:00 (168 hours)
        const next7DaysHourly = allHourly.filter((h) => h.date > todayStr);

        // Daily cards: skip index 0 (today), take next 7 days starting tomorrow
        const dailyFromTomorrow = (data.daily?.time || []).slice(1, 8).map((d, idx) => {
          const i = idx + 1;
          return {
            date: d,
            dayLabel: new Date(`${d}T00:00:00`).toLocaleDateString("en-IN", {
              weekday: "short",
              day: "numeric",
              month: "short",
            }),
            max: Math.round(data.daily.temperature_2m_max[i]),
            min: Math.round(data.daily.temperature_2m_min[i]),
            solarKwh: ((data.daily.shortwave_radiation_sum[i] || 0) / 3.6).toFixed(2),
            rainProb: data.daily.precipitation_probability_max[i] ?? 0,
            rainMm: (data.daily.precipitation_sum[i] ?? 0).toFixed(1),
            sunrise: (data.daily.sunrise[i] || "").slice(11, 16),
            sunset: (data.daily.sunset[i] || "").slice(11, 16),
          };
        });

        setWeather({
          todayRemaining,
          next7DaysHourly,
          dailyFromTomorrow,
        });
      })
      .catch(() => {});
  }, []);

  const cardStyle = {
    background: "#0f172a",
    border: "1px solid #1e293b",
    borderRadius: "10px",
    padding: "18px",
  };

  return (
    <div
      style={{
        height: "100%",
        overflowY: "auto",
        color: "#f8fafc",
        display: "flex",
        flexDirection: "column",
        gap: "18px",
        paddingRight: "6px",
      }}
    >
      {/* Header, Live IST Clock & Sub-Tab Switcher */}
      <div style={cardStyle}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: "12px", marginBottom: "10px" }}>
          <div style={{ display: "flex", alignItems: "center", gap: "10px" }}>
            <TrendingUp size={24} color="#38bdf8" />
            <h2 style={{ margin: 0, fontSize: "22px" }}>Real Power Demand & Generation Forecasting</h2>
          </div>

          <div style={{ display: "flex", gap: "8px", flexWrap: "wrap" }}>
            <button
              type="button"
              onClick={() => setActiveSubTab("power")}
              style={{
                display: "inline-flex",
                alignItems: "center",
                gap: "6px",
                padding: "8px 14px",
                borderRadius: "6px",
                border: "none",
                background: activeSubTab === "power" ? "#0284c7" : "#1e293b",
                color: "#f8fafc",
                fontSize: "13px",
                fontWeight: 600,
                cursor: "pointer",
              }}
            >
              <Zap size={15} /> Power Forecast
            </button>
            <button
              type="button"
              onClick={() => setActiveSubTab("weather")}
              style={{
                display: "inline-flex",
                alignItems: "center",
                gap: "6px",
                padding: "8px 14px",
                borderRadius: "6px",
                border: "none",
                background: activeSubTab === "weather" ? "#0284c7" : "#1e293b",
                color: "#f8fafc",
                fontSize: "13px",
                fontWeight: 600,
                cursor: "pointer",
              }}
            >
              <CloudSun size={15} /> Weather & Irradiance
            </button>
            <button
              type="button"
              onClick={() => setActiveSubTab("upload")}
              style={{
                display: "inline-flex",
                alignItems: "center",
                gap: "6px",
                padding: "8px 14px",
                borderRadius: "6px",
                border: "none",
                background: activeSubTab === "upload" ? "#0284c7" : "#1e293b",
                color: "#f8fafc",
                fontSize: "13px",
                fontWeight: 600,
                cursor: "pointer",
              }}
            >
              <UploadCloud size={15} /> Daily Data Upload
            </button>
          </div>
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

        {/* Horizon Radio Selector (Power sub-tab only) */}
        {activeSubTab === "power" && (
          <div style={{ borderTop: "1px solid #1e293b", marginTop: "14px", paddingTop: "14px" }}>
            <div style={{ fontSize: "13px", fontWeight: 600, color: "#cbd5e1", marginBottom: "10px" }}>
              Select Forecast Horizon:
            </div>
            <div style={{ display: "flex", gap: "20px", flexWrap: "wrap" }}>
              <label style={{ display: "inline-flex", alignItems: "center", gap: "8px", cursor: "pointer", fontSize: "14px" }}>
                <input
                  type="radio"
                  name="horizon"
                  checked={horizon === "24h"}
                  onChange={() => setHorizon("24h")}
                  style={{ accentColor: "#ef4444" }}
                />
                24-Hour Predicted vs Actual Real Power
              </label>
              <label style={{ display: "inline-flex", alignItems: "center", gap: "8px", cursor: "pointer", fontSize: "14px" }}>
                <input
                  type="radio"
                  name="horizon"
                  checked={horizon === "7d"}
                  onChange={() => setHorizon("7d")}
                  style={{ accentColor: "#ef4444" }}
                />
                7-Day Peak Real Power Outlook
              </label>
            </div>
          </div>
        )}
      </div>

      {activeSubTab === "upload" ? (
        <DataUpload />
      ) : activeSubTab === "power" ? (
        horizon === "24h" ? (
          <>
            {/* 4 KPI Cards */}
            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(200px, 1fr))", gap: "14px" }}>
              {[
                { title: "Predicted Peak Real Power", value: "145.00 kW", badge: "↑ At 13:00 IST", good: true },
                { title: "Actual Peak Real Power", value: "143.00 kW", badge: "↓ -1.38% Variance", good: false },
                { title: "Predicted Peak Solar Power", value: "38.00 kW", badge: "↑ At 10:00 IST", good: true },
                { title: "Forecast Accuracy", value: "96.4%", badge: "↑ High Precision", good: true },
              ].map((kpi) => (
                <div key={kpi.title} style={cardStyle}>
                  <div style={{ fontSize: "12px", color: "#94a3b8", marginBottom: "8px" }}>{kpi.title}</div>
                  <div style={{ fontSize: "26px", fontWeight: 700, marginBottom: "10px" }}>{kpi.value}</div>
                  <span
                    style={{
                      display: "inline-block",
                      padding: "3px 10px",
                      borderRadius: "999px",
                      fontSize: "11px",
                      fontWeight: 600,
                      background: kpi.good ? "rgba(16, 185, 129, 0.16)" : "rgba(239, 68, 68, 0.18)",
                      color: kpi.good ? "#34d399" : "#f87171",
                    }}
                  >
                    {kpi.badge}
                  </span>
                </div>
              ))}
            </div>

            {/* Chart 1: 24-Hour Load Feeder Real Power */}
            <div style={cardStyle}>
              <div style={{ display: "flex", alignItems: "center", gap: "8px", marginBottom: "14px" }}>
                <Zap size={18} color="#f59e0b" />
                <h3 style={{ margin: 0, fontSize: "16px" }}>24-Hour Load Feeder Real Power: Predicted vs Actual (kW)</h3>
              </div>
              <ResponsiveContainer width="100%" height={280}>
                <LineChart data={HOURLY_24H_DATA}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" />
                  <XAxis dataKey="hour" stroke="#94a3b8" fontSize={11} />
                  <YAxis stroke="#94a3b8" fontSize={11} domain={[0, 180]} />
                  <Tooltip contentStyle={{ background: "#0f172a", border: "1px solid #334155", fontSize: "12px" }} />
                  <Legend />
                  <Line type="monotone" dataKey="actLoad" name="Actual Real Power (kW)" stroke="#7dd3fc" strokeWidth={2.5} dot={false} />
                  <Line type="monotone" dataKey="predLoad" name="Predicted Real Power (kW)" stroke="#0284c7" strokeWidth={2.5} dot={false} />
                </LineChart>
              </ResponsiveContainer>
            </div>

            {/* Chart 2: 24-Hour Solar Real Power */}
            <div style={cardStyle}>
              <div style={{ display: "flex", alignItems: "center", gap: "8px", marginBottom: "14px" }}>
                <Sun size={18} color="#fbbf24" />
                <h3 style={{ margin: 0, fontSize: "16px" }}>24-Hour Solar Real Power: Predicted vs Actual (kW)</h3>
              </div>
              <ResponsiveContainer width="100%" height={280}>
                <LineChart data={HOURLY_24H_DATA}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" />
                  <XAxis dataKey="hour" stroke="#94a3b8" fontSize={11} />
                  <YAxis stroke="#94a3b8" fontSize={11} domain={[0, 45]} />
                  <Tooltip contentStyle={{ background: "#0f172a", border: "1px solid #334155", fontSize: "12px" }} />
                  <Legend />
                  <Line type="monotone" dataKey="actSolar" name="Actual Solar Power (kW)" stroke="#7dd3fc" strokeWidth={2.5} dot={false} />
                  <Line type="monotone" dataKey="predSolar" name="Predicted Solar Power (kW)" stroke="#0284c7" strokeWidth={2.5} dot={false} />
                </LineChart>
              </ResponsiveContainer>
            </div>

            {/* 24-Hour Real Power Comparison Table */}
            <div style={cardStyle}>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "12px", flexWrap: "wrap", gap: "10px" }}>
                <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
                  <ClipboardList size={18} color="#38bdf8" />
                  <h3 style={{ margin: 0, fontSize: "16px" }}>24-Hour Real Power Comparison Table (kW)</h3>
                </div>
                <button
                  type="button"
                  onClick={() => downloadCsv("NITW_24h_Forecast_Comparison.csv", HOURLY_24H_DATA)}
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
                  <Download size={14} /> Download Table (CSV)
                </button>
              </div>

              <div style={{ overflowX: "auto", maxHeight: "340px", overflowY: "auto" }}>
                <table style={{ width: "100%", borderCollapse: "collapse", fontSize: "13px" }}>
                  <thead>
                    <tr style={{ borderBottom: "1px solid #334155", color: "#94a3b8", textAlign: "right" }}>
                      <th style={{ padding: "10px 12px", textAlign: "left" }}>Hour</th>
                      <th style={{ padding: "10px 12px" }}>Predicted Load Power (kW)</th>
                      <th style={{ padding: "10px 12px" }}>Actual Load Power (kW)</th>
                      <th style={{ padding: "10px 12px" }}>Predicted Solar Power (kW)</th>
                      <th style={{ padding: "10px 12px" }}>Actual Solar Power (kW)</th>
                    </tr>
                  </thead>
                  <tbody>
                    {HOURLY_24H_DATA.map((row) => (
                      <tr key={row.hour} style={{ borderBottom: "1px solid #1e293b", textAlign: "right" }}>
                        <td style={{ padding: "10px 12px", textAlign: "left", fontFamily: "monospace" }}>{row.hour}</td>
                        <td style={{ padding: "10px 12px" }}>{row.predLoad}</td>
                        <td style={{ padding: "10px 12px", color: row.actLoad === null ? "#64748b" : "#f8fafc" }}>
                          {row.actLoad ?? "—"}
                        </td>
                        <td style={{ padding: "10px 12px" }}>{row.predSolar}</td>
                        <td style={{ padding: "10px 12px", color: row.actSolar === null ? "#64748b" : "#f8fafc" }}>
                          {row.actSolar ?? "—"}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </>
        ) : (
          /* 7-Day Peak Real Power Outlook */
          <div style={cardStyle}>
            <h3 style={{ margin: "0 0 14px", fontSize: "16px" }}>7-Day Peak Real Power Outlook (kW)</h3>
            <ResponsiveContainer width="100%" height={340}>
              <BarChart data={OUTLOOK_7D_DATA}>
                <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" />
                <XAxis dataKey="day" stroke="#94a3b8" fontSize={12} />
                <YAxis stroke="#94a3b8" fontSize={12} />
                <Tooltip contentStyle={{ background: "#0f172a", border: "1px solid #334155", fontSize: "12px" }} />
                <Legend />
                <Bar dataKey="peakLoad" name="Predicted Peak Load (kW)" fill="#0284c7" radius={[4, 4, 0, 0]} />
                <Bar dataKey="peakSolar" name="Predicted Peak Solar (kW)" fill="#34d399" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        )
      ) : (
        /* Weather & Irradiance Sub-Tab */
        <>
          {/* Section 1: Today — Next Hour till Midnight */}
          <div style={cardStyle}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "14px", flexWrap: "wrap", gap: "10px" }}>
              <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
                <Clock size={18} color="#38bdf8" />
                <h3 style={{ margin: 0, fontSize: "16px" }}>Today&apos;s Remaining Forecast (Next Hour till Midnight)</h3>
              </div>
              <button
                type="button"
                onClick={() => downloadCsv("NITW_Weather_Today_Remaining.csv", weather?.todayRemaining || [])}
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
                <Download size={14} /> Download Today (CSV)
              </button>
            </div>

            {weather?.todayRemaining?.length ? (
              <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(150px, 1fr))", gap: "10px" }}>
                {weather.todayRemaining.map((h) => (
                  <div key={h.time} style={{ background: "#1e293b", padding: "12px", borderRadius: "8px", border: "1px solid #334155" }}>
                    <div style={{ fontSize: "13px", fontWeight: 700, color: "#38bdf8", marginBottom: "6px" }}>
                      {h.hourLabel} IST
                    </div>
                    <div style={{ fontSize: "20px", fontWeight: 700, marginBottom: "6px" }}>{h.temp}°C</div>
                    <div style={{ fontSize: "11px", color: "#94a3b8", lineHeight: 1.7 }}>
                      <div>☀️ GHI: {h.ghi} W/m²</div>
                      <div>☁️ Cloud: {h.cloud}%</div>
                      <div>💧 Humidity: {h.humidity}%</div>
                      <div>💨 Wind: {h.wind} km/h</div>
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <div style={{ fontSize: "13px", color: "#94a3b8" }}>
                No remaining hours left today—see the 7-day forecast starting tomorrow below.
              </div>
            )}
          </div>

          {/* Section 2: Next 7 Days — Starting Tomorrow */}
          <div style={cardStyle}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "14px", flexWrap: "wrap", gap: "10px" }}>
              <h3 style={{ margin: 0, fontSize: "16px" }}>Next 7 Days Weather & Irradiance Forecast (Starting Tomorrow)</h3>
              <button
                type="button"
                onClick={() => downloadCsv("NITW_Weather_Next7Days_FromTomorrow.csv", weather?.next7DaysHourly || [])}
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
                <Download size={14} /> Download 7-Day Hourly (CSV)
              </button>
            </div>

            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(170px, 1fr))", gap: "12px", marginBottom: "18px" }}>
              {(weather?.dailyFromTomorrow || []).map((day, idx) => (
                <div key={day.date} style={{ background: "#1e293b", padding: "12px", borderRadius: "8px", border: "1px solid #334155" }}>
                  <div style={{ fontSize: "12px", fontWeight: 600, color: "#cbd5e1", marginBottom: "6px" }}>
                    {idx === 0 ? `Tomorrow · ${day.dayLabel}` : day.dayLabel}
                  </div>
                  <div style={{ fontSize: "20px", fontWeight: 700, marginBottom: "6px" }}>
                    {day.max}° / {day.min}°C
                  </div>
                  <div style={{ fontSize: "11px", color: "#94a3b8", lineHeight: 1.7 }}>
                    <div>☀️ {day.solarKwh} kWh/m² solar</div>
                    <div>🌧️ {day.rainProb}% · {day.rainMm} mm</div>
                    <div>🌅 {day.sunrise} – {day.sunset}</div>
                  </div>
                </div>
              ))}
            </div>

            <div style={{ display: "flex", gap: "8px", marginBottom: "12px", flexWrap: "wrap" }}>
              {[
                { id: "solar", label: "Solar & cloud", icon: <Sun size={14} /> },
                { id: "temp", label: "Temperature & humidity", icon: <Thermometer size={14} /> },
                { id: "rain", label: "Rain & wind", icon: <CloudRain size={14} /> },
              ].map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setWeatherChartTab(t.id)}
                  style={{
                    display: "inline-flex",
                    alignItems: "center",
                    gap: "6px",
                    padding: "6px 12px",
                    borderRadius: "6px",
                    border: "none",
                    background: weatherChartTab === t.id ? "#0284c7" : "#1e293b",
                    color: "#f8fafc",
                    fontSize: "12px",
                    fontWeight: 600,
                    cursor: "pointer",
                  }}
                >
                  {t.icon} {t.label}
                </button>
              ))}
            </div>

            <ResponsiveContainer width="100%" height={320}>
              <ComposedChart data={weather?.next7DaysHourly || []}>
                <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" />
                <XAxis dataKey="time" stroke="#94a3b8" fontSize={11} minTickGap={45} />
                <YAxis yAxisId="left" stroke="#94a3b8" fontSize={11} />
                <YAxis yAxisId="right" orientation="right" stroke="#64748b" fontSize={11} />
                <Tooltip contentStyle={{ background: "#0f172a", border: "1px solid #334155", fontSize: "12px" }} />
                <Legend />
                {weatherChartTab === "solar" && (
                  <>
                    <Area yAxisId="right" type="monotone" dataKey="cloud" name="Cloud cover (%)" fill="#475569" stroke="none" fillOpacity={0.25} />
                    <Line yAxisId="left" type="monotone" dataKey="ghi" name="Global (GHI W/m²)" stroke="#f59e0b" dot={false} strokeWidth={2} />
                    <Line yAxisId="left" type="monotone" dataKey="direct" name="Direct (W/m²)" stroke="#ea580c" dot={false} strokeWidth={2} />
                    <Line yAxisId="left" type="monotone" dataKey="diffuse" name="Diffuse (W/m²)" stroke="#60a5fa" dot={false} strokeWidth={2} />
                  </>
                )}
                {weatherChartTab === "temp" && (
                  <>
                    <Line yAxisId="left" type="monotone" dataKey="temp" name="Temperature (°C)" stroke="#f97316" dot={false} strokeWidth={2} />
                    <Line yAxisId="right" type="monotone" dataKey="humidity" name="Humidity (%)" stroke="#38bdf8" dot={false} strokeWidth={2} />
                  </>
                )}
                {weatherChartTab === "rain" && (
                  <>
                    <Area yAxisId="left" type="monotone" dataKey="rain" name="Precipitation (mm)" fill="#38bdf8" stroke="#0284c7" fillOpacity={0.3} />
                    <Line yAxisId="right" type="monotone" dataKey="wind" name="Wind (km/h)" stroke="#a78bfa" dot={false} strokeWidth={2} />
                  </>
                )}
              </ComposedChart>
            </ResponsiveContainer>
          </div>
        </>
      )}
    </div>
  );
}
