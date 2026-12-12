// EMO desktop robot geometry, built from code. Local frame: +z is the face
// front, +y up. The robot is modelled at ~10x scale (1 unit = 1 dm) so the
// desk scene reads well; proportions follow the real EMO: a big rounded head
// with a full-face screen, a small torso and two stepping feet.
// poseAt (kin.js) drives everything; the explode factor separates the modules.
import * as THREE from 'three';

const std = (color, rough = 0.6, metal = 0.1, extra = {}) =>
  new THREE.MeshStandardMaterial({color, roughness: rough, metalness: metal, ...extra});
const box = (w, h, d, mat, x = 0, y = 0, z = 0) => {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
  m.position.set(x, y, z); m.castShadow = true; m.receiveShadow = true;
  return m;
};
const cylY = (r, h, mat, x = 0, y = 0, z = 0, seg = 20) => {
  const m = new THREE.Mesh(new THREE.CylinderGeometry(r, r, h, seg), mat);
  m.position.set(x, y, z); m.castShadow = true; m.receiveShadow = true;
  return m;
};
const cylZ = (r, len, mat, seg = 20) => { // axis along z (toward viewer)
  const g = new THREE.CylinderGeometry(r, r, len, seg); g.rotateX(Math.PI / 2);
  const m = new THREE.Mesh(g, mat); m.castShadow = true; m.receiveShadow = true;
  return m;
};
const cylX = (r, len, mat, seg = 20) => { // axis along x (side to side)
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
    {depth, bevelEnabled: true, bevelThickness: 0.04, bevelSize: 0.04, bevelSegments: 3, curveSegments: 20});
  g.translate(0, 0, -depth / 2);
  const m = new THREE.Mesh(g, mat); m.castShadow = true; m.receiveShadow = true;
  return m;
}

// ----------------------------------------------------------------- live face
const fc = document.createElement('canvas'); fc.width = 512; fc.height = 384;
const fx = fc.getContext('2d');
let faceKey = '';
function drawFace(expr, open, lookX, lookY) {
  const key = [expr, Math.round(open * 24), Math.round(lookX * 8), Math.round(lookY * 8)].join('|');
  if (key === faceKey) return false;
  faceKey = key;
  const W = 512, H = 384, TAU = Math.PI * 2;
  const grad = fx.createLinearGradient(0, 0, 0, H);
  grad.addColorStop(0, '#0d1526'); grad.addColorStop(1, '#070c16');
  fx.fillStyle = grad; fx.fillRect(0, 0, W, H);
  fx.lineCap = 'round';
  const eyeY = 168, eyeDX = 104;
  const dx = lookX * 16, dy = lookY * 12;
  const eye = (cx) => {
    const ex = cx + dx, ey = eyeY + dy;
    if (expr === 'music') {
      fx.strokeStyle = '#8be9ff'; fx.lineWidth = 15;
      fx.beginPath(); fx.arc(ex, ey + 12, 34, Math.PI * 1.12, Math.PI * 1.88); fx.stroke();
      return;
    }
    const ry = Math.max(4, 46 * open);
    fx.fillStyle = '#a5f3fc';
    fx.beginPath(); fx.ellipse(ex, ey, 30, ry, 0, 0, TAU); fx.fill();
    if (open > 0.4) {
      fx.fillStyle = 'rgba(255,255,255,.85)';
      fx.beginPath(); fx.arc(ex - 6 + dx * 0.3, ey - ry * 0.35, 6, 0, TAU); fx.fill();
    }
  };
  eye(256 - eyeDX); eye(256 + eyeDX);
  if (expr === 'sleepy') {
    fx.strokeStyle = 'rgba(165,243,252,.45)'; fx.lineWidth = 5;
    for (const cx of [256 - eyeDX, 256 + eyeDX]) {
      fx.beginPath(); fx.moveTo(cx - 32, eyeY - 42 + dy); fx.lineTo(cx + 32, eyeY - 42 + dy); fx.stroke();
    }
  }
  if (expr === 'happy' || expr === 'music') {
    fx.fillStyle = 'rgba(244,114,182,.40)';
    for (const cx of [92, 420]) { fx.beginPath(); fx.ellipse(cx, 240, 26, 13, 0, 0, TAU); fx.fill(); }
  }
  if (expr === 'music') {
    fx.fillStyle = '#7c2d12';
    fx.beginPath(); fx.arc(256, 252, 42, Math.PI * 0.1, Math.PI * 0.9); fx.closePath(); fx.fill();
    fx.fillStyle = '#f472b6';
    fx.beginPath(); fx.ellipse(256, 288, 18, 9, 0, 0, TAU); fx.fill();
  } else if (expr === 'surprise') {
    fx.fillStyle = '#0f172a'; fx.strokeStyle = '#e0faff'; fx.lineWidth = 6;
    fx.beginPath(); fx.arc(256, 272, 19, 0, TAU); fx.fill(); fx.stroke();
  } else if (expr === 'sleepy') {
    fx.strokeStyle = '#e0faff'; fx.lineWidth = 7;
    fx.beginPath(); fx.arc(256, 272, 8, 0, TAU); fx.stroke();
  } else {
    fx.strokeStyle = '#e0faff'; fx.lineWidth = 10;
    fx.beginPath(); fx.arc(256, 258, 40, Math.PI * 0.15, Math.PI * 0.85); fx.stroke();
  }
  return true;
}

// --------------------------------------------------------------------- robot
export function buildEmo() {
  const shellMat = std('#f2f4f6', 0.35, 0.05);
  const bellyMat = std('#d7dde3', 0.5, 0.2);
  const trayMat = std('#2e343b', 0.65, 0.3);
  const darkMat = std('#2b3038', 0.6, 0.3);
  const bezelMat = std('#11151c', 0.3, 0.2);
  const soleMat = std('#22262c', 0.9, 0.0);
  const steelMat = std('#8d99a5', 0.4, 0.85);
  const shellMats = [shellMat, bellyMat, trayMat];

  const emo = new THREE.Group();
  const expl = [];
  const reg = (obj, dx, dy, dz) =>
    expl.push({obj, base: obj.position.clone(), dir: new THREE.Vector3(dx, dy, dz)});

  // feet (pivot at the ankle), stepping driven by pose
  const buildFoot = (side) => {
    const pivot = new THREE.Group();
    pivot.position.set(side * 0.18, 0.16, 0);
    pivot.userData.part = 'motor';
    pivot.add(cylY(0.042, 0.12, darkMat, 0, -0.02, 0));
    const foot = new THREE.Group(); foot.position.y = -0.16; pivot.add(foot);
    foot.add(box(0.24, 0.05, 0.36, soleMat, 0, 0.025, 0.01));
    foot.add(box(0.22, 0.07, 0.32, shellMat, 0, 0.085, 0.01));
    const motor = cylX(0.05, 0.15, steelMat, 18); motor.position.set(0, 0.09, -0.02); foot.add(motor);
    foot.add(box(0.16, 0.018, 0.03, std('#e87b2e', 0.5, 0.1), 0, 0.06, 0.185));
    emo.add(pivot);
    return pivot;
  };
  const footL = buildFoot(-1), footR = buildFoot(1);

  // upper body (everything above the ankles; bobs and rolls as one)
  const upper = new THREE.Group(); emo.add(upper);

  const torso = slab(0.66, 0.46, 0.42, 0.14, shellMat);
  torso.position.set(0, 0.40, 0); torso.userData.part = 'battery';
  upper.add(torso);
  const belly = box(0.42, 0.24, 0.015, bellyMat, 0, 0.42, 0.255);
  belly.userData.part = 'battery';
  upper.add(belly);
  const powerBtn = cylZ(0.028, 0.015, std('#0d2b2b', 0.3, 0.2, {emissive: '#2dd4bf', emissiveIntensity: 0.9}), 16);
  powerBtn.position.set(0, 0.36, 0.265); powerBtn.userData.part = 'battery';
  upper.add(powerBtn);

  // speaker grille (front-bottom of the torso)
  const speaker = new THREE.Group(); speaker.position.set(0, 0.24, 0.27);
  speaker.userData.part = 'speaker';
  for (let r = 0; r < 2; r++) for (let i = 0; i < 5; i++) {
    const d = cylZ(0.013, 0.012, darkMat, 10);
    d.position.set(-0.12 + i * 0.06, -0.03 + r * 0.06, 0);
    speaker.add(d);
  }
  upper.add(speaker);
  reg(speaker, 0, -0.3, 0.28);

  // battery pack inside the torso
  const batteryG = new THREE.Group(); batteryG.position.set(0, 0.38, 0);
  batteryG.userData.part = 'battery';
  batteryG.add(box(0.36, 0.12, 0.30, trayMat, 0, -0.03, 0));
  const cellMat = std('#3a6ea8', 0.5, 0.2);
  const capMat = std('#e87b2e', 0.5, 0.1);
  for (let i = 0; i < 4; i++) {
    batteryG.add(box(0.07, 0.16, 0.24, cellMat, -0.12 + i * 0.08, 0.01, 0));
    batteryG.add(box(0.072, 0.02, 0.24, capMat, -0.12 + i * 0.08, 0.10, 0));
  }
  upper.add(batteryG);
  reg(batteryG, 0, -0.02, -0.5);

  upper.add(cylY(0.09, 0.10, darkMat, 0, 0.64, 0)); // neck

  // head (pivots at the neck)
  const head = new THREE.Group(); head.position.set(0, 0.66, 0); upper.add(head);
  const shell = slab(1.02, 0.80, 0.50, 0.20, shellMat);
  shell.position.set(0, 0.42, 0); shell.userData.part = 'screen';
  head.add(shell);
  reg(shell, 0, 0.62, -0.15);

  const touchPad = box(0.24, 0.03, 0.20, std('#c9d1d8', 0.4, 0.4), 0, 0.855, 0);
  touchPad.userData.part = 'screen';
  head.add(touchPad);
  reg(touchPad, 0, 0.78, 0);

  // mainboard inside the head
  const boardG = new THREE.Group(); boardG.position.set(0, 0.42, -0.06);
  boardG.userData.part = 'mainboard';
  boardG.add(box(0.72, 0.52, 0.025, std('#1e7a46', 0.6, 0.1), 0, 0, 0));
  boardG.add(box(0.30, 0.22, 0.02, steelMat, -0.12, 0.08, 0.025));
  for (const [cx, cy] of [[0.18, 0.14], [0.22, -0.08], [-0.22, -0.16], [0.02, -0.18]]) {
    boardG.add(box(0.12, 0.09, 0.03, darkMat, cx, cy, 0.03));
  }
  head.add(boardG);
  reg(boardG, 0, 0.12, -0.55);

  // camera module behind the top-centre lens
  const camG = new THREE.Group(); camG.position.set(0, 0.62, 0.16);
  camG.userData.part = 'camera';
  camG.add(box(0.14, 0.10, 0.10, darkMat, 0, 0, 0));
  const lens = cylZ(0.034, 0.03, std('#0b1220', 0.25, 0.3), 20); lens.position.set(0, 0, 0.06); camG.add(lens);
  const glass = cylZ(0.018, 0.034, std('#0d2b2b', 0.2, 0.1, {emissive: '#67e8f9', emissiveIntensity: 0.9}), 16);
  glass.position.set(0, 0, 0.062); camG.add(glass);
  head.add(camG);
  reg(camG, 0, 0.62, 0.5);

  // face screen module
  const screenG = new THREE.Group(); screenG.position.set(0, 0.42, 0.27);
  screenG.userData.part = 'screen';
  const bezel = slab(0.92, 0.68, 0.05, 0.16, bezelMat);
  screenG.add(bezel);
  drawFace('happy', 1, 0, 0);
  const faceTex = new THREE.CanvasTexture(fc);
  faceTex.colorSpace = THREE.SRGBColorSpace;
  const screenMesh = new THREE.Mesh(new THREE.PlaneGeometry(0.84, 0.60),
    new THREE.MeshBasicMaterial({map: faceTex, toneMapped: false}));
  screenMesh.position.z = 0.075;
  screenG.add(screenMesh);
  head.add(screenG);
  reg(screenG, 0, 0.02, 0.7);

  const update = (pose, opts) => {
    const ex = pose.explode || 0;
    emo.rotation.y = pose.yaw;
    upper.position.y = pose.bodyY;
    upper.rotation.z = pose.bodyRoll;
    head.rotation.y = pose.headYaw;
    head.rotation.x = pose.headPitch;
    for (const e of expl) e.obj.position.copy(e.base).addScaledVector(e.dir, ex);
    const setFoot = (pivot, side, f) => {
      pivot.position.set(side * 0.18 + f.xOff + side * 0.38 * ex, 0.16 + f.lift - 0.04 * ex, 0);
      pivot.rotation.x = f.swing;
    };
    setFoot(footL, -1, pose.footL);
    setFoot(footR, 1, pose.footR);
    speaker.scale.setScalar(1 + 0.06 * (pose.pulse || 0));
    for (const m of shellMats) {
      m.transparent = opts.xray; m.opacity = opts.xray ? 0.12 : 1; m.depthWrite = !opts.xray;
    }
    if (drawFace(pose.expr, pose.eyeOpen, pose.lookX, pose.lookY)) faceTex.needsUpdate = true;
  };

  return {group: emo, update};
}

// ----------------------------------------------------------------------- desk
export function buildEnv() {
  const grp = new THREE.Group();
  const desk = new THREE.Mesh(new THREE.PlaneGeometry(16, 10), std('#d9c3a3', 0.9, 0.0));
  desk.rotation.x = -Math.PI / 2; desk.receiveShadow = true; grp.add(desk);

  // round charging/play mat under the robot
  const mat = cylY(1.15, 0.025, std('#2a9d8f', 0.8, 0.0), 0, 0.013, 0, 48);
  mat.castShadow = false; grp.add(mat);
  const matRing = new THREE.Mesh(new THREE.TorusGeometry(1.15, 0.015, 8, 64), std('#f2f4f6', 0.7, 0.0));
  matRing.rotation.x = Math.PI / 2; matRing.position.y = 0.026; grp.add(matRing);

  // charging skateboard dock behind the robot
  const dock = new THREE.Group(); dock.position.set(0, 0, -1.05);
  dock.add(box(0.95, 0.05, 0.48, std('#3a4149', 0.6, 0.4), 0, 0.035, 0));
  dock.add(box(0.80, 0.02, 0.36, std('#4b5563', 0.55, 0.5), 0, 0.07, 0));
  const gold = std('#d4af37', 0.3, 0.9);
  dock.add(box(0.07, 0.012, 0.07, gold, -0.12, 0.085, 0));
  dock.add(box(0.07, 0.012, 0.07, gold, 0.12, 0.085, 0));
  const led = new THREE.Mesh(new THREE.SphereGeometry(0.02, 12, 10),
    std('#0d2b2b', 0.3, 0.1, {emissive: '#2dd4bf', emissiveIntensity: 1.8}));
  led.position.set(0, 0.075, 0.22); dock.add(led);
  const cablePts = [new THREE.Vector3(0.3, 0.04, -0.24), new THREE.Vector3(0.55, 0.02, -0.6),
    new THREE.Vector3(0.9, 0.015, -1.0), new THREE.Vector3(1.6, 0.015, -1.3)];
  const cable = new THREE.Mesh(
    new THREE.TubeGeometry(new THREE.CatmullRomCurve3(cablePts), 32, 0.016, 8),
    std('#22262c', 0.7, 0.1));
  cable.castShadow = true; dock.add(cable);
  grp.add(dock);

  // props: book stack, mug, pencil
  const book1 = box(0.72, 0.07, 0.52, std('#b56b4c', 0.8, 0.0), -1.55, 0.035, -0.35);
  book1.rotation.y = 0.25; grp.add(book1);
  const book2 = box(0.62, 0.06, 0.46, std('#4c6b8a', 0.8, 0.0), -1.52, 0.10, -0.33);
  book2.rotation.y = 0.08; grp.add(book2);
  pages(book1); pages(book2);
  function pages(b) {
    const p = box(b.geometry.parameters.width * 0.94, b.geometry.parameters.height * 0.7,
      b.geometry.parameters.depth * 0.94, std('#f5efe0', 0.9, 0.0), 0, 0, 0.012);
    p.castShadow = false; b.add(p);
  }
  const mug = new THREE.Group(); mug.position.set(1.4, 0, 0.4);
  mug.add(cylY(0.11, 0.22, std('#e85d3d', 0.5, 0.05), 0, 0.11, 0, 24));
  const coffee = cylY(0.095, 0.012, std('#3b2416', 0.4, 0.0), 0, 0.215, 0, 24);
  coffee.castShadow = false; mug.add(coffee);
  const handle = new THREE.Mesh(new THREE.TorusGeometry(0.075, 0.018, 10, 24, Math.PI), std('#e85d3d', 0.5, 0.05));
  handle.position.set(0.13, 0.11, 0); handle.rotation.z = -Math.PI / 2; handle.castShadow = true;
  mug.add(handle);
  grp.add(mug);
  const pencil = cylY(0.016, 0.5, std('#f2b632', 0.6, 0.0), -0.9, 0.017, 0.75, 6);
  pencil.rotation.z = Math.PI / 2; pencil.rotation.y = 0.5;
  grp.add(pencil);
  return grp;
}
