// Skeleton mechanical watch in a glass case, built from code.
// Local frame: watch face in the XY plane, +z toward the viewer (crystal),
// case centre at the origin. The root group is tilted back slightly on its
// stand by the caller (rotation.x = -0.10, position y = 0.88).
import * as THREE from 'three';

const std = (color, rough = 0.6, metal = 0.1, extra = {}) =>
  new THREE.MeshStandardMaterial({color, roughness: rough, metalness: metal, ...extra});
const box = (w, h, d, mat, x = 0, y = 0, z = 0) => {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
  m.position.set(x, y, z); m.castShadow = true; m.receiveShadow = true;
  return m;
};
const cylZ = (r, len, mat, seg = 24) => { // axis along z
  const g = new THREE.CylinderGeometry(r, r, len, seg); g.rotateX(Math.PI / 2);
  const m = new THREE.Mesh(g, mat); m.castShadow = true; m.receiveShadow = true;
  return m;
};
const cylX = (r, len, mat, seg = 24) => { // axis along x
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
    {depth, bevelEnabled: true, bevelThickness: 0.015, bevelSize: 0.015, bevelSegments: 2, curveSegments: 16});
  g.translate(0, 0, -depth / 2);
  const m = new THREE.Mesh(g, mat); m.castShadow = true; m.receiveShadow = true;
  return m;
}
// gear with real teeth profile (extruded), lightening hole in the middle
function gearMesh(rOut, teeth, thick, mat, depthFrac = 0.14, sharp = false) {
  const rRoot = rOut * (1 - depthFrac);
  const shape = new THREE.Shape();
  const step = Math.PI * 2 / teeth;
  for (let i = 0; i < teeth; i++) {
    const a = i * step;
    const pts = sharp
      ? [[rRoot, a], [rOut, a + step * 0.42], [rRoot, a + step * 0.58]]
      : [[rRoot, a], [rOut, a + step * 0.28], [rOut, a + step * 0.5], [rRoot, a + step * 0.72]];
    for (const [r, ang] of pts) {
      const x = Math.cos(ang) * r, y = Math.sin(ang) * r;
      if (i === 0 && ang === a) shape.moveTo(x, y); else shape.lineTo(x, y);
    }
  }
  shape.closePath();
  const hole = new THREE.Path(); hole.absarc(0, 0, rOut * 0.2, 0, Math.PI * 2, true);
  shape.holes.push(hole);
  const geo = new THREE.ExtrudeGeometry(shape, {depth: thick, bevelEnabled: false, curveSegments: 3});
  geo.translate(0, 0, -thick / 2);
  const m = new THREE.Mesh(geo, mat); m.castShadow = true; m.receiveShadow = true;
  return m;
}
function makeWheel(rOut, teeth, thick, mat, pinionMat, spokeMat) {
  const g = new THREE.Group();
  g.add(gearMesh(rOut, teeth, thick, mat));
  const pinion = gearMesh(rOut * 0.36, 8, thick * 1.7, pinionMat, 0.2);
  pinion.position.z = -thick * 0.9;
  g.add(pinion);
  const hub = cylZ(rOut * 0.2, thick * 2.0, pinionMat, 16); g.add(hub);
  for (let i = 0; i < 2; i++) {
    const spoke = box(rOut * 1.7, rOut * 0.16, thick * 0.5, spokeMat, 0, 0, thick * 0.55);
    spoke.rotation.z = i * Math.PI / 2;
    g.add(spoke);
  }
  return g;
}

// --------------------------------------------------------------------- watch
export function buildWatch() {
  const caseMat = std('#cfd4da', 0.25, 0.9);
  const bridgeMat = std('#d5d9de', 0.4, 0.7);
  const plateMat = std('#c9ced4', 0.45, 0.7);
  const brassMat = std('#c9973f', 0.35, 0.9);
  const steelMat = std('#8d99a5', 0.4, 0.85);
  const darkMat = std('#2b3038', 0.6, 0.3);
  const rubyMat = std('#a31621', 0.3, 0.1, {emissive: '#5c0a12', emissiveIntensity: 0.7});
  const goldMat = std('#d8b25c', 0.3, 0.9);
  const shellMats = [caseMat, bridgeMat, plateMat];

  const root = new THREE.Group();
  const expl = [];
  const reg = (obj, dx, dy, dz) =>
    expl.push({obj, base: obj.position.clone(), dir: new THREE.Vector3(dx, dy, dz)});

  // mainplate + decorative screws/jewels
  const plate = cylZ(0.55, 0.035, plateMat, 64);
  plate.position.z = -0.07; plate.userData.part = 'barrel';
  root.add(plate);
  const screwAt = (x, y) => {
    const s = cylZ(0.018, 0.014, steelMat, 14); s.position.set(x, y, -0.045);
    root.add(s);
    const slot = box(0.026, 0.006, 0.004, darkMat, x, y, -0.037);
    slot.rotation.z = x * 3 + y * 5; root.add(slot);
  };
  screwAt(-0.42, -0.3); screwAt(0.45, -0.35); screwAt(-0.4, 0.38); screwAt(0.12, -0.48); screwAt(-0.15, 0.48);

  // mainspring barrel (wheel + drum)
  const barrelG = new THREE.Group(); barrelG.position.set(-0.26, 0.15, 0);
  barrelG.userData.part = 'barrel';
  barrelG.add(gearMesh(0.2, 36, 0.035, brassMat));
  const drum = cylZ(0.165, 0.055, goldMat, 40); drum.position.z = 0.01; barrelG.add(drum);
  const drumTop = cylZ(0.05, 0.07, steelMat, 20); barrelG.add(drumTop);
  root.add(barrelG);

  // gear train wheels
  const centerG = makeWheel(0.145, 28, 0.028, brassMat, steelMat, goldMat);
  centerG.position.set(0, 0, 0.02); centerG.userData.part = 'barrel'; root.add(centerG);
  const thirdG = makeWheel(0.115, 24, 0.024, goldMat, steelMat, brassMat);
  thirdG.position.set(0.13, 0.2, 0.04); thirdG.userData.part = 'escape'; root.add(thirdG);
  const fourthG = makeWheel(0.095, 20, 0.022, brassMat, steelMat, goldMat);
  fourthG.position.set(0.24, 0.08, 0.06); fourthG.userData.part = 'escape'; root.add(fourthG);

  // escape wheel: thin, sharp teeth
  const escapeG = new THREE.Group(); escapeG.position.set(0.33, -0.06, 0.08);
  escapeG.userData.part = 'escape';
  escapeG.add(gearMesh(0.075, 15, 0.012, goldMat, 0.35, true));
  const escHub = cylZ(0.016, 0.05, steelMat, 14); escapeG.add(escHub);
  for (let i = 0; i < 2; i++) {
    const spoke = box(0.13, 0.012, 0.008, goldMat, 0, 0, 0);
    spoke.rotation.z = i * Math.PI / 2; escapeG.add(spoke);
  }
  root.add(escapeG);

  // pallet fork between escape wheel and balance staff
  const palletG = new THREE.Group(); palletG.position.set(0.33, 0.09, 0.09);
  palletG.userData.part = 'pallet';
  palletG.add(cylZ(0.016, 0.05, steelMat, 12));
  const forkBody = box(0.035, 0.2, 0.018, steelMat, 0, 0.03, 0); palletG.add(forkBody);
  for (const s of [-1, 1]) {
    const arm = box(0.025, 0.13, 0.016, steelMat, s * 0.05, -0.07, 0);
    arm.rotation.z = -s * 0.5; palletG.add(arm);
    const jewel = box(0.02, 0.03, 0.02, rubyMat, s * 0.082, -0.125, 0);
    jewel.rotation.z = -s * 0.5; palletG.add(jewel);
    palletG.add(box(0.012, 0.05, 0.014, steelMat, s * 0.022, 0.15, 0)); // guard horns
  }
  root.add(palletG);

  // balance wheel + hairspring
  const balanceG = new THREE.Group(); balanceG.position.set(0.33, 0.32, 0.02);
  balanceG.userData.part = 'balance';
  const rim = new THREE.Mesh(new THREE.TorusGeometry(0.135, 0.018, 12, 48), goldMat);
  rim.castShadow = true; balanceG.add(rim);
  for (let i = 0; i < 8; i++) {
    const a = i * Math.PI / 4;
    const screw = cylZ(0.012, 0.032, steelMat, 10);
    screw.position.set(Math.cos(a) * 0.135, Math.sin(a) * 0.135, 0);
    balanceG.add(screw);
  }
  balanceG.add(box(0.26, 0.024, 0.018, goldMat, 0, 0, 0));
  const bar2 = box(0.26, 0.024, 0.018, goldMat, 0, 0, 0); bar2.rotation.z = Math.PI / 2; balanceG.add(bar2);
  balanceG.add(cylZ(0.015, 0.18, steelMat, 12));
  const roller = cylZ(0.032, 0.014, steelMat, 20); roller.position.z = -0.055; balanceG.add(roller);
  const impulsePin = box(0.012, 0.012, 0.03, rubyMat, 0.028, 0, -0.055); balanceG.add(impulsePin);
  root.add(balanceG);

  const HAIR_N = 240;
  const hairPos = new Float32Array(HAIR_N * 3);
  const hairGeo = new THREE.BufferGeometry();
  hairGeo.setAttribute('position', new THREE.BufferAttribute(hairPos, 3));
  const hairspring = new THREE.Line(hairGeo,
    new THREE.LineBasicMaterial({color: '#4f7cff', transparent: true, opacity: 0.95}));
  hairspring.position.set(0.33, 0.32, 0.13);
  hairspring.userData.part = 'balance';
  hairspring.frustumCulled = false;
  root.add(hairspring);

  // bridges over the train + balance cock
  const bridgesG = new THREE.Group(); root.add(bridgesG);
  const bridge1 = slab(0.52, 0.13, 0.03, 0.06, bridgeMat);
  bridge1.position.set(-0.12, 0.08, 0.09); bridge1.rotation.z = 0.5; bridgesG.add(bridge1);
  const bridge2 = slab(0.4, 0.11, 0.03, 0.05, bridgeMat);
  bridge2.position.set(0.18, 0.16, 0.11); bridge2.rotation.z = -0.35; bridgesG.add(bridge2);
  for (const [x, y] of [[-0.32, 0.18], [0.02, -0.02], [0.3, 0.26]]) {
    bridgesG.add(cylZ(0.02, 0.05, rubyMat, 14)).children;
    const j = cylZ(0.02, 0.05, rubyMat, 14); j.position.set(x, y, 0.12); bridgesG.add(j);
  }
  const cock = slab(0.1, 0.36, 0.03, 0.05, bridgeMat);
  cock.position.set(0.33, 0.42, 0.17); cock.userData.part = 'balance';
  bridgesG.add(cock);
  const cockJewel = cylZ(0.024, 0.04, rubyMat, 16);
  cockJewel.position.set(0.33, 0.32, 0.18); cockJewel.userData.part = 'balance';
  bridgesG.add(cockJewel);
  reg(bridgesG, 0, 0.06, 0.15);

  // hands (hour/min at centre, seconds on the fourth wheel)
  const makeHand = (w, len, tail, mat) => {
    const grp = new THREE.Group();
    grp.add(box(w, len, 0.012, mat, 0, len / 2 - 0.03, 0));
    grp.add(box(w * 0.8, tail, 0.012, mat, 0, -tail / 2, 0));
    grp.add(cylZ(0.02, 0.03, steelMat, 14));
    return grp;
  };
  const hourG = makeHand(0.035, 0.27, 0.08, darkMat); hourG.position.set(0, 0, 0.13); root.add(hourG);
  const minG = makeHand(0.028, 0.4, 0.09, darkMat); minG.position.set(0, 0, 0.15); root.add(minG);
  const secG = makeHand(0.012, 0.3, 0.1, std('#e87b2e', 0.5, 0.2));
  secG.position.set(0.24, 0.08, 0.14); root.add(secG);
  reg(hourG, 0, 0, 0.28); reg(minG, 0, 0, 0.32); reg(secG, 0, 0, 0.3);

  // case band + lugs
  const caseG = new THREE.Group(); root.add(caseG);
  const bandGeo = new THREE.CylinderGeometry(0.6, 0.6, 0.34, 72, 1, true); bandGeo.rotateX(Math.PI / 2);
  const band = new THREE.Mesh(bandGeo, caseMat);
  band.material = caseMat; band.castShadow = true; caseG.add(band);
  for (const sx of [-1, 1]) for (const sy of [-1, 1]) {
    const lug = box(0.09, 0.16, 0.18, caseMat, sx * 0.17, sy * 0.6, -0.02);
    lug.rotation.z = -sx * 0.25; lug.userData.part = 'crown';
    caseG.add(lug);
  }

  // bezel + crystal (front, glass)
  const bezelG = new THREE.Group(); bezelG.position.set(0, 0, 0.17); root.add(bezelG);
  const bezel = new THREE.Mesh(new THREE.TorusGeometry(0.585, 0.035, 16, 72), caseMat);
  bezel.castShadow = true; bezelG.add(bezel);
  reg(bezelG, 0, 0, 0.42);
  const crystalMat = new THREE.MeshPhysicalMaterial({
    color: 0xffffff, metalness: 0, roughness: 0.05, transparent: true,
    opacity: 0.16, envMapIntensity: 1.4, depthWrite: false,
  });
  const crystal = new THREE.Mesh(new THREE.CircleGeometry(0.565, 64), crystalMat);
  crystal.position.z = 0.03; crystal.renderOrder = 6; crystal.userData.part = 'screen';
  bezelG.add(crystal);

  // caseback ring + glass (rear)
  const backG = new THREE.Group(); backG.position.set(0, 0, -0.17); root.add(backG);
  const backRing = new THREE.Mesh(new THREE.TorusGeometry(0.58, 0.03, 14, 72), caseMat);
  backRing.castShadow = true; backG.add(backRing);
  const backGlass = new THREE.Mesh(new THREE.CircleGeometry(0.56, 64), crystalMat);
  backGlass.position.z = -0.01; backGlass.rotation.y = Math.PI; backGlass.renderOrder = 6;
  backG.add(backGlass);
  reg(backG, 0, 0, -0.4);

  // crown at 3 o'clock
  const crownG = new THREE.Group(); crownG.position.set(0.64, 0, 0); crownG.userData.part = 'crown';
  crownG.add(cylX(0.025, 0.1, steelMat, 14));
  const crownSpin = new THREE.Group(); crownSpin.position.x = 0.09; crownG.add(crownSpin);
  const crownBody = cylX(0.075, 0.09, std('#9aa3ab', 0.35, 0.9), 24); crownSpin.add(crownBody);
  for (let i = 0; i < 12; i++) {
    const a = i / 12 * Math.PI * 2;
    const groove = box(0.09, 0.02, 0.02, darkMat, 0, Math.cos(a) * 0.075, Math.sin(a) * 0.075);
    groove.rotation.x = a; crownSpin.add(groove);
  }
  const crownCap = cylX(0.05, 0.015, caseMat, 20); crownCap.position.x = 0.05; crownSpin.add(crownCap);
  root.add(crownG);
  reg(crownG, 0.3, 0, 0);

  // strap halves folded back on the stand
  const leatherMat = std('#6b4632', 0.85, 0.0);
  const strapTopG = new THREE.Group(); strapTopG.position.set(0, 0.62, -0.02); strapTopG.rotation.x = 0.5;
  const strapTop = slab(0.36, 0.62, 0.045, 0.05, leatherMat); strapTop.position.y = 0.28; strapTopG.add(strapTop);
  root.add(strapTopG);
  const strapBotG = new THREE.Group(); strapBotG.position.set(0, -0.62, -0.02); strapBotG.rotation.x = -0.5;
  const strapBot = slab(0.36, 0.62, 0.045, 0.05, leatherMat); strapBot.position.y = -0.28; strapBotG.add(strapBot);
  for (let i = 0; i < 3; i++) {
    const hole = cylZ(0.016, 0.05, darkMat, 10);
    hole.position.set(0, -0.38 - i * 0.14, 0); strapBotG.add(hole);
  }
  root.add(strapBotG);
  reg(strapTopG, 0, 0.18, -0.1); reg(strapBotG, 0, -0.18, -0.1);

  const update = (pose, opts) => {
    const ex = pose.explode || 0;
    balanceG.rotation.z = pose.balanceAngle;
    escapeG.rotation.z = pose.escapeRot;
    fourthG.rotation.z = pose.fourthRot;
    thirdG.rotation.z = pose.thirdRot;
    centerG.rotation.z = pose.centerRot;
    barrelG.rotation.z = pose.barrelRot + (pose.crownWind || 0) * 0.25;
    palletG.rotation.z = pose.palletAngle;
    hourG.rotation.z = -pose.hourAngle;
    minG.rotation.z = -pose.minAngle;
    secG.rotation.z = -pose.secAngle;
    crownSpin.rotation.x = (pose.crownWind || 0) * 3;
    // hairspring breathing spiral (inner end follows the staff, outer fixed)
    const N = HAIR_N;
    for (let i = 0; i < N; i++) {
      const f = i / (N - 1);
      const ang = f * Math.PI * 2 * 6 + pose.balanceAngle * 0.55 * (1 - f) + 0.6;
      const rad = (0.035 + f * 0.105) * (1 + 0.14 * pose.breath * (0.4 + 0.6 * f));
      hairPos[i * 3] = Math.cos(ang) * rad;
      hairPos[i * 3 + 1] = Math.sin(ang) * rad;
      hairPos[i * 3 + 2] = 0;
    }
    hairGeo.attributes.position.needsUpdate = true;
    for (const e of expl) e.obj.position.copy(e.base).addScaledVector(e.dir, ex);
    for (const m of shellMats) {
      m.transparent = opts.xray; m.opacity = opts.xray ? 0.14 : 1; m.depthWrite = !opts.xray;
    }
  };

  return {group: root, update};
}

// ----------------------------------------------------------------------- env
export function buildEnv() {
  const grp = new THREE.Group();
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(18, 12), std('#eae5da', 0.95, 0.0));
  floor.rotation.x = -Math.PI / 2; floor.receiveShadow = true; grp.add(floor);

  // watch stand: walnut base + tilted backrest the strap folds around
  const woodMat = std('#6b4a33', 0.7, 0.0);
  grp.add(box(1.5, 0.07, 0.85, woodMat, 0, 0.035, -0.15));
  const backrest = box(0.55, 0.95, 0.07, std('#3a4149', 0.6, 0.4), 0, 0.5, -0.42);
  backrest.rotation.x = 0.1; grp.add(backrest);
  grp.add(box(0.5, 0.06, 0.3, woodMat, 0, 0.1, -0.3));
  return grp;
}
