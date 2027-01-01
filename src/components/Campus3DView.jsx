import React, { useEffect, useRef, useState } from "react";
import * as THREE from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import { CSS2DRenderer, CSS2DObject } from "three/examples/jsm/renderers/CSS2DRenderer.js";

// Demo loading values matching campus_3d.py — swap with live meter readings later
const LIVE_DATA = {
  SS1: { kw: 520, capacity_kva: 1000, Feeders: "EED, ERW, Civil" },
  SS2: { kw: 610, capacity_kva: 1000 },
  SS3: { kw: 300, capacity_kva: 750 },
  SS4: { kw: 850, capacity_kva: 1000 },
  SS5: { kw: null, capacity_kva: 500 },
  SS6: { kw: 210, capacity_kva: 500 },
};

function colorFor(d) {
  if (!d || d.kw == null || !d.capacity_kva) return 0x9a9a9a;
  const pct = (100 * d.kw) / (d.capacity_kva * (d.pf || 0.9));
  return pct < 60 ? 0x2e9e4f : pct < 85 ? 0xf0a020 : 0xd63b2f;
}

function pctOf(d) {
  return d && d.kw != null && d.capacity_kva
    ? Math.round((100 * d.kw) / (d.capacity_kva * (d.pf || 0.9)))
    : null;
}

export default function Campus3DView({ onOpenSubstation }) {
  const containerRef = useRef(null);
  const groupsRef = useRef({ build: [], net: [] });
  const labelsRef = useRef([]);

  const [showBuild, setShowBuild] = useState(true);
  const [showNet, setShowNet] = useState(true);
  const [showLabels, setShowLabels] = useState(true);
  const [status, setStatus] = useState("Loading 3D campus model…");
  const [selectedInfo, setSelectedInfo] = useState(null);

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;

    const renderer = new THREE.WebGLRenderer({ antialias: true });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.setSize(el.clientWidth, el.clientHeight);
    el.appendChild(renderer.domElement);

    const labelRenderer = new CSS2DRenderer();
    labelRenderer.setSize(el.clientWidth, el.clientHeight);
    labelRenderer.domElement.style.position = "absolute";
    labelRenderer.domElement.style.top = "0";
    labelRenderer.domElement.style.pointerEvents = "none";
    el.appendChild(labelRenderer.domElement);

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0xdfe6ee);

    const camera = new THREE.PerspectiveCamera(40, el.clientWidth / el.clientHeight, 1, 20000);
    scene.add(new THREE.HemisphereLight(0xffffff, 0x8a8170, 2.2));
    const sun = new THREE.DirectionalLight(0xffffff, 2.0);
    sun.position.set(-400, 900, 500);
    scene.add(sun);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.maxPolarAngle = Math.PI * 0.48;

    const groups = { build: [], net: [] };
    const labels = [];
    const pickable = [];
    groupsRef.current = groups;
    labelsRef.current = labels;

    const buildInfo = (o) => {
      const u = o.userData || {};
      const d = LIVE_DATA[o.name];
      const rows = [];
      const add = (k, v) => {
        if (v !== undefined && v !== "" && v !== null) rows.push([k, v]);
      };

      if (d) {
        add("Load", d.kw != null ? `${Math.round(d.kw)} kW` : "–");
        add("Loading", pctOf(d) != null ? `${pctOf(d)} %` : "–");
        add("Capacity", d.capacity_kva ? `${d.capacity_kva} kVA` : "–");
        Object.entries(d).forEach(([k, v]) => {
          if (!["kw", "capacity_kva", "pf"].includes(k)) add(k, v);
        });
      }
      add("Type", u.asset || u.building_type);
      add("Floors", u.floors);
      add(
        "Height",
        u.height_m != null
          ? `${u.height_m} m${u.height_source === "estimated" ? " (est.)" : ""}`
          : undefined
      );
      add("Footprint", u.footprint_m2 != null ? `${u.footprint_m2} m²` : undefined);
      add("Length", u.length_m != null ? `${u.length_m} m` : undefined);
      add("KML name", u.kml_name);

      const title = /^SS\d+$/.test(o.name)
        ? o.name
        : u.osm_name || o.name.replace(/_/g, " ");
      setSelectedInfo({ title, rows, ss: /^SS\d+$/.test(o.name) ? o.name : null });
    };

    let modelLoaded = false;
    const loader = new GLTFLoader();
    loader.load(
      "/NITW_Campus_Model.glb",
      (gltf) => {
        const root = gltf.scene;
        scene.add(root);

        root.traverse((o) => {
          if (!o.isMesh) return;
          const n = o.name;
          if (n.endsWith("_marker")) {
            o.visible = false;
            return;
          }
          const u = o.userData || {};
          if (
            (u.asset && /pole|line|cable/.test(u.asset)) ||
            /pole|crossarm|platform|conductor|cable/i.test(n)
          ) {
            groups.net.push(o);
          } else if (u.building_type) {
            groups.build.push(o);
          }
          if (u.building_type || u.asset) pickable.push(o);

          if (/^SS\d+$/.test(n)) {
            const d = LIVE_DATA[n];
            o.material = o.material.clone();
            o.material.color.setHex(colorFor(d));

            const div = document.createElement("div");
            div.style.cssText = `
              background: rgba(20,20,20,0.82); color: #fff; padding: 3px 7px;
              border-radius: 4px; font-size: 12px; white-space: nowrap; cursor: pointer;
              border-left: 4px solid #${colorFor(d).toString(16).padStart(6, "0")};
              pointer-events: auto;
            `;
            const p = pctOf(d);
            div.textContent =
              d && d.kw != null
                ? `${n} · ${Math.round(d.kw)} kW${p != null ? ` · ${p}%` : ""}`
                : `${n} · no data`;

            const box = new THREE.Box3().setFromObject(o);
            const c = box.getCenter(new THREE.Vector3());
            div.onclick = () => buildInfo(o);

            const lab = new CSS2DObject(div);
            lab.position.set(c.x, box.max.y + 8, c.z);
            if (labels.some((l) => l.position.distanceTo(lab.position) < 60)) {
              lab.center.set(0.5, -0.9);
            }
            scene.add(lab);
            labels.push(lab);
          }
        });

        const box = new THREE.Box3().setFromObject(root);
        const size = box.getSize(new THREE.Vector3());
        const ctr = box.getCenter(new THREE.Vector3());

        let saved = null;
        try {
          const raw = JSON.parse(sessionStorage.getItem("nitw3d_cam"));
          if (raw && raw.p && (raw.p[0] !== 0 || raw.p[1] !== 0 || raw.p[2] !== 0)) {
            saved = raw;
          }
        } catch {}

        if (saved) {
          camera.position.fromArray(saved.p);
          controls.target.fromArray(saved.t);
        } else {
          camera.position.set(ctr.x + size.x * 0.25, size.x * 0.75, ctr.z + size.z * 0.85);
          controls.target.copy(ctr);
        }
        controls.update();
        modelLoaded = true;
        setStatus("Drag to rotate · right-drag to pan · scroll to zoom · click a building or substation");
      },
      undefined,
      (err) => setStatus(`Could not load model: ${err.message || err}`)
    );

    const ray = new THREE.Raycaster();
    const mouse = new THREE.Vector2();
    let downAt = null;

    const onPointerDown = (e) => {
      downAt = [e.clientX, e.clientY];
    };
    const onPointerUp = (e) => {
      if (!downAt || Math.hypot(e.clientX - downAt[0], e.clientY - downAt[1]) > 4) return;
      const r = renderer.domElement.getBoundingClientRect();
      mouse.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
      ray.setFromCamera(mouse, camera);
      const hit = ray.intersectObjects(pickable.filter((o) => o.visible), false)[0];
      if (!hit) {
        setSelectedInfo(null);
        return;
      }
      buildInfo(hit.object);
    };

    renderer.domElement.addEventListener("pointerdown", onPointerDown);
    renderer.domElement.addEventListener("pointerup", onPointerUp);

    const onResize = () => {
      if (!el) return;
      camera.aspect = el.clientWidth / el.clientHeight;
      camera.updateProjectionMatrix();
      renderer.setSize(el.clientWidth, el.clientHeight);
      labelRenderer.setSize(el.clientWidth, el.clientHeight);
    };
    window.addEventListener("resize", onResize);

    let lastSave = 0;
    renderer.setAnimationLoop((t) => {
      controls.update();
      renderer.render(scene, camera);
      labelRenderer.render(scene, camera);
      if (modelLoaded && t - lastSave > 1000) {
        lastSave = t;
        try {
          sessionStorage.setItem(
            "nitw3d_cam",
            JSON.stringify({ p: camera.position.toArray(), t: controls.target.toArray() })
          );
        } catch {}
      }
    });

    return () => {
      renderer.setAnimationLoop(null);
      window.removeEventListener("resize", onResize);
      renderer.domElement.removeEventListener("pointerdown", onPointerDown);
      renderer.domElement.removeEventListener("pointerup", onPointerUp);
      controls.dispose();
      renderer.dispose();
      el.innerHTML = "";
    };
  }, []);

  useEffect(() => {
    groupsRef.current.build.forEach((o) => (o.visible = showBuild));
  }, [showBuild]);

  useEffect(() => {
    groupsRef.current.net.forEach((o) => (o.visible = showNet));
  }, [showNet]);

  useEffect(() => {
    labelsRef.current.forEach((l) => (l.visible = showLabels));
  }, [showLabels]);

  return (
    <div style={{ position: "relative", width: "100%", height: "100%", borderRadius: "10px", overflow: "hidden", border: "1px solid #1e293b" }}>
      <div ref={containerRef} style={{ position: "absolute", inset: 0 }} />

      {/* Layer Controls & Legend */}
      <div
        style={{
          position: "absolute",
          top: "12px",
          left: "12px",
          background: "rgba(255,255,255,0.94)",
          color: "#0f172a",
          borderRadius: "8px",
          padding: "10px 14px",
          fontSize: "13px",
          boxShadow: "0 2px 8px rgba(0,0,0,0.2)",
          minWidth: "200px",
          zIndex: 10,
        }}
      >
        <h3 style={{ margin: "0 0 8px", fontSize: "14px", color: "#0f172a" }}>NITW campus – 3D</h3>
        <label style={{ display: "block", margin: "3px 0", cursor: "pointer" }}>
          <input type="checkbox" checked={showBuild} onChange={(e) => setShowBuild(e.target.checked)} /> Buildings
        </label>
        <label style={{ display: "block", margin: "3px 0", cursor: "pointer" }}>
          <input type="checkbox" checked={showNet} onChange={(e) => setShowNet(e.target.checked)} /> 11 kV network
        </label>
        <label style={{ display: "block", margin: "3px 0", cursor: "pointer" }}>
          <input type="checkbox" checked={showLabels} onChange={(e) => setShowLabels(e.target.checked)} /> Substation labels
        </label>
        <div style={{ marginTop: "8px", fontSize: "12px", lineHeight: 1.6 }}>
          <div><span style={{ display: "inline-block", width: 11, height: 11, borderRadius: 2, background: "#2e9e4f", marginRight: 6 }} />Loading &lt; 60%</div>
          <div><span style={{ display: "inline-block", width: 11, height: 11, borderRadius: 2, background: "#f0a020", marginRight: 6 }} />60–85%</div>
          <div><span style={{ display: "inline-block", width: 11, height: 11, borderRadius: 2, background: "#d63b2f", marginRight: 6 }} />&gt; 85%</div>
          <div><span style={{ display: "inline-block", width: 11, height: 11, borderRadius: 2, background: "#9a9a9a", marginRight: 6 }} />No data</div>
        </div>
      </div>

      {/* Selected Building / Substation Info Card */}
      {selectedInfo && (
        <div
          style={{
            position: "absolute",
            top: "12px",
            right: "12px",
            background: "rgba(255,255,255,0.96)",
            color: "#0f172a",
            borderRadius: "8px",
            padding: "12px 14px",
            fontSize: "13px",
            boxShadow: "0 2px 8px rgba(0,0,0,0.2)",
            width: "260px",
            zIndex: 10,
          }}
        >
          <h3 style={{ margin: "0 0 8px", fontSize: "14px", color: "#0f172a" }}>{selectedInfo.title}</h3>
          <table style={{ width: "100%", borderCollapse: "collapse" }}>
            <tbody>
              {selectedInfo.rows.map(([k, v]) => (
                <tr key={k}>
                  <td style={{ padding: "3px 4px", borderBottom: "1px solid #e2e8f0", color: "#64748b", whiteSpace: "nowrap" }}>{k}</td>
                  <td style={{ padding: "3px 4px", borderBottom: "1px solid #e2e8f0" }}>{v}</td>
                </tr>
              ))}
            </tbody>
          </table>
          {selectedInfo.ss && onOpenSubstation && (
            <button
              type="button"
              onClick={() => onOpenSubstation(selectedInfo.ss)}
              style={{ marginTop: "10px", width: "100%", padding: "7px", border: "none", borderRadius: "6px",
                       background: "#0284c7", color: "#fff", fontWeight: 600, cursor: "pointer" }}
            >
              Open {selectedInfo.ss} 3D model (inside view)
            </button>
          )}
        </div>
      )}

      {/* Status Hint */}
      <div
        style={{
          position: "absolute",
          bottom: "12px",
          left: "12px",
          fontSize: "12px",
          color: "#334155",
          background: "rgba(255,255,255,0.85)",
          padding: "4px 10px",
          borderRadius: "4px",
          zIndex: 10,
        }}
      >
        {status}
      </div>
    </div>
  );
}