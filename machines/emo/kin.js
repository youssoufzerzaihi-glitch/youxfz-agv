// EMO desktop robot animation timeline. Pure function of t (seconds): every
// pose, expression and readout derives from it, so the live page, the panels
// and a captured film can never disagree. Loop: idle -> walk -> dance ->
// sleepy (charging) -> exploded teardown -> reassemble.

export const DURATION = 28;
const TAU = Math.PI * 2;
const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
const clamp01 = (x) => clamp(x, 0, 1);
const smoother = (x) => { const u = clamp01(x); return u * u * u * (u * (u * 6 - 15) + 10); };
const win = (t, a, b, f = 0.8) => smoother((t - a) / f) * (1 - smoother((t - b) / f));

// battery: drains while active, charges during the sleepy segment on its pad
const BATT_SEGS = [
  {id: 'idle', t0: 0, t1: 5, rate: -0.05},
  {id: 'walk', t0: 5, t1: 11, rate: -0.5},
  {id: 'dance', t0: 11, t1: 17, rate: -0.45},
  {id: 'sleepy', t0: 17, t1: 21, rate: 2.5},
  {id: 'explode', t0: 21, t1: 28, rate: 0},
];
{
  let b = 94;
  for (const s of BATT_SEGS) { s.b0 = b; b = clamp(b + s.rate * (s.t1 - s.t0), 5, 100); }
}
const batteryAt = (t) => {
  const s = BATT_SEGS.find((g) => t >= g.t0 && t < g.t1) || BATT_SEGS[0];
  return clamp(s.b0 + s.rate * (t - s.t0), 5, 100);
};

export function poseAt(time) {
  const t = ((time % DURATION) + DURATION) % DURATION;
  const walkW = win(t, 5, 11, 0.8), danceW = win(t, 11, 17, 0.8), sleepyW = win(t, 17, 21, 0.9);
  const idleW = clamp01(1 - Math.max(walkW, danceW, sleepyW));
  const step = t * TAU * 1.7, ph2 = t * TAU * 2.2;
  const pulseUp = (ph) => Math.pow(Math.max(0, Math.sin(ph)), 1.5);

  const footL = {
    lift: pulseUp(step) * 0.10 * walkW + pulseUp(ph2) * 0.07 * danceW,
    swing: Math.sin(step) * 0.45 * walkW + Math.sin(ph2) * 0.28 * danceW,
    xOff: Math.sin(ph2) * 0.055 * danceW,
  };
  const footR = {
    lift: pulseUp(step + Math.PI) * 0.10 * walkW + pulseUp(ph2 + Math.PI) * 0.07 * danceW,
    swing: Math.sin(step + Math.PI) * 0.45 * walkW + Math.sin(ph2 + Math.PI) * 0.28 * danceW,
    xOff: -Math.sin(ph2) * 0.055 * danceW,
  };

  let explode = 0;
  if (t >= 21 && t < 22.5) explode = smoother((t - 21) / 1.5);
  else if (t >= 22.5 && t < 26) explode = 1;
  else if (t >= 26) explode = 1 - smoother((t - 26) / 2);

  let eyeOpen = 1;
  const bp = t % 3.4;
  if (bp < 0.18) eyeOpen = 1 - Math.sin(Math.PI * bp / 0.18);
  eyeOpen *= 1 - 0.72 * sleepyW * (0.65 + 0.35 * Math.sin(t * 0.9));
  eyeOpen = clamp(eyeOpen, 0.08, 1);

  const expr = sleepyW > 0.5 ? 'sleepy'
    : danceW > 0.5 ? 'music'
    : (t >= 21 && t < 22.6) ? 'surprise' : 'happy';
  const mode = explode > 0.03 ? 'explode'
    : sleepyW > 0.5 ? 'sleepy'
    : danceW > 0.5 ? 'dance'
    : walkW > 0.5 ? 'walk' : 'idle';

  const headYaw = Math.sin(t * 0.85) * 0.5 * idleW
    + Math.sin(step) * 0.07 * walkW
    + Math.sin(ph2 * 0.5) * 0.28 * danceW;

  return {
    yaw: Math.sin(t * 0.45) * 0.08 * idleW + Math.sin(ph2 * 0.5) * 0.16 * danceW,
    headYaw, headPitch: (0.34 + 0.09 * Math.sin(t * 1.15)) * sleepyW
      + Math.sin(ph2 * 2) * 0.07 * danceW - Math.abs(Math.sin(ph2)) * 0.05 * danceW,
    bodyY: Math.abs(Math.sin(step)) * 0.03 * walkW
      + Math.abs(Math.sin(ph2)) * 0.05 * danceW
      + Math.sin(t * 1.6) * 0.008 * idleW,
    bodyRoll: Math.sin(step) * 0.045 * walkW + Math.sin(ph2) * 0.12 * danceW,
    footL, footR,
    expr, eyeOpen,
    lookX: clamp(Math.sin(t * 0.85) * 0.7 * idleW + headYaw * 0.5, -1, 1),
    lookY: clamp(sleepyW * 0.9 + Math.sin(ph2) * 0.25 * danceW, -1, 1),
    pulse: danceW * (0.5 + 0.5 * Math.sin(ph2 * 2)),
    explode, battery: batteryAt(t), mode,
  };
}

export const EXPR_LABEL = {happy: 'سعيد', surprise: 'مندهش', sleepy: 'نعسان', music: 'يرقص ويغني'};
export const MODE_LABEL = {idle: 'في الخمول', walk: 'يمشي', dance: 'يرقص', sleepy: 'نائم على الشاحن', explode: 'متفكك'};
