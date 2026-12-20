import React, { useState } from "react";
import RealTimeOperations from "./components/RealTimeOperations";
import SldInspector from "./components/SldInspector";
import CampusMap from "./components/CampusMap";
import ForecastingView from "./components/ForecastingView";

export default function App() {
  const [view, setView] = useState("operations");
  const [selectedNode, setSelectedNode] = useState("Substation_6");

  const tabs = [
    { id: "operations", label: "Real-Time Operations" },
    { id: "forecasting", label: "Forecasting Environment" },
    { id: "map", label: "Campus GIS Map" },
    { id: "slds", label: "Substation SLDs" },
    { id: "3d", label: "3D View (Later)" },
  ];

  return (
    <div
      style={{
        width: "100vw",
        height: "100vh",
        display: "flex",
        flexDirection: "column",
        background: "#090d16",
        fontFamily: "Inter, system-ui, sans-serif",
      }}
    >
      <header
        style={{
          height: "58px",
          background: "#0f172a",
          borderBottom: "1px solid #1e293b",
          padding: "0 20px",
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          color: "#f8fafc",
        }}
      >
        <div style={{ fontWeight: 700, fontSize: "16px" }}>
          NITW Campus Digital Twin <span style={{ color: "#38bdf8", fontSize: "12px", fontWeight: 500 }}>| React</span>
        </div>

        <nav style={{ display: "flex", gap: "8px", flexWrap: "wrap" }}>
          {tabs.map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setView(tab.id)}
              style={{
                padding: "7px 14px",
                borderRadius: "6px",
                border: "none",
                background: view === tab.id ? "#0284c7" : "#1e293b",
                color: "#f8fafc",
                fontWeight: 600,
                fontSize: "13px",
                cursor: "pointer",
              }}
            >
              {tab.label}
            </button>
          ))}
        </nav>
      </header>

      <main style={{ flex: 1, padding: "16px", overflow: "hidden" }}>
        {view === "operations" && <RealTimeOperations />}
        {view === "forecasting" && <ForecastingView />}
        {view === "map" && <CampusMap selectedId={selectedNode} onSelect={setSelectedNode} />}
        {view === "slds" && <SldInspector selectedId={selectedNode} onSelect={setSelectedNode} />}
        {view === "3d" && (
          <div
            style={{
              height: "100%",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              color: "#94a3b8",
              border: "1px dashed #334155",
              borderRadius: "10px",
            }}
          >
            3D Blender / React Three Fiber viewport will plug in here after the 2D dashboard is verified.
          </div>
        )}
      </main>
    </div>
  );
}