import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';

/* ==========================================================================
   石英晶体（点群 32）压电效应 · 方向性交互模型
   世界坐标：+X 屏幕右、+Y 屏幕上、+Z 朝观察者。
   晶体坐标：Z 光轴沿六方柱轴（世界 +Y）；X 电轴指向六方柱的一条棱线（世界 XZ 平面的 30°方向）；Y 机械轴垂直穿过柱面（120°方向）。
   ========================================================================== */

const D11 = 2.31e-12;        // C/N  石英 d11
const EPS_R = 4.5;           // 石英相对介电常数
const EPS0 = 8.854e-12;
const F_MAX = 50;            // N，滑杆 100% 对应 50 N
const WAFER = { a: 6e-3, c: 5e-3, b: 0.5e-3 };   // m：长 a、高 c、厚 b

const state = { mode: 'crystal', cut: 'X', dir: 'X', force: 0.5 };

const $ = (s) => document.querySelector(s);
const stage = $('#stage');

/* ---------------------------------------------------------------- renderer */
const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 2));
renderer.setSize(stage.clientWidth, stage.clientHeight);
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.12;
stage.appendChild(renderer.domElement);

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(34, stage.clientWidth / stage.clientHeight, 0.1, 120);

const controls = new OrbitControls(camera, renderer.domElement);
controls.enableDamping = true;
controls.dampingFactor = 0.08;
controls.minDistance = 3;
controls.maxDistance = 24;
controls.enablePan = false;
controls.maxPolarAngle = Math.PI * 0.88;

scene.add(new THREE.HemisphereLight(0x9ad8ea, 0x07111c, 2.0));
const key = new THREE.DirectionalLight(0xffc59d, 2.6); key.position.set(5, 7, 6); scene.add(key);
const fill = new THREE.DirectionalLight(0x77c6ff, 2.0); fill.position.set(-6, -3, 5); scene.add(fill);
const rim = new THREE.DirectionalLight(0x5ff0e0, 1.4); rim.position.set(0, 4, -7); scene.add(rim);

/* ---------------------------------------------------------------- materials */
const MAT = {
  quartz: new THREE.MeshStandardMaterial({
    color: 0x8fd3ea, roughness: 0.18, metalness: 0.05,
    transparent: true, opacity: 0.34, side: THREE.DoubleSide,
    emissive: 0x0d3a4d, emissiveIntensity: 0.35,
  }),
  wafer: new THREE.MeshStandardMaterial({
    color: 0xd8f4ff, roughness: 0.16, metalness: 0.04,
    transparent: true, opacity: 0.72, side: THREE.FrontSide,
    emissive: 0x2f8fb8, emissiveIntensity: 0.55,
  }),
  electrode: new THREE.MeshStandardMaterial({ color: 0xc9d6e4, roughness: 0.35, metalness: 0.85 }),
  edge: new THREE.LineBasicMaterial({ color: 0xdff4ff, transparent: true, opacity: 0.85 }),
  plane: new THREE.MeshBasicMaterial({
    color: 0x66d9ff, transparent: true, opacity: 0.3, side: THREE.DoubleSide, depthWrite: false,
  }),
  planeEdge: new THREE.LineBasicMaterial({ color: 0xffd8a8, transparent: true, opacity: 0.9 }),
  force: new THREE.MeshStandardMaterial({
    color: 0x4bd778, roughness: 0.3, metalness: 0.15, emissive: 0x0c4a28, emissiveIntensity: 0.7,
  }),
  tension: new THREE.MeshStandardMaterial({
    color: 0xf0a36b, roughness: 0.3, metalness: 0.15, emissive: 0x4a220c, emissiveIntensity: 0.7,
  }),
};

/* ---------------------------------------------------------------- helpers */
function labelSprite(text, color = '#ffffff', size = 132) {
  const c = document.createElement('canvas');
  c.width = 256; c.height = 128;
  const g = c.getContext('2d');
  g.clearRect(0, 0, 256, 128);
  g.font = `bold ${size}px "Microsoft YaHei", sans-serif`;
  g.textAlign = 'center'; g.textBaseline = 'middle';
  g.shadowColor = 'rgba(0,10,18,.85)'; g.shadowBlur = 10;
  g.fillStyle = color;
  g.fillText(text, 128, 70);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  const mat = new THREE.SpriteMaterial({ map: tex, transparent: true, depthTest: false, depthWrite: false });
  const spr = new THREE.Sprite(mat);
  spr.scale.set(0.62, 0.31, 1);
  spr.renderOrder = 50;
  return spr;
}

function signSprite(sign, scale = 0.34) {
  const c = document.createElement('canvas');
  c.width = 128; c.height = 128;
  const g = c.getContext('2d');
  g.clearRect(0, 0, 128, 128);
  g.beginPath(); g.arc(64, 64, 52, 0, Math.PI * 2);
  g.fillStyle = sign > 0 ? 'rgba(255,107,107,.92)' : 'rgba(90,168,255,.92)';
  g.fill();
  g.lineWidth = 6; g.strokeStyle = 'rgba(255,255,255,.85)'; g.stroke();
  g.fillStyle = '#fff'; g.font = 'bold 74px "Microsoft YaHei"';
  g.textAlign = 'center'; g.textBaseline = 'middle';
  g.fillText(sign > 0 ? '+' : '−', 64, 68);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  const spr = new THREE.Sprite(new THREE.SpriteMaterial({
    map: tex, transparent: true, depthTest: false, depthWrite: false, opacity: 0.95,
  }));
  spr.scale.setScalar(scale);
  spr.renderOrder = 60;
  return spr;
}

function arrowDir(dirVec, len = 1.0, color = 0xffc59d, radius = 0.045) {
  const g = new THREE.Group();
  const mat = new THREE.MeshStandardMaterial({
    color, roughness: 0.3, metalness: 0.2, emissive: 0x2a1206, emissiveIntensity: 0.5,
  });
  const shaft = new THREE.Mesh(new THREE.CylinderGeometry(radius, radius, len, 10), mat);
  shaft.position.y = len / 2;
  g.add(shaft);
  const head = new THREE.Mesh(new THREE.ConeGeometry(radius * 3.0, radius * 7, 14), mat);
  head.position.y = len + radius * 3.4;
  g.add(head);
  g.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dirVec.clone().normalize());
  return g;
}

const AX = {
  X: new THREE.Vector3(Math.sqrt(3) / 2, 0, 0.5),   // 沿六方柱棱线（30°）
  Y: new THREE.Vector3(-0.5, 0, Math.sqrt(3) / 2),     // 穿过柱面（120°，与 X 垂直）
  Z: new THREE.Vector3(0, 1, 0),                        // 六方柱轴 / 光轴
};
const AXCOLOR = { X: 0xf0a36b, Y: 0x4bd778, Z: 0x5aa8ff };

/* ---------------------------------------------------------------- 晶体 */
function quartzGeometry(R = 1, H = 2.4, tip = 0.56, off = 0.36) {
  const pos = [];
  const top = [], bot = [];
  for (let i = 0; i < 6; i += 1) {
    const a = (Math.PI / 3) * i + Math.PI / 6;
    top.push(new THREE.Vector3(R * Math.cos(a), H / 2, R * Math.sin(a)));
    bot.push(new THREE.Vector3(R * Math.cos(a), -H / 2, R * Math.sin(a)));
  }
  const apexT = new THREE.Vector3(off * R, H / 2 + tip, 0);
  const apexB = new THREE.Vector3(-off * R, -H / 2 - tip, 0);

  const tri = (p, q, r) => { pos.push(p.x, p.y, p.z, q.x, q.y, q.z, r.x, r.y, r.z); };
  for (let i = 0; i < 6; i += 1) {
    const j = (i + 1) % 6;
    tri(bot[i], bot[j], top[j]);
    tri(bot[i], top[j], top[i]);
    tri(top[i], top[j], apexT);
    tri(bot[j], bot[i], apexB);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.computeVertexNormals();
  return g;
}

const crystalGroup = new THREE.Group();
const crystalGeo = quartzGeometry();
const crystalMesh = new THREE.Mesh(crystalGeo, MAT.quartz);
crystalMesh.renderOrder = 2;
crystalGroup.add(crystalMesh);
crystalGroup.add(new THREE.LineSegments(new THREE.EdgesGeometry(crystalGeo), MAT.edge));

const axisGroup = new THREE.Group();
['X', 'Y', 'Z'].forEach((k) => {
  const L = 2.55;
  const arrow = arrowDir(AX[k], L, AXCOLOR[k], 0.035);
  axisGroup.add(arrow);
  const lab = labelSprite(k, '#' + AXCOLOR[k].toString(16).padStart(6, '0'), 118);
  lab.position.copy(AX[k]).multiplyScalar(L + 0.32);
  axisGroup.add(lab);
});
crystalGroup.add(axisGroup);
scene.add(crystalGroup);

/* ---------------------------------------------------------------- 切割：一刀切开 */
renderer.localClippingEnabled = true;
const clipA = new THREE.Plane(new THREE.Vector3(0, 0, 1), 10);
const clipB = new THREE.Plane(new THREE.Vector3(0, 0, 1), 10);
const matHalfA = MAT.quartz.clone(); matHalfA.clippingPlanes = [clipA];
const matHalfB = MAT.quartz.clone(); matHalfB.clippingPlanes = [clipB];

const cutGroup = new THREE.Group();
const halfA = new THREE.Mesh(crystalGeo, matHalfA);
const halfB = new THREE.Mesh(crystalGeo, matHalfB);
halfA.renderOrder = 2; halfB.renderOrder = 2;
cutGroup.add(halfA, halfB);
scene.add(cutGroup);

/* 刀片（薄板，沿切面法向扫入） */
const bladeMat = new THREE.MeshStandardMaterial({
  color: 0x8fe3ff, roughness: 0.1, metalness: 0.6,
  emissive: 0x2f8fb8, emissiveIntensity: 0.9,
  transparent: true, opacity: 0.3, side: THREE.DoubleSide,
});
const blade = new THREE.Mesh(new THREE.BoxGeometry(2.55, 2.55, 0.03), bladeMat);
cutGroup.add(blade);
const bladeEdge = new THREE.LineSegments(
  new THREE.EdgesGeometry(new THREE.BoxGeometry(2.55, 2.55, 0.03)),
  new THREE.LineBasicMaterial({ color: 0xd9f7ff, transparent: true, opacity: 0.95 }),
);
blade.add(bladeEdge);

let cutT = 0;

function applyCutGeom() {
  const n = cutNormal(state.cut);
  // 刀片与半块的朝向：把局部 z 对齐到法向
  const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, 1), n);
  blade.quaternion.copy(q);
}

function updateCut(dt) {
  cutT += dt;
  const n = cutNormal(state.cut);
  const T = cutT;
  // 1) 刀片扫入：s 从 2.6 降到 0
  const sweep = Math.min(1, T / 1.1);
  const s = THREE.MathUtils.lerp(2.9, 0, sweep * sweep);
  // 2) 切开后两半分开
  const gap = Math.min(1, Math.max(0, (T - 1.1) / 0.9));
  const g = THREE.MathUtils.lerp(0, 0.36, gap) * (s <= 0.001 ? 1 : 0);
  // 3) 刀片退出
  bladeMat.opacity = T < 1.5 ? 0.3 : Math.max(0, 0.3 * (1 - (T - 1.5) / 0.4));
  blade.visible = bladeMat.opacity > 0.01;
  blade.position.copy(n).multiplyScalar(s);

  // 半块：n·p <= s-g 与 n·p >= s+g
  clipA.set(n.clone().negate(), s - g);
  clipB.set(n.clone(), -(s + g));

  // 4) 晶片抽出
  const out = Math.min(1, Math.max(0, (T - 1.6) / 1.2));
  const e = out * out * (3 - 2 * out);
  waferGroup.position.copy(n).multiplyScalar(THREE.MathUtils.lerp(0, 2.35, e));
  MAT.wafer.opacity = 0.72 * Math.min(1, out * 1.6);
}

/* ---------------------------------------------------------------- 晶片 */
const waferGroup = new THREE.Group();
let waferBody = null;

const WA = 2.3, WC = 1.9, WB = 0.16;

function cutNormal(cut) {
  if (cut === 'X') return AX.X.clone();
  if (cut === 'Y') return AX.Y.clone();
  if (cut === 'Z') return AX.Z.clone();
  const a = THREE.MathUtils.degToRad(35.25);
  return AX.Z.clone().multiplyScalar(Math.cos(a)).add(AX.Y.clone().multiplyScalar(Math.sin(a)));
}

function buildWafer() {
  waferGroup.clear();
  const geo = new THREE.BoxGeometry(WA, WC, WB);
  waferBody = new THREE.Mesh(geo, MAT.wafer);
  waferBody.renderOrder = 3;
  waferGroup.add(waferBody);
  waferGroup.add(new THREE.LineSegments(new THREE.EdgesGeometry(geo), MAT.edge));
  [1, -1].forEach((s) => {
    const e = new THREE.Mesh(new THREE.BoxGeometry(WA * 0.96, WC * 0.96, 0.035), MAT.electrode);
    e.position.z = s * (WB / 2 + 0.02);
    waferGroup.add(e);
  });
  waferGroup.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), cutNormal(state.cut));
}
scene.add(waferGroup);

/* ---------------------------------------------------------------- 力箭头 */
const forceGroup = new THREE.Group();
scene.add(forceGroup);

function rebuildForce() {
  forceGroup.clear();
  const dir = AX[state.dir];
  const tension = state.force < 0;
  const mat = tension ? MAT.tension : MAT.force;
  const span = 1.9;
  [1, -1].forEach((s) => {
    const g = new THREE.Group();
    const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 1.02, 10), mat);
    shaft.position.y = 0.5;
    g.add(shaft);
    const head = new THREE.Mesh(new THREE.ConeGeometry(0.15, 0.36, 12), mat);
    head.position.y = 1.2;
    g.add(head);
    g.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir);
    if ((s > 0) !== tension) {
      g.quaternion.multiply(new THREE.Quaternion().setFromAxisAngle(dir, Math.PI));
    }
    g.position.copy(dir).multiplyScalar(s * span);
    forceGroup.add(g);
  });
}

/* ---------------------------------------------------------------- 电荷 */
const chargeGroup = new THREE.Group();
scene.add(chargeGroup);

function rebuildCharges() {
  chargeGroup.clear();
  const { q } = physics();
  if (Math.abs(q) < 1e-14 || !waferBody) return;

  // 晶片局部坐标：x 为厚度 b，y 为高 c，z 为长 a
  const view = camTarget.pos.clone().normalize();
  const nWorld = new THREE.Vector3(0, 0, 1).applyQuaternion(waferGroup.quaternion);
  const nearSign = nWorld.dot(view) >= 0 ? 1 : -1;
  const s = nearSign * (q > 0 ? 1 : -1);

  for (let iy = -1; iy <= 1; iy += 1) {
    for (let iz = -1; iz <= 1; iz += 1) {
      if (Math.abs(iy) + Math.abs(iz) > 1) continue;
      const local = new THREE.Vector3(iz * WA * 0.3, iy * WC * 0.3, nearSign * (WB / 2 + 0.05));
      const p = waferGroup.localToWorld(local);
      const spr = signSprite(s, 0.32);
      spr.position.copy(p);
      chargeGroup.add(spr);
    }
  }
  const topLocal = new THREE.Vector3(0, WC / 2 + 0.28, 0);
  const back = labelSprite(`背面 ${s > 0 ? '−Q' : '+Q'}`, '#9fc4d6', 58);
  back.scale.set(0.9, 0.28, 1);
  back.position.copy(waferGroup.localToWorld(topLocal));
  chargeGroup.add(back);
}

/* ---------------------------------------------------------------- 对比模式 */
const compareGroup = new THREE.Group();
scene.add(compareGroup);

function buildCompare() {
  compareGroup.clear();
  ['X', 'Y', 'Z'].forEach((d, i) => {
    const g = new THREE.Group();
    const box = new THREE.Mesh(new THREE.BoxGeometry(1.5, 1.25, 0.12), MAT.wafer);
    g.add(box);
    g.add(new THREE.LineSegments(new THREE.EdgesGeometry(box.geometry), MAT.edge));
    [1, -1].forEach((s) => {
      const e = new THREE.Mesh(new THREE.BoxGeometry(1.44, 1.19, 0.03), MAT.electrode);
      e.position.z = s * 0.075;
      g.add(e);
    });
    g.position.set((i - 1) * 3.2, 0, 0);
    g.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), new THREE.Vector3(0.5, 0.22, 1).normalize());

    const f = arrowDir(AX[d], 0.55, AXCOLOR[d], 0.035);
    f.position.copy(AX[d]).multiplyScalar(-1.35);
    g.add(f);

    const lab = labelSprite(`F ∥ ${d}`, '#eaf7ff', 96);
    lab.position.set(0, 1.2, 0);
    g.add(lab);

    const qv = d === 'Z' ? 0 : (d === 'X' ? 1 : -1);
    if (qv !== 0) {
      [[0.86, qv], [-0.86, -qv]].forEach(([x, s]) => {
        const spr = signSprite(s, 0.34);
        spr.position.set(x, 0, 0.16);
        g.add(spr);
      });
    } else {
      const lab2 = labelSprite('无电荷', '#ffb26b', 82);
      lab2.position.set(0, -0.95, 0);
      g.add(lab2);
    }
    compareGroup.add(g);
  });
}

/* ---------------------------------------------------------------- 物理 */
function physics() {
  const A = WAFER.a * WAFER.c;
  const t = WAFER.b;
  const F = state.force * F_MAX;
  const sigma = F / A;
  const d = state.dir === 'X' ? D11 : state.dir === 'Y' ? -D11 : 0;
  const q = d * sigma;
  const Q = q * A;
  const C = (EPS0 * EPS_R * A) / t;
  return { A, t, F, sigma, d, q, Q, C, U: C > 0 ? Q / C : 0 };
}

function updateReadout() {
  const p = physics();
  $('#vF').textContent = `${p.F >= 0 ? '压' : '拉'} ${Math.abs(p.F).toFixed(1)} N`;
  $('#vS').textContent = `${(p.sigma / 1e6).toFixed(2)} MPa`;
  $('#vQ').textContent = `${(Math.abs(p.q) * 1e6).toFixed(3)} μC/m²`;
  $('#vQtot').textContent = `${(Math.abs(p.Q) * 1e12).toFixed(1)} pC`;
  $('#vU').textContent = `${Math.abs(p.U).toFixed(1)} V`;
  $('#vC').textContent = `${(p.C * 1e12).toFixed(2)} pF`;

  const box = $('#formulaBox');
  const hint = $('#dirHint');
  if (state.dir === 'X') {
    box.textContent = 'q = d₁₁ · σ';
    hint.textContent = '沿 X 电轴施力：电荷出现在垂直于 X 的两个表面上，q = d₁₁σ，压力与拉力极性相反。';
  } else if (state.dir === 'Y') {
    box.textContent = 'q = d₁₂ · σ = −d₁₁ · σ';
    hint.textContent = '沿 Y 机械轴施力：电荷仍出现在垂直于 X 的面上，但符号与沿 X 时相反。';
  } else {
    box.textContent = 'q = d₃₃ · σ = 0';
    hint.textContent = '沿 Z 光轴施力：第三行压电常数全为零，两个面上都不出现电荷 —— 所以 Z 轴叫“中性轴”。';
  }


  if (state.cut !== 'X' && state.dir !== 'Z') {
    hint.textContent += ' 注意：当前切型的电极面与电荷面不重合，实际器件要按切型重新设计电极。';
  }
  $('#statusChip').textContent = Math.abs(state.force) < 0.03
    ? '无应力'
    : `${state.force > 0 ? '压缩' : '拉伸'} · 沿 ${state.dir}`;
  $('#forceLabel').textContent = `${state.force > 0 ? '+' : ''}${Math.round(state.force * 100)}%`;
}

/* ---------------------------------------------------------------- 模式 */
const camTarget = { pos: new THREE.Vector3(-5.6, 3.6, 7.8), look: new THREE.Vector3(0, 0, 0) };
let camLerp = 0;
function setCam(x, y, z, lx = 0, ly = 0, lz = 0) { camTarget.pos.set(x, y, z); camTarget.look.set(lx, ly, lz); camLerp = 1; }

function applyMode() {
  const m = state.mode;
  const isCut = m === 'cut';
  crystalGroup.visible = (m === 'crystal');
  cutGroup.visible = isCut;
  waferGroup.visible = (m === 'wafer' || isCut);
  forceGroup.visible = (m === 'wafer');
  chargeGroup.visible = (m === 'wafer');
  compareGroup.visible = (m === 'compare');

  $('#cutBlock').classList.toggle('is-muted', m === 'crystal' || m === 'compare');
  $('#dirBlock').classList.toggle('is-muted', m === 'crystal' || isCut);

  if (m === 'crystal') { setCam(-5.6, 3.6, 7.8, 0, 0, 0); }
  if (isCut) { setCam(-5.9, 3.5, 8.2, 0.3, 0, 0); }
  if (m === 'wafer') { setCam(4.9, 3.1, 8.2, 0, 0, 0); }
  if (m === 'compare') { setCam(0, 2.6, 11.0, 0, 0, 0); }

  if (isCut) {
    cutT = 0;
    applyCutGeom();
    clipA.set(cutNormal(state.cut).clone().negate(), 2.9);
    clipB.set(cutNormal(state.cut).clone(), -2.9);
    blade.visible = true;
    bladeMat.opacity = 0.55;
    waferGroup.position.set(0, 0, 0);
    MAT.wafer.opacity = 0;
  } else {
    waferGroup.position.set(0, 0, 0);
    MAT.wafer.opacity = 0.72;
  }
  if (m === 'wafer' || m === 'cut') { buildWafer(); rebuildCharges(); }
  if (m !== 'crystal') crystalGroup.rotation.y = 0;
  if (m === 'cut') waferGroup.visible = true;
}

/* ---------------------------------------------------------------- UI */
document.querySelectorAll('[data-mode]').forEach((b) => {
  b.addEventListener('click', () => {
    state.mode = b.dataset.mode;
    document.querySelectorAll('[data-mode]').forEach((x) => x.classList.toggle('is-active', x === b));
    if (state.mode === 'compare') buildCompare();
    applyMode();
    updateReadout();
  });
});

document.querySelectorAll('[data-cut]').forEach((b) => {
  b.addEventListener('click', () => {
    state.cut = b.dataset.cut;
    document.querySelectorAll('[data-cut]').forEach((x) => x.classList.toggle('is-active', x === b));
    const hints = {
      X: '垂直于 X 轴切片：厚度 b 沿 X，两个大面就是电极面。',
      Y: '垂直于 Y 轴切片：厚度 b 沿 Y，长 a 沿 X。',
      Z: '垂直于 Z 轴切片：厚度 b 沿 Z（光轴），晶片是基面片。',
      AT: 'AT 切：从 Z 轴绕 X 转 35.25°，厚度方向介于 Y 与 Z 之间。',
    };
    $('#cutHint').textContent = hints[state.cut];
    applyMode();
    updateReadout();
  });
});

document.querySelectorAll('[data-dir]').forEach((b) => {
  b.addEventListener('click', () => {
    state.dir = b.dataset.dir;
    document.querySelectorAll('[data-dir]').forEach((x) => x.classList.toggle('is-active', x === b));
    rebuildForce();
    rebuildCharges();
    updateReadout();
  });
});

$('#forceSlider').addEventListener('input', (e) => {
  state.force = Number(e.target.value) / 100;
  rebuildForce();
  rebuildCharges();
  updateReadout();
});

/* ---------------------------------------------------------------- 初始化 */
buildWafer();
rebuildForce();
applyMode();
updateReadout();
camera.position.copy(camTarget.pos);
controls.target.copy(camTarget.look);
controls.update();

/* ---------------------------------------------------------------- 循环 */
let lastT = performance.now();
let userMoved = false;
controls.addEventListener('start', () => { userMoved = true; camLerp = 0; });

function tick() {
  const now = performance.now();
  const dt = Math.min(0.05, (now - lastT) / 1000);
  lastT = now;

  if (state.mode === 'crystal' && !userMoved) {
    crystalGroup.rotation.y = Math.sin(now / 4000) * 0.35;
  }
  if (state.mode === 'cut') updateCut(dt);

  if (camLerp > 0.004) {
    camera.position.lerp(camTarget.pos, 0.12);
    controls.target.lerp(camTarget.look, 0.12);
    camLerp *= 0.86;
  }
  controls.update();
  renderer.render(scene, camera);
  requestAnimationFrame(tick);
}
tick();

addEventListener('resize', () => {
  const w = stage.clientWidth, h = stage.clientHeight;
  camera.aspect = w / h;
  camera.updateProjectionMatrix();
  renderer.setSize(w, h);
});














