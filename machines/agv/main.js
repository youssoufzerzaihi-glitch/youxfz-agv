// AGV mobile robot as a live teardown page: it drives its warehouse loop
// (load -> charge -> drop) from one closed-form timeline in kin.js, the panels
// read the same pose, subsystem views open the LiDAR / motors / battery, and a
// manual mode drives the differential wheels from sliders. Capture mode
// (?capture) renders the pure timeline for film capture.
import {runSim} from 'teardown-kit/runtime.js';
import {createStage} from 'teardown-kit/stage3d.js';
import {warmComposer} from 'teardown-kit/warm.js';
import {RoomEnvironment} from 'three/addons/environments/RoomEnvironment.js';
import * as THREE from 'three';
import {DIM, DURATION, MODE_LABEL, poseAt} from './kin.js';
import {buildAGV, buildEnv} from './model.js';

const DEFAULTS = {
  duration: DURATION, fps: 60, theme: 'light', accent: '#e4572e',
  hud: {enabled: false, title: 'AGV', subtitle: 'روبوت متنقل'},
  director: {enabled: false}, watermark: '',
};
const D2R = Math.PI / 180, R2D = 180 / Math.PI, TAU = Math.PI * 2;
const clamp = (x, a, b) => Math.min(b, Math.max(a, x));

// auto-tour beats over the mission (fractions of the loop)
const beatView = (t) => {
  const u = (((t % DURATION) + DURATION) % DURATION) / DURATION;
  if (u < 0.30) return 'plan';
  if (u < 0.55) return 'follow';
  if (u < 0.72) return 'lidar';
  if (u < 0.88) return 'mech';
  return 'follow';
};

const UI_HTML = `
<div class="agv-ui" dir="rtl">
  <div class="panel titlecard">
    <h1>روبوت AGV متنقل</h1>
    <p>Differential-drive · LiDAR · محطة شحن</p>
  </div>
  <div class="panel gauges">
    <div class="ghead">القياسات الحية</div>
    <div class="row"><span>السرعة</span><b id="r-speed">0.00 م/ث</b></div>
    <div class="row hide-m"><span>عجلة يسار</span><b id="r-rpml">0 دورة/د</b></div>
    <div class="row hide-m"><span>عجلة يمين</span><b id="r-rpmr">0 دورة/د</b></div>
    <div class="row hide-m"><span>الاتجاه</span><b id="r-head">0°</b></div>
    <div class="row hide-m"><span>المسافة</span><b id="r-dist">0.0 م</b></div>
    <div class="row"><span>الحالة</span><b id="r-mode">—</b></div>
    <div class="row"><span>المحطة</span><b id="r-station">—</b></div>
    <div class="battrow"><span>البطارية</span><b id="r-batt">0%</b></div>
    <div class="battbar"><i id="r-battbar"></i></div>
    <div class="manualbox" id="manualbox" hidden>
      <div class="mrow"><span>السرعة</span><input id="man-speed" type="range" min="-0.8" max="1.3" step="0.01" value="0"><b id="man-speed-v">0.00</b></div>
      <div class="mrow"><span>الانعطاف</span><input id="man-turn" type="range" min="-1.2" max="1.2" step="0.01" value="0"><b id="man-turn-v">0.00</b></div>
      <p class="mhint">سرعة م/ث · انعطاف راديان/ث — العجلات تتبع نفس معادلات الأوتوماتيك</p>
    </div>
  </div>
  <div class="tourchip" id="tourchip"><i></i><span>جولة تلقائية — اضغط لأخذ التحكم</span></div>
  <div class="hint">اسحب: تدوير الكاميرا · عجلة الفأرة: تقريب · مسافة: إيقاف · 1–4: زوايا · L/S/X/M: مفاتيح</div>
  <nav class="controls panel">
    <button data-view="plan" class="vbtn">نظرة شاملة</button>
    <button data-view="follow" class="vbtn">متابعة</button>
    <button data-view="lidar" class="vbtn">LiDAR</button>
    <button data-view="mech" class="vbtn">المحركات والبطارية</button>
    <span class="sep"></span>
    <button id="btn-lidar" class="tbtn">أشعة LiDAR</button>
    <button id="btn-safety" class="tbtn">حقل الأمان</button>
    <button id="btn-xray" class="tbtn">X-Ray</button>
    <span class="sep"></span>
    <button id="btn-mode" class="tbtn mode">الوضع: تلقائي</button>
    <button id="btn-pause" class="tbtn">إيقاف</button>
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
  sun.position.set(6, 11, 4); sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  Object.assign(sun.shadow.camera, {left: -8, right: 8, top: 6, bottom: -6, near: 2, far: 30});
  sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.02;
  scene.add(sun);
  const fill = new THREE.DirectionalLight(0xdfeaff, 0.35);
  fill.position.set(-6, 5, -6); scene.add(fill);

  scene.add(buildEnv());
  const agv = buildAGV();
  scene.add(agv.group); scene.add(agv.tote);
  scene.traverse((o) => { if (o.material?.isMeshStandardMaterial) o.material.envMapIntensity = 0.35; });

  // --------------------------------------------------------------- UI + state
  const app = document.getElementById('app');
  app.insertAdjacentHTML('beforeend', UI_HTML);
  if (capture) app.querySelector('.agv-ui')?.classList.add('capture-ui');
  const $ = (s) => app.querySelector(s);
  const el = {
    speed: $('#r-speed'), rpml: $('#r-rpml'), rpmr: $('#r-rpmr'), head: $('#r-head'),
    dist: $('#r-dist'), mode: $('#r-mode'), station: $('#r-station'), batt: $('#r-batt'),
    battbar: $('#r-battbar'), chip: $('#tourchip'), manualbox: $('#manualbox'),
    manSpeed: $('#man-speed'), manTurn: $('#man-turn'),
    manSpeedV: $('#man-speed-v'), manTurnV: $('#man-turn-v'),
    btnMode: $('#btn-mode'), btnPause: $('#btn-pause'),
    vbtns: [...app.querySelectorAll('.vbtn')],
  };
  const btnLidar = $('#btn-lidar'), btnSafety = $('#btn-safety'), btnXray = $('#btn-xray');

  let mode = 'auto'; // 'auto' | 'manual'
  let autoTour = !capture;
  let pausedUI = false;
  let viewUser = 'plan';
  let userToggles = {lidarOn: false, safetyOn: true, xray: false};
  let effNow = {lidarOn: false, safetyOn: true, xray: false};
  let lastInput = performance.now();
  let tAuto = 0, lastTraw = -1, lastNow = performance.now();
  const off = {az: 0, el: 0, k: 1};
  const man = {x: 0, z: 0, th: 0, phiL: 0, phiR: 0, dist: 0, battery: 82, scan: 0, init: false};

  const takeover = () => {
    lastInput = performance.now();
    if (!autoTour) return;
    autoTour = false;
    userToggles = {...effNow};
    Object.assign(off, {az: 0, el: 0, k: 1});
  };
  el.chip.addEventListener('pointerdown', (e) => {
    e.stopPropagation();
    if (autoTour) takeover(); else { autoTour = true; lastInput = performance.now(); }
  });
  for (const b of el.vbtns) b.addEventListener('click', () => {
    takeover(); viewUser = b.dataset.view;
    if (viewUser === 'mech') userToggles.xray = true;
    if (viewUser === 'lidar') userToggles.lidarOn = true;
    pulse(b);
  });
  const bindToggle = (btn, key) => btn.addEventListener('click', () => {
    takeover(); userToggles[key] = !userToggles[key]; pulse(btn);
  });
  bindToggle(btnLidar, 'lidarOn'); bindToggle(btnSafety, 'safetyOn'); bindToggle(btnXray, 'xray');
  el.btnMode.addEventListener('click', () => {
    takeover();
    mode = mode === 'auto' ? 'manual' : 'auto';
    el.manualbox.hidden = mode !== 'manual';
    el.btnMode.textContent = mode === 'manual' ? 'الوضع: يدوي' : 'الوضع: تلقائي';
    if (mode === 'manual') {
      const p = poseAt(tAuto);
      Object.assign(man, {x: p.x, z: p.z, th: p.th, phiL: p.phiL, phiR: p.phiR,
        dist: p.dist, battery: p.battery, scan: p.scan, init: true});
    }
    pulse(el.btnMode);
  });
  el.btnPause.addEventListener('click', () => {
    pausedUI = !pausedUI;
    el.btnPause.textContent = pausedUI ? 'تشغيل' : 'إيقاف';
    pulse(el.btnPause);
  });
  const pulse = (elm) => { elm.classList.remove('pulse'); void elm.offsetWidth; elm.classList.add('pulse'); };

  // orbit / zoom on the canvas
  let drag = null;
  canvas.addEventListener('pointerdown', (e) => { takeover(); drag = {x: e.clientX, y: e.clientY}; canvas.setPointerCapture(e.pointerId); });
  canvas.addEventListener('pointermove', (e) => {
    if (!drag) return;
    off.az += (e.clientX - drag.x) * 0.25;
    off.el = clamp(off.el + (e.clientY - drag.y) * 0.18, -30, 55);
    drag = {x: e.clientX, y: e.clientY};
    lastInput = performance.now();
  });
  const endDrag = () => { drag = null; };
  canvas.addEventListener('pointerup', endDrag);
  canvas.addEventListener('pointercancel', endDrag);
  canvas.addEventListener('wheel', (e) => {
    e.preventDefault(); takeover();
    off.k = clamp(off.k * Math.exp(e.deltaY * 0.0012), 0.45, 2.2);
  }, {passive: false});
  addEventListener('keydown', (e) => {
    if (e.altKey || e.ctrlKey || e.metaKey) return;
    const k = e.key.toLowerCase();
    const views = {'1': 'plan', '2': 'follow', '3': 'lidar', '4': 'mech'};
    if (views[k]) { el.vbtns.find((b) => b.dataset.view === views[k])?.click(); }
    else if (k === 'l') btnLidar.click();
    else if (k === 's') btnSafety.click();
    else if (k === 'x') btnXray.click();
    else if (k === 'm') el.btnMode.click();
  });
  el.manSpeed.addEventListener('input', () => { el.manSpeedV.textContent = Number(el.manSpeed.value).toFixed(2); lastInput = performance.now(); });
  el.manTurn.addEventListener('input', () => { el.manTurnV.textContent = Number(el.manTurn.value).toFixed(2); lastInput = performance.now(); });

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
  const camFor = (pose, view) => {
    const thDeg = pose.th * R2D;
    // Portrait screens have a very narrow horizontal field of view: pull the
    // camera back so the subject is not cropped by the side panels.
    const a = aspectNow();
    const dm = a < 1 ? clamp(1.05 / Math.max(a, 0.3), 1, 2.2) : 1;
    if (view === 'plan') {
      const tgt = new THREE.Vector3(0, 0, 0);
      return {pos: sph(tgt, 195 + off.az, 78 + off.el, 9.4 * off.k * dm), look: tgt};
    }
    const P = new THREE.Vector3(pose.x, 0, pose.z);
    if (view === 'lidar') {
      const lx = pose.x + Math.cos(pose.th) * DIM.lidarX;
      const lz = pose.z + Math.sin(pose.th) * DIM.lidarX;
      // aim between the puck and the deck centre so the robot stays in frame,
      // camera on the right side (the tote exits on the left at DROP)
      const tgt = new THREE.Vector3(lx * 0.65 + pose.x * 0.35, DIM.lidarY * 0.7, lz * 0.65 + pose.z * 0.35);
      return {pos: sph(tgt, thDeg + 160 + off.az, 40 + off.el, 3.0 * off.k * dm), look: tgt};
    }
    if (view === 'mech') {
      const tgt = new THREE.Vector3(pose.x, 0.25, pose.z);
      return {pos: sph(tgt, thDeg + 55 + off.az, 15 + off.el, 2.6 * off.k * dm), look: tgt};
    }
    const tgt = new THREE.Vector3(pose.x, 0.3, pose.z);
    return {pos: sph(tgt, thDeg + 140 + off.az, 32 + off.el, 4.6 * off.k * dm), look: tgt};
  };
  const camPos = new THREE.Vector3(0, 8, 8), camLook = new THREE.Vector3();
  let camInit = false;

  const manPose = () => {
    const v = Number(el.manSpeed.value), om = Number(el.manTurn.value);
    const vL = v - om * DIM.track / 2, vR = v + om * DIM.track / 2;
    const toRpm = (w) => w / DIM.wheelR * 60 / TAU;
    return {
      x: man.x, z: man.z, th: man.th, v, omega: om, phiL: man.phiL, phiR: man.phiR,
      rpmL: toRpm(vL), rpmR: toRpm(vR), battery: man.battery, mode: 'drive',
      station: {name: 'تحكم يدوي'}, dist: man.dist, scan: man.scan,
      tote: {x: man.x, z: man.z, y: DIM.deckY, rot: man.th, opacity: 1},
    };
  };

  const updatePanels = (pose, view, eff) => {
    el.speed.textContent = `${pose.v.toFixed(2)} م/ث`;
    el.rpml.textContent = `${Math.round(pose.rpmL)} دورة/د`;
    el.rpmr.textContent = `${Math.round(pose.rpmR)} دورة/د`;
    el.head.textContent = `${Math.round(((pose.th * R2D) % 360 + 360) % 360)}°`;
    el.dist.textContent = `${pose.dist.toFixed(1)} م`;
    el.mode.textContent = mode === 'manual' ? 'يدوي' : (MODE_LABEL[pose.mode] || pose.mode);
    el.station.textContent = pose.mode === 'drive' ? `إلى ${pose.station.name}` : pose.station.name;
    el.batt.textContent = `${Math.round(pose.battery)}%`;
    el.battbar.style.width = `${pose.battery}%`;
    el.battbar.style.background = pose.battery < 25 ? '#e23b3b' : pose.battery < 50 ? '#f2b632' : '#35c759';
    for (const b of el.vbtns) b.classList.toggle('on', b.dataset.view === view);
    btnLidar.classList.toggle('on', eff.lidarOn);
    btnSafety.classList.toggle('on', eff.safetyOn);
    btnXray.classList.toggle('on', eff.xray);
    el.btnMode.classList.toggle('on', mode === 'manual');
    el.chip.classList.toggle('on', autoTour && !capture);
    el.chip.querySelector('span').textContent = autoTour ? 'جولة تلقائية — اضغط لأخذ التحكم' : '▶ استئناف الجولة';
  };

  // --------------------------------------------------------------------- frame
  const render = (t) => {
    const now = performance.now();
    let dt = clamp((now - lastNow) / 1000, 0, 0.1);
    if (capture || t === lastTraw) dt = 0;
    lastTraw = t; lastNow = now;

    if (!capture && !autoTour && now - lastInput > 25000 && mode === 'auto') autoTour = true;

    let pose;
    if (mode === 'manual' && !capture) {
      if (!pausedUI && dt > 0) {
        const v = Number(el.manSpeed.value), om = Number(el.manTurn.value);
        man.x += Math.cos(man.th) * v * dt;
        man.z += Math.sin(man.th) * v * dt;
        man.th += om * dt;
        man.phiL += (v - om * DIM.track / 2) / DIM.wheelR * dt;
        man.phiR += (v + om * DIM.track / 2) / DIM.wheelR * dt;
        man.dist += v * dt;
        man.battery = clamp(man.battery - Math.abs(v) * 0.35 * dt, 4, 100);
        man.scan = (man.scan + dt * TAU * 1.5) % TAU;
        // keep the robot inside the hall
        man.x = clamp(man.x, -5.2, 5.2); man.z = clamp(man.z, -3.4, 3.4);
      }
      pose = manPose();
    } else {
      if (!capture && !pausedUI) tAuto = (tAuto + dt) % DURATION;
      pose = poseAt(capture ? t : tAuto);
    }

    const view = capture ? beatView(t) : (autoTour ? beatView(tAuto) : viewUser);
    const eff = (capture || autoTour) && mode === 'auto'
      ? {lidarOn: view === 'lidar', xray: view === 'mech', safetyOn: view === 'follow' || view === 'lidar'}
      : userToggles;
    effNow = eff;

    agv.update(pose, eff);

    const cam = camFor(pose, view);
    if (!camInit || capture) { camPos.copy(cam.pos); camLook.copy(cam.look); camInit = true; }
    else {
      const k = 1 - Math.exp(-dt * 7);
      camPos.lerp(cam.pos, k); camLook.lerp(cam.look, k);
    }
    st.camera.position.copy(camPos);
    st.camera.lookAt(camLook);

    updatePanels(pose, view, eff);
    st.render();
    return {};
  };

  return {
    render,
    resize: () => st.resize(),
    warm: () => warmComposer(st.renderer, st.composer, st.scene, st.camera),
  };
});
