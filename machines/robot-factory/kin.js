// Robot factory discrete-event simulation (slot pipeline).
// Stations in flow order; each robot is assembled part by part, then sent to
// the teardown bay where it is exploded for QC and parked on the dispatch
// shelf. Throughput, utilization and the bottleneck all come out of this sim.

export const STATIONS = [
  {id: 'chassis', name: 'الهيكل', cycle: 7, note: 'لحام هيكل الألمنيوم وتركيب القدمين'},
  {id: 'battery', name: 'البطارية', cycle: 6, note: 'تركيب حزمة البطارية القابلة للشحن'},
  {id: 'board', name: 'اللوحة الأم', cycle: 8, note: 'تركيب اللوحة الأم والمعالج'},
  {id: 'screen', name: 'الشاشة والرأس', cycle: 6, note: 'تركيب الرأس والشاشة والكاميرا'},
  {id: 'test', name: 'الاختبار', cycle: 9, note: 'معايرة الوجه والحساسات — عنق الزجاجة غالباً'},
  {id: 'pack', name: 'التغليف', cycle: 5, note: 'صندوق الشحن والملصق'},
  {id: 'teardown', name: 'التفكيك', cycle: 6, note: 'تفكيك كامل لفحص الجودة ثم إعادة التجميع'},
];
export const ST_X = [-3.625, -2.175, -0.725, 0.725, 2.175, 3.625];
export const TEARDOWN_X = 4.85;
export const SPAWN_X = -4.7;
export const BELT_Y = 0.34, TEARDOWN_Y = 0.30, DISPATCH_Y = 0.18;
export const DISPATCH_SLOTS = [
  {x: 4.5, z: -1.5}, {x: 5.1, z: -1.5}, {x: 5.7, z: -1.5}, {x: 6.3, z: -1.5},
  {x: 4.5, z: -0.95}, {x: 5.1, z: -0.95}, {x: 5.7, z: -0.95}, {x: 6.3, z: -0.95},
];
const BELT_SPEED = 0.9, MIN_GAP = 0.48, SPAWN_EVERY = 3.2;
const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
export const smoother = (x) => { const u = clamp(x, 0, 1); return u * u * u * (u * (u * 6 - 15) + 10); };

export function defaultParams() {
  return {cycles: STATIONS.map((s) => s.cycle), machines: STATIONS.map(() => 1)};
}

export function createSim(params) {
  const P = params;
  let time = 0, spawnT = 0, nextId = 1, built = 0, torn = 0;
  const robots = [];
  const busyAcc = new Array(STATIONS.length).fill(0);
  const completions = [];

  const processPos = (i, lane) => {
    if (i === 6) return {x: TEARDOWN_X, z: lane === 0 ? 0 : 0.34};
    const two = P.machines[i] === 2;
    return {x: ST_X[i], z: two ? (lane === 0 ? -0.18 : 0.18) : 0};
  };
  const queuePos = (i, k) => ({x: (i === 6 ? TEARDOWN_X : ST_X[i]) - 0.52 * (k + 1), z: 0});

  function step(dt) {
    time += dt;
    spawnT -= dt;
    if (spawnT <= 0) {
      spawnT = SPAWN_EVERY;
      const blocked = robots.some((r) => r.x < SPAWN_X + 0.5);
      const stage0 = robots.filter((r) => r.stageIdx === 0).length;
      if (!blocked && stage0 < 3) {
        robots.push({
          id: nextId++, x: SPAWN_X, z: 0, yVis: BELT_Y,
          stageIdx: 0, state: 'move', assign: 'queue', lane: 0,
          progress: 0, targetX: SPAWN_X, targetZ: 0,
          teardownK: 0, tornCounted: false, faceOn: false,
          dispatchSlot: -1, moving: false,
        });
      }
    }

    // assignment: process slots first (front of queue), then buffer slots
    for (let i = 0; i < STATIONS.length; i++) {
      const cand = robots
        .filter((r) => r.stageIdx === i && r.state !== 'processing' && r.state !== 'done' && r.state !== 'toDispatch')
        .sort((a, b) => b.x - a.x);
      const busyLanes = new Set(
        robots.filter((r) => r.stageIdx === i && r.state === 'processing').map((r) => r.lane));
      const freeLanes = [];
      for (let m = 0; m < P.machines[i]; m++) if (!busyLanes.has(m)) freeLanes.push(m);
      let q = 0;
      for (const r of cand) {
        if (freeLanes.length) {
          r.lane = freeLanes.shift(); r.assign = 'process';
          const tp = processPos(i, r.lane); r.targetX = tp.x; r.targetZ = tp.z;
        } else {
          r.assign = 'queue';
          const qp = queuePos(i, q++); r.targetX = qp.x; r.targetZ = qp.z;
        }
      }
    }
    for (const r of robots) {
      if (r.state === 'toDispatch' || r.state === 'done') {
        const s = DISPATCH_SLOTS[r.dispatchSlot];
        if (s) { r.targetX = s.x; r.targetZ = s.z; }
      }
    }

    // movement along the belt (front robot first, keep a gap)
    const ordered = [...robots].sort((a, b) => b.x - a.x);
    for (const r of ordered) {
      if (r.state === 'done') { r.moving = false; continue; }
      let tx = r.targetX;
      for (const o of robots) {
        if (o !== r && o.x > r.x && Math.abs(o.z - r.targetZ) < 0.3) {
          tx = Math.min(tx, o.x - MIN_GAP);
        }
      }
      const dx = tx - r.x, dz = r.targetZ - r.z;
      const dist = Math.hypot(dx, dz);
      if (dist > 1e-4) {
        const len = Math.min(dist, BELT_SPEED * dt);
        r.x += dx / dist * len;
        r.z += dz / dist * len;
      }
      r.moving = dist > 0.08;
      const arrived = Math.hypot(r.targetX - r.x, r.targetZ - r.z) < 0.07;
      if (r.state !== 'processing' && r.assign === 'process' && arrived) {
        r.state = 'processing'; r.progress = 0;
      }
      if (r.state === 'toDispatch' && arrived) r.state = 'done';
    }

    // processing + station completion
    for (let i = 0; i < STATIONS.length; i++) {
      const busy = robots.filter((r) => r.stageIdx === i && r.state === 'processing');
      if (busy.length) busyAcc[i] += dt * (busy.length / P.machines[i]);
      for (const r of busy) {
        r.progress += dt / P.cycles[i];
        if (i === 6) {
          const p = r.progress;
          r.teardownK = p < 0.22 ? smoother(p / 0.22) : p < 0.78 ? 1 : 1 - smoother((p - 0.78) / 0.22);
          if (!r.tornCounted && r.teardownK > 0.95) { r.tornCounted = true; torn++; }
        } else r.teardownK = 0;
        if (r.progress >= 1) {
          r.state = 'move'; r.progress = 0; r.assign = null;
          if (i === 5) { built++; completions.push(time); }
          if (i === 6) {
            r.teardownK = 0;
            let slot = DISPATCH_SLOTS.findIndex((s, idx) =>
              !robots.some((o) => o.dispatchSlot === idx && (o.state === 'toDispatch' || o.state === 'done')));
            if (slot === -1) {
              const oldest = robots.filter((o) => o.state === 'done').sort((a, b) => a.id - b.id)[0];
              if (oldest) { slot = oldest.dispatchSlot; robots.splice(robots.indexOf(oldest), 1); }
            }
            r.dispatchSlot = slot;
            r.state = 'toDispatch';
            const ds = DISPATCH_SLOTS[slot]; r.targetX = ds.x; r.targetZ = ds.z;
          } else r.stageIdx = i + 1;
        }
      }
    }

    for (const r of robots) {
      r.faceOn = r.stageIdx > 4 || (r.stageIdx === 4 && r.progress > 0.25);
      const ty = (r.state === 'toDispatch' || r.state === 'done') ? DISPATCH_Y
        : r.stageIdx === 6 ? TEARDOWN_Y : BELT_Y;
      r.yVis += (ty - r.yVis) * Math.min(1, dt * 5);
    }
    while (completions.length && completions[0] < time - 120) completions.shift();
  }

  function getStats() {
    const utils = busyAcc.map((b) => clamp(b / Math.max(1, time), 0, 1));
    const queues = STATIONS.map((s, i) =>
      robots.filter((r) => r.stageIdx === i && r.state !== 'processing').length);
    let bottleneck = 0, best = -1;
    for (let i = 0; i < STATIONS.length; i++) {
      const score = utils[i] + queues[i] * 0.12;
      if (score > best) { best = score; bottleneck = i; }
    }
    return {
      time, built, torn,
      wip: robots.filter((r) => r.state !== 'done').length,
      throughput: completions.filter((ts) => ts > time - 60).length * 60,
      utils, queues, bottleneck,
    };
  }

  return {
    step, getStats, params: P,
    get robots() { return robots; },
    get time() { return time; },
  };
}

export function prewarm(sim, seconds) {
  const dt = 0.05;
  for (let t = 0; t < seconds; t += dt) sim.step(dt);
}
