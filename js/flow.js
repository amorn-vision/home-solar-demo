// Animated energy-flow lines on the 3D house: continuous neon / comet-streak tubes
// (no moving dots). Direction and speed follow signed kW; hidden below MIN_KW.
// Hub: PV → Inverter → Home / Battery / Grid / EV. Battery, grid and EV are bidirectional
// (discharge, import/export, V2H). Soft glow is faked with a wider tube — no bloom pass,
// so a tablet can keep a steady frame rate.
import * as THREE from 'three';
import { CSS2DObject } from 'three/addons/CSS2DRenderer.js';

export const MIN_KW = 0.05;
const COL = { pv: 0xffb300, home: 0x3b8fe0, battery: 0x2fbf71, grid: 0xa08cff, ev: 0xff7a45 };
const N = {
  pv: new THREE.Vector3(8.7, 10.3, 5.4), inv: new THREE.Vector3(16.8, 3.4, 1.8),
  home: new THREE.Vector3(8.0, 3.4, 9.0), battery: new THREE.Vector3(14.5, 0.9, 4.2),
  grid: new THREE.Vector3(19.8, 1.4, 10.0), ev: new THREE.Vector3(16.6, 1.1, 7.0),
};
const V = (x, y, z) => new THREE.Vector3(x, y, z);
const EDGES = {
  pv:      { key: 'pv',      pts: [N.pv, V(12.5, 11.4, 4), V(16.8, 9, 2.4), V(16.8, 5.6, 1.9), N.inv], col: COL.pv },
  home:    { key: 'home',    pts: [N.inv, V(15.5, 4.6, 4.2), V(12.5, 4.8, 8.2), N.home], col: COL.home },
  battery: { key: 'battery', pts: [N.inv, V(16.2, 2.2, 3.0), N.battery], col: COL.battery },
  grid:    { key: 'grid',    pts: [N.grid, V(20.2, 2.6, 6.6), V(18.8, 3.6, 3.4), N.inv], col: COL.grid },
  ev:      { key: 'ev',      pts: [N.inv, V(17.6, 3.0, 4.2), V(17.0, 2.0, 6.0), N.ev], col: COL.ev },
};
const LBL_T = { pv: 0.3, home: 0.62, battery: 0.6, grid: 0.42, ev: 0.7 };
const TUBULAR = 64, RADIAL = 6; // enough for a smooth ribbon; cheap on a tablet

const VERT = /* glsl */`
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;
// uv.x = along the path (0–1), uv.y = around the tube. Comet streaks race along x.
const FRAG = /* glsl */`
  uniform vec3 uColor;
  uniform float uPhase;
  uniform float uDir;
  uniform float uCount;
  uniform float uSoft;
  uniform float uOpacity;
  varying vec2 vUv;
  void main() {
    float p = fract(vUv.x * uCount - uPhase * uDir);
    float tail = mix(0.78, 0.88, uSoft);
    float body = pow(max(1.0 - p / tail, 0.0), 1.15);
    float head = 1.0 - smoothstep(0.0, mix(0.08, 0.18, uSoft), p);
    float comet = max(body, head);
    float base = mix(0.28, 0.08, uSoft);
    vec3 col = mix(uColor, vec3(1.0), mix(0.12, 0.0, uSoft) + comet * mix(0.65, 0.25, uSoft));
    float alpha = clamp(base + comet * mix(0.95, 0.8, uSoft), 0.0, 1.0) * uOpacity;
    gl_FragColor = vec4(col, alpha);
  }
`;

function flowMat(color, soft) {
  return new THREE.ShaderMaterial({
    uniforms: {
      uColor: { value: new THREE.Color(color) },
      uPhase: { value: 0 },
      uDir: { value: 1 },
      uCount: { value: 4 },
      uSoft: { value: soft ? 1 : 0 },
      uOpacity: { value: soft ? 0.32 : 1.0 },
    },
    vertexShader: VERT,
    fragmentShader: FRAG,
    transparent: true,
    depthTest: false,
    depthWrite: false,
    fog: false,
    toneMapped: false,
    side: THREE.DoubleSide,
    blending: soft ? THREE.AdditiveBlending : THREE.NormalBlending,
  });
}

export function createFlow(scene) {
  const group = new THREE.Group(); group.renderOrder = 50; scene.add(group);
  const edges = {};
  for (const [k, e] of Object.entries(EDGES)) {
    const curve = new THREE.CatmullRomCurve3(e.pts, false, 'catmullrom', 0.35), len = curve.getLength();
    const underMat = new THREE.MeshBasicMaterial({ color: 0x141414, transparent: true, opacity: 0.4, depthTest: false, depthWrite: false, fog: false, toneMapped: false, side: THREE.DoubleSide });
    const under = new THREE.Mesh(new THREE.BufferGeometry(), underMat);
    const glow = new THREE.Mesh(new THREE.BufferGeometry(), flowMat(e.col, true));
    const core = new THREE.Mesh(new THREE.BufferGeometry(), flowMat(e.col, false));
    for (const m of [under, glow, core]) { m.renderOrder = 50; m.frustumCulled = false; m.visible = false; }
    core.renderOrder = 51;
    const d = document.createElement('div'); d.className = 'flow-lbl'; d.style.setProperty('--c', '#' + e.col.toString(16).padStart(6, '0'));
    const lbl = new CSS2DObject(d); lbl.position.copy(curve.getPoint(LBL_T[k] ?? 0.5)).add(V(0, 0.9, 0)); lbl.visible = false;
    group.add(under, glow, core, lbl);
    edges[k] = { curve, len, under, glow, core, lbl, d, kw: 0, phase: Math.random(), rad: 0, bucket: -1, count: Math.max(2, Math.round(len / 5.2)) };
  }
  const invD = document.createElement('div'); invD.className = 'scene-lbl inv'; invD.innerHTML = '<i style="background:#7dd3fc"></i><span class="n">INVERTER</span>';
  const invL = new CSS2DObject(invD); invL.position.copy(N.inv).add(V(0, 1.2, 0)); group.add(invL);
  const node = new THREE.Mesh(new THREE.SphereGeometry(0.28, 16, 12), new THREE.MeshBasicMaterial({ color: 0x7dd3fc, depthTest: false, transparent: true, opacity: 0.95, toneMapped: false }));
  node.position.copy(N.inv); node.renderOrder = 52; group.add(node);

  const radOf = kw => 0.022 + 0.008 * Math.min(Math.sqrt(kw), 3.2); // thin neon; kW only nudges thickness
  const speedOf = kw => 1.5 + 1.15 * Math.min(kw, 10); // metres / second along the path

  function build(e, rad) {
    e.under.geometry.dispose(); e.glow.geometry.dispose(); e.core.geometry.dispose();
    e.under.geometry = new THREE.TubeGeometry(e.curve, TUBULAR, rad * 1.18, RADIAL, false);
    e.glow.geometry  = new THREE.TubeGeometry(e.curve, TUBULAR, rad * 1.75, RADIAL, false);
    e.core.geometry  = new THREE.TubeGeometry(e.curve, TUBULAR, rad * 0.48, RADIAL, false);
  }

  function set(p) {
    const ev = p.ev ?? 0;
    const vals = { pv: p.pv, home: p.home, battery: p.battery, grid: p.grid, ev };
    for (const [k, e] of Object.entries(edges)) {
      const v = vals[k] ?? 0; e.kw = v; const a = Math.abs(v), on = a >= MIN_KW;
      e.under.visible = e.glow.visible = e.core.visible = e.lbl.visible = on;
      if (!on) continue;
      e.rad = radOf(a);
      const b = Math.round(e.rad * 50);
      if (b !== e.bucket) { e.bucket = b; build(e, e.rad); }
      const dir = v >= 0 ? 1 : -1;
      e.core.material.uniforms.uDir.value = dir;
      e.glow.material.uniforms.uDir.value = dir;
      e.core.material.uniforms.uCount.value = e.count;
      e.glow.material.uniforms.uCount.value = Math.max(2, e.count - 1);
      e.d.dataset.dir = dir > 0 ? 'fwd' : 'rev';
    }
    edges.battery.d.dataset.tag = p.battery > 0 ? 'ชาร์จ' : 'จ่าย';
    edges.grid.d.dataset.tag = p.grid > 0 ? 'ซื้อ' : 'ขาย';
    edges.ev.d.dataset.tag = ev >= 0 ? 'ชาร์จรถ' : 'EV→บ้าน';
    edges.pv.d.dataset.tag = ''; edges.home.d.dataset.tag = '';
    for (const e of Object.values(edges)) if (e.lbl.visible) e.d.textContent = (e.d.dataset.tag ? e.d.dataset.tag + ' ' : '') + Math.abs(e.kw).toFixed(2) + ' kW';
  }
  function tick(dt) {
    for (const e of Object.values(edges)) {
      if (!e.core.visible) continue;
      const a = Math.abs(e.kw);
      e.phase = (e.phase + speedOf(a) * dt / e.len) % 1; if (e.phase < 0) e.phase += 1;
      e.core.material.uniforms.uPhase.value = e.phase * e.count;
      e.glow.material.uniforms.uPhase.value = e.phase * Math.max(2, e.count - 1);
    }
  }
  const active = () => Object.values(edges).some(e => e.core.visible);
  return { set, tick, active, group, edges };
}
