import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const lerp = (a, b, t) => a + (b - a) * t;
const $ = (s) => document.querySelector(s);
const $$ = (s) => [...document.querySelectorAll(s)];

const stage = $('#stage');
const state = {
  time: 0,
  force: 0.55,
  axis: 'X',
  auto: false,
  mode: 'cell',
  selected: 'crystal',
  symmetry: false,
  charges: true,
  strain: 0.88,
  voltage: 72.6,
  polar: 9.9,
  charge: 4.9,
  baseZoom: 1,
  selectionPulse: 0,
};

/* --------------------------------------------------------------------------
   Renderer / scene
   -------------------------------------------------------------------------- */

const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
renderer.setSize(stage.clientWidth, stage.clientHeight);
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.15;
stage.appendChild(renderer.domElement);

const scene = new THREE.Scene();
scene.background = null;
const camera = new THREE.PerspectiveCamera(33, stage.clientWidth / stage.clientHeight, 0.1, 100);
camera.position.set(0, 0.6, 13.2);

const controls = new OrbitControls(camera, renderer.domElement);
controls.target.set(0, 0, 0);
controls.enableDamping = true;
controls.dampingFactor = 0.075;
controls.minDistance = 3.2;
controls.maxDistance = 22;
controls.enablePan = false;
controls.maxPolarAngle = Math.PI * 0.88;

scene.add(new THREE.HemisphereLight(0x9ad8ea, 0x07111c, 2.2));
const key = new THREE.DirectionalLight(0xffc59d, 3.0);
key.position.set(4, 6, 8);
scene.add(key);
const fill = new THREE.DirectionalLight(0x77c6ff, 2.4);
fill.position.set(-6, -2, 5);
scene.add(fill);
const rim = new THREE.DirectionalLight(0x5ff0e0, 1.8);
rim.position.set(0, 4, -6);
scene.add(rim);

const latticeGroup = new THREE.Group();
const cellGroup = new THREE.Group();
const forceLatticeGroup = new THREE.Group();
const forceCellGroup = new THREE.Group();
const plateGroup = new THREE.Group();
const plateForceGroup = new THREE.Group();
scene.add(latticeGroup, cellGroup, forceLatticeGroup, forceCellGroup, plateGroup, plateForceGroup);
cellGroup.visible = false;
forceCellGroup.visible = false;
plateGroup.visible = false;
plateForceGroup.visible = false;

/* --------------------------------------------------------------------------
   Materials / helpers
   -------------------------------------------------------------------------- */

const mats = {
  zn: new THREE.MeshStandardMaterial({ color: 0xe9a46f, roughness: 0.34, metalness: 0.08, emissive: 0x2d1205, emissiveIntensity: 0.28 }),
  znCell: new THREE.MeshStandardMaterial({ color: 0xf0ae79, roughness: 0.3, metalness: 0.06, emissive: 0x3a1707, emissiveIntensity: 0.38 }),
  o: new THREE.MeshStandardMaterial({ color: 0xd83b4d, roughness: 0.3, metalness: 0.12, emissive: 0x36040a, emissiveIntensity: 0.35 }),
  oCell: new THREE.MeshStandardMaterial({ color: 0xef4154, roughness: 0.26, metalness: 0.1, emissive: 0x430610, emissiveIntensity: 0.42 }),
  bond: new THREE.MeshStandardMaterial({ color: 0x8aa4ae, roughness: 0.42, metalness: 0.5, emissive: 0x081a23, emissiveIntensity: 0.1 }),
  bondCell: new THREE.MeshStandardMaterial({ color: 0xa9bec6, roughness: 0.36, metalness: 0.58 }),
  cyan: new THREE.LineBasicMaterial({ color: 0x53d7d2, transparent: true, opacity: 0.9, depthTest: false }),
  cyanSoft: new THREE.LineBasicMaterial({ color: 0x53d7d2, transparent: true, opacity: 0.36, depthTest: false }),
  green: new THREE.MeshStandardMaterial({ color: 0x4bd778, roughness: 0.32, metalness: 0.15, emissive: 0x0c4a28, emissiveIntensity: 0.7 }),
  greenDark: new THREE.MeshBasicMaterial({ color: 0x237a44, transparent: true, opacity: 0.9 }),
  ghost: new THREE.MeshBasicMaterial({ color: 0x63dbe1, transparent: true, opacity: 0.22, wireframe: true, depthTest: false }),
  ghostLine: new THREE.LineDashedMaterial({ color: 0x63dbe1, transparent: true, opacity: 0.32, dashSize: 0.08, gapSize: 0.07, depthTest: false }),
  dipole: new THREE.MeshBasicMaterial({ color: 0xf0a36b }),
  center: new THREE.MeshBasicMaterial({ color: 0x53d7d2 }),
};
const zincMat = mats.zn;
const oxygenMat = mats.o;
const bondMat = mats.bond;

function sphere(radius, material, pos, segments = 28) {
  const mesh = new THREE.Mesh(new THREE.SphereGeometry(radius, segments, segments), material);
  mesh.position.copy(pos);
  mesh.castShadow = false;
  return mesh;
}
function cylinderBetween(a, b, radius, material) {
  const dir = b.clone().sub(a);
  const len = dir.length();
  const mesh = new THREE.Mesh(new THREE.CylinderGeometry(radius, radius, len, 9), material);
  mesh.position.copy(a).add(b).multiplyScalar(0.5);
  mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize());
  return mesh;
}
function makeBond(a, b, material, radius = 0.035) {
  const mesh = cylinderBetween(a, b, radius, material);
  mesh.userData.a = a;
  mesh.userData.b = b;
  mesh.userData.baseHeight = mesh.geometry.parameters.height || 1;
  return mesh;
}
function updateBond(mesh, a, b, radiusScale = 1) {
  const dir = b.clone().sub(a);
  const len = dir.length();
  mesh.position.copy(a).add(b).multiplyScalar(0.5);
  mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize());
  mesh.scale.set(1, len / (mesh.userData.baseHeight || mesh.geometry.parameters.height || 1), 1);
}
function makeForceArrow(dirSign, color = 0x4bd778) {
  const group = new THREE.Group();
  const mat = new THREE.MeshStandardMaterial({ color, roughness: 0.3, metalness: 0.18, emissive: 0x0d4a2a, emissiveIntensity: 0.7 });
  const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 1.2, 10), mat);
  shaft.rotation.z = Math.PI / 2;
  shaft.position.x = 0.6 * dirSign;
  group.add(shaft);
  const head = new THREE.Mesh(new THREE.ConeGeometry(0.18, 0.42, 12), mat);
  head.rotation.z = -Math.PI / 2 * dirSign;
  head.position.x = 1.32 * dirSign;
  group.add(head);
  group.userData.dirSign = dirSign;
  return group;
}

function makeSignTexture(sign, color) {
  const c = document.createElement('canvas');
  c.width = 128; c.height = 128;
  const g = c.getContext('2d');
  g.clearRect(0, 0, 128, 128);
  g.shadowColor = 'rgba(0,8,14,.9)';
  g.shadowBlur = 8;
  g.fillStyle = color;
  g.font = 'bold 100px "Segoe UI", sans-serif';
  g.textAlign = 'center'; g.textBaseline = 'middle';
  g.fillText(sign, 64, 70);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}
const plusTex = makeSignTexture('+', '#ffbf8b');
const minusTex = makeSignTexture('−', '#75dfff');
function signSprite(sign, scale = 0.22) {
  const material = new THREE.SpriteMaterial({
    map: sign > 0 ? plusTex : minusTex,
    transparent: true,
    depthTest: false,
    depthWrite: false,
    opacity: 0.85,
  });
  const sprite = new THREE.Sprite(material);
  sprite.scale.setScalar(scale);
  sprite.renderOrder = 60;
  return sprite;
}

/* --------------------------------------------------------------------------
   α-quartz lattice (SiO2, P3₁21 / P3₂21)
   -------------------------------------------------------------------------- */

const QS = { a: 1.95, c: 2.15, u: 0.4697, x: 0.4135, y: 0.2669, z: 0.1191 };
const qA1 = new THREE.Vector3(QS.a, 0, 0);
const qA2 = new THREE.Vector3(-QS.a / 2, QS.a * Math.sqrt(3) / 2, 0);
const qA3 = new THREE.Vector3(0, 0, QS.c);
const siFrac = [
  [QS.u, 0, 1 / 3],
  [0, QS.u, 2 / 3],
  [-QS.u, -QS.u, 0],
];
const oFrac = [
  [QS.x, QS.y, QS.z],
  [-QS.y, QS.x - QS.y, QS.z + 1 / 3],
  [QS.y - QS.x, -QS.x, QS.z + 2 / 3],
  [QS.y, QS.x, -QS.z],
  [QS.x - QS.y, -QS.y, -QS.z + 1 / 3],
  [-QS.x, QS.y - QS.x, -QS.z + 2 / 3],
];
function qfToWorld(n1, n2, n3, f) {
  return new THREE.Vector3(
    qA1.x * (f[0] + n1) + qA2.x * (f[1] + n2) + qA3.x * (f[2] + n3),
    qA1.y * (f[0] + n1) + qA2.y * (f[1] + n2) + qA3.y * (f[2] + n3),
    qA1.z * (f[0] + n1) + qA2.z * (f[1] + n2) + qA3.z * (f[2] + n3)
  );
}

const latticeAtoms = [];
const latticeZn = [];
const latticeO = [];
const latticeBonds = [];
const latticeCharges = [];
const bondSeen = new Set();

function addZn(pos) {
  const mesh = sphere(0.285, zincMat, pos);
  mesh.userData.type = 'zn';
  mesh.userData.base = pos.clone();
  latticeGroup.add(mesh);
  latticeZn.push(mesh);
  latticeAtoms.push({ mesh, base: pos.clone(), type: 'zn' });
  const s = signSprite(1, 0.28);
  s.position.copy(pos).add(new THREE.Vector3(0, 0, 0.55));
  s.visible = false;
  latticeGroup.add(s);
  latticeCharges.push({ sprite: s, atom: mesh, sign: 1 });
  return mesh;
}
function addO(pos) {
  const mesh = sphere(0.145, oxygenMat, pos);
  mesh.userData.type = 'o';
  mesh.userData.base = pos.clone();
  latticeGroup.add(mesh);
  latticeO.push(mesh);
  latticeAtoms.push({ mesh, base: pos.clone(), type: 'o' });
  const s = signSprite(-1, 0.27);
  s.position.copy(pos).add(new THREE.Vector3(0, 0, 0.55));
  s.visible = false;
  latticeGroup.add(s);
  latticeCharges.push({ sprite: s, atom: mesh, sign: -1 });
  return mesh;
}
function addLatticeBond(a, b) {
  const key = a.uuid < b.uuid ? `${a.uuid}|${b.uuid}` : `${b.uuid}|${a.uuid}`;
  if (bondSeen.has(key)) return;
  bondSeen.add(key);
  const mesh = makeBond(a.position, b.position, bondMat, 0.040);
  latticeGroup.add(mesh);
  latticeBonds.push({ mesh, a, b });
}

function pointInPolygon(p, poly) {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const xi = poly[i].x, yi = poly[i].y;
    const xj = poly[j].x, yj = poly[j].y;
    const intersects = ((yi > p.y) !== (yj > p.y)) && (p.x < (xj - xi) * (p.y - yi) / (yj - yi) + xi);
    if (intersects) inside = !inside;
  }
  return inside;
}
function addTetraOutline(si, oxygens, group, material) {
  if (oxygens.length < 4) return;
  const pts = oxygens.slice(0, 4).map((o) => o.position);
  const edges = [[0, 1], [0, 2], [0, 3], [1, 2], [1, 3], [2, 3]];
  const positions = [];
  for (const [a, b] of edges) {
    positions.push(pts[a].x, pts[a].y, pts[a].z, pts[b].x, pts[b].y, pts[b].z);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  const line = new THREE.LineSegments(geo, material);
  line.userData.noOutline = true;
  group.add(line);
}
function buildLattice() {
  // Two-colour hexagonal projection: every red O is bonded into the network.
  const LA1 = new THREE.Vector2(1.55, 0);
  const LA2 = new THREE.Vector2(0.775, 1.342);
  const LB = new THREE.Vector2(0, 0.895);
  const zns = [];
  const oxs = [];
  for (let i = -3; i <= 3; i += 1) {
    for (let j = -3; j <= 3; j += 1) {
      const A = new THREE.Vector3(LA1.x * i + LA2.x * j, LA1.y * i + LA2.y * j, 0.12);
      const B = new THREE.Vector3(A.x + LB.x, A.y + LB.y, -0.08);
      zns.push(addZn(A));
      oxs.push(addO(B));
    }
  }
  // Every oxygen bridges to its three nearest silicon atoms.
  for (const o of oxs) {
    const near = zns
      .map((si) => ({ si, d: si.position.distanceTo(o.position) }))
      .sort((a, b) => a.d - b.d)
      .slice(0, 3);
    for (const { si } of near) addLatticeBond(si, o);
  }

  // A hexagonal cyan repeat-unit outline in the centre.
  const corners = [];
  for (let i = 0; i < 6; i += 1) {
    const a = Math.PI / 6 + i * Math.PI / 3;
    corners.push(new THREE.Vector3(Math.cos(a) * 1.55, Math.sin(a) * 1.55, 0.82));
  }
  const cellGeo = new THREE.BufferGeometry().setFromPoints([...corners, corners[0]]);
  const cellLine = new THREE.Line(cellGeo, mats.cyan);
  cellLine.userData.part = 'cell';
  cellLine.userData.corners = corners;
  latticeGroup.add(cellLine);
  latticeGroup.userData.cellLine = cellLine;
  latticeGroup.userData.unitCorners = corners;

  const polygon = corners.map((p) => new THREE.Vector2(p.x, p.y));
  for (const atom of latticeAtoms) {
    if (pointInPolygon(new THREE.Vector2(atom.base.x, atom.base.y), polygon)) {
      const halo = new THREE.Mesh(
        new THREE.SphereGeometry(atom.type === 'zn' ? 0.315 : 0.17, 20, 16),
        new THREE.MeshBasicMaterial({ color: 0x53d7d2, transparent: true, opacity: 0.25, depthTest: false })
      );
      halo.position.copy(atom.mesh.position);
      halo.userData.isHalo = true;
      atom.mesh.userData.halo = halo;
      latticeGroup.add(halo);
    }
  }

  const grid = new THREE.GridHelper(18, 36, 0x20556a, 0x123b4d);
  grid.position.z = -1.0;
  grid.material.transparent = true;
  grid.material.opacity = 0.16;
  grid.rotation.x = Math.PI / 2;
  latticeGroup.add(grid);
}
buildLattice();


/* Force arrows in lattice mode */
const latticeArrowLeft = makeForceArrow(1);
latticeArrowLeft.position.set(-5.55, 0, 0.7);
const latticeArrowRight = makeForceArrow(-1);
latticeArrowRight.position.set(5.55, 0, 0.7);
forceLatticeGroup.add(latticeArrowLeft, latticeArrowRight);

/* --------------------------------------------------------------------------
   Close-up unit cell
   -------------------------------------------------------------------------- */

const cellAtoms = [];
const cellZn = [];
const cellO = [];
const cellBonds = [];
const cellCharges = [];
const cellGhostGroup = new THREE.Group();
let cellLine;
let dipoleArrow;
let inversionCenter;

const CELL_BASE = [
  { type: 'zn', pos: new THREE.Vector3(0, 1.38, 0.08) },
  { type: 'o', pos: new THREE.Vector3(1.2, 0.69, -0.06) },
  { type: 'zn', pos: new THREE.Vector3(1.2, -0.69, 0.08) },
  { type: 'o', pos: new THREE.Vector3(0, -1.38, -0.06) },
  { type: 'zn', pos: new THREE.Vector3(-1.2, -0.69, 0.08) },
  { type: 'o', pos: new THREE.Vector3(-1.2, 0.69, -0.06) },
];

function buildCell() {
  for (const def of CELL_BASE) {
    const mat = def.type === 'zn' ? mats.znCell : mats.oCell;
    const mesh = sphere(def.type === 'zn' ? 0.30 : 0.155, mat, def.pos, 34);
    mesh.userData.type = def.type;
    mesh.userData.base = def.pos.clone();
    cellGroup.add(mesh);
    (def.type === 'zn' ? cellZn : cellO).push(mesh);
    cellAtoms.push({ mesh, base: def.pos.clone(), type: def.type });
    const s = signSprite(def.type === 'zn' ? 1 : -1, 0.34);
    s.position.copy(def.pos).add(new THREE.Vector3(0, 0, 0.55));
    s.visible = true;
    cellGroup.add(s);
    cellCharges.push({ sprite: s, atom: mesh, sign: def.type === 'zn' ? 1 : -1 });
  }

  // Hexagon edges: 0-1-2-3-4-5.
  for (let i = 0; i < 6; i += 1) {
    const a = CELL_BASE[i];
    const b = CELL_BASE[(i + 1) % 6];
    const bond = makeBond(a.pos, b.pos, mats.bondCell, 0.055);
    bond.userData.aMesh = a.mesh || cellGroup.children[i * 2];
    bond.userData.bMesh = b.mesh || cellGroup.children[((i + 1) % 6) * 2];
    cellGroup.add(bond);
    cellBonds.push(bond);
  }

  const corners = [];
  for (let i = 0; i < 6; i += 1) {
    const a = Math.PI / 2 + i * Math.PI / 3;
    corners.push(new THREE.Vector3(Math.cos(a) * 1.62, Math.sin(a) * 1.62, 0.9));
  }
  const geo = new THREE.BufferGeometry().setFromPoints([...corners, corners[0]]);
  cellLine = new THREE.Line(geo, mats.cyan);
  cellLine.userData.corners = corners;
  cellLine.userData.part = 'cell';
  cellGroup.add(cellLine);

  const invGeo = new THREE.BufferGeometry().setFromPoints([
    new THREE.Vector3(-1.8, 0, 0.7), new THREE.Vector3(1.8, 0, 0.7),
    new THREE.Vector3(0, -1.8, 0.7), new THREE.Vector3(0, 1.8, 0.7),
  ]);
  const invLines = new THREE.LineSegments(invGeo, mats.ghostLine);
  invLines.computeLineDistances();
  cellGroup.add(invLines);
  inversionCenter = sphere(0.055, mats.center, new THREE.Vector3(0, 0, 0.9), 16);
  cellGroup.add(inversionCenter);

  for (const item of CELL_BASE) {
    const ghost = sphere(item.type === 'zn' ? 0.26 : 0.14, mats.ghost, item.pos.clone().multiplyScalar(-1), 18);
    cellGhostGroup.add(ghost);
  }
  cellGhostGroup.visible = false;
  cellGroup.add(cellGhostGroup);
  for (let i = 0; i < CELL_BASE.length; i += 1) {
    const a = CELL_BASE[i].pos.clone();
    const b = a.clone().multiplyScalar(-1);
    const geo2 = new THREE.BufferGeometry().setFromPoints([a, b]);
    const line = new THREE.Line(geo2, mats.ghostLine);
    line.computeLineDistances();
    cellGhostGroup.add(line);
  }

  dipoleArrow = new THREE.ArrowHelper(new THREE.Vector3(1, 0, 0), new THREE.Vector3(0, -0.02, 0.55), 0.75, 0xf0a36b, 0.16, 0.08);
  cellGroup.add(dipoleArrow);

  const left = makeForceArrow(1);
  left.position.set(-2.8, 0, 0.55);
  const right = makeForceArrow(-1);
  right.position.set(2.8, 0, 0.55);
  forceCellGroup.add(left, right);
}
buildCell();
/* --------------------------------------------------------------------------
   α-quartz plate — opposite surface charges
   -------------------------------------------------------------------------- */

const plateChargeSets = { frontPlus: [], frontMinus: [], backPlus: [], backMinus: [] };
const platePositions = [[-0.72, 0.55], [0.72, 0.55], [0, 0], [-0.72, -0.55], [0.72, -0.55]];

function makePlateBadge(sign) {
  const c = document.createElement('canvas');
  c.width = 160; c.height = 160;
  const g = c.getContext('2d');
  g.clearRect(0, 0, 160, 160);
  g.shadowColor = 'rgba(0,0,0,.35)'; g.shadowBlur = 10;
  g.beginPath(); g.arc(80, 80, 56, 0, Math.PI * 2);
  g.fillStyle = sign > 0 ? 'rgba(226,104,101,.92)' : 'rgba(91,150,207,.92)';
  g.fill();
  g.shadowBlur = 0;
  g.lineWidth = 7; g.strokeStyle = 'rgba(245,250,248,.92)';
  g.stroke();
  g.fillStyle = '#ffffff';
  g.font = 'bold 78px "Segoe UI", sans-serif';
  g.textAlign = 'center'; g.textBaseline = 'middle';
  g.fillText(sign > 0 ? '+' : '−', 80, 86);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}
const platePlusTex = makePlateBadge(1);
const plateMinusTex = makePlateBadge(-1);
function plateSign(sign, scale = 0.42) {
  const material = new THREE.SpriteMaterial({
    map: sign > 0 ? platePlusTex : plateMinusTex,
    transparent: true,
    depthTest: true,
    depthWrite: false,
    opacity: 0.95,
  });
  const sp = new THREE.Sprite(material);
  sp.scale.setScalar(scale);
  sp.renderOrder = 6;
  return sp;
}

function buildPlate() {
  const frame = new THREE.Mesh(
    new THREE.BoxGeometry(3.08, 2.28, 0.20),
    new THREE.MeshStandardMaterial({ color: 0xaab8b6, roughness: 0.26, metalness: 0.82 })
  );
  plateGroup.add(frame);
  const dark = new THREE.Mesh(
    new THREE.BoxGeometry(2.82, 2.02, 0.225),
    new THREE.MeshStandardMaterial({ color: 0x333a3c, roughness: 0.5, metalness: 0.25 })
  );
  plateGroup.add(dark);
  const edge = new THREE.LineSegments(
    new THREE.EdgesGeometry(frame.geometry),
    new THREE.LineBasicMaterial({ color: 0xd7e4e0, transparent: true, opacity: 0.55 })
  );
  plateGroup.add(edge);
  const inset = new THREE.LineLoop(
    new THREE.BufferGeometry().setFromPoints([
      new THREE.Vector3(-0.95, -0.7, 0.13),
      new THREE.Vector3(0.95, -0.7, 0.13),
      new THREE.Vector3(0.55, 0.7, 0.13),
      new THREE.Vector3(-0.55, 0.7, 0.13),
    ]),
    new THREE.MeshBasicMaterial({ color: 0x53d7d2, transparent: true, opacity: 0.28, depthTest: false })
  );
  plateGroup.add(inset);
  for (const [x, y] of platePositions) {
    const fp = plateSign(1); fp.position.set(x, y, 0.18); plateGroup.add(fp); plateChargeSets.frontPlus.push(fp);
    const fm = plateSign(-1); fm.position.set(x, y, 0.19); fm.visible = false; plateGroup.add(fm); plateChargeSets.frontMinus.push(fm);
    const bp = plateSign(1); bp.position.set(x, y, -0.18); bp.visible = false; plateGroup.add(bp); plateChargeSets.backPlus.push(bp);
    const bm = plateSign(-1); bm.position.set(x, y, -0.19); plateGroup.add(bm); plateChargeSets.backMinus.push(bm);
  }
  const left = makeForceArrow(1); left.position.set(-2.75, 0, 0.4);
  const right = makeForceArrow(-1); right.position.set(2.75, 0, 0.4);
  plateForceGroup.add(left, right);
  plateGroup.rotation.y = -0.11;
  plateGroup.rotation.x = 0.025;
  plateGroup.userData.dark = dark;
  plateGroup.userData.frame = frame;
}
buildPlate();

function updatePlate() {
  const f = state.force;
  const sx = 1 - f * 0.025;
  const sy = 1 + f * 0.008;
  plateGroup.userData.dark.scale.set(sx, sy, 1);
  plateGroup.userData.frame.scale.set(sx, sy, 1);
  const positive = f >= 0;
  const plateActive = state.axis !== 'Z';
  for (const s of plateChargeSets.frontPlus) s.visible = state.charges && plateActive && f > 0.035;
  for (const s of plateChargeSets.frontMinus) s.visible = state.charges && plateActive && f < -0.035;
  for (const s of plateChargeSets.backPlus) s.visible = state.charges && plateActive && f < -0.035;
  for (const s of plateChargeSets.backMinus) s.visible = state.charges && plateActive && f > 0.035;
  const fl = document.querySelector('#plateFrontLabel');
  const bl = document.querySelector('#plateBackLabel');
  if (fl) fl.textContent = !plateActive || Math.abs(f) < 0.035 ? 'FRONT FACE · Q = 0' : (f > 0 ? 'FRONT FACE · +Q' : 'FRONT FACE · −Q');
  if (bl) bl.textContent = !plateActive || Math.abs(f) < 0.035 ? 'BACK FACE · Q = 0' : (f > 0 ? 'BACK FACE · −Q' : 'BACK FACE · +Q');
  plateForceGroup.children[0].rotation.y = positive ? 0 : Math.PI;
  plateForceGroup.children[1].rotation.y = positive ? 0 : Math.PI;
}


/* --------------------------------------------------------------------------
   Part definitions / selection
   -------------------------------------------------------------------------- */

const PARTS = [
  {
    id: 'crystal', code: 'PZ-01', name: 'α-石英 SiO₂ 晶格', en: 'ALPHA-QUARTZ SiO₂ LATTICE', category: 'CRYSTAL',
    color: '#e9a46f', anchor: new THREE.Vector3(0, 2.9, 0.2),
    desc: 'α-石英由 SiO₄ 四面体共顶连接成三方螺旋链，空间群 P3₁21/P3₂21，点群 32。Si/O 亚晶格不具反演对称性，这是压电性的结构前提。',
    material: 'α-SiO₂ / quartz', dipole: 'P = 0',
  },
  {
    id: 'zn', code: 'PZ-02', name: 'Si⁴⁺ 硅离子', en: 'SILICON CATIONS', category: 'CATION',
    color: '#f0a36b', anchor: new THREE.Vector3(-2.2, 1.7, 0.2),
    desc: 'Si⁴⁺ 位于四个 O²⁻ 形成的四面体中心。沿 X/Y 方向施加正应力时，Si 与 O 亚晶格相对移动，正电荷中心偏移并与负电荷中心分离。',
    material: 'Si⁴⁺ / SiO₄', dipole: 'q(Si) = +4',
  },
  {
    id: 'o', code: 'PZ-03', name: 'O²⁻ 阴离子', en: 'OXYGEN ANIONS', category: 'ANION',
    color: '#e94d55', anchor: new THREE.Vector3(2.2, -1.7, 0.2),
    desc: 'O²⁻ 构成 SiO₄ 四面体的顶点，角顶共享成螺旋链；随应力向相反方向移动，正负电荷中心不重合，形成电偶极矩。',
    material: 'O²⁻ / 2p⁶', dipole: 'q(O) = −2',
  },
  {
    id: 'bonds', code: 'PZ-04', name: 'Si—O 四面体键', en: 'SiO₄ TETRAHEDRAL BONDS', category: 'BONDING',
    color: '#8aa4ae', anchor: new THREE.Vector3(0, -2.6, 0.2),
    desc: 'Si—O 共价/离子混合键形成 SiO₄ 四面体网络，角顶共享构成石英螺旋链。键长和键角随应变改变，是机械能转换为电能的结构通道。',
    material: 'Si—O bond', dipole: 'bond strain',
  },
  {
    id: 'cell', code: 'PZ-05', name: '非中心对称晶胞', en: 'NON-CENTROSYMMETRIC CELL', category: 'SYMMETRY',
    color: '#53d7d2', anchor: new THREE.Vector3(1.0, 1.9, 0.2),
    desc: '青色晶胞是一个六方环，只有 3 个黄色 Si⁴⁺ 与 3 个红色 O²⁻，沿环严格按黄—红—黄—红—黄—红连接；相邻晶胞也通过黄色 Si 与红色 O 成键。',
    material: 'P3₁21 / 32', dipole: 'no inversion',
  },
  {
    id: 'force', code: 'PZ-06', name: '外加应力', en: 'APPLIED STRESS', category: 'MECHANICAL',
    color: '#4bd778', anchor: new THREE.Vector3(-4.3, 0.2, 0.2),
    desc: '左右绿色箭头表示沿 X 轴施加的压缩/拉伸应力。α-石英的 d11 响应 X 向正应力；沿 Z 光轴加压时 d 矩阵第三行为零，不产生电荷。',
    material: 'mechanical stress', dipole: 'T1 / MPa',
  },
  {
    id: 'plate', code: 'PZ-07', name: 'α-石英晶片', en: 'α-QUARTZ CRYSTAL PLATE', category: 'QUARTZ',
    color: '#c7d4d0', anchor: new THREE.Vector3(0, 2.25, 0.35),
    desc: 'α-石英 SiO₂ 属于 P3₁21/P3₂21 点群，没有反演中心。沿晶片厚度方向压缩时，正面与背面出现等量异号束缚电荷；拉伸时两面极性同时反转。',
    material: 'α-SiO₂ / quartz', dipole: 'front Q+ / back Q−',
  },
];

const partById = new Map(PARTS.map((p) => [p.id, p]));
const labelLayer = $('#labelLayer');
for (const p of PARTS) {
  const el = document.createElement('div');
  el.className = 'part-label';
  el.dataset.id = p.id;
  el.innerHTML = `<b>${p.code}</b><span>${p.name}</span>`;
  labelLayer.appendChild(el);
  p.label = el;
}

function updateInfo() {
  const p = partById.get(state.selected) || PARTS[0];
  $('#selCode').textContent = p.code;
  $('#selCategory').textContent = p.category;
  $('#selName').textContent = p.name;
  $('#selEn').textContent = p.en;
  $('#selIndex').textContent = p.code.slice(-2);
  $('#description').textContent = p.desc;
  $('#material').textContent = p.material;
  $('#dipoleText').textContent = p.dipole;
  $$('.part-row').forEach((row) => row.classList.toggle('is-active', row.dataset.id === p.id));
}

function renderParts() {
  const list = $('#partList');
  list.innerHTML = '';
  for (const p of PARTS) {
    const row = document.createElement('button');
    row.type = 'button';
    row.className = 'part-row';
    row.dataset.id = p.id;
    row.innerHTML = `<span class="part-code">${p.code}</span><span class="part-copy"><b>${p.name}</b><i>${p.en}</i></span><span class="part-swatch" style="--c:${p.color}"></span>`;
    row.addEventListener('click', () => selectPart(p.id));
    list.appendChild(row);
  }
}
renderParts();

function highlightMaterials() {
  const selected = state.selected;
  const znActive = selected === 'crystal' || selected === 'zn';
  const oActive = selected === 'crystal' || selected === 'o';
  zincMat.emissiveIntensity = znActive ? 0.85 : 0.22;
  mats.znCell.emissiveIntensity = znActive ? 0.9 : 0.32;
  oxygenMat.emissiveIntensity = oActive ? 0.9 : 0.28;
  mats.oCell.emissiveIntensity = oActive ? 0.95 : 0.36;
  mats.bond.emissiveIntensity = selected === 'crystal' || selected === 'bonds' ? 0.5 : 0.08;
  mats.bondCell.emissiveIntensity = selected === 'bonds' ? 0.2 : 0;
  mats.cyan.opacity = selected === 'crystal' || selected === 'cell' ? 1 : 0.65;
  const forceActive = selected === 'crystal' || selected === 'force';
  for (const group of [forceLatticeGroup, forceCellGroup, plateForceGroup]) {
    group.traverse((obj) => {
      if (obj.isMesh) obj.material.emissiveIntensity = forceActive ? 1.0 : 0.45;
    });
  }
  if (plateGroup.userData.frame) {
    plateGroup.userData.frame.material.emissive = new THREE.Color(selected === 'plate' ? 0x1f4744 : 0x000000);
    plateGroup.userData.frame.material.emissiveIntensity = selected === 'plate' ? 0.7 : 0;
  }
}

function selectPart(id) {
  if (!partById.has(id)) return;
  if (id === 'plate' && state.mode !== 'plate') setMode('plate', { silent: true });
  state.selected = id;
  state.selectionPulse = 0;
  updateInfo();
  highlightMaterials();
  updateLabels();
  $('#toast')?.classList.add('is-visible');
  const toast = $('#toast');
  if (toast) {
    toast.textContent = `${partById.get(id).name} · ${partById.get(id).en}`;
    clearTimeout(selectPart._timer);
    selectPart._timer = setTimeout(() => toast.classList.remove('is-visible'), 1800);
  }
}

/* --------------------------------------------------------------------------
   Mode / view
   -------------------------------------------------------------------------- */

function setMode(mode, { silent = false } = {}) {
  state.mode = mode === 'cell' ? 'cell' : (mode === 'plate' ? 'plate' : 'lattice');
  const cell = state.mode === 'cell';
  const plate = state.mode === 'plate';
  latticeGroup.visible = !cell && !plate;
  cellGroup.visible = cell;
  plateGroup.visible = plate;
  forceLatticeGroup.visible = !cell && !plate && Math.abs(state.force) > 0.04;
  forceCellGroup.visible = cell && Math.abs(state.force) > 0.04;
  plateForceGroup.visible = plate && Math.abs(state.force) > 0.04;
  $('#viewValue').textContent = cell ? 'UNIT CELL' : (plate ? 'α-QUARTZ' : 'LATTICE');
  $$('.mode-btn').forEach((b) => b.classList.toggle('is-active', b.dataset.mode === state.mode));
  $$('.view-btn').forEach((b) => b.classList.toggle('is-active', b.dataset.mode === state.mode));
  const cap = document.querySelector('#plateCaption');
  const fl = document.querySelector('#plateFrontLabel');
  const bl = document.querySelector('#plateBackLabel');
  if (cap) cap.style.display = plate ? 'block' : 'none';
  if (fl) fl.style.display = plate ? 'block' : 'none';
  if (bl) bl.style.display = plate ? 'block' : 'none';
  if (cell) {
    camera.position.set(0, 0.15, 5.8);
    controls.target.set(0, 0, 0.1);
    $('#forceLabelLeft').style.left = '2%';
    $('#forceLabelLeft').style.top = '35%';
    $('#forceLabelRight').style.right = '2%';
    $('#forceLabelRight').style.top = '35%';
  } else if (plate) {
    camera.position.set(0, 0.55, 6.2);
    controls.target.set(0, 0, 0);
    $('#forceLabelLeft').style.left = '4%';
    $('#forceLabelLeft').style.top = '50%';
    $('#forceLabelRight').style.right = '4%';
    $('#forceLabelRight').style.top = '50%';
  } else {
    camera.position.set(0, 0.7, 13.2);
    controls.target.set(0, 0, 0);
    $('#forceLabelLeft').style.left = '22px';
    $('#forceLabelLeft').style.top = '50%';
    $('#forceLabelRight').style.right = '22px';
    $('#forceLabelRight').style.top = '50%';
  }
  controls.update();
  updateLabels();
  if (!silent) {
    if (plate) selectPart('plate');
    else selectPart(state.selected === 'plate' ? 'crystal' : state.selected);
  }
}

$('.mode-bar').addEventListener('click', (e) => {
  const btn = e.target.closest('.mode-btn');
  if (btn) setMode(btn.dataset.mode);
});
$$('.view-btn[data-mode]').forEach((btn) => {
  if (btn.dataset.mode === 'reset') return;
  btn.addEventListener('click', () => setMode(btn.dataset.mode));
});
$('.view-btn[data-mode="reset"]').addEventListener('click', () => resetView());
$('#resetBtn').addEventListener('click', resetView);
$('#focusBtn').addEventListener('click', () => {
  const p = partById.get(state.selected) || PARTS[0];
  controls.target.copy(p.anchor);
  camera.position.set(p.anchor.x + 0.2, p.anchor.y + 0.2, state.mode === 'cell' ? 5.2 : 10.2);
  controls.update();
});
function resetView() {
  state.force = 0.55;
  state.axis = 'X';
  document.querySelectorAll('.axis-btn').forEach((b) => b.classList.toggle('is-active', b.dataset.axis === 'X'));
  state.auto = false;
  state.symmetry = false;
  $('#autoToggle').classList.remove('is-on');
  $('#symBtn').classList.remove('is-active');
  $('#symBtn').textContent = '显示反演测试';
  $('#forceSlider').value = '55';
  setMode('lattice', { silent: true });
  selectPart('crystal');
  updateValues();
}

/* --------------------------------------------------------------------------
   Charges / force / inversion ghosts
   -------------------------------------------------------------------------- */

const latticeUnitCorners = () => latticeGroup.userData.unitCorners;
function updateLattice() {
  const f = state.force;
  const sx = 1 - f * 0.018;
  const sy = 1 + f * 0.006;
  const shift = f * 0.075;
  for (const atom of latticeAtoms) {
    const p = atom.base.clone();
    p.x = p.x * sx + (atom.type === 'zn' ? shift : -shift);
    p.y *= sy;
    atom.mesh.position.copy(p);
    if (atom.mesh.userData.halo) {
      atom.mesh.userData.halo.position.copy(p).setZ(0.74);
    }
  }
  for (const charge of latticeCharges) {
    charge.sprite.position.copy(charge.atom.position).add(new THREE.Vector3(0, 0, 0.9));
    charge.sprite.material.opacity = state.charges && state.axis !== 'Z' ? clamp(Math.abs(f) * 0.96, 0, 1) : 0;
    charge.sprite.visible = state.charges && state.axis !== 'Z' && Math.abs(f) > 0.035;
  }
  for (const bond of latticeBonds) {
    updateBond(bond.mesh, bond.a.position, bond.b.position);
  }
  const corners = latticeUnitCorners();
  if (corners) {
    const line = latticeGroup.userData.cellLine;
    const pos = line.geometry.attributes.position;
    for (let i = 0; i < corners.length; i += 1) {
      const b = corners[i];
      pos.setXYZ(i, b.x * sx + shift * 0.15, b.y * sy, b.z);
    }
    pos.setXYZ(corners.length, pos.getX(0), pos.getY(0), pos.getZ(0));
    pos.needsUpdate = true;
  }
}

function updateCell() {
  const f = state.force;
  const sx = 1 - f * 0.045;
  const sy = 1 + f * 0.018;
  const shift = f * 0.16;
  for (const atom of cellAtoms) {
    const p = atom.base.clone();
    p.x = p.x * sx + (atom.type === 'zn' ? shift : -shift);
    p.y *= sy;
    atom.mesh.position.copy(p);
  }
  for (const bond of cellBonds) {
    updateBond(bond, bond.userData.aMesh.position, bond.userData.bMesh.position, 1.0);
  }
  for (const charge of cellCharges) {
    charge.sprite.position.copy(charge.atom.position).add(new THREE.Vector3(0, 0, 0.9));
    charge.sprite.material.opacity = state.charges && state.axis !== 'Z' ? (0.55 + Math.abs(f) * 0.35) : 0;
  }
  const corners = cellLine.userData.corners;
  const pos = cellLine.geometry.attributes.position;
  for (let i = 0; i < corners.length; i += 1) {
    const b = corners[i];
    pos.setXYZ(i, b.x * sx + shift * 0.3, b.y * sy, b.z);
  }
  pos.setXYZ(corners.length, pos.getX(0), pos.getY(0), pos.getZ(0));
  pos.needsUpdate = true;

  cellGhostGroup.visible = state.symmetry;
  if (state.symmetry) {
    // The inversion images remain visible as a mismatch; this is the proof.
    cellGhostGroup.children.forEach((child, idx) => {
      if (idx < CELL_BASE.length) {
        const p = CELL_BASE[idx].pos.clone().multiplyScalar(-1);
        p.x *= sx; p.y *= sy;
        child.position.copy(p);
      }
    });
  }

  if (dipoleArrow) {
    const len = Math.max(0.01, Math.abs(f) * 1.25);
    dipoleArrow.setLength(len, Math.min(0.2, len * 0.25), 0.075);
    dipoleArrow.position.set(0, -0.02, 0.8);
    dipoleArrow.setDirection(new THREE.Vector3(f >= 0 ? 1 : -1, 0, 0));
    dipoleArrow.visible = Math.abs(f) > 0.035;
  }

  // Force arrow direction: positive compression points inward.
  for (const group of [forceLatticeGroup, forceCellGroup]) {
    const arrows = group.children;
    if (arrows.length < 2) continue;
    arrows[0].rotation.y = f >= 0 ? 0 : Math.PI;
    arrows[1].rotation.y = f >= 0 ? 0 : Math.PI;
    arrows[0].position.z = 0.7; arrows[1].position.z = 0.7;
  }
}

/* --------------------------------------------------------------------------
   Labels
   -------------------------------------------------------------------------- */

function updateLabels() {
  const bounds = stage.getBoundingClientRect();
  for (const p of PARTS) {
    const el = p.label;
    el.style.display = 'none';
    el.classList.remove('is-visible');
  }
  const p = partById.get(state.selected);
  if (!p) return;
  const anchor = p.anchor.clone();
  if (state.mode === 'cell' && p.id === 'crystal') anchor.set(0, 2.1, 0.2);
  const projected = anchor.clone().project(camera);
  if (projected.z > 1 || projected.z < -1) return;
  const x = (projected.x * 0.5 + 0.5) * bounds.width;
  const y = (-projected.y * 0.5 + 0.5) * bounds.height;
  const el = p.label;
  el.style.display = 'flex';
  el.style.left = `${clamp(x + 18, 24, bounds.width - 180)}px`;
  el.style.top = `${clamp(y - 26, 38, bounds.height - 80)}px`;
  el.classList.add('is-visible');
  el.classList.add('is-selected');
}

/* --------------------------------------------------------------------------
   Measurement / charts
   -------------------------------------------------------------------------- */

const dom = {
  topStrain: $('#topStrain'), topPolar: $('#topPolar'), topVoltage: $('#topVoltage'),
  systemStatus: $('#systemStatus'), liveVoltage: $('#liveVoltage'), liveStrain: $('#liveStrain'),
  livePolar: $('#livePolar'), liveCharge: $('#liveCharge'), liveNote: $('#liveNote'),
  polarity: $('#polarity'), forceValue: $('#forceValue'), forceSlider: $('#forceSlider'),
  strainMarker: $('#strainMarker'), chartHint: $('#chartHint'), chartPhase: $('#chartPhase'),
  processState: $('#processState'), strainBadge: $('#strainBadge'),
  forceLeft: $('#forceLabelLeft'), forceRight: $('#forceLabelRight'),
  scope: $('#scopeCanvas'), cellCanvas: $('#cellCanvas'),
};

function updateValues() {
  const f = state.force;
  const abs = Math.abs(f);
  const D11 = 2.31e-12;             // C/N, quartz d11
  const EPS_R = 4.5;
  const AREA = 25e-6;               // m²
  const THICK = 0.5e-3;             // m
  const stress = f * 0.83e6;        // Pa, teaching-scale 0.83 MPa
  const dEff = state.axis === 'X' ? D11 : state.axis === 'Y' ? -D11 : 0;
  const D = dEff * stress;          // C/m²
  const q = D * AREA;               // C
  const C = 8.8541878128e-12 * EPS_R * AREA / THICK;
  state.strain = f * 1.6;
  state.polar = D * 1e6;            // µC/m²
  state.charge = q * 1e12;          // pC
  state.voltage = C > 0 ? q / C : 0;
  const status = abs < 0.03 ? 'UNPOLED' : (state.axis === 'Z' ? 'NEUTRAL AXIS' : (f > 0 ? 'COMPRESSION' : 'TENSION'));
  dom.topStrain.textContent = state.strain.toFixed(2);
  dom.topPolar.textContent = Math.abs(state.polar).toFixed(2);
  dom.topVoltage.textContent = Math.abs(state.voltage).toFixed(1);
  dom.systemStatus.textContent = status;
  dom.liveVoltage.textContent = Math.abs(state.voltage).toFixed(1);
  dom.liveStrain.textContent = state.strain.toFixed(2);
  dom.livePolar.textContent = Math.abs(state.polar).toFixed(2);
  dom.liveCharge.textContent = Math.abs(state.charge).toFixed(1);
  dom.polarity.textContent = abs < 0.03 ? 'RELAXED' : (state.axis === 'Z' ? 'NEUTRAL AXIS' : (f > 0 ? 'POSITIVE POLARITY' : 'NEGATIVE POLARITY'));
  dom.forceValue.textContent = `${f >= 0 ? '+' : ''}${Math.round(f * 100)}%`;
  dom.forceSlider.value = String(Math.round(f * 100));
  dom.strainMarker.style.left = `${clamp((f + 1) * 50, 0, 100)}%`;
  dom.chartHint.textContent = `${status} / ${Math.abs(state.strain).toFixed(2)}%`;
  dom.chartPhase.textContent = abs < 0.03 ? 'NO STRESS' : (state.axis === 'Z' ? 'Z AXIS / NO CHARGE' : (f > 0 ? 'COMPRESSION' : 'TENSION'));
  dom.processState.textContent = abs < 0.03 ? 'STANDBY' : (state.axis === 'Z' ? 'ZERO d31/d32/d33' : (f > 0 ? 'COMPRESSIVE' : 'TENSILE'));
  dom.strainBadge.textContent = `STRAIN · ${state.strain >= 0 ? '+' : ''}${state.strain.toFixed(2)}%`;
  dom.forceLeft.innerHTML = f >= 0 ? 'COMPRESSIVE<br><b>压力</b>' : 'TENSILE<br><b>拉力</b>';
  dom.forceRight.innerHTML = f >= 0 ? 'COMPRESSIVE<br><b>压力</b>' : 'TENSILE<br><b>拉力</b>';
  dom.forceLeft.classList.toggle('is-hidden', abs < 0.035);
  dom.forceRight.classList.toggle('is-hidden', abs < 0.035);
  dom.liveNote.textContent = abs < 0.03
    ? '施加应力后才会产生极化'
    : (state.axis === 'Z'
      ? 'Z 光轴：d₃₁=d₃₂=d₃₃=0，正应力不产生电荷'
      : 'Si⁴⁺ / O²⁻ 亚晶格相对位移 → 正负电荷中心分离');
  updateLabels();
}

function fit(canvas) {
  const r = canvas.getBoundingClientRect();
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  const w = Math.max(1, Math.floor(r.width * dpr));
  const h = Math.max(1, Math.floor(r.height * dpr));
  if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; }
  const g = canvas.getContext('2d');
  g.setTransform(dpr, 0, 0, dpr, 0, 0);
  return { g, w: r.width, h: r.height };
}

function drawScope() {
  const { g, w, h } = fit(dom.scope);
  g.clearRect(0, 0, w, h);
  const pad = 8;
  g.strokeStyle = 'rgba(135,170,184,.12)';
  g.lineWidth = 1;
  for (let i = 1; i < 4; i += 1) {
    const y = pad + (h - pad * 2) * i / 4;
    g.beginPath(); g.moveTo(pad, y); g.lineTo(w - pad, y); g.stroke();
  }
  g.strokeStyle = 'rgba(103,217,138,.85)';
  g.lineWidth = 1.3;
  g.beginPath();
  for (let i = 0; i <= 80; i += 1) {
    const t = i / 80;
    const x = pad + t * (w - pad * 2);
    const y = h * 0.52 - Math.sin(t * Math.PI * 2.1) * (h * 0.25);
    if (i === 0) g.moveTo(x, y); else g.lineTo(x, y);
  }
  g.stroke();
  g.strokeStyle = 'rgba(83,215,210,.9)';
  g.beginPath();
  for (let i = 0; i <= 80; i += 1) {
    const t = i / 80;
    const x = pad + t * (w - pad * 2);
    const y = h * 0.52 - Math.sin(t * Math.PI * 2.1 + (state.force >= 0 ? 0 : Math.PI)) * (h * 0.2);
    if (i === 0) g.moveTo(x, y); else g.lineTo(x, y);
  }
  g.stroke();
  const mx = pad + ((state.force + 1) / 2) * (w - pad * 2);
  g.strokeStyle = 'rgba(240,163,107,.65)'; g.setLineDash([3, 3]);
  g.beginPath(); g.moveTo(mx, pad); g.lineTo(mx, h - pad); g.stroke(); g.setLineDash([]);
}

function drawCellDiagram() {
  const { g, w, h } = fit(dom.cellCanvas);
  g.clearRect(0, 0, w, h);
  const cx = w / 2;
  const cy = h / 2 + 2;
  const rx = Math.min(w * 0.27, 48);
  const ry = Math.min(h * 0.38, 35);
  const pts = [];
  for (let i = 0; i < 6; i += 1) {
    const a = -Math.PI / 2 + i * Math.PI / 3;
    pts.push([cx + Math.cos(a) * rx, cy + Math.sin(a) * ry]);
  }
  // Six-membered yellow-red-yellow-red-yellow-red ring.
  g.strokeStyle = 'rgba(83,215,210,.70)';
  g.lineWidth = 1;
  g.beginPath();
  for (let i = 0; i < 6; i += 1) {
    if (i === 0) g.moveTo(pts[i][0], pts[i][1]);
    else g.lineTo(pts[i][0], pts[i][1]);
  }
  g.closePath(); g.stroke();
  g.strokeStyle = 'rgba(150,180,190,.45)';
  g.lineWidth = 1.4;
  for (let i = 0; i < 6; i += 1) {
    const j = (i + 1) % 6;
    g.beginPath(); g.moveTo(pts[i][0], pts[i][1]); g.lineTo(pts[j][0], pts[j][1]); g.stroke();
  }
  for (let i = 0; i < 6; i += 1) {
    const zn = i % 2 === 0;
    g.fillStyle = zn ? '#e9b46f' : '#d83b4d';
    g.beginPath(); g.arc(pts[i][0], pts[i][1], zn ? 6 : 5, 0, Math.PI * 2); g.fill();
    g.fillStyle = zn ? '#2b1808' : '#ffe1e1';
    g.font = 'bold 8px sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillText(zn ? '+' : '−', pts[i][0], pts[i][1] + 0.5);
  }
  g.strokeStyle = 'rgba(83,215,210,.25)'; g.setLineDash([2, 3]);
  g.beginPath(); g.arc(cx, cy, 7, 0, Math.PI * 2); g.stroke(); g.setLineDash([]);
  g.fillStyle = 'rgba(83,215,210,.8)'; g.font = '7px sans-serif'; g.textAlign = 'center';
  g.fillText('P', cx, cy + 2);
}

/* --------------------------------------------------------------------------\n   Picking
   -------------------------------------------------------------------------- */

const raycaster = new THREE.Raycaster();
const pointer = new THREE.Vector2();
const pickMeshes = [];
function markPick(object, part) {
  object.userData.pickPart = part;
  pickMeshes.push(object);
}
for (const mesh of latticeZn) markPick(mesh, 'zn');
for (const mesh of latticeO) markPick(mesh, 'o');
for (const bond of latticeBonds) markPick(bond.mesh, 'bonds');
if (latticeGroup.userData.cellLine) markPick(latticeGroup.userData.cellLine, 'cell');
for (const mesh of cellZn) markPick(mesh, 'zn');
for (const mesh of cellO) markPick(mesh, 'o');
for (const bond of cellBonds) markPick(bond, 'bonds');
for (const obj of forceLatticeGroup.children) obj.traverse((m) => { if (m.isMesh) markPick(m, 'force'); });
for (const obj of forceCellGroup.children) obj.traverse((m) => { if (m.isMesh) markPick(m, 'force'); });
markPick(cellLine, 'cell');
plateGroup.traverse((o) => { if (o.isMesh) markPick(o, 'plate'); });

renderer.domElement.addEventListener('pointerup', (event) => {
  const rect = renderer.domElement.getBoundingClientRect();
  if (event.clientX < rect.left || event.clientX > rect.right || event.clientY < rect.top || event.clientY > rect.bottom) return;
  pointer.x = ((event.clientX - rect.left) / rect.width) * 2 - 1;
  pointer.y = -((event.clientY - rect.top) / rect.height) * 2 + 1;
  raycaster.setFromCamera(pointer, camera);
  const hits = raycaster.intersectObjects(pickMeshes.filter((m) => isVisible(m)), false);
  for (const hit of hits) {
    if (hit.object.userData.pickPart) {
      selectPart(hit.object.userData.pickPart);
      return;
    }
  }
});
function isVisible(obj) {
  let n = obj;
  while (n) { if (!n.visible) return false; n = n.parent; }
  return true;
}

/* --------------------------------------------------------------------------
   Controls
   -------------------------------------------------------------------------- */

dom.forceSlider.addEventListener('input', (e) => {
  state.force = Number(e.target.value) / 100;
  state.auto = false;
  $('#autoToggle').classList.remove('is-on');
  updateValues();
});
$('#autoToggle').addEventListener('click', (e) => {
  state.auto = !state.auto;
  e.currentTarget.classList.toggle('is-on', state.auto);
  updateValues();
});
document.querySelectorAll('.axis-btn').forEach((btn) => {
  btn.addEventListener('click', () => {
    state.axis = btn.dataset.axis;
    document.querySelectorAll('.axis-btn').forEach((b) => b.classList.toggle('is-active', b === btn));
    updateValues();
  });
});
$('#symBtn').addEventListener('click', (e) => {
  if (state.mode !== 'cell') setMode('cell', { silent: true });
  state.symmetry = !state.symmetry;
  e.currentTarget.classList.toggle('is-active', state.symmetry);
  e.currentTarget.textContent = state.symmetry ? '隐藏反演测试' : '显示反演测试';
  $('#symValue').textContent = state.symmetry ? 'GHOSTS VISIBLE' : 'NO INVERSION';
});
$('#legendBtn').addEventListener('click', () => {
  state.charges = !state.charges;
  const t = $('#toast');
  t.textContent = state.charges ? '显示 + / − 束缚电荷' : '隐藏束缚电荷';
  t.classList.add('is-visible');
  clearTimeout($('#legendBtn')._t);
  $('#legendBtn')._t = setTimeout(() => t.classList.remove('is-visible'), 1600);
  updateValues();
});
$('#quartzAxesBtn')?.addEventListener('click', () => { window.open('../quartz-axis/', '_blank'); });
$('#backPlateBtn').addEventListener('click', () => {
  if (state.mode !== 'plate') setMode('plate');
  camera.position.set(0, 0.55, -6.2);
  controls.target.set(0, 0, 0);
  controls.update();
});
$('#snapshotBtn').addEventListener('click', () => {
  renderer.render(scene, camera);
  const a = document.createElement('a');
  a.download = `piezo-${Date.now()}.png`;
  a.href = renderer.domElement.toDataURL('image/png');
  a.click();
});
$('#fullscreenBtn').addEventListener('click', () => {
  if (document.fullscreenElement) document.exitFullscreen();
  else document.documentElement.requestFullscreen?.();
});
window.addEventListener('keydown', (e) => {
  if (e.key === ' ') {
    e.preventDefault();
    state.auto = !state.auto;
    $('#autoToggle').classList.toggle('is-on', state.auto);
  } else if (e.key.toLowerCase() === 'r') resetView();
  else if (e.key.toLowerCase() === 'v') setMode(state.mode === 'cell' ? 'lattice' : 'cell');
  else if (e.key.toLowerCase() === 's') $('#symBtn').click();
});

window.addEventListener('resize', () => {
  const w = stage.clientWidth, h = stage.clientHeight;
  renderer.setSize(w, h);
  camera.aspect = w / h;
  camera.zoom = clamp(w / 1200, 0.7, 1);
  state.baseZoom = camera.zoom;
  camera.updateProjectionMatrix();
});

/* --------------------------------------------------------------------------
   Animation
   -------------------------------------------------------------------------- */

let last = null;
function animate(now) {
  requestAnimationFrame(animate);
  const t = now * 0.001;
  if (last === null) last = t;
  const dt = Math.min(0.05, Math.max(0, t - last));
  last = t;
  state.time += dt;

  if (state.auto) {
    state.force = Math.sin(state.time * 0.72) * 0.88;
    updateValues();
  }

  updateLattice();
  updateCell();
  updatePlate();

  const forceActive = Math.abs(state.force) > 0.035 && (state.mode === 'lattice' ? true : true);
  forceLatticeGroup.visible = state.mode === 'lattice' && forceActive;
  forceCellGroup.visible = state.mode === 'cell' && forceActive;

  // labels screen coordinates every frame
  updateLabels();
  drawScope();
  drawCellDiagram();

  state.selectionPulse += dt;
  controls.update();
  renderer.render(scene, camera);
}

const params = new URLSearchParams(location.search);
if (params.get('force')) state.force = clamp(Number(params.get('force')), -1, 1);
if (params.get('mode') === 'cell') state.mode = 'cell';
if (params.get('mode') === 'lattice') state.mode = 'lattice';
if (params.get('mode') === 'plate') state.mode = 'plate';

if (params.get('sym') === '1') state.symmetry = true;
if (params.get('auto') === '1') state.auto = true;
setMode(state.mode, { silent: true });
selectPart(state.mode === 'plate' ? 'plate' : 'crystal', { silent: true });
if (params.get('back') === '1' && state.mode === 'plate') { camera.position.set(0, 0.55, -6.2); controls.target.set(0, 0, 0); controls.update(); }
if (state.symmetry) { document.querySelector('#symBtn').classList.add('is-active'); document.querySelector('#symBtn').textContent = '隐藏反演测试'; document.querySelector('#symValue').textContent = 'GHOSTS VISIBLE'; document.querySelector('#symCallout').style.display = 'block'; }
updateValues();
updateLabels();
renderer.setSize(stage.clientWidth, stage.clientHeight);
camera.aspect = stage.clientWidth / stage.clientHeight;
camera.zoom = clamp(stage.clientWidth / 1200, 0.7, 1);
state.baseZoom = camera.zoom;
camera.updateProjectionMatrix();
requestAnimationFrame(animate);

window.__piezo = { state, scene, camera, renderer, controls, selectPart, setMode, PARTS, partById };
