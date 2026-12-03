// Animated energy-flow lines on the 3D house: thin neon / comet-streak tubes
// on straight orthogonal (right-angle) runs that meet at the SigenStor inverter.
// Direction and speed follow signed kW; hidden below MIN_KW.
// Hub: PV → Inverter → Home / Battery / Grid / EV. Battery, grid and EV are bidirectional
// (discharge, import/export, V2H). Soft glow is faked with a wider tube — no bloom pass.
import * as THREE from 'three';
import { CSS2DObject } from 'three/addons/CSS2DRenderer.js';

export const MIN_KW = 0.05;
const COL = { pv: 0xffb300, home: 0x3b8fe0, battery: 0x2fbf71, grid: 0xa08cff, ev: 0xff7a45 };
const V = (x, y, z) => new THREE.Vector3(x, y, z);
const LBL_T = { pv: 0.35, home: 0.55, battery: 0.45, grid: 0.45, ev: 0.55 };
const TUBULAR = 96, RADIAL = 6, FILLET = 0.07;

const VERT = /* glsl */`
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;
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

function worldOf(root, local) {
  const p = local.clone();
  root.updateMatrixWorld(true);
  return root.localToWorld(p);
}

/** Axis-aligned waypoints, one axis at a time. */
function axisSteps(from, to, order = 'xzy') {
  const pts = [from.clone()];
  let cur = from.clone();
  for (const ax of order) {
    if (Math.abs(to[ax] - cur[ax]) < 1e-4) continue;
    cur = cur.clone(); cur[ax] = to[ax];
    pts.push(cur);
  }
  return pts;
}

function joinOrtho(stages, order = 'xzy') {
  const pts = [];
  for (let i = 0; i < stages.length - 1; i++) {
    const step = axisSteps(stages[i], stages[i + 1], order);
    if (pts.length) step.shift();
    pts.push(...step);
  }
  return pts;
}

/** Piecewise-linear path with a tight fillet at each corner so TubeGeometry stays stable. */
function orthoCurve(pts, fillet = FILLET) {
  const clean = [];
  for (const p of pts) {
    if (!clean.length || clean[clean.length - 1].distanceTo(p) > 1e-4) clean.push(p.clone());
  }
  const path = new THREE.CurvePath();
  if (clean.length < 2) return path;
  if (clean.length === 2) { path.add(new THREE.LineCurve3(clean[0], clean[1])); return path; }
  const cut = (a, b, r) => a.clone().add(b.clone().sub(a).normalize().multiplyScalar(Math.min(r, a.distanceTo(b) * 0.45)));
  let prev = clean[0];
  for (let i = 1; i < clean.length - 1; i++) {
    const b = clean[i], c = clean[i + 1];
    const r = Math.min(fillet, b.distanceTo(prev) * 0.45, b.distanceTo(c) * 0.45);
    const p1 = cut(b, prev, r), p2 = cut(b, c, r);
    if (prev.distanceTo(p1) > 1e-4) path.add(new THREE.LineCurve3(prev, p1));
    path.add(new THREE.QuadraticBezierCurve3(p1, b, p2));
    prev = p2;
  }
  const last = clean[clean.length - 1];
  if (prev.distanceTo(last) > 1e-4) path.add(new THREE.LineCurve3(prev, last));
  return path;
}

function layout(house) {
  const stor = house?.ev?.sigenstor;
  const root = stor?.root;
  const A = stor?.anchors || {};
  const inv = root && A.inverter ? worldOf(root, A.inverter) : V(14.65, 0.72, 6.8);
  const bats = (A.batteries || []).map(b => worldOf(root, b));
  const bat = bats[0] || V(inv.x, inv.y - 0.35, inv.z);
  const evdc = root && A.evdc ? worldOf(root, A.evdc) : V(inv.x, inv.y - 0.19, inv.z);
  const holder = root && A.holder ? worldOf(root, A.holder) : evdc.clone();

  let pv = V(8.7, 10.3, 5.4);
  if (house?.solar) {
    house.solar.updateMatrixWorld(true);
    const b = new THREE.Box3().setFromObject(house.solar);
    if (isFinite(b.max.y)) { b.getCenter(pv); pv.y = b.max.y + 0.35; }
  }
  const home = V(8.0, 3.2, 7.2);
  const grid = V(20.0, 1.35, 10.2);

  // Stack front faces +X; a little in front of the inverter face is the wiring hub.
  const hub = V(inv.x + 0.10, inv.y, inv.z);
  const leftZ = hub.z + 0.14, rightZ = hub.z - 0.14;

  return {
    inv, hub,
    routes: {
      pv:      { col: COL.pv,      pts: joinOrtho([pv, V(hub.x, pv.y, hub.z), hub], 'xzy') },
      home:    { col: COL.home,    pts: joinOrtho([hub, V(home.x, hub.y, hub.z), V(home.x, hub.y, home.z), home], 'xyz') },
      grid:    { col: COL.grid,    pts: joinOrtho([grid, V(grid.x, hub.y, grid.z), V(grid.x, hub.y, hub.z), hub], 'xyz') },
      battery: { col: COL.battery, pts: joinOrtho([hub, V(hub.x, hub.y, leftZ), V(hub.x, bat.y, leftZ), V(bat.x + 0.08, bat.y, leftZ), V(bat.x + 0.08, bat.y, bat.z)], 'xyz') },
      ev:      { col: COL.ev,      pts: joinOrtho([hub, V(hub.x, hub.y, rightZ), V(hub.x, evdc.y, rightZ), V(evdc.x + 0.08, evdc.y, rightZ), evdc, holder], 'xyz') },
    },
  };
}

export function createFlow(scene, house) {
  const group = new THREE.Group(); group.renderOrder = 50; scene.add(group);
  const { inv, hub, routes } = layout(house);
  const edges = {};
  for (const [k, e] of Object.entries(routes)) {
    const curve = orthoCurve(e.pts), len = Math.max(0.01, curve.getLength());
    const underMat = new THREE.MeshBasicMaterial({ color: 0x141414, transparent: true, opacity: 0.4, depthTest: false, depthWrite: false, fog: false, toneMapped: false, side: THREE.DoubleSide });
    const under = new THREE.Mesh(new THREE.BufferGeometry(), underMat);
    const glow = new THREE.Mesh(new THREE.BufferGeometry(), flowMat(e.col, true));
    const core = new THREE.Mesh(new THREE.BufferGeometry(), flowMat(e.col, false));
    for (const m of [under, glow, core]) { m.renderOrder = 50; m.frustumCulled = false; m.visible = false; }
    core.renderOrder = 51;
    const d = document.createElement('div'); d.className = 'flow-lbl'; d.style.setProperty('--c', '#' + e.col.toString(16).padStart(6, '0'));
    const lbl = new CSS2DObject(d);
    try { lbl.position.copy(curve.getPointAt(LBL_T[k] ?? 0.5)).add(V(0, 0.35, 0)); }
    catch { lbl.position.copy(hub).add(V(0, 0.4, 0)); }
    lbl.visible = false;
    group.add(under, glow, core, lbl);
    edges[k] = { curve, len, under, glow, core, lbl, d, kw: 0, phase: Math.random(), rad: 0, bucket: -1, count: Math.max(2, Math.round(len / 5.2)) };
  }
  const invD = document.createElement('div'); invD.className = 'scene-lbl inv'; invD.innerHTML = '<i style="background:#7dd3fc"></i><span class="n">SigenStor</span>';
  const invL = new CSS2DObject(invD); invL.position.copy(inv).add(V(0.15, 0.28, 0)); group.add(invL);
  const node = new THREE.Mesh(
    new THREE.SphereGeometry(0.07, 14, 10),
    new THREE.MeshBasicMaterial({ color: 0x7dd3fc, depthTest: false, transparent: true, opacity: 0.95, toneMapped: false }),
  );
  node.position.copy(hub); node.renderOrder = 52; group.add(node);

  const radOf = kw => 0.022 + 0.008 * Math.min(Math.sqrt(kw), 3.2);
  const speedOf = kw => 1.5 + 1.15 * Math.min(kw, 10);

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
      if (!on) { e.d.textContent = ''; e.d.dataset.tag = ''; continue; }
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
    edges.battery.d.dataset.tag = p.battery > 0 ? 'ชาร์จไฟ' : 'จ่ายไฟ';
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
