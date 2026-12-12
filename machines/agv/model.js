// AGV + warehouse geometry, built from code in metres. Local frame: +x forward,
// +y up, +z left. pose.th is the heading in the XZ plane, so the group turns by
// rotation.y = -th. Everything the panels read (wheel angles, scan, lights,
// tote) is posed here from the same pose object kin.js computed.
import * as THREE from 'three';
import {DIM, LOOP, LOAD_CONV, DROP_CONV, STATIONS, pathSamples} from './kin.js';

const std = (color, rough = 0.6, metal = 0.1, extra = {}) =>
  new THREE.MeshStandardMaterial({color, roughness: rough, metalness: metal, ...extra});
const box = (w, h, d, mat, x = 0, y = 0, z = 0) => {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
  m.position.set(x, y, z); m.castShadow = true; m.receiveShadow = true;
  return m;
};
const cylZ = (r, len, mat, seg = 24) => { // cylinder with axis along local z
  const g = new THREE.CylinderGeometry(r, r, len, seg); g.rotateX(Math.PI / 2);
  const m = new THREE.Mesh(g, mat); m.castShadow = true; m.receiveShadow = true;
  return m;
};
const cylY = (r, h, mat, x = 0, y = 0, z = 0, seg = 20) => {
  const m = new THREE.Mesh(new THREE.CylinderGeometry(r, r, h, seg), mat);
  m.position.set(x, y, z); m.castShadow = true; m.receiveShadow = true;
  return m;
};
const mulberry32 = (seed) => () => {
  seed |= 0; seed = seed + 0x6D2B79F5 | 0;
  let t = Math.imul(seed ^ seed >>> 15, 1 | seed);
  t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
  return ((t ^ t >>> 14) >>> 0) / 4294967296;
};

// --------------------------------------------------------------------- the AGV
export function buildAGV() {
  const shellMat = std('#f4f6f8', 0.45, 0.15);
  const deckMat = std('#c8ced4', 0.55, 0.45);
  const stripeMat = std('#e4572e', 0.5, 0.1);
  const skirtMat = std('#2e343b', 0.65, 0.3);
  const darkMat = std('#2e343b', 0.65, 0.3);
  const tireMat = std('#17191c', 0.95, 0.0);
  const hubMat = std('#9aa3ab', 0.45, 0.85);
  const steelMat = std('#7d8894', 0.45, 0.8);
  const markerMat = std('#f2b632', 0.5, 0.0, {emissive: '#f2b632', emissiveIntensity: 0.35});
  const trayMat = std('#2e343b', 0.65, 0.3);
  const shellMats = [shellMat, deckMat, stripeMat, skirtMat, trayMat];

  const g = new THREE.Group();
  const L = DIM.len, W = DIM.wid;

  // chassis stack: skirt, shell, deck (deck top = DIM.deckY)
  g.add(box(L + 0.02, 0.10, W + 0.02, skirtMat, 0, 0.15, 0));
  const shell = box(L, 0.19, W, shellMat, 0, 0.255, 0); g.add(shell);
  g.add(box(L + 0.006, 0.045, W + 0.006, stripeMat, 0, 0.205, 0));
  const deckMesh = box(L * 0.99, 0.03, W * 0.99, deckMat, 0, DIM.deckY - 0.015, 0);
  deckMesh.userData.part = 'load';
  g.add(deckMesh);
  // deck lip rails
  g.add(box(L * 0.99, 0.022, 0.02, darkMat, 0, DIM.deckY + 0.008, W / 2 - 0.02));
  g.add(box(L * 0.99, 0.022, 0.02, darkMat, 0, DIM.deckY + 0.008, -W / 2 + 0.02));

  // front sensor bar (+x) and dots
  const frontBar = box(0.03, 0.09, W * 0.72, darkMat, L / 2 + 0.004, 0.22, 0);
  frontBar.userData.part = 'safety';
  g.add(frontBar);
  for (const zs of [-1, 1]) {
    const eye = cylZ(0.016, 0.012, std('#10151a', 0.25, 0.4), 16);
    eye.geometry.rotateY(Math.PI / 2); // axis -> x
    eye.position.set(L / 2 + 0.02, 0.22, zs * W * 0.24);
    eye.userData.part = 'safety';
    g.add(eye);
  }
  // rear panel + e-stop + status screen on the deck
  g.add(box(0.025, 0.12, W * 0.6, darkMat, -L / 2 - 0.002, 0.24, 0));
  const estop = cylY(0.028, 0.025, std('#c62f2f', 0.4, 0.1), -L / 2 + 0.10, DIM.deckY + 0.012, W / 2 - 0.10);
  g.add(estop);
  const screen = box(0.16, 0.018, 0.11, std('#0d2b2b', 0.3, 0.2, {emissive: '#1fbfae', emissiveIntensity: 0.55}), -L / 2 + 0.16, DIM.deckY + 0.009, -W / 2 + 0.12);
  screen.rotation.y = 0.0; g.add(screen);

  // internals (revealed by x-ray): battery cells, drive motors, controller
  const inner = new THREE.Group();
  const tray = box(0.64, 0.09, 0.46, trayMat, 0, 0.195, 0); tray.castShadow = false; inner.add(tray);
  const cellMat = std('#3a6ea8', 0.5, 0.2);
  for (let i = 0; i < 8; i++) {
    const c = box(0.06, 0.08, 0.40, cellMat, -0.245 + i * 0.07, 0.20, 0);
    c.castShadow = false; inner.add(c);
    const cap = box(0.062, 0.014, 0.40, stripeMat, -0.245 + i * 0.07, 0.247, 0);
    cap.castShadow = false; inner.add(cap);
  }
  const motorMat = std('#565f68', 0.4, 0.8);
  for (const zs of [-1, 1]) {
    const mot = cylZ(0.056, 0.13, motorMat, 20);
    mot.userData.part = 'motor';
    mot.position.set(0, DIM.wheelR, zs * (DIM.track / 2 - 0.11)); mot.castShadow = false; inner.add(mot);
    const gear = cylZ(0.038, 0.02, hubMat, 18);
    gear.userData.part = 'motor';
    gear.position.set(0, DIM.wheelR, zs * (DIM.track / 2 - 0.03)); gear.castShadow = false; inner.add(gear);
  }
  const board = box(0.30, 0.014, 0.22, std('#1e7a46', 0.6, 0.1), -0.05, 0.285, 0);
  board.castShadow = false; inner.add(board);
  for (let i = 0; i < 3; i++) {
    const chip = box(0.06, 0.012, 0.05, darkMat, -0.14 + i * 0.09, 0.298, (i % 2 ? 0.05 : -0.05));
    chip.castShadow = false; inner.add(chip);
  }
  inner.traverse((o) => { if (o.isMesh && !o.userData.part) o.userData.part = 'battery'; });
  g.add(inner);

  // wheels: tire + tread lugs + hub + one accent marker so rotation reads
  const buildWheel = (side) => { // side +1 = left (+z), -1 = right
    const spin = new THREE.Group();
    spin.userData.part = 'motor';
    spin.position.set(0, DIM.wheelR, side * DIM.track / 2);
    const tire = cylZ(DIM.wheelR, DIM.wheelW, tireMat, 30); spin.add(tire);
    for (let k = 0; k < 14; k++) {
      const a = k / 14 * Math.PI * 2;
      const lug = box(0.034, 0.012, DIM.wheelW * 0.9, tireMat, Math.cos(a) * (DIM.wheelR + 0.002), Math.sin(a) * (DIM.wheelR + 0.002), 0);
      lug.rotation.z = a; spin.add(lug);
    }
    const hub = cylZ(0.046, DIM.wheelW * 1.12, hubMat, 20); spin.add(hub);
    const face = cylZ(0.063, 0.008, darkMat, 24); face.position.z = side * (DIM.wheelW / 2 + 0.002); spin.add(face);
    const marker = box(0.026, 0.026, 0.01, markerMat, 0, 0.066, side * (DIM.wheelW / 2 + 0.007));
    spin.add(marker);
    g.add(spin);
    return spin;
  };
  const wheelL = buildWheel(1), wheelR = buildWheel(-1);

  // corner casters (spin with distance travelled)
  const casters = [];
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
    const spin = new THREE.Group();
    spin.position.set(sx * (L / 2 - 0.13), 0.035, sz * (W / 2 - 0.09));
    spin.add(cylZ(0.035, 0.024, tireMat, 16));
    spin.add(cylZ(0.014, 0.03, hubMat, 12));
    g.add(spin); casters.push(spin);
    g.add(box(0.05, 0.07, 0.05, darkMat, sx * (L / 2 - 0.13), 0.085, sz * (W / 2 - 0.09)));
  }

  // LiDAR: mast + spinning puck + scan rays/dots
  const mast = cylY(0.017, 0.20, darkMat, DIM.lidarX, 0.46, 0);
  mast.userData.part = 'lidar';
  g.add(mast);
  g.add(cylY(0.055, 0.03, darkMat, DIM.lidarX, DIM.lidarY - 0.032, 0));
  const rotor = new THREE.Group(); rotor.position.set(DIM.lidarX, DIM.lidarY, 0); rotor.userData.part = 'lidar'; g.add(rotor);
  rotor.add(cylY(0.050, 0.046, std('#22262b', 0.35, 0.25), 0, 0, 0, 28));
  const winMat = std('#0d2b2b', 0.25, 0.1, {emissive: '#37e0d4', emissiveIntensity: 1.1});
  rotor.add(cylY(0.051, 0.018, winMat, 0, 0, 0, 28));
  const scanGroup = new THREE.Group(); rotor.add(scanGroup);
  {
    const SX = [], DX = [];
    for (let k = 0; k < 36; k++) {
      const a = k / 36 * Math.PI * 2, c = Math.cos(a) * 2.6, s = Math.sin(a) * 2.6;
      SX.push(0, 0, 0, c, 0, s);
      DX.push(c, -DIM.lidarY + 0.015, s);
    }
    const lg = new THREE.BufferGeometry();
    lg.setAttribute('position', new THREE.Float32BufferAttribute(SX, 3));
    scanGroup.add(new THREE.LineSegments(lg, new THREE.LineBasicMaterial({color: '#37e0d4', transparent: true, opacity: 0.45})));
    const pg = new THREE.BufferGeometry();
    pg.setAttribute('position', new THREE.Float32BufferAttribute(DX, 3));
    scanGroup.add(new THREE.Points(pg, new THREE.PointsMaterial({color: '#37e0d4', size: 0.045, transparent: true, opacity: 0.9})));
  }

  // safety scanner field: yellow caution sector, red stop sector, ahead of the nose
  const safety = new THREE.Group(); safety.position.set(L / 2, 0, 0); safety.userData.part = 'safety'; g.add(safety);
  const sector = (r0, r1, color, op) => {
    const m = new THREE.Mesh(
      new THREE.RingGeometry(r0, r1, 24, 1, -0.5, 1.0),
      new THREE.MeshBasicMaterial({color, transparent: true, opacity: op, depthWrite: false, side: THREE.DoubleSide}));
    m.rotation.x = -Math.PI / 2; m.position.y = 0.015; m.renderOrder = 2;
    return m;
  };
  safety.add(sector(0.30, 0.72, '#f2b632', 0.32));
  safety.add(sector(0.72, 1.12, '#e23b3b', 0.38));

  // signal tower on the rear-left deck corner: blue charge / amber dwell / green drive
  const towerX = -L / 2 + 0.09, towerZ = W / 2 - 0.09;
  const towerPole = cylY(0.015, 0.20, darkMat, towerX, DIM.deckY + 0.10, towerZ);
  towerPole.userData.part = 'signal';
  g.add(towerPole);
  const lens = (dy, emissive) => std('#15181c', 0.3, 0.1, {emissive, emissiveIntensity: 0.12});
  const lightMats = {
    blue: lens(0, '#3a7bd5'),
    amber: lens(0, '#f2a832'),
    green: lens(0, '#35c759'),
  };
  for (const [key, dy] of [['blue', 0.035], ['amber', 0.072], ['green', 0.109]]) {
    const m = cylY(0.022, 0.03, lightMats[key], towerX, DIM.deckY + dy + 0.12, towerZ, 18);
    m.userData.part = 'signal';
    g.add(m);
  }

  // the tote (world-positioned separately by pose.tote)
  const toteMat = std('#d97b2f', 0.65, 0.0, {transparent: true});
  const toteDark = std('#b95f1d', 0.7, 0.0, {transparent: true});
  const toteInner = std('#8a4d16', 0.8, 0.0, {transparent: true});
  const tote = new THREE.Group();
  tote.userData.part = 'load';
  tote.add(box(0.52, 0.30, 0.36, toteMat, 0, 0.15, 0));
  tote.add(box(0.56, 0.035, 0.40, toteDark, 0, 0.30, 0));
  tote.add(box(0.46, 0.02, 0.30, toteInner, 0, 0.305, 0));
  tote.add(box(0.54, 0.05, 0.015, toteDark, 0, 0.24, 0.185));
  tote.add(box(0.54, 0.05, 0.015, toteDark, 0, 0.24, -0.185));
  const toteMats = [toteMat, toteDark, toteInner];

  const update = (pose, opts) => {
    g.position.set(pose.x, 0, pose.z);
    g.rotation.y = -pose.th;
    wheelL.rotation.z = -pose.phiL;
    wheelR.rotation.z = -pose.phiR;
    for (const c of casters) c.rotation.z = -pose.dist / 0.035;
    rotor.rotation.y = -pose.scan;
    scanGroup.visible = opts.lidarOn;
    safety.visible = opts.safetyOn;
    for (const m of shellMats) {
      m.transparent = opts.xray; m.opacity = opts.xray ? 0.10 : 1; m.depthWrite = !opts.xray;
    }
    const on = {green: 0.12, amber: 0.12, blue: 0.12};
    if (pose.mode === 'drive') on.green = 2.6;
    else if (pose.mode === 'charge') on.blue = 2.6;
    else on.amber = 2.6;
    for (const k in lightMats) lightMats[k].emissiveIntensity = on[k];
    tote.position.set(pose.tote.x, pose.tote.y, pose.tote.z);
    tote.rotation.y = -pose.tote.rot;
    const op = pose.tote.opacity;
    tote.visible = op > 0.01;
    for (const m of toteMats) m.opacity = op;
  };

  return {group: g, tote, update};
}

// ----------------------------------------------------------------- warehouse
function buildConveyor(x, z) {
  const grp = new THREE.Group(); grp.position.set(x, 0, z);
  const frameMat = std('#33506b', 0.55, 0.5);
  const rollerMat = std('#aab4bd', 0.4, 0.85);
  for (const zs of [-1, 1]) grp.add(box(1.9, 0.07, 0.05, frameMat, 0, 0.255, zs * 0.21));
  for (let i = 0; i < 9; i++) {
    const r = cylZ(0.022, 0.40, rollerMat, 14);
    r.position.set(-0.8 + i * 0.2, 0.285, 0);
    grp.add(r);
  }
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) grp.add(box(0.05, 0.26, 0.05, frameMat, sx * 0.85, 0.13, sz * 0.19));
  grp.add(box(0.04, 0.16, 0.46, frameMat, -0.97, 0.30, 0)); // end stop
  return grp;
}

function buildPallet(x, z, rotY, rng) {
  const grp = new THREE.Group(); grp.position.set(x, 0, z); grp.rotation.y = rotY;
  const wood = std('#b08c5a', 0.85, 0.0);
  for (let i = 0; i < 3; i++) grp.add(box(1.0, 0.025, 0.14, wood, 0, 0.025, -0.35 + i * 0.35));
  for (const sx of [-0.42, 0, 0.42]) for (const sz of [-0.35, 0.35]) grp.add(box(0.12, 0.09, 0.12, wood, sx, 0.075, sz));
  for (let i = 0; i < 5; i++) grp.add(box(1.0, 0.02, 0.13, wood, 0, 0.13, -0.38 + i * 0.19));
  const cols = ['#b99b78', '#a9885f', '#c8ad84'];
  const n = 3 + Math.floor(rng() * 2);
  for (let i = 0; i < n; i++) {
    const w = 0.3 + rng() * 0.16, h = 0.22 + rng() * 0.12;
    grp.add(box(w, h, 0.34, std(cols[i % 3], 0.85, 0), (rng() - 0.5) * 0.4, 0.14 + h / 2 + Math.floor(i / 2) * 0.30, (i % 2 ? 0.18 : -0.18)));
  }
  return grp;
}

export function buildEnv() {
  const grp = new THREE.Group();
  const rng = mulberry32(11);

  // floor + grid
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(30, 18), std('#b8c1c9', 0.95, 0.0));
  floor.rotation.x = -Math.PI / 2; floor.receiveShadow = true; grp.add(floor);
  const grid = new THREE.GridHelper(28, 56, 0x9fb0bc, 0xb4c0c9);
  grid.material.transparent = true; grid.material.opacity = 0.65; grid.position.y = 0.004;
  grp.add(grid);

  // guide ribbon along the loop
  {
    const pts = pathSamples(), n = pts.length, verts = [], norms = [], idx = [];
    for (let i = 0; i < n; i++) {
      const p = pts[i], px = -Math.sin(p.th), pz = Math.cos(p.th), hw = 0.075;
      verts.push(p.x + px * hw, 0.010, p.z + pz * hw, p.x - px * hw, 0.010, p.z - pz * hw);
      norms.push(0, 1, 0, 0, 1, 0);
      if (i < n - 1) { const a = i * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(verts, 3));
    geo.setAttribute('normal', new THREE.Float32BufferAttribute(norms, 3));
    geo.setIndex(idx);
    const ribbon = new THREE.Mesh(geo, std('#1f7a8c', 0.8, 0.0, {transparent: true, opacity: 0.75, side: THREE.DoubleSide}));
    ribbon.receiveShadow = true;
    grp.add(ribbon);
  }

  // station pads
  const padCols = {load: '#f2b632', charge: '#3a7bd5', drop: '#3fa46a'};
  for (const st of STATIONS) {
    const pad = new THREE.Mesh(new THREE.PlaneGeometry(1.9, 1.35),
      new THREE.MeshBasicMaterial({color: padCols[st.id], transparent: true, opacity: 0.28, depthWrite: false}));
    pad.rotation.x = -Math.PI / 2; pad.rotation.z = -st.th;
    pad.position.set(st.x, 0.006, st.z); pad.renderOrder = 1;
    grp.add(pad);
  }

  // conveyors + charging dock
  grp.add(buildConveyor(LOAD_CONV.x, LOAD_CONV.z));
  grp.add(buildConveyor(DROP_CONV.x, DROP_CONV.z));
  {
    const dock = new THREE.Group(); dock.position.set(LOOP.hx + 0.78, 0, 0.15);
    const dark = std('#2e343b', 0.6, 0.4);
    dock.add(box(0.34, 0.06, 0.34, dark, 0, 0.03, 0));
    dock.add(box(0.12, 0.85, 0.12, dark, 0, 0.48, 0));
    dock.add(box(0.06, 0.34, 0.24, std('#7d8894', 0.45, 0.8), -0.09, 0.62, 0));
    for (const zs of [-1, 1]) dock.add(box(0.02, 0.13, 0.07, std('#c9d1d8', 0.3, 0.9), -0.13, 0.62, zs * 0.06));
    const led = new THREE.Mesh(new THREE.SphereGeometry(0.02, 12, 10),
      std('#0d2b2b', 0.3, 0.1, {emissive: '#3a7bd5', emissiveIntensity: 1.6}));
    led.position.set(-0.06, 0.84, 0); dock.add(led);
    grp.add(dock);
  }

  // racking island: two rows with beams, shelves and cartons
  const upMat = std('#40607e', 0.5, 0.6);
  const beamMat = std('#dd6f35', 0.55, 0.3);
  const shelfMat = std('#9aa7b1', 0.7, 0.3);
  const cartonCols = ['#b99b78', '#a9885f', '#c8ad84', '#8f9aa3'];
  for (const rowZ of [-0.78, 0.78]) {
    for (let x = -1.9; x <= 1.91; x += 0.95) {
      for (const dz of [-0.25, 0.25]) grp.add(box(0.07, 1.9, 0.07, upMat, x, 0.95, rowZ + dz));
    }
    for (const ly of [0.5, 1.05, 1.6]) {
      for (const dz of [-0.25, 0.25]) grp.add(box(3.9, 0.09, 0.05, beamMat, 0, ly, rowZ + dz));
      grp.add(box(3.9, 0.03, 0.52, shelfMat, 0, ly - 0.06, rowZ));
    }
    for (const bx of [-1.425, -0.475, 0.475, 1.425]) {
      for (const ly of [0.56, 1.11, 1.66]) {
        if (rng() < 0.22) continue;
        const w = 0.34 + rng() * 0.26, h = 0.26 + rng() * 0.14;
        const m = box(w, h, 0.34 + rng() * 0.12, std(cartonCols[Math.floor(rng() * 4)], 0.85, 0),
          bx + (rng() - 0.5) * 0.18, ly + h / 2, rowZ + (rng() - 0.5) * 0.08);
        grp.add(m);
      }
    }
  }

  // pallets and cones outside the loop
  grp.add(buildPallet(-3.5, -2.5, 0.4, rng));
  grp.add(buildPallet(3.6, 2.4, -0.3, rng));
  grp.add(buildPallet(-3.6, 2.5, 1.2, rng));
  for (const [cx, cz] of [[3.9, -1.9], [-3.9, 1.8]]) {
    const cone = new THREE.Group(); cone.position.set(cx, 0, cz);
    const cm = std('#e4572e', 0.7, 0.0);
    const c1 = new THREE.Mesh(new THREE.ConeGeometry(0.14, 0.42, 18), cm);
    c1.position.y = 0.21; c1.castShadow = true; cone.add(c1);
    cone.add(cylY(0.095, 0.07, std('#f4f6f8', 0.7, 0), 0, 0.20, 0, 18));
    cone.add(box(0.3, 0.025, 0.3, cm, 0, 0.012, 0));
    grp.add(cone);
  }
  return grp;
}
