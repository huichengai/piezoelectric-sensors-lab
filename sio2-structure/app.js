import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';

const $ = (s) => document.querySelector(s);
const stage = $('#stage');

const state = {
  model: 'single',
  auto: true,
  showSi: true,
  showO: true,
  showBridge: true,
  showBonds: true,
  showTetra: true,
  showLarge: false,
  helixProgress: 0,
  helixAuto: false,
  showProjection: true,
  projBaseAzimuth: 0,
  topAligned: false,
  projSix: false,
  flattening: false,
  flattened3D: false,
};

/* ---------------------------------------------------------------- renderer */
const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 2));
renderer.setSize(stage.clientWidth, stage.clientHeight);
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.15;
stage.appendChild(renderer.domElement);

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x000000);
const camera = new THREE.PerspectiveCamera(36, stage.clientWidth / stage.clientHeight, 0.1, 100);
camera.position.set(3.4, 2.5, 4.8);

const controls = new OrbitControls(camera, renderer.domElement);
controls.target.set(0, 0, 0);
controls.enableDamping = true;
controls.dampingFactor = 0.08;
controls.minDistance = 2.4;
controls.maxDistance = 18;
controls.enablePan = false;
controls.maxPolarAngle = Math.PI * 0.86;

scene.add(new THREE.HemisphereLight(0x8fb9ff, 0x05070d, 1.9));
const key = new THREE.DirectionalLight(0xffffff, 3.0); key.position.set(5, 7, 6); scene.add(key);
const fill = new THREE.DirectionalLight(0x6d9dff, 2.0); fill.position.set(-6, 0, 4); scene.add(fill);
const rim = new THREE.DirectionalLight(0xb7d6ff, 1.4); rim.position.set(0, 3, -6); scene.add(rim);

/* ---------------------------------------------------------------- materials */
const MAT = {
  si: new THREE.MeshStandardMaterial({ color: 0x3d6fd8, roughness: 0.26, metalness: 0.42, emissive: 0x0b1b4a, emissiveIntensity: 0.65 }),
  o: new THREE.MeshStandardMaterial({ color: 0xc84343, roughness: 0.3, metalness: 0.25, emissive: 0x3a0808, emissiveIntensity: 0.55 }),
  bridge: new THREE.MeshStandardMaterial({ color: 0xe6a33c, roughness: 0.3, metalness: 0.3, emissive: 0x3a1d03, emissiveIntensity: 0.55 }),
  bondSi: new THREE.MeshStandardMaterial({ color: 0x4a7fe8, roughness: 0.3, metalness: 0.45, emissive: 0x0c1d4a, emissiveIntensity: 0.35 }),
  bondO: new THREE.MeshStandardMaterial({ color: 0xc94747, roughness: 0.3, metalness: 0.3, emissive: 0x320505, emissiveIntensity: 0.35 }),
  tetraBlue: new THREE.MeshBasicMaterial({ color: 0x6f9fee, transparent: true, opacity: 0.16, side: THREE.DoubleSide, depthWrite: false }),
  tetraGold: new THREE.MeshBasicMaterial({ color: 0xd8ad56, transparent: true, opacity: 0.16, side: THREE.DoubleSide, depthWrite: false }),
  tetraBlueEdge: new THREE.LineBasicMaterial({ color: 0x89b5ff, transparent: true, opacity: 0.72 }),
  tetraNet: new THREE.MeshBasicMaterial({ color: 0x6f9fee, transparent: true, opacity: 0.035, side: THREE.DoubleSide, depthWrite: false }),
  tetraNetEdge: new THREE.LineBasicMaterial({ color: 0x89b5ff, transparent: true, opacity: 0.24 }),
  tetraGoldEdge: new THREE.LineBasicMaterial({ color: 0xf0c96e, transparent: true, opacity: 0.72 }),
  bridgeHalo: new THREE.MeshBasicMaterial({ color: 0xf0b14a, wireframe: true, transparent: true, opacity: 0.24 }),
  largeEdge: new THREE.LineBasicMaterial({ color: 0xffd47b, transparent: true, opacity: 0.75 }),
  largeFace: new THREE.MeshBasicMaterial({ color: 0xffc65c, transparent: true, opacity: 0.07, side: THREE.DoubleSide, depthWrite: false }),
};

/* ---------------------------------------------------------------- helpers */
function sphere(radius, material, pos) {
  const mesh = new THREE.Mesh(new THREE.SphereGeometry(radius, 28, 28), material);
  mesh.position.copy(pos);
  return mesh;
}
function addSi(group, pos, radius = 0.34) {
  const mesh = sphere(radius, MAT.si, pos);
  mesh.userData.kind = 'si';
  group.add(mesh);
  return mesh;
}
function addO(group, pos, radius = 0.22, bridge = false) {
  const mesh = sphere(radius, MAT.o, pos);
  mesh.userData.kind = bridge ? 'bridge' : 'o';
  group.add(mesh);
  return mesh;
}
function bicolorBond(a, b, radius = 0.032, parent) {
  const mid = a.clone().add(b).multiplyScalar(0.5);
  const dir = b.clone().sub(a);
  const len = dir.length() * 0.5;
  const mat = new THREE.CylinderGeometry(radius, radius, len, 9);
  const m1 = new THREE.Mesh(mat, MAT.bondSi);
  m1.userData.kind = 'bond';
  m1.position.copy(a).add(mid).multiplyScalar(0.5);
  m1.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.clone().normalize());
  parent.add(m1);
  const m2 = new THREE.Mesh(mat.clone(), MAT.bondO);
  m2.userData.kind = 'bond';
  m2.position.copy(mid).add(b).multiplyScalar(0.5);
  m2.quaternion.copy(m1.quaternion);
  parent.add(m2);
}
function tetraFaces(verts, material, edgesMaterial, parent) {
  const faces = [[0, 1, 2], [0, 1, 3], [0, 2, 3], [1, 2, 3]];
  const positions = [];
  for (const f of faces) {
    for (const idx of f) positions.push(verts[idx].x, verts[idx].y, verts[idx].z);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.computeVertexNormals();
  const mesh = new THREE.Mesh(geo, material);
  mesh.userData.kind = 'tetra';
  parent.add(mesh);
  addTetraEdges(verts, edgesMaterial, parent);
}
function addTetraEdges(verts, material, parent) {
  const e = [[0, 1], [0, 2], [0, 3], [1, 2], [1, 3], [2, 3]];
  const pos = [];
  for (const [i, j] of e) pos.push(verts[i].x, verts[i].y, verts[i].z, verts[j].x, verts[j].y, verts[j].z);
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  const line = new THREE.LineSegments(geo, material);
  line.userData.kind = 'tetra';
  parent.add(line);
}
const bridgeRingTex = (() => {
  const cv = document.createElement('canvas'); cv.width = 64; cv.height = 64;
  const g = cv.getContext('2d');
  g.strokeStyle = '#f0b14a'; g.lineWidth = 4;
  g.beginPath(); g.arc(32, 32, 24, 0, Math.PI * 2); g.stroke();
  const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
})();
function addBridgeHalo(group, pos, radius) {
  const spr = new THREE.Sprite(new THREE.SpriteMaterial({ map: bridgeRingTex, transparent: true, depthTest: false }));
  spr.position.copy(pos);
  spr.scale.set(radius * 3.7, radius * 3.7, 1);
  spr.userData.kind = 'bridgeHalo';
  group.add(spr);
}

/* ---------------------------------------------------------------- single SiO4 */
const singleGroup = new THREE.Group();
const single = {
  si: new THREE.Group(), o: new THREE.Group(), bonds: new THREE.Group(),
  tetra: new THREE.Group(), bridge: new THREE.Group(), large: new THREE.Group(),
};
Object.values(single).forEach((g) => singleGroup.add(g));
let singleSi;
function buildSingle() {
  const siPos = new THREE.Vector3(0, 0, 0);
  singleSi = addSi(single.si, siPos, 0.36);
  const dirs = [
    new THREE.Vector3(1, 1, 1), new THREE.Vector3(1, -1, -1),
    new THREE.Vector3(-1, 1, -1), new THREE.Vector3(-1, -1, 1),
  ].map((v) => v.normalize().multiplyScalar(1.35));
  const os = dirs.map((d) => addO(single.o, d, 0.23));
  os.forEach((o) => bicolorBond(siPos, o.position, 0.036, single.bonds));
  tetraFaces(dirs, MAT.tetraBlue, MAT.tetraBlueEdge, single.tetra);
}
buildSingle();
scene.add(singleGroup);

/* ---------------------------------------------------------------- double Si2O7 */
const doubleGroup = new THREE.Group();
const dbl = {
  si: new THREE.Group(), o: new THREE.Group(), bonds: new THREE.Group(),
  tetra: new THREE.Group(), bridge: new THREE.Group(), large: new THREE.Group(),
};
Object.values(dbl).forEach((g) => doubleGroup.add(g));
function tetraDirections(si, bridge) {
  const axis = bridge.clone().sub(si).normalize();
  const helper = Math.abs(axis.y) > 0.9 ? new THREE.Vector3(1, 0, 0) : new THREE.Vector3(0, 1, 0);
  const u = new THREE.Vector3().crossVectors(helper, axis).normalize();
  const v = new THREE.Vector3().crossVectors(axis, u).normalize();
  const theta = Math.acos(-1 / 3);
  const dirs = [axis.clone()];
  for (let i = 0; i < 3; i += 1) {
    const phi = (i / 3) * Math.PI * 2;
    dirs.push(axis.clone().multiplyScalar(Math.cos(theta))
      .add(u.clone().multiplyScalar(Math.sin(theta) * Math.cos(phi)))
      .add(v.clone().multiplyScalar(Math.sin(theta) * Math.sin(phi))).normalize());
  }
  return dirs;
}
function buildDouble() {
  const bridgePos = new THREE.Vector3(0, 0, 0);
  const si1 = new THREE.Vector3(-1.05, 0.12, 0);
  const si2 = new THREE.Vector3(1.05, 0.12, 0);
  addSi(dbl.si, si1, 0.33);
  addSi(dbl.si, si2, 0.33);
  const bridge = addO(dbl.o, bridgePos, 0.23, true);
  addBridgeHalo(dbl.bridge, bridgePos, 0.23);
  for (const si of [si1, si2]) {
    const dirs = tetraDirections(si, bridgePos);
    const verts = dirs.map((d) => si.clone().add(d.clone().multiplyScalar(1.02)));
    // first vertex is the shared bridging O
    bicolorBond(si, bridgePos, 0.034, dbl.bonds);
    for (let i = 1; i < 4; i += 1) {
      addO(dbl.o, verts[i], 0.21);
      bicolorBond(si, verts[i], 0.034, dbl.bonds);
    }
    tetraFaces(verts, MAT.tetraGold, MAT.tetraGoldEdge, dbl.tetra);
  }
}
buildDouble();
doubleGroup.visible = false;
scene.add(doubleGroup);

/* ---------------------------------------------------------------- 3D network */
const netGroup = new THREE.Group();
const net = {
  si: new THREE.Group(), o: new THREE.Group(), bonds: new THREE.Group(),
  tetra: new THREE.Group(), bridge: new THREE.Group(), large: new THREE.Group(),
};
Object.values(net).forEach((g) => netGroup.add(g));
function buildNetwork() {
  const basis = [
    [0, 0, 0], [0, .5, .5], [.5, 0, .5], [.5, .5, 0],
    [.25, .25, .25], [.25, .75, .75], [.75, .25, .75], [.75, .75, .25],
  ];
  const S = 1.8;
  const raw = [];
  for (let nx = 0; nx <= 1; nx += 1) {
    for (let ny = 0; ny <= 1; ny += 1) {
      for (let nz = 0; nz <= 1; nz += 1) {
        for (const b of basis) {
          raw.push(new THREE.Vector3((b[0] + nx) * S, (b[1] + ny) * S, (b[2] + nz) * S));
        }
      }
    }
  }
  const center = new THREE.Vector3();
  raw.forEach((p) => center.add(p));
  center.multiplyScalar(1 / raw.length);
  const siPositions = raw.map((p) => p.clone().sub(center));
  const siMeshes = siPositions.map((p) => addSi(net.si, p, 0.18));

  // Oxygen at Si-Si midpoints (idealized corner-sharing SiO4 network).
  const oPositions = [];
  const seen = new Set();
  for (let i = 0; i < siPositions.length; i += 1) {
    const si = siPositions[i];
    const neighbors = [];
    siPositions.forEach((p, j) => {
      if (i === j) return;
      const d = p.distanceTo(si);
      if (d < S * 0.48) neighbors.push({ p, j, d });
    });
    neighbors.sort((a, b) => a.d - b.d);
    for (const n of neighbors.slice(0, 4)) {
      const key = i < n.j ? `${i}|${n.j}` : `${n.j}|${i}`;
      if (seen.has(key)) continue;
      seen.add(key);
      const mid = si.clone().add(n.p).multiplyScalar(0.5);
      oPositions.push(mid);
      bicolorBond(si, mid, 0.022, net.bonds);
      bicolorBond(n.p, mid, 0.022, net.bonds);
    }
  }
  const oMeshes = oPositions.map((p) => {
    const o = addO(net.o, p, 0.13);
    addBridgeHalo(net.bridge, p, 0.13);
    return o;
  });

  // Each Si: four O at tetrahedron vertices; translucent outline.
  siPositions.forEach((si) => {
    const nearest = oPositions
      .map((p) => ({ p, d: p.distanceTo(si) }))
      .sort((a, b) => a.d - b.d)
      .slice(0, 4)
      .map((x) => x.p);
    if (nearest.length === 4) {
      tetraFaces(nearest, MAT.tetraNet, MAT.tetraNetEdge, net.tetra);
    }
  });

  // A large tetrahedron joining four neighbouring Si around the centre.
  let cIdx = 0;
  let best = Infinity;
  siPositions.forEach((p, i) => { if (p.length() < best) { best = p.length(); cIdx = i; } });
  const c = siPositions[cIdx];
  const siNeighbors = siPositions
    .map((p, i) => ({ p, i, d: p.distanceTo(c) }))
    .filter((x) => x.i !== cIdx)
    .sort((a, b) => a.d - b.d)
    .slice(0, 4)
    .map((x) => x.p);
  if (siNeighbors.length === 4) {
    tetraFaces(siNeighbors, MAT.largeFace, MAT.largeEdge, net.large);
  }
}
buildNetwork();
netGroup.visible = false;
scene.add(netGroup);

/* ---------------------------------------------------------------- helix chain */
const helixGroup = new THREE.Group();
helixGroup.visible = false;
scene.add(helixGroup);
const topHexGroup = new THREE.Group();
topHexGroup.visible = false;
helixGroup.add(topHexGroup);
const helixStages = {
  solo: new THREE.Group(),
  chain: new THREE.Group(),
  helix: new THREE.Group(),
};
const sideChainGroup = new THREE.Group();
helixStages.helix.add(sideChainGroup);
Object.values(helixStages).forEach((g) => helixGroup.add(g));

let projectionSource = null;
const BASE_DIRS = [
  new THREE.Vector3(0, 1, 0),
  new THREE.Vector3(0.942, -0.333, 0),
  new THREE.Vector3(-0.471, -0.333, 0.816),
  new THREE.Vector3(-0.471, -0.333, -0.816),
];
function addHelixTetra(parent, center, angle = 0, scale = 0.78, faceMat = MAT.tetraBlue) {
  const siPos = center.clone();
  addSi(parent, siPos, 0.20);
  const verts = BASE_DIRS.map((d) => d.clone().applyAxisAngle(new THREE.Vector3(0, 1, 0), angle).multiplyScalar(scale).add(siPos));
  verts.forEach((p) => addO(parent, p, 0.115));
  verts.forEach((p) => bicolorBond(siPos, p, 0.020, parent));
  tetraFaces(verts, faceMat, MAT.tetraBlueEdge, parent);
  return { siPos, verts };
}
function addSharedO(parent, a, b) {
  const p = a.clone().add(b).multiplyScalar(0.5);
  addO(parent, p, 0.12, true);
  addBridgeHalo(parent, p, 0.12);
  bicolorBond(a, p, 0.018, parent);
  bicolorBond(b, p, 0.018, parent);
}
(() => {
  addHelixTetra(helixStages.solo, new THREE.Vector3(0, 0, 0), 0, 0.90, MAT.tetraBlue);

  const chainCenters = [
    new THREE.Vector3(-1.15, -0.35, 0.2),
    new THREE.Vector3(0, 0.10, 0),
    new THREE.Vector3(1.15, 0.55, -0.2),
  ];
  chainCenters.forEach((c, i) => addHelixTetra(helixStages.chain, c, i * 0.55, 0.75, MAT.tetraBlue));
  addSharedO(helixStages.chain, chainCenters[0], chainCenters[1]);
  addSharedO(helixStages.chain, chainCenters[1], chainCenters[2]);

  const n = 7;
  const helixCenters = [];
  const centralTets = [];
  for (let i = 0; i < n; i += 1) {
    const a = i * Math.PI * 2 / 3;
    const p = new THREE.Vector3(Math.cos(a) * 0.72, -1.8 + i * 0.60, Math.sin(a) * 0.72);
    helixCenters.push(p);
    const tet = addHelixTetra(helixStages.helix, p, a, 0.48, MAT.tetraNet);
    centralTets.push(tet);
    if (i === 3) projectionSource = tet;
  }
  for (let i = 0; i < n - 1; i += 1) addSharedO(helixStages.helix, helixCenters[i], helixCenters[i + 1]);
  // Two adjacent helical fragments. Dashed orange links indicate shared O
  // between neighbouring chains of the framework.
  const centralO = centralTets.flatMap((t) => t.verts);
  const interChainMat = new THREE.LineDashedMaterial({
    color: 0xe6a33c, dashSize: 0.06, gapSize: 0.06, transparent: true, opacity: 0.65,
  });
  for (const side of [-1, 1]) {
    for (let i = 0; i < 3; i += 1) {
      const a = i * Math.PI * 2 / 3 + side * 0.38;
      const p = new THREE.Vector3(
        side * 1.55 + Math.cos(a) * 0.33,
        -1.55 + i * 0.74,
        Math.sin(a) * 0.33
      );
      const tet = addHelixTetra(sideChainGroup, p, a, 0.36, MAT.tetraNet);
      let best = null;
      let bestD = Infinity;
      for (const o of centralO) {
        const d = o.distanceTo(tet.verts[0]);
        if (d < bestD) { bestD = d; best = o; }
      }
      if (best) {
        const geo = new THREE.BufferGeometry().setFromPoints([tet.siPos, best]);
        const line = new THREE.Line(geo, interChainMat);
        line.computeLineDistances();
        line.userData.kind = 'bond';
        sideChainGroup.add(line);
      }
    }
  }
  const helixPath = new THREE.Line(
    new THREE.BufferGeometry().setFromPoints(helixCenters),
    new THREE.LineBasicMaterial({ color: 0x59d8df, transparent: true, opacity: 0.55 }),
  );
  helixPath.userData.kind = 'tetra';
  helixStages.helix.add(helixPath);

  const cAxis = new THREE.ArrowHelper(new THREE.Vector3(0, 1, 0), new THREE.Vector3(0, -2.35, 0), 4.85, 0x6f9fee, 0.18, 0.10);
  helixGroup.add(cAxis);
  helixGroup.userData.cAxis = cAxis;
  const cLabel = new THREE.Sprite(new THREE.SpriteMaterial({
    map: (() => {
      const cv = document.createElement('canvas'); cv.width = 128; cv.height = 128;
      const g = cv.getContext('2d'); g.fillStyle = '#dceaff'; g.font = '600 68px sans-serif';
      g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('c', 64, 68);
      return new THREE.CanvasTexture(cv);
    })(),
    transparent: true, depthTest: false,
  }));
  cLabel.position.set(0.18, 2.72, 0);
  cLabel.scale.set(0.45, 0.45, 1);
  helixGroup.add(cLabel);
  helixGroup.userData.cLabel = cLabel;
})();

/* ---------------------------------------------------------------- orthographic projection layer */
const projScene = new THREE.Scene();
const orthoCam = new THREE.OrthographicCamera(-2.5, 2.5, 2.5, -2.5, 0.1, 50);
orthoCam.position.set(0, 9, 0);
orthoCam.up.set(0, 0, -1);
orthoCam.lookAt(0, 0, 0);
projScene.add(new THREE.HemisphereLight(0xffffff, 0xdfe9f2, 2.2));
const projKey = new THREE.DirectionalLight(0xffffff, 2.0); projKey.position.set(3, 8, 4); projScene.add(projKey);
const proj6Group = new THREE.Group();
projScene.add(proj6Group);

const PROJ_COLORS = [0x45e01c, 0xf22fc9];
(() => {
  const R = 1.28;
  const pts = [];
  for (let i = 0; i < 6; i += 1) {
    const a = -Math.PI / 2 + i * Math.PI / 3;
    pts.push(new THREE.Vector3(Math.cos(a) * R, 0, Math.sin(a) * R));
  }
  pts.forEach((p, i) => {
    const mat = new THREE.MeshStandardMaterial({ color: PROJ_COLORS[i % 2], roughness: 0.32, metalness: 0.25, emissive: PROJ_COLORS[i % 2], emissiveIntensity: 0.08 });
    const atom = new THREE.Mesh(new THREE.SphereGeometry(0.16, 28, 28), mat);
    atom.position.copy(p);
    proj6Group.add(atom);
  });
  const edgePos = [];
  for (let i = 0; i < 6; i += 1) {
    const a = pts[i], b = pts[(i + 1) % 6];
    edgePos.push(a.x, a.y, a.z, b.x, b.y, b.z);
  }
  const edgeGeo = new THREE.BufferGeometry();
  edgeGeo.setAttribute('position', new THREE.Float32BufferAttribute(edgePos, 3));
  const edges = new THREE.LineSegments(edgeGeo, new THREE.LineDashedMaterial({ color: 0x2e5d8a, dashSize: 0.10, gapSize: 0.08, transparent: true, opacity: 0.7 }));
  edges.computeLineDistances();
  proj6Group.add(edges);
  // axes x/y (in plane x/z)
  const xGeo = new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(-1.85, 0, 0), new THREE.Vector3(1.95, 0, 0)]);
  const yGeo = new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(0, 0, -1.85), new THREE.Vector3(0, 0, 1.95)]);
  proj6Group.add(new THREE.Line(xGeo, new THREE.LineDashedMaterial({ color: 0x4d6d8e, dashSize: 0.10, gapSize: 0.09 })));
  proj6Group.add(new THREE.Line(yGeo, new THREE.LineDashedMaterial({ color: 0x4d6d8e, dashSize: 0.10, gapSize: 0.09 })));
  const dot = new THREE.Mesh(new THREE.SphereGeometry(0.045, 14, 14), new THREE.MeshBasicMaterial({ color: 0x1b6c9e }));
  proj6Group.add(dot);
})();
/* a flat hexagon shown only in the “top align” state */
(() => {
  const R = 1.28;
  const pts = [];
  for (let i = 0; i < 6; i += 1) {
    const a = -Math.PI / 2 + i * Math.PI / 3;
    pts.push(new THREE.Vector3(Math.cos(a) * R, 0, Math.sin(a) * R));
  }
  pts.forEach((p, i) => {
    const mat = new THREE.MeshStandardMaterial({ color: PROJ_COLORS[i % 2], roughness: 0.32, metalness: 0.22, emissive: PROJ_COLORS[i % 2], emissiveIntensity: 0.08 });
    const atom = new THREE.Mesh(new THREE.SphereGeometry(0.17, 28, 28), mat);
    atom.position.copy(p);
    topHexGroup.add(atom);
  });
  const pos = [];
  for (let i = 0; i < 6; i += 1) {
    const a = pts[i], b = pts[(i + 1) % 6];
    pos.push(a.x, a.y, a.z, b.x, b.y, b.z);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  const edges = new THREE.LineSegments(geo, new THREE.LineDashedMaterial({ color: 0x2e5d8a, dashSize: 0.10, gapSize: 0.08, transparent: true, opacity: 0.7 }));
  edges.computeLineDistances();
  topHexGroup.add(edges);
})();
/* nine-point (a) diagram — 3 Si + 6 O before merging */
const NINE_POINTS = [
  [-0.82, -1.38, 'g'], [0.58, -1.35, 'm'], [-1.18, -0.96, 'g'],
  [-1.66, -0.02, 'm'], [1.30, -0.20, 'g'], [1.30, 0.28, 'g'],
  [-1.18, 1.02, 'g'], [-0.64, 1.34, 'g'], [0.58, 1.34, 'm'],
];
const NINE_EDGES = [[0,1],[0,2],[2,3],[3,6],[6,7],[7,8],[8,5],[5,4],[4,1]];
function buildNine(parent, radius, withAxes) {
  const pts = NINE_POINTS.map(([x, z, c]) => {
    const p = new THREE.Vector3(x, 0, -z);
    const color = c === 'm' ? 0xf22fc9 : 0x45e01c;
    const mat = new THREE.MeshStandardMaterial({ color, roughness: 0.3, metalness: 0.22, emissive: color, emissiveIntensity: 0.06 });
    const atom = new THREE.Mesh(new THREE.SphereGeometry(radius, 24, 24), mat);
    atom.position.copy(p);
    parent.add(atom);
    return p;
  });
  const pos = [];
  for (const [a, b] of NINE_EDGES) {
    pos.push(pts[a].x, 0, pts[a].z, pts[b].x, 0, pts[b].z);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  const edges = new THREE.LineSegments(geo, new THREE.LineDashedMaterial({ color: 0x2e5d8a, dashSize: 0.08, gapSize: 0.07, transparent: true, opacity: 0.65 }));
  edges.computeLineDistances();
  parent.add(edges);
  if (withAxes) {
    parent.add(new THREE.Line(
      new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(-2.0, 0, 0), new THREE.Vector3(2.1, 0, 0)]),
      new THREE.LineBasicMaterial({ color: 0x315e88, transparent: true, opacity: 0.45 })
    ));
    parent.add(new THREE.Line(
      new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(0, 0, -1.9), new THREE.Vector3(0, 0, 2.0)]),
      new THREE.LineBasicMaterial({ color: 0x315e88, transparent: true, opacity: 0.45 })
    ));
  }
}
const proj9Group = new THREE.Group();
projScene.add(proj9Group);
buildNine(proj9Group, 0.15, true);
proj6Group.visible = false;
const hexOutlineGroup = new THREE.Group();
hexOutlineGroup.visible = false;
helixGroup.add(hexOutlineGroup);
(() => {
  const pts = [];
  for (let i = 0; i < 6; i += 1) {
    const a = -Math.PI / 2 + i * Math.PI / 3;
    pts.push(new THREE.Vector3(Math.cos(a) * 1.28, 0.015, Math.sin(a) * 1.28));
  }
  const line = new THREE.LineLoop(
    new THREE.BufferGeometry().setFromPoints(pts),
    new THREE.LineBasicMaterial({ color: 0x5fe0e8, transparent: true, opacity: 0.9 })
  );
  hexOutlineGroup.add(line);
  const inner = new THREE.LineLoop(
    new THREE.BufferGeometry().setFromPoints(pts.map((p) => p.clone().multiplyScalar(1.08))),
    new THREE.LineBasicMaterial({ color: 0x5fe0e8, transparent: true, opacity: 0.25 })
  );
  hexOutlineGroup.add(inner);
})();
const top9Group = new THREE.Group();
helixGroup.add(top9Group);
top9Group.visible = false;
buildNine(top9Group, 0.17, false);
function drawProjection() {
  const cv = document.getElementById('projectionCanvas');
  if (!cv) return;
  const dpr = Math.min(devicePixelRatio || 1, 2);
  const w = 290, h = 238;
  if (cv.width !== w * dpr || cv.height !== h * dpr) { cv.width = w * dpr; cv.height = h * dpr; }
  const g = cv.getContext('2d');
  g.setTransform(dpr, 0, 0, dpr, 0, 0);
  g.clearRect(0, 0, w, h);
  const cx = w / 2 + 6, cy = h / 2 + 4, R = 73;
  // axes
  g.strokeStyle = 'rgba(69,100,148,.55)'; g.lineWidth = 1; g.setLineDash([4, 4]);
  g.beginPath(); g.moveTo(30, cy); g.lineTo(255, cy); g.stroke();
  g.beginPath(); g.moveTo(cx, 208); g.lineTo(cx, 22); g.stroke();
  g.setLineDash([]);
  g.fillStyle = '#5b7494'; g.font = 'italic 11px serif'; g.textAlign = 'center';
  g.fillText('x', 262, cy - 5); g.fillText('y', cx + 9, 16);
  // dashed hexagon
  const pts = [];
  for (let i = 0; i < 6; i += 1) {
    const a = -Math.PI / 2 + i * Math.PI / 3;
    pts.push([cx + Math.cos(a) * R, cy + Math.sin(a) * R]);
  }
  g.strokeStyle = 'rgba(42,79,136,.72)'; g.lineWidth = 1.4; g.setLineDash([5, 4]);
  g.beginPath();
  pts.forEach((p, i) => (i ? g.lineTo(p[0], p[1]) : g.moveTo(p[0], p[1])));
  g.closePath(); g.stroke(); g.setLineDash([]);
  // atoms alternating magenta / green
  pts.forEach((p, i) => {
    const magenta = i % 2 === 1;
    g.beginPath(); g.arc(p[0], p[1], 7, 0, Math.PI * 2);
    g.fillStyle = magenta ? '#f42fd0' : '#47e520'; g.fill();
    g.strokeStyle = 'rgba(255,255,255,.8)'; g.lineWidth = 1; g.stroke();
    g.fillStyle = '#0b1220'; g.font = 'bold 10px sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillText(magenta ? '+' : '−', p[0], p[1] + 0.5);
  });
  // centre
  g.strokeStyle = 'rgba(42,79,136,.35)'; g.setLineDash([2, 3]);
  for (const p of pts) { g.beginPath(); g.moveTo(cx, cy); g.lineTo(p[0], p[1]); g.stroke(); }
  g.setLineDash([]);
  g.fillStyle = '#44658f'; g.font = '8px sans-serif'; g.textAlign = 'left';
  g.fillText('xoy 平面', 12, 222);
}
drawProjection();
/* ---------------------------------------------------------------- visibility */
const groups = {
  single: singleGroup,
  double: doubleGroup,
  network: netGroup,
  helix: helixGroup,
};
const groupParts = { single, double: dbl, network: net };
const info = {
  single: {
    title: '单硅氧四面体', text: '一个 Si⁴⁺ 位于四面体中心，四个 O²⁻ 位于四个顶点。Si—O 键长约 1.61 Å，O—Si—O 键角约 109.47°。',
    formula: 'SiO₄⁴⁻', coord: 'Si: 4 / O: 1', bridge: '0', dim: '0D',
  },
  double: {
    title: '双四面体', text: '两个 SiO₄ 四面体共用一个桥氧，形成 Si₂O₇⁶⁻ 单元。中心共享 O 同时与两个 Si 成键，其余 6 个 O 为端氧。',
    formula: 'Si₂O₇⁶⁻', coord: 'Si: 4 / O: 1 或 2', bridge: '1', dim: '0D',
  },
  network: {
    title: '三维网状结构', text: '每个 SiO₄ 四面体通过四个角顶与相邻四面体共用 O，形成三维网络。每个 O 都是桥氧，每个 Si 仍为四配位；整体化学式为 SiO₂。',
    formula: 'SiO₂', coord: 'Si: 4 / O: 2', bridge: '全部', dim: '3D',
  },
  helix: {
    title: '沿 c 轴的 3₁ 螺旋（架状结构的局部）', text: '一个 SiO₄ 四面体先与相邻四面体共顶，三个共顶后沿 c 轴按 3₁ 螺旋延伸；沿 c 方向投影到 xoy 平面时，等效为六边形排列。',
    formula: '架状结构局部', coord: 'Si: 4 / O: 2', bridge: '链上共享', dim: '1D → 2D 投影',
  },
};

function updateVisibility() {
  const isHelix = state.model === 'helix';
  const p = groupParts[state.model] || null;
  if (!isHelix && p) {
    p.si.visible = state.showSi;
    p.o.visible = state.showO;
    p.bridge.visible = state.showO && state.showBridge;
    p.bonds.visible = state.showBonds;
    p.tetra.visible = state.showTetra;
    p.large.visible = state.showLarge && state.model === 'network';
  }
  groups.single.visible = state.model === 'single';
  groups.double.visible = state.model === 'double';
  groups.network.visible = state.model === 'network';
  groups.helix.visible = isHelix;
  helixGroup.visible = isHelix;

  if (isHelix) {
    const hp = state.helixProgress;
    helixStages.solo.visible = !state.flattened3D && !state.topAligned && hp < 0.24;
    helixStages.chain.visible = !state.flattened3D && !state.topAligned && hp >= 0.18 && hp < 0.50;
    helixStages.helix.visible = state.flattened3D || (!state.topAligned && hp >= 0.44);
    topHexGroup.visible = !state.flattened3D && state.topAligned && state.projSix;
    top9Group.visible = !state.flattened3D && state.topAligned && !state.projSix;
    hexOutlineGroup.visible = state.flattened3D;
    sideChainGroup.visible = !state.topAligned && !state.flattened3D;
    if (helixGroup.userData.cAxis) helixGroup.userData.cAxis.visible = !state.topAligned;
    if (helixGroup.userData.cLabel) helixGroup.userData.cLabel.visible = !state.topAligned;
    if (state.topAligned && !state.flattened3D) { helixStages.solo.visible = false; helixStages.chain.visible = false; }
    helixGroup.traverse((obj) => {
      const k = obj.userData.kind;
      if (k === 'si') obj.visible = state.showSi;
      else if (k === 'o') obj.visible = state.showO;
      else if (k === 'bridge' || k === 'bridgeHalo') obj.visible = state.showO && state.showBridge;
      else if (k === 'bond') obj.visible = state.showBonds;
      else if (k === 'tetra') obj.visible = state.showTetra;
    });
    const proj = document.getElementById('projectionPanel');
    proj.classList.toggle('is-visible', state.showProjection && hp >= 0.70);
    const stageName = hp < 0.18 ? '1 · 单四面体' : hp < 0.44 ? '2 · 三个共顶' : hp < 0.70 ? '3 · 沿 c 螺旋' : '4 · xoy 投影';
    $('#helixStage').textContent = stageName;
    $('#helixValue').textContent = `${Math.round(hp * 100)}%`;
    $('#helixSlider').value = String(Math.round(hp * 100));
  } else {
    const proj = document.getElementById('projectionPanel');
    proj.classList.remove('is-visible');
  }

  const noBridge = state.model === 'single';
  $('#bridgeRow').classList.toggle('is-disabled', noBridge);
  $('#largeRow').classList.toggle('is-disabled', state.model !== 'network');
  $('#helixBlock').classList.toggle('is-visible', isHelix);
  const i = info[state.model];
  $('#infoName').textContent = i.title;
  $('#infoText').textContent = i.text;
  $('#infoFormula').textContent = i.formula;
  $('#infoCoord').textContent = i.coord;
  $('#infoBridge').textContent = i.bridge;
  $('#infoDim').textContent = i.dim;
  $('#modelTitle').innerHTML = `${i.title} <small>${i.formula}</small>`;
  document.querySelectorAll('.model-btn').forEach((b) => b.classList.toggle('is-active', b.dataset.model === state.model));
}

function setModel(model) {
  state.model = model;
  const cam = {
    single: { p: [3.4, 2.5, 4.8], t: [0, 0, 0] },
    double: { p: [4.2, 2.7, 5.8], t: [0, 0.1, 0] },
    network: { p: [6.4, 4.8, 8.6], t: [0, 0, 0] },
    helix: { p: [4.8, 3.0, 7.2], t: [0, 0, 0] },
  }[model];
  state.topAligned = false;
  state.projSix = false;
  state.flattening = false;
  state.flattened3D = false;
  helixGroup.scale.y = 1;
  document.getElementById('projectionNote').innerHTML = '教材局部选取<br><b>3 Si + 6 O</b><small>不是全部 O</small>';
  camera.up.set(0, 1, 0);
  camera.position.set(...cam.p);
  controls.target.set(...cam.t);
  controls.update();
  if (model === 'helix') state.projBaseAzimuth = controls.getAzimuthalAngle();
  updateVisibility();
}

controls.addEventListener('start', () => {
  if (state.topAligned && !state.flattening) { state.topAligned = false; state.flattened3D = false; state.projSix = false; helixGroup.scale.y = 1; updateVisibility(); }
});
document.querySelectorAll('.model-btn').forEach((btn) => {
  btn.addEventListener('click', () => setModel(btn.dataset.model));
});
const bindToggle = (id, key) => {
  const el = document.getElementById(id);
  el.addEventListener('change', () => {
    state[key] = el.checked;
    updateVisibility();
  });
};
bindToggle('showSi', 'showSi');
bindToggle('showO', 'showO');
bindToggle('showBridge', 'showBridge');
bindToggle('showBonds', 'showBonds');
bindToggle('showTetra', 'showTetra');
bindToggle('showLarge', 'showLarge');
$('#showProjection').addEventListener('change', (e) => { state.showProjection = e.target.checked; updateVisibility(); });
$('#helixSlider').addEventListener('input', (e) => {
  state.helixProgress = Number(e.target.value) / 100;
  state.helixAuto = false;
  $('#helixPlay').textContent = '播放';
  updateVisibility();
});
$('#helixPlay').addEventListener('click', () => {
  state.helixAuto = !state.helixAuto;
  if (state.helixAuto && state.helixProgress >= 0.995) state.helixProgress = 0;
  $('#helixPlay').textContent = state.helixAuto ? '暂停' : '播放';
});
$('#topAlignBtn').addEventListener('click', () => alignToC());
$('#flattenBtn').addEventListener('click', () => flattenDemo());
$('#helixReset').addEventListener('click', () => {
  state.helixAuto = false;
  state.helixProgress = 0;
  $('#helixPlay').textContent = '播放';
  updateVisibility();
});
$('#autoRotate').addEventListener('change', (e) => { state.auto = e.target.checked; });
$('#resetBtn').addEventListener('click', () => setModel(state.model));
$('#snapshotBtn').addEventListener('click', () => {
  renderer.render(scene, camera);
  const a = document.createElement('a');
  a.download = `sio2-${state.model}-${Date.now()}.png`;
  a.href = renderer.domElement.toDataURL('image/png');
  a.click();
});

function projectionSplit() {
  return state.model === 'helix' && state.helixProgress >= 0.70 && state.showProjection;
}

function drawLinkLine(leftW, rightW, h) {
  const cv = document.getElementById('linkCanvas');
  if (!cv) return;
  const dpr = Math.min(devicePixelRatio || 1, 2);
  if (cv.width !== Math.floor(cv.clientWidth * dpr) || cv.height !== Math.floor(cv.clientHeight * dpr)) {
    cv.width = Math.floor(cv.clientWidth * dpr);
    cv.height = Math.floor(cv.clientHeight * dpr);
  }
  const g = cv.getContext('2d');
  g.setTransform(dpr, 0, 0, dpr, 0, 0);
  g.clearRect(0, 0, cv.clientWidth, cv.clientHeight);
  if (!projectionSource) return;
  const p = state.topAligned ? new THREE.Vector3(0, 0, 0) : projectionSource.siPos.clone();
  if (!state.topAligned) helixStages.helix.localToWorld(p);
  p.project(camera);
  const sx = (p.x * 0.5 + 0.5) * leftW;
  const sy = (-p.y * 0.5 + 0.5) * h;
  const tx = leftW + rightW / 2;
  const ty = h / 2;
  g.save();
  g.setLineDash([7, 7]);
  g.strokeStyle = 'rgba(46,148,179,.85)';
  g.lineWidth = 1.2;
  g.beginPath();
  g.moveTo(sx, sy);
  g.lineTo(tx, ty);
  g.stroke();
  g.setLineDash([]);
  g.fillStyle = 'rgba(46,148,179,.85)';
  g.beginPath(); g.arc(sx, sy, 3.2, 0, Math.PI * 2); g.fill();
  g.strokeStyle = 'rgba(46,148,179,.8)';
  g.beginPath(); g.arc(tx, ty, 5.5, 0, Math.PI * 2); g.stroke();
  g.fillStyle = 'rgba(46,110,140,.7)';
  g.font = '8px sans-serif'; g.textAlign = 'center';
  g.fillText('沿 c 投影', (sx + tx) / 2, sy - 7);
  g.restore();
}

function renderFrame() {
  const w = stage.clientWidth;
  const h = stage.clientHeight;
  const split = projectionSplit();
  const rightW = split ? Math.min(360, Math.max(280, w * 0.36)) : 0;
  const leftW = Math.max(1, w - rightW);

  const side = document.getElementById('projectionSide');
  const link = document.getElementById('linkCanvas');
  side.classList.toggle('is-visible', split);
  link.classList.toggle('is-visible', split);
  side.style.width = `${rightW}px`;
  link.style.width = `${w}px`;

  camera.aspect = leftW / h;
  camera.updateProjectionMatrix();

  renderer.autoClear = false;
  renderer.setScissorTest(false);
  renderer.setViewport(0, 0, w, h);
  renderer.setClearColor(0x05070d, 1);
  renderer.clear();

  renderer.setScissorTest(true);
  renderer.setViewport(0, 0, leftW, h);
  renderer.setScissor(0, 0, leftW, h);
  renderer.setClearColor(0x05070d, 1);
  renderer.clear();
  renderer.render(scene, camera);

  if (split) {
    const aspect = rightW / h;
    const halfH = 4.2;
    orthoCam.left = -halfH * aspect;
    orthoCam.right = halfH * aspect;
    orthoCam.top = halfH;
    orthoCam.bottom = -halfH;
    orthoCam.updateProjectionMatrix();
    proj9Group.visible = !state.projSix;
    proj6Group.visible = state.projSix;
    const activeProj = state.projSix ? proj6Group : proj9Group;
    activeProj.rotation.y = state.topAligned ? 0 : (controls.getAzimuthalAngle() - state.projBaseAzimuth) * 0.8;
    renderer.setViewport(leftW, 0, rightW, h);
    renderer.setScissor(leftW, 0, rightW, h);
    renderer.setClearColor(0xf5f9fc, 1);
    renderer.clear();
    renderer.render(projScene, orthoCam);
    drawLinkLine(leftW, rightW, h);
  }
  renderer.setScissorTest(false);
}
function alignToC(setAligned = true) {
  return new Promise((resolve) => {
  const startPos = camera.position.clone();
  const startUp = camera.up.clone();
  const endPos = new THREE.Vector3(0, 9.5, 0.001);
  const endUp = new THREE.Vector3(0, 0, -1);
  const t0 = performance.now();
  controls.enabled = false;
  const step = (now) => {
    const k = Math.min(1, (now - t0) / 1100);
    const e = 1 - Math.pow(1 - k, 3);
    camera.position.lerpVectors(startPos, endPos, e);
    camera.up.lerpVectors(startUp, endUp, e).normalize();
    controls.target.set(0, 0, 0);
    camera.lookAt(controls.target);
    if (k < 1) requestAnimationFrame(step);
    else {
      controls.enabled = true;
      controls.target.set(0, 0, 0);
      controls.update();
      if (setAligned) { state.topAligned = true; helixGroup.rotation.y = 0; updateVisibility(); }
      resolve();
    }
  };
  requestAnimationFrame(step);
  });
}
function tweenScaleY(target, duration) {
  return new Promise((resolve) => {
    const start = helixGroup.scale.y;
    const t0 = performance.now();
    const step = (now) => {
      const k = Math.min(1, (now - t0) / duration);
      const e = 1 - Math.pow(1 - k, 3);
      helixGroup.scale.y = start + (target - start) * e;
      if (k < 1) requestAnimationFrame(step);
      else resolve();
    };
    requestAnimationFrame(step);
  });
}

async function flattenDemo() {
  if (state.flattening) return;
  state.flattening = true;
  if (state.model !== 'helix') setModel('helix');
  state.helixProgress = 1;
  state.projSix = false;
  state.topAligned = false;
  state.flattened3D = false;
  helixGroup.scale.y = 1;
  updateVisibility();
  controls.enabled = false;
  document.getElementById('helixStage').textContent = '1 · 相机对准 c 轴';
  await new Promise((r) => setTimeout(r, 260));
  await alignToC(false);
  document.getElementById('helixStage').textContent = '2 · 压扁 3D → 9 点';
  await tweenScaleY(0.03, 2200);
  state.topAligned = true;
  state.flattened3D = true;
  state.projSix = false;
  helixGroup.rotation.y = 0;
  updateVisibility();
  document.getElementById('helixStage').textContent = '(a) 9 点 · 定格';
  await new Promise((r) => setTimeout(r, 2200));
  document.getElementById('helixStage').textContent = '合并 Si—O 对 → 6 点';
  document.getElementById('projectionNote').innerHTML = '合并 Si—O 对<br><b>6 点六边形</b><small>局部基元</small>';
  state.projSix = true;
  updateVisibility();
  topHexGroup.scale.set(0.8, 0.8, 0.8);
  proj6Group.scale.set(0.8, 0.8, 0.8);
  await new Promise((r) => setTimeout(r, 900));
  topHexGroup.scale.set(1, 1, 1);
  proj6Group.scale.set(1, 1, 1);
  document.getElementById('helixStage').textContent = '(b) 6 点六边形';
  state.flattening = false;
  controls.enabled = true;
}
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
  if (state.auto && !state.topAligned) {
    groups[state.model].rotation.y += dt * 0.32;
  }
  if (state.helixAuto && state.model === 'helix') {
    state.helixProgress += dt / 7;
    if (state.helixProgress >= 1) { state.helixProgress = 1; state.helixAuto = false; document.querySelector('#helixPlay').textContent = '播放'; }
    updateVisibility();
  }
  controls.update();
  renderFrame();
}

const params = new URLSearchParams(location.search);
if (['single', 'double', 'network', 'helix'].includes(params.get('model'))) state.model = params.get('model');
if (params.get('auto') === '0') state.auto = false;
if (params.get('hp') !== null) state.helixProgress = Math.max(0, Math.min(1, Number(params.get('hp')) / 100));
setModel(state.model);
requestAnimationFrame(animate);
window.__sio2 = { state, scene, camera, renderer, setModel, groups };
