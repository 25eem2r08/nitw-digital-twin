import React, { useState } from "react";
import RealTimeOperations from "./components/RealTimeOperations";
import ForecastingView from "./components/ForecastingView";
import CampusMap from "./components/CampusMap";
import SldInspector from "./components/SldInspector";
import Campus3DView from "./components/Campus3DView";
import SubstationView from "./components/SubstationView";

export default function App() {
  const [view, setView] = useState("operations");
  const [selectedNode, setSelectedNode] = useState("Substation_6");
  const [ssModel, setSsModel] = useState("SS1");

  const tabs = [
    { id: "operations", label: "Real-Time Operations" },
    { id: "forecasting", label: "Forecasting Environment" },
    { id: "map", label: "Campus GIS Map" },
    { id: "slds", label: "Substation SLDs" },
    { id: "3d", label: "3D Campus View" },
    { id: "ss3d", label: "Substation 3D Models" },
  ];

  return (
    <div
      style={{
        width: "100%",
        height: "100vh",
        display: "flex",
        flexDirection: "column",
        background: "#090d16",
        fontFamily: "Inter, system-ui, sans-serif",
      }}
    >
      <header
        style={{
          minHeight: "58px",
          flexShrink: 0,
          background: "#0f172a",
          borderBottom: "1px solid #1e293b",
          padding: "10px 20px",
          display: "flex",
          flexWrap: "wrap",
          alignItems: "center",
          justifyContent: "space-between",
          gap: "10px",
          color: "#f8fafc",
        }}
      >
        <div style={{ fontWeight: 700, fontSize: "16px", whiteSpace: "nowrap" }}>
          NITW Campus Digital Twin{" "}
          <span style={{ color: "#38bdf8", fontSize: "12px", fontWeight: 500 }}>
            | React
          </span>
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
                whiteSpace: "nowrap",
              }}
            >
              {tab.label}
            </button>
          ))}
        </nav>
      </header>

      <main style={{ flex: 1, minHeight: 0, minWidth: 0, padding: "16px", overflow: "hidden" }}>
        {view === "operations" && <RealTimeOperations />}
        {view === "forecasting" && <ForecastingView />}
        {view === "map" && (
          <CampusMap selectedId={selectedNode} onSelect={setSelectedNode} />
        )}
        {view === "slds" && (
          <SldInspector selectedId={selectedNode} onSelect={setSelectedNode} />
        )}
        {view === "3d" && (
          <Campus3DView
            onOpenSubstation={(ss) => {
              setSsModel(ss);
              setView("ss3d");
            }}
          />
        )}
        {view === "ss3d" && <SubstationView selected={ssModel} onSelect={setSsModel} />}
      </main>
    </div>
  );
}
