import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';

const $ = (s) => document.querySelector(s);
const stage = $('#stage');
const state = {
  compression: 0,
  mode: 'compress',
  auto: false,
  showTrails: true,
  showOverlay: true,
  showGhost: true,
  showLabels: true,
  phase: 0,
};

/* ---------------------------------------------------------------- renderer */
const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 2));
renderer.setSize(stage.clientWidth, stage.clientHeight);
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.08;
stage.appendChild(renderer.domElement);

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(34, stage.clientWidth / stage.clientHeight, 0.1, 80);
camera.position.set(1.0, 2.0, 9.4);

const controls = new OrbitControls(camera, renderer.domElement);
controls.target.set(0, 0.05, 0);
controls.enableDamping = true;
controls.dampingFactor = 0.08;
controls.minDistance = 4.5;
controls.maxDistance = 14;
controls.enablePan = false;
controls.maxPolarAngle = Math.PI * 0.82;

scene.add(new THREE.HemisphereLight(0xffffff, 0x9bb7bb, 1.6));
const key = new THREE.DirectionalLight(0xffffff, 2.8); key.position.set(5, 7, 6); scene.add(key);
const fill = new THREE.DirectionalLight(0xcfe9ff, 1.5); fill.position.set(-6, 2, 4); scene.add(fill);
const rim = new THREE.DirectionalLight(0xffffff, 1.2); rim.position.set(0, 3, -6); scene.add(rim);

/* ---------------------------------------------------------------- materials */
const MAT = {
  metal: new THREE.MeshStandardMaterial({ color: 0xc8d3d8, metalness: 0.88, roughness: 0.32 }),
  metalEdge: new THREE.MeshStandardMaterial({ color: 0x9fadb4, metalness: 0.85, roughness: 0.36 }),
  si: new THREE.MeshStandardMaterial({ color: 0x4b79ba, metalness: 0.38, roughness: 0.28, emissive: 0x071a3a, emissiveIntensity: 0.4 }),
  o: new THREE.MeshStandardMaterial({ color: 0xd53b3b, metalness: 0.25, roughness: 0.3, emissive: 0x2a0505, emissiveIntensity: 0.3 }),
  bond: new THREE.MeshStandardMaterial({ color: 0xb8c4c9, metalness: 0.55, roughness: 0.4 }),
  tetraEdge: new THREE.LineBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.45 }),
  ghost: new THREE.LineBasicMaterial({ color: 0x6fa8b5, transparent: true, opacity: 0.32 }),
  trail: new THREE.LineBasicMaterial({ color: 0xd83838, transparent: true, opacity: 0.9, depthTest: false }),
  arrow: new THREE.MeshBasicMaterial({ color: 0xd83838, depthTest: false, transparent: true }),
};

/* ---------------------------------------------------------------- plates */
const press = new THREE.Group();
scene.add(press);
function makePlate(y) {
  const g = new THREE.Group();
  const plate = new THREE.Mesh(new THREE.CylinderGeometry(2.25, 2.25, 0.34, 64), MAT.metal);
  g.add(plate);
  const edge = new THREE.Mesh(new THREE.TorusGeometry(2.24, 0.025, 8, 64), MAT.metalEdge);
  edge.rotation.x = Math.PI / 2;
  g.add(edge);
  g.position.y = y;
  press.add(g);
  return g;
}
const topPlate = makePlate(2.0);
const bottomPlate = makePlate(-2.0);

/* ---------------------------------------------------------------- tetrahedron */
const tetraGroup = new THREE.Group();
scene.add(tetraGroup);

const si = new THREE.Mesh(new THREE.SphereGeometry(0.46, 36, 36), MAT.si);
si.position.set(0, 0, 0);
tetraGroup.add(si);

const INITIAL = [
  new THREE.Vector3(0, 1.35, 0),
  new THREE.Vector3(1.278, -0.45, 0),
  new THREE.Vector3(-0.639, -0.45, 1.107),
  new THREE.Vector3(-0.639, -0.45, -1.107),
];
const O_MESHES = INITIAL.map((p) => {
  const mesh = new THREE.Mesh(new THREE.SphereGeometry(0.33, 32, 32), MAT.o);
  mesh.position.copy(p);
  tetraGroup.add(mesh);
  return mesh;
});

const bonds = INITIAL.map(() => {
  const mesh = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 1, 9), MAT.bond);
  tetraGroup.add(mesh);
  return mesh;
});

const tetraEdges = (() => {
  const edges = [[0, 1], [0, 2], [0, 3], [1, 2], [1, 3], [2, 3]];
  const pos = [];
  for (const [i, j] of edges) pos.push(INITIAL[i].x, INITIAL[i].y, INITIAL[i].z, INITIAL[j].x, INITIAL[j].y, INITIAL[j].z);
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  const line = new THREE.LineSegments(geo, MAT.tetraEdge);
  tetraGroup.add(line);
  return line;
})();

/* ghost initial tetrahedra */
const ghostGroup = new THREE.Group();
tetraGroup.add(ghostGroup);
(() => {
  const edges = [[0, 1], [0, 2], [0, 3], [1, 2], [1, 3], [2, 3]];
  const pos = [];
  for (const [i, j] of edges) pos.push(INITIAL[i].x, INITIAL[i].y, INITIAL[i].z, INITIAL[j].x, INITIAL[j].y, INITIAL[j].z);
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  ghostGroup.add(new THREE.LineSegments(geo, MAT.ghost));
  INITIAL.forEach((p) => {
    const ring = new THREE.Mesh(new THREE.SphereGeometry(0.34, 14, 10), new THREE.MeshBasicMaterial({ color: 0x6fa8b5, wireframe: true, transparent: true, opacity: 0.25 }));
    ring.position.copy(p);
    ghostGroup.add(ring);
  });
})();

/* trails */
const trails = [];
INITIAL.forEach((p, i) => {
  const line = new THREE.Line(
    new THREE.BufferGeometry().setFromPoints([p.clone(), p.clone()]),
    MAT.trail
  );
  tetraGroup.add(line);
  const head = new THREE.Mesh(new THREE.ConeGeometry(0.075, 0.18, 10), MAT.arrow);
  tetraGroup.add(head);
  trails.push({ line, head, base: p.clone() });
});

/* charge density overlay: compression vs tension */
function makeOverlayTexture(tension) {
  const cv = document.createElement('canvas');
  cv.width = 512; cv.height = 620;
  const g = cv.getContext('2d');
  g.clearRect(0, 0, 512, 620);
  const pts = [[256, 24], [42, 560], [470, 560]];
  g.save();
  g.beginPath();
  g.moveTo(...pts[0]); g.lineTo(...pts[1]); g.lineTo(...pts[2]); g.closePath();
  g.clip();
  if (tension) {
    g.fillStyle = '#ffe31c'; g.fillRect(0, 0, 512, 230);
    g.fillStyle = '#19d7df'; g.fillRect(0, 230, 512, 180);
    g.fillStyle = '#df3434'; g.fillRect(0, 410, 512, 210);
  } else {
    g.fillStyle = '#df3434'; g.fillRect(0, 0, 512, 230);
    g.fillStyle = '#19d7df'; g.fillRect(0, 230, 512, 180);
    g.fillStyle = '#ffe31c'; g.fillRect(0, 410, 512, 210);
  }
  g.restore();
  g.lineWidth = 3; g.strokeStyle = 'rgba(255,255,255,.55)';
  g.beginPath(); g.moveTo(...pts[0]); g.lineTo(...pts[1]); g.lineTo(...pts[2]); g.closePath(); g.stroke();
  g.fillStyle = '#fff'; g.font = 'bold 92px sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
  if (tension) {
    g.fillText('+', 256, 132);
    g.fillText('−', 256, 486);
  } else {
    g.fillText('−', 256, 132);
    g.fillText('+', 256, 486);
  }
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}
const overlayTextures = {
  compress: makeOverlayTexture(false),
  tension: makeOverlayTexture(true),
};
const overlay = new THREE.Sprite(new THREE.SpriteMaterial({
  map: overlayTextures.compress, transparent: true, depthTest: false, opacity: 0,
}));
overlay.scale.set(2.35, 2.85, 1);
overlay.position.set(0, -0.04, 1.2);
overlay.renderOrder = 12;
tetraGroup.add(overlay);

/* ---------------------------------------------------------------- geometry */
function updateBond(mesh, a, b) {
  const dir = b.clone().sub(a);
  const len = dir.length();
  mesh.position.copy(a).add(b).multiplyScalar(0.5);
  mesh.scale.set(1, len, 1);
  mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize());
}

function updateModel() {
  const c = state.compression;
  const tension = state.mode === 'tension';
  const travel = 0.35;
  const topO = 1.35 + (tension ? 1 : -1) * c * travel;
  topPlate.position.y = topO + 0.50;

  // Compression: Si shifts down toward the three lower O; tensile loading shifts Si upward.
  const siPos = new THREE.Vector3(0, (tension ? 1 : -1) * c * 0.45, 0);
  si.position.copy(siPos);

  const positions = [];
  positions[0] = new THREE.Vector3(0, topO, 0);
  const base = [
    [1.278, 0, 0],
    [-0.639, 1.107, 0],
    [-0.639, -1.107, 0],
  ];
  for (let i = 1; i < 4; i += 1) {
    const b = base[i - 1];
    const r = 1 + (tension ? 0.18 : -0.22) * c;
    positions[i] = new THREE.Vector3(b[0] * r, -0.45 - (tension ? c * 0.10 : 0), b[1] * r);
  }

  O_MESHES.forEach((o, i) => o.position.copy(positions[i]));
  positions.forEach((p, i) => updateBond(bonds[i], siPos, p));

  const edges = [[0, 1], [0, 2], [0, 3], [1, 2], [1, 3], [2, 3]];
  const arr = tetraEdges.geometry.attributes.position;
  edges.forEach(([i, j], k) => {
    arr.setXYZ(k * 2, positions[i].x, positions[i].y, positions[i].z);
    arr.setXYZ(k * 2 + 1, positions[j].x, positions[j].y, positions[j].z);
  });
  arr.needsUpdate = true;

  trails.forEach((t, i) => {
    const current = positions[i];
    const p = t.line.geometry.attributes.position;
    p.setXYZ(0, t.base.x, t.base.y, t.base.z);
    p.setXYZ(1, current.x, current.y, current.z);
    p.needsUpdate = true;
    const d = current.clone().sub(t.base);
    const len = d.length();
    t.line.visible = state.showTrails && len > 0.02;
    t.line.renderOrder = 30;
    t.head.visible = t.line.visible;
    t.head.renderOrder = 30;
    if (len > 0.02) {
      t.head.position.copy(current).add(d.clone().normalize().multiplyScalar(0.08));
      t.head.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize());
    }
  });

  const q = c;
  overlay.material.map = overlayTextures[tension ? 'tension' : 'compress'];
  overlay.material.needsUpdate = true;
  overlay.material.opacity = state.showOverlay ? Math.min(0.52, c * 0.62) : 0;
  overlay.visible = state.showOverlay && c > 0.02;
  ghostGroup.visible = state.showGhost && c > 0.02;

  const topSign = tension ? '+' : '−';
  const bottomSign = tension ? '−' : '+';
  const topBadge = $('#topBadge');
  const bottomBadge = $('#bottomBadge');
  topBadge.textContent = `${topSign}Q`;
  bottomBadge.textContent = `${bottomSign}Q`;
  topBadge.classList.toggle('is-visible', state.showLabels && c > 0.04);
  bottomBadge.classList.toggle('is-visible', state.showLabels && c > 0.04);
  topBadge.classList.toggle('is-positive', tension);
  topBadge.classList.toggle('is-negative', !tension);
  bottomBadge.classList.toggle('is-positive', !tension);
  bottomBadge.classList.toggle('is-negative', tension);

  const rTop = positions[0].distanceTo(siPos);
  const rBottom = (positions[1].distanceTo(siPos) + positions[2].distanceTo(siPos) + positions[3].distanceTo(siPos)) / 3;
  const diff = Math.abs(rBottom - rTop);

  const pct = Math.round(c * 100);
  $('#load').value = String(pct);
  $('#loadLabel').textContent = tension ? 'TENSION / 拉伸' : 'COMPRESSION / 压缩';
  $('#loadValue').textContent = `${pct}%`;
  $('#cVal').textContent = `${pct.toFixed(1)}%`;
  $('#qTop').textContent = `${topSign}${q.toFixed(2)}`;
  $('#qBottom').textContent = `${bottomSign}${q.toFixed(2)}`;
  $('#qTopUnit').textContent = `${topSign}Q`;
  $('#qBottomUnit').textContent = `${bottomSign}Q`;
  $('#rTop').textContent = rTop.toFixed(2);
  $('#rBottom').textContent = rBottom.toFixed(2);
  $('#rDiff').textContent = diff.toFixed(2);
  $('#topCharge').textContent = c > 0.04 ? `${topSign}${q.toFixed(2)} Q` : 'Q = 0';
  $('#bottomCharge').textContent = c > 0.04 ? `${bottomSign}${q.toFixed(2)} Q` : 'Q = 0';
  $('#stageSub').textContent = tension ? '拉伸 → 氧位移 → 反向电荷' : '挤压 → 氧位移 → 电荷分离';
  $('#asymText').textContent = tension
    ? '未加载时 SiO₄ 近似对称；拉伸时 Si 向上靠近顶部 O，顶部 Si—O 缩短，底部三个 O 向下/向外移动、底部 Si—O 拉长，顶部与底部出现反向的等量异号电荷。'
    : '未加载时 SiO₄ 保持近似对称；挤压时 Si 向下靠近底部三个 O，底部 Si—O 缩短，顶部 Si—O 拉长，顶部与底部出现等量异号净电荷。';
  $('#steps').innerHTML = tension
    ? '<li><b>01</b><span>上下压头夹持 SiO₄ 四面体</span></li><li><b>02</b><span>上压头上移，Si 向上靠近顶部 O</span></li><li><b>03</b><span>顶部 Si—O 缩短，底部 O 向下/外位移</span></li><li><b>04</b><span>顶部 Si—O 变短，顶部正、底部负</span></li>'
    : '<li><b>01</b><span>上下压头接触 SiO₄ 四面体</span></li><li><b>02</b><span>Si 向下移动，顶部 O 随压头下移</span></li><li><b>03</b><span>底部三个 O 向 Si 收拢，底部 Si—O 缩短</span></li><li><b>04</b><span>顶部 Si—O 变长，顶部负、底部正</span></li>';
  const phase = c < 0.03 ? 'SYMMETRIC' : (tension ? 'TENSION / OXYGEN SHIFT' : 'COMPRESSION / CHARGE SHIFT');
  $('#phase').textContent = phase;
}

/* ---------------------------------------------------------------- controls */
function idleAutoLabel() {
  return state.mode === 'tension' ? '开始拉伸演示' : '开始压缩演示';
}
$('#load').addEventListener('input', (e) => {
  state.compression = Number(e.target.value) / 100;
  state.auto = false;
  $('#autoBtn').textContent = idleAutoLabel();
  updateModel();
});
$('#autoBtn').addEventListener('click', () => {
  state.auto = !state.auto;
  state.phase = 0;
  $('#autoBtn').textContent = state.auto ? '暂停演示' : idleAutoLabel();
});
$('#resetBtn').addEventListener('click', () => {
  state.auto = false;
  state.compression = 0;
  $('#autoBtn').textContent = idleAutoLabel();
  updateModel();
});
document.querySelectorAll('.mode-btn').forEach((btn) => {
  btn.addEventListener('click', () => {
    state.mode = btn.dataset.mode;
    state.compression = 0;
    state.auto = false;
    state.phase = 0;
    document.querySelectorAll('.mode-btn').forEach((b) => b.classList.toggle('is-active', b === btn));
    $('#autoBtn').textContent = idleAutoLabel();
    updateModel();
  });
});
$('#showTrails').addEventListener('change', (e) => { state.showTrails = e.target.checked; updateModel(); });
$('#showOverlay').addEventListener('change', (e) => { state.showOverlay = e.target.checked; updateModel(); });
$('#showGhost').addEventListener('change', (e) => { state.showGhost = e.target.checked; updateModel(); });
$('#showLabels').addEventListener('change', (e) => { state.showLabels = e.target.checked; updateModel(); });

/* ---------------------------------------------------------------- resize / loop */
window.addEventListener('resize', () => {
  const w = stage.clientWidth, h = stage.clientHeight;
  renderer.setSize(w, h);
  camera.aspect = w / h;
  camera.updateProjectionMatrix();
});

let last = null;
function animate(now) {
  requestAnimationFrame(animate);
  const t = now * 0.001;
  if (last === null) last = t;
  const dt = Math.min(0.05, Math.max(0, t - last));
  last = t;
  if (state.auto) {
    state.phase += dt / 4.8;
    const p = state.phase % 1;
    const c = p < 0.5 ? (1 - Math.cos(p * Math.PI * 2)) / 2 : (1 - Math.cos((1 - p) * Math.PI * 2)) / 2;
    state.compression = Math.max(0, Math.min(1, c));
    updateModel();
  }
  controls.update();
  renderer.render(scene, camera);
}

const params = new URLSearchParams(location.search);
if (params.get('mode') === 'tension') { state.mode = 'tension'; document.querySelectorAll('.mode-btn').forEach((b) => b.classList.toggle('is-active', b.dataset.mode === 'tension')); document.querySelector('#autoBtn').textContent = '开始拉伸演示'; }
if (params.get('c') !== null) state.compression = Math.max(0, Math.min(1, Number(params.get('c')) / 100));
if (params.get('auto') === '1') { state.auto = true; document.querySelector('#autoBtn').textContent = '暂停演示'; }
updateModel();
requestAnimationFrame(animate);
window.__sio2Piezo = { state, updateModel, camera, scene };
