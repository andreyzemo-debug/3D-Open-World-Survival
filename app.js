/* ===================== LAST HORIZON ===================== */
/* Full single-player 3D survival game built on Three.js     */
import * as THREE from 'https://cdn.jsdelivr.net/npm/three@0.160.0/build/three.module.js';
(function () {
"use strict";

/* ---------- GLOBAL STATE ---------- */
const SAVE_KEY = "lastHorizonSave_v1";
const SETTINGS_KEY = "lastHorizonSettings_v1";

let scene, camera, renderer, clock;
let sun, ambientLight, hemiLight, moonLight, stars, rainParticles = null;
let groundMesh, waterMesh;
let audioCtx = null, masterGain, sfxGain, ambientGain, windSource, rainSource;

const keys = {};
let mouseLocked = false;
let paused = true;
let gameStarted = false;
let gameOver = false;
let victory = false;

const settings = {
  sensitivity: 1.6,
  fov: 75,
  masterVol: 0.8,
  ambientVol: 0.5,
  sfxVol: 0.8,
  quality: "medium",
  invertY: false
};

const world = {
  trees: [], rocks: [], bushes: [], chests: [], bandits: [], animals: [],
  questMarkers: [], placed: [], vehicle: null, bunkerDoor: null, terminal: null,
  lastHorizonBeacon: null
};

const ZONES = {
  city:    { x: 180, z: 0,    r: 65, name: "Destroyed City", color: "#8a8a8a" },
  mountains: { x: -220, z: -180, r: 110, name: "Mountains", color: "#7d8fa0" },
  lake:    { x: 90, z: -120, r: 42, name: "Lake", color: "#3d7fa8" },
  base:    { x: -180, z: 150, r: 55, name: "Military Base", color: "#5a6b47" },
  bunker:  { x: 20, z: -190, r: 20, name: "Bunker", color: "#3a3a3a" },
  gas:     { x: 40, z: 40,   r: 18, name: "Gas Station", color: "#b04a3a" },
  village: { x: -120, z: -40, r: 45, name: "Village", color: "#a08052" },
  cave1:   { x: -260, z: -140, r: 15, name: "Cave", color: "#2a2a2a" },
  cave2:   { x: -180, z: -240, r: 15, name: "Cave", color: "#2a2a2a" },
  horizon: { x: 420, z: 360, r: 35, name: "Last Horizon", color: "#8fd0a0" },
  spawn:   { x: 0, z: 0, r: 20, name: "Camp", color: "#e7c98a" }
};

/* ---------- PLAYER ---------- */
const player = {
  pos: new THREE.Vector3(0, 0, 6),
  yaw: 0, pitch: -0.15,
  velY: 0, onGround: true,
  height: 1.7, crouchHeight: 1.0,
  sprinting: false, crouching: false,
  health: 100, maxHealth: 100,
  hunger: 100, thirst: 100, stamina: 100, maxStamina: 100,
  maxSlots: 12,
  inventory: [], // {id,name,icon,qty,type}
  hotbar: [null, null, null, null, null],
  selectedHotbar: 0,
  hasAxe: false,
  equippedLight: false,
  day: 1,
  kills: 0,
  gathered: { wood: 0, stone: 0, food: 0, water: 0 },
  lootOpened: 0,
  built: 0,
  checkpoint: new THREE.Vector3(0, 0, 6)
};

const questFlags = {};
const achievementFlags = {};
let activeQuestId = null;

/* ---------- ITEM DEFINITIONS ---------- */
const ITEM_DEFS = {
  wood:      { name: "Wood", icon: "🪵", type: "resource" },
  stone:     { name: "Stone", icon: "🪨", type: "resource" },
  food:      { name: "Food", icon: "🍓", type: "resource" },
  water:     { name: "Raw Water", icon: "💧", type: "resource" },
  purewater: { name: "Purified Water", icon: "🧴", type: "consumable" },
  fiber:     { name: "Fiber", icon: "🌾", type: "resource" },
  scrap:     { name: "Scrap Metal", icon: "⚙️", type: "resource" },
  axe:       { name: "Stone Axe", icon: "🪓", type: "tool" },
  bandage:   { name: "Bandage", icon: "🩹", type: "consumable" },
  torch:     { name: "Torch", icon: "🔦", type: "tool" },
  campfire:  { name: "Campfire Kit", icon: "🔥", type: "building" },
  wall:      { name: "Wooden Wall", icon: "🧱", type: "building" },
  backpack:  { name: "Backpack Upgrade", icon: "🎒", type: "special" },
  keycard:   { name: "Bunker Keycard", icon: "🔑", type: "quest" }
};

const RECIPES = [
  { id: "axe", name: "Stone Axe", need: { wood: 5, stone: 3 }, out: "axe", qty: 1, desc: "Doubles wood gathered per chop." },
  { id: "bandage", name: "Bandage", need: { fiber: 3 }, out: "bandage", qty: 2, desc: "Restores 30 health." },
  { id: "torch", name: "Torch", need: { wood: 2, scrap: 1 }, out: "torch", qty: 1, desc: "Lights your way at night." },
  { id: "campfire", name: "Campfire Kit", need: { wood: 8, stone: 4 }, out: "campfire", qty: 1, desc: "Place it to warm up & regen stamina nearby." },
  { id: "wall", name: "Wooden Wall", need: { wood: 10 }, out: "wall", qty: 1, desc: "A defensive barrier you can place." },
  { id: "purewater", name: "Purified Water", need: { water: 1, wood: 1 }, out: "purewater", qty: 1, desc: "Fully restores thirst, no risk." },
  { id: "backpack", name: "Backpack Upgrade", need: { scrap: 15, fiber: 10 }, out: "backpack", qty: 1, desc: "Permanently +5 inventory slots." }
];

/* ---------- QUESTS ---------- */
const QUESTS = [
  { id: "q1", title: "First Steps", desc: "Gather 5 Wood, 5 Stone, 3 Food and 3 Water to survive.",
    check: () => player.gathered.wood >= 5 && player.gathered.stone >= 5 && player.gathered.food >= 3 && player.gathered.water >= 3,
    reward: () => { toast("Quest complete: First Steps"); giveItem("scrap", 3); } },
  { id: "q2", title: "Shelter", desc: "Craft and place a Campfire.",
    check: () => world.placed.some(p => p.type === "campfire"),
    reward: () => { toast("Quest complete: Shelter"); giveItem("fiber", 5); } },
  { id: "q3", title: "Scavenger", desc: "Open 3 loot chests scattered across the world.",
    check: () => player.lootOpened >= 3,
    reward: () => { toast("Quest complete: Scavenger"); giveItem("scrap", 5); } },
  { id: "q4", title: "The Ruins", desc: "Travel to the Destroyed City and survey the damage.",
    check: () => distXZ(player.pos, ZONES.city) < ZONES.city.r,
    reward: () => { toast("Quest complete: The Ruins"); giveItem("scrap", 4); } },
  { id: "q5", title: "Old Iron", desc: "Repair the abandoned vehicle in the Village (needs 10 scrap, 5 wood).",
    check: () => questFlags.vehicleRepaired === true,
    reward: () => { toast("Quest complete: Old Iron"); unlockAchievement("grease"); } },
  { id: "q6", title: "Chain of Command", desc: "Reach the Military Base and defeat 2 bandits.",
    check: () => questFlags.banditsKilledAtBase >= 2,
    reward: () => { toast("Quest complete: Chain of Command"); giveItem("scrap", 6); } },
  { id: "q7", title: "Descent", desc: "Enter the Underground Bunker and access the terminal.",
    check: () => questFlags.terminalRead === true,
    reward: () => { toast("Quest complete: Descent"); unlockAchievement("storyteller"); } },
  { id: "q8", title: "Last Horizon", desc: "Journey far east to find the legendary safe zone.",
    check: () => distXZ(player.pos, ZONES.horizon) < ZONES.horizon.r,
    reward: () => { triggerVictory(); } }
];

/* ---------- ACHIEVEMENTS ---------- */
const ACHIEVEMENTS = [
  { id: "firstblood", name: "First Blood", desc: "Defeat your first enemy.", icon: "⚔️", check: () => player.kills >= 1 },
  { id: "woodsman", name: "Woodsman", desc: "Gather 50 wood.", icon: "🪵", check: () => player.gathered.wood >= 50 },
  { id: "miner", name: "Miner", desc: "Gather 50 stone.", icon: "🪨", check: () => player.gathered.stone >= 50 },
  { id: "survivor", name: "Survivor", desc: "Survive to Day 2.", icon: "🌅", check: () => player.day >= 2 },
  { id: "architect", name: "Architect", desc: "Place 5 structures.", icon: "🏗️", check: () => player.built >= 5 },
  { id: "grease", name: "Grease Monkey", desc: "Repair the abandoned vehicle.", icon: "🔧", check: () => questFlags.vehicleRepaired === true },
  { id: "storyteller", name: "Storyteller", desc: "Uncover the bunker's secret.", icon: "📖", check: () => questFlags.terminalRead === true },
  { id: "homecoming", name: "Homecoming", desc: "Reach Last Horizon.", icon: "🏁", check: () => victory === true }
];

/* ---------- UTIL ---------- */
function distXZ(a, b) { const dx = a.x - b.x, dz = a.z - b.z; return Math.sqrt(dx * dx + dz * dz); }
function rand(a, b) { return a + Math.random() * (b - a); }
function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }
function $(id) { return document.getElementById(id); }

/* ---------- TERRAIN HEIGHT ---------- */
function terrainHeight(x, z) {
  let h = 2 * Math.sin(x * 0.02) * Math.cos(z * 0.02) + Math.sin(x * 0.05 + z * 0.03) * 1.2;
  const dM = Math.hypot(x - ZONES.mountains.x, z - ZONES.mountains.z);
  h += Math.max(0, 60 - dM * 0.5);
  const dL = Math.hypot(x - ZONES.lake.x, z - ZONES.lake.z);
  if (dL < ZONES.lake.r + 15) h -= Math.max(0, (ZONES.lake.r + 15 - dL)) * 0.35;
  return h;
}

/* ================================================================
   INITIALIZATION
   ================================================================ */
function init() {
  loadSettings();
  simulateLoading();
  buildScene();
  buildWorldContent();
  bindUI();
  bindInput();
  populateCraftingUI();
  populateAchievementsUI();
  clock = new THREE.Clock();
  animate();
}

function simulateLoading() {
  let p = 0;
  const fill = $("loading-bar-fill"), pct = $("loading-percent");
  const iv = setInterval(() => {
    p += rand(6, 18);
    if (p >= 100) {
      p = 100;
      clearInterval(iv);
      setTimeout(() => {
        $("loading-screen").classList.add("hidden");
        $("main-menu").classList.remove("hidden");
      }, 300);
    }
    fill.style.width = p + "%";
    pct.textContent = Math.floor(p) + "%";
  }, 180);
}

function buildScene() {
  scene = new THREE.Scene();
  scene.background = new THREE.Color(0x87b3d1);
  scene.fog = new THREE.FogExp2(0x9fb8c4, 0.0022);

  camera = new THREE.PerspectiveCamera(settings.fov, window.innerWidth / window.innerHeight, 0.1, 2000);

  renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: "high-performance" });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, settings.quality === "high" ? 2 : 1.3));
  renderer.setSize(window.innerWidth, window.innerHeight);
  renderer.shadowMap.enabled = settings.quality !== "low";
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  $("canvas-container").appendChild(renderer.domElement);

  hemiLight = new THREE.HemisphereLight(0xbfd9ff, 0x3a3222, 0.6);
  scene.add(hemiLight);

  ambientLight = new THREE.AmbientLight(0xffffff, 0.35);
  scene.add(ambientLight);

  sun = new THREE.DirectionalLight(0xfff3d6, 1.1);
  sun.position.set(100, 150, 60);
  sun.castShadow = settings.quality !== "low";
  sun.shadow.mapSize.set(2048, 2048);
  sun.shadow.camera.left = -150; sun.shadow.camera.right = 150;
  sun.shadow.camera.top = 150; sun.shadow.camera.bottom = -150;
  sun.shadow.camera.far = 500;
  scene.add(sun);
  scene.add(sun.target);

  moonLight = new THREE.DirectionalLight(0x99aaff, 0);
  moonLight.position.set(-100, 120, -80);
  scene.add(moonLight);

  // Ground
  const segs = 120;
  const geo = new THREE.PlaneGeometry(1400, 1400, segs, segs);
  const posAttr = geo.attributes.position;
  const colors = [];
  for (let i = 0; i < posAttr.count; i++) {
    const lx = posAttr.getX(i), ly = posAttr.getY(i);
    const wz = -ly;
    const h = terrainHeight(lx, wz);
    posAttr.setZ(i, h);
    let c = new THREE.Color(0x3f5a2c);
    const dCity = Math.hypot(lx - ZONES.city.x, wz - ZONES.city.z);
    const dMt = Math.hypot(lx - ZONES.mountains.x, wz - ZONES.mountains.z);
    const dLake = Math.hypot(lx - ZONES.lake.x, wz - ZONES.lake.z);
    if (dLake < ZONES.lake.r + 6) c = new THREE.Color(0x6b5a3a);
    else if (dMt < ZONES.mountains.r * 0.9) c = new THREE.Color(0x6d7469);
    else if (dCity < ZONES.city.r) c = new THREE.Color(0x555248);
    else c.offsetHSL(0, 0, rand(-0.03, 0.03));
    colors.push(c.r, c.g, c.b);
  }
  geo.setAttribute("color", new THREE.Float32BufferAttribute(colors, 3));
  geo.rotateX(-Math.PI / 2);
  geo.computeVertexNormals();
  const groundMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1 });
  groundMesh = new THREE.Mesh(geo, groundMat);
  groundMesh.receiveShadow = true;
  scene.add(groundMesh);

  // Water
  const waterGeo = new THREE.CircleGeometry(ZONES.lake.r, 40);
  const waterMat = new THREE.MeshStandardMaterial({ color: 0x2f6fa0, transparent: true, opacity: 0.85, roughness: 0.15, metalness: 0.3 });
  waterMesh = new THREE.Mesh(waterGeo, waterMat);
  waterMesh.rotation.x = -Math.PI / 2;
  waterMesh.position.set(ZONES.lake.x, -1.4, ZONES.lake.z);
  scene.add(waterMesh);

  // Stars
  const starGeo = new THREE.BufferGeometry();
  const starPos = [];
  for (let i = 0; i < 1200; i++) {
    starPos.push(rand(-800, 800), rand(80, 400), rand(-800, 800));
  }
  starGeo.setAttribute("position", new THREE.Float32BufferAttribute(starPos, 3));
  const starMat = new THREE.PointsMaterial({ color: 0xffffff, size: 1.5, transparent: true, opacity: 0 });
  stars = new THREE.Points(starGeo, starMat);
  scene.add(stars);

  window.addEventListener("resize", onResize);
}

function onResize() {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
}

/* ================================================================
   WORLD CONTENT
   ================================================================ */
function makeTree(x, z) {
  const g = new THREE.Group();
  const trunkH = rand(2.5, 4);
  const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.25, 0.35, trunkH, 6), new THREE.MeshStandardMaterial({ color: 0x4a3524 }));
  trunk.position.y = trunkH / 2;
  trunk.castShadow = true;
  const leaves = new THREE.Mesh(new THREE.ConeGeometry(rand(1.6, 2.4), rand(3, 4.5), 7), new THREE.MeshStandardMaterial({ color: 0x2e5b2e }));
  leaves.position.y = trunkH + 1.4;
  leaves.castShadow = true;
  g.add(trunk, leaves);
  const h = terrainHeight(x, z);
  g.position.set(x, h, z);
  g.userData = { type: "tree", hp: 3, resource: "wood", label: "Chop Tree", removed: false };
  scene.add(g);
  world.trees.push(g);
}

function makeRock(x, z) {
  const geo = new THREE.DodecahedronGeometry(rand(0.7, 1.3), 0);
  const mesh = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ color: 0x777268, roughness: 1 }));
  mesh.castShadow = true; mesh.receiveShadow = true;
  const h = terrainHeight(x, z);
  mesh.position.set(x, h + 0.4, z);
  mesh.rotation.set(rand(0, Math.PI), rand(0, Math.PI), 0);
  mesh.userData = { type: "rock", hp: 3, resource: "stone", label: "Mine Rock", removed: false };
  scene.add(mesh);
  world.rocks.push(mesh);
}

function makeBush(x, z) {
  const mesh = new THREE.Mesh(new THREE.SphereGeometry(rand(0.5, 0.8), 6, 5), new THREE.MeshStandardMaterial({ color: 0x3c6b2e }));
  mesh.castShadow = true;
  const h = terrainHeight(x, z);
  mesh.position.set(x, h + 0.4, z);
  mesh.userData = { type: "bush", hp: 2, resource: "food", label: "Gather Berries", removed: false };
  scene.add(mesh);
  world.bushes.push(mesh);
}

function makeBuilding(x, z, w, d, hgt, color) {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, hgt, d), new THREE.MeshStandardMaterial({ color }));
  const h = terrainHeight(x, z);
  mesh.position.set(x, h + hgt / 2, z);
  mesh.castShadow = true; mesh.receiveShadow = true;
  scene.add(mesh);
  return mesh;
}

function makeChest(x, z) {
  const g = new THREE.Group();
  const base = new THREE.Mesh(new THREE.BoxGeometry(1, 0.6, 0.7), new THREE.MeshStandardMaterial({ color: 0x6b4a2a }));
  base.position.y = 0.3;
  const lid = new THREE.Mesh(new THREE.BoxGeometry(1, 0.2, 0.7), new THREE.MeshStandardMaterial({ color: 0x543a20 }));
  lid.position.y = 0.65;
  g.add(base, lid);
  g.castShadow = true;
  const h = terrainHeight(x, z);
  g.position.set(x, h, z);
  g.userData = { type: "chest", opened: false, label: "Open Chest", lid };
  scene.add(g);
  world.chests.push(g);
}

function makeHumanoid(color) {
  const g = new THREE.Group();
  const body = new THREE.Mesh(new THREE.CylinderGeometry(0.35, 0.4, 1.1, 8), new THREE.MeshStandardMaterial({ color }));
  body.position.y = 1.0;
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.28, 8, 8), new THREE.MeshStandardMaterial({ color: 0xd9b48a }));
  head.position.y = 1.7;
  g.add(body, head);
  g.castShadow = true;
  return g;
}

function makeAnimal(color) {
  const g = new THREE.Group();
  const body = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.6, 0.5), new THREE.MeshStandardMaterial({ color }));
  body.position.y = 0.5;
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.25, 6, 6), new THREE.MeshStandardMaterial({ color }));
  head.position.set(0.6, 0.6, 0);
  g.add(body, head);
  g.castShadow = true;
  return g;
}

function buildWorldContent() {
  // Trees scattered, avoiding zone clearings
  const clearZones = [ZONES.city, ZONES.lake, ZONES.base, ZONES.gas, ZONES.village, ZONES.spawn, ZONES.horizon];
  function inClearing(x, z) { return clearZones.some(z2 => Math.hypot(x - z2.x, z - z2.z) < z2.r * 0.85); }

  for (let i = 0; i < 220; i++) {
    const x = rand(-450, 450), z = rand(-450, 450);
    if (inClearing(x, z)) continue;
    if (Math.hypot(x, z) < 12) continue;
    makeTree(x, z);
  }
  for (let i = 0; i < 90; i++) {
    const x = rand(-450, 450), z = rand(-450, 450);
    if (Math.hypot(x - ZONES.lake.x, z - ZONES.lake.z) < ZONES.lake.r + 10) continue;
    makeRock(x, z);
  }
  for (let i = 0; i < 70; i++) {
    const x = rand(-350, 350), z = rand(-350, 350);
    if (inClearing(x, z)) continue;
    makeBush(x, z);
  }

  // Destroyed City
  for (let i = 0; i < 16; i++) {
    const ang = rand(0, Math.PI * 2), r = rand(8, ZONES.city.r - 5);
    const x = ZONES.city.x + Math.cos(ang) * r, z = ZONES.city.z + Math.sin(ang) * r;
    const bld = makeBuilding(x, z, rand(6, 12), rand(6, 12), rand(6, 22), 0x4a4a46);
    bld.rotation.y = rand(-0.15, 0.15);
  }

  // Military Base (fenced compound)
  makeBuilding(ZONES.base.x, ZONES.base.z, 18, 12, 6, 0x53583f);
  makeBuilding(ZONES.base.x + 20, ZONES.base.z - 10, 8, 8, 5, 0x474b36);
  for (let i = 0; i < 10; i++) {
    const ang = (i / 10) * Math.PI * 2;
    const fx = ZONES.base.x + Math.cos(ang) * ZONES.base.r * 0.9;
    const fz = ZONES.base.z + Math.sin(ang) * ZONES.base.r * 0.9;
    makeBuilding(fx, fz, 0.3, 3, 2.2, 0x30332a);
  }

  // Gas station
  makeBuilding(ZONES.gas.x, ZONES.gas.z, 6, 5, 4, 0xb04a3a);
  makeBuilding(ZONES.gas.x + 5, ZONES.gas.z + 3, 3, 0.6, 3, 0xcccccc).position.y += 3;
  makeBuilding(ZONES.gas.x + 5, ZONES.gas.z + 3, 0.6, 0.6, 2, 0x777777);

  // Village + vehicle
  for (let i = 0; i < 8; i++) {
    const ang = rand(0, Math.PI * 2), r = rand(6, ZONES.village.r - 6);
    const x = ZONES.village.x + Math.cos(ang) * r, z = ZONES.village.z + Math.sin(ang) * r;
    makeBuilding(x, z, rand(3.5, 5), rand(3.5, 5), rand(2.5, 3.5), 0x8a6b45);
  }
  const vehicle = new THREE.Group();
  const vBody = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.9, 4), new THREE.MeshStandardMaterial({ color: 0x6b3a2a, roughness: 0.8 }));
  vBody.position.y = 0.7;
  const vCabin = new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.7, 2), new THREE.MeshStandardMaterial({ color: 0x4a2a1c }));
  vCabin.position.set(0, 1.3, -0.3);
  vehicle.add(vBody, vCabin);
  vehicle.castShadow = true;
  const vh = terrainHeight(ZONES.village.x + 10, ZONES.village.z + 5);
  vehicle.position.set(ZONES.village.x + 10, vh, ZONES.village.z + 5);
  vehicle.userData = { type: "vehicle", label: "Repair Vehicle (10 Scrap, 5 Wood)" };
  scene.add(vehicle);
  world.vehicle = vehicle;

  // Bunker
  const bunkerPit = new THREE.Mesh(new THREE.CylinderGeometry(6, 6, 3, 16, 1, true), new THREE.MeshStandardMaterial({ color: 0x1a1a18, side: THREE.DoubleSide }));
  const bh = terrainHeight(ZONES.bunker.x, ZONES.bunker.z);
  bunkerPit.position.set(ZONES.bunker.x, bh - 1.4, ZONES.bunker.z);
  scene.add(bunkerPit);
  const door = new THREE.Mesh(new THREE.BoxGeometry(2, 2.4, 0.3), new THREE.MeshStandardMaterial({ color: 0x33332e, metalness: 0.6, roughness: 0.4 }));
  door.position.set(ZONES.bunker.x, bh - 2.6, ZONES.bunker.z);
  door.userData = { type: "bunkerdoor", label: "Enter Bunker" };
  scene.add(door);
  world.bunkerDoor = door;
  const terminal = new THREE.Mesh(new THREE.BoxGeometry(0.8, 1.2, 0.5), new THREE.MeshStandardMaterial({ color: 0x223322, emissive: 0x113311 }));
  terminal.position.set(ZONES.bunker.x + 3, bh - 2.4, ZONES.bunker.z + 2);
  terminal.userData = { type: "terminal", label: "Access Terminal" };
  scene.add(terminal);
  world.terminal = terminal;

  // Caves (visual only markers, act as loot bonus points)
  [ZONES.cave1, ZONES.cave2].forEach(c => {
    const cave = new THREE.Mesh(new THREE.CylinderGeometry(4, 5, 6, 10, 1, true), new THREE.MeshStandardMaterial({ color: 0x1c1c1a, side: THREE.DoubleSide }));
    const ch = terrainHeight(c.x, c.z);
    cave.rotation.z = Math.PI / 2;
    cave.position.set(c.x, ch + 30, c.z);
    scene.add(cave);
  });

  // Last Horizon beacon
  const beaconBase = new THREE.Mesh(new THREE.CylinderGeometry(4, 5, 1, 16), new THREE.MeshStandardMaterial({ color: 0x8fd0a0, emissive: 0x2a6b3a }));
  const hh = terrainHeight(ZONES.horizon.x, ZONES.horizon.z);
  beaconBase.position.set(ZONES.horizon.x, hh + 0.5, ZONES.horizon.z);
  scene.add(beaconBase);
  const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.4, 0.4, 200, 8, 1, true), new THREE.MeshBasicMaterial({ color: 0x8fd0a0, transparent: true, opacity: 0.35, side: THREE.DoubleSide }));
  beam.position.set(ZONES.horizon.x, hh + 100, ZONES.horizon.z);
  scene.add(beam);
  const beaconLight = new THREE.PointLight(0x8fd0a0, 2, 80);
  beaconLight.position.set(ZONES.horizon.x, hh + 8, ZONES.horizon.z);
  scene.add(beaconLight);
  world.lastHorizonBeacon = beaconBase;

  // Loot chests
  const chestSpots = [
    [ZONES.city.x + 10, ZONES.city.z + 8], [ZONES.city.x - 15, ZONES.city.z - 10], [ZONES.city.x + 20, ZONES.city.z - 18],
    [ZONES.base.x + 5, ZONES.base.z + 5], [ZONES.base.x - 10, ZONES.base.z - 8],
    [ZONES.village.x, ZONES.village.z + 12], [ZONES.village.x - 12, ZONES.village.z - 8],
    [ZONES.gas.x - 6, ZONES.gas.z + 4], [ZONES.cave1.x, ZONES.cave1.z], [ZONES.cave2.x, ZONES.cave2.z],
    [30, 20], [-40, 60], [60, -40], [-90, 10], [10, -60], [100, 100], [-200, 50], [200, -100]
  ];
  chestSpots.forEach(([x, z]) => makeChest(x, z));

  // Bandits near city + base
  for (let i = 0; i < 5; i++) {
    const b = makeHumanoid(0x5a2a2a);
    const ang = rand(0, Math.PI * 2), r = rand(10, ZONES.city.r);
    const x = ZONES.city.x + Math.cos(ang) * r, z = ZONES.city.z + Math.sin(ang) * r;
    b.position.set(x, terrainHeight(x, z), z);
    b.userData = { type: "bandit", hp: 60, maxHp: 60, alive: true, state: "wander", target: new THREE.Vector3(x, 0, z), atkCd: 0, zone: "city" };
    scene.add(b);
    world.bandits.push(b);
  }
  for (let i = 0; i < 5; i++) {
    const b = makeHumanoid(0x3a2a4a);
    const ang = rand(0, Math.PI * 2), r = rand(10, ZONES.base.r);
    const x = ZONES.base.x + Math.cos(ang) * r, z = ZONES.base.z + Math.sin(ang) * r;
    b.position.set(x, terrainHeight(x, z), z);
    b.userData = { type: "bandit", hp: 60, maxHp: 60, alive: true, state: "wander", target: new THREE.Vector3(x, 0, z), atkCd: 0, zone: "base" };
    scene.add(b);
    world.bandits.push(b);
  }

  // Animals in forest
  for (let i = 0; i < 14; i++) {
    const a = makeAnimal(Math.random() > 0.5 ? 0x6b4a2a : 0x9a9a9a);
    let x, z;
    do { x = rand(-380, 380); z = rand(-380, 380); } while (inClearing(x, z));
    a.position.set(x, terrainHeight(x, z), z);
    a.userData = { type: "animal", hp: 25, maxHp: 25, alive: true, target: new THREE.Vector3(x, 0, z), wanderCd: rand(2, 6) };
    scene.add(a);
    world.animals.push(a);
  }

  // Quest markers (visual beacons above quest targets)
  addQuestMarker(ZONES.city.x, ZONES.city.z, 0xffcc66);
  addQuestMarker(ZONES.village.x + 10, ZONES.village.z + 5, 0xffcc66);
  addQuestMarker(ZONES.base.x, ZONES.base.z, 0xffcc66);
  addQuestMarker(ZONES.bunker.x, ZONES.bunker.z, 0xffcc66);
  addQuestMarker(ZONES.horizon.x, ZONES.horizon.z, 0x8fd0a0);
}

function addQuestMarker(x, z, color) {
  const mesh = new THREE.Mesh(new THREE.OctahedronGeometry(0.5), new THREE.MeshBasicMaterial({ color }));
  const h = terrainHeight(x, z);
  mesh.position.set(x, h + 3, z);
  scene.add(mesh);
  world.questMarkers.push({ mesh, x, z });
}

/* ================================================================
   INVENTORY / ITEMS
   ================================================================ */
function giveItem(id, qty) {
  qty = qty || 1;
  const def = ITEM_DEFS[id];
  if (id === "backpack") { player.maxSlots += 5; toast("Backpack expanded! +5 slots"); return; }
  let slot = player.inventory.find(s => s.id === id);
  if (slot) { slot.qty += qty; }
  else {
    if (player.inventory.length >= player.maxSlots) { toast("Inventory full!"); return; }
    player.inventory.push({ id, name: def.name, icon: def.icon, qty, type: def.type });
  }
  if (id === "wood") player.gathered.wood += qty;
  if (id === "stone") player.gathered.stone += qty;
  if (id === "food") player.gathered.food += qty;
  if (id === "water") player.gathered.water += qty;
  refreshHotbarAssignment();
  playSound("pickup");
}

function consumeItems(need) {
  for (const k in need) {
    const slot = player.inventory.find(s => s.id === k);
    if (!slot || slot.qty < need[k]) return false;
  }
  for (const k in need) {
    const slot = player.inventory.find(s => s.id === k);
    slot.qty -= need[k];
  }
  player.inventory = player.inventory.filter(s => s.qty > 0);
  refreshHotbarAssignment();
  return true;
}

function hasItems(need) {
  for (const k in need) {
    const slot = player.inventory.find(s => s.id === k);
    if (!slot || slot.qty < need[k]) return false;
  }
  return true;
}

function refreshHotbarAssignment() {
  // auto place consumables/tools/buildings into hotbar slots if not already present
  const usable = player.inventory.filter(i => i.type === "consumable" || i.type === "tool" || i.type === "building");
  for (let i = 0; i < 5; i++) {
    const existingId = player.hotbar[i];
    if (existingId && !usable.find(u => u.id === existingId)) player.hotbar[i] = null;
  }
  usable.forEach(u => {
    if (!player.hotbar.includes(u.id)) {
      const empty = player.hotbar.indexOf(null);
      if (empty !== -1) player.hotbar[empty] = u.id;
    }
  });
  renderHotbar();
}

function useHotbarSlot(idx) {
  const id = player.hotbar[idx];
  if (!id) return;
  const slot = player.inventory.find(s => s.id === id);
  if (!slot) return;
  const def = ITEM_DEFS[id];
  if (def.type === "consumable") {
    if (id === "bandage") { player.health = clamp(player.health + 30, 0, player.maxHealth); toast("Used Bandage (+30 HP)"); }
    if (id === "purewater") { player.thirst = 100; toast("Drank Purified Water"); }
    slot.qty -= 1;
    if (slot.qty <= 0) player.inventory = player.inventory.filter(s => s !== slot);
    playSound("craft");
    refreshHotbarAssignment();
  } else if (id === "axe") {
    player.hasAxe = true; toast("Stone Axe equipped");
  } else if (id === "torch") {
    player.equippedLight = !player.equippedLight;
    toast(player.equippedLight ? "Torch lit" : "Torch stowed");
  }
}

function placeSelectedBuilding() {
  const id = player.hotbar[player.selectedHotbar];
  if (!id) { toast("No placeable item selected"); return; }
  const def = ITEM_DEFS[id];
  if (def.type !== "building") { toast("Select a building item (campfire/wall)"); return; }
  const slot = player.inventory.find(s => s.id === id);
  if (!slot || slot.qty <= 0) { toast("None left to place"); return; }
  const dir = new THREE.Vector3(Math.sin(player.yaw), 0, Math.cos(player.yaw));
  const px = player.pos.x - dir.x * 3, pz = player.pos.z - dir.z * 3;
  const h = terrainHeight(px, pz);
  let mesh;
  if (id === "campfire") {
    mesh = new THREE.Group();
    const logs = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.5, 0.3, 8), new THREE.MeshStandardMaterial({ color: 0x4a3524 }));
    logs.position.y = 0.15;
    mesh.add(logs);
    const light = new THREE.PointLight(0xff8844, 1.6, 14);
    light.position.y = 0.6;
    mesh.add(light);
  } else {
    mesh = new THREE.Mesh(new THREE.BoxGeometry(2, 1.6, 0.3), new THREE.MeshStandardMaterial({ color: 0x6b4a2a }));
    mesh.position.y = 0.8;
  }
  mesh.position.x = px; mesh.position.z = pz; mesh.position.y += h;
  scene.add(mesh);
  world.placed.push({ mesh, type: id, x: px, z: pz });
  slot.qty -= 1;
  if (slot.qty <= 0) player.inventory = player.inventory.filter(s => s !== slot);
  refreshHotbarAssignment();
  player.built += 1;
  toast(def.name + " placed");
  playSound("craft");
  checkAchievements();
  checkQuests();
}

/* ================================================================
   CRAFTING
   ================================================================ */
function craft(recipeId) {
  const r = RECIPES.find(rc => rc.id === recipeId);
  if (!r) return;
  if (!hasItems(r.need)) { toast("Missing materials"); return; }
  consumeItems(r.need);
  giveItem(r.out, r.qty);
  toast("Crafted: " + r.name);
  playSound("craft");
  populateCraftingUI();
  checkQuests();
}

function populateCraftingUI() {
  const list = $("crafting-list");
  list.innerHTML = "";
  RECIPES.forEach(r => {
    const row = document.createElement("div");
    row.className = "craft-item";
    const reqText = Object.entries(r.need).map(([k, v]) => `${v} ${ITEM_DEFS[k].name}`).join(", ");
    const can = hasItems(r.need);
    row.innerHTML = `<div class="craft-item-info"><div class="craft-item-name">${ITEM_DEFS[r.out].icon} ${r.name}</div>
      <div class="craft-item-req">Requires: ${reqText}</div><div class="craft-item-req">${r.desc}</div></div>
      <button class="craft-btn" ${can ? "" : "disabled"}>Craft</button>`;
    row.querySelector("button").addEventListener("click", () => craft(r.id));
    list.appendChild(row);
  });
}

/* ================================================================
   INTERACTION
   ================================================================ */
const INTERACT_RANGE = 4.2;
let currentInteractable = null;

function findNearestInteractable() {
  let best = null, bestDist = INTERACT_RANGE;
  function tryList(list, label, isChest) {
    list.forEach(obj => {
      if (obj.userData.removed || (isChest && obj.userData.opened)) return;
      const d = distXZ(player.pos, obj.position);
      if (d < bestDist) { bestDist = d; best = obj; }
    });
  }
  tryList(world.trees, "Chop Tree");
  tryList(world.rocks, "Mine Rock");
  tryList(world.bushes, "Gather Berries");
  tryList(world.chests, "Open Chest", true);
  // water
  const dWater = Math.hypot(player.pos.x - ZONES.lake.x, player.pos.z - ZONES.lake.z);
  if (dWater < ZONES.lake.r + 2 && dWater > ZONES.lake.r - 6 && bestDist >= INTERACT_RANGE - 0.01) {
    best = { userData: { type: "water", label: "Drink Water" } };
    bestDist = 1;
  }
  if (world.vehicle && !questFlags.vehicleRepaired) {
    const d = distXZ(player.pos, world.vehicle.position);
    if (d < bestDist) { bestDist = d; best = world.vehicle; }
  }
  if (world.bunkerDoor) {
    const d = distXZ(player.pos, world.bunkerDoor.position);
    if (d < bestDist) { bestDist = d; best = world.bunkerDoor; }
  }
  if (world.terminal && !questFlags.terminalRead) {
    const d = distXZ(player.pos, world.terminal.position);
    if (d < bestDist) { bestDist = d; best = world.terminal; }
  }
  return best;
}

function doInteract(obj) {
  const ud = obj.userData;
  if (ud.type === "tree" || ud.type === "rock" || ud.type === "bush") {
    ud.hp -= 1;
    const yieldMult = (ud.type === "tree" && player.hasAxe) ? 2 : 1;
    giveItem(ud.resource, yieldMult);
    playSound("gather");
    if (ud.hp <= 0) {
      ud.removed = true;
      obj.visible = false;
      setTimeout(() => { obj.visible = true; obj.userData.hp = 3; obj.userData.removed = false; }, 45000);
    }
  } else if (ud.type === "chest") {
    ud.opened = true;
    ud.lid.rotation.x = -1.1;
    const loot = ["scrap", "food", "water", "fiber", "stone", "wood"];
    const item = loot[Math.floor(rand(0, loot.length))];
    const qty = Math.floor(rand(1, 4));
    giveItem(item, qty);
    player.lootOpened += 1;
    toast("Found " + qty + " " + ITEM_DEFS[item].name);
    playSound("pickup");
    checkQuests(); checkAchievements();
  } else if (ud.type === "water") {
    player.thirst = clamp(player.thirst + 25, 0, 100);
    giveItem("water", 1);
    toast("Drank lake water (+thirst, gained raw water)");
    playSound("gather");
  } else if (ud.type === "vehicle") {
    if (hasItems({ scrap: 10, wood: 5 })) {
      consumeItems({ scrap: 10, wood: 5 });
      questFlags.vehicleRepaired = true;
      toast("Vehicle repaired! The engine roars to life.");
      playSound("craft");
      checkQuests(); checkAchievements();
    } else {
      toast("Need 10 Scrap and 5 Wood to repair");
    }
  } else if (ud.type === "bunkerdoor") {
    toast("You descend into the bunker...");
  } else if (ud.type === "terminal") {
    questFlags.terminalRead = true;
    toast("LOG: 'Subject zero... the signal came from orbit... Last Horizon was our answer.'");
    checkQuests(); checkAchievements();
  }
}

/* ================================================================
   COMBAT
   ================================================================ */
let attackCooldown = 0;
function attemptAttack() {
  if (attackCooldown > 0) return;
  attackCooldown = 0.5;
  const forward = new THREE.Vector3(Math.sin(player.yaw), 0, Math.cos(player.yaw));
  let target = null, bestD = 3.2;
  [...world.bandits, ...world.animals].forEach(e => {
    if (!e.userData.alive) return;
    const d = distXZ(player.pos, e.position);
    if (d > bestD) return;
    const dir = new THREE.Vector3(e.position.x - player.pos.x, 0, e.position.z - player.pos.z).normalize();
    if (dir.dot(forward) > 0.3) { bestD = d; target = e; }
  });
  playSound("swing");
  if (target) {
    const dmg = player.hasAxe ? 25 : 12;
    target.userData.hp -= dmg;
    target.userData.state = "chase";
    playSound("hit");
    if (target.userData.hp <= 0) {
      target.userData.alive = false;
      target.visible = false;
      player.kills += 1;
      if (target.userData.type === "bandit") {
        if (target.userData.zone === "base") questFlags.banditsKilledAtBase = (questFlags.banditsKilledAtBase || 0) + 1;
        if (Math.random() < 0.7) giveItem("scrap", Math.floor(rand(1, 4)));
      } else {
        if (Math.random() < 0.8) giveItem("food", Math.floor(rand(1, 3)));
      }
      toast("Defeated " + (target.userData.type === "bandit" ? "Bandit" : "Animal"));
      checkAchievements(); checkQuests();
    }
  }
}

/* ================================================================
   ENEMY AI
   ================================================================ */
function updateEnemies(dt) {
  world.bandits.forEach(b => {
    if (!b.userData.alive) return;
    const ud = b.userData;
    const d = distXZ(player.pos, b.position);
    const aggroRange = player.crouching ? 10 : 22;
    if (d < aggroRange) ud.state = "chase";
    if (ud.state === "chase") {
      if (d > 2.2) {
        const dir = new THREE.Vector3(player.pos.x - b.position.x, 0, player.pos.z - b.position.z).normalize();
        b.position.x += dir.x * 3.2 * dt;
        b.position.z += dir.z * 3.2 * dt;
        b.rotation.y = Math.atan2(dir.x, dir.z);
      } else {
        ud.atkCd -= dt;
        if (ud.atkCd <= 0) {
          ud.atkCd = 1.2;
          damagePlayer(8);
          playSound("hit");
        }
      }
    } else {
      ud.wanderCd = (ud.wanderCd || 0) - dt;
      if (ud.wanderCd <= 0) {
        ud.wanderCd = rand(3, 6);
        ud.target = new THREE.Vector3(b.position.x + rand(-8, 8), 0, b.position.z + rand(-8, 8));
      }
      const dir = new THREE.Vector3(ud.target.x - b.position.x, 0, ud.target.z - b.position.z);
      if (dir.length() > 0.5) {
        dir.normalize();
        b.position.x += dir.x * 1.0 * dt;
        b.position.z += dir.z * 1.0 * dt;
        b.rotation.y = Math.atan2(dir.x, dir.z);
      }
    }
    b.position.y = terrainHeight(b.position.x, b.position.z);
  });

  world.animals.forEach(a => {
    if (!a.userData.alive) return;
    const ud = a.userData;
    const d = distXZ(player.pos, a.position);
    if (d < 6) {
      const dir = new THREE.Vector3(a.position.x - player.pos.x, 0, a.position.z - player.pos.z).normalize();
      a.position.x += dir.x * 3.5 * dt;
      a.position.z += dir.z * 3.5 * dt;
      a.rotation.y = Math.atan2(dir.x, dir.z);
    } else {
      ud.wanderCd -= dt;
      if (ud.wanderCd <= 0) {
        ud.wanderCd = rand(3, 7);
        ud.target = new THREE.Vector3(a.position.x + rand(-10, 10), 0, a.position.z + rand(-10, 10));
      }
      const dir = new THREE.Vector3(ud.target.x - a.position.x, 0, ud.target.z - a.position.z);
      if (dir.length() > 0.5) {
        dir.normalize();
        a.position.x += dir.x * 0.8 * dt;
        a.position.z += dir.z * 0.8 * dt;
        a.rotation.y = Math.atan2(dir.x, dir.z);
      }
    }
    a.position.y = terrainHeight(a.position.x, a.position.z);
  });
}

function damagePlayer(amount) {
  player.health = clamp(player.health - amount, 0, player.maxHealth);
  flashDamage();
  if (player.health <= 0 && !gameOver) triggerGameOver();
}

function flashDamage() {
  const v = $("damage-vignette");
  v.classList.add("flash");
  setTimeout(() => v.classList.remove("flash"), 300);
}

/* ================================================================
   PLAYER CONTROLLER & CAMERA
   ================================================================ */
let playerMesh;
function createPlayerMesh() {
  playerMesh = new THREE.Group();
  const body = new THREE.Mesh(new THREE.CapsuleGeometry ? new THREE.CapsuleGeometry(0.35, 1.0, 4, 8) : new THREE.CylinderGeometry(0.35, 0.35, 1.7, 8),
    new THREE.MeshStandardMaterial({ color: 0x33403a }));
  body.position.y = 1.0;
  body.castShadow = true;
  playerMesh.add(body);
  scene.add(playerMesh);
}

function updatePlayer(dt) {
  const speedBase = player.crouching ? 1.6 : (player.sprinting && player.stamina > 0 ? 6.5 : 3.6);
  const moveVec = new THREE.Vector3();
  if (keys["KeyW"]) moveVec.z += 1;
  if (keys["KeyS"]) moveVec.z -= 1;
  if (keys["KeyA"]) moveVec.x -= 1;
  if (keys["KeyD"]) moveVec.x += 1;
  const moving = moveVec.lengthSq() > 0;
  if (moving) moveVec.normalize();

  const forward = new THREE.Vector3(Math.sin(player.yaw), 0, Math.cos(player.yaw));
  const right = new THREE.Vector3(Math.sin(player.yaw + Math.PI / 2), 0, Math.cos(player.yaw + Math.PI / 2));
  const delta = new THREE.Vector3()
    .addScaledVector(forward, moveVec.z)
    .addScaledVector(right, moveVec.x);
  if (delta.lengthSq() > 0) delta.normalize().multiplyScalar(speedBase * dt);

  player.pos.x += delta.x;
  player.pos.z += delta.z;
  player.pos.x = clamp(player.pos.x, -690, 690);
  player.pos.z = clamp(player.pos.z, -690, 690);

  // gravity / ground
  const groundY = terrainHeight(player.pos.x, player.pos.z);
  player.velY -= 20 * dt;
  player.pos.y += player.velY * dt;
  if (player.pos.y <= groundY) { player.pos.y = groundY; player.velY = 0; player.onGround = true; }
  else player.onGround = false;

  if (keys["Space"] && player.onGround) { player.velY = 7; player.onGround = false; }

  player.sprinting = keys["ShiftLeft"] && moving && !player.crouching && player.stamina > 1;
  player.crouching = keys["ControlLeft"] || keys["KeyC-hold"];

  if (player.sprinting) player.stamina = clamp(player.stamina - 18 * dt, 0, player.maxStamina);
  else player.stamina = clamp(player.stamina + 10 * dt, 0, player.maxStamina);

  // stats decay
  player.hunger = clamp(player.hunger - 0.045 * dt, 0, 100);
  player.thirst = clamp(player.thirst - 0.065 * dt, 0, 100);
  if (player.hunger <= 0 || player.thirst <= 0) player.health = clamp(player.health - 1.2 * dt, 0, player.maxHealth);
  else if (player.hunger > 55 && player.thirst > 55) player.health = clamp(player.health + 0.6 * dt, 0, player.maxHealth);

  if (player.health <= 0 && !gameOver) triggerGameOver();

  // camera (third person orbit)
  const camDist = 6.2, camHeight = 2.1;
  const eyeY = player.pos.y + (player.crouching ? 1.1 : 1.7);
  const camOffset = new THREE.Vector3(
    -Math.sin(player.yaw) * camDist * Math.cos(player.pitch),
    camHeight - player.pitch * 3.5,
    -Math.cos(player.yaw) * camDist * Math.cos(player.pitch)
  );
  const desiredCamPos = new THREE.Vector3(player.pos.x, eyeY, player.pos.z).add(camOffset);
  camera.position.lerp(desiredCamPos, 1 - Math.pow(0.001, dt));
  const lookTarget = new THREE.Vector3(player.pos.x, eyeY + 0.4, player.pos.z);
  camera.lookAt(lookTarget);

  if (playerMesh) {
    playerMesh.position.set(player.pos.x, player.pos.y, player.pos.z);
    if (moving) playerMesh.rotation.y = Math.atan2(delta.x, delta.z);
    playerMesh.scale.y = player.crouching ? 0.65 : 1;
  }

  // footsteps
  footstepTimer -= dt;
  if (moving && player.onGround && footstepTimer <= 0) {
    footstepTimer = player.sprinting ? 0.28 : (player.crouching ? 0.55 : 0.42);
    playSound("footstep");
  }

  // torch light
  if (torchLight) {
    torchLight.visible = player.equippedLight;
    if (player.equippedLight) torchLight.position.set(player.pos.x, player.pos.y + 1.8, player.pos.z);
  }

  // campfire proximity stamina/warmth
  world.placed.forEach(p => {
    if (p.type === "campfire") {
      const d = distXZ(player.pos, { x: p.x, z: p.z });
      if (d < 6) player.stamina = clamp(player.stamina + 6 * dt, 0, player.maxStamina);
    }
  });
}

let footstepTimer = 0;
let torchLight;

/* ================================================================
   INPUT
   ================================================================ */
function bindInput() {
  window.addEventListener("keydown", e => {
    keys[e.code] = true;
    if (!gameStarted || paused) return;
    if (e.code === "KeyE") { if (currentInteractable) doInteract(currentInteractable); }
    if (e.code === "KeyI") togglePanel("inventory-panel");
    if (e.code === "KeyC" && !e.repeat) togglePanel("crafting-panel");
    if (e.code === "KeyM") togglePanel("map-panel");
    if (e.code === "KeyJ") togglePanel("quests-panel");
    if (e.code === "KeyG") placeSelectedBuilding();
    if (e.code === "Digit1") selectHotbar(0);
    if (e.code === "Digit2") selectHotbar(1);
    if (e.code === "Digit3") selectHotbar(2);
    if (e.code === "Digit4") selectHotbar(3);
    if (e.code === "Digit5") selectHotbar(4);
    if (e.code === "KeyF") useHotbarSlot(player.selectedHotbar);
    if (e.code === "Escape") togglePause();
  });
  window.addEventListener("keyup", e => { keys[e.code] = false; });

  renderer.domElement.addEventListener("click", () => {
    if (!gameStarted || paused) return;
    if (!mouseLocked) { renderer.domElement.requestPointerLock(); return; }
    attemptAttack();
  });

  document.addEventListener("pointerlockchange", () => {
    mouseLocked = document.pointerLockElement === renderer.domElement;
  });

  document.addEventListener("mousemove", e => {
    if (!mouseLocked || paused) return;
    player.yaw -= e.movementX * 0.0022 * settings.sensitivity;
    const invert = settings.invertY ? -1 : 1;
    player.pitch = clamp(player.pitch - e.movementY * 0.0016 * settings.sensitivity * invert, -0.9, 0.9);
  });
}

function selectHotbar(idx) {
  player.selectedHotbar = idx;
  renderHotbar();
}

/* ================================================================
   HUD / UI
   ================================================================ */
function renderHotbar() {
  document.querySelectorAll(".hotbar-slot").forEach((el, i) => {
    el.classList.toggle("selected", i === player.selectedHotbar);
    const id = player.hotbar[i];
    const iconEl = el.querySelector(".hotbar-icon");
    const countEl = el.querySelector(".hotbar-count");
    if (id) {
      const def = ITEM_DEFS[id];
      const slot = player.inventory.find(s => s.id === id);
      iconEl.textContent = def.icon;
      countEl.textContent = slot ? slot.qty : "";
    } else {
      iconEl.textContent = "";
      countEl.textContent = "";
    }
  });
}

function renderInventory() {
  const grid = $("inventory-grid");
  grid.innerHTML = "";
  for (let i = 0; i < player.maxSlots; i++) {
    const item = player.inventory[i];
    const div = document.createElement("div");
    div.className = "inv-slot";
    if (item) {
      div.innerHTML = `${item.icon}<span class="count">${item.qty}</span>`;
      div.addEventListener("click", () => {
        $("inventory-detail").textContent = `${item.name} x${item.qty} — ${item.type}`;
      });
    }
    grid.appendChild(div);
  }
}

function renderQuestsUI() {
  const list = $("quests-list");
  list.innerHTML = "";
  QUESTS.forEach(q => {
    const done = questFlags[q.id + "_done"];
    const div = document.createElement("div");
    div.className = "quest-entry" + (done ? " done" : "");
    div.innerHTML = `<div class="quest-entry-title">${done ? "✔ " : ""}${q.title}</div><div class="quest-entry-desc">${q.desc}</div>`;
    list.appendChild(div);
  });
}

function populateAchievementsUI() {
  const list = $("achievements-list");
  list.innerHTML = "";
  ACHIEVEMENTS.forEach(a => {
    const unlocked = achievementFlags[a.id];
    const div = document.createElement("div");
    div.className = "ach-entry" + (unlocked ? "" : " locked");
    div.innerHTML = `<div class="ach-icon">${a.icon}</div><div><div class="ach-name">${a.name}</div><div class="ach-desc">${a.desc}</div></div>`;
    list.appendChild(div);
  });
}

function toast(msg) {
  const c = $("toast-container");
  const t = document.createElement("div");
  t.className = "toast";
  t.textContent = msg;
  c.appendChild(t);
  setTimeout(() => t.remove(), 4200);
}

function togglePanel(id) {
  const el = $(id);
  const willOpen = el.classList.contains("hidden");
  document.querySelectorAll(".overlay-panel").forEach(p => p.classList.add("hidden"));
  if (willOpen) {
    el.classList.remove("hidden");
    if (id === "inventory-panel") renderInventory();
    if (id === "crafting-panel") populateCraftingUI();
    if (id === "quests-panel") renderQuestsUI();
    if (id === "achievements-panel") populateAchievementsUI();
    if (id === "map-panel") drawFullMap();
    document.exitPointerLock();
  } else if (gameStarted && !paused) {
    renderer.domElement.requestPointerLock();
  }
}

function togglePause() {
  if (!gameStarted || gameOver || victory) return;
  paused = !paused;
  $("pause-menu").classList.toggle("hidden", !paused);
  document.querySelectorAll(".overlay-panel").forEach(p => { if (p.id !== "pause-menu") p.classList.add("hidden"); });
  if (paused) document.exitPointerLock();
  else renderer.domElement.requestPointerLock();
}

/* ---------- QUEST TRACKER / COMPASS / CLOCK / MINIMAP ---------- */
function updateHUD(dt) {
  $("bar-health").style.width = player.health + "%";
  $("bar-hunger").style.width = player.hunger + "%";
  $("bar-thirst").style.width = player.thirst + "%";
  $("bar-stamina").style.width = (player.stamina / player.maxStamina * 100) + "%";

  const nearest = findNearestInteractable();
  currentInteractable = nearest;
  const prompt = $("interact-prompt");
  if (nearest) {
    prompt.classList.remove("hidden");
    prompt.innerHTML = `Press <b>E</b> to ${nearest.userData.label}`;
  } else prompt.classList.add("hidden");

  const track = $("compass-track");
  const deg = (player.yaw * 180 / Math.PI) % 360;
  track.style.transform = `translateX(${(deg / 360) * -1332}px)`;
  if (!track.dataset.built) {
    let html = "";
    const dirs = ["N", "NE", "E", "SE", "S", "SW", "W", "NW"];
    for (let i = 0; i < 40; i++) html += `<span style="width:66px;flex-shrink:0;text-align:center;">${dirs[i % 8]}</span>`;
    track.innerHTML = html;
    track.dataset.built = "1";
  }

  if (activeQuestId) {
    const q = QUESTS.find(qq => qq.id === activeQuestId);
    if (q) {
      const target = getQuestTargetPos(q.id);
      if (target) {
        const angleTo = Math.atan2(target.x - player.pos.x, target.z - player.pos.z);
        const rel = angleTo - player.yaw;
        $("quest-arrow").style.transform = `translateX(-50%) rotate(${rel}rad)`;
      }
    }
  }

  drawMinimap();
}

function getQuestTargetPos(id) {
  const map = { q1: null, q2: null, q3: null, q4: ZONES.city, q5: { x: world.vehicle.position.x, z: world.vehicle.position.z }, q6: ZONES.base, q7: ZONES.bunker, q8: ZONES.horizon };
  return map[id];
}

function updateQuestTracker() {
  const box = $("quest-tracker-title"), desc = $("quest-tracker-desc"), prog = $("quest-tracker-progress");
  if (!activeQuestId) { box.textContent = "All quests complete!"; desc.textContent = ""; prog.textContent = ""; return; }
  const q = QUESTS.find(qq => qq.id === activeQuestId);
  box.textContent = q.title;
  desc.textContent = q.desc;
  if (q.id === "q1") prog.textContent = `Wood ${player.gathered.wood}/5 · Stone ${player.gathered.stone}/5 · Food ${player.gathered.food}/3 · Water ${player.gathered.water}/3`;
  else if (q.id === "q3") prog.textContent = `Chests opened: ${player.lootOpened}/3`;
  else if (q.id === "q6") prog.textContent = `Bandits defeated at base: ${questFlags.banditsKilledAtBase || 0}/2`;
  else prog.textContent = "";
}

function checkQuests() {
  for (const q of QUESTS) {
    if (questFlags[q.id + "_done"]) continue;
    if (activeQuestId === null) activeQuestId = q.id;
    if (q.id === activeQuestId && q.check()) {
      questFlags[q.id + "_done"] = true;
      q.reward();
      const idx = QUESTS.findIndex(qq => qq.id === q.id);
      activeQuestId = QUESTS[idx + 1] ? QUESTS[idx + 1].id : null;
    }
  }
  updateQuestTracker();
}

function checkAchievements() {
  ACHIEVEMENTS.forEach(a => {
    if (!achievementFlags[a.id] && a.check()) {
      achievementFlags[a.id] = true;
      toast("🏆 Achievement unlocked: " + a.name);
      populateAchievementsUI();
    }
  });
}

/* ---------- MINIMAP / FULL MAP ---------- */
function drawMinimap() {
  const c = $("minimap-canvas");
  const ctx = c.getContext("2d");
  ctx.clearRect(0, 0, 160, 160);
  ctx.fillStyle = "#0e120c";
  ctx.fillRect(0, 0, 160, 160);
  const scale = 0.22;
  ctx.save();
  ctx.translate(80, 80);
  ctx.rotate(-player.yaw);
  Object.values(ZONES).forEach(z => {
    const dx = (z.x - player.pos.x) * scale, dz = (z.z - player.pos.z) * scale;
    if (Math.hypot(dx, dz) > 90) return;
    ctx.fillStyle = z.color;
    ctx.beginPath(); ctx.arc(dx, dz, 4, 0, Math.PI * 2); ctx.fill();
  });
  [...world.bandits, ...world.animals].forEach(e => {
    if (!e.userData.alive) return;
    const dx = (e.position.x - player.pos.x) * scale, dz = (e.position.z - player.pos.z) * scale;
    if (Math.hypot(dx, dz) > 90) return;
    ctx.fillStyle = e.userData.type === "bandit" ? "#e05a4c" : "#e0b34c";
    ctx.beginPath(); ctx.arc(dx, dz, 2.5, 0, Math.PI * 2); ctx.fill();
  });
  ctx.restore();
  ctx.fillStyle = "#e7c98a";
  ctx.beginPath();
  ctx.moveTo(80, 72); ctx.lineTo(75, 88); ctx.lineTo(85, 88);
  ctx.closePath(); ctx.fill();
}

function drawFullMap() {
  const c = $("fullmap-canvas");
  const ctx = c.getContext("2d");
  ctx.clearRect(0, 0, 600, 600);
  ctx.fillStyle = "#101710";
  ctx.fillRect(0, 0, 600, 600);
  const scale = 600 / 1400;
  function toCanvas(x, z) { return [300 + x * scale, 300 + z * scale]; }
  Object.values(ZONES).forEach(z => {
    const [cx, cy] = toCanvas(z.x, z.z);
    ctx.fillStyle = z.color;
    ctx.beginPath(); ctx.arc(cx, cy, Math.max(4, z.r * scale * 0.3), 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = "#e8e4d8";
    ctx.font = "11px Arial";
    ctx.fillText(z.name, cx + 8, cy + 4);
  });
  const [px, pz] = toCanvas(player.pos.x, player.pos.z);
  ctx.fillStyle = "#e7c98a";
  ctx.beginPath(); ctx.arc(px, pz, 5, 0, Math.PI * 2); ctx.fill();

  const legend = $("map-legend");
  legend.innerHTML = "";
  Object.values(ZONES).forEach(z => {
    const span = document.createElement("span");
    span.innerHTML = `<span class="legend-dot" style="background:${z.color}"></span>${z.name}`;
    legend.appendChild(span);
  });
}

/* ================================================================
   DAY / NIGHT / WEATHER
   ================================================================ */
let timeOfDay = 0.25; // 0-1, 0.25 = 6am
const DAY_LENGTH_SECONDS = 900;
let isRaining = false;
let rainTimer = rand(60, 180);

function updateEnvironment(dt) {
  timeOfDay += dt / DAY_LENGTH_SECONDS;
  if (timeOfDay >= 1) { timeOfDay -= 1; player.day += 1; checkAchievements(); }

  const angle = timeOfDay * Math.PI * 2 - Math.PI / 2;
  const sunHeight = Math.sin(angle);
  sun.position.set(Math.cos(angle) * 200, Math.max(sunHeight, -0.15) * 200 + 20, 60);
  sun.target.position.set(0, 0, 0);
  const dayFactor = clamp(sunHeight + 0.25, 0, 1);
  sun.intensity = dayFactor * 1.3;
  moonLight.intensity = (1 - dayFactor) * 0.4;
  ambientLight.intensity = 0.15 + dayFactor * 0.3;
  hemiLight.intensity = 0.2 + dayFactor * 0.5;

  const dayColor = new THREE.Color(0x87b3d1);
  const sunsetColor = new THREE.Color(0xd98a55);
  const nightColor = new THREE.Color(0x0c1020);
  let skyColor;
  if (sunHeight > 0.2) skyColor = dayColor;
  else if (sunHeight > -0.2) skyColor = dayColor.clone().lerp(sunsetColor, 1 - (sunHeight + 0.2) / 0.4);
  else skyColor = sunsetColor.clone().lerp(nightColor, clamp((-sunHeight - 0.2) / 0.6, 0, 1));
  scene.background = skyColor;
  scene.fog.color = skyColor;
  scene.fog.density = isRaining ? 0.0045 : 0.0022;

  stars.material.opacity = clamp(1 - dayFactor * 3, 0, 0.9);

  rainTimer -= dt;
  if (rainTimer <= 0) {
    isRaining = !isRaining;
    rainTimer = isRaining ? rand(40, 90) : rand(90, 220);
    setRain(isRaining);
  }

  const hrs = Math.floor(timeOfDay * 24);
  const mins = Math.floor((timeOfDay * 24 * 60) % 60);
  $("clock-text").textContent = `Day ${player.day} · ${String(hrs).padStart(2, "0")}:${String(mins).padStart(2, "0")}`;
  $("clock-icon").textContent = sunHeight > 0.05 ? "☀" : (sunHeight > -0.2 ? "🌆" : "🌙");
  $("weather-icon").textContent = isRaining ? " 🌧" : "";
}

function setRain(active) {
  if (active && !rainParticles) {
    const count = 4000;
    const geo = new THREE.BufferGeometry();
    const pos = [];
    for (let i = 0; i < count; i++) pos.push(rand(-60, 60), rand(0, 60), rand(-60, 60));
    geo.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
    const mat = new THREE.PointsMaterial({ color: 0xaac4d8, size: 0.15, transparent: true, opacity: 0.6 });
    rainParticles = new THREE.Points(geo, mat);
    scene.add(rainParticles);
    startRainSound();
  } else if (!active && rainParticles) {
    scene.remove(rainParticles);
    rainParticles.geometry.dispose();
    rainParticles.material.dispose();
    rainParticles = null;
    stopRainSound();
  }
}

function updateRain(dt) {
  if (!rainParticles) return;
  const arr = rainParticles.geometry.attributes.position.array;
  for (let i = 0; i < arr.length; i += 3) {
    arr[i + 1] -= 28 * dt;
    if (arr[i + 1] < 0) arr[i + 1] = 60;
  }
  rainParticles.geometry.attributes.position.needsUpdate = true;
  rainParticles.position.set(player.pos.x, 0, player.pos.z);
}

/* ================================================================
   PROCEDURAL AUDIO
   ================================================================ */
function initAudio() {
  if (audioCtx) return;
  audioCtx = new (window.AudioContext || window.webkitAudioContext)();
  masterGain = audioCtx.createGain(); masterGain.gain.value = settings.masterVol;
  masterGain.connect(audioCtx.destination);
  sfxGain = audioCtx.createGain(); sfxGain.gain.value = settings.sfxVol;
  sfxGain.connect(masterGain);
  ambientGain = audioCtx.createGain(); ambientGain.gain.value = settings.ambientVol;
  ambientGain.connect(masterGain);
  startWindSound();
}

function makeNoiseBuffer(duration) {
  const bufferSize = audioCtx.sampleRate * duration;
  const buffer = audioCtx.createBuffer(1, bufferSize, audioCtx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < bufferSize; i++) data[i] = Math.random() * 2 - 1;
  return buffer;
}

function startWindSound() {
  const src = audioCtx.createBufferSource();
  src.buffer = makeNoiseBuffer(4);
  src.loop = true;
  const filter = audioCtx.createBiquadFilter();
  filter.type = "lowpass"; filter.frequency.value = 400;
  const gain = audioCtx.createGain(); gain.gain.value = 0.18;
  src.connect(filter); filter.connect(gain); gain.connect(ambientGain);
  src.start();
  windSource = { src, gain };
}

function startRainSound() {
  if (!audioCtx || rainSource) return;
  const src = audioCtx.createBufferSource();
  src.buffer = makeNoiseBuffer(4);
  src.loop = true;
  const filter = audioCtx.createBiquadFilter();
  filter.type = "highpass"; filter.frequency.value = 1200;
  const gain = audioCtx.createGain(); gain.gain.value = 0.22;
  src.connect(filter); filter.connect(gain); gain.connect(ambientGain);
  src.start();
  rainSource = { src, gain };
}
function stopRainSound() {
  if (!rainSource) return;
  rainSource.gain.gain.setTargetAtTime(0, audioCtx.currentTime, 0.3);
  const s = rainSource.src;
  setTimeout(() => { try { s.stop(); } catch (e) {} }, 800);
  rainSource = null;
}

function playSound(kind) {
  if (!audioCtx) return;
  const now = audioCtx.currentTime;
  if (kind === "footstep") {
    const src = audioCtx.createBufferSource();
    src.buffer = makeNoiseBuffer(0.12);
    const filter = audioCtx.createBiquadFilter();
    filter.type = "lowpass"; filter.frequency.value = 500 + Math.random() * 200;
    const gain = audioCtx.createGain();
    gain.gain.setValueAtTime(0.25, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.12);
    src.connect(filter); filter.connect(gain); gain.connect(sfxGain);
    src.start(); src.stop(now + 0.13);
  } else if (kind === "gather") {
    const osc = audioCtx.createOscillator();
    osc.type = "square"; osc.frequency.setValueAtTime(220, now);
    osc.frequency.exponentialRampToValueAtTime(90, now + 0.15);
    const gain = audioCtx.createGain();
    gain.gain.setValueAtTime(0.2, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.18);
    osc.connect(gain); gain.connect(sfxGain);
    osc.start(); osc.stop(now + 0.2);
  } else if (kind === "craft") {
    [0, 0.1].forEach((t, i) => {
      const osc = audioCtx.createOscillator();
      osc.type = "sine"; osc.frequency.value = 440 + i * 220;
      const gain = audioCtx.createGain();
      gain.gain.setValueAtTime(0.18, now + t);
      gain.gain.exponentialRampToValueAtTime(0.001, now + t + 0.15);
      osc.connect(gain); gain.connect(sfxGain);
      osc.start(now + t); osc.stop(now + t + 0.16);
    });
  } else if (kind === "pickup") {
    const osc = audioCtx.createOscillator();
    osc.type = "sine"; osc.frequency.setValueAtTime(660, now);
    osc.frequency.exponentialRampToValueAtTime(990, now + 0.1);
    const gain = audioCtx.createGain();
    gain.gain.setValueAtTime(0.2, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.15);
    osc.connect(gain); gain.connect(sfxGain);
    osc.start(); osc.stop(now + 0.16);
  } else if (kind === "swing") {
    const src = audioCtx.createBufferSource();
    src.buffer = makeNoiseBuffer(0.15);
    const filter = audioCtx.createBiquadFilter();
    filter.type = "bandpass"; filter.frequency.value = 900;
    const gain = audioCtx.createGain();
    gain.gain.setValueAtTime(0.22, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.15);
    src.connect(filter); filter.connect(gain); gain.connect(sfxGain);
    src.start(); src.stop(now + 0.16);
  } else if (kind === "hit") {
    const osc = audioCtx.createOscillator();
    osc.type = "sawtooth"; osc.frequency.setValueAtTime(150, now);
    osc.frequency.exponentialRampToValueAtTime(50, now + 0.2);
    const gain = audioCtx.createGain();
    gain.gain.setValueAtTime(0.3, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.22);
    osc.connect(gain); gain.connect(sfxGain);
    osc.start(); osc.stop(now + 0.23);
  }
}

/* ================================================================
   SAVE / LOAD
   ================================================================ */
function saveGame() {
  const data = {
    pos: { x: player.pos.x, y: player.pos.y, z: player.pos.z },
    yaw: player.yaw,
    health: player.health, hunger: player.hunger, thirst: player.thirst, stamina: player.stamina,
    maxSlots: player.maxSlots, inventory: player.inventory, hotbar: player.hotbar,
    hasAxe: player.hasAxe, day: player.day, kills: player.kills, gathered: player.gathered,
    lootOpened: player.lootOpened, built: player.built,
    questFlags, achievementFlags, activeQuestId, timeOfDay,
    placed: world.placed.map(p => ({ type: p.type, x: p.x, z: p.z }))
  };
  localStorage.setItem(SAVE_KEY, JSON.stringify(data));
  toast("Game saved");
}

function saveSettings() {
  localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
}
function loadSettings() {
  const raw = localStorage.getItem(SETTINGS_KEY);
  if (raw) Object.assign(settings, JSON.parse(raw));
  $("set-sensitivity").value = settings.sensitivity;
  $("set-fov").value = settings.fov;
  $("set-master-vol").value = settings.masterVol;
  $("set-ambient-vol").value = settings.ambientVol;
  $("set-sfx-vol").value = settings.sfxVol;
  $("set-quality").value = settings.quality;
  $("set-invert-y").checked = settings.invertY;
}

function hasSaveGame() { return !!localStorage.getItem(SAVE_KEY); }

function loadGame() {
  const raw = localStorage.getItem(SAVE_KEY);
  if (!raw) return false;
  const data = JSON.parse(raw);
  player.pos.set(data.pos.x, data.pos.y, data.pos.z);
  player.yaw = data.yaw;
  player.health = data.health; player.hunger = data.hunger; player.thirst = data.thirst; player.stamina = data.stamina;
  player.maxSlots = data.maxSlots; player.inventory = data.inventory || []; player.hotbar = data.hotbar || [null, null, null, null, null];
  player.hasAxe = data.hasAxe; player.day = data.day; player.kills = data.kills || 0;
  player.gathered = data.gathered || { wood: 0, stone: 0, food: 0, water: 0 };
  player.lootOpened = data.lootOpened || 0; player.built = data.built || 0;
  Object.assign(questFlags, data.questFlags || {});
  Object.assign(achievementFlags, data.achievementFlags || {});
  activeQuestId = data.activeQuestId;
  timeOfDay = data.timeOfDay !== undefined ? data.timeOfDay : 0.25;
  (data.placed || []).forEach(p => {
    // recreate placed objects visually
    const h = terrainHeight(p.x, p.z);
    let mesh;
    if (p.type === "campfire") {
      mesh = new THREE.Group();
      const logs = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.5, 0.3, 8), new THREE.MeshStandardMaterial({ color: 0x4a3524 }));
      logs.position.y = 0.15; mesh.add(logs);
      const light = new THREE.PointLight(0xff8844, 1.6, 14); light.position.y = 0.6; mesh.add(light);
    } else {
      mesh = new THREE.Mesh(new THREE.BoxGeometry(2, 1.6, 0.3), new THREE.MeshStandardMaterial({ color: 0x6b4a2a }));
      mesh.position.y = 0.8;
    }
    mesh.position.x = p.x; mesh.position.z = p.z; mesh.position.y += h;
    scene.add(mesh);
    world.placed.push({ mesh, type: p.type, x: p.x, z: p.z });
  });
  player.checkpoint.copy(player.pos);
  return true;
}

/* ================================================================
   GAME FLOW
   ================================================================ */
function startNewGame() {
  initAudio();
  createPlayerMesh();
  createTorchLight();
  player.pos.set(0, terrainHeight(0, 0) + 0.1, 6);
  player.checkpoint.copy(player.pos);
  activeQuestId = "q1";
  gameStarted = true; gameOver = false; victory = false; paused = false;
  $("main-menu").classList.add("hidden");
  $("hud").classList.remove("hidden");
  refreshHotbarAssignment();
  checkQuests();
  renderer.domElement.requestPointerLock();
}

function continueGame() {
  initAudio();
  createPlayerMesh();
  createTorchLight();
  const ok = loadGame();
  if (!ok) { startNewGame(); return; }
  gameStarted = true; gameOver = false; victory = false; paused = false;
  $("main-menu").classList.add("hidden");
  $("hud").classList.remove("hidden");
  refreshHotbarAssignment();
  checkQuests();
  renderer.domElement.requestPointerLock();
}

function createTorchLight() {
  torchLight = new THREE.PointLight(0xffb060, 1.5, 20);
  torchLight.visible = false;
  scene.add(torchLight);
}

function triggerGameOver() {
  gameOver = true;
  paused = true;
  document.exitPointerLock();
  $("gameover-stats").textContent = `Day ${player.day} · Kills ${player.kills} · Chests opened ${player.lootOpened}`;
  $("gameover-screen").classList.remove("hidden");
}

function respawn() {
  player.health = player.maxHealth;
  player.hunger = 70; player.thirst = 70; player.stamina = player.maxStamina;
  player.pos.copy(player.checkpoint);
  gameOver = false; paused = false;
  $("gameover-screen").classList.add("hidden");
  renderer.domElement.requestPointerLock();
}

function triggerVictory() {
  if (victory) return;
  victory = true;
  paused = true;
  document.exitPointerLock();
  checkAchievements();
  $("victory-stats").textContent = `Day ${player.day} · Kills ${player.kills} · Structures built ${player.built} · Chests opened ${player.lootOpened}`;
  $("victory-screen").classList.remove("hidden");
  localStorage.removeItem(SAVE_KEY);
}

function returnToMainMenu() {
  gameStarted = false; paused = true;
  document.exitPointerLock();
  $("hud").classList.add("hidden");
  document.querySelectorAll(".overlay-panel").forEach(p => p.classList.add("hidden"));
  $("gameover-screen").classList.add("hidden");
  $("victory-screen").classList.add("hidden");
  $("main-menu").classList.remove("hidden");
  $("btn-continue").disabled = !hasSaveGame();
}

/* ================================================================
   UI BINDINGS
   ================================================================ */
function bindUI() {
  $("btn-new-game").addEventListener("click", startNewGame);
  $("btn-continue").addEventListener("click", () => { if (hasSaveGame()) continueGame(); });
  $("btn-continue").disabled = !hasSaveGame();
  $("btn-settings-menu").addEventListener("click", () => togglePanel("settings-panel"));
  $("btn-achievements-menu").addEventListener("click", () => togglePanel("achievements-panel"));

  document.querySelectorAll(".btn-close").forEach(btn => {
    btn.addEventListener("click", () => {
      $(btn.dataset.close).classList.add("hidden");
      if (gameStarted && !paused) renderer.domElement.requestPointerLock();
    });
  });

  $("btn-open-inventory").addEventListener("click", () => togglePanel("inventory-panel"));
  $("btn-open-crafting").addEventListener("click", () => togglePanel("crafting-panel"));
  $("btn-open-map").addEventListener("click", () => togglePanel("map-panel"));
  $("btn-open-quests").addEventListener("click", () => togglePanel("quests-panel"));
  $("btn-open-pause").addEventListener("click", togglePause);

  $("btn-resume").addEventListener("click", togglePause);
  $("btn-save").addEventListener("click", saveGame);
  $("btn-pause-settings").addEventListener("click", () => togglePanel("settings-panel"));
  $("btn-pause-achievements").addEventListener("click", () => togglePanel("achievements-panel"));
  $("btn-quit").addEventListener("click", () => { saveGame(); returnToMainMenu(); });

  $("btn-apply-settings").addEventListener("click", () => {
    settings.sensitivity = parseFloat($("set-sensitivity").value);
    settings.fov = parseFloat($("set-fov").value);
    settings.masterVol = parseFloat($("set-master-vol").value);
    settings.ambientVol = parseFloat($("set-ambient-vol").value);
    settings.sfxVol = parseFloat($("set-sfx-vol").value);
    settings.quality = $("set-quality").value;
    settings.invertY = $("set-invert-y").checked;
    camera.fov = settings.fov; camera.updateProjectionMatrix();
    if (masterGain) masterGain.gain.value = settings.masterVol;
    if (sfxGain) sfxGain.gain.value = settings.sfxVol;
    if (ambientGain) ambientGain.gain.value = settings.ambientVol;
    renderer.shadowMap.enabled = settings.quality !== "low";
    saveSettings();
    toast("Settings applied");
  });

  $("btn-respawn").addEventListener("click", respawn);
  $("btn-gameover-menu").addEventListener("click", () => { returnToMainMenu(); });
  $("btn-play-again").addEventListener("click", () => { localStorage.removeItem(SAVE_KEY); location.reload(); });
  $("btn-victory-menu").addEventListener("click", () => { returnToMainMenu(); });

  document.querySelectorAll(".hotbar-slot").forEach(el => {
    el.addEventListener("click", () => selectHotbar(parseInt(el.dataset.slot)));
  });

  window.addEventListener("beforeunload", () => { if (gameStarted && !gameOver && !victory) saveGame(); });
  setInterval(() => { if (gameStarted && !gameOver && !victory) saveGame(); }, 60000);
}

/* ================================================================
   MAIN LOOP
   ================================================================ */
function animate() {
  requestAnimationFrame(animate);
  const dt = Math.min(clock.getDelta(), 0.1);

  if (gameStarted && !paused && !gameOver && !victory) {
    updatePlayer(dt);
    updateEnemies(dt);
    updateEnvironment(dt);
    updateRain(dt);
    if (attackCooldown > 0) attackCooldown -= dt;
    updateHUD(dt);
    checkQuests();
    checkAchievements();
  }

  renderer.render(scene, camera);
}

/* ---------- BOOT ---------- */
window.addEventListener("DOMContentLoaded", init);

})();