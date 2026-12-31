import React from "react";
import { Download } from "lucide-react";
import { NETWORK_NODES } from "../data/networkData";

const SLD_IMAGE_PATH = "/NITW_Distribution_Network.png";
const PDS_FILE_PATH = "/NITW_Campus_PDS.pdf";

export default function SldInspector({ selectedId, onSelect }) {
  const activeNode = NETWORK_NODES[selectedId] || NETWORK_NODES.Substation_6;

  return (
      <div style={{ display: "grid", gridTemplateColumns: "minmax(0, 1fr) 320px", gap: "16px", height: "100%" }}>
      <div
        style={{
          background: "#0f172a",
          borderRadius: "10px",
          padding: "16px",
          border: "1px solid #1e293b",
          display: "flex",
          flexDirection: "column",
          overflow: "auto",
        }}
      >
        <div
          style={{
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
            gap: "12px",
            flexWrap: "wrap",
            marginBottom: "12px",
          }}
        >
          <div>
            <h3 style={{ margin: 0, fontSize: "15px", color: "#f8fafc" }}>NITW 11 kV Single-Line Distribution Network</h3>
            <span style={{ fontSize: "12px", color: "#94a3b8" }}>Click a substation block to download its SLD</span>
          </div>

          <div style={{ display: "flex", gap: "8px", alignItems: "center" }}>
            <a
              href={SLD_IMAGE_PATH}
              download="NITW_Distribution_Network.png"
              style={{
                display: "inline-flex",
                alignItems: "center",
                gap: "6px",
                background: "#1e293b",
                color: "#38bdf8",
                padding: "6px 12px",
                borderRadius: "6px",
                fontSize: "12px",
                textDecoration: "none",
                border: "1px solid #334155",
                fontWeight: 600,
              }}
            >
              <Download size={14} />
              Download Overview Image
            </a>

            <a
              href={PDS_FILE_PATH}
              download="NITW_Campus_PDS.pdf"
              style={{
                display: "inline-flex",
                alignItems: "center",
                gap: "6px",
                background: "#0284c7",
                color: "#ffffff",
                padding: "6px 12px",
                borderRadius: "6px",
                fontSize: "12px",
                textDecoration: "none",
                border: "1px solid #0284c7",
                fontWeight: 600,
              }}
            >
              <Download size={14} />
              Download PDS of NITW Campus
            </a>
          </div>
        </div>

        <div style={{ position: "relative", width: "100%", maxWidth: "980px", margin: "auto" }}>
          <img
            src={SLD_IMAGE_PATH}
            alt="NITW Distribution Network SLD"
            style={{ width: "100%", height: "auto", display: "block", borderRadius: "6px" }}
          />
          {Object.values(NETWORK_NODES).map((node) => {
            const isSelected = node.id === selectedId;
            return (
              <button
                key={node.id}
                type="button"
                onClick={() => onSelect(node.id)}
                title={`Select ${node.label}`}
                style={{
                  position: "absolute",
                  left: `${node.box.x}%`,
                  top: `${node.box.y}%`,
                  width: `${node.box.w}%`,
                  height: `${node.box.h}%`,
                  background: isSelected ? "rgba(56, 189, 248, 0.25)" : "transparent",
                  border: isSelected ? "2px solid #38bdf8" : "1px dashed rgba(148, 163, 184, 0.45)",
                  borderRadius: "4px",
                  cursor: "pointer",
                }}
              />
            );
          })}
        </div>
      </div>

      <div
        style={{
          background: "#0f172a",
          borderRadius: "10px",
          padding: "20px",
          border: "1px solid #1e293b",
          color: "#f8fafc",
          display: "flex",
          flexDirection: "column",
          justifyContent: "flex-start",
          gap: "16px",
        }}
      >
        <div>
          <div style={{ fontSize: "11px", color: "#38bdf8", textTransform: "uppercase", letterSpacing: "0.06em" }}>
            Selected Node
          </div>
          <h2 style={{ margin: "6px 0 0", fontSize: "20px" }}>{activeNode.label}</h2>
        </div>

        <div
          style={{
            background: "#1e293b",
            padding: "16px",
            borderRadius: "8px",
            border: "1px solid #334155",
            display: "flex",
            flexDirection: "column",
            gap: "12px",
          }}
        >
          <div style={{ fontSize: "13px", color: "#cbd5e1" }}>
            Single-Line Diagram for <strong>{activeNode.label}</strong>
          </div>
          <a
            href={activeNode.sldFile}
            download
            style={{
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              gap: "8px",
              background: "#0284c7",
              color: "#ffffff",
              padding: "10px 14px",
              borderRadius: "6px",
              fontSize: "13px",
              fontWeight: 600,
              textDecoration: "none",
            }}
          >
            <Download size={16} />
            Download {activeNode.label} SLD
          </a>
        </div>
      </div>
    </div>
  );
}
