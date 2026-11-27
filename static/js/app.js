// PROYECTSWORD - Tablero de Control 3D (Estilo IKARIAM & RTS Mediterráneo)
// Relieves Esculpidos No Hegemónicos, Mar Mediterráneo Realista con Arrecifes,
// Gran Faro de Alejandría con Haz Sutil No Invasivo y Frijolitos Tiernos

// --- SISTEMA DE AUDIO PROCEDURAL (WEB AUDIO API) ---
class GameAudio {
  constructor() {
    this.ctx = null;
    this.muted = false;
  }
  init() {
    if (!this.ctx) {
      const AudioContext = window.AudioContext || window.webkitAudioContext;
      this.ctx = new AudioContext();
    }
  }
  playClick() {
    if (this.muted) return;
    this.init();
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(440, this.ctx.currentTime);
    osc.frequency.exponentialRampToValueAtTime(140, this.ctx.currentTime + 0.08);
    gain.gain.setValueAtTime(0.15, this.ctx.currentTime);
    gain.gain.linearRampToValueAtTime(0.01, this.ctx.currentTime + 0.08);
    osc.connect(gain);
    gain.connect(this.ctx.destination);
    osc.start();
    osc.stop(this.ctx.currentTime + 0.08);
  }
  playCoin() {
    if (this.muted) return;
    this.init();
    const now = this.ctx.currentTime;
    [987.77, 1318.51].forEach((freq, idx) => {
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, now + idx * 0.07);
      gain.gain.setValueAtTime(0.18, now + idx * 0.07);
      gain.gain.exponentialRampToValueAtTime(0.001, now + idx * 0.07 + 0.25);
      osc.connect(gain);
      gain.connect(this.ctx.destination);
      osc.start(now + idx * 0.07);
      osc.stop(now + idx * 0.07 + 0.25);
    });
  }
  playSuccessCheck() {
    if (this.muted) return;
    this.init();
    const now = this.ctx.currentTime;
    [587.33, 880.0, 1174.66].forEach((freq, idx) => {
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, now + idx * 0.08);
      gain.gain.setValueAtTime(0.14, now + idx * 0.08);
      gain.gain.exponentialRampToValueAtTime(0.001, now + idx * 0.08 + 0.3);
      osc.connect(gain);
      gain.connect(this.ctx.destination);
      osc.start(now + idx * 0.08);
      osc.stop(now + idx * 0.08 + 0.3);
    });
  }
  playError() {
    if (this.muted) return;
    this.init();
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(260, now);
    osc.frequency.linearRampToValueAtTime(90, now + 0.25);
    gain.gain.setValueAtTime(0.2, now);
    gain.gain.linearRampToValueAtTime(0.01, now + 0.25);
    osc.connect(gain);
    gain.connect(this.ctx.destination);
    osc.start();
    osc.stop(now + 0.25);
  }
  playFanfare() {
    if (this.muted) return;
    this.init();
    const now = this.ctx.currentTime;
    [523.25, 659.25, 783.99, 1046.50].forEach((freq, idx) => {
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, now + idx * 0.09);
      gain.gain.setValueAtTime(0.15, now + idx * 0.09);
      gain.gain.exponentialRampToValueAtTime(0.001, now + idx * 0.09 + 0.35);
      osc.connect(gain);
      gain.connect(this.ctx.destination);
      osc.start(now + idx * 0.09);
      osc.stop(now + idx * 0.09 + 0.35);
    });
  }
}

const audio = new GameAudio();

// --- ESTADO GLOBAL CLIENTE ---
let worldState = null;
let selectedProject = "FARO_AI";
const agentsMap = {}; // id -> { mesh, targetPos, basePos, state, animTime, bubbleEl, projectId }
const islandsMap = {}; // projectId -> { center: {x, y, z}, meshGroup }
let scene, camera, renderer, controls, raycaster, mouse;
let selectionRing;
const floatingClouds = [];
const sailingShips = [];
const dynamicCoastFoams = [];
let seaMesh = null;
let pharosBeaconBeams = null;
let pharosOracleCore = null;
let crystalMesh = null;
let oddsPrismMesh = null;
let flashLight = null;

// --- COMPONENTES INTERACTIVOS (edificios clave con metadatos en userData) ---
let hoveredComponent = null;   // THREE.Object3D bajo el cursor
let hoveredAgentId = null;     // id del frijolito bajo el cursor
let selectedComponent = null;  // THREE.Object3D seleccionado (se muestra en el Códice)
const glowCache = new Map();   // material -> color emissive original
const GLOW_COLOR = new THREE.Color(0xffd27a);

function tagComponent(obj, meta) {
  Object.assign(obj.userData, meta, { interactive: true });
  return obj;
}

// Control de cámara cinemática RTS (zoom suave y paneo)
let targetCameraPos = new THREE.Vector3(0, 42, 48);
let targetLookAt = new THREE.Vector3(0, 2, 0);
let isTransitioningCamera = false;
let currentZoomed = false;

// Coordenadas del archipiélago mediterráneo alrededor del Gran Faro Central
const ISLAND_COORDS = {
  "FARO_AI": { x: 0, z: 0 },
  "DAVYMAT": { x: -16, z: -9 },
  "CHATBOTDAVYMAT": { x: -16, z: -9 }, // alias de compatibilidad
  "FONDOVECINOSDELAMESA": { x: 16, z: -9 },
  "ECOMMERCE": { x: -17, z: 12 },
  "STAND": { x: 17, z: 12 },
  "APUESTASDEPORTIVAS": { x: 0, z: -20 },
  "CRECIMIENTO_PERSONAL": { x: 0, z: 20 }
};

// --- CONFIGURACIÓN THREE.JS ---
function initScene() {
  const container = document.getElementById('canvas-container');
  scene = new THREE.Scene();
  scene.background = new THREE.Color(0x7dc6ed); // Cielo azul mediterráneo
  scene.fog = new THREE.FogExp2(0x8ecae6, 0.0065);

  const aspect = window.innerWidth / window.innerHeight;
  camera = new THREE.PerspectiveCamera(40, aspect, 0.1, 1000);
  camera.position.set(0, 42, 48);

  renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false });
  renderer.setSize(window.innerWidth, window.innerHeight);
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  container.appendChild(renderer.domElement);

  // Controles RTS estilo Ikariam
  controls = new THREE.OrbitControls(camera, renderer.domElement);
  controls.enableDamping = true;
  controls.dampingFactor = 0.08;
  controls.maxPolarAngle = Math.PI / 2.12;
  controls.minDistance = 6;
  controls.maxDistance = 88;
  controls.target.set(0, 2, 0);

  // Iluminación cálida de sol mediterráneo
  const ambientLight = new THREE.AmbientLight(0xf2f8ff, 0.74);
  scene.add(ambientLight);

  const sunLight = new THREE.DirectionalLight(0xfff7e6, 0.98);
  sunLight.position.set(42, 55, 30);
  sunLight.castShadow = true;
  sunLight.shadow.mapSize.width = 2048;
  sunLight.shadow.mapSize.height = 2048;
  sunLight.shadow.camera.near = 0.5;
  sunLight.shadow.camera.far = 190;
  const d = 52;
  sunLight.shadow.camera.left = -d;
  sunLight.shadow.camera.right = d;
  sunLight.shadow.camera.top = d;
  sunLight.shadow.camera.bottom = -d;
  scene.add(sunLight);

  const hemiLight = new THREE.HemisphereLight(0x7dc6ed, 0x164e63, 0.46);
  scene.add(hemiLight);

  // Anillo de Selección Dorado
  const ringGeo = new THREE.RingGeometry(1.3, 1.55, 32);
  ringGeo.rotateX(-Math.PI / 2);
  const ringMat = new THREE.MeshBasicMaterial({ color: 0xffd700, side: THREE.DoubleSide });
  selectionRing = new THREE.Mesh(ringGeo, ringMat);
  selectionRing.position.set(0, -100, 0);
  scene.add(selectionRing);

  raycaster = new THREE.Raycaster();
  mouse = new THREE.Vector2();

  buildEnhancedMediterraneanSea();
  buildEnvironmentSky();
  buildAllSculptedIslands();
  buildSailingBoats();

  window.addEventListener('resize', onWindowResize);
  window.addEventListener('pointerdown', onPointerDown);
  window.addEventListener('pointermove', onPointerMove);
}

// --- MAR MEDITERRÁNEO REALISTA CON ONDULACIÓN Y BRILLO SOLAR ---
function buildEnhancedMediterraneanSea() {
  const seaGeo = new THREE.PlaneGeometry(420, 420, 80, 80);
  seaGeo.rotateX(-Math.PI / 2);

  const seaMat = new THREE.MeshStandardMaterial({
    color: 0x095c7b,
    roughness: 0.14,
    metalness: 0.32,
    transparent: true,
    opacity: 0.90,
    flatShading: true
  });

  seaMesh = new THREE.Mesh(seaGeo, seaMat);
  seaMesh.position.y = 0.16;
  seaMesh.receiveShadow = true;
  scene.add(seaMesh);
}

function buildEnvironmentSky() {
  for (let i = 0; i < 14; i++) {
    const x = (Math.random() - 0.5) * 160;
    const y = 16 + Math.random() * 16;
    const z = (Math.random() - 0.5) * 140;
    createFloatingCloud(x, y, z, 1.2 + Math.random() * 0.9);
  }
}

function createFloatingCloud(x, y, z, scale = 1) {
  const cloud = new THREE.Group();
  const mat = new THREE.MeshLambertMaterial({ color: 0xffffff, flatShading: true, transparent: true, opacity: 0.85 });
  const numPuffs = 4;
  for (let i = 0; i < numPuffs; i++) {
    const puff = new THREE.Mesh(new THREE.DodecahedronGeometry(1.4 * scale, 1), mat);
    puff.position.set((i - 1.5) * 1.3 * scale, Math.sin(i) * 0.35 * scale, (i % 2) * 0.45 * scale);
    cloud.add(puff);
  }
  cloud.position.set(x, y, z);
  cloud.userData = { speed: 0.003 + Math.random() * 0.004, startX: x };
  floatingClouds.push(cloud);
  scene.add(cloud);
}

// --- SISTEMA DE RELIEVES ESCULPIDOS IKARIAM (NO-HEGEMÓNICO & SIN TRIÁNGULOS DEGENERADOS) ---

// Helper: Generador de forma costera curva personalizada (Curved Island Slab)
function createOrganicIslandBase(config) {
  const {
    radiusX, radiusZ,
    baseHeight = 0.65,
    cliffHeight = 0.85,
    shapeFn = (a) => 1.0,
    segments = 36
  } = config;

  const group = new THREE.Group();

  // 1. ARRECIFE DE AGUAS TURQUESAS COSTERO
  const shallowShape = new THREE.Shape();
  for (let s = 0; s <= segments; s++) {
    const a = (s / segments) * Math.PI * 2;
    const r = (radiusX * 1.25) * shapeFn(a);
    const x = Math.cos(a) * r;
    const y = Math.sin(a) * r * (radiusZ / radiusX);
    if (s === 0) shallowShape.moveTo(x, y);
    else shallowShape.lineTo(x, y);
  }
  const shallowGeo = new THREE.ShapeGeometry(shallowShape);
  shallowGeo.rotateX(-Math.PI / 2);
  const shallowMat = new THREE.MeshBasicMaterial({
    color: 0x14b8a6,
    transparent: true,
    opacity: 0.45,
    side: THREE.DoubleSide
  });
  const shallowMesh = new THREE.Mesh(shallowGeo, shallowMat);
  shallowMesh.position.y = 0.17;
  group.add(shallowMesh);

  // 2. PLAYA DE ARENA Y COSTA
  const beachShape = new THREE.Shape();
  for (let s = 0; s <= segments; s++) {
    const a = (s / segments) * Math.PI * 2;
    const r = (radiusX * 1.06) * shapeFn(a);
    const x = Math.cos(a) * r;
    const y = Math.sin(a) * r * (radiusZ / radiusX);
    if (s === 0) beachShape.moveTo(x, y);
    else beachShape.lineTo(x, y);
  }
  const beachGeo = new THREE.ExtrudeGeometry(beachShape, {
    depth: 0.35,
    bevelEnabled: true,
    bevelSegments: 2,
    steps: 1,
    bevelSize: 0.25,
    bevelThickness: 0.15
  });
  beachGeo.rotateX(-Math.PI / 2);
  const beachMat = new THREE.MeshLambertMaterial({ color: 0xdfc17b, flatShading: true });
  const beachMesh = new THREE.Mesh(beachGeo, beachMat);
  beachMesh.position.y = 0.22;
  beachMesh.receiveShadow = true;
  group.add(beachMesh);

  // 3. CUERPO DE TIERRA Y ACANTILADOS DE PIEDRA CALIZA
  const landShape = new THREE.Shape();
  for (let s = 0; s <= segments; s++) {
    const a = (s / segments) * Math.PI * 2;
    const r = (radiusX * 0.94) * shapeFn(a);
    const x = Math.cos(a) * r;
    const y = Math.sin(a) * r * (radiusZ / radiusX);
    if (s === 0) landShape.moveTo(x, y);
    else landShape.lineTo(x, y);
  }
  const landGeo = new THREE.ExtrudeGeometry(landShape, {
    depth: cliffHeight,
    bevelEnabled: true,
    bevelSegments: 2,
    steps: 1,
    bevelSize: 0.35,
    bevelThickness: 0.25
  });
  landGeo.rotateX(-Math.PI / 2);
  const landMat = new THREE.MeshLambertMaterial({ color: 0x5e8538, flatShading: true });
  const landMesh = new THREE.Mesh(landGeo, landMat);
  landMesh.position.y = baseHeight;
  landMesh.receiveShadow = true;
  landMesh.castShadow = true;
  group.add(landMesh);

  // Acantilado de roca caliza alrededor de la base
  const rockCliffMat = new THREE.MeshLambertMaterial({ color: 0x9c8b78, flatShading: true });
  const cliffMesh = new THREE.Mesh(landGeo, rockCliffMat);
  cliffMesh.scale.set(0.98, 0.9, 0.98);
  cliffMesh.position.y = baseHeight - 0.25;
  group.add(cliffMesh);

  // 4. ESPUMA HOJALERA DINÁMICA
  const coastFoam = shallowMesh.clone();
  coastFoam.material = new THREE.MeshBasicMaterial({
    color: 0xf0fdfa,
    transparent: true,
    opacity: 0.36,
    side: THREE.DoubleSide
  });
  coastFoam.position.y = 0.21;
  coastFoam.scale.set(0.92, 0.92, 0.92);
  group.add(coastFoam);
  dynamicCoastFoams.push(coastFoam);

  return group;
}

// Helper: Terraza elevada de piedra de la polis (Acropolis / Agora pad)
function createElevatedTerrace(x, y, z, rx, rz, height = 0.8, color = 0x628e3b, retainingColor = 0xbab09e) {
  const terrace = new THREE.Group();

  // Muro de contención de piedra
  const wallShape = new THREE.Shape();
  const segs = 28;
  for (let s = 0; s <= segs; s++) {
    const a = (s / segs) * Math.PI * 2;
    const px = Math.cos(a) * rx;
    const py = Math.sin(a) * rz;
    if (s === 0) wallShape.moveTo(px, py);
    else wallShape.lineTo(px, py);
  }

  const wallGeo = new THREE.ExtrudeGeometry(wallShape, {
    depth: height,
    bevelEnabled: true,
    bevelSegments: 2,
    bevelSize: 0.18,
    bevelThickness: 0.15
  });
  wallGeo.rotateX(-Math.PI / 2);

  const wallMesh = new THREE.Mesh(wallGeo, new THREE.MeshLambertMaterial({ color: retainingColor, flatShading: true }));
  wallMesh.position.y = y;
  wallMesh.castShadow = true;
  wallMesh.receiveShadow = true;
  terrace.add(wallMesh);

  // Suelo superior de hierba / plaza
  const topMesh = new THREE.Mesh(wallGeo, new THREE.MeshLambertMaterial({ color: color, flatShading: true }));
  topMesh.scale.set(0.96, 0.15, 0.96);
  topMesh.position.y = y + height - 0.05;
  terrace.add(topMesh);

  terrace.position.set(x, 0, z);
  return terrace;
}

// Helper: Colina natural o cerro esculpido (Hill / Ridge)
function createSculptedHill(x, y, z, rx, ry, rz, color = 0x547932) {
  const hill = new THREE.Group();
  const hillGeo = new THREE.DodecahedronGeometry(rx, 2);
  hillGeo.scale(1.0, ry / rx, rz / rx);
  const hillMat = new THREE.MeshLambertMaterial({ color: color, flatShading: true });
  const mesh = new THREE.Mesh(hillGeo, hillMat);
  mesh.position.set(x, y, z);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  hill.add(mesh);
  return hill;
}

// Helper: Escalera de piedra monumental entre terrazas
function createStoneStairs(x, y, z, width = 1.4, steps = 5, totalH = 0.8, rotY = 0) {
  const stairs = new THREE.Group();
  const stoneMat = new THREE.MeshLambertMaterial({ color: 0xd9d2c5 });
  const stepH = totalH / steps;
  const stepD = 0.35;

  for (let s = 0; s < steps; s++) {
    const step = new THREE.Mesh(
      new THREE.BoxGeometry(width, stepH, stepD * (steps - s)),
      stoneMat
    );
    step.position.set(0, y + (s * stepH) + stepH / 2, -(s * stepD * 0.5));
    step.castShadow = true;
    stairs.add(step);
  }

  stairs.position.set(x, 0, z);
  stairs.rotation.y = rotY;
  return stairs;
}

// Helper: Muelle de madera integrado en la costa
function createHarborPier(x, z, length = 3.6, rotY = 0) {
  const dockGroup = new THREE.Group();
  const pier = new THREE.Mesh(
    new THREE.BoxGeometry(1.3, 0.16, length),
    new THREE.MeshLambertMaterial({ color: 0x785338 })
  );
  pier.position.set(0, 0.32, length / 2);
  pier.castShadow = true;
  dockGroup.add(pier);

  [-0.55, 0.55].forEach(px => {
    [length * 0.25, length * 0.6, length * 0.95].forEach(pz => {
      const post = new THREE.Mesh(
        new THREE.CylinderGeometry(0.07, 0.07, 0.75, 6),
        new THREE.MeshLambertMaterial({ color: 0x543a25 })
      );
      post.position.set(px, 0.26, pz);
      dockGroup.add(post);
    });
  });

  dockGroup.position.set(x, 0, z);
  dockGroup.rotation.y = rotY;
  return dockGroup;
}

// --- ELEMENTOS ARQUITECTÓNICOS CLÁSICOS (IKARIAM RTS) ---
function createGreekColumn(x, y, z, height = 2.2, radius = 0.22, color = 0xf5f3ee) {
  const colGroup = new THREE.Group();
  const mat = new THREE.MeshLambertMaterial({ color: color });

  const base = new THREE.Mesh(new THREE.BoxGeometry(radius * 2.5, 0.16, radius * 2.5), mat);
  base.position.y = 0.08;
  colGroup.add(base);

  const shaft = new THREE.Mesh(new THREE.CylinderGeometry(radius * 0.86, radius, height, 12), mat);
  shaft.position.y = height / 2 + 0.16;
  shaft.castShadow = true;
  colGroup.add(shaft);

  const cap = new THREE.Mesh(new THREE.BoxGeometry(radius * 2.6, 0.18, radius * 2.6), mat);
  cap.position.y = height + 0.25;
  colGroup.add(cap);

  colGroup.position.set(x, y, z);
  return colGroup;
}

function createPedimentRoof(width, depth, height, roofColor = 0xb85428, stoneColor = 0xf5f3ee) {
  const roofGroup = new THREE.Group();

  const cornice = new THREE.Mesh(
    new THREE.BoxGeometry(width * 1.05, 0.24, depth * 1.05),
    new THREE.MeshLambertMaterial({ color: stoneColor })
  );
  cornice.position.y = 0.12;
  roofGroup.add(cornice);

  const shape = new THREE.Shape();
  shape.moveTo(-width / 2, 0);
  shape.lineTo(width / 2, 0);
  shape.lineTo(0, height);
  shape.closePath();

  const pedGeo = new THREE.ExtrudeGeometry(shape, { depth: depth, bevelEnabled: false });
  pedGeo.center();

  const pedMesh = new THREE.Mesh(pedGeo, new THREE.MeshLambertMaterial({ color: roofColor }));
  pedMesh.position.y = height / 2 + 0.24;
  pedMesh.castShadow = true;
  roofGroup.add(pedMesh);

  return roofGroup;
}

function createOliveTree(x, z, scale = 1, y = 0.8) {
  const tree = new THREE.Group();
  const trunkGeo = new THREE.CylinderGeometry(0.12 * scale, 0.24 * scale, 1.2 * scale, 7);
  const trunkMat = new THREE.MeshLambertMaterial({ color: 0x735538 });
  const trunk = new THREE.Mesh(trunkGeo, trunkMat);
  trunk.position.y = 0.6 * scale;
  trunk.rotation.z = (Math.random() - 0.5) * 0.2;
  trunk.castShadow = true;
  tree.add(trunk);

  const folMat = new THREE.MeshLambertMaterial({ color: 0x6a8747, flatShading: true });
  [-0.3, 0.3].forEach((ox, i) => {
    const fol = new THREE.Mesh(new THREE.DodecahedronGeometry((0.75 + i * 0.15) * scale, 1), folMat);
    fol.position.set(ox * scale, (1.4 + i * 0.2) * scale, (i % 2 === 0 ? 0.2 : -0.2) * scale);
    fol.castShadow = true;
    tree.add(fol);
  });

  tree.position.set(x, y, z);
  return tree;
}

function createCypressTree(x, z, scale = 1, y = 0.8) {
  const tree = new THREE.Group();
  const trunk = new THREE.Mesh(
    new THREE.CylinderGeometry(0.08 * scale, 0.12 * scale, 0.8 * scale, 6),
    new THREE.MeshLambertMaterial({ color: 0x4a3728 })
  );
  trunk.position.y = 0.4 * scale;
  tree.add(trunk);

  const foliage = new THREE.Mesh(
    new THREE.ConeGeometry(0.48 * scale, 2.6 * scale, 8),
    new THREE.MeshLambertMaterial({ color: 0x244b2a, flatShading: true })
  );
  foliage.position.y = 1.8 * scale;
  foliage.castShadow = true;
  tree.add(foliage);

  tree.position.set(x, y, z);
  return tree;
}

function createAmphora(x, y, z, scale = 1) {
  const amphora = new THREE.Group();
  const body = new THREE.Mesh(
    new THREE.SphereGeometry(0.24 * scale, 12, 12),
    new THREE.MeshLambertMaterial({ color: 0xb85d38 })
  );
  body.scale.set(1, 1.4, 1);
  amphora.add(body);

  const neck = new THREE.Mesh(
    new THREE.CylinderGeometry(0.1 * scale, 0.14 * scale, 0.3 * scale, 8),
    new THREE.MeshLambertMaterial({ color: 0x9c4826 })
  );
  neck.position.y = 0.38 * scale;
  amphora.add(neck);

  amphora.position.set(x, y + 0.3 * scale, z);
  return amphora;
}

function createWoodScaffolding(x, y, z, w = 2.2, h = 2.4, d = 1.2) {
  const scaf = new THREE.Group();
  const woodMat = new THREE.MeshLambertMaterial({ color: 0x8b5a2b });

  [-w/2, w/2].forEach(px => {
    [-d/2, d/2].forEach(pz => {
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, h, 6), woodMat);
      pole.position.set(px, h / 2, pz);
      scaf.add(pole);
    });
  });

  [h * 0.45, h * 0.9].forEach(py => {
    const plank = new THREE.Mesh(new THREE.BoxGeometry(w * 1.1, 0.06, d * 0.9), woodMat);
    plank.position.y = py;
    scaf.add(plank);
  });

  scaf.position.set(x, y, z);
  return scaf;
}

function createIkariamWoodCrane(x, y, z, scale = 1) {
  const crane = new THREE.Group();
  const woodMat = new THREE.MeshLambertMaterial({ color: 0x784421 });

  const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.12 * scale, 0.16 * scale, 3.2 * scale, 6), woodMat);
  mast.position.y = 1.6 * scale;
  crane.add(mast);

  const arm = new THREE.Mesh(new THREE.CylinderGeometry(0.09 * scale, 0.09 * scale, 2.6 * scale, 6), woodMat);
  arm.position.set(0.7 * scale, 2.4 * scale, 0);
  arm.rotation.z = -Math.PI / 4;
  crane.add(arm);

  const brace = new THREE.Mesh(new THREE.CylinderGeometry(0.07 * scale, 0.07 * scale, 1.8 * scale, 6), woodMat);
  brace.position.set(0.4 * scale, 1.8 * scale, 0);
  brace.rotation.z = -Math.PI / 3;
  crane.add(brace);

  const rope = new THREE.Mesh(
    new THREE.CylinderGeometry(0.02 * scale, 0.02 * scale, 1.2 * scale, 4),
    new THREE.MeshBasicMaterial({ color: 0xd1b89d })
  );
  rope.position.set(1.5 * scale, 2.0 * scale, 0);
  crane.add(rope);

  const stoneBlock = new THREE.Mesh(
    new THREE.BoxGeometry(0.6 * scale, 0.45 * scale, 0.45 * scale),
    new THREE.MeshLambertMaterial({ color: 0xd4cbbf })
  );
  stoneBlock.position.set(1.5 * scale, 1.2 * scale, 0);
  stoneBlock.castShadow = true;
  crane.add(stoneBlock);

  crane.position.set(x, y, z);
  return crane;
}

function createGreekShip(x, y, z, scale = 1) {
  const ship = new THREE.Group();

  const hullGeo = new THREE.CylinderGeometry(0.4 * scale, 0.55 * scale, 3.2 * scale, 8);
  hullGeo.rotateX(Math.PI / 2);
  hullGeo.scale(1, 0.65, 1);
  const hullMat = new THREE.MeshLambertMaterial({ color: 0x663f23 });
  const hull = new THREE.Mesh(hullGeo, hullMat);
  hull.position.y = 0.25 * scale;
  hull.castShadow = true;
  ship.add(hull);

  const prow = new THREE.Mesh(
    new THREE.ConeGeometry(0.35 * scale, 0.9 * scale, 6),
    hullMat
  );
  prow.rotation.x = -Math.PI / 3;
  prow.position.set(0, 0.4 * scale, 1.6 * scale);
  ship.add(prow);

  const mast = new THREE.Mesh(
    new THREE.CylinderGeometry(0.06 * scale, 0.08 * scale, 2.4 * scale, 6),
    new THREE.MeshLambertMaterial({ color: 0x543217 })
  );
  mast.position.set(0, 1.35 * scale, 0.1 * scale);
  ship.add(mast);

  const sail = new THREE.Mesh(
    new THREE.BoxGeometry(0.04 * scale, 1.5 * scale, 1.6 * scale),
    new THREE.MeshLambertMaterial({ color: 0xfdfbf7 })
  );
  sail.position.set(0, 1.5 * scale, 0.1 * scale);
  sail.rotation.y = Math.PI / 8;
  sail.castShadow = true;
  ship.add(sail);

  const stripe = new THREE.Mesh(
    new THREE.BoxGeometry(0.05 * scale, 0.25 * scale, 1.62 * scale),
    new THREE.MeshLambertMaterial({ color: 0xb91c1c })
  );
  stripe.position.set(0, 1.5 * scale, 0.1 * scale);
  stripe.rotation.y = Math.PI / 8;
  ship.add(stripe);

  ship.position.set(x, y, z);
  return ship;
}

// --- CREACIÓN DEL PERSONAJE TIPO FALL GUYS ("FRIJOLITO TIERNO" - VERSIÓN HELÉNICA) ---
function createTenderGreekBean(name, mainColorHex, roleType = 'citizen') {
  const beanGroup = new THREE.Group();

  const bodyGeo = new THREE.CylinderGeometry(0.62, 0.62, 1.15, 24);
  const sphereCapTop = new THREE.SphereGeometry(0.62, 24, 16, 0, Math.PI * 2, 0, Math.PI / 2);
  const sphereCapBot = new THREE.SphereGeometry(0.62, 24, 16, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2);
  const bodyMat = new THREE.MeshLambertMaterial({ color: mainColorHex, flatShading: false });

  const cylinder = new THREE.Mesh(bodyGeo, bodyMat);
  cylinder.castShadow = true;
  const topCap = new THREE.Mesh(sphereCapTop, bodyMat);
  topCap.position.y = 0.57;
  topCap.castShadow = true;
  const botCap = new THREE.Mesh(sphereCapBot, bodyMat);
  botCap.position.y = -0.57;
  botCap.castShadow = true;

  const fullBody = new THREE.Group();
  fullBody.add(cylinder);
  fullBody.add(topCap);
  fullBody.add(botCap);
  fullBody.position.y = 1.18;
  beanGroup.add(fullBody);

  const visorGeo = new THREE.SphereGeometry(0.46, 16, 16, 0, Math.PI, 0, Math.PI);
  visorGeo.scale(0.85, 0.68, 0.42);
  const visorMat = new THREE.MeshLambertMaterial({ color: 0xf8fafc });
  const visor = new THREE.Mesh(visorGeo, visorMat);
  visor.position.set(0, 1.28, 0.46);
  visor.rotation.x = Math.PI / 2;
  beanGroup.add(visor);

  const eyeGeo = new THREE.CylinderGeometry(0.042, 0.042, 0.12, 12);
  const eyeMat = new THREE.MeshBasicMaterial({ color: 0x1e293b });
  const eyeLeft = new THREE.Mesh(eyeGeo, eyeMat);
  eyeLeft.position.set(-0.13, 1.32, 0.63);
  eyeLeft.rotation.x = Math.PI / 2;
  beanGroup.add(eyeLeft);

  const eyeRight = eyeLeft.clone();
  eyeRight.position.set(0.13, 1.32, 0.63);
  beanGroup.add(eyeRight);

  const blushMat = new THREE.MeshBasicMaterial({ color: 0xfca5a5, transparent: true, opacity: 0.6 });
  const blushL = new THREE.Mesh(new THREE.SphereGeometry(0.06, 8, 8), blushMat);
  blushL.position.set(-0.25, 1.22, 0.55);
  blushL.scale.set(1.2, 0.8, 0.5);
  beanGroup.add(blushL);
  const blushR = blushL.clone();
  blushR.position.x = 0.25;
  beanGroup.add(blushR);

  const armGeo = new THREE.SphereGeometry(0.18, 12, 12);
  armGeo.scale(1, 1.5, 1);
  const armLeft = new THREE.Mesh(armGeo, bodyMat);
  armLeft.position.set(-0.74, 1.1, 0);
  beanGroup.add(armLeft);

  const armRight = new THREE.Mesh(armGeo, bodyMat);
  armRight.position.set(0.74, 1.1, 0);
  beanGroup.add(armRight);

  const footGeo = new THREE.SphereGeometry(0.22, 12, 12);
  footGeo.scale(1, 0.65, 1.35);
  const footMat = new THREE.MeshLambertMaterial({ color: 0xecd9c6 });
  const footLeft = new THREE.Mesh(footGeo, footMat);
  footLeft.position.set(-0.32, 0.22, 0.05);
  beanGroup.add(footLeft);

  const footRight = new THREE.Mesh(footGeo, footMat);
  footRight.position.set(0.32, 0.22, 0.05);
  beanGroup.add(footRight);

  if (roleType === 'oracle' || roleType === 'wizard') {
    const laurelTorus = new THREE.Mesh(
      new THREE.TorusGeometry(0.55, 0.06, 8, 24),
      new THREE.MeshStandardMaterial({ color: 0xfacc15, metalness: 0.8, roughness: 0.3 })
    );
    laurelTorus.rotateX(Math.PI / 2);
    laurelTorus.position.set(0, 1.76, 0);
    beanGroup.add(laurelTorus);

    const sash = new THREE.Mesh(
      new THREE.TorusGeometry(0.66, 0.08, 6, 20),
      new THREE.MeshLambertMaterial({ color: 0x4f46e5 })
    );
    sash.rotateX(Math.PI / 3);
    sash.rotateY(Math.PI / 4);
    sash.position.set(0, 1.15, 0);
    beanGroup.add(sash);
  } else if (roleType === 'treasurer') {
    const headband = new THREE.Mesh(
      new THREE.TorusGeometry(0.64, 0.06, 6, 20),
      new THREE.MeshLambertMaterial({ color: 0x059669 })
    );
    headband.rotateX(Math.PI / 2);
    headband.position.set(0, 1.74, 0);
    beanGroup.add(headband);

    const scroll = new THREE.Mesh(
      new THREE.CylinderGeometry(0.1, 0.1, 0.5, 8),
      new THREE.MeshLambertMaterial({ color: 0xfef3c7 })
    );
    scroll.rotateZ(Math.PI / 3);
    scroll.position.set(0.68, 0.95, 0.2);
    beanGroup.add(scroll);
  } else if (roleType === 'merchant') {
    const hat = new THREE.Mesh(
      new THREE.ConeGeometry(0.75, 0.28, 16),
      new THREE.MeshLambertMaterial({ color: 0xd97706 })
    );
    hat.position.set(0, 1.85, 0);
    beanGroup.add(hat);
  } else if (roleType === 'herald') {
    const band = new THREE.Mesh(
      new THREE.TorusGeometry(0.64, 0.08, 8, 20),
      new THREE.MeshLambertMaterial({ color: 0x0284c7 })
    );
    band.rotateX(Math.PI / 2);
    band.position.set(0, 1.74, 0);
    beanGroup.add(band);
  } else if (roleType === 'astronomer') {
    const glassGeo = new THREE.BoxGeometry(0.68, 0.12, 0.2);
    const glassMat = new THREE.MeshStandardMaterial({ color: 0xa855f7, emissive: 0x581c87, roughness: 0.2 });
    const glasses = new THREE.Mesh(glassGeo, glassMat);
    glasses.position.set(0, 1.34, 0.58);
    beanGroup.add(glasses);
  } else if (roleType === 'athlete') {
    const ribbon = new THREE.Mesh(
      new THREE.TorusGeometry(0.65, 0.09, 8, 24),
      new THREE.MeshLambertMaterial({ color: 0xdc2626 })
    );
    ribbon.rotateX(Math.PI / 2);
    ribbon.position.set(0, 1.74, 0);
    beanGroup.add(ribbon);
  }

  beanGroup.userData = {
    name: name,
    fullBody: fullBody,
    armLeft: armLeft,
    armRight: armRight,
    isCharacter: true
  };

  return beanGroup;
}

// --- CONSTRUCCIÓN DE TODAS LAS ISLAS CON RELIEVE ESCULPIDO REALISTA IKARIAM ---
function buildAllSculptedIslands() {
  // ==========================================
  // 0. CENTRO: EL GRAN FARO DE ALEJANDRÍA (NÚCLEO IA)
  // Peñón rocoso escarpado con sillería y terraza en la cumbre
  // ==========================================
  const pos0 = ISLAND_COORDS["FARO_AI"];
  const islFaro = new THREE.Group();

  // Base de acantilado del peñón
  const cragBase = createOrganicIslandBase({
    radiusX: 5.2, radiusZ: 5.0,
    baseHeight: 0.8,
    cliffHeight: 1.2,
    shapeFn: (a) => 1.0 + Math.sin(a * 3) * 0.15 + Math.cos(a * 5) * 0.08
  });
  islFaro.add(cragBase);

  // Terraza monumental de piedra donde se asienta el Faro
  const faroTerrace = createElevatedTerrace(0, 1.6, 0, 3.8, 3.8, 0.9, 0xb8aba0, 0x8a7b6c);
  islFaro.add(faroTerrace);

  // Escalera de piedra tallada en la roca desde el muelle hasta la terraza
  const faroStairs = createStoneStairs(0, 0.6, 3.4, 1.6, 6, 1.1, 0);
  islFaro.add(faroStairs);

  // Muelle del Faro
  islFaro.add(createHarborPier(0, 5.0, 3.2, 0));

  // Farallones rocosos en el surf
  islFaro.add(createSculptedHill(-3.8, 0.8, -2.5, 1.2, 1.6, 1.0, 0x7c6e60));
  islFaro.add(createSculptedHill(3.6, 0.7, 2.2, 1.1, 1.4, 0.9, 0x7c6e60));

  // EDIFICIO MONUMENTAL DEL FARO DE ALEJANDRÍA
  const pharosBuilding = new THREE.Group();

  const baseStone = new THREE.Mesh(
    new THREE.BoxGeometry(4.4, 2.6, 4.4),
    new THREE.MeshLambertMaterial({ color: 0xe2d9cc })
  );
  baseStone.position.y = 3.6;
  baseStone.castShadow = true;
  baseStone.receiveShadow = true;
  pharosBuilding.add(baseStone);

  const bronzeDoor = new THREE.Mesh(
    new THREE.BoxGeometry(1.1, 1.7, 0.2),
    new THREE.MeshStandardMaterial({ color: 0xb45309, metalness: 0.8, roughness: 0.3 })
  );
  bronzeDoor.position.set(0, 3.2, 2.25);
  pharosBuilding.add(bronzeDoor);

  const baseCornice = new THREE.Mesh(
    new THREE.BoxGeometry(4.8, 0.3, 4.8),
    new THREE.MeshLambertMaterial({ color: 0xdfd5c5 })
  );
  baseCornice.position.y = 5.0;
  pharosBuilding.add(baseCornice);

  // Braseros de bronce
  [[-1.9, -1.9], [1.9, -1.9], [-1.9, 1.9], [1.9, 1.9]].forEach(([bx, bz]) => {
    const brazier = new THREE.Mesh(
      new THREE.CylinderGeometry(0.3, 0.16, 0.42, 8),
      new THREE.MeshStandardMaterial({ color: 0xd97706, metalness: 0.7 })
    );
    brazier.position.set(bx, 5.4, bz);
    pharosBuilding.add(brazier);
  });

  // Torre octogonal
  const octTower = new THREE.Mesh(
    new THREE.CylinderGeometry(1.5, 1.9, 4.8, 8),
    new THREE.MeshLambertMaterial({ color: 0xede6db })
  );
  octTower.position.y = 7.7;
  octTower.castShadow = true;
  pharosBuilding.add(octTower);

  const midCornice = new THREE.Mesh(
    new THREE.CylinderGeometry(2.0, 2.0, 0.32, 16),
    new THREE.MeshLambertMaterial({ color: 0xdfd5c5 })
  );
  midCornice.position.y = 10.2;
  pharosBuilding.add(midCornice);

  // Linterna de mármol
  const numCol = 8;
  for (let c = 0; c < numCol; c++) {
    const angle = (c / numCol) * Math.PI * 2;
    const col = new THREE.Mesh(
      new THREE.CylinderGeometry(0.1, 0.12, 1.9, 8),
      new THREE.MeshLambertMaterial({ color: 0xf8fafc })
    );
    col.position.set(Math.cos(angle) * 1.4, 11.3, Math.sin(angle) * 1.4);
    col.castShadow = true;
    pharosBuilding.add(col);
  }

  // Cúpula dorada
  const dome = new THREE.Mesh(
    new THREE.SphereGeometry(1.5, 16, 12, 0, Math.PI * 2, 0, Math.PI / 2),
    new THREE.MeshStandardMaterial({ color: 0xfbbf24, metalness: 0.85, roughness: 0.2 })
  );
  dome.position.y = 12.3;
  pharosBuilding.add(dome);

  // Orbe Central IA
  const coreGeo = new THREE.SphereGeometry(0.55, 16, 16);
  const coreMat = new THREE.MeshStandardMaterial({
    color: 0x38bdf8,
    emissive: 0x0284c7,
    roughness: 0.1,
    metalness: 0.9
  });
  pharosOracleCore = new THREE.Mesh(coreGeo, coreMat);
  pharosOracleCore.position.set(0, 11.3, 0);
  tagComponent(pharosOracleCore, { id: "faro_core", name: "Núcleo Orquestador IA", type: "system", metric: "Latencia & Estado General" });
  pharosBuilding.add(pharosOracleCore);

  const orbitRing = new THREE.Mesh(
    new THREE.TorusGeometry(0.85, 0.035, 8, 24),
    new THREE.MeshBasicMaterial({ color: 0xfde047 })
  );
  orbitRing.rotateX(Math.PI / 3);
  pharosOracleCore.add(orbitRing);

  // HAZ DE LUZ ELEGANTE, DELICADO Y NO INVASIVO (TRANSPARENTE 0.065)
  pharosBeaconBeams = new THREE.Group();
  pharosBeaconBeams.position.set(0, 11.3, 0);

  const beamGeo = new THREE.ConeGeometry(1.4, 38, 16, 1, true);
  beamGeo.rotateX(Math.PI / 2);
  const beamMat = new THREE.MeshBasicMaterial({
    color: 0xfffae6,
    transparent: true,
    opacity: 0.065,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending
  });

  const beamFront = new THREE.Mesh(beamGeo, beamMat);
  beamFront.position.z = 19;
  pharosBeaconBeams.add(beamFront);

  const beamBack = beamFront.clone();
  beamBack.rotation.y = Math.PI;
  beamBack.position.z = -19;
  pharosBeaconBeams.add(beamBack);

  const beaconLight = new THREE.PointLight(0xffedd5, 1.2, 38);
  beaconLight.position.set(0, 11.3, 0);
  pharosBuilding.add(beaconLight);

  pharosBuilding.add(pharosBeaconBeams);
  islFaro.add(pharosBuilding);

  islFaro.position.set(pos0.x, 0, pos0.z);
  islFaro.userData = { projectId: "FARO_AI" };
  scene.add(islFaro);
  islandsMap["FARO_AI"] = { center: pos0, meshGroup: islFaro };

  // Guardián del Faro
  const faroOracle = createTenderGreekBean("Oráculo IA", 0xfaf5eb, 'oracle');
  faroOracle.position.set(pos0.x, 2.5, pos0.z + 2.4);
  scene.add(faroOracle);

  agentsMap["faro_guardian"] = {
    mesh: faroOracle,
    projectId: "FARO_AI",
    baseY: 2.5,
    state: "idle",
    animTime: 0,
    bubbleEl: null
  };

  // ==========================================
  // 1. ISLA: DAVYMAT (Acrópolis Helénica - Empresa Matriz & Polis Comercial)
  // Gran polis majestuosa con dos terrazas escalonadas, colina de fondo y puerto
  // ==========================================
  const pos1 = ISLAND_COORDS["DAVYMAT"];
  const isl1 = new THREE.Group();

  // 1. Base insular orgánica grande con ensenada frontal
  const base1 = createOrganicIslandBase({
    radiusX: 8.2, radiusZ: 7.2,
    baseHeight: 0.7,
    cliffHeight: 0.8,
    shapeFn: (a) => 1.0 + Math.cos(a) * 0.22 + Math.sin(a * 2) * 0.16 + Math.cos(a * 4) * 0.06
  });
  isl1.add(base1);

  // 2. Terraza de la Acrópolis superior (donde se erige el Ayuntamiento)
  const acropolis = createElevatedTerrace(0, 1.4, -0.8, 4.4, 3.6, 0.85, 0x608c3a, 0xab9e8d);
  isl1.add(acropolis);

  // 3. Cerro rocoso natural de fondo detrás del templo
  isl1.add(createSculptedHill(-2.8, 2.4, -3.2, 2.2, 1.8, 1.6, 0x4d722d));
  isl1.add(createSculptedHill(2.6, 2.2, -3.0, 1.8, 1.6, 1.4, 0x7c6e60));

  // 4. Escalera monumental de piedra que sube desde el puerto a la acrópolis
  isl1.add(createStoneStairs(0, 0.7, 1.8, 2.0, 5, 0.8, 0));

  // 5. Muelle de madera en la bahía
  isl1.add(createHarborPier(2.4, 4.6, 3.6, -Math.PI / 6));

  // EDIFICIOS DE LA POLIS
  const townHall = new THREE.Group();
  const thBase = new THREE.Mesh(
    new THREE.BoxGeometry(4.2, 0.4, 3.4),
    new THREE.MeshLambertMaterial({ color: 0xeee8dd })
  );
  thBase.position.y = 2.4;
  townHall.add(thBase);

  const thWalls = new THREE.Mesh(
    new THREE.BoxGeometry(3.6, 2.0, 2.8),
    new THREE.MeshLambertMaterial({ color: 0xf8fafc })
  );
  thWalls.position.y = 3.6;
  townHall.add(thWalls);

  [-1.4, -0.46, 0.46, 1.4].forEach(cx => {
    townHall.add(createGreekColumn(cx, 2.6, 1.5, 1.8));
  });

  const pediment = createPedimentRoof(4.2, 3.4, 1.2, 0xb45309, 0xf1efe9);
  pediment.position.y = 4.6;
  townHall.add(pediment);

  // Torre de la Academia con Cristal Gemini
  const acadTower = new THREE.Mesh(
    new THREE.CylinderGeometry(0.85, 1.0, 3.2, 8),
    new THREE.MeshLambertMaterial({ color: 0xe2e8f0 })
  );
  acadTower.position.set(-2.4, 3.8, -1.0);
  townHall.add(acadTower);

  const crystalGeo = new THREE.OctahedronGeometry(0.7);
  const crystalMat = new THREE.MeshStandardMaterial({
    color: 0x38bdf8,
    emissive: 0x0284c7,
    roughness: 0.1,
    metalness: 0.8
  });
  crystalMesh = new THREE.Mesh(crystalGeo, crystalMat);
  crystalMesh.position.set(-2.4, 5.9, -1.0);
  tagComponent(crystalMesh, { id: "davymat_gemini", name: "Cristal de Inferencia Gemini", type: "llm", metric: "Tokens & Costo USD" });
  townHall.add(crystalMesh);

  townHall.position.set(0, 0, -0.8);
  isl1.add(townHall);

  // Vegetación y ánforas
  isl1.add(createOliveTree(-3.5, 1.2, 1.0, 0.8));
  isl1.add(createCypressTree(3.2, -2.0, 1.2, 1.4));
  isl1.add(createAmphora(1.6, 1.5, 1.6, 1.1));

  // Barco en el muelle
  const ship1 = createGreekShip(pos1.x + 3.8, 0.15, pos1.z + 5.0, 0.85);
  ship1.rotation.y = -Math.PI / 4;
  scene.add(ship1);

  isl1.position.set(pos1.x, 0, pos1.z);
  isl1.userData = { projectId: "DAVYMAT" };
  scene.add(isl1);
  islandsMap["DAVYMAT"] = { center: pos1, meshGroup: isl1 };
  islandsMap["CHATBOTDAVYMAT"] = islandsMap["DAVYMAT"]; // compatibilidad

  // DavyBot (El Sabio del Chatbot)
  const davyBot = createTenderGreekBean("DavyBot", 0xe2e8f0, 'wizard');
  davyBot.position.set(pos1.x, 1.5, pos1.z + 1.6);
  scene.add(davyBot);

  agentsMap["davy_bot"] = {
    mesh: davyBot,
    projectId: "DAVYMAT",
    submoduleId: "chatbot_davymat",
    baseY: 1.5,
    state: "idle",
    animTime: 0,
    bubbleEl: null
  };

  // ==========================================
  // 2. ISLA: FONDOVECINOSDELAMESA (Colina del Tesoro de Hermes - Producción)
  // Amplia isla redondeada con terrazas agrícolas de olivos y templo en la meseta
  // ==========================================
  const pos2 = ISLAND_COORDS["FONDOVECINOSDELAMESA"];
  const isl2 = new THREE.Group();

  const base2 = createOrganicIslandBase({
    radiusX: 7.6, radiusZ: 6.4,
    baseHeight: 0.7,
    cliffHeight: 0.8,
    shapeFn: (a) => 1.0 + Math.sin(a + 0.5) * 0.18 + Math.cos(a * 3) * 0.12
  });
  isl2.add(base2);

  // Terraza del Tesoro de Hermes
  const bankTerrace = createElevatedTerrace(0, 1.3, -0.6, 4.2, 3.4, 0.8, 0x5a8335, 0xb0a493);
  isl2.add(bankTerrace);

  // Cerro olivar de fondo
  isl2.add(createSculptedHill(2.8, 2.0, -2.4, 2.0, 1.6, 1.5, 0x486b2a));

  // Escalera de piedra hacia el templo
  isl2.add(createStoneStairs(-1.2, 0.7, 1.6, 1.8, 5, 0.7, Math.PI / 8));

  // Muelle
  isl2.add(createHarborPier(-3.0, 4.4, 3.4, (Math.PI * 3) / 4));

  // Templo del Tesoro
  const bankTemple = new THREE.Group();
  const bankBase = new THREE.Mesh(
    new THREE.BoxGeometry(4.4, 0.45, 3.8),
    new THREE.MeshLambertMaterial({ color: 0xede8df })
  );
  bankBase.position.y = 2.3;
  bankTemple.add(bankBase);

  [-1.6, -0.65, 0.65, 1.6].forEach(cx => {
    bankTemple.add(createGreekColumn(cx, 2.5, 1.5, 2.0));
  });
  [-1.6, 1.6].forEach(cx => {
    bankTemple.add(createGreekColumn(cx, 2.5, -1.2, 2.0));
  });

  const vaultRoom = new THREE.Mesh(
    new THREE.BoxGeometry(3.2, 2.1, 2.6),
    new THREE.MeshLambertMaterial({ color: 0x065f46 })
  );
  vaultRoom.position.set(0, 3.55, -0.1);
  tagComponent(vaultRoom, { id: "fondo_vault", name: "Bóveda Financiera", type: "db", metric: "Liquidaciones & Balance" });
  bankTemple.add(vaultRoom);

  const bankRoof = createPedimentRoof(4.5, 3.8, 1.25, 0xd97706, 0xf8fafc);
  bankRoof.position.y = 4.6;
  bankTemple.add(bankRoof);

  // Pila de dracmas doradas
  const coinGeo = new THREE.CylinderGeometry(0.24, 0.24, 0.08, 16);
  const coinMat = new THREE.MeshStandardMaterial({ color: 0xfbbf24, metalness: 0.85, roughness: 0.2 });
  for (let c = 0; c < 8; c++) {
    const coin = new THREE.Mesh(coinGeo, coinMat);
    coin.position.set(-1.6 + (Math.random() - 0.5) * 0.5, 2.45 + c * 0.08, 1.6 + (Math.random() - 0.5) * 0.5);
    bankTemple.add(coin);
  }

  bankTemple.position.set(0, 0, -0.6);
  isl2.add(bankTemple);

  isl2.add(createOliveTree(3.2, 1.4, 1.1, 0.8));
  isl2.add(createCypressTree(-3.0, -1.8, 1.2, 0.8));
  isl2.add(createAmphora(1.6, 1.4, 1.5, 1.2));

  isl2.position.set(pos2.x, 0, pos2.z);
  isl2.userData = { projectId: "FONDOVECINOSDELAMESA" };
  scene.add(isl2);
  islandsMap["FONDOVECINOSDELAMESA"] = { center: pos2, meshGroup: isl2 };

  // Don Frijol
  const fondoBot = createTenderGreekBean("Don Frijol", 0xe5d0ba, 'treasurer');
  fondoBot.position.set(pos2.x, 1.4, pos2.z + 1.5);
  scene.add(fondoBot);

  agentsMap["fondo_accountant"] = {
    mesh: fondoBot,
    projectId: "FONDOVECINOSDELAMESA",
    baseY: 1.4,
    state: "idle",
    animTime: 0,
    bubbleEl: null
  };

  // ==========================================
  // 3. ISLA: ECOMMERCE (Puerto Mercante en Media Luna - En Desarrollo)
  // Ensenada profunda protegida para el puerto y promontorio con la grúa
  // ==========================================
  const pos3 = ISLAND_COORDS["ECOMMERCE"];
  const isl3 = new THREE.Group();

  const base3 = createOrganicIslandBase({
    radiusX: 7.0, radiusZ: 6.6,
    baseHeight: 0.65,
    cliffHeight: 0.75,
    shapeFn: (a) => 1.0 + Math.cos(a * 1.5) * 0.28 + Math.sin(a * 2) * 0.12
  });
  isl3.add(base3);

  // Terraza del Ágora comercial
  const agoraTerrace = createElevatedTerrace(-1.0, 1.1, -0.5, 3.4, 2.8, 0.65, 0x5e8538, 0xa59785);
  isl3.add(agoraTerrace);

  // Promontorio rocoso elevado para la grúa de construcción
  const craneRock = createSculptedHill(2.5, 1.6, -1.8, 1.8, 1.8, 1.5, 0x827362);
  isl3.add(craneRock);

  // Muelle dentro de la bahía protegida
  isl3.add(createHarborPier(-0.5, 3.8, 3.6, Math.PI / 8));

  // Puesto de mercado Ágora
  const marketGroup = new THREE.Group();
  const stallBase = new THREE.Mesh(
    new THREE.BoxGeometry(2.6, 0.9, 1.6),
    new THREE.MeshLambertMaterial({ color: 0x854d0e })
  );
  stallBase.position.y = 1.6;
  marketGroup.add(stallBase);

  const awning = new THREE.Mesh(
    new THREE.BoxGeometry(2.8, 0.12, 1.8),
    new THREE.MeshLambertMaterial({ color: 0xf43f5e })
  );
  awning.position.set(0, 2.7, 0);
  awning.rotation.x = 0.15;
  marketGroup.add(awning);

  const crateMat = new THREE.MeshLambertMaterial({ color: 0xd97706 });
  [-0.8, 0.2, 0.8].forEach((cx) => {
    const crate = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.5, 0.5), crateMat);
    crate.position.set(cx, 2.2, 0);
    marketGroup.add(crate);
  });

  marketGroup.position.set(-1.0, 0, -0.5);
  isl3.add(marketGroup);

  // Grúa clásica de madera de Ikariam sobre el risco rocoso
  const ecomCrane = createIkariamWoodCrane(2.4, 2.0, -1.8, 1.0);
  tagComponent(ecomCrane, { id: "ecom_crane", name: "Grúa de Despachos", type: "logistics", metric: "Pedidos & Checkout" });
  isl3.add(ecomCrane);
  isl3.add(createWoodScaffolding(1.2, 0.8, 1.4, 1.8, 1.8, 0.9));

  isl3.position.set(pos3.x, 0, pos3.z);
  isl3.userData = { projectId: "ECOMMERCE" };
  scene.add(isl3);
  islandsMap["ECOMMERCE"] = { center: pos3, meshGroup: isl3 };

  // ShopBot
  const shopBot = createTenderGreekBean("ShopBot", 0xfbcfe8, 'merchant');
  shopBot.position.set(pos3.x - 0.6, 1.2, pos3.z + 1.2);
  scene.add(shopBot);

  agentsMap["ecom_bot"] = {
    mesh: shopBot,
    projectId: "ECOMMERCE",
    baseY: 1.2,
    state: "idle",
    animTime: 0,
    bubbleEl: null
  };

  // ==========================================
  // 4. ISLA: STAND (Bahía del Anfiteatro - En Desarrollo)
  // Bahía en herradura con ladera natural cóncava para las gradas
  // ==========================================
  const pos4 = ISLAND_COORDS["STAND"];
  const isl4 = new THREE.Group();

  const base4 = createOrganicIslandBase({
    radiusX: 6.4, radiusZ: 5.8,
    baseHeight: 0.65,
    cliffHeight: 0.75,
    shapeFn: (a) => 1.0 + Math.sin(a * 2 + 0.8) * 0.24 + Math.cos(a) * 0.15
  });
  isl4.add(base4);

  // Ladera escalonada del anfiteatro
  isl4.add(createSculptedHill(0, 1.8, -2.6, 2.6, 1.6, 1.6, 0x5a8335));

  // Muelle
  isl4.add(createHarborPier(0, 4.0, 3.2, 0));

  // Gradas semicirculares (Odeón)
  const amphitheater = new THREE.Group();
  for (let tier = 1; tier <= 3; tier++) {
    const tierGeo = new THREE.CylinderGeometry(tier * 0.95, tier * 0.95 + 0.45, 0.35, 16, 1, false, 0, Math.PI);
    const tierMat = new THREE.MeshLambertMaterial({ color: 0xded7cb });
    const tMesh = new THREE.Mesh(tierGeo, tierMat);
    tMesh.position.set(0, 0.8 + tier * 0.35, -1.8);
    amphitheater.add(tMesh);
  }

  for (let b = -1.6; b <= 1.6; b += 0.8) {
    const bannerPole = new THREE.Mesh(
      new THREE.CylinderGeometry(0.04, 0.04, 2.6),
      new THREE.MeshLambertMaterial({ color: 0x475569 })
    );
    bannerPole.position.set(b, 2.2, -1.8);
    const bannerCloth = new THREE.Mesh(
      new THREE.BoxGeometry(0.02, 0.8, 0.45),
      new THREE.MeshLambertMaterial({ color: Math.abs(b) < 0.5 ? 0xffffff : 0x0284c7 })
    );
    bannerCloth.position.set(b + 0.15, 2.5, -1.8);
    amphitheater.add(bannerPole);
    amphitheater.add(bannerCloth);
  }

  const pedCam = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.6, 0.7), new THREE.MeshLambertMaterial({ color: 0xf8fafc }));
  pedCam.position.set(0, 1.2, 0.8);
  amphitheater.add(pedCam);

  const camBody = new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.4, 0.4), new THREE.MeshLambertMaterial({ color: 0x334155 }));
  camBody.position.set(0, 1.7, 0.8);
  const camLens = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.16, 0.25, 12), new THREE.MeshLambertMaterial({ color: 0x0f172a }));
  camLens.rotateX(Math.PI / 2);
  camLens.position.set(0, 1.7, 1.05);
  amphitheater.add(camBody);
  amphitheater.add(camLens);

  flashLight = new THREE.PointLight(0xffffff, 0, 8);
  flashLight.position.set(0, 2.1, 1.1);
  amphitheater.add(flashLight);

  isl4.add(amphitheater);

  isl4.position.set(pos4.x, 0, pos4.z);
  isl4.userData = { projectId: "STAND" };
  scene.add(isl4);
  islandsMap["STAND"] = { center: pos4, meshGroup: isl4 };

  // PromoBean
  const promoBean = createTenderGreekBean("PromoBean", 0xbae6fd, 'herald');
  promoBean.position.set(pos4.x + 1.2, 1.2, pos4.z + 1.0);
  scene.add(promoBean);

  agentsMap["stand_promoter"] = {
    mesh: promoBean,
    projectId: "STAND",
    baseY: 1.2,
    state: "idle",
    animTime: 0,
    bubbleEl: null
  };

  // ==========================================
  // 5. ISLA: APUESTASDEPORTIVAS (Promontorio Sagrado del Oráculo - En Desarrollo)
  // Isla empinada con acantilado alto y vertical donde corona el templo Tholos
  // ==========================================
  const pos5 = ISLAND_COORDS["APUESTASDEPORTIVAS"];
  const isl5 = new THREE.Group();

  const base5 = createOrganicIslandBase({
    radiusX: 5.6, radiusZ: 5.8,
    baseHeight: 0.8,
    cliffHeight: 1.1,
    shapeFn: (a) => 1.0 + Math.cos(a * 3) * 0.18 + Math.sin(a * 5) * 0.08
  });
  isl5.add(base5);

  // Cumbre sagrada del Tholos
  const sacredSummit = createElevatedTerrace(0, 1.6, -0.6, 3.2, 3.2, 1.1, 0x547932, 0x8c7c6c);
  isl5.add(sacredSummit);

  // Farallón rocoso de mar
  isl5.add(createSculptedHill(3.2, 1.4, -1.8, 1.4, 2.2, 1.2, 0x756555));

  // Escalera de caracol de piedra
  isl5.add(createStoneStairs(0, 0.8, 1.6, 1.6, 6, 1.0, 0));

  // Muelle
  isl5.add(createHarborPier(0, 4.4, 3.0, 0));

  // Templo circular Tholos
  const tholosTemple = new THREE.Group();
  const crep = new THREE.Mesh(
    new THREE.CylinderGeometry(2.4, 2.6, 0.4, 24),
    new THREE.MeshLambertMaterial({ color: 0xe2d9cc })
  );
  crep.position.y = 2.8;
  tholosTemple.add(crep);

  const tholosCols = 6;
  for (let c = 0; c < tholosCols; c++) {
    const angle = (c / tholosCols) * Math.PI * 2;
    const col = createGreekColumn(Math.cos(angle) * 1.8, 3.0, Math.sin(angle) * 1.8, 1.8);
    tholosTemple.add(col);
  }

  const tholosRoof = new THREE.Mesh(
    new THREE.ConeGeometry(2.4, 1.2, 24),
    new THREE.MeshLambertMaterial({ color: 0x9a3412 })
  );
  tholosRoof.position.y = 5.4;
  tholosRoof.castShadow = true;
  tholosTemple.add(tholosRoof);

  const prismGeo = new THREE.IcosahedronGeometry(0.65, 0);
  const prismMat = new THREE.MeshStandardMaterial({
    color: 0xc084fc,
    emissive: 0x6b21a8,
    wireframe: true
  });
  oddsPrismMesh = new THREE.Mesh(prismGeo, prismMat);
  oddsPrismMesh.position.set(0, 6.5, 0);
  tagComponent(oddsPrismMesh, { id: "quant_prism", name: "Prisma de Probabilidades", type: "analytics", metric: "Cuotas +EV detectadas" });
  tholosTemple.add(oddsPrismMesh);

  tholosTemple.position.set(0, 0, -0.6);
  isl5.add(tholosTemple);

  const dial = new THREE.Mesh(
    new THREE.CylinderGeometry(0.4, 0.3, 0.8, 12),
    new THREE.MeshLambertMaterial({ color: 0xf1f5f9 })
  );
  dial.position.set(2.0, 2.8, 0.8);
  isl5.add(dial);

  isl5.position.set(pos5.x, 0, pos5.z);
  isl5.userData = { projectId: "APUESTASDEPORTIVAS" };
  scene.add(isl5);
  islandsMap["APUESTASDEPORTIVAS"] = { center: pos5, meshGroup: isl5 };

  // QuantBean
  const quantBean = createTenderGreekBean("QuantBean", 0xe9d5ff, 'astronomer');
  quantBean.position.set(pos5.x - 0.4, 2.6, pos5.z + 1.2);
  scene.add(quantBean);

  agentsMap["quant_bot"] = {
    mesh: quantBean,
    projectId: "APUESTASDEPORTIVAS",
    baseY: 2.6,
    state: "idle",
    animTime: 0,
    bubbleEl: null
  };

  // ==========================================
  // 6. ISLA: CRECIMIENTO_PERSONAL (Doble Isla: Palestra Olímpica & Academia)
  // Dos colinas distintas conectadas por un valle arenoso central
  // ==========================================
  const pos6 = ISLAND_COORDS["CRECIMIENTO_PERSONAL"];
  const isl6 = new THREE.Group();

  const base6 = createOrganicIslandBase({
    radiusX: 10.0, radiusZ: 5.6,
    baseHeight: 0.65,
    cliffHeight: 0.75,
    shapeFn: (a) => 1.0 + Math.cos(a * 2) * 0.35 + Math.sin(a * 4) * 0.08
  });
  isl6.add(base6);

  // Colina Oeste (Gimnasio & Fuerza)
  const westHill = createElevatedTerrace(-3.8, 1.2, 0, 3.2, 2.6, 0.75, 0x5a8335, 0x9e8f7e);
  isl6.add(westHill);

  // Colina Este (Academia & Sabiduría)
  const eastHill = createElevatedTerrace(3.8, 1.2, 0, 3.2, 2.6, 0.75, 0x5a8335, 0x9e8f7e);
  isl6.add(eastHill);

  // Muelle en el valle central
  isl6.add(createHarborPier(0, 3.6, 3.2, 0));

  // ZONA OESTE: PALESTRA OLÍMPICA
  const sandRing = new THREE.Mesh(
    new THREE.CylinderGeometry(2.0, 2.0, 0.1, 24),
    new THREE.MeshLambertMaterial({ color: 0xfef08a })
  );
  sandRing.position.set(-3.8, 1.95, 0);
  isl6.add(sandRing);

  [-4.8, -2.8].forEach(px => {
    isl6.add(createGreekColumn(px, 1.95, -1.2, 1.6));
  });

  const dumbbellBar = new THREE.Mesh(
    new THREE.CylinderGeometry(0.06, 0.06, 1.8),
    new THREE.MeshStandardMaterial({ color: 0x94a3b8, metalness: 0.8 })
  );
  dumbbellBar.rotateZ(Math.PI / 2);
  dumbbellBar.position.set(-3.8, 2.15, 0.8);
  isl6.add(dumbbellBar);

  [-4.3, -3.3].forEach(dx => {
    const disc = new THREE.Mesh(
      new THREE.CylinderGeometry(0.35, 0.35, 0.12, 16),
      new THREE.MeshLambertMaterial({ color: 0xdc2626 })
    );
    disc.rotateZ(Math.PI / 2);
    disc.position.set(dx, 2.15, 0.8);
    isl6.add(disc);
  });

  // ZONA ESTE: ACADEMIA DE INGLÉS
  const lectern = new THREE.Mesh(
    new THREE.BoxGeometry(1.6, 0.8, 1.0),
    new THREE.MeshLambertMaterial({ color: 0xe2e8f0 })
  );
  lectern.position.set(3.8, 2.25, -0.6);
  isl6.add(lectern);

  const book = new THREE.Mesh(
    new THREE.BoxGeometry(1.4, 0.16, 0.9),
    new THREE.MeshLambertMaterial({ color: 0x1e3a8a })
  );
  book.position.set(3.8, 2.75, -0.6);
  book.rotation.x = 0.2;
  isl6.add(book);

  isl6.add(createOliveTree(4.6, 1.2, 0.95, 1.8));
  isl6.add(createCypressTree(5.2, -1.2, 1.15, 1.8));

  isl6.position.set(pos6.x, 0, pos6.z);
  isl6.userData = { projectId: "CRECIMIENTO_PERSONAL" };
  scene.add(isl6);
  islandsMap["CRECIMIENTO_PERSONAL"] = { center: pos6, meshGroup: isl6 };

  // Coach Frijol
  const coachBean = createTenderGreekBean("Coach Frijol", 0xfed7aa, 'athlete');
  coachBean.position.set(pos6.x, 1.1, pos6.z + 1.2);
  scene.add(coachBean);

  agentsMap["coach_bean"] = {
    mesh: coachBean,
    projectId: "CRECIMIENTO_PERSONAL",
    baseY: 1.1,
    state: "idle",
    animTime: 0,
    bubbleEl: null
  };

  // Seleccionar inicialmente el Faro Central de IA
  selectAgent("faro_guardian", false, false);
}

// --- BARCOS VELEROS GRIEGOS QUE NAVEGAN ENTRE LAS ISLAS ---
function buildSailingBoats() {
  const boat1 = createGreekShip(-7, 0.15, 2, 0.75);
  boat1.userData = { radius: 11, speed: 0.004, angle: 0, centerX: -6, centerZ: 2 };
  scene.add(boat1);
  sailingShips.push(boat1);

  const boat2 = createGreekShip(7, 0.15, -2, 0.75);
  boat2.userData = { radius: 13, speed: -0.0035, angle: Math.PI, centerX: 6, centerZ: -2 };
  scene.add(boat2);
  sailingShips.push(boat2);
}

// Submódulo seleccionado en la polis DavyMat
let currentDavymatSubmodule = "chatbot_davymat";

function selectSubmodule(submoduleId, event) {
  if (event) {
    event.stopPropagation();
  }
  currentDavymatSubmodule = submoduleId;

  // Actualizar botones de submenú en el dock lateral
  document.querySelectorAll('.submenu-chip').forEach(chip => {
    chip.classList.toggle('active', chip.id === `subchip-${submoduleId}`);
  });

  // Actualizar botones de pestañas en el inspector The Sims
  document.querySelectorAll('.subtab-btn').forEach(btn => {
    btn.classList.toggle('active', btn.id === `subtab-${submoduleId}`);
  });

  if (selectedProject !== "DAVYMAT") {
    focusIsland("DAVYMAT");
  } else {
    audio.playClick();
    updateSimsCard();
  }
}

// --- SISTEMA DE VIAJE Y ZOOM DE CÁMARA (FOCUS EN ISLA / FARO) ---
function focusIsland(projectId) {
  if (projectId === "CHATBOTDAVYMAT") projectId = "DAVYMAT";
  const info = islandsMap[projectId];
  if (!info) return;

  selectedProject = projectId;
  selectedComponent = null;
  audio.playClick();

  document.querySelectorAll('.island-chip').forEach(chip => {
    const isTarget = (chip.id === `chip-${projectId}`) || (chip.getAttribute('onclick') && chip.getAttribute('onclick').includes(projectId));
    chip.classList.toggle('active', !!isTarget);
  });

  // Visibilidad del submenú de DavyMat en sidebar
  const davymatSubmenu = document.getElementById('submenu-DAVYMAT');
  if (davymatSubmenu) {
    davymatSubmenu.style.display = (projectId === "DAVYMAT") ? "flex" : "none";
  }

  const foundAgent = Object.entries(agentsMap).find(([k, v]) => v.projectId === projectId);
  if (foundAgent) {
    selectAgent(foundAgent[0], false, true);
  }

  const targetX = info.center.x;
  const targetZ = info.center.z;
  
  targetLookAt.set(targetX, 2.5, targetZ);
  
  if (projectId === "FARO_AI") {
    targetCameraPos.set(targetX, 14, targetZ + 18);
  } else {
    targetCameraPos.set(targetX, 11, targetZ + 15);
  }

  isTransitioningCamera = true;
  currentZoomed = true;
  updateZoomButtonLabel();
}

function toggleZoom() {
  audio.playClick();
  if (currentZoomed) {
    resetCamera();
  } else {
    focusIsland(selectedProject || "FARO_AI");
  }
}

function updateZoomButtonLabel() {
  const btn = document.getElementById('zoom-toggle-btn');
  if (btn) {
    btn.innerHTML = currentZoomed ? '🔍 Vista General' : '🔍 Zoom Isla';
  }
}

function resetCamera() {
  audio.playClick();
  targetLookAt.set(0, 2, 0);
  targetCameraPos.set(0, 42, 48);
  isTransitioningCamera = true;
  currentZoomed = false;
  updateZoomButtonLabel();
}

// --- SISTEMA DE SELECCIÓN E INSPECCIÓN ---
function selectAgent(agentId, playSound = true, triggerJump = true) {
  const agentData = agentsMap[agentId];
  if (!agentData) return;

  selectedProject = agentData.projectId;
  selectedComponent = null;
  if (agentData.submoduleId) {
    currentDavymatSubmodule = agentData.submoduleId;
  }
  selectionRing.position.set(agentData.mesh.position.x, agentData.baseY + 0.05, agentData.mesh.position.z);
  if (playSound) audio.playClick();

  if (triggerJump) {
    agentData.state = "celebrating";
    setTimeout(() => {
      if (agentData.state === "celebrating") {
        agentData.state = "idle";
      }
    }, 1600);
  }

  document.querySelectorAll('.island-chip').forEach(chip => {
    const isTarget = (chip.id === `chip-${selectedProject}`) || (chip.getAttribute('onclick') && chip.getAttribute('onclick').includes(selectedProject));
    chip.classList.toggle('active', !!isTarget);
  });

  const davymatSubmenu = document.getElementById('submenu-DAVYMAT');
  if (davymatSubmenu) {
    davymatSubmenu.style.display = (selectedProject === "DAVYMAT") ? "flex" : "none";
  }

  updateSimsCard();
}

// --- RAYCASTING DE COMPONENTES: utilidades ---
function findComponent(obj) {
  while (obj) {
    if (obj.userData && obj.userData.interactive) return obj;
    obj = obj.parent;
  }
  return null;
}

function findAgentId(obj) {
  for (const [id, ag] of Object.entries(agentsMap)) {
    if (obj === ag.mesh || ag.mesh.children.includes(obj) || (ag.mesh.userData && ag.mesh.userData.fullBody && ag.mesh.userData.fullBody.children.includes(obj))) {
      return id;
    }
  }
  return null;
}

function findProjectId(obj) {
  while (obj) {
    if (obj.userData && obj.userData.projectId) return obj.userData.projectId;
    obj = obj.parent;
  }
  return null;
}

function isOverUI(event) {
  return !!(event.target.closest && (event.target.closest('#top-hud') || event.target.closest('#islands-sidebar') || event.target.closest('#sims-card')));
}

function setHoveredComponent(comp) {
  if (comp === hoveredComponent) return;
  restoreGlow(hoveredComponent);
  hoveredComponent = comp;
}

function restoreGlow(comp) {
  if (!comp) return;
  comp.traverse(o => {
    if (o.isMesh && o.material && glowCache.has(o.material)) {
      o.material.emissive.copy(glowCache.get(o.material));
    }
  });
}

// Brillo sutil pulsante sobre el componente en hover (se llama desde animate)
function applyHoverGlow(time) {
  const pulse = 0.12 + 0.12 * (0.5 + 0.5 * Math.sin(time * 6));
  const comps = [hoveredComponent];
  comps.forEach(comp => {
    if (!comp) return;
    comp.traverse(o => {
      if (!o.isMesh || !o.material || !o.material.emissive) return;
      if (!glowCache.has(o.material)) glowCache.set(o.material, o.material.emissive.clone());
      o.material.emissive.copy(glowCache.get(o.material)).lerp(GLOW_COLOR, pulse);
    });
  });
}

function onPointerMove(event) {
  if (!camera || event.buttons) return; // no interferir mientras se arrastra la cámara
  if (isOverUI(event)) {
    setHoveredComponent(null);
    hoveredAgentId = null;
    document.body.style.cursor = '';
    return;
  }

  mouse.x = (event.clientX / window.innerWidth) * 2 - 1;
  mouse.y = -(event.clientY / window.innerHeight) * 2 + 1;
  raycaster.setFromCamera(mouse, camera);
  const hits = raycaster.intersectObjects(scene.children, true);

  let comp = null, agentId = null;
  for (const hit of hits) {
    comp = findComponent(hit.object);
    if (comp) break;
    agentId = findAgentId(hit.object);
    if (agentId) break;
  }

  setHoveredComponent(comp);
  hoveredAgentId = agentId;
  document.body.style.cursor = (comp || agentId) ? 'pointer' : '';
}

function selectComponent(comp) {
  const pid = findProjectId(comp);
  if (!pid) return;
  audio.playClick();
  focusIsland(pid);          // limpia selectedComponent internamente
  selectedComponent = comp;  // y aquí se fija el componente específico

  // Cámara centrada en el componente concreto
  const wp = new THREE.Vector3();
  comp.getWorldPosition(wp);
  targetLookAt.set(wp.x, wp.y, wp.z);
  targetCameraPos.set(wp.x, wp.y + 6, wp.z + 13);
  isTransitioningCamera = true;

  updateSimsCard();
}

// --- SECCIÓN "COMPONENTE SELECCIONADO" EN EL CÓDICE (se inyecta por JS) ---
function componentMetricText(meta, proj) {
  const sum = (worldState && worldState.summary) || {};
  const projects = Object.values((worldState && worldState.projects) || {});
  const fmt = n => (n || 0).toLocaleString();
  switch (meta.id) {
    case "faro_core": {
      const working = projects.filter(p => p.status === "working").length;
      const errors = projects.filter(p => p.status === "error").length;
      const state = errors ? "⚠ Con incidencias" : "✔ Estable";
      return `${state} • ${projects.length} proyectos (${working} activos, ${errors} con error) • ${fmt(sum.total_tokens_today)} tokens • US$ ${(sum.total_cost_today_usd || 0).toFixed(4)} hoy • latencia: no medida`;
    }
    case "davymat_gemini":
      return `${fmt(proj.tokens_today)} tokens • US$ ${(proj.cost_today || 0).toFixed(4)} hoy`;
    case "fondo_vault":
      return `${fmt(proj.messages_today)} eventos hoy • balance/liquidaciones: no reportados aún`;
    case "ecom_crane":
      return `${fmt(proj.messages_today)} eventos hoy • ${(proj.pending_orders || []).length} órdenes pendientes`;
    case "quant_prism":
      return `${fmt(proj.messages_today)} eventos hoy • cuotas +EV: no reportadas aún`;
    default:
      return "—";
  }
}

function renderComponentPanel() {
  const body = document.querySelector('#sims-card .sims-body');
  if (!body) return;
  let panel = document.getElementById('sims-component');
  if (!panel) {
    panel = document.createElement('div');
    panel.id = 'sims-component';
    panel.style.cssText = 'border:1px solid var(--aoe-gold, #d4a24c); border-radius:10px; padding:8px 10px; background:rgba(212,162,76,0.10); display:flex; flex-direction:column; gap:6px;';
    body.insertBefore(panel, body.firstChild);
  }
  if (!selectedComponent) {
    panel.style.display = 'none';
    return;
  }
  const meta = selectedComponent.userData;
  const proj = (worldState && worldState.projects && worldState.projects[selectedProject]) || {};
  const icons = { system: '🔥', llm: '💎', db: '🏦', logistics: '🏗', analytics: '🔮' };
  panel.style.display = 'flex';
  panel.innerHTML = `
    <div style="font-size:11px;font-weight:700;text-transform:uppercase;color:var(--aoe-gold,#d4a24c);">
      ${icons[meta.type] || '◆'} Componente seleccionado · ${meta.type}
    </div>
    <div style="font-size:14px;font-weight:700;">${meta.name}</div>
    <div style="font-size:11px;opacity:.75;">${meta.metric}</div>
    <div style="font-size:12px;font-weight:600;color:#fcd34d;">${componentMetricText(meta, proj)}</div>
    <div class="sims-actions-grid">
      <button class="action-btn" onclick="sendOrder('ping')"><span>⚡</span> Ping</button>
      <button class="action-btn" onclick="sendOrder('sync')"><span>🔄</span> Sincronizar</button>
      <button class="action-btn" onclick="sendOrder('test_run')"><span>🧪</span> Diagnóstico</button>
      <button class="action-btn" onclick="deselectComponent()"><span>✕</span> Quitar foco</button>
    </div>`;
}

function deselectComponent() {
  selectedComponent = null;
  renderComponentPanel();
}

function onPointerDown(event) {
  if (event.target.closest('#top-hud') || event.target.closest('#islands-sidebar') || event.target.closest('#sims-card')) {
    return;
  }

  mouse.x = (event.clientX / window.innerWidth) * 2 - 1;
  mouse.y = -(event.clientY / window.innerHeight) * 2 + 1;

  raycaster.setFromCamera(mouse, camera);
  const intersects = raycaster.intersectObjects(scene.children, true);

  if (intersects.length > 0) {
    for (let hit of intersects) {
      const comp = findComponent(hit.object);
      if (comp) {
        selectComponent(comp);
        return;
      }
      for (const [id, ag] of Object.entries(agentsMap)) {
        if (hit.object === ag.mesh || ag.mesh.children.includes(hit.object) || (ag.mesh.userData && ag.mesh.userData.fullBody && ag.mesh.userData.fullBody.children.includes(hit.object))) {
          selectAgent(id);
          focusIsland(ag.projectId);
          return;
        }
      }
      let obj = hit.object;
      while (obj.parent && obj.parent !== scene) {
        if (obj.userData && obj.userData.projectId) {
          focusIsland(obj.userData.projectId);
          return;
        }
        obj = obj.parent;
      }
    }
  }
}

// --- ACTUALIZACIÓN DEL CÓDICE / TARJETA INSPECTORA IKARIAM ---
function updateSimsCard() {
  if (!worldState || !worldState.projects || !worldState.projects[selectedProject]) return;
  const proj = worldState.projects[selectedProject];
  const agent = proj.agents ? proj.agents[0] : null;

  const davymatSubnav = document.getElementById('sims-davymat-subnav');
  const stageEl = document.getElementById('sims-stage');

  if (proj.id === "DAVYMAT") {
    if (davymatSubnav) davymatSubnav.style.display = "flex";

    // Actualizar botones de subtab activos
    document.querySelectorAll('.subtab-btn').forEach(btn => {
      btn.classList.toggle('active', btn.id === `subtab-${currentDavymatSubmodule}`);
    });
    document.querySelectorAll('.submenu-chip').forEach(chip => {
      chip.classList.toggle('active', chip.id === `subchip-${currentDavymatSubmodule}`);
    });

    const badgeEl = document.getElementById('subnav-current-badge');

    if (currentDavymatSubmodule === "chatbot_davymat") {
      document.getElementById('sims-name').innerText = "DavyBot (El Sabio)";
      document.getElementById('sims-role').innerText = "Micro-proyecto IA & WhatsApp • DavyMat";
      document.getElementById('sims-project-name').innerText = "DavyMat ➔ Chatbot";
      document.getElementById('sims-mood').innerText = agent ? agent.mood : "Esperando mensajes";
      document.getElementById('sims-task-text').innerText = agent ? agent.current_task : "Guardia de atención al cliente activa";
      if (badgeEl) badgeEl.innerText = "Microproyecto IA";
      stageEl.innerText = "Producción en Railway";
      stageEl.className = "stage-tag production";
      stageEl.style.background = "";
      stageEl.style.color = "";
    } else if (currentDavymatSubmodule === "inventario_davymat") {
      document.getElementById('sims-name').innerText = "Catálogo & Repuestos";
      document.getElementById('sims-role').innerText = "Función de Inventario Comercial • DavyMat";
      document.getElementById('sims-project-name').innerText = "DavyMat ➔ Catálogo";
      document.getElementById('sims-mood').innerText = "Base de datos sincronizada";
      document.getElementById('sims-task-text').innerText = "Control de referencias, compatibilidad y stock de repuestos de motos";
      if (badgeEl) badgeEl.innerText = "Función Inventario";
      stageEl.innerText = "Base de Datos Activa";
      stageEl.className = "stage-tag";
      stageEl.style.background = "#0284c7";
      stageEl.style.color = "#ffffff";
    } else if (currentDavymatSubmodule === "crm_ventas_davymat") {
      document.getElementById('sims-name').innerText = "Gestión Comercial";
      document.getElementById('sims-role').innerText = "Función Operativa & Pagos • DavyMat";
      document.getElementById('sims-project-name').innerText = "DavyMat ➔ Ventas";
      document.getElementById('sims-mood').innerText = "Canales de recaudo listos";
      document.getElementById('sims-task-text').innerText = "Seguimiento de pedidos y confirmación de pagos digitales";
      if (badgeEl) badgeEl.innerText = "Función Comercial";
      stageEl.innerText = "En Operación";
      stageEl.className = "stage-tag";
      stageEl.style.background = "#10b981";
      stageEl.style.color = "#ffffff";
    }
  } else {
    if (davymatSubnav) davymatSubnav.style.display = "none";
    document.getElementById('sims-name').innerText = agent ? agent.name : proj.name;
    document.getElementById('sims-role').innerText = proj.badge || "Reino Helénico";
    document.getElementById('sims-project-name').innerText = proj.name;
    document.getElementById('sims-mood').innerText = agent ? agent.mood : "Operativo";
    document.getElementById('sims-task-text').innerText = agent ? agent.current_task : "Esperando órdenes";

    stageEl.innerText = proj.stage || "En Desarrollo";
    if (proj.id === "FARO_AI") {
      stageEl.className = "stage-tag";
      stageEl.style.background = "#eab308";
      stageEl.style.color = "#713f12";
    } else if (proj.stage && proj.stage.includes("Producción")) {
      stageEl.className = "stage-tag production";
      stageEl.style.background = "";
      stageEl.style.color = "";
    } else {
      stageEl.className = "stage-tag";
      stageEl.style.background = "";
      stageEl.style.color = "";
    }
  }

  document.getElementById('sims-tokens').innerText = (proj.tokens_today || 0).toLocaleString();
  document.getElementById('sims-messages').innerText = proj.messages_today || 0;

  const plumbob = document.getElementById('sims-plumbob');
  if (proj.status === "error") {
    plumbob.style.background = "#ef4444";
  } else if (proj.status === "working") {
    plumbob.style.background = "#38bdf8";
  } else {
    plumbob.style.background = "#34d399";
  }

  renderChecklist(proj);

  const logsContainer = document.getElementById('sims-logs');
  logsContainer.innerHTML = '';
  (proj.logs || []).slice(0, 8).forEach(log => {
    const logEl = document.createElement('div');
    logEl.className = `log-item ${log.type || 'info'}`;
    logEl.innerHTML = `<span class="log-time">[${log.time}]</span> <span>${log.text}</span>`;
    logsContainer.appendChild(logEl);
  });

  renderComponentPanel();
  document.getElementById('sims-card').classList.remove('hidden');
}

function renderChecklist(proj) {
  const container = document.getElementById('checklist-items-container');
  container.innerHTML = '';

  let checklist = proj.checklist || [];
  if (checklist.length === 0) {
    document.getElementById('sims-checklist-section').style.display = 'none';
    return;
  }

  document.getElementById('sims-checklist-section').style.display = 'flex';

  if (proj.id === "DAVYMAT") {
    checklist = checklist.filter(item => !item.submodule || item.submodule === currentDavymatSubmodule);
    if (currentDavymatSubmodule === "chatbot_davymat") {
      document.getElementById('checklist-title-text').innerText = "Hitos Chatbot DavyMat (Microproyecto)";
    } else if (currentDavymatSubmodule === "inventario_davymat") {
      document.getElementById('checklist-title-text').innerText = "Hitos Catálogo & Repuestos";
    } else {
      document.getElementById('checklist-title-text').innerText = "Hitos Gestión Comercial";
    }
  } else if (proj.id === "CRECIMIENTO_PERSONAL") {
    document.getElementById('checklist-title-text').innerText = "Hábitos & Metas Diarias";
  } else if (proj.id === "FARO_AI") {
    document.getElementById('checklist-title-text').innerText = "Supervisión Global de IA";
  } else {
    document.getElementById('checklist-title-text').innerText = "Hitos de Desarrollo Ikariam";
  }

  const total = checklist.length;
  const completed = checklist.filter(item => item.done).length;
  const pct = total > 0 ? Math.round((completed / total) * 100) : 100;

  document.getElementById('checklist-progress-text').innerText = `${completed}/${total} (${pct}%)`;
  document.getElementById('checklist-progress-bar').style.width = `${pct}%`;

  checklist.forEach(item => {
    const itemEl = document.createElement('div');
    itemEl.className = `check-item ${item.done ? 'done' : ''}`;
    itemEl.innerHTML = `
      <input type="checkbox" ${item.done ? 'checked' : ''} onchange="toggleTask('${proj.id}', '${item.id}')" />
      <div>
        <span class="category-badge">${item.category || 'Hito'}</span>
        <span class="title">${item.title}</span>
      </div>
    `;
    container.appendChild(itemEl);
  });
}

async function toggleTask(projectId, taskId) {
  try {
    const res = await fetch(`/api/v1/projects/${projectId}/checklist/toggle`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ task_id: taskId })
    });
    const data = await res.json();
    audio.playSuccessCheck();
  } catch (err) {
    console.error("Error al actualizar checklist:", err);
  }
}

function closeSimsCard() {
  selectedComponent = null;
  document.getElementById('sims-card').classList.add('hidden');
}


function spawnTokenFlyText(agentId, amount) {
  const ag = agentsMap[agentId];
  if (!ag) return;
  const tempVec = new THREE.Vector3();
  ag.mesh.getWorldPosition(tempVec);
  tempVec.y += 2.2;
  tempVec.project(camera);

  const x = (tempVec.x * 0.5 + 0.5) * window.innerWidth;
  const y = (-(tempVec.y * 0.5) + 0.5) * window.innerHeight;

  const flyEl = document.createElement('div');
  flyEl.className = 'token-fly';
  flyEl.innerText = `+${amount} 🪙`;
  flyEl.style.left = `${x}px`;
  flyEl.style.top = `${y}px`;
  document.body.appendChild(flyEl);

  setTimeout(() => flyEl.remove(), 1400);
}

// --- EFECTOS REACTIVOS A EVENTOS (partículas de tokens, pulsos, alertas) ---
// Geometrías/materiales compartidos y pools de objetos para no asignar memoria por evento.
const FX = {
  ready: false,
  particleGeo: null, particleMat: null,
  ringGeo: null,
  particles: [], rings: [],
  glows: [],                 // { comp, color, start, dur }
  lastRing: {},              // projectId -> timestamp del último pulso (throttle)
  compByProject: {},         // cache projectId -> componente clave
  MAX_PARTICLES: 40, MAX_RINGS: 12
};
const _fxA = new THREE.Vector3();
const _fxB = new THREE.Vector3();
const FX_COLORS = { working: new THREE.Color(0x67e8f9), error: new THREE.Color(0xef4444), gold: new THREE.Color(0xfbbf24) };

function fxInit() {
  if (FX.ready) return;
  FX.particleGeo = new THREE.SphereGeometry(0.16, 8, 8);
  FX.particleMat = new THREE.MeshBasicMaterial({ color: 0xfbbf24, blending: THREE.AdditiveBlending, transparent: true, opacity: 0.95, depthWrite: false });
  FX.ringGeo = new THREE.RingGeometry(0.9, 1.0, 40);
  for (let i = 0; i < FX.MAX_PARTICLES; i++) {
    const m = new THREE.Mesh(FX.particleGeo, FX.particleMat);
    m.visible = false;
    scene.add(m);
    FX.particles.push({ mesh: m, active: false, t: 0, delay: 0, dur: 1.6, arc: 5, from: new THREE.Vector3(), to: new THREE.Vector3() });
  }
  for (let i = 0; i < FX.MAX_RINGS; i++) {
    // un material por anillo (opacidad propia), geometría compartida
    const mat = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, depthWrite: false });
    const m = new THREE.Mesh(FX.ringGeo, mat);
    m.rotation.x = -Math.PI / 2;
    m.visible = false;
    scene.add(m);
    FX.rings.push({ mesh: m, active: false, t: 0, dur: 1.5, maxScale: 4.5 });
  }
  FX.ready = true;
}

// Componente clave (cristal, bóveda, grúa, prisma, núcleo) de cada proyecto, si existe
function fxProjectComponent(pid) {
  if (pid in FX.compByProject) return FX.compByProject[pid];
  let found = null;
  scene.traverse(o => {
    if (!found && o.userData && o.userData.interactive && findProjectId(o) === pid) found = o;
  });
  FX.compByProject[pid] = found;
  return found;
}

function fxProjectAnchor(pid, out) {
  const comp = fxProjectComponent(pid);
  if (comp) return comp.getWorldPosition(out);
  const isl = islandsMap[pid];
  if (isl) return out.set(isl.center.x, 3, isl.center.z);
  return null;
}

// 3-5 partículas doradas en arco parabólico hacia el Gran Faro
function spawnTokenParticles(pid) {
  if (pid === "FARO_AI" || !pharosOracleCore) return;
  fxInit();
  if (!fxProjectAnchor(pid, _fxA)) return;
  pharosOracleCore.getWorldPosition(_fxB);
  const n = 3 + Math.floor(Math.random() * 3);
  const dist = _fxA.distanceTo(_fxB);
  let spawned = 0;
  for (const p of FX.particles) {
    if (p.active) continue;
    p.active = true;
    p.t = 0;
    p.delay = spawned * 0.12;
    p.dur = 1.4 + Math.min(dist * 0.02, 0.8);
    p.arc = 4 + dist * 0.18 + Math.random() * 1.5;
    p.from.copy(_fxA).add(_fxJitter());
    p.to.copy(_fxB);
    p.mesh.visible = false;
    if (++spawned >= n) break;
  }
}
function _fxJitter() {
  return _fxA.clone().set((Math.random() - 0.5) * 0.8, (Math.random() - 0.5) * 0.4, (Math.random() - 0.5) * 0.8);
}

function spawnPulseRing(pid, kind) {
  fxInit();
  const now = performance.now();
  if (kind === "working" && now - (FX.lastRing[pid] || 0) < 1200) return;
  FX.lastRing[pid] = now;
  const isl = islandsMap[pid];
  if (!isl) return;
  const r = FX.rings.find(x => !x.active);
  if (!r) return;
  r.active = true;
  r.t = 0;
  r.dur = kind === "error" ? 1.8 : 1.5;
  r.maxScale = kind === "error" ? 5.5 : 4.5;
  r.mesh.material.color.copy(FX_COLORS[kind] || FX_COLORS.working);
  r.mesh.position.set(isl.center.x, 1.9, isl.center.z);
  r.mesh.scale.setScalar(0.5);
  r.mesh.visible = true;
}

// Pulso lumínico (emissive) sobre el componente clave del proyecto
function pulseComponentGlow(comp, color, dur) {
  if (!comp) return;
  const existing = FX.glows.find(g => g.comp === comp);
  const now = performance.now() / 1000;
  if (existing) { existing.color = color; existing.start = now; existing.dur = dur; return; }
  FX.glows.push({ comp, color, start: now, dur });
}

function reactToEvent(data) {
  if (!scene || !data || !data.project_id) return;
  const pid = data.project_id;
  if (data.tokens_added > 0) spawnTokenParticles(pid);
  if (data.status === "working") {
    spawnPulseRing(pid, "working");
    pulseComponentGlow(fxProjectComponent(pid), FX_COLORS.working, 1.2);
  } else if (data.status === "error") {
    spawnPulseRing(pid, "error");
    pulseComponentGlow(fxProjectComponent(pid), FX_COLORS.error, 2.6);
  }
}

function updateFx(delta) {
  if (!FX.ready && FX.glows.length === 0) return;
  const dt = Math.min(delta, 0.1);
  const nowS = performance.now() / 1000;

  for (const p of FX.particles) {
    if (!p.active) continue;
    if (p.delay > 0) { p.delay -= dt; continue; }
    p.t += dt / p.dur;
    if (p.t >= 1) {
      p.active = false;
      p.mesh.visible = false;
      pulseComponentGlow(pharosOracleCore, FX_COLORS.gold, 0.6); // el Faro "recibe" la energía
      continue;
    }
    const t = p.t;
    p.mesh.position.lerpVectors(p.from, p.to, t);
    p.mesh.position.y += 4 * p.arc * t * (1 - t);         // arco parabólico
    const grow = Math.min(t / 0.12, 1);                      // aparece
    const fade = t > 0.8 ? (1 - t) / 0.2 : 1;               // se desvanece (reduce) al llegar
    p.mesh.scale.setScalar(Math.max(grow * fade, 0.001));
    p.mesh.visible = true;
  }

  for (const r of FX.rings) {
    if (!r.active) continue;
    r.t += dt / r.dur;
    if (r.t >= 1) { r.active = false; r.mesh.visible = false; r.mesh.material.opacity = 0; continue; }
    r.mesh.scale.setScalar(0.5 + r.t * r.maxScale);
    r.mesh.material.opacity = 0.55 * (1 - r.t);
  }

  for (let i = FX.glows.length - 1; i >= 0; i--) {
    const g = FX.glows[i];
    const k = (nowS - g.start) / g.dur;
    const done = k >= 1;
    const strength = done ? 0 : Math.sin(k * Math.PI) * (0.55 + 0.25 * Math.sin(nowS * 14));
    g.comp.traverse(o => {
      if (!o.isMesh || !o.material || !o.material.emissive) return;
      if (!glowCache.has(o.material)) glowCache.set(o.material, o.material.emissive.clone());
      o.material.emissive.copy(glowCache.get(o.material)).lerp(g.color, Math.max(strength, 0));
    });
    if (done) FX.glows.splice(i, 1);
  }
}

// --- BUCLE DE ANIMACIÓN Y RENDER ---
let clock = new THREE.Clock();

function animate() {
  requestAnimationFrame(animate);
  const delta = clock.getDelta();
  const time = clock.getElapsedTime();

  // Transición suave de cámara (zoom y paneo RTS)
  if (isTransitioningCamera) {
    camera.position.lerp(targetCameraPos, 0.065);
    controls.target.lerp(targetLookAt, 0.065);
    controls.update();

    if (camera.position.distanceTo(targetCameraPos) < 0.25 && controls.target.distanceTo(targetLookAt) < 0.25) {
      isTransitioningCamera = false;
    }
  } else {
    controls.update();
  }

  // ONDULACIÓN PROCEDURAL MULTI-FRECUENCIA DEL MAR MEDITERRÁNEO
  if (seaMesh) {
    const posAttr = seaMesh.geometry.attributes.position;
    for (let i = 0; i < posAttr.count; i++) {
      const u = posAttr.getX(i);
      const v = posAttr.getY(i);
      const wave = Math.sin(u * 0.05 + v * 0.03 + time * 1.3) * 0.28 +
                   Math.cos(u * 0.08 - v * 0.06 + time * 1.6) * 0.16 +
                   Math.sin((u + v) * 0.15 + time * 2.2) * 0.07;
      posAttr.setZ(i, wave);
    }
    posAttr.needsUpdate = true;
    seaMesh.geometry.computeVertexNormals();
  }

  // Respiración suave de la espuma rompiente en las costas orgánicas
  dynamicCoastFoams.forEach((foam, idx) => {
    const pulse = 1 + Math.sin(time * 2.0 + idx * 0.9) * 0.035;
    foam.scale.set(pulse, pulse, 1);
    foam.material.opacity = 0.28 + Math.sin(time * 2.0 + idx * 0.9) * 0.12;
  });

  // Rotación del haz de luz del Faro (suave, majestuoso y no invasivo)
  if (pharosBeaconBeams) {
    pharosBeaconBeams.rotation.y = time * 0.65;
  }
  if (pharosOracleCore) {
    pharosOracleCore.rotation.y = time * 1.3;
  }

  // Rotación del cristal de Gemini en Davymat
  if (crystalMesh) {
    crystalMesh.rotation.y = time * 1.2;
    crystalMesh.position.y = 5.9 + Math.sin(time * 2.0) * 0.12;
  }

  // Rotación del prisma de Apuestas Deportivas
  if (oddsPrismMesh) {
    oddsPrismMesh.rotation.x = time * 1.1;
    oddsPrismMesh.rotation.y = time * 1.3;
    oddsPrismMesh.position.y = 6.5 + Math.sin(time * 2.4) * 0.14;
  }

  // Brillo sutil del componente interactivo bajo el cursor
  applyHoverGlow(time);

  // Efectos reactivos a eventos en vivo (partículas, pulsos, alertas)
  updateFx(delta);

  // Destello fotográfico del Stand
  if (flashLight) {
    flashLight.intensity = Math.sin(time * 4) > 0.95 ? 2.8 : 0;
  }

  // Navegación de los barcos veleros griegos por el mar
  sailingShips.forEach(ship => {
    const u = ship.userData;
    u.angle += u.speed;
    ship.position.x = u.centerX + Math.cos(u.angle) * u.radius;
    ship.position.z = u.centerZ + Math.sin(u.angle) * (u.radius * 0.7);
    ship.rotation.y = -u.angle + (u.speed > 0 ? -Math.PI / 2 : Math.PI / 2);
    // Balanceo suave en las olas del mar
    ship.rotation.z = Math.sin(time * 3 + u.angle) * 0.06;
    ship.rotation.x = Math.cos(time * 2.5 + u.angle) * 0.04;
  });

  // Nubes flotantes
  floatingClouds.forEach(cloud => {
    cloud.position.x += cloud.userData.speed;
    if (cloud.position.x > 80) cloud.position.x = -80;
  });

  // Animaciones de los Frijolitos Tiernos
  for (const [id, ag] of Object.entries(agentsMap)) {
    const mesh = ag.mesh;
    const fullBody = mesh.userData.fullBody;
    const armL = mesh.userData.armLeft;
    const armR = mesh.userData.armRight;

    if (ag.state === "error") {
      mesh.rotation.x = THREE.MathUtils.lerp(mesh.rotation.x, Math.PI / 2.3, 0.1);
      mesh.position.y = THREE.MathUtils.lerp(mesh.position.y, ag.baseY - 0.25, 0.1);
      fullBody.rotation.z = Math.sin(time * 15) * 0.1;
    } else if (ag.state === "celebrating") {
      mesh.rotation.x = THREE.MathUtils.lerp(mesh.rotation.x, 0, 0.1);
      mesh.position.y = ag.baseY + Math.abs(Math.sin(time * 8)) * 1.25;
      mesh.rotation.y += 0.14;
      armL.rotation.z = Math.sin(time * 12) * 0.8 + 0.5;
      armR.rotation.z = -Math.sin(time * 12) * 0.8 - 0.5;
    } else if (ag.state === "working") {
      mesh.rotation.x = THREE.MathUtils.lerp(mesh.rotation.x, 0, 0.1);
      mesh.rotation.y = 0;
      mesh.position.y = ag.baseY + Math.abs(Math.sin(time * 12)) * 0.28;
      armL.rotation.x = Math.sin(time * 14) * 0.65;
      armR.rotation.x = -Math.sin(time * 14) * 0.65;
      fullBody.scale.y = 1 + Math.sin(time * 12) * 0.06;
    } else {
      mesh.rotation.x = THREE.MathUtils.lerp(mesh.rotation.x, 0, 0.1);
      mesh.rotation.y = 0;
      mesh.position.y = ag.baseY;
      fullBody.scale.y = 1 + Math.sin(time * 2.5) * 0.035;
      armL.rotation.z = Math.sin(time * 2.5) * 0.07;
      armR.rotation.z = -Math.sin(time * 2.5) * 0.07;
    }
  }

  renderer.render(scene, camera);
}

function onWindowResize() {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
}

// --- CONEXIÓN WEBSOCKET EN VIVO ---
function connectWebSocket() {
  const protocol = window.location.protocol === "https:" ? "wss:" : "ws:";
  const wsUrl = `${protocol}//${window.location.host}/ws`;
  const ws = new WebSocket(wsUrl);

  ws.onopen = () => {
    console.log("⚡ Conectado al Gran Faro y Hub Central PROYECTSWORD.");
    document.getElementById('railway-status-dot').style.color = "#34d399";
    document.getElementById('railway-status-text').innerText = "Online (38ms)";
  };

  ws.onmessage = (event) => {
    const msg = JSON.parse(event.data);
    if (msg.type === "INITIAL_STATE") {
      worldState = msg.data;
      updateHUD();
      updateSimsCard();
    } else if (msg.type === "EVENT") {
      handleEventUpdate(msg);
    } else if (msg.type === "CHECKLIST_UPDATED") {
      handleChecklistUpdate(msg);
    } else if (msg.type === "ORDER_DISPATCHED") {
      handleOrderDispatched(msg);
    }
  };

  ws.onclose = () => {
    document.getElementById('railway-status-dot').style.color = "#ef4444";
    document.getElementById('railway-status-text').innerText = "Reconectando...";
    setTimeout(connectWebSocket, 3000);
  };
}

function handleChecklistUpdate(data) {
  if (!worldState) return;
  worldState.projects[data.project_id] = data.project_state;

  const found = Object.entries(agentsMap).find(([k, v]) => v.projectId === data.project_id);
  if (found) {
    const ag = found[1];
    ag.state = "celebrating";
    setTimeout(() => {
      if (ag.state === "celebrating") {
        ag.state = "idle";
      }
    }, 2200);
  }

  if (selectedProject === data.project_id) {
    updateSimsCard();
  }
}

function handleEventUpdate(data) {
  if (!worldState) return;

  worldState.summary = data.summary;
  worldState.projects[data.project_id] = data.project_state;
  updateHUD();

  reactToEvent(data);

  let targetAgentId = data.agent_id;
  if (!targetAgentId) {
    const found = Object.entries(agentsMap).find(([k, v]) => v.projectId === data.project_id);
    if (found) targetAgentId = found[0];
  }

  const agentInfo = agentsMap[targetAgentId];
  if (agentInfo) {
    agentInfo.state = data.status;

    if (data.status === "error") {
      audio.playError();
      if (agentInfo.bubbleEl) agentInfo.bubbleEl.classList.add('bubble-error');
    } else if (data.status === "celebrating") {
      audio.playFanfare();
      if (agentInfo.bubbleEl) agentInfo.bubbleEl.classList.remove('bubble-error');
    } else {
      if (agentInfo.bubbleEl) agentInfo.bubbleEl.classList.remove('bubble-error');
      if (data.tokens_added > 0) audio.playCoin();
    }

    if (agentInfo.bubbleEl) {
      agentInfo.bubbleEl.querySelector('.bubble-text').innerText = data.message;
    }

    if (data.tokens_added > 0) {
      spawnTokenFlyText(targetAgentId, data.tokens_added);
    }

    setTimeout(() => {
      if (agentInfo.state === data.status) {
        agentInfo.state = "idle";
      }
    }, 4500);
  }

  if (selectedProject === data.project_id) {
    updateSimsCard();
  }
}

function handleOrderDispatched(data) {
  audio.playClick();
  if (selectedProject === data.project_id) {
    updateSimsCard();
  }
}

function updateHUD() {
  if (!worldState) return;
  const s = worldState.summary;
  document.getElementById('hud-tokens').innerText = (s.total_tokens_today || 0).toLocaleString();
  document.getElementById('hud-cost').innerText = `$${(s.total_cost_today_usd || 0).toFixed(4)}`;
  document.getElementById('hud-messages').innerText = s.total_messages_today || 0;
  document.getElementById('hud-agents').innerText = Object.keys(worldState.projects).length;
}

// --- DESPACHO DE ÓRDENES Y ACCIONES ---
async function sendOrder(command) {
  if (!selectedProject) return;
  try {
    const res = await fetch('/api/v1/order', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        project_id: selectedProject,
        command: command,
        params: {}
      })
    });
    const data = await res.json();
    console.log("Orden enviada:", data);
  } catch (err) {
    console.error("Error al enviar orden:", err);
  }
}

async function triggerSimulation(scenario) {
  try {
    await fetch(`/api/v1/simulate?scenario=${scenario}`, { method: 'POST' });
  } catch (err) {
    console.error("Error en simulación:", err);
  }
}

function toggleAudio() {
  audio.muted = !audio.muted;
  const btn = document.getElementById('sound-toggle-btn');
  btn.innerHTML = audio.muted ? '🔇 Silenciado' : '🔊 Sonido';
}

// --- INICIALIZACIÓN ---
window.addEventListener('DOMContentLoaded', () => {
  initScene();
  animate();
  connectWebSocket();
});
