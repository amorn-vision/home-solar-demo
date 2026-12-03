// One EV-charger status for both the EV card and the 3D hero: 'charging' | 'plugged' | 'off'.
// Works with simulator snapshots and Home Hub /api/live (power, state text, or plugged/connected flags).
// Test override: ?ev=charging | ?ev=plugged | ?ev=off
export function evStatus(e = {}) {
  const st = String(e.state || '').toLowerCase();
  const p = e.power_kw || 0;
  if (p < -0.05) return 'discharging'; // V2H: EVDC power is signed, negative = car → house
  if (p > 0.05) return 'charging';
  if (st.includes('charging') && !st.includes('dis') && Math.abs(p) > 0.05) return 'charging';
  // Do not treat leftover "Discharging" / V2H text as active when power is ~0
  if (e.plugged === true || e.connected === true || e.vehicle_connected === true || /plug|connect|prepar|finish|wait|suspend|complete|full|occupied/.test(st)) return 'plugged';
  return 'off';
}
const OVR = typeof location !== 'undefined' ? new URLSearchParams(location.search).get('ev') : null;
export function applyEv(s) {
  if (!s?.ev) return s;
  const e = s.ev;
  if (OVR === 'charging') Object.assign(e, { state: 'Charging', state_th: 'กำลังชาร์จ', power_kw: e.power_kw > 0.05 ? e.power_kw : 7.2, vehicle_soc_pct: e.vehicle_soc_pct ?? 64 });
  else if (OVR === 'plugged') Object.assign(e, { state: 'Plugged', state_th: 'เสียบสายแล้ว · ไม่ได้ชาร์จ', power_kw: 0, vehicle_soc_pct: e.vehicle_soc_pct ?? 64 });
  else if (OVR === 'off') Object.assign(e, { state: 'Idle', state_th: 'ว่าง', power_kw: 0, vehicle_soc_pct: null });
  if (OVR && s.power_kw) s.power_kw.ev = e.power_kw;
  const idle = Math.abs(e.power_kw || 0) < 0.05 && OVR !== 'charging' && OVR !== 'plugged';
  if (idle) {
    e.power_kw = 0;
    e.state = 'Idle';
    e.state_th = 'ว่าง';
    e.status = 'off';
    if (s.power_kw) s.power_kw.ev = 0;
    return s;
  }
  e.status = evStatus(e);
  if (e.status === 'discharging' && !/V2H|จ่าย/.test(e.state_th || '')) e.state_th = 'จ่ายไฟเข้าบ้าน (V2H)';
  return s;
}
