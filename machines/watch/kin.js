// Mechanical watch movement kinematics. Pure function of (t, wt):
//   t  = timeline seconds (segments, explode, reserve)
//   wt = watch-mechanism seconds (balance oscillations, gear train, hands)
// At 1x, wt advances 1s per real second: balance 4 Hz = 28,800 vph,
// escape wheel 1 rev / 6 s, fourth wheel 1 rev / 60 s (seconds hand),
// third / center / barrel step down by the usual train ratios 7.5 / 8 / 8
// (barrel = 1 rev / 8 h). The page runs wt slower by default so the beating
// escapement stays legible; the panel always states the real rate.

export const DURATION = 28;
export const BEATS_PER_HOUR = 28800;
const TAU = Math.PI * 2;
const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
const clamp01 = (x) => clamp(x, 0, 1);
const smoother = (x) => { const u = clamp01(x); return u * u * u * (u * (u * 6 - 15) + 10); };

export function poseAt(t, wt) {
  const tt = ((t % DURATION) + DURATION) % DURATION;

  // balance: 4 Hz oscillation, +/-260 degrees amplitude
  const balPhase = TAU * 4 * wt;
  const balanceAngle = 4.54 * Math.sin(balPhase);

  // escape wheel: 15 teeth, advances half a tooth pitch per beat (8 beats/s),
  // smoothed inside each beat so the stepping stays visible in slow motion
  const beats = wt * 8;
  const bi = Math.floor(beats), bf = beats - bi;
  const escapeMag = (bi + smoother(bf)) * (TAU / 48);
  const fourthMag = escapeMag / 10;
  const thirdMag = fourthMag / 7.5;
  const centerMag = thirdMag / 8;
  const barrelMag = centerMag / 8;

  // pallet fork snaps between its two banking pins with the balance swing
  const palletAngle = 0.13 * Math.tanh(Math.sin(balPhase) * 2.5);

  // hands start at the classic 10:10:35 and advance with watch time
  const totalSec = 10 * 3600 + 10 * 60 + 35 + wt;

  let explode = 0;
  if (tt >= 20 && tt < 22) explode = smoother((tt - 20) / 2);
  else if (tt >= 22 && tt < 26) explode = 1;
  else if (tt >= 26) explode = 1 - smoother((tt - 26) / 2);

  const reserve = tt < 20 ? 84 - 0.45 * tt : 75 + 9 * smoother((tt - 20) / 8);

  return {
    balanceAngle,
    escapeRot: -escapeMag,
    fourthRot: fourthMag,
    thirdRot: -thirdMag,
    centerRot: centerMag,
    barrelRot: -barrelMag,
    palletAngle,
    breath: Math.sin(balPhase),
    hourAngle: ((totalSec / 3600) % 12) / 12 * TAU,
    minAngle: ((totalSec / 60) % 60) / 60 * TAU,
    secAngle: (totalSec % 60) / 60 * TAU,
    explode, reserve,
    mode: explode > 0.03 ? 'explode' : 'run',
    beatsPerHour: BEATS_PER_HOUR,
    wt,
  };
}

export const MODE_LABEL = {run: 'يعمل', explode: 'متفكك'};
