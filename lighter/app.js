import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';

const $ = (s) => document.querySelector(s);
const stage = $('#stage');

/* ---------------------------------------------------------------- data */
const PARTS = {
  tank: {
    code: 'ST-01', name: '高透燃料箱', en: 'FUEL TANK', cat: 'STR',
    material: '透明 AS / 丁烷', func: '储能 / 观察窗',
    desc: '高透明燃料箱容纳液态丁烷，透明箱壁让内部液位、喷嘴和压电组件可以直接观察。',
    pos: [0, -0.85, 0], explode: [-2.55, -0.25, 0],
  },
  liquid: {
    code: 'FL-02', name: '丁烷液体', en: 'BUTANE', cat: 'FLD',
    material: '液态丁烷 / 稳定剂', func: '燃料',
    desc: '加压液态丁烷经阀门释放为气体，在喷嘴处与空气混合；底部液面是观察充液量的直接依据。',
    pos: [0, -1.05, 0], explode: [2.35, -0.4, 0],
  },
  guard: {
    code: 'ST-03', name: '金色防风罩', en: 'WIND GUARD', cat: 'STR',
    material: '镀金金属 / 耐热合金', func: '挡风 / 保护火焰',
    desc: '金色 C 形防风罩包围喷嘴，阻挡横向气流并把火焰稳定在喷嘴上方。',
    pos: [0, 1.15, 0], explode: [0, 1.9, 2.55],
  },
  nozzle: {
    code: 'FL-04', name: '出气喷嘴', en: 'GAS NOZZLE', cat: 'FLD',
    material: '黄铜 / 不锈钢', func: '释放燃气',
    desc: '喷嘴把丁烷气体向上喷出；下端的吸液管一直伸入绿色燃料箱底部，把液态丁烷引到喷嘴。喷嘴前端与高压护套之间形成放电间隙。',
    pos: [0, 0.82, 0], explode: [2.45, 1.45, 0],
  },
  igniter: {
    code: 'PZ-05', name: '黑色压电点火器', en: 'PIEZO IGNITER', cat: 'PIE',
    material: 'POM / 压电陶瓷 / 弹簧钢', func: '机械能 → 高压',
    desc: '按下点火器时弹簧储能，击锤撞击压电陶瓷堆，瞬间产生上万伏高压。',
    pos: [-0.62, 1.04, 0], explode: [-2.4, 0.9, 0],
  },
  spring: {
    code: 'MC-06', name: '击锤弹簧', en: 'HAMMER SPRING', cat: 'MEC',
    material: '弹簧钢', func: '储能 / 复位',
    desc: '弹簧在按压时储存弹性势能，释放时推动击锤快速撞击压电陶瓷。',
    pos: [-0.62, 1.52, 0], explode: [-2.4, 2.25, 0],
  },
  hammer: {
    code: 'MC-07', name: '金属击锤', en: 'STRIKER HAMMER', cat: 'MEC',
    material: '不锈钢 / 黄铜', func: '冲击压电陶瓷',
    desc: '击锤把弹簧释放的能量集中到压电陶瓷端面，形成短促的机械冲击。',
    pos: [-0.62, 1.24, 0], explode: [-2.4, 1.35, 0],
  },
  piezo: {
    code: 'PZ-08', name: '压电陶瓷堆', en: 'PIEZO STACK', cat: 'PIE',
    material: 'PZT 陶瓷 / 银电极', func: '机械冲击 → 高压',
    desc: '多层 PZT 陶瓷片与电极交替叠放。冲击瞬间正负电荷中心分离，在两端产生高压脉冲。',
    pos: [-0.62, 1.02, 0.24], explode: [-2.4, 0.15, 0.75],
  },
  wires: {
    code: 'EL-09', name: '高压引线', en: 'HV WIRES', cat: 'ELE',
    material: '硅胶绝缘 / 铜芯', func: '传输高压',
    desc: '一根绿色高压引线从压电点火器引出，末端金属护套位于喷嘴正前方；电弧从护套击穿到喷嘴电极，点燃释放的燃气。',
    pos: [0, 0, 0], explode: [2.25, 1.2, 1.45],
  },
  flame: {
    code: 'FL-10', name: '火焰 / 放电间隙', en: 'FLAME / SPARK GAP', cat: 'FLM',
    material: '丁烷 / 空气 / 高压电弧', func: '点火 / 能量释放',
    desc: '高压电弧击穿 3.2 mm 间隙，点燃混合燃气；火焰在防风罩内稳定燃烧。',
    pos: [0, 2.24, 0], explode: [2.25, 2.1, 0],
  },
};

const ORDER = ['tank', 'liquid', 'guard', 'nozzle', 'igniter', 'spring', 'hammer', 'piezo', 'wires', 'flame'];

/* ---------------------------------------------------------------- renderer */
const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 2));
renderer.setSize(stage.clientWidth, stage.clientHeight);
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.15;
stage.appendChild(renderer.domElement);

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(34, stage.clientWidth / stage.clientHeight, 0.1, 80);
camera.position.set(4.7, 3.0, 7.8);

const controls = new OrbitControls(camera, renderer.domElement);
controls.target.set(0, 0.35, 0);
controls.enableDamping = true;
controls.dampingFactor = 0.08;
controls.minDistance = 4;
controls.maxDistance = 16;
controls.enablePan = false;
controls.maxPolarAngle = Math.PI * 0.87;

scene.add(new THREE.HemisphereLight(0xbffbff, 0x061014, 1.8));
const key = new THREE.DirectionalLight(0xffffff, 3.0); key.position.set(5, 8, 6); scene.add(key);
const fill = new THREE.DirectionalLight(0x77d9ff, 1.5); fill.position.set(-6, 2, 4); scene.add(fill);
const rim = new THREE.DirectionalLight(0x7dffc4, 1.2); rim.position.set(0, 4, -6); scene.add(rim);

const MAT = {
  green: new THREE.MeshPhysicalMaterial({ color: 0x25c477, roughness: 0.12, metalness: 0.05, transparent: true, opacity: 0.46, transmission: 0.22, clearcoat: 1, clearcoatRoughness: 0.08, side: THREE.DoubleSide, depthWrite: false }),
  liquid: new THREE.MeshPhysicalMaterial({ color: 0x2fe7c1, roughness: 0.2, metalness: 0.02, transparent: true, opacity: 0.28, depthWrite: false }),
  gold: new THREE.MeshStandardMaterial({ color: 0xe0c47a, roughness: 0.16, metalness: 0.96 }),
  goldDark: new THREE.MeshStandardMaterial({ color: 0x8d713b, roughness: 0.35, metalness: 0.8 }),
  black: new THREE.MeshStandardMaterial({ color: 0x1a2023, roughness: 0.38, metalness: 0.35 }),
  black2: new THREE.MeshStandardMaterial({ color: 0x242b2f, roughness: 0.55, metalness: 0.2 }),
  steel: new THREE.MeshStandardMaterial({ color: 0xd0d6d8, roughness: 0.16, metalness: 0.96 }),
  steelDark: new THREE.MeshStandardMaterial({ color: 0x777f84, roughness: 0.3, metalness: 0.9 }),
  ceramic: new THREE.MeshStandardMaterial({ color: 0xe5e0d2, roughness: 0.55, metalness: 0.12 }),
  electrode: new THREE.MeshStandardMaterial({ color: 0xe8cf8a, roughness: 0.22, metalness: 0.95 }),
  copper: new THREE.MeshStandardMaterial({ color: 0xc7885d, roughness: 0.3, metalness: 0.85 }),
  wireRed: new THREE.MeshStandardMaterial({ color: 0xdd3838, roughness: 0.32, metalness: 0.2, emissive: 0x3a0505, emissiveIntensity: 0.4 }),
  wireGreen: new THREE.MeshStandardMaterial({ color: 0x39d877, roughness: 0.32, metalness: 0.2, emissive: 0x06391a, emissiveIntensity: 0.4 }),
  edge: new THREE.LineBasicMaterial({ color: 0x8fffe0, transparent: true, opacity: 0.34 }),
  flameOuter: new THREE.MeshBasicMaterial({ color: 0xff8a2a, transparent: true, opacity: 0.58, blending: THREE.AdditiveBlending, depthWrite: false }),
  flameInner: new THREE.MeshBasicMaterial({ color: 0xffe15b, transparent: true, opacity: 0.82, blending: THREE.AdditiveBlending, depthWrite: false }),
  flameBlue: new THREE.MeshBasicMaterial({ color: 0x44b9ff, transparent: true, opacity: 0.55, blending: THREE.AdditiveBlending, depthWrite: false }),
  spark: new THREE.LineBasicMaterial({ color: 0xd9fbff, transparent: true, opacity: 0.95 }),
};

/* ---------------------------------------------------------------- helpers */
const assembly = new THREE.Group();
scene.add(assembly);
const parts = {};
const pickables = [];

function partGroup(id) {
  const g = new THREE.Group();
  g.userData.id = id;
  g.userData.base = new THREE.Vector3(...PARTS[id].pos);
  g.userData.offset = new THREE.Vector3(...PARTS[id].explode);
  g.position.copy(g.userData.base);
  assembly.add(g);
  parts[id] = g;
  return g;
}
function mesh(geometry, material, parent, pos = [0, 0, 0], rot = [0, 0, 0]) {
  const m = new THREE.Mesh(geometry, material);
  m.position.set(...pos);
  m.rotation.set(...rot);
  parent.add(m);
  return m;
}
function cyl(rt, rb, h, mat, parent, pos, seg = 24, rot = [0, 0, 0]) {
  return mesh(new THREE.CylinderGeometry(rt, rb, h, seg), mat, parent, pos, rot);
}
function box(w, h, d, mat, parent, pos = [0, 0, 0]) {
  const r = Math.min(0.055, w * 0.22, h * 0.22, d * 0.22);
  return mesh(new RoundedBoxGeometry(w, h, d, 3, r), mat, parent, pos);
}
function makeTube(points, radius, material, parent) {
  const curve = new THREE.CatmullRomCurve3(points.map((p) => new THREE.Vector3(...p)));
  return mesh(new THREE.TubeGeometry(curve, 40, radius, 6, false), material, parent);
}
function helix(parent, center, radius, height, turns, tube, material) {
  const pts = [];
  const n = 120;
  for (let i = 0; i <= n; i += 1) {
    const t = i / n;
    const a = t * Math.PI * 2 * turns;
    pts.push(new THREE.Vector3(Math.cos(a) * radius, -height / 2 + t * height, Math.sin(a) * radius));
  }
  const curve = new THREE.CatmullRomCurve3(pts);
  return mesh(new THREE.TubeGeometry(curve, 180, tube, 5, false), material, parent, center);
}

/* ---------------------------------------------------------------- tank */
const tank = partGroup('tank');
const tankBody = box(1.72, 3.15, 0.94, MAT.green, tank);
const tankEdges = new THREE.LineSegments(new THREE.EdgesGeometry(tankBody.geometry), MAT.edge);
tank.add(tankEdges);
box(1.68, 0.16, 0.98, MAT.steelDark, tank, [0, -1.58, 0]);
box(1.72, 0.10, 0.98, MAT.goldDark, tank, [0, 1.54, 0]);
box(1.72, 0.10, 0.98, MAT.steelDark, tank, [0, -1.50, 0]);

const liquid = partGroup('liquid');
box(1.48, 2.65, 0.70, MAT.liquid, liquid);
box(1.50, 0.04, 0.72, new THREE.MeshBasicMaterial({ color: 0x8fffdc, transparent: true, opacity: 0.4 }), liquid, [0, 0.65, 0]);

/* ---------------------------------------------------------------- guard */
const guard = partGroup('guard');
box(0.16, 1.26, 0.82, MAT.gold, guard, [-0.92, 0, 0]);
box(0.16, 1.26, 0.82, MAT.gold, guard, [0.92, 0, 0]);
box(1.92, 1.10, 0.12, MAT.gold, guard, [0, 0.05, -0.48]);
box(1.92, 0.16, 0.94, MAT.goldDark, guard, [0, -0.64, 0]);
mesh(new THREE.TorusGeometry(0.30, 0.075, 10, 36), MAT.gold, guard, [0, 0.68, 0], [Math.PI / 2, 0, 0]);
mesh(new THREE.TorusGeometry(0.36, 0.028, 8, 36), MAT.steelDark, guard, [0, 0.74, 0], [Math.PI / 2, 0, 0]);

/* ---------------------------------------------------------------- nozzle */
const nozzle = partGroup('nozzle');
cyl(0.24, 0.30, 0.18, MAT.goldDark, nozzle, [0, 0.18, 0]);
cyl(0.14, 0.14, 0.64, MAT.steel, nozzle, [0, 0.58, 0]);
cyl(0.31, 0.31, 0.08, MAT.gold, nozzle, [0, 0.94, 0]);
cyl(0.055, 0.075, 0.38, MAT.steel, nozzle, [0, 1.18, 0]);
cyl(0.10, 0.13, 0.12, MAT.steelDark, nozzle, [0, 1.35, 0]);
const electrodeTip = mesh(new THREE.SphereGeometry(0.055, 14, 14), MAT.electrode, nozzle, [0, 1.42, 0]);
// dip tube goes from nozzle down through the tank into the butane liquid
cyl(0.038, 0.038, 3.22, MAT.steelDark, nozzle, [0, -1.61, 0]);
cyl(0.060, 0.060, 0.10, MAT.goldDark, nozzle, [0, -3.17, 0]);
mesh(new THREE.SphereGeometry(0.06, 12, 12), MAT.steel, nozzle, [0, -3.23, 0]);

/* ---------------------------------------------------------------- igniter */
const igniter = partGroup('igniter');
box(0.40, 0.58, 0.38, MAT.black, igniter, [0, 0.20, 0]);
box(0.40, 0.46, 0.38, MAT.black, igniter, [0, 0.96, 0]);
box(0.36, 0.06, 0.34, MAT.black2, igniter, [0, 0.60, 0]);
box(0.06, 0.32, 0.26, MAT.black2, igniter, [0.23, 0.20, 0.04]);
box(0.30, 0.04, 0.20, MAT.goldDark, igniter, [0, 0.97, 0.23]);

/* ---------------------------------------------------------------- spring */
const spring = partGroup('spring');
helix(spring, [0, 0, 0], 0.11, 0.55, 8, 0.018, MAT.copper);

/* ---------------------------------------------------------------- hammer */
const hammer = partGroup('hammer');
cyl(0.15, 0.15, 0.28, MAT.steel, hammer, [0, 0, 0]);
cyl(0.19, 0.19, 0.07, MAT.steelDark, hammer, [0, -0.14, 0]);
cyl(0.07, 0.07, 0.10, MAT.steel, hammer, [0, 0.17, 0]);

/* ---------------------------------------------------------------- piezo stack */
const piezo = partGroup('piezo');
for (let i = 0; i < 6; i += 1) {
  cyl(0.135, 0.135, 0.042, i % 2 ? MAT.ceramic : MAT.electrode, piezo, [0, i * 0.055, 0]);
}
cyl(0.16, 0.16, 0.035, MAT.steelDark, piezo, [0, -0.05, 0]);
cyl(0.16, 0.16, 0.035, MAT.steelDark, piezo, [0, 0.37, 0]);

/* ---------------------------------------------------------------- wires */
const wires = partGroup('wires');
// One green high-voltage lead leaves the igniter, ends in a metal ferrule,
// and jumps to the nozzle electrode across a short spark gap.
const wireGreen = makeTube([[-0.58, 1.12, 0.28], [-0.44, 1.66, 0.36], [-0.08, 1.96, 0.58], [0.36, 2.02, 0.72]], 0.030, MAT.wireGreen, wires);
cyl(0.052, 0.052, 0.20, MAT.steel, wires, [0.38, 2.02, 0.62], 22, [Math.PI / 2, 0, 0]);
cyl(0.062, 0.062, 0.035, MAT.steelDark, wires, [0.38, 2.02, 0.52], 22, [Math.PI / 2, 0, 0]);
const arcMesh = mesh(
  new THREE.TubeGeometry(new THREE.CatmullRomCurve3([
    new THREE.Vector3(0.38, 2.02, 0.52),
    new THREE.Vector3(0.28, 2.09, 0.39),
    new THREE.Vector3(0.14, 2.17, 0.18),
    new THREE.Vector3(0.00, 2.24, 0.00),
  ]), 20, 0.022, 6, false),
  new THREE.MeshBasicMaterial({ color: 0xffeadf, transparent: true, opacity: 0.95, blending: THREE.AdditiveBlending, depthTest: false, depthWrite: false }),
  wires
);
arcMesh.visible = false;
arcMesh.renderOrder = 50;

/* ---------------------------------------------------------------- flame */
const flame = partGroup('flame');
flame.visible = false;
const flameOuter = mesh(new THREE.ConeGeometry(0.24, 0.74, 20), MAT.flameOuter, flame, [0, 0.36, 0]);
const flameInner = mesh(new THREE.ConeGeometry(0.12, 0.44, 20), MAT.flameInner, flame, [0, 0.23, 0]);
const flameBlue = mesh(new THREE.ConeGeometry(0.19, 0.20, 20), MAT.flameBlue, flame, [0, 0.10, 0]);
const flameLight = new THREE.PointLight(0xff9a42, 0, 4.5, 2);
flameLight.position.set(0, 0.55, 0);
flame.add(flameLight);

/* ---------------------------------------------------------------- spark */
const sparkGroup = new THREE.Group();
scene.add(sparkGroup);
const sparkGeo = new THREE.BufferGeometry();
const sparkPositions = new Float32Array(11 * 3 * 2);
sparkGeo.setAttribute('position', new THREE.BufferAttribute(sparkPositions, 3));
const sparkLine = new THREE.LineSegments(sparkGeo, new THREE.LineBasicMaterial({ color: 0xffd2c2, transparent: true, opacity: 0.75, blending: THREE.AdditiveBlending, depthWrite: false, depthTest: false }));
sparkLine.visible = false;
sparkLine.renderOrder = 30;
sparkGroup.add(sparkLine);

const SPARK_A = new THREE.Vector3(0.38, 2.02, 0.52);
const SPARK_B = new THREE.Vector3(0.00, 2.24, 0.00);
const DOT_COUNT = 24;
const dotGeo = new THREE.BufferGeometry();
const dotPositions = new Float32Array(DOT_COUNT * 3);
dotGeo.setAttribute('position', new THREE.BufferAttribute(dotPositions, 3));
const sparkDots = new THREE.Points(dotGeo, new THREE.PointsMaterial({ color: 0xffe3d6, size: 0.10, transparent: true, opacity: 0.95, blending: THREE.AdditiveBlending, depthWrite: false, depthTest: false, sizeAttenuation: true }));
sparkDots.visible = false;
sparkDots.renderOrder = 31;
sparkGroup.add(sparkDots);

function glowTexture() {
  const cv = document.createElement('canvas'); cv.width = 128; cv.height = 128;
  const g = cv.getContext('2d');
  const grd = g.createRadialGradient(64, 64, 2, 64, 64, 60);
  grd.addColorStop(0, 'rgba(255,245,225,1)');
  grd.addColorStop(.25, 'rgba(255,145,80,.8)');
  grd.addColorStop(1, 'rgba(255,60,30,0)');
  g.fillStyle = grd; g.fillRect(0, 0, 128, 128);
  return new THREE.CanvasTexture(cv);
}
const sparkBeads = [];
const beadMat = new THREE.MeshBasicMaterial({ color: 0xfff1df, transparent: true, opacity: 0.95, blending: THREE.AdditiveBlending, depthWrite: false, depthTest: false });
for (let i = 0; i < 14; i += 1) {
  const bead = new THREE.Mesh(new THREE.SphereGeometry(0.030 + Math.random() * 0.012, 10, 10), beadMat);
  bead.visible = false;
  bead.renderOrder = 32;
  sparkGroup.add(bead);
  sparkBeads.push(bead);
}
sparkBeads.forEach((b) => { b.visible = false; });
const sparkGlow = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTexture(), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, depthTest: false, opacity: 0 }));
sparkGlow.position.set(0.19, 2.13, 0.26);
sparkGlow.renderOrder = 29;
sparkGlow.scale.set(.65, .55, 1);
sparkGroup.add(sparkGlow);
const sparkLight = new THREE.PointLight(0xff6c48, 0, 3.2, 2);
sparkLight.position.set(0.19, 2.13, 0.30);
sparkGroup.add(sparkLight);

/* ---------------------------------------------------------------- cards */
const labelLayer = $('#labelLayer');
ORDER.forEach((id) => {
  const c = document.createElement('div');
  c.className = 'part-card';
  c.innerHTML = `<b>${PARTS[id].name}</b><small>${PARTS[id].code} · ${PARTS[id].en}</small>`;
  c.dataset.id = id;
  labelLayer.appendChild(c);
  PARTS[id].card = c;
});

/* mark pickable */
assembly.traverse((o) => {
  if (!o.isMesh) return;
  let p = o;
  while (p && !p.userData.id) p = p.parent;
  if (p) {
    o.userData.partId = p.userData.id;
    pickables.push(o);
  }
});

/* ---------------------------------------------------------------- state */
const state = {
  explode: 0,
  explodeTarget: 0,
  rotate: false,
  selected: 'tank',
  igniting: false,
  igniteWithFlame: false,
  igniteStart: 0,
  sparkT: 0,
  voltage: 0,
  compression: 0,
  filter: 'all',
};
const selectionBox = new THREE.BoxHelper(parts.tank, 0x6cf2ff);
selectionBox.material.transparent = true;
selectionBox.material.opacity = 0.55;
selectionBox.visible = false;
scene.add(selectionBox);

/* ---------------------------------------------------------------- UI */
function selectPart(id) {
  if (!PARTS[id]) return;
  state.selected = id;
  document.querySelectorAll('.part-row').forEach((r) => r.classList.toggle('is-selected', r.dataset.id === id));
  document.querySelectorAll('.part-card').forEach((c) => c.classList.toggle('is-selected', c.dataset.id === id));
  const p = PARTS[id];
  $('#partName').textContent = p.name;
  $('#partEn').textContent = p.en;
  $('#selectedCode').textContent = p.code;
  $('#partDesc').textContent = p.desc;
  $('#partMaterial').textContent = p.material;
  $('#partFunction').textContent = p.func;
  selectionBox.setFromObject(parts[id]);
  selectionBox.visible = true;
}
function updateUI() {
  const pct = Math.round(state.explode * 100);
  $('#explodeValue').textContent = `${pct}%`;
  $('#explodeBar').style.width = `${pct}%`;
  $('#opState').textContent = state.igniting ? 'IGNITION / LIVE' : `${state.explodeTarget > 0.5 ? 'EXPLODED' : 'ASSEMBLED'} / ${pct}%`;
  $('#voltage').textContent = state.voltage.toFixed(1);
  $('#topVoltage').textContent = `${state.voltage.toFixed(1)} kV`;
  $('#compression').textContent = Math.round(state.compression * 100);
  const st = state.igniting ? (state.voltage > 8 ? 'PIEZO PULSE' : (state.igniteWithFlame ? 'FLAME' : 'SPARK')) : (state.explodeTarget > .5 ? 'EXPLODED' : 'IDLE');
  $('#stateText').textContent = st;
  $('#topState').textContent = st;
  $('#stageState').textContent = state.explodeTarget > .5 ? 'EXPLODED' : (state.igniting ? 'IGNITING' : 'ASSEMBLED');
  drawWave();
}
function drawWave() {
  const cv = $('#waveCanvas');
  const dpr = Math.min(devicePixelRatio || 1, 2);
  const w = cv.clientWidth, h = cv.clientHeight;
  if (cv.width !== Math.floor(w * dpr)) { cv.width = Math.floor(w * dpr); cv.height = Math.floor(h * dpr); }
  const g = cv.getContext('2d');
  g.setTransform(dpr, 0, 0, dpr, 0, 0);
  g.clearRect(0, 0, w, h);
  g.strokeStyle = 'rgba(108,242,255,.12)'; g.lineWidth = 1;
  for (let i = 1; i < 3; i += 1) { const y = h * i / 3; g.beginPath(); g.moveTo(0, y); g.lineTo(w, y); g.stroke(); }
  const v = state.voltage / 14;
  g.strokeStyle = '#6cf2ff'; g.lineWidth = 1.3; g.beginPath();
  for (let i = 0; i <= 80; i += 1) {
    const x = (i / 80) * w;
    const spike = Math.exp(-Math.pow((i - 48) / 7, 2)) * v * (h * .38);
    const y = h * .42 - spike + Math.sin(i * .8) * 1.1;
    if (i === 0) g.moveTo(x, y); else g.lineTo(x, y);
  }
  g.stroke();
  g.fillStyle = 'rgba(108,242,255,.55)'; g.font = '7px monospace';
  g.fillText(`${state.voltage.toFixed(1)} kV`, 4, 9);
}
function drawFlame(now) {
  if (!state.igniting || !state.igniteWithFlame) return;
  const t = (now - state.igniteStart) / 1000;
  if (t < .68 || t > 2.65) return;
  flame.visible = true;
  const f = Math.min(1, (t - .68) / .22) * Math.min(1, (2.65 - t) / .35);
  const flick = 0.88 + Math.sin(now * 0.018) * 0.08 + Math.sin(now * 0.043) * 0.04;
  flameOuter.scale.set(f * flick, f * flick * 1.3, f * flick);
  flameInner.scale.set(f * (1.0 + Math.sin(now * .03) * .08), f * 1.1, f);
  flameBlue.scale.set(f, f, f);
  flameOuter.rotation.y = now * .004;
  flameInner.rotation.y = -now * .006;
  flameLight.intensity = 2.2 * f;
}
function updateSpark(now) {
  const arr = sparkGeo.attributes.position.array;
  let k = 0;
  for (let i = 0; i < 11; i += 1) {
    const t0 = i / 11, t1 = (i + 1) / 11;
    const a = SPARK_A.clone().lerp(SPARK_B, t0);
    const b = SPARK_A.clone().lerp(SPARK_B, t1);
    const mid = a.clone().add(b).multiplyScalar(.5);
    const j = i === 0 || i === 10 ? 0 : 0.075;
    mid.x += Math.sin(now * .04 + i * 3.7) * j;
    mid.y += Math.cos(now * .05 + i * 2.1) * j;
    mid.z += Math.sin(now * .033 + i * 4.2) * j;
    arr[k++] = a.x; arr[k++] = a.y; arr[k++] = a.z;
    arr[k++] = mid.x; arr[k++] = mid.y; arr[k++] = mid.z;
  }
  sparkGeo.attributes.position.needsUpdate = true;
  sparkGeo.computeBoundingSphere();

  const dp = dotGeo.attributes.position.array;
  for (let i = 0; i < DOT_COUNT; i += 1) {
    const t = i / (DOT_COUNT - 1);
    const p = SPARK_A.clone().lerp(SPARK_B, t);
    const wobble = Math.sin(t * 24 + now * 0.035) * 0.018 + (Math.random() - .5) * 0.012;
    dp[i * 3] = p.x + wobble;
    dp[i * 3 + 1] = p.y;
    dp[i * 3 + 2] = p.z + Math.cos(t * 17 + now * 0.04) * 0.012;
  }
  dotGeo.attributes.position.needsUpdate = true;
  dotGeo.computeBoundingSphere();
  sparkDots.material.size = 0.095 + Math.random() * 0.040;
  sparkBeads.forEach((b, i) => {
    const t = i / (sparkBeads.length - 1);
    const p = SPARK_A.clone().lerp(SPARK_B, t);
    p.x += (Math.random() - .5) * .025;
    p.y += (Math.random() - .5) * .020;
    p.z += (Math.random() - .5) * .018;
    b.position.copy(p);
  });
  sparkGlow.material.opacity = 0.62 + Math.random() * 0.25;
}

/* ---------------------------------------------------------------- interactions */
function setExplode(target) {
  state.explodeTarget = target;
  document.querySelectorAll('.part-card').forEach((c) => c.classList.remove('is-visible'));
}
function startIgnition(withFlame) {
  if (state.igniting) return;
  if (state.explode > .04) {
    state.explode = 0;
    state.explodeTarget = 0;
    ORDER.forEach((id) => parts[id].position.copy(parts[id].userData.base));
  }
  state.igniting = true;
  state.igniteWithFlame = withFlame;
  state.igniteStart = performance.now();
  flame.visible = false;
  sparkLine.visible = false;
  arcMesh.visible = false;
sparkLine.renderOrder = 30;
  sparkDots.visible = false; sparkBeads.forEach((b) => { b.visible = false; });
  sparkGlow.material.opacity = 0;
  sparkLight.intensity = 0;
  MAT.wireGreen.emissiveIntensity = .4;
  $('#igniteBtn').classList.add('is-active');
  $('#dischargeBtn').classList.add('is-active');
}
function stopIgnition() {
  state.igniting = false;
  state.voltage = 0;
  state.compression = 0;
  flame.visible = false;
  sparkLine.visible = false;
  arcMesh.visible = false;
sparkLine.renderOrder = 30;
  sparkDots.visible = false; sparkBeads.forEach((b) => { b.visible = false; });
  sparkGlow.material.opacity = 0;
  sparkLight.intensity = 0;
  spring.scale.y = 1;
  hammer.position.copy(hammer.userData.base);
  piezo.scale.y = 1;
  MAT.wireGreen.emissiveIntensity = .4;
  $('#igniteBtn').classList.remove('is-active');
  $('#dischargeBtn').classList.remove('is-active');
  updateUI();
}
$('#igniteBtn').addEventListener('click', () => startIgnition(true));
$('#dischargeBtn').addEventListener('click', () => startIgnition(false));
$('#explodeBtn').addEventListener('click', () => setExplode(state.explodeTarget > .5 ? 0 : 1));
$('#rotateBtn').addEventListener('click', () => { state.rotate = !state.rotate; $('#rotateBtn').classList.toggle('is-active', state.rotate); });
$('#resetAllBtn').addEventListener('click', () => {
  stopIgnition();
  setExplode(0);
  assembly.rotation.y = 0;
  state.rotate = false;
  $('#rotateBtn').classList.remove('is-active');
  camera.position.set(4.7, 3.0, 7.8);
  controls.target.set(0, .35, 0);
  selectPart('tank');
});
$('#resetBtn').addEventListener('click', () => {
  camera.position.set(4.7, 3.0, 7.8);
  controls.target.set(0, .35, 0);
  assembly.rotation.y = 0;
});
$('#snapshotBtn').addEventListener('click', () => {
  renderer.render(scene, camera);
  const a = document.createElement('a');
  a.download = `piezo-lighter-${Date.now()}.png`;
  a.href = renderer.domElement.toDataURL('image/png');
  a.click();
});
document.querySelectorAll('.part-row').forEach((row) => row.addEventListener('click', () => selectPart(row.dataset.id)));
document.querySelectorAll('.filter').forEach((btn) => {
  btn.addEventListener('click', () => {
    state.filter = btn.dataset.filter;
    document.querySelectorAll('.filter').forEach((b) => b.classList.toggle('is-active', b === btn));
    document.querySelectorAll('.part-row').forEach((r) => {
      const cat = PARTS[r.dataset.id].cat;
      r.style.display = state.filter === 'all' || cat === state.filter ? '' : 'none';
    });
  });
});
document.querySelectorAll('.part-card').forEach((c) => c.addEventListener('click', () => selectPart(c.dataset.id)));

const raycaster = new THREE.Raycaster();
const pointer = new THREE.Vector2();
let down = { x: 0, y: 0 };
renderer.domElement.addEventListener('pointerdown', (e) => { down = { x: e.clientX, y: e.clientY }; });
renderer.domElement.addEventListener('pointerup', (e) => {
  if (Math.hypot(e.clientX - down.x, e.clientY - down.y) > 5) return;
  const r = renderer.domElement.getBoundingClientRect();
  pointer.x = ((e.clientX - r.left) / r.width) * 2 - 1;
  pointer.y = -((e.clientY - r.top) / r.height) * 2 + 1;
  raycaster.setFromCamera(pointer, camera);
  const hit = raycaster.intersectObjects(pickables, false)[0];
  if (hit && hit.object.userData.partId) selectPart(hit.object.userData.partId);
});

/* ---------------------------------------------------------------- explode + labels */
function updateExplode() {
  const e = state.explode;
  const ease = e * e * (3 - 2 * e);
  ORDER.forEach((id) => {
    const p = parts[id];
    p.position.lerpVectors(p.userData.base, p.userData.base.clone().add(p.userData.offset), ease);
    p.rotation.z = ease * (id === 'wires' ? -0.18 : 0);
  });
  if (selectionBox.visible) selectionBox.setFromObject(parts[state.selected]);
  ORDER.forEach((id) => {
    const card = PARTS[id].card;
    const visible = e > .16;
    card.classList.toggle('is-visible', visible);
    if (!visible) return;
    const p = parts[id].position.clone();
    p.y += .35;
    p.project(camera);
    const x = (p.x * .5 + .5) * stage.clientWidth;
    const y = (-p.y * .5 + .5) * stage.clientHeight;
    card.style.left = `${x}px`;
    card.style.top = `${y}px`;
  });
  updateUI();
}

/* ---------------------------------------------------------------- loop */
window.addEventListener('resize', () => {
  const w = stage.clientWidth, h = stage.clientHeight;
  renderer.setSize(w, h);
  camera.aspect = w / h;
  camera.updateProjectionMatrix();
});
let last = null;
function animate(now) {
  requestAnimationFrame(animate);
  if (last === null) last = now;
  const dt = Math.min(.05, (now - last) / 1000);
  last = now;
  state.explode += (state.explodeTarget - state.explode) * Math.min(1, dt * 7);
  if (state.rotate) assembly.rotation.y += dt * .35;
  updateExplode();

  if (state.igniting) {
    const t = (now - state.igniteStart) / 1000;
    if (t < .32) {
      state.compression = t / .32;
      spring.scale.y = 1 - .26 * state.compression;
      hammer.position.y = hammer.userData.base.y + .18 * state.compression;
      state.voltage = 0;
    } else if (t < 2.64) {
      state.compression = 1 - (t - .32) / 2.32;
      spring.scale.y = .74 + .26 * Math.min(1, (t - .32) / .10);
      hammer.position.y = hammer.userData.base.y + .18 * Math.max(0, 1 - (t - .32) / .08);
      piezo.scale.y = .88 + .12 * Math.min(1, (t - .32) / .08);
      state.voltage = t < 1.35 ? 13.8 * (.90 + Math.sin(now * .08) * .08) : 13.8 * Math.max(0, 1 - (t - 1.35) / .75);
      sparkLine.visible = true;
      arcMesh.visible = true;
      sparkDots.visible = true; sparkBeads.forEach((b) => { b.visible = true; });
      sparkGlow.material.opacity = 0.8;
      sparkLight.intensity = 4.2;
      updateSpark(now);
      MAT.wireGreen.emissiveIntensity = 2.4;
    } else {
      spring.scale.y = 1;
      hammer.position.y = hammer.userData.base.y;
      piezo.scale.y = 1;
      state.voltage = 0;
      sparkLine.visible = false;
    arcMesh.visible = false;
      arcMesh.visible = false;
  arcMesh.visible = false;
sparkLine.renderOrder = 30;
      sparkDots.visible = false; sparkBeads.forEach((b) => { b.visible = false; });
      sparkGlow.material.opacity = 0;
      sparkLight.intensity = 0;
      MAT.wireGreen.emissiveIntensity = .4;
    }
    drawFlame(now);
    const end = state.igniteWithFlame ? 2.65 : 1.0;
    if (t > end) stopIgnition();
    updateUI();
  } else {
    flame.visible = false;
    sparkLine.visible = false;
    arcMesh.visible = false;
  arcMesh.visible = false;
sparkLine.renderOrder = 30;
    sparkDots.visible = false; sparkBeads.forEach((b) => { b.visible = false; });
    sparkGlow.material.opacity = 0;
    sparkLight.intensity = 0;
  }
  if (selectionBox.visible) selectionBox.setFromObject(parts[state.selected]);
  controls.update();
  renderer.render(scene, camera);
}

selectPart('tank');
updateUI();
requestAnimationFrame(animate);
window.__lighter = { state, scene, camera, parts, selectPart, startIgnition, stopIgnition, setExplode };
