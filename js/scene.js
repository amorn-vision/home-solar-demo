// Home-tab hero: 3D house + Bangkok sun arc + floating power labels.
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/OrbitControls.js';
import { CSS2DRenderer, CSS2DObject } from 'three/addons/CSS2DRenderer.js';
import { buildHouse } from './model.js?v=20261204a';
import { evStatus } from './ev.js?v=20261204a';
import { sunPos, sunTimes, bkk } from './sim.js?v=20261204a';
import { createWeatherFx } from './wxfx.js?v=20261204a';
import { createFlow } from './flow.js?v=20261204a';

// House front (road, local +z) azimuth from house.json site.frontAzimuthDeg (real: ~30° NNE per pre-install PV designer). Sun = NOAA-style calc in sim.js.
let FRONT_AZ = 30;

export async function createScene(el) {
  const data = await (await fetch('./data/house.json')).json();
  FRONT_AZ = data.site?.frontAzimuthDeg ?? 30;
  const C = new THREE.Vector3(data.meta.lot.width / 2, 5.5, data.meta.lot.depth / 2);
  // perf: phones get a cheaper pipeline (no MSAA, dpr ≤ 1.5, PCF 512 shadows); desktop unchanged
  const MOBILE = matchMedia('(pointer: coarse)').matches || /Android|iPhone|iPad|Mobile/i.test(navigator.userAgent);
  const renderer = new THREE.WebGLRenderer({ antialias: !MOBILE, alpha: false, powerPreference: MOBILE ? 'low-power' : 'default' });
  renderer.setPixelRatio(Math.min(devicePixelRatio, MOBILE ? 1.5 : 2));
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = MOBILE ? THREE.PCFShadowMap : THREE.PCFSoftShadowMap;
  renderer.shadowMap.autoUpdate = false; // shadows only re-baked when the sun moves
  let active = true, onScreen = true, raf = 0, lastT = 0, lastFrame = 0, thr = 0, rotSince = 0, pulseUntil = 0, tween = null, dragging = false, endT = 0;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  el.appendChild(renderer.domElement);
  const labels = new CSS2DRenderer();
  Object.assign(labels.domElement.style, { position: 'absolute', inset: '0', pointerEvents: 'none' });
  el.appendChild(labels.domElement);

  const scene = new THREE.Scene();
  // soft sky gradient (no distance fog — it hid the house from some camera angles)
  const sky = document.createElement('canvas'); sky.width = 4; sky.height = 256;
  const g = sky.getContext('2d'), gr = g.createLinearGradient(0, 0, 0, 256);
  gr.addColorStop(0, '#b9d3df'); gr.addColorStop(0.55, '#dfe9e6'); gr.addColorStop(1, '#cfdcd2');
  g.fillStyle = gr; g.fillRect(0, 0, 4, 256);
  const skyTex = new THREE.CanvasTexture(sky); skyTex.colorSpace = THREE.SRGBColorSpace;
  scene.background = skyTex;
  scene.fog = null;

  const hemi = new THREE.HemisphereLight(0xffffff, 0x3e5a44, 1.3); scene.add(hemi);
  const sunLight = new THREE.DirectionalLight(0xfff1dc, 2.3);
  sunLight.castShadow = true; sunLight.shadow.mapSize.set(MOBILE ? 512 : 1024, MOBILE ? 512 : 1024);
  Object.assign(sunLight.shadow.camera, { left: -18, right: 18, top: 18, bottom: -18, near: 1, far: 90 });
  sunLight.target.position.set(C.x, 0, C.z); scene.add(sunLight, sunLight.target);

  // ground + hills
  const ground = new THREE.Mesh(new THREE.CircleGeometry(160, 64), new THREE.MeshStandardMaterial({ color: 0x2c4a35, roughness: 1 }));
  ground.rotation.x = -Math.PI / 2; ground.position.set(C.x, -0.08, C.z); ground.receiveShadow = true; scene.add(ground);
  const hillMat = new THREE.MeshStandardMaterial({ color: 0x4f6f57, roughness: 1, flatShading: true });
  for (let i = 0; i < 16; i++) {
    const a = i / 16 * Math.PI * 2 + (i % 3) * 0.2, d = 75 + (i * 37 % 40);
    const h = new THREE.Mesh(new THREE.SphereGeometry(1, 10, 6), hillMat);
    h.scale.set(18 + (i * 13 % 14), 7 + (i * 7 % 9), 14 + (i * 11 % 10));
    h.position.set(C.x + Math.cos(a) * d, -2, C.z + Math.sin(a) * d); scene.add(h);
  }
  // low hedge/trees for a softer site
  const treeMat = new THREE.MeshStandardMaterial({ color: 0x3d6b48, roughness: 1, flatShading: true });
  for (const [x, z, s] of [[-3, 2, 1.6], [-2.5, 8, 1.3], [23.5, 1, 1.8], [22.5, -2, 1.3], [5, -3, 1.5], [14, -3.5, 1.7]]) {
    const t = new THREE.Mesh(new THREE.IcosahedronGeometry(s, 0), treeMat); t.position.set(x, s * 1.1, z); t.castShadow = true; scene.add(t);
  }

  const house = buildHouse(data); if (house.cars) house.cars.visible = true; scene.add(house.root); // parked EVs: BYD M6 (left), ATTO 3 (right)
  const camHold = { current: null };
  const fx = createWeatherFx({ scene, renderer, hemi, sunLight, center: C, groundMats: [ground.material, hillMat, treeMat], house, getCamera: () => camHold.current });
  const flow = createFlow(scene, house);
  const WXR = { cond: 'sunny', tod: 'auto' }; // requested weather + time-of-day (auto = real sun position)

  // sun arc
  const arcGroup = new THREE.Group(); scene.add(arcGroup);
  const R = 19, ORIGIN = new THREE.Vector3(C.x, 0, C.z);
  const dirOf = (az, el) => { const a = (az - FRONT_AZ + 180) * Math.PI / 180, e = el * Math.PI / 180;
    return new THREE.Vector3(Math.sin(a) * Math.cos(e), Math.sin(e), -Math.cos(a) * Math.cos(e)); };
  { // true-north marker (ground arrow + N label)
    const n = dirOf(0, 0), g = new THREE.Group();
    const sh = new THREE.Shape(); sh.moveTo(0, 1.6); sh.lineTo(0.7, -0.9); sh.lineTo(0, -0.4); sh.lineTo(-0.7, -0.9); sh.closePath();
    const m = new THREE.Mesh(new THREE.ShapeGeometry(sh), new THREE.MeshBasicMaterial({ color: 0xd32f2f, side: THREE.DoubleSide }));
    m.rotation.x = -Math.PI / 2; m.rotation.z = Math.atan2(-n.x, -n.z); g.add(m);
    const d = document.createElement('div'); d.textContent = 'N'; d.style.cssText = 'font:700 12px system-ui;color:#d32f2f;background:#fff;border-radius:9px;padding:1px 5px';
    const l = new CSS2DObject(d); l.position.set(n.x * 2.4, 0.2, n.z * 2.4); g.add(l);
    g.position.set(-3.2, 0.05, C.z + 4); scene.add(g);
  }
  const sunMesh = new THREE.Mesh(new THREE.SphereGeometry(1.1, 24, 16), new THREE.MeshBasicMaterial({ color: 0xffb300 }));
  const glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: (() => { const c = document.createElement('canvas'); c.width = c.height = 64; const x = c.getContext('2d'); const r = x.createRadialGradient(32, 32, 4, 32, 32, 32); r.addColorStop(0, 'rgba(255,200,80,.9)'); r.addColorStop(1, 'rgba(255,170,40,0)'); x.fillStyle = r; x.fillRect(0, 0, 64, 64); return new THREE.CanvasTexture(c); })(), depthWrite: false, fog: false }));
  glow.scale.set(7, 7, 1); sunMesh.add(glow); scene.add(sunMesh);
  let arcDay = null;
  function updateSun(now) {
    const p = bkk(now);
    if (arcDay !== p.key) {
      arcDay = p.key; arcGroup.clear();
      const { rise, set } = sunTimes(p), pts = [];
      for (let m = rise - 6; m <= set + 6; m += 4) { const s = sunPos(p, m); pts.push(ORIGIN.clone().addScaledVector(dirOf(s.az, Math.max(s.elev, -1)), R)); }
      const curve = new THREE.CatmullRomCurve3(pts);
      const tube = new THREE.Mesh(new THREE.TubeGeometry(curve, 160, 0.09, 6, false), new THREE.MeshBasicMaterial({ color: 0xff8a3d, transparent: true, opacity: 0.85, fog: false }));
      arcGroup.add(tube);
      for (const m of [rise, set]) { const s = sunPos(p, m); const d = new THREE.Mesh(new THREE.SphereGeometry(0.28, 12, 8), new THREE.MeshBasicMaterial({ color: 0xff8a3d })); d.position.copy(ORIGIN).addScaledVector(dirOf(s.az, 0), R); arcGroup.add(d); }
    }
    let s = sunPos(p, p.min);
    const night = WXR.tod === 'night' || (WXR.tod === 'auto' && s.elev <= 0);
    if (WXR.tod === 'day' && s.elev < 12) s = { az: 115, elev: 52 }; // manual "day" shown at night: pleasant afternoon sun
    const day = !night;
    sunMesh.visible = day && WXR.cond === 'sunny' && mode === '3d';
    sunMesh.position.copy(ORIGIN).addScaledVector(dirOf(s.az, s.elev), R);
    sunLight.position.copy(day ? sunMesh.position : ORIGIN.clone().add(new THREE.Vector3(-10, 30, 12)));
    sunLight.intensity = day ? 0.8 + 1.8 * Math.min(1, Math.max(s.elev, 8) / 40) : 0.35;
    sunLight.color.setHex(day && s.elev < 15 ? 0xffd2a0 : day ? 0xfff1dc : 0x9fb4ff);
    hemi.intensity = day ? 1.3 : 0.75;
    fx.set({ cond: WXR.cond, night }); fx.light();
    renderer.shadowMap.needsUpdate = true; requestRender();
    return s;
  }

  // floating labels: [key, text, color, labelPos, anchorPos]
  const L = [
    ['pv', 'SOLAR', '#f5b301', [8.7, 15.2, 4.6], [8.7, 10.2, 5.4]],
    ['home', 'HOME', '#3b8fe0', [-3.2, 6.8, 8.6], [3.4, 5.0, 8.6]],
    ['grid', 'GRID', '#8a96a3', [23.6, 3.4, 12.6], [19.8, 1.2, 10.0]],
    ['battery', 'BATTERY', '#2fbf71', [20.6, 8.4, 3.2], [14.48, 0.8, 4.2]],
    ['ev', 'EV', '#ff7a45', [14.6, 0.4, 16.2], [16.6, 0.9, 7.0]],
  ];
  const lblEls = {}, lblMarks = {}, leaderMat = new THREE.LineBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.7 });
  for (const [k, name, col, pos, anchor] of L) {
    const d = document.createElement('div'); d.className = 'scene-lbl' + (k === 'battery' ? ' bat' : '');
    d.innerHTML = k === 'battery'
      ? `<i style="background:${col}"></i><span class="col"><span class="n">${name} –%</span><b>–</b><em class="st">Idle</em></span>`
      : `<i style="background:${col}"></i><span class="n">${name}</span><b>–</b>`;
    const o = new CSS2DObject(d); o.position.fromArray(pos); scene.add(o); lblEls[k] = d;
    const line = new THREE.Line(new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(...anchor), new THREE.Vector3(...pos)]), leaderMat);
    scene.add(line);
    const dot = new THREE.Mesh(new THREE.SphereGeometry(0.16, 12, 8), new THREE.MeshBasicMaterial({ color: col })); dot.position.fromArray(anchor); scene.add(dot);
    lblMarks[k] = { obj: o, line, dot };
  }

  // camera / controls
  const cam = new THREE.PerspectiveCamera(38, 1, 0.1, 500);
  camHold.current = cam;
  const controls = new OrbitControls(cam, renderer.domElement);
  controls.enableDamping = true; controls.target.copy(C); controls.maxPolarAngle = Math.PI * 0.47; controls.minDistance = 2.2; controls.maxDistance = 80;
  controls.autoRotate = false; controls.enablePan = false; // rotation is driven by our own spin-then-settle-at-front logic below
  let idleTimer;
  controls.addEventListener('start', () => { dragging = true; poke(); stopRot(); requestRender(); });
  controls.addEventListener('end', () => { dragging = false; endT = performance.now(); requestRender(); });
  controls.addEventListener('change', () => requestRender());
  let mode = '3d';
  function homePos() { const a = el.clientWidth / Math.max(el.clientHeight, 1), dist = 54 / Math.min(1.2, Math.max(0.7, a * 0.8)); return C.clone().add(new THREE.Vector3(0.35, 0.36, 0.86).normalize().multiplyScalar(dist)); }
  function topPos() { const a = el.clientWidth / Math.max(el.clientHeight, 1); return new THREE.Vector3(C.x, 30 + 26 / Math.min(a, 1.4), C.z + 0.01); }
  cam.position.copy(homePos());
  fx.tick(0, 0); // park clouds behind the camera now that it exists
  // ---- rotation: spin one turn, then ease to the front-of-house 3/4 angle (street side) and stop. No model rebuild: only the camera moves.
  const TAU = Math.PI * 2, UP = new THREE.Vector3(0, 1, 0), rot = { on: false, spun: 0, settle: false, cb: null };
  const azOf = v => Math.atan2(v.x - C.x, v.z - C.z), frontAz = () => azOf(homePos());
  function emitRot() { rot.cb?.(rot.on); }
  function startRot(full = true) { if (mode !== '3d') return; rot.on = true; rot.spun = full ? 0 : TAU; rot.settle = false; emitRot(); requestRender(); }
  function stopRot() { if (rot.on) { rot.on = false; emitRot(); } }
  function stepRot(dt) {
    if (!rot.on || dragging || tween) return;
    const rem = (((frontAz() - azOf(cam.position)) % TAU) + TAU) % TAU;
    let d;
    if (!rot.settle) { d = 0.42 * dt; rot.spun += d; if (rot.spun >= TAU && rem < 1.1) rot.settle = true; }
    else { if (rem < 0.004 || rem > TAU - 0.004) { rot.on = false; emitRot(); return; } d = Math.min(Math.max(rem * 1.7, 0.035) * dt, rem); }
    const v = cam.position.clone().sub(C).applyAxisAngle(UP, d);
    if (rot.settle) { const h = homePos().sub(C), k = 1 - Math.exp(-2.5 * dt), r0 = Math.hypot(v.x, v.z), r1 = Math.hypot(h.x, h.z), r = r0 + (r1 - r0) * k; v.x *= r / r0; v.z *= r / r0; v.y += (h.y - v.y) * k; }
    cam.position.copy(C).add(v);
  }
  function goFront() { stopRot(); const from = cam.position.clone(), to = homePos(), t0 = performance.now(); const a0 = azOf(from) , a1 = azOf(to); let da = a1 - a0; da = Math.atan2(Math.sin(da), Math.cos(da)); const r0 = Math.hypot(from.x - C.x, from.z - C.z), r1 = Math.hypot(to.x - C.x, to.z - C.z);
    tween = t => { const k = Math.min(1, (t - t0) / 900), e = k < 0.5 ? 2 * k * k : 1 - Math.pow(-2 * k + 2, 2) / 2, a = a0 + da * e, r = r0 + (r1 - r0) * e; cam.position.set(C.x + Math.sin(a) * r, from.y + (to.y - from.y) * e, C.z + Math.cos(a) * r); if (k >= 1) tween = null; }; requestRender(); }
  function setMode(m) {
    mode = m; if (m !== '3d') stopRot(); controls.enableRotate = m === '3d'; flow.group.visible = true;
    const from = cam.position.clone(), to = m === '3d' ? homePos() : topPos(), t0 = performance.now();
    tween = t => { const k = Math.min(1, (t - t0) / 900), e = k < 0.5 ? 2 * k * k : 1 - Math.pow(-2 * k + 2, 2) / 2; cam.position.lerpVectors(from, to, e); if (k >= 1) tween = null; };
    arcGroup.visible = sunMesh.visible = m === '3d' ? true : false; if (m === '3d') updateSun(new Date());
    requestRender();
  }
  function resize() { const w = el.clientWidth, h = el.clientHeight; renderer.setSize(w, h); labels.setSize(w, h); cam.aspect = w / h; cam.updateProjectionMatrix(); requestRender(); }
  new ResizeObserver(resize).observe(el); resize();

  // ---- render on demand: only while dragging/damping, tweening, or (throttled) auto-rotating ----
  const ROT_FPS = MOBILE ? 20 : 30, ROT_MAX = MOBILE ? 20000 : 60000, PULSE_FPS = 12; // charging pulse: 12 fps, pauses with the idle timer
  const poke = () => { pulseUntil = performance.now() + ROT_MAX + 6000; }; // idle auto-rotate is slow → low fps is visually the same, far less heat
  const lastPos = new THREE.Vector3(), lastQ = new THREE.Quaternion(); window.__renders = window.__renders || 0;
  function clampChips() {
    const box = el.getBoundingClientRect();
    const avoid = [el.querySelector('.wx-switch'), el.querySelector('.hero-tools'), el.querySelector('#sunChip'), el.querySelector('#wxChip')];
    const bottoms = [box.top + 8], tops = [box.bottom - 8];
    for (const n of avoid) {
      if (!n) continue;
      const r = n.getBoundingClientRect();
      if (r.width < 4 || r.height < 4) continue;
      if (r.top - box.top < box.height * 0.45) bottoms.push(r.bottom);
      if (box.bottom - r.bottom < box.height * 0.45) tops.push(r.top);
    }
    const padL = 8, padR = 8, padT = Math.max(...bottoms) - box.top + 6, padB = box.bottom - Math.min(...tops) + 6;
    for (const [k, mark] of Object.entries(lblMarks)) {
      if (!mark.obj.visible) continue;
      const d = lblEls[k];
      if (!d || d.style.display === 'none') continue;
      const r = d.getBoundingClientRect();
      if (!r.width || !r.height) continue;
      let dx = 0, dy = 0;
      if (r.left < box.left + padL) dx += box.left + padL - r.left;
      if (r.right > box.right - padR) dx += box.right - padR - r.right;
      if (r.top < box.top + padT) dy += box.top + padT - r.top;
      if (r.bottom > box.bottom - padB) dy += box.bottom - padB - r.bottom;
      if (dx || dy) d.style.transform += ` translate(${dx}px, ${dy}px)`;
    }
  }
  function requestRender() { if (!raf && active && onScreen && !document.hidden) raf = requestAnimationFrame(frame); }
  function frame(t) {
    raf = 0;
    const busy = dragging || !!tween || performance.now() - endT < 1500;
    const fxOn = fx.animating || flow.active(), pulse = house.ev?.state === 'charging' && performance.now() < pulseUntil, anim = rot.on || fxOn || pulse, fps = rot.on || fxOn ? ROT_FPS : PULSE_FPS;
    if (!busy && anim && t - lastFrame < 1000 / fps - 2) { if (!thr) thr = setTimeout(() => { thr = 0; requestRender(); }, 1000 / fps - (t - lastFrame)); return; } // throttle without spinning rAF
    if (pulse) house.ev.tick(t);
    const dt = lastT ? Math.min(0.25, (t - lastT) / 1000) : 1 / 60; lastT = t; lastFrame = t;
    fx.tick(t, dt); flow.tick(dt); stepRot(dt);
    tween?.(t); controls.update(dt);
    const moved = cam.position.distanceToSquared(lastPos) > 1e-6 || cam.quaternion.angleTo(lastQ) > 5e-5;
    lastPos.copy(cam.position); lastQ.copy(cam.quaternion);
    renderer.render(scene, cam); labels.render(scene, cam); clampChips(); window.__renders++;
    if (tween || dragging || anim || (moved && performance.now() - endT < 1500)) requestRender(); else lastT = 0;
  }
  document.addEventListener('visibilitychange', () => { if (!document.hidden) { lastT = 0; requestRender(); } });
  if ('IntersectionObserver' in window) new IntersectionObserver(es => { onScreen = es[0].isIntersecting; if (onScreen) { lastT = 0; requestRender(); } }).observe(el);
  setInterval(() => { if (active && mode === '3d' && !document.hidden) updateSun(new Date()); }, 30000);
  if (new URLSearchParams(location.search).get('rot') !== '0') startRot(); else cam.position.copy(homePos());
  updateSun(new Date()); requestRender();

  const fmt = x => (x == null ? '–' : Math.abs(x).toFixed(2));
  return {
    update(s) {
      const p = s.power_kw;
      const evOn = Math.abs(p.ev) >= 0.05;
      const st0 = s.ev?.status || evStatus(s.ev);
      const st = evOn ? (st0 === 'discharging' ? 'plugged' : st0) : 'off'; // idle: hide session cable + glow; V2H still shows the cable while discharging
      if (house.ev?.setState && st !== house.ev.state) { house.ev.setState(st); poke(); renderer.shadowMap.needsUpdate = true; requestRender(); }
      lblEls.pv.querySelector('b').textContent = fmt(p.pv) + ' kW';
      lblEls.home.querySelector('b').textContent = fmt(p.home) + ' kW';
      lblEls.grid.querySelector('b').textContent = (p.grid > 0.05 ? '↓ ' : p.grid < -0.05 ? '↑ ' : '') + fmt(p.grid) + ' kW';
      const soc = Math.round(s.battery?.soc_pct ?? 0);
      const batN = lblEls.battery.querySelector('.n');
      if (batN) batN.textContent = 'BATTERY ' + soc + '%';
      lblEls.battery.querySelector('b').textContent = (p.battery > 0.05 ? '+' : p.battery < -0.05 ? '−' : '') + fmt(p.battery) + ' kW';
      const batSt = lblEls.battery.querySelector('.st');
      if (batSt) batSt.textContent = p.battery > 0.05 ? 'Charging' : p.battery < -0.05 ? 'Discharging' : 'Idle';
      lblEls.ev.querySelector('b').textContent = (p.ev < -0.05 ? '− ' : '') + fmt(p.ev) + ' kW';
      lblEls.ev.classList.toggle('dim', !evOn);
      const evMk = lblMarks.ev;
      if (evMk) evMk.obj.visible = evMk.line.visible = evMk.dot.visible = evOn;
      flow.set(p); requestRender();
    },
    setMode, get mode() { return mode; },
    setWeather(w) { if (w.cond) WXR.cond = w.cond; if (w.tod) WXR.tod = w.tod; updateSun(new Date()); },
    get az() { return +(azOf(cam.position) * 180 / Math.PI).toFixed(1); }, get frontAz() { return +(frontAz() * 180 / Math.PI).toFixed(1); },
    get wx() { return { ...WXR, night: fx.state.night }; },
    rot: { toggle() { rot.on ? stopRot() : startRot(); return rot.on; }, front: goFront, get on() { return rot.on; }, onChange(f) { rot.cb = f; f(rot.on); } },
    flowDebug: () => Object.fromEntries(Object.entries(flow.edges).map(([k, e]) => [k, +e.kw.toFixed(2)])),
    setView(pos, target) {
      stopRot();
      if (pos) cam.position.set(pos[0], pos[1], pos[2]);
      if (target) controls.target.set(target[0], target[1], target[2]);
      controls.update(); requestRender();
    },
    lookSigen(dist = 2.5) {
      const root = house.ev?.sigenstor?.root; if (!root) return false;
      root.updateMatrixWorld(true);
      const b = new THREE.Box3().setFromObject(root), c = b.getCenter(new THREE.Vector3());
      stopRot();
      controls.minDistance = 1.2;
      controls.target.copy(c);
      cam.position.set(c.x + 1.25, Math.max(c.y + 1.15, 1.55), c.z + 2.15);
      controls.update();
      cam.position.set(c.x + 1.25, Math.max(c.y + 1.15, 1.55), c.z + 2.15);
      controls.update();
      requestRender();
      const info = { c: c.toArray(), min: b.min.toArray(), max: b.max.toArray(), cam: cam.position.toArray() };
      window.__sigen = info; return info;
    },

    setActive(a) { active = a; if (a) { lastT = 0; poke(); resize(); requestRender(); } },
    sunNow: () => sunPos(bkk(new Date()), bkk(new Date()).min),
  };
}
