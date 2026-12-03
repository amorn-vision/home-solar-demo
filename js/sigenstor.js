// Procedural Sigenergy SigenStor (classic eagle-eye), metres.
// Silhouette matches reference photo 1: flat horizontal top, a generous
// rounded edge ONLY at the top-left (into the fin column), then a straight
// vertical left side. Top-right is nearly square. Tall slim box.
// Hairline seams, cyan strip, ring LED, text, plinth notch, left holder + cable.
// Configurable: buildSigenStor({ batteries: 1–6, evdc: true|false }).
import * as THREE from 'three';

export const DIM = {
  // Flyer / photo-2 proportions: ~0.70 m wide, 4 equal short bands, short plinth.
  // Body ~0.75 m + plinth ~0.07 m ≈ 0.82 m overall (H/W ≈ 1.17). Each band ≈ 0.27 × width.
  width: 0.658,
  finW: 0.042,
  depth: 0.250,
  ecH: 0.188,
  evdcH: 0.188,
  batH: 0.188,
  baseH: 0.068,
  topLeftR: 0.068,     // generous radius only at the top-left
  topRightR: 0.012,    // nearly square
  botR: 0.008,
  seam: 0.0022,
};

const COL = {
  body: 0xf5f5f3,
  fin: 0xe6e6e4,
  finGap: 0xd2d2d0,
  seam: 0xdededc,
  plinth: 0xefefed,
  dark: 0x1a1a1a,
  led: 0x5ce8ff,
  cable: 0x151515,
};

function mat(color, extra = {}) {
  return new THREE.MeshPhysicalMaterial({
    color, roughness: 0.38, metalness: 0.08, clearcoat: 0.28, clearcoatRoughness: 0.32, ...extra,
  });
}

/** Front silhouette: FLAT top, large radius only at top-left, tiny top-right. */
function envelopeShape(w, h, tl, tr, br) {
  const s = new THREE.Shape();
  const x0 = -w / 2, x1 = w / 2, y0 = -h / 2, y1 = h / 2;
  tl = Math.min(tl, w * 0.35, h * 0.35);
  tr = Math.min(tr, w * 0.12, h * 0.12);
  br = Math.min(br, w * 0.1, h * 0.1);
  // CCW when viewed from +Z so the extruded caps face outward.
  s.moveTo(x0, y0 + br);
  s.lineTo(x0, y1 - tl);
  s.absarc(x0 + tl, y1 - tl, tl, Math.PI, Math.PI / 2, true);
  s.lineTo(x1 - tr, y1); // straight, flat top — no dome
  s.absarc(x1 - tr, y1 - tr, tr, Math.PI / 2, 0, true);
  s.lineTo(x1, y0 + br);
  s.quadraticCurveTo(x1, y0, x1 - br, y0);
  s.lineTo(x0 + br, y0);
  s.quadraticCurveTo(x0, y0, x0, y0 + br);
  return s;
}

function extrudedEnvelope(w, h, d, tl, tr, br) {
  const g = new THREE.ExtrudeGeometry(envelopeShape(w, h, tl, tr, br), {
    depth: d, bevelEnabled: false, curveSegments: 36,
  });
  g.translate(0, 0, -d / 2);
  g.computeVertexNormals();
  return g;
}

/** Left fin-column profile: same top-left radius as the body, then straight down. */
function finShape(totalW, h, finW, tl, br, extraLeft = 0) {
  const trueLeft = -totalW / 2;
  const x0 = trueLeft - extraLeft;
  const x1 = trueLeft + finW;
  const y0 = -h / 2, y1 = h / 2;
  const cx = trueLeft + tl, cy = y1 - tl;
  const Rout = tl + extraLeft;
  const ang = Math.acos(Math.max(-1, Math.min(1, (x1 - cx) / Rout)));
  const s = new THREE.Shape();
  s.moveTo(x0, y0 + br);
  s.lineTo(x0, cy);
  s.absarc(cx, cy, Rout, Math.PI, ang, true);
  s.lineTo(x1, y0 + br);
  s.lineTo(x0, y0 + br);
  return s;
}

function extrudedFin(totalW, h, finW, tl, br, extraLeft, thickness) {
  const g = new THREE.ExtrudeGeometry(finShape(totalW, h, finW, tl, br, extraLeft), {
    depth: thickness, bevelEnabled: false, curveSegments: 28,
  });
  g.translate(0, 0, -thickness / 2);
  g.computeVertexNormals();
  return g;
}

function logoTexture() {
  const c = document.createElement('canvas'); c.width = 1024; c.height = 256;
  const x = c.getContext('2d');
  x.clearRect(0, 0, 1024, 256);
  x.fillStyle = '#5a5a5c';
  x.font = '500 148px "Helvetica Neue", Arial, sans-serif';
  x.letterSpacing = '12px';
  x.textAlign = 'left'; x.textBaseline = 'middle';
  x.fillText('SIGENERGY', 16, 132);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.minFilter = THREE.LinearFilter;
  return t;
}

function eyeTexture() {
  const c = document.createElement('canvas'); c.width = c.height = 256;
  const x = c.getContext('2d');
  const cx = 128, cy = 128;
  x.clearRect(0, 0, 256, 256);
  const ring = x.createLinearGradient(cx, 20, cx, 236);
  ring.addColorStop(0, '#7ef4ff');
  ring.addColorStop(0.4, '#4aa7ff');
  ring.addColorStop(1, '#8a6bff');
  x.beginPath(); x.arc(cx, cy, 122, 0, Math.PI * 2); x.fillStyle = ring; x.fill();
  x.beginPath(); x.arc(cx, cy, 88, 0, Math.PI * 2); x.fillStyle = '#16181e'; x.fill();
  for (const [dx, dy] of [[0, -34], [34, 0], [0, 34], [-34, 0]]) {
    x.beginPath(); x.arc(cx + dx, cy + dy, 11, 0, Math.PI * 2); x.fillStyle = '#0a0c10'; x.fill();
    x.beginPath(); x.arc(cx + dx, cy + dy, 5.5, 0, Math.PI * 2); x.fillStyle = '#2ee6a0'; x.fill();
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

function rfidTexture() {
  const c = document.createElement('canvas'); c.width = c.height = 128;
  const x = c.getContext('2d');
  x.clearRect(0, 0, 128, 128);
  x.strokeStyle = '#b0b0ae'; x.lineWidth = 6; x.lineJoin = 'round';
  const r = 18, s = 28, e = 100;
  x.beginPath();
  x.moveTo(s + r, s); x.lineTo(e - r, s); x.quadraticCurveTo(e, s, e, s + r);
  x.lineTo(e, e - r); x.quadraticCurveTo(e, e, e - r, e);
  x.lineTo(s + r, e); x.quadraticCurveTo(s, e, s, e - r);
  x.lineTo(s, s + r); x.quadraticCurveTo(s, s, s + r, s);
  x.stroke();
  x.strokeRect(48, 52, 32, 24);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

let _logo, _eye, _rfid;
const tex = () => ((_logo ||= logoTexture()), (_eye ||= eyeTexture()), (_rfid ||= rfidTexture()), { logo: _logo, eye: _eye, rfid: _rfid });

function eagleEye(size = 0.052) {
  const t = tex();
  const g = new THREE.Group();
  const disc = new THREE.Mesh(
    new THREE.CircleGeometry(size, 48),
    new THREE.MeshPhysicalMaterial({ map: t.eye, roughness: 0.22, metalness: 0.18, clearcoat: 0.65, clearcoatRoughness: 0.12 }),
  );
  const halo = new THREE.Mesh(
    new THREE.RingGeometry(size * 0.9, size * 1.2, 48),
    new THREE.MeshBasicMaterial({ color: COL.led, transparent: true, opacity: 0.32, side: THREE.DoubleSide, toneMapped: false }),
  );
  halo.position.z = -0.001;
  g.add(halo, disc);
  return g;
}

function wordmark(w = 0.22, h = 0.03) {
  return new THREE.Mesh(
    new THREE.PlaneGeometry(w, h),
    new THREE.MeshBasicMaterial({ map: tex().logo, transparent: true, toneMapped: false }),
  );
}

function rfidBadge(s = 0.03) {
  return new THREE.Mesh(
    new THREE.PlaneGeometry(s, s),
    new THREE.MeshBasicMaterial({ map: tex().rfid, transparent: true, toneMapped: false }),
  );
}

function ccsGun() {
  const g = new THREE.Group();
  const black = mat(COL.cable, { roughness: 0.55, metalness: 0.12 });
  const handle = new THREE.Mesh(new THREE.CapsuleGeometry(0.018, 0.08, 6, 12), black);
  handle.rotation.z = 0.15; handle.position.set(0.01, 0.05, 0);
  const body = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.055, 0.05), black);
  body.position.set(0, 0.0, 0);
  const nose = new THREE.Mesh(new THREE.CylinderGeometry(0.017, 0.02, 0.055, 16), black);
  nose.rotation.z = Math.PI / 2; nose.position.set(-0.055, -0.005, 0);
  const face = new THREE.Mesh(new THREE.CircleGeometry(0.014, 16), new THREE.MeshBasicMaterial({ color: 0x0a0a0a }));
  face.rotation.y = -Math.PI / 2; face.position.set(-0.083, -0.005, 0);
  g.add(handle, body, nose, face);
  return g;
}

function chargerHolder() {
  const g = new THREE.Group();
  const white = mat(COL.body, { roughness: 0.42 });
  const back = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.28, 0.016), white);
  const cradle = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.12, 0.07), white);
  cradle.position.set(0, -0.04, 0.04);
  const lip = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.02, 0.08), white);
  lip.position.set(0, -0.11, 0.03);
  g.add(back, cradle, lip);
  return g;
}

function loopingCable(pts) {
  const curve = new THREE.CatmullRomCurve3(pts, false, 'catmullrom', 0.12);
  const mesh = new THREE.Mesh(
    new THREE.TubeGeometry(curve, 96, 0.011, 10, false),
    mat(COL.cable, { roughness: 0.7, metalness: 0.08 }),
  );
  mesh.castShadow = true;
  return mesh;
}

/**
 * @param {{ batteries?: number, evdc?: boolean }} cfg
 */
export function buildSigenStor(cfg = {}) {
  const batteries = Math.max(1, Math.min(6, cfg.batteries ?? 2));
  const evdc = cfg.evdc !== false && cfg.evdc !== 0;

  const mods = [];
  let y = DIM.baseH;
  const push = (kind, label, h) => {
    const y0 = y; y += h;
    mods.push({ kind, label, y0, y1: y, h, mid: (y0 + y) / 2 });
  };
  for (let i = 1; i <= batteries; i++) push('battery', `Battery ${i}`, DIM.batH);
  if (evdc) push('evdc', 'EV DC', DIM.evdcH);
  push('inverter', 'Inverter', DIM.ecH);

  const bodyH = y - DIM.baseH;
  const bodyMid = DIM.baseH + bodyH / 2;
  const totalH = y; // flat top, no dome
  const W = DIM.width, D = DIM.depth, finW = DIM.finW;
  const totalW = W + finW;
  const bodyX = finW / 2;
  const tl = DIM.topLeftR, tr = DIM.topRightR, br = DIM.botR;

  const root = new THREE.Group();
  root.name = 'SigenStor';
  const bodyMat = mat(COL.body);
  const anchors = { batteries: [] };

  // Full envelope is centred on x=0 so the left radius sits on the fin column.
  const shell = new THREE.Mesh(
    extrudedEnvelope(totalW, bodyH, D, tl, tr, br),
    bodyMat,
  );
  shell.position.set(0, bodyMid, 0);
  shell.castShadow = true; shell.receiveShadow = true;
  root.add(shell);

  const seamMat = mat(0xbfbfbd, { roughness: 0.7, metalness: 0.02, clearcoat: 0, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
  const seamW = W - 0.10;
  for (let i = 0; i < mods.length - 1; i++) {
    const groove = new THREE.Mesh(new THREE.BoxGeometry(seamW, 0.0026, 0.008), seamMat);
    groove.position.set(bodyX, mods[i].y1, D / 2 + 0.004);
    root.add(groove);
  }

  for (const m of mods) {
    const zF = D / 2 + 0.002;
    if (m.kind === 'inverter') {
      const logo = wordmark(0.185, 0.024);
      logo.position.set(bodyX - 0.08, m.mid - 0.008, zF);
      const eye = eagleEye(0.038);
      eye.position.set(bodyX + 0.195, m.mid - 0.008, zF);
      root.add(logo, eye);
      anchors.inverter = new THREE.Vector3(bodyX, m.mid, D / 2);
    }
    if (m.kind === 'evdc') {
      const badge = rfidBadge(0.03);
      badge.position.set(bodyX + 0.18, m.mid, zF);
      root.add(badge);
      anchors.evdc = new THREE.Vector3(bodyX, m.mid, D / 2);
    }
    if (m.kind === 'battery') anchors.batteries.push(new THREE.Vector3(bodyX, m.mid, D / 2));
    m.center = new THREE.Vector3(bodyX, m.mid, D / 2);
  }

  const finGroup = new THREE.Group();
  finGroup.position.set(0, bodyMid, 0);
  const finBack = new THREE.Mesh(
    extrudedFin(totalW, bodyH, finW * 0.92, tl, br, 0, D - 0.02),
    mat(COL.finGap, { roughness: 0.55 }),
  );
  finBack.castShadow = true;
  finGroup.add(finBack);
  const nFins = 26, span = D - 0.024, pitch = span / nFins;
  const finMat = mat(COL.fin, { roughness: 0.5, metalness: 0.06, clearcoat: 0.1 });
  const finBlade = extrudedFin(totalW, bodyH, finW, tl, br, 0.0015, pitch * 0.5);
  for (let i = 0; i < nFins; i++) {
    const z = -span / 2 + (i + 0.5) * pitch;
    const fin = new THREE.Mesh(finBlade, finMat);
    fin.position.z = z;
    fin.castShadow = true;
    finGroup.add(fin);
  }
  root.add(finGroup);

  const left = -totalW / 2;
  const right = totalW / 2;
  // Cyan strip: vertical edge between the fins and the front, up to the curve.
  const yInnerTop = (totalH - tl) + Math.sqrt(Math.max(0, tl * tl - (tl - finW) * (tl - finW)));
  const stripY0 = DIM.baseH + 0.012;
  const stripH = Math.max(0.2, yInnerTop - 0.018 - stripY0);
  const stripX = left + finW + 0.002;
  const strip = new THREE.Mesh(
    new THREE.BoxGeometry(0.004, stripH, 0.004),
    new THREE.MeshBasicMaterial({ color: COL.led, toneMapped: false }),
  );
  strip.position.set(stripX, stripY0 + stripH / 2, D / 2 - 0.002);
  const stripGlow = new THREE.Mesh(
    new THREE.PlaneGeometry(0.012, stripH),
    new THREE.MeshBasicMaterial({ color: COL.led, transparent: true, opacity: 0.28, toneMapped: false, side: THREE.DoubleSide }),
  );
  stripGlow.position.set(stripX, stripY0 + stripH / 2, D / 2 + 0.003);
  root.add(strip, stripGlow);
  const midX = (left + right) / 2;
  const footH = 0.012;
  const plinthMat = mat(COL.plinth, { roughness: 0.5 });
  const pW = totalW - 0.036, pD = D - 0.028, pH = DIM.baseH - footH;
  const notchW = 0.15, notchD = 0.065, notchH = Math.min(0.055, pH * 0.62);
  const pY = footH + pH / 2;
  const pBack = new THREE.Mesh(new THREE.BoxGeometry(pW, pH, pD - notchD), plinthMat);
  pBack.position.set(midX, pY, -(notchD) / 2);
  const wingW = (pW - notchW) / 2;
  const pLeft = new THREE.Mesh(new THREE.BoxGeometry(wingW, pH, notchD), plinthMat);
  pLeft.position.set(midX - (notchW + wingW) / 2, pY, pD / 2 - notchD / 2);
  const pRight = new THREE.Mesh(new THREE.BoxGeometry(wingW, pH, notchD), plinthMat);
  pRight.position.set(midX + (notchW + wingW) / 2, pY, pD / 2 - notchD / 2);
  const pLip = new THREE.Mesh(new THREE.BoxGeometry(notchW, pH - notchH, notchD), plinthMat);
  pLip.position.set(midX, footH + (pH - notchH) / 2, pD / 2 - notchD / 2);
  root.add(pBack, pLeft, pRight, pLip);

  const footMat = mat(COL.dark, { roughness: 0.85, metalness: 0.15 });
  for (const [x, z] of [
    [left + 0.07, -D / 2 + 0.04], [right - 0.07, -D / 2 + 0.04],
    [left + 0.07, D / 2 - 0.04], [right - 0.07, D / 2 - 0.04],
  ]) {
    const f = new THREE.Mesh(new THREE.CylinderGeometry(0.013, 0.014, footH, 12), footMat);
    f.position.set(x, footH / 2, z);
    root.add(f);
  }

  anchors.base = new THREE.Vector3(midX, footH + pH / 2, D / 2);
  anchors.top = new THREE.Vector3(bodyX, totalH, D / 2);
  anchors.center = new THREE.Vector3(midX, totalH / 2, 0);

  if (evdc) {
    const ev = mods.find(m => m.kind === 'evdc');
    const holder = chargerHolder();
    const hx = left - 0.15, hy = ev.mid, hz = 0.02;
    holder.position.set(hx, hy, hz);
    holder.name = 'sigen-holder';
    const gun = ccsGun();
    gun.name = 'sigen-gun';
    gun.position.set(hx + 0.005, hy - 0.02, hz + 0.075);
    gun.rotation.set(0.1, 0.12, -1.42);
    root.add(holder, gun);

    const glandPos = new THREE.Vector3(left + 0.01, ev.mid, D / 2 - 0.04);
    const cablePts = [
      new THREE.Vector3(hx + 0.02, hy - 0.15, hz + 0.09),
      new THREE.Vector3(hx + 0.05, 0.42, 0.16),
      new THREE.Vector3(hx + 0.04, 0.10, 0.22),
      new THREE.Vector3((hx + left) * 0.5 + 0.02, 0.035, 0.26),
      new THREE.Vector3(left + 0.08, 0.10, 0.22),
      new THREE.Vector3(left + 0.04, ev.mid - 0.18, D / 2 + 0.01),
      glandPos.clone(),
    ];
    const loop = loopingCable(cablePts);
    loop.name = 'sigen-loop';
    root.add(loop);
    const gland = new THREE.Mesh(
      new THREE.CylinderGeometry(0.016, 0.016, 0.022, 14),
      mat(COL.dark, { roughness: 0.5, metalness: 0.3 }),
    );
    gland.rotation.z = Math.PI / 2;
    gland.position.copy(glandPos);
    gland.name = 'sigen-gland';
    root.add(gland);
    anchors.holder = new THREE.Vector3(hx, hy, hz);
    anchors.cable = cablePts[2];
  }

  root.userData = { batteries, evdc, totalH, totalW, mods };
  return {
    root, height: totalH, width: totalW, depth: D, modules: mods, anchors,
    config: { batteries, evdc },
  };
}

/** Orthogonal (right-angle) energy runs that meet at the inverter — preview mock only. */
export function buildOrthoRuns(stor, scene) {
  const group = new THREE.Group();
  const inv = stor.anchors.inverter.clone();
  const face = stor.depth / 2 + 0.02;
  const pin = (color, pts) => {
    for (let i = 0; i < pts.length - 1; i++) {
      const a = pts[i], b = pts[i + 1];
      const dir = b.clone().sub(a);
      const len = dir.length();
      const mesh = new THREE.Mesh(
        new THREE.CylinderGeometry(0.007, 0.007, len, 8),
        new THREE.MeshBasicMaterial({ color, toneMapped: false }),
      );
      mesh.position.copy(a).add(b).multiplyScalar(0.5);
      mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.clone().normalize());
      group.add(mesh);
      const node = new THREE.Mesh(
        new THREE.SphereGeometry(0.009, 10, 8),
        new THREE.MeshBasicMaterial({ color, toneMapped: false }),
      );
      node.position.copy(a); group.add(node);
    }
    const end = new THREE.Mesh(
      new THREE.SphereGeometry(0.01, 10, 8),
      new THREE.MeshBasicMaterial({ color, toneMapped: false }),
    );
    end.position.copy(pts.at(-1)); group.add(end);
  };
  const x0 = inv.x;
  const hubP = new THREE.Vector3(x0, inv.y, face + 0.05);
  pin(0xffb300, [
    new THREE.Vector3(x0, stor.height + 0.42, hubP.z),
    hubP.clone(),
  ]);
  pin(0x3b8fe0, [
    new THREE.Vector3(x0 - 0.95, inv.y, hubP.z),
    hubP.clone(),
  ]);
  pin(0xa08cff, [
    new THREE.Vector3(x0 + 0.95, inv.y, hubP.z),
    hubP.clone(),
  ]);
  const bat = stor.anchors.batteries?.[0];
  if (bat) {
    pin(0x2fbf71, [
      new THREE.Vector3(x0 - 0.14, bat.y, hubP.z),
      new THREE.Vector3(x0 - 0.14, inv.y, hubP.z),
      hubP.clone(),
    ]);
  }
  if (stor.anchors.evdc) {
    const e = stor.anchors.evdc;
    pin(0xff7a45, [
      new THREE.Vector3(x0 + 0.14, e.y, hubP.z),
      new THREE.Vector3(x0 + 0.14, inv.y, hubP.z),
      hubP.clone(),
    ]);
  }
  const hub = new THREE.Mesh(
    new THREE.SphereGeometry(0.018, 16, 12),
    new THREE.MeshBasicMaterial({ color: 0x7dd3fc, toneMapped: false }),
  );
  hub.position.copy(hubP); group.add(hub);
  scene.add(group);
  return group;
}
