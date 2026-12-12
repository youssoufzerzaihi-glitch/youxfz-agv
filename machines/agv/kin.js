// AGV differential-drive kinematics + mission timeline. Pure math, no three.js.
// Units: metres, seconds, radians. One input (time) -> pose + every readout,
// so the live page, the panels and a captured film can never disagree.

export const LOOP = {hx: 2.6, hz: 1.6, r: 0.9}; // guide-loop half extents + corner radius
export const DIM = {
  len: 1.15, wid: 0.75, bodyH: 0.24, bodyBaseY: 0.10,
  deckY: 0.36, // top surface of the load deck
  wheelR: 0.09, wheelW: 0.055, track: 0.62,
  lidarX: 0.40, lidarY: 0.58, // local LiDAR position (front, high)
  vmax: 1.3,
};
export const CONV_Y = 0.30; // conveyor roller-top height
export const LOAD_CONV = {x: -1.2, z: LOOP.hz + 0.85};
export const DROP_CONV = {x: 1.2, z: -LOOP.hz - 0.85};
export const DROP_AWAY = {x: 1.2, z: -LOOP.hz - 2.0};

const TAU = Math.PI * 2;
const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
const clamp01 = (x) => clamp(x, 0, 1);
const smoother = (x) => { const u = clamp01(x); return u * u * u * (u * (u * 6 - 15) + 10); };
const smootherDeriv = (x) => { const u = clamp01(x); return 30 * u * u * (1 - u) * (1 - u); };
const wrapPi = (a) => ((a + Math.PI) % TAU + TAU) % TAU - Math.PI;

// ---------------------------------------------------------------- guide path
// Rounded-rectangle loop, traversed south -> east -> north -> west.
function buildPath() {
  const {hx, hz, r} = LOOP;
  const xs = hx - r, zs = hz - r;
  const pts = [];
  const push = (x, z) => {
    const n = pts.length;
    if (!n || Math.hypot(x - pts[n - 1][0], z - pts[n - 1][1]) > 1e-6) pts.push([x, z]);
  };
  const line = (x0, z0, x1, z1) => {
    const n = Math.max(1, Math.round(Math.hypot(x1 - x0, z1 - z0) / 0.05));
    for (let i = 0; i <= n; i++) push(x0 + (x1 - x0) * i / n, z0 + (z1 - z0) * i / n);
  };
  const arc = (cx, cz, a0, a1) => {
    const n = Math.max(4, Math.round(Math.abs(a1 - a0) / 0.045));
    for (let i = 0; i <= n; i++) { const a = a0 + (a1 - a0) * i / n; push(cx + r * Math.cos(a), cz + r * Math.sin(a)); }
  };
  line(-xs, hz, xs, hz);
  arc(xs, zs, Math.PI / 2, 0);
  line(hx, zs, hx, -zs);
  arc(xs, -zs, 0, -Math.PI / 2);
  line(xs, -hz, -xs, -hz);
  arc(-xs, -zs, -Math.PI / 2, -Math.PI);
  line(-hx, -zs, -hx, zs);
  arc(-xs, zs, Math.PI, Math.PI / 2);
  if (pts.length > 1 && Math.hypot(pts[pts.length - 1][0] - pts[0][0], pts[pts.length - 1][1] - pts[0][1]) < 1e-9) pts.pop();

  const n = pts.length;
  const SS = [0];
  for (let i = 1; i < n; i++) SS.push(SS[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]));
  const L = SS[n - 1] + Math.hypot(pts[0][0] - pts[n - 1][0], pts[0][1] - pts[n - 1][1]);
  const raw = [];
  for (let i = 0; i < n; i++) {
    const a = pts[(i - 1 + n) % n], b = pts[(i + 1) % n];
    raw.push(Math.atan2(b[1] - a[1], b[0] - a[0]));
  }
  const THU = [raw[0]];
  for (let i = 1; i < n; i++) THU.push(THU[i - 1] + wrapPi(raw[i] - raw[i - 1]));
  const thEnd = THU[n - 1] + wrapPi(raw[0] - raw[n - 1]); // unwrapped heading back at s = L
  return {pts, SS, THU, thEnd, L, n};
}
const PATH = buildPath();
export const PATH_LEN = PATH.L;

/** Point + unwrapped heading + dtheta/ds at arc length s (any real s, wraps). */
export function pointAt(sAny) {
  const {pts, SS, THU, thEnd, L, n} = PATH;
  const s = ((sAny % L) + L) % L;
  let lo = 0, hi = n - 1;
  while (lo < hi) { const mid = (lo + hi + 1) >> 1; if (SS[mid] <= s) lo = mid; else hi = mid - 1; }
  const i = lo, j = (i + 1) % n;
  const s0 = SS[i], s1 = i < n - 1 ? SS[i + 1] : L;
  const segL = Math.max(1e-9, s1 - s0), k = (s - s0) / segL;
  const th0 = THU[i], th1 = i < n - 1 ? THU[i + 1] : thEnd;
  return {
    x: pts[i][0] + (pts[j][0] - pts[i][0]) * k,
    z: pts[i][1] + (pts[j][1] - pts[i][1]) * k,
    th: th0 + (th1 - th0) * k,
    dthdS: (th1 - th0) / segL,
  };
}
export const pathSamples = () => PATH.pts.map(([x, z], i) => ({x, z, th: PATH.THU[i]}));

function nearestS(x, z) {
  let best = 0, bd = Infinity;
  PATH.pts.forEach(([px, pz], i) => { const d = (px - x) ** 2 + (pz - z) ** 2; if (d < bd) { bd = d; best = i; } });
  return PATH.SS[best];
}

// ------------------------------------------------------------------- stations
const STATION_DEFS = [
  {id: 'load', name: 'التحميل', at: [-1.2, LOOP.hz], dwell: 3.0},
  {id: 'charge', name: 'الشحن', at: [LOOP.hx, 0], dwell: 4.0},
  {id: 'drop', name: 'التفريغ', at: [1.2, -LOOP.hz], dwell: 3.0},
];
export const STATIONS = STATION_DEFS.map((d) => {
  const s = nearestS(d.at[0], d.at[1]);
  const p = pointAt(s);
  return {...d, s, x: p.x, z: p.z, th: p.th};
});

// --------------------------------------------------------------- mission plan
// Alternating dwells and drives. Drive duration keeps peak speed (smootherstep
// derivative peak = 1.875 * L / T) at or below DIM.vmax.
const BATTERY_START = 82;
const SEGMENTS = [];
{
  let t = 0, batt = BATTERY_START;
  for (let i = 0; i < STATIONS.length; i++) {
    const st = STATIONS[i];
    const rate = st.id === 'charge' ? 3.2 : -0.03;
    SEGMENTS.push({kind: 'dwell', station: st, s0: st.s, t0: t, t1: t + st.dwell, batt0: batt, rate});
    batt = clamp(batt + rate * st.dwell, 4, 100); t += st.dwell;
    const next = STATIONS[(i + 1) % STATIONS.length];
    let len = next.s - st.s; if (len <= 0) len += PATH.L;
    const dur = Math.max(2.4, 1.875 * len / DIM.vmax);
    SEGMENTS.push({kind: 'drive', from: st, to: next, s0: st.s, len, t0: t, t1: t + dur, batt0: batt, rate: -0.5});
    batt = clamp(batt - 0.5 * dur, 4, 100); t += dur;
  }
}
export const DURATION = SEGMENTS[SEGMENTS.length - 1].t1;
const S_LOAD = STATIONS[0].s;

// The tote (load box): slides on at LOAD, rides, slides off at DROP, slides away
// down the far conveyor and a fresh one fades in at the load conveyor before
// the cycle wraps, so the loop is continuous.
function toteAt(seg, u, p) {
  const deck = {x: p.x, z: p.z, y: DIM.deckY, rot: p.th, opacity: 1};
  const lerp2 = (A, B, k) => ({x: A.x + (B.x - A.x) * k, z: A.z + (B.z - A.z) * k});
  if (seg.kind === 'dwell' && seg.station.id === 'load') {
    const k = smoother((u - 0.12) / 0.76), c = lerp2(LOAD_CONV, p, k);
    return {x: c.x, z: c.z, y: CONV_Y + (DIM.deckY - CONV_Y) * k, rot: p.th, opacity: 1};
  }
  if (seg.kind === 'dwell' && seg.station.id === 'drop') {
    const k = smoother((u - 0.12) / 0.76), c = lerp2(p, DROP_CONV, k);
    return {x: c.x, z: c.z, y: DIM.deckY + (CONV_Y - DIM.deckY) * k, rot: p.th, opacity: 1};
  }
  if (seg.kind === 'drive' && seg.from.id === 'drop') {
    if (u < 0.45) {
      const k = smoother(u / 0.45), c = lerp2(DROP_CONV, DROP_AWAY, k);
      return {x: c.x, z: c.z, y: CONV_Y, rot: Math.PI, opacity: 1 - smoother((u - 0.28) / 0.17)};
    }
    if (u > 0.72) return {x: LOAD_CONV.x, z: LOAD_CONV.z, y: CONV_Y, rot: 0, opacity: smoother((u - 0.72) / 0.28)};
    return {x: DROP_AWAY.x, z: DROP_AWAY.z, y: CONV_Y, rot: Math.PI, opacity: 0};
  }
  return deck;
}

/**
 * Full pose + readouts at time t (seconds, wraps over the mission).
 * Wheel angles are closed-form: dist_R = s + track/2 * theta_unwrapped(s).
 */
export function poseAt(time) {
  const tt = ((time % DURATION) + DURATION) % DURATION;
  const seg = SEGMENTS.find((g) => tt >= g.t0 && tt < g.t1) || SEGMENTS[0];
  const u = clamp01((tt - seg.t0) / (seg.t1 - seg.t0));
  let a, v = 0, mode;
  if (seg.kind === 'dwell') { a = seg.s0; mode = seg.station.id; }
  else { a = seg.s0 + smoother(u) * seg.len; v = seg.len / (seg.t1 - seg.t0) * smootherDeriv(u); mode = 'drive'; }
  const p = pointAt(a);
  const thU = p.th - (a >= PATH.L ? TAU : 0); // continuous across the s = L seam
  const omega = v * p.dthdS;
  const phiR = (a + DIM.track / 2 * thU) / DIM.wheelR;
  const phiL = (a - DIM.track / 2 * thU) / DIM.wheelR;
  const toRpm = (w) => w / DIM.wheelR * 60 / TAU;
  return {
    x: p.x, z: p.z, th: thU,
    v, omega, phiL, phiR,
    rpmL: toRpm(v - omega * DIM.track / 2),
    rpmR: toRpm(v + omega * DIM.track / 2),
    battery: clamp(seg.batt0 + seg.rate * (tt - seg.t0), 4, 100),
    mode,
    station: seg.kind === 'dwell' ? seg.station : seg.to,
    dist: a - S_LOAD,
    scan: (tt * TAU * 1.5) % TAU,
    tote: toteAt(seg, u, p),
  };
}
export const MODE_LABEL = {drive: 'في الطريق', load: 'التحميل', charge: 'الشحن', drop: 'التفريغ'};
