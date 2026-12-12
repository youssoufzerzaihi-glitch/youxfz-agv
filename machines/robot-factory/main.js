// Robot factory as a live page: a discrete-event line assembles mini robots
// station by station (chassis -> battery -> board -> head/screen -> test ->
// pack), then each finished robot is exploded at the teardown bay for QC and
// parked on the dispatch shelf. Click a station (chip or gantry) to change
// its cycle time or add a machine and watch the bottleneck move. Capture mode
// renders the pure default-parameter timeline.
import {runSim} from 'teardown-kit/runtime.js';
import {createStage} from 'teardown-kit/stage3d.js';
import {warmComposer} from 'teardown-kit/warm.js';
import {RoomEnvironment} from 'three/addons/environments/RoomEnvironment.js';
import * as THREE from 'three';
import {
  createSim, defaultParams, prewarm, STATIONS, ST_X, TEARDOWN_X,
} from './kin.js';
import {buildRobot, buildEnv} from './model.js';

const DURATION = 30;
const DEFAULTS = {
  duration: DURATION, fps: 60, theme: 'light', accent: '#e87b2e',
  hud: {enabled: false, title: 'ROBOT FACTORY', subtitle: 'مصنع روبوتات'},
  director: {enabled: false}, watermark: '',
};
const D2R = Math.PI / 180, R2D = 180 / Math.PI;
const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
const PREWARM = 30;

const beatView = (t) => {
  const u = (((t % DURATION) + DURATION) % DURATION) / DURATION;
  if (u < 0.35) return 'desk';
  if (u < 0.7) return 'front';
  return 'teardown';
};

const UI_HTML = `
<div class="agv-ui" dir="rtl">
  <div class="panel titlecard">
    <h1>مصنع الروبوتات</h1>
    <p>Robot factory · خط إنتاج وتفكيك</p>
  </div>
  <div class="panel gauges">
    <div class="ghead">القياسات الحية</div>
    <div class="row"><span>الحالة</span><b id="r-mode">—</b></div>
    <div class="row"><span>المعدل</span><b id="r-rate">0/ساعة</b></div>
    <div class="row"><span>قيد الإنجاز</span><b id="r-wip">0</b></div>
    <div class="row"><span>المنجزة</span><b id="r-built">0</b></div>
    <div class="row hide-m"><span>في التفكيك</span><b id="r-torn">0</b></div>
    <div class="row hide-m"><span>عنق الزجاجة</span><b id="r-bottleneck">—</b></div>
    <div class="exrow"><span>سرعة المحاكاة</span><input id="sim-speed" type="range" min="0.5" max="3" step="0.5" value="1"><b id="sim-speed-v">1×</b></div>
    <div id="station-panel" hidden>
      <button id="st-close" aria-label="إغلاق">✕</button>
      <div class="st-name" id="st-name">—</div>
      <div class="exrow"><span>زمن الدورة</span><input id="st-cycle" type="range" min="3" max="15" step="1" value="7"><b id="st-cycle-v">7ث</b></div>
      <div class="exrow"><span>الآلات</span><button id="st-machines" class="tbtn">آلات: 1</button></div>
      <div class="row"><span>الاستغلال</span><b id="st-util">0%</b></div>
      <div class="row"><span>في الانتظار</span><b id="st-queue">0</b></div>
      <p class="mhint" id="st-note"></p>
    </div>
  </div>
  <div id="station-chips"></div>
  <div id="hotspots"></div>
  <div id="partcard" class="panel" hidden>
    <button id="pc-close" aria-label="إغلاق">✕</button>
    <h3 id="pc-title"></h3>
    <p id="pc-desc"></p>
    <div class="pc-datum"><span>القياس الحالي</span><b id="pc-datum">—</b></div>
    <div class="pc-nav"><button id="pc-prev">‹ الجزء السابق</button><button id="pc-next">الجزء التالي ›</button></div>
  </div>
  <div class="tourchip" id="tourchip"><i></i><span>جولة تلقائية — اضغط لأخذ التحكم</span></div>
  <div class="hint">اسحب: تدوير الكاميرا · عجلة الفأرة: تقريب · انقر على المحطات والروبوت لاستكشافها · مسافة: إيقاف</div>
  <nav class="controls panel">
    <button data-view="desk" class="vbtn">نظرة شاملة</button>
    <button data-view="front" class="vbtn">خط الإنتاج</button>
    <button data-view="teardown" class="vbtn">التفكيك</button>
    <button data-view="top" class="vbtn">علوي</button>
    <span class="sep"></span>
    <button id="btn-explore" class="tbtn on">استكشف الروبوت</button>
    <button id="btn-xray" class="tbtn">X-Ray</button>
    <span class="sep"></span>
    <button id="btn-pause" class="tbtn">إيقاف الخط</button>
  </nav>
</div>`;

runSim(DEFAULTS, async ({cfg, canvas, hud, capture}) => {
  const st = createStage(canvas, hud, {
    bg: '#edf0f2', capture,
    bloom: {strength: 0.3, radius: 0.5, threshold: 1.6}, exposure: 1.0,
  });
  st.renderer.shadowMap.enabled = true;
  st.renderer.shadowMap.type = THREE.PCFShadowMap;
  const scene = st.scene;
  scene.fog = new THREE.Fog(new THREE.Color('#edf0f2'), 20, 45);

  const pmrem = new THREE.PMREMGenerator(st.renderer);
  scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
  scene.environmentIntensity = 0.25;

  scene.add(new THREE.HemisphereLight(0xffffff, 0x9aa5ad, 0.55));
  const sun = new THREE.DirectionalLight(0xffffff, 1.5);
  sun.position.set(6, 11, 5); sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  Object.assign(sun.shadow.camera, {left: -9, right: 9, top: 7, bottom: -7, near: 2, far: 32});
  sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.02;
  scene.add(sun);
  const fill = new THREE.DirectionalLight(0xdfeaff, 0.35);
  fill.position.set(-6, 5, -6); scene.add(fill);

  const env = buildEnv();
  scene.add(env.group);
  env.arms.forEach((a, i) => { if (a.parent) a.parent.userData.station = i; });
  scene.traverse((o) => { if (o.material?.isMeshStandardMaterial) o.material.envMapIntensity = 0.35; });

  // --------------------------------------------------------------- UI + state
  const app = document.getElementById('app');
  app.insertAdjacentHTML('beforeend', UI_HTML);
  if (capture) app.querySelector('.agv-ui')?.classList.add('capture-ui');
  const $ = (s) => app.querySelector(s);
  const el = {
    mode: $('#r-mode'), rate: $('#r-rate'), wip: $('#r-wip'), built: $('#r-built'),
    torn: $('#r-torn'), bottleneck: $('#r-bottleneck'),
    simSpeed: $('#sim-speed'), simSpeedV: $('#sim-speed-v'),
    stationPanel: $('#station-panel'), stName: $('#st-name'), stCycle: $('#st-cycle'),
    stCycleV: $('#st-cycle-v'), stMachines: $('#st-machines'), stUtil: $('#st-util'),
    stQueue: $('#st-queue'), stNote: $('#st-note'), stClose: $('#st-close'),
    chip: $('#tourchip'), btnPause: $('#btn-pause'),
    vbtns: [...app.querySelectorAll('.vbtn')],
  };
  const btnXray = $('#btn-xray'), btnExplore = $('#btn-explore');
  const hotspotsEl = $('#hotspots'), stationChipsEl = $('#station-chips');
  const partcardEl = $('#partcard'), pcTitle = $('#pc-title'), pcDesc = $('#pc-desc'), pcDatum = $('#pc-datum');

  const params = defaultParams();
  const liveSim = createSim(params);
  prewarm(liveSim, PREWARM);
  let capSim = null;
  const captureSim = (t) => {
    if (!capSim) { capSim = createSim(defaultParams()); prewarm(capSim, PREWARM); }
    const target = PREWARM + t;
    if (capSim.time > target + 0.001) { capSim = createSim(defaultParams()); prewarm(capSim, PREWARM); }
    while (capSim.time < target - 1e-6) capSim.step(Math.min(0.05, target - capSim.time));
    return capSim;
  };

  let autoTour = !capture;
  let pausedLine = false;
  let speedMul = 1;
  let viewUser = 'desk';
  let userToggles = {xray: false};
  let effNow = {xray: false};
  let lastInput = performance.now();
  let tAuto = 0, lastTraw = -1, lastNow = performance.now();
  const off = {az: 0, el: 0, k: 1};
  let selectedStation = -1;

  const takeover = () => {
    lastInput = performance.now();
    if (!autoTour) return;
    autoTour = false;
    userToggles = {...effNow};
    Object.assign(off, {az: 0, el: 0, k: 1});
  };
  const pulse = (elm) => { elm.classList.remove('pulse'); void elm.offsetWidth; elm.classList.add('pulse'); };

  // ------------------------------------------------------- part exploration
  const PART_ORDER = ['screen', 'chassis', 'mainboard', 'battery', 'motor', 'speaker'];
  const PARTS = {
    screen: {
      n: 1, name: 'الشاشة والوجه',
      desc: 'شاشة الوجه الرقمي مع الكاميرا في أعلاها — تُركّب في محطة الشاشة والرأس وتعمل بعد الاختبار.',
      anchor: (r) => ({x: r.x - 0.1, y: r.yVis + 0.72, z: r.z + 0.22 + 0.45 * r.teardownK}),
      dist: 2.0, azOff: 0, el: 14, onSelect: {},
      datum: (r) => r.faceOn ? 'الوجه يعمل' : 'الوجه مطفي',
    },
    chassis: {
      n: 2, name: 'الهيكل',
      desc: 'هيكل الألمنيوم والقدمين — أول قطعة في الخط، تُلحق في محطة الهيكل.',
      anchor: (r) => ({x: r.x - 0.16, y: r.yVis + 0.85 + 0.34 * r.teardownK, z: r.z}),
      dist: 2.4, azOff: -50, el: 30, onSelect: {},
      datum: (r) => `المرحلة ${r.stageIdx + 1}/7`,
    },
    mainboard: {
      n: 3, name: 'اللوحة الأم',
      desc: 'اللوحة الأم والمعالج — تُركّب في محطة اللوحة الأم وتخرج للفحص عند التفكيك.',
      anchor: (r) => ({x: r.x + 0.14, y: r.yVis + 0.42, z: r.z - 0.1 - 0.4 * r.teardownK}),
      dist: 2.6, azOff: 180, el: 28, onSelect: {xray: true},
      datum: () => 'متصلة وتعمل',
    },
    battery: {
      n: 4, name: 'البطارية',
      desc: 'حزمة بطارية قابلة للشحن تُركّب في محطة البطارية داخل الجذع.',
      anchor: (r) => ({x: r.x + 0.15, y: r.yVis + 0.36, z: r.z - 0.05 - 0.38 * r.teardownK}),
      dist: 4.4, azOff: 135, el: 38, onSelect: {xray: true},
      datum: () => 'داخل الهيكل',
    },
    motor: {
      n: 5, name: 'محركا القدمين',
      desc: 'محرك صغير في كل قدم للمشي والرقص — يُفحص عند التفكيك بحركته الحرة.',
      anchor: (r) => {
        const ex = r.teardownK;
        const L = {x: r.x - 0.3 - 0.2 * ex, y: r.yVis + 0.12, z: r.z + 0.05};
        const R = {x: r.x + 0.3 + 0.2 * ex, y: r.yVis + 0.12, z: r.z + 0.05};
        const d2 = (q) => (q.x - camPos.x) ** 2 + (q.y - camPos.y) ** 2 + (q.z - camPos.z) ** 2;
        return d2(L) < d2(R) ? L : R;
      },
      dist: 2.2, azOff: 55, el: 18, onSelect: {xray: true},
      datum: (r) => r.state === 'processing' && r.stageIdx === 6 ? 'عند التفكيك' : 'متوقف',
    },
    speaker: {
      n: 6, name: 'السماعة',
      desc: 'مكبر صوت صغير في أسفل الجذع الأمامي للأصوات والنغمات.',
      anchor: (r) => ({x: r.x, y: r.yVis + 0.2 - 0.12 * r.teardownK, z: r.z + 0.18 + 0.3 * r.teardownK}),
      dist: 1.9, azOff: -10, el: 12, onSelect: {},
      datum: () => 'جاهزة',
    },
  };
  let selectedPart = null;
  let exploreOn = true;
  const chipEls = {};
  for (const id of PART_ORDER) {
    const b = document.createElement('button');
    b.className = 'hotspot'; b.dataset.part = id;
    b.innerHTML = `<span class="dot">${PARTS[id].n}</span><span class="lbl">${PARTS[id].name}</span>`;
    b.addEventListener('pointerdown', (e) => e.stopPropagation());
    b.addEventListener('click', (e) => { e.stopPropagation(); selectPart(id); });
    hotspotsEl.appendChild(b);
    chipEls[id] = b;
  }
  function selectPart(id) {
    takeover();
    selectedPart = id;
    viewUser = 'part';
    Object.assign(userToggles, PARTS[id].onSelect);
    pcTitle.textContent = PARTS[id].name;
    pcDesc.textContent = PARTS[id].desc;
    partcardEl.hidden = false;
  }
  function clearSelection() {
    selectedPart = null;
    partcardEl.hidden = true;
    if (viewUser === 'part') viewUser = 'front';
  }
  $('#pc-close').addEventListener('click', () => clearSelection());
  const stepPart = (d) => {
    const i = selectedPart ? PART_ORDER.indexOf(selectedPart) : 0;
    selectPart(PART_ORDER[(i + d + PART_ORDER.length) % PART_ORDER.length]);
  };
  $('#pc-prev').addEventListener('click', () => stepPart(-1));
  $('#pc-next').addEventListener('click', () => stepPart(1));

  // station chips + panel
  const stationEls = [];
  STATIONS.forEach((s, i) => {
    const b = document.createElement('button');
    b.className = 'stchip'; b.dataset.station = i;
    b.innerHTML = `<b>${s.name}</b><small>${s.cycle}ث</small>`;
    b.addEventListener('pointerdown', (e) => e.stopPropagation());
    b.addEventListener('click', (e) => { e.stopPropagation(); selectStation(i); });
    stationChipsEl.appendChild(b);
    stationEls.push(b);
  });
  function selectStation(i) {
    takeover();
    selectedStation = i;
    el.stName.textContent = STATIONS[i].name;
    el.stCycle.value = params.cycles[i];
    el.stCycleV.textContent = `${params.cycles[i]}ث`;
    el.stMachines.textContent = `آلات: ${params.machines[i]}`;
    el.stNote.textContent = STATIONS[i].note;
    el.stationPanel.hidden = false;
  }
  function closeStation() {
    selectedStation = -1;
    el.stationPanel.hidden = true;
  }
  el.stClose.addEventListener('click', () => closeStation());
  el.stCycle.addEventListener('input', () => {
    if (selectedStation < 0) return;
    params.cycles[selectedStation] = Number(el.stCycle.value);
    el.stCycleV.textContent = `${el.stCycle.value}ث`;
    const small = stationEls[selectedStation].querySelector('small');
    if (small) small.textContent = `${el.stCycle.value}ث`;
  });
  el.stMachines.addEventListener('click', () => {
    if (selectedStation < 0) return;
    params.machines[selectedStation] = params.machines[selectedStation] === 1 ? 2 : 1;
    el.stMachines.textContent = `آلات: ${params.machines[selectedStation]}`;
    pulse(el.stMachines);
  });

  // ---------------------------------------------------------------- controls
  el.chip.addEventListener('pointerdown', (e) => {
    e.stopPropagation();
    if (autoTour) takeover();
    else { autoTour = true; clearSelection(); closeStation(); lastInput = performance.now(); }
  });
  for (const b of el.vbtns) b.addEventListener('click', () => {
    takeover(); clearSelection(); viewUser = b.dataset.view;
    pulse(b);
  });
  btnExplore.addEventListener('click', () => {
    takeover();
    exploreOn = !exploreOn;
    if (exploreOn) { if ((viewUser === 'desk' || viewUser === 'top') && !selectedPart) viewUser = 'front'; }
    else clearSelection();
    pulse(btnExplore);
  });
  btnXray.addEventListener('click', () => {
    takeover(); userToggles.xray = !userToggles.xray; pulse(btnXray);
  });
  el.btnPause.addEventListener('click', () => {
    pausedLine = !pausedLine;
    el.btnPause.textContent = pausedLine ? 'تشغيل الخط' : 'إيقاف الخط';
    pulse(el.btnPause);
  });
  el.simSpeed.addEventListener('input', () => {
    speedMul = Number(el.simSpeed.value);
    el.simSpeedV.textContent = `${el.simSpeed.value}×`;
    lastInput = performance.now();
  });
  addEventListener('keydown', (e) => {
    if (e.altKey || e.ctrlKey || e.metaKey) return;
    const k = e.key.toLowerCase();
    const views = {'1': 'desk', '2': 'front', '3': 'teardown', '4': 'top'};
    if (views[k]) { el.vbtns.find((b) => b.dataset.view === views[k])?.click(); }
    else if (k === 'e') btnExplore.click();
    else if (k === 'x') btnXray.click();
    else if (k === 'escape') { clearSelection(); closeStation(); }
  });

  // orbit / zoom / click-to-select (parts and station gantries) on the canvas
  let drag = null, downAt = null;
  canvas.addEventListener('pointerdown', (e) => {
    takeover();
    drag = {x: e.clientX, y: e.clientY};
    downAt = {x: e.clientX, y: e.clientY, t: performance.now()};
    canvas.setPointerCapture(e.pointerId);
  });
  canvas.addEventListener('pointermove', (e) => {
    if (!drag) return;
    off.az += (e.clientX - drag.x) * 0.25;
    off.el = clamp(off.el + (e.clientY - drag.y) * 0.18, -30, 55);
    drag = {x: e.clientX, y: e.clientY};
    lastInput = performance.now();
  });
  const raycaster = new THREE.Raycaster();
  canvas.addEventListener('pointerup', (e) => {
    const wasDrag = drag;
    drag = null;
    if (!wasDrag || !downAt || capture) return;
    const moved = Math.hypot(e.clientX - downAt.x, e.clientY - downAt.y);
    if (moved > 7 || performance.now() - downAt.t > 500) return;
    const rect = canvas.getBoundingClientRect();
    const nx = ((e.clientX - rect.left) / rect.width) * 2 - 1;
    const ny = -(((e.clientY - rect.top) / rect.height) * 2 - 1);
    raycaster.setFromCamera({x: nx, y: ny}, st.camera);
    const hits = raycaster.intersectObjects([env.group, ...visuals.values()].map((v) => v.group), true);
    for (const h of hits) {
      let o = h.object, part = null, station = -1, robotId = null;
      while (o) {
        if (part === null && o.userData.part) part = o.userData.part;
        if (station === -1 && o.userData.station !== undefined) station = o.userData.station;
        if (robotId === null && o.userData.robotId !== undefined) robotId = o.userData.robotId;
        o = o.parent;
      }
      if (part && activeRobot && robotId === activeRobot.id) { selectPart(part); return; }
      if (station >= 0) { selectStation(station); return; }
    }
  });
  canvas.addEventListener('pointercancel', () => { drag = null; });
  canvas.addEventListener('wheel', (e) => {
    e.preventDefault(); takeover();
    off.k = clamp(off.k * Math.exp(e.deltaY * 0.0012), 0.45, 2.2);
  }, {passive: false});

  // ------------------------------------------------------------------- camera
  const sph = (target, azDeg, elDeg, d) => {
    const az = azDeg * D2R, el = clamp(elDeg, -5, 88) * D2R, ce = Math.cos(el);
    return new THREE.Vector3(
      target.x + d * ce * Math.cos(az), target.y + d * Math.sin(el), target.z + d * ce * Math.sin(az));
  };
  const aspectNow = () => {
    const w = canvas.clientWidth || innerWidth, h = canvas.clientHeight || innerHeight;
    return w / Math.max(1, h);
  };

  // robot visual pool (one mini robot per live sim robot id)
  const visuals = new Map();
  const getVisual = (id) => {
    if (!visuals.has(id)) {
      const v = buildRobot();
      v.group.userData.robotId = id;
      scene.add(v.group);
      visuals.set(id, v);
    }
    return visuals.get(id);
  };

  let activeRobot = null;
  const camFor = (view) => {
    const a = aspectNow();
    const dm = a < 1 ? clamp(1.05 / Math.max(a, 0.3), 1, 2.2) : 1;
    const azF = 90; // robot front (+z) azimuth with yaw 0
    if (view === 'part' && selectedPart && activeRobot) {
      const cfg = PARTS[selectedPart];
      const pa = cfg.anchor(activeRobot);
      const tgt = new THREE.Vector3(
        (pa.x + activeRobot.x) / 2,
        (pa.y + activeRobot.yVis + 0.51) / 2 - 0.15,
        (pa.z + activeRobot.z) / 2);
      return {pos: sph(tgt, azF + cfg.azOff + off.az, cfg.el + off.el, cfg.dist * off.k * dm), look: tgt};
    }
    if (view === 'front') {
      const tgt = new THREE.Vector3(0.2, 0.7, 0);
      return {pos: sph(tgt, azF + 8 + off.az, 16 + off.el, 7.8 * off.k * dm), look: tgt};
    }
    if (view === 'teardown') {
      const tgt = new THREE.Vector3(TEARDOWN_X, 0.75, 0);
      return {pos: sph(tgt, azF + 55 + off.az, 30 + off.el, 4.8 * off.k * dm), look: tgt};
    }
    if (view === 'top') {
      const tgt = new THREE.Vector3(0.3, 0.3, 0);
      return {pos: sph(tgt, azF + off.az, 70 + off.el, 9.5 * off.k * dm), look: tgt};
    }
    const tgt = new THREE.Vector3(0.3, 0.5, 0); // desk (wide)
    return {pos: sph(tgt, azF - 45 + off.az, 38 + off.el, 9.5 * off.k * dm), look: tgt};
  };
  const camPos = new THREE.Vector3(5, 5, 8), camLook = new THREE.Vector3(0, 0.6, 0);
  let camInit = false;

  const updatePanels = (stats, eff, view) => {
    el.mode.textContent = pausedLine ? 'متوقف' : 'شغال';
    el.rate.textContent = `${stats.throughput}/ساعة`;
    el.wip.textContent = stats.wip;
    el.built.textContent = stats.built;
    el.torn.textContent = stats.torn;
    el.bottleneck.textContent = STATIONS[stats.bottleneck].name;
    for (const b of el.vbtns) b.classList.toggle('on', b.dataset.view === view);
    btnXray.classList.toggle('on', eff.xray);
    btnExplore.classList.toggle('on', exploreOn);
    el.chip.classList.toggle('on', autoTour && !capture);
    el.chip.querySelector('span').textContent = autoTour ? 'جولة تلقائية — اضغط لأخذ التحكم' : '▶ استئناف الجولة';
    if (selectedStation >= 0) {
      el.stUtil.textContent = `${Math.round((stats.utils[selectedStation] || 0) * 100)}%`;
      el.stQueue.textContent = stats.queues[selectedStation] || 0;
    }
    if (selectedPart && activeRobot) pcDatum.textContent = PARTS[selectedPart].datum(activeRobot);
  };

  const updateStationChips = (view) => {
    const w = canvas.clientWidth || innerWidth, h = canvas.clientHeight || innerHeight;
    stationEls.forEach((chip, i) => {
      if (capture) { chip.style.display = 'none'; return; }
      const sx = i === 6 ? TEARDOWN_X : ST_X[i];
      const pr = st.project({x: sx, y: 1.85, z: 0});
      if (!pr.visible) { chip.style.display = 'none'; return; }
      chip.style.display = '';
      chip.style.left = `${clamp(pr.x, 52, w - 52)}px`;
      chip.style.top = `${clamp(pr.y, 30, h - 30)}px`;
      chip.classList.toggle('on', selectedStation === i);
    });
  };

  const updateHotspots = (eff, view) => {
    chipEls.lidar?.parentElement?.classList.toggle('plan', view === 'desk' || view === 'top');
    const w = canvas.clientWidth || innerWidth, h = canvas.clientHeight || innerHeight;
    if (selectedPart && !activeRobot) clearSelection();
    for (const id of PART_ORDER) {
      const chip = chipEls[id];
      let show = exploreOn && !capture && !!activeRobot;
      const a = show ? PARTS[id].anchor(activeRobot) : null;
      if (show && (id === 'battery' || id === 'mainboard') && !(eff.xray || activeRobot.teardownK > 0.3)) show = false;
      if (show && (view === 'desk' || view === 'top') && aspectNow() < 1 && id !== 'screen' && id !== 'motor') show = false;
      const dimmed = !!selectedPart && id !== selectedPart;
      if (show && (id === 'screen' || id === 'speaker')) {
        if (camPos.z - a.z <= 0) show = false;
      }
      if (!show) { chip.style.display = 'none'; continue; }
      const pr = st.project(a);
      if (!pr.visible) { chip.style.display = 'none'; continue; }
      chip.style.display = '';
      chip.style.opacity = dimmed ? '0.45' : '';
      chip.style.left = `${clamp(pr.x, 26, w - 26)}px`;
      chip.style.top = `${clamp(pr.y, 26, h - 26)}px`;
      chip.classList.toggle('on', selectedPart === id);
    }
  };

  // --------------------------------------------------------------------- frame
  const render = (t) => {
    const now = performance.now();
    let dt = clamp((now - lastNow) / 1000, 0, 0.1);
    if (capture || t === lastTraw) dt = 0;
    lastTraw = t; lastNow = now;

    if (!capture && !autoTour && now - lastInput > 25000) {
      autoTour = true; clearSelection(); closeStation();
    }

    let sim;
    if (capture) {
      sim = captureSim(t);
    } else {
      if (!pausedLine) {
        liveSim.step(dt * speedMul);
        tAuto = (tAuto + dt) % DURATION;
      }
      sim = liveSim;
    }
    const stats = sim.getStats();
    const robots = sim.robots;
    activeRobot = robots.find((r) => r.stageIdx === 6 && r.state === 'processing')
      || robots.find((r) => r.stageIdx === 6) || null;

    const view = capture ? beatView(t)
      : (selectedPart ? 'part' : (autoTour ? beatView(tAuto) : viewUser));
    const eff = (capture || autoTour) ? {xray: view === 'teardown'} : userToggles;
    effNow = eff;

    // sync robot visuals (+ hide pooled robots no longer in the sim)
    const seen = new Set();
    const nowSec = now / 1000;
    for (const r of robots) {
      seen.add(r.id);
      const v = getVisual(r.id);
      v.group.visible = true;
      v.setState(r, nowSec, eff);
    }
    for (const [id, v] of visuals) if (!seen.has(id)) v.group.visible = false;

    // gantry arms + station lights from sim state
    env.arms.forEach((arm, i) => {
      const proc = robots.find((r) => r.stageIdx === i && r.state === 'processing');
      arm.position.y = proc ? 1.28 - 0.34 * Math.sin(Math.PI * clamp(proc.progress, 0, 1)) : 1.28;
      const m = env.lights[i];
      if (i === stats.bottleneck && proc) {
        m.emissive.setHex('#e23b3b');
        m.emissiveIntensity = 1.5 + Math.sin(nowSec * 6) * 0.7;
      } else if (proc) {
        m.emissive.setHex('#35c759'); m.emissiveIntensity = 1.8;
      } else {
        m.emissive.setHex('#57606c'); m.emissiveIntensity = 0.4;
      }
    });

    const cam = camFor(view);
    if (!camInit || capture) { camPos.copy(cam.pos); camLook.copy(cam.look); camInit = true; }
    else {
      const k = 1 - Math.exp(-dt * 7);
      camPos.lerp(cam.pos, k); camLook.lerp(cam.look, k);
    }
    st.camera.position.copy(camPos);
    st.camera.lookAt(camLook);

    updateStationChips(view);
    updateHotspots(eff, view);
    updatePanels(stats, eff, view);
    st.render();
    return {};
  };

  return {
    render,
    resize: () => st.resize(),
    warm: () => warmComposer(st.renderer, st.composer, st.scene, st.camera),
  };
});
