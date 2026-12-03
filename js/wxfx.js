// Weather + day/night effects for the 3D hero (sunny / cloudy / rain × day / night).
// Pure presentation: the caller passes the live state {cond:'sunny'|'cloudy'|'rain', night:boolean}.
import * as THREE from 'three';

const PRE = {
  sunny:  { top: '#5aa9ec', mid: '#b4dcf6', bot: '#e3efe6', fog: 0xcfe3ee, hemi: 1.3, sun: 1.0, ground: 1.0, cloud: 5,  cc: 0xffffff, ca: 0.92, rain: 0 },
  cloudy: { top: '#8d9fac', mid: '#bcc8cf', bot: '#cdd6d3', fog: 0xbdc7cc, hemi: 1.25, sun: 0.3, ground: 0.9, cloud: 14, cc: 0xdfe5e8, ca: 0.9, rain: 0 },
  rain:   { top: '#5d6a76', mid: '#808c96', bot: '#98a2a5', fog: 0x8c979e, hemi: 1.0, sun: 0.1, ground: 0.72, cloud: 16, cc: 0x9aa4ad, ca: 0.95, rain: 1 },
};
const NIGHT = {
  sunny:  { top: '#040916', mid: '#0b1938', bot: '#1b2a4a', fog: 0x0a1330, hemi: 0.6, sun: 1, ground: 0.36, cloud: 2,  cc: 0x3a4a6d, ca: 0.55, rain: 0, stars: 1 },
  cloudy: { top: '#0a101c', mid: '#18202f', bot: '#25303f', fog: 0x131b2a, hemi: 0.55, sun: 1, ground: 0.33, cloud: 11, cc: 0x4a566a, ca: 0.8, rain: 0, stars: 0 },
  rain:   { top: '#070b13', mid: '#111823', bot: '#1c2531', fog: 0x0f1620, hemi: 0.5, sun: 1, ground: 0.28, cloud: 13, cc: 0x3a4454, ca: 0.9, rain: 1, stars: 0 },
};

function cloudTex() {
  const c = document.createElement('canvas'); c.width = c.height = 128; const x = c.getContext('2d');
  for (const [px, py, r] of [[64, 70, 40], [38, 78, 28], [92, 78, 30], [56, 52, 30], [80, 56, 26]]) {
    const g = x.createRadialGradient(px, py, 2, px, py, r); g.addColorStop(0, 'rgba(255,255,255,.95)'); g.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = g; x.fillRect(0, 0, 128, 128);
  }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}
function glowTex(col) {
  const c = document.createElement('canvas'); c.width = c.height = 64; const x = c.getContext('2d'); const g = x.createRadialGradient(32, 32, 2, 32, 32, 32);
  g.addColorStop(0, col); g.addColorStop(1, 'rgba(0,0,0,0)'); x.fillStyle = g; x.fillRect(0, 0, 64, 64); return new THREE.CanvasTexture(c);
}

export function createWeatherFx({ scene, renderer, hemi, sunLight, center, groundMats, house, getCamera }) {
  const st = { cond: 'sunny', night: false };
  // ---- sky
  const skyC = document.createElement('canvas'); skyC.width = 4; skyC.height = 256; const skyG = skyC.getContext('2d');
  const skyTex = new THREE.CanvasTexture(skyC); skyTex.colorSpace = THREE.SRGBColorSpace; scene.background = skyTex;
  // ---- clouds: high + far, and always kept on the far side of the house so they never sit between the camera and the house (the old close, huge sprites looked like fog)
  const ct = cloudTex(), clouds = [];
  const cg = new THREE.Group(); scene.add(cg);
  for (let i = 0; i < 18; i++) {
    const m = new THREE.SpriteMaterial({ map: ct, transparent: true, depthWrite: false, depthTest: true, fog: false, opacity: 0.72 });
    const s = new THREE.Sprite(m);
    s.userData = { a: (i / 18) * Math.PI * 2 + (i % 5) * 0.25, d: 64 + (i * 11 % 22), y: 38 + (i * 5 % 12), sp: 0.003 + (i % 5) * 0.0012, sc: 10 + (i * 7 % 8) };
    cg.add(s); clouds.push(s);
  }
  function placeClouds(dt) {
    const cam = typeof getCamera === 'function' ? getCamera() : null;
    let camAng = 0, high = false;
    if (cam) {
      const dx = cam.position.x - center.x, dz = cam.position.z - center.z;
      camAng = Math.atan2(dz, dx);
      const elev = Math.atan2(cam.position.y - center.y, Math.max(Math.hypot(dx, dz), 0.01));
      high = elev > 0.7;
    }
    for (const s of clouds) {
      if (!s.visible) continue;
      const u = s.userData;
      if (dt) u.a += u.sp * dt * (st.cond === 'rain' ? 1.6 : 1);
      let ang = u.a;
      if (cam) {
        let diff = ang - camAng;
        while (diff > Math.PI) diff -= Math.PI * 2;
        while (diff < -Math.PI) diff += Math.PI * 2;
        if (Math.abs(diff) < Math.PI * 0.58) ang = camAng + Math.PI - Math.sign(diff || 1) * Math.min(Math.abs(diff), 1.15);
      }
      s.position.set(center.x + Math.cos(ang) * (high ? u.d + 18 : u.d), high ? u.y + 8 : u.y, center.z + Math.sin(ang) * (high ? u.d + 18 : u.d));
    }
  }
  // ---- rain
  const RN = 1800, box = { x: 60, y: 34, z: 60 };
  const rpos = new Float32Array(RN * 6), rv = new Float32Array(RN);
  for (let i = 0; i < RN; i++) { const x = (Math.random() - 0.5) * box.x, y = Math.random() * box.y, z = (Math.random() - 0.5) * box.z; rv[i] = 22 + Math.random() * 10; rpos.set([x, y, z, x - 0.05, y + 0.9, z], i * 6); }
  const rgeo = new THREE.BufferGeometry(); rgeo.setAttribute('position', new THREE.BufferAttribute(rpos, 3));
  const rmat = new THREE.LineBasicMaterial({ color: 0xbcd6ff, transparent: true, opacity: 0.55, depthWrite: false, fog: false });
  const rain = new THREE.LineSegments(rgeo, rmat); rain.frustumCulled = false; rain.position.set(center.x, 0, center.z); rain.visible = false; scene.add(rain);
  // ---- stars + moon
  const SN = 420, spos = new Float32Array(SN * 3);
  for (let i = 0; i < SN; i++) { const u = Math.random() * Math.PI * 2, v = Math.random() * 0.45 + 0.04, r = 240; spos.set([Math.cos(u) * Math.cos(v) * r, Math.sin(v) * r, Math.sin(u) * Math.cos(v) * r], i * 3); }
  const sgeo = new THREE.BufferGeometry(); sgeo.setAttribute('position', new THREE.BufferAttribute(spos, 3));
  const stars = new THREE.Points(sgeo, new THREE.PointsMaterial({ color: 0xffffff, size: 2.6, sizeAttenuation: false, transparent: true, opacity: 0.9, fog: false, depthWrite: false }));
  stars.position.set(center.x, 0, center.z); stars.visible = false; scene.add(stars);
  const moon = new THREE.Mesh(new THREE.SphereGeometry(3.2, 24, 16), new THREE.MeshBasicMaterial({ color: 0xf4f1e2, fog: false }));
  const mglow = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex('rgba(190,205,255,.75)'), depthWrite: false, fog: false, transparent: true })); mglow.scale.set(16, 16, 1); moon.add(mglow);
  moon.position.set(center.x - 36, 27, center.z - 78); moon.visible = false; scene.add(moon);
  // ---- house lights at night
  const lights = [];
  for (const [x, y, z, i] of [[5, 3.2, 12, 14], [12.5, 3.0, 12.5, 14], [8, 7.4, 12, 10], [16, 1.6, 6, 8]]) {
    const p = new THREE.PointLight(0xffc27a, 0, 22, 1.6); p.position.set(x, y, z); scene.add(p); lights.push([p, i]);
  }
  const glass = new Set(); house?.root?.traverse(o => { if (o.name?.startsWith('glass:') && o.material) glass.add(o.material); });
  const gBase = [...glass].map(m => ({ m, e: m.emissive.clone(), i: m.emissiveIntensity }));
  const baseCol = groundMats.map(m => m.color.clone());
  let wetUntilRain = false;

  function drawSky(p) {
    const g = skyG.createLinearGradient(0, 0, 0, 256); g.addColorStop(0, p.top); g.addColorStop(0.55, p.mid); g.addColorStop(1, p.bot);
    skyG.fillStyle = g; skyG.fillRect(0, 0, 4, 256); skyTex.needsUpdate = true;
  }
  function set(next) {
    const cond = PRE[next.cond] ? next.cond : 'sunny', night = !!next.night;
    if (cond === st.cond && night === st.night && st.init) return false;
    st.cond = cond; st.night = night; st.init = true;
    const p = (night ? NIGHT : PRE)[cond];
    drawSky(p); if (scene.fog) scene.fog = null;
    groundMats.forEach((m, i) => { m.color.copy(baseCol[i]).multiplyScalar(p.ground); m.roughness = cond === 'rain' ? 0.55 : 1; });
    clouds.forEach((s, i) => { const on = i < p.cloud; s.visible = on; s.material.color.setHex(p.cc); s.material.opacity = p.ca * (cond === 'sunny' ? 0.7 : 0.68); const k = cond === 'sunny' ? 0.75 : 0.95; s.scale.set(s.userData.sc * k * 1.35, s.userData.sc * k * 0.75, 1); });
    placeClouds(0);
    rain.visible = !!p.rain; rmat.color.setHex(night ? 0x8fa6cf : 0xcfe0ff); rmat.opacity = night ? 0.5 : 0.6;
    stars.visible = !!p.stars; moon.visible = false; // moon is a CSS overlay on the hero (the 3D camera never looks at that part of the sky) mglow.material.opacity = cond === 'cloudy' ? 0.35 : 0.9;
    for (const [pl, i] of lights) pl.intensity = night ? i : 0;
    for (const g of gBase) { if (night) { g.m.emissive.setHex(0xffc878); g.m.emissiveIntensity = 0.85; } else { g.m.emissive.copy(g.e); g.m.emissiveIntensity = g.i; } }
    return true;
  }
  // multiply the base sun/hemi lighting computed by scene.updateSun()
  function light() {
    const p = (st.night ? NIGHT : PRE)[st.cond];
    hemi.intensity = p.hemi;
    if (st.night) { hemi.color.setHex(0x6c7fb8); hemi.groundColor.setHex(0x1a2433); sunLight.color.setHex(0x9fb4ff); sunLight.intensity = st.cond === 'sunny' ? 0.55 : 0.28; }
    else { hemi.color.setHex(0xffffff); hemi.groundColor.setHex(0x3e5a44); sunLight.intensity *= p.sun; }
  }
  function tick(t, dt) {
    placeClouds(dt);
    if (rain.visible) {
      const a = rgeo.attributes.position.array, wind = st.cond === 'rain' ? 0.8 : 0;
      for (let i = 0; i < RN; i++) { const j = i * 6; let y = a[j + 1] - rv[i] * dt; if (y < 0) y += box.y; a[j + 1] = y; a[j + 4] = y + 0.9; a[j] -= wind * dt; a[j + 3] = a[j] - 0.05; }
      rgeo.attributes.position.needsUpdate = true;
    }
    if (stars.visible) stars.material.opacity = 0.75 + 0.2 * Math.sin(t / 700);
  }
  return { set, light, tick, get state() { return st; }, get animating() { return rain.visible || clouds.some(c => c.visible); }, moon, hasMoon: () => moon.visible };
}
