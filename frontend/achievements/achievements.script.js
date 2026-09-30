import * as THREE from "./vendor/three.module.min.js?v=20260919-achievement-map-v23";
import { auth, db } from "../login/firebase-config.js";
import { doc, onSnapshot } from "https://www.gstatic.com/firebasejs/10.11.1/firebase-firestore.js";
import { onAuthStateChanged } from "https://www.gstatic.com/firebasejs/10.11.1/firebase-auth.js";
import { ACHIEVEMENT_DEFINITIONS } from "../themes/achievement_definitions.js?v=20260919-achievement-map-v23";
import { normalizeAchievements, summarizeAchievements } from "./achievements.model.js?v=20260919-achievement-map-v23";
import { achievementText, registerAchievementTranslations } from "./achievements.i18n.js?v=20260919-achievement-map-v23";

const WORLD_HEIGHT = 720;
const WORLD_WIDTH = 2660;
const BACKDROP_WIDTH = 1440;
const INITIAL_SELECTION = "msg_sent";

const SOURCE_MAP_LAYOUT = [
  {
    id: "early-adopter",
    title: "Early Adopter",
    subtitle: "Day One",
    description: "You were here at the beginning and helped shape the first VibeLink connections.",
    icon: "flame",
    tone: "#ff4f91",
    status: "unlocked",
    date: "Unlocked 1 Sep 2026",
    x: 110,
    y: 560,
    progress: {
      value: 100,
      label: "First milestone completed",
      next: "Next level: Founding Voice",
    },
  },
  {
    id: "connection-maker",
    title: "Connection Maker",
    subtitle: "Brings people together",
    description: "Create connections that make new conversations feel natural from the start.",
    icon: "users",
    tone: "#25dcff",
    status: "unlocked",
    date: "Unlocked 3 Sep 2026",
    x: 330,
    y: 390,
    progress: {
      value: 72,
      label: "18 of 25 accepted connections",
      next: "Next level: Social Bridge",
    },
  },
  {
    id: "curious-explorer",
    title: "Curious Explorer",
    subtitle: "Questions more",
    description: "Keep curiosity alive by discovering people, perspectives and stories beyond your usual circle.",
    icon: "star",
    tone: "#ffd34f",
    status: "progress",
    date: "In progress",
    x: 570,
    y: 550,
    progress: {
      value: 46,
      label: "23 of 50 discovery prompts explored",
      next: "Unlock: Curious Explorer",
    },
  },
  {
    id: "great-conversationalist",
    title: "Great Conversationalist",
    subtitle: "Turns simple chats into meaningful connections",
    description: "Turn simple chats into meaningful connections.",
    icon: "message",
    tone: "#d541ff",
    status: "unlocked",
    date: "Unlocked 8 Sep 2026",
    x: 810,
    y: 310,
    progress: {
      value: 60,
      label: "3 of 5 meaningful conversations",
      next: "Next level: Conversation Catalyst",
    },
  },
  {
    id: "positive-vibes",
    title: "Positive Vibes",
    subtitle: "Always",
    description: "Make conversations warmer through supportive reactions and consistently positive interactions.",
    icon: "leaf",
    tone: "#20efbc",
    status: "unlocked",
    date: "Unlocked 11 Sep 2026",
    x: 1040,
    y: 450,
    progress: {
      value: 81,
      label: "81 positive interactions recorded",
      next: "Next level: Bright Presence",
    },
  },
  {
    id: "creative-spirit",
    title: "Creative Spirit",
    subtitle: "Sees beauty everywhere",
    description: "Bring imagination into your profile and conversations through original moments and ideas.",
    icon: "camera",
    tone: "#b444ff",
    status: "unlocked",
    date: "Unlocked 14 Sep 2026",
    x: 1260,
    y: 365,
    progress: {
      value: 64,
      label: "16 of 25 creative moments shared",
      next: "Next level: Story Weaver",
    },
  },
  {
    id: "hidden-seven",
    title: "Keep exploring",
    subtitle: "",
    description: "Continue building meaningful activity to reveal this achievement.",
    icon: "lock",
    tone: "#7c9fc2",
    status: "locked",
    date: "Achievement hidden",
    x: 1510,
    y: 260,
    progress: {
      value: 28,
      label: "Progress is still hidden",
      next: "Keep exploring to reveal the goal",
    },
  },
  {
    id: "hidden-eight",
    title: "Keep exploring",
    subtitle: "",
    description: "A future achievement waits further along your VibeLink journey.",
    icon: "lock",
    tone: "#7c9fc2",
    status: "locked",
    date: "Achievement hidden",
    x: 1740,
    y: 170,
    progress: {
      value: 12,
      label: "Progress is still hidden",
      next: "Keep exploring to reveal the goal",
    },
  },
  {
    id: "hidden-nine",
    title: "Hidden milestone",
    subtitle: "",
    description: "This part of the constellation will reveal itself as your journey grows.",
    icon: "lock",
    tone: "#7c9fc2",
    status: "locked",
    date: "Achievement hidden",
    x: 1980,
    y: 330,
    progress: {
      value: 8,
      label: "Progress is still hidden",
      next: "Continue your journey",
    },
  },
  {
    id: "hidden-ten",
    title: "Hidden milestone",
    subtitle: "",
    description: "A later achievement, connected to a chapter you have not reached yet.",
    icon: "lock",
    tone: "#7c9fc2",
    status: "locked",
    date: "Achievement hidden",
    x: 2210,
    y: 220,
    progress: {
      value: 4,
      label: "Progress is still hidden",
      next: "Continue your journey",
    },
  },
  {
    id: "hidden-eleven",
    title: "Beyond the horizon",
    subtitle: "",
    description: "The achievement path continues as VibeLink gains new experiences.",
    icon: "lock",
    tone: "#7c9fc2",
    status: "locked",
    date: "Achievement hidden",
    x: 2460,
    y: 390,
    progress: {
      value: 0,
      label: "Not started",
      next: "Future achievement",
    },
  },
];

const SOURCE_ORDER = [
  "days_streak",
  "vibe_master",
  "journalist",
  "msg_sent",
  "expressive",
  "time_traveler",
  "marathon",
  "weekend_warrior",
  "night_owl",
  "early_bird",
  "lightning",
];
const UNIT_KEY_BY_ID = {
  days_streak: "ach_unit_days",
  msg_sent: "ach_unit_messages",
  vibe_master: "ach_unit_moments",
  journalist: "ach_unit_quests",
  expressive: "ach_unit_expressions",
  time_traveler: "ach_unit_minutes",
  marathon: "ach_unit_minutes",
  weekend_warrior: "ach_unit_weekends",
  night_owl: "ach_unit_messages",
  early_bird: "ach_unit_messages",
  lightning: "ach_unit_replies",
};
const definitionById = new Map(ACHIEVEMENT_DEFINITIONS.map((definition) => [definition.id, definition]));
const t = achievementText;
let liveStats = {};
const escapeHtml = (value) => String(value ?? "").replace(/[&<>"']/g, (character) => ({
  "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;",
}[character]));

function formatNumber(value) {
  return Number(value || 0).toLocaleString(window.LanguageProvider?.currentLang || "en");
}

function currentLanguage() {
  const requested = window.LanguageProvider?.currentLang || localStorage.getItem("appLang") || "en";
  return requested === "ro" ? "ro" : "en";
}

function buildAchievements(stats = {}) {
  const normalized = normalizeAchievements(SOURCE_ORDER.map((id) => {
    const definition = definitionById.get(id);
    const thresholds = definition?.tiers || [1];
    const currentValue = Math.max(0, Number(stats?.[id]) || 0);
    const currentLevel = thresholds.filter((threshold) => currentValue >= threshold).length;
    const previousThreshold = currentLevel > 0 ? thresholds[currentLevel - 1] : 0;
    const nextThreshold = thresholds[currentLevel] ?? thresholds[thresholds.length - 1];
    const span = Math.max(1, nextThreshold - previousThreshold);
    const progress = currentLevel >= thresholds.length ? 1 : (currentValue - previousThreshold) / span;
    return {
      ...definition,
      type: "progressive",
      icon: `fa-solid ${definition?.icon || "fa-trophy"}`,
      thresholds,
      unitKey: UNIT_KEY_BY_ID[id],
      currentValue,
      currentLevel,
      maxLevel: thresholds.length,
      nextThreshold,
      progress,
    };
  }));

  return normalized.map((item, index) => {
    const layout = SOURCE_MAP_LAYOUT[index] || SOURCE_MAP_LAYOUT[SOURCE_MAP_LAYOUT.length - 1];
    const language = currentLanguage();
    const status = item.unlocked ? "unlocked" : item.state === "in-progress" ? "progress" : "locked";
    const unit = item.unitKey ? t(item.unitKey) : "";
    const nextLevel = item.completed
      ? t("ach_studio_max")
      : t("ach_studio_next_level_name", { level: item.currentLevel + 1 });
    const progressLabel = item.completed
      ? `${formatNumber(item.currentValue)} ${unit}`.trim()
      : `${formatNumber(item.currentValue)} / ${formatNumber(item.nextThreshold)} ${unit}`.trim();

    return {
      ...item,
      title: item.title?.[language] || item.title?.en || item.id,
      subtitle: item.completed
        ? t("ach_studio_max")
        : item.currentLevel > 0
          ? t("ach_studio_compact_level", { current: item.currentLevel, max: item.maxLevel })
          : t("ach_studio_locked"),
      description: String(item.desc?.[language] || item.desc?.en || "")
        .replaceAll("{n}", formatNumber(item.completed ? item.thresholds.at(-1) : item.nextThreshold)),
      tone: layout.tone,
      status,
      date: "",
      x: layout.x,
      y: layout.y,
      progress: {
        value: Math.round((item.progress || 0) * 100),
        label: progressLabel,
        next: nextLevel,
      },
    };
  });
}

let achievements = buildAchievements();

const map = document.querySelector("#achievementMap");
const canvas = document.querySelector("#constellationCanvas");
const nodesRoot = document.querySelector("#achievementNodes");
const filterButtons = [...document.querySelectorAll(".filter-button")];
const detailsBadge = document.querySelector("#detailsBadge");
const detailsIcon = document.querySelector("#detailsIcon");
const detailsTitle = document.querySelector("#detailsTitle");
const detailsDescription = document.querySelector("#detailsDescription");
const detailsStatus = document.querySelector("#detailsStatus");
const detailsStatusText = document.querySelector("#detailsStatusText");
const detailsStatusUse = document.querySelector("#detailsStatusIcon");
const detailsDate = document.querySelector("#detailsDate");
const progressText = document.querySelector("#progressText");
const progressBar = document.querySelector("#progressBar");
const progressTrack = document.querySelector(".progress-track");
const nextLevel = document.querySelector("#nextLevel");
const unlockedCount = document.querySelector("#ach-unlocked-count");
const progressCount = document.querySelector("#ach-progress-count");
const emptyMessage = document.querySelector("#achievementEmpty");

let selectedId = INITIAL_SELECTION;
let activeFilter = "all";
let panX = 0;
let viewportWorldWidth = 1;
let pixelsPerWorldUnit = 1;
let dragState = null;
let renderer;
let scene;
let camera;
let backgroundScene;
let backgroundCamera;
let routeGroup;
let sceneReady = false;
let controller = null;
let resizeObserver = null;
let statsUnsubscribe = null;
let authUnsubscribe = null;
let panAnimationFrame = 0;
let loadGeneration = 0;

let achievementById = new Map(achievements.map((achievement) => [achievement.id, achievement]));

function worldPoint(point, z = 0) {
  return new THREE.Vector3(point.x, WORLD_HEIGHT - point.y, z);
}

function clamp(value, minimum, maximum) {
  return Math.min(Math.max(value, minimum), maximum);
}

function seededRandom(seed) {
  let value = seed >>> 0;

  return () => {
    value += 0x6d2b79f5;
    let result = value;
    result = Math.imul(result ^ (result >>> 15), result | 1);
    result ^= result + Math.imul(result ^ (result >>> 7), result | 61);
    return ((result ^ (result >>> 14)) >>> 0) / 4294967296;
  };
}

function createGlowTexture() {
  const textureCanvas = document.createElement("canvas");
  textureCanvas.width = 64;
  textureCanvas.height = 64;

  const context = textureCanvas.getContext("2d");
  const gradient = context.createRadialGradient(32, 32, 0, 32, 32, 32);
  gradient.addColorStop(0, "rgba(255,255,255,1)");
  gradient.addColorStop(0.16, "rgba(255,255,255,0.95)");
  gradient.addColorStop(0.44, "rgba(255,255,255,0.3)");
  gradient.addColorStop(1, "rgba(255,255,255,0)");

  context.fillStyle = gradient;
  context.fillRect(0, 0, 64, 64);

  const texture = new THREE.CanvasTexture(textureCanvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

function createStarField(glowTexture) {
  const random = seededRandom(91427);
  const positions = [];
  const colors = [];
  const palette = [
    new THREE.Color("#279dff"),
    new THREE.Color("#2ddfff"),
    new THREE.Color("#8d43ff"),
    new THREE.Color("#ff2eb6"),
  ];

  for (let index = 0; index < 760; index += 1) {
    const x = random() * BACKDROP_WIDTH;
    const y = 28 + random() * (WORLD_HEIGHT - 56);
    const color = palette[Math.floor(random() * palette.length)].clone();
    color.multiplyScalar(0.58 + random() * 0.42);

    positions.push(x, WORLD_HEIGHT - y, -18 - random() * 4);
    colors.push(color.r, color.g, color.b);
  }

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute("color", new THREE.Float32BufferAttribute(colors, 3));

  const material = new THREE.PointsMaterial({
    map: glowTexture,
    size: 5.2,
    sizeAttenuation: false,
    transparent: true,
    opacity: 0.42,
    vertexColors: true,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    depthTest: false,
  });

  backgroundScene.add(new THREE.Points(geometry, material));
}

function applyTubeGradient(geometry, tubularSegments, radialSegments) {
  const colors = new Float32Array(geometry.attributes.position.count * 3);
  const colorStops = [
    { at: 0, color: new THREE.Color("#8f39ff") },
    { at: 0.24, color: new THREE.Color("#ff35ae") },
    { at: 0.5, color: new THREE.Color("#e92fd0") },
    { at: 0.72, color: new THREE.Color("#8e46ff") },
    { at: 1, color: new THREE.Color("#ff35b4") },
  ];
  const ringSize = radialSegments + 1;

  for (let index = 0; index < geometry.attributes.position.count; index += 1) {
    const segment = Math.floor(index / ringSize);
    const t = clamp(segment / tubularSegments, 0, 1);
    const color = new THREE.Color();
    let lower = colorStops[0];
    let upper = colorStops[colorStops.length - 1];

    for (let stopIndex = 1; stopIndex < colorStops.length; stopIndex += 1) {
      if (t <= colorStops[stopIndex].at) {
        lower = colorStops[stopIndex - 1];
        upper = colorStops[stopIndex];
        break;
      }
    }

    const stopSpan = Math.max(upper.at - lower.at, 0.0001);
    color.lerpColors(lower.color, upper.color, (t - lower.at) / stopSpan);

    colors[index * 3] = color.r;
    colors[index * 3 + 1] = color.g;
    colors[index * 3 + 2] = color.b;
  }

  geometry.setAttribute("color", new THREE.BufferAttribute(colors, 3));
}

function createPathParticleField(curve, glowTexture, target = scene) {
  const random = seededRandom(55381);
  const positions = [];
  const colors = [];
  const palette = [
    new THREE.Color("#ff35b5"),
    new THREE.Color("#d85cff"),
    new THREE.Color("#52dfff"),
    new THREE.Color("#ffd6f4"),
  ];

  for (let index = 0; index < 330; index += 1) {
    const t = random();
    const point = curve.getPointAt(t);
    const tangent = curve.getTangentAt(t);
    const normalX = -tangent.y;
    const normalY = tangent.x;
    const spread = (random() - 0.5) * (10 + random() * 28);
    const longitudinal = (random() - 0.5) * 11;
    const color = palette[Math.floor(random() * palette.length)].clone();

    color.multiplyScalar(0.68 + random() * 0.4);
    positions.push(
      point.x + normalX * spread + tangent.x * longitudinal,
      point.y + normalY * spread + tangent.y * longitudinal,
      1.2 + random() * 0.8,
    );
    colors.push(color.r, color.g, color.b);
  }

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute("color", new THREE.Float32BufferAttribute(colors, 3));

  const material = new THREE.PointsMaterial({
    map: glowTexture,
    size: 4.2,
    sizeAttenuation: false,
    transparent: true,
    opacity: 0.56,
    vertexColors: true,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    depthTest: false,
  });

  target.add(new THREE.Points(geometry, material));
}

function createPathLightBeads(curve, glowTexture, target = scene) {
  const positions = [];
  const colors = [];
  const beadColors = ["#ffffff", "#ff58c8", "#b94cff", "#62dcff"];
  const beadStops = [0.055, 0.155, 0.285, 0.405, 0.545, 0.69, 0.835, 0.955];

  beadStops.forEach((t, index) => {
    const point = curve.getPointAt(t);
    const color = new THREE.Color(beadColors[index % beadColors.length]);
    positions.push(point.x, point.y, 3.5);
    colors.push(color.r, color.g, color.b);
  });

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute("color", new THREE.Float32BufferAttribute(colors, 3));

  const material = new THREE.PointsMaterial({
    map: glowTexture,
    size: 13,
    sizeAttenuation: false,
    transparent: true,
    opacity: 0.92,
    vertexColors: true,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    depthTest: false,
  });

  target.add(new THREE.Points(geometry, material));
}

const ROUTE_START = { x: -120, y: 638 };
const ROUTE_END = { x: WORLD_WIDTH + 100, y: 300 };
const ROUTE_BENDS = [
  { x: 220, y: 492 },
  { x: 452, y: 442 },
  { x: 684, y: 492 },
  { x: 920, y: 340 },
  { x: 1152, y: 448 },
  { x: 1382, y: 292 },
  { x: 1624, y: 182 },
  { x: 1860, y: 274 },
  { x: 2096, y: 176 },
  { x: 2332, y: 314 },
];

function buildRouteControls(lastAchievementIndex, includeTail = false) {
  const controls = [ROUTE_START];

  for (let index = 0; index <= lastAchievementIndex; index += 1) {
    controls.push(achievements[index]);
    if (index < lastAchievementIndex) controls.push(ROUTE_BENDS[index]);
  }

  if (includeTail) controls.push(ROUTE_END);
  return controls.map((item) => worldPoint(item));
}

function createRouteCurve(controls) {
  if (controls.length === 2) return new THREE.LineCurve3(controls[0], controls[1]);
  return new THREE.CatmullRomCurve3(controls, false, "centripetal", 0.38);
}

function createCompletedPath() {
  const lastUnlockedIndex = achievements.reduce(
    (lastIndex, achievement, index) => achievement.unlocked ? index : lastIndex,
    -1,
  );
  if (lastUnlockedIndex < 0) return;

  const glowTexture = createGlowTexture();
  const controls = buildRouteControls(lastUnlockedIndex);
  const curve = createRouteCurve(controls);
  const segments = Math.max(90, controls.length * 38);
  const radialSegments = 10;

  const glowGeometry = new THREE.TubeGeometry(curve, segments, 8.5, radialSegments, false);
  const glowMaterial = new THREE.MeshBasicMaterial({
    color: 0xff27b0,
    transparent: true,
    opacity: 0.052,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    depthTest: false,
  });

  const innerGlowGeometry = new THREE.TubeGeometry(curve, segments, 3.7, radialSegments, false);
  const innerGlowMaterial = new THREE.MeshBasicMaterial({
    color: 0xef31c1,
    transparent: true,
    opacity: 0.19,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    depthTest: false,
  });

  const pathGeometry = new THREE.TubeGeometry(curve, segments, 1.38, radialSegments, false);
  applyTubeGradient(pathGeometry, segments, radialSegments);

  const pathMaterial = new THREE.MeshBasicMaterial({
    vertexColors: true,
    transparent: true,
    opacity: 0.98,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    depthTest: false,
  });

  const coreGeometry = new THREE.TubeGeometry(curve, segments, 0.46, 6, false);
  const coreMaterial = new THREE.MeshBasicMaterial({
    color: 0xffd6f4,
    transparent: true,
    opacity: 0.82,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    depthTest: false,
  });

  routeGroup.add(new THREE.Mesh(glowGeometry, glowMaterial));
  routeGroup.add(new THREE.Mesh(innerGlowGeometry, innerGlowMaterial));
  routeGroup.add(new THREE.Mesh(pathGeometry, pathMaterial));
  routeGroup.add(new THREE.Mesh(coreGeometry, coreMaterial));
  createPathParticleField(curve, glowTexture, routeGroup);
  createPathLightBeads(curve, glowTexture, routeGroup);
}

function createLockedPath() {
  const controls = buildRouteControls(achievements.length - 1, true);
  const curve = createRouteCurve(controls.map((point) => point.setZ(-0.5)));
  const geometry = new THREE.BufferGeometry().setFromPoints(curve.getPoints(320));

  const shadowMaterial = new THREE.LineBasicMaterial({
    color: 0x7890a7,
    transparent: true,
    opacity: 0.18,
    depthWrite: false,
    depthTest: false,
  });

  const dashMaterial = new THREE.LineDashedMaterial({
    color: 0x96aec4,
    transparent: true,
    opacity: 0.72,
    dashSize: 14,
    gapSize: 11,
    depthWrite: false,
    depthTest: false,
  });

  const shadowLine = new THREE.Line(geometry, shadowMaterial);
  const dashedLine = new THREE.Line(geometry.clone(), dashMaterial);
  dashedLine.computeLineDistances();

  routeGroup.add(shadowLine);
  routeGroup.add(dashedLine);
}

function rebuildAchievementRoute() {
  if (!scene) return;

  if (routeGroup) {
    scene.remove(routeGroup);
    disposeObjectTree(routeGroup);
  }

  routeGroup = new THREE.Group();
  createLockedPath();
  createCompletedPath();
  scene.add(routeGroup);
}

function initializeThreeScene() {
  renderer = new THREE.WebGLRenderer({
    canvas,
    alpha: true,
    antialias: true,
    powerPreference: "low-power",
  });

  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.autoClear = false;

  backgroundScene = new THREE.Scene();
  backgroundCamera = new THREE.OrthographicCamera(0, 1, WORLD_HEIGHT, 0, 0.1, 300);
  backgroundCamera.position.set(0, 0, 120);

  scene = new THREE.Scene();
  camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.1, 300);
  camera.position.set(0, WORLD_HEIGHT / 2, 120);
  camera.lookAt(0, WORLD_HEIGHT / 2, 0);

  createStarField(createGlowTexture());
  rebuildAchievementRoute();

  sceneReady = true;
  resizeScene();
}

function resizeScene() {
  if (!sceneReady) return;

  const width = Math.max(map.clientWidth, 1);
  const height = Math.max(map.clientHeight, 1);

  pixelsPerWorldUnit = height / WORLD_HEIGHT;
  viewportWorldWidth = width / pixelsPerWorldUnit;
  panX = clamp(panX, 0, Math.max(0, WORLD_WIDTH - viewportWorldWidth));

  camera.left = -viewportWorldWidth / 2;
  camera.right = viewportWorldWidth / 2;
  camera.top = WORLD_HEIGHT / 2;
  camera.bottom = -WORLD_HEIGHT / 2;
  camera.position.x = panX + viewportWorldWidth / 2;
  camera.position.y = WORLD_HEIGHT / 2;
  camera.updateProjectionMatrix();

  backgroundCamera.left = 0;
  backgroundCamera.right = viewportWorldWidth;
  backgroundCamera.top = WORLD_HEIGHT;
  backgroundCamera.bottom = 0;
  backgroundCamera.updateProjectionMatrix();

  renderer.setSize(width, height, false);
  updateNodePositions();
  updatePanIndicators();
  renderScene();
}

function renderScene() {
  if (!sceneReady) return;
  renderer.clear();
  renderer.render(backgroundScene, backgroundCamera);
  renderer.clearDepth();
  renderer.render(scene, camera);
}

function setPan(nextPan, markAsMoved = true) {
  const maximumPan = Math.max(0, WORLD_WIDTH - viewportWorldWidth);
  const clamped = clamp(nextPan, 0, maximumPan);

  if (Math.abs(clamped - panX) < 0.01) return false;

  panX = clamped;
  camera.position.x = panX + viewportWorldWidth / 2;

  if (markAsMoved) {
    map.classList.add("has-moved");
  }

  updateNodePositions();
  updatePanIndicators();
  renderScene();
  return true;
}

function updatePanIndicators() {
  const maximumPan = Math.max(0, WORLD_WIDTH - viewportWorldWidth);
  map.classList.toggle("can-pan-left", panX > 1);
  map.classList.toggle("can-pan-right", panX < maximumPan - 1);
}

function updateNodePositions() {
  const nodes = nodesRoot.querySelectorAll(".achievement-node");

  nodes.forEach((node) => {
    const achievement = achievementById.get(node.dataset.achievementId);
    if (!achievement) return;

    const screenX = (achievement.x - panX) * pixelsPerWorldUnit;
    const screenY = achievement.y * pixelsPerWorldUnit;

    node.style.left = `${screenX}px`;
    node.style.top = `${screenY}px`;
  });
}

function renderNodes() {
  nodesRoot.replaceChildren();

  achievements.forEach((achievement) => {
    const node = document.createElement("button");
    const isSelected = achievement.id === selectedId;
    const filtered = isFiltered(achievement);

    node.type = "button";
    node.className = [
      "achievement-node",
      isSelected ? "is-selected" : "",
      achievement.status === "locked" ? "is-locked" : "",
      achievement.status === "progress" ? "is-progress" : "",
      filtered ? "is-filtered" : "",
    ].filter(Boolean).join(" ");

    node.dataset.achievementId = achievement.id;
    node.style.setProperty("--tone", achievement.tone);
    node.setAttribute("aria-pressed", String(isSelected));
    node.setAttribute("aria-label", `${achievement.title}: ${statusLabel(achievement.status)}`);
    node.setAttribute("aria-hidden", String(filtered));
    node.tabIndex = filtered ? -1 : 0;
    node.disabled = filtered;

    node.innerHTML = `
      <span class="achievement-badge" aria-hidden="true">
        <span class="badge-core">
          <i class="${achievement.icon}"></i>
        </span>
      </span>
      <span class="node-copy">
        <span class="node-title">${escapeHtml(achievement.title)}</span>
        ${achievement.subtitle ? `<span class="node-subtitle">${escapeHtml(achievement.subtitle)}</span>` : ""}
      </span>
    `;

    node.addEventListener("click", () => selectAchievement(achievement.id));
    nodesRoot.append(node);
  });

  updateNodePositions();
}

function isFiltered(achievement) {
  if (activeFilter === "all") return false;
  if (activeFilter === "unlocked") return !achievement.unlocked;
  if (activeFilter === "progress") return achievement.completed || achievement.currentValue <= 0;
  return false;
}

function statusLabel(status) {
  if (status === "unlocked") return t("ach_studio_unlocked");
  if (status === "progress") return t("ach_studio_in_progress");
  return t("ach_studio_locked");
}

function statusIcon(status) {
  if (status === "unlocked") return "check";
  if (status === "progress") return "star";
  return "lock";
}

function selectAchievement(id) {
  const achievement = achievementById.get(id);
  if (!achievement || isFiltered(achievement)) return;

  selectedId = id;
  updateDetails(achievement);
  renderNodes();
  keepAchievementVisible(achievement);
}

function keepAchievementVisible(achievement) {
  const leftSafeEdge = panX + 145 / pixelsPerWorldUnit;
  const rightSafeEdge = panX + viewportWorldWidth - 145 / pixelsPerWorldUnit;

  if (achievement.x < leftSafeEdge || achievement.x > rightSafeEdge) {
    animatePanTo(achievement.x - viewportWorldWidth / 2);
  }
}

function animatePanTo(target) {
  cancelAnimationFrame(panAnimationFrame);
  const maximumPan = Math.max(0, WORLD_WIDTH - viewportWorldWidth);
  const destination = clamp(target, 0, maximumPan);
  const start = panX;
  const distance = destination - start;
  const startedAt = performance.now();
  const duration = 340;

  function frame(now) {
    const elapsed = clamp((now - startedAt) / duration, 0, 1);
    const eased = 1 - Math.pow(1 - elapsed, 3);
    setPan(start + distance * eased);

    if (elapsed < 1) {
      panAnimationFrame = requestAnimationFrame(frame);
    }
  }

  panAnimationFrame = requestAnimationFrame(frame);
}

function updateDetails(achievement) {
  if (!achievement) {
    detailsTitle.textContent = t("ach_studio_empty");
    detailsDescription.textContent = "";
    detailsBadge.hidden = true;
    detailsStatus.hidden = true;
    detailsDate.hidden = true;
    document.querySelector("#progressSection").hidden = true;
    return;
  }

  detailsBadge.hidden = false;
  detailsStatus.hidden = false;
  document.querySelector("#progressSection").hidden = false;
  detailsBadge.style.setProperty("--tone", achievement.tone);
  detailsIcon.className = achievement.icon;
  detailsTitle.textContent = achievement.title;
  detailsDescription.textContent = achievement.description;
  detailsStatus.dataset.status = achievement.status;
  detailsStatusText.textContent = statusLabel(achievement.status);
  detailsStatusUse.className = `fa-solid fa-${statusIcon(achievement.status)}`;
  detailsDate.textContent = achievement.date;
  detailsDate.hidden = !achievement.date;

  const progress = achievement.progress;
  progressText.textContent = progress.label;
  progressBar.style.width = `${progress.value}%`;
  progressTrack.setAttribute("aria-valuenow", String(progress.value));
  nextLevel.textContent = progress.next;
}

function setupPanInteractions(signal) {
  map.addEventListener("pointerdown", (event) => {
    if (event.target.closest(".achievement-node")) return;

    dragState = {
      pointerId: event.pointerId,
      startClientX: event.clientX,
      startPanX: panX,
      moved: false,
    };

    map.setPointerCapture(event.pointerId);
    map.classList.add("is-dragging");
  }, { signal });

  map.addEventListener("pointermove", (event) => {
    if (!dragState || dragState.pointerId !== event.pointerId) return;

    const deltaPixels = event.clientX - dragState.startClientX;
    if (Math.abs(deltaPixels) > 4) dragState.moved = true;

    setPan(dragState.startPanX - deltaPixels / pixelsPerWorldUnit);
  }, { signal });

  function endDrag(event) {
    if (!dragState || dragState.pointerId !== event.pointerId) return;

    if (map.hasPointerCapture(event.pointerId)) {
      map.releasePointerCapture(event.pointerId);
    }

    dragState = null;
    map.classList.remove("is-dragging");
  }

  map.addEventListener("pointerup", endDrag, { signal });
  map.addEventListener("pointercancel", endDrag, { signal });

  map.addEventListener("wheel", (event) => {
    const delta = Math.abs(event.deltaX) > Math.abs(event.deltaY) ? event.deltaX : event.deltaY;
    if (Math.abs(delta) < 0.1) return;

    if (setPan(panX + delta / pixelsPerWorldUnit)) event.preventDefault();
  }, { passive: false, signal });

  map.addEventListener("keydown", (event) => {
    if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") return;

    event.preventDefault();
    const direction = event.key === "ArrowRight" ? 1 : -1;
    setPan(panX + direction * 150);
  }, { signal });
}

function applyTranslations() {
  registerAchievementTranslations();
  document.querySelectorAll("#achievements-view [data-i18n]").forEach((element) => {
    element.textContent = t(element.dataset.i18n);
  });
  document.querySelectorAll("#achievements-view [data-ach-label]").forEach((element) => {
    element.setAttribute("aria-label", t(element.dataset.achLabel));
  });
  document.querySelectorAll("#achievements-view [data-ach-asset]").forEach((image) => {
    image.src = new URL(`./assets/${image.dataset.achAsset}`, import.meta.url).href;
  });
}

function renderSummary() {
  const summary = summarizeAchievements(achievements);
  unlockedCount.textContent = formatNumber(summary.unlocked);
  progressCount.textContent = formatNumber(summary.inProgress);
}

function refreshPresentation() {
  achievements = buildAchievements(liveStats);
  achievementById = new Map(achievements.map((achievement) => [achievement.id, achievement]));
  if (!achievementById.has(selectedId)) selectedId = INITIAL_SELECTION;

  const selected = achievementById.get(selectedId);
  if (!selected || isFiltered(selected)) {
    selectedId = achievements.find((achievement) => !isFiltered(achievement))?.id || "";
  }

  renderSummary();
  renderNodes();
  updateDetails(achievementById.get(selectedId));
  emptyMessage.hidden = achievements.some((achievement) => !isFiltered(achievement));
  if (sceneReady) {
    rebuildAchievementRoute();
    renderScene();
  }
}

function watchRealStats(generation) {
  authUnsubscribe?.();
  statsUnsubscribe?.();
  statsUnsubscribe = null;

  authUnsubscribe = onAuthStateChanged(auth, (user) => {
    statsUnsubscribe?.();
    statsUnsubscribe = null;
    if (generation !== loadGeneration || !controller) return;

    if (!user) {
      liveStats = {};
      refreshPresentation();
      return;
    }

    statsUnsubscribe = onSnapshot(
      doc(db, "users", user.uid),
      (snapshot) => {
        if (generation !== loadGeneration || !controller) return;
        liveStats = snapshot.exists() && snapshot.data()?.stats && typeof snapshot.data().stats === "object"
          ? snapshot.data().stats
          : {};
        refreshPresentation();
      },
      (error) => {
        console.error("Achievement progress could not be loaded.", error);
        if (generation === loadGeneration) refreshPresentation();
      },
    );
  });
}

function applyFilter(button) {
  activeFilter = button.dataset.filter;
  filterButtons.forEach((candidate) => {
    const active = candidate === button;
    candidate.classList.toggle("is-active", active);
    candidate.setAttribute("aria-pressed", String(active));
  });

  const selected = achievementById.get(selectedId);
  if (!selected || isFiltered(selected)) {
    const firstVisible = achievements.find((item) => !isFiltered(item));
    selectedId = firstVisible?.id || "";
    if (firstVisible) keepAchievementVisible(firstVisible);
  }

  renderNodes();
  updateDetails(achievementById.get(selectedId));
  emptyMessage.hidden = achievements.some((achievement) => !isFiltered(achievement));
}

function disposeObjectTree(root) {
  root?.traverse((object) => {
    object.geometry?.dispose?.();
    const materials = Array.isArray(object.material) ? object.material : object.material ? [object.material] : [];
    materials.forEach((material) => {
      material.map?.dispose?.();
      material.dispose?.();
    });
  });
}

function disposeThreeScene() {
  sceneReady = false;
  disposeObjectTree(scene);
  disposeObjectTree(backgroundScene);
  renderer?.setAnimationLoop?.(null);
  renderer?.dispose?.();
  renderer = null;
  scene = null;
  camera = null;
  backgroundScene = null;
  backgroundCamera = null;
  routeGroup = null;
}

export function destroyAchievements() {
  loadGeneration += 1;
  controller?.abort();
  controller = null;
  authUnsubscribe?.();
  authUnsubscribe = null;
  statsUnsubscribe?.();
  statsUnsubscribe = null;
  resizeObserver?.disconnect();
  resizeObserver = null;
  cancelAnimationFrame(panAnimationFrame);
  panAnimationFrame = 0;
  dragState = null;
  map?.classList.remove("is-dragging");
  disposeThreeScene();
}

export function initAchievements() {
  if (!map || map.closest("#achievements-view.hidden")) return;
  destroyAchievements();
  controller = new AbortController();
  const { signal } = controller;
  const generation = ++loadGeneration;

  activeFilter = "all";
  panX = 0;
  map.classList.remove("has-moved", "webgl-unavailable");
  applyTranslations();
  refreshPresentation();
  setupPanInteractions(signal);

  filterButtons.forEach((button) => {
    button.addEventListener("click", () => applyFilter(button), { signal });
  });

  document.querySelector("#ach-back")?.addEventListener("click", async () => {
    destroyAchievements();
    if (window.VibeLinkNavigation?.openPage) await window.VibeLinkNavigation.openPage("profil");
    else document.querySelector('[data-page="profil"]')?.click();
  }, { signal });

  window.addEventListener("vibelink:language-changed", () => {
    applyTranslations();
    refreshPresentation();
  }, { signal });

  try {
    initializeThreeScene();
    resizeObserver = new ResizeObserver(() => resizeScene());
    resizeObserver.observe(map);
  } catch (error) {
    console.error("The achievement constellation could not start.", error);
    map.classList.add("webgl-unavailable");
  }

  watchRealStats(generation);
}

window.initAchievements = initAchievements;
window.destroyAchievements = destroyAchievements;
