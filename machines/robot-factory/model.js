// Robot factory geometry: tilt-shift style miniature hall, conveyor line with
// station gantries, and the mini robots being assembled part by part.
// Robot local frame: +z is the face front, +y up, feet on y=0.
import * as THREE from 'three';
import {ST_X, TEARDOWN_X, DISPATCH_SLOTS, smoother} from './kin.js';

const std = (color, rough = 0.6, metal = 0.1, extra = {}) =>
  new THREE.MeshStandardMaterial({color, roughness: rough, metalness: metal, ...extra});
const box = (w, h, d, mat, x = 0, y = 0, z = 0) => {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
  m.position.set(x, y, z); m.castShadow = true; m.receiveShadow = true;
  return m;
};
const cylY = (r, h, mat, x = 0, y = 0, z = 0, seg = 18) => {
  const m = new THREE.Mesh(new THREE.CylinderGeometry(r, r, h, seg), mat);
  m.position.set(x, y, z); m.castShadow = true; m.receiveShadow = true;
  return m;
};
const cylZ = (r, len, mat, seg = 16) => {
  const g = new THREE.CylinderGeometry(r, r, len, seg); g.rotateX(Math.PI / 2);
  const m = new THREE.Mesh(g, mat); m.castShadow = true; m.receiveShadow = true;
  return m;
};
const cylX = (r, len, mat, seg = 16) => {
  const g = new THREE.CylinderGeometry(r, r, len, seg); g.rotateZ(Math.PI / 2);
  const m = new THREE.Mesh(g, mat); m.castShadow = true; m.receiveShadow = true;
  return m;
};
function roundedRectShape(w, h, r) {
  const s = new THREE.Shape(); const x = -w / 2, y = -h / 2;
  s.moveTo(x + r, y);
  s.lineTo(x + w - r, y); s.quadraticCurveTo(x + w, y, x + w, y + r);
  s.lineTo(x + w, y + h - r); s.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  s.lineTo(x + r, y + h); s.quadraticCurveTo(x, y + h, x, y + h - r);
  s.lineTo(x, y + r); s.quadraticCurveTo(x, y, x + r, y);
  return s;
}
function slab(w, h, depth, r, mat) {
  const g = new THREE.ExtrudeGeometry(roundedRectShape(w, h, r),
    {depth, bevelEnabled: true, bevelThickness: 0.02, bevelSize: 0.02, bevelSegments: 2, curveSegments: 16});
  g.translate(0, 0, -depth / 2);
  const m = new THREE.Mesh(g, mat); m.castShadow = true; m.receiveShadow = true;
  return m;
}

// shared happy-face texture for every robot screen (drawn once)
let sharedFaceTex = null;
function faceTexture() {
  if (sharedFaceTex) return sharedFaceTex;
  const c = document.createElement('canvas'); c.width = 256; c.height = 192;
  const x = c.getContext('2d');
  const g = x.createLinearGradient(0, 0, 0, 192);
  g.addColorStop(0, '#0d1526'); g.addColorStop(1, '#070c16');
  x.fillStyle = g; x.fillRect(0, 0, 256, 192);
  x.fillStyle = '#a5f3fc';
  for (const cx of [88, 168]) { x.beginPath(); x.ellipse(cx, 86, 15, 23, 0, 0, 6.2832); x.fill(); }
  x.fillStyle = 'rgba(244,114,182,.5)';
  for (const cx of [52, 204]) { x.beginPath(); x.ellipse(cx, 122, 13, 7, 0, 0, 6.2832); x.fill(); }
  x.strokeStyle = '#e0faff'; x.lineWidth = 6; x.lineCap = 'round';
  x.beginPath(); x.arc(128, 126, 22, Math.PI * 0.15, Math.PI * 0.85); x.stroke();
  sharedFaceTex = new THREE.CanvasTexture(c);
  sharedFaceTex.colorSpace = THREE.SRGBColorSpace;
  return sharedFaceTex;
}

// --------------------------------------------------------------------- robot
export function buildRobot() {
  const shellMat = std('#f2f4f6', 0.4, 0.08);
  const bellyMat = std('#d7dde3', 0.5, 0.2);
  const trayMat = std('#2e343b', 0.65, 0.3);
  const darkMat = std('#2b3038', 0.6, 0.3);
  const soleMat = std('#22262c', 0.9, 0.0);
  const steelMat = std('#8d99a5', 0.4, 0.85);
  const bezelMat = std('#11151c', 0.3, 0.2);
  const shellMats = [shellMat, bellyMat, trayMat];

  const g = new THREE.Group();
  const V3 = (x, y, z) => new THREE.Vector3(x, y, z);
  const lerp3 = (a, b, k) => new THREE.Vector3(
    a.x + (b.x - a.x) * k, a.y + (b.y - a.y) * k, a.z + (b.z - a.z) * k);

  // feet with drive motors (part 5 for hotspots)
  const buildFoot = (side) => {
    const pivot = new THREE.Group();
    pivot.position.set(side * 0.11, 0.13, 0);
    pivot.userData.part = 'motor';
    pivot.add(cylY(0.028, 0.1, darkMat, 0, -0.03, 0));
    const foot = new THREE.Group(); foot.position.y = -0.13; pivot.add(foot);
    foot.add(box(0.13, 0.035, 0.24, soleMat, 0, 0.018, 0.01));
    foot.add(box(0.12, 0.05, 0.22, shellMat, 0, 0.06, 0.01));
    const motor = cylX(0.032, 0.09, steelMat); motor.position.set(0, 0.075, -0.02); foot.add(motor);
    foot.add(box(0.09, 0.014, 0.02, std('#e87b2e', 0.5, 0.1), 0, 0.045, 0.125));
    g.add(pivot);
    return pivot;
  };
  const footL = buildFoot(-1), footR = buildFoot(1);

  // torso / chassis (part 0)
  const torsoG = new THREE.Group(); torsoG.userData.part = 'chassis'; g.add(torsoG);
  const torso = slab(0.36, 0.34, 0.26, 0.07, shellMat);
  torso.position.set(0, 0.34, 0); torsoG.add(torso);
  const belly = box(0.22, 0.16, 0.015, bellyMat, 0, 0.34, 0.145);
  belly.userData.part = 'chassis'; torsoG.add(belly);
  const powerBtn = cylZ(0.016, 0.012, std('#0d2b2b', 0.3, 0.2, {emissive: '#2dd4bf', emissiveIntensity: 0.9}), 12);
  powerBtn.position.set(0, 0.30, 0.155); powerBtn.userData.part = 'chassis'; torsoG.add(powerBtn);

  // speaker grille (own group for teardown)
  const speakerG = new THREE.Group(); speakerG.position.set(0, 0.22, 0.15);
  speakerG.userData.part = 'speaker';
  for (let i = 0; i < 5; i++) {
    const d = cylZ(0.009, 0.01, darkMat, 8);
    d.position.set(-0.08 + i * 0.04, 0, 0);
    speakerG.add(d);
  }
  g.add(speakerG);

  // battery pack (part 1), feeder comes from back-top
  const batteryG = new THREE.Group(); batteryG.userData.part = 'battery';
  batteryG.add(box(0.2, 0.12, 0.16, trayMat, 0, 0, 0));
  const cellMat = std('#3a6ea8', 0.5, 0.2);
  for (let i = 0; i < 3; i++) {
    batteryG.add(box(0.045, 0.15, 0.12, cellMat, -0.06 + i * 0.06, 0.015, 0));
    batteryG.add(box(0.047, 0.018, 0.12, std('#e87b2e', 0.5, 0.1), -0.06 + i * 0.06, 0.095, 0));
  }
  g.add(batteryG);

  // mainboard (part 2), feeder from back
  const boardG = new THREE.Group(); boardG.userData.part = 'mainboard';
  boardG.add(box(0.26, 0.2, 0.02, std('#1e7a46', 0.6, 0.1), 0, 0, 0));
  boardG.add(box(0.11, 0.08, 0.025, steelMat, -0.04, 0.03, 0.02));
  boardG.add(box(0.08, 0.06, 0.025, darkMat, 0.07, -0.04, 0.02));
  g.add(boardG);

  // head (part 3): shell + screen module + camera, feeder from above
  const headG = new THREE.Group(); headG.position.set(0, 0.51, 0); g.add(headG);
  const shellG = new THREE.Group(); shellG.position.set(0, 0.2, 0); shellG.userData.part = 'chassis';
  const shell = slab(0.48, 0.4, 0.3, 0.1, shellMat); shellG.add(shell); headG.add(shellG);
  const screenG = new THREE.Group(); screenG.position.set(0, 0.2, 0.16); screenG.userData.part = 'screen';
  const bezel = slab(0.42, 0.32, 0.03, 0.07, bezelMat); screenG.add(bezel);
  const screenMat = new THREE.MeshBasicMaterial({map: faceTexture(), toneMapped: false});
  screenMat.color.setHex(0x000000);
  const screenMesh = new THREE.Mesh(new THREE.PlaneGeometry(0.38, 0.28), screenMat);
  screenMesh.position.z = 0.045; screenG.add(screenMesh);
  headG.add(screenG);
  const camG = new THREE.Group(); camG.position.set(0, 0.34, 0.12); camG.userData.part = 'screen';
  camG.add(box(0.07, 0.05, 0.05, darkMat, 0, 0, 0));
  const lens = cylZ(0.017, 0.02, std('#0b1220', 0.25, 0.3), 14); lens.position.z = 0.03; camG.add(lens);
  headG.add(camG);

  // cardboard pack sleeve (part 5)
  const packG = new THREE.Group(); packG.userData.part = 'chassis';
  packG.add(box(0.44, 0.62, 0.36, std('#c8a06a', 0.85, 0.0), 0, 0, 0));
  packG.add(box(0.45, 0.05, 0.37, std('#a87f4c', 0.85, 0.0), 0, 0.33, 0));
  g.add(packG);

  const HOME = {
    battery: V3(0, 0.34, 0), board: V3(0, 0.38, -0.03),
    head: V3(0, 0.51, 0), pack: V3(0, 0.45, 0), speaker: V3(0, 0.22, 0.15),
  };
  const FEED = {
    battery: V3(0, 0.72, -0.55), board: V3(0, 0.68, -0.6),
    head: V3(0, 1.25, 0), pack: V3(-0.55, 0.45, 0),
  };

  const setState = (r, now, opts) => {
    const td = r.teardownK || 0;
    const kOf = (idx) => r.stageIdx > idx ? 1
      : (r.stageIdx === idx && r.state === 'processing') ? r.progress : 0;
    const bob = r.moving ? Math.abs(Math.sin(now * 9 + r.id * 1.7)) * 0.012 : 0;
    g.position.set(r.x, (r.yVis || 0) + bob, r.z);

    const place = (obj, home, feed, k, ex, ey, ez) => {
      const p = lerp3(feed, home, smoother(k));
      obj.position.set(p.x + ex * td, p.y + ey * td, p.z + ez * td);
      obj.visible = k > 0.02;
    };
    place(batteryG, HOME.battery, FEED.battery, kOf(1), 0, -0.04, -0.38);
    place(boardG, HOME.board, FEED.board, kOf(2), 0, 0.06, -0.4);
    place(headG, HOME.head, FEED.head, kOf(3), 0, 0, 0);
    shellG.position.set(0, 0.2 + 0.34 * td, -0.12 * td);
    screenG.position.set(0, 0.2 + 0.02 * td, 0.16 + 0.45 * td);
    camG.position.set(0, 0.34 + 0.2 * td, 0.12 + 0.3 * td);
    const packK = r.stageIdx === 5 ? (r.state === 'processing' ? r.progress : 1) : 0;
    place(packG, HOME.pack, FEED.pack, packK, 0, 0, 0);
    speakerG.position.set(HOME.speaker.x, HOME.speaker.y - 0.12 * td, HOME.speaker.z + 0.3 * td);

    const setFoot = (pivot, side, phase) => {
      const lift = r.moving ? Math.max(0, Math.sin(now * 9 + phase)) * 0.02 : 0;
      pivot.position.set(side * (0.11 + 0.2 * td), 0.13 + lift, 0);
      pivot.rotation.x = r.moving ? Math.sin(now * 9 + phase) * 0.16 : 0;
    };
    setFoot(footL, -1, 0);
    setFoot(footR, 1, Math.PI);

    screenMat.color.setHex(r.faceOn ? 0xffffff : 0x050505);
    for (const m of shellMats) {
      m.transparent = opts.xray; m.opacity = opts.xray ? 0.12 : 1; m.depthWrite = !opts.xray;
    }
  };

  return {group: g, setState};
}

// ----------------------------------------------------------------------- env
export function buildEnv() {
  const grp = new THREE.Group();
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(18, 11), std('#c6ccd3', 0.95, 0.0));
  floor.rotation.x = -Math.PI / 2; floor.receiveShadow = true; grp.add(floor);
  const grid = new THREE.GridHelper(18, 36, 0x9fb0bc, 0xbcc6cf);
  grid.material.transparent = true; grid.material.opacity = 0.4; grid.position.y = 0.004;
  grp.add(grid);

  // back wall panels + hanging light bars
  const wallMat = std('#dde3ea', 0.85, 0.0);
  for (let i = 0; i < 3; i++) grp.add(box(5.4, 2.7, 0.15, wallMat, -5.2 + i * 5.4, 1.35, -3.4));
  const winMat = std('#0d2b2b', 0.3, 0.1, {emissive: '#9fd8f0', emissiveIntensity: 0.55});
  for (let i = 0; i < 3; i++) grp.add(box(4.6, 0.7, 0.03, winMat, -5.2 + i * 5.4, 1.85, -3.31));
  const barMat = std('#333333', 0.4, 0.2, {emissive: '#fff3d6', emissiveIntensity: 2.2});
  for (const bx of [-3.2, 0, 3.2]) grp.add(box(1.8, 0.05, 0.16, barMat, bx, 2.65, -0.6));

  // safety lines along the belt
  const lineMat = std('#e8c33a', 0.7, 0.0);
  for (const zs of [-0.62, 0.62]) grp.add(box(11.4, 0.012, 0.09, lineMat, 0.4, 0.006, zs));

  // conveyor belt (top at y=0.34)
  const beltMat = std('#2e343b', 0.75, 0.3);
  const railMat = std('#5b6b7a', 0.5, 0.6);
  grp.add(box(9.1, 0.08, 0.72, beltMat, -0.35, 0.30, 0));
  for (const zs of [-1, 1]) grp.add(box(9.1, 0.06, 0.05, railMat, -0.35, 0.35, zs * 0.39));
  for (let x = -4.6; x <= 4.01; x += 1.8) {
    for (const zs of [-1, 1]) grp.add(box(0.08, 0.30, 0.08, railMat, x, 0.15, zs * 0.32));
  }
  const rollerMat = std('#8d99a5', 0.4, 0.85);
  for (let x = -4.8; x <= 4.21; x += 0.45) {
    const r = cylZ(0.035, 0.66, rollerMat, 12);
    r.position.set(x, 0.28, 0); r.castShadow = false;
    grp.add(r);
  }

  // station gantries (arms animate while processing)
  const arms = [], lights = [];
  const gantryMat = std('#5b6b7a', 0.5, 0.6);
  const accentMat = std('#e87b2e', 0.55, 0.2);
  const allX = [...ST_X, TEARDOWN_X];
  allX.forEach((sx, i) => {
    const gantry = new THREE.Group(); gantry.position.set(sx, 0, 0);
    gantry.userData.station = i;
    for (const zs of [-1, 1]) gantry.add(box(0.09, 1.55, 0.09, gantryMat, 0, 0.775, zs * 0.62));
    gantry.add(box(0.16, 0.14, 1.42, i === 6 ? accentMat : gantryMat, 0, 1.58, 0));
    const arm = new THREE.Group(); arm.position.set(0, 1.28, 0);
    arm.add(box(0.12, 0.45, 0.4, accentMat, 0, -0.22, 0));
    arm.add(box(0.05, 0.22, 0.05, gantryMat, -0.1, -0.5, -0.12));
    arm.add(box(0.05, 0.22, 0.05, gantryMat, 0.1, -0.5, 0.12));
    gantry.add(arm);
    arms.push(arm);
    const lightMat = std('#15181c', 0.35, 0.1, {emissive: '#35c759', emissiveIntensity: 0.4});
    const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.045, 14, 12), lightMat);
    lamp.position.set(0, 1.72, 0); gantry.add(lamp);
    lights.push(lightMat);
    grp.add(gantry);
  });

  // feeder bins behind the production stations
  const binCols = ['#8d99a5', '#e87b2e', '#1e7a46', '#f2f4f6', '#57606c', '#c8a06a'];
  ST_X.forEach((sx, i) => {
    if (i === 4) return; // test station has no feeder
    const bin = new THREE.Group(); bin.position.set(sx, 0, -0.92);
    const bm = std('#46525f', 0.6, 0.4);
    bin.add(box(0.62, 0.06, 0.4, bm, 0, 0.03, 0));
    bin.add(box(0.62, 0.22, 0.04, bm, 0, 0.14, -0.18));
    bin.add(box(0.04, 0.22, 0.4, bm, -0.29, 0.14, 0));
    bin.add(box(0.04, 0.22, 0.4, bm, 0.29, 0.14, 0));
    const part = box(0.3, 0.1, 0.22, std(binCols[i], 0.6, 0.2), 0, 0.12, 0);
    part.rotation.y = (i % 2 ? 0.2 : -0.15);
    bin.add(part);
    grp.add(bin);
  });

  // teardown bay platform
  const bay = cylY(0.85, 0.06, std('#2a9d8f', 0.8, 0.0), TEARDOWN_X, 0.27, 0, 40);
  grp.add(bay);
  const bayRing = new THREE.Mesh(new THREE.TorusGeometry(0.85, 0.02, 8, 48), std('#f2f4f6', 0.7, 0.0));
  bayRing.rotation.x = Math.PI / 2; bayRing.position.set(TEARDOWN_X, 0.30, 0); grp.add(bayRing);

  // dispatch platform (finished robots park here)
  grp.add(box(2.7, 0.18, 1.35, std('#46525f', 0.7, 0.3), 5.35, 0.09, -1.22));
  grp.add(box(2.7, 0.5, 0.06, std('#5b6b7a', 0.6, 0.4), 5.35, 0.43, -1.86));

  // crates along the back
  const crateCols = ['#b99b78', '#7d8a96', '#c8a06a'];
  [[-5.6, -2.2], [-4.9, -2.25], [-5.25, -2.2], [6.4, -2.3]].forEach(([cx, cz], i) => {
    const lift = i === 2 ? 0.42 : 0;
    grp.add(box(0.55, 0.42, 0.55, std(crateCols[i % 3], 0.85, 0), cx, 0.21 + lift, cz));
  });

  return {group: grp, arms, lights};
}
