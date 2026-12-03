// Pitch/demo UI layer: themes + brand slot, weather & time switcher (real weather via Open-Meteo),
// demo energy scenarios (incl. EV → home), rotation buttons, fullscreen.
import { LAT, LON } from './sim.js?v=20261203h';
const $ = s => document.querySelector(s);
const Q = new URLSearchParams(location.search);
const ls = { get: k => { try { return localStorage.getItem(k); } catch { return null; } }, set: (k, v) => { try { localStorage.setItem(k, v); } catch {} } };

// ================= themes + brand =================
// To add a theme: add a row here + a `html[data-theme=<id>]` block in style.css (+ optional brand below).
export const THEMES = [
  { id: 'light', name: 'สว่าง', sw: ['#f3f5f4', '#ffffff', '#13865f'] },
  { id: 'dark', name: 'มืด', sw: ['#0f1418', '#182027', '#3ccf91'] },
  { id: 'tech', name: 'Cyber HUD', sw: ['#050a14', '#0b1b30', '#22e5ff'] },
  { id: 'aurora', name: 'Aurora Glass', sw: ['#140a33', '#2a1b5c', '#7cf4d0'] },
  { id: 'banana', name: 'Banana Solar', sw: ['#ffffff', '#111111', '#ffdd00'] },
  { id: 'os', name: 'ตาม OS', sw: ['#f3f5f4', '#0f1418', '#13865f'] },
];
// Brand slot (header logo). Official Banana Solar logo downloaded from bnnsolar.in.th (not redrawn). Amorn Vision = our own mark.
export const BRANDS = {
  none: { name: 'ไม่แสดงโลโก้' },
  amorn: { name: 'Amorn Vision', logo: './brand/amorn-vision-logo.png', alt: 'Amorn Vision', h: 38 },
  banana: { name: 'Banana Solar', logo: './brand/banana-solar-logo.webp', alt: 'BaNANA Solar', h: 40, url: 'https://bnnsolar.in.th/th' },
};
const BRAND_THEME = { banana: 'banana' };
let theme = 'light', brand = 'none';
export function setBrand(b, save = true) {
  if (!BRANDS[b]) b = 'none'; brand = b; if (save) ls.set('he.brand', b);
  const slot = $('#brandSlot'), B = BRANDS[b];
  slot.innerHTML = B.logo ? `<img src="${B.logo}" alt="${B.alt}" style="height:${B.h}px">` : ''; slot.hidden = !B.logo; document.documentElement.dataset.brand = b;
  document.querySelectorAll('[data-brand-btn]').forEach(x => x.classList.toggle('on', x.dataset.brandBtn === b));
}
export function setTheme(t, opts = {}) {
  if (!THEMES.some(x => x.id === t)) t = 'light'; theme = t; document.documentElement.dataset.theme = t; ls.set('he.theme', t);
  document.querySelectorAll('[data-theme-btn]').forEach(b => b.classList.toggle('on', b.dataset.themeBtn === t));
  const m = document.querySelector('meta[name=theme-color]'); if (m) m.content = getComputedStyle(document.documentElement).getPropertyValue('--bg').trim();
  if (opts.brandSync !== false) { if (BRAND_THEME[t]) setBrand(BRAND_THEME[t]); else if (brand === 'banana') setBrand('none'); }
}
const pickerHtml = () => `<div class="th-grid">${THEMES.map(t => `<button class="th-sw" data-theme-btn="${t.id}" title="${t.name}"><span class="th-chip" style="background:linear-gradient(135deg,${t.sw[0]} 0 42%,${t.sw[1]} 42% 70%,${t.sw[2]} 70%)"></span><em>${t.name}</em></button>`).join('')}</div>
  <div class="br-row"><b>โลโก้</b><div class="seg sm">${Object.entries(BRANDS).map(([k, v]) => `<button data-brand-btn="${k}">${v.name}</button>`).join('')}</div></div>`;
export function initThemes() {
  document.querySelectorAll('.theme-picker').forEach(el => { el.innerHTML = pickerHtml(); });
  document.addEventListener('click', e => {
    const t = e.target.closest('[data-theme-btn]'); if (t) { setTheme(t.dataset.themeBtn); return; }
    const b = e.target.closest('[data-brand-btn]'); if (b) { setBrand(b.dataset.brandBtn); return; }
    const pop = $('#themePop'); if (pop && !pop.hidden && !e.target.closest('#themePop') && !e.target.closest('#themeBtn')) pop.hidden = true;
  });
  $('#themeBtn').onclick = () => { const p = $('#themePop'); p.hidden = !p.hidden; };
  brand = Q.get('brand') || ls.get('he.brand') || 'none'; if (!BRANDS[brand]) brand = 'none';
  setTheme(Q.get('theme') || ls.get('he.theme') || 'light', { brandSync: false });
  setBrand(Q.get('brand') || (BRAND_THEME[theme] && !ls.get('he.brand') ? BRAND_THEME[theme] : brand), false);
  if (Q.get('theme') && BRAND_THEME[theme] && !Q.get('brand')) setBrand(BRAND_THEME[theme], false);
}

// ================= weather =================
const WX_TH = { sunny: ['☀️', 'แดดดี'], cloudy: ['⛅', 'ครึ้ม'], rain: ['🌧', 'ฝนตก'] };
export function createWeather(getScene, getSnap) {
  const W = { mode: Q.get('wx') || ls.get('he.wx') || 'auto', tod: Q.get('tod') || ls.get('he.tod') || 'auto', real: null, hint: null };
  const apply = () => {
    const sc = getScene(); if (!sc) return;
    const h = W.hint, cond = W.mode !== 'auto' ? W.mode : h?.wx || W.real?.cond || 'sunny', tod = W.tod !== 'auto' ? W.tod : h?.tod || 'auto';
    sc.setWeather({ cond, tod });
    const night = sc.wx.night, src = W.mode !== 'auto' || (h && h.wx) ? 'จำลอง' : W.real ? 'จริง' : 'ประมาณ';
    $('#wxChip').textContent = `${WX_TH[cond][0]} ${WX_TH[cond][1]} · ${night ? '🌙 กลางคืน' : '🌞 กลางวัน'}${W.real && src === 'จริง' ? ` · ${Math.round(W.real.t)}°C` : ''} · ${src}`;
    const hero = $('#hero'); hero.classList.toggle('wx-night', night); hero.dataset.wx = cond;
    document.querySelectorAll('[data-wx]').forEach(b => b.classList.toggle('on', b.dataset.wx === W.mode));
    document.querySelectorAll('[data-tod]').forEach(b => b.classList.toggle('on', b.dataset.tod === W.tod));
  };
  async function fetchReal() {
    try {
      const u = `https://api.open-meteo.com/v1/forecast?latitude=${LAT}&longitude=${LON}&current=temperature_2m,weather_code,cloud_cover,precipitation,is_day&timezone=Asia%2FBangkok`;
      const c = (await (await fetch(u, { cache: 'no-store' })).json()).current;
      const cond = c.weather_code >= 51 || c.precipitation > 0.2 ? 'rain' : c.weather_code === 3 || c.cloud_cover >= 55 ? 'cloudy' : 'sunny';
      W.real = { cond, t: c.temperature_2m, code: c.weather_code, cloud: c.cloud_cover, isDay: !!c.is_day }; apply();
    } catch (e) { console.info('weather fetch failed', e?.message); }
  }
  document.addEventListener('click', e => {
    const w = e.target.closest('[data-wx]'); if (w) { W.mode = w.dataset.wx; ls.set('he.wx', W.mode); if (W.mode === 'auto') { W.tod = 'auto'; ls.set('he.tod', 'auto'); } apply(); }
    const t = e.target.closest('[data-tod]'); if (t) { W.tod = t.dataset.tod; ls.set('he.tod', W.tod); apply(); }
  });
  fetchReal(); setInterval(fetchReal, 10 * 60e3);
  return { apply, setHint(h) { W.hint = h; apply(); }, get state() { return W; } };
}

// ================= demo scenarios (mock data only) =================
// kW; battery + = charge, ev + = charge / − = EV discharging into the house (V2H); grid is derived: home + ev + battery − pv (+ import / − export)
export const SCENARIOS = [
  { id: 'export', name: '☀️ แดดจัด · ขายไฟ', pv: 12.4, home: 1.6, battery: 4.8, ev: 0, soc: 62, evSoc: null, wx: 'sunny', tod: 'day' },
  { id: 'evchg', name: '🚗 ชาร์จรถด้วยโซลาร์', pv: 11.2, home: 1.8, battery: 1.2, ev: 7.2, soc: 81, evSoc: 58, wx: 'sunny', tod: 'day' },
  { id: 'cloud', name: '⛅ ครึ้ม · ใช้แบต+ซื้อไฟ', pv: 2.0, home: 4.6, battery: -2.2, ev: 0, soc: 54, evSoc: null, wx: 'cloudy', tod: 'day' },
  { id: 'rain', name: '🌧 ฝนตก · แบตช่วยบ้าน', pv: 0.7, home: 3.1, battery: -2.4, ev: 0, soc: 47, evSoc: null, wx: 'rain', tod: 'day' },
  { id: 'nightbat', name: '🌙 กลางคืน · ใช้ไฟจากแบต', pv: 0, home: 2.9, battery: -2.9, ev: 0, soc: 68, evSoc: null, wx: 'sunny', tod: 'night' },
  { id: 'nightev', name: '🌙 ชาร์จรถกลางคืน', pv: 0, home: 2.4, battery: -3.0, ev: 7.0, soc: 55, evSoc: 41, wx: 'cloudy', tod: 'night' },
  { id: 'v2h', name: '🔌 EV → บ้าน (V2H)', pv: 0, home: 3.2, battery: 0, ev: -3.2, soc: 22, evSoc: 74, wx: 'rain', tod: 'night' },
  { id: 'v2hpv', name: '🔌 EV + โซลาร์ → บ้าน', pv: 0.9, home: 4.1, battery: 0, ev: -3.2, soc: 12, evSoc: 70, wx: 'cloudy', tod: 'night' },
];
export function createScenarios(onChange, onHint) {
  const C = { id: Q.get('scn') || ls.get('he.scn') || 'cycle' }; const CYC = 12000;
  const cur = () => C.id === 'cycle' ? SCENARIOS[Math.floor(Date.now() / CYC) % SCENARIOS.length] : SCENARIOS.find(x => x.id === C.id) || null;
  let lastId = null;
  const mark = () => document.querySelectorAll('[data-scn]').forEach(b => b.classList.toggle('on', b.dataset.scn === C.id));
  document.addEventListener('click', e => { const b = e.target.closest('[data-scn]'); if (!b) return; C.id = b.dataset.scn; ls.set('he.scn', C.id); mark(); onChange(); });
  mark();
  return {
    html: `<button data-scn="cycle">▶ วนอัตโนมัติ</button>${SCENARIOS.map(s => `<button data-scn="${s.id}">${s.name}</button>`).join('')}<button data-scn="sim">ตามเวลาจริง (ตัวจำลอง)</button>`,
    apply(s) {
      const sc = cur(); const h = sc && C.id !== 'sim' ? { wx: sc.wx, tod: sc.tod } : null;
      if (sc?.id !== lastId) { lastId = sc?.id ?? null; onHint(h); }
      if (!sc) return s;
      const grid = sc.home + sc.ev + sc.battery - sc.pv, r = x => Math.round(x * 100) / 100, p = s.power_kw;
      Object.assign(p, { pv: sc.pv, home: sc.home, battery: sc.battery, grid: r(grid), ev: sc.ev });
      if (s.inverter) s.inverter.pv_kw = sc.pv;
      if (s.gateway) s.gateway.grid_kw = r(grid);
      s.battery.soc_pct = sc.soc; s.battery.state = sc.battery > 0.05 ? 'charging' : sc.battery < -0.05 ? 'discharging' : 'idle';
      const e = s.ev; e.power_kw = sc.ev; e.vehicle_soc_pct = sc.evSoc ?? null; e.plugged = sc.ev !== 0;
      e.state = sc.ev > 0.05 ? 'Charging' : sc.ev < -0.05 ? 'Discharging' : 'Idle'; e.state_th = sc.ev > 0.05 ? 'กำลังชาร์จ' : sc.ev < -0.05 ? 'จ่ายไฟเข้าบ้าน (V2H)' : 'ว่าง';
      s.scenario = sc.id; return s;
    },
  };
}

// ================= fullscreen (+ iPad/iPhone fallback) =================
export function initFullscreen(toast) {
  const el = document.documentElement, doc = document;
  const can = !!(el.requestFullscreen || el.webkitRequestFullscreen), isFs = () => !!(doc.fullscreenElement || doc.webkitFullscreenElement) || el.classList.contains('pfs');
  const sync = () => { const on = isFs(); el.classList.toggle('is-fs', on); $('#fsBtn').textContent = on ? '✕' : '⛶'; $('#fsBtn').title = on ? 'ออกจากเต็มจอ (F / Esc)' : 'เต็มจอ (F)'; };
  async function toggle() {
    if (isFs()) { if (doc.fullscreenElement || doc.webkitFullscreenElement) await (doc.exitFullscreen || doc.webkitExitFullscreen).call(doc); el.classList.remove('pfs'); sync(); return; }
    try { if (can && (doc.fullscreenEnabled !== false)) await (el.requestFullscreen || el.webkitRequestFullscreen).call(el, { navigationUI: 'hide' }); else throw 0; }
    catch { location.hash = '#home'; el.classList.add('pfs'); toast('โหมดเต็มจอแบบจำลอง (iPhone ไม่รองรับเต็มจอจริง) · เพิ่มลงหน้าจอโฮมเพื่อเต็มจอจริง'); }
    sync();
  }
  $('#fsBtn').onclick = toggle;
  ['fullscreenchange', 'webkitfullscreenchange'].forEach(ev => doc.addEventListener(ev, sync));
  addEventListener('keydown', e => {
    if (e.ctrlKey || e.metaKey || e.altKey || /INPUT|TEXTAREA|SELECT/.test(e.target.tagName)) return;
    if (e.key === 'f' || e.key === 'F') { e.preventDefault(); toggle(); }
    else if (e.key === 'Escape' && el.classList.contains('pfs')) { el.classList.remove('pfs'); sync(); }
  });
  sync();
}
