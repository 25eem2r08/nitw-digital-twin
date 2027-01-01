import React, { useEffect, useRef, useState } from "react";
import * as THREE from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";

// Standalone 3D models of the six substations (exported from Blender to public/models/SSn.glb).
// Every part carries its Blender custom properties in userData (asset, display_name, rating, make, note ...)
// and a "layer" (the Blender collection it came from), used for the layer switches.
export const SUBSTATIONS = ["SS1", "SS2", "SS3", "SS4", "SS5", "SS6"];

const HIDDEN_KEYS = new Set(["layer", "name"]);
const PRETTY = {
  display_name: "Name", asset: "Type", rating: "Rating", rating_kva: "Rating (kVA)", make: "Make", model: "Model",
  panel: "Panel", feeds: "Feeds", fed_from: "Fed from", "fed from": "Fed from", serves: "Serves", note: "Note",
  details: "Details", serial_no: "Serial no.", mfg_date: "Mfg. date", short: "Tag",
};

function isInsideHidden(o, layer) {
  // parts that hide the interior: roof slabs / parapets, and the plain building block some files still have
  return layer === "Roof" || /^SS\d$/.test(o.name);
}

export default function SubstationView({ selected = "SS1", onSelect }) {
  const containerRef = useRef(null);
  const ctxRef = useRef(null);                // { scene, camera, controls, root, meshes }
  const [layers, setLayers] = useState([]);   // [{ name, visible }]
  const [inside, setInside] = useState(false);
  const [status, setStatus] = useState("");
  const [info, setInfo] = useState(null);

  // renderer, camera and controls: created once
  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const renderer = new THREE.WebGLRenderer({ antialias: true });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.setSize(el.clientWidth, el.clientHeight);
    el.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0xdfe6ee);
    scene.add(new THREE.HemisphereLight(0xffffff, 0x8a8170, 2.4));
    const sun = new THREE.DirectionalLight(0xffffff, 1.8);
    sun.position.set(-30, 60, 40);
    scene.add(sun);

    const camera = new THREE.PerspectiveCamera(45, el.clientWidth / el.clientHeight, 0.05, 2000);
    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.maxPolarAngle = Math.PI * 0.495;
    ctxRef.current = { renderer, scene, camera, controls, root: null, meshes: [], picked: null };

    const ray = new THREE.Raycaster();
    const mouse = new THREE.Vector2();
    let downAt = null;
    const onDown = (e) => { downAt = [e.clientX, e.clientY]; };
    const onUp = (e) => {
      const ctx = ctxRef.current;
      if (!ctx || !downAt || Math.hypot(e.clientX - downAt[0], e.clientY - downAt[1]) > 4) return;
      const r = renderer.domElement.getBoundingClientRect();
      mouse.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
      ray.setFromCamera(mouse, camera);
      const hits = ray.intersectObjects(ctx.meshes.filter((m) => m.visible), false);
      // nearest part that carries information (plain merged parts such as louvres pass the click to the part behind)
      const informative = (h) => Object.keys(h.object.userData || {}).some((k) => !HIDDEN_KEYS.has(k));
      const hit = hits.length ? hits.find((h) => informative(h) && h.distance - hits[0].distance < 0.35) : null;
      if (ctx.picked) { ctx.picked.material.emissive?.setHex(0x000000); ctx.picked = null; }
      if (!hit) { setInfo(null); return; }
      const o = hit.object;
      o.material = o.material.clone();           // highlight only this part
      o.material.emissive?.setHex(0x1d4ed8);
      ctx.picked = o;
      const u = o.userData || {};
      const rows = Object.entries(u)
        .filter(([k, v]) => !HIDDEN_KEYS.has(k) && (typeof v === "string" || typeof v === "number") && v !== "")
        .map(([k, v]) => [PRETTY[k] || k.replace(/_/g, " "), String(v)]);
      setInfo({ title: u.display_name || u.short || o.name.replace(/_/g, " "), layer: u.layer, rows });
    };
    renderer.domElement.addEventListener("pointerdown", onDown);
    renderer.domElement.addEventListener("pointerup", onUp);

    const onResize = () => {
      camera.aspect = el.clientWidth / el.clientHeight;
      camera.updateProjectionMatrix();
      renderer.setSize(el.clientWidth, el.clientHeight);
    };
    const ro = new ResizeObserver(onResize);
    ro.observe(el);

    renderer.setAnimationLoop(() => {
      controls.update();
      renderer.render(scene, camera);
    });
    return () => {
      renderer.setAnimationLoop(null);
      ro.disconnect();
      renderer.domElement.removeEventListener("pointerdown", onDown);
      renderer.domElement.removeEventListener("pointerup", onUp);
      controls.dispose();
      renderer.dispose();
      el.innerHTML = "";
      ctxRef.current = null;
    };
  }, []);

  // load the chosen substation
  useEffect(() => {
    const ctx = ctxRef.current;
    if (!ctx) return;
    let cancelled = false;
    setStatus(`Loading ${selected}…`);
    setInfo(null);
    setInside(false);
    if (ctx.root) {
      ctx.scene.remove(ctx.root);
      ctx.root.traverse((o) => {
        if (o.isMesh) { o.geometry.dispose(); (Array.isArray(o.material) ? o.material : [o.material]).forEach((m) => m.dispose()); }
      });
      ctx.root = null; ctx.meshes = []; ctx.picked = null;
    }
    new GLTFLoader().load(
      `/models/${selected}.glb`,
      (gltf) => {
        if (cancelled || !ctxRef.current) return;
        const root = gltf.scene;
        const meshes = [];
        const names = new Set();
        root.traverse((o) => {
          if (!o.isMesh) return;
          if (o.parent && o.parent !== root) o.userData = { ...o.parent.userData, ...o.userData };   // multi-material parts
          meshes.push(o);
          names.add(o.userData.layer || "Building");
        });
        ctx.scene.add(root);
        ctx.root = root; ctx.meshes = meshes;
        setLayers([...names].sort().map((n) => ({ name: n, visible: true })));

        const box = new THREE.Box3().setFromObject(root);
        const size = box.getSize(new THREE.Vector3());
        const c = box.getCenter(new THREE.Vector3());
        const r = Math.max(size.x, size.z);
        ctx.camera.position.set(c.x - r * 0.55, c.y + r * 0.6, c.z + r * 0.75);
        ctx.controls.target.set(c.x, box.min.y + 1.2, c.z);
        ctx.controls.update();
        setStatus("Drag to rotate · right-drag to pan · scroll to zoom · click any panel, transformer or DG for details");
      },
      undefined,
      (err) => setStatus(`Could not load /models/${selected}.glb – ${err.message || err}`)
    );
    return () => { cancelled = true; };
  }, [selected]);

  // apply layer switches and the inside view
  useEffect(() => {
    const ctx = ctxRef.current;
    if (!ctx) return;
    const vis = Object.fromEntries(layers.map((l) => [l.name, l.visible]));
    ctx.meshes.forEach((o) => {
      const lay = o.userData.layer || "Building";
      o.visible = (vis[lay] ?? true) && !(inside && isInsideHidden(o, lay));
    });
  }, [layers, inside]);

  const toggleLayer = (name) => setLayers((ls) => ls.map((l) => (l.name === name ? { ...l, visible: !l.visible } : l)));

  const card = { background: "rgba(255,255,255,0.95)", color: "#0f172a", borderRadius: 8, padding: "10px 14px",
                 fontSize: 13, boxShadow: "0 2px 8px rgba(0,0,0,0.2)", zIndex: 10, position: "absolute" };
  return (
    <div style={{ position: "relative", width: "100%", height: "100%", borderRadius: 10, overflow: "hidden", border: "1px solid #1e293b" }}>
      <div ref={containerRef} style={{ position: "absolute", inset: 0 }} />

      <div style={{ ...card, top: 12, left: 12, width: 230, maxHeight: "calc(100% - 70px)", overflowY: "auto" }}>
        <h3 style={{ margin: "0 0 8px", fontSize: 14, color: "#0f172a" }}>Substation 3D models</h3>
        <div style={{ display: "flex", flexWrap: "wrap", gap: 6, marginBottom: 10 }}>
          {SUBSTATIONS.map((s) => (
            <button key={s} type="button" onClick={() => onSelect && onSelect(s)}
              style={{ padding: "5px 9px", borderRadius: 5, border: "none", cursor: "pointer", fontWeight: 600, fontSize: 12,
                       background: s === selected ? "#0284c7" : "#e2e8f0", color: s === selected ? "#fff" : "#0f172a" }}>
              {s}
            </button>
          ))}
        </div>
        <label style={{ display: "block", margin: "4px 0 8px", cursor: "pointer", fontWeight: 600 }}>
          <input type="checkbox" checked={inside} onChange={(e) => setInside(e.target.checked)} /> Inside view (hide roof)
        </label>
        <div style={{ fontSize: 12, color: "#64748b", margin: "6px 0 4px" }}>Layers</div>
        {layers.map((l) => (
          <label key={l.name} style={{ display: "block", margin: "2px 0", cursor: "pointer", fontSize: 12 }}>
            <input type="checkbox" checked={l.visible} onChange={() => toggleLayer(l.name)} /> {l.name}
          </label>
        ))}
      </div>

      {info && (
        <div style={{ ...card, top: 12, right: 12, width: 280, maxHeight: "calc(100% - 70px)", overflowY: "auto" }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "start", gap: 8 }}>
            <h3 style={{ margin: "0 0 6px", fontSize: 14, color: "#0f172a" }}>{info.title}</h3>
            <button type="button" onClick={() => setInfo(null)} style={{ border: "none", background: "none", cursor: "pointer", fontSize: 16 }}>×</button>
          </div>
          {info.layer && <div style={{ fontSize: 11, color: "#64748b", marginBottom: 6 }}>{selected} · {info.layer}</div>}
          <table style={{ width: "100%", borderCollapse: "collapse" }}>
            <tbody>
              {info.rows.map(([k, v]) => (
                <tr key={k}>
                  <td style={{ padding: "3px 4px", borderBottom: "1px solid #e2e8f0", color: "#64748b", whiteSpace: "nowrap", verticalAlign: "top" }}>{k}</td>
                  <td style={{ padding: "3px 4px", borderBottom: "1px solid #e2e8f0" }}>{v}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <div style={{ position: "absolute", bottom: 12, left: 12, fontSize: 12, color: "#334155", background: "rgba(255,255,255,0.85)",
                    padding: "4px 10px", borderRadius: 4, zIndex: 10 }}>
        {status}
      </div>
    </div>
  );
}
