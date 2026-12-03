// Animated energy-flow lines on the 3D house, driven by real power values + directions.
// Hub: PV → Inverter → Home / Battery / Grid / EV charger. Battery, grid and EV are bidirectional
// (battery discharge, grid import/export, EV discharge = V2H). Lines hide below MIN_KW.
import * as THREE from 'three';
import { CSS2DObject } from 'three/addons/CSS2DRenderer.js';

export const MIN_KW = 0.05;
const COL = { pv: 0xffb300, home: 0x3b8fe0, battery: 0x2fbf71, grid: 0xa08cff, ev: 0xff7a45 };
// node positions in house space (metres): PV = roof, INV = inverter/battery wall (indicative), others = existing label anchors
const N = {
  pv: new THREE.Vector3(8.7, 10.3, 5.4), inv: new THREE.Vector3(16.8, 3.4, 1.8),
  home: new THREE.Vector3(8.0, 3.4, 9.0), battery: new THREE.Vector3(14.5, 0.9, 4.2),
  grid: new THREE.Vector3(19.8, 1.4, 10.0), ev: new THREE.Vector3(16.6, 1.1, 7.0),
};
const V = (x, y, z) => new THREE.Vector3(x, y, z);
// each edge is drawn from `a` to `b`; positive value = a→b
const EDGES = {
  pv:      { key: 'pv',      pts: [N.pv, V(12.5, 11.4, 4), V(16.8, 9, 2.4), V(16.8, 5.6, 1.9), N.inv], col: COL.pv },
  home:    { key: 'home',    pts: [N.inv, V(15.5, 4.6, 4.2), V(12.5, 4.8, 8.2), N.home], col: COL.home },
  battery: { key: 'battery', pts: [N.inv, V(16.2, 2.2, 3.0), N.battery], col: COL.battery },
  grid:    { key: 'grid',    pts: [N.grid, V(20.2, 2.6, 6.6), V(18.8, 3.6, 3.4), N.inv], col: COL.grid },
  ev:      { key: 'ev',      pts: [N.inv, V(17.6, 3.0, 4.2), V(17.0, 2.0, 6.0), N.ev], col: COL.ev },
};
const LBL_T = { pv: 0.3, home: 0.62, battery: 0.6, grid: 0.42, ev: 0.7 };
const PER = 14, SPACING = 0.9;

export function createFlow(scene) {
  const group = new THREE.Group(); group.renderOrder = 50; scene.add(group);
  const sph = new THREE.SphereGeometry(1, 10, 8);
  const edges = {};
  for (const [k, e] of Object.entries(EDGES)) {
    const curve = new THREE.CatmullRomCurve3(e.pts, false, 'catmullrom', 0.35), len = curve.getLength();
    const mat = new THREE.MeshBasicMaterial({ color: e.col, transparent: true, opacity: 0.95, depthTest: false, depthWrite: false, fog: false });
    const inst = new THREE.InstancedMesh(sph, mat, PER); inst.renderOrder = 51; inst.frustumCulled = false; inst.visible = false;
    const lineMat = new THREE.MeshBasicMaterial({ color: e.col, transparent: true, opacity: 0.45, depthTest: false, depthWrite: false, fog: false });
    const line = new THREE.Mesh(new THREE.BufferGeometry(), lineMat); line.renderOrder = 50; line.frustumCulled = false; line.visible = false;
    const d = document.createElement('div'); d.className = 'flow-lbl'; d.style.setProperty('--c', '#' + e.col.toString(16).padStart(6, '0'));
    const lbl = new CSS2DObject(d); lbl.position.copy(curve.getPoint(LBL_T[k] ?? 0.5)).add(V(0, 0.9, 0)); lbl.visible = false;
    group.add(inst, line, lbl);
    edges[k] = { curve, len, inst, line, lbl, d, kw: 0, phase: Math.random(), rad: 0, bucket: -1 };
  }
  // inverter marker
  const invD = document.createElement('div'); invD.className = 'scene-lbl inv'; invD.innerHTML = '<i style="background:#7dd3fc"></i><span class="n">INVERTER</span>';
  const invL = new CSS2DObject(invD); invL.position.copy(N.inv).add(V(0, 1.2, 0)); group.add(invL);
  const node = new THREE.Mesh(new THREE.SphereGeometry(0.34, 16, 12), new THREE.MeshBasicMaterial({ color: 0x7dd3fc, depthTest: false, transparent: true, opacity: 0.95 }));
  node.position.copy(N.inv); node.renderOrder = 52; group.add(node);
  const dummy = new THREE.Object3D();
  const radOf = kw => 0.15 + 0.09 * Math.min(Math.sqrt(kw), 3.6);          // particle radius (thickness) by kW
  const speedOf = kw => 1.6 + 1.1 * Math.min(kw, 10);                      // m/s along the line by kW

  /** f = signed kW per edge: pv→inv, inv→home, inv→battery(+charge), grid→inv(+import)… see set() mapping */
  function set(p) {
    const ev = p.ev ?? 0;
    const vals = { pv: p.pv, home: p.home, battery: p.battery, grid: p.grid, ev }; // edge orientation: pv→inv · inv→home · inv→battery(+charge) · grid→inv(+import) · inv→ev(+charge)
    for (const [k, e] of Object.entries(edges)) {
      const v = vals[k] ?? 0; e.kw = v; const a = Math.abs(v), on = a >= MIN_KW;
      e.inst.visible = on; e.lbl.visible = on; e.line.visible = on;
      if (!on) continue;
      e.rad = radOf(a);
      const b = Math.round(e.rad * 40);
      if (b !== e.bucket) { e.bucket = b; e.line.geometry.dispose(); e.line.geometry = new THREE.TubeGeometry(e.curve, 56, e.rad * 0.55, 6, false); }
      e.d.dataset.dir = v >= 0 ? 'fwd' : 'rev';
    }
    // human-readable direction tags
    edges.battery.d.dataset.tag = p.battery > 0 ? 'ชาร์จ' : 'จ่าย';
    edges.grid.d.dataset.tag = p.grid > 0 ? 'ซื้อ' : 'ขาย';
    edges.ev.d.dataset.tag = ev >= 0 ? 'ชาร์จรถ' : 'EV→บ้าน';
    edges.pv.d.dataset.tag = ''; edges.home.d.dataset.tag = '';
    for (const e of Object.values(edges)) if (e.lbl.visible) e.d.textContent = (e.d.dataset.tag ? e.d.dataset.tag + ' ' : '') + Math.abs(e.kw).toFixed(2) + ' kW';
  }
  function tick(dt) {
    for (const e of Object.values(edges)) {
      if (!e.inst.visible) continue;
      const a = Math.abs(e.kw), dir = e.kw >= 0 ? 1 : -1;
      e.phase = (e.phase + dir * speedOf(a) * dt / e.len) % 1; if (e.phase < 0) e.phase += 1;
      const n = Math.min(PER, Math.max(3, Math.floor(e.len / SPACING)));
      e.inst.count = n;
      for (let i = 0; i < n; i++) {
        const u = (e.phase + i / n) % 1; e.curve.getPointAt(u, dummy.position);
        const pulse = 0.75 + 0.35 * Math.sin(u * Math.PI);
        dummy.scale.setScalar(e.rad * pulse); dummy.updateMatrix(); e.inst.setMatrixAt(i, dummy.matrix);
      }
      e.inst.instanceMatrix.needsUpdate = true;
    }
  }
  const active = () => Object.values(edges).some(e => e.inst.visible);
  return { set, tick, active, group, edges };
}
