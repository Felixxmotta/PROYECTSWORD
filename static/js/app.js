// PROYECTSWORD - Tablero de Control 3D (Three.js + RTS AoE + The Sims)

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
let selectedProject = "CHATBOTDAVYMAT";
const agentsMap = {}; // id -> { mesh, targetPos, basePos, state, animTime, bubbleEl, projectId }
const islandsMap = {}; // projectId -> { center: {x, y, z}, meshGroup }
let scene, camera, renderer, controls, raycaster, mouse;
let selectionRing;
const floatingClouds = [];
let crystalMesh = null;
let oddsPrismMesh = null;
let deliveryDrone = null;
let flashLight = null;

// Configuración de posiciones de islas
const ISLAND_COORDS = {
  "CHATBOTDAVYMAT": { x: -9, z: -2 },
  "FONDOVECINOSDELAMESA": { x: 9, z: -2 },
  "ECOMMERCE": { x: -11, z: 10 },
  "STAND": { x: 11, z: 10 },
  "APUESTASDEPORTIVAS": { x: 0, z: -13 },
  "CRECIMIENTO_PERSONAL": { x: 0, z: 17 }
};

// --- CONFIGURACIÓN THREE.JS ---
function initScene() {
  const container = document.getElementById('canvas-container');
  scene = new THREE.Scene();
  scene.background = new THREE.Color(0x9bd0ff);
  scene.fog = new THREE.FogExp2(0x9bd0ff, 0.012);

  const aspect = window.innerWidth / window.innerHeight;
  camera = new THREE.PerspectiveCamera(40, aspect, 0.1, 1000);
  camera.position.set(0, 32, 40);

  renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false });
  renderer.setSize(window.innerWidth, window.innerHeight);
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  container.appendChild(renderer.domElement);

  // Controles RTS
  controls = new THREE.OrbitControls(camera, renderer.domElement);
  controls.enableDamping = true;
  controls.dampingFactor = 0.08;
  controls.maxPolarAngle = Math.PI / 2.15;
  controls.minDistance = 10;
  controls.maxDistance = 75;
  controls.target.set(0, 2, 4);

  // Iluminación
  const ambientLight = new THREE.AmbientLight(0xffffff, 0.68);
  scene.add(ambientLight);

  const sunLight = new THREE.DirectionalLight(0xfff5e6, 0.9);
  sunLight.position.set(30, 45, 25);
  sunLight.castShadow = true;
  sunLight.shadow.mapSize.width = 2048;
  sunLight.shadow.mapSize.height = 2048;
  sunLight.shadow.camera.near = 0.5;
  sunLight.shadow.camera.far = 150;
  const d = 40;
  sunLight.shadow.camera.left = -d;
  sunLight.shadow.camera.right = d;
  sunLight.shadow.camera.top = d;
  sunLight.shadow.camera.bottom = -d;
  scene.add(sunLight);

  const hemiLight = new THREE.HemisphereLight(0xffffff, 0x829bb5, 0.45);
  scene.add(hemiLight);

  // Anillo de Selección AoE
  const ringGeo = new THREE.RingGeometry(1.2, 1.45, 32);
  ringGeo.rotateX(-Math.PI / 2);
  const ringMat = new THREE.MeshBasicMaterial({ color: 0xffd700, side: THREE.DoubleSide });
  selectionRing = new THREE.Mesh(ringGeo, ringMat);
  selectionRing.position.set(0, -100, 0);
  scene.add(selectionRing);

  raycaster = new THREE.Raycaster();
  mouse = new THREE.Vector2();

  buildWorldEnvironment();
  buildAllIslands();

  window.addEventListener('resize', onWindowResize);
  window.addEventListener('pointerdown', onPointerDown);
}

// --- AMBIENTE GLOBAL ---
function createStylizedTree(x, z, scale = 1, foliageColor = 0x48bb78) {
  const tree = new THREE.Group();
  const trunkGeo = new THREE.CylinderGeometry(0.14 * scale, 0.22 * scale, 1.2 * scale, 6);
  const trunkMat = new THREE.MeshLambertMaterial({ color: 0x8b5a2b });
  const trunk = new THREE.Mesh(trunkGeo, trunkMat);
  trunk.position.y = (0.6 * scale);
  trunk.castShadow = true;
  tree.add(trunk);

  const foliageGeo = new THREE.DodecahedronGeometry(0.85 * scale, 1);
  const foliageMat = new THREE.MeshLambertMaterial({ color: foliageColor, flatShading: true });
  const foliage = new THREE.Mesh(foliageGeo, foliageMat);
  foliage.position.y = (1.5 * scale);
  foliage.castShadow = true;
  tree.add(foliage);

  tree.position.set(x, 0, z);
  return tree;
}

function createFloatingCloud(x, y, z, scale = 1) {
  const cloud = new THREE.Group();
  const mat = new THREE.MeshLambertMaterial({ color: 0xffffff, flatShading: true, transparent: true, opacity: 0.88 });
  const numPuffs = 4;
  for (let i = 0; i < numPuffs; i++) {
    const puff = new THREE.Mesh(new THREE.DodecahedronGeometry(1.2 * scale, 1), mat);
    puff.position.set((i - 1.5) * 1.1 * scale, Math.sin(i) * 0.3 * scale, (i % 2) * 0.4 * scale);
    cloud.add(puff);
  }
  cloud.position.set(x, y, z);
  cloud.userData = { speed: 0.004 + Math.random() * 0.005, startX: x };
  floatingClouds.push(cloud);
  scene.add(cloud);
}

function buildWorldEnvironment() {
  for (let i = 0; i < 12; i++) {
    const x = (Math.random() - 0.5) * 120;
    const y = 8 + Math.random() * 16;
    const z = (Math.random() - 0.5) * 100 - 10;
    createFloatingCloud(x, y, z, 1 + Math.random() * 0.8);
  }

  const seaGeo = new THREE.PlaneGeometry(300, 300);
  seaGeo.rotateX(-Math.PI / 2);
  const seaMat = new THREE.MeshBasicMaterial({ color: 0x8ecae6, transparent: true, opacity: 0.35 });
  const sea = new THREE.Mesh(seaGeo, seaMat);
  sea.position.y = -8;
  scene.add(sea);
}

// --- GENERADOR DE PLATAFORMAS DE ISLAS ---
function buildIslandPlatform(x, z, radius, topColor, isOval = false) {
  const group = new THREE.Group();

  const topGeo = new THREE.CylinderGeometry(radius, radius * 0.98, 0.8, 32);
  if (isOval) topGeo.scale(1.45, 1, 1);
  const topMat = new THREE.MeshLambertMaterial({ color: topColor, flatShading: true });
  const top = new THREE.Mesh(topGeo, topMat);
  top.position.y = 0;
  top.receiveShadow = true;
  group.add(top);

  const rockGeo = new THREE.ConeGeometry(radius * 0.98, radius * 1.25, 16);
  if (isOval) rockGeo.scale(1.45, 1, 1);
  rockGeo.rotateX(Math.PI);
  const rockMat = new THREE.MeshLambertMaterial({ color: 0x543d2b, flatShading: true });
  const rock = new THREE.Mesh(rockGeo, rockMat);
  rock.position.y = -radius * 0.62;
  group.add(rock);

  group.position.set(x, 0, z);
  scene.add(group);
  return group;
}

// --- CREACIÓN DEL PERSONAJE TIPO FALL GUYS ("FRIJOLITO") ---
function createBeanCharacter(name, mainColorHex, hatType = 'none') {
  const beanGroup = new THREE.Group();

  const bodyGeo = new THREE.CylinderGeometry(0.65, 0.65, 1.2, 24);
  const sphereCapTop = new THREE.SphereGeometry(0.65, 24, 16, 0, Math.PI * 2, 0, Math.PI / 2);
  const sphereCapBot = new THREE.SphereGeometry(0.65, 24, 16, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2);
  const bodyMat = new THREE.MeshLambertMaterial({ color: mainColorHex, flatShading: false });

  const cylinder = new THREE.Mesh(bodyGeo, bodyMat);
  cylinder.castShadow = true;
  const topCap = new THREE.Mesh(sphereCapTop, bodyMat);
  topCap.position.y = 0.6;
  topCap.castShadow = true;
  const botCap = new THREE.Mesh(sphereCapBot, bodyMat);
  botCap.position.y = -0.6;
  botCap.castShadow = true;

  const fullBody = new THREE.Group();
  fullBody.add(cylinder);
  fullBody.add(topCap);
  fullBody.add(botCap);
  fullBody.position.y = 1.25;
  beanGroup.add(fullBody);

  // Visor blanco con ojitos
  const visorGeo = new THREE.SphereGeometry(0.48, 16, 16, 0, Math.PI, 0, Math.PI);
  visorGeo.scale(0.85, 0.7, 0.45);
  const visorMat = new THREE.MeshLambertMaterial({ color: 0xffffff });
  const visor = new THREE.Mesh(visorGeo, visorMat);
  visor.position.set(0, 1.35, 0.48);
  visor.rotation.x = Math.PI / 2;
  beanGroup.add(visor);

  const eyeGeo = new THREE.CylinderGeometry(0.04, 0.04, 0.12, 12);
  const eyeMat = new THREE.MeshBasicMaterial({ color: 0x111827 });
  const eyeLeft = new THREE.Mesh(eyeGeo, eyeMat);
  eyeLeft.position.set(-0.14, 1.38, 0.66);
  eyeLeft.rotation.x = Math.PI / 2;
  beanGroup.add(eyeLeft);

  const eyeRight = eyeLeft.clone();
  eyeRight.position.set(0.14, 1.38, 0.66);
  beanGroup.add(eyeRight);

  // Brazos
  const armGeo = new THREE.SphereGeometry(0.2, 12, 12);
  armGeo.scale(1, 1.6, 1);
  const armLeft = new THREE.Mesh(armGeo, bodyMat);
  armLeft.position.set(-0.78, 1.15, 0);
  beanGroup.add(armLeft);

  const armRight = new THREE.Mesh(armGeo, bodyMat);
  armRight.position.set(0.78, 1.15, 0);
  beanGroup.add(armRight);

  // Patitas
  const footGeo = new THREE.SphereGeometry(0.24, 12, 12);
  footGeo.scale(1, 0.7, 1.4);
  const footMat = new THREE.MeshLambertMaterial({ color: 0xffffff });
  const footLeft = new THREE.Mesh(footGeo, footMat);
  footLeft.position.set(-0.35, 0.25, 0.05);
  beanGroup.add(footLeft);

  const footRight = new THREE.Mesh(footGeo, footMat);
  footRight.position.set(0.35, 0.25, 0.05);
  beanGroup.add(footRight);

  // ACCESORIOS SEGÚN EL ROL
  if (hatType === 'wizard') {
    // Sombrero de mago (Davymat)
    const hatGeo = new THREE.ConeGeometry(0.45, 0.85, 16);
    const hatMat = new THREE.MeshLambertMaterial({ color: 0xfacc15 });
    const hat = new THREE.Mesh(hatGeo, hatMat);
    hat.position.set(0, 2.15, 0);
    hat.rotation.z = -0.15;
    beanGroup.add(hat);
  } else if (hatType === 'accountant') {
    // Visera verde de contador (Fondo Vecinos)
    const visorHatGeo = new THREE.CylinderGeometry(0.7, 0.7, 0.08, 16);
    const visorHatMat = new THREE.MeshLambertMaterial({ color: 0x059669 });
    const hat = new THREE.Mesh(visorHatGeo, visorHatMat);
    hat.position.set(0, 1.95, 0.15);
    hat.rotation.x = 0.2;
    beanGroup.add(hat);
  } else if (hatType === 'merchant') {
    // Gorra de tendero / comerciante (E-Commerce)
    const capGeo = new THREE.CylinderGeometry(0.68, 0.68, 0.22, 16);
    const capMat = new THREE.MeshLambertMaterial({ color: 0xdb2777 });
    const cap = new THREE.Mesh(capGeo, capMat);
    cap.position.set(0, 1.98, 0);
    const brimGeo = new THREE.BoxGeometry(0.75, 0.06, 0.45);
    const brim = new THREE.Mesh(brimGeo, capMat);
    brim.position.set(0, 1.9, 0.5);
    brim.rotation.x = 0.1;
    beanGroup.add(cap);
    beanGroup.add(brim);
  } else if (hatType === 'party') {
    // Sombrero fiestero con pompón (Stand)
    const partyHatGeo = new THREE.ConeGeometry(0.35, 0.8, 16);
    const partyHatMat = new THREE.MeshLambertMaterial({ color: 0x0284c7 });
    const partyHat = new THREE.Mesh(partyHatGeo, partyHatMat);
    partyHat.position.set(0, 2.15, 0);
    const pomGeo = new THREE.SphereGeometry(0.14, 8, 8);
    const pomMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
    const pom = new THREE.Mesh(pomGeo, pomMat);
    pom.position.set(0, 2.58, 0);
    beanGroup.add(partyHat);
    beanGroup.add(pom);
  } else if (hatType === 'quant') {
    // Visera cibernética / gafas estadísticas (Apuestas)
    const glassGeo = new THREE.BoxGeometry(0.75, 0.14, 0.25);
    const glassMat = new THREE.MeshStandardMaterial({ color: 0xa855f7, emissive: 0x6b21a8, roughness: 0.2 });
    const glasses = new THREE.Mesh(glassGeo, glassMat);
    glasses.position.set(0, 1.45, 0.62);
    beanGroup.add(glasses);
  } else if (hatType === 'coach') {
    // Cinta de entrenamiento atlética estilo Rocky (Crecimiento Personal)
    const bandGeo = new THREE.TorusGeometry(0.66, 0.09, 8, 24);
    bandGeo.rotateX(Math.PI / 2);
    const bandMat = new THREE.MeshLambertMaterial({ color: 0xdc2626 });
    const band = new THREE.Mesh(bandGeo, bandMat);
    band.position.set(0, 1.82, 0);
    beanGroup.add(band);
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

// --- CONSTRUCCIÓN DE TODAS LAS ISLAS (LOS 6 MUNDOS) ---
function buildAllIslands() {
  // ==========================================
  // 1. ISLA: CHATBOTDAVYMAT (Púrpura / IA)
  // ==========================================
  const pos1 = ISLAND_COORDS["CHATBOTDAVYMAT"];
  const isl1 = buildIslandPlatform(pos1.x, pos1.z, 5.2, 0x6366f1);
  isl1.userData = { projectId: "CHATBOTDAVYMAT" };
  islandsMap["CHATBOTDAVYMAT"] = { center: pos1, meshGroup: isl1 };

  // Torre tecnológica
  const towerGeo = new THREE.CylinderGeometry(1.2, 1.5, 3.5, 8);
  const towerMat = new THREE.MeshLambertMaterial({ color: 0x312e81, flatShading: true });
  const tower = new THREE.Mesh(towerGeo, towerMat);
  tower.position.set(pos1.x, 2.15, pos1.z - 2);
  tower.castShadow = true;
  scene.add(tower);

  // Cristal de IA Flotante (Gemini Core)
  const crystalGeo = new THREE.OctahedronGeometry(0.8);
  const crystalMat = new THREE.MeshStandardMaterial({ color: 0x38bdf8, emissive: 0x0284c7, roughness: 0.1, metalness: 0.8 });
  crystalMesh = new THREE.Mesh(crystalGeo, crystalMat);
  crystalMesh.position.set(pos1.x, 4.8, pos1.z - 2);
  scene.add(crystalMesh);

  scene.add(createStylizedTree(pos1.x - 2.5, pos1.z + 1.2, 0.85));
  scene.add(createStylizedTree(pos1.x + 2.2, pos1.z - 1.8, 0.75));

  // Personaje: DavyBot
  const davyBot = createBeanCharacter("DavyBot", 0x4f46e5, 'wizard');
  davyBot.position.set(pos1.x, 0.4, pos1.z + 0.8);
  scene.add(davyBot);

  agentsMap["davy_bot"] = {
    mesh: davyBot,
    projectId: "CHATBOTDAVYMAT",
    baseY: 0.4,
    state: "idle",
    animTime: 0,
    bubbleEl: document.getElementById('bubble-davymat')
  };

  // ==========================================
  // 2. ISLA: E-COMMERCE (Rosa / Marketplace)
  // Conectada directamente a Chatbot DavyMat
  // ==========================================
  const pos2 = ISLAND_COORDS["ECOMMERCE"];
  const isl2 = buildIslandPlatform(pos2.x, pos2.z, 5.0, 0xec4899);
  isl2.userData = { projectId: "ECOMMERCE" };
  islandsMap["ECOMMERCE"] = { center: pos2, meshGroup: isl2 };

  // Tienda / Carpa de Mercado (Market Stall)
  const stallGroup = new THREE.Group();
  const stallBase = new THREE.Mesh(new THREE.BoxGeometry(2.8, 1.4, 1.8), new THREE.MeshLambertMaterial({ color: 0x831843 }));
  stallBase.position.y = 0.7;
  stallGroup.add(stallBase);

  // Techo rayado de tienda (Toldo de Fall Guys)
  const awningGeo = new THREE.CylinderGeometry(1.6, 1.6, 2.2, 8, 1, false, 0, Math.PI);
  awningGeo.rotateZ(Math.PI / 2);
  const awningMat = new THREE.MeshLambertMaterial({ color: 0xf43f5e });
  const awning = new THREE.Mesh(awningGeo, awningMat);
  awning.position.set(0, 2.0, 0);
  stallGroup.add(awning);

  // Cajas de paquetes / productos
  const crateMat = new THREE.MeshLambertMaterial({ color: 0xd97706 });
  for (let i = 0; i < 3; i++) {
    const crate = new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.6, 0.6), crateMat);
    crate.position.set(1.4 + (i * 0.4), 0.3 + (i % 2) * 0.3, -0.6 + i * 0.4);
    stallGroup.add(crate);
  }
  stallGroup.position.set(pos2.x, 0.4, pos2.z - 1.5);
  scene.add(stallGroup);

  // Personaje: ShopBot
  const shopBot = createBeanCharacter("ShopBot", 0xf43f5e, 'merchant');
  shopBot.position.set(pos2.x, 0.4, pos2.z + 1.0);
  scene.add(shopBot);

  agentsMap["ecom_bot"] = {
    mesh: shopBot,
    projectId: "ECOMMERCE",
    baseY: 0.4,
    state: "idle",
    animTime: 0,
    bubbleEl: document.getElementById('bubble-ecommerce')
  };

  // --- PUENTE Y DRON AUTÓNOMO ENTRE DAVYMAT Y E-COMMERCE ---
  // Puente con pasarela luminosa
  const bridgePoints = 7;
  for (let i = 1; i < bridgePoints; i++) {
    const t = i / bridgePoints;
    const px = THREE.MathUtils.lerp(pos1.x, pos2.x, t);
    const pz = THREE.MathUtils.lerp(pos1.z, pos2.z, t);
    const stepMesh = new THREE.Mesh(
      new THREE.BoxGeometry(1.0, 0.2, 1.0),
      new THREE.MeshLambertMaterial({ color: 0xa855f7 })
    );
    stepMesh.position.set(px, 0.2 + Math.sin(t * Math.PI) * 0.6, pz);
    scene.add(stepMesh);
  }

  // Dron de entrega flotante que viaja continuamente entre Davymat y E-Commerce
  deliveryDrone = new THREE.Group();
  const droneBody = new THREE.Mesh(new THREE.SphereGeometry(0.35, 12, 12), new THREE.MeshStandardMaterial({ color: 0xffffff, metalness: 0.8 }));
  const droneRing = new THREE.Mesh(new THREE.TorusGeometry(0.45, 0.05, 8, 20), new THREE.MeshBasicMaterial({ color: 0x38bdf8 }));
  droneRing.rotateX(Math.PI / 2);
  const droneBox = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.3, 0.3), new THREE.MeshLambertMaterial({ color: 0xf59e0b }));
  droneBox.position.y = -0.4;
  deliveryDrone.add(droneBody);
  deliveryDrone.add(droneRing);
  deliveryDrone.add(droneBox);
  deliveryDrone.position.set(pos1.x, 2.5, pos1.z);
  scene.add(deliveryDrone);

  // ==========================================
  // 3. ISLA: STAND (Azul El Campín / Eventos Masivos)
  // ==========================================
  const pos3 = ISLAND_COORDS["STAND"];
  const isl3 = buildIslandPlatform(pos3.x, pos3.z, 5.2, 0x0284c7);
  isl3.userData = { projectId: "STAND" };
  islandsMap["STAND"] = { center: pos3, meshGroup: isl3 };

  // Escenario / Stand de Eventos
  const standGroup = new THREE.Group();
  // Marco fotomatón photocall gigante
  const frameGeo = new THREE.BoxGeometry(3.6, 2.8, 0.2);
  const frameMat = new THREE.MeshLambertMaterial({ color: 0x0369a1 });
  const photoFrame = new THREE.Mesh(frameGeo, frameMat);
  photoFrame.position.set(0, 1.8, -1.8);
  standGroup.add(photoFrame);

  // Banderines de Millonarios (Azul y Blanco)
  for (let b = -1.5; b <= 1.5; b += 0.6) {
    const banner = new THREE.Mesh(
      new THREE.ConeGeometry(0.22, 0.5, 3),
      new THREE.MeshLambertMaterial({ color: Math.abs(b) % 1.2 < 0.3 ? 0xffffff : 0x1d4ed8 })
    );
    banner.rotation.z = Math.PI;
    banner.position.set(b, 3.2, -1.7);
    standGroup.add(banner);
  }

  // Cámara fotográfica retro en trípode
  const tripodMat = new THREE.MeshLambertMaterial({ color: 0x1f2937 });
  for (let leg = 0; leg < 3; leg++) {
    const l = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 1.6), tripodMat);
    l.position.set(Math.cos(leg * 2.1) * 0.4, 0.8, -0.4 + Math.sin(leg * 2.1) * 0.4);
    l.rotation.z = Math.cos(leg * 2.1) * 0.25;
    standGroup.add(l);
  }
  const camBody = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.5, 0.5), new THREE.MeshLambertMaterial({ color: 0x475569 }));
  camBody.position.set(0, 1.6, -0.4);
  const camLens = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.2, 0.3, 16), new THREE.MeshLambertMaterial({ color: 0x0f172a }));
  camLens.rotateX(Math.PI / 2);
  camLens.position.set(0, 1.6, -0.15);
  standGroup.add(camBody);
  standGroup.add(camLens);

  // Luz de Flash fotográfico
  flashLight = new THREE.PointLight(0xffffff, 0, 8);
  flashLight.position.set(0, 2.0, -0.2);
  standGroup.add(flashLight);

  // Barril de cerveza promocional
  const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.45, 0.9, 12), new THREE.MeshLambertMaterial({ color: 0x78350f }));
  barrel.position.set(-1.8, 0.5, 0.2);
  standGroup.add(barrel);

  standGroup.position.set(pos3.x, 0.4, pos3.z);
  scene.add(standGroup);

  // Personaje: PromoBean
  const promoBean = createBeanCharacter("PromoBean", 0x38bdf8, 'party');
  promoBean.position.set(pos3.x + 0.6, 0.4, pos3.z + 1.0);
  scene.add(promoBean);

  agentsMap["stand_promoter"] = {
    mesh: promoBean,
    projectId: "STAND",
    baseY: 0.4,
    state: "idle",
    animTime: 0,
    bubbleEl: document.getElementById('bubble-stand')
  };

  // ==========================================
  // 4. ISLA: APUESTASDEPORTIVAS (Púrpura / Probabilidad IA)
  // ==========================================
  const pos4 = ISLAND_COORDS["APUESTASDEPORTIVAS"];
  const isl4 = buildIslandPlatform(pos4.x, pos4.z, 5.0, 0x8b5cf6);
  isl4.userData = { projectId: "APUESTASDEPORTIVAS" };
  islandsMap["APUESTASDEPORTIVAS"] = { center: pos4, meshGroup: isl4 };

  // Centro de Análisis Cuántico / Columnas de Gráficas de Probabilidad
  const quantGroup = new THREE.Group();
  const heights = [1.2, 2.2, 1.6, 2.8, 2.0];
  heights.forEach((h, idx) => {
    const bar = new THREE.Mesh(
      new THREE.BoxGeometry(0.45, h, 0.45),
      new THREE.MeshStandardMaterial({ color: 0xc084fc, emissive: 0x581c87, roughness: 0.3 })
    );
    bar.position.set((idx - 2) * 0.7, h / 2, -1.8);
    bar.castShadow = true;
    quantGroup.add(bar);
  });

  // Mini arco de fútbol estilizado
  const goalMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
  const postL = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 1.4), goalMat);
  postL.position.set(-1.2, 0.7, 0.5);
  const postR = postL.clone();
  postR.position.x = 1.2;
  const crossbar = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 2.45), goalMat);
  crossbar.rotateZ(Math.PI / 2);
  crossbar.position.set(0, 1.4, 0.5);
  quantGroup.add(postL);
  quantGroup.add(postR);
  quantGroup.add(crossbar);

  // Prisma de Probabilidad Flotante
  const prismGeo = new THREE.IcosahedronGeometry(0.7, 0);
  const prismMat = new THREE.MeshStandardMaterial({ color: 0xf43f5e, emissive: 0x9f1239, wireframe: true });
  oddsPrismMesh = new THREE.Mesh(prismGeo, prismMat);
  oddsPrismMesh.position.set(0, 3.8, -1.5);
  quantGroup.add(oddsPrismMesh);

  quantGroup.position.set(pos4.x, 0.4, pos4.z);
  scene.add(quantGroup);

  // Personaje: QuantBean
  const quantBean = createBeanCharacter("QuantBean", 0xa855f7, 'quant');
  quantBean.position.set(pos4.x, 0.4, pos4.z + 1.2);
  scene.add(quantBean);

  agentsMap["quant_bot"] = {
    mesh: quantBean,
    projectId: "APUESTASDEPORTIVAS",
    baseY: 0.4,
    state: "idle",
    animTime: 0,
    bubbleEl: document.getElementById('bubble-apuestas')
  };

  // ==========================================
  // 5. ISLA: CRECIMIENTO PERSONAL (RPG DE VIDA)
  // Isla Doble con 2 Mini-Ciudades:
  // - NUTRICIÓN Y GYM (Izquierda)
  // - ENGLISH TRAINING (Derecha)
  // ==========================================
  const pos5 = ISLAND_COORDS["CRECIMIENTO_PERSONAL"];
  const isl5 = buildIslandPlatform(pos5.x, pos5.z, 6.2, 0xf97316, true);
  isl5.userData = { projectId: "CRECIMIENTO_PERSONAL" };
  islandsMap["CRECIMIENTO_PERSONAL"] = { center: pos5, meshGroup: isl5 };

  const lifeGroup = new THREE.Group();

  // --- CIUDADELA 1: NUTRICIÓN Y GYM (IZQUIERDA) ---
  const gymZone = new THREE.Group();
  // Barra olímpica gigante con discos
  const barGeo = new THREE.CylinderGeometry(0.06, 0.06, 2.6);
  barGeo.rotateZ(Math.PI / 2);
  const barMesh = new THREE.Mesh(barGeo, new THREE.MeshStandardMaterial({ color: 0x94a3b8, metalness: 0.9 }));
  barMesh.position.set(0, 0.55, 0);
  gymZone.add(barMesh);

  // Discos de pesas (rojos / negros)
  [-1.0, -1.15, 1.0, 1.15].forEach(xOffset => {
    const plate = new THREE.Mesh(
      new THREE.CylinderGeometry(0.45, 0.45, 0.1, 16),
      new THREE.MeshLambertMaterial({ color: 0xdc2626 })
    );
    plate.rotateZ(Math.PI / 2);
    plate.position.set(xOffset, 0.55, 0);
    gymZone.add(plate);
  });

  // Termo / Shaker de proteína gigante
  const shakerBody = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.18, 0.7, 12), new THREE.MeshLambertMaterial({ color: 0x22c55e }));
  shakerBody.position.set(-1.8, 0.4, 0.6);
  gymZone.add(shakerBody);

  // Banco de pesas
  const bench = new THREE.Mesh(new THREE.BoxGeometry(1.6, 0.35, 0.6), new THREE.MeshLambertMaterial({ color: 0x111827 }));
  bench.position.set(0, 0.2, -1.2);
  gymZone.add(bench);

  gymZone.position.set(-3.5, 0, 0);
  lifeGroup.add(gymZone);

  // Divisorio de sub-ciudades (Camino de adoquines central)
  for (let step = -2.5; step <= 2.5; step += 0.8) {
    const stone = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.08, 0.6), new THREE.MeshLambertMaterial({ color: 0xffedd5 }));
    stone.position.set(0, 0.05, step);
    lifeGroup.add(stone);
  }

  // --- CIUDADELA 2: ENGLISH TRAINING (DERECHA) ---
  const englishZone = new THREE.Group();
  // Cabina telefónica británica / Torre de Academia
  const boothBody = new THREE.Mesh(new THREE.BoxGeometry(1.2, 2.4, 1.2), new THREE.MeshLambertMaterial({ color: 0xdc2626 }));
  boothBody.position.set(0, 1.2, -1.0);
  const boothDome = new THREE.Mesh(new THREE.SphereGeometry(0.65, 16, 8, 0, Math.PI * 2, 0, Math.PI / 2), new THREE.MeshLambertMaterial({ color: 0xb91c1c }));
  boothDome.position.set(0, 2.4, -1.0);
  englishZone.add(boothBody);
  englishZone.add(boothDome);

  // Libro gigante abierto de gramática y vocabulario
  const bookCover = new THREE.Mesh(new THREE.BoxGeometry(1.6, 0.15, 1.1), new THREE.MeshLambertMaterial({ color: 0x1e3a8a }));
  bookCover.position.set(0.6, 0.25, 0.8);
  const bookPages = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.2, 0.95), new THREE.MeshLambertMaterial({ color: 0xf8fafc }));
  bookPages.position.set(0.6, 0.35, 0.8);
  englishZone.add(bookCover);
  englishZone.add(bookPages);

  englishZone.position.set(3.5, 0, 0);
  lifeGroup.add(englishZone);

  lifeGroup.position.set(pos5.x, 0.4, pos5.z);
  scene.add(lifeGroup);

  // Personaje: Coach Frijol (Sensei en el centro)
  const coachBean = createBeanCharacter("Coach Frijol", 0xf97316, 'coach');
  coachBean.position.set(pos5.x, 0.4, pos5.z + 1.2);
  scene.add(coachBean);

  agentsMap["coach_bean"] = {
    mesh: coachBean,
    projectId: "CRECIMIENTO_PERSONAL",
    baseY: 0.4,
    state: "idle",
    animTime: 0,
    bubbleEl: document.getElementById('bubble-crecimiento')
  };

  // ==========================================
  // 6. ISLA: FONDOVECINOSDELAMESA (Esmeralda / Finanzas)
  // ==========================================
  const pos6 = ISLAND_COORDS["FONDOVECINOSDELAMESA"];
  const isl6 = buildIslandPlatform(pos6.x, pos6.z, 5.2, 0x10b981);
  isl6.userData = { projectId: "FONDOVECINOSDELAMESA" };
  islandsMap["FONDOVECINOSDELAMESA"] = { center: pos6, meshGroup: isl6 };

  // Bóveda / Banco
  const vaultBuilding = new THREE.Group();
  const vaultBody = new THREE.Mesh(new THREE.BoxGeometry(3, 2.2, 2.4), new THREE.MeshLambertMaterial({ color: 0x065f46 }));
  vaultBody.position.y = 1.5;
  vaultBuilding.add(vaultBody);

  const roof = new THREE.Mesh(new THREE.ConeGeometry(2.5, 1.2, 4), new THREE.MeshLambertMaterial({ color: 0xd97706 }));
  roof.rotateY(Math.PI / 4);
  roof.position.y = 3.2;
  vaultBuilding.add(roof);

  vaultBuilding.position.set(pos6.x, 0.4, pos6.z - 2);
  scene.add(vaultBuilding);

  // Pila de Monedas
  const coinsGroup = new THREE.Group();
  const coinGeo = new THREE.CylinderGeometry(0.3, 0.3, 0.1, 16);
  const coinMat = new THREE.MeshStandardMaterial({ color: 0xfbbf24, metalness: 0.8, roughness: 0.3 });
  for (let i = 0; i < 6; i++) {
    const coin = new THREE.Mesh(coinGeo, coinMat);
    coin.position.set((Math.random() - 0.5) * 0.7, i * 0.09, (Math.random() - 0.5) * 0.7);
    coinsGroup.add(coin);
  }
  coinsGroup.position.set(pos6.x - 1.6, 0.5, pos6.z + 0.5);
  scene.add(coinsGroup);

  scene.add(createStylizedTree(pos6.x + 2.5, pos6.z + 1.2, 0.85));

  // Personaje: Don Frijol
  const fondoBot = createBeanCharacter("Don Frijol", 0xf59e0b, 'accountant');
  fondoBot.position.set(pos6.x, 0.4, pos6.z + 0.8);
  scene.add(fondoBot);

  agentsMap["fondo_accountant"] = {
    mesh: fondoBot,
    projectId: "FONDOVECINOSDELAMESA",
    baseY: 0.4,
    state: "idle",
    animTime: 0,
    bubbleEl: document.getElementById('bubble-fondo')
  };

  // Seleccionar inicialmente a DavyBot sin salto
  selectAgent("davy_bot", false, false);
}

// --- SISTEMA DE VIAJE RÁPIDO DE CÁMARA (FOCUS EN ISLA) ---
function focusIsland(projectId) {
  const info = islandsMap[projectId];
  if (!info) return;

  selectedProject = projectId;
  audio.playClick();

  // Actualizar chips visuales en el sub-HUD
  document.querySelectorAll('.island-chip').forEach(chip => {
    chip.classList.toggle('active', chip.getAttribute('onclick').includes(projectId));
  });

  // Encontrar el agente de esa isla y seleccionarlo (con salto de saludo)
  const foundAgent = Object.entries(agentsMap).find(([k, v]) => v.projectId === projectId);
  if (foundAgent) {
    selectAgent(foundAgent[0], false, true);
  }

  // Animación suave de cámara hacia la isla
  const targetX = info.center.x;
  const targetZ = info.center.z;
  
  // Guardamos animación simple en controles
  controls.target.set(targetX, 2, targetZ);
  camera.position.set(targetX, 20, targetZ + 22);
  controls.update();
}

// --- SISTEMA DE SELECCIÓN E INSPECCIÓN (THE SIMS + AGE OF EMPIRES) ---
function selectAgent(agentId, playSound = true, triggerJump = true) {
  const agentData = agentsMap[agentId];
  if (!agentData) return;

  selectedProject = agentData.projectId;
  selectionRing.position.set(agentData.mesh.position.x, 0.42, agentData.mesh.position.z);
  if (playSound) audio.playClick();

  // Salto de saludo al hacer clic (reconocimiento interactivo)
  if (triggerJump) {
    agentData.state = "celebrating";
    setTimeout(() => {
      if (agentData.state === "celebrating") {
        agentData.state = "idle";
      }
    }, 1600);
  }

  // Actualizar chip activo
  document.querySelectorAll('.island-chip').forEach(chip => {
    chip.classList.toggle('active', chip.getAttribute('onclick').includes(selectedProject));
  });

  updateSimsCard();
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
      // Si hizo clic en un personaje
      for (const [id, ag] of Object.entries(agentsMap)) {
        if (hit.object === ag.mesh || ag.mesh.children.includes(hit.object) || hit.object.parent === ag.mesh.userData.fullBody) {
          selectAgent(id);
          return;
        }
      }
      // Si hizo clic en la plataforma de una isla
      let obj = hit.object;
      while (obj.parent && obj.parent !== scene) {
        if (obj.userData && obj.userData.projectId) {
          const proj = obj.userData.projectId;
          const foundAgent = Object.entries(agentsMap).find(([k, v]) => v.projectId === proj);
          if (foundAgent) selectAgent(foundAgent[0]);
          return;
        }
        obj = obj.parent;
      }
    }
  }
}

// --- ACTUALIZACIÓN DE LA TARJETA THE SIMS CON CHECKLIST INTERACTIVO ---
function updateSimsCard() {
  if (!worldState || !worldState.projects[selectedProject]) return;
  const proj = worldState.projects[selectedProject];
  const agent = proj.agents ? proj.agents[0] : null;

  document.getElementById('sims-name').innerText = agent ? agent.name : proj.name;
  document.getElementById('sims-role').innerText = proj.badge || "Agente Autónomo";
  document.getElementById('sims-project-name').innerText = proj.name;
  document.getElementById('sims-mood').innerText = agent ? agent.mood : "Operativo";
  document.getElementById('sims-task-text').innerText = agent ? agent.current_task : "Esperando órdenes";
  document.getElementById('sims-tokens').innerText = (proj.tokens_today || 0).toLocaleString();
  document.getElementById('sims-messages').innerText = proj.messages_today || 0;

  // Etiqueta de Etapa (Producción vs En Desarrollo)
  const stageEl = document.getElementById('sims-stage');
  stageEl.innerText = proj.stage || "En Desarrollo";
  if (proj.stage && proj.stage.includes("Producción")) {
    stageEl.className = "stage-tag production";
  } else {
    stageEl.className = "stage-tag";
  }

  // Color del Plumbob según estado
  const plumbob = document.getElementById('sims-plumbob');
  if (proj.status === "error") {
    plumbob.style.background = "#ef4444";
  } else if (proj.status === "working") {
    plumbob.style.background = "#38bdf8";
  } else {
    plumbob.style.background = "#34d399";
  }

  // Renderizar Checklist interactivo
  renderChecklist(proj);

  // Renderizar logs
  const logsContainer = document.getElementById('sims-logs');
  logsContainer.innerHTML = '';
  (proj.logs || []).slice(0, 8).forEach(log => {
    const logEl = document.createElement('div');
    logEl.className = `log-item ${log.type || 'info'}`;
    logEl.innerHTML = `<span class="log-time">[${log.time}]</span> <span>${log.text}</span>`;
    logsContainer.appendChild(logEl);
  });

  document.getElementById('sims-card').classList.remove('hidden');
}

function renderChecklist(proj) {
  const container = document.getElementById('checklist-items-container');
  container.innerHTML = '';

  const checklist = proj.checklist || [];
  if (checklist.length === 0) {
    document.getElementById('sims-checklist-section').style.display = 'none';
    return;
  }

  document.getElementById('sims-checklist-section').style.display = 'flex';

  const total = checklist.length;
  const completed = checklist.filter(item => item.done).length;
  const pct = Math.round((completed / total) * 100);

  document.getElementById('checklist-title-text').innerText = proj.id === "CRECIMIENTO_PERSONAL" ? "Hábitos & Metas Diarias" : "Hitos de Desarrollo";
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
  document.getElementById('sims-card').classList.add('hidden');
}

// --- ACTUALIZACIÓN DE GLOBOS DE DIÁLOGO EN 3D ---
function updateSpeechBubbles() {
  const tempVec = new THREE.Vector3();
  for (const [id, ag] of Object.entries(agentsMap)) {
    if (!ag.bubbleEl) continue;
    ag.mesh.getWorldPosition(tempVec);
    tempVec.y += 2.8;
    tempVec.project(camera);

    if (tempVec.z > 1) {
      ag.bubbleEl.style.display = 'none';
      continue;
    }

    const x = (tempVec.x * 0.5 + 0.5) * window.innerWidth;
    const y = (-(tempVec.y * 0.5) + 0.5) * window.innerHeight;

    ag.bubbleEl.style.left = `${x}px`;
    ag.bubbleEl.style.top = `${y}px`;
    ag.bubbleEl.style.display = 'block';
  }
}

// --- PARTÍCULAS VOLADORAS DE TOKENS (+300 🪙) ---
function spawnTokenFlyText(agentId, amount) {
  const ag = agentsMap[agentId];
  if (!ag) return;
  const tempVec = new THREE.Vector3();
  ag.mesh.getWorldPosition(tempVec);
  tempVec.y += 2.0;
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

// --- BUCLE DE ANIMACIÓN Y RENDER ---
let clock = new THREE.Clock();

function animate() {
  requestAnimationFrame(animate);
  const delta = clock.getDelta();
  const time = clock.getElapsedTime();

  controls.update();

  // Rotación del cristal de Gemini
  if (crystalMesh) {
    crystalMesh.rotation.y = time * 1.2;
    crystalMesh.position.y = 4.8 + Math.sin(time * 2) * 0.15;
  }

  // Rotación del prisma de apuestas deportivas
  if (oddsPrismMesh) {
    oddsPrismMesh.rotation.x = time * 1.0;
    oddsPrismMesh.rotation.y = time * 1.4;
    oddsPrismMesh.position.y = 3.8 + Math.sin(time * 2.5) * 0.18;
  }

  // Dron de entrega viajando entre Davymat (-9, -2) y E-Commerce (-11, 10)
  if (deliveryDrone) {
    const cycle = (Math.sin(time * 0.8) + 1) / 2; // de 0 a 1
    const p1 = ISLAND_COORDS["CHATBOTDAVYMAT"];
    const p2 = ISLAND_COORDS["ECOMMERCE"];
    deliveryDrone.position.x = THREE.MathUtils.lerp(p1.x, p2.x, cycle);
    deliveryDrone.position.z = THREE.MathUtils.lerp(p1.z, p2.z, cycle);
    deliveryDrone.position.y = 2.4 + Math.sin(time * 3) * 0.2;
    deliveryDrone.rotation.y = time * 2;
  }

  // Destello fotográfico ocasional en el Stand
  if (flashLight) {
    flashLight.intensity = Math.sin(time * 4) > 0.95 ? 2.5 : 0;
  }

  // Nubes flotantes a la deriva
  floatingClouds.forEach(cloud => {
    cloud.position.x += cloud.userData.speed;
    if (cloud.position.x > 55) cloud.position.x = -55;
  });

  // Animaciones de frijolitos de Fall Guys
  for (const [id, ag] of Object.entries(agentsMap)) {
    const mesh = ag.mesh;
    const fullBody = mesh.userData.fullBody;
    const armL = mesh.userData.armLeft;
    const armR = mesh.userData.armRight;

    if (ag.state === "error") {
      mesh.rotation.x = THREE.MathUtils.lerp(mesh.rotation.x, Math.PI / 2.3, 0.1);
      mesh.position.y = THREE.MathUtils.lerp(mesh.position.y, 0.15, 0.1);
      fullBody.rotation.z = Math.sin(time * 15) * 0.1;
    } else if (ag.state === "celebrating") {
      mesh.rotation.x = THREE.MathUtils.lerp(mesh.rotation.x, 0, 0.1);
      mesh.position.y = ag.baseY + Math.abs(Math.sin(time * 8)) * 1.5;
      mesh.rotation.y += 0.15;
      armL.rotation.z = Math.sin(time * 12) * 0.8 + 0.5;
      armR.rotation.z = -Math.sin(time * 12) * 0.8 - 0.5;
    } else if (ag.state === "working") {
      mesh.rotation.x = THREE.MathUtils.lerp(mesh.rotation.x, 0, 0.1);
      mesh.rotation.y = 0;
      mesh.position.y = ag.baseY + Math.abs(Math.sin(time * 12)) * 0.35;
      armL.rotation.x = Math.sin(time * 14) * 0.7;
      armR.rotation.x = -Math.sin(time * 14) * 0.7;
      fullBody.scale.y = 1 + Math.sin(time * 12) * 0.08;
    } else {
      mesh.rotation.x = THREE.MathUtils.lerp(mesh.rotation.x, 0, 0.1);
      mesh.rotation.y = 0;
      mesh.position.y = ag.baseY;
      fullBody.scale.y = 1 + Math.sin(time * 2.5) * 0.04;
      armL.rotation.z = Math.sin(time * 2.5) * 0.08;
      armR.rotation.z = -Math.sin(time * 2.5) * 0.08;
    }
  }

  updateSpeechBubbles();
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
    console.log("⚡ Conectado al Hub Central PROYECTSWORD.");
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

  // Salto de festejo en el aldeano al completar o marcar un hito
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

  // Encontrar agente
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

function resetCamera() {
  controls.target.set(0, 2, 4);
  camera.position.set(0, 32, 40);
  controls.update();
}

// --- INICIALIZACIÓN ---
window.addEventListener('DOMContentLoaded', () => {
  initScene();
  animate();
  connectWebSocket();
});
