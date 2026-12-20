import React, { useEffect, useState, useMemo } from "react";
import { MapContainer, TileLayer, GeoJSON, LayersControl } from "react-leaflet";
import L from "leaflet";
import * as toGeoJSON from "@tmcw/togeojson";
import "leaflet/dist/leaflet.css";

const KML_FILE_PATH = "/campus.kml";

const createPinIcon = (bgColor) =>
  new L.DivIcon({
    className: "",
    html: `<div style="
      width:24px;height:24px;background:${bgColor};border:2px solid #ffffff;
      border-radius:50%;display:flex;align-items:center;justify-content:center;
      color:#ffffff;font-size:13px;font-weight:700;box-shadow:0 2px 6px rgba(0,0,0,0.65);
    ">⚡</div>`,
    iconSize: [24, 24],
    iconAnchor: [12, 12],
  });

const tgnpdclIcon = createPinIcon("#ef4444");
const substationIcon = createPinIcon("#0ea5e9");

const poleIcon = new L.DivIcon({
  className: "",
  html: `<div style="width:10px;height:10px;background:#22c55e;border:1.5px solid #ffffff;border-radius:50%;box-shadow:0 0 4px rgba(0,0,0,0.7);"></div>`,
  iconSize: [10, 10],
  iconAnchor: [5, 5],
});

export default function CampusMap({ onSelect }) {
  const [kmlGeoJson, setKmlGeoJson] = useState(null);
  const [kmlError, setKmlError] = useState("");

  useEffect(() => {
    fetch(KML_FILE_PATH)
      .then((res) => {
        if (!res.ok) throw new Error(`KML not found at ${KML_FILE_PATH}`);
        return res.text();
      })
      .then((kmlText) => {
        if (kmlText.trim().toLowerCase().startsWith("<!doctype html")) {
          throw new Error(`File not found: ${KML_FILE_PATH}`);
        }
        const dom = new DOMParser().parseFromString(kmlText, "text/xml");
        setKmlGeoJson(toGeoJSON.kml(dom));
      })
      .catch((err) => setKmlError(err.message));
  }, []);

  const layers = useMemo(() => {
    if (!kmlGeoJson?.features) return null;

    const boundaries = [];
    const feeders = [];
    const substations = [];
    const poles = [];

    kmlGeoJson.features.forEach((f) => {
      const type = f.geometry?.type;
      const name = (f.properties?.name || "").toLowerCase();

      if (type === "Polygon" || type === "MultiPolygon") {
        boundaries.push(f);
      } else if (type === "LineString" || type === "MultiLineString") {
        feeders.push(f);
      } else if (type === "Point") {
        if (name.includes("substation") || name.includes("tgnpdcl") || name.includes("ss")) {
          substations.push(f);
        } else {
          poles.push(f);
        }
      }
    });

    return {
      boundaries: { type: "FeatureCollection", features: boundaries },
      feeders: { type: "FeatureCollection", features: feeders },
      substations: { type: "FeatureCollection", features: substations },
      poles: { type: "FeatureCollection", features: poles },
    };
  }, [kmlGeoJson]);

  return (
    <div style={{ position: "relative", height: "100%", borderRadius: "10px", overflow: "hidden", border: "1px solid #1e293b" }}>
      {kmlError && (
        <div
          style={{
            position: "absolute",
            top: "12px",
            left: "56px",
            zIndex: 1000,
            background: "rgba(15, 23, 42, 0.92)",
            color: "#fbbf24",
            padding: "8px 12px",
            borderRadius: "6px",
            fontSize: "12px",
            border: "1px solid #78350f",
          }}
        >
          {kmlError}
        </div>
      )}

      <MapContainer center={[17.9838, 79.5318]} zoom={16} style={{ height: "100%", width: "100%" }}>
        <LayersControl position="topright" collapsed={false}>
          <LayersControl.BaseLayer checked name="Satellite (Clean)">
            <TileLayer
              url="https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}"
              attribution="Tiles &copy; Esri"
            />
          </LayersControl.BaseLayer>

          <LayersControl.BaseLayer name="OpenStreetMap">
            <TileLayer
              url="https://tile.openstreetmap.org/{z}/{x}/{y}.png"
              attribution="&copy; OpenStreetMap contributors"
            />
          </LayersControl.BaseLayer>

          {layers && (
            <>
              <LayersControl.Overlay checked name="Campus Boundaries & Zones">
                <GeoJSON
                  data={layers.boundaries}
                  style={{ color: "#22d3ee", weight: 2, fillColor: "#06b6d4", fillOpacity: 0.08 }}
                />
              </LayersControl.Overlay>

              <LayersControl.Overlay checked name="11kV Feeders & Underground Cables">
                <GeoJSON
                  data={layers.feeders}
                  style={(feature) => {
                    const name = (feature.properties?.name || "").toLowerCase();
                    const isUnderground = name.includes("ug") || name.includes("u/g") || name.includes("underground");
                    return {
                      color: isUnderground ? "#f59e0b" : "#ef4444",
                      weight: 3.5,
                      dashArray: isUnderground ? "6, 6" : null,
                      opacity: 0.95,
                    };
                  }}
                />
              </LayersControl.Overlay>

              <LayersControl.Overlay checked name="Substations">
                <GeoJSON
                  data={layers.substations}
                  pointToLayer={(feature, latlng) => {
                    const name = feature.properties?.name || "Substation";
                    const isIncomer = name.toLowerCase().includes("tgnpdcl");
                    const marker = L.marker(latlng, { icon: isIncomer ? tgnpdclIcon : substationIcon });
                    marker.bindTooltip(name, { permanent: true, direction: "right", offset: [12, 0] });
                    if (onSelect) {
                      marker.on("click", () => onSelect(name.replace(/\s+/g, "_")));
                    }
                    return marker;
                  }}
                />
              </LayersControl.Overlay>

              <LayersControl.Overlay checked name="Pole Structures">
                <GeoJSON
                  data={layers.poles}
                  pointToLayer={(feature, latlng) => {
                    const marker = L.marker(latlng, { icon: poleIcon });
                    if (feature.properties?.name) {
                      marker.bindTooltip(feature.properties.name, { permanent: false, direction: "top" });
                    }
                    return marker;
                  }}
                />
              </LayersControl.Overlay>
            </>
          )}
        </LayersControl>
      </MapContainer>
    </div>
  );
}