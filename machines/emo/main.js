// EMO desktop robot as a live teardown page: it idles, walks, dances and
// sleeps on its timeline (kin.js), its LCD face is drawn live, and a slider /
// button takes it apart into modules. Numbered hotspots (or clicking the 3D
// part itself) frame each subsystem with an info card, like the other
// teardown pages. Capture mode renders the pure timeline for film capture.
import {runSim} from 'teardown-kit/runtime.js';
import {createStage} from 'teardown-kit/stage3d.js';
import {warmComposer} from 'teardown-kit/warm.js';
import {RoomEnvironment} from 'three/addons/environments/RoomEnvironment.js';
import * as THREE from 'three';
import {poseAt, DURATION, EXPR_LABEL, MODE_LABEL} from './kin.js';
import {buildEmo, buildEnv} from './model.js';

const DEFAULTS = {
  duration: DURATION, fps: 60, theme: 'light', accent: '#ff9d7e',
  hud: {enabled: false, title: 'EMO', subtitle: 'روبوت سطح المكتب'},
  director: {enabled: false}, watermark: '',
};
const D2R = Math.PI / 180, R2D = 180 / Math.PI;
const clamp = (x, a, b) => Math.min(b, Math.max(a, x));

// auto-tour beats aligned with the timeline segments
const beatView = (t) => {
  const u = (((t % DURATION) + DURATION) % DURATION) / DURATION;
  if (u < 0.18) return 'desk';
  if (u < 0.39) return 'front';
  if (u < 0.61) return 'face';
  if (u < 0.75) return 'front';
  return 'exploded';
};

const UI_HTML = `
<div class="agv-ui" dir="rtl">
  <div class="panel titlecard">
    <h1>روبوت EMO</h1>
    <p>Desktop robot · يتفكك ويتفاعل</p>
  </div>
  <div class="panel gauges">
    <div class="ghead">القياسات الحية</div>
    <div class="row"><span>الحالة</span><b id="r-mode">—</b></div>
    <div class="row hide-m"><span>تعبير الوجه</span><b id="r-expr">—</b></div>
    <div class="battrow"><span>البطارية</span><b id="r-batt">0%</b></div>
    <div class="battbar"><i id="r-battbar"></i></div>
    <div class="row"><span>التفكيك</span><b id="r-explode">0%</b></div>
    <div class="manualbox" id="manualbox" hidden>
      <div class="exrow"><span>التفكيك</span><input id="man-explode" type="range" min="0" max="100" value="0"><b id="man-explode-v">0%</b></div>
      <div class="exrow"><span>تدوير الرأس</span><input id="man-yaw" type="range" min="-60" max="60" value="0"><b id="man-yaw-v">0°</b></div>
      <div class="exrow"><span>ميل الرأس</span><input id="man-pitch" type="range" min="-15" max="35" value="0"><b id="man-pitch-v">0°</b></div>
      <div class="frow">
        <button data-face="happy" class="fbtn">سعيد</button>
        <button data-face="surprise" class="fbtn">مندهش</button>
        <button data-face="sleepy" class="fbtn">نعسان</button>
        <button data-face="music" class="fbtn">موسيقى</button>
      </div>
      <p class="mhint">فكّك الروبوت ودوّر رأسو وبدّل وجهو يدوياً — الحركة ديال الجسم تستمر</p>
    </div>
  </div>
  <div id="hotspots"></div>
  <div id="partcard" class="panel" hidden>
    <button id="pc-close" aria-label="إغلاق">✕</button>
    <h3 id="pc-title"></h3>
    <p id="pc-desc"></p>
    <div class="pc-datum"><span>القياس الحالي</span><b id="pc-datum">—</b></div>
    <div class="pc-nav"><button id="pc-prev">‹ الجزء السابق</button><button id="pc-next">الجزء التالي ›</button></div>
  </div>
  <div class="tourchip" id="tourchip"><i></i><span>جولة تلقائية — اضغط لأخذ التحكم</span></div>
  <div class="hint">اسحب: تدوير الكاميرا · عجلة الفأرة: تقريب · انقر على الأجزاء لاستكشافها · مسافة: إيقاف</div>
  <nav class="controls panel">
    <button data-view="desk" class="vbtn">نظرة شاملة</button>
    <button data-view="front" class="vbtn">الأمامي</button>
    <button data-view="face" class="vbtn">الوجه</button>
    <button data-view="top" class="vbtn">علوي</button>
    <button data-view="exploded" class="vbtn">متفكك</button>
    <span class="sep"></span>
    <button id="btn-explore" class="tbtn on">استكشف الروبوت</button>
    <button id="btn-xray" class="tbtn">X-Ray</button>
    <span class="sep"></span>
    <button id="btn-mode" class="tbtn mode">الوضع: تلقائي</button>
    <button id="btn-pause" class="tbtn">إيقاف</button>
  </nav>
</div>`;

runSim(DEFAULTS, async ({cfg, canvas, hud, capture}) => {
  const st = createStage(canvas, hud, {
    bg: '#f9f2e9', capture,
    bloom: {strength: 0.3, radius: 0.5, threshold: 1.6}, exposure: 1.0,
  });
  st.renderer.shadowMap.enabled = true;
  st.renderer.shadowMap.type = THREE.PCFShadowMap;
  const scene = st.scene;
  scene.fog = new THREE.Fog(new THREE.Color('#f9f2e9'), 18, 40);

  const pmrem = new THREE.PMREMGenerator(st.renderer);
  scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
  scene.environmentIntensity = 0.25;

  scene.add(new THREE.HemisphereLight(0xffffff, 0x9aa5ad, 0.55));
  const sun = new THREE.DirectionalLight(0xffffff, 1.5);
  sun.position.set(5, 9, 7); sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  Object.assign(sun.shadow.camera, {left: -6, right: 6, top: 5, bottom: -5, near: 2, far: 30});
  sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.02;
  scene.add(sun);
  const fill = new THREE.DirectionalLight(0xdfeaff, 0.35);
  fill.position.set(-6, 5, -6); scene.add(fill);

  scene.add(buildEnv());
  const emo = buildEmo();
  scene.add(emo.group);
  scene.traverse((o) => { if (o.material?.isMeshStandardMaterial) o.material.envMapIntensity = 0.35; });

  // --------------------------------------------------------------- UI + state
  const app = document.getElementById('app');
  app.insertAdjacentHTML('beforeend', UI_HTML);
  if (capture) app.querySelector('.agv-ui')?.classList.add('capture-ui');
  const $ = (s) => app.querySelector(s);
  const el = {
    mode: $('#r-mode'), expr: $('#r-expr'), batt: $('#r-batt'), battbar: $('#r-battbar'),
    explode: $('#r-explode'),
    manualbox: $('#manualbox'),
    manExplode: $('#man-explode'), manExplodeV: $('#man-explode-v'),
    manYaw: $('#man-yaw'), manYawV: $('#man-yaw-v'),
    manPitch: $('#man-pitch'), manPitchV: $('#man-pitch-v'),
    chip: $('#tourchip'),
    btnPause: $('#btn-pause'), btnMode: $('#btn-mode'),
    vbtns: [...app.querySelectorAll('.vbtn')],
    fbtns: [...app.querySelectorAll('.fbtn')],
  };
  const btnXray = $('#btn-xray'), btnExplore = $('#btn-explore');
  const hotspotsEl = $('#hotspots');
  const partcardEl = $('#partcard'), pcTitle = $('#pc-title'), pcDesc = $('#pc-desc'), pcDatum = $('#pc-datum');

  let autoTour = !capture;
  let pausedUI = false;
  let viewUser = 'desk';
  let userToggles = {xray: false};
  let effNow = {xray: false};
  let lastInput = performance.now();
  let tAuto = 0, lastTraw = -1, lastNow = performance.now();
  const off = {az: 0, el: 0, k: 1};
  let faceOverride = null;
  let explodeOverride = null;
  let mode = 'auto'; // 'auto' | 'manual' (like the AGV page)
  const man = {explode: 0, yaw: 0, pitch: 0};

  const takeover = () => {
    lastInput = performance.now();
    if (!autoTour) return;
    autoTour = false;
    userToggles = {...effNow};
    Object.assign(off, {az: 0, el: 0, k: 1});
  };
  const pulse = (elm) => { elm.classList.remove('pulse'); void elm.offsetWidth; elm.classList.add('pulse'); };

  // ------------------------------------------------------- part exploration
  const lw = (pose, lx, ly, lz) => {
    const c = Math.cos(pose.yaw), s = Math.sin(pose.yaw);
    return {x: lx * c + lz * s, y: ly, z: -lx * s + lz * c};
  };
  const lwHead = (pose, lx, ly, lz) => {
    const yawT = pose.yaw + pose.headYaw;
    const cp = Math.cos(pose.headPitch), sp = Math.sin(pose.headPitch);
    const ry = ly - 0.66;
    const y1 = ry * cp - lz * sp, z1 = ry * sp + lz * cp;
    return {
      x: lx * Math.cos(yawT) + z1 * Math.sin(yawT),
      y: 0.66 + y1,
      z: -lx * Math.sin(yawT) + z1 * Math.cos(yawT),
    };
  };
  const PART_ORDER = ['screen', 'camera', 'mainboard', 'battery', 'motor', 'speaker'];
  const PARTS = {
    screen: {
      n: 1, name: 'الشاشة والوجه',
      desc: 'شاشة LCD تعرض العواطف المتحركة: رمشات، نظرات، وغناء. اللمس على أعلى الرأس يغيّر حالته.',
      anchor: (p) => lwHead(p, -0.28, 0.92, 0.36 + 0.7 * p.explode),
      dist: 2.2, azOff: 0, el: 14, onSelect: {},
      datum: (p) => EXPR_LABEL[p.expr] || p.expr,
    },
    camera: {
      n: 2, name: 'الكاميرا',
      desc: 'كاميرا صغيرة في أعلى الشاشة تتعرف على الوجوه وتتبع الحركة، فتدير الرأس نحو المتكلم.',
      anchor: (p) => lwHead(p, 0.3, 1.28 + 0.62 * p.explode, 0.24 + 0.5 * p.explode),
      dist: 1.7, azOff: -30, el: 22, onSelect: {},
      datum: (p) => `ميل الرأس ${Math.round(p.headYaw * R2D)}°`,
    },
    mainboard: {
      n: 3, name: 'اللوحة الأم',
      desc: 'قلب الروبوت الإلكتروني: المعالج، الذاكرة، وشرائح الصوت والشبكة في لوحة واحدة داخل الرأس.',
      anchor: (p) => lwHead(p, 0, 1.08, -0.12 - 0.55 * p.explode),
      dist: 2.4, azOff: 180, el: 30, onSelect: {xray: true},
      datum: (p) => `البطارية ${Math.round(p.battery)}%`,
    },
    battery: {
      n: 4, name: 'البطارية',
      desc: 'حزمة بطاريات قابلة للشحن داخل الجذع تشغّل كل شيء، وتُشحن لاسلكياً على قاعدة الشحن.',
      anchor: (p) => lw(p, 0, 0.38, -0.05 - 0.5 * p.explode),
      dist: 3.6, azOff: 135, el: 34, onSelect: {xray: true},
      datum: (p) => `${Math.round(p.battery)}%`,
    },
    motor: {
      n: 5, name: 'محركا القدمين',
      desc: 'محرك صغير في كل قدم يرفعها ويدفعها للأمام. اختلاف التوقيت بينهما يصنع المشي والرقص.',
      anchor: (p) => {
        const ex = p.explode;
        const L = {x: -0.3 + p.footL.xOff - 0.38 * ex, y: 0.2 + p.footL.lift, z: 0.05};
        const R = {x: 0.3 + p.footR.xOff + 0.38 * ex, y: 0.2 + p.footR.lift, z: 0.05};
        const d2 = (q) => (q.x - camPos.x) ** 2 + (q.y - camPos.y) ** 2 + (q.z - camPos.z) ** 2;
        return d2(L) < d2(R) ? L : R;
      },
      dist: 2.2, azOff: 55, el: 18, onSelect: {xray: true},
      datum: (p) => MODE_LABEL[p.mode] || p.mode,
    },
    speaker: {
      n: 6, name: 'السماعة',
      desc: 'مكبر صوت صغير في أسفل الجذع يخرج الأصوات، النغمات، وأغاني الرقص.',
      anchor: (p) => lw(p, 0, 0.17 - 0.3 * p.explode, 0.30 + 0.28 * p.explode),
      dist: 1.8, azOff: -5, el: 12, onSelect: {},
      datum: (p) => p.expr === 'music' ? 'يعزف الآن' : 'ساكت',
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

  // ---------------------------------------------------------------- controls
  el.chip.addEventListener('pointerdown', (e) => {
    e.stopPropagation();
    if (autoTour) takeover(); else { autoTour = true; mode = 'auto'; el.manualbox.hidden = true; el.btnMode.textContent = 'الوضع: تلقائي'; clearSelection(); faceOverride = null; explodeOverride = null; lastInput = performance.now(); }
  });
  for (const b of el.vbtns) b.addEventListener('click', () => {
    takeover(); clearSelection(); viewUser = b.dataset.view;
    explodeOverride = b.dataset.view === 'exploded' ? 1 : null;
    pulse(b);
  });
  for (const b of el.fbtns) b.addEventListener('click', () => {
    takeover();
    faceOverride = faceOverride === b.dataset.face ? null : b.dataset.face;
    pulse(b);
  });
  const enterMode = (m) => {
    takeover();
    mode = m;
    el.manualbox.hidden = m !== 'manual';
    el.btnMode.textContent = m === 'manual' ? 'الوضع: يدوي' : 'الوضع: تلقائي';
    if (m === 'manual') {
      const p = poseAt(tAuto);
      man.explode = explodeOverride !== null ? explodeOverride : p.explode;
      man.yaw = Math.round(p.headYaw * R2D);
      man.pitch = Math.round(p.headPitch * R2D);
      el.manExplode.value = Math.round(man.explode * 100);
      el.manExplodeV.textContent = `${Math.round(man.explode * 100)}%`;
      el.manYaw.value = man.yaw;
      el.manYawV.textContent = `${man.yaw}°`;
      el.manPitch.value = man.pitch;
      el.manPitchV.textContent = `${man.pitch}°`;
    } else {
      faceOverride = null; explodeOverride = null;
    }
    pulse(el.btnMode);
  };
  el.btnMode.addEventListener('click', () => enterMode(mode === 'auto' ? 'manual' : 'auto'));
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
    pausedUI = !pausedUI;
    el.btnPause.textContent = pausedUI ? 'تشغيل' : 'إيقاف';
    pulse(el.btnPause);
  });
  el.manExplode.addEventListener('input', () => {
    man.explode = Number(el.manExplode.value) / 100;
    el.manExplodeV.textContent = `${el.manExplode.value}%`;
  });
  el.manYaw.addEventListener('input', () => {
    man.yaw = Number(el.manYaw.value);
    el.manYawV.textContent = `${el.manYaw.value}°`;
  });
  el.manPitch.addEventListener('input', () => {
    man.pitch = Number(el.manPitch.value);
    el.manPitchV.textContent = `${el.manPitch.value}°`;
  });
  addEventListener('keydown', (e) => {
    if (e.altKey || e.ctrlKey || e.metaKey) return;
    const k = e.key.toLowerCase();
    const views = {'1': 'desk', '2': 'front', '3': 'face', '4': 'top', '5': 'exploded'};
    if (views[k]) { el.vbtns.find((b) => b.dataset.view === views[k])?.click(); }
    else if (k === 'e') btnExplore.click();
    else if (k === 'x') btnXray.click();
    else if (k === 'm') el.btnMode.click();
    else if (k === 'escape') clearSelection();
  });

  // orbit / zoom / click-to-select on the canvas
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
    const hits = raycaster.intersectObject(emo.group, true);
    for (const h of hits) {
      let o = h.object;
      while (o && !o.userData.part) o = o.parent;
      if (o) { selectPart(o.userData.part); return; }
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
  const camFor = (pose, view) => {
    const a = aspectNow();
    const dm = a < 1 ? clamp(1.05 / Math.max(a, 0.3), 1, 2.2) : 1;
    const azF = 90 - pose.yaw * R2D; // azimuth of the robot's front (+z)
    if (view === 'part' && selectedPart) {
      const cfg = PARTS[selectedPart];
      const pa = cfg.anchor(pose);
      // Aim between the part and the robot centre, nudged down, so the part
      // sits in the upper frame and is not hidden behind the info card.
      const tgt = new THREE.Vector3(pa.x / 2, (pa.y + 0.51) / 2 - 0.15, pa.z / 2);
      return {pos: sph(tgt, azF + cfg.azOff + off.az, cfg.el + off.el, cfg.dist * off.k * dm), look: tgt};
    }
    if (view === 'desk') {
      const tgt = new THREE.Vector3(0, 0.62, 0);
      return {pos: sph(tgt, azF - 45 + off.az, 38 + off.el, 5.2 * off.k * dm), look: tgt};
    }
    if (view === 'face') {
      const pa = lwHead(pose, 0, 1.08, 0.34);
      const tgt = new THREE.Vector3(pa.x, pa.y, pa.z);
      return {pos: sph(tgt, azF + off.az, 10 + off.el, 2.0 * off.k * dm), look: tgt};
    }
    if (view === 'top') {
      const tgt = new THREE.Vector3(0, 0.5, 0);
      return {pos: sph(tgt, azF + off.az, 70 + off.el, 4.6 * off.k * dm), look: tgt};
    }
    if (view === 'exploded') {
      const tgt = new THREE.Vector3(0, 0.8, 0);
      return {pos: sph(tgt, azF + 85 + off.az, 30 + off.el, 5.6 * off.k * dm), look: tgt};
    }
    const tgt = new THREE.Vector3(0, 0.95, 0); // front
    return {pos: sph(tgt, azF + off.az, 12 + off.el, 3.4 * off.k * dm), look: tgt};
  };
  const camPos = new THREE.Vector3(3, 3, 5), camLook = new THREE.Vector3(0, 0.8, 0);
  let camInit = false;

  const updatePanels = (pose, eff, view) => {
    el.mode.textContent = ((mode === 'manual' && man.explode > 0.03) || (explodeOverride !== null && explodeOverride > 0.03))
      ? 'متفكك يدوياً' : (MODE_LABEL[pose.mode] || pose.mode);
    el.expr.textContent = EXPR_LABEL[pose.expr] || pose.expr;
    el.batt.textContent = `${Math.round(pose.battery)}%`;
    el.battbar.style.width = `${pose.battery}%`;
    el.battbar.style.background = pose.battery < 25 ? '#e23b3b' : pose.battery < 50 ? '#f2b632' : '#35c759';
    el.explode.textContent = `${Math.round(pose.explode * 100)}%`;
    el.btnMode.classList.toggle('on', mode === 'manual');
    for (const b of el.vbtns) b.classList.toggle('on', b.dataset.view === view);
    for (const b of el.fbtns) b.classList.toggle('on', faceOverride === b.dataset.face);
    btnXray.classList.toggle('on', eff.xray);
    btnExplore.classList.toggle('on', exploreOn);
    el.chip.classList.toggle('on', autoTour && !capture);
    el.chip.querySelector('span').textContent = autoTour ? 'جولة تلقائية — اضغط لأخذ التحكم' : '▶ استئناف الجولة';
    if (selectedPart) pcDatum.textContent = PARTS[selectedPart].datum(pose);
  };

  const updateHotspots = (pose, eff, view) => {
    chipEls.lidar?.parentElement?.classList.toggle('plan', view === 'desk' || view === 'top');
    const w = canvas.clientWidth || innerWidth, h = canvas.clientHeight || innerHeight;
    const frontX = Math.sin(pose.yaw), frontZ = Math.cos(pose.yaw);
    for (const id of PART_ORDER) {
      const chip = chipEls[id];
      let show = exploreOn && !capture;
      const a = show ? PARTS[id].anchor(pose) : null;
      if (show && (id === 'battery' || id === 'mainboard') && !(eff.xray || pose.explode > 0.3)) show = false;
      if (show && (view === 'face' || (view === 'part' && (selectedPart === 'screen' || selectedPart === 'camera'))) && (id === 'motor' || id === 'speaker')) show = false;
      if (show && (view === 'desk' || view === 'top') && aspectNow() < 1 && id !== 'screen' && id !== 'motor') show = false;
      const dimmed = !!selectedPart && id !== selectedPart;
      if (show && (id === 'screen' || id === 'camera' || id === 'speaker')) {
        if (frontX * (camPos.x - a.x) + frontZ * (camPos.z - a.z) <= 0) show = false;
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

    if (!capture && !autoTour && now - lastInput > 25000 && mode === 'auto') {
      autoTour = true; clearSelection(); faceOverride = null; explodeOverride = null;
    }

    if (!capture && !pausedUI) tAuto = (tAuto + dt) % DURATION;
    const pose = poseAt(capture ? t : tAuto);
    if (!capture) {
      if (faceOverride) pose.expr = faceOverride;
      if (mode === 'manual') {
        pose.explode = man.explode;
        pose.headYaw = man.yaw * D2R;
        pose.headPitch = man.pitch * D2R;
      } else if (explodeOverride !== null) pose.explode = explodeOverride;
    }

    const view = capture ? beatView(t)
      : (selectedPart ? 'part' : (autoTour ? beatView(tAuto) : viewUser));
    const eff = (capture || autoTour) ? {xray: view === 'exploded'} : userToggles;
    effNow = eff;

    emo.update(pose, eff);

    const cam = camFor(pose, view);
    if (!camInit || capture) { camPos.copy(cam.pos); camLook.copy(cam.look); camInit = true; }
    else {
      const k = 1 - Math.exp(-dt * 7);
      camPos.lerp(cam.pos, k); camLook.lerp(cam.look, k);
    }
    st.camera.position.copy(camPos);
    st.camera.lookAt(camLook);

    updateHotspots(pose, eff, view);
    updatePanels(pose, eff, view);
    st.render();
    return {};
  };

  return {
    render,
    resize: () => st.resize(),
    warm: () => warmComposer(st.renderer, st.composer, st.scene, st.camera),
  };
});
