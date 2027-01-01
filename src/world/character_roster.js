import { prepareHeroDeformation, heroSurface, alignHeroPanels, kimonoSleeveMask } from './hero_deformation.js';
import { avatarBatches } from '../render/avatar_batches.js';
import { ANIME_HERO_SKILL_MAP } from './anime_hero_skills.js';

const purpleTiming = ANIME_HERO_SKILL_MAP.gojo_purple;
const purpleRelease = purpleTiming.freezeDur / purpleTiming.dur;
const purpleMerge = purpleTiming.mergeAt / purpleTiming.dur;

/**
 * Character Roster Registry, Universal .VRM + .GLB Playable Avatar Loader/Animator,
 * Live Preview Pose Driver, and Celestial 3D Preview Pedestal.
 *
 * 100% self-contained ES module (Three.js r170, zero external runtime deps beyond
 * ctx.THREE / ctx.GLTFLoader / ctx.importVRM). Zero per-frame GC allocations,
 * strict Number.isFinite guards (0 NaN), and ANGLE-safe GLSL (pure multiplication only).
 */

/* ============================================================================
 * 1. LOCKED CHARACTER ROSTER REGISTRY
 * ============================================================================ */

export const CHARACTER_ROSTER = [
  { id: 'kaito-vrm',   name: 'Kaito',    title: 'Astral Swordsman',       format: 'vrm', url: './models/kaito.vrm',                         element: 'Astral',  accent: '#5ef4ff', badge: '✦', stats: { atk: 90, spd: 92, mag: 88 }, desc: 'Young swordsman bearing the Astral Mark of Aether, master of 9 sword arts.' },
  {
    id: 'gojo-glb', name: 'Gojo Satoru', title: 'Six Eyes · Limitless Cursed Technique', format: 'glb',
    url: './models/freefire_new_gojo_coal_model.glb', element: 'Limitless', accent: '#4ce8ff', badge: '∞',
    stats: { atk: 98, spd: 97, mag: 100 }, targetHeight: 1.84,
    hideKaitoGear: true, autoRig: true, winglessFlight: true, skillProfile: 'gojo', featured: true,
    formPairId: 'gojo-shinjuku-glb', formTier: 1, formLabel: 'Form 1',
    signatureMoves: ['🔵 Cursed Technique Lapse: Blue', '🔴 Cursed Technique Reversal: Red', '🟣 Hollow Purple', '🌌 Domain Expansion: Unlimited Void', '⚡ Limitless Rush', '🌀 Spatial Teleport'],
    desc: 'The strongest jujutsu sorcerer wielding the Six Eyes, Limitless, and Domain Expansion: Unlimited Void.'
  },
  {
    id: 'gojo-shinjuku-glb', name: 'Gojo Satoru (Shinjuku)', title: 'Form 2 · Shinjuku Showdown', format: 'glb',
    url: './models/satoru_gojo_shinjuku_battle_version__jjk.glb', element: 'Limitless', accent: '#68f0ff', badge: '∞Ⅱ',
    stats: { atk: 100, spd: 99, mag: 100 }, targetHeight: 1.86,
    hideKaitoGear: true, rigifyRig: true, winglessFlight: true, skillProfile: 'gojo', featured: true,
    combatStyle: 'brawler', basicOrbIcon: '👊',
    basicOrbTitle: 'Six Eyes Martial Arts · 6-Hit Black Flash Punch & Kick Combo (LMB / J)',
    formPairId: 'gojo-glb', formTier: 2, formLabel: 'Form 2',
    signatureMoves: ['🔵 Cursed Technique Lapse: Blue', '🔴 Cursed Technique Reversal: Red', '🟣 Hollow Purple', '🌌 Domain Expansion: Unlimited Void', '⚡ Limitless Rush', '🌀 Spatial Teleport'],
    desc: 'Shinjuku Showdown Gojo Satoru — Six Eyes fully unleashed, absolute Limitless mastery with twin Lapse Blue and Reversal Red orbs blazing in his palms.'
  },
  {
    id: 'sukuna-glb', name: 'Ryomen Sukuna', title: 'King of Curses', format: 'glb',
    url: './models/sukuna.glb', element: 'Cursed Energy', accent: '#ff3248', badge: '⛩',
    stats: { atk: 100, spd: 95, mag: 99 }, targetHeight: 1.88,
    hideKaitoGear: true, autoRig: true, winglessFlight: true, skillProfile: 'sukuna', featured: true,
    combatStyle: 'brawler', basicOrbIcon: '👊',
    basicOrbTitle: 'King of Curses Martial Arts · 6-Hit Black Flash Punch & Kick Combo (LMB / J)',
    formPairId: 'sukuna-form2-glb', formTier: 1, formLabel: 'Form 1',
    signatureMoves: ['🩸 Dismantle', '⚔️ Cleave', '🔥 Divine Flame (Fuga)', '⛩️ Domain Expansion: Malevolent Shrine', '🌑 World Cutting Slash', '⚡ Shadow Blitz Teleport'],
    desc: 'The King of Curses commanding invisible slashes, Divine Flame (Fuga), and the barrierless Domain Expansion: Malevolent Shrine.'
  },
  {
    id: 'sukuna-form2-glb', name: 'Ryomen Sukuna (Heian Form)', title: 'Form 2 · Awakened King of Curses', format: 'glb',
    url: './models/ryomen_sukuna_from_jujutsu_kaisen.glb', element: 'Cursed Energy', accent: '#ff1e3c', badge: '⛩Ⅱ',
    stats: { atk: 100, spd: 98, mag: 100 }, targetHeight: 1.90,
    hideKaitoGear: true, autoRig: true, winglessFlight: true, skillProfile: 'sukuna', featured: true,
    formPairId: 'sukuna-glb', formTier: 2, formLabel: 'Form 2',
    signatureMoves: ['🩸 Dismantle', '⚔️ Cleave', '🔥 Divine Flame (Fuga)', '⛩️ Domain Expansion: Malevolent Shrine', '🌑 World Cutting Slash', '⚡ Shadow Blitz Teleport'],
    desc: 'The awakened Heian form of the King of Curses clad in traditional kimono and dense cursed markings — supreme dominion with Dismantle, Cleave, Divine Flame, and Malevolent Shrine.'
  },
  {
    id: 'shanks-glb', name: 'Shanks · Emperor of the Sea', title: "Red-Haired · Conqueror's Haki", format: 'glb',
    url: './models/one_piece_bounty_rush_shanks_yonko.glb', element: 'Conqueror', accent: '#ff2840', badge: '👑',
    stats: { atk: 100, spd: 96, mag: 95 }, targetHeight: 1.88,
    hideKaitoGear: true, shanksRig: true, winglessFlight: true, skillProfile: 'shanks', featured: true,
    signatureMoves: ['⚡ Divine Departure', '🦅 Gryphon Flame Slash', "👑 Conqueror's Haki", '🌊 Crimson Thunder Domain', '👁️ Red-Hair Barrage'],
    desc: "Red-Haired Emperor of the Sea wielding his legendary blade Gryphon and Conqueror's Haki strong enough to split the heavens."
  },
  {
    id: 'young-gojo-glb', name: 'Young Gojo · Hidden Inventory', title: 'Awakened Six Eyes · The Honored One', format: 'glb',
    url: './models/young_gojo_satoru_-_jujutsu_kaisen_ridho.mnf.glb', element: 'Limitless', accent: '#68e2ff', badge: '∞',
    stats: { atk: 98, spd: 99, mag: 100 }, targetHeight: 1.90, scaleH: 1.90,
    hideKaitoGear: true, youngGojoRig: true, winglessFlight: true, skillProfile: 'young_gojo', featured: true,
    combatStyle: 'brawler', basicOrbIcon: '👊',
    basicOrbTitle: 'Hidden Inventory Six Eyes · 6-Hit Limitless Punch & Kick Combo (LMB / J)',
    signatureMoves: [
      '🌀 Maximum Output: Blue',
      '🔴 Cursed Technique Reversal: Red',
      '✨ The Honored One · Limitless',
      '🟣 Hollow Purple · Awakening',
      '💛 Reverse Cursed Technique (RCT)',
      '⚡ Spatial Teleport · Limitless',
    ],
    desc: 'Gojo Satoru during his Jujutsu High days (Hidden Inventory) — Six Eyes newly awakened with Reverse Cursed Technique, Reversal Red, Maximum Blue, and his first Hollow Purple.'
  },
  {
    id: 'goku-glb', name: 'Son Goku · Saiyan', title: 'Dragon Ball · Kamehameha & Spirit Bomb', format: 'glb',
    url: './models/dbsz_cc_goku_base.glb', element: 'Ki', accent: '#ff9d2e', badge: '龍',
    stats: { atk: 100, spd: 100, mag: 98 }, targetHeight: 1.82, scaleH: 1.82,
    hideKaitoGear: true, gokuRig: true, winglessFlight: true, skillProfile: 'goku', featured: true,
    combatStyle: 'brawler', basicOrbIcon: '👊',
    basicOrbTitle: 'Saiyan Martial Arts · 6-Hit Punch & Kick Combo (LMB / J)',
    signatureMoves: [
      '🌊 Kamehameha',
      '🔥 Kaio-Ken ×20 · Dragon Fist',
      '⚡ Super Saiyan Awakening',
      '🌐 Spirit Bomb',
      '✨ Rapid Ki Barrage',
      '💫 Instant Transmission',
    ],
    desc: 'Legendary Saiyan warrior Son Goku (Dragon Ball Sparking! ZERO) — unleashing overwhelming Ki with Kamehameha, Kaio-Ken ×20, Super Saiyan, Spirit Bomb, and Instant Transmission.'
  },
  { id: 'crimson-vrm', name: 'Crimson',  title: 'Crimson Shadow Bladesman', format: 'vrm', url: './models/100Avatars_001_Crimsom.vrm',        element: 'Pyro', accent: '#ff5d7a', badge: '🔥', stats: { atk: 95, spd: 89, mag: 80 }, desc: 'Phantom assassin with lightning footwork and blazing crimson sword strikes.' },
  { id: 'lemon-vrm',   name: 'Lemon',    title: 'Sunburst Sprite',          format: 'vrm', url: './models/AwesomeLemon.vrm',                    element: 'Light', accent: '#ffd85e', badge: '☀', stats: { atk: 82, spd: 94, mag: 95 }, desc: 'Radiant traveler channeling the light of dawn with dazzling agility.' },
  { id: 'sora-vrm',    name: 'Sora',     title: 'Verdant Forest Wanderer',  format: 'vrm', url: './models/SnailKid.vrm',                        element: 'Anemo', accent: '#62f2a6', badge: '🍃', stats: { atk: 80, spd: 96, mag: 86 }, desc: 'Spirited explorer roaming effortlessly across meadows and ancient woods.' },
  { id: 'fenrir-vrm',  name: 'Fenrir',   title: 'Stormfang Direwolf',       format: 'vrm', url: './models/Buffedwolf.vrm',                      element: 'Electro', accent: '#78b8ff', badge: '⚡', stats: { atk: 98, spd: 85, mag: 76 }, desc: 'Mighty lupine warrior dominating close combat with thunderous strikes.' },
  { id: 'drake-vrm',   name: 'Drake',    title: 'Imperial Merchant',        format: 'vrm', url: './models/DrakeTheTrader%20(1).vrm',            element: 'Geo',  accent: '#f0b868', badge: '◈', stats: { atk: 86, spd: 84, mag: 90 }, desc: 'Master of ancient relics well-versed in arcane arts and defensive bladework.' },
  { id: 'haru-vrm',    name: 'Haru',     title: 'Sakura Swordsman',         format: 'vrm', url: './models/npcs/haru.vrm',                       element: 'Sakura',  accent: '#ff9ec8', badge: '🌸', stats: { atk: 88, spd: 93, mag: 91 }, desc: 'Disciple of Sakura Shrine whose graceful sword dance drifts like falling petals.' },
  {
    id: 'igris-glb', name: 'Igris · Blood-Red Commander', title: 'Blood-Red Commander · Shadow Legion Vanguard', format: 'glb',
    url: './models/igris-bosssolo_leveling_arsie.glb', element: 'Blood Shadow', accent: '#ff2c48', badge: '⚔',
    stats: { atk: 100, spd: 95, mag: 94 }, targetHeight: 1.88, scaleH: 1.88,
    igrisRig: true, legendModule: 'igris', hideKaitoGear: true,
    signatureMoves: [
      '⚔️ Crimson Lunge Slash',
      '🌪️ Telekinetic Blade Tempest',
      '👑 ARISE · SHADOW MONARCH',
      "🌌 Monarch's Shadow Domain",
      '⚡ Blood-Shadow Blink',
    ],
    desc: 'Blood-Red Commander Igris (Solo Leveling) — Vanguard of the Shadow Monarch, sweeping foes with his crimson greatsword and summoning Shadow Soldiers with ARISE · SHADOW MONARCH!'
  },
  { id: 'kurogane-glb',name: 'Kurogane', title: 'Darkflame Samurai',        format: 'glb', url: './models/bosses/shadowflame_samurai.glb',      element: 'Darkflame', accent: '#b478ff', badge: '☾', stats: { atk: 97, spd: 88, mag: 92 }, targetHeight: 1.84, desc: 'Shadow warrior clad in darkflame armor whose blade cleaves through space.' },
  { id: 'kaito-proc',  name: 'Kaito 3D', title: '3D Anime Swordsman',       format: 'proc', url: null,                                          element: 'Aether',   accent: '#78e6ff', badge: '✧', stats: { atk: 90, spd: 92, mag: 88 }, desc: 'Ultra-lightweight procedural 3D anime hero model that loads instantaneously.' },
];

/* ============================================================================
 * 2. CONSTANTS, MATH HELPERS & ZERO-GC SCRATCH POOLS
 * ============================================================================ */

const TAU = Math.PI * 2;
const HALF_PI = Math.PI * 0.5;
const MAX_STEP_DT = 0.04;

const VRM_BONE_NAMES = [
  'hips', 'spine', 'chest', 'upperChest', 'neck', 'head',
  'leftShoulder', 'rightShoulder',
  'leftUpperArm', 'leftLowerArm', 'leftHand',
  'rightUpperArm', 'rightLowerArm', 'rightHand',
  'leftUpperLeg', 'leftLowerLeg', 'leftFoot',
  'rightUpperLeg', 'rightLowerLeg', 'rightFoot',
  'rightThumbProximal', 'rightThumbIntermediate', 'rightThumbDistal',
  'rightIndexProximal', 'rightIndexIntermediate', 'rightIndexDistal',
  'rightMiddleProximal', 'rightMiddleIntermediate', 'rightMiddleDistal',
  'rightRingProximal', 'rightRingIntermediate', 'rightRingDistal',
  'rightLittleProximal', 'rightLittleIntermediate', 'rightLittleDistal',
  'leftThumbProximal', 'leftThumbIntermediate', 'leftThumbDistal',
  'leftIndexProximal', 'leftIndexIntermediate', 'leftIndexDistal',
  'leftMiddleProximal', 'leftMiddleIntermediate', 'leftMiddleDistal',
  'leftRingProximal', 'leftRingIntermediate', 'leftRingDistal',
  'leftLittleProximal', 'leftLittleIntermediate', 'leftLittleDistal',
];

const R_FINGER_PROX = ['rightIndexProximal', 'rightMiddleProximal', 'rightRingProximal', 'rightLittleProximal'];
const R_FINGER_INT  = ['rightIndexIntermediate', 'rightMiddleIntermediate', 'rightRingIntermediate', 'rightLittleIntermediate'];
const R_FINGER_DIST = ['rightIndexDistal', 'rightMiddleDistal', 'rightRingDistal', 'rightLittleDistal'];
const L_FINGER_PROX = ['leftIndexProximal', 'leftMiddleProximal', 'leftRingProximal', 'leftLittleProximal'];
const L_FINGER_INT  = ['leftIndexIntermediate', 'leftMiddleIntermediate', 'leftRingIntermediate', 'leftLittleIntermediate'];
const L_FINGER_DIST = ['leftIndexDistal', 'leftMiddleDistal', 'leftRingDistal', 'leftLittleDistal'];

const EX_BLINK = ['blink'];
const EX_JOY   = ['happy', 'joy'];
const EX_ANGRY = ['angry'];
const EX_AA    = ['aa', 'a'];

const DISPOSE_TEX_SLOTS = [
  'map', 'normalMap', 'roughnessMap', 'metalnessMap', 'aoMap',
  'emissiveMap', 'alphaMap', 'bumpMap', 'lightMap', 'displacementMap',
  'specularMap', 'specularColorMap', 'specularIntensityMap',
  'clearcoatMap', 'clearcoatNormalMap', 'clearcoatRoughnessMap',
  'sheenColorMap', 'sheenRoughnessMap', 'transmissionMap', 'thicknessMap',
  'shadeMultiplyTexture', 'matcapTexture', 'rimMultiplyTexture',
  'outlineWidthMultiplyTexture', 'uvAnimationMaskTexture',
];

const GLB_BONE_KEYS = [
  'hips', 'spine', 'chest', 'upperChest', 'neck', 'head',
  'leftShoulder', 'rightShoulder',
  'leftUpperArm', 'rightUpperArm',
  'leftLowerArm', 'rightLowerArm',
  'leftHand', 'rightHand',
  'leftUpperLeg', 'rightUpperLeg',
  'leftLowerLeg', 'rightLowerLeg',
  'leftFoot', 'rightFoot',
];

// Reusable scratch pose object for applyPreviewPose (ZERO per-frame GC)
const PREVIEW_POSE = {
  hipY: 0, hipRx: 0, hipRy: 0, hipRz: 0,
  spRx: 0, spRz: 0,
  chRx: 0, chRy: 0, chRz: 0,
  hdRx: 0, hdRy: 0, hdRz: 0,
  rShZ: -0.04, lShZ: 0.04,
  rArmX: 0, rArmY: 0, rArmZ: -1.24, rElX: 0, rElY: 0.32, rHandY: 0, rHandZ: 0,
  lArmX: 0, lArmY: 0, lArmZ: 1.24,  lElX: 0, lElY: -0.32, lHandY: 0, lHandZ: 0,
  rLegX: 0, rLegY: -0.06, rLegZ: 0.06, rKnee: 0, rFoot: 0,
  lLegX: 0, lLegY: 0.06,  lLegZ: -0.06, lKnee: 0, lFoot: 0,
  fistL: 0.16, fistR: 0.16,
  joy: 0, angry: 0, aa: 0,
};

// Reusable scratch visual state for studio preview anime hero accents (ZERO per-frame GC)
const PREVIEW_VIS_STATE = {
  heroActive: false,
  inCombat: false,
  levitating: false,
  isDomain: false,
  previewReady: false,
  punchFlare: 0,
  blackFlash: false,
  blinkHide: 0,
  gokuMode: null,
  honoredOne: false,
};

// Reusable scratch pose delta object for GLB bone updates (ZERO per-frame GC)
const GLB_DELTA = {
  hipRx: 0, hipRy: 0, hipRz: 0,
  spRx: 0, spRy: 0, spRz: 0,
  chRx: 0, chRy: 0, chRz: 0,
  hdRx: 0, hdRy: 0, hdRz: 0,
  rArmX: 0, rArmY: 0, rArmZ: 0,
  lArmX: 0, lArmY: 0, lArmZ: 0,
  rElX: 0, rElY: 0, rElZ: 0,
  lElX: 0, lElY: 0, lElZ: 0,
  rLegX: 0, rLegY: 0, rLegZ: 0,
  lLegX: 0, lLegY: 0, lLegZ: 0,
  rKnee: 0, lKnee: 0,
  rFoot: 0, lFoot: 0,
};

// Lazily initialized Three.js scratch math objects (bound on first use, ZERO per-frame allocations)
let _scratchReady = false;
let _sEuler = null;
let _sQuatA = null;
let _sQuatB = null;
let _sQuatC = null;
let _sQuatD = null;
let _sVecA = null;
let _sVecB = null;
let _sVecC = null;
let _sColorA = null;
let _sBoxA = null;
let _sBoxB = null;

function ensureScratch(THREE) {
  if (_scratchReady || !THREE) return;
  _sEuler = new THREE.Euler(0, 0, 0, 'YXZ');
  _sQuatA = new THREE.Quaternion();
  _sQuatB = new THREE.Quaternion();
  _sQuatC = new THREE.Quaternion();
  _sQuatD = new THREE.Quaternion();
  _sVecA = new THREE.Vector3();
  _sVecB = new THREE.Vector3();
  _sVecC = new THREE.Vector3();
  _sColorA = new THREE.Color();
  _sBoxA = new THREE.Box3();
  _sBoxB = new THREE.Box3();
  _scratchReady = true;
}

let _customEntrySeq = 0;

function clamp(v, lo, hi) {
  return v < lo ? lo : v > hi ? hi : v;
}

function lerp(a, b, t) {
  return a + (b - a) * t;
}

function finite(v, fb = 0) {
  return typeof v === 'number' && Number.isFinite(v) ? v : fb;
}

function expAlpha(k, dt) {
  if (!Number.isFinite(dt) || dt <= 0) return 1;
  return 1 - Math.exp(-k * dt);
}

function damp(cur, tgt, k, dt) {
  const c = finite(cur, 0);
  const g = finite(tgt, c);
  if (!Number.isFinite(dt) || dt <= 0) return g;
  const out = c + (g - c) * (1 - Math.exp(-k * dt));
  return Number.isFinite(out) ? out : g;
}

function smoothstep(edge0, edge1, x) {
  if (edge0 === edge1) return x < edge0 ? 0 : 1;
  const t = clamp((x - edge0) / (edge1 - edge0), 0, 1);
  return t * t * (3 - 2 * t);
}

/**
 * C2 quintic smootherstep (zero 1st & 2nd derivative discontinuities at boundaries, pure multiplication).
 */
function smootherstep(edge0, edge1, x) {
  if (edge0 === edge1) return x < edge0 ? 0 : 1;
  const t = clamp((x - edge0) / (edge1 - edge0), 0, 1);
  return t * t * t * (t * (t * 6 - 15) + 10);
}

/**
 * Critically-damped harmonic spring damper (zero overshoot, C1 smooth velocity, 0 NaN).
 */
function springDamp(current, target, velStore, key, smoothTime, dt) {
  const c = finite(current, 0);
  const g = finite(target, c);
  if (!Number.isFinite(dt) || dt <= 0) return g;
  const st = Math.max(0.0001, finite(smoothTime, 0.08));
  const omega = 2 / st;
  const x = omega * dt;
  const exp = 1 / (1 + x + 0.48 * x * x + 0.235 * x * x * x);
  const change = c - g;
  const v = finite(velStore[key], 0);
  const temp = (v + omega * change) * dt;
  const nextVel = (v - omega * temp) * exp;
  velStore[key] = Number.isFinite(nextVel) ? nextVel : 0;
  const out = g + (change + temp) * exp;
  return Number.isFinite(out) ? out : g;
}

/**
 * 60Hz sub-stepped critically-damped spring (dt > 0.017s split into 2..4 uniform sub-steps <= 0.016s)
 * so 25-35 FPS trajectories stay mathematically identical to 60-120 FPS with ZERO overshoot or hitching.
 */
function springDampSub(current, target, velStore, key, smoothTime, dt) {
  const c = finite(current, 0);
  const g = finite(target, c);
  if (!Number.isFinite(dt) || dt <= 0) return g;
  if (dt <= 0.017) return springDamp(c, g, velStore, key, smoothTime, dt);
  const steps = Math.min(4, Math.ceil(dt / 0.016));
  const subDt = dt / steps;
  let val = c;
  for (let s = 0; s < steps; s++) {
    val = springDamp(val, g, velStore, key, smoothTime, subDt);
  }
  return val;
}

/**
 * Record per-frame |ΔfloorOffset| into a zero-GC 60-frame rolling ring buffer for telemetry.
 */
function recordFloorDelta(ctrl, prevFloor, nextFloor) {
  if (!ctrl) return;
  const delta = Math.abs(finite(nextFloor, 0) - finite(prevFloor, 0));
  const hist = ctrl.floorDeltaHist;
  if (!hist) {
    ctrl.maxFloorDelta = Math.max(finite(ctrl.maxFloorDelta, 0), delta);
    return;
  }
  const idx = ctrl.floorDeltaIdx | 0;
  hist[idx] = delta;
  ctrl.floorDeltaIdx = (idx + 1) % hist.length;
  let peak = 0;
  for (let i = 0; i < hist.length; i++) {
    if (hist[i] > peak) peak = hist[i];
  }
  ctrl.maxFloorDelta = peak;
}

// Reusable scratch target pose for 19-bone auto-rigged & 162-bone Rigify anime heroes (ZERO per-frame GC)
const AUTO_RIG_CHANNELS = [
  'hipX', 'hipY', 'hipRx', 'hipRy', 'hipRz',
  'spRx', 'spRy', 'spRz',
  'chRx', 'chRy', 'chRz',
  'nkRx', 'nkRy', 'nkRz',
  'hdRx', 'hdRy', 'hdRz',
  'rShY', 'rShZ', 'lShY', 'lShZ',
  'rArmX', 'rArmY', 'rArmZ', 'lArmX', 'lArmY', 'lArmZ',
  'rElX', 'rElY', 'rElZ', 'lElX', 'lElY', 'lElZ',
  'rHandX', 'rHandY', 'rHandZ', 'lHandX', 'lHandY', 'lHandZ',
  'rLegX', 'rLegY', 'rLegZ', 'lLegX', 'lLegY', 'lLegZ',
  'rKnee', 'lKnee', 'rFoot', 'lFoot', 'rToe', 'lToe',
  'rFist', 'lFist',
];
// Anatomical per-group spring time multipliers (weighty core, stabilized cinema gaze, crisp arms, grounded legs)
const AUTO_RIG_CHANNEL_GROUP_MUL = new Float32Array(AUTO_RIG_CHANNELS.length);
const AUTO_RIG_TARGET = {};
for (let i = 0; i < AUTO_RIG_CHANNELS.length; i++) {
  const ch = AUTO_RIG_CHANNELS[i];
  AUTO_RIG_TARGET[ch] = 0;
  if (ch.startsWith('hip') || ch.startsWith('sp') || ch.startsWith('ch')) {
    AUTO_RIG_CHANNEL_GROUP_MUL[i] = 1.15;
  } else if (ch.startsWith('nk') || ch.startsWith('hd')) {
    AUTO_RIG_CHANNEL_GROUP_MUL[i] = 1.28;
  } else if (ch.includes('Leg') || ch.includes('Knee') || ch.includes('Foot') || ch.includes('Toe')) {
    AUTO_RIG_CHANNEL_GROUP_MUL[i] = 0.88;
  } else {
    AUTO_RIG_CHANNEL_GROUP_MUL[i] = 0.95;
  }
}
// Extra discrete hand-sign & combat hint for Gojo/Sukuna articulation (ZERO GC)
const AUTO_RIG_META = {
  activePosture: 'idle',
  handSignR: 'relax',
  handSignL: 'relax',
  punchStyle: null,
  strikeKind: null,
  isKickHit: false,
  blackFlashWindow: false,
  dashPoseActive: false,
  punchSnapT: 0,
};

function formatFileSize(bytes) {
  if (!Number.isFinite(bytes) || bytes <= 0) return '';
  if (bytes >= 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  if (bytes >= 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${Math.round(bytes)} B`;
}

/* ============================================================================
 * 3. FORMAT DETECTION & CUSTOM ENTRY BUILDER
 * ============================================================================ */

/**
 * Detect playable avatar format from a filename or URL.
 * @param {string|null|undefined} filenameOrUrl
 * @returns {'vrm' | 'glb' | 'proc'}
 */
export function detectAvatarFormat(filenameOrUrl) {
  if (!filenameOrUrl || typeof filenameOrUrl !== 'string') return 'proc';
  const cleaned = filenameOrUrl.trim().toLowerCase().split(/[?#]/)[0];
  if (!cleaned || cleaned === 'proc') return 'proc';
  if (cleaned.endsWith('.vrm')) return 'vrm';
  if (cleaned.endsWith('.glb') || cleaned.endsWith('.gltf')) return 'glb';
  return 'proc';
}

/**
 * Create a roster-compatible character entry for a user-uploaded .VRM or .GLB file.
 * @param {{ name?: string, url?: string, format?: string, fileSize?: number }} opts
 */
export function createCustomCharacterEntry({ name, url, format, fileSize } = {}) {
  _customEntrySeq += 1;
  let fmt = (format === 'vrm' || format === 'glb' || format === 'proc') ? format : null;
  if (!fmt) {
    const fromName = detectAvatarFormat(name);
    const fromUrl = detectAvatarFormat(url);
    fmt = fromName !== 'proc' ? fromName : (fromUrl !== 'proc' ? fromUrl : (url ? 'glb' : 'proc'));
  }

  let cleanName = typeof name === 'string' ? name.trim() : '';
  if (cleanName) {
    cleanName = cleanName
      .replace(/^.*[\\/]/, '')
      .replace(/\.(vrm|glb|gltf)$/i, '')
      .replace(/[_-]+/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();
  }
  if (!cleanName) {
    cleanName = fmt === 'vrm' ? 'Custom VRM' : (fmt === 'glb' ? 'Custom GLB' : 'Kaito 3D');
  }
  if (cleanName.length > 24) {
    cleanName = cleanName.slice(0, 24).trim();
  }
  if (cleanName === cleanName.toLowerCase()) {
    cleanName = cleanName.charAt(0).toUpperCase() + cleanName.slice(1);
  }

  const sizeLabel = formatFileSize(fileSize);
  const isVrm = fmt === 'vrm';
  const isGlb = fmt === 'glb';

  return {
    id: `custom-${_customEntrySeq}-${Date.now().toString(36)}`,
    name: cleanName,
    title: isVrm ? 'Uploaded VRM Hero' : (isGlb ? '3D GLB Warrior' : 'Custom 3D Hero'),
    format: fmt,
    url: url || null,
    element: isVrm ? 'Uploaded · VRM' : (isGlb ? 'Uploaded · GLB' : 'Aether'),
    accent: isVrm ? '#62f2ff' : (isGlb ? '#ff945c' : '#78e6ff'),
    badge: isVrm ? '✦' : (isGlb ? '⚔' : '✧'),
    stats: { atk: 92, spd: 90, mag: 90 },
    targetHeight: isGlb ? 1.78 : 1.74,
    desc: sizeLabel
      ? `Locally uploaded ${fmt.toUpperCase()} model (${sizeLabel}), ready for 3D preview & live combat.`
      : `Locally uploaded ${fmt.toUpperCase()} model, ready for 3D preview & live combat.`,
    custom: true,
    fileSize: finite(fileSize, 0),
  };
}

/* ============================================================================
 * 4. GLB HUMANOID SKELETON AUTO-DISCOVERY & ORIENTATION
 * ============================================================================ */

const IGNORE_NODE_RE = /(^|[\s_.:-])(fx|dummy|acc|nub|end|ik|pole|twist|helper|target|weapon|sword|katana|blade|prop|scabbard|cloth|cape|cloak|skirt|hair|ponytail|ribbon|feather|tasset|couter|finger|thumb|index|middle|ring|pinky|little|toe|eye|jaw|tongue|ear|tail|wing|xtra|extra)([\s_.:-\d]|$)/i;

function normalizeBoneName(raw) {
  return String(raw || '')
    .toLowerCase()
    .replace(/^mixamorig\d*[:_.-]?/i, '')
    .replace(/^bip\d+[\s_.:-]*/i, '')
    .replace(/^valvebiped[\s_.:-]*/i, '')
    .replace(/^cc_base_/i, '')
    .replace(/^j_bip_[clr]_/i, (m) => {
      const side = m.charAt(6);
      return side === 'l' ? 'left_' : (side === 'r' ? 'right_' : '');
    })
    .replace(/[\s.:-]+/g, '_')
    .replace(/_+/g, '_')
    .replace(/^_|_$/g, '');
}

function detectBoneSide(rawName, normName = '') {
  const s = String(rawName || '');
  const low = s.toLowerCase();
  const n = String(normName || '').toLowerCase();
  // Explicit words or glued Mixamo / camelCase left/right prefixes & suffixes
  if (
    /(^|[^a-z])(left)([^a-z]|$)/i.test(low) ||
    /^left(?:_|arm|hand|leg|upleg|thigh|calf|shin|foot|shoulder|clavicle|forearm|upper|lower)/i.test(n) ||
    /(?:_|arm|hand|leg|upleg|thigh|calf|shin|foot|shoulder|clavicle|forearm)left$/i.test(n) ||
    /left(?=[A-Z]|arm|hand|leg|upleg|thigh|calf|shin|foot|shoulder|clavicle|forearm|upper|lower)/i.test(s)
  ) {
    return 'L';
  }
  if (
    /(^|[^a-z])(right)([^a-z]|$)/i.test(low) ||
    /^right(?:_|arm|hand|leg|upleg|thigh|calf|shin|foot|shoulder|clavicle|forearm|upper|lower)/i.test(n) ||
    /(?:_|arm|hand|leg|upleg|thigh|calf|shin|foot|shoulder|clavicle|forearm)right$/i.test(n) ||
    /right(?=[A-Z]|arm|hand|leg|upleg|thigh|calf|shin|foot|shoulder|clavicle|forearm|upper|lower)/i.test(s)
  ) {
    return 'R';
  }
  // Biped / Blender / Unreal side tokens: _L, _L_01, .L, " L ", l_thigh, etc.
  if (/(^|[\s_.:-])l([\s_.:-]|$)/i.test(low) || /_l(_\d+)*$/i.test(low) || /\.l$/i.test(low)) {
    return 'L';
  }
  if (/(^|[\s_.:-])r([\s_.:-]|$)/i.test(low) || /_r(_\d+)*$/i.test(low) || /\.r$/i.test(low)) {
    return 'R';
  }
  return '';
}

function scoreBoneForSlot(node, rawName, normName, side, skinnedSet) {
  if (!rawName || IGNORE_NODE_RE.test(rawName)) return null;

  let baseScore = 0;
  if (node.isBone) baseScore += 42;
  if (skinnedSet.has(node)) baseScore += 36;
  if (node.children && node.children.length > 0) baseScore += 18;
  // Penalize Sketchfab FBX duplicate leaf nodes like "Bip001 L Thigh_04_0"
  if (/_\d+_0$/.test(rawName) || /_0_0$/.test(rawName)) baseScore -= 65;

  let stripped = normName
    .replace(/(^|_)(left|right|l|r)(?=_|$)/g, '')
    .replace(/_\d+$/g, '')
    .replace(/^_|_$/g, '')
    .replace(/_+/g, '_');

  if (side === 'L' || side === 'R') {
    stripped = stripped
      .replace(/^(?:left|right)_?/g, '')
      .replace(/_?(?:left|right)$/g, '')
      .replace(/^_|_$/g, '')
      .replace(/_+/g, '_');
  }

  let slot = null;
  let matchBonus = 0;

  // Torso & Head (must NOT be sided)
  if (!side) {
    if (/^(hips|hip|pelvis|mixamorig_hips)$/.test(stripped) || /(^|_)(hips|pelvis)(_|$)/.test(stripped)) {
      slot = 'hips';
      matchBonus = /^(hips|hip|pelvis)$/.test(stripped) ? 50 : 32;
    } else if (/^(upper_?chest|spine2|spine_0?3|chest_?upper)$/.test(stripped)) {
      slot = 'upperChest';
      matchBonus = 48;
    } else if (/^(chest|spine1|spine_0?2|torso|ribcage)$/.test(stripped)) {
      slot = 'chest';
      matchBonus = 48;
    } else if (/^(spine|spine0|spine_0?1|waist|abdomen|belly)$/.test(stripped)) {
      slot = 'spine';
      matchBonus = /^spine/.test(stripped) ? 46 : 30;
    } else if (/^(neck|neck_0?1)$/.test(stripped) || /(^|_)neck(_|$)/.test(stripped)) {
      slot = 'neck';
      matchBonus = 45;
    } else if (/^(head|head_0?1)$/.test(stripped) || /(^|_)head(_|$)/.test(stripped)) {
      slot = 'head';
      matchBonus = /^head$/.test(stripped) ? 55 : 34;
    }
  }

  // Sided limbs
  if (!slot && (side === 'L' || side === 'R')) {
    const pfx = side === 'L' ? 'left' : 'right';
    if (/(clavicle|shoulder|collar)/.test(stripped) && !/(upper|lower|fore|arm)/.test(stripped)) {
      slot = `${pfx}Shoulder`;
      matchBonus = 44;
    } else if (/(upper_?arm|up_?arm|bicep)/.test(stripped) || stripped === 'arm') {
      slot = `${pfx}UpperArm`;
      matchBonus = /upper_?arm/.test(stripped) ? 52 : 42;
    } else if (/(lower_?arm|fore_?arm|elbow)/.test(stripped)) {
      slot = `${pfx}LowerArm`;
      matchBonus = 50;
    } else if (/(hand|wrist|palm)/.test(stripped)) {
      slot = `${pfx}Hand`;
      matchBonus = stripped === 'hand' ? 52 : 40;
    } else if (/(upper_?leg|up_?leg|thigh|hip_?leg)/.test(stripped)) {
      slot = `${pfx}UpperLeg`;
      matchBonus = 52;
    } else if (/(lower_?leg|calf|shin|knee)/.test(stripped) || stripped === 'leg') {
      slot = `${pfx}LowerLeg`;
      matchBonus = /(lower_?leg|calf|shin)/.test(stripped) ? 50 : 42;
    } else if (/(foot|ankle)/.test(stripped)) {
      slot = `${pfx}Foot`;
      matchBonus = stripped === 'foot' ? 50 : 38;
    }
  }

  if (!slot) return null;
  return { slot, score: baseScore + matchBonus };
}

function discoverGLBSkeleton(model) {
  const skinnedSet = new Set();
  model.traverse((obj) => {
    if (obj && obj.isSkinnedMesh && obj.skeleton && Array.isArray(obj.skeleton.bones)) {
      for (let i = 0; i < obj.skeleton.bones.length; i++) {
        skinnedSet.add(obj.skeleton.bones[i]);
      }
    }
  });

  const best = {};
  const bestScore = {};
  const hb = {};
  for (let i = 0; i < GLB_BONE_KEYS.length; i++) {
    hb[GLB_BONE_KEYS[i]] = null;
  }

  model.traverse((node) => {
    if (!node || !node.name) return;
    const raw = node.name;
    const norm = normalizeBoneName(raw);
    const side = detectBoneSide(raw, norm);
    const res = scoreBoneForSlot(node, raw, norm, side, skinnedSet);
    if (!res) return;
    const prev = bestScore[res.slot];
    if (prev === undefined || res.score > prev) {
      bestScore[res.slot] = res.score;
      best[res.slot] = node;
    }
  });

  let count = 0;
  for (let i = 0; i < GLB_BONE_KEYS.length; i++) {
    const k = GLB_BONE_KEYS[i];
    if (best[k]) {
      hb[k] = best[k];
      count += 1;
    }
  }

  // Fallback for root/pelvis if only root exists and spine exists
  if (!hb.hips && hb.spine && hb.spine.parent && hb.spine.parent !== model) {
    const pName = (hb.spine.parent.name || '').toLowerCase();
    if (/root|pelvis|hip|bip/.test(pName)) {
      hb.hips = hb.spine.parent;
      count += 1;
    }
  }

  return { hb, boneCount: count };
}

function computeAutoFacingYaw(THREE, root, hb) {
  ensureScratch(THREE);
  root.updateMatrixWorld(true);

  const pairs = [
    [hb.leftUpperArm, hb.rightUpperArm],
    [hb.leftUpperLeg, hb.rightUpperLeg],
    [hb.leftShoulder, hb.rightShoulder],
    [hb.leftHand, hb.rightHand],
  ];

  for (let i = 0; i < pairs.length; i++) {
    const lNode = pairs[i][0];
    const rNode = pairs[i][1];
    if (!lNode || !rNode) continue;
    lNode.getWorldPosition(_sVecA);
    rNode.getWorldPosition(_sVecB);
    const lrX = _sVecA.x - _sVecB.x;
    const lrZ = _sVecA.z - _sVecB.z;
    const len = Math.hypot(lrX, lrZ);
    if (!Number.isFinite(len) || len < 1e-6) continue;

    // Right-hand rule: forward = (Left - Right) x Up = (-lrZ, 0, lrX)
    const fwdX = -lrZ;
    const fwdZ = lrX;
    const ang = Math.atan2(fwdX, fwdZ);
    if (!Number.isFinite(ang)) return 0;

    // Snap near cardinal orientations so slightly posed models stay dead-straight
    if (Math.abs(ang) < 0.38) return 0;
    if (Math.abs(Math.abs(ang) - Math.PI) < 0.38) return Math.PI;
    if (Math.abs(ang - HALF_PI) < 0.38) return -HALF_PI;
    if (Math.abs(ang + HALF_PI) < 0.38) return HALF_PI;
    return -ang;
  }
  return 0;
}

function captureGLBRestFrames(THREE, root, hb) {
  ensureScratch(THREE);
  root.updateMatrixWorld(true);
  const frames = {};
  for (let i = 0; i < GLB_BONE_KEYS.length; i++) {
    const k = GLB_BONE_KEYS[i];
    const bone = hb[k];
    if (!bone || !bone.quaternion) continue;
    const parentQ = new THREE.Quaternion();
    if (bone.parent && typeof bone.parent.getWorldQuaternion === 'function') {
      bone.parent.getWorldQuaternion(parentQ);
    }
    const parentQInv = parentQ.clone().invert();
    frames[k] = {
      bone,
      restQ: bone.quaternion.clone(),
      restPos: bone.position ? bone.position.clone() : new THREE.Vector3(),
      parentQ,
      parentQInv,
    };
  }

  // Detect stiff horizontal T-pose vs relaxed A-pose so T-pose uploads naturally drop arms
  let restArmDrop = 0;
  const lUp = hb.leftUpperArm;
  const lEnd = hb.leftHand || hb.leftLowerArm;
  if (lUp && lEnd) {
    lUp.getWorldPosition(_sVecA);
    lEnd.getWorldPosition(_sVecB);
    const dx = Math.abs(_sVecB.x - _sVecA.x);
    const dy = _sVecA.y - _sVecB.y; // positive when hanging down
    const armLen = Math.hypot(dx, dy);
    if (armLen > 0.05 && dy < dx * 0.42) {
      // Horizontal T-pose detected: add gentle natural drop toward A-pose
      restArmDrop = 0.72;
    }
  }

  return { frames, restArmDrop };
}

/**
 * Apply a character-space delta rotation (rx, ry, rz) on top of a bone's captured bind-pose
 * quaternion, conjugated cleanly into the bone's parent frame. ZERO per-frame allocations!
 */
function applyGLBBoneCharDelta(frame, rx, ry, rz, blendAlpha) {
  if (!frame || !frame.bone || !frame.bone.quaternion) return;
  const x = finite(rx, 0);
  const y = finite(ry, 0);
  const z = finite(rz, 0);

  _sEuler.set(x, y, z, 'YXZ');
  _sQuatA.setFromEuler(_sEuler); // deltaRootQ in character space

  // localDeltaQ = parentQInv * deltaRootQ * parentQ
  _sQuatB.copy(frame.parentQInv).multiply(_sQuatA).multiply(frame.parentQ);
  // targetLocalQ = localDeltaQ * restQ
  _sQuatC.copy(_sQuatB).multiply(frame.restQ);

  if (
    !Number.isFinite(_sQuatC.x) || !Number.isFinite(_sQuatC.y) ||
    !Number.isFinite(_sQuatC.z) || !Number.isFinite(_sQuatC.w)
  ) {
    frame.bone.quaternion.copy(frame.restQ);
    return;
  }

  if (blendAlpha >= 0.999) {
    frame.bone.quaternion.copy(_sQuatC);
  } else {
    frame.bone.quaternion.slerp(_sQuatC, clamp(blendAlpha, 0, 1));
  }
}

function attachNormalizedGLBMount(THREE, name, boneParent, fallbackParent, charOffset, charEuler, fallbackPos) {
  const mount = new THREE.Group();
  mount.name = name;

  if (boneParent && typeof boneParent.getWorldScale === 'function' && typeof boneParent.getWorldQuaternion === 'function') {
    const ws = new THREE.Vector3();
    const wq = new THREE.Quaternion();
    boneParent.getWorldScale(ws);
    boneParent.getWorldQuaternion(wq);
    const invW = wq.clone().invert();

    const sx = (Number.isFinite(ws.x) && Math.abs(ws.x) > 1e-4) ? 1 / ws.x : 1;
    const sy = (Number.isFinite(ws.y) && Math.abs(ws.y) > 1e-4) ? 1 / ws.y : 1;
    const sz = (Number.isFinite(ws.z) && Math.abs(ws.z) > 1e-4) ? 1 / ws.z : 1;
    mount.scale.set(
      clamp(sx, -200, 200),
      clamp(sy, -200, 200),
      clamp(sz, -200, 200)
    );

    const offLocal = new THREE.Vector3(charOffset[0], charOffset[1], charOffset[2])
      .applyQuaternion(invW);
    mount.position.set(
      finite(offLocal.x * sx, 0),
      finite(offLocal.y * sy, 0),
      finite(offLocal.z * sz, 0)
    );

    const desiredQ = new THREE.Quaternion().setFromEuler(
      new THREE.Euler(charEuler[0], charEuler[1], charEuler[2], 'XYZ')
    );
    mount.quaternion.copy(invW).multiply(desiredQ);
    boneParent.add(mount);
    return mount;
  }

  mount.position.set(fallbackPos[0], fallbackPos[1], fallbackPos[2]);
  mount.rotation.set(charEuler[0], charEuler[1], charEuler[2]);
  fallbackParent.add(mount);
  return mount;
}

/**
 * Compute world-space center of a humanoid hand's real palm cavity (between wrist and
 * middle MCP knuckle, offset ~2.2cm into the palm side) with clean fallbacks for every rig.
 */
function computePalmWorldPos(THREE, handBone, forearmBone, chains, sideSign, explicitTargetBone, fallbackCharOffset) {
  const out = new THREE.Vector3();
  if (explicitTargetBone && typeof explicitTargetBone.getWorldPosition === 'function') {
    explicitTargetBone.getWorldPosition(out);
    if (Number.isFinite(out.x) && Number.isFinite(out.y) && Number.isFinite(out.z)) return out;
  }
  if (!handBone || typeof handBone.getWorldPosition !== 'function') return null;
  const pW = new THREE.Vector3();
  handBone.getWorldPosition(pW);
  const sgn = sideSign >= 0 ? 1 : -1;

  // Prefer true knuckle geometry when finger bones exist (Rigify, Young Gojo, Goku, Igris, VRM)
  let bIdx = null;
  let bMid = null;
  let bUln = null;
  if (Array.isArray(chains) && chains.length >= 4) {
    bIdx = chains[0] && chains[0][0] ? chains[0][0].bone : null;
    bMid = chains[1] && chains[1][0] ? chains[1][0].bone : null;
    bUln = (chains[3] && chains[3][0] ? chains[3][0].bone : null) || (chains[2] && chains[2][0] ? chains[2][0].bone : null);
  } else if (chains && chains.index && chains.middle) {
    bIdx = chains.index;
    bMid = chains.middle;
    bUln = chains.little || chains.ring || null;
  }

  if (bIdx && bMid && bUln && typeof bMid.getWorldPosition === 'function') {
    const pI = new THREE.Vector3();
    const pM = new THREE.Vector3();
    const pU = new THREE.Vector3();
    bIdx.getWorldPosition(pI);
    bMid.getWorldPosition(pM);
    bUln.getWorldPosition(pU);
    const fVec = pM.clone().sub(pW);
    if (fVec.lengthSq() > 1e-6) {
      const fLen = fVec.length();
      fVec.divideScalar(fLen);
      const rVec = pI.clone().sub(pU);
      rVec.addScaledVector(fVec, -rVec.dot(fVec));
      const pVec = new THREE.Vector3();
      if (rVec.lengthSq() > 1e-6) {
        rVec.normalize();
        if (sgn > 0) pVec.crossVectors(fVec, rVec);
        else pVec.crossVectors(rVec, fVec);
        if (pVec.lengthSq() > 1e-6) pVec.normalize();
      }
      out.copy(pW).lerp(pM, 0.56).addScaledVector(pVec, clamp(fLen * 0.28, 0.016, 0.026));
      if (Number.isFinite(out.x) && Number.isFinite(out.y) && Number.isFinite(out.z)) return out;
    }
  }

  // Next best: project distally from forearm -> hand into palm center
  if (forearmBone && typeof forearmBone.getWorldPosition === 'function') {
    const pFa = new THREE.Vector3();
    forearmBone.getWorldPosition(pFa);
    const dir = pW.clone().sub(pFa);
    if (dir.lengthSq() > 1e-4) {
      dir.normalize();
      out.copy(pW).addScaledVector(dir, 0.056);
      if (Number.isFinite(out.x) && Number.isFinite(out.y) && Number.isFinite(out.z)) return out;
    }
  }

  const off = fallbackCharOffset || [sgn * 0.045, -0.025, 0.015];
  out.set(pW.x + finite(off[0], 0), pW.y + finite(off[1], 0), pW.z + finite(off[2], 0));
  return out;
}

/**
 * Attach a universal 1.0m inverse-world-scaled palm socket (`handAnchorR` / `handAnchorL`)
 * inside a character's real hand palm cavity so any 1.0m prop renders at exact real-world meters.
 */
function attachNormalizedHandAnchor(THREE, name, handBone, fallbackParent, worldPalmPos, fallbackCharPos) {
  const anchor = new THREE.Group();
  anchor.name = name;

  if (handBone && typeof handBone.getWorldScale === 'function' && typeof handBone.getWorldQuaternion === 'function') {
    const ws = new THREE.Vector3();
    const wq = new THREE.Quaternion();
    handBone.getWorldScale(ws);
    handBone.getWorldQuaternion(wq);
    const invW = wq.clone().invert();

    const sx = (Number.isFinite(ws.x) && Math.abs(ws.x) > 1e-4) ? 1 / ws.x : 1;
    const sy = (Number.isFinite(ws.y) && Math.abs(ws.y) > 1e-4) ? 1 / ws.y : 1;
    const sz = (Number.isFinite(ws.z) && Math.abs(ws.z) > 1e-4) ? 1 / ws.z : 1;
    anchor.scale.set(
      clamp(sx, -200, 200),
      clamp(sy, -200, 200),
      clamp(sz, -200, 200)
    );

    if (worldPalmPos && typeof handBone.worldToLocal === 'function') {
      const loc = worldPalmPos.clone();
      handBone.worldToLocal(loc);
      anchor.position.set(finite(loc.x, 0), finite(loc.y, 0), finite(loc.z, 0));
    } else {
      anchor.position.set(0, 0, 0);
    }

    anchor.quaternion.copy(invW);
    handBone.add(anchor);
    return anchor;
  }

  const fb = fallbackCharPos || [0, 1.0, 0.14];
  anchor.position.set(finite(fb[0], 0), finite(fb[1], 1.0), finite(fb[2], 0.14));
  anchor.quaternion.identity();
  anchor.scale.set(1, 1, 1);
  if (fallbackParent) fallbackParent.add(anchor);
  return anchor;
}

// Reusable zero-GC scratch output for universal P.holdPose upper-body arm/wrist pose blending
const _HOLD_POSE_OUT = {
  active: false,
  blend: 0,
  useRight: false,
  useLeft: false,
  spRx: 0, chRx: 0, hdRx: 0, hdRy: 0,
  rShY: 0, rShZ: 0, lShY: 0, lShZ: 0,
  rArmX: 0, rArmY: 0, rArmZ: 0,
  rElX: 0, rElY: 0, rElZ: 0,
  rHandX: 0, rHandY: 0, rHandZ: 0,
  lArmX: 0, lArmY: 0, lArmZ: 0,
  lElX: 0, lElY: 0, lElZ: 0,
  lHandX: 0, lHandY: 0, lHandZ: 0,
  gestureR: null,
  gestureL: null,
  rFist: 0.28,
  lFist: 0.28,
};

/**
 * Compute smooth, anatomical character-space upper-body arm & wrist targets for `P.holdPose`
 * (`lantern` | `sip` | `umbrella` | `grip` | `carry` | `orb`). ZERO per-frame allocations!
 */
function computeHoldPoseTargets(hp, t, drop, out) {
  out.active = false;
  out.blend = 0;
  out.useRight = false;
  out.useLeft = false;
  out.spRx = 0; out.chRx = 0; out.hdRx = 0; out.hdRy = 0;
  out.rShY = 0; out.rShZ = 0; out.lShY = 0; out.lShZ = 0;
  out.rArmX = 0; out.rArmY = 0; out.rArmZ = drop;
  out.rElX = 0; out.rElY = 0; out.rElZ = 0;
  out.rHandX = 0; out.rHandY = 0; out.rHandZ = 0;
  out.lArmX = 0; out.lArmY = 0; out.lArmZ = -drop;
  out.lElX = 0; out.lElY = 0; out.lElZ = 0;
  out.lHandX = 0; out.lHandY = 0; out.lHandZ = 0;
  out.gestureR = null;
  out.gestureL = null;
  out.rFist = 0.28;
  out.lFist = 0.28;

  if (!hp || !hp.active) return false;
  const b = clamp(finite(hp.blend, 0), 0, 1);
  if (b <= 0.001) return false;

  const safeT = finite(t, 0);
  const kind = typeof hp.kind === 'string' ? hp.kind : 'grip';
  const hand = hp.hand === 'left' || hp.hand === 'both' ? hp.hand : 'right';
  const reachT = clamp(finite(hp.reachT, 0), 0, 1);
  const useT = clamp(finite(hp.useT, 0), 0, 1);
  const useEnv = Math.sin(useT * Math.PI);
  const reachArc = Math.sin(reachT * Math.PI) * 0.14;
  const swayX = clamp(finite(hp.swayX, 0), -0.65, 0.65);
  const swayZ = clamp(finite(hp.swayZ, 0), -0.65, 0.65);
  const br = Math.sin(safeT * 2.15);

  out.active = true;
  out.blend = b;

  if (kind === 'carry' || kind === 'orb' || hand === 'both') {
    out.useRight = true;
    out.useLeft = true;
    if (kind === 'orb') {
      // Sternum/mid-chest serene crystal orb presentation (relY ~1.18-1.22m, symmetric ~24cm palm span hugging r=11.2cm orb!)
      const hover = Math.sin(safeT * 2.6) * 0.022;
      out.spRx = -0.015;
      out.chRx = -0.015;
      out.hdRx = 0.05 - 0.04 * useEnv;
      out.rShY = 0.09; out.lShY = -0.09;
      out.rArmX = -0.44 - 0.14 * useEnv + hover - reachArc;
      out.rArmY = 0.29;
      out.rArmZ = drop - 0.10 - 0.05 * useEnv;
      out.rElX = -0.96 - 0.08 * useEnv;
      out.rElY = 0.28;
      out.rHandX = 0.16 - swayZ * 0.14;
      out.rHandY = 0.24;
      out.rHandZ = -0.20 + swayX * 0.12;

      out.lArmX = -0.44 - 0.14 * useEnv - hover - reachArc;
      out.lArmY = -0.29;
      out.lArmZ = -(drop - 0.10 - 0.05 * useEnv);
      out.lElX = -0.96 - 0.08 * useEnv;
      out.lElY = -0.28;
      out.lHandX = 0.16 - swayZ * 0.14;
      out.lHandY = -0.24;
      out.lHandZ = 0.20 + swayX * 0.12;

      out.gestureR = (typeof hp.gestureR === 'string' && HAND_GESTURE_SET.has(hp.gestureR)) ? hp.gestureR : 'cup';
      out.gestureL = (typeof hp.gestureL === 'string' && HAND_GESTURE_SET.has(hp.gestureL)) ? hp.gestureL : 'cup';
      out.rFist = 0.48;
      out.lFist = 0.48;
    } else {
      // Ergonomic 2-handed crate/barrel cradle at waist/lower-chest height (relY ~0.99-1.03m, span ~40cm hugging 38.8cm crate!)
      const bob = br * 0.016 + swayZ * 0.05;
      out.spRx = -0.04;
      out.chRx = -0.025;
      out.hdRx = 0.03;
      out.rShY = 0.08; out.lShY = -0.08;
      out.rShZ = -0.02; out.lShZ = 0.02;
      out.rArmX = -0.22 + bob - 0.10 * useEnv - reachArc;
      out.rArmY = 0.30;
      out.rArmZ = drop - 0.04;
      out.rElX = -0.84 - 0.08 * useEnv;
      out.rElY = 0.30;
      out.rHandX = 0.08 - swayZ * 0.14;
      out.rHandY = 0.20;
      out.rHandZ = -0.16 + swayX * 0.12;

      out.lArmX = -0.22 + bob - 0.10 * useEnv - reachArc;
      out.lArmY = -0.30;
      out.lArmZ = -(drop - 0.04);
      out.lElX = -0.84 - 0.08 * useEnv;
      out.lElY = -0.30;
      out.lHandX = 0.08 - swayZ * 0.14;
      out.lHandY = -0.20;
      out.lHandZ = 0.16 + swayX * 0.12;

      out.gestureR = (typeof hp.gestureR === 'string' && HAND_GESTURE_SET.has(hp.gestureR)) ? hp.gestureR : 'carry';
      out.gestureL = (typeof hp.gestureL === 'string' && HAND_GESTURE_SET.has(hp.gestureL)) ? hp.gestureL : 'carry';
      out.rFist = 0.42;
      out.lFist = 0.42;
    }
    return true;
  }

  // Single-handed right (or mirrored left) holds: lantern, sip, umbrella, grip
  let armX = -0.58;
  let armY = 0.12;
  let armZ = drop - 0.16;
  let elX = -0.78;
  let elY = 0.14;
  let hX = -0.10 - swayZ * 0.18;
  let hY = 0.08;
  let hZ = -0.06 + swayX * 0.14;
  let defGesture = 'grip';
  let defFist = 0.88;

  if (kind === 'lantern') {
    armX = -0.84 - 0.24 * useEnv + br * 0.02 - reachArc;
    armY = 0.14;
    armZ = drop - 0.18;
    elX = -0.96 - 0.12 * useEnv;
    elY = 0.12;
    hX = 0.24 - swayZ * 0.28;
    hY = 0.06;
    hZ = -0.10 + swayX * 0.26;
    defGesture = 'pinch';
    defFist = 0.62;
  } else if (kind === 'sip') {
    armX = -0.52 - 0.42 * useEnv + br * 0.015 - reachArc;
    armY = 0.26 + 0.22 * useEnv;
    armZ = drop - 0.10;
    elX = -1.28 - 0.46 * useEnv;
    elY = 0.30 + 0.20 * useEnv;
    hX = 0.12 + 0.34 * useEnv - swayZ * 0.18;
    hY = 0.14;
    hZ = -0.14 + swayX * 0.16;
    out.hdRx = 0.12 * useEnv;
    out.hdRy = -0.08 * useEnv;
    defGesture = 'pinch';
    defFist = 0.60;
  } else if (kind === 'umbrella') {
    // Poised upright parasol held comfortably beside right shoulder (socketR.x ~ -0.31m, 100% clear of face & eyes!)
    armX = -0.46 + br * 0.014 - reachArc;
    armY = -0.08;
    armZ = drop - 0.20;
    elX = -1.16;
    elY = -0.02;
    hX = 0.14 - swayZ * 0.14;
    hY = 0.02 + (useT > 0 ? Math.sin(useT * TAU) * 0.32 : 0);
    hZ = 0.04 + swayX * 0.16;
    defGesture = 'grip';
    defFist = 0.88;
  } else {
    // 'grip' — sword / bokken / torch balanced guard
    armX = -0.58 - 0.34 * useEnv + br * 0.016 - reachArc;
    armY = 0.12;
    armZ = drop - 0.16;
    elX = -0.78 - 0.18 * useEnv;
    elY = 0.14;
    hX = -0.12 - 0.22 * useEnv - swayZ * 0.18;
    hY = 0.08;
    hZ = -0.06 + swayX * 0.14;
    defGesture = 'grip';
    defFist = 0.88;
  }

  if (hand === 'left') {
    out.useLeft = true;
    out.lShY = -0.06;
    out.lArmX = armX; out.lArmY = -armY; out.lArmZ = -armZ;
    out.lElX = elX;   out.lElY = -elY;
    out.lHandX = hX;  out.lHandY = -hY;  out.lHandZ = -hZ;
    out.hdRy = -out.hdRy;
    out.gestureL = (typeof hp.gestureL === 'string' && HAND_GESTURE_SET.has(hp.gestureL)) ? hp.gestureL : defGesture;
    out.lFist = defFist;
  } else {
    out.useRight = true;
    out.rShY = 0.06;
    out.rArmX = armX; out.rArmY = armY; out.rArmZ = armZ;
    out.rElX = elX;   out.rElY = elY;
    out.rHandX = hX;  out.rHandY = hY;  out.rHandZ = hZ;
    out.gestureR = (typeof hp.gestureR === 'string' && HAND_GESTURE_SET.has(hp.gestureR)) ? hp.gestureR : defGesture;
    out.rFist = defFist;
  }
  return true;
}

/**
 * Blend `P.holdPose` smoothly onto AutoRig / Rigify / Young Gojo / Goku target channels.
 */
function applyHoldPoseToAutoRig(autoRig, p, t, T, meta) {
  if (!p || !p.holdPose || !p.holdPose.active) return;
  const drop = finite(autoRig && autoRig.armRestDropZ, 0.85);
  if (!computeHoldPoseTargets(p.holdPose, t, drop, _HOLD_POSE_OUT)) return;
  const H = _HOLD_POSE_OUT;
  const b = H.blend;
  if (H.spRx !== 0) T.spRx += H.spRx * b;
  if (H.chRx !== 0) T.chRx += H.chRx * b;
  if (H.hdRx !== 0) T.hdRx += H.hdRx * b;
  if (H.hdRy !== 0) T.hdRy += H.hdRy * b;
  // Square hips & chest symmetrically forward during 2-handed carry/orb holds so L/R palms stay evenly spaced!
  if (H.useRight && H.useLeft) {
    T.hipRy = lerp(T.hipRy, 0, b * 0.78);
    T.chRy = lerp(T.chRy, 0, b * 0.78);
    T.spRz = lerp(T.spRz, 0, b * 0.65);
  }

  if (H.useRight) {
    T.rShY = lerp(T.rShY, H.rShY, b);
    T.rShZ = lerp(T.rShZ, H.rShZ, b);
    T.rArmX = lerp(T.rArmX, H.rArmX, b);
    T.rArmY = lerp(T.rArmY, H.rArmY, b);
    T.rArmZ = lerp(T.rArmZ, H.rArmZ, b);
    T.rElX = lerp(T.rElX, H.rElX, b);
    T.rElY = lerp(T.rElY, H.rElY, b);
    T.rHandX = lerp(T.rHandX, H.rHandX, b);
    T.rHandY = lerp(T.rHandY, H.rHandY, b);
    T.rHandZ = lerp(T.rHandZ, H.rHandZ, b);
    T.rFist = lerp(T.rFist, H.rFist, b);
    if (b > 0.08 && H.gestureR) meta.handSignR = H.gestureR;
  }
  if (H.useLeft) {
    T.lShY = lerp(T.lShY, H.lShY, b);
    T.lShZ = lerp(T.lShZ, H.lShZ, b);
    T.lArmX = lerp(T.lArmX, H.lArmX, b);
    T.lArmY = lerp(T.lArmY, H.lArmY, b);
    T.lArmZ = lerp(T.lArmZ, H.lArmZ, b);
    T.lElX = lerp(T.lElX, H.lElX, b);
    T.lElY = lerp(T.lElY, H.lElY, b);
    T.lHandX = lerp(T.lHandX, H.lHandX, b);
    T.lHandY = lerp(T.lHandY, H.lHandY, b);
    T.lHandZ = lerp(T.lHandZ, H.lHandZ, b);
    T.lFist = lerp(T.lFist, H.lFist, b);
    if (b > 0.08 && H.gestureL) meta.handSignL = H.gestureL;
  }
}

function classifyGLBClips(animations) {
  const clips = {
    all: Array.isArray(animations) ? animations : [],
    idle: null,
    walk: null,
    run: null,
    attack: null,
    jump: null,
    dance: null,
  };
  if (!clips.all.length) return clips;

  for (let i = 0; i < clips.all.length; i++) {
    const clip = clips.all[i];
    if (!clip) continue;
    const nm = String(clip.name || '').toLowerCase();
    if (!clips.idle && /(idle|stand|breath|wait|rest)/.test(nm)) clips.idle = clip;
    else if (!clips.run && /(run|sprint|jog|dash)/.test(nm)) clips.run = clip;
    else if (!clips.walk && /(walk|stroll|march)/.test(nm)) clips.walk = clip;
    else if (!clips.attack && /(attack|slash|swing|combo|strike|fight|skill|cast)/.test(nm)) clips.attack = clip;
    else if (!clips.jump && /(jump|fall|air|fly)/.test(nm)) clips.jump = clip;
    else if (!clips.dance && /(dance|wave|emote|cheer|celebrat)/.test(nm)) clips.dance = clip;
  }
  if (!clips.idle) clips.idle = clips.all[0];
  return clips;
}

function cleanYoungGojoGeometry(mesh, THREE, dropTwins = true) {
  const geo = mesh && mesh.geometry;
  if (!geo || !geo.attributes || !geo.attributes.position) {
    return { beforeTris: 0, afterTris: 0, droppedTris: 0, droppedComponents: 0 };
  }
  const posAttr = geo.attributes.position;
  const vCount = posAttr.count | 0;
  const idxAttr = geo.index;
  const beforeTris = idxAttr ? Math.floor(idxAttr.count / 3) : Math.floor(vCount / 3);
  if (geo.userData && geo.userData._youngGojoCleaned) {
    const afterCached = finite(geo.userData._youngGojoKeptTris, beforeTris);
    return {
      beforeTris,
      afterTris: afterCached,
      droppedTris: Math.max(0, beforeTris - afterCached),
      droppedComponents: finite(geo.userData._youngGojoDroppedComps, 0),
    };
  }

  let afterTris = beforeTris;
  let droppedComponents = 0;
  let keptVerts = null;

  if (dropTwins && idxAttr && vCount > 0 && beforeTris > 0) {
    const idxArr = idxAttr.array;
    const parent = new Int32Array(vCount);
    for (let i = 0; i < vCount; i++) parent[i] = i;

    const findRoot = (x) => {
      let r = x;
      while (parent[r] !== r) {
        parent[r] = parent[parent[r]];
        r = parent[r];
      }
      return r;
    };
    const unionVerts = (a, b) => {
      const ra = findRoot(a);
      const rb = findRoot(b);
      if (ra !== rb) parent[rb] = ra;
    };

    for (let ti = 0; ti < beforeTris; ti++) {
      const base = ti * 3;
      const i0 = idxArr[base];
      const i1 = idxArr[base + 1];
      const i2 = idxArr[base + 2];
      unionVerts(i0, i1);
      unionVerts(i1, i2);
    }

    const compMap = new Map();
    const comps = [];
    for (let ti = 0; ti < beforeTris; ti++) {
      const base = ti * 3;
      const i0 = idxArr[base];
      const i1 = idxArr[base + 1];
      const i2 = idxArr[base + 2];
      const r = findRoot(i0);
      let c = compMap.get(r);
      if (!c) {
        c = {
          id: comps.length,
          root: r,
          triCount: 0,
          area: 0,
          cx: 0,
          cy: 0,
          cz: 0,
          sumNY: 0,
          drop: false,
        };
        compMap.set(r, c);
        comps.push(c);
      }
      const x0 = posAttr.getX(i0), y0 = posAttr.getY(i0), z0 = posAttr.getZ(i0);
      const x1 = posAttr.getX(i1), y1 = posAttr.getY(i1), z1 = posAttr.getZ(i1);
      const x2 = posAttr.getX(i2), y2 = posAttr.getY(i2), z2 = posAttr.getZ(i2);
      const e1x = x1 - x0, e1y = y1 - y0, e1z = z1 - z0;
      const e2x = x2 - x0, e2y = y2 - y0, e2z = z2 - z0;
      const nx = e1y * e2z - e1z * e2y;
      const ny = e1z * e2x - e1x * e2z;
      const nz = e1x * e2y - e1y * e2x;
      const area = 0.5 * Math.sqrt(nx * nx + ny * ny + nz * nz);
      c.triCount += 1;
      c.area += area;
      c.cx += (x0 + x1 + x2) * (1 / 3);
      c.cy += (y0 + y1 + y2) * (1 / 3);
      c.cz += (z0 + z1 + z2) * (1 / 3);
      c.sumNY += ny;
    }

    for (let i = 0; i < comps.length; i++) {
      const c = comps[i];
      if (c.triCount > 0) {
        const inv = 1 / c.triCount;
        c.cx *= inv;
        c.cy *= inv;
        c.cz *= inv;
      }
    }

    // Pair Solidify-flip outer twin shells (|trisA - trisB| <= 4 && dist(ctrA, ctrB) < 0.01)
    const pairs = [];
    const maxDistSq = 0.01 * 0.01;
    for (let a = 0; a < comps.length; a++) {
      const ca = comps[a];
      for (let b = a + 1; b < comps.length; b++) {
        const cb = comps[b];
        const dTris = Math.abs(ca.triCount - cb.triCount);
        if (dTris > 4) continue;
        const dx = ca.cx - cb.cx;
        const dy = ca.cy - cb.cy;
        const dz = ca.cz - cb.cz;
        const dSq = dx * dx + dy * dy + dz * dz;
        if (dSq < maxDistSq) {
          pairs.push({ a, b, dSq, dTris });
        }
      }
    }
    pairs.sort((p1, p2) => (p1.dSq - p2.dSq) || (p1.dTris - p2.dTris));

    const paired = new Uint8Array(comps.length);
    for (let pi = 0; pi < pairs.length; pi++) {
      const { a, b } = pairs[pi];
      if (paired[a] || paired[b]) continue;
      paired[a] = 1;
      paired[b] = 1;
      const ca = comps[a];
      const cb = comps[b];
      const maxArea = Math.max(ca.area, cb.area);
      if (Math.abs(ca.area - cb.area) > maxArea * 1e-4) {
        // Drop exact Solidify outer twin shell (strictly larger surface area)
        if (ca.area > cb.area) ca.drop = true;
        else cb.drop = true;
      } else {
        // Zero-offset flat eye/eyebrow/lip duplicate: drop back-facing (+Y in Blender Z-up) twin
        if (ca.sumNY > cb.sumNY) ca.drop = true;
        else cb.drop = true;
      }
      droppedComponents += 1;
    }

    if (droppedComponents > 0) {
      let keptTrisCount = 0;
      for (let i = 0; i < comps.length; i++) {
        if (!comps[i].drop) keptTrisCount += comps[i].triCount;
      }
      const nextIdx = vCount > 65535
        ? new Uint32Array(keptTrisCount * 3)
        : new Uint16Array(keptTrisCount * 3);
      keptVerts = new Uint8Array(vCount);
      let outPtr = 0;
      for (let ti = 0; ti < beforeTris; ti++) {
        const base = ti * 3;
        const i0 = idxArr[base];
        const comp = compMap.get(findRoot(i0));
        if (comp && comp.drop) continue;
        const i1 = idxArr[base + 1];
        const i2 = idxArr[base + 2];
        nextIdx[outPtr++] = i0;
        nextIdx[outPtr++] = i1;
        nextIdx[outPtr++] = i2;
        keptVerts[i0] = 1;
        keptVerts[i1] = 1;
        keptVerts[i2] = 1;
      }
      geo.setIndex(new THREE.BufferAttribute(nextIdx, 1));
      if (Array.isArray(geo.groups) && geo.groups.length > 0) {
        geo.clearGroups();
      }
      afterTris = keptTrisCount;
    }
  }

  // Recompute clean smooth normals from kept triangles only, then weld across UV seams!
  if (typeof geo.computeVertexNormals === 'function') {
    geo.computeVertexNormals();
  }
  const normAttr = geo.attributes.normal;
  if (normAttr && vCount > 0) {
    if (!keptVerts) {
      keptVerts = new Uint8Array(vCount);
      if (geo.index) {
        const arr = geo.index.array;
        for (let i = 0; i < arr.length; i++) keptVerts[arr[i]] = 1;
      } else {
        keptVerts.fill(1);
      }
    }
    const weldBuckets = new Map();
    for (let v = 0; v < vCount; v++) {
      if (!keptVerts[v]) continue;
      const kx = Math.round(posAttr.getX(v) * 10000);
      const ky = Math.round(posAttr.getY(v) * 10000);
      const kz = Math.round(posAttr.getZ(v) * 10000);
      const key = `${kx},${ky},${kz}`;
      let list = weldBuckets.get(key);
      if (!list) {
        list = [v];
        weldBuckets.set(key, list);
      } else {
        list.push(v);
      }
    }
    const origN = new Float32Array(vCount * 3);
    for (let v = 0; v < vCount; v++) {
      if (!keptVerts[v]) continue;
      origN[v * 3] = normAttr.getX(v);
      origN[v * 3 + 1] = normAttr.getY(v);
      origN[v * 3 + 2] = normAttr.getZ(v);
    }
    weldBuckets.forEach((list) => {
      const m = list.length;
      if (m <= 1) return;
      for (let i = 0; i < m; i++) {
        const vi = list[i];
        const nix = origN[vi * 3], niy = origN[vi * 3 + 1], niz = origN[vi * 3 + 2];
        let sx = nix, sy = niy, sz = niz;
        for (let j = 0; j < m; j++) {
          if (i === j) continue;
          const vj = list[j];
          const njx = origN[vj * 3], njy = origN[vj * 3 + 1], njz = origN[vj * 3 + 2];
          // Weld across smooth UV seams (same hemisphere) without canceling opposite-facing 180-deg folds!
          if (nix * njx + niy * njy + niz * njz > 0.05) {
            sx += njx;
            sy += njy;
            sz += njz;
          }
        }
        const len = Math.sqrt(sx * sx + sy * sy + sz * sz);
        if (len > 1e-6) {
          const invLen = 1 / len;
          normAttr.setXYZ(vi, sx * invLen, sy * invLen, sz * invLen);
        }
      }
    });
    normAttr.needsUpdate = true;
  }

  if (typeof geo.computeBoundingBox === 'function') {
    try { geo.computeBoundingBox(); } catch (_e) { /* noop */ }
  }
  if (typeof geo.computeBoundingSphere === 'function') {
    try { geo.computeBoundingSphere(); } catch (_e) { /* noop */ }
  }
  if (!geo.userData) geo.userData = {};
  geo.userData._youngGojoCleaned = true;
  geo.userData._youngGojoKeptTris = afterTris;
  geo.userData._youngGojoDroppedComps = droppedComponents;

  return {
    beforeTris,
    afterTris,
    droppedTris: Math.max(0, beforeTris - afterTris),
    droppedComponents,
  };
}

function calibrateGLBMaterials(model, THREE, entry) {
  const seen = new Set();
  const upgradedMap = new Map();
  const enhanceAnime = !!(entry && (entry.autoRig || entry.shanksRig || entry.rigifyRig || entry.youngGojoRig || entry.gokuRig));
  const isGojoF1 = !!(entry && entry.id === 'gojo-glb');
  const isSukunaF1 = !!(entry && entry.id === 'sukuna-glb');
  const isSukunaF2 = !!(entry && entry.id === 'sukuna-form2-glb');
  const isGojoRigify = !!(entry && entry.rigifyRig);
  const isYoungGojo = !!(entry && (entry.youngGojoRig || entry.id === 'young-gojo-glb'));
  const isGoku = !!(entry && (entry.gokuRig || entry.id === 'goku-glb'));
  const youngGojoCleanedTris = isYoungGojo
    ? { clothes: 0, base: 0, hair: 0, glasses: 0, totalBefore: 0, totalAfter: 0, totalRemoved: 0 }
    : null;

  model.traverse((o) => {
    if (!o || !o.isMesh) return;
    o.castShadow = true;
    o.receiveShadow = true;
    o.frustumCulled = false;

    if (o.geometry && !o.geometry.attributes?.normal && typeof o.geometry.computeVertexNormals === 'function') {
      try {
        o.geometry.computeVertexNormals();
      } catch (_err) { /* ignore malformed geometry */ }
    }

    const isArr = Array.isArray(o.material);
    const mats = isArr ? o.material : (o.material ? [o.material] : []);
    let replaced = false;
    let suppressShadow = false;

    for (let i = 0; i < mats.length; i++) {
      let m = mats[i];
      if (!m) continue;

      const mName = String(m.name || '').toLowerCase();

      // Upgrade unlit KHR_materials_unlit MeshBasicMaterial on Anime Legends (Gojo, Shanks)
      // to crisp MAPPA anime-lit MeshStandardMaterial (zero plastic glare, vibrant in meadow & Studio!)
      if (enhanceAnime && THREE && m.isMeshBasicMaterial && m.map && typeof THREE.MeshStandardMaterial === 'function') {
        let up = upgradedMap.get(m);
        if (!up) {
          if (THREE.SRGBColorSpace && m.map.colorSpace !== THREE.SRGBColorSpace) {
            m.map.colorSpace = THREE.SRGBColorSpace;
          }
          up = new THREE.MeshStandardMaterial({
            name: m.name || 'anime_hero_mat',
            map: m.map,
            color: (m.color && m.color.isColor) ? m.color.clone() : new THREE.Color(0xffffff),
            emissive: new THREE.Color(0xffffff),
            emissiveMap: m.map,
            emissiveIntensity: entry.shanksRig ? 0.28 : 0.12,
            roughness: entry.shanksRig ? 0.72 : 0.82,
            metalness: entry.shanksRig ? 0.05 : 0.02,
            side: m.side !== undefined ? m.side : THREE.DoubleSide,
            transparent: !!m.transparent,
            opacity: finite(m.opacity, 1),
            alphaTest: finite(m.alphaTest, 0),
            envMapIntensity: entry.shanksRig ? 0.95 : 0.24,
          });
          upgradedMap.set(m, up);
          // Dispose replaced unlit wrapper material only (do NOT dispose m.map which up now owns)
          try { m.dispose(); } catch (_e) { /* noop */ }
        }
        mats[i] = up;
        m = up;
        replaced = true;
      }

      if (!m.userData) m.userData = {};

      // Special material polish for Sukuna Form 2 (JJK Cursed Clash — MI_CP_020_00_*)
      if (isSukunaF2 || mName.startsWith('mi_cp_020_00_')) {
        if (mName.includes('_outline')) {
          // Hide the partial alpha=0 UE outline shell (lacks arms & splits from hakama in sit);
          // enhanceAnimeHeroVisuals renders unified, 100%-skin-matched BackSide ink outlines on every opaque mesh!
          m.transparent = true;
          m.opacity = 0;
          m.depthWrite = false;
          m.userData._skipAnimeOutline = true;
          m.userData._skipAnimeCel = true;
          o.visible = false;
          suppressShadow = true;
          m.needsUpdate = true;
          seen.add(m);
          continue;
        }
        if (mName.includes('decaydecal') || mName.includes('_decal')) {
          // Prevent z-fighting on tattoo/damage decal overlays & never double-outline
          m.polygonOffset = true;
          m.polygonOffsetFactor = -2;
          m.polygonOffsetUnits = -2;
          m.depthWrite = false;
          m.userData._skipAnimeOutline = true;
          m.userData._skipAnimeCel = true;
          suppressShadow = true;
          if (!m.map && finite(m.opacity, 1) < 0.02) {
            m.transparent = true;
            m.opacity = 0;
            o.visible = false;
          }
          m.needsUpdate = true;
          seen.add(m);
          continue;
        }
        if (mName.includes('toonline')) {
          // Crisp dark wine-ink anime eye-crease toonlines (never pale white or double-outlined)
          if (m.color && m.color.isColor) m.color.setHex(0x1a0810);
          if (m.emissive && m.emissive.isColor) m.emissive.setHex(0x000000);
          m.emissiveIntensity = 0;
          m.roughness = 0.94;
          m.metalness = 0.0;
          m.envMapIntensity = 0.12;
          m.polygonOffset = true;
          m.polygonOffsetFactor = -1;
          m.polygonOffsetUnits = -1;
          m.userData._skipAnimeOutline = true;
          m.userData._skipAnimeCel = true;
          suppressShadow = true;
          m.needsUpdate = true;
          seen.add(m);
          continue;
        }
        if (mName.includes('_eyes') || mName.includes('_iris')) {
          // Piercing glowing ruby-crimson 4-eye demonic iridescence with white specular pinpoints
          if (THREE && THREE.SRGBColorSpace && m.map && m.map.colorSpace !== THREE.SRGBColorSpace) {
            m.map.colorSpace = THREE.SRGBColorSpace;
          }
          const isIris = mName.includes('_iris');
          m.roughness = 0.16;
          m.metalness = 0.0;
          m.envMapIntensity = 0.28;
          if (m.map && m.emissive && m.emissive.isColor) {
            m.emissiveMap = m.map;
            m.emissive.setHex(isIris ? 0xff1c38 : 0xff5a6c);
            m.emissiveIntensity = isIris ? 0.68 : 0.34;
            m.userData._sukunaEyesMat = true;
            m.userData._sukunaIrisMat = isIris;
            m.userData._baseEmissiveIntensity = m.emissiveIntensity;
          }
          m.userData._skipAnimeOutline = true;
          m.needsUpdate = true;
          seen.add(m);
          continue;
        }
        if (mName.includes('_hair')) {
          if (THREE && THREE.SRGBColorSpace && m.map && m.map.colorSpace !== THREE.SRGBColorSpace) {
            m.map.colorSpace = THREE.SRGBColorSpace;
          }
          m.roughness = 0.56;
          m.metalness = 0.0;
          m.envMapIntensity = 0.28;
          if (m.map && m.emissive && m.emissive.isColor) {
            m.emissiveMap = m.map;
            m.emissive.setHex(0xffd8e4);
            m.emissiveIntensity = 0.14;
          }
          m.userData._sukunaHairMat = true;
          m.needsUpdate = true;
          seen.add(m);
          continue;
        }
        if (mName.includes('_face') || mName.includes('_skin') || mName.includes('_leg')) {
          if (THREE && THREE.SRGBColorSpace && m.map && m.map.colorSpace !== THREE.SRGBColorSpace) {
            m.map.colorSpace = THREE.SRGBColorSpace;
          }
          m.roughness = 0.76;
          m.metalness = 0.0;
          m.envMapIntensity = 0.20;
          if (m.map && m.emissive && m.emissive.isColor) {
            m.emissiveMap = m.map;
            m.emissive.setHex(0xffeee6);
            m.emissiveIntensity = 0.11;
          }
          m.userData._sukunaTattooMat = true;
          m.needsUpdate = true;
          seen.add(m);
          continue;
        }
        if (mName.includes('_clothesa')) {
          if (THREE && THREE.SRGBColorSpace && m.map && m.map.colorSpace !== THREE.SRGBColorSpace) {
            m.map.colorSpace = THREE.SRGBColorSpace;
          }
          m.roughness = 0.76;
          m.metalness = 0.02;
          m.envMapIntensity = 0.24;
          if (m.map && m.emissive && m.emissive.isColor) {
            m.emissiveMap = m.map;
            m.emissive.setHex(0xfcf8f6);
            m.emissiveIntensity = 0.12;
          }
          m.userData._sukunaKimonoMat = true;
          m.needsUpdate = true;
          seen.add(m);
          continue;
        }
        if (mName.includes('_clothesb')) {
          if (THREE && THREE.SRGBColorSpace && m.map && m.map.colorSpace !== THREE.SRGBColorSpace) {
            m.map.colorSpace = THREE.SRGBColorSpace;
          }
          m.roughness = 0.78;
          m.metalness = 0.02;
          m.envMapIntensity = 0.22;
          if (m.map && m.emissive && m.emissive.isColor) {
            m.emissiveMap = m.map;
            m.emissive.setHex(0xff6078);
            m.emissiveIntensity = 0.10;
          }
          m.userData._sukunaScarfMat = true;
          m.needsUpdate = true;
          seen.add(m);
          continue;
        }
        if (mName.includes('_clothesc')) {
          if (THREE && THREE.SRGBColorSpace && m.map && m.map.colorSpace !== THREE.SRGBColorSpace) {
            m.map.colorSpace = THREE.SRGBColorSpace;
          }
          m.roughness = 0.86;
          m.metalness = 0.02;
          m.envMapIntensity = 0.18;
          m.polygonOffset = true;
          m.polygonOffsetFactor = 1;
          m.polygonOffsetUnits = 1;
          if (m.map && m.emissive && m.emissive.isColor) {
            m.emissiveMap = m.map;
            m.emissive.setHex(0x1c0e18);
            m.emissiveIntensity = 0.06;
          }
          m.userData._sukunaObiMat = true;
          m.needsUpdate = true;
          seen.add(m);
          continue;
        }
        if (mName.includes('_shoes')) {
          if (THREE && THREE.SRGBColorSpace && m.map && m.map.colorSpace !== THREE.SRGBColorSpace) {
            m.map.colorSpace = THREE.SRGBColorSpace;
          }
          m.roughness = 0.84;
          m.metalness = 0.02;
          m.envMapIntensity = 0.18;
          if (m.map && m.emissive && m.emissive.isColor) {
            m.emissiveMap = m.map;
            m.emissive.setHex(0xffe8e4);
            m.emissiveIntensity = 0.08;
          }
          m.needsUpdate = true;
          seen.add(m);
          continue;
        }
      }

      // Special material polish for Gojo Form 2 Shinjuku (Rigify GLB)
      if (isGojoRigify) {
        if (mName.includes('gojolashes') || mName.includes('lashes')) {
          if (m.color && m.color.isColor) m.color.setHex(0x141a2c);
          m.roughness = 0.92;
          m.metalness = 0.0;
          m.envMapIntensity = 0.12;
          m.userData._skipAnimeOutline = true;
          m.userData._skipAnimeCel = true;
          suppressShadow = true;
          m.needsUpdate = true;
          seen.add(m);
          continue;
        }
        if (mName === 'material.001' || mName === 'material.002' || m.transparent) {
          m.userData._skipAnimeOutline = true;
          m.userData._skipAnimeCel = true;
          suppressShadow = true;
          seen.add(m);
          continue;
        }
        if (mName.includes('material__75') || mName.includes('material__88')) {
          // MAPPA Crystalline Six Eyes Iris (procedural crystal shader in anime_hero_cel_v6) + porcelain sclera
          if (THREE && THREE.SRGBColorSpace && m.map && m.map.colorSpace !== THREE.SRGBColorSpace) {
            m.map.colorSpace = THREE.SRGBColorSpace;
          }
          m.metalness = 0.0;
          if (mName.includes('material__75')) {
            m.roughness = 0.14;
            m.envMapIntensity = 0.26;
            if (m.emissive && m.emissive.isColor) {
              m.emissive.setHex(0x28c8ff);
              m.emissiveMap = null;
            }
            m.emissiveIntensity = 0.18;
            m.userData._gojoSixEyesIris = true;
            m.userData._baseEmissiveIntensity = 0.18;
          } else {
            m.roughness = 0.28;
            m.envMapIntensity = 0.22;
            if (m.emissive && m.emissive.isColor) {
              m.emissive.setHex(0xf2f8ff);
              m.emissiveMap = m.emissiveMap || m.map;
            }
            m.emissiveIntensity = 0.24;
            m.userData._gojoSixEyesSclera = true;
            m.userData._baseEmissiveIntensity = 0.24;
          }
          m.userData._skipAnimeOutline = true;
          m.needsUpdate = true;
          seen.add(m);
          continue;
        }
      }

      // Special material & mesh repair for Young Gojo Satoru (Hidden Inventory)
      if (isYoungGojo) {
        if (mName === 'glasses' || mName.includes('glasses')) {
          // Sleek translucent cobalt lenses + opaque brushed silver-titanium frame (NEVER dark-crushed!)
          if (THREE && THREE.SRGBColorSpace && m.map && m.map.colorSpace !== THREE.SRGBColorSpace) {
            m.map.colorSpace = THREE.SRGBColorSpace;
          }
          if (youngGojoCleanedTris && o.geometry) {
            const gTris = o.geometry.index
              ? Math.floor(o.geometry.index.count / 3)
              : Math.floor((o.geometry.attributes?.position?.count || 0) / 3);
            youngGojoCleanedTris.glasses += gTris;
            youngGojoCleanedTris.totalBefore += gTris;
            youngGojoCleanedTris.totalAfter += gTris;
          }
          m.side = THREE.DoubleSide;
          m.transparent = true;
          m.opacity = 1.0;
          m.depthWrite = false;
          m.roughness = 0.16;
          m.metalness = 0.24;
          m.envMapIntensity = 0.85;
          if (m.color && m.color.isColor) m.color.setHex(0xffffff);
          if (m.emissive && m.emissive.isColor) {
            m.emissive.setHex(0x000000);
            m.emissiveMap = null;
          }
          m.emissiveIntensity = 0.0;
          m.userData._skipAnimeOutline = true;
          m.userData._skipAnimeCel = true;
          m.userData._youngGojoGlasses = true;
          m.userData._youngGojoGlassesShader = true;
          if (!m.userData._youngGojoGlassesCompiled) {
            m.userData._youngGojoGlassesCompiled = true;
            m.customProgramCacheKey = () => 'young_gojo_glasses_v2';
            m.onBeforeCompile = (shader) => {
              shader.vertexShader = shader.vertexShader
                .replace(
                  '#include <common>',
                  `#include <common>
varying vec3 vGlassUpV;
varying vec3 vGlassSunV;`
                )
                .replace(
                  '#include <project_vertex>',
                  `vec3 gUpRaw = (viewMatrix * vec4(0.0, 1.0, 0.0, 0.0)).xyz;
float gUpLen = length(gUpRaw);
vGlassUpV = gUpLen > 0.0001 ? (gUpRaw / gUpLen) : vec3(0.0, 1.0, 0.0);
vec3 gSunRaw = (viewMatrix * vec4(0.42, 0.72, 0.55, 0.0)).xyz;
float gSunLen = length(gSunRaw);
vGlassSunV = gSunLen > 0.0001 ? (gSunRaw / gSunLen) : vec3(0.42, 0.72, 0.55);
#include <project_vertex>`
                );
              shader.fragmentShader = shader.fragmentShader
                .replace(
                  '#include <common>',
                  `#include <common>
varying vec3 vGlassUpV;
varying vec3 vGlassSunV;`
                )
                .replace(
                  '#include <opaque_fragment>',
                  `{
  vec3 gN = normalize(gl_FrontFacing ? normal : -normal);
  vec3 gV = normalize(vViewPosition);
  vec3 gUp = normalize(vGlassUpV);
  vec3 gSun = normalize(vGlassSunV);
  float gNdv = clamp(abs(dot(gN, gV)), 0.0, 1.0);
  float gFres = 1.0 - gNdv;
  float gFres2 = gFres * gFres;
  float gNds = dot(gN, gSun);
  vec3 gHalf = normalize(gV + gSun);
  float gNdh = clamp(abs(dot(gN, gHalf)), 0.0, 1.0);
  float gNdh2 = gNdh * gNdh;
  float gNdh4 = gNdh2 * gNdh2;
  float gNdh8 = gNdh4 * gNdh4;
  float gLumaLin = dot(diffuseColor.rgb, vec3(0.299, 0.587, 0.114));
  float isMetal = smoothstep(0.36, 0.52, sqrt(max(0.0, gLumaLin)));

  // Translucent deep cobalt-obsidian lens + diagonal MAPPA specular streak + cyan Fresnel rim
  vec3 lensTint = vec3(0.048, 0.108, 0.255) + diffuseColor.rgb * vec3(0.24, 0.34, 0.56);
  vec3 gDiagDir = normalize(gUp * 0.72 + gSun * 0.69);
  float gDiag = dot(gN, gDiagDir);
  float gStreak = smoothstep(0.50, 0.84, gDiag) * smoothstep(0.24, 0.68, gNdh4);
  vec3 lensCol = lensTint * (0.80 + 0.34 * clamp(gNds * 0.5 + 0.5, 0.0, 1.0));
  lensCol += vec3(0.80, 0.95, 1.0) * (gStreak * 0.82 + gNdh8 * 0.44);
  lensCol += vec3(0.36, 0.90, 1.0) * gFres2 * 0.46;
  float lensAlpha = mix(0.60, 0.82, gFres2);

  // Crisp opaque brushed silver-titanium frame/bridge/temples (#dce6f5) + bright metallic glint
  vec3 metalBase = vec3(0.71, 0.79, 0.91);
  float mLit = smoothstep(-0.18, 0.42, gNds);
  vec3 metalCol = metalBase * mix(vec3(0.52, 0.59, 0.72), vec3(1.06, 1.08, 1.12), mLit);
  metalCol += vec3(0.96, 0.98, 1.0) * (gNdh8 * 0.86 + gNdh4 * 0.28);
  metalCol += vec3(0.54, 0.88, 1.0) * gFres2 * 0.24;

  outgoingLight = mix(lensCol, metalCol, isMetal);
  diffuseColor.a = mix(lensAlpha, 1.0, isMetal);
}
#include <opaque_fragment>`
                );
            };
          }
          suppressShadow = true;
          m.needsUpdate = true;
          seen.add(m);
          continue;
        }
        if (mName.includes('hair')) {
          // Keep ALL Hair.001 components — recompute & weld smooth normals across UV seams!
          const res = cleanYoungGojoGeometry(o, THREE, false);
          if (youngGojoCleanedTris) {
            youngGojoCleanedTris.hair += res.afterTris;
            youngGojoCleanedTris.totalBefore += res.beforeTris;
            youngGojoCleanedTris.totalAfter += res.afterTris;
            youngGojoCleanedTris.totalRemoved += res.droppedTris;
          }
          if (THREE && THREE.SRGBColorSpace && m.map && m.map.colorSpace !== THREE.SRGBColorSpace) {
            m.map.colorSpace = THREE.SRGBColorSpace;
          }
          m.side = THREE.DoubleSide;
          m.roughness = 0.52;
          m.metalness = 0.0;
          m.envMapIntensity = 0.32;
          if (m.emissive && m.emissive.isColor) {
            m.emissiveMap = m.map || m.emissiveMap;
            m.emissive.setHex(0xf4f8ff);
            m.emissiveIntensity = 0.16;
          }
          m.userData._gojoHairMat = true;
          m.userData._youngGojoHair = true;
          m.needsUpdate = true;
          seen.add(m);
          continue;
        }
        if (mName.includes('base')) {
          // Strip Solidify-flip outer twin shells (32,806 -> 16,400 tris), weld smooth normals & lock FrontSide!
          const res = cleanYoungGojoGeometry(o, THREE, true);
          if (youngGojoCleanedTris) {
            youngGojoCleanedTris.base += res.afterTris;
            youngGojoCleanedTris.totalBefore += res.beforeTris;
            youngGojoCleanedTris.totalAfter += res.afterTris;
            youngGojoCleanedTris.totalRemoved += res.droppedTris;
          }
          if (THREE && THREE.SRGBColorSpace && m.map && m.map.colorSpace !== THREE.SRGBColorSpace) {
            m.map.colorSpace = THREE.SRGBColorSpace;
          }
          m.side = THREE.FrontSide;
          m.roughness = 0.74;
          m.metalness = 0.0;
          m.envMapIntensity = 0.22;
          if (m.emissive && m.emissive.isColor) {
            m.emissiveMap = m.map || m.emissiveMap;
            m.emissive.setHex(0xfff0e8);
            m.emissiveIntensity = 0.13;
          }
          m.userData._youngGojoSkin = true;
          m.needsUpdate = true;
          seen.add(m);
          continue;
        }
        if (mName.includes('clothes')) {
          // Strip Solidify-flip outer twin shells (14,008 -> 7,004 tris), weld smooth normals & lock FrontSide!
          const res = cleanYoungGojoGeometry(o, THREE, true);
          if (youngGojoCleanedTris) {
            youngGojoCleanedTris.clothes += res.afterTris;
            youngGojoCleanedTris.totalBefore += res.beforeTris;
            youngGojoCleanedTris.totalAfter += res.afterTris;
            youngGojoCleanedTris.totalRemoved += res.droppedTris;
          }
          if (THREE && THREE.SRGBColorSpace && m.map && m.map.colorSpace !== THREE.SRGBColorSpace) {
            m.map.colorSpace = THREE.SRGBColorSpace;
          }
          m.side = THREE.FrontSide;
          m.roughness = 0.80;
          m.metalness = 0.03;
          m.envMapIntensity = 0.24;
          if (m.emissive && m.emissive.isColor) {
            m.emissiveMap = m.map || m.emissiveMap;
            m.emissive.setHex(0xc8daf4);
            m.emissiveIntensity = 0.07;
          }
          m.userData._youngGojoClothes = true;
          m.needsUpdate = true;
          seen.add(m);
          continue;
        }
      }

      // Special material polish for Son Goku DBSZ (Sparking! ZERO)
      if (isGoku) {
        if (mName.includes('7_decal') || mName.includes('_decal') || mName.includes('decal')) {
          // Exact coplanar Gi overlay fix: prevent z-fighting & inverted-hull outline clipping!
          m.transparent = true;
          m.polygonOffset = true;
          m.polygonOffsetFactor = -2;
          m.polygonOffsetUnits = -2;
          m.depthWrite = false;
          m.roughness = 0.82;
          m.metalness = 0.0;
          m.envMapIntensity = 0.18;
          m.userData._skipAnimeOutline = true;
          m.userData._skipAnimeCel = true;
          m.userData._gokuDecalMat = true;
          suppressShadow = true;
          m.needsUpdate = true;
          seen.add(m);
          continue;
        }
        if (mName.includes('5_hair') || mName.includes('hair')) {
          if (THREE && THREE.SRGBColorSpace && m.map && m.map.colorSpace !== THREE.SRGBColorSpace) {
            m.map.colorSpace = THREE.SRGBColorSpace;
          }
          // Lift dark [0..27] indexed hair texture so spiky locks catch crisp Dragon Ball cel speculars
          // and dynamically flare to radiant Super Saiyan Gold / Kaio-Ken Crimson in update()!
          m.roughness = 0.44;
          m.metalness = 0.0;
          m.envMapIntensity = 0.36;
          if (m.color && m.color.isColor) m.color.setHex(0xffffff);
          if (m.emissive && m.emissive.isColor) {
            m.emissive.setHex(0x1e2538);
            m.emissiveMap = null;
          }
          m.emissiveIntensity = 0.22;
          m.userData._gokuHairMat = true;
          m.userData._baseEmissiveHex = 0x1e2538;
          m.userData._baseEmissiveIntensity = 0.22;
          m.needsUpdate = true;
          seen.add(m);
          continue;
        }
        if (mName.includes('5_eyes') || mName.includes('eyes')) {
          if (THREE && THREE.SRGBColorSpace && m.map && m.map.colorSpace !== THREE.SRGBColorSpace) {
            m.map.colorSpace = THREE.SRGBColorSpace;
          }
          m.roughness = 0.20;
          m.metalness = 0.0;
          m.envMapIntensity = 0.25;
          if (m.emissive && m.emissive.isColor) {
            m.emissiveMap = m.map || m.emissiveMap;
            m.emissive.setHex(0xffffff);
            m.emissiveIntensity = 0.18;
          }
          m.userData._skipAnimeOutline = true;
          m.userData._gokuEyesMat = true;
          m.userData._baseEmissiveIntensity = 0.18;
          m.needsUpdate = true;
          seen.add(m);
          continue;
        }
        if (mName.includes('5_face') || mName.includes('5_skin') || mName.includes('5_hands')) {
          if (THREE && THREE.SRGBColorSpace && m.map && m.map.colorSpace !== THREE.SRGBColorSpace) {
            m.map.colorSpace = THREE.SRGBColorSpace;
          }
          m.roughness = 0.72;
          m.metalness = 0.0;
          m.envMapIntensity = 0.22;
          if (m.emissive && m.emissive.isColor) {
            m.emissiveMap = m.map || m.emissiveMap;
            m.emissive.setHex(0xffeedd);
            m.emissiveIntensity = 0.11;
          }
          m.userData._gokuSkinMat = true;
          m.needsUpdate = true;
          seen.add(m);
          continue;
        }
        if (mName.includes('5_cloth') || mName.includes('5_belt') || mName.includes('5_shoes')) {
          if (THREE && THREE.SRGBColorSpace && m.map && m.map.colorSpace !== THREE.SRGBColorSpace) {
            m.map.colorSpace = THREE.SRGBColorSpace;
          }
          m.roughness = 0.80;
          m.metalness = 0.02;
          m.envMapIntensity = 0.24;
          if (m.emissive && m.emissive.isColor) {
            m.emissiveMap = m.map || m.emissiveMap;
            m.emissive.setHex(0xfff0dc);
            m.emissiveIntensity = 0.11;
          }
          m.userData._gokuClothMat = true;
          m.needsUpdate = true;
          seen.add(m);
          continue;
        }
      }

      if (seen.has(m)) continue;
      seen.add(m);

      // Soften harsh pure-black metallic PBR materials so dark armored GLBs read crisply
      if (typeof m.metalness === 'number' && Number.isFinite(m.metalness) && m.metalness > 0.78) {
        m.metalness = 0.78;
      }
      if (typeof m.roughness === 'number' && Number.isFinite(m.roughness) && m.roughness < 0.25) {
        m.roughness = 0.25;
      }
      if (enhanceAnime && m.isMeshStandardMaterial && m.map) {
        if (THREE && THREE.SRGBColorSpace && m.map.colorSpace !== THREE.SRGBColorSpace) {
          m.map.colorSpace = THREE.SRGBColorSpace;
        }
        if (typeof m.roughness === 'number' && m.roughness < 0.54) m.roughness = 0.54;
        if (typeof m.metalness === 'number' && m.metalness > 0.06) m.metalness = 0.06;
        if (isGojoRigify) {
          // MAPPA Shinjuku movie finish: platinum-white hair, warm ivory-peach skin, matte obsidian-indigo top + alabaster pants
          if (m.emissive && m.emissive.isColor) {
            m.emissiveMap = m.emissiveMap || m.map;
            if (mName.includes('material__36')) {
              m.emissive.setHex(0xf4f8ff);
              m.emissiveIntensity = 0.14;
              m.roughness = 0.56;
              m.metalness = 0.0;
              m.envMapIntensity = 0.30;
              m.userData._gojoHairMat = true;
            } else if (mName.includes('material__101')) {
              m.emissive.setHex(0xfff0e8);
              m.emissiveIntensity = 0.12;
              m.roughness = 0.78;
              m.metalness = 0.0;
              m.envMapIntensity = 0.20;
              m.userData._gojoSkinMat = true;
            } else {
              m.emissive.setHex(0xd4deee);
              m.emissiveIntensity = 0.06;
              m.roughness = 0.86;
              m.metalness = 0.02;
              m.envMapIntensity = 0.20;
              m.userData._gojoCompressionMat = true;
            }
          }
        } else if (isSukunaF1) {
          // Shirtless muscular Sukuna Form 1: MAPPA cel skin + jet-black tattoos + salmon-pink hair (zero plastic sheen!)
          m.roughness = 0.74;
          m.metalness = 0.02;
          m.envMapIntensity = 0.22;
          if (m.emissive && m.emissive.isColor) {
            m.emissiveMap = m.map;
            m.emissive.setHex(0xffece6);
            m.emissiveIntensity = 0.10;
          }
          m.userData._sukunaForm1Body = true;
        } else if (isGojoF1) {
          // Gojo Form 1: sleek deep midnight-indigo jujutsu uniform, velvety blindfold, luminous platinum hair
          const isHairF1 = mName === 'mat0.002';
          const isFaceF1 = mName === 'mat0.003';
          const isCoatF1 = mName === 'mat0.001';
          m.roughness = isHairF1 ? 0.54 : (isFaceF1 ? 0.78 : 0.85);
          m.metalness = isHairF1 || isFaceF1 ? 0.0 : 0.02;
          m.envMapIntensity = isHairF1 ? 0.32 : 0.20;
          if (m.emissive && m.emissive.isColor) {
            m.emissiveMap = m.map;
            m.emissive.setHex(isHairF1 ? 0xf4f8ff : (isFaceF1 ? 0xfff0ea : 0xc4d4ee));
            m.emissiveIntensity = isHairF1 ? 0.14 : (isFaceF1 ? 0.10 : 0.06);
          }
          if (isHairF1) m.userData._gojoHairMat = true;
          else if (isFaceF1) m.userData._gojoF1FaceMat = true;
          else if (isCoatF1) m.userData._gojoF1CoatMat = true;
          else m.userData._gojoF1PantsMat = true;
        } else if (!m.emissiveMap && m.emissive && m.emissive.isColor) {
          m.emissiveMap = m.map;
          m.emissive.setHex(0xffffff);
          m.emissiveIntensity = 0.18;
        }
      }
      if (m.color && m.color.isColor && !m.map) {
        const luma = m.color.r * 0.299 + m.color.g * 0.587 + m.color.b * 0.114;
        if (luma < 0.045) {
          m.color.setRGB(
            Math.min(1, m.color.r + 0.036),
            Math.min(1, m.color.g + 0.038),
            Math.min(1, m.color.b + 0.048)
          );
        }
      }
      // Preserve intentional matte low envMapIntensity on JJK anime heroes (prevents plastic grey glare!)
      if (!enhanceAnime && typeof m.envMapIntensity === 'number' && m.envMapIntensity < 0.95) {
        m.envMapIntensity = 0.95;
      }
    }

    if (suppressShadow) {
      o.castShadow = false;
      o.receiveShadow = false;
    }

    if (replaced) {
      o.material = isArr ? mats : mats[0];
    }
  });
  if (youngGojoCleanedTris) {
    if (!model.userData) model.userData = {};
    model.userData._youngGojoCleanedTris = youngGojoCleanedTris;
  }
}

/* ============================================================================
 * 4A. ANIME HERO GRAPHICS ENHANCER (GOJO, SUKUNA & SHANKS — pure mult, 0 GC)
 * ============================================================================ */

const HERO_GLINT_VERT = /* glsl */ `
varying vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}
`;

// Crisp 4-point anime diamond lens glint (pure multiplication, zero power calls)
const HERO_GLINT_FRAG = /* glsl */ `
precision mediump float;
uniform vec3 uColor;
uniform vec3 uCore;
uniform float uIntensity;
uniform float uTime;
varying vec2 vUv;

void main() {
  vec2 p = (vUv - vec2(0.5)) * 2.0;
  float ax = abs(p.x);
  float ay = abs(p.y);
  float r2 = dot(p, p);
  if (r2 > 1.0) discard;

  // Diamond core + horizontal & vertical anime lens star streaks
  float dia = clamp(1.0 - (ax * 1.15 + ay * 1.45), 0.0, 1.0);
  float dia2 = dia * dia;
  float streakH = 1.0 / (1.0 + ay * ay * 34.0) * clamp(1.0 - ax, 0.0, 1.0);
  float streakV = 1.0 / (1.0 + ax * ax * 34.0) * clamp(1.0 - ay, 0.0, 1.0);
  float halo = clamp(1.0 - r2, 0.0, 1.0);
  float halo2 = halo * halo;

  float shimmer = 0.86 + 0.14 * sin(uTime * 5.2);
  float shape = dia2 * 1.15 + streakH * 0.72 + streakV * 0.56 + halo2 * 0.35;
  float coreMask = dia2 * dia2;
  vec3 col = mix(uColor, uCore, clamp(coreMask * 1.15 + (streakH + streakV) * 0.25, 0.0, 1.0));
  float alpha = clamp(shape * shimmer * uIntensity, 0.0, 1.0);
  gl_FragColor = vec4(col * (0.95 + 0.45 * uIntensity), alpha);
}
`;

// Gojo shimmering Infinity azure ring (pure multiplication, zero power calls)
const GOJO_RING_FRAG = /* glsl */ `
precision mediump float;
uniform vec3 uColor;
uniform float uTime;
uniform float uOpacity;
varying vec2 vUv;

void main() {
  vec2 p = (vUv - vec2(0.5)) * 2.0;
  float r = length(p);
  float ang = atan(p.y, p.x);

  float band = smoothstep(0.62, 0.78, r) * (1.0 - smoothstep(0.88, 1.0, r));
  float innerLine = 1.0 - smoothstep(0.004, 0.018, abs(r - 0.74));
  float outerLine = 1.0 - smoothstep(0.004, 0.024, abs(r - 0.90));
  float flow = 0.58 + 0.42 * sin(ang * 4.0 - uTime * 2.8);
  float flow2 = flow * flow;
  float pulse = 0.78 + 0.22 * sin(ang * 2.0 + uTime * 3.6);

  float dashes = smoothstep(0.70, 0.98, cos(ang * 36.0 - uTime));
  float ticks = dashes * smoothstep(0.76, 0.79, r) * (1.0 - smoothstep(0.86, 0.88, r));
  float pattern = (band * 0.12 + innerLine * 0.82 + outerLine * 0.65 + 0.52 * ticks) * (0.42 + 0.58 * flow2) * pulse;
  vec3 col = mix(uColor, vec3(0.86, 0.98, 1.0), clamp(innerLine * 0.55 + flow2 * 0.25, 0.0, 1.0));
  float alpha = clamp(pattern * uOpacity, 0.0, 0.92);
  if (alpha < 0.005) discard;
  gl_FragColor = vec4(col * 1.25, alpha);
}
`;

// Shanks Gryphon Conqueror's Haki crimson-black blade edge aura (pure multiplication, zero power calls)
const HAKI_BLADE_FRAG = /* glsl */ `
precision mediump float;
uniform float uTime;
uniform float uIntensity;
uniform vec3 uCrimson;
uniform vec3 uAmber;
varying vec2 vUv;

void main() {
  // vUv.y runs along blade from guard (0.0) to tip (1.0); vUv.x across blade width (0..1)
  float xC = abs(vUv.x - 0.5) * 2.0;
  float taper = clamp(1.0 - vUv.y * 0.42, 0.25, 1.0);
  float edgeDist = clamp(xC / taper, 0.0, 1.2);
  float inv = clamp(1.0 - edgeDist, 0.0, 1.0);
  float inv2 = inv * inv;

  // Guard & tip smooth envelope
  float tipFade = smoothstep(0.0, 0.08, vUv.y) * (1.0 - smoothstep(0.86, 1.0, vUv.y));

  // Crackling Conqueror's Haki crimson-black zig-zag lightning waves
  float waveA = sin(vUv.y * 22.0 - uTime * 11.5 + sin(vUv.y * 9.0 + uTime * 4.5) * 1.4);
  float waveB = cos(vUv.y * 34.0 - uTime * 15.0 - xC * 4.2);
  float crackle = smoothstep(0.28, 0.92, abs(waveA * 0.65 + waveB * 0.35));

  // Dark obsidian Haki inner core + fiery crimson-amber outer edge
  float coreMask = smoothstep(0.35, 0.85, inv);
  float rimEdge = smoothstep(0.05, 0.48, inv) * (1.0 - smoothstep(0.55, 0.92, inv));
  vec3 hakiCol = mix(uCrimson, uAmber, clamp(crackle * 0.48 + rimEdge * 0.25, 0.0, 1.0));
  vec3 darkCore = vec3(0.09, 0.01, 0.03);
  vec3 col = mix(hakiCol * (1.1 + 0.55 * uIntensity), darkCore, coreMask * 0.58);
  col += uCrimson * crackle * inv2 * (0.65 * uIntensity);

  float alpha = clamp((inv2 * 0.45 + rimEdge * (0.62 + 0.38 * crackle)) * tipFade * uIntensity, 0.0, 0.95);
  if (alpha < 0.005) discard;
  gl_FragColor = vec4(col, alpha);
}
`;

// Billboarded 3D diamond energy mote / cursed ember shader (pure multiplication, 0 pow)
const HERO_MOTE_VERT = /* glsl */ `
uniform float uSize;
varying vec2 vUv;
void main() {
  vUv = uv;
  vec4 mvCenter = modelViewMatrix * vec4(0.0, 0.0, 0.0, 1.0);
  float sx = length(modelViewMatrix[0].xyz);
  float sy = length(modelViewMatrix[1].xyz);
  mvCenter.xy += vec2(position.x * sx, position.y * sy) * uSize;
  gl_Position = projectionMatrix * mvCenter;
}
`;

const HERO_MOTE_FRAG = /* glsl */ `
precision mediump float;
uniform vec3 uColor;
uniform vec3 uCore;
uniform float uOpacity;
uniform float uTime;
varying vec2 vUv;

void main() {
  vec2 p = (vUv - vec2(0.5)) * 2.0;
  float ax = abs(p.x);
  float ay = abs(p.y);
  float r2 = dot(p, p);
  if (r2 > 1.0) discard;

  // Crisp 4-point anime diamond spark with soft luminous halo
  float dia = clamp(1.0 - (ax * 1.15 + ay * 1.15), 0.0, 1.0);
  float dia2 = dia * dia;
  float dia4 = dia2 * dia2;
  float halo = clamp(1.0 - r2, 0.0, 1.0);
  float halo2 = halo * halo;
  float pulse = 0.84 + 0.16 * sin(uTime * 4.6);

  vec3 col = mix(uColor, uCore, clamp(dia4 * 1.35, 0.0, 1.0));
  float alpha = clamp((dia2 * 1.18 + halo2 * 0.42) * pulse * uOpacity, 0.0, 1.0);
  if (alpha < 0.005) discard;
  gl_FragColor = vec4(col * (1.05 + 0.38 * uOpacity), alpha);
}
`;

const ANIME_HERO_VISUAL_PROFILES = {
  gojo: {
    rimColor: [0.30, 0.88, 1.0],
    rimGold: [0.80, 0.96, 1.0],
    outlineHex: 0x141e38,
    hairOutlineHex: 0x304068,
    fabricLift: 0.10,
    tattooBoost: 0.0,
    outlineWidth: 0.0024,
  },
  sukuna: {
    rimColor: [1.0, 0.22, 0.30],
    rimGold: [1.0, 0.72, 0.30],
    outlineHex: 0x200c16,
    hairOutlineHex: 0x200c16,
    fabricLift: 0.06,
    tattooBoost: 0.28,
    outlineWidth: 0.0025,
  },
  shanks: {
    rimColor: [1.0, 0.34, 0.22],
    rimGold: [1.0, 0.68, 0.28],
    outlineHex: 0x1c0b10,
    hairOutlineHex: 0x1c0b10,
    fabricLift: 0.16,
    tattooBoost: 0.0,
    outlineWidth: 0.0055,
  },
  young_gojo: {
    rimColor: [0.36, 0.90, 1.0],
    rimGold: [1.0, 0.92, 0.56],
    outlineHex: 0x131d36,
    hairOutlineHex: 0x354872,
    fabricLift: 0.12,
    tattooBoost: 0.0,
    outlineWidth: 0.0023,
  },
  goku: {
    rimColor: [1.0, 0.62, 0.18],
    rimGold: [1.0, 0.92, 0.36],
    outlineHex: 0x1c1218,
    hairOutlineHex: 0x141624,
    fabricLift: 0.14,
    tattooBoost: 0.0,
    outlineWidth: 0.0024,
  },
};

// Bespoke MAPPA Jujutsu Kaisen movie-grade 3-band anime cel shaders (pure multiplication, 0 pow)
const MAPPA_CEL_V6_BLOCKS = {
  gojo_skin: `
    // MAPPA luminous warm ivory-peach skin -> warm rose-peach shadow + coral-peach terminator subsurface
    float hLineMask = smoothstep(0.06, 0.16, hAlbLuma);
    vec3 hLitCol = diffuseColor.rgb * vec3(1.06, 1.01, 0.97) + vec3(0.014, 0.009, 0.006) * hLineMask;
    vec3 hShadTint = mix(vec3(0.84, 0.63, 0.62), vec3(0.92, 0.72, 0.70), celDeep);
    vec3 hShadCol = diffuseColor.rgb * hShadTint;
    vec3 hCel = mix(hShadCol, hLitCol, celLit) * hEnvKey;
    hCel += vec3(0.14, 0.055, 0.045) * termBand * hLineMask * hEnvKey;
    // Crisp soft cheek & clavicle anime rim highlight
    float hCheekRim = smoothstep(0.24, 0.68, hFres4) * hSunGate * hLineMask;
    hCel += mix(vec3(0.95, 0.98, 1.0), uHeroRimColor, 0.28 + 0.32 * uHeroCombatGlow) * hCheekRim * (0.18 * uHeroRimBoost);
    outgoingLight = mix(outgoingLight, hCel, 0.84);
  `,
  gojo_hair: `
    // Gojo luminous platinum-white sunlit hair (#f4f8ff) -> cool periwinkle-glacial cel shadow + dual angel-ring halo
    vec3 hBaseAlb = mix(diffuseColor.rgb, vec3(0.90, 0.94, 1.0), 0.30);
    vec3 hLitCol = hBaseAlb * vec3(1.04, 1.06, 1.11) + vec3(0.025, 0.032, 0.048);
    vec3 hShadTint = mix(vec3(0.42, 0.54, 0.82), vec3(0.65, 0.77, 0.98), celDeep);
    vec3 hShadCol = hBaseAlb * hShadTint;
    float rootShade = smoothstep(1.696,1.842,vHeroRest.y);
    vec3 hCel = mix(hShadCol, hLitCol, celLit) * hEnvKey
      * mix(vec3(0.68,0.79,0.98),vec3(1.04),rootShade);
    hCel += vec3(0.06, 0.09, 0.16) * termBand * hEnvKey;
    // Crisp dual-band silky anisotropic angel-ring halo (#ffffff + #bceeff)
    float hAngel1 = 1.0 - clamp(abs(hNdu - 0.56) * 3.4, 0.0, 1.0);
    float hAngel1Sq = hAngel1 * hAngel1;
    float hAngel2 = 1.0 - clamp(abs(hNdu - 0.34) * 4.2, 0.0, 1.0);
    float hAngel2Sq = hAngel2 * hAngel2;
    float hSilkGate = (0.30 + 0.70 * hNdh4) * (0.28 + 0.72 * celLit);
    hCel += vec3(1.0, 1.0, 1.0) * (hAngel1Sq * hSilkGate) * (0.34 + 0.14 * uHeroCombatGlow);
    hCel += vec3(0.737, 0.933, 1.0) * (hAngel2Sq * hSilkGate) * (0.22 + 0.12 * uHeroCombatGlow);
    hCel += hRimTint * hRimEdge * (0.26 * uHeroRimBoost);
    outgoingLight = mix(outgoingLight, hCel, 0.86);
  `,
  gojo_f1_hair: `
    // Gojo F1 mat0.002 shares BOTH platinum-white hair (luma > 0.16) AND black blindfold (luma 0.007..0.045, y 1.615..1.728)!
    float isBlindfold = (1.0 - smoothstep(0.08, 0.145, hAlbLuma))
      * (1.0 - smoothstep(1.718, 1.742, vHeroRest.y));

    // 1) Luminous platinum-white sunlit hair (#f4f8ff) -> cool periwinkle-glacial cel shadow + dual angel-ring halo
    vec3 hBaseAlb = mix(diffuseColor.rgb, vec3(0.90, 0.94, 1.0), 0.30);
    vec3 hLitCol = hBaseAlb * vec3(1.04, 1.06, 1.11) + vec3(0.025, 0.032, 0.048);
    vec3 hShadTint = mix(vec3(0.43, 0.56, 0.85), vec3(0.67, 0.76, 0.97), celDeep);
    vec3 hShadCol = hBaseAlb * hShadTint;
    vec3 hCel = mix(hShadCol, hLitCol, celLit) * hEnvKey;
    hCel += vec3(0.06, 0.09, 0.16) * termBand * hEnvKey;
    float hAngel1 = 1.0 - clamp(abs(hNdu - 0.56) * 3.4, 0.0, 1.0);
    float hAngel1Sq = hAngel1 * hAngel1;
    float hAngel2 = 1.0 - clamp(abs(hNdu - 0.34) * 4.2, 0.0, 1.0);
    float hAngel2Sq = hAngel2 * hAngel2;
    float hSilkGate = (0.30 + 0.70 * hNdh4) * (0.28 + 0.72 * celLit);
    hCel += vec3(1.0, 1.0, 1.0) * (hAngel1Sq * hSilkGate) * (0.34 + 0.14 * uHeroCombatGlow);
    hCel += vec3(0.737, 0.933, 1.0) * (hAngel2Sq * hSilkGate) * (0.22 + 0.12 * uHeroCombatGlow);
    hCel += hRimTint * hRimEdge * (0.26 * uHeroRimBoost);

    // 2) Velvety matte-black blindfold (#0b0f1c) — zero grey washout; crisp cyan Six Eyes glow in combat/skills!
    vec3 bfCol = mix(vec3(0.0032, 0.0046, 0.0115), vec3(0.0095, 0.014, 0.028), celLit) * mix(0.95, hEnvKey, 0.45);
    float eyeBandY = smoothstep(1.648, 1.668, vHeroRest.y) * (1.0 - smoothstep(1.690, 1.712, vHeroRest.y));
    float eyePairX = 1.0 - smoothstep(0.012, 0.042, abs(abs(vHeroRest.x) - 0.032));
    float eyeFwd   = smoothstep(0.025, 0.055, vHeroRest.z);
    float fold = vHeroRest.y + abs(vHeroRest.x) * 0.12 + 0.003 * sin(vHeroRest.x * 84.0);
    float ribbon = 1.0 - smoothstep(0.0, 0.006, abs(fold - 1.696));
    bfCol += vec3(0.012,0.024,0.048) * ribbon * eyeFwd;
    bfCol += vec3(0.06, 0.50, 1.0) * (eyeBandY * eyePairX * eyeFwd) * (0.012 + 0.18 * uHeroCombatGlow);
    bfCol += vec3(0.20, 0.78, 1.0) * hRimEdge * (0.22 * uHeroRimBoost);

    float celMixW = mix(0.86, 0.97, isBlindfold);
    outgoingLight = mix(outgoingLight, mix(hCel, bfCol, isBlindfold), celMixW);
  `,
  gojo_six_eyes: `
    // Iconic MAPPA Procedural Crystalline Six Eyes Iris Shader (zero flat cyan blob!)
    vec2 eyeCtr = vHeroRest.x >= 0.0 ? vec2(0.0333, 1.7021) : vec2(-0.0326, 1.7021);
    vec2 ip = (vHeroRest.xy - eyeCtr) / vec2(0.0068, 0.0071);
    float ir = length(ip);
    float iang = atan(ip.y, ip.x);

    // Radial crystalline sky-blue facets (pure sin/cos + multiplication)
    float fA = 0.5 + 0.5 * cos(iang * 14.0 + ir * 4.2);
    float fB = 0.5 + 0.5 * sin(iang * 26.0 - ir * 7.8);
    float facets = fA * 0.62 + fB * 0.38;
    float facetSharp = facets * facets;

    // Upper-eyelid cerulean depth gradient + glowing glacial sky-blue lower crescent
    float upperShade = smoothstep(0.08, 0.74, ip.y);
    float lowerGlow = 1.0 - smoothstep(-0.68, 0.18, ip.y);
    vec3 irisTop = vec3(0.002, 0.048, 0.29);
    vec3 irisBot = vec3(0.012, 0.56, 1.22);
    vec3 irisCol = mix(irisBot, irisTop, upperShade);
    irisCol = mix(irisCol, vec3(0.34, 1.0, 1.35), facetSharp * (0.18 + 0.52 * lowerGlow));

    // Luminous crystalline inner iris halo ring around r ~ 0.48
    float midRing = 1.0 - clamp(abs(ir - 0.48) * 4.4, 0.0, 1.0);
    float midRing2 = midRing * midRing;
    irisCol += vec3(0.09, 0.70, 1.05) * midRing2 * (0.32 + 0.21 * uHeroCombatGlow);

    // Deep sapphire outer limbal ring
    float limbal = smoothstep(0.72, 0.96, ir);
    irisCol = mix(irisCol, vec3(0.012, 0.058, 0.26), limbal * 0.92);

    // Crisp dark cerulean pupil core (never washes out in sunlight or skills!)
    float pupilMask = 1.0 - smoothstep(0.31, 0.39, ir);
    float pupilRing = (1.0 - clamp(abs(ir - 0.41) * 12.0, 0.0, 1.0));
    irisCol = mix(irisCol, vec3(0.002, 0.012, 0.052), pupilMask);
    irisCol += vec3(0.38, 0.90, 1.05) * (pupilRing * pupilRing) * (0.28 + 0.32 * uHeroCombatGlow);

    // Battle-responsive luminous pulse (brighter facets in combat/punches/skills)
    float battlePulse = 1.0 + 0.34 * uHeroCombatGlow + 0.14 * max(0.0, uHeroRimBoost - 1.0);
    irisCol *= battlePulse;

    // Sharp pure-white MAPPA anime star catchlights (upper-left main + lower-right pinpoint)
    vec2 cl1 = ip - vec2(-0.33, 0.34);
    float cl1d = length(cl1);
    float cl1Dot = 1.0 - smoothstep(0.14, 0.24, cl1d);
    float cl1Star = clamp(1.0 - (abs(cl1.x) * 3.8 + abs(cl1.y) * 3.8), 0.0, 1.0);
    float cl2Dot = 1.0 - smoothstep(0.07, 0.14, length(ip - vec2(0.30, -0.32)));
    float catchlight = clamp(cl1Dot + cl1Star * cl1Star * 0.65 + cl2Dot * 0.85, 0.0, 1.0);
    irisCol = mix(irisCol, vec3(1.12, 1.18, 1.24), catchlight);

    outgoingLight = irisCol;
  `,
  gojo_sclera: `
    // Clean luminous anime porcelain sclera with subtle cool periwinkle upper-eyelid shadow
    float topLidShad = smoothstep(1.703, 1.711, vHeroRest.y);
    vec3 scCol = mix(vec3(0.95, 0.98, 1.02), vec3(0.68, 0.77, 0.94), topLidShad * 0.68) * hEnvKey;
    outgoingLight = mix(outgoingLight, scCol, 0.80);
  `,
  gojo_shinjuku_body: `
    // Gojo F2 Shinjuku: True matte obsidian-black compression top (#0c1018 -> #191f2e) + sunlit alabaster pants + navy obi + warm arm/hand skin
    // Follow the skin colour in the atlas all the way up to the sleeve cuff.
    float armZone = smoothstep(0.20, 0.225, abs(vHeroRest.x)) * smoothstep(0.92, 1.02, vHeroRest.y);
    float handZone = smoothstep(0.39, 0.43, abs(vHeroRest.x));
    float isBareSkin = max(armZone, handZone) * smoothstep(0.095, 0.235, hAlbLuma);
    float isTopZone = smoothstep(1.03, 1.09, vHeroRest.y) * (1.0 - isBareSkin);
    float isDarkCloth = 1.0 - smoothstep(0.16, 0.30, hAlbLuma);
    float isWhitePants = (1.0 - isTopZone) * (1.0 - isBareSkin) * (1.0 - isDarkCloth) * smoothstep(0.10, 0.16, vHeroRest.y);
    float isObiOrShoe = (1.0 - isTopZone) * (1.0 - isBareSkin) * (1.0 - isWhitePants);

    // 1) True matte obsidian-black compression top (#0c1018 -> #191f2e linear) — ZERO slate-navy washout, crisp cel muscle relief!
    vec3 topDark = vec3(0.003, 0.005, 0.010) + diffuseColor.rgb * vec3(0.066, 0.082, 0.11);
    vec3 topLit  = vec3(0.006, 0.009, 0.017) + diffuseColor.rgb * vec3(0.18, 0.236, 0.34);
    vec3 topCol  = mix(topDark, topLit, celLit) * mix(0.95, hEnvKey, 0.45);
    topCol += vec3(0.005, 0.008, 0.016) * termBand;
    // Crisp subtle sculpted deltoid/pec/ab cel sheen & thin sapphire-cyan edge rim
    float topSpec = hNdh4 * hNdh2 * smoothstep(0.18, 0.78, hNdu) * celLit;
    topCol += vec3(0.015, 0.021, 0.036) * topSpec;
    topCol += vec3(0.20, 0.78, 1.0) * hRimEdge * (0.22 * uHeroRimBoost);
    float neckLine = length(vec2(vHeroRest.x * 0.62, vHeroRest.y - 1.593));
    topCol += vec3(0.025,0.047,0.088) * (1.0 - smoothstep(0.001,0.005,abs(neckLine - 0.086)))
            * smoothstep(0.012,0.045,vHeroRest.z);

    // 2) Sunlit alabaster martial pants (#f6f8ff) -> cool lavender-periwinkle fold shadows vec3(0.76, 0.82, 0.96)
    vec3 pantsAlb = mix(diffuseColor.rgb, vec3(0.93, 0.95, 1.0), 0.34);
    vec3 pantsLit = pantsAlb * vec3(1.03, 1.04, 1.08);
    vec3 pantsShad = pantsAlb * mix(vec3(0.68, 0.75, 0.92), vec3(0.76, 0.82, 0.96), celDeep);
    vec3 pantsCol = mix(pantsShad, pantsLit, celLit) * hEnvKey;
    pantsCol += vec3(0.045, 0.065, 0.12) * termBand * hEnvKey;
    pantsCol += hRimTint * hRimEdge * (0.22 * uHeroRimBoost);

    // 3) Rich deep navy obi sash & sleek obsidian shoes
    vec3 obiDark = vec3(0.005, 0.009, 0.022) + diffuseColor.rgb * vec3(0.05, 0.08, 0.16);
    vec3 obiLit  = vec3(0.014, 0.024, 0.058) + diffuseColor.rgb * vec3(0.14, 0.20, 0.36);
    vec3 obiCol  = mix(obiDark, obiLit, celLit) * hEnvKey + hRimTint * hRimEdge * (0.22 * uHeroRimBoost);
    float sash = vHeroRest.y - 0.024 * sin(9.0 * vHeroRest.x);
    float fold = min(abs(sash - 1.037),abs(sash - 1.053));
    obiCol += vec3(0.024,0.053,0.095) * (1.0 - smoothstep(0.001,0.005,fold));

    // 4) Bare wrist/hand skin matching Gojo's ivory-peach MAPPA palette
    vec3 skinLit = diffuseColor.rgb * vec3(1.05, 1.00, 0.97);
    vec3 skinShad = diffuseColor.rgb * vec3(0.92, 0.72, 0.70);
    vec3 skinCol = mix(skinShad, skinLit, celLit) * hEnvKey + vec3(0.14, 0.055, 0.045) * termBand * hEnvKey;
    skinCol += hRimTint * hRimEdge * (0.18 * uHeroRimBoost);

    vec3 finalCol = topCol * isTopZone + pantsCol * isWhitePants + obiCol * isObiOrShoe + skinCol * isBareSkin;
    float celMixW = mix(0.86, 0.95, isTopZone);
    outgoingLight = mix(outgoingLight, finalCol, celMixW);
  `,
  gojo_f1_coat: `
    // Gojo F1 Jujutsu Uniform: sleek deep midnight-indigo obsidian coat (#0c1222), gold buttons & warm hands
    float isHand = smoothstep(0.44, 0.48, abs(vHeroRest.x)) * smoothstep(0.046,0.17,hAlbLuma);
    float isGoldBtn = (1.0 - isHand) * smoothstep(0.18, 0.32, diffuseColor.r)
      * smoothstep(0.05, 0.14, diffuseColor.r - diffuseColor.b)
      * (1.0 - smoothstep(0.18, 0.28, abs(vHeroRest.x)));

    // Deep midnight-indigo obsidian uniform with crisp cel folds & lapel/collar rim highlights
    vec3 coatDark = vec3(0.004, 0.008, 0.020) + diffuseColor.rgb * vec3(0.10, 0.16, 0.34);
    vec3 coatLit  = vec3(0.013, 0.023, 0.056) + diffuseColor.rgb * vec3(0.22, 0.34, 0.64);
    vec3 coatCol  = mix(coatDark, coatLit, celLit) * hEnvKey;
    coatCol += vec3(0.010, 0.020, 0.048) * termBand;
    // Crisp collar/hem trim + subtle interlaced Infinity silver-blue thread on upper back
    vec3 p = vHeroRest;
    float cut = p.y + 0.048 * (1.0 - smoothstep(-0.13, 0.04, p.z));
    float hemTrim = 1.0 - smoothstep(0.001, 0.005, abs(cut - 0.898));
    float collarTrim = (1.0 - smoothstep(0.001, 0.0045, abs(p.y - 1.524))) * (1.0 - smoothstep(0.11, 0.15, abs(p.x)));
    coatCol += vec3(0.050, 0.14, 0.30) * (hemTrim + collarTrim) * (0.68 + 0.52 * celLit);
    // Piped placket and raised brass fasteners on the front panel.
    if (p.z > 0.008 && abs(p.x) < 0.145 && p.y > 0.90 && p.y < 1.523) {
      float placket = p.x + 0.015 + 0.074 * smoothstep(1.374,1.519,p.y);
      float edge = abs(abs(placket) - 0.016);
      float seam = 1.0 - smoothstep(0.0006,0.0022 + min(fwidth(placket),0.004),edge);
      coatCol += vec3(0.025,0.055,0.12) * seam * (1.0 - smoothstep(1.46,1.524,p.y));
      float row = mod(p.y - 1.02,0.092) - 0.046;
      vec2 pin = vec2(p.x + 0.015 + 0.074 * smoothstep(1.374,1.519,p.y - row),row);
      float dist = length(pin);
      float aa = min(fwidth(dist),0.005);
      float brass = (1.0 - smoothstep(0.009,0.011 + aa,dist)) * smoothstep(1.013,1.036,p.y);
      float bead = 1.0 - smoothstep(0.0,0.010,length(pin - vec2(-0.003,0.003)));
      float rim = 1.0 - smoothstep(0.0004,0.002,abs(dist - 0.008));
      vec3 gilding = vec3(0.20,0.090,0.022) + vec3(0.82,0.52,0.18) * (bead + rim * 0.65);
      coatCol = mix(coatCol,gilding,brass);
    }
    float cuffD = abs(abs(p.x) * 0.636 - (p.y - 1.04) * 0.772 - 0.26);
    float cuffBand = smoothstep(0.38,0.43,abs(p.x)) * (1.0 - smoothstep(0.001,0.004,abs(cuffD - 0.007)));
    coatCol += vec3(0.046,0.120,0.238) * cuffBand;
    if (p.z < -0.06 && p.y > 1.21 && p.y < 1.53) {
      vec2 q = vec2(abs(p.x), p.y - 1.383);
      // Smooth figure eight, flanked by six embroidered diamond stitches.
      vec2 uv = vec2(q.x,abs(q.y)) / 0.071;
      float lemniscate = dot(uv,uv);
      float curve = abs(lemniscate * lemniscate - uv.x * uv.x + uv.y * uv.y);
      float loopLine = 0.071 * curve / max(0.075, 2.0 * length(uv));
      float polar = atan(q.y,q.x);
      float rad = length(q);
      float spoke = abs(fract(polar * 0.95493 + 0.5) - 0.5);
      float gem = abs(rad - 0.093) + spoke * 0.154;
      float halo = abs(rad - 0.093) + 0.0018 + 0.006 * (1.0 - smoothstep(0.09,0.16,spoke));
      float d = min(loopLine, min(halo,gem * 0.37));
      float thread = 1.0 - smoothstep(0.0012, 0.004 + min(fwidth(d),0.004), d);
      vec3 silver = mix(vec3(0.19,0.39,0.64),vec3(0.51,0.85,1.04),smoothstep(-0.055,0.064,q.y));
      coatCol += mix(silver,vec3(0.20,1.1,1.65),uHeroCombatGlow) * thread;
    }
    coatCol += hRimTint * hRimEdge * (0.28 * uHeroRimBoost);

    // Subtle warm gold button glint
    vec3 btnCol = vec3(0.95, 0.72, 0.26) * (0.65 + 0.45 * celLit) * hEnvKey + vec3(1.0, 0.94, 0.72) * (hNdh4 * 0.55);

    // Warm ivory-peach hands
    vec3 handCol = mix(diffuseColor.rgb * vec3(0.92, 0.72, 0.70), diffuseColor.rgb * vec3(1.05, 1.00, 0.97), celLit) * hEnvKey
      + vec3(0.14, 0.055, 0.045) * termBand * hEnvKey + hRimTint * hRimEdge * (0.18 * uHeroRimBoost);

    vec3 bodyCol = mix(coatCol, btnCol, isGoldBtn * (1.0 - smoothstep(1.46,1.495,p.y)));
    float neck = smoothstep(1.495,1.526,p.y) * smoothstep(0.19,0.32,hAlbLuma);
    bodyCol = mix(bodyCol,handCol * vec3(0.84,0.70,0.69),neck);
    outgoingLight = mix(outgoingLight, mix(bodyCol, handCol, isHand), 0.90);
  `,
  gojo_f1_pants: `
    // Gojo F1 sleek deep midnight-indigo obsidian trousers & boots (#0c1222)
    vec3 trDark = vec3(0.004, 0.008, 0.019) + diffuseColor.rgb * vec3(0.10, 0.16, 0.34);
    vec3 trLit  = vec3(0.012, 0.022, 0.054) + diffuseColor.rgb * vec3(0.22, 0.33, 0.62);
    vec3 trCol  = mix(trDark, trLit, celLit) * hEnvKey + vec3(0.009, 0.018, 0.044) * termBand;
    trCol += hRimTint * hRimEdge * (0.26 * uHeroRimBoost);
    outgoingLight = mix(outgoingLight, trCol, 0.90);
  `,
  gojo_f1_face: `
    // Gojo F1 Face Skin + Concealed Upper Eye-Socket Blindfold Guard (nose/cheeks/chin/ears stay warm ivory-peach!)
    float isBlindfold = smoothstep(1.644, 1.656, vHeroRest.y)
      * (1.0 - smoothstep(0.04, 0.11, diffuseColor.r - diffuseColor.b));

    // Luminous warm ivory-peach skin -> warm rose-peach shadow + coral-peach terminator
    vec3 skLit  = diffuseColor.rgb * vec3(1.06, 1.01, 0.97) + vec3(0.012, 0.008, 0.005);
    vec3 skShad = diffuseColor.rgb * mix(vec3(0.84, 0.63, 0.62), vec3(0.92, 0.72, 0.70), celDeep);
    vec3 skCol  = mix(skShad, skLit, celLit) * hEnvKey + vec3(0.14, 0.055, 0.045) * termBand * hEnvKey;
    skCol += mix(vec3(0.95, 0.98, 1.0), uHeroRimColor, 0.30) * smoothstep(0.24, 0.68, hFres4) * hSunGate * (0.18 * uHeroRimBoost);

    // Velvety matte-black under-blindfold backup (prevents eye-socket bleed around nose bridge or temples)
    vec3 bfCol = mix(vec3(0.0032, 0.0046, 0.0115), vec3(0.0095, 0.014, 0.028), celLit) * mix(0.95, hEnvKey, 0.45);
    float eyeBandY = smoothstep(1.654, 1.674, vHeroRest.y) * (1.0 - smoothstep(1.694, 1.714, vHeroRest.y));
    float eyePairX = 1.0 - smoothstep(0.012, 0.042, abs(abs(vHeroRest.x) - 0.032));
    float eyeFwd   = smoothstep(0.015, 0.045, vHeroRest.z);
    bfCol += vec3(0.06, 0.50, 1.0) * (eyeBandY * eyePairX * eyeFwd) * (0.012 + 0.18 * uHeroCombatGlow);
    bfCol += vec3(0.20, 0.78, 1.0) * hRimEdge * (0.22 * uHeroRimBoost);

    float faceMixW = mix(0.86, 0.97, isBlindfold);
    outgoingLight = mix(outgoingLight, mix(skCol, bfCol, isBlindfold), faceMixW);
  `,
  sukuna_f1_all: `
    // The single Sukuna atlas shares dark ink between the tattoos and
    // trousers. Separate them at the waistband in the bind pose.
    float upperZone = smoothstep(1.076, 1.090, vHeroRest.y);
    float hairBand  = smoothstep(0.872, 0.888, vHeroYNorm);
    float hairCrown = smoothstep(0.936, 0.954, vHeroYNorm);
    float pinkChroma = smoothstep(-0.025, 0.014, diffuseColor.b - diffuseColor.g) * smoothstep(0.06,0.20,hAlbLuma);
    float hairSideBack = smoothstep(0.892, 0.920, vHeroYNorm) * max(1.0 - smoothstep(-0.025, 0.015, vHeroRest.z), smoothstep(0.068, 0.088, abs(vHeroRest.x)));
    float hairMask = clamp(max(hairCrown, hairBand * max(pinkChroma, hairSideBack)), 0.0, 1.0);

    float tattooDark = 1.0 - smoothstep(0.13, 0.24, hAlbLuma);
    float tattooMask = upperZone * (1.0 - hairMask) * tattooDark;
    float skinMask   = upperZone * (1.0 - hairMask) * (1.0 - tattooMask);
    float clothMask  = 1.0 - upperZone;

    // 1) Vibrant JJK anime salmon-pink hair -> deep wine-rose cel shadow + silky pink-white angel-ring
    vec3 hrLit  = diffuseColor.rgb * vec3(1.16, 0.84, 0.90) + vec3(0.045, 0.015, 0.025);
    vec3 hrShad = diffuseColor.rgb * mix(vec3(0.62, 0.30, 0.44), vec3(0.76, 0.42, 0.56), celDeep);
    vec3 hrCol  = mix(hrShad, hrLit, celLit) * hEnvKey + vec3(0.12, 0.035, 0.065) * termBand * hEnvKey;
    float hrAngel = 1.0 - clamp(abs(hNdu - 0.52) * 3.0, 0.0, 1.0);
    float hrAngel2 = hrAngel * hrAngel;
    hrCol += vec3(1.0, 0.88, 0.93) * (hNdh4 * 0.72 + 0.28) * hrAngel2 * (0.28 + 0.72 * celLit) * 0.32;
    hrCol *= mix(vec3(0.72,0.37,0.53),vec3(1.0),smoothstep(1.704,1.883,vHeroRest.y));
    hrCol += vec3(1.0, 0.24, 0.34) * hRimEdge * (0.30 * uHeroRimBoost);

    // 2) Razor-sharp jet-black manga ink curse tattoos (0.22x crush) + subtle cursed edge glow in skills
    vec3 tatCol = diffuseColor.rgb * 0.22 * (0.65 + 0.35 * celLit) * hEnvKey;
    tatCol += vec3(0.32, 0.02, 0.05) * uHeroCombatGlow * (0.16 + 0.84 * hFres2);
    float redEye = smoothstep(0.035,0.12,diffuseColor.r - diffuseColor.g)
      * smoothstep(1.680,1.715,vHeroRest.y) * smoothstep(0.035,0.056,vHeroRest.z);
    tatCol += vec3(0.38,0.006,0.013) * redEye * (0.76 + uHeroCombatGlow);

    // 3) Sculpted Muscular Skin: crisp 2-band cel pecs/abs/deltoids, rose-terracotta shadow + warm terminator + crimson rim
    vec3 skLit  = diffuseColor.rgb * vec3(1.07, 0.99, 0.94) + vec3(0.014, 0.008, 0.005);
    vec3 skShad = diffuseColor.rgb * mix(vec3(0.76, 0.52, 0.50), vec3(0.88, 0.64, 0.60), celDeep);
    vec3 skCol  = mix(skShad, skLit, celLit) * hEnvKey;
    skCol += vec3(0.145, 0.055, 0.044) * termBand * hEnvKey;
    float muscBand = smoothstep(0.50, 0.60, vHeroYNorm) * (1.0 - smoothstep(0.84, 0.90, vHeroYNorm));
    float muscSpec = hNdh4 * hNdh2 * smoothstep(0.18, 0.74, hNdu) * celLit * muscBand;
    skCol += vec3(0.24, 0.16, 0.14) * muscSpec;
    skCol += vec3(1.0, 0.20, 0.30) * hRimEdge * (0.38 * uHeroRimBoost);

    // 4) Trousers & Boots: rich dark obsidian-crimson cel folds + crisp crimson-wine waist trim + cloth rim
    vec3 clDark = vec3(0.009, 0.006, 0.014) + diffuseColor.rgb * vec3(0.40, 0.32, 0.42);
    vec3 clLit  = vec3(0.024, 0.014, 0.028) + diffuseColor.rgb * vec3(0.84, 0.72, 0.82);
    vec3 clCol  = mix(clDark, clLit, celLit) * hEnvKey + vec3(0.030, 0.010, 0.022) * termBand;
    // Wrapped crimson belt. The diagonal layers reverse at the centre.
    float beltY = vHeroRest.y - 0.12 * abs(vHeroRest.x) - 0.009 * sin(vHeroRest.x * 12.0);
    float belt = smoothstep(0.951,0.957,beltY) * (1.0 - smoothstep(1.055,1.064,vHeroRest.y));
    float ridge = fract((beltY - 0.951) * 33.0);
    float cord = smoothstep(0.10,0.54,ridge) * (1.0 - smoothstep(0.65,1.0,ridge));
    vec3 brocade = mix(vec3(0.034,0.002,0.010),vec3(0.21,0.009,0.031),0.54 * celLit + 0.46 * cord);
    float binding = 1.0 - smoothstep(0.001,0.004,abs(beltY - 0.962));
    clCol = mix(clCol,brocade + vec3(0.38,0.13,0.052) * binding, belt);
    clCol += vec3(0.96, 0.22, 0.32) * hRimEdge * (0.30 * uHeroRimBoost);

    vec3 finalCol = hrCol * hairMask + tatCol * tattooMask + skCol * skinMask + clCol * clothMask;
    outgoingLight = mix(outgoingLight, finalCol, 0.88);
  `,
  sukuna_f2_kimono: `
    // Sukuna F2 Ivory-Cream Anime Silk Kimono (#fcf8f6) -> cool plum-lilac cel shadow folds + vivid crimson-gold hem embroidery
    vec3 p = vHeroRest;
    vec3 silkAlb  = mix(diffuseColor.rgb, vec3(0.97, 0.94, 0.92), 0.26);
    vec3 silkLit  = silkAlb * vec3(1.04, 1.02, 1.00);
    vec3 silkShad = silkAlb * mix(vec3(0.74, 0.67, 0.80), vec3(0.84, 0.78, 0.88), celDeep);
    vec3 silkCol  = mix(silkShad, silkLit, celLit) * hEnvKey;
    silkCol += vec3(0.06, 0.04, 0.08) * termBand * hEnvKey;

    // Vivid crimson-wine dyed lower hem with shimmering gold diamond embroidery border
    float hem = p.y + 0.009 * cos(p.x * 26.0);
    float dye = 1.0 - smoothstep(0.234, 0.495, hem);
    vec3 wineLit  = vec3(0.46, 0.045, 0.088);
    vec3 wineShad = vec3(0.14, 0.012, 0.036);
    vec3 wineTint = mix(wineShad, wineLit, celLit);
    silkCol = mix(silkCol, silkCol * wineTint * 1.45 + wineTint * 0.18, dye);

    float arc = atan(p.z - 0.025, p.x);
    float cell = abs(fract(arc * 3.81972) - 0.5) * 0.064;
    float band = abs(hem - 0.224);
    float diamond = abs(cell + band - 0.025);
    float line = min(abs(band - 0.036), diamond);
    float trim = 1.0 - smoothstep(0.0012, 0.0042 + min(fwidth(line),0.005), line);
    vec3 goldEmb = vec3(1.04, 0.66, 0.22) * (0.76 + 0.34 * celLit + 0.28 * uHeroCombatGlow);
    silkCol = mix(silkCol, goldEmb, trim * (0.72 + 0.24 * uHeroCombatGlow));
    // Layered scallops along the hem. Fade out detail smaller than a pixel.
    vec2 waveUV = vec2(arc * 3.81972, (hem - 0.28) * 19.0);
    vec2 waveCell = vec2(fract(waveUV.x + 0.5 * floor(waveUV.y)) - 0.5, fract(waveUV.y) * 0.48);
    float fan = abs(fract(length(waveCell) * 7.0) - 0.5);
    float stitch = (1.0 - smoothstep(0.03,0.18,fan)) * (1.0 - smoothstep(0.41,0.49,length(waveCell)));
    silkCol += vec3(0.122,0.050,0.027) * stitch * smoothstep(0.277,0.29,hem)
      * (1.0 - smoothstep(0.31,0.43,hem)) * (1.0 - smoothstep(0.06,0.23,fwidth(waveUV.y)));
    float cuff = abs(abs(p.x) * 0.69 - (p.y - 1.2) * 0.72 - 0.341);
    float piping = (1.0 - smoothstep(0.004,0.009,cuff)) * smoothstep(0.37,0.435,abs(p.x));
    silkCol = mix(silkCol,vec3(0.23,0.036,0.052) + 0.28 * goldEmb, piping);

    // Subtle cursed crimson under-rim & silhouette rim
    float underRim = smoothstep(0.18, 0.66, hFres2) * (1.0 - smoothstep(-0.55,0.35,hNdu));
    silkCol += vec3(0.98, 0.16, 0.26) * underRim * (0.10 + 0.42 * uHeroCombatGlow);
    silkCol += hRimTint * hRimEdge * (0.24 * uHeroRimBoost);
    outgoingLight = mix(outgoingLight, silkCol, 0.86);
  `,
  sukuna_f2_hair: `
    // Sukuna F2 Salmon-Pink Hair -> deep wine-rose cel shadow + silky pink-white dual angel-ring halo
    vec3 hrLit  = diffuseColor.rgb * vec3(1.22, 0.65, 0.84) + vec3(0.035, 0.012, 0.022);
    vec3 hrShad = diffuseColor.rgb * mix(vec3(0.58, 0.28, 0.42), vec3(0.74, 0.40, 0.54), celDeep);
    vec3 hrCol  = mix(hrShad, hrLit, celLit) * hEnvKey + vec3(0.11, 0.035, 0.062) * termBand * hEnvKey;
    float hrA1 = 1.0 - clamp(abs(hNdu - 0.54) * 3.2, 0.0, 1.0);
    float hrA2 = 1.0 - clamp(abs(hNdu - 0.32) * 4.0, 0.0, 1.0);
    float hrGate = (0.30 + 0.70 * hNdh4) * (0.28 + 0.72 * celLit);
    hrCol *= mix(vec3(0.68,0.36,0.52),vec3(1.15,1.04,1.08),smoothstep(1.737,1.903,vHeroRest.y));
    hrCol += vec3(1.0, 0.90, 0.94) * (hrA1 * hrA1 * hrGate) * 0.25;
    hrCol += vec3(1.0, 0.62, 0.76) * (hrA2 * hrA2 * hrGate) * 0.20;
    hrCol += vec3(1.0, 0.22, 0.32) * hRimEdge * (0.28 * uHeroRimBoost);
    outgoingLight = mix(outgoingLight, hrCol, 0.86);
  `,
  sukuna_f2_skin: `
    // Sukuna F2 Face/Skin/Leg: luminous warm anime skin -> rose-peach shadow + coral terminator + jet-black tattoo ink crush
    float tatMask = 1.0 - smoothstep(0.10, 0.24, hAlbLuma);
    vec3 skLit  = diffuseColor.rgb * vec3(1.06, 1.00, 0.96) + vec3(0.012, 0.008, 0.005);
    vec3 skShad = diffuseColor.rgb * mix(vec3(0.78, 0.56, 0.55), vec3(0.90, 0.68, 0.65), celDeep);
    vec3 skCol  = mix(skShad, skLit, celLit) * hEnvKey + vec3(0.14, 0.055, 0.045) * termBand * hEnvKey;
    skCol += vec3(1.0, 0.22, 0.30) * hRimEdge * (0.28 * uHeroRimBoost);

    vec3 inkCol = diffuseColor.rgb * 0.22 * (0.68 + 0.32 * celLit) * hEnvKey
      + vec3(0.28, 0.02, 0.05) * uHeroCombatGlow * (0.14 + 0.86 * hFres2);
    outgoingLight = mix(outgoingLight, mix(skCol, inkCol, tatMask), 0.86);
  `,
  sukuna_f2_obi: `
    // Sukuna F2 pitch-black obi & collar trim with crisp wine-plum cel folds (never muddy grey!)
    vec3 obiDark = vec3(0.006, 0.004, 0.010) + diffuseColor.rgb * vec3(0.18, 0.14, 0.22);
    vec3 obiLit  = vec3(0.022, 0.014, 0.032) + diffuseColor.rgb * vec3(0.42, 0.34, 0.46);
    vec3 obiCol  = mix(obiDark, obiLit, celLit) * hEnvKey + vec3(0.025, 0.010, 0.022) * termBand;
    // Continue the gold border across the dark front overlap.
    if (vHeroRest.y < 0.32 && vHeroRest.z > 0.08) {
      float hem = vHeroRest.y + 0.009 * cos(vHeroRest.x * 26.0);
      float band = abs(hem - 0.224);
      float cell = abs(fract(atan(vHeroRest.z - 0.025, vHeroRest.x) * 3.81972) - 0.5) * 0.064;
      float line = min(abs(band - 0.036),abs(cell + band - 0.025));
      float thread = 1.0 - smoothstep(0.0012,0.0042 + min(fwidth(line),0.005),line);
      obiCol = mix(obiCol,vec3(1.04,0.66,0.22) * (0.76 + 0.34 * celLit),thread * 0.82);
    }
    obiCol += vec3(1.0, 0.20, 0.30) * hRimEdge * (0.30 * uHeroRimBoost);
    outgoingLight = mix(outgoingLight, obiCol, 0.86);
  `,
  sukuna_f2_scarf: `
    // Sukuna F2 vivid royal crimson collar/scarf cel shading
    vec3 scLit  = diffuseColor.rgb * vec3(1.18, 0.38, 0.46) + vec3(0.06, 0.006, 0.012);
    vec3 scShad = diffuseColor.rgb * vec3(0.58, 0.14, 0.24) + vec3(0.036,0.002,0.009);
    vec3 scCol  = mix(scShad, scLit, celLit) * hEnvKey + vec3(0.12, 0.02, 0.03) * termBand;
    scCol += vec3(1.0, 0.34, 0.38) * hRimEdge * (0.28 * uHeroRimBoost);
    outgoingLight = mix(outgoingLight, scCol, 0.86);
  `,
  sukuna_f2_eyes: `
    float lid = smoothstep(1.730,1.744,vHeroRest.y);
    outgoingLight = diffuseColor.rgb * mix(vec3(1.0,0.96,0.95),vec3(0.62,0.55,0.61),lid) * hEnvKey;
  `,
  sukuna_f2_iris: `
    // Keep the two smaller eyes independent of the main irises.
    float side = sign(vHeroRest.x);
    bool smallEye = abs(vHeroRest.x) > 0.050;
    vec2 centre = smallEye ? vec2(0.0012 + side * 0.0572,1.7187)
                           : vec2(0.00115 + side * 0.03565,1.73155);
    vec2 eye = (vHeroRest.xy - centre) / (smallEye ? vec2(0.0027,0.0039) : vec2(0.0062,0.00645));
    float rad = length(eye);
    float halo = 1.0 - smoothstep(0.0,0.36,abs(rad - 0.57));
    vec3 ruby = mix(vec3(0.19,0.002,0.012),vec3(0.95,0.027,0.042),halo * (0.74 - eye.y * 0.26));
    ruby *= 1.0 + uHeroCombatGlow * 0.58;
    float iris = smoothstep(0.28,0.40,rad) * (1.0 - smoothstep(0.80,1.04,rad));
    vec3 eyeCol = mix(vec3(0.014,0.001,0.004),ruby,iris);
    float shine = 1.0 - smoothstep(0.105,0.205,length(eye - vec2(-0.31,0.38)));
    outgoingLight = mix(eyeCol,vec3(1.20,1.04,0.86),shine);
  `,
  shanks_default: `
    // Yonko Shanks crisp anime Fresnel rim + red hair angel-ring + crimson coat lift
    outgoingLight += hRimTint * hRimEdge * (0.36 * uHeroRimBoost);
    float hHairMask = smoothstep(0.79, 0.90, vHeroYNorm);
    float hAngelBand = 1.0 - clamp(abs(hNdu - 0.54) * 2.5, 0.0, 1.0);
    float hAngel2 = hAngelBand * hAngelBand;
    vec3 hHairTint = mix(vec3(1.0, 0.98, 0.96), uHeroRimColor, 0.24);
    outgoingLight += hHairTint * (hNdh4 * hAngel2) * hHairMask * (0.54 + 0.20 * max(0.0, uHeroRimBoost - 1.0));
    float hDarkMask = 1.0 - smoothstep(0.05, 0.30, hAlbLuma);
    float hHalfLam = clamp(hNds * 0.5 + 0.5, 0.0, 1.0);
    float hUpShade = clamp(hNdu * 0.5 + 0.5, 0.0, 1.0);
    float hFold = hHalfLam * 0.42 + hFres2 * (0.45 + 0.55 * hUpShade) * 0.72;
    vec3 hFoldTint = diffuseColor.rgb * 1.28 + vec3(0.014, 0.018, 0.028);
    outgoingLight += hFoldTint * hDarkMask * hFold * uHeroFabricLift;
  `,
  young_gojo_hair: `
    // Young Gojo luminous platinum-silver Hidden Inventory hair -> cool root-to-tip glacial-blue gradient + dual MAPPA angel-ring!
    vec3 hBaseAlb = mix(diffuseColor.rgb, vec3(0.93, 0.96, 1.0), 0.34);
    float hHairGrad = smoothstep(0.885, 0.985, vHeroYNorm);
    vec3 hRootTipTint = mix(vec3(0.76, 0.85, 1.0), vec3(1.06, 1.08, 1.12), hHairGrad);
    vec3 hLitCol = hBaseAlb * vec3(1.05, 1.07, 1.12) + vec3(0.030, 0.038, 0.056);
    vec3 hShadTint = mix(vec3(0.46, 0.59, 0.88), vec3(0.69, 0.82, 0.99), celDeep);
    vec3 hShadCol = hBaseAlb * hShadTint;
    vec3 hCel = mix(hShadCol, hLitCol, celLit) * hEnvKey * hRootTipTint;
    hCel += vec3(0.065, 0.11, 0.20) * termBand * hEnvKey;
    float hAngel1 = 1.0 - clamp(abs(hNdu - 0.56) * 3.1, 0.0, 1.0);
    float hAngel1Sq = hAngel1 * hAngel1;
    float hAngel2 = 1.0 - clamp(abs(hNdu - 0.34) * 3.9, 0.0, 1.0);
    float hAngel2Sq = hAngel2 * hAngel2;
    float hSilkGate = (0.34 + 0.66 * hNdh4) * (0.30 + 0.70 * celLit);
    hCel += vec3(1.0, 1.0, 1.0) * (hAngel1Sq * hSilkGate) * (0.38 + 0.16 * uHeroCombatGlow);
    hCel += mix(vec3(0.70, 0.95, 1.0), uHeroFormTint, uHeroFormMix * 0.55) * (hAngel2Sq * hSilkGate) * (0.28 + 0.14 * uHeroCombatGlow);
    hCel += hRimTint * hRimEdge * (0.32 * uHeroRimBoost);
    outgoingLight = mix(outgoingLight, hCel, 0.86);
  `,
  young_gojo_skin: `
    // Young Gojo luminous MAPPA ivory-peach skin + working glowing azure Six Eyes (vHeroYNorm in [0.89..0.95]) + porcelain sclera
    float hLineMask = smoothstep(0.055, 0.15, hAlbLuma);
    float hEyeBand = smoothstep(0.880, 0.900, vHeroYNorm) * (1.0 - smoothstep(0.948, 0.968, vHeroYNorm));
    float hBlueEye = smoothstep(0.08, 0.24, diffuseColor.b - diffuseColor.r) * hEyeBand;
    float hSclera = smoothstep(0.68, 0.84, hAlbLuma) * hEyeBand * (1.0 - hBlueEye);
    vec3 hLitCol = diffuseColor.rgb * vec3(1.07, 1.02, 0.98) + vec3(0.018, 0.011, 0.008) * hLineMask;
    vec3 hShadTint = mix(vec3(0.85, 0.66, 0.65), vec3(0.93, 0.76, 0.74), celDeep);
    vec3 hShadCol = diffuseColor.rgb * hShadTint;
    vec3 hCel = mix(hShadCol, hLitCol, celLit) * hEnvKey;
    hCel += vec3(0.14, 0.055, 0.046) * termBand * hLineMask * (1.0 - hBlueEye) * (1.0 - hSclera) * hEnvKey;
    // Porcelain sclera cleanliness
    vec3 hScleraCol = vec3(0.95, 0.97, 1.0) * (0.90 + 0.14 * celLit) * hEnvKey;
    hCel = mix(hCel, hScleraCol, hSclera * 0.72);
    // Glowing crystalline azure Six Eyes (shimmers cleanly through cobalt sunglasses!)
    vec3 hEyeCore = mix(diffuseColor.rgb * vec3(0.82, 1.18, 1.48), vec3(0.32, 0.86, 1.0), 0.42);
    vec3 hEyeCol = hEyeCore * (1.28 + 0.48 * uHeroCombatGlow + 0.34 * uHeroFormMix);
    hCel = mix(hCel, hEyeCol, hBlueEye);
    float hCheekRim = smoothstep(0.24, 0.68, hFres4) * hSunGate * hLineMask;
    hCel += mix(vec3(0.95, 0.98, 1.0), hRimTint, 0.36 + 0.30 * uHeroCombatGlow) * hCheekRim * (0.22 * uHeroRimBoost);
    outgoingLight = mix(outgoingLight, hCel, 0.85);
  `,
  young_gojo_clothes: `
    // Young Gojo Jujutsu High rich midnight-indigo 2-tone cel uniform + gleaming brass jacket button (r>0.35, r-b in 0.03..0.10)
    float isGoldBtn = smoothstep(0.35, 0.50, diffuseColor.r) * smoothstep(0.03, 0.10, diffuseColor.r - diffuseColor.b);
    vec3 clDark = vec3(0.009, 0.015, 0.038) + diffuseColor.rgb * vec3(0.34, 0.44, 0.74);
    vec3 clLit  = vec3(0.024, 0.040, 0.092) + diffuseColor.rgb * vec3(0.68, 0.82, 1.16);
    vec3 clCol  = mix(clDark, clLit, celLit) * hEnvKey + vec3(0.018, 0.034, 0.072) * termBand;
    float clSpec = hNdh4 * celLit * 0.14;
    clCol += vec3(0.24, 0.36, 0.62) * clSpec;
    clCol += hRimTint * hRimEdge * (0.34 * uHeroRimBoost);
    vec3 btnCol = vec3(0.98, 0.80, 0.30) * (0.76 + 0.42 * celLit) * hEnvKey + vec3(1.0, 0.96, 0.78) * (hNdh4 * 0.72 + hNdh2 * 0.18);
    outgoingLight = mix(outgoingLight, mix(clCol, btnCol, isGoldBtn), 0.88);
  `,
  goku_hair: `
    // Son Goku DBSZ dark spiky hair lift + crisp Dragon Ball 2-band cel specular + live Super Saiyan Gold / Kaio-Ken Crimson!
    vec3 baseLift = diffuseColor.rgb * 1.65 + vec3(0.028, 0.034, 0.054);
    vec3 darkShad = baseLift * vec3(0.56, 0.62, 0.82);
    vec3 darkLit  = baseLift * vec3(1.18, 1.24, 1.42) + vec3(0.026, 0.034, 0.056);
    vec3 hairCol  = mix(darkShad, darkLit, celLit) * hEnvKey;
    // Bold Dragon Ball Sparking! ZERO sharp anime cel specular strips on every spiky lock!
    float dbSpecBand = smoothstep(0.30, 0.52, hNdh4) * (0.35 + 0.65 * celLit);
    float dbCrown = (1.0 - clamp(abs(hNdu - 0.52) * 2.8, 0.0, 1.0));
    float dbCrown2 = dbCrown * dbCrown;
    hairCol += vec3(0.24, 0.30, 0.44) * (dbSpecBand * 0.68 + dbCrown2 * hNdh2 * 0.42);

    // Super Saiyan Gold (uHeroFormTint ~ gold, uHeroFormMix -> 1.0) OR Kaio-Ken Crimson flare (uHeroFormTint ~ crimson, uHeroFormMix -> 0.55)
    vec3 formShad = uHeroFormTint * vec3(0.62, 0.46, 0.18) + vec3(0.08, 0.04, 0.01);
    vec3 formLit  = uHeroFormTint * vec3(1.16, 1.08, 0.92) + vec3(0.14, 0.10, 0.02);
    vec3 formHair = mix(formShad, formLit, celLit);
    formHair += mix(vec3(1.0, 0.98, 0.84), uHeroFormTint, 0.25) * (dbSpecBand * 0.72 + dbCrown2 * 0.45);
    hairCol = mix(hairCol, formHair, clamp(uHeroFormMix, 0.0, 1.0));

    hairCol += hRimTint * hRimEdge * (0.44 * uHeroRimBoost);
    outgoingLight = mix(outgoingLight, hairCol, 0.90);
  `,
  goku_skin: `
    // Son Goku DBSZ athletic warm anime cel skin -> sunset terracotta shadow + muscle specular + Ki rim
    float hLineMask = smoothstep(0.055, 0.15, hAlbLuma);
    vec3 skLit  = diffuseColor.rgb * vec3(1.07, 1.01, 0.95) + vec3(0.016, 0.010, 0.006) * hLineMask;
    vec3 skShad = diffuseColor.rgb * mix(vec3(0.76, 0.53, 0.48), vec3(0.88, 0.66, 0.58), celDeep);
    vec3 skCol  = mix(skShad, skLit, celLit) * hEnvKey;
    skCol += vec3(0.15, 0.062, 0.038) * termBand * hLineMask * hEnvKey;
    float muscSpec = hNdh4 * hNdh2 * smoothstep(0.16, 0.74, hNdu) * celLit * hLineMask;
    skCol += vec3(0.22, 0.16, 0.12) * muscSpec;
    skCol += hRimTint * hRimEdge * (0.34 * uHeroRimBoost);
    outgoingLight = mix(outgoingLight, skCol, 0.86);
  `,
  goku_cloth: `
    // Son Goku DBSZ vibrant Turtle School Orange Gi & Cobalt-Blue belt/boots with punchy 2-step DBZ cel contrast
    vec3 clLit  = diffuseColor.rgb * vec3(1.10, 1.05, 1.01) + vec3(0.018, 0.012, 0.008);
    vec3 clShad = diffuseColor.rgb * mix(vec3(0.60, 0.42, 0.48), vec3(0.74, 0.56, 0.60), celDeep);
    vec3 clCol  = mix(clShad, clLit, celLit) * hEnvKey;
    clCol += vec3(0.11, 0.048, 0.025) * termBand * hEnvKey;
    clCol += hRimTint * hRimEdge * (0.34 * uHeroRimBoost);
    outgoingLight = mix(outgoingLight, clCol, 0.86);
  `,
  goku_eyes: `
    // Son Goku crisp anime eyes with subtle emerald-teal Super Saiyan iris shift
    vec3 eyeCol = diffuseColor.rgb * (0.94 + 0.12 * celLit) * hEnvKey;
    float ssjEye = smoothstep(0.65, 0.98, uHeroFormMix) * smoothstep(0.04, 0.22, 1.0 - hAlbLuma);
    eyeCol = mix(eyeCol, vec3(0.16, 0.92, 0.76) * (1.1 + 0.35 * uHeroCombatGlow), ssjEye * 0.42);
    outgoingLight = mix(outgoingLight, eyeCol, 0.82);
  `,
};

function resolveMappaCelMode(entryId, prof, mat) {
  if (prof === 'shanks') return 'shanks_default';
  const ud = mat && mat.userData ? mat.userData : {};
  const mName = String((mat && mat.name) || '').toLowerCase();
  if (prof === 'young_gojo' || entryId === 'young-gojo-glb') {
    if (ud._youngGojoHair || mName.includes('hair')) return 'young_gojo_hair';
    if (ud._youngGojoSkin || mName.includes('base')) return 'young_gojo_skin';
    return 'young_gojo_clothes';
  }
  if (prof === 'goku' || entryId === 'goku-glb') {
    if (ud._gokuHairMat || mName.includes('5_hair') || mName.includes('hair')) return 'goku_hair';
    if (ud._gokuEyesMat || mName.includes('5_eyes') || mName.includes('eyes')) return 'goku_eyes';
    if (ud._gokuSkinMat || mName.includes('5_face') || mName.includes('5_skin') || mName.includes('5_hands')) return 'goku_skin';
    return 'goku_cloth';
  }
  if (entryId === 'gojo-shinjuku-glb') {
    if (ud._gojoSixEyesIris || mName.includes('material__75')) return 'gojo_six_eyes';
    if (ud._gojoSixEyesSclera || mName.includes('material__88')) return 'gojo_sclera';
    if (ud._gojoHairMat || mName.includes('material__36')) return 'gojo_hair';
    if (ud._gojoSkinMat || mName.includes('material__101')) return 'gojo_skin';
    return 'gojo_shinjuku_body';
  }
  if (entryId === 'gojo-glb') {
    if (ud._gojoHairMat || mName === 'mat0.002') return 'gojo_f1_hair';
    if (ud._gojoF1FaceMat || mName === 'mat0.003') return 'gojo_f1_face';
    if (ud._gojoF1CoatMat || mName === 'mat0.001') return 'gojo_f1_coat';
    return 'gojo_f1_pants';
  }
  if (entryId === 'sukuna-glb') {
    return 'sukuna_f1_all';
  }
  if (entryId === 'sukuna-form2-glb') {
    if (ud._sukunaKimonoMat || mName.includes('_clothesa')) return 'sukuna_f2_kimono';
    if (ud._sukunaScarfMat || mName.includes('_clothesb')) return 'sukuna_f2_scarf';
    if (ud._sukunaObiMat || mName.includes('_clothesc')) return 'sukuna_f2_obi';
    if (ud._sukunaHairMat || mName.includes('_hair')) return 'sukuna_f2_hair';
    if (ud._sukunaIrisMat || mName.endsWith('_iris')) return 'sukuna_f2_iris';
    if (ud._sukunaEyesMat || mName.includes('_eyes')) return 'sukuna_f2_eyes';
    if (ud._sukunaTattooMat || mName.includes('_face') || mName.includes('_skin') || mName.includes('_leg')) return 'sukuna_f2_skin';
    return 'sukuna_f2_obi';
  }
  return 'shanks_default';
}

function isShanksHiddenDuplicateMesh(mesh, shanksCtrl) {
  if (!mesh || !shanksCtrl) return false;
  if (shanksCtrl.parts) {
    const pt = shanksCtrl.parts;
    if (mesh === pt.faceAttack || mesh === pt.faceDamage || mesh === pt.handOpen || mesh === pt.weapon03) {
      return true;
    }
  }
  const nm = String(mesh.name || '').toLowerCase();
  if (nm === 'object_8' || nm === 'object_9' || nm === 'object_15' || nm === 'object_18') return true;
  if (nm.includes('face_attack') || nm.includes('face_damage') || nm.includes('r_hand_open') || nm.includes('weapon_03')) {
    return true;
  }
  return false;
}

/**
 * Enhance Gojo Satoru (F1 & Shinjuku F2), Ryomen Sukuna (F1 & Heian Form F2), and Yonko Shanks visuals:
 *  1) MAPPA JJK 3-Band Anime Cel + Subsurface Terminator + Per-Surface Bespoke Color Grading
 *     (`anime_hero_cel_v6`, pure multiplication, 0 pow(), anisotropy=8)
 *  2) Distance-Compensated Tinted Inverted-Hull Anime Line-Art (`anime_ink_outline_v2`,
 *     dedicated periwinkle-slate ink for Gojo silver hair, razor-thin in Studio close-ups!)
 *  3) Lightweight Bone-Anchored 3D JJK Accents (Gojo Infinity diamond motes + Six Eyes glints +
 *     Infinity Ring; Sukuna rising crimson cursed embers + 4-eye crimson glints; Shanks Haki Blade Aura)
 *
 * @param {any} THREE
 * @param {object} avatar
 * @param {'gojo'|'sukuna'|'shanks'} [profile]
 */
export function enhanceAnimeHeroVisuals(THREE, avatar, profile) {
  if (!THREE || !avatar || !avatar.root) return null;
  const prof = String(profile || (avatar.entry && avatar.entry.skillProfile) || '').toLowerCase();
  const cfg = ANIME_HERO_VISUAL_PROFILES[prof];
  if (!cfg) return null;

  if (avatar._animeVisuals && !avatar._animeVisuals.disposed) {
    return avatar._animeVisuals;
  }

  ensureScratch(THREE);
  avatar.root.updateMatrixWorld(true);

  const hostModel = avatar.model || avatar.root;
  const shanksCtrl = avatar.shanks || null;
  const entryId = String((avatar.entry && avatar.entry.id) || '').toLowerCase();
  const isYoungGojo = prof === 'young_gojo' || entryId === 'young-gojo-glb';
  const sourceMeshes = [];
  let localMinY = Infinity;
  let localMaxY = -Infinity;

  hostModel.traverse((obj) => {
    if (!obj || !obj.isMesh || !obj.geometry) return;
    if (obj.userData && (obj.userData.isAnimeOutline || obj.userData.isAnimeAccent)) return;
    sourceMeshes.push(obj);
    if (!isShanksHiddenDuplicateMesh(obj, shanksCtrl)) {
      if (!obj.geometry.boundingBox && typeof obj.geometry.computeBoundingBox === 'function') {
        try { obj.geometry.computeBoundingBox(); } catch (_e) { /* noop */ }
      }
      if (obj.geometry.boundingBox && !obj.geometry.boundingBox.isEmpty()) {
        // Young Gojo's raw vertex positions are Blender Z-up (Z in [-0.003..+3.069] is vertical height!)
        const bbMinH = isYoungGojo ? obj.geometry.boundingBox.min.z : obj.geometry.boundingBox.min.y;
        const bbMaxH = isYoungGojo ? obj.geometry.boundingBox.max.z : obj.geometry.boundingBox.max.y;
        if (Number.isFinite(bbMinH)) {
          localMinY = Math.min(localMinY, bbMinH);
        }
        if (Number.isFinite(bbMaxH)) {
          localMaxY = Math.max(localMaxY, bbMaxH);
        }
      }
    }
  });

  if (!Number.isFinite(localMinY) || !Number.isFinite(localMaxY) || localMaxY <= localMinY + 1e-4) {
    localMinY = 0;
    localMaxY = finite(avatar.height, 1.86);
  }
  const localSpanY = Math.max(0.2, localMaxY - localMinY);

  const isGojoF1 = entryId === 'gojo-glb';
  const isGojoF2 = !!(avatar.rigifyRig && prof === 'gojo');
  const isSukunaF1 = entryId === 'sukuna-glb';
  const isSukunaF2 = entryId === 'sukuna-form2-glb';

  // Shared per-hero shader uniforms (mutated in-place, ZERO per-frame allocations)
  const heroUniforms = {
    uHeroRimColor: {
      value: isGojoF1
        ? new THREE.Color().setRGB(0.24, 0.80, 1.0)
        : new THREE.Color().setRGB(cfg.rimColor[0], cfg.rimColor[1], cfg.rimColor[2]),
    },
    uHeroRimGold: { value: new THREE.Color().setRGB(cfg.rimGold[0], cfg.rimGold[1], cfg.rimGold[2]) },
    uHeroRimBoost: { value: 1.0 },
    uHeroFabricLift: { value: cfg.fabricLift },
    uHeroCombatGlow: { value: 0.0 },
    uHeroFormTint: { value: new THREE.Color().setRGB(1.0, 0.84, 0.16) },
    uHeroFormMix: { value: 0.0 },
    uHeroMinY: { value: localMinY },
    uHeroSpanY: { value: localSpanY },
  };
  const baseRimColObj = heroUniforms.uHeroRimColor.value.clone();
  const ssjRimColObj = new THREE.Color().setRGB(1.0, 0.86, 0.20);
  const ssjHairEmissiveObj = new THREE.Color(0xffcc22);
  const ssjHairTintObj = new THREE.Color(1.0, 0.86, 0.18);
  const kkRimColObj = new THREE.Color().setRGB(1.0, 0.16, 0.24);
  const kkHairEmissiveObj = new THREE.Color(0xc81828);
  const kkHairTintObj = new THREE.Color(1.0, 0.18, 0.24);
  const honoredRimColObj = new THREE.Color().setRGB(0.62, 0.96, 1.0);
  const honoredTintObj = new THREE.Color(1.0, 0.92, 0.56);
  const gokuHairBaseEmissiveObj = new THREE.Color(0x1e2538);

  // Track hero eye & hair materials for dynamic combat / Black Flash / Super Saiyan / Kaio-Ken pulsing (ZERO GC)
  const dynamicEyeMats = [];
  const gokuHairMats = [];

  // 1) Upgrade unique MeshStandardMaterials with ANGLE-safe MAPPA anime_hero_cel_v6 shader & anisotropy=8
  const seenMats = new Set();
  const ANISO_SLOTS = ['map', 'normalMap', 'roughnessMap', 'metalnessMap', 'emissiveMap', 'aoMap'];
  for (let i = 0; i < sourceMeshes.length; i++) {
    const mObj = sourceMeshes[i];
    const mats = Array.isArray(mObj.material) ? mObj.material : (mObj.material ? [mObj.material] : []);
    for (let j = 0; j < mats.length; j++) {
      const mat = mats[j];
      if (!mat || seenMats.has(mat)) continue;
      seenMats.add(mat);

      for (let s = 0; s < ANISO_SLOTS.length; s++) {
        const tex = mat[ANISO_SLOTS[s]];
        if (tex && typeof tex === 'object') {
          tex.anisotropy = 8;
        }
      }

      if (mat.userData && (mat.userData._gojoSixEyesIris || mat.userData._sukunaEyesMat || mat.userData._gokuEyesMat)) {
        dynamicEyeMats.push(mat);
      }
      if (mat.userData && mat.userData._gokuHairMat) {
        gokuHairMats.push(mat);
      }

      if (mat.isMeshStandardMaterial && !mat.userData?._animeHeroShaderApplied && !mat.userData?._skipAnimeCel && !mat.transparent) {
        if (!mat.userData) mat.userData = {};
        mat.userData._animeHeroShaderApplied = true;
        const surface = heroSurface(entryId, mat);
        const celMode = resolveMappaCelMode(entryId, prof, mat);
        const celBlock = MAPPA_CEL_V6_BLOCKS[celMode] || MAPPA_CEL_V6_BLOCKS.shanks_default;
        mat.customProgramCacheKey = () => `anime_hero_cel_v6_${celMode}_${surface || 'std'}_${prof}`;
        mat.onBeforeCompile = (shader) => {
          shader.uniforms.uHeroRimColor = heroUniforms.uHeroRimColor;
          shader.uniforms.uHeroRimGold = heroUniforms.uHeroRimGold;
          shader.uniforms.uHeroRimBoost = heroUniforms.uHeroRimBoost;
          shader.uniforms.uHeroFabricLift = heroUniforms.uHeroFabricLift;
          shader.uniforms.uHeroCombatGlow = heroUniforms.uHeroCombatGlow;
          shader.uniforms.uHeroFormTint = heroUniforms.uHeroFormTint;
          shader.uniforms.uHeroFormMix = heroUniforms.uHeroFormMix;
          shader.uniforms.uHeroMinY = heroUniforms.uHeroMinY;
          shader.uniforms.uHeroSpanY = heroUniforms.uHeroSpanY;

          shader.vertexShader = shader.vertexShader
            .replace(
              '#include <common>',
              `#include <common>
uniform float uHeroMinY;
uniform float uHeroSpanY;
varying vec3 vHeroRest;
varying float vHeroYNorm;
varying vec3 vHeroUpV;
varying vec3 vHeroSunV;`
            )
            .replace(
              '#include <project_vertex>',
              `vHeroRest = position;
vHeroYNorm = clamp((${prof === 'shanks' ? 'transformed.y' : (isYoungGojo ? 'position.z' : 'position.y')} - uHeroMinY) / max(0.001, uHeroSpanY), 0.0, 1.0);
vec3 heroUpRaw = (viewMatrix * vec4(0.0, 1.0, 0.0, 0.0)).xyz;
float heroUpLen = length(heroUpRaw);
vHeroUpV = heroUpLen > 0.0001 ? (heroUpRaw / heroUpLen) : vec3(0.0, 1.0, 0.0);
vec3 heroSunRaw = (viewMatrix * vec4(0.38, 0.74, 0.56, 0.0)).xyz;
float heroSunLen = length(heroSunRaw);
vHeroSunV = heroSunLen > 0.0001 ? (heroSunRaw / heroSunLen) : vec3(0.38, 0.74, 0.56);
#include <project_vertex>`
            );

          shader.fragmentShader = shader.fragmentShader
            .replace(
              '#include <common>',
              `#include <common>
uniform vec3 uHeroRimColor;
uniform vec3 uHeroRimGold;
uniform float uHeroRimBoost;
uniform float uHeroFabricLift;
uniform float uHeroCombatGlow;
uniform vec3 uHeroFormTint;
uniform float uHeroFormMix;
varying vec3 vHeroRest;
varying float vHeroYNorm;
varying vec3 vHeroUpV;
varying vec3 vHeroSunV;`
            )
            .replace(
              '#include <opaque_fragment>',
              `{
  vec3 hN = normalize(normal);
  vec3 hV = normalize(vViewPosition);
  vec3 hUp = normalize(vHeroUpV);
  vec3 hSun = normalize(vHeroSunV);
  float hNdv = clamp(abs(dot(hN, hV)), 0.0, 1.0);
  float hFres = 1.0 - hNdv;
  float hFres2 = hFres * hFres;
  float hFres4 = hFres2 * hFres2;
  float hNds = dot(hN, hSun);
  float hNdu = dot(hN, hUp);
  vec3 hHalf = normalize(hV + hSun);
  float hNdh = clamp(dot(hN, hHalf), 0.0, 1.0);
  float hNdh2 = hNdh * hNdh;
  float hNdh4 = hNdh2 * hNdh2;
  float hAlbLuma = dot(diffuseColor.rgb, vec3(0.299, 0.587, 0.114));
  float hOutLuma = dot(outgoingLight, vec3(0.299, 0.587, 0.114));
  float celLit = smoothstep(-0.08, 0.22, hNds);
  float celDeep = smoothstep(-0.46, -0.08, hNds);
  float termBand = smoothstep(-0.14, 0.04, hNds) * (1.0 - smoothstep(0.04, 0.26, hNds));
  float hSunGate = smoothstep(-0.22, 0.58, hNds) * 0.65 + 0.35;
  float hRimEdge = smoothstep(0.20, 0.64, hFres4) * hSunGate;
  vec3 hRimTint = mix(uHeroRimColor, uHeroRimGold, smoothstep(0.50, 0.94, hNdu) * 0.38);
  float hSceneGain = clamp(hOutLuma / max(0.04, hAlbLuma), 0.52, 1.24);
  float hEnvKey = mix(0.92, hSceneGain, 0.30);
  ${celBlock}
}
#include <opaque_fragment>`
            );
        };
        mat.needsUpdate = true;
      }
    }
  }

  // 2) Refined Distance-Compensated Tinted Anime Line-Art (`anime_ink_outline_v2`, BackSide, depthWrite:false)
  const ownedGeos = [];
  const ownedMats = [];
  const outlineMeshes = [];
  const outlinePairs = [];
  const accentMeshes = [];

  let refWorldScale = 1.0;
  for (let i = 0; i < sourceMeshes.length; i++) {
    const sm = sourceMeshes[i];
    if (isShanksHiddenDuplicateMesh(sm, shanksCtrl)) continue;
    sm.getWorldScale(_sVecA);
    const avg = (Math.abs(_sVecA.x) + Math.abs(_sVecA.y) + Math.abs(_sVecA.z)) / 3;
    if (Number.isFinite(avg) && avg > 1e-4) {
      refWorldScale = avg;
      break;
    }
  }
  const inkWidth = prof === 'shanks' ? cfg.outlineWidth : (isSukunaF2 ? 0.0021 : (isGojoF2 ? 0.0023 : 0.0024));
  const outlineUniforms = {
    uOutlineWidth: { value: clamp(inkWidth / refWorldScale, 0.0005, 0.06) },
  };

  const makeOutlineMaterial = (variantTag, hexColor, widthScale) => {
    const mat = new THREE.MeshBasicMaterial({
      name: `anime_ink_outline_${prof}_${variantTag}`,
      color: hexColor,
      side: THREE.BackSide,
      depthWrite: false,
      transparent: false,
    });
    mat.customProgramCacheKey = () => `anime_ink_outline_v2_${prof}_${variantTag}_${entryId}`;
    mat.onBeforeCompile = (shader) => {
      shader.uniforms.uOutlineWidth = outlineUniforms.uOutlineWidth;
      shader.vertexShader = shader.vertexShader
        .replace(
          '#include <common>',
          `#include <common>
uniform float uOutlineWidth;`
        )
        .replace(
          '#include <project_vertex>',
          `vec4 olMvPre = modelViewMatrix * vec4(transformed, 1.0);
float olViewDist = max(0.35, -olMvPre.z);
float olDistScale = clamp(olViewDist * 0.16, 0.55, 1.35);
#ifdef USE_SKINNING
  float olNLen = length(objectNormal);
  float olHeadTaper = ${prof === 'shanks' ? '1.0' : (isYoungGojo ? '1.0 - 0.68 * smoothstep(2.68, 2.86, position.z)' : '1.0 - 0.56 * smoothstep(1.50, 1.66, position.y)')};
  float olHandTaper = ${isYoungGojo ? '(1.0 - 0.72 * smoothstep(0.92, 1.08, abs(position.x)))' : (isSukunaF2 ? '(1.0 - smoothstep(0.48, 0.58, abs(position.x)))' : '1.0')};
  float olInk = olHeadTaper * olHandTaper;
  if (olNLen > 0.0001) transformed += (objectNormal / olNLen) * (uOutlineWidth * ${widthScale.toFixed(3)}) * olInk * olDistScale;
#else
  float olNLen = length(normal);
  if (olNLen > 0.0001) transformed += (normal / olNLen) * (uOutlineWidth * ${widthScale.toFixed(3)}) * olDistScale;
#endif
#include <project_vertex>`
        );
      if (prof !== 'shanks') {
        // At gameplay distances the subpixel hull can leave isolated black
        // samples on pale cloth. Tint these strokes and bias the hull behind
        // the front surface. Keep close-up and orthographic ink unchanged.
        const pale = variantTag === 'hair' ? '1.0' : (isGojoF2
          ? '1.0 - smoothstep(1.015, 1.095, position.y)' : '0.0');
        const headInkFadeExpr = isYoungGojo
          ? 'smoothstep(2.55, 2.78, position.z)'
          : 'smoothstep(1.46, 1.60, position.y)';
        shader.vertexShader = 'varying float vHeroInkFade;\n' + shader.vertexShader.replace(
          '#include <project_vertex>',
          `#include <project_vertex>
float olDistance = projectionMatrix[2][3] < 0.0 ? olViewDist / projectionMatrix[1][1] : 0.0;
float olFar = smoothstep(1.0, 2.85, olDistance);
vHeroInkFade = olFar * max(${pale}, ${headInkFadeExpr});
gl_Position.z += 0.000009 * olFar * gl_Position.w;`
        );
        shader.fragmentShader = 'varying float vHeroInkFade;\n' + shader.fragmentShader.replace(
          '#include <opaque_fragment>',
          `outgoingLight = mix(outgoingLight, vec3(0.13, 0.16, 0.225), vHeroInkFade);
#include <opaque_fragment>`
        );
      }
    };
    ownedMats.push(mat);
    return mat;
  };

  const outlineMat = makeOutlineMaterial('body', cfg.outlineHex, 1.0);
  // Dedicated soft periwinkle-slate line-art for Gojo's silver-white hair (zero harsh black stripes!)
  const gojoHairOutlineMat = (prof === 'gojo' || prof === 'young_gojo')
    ? makeOutlineMaterial('hair', cfg.hairOutlineHex, 0.86)
    : outlineMat;

  for (let i = 0; i < sourceMeshes.length; i++) {
    const src = sourceMeshes[i];
    // Skip hidden duplicate Shanks faces/hands/weapon03, orbs, lashes, decals, toonlines, BLEND & pre-outlined meshes
    if (isShanksHiddenDuplicateMesh(src, shanksCtrl) || src.visible === false) continue;
    if (src.userData && (src.userData.isGojoOrb || src.userData._skipAnimeOutline)) continue;
    if (!src.parent) continue;
    const srcMats = Array.isArray(src.material) ? src.material : (src.material ? [src.material] : []);
    let skipOl = srcMats.length === 0;
    let isGojoHairMesh = false;
    for (let mi = 0; mi < srcMats.length; mi++) {
      const sm = srcMats[mi];
      if (!sm) continue;
      const smName = String(sm.name || '').toLowerCase();
      if (sm.userData?._gojoHairMat || smName === 'mat0.002' || smName.includes('material__36')) {
        isGojoHairMesh = true;
      }
      if (
        sm.transparent ||
        sm.userData?._sukunaKimonoMat ||
        (sm.userData && sm.userData._skipAnimeOutline) ||
        /(gojolashes|lashes|_outline|decaydecal|_decal|toonline)/i.test(smName)
      ) {
        skipOl = true;
        break;
      }
    }
    if (skipOl) continue;

    const chosenOutlineMat = ((prof === 'gojo' || prof === 'young_gojo') && isGojoHairMesh) ? gojoHairOutlineMat : outlineMat;
    let olMesh = null;
    if (src.isSkinnedMesh && src.skeleton) {
      olMesh = new THREE.SkinnedMesh(src.geometry, chosenOutlineMat);
      olMesh.bind(src.skeleton, src.bindMatrix);
    } else {
      olMesh = new THREE.Mesh(src.geometry, chosenOutlineMat);
    }
    if (src.morphTargetInfluences) olMesh.morphTargetInfluences = src.morphTargetInfluences;
    olMesh.name = `${src.name || 'mesh'}_ink_outline`;
    olMesh.position.copy(src.position);
    olMesh.quaternion.copy(src.quaternion);
    olMesh.scale.copy(src.scale);
    olMesh.castShadow = false;
    olMesh.receiveShadow = false;
    olMesh.frustumCulled = false;
    olMesh.renderOrder = 0;
    olMesh.userData = { isAnimeOutline: true };
    src.parent.add(olMesh);
    outlineMeshes.push(olMesh);
    outlinePairs.push({ src, ol: olMesh });
  }

  // 3) Refined Bone-Anchored 3D JJK & Yonko Detail Accents (lightweight, zero clutter, clean dispose())
  const accentGroups = [];
  let eyeGlintMat = null;
  let eyeGlintGroup = null;
  let blindfoldAuraMat = null;
  let blindfoldAuraMesh = null;
  let infinityRingMat = null;
  let infinityRingMesh = null;
  let hakiBladeMat = null;
  let hakiBladeGroup = null;
  let auraMoteMat = null;
  const auraMotes = [];

  if (prof === 'gojo') {
    const headAnchor = (avatar.rigifyRig && avatar.rigifyRig.headMount)
      || (avatar.autoRig && avatar.autoRig.boneMap && avatar.autoRig.boneMap.head)
      || (avatar.hb && avatar.hb.head)
      || avatar.root;
    const chestAnchor = (avatar.rigifyRig && avatar.rigifyRig.chestMount)
      || (avatar.autoRig && avatar.autoRig.boneMap && avatar.autoRig.boneMap.chest)
      || (avatar.hb && avatar.hb.chest)
      || avatar.root;
    const handLAnchor = (avatar.rigifyRig && avatar.rigifyRig.leftHandTip)
      || (avatar.autoRig && avatar.autoRig.boneMap && avatar.autoRig.boneMap.handL)
      || chestAnchor;
    const handRAnchor = (avatar.rigifyRig && avatar.rigifyRig.rightHandTip)
      || (avatar.autoRig && avatar.autoRig.boneMap && avatar.autoRig.boneMap.handR)
      || chestAnchor;

    // Twin Six Eyes cyan diamond lens glints (delicate at rest on F2 so crystal iris shines; strong battle flare!)
    eyeGlintGroup = new THREE.Group();
    eyeGlintGroup.name = 'gojo_six_eyes_glints';
    eyeGlintGroup.userData = { isAnimeAccent: true };
    const glintGeo = new THREE.PlaneGeometry(isGojoF2 ? 0.026 : 0.038, isGojoF2 ? 0.014 : 0.021);
    ownedGeos.push(glintGeo);
    eyeGlintMat = new THREE.ShaderMaterial({
      name: 'gojo_six_eyes_mat',
      vertexShader: HERO_GLINT_VERT,
      fragmentShader: HERO_GLINT_FRAG,
      uniforms: {
        uColor: { value: new THREE.Color().setRGB(0.24, 0.88, 1.0) },
        uCore: { value: new THREE.Color().setRGB(0.94, 0.99, 1.0) },
        uIntensity: { value: 0.0 },
        uTime: { value: 0 },
      },
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
    });
    ownedMats.push(eyeGlintMat);

    const eyeOffsets = isGojoF2 ? [-0.030, 0.033] : [-0.032, 0.032];
    const eyeY = isGojoF2 ? 0.060 : 0.043;
    const eyeZ = isGojoF2 ? 0.088 : 0.059;
    for (let e = 0; e < 2; e++) {
      const m = new THREE.Mesh(glintGeo, eyeGlintMat);
      m.name = e === 0 ? 'gojo_six_eye_R' : 'gojo_six_eye_L';
      m.position.set(eyeOffsets[e], eyeY, eyeZ);
      m.castShadow = false;
      m.receiveShadow = false;
      m.frustumCulled = false;
      m.renderOrder = 6;
      m.userData = { isAnimeAccent: true };
      eyeGlintGroup.add(m);
      accentMeshes.push(m);
    }

    // Gojo Form 1: luminous cyan Six Eyes aura gleam across blindfold (intensifies in combat/dash/skills!)
    if (isGojoF1) {
      const auraGeo = new THREE.PlaneGeometry(0.118, 0.030);
      ownedGeos.push(auraGeo);
      blindfoldAuraMat = new THREE.ShaderMaterial({
        name: 'gojo_blindfold_shimmer_mat',
        vertexShader: HERO_GLINT_VERT,
        fragmentShader: HERO_GLINT_FRAG,
        uniforms: {
          uColor: { value: new THREE.Color().setRGB(0.22, 0.88, 1.0) },
          uCore: { value: new THREE.Color().setRGB(0.90, 0.99, 1.0) },
          uIntensity: { value: 0.0 },
          uTime: { value: 0 },
        },
        transparent: true,
        depthWrite: false,
        side: THREE.DoubleSide,
        blending: THREE.AdditiveBlending,
      });
      ownedMats.push(blindfoldAuraMat);
      blindfoldAuraMesh = new THREE.Mesh(auraGeo, blindfoldAuraMat);
      blindfoldAuraMesh.name = 'gojo_blindfold_six_eyes_shimmer';
      blindfoldAuraMesh.position.set(0, 0.043, 0.067);
      blindfoldAuraMesh.castShadow = false;
      blindfoldAuraMesh.receiveShadow = false;
      blindfoldAuraMesh.frustumCulled = false;
      blindfoldAuraMesh.visible = false;
      blindfoldAuraMesh.renderOrder = 6;
      blindfoldAuraMesh.userData = { isAnimeAccent: true };
      eyeGlintGroup.add(blindfoldAuraMesh);
      accentMeshes.push(blindfoldAuraMesh);
    }
    eyeGlintGroup.visible = false;
    headAnchor.add(eyeGlintGroup);
    accentGroups.push(eyeGlintGroup);

    // Subtle drifting sapphire-cyan Infinity energy diamond motes around wrists & shoulders (zero clutter!)
    const moteGeo = new THREE.PlaneGeometry(0.034, 0.034);
    ownedGeos.push(moteGeo);
    auraMoteMat = new THREE.ShaderMaterial({
      name: 'gojo_infinity_motes_mat',
      vertexShader: HERO_MOTE_VERT,
      fragmentShader: HERO_MOTE_FRAG,
      uniforms: {
        uColor: { value: new THREE.Color().setRGB(0.26, 0.86, 1.0) },
        uCore: { value: new THREE.Color().setRGB(0.94, 0.99, 1.0) },
        uOpacity: { value: 0.34 },
        uSize: { value: 1.0 },
        uTime: { value: 0 },
      },
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
    });
    ownedMats.push(auraMoteMat);

    const gojoMoteSpecs = [
      { anchor: handRAnchor, name: 'gojo_inf_mote_wrR', bx: 0.0, by: 0.04, bz: 0.02, rx: 0.055, ry: 0.045, rz: 0.045, spd: 1.85, ph: 0.0, rise: false },
      { anchor: handLAnchor, name: 'gojo_inf_mote_wrL', bx: 0.0, by: 0.04, bz: 0.02, rx: 0.055, ry: 0.045, rz: 0.045, spd: 1.65, ph: 2.1, rise: false },
      { anchor: chestAnchor, name: 'gojo_inf_mote_shR', bx: -0.22, by: 0.14, bz: 0.02, rx: 0.045, ry: 0.060, rz: 0.040, spd: 1.35, ph: 4.0, rise: false },
      { anchor: chestAnchor, name: 'gojo_inf_mote_shL', bx:  0.22, by: 0.14, bz: 0.02, rx: 0.045, ry: 0.060, rz: 0.040, spd: 1.45, ph: 5.2, rise: false },
    ];
    for (let mi = 0; mi < gojoMoteSpecs.length; mi++) {
      const sp = gojoMoteSpecs[mi];
      const m = new THREE.Mesh(moteGeo, auraMoteMat);
      m.name = sp.name;
      m.position.set(sp.bx, sp.by, sp.bz);
      m.castShadow = false;
      m.receiveShadow = false;
      m.frustumCulled = false;
      m.renderOrder = 6;
      m.userData = { isAnimeAccent: true };
      sp.anchor.add(m);
      accentGroups.push(m);
      accentMeshes.push(m);
      auraMotes.push({ mesh: m, spec: sp });
    }

    // Thin shimmering Infinity azure ring gently pulsing behind/around Gojo's chest
    const ringGeo = new THREE.PlaneGeometry(0.88, 0.88);
    ownedGeos.push(ringGeo);
    infinityRingMat = new THREE.ShaderMaterial({
      name: 'gojo_infinity_ring_mat',
      vertexShader: HERO_GLINT_VERT,
      fragmentShader: GOJO_RING_FRAG,
      uniforms: {
        uColor: { value: new THREE.Color().setRGB(0.28, 0.88, 1.0) },
        uTime: { value: 0 },
        uOpacity: { value: 0.0 },
      },
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
    });
    ownedMats.push(infinityRingMat);

    infinityRingMesh = new THREE.Mesh(ringGeo, infinityRingMat);
    infinityRingMesh.name = 'gojo_infinity_chest_ring';
    infinityRingMesh.position.set(0, 0.04, -0.18);
    infinityRingMesh.castShadow = false;
    infinityRingMesh.receiveShadow = false;
    infinityRingMesh.frustumCulled = false;
    infinityRingMesh.visible = false;
    infinityRingMesh.renderOrder = 5;
    infinityRingMesh.userData = { isAnimeAccent: true };
    chestAnchor.add(infinityRingMesh);
    accentGroups.push(infinityRingMesh);
    accentMeshes.push(infinityRingMesh);
  } else if (prof === 'sukuna') {
    const headBone = (avatar.autoRig && avatar.autoRig.boneMap && avatar.autoRig.boneMap.head)
      || (avatar.hb && avatar.hb.head)
      || avatar.root;
    const chestBone = (avatar.autoRig && avatar.autoRig.boneMap && avatar.autoRig.boneMap.chest)
      || (avatar.hb && avatar.hb.chest)
      || avatar.root;
    const handLBone = (avatar.autoRig && avatar.autoRig.boneMap && avatar.autoRig.boneMap.handL)
      || chestBone;
    const handRBone = (avatar.autoRig && avatar.autoRig.boneMap && avatar.autoRig.boneMap.handR)
      || chestBone;

    // Precision head-anchored 4-eye crimson battle glints (OFF at idle so ruby cel eyes & tattoos stay razor-sharp; flares in combat/skills!)
    eyeGlintGroup = new THREE.Group();
    eyeGlintGroup.name = 'sukuna_demonic_eyes_glints';
    eyeGlintGroup.userData = { isAnimeAccent: true };
    const glintGeo = new THREE.PlaneGeometry(isSukunaF1 ? 0.022 : 0.019, isSukunaF1 ? 0.011 : 0.010);
    ownedGeos.push(glintGeo);
    eyeGlintMat = new THREE.ShaderMaterial({
      name: 'sukuna_demonic_eyes_mat',
      vertexShader: HERO_GLINT_VERT,
      fragmentShader: HERO_GLINT_FRAG,
      uniforms: {
        uColor: { value: new THREE.Color().setRGB(1.0, 0.08, 0.18) },
        uCore: { value: new THREE.Color().setRGB(1.0, 0.88, 0.72) },
        uIntensity: { value: 0.0 },
        uTime: { value: 0 },
      },
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
    });
    ownedMats.push(eyeGlintMat);

    // Mount in head space: upper main eyes + lower cheek eyes clearly separated & legible on both forms
    for (const side of [-1, 1]) {
      for (const low of [false, true]) {
        const m = new THREE.Mesh(glintGeo, eyeGlintMat);
        m.name = 'sukuna_eye_' + (side < 0 ? 'R' : 'L') + (low ? '_lo' : '_hi');
        if (isSukunaF2) {
          m.position.set(0.001 + side * (low ? 0.052 : 0.036), low ? 0.031 : 0.042, low ? 0.052 : 0.058);
        } else {
          m.position.set(side * (low ? 0.047 : 0.032), low ? 0.030 : 0.044, low ? 0.070 : 0.074);
        }
        m.rotation.y = side * (low ? 0.48 : 0.20);
        m.scale.setScalar(low ? (isSukunaF1 ? 0.62 : 0.48) : 0.92);
        m.frustumCulled = false;
        m.renderOrder = 6;
        m.userData = { isAnimeAccent: true };
        eyeGlintGroup.add(m);
        accentMeshes.push(m);
      }
    }
    eyeGlintGroup.visible = false;
    headBone.add(eyeGlintGroup);
    accentGroups.push(eyeGlintGroup);

    // Subtle rising dark-crimson cursed embers near wrists & shoulders (zero clutter!)
    const emberGeo = new THREE.PlaneGeometry(0.032, 0.032);
    ownedGeos.push(emberGeo);
    auraMoteMat = new THREE.ShaderMaterial({
      name: 'sukuna_cursed_embers_mat',
      vertexShader: HERO_MOTE_VERT,
      fragmentShader: HERO_MOTE_FRAG,
      uniforms: {
        uColor: { value: new THREE.Color().setRGB(0.95, 0.10, 0.22) },
        uCore: { value: new THREE.Color().setRGB(1.0, 0.72, 0.54) },
        uOpacity: { value: 0.36 },
        uSize: { value: 1.0 },
        uTime: { value: 0 },
      },
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
    });
    ownedMats.push(auraMoteMat);

    const sukunaEmberSpecs = [
      { anchor: handRBone, name: 'sukuna_ember_wrR', bx: 0.0, by: 0.02, bz: 0.02, rx: 0.045, ry: 0.11, rz: 0.035, spd: 0.55, ph: 0.00, rise: true },
      { anchor: handLBone, name: 'sukuna_ember_wrL', bx: 0.0, by: 0.02, bz: 0.02, rx: 0.045, ry: 0.11, rz: 0.035, spd: 0.62, ph: 0.48, rise: true },
      { anchor: chestBone, name: 'sukuna_ember_shR', bx: -0.23, by: 0.12, bz: 0.01, rx: 0.040, ry: 0.14, rz: 0.035, spd: 0.46, ph: 0.25, rise: true },
      { anchor: chestBone, name: 'sukuna_ember_shL', bx:  0.23, by: 0.12, bz: 0.01, rx: 0.040, ry: 0.14, rz: 0.035, spd: 0.50, ph: 0.75, rise: true },
    ];
    for (let mi = 0; mi < sukunaEmberSpecs.length; mi++) {
      const sp = sukunaEmberSpecs[mi];
      const m = new THREE.Mesh(emberGeo, auraMoteMat);
      m.name = sp.name;
      m.position.set(sp.bx, sp.by, sp.bz);
      m.castShadow = false;
      m.receiveShadow = false;
      m.frustumCulled = false;
      m.renderOrder = 6;
      m.userData = { isAnimeAccent: true };
      sp.anchor.add(m);
      accentGroups.push(m);
      accentMeshes.push(m);
      auraMotes.push({ mesh: m, spec: sp });
    }
  } else if (prof === 'shanks') {
    const weaponBone = (shanksCtrl && shanksCtrl.weaponBone)
      || (avatar.hb && avatar.hb.rightHand)
      || avatar.root;

    // Crisp Gryphon Conqueror's Haki crimson-black glowing blade edge aura aligned along local +Z
    hakiBladeGroup = new THREE.Group();
    hakiBladeGroup.name = 'shanks_gryphon_haki_aura';
    hakiBladeGroup.position.set(-0.015, 0.0, 0.78);
    hakiBladeGroup.userData = { isAnimeAccent: true };

    const bladeGeo = new THREE.PlaneGeometry(0.165, 1.32, 1, 8);
    // Rotate plane so vUv.y runs along local +Z from guard (z=0.12) to tip (z=1.44)
    bladeGeo.rotateX(HALF_PI);
    ownedGeos.push(bladeGeo);

    hakiBladeMat = new THREE.ShaderMaterial({
      name: 'shanks_gryphon_haki_mat',
      vertexShader: HERO_GLINT_VERT,
      fragmentShader: HAKI_BLADE_FRAG,
      uniforms: {
        uTime: { value: 0 },
        uIntensity: { value: 0.30 },
        uCrimson: { value: new THREE.Color().setRGB(1.0, 0.14, 0.22) },
        uAmber: { value: new THREE.Color().setRGB(1.0, 0.56, 0.22) },
      },
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
    });
    ownedMats.push(hakiBladeMat);

    for (let f = 0; f < 2; f++) {
      const fin = new THREE.Mesh(bladeGeo, hakiBladeMat);
      fin.name = f === 0 ? 'shanks_haki_edge_v' : 'shanks_haki_edge_h';
      fin.rotation.z = f === 0 ? 0 : HALF_PI;
      fin.castShadow = false;
      fin.receiveShadow = false;
      fin.frustumCulled = false;
      fin.renderOrder = 6;
      fin.userData = { isAnimeAccent: true };
      hakiBladeGroup.add(fin);
      accentMeshes.push(fin);
    }
    weaponBone.add(hakiBladeGroup);
    accentGroups.push(hakiBladeGroup);
  } else if (prof === 'young_gojo') {
    const chestAnchor = (avatar.youngGojoRig && avatar.youngGojoRig.chestMount)
      || (avatar.hb && avatar.hb.chest)
      || avatar.root;
    const handLAnchor = (avatar.youngGojoRig && avatar.youngGojoRig.leftHandTip)
      || (avatar.hb && avatar.hb.leftHand)
      || chestAnchor;
    const handRAnchor = (avatar.youngGojoRig && avatar.youngGojoRig.rightHandTip)
      || (avatar.hb && avatar.hb.rightHand)
      || chestAnchor;

    // Heavenly cyan-gold orbiting Infinity diamond motes around wrists & shoulders
    const moteGeo = new THREE.PlaneGeometry(0.034, 0.034);
    ownedGeos.push(moteGeo);
    auraMoteMat = new THREE.ShaderMaterial({
      name: 'young_gojo_infinity_motes_mat',
      vertexShader: HERO_MOTE_VERT,
      fragmentShader: HERO_MOTE_FRAG,
      uniforms: {
        uColor: { value: new THREE.Color().setRGB(0.36, 0.90, 1.0) },
        uCore: { value: new THREE.Color().setRGB(1.0, 0.96, 0.78) },
        uOpacity: { value: 0.34 },
        uSize: { value: 1.0 },
        uTime: { value: 0 },
      },
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
    });
    ownedMats.push(auraMoteMat);

    const ygMoteSpecs = [
      { anchor: handRAnchor, name: 'ygojo_inf_mote_wrR', bx: 0.0, by: 0.04, bz: 0.02, rx: 0.055, ry: 0.045, rz: 0.045, spd: 1.9, ph: 0.0, rise: false },
      { anchor: handLAnchor, name: 'ygojo_inf_mote_wrL', bx: 0.0, by: 0.04, bz: 0.02, rx: 0.055, ry: 0.045, rz: 0.045, spd: 1.7, ph: 2.2, rise: false },
      { anchor: chestAnchor, name: 'ygojo_inf_mote_shR', bx: -0.22, by: 0.14, bz: 0.02, rx: 0.048, ry: 0.062, rz: 0.042, spd: 1.4, ph: 4.1, rise: false },
      { anchor: chestAnchor, name: 'ygojo_inf_mote_shL', bx:  0.22, by: 0.14, bz: 0.02, rx: 0.048, ry: 0.062, rz: 0.042, spd: 1.5, ph: 5.4, rise: false },
    ];
    for (let mi = 0; mi < ygMoteSpecs.length; mi++) {
      const sp = ygMoteSpecs[mi];
      const m = new THREE.Mesh(moteGeo, auraMoteMat);
      m.name = sp.name;
      m.position.set(sp.bx, sp.by, sp.bz);
      m.castShadow = false;
      m.receiveShadow = false;
      m.frustumCulled = false;
      m.renderOrder = 6;
      m.userData = { isAnimeAccent: true };
      sp.anchor.add(m);
      accentGroups.push(m);
      accentMeshes.push(m);
      auraMotes.push({ mesh: m, spec: sp });
    }

    const ringGeo = new THREE.PlaneGeometry(0.90, 0.90);
    ownedGeos.push(ringGeo);
    infinityRingMat = new THREE.ShaderMaterial({
      name: 'young_gojo_honored_ring_mat',
      vertexShader: HERO_GLINT_VERT,
      fragmentShader: GOJO_RING_FRAG,
      uniforms: {
        uColor: { value: new THREE.Color().setRGB(0.42, 0.92, 1.0) },
        uTime: { value: 0 },
        uOpacity: { value: 0.0 },
      },
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
    });
    ownedMats.push(infinityRingMat);

    infinityRingMesh = new THREE.Mesh(ringGeo, infinityRingMat);
    infinityRingMesh.name = 'young_gojo_infinity_ring';
    infinityRingMesh.position.set(0, 0.06, -0.18);
    infinityRingMesh.castShadow = false;
    infinityRingMesh.receiveShadow = false;
    infinityRingMesh.frustumCulled = false;
    infinityRingMesh.visible = false;
    infinityRingMesh.renderOrder = 5;
    infinityRingMesh.userData = { isAnimeAccent: true };
    chestAnchor.add(infinityRingMesh);
    accentGroups.push(infinityRingMesh);
    accentMeshes.push(infinityRingMesh);
  } else if (prof === 'goku') {
    const chestAnchor = (avatar.gokuRig && avatar.gokuRig.chestMount)
      || (avatar.hb && avatar.hb.chest)
      || avatar.root;
    const handLAnchor = (avatar.gokuRig && avatar.gokuRig.leftHandTip)
      || (avatar.hb && avatar.hb.leftHand)
      || chestAnchor;
    const handRAnchor = (avatar.gokuRig && avatar.gokuRig.rightHandTip)
      || (avatar.hb && avatar.hb.rightHand)
      || chestAnchor;

    // Rising Dragon Ball golden-orange Ki energy sparks (flare radiant gold in SSJ, crimson in Kaio-Ken!)
    const kiGeo = new THREE.PlaneGeometry(0.036, 0.036);
    ownedGeos.push(kiGeo);
    auraMoteMat = new THREE.ShaderMaterial({
      name: 'goku_ki_sparks_mat',
      vertexShader: HERO_MOTE_VERT,
      fragmentShader: HERO_MOTE_FRAG,
      uniforms: {
        uColor: { value: new THREE.Color().setRGB(1.0, 0.64, 0.16) },
        uCore: { value: new THREE.Color().setRGB(1.0, 0.96, 0.72) },
        uOpacity: { value: 0.34 },
        uSize: { value: 1.0 },
        uTime: { value: 0 },
      },
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
    });
    ownedMats.push(auraMoteMat);

    const gokuMoteSpecs = [
      { anchor: handRAnchor, name: 'goku_ki_wrR', bx: 0.0, by: 0.02, bz: 0.02, rx: 0.052, ry: 0.13, rz: 0.042, spd: 0.72, ph: 0.00, rise: true },
      { anchor: handLAnchor, name: 'goku_ki_wrL', bx: 0.0, by: 0.02, bz: 0.02, rx: 0.052, ry: 0.13, rz: 0.042, spd: 0.78, ph: 0.45, rise: true },
      { anchor: chestAnchor, name: 'goku_ki_shR', bx: -0.24, by: 0.10, bz: 0.02, rx: 0.048, ry: 0.18, rz: 0.042, spd: 0.62, ph: 0.22, rise: true },
      { anchor: chestAnchor, name: 'goku_ki_shL', bx:  0.24, by: 0.10, bz: 0.02, rx: 0.048, ry: 0.18, rz: 0.042, spd: 0.66, ph: 0.74, rise: true },
    ];
    for (let mi = 0; mi < gokuMoteSpecs.length; mi++) {
      const sp = gokuMoteSpecs[mi];
      const m = new THREE.Mesh(kiGeo, auraMoteMat);
      m.name = sp.name;
      m.position.set(sp.bx, sp.by, sp.bz);
      m.castShadow = false;
      m.receiveShadow = false;
      m.frustumCulled = false;
      m.renderOrder = 6;
      m.userData = { isAnimeAccent: true };
      sp.anchor.add(m);
      accentGroups.push(m);
      accentMeshes.push(m);
      auraMotes.push({ mesh: m, spec: sp });
    }
  }

  let rimBoostCur = 1.0;
  let combatGlowCur = 0.0;
  let formMixCur = 0.0;
  let ssjBlendCur = 0.0;
  let kkBlendCur = 0.0;
  let eyeFlareCur = 0.0;
  let blindfoldAuraCur = 0.0;
  let ringAlphaCur = 0.0;
  let hakiFlareCur = 0.28;
  let moteAlphaCur = 0.34;

  const visualsHandle = {
    profile: prof,
    shaderVersion: 'anime_hero_cel_v6',
    disposed: false,
    heroUniforms,
    outlineMeshes,
    accentGroup: accentGroups[0] || null,
    accentGroups,
    accentMeshes,
    update(dt, t, state) {
      if (visualsHandle.disposed) return;
      const safeDt = (Number.isFinite(dt) && dt > 0) ? Math.min(dt, 0.05) : 0;
      const safeT = finite(t, 0);
      const st = state || {};
      const heroActive = !!st.heroActive;
      const inCombat = !!st.inCombat;
      const levitating = !!st.levitating;
      const isDomain = !!st.isDomain;
      const previewReady = !!st.previewReady;
      const punchFlare = clamp(finite(st.punchFlare, 0), 0, 1);
      const blackFlash = !!st.blackFlash;
      const gokuMode = st.gokuMode === 'ssj' || st.gokuMode === 'kaioken' ? st.gokuMode : null;
      const honoredOne = !!st.honoredOne;
      avatar.autoRig?.updateShapes?.(safeDt, safeT, st);
      const blinkHide = clamp(finite(avatar.autoRig?.faceState?.blinkWeight, st.blinkHide || 0), 0, 1);

      // Keep swappable Shanks outline visibility 100% locked to source mesh visibility
      for (let i = 0; i < outlinePairs.length; i++) {
        const pair = outlinePairs[i];
        pair.ol.visible = pair.src.visible;
      }

      const formBoost = (gokuMode === 'ssj' ? 1.78 : (gokuMode === 'kaioken' ? 1.66 : (honoredOne ? 1.62 : 1.0)));
      const tgtRim = Math.max(
        formBoost,
        isDomain
          ? 1.92
          : (blackFlash ? 1.85 : (heroActive ? 1.64 : (levitating ? 1.40 : (inCombat || previewReady ? (1.26 + punchFlare * 0.34) : 1.0))))
      );
      rimBoostCur = damp(rimBoostCur, tgtRim, 10, safeDt);
      heroUniforms.uHeroRimBoost.value = rimBoostCur;

      const tgtCombatGlow = Math.max(
        gokuMode ? 0.82 : (honoredOne ? 0.72 : 0.0),
        isDomain ? 1.0 : (blackFlash ? 0.95 : (heroActive ? 0.85 : (inCombat ? (0.45 + punchFlare * 0.40) : (previewReady ? 0.35 : 0.0))))
      );
      combatGlowCur = damp(combatGlowCur, tgtCombatGlow, 9, safeDt);
      heroUniforms.uHeroCombatGlow.value = combatGlowCur;

      // Dynamic form color shifting for Son Goku (Super Saiyan Gold / Kaio-Ken Crimson) & Young Gojo (Honored One)
      if (prof === 'goku') {
        ssjBlendCur = damp(ssjBlendCur, gokuMode === 'ssj' ? 1.0 : 0.0, 9.5, safeDt);
        kkBlendCur = damp(kkBlendCur, gokuMode === 'kaioken' ? 1.0 : 0.0, 10.5, safeDt);
        const tgtFormMix = clamp(ssjBlendCur + kkBlendCur * 0.56, 0, 1);
        formMixCur = damp(formMixCur, tgtFormMix, 10, safeDt);
        heroUniforms.uHeroFormMix.value = formMixCur;

        // Smoothly interpolate rim & form tint between Base (orange), SSJ (blazing gold), Kaio-Ken (crimson)
        _sColorA.copy(baseRimColObj).lerp(ssjRimColObj, ssjBlendCur).lerp(kkRimColObj, kkBlendCur);
        heroUniforms.uHeroRimColor.value.copy(_sColorA);
        if (kkBlendCur > ssjBlendCur) {
          heroUniforms.uHeroFormTint.value.copy(ssjHairTintObj).lerp(kkHairTintObj, clamp(kkBlendCur / Math.max(0.01, kkBlendCur + ssjBlendCur), 0, 1));
        } else {
          heroUniforms.uHeroFormTint.value.copy(ssjHairTintObj);
        }
        if (auraMoteMat) {
          auraMoteMat.uniforms.uColor.value.copy(_sColorA);
        }
        for (let hi = 0; hi < gokuHairMats.length; hi++) {
          const hm = gokuHairMats[hi];
          if (hm.emissive && hm.emissive.isColor) {
            hm.emissive.copy(gokuHairBaseEmissiveObj)
              .lerp(ssjHairEmissiveObj, ssjBlendCur)
              .lerp(kkHairEmissiveObj, kkBlendCur);
            const pulse = 1.0 + 0.14 * Math.sin(safeT * 9.5);
            hm.emissiveIntensity = (0.22 + ssjBlendCur * 1.18 + kkBlendCur * 0.62) * pulse;
          }
        }
      } else if (prof === 'young_gojo') {
        formMixCur = damp(formMixCur, honoredOne ? 1.0 : 0.0, 8.5, safeDt);
        heroUniforms.uHeroFormMix.value = formMixCur;
        heroUniforms.uHeroFormTint.value.copy(honoredTintObj);
        _sColorA.copy(baseRimColObj).lerp(honoredRimColObj, formMixCur);
        heroUniforms.uHeroRimColor.value.copy(_sColorA);
        if (infinityRingMat) {
          infinityRingMat.uniforms.uColor.value.copy(_sColorA).lerp(honoredTintObj, formMixCur * 0.42);
        }
      }

      // Dynamic crystalline Six Eyes (Gojo F2) & demonic crimson 4-eye iris (Sukuna F2) emissive intensification
      for (let i = 0; i < dynamicEyeMats.length; i++) {
        const emMat = dynamicEyeMats[i];
        const baseI = finite(emMat.userData && emMat.userData._baseEmissiveIntensity, 1.0);
        const boostMul = isDomain
          ? 1.85
          : (blackFlash ? 1.75 : (heroActive ? 1.58 : (inCombat || previewReady ? (1.24 + punchFlare * 0.38) : (1.0 + 0.06 * Math.sin(safeT * 2.6)))));
        emMat.emissiveIntensity = baseI * boostMul;
      }

      if (eyeGlintMat && eyeGlintGroup) {
        // Keep idle & Studio preview eye-glint quads OFF (0.0) so Gojo F1 velvety matte-black blindfold,
        // Gojo F2 procedural Six Eyes, and Sukuna F1/F2 ruby cel 4-eyes & tattoos stay 100% razor-sharp;
        // flare crisply in live combat, levitation, Black Flash, skills & Domain!
        const liveCombat = inCombat && !previewReady;
        const tgtEye = isDomain
          ? 1.42
          : (blackFlash ? 1.38 : (heroActive ? 1.18 : (levitating ? (prof === 'sukuna' ? 0.46 : 0.72) : (liveCombat ? (0.58 + punchFlare * 0.46) : 0.0))));
        eyeFlareCur = damp(eyeFlareCur, tgtEye, 11, safeDt);
        const visFade = 1.0 - smoothstep(0.45, 0.88, blinkHide);
        const glintMul = isGojoF1 ? 0.68 : (isSukunaF1 ? 0.52 : (isGojoF2 ? 0.28 : 0.38));
        const finalEyeI = eyeFlareCur * visFade * glintMul;
        eyeGlintMat.uniforms.uIntensity.value = finalEyeI;
        eyeGlintMat.uniforms.uTime.value = safeT;
        eyeGlintGroup.visible = finalEyeI > 0.015;
      }

      if (blindfoldAuraMat && blindfoldAuraMesh) {
        const liveCombat = inCombat && !previewReady;
        const tgtAura = isDomain ? 0.88 : (blackFlash ? 0.82 : (heroActive ? 0.72 : (liveCombat ? (0.44 + punchFlare * 0.30) : (levitating ? 0.34 : 0.0))));
        blindfoldAuraCur = damp(blindfoldAuraCur, tgtAura, 9, safeDt);
        blindfoldAuraMat.uniforms.uIntensity.value = blindfoldAuraCur;
        blindfoldAuraMat.uniforms.uTime.value = safeT;
        blindfoldAuraMesh.visible = blindfoldAuraCur > 0.015;
      }

      // Animate lightweight bone-anchored Infinity diamond motes (Gojo) / rising cursed embers (Sukuna)
      if (auraMoteMat && auraMotes.length > 0) {
        const tgtMote = isDomain ? 0.92 : (blackFlash ? 0.88 : (heroActive ? 0.78 : (levitating ? 0.68 : (inCombat || previewReady ? (0.56 + punchFlare * 0.28) : 0.32))));
        moteAlphaCur = damp(moteAlphaCur, tgtMote, 8.5, safeDt);
        auraMoteMat.uniforms.uOpacity.value = moteAlphaCur;
        auraMoteMat.uniforms.uSize.value = 0.88 + 0.36 * combatGlowCur;
        auraMoteMat.uniforms.uTime.value = safeT;
        for (let mi = 0; mi < auraMotes.length; mi++) {
          const item = auraMotes[mi];
          const sp = item.spec;
          if (sp.rise) {
            // Rising cursed ember cycle wrapping smoothly [0..1)
            const cyc = ((safeT * sp.spd + sp.ph) % 1.0 + 1.0) % 1.0;
            const env = smoothstep(0.0, 0.18, cyc) * (1.0 - smoothstep(0.72, 1.0, cyc));
            const swirl = safeT * 2.8 + sp.ph * TAU;
            item.mesh.position.set(
              sp.bx + Math.cos(swirl) * sp.rx,
              sp.by + cyc * sp.ry,
              sp.bz + Math.sin(swirl) * sp.rz
            );
            item.mesh.scale.setScalar(0.45 + 0.75 * env);
          } else {
            // Ethereal orbiting Infinity diamond motes
            const ang = safeT * sp.spd + sp.ph;
            const bob = Math.sin(safeT * (sp.spd * 1.25) + sp.ph);
            item.mesh.position.set(
              sp.bx + Math.cos(ang) * sp.rx,
              sp.by + bob * sp.ry,
              sp.bz + Math.sin(ang) * sp.rz
            );
            item.mesh.scale.setScalar(0.72 + 0.28 * Math.sin(safeT * 3.2 + sp.ph));
          }
        }
      }

      if (infinityRingMat && infinityRingMesh) {
        const tgtRing = (isDomain || honoredOne) ? 0.92 : (blackFlash ? 0.66 : (heroActive ? 0.80 : (levitating ? 0.72 : (previewReady ? 0.36 : 0.0))));
        ringAlphaCur = damp(ringAlphaCur, tgtRing, 7.5, safeDt);
        infinityRingMat.uniforms.uOpacity.value = ringAlphaCur;
        infinityRingMat.uniforms.uTime.value = safeT;
        infinityRingMesh.visible = ringAlphaCur > 0.015;
        if (infinityRingMesh.visible) {
          infinityRingMesh.rotation.z = safeT * 0.65;
          const rSc = 0.94 + 0.08 * Math.sin(safeT * 2.6) + (isDomain ? 0.16 : 0);
          infinityRingMesh.scale.set(rSc, rSc, 1.0);
        }
      }

      if (hakiBladeMat && hakiBladeGroup) {
        const tgtHaki = isDomain ? 2.25 : (heroActive ? 1.92 : (inCombat ? 0.88 : (previewReady ? 0.76 : (levitating ? 0.65 : 0.24))));
        hakiFlareCur = damp(hakiFlareCur, tgtHaki, 11, safeDt);
        hakiBladeMat.uniforms.uIntensity.value = hakiFlareCur;
        hakiBladeMat.uniforms.uTime.value = safeT;
        const widthSc = 0.82 + clamp((hakiFlareCur - 0.24) * 0.32, 0, 0.68);
        hakiBladeGroup.scale.set(widthSc, widthSc, 1.0);
      }
    },
    dispose() {
      if (visualsHandle.disposed) return;
      visualsHandle.disposed = true;
      for (let i = 0; i < outlineMeshes.length; i++) {
        const om = outlineMeshes[i];
        if (om && om.parent && typeof om.parent.remove === 'function') {
          try { om.parent.remove(om); } catch (_e) { /* noop */ }
        }
      }
      for (let i = 0; i < accentGroups.length; i++) {
        const ag = accentGroups[i];
        if (ag && ag.parent && typeof ag.parent.remove === 'function') {
          try { ag.parent.remove(ag); } catch (_e) { /* noop */ }
        }
      }
      for (let i = 0; i < ownedGeos.length; i++) {
        try { ownedGeos[i]?.dispose?.(); } catch (_e) { /* noop */ }
      }
      for (let i = 0; i < ownedMats.length; i++) {
        try { ownedMats[i]?.dispose?.(); } catch (_e) { /* noop */ }
      }
      outlineMeshes.length = 0;
      outlinePairs.length = 0;
      accentGroups.length = 0;
      accentMeshes.length = 0;
      auraMotes.length = 0;
      ownedGeos.length = 0;
      ownedMats.length = 0;
    },
  };

  avatar._animeVisuals = visualsHandle;
  avatar.animeVisuals = visualsHandle;
  return visualsHandle;
}

/* ============================================================================
 * 4B. RUNTIME 16-BONE HUMANOID AUTO-SKINNER (GOJO / SUKUNA) & ANIME POSE ENGINE
 * ============================================================================ */

function modelHasSkins(model) {
  let has = false;
  model.traverse((o) => {
    if (o && o.isSkinnedMesh && o.skeleton && o.skeleton.bones && o.skeleton.bones.length > 0) {
      has = true;
    }
  });
  return has;
}

/**
 * Runtime 19-bone anatomical humanoid auto-skinner for unrigged anime GLBs
 * (Gojo Form 1, Sukuna Form 1, Sukuna Form 2 Cursed Clash).
 *  1) Verifies upright (+Y) & front-facing (+Z) orientation (auto-flips backwards models 180 deg).
 *  2) Bakes all mesh geometries into unified normalized character space (minY = 0, maxY = H, centered X/Z).
 *  3) Measures each model's true arm-axis slope from real shoulder-top & outer-arm vertices,
 *     detects wide kimono sleeves & lower hakama robes automatically.
 *  4) Builds a smooth 19-bone anatomical THREE.Skeleton:
 *     hips, spine, chest, neck, head,
 *     leftShoulder, leftUpperArm, leftLowerArm, leftHand,
 *     rightShoulder, rightUpperArm, rightLowerArm, rightHand,
 *     leftUpperLeg, leftLowerLeg, leftFoot,
 *     rightUpperLeg, rightLowerLeg, rightFoot
 *     with continuous smoothstep/Gaussian skin weights summing strictly to 1.0.
 */
function autoSkinHumanoidGLB(THREE, model, entry) {
  ensureScratch(THREE);
  model.updateMatrixWorld(true);

  const srcMeshes = [];
  model.traverse((o) => {
    if (o && o.isMesh && o.geometry && o.geometry.attributes && o.geometry.attributes.position) {
      srcMeshes.push(o);
    }
  });
  if (srcMeshes.length === 0) return null;

  const targetHeight = (entry && Number.isFinite(entry.targetHeight) && entry.targetHeight > 0.2)
    ? entry.targetHeight
    : 1.84;

  // 1) Measure raw world bounds & anatomical orientation (upright + front +Z vs -Z)
  const rawBox = new THREE.Box3();
  const v = new THREE.Vector3();
  const n = new THREE.Vector3();
  const nMat = new THREE.Matrix3();

  for (let mi = 0; mi < srcMeshes.length; mi++) {
    const m = srcMeshes[mi];
    if (m.visible === false) continue;
    const pos = m.geometry.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      v.fromBufferAttribute(pos, i).applyMatrix4(m.matrixWorld);
      rawBox.expandByPoint(v);
    }
  }
  if (rawBox.isEmpty()) {
    for (let mi = 0; mi < srcMeshes.length; mi++) {
      const pos = srcMeshes[mi].geometry.attributes.position;
      for (let i = 0; i < pos.count; i++) {
        v.fromBufferAttribute(pos, i).applyMatrix4(srcMeshes[mi].matrixWorld);
        rawBox.expandByPoint(v);
      }
    }
  }
  if (rawBox.isEmpty()) return null;

  const rawMinY = rawBox.min.y;
  const rawH = Math.max(1e-4, rawBox.max.y - rawBox.min.y);
  const rawCx = (rawBox.min.x + rawBox.max.x) * 0.5;
  const rawCz = (rawBox.min.z + rawBox.max.z) * 0.5;

  let armYSum = 0, armYCnt = 0;
  let hipZSum = 0, hipZCnt = 0;
  let feetMinZ = 1e9, feetMaxZ = -1e9;
  let facePosZ = 0, faceNegZ = 0;
  let faceNormPos = 0, faceNormNeg = 0;

  for (let mi = 0; mi < srcMeshes.length; mi++) {
    const m = srcMeshes[mi];
    if (m.visible === false) continue;
    const pos = m.geometry.attributes.position;
    const norm = m.geometry.attributes.normal;
    if (norm) nMat.getNormalMatrix(m.matrixWorld);

    for (let i = 0; i < pos.count; i++) {
      v.fromBufferAttribute(pos, i).applyMatrix4(m.matrixWorld);
      const xN = (v.x - rawCx) / rawH;
      const yN = (v.y - rawMinY) / rawH;
      const zN = (v.z - rawCz) / rawH;

      if (Math.abs(xN) > 0.22) {
        armYSum += yN;
        armYCnt += 1;
      }
      if (yN >= 0.45 && yN <= 0.55) {
        hipZSum += zN;
        hipZCnt += 1;
      }
      if (yN <= 0.055) {
        if (zN < feetMinZ) feetMinZ = zN;
        if (zN > feetMaxZ) feetMaxZ = zN;
      }
      if (yN >= 0.855 && yN <= 0.925 && Math.abs(xN) < 0.045) {
        if (zN > 0) facePosZ += 1;
        else faceNegZ += 1;
        if (norm) {
          n.fromBufferAttribute(norm, i).applyMatrix3(nMat).normalize();
          if (n.z > 0.35) faceNormPos += 1;
          else if (n.z < -0.35) faceNormNeg += 1;
        }
      }
    }
  }

  // Upright verification: arms live in upper half (yN > 0.44); flip 180 deg around X if upside-down
  const avgArmYN = armYCnt > 0 ? armYSum / armYCnt : 0.65;
  const flipX = avgArmYN < 0.42 ? Math.PI : 0;

  // Front-facing (+Z) verification: toes extend forward + lower face/chin/mouth density faces forward
  const hipZN = hipZCnt > 0 ? hipZSum / hipZCnt : 0;
  let frontScore = 0;
  if (feetMaxZ > feetMinZ) {
    const toeReachPos = feetMaxZ - hipZN;
    const toeReachNeg = hipZN - feetMinZ;
    if (toeReachPos > toeReachNeg + 0.01) frontScore += 2;
    else if (toeReachNeg > toeReachPos + 0.01) frontScore -= 2;
  }
  if (facePosZ > faceNegZ * 1.15) frontScore += 2;
  else if (faceNegZ > facePosZ * 1.15) frontScore -= 2;
  if (faceNormPos > faceNormNeg * 1.15) frontScore += 1;
  else if (faceNormNeg > faceNormPos * 1.15) frontScore -= 1;

  const yawFix = (entry && Number.isFinite(entry.facingYaw))
    ? entry.facingYaw
    : (frontScore < 0 ? Math.PI : 0);

  // 2) Bake every mesh geometry into unified character space (feet at y=0, head at y=H, facing +Z)
  const sc = targetHeight / rawH;
  const mTrans = new THREE.Matrix4().makeTranslation(-rawCx, -rawMinY - (flipX ? rawH : 0), -rawCz);
  const mFlipX = new THREE.Matrix4().makeRotationX(flipX);
  const mYaw   = new THREE.Matrix4().makeRotationY(yawFix);
  const mScale = new THREE.Matrix4().makeScale(sc, sc, sc);
  const normMat = new THREE.Matrix4().multiplyMatrices(mScale, mYaw).multiply(mFlipX).multiply(mTrans);
  const meshToChar = new THREE.Matrix4();

  const bakedList = [];
  const bakedBox = new THREE.Box3();

  for (let mi = 0; mi < srcMeshes.length; mi++) {
    const src = srcMeshes[mi];
    const geo = src.geometry.clone();
    meshToChar.multiplyMatrices(normMat, src.matrixWorld);
    geo.applyMatrix4(meshToChar);
    if (!geo.attributes.normal && typeof geo.computeVertexNormals === 'function') {
      try { geo.computeVertexNormals(); } catch (_e) { /* noop */ }
    }
    geo.computeBoundingBox();
    if (geo.boundingBox && src.visible !== false) bakedBox.union(geo.boundingBox);
    const matRef = Array.isArray(src.material) ? src.material[0] : src.material;
    bakedList.push({
      name: src.name || `autorig_mesh_${mi}`,
      matName: String((matRef && matRef.name) || src.name || '').toLowerCase(),
      visible: src.visible !== false,
      castShadow: src.castShadow !== false,
      receiveShadow: src.receiveShadow !== false,
      geo,
      material: src.material,
      srcGeo: src.geometry,
    });
  }

  // Exact 2nd-pass snap: guarantee minY === 0, maxY === targetHeight, spine centered X/Z
  let torsoXSum = 0, torsoZSum = 0, torsoCnt = 0;
  const bMinY = bakedBox.min.y;
  const bSpanY = Math.max(1e-4, bakedBox.max.y - bakedBox.min.y);
  const fineScale = targetHeight / bSpanY;

  for (let mi = 0; mi < bakedList.length; mi++) {
    if (!bakedList[mi].visible) continue;
    const pos = bakedList[mi].geo.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const yN = (pos.getY(i) - bMinY) / bSpanY;
      if (yN >= 0.42 && yN <= 0.78 && Math.abs(pos.getX(i)) < targetHeight * 0.14) {
        torsoXSum += pos.getX(i);
        torsoZSum += pos.getZ(i);
        torsoCnt += 1;
      }
    }
  }
  const snapCx = torsoCnt > 0 ? torsoXSum / torsoCnt : (bakedBox.min.x + bakedBox.max.x) * 0.5;
  const snapCz = torsoCnt > 0 ? torsoZSum / torsoCnt : (bakedBox.min.z + bakedBox.max.z) * 0.5;

  const snapMat = new THREE.Matrix4()
    .makeScale(fineScale, fineScale, fineScale)
    .multiply(new THREE.Matrix4().makeTranslation(-snapCx, -bMinY, -snapCz));

  for (let mi = 0; mi < bakedList.length; mi++) {
    bakedList[mi].geo.applyMatrix4(snapMat);
    bakedList[mi].geo.computeBoundingBox();
    bakedList[mi].geo.computeBoundingSphere();
  }

  alignHeroPanels(bakedList, entry.id);
  // 3) Measure true anatomical arm-axis slope, wide sleeves, leg centers & hakama robe profile
  const H = targetHeight;
  let shTopY = 0;
  let shTopSum = 0, shTopCnt = 0;
  let outArmXSum = 0, outArmYSum = 0, outArmZSum = 0, outArmCnt = 0;
  let midArmXSum = 0, midArmYSum = 0, midArmZSum = 0, midArmCnt = 0;
  let sleeveMinY = 1.0, sleeveCnt = 0;
  let maxArmXN = 0.31;
  let legZoneCnt = 0, midLegCnt = 0;
  let legXSum = 0, legZSum = 0, legCnt = 0;
  let hipZAvg = 0, hipZAvgCnt = 0;
  let chestZAvg = 0, chestZAvgCnt = 0;
  let headZAvg = 0, headZAvgCnt = 0;
  let torsoMinZN = 0;
  let footMinZ = Infinity, footMaxZ = -Infinity;

  // First quick pass: find shoulder crest height so droopy kimono sleeves never drag shYN downward
  for (let mi = 0; mi < bakedList.length; mi++) {
    if (!bakedList[mi].visible) continue;
    const pos = bakedList[mi].geo.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const axN = Math.abs(pos.getX(i)) / H;
      const yN = pos.getY(i) / H;
      if (axN >= 0.125 && axN <= 0.185 && yN >= 0.65 && yN <= 0.86) {
        if (yN > shTopY) shTopY = yN;
      }
    }
  }
  if (shTopY < 0.68) shTopY = 0.78;

  for (let mi = 0; mi < bakedList.length; mi++) {
    const item = bakedList[mi];
    if (!item.visible) continue;
    const isLegMesh = /(leg|shoe|boot)/i.test(item.matName);
    const isRobeMesh = /(clothes|hakama|skirt|robe)/i.test(item.matName);
    const pos = item.geo.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const xN = pos.getX(i) / H;
      const yN = pos.getY(i) / H;
      const zN = pos.getZ(i) / H;
      const axN = Math.abs(xN);

      if (yN >= 0.44 && yN <= 0.86) {
        // Upper shoulder contour (within 0.055H of shoulder crest, immune to hanging sleeves)
        if (axN >= 0.125 && axN <= 0.185 && yN >= shTopY - 0.055) {
          shTopSum += yN;
          shTopCnt += 1;
        }
        // Mid-arm & outer forearm/hand vertices (|xN| > shoulderX)
        if (axN >= 0.215 && axN <= 0.290 && yN >= 0.46) {
          midArmXSum += axN; midArmYSum += yN; midArmZSum += zN; midArmCnt += 1;
        }
        if (axN >= 0.275 && axN <= 0.460 && yN >= 0.44) {
          outArmXSum += axN; outArmYSum += yN; outArmZSum += zN; outArmCnt += 1;
        }
        // Wide kimono sleeve hang measurement
        if (axN >= 0.165 && axN <= 0.255 && yN >= 0.49 && yN <= 0.78) {
          if (yN < sleeveMinY) sleeveMinY = yN;
          sleeveCnt += 1;
        }
        if (axN > maxArmXN && axN < 0.52) maxArmXN = axN;
      }
      if (yN >= 0.16 && yN <= 0.38 && axN < 0.14) {
        legZoneCnt += 1;
        if (axN < 0.018) midLegCnt += 1;
      }
      // Measure real leg column center (prefer explicit Leg/Shoe meshes when available)
      if (yN >= 0.06 && yN <= 0.36 && axN >= 0.020 && axN <= 0.135) {
        if (isLegMesh || !isRobeMesh) {
          legXSum += axN;
          legZSum += zN;
          legCnt += 1;
        }
      }
      if (yN >= 0.48 && yN <= 0.56 && axN < 0.11) { hipZAvg += zN; hipZAvgCnt += 1; }
      if (yN >= 0.68 && yN <= 0.78 && axN < 0.11) { chestZAvg += zN; chestZAvgCnt += 1; }
      if (yN >= 0.86 && yN <= 0.94 && axN < 0.06) { headZAvg += zN; headZAvgCnt += 1; }
      if (yN <= 0.045) {
        const vz = pos.getZ(i);
        if (vz < footMinZ) footMinZ = vz;
        if (vz > footMaxZ) footMaxZ = vz;
      }
    }
  }

  // Fit true anatomical shoulder -> elbow -> wrist -> fingertip axis directly from arm geometry!
  // Set the pivot inside the deltoid, above the outer sleeve.
  const shXN = entry.id === 'gojo-glb' ? 0.107 : (entry.id === 'sukuna-glb' ? 0.111 : 0.117);
  const clavXN = 0.052;
  const shCrestAvg = shTopCnt > 6 ? (shTopSum / shTopCnt) : shTopY - 0.015;
  const shYN = entry.id === 'gojo-glb' ? 0.782 : clamp(shCrestAvg + 0.005, 0.765, 0.79);

  const outX = outArmCnt > 12
    ? (outArmXSum / outArmCnt)
    : (midArmCnt > 10 ? (midArmXSum / midArmCnt) : 0.33);
  const outY = outArmCnt > 12
    ? (outArmYSum / outArmCnt)
    : (midArmCnt > 10 ? (midArmYSum / midArmCnt) : 0.56);
  const armZN = (outArmCnt + midArmCnt) > 10
    ? (outArmZSum + midArmZSum) / (outArmCnt + midArmCnt)
    : 0;

  const slopePerX = clamp((outY - shYN) / Math.max(0.08, outX - shXN), -1.85, 0.35);
  const tipXN = clamp(maxArmXN * 0.99, 0.30, 0.44);
  const tipYN = clamp(shYN + (tipXN - shXN) * slopePerX, 0.45, 0.81);
  const elXN = lerp(shXN, tipXN, 0.416);
  const elYN = lerp(shYN, tipYN, 0.416);
  const wrXN = lerp(shXN, tipXN, 0.748);
  const wrYN = lerp(shYN, tipYN, 0.748);

  // Detect wide kimono sleeves hanging well below the true upper-arm centerline (e.g. Sukuna Form 2)
  const midArmLineY = shYN + (0.205 - shXN) * slopePerX;
  const sleeveDropBelow = sleeveCnt > 20 ? (midArmLineY - sleeveMinY) : 0;
  const hasWideSleeves = sleeveDropBelow > 0.105;

  // Compute exact natural arm-drop angle so arms relax into a heroic anime stance (~15 deg from torso)
  const armSlopeDown = Math.atan2(Math.max(0, shYN - tipYN), Math.max(0.06, tipXN - shXN));
  const armRestDropZ = clamp(1.30 - armSlopeDown, 0.22, 1.12);

  // Detect hakama/kimono skirt cloth between legs vs cleanly separated trousers
  const midLegRatio = legZoneCnt > 20 ? midLegCnt / legZoneCnt : 0;
  const hasSkirtRobe = midLegRatio > 0.08;

  const hipsZ = (hipZAvgCnt > 5 ? hipZAvg / hipZAvgCnt : 0) * H;
  const chestZ = (chestZAvgCnt > 5 ? chestZAvg / chestZAvgCnt : 0) * H;
  const headZ = (headZAvgCnt > 5 ? headZAvg / headZAvgCnt : 0) * H;
  const armZ = armZN * H;

  const measuredLegXN = legCnt > 25
    ? clamp(legXSum / legCnt, 0.048, 0.092)
    : (entry.skillProfile === 'sukuna' ? 0.058 : 0.082);
  const legX = measuredLegXN * H;
  // Place hip/knee/ankle hinge slightly behind the toe box so soleHeight & heel-toe roll stay exact!
  const legZ = -0.018 * H;

  // 4) Build smooth 19-bone anatomical THREE.Skeleton hierarchy (indices 0..18)
  //    0:hips, 1:spine, 2:chest, 3:neck, 4:head,
  //    5:leftShoulder, 6:leftUpperArm, 7:leftLowerArm, 8:leftHand,
  //    9:rightShoulder, 10:rightUpperArm, 11:rightLowerArm, 12:rightHand,
  //    13:leftUpperLeg, 14:leftLowerLeg, 15:leftFoot,
  //    16:rightUpperLeg, 17:rightLowerLeg, 18:rightFoot
  const mkBone = (name, wx, wy, wz, parent, parentWorld) => {
    const b = new THREE.Bone();
    b.name = name;
    b.position.set(wx - parentWorld[0], wy - parentWorld[1], wz - parentWorld[2]);
    if (parent) parent.add(b);
    return b;
  };

  const wOrigin = [0, 0, 0];
  const wHips   = [0, 0.515 * H, hipsZ];
  const wSpine  = [0, 0.600 * H, lerp(hipsZ, chestZ, 0.5)];
  const wChest  = [0, 0.720 * H, chestZ];
  const wNeck   = [0, 0.838 * H, lerp(chestZ, headZ, 0.6)];
  const wHead   = [0, 0.888 * H, headZ];

  const wShL    = [+clavXN * H, (shYN + 0.006) * H, lerp(chestZ, armZ, 0.45)];
  const wUpArmL = [+shXN * H,   shYN * H,           armZ];
  const wLoArmL = [+elXN * H,   elYN * H,           armZ];
  const wHandL  = [+wrXN * H,   wrYN * H,           armZ];

  const wShR    = [-clavXN * H, (shYN + 0.006) * H, lerp(chestZ, armZ, 0.45)];
  const wUpArmR = [-shXN * H,   shYN * H,           armZ];
  const wLoArmR = [-elXN * H,   elYN * H,           armZ];
  const wHandR  = [-wrXN * H,   wrYN * H,           armZ];

  const wUpLegL = [+legX, 0.495 * H, legZ];
  const wLoLegL = [+legX, 0.270 * H, legZ];
  const wFootL  = [+legX, 0.050 * H, legZ];
  const wUpLegR = [-legX, 0.495 * H, legZ];
  const wLoLegR = [-legX, 0.270 * H, legZ];
  const wFootR  = [-legX, 0.050 * H, legZ];

  const bHips     = mkBone('hips',          wHips[0],   wHips[1],   wHips[2],   null,    wOrigin);
  const bSpine    = mkBone('spine',         wSpine[0],  wSpine[1],  wSpine[2],  bHips,   wHips);
  const bChest    = mkBone('chest',         wChest[0],  wChest[1],  wChest[2],  bSpine,  wSpine);
  const bNeck     = mkBone('neck',          wNeck[0],   wNeck[1],   wNeck[2],   bChest,  wChest);
  const bHead     = mkBone('head',          wHead[0],   wHead[1],   wHead[2],   bNeck,   wNeck);

  const bShL      = mkBone('leftShoulder',  wShL[0],    wShL[1],    wShL[2],    bChest,  wChest);
  const bUpArmL   = mkBone('leftUpperArm',  wUpArmL[0], wUpArmL[1], wUpArmL[2], bShL,    wShL);
  const bLoArmL   = mkBone('leftLowerArm',  wLoArmL[0], wLoArmL[1], wLoArmL[2], bUpArmL, wUpArmL);
  const bHandL    = mkBone('leftHand',      wHandL[0],  wHandL[1],  wHandL[2],  bLoArmL, wLoArmL);

  const bShR      = mkBone('rightShoulder', wShR[0],    wShR[1],    wShR[2],    bChest,  wChest);
  const bUpArmR   = mkBone('rightUpperArm', wUpArmR[0], wUpArmR[1], wUpArmR[2], bShR,    wShR);
  const bLoArmR   = mkBone('rightLowerArm', wLoArmR[0], wLoArmR[1], wLoArmR[2], bUpArmR, wUpArmR);
  const bHandR    = mkBone('rightHand',     wHandR[0],  wHandR[1],  wHandR[2],  bLoArmR, wLoArmR);

  const bUpLegL   = mkBone('leftUpperLeg',  wUpLegL[0], wUpLegL[1], wUpLegL[2], bHips,   wHips);
  const bLoLegL   = mkBone('leftLowerLeg',  wLoLegL[0], wLoLegL[1], wLoLegL[2], bUpLegL, wUpLegL);
  const bFootL    = mkBone('leftFoot',      wFootL[0],  wFootL[1],  wFootL[2],  bLoLegL, wLoLegL);

  const bUpLegR   = mkBone('rightUpperLeg', wUpLegR[0], wUpLegR[1], wUpLegR[2], bHips,   wHips);
  const bLoLegR   = mkBone('rightLowerLeg', wLoLegR[0], wLoLegR[1], wLoLegR[2], bUpLegR, wUpLegR);
  const bFootR    = mkBone('rightFoot',     wFootR[0],  wFootR[1],  wFootR[2],  bLoLegR, wLoLegR);

  // Palm / fingertip helper anchors on animated hands for VFX (Blue/Red/Purple/Dismantle/Fuga)
  const rightHandTip = new THREE.Object3D();
  rightHandTip.name = 'autorig_rightHandTip';
  rightHandTip.position.set(-(tipXN - wrXN) * H * 0.85, (tipYN - wrYN) * H * 0.85, 0.035);
  bHandR.add(rightHandTip);

  const leftHandTip = new THREE.Object3D();
  leftHandTip.name = 'autorig_leftHandTip';
  leftHandTip.position.set(+(tipXN - wrXN) * H * 0.85, (tipYN - wrYN) * H * 0.85, 0.035);
  bHandL.add(leftHandTip);

  const bones = [
    bHips, bSpine, bChest, bNeck, bHead,
    bShL, bUpArmL, bLoArmL, bHandL,
    bShR, bUpArmR, bLoArmR, bHandR,
    bUpLegL, bLoLegL, bFootL,
    bUpLegR, bLoLegR, bFootR,
  ];
  const skeleton = new THREE.Skeleton(bones);

  // 5) Compute smoothstep continuous anatomical skinIndex / skinWeight attributes
  const segDx = tipXN - shXN;
  const segDy = tipYN - shYN;
  const segLen2 = Math.max(1e-5, segDx * segDx + segDy * segDy);
  const wBuf = new Float32Array(bones.length);

  const rigGroup = new THREE.Group();
  rigGroup.name = 'autorig_humanoid_group';
  rigGroup.add(bHips);
  rigGroup.updateMatrixWorld(true);

  const hasSeparateLegMesh = bakedList.some((b) => /(leg|shoe|boot)/i.test(b.matName));
  const skinnedMeshes = [];
  for (let mi = 0; mi < bakedList.length; mi++) {
    const item = bakedList[mi];
    const geo = item.geo;
    const pos = geo.attributes.position;
    const vertCount = pos.count;
    const skinIndices = new Uint16Array(vertCount * 4);
    const skinWeights = new Float32Array(vertCount * 4);
    const isClothesOnlyMesh = hasSeparateLegMesh && /(clothes|hakama|skirt|robe)/i.test(item.matName);
    const isOuterKimonoA = isClothesOnlyMesh && /clothesa/i.test(item.matName);
    const isRobeMesh = isClothesOnlyMesh ||
      (!hasSeparateLegMesh && hasSkirtRobe);
    const isPureArmSkin = /(^|_)skin$/i.test(item.matName) && hasWideSleeves;

    const sleeves = isOuterKimonoA && hasWideSleeves ? kimonoSleeveMask(geo, H) : null;
    // Tuck the windblown rear fold and give the front hem clearance over the shins.
    if (isOuterKimonoA || (entry.id === 'sukuna-form2-glb' && item.matName.endsWith('_clothesc'))) {
      let modifiedGeo = false;
      for (let i = 0; i < vertCount; i++) {
        const xN0 = pos.getX(i) / H;
        const yN0 = pos.getY(i) / H;
        const zN0 = pos.getZ(i) / H;
        const axN0 = Math.abs(xN0);
        if (yN0 >= 0.065 && yN0 <= 0.44 && zN0 > 0.026) {
          const hemLift = (1.0 - smoothstep(0.22, 0.44, yN0)) * smoothstep(0.026, 0.082, zN0);
          pos.setZ(i, pos.getZ(i) + hemLift * 0.0072 * H);
          modifiedGeo = true;
        }
        if (sleeves?.[i]) {
          const loose = 1 - smoothstep(0.59, 0.72, yN0);
          // Shorten the pointed tail without moving the round cuff opening.
          pos.setY(i, pos.getY(i) + H * Math.max(0, 0.59 - yN0) * 0.60);
          pos.setZ(i, pos.getZ(i) + H * Math.max(0, -0.030 - zN0) * 0.68 * loose);
          const tuck = Math.max(0, 0.192 - axN0) * loose * 0.67;
          pos.setX(i, pos.getX(i) + Math.sign(xN0) * H * tuck);
          modifiedGeo = true;
        }
      }
      if (modifiedGeo) {
        pos.needsUpdate = true;
        if (typeof geo.computeVertexNormals === 'function') {
          try { geo.computeVertexNormals(); } catch (_e) { /* noop */ }
        }
      }
    }

    for (let i = 0; i < vertCount; i++) {
      const xN = pos.getX(i) / H;
      const yN = pos.getY(i) / H;
      const zN = pos.getZ(i) / H;
      const axN = Math.abs(xN);

      // Measure support for lying poses after tailoring. Loose sleeves
      // rotate with the arms and do not determine the height of the back.
      if (item.visible && !sleeves?.[i] && yN >= 0.35 && yN <= 0.95 && axN < 0.18) {
        torsoMinZN = Math.min(torsoMinZN, zN);
      }

      for (let b = 0; b < bones.length; b++) wBuf[b] = 0;

      // Project onto anatomical arm centerline segment S(shXN, shYN) -> Tip(tipXN, tipYN)
      const px = axN - shXN;
      const py = yN - shYN;
      const tArm = clamp((px * segDx + py * segDy) / segLen2, 0, 1);
      const projX = shXN + segDx * tArm;
      const projY = shYN + segDy * tArm;
      const dyArm = yN - projY;

      // Kimono-sleeve-aware envelope: cohesive silk sleeve moves naturally WITH shoulder/upperArm
      // when arms drop & swing (never tearing into a detached floating back fin!), while suppressing
      // sharp lowerArm/hand elbow bend on hanging/rear pouch cloth!
      let dPerpEff = Math.hypot(axN - projX, dyArm);
      if (hasWideSleeves && dyArm < 0 && yN >= 0.492 && axN >= 0.122) {
        dPerpEff = Math.hypot(axN - projX, dyArm * 0.56);
      }

      // Smooth shoulder/armpit separation (prevents pinching or forearm-to-hip pulling!)
      let armMask = 0;
      let pouchNoElbow = 0;
      if (isPureArmSkin && axN >= 0.14) {
        armMask = 1.0;
      } else if (yN <= 0.855 && yN >= Math.min(tipYN - 0.085, hasWideSleeves ? 0.485 : 0.42)) {
        const underarm = smoothstep(hasWideSleeves ? 0.122 : 0.132, hasWideSleeves ? 0.164 : 0.168, axN);
        const deltoid = smoothstep(clavXN + 0.032, shXN + 0.024, axN);
        armMask = lerp(underarm, deltoid, smoothstep(0.644,0.718,yN));
        armMask *= (1.0 - smoothstep(0.084, 0.148, dPerpEff));
        if (sleeves?.[i]) {
          const shoulder = smoothstep(clavXN + 0.032, shXN + 0.024, axN);
          armMask = lerp(1, shoulder, smoothstep(0.615, 0.72, yN));
          pouchNoElbow = 0.52 * smoothstep(-0.018, -0.095, dyArm);
        } else if (hasWideSleeves && armMask > 1e-4) {
          // Soft torso transition ONLY at inner armpit seam (|xN| < 0.19) so outer sleeve drops cohesively with arm!
          const innerArmpit = smoothstep(-0.035, -0.125, dyArm) * (1.0 - smoothstep(0.140, 0.195, axN));
          const rearBackSeam = smoothstep(-0.025, -0.060, zN) * (1.0 - smoothstep(0.130, 0.185, axN));
          pouchNoElbow = clamp(Math.max(smoothstep(-0.012, -0.055, dyArm), smoothstep(-0.012, -0.048, zN)), 0, 1);
          const drapeTorsoW = clamp(Math.max(innerArmpit * 0.58, rearBackSeam * 0.62), 0, 0.65);
          armMask *= (1.0 - drapeTorsoW);
        }
      }

      if (armMask > 1e-4) {
        // Smoothstep continuous blend across shoulder -> upperArm -> lowerArm -> hand
        let wSh = (1.0 - smoothstep(0.0, 0.18, tArm)) * smoothstep(0.64, 0.72, yN);
        let remArm = 1.0 - wSh;
        let wHand = smoothstep(0.686, 0.80, tArm) * remArm;
        let wLo = smoothstep(0.318, 0.507, tArm) * (remArm - wHand);
        let wUp = Math.max(0, remArm - wLo - wHand);

        // Reduce the effect of elbow flexion on the hanging sleeve.
        if (hasWideSleeves && !isPureArmSkin && pouchNoElbow > 1e-3) {
          const dropLo = (wLo + wHand) * pouchNoElbow;
          wLo *= (1.0 - pouchNoElbow);
          wHand *= (1.0 - pouchNoElbow);
          wUp += dropLo;
        }

        if (xN >= 0) {
          wBuf[5] += armMask * wSh;   // leftShoulder
          wBuf[6] += armMask * wUp;   // leftUpperArm
          wBuf[7] += armMask * wLo;   // leftLowerArm
          wBuf[8] += armMask * wHand; // leftHand
        } else {
          wBuf[9]  += armMask * wSh;   // rightShoulder
          wBuf[10] += armMask * wUp;   // rightUpperArm
          wBuf[11] += armMask * wLo;   // rightLowerArm
          wBuf[12] += armMask * wHand; // rightHand
        }
      }

      const bodyMask = 1.0 - armMask;
      if (bodyMask > 1e-4) {
        const legMask = 1.0 - smoothstep(0.450, 0.535, yN);
        const torsoMask = 1.0 - legMask;

        if (torsoMask > 1e-4) {
          if (yN >= 0.882) {
            // Rigid crown/face/hair lock so Gojo's hair & Sukuna's head/eyes never distort
            wBuf[4] += bodyMask * torsoMask;
          } else {
            const dHips  = (yN - 0.505) / 0.068;
            const dSpine = (yN - 0.605) / 0.068;
            const dChest = (yN - 0.732) / 0.074;
            const dNeck  = (yN - 0.835) / 0.032;
            const dHead  = (yN - 0.882) / 0.028;

            const gHips  = Math.exp(-dHips * dHips);
            const gSpine = Math.exp(-dSpine * dSpine);
            const gChest = Math.exp(-dChest * dChest);
            const gNeck  = Math.exp(-dNeck * dNeck) * smoothstep(0.76, 0.81, yN);
            const gHead  = Math.exp(-dHead * dHead) * smoothstep(0.83, 0.87, yN);
            const gSum = gHips + gSpine + gChest + gNeck + gHead;

            if (gSum > 1e-6) {
              const s = (bodyMask * torsoMask) / gSum;
              wBuf[0] += gHips * s;  // hips
              wBuf[1] += gSpine * s; // spine
              wBuf[2] += gChest * s; // chest
              wBuf[3] += gNeck * s;  // neck
              wBuf[4] += gHead * s;  // head
            } else {
              wBuf[0] += bodyMask * torsoMask;
            }
          }
        }

        if (legMask > 1e-4) {
          // Silk-like dual-leg kimono skirt blending:
          //  - Balanced cross-X blend keeps advancing shin covered cleanly on high-knee run
          //    while preventing center hem triangle ripping!
          //  - Attenuated front-hem lowerLeg weight keeps white kimono silk gliding PROUD ahead of bent shins!
          const dynSplitW = isClothesOnlyMesh
            ? lerp(0.044, 0.036, smoothstep(0.08, 0.42, yN))
            : (isRobeMesh ? 0.032 : 0.014);
          const sideL = smoothstep(-dynSplitW, dynSplitW, xN);
          const sideR = 1.0 - sideL;
          let wLoLeg = 1.0 - smoothstep(0.220, 0.320, yN);
          if (isClothesOnlyMesh) {
            const frontPanel = smoothstep(0.005, 0.058, zN);
            const centerPanel = 1.0 - smoothstep(0.022, 0.078, axN);
            const loScale = lerp(0.84, lerp(0.60, 0.46, centerPanel), frontPanel);
            wLoLeg *= loScale;
          }
          const wUpLeg = 1.0 - wLoLeg;
          const footW = isClothesOnlyMesh ? 0 : (1.0 - smoothstep(0.035, 0.082, yN));
          const robeHipW = isClothesOnlyMesh ? (smoothstep(0.36, 0.49, yN) * 0.12) : 0;
          const effLegMask = bodyMask * legMask * (1.0 - robeHipW);
          const legW = effLegMask * (1.0 - footW);

          wBuf[0]  += bodyMask * legMask * robeHipW; // soft pelvis skirt anchor
          wBuf[15] += effLegMask * sideL * footW;    // leftFoot
          wBuf[18] += effLegMask * sideR * footW;    // rightFoot
          wBuf[13] += legW * sideL * wUpLeg;         // leftUpperLeg
          wBuf[14] += legW * sideL * wLoLeg;         // leftLowerLeg
          wBuf[16] += legW * sideR * wUpLeg;         // rightUpperLeg
          wBuf[17] += legW * sideR * wLoLeg;         // rightLowerLeg
        }
      }

      // Select strict top-4 weights across ALL 19 bones (0..18) and normalize strictly to sum = 1.0
      let i0 = 0, i1 = 0, i2 = 0, i3 = 0;
      let w0 = -1, w1 = -1, w2 = -1, w3 = -1;
      for (let b = 0; b < bones.length; b++) {
        const wb = wBuf[b];
        if (wb <= 1e-6) continue;
        if (wb > w0) {
          w3 = w2; i3 = i2; w2 = w1; i2 = i1; w1 = w0; i1 = i0; w0 = wb; i0 = b;
        } else if (wb > w1) {
          w3 = w2; i3 = i2; w2 = w1; i2 = i1; w1 = wb; i1 = b;
        } else if (wb > w2) {
          w3 = w2; i3 = i2; w2 = wb; i2 = b;
        } else if (wb > w3) {
          w3 = wb; i3 = b;
        }
      }

      w0 = w0 > 0 ? w0 : 0;
      w1 = w1 > 0 ? w1 : 0;
      w2 = w2 > 0 ? w2 : 0;
      w3 = w3 > 0 ? w3 : 0;
      const sum = w0 + w1 + w2 + w3;
      const o4 = i * 4;
      if (sum > 1e-6) {
        const inv = 1.0 / sum;
        skinIndices[o4]     = i0;
        skinIndices[o4 + 1] = i1;
        skinIndices[o4 + 2] = i2;
        skinIndices[o4 + 3] = i3;
        skinWeights[o4]     = w0 * inv;
        skinWeights[o4 + 1] = w1 * inv;
        skinWeights[o4 + 2] = w2 * inv;
        skinWeights[o4 + 3] = w3 * inv;
      } else {
        skinIndices[o4] = 0; skinIndices[o4 + 1] = 0; skinIndices[o4 + 2] = 0; skinIndices[o4 + 3] = 0;
        skinWeights[o4] = 1; skinWeights[o4 + 1] = 0; skinWeights[o4 + 2] = 0; skinWeights[o4 + 3] = 0;
      }
    }

    geo.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(skinIndices, 4));
    geo.setAttribute('skinWeight', new THREE.Float32BufferAttribute(skinWeights, 4));

    const skMesh = new THREE.SkinnedMesh(geo, item.material);
    skMesh.name = item.name;
    skMesh.visible = item.visible;
    skMesh.frustumCulled = false;
    skMesh.castShadow = item.castShadow;
    skMesh.receiveShadow = item.receiveShadow;
    rigGroup.add(skMesh);
    skMesh.bind(skeleton);
    skinnedMeshes.push(skMesh);

    // Dispose original unbaked geometry now that baked SkinnedMesh geometry replaces it
    if (item.srcGeo && item.srcGeo !== geo && typeof item.srcGeo.dispose === 'function') {
      try { item.srcGeo.dispose(); } catch (_e) { /* noop */ }
    }
  }

  // Replace raw model children with the unified 19-bone anatomical skinned rig
  while (model.children.length > 0) {
    model.remove(model.children[0]);
  }
  model.position.set(0, 0, 0);
  model.rotation.set(0, 0, 0);
  model.scale.set(1, 1, 1);
  model.add(rigGroup);
  model.updateMatrixWorld(true);

  const hb = {};
  for (let i = 0; i < GLB_BONE_KEYS.length; i++) hb[GLB_BONE_KEYS[i]] = null;
  hb.hips = bHips;
  hb.spine = bSpine;
  hb.chest = bChest;
  hb.neck = bNeck;
  hb.head = bHead;
  hb.leftShoulder = bShL;
  hb.leftUpperArm = bUpArmL;
  hb.leftLowerArm = bLoArmL;
  hb.leftHand = bHandL;
  hb.rightShoulder = bShR;
  hb.rightUpperArm = bUpArmR;
  hb.rightLowerArm = bLoArmR;
  hb.rightHand = bHandR;
  hb.leftUpperLeg = bUpLegL;
  hb.leftLowerLeg = bLoLegL;
  hb.leftFoot = bFootL;
  hb.rightUpperLeg = bUpLegR;
  hb.rightLowerLeg = bLoLegR;
  hb.rightFoot = bFootR;

  const poseState = {};
  const poseVel = {};
  for (let i = 0; i < AUTO_RIG_CHANNELS.length; i++) {
    const ch = AUTO_RIG_CHANNELS[i];
    poseState[ch] = 0;
    poseVel[ch] = 0;
  }
  // Initialize arms immediately in relaxed heroic stance (NEVER T-pose or stiff A-pose on frame 0!)
  poseState.rArmZ = armRestDropZ + 0.14;
  poseState.lArmZ = -(armRestDropZ + 0.14);
  poseState.rElX = -0.30;
  poseState.lElX = -0.26;
  poseState.rFist = 0.24;
  poseState.lFist = 0.24;

  const thighLen = Math.max(0.18, wUpLegL[1] - wLoLegL[1]);
  const shinLen = Math.max(0.18, wLoLegL[1] - wFootL[1]);
  const ankleHeight = Math.max(0.04, wFootL[1]);
  const backDepth = clamp(-torsoMinZN * H, 0.12, 0.34);
  const soleHeelZ = Number.isFinite(footMinZ) ? clamp(footMinZ - legZ, -0.22, -0.04) : -0.067;
  const soleToeZ = Number.isFinite(footMaxZ) ? clamp(footMaxZ - legZ, 0.12, 0.36) : 0.184;

  const autoRig = {
    isRigify: false,
    rigType: 'autoRig18',
    rigGroup,
    skeleton,
    bones,
    skinnedMeshes,
    hb,
    boneMap: {
      root: rigGroup, hips: bHips, spine: bSpine, chest: bChest, neck: bNeck, head: bHead,
      shoulderL: bShL, upperArmL: bUpArmL, lowerArmL: bLoArmL, handL: bHandL,
      shoulderR: bShR, upperArmR: bUpArmR, lowerArmR: bLoArmR, handR: bHandR,
      upperLegL: bUpLegL, lowerLegL: bLoLegL, footL: bFootL,
      upperLegR: bUpLegR, lowerLegR: bLoLegR, footR: bFootR,
    },
    hipsRestY: wHips[1],
    thighLen,
    shinLen,
    ankleHeight,
    backDepth,
    soleHeelZ,
    soleToeZ,
    hasWideSleeves,
    hipWidth: legX,
    legOutComp: 0,
    armRestDropZ,
    yawFix,
    flipX,
    targetHeight: H,
    modelId: (entry && entry.id) || '',
    combatStyle: (entry && entry.combatStyle) || null,
    profile: (entry && entry.skillProfile) || 'generic',
    punchStyle: (entry && entry.id === 'sukuna-glb') ? 'sukuna_brawler'
      : ((entry && entry.skillProfile === 'sukuna') ? 'sukuna_standard'
        : ((entry && entry.skillProfile === 'gojo') ? 'gojo_standard' : null)),
    rightHandTip,
    leftHandTip,
    poseState,
    poseVel,
    // Bend elbows & wrists in the anatomical forearm plane, independent of the mesh's A-pose!
    armBasis: new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), HALF_PI - armSlopeDown),
    armBasisInv: new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), -(HALF_PI - armSlopeDown)),
    gait: createHeroGait(),
    crawlPh: 0,
    jumpSide: 1,
    jumpAge: 0,
    fallSpeed: 0,
    impact: 0,
    floorOffset: 0,
    floorDeltaHist: new Float32Array(60),
    floorDeltaIdx: 0,
    maxFloorDelta: 0,
    prevSpeed: 0,
    prevGrounded: true,
    landSquatT: 0,
    launchPitch: 0,
    brakeSettle: 0,
    turnBank: 0,
    turnRateCur: 0,
    locoVel: { bank: 0, launch: 0, brake: 0, floor: 0 },
    dashPeak: 0,
    dashElapsed: 0,
    prevDashRem: 0,
    dashSide: 1,
    dashPoseActive: false,
    walkBlend: 0,
    runBlend: 0,
    sprintBlend: 0,
    hipShiftX: 0,
    punchSnapT: 0,
    activePosture: 'idle',
    handSignR: 'relax',
    handSignL: 'relax',
    strikeKind: null,
    isKickHit: false,
    blackFlashWindow: false,
  };

  // Apply relaxed frame-0 stance immediately so the model never renders in raw A/T-pose
  applyAutoRigPoseDirect(autoRig);
  return autoRig;
}

// One cycle per left + right step. The game advances runPh from distance
// travelled after collisions, so changing speed never resets the leading foot.
function createHeroGait() {
  return {
    phase: 0, run: 0, sprint: 0, weight: 0,
    walkBlend: 0, runBlend: 0, sprintBlend: 0,
    hipY: 0, hipShiftX: 0, twist: 0, sway: 0,
    vel: { weight: 0, run: 0, sprint: 0 },
    left: { thigh: 0, knee: 0, ankle: 0, toe: 0 },
    right: { thigh: 0, knee: 0, ankle: 0, toe: 0 },
  };
}

function decayHeroGait(g, dt) {
  if (!g) return;
  if (dt > 0) {
    g.weight = clamp(springDampSub(g.weight, 0, g.vel, 'weight', 0.080, dt), 0, 1);
    g.run = clamp(springDampSub(g.run, 0, g.vel, 'run', 0.085, dt), 0, 1);
    g.sprint = clamp(springDampSub(g.sprint, 0, g.vel, 'sprint', 0.085, dt), 0, 1);
  } else {
    g.weight = g.run = g.sprint = 0;
    g.vel.weight = g.vel.run = g.vel.sprint = 0;
  }
  g.walkBlend = g.weight * (1 - g.run);
  g.runBlend = g.weight * g.run * (1 - g.sprint);
  g.sprintBlend = g.weight * g.run * g.sprint;
  g.hipShiftX = 0;
}

// Solve a two-link leg in the sagittal plane with C2 continuous stance/swing transitions
// and a C2 rational soft knee-lock cushion (eliminates stride knee-pop & heel/toe velocity kinks!).
function sampleHeroStep(out, phase, gait, stride, upper, lower, hipOffset, heelLen = 0.074, toeLen = 0.177) {
  const run = gait.run;
  const spr = gait.sprint;
  const contact = Math.min(0.52, (1.0 - 0.10 * run) / stride);
  const swing = clamp((phase - contact) / (1 - contact), 0, 1);
  const lift = Math.sin(Math.PI * swing);
  const lift2 = lift * lift;
  const reach = stride * contact;
  const front = reach * (0.43 - 0.08 * run);
  let z = front - phase * stride;
  if (phase > contact) {
    const wave = Math.sin(TAU * swing);
    // Keep exact C2 stance velocity match at swing=0 & swing=1 (wave=0) while bounding peak excursion at 15.2 m/s strides!
    const swingDamp = (0.95 + 0.42 * smootherstep(4.35, 6.20, stride)) * run;
    z += stride * (swing - wave / (TAU * (1 + swingDamp * wave * wave)));
  }
  // C2 Heel-Strike (dorsiflexion) -> Flat-Stance -> Springy Plantarflexion Toe-Off (zero derivative kink at phase=contact!)
  const heel = 0.21 * (1 - run);
  const toe = 0.56 + 0.44 * run + 0.06 * spr;
  const stanceU = clamp(phase / Math.max(1e-4, contact), 0, 1);
  const pitch = phase < contact
    ? -heel * (1 - smootherstep(0.0, 0.26, stanceU)) + toe * smootherstep(0.56, 1.0, stanceU)
    : toe + 0.16 * lift2 - (toe + heel) * smootherstep(0.28, 0.94, swing);
  // C2 smooth heel/ball roll using each hero's ACTUAL physical heel & toe lever lengths
  // (frequency-compensated toe lever lifts ankle ONLY during downward push-off, keeping flat mid-stance dead-grounded!)
  const fastStride = smootherstep(4.35, 6.15, stride);
  const effToeLen = toeLen * (1.0 + 0.10 * run + 0.24 * fastStride + 0.06 * spr);
  const sinP = Math.sin(pitch);
  const absSinSmooth = Math.max(0, Math.sqrt(sinP * sinP + 0.0016) - 0.04);
  const rollLever = lerp(heelLen, effToeLen, smootherstep(-0.14, 0.14, pitch));
  const roll = rollLever * absSinSmooth - 0.088 * (1 - Math.cos(pitch));
  // Subtle natural stance cushion so deformed soles kiss y ≈ 0 cleanly without ANY hard floorOffset snaps across 25-120 FPS!
  const stanceLift = 0.004 + 0.006 * run + 0.006 * fastStride;
  // Ground roll applies during stance/push-off and tapers smoothly during mid-air swing (C2, prevents ankle-to-hip singularity!)
  const swingGroundFade = 1.0 - 0.65 * lift2;
  const clearance = stanceLift + roll * swingGroundFade + lift2 * (0.12 + run * (0.255 + 0.085 * spr))
    * (1 + 0.50 * Math.cos(Math.PI * swing));
  const yRaw = upper + lower + gait.hipY + hipOffset - clearance;
  // Smooth C2 lower bound above hip singularity so atan2(z, y) NEVER spikes or flips even at 15.2 m/s sprint!
  const yFloor = 0.24 * (upper + lower);
  const yDy = yRaw - yFloor;
  const y = yFloor + 0.5 * (yDy + Math.sqrt(yDy * yDy + 0.0064));
  const d2 = y * y + z * z;
  const rawCos = (d2 - upper * upper - lower * lower) / (2 * upper * lower);
  // C2 rational soft knee-lock cushion (asymptotes smoothly to 0.995 with zero derivative kink or acos velocity spike!)
  const hiKnee = 0.935;
  const hiSpan = 0.060;
  let cosKnee = rawCos;
  if (cosKnee > hiKnee) {
    const e = (cosKnee - hiKnee) / hiSpan;
    cosKnee = hiKnee + hiSpan * (e / Math.sqrt(1 + e * e));
  } else if (cosKnee < -0.84) {
    const e = (-0.84 - cosKnee) / 0.10;
    cosKnee = -0.84 - 0.10 * (e / Math.sqrt(1 + e * e));
  }
  const knee = Math.acos(clamp(cosKnee, -0.94, 0.995));
  const thigh = -Math.atan2(z, y) - Math.atan2(lower * Math.sin(knee), upper + lower * Math.cos(knee));
  out.thigh = thigh;
  out.knee = knee;
  out.ankle = pitch - thigh - knee;
  // Real toe-off dorsiflexion flex during late stance + gentle swing relaxation
  out.toe = phase < contact
    ? -smootherstep(0.52, 0.98, stanceU) * (0.42 + 0.24 * run)
    : smootherstep(0.0, 0.26, swing) * (1 - smootherstep(0.26, 0.74, swing)) * 0.14;
}

function sampleHeroGait(g, p, speed, dt, upper, lower, hipWidth, compression = 0, heelLen = 0.074, toeLen = 0.177) {
  const defaultStride = 1.94
    + 2.41 * smootherstep(2.55, 7.6, speed)
    + 0.85 * smootherstep(7.6, 10.8, speed)
    + 0.95 * smootherstep(10.8, 15.2, speed);
  const stride = clamp(finite(p.heroStride, defaultStride), 1.5, 6.4);
  const phase = finite(p.runPh, g.phase + TAU * speed * dt / stride);
  g.phase = ((phase % TAU) + TAU) % TAU;
  // C2 quintic smootherstep + 60Hz sub-stepped critically damped blend transitions across idle <-> walk <-> run <-> sprint
  // Supports BOTH classic test speeds (2.55 / 7.6 / 10.8) AND Anime Legend speeds (2.85 / 10.8 / 15.2)!
  const tgtWeight = smootherstep(0.06, 1.80, speed);
  const tgtRun = p.walkMode ? 0 : smootherstep(2.90, 6.20, speed);
  const tgtSprint = p.walkMode
    ? 0
    : (p.sprinting
      ? smootherstep(7.6, 10.4, speed)
      : smootherstep(11.4, 14.6, speed));
  if (dt > 0) {
    g.weight = clamp(springDampSub(g.weight, tgtWeight, g.vel, 'weight', 0.066, dt), 0, 1);
    g.run = clamp(springDampSub(g.run, tgtRun, g.vel, 'run', 0.074, dt), 0, 1);
    g.sprint = clamp(springDampSub(g.sprint, tgtSprint, g.vel, 'sprint', 0.088, dt), 0, 1);
  } else {
    g.weight = tgtWeight;
    g.run = tgtRun;
    g.sprint = tgtSprint;
    g.vel.weight = g.vel.run = g.vel.sprint = 0;
  }
  g.walkBlend = g.weight * (1 - g.run);
  g.runBlend = g.weight * g.run * (1 - g.sprint);
  g.sprintBlend = g.weight * g.run * g.sprint;

  const ph = g.phase;
  const cycle = ph / TAU;
  // Double-frequency vertical pelvis bounce with slightly coiled, athletic running & sprinting hip center of gravity
  const walkY = -0.043 - 0.027 * Math.cos(2 * ph - 0.10);
  const runY = -0.082 - 0.022 * g.sprint - (0.068 - 0.004 * g.sprint) * Math.cos(2 * ph - 1.25);
  g.hipY = lerp(walkY, runY, g.run) - compression;
  // Lateral pelvis weight shift over the planted stance foot (eliminates rigid gliding!)
  g.hipShiftX = Math.sin(ph - 0.16) * lerp(0.026, 0.007, g.run) * g.weight;
  g.twist = -Math.cos(ph + 0.10) * (0.108 + g.run * 0.048);
  g.sway = Math.sin(ph + 0.30) * (0.044 - g.run * 0.014);
  const tilt = hipWidth * g.sway;
  const yawTravel = hipWidth * Math.sin(g.twist);
  sampleHeroStep(g.left, cycle, g, stride, upper, lower, tilt, heelLen, toeLen);
  sampleHeroStep(g.right, (cycle + 0.5) % 1, g, stride, upper, lower, -tilt, heelLen, toeLen);
  // Pelvis rotation already provides part of the stride.
  g.left.thigh -= yawTravel / (upper + lower);
  g.right.thigh += yawTravel / (upper + lower);
}

// Evaluate only the two ends of the sole after spring blending. This keeps
// a bent knee or long sandal toe from pushing the boot through the floor, including on turns.
function soleHeight(foot, height, bank, heelZ = -0.067, toeZ = 0.184) {
  _sVecA.set(0, -0.05 * height, finite(heelZ, -0.067));
  _sVecB.set(0, -0.046 * height, finite(toeZ, 0.184));
  for (let b = foot; b && b.isBone; b = b.parent) {
    _sVecA.applyQuaternion(b.quaternion).add(b.position);
    _sVecB.applyQuaternion(b.quaternion).add(b.position);
  }
  const s = Math.sin(bank), c = Math.cos(bank);
  return Math.min(_sVecA.y * c + _sVecA.x * s, _sVecB.y * c + _sVecB.x * s);
}

function applyAutoRigPoseDirect(autoRig) {
  const s = autoRig.poseState;
  const bm = autoRig.boneMap;
  const setR = (bone, rx, ry, rz) => {
    if (!bone || !bone.rotation) return;
    bone.rotation.set(finite(rx, 0), finite(ry, 0), finite(rz, 0), 'YXZ');
  };
  bm.hips.position.x = finite(s.hipX, 0);
  bm.hips.position.y = finite(autoRig.hipsRestY + s.hipY, autoRig.hipsRestY);
  setR(bm.hips,      s.hipRx, s.hipRy, s.hipRz);
  setR(bm.spine,     s.spRx,  s.spRy,  s.spRz);
  setR(bm.chest,     s.chRx,  s.chRy,  s.chRz);
  setR(bm.neck,      s.nkRx,  s.nkRy,  s.nkRz);
  setR(bm.head,      s.hdRx,  s.hdRy,  s.hdRz);
  setR(bm.shoulderR, 0,       s.rShY,  s.rShZ);
  setR(bm.shoulderL, 0,       s.lShY,  s.lShZ);
  setR(bm.upperArmR, s.rArmX, s.rArmY, s.rArmZ);
  setR(bm.lowerArmR, s.rElX,  s.rElY,  s.rElZ);
  setR(bm.handR,     s.rHandX, s.rHandY, s.rHandZ);
  setR(bm.upperArmL, s.lArmX, s.lArmY, s.lArmZ);
  setR(bm.lowerArmL, s.lElX,  s.lElY,  s.lElZ);
  setR(bm.handL,     s.lHandX, s.lHandY, s.lHandZ);
  const basis = autoRig.armBasis;
  const basisInv = autoRig.armBasisInv;
  if (bm.lowerArmR) bm.lowerArmR.quaternion.premultiply(basisInv).multiply(basis);
  if (bm.handR)     bm.handR.quaternion.premultiply(basisInv).multiply(basis);
  if (bm.lowerArmL) bm.lowerArmL.quaternion.premultiply(basis).multiply(basisInv);
  if (bm.handL)     bm.handL.quaternion.premultiply(basis).multiply(basisInv);
  setR(bm.footR,     s.rFoot, 0, 0);
  setR(bm.footL,     s.lFoot, 0, 0);
  setR(bm.upperLegR, s.rLegX, s.rLegY, s.rLegZ);
  setR(bm.lowerLegR, Math.max(0, finite(s.rKnee, 0)), 0, 0);
  setR(bm.upperLegL, s.lLegX, s.lLegY, s.lLegZ);
  setR(bm.lowerLegL, Math.max(0, finite(s.lKnee, 0)), 0, 0);
}

/**
 * Sample buttery-smooth lifelike target joint angles for BOTH:
 *  - 19-bone auto-rigged Gojo Form 1, Sukuna Form 1, Sukuna Form 2
 *  - 162-bone Rigify Gojo Form 2 (Shinjuku Battle)
 *
 * Coordinate convention (character space, facing +Z, Left = +X, Right = -X, Up = +Y):
 *   - UpperArmR: +Z drops toward torso, -Z raises out/up, -X swings forward, +Y sweeps across front
 *   - UpperArmL: -Z drops toward torso, +Z raises out/up, -X swings forward, -Y sweeps across front
 *   - LowerArmR/L: -X bends elbow anatomically forward/up, +Y(R)/-Y(L) curls inward across chest
 *   - UpperLegL/R: -X swings thigh forward, +X swings backward
 *   - LowerLegL/R: +X bends knee anatomically backward (strictly >= 0, never hyperextended!)
 */
function sampleAutoRigTargetPose(autoRig, P, t, previewPoseName, dt = 0) {
  const T = AUTO_RIG_TARGET;
  for (let i = 0; i < AUTO_RIG_CHANNELS.length; i++) {
    T[AUTO_RIG_CHANNELS[i]] = 0;
  }
  AUTO_RIG_META.activePosture = 'idle';
  AUTO_RIG_META.blackFlashWindow = false;
  AUTO_RIG_META.handSignR = 'relax';
  AUTO_RIG_META.handSignL = 'relax';
  AUTO_RIG_META.strikeKind = null;
  AUTO_RIG_META.isKickHit = false;
  AUTO_RIG_META.dashPoseActive = false;
  AUTO_RIG_META.punchSnapT = 0;

  const drop = autoRig.armRestDropZ;
  const prof = autoRig.profile;
  const legComp = finite(autoRig.legOutComp, 0);
  const safeDt = (Number.isFinite(dt) && dt > 0) ? Math.min(dt, 0.05) : 0;
  const br = Math.sin(t * 2.15);
  const br2 = Math.cos(t * 1.32);
  const microHead = Math.sin(t * 0.68);

  // Lifelike relaxed idle baseline (breathing + micro weight shift + relaxed fingers!)
  T.hipY = br * 0.007;
  T.hipRy = br2 * 0.032;
  T.hipRz = Math.sin(t * 0.90) * 0.014;
  T.spRx = 0.012 + br * 0.011;
  T.chRx = 0.010 + br * 0.015;
  T.chRy = -T.hipRy * 0.45;
  T.nkRx = -0.012 - br * 0.006;
  T.hdRx = -0.010 + Math.sin(t * 1.08) * 0.018;
  T.hdRy = microHead * 0.082;
  T.hdRz = Math.sin(t * 0.82) * 0.025;
  T.rShZ = -br * 0.014;
  T.lShZ = br * 0.014;
  T.rFist = 0.28;
  T.lFist = 0.28;

  if (prof === 'sukuna') {
    // Arrogant King of Curses relaxed heroic stance (arms naturally draped, soft bent elbows)
    T.hipRy = -0.17 + br2 * 0.030;
    T.chRy = 0.10 + br * 0.014;
    T.spRz = 0.022; T.hdRy += 0.07;
    T.hdRx = -0.035;
    T.hdRz = 0.035;
    T.rArmX = -0.06 + br * 0.018;
    T.rArmZ = drop + 0.14 - br * 0.016;
    T.rElX = -0.34; T.rElY = 0.18; T.rHandX = -0.08; T.rHandY = 0.10;
    T.lArmX = 0.12 - br * 0.023;
    T.lArmZ = -(drop + 0.14) + br * 0.016;
    T.lElX = -0.30; T.lElY = -0.16; T.lHandX = -0.08; T.lHandY = -0.10;
    T.rLegX = -0.16; T.rKnee = 0.135; T.rLegZ = -0.056 + legComp;
    T.lLegX = 0.05; T.lKnee = 0.055; T.lLegZ = 0.056 - legComp;
    T.rFoot = 0.025; T.lFoot = -0.105;
  } else if (prof === 'goku') {
    // Son Goku DBSZ confident martial-arts relaxed stance (natural arm drop, breathing open-to-fist hands, balanced boots!)
    T.hipRy = -0.14 + br2 * 0.028;
    T.chRy = 0.09 + br * 0.014;
    T.spRx = 0.025 + br * 0.012;
    T.hdRy += 0.06;
    T.hdRx = -0.018;
    T.rArmX = -0.10 + br * 0.020;
    T.rArmZ = drop + 0.05 - br * 0.016;
    T.rElX = -0.44; T.rElY = 0.20; T.rHandX = -0.06; T.rHandY = 0.08;
    T.lArmX = -0.04 - br * 0.018;
    T.lArmZ = -(drop + 0.05) + br * 0.016;
    T.lElX = -0.38; T.lElY = -0.18; T.lHandX = -0.06; T.lHandY = -0.08;
    T.rLegX = -0.08; T.rKnee = 0.14; T.rLegZ = -0.058 + legComp;
    T.lLegX = 0.06;  T.lKnee = 0.10; T.lLegZ = 0.058 - legComp;
    T.rFoot = -0.06; T.lFoot = -0.16;
    T.rFist = clamp(0.48 + 0.22 * Math.sin(t * 1.15), 0.16, 0.84);
    T.lFist = clamp(0.48 + 0.22 * Math.sin(t * 1.15 + 0.35), 0.16, 0.84);
    AUTO_RIG_META.handSignR = 'relax';
    AUTO_RIG_META.handSignL = 'relax';
  } else {
    // Gojo Satoru (Adult & Young Hidden Inventory) cool, relaxed Six Eyes poise (smooth natural arm drape, soft elbows)
    T.hipRy = 0.15 + br2 * 0.026;
    T.chRy = -0.084; T.spRz = -0.024; T.hdRy -= 0.064;
    T.hdRz = -0.032 + Math.sin(t * 0.88) * 0.018;
    T.rArmX = -0.07 + br * 0.018;
    T.rArmZ = drop + 0.16 - br * 0.015;
    T.rElX = -0.32; T.rElY = 0.16; T.rHandX = -0.06; T.rHandY = 0.08;
    T.lArmX = 0.02 - br * 0.015;
    T.lArmZ = -(drop + 0.16) + br * 0.015;
    T.lElX = -0.26; T.lElY = -0.12; T.lHandX = -0.05; T.lHandY = -0.08;
    T.rLegX = 0.045; T.rKnee = 0.06; T.rLegZ = -0.038 + legComp;
    T.lLegX = -0.15; T.lKnee = 0.12; T.lLegZ = 0.038 - legComp;
    T.rFoot = -0.105; T.lFoot = 0.03;
    if (prof === 'young_gojo') {
      T.rFist = clamp(0.26 + 0.14 * Math.sin(t * 1.25), 0.10, 0.56);
      T.lFist = clamp(0.26 + 0.14 * Math.sin(t * 1.25 + 0.42), 0.10, 0.56);
      AUTO_RIG_META.handSignR = 'relax';
      AUTO_RIG_META.handSignL = 'relax';
    }
  }

  // ---- PREVIEW SHOWCASE POSES (Character Select Studio) ----
  if (previewPoseName) {
    decayHeroGait(autoRig.gait, 0);
    autoRig.dashPeak = 0;
    autoRig.dashElapsed = 0;
    autoRig.prevDashRem = 0;
    if (previewPoseName === 'idle') {
      if (prof === 'goku') {
        // Studio showcase: smooth breathing open-to-half-fist cycle so 30-finger articulation shines!
        const cycR = 0.5 - 0.5 * Math.cos(t * 0.95);
        const cycL = 0.5 - 0.5 * Math.cos(t * 0.95 - 0.36);
        T.rFist = 0.16 + 0.62 * cycR;
        T.lFist = 0.16 + 0.62 * cycL;
        AUTO_RIG_META.handSignR = 'relax';
        AUTO_RIG_META.handSignL = 'relax';
      } else if (prof === 'young_gojo') {
        const cycR = 0.5 - 0.5 * Math.cos(t * 1.05);
        const cycL = 0.5 - 0.5 * Math.cos(t * 1.05 - 0.40);
        T.rFist = 0.12 + 0.46 * cycR;
        T.lFist = 0.12 + 0.46 * cycL;
        AUTO_RIG_META.handSignR = 'relax';
        AUTO_RIG_META.handSignL = 'relax';
      }
      return 0.095;
    }
    if (previewPoseName === 'ready') {
      const pulse = Math.sin(t * 2.9);
      if (prof === 'gojo' || prof === 'young_gojo') {
        // Gojo iconic Unlimited Void / Hidden Inventory combat showcase pose!
        T.hipY = 0.03 + pulse * 0.014;
        T.hipRy = 0.20;
        T.spRx = -0.035;
        T.chRy = -0.14;
        T.hdRy = -0.08 + Math.sin(t * 1.35) * 0.035;
        T.hdRz = -0.06;
        T.rShY = 0.12; T.rShZ = -0.06;
        T.rArmX = -1.04 + pulse * 0.025;
        T.rArmY = 0.44;
        T.rArmZ = drop - 0.20;
        T.rElX = -1.16;
        T.rElY = 0.34;
        T.rHandX = 0.14;
        T.lArmX = -0.44;
        T.lArmY = 0.14;
        T.lArmZ = -drop + 0.26;
        T.lElX = -0.34;
        T.rLegX = -0.12; T.rKnee = 0.20; T.rFoot = -0.08; T.rLegZ = -0.04 + legComp;
        T.lLegX = 0.14;  T.lKnee = 0.18; T.lFoot = -0.32; T.lLegZ = 0.04 - legComp;
        if (prof === 'young_gojo') {
          AUTO_RIG_META.handSignR = 'fist';
          AUTO_RIG_META.handSignL = 'fist';
          T.rFist = 0.98; T.lFist = 0.94;
        } else {
          AUTO_RIG_META.handSignR = 'void';
          AUTO_RIG_META.handSignL = 'open';
          T.rFist = 0.45; T.lFist = 0.12;
        }
        return 0.075;
      }
      if (prof === 'goku') {
        // Son Goku iconic Dragon Ball martial-arts combat stance (lead left guard, right fist chambered low-mid)!
        T.hipY = -0.065 + pulse * 0.012;
        T.hipRy = -0.38;
        T.spRx = 0.08;
        T.chRy = 0.20;
        T.hdRx = -0.05;
        T.hdRy = 0.22 + Math.sin(t * 1.4) * 0.03;
        T.rShY = -0.10; T.lShY = 0.16;
        T.lArmX = -1.12 + pulse * 0.03;
        T.lArmY = -0.18;
        T.lArmZ = -drop + 0.20;
        T.lElX = -0.68;
        T.lElY = -0.24;
        T.rArmX = -0.42 + pulse * 0.025;
        T.rArmY = 0.26;
        T.rArmZ = drop - 0.18;
        T.rElX = -1.48;
        T.rElY = 0.36;
        T.rLegX = 0.24;  T.rKnee = 0.34; T.rFoot = -0.52; T.rLegZ = -0.12 + legComp;
        T.lLegX = -0.34; T.lKnee = 0.42; T.lFoot = -0.08; T.lLegZ = 0.12 - legComp;
        AUTO_RIG_META.handSignR = 'fist';
        AUTO_RIG_META.handSignL = 'fist';
        T.rFist = 1.0; T.lFist = 0.96;
        return 0.075;
      }
      if (prof === 'sukuna') {
        // Sukuna menacing Malevolent Shrine / Dismantle combat showcase pose!
        T.hipY = -0.035 + pulse * 0.012;
        T.hipRy = -0.22;
        T.spRx = 0.055;
        T.chRy = -0.15;
        T.hdRx = -0.07;
        T.hdRy = 0.28 + Math.sin(t * 1.45) * 0.035;
        T.hdRz = 0.08;
        T.rShY = 0.14;
        T.rArmX = -1.22 + pulse * 0.04;
        T.rArmY = 0.22;
        T.rArmZ = drop - 0.42;
        T.rElX = -0.56;
        T.rElY = 0.24;
        T.rHandX = -0.24;
        T.lArmX = -0.48;
        T.lArmY = -0.20;
        T.lArmZ = -drop + 0.36;
        T.lElX = -0.64;
        T.lHandX = -0.22;
        T.rLegX = -0.22; T.rKnee = 0.28; T.rFoot = -0.06; T.rLegZ = -0.08;
        T.lLegX = 0.24;  T.lKnee = 0.26; T.lFoot = -0.50; T.lLegZ = 0.08;
        return 0.075;
      }
    }
    if (previewPoseName === 'wave') {
      const w = Math.sin(t * 6.2);
      const sway = Math.sin(t * 2.0);
      T.hipY = 0.008 + Math.abs(sway) * 0.008;
      T.hipRy = sway * 0.08;
      T.chRz = -0.04 - sway * 0.022;
      T.hdRz = -0.09 + w * 0.03;
      T.rShZ = -0.16;
      T.rArmX = -0.52;
      T.rArmY = 0.10;
      T.rArmZ = drop - 1.46 + w * 0.15;
      T.rElX = -0.94 + w * 0.24;
      T.rElY = 0.22;
      T.rHandZ = w * 0.18;
      T.lArmX = -0.12;
      T.lArmZ = -drop + 0.14;
      T.lElX = -0.42;
      AUTO_RIG_META.handSignR = 'open';
      T.rFist = 0.04; T.lFist = 0.22;
      return 0.075;
    }
    if (previewPoseName === 'dance') {
      const beat = t * 4.5;
      const sw = Math.sin(beat);
      const sw2 = Math.cos(beat);
      const hop = Math.abs(Math.sin(beat));
      const half = Math.sin(beat * 0.5);
      T.hipY = -0.032 + hop * 0.062;
      T.hipRy = sw * 0.22;
      T.hipRz = sw * 0.075;
      T.chRy = -sw * 0.18;
      T.chRz = -sw * 0.065;
      T.hdRy = sw * 0.14;
      T.hdRz = -sw * 0.09;
      T.rArmX = -0.66 - half * 0.40;
      T.rArmZ = drop - 0.80 + sw * 0.44;
      T.rElX = -0.76 - sw2 * 0.32;
      T.lArmX = -0.66 + half * 0.40;
      T.lArmZ = -drop + 0.80 + sw * 0.44;
      T.lElX = -0.76 + sw2 * 0.32;
      T.rLegX = -Math.max(0, sw) * 0.32;
      T.rKnee = 0.10 + (1 - hop) * 0.24 + Math.max(0, sw) * 0.22;
      T.lLegX = -Math.max(0, -sw) * 0.32;
      T.lKnee = 0.10 + (1 - hop) * 0.24 + Math.max(0, -sw) * 0.22;
      const handWave = 0.5 + 0.5 * Math.sin(beat * 0.5);
      AUTO_RIG_META.handSignR = handWave > 0.65 ? 'open' : 'relax';
      AUTO_RIG_META.handSignL = handWave < 0.35 ? 'open' : 'relax';
      T.rFist = 0.10 + 0.38 * (1 - handWave);
      T.lFist = 0.10 + 0.38 * handWave;
      return 0.065;
    }
    return 0.095;
  }

  const p = P || {};
  const skillId = (p.heroSkill && finite(p.heroSkillT, 0) > 0)
    ? p.heroSkill
    : (typeof p.poseTag === 'string' && p.poseTag ? p.poseTag : null);
  const skillDur = Math.max(0.15, finite(p.heroSkillDur, 1.0));
  const skillRem = Math.max(0, finite(p.heroSkillT, 0));
  const u = skillId ? clamp(1 - skillRem / skillDur, 0, 1) : 0;

  const shinjuku = autoRig.isRigify;
  const robed = autoRig.hasWideSleeves;

  if (skillId) {
    decayHeroGait(autoRig.gait, safeDt);
    autoRig.dashPeak = 0;
    autoRig.dashElapsed = 0;
    autoRig.prevDashRem = 0;
  }

  // ---- 1) ICONIC GOJO & SUKUNA MULTI-SECOND CHARGE-UP + UNLEASH SKILL POSES ----
  // Synchronized cleanly with anime_hero_skills.js time-freeze charge ratios!
  if (skillId === 'gojo_blue') {
    AUTO_RIG_META.activePosture = 'skill';
    AUTO_RIG_META.handSignR = 'open';
    AUTO_RIG_META.handSignL = 'relax';
    const fr = 0.46;
    const charge = smoothstep(0.0, fr, u);
    const unleash = smoothstep(fr - 0.04, fr + 0.14, u);
    const close = smoothstep(0.76, 0.96, u);
    const tremble = (u < fr) ? Math.sin(t * 28.0) * 0.016 * charge : 0;
    T.hipY = -0.03 + charge * 0.06 * (1 - close * 0.6);
    T.hipRy = lerp(0.16, 0.32, unleash);
    T.spRx = lerp(-0.04, 0.10, unleash);
    T.chRy = lerp(-0.14, -0.28, unleash) - close * 0.12;
    T.hdRy = -0.06;
    T.rShY = lerp(-0.08, 0.24, unleash);
    // Charge: draw right hand slightly back gathering Blue orb -> Unleash: thrust forward -> Close: crush inward
    T.rArmX = lerp(-0.49 - charge * 0.39, -1.58, unleash) + close * 0.72 + tremble;
    T.rArmY = lerp(0.70, 0.04, unleash) + Math.sin(u * TAU) * 0.11;
    T.rArmZ = drop + lerp(-0.10, 0.22, unleash);
    T.rElX = lerp(-1.50, -0.18, unleash) - close * 1.16;
    T.rHandX = lerp(-0.30, 0.26, unleash) - close * 0.44;
    if (close > 0.65) AUTO_RIG_META.handSignR = 'fist';
    T.lArmX = 0.22; T.lArmZ = -drop + 0.20; T.lElX = -0.44;
    T.rLegX = -0.22; T.rKnee = 0.28; T.rLegZ = -0.04 + legComp;
    T.lLegX = 0.24;  T.lKnee = 0.24; T.lLegZ = 0.04 - legComp;
    T.rFist = 0.08 + close * 0.82; T.lFist = 0.35;
    return 0.055;
  }
  if (skillId === 'gojo_red') {
    AUTO_RIG_META.activePosture = 'skill';
    AUTO_RIG_META.handSignR = 'point';
    AUTO_RIG_META.handSignL = 'relax';
    const fr = 0.50;
    const aim = smoothstep(0.0, fr * 0.85, u);
    const recoil = smoothstep(fr, fr + 0.12, u) * (1 - smoothstep(fr + 0.16, 0.90, u));
    const tremble = (u < fr) ? Math.sin(t * 32.0) * 0.014 * aim : 0;
    T.hipY = -0.035;
    T.hipRy = 0.34 * aim;
    T.spRx = -0.03 - recoil * 0.18;
    T.chRy = -0.28 * aim;
    T.hdRy = -0.08;
    T.rShY = 0.24 * aim;
    // Charge: tense extended index-finger point compressing Reversal Red -> Unleash: crisp recoil blast!
    T.rArmX = -0.53 - 0.98 * aim - recoil * 0.12 + tremble;
    T.rArmY = 0.48 - aim * 0.43;
    T.rArmZ = drop + lerp(0.02, 0.24, aim);
    T.rElX = lerp(-1.63, -0.12, aim) - recoil * 0.34;
    T.rElY = (1 - aim) * 0.26;
    T.rHandX = 0.06 - recoil * 0.22;
    T.hdRx = 0.06 + 0.14 * recoil;
    T.lArmX = 0.24; T.lArmZ = -drop + 0.24; T.lElX = -0.52;
    T.rLegX = -0.24; T.rKnee = 0.30; T.rLegZ = -0.04 + legComp;
    T.lLegX = 0.26;  T.lKnee = 0.24; T.lLegZ = 0.04 - legComp;
    T.rFist = 0.72; T.lFist = 0.38;
    return 0.05;
  }
  if (skillId === 'gojo_purple') {
    AUTO_RIG_META.activePosture = 'skill';
    AUTO_RIG_META.handSignR = 'open';
    AUTO_RIG_META.handSignL = 'open';
    // Both forms gather, hold and release at the same beats as the effect.
    const fr = purpleRelease;
    const hover = Math.sin(u * Math.PI) * 0.24 + Math.sin(t * 4.5) * 0.022;
    T.hipY = hover;
    T.rLegX = -0.34; T.rKnee = 0.62; T.rFoot = 0.28; T.rLegZ = -0.04 + legComp;
    T.lLegX = 0.18;  T.lKnee = 0.24; T.lFoot = 0.22; T.lLegZ = 0.04 - legComp;
    // Open, converge and release continuously across the freeze boundary.
    const spread = smoothstep(0, 0.18, u);
    const join = smoothstep(0.19, purpleMerge, u);
    const fire = smoothstep(fr - 0.011, fr + 0.036, u);
    const vib = Math.sin(t * 34) * 0.012 * join * (1 - fire);
    const gatherX = lerp(-0.38 * spread, -1.26, join);
    const gatherY = join * (shinjuku ? 0.37 : 0.38);
    const gatherZ = drop - spread * (shinjuku ? 1.23 : 1.12) + join * (shinjuku ? 1.20 : 1.09);
    T.spRx = -0.14 * spread + 0.20 * join - 0.18 * fire;
    T.chRy = 0.31 * fire; T.hdRy = -0.31 * fire; T.hdRx = -T.spRx * 0.65;
    T.rShZ = -0.10 * spread * (1 - join); T.lShZ = -T.rShZ;
    T.rShY = 0.13 * join; T.lShY = -0.13 * join;
    T.hipRy = 0;
    T.rArmX = lerp(gatherX, -1.48, fire) + vib;
    T.lArmX = lerp(gatherX, 0.34, fire) - vib;
    T.rArmY = lerp(gatherY, -0.19, fire); T.lArmY = -gatherY * (1 - fire);
    T.rArmZ = lerp(gatherZ, drop + 0.25, fire); T.lArmZ = lerp(-gatherZ, -drop + 0.14, fire);
    T.rElX = -0.25 - join * 0.34 + fire * 0.48; T.lElX = -0.25 - join * 0.34;
    T.rElY = 0.27 * join * (1 - fire); T.lElY = -T.rElY;
    T.rFist = 0.08 + 0.72 * fire; T.lFist = 0.08 + 0.28 * fire;
    if (fire > 0.1) { AUTO_RIG_META.handSignR = 'point'; AUTO_RIG_META.handSignL = 'relax'; }
    return 0.055;
  }
  if (skillId === 'gojo_void') {
    AUTO_RIG_META.activePosture = 'skill';
    AUTO_RIG_META.handSignR = 'void';
    AUTO_RIG_META.handSignL = 'relax';
    // Synchronized with freezeDur=2.25 / dur=3.85 (freezeRatio ~ 0.58)!
    const fr = 0.58;
    const rise = smoothstep(0.0, fr * 0.65, u) * (1 - smoothstep(0.88, 1.0, u) * 0.35);
    const expand = smoothstep(fr, fr + 0.14, u);
    T.hipY = rise * 0.24 + Math.sin(t * 3.4) * 0.022;
    T.spRx = -0.05 - expand * 0.04;
    T.chRy = -0.08;
    T.hdRx = -0.04; T.hdRy = 0.06; T.hdRz = -0.07;
    const lift = smoothstep(0, fr * 0.48, u);
    T.rShY = 0.05 * lift;
    T.rArmX = -0.18 - 0.54 * lift - expand * 0.10;
    T.hipRy = 0;
    T.rArmY = 0.49 * lift;
    T.rArmZ = drop + 0.14;
    T.rElX = -0.52 - 1.51 * lift + 0.09 * expand;
    T.rElY = 0.32 * lift;
    T.rHandX = -0.45 * lift; T.rHandY = -0.23 * lift;
    T.lArmX = -0.16; T.lArmZ = -drop + 0.18; T.lElX = -0.38;
    T.rLegX = -0.32; T.rKnee = 0.56; T.rFoot = 0.26; T.rLegZ = -0.04 + legComp;
    T.lLegX = 0.16;  T.lKnee = 0.22; T.lFoot = 0.20; T.lLegZ = 0.04 - legComp;
    T.rFist = 0.45; T.lFist = 0.25;
    return 0.068;
  }
  if (skillId === 'gojo_warp') {
    AUTO_RIG_META.activePosture = 'skill';
    const fr = 0.37;
    const coil = smoothstep(0.0, fr, u) * (1 - smoothstep(fr, fr + 0.14, u));
    const blitz = smoothstep(fr, fr + 0.16, u) * (1 - smoothstep(0.75, 1.0, u));
    T.hipY = -0.10 * coil - 0.06 * blitz;
    T.spRx = 0.18 * coil + 0.26 * blitz;
    T.chRx = 0.16 * coil + 0.22 * blitz;
    T.chRy = -0.26 * coil + 0.43 * blitz;
    T.hdRy = -0.84 * T.chRy; T.hdRx = -0.32 * blitz;
    AUTO_RIG_META.handSignR = 'fist';
    T.rArmX = -0.55 * coil - 1.48 * blitz;
    T.rArmY = 0.25 * coil - 0.24 * blitz;
    T.rArmZ = drop + 0.19;
    T.rElX = -1.10 * coil - 0.24 * blitz;
    T.lArmX = -0.65 * coil + 0.48 * blitz;
    T.lArmZ = -drop + 0.32;
    T.lElX = -0.92 * coil - 0.40 * blitz;
    T.rLegX = -0.52 * (coil + blitz); T.rKnee = 0.68 * (coil + blitz);
    T.lLegX = 0.48 * blitz - 0.24 * coil; T.lKnee = 0.38 * (coil + blitz);
    T.rFist = 0.90; T.lFist = 0.85;
    return 0.044;
  }
  if (skillId === 'gojo_teleport') {
    AUTO_RIG_META.activePosture = 'skill';
    // Canon JJK Infinity Space-Fold Teleport (freezeDur=0.36 / dur=0.95 -> freezeRatio ~ 0.38):
    // 0..0.38: iconic clasped-hands chest space-fold pose; after 0.38: cool poised arrival stance w/ shock-crouch absorb!
    const fr = 0.38;
    const fold = smootherstep(0.0, 0.14, u) * (1.0 - smootherstep(fr - 0.02, fr + 0.09, u));
    const arrive = smootherstep(fr - 0.01, fr + 0.10, u) * (1.0 - smootherstep(0.76, 1.0, u));
    const absorb = smootherstep(fr, fr + 0.11, u) * (1.0 - smootherstep(fr + 0.16, 0.78, u));
    const tremble = (u < fr) ? Math.sin(t * 36.0) * 0.010 * fold : 0;

    AUTO_RIG_META.handSignR = fold > 0.35 ? 'open' : 'relax';
    AUTO_RIG_META.handSignL = fold > 0.35 ? 'open' : 'relax';

    T.hipY = -0.042 * fold - 0.088 * absorb;
    T.hipRy = lerp(T.hipRy, 0.0, fold) + 0.24 * arrive;
    T.spRx = 0.06 * fold + 0.07 * absorb;
    T.chRx = 0.05 * fold + 0.05 * absorb;
    T.chRy = lerp(T.chRy, 0.0, fold) - 0.18 * arrive;
    T.nkRx = -0.03 * fold - 0.04 * absorb;
    T.hdRx = -0.06 * fold - 0.05 * absorb;
    T.hdRy = -0.06 * arrive;
    T.hdRz = -0.055 * arrive;

    T.rShY = 0.08 * fold + 0.06 * arrive;
    T.lShY = -0.08 * fold;
    T.rArmX = lerp(T.rArmX, -1.18 + tremble, fold) + (-0.54 - T.rArmX) * arrive;
    T.lArmX = lerp(T.lArmX, -1.18 - tremble, fold) + (0.14 - T.lArmX) * arrive;
    T.rArmY = (shinjuku ? 0.25 : 0.18) * fold + 0.18 * arrive;
    T.lArmY = -(shinjuku ? 0.25 : 0.18) * fold - 0.06 * arrive;
    T.rArmZ = drop + 0.14 * fold - 0.18 * arrive + 0.16 * (1.0 - fold - arrive);
    T.lArmZ = -(drop + 0.14 * fold + 0.12 * arrive + 0.16 * (1.0 - fold - arrive));
    T.rElX = lerp(T.rElX, -1.05, fold) + (-0.52 - T.rElX) * arrive;
    T.lElX = lerp(T.lElX, -1.05, fold) + (-0.34 - T.lElX) * arrive;
    T.rElY = (shinjuku ? 0.26 : 0.22) * fold + 0.22 * arrive;
    T.lElY = -(shinjuku ? 0.26 : 0.22) * fold - 0.12 * arrive;
    T.rHandX = -0.18 * fold;
    T.lHandX = -0.18 * fold;
    T.rFist = lerp(0.28, 0.12, fold);
    T.lFist = lerp(0.28, 0.12, fold);

    const kR = 0.24 * fold + 0.26 * arrive + 0.32 * absorb;
    const kL = 0.20 * fold + 0.22 * arrive + 0.28 * absorb;
    T.rLegX = -0.16 * fold - 0.24 * arrive - 0.14 * absorb;
    T.lLegX = 0.14 * fold + 0.22 * arrive - 0.10 * absorb;
    T.rLegZ = -0.05 * (fold + arrive) + legComp;
    T.lLegZ = 0.05 * (fold + arrive) - legComp;
    T.rKnee = kR;
    T.lKnee = kL;
    T.rFoot = -(T.rLegX + T.rKnee) * 0.85;
    T.lFoot = -(T.lLegX + T.lKnee) * 0.85;
    return 0.036;
  }
  if (skillId === 'sukuna_dismantle') {
    AUTO_RIG_META.activePosture = 'skill';
    const fr = 0.38;
    const whip = smoothstep(fr - 0.06, fr + 0.11, u);
    AUTO_RIG_META.handSignR = 'void';
    T.rFist = 0.9; T.lFist = robed ? 0.36 : 0.70;
    T.hipY = -0.025;
    T.hipRy = lerp(-0.22, 0.24, whip);
    T.chRy = lerp(-0.28, 0.38, whip);
    T.hdRx = -0.06; T.hdRy = lerp(0.24, -0.22, whip); T.hdRz = 0.08;
    T.rShY = lerp(-0.16, 0.26, whip);
    T.rArmX = lerp(-1.36, -1.24, whip);
    T.rArmY = lerp(0.63, 0.38, whip);
    T.rArmZ = drop + lerp(-0.19, 0.21, whip);
    T.rElX = lerp(-0.68, -0.14, whip);
    T.rHandX = lerp(-0.34, 0.28, whip);
    T.lArmX = 0.08; T.lArmZ = -drop + 0.12; T.lElX = -0.28;
    T.rLegX = -0.16; T.rKnee = 0.20;
    T.lLegX = 0.16;  T.lKnee = 0.16;
    return 0.045;
  }
  if (skillId === 'sukuna_cleave') {
    AUTO_RIG_META.activePosture = 'skill';
    const fr = 0.45;
    const rip = smoothstep(fr - 0.03, fr + 0.16, u);
    T.rFist = T.lFist = 0.62 - rip * 0.54;
    T.hdRx = -0.19; T.hdRz = robed ? -0.08 : 0.06;
    T.hipY = -0.075;
    T.spRx = 0.18; T.chRx = 0.16;
    T.rShY = lerp(0.22, -0.22, rip); T.lShY = lerp(-0.22, 0.22, rip);
    T.rArmX = -1.52; T.rArmY = lerp(0.68, -0.58, rip); T.rArmZ = drop - lerp(0.18, 0.90, rip); T.rElX = lerp(-0.84, -0.20, rip);
    T.lArmX = -1.14; T.lArmY = lerp(-0.68, 0.58, rip); T.lArmZ = -drop + lerp(0.18, 0.90, rip); T.lElX = lerp(-0.84, -0.20, rip);
    T.rHandX = -0.28; T.lHandX = -0.28;
    T.rLegX = -0.30; T.rKnee = 0.42;
    T.lLegX = 0.32;  T.lKnee = 0.36;
    return 0.048;
  }
  if (skillId === 'sukuna_fuga') {
    AUTO_RIG_META.activePosture = 'skill';
    // Synchronized with freezeDur=2.10 / dur=3.60 (freezeRatio ~ 0.58)!
    const fr = 0.58;
    const hover = Math.sin(u * Math.PI) * 0.12;
    T.hipY = hover;
    // Draw with the bow arm already extended, then let the string hand
    // pass the cheek as the shoulders unwind after release.
    const ready = smoothstep(0, 0.22, u);
    const draw = smoothstep(0.12, fr - 0.045, u);
    const loose = smoothstep(fr - 0.012, fr + 0.09, u);
    const tension = draw * (1 - loose);
    T.hipRy = -0.34 * draw + 0.20 * loose;
    T.chRy = -0.46 * draw + 0.31 * loose;
    T.spRx = -0.05 * draw - 0.065 * loose;
    T.hdRy = -(T.chRy + T.hipRy); T.hdRx = 0.06 * draw;
    T.lShY = -0.16 * draw; T.rShY = -0.14 * draw;
    T.lArmX = -1.44 * ready; T.lArmY = -0.28 * ready + 0.97 * draw - 0.50 * loose;
    T.lArmZ = -drop - 0.20; T.lElX = -0.46 + 0.35 * ready;
    T.rArmX = -1.28 * ready + 0.14 * draw + 1.03 * loose + Math.sin(t * 28) * 0.011 * tension;
    T.rArmY = 0.49 * ready + 0.63 * draw - 1.04 * loose;
    T.rArmZ = drop + 0.17 - 0.53 * draw;
    T.rElX = -0.52 - 0.95 * tension; T.rElY = 0.70 * tension;
    T.rHandY = -0.54 * tension; T.rFist = 0.22 + 0.64 * tension; T.lFist = 0.46;
    T.rLegX = 0.18; T.rKnee = 0.30; T.rLegZ = -0.10;
    T.lLegX = -0.24; T.lKnee = 0.28; T.lLegZ = 0.08;
    return 0.055;
  }
  if (skillId === 'sukuna_shrine') {
    AUTO_RIG_META.activePosture = 'skill';
    // Synchronized with freezeDur=2.30 / dur=3.95 (freezeRatio ~ 0.58)!
    const fr = 0.58;
    const form = smoothstep(0.0, fr * 0.55, u);
    const erupt = smoothstep(fr, fr + 0.18, u);
    T.hipY = form * 0.08 + Math.sin(t * 3.0) * 0.015;
    T.spRx = -0.05 - erupt * 0.06;
    T.chRx = -0.04 - erupt * 0.04;
    T.hdRx = lerp(-0.08, 0.075, form);
    T.hdRz = 0.12;
    AUTO_RIG_META.handSignR = AUTO_RIG_META.handSignL = 'void';
    T.hipRy = 0; T.chRy = 0;
    T.rShY = 0.07 * form; T.lShY = -T.rShY;
    T.rArmX = T.lArmX = -0.30 - 0.27 * form - 0.09 * erupt;
    T.rArmY = (robed ? 0.34 : 0.47) * form; T.lArmY = -T.rArmY;
    T.rArmZ = drop + 0.14 - 0.14 * erupt; T.lArmZ = -T.rArmZ;
    T.rElX = T.lElX = -0.56 - 1.56 * form + 0.12 * erupt;
    T.rElY = (robed ? 0.44 : 0.54) * form; T.lElY = -T.rElY;
    T.rHandX = T.lHandX = -0.45 * form;
    T.rHandY = -0.25 * form; T.lHandY = -T.rHandY;
    T.rLegZ = -0.10; T.rKnee = 0.14;
    T.lLegZ = 0.10;  T.lKnee = 0.14;
    return 0.068;
  }
  if (skillId === 'sukuna_wcs') {
    AUTO_RIG_META.activePosture = 'skill';
    // Synchronized with freezeDur=1.25 / dur=2.45 (freezeRatio ~ 0.51)!
    const fr = 0.51;
    const cleave = smoothstep(fr - 0.04, fr + 0.135, u);
    T.rFist = 0.10; T.lFist = 0.91;
    AUTO_RIG_META.handSignL = 'fist';
    T.hipY = -0.06;
    T.hipRy = lerp(-0.38, 0.46, cleave);
    T.spRx = lerp(-0.08, 0.16, cleave);
    T.chRy = lerp(-0.68, 0.86, cleave);
    T.hdRy = lerp(0.82, -1.06, cleave);
    T.rShY = lerp(-0.24, 0.32, cleave);
    T.rArmX = lerp(-1.86, -1.05, cleave);
    T.rArmY = lerp(0.66, -0.16, cleave);
    T.rArmZ = drop - lerp(0.26, 0.08, cleave);
    T.rElX = lerp(-0.38, -0.14, cleave);
    T.lArmX = -0.35; T.lArmZ = -drop + 0.44; T.lElX = -0.62;
    T.rLegX = -0.32; T.rKnee = 0.40;
    T.lLegX = 0.34;  T.lKnee = 0.34;
    return 0.046;
  }
  if (skillId === 'sukuna_teleport') {
    AUTO_RIG_META.activePosture = 'skill';
    // Canon Sukuna Shadow-Ambush Teleport (freezeDur=0.34 / dur=0.95 -> freezeRatio ~ 0.36):
    // 0..0.36: terrifying predatory crouched shadow-ambush coil; after 0.36: ruthless explosive cross-arm arrival strike!
    const fr = 0.36;
    const coil = smootherstep(0.0, 0.14, u) * (1.0 - smootherstep(fr - 0.02, fr + 0.08, u));
    const arrive = smootherstep(fr - 0.01, fr + 0.09, u) * (1.0 - smootherstep(0.76, 1.0, u));
    const slashWhip = smootherstep(fr + 0.03, fr + 0.22, u);
    const activeW = clamp(coil + arrive, 0, 1);

    AUTO_RIG_META.handSignR = (coil > 0.35 || slashWhip < 0.35) ? 'fist' : 'open';
    AUTO_RIG_META.handSignL = (coil > 0.35 || slashWhip < 0.35) ? 'fist' : 'open';

    T.hipY = -(robed ? 0.13 : 0.18) * coil - 0.042 * arrive;
    T.hipRy = -0.14 * coil - 0.24 * arrive;
    T.spRx = 0.24 * coil + 0.10 * arrive;
    T.chRx = 0.22 * coil + 0.08 * arrive;
    T.chRy = 0.10 * coil + 0.34 * arrive;
    T.nkRx = -0.14 * coil - 0.06 * arrive;
    T.hdRx = -0.24 * coil - 0.12 * arrive;
    T.hdRy = -0.10 * arrive;
    T.hdRz = 0.09 * coil + 0.07 * arrive;

    T.rShY = 0.18 * coil + lerp(0.24, -0.24, slashWhip) * arrive;
    T.lShY = -0.18 * coil + lerp(-0.24, 0.24, slashWhip) * arrive;
    const arrArmRX = lerp(-1.12, -1.34, slashWhip);
    const arrArmLX = lerp(-1.06, -1.18, slashWhip);
    const arrArmRY = lerp(0.64, -0.52, slashWhip);
    const arrArmLY = lerp(-0.64, 0.52, slashWhip);
    const arrSpread = robed ? 0.44 : 0.62;
    const arrArmRZ = drop - lerp(0.14, arrSpread, slashWhip);
    const arrArmLZ = -drop + lerp(0.14, arrSpread, slashWhip);
    const arrEl = lerp(-1.14, -0.24, slashWhip);

    T.rArmX = lerp(T.rArmX, -0.62, coil) + (arrArmRX - T.rArmX) * arrive;
    T.lArmX = lerp(T.lArmX, -0.58, coil) + (arrArmLX - T.lArmX) * arrive;
    T.rArmY = 0.16 * coil + arrArmRY * arrive;
    T.lArmY = -0.16 * coil + arrArmLY * arrive;
    T.rArmZ = lerp(T.rArmZ, drop + 0.04, coil) + (arrArmRZ - T.rArmZ) * arrive;
    T.lArmZ = lerp(T.lArmZ, -(drop + 0.04), coil) + (arrArmLZ - T.lArmZ) * arrive;
    T.rElX = lerp(T.rElX, -1.16, coil) + (arrEl - T.rElX) * arrive;
    T.lElX = lerp(T.lElX, -1.12, coil) + (arrEl - T.lElX) * arrive;
    T.rElY = 0.16 * coil + lerp(0.42, 0.12, slashWhip) * arrive;
    T.lElY = -0.16 * coil - lerp(0.42, 0.12, slashWhip) * arrive;
    T.rHandX = -0.26 * activeW;
    T.lHandX = -0.26 * activeW;
    T.rFist = clamp(0.68 * coil + lerp(0.76, 0.24, slashWhip) * arrive + 0.28 * (1.0 - activeW), 0, 1);
    T.lFist = T.rFist;

    const rLegCoil = robed ? -0.42 : -0.54;
    const rKneeCoil = robed ? 0.72 : 0.90;
    const lLegCoil = robed ? 0.26 : 0.34;
    const lKneeCoil = robed ? 0.52 : 0.64;
    T.rLegX = rLegCoil * coil - 0.28 * arrive;
    T.lLegX = lLegCoil * coil + 0.30 * arrive;
    T.rLegZ = -0.09 * activeW + legComp;
    T.lLegZ = 0.09 * activeW - legComp;
    T.rKnee = rKneeCoil * coil + 0.38 * arrive;
    T.lKnee = lKneeCoil * coil + 0.34 * arrive;
    T.rFoot = -(T.rLegX + T.rKnee) * 0.85;
    T.lFoot = -(T.lLegX + T.lKnee) * 0.85;
    return 0.036;
  }

  // ---- 1B) YOUNG GOJO (HIDDEN INVENTORY) 6 CANON SKILL POSES ----
  if (skillId === 'ygojo_max_blue') {
    AUTO_RIG_META.activePosture = 'skill';
    const fr = 0.42;
    const charge = smoothstep(0.0, fr, u);
    const unleash = smoothstep(fr - 0.04, fr + 0.14, u);
    const crush = smoothstep(0.74, 0.96, u);
    const tremble = (u < fr) ? Math.sin(t * 28.0) * 0.015 * charge : 0;
    AUTO_RIG_META.handSignR = u < fr ? 'cup' : (crush > 0.62 ? 'fist' : 'spread');
    AUTO_RIG_META.handSignL = 'relax';
    T.hipY = 0.04 + charge * 0.12 * (1 - crush * 0.5);
    T.hipRy = lerp(0.18, 0.34, unleash);
    T.spRx = lerp(-0.06, 0.08, unleash);
    T.chRy = lerp(-0.16, -0.30, unleash) - crush * 0.10;
    T.hdRy = -0.06; T.hdRz = -0.05;
    T.rShY = lerp(-0.06, 0.24, unleash);
    T.rArmX = lerp(-0.62 - charge * 0.82, -1.62, unleash) + crush * 0.58 + tremble;
    T.rArmY = lerp(0.45, 0.06, unleash) + Math.sin(u * TAU * 1.5) * 0.10;
    T.rArmZ = drop + lerp(-0.28, 0.18, unleash);
    T.rElX = lerp(-1.38, -0.16, unleash) - crush * 1.10;
    T.rHandX = lerp(-0.24, 0.24, unleash) - crush * 0.42;
    T.lArmX = 0.18; T.lArmZ = -drop + 0.18; T.lElX = -0.42;
    T.rLegX = -0.22; T.rKnee = 0.32; T.rLegZ = -0.04 + legComp;
    T.lLegX = 0.22;  T.lKnee = 0.22; T.lLegZ = 0.04 - legComp;
    T.rFist = 0.08 + crush * 0.86; T.lFist = 0.28;
    return 0.052;
  }
  if (skillId === 'ygojo_reversal_red') {
    AUTO_RIG_META.activePosture = 'skill';
    const fr = 0.48;
    const aim = smoothstep(0.0, fr * 0.86, u);
    const recoil = smoothstep(fr, fr + 0.12, u) * (1 - smoothstep(fr + 0.18, 0.90, u));
    const tremble = (u < fr) ? Math.sin(t * 32.0) * 0.013 * aim : 0;
    AUTO_RIG_META.handSignR = u < 0.22 ? 'open' : 'point';
    AUTO_RIG_META.handSignL = 'relax';
    T.hipY = -0.02;
    T.hipRy = 0.34 * aim;
    T.spRx = -0.04 - recoil * 0.18;
    T.chRy = -0.28 * aim;
    T.hdRy = -0.08; T.hdRx = 0.04 + 0.14 * recoil;
    T.rShY = 0.24 * aim;
    T.rArmX = -0.52 - 1.02 * aim - recoil * 0.12 + tremble;
    T.rArmY = 0.44 - aim * 0.40;
    T.rArmZ = drop + lerp(0.02, 0.22, aim);
    T.rElX = lerp(-1.58, -0.10, aim) - recoil * 0.32;
    T.rElY = (1 - aim) * 0.26;
    T.rHandX = 0.06 - recoil * 0.20;
    T.lArmX = 0.22; T.lArmZ = -drop + 0.22; T.lElX = -0.48;
    T.rLegX = -0.22; T.rKnee = 0.28; T.rLegZ = -0.04 + legComp;
    T.lLegX = 0.24;  T.lKnee = 0.22; T.lLegZ = 0.04 - legComp;
    T.rFist = 0.78; T.lFist = 0.32;
    return 0.048;
  }
  if (skillId === 'ygojo_honored_one') {
    AUTO_RIG_META.activePosture = 'skill';
    AUTO_RIG_META.handSignR = 'spread';
    AUTO_RIG_META.handSignL = 'spread';
    // Iconic "Throughout Heaven and Earth, I Alone Am The Honored One" arms-spread skyward levitation!
    const rise = smoothstep(0.0, 0.36, u) * (1 - smoothstep(0.86, 1.0, u) * 0.25);
    const spread = smoothstep(0.14, 0.56, u);
    T.hipY = rise * 0.36 + Math.sin(t * 2.8) * 0.028;
    T.hipRy = 0;
    T.spRx = -0.10 * rise;
    T.chRx = -0.12 * rise;
    T.nkRx = -0.14 * rise;
    T.hdRx = -0.22 * rise;
    T.hdRz = -0.08 * rise;
    T.rShZ = -0.16 * spread;
    T.lShZ = 0.16 * spread;
    T.rArmX = -0.18 * spread;
    T.lArmX = -0.18 * spread;
    T.rArmY = -0.24 * spread;
    T.lArmY = 0.24 * spread;
    T.rArmZ = drop - 0.92 * spread;
    T.lArmZ = -(drop - 0.92 * spread);
    T.rElX = -0.24 * spread;
    T.lElX = -0.24 * spread;
    T.rHandX = -0.22 * spread;
    T.lHandX = -0.22 * spread;
    T.rLegX = -0.46 * rise; T.rKnee = 0.84 * rise; T.rFoot = 0.34 * rise; T.rLegZ = -0.05 + legComp;
    T.lLegX = 0.16 * rise;  T.lKnee = 0.24 * rise; T.lFoot = 0.26 * rise; T.lLegZ = 0.05 - legComp;
    T.rFist = 0.04; T.lFist = 0.04;
    return 0.065;
  }
  if (skillId === 'ygojo_hollow_purple') {
    AUTO_RIG_META.activePosture = 'skill';
    // Primordial Hollow Purple: Left Blue + Right Red -> fuse (cup/open) -> flick violet beam (point)!
    const fr = 0.56;
    const hover = Math.sin(u * Math.PI) * 0.24 + Math.sin(t * 4.4) * 0.020;
    const spread = smoothstep(0.0, 0.22, u);
    const join = smoothstep(0.24, 0.50, u);
    const fire = smoothstep(fr - 0.02, fr + 0.06, u);
    const vib = Math.sin(t * 34.0) * 0.012 * join * (1 - fire);
    const gatherX = lerp(-0.36 * spread, -1.28, join);
    const gatherY = join * 0.38;
    const gatherZ = drop - spread * 1.12 + join * 1.08;
    AUTO_RIG_META.handSignR = fire > 0.12 ? 'point' : (join > 0.35 ? 'cup' : 'open');
    AUTO_RIG_META.handSignL = fire > 0.12 ? 'relax' : (join > 0.35 ? 'cup' : 'open');
    T.hipY = hover;
    T.spRx = -0.14 * spread + 0.18 * join - 0.16 * fire;
    T.chRy = 0.30 * fire; T.hdRy = -0.30 * fire; T.hdRx = -T.spRx * 0.65;
    T.rShZ = -0.10 * spread * (1 - join); T.lShZ = -T.rShZ;
    T.rShY = 0.14 * join; T.lShY = -0.14 * join;
    T.hipRy = 0;
    T.rArmX = lerp(gatherX, -1.50, fire) + vib;
    T.lArmX = lerp(gatherX, 0.30, fire) - vib;
    T.rArmY = lerp(gatherY, -0.18, fire); T.lArmY = -gatherY * (1 - fire);
    T.rArmZ = lerp(gatherZ, drop + 0.22, fire); T.lArmZ = lerp(-gatherZ, -drop + 0.14, fire);
    T.rElX = -0.25 - join * 0.36 + fire * 0.48; T.lElX = -0.25 - join * 0.36;
    T.rElY = 0.26 * join * (1 - fire); T.lElY = -T.rElY;
    T.rLegX = -0.34; T.rKnee = 0.62; T.rFoot = 0.28; T.rLegZ = -0.04 + legComp;
    T.lLegX = 0.18;  T.lKnee = 0.24; T.lFoot = 0.22; T.lLegZ = 0.04 - legComp;
    T.rFist = 0.08 + 0.72 * fire; T.lFist = 0.08 + 0.26 * fire;
    return 0.052;
  }
  if (skillId === 'ygojo_rct_awaken') {
    AUTO_RIG_META.activePosture = 'skill';
    const focus = smoothstep(0.0, 0.28, u) * (1 - smoothstep(0.45, 0.65, u));
    const bloom = smoothstep(0.46, 0.76, u);
    AUTO_RIG_META.handSignR = focus > 0.3 ? 'point' : 'spread';
    AUTO_RIG_META.handSignL = focus > 0.3 ? 'open' : 'spread';
    T.hipY = 0.06 + bloom * 0.10 + Math.sin(t * 3.5) * 0.014;
    T.spRx = -0.06 * bloom;
    T.hdRx = -0.10 * bloom;
    T.hdRz = -0.08 * focus;
    // Focus: right fingertips to temple activating Reverse Cursed Technique -> Bloom: serene radiant opening!
    T.rArmX = lerp(-0.32, -1.26, focus) * (1 - bloom) - 0.30 * bloom;
    T.rArmY = 0.36 * focus - 0.18 * bloom;
    T.rArmZ = drop - 0.25 * focus - 0.62 * bloom;
    T.rElX = -1.68 * focus - 0.36 * bloom;
    T.rElY = 0.42 * focus;
    T.lArmX = -0.24 * bloom;
    T.lArmZ = -(drop - 0.56 * bloom);
    T.lElX = -0.34;
    T.rFist = 0.36 * focus + 0.04 * bloom; T.lFist = 0.06;
    return 0.058;
  }
  if (skillId === 'ygojo_teleport') {
    AUTO_RIG_META.activePosture = 'skill';
    const fr = 0.38;
    const fold = smootherstep(0.0, 0.14, u) * (1.0 - smootherstep(fr - 0.02, fr + 0.09, u));
    const arrive = smootherstep(fr - 0.01, fr + 0.10, u) * (1.0 - smootherstep(0.76, 1.0, u));
    AUTO_RIG_META.handSignR = fold > 0.35 ? 'open' : 'relax';
    AUTO_RIG_META.handSignL = fold > 0.35 ? 'open' : 'relax';
    T.hipY = -0.04 * fold - 0.07 * arrive;
    T.hipRy = 0.22 * arrive;
    T.spRx = 0.06 * (fold + arrive);
    T.chRy = -0.18 * arrive;
    T.rArmX = lerp(T.rArmX, -1.18, fold) + (-0.50 - T.rArmX) * arrive;
    T.lArmX = lerp(T.lArmX, -1.18, fold) + (0.14 - T.lArmX) * arrive;
    T.rArmY = 0.24 * fold + 0.16 * arrive;
    T.lArmY = -0.24 * fold;
    T.rArmZ = drop + 0.12 * fold - 0.16 * arrive;
    T.lArmZ = -(drop + 0.12 * fold + 0.12 * arrive);
    T.rElX = lerp(T.rElX, -1.06, fold) + (-0.48 - T.rElX) * arrive;
    T.lElX = lerp(T.lElX, -1.06, fold) + (-0.34 - T.lElX) * arrive;
    T.rElY = 0.26 * fold; T.lElY = -0.26 * fold;
    T.rLegX = -0.22 * arrive; T.lLegX = 0.20 * arrive;
    T.rKnee = 0.28 * (fold + arrive); T.lKnee = 0.24 * (fold + arrive);
    return 0.036;
  }

  // ---- 1C) SON GOKU (DRAGON BALL SPARKING! ZERO) 6 CANON SKILL POSES ----
  if (skillId === 'goku_kamehameha') {
    AUTO_RIG_META.activePosture = 'skill';
    // Iconic hip-cupped Kamehameha charge (0..0.44 -> 'cup') -> explosive double-palm forward beam fire (0.44..1.0 -> 'spread')!
    const fr = 0.44;
    const chg = smoothstep(0.0, fr * 0.65, u) * (1 - smoothstep(fr - 0.02, fr + 0.07, u));
    const fire = smoothstep(fr - 0.02, fr + 0.08, u);
    const vib = Math.sin(t * 36.0) * 0.016 * (chg + fire * 0.65);
    AUTO_RIG_META.handSignR = u < fr ? 'cup' : 'spread';
    AUTO_RIG_META.handSignL = u < fr ? 'cup' : 'spread';

    T.hipY = -0.11 * chg - 0.08 * fire;
    T.hipRy = -0.58 * chg + 0.16 * fire;
    T.spRx = 0.16 * chg + 0.18 * fire;
    T.chRx = 0.12 * chg + 0.14 * fire;
    T.chRy = -0.42 * chg + 0.06 * fire;
    T.nkRx = -0.10 * (chg + fire);
    T.hdRx = -0.12 * (chg + fire);
    T.hdRy = 0.88 * chg - 0.18 * fire;

    // Charge: BOTH hands cupped together at right hip; Release: BOTH arms thrust straight forward with spread palms!
    T.rShY = -0.18 * chg + 0.22 * fire;
    T.lShY = -0.26 * chg - 0.22 * fire;
    T.rArmX = lerp(-0.34, -1.52, fire) + vib;
    T.lArmX = lerp(-0.68, -1.52, fire) - vib;
    T.rArmY = lerp(-0.22, 0.20, fire);
    T.lArmY = lerp(-0.78, -0.20, fire);
    T.rArmZ = drop + lerp(-0.08, 0.14, fire);
    T.lArmZ = -(drop + lerp(0.18, 0.14, fire));
    T.rElX = lerp(-1.38, -0.14, fire);
    T.lElX = lerp(-1.12, -0.14, fire);
    T.rElY = lerp(0.46, 0.14, fire);
    T.lElY = lerp(-0.52, -0.14, fire);
    T.rHandX = lerp(-0.42, -0.78, fire);
    T.lHandX = lerp(-0.42, -0.78, fire);
    T.rFist = u < fr ? 0.45 : 0.04; T.lFist = u < fr ? 0.45 : 0.04;

    T.rLegX = 0.30 * chg + 0.28 * fire; T.rKnee = 0.44 * (chg + fire); T.rLegZ = -0.16 + legComp;
    T.lLegX = -0.44 * chg - 0.42 * fire; T.lKnee = 0.56 * (chg + fire); T.lLegZ = 0.16 - legComp;
    T.rFoot = -(T.rLegX + T.rKnee) * 0.85;
    T.lFoot = -(T.lLegX + T.lKnee) * 0.85;
    return 0.044;
  }
  if (skillId === 'goku_kaioken_rush') {
    AUTO_RIG_META.activePosture = 'skill';
    AUTO_RIG_META.handSignR = 'fist';
    AUTO_RIG_META.handSignL = 'fist';
    const fr = 0.32;
    const ignite = smoothstep(0.0, fr, u) * (1 - smoothstep(fr, fr + 0.10, u));
    const rush = smoothstep(fr, fr + 0.12, u) * (1 - smoothstep(0.78, 1.0, u));
    const flurry = Math.sin(t * 28.0) * rush;
    T.hipY = -0.14 * ignite - 0.06 * rush;
    T.spRx = -0.10 * ignite + 0.28 * rush;
    T.chRx = -0.08 * ignite + 0.24 * rush;
    T.chRy = flurry * 0.48;
    T.hdRx = -0.16 * ignite - 0.30 * rush;
    T.hdRy = -flurry * 0.38;
    T.rArmX = 0.28 * ignite + (-1.28 - flurry * 0.45) * rush;
    T.lArmX = 0.28 * ignite + (-1.28 + flurry * 0.45) * rush;
    T.rArmZ = drop - 0.36 * ignite + 0.12 * rush;
    T.lArmZ = -(drop - 0.36 * ignite + 0.12 * rush);
    T.rElX = -1.16 * ignite + (-0.42 - Math.max(0, -flurry) * 0.85) * rush;
    T.lElX = -1.16 * ignite + (-0.42 - Math.max(0, flurry) * 0.85) * rush;
    T.rLegX = -0.34 * (ignite + rush); T.rKnee = 0.56 * (ignite + rush); T.rLegZ = -0.16 + legComp;
    T.lLegX = 0.32 * rush - 0.24 * ignite; T.lKnee = 0.52 * (ignite + rush); T.lLegZ = 0.16 - legComp;
    T.rFist = 1.0; T.lFist = 1.0;
    return 0.036;
  }
  if (skillId === 'goku_ssj_surge') {
    AUTO_RIG_META.activePosture = 'skill';
    AUTO_RIG_META.handSignR = 'fist';
    AUTO_RIG_META.handSignL = 'fist';
    // Iconic Dragon Ball Super Saiyan power-up roar: fists clenched at sides, deep wide stance -> erupt skyward!
    const fr = 0.54;
    const charge = smoothstep(0.0, 0.22, u) * (1 - smoothstep(fr, fr + 0.14, u));
    const burst = smoothstep(fr - 0.02, fr + 0.12, u);
    const vib = Math.sin(t * 42.0) * 0.018 * (charge + burst * 0.5);
    T.hipY = -0.13 * charge + 0.10 * burst;
    T.hipRy = 0;
    T.spRx = 0.16 * charge - 0.14 * burst;
    T.chRx = 0.14 * charge - 0.16 * burst;
    T.nkRx = -0.14 * charge - 0.14 * burst;
    T.hdRx = -0.22 * charge - 0.24 * burst;
    T.rShZ = 0.10 * charge - 0.16 * burst;
    T.lShZ = -0.10 * charge + 0.16 * burst;
    T.rArmX = -0.32 * charge + 0.36 * burst + vib;
    T.lArmX = -0.32 * charge + 0.36 * burst - vib;
    T.rArmZ = drop - 0.22 * charge - 0.44 * burst;
    T.lArmZ = -(drop - 0.22 * charge - 0.44 * burst);
    T.rElX = -1.24 * charge - 0.68 * burst;
    T.lElX = -1.24 * charge - 0.68 * burst;
    T.rElY = 0.28 * charge; T.lElY = -0.28 * charge;
    T.rLegX = -0.34 * charge - 0.14 * burst; T.rKnee = 0.58 * charge + 0.22 * burst; T.rLegZ = -0.20 + legComp;
    T.lLegX = -0.34 * charge - 0.14 * burst; T.lKnee = 0.58 * charge + 0.22 * burst; T.lLegZ = 0.20 - legComp;
    T.rFoot = -(T.rLegX + T.rKnee) * 0.85;
    T.lFoot = -(T.lLegX + T.lKnee) * 0.85;
    T.rFist = 1.0; T.lFist = 1.0;
    return 0.045;
  }
  if (skillId === 'goku_spirit_bomb') {
    AUTO_RIG_META.activePosture = 'skill';
    AUTO_RIG_META.handSignR = 'spread';
    AUTO_RIG_META.handSignL = 'spread';
    // Iconic Genki Dama: BOTH arms stretched skyward gathering universal Ki (0..0.64) -> explosive downward hurl!
    const fr = 0.64;
    const gather = smoothstep(0.0, 0.22, u) * (1 - smoothstep(fr - 0.02, fr + 0.09, u));
    const hurl = smoothstep(fr - 0.02, fr + 0.10, u);
    const vib = Math.sin(t * 26.0) * 0.012 * gather;
    T.hipY = 0.16 * gather + 0.06 * hurl + Math.sin(t * 3.0) * 0.018;
    T.hipRy = 0;
    T.spRx = -0.10 * gather + 0.24 * hurl;
    T.chRx = -0.10 * gather + 0.22 * hurl;
    T.nkRx = -0.12 * gather - 0.12 * hurl;
    T.hdRx = -0.24 * gather - 0.18 * hurl;
    T.rShZ = -0.22 * gather; T.lShZ = 0.22 * gather;
    // Arms straight up overhead during gather (-2.75 rad / drop - 2.35), crashing forward-down during hurl!
    T.rArmX = lerp(-2.72, -1.08, hurl) + vib;
    T.lArmX = lerp(-2.72, -1.08, hurl) - vib;
    T.rArmZ = drop - lerp(0.54, 0.10, hurl);
    T.lArmZ = -(drop - lerp(0.54, 0.10, hurl));
    T.rElX = lerp(-0.18, -0.24, hurl);
    T.lElX = lerp(-0.18, -0.24, hurl);
    T.rHandX = -0.35 * gather - 0.45 * hurl;
    T.lHandX = -0.35 * gather - 0.45 * hurl;
    T.rFist = 0.02; T.lFist = 0.02;
    T.rLegX = -0.24 * gather - 0.26 * hurl; T.rKnee = 0.36 * gather + 0.34 * hurl; T.rLegZ = -0.12 + legComp;
    T.lLegX = 0.16 * gather + 0.24 * hurl;  T.lKnee = 0.22 * gather + 0.28 * hurl; T.lLegZ = 0.12 - legComp;
    return 0.052;
  }
  if (skillId === 'goku_ki_volley') {
    AUTO_RIG_META.activePosture = 'skill';
    // Rapid-fire machine-gun alternating Ki blasts!
    const alt = Math.sin(t * 24.0);
    AUTO_RIG_META.handSignR = alt < 0 ? 'spread' : 'open';
    AUTO_RIG_META.handSignL = alt >= 0 ? 'spread' : 'open';
    T.hipY = -0.05;
    T.spRx = 0.10; T.chRx = 0.08;
    T.chRy = alt * 0.34;
    T.hdRy = -alt * 0.26;
    T.rArmX = -1.28 - alt * 0.38;
    T.lArmX = -1.28 + alt * 0.38;
    T.rArmZ = drop + 0.06;
    T.lArmZ = -(drop + 0.06);
    T.rElX = -0.44 - Math.max(0, -alt) * 0.72;
    T.lElX = -0.44 - Math.max(0, alt) * 0.72;
    T.rHandX = -0.62; T.lHandX = -0.62;
    T.rLegX = -0.24; T.rKnee = 0.34; T.rLegZ = -0.12 + legComp;
    T.lLegX = 0.22;  T.lKnee = 0.28; T.lLegZ = 0.12 - legComp;
    T.rFist = 0.04; T.lFist = 0.04;
    return 0.032;
  }
  if (skillId === 'goku_instant_transmission') {
    AUTO_RIG_META.activePosture = 'skill';
    // Iconic Shunkan Idō: 2 fingers (index + middle) pressed right to forehead -> Z-Vanish arrival stance!
    const fr = 0.42;
    const focus = smootherstep(0.0, 0.16, u) * (1.0 - smootherstep(fr - 0.02, fr + 0.08, u));
    const arrive = smootherstep(fr - 0.01, fr + 0.10, u) * (1.0 - smootherstep(0.76, 1.0, u));
    AUTO_RIG_META.handSignR = focus > 0.30 ? 'void' : 'fist';
    AUTO_RIG_META.handSignL = 'fist';
    T.hipY = -0.02 * focus - 0.08 * arrive;
    T.hipRy = -0.10 * focus - 0.30 * arrive;
    T.spRx = 0.04 * focus + 0.10 * arrive;
    T.chRy = 0.16 * arrive;
    T.hdRx = 0.04 * focus - 0.04 * arrive;
    T.hdRy = 0.10 * focus + 0.16 * arrive;
    // Right hand raised neatly to brow with index+middle fingers extended
    T.rShY = 0.10 * focus;
    T.rArmX = lerp(T.rArmX, -1.24, focus) + (-0.52 - T.rArmX) * arrive;
    T.rArmY = 0.56 * focus + 0.18 * arrive;
    T.rArmZ = drop - 0.16 * focus - 0.18 * arrive;
    T.rElX = lerp(T.rElX, -1.86, focus) + (-1.34 - T.rElX) * arrive;
    T.rElY = 0.44 * focus + 0.28 * arrive;
    T.rHandX = -0.22 * focus;
    // Left arm balanced out / guard on arrival
    T.lArmX = lerp(T.lArmX, -0.28, focus) + (-1.08 - T.lArmX) * arrive;
    T.lArmZ = -(drop - 0.18 * focus - 0.18 * arrive);
    T.lElX = lerp(T.lElX, -0.62, focus) + (-0.72 - T.lElX) * arrive;
    T.rLegX = 0.20 * arrive; T.rKnee = 0.30 * arrive + 0.14 * focus;
    T.lLegX = -0.30 * arrive; T.lKnee = 0.36 * arrive + 0.14 * focus;
    T.rFist = focus > 0.30 ? 0.55 : 0.94; T.lFist = 0.86;
    return 0.036;
  }

  // ---- 2) EXPLOSIVE 6-HIT JJK & SAIYAN PUNCH + KICK MARTIAL ARTS CHOREOGRAPHY ----
  const atk = Math.max(0, finite(p.atk, 0));
  if (atk > 0) {
    decayHeroGait(autoRig.gait, safeDt);
    autoRig.dashPeak = 0;
    autoRig.dashElapsed = 0;
    autoRig.prevDashRem = 0;
    const atkDur = Math.max(0.08, finite(p.atkDur, 0.24));
    const au = clamp(1 - atk / atkDur, 0, 1);
    const isUnarmed = p.unarmedAtk !== false;
    const hitIdx = ((p.combo | 0) % 6 + 6) % 6;
    const isGojoF2Brawler = (!!autoRig.isRigify || !!autoRig.isYoungGojo) && isUnarmed;
    const isGokuBrawler = !!autoRig.isGoku && isUnarmed;
    const isSukunaF1Brawler = autoRig.modelId === 'sukuna-glb' && isUnarmed;
    const fierce = prof === 'sukuna' || prof === 'goku';
    const looseSleeves = autoRig.hasWideSleeves;
    AUTO_RIG_META.punchStyle = isGokuBrawler
      ? 'goku_martial'
      : (isGojoF2Brawler
        ? 'gojo_martial'
        : (isSukunaF1Brawler ? 'sukuna_brawler' : (fierce ? 'sukuna_standard' : 'gojo_standard')));

    // --- KICK 1 (hitIdx === 2): High Spinning Roundhouse Kick ---
    if (hitIdx === 2) {
      AUTO_RIG_META.activePosture = 'kick';
      AUTO_RIG_META.strikeKind = 'roundhouse_kick';
      AUTO_RIG_META.isKickHit = true;
      AUTO_RIG_META.handSignR = 'fist';
      AUTO_RIG_META.handSignL = 'fist';

      const chamber = smootherstep(0.0, 0.11, au) * (1.0 - smootherstep(0.12, 0.22, au));
      const extend = smootherstep(0.09, 0.21, au) * (1.0 - smootherstep(0.54, 0.86, au));
      const kickEnv = smootherstep(0.0, 0.13, au) * (1.0 - smootherstep(0.62, 0.96, au));
      const retract = smootherstep(0.54, 0.90, au);
      AUTO_RIG_META.punchSnapT = clamp(extend, 0, 1);

      // Planted left support leg + open turning pelvis + clean counterweight torso lean
      T.hipX = 0.045 * kickEnv;
      T.hipY = -0.052 * kickEnv;
      T.hipRx = -0.05 * kickEnv;
      T.hipRy = (looseSleeves ? 0.74 : 0.85) * kickEnv;
      T.hipRz = -(looseSleeves ? 0.16 : 0.24) * kickEnv;

      T.spRx = -0.04 * kickEnv;
      T.spRy = -0.14 * kickEnv;
      T.spRz = -(looseSleeves ? 0.14 : 0.20) * kickEnv;
      T.chRx = 0.04 * kickEnv;
      T.chRy = -0.26 * kickEnv;
      T.chRz = -(looseSleeves ? 0.12 : 0.18) * kickEnv;
      T.nkRx = 0.04 * kickEnv;
      T.hdRx = 0.02 * kickEnv;
      T.hdRy = -(T.hipRy + T.spRy + T.chRy) * 0.94;
      T.hdRz = -(T.hipRz + T.spRz + T.chRz) * 0.72;

      // Guard fists tucked cleanly near chest/chin with realistic kicking counterweight
      T.lShY = -0.12 * kickEnv;
      T.rShY = 0.14 * kickEnv;
      T.lArmX = lerp(T.lArmX, -0.96, kickEnv);
      T.lArmY = lerp(T.lArmY, -0.34, kickEnv);
      T.lArmZ = lerp(T.lArmZ, -(drop + 0.12), kickEnv);
      T.lElX = lerp(T.lElX, -1.58, kickEnv);
      T.lElY = lerp(T.lElY, -0.44, kickEnv);
      T.rArmX = lerp(T.rArmX, -0.78 - 0.18 * chamber, kickEnv);
      T.rArmY = lerp(T.rArmY, 0.24 - 0.36 * extend, kickEnv);
      T.rArmZ = lerp(T.rArmZ, drop - (looseSleeves ? 0.18 : 0.28) * extend, kickEnv);
      T.rElX = lerp(T.rElX, -1.48 + 0.28 * extend, kickEnv);
      T.rElY = lerp(T.rElY, 0.36, kickEnv);
      T.rHandX = -0.06 * kickEnv;
      T.lHandX = -0.06 * kickEnv;
      T.rFist = T.lFist = clamp(0.32 + 0.68 * kickEnv, 0, 1);
      if (kickEnv < 0.30) AUTO_RIG_META.handSignR = AUTO_RIG_META.handSignL = 'relax';

      // Planted left support leg (micro-bent knee ~0.18, flat grounded foot)
      T.lLegX = lerp(T.lLegX, -0.09, kickEnv);
      T.lLegY = -T.hipRy * 0.62;
      T.lLegZ = (looseSleeves ? 0.14 : 0.22) * kickEnv - legComp;
      T.lKnee = lerp(T.lKnee, 0.18, kickEnv);
      T.lFoot = -(T.lLegX + T.lKnee) * 0.92;

      // RIGHT kicking leg: chambers bent (0..0.15) then whips high forward-outward & snaps straight (0.22..0.54)!
      const kickPitch = looseSleeves ? -1.28 : (fierce ? -1.64 : -1.58);
      const kickAbduct = looseSleeves ? 0.26 : 0.34;
      const rKickKnee = lerp(1.42 * chamber + 0.34 * retract, 0.14, extend);
      T.rLegX = lerp(T.rLegX, lerp(kickPitch * 0.78, kickPitch, extend), kickEnv);
      T.rLegY = -(looseSleeves ? 0.60 : 0.76) * kickEnv;
      T.rLegZ = lerp(T.rLegZ, kickAbduct * extend + legComp, kickEnv);
      T.rKnee = lerp(T.rKnee, rKickKnee, kickEnv);
      T.rFoot = lerp(T.rFoot, 0.38 * extend + 0.18 * chamber, kickEnv);
      T.rToe = 0.16 * extend;
      return 0.017 + 0.016 * retract;
    }

    // --- KICK 2 (hitIdx === 4): Acrobatic Jumping Axe / Snap Kick ---
    if (hitIdx === 4) {
      AUTO_RIG_META.activePosture = 'kick';
      AUTO_RIG_META.strikeKind = 'jump_axe_kick';
      AUTO_RIG_META.isKickHit = true;
      AUTO_RIG_META.handSignR = 'fist';
      AUTO_RIG_META.handSignL = 'fist';

      const takeoffDip = Math.sin(Math.PI * clamp(au / 0.08, 0, 1));
      const hopArc = smootherstep(0.06, 0.22, au) * (1.0 - smootherstep(0.56, 0.92, au));
      const landAbsorb = smootherstep(0.86, 0.95, au) * (1.0 - smootherstep(0.95, 1.0, au));
      const airEnv = smootherstep(0.04, 0.14, au) * (1.0 - smootherstep(0.68, 0.94, au));
      const slamProg = smootherstep(0.22, 0.36, au);
      const axeRaise = airEnv * (1.0 - slamProg);
      const axeSlam = airEnv * slamProg;
      const retract = smootherstep(0.58, 0.94, au);
      AUTO_RIG_META.punchSnapT = clamp(Math.max(axeRaise * 0.88, axeSlam), 0, 1);

      // Crisp athletic airborne hop (+0.23..+0.27m across 0.08..0.68), landing softly by 0.95!
      T.hipY = -0.042 * takeoffDip + (looseSleeves ? 0.23 : 0.27) * hopArc - 0.038 * landAbsorb;
      T.hipRy = -0.26 * airEnv;
      T.hipRz = 0.08 * airEnv;
      T.spRx = (-0.14 * axeRaise + 0.24 * axeSlam) + 0.08 * landAbsorb;
      T.chRx = (-0.12 * axeRaise + 0.22 * axeSlam) + 0.06 * landAbsorb;
      T.chRy = -0.16 * axeRaise + 0.34 * axeSlam;
      T.chRz = 0.08 * axeSlam;
      T.nkRx = -(T.spRx + T.chRx) * 0.36;
      T.hdRx = -(T.spRx + T.chRx) * 0.56;
      T.hdRy = -(T.hipRy + T.chRy) * 0.86;
      T.hdRz = -0.08 * airEnv;

      // Dynamic counter-swinging arms (lift on overhead raise -> whip sharply on downward axe slam)
      T.rShZ = -0.10 * axeRaise + 0.04 * axeSlam;
      T.lShZ = 0.08 * axeRaise;
      T.rArmX = lerp(T.rArmX, lerp(-0.96, 0.56, slamProg), airEnv);
      T.rArmY = lerp(T.rArmY, lerp(0.18, -0.22, slamProg), airEnv);
      T.rArmZ = lerp(T.rArmZ, drop - lerp(0.42, 0.24, slamProg), airEnv);
      T.rElX = lerp(T.rElX, lerp(-0.76, -1.08, slamProg), airEnv);
      T.rElY = 0.24 * airEnv;

      T.lArmX = lerp(T.lArmX, lerp(-0.74, -0.68, slamProg), airEnv);
      T.lArmY = lerp(T.lArmY, lerp(-0.14, -0.36, slamProg), airEnv);
      T.lArmZ = lerp(T.lArmZ, -drop + lerp(0.36, -0.08, slamProg), airEnv);
      T.lElX = lerp(T.lElX, lerp(-0.88, -1.46, slamProg), airEnv);
      T.lElY = -0.34 * airEnv;
      T.rFist = T.lFist = clamp(0.32 + 0.68 * airEnv, 0, 1);
      if (airEnv < 0.30) AUTO_RIG_META.handSignR = AUTO_RIG_META.handSignL = 'relax';

      // Right trailing knee tucked cleanly airborne (rLegX ~ -0.58, rKnee ~ 1.38)
      T.rLegX = lerp(T.rLegX, -0.58, airEnv) - 0.14 * landAbsorb;
      T.rLegZ = lerp(T.rLegZ, -0.06 + legComp, airEnv);
      T.rKnee = lerp(T.rKnee, 1.38, airEnv) + 0.28 * landAbsorb;
      T.rFoot = lerp(T.rFoot, 0.32, airEnv) - 0.14 * landAbsorb;

      // LEFT kicking leg: whips high overhead (0.14..0.24: -1.85 / -1.38 Sukuna F2) then slams downward aggressively (0.24..0.52)!
      const peakAxeX = looseSleeves ? -1.38 : -1.85;
      const slamAxeX = looseSleeves ? -0.68 : -0.78;
      T.lLegX = lerp(T.lLegX, lerp(peakAxeX, slamAxeX, slamProg), airEnv) - 0.14 * landAbsorb;
      T.lLegZ = lerp(T.lLegZ, 0.08 - legComp, airEnv);
      T.lKnee = lerp(T.lKnee, lerp(0.22, 0.10, slamProg), airEnv) + 0.28 * landAbsorb;
      T.lFoot = lerp(T.lFoot, lerp(0.30, -0.26, slamProg), airEnv) - 0.14 * landAbsorb;
      return 0.018 + 0.018 * retract;
    }

    // --- KICK 3 FINISHER (hitIdx === 5): 360° Airborne Spinning Black Flash Heel/Roundhouse Finisher Kick ---
    if (hitIdx === 5) {
      AUTO_RIG_META.activePosture = 'kick';
      AUTO_RIG_META.strikeKind = 'bf_spin_kick';
      AUTO_RIG_META.isKickHit = true;
      AUTO_RIG_META.handSignR = 'fist';
      AUTO_RIG_META.handSignL = 'fist';
      AUTO_RIG_META.blackFlashWindow = isUnarmed && au >= 0.22 && au <= 0.58;

      const takeoffDip = Math.sin(Math.PI * clamp(au / 0.06, 0, 1));
      const hopArc = smootherstep(0.04, 0.18, au) * (1.0 - smootherstep(0.58, 0.92, au));
      const landAbsorb = smootherstep(0.86, 0.95, au) * (1.0 - smootherstep(0.95, 1.0, au));
      const chamber = smootherstep(0.0, 0.12, au) * (1.0 - smootherstep(0.12, 0.22, au));
      const extend = smootherstep(0.09, 0.21, au) * (1.0 - smootherstep(0.55, 0.86, au));
      const airEnv = smootherstep(0.04, 0.15, au) * (1.0 - smootherstep(0.66, 0.94, au));
      const retract = smootherstep(0.56, 0.92, au);
      AUTO_RIG_META.punchSnapT = clamp(extend, 0, 1);

      // Explosive spring hop (+0.24m) + full 360° hip/torso rotational whip landing cleanly at TAU (0° forward)!
      const spin360 = smootherstep(0.04, 0.66, au) * TAU;
      T.hipY = -0.045 * takeoffDip + (looseSleeves ? 0.22 : 0.25) * hopArc - 0.042 * landAbsorb;
      T.hipRx = -0.06 * extend;
      T.hipRy = spin360;
      T.hipRz = -(looseSleeves ? 0.16 : 0.24) * extend;

      T.spRx = -0.05 * extend + 0.08 * landAbsorb;
      T.spRy = 0.22 * extend;
      T.spRz = -(looseSleeves ? 0.14 : 0.22) * extend;
      T.chRx = 0.05 * extend + 0.06 * landAbsorb;
      T.chRy = 0.34 * extend;
      T.chRz = -(looseSleeves ? 0.12 : 0.20) * extend;
      T.nkRx = 0.03 * extend;
      T.hdRx = 0.02 * extend;
      T.hdRy = -(T.spRy + T.chRy) * 0.85;
      T.hdRz = -(T.hipRz + T.spRz + T.chRz) * 0.72;

      // Tight rotational guard fists counter-whipping with the 360° tornado kick
      T.lShY = -0.16 * airEnv;
      T.rShY = 0.18 * airEnv;
      T.lArmX = lerp(T.lArmX, -1.04, airEnv);
      T.lArmY = lerp(T.lArmY, -0.44, airEnv);
      T.lArmZ = lerp(T.lArmZ, -(drop + 0.08), airEnv);
      T.lElX = lerp(T.lElX, -1.62, airEnv);
      T.lElY = lerp(T.lElY, -0.48, airEnv);

      T.rArmX = lerp(T.rArmX, -0.82, airEnv);
      T.rArmY = lerp(T.rArmY, 0.32 - 0.48 * extend, airEnv);
      T.rArmZ = lerp(T.rArmZ, drop - (looseSleeves ? 0.20 : 0.34) * extend, airEnv);
      T.rElX = lerp(T.rElX, -1.46 + 0.32 * extend, airEnv);
      T.rElY = lerp(T.rElY, 0.40, airEnv);
      T.rFist = T.lFist = clamp(0.32 + 0.68 * airEnv, 0, 1);
      if (airEnv < 0.30) AUTO_RIG_META.handSignR = AUTO_RIG_META.handSignL = 'relax';

      // Left leg tucked cleanly airborne underneath the tornado spin
      T.lLegX = lerp(T.lLegX, -0.52, airEnv) - 0.14 * landAbsorb;
      T.lLegZ = lerp(T.lLegZ, 0.08 - legComp, airEnv);
      T.lKnee = lerp(T.lKnee, 1.34, airEnv) + 0.28 * landAbsorb;
      T.lFoot = lerp(T.lFoot, 0.30, airEnv) - 0.14 * landAbsorb;

      // RIGHT kicking leg snaps dead-straight outward at peak Black Flash impact (au = 0.22..0.55)!
      const spinKickPitch = looseSleeves ? -1.34 : -1.62;
      const spinKickAbduct = looseSleeves ? 0.26 : 0.34;
      const rSpinKnee = lerp(1.36 * chamber + 0.32 * retract, 0.10, extend);
      T.rLegX = lerp(T.rLegX, lerp(spinKickPitch * 0.76, spinKickPitch, extend), airEnv) - 0.14 * landAbsorb;
      T.rLegY = -(looseSleeves ? 0.36 : 0.46) * extend;
      T.rLegZ = lerp(T.rLegZ, spinKickAbduct * extend + legComp, airEnv);
      T.rKnee = lerp(T.rKnee, rSpinKnee, airEnv) + 0.28 * landAbsorb;
      T.rFoot = lerp(T.rFoot, 0.40 * extend + 0.18 * chamber, airEnv) - 0.14 * landAbsorb;
      T.rToe = 0.18 * extend;
      return 0.017 + 0.018 * retract;
    }

    // --- PUNCHES (hitIdx === 0: jab, hitIdx === 1: cross, hitIdx === 3: bf_punch — 100% Wave 38-41 faithful!) ---
    AUTO_RIG_META.activePosture = 'punch';
    AUTO_RIG_META.handSignR = 'fist';
    AUTO_RIG_META.handSignL = 'fist';
    AUTO_RIG_META.strikeKind = hitIdx === 0 ? 'jab' : (hitIdx === 1 ? 'cross' : 'bf_punch');
    AUTO_RIG_META.isKickHit = false;
    AUTO_RIG_META.blackFlashWindow = isUnarmed && hitIdx === 3 && au >= 0.16 && au <= 0.56;

    // Blazing JJK timing: rapid chamber (0..0.11) -> explosive snap to 100% dead-straight full extension
    // across au = 0.18..0.52 (locked straight forward right at au = 0.24..0.34 impact hit-stop!) -> snappy retract.
    const left = isGojoF2Brawler ? hitIdx === 0 : hitIdx === 1;
    const side = left ? -1 : 1;
    const hook = hitIdx === 1;
    const uppercut = false;
    const hammer = false;
    const finish = hitIdx === 3;
    const wrap = looseSleeves;

    const coil = Math.sin(Math.PI * clamp(au / 0.11, 0, 1));
    const drive = smootherstep(0.020, 0.175, au);
    const retract = smootherstep(finish ? 0.54 : 0.49, 0.86, au);
    const strike = drive * (1 - retract);
    const guard = 1 - smootherstep(0.74, 1.0, au);
    const settle = Math.sin(Math.PI * retract);
    AUTO_RIG_META.punchSnapT = clamp(strike, 0, 1);

    // Deeper pelvis + spine + chest corkscrew torque for unmistakable weight & kinetic punch force
    const turn = (finish ? 0.92 : hook ? 0.78 : uppercut ? 0.50 : 0.54) + (fierce ? 0.12 : 0);
    const torque = (turn * strike - (finish ? 0.36 : 0.20) * coil + 0.09 * settle);
    T.hipX = side * 0.018 * strike;
    T.hipRy = side * torque * 0.40;
    T.spRy = side * torque * 0.20;
    T.chRy = side * torque * 0.42;
    T.hipY = -(fierce ? 0.092 : 0.064) * guard - (finish || uppercut ? 0.072 : 0.028) * coil
      + (uppercut ? 0.068 : -0.022 * finish) * strike - 0.018 * settle;
    const lean = (uppercut ? -0.070 : finish ? 0.34 : hammer ? 0.30 : 0.17) * strike
      + (fierce ? 0.095 : 0.045) * guard + 0.11 * coil;
    T.spRx = lean * 0.54;
    T.chRx = lean * 0.46;
    T.chRz = side * (0.075 * coil - (hook ? 0.125 : finish ? 0.065 : 0.052) * strike);
    T.hdRy = -side * torque * 0.96;
    T.nkRx = -lean * 0.44;
    T.hdRx = -lean * 0.50 + (fierce ? -0.02 : 0.05) * guard;
    T.hdRz = -T.chRz * 0.72;

    // Explosive shoulder drive-through & 100% dead-straight lock on jabs/Black Flash finisher (fistZ > 0.44m!)
    const reach = (finish ? 0.32 : hook ? 0.22 : 0.23) * strike;
    const spread = (hook ? 0.32 : hammer ? 0.26 : 0.030) * strike;
    const elbow = uppercut ? -0.92 : hook ? -0.64 : hammer ? -0.46 : -0.04;
    const pitch = uppercut ? -1.30 : hook ? -1.28 : hammer ? -1.22 : -1.58;
    const hitX = lerp(-0.46 * guard, pitch - lean, strike) + coil * (hammer ? -0.96 : 0.12);
    // Cancel torso + clavicle yaw so knuckles drive dead-straight along the +Z attack line even on Hit 3!
    const hitY = -torque - reach + (hook ? 0.36 : hammer ? 0.34 : 0.15) * strike - 0.14 * coil;
    const hitZ = drop + 0.155 + 0.115 * strike - spread - 0.16 * coil;
    const hitEl = lerp(-0.34 - guard * 1.24, elbow, strike);
    const hitIn = (hook ? 0.64 : 0.04) * strike + 0.18 * guard;

    // Tight high cheek guard on opposite fist
    const guardX = -(isGojoF2Brawler ? 0.98 : 0.78) * guard + 0.14 * strike;
    const guardZ = drop + 0.19 - (wrap ? 0.055 : 0) * guard;
    const guardY = 0.16 * guard + torque * 0.60;
    const guardEl = -0.32 - (fierce ? 1.52 : 1.72) * guard;

    T.rShY = left ? -0.08 * strike : reach;
    T.lShY = left ? -reach : 0.08 * strike;
    T.rShZ = left ? 0.02 * strike : -0.085 * strike;
    T.lShZ = left ? 0.085 * strike : -0.02 * strike;
    T.rArmX = left ? guardX : hitX;
    T.lArmX = left ? hitX : guardX;
    T.rArmY = left ? guardY : hitY;
    T.lArmY = left ? -hitY : -guardY;
    T.rArmZ = left ? guardZ : hitZ;
    T.lArmZ = left ? -hitZ : -guardZ;
    T.rElX = left ? guardEl : hitEl;
    T.lElX = left ? hitEl : guardEl;
    T.rElY = left ? 0.38 * guard : hitIn;
    T.lElY = left ? -hitIn : -0.38 * guard;
    T.rHandX = left ? -0.09 : 0.04;
    T.lHandX = left ? 0.04 : -0.09;
    T.rHandY = left ? 0.12 : -0.10 * strike;
    T.lHandY = left ? 0.10 * strike : -0.12;
    T.rFist = T.lFist = clamp(0.32 + 0.70 * Math.max(guard, strike), 0, 1);
    if (guard < 0.55 && strike < 0.25) AUTO_RIG_META.handSignR = AUTO_RIG_META.handSignL = 'relax';

    // Braced front knee with explosive weight transfer & rear heel pivot
    const step = 0.15 * guard + (finish ? 0.28 : 0.18) * strike;
    const bend = 0.26 * guard + 0.18 * coil + (uppercut ? -0.08 : 0.06) * strike;
    T.rLegX = side * step - bend;
    T.lLegX = -side * step - bend;
    T.rLegZ = legComp - 0.092 * guard;
    T.lLegZ = -legComp + 0.092 * guard;
    T.rLegY = -T.hipRy * 0.74 - 0.13 * guard;
    T.lLegY = -T.hipRy * 0.74 + 0.13 * guard;
    T.rKnee = bend * (left ? 2.12 : 1.56);
    T.lKnee = bend * (left ? 1.56 : 2.12);
    T.rFoot = -(T.rLegX + T.rKnee) + (left ? 0 : 0.22 * strike);
    T.lFoot = -(T.lLegX + T.lKnee) + (left ? 0.42 * strike : 0);
    // Snappy explosive smoothTime (0.016-0.019s during strike whip, softening smoothly on guard retract)
    return 0.016 + 0.002 * finish + 0.014 * retract;
  }

  // ---- 3) POSTURES & EMOTES (Grounded Sit, Lie, Sleep, Crawl, Meditate, Bow, Cheer, Wave, Dance) ----
  const posture = p.posture || 'stand';
  const emote = typeof p.emote === 'string' ? p.emote : '';
  const speed = Math.max(0, finite(p.speed, 0));
  const grounded = p.grounded !== false;
  const vy = finite(p.vy, 0);
  const flying = !!p.flying;
  const gliding = !!p.gliding;
  const swimming = !!p.swimming;

  // Landing impact squat & forward acceleration pitch trackers (ZERO per-frame GC)
  if (!grounded && !flying && !gliding && !swimming) {
    if (autoRig.prevGrounded) {
      autoRig.jumpSide = Math.cos(autoRig.gait.phase) >= 0 ? 1 : -1;
      autoRig.fallSpeed = 0;
      autoRig.jumpAge = 0;
    }
    autoRig.jumpAge = finite(autoRig.jumpAge, 0) + safeDt;
    autoRig.fallSpeed = Math.max(autoRig.fallSpeed, -vy);
    autoRig.landSquatT = 0;
  } else if (!autoRig.prevGrounded && grounded && !flying && !gliding && !swimming) {
    autoRig.impact = clamp(autoRig.fallSpeed / 9.5, 0.16, 1.28);
    autoRig.landSquatT = 0.32;
    autoRig.jumpAge = 0;
  } else if (autoRig.landSquatT > 0) {
    autoRig.landSquatT = Math.max(0, autoRig.landSquatT - safeDt);
  }
  autoRig.prevGrounded = grounded || flying || gliding || swimming;

  const accel = safeDt > 0.0005 ? clamp((speed - autoRig.prevSpeed) / safeDt, -16, 18) : 0;
  const prevSp = autoRig.prevSpeed;
  autoRig.prevSpeed = speed;
  const dashRemNow = Math.max(0, finite(p.dash, 0));
  const accelGate = smootherstep(0.25, 2.2, speed);
  const tgtLaunch = (grounded && !flying && !gliding && !swimming && posture === 'stand' && dashRemNow <= 0 && (!p.walkMode || p.sprinting))
    ? clamp(accel * 0.015 * accelGate, -0.055, 0.145)
    : 0;
  autoRig.launchPitch = springDamp(autoRig.launchPitch, tgtLaunch, autoRig.locoVel, 'launch', 0.095, safeDt);
  // Soft braking weight-settle when decelerating rapidly toward a stop
  const tgtBrake = (grounded && !flying && !gliding && !swimming && posture === 'stand' && dashRemNow <= 0 && accel < -1.8 && prevSp > 1.6)
    ? smootherstep(1.8, 10.5, -accel) * smootherstep(1.2, 6.0, prevSp)
    : 0;
  autoRig.brakeSettle = springDamp(autoRig.brakeSettle, tgtBrake, autoRig.locoVel, 'brake', 0.085, safeDt);

  if (posture !== 'stand' || emote || flying || gliding || swimming) {
    decayHeroGait(autoRig.gait, safeDt);
    autoRig.dashPeak = 0;
    autoRig.dashElapsed = 0;
    autoRig.prevDashRem = 0;
  }

  if (posture === 'sit' && !flying && !gliding && !swimming) {
    AUTO_RIG_META.activePosture = 'sit';
    // Natural grounded grass sit (pelvis LOW right ON the grass, ZERO invisible air-chair hover!):
    // thighs angled forward-upward, knees comfortably bent (~76-82 deg), boots/sandals flat on grass,
    // elbows close to ribs with forearms & palms resting directly ON TOP of knees/thighs (zero thigh clip, zero zombie reach!).
    const isLongShin = !!autoRig.isRigify;
    const sitHipsY = isLongShin ? 0.26 : 0.215;
    T.hipY = (sitHipsY - autoRig.hipsRestY) + br * 0.004;
    T.hipRx = -0.10;
    T.hipRy = prof === 'sukuna' ? -0.05 : 0.04;
    T.spRx = 0.14 + br * 0.010;
    T.chRx = 0.06 + br * 0.012;
    T.nkRx = -0.04;
    T.hdRx = -0.03 + Math.sin(t * 1.05) * 0.018;
    T.hdRy = Math.sin(t * 0.58) * 0.11;
    T.hdRz = prof === 'gojo' ? -0.035 : 0.035;

    if (isLongShin) {
      // Gojo Shinjuku (long shins 0.55m vs thighs 0.33m): pelvis grounded ~0.18m on grass, relaxed knees (~76 deg), flat shoes!
      T.rLegX = -2.14; T.rLegZ = -0.14 + legComp; T.rKnee = 1.32; T.rFoot = 0.72;
      T.lLegX = -2.16; T.lLegZ = 0.14 - legComp;  T.lKnee = 1.34; T.lFoot = 0.72;
      // Elbows tucked by waist, forearms angled smoothly inward with hands resting right ON the knees/thighs!
      T.rArmX = -0.22 + br * 0.010; T.rArmY = 0.14;  T.rArmZ = drop + 0.12; T.rElX = -1.18; T.rElY = 0.46; T.rHandX = 0.38;
      T.lArmX = -0.20 + br * 0.010; T.lArmY = -0.14; T.lArmZ = -(drop + 0.12); T.lElX = -1.16; T.lElY = -0.46; T.lHandX = 0.38;
    } else {
      // AutoRig 19-bone (Gojo1, Sukuna1, Sukuna2): pelvis grounded ~0.21m on grass, knees bent ~80 deg, flat boots/sandals!
      T.rLegX = -2.06; T.rLegZ = -0.15 + legComp; T.rKnee = 1.38; T.rFoot = 0.56;
      T.lLegX = -2.08; T.lLegZ = 0.15 - legComp;  T.lKnee = 1.40; T.lFoot = 0.56;
      // Elbows tucked by waist, forearms angled smoothly inward with hands resting right ON the knees/thighs!
      T.rArmX = -0.22 + br * 0.010; T.rArmY = 0.18;  T.rArmZ = drop + 0.12; T.rElX = -1.24; T.rElY = 0.48; T.rHandX = 0.38;
      T.lArmX = -0.20 + br * 0.010; T.lArmY = -0.18; T.lArmZ = -(drop + 0.12); T.lElX = -1.22; T.lElY = -0.48; T.lHandX = 0.38;
    }
    T.rFist = 0.46; T.lFist = 0.46;
    return 0.095;
  }
  if ((posture === 'lie' || posture === 'sleep') && !flying && !gliding && !swimming) {
    const isSleep = posture === 'sleep';
    AUTO_RIG_META.activePosture = isSleep ? 'sleep' : 'lie';
    // Body cleanly horizontal supine on ground (accounts for back/kimono depth so minY ~ 0!),
    // head neutral, relaxed limbs, soft chest breathing!
    const lieBr = Math.sin(t * (isSleep ? 1.45 : 1.95));
    const lieHipsY = clamp(finite(autoRig.backDepth, 0.16) + 0.06, 0.20, 0.36);
    T.hipY = (lieHipsY - autoRig.hipsRestY) + lieBr * 0.004;
    T.hipRx = -1.48; // Clean horizontal supine pitch (~-85 deg)
    T.spRx = 0.02 + lieBr * 0.012;
    T.chRx = 0.02 + lieBr * 0.015;
    T.nkRx = 0.05;
    T.hdRx = 0.06 + (isSleep ? 0.03 : 0);
    T.hdRy = isSleep ? 0.22 : Math.sin(t * 0.48) * 0.14;
    T.hdRz = isSleep ? -0.12 : Math.sin(t * 0.34) * 0.04;
    // Relaxed legs resting comfortably on ground (soft knee bend, ankles relaxed)
    T.rLegX = -0.18; T.rLegZ = -0.05 + legComp; T.rKnee = 0.28; T.rFoot = 0.22;
    T.lLegX = -0.14; T.lLegZ = 0.05 - legComp;  T.lKnee = 0.24; T.lFoot = 0.20;
    // Relaxed arms resting flat alongside torso on ground (zero skyward forearms!)
    T.rArmX = 0.10 + lieBr * 0.012; T.rArmY = 0.06;  T.rArmZ = drop + 0.08; T.rElX = -0.12; T.rElY = 0.22; T.rElZ = 0.14;
    T.lArmX = 0.10 + lieBr * 0.012; T.lArmY = -0.06; T.lArmZ = -(drop + 0.08); T.lElX = -0.12; T.lElY = -0.22; T.lElZ = -0.14;
    T.rFist = 0.14; T.lFist = 0.14;
    return 0.105;
  }
  if (posture === 'crawl' && !flying && !gliding && !swimming) {
    AUTO_RIG_META.activePosture = 'crawl';
    // Grounded hands-and-knees alternating crawl synced cleanly to P.crawlPh!
    const mv = clamp(speed / 1.35, 0, 1);
    if (safeDt > 0 && speed > 0.08) {
      autoRig.crawlPh += safeDt * clamp(speed * 3.8, 2.6, 7.2);
    }
    const cPh = (typeof p.crawlPh === 'number' && Number.isFinite(p.crawlPh) && Math.abs(p.crawlPh) > 1e-4)
      ? p.crawlPh
      : autoRig.crawlPh;
    const sw = Math.sin(cPh) * mv;
    const cw = Math.cos(cPh) * mv;
    const liftR = Math.max(0, cw) * mv;
    const liftL = Math.max(0, -cw) * mv;

    const crawlHipsY = clamp(autoRig.thighLen + (autoRig.hasWideSleeves ? 0.26 : 0.16), 0.50, 0.72);
    T.hipY = (crawlHipsY - autoRig.hipsRestY) + Math.abs(sw) * 0.015 + br * 0.004 * (1 - mv);
    T.hipRx = 1.32 + mv * 0.04; // Horizontal face-down torso
    T.hipRy = -sw * 0.14;
    T.hipRz = cw * 0.052;
    T.spRx = -0.10;
    T.chRx = -0.10;
    T.chRy = sw * 0.18;
    T.nkRx = -0.46;
    T.hdRx = -0.52 + Math.sin(cPh * 2.0) * 0.025 * mv; // Look forward along travel path
    T.hdRy = -sw * 0.10;
    // Contralateral 4-limb hands-and-knees crawl gait (palms planted flat, shins parallel to ground!)
    T.rArmX = -1.28 + sw * 0.36 - liftR * 0.14; T.rArmZ = drop - 0.08; T.rElX = -0.22 - liftR * 0.34; T.rHandX = 0.88;
    T.lArmX = -1.28 - sw * 0.36 - liftL * 0.14; T.lArmZ = -drop + 0.08; T.lElX = -0.22 - liftL * 0.34; T.lHandX = 0.88;
    T.rLegX = -1.30 - sw * 0.30; T.rLegZ = -0.06 + legComp; T.rKnee = 1.66 + liftL * 0.20; T.rFoot = 0.55;
    T.lLegX = -1.30 + sw * 0.30; T.lLegZ = 0.06 - legComp;  T.lKnee = 1.66 + liftR * 0.20; T.lFoot = 0.55;
    T.rFist = 0.04; T.lFist = 0.04;
    return 0.075;
  }
  if (emote === 'meditate' && !flying && !gliding && !swimming) {
    AUTO_RIG_META.activePosture = 'meditate';
    const hoverY = prof === 'gojo' ? (0.48 + Math.sin(t * 2.1) * 0.032) : (0.40 + br * 0.006);
    T.hipY = hoverY - autoRig.hipsRestY;
    T.hipRx = -0.04;
    T.spRx = 0.04 + br * 0.01;
    T.chRx = 0.02 + br * 0.012;
    T.hdRx = 0.06;
    T.rLegX = -1.78; T.rLegZ = -0.44 + legComp; T.rKnee = 1.84;
    T.lLegX = -1.78; T.lLegZ = 0.44 - legComp;  T.lKnee = 1.84;
    if (prof === 'sukuna') {
      T.rArmX = -0.82; T.rArmY = 0.72;  T.rArmZ = drop - 0.14; T.rElX = -1.12; T.rElY = 0.50;
      T.lArmX = -0.82; T.lArmY = -0.72; T.lArmZ = -drop + 0.14; T.lElX = -1.12; T.lElY = -0.50;
    } else {
      T.rArmX = -0.54; T.rArmY = 0.24;  T.rArmZ = drop - 0.16; T.rElX = -0.86; T.rElY = 0.26;
      T.lArmX = -0.54; T.lArmY = -0.24; T.lArmZ = -drop + 0.16; T.lElX = -0.86; T.lElY = -0.26;
    }
    return 0.095;
  }
  if (emote === 'bow' && !flying && !gliding && !swimming) {
    AUTO_RIG_META.activePosture = 'bow';
    T.hipY = -0.04; T.hipRx = 0.18; T.spRx = 0.34; T.chRx = 0.32; T.hdRx = 0.20;
    T.rArmX = 0.14; T.rArmZ = drop - 0.02; T.rElX = -0.16;
    T.lArmX = 0.14; T.lArmZ = -drop + 0.02; T.lElX = -0.16;
    T.rKnee = 0.08; T.lKnee = 0.08;
    return 0.085;
  }
  if (emote === 'cheer' && !flying && !gliding && !swimming) {
    AUTO_RIG_META.activePosture = 'cheer';
    const hop = Math.abs(Math.sin(t * 5.6));
    const sw = Math.sin(t * 5.6);
    T.hipY = -0.02 + hop * 0.075;
    T.spRx = -0.08; T.chRx = -0.06; T.hdRx = -0.12; T.hdRz = sw * 0.08;
    T.rArmX = -0.58; T.rArmZ = drop - 1.56 + sw * 0.16; T.rElX = -0.42;
    T.lArmX = -0.58; T.lArmZ = -drop + 1.56 - sw * 0.16; T.lElX = -0.42;
    T.rKnee = (1 - hop) * 0.24; T.lKnee = (1 - hop) * 0.24;
    return 0.065;
  }
  if (emote === 'wave' && !flying && !gliding && !swimming) {
    AUTO_RIG_META.activePosture = 'wave';
    const w = Math.sin(t * 6.4);
    const sway = Math.sin(t * 2.1);
    T.hipY = 0.008 + Math.abs(sway) * 0.01;
    T.hipRy = sway * 0.08; T.chRz = -0.04 - sway * 0.02; T.hdRz = -0.09 + w * 0.03;
    T.rShZ = -0.16;
    T.rArmX = -0.52; T.rArmY = 0.10; T.rArmZ = drop - 1.48 + w * 0.18; T.rElX = -0.94 + w * 0.24; T.rElY = 0.20;
    T.lArmX = -0.10; T.lArmZ = -drop + 0.12; T.lElX = -0.38;
    AUTO_RIG_META.handSignR = 'open';
    T.rFist = 0.04; T.lFist = 0.22;
    return 0.075;
  }
  if (emote === 'dance' && !flying && !gliding && !swimming) {
    AUTO_RIG_META.activePosture = 'dance';
    const beat = t * 4.5;
    const sw = Math.sin(beat);
    const sw2 = Math.cos(beat);
    const hop = Math.abs(Math.sin(beat));
    const half = Math.sin(beat * 0.5);
    T.hipY = -0.035 + hop * 0.068;
    T.hipRy = sw * 0.22; T.hipRz = sw * 0.08;
    T.chRy = -sw * 0.18; T.chRz = -sw * 0.07;
    T.hdRy = sw * 0.14;  T.hdRz = -sw * 0.10;
    T.rArmX = -0.68 - half * 0.42; T.rArmZ = drop - 0.85 + sw * 0.48; T.rElX = -0.78 - sw2 * 0.34;
    T.lArmX = -0.68 + half * 0.42; T.lArmZ = -drop + 0.85 + sw * 0.48; T.lElX = -0.78 + sw2 * 0.34;
    T.rLegX = -Math.max(0, sw) * 0.34; T.rKnee = 0.10 + (1 - hop) * 0.26 + Math.max(0, sw) * 0.24;
    T.lLegX = -Math.max(0, -sw) * 0.34; T.lKnee = 0.10 + (1 - hop) * 0.26 + Math.max(0, -sw) * 0.24;
    return 0.065;
  }

  // ---- 4) WINGLESS LEVITATION (FLYING & GLIDING) / SWIMMING / AIRBORNE JUMP ----
  if (flying || gliding) {
    AUTO_RIG_META.activePosture = 'levitate';
    const boost = p.flyBoost ? 1 : 0;
    const cruiseW = clamp(speed / 15.0, 0, 1);
    const bankTilt = clamp(autoRig.turnBank, -0.32, 0.32);

    if (prof === 'goku') {
      // Son Goku iconic Dragon Ball Bukūjutsu (Sky-Dancing Technique): clenched fists, dynamic flight pitch on boost!
      const fastLean = boost * 0.56 + cruiseW * 0.34;
      T.hipY = 0.14 + 0.058 * Math.sin(t * 2.45);
      T.hipRy = -0.06 * (1 - boost);
      T.hipRz = bankTilt * 0.48;
      T.spRx = 0.04 + fastLean * 0.50;
      T.chRx = 0.03 + fastLean * 0.52;
      T.chRy = 0.06 * (1 - boost);
      T.chRz = bankTilt * 0.36;
      T.nkRx = -fastLean * 0.36;
      T.hdRx = -0.04 - fastLean * 0.56;
      T.hdRz = -bankTilt * 0.46;
      // Clenched fists tucked ready at hover; sweeping back aerodynamically on sonic Ki boost!
      T.rArmX = -0.32 + boost * 0.86 + cruiseW * 0.24;
      T.rArmY = 0.18 * (1 - boost);
      T.rArmZ = drop - 0.10 - boost * 0.22;
      T.rElX = -0.88 + boost * 0.46; T.rElY = 0.24 * (1 - boost * 0.7);
      T.lArmX = -0.26 + boost * 0.82 + cruiseW * 0.22;
      T.lArmY = -0.16 * (1 - boost);
      T.lArmZ = -(drop - 0.10 - boost * 0.22);
      T.lElX = -0.78 + boost * 0.42; T.lElY = -0.20 * (1 - boost * 0.7);
      T.rLegX = -0.32 + boost * 0.42 + cruiseW * 0.18; T.rLegZ = -0.06 + legComp; T.rKnee = 0.58 * (1 - boost * 0.55); T.rFoot = 0.38;
      T.lLegX = 0.20 + boost * 0.22 + cruiseW * 0.16;  T.lLegZ = 0.06 - legComp;  T.lKnee = 0.26 * (1 - boost * 0.40); T.lFoot = 0.36;
      T.rFist = 0.96; T.lFist = 0.96;
      AUTO_RIG_META.handSignR = 'fist';
      AUTO_RIG_META.handSignL = 'fist';
      return 0.080;
    }

    if (prof === 'sukuna') {
      // Sukuna: menacing upright cursed levitation — arrogant chest-out hover, poised claws & staggered knee!
      const fastLean = boost * 0.34 + cruiseW * 0.24;
      T.hipY = 0.14 + 0.065 * Math.sin(t * 2.15);
      T.hipRy = -0.10;
      T.hipRz = bankTilt * 0.42;
      T.spRx = -0.06 + fastLean * 0.48;
      T.chRx = -0.05 + fastLean * 0.52;
      T.chRy = 0.08;
      T.chRz = bankTilt * 0.35;
      T.hdRx = 0.08 - fastLean * 0.65;
      T.hdRz = 0.06 - bankTilt * 0.45;
      T.rArmX = -0.20 + boost * 0.48 + cruiseW * 0.16;
      T.rArmY = 0.16 * (1 - boost * 0.7);
      T.rArmZ = drop + 0.10 - boost * 0.22;
      T.rElX = -0.60 + boost * 0.24; T.rElY = 0.24 * (1 - boost * 0.6); T.rHandX = -0.18;
      T.lArmX = -0.14 + boost * 0.44 + cruiseW * 0.14;
      T.lArmY = -0.12 * (1 - boost * 0.7);
      T.lArmZ = -(drop + 0.10) + boost * 0.22;
      T.lElX = -0.50 + boost * 0.20; T.lElY = -0.18 * (1 - boost * 0.6); T.lHandX = -0.18;
      T.rLegX = -0.38 + cruiseW * 0.16; T.rLegZ = -0.05 + legComp; T.rKnee = 0.64 + Math.sin(t * 2.15) * 0.04; T.rFoot = 0.32;
      T.lLegX = 0.22 + cruiseW * 0.14;  T.lLegZ = 0.05 - legComp;  T.lKnee = 0.24; T.lFoot = 0.28;
      return 0.085;
    }

    // Gojo: iconic calm Infinity levitation — effortless vertical float bob, poised elbows & staggered knee!
    const glideLean = boost * 0.28 + cruiseW * 0.20;
    T.hipY = 0.14 + 0.068 * Math.sin(t * 2.35);
    T.hipRy = 0.11;
    T.hipRz = bankTilt * 0.38;
    T.spRx = -0.03 + glideLean * 0.44;
    T.chRx = -0.02 + glideLean * 0.46;
    T.chRy = -0.09;
    T.chRz = bankTilt * 0.30;
    T.hdRx = -0.02 - glideLean * 0.62;
    T.hdRz = -0.05 - bankTilt * 0.40;
    T.rArmX = -0.30 + boost * 0.48 + cruiseW * 0.16;
    T.rArmY = 0.22 * (1 - boost * 0.7);
    T.rArmZ = drop + 0.12 - boost * 0.22;
    T.rElX = -0.72 + boost * 0.32; T.rElY = 0.28 * (1 - boost * 0.7); T.rHandX = -0.10;
    T.lArmX = -0.08 + boost * 0.40 + cruiseW * 0.14;
    T.lArmY = -0.08 * (1 - boost * 0.7);
    T.lArmZ = -(drop + 0.14) + boost * 0.22;
    T.lElX = -0.38 + boost * 0.16; T.lElY = -0.14 * (1 - boost * 0.7); T.lHandX = -0.08;
    T.rLegX = -0.44 + cruiseW * 0.14; T.rLegZ = -0.04 + legComp; T.rKnee = 0.70 + Math.sin(t * 2.35 + 0.6) * 0.04; T.rFoot = 0.34;
    T.lLegX = 0.18 + cruiseW * 0.14;  T.lLegZ = 0.04 - legComp;  T.lKnee = 0.22; T.lFoot = 0.28;
    T.rFist = 0.20; T.lFist = 0.20;
    return 0.085;
  }
  if (swimming) {
    AUTO_RIG_META.activePosture = 'swim';
    const st = Math.sin(t * 4.5);
    const stC = Math.cos(t * 4.5);
    T.rArmX = -1.1 + st * 0.75; T.rArmZ = drop - 0.45; T.rElX = -0.35;
    T.lArmX = -1.1 - st * 0.75; T.lArmZ = -drop + 0.45; T.lElX = -0.35;
    T.rLegX = stC * 0.38; T.rKnee = 0.32 + Math.max(0, stC) * 0.28; T.rFoot = 0.40;
    T.lLegX = -stC * 0.38; T.lKnee = 0.32 + Math.max(0, -stC) * 0.28; T.lFoot = 0.40;
    T.rFist = 0.08; T.lFist = 0.08;
    return 0.08;
  }
  if (!grounded && dashRemNow <= 0) {
    decayHeroGait(autoRig.gait, safeDt);
    autoRig.dashPeak = 0;
    autoRig.dashElapsed = 0;
    autoRig.prevDashRem = 0;
    AUTO_RIG_META.activePosture = 'jump';
    // 4-Phase Lifelike Jump:
    //  1) Explosive takeoff push & upward arm drive (vy > 3.2)
    //  2) Smooth mid-air knee tuck + counter-balancing arms
    //  3) Subtle apex hover float (|vy| < 2.2)
    //  4) Descending pre-land leg reach & brace -> springy knee-absorbing landing settle!
    const launch = smoothstep(2.6, 9.2, vy);
    const fall = smoothstep(0.8, 8.6, -vy);
    const apex = (1.0 - smoothstep(0.0, 2.8, Math.abs(vy)));
    const tuck = clamp((1.0 - launch) * (1.0 - fall), 0, 1);
    const drive = clamp(speed / 7.6, 0, 1);
    const fierce = prof === 'sukuna';
    const left = autoRig.jumpSide > 0;
    const turnLook = clamp(finite(autoRig.turnRateCur, 0) * 0.08, -0.32, 0.32);

    // Keep hipY strictly modest (<= 0.02m) so physics jump arc is NEVER double-translated!
    T.hipY = 0.014 * apex - 0.018 * fall;
    const lead = -0.26 - launch * 0.56 - tuck * (0.64 + 0.18 * drive) + fall * 0.14;
    const trail = 0.16 + 0.32 * launch - 0.12 * tuck - 0.30 * fall;
    const leadKnee = 0.32 + launch * 0.62 + tuck * (1.02 - 0.14 * apex) - 0.16 * fall;
    const trailKnee = 0.22 + launch * 0.28 + tuck * (0.82 - 0.10 * apex) - 0.10 * fall;

    T.hipRy = -autoRig.jumpSide * (0.10 + 0.10 * tuck);
    T.hipRz = autoRig.turnBank * 0.34;
    T.spRx = -0.05 * launch + 0.06 + drive * 0.12 + tuck * (fierce ? 0.11 : 0.07) + fall * 0.04;
    T.chRx = -0.04 * launch + tuck * 0.05;
    T.chRy = -T.hipRy * 1.55;
    T.chRz = autoRig.turnBank * 0.28;
    T.nkRx = -0.10 * launch + 0.06 * fall;
    T.hdRx = -0.16 * launch - T.spRx * 0.50 + fall * 0.18 + (fierce ? -0.04 : 0);
    T.hdRy = turnLook;
    T.hdRz = (fierce ? 0.04 : -0.03) - autoRig.turnBank * 0.45;

    T.rLegX = left ? trail : lead;
    T.lLegX = left ? lead : trail;
    T.rLegZ = -0.04 + legComp;
    T.lLegZ = 0.04 - legComp;
    T.rKnee = Math.max(0.08, left ? trailKnee : leadKnee);
    T.lKnee = Math.max(0.08, left ? leadKnee : trailKnee);

    // Phase 1 upward explosive arm drive -> Phase 2/3 mid-air counter-balance & apex float -> Phase 4 pre-land brace!
    const armDrive = autoRig.jumpSide * (0.84 * launch + 0.56 * tuck + 0.10);
    const upwardLift = 0.36 * launch + 0.18 * apex;
    const spread = 0.14 + 0.32 * tuck + 0.16 * apex + 0.46 * fall;
    T.rShZ = -0.12 * launch - 0.06 * apex;
    T.lShZ = 0.12 * launch + 0.06 * apex;
    T.rArmX = -0.16 - upwardLift - armDrive + 0.24 * fall;
    T.lArmX = -0.16 - upwardLift + armDrive + 0.24 * fall;
    T.rArmZ = drop - spread;
    T.lArmZ = -T.rArmZ;
    T.rElX = -0.34 - 0.62 * (1.0 - fall * 0.72) - armDrive * 0.18;
    T.lElX = -0.34 - 0.62 * (1.0 - fall * 0.72) + armDrive * 0.18;
    T.rElY = 0.22 * (1.0 - fall * 0.5);
    T.lElY = -T.rElY;
    T.rFoot = (0.56 * launch + 0.46 * tuck + 0.14 * fall) - T.rLegX - T.rKnee;
    T.lFoot = (0.56 * launch + 0.46 * tuck + 0.14 * fall) - T.lLegX - T.lKnee;
    T.rToe = -0.22 * launch;
    T.lToe = -0.22 * launch;
    T.rFist = fierce ? 0.72 : 0.48;
    T.lFist = fierce ? 0.72 : 0.48;
    applyHoldPoseToAutoRig(autoRig, p, t, T, AUTO_RIG_META);
    return 0.052;
  }

  const landU = 1 - autoRig.landSquatT / 0.32;
  const landSq = autoRig.impact * smootherstep(0, 0.22, landU) * (1 - smootherstep(0.22, 1, landU));
  const brake = clamp(finite(autoRig.brakeSettle, 0), 0, 1);
  const fierce = prof === 'sukuna';
  const looseSleeves = autoRig.hasWideSleeves;
  const bank = autoRig.turnBank;

  // ---- 5) ULTRA-SMOOTH WALK & RUN BIOMECHANICS (ALL 4 GOJO & SUKUNA FORMS) ----
  let locoSmoothTime = 0.092;
  const g = autoRig.gait;
  if (speed > 0.04 || g.weight > 0.004) {
    const heroHeelLen = autoRig.isRigify ? 0.065 : Math.abs(finite(autoRig.soleHeelZ, -0.074));
    const heroToeLen = autoRig.isRigify ? 0.192 : finite(autoRig.soleToeZ, 0.184);
    sampleHeroGait(g, p, speed, safeDt, autoRig.thighLen, autoRig.shinLen,
      autoRig.hipWidth, landSq * 0.092 + brake * 0.024, heroHeelLen, heroToeLen);
    const w = g.weight;
    const run = g.run;
    const sprint = g.sprint;
    const walkW = g.walkBlend;
    AUTO_RIG_META.activePosture = sprint > 0.45 ? 'sprint' : (run > 0.45 ? 'run' : (w > 0.05 ? 'walk' : 'idle'));

    const turnLook = clamp(finite(autoRig.turnRateCur, 0) * (0.098 - 0.02 * sprint), -0.34, 0.34);
    // Natural pendulum arm swing with phase-lagged elbow (-0.30 rad), velocity-lagged wrist & finger cascade!
    const armPhase = g.phase + 0.14 - run * 0.22;
    const swing = Math.cos(armPhase);
    const elbowLag = Math.cos(armPhase - 0.30);
    const wristLag = Math.sin(armPhase - 0.48);
    const fingerLag = Math.cos(armPhase - 0.56);

    const armAmp = fierce ? (looseSleeves ? 0.82 : 0.98) : (autoRig.isRigify ? 0.94 : 0.88);
    const arm = swing * (lerp(fierce ? 0.35 : 0.41, armAmp, run) + sprint * (looseSleeves ? 0.10 : 0.12));
    // Compact athletic elbows (~78-96 deg = 1.36-1.67 rad in Run/Sprint; soft ~22-30 deg in Walk; kimono-safe on Sukuna F2)
    const elbowBase = lerp(fierce ? 0.52 : 0.38, looseSleeves ? 1.34 : 1.46, run) + (looseSleeves ? 0.09 : 0.11) * sprint;
    // Tall confident Walk (0.05-0.07 rad) -> unmistakable athletic Run lean (0.46-0.51 rad) -> ferocious Sprint (0.60-0.66 rad)
    const walkLean = fierce ? 0.070 : 0.054;
    const runLean = fierce ? (looseSleeves ? 0.470 : 0.505) : (autoRig.isRigify ? 0.480 : 0.460);
    const sprintAdd = fierce ? (looseSleeves ? 0.140 : 0.155) : (autoRig.isRigify ? 0.150 : 0.140);
    const rawLean = lerp(walkLean, runLean, run) + sprint * sprintAdd
      + autoRig.launchPitch * 0.72 + landSq * 0.14 - brake * 0.075;
    const lean = clamp(rawLean, 0.02, 0.70);
    // Distribute athletic forward crouch organically across pelvis + spine + chest (zero stiff plank, zero hunchback!)
    const hipLean = lean * 0.32;
    const spLean = lean * 0.36;
    const chLean = lean * 0.32;
    const roll = 0.044 * run * Math.sin(g.phase + 0.22);
    const swayMul = fierce ? 0.92 : (1.18 - 0.18 * run);
    const twistMul = fierce ? 1.06 : 1.10;
    const hipShiftMul = fierce ? 0.86 : 1.08;
    const hipYAdj = fierce ? (-0.008 * walkW) : (0.004 * walkW);

    // Smooth lateral pelvis weight shift over planted stance foot + double-freq vertical pelvis bounce
    T.hipX = lerp(T.hipX, g.hipShiftX * hipShiftMul, w);
    T.hipY = lerp(T.hipY - landSq * 0.10 - brake * 0.022, g.hipY + hipYAdj, w);
    T.hipRx = lerp(T.hipRx, hipLean, w);
    T.hipRy = lerp(T.hipRy, g.twist * twistMul, w);
    T.hipRz = lerp(T.hipRz, g.sway * swayMul + bank * 0.16 * run, w);
    T.spRx = lerp(T.spRx, spLean, w);
    T.chRx = lerp(T.chRx, chLean, w);
    // Authentic distributed pelvic-vs-thoracic counter-rotation across BOTH spine & chest
    const thoracicCounter = -g.twist * (1.82 + run * 0.30 + (fierce ? 0.10 : 0));
    T.spRy = lerp(T.spRy, thoracicCounter * 0.32, w);
    T.chRy = lerp(T.chRy, thoracicCounter * 0.68, w);
    T.spRz = lerp(T.spRz, (-g.sway * 0.42 + bank * (0.24 + 0.08 * sprint)) * w, w);
    T.chRz = (-g.sway * (fierce ? 0.86 : 1.06) + bank * (0.50 + 0.14 * sprint)) * w;
    // CRITICAL: Counter-pitch neck & head UP (-0.38..-0.43 rad Run, -0.51..-0.57 rad Sprint) so eyes lock fiercely straight ahead!
    T.nkRx = lerp(T.nkRx, -lean * (0.35 + 0.02 * sprint) - (fierce ? 0.015 * walkW : 0), w);
    T.hdRx = lerp(T.hdRx, -lean * (0.48 + 0.01 * sprint) + (fierce ? -0.045 * walkW : 0.006 * walkW) + 0.010 * Math.cos(g.phase * 2), w);
    T.hdRy = lerp(T.hdRy, -(T.spRy + T.chRy + T.hipRy) * 0.84 + turnLook, w);
    T.hdRz = lerp(T.hdRz, (fierce ? 0.036 : -0.038) * walkW, w) - bank * 0.68 - T.chRz * 0.30;

    // Living clavicle lift & protraction accompanying each arm swing (moderated cleanly for kimono sleeves!)
    const clavMul = looseSleeves ? 0.72 : 1.0;
    const shPro = swing * (0.052 + 0.068 * run + 0.024 * sprint) * clavMul;
    const rClavLift = Math.max(0, swing) * (0.030 + 0.048 * run + 0.020 * sprint) * clavMul;
    const lClavLift = Math.max(0, -swing) * (0.030 + 0.048 * run + 0.020 * sprint) * clavMul;
    T.rShY = lerp(T.rShY, shPro, w);
    T.lShY = lerp(T.lShY, shPro, w);
    T.rShZ = lerp(T.rShZ, (fierce ? (-0.044 * walkW) : (0.014 * Math.sin(g.phase) * walkW)) - rClavLift + roll - 0.018 * run, w);
    T.lShZ = lerp(T.lShZ, (fierce ? ( 0.044 * walkW) : (-0.014 * Math.sin(g.phase) * walkW)) + lClavLift + roll + 0.018 * run, w);

    // Upper arm swing harmonized with forward torso lean so fists drive briskly forward-upward to chest height & sweep cleanly past hips!
    const abduction = (looseSleeves ? 0.022 : fierce ? 0.075 : 0.115) - sprint * 0.030;
    const armCenter = 0.05 - lean * (looseSleeves ? 0.42 : 0.48) + run * 0.04;
    T.rArmX = lerp(T.rArmX, armCenter - arm, w);
    T.lArmX = lerp(T.lArmX, armCenter + arm, w);
    T.rArmZ = lerp(T.rArmZ, drop + abduction, w);
    T.lArmZ = lerp(T.lArmZ, -drop - abduction, w);

    // Pendulum phase-lagged compact athletic elbow flexion (-0.30 rad) + soft velocity-trailing wrists
    const minEl = fierce ? (0.48 + 0.74 * run) : (0.34 + 0.88 * run);
    const maxEl = looseSleeves ? 1.56 : 1.68;
    const elSwing = 0.16 + 0.12 * run;
    T.rElX = lerp(T.rElX, -clamp(elbowBase + elbowLag * elSwing, minEl, maxEl), w);
    T.lElX = lerp(T.lElX, -clamp(elbowBase - elbowLag * elSwing, minEl, maxEl), w);
    T.rElY = (0.16 + 0.16 * run + 0.12 * run * swing + 0.06 * sprint) * w;
    T.lElY = -(0.16 + 0.16 * run - 0.12 * run * swing + 0.06 * sprint) * w;
    T.rHandX = (fierce ? (-0.18 - 0.06 * wristLag) : (-0.06 - 0.10 * wristLag * (0.45 + 0.55 * walkW))) * w;
    T.lHandX = (fierce ? (-0.18 + 0.06 * wristLag) : (-0.06 + 0.10 * wristLag * (0.45 + 0.55 * walkW))) * w;
    T.rHandY = (fierce ? 0.06 : (0.06 * elbowLag * walkW)) * w;
    T.lHandY = (fierce ? -0.06 : (-0.06 * elbowLag * walkW)) * w;
    T.rHandZ = (fierce ? (0.04 + 0.03 * wristLag) : (0.065 * wristLag * (0.4 + 0.6 * walkW))) * w;
    T.lHandZ = (fierce ? (-0.04 + 0.03 * wristLag) : (-0.065 * wristLag * (0.4 + 0.6 * walkW))) * w;

    // Grounded two-link leg IK compensated by -hipLean so forward pelvis tilt NEVER skates or buries feet!
    T.lLegX = lerp(T.lLegX, g.left.thigh - hipLean, w);
    T.rLegX = lerp(T.rLegX, g.right.thigh - hipLean, w);
    T.lKnee = lerp(T.lKnee, g.left.knee + brake * 0.10, w);
    T.rKnee = lerp(T.rKnee, g.right.knee + brake * 0.10, w);
    T.lFoot = g.left.ankle * w;
    T.rFoot = g.right.ankle * w;
    T.lToe = g.left.toe * w;
    T.rToe = g.right.toe * w;
    T.lLegZ = lerp(T.lLegZ, -g.sway - 0.028 - legComp, w);
    T.rLegZ = lerp(T.rLegZ, -g.sway + 0.028 + legComp, w);

    // Organic flowing finger follow-through (never stiff flat boards!):
    // Walk/run uses responsive 'relax'; sprint clenches smoothly into athletic 'fist'!
    const walkFist = fierce ? 0.56 : 0.24;
    const grip = fierce ? 0.90 : (autoRig.isRigify ? 0.78 : 0.48);
    T.rFist = clamp(lerp(T.rFist, lerp(walkFist, grip, run) + 0.075 * fingerLag, w), 0.12, 0.98);
    T.lFist = clamp(lerp(T.lFist, lerp(walkFist, grip, run) - 0.075 * fingerLag, w), 0.12, 0.98);
    if (sprint > 0.45) {
      AUTO_RIG_META.handSignR = 'fist';
      AUTO_RIG_META.handSignL = 'fist';
    } else {
      AUTO_RIG_META.handSignR = 'relax';
      AUTO_RIG_META.handSignL = 'relax';
    }
    locoSmoothTime = lerp(0.068, 0.040 - run * 0.008, w);
  } else {
    decayHeroGait(g, safeDt);
    if (brake > 0.02) {
      // Soft weight-settle into standstill after abrupt stop
      T.hipY -= brake * 0.028;
      T.spRx -= brake * 0.045;
      T.chRx -= brake * 0.030;
      T.rLegX -= brake * 0.065; T.rKnee += brake * 0.13; T.rFoot -= brake * 0.065;
      T.lLegX -= brake * 0.065; T.lKnee += brake * 0.13; T.lFoot -= brake * 0.065;
      locoSmoothTime = 0.072;
    }
  }

  // ---- 6) DEDICATED JJK HIGH-SPEED BLITZ DASH POSE (P.dash > 0) WITH ZERO-SNAP ENTRY/EXIT ----
  if (dashRemNow > 0) {
    const isFreshDash = autoRig.dashPeak <= 0 || dashRemNow > autoRig.prevDashRem + 0.015;
    if (isFreshDash) {
      autoRig.dashPeak = Math.max(finite(p.dashDur, 0), dashRemNow, 0.18);
      autoRig.dashElapsed = safeDt * 0.5;
      // Match dash lead leg to whichever thigh is already further forward so legs NEVER scissor straight down on entry!
      autoRig.dashSide = finite(autoRig.poseState.lLegX, 0) <= finite(autoRig.poseState.rLegX, 0) ? 1 : -1;
    } else {
      autoRig.dashElapsed = finite(autoRig.dashElapsed, 0) + safeDt;
    }
    const isDecreasing = !isFreshDash && autoRig.prevDashRem > 0 && dashRemNow < autoRig.prevDashRem - 1e-4;
    autoRig.prevDashRem = dashRemNow;
    const du = isDecreasing
      ? clamp(1 - dashRemNow / Math.max(0.08, autoRig.dashPeak), 0, 1)
      : clamp(autoRig.dashElapsed / Math.max(0.08, autoRig.dashPeak), 0, 0.50);
    // Smooth strictly-monotonic C2 quintic entry (0..0.22) & deceleration blend back into run/idle on exit (0.76..1.0)!
    const dashIn = smootherstep(0.0, 0.22, du);
    const dashOut = 1.0 - smootherstep(0.76, 1.0, du);
    const dashEnv = clamp(dashIn * dashOut, 0, 1);

    AUTO_RIG_META.activePosture = 'dash';
    AUTO_RIG_META.dashPoseActive = true;
    if (dashEnv > 0.25) {
      AUTO_RIG_META.handSignR = 'fist';
      AUTO_RIG_META.handSignL = 'fist';
    }
    // Scale locomotion telemetry weights cleanly out during peak blitz dash
    const locoRemain = 1 - dashEnv;
    g.walkBlend *= locoRemain;
    g.runBlend *= locoRemain;
    g.sprintBlend *= locoRemain;

    const ds = autoRig.dashSide >= 0 ? 1 : -1;
    const leftLead = ds > 0;
    const turnLook = clamp(finite(autoRig.turnRateCur, 0) * 0.085, -0.34, 0.34);

    // Deep aerodynamic forward lean (spinePitch ~0.55-0.60 rad), skimming flash-step hips & tucked legs (zero floor clip!)
    const dHipY = fierce ? (looseSleeves ? -0.008 : -0.026) : -0.022;
    const dHipRx = fierce ? (looseSleeves ? 0.14 : 0.16) : 0.14;
    const dSpRx = fierce ? (looseSleeves ? 0.21 : 0.24) : 0.22;
    const dChRx = fierce ? (looseSleeves ? 0.19 : 0.20) : 0.20;
    const dHipRy = -ds * 0.22;
    const dSpRy = ds * 0.12;
    const dChRy = ds * 0.24;

    T.hipX  = lerp(T.hipX, 0, dashEnv);
    T.hipY  = lerp(T.hipY, dHipY, dashEnv);
    T.hipRx = lerp(T.hipRx, dHipRx, dashEnv);
    T.hipRy = lerp(T.hipRy, dHipRy, dashEnv);
    T.hipRz = lerp(T.hipRz, bank * 0.45, dashEnv);
    T.spRx  = lerp(T.spRx, dSpRx, dashEnv);
    T.spRy  = lerp(T.spRy, dSpRy, dashEnv);
    T.spRz  = lerp(T.spRz, bank * 0.25, dashEnv);
    T.chRx  = lerp(T.chRx, dChRx, dashEnv);
    T.chRy  = lerp(T.chRy, dChRy, dashEnv);
    T.chRz  = lerp(T.chRz, bank * 0.45, dashEnv);
    T.nkRx  = lerp(T.nkRx, -0.22, dashEnv);
    T.hdRx  = lerp(T.hdRx, -0.34, dashEnv);
    T.hdRy  = lerp(T.hdRy, -(dHipRy + dSpRy + dChRy) * 0.85 + turnLook, dashEnv);
    T.hdRz  = lerp(T.hdRz, -bank * 0.55, dashEnv);

    // Contralateral lead arm driving forward in tight blitz guard + trailing arm swept sharply behind!
    const fwdArmX = -0.96;
    const fwdArmY = 0.34;
    const fwdArmZ = drop + 0.05;
    const fwdElX  = -1.34;
    const fwdElY  = 0.38;
    const trlArmX = looseSleeves ? 0.76 : 0.94;
    const trlArmY = -0.14;
    const trlArmZ = drop - (looseSleeves ? 0.18 : 0.30);
    const trlElX  = looseSleeves ? -0.46 : -0.34;

    T.rShY  = lerp(T.rShY, leftLead ? 0.16 : -0.14, dashEnv);
    T.lShY  = lerp(T.lShY, leftLead ? 0.14 : -0.16, dashEnv);
    T.rShZ  = lerp(T.rShZ, leftLead ? -0.06 : 0.04, dashEnv);
    T.lShZ  = lerp(T.lShZ, leftLead ? -0.04 : 0.06, dashEnv);

    T.rArmX = lerp(T.rArmX, leftLead ? fwdArmX : trlArmX, dashEnv);
    T.lArmX = lerp(T.lArmX, leftLead ? trlArmX : fwdArmX, dashEnv);
    T.rArmY = lerp(T.rArmY, leftLead ? fwdArmY : trlArmY, dashEnv);
    T.lArmY = lerp(T.lArmY, leftLead ? -trlArmY : -fwdArmY, dashEnv);
    T.rArmZ = lerp(T.rArmZ, leftLead ? fwdArmZ : trlArmZ, dashEnv);
    T.lArmZ = lerp(T.lArmZ, leftLead ? -trlArmZ : -fwdArmZ, dashEnv);
    T.rElX  = lerp(T.rElX,  leftLead ? fwdElX : trlElX, dashEnv);
    T.lElX  = lerp(T.lElX,  leftLead ? trlElX : fwdElX, dashEnv);
    T.rElY  = lerp(T.rElY,  leftLead ? fwdElY : 0.10, dashEnv);
    T.lElY  = lerp(T.lElY,  leftLead ? -0.10 : -fwdElY, dashEnv);
    T.rHandX = lerp(T.rHandX, -0.10, dashEnv);
    T.lHandX = lerp(T.lHandX, -0.10, dashEnv);
    T.rFist = lerp(T.rFist, 0.90, dashEnv);
    T.lFist = lerp(T.lFist, 0.90, dashEnv);

    // Lead knee driving aggressively forward & high, trailing leg swept cleanly back & tucked (kimono & sandal safe!)
    const leadThigh = looseSleeves ? -0.84 : -0.92;
    const leadKnee  = looseSleeves ? 1.18 : 1.24;
    const trlThigh  = looseSleeves ? 0.56 : 0.64;
    const trlKnee   = looseSleeves ? 0.86 : 0.78;
    T.lLegX = lerp(T.lLegX, leftLead ? leadThigh : trlThigh, dashEnv);
    T.rLegX = lerp(T.rLegX, leftLead ? trlThigh : leadThigh, dashEnv);
    T.lKnee = lerp(T.lKnee, leftLead ? leadKnee : trlKnee, dashEnv);
    T.rKnee = lerp(T.rKnee, leftLead ? trlKnee : leadKnee, dashEnv);
    const leadFoot  = looseSleeves ? -0.12 : -0.06;
    const trlFoot   = looseSleeves ? -0.14 : -0.04;
    T.lFoot = lerp(T.lFoot, leftLead ? leadFoot : trlFoot, dashEnv);
    T.rFoot = lerp(T.rFoot, leftLead ? trlFoot : leadFoot, dashEnv);
    T.lToe  = lerp(T.lToe, leftLead ? -0.08 : -0.12, dashEnv);
    T.rToe  = lerp(T.rToe, leftLead ? -0.12 : -0.08, dashEnv);
    T.lLegZ = lerp(T.lLegZ, 0.04 - legComp, dashEnv);
    T.rLegZ = lerp(T.rLegZ, -0.04 + legComp, dashEnv);

    return lerp(locoSmoothTime, 0.024, dashEnv);
  }

  autoRig.dashPeak = 0;
  autoRig.dashElapsed = 0;
  autoRig.prevDashRem = 0;

  if (speed <= 0.04 && g.weight <= 0.004 && landSq > 0) {
    AUTO_RIG_META.activePosture = 'land';
    // Phase 4: Springy knee-absorbing landing settle with torso catch & arm balance
    T.hipY -= landSq * 0.122;
    T.spRx += landSq * 0.20;
    T.chRx += landSq * 0.10;
    T.hdRx -= landSq * 0.14;
    const bend = 1.02 * Math.sqrt(landSq);
    T.rLegX -= bend * 0.50; T.rKnee += bend; T.rFoot -= bend * 0.50;
    T.lLegX -= bend * 0.50; T.lKnee += bend; T.lFoot -= bend * 0.50;
    T.rArmX += landSq * 0.42; T.lArmX += landSq * 0.42;
    T.rArmZ -= landSq * 0.24; T.lArmZ += landSq * 0.24;
    T.rElX -= landSq * 0.48; T.lElX -= landSq * 0.48;
    applyHoldPoseToAutoRig(autoRig, p, t, T, AUTO_RIG_META);
    return 0.046;
  }

  applyHoldPoseToAutoRig(autoRig, p, t, T, AUTO_RIG_META);
  return locoSmoothTime;
}

function stepAutoRigBones(autoRig, dt, smoothTime) {
  const s = autoRig.poseState;
  const v = autoRig.poseVel;
  autoRig.activePosture = AUTO_RIG_META.activePosture;
  autoRig.handSignR = AUTO_RIG_META.handSignR;
  autoRig.handSignL = AUTO_RIG_META.handSignL;
  autoRig.strikeKind = AUTO_RIG_META.strikeKind;
  autoRig.isKickHit = AUTO_RIG_META.isKickHit;
  autoRig.blackFlashWindow = AUTO_RIG_META.blackFlashWindow;
  autoRig.dashPoseActive = AUTO_RIG_META.dashPoseActive;
  autoRig.punchSnapT = AUTO_RIG_META.punchSnapT;
  autoRig.walkBlend = finite(autoRig.gait.walkBlend, 0);
  autoRig.runBlend = finite(autoRig.gait.runBlend, 0);
  autoRig.sprintBlend = finite(autoRig.gait.sprintBlend, 0);
  // Keep hipRy continuous modulo TAU so 360-degree spinning kicks land seamlessly without unwinding backward
  const isSpinKickActive = AUTO_RIG_META.strikeKind === 'bf_spin_kick';
  if (!isSpinKickActive && Math.abs(AUTO_RIG_TARGET.hipRy - s.hipRy) > Math.PI) {
    const kWrap = Math.round((s.hipRy - AUTO_RIG_TARGET.hipRy) / TAU);
    if (kWrap !== 0) s.hipRy -= kWrap * TAU;
  } else if (isSpinKickActive && AUTO_RIG_TARGET.hipRy < 0.6 && s.hipRy > Math.PI) {
    const kWrap = Math.round((s.hipRy - AUTO_RIG_TARGET.hipRy) / TAU);
    if (kWrap !== 0) s.hipRy -= kWrap * TAU;
  }
  const baseSt = finite(smoothTime, 0.06);
  const safeDt = (Number.isFinite(dt) && dt > 0) ? dt : 0;
  const subSteps = safeDt > 0.017 ? Math.min(4, Math.ceil(safeDt / 0.016)) : 1;
  const subDt = subSteps > 1 ? (safeDt / subSteps) : safeDt;
  for (let i = 0; i < AUTO_RIG_CHANNELS.length; i++) {
    const ch = AUTO_RIG_CHANNELS[i];
    const chSt = Math.max(0.020, baseSt * AUTO_RIG_CHANNEL_GROUP_MUL[i]);
    const tgt = AUTO_RIG_TARGET[ch];
    let cur = s[ch];
    for (let k = 0; k < subSteps; k++) {
      cur = springDamp(cur, tgt, v, ch, chSt, subDt);
    }
    s[ch] = cur;
  }
  autoRig.hipShiftX = finite(s.hipX, 0);
  applyAutoRigPoseDirect(autoRig);
}

/* ============================================================================
 * 4D. GOJO FORM 2 (SHINJUKU BATTLE) 162-BONE RIGIFY BIND-POSE RECOVERY & ENGINE
 * ============================================================================ */

/**
 * Recover clean upright symmetrical A-pose from `skeleton.boneInverses` on Gojo Shinjuku's
 * 162-bone Rigify skeleton, re-parent & center his 4 unskinned floating Shinjuku hand orbs
 * (`Object_139/140` -> `hand.L_116`, `Object_166/167` -> `hand.R_141`), normalize height &
 * grounding, and build a zero-GC parent-world-basis quaternion-conjugated animation driver!
 */
function setupRigifyRig(THREE, root, normGroup, model, entry) {
  ensureScratch(THREE);
  model.updateMatrixWorld(true);

  // 1) Find primary Rigify SkinnedMesh & skeleton
  let primarySkinned = null;
  const skinnedMeshes = [];
  const orbMeshesL = [];
  const orbMeshesR = [];

  model.traverse((obj) => {
    if (!obj || !obj.isMesh) return;
    const nm = String(obj.name || '');
    if (obj.isSkinnedMesh && obj.skeleton && Array.isArray(obj.skeleton.bones) && obj.skeleton.bones.length > 0) {
      skinnedMeshes.push(obj);
      if (!primarySkinned || obj.skeleton.bones.length > primarySkinned.skeleton.bones.length) {
        primarySkinned = obj;
      }
      return;
    }
    // Identify the 4 unskinned Shinjuku floating hand orbs (Object_139/140 left, Object_166/167 right)
    if (nm === 'Object_139' || nm === 'Object_140') {
      orbMeshesL.push(obj);
    } else if (nm === 'Object_166' || nm === 'Object_167') {
      orbMeshesR.push(obj);
    }
  });

  if (!primarySkinned || !primarySkinned.skeleton) return null;
  const skeleton = primarySkinned.skeleton;
  const bones = skeleton.bones;
  const boneInverses = skeleton.boneInverses;

  // 2) Mathematically recover pristine upright bind-pose local transforms from boneInverses!
  //    bindWorld[i] = bindMatrix * inverse(boneInverses[i])
  //    bindLocal[i] = inverse(bindWorld[parent]) * bindWorld[i]
  const bindMatrix = (primarySkinned.bindMatrix && primarySkinned.bindMatrix.isMatrix4)
    ? primarySkinned.bindMatrix
    : new THREE.Matrix4();
  const bindWorld = new Array(bones.length);
  const boneIndexMap = new Map();

  for (let i = 0; i < bones.length; i++) {
    boneIndexMap.set(bones[i], i);
    const inv = boneInverses && boneInverses[i] ? boneInverses[i] : null;
    if (inv && inv.isMatrix4) {
      const bw = inv.clone().invert();
      bw.premultiply(bindMatrix);
      bindWorld[i] = bw;
    } else {
      bindWorld[i] = bones[i].matrixWorld ? bones[i].matrixWorld.clone() : new THREE.Matrix4();
    }
  }

  const mParentInv = new THREE.Matrix4();
  const mLocal = new THREE.Matrix4();
  const tmpPos = new THREE.Vector3();
  const tmpQuat = new THREE.Quaternion();
  const tmpScale = new THREE.Vector3();

  for (let i = 0; i < bones.length; i++) {
    const bone = bones[i];
    if (!bone) continue;
    const p = bone.parent;
    const pIdx = p ? boneIndexMap.get(p) : undefined;
    if (pIdx !== undefined && bindWorld[pIdx]) {
      mParentInv.copy(bindWorld[pIdx]).invert();
    } else if (p && p.matrixWorld) {
      mParentInv.copy(p.matrixWorld).invert();
    } else {
      mParentInv.identity();
    }
    mLocal.multiplyMatrices(mParentInv, bindWorld[i]);
    mLocal.decompose(tmpPos, tmpQuat, tmpScale);

    if (
      Number.isFinite(tmpPos.x) && Number.isFinite(tmpPos.y) && Number.isFinite(tmpPos.z) &&
      Number.isFinite(tmpQuat.x) && Number.isFinite(tmpQuat.y) && Number.isFinite(tmpQuat.z) && Number.isFinite(tmpQuat.w) &&
      Number.isFinite(tmpScale.x) && Number.isFinite(tmpScale.y) && Number.isFinite(tmpScale.z)
    ) {
      bone.position.copy(tmpPos);
      bone.quaternion.copy(tmpQuat).normalize();
      bone.scale.copy(tmpScale);
    }
  }

  model.updateMatrixWorld(true);
  for (let i = 0; i < skinnedMeshes.length; i++) {
    if (skinnedMeshes[i].skeleton && typeof skinnedMeshes[i].skeleton.update === 'function') {
      skinnedMeshes[i].skeleton.update();
    }
  }

  // 3) Center & prepare the 4 unskinned Shinjuku orbs BEFORE normalization (hide so bbox stays exact!)
  const ownedOrbMats = [];
  const centerOrbPair = (meshes, outerColorHex, innerColorHex, innerEmissiveHex) => {
    if (!meshes.length) return null;
    // Prefer inner core bounding center (Object_140 / Object_167) so outer & inner stay strictly concentric
    let refMesh = meshes.find((m) => m.name === 'Object_140' || m.name === 'Object_167') || meshes[0];
    refMesh.geometry.computeBoundingBox();
    const ctr = new THREE.Vector3();
    if (refMesh.geometry.boundingBox && !refMesh.geometry.boundingBox.isEmpty()) {
      refMesh.geometry.boundingBox.getCenter(ctr);
    }
    let outerMat = null;
    let innerMat = null;
    for (let i = 0; i < meshes.length; i++) {
      const om = meshes[i];
      if (om.parent) om.parent.remove(om);
      if (om.geometry) {
        om.geometry.translate(-ctr.x, -ctr.y, -ctr.z);
        om.geometry.computeBoundingBox();
        om.geometry.computeBoundingSphere();
      }
      const isCore = om.name === 'Object_140' || om.name === 'Object_167';
      const mat = new THREE.MeshStandardMaterial({
        name: `${om.name}_shinjuku_orb_mat`,
        color: isCore ? innerColorHex : outerColorHex,
        emissive: isCore ? innerEmissiveHex : outerColorHex,
        emissiveIntensity: isCore ? 1.5 : 0.85,
        roughness: 0.15,
        metalness: 0.0,
        transparent: true,
        opacity: isCore ? 0.86 : 0.18,
        blending: isCore ? THREE.NormalBlending : THREE.AdditiveBlending,
        depthWrite: false,
        side: THREE.FrontSide,
      });
      mat.userData = { _skipAnimeOutline: true, _skipAnimeCel: true };
      ownedOrbMats.push(mat);
      if (isCore) innerMat = mat;
      else outerMat = mat;
      om.material = mat;
      om.position.set(0, 0, 0);
      om.rotation.set(0, 0, 0);
      om.scale.set(1, 1, 1);
      om.castShadow = false;
      om.receiveShadow = false;
      om.frustumCulled = false;
      om.renderOrder = isCore ? 8 : 7;
      om.userData = { isAnimeAccent: true, isGojoOrb: true, _skipAnimeOutline: true };
    }
    return { meshes, outerMat, innerMat };
  };

  const orbLInfo = centerOrbPair(orbMeshesL, 0x22d8ff, 0xdcfbff, 0x70f0ff);
  const orbRInfo = centerOrbPair(orbMeshesR, 0xff284e, 0xffe4ec, 0xff6b86);

  // 4) Exact bind-pose height & grounding normalization across skinned body/hair vertices
  const targetHeight = (entry && Number.isFinite(entry.targetHeight) && entry.targetHeight > 0.2)
    ? entry.targetHeight
    : 1.86;

  root.updateMatrixWorld(true);
  const rawBox = new THREE.Box3();
  for (let mi = 0; mi < skinnedMeshes.length; mi++) {
    const sm = skinnedMeshes[mi];
    if (!sm.geometry || !sm.geometry.attributes || !sm.geometry.attributes.position) continue;
    const pos = sm.geometry.attributes.position;
    if (sm.skeleton && typeof sm.skeleton.update === 'function') sm.skeleton.update();
    for (let i = 0; i < pos.count; i++) {
      _sVecA.fromBufferAttribute(pos, i);
      if (typeof sm.applyBoneTransform === 'function') sm.applyBoneTransform(i, _sVecA);
      _sVecA.applyMatrix4(sm.matrixWorld);
      if (Number.isFinite(_sVecA.x) && Number.isFinite(_sVecA.y) && Number.isFinite(_sVecA.z)) {
        rawBox.expandByPoint(_sVecA);
      }
    }
  }

  const rawSpanY = (!rawBox.isEmpty() && Number.isFinite(rawBox.max.y - rawBox.min.y))
    ? (rawBox.max.y - rawBox.min.y)
    : targetHeight;
  const safeSc = (rawSpanY > 1e-4 && rawSpanY < 1e4) ? (targetHeight / rawSpanY) : 1.0;
  normGroup.scale.setScalar(safeSc);
  root.updateMatrixWorld(true);

  // Three.js GLTFLoader strips dots via PropertyBinding.sanitizeNodeName (e.g. 'upper_arm.L_118' -> 'upper_armL_118')!
  const findBone = (name) => {
    const clean = String(name || '').replace(/\./g, '');
    for (let i = 0; i < bones.length; i++) {
      const b = bones[i];
      if (!b || !b.name) continue;
      if (b.name === name || b.name === clean || b.name.replace(/\./g, '') === clean) return b;
    }
    return model.getObjectByName(name) || model.getObjectByName(clean) || null;
  };

  const bHips       = findBone('spine_162');
  const bSpine      = findBone('spine.001_149');
  const bChest      = findBone('spine.002_148');
  const bUpperChest = findBone('spine.003_147');
  const bNeck       = findBone('spine.004_94');
  const bNeckUpper  = findBone('spine.005_93');
  const bHead       = findBone('spine.006_92');
  const bShL        = findBone('shoulder.L_119');
  const bUpArmL     = findBone('upper_arm.L_118');
  const bLoArmL     = findBone('forearm.L_117');
  const bHandL      = findBone('hand.L_116');
  const bShR        = findBone('shoulder.R_144');
  const bUpArmR     = findBone('upper_arm.R_143');
  const bLoArmR     = findBone('forearm.R_142');
  const bHandR      = findBone('hand.R_141');
  const bUpLegL     = findBone('thigh.L_156');
  const bLoLegL     = findBone('shin.L_155');
  const bFootL      = findBone('foot.L_154');
  const bToeL       = findBone('toe.L_152');
  const bUpLegR     = findBone('thigh.R_161');
  const bLoLegR     = findBone('shin.R_160');
  const bFootR      = findBone('foot.R_159');
  const bToeR       = findBone('toe.R_157');
  const bEyeL       = findBone('eye.L_52');
  const bEyeR       = findBone('eye.R_53');

  // Center X/Z on spine_162 and ground minY flush to 0!
  let cx = 0, cz = 0;
  if (bHips && typeof bHips.getWorldPosition === 'function') {
    bHips.getWorldPosition(_sVecA);
    cx = finite(_sVecA.x, 0);
    cz = finite(_sVecA.z, 0);
  } else if (!rawBox.isEmpty()) {
    cx = (rawBox.min.x + rawBox.max.x) * 0.5 * safeSc;
    cz = (rawBox.min.z + rawBox.max.z) * 0.5 * safeSc;
  }
  const baseY = (!rawBox.isEmpty() && Number.isFinite(rawBox.min.y)) ? (-rawBox.min.y * safeSc) : 0;
  normGroup.position.set(-cx, baseY, -cz);
  root.updateMatrixWorld(true);

  // 5) Re-parent centered Shinjuku orbs to hand.L_116 & hand.R_141 (hidden during all non-skill postures!)
  const orbGroupL = attachNormalizedGLBMount(
    THREE, 'gojo_shinjuku_orbL', bHandL, model,
    [0.025, -0.072, 0.058], [0, 0, 0], [0.45, 1.02, 0.06]
  );
  orbGroupL.visible = false;
  orbGroupL.userData = { isAnimeAccent: true, isGojoOrb: true };
  if (orbLInfo) {
    for (let i = 0; i < orbLInfo.meshes.length; i++) {
      orbLInfo.meshes[i].scale.setScalar(0.76);
      orbGroupL.add(orbLInfo.meshes[i]);
    }
  }

  const orbGroupR = attachNormalizedGLBMount(
    THREE, 'gojo_shinjuku_orbR', bHandR, model,
    [-0.025, -0.072, 0.058], [0, 0, 0], [-0.45, 1.02, 0.06]
  );
  orbGroupR.visible = false;
  orbGroupR.userData = { isAnimeAccent: true, isGojoOrb: true };
  if (orbRInfo) {
    for (let i = 0; i < orbRInfo.meshes.length; i++) {
      orbRInfo.meshes[i].scale.setScalar(0.76);
      orbGroupR.add(orbRInfo.meshes[i]);
    }
  }

  // Pre-normalized upright character-space mounts for VFX & anime accents
  const headMount = attachNormalizedGLBMount(
    THREE, 'rigify_headMount', bHead, model,
    [0, 0, 0], [0, 0, 0], [0, targetHeight * 0.88, 0]
  );
  const chestMount = attachNormalizedGLBMount(
    THREE, 'rigify_chestMount', bChest || bUpperChest, model,
    [0, 0, 0], [0, 0, 0], [0, targetHeight * 0.68, 0]
  );
  const leftHandTip = attachNormalizedGLBMount(
    THREE, 'rigify_leftHandTip', bHandL, model,
    [0.032, -0.088, 0.042], [0, 0, 0], [0.46, 1.0, 0.04]
  );
  const rightHandTip = attachNormalizedGLBMount(
    THREE, 'rigify_rightHandTip', bHandR, model,
    [-0.032, -0.088, 0.042], [0, 0, 0], [-0.46, 1.0, 0.04]
  );

  // 6) Capture exact parent-world-basis bind frames for every controlled Rigify bone
  const namedBones = {
    hips: bHips, spine: bSpine, chest: bChest, upperChest: bUpperChest,
    neck: bNeck, neckUpper: bNeckUpper, head: bHead,
    shoulderL: bShL, upperArmL: bUpArmL, lowerArmL: bLoArmL, handL: bHandL,
    shoulderR: bShR, upperArmR: bUpArmR, lowerArmR: bLoArmR, handR: bHandR,
    upperLegL: bUpLegL, lowerLegL: bLoLegL, footL: bFootL, toeL: bToeL,
    upperLegR: bUpLegR, lowerLegR: bLoLegR, footR: bFootR, toeR: bToeR,
    eyeL: bEyeL, eyeR: bEyeR,
  };

  root.updateMatrixWorld(true);
  const rigFrames = Object.create(null);
  const frameKeys = Object.keys(namedBones);
  for (let i = 0; i < frameKeys.length; i++) {
    const k = frameKeys[i];
    const b = namedBones[k];
    if (!b || !b.quaternion) continue;
    const parentBindWorldQ = new THREE.Quaternion();
    if (b.parent && typeof b.parent.getWorldQuaternion === 'function') {
      b.parent.getWorldQuaternion(parentBindWorldQ);
    }
    const invParentBindWorldQ = parentBindWorldQ.clone().invert();
    rigFrames[k] = {
      bone: b,
      bindLocalQ: b.quaternion.clone(),
      bindLocalPos: b.position ? b.position.clone() : new THREE.Vector3(),
      parentBindWorldQ,
      invParentBindWorldQ,
    };
  }

  // 6B) Map ALL real Rigify facial bones robustly (handling dot-stripped Three.js names & case-insensitively)
  const findFaceBone = (pattern) => {
    for (let i = 0; i < bones.length; i++) {
      const b = bones[i];
      if (!b || !b.name) continue;
      const clean = b.name.replace(/\./g, '').toLowerCase();
      if (pattern.test(clean)) return b;
    }
    return null;
  };

  const faceBoneDefs = {
    // Eyelids: lidTL_72..75, lidBL_76..79, lidTR_84..87, lidBR_88..91
    lidTL0: /^lidtl_\d+$/,      lidTL1: /^lidtl001_\d+$/,   lidTL2: /^lidtl002_\d+$/,   lidTL3: /^lidtl003_\d+$/,
    lidBL0: /^lidbl_\d+$/,      lidBL1: /^lidbl001_\d+$/,   lidBL2: /^lidbl002_\d+$/,   lidBL3: /^lidbl003_\d+$/,
    lidTR0: /^lidtr_\d+$/,      lidTR1: /^lidtr001_\d+$/,   lidTR2: /^lidtr002_\d+$/,   lidTR3: /^lidtr003_\d+$/,
    lidBR0: /^lidbr_\d+$/,      lidBR1: /^lidbr001_\d+$/,   lidBR2: /^lidbr002_\d+$/,   lidBR3: /^lidbr003_\d+$/,
    // Eyebrows: upper chained browTL_29..26 / browTR_42..39, lower independent browBL_68..71 / browBR_80..83
    browTL0: /^browtl_\d+$/,    browTL1: /^browtl001_\d+$/, browTL2: /^browtl002_\d+$/, browTL3: /^browtl003_\d+$/,
    browTR0: /^browtr_\d+$/,    browTR1: /^browtr001_\d+$/, browTR2: /^browtr002_\d+$/, browTR3: /^browtr003_\d+$/,
    browBL0: /^browbl_\d+$/,    browBL1: /^browbl001_\d+$/, browBL2: /^browbl002_\d+$/, browBL3: /^browbl003_\d+$/,
    browBR0: /^browbr_\d+$/,    browBR1: /^browbr001_\d+$/, browBR2: /^browbr002_\d+$/, browBR3: /^browbr003_\d+$/,
    // Lips & Cheeks: lipTL_6, lipTL001_5, lipTR_25, lipTR001_24, lipBL_7..8, lipBR_9..10, cheekTL_57, cheekTR_61
    lipTL0: /^liptl_\d+$/,      lipTL1: /^liptl001_\d+$/,
    lipTR0: /^liptr_\d+$/,      lipTR1: /^liptr001_\d+$/,
    lipBL0: /^lipbl_\d+$/,      lipBL1: /^lipbl001_\d+$/,
    lipBR0: /^lipbr_\d+$/,      lipBR1: /^lipbr001_\d+$/,
    cheekTL: /^cheektl_\d+$/,   cheekTR: /^cheektr_\d+$/,
    // Jaw & Chin: jaw_13, chin_12
    jaw: /^jaw_\d+$/,           chin: /^chin_\d+$/,
  };

  const faceFrames = Object.create(null);
  const faceDefKeys = Object.keys(faceBoneDefs);
  let faceBoneCount = 0;
  for (let i = 0; i < faceDefKeys.length; i++) {
    const fk = faceDefKeys[i];
    const fb = findFaceBone(faceBoneDefs[fk]);
    if (!fb || !fb.quaternion) continue;
    const pWorldQ = new THREE.Quaternion();
    let pWorldSc = safeSc;
    if (fb.parent && typeof fb.parent.getWorldQuaternion === 'function') {
      fb.parent.getWorldQuaternion(pWorldQ);
    }
    if (fb.parent && typeof fb.parent.getWorldScale === 'function') {
      fb.parent.getWorldScale(_sVecA);
      const avgSc = (Math.abs(_sVecA.x) + Math.abs(_sVecA.y) + Math.abs(_sVecA.z)) / 3;
      if (Number.isFinite(avgSc) && avgSc > 1e-4) pWorldSc = avgSc;
    }
    faceFrames[fk] = {
      bone: fb,
      bindLocalQ: fb.quaternion.clone(),
      bindLocalPos: fb.position ? fb.position.clone() : new THREE.Vector3(),
      parentBindWorldQ: pWorldQ,
      invParentBindWorldQ: pWorldQ.clone().invert(),
      parentWorldScale: pWorldSc,
    };
    faceBoneCount += 1;
  }
  const facialRigActive = faceBoneCount >= 20 && !!rigFrames.eyeL && !!rigFrames.eyeR;

  // Critically-damped living anime facial state (ZERO per-frame GC!)
  const faceState = {
    state: 'smirk',
    blinkTimer: 1.9,
    blinkAnim: 0,
    blinkCount: 0,
    blinkWeight: 0,
    jawOpen: 0,
    browFurrow: 0,
    smirk: 0.72,
    grinWide: 0,
    lipOpen: 0,
    eyeWide: 0,
    saccadeTimer: 1.35,
    saccadeCount: 0,
    eyeTargetYaw: 0.02,
    eyeTargetPitch: 0.0,
    eyeYaw: 0,
    eyePitch: 0,
  };
  const faceVel = {
    blink: 0, jaw: 0, brow: 0, smirk: 0, grin: 0, lipOpen: 0, eyeWide: 0, eyeYaw: 0, eyePitch: 0,
  };

  // Capture Rigify finger bone chains for lifelike relaxed curl, fists, Unlimited Void & Red pointing!
  const collectFingerChain = (prefixes, side) => {
    const out = [];
    for (let p = 0; p < prefixes.length; p++) {
      const pfx = prefixes[p];
      const chain = [];
      for (let seg = 1; seg <= 3; seg++) {
        const re = new RegExp(`^${pfx}\\.?0${seg}\\.?${side}_\\d+$`, 'i');
        let found = null;
        for (let i = 0; i < bones.length; i++) {
          if (bones[i] && re.test(bones[i].name)) { found = bones[i]; break; }
        }
        if (found) {
          chain.push({ bone: found, bindLocalQ: found.quaternion.clone() });
        }
      }
      out.push(chain);
    }
    return out;
  };
  // Order: [index, middle, ring, pinky, thumb]
  const fingerPfx = ['f_index', 'f_middle', 'f_ring', 'f_pinky', 'thumb'];
  const fingersL = collectFingerChain(fingerPfx, 'L');
  const fingersR = collectFingerChain(fingerPfx, 'R');
  calibrateHandAxes(THREE, bHandL, fingersL, 1);
  calibrateHandAxes(THREE, bHandR, fingersR, -1);

  // Measure real normalized limb dimensions directly from Gojo Shinjuku's recovered bind pose!
  const getWPos = (b, fallback) => {
    const out = new THREE.Vector3(fallback[0], fallback[1], fallback[2]);
    if (b && typeof b.getWorldPosition === 'function') b.getWorldPosition(out);
    return out;
  };
  const pHips  = getWPos(bHips,   [0, 0.90, 0]);
  const pUpArm = getWPos(bUpArmL, [0.20, 1.45, 0]);
  const pHand  = getWPos(bHandL,  [0.45, 1.05, 0]);
  const pThigh = getWPos(bUpLegL, [0.12, 0.95, 0]);
  const pShin  = getWPos(bLoLegL, [0.17, 0.64, 0]);
  const pFoot  = getWPos(bFootL,  [0.21, 0.09, 0]);

  const thighLen = clamp(pThigh.distanceTo(pShin), 0.22, 0.55);
  const shinLen = clamp(pShin.distanceTo(pFoot), 0.25, 0.65);
  const ankleHeight = clamp(pFoot.y, 0.05, 0.14);
  const hipWidth = clamp(Math.abs(pThigh.x), 0.08, 0.16);
  const bindArmSlopeDown = Math.atan2(
    Math.max(0.01, pUpArm.y - pHand.y),
    Math.max(0.05, Math.abs(pHand.x - pUpArm.x))
  );
  const armRestDropZ = clamp(1.30 - bindArmSlopeDown, 0.20, 1.05);
  const bindLegOutAngle = clamp(
    Math.atan2(Math.max(0, Math.abs(pFoot.x) - Math.abs(pThigh.x)), Math.max(0.3, pThigh.y - pFoot.y)),
    0, 0.14
  );

  let hipsYScale = safeSc;
  if (bHips && bHips.parent && typeof bHips.parent.getWorldScale === 'function') {
    bHips.parent.getWorldScale(_sVecA);
    if (Number.isFinite(_sVecA.y) && Math.abs(_sVecA.y) > 1e-4) {
      hipsYScale = Math.abs(_sVecA.y);
    }
  }

  const hb = {};
  for (let i = 0; i < GLB_BONE_KEYS.length; i++) hb[GLB_BONE_KEYS[i]] = null;
  hb.hips = bHips;
  hb.spine = bSpine;
  hb.chest = bChest;
  hb.upperChest = bUpperChest;
  hb.neck = bNeck;
  hb.head = bHead;
  hb.leftShoulder = bShL;
  hb.leftUpperArm = bUpArmL;
  hb.leftLowerArm = bLoArmL;
  hb.leftHand = bHandL;
  hb.rightShoulder = bShR;
  hb.rightUpperArm = bUpArmR;
  hb.rightLowerArm = bLoArmR;
  hb.rightHand = bHandR;
  hb.leftUpperLeg = bUpLegL;
  hb.leftLowerLeg = bLoLegL;
  hb.leftFoot = bFootL;
  hb.rightUpperLeg = bUpLegR;
  hb.rightLowerLeg = bLoLegR;
  hb.rightFoot = bFootR;

  const poseState = {};
  const poseVel = {};
  for (let i = 0; i < AUTO_RIG_CHANNELS.length; i++) {
    const ch = AUTO_RIG_CHANNELS[i];
    poseState[ch] = 0;
    poseVel[ch] = 0;
  }
  poseState.rArmZ = armRestDropZ + 0.16;
  poseState.lArmZ = -(armRestDropZ + 0.16);
  poseState.rElX = -0.32;
  poseState.lElX = -0.26;
  poseState.rLegZ = bindLegOutAngle * 0.65;
  poseState.lLegZ = -bindLegOutAngle * 0.65;
  poseState.rFist = 0.28;
  poseState.lFist = 0.28;

  const handStateL = createSmoothHandState('rigify', 'relax', poseState.lFist);
  const handStateR = createSmoothHandState('rigify', 'relax', poseState.rFist);

  const armBasis = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), HALF_PI - bindArmSlopeDown);
  const armBasisInv = armBasis.clone().invert();
  const baseBlueCol = new THREE.Color(0x22d8ff);
  const baseRedCol = new THREE.Color(0xff284e);
  const purpleCol = new THREE.Color(0xb442ff);
  const voidCol = new THREE.Color(0x70f8ff);
  const blackFlashCol = new THREE.Color(0x38e4ff);

  const rigifyCtrl = {
    isRigify: true,
    rigType: 'rigify',
    modelId: (entry && entry.id) || 'gojo-shinjuku-glb',
    combatStyle: (entry && entry.combatStyle) || 'brawler',
    punchStyle: 'gojo_martial',
    skeleton,
    bones,
    skinnedMeshes,
    hb,
    boneMap: namedBones,
    rigFrames,
    faceFrames,
    faceBoneCount,
    facialRigActive,
    faceState,
    fingersL,
    fingersR,
    handStateL,
    handStateR,
    orbGroupL,
    orbGroupR,
    orbLInfo,
    orbRInfo,
    ownedOrbMats,
    orbScaleL: 0,
    orbScaleR: 0,
    headMount,
    chestMount,
    leftHandTip,
    rightHandTip,
    hipsRestY: pHips.y,
    hipsYScale,
    thighLen,
    shinLen,
    ankleHeight,
    backDepth: 0.16,
    hasWideSleeves: false,
    hipWidth,
    legOutComp: bindLegOutAngle * 0.68,
    armRestDropZ,
    armBasis,
    armBasisInv,
    targetHeight,
    safeSc,
    baseY,
    profile: (entry && entry.skillProfile) || 'gojo',
    poseState,
    poseVel,
    gait: createHeroGait(),
    crawlPh: 0,
    jumpSide: 1,
    jumpAge: 0,
    fallSpeed: 0,
    impact: 0,
    floorOffset: 0,
    floorDeltaHist: new Float32Array(60),
    floorDeltaIdx: 0,
    maxFloorDelta: 0,
    prevSpeed: 0,
    prevGrounded: true,
    landSquatT: 0,
    launchPitch: 0,
    brakeSettle: 0,
    turnBank: 0,
    turnRateCur: 0,
    locoVel: { bank: 0, launch: 0, brake: 0, floor: 0 },
    dashPeak: 0,
    dashElapsed: 0,
    prevDashRem: 0,
    dashSide: 1,
    dashPoseActive: false,
    walkBlend: 0,
    runBlend: 0,
    sprintBlend: 0,
    hipShiftX: 0,
    punchSnapT: 0,
    activePosture: 'idle',
    handSignR: 'relax',
    handSignL: 'relax',
    strikeKind: null,
    isKickHit: false,
    blackFlashWindow: false,
  };

  // Helper: apply character-space world delta to a Rigify bone via exact parent-world-basis conjugation!
  // qLocal = (invParentBindWorldQ * qWorldDelta * parentBindWorldQ) * bindLocalQ
  function applyRigifyDelta(key, rx, ry, rz, useArmBasisSide = 0) {
    const f = rigFrames[key];
    if (!f || !f.bone || !f.bone.quaternion) return;
    _sEuler.set(finite(rx, 0), finite(ry, 0), finite(rz, 0), 'YXZ');
    _sQuatA.setFromEuler(_sEuler);
    if (useArmBasisSide === -1) {
      // Right forearm/wrist conjugated into A-pose arm plane
      _sQuatD.copy(armBasisInv).multiply(_sQuatA).multiply(armBasis);
      _sQuatA.copy(_sQuatD);
    } else if (useArmBasisSide === 1) {
      // Left forearm/wrist conjugated into A-pose arm plane
      _sQuatD.copy(armBasis).multiply(_sQuatA).multiply(armBasisInv);
      _sQuatA.copy(_sQuatD);
    }
    _sQuatB.copy(f.invParentBindWorldQ).multiply(_sQuatA).multiply(f.parentBindWorldQ);
    _sQuatC.copy(_sQuatB).multiply(f.bindLocalQ);
    if (
      Number.isFinite(_sQuatC.x) && Number.isFinite(_sQuatC.y) &&
      Number.isFinite(_sQuatC.z) && Number.isFinite(_sQuatC.w)
    ) {
      f.bone.quaternion.copy(_sQuatC);
    }
  }

  // Runtime-calibrated zero-GC smooth staggered 30-finger helper (shared with Young Gojo, Goku & Igris!)
  function applyHandGesture(signL, signR, fistL, fistR, dt = 0, t = 0) {
    if (HAND_GESTURE_SET.has(signL)) rigifyCtrl.handSignL = signL;
    if (HAND_GESTURE_SET.has(signR)) rigifyCtrl.handSignR = signR;
    if (Number.isFinite(fistL)) poseState.lFist = clamp(fistL, 0, 1);
    if (Number.isFinite(fistR)) poseState.rFist = clamp(fistR, 0, 1);
    stepSmoothHandState(handStateL, poseState.lFist, rigifyCtrl.handSignL, dt, t);
    stepSmoothHandState(handStateR, poseState.rFist, rigifyCtrl.handSignR, dt, t);
    applySmoothHandPose(fingersL, handStateL);
    applySmoothHandPose(fingersR, handStateR);
  }

  // Helpers: apply anatomically safe character-space position/rotation offsets on Gojo Form 2's Rigify facial bones!
  function applyFacePosOffset(key, dx, dy, dz) {
    const f = faceFrames[key];
    if (!f || !f.bone || !f.bone.position) return;
    const invSc = 1 / Math.max(0.05, f.parentWorldScale);
    _sVecA.set(finite(dx, 0) * invSc, finite(dy, 0) * invSc, finite(dz, 0) * invSc);
    _sVecA.applyQuaternion(f.invParentBindWorldQ);
    if (Number.isFinite(_sVecA.x) && Number.isFinite(_sVecA.y) && Number.isFinite(_sVecA.z)) {
      f.bone.position.copy(f.bindLocalPos).add(_sVecA);
    }
  }

  function applyFaceRotDelta(key, rx, ry, rz) {
    const f = faceFrames[key];
    if (!f || !f.bone || !f.bone.quaternion) return;
    _sEuler.set(finite(rx, 0), finite(ry, 0), finite(rz, 0), 'YXZ');
    _sQuatA.setFromEuler(_sEuler);
    _sQuatB.copy(f.invParentBindWorldQ).multiply(_sQuatA).multiply(f.parentBindWorldQ);
    _sQuatC.copy(_sQuatB).multiply(f.bindLocalQ);
    if (
      Number.isFinite(_sQuatC.x) && Number.isFinite(_sQuatC.y) &&
      Number.isFinite(_sQuatC.z) && Number.isFinite(_sQuatC.w)
    ) {
      f.bone.quaternion.copy(_sQuatC);
    }
  }

  function updateFace(dt, t, P, previewPoseName) {
    if (!facialRigActive) return;
    const safeDt = (Number.isFinite(dt) && dt > 0) ? Math.min(dt, 0.05) : 0;
    const safeT = finite(t, 0);
    const p = P || {};

    // 1) Resolve JJK state-driven facial acting mode: 'smirk' | 'focus' | 'shout' | 'chant' | 'sleep'
    let exprState = 'smirk';
    const posture = previewPoseName ? 'stand' : (p.posture || 'stand');
    const skillId = (!previewPoseName && p.heroSkill && finite(p.heroSkillT, 0) > 0) ? String(p.heroSkill) : '';
    const atk = (!previewPoseName) ? Math.max(0, finite(p.atk, 0)) : 0;
    const speed = (!previewPoseName) ? Math.max(0, finite(p.speed, 0)) : 0;
    const grounded = previewPoseName ? true : (p.grounded !== false);

    if (posture === 'sleep') {
      exprState = 'sleep';
    } else if (skillId) {
      const dur = Math.max(0.15, finite(p.heroSkillDur, 1.0));
      const rem = Math.max(0, finite(p.heroSkillT, 0));
      const u = clamp(1 - rem / dur, 0, 1);
      const fr = skillId === 'gojo_purple' ? purpleRelease
        : (skillId === 'gojo_void' ? 0.58 : (skillId === 'gojo_red' ? 0.50 : (skillId === 'gojo_blue' ? 0.46 : (skillId === 'gojo_teleport' ? 0.38 : 0.37))));
      exprState = skillId === 'gojo_teleport'
        ? (u < fr ? 'focus' : 'smirk')
        : (u < fr ? 'chant' : 'shout');
    } else if (atk > 0) {
      const hitIdx = ((p.combo | 0) % 6 + 6) % 6;
      exprState = (hitIdx === 3 || hitIdx === 5) ? 'shout' : 'focus';
    } else if (previewPoseName === 'ready') {
      exprState = 'focus';
    } else if (!previewPoseName && (speed > 3.6 || !grounded || finite(p.dash, 0) > 0)) {
      exprState = 'focus';
    } else {
      exprState = 'smirk';
    }
    faceState.state = exprState;

    // 2) Organic Natural Blinking (every ~2.8-4.4s, rapid 0.14s close/open; closed in sleep; focused wide in combat/chant!)
    let tgtBlink = 0;
    if (exprState === 'sleep') {
      tgtBlink = 1.0;
      faceState.blinkAnim = 0;
    } else {
      if (safeDt > 0) {
        if (faceState.blinkAnim > 0) {
          faceState.blinkAnim = Math.max(0, faceState.blinkAnim - safeDt);
        } else {
          const suppressRate = (exprState === 'shout' || exprState === 'chant') ? 0.32 : (exprState === 'focus' ? 0.65 : 1.0);
          faceState.blinkTimer -= safeDt * suppressRate;
          if (faceState.blinkTimer <= 0) {
            faceState.blinkAnim = 0.14;
            faceState.blinkCount += 1;
            const h = 0.5 + 0.5 * Math.sin(safeT * 2.37 + faceState.blinkCount * 1.91);
            faceState.blinkTimer = 2.8 + h * 1.6;
          }
        }
      }
      if (faceState.blinkAnim > 0) {
        const bProg = 1.0 - faceState.blinkAnim / 0.14; // 0 -> 1 over 0.14s
        // Fast organic close (0..0.38) -> smooth crisp reopen (0.38..1.0)
        tgtBlink = bProg < 0.38
          ? smoothstep(0.0, 0.38, bProg)
          : (1.0 - smoothstep(0.38, 1.0, bProg));
      }
    }

    // 3) Natural Eye Saccades & Combat Target Focus Lock
    const lockForward = exprState === 'focus' || exprState === 'shout' || exprState === 'chant' || exprState === 'sleep';
    if (lockForward) {
      faceState.eyeTargetYaw = 0;
      faceState.eyeTargetPitch = exprState === 'sleep' ? 0.04 : 0;
    } else {
      if (safeDt > 0) {
        faceState.saccadeTimer -= safeDt;
        if (faceState.saccadeTimer <= 0) {
          faceState.saccadeCount += 1;
          const scN = faceState.saccadeCount;
          const sY = Math.sin(scN * 2.71 + safeT * 0.43);
          const sP = Math.cos(scN * 1.93 + safeT * 0.31);
          faceState.eyeTargetYaw = clamp(sY * 0.068, -0.072, 0.072);
          faceState.eyeTargetPitch = clamp(sP * 0.024, -0.028, 0.028);
          faceState.saccadeTimer = 1.35 + (0.5 + 0.5 * Math.sin(scN * 3.17)) * 1.45;
        }
      }
      const turnBias = clamp(finite(rigifyCtrl.turnRateCur, 0) * 0.025, -0.055, 0.055);
      faceState.eyeTargetYaw = clamp(faceState.eyeTargetYaw + turnBias * 0.35, -0.082, 0.082);
    }

    // 4) State-Driven Target Facial Weights (handsome MAPPA Gojo proportions — zero pinched mouth or cheek-teeth clipping!)
    let tgtJaw = 0;
    let tgtBrow = 0;
    let tgtSmirk = 0;
    let tgtGrin = 0;
    let tgtLipOpen = 0;
    let tgtEyeWide = 0;

    if (exprState === 'smirk') {
      tgtSmirk = 0.72 + 0.10 * Math.sin(safeT * 0.85);
      tgtBrow = 0.0;
      tgtJaw = 0.0;
      tgtGrin = 0.0;
      tgtLipOpen = 0.0;
      tgtEyeWide = 0.08;
    } else if (exprState === 'focus') {
      const isDashFocus = !!rigifyCtrl.dashPoseActive || (!previewPoseName && finite(p.dash, 0) > 0);
      const sprFocus = (!previewPoseName && !isDashFocus)
        ? clamp(Math.max(finite(rigifyCtrl.sprintBlend, 0), p.sprinting ? 0.85 : 0), 0, 1)
        : 0;
      tgtSmirk = isDashFocus ? 0.16 : lerp(0.28, 0.18, sprFocus);
      tgtBrow = isDashFocus ? 0.74 : lerp(0.56, 0.72, sprFocus);
      tgtJaw = isDashFocus ? 0.03 : lerp(0.02, 0.04, sprFocus);
      tgtGrin = isDashFocus ? 0.36 : lerp(0.30, 0.38, sprFocus);
      tgtLipOpen = isDashFocus ? 0.10 : lerp(0.07, 0.12, sprFocus);
      tgtEyeWide = isDashFocus ? 0.30 : lerp(0.18, 0.28, sprFocus);
    } else if (exprState === 'chant') {
      // Rhythmic anime Domain / Hollow Purple incantation cadence showcasing wide crystalline Six Eyes
      const syll = 0.5 + 0.5 * Math.sin(safeT * 10.4) * Math.cos(safeT * 3.7);
      tgtSmirk = 0.18;
      tgtBrow = 0.62;
      tgtJaw = 0.065 + 0.105 * syll;
      tgtGrin = 0.20;
      tgtLipOpen = 0.18 + 0.28 * syll;
      tgtEyeWide = 0.44;
    } else if (exprState === 'shout') {
      // Charismatic Black Flash finisher / skill unleash battle cry (clean vertical opening, zero cheek stretch!)
      const isBF = !!rigifyCtrl.blackFlashWindow;
      const pulse = 0.88 + 0.12 * Math.sin(safeT * 18.0);
      tgtSmirk = 0.0;
      tgtBrow = isBF ? 0.90 : 0.82;
      tgtJaw = (isBF ? 0.23 : 0.19) * pulse;
      tgtGrin = 0.48;
      tgtLipOpen = 0.70;
      tgtEyeWide = 0.40;
    } else {
      // 'sleep': completely relaxed neutral jaw, brows, mouth
      tgtSmirk = 0.0;
      tgtBrow = 0.0;
      tgtJaw = 0.0;
      tgtGrin = 0.0;
      tgtLipOpen = 0.0;
      tgtEyeWide = 0.0;
    }

    const blinkSmooth = exprState === 'sleep' ? 0.12 : (faceState.blinkAnim > 0 ? 0.011 : 0.022);
    const exprSmooth = exprState === 'shout' ? 0.032 : (exprState === 'chant' ? 0.045 : 0.075);
    faceState.blinkWeight = clamp(springDampSub(faceState.blinkWeight, tgtBlink, faceVel, 'blink', blinkSmooth, safeDt), 0, 1);
    faceState.jawOpen     = clamp(springDampSub(faceState.jawOpen,     tgtJaw,   faceVel, 'jaw',   exprSmooth, safeDt), 0, 0.26);
    faceState.browFurrow  = clamp(springDampSub(faceState.browFurrow,  tgtBrow,  faceVel, 'brow',  exprSmooth, safeDt), 0, 1);
    faceState.smirk       = clamp(springDampSub(faceState.smirk,       tgtSmirk, faceVel, 'smirk', 0.095,      safeDt), 0, 1);
    faceState.grinWide    = clamp(springDampSub(faceState.grinWide,    tgtGrin,  faceVel, 'grin',  exprSmooth, safeDt), 0, 1);
    faceState.lipOpen     = clamp(springDampSub(faceState.lipOpen,     tgtLipOpen, faceVel, 'lipOpen', exprSmooth, safeDt), 0, 1);
    faceState.eyeWide     = clamp(springDampSub(faceState.eyeWide,     tgtEyeWide, faceVel, 'eyeWide', exprSmooth, safeDt), 0, 1);
    faceState.eyeYaw      = clamp(springDampSub(faceState.eyeYaw,      faceState.eyeTargetYaw,   faceVel, 'eyeYaw',   0.048, safeDt), -0.09, 0.09);
    faceState.eyePitch    = clamp(springDampSub(faceState.eyePitch,    faceState.eyeTargetPitch, faceVel, 'eyePitch', 0.048, safeDt), -0.04, 0.04);

    // 5) Apply Eyelids (smooth arch framing crystalline Six Eyes; crisp organic blink & sleep closure!)
    const bl = faceState.blinkWeight;
    const wide = 0.44 * faceState.eyeWide * (1.0 - bl);
    const squint = (0.16 + faceState.smirk * 0.18 + faceState.browFurrow * 0.34) * (1.0 - bl);
    const upDropC = -0.0112 * bl + 0.0019 * wide;
    const upDropM = -0.0090 * bl + 0.0015 * wide;
    const upDropO = -0.0036 * bl + 0.0006 * wide;
    const upFwd   =  0.0022 * bl;
    const loLiftC =  0.0044 * bl + 0.0011 * squint;
    const loLiftM =  0.0034 * bl + 0.0008 * squint;
    const loLiftO =  0.0016 * bl + 0.0004 * squint;
    const loFwd   =  0.0010 * bl;

    applyFacePosOffset('lidTL0', 0, upDropO, upFwd * 0.4);
    applyFacePosOffset('lidTL1', 0, upDropM, upFwd * 0.85);
    applyFacePosOffset('lidTL2', 0, upDropC, upFwd);
    applyFacePosOffset('lidTL3', 0, upDropM, upFwd * 0.85);
    applyFacePosOffset('lidTR0', 0, upDropO, upFwd * 0.4);
    applyFacePosOffset('lidTR1', 0, upDropM, upFwd * 0.85);
    applyFacePosOffset('lidTR2', 0, upDropC, upFwd);
    applyFacePosOffset('lidTR3', 0, upDropM, upFwd * 0.85);

    applyFacePosOffset('lidBL0', 0, loLiftO, loFwd * 0.5);
    applyFacePosOffset('lidBL1', 0, loLiftM, loFwd * 0.85);
    applyFacePosOffset('lidBL2', 0, loLiftC, loFwd);
    applyFacePosOffset('lidBL3', 0, loLiftO, loFwd * 0.5);
    applyFacePosOffset('lidBR0', 0, loLiftO, loFwd * 0.5);
    applyFacePosOffset('lidBR1', 0, loLiftM, loFwd * 0.85);
    applyFacePosOffset('lidBR2', 0, loLiftC, loFwd);
    applyFacePosOffset('lidBR3', 0, loLiftO, loFwd * 0.5);

    // 6) Apply Eyebrows (balanced charismatic MAPPA brow framing over Six Eyes — never asymmetric droop!)
    const fur = faceState.browFurrow;
    const smk = faceState.smirk;
    const chLift = faceState.eyeWide * 0.0016 * (1.0 - fur * 0.55);
    // Independent lower brow ridge (browBL_68..71, browBR_80..83: 0=outer .. 3=inner)
    applyFacePosOffset('browBL0',  0.0004 * fur,  0.0010 * fur + 0.0011 * smk + chLift, 0);
    applyFacePosOffset('browBL1', -0.0003 * fur, -0.0007 * fur + 0.0013 * smk + chLift, 0);
    applyFacePosOffset('browBL2', -0.0006 * fur, -0.0026 * fur + 0.0007 * smk + chLift * 0.6, 0.0007 * fur);
    applyFacePosOffset('browBL3', -0.0009 * fur, -0.0038 * fur + 0.0003 * smk, 0.0009 * fur);
    applyFacePosOffset('browBR0', -0.0004 * fur,  0.0010 * fur + 0.0008 * smk + chLift, 0);
    applyFacePosOffset('browBR1',  0.0003 * fur, -0.0007 * fur + 0.0009 * smk + chLift, 0);
    applyFacePosOffset('browBR2',  0.0006 * fur, -0.0026 * fur + 0.0004 * smk + chLift * 0.6, 0.0007 * fur);
    applyFacePosOffset('browBR3',  0.0009 * fur, -0.0038 * fur + 0.0002 * smk, 0.0009 * fur);
    // Chained upper brow (balanced incremental per-segment offsets!)
    applyFacePosOffset('browTL0',  0,             0.0009 * fur + 0.0010 * smk + chLift * 0.6, 0);
    applyFacePosOffset('browTL1', -0.0003 * fur, -0.0009 * fur + 0.0004 * smk, 0);
    applyFacePosOffset('browTL2', -0.0004 * fur, -0.0015 * fur, 0.0003 * fur);
    applyFacePosOffset('browTL3', -0.0005 * fur, -0.0017 * fur, 0.0004 * fur);
    applyFacePosOffset('browTR0',  0,             0.0009 * fur + 0.0007 * smk + chLift * 0.6, 0);
    applyFacePosOffset('browTR1',  0.0003 * fur, -0.0009 * fur + 0.0003 * smk, 0);
    applyFacePosOffset('browTR2',  0.0004 * fur, -0.0015 * fur, 0.0003 * fur);
    applyFacePosOffset('browTR3',  0.0005 * fur, -0.0017 * fur, 0.0004 * fur);

    // 7) Apply Jaw & Chin (anatomically safe mandible opening along +X; zero teeth clipping!)
    const jAng = faceState.jawOpen * 0.72;
    applyFaceRotDelta('jaw',  jAng, 0, 0);
    applyFaceRotDelta('chin', jAng * 0.10, 0, 0);

    // 8) Apply Lips & Cheeks (razor-clean MAPPA closed-lip half-smirk with ZERO pinched corners & ZERO side teeth gap!)
    const gr = faceState.grinWide;
    const lo = faceState.lipOpen * 0.68;
    // Upper and lower corners track strictly together (lLoY <= lUpY) with positive forward Z clearance!
    const lUpY = 0.0015 * smk + 0.0016 * gr + 0.0010 * lo;
    const rUpY = 0.0005 * smk + 0.0016 * gr + 0.0010 * lo;
    const lLoY = 0.00145 * smk + 0.0015 * gr;
    const rLoY = 0.00045 * smk + 0.0015 * gr;
    const lCornerX =  0.0011 * smk + 0.0015 * gr;
    const rCornerX = -0.0004 * smk - 0.0015 * gr;
    const lFwdZ = 0.0009 * smk + 0.0002 * gr;
    const rFwdZ = 0.0007 * smk + 0.0002 * gr;
    const upLipCenterY = 0.0020 * lo;

    // Upper lips (lipTL_6 -> lipTL001_5, lipTR_25 -> lipTR001_24 — chained, corner receives exact relative delta!)
    applyFacePosOffset('lipTL0',  0.0003 * gr, upLipCenterY, 0.0004 * smk + 0.0006 * lo);
    applyFacePosOffset('lipTL1',  lCornerX,    lUpY - upLipCenterY * 0.6, lFwdZ);
    applyFacePosOffset('lipTR0', -0.0003 * gr, upLipCenterY, 0.0004 * smk + 0.0006 * lo);
    applyFacePosOffset('lipTR1',  rCornerX,    rUpY - upLipCenterY * 0.6, rFwdZ);

    // Lower lips (sealed cleanly with upper lips when closed, opening naturally on chant/shout!)
    const loLipDrop = -0.0016 * lo;
    applyFacePosOffset('lipBL0',  0.00025 * gr, 0.00035 * smk + loLipDrop, 0.00055 * smk + 0.0004 * lo);
    applyFacePosOffset('lipBL1',  lCornerX * 0.96, lLoY + loLipDrop * 0.22, lFwdZ + 0.0003 * smk);
    applyFacePosOffset('lipBR0', -0.00025 * gr, 0.00035 * smk + loLipDrop, 0.00055 * smk + 0.0004 * lo);
    applyFacePosOffset('lipBR1',  rCornerX * 0.96, rLoY + loLipDrop * 0.22, rFwdZ + 0.0003 * smk);

    // Subtle balanced cheek lift (zero harsh nasolabial pinch in Studio close-up!)
    applyFacePosOffset('cheekTL',  0.0004 * (smk + gr), 0.0013 * smk + 0.0016 * gr, 0.0005 * gr);
    applyFacePosOffset('cheekTR', -0.0004 * gr,         0.0007 * smk + 0.0016 * gr, 0.0005 * gr);
  }

  function applyRigifyPoseDirect(safeT) {
    const s = poseState;
    // Hips lateral weight-shift + vertical offset mapped cleanly into hips parent space
    const fHips = rigFrames.hips;
    if (fHips && fHips.bone && fHips.bone.position) {
      const invHipsSc = 1 / Math.max(0.05, hipsYScale);
      _sVecA.set(finite(s.hipX, 0) * invHipsSc, finite(s.hipY, 0) * invHipsSc, 0).applyQuaternion(fHips.invParentBindWorldQ);
      fHips.bone.position.copy(fHips.bindLocalPos).add(_sVecA);
    }

    applyRigifyDelta('hips',       s.hipRx, s.hipRy, s.hipRz);
    applyRigifyDelta('spine',      s.spRx,  s.spRy,  s.spRz);
    applyRigifyDelta('chest',      s.chRx * 0.52, s.chRy * 0.52, s.chRz * 0.52);
    applyRigifyDelta('upperChest', s.chRx * 0.48, s.chRy * 0.48, s.chRz * 0.48);
    applyRigifyDelta('neck',       s.nkRx * 0.55, s.nkRy * 0.55, s.nkRz * 0.55);
    applyRigifyDelta('neckUpper',  s.nkRx * 0.45, s.nkRy * 0.45, s.nkRz * 0.45);
    applyRigifyDelta('head',       s.hdRx,  s.hdRy,  s.hdRz);

    applyRigifyDelta('shoulderR',  0,       s.rShY,  s.rShZ);
    applyRigifyDelta('shoulderL',  0,       s.lShY,  s.lShZ);
    applyRigifyDelta('upperArmR',  s.rArmX, s.rArmY, s.rArmZ);
    applyRigifyDelta('lowerArmR',  s.rElX,  s.rElY,  s.rElZ,   -1);
    applyRigifyDelta('handR',      s.rHandX, s.rHandY, s.rHandZ, -1);
    applyRigifyDelta('upperArmL',  s.lArmX, s.lArmY, s.lArmZ);
    applyRigifyDelta('lowerArmL',  s.lElX,  s.lElY,  s.lElZ,    1);
    applyRigifyDelta('handL',      s.lHandX, s.lHandY, s.lHandZ, 1);

    applyRigifyDelta('upperLegR',  s.rLegX, s.rLegY, s.rLegZ);
    applyRigifyDelta('lowerLegR',  Math.max(0, finite(s.rKnee, 0)), 0, 0);
    applyRigifyDelta('footR',      s.rFoot, 0, 0);
    applyRigifyDelta('toeR',       s.rToe,  0, 0);

    applyRigifyDelta('upperLegL',  s.lLegX, s.lLegY, s.lLegZ);
    applyRigifyDelta('lowerLegL',  Math.max(0, finite(s.lKnee, 0)), 0, 0);
    applyRigifyDelta('footL',      s.lFoot, 0, 0);
    applyRigifyDelta('toeL',       s.lToe,  0, 0);

    // Living Six Eyes saccades & combat target lock driven cleanly by faceState!
    const eyeYaw = facialRigActive ? faceState.eyeYaw : (Math.sin(safeT * 0.92) * 0.055);
    const eyePitch = facialRigActive ? faceState.eyePitch : (Math.sin(safeT * 1.35) * 0.025);
    applyRigifyDelta('eyeL', eyePitch, eyeYaw, 0);
    applyRigifyDelta('eyeR', eyePitch, eyeYaw, 0);

    applySmoothHandPose(fingersR, handStateR);
    applySmoothHandPose(fingersL, handStateL);
  }

  function updateOrbs(dt, t, P) {
    const safeDt = (Number.isFinite(dt) && dt > 0) ? Math.min(dt, 0.05) : 0;
    const safeT = finite(t, 0);
    const skillId = (P && P.heroSkill && finite(P.heroSkillT, 0) > 0) ? String(P.heroSkill) : '';
    let tgtL = 0;
    let tgtR = 0;
    let blackFlashFlareL = 0;
    let blackFlashFlareR = 0;

    if (skillId) {
      const dur = Math.max(0.15, finite(P.heroSkillDur, 1.0));
      const rem = Math.max(0, finite(P.heroSkillT, 0));
      const u = clamp(1 - rem / dur, 0, 1);
      const env = smoothstep(0.0, 0.14, u) * (1.0 - smoothstep(0.84, 1.0, u));

      if (skillId === 'gojo_purple') {
        tgtL = env * 1.05;
        tgtR = env * 1.05;
        const merge = smoothstep(purpleMerge - 0.08, purpleMerge + 0.02, u);
        if (orbLInfo && orbLInfo.outerMat) {
          _sColorA.copy(baseBlueCol).lerp(purpleCol, merge);
          orbLInfo.outerMat.color.copy(_sColorA);
          orbLInfo.outerMat.emissive.copy(_sColorA);
        }
        if (orbRInfo && orbRInfo.outerMat) {
          _sColorA.copy(baseRedCol).lerp(purpleCol, merge);
          orbRInfo.outerMat.color.copy(_sColorA);
          orbRInfo.outerMat.emissive.copy(_sColorA);
        }
      } else if (skillId === 'gojo_red') {
        tgtR = env * 1.0;
        tgtL = 0;
        if (orbRInfo && orbRInfo.outerMat) {
          orbRInfo.outerMat.color.copy(baseRedCol);
          orbRInfo.outerMat.emissive.copy(baseRedCol);
        }
      } else if (skillId === 'gojo_blue') {
        tgtR = env * 1.0;
        tgtL = 0;
        if (orbRInfo && orbRInfo.outerMat) {
          orbRInfo.outerMat.color.copy(baseBlueCol);
          orbRInfo.outerMat.emissive.copy(baseBlueCol);
        }
      } else if (skillId === 'gojo_void') {
        tgtL = env * 0.78;
        tgtR = env * 0.92;
        if (orbLInfo && orbLInfo.outerMat) {
          orbLInfo.outerMat.color.copy(voidCol);
          orbLInfo.outerMat.emissive.copy(voidCol);
        }
        if (orbRInfo && orbRInfo.outerMat) {
          orbRInfo.outerMat.color.copy(voidCol);
          orbRInfo.outerMat.emissive.copy(voidCol);
        }
      } else if (skillId === 'gojo_teleport') {
        // Soft shimmering spatial-fold palm orbs peaking during clasped-hands fold (0..0.38) & fading smoothly after arrival!
        const foldGlow = smootherstep(0.0, 0.12, u) * (1.0 - smootherstep(0.36, 0.72, u));
        tgtL = foldGlow * 0.62;
        tgtR = foldGlow * 0.62;
        if (orbLInfo && orbLInfo.outerMat) {
          _sColorA.copy(baseBlueCol).lerp(voidCol, 0.55);
          orbLInfo.outerMat.color.copy(_sColorA);
          orbLInfo.outerMat.emissive.copy(_sColorA);
        }
        if (orbRInfo && orbRInfo.outerMat) {
          _sColorA.copy(baseBlueCol).lerp(voidCol, 0.55);
          orbRInfo.outerMat.color.copy(_sColorA);
          orbRInfo.outerMat.emissive.copy(_sColorA);
        }
      } else {
        tgtL = env * 0.68;
        tgtR = env * 0.68;
      }
    } else if (P && finite(P.atk, 0) > 0 && P.unarmedAtk) {
      const hitIdx = ((P.combo | 0) % 6 + 6) % 6;
      const atkDur = Math.max(0.08, finite(P.atkDur, 0.34));
      const au = clamp(1 - finite(P.atk, 0) / atkDur, 0, 1);
      if (hitIdx === 3 && au >= 0.16 && au <= 0.58) {
        // Brief luminous palm-orb micro-flare at punching right hand strictly inside Hit 3 Black Flash impact window!
        blackFlashFlareR = smootherstep(0.16, 0.23, au) * (1.0 - smootherstep(0.46, 0.58, au)) * 0.58;
        if (orbRInfo && orbRInfo.outerMat) {
          const crimMix = smootherstep(0.20, 0.42, au);
          _sColorA.copy(blackFlashCol).lerp(baseRedCol, crimMix * 0.62);
          orbRInfo.outerMat.color.copy(_sColorA);
          orbRInfo.outerMat.emissive.copy(_sColorA);
        }
      } else if (hitIdx === 5 && au >= 0.22 && au <= 0.58) {
        // Brief luminous Black Flash energy flare on BOTH palms during Hit 5 360° spinning kick peak (0.22..0.58)!
        const kickFlare = smootherstep(0.22, 0.28, au) * (1.0 - smootherstep(0.48, 0.58, au)) * 0.54;
        blackFlashFlareL = kickFlare;
        blackFlashFlareR = kickFlare;
        const crimMix = smootherstep(0.24, 0.44, au);
        _sColorA.copy(blackFlashCol).lerp(baseRedCol, crimMix * 0.58);
        if (orbLInfo && orbLInfo.outerMat) {
          orbLInfo.outerMat.color.copy(_sColorA);
          orbLInfo.outerMat.emissive.copy(_sColorA);
        }
        if (orbRInfo && orbRInfo.outerMat) {
          orbRInfo.outerMat.color.copy(_sColorA);
          orbRInfo.outerMat.emissive.copy(_sColorA);
        }
      }
    }

    if (skillId) {
      if (orbLInfo?.innerMat) orbLInfo.innerMat.emissive.copy(orbLInfo.outerMat.color);
      if (orbRInfo?.innerMat) orbRInfo.innerMat.emissive.copy(orbRInfo.outerMat.color);
      rigifyCtrl.orbScaleL = damp(rigifyCtrl.orbScaleL, tgtL, 12, safeDt);
      rigifyCtrl.orbScaleR = damp(rigifyCtrl.orbScaleR, tgtR, 12, safeDt);
    } else if (blackFlashFlareR > 0.015 || blackFlashFlareL > 0.015) {
      rigifyCtrl.orbScaleL = blackFlashFlareL;
      rigifyCtrl.orbScaleR = blackFlashFlareR;
    } else {
      const inUnarmedAtk = !!(P && finite(P.atk, 0) > 0 && P.unarmedAtk);
      rigifyCtrl.orbScaleL = inUnarmedAtk ? 0 : damp(rigifyCtrl.orbScaleL, 0, 14, safeDt);
      // Snap micro-flare cleanly off outside impact window (0.22..0.58) while letting full skill orbs fade smoothly!
      rigifyCtrl.orbScaleR = inUnarmedAtk ? 0 : damp(rigifyCtrl.orbScaleR, 0, 14, safeDt);
    }

    const pulse = 1.0 + 0.08 * Math.sin(safeT * 11.0);
    if (orbGroupL) {
      const showL = rigifyCtrl.orbScaleL > 0.015;
      orbGroupL.visible = showL;
      if (showL) {
        const scL = rigifyCtrl.orbScaleL * pulse;
        for (let i = 0; i < orbGroupL.children.length; i++) {
          orbGroupL.children[i].scale.setScalar((skillId === 'gojo_void' || skillId === 'gojo_teleport' ? 0.18 : 0.39) * scL);
          orbGroupL.children[i].rotation.y = safeT * 3.2;
          orbGroupL.children[i].rotation.x = safeT * 2.1;
        }
      }
    }
    if (orbGroupR) {
      const showR = rigifyCtrl.orbScaleR > 0.015;
      orbGroupR.visible = showR;
      if (showR) {
        const scR = rigifyCtrl.orbScaleR * pulse;
        for (let i = 0; i < orbGroupR.children.length; i++) {
          orbGroupR.children[i].scale.setScalar((skillId === 'gojo_void' || skillId === 'gojo_teleport' ? 0.18 : 0.39) * scR);
          orbGroupR.children[i].rotation.y = -safeT * 3.4;
          orbGroupR.children[i].rotation.z = safeT * 2.3;
        }
      }
    }
  }

  function stepRigify(dt, t, P, previewPoseName) {
    const smoothTime = sampleAutoRigTargetPose(rigifyCtrl, P, t, previewPoseName, dt);
    rigifyCtrl.activePosture = AUTO_RIG_META.activePosture;
    rigifyCtrl.handSignR = AUTO_RIG_META.handSignR;
    rigifyCtrl.handSignL = AUTO_RIG_META.handSignL;
    if (P && typeof P.handSignR === 'string' && HAND_GESTURE_SET.has(P.handSignR)) {
      rigifyCtrl.handSignR = P.handSignR;
    }
    if (P && typeof P.handSignL === 'string' && HAND_GESTURE_SET.has(P.handSignL)) {
      rigifyCtrl.handSignL = P.handSignL;
    }
    if (P && Number.isFinite(P.rFist)) AUTO_RIG_TARGET.rFist = clamp(P.rFist, 0, 1);
    if (P && Number.isFinite(P.lFist)) AUTO_RIG_TARGET.lFist = clamp(P.lFist, 0, 1);
    rigifyCtrl.strikeKind = AUTO_RIG_META.strikeKind;
    rigifyCtrl.isKickHit = AUTO_RIG_META.isKickHit;
    rigifyCtrl.blackFlashWindow = AUTO_RIG_META.blackFlashWindow;
    rigifyCtrl.dashPoseActive = AUTO_RIG_META.dashPoseActive;
    rigifyCtrl.punchSnapT = AUTO_RIG_META.punchSnapT;
    rigifyCtrl.walkBlend = finite(rigifyCtrl.gait.walkBlend, 0);
    rigifyCtrl.runBlend = finite(rigifyCtrl.gait.runBlend, 0);
    rigifyCtrl.sprintBlend = finite(rigifyCtrl.gait.sprintBlend, 0);
    // Keep hipRy continuous modulo TAU so 360-degree spinning kicks land seamlessly without unwinding backward
    const isSpinKickActive = AUTO_RIG_META.strikeKind === 'bf_spin_kick';
    if (!isSpinKickActive && Math.abs(AUTO_RIG_TARGET.hipRy - poseState.hipRy) > Math.PI) {
      const kWrap = Math.round((poseState.hipRy - AUTO_RIG_TARGET.hipRy) / TAU);
      if (kWrap !== 0) poseState.hipRy -= kWrap * TAU;
    } else if (isSpinKickActive && AUTO_RIG_TARGET.hipRy < 0.6 && poseState.hipRy > Math.PI) {
      const kWrap = Math.round((poseState.hipRy - AUTO_RIG_TARGET.hipRy) / TAU);
      if (kWrap !== 0) poseState.hipRy -= kWrap * TAU;
    }
    const baseSt = finite(smoothTime, 0.06);
    const safeDt = (Number.isFinite(dt) && dt > 0) ? dt : 0;
    const subSteps = safeDt > 0.017 ? Math.min(4, Math.ceil(safeDt / 0.016)) : 1;
    const subDt = subSteps > 1 ? (safeDt / subSteps) : safeDt;
    for (let i = 0; i < AUTO_RIG_CHANNELS.length; i++) {
      const ch = AUTO_RIG_CHANNELS[i];
      const chSt = Math.max(0.020, baseSt * AUTO_RIG_CHANNEL_GROUP_MUL[i]);
      const tgt = AUTO_RIG_TARGET[ch];
      let cur = poseState[ch];
      for (let k = 0; k < subSteps; k++) {
        cur = springDamp(cur, tgt, poseVel, ch, chSt, subDt);
      }
      poseState[ch] = cur;
    }
    rigifyCtrl.hipShiftX = finite(poseState.hipX, 0);
    const safeT = finite(t, 0);
    stepSmoothHandState(handStateR, poseState.rFist, rigifyCtrl.handSignR, safeDt, safeT);
    stepSmoothHandState(handStateL, poseState.lFist, rigifyCtrl.handSignL, safeDt, safeT);
    updateFace(dt, t, P, previewPoseName);
    applyRigifyPoseDirect(t);
    updateOrbs(dt, t, previewPoseName ? null : P);
  }

  // Cache static transform from hips.parent -> motionGroup ONCE at setup (eliminates 162-bone updateMatrixWorld per frame!)
  const hipsStopParent = bHips ? bHips.parent : null;
  const hipsParentToMotionMat = new THREE.Matrix4();
  if (hipsStopParent && hipsStopParent.matrixWorld) {
    const mg = normGroup && normGroup.parent;
    if (mg && mg.matrixWorld) {
      hipsParentToMotionMat.copy(mg.matrixWorld).invert().multiply(hipsStopParent.matrixWorld);
    } else {
      hipsParentToMotionMat.copy(hipsStopParent.matrixWorld);
    }
  }

  // Capture exact local shoe-tip & heel sole contacts ONCE in pristine flat-footed bind pose (zero per-frame GC!)
  const makeLocalSolePoint = (bone, dz, targetY) => {
    if (!bone || typeof bone.getWorldPosition !== 'function') return null;
    const p = new THREE.Vector3();
    bone.getWorldPosition(p);
    p.y = targetY;
    p.z += dz;
    bone.worldToLocal(p);
    return p;
  };
  const soleHeelL = makeLocalSolePoint(bFootL, -0.055, 0);
  const soleHeelR = makeLocalSolePoint(bFootR, -0.055, 0);
  const soleTipL = makeLocalSolePoint(bToeL, 0.120, 0);
  const soleTipR = makeLocalSolePoint(bToeR, 0.120, 0);

  // Zero-GC 4-bone local chain walk (toe -> foot -> shin -> thigh -> hips) — 40x faster than root.updateMatrixWorld(true)!
  function walkSolePointToMotion(bone, lx, ly, lz, outVec) {
    outVec.set(lx, ly, lz);
    for (let b = bone; b && b !== hipsStopParent; b = b.parent) {
      outVec.multiply(b.scale).applyQuaternion(b.quaternion).add(b.position);
    }
    outVec.applyMatrix4(hipsParentToMotionMat);
    return outVec;
  }

  function computeSoleMinY(bankZ) {
    const bRad = finite(bankZ, 0);
    const s = Math.sin(bRad);
    const c = Math.cos(bRad);
    let minY = Infinity;
    const checkFoot = (fBone, tBone, heelLoc, tipLoc) => {
      if (fBone) {
        walkSolePointToMotion(fBone, 0, 0, 0, _sVecA);
        const yAnkle = _sVecA.y * c + _sVecA.x * s - ankleHeight;
        if (Number.isFinite(yAnkle) && yAnkle < minY) minY = yAnkle;
        if (heelLoc) {
          walkSolePointToMotion(fBone, heelLoc.x, heelLoc.y, heelLoc.z, _sVecA);
          const yHeel = _sVecA.y * c + _sVecA.x * s;
          if (Number.isFinite(yHeel) && yHeel < minY) minY = yHeel;
        }
      }
      if (tBone) {
        walkSolePointToMotion(tBone, 0, 0, 0, _sVecB);
        const yToe = _sVecB.y * c + _sVecB.x * s - 0.032;
        if (Number.isFinite(yToe) && yToe < minY) minY = yToe;
        if (tipLoc) {
          walkSolePointToMotion(tBone, tipLoc.x, tipLoc.y, tipLoc.z, _sVecB);
          const yTip = _sVecB.y * c + _sVecB.x * s;
          if (Number.isFinite(yTip) && yTip < minY) minY = yTip;
        }
      }
    };
    checkFoot(bFootL, bToeL, soleHeelL, soleTipL);
    checkFoot(bFootR, bToeR, soleHeelR, soleTipR);
    return Number.isFinite(minY) ? minY : 0;
  }

  rigifyCtrl.applyPoseDirect = applyRigifyPoseDirect;
  rigifyCtrl.applyHandGesture = applyHandGesture;
  rigifyCtrl.updateFace = updateFace;
  rigifyCtrl.step = stepRigify;
  rigifyCtrl.updateOrbs = updateOrbs;
  rigifyCtrl.computeSoleMinY = computeSoleMinY;
  rigifyCtrl.areOrbsVisible = () => !!(orbGroupL.visible || orbGroupR.visible);
  rigifyCtrl.disposeOrbs = () => {
    for (let i = 0; i < ownedOrbMats.length; i++) {
      try { ownedOrbMats[i]?.dispose?.(); } catch (_e) { /* noop */ }
    }
    ownedOrbMats.length = 0;
  };

  // Apply relaxed upright frame-0 stance & confident Gojo smirk immediately (ZERO crooked Shinjuku battle lunge!)
  updateFace(0, 0, null, 'idle');
  applyRigifyPoseDirect(0);
  root.updateMatrixWorld(true);
  return rigifyCtrl;
}

/* ============================================================================
 * 4B-1B. SHARED ZERO-GC 30-FINGER SMOOTH HAND KINEMATICS ENGINE
 *        (Runtime-Calibrated Orthonormal Hand Frame + Staggered Wave Cascade)
 *        Shared by Rigify Gojo Shinjuku (162b), Young Gojo (67b), Goku DBSZ (369b) & Igris (186b)
 * ============================================================================ */

const HAND_GESTURE_SET = new Set([
  'relax', 'fist', 'open', 'spread', 'cup', 'void', 'point',
  'grip', 'pinch', 'carry',
]);

// Staggered smoothTime cascades [index, middle, ring, little, thumb]:
// Closing (target > cur): pinky -> ring -> middle -> index -> thumb (fingers tuck first, thumb wraps cleanly last!)
// Opening (target < cur): thumb -> index -> middle -> ring -> pinky (thumb clears first, graceful wave open!)
const HAND_CLOSE_SMOOTH = [0.078, 0.064, 0.050, 0.038, 0.096];
const HAND_OPEN_SMOOTH  = [0.052, 0.064, 0.078, 0.092, 0.042];

// Reusable module-level target scratch buffers (ZERO per-frame GC)
const _handTgtCurl  = new Float32Array(5);
const _handTgtUlnar = new Float32Array(4);
const _handTgtThumb = new Float32Array(7);

// Verified 10-gesture profiles (4-finger ulnar adduction u[0..3] + 7-DOF thumb [p0, u0, pr0, u1, p1, u2, p2])
const HAND_GESTURE_PROFILES = {
  young_gojo: {
    u: {
      relax:  [ 0.04,  0.00, -0.09, -0.19],
      fist:   [ 0.07,  0.00, -0.13, -0.25],
      open:   [-0.03,  0.00, -0.03, -0.08],
      spread: [-0.11, -0.02,  0.04,  0.06],
      cup:    [ 0.05,  0.00, -0.10, -0.20],
      void:   [ 0.08, -0.02, -0.12, -0.24],
      point:  [ 0.03,  0.00, -0.12, -0.24],
      grip:   [ 0.05,  0.00, -0.11, -0.22],
      pinch:  [ 0.02, -0.01, -0.08, -0.16],
      carry:  [-0.06, -0.01,  0.01, -0.04],
    },
    th: {
      fist:   [ 0.62,  0.50, 0.55,  0.58, 0.28, 0.72, 0.35],
      relax:  [ 0.20,  0.22, 0.22,  0.16, 0.12, 0.18, 0.14],
      open:   [ 0.06, -0.04, 0.05,  0.04, 0.04, 0.06, 0.04],
      spread: [-0.04, -0.16, 0.00, -0.04, 0.00, 0.00, 0.00],
      cup:    [ 0.34,  0.26, 0.30,  0.24, 0.20, 0.26, 0.22],
      void:   [ 0.58,  0.54, 0.56,  0.54, 0.28, 0.68, 0.32],
      point:  [ 0.58,  0.54, 0.56,  0.54, 0.28, 0.68, 0.32],
      grip:   [ 0.48,  0.38, 0.52,  0.46, 0.24, 0.56, 0.28],
      pinch:  [ 0.38,  0.26, 0.38,  0.32, 0.20, 0.34, 0.22],
      carry:  [ 0.16,  0.04, 0.18,  0.14, 0.10, 0.16, 0.12],
    },
  },
  goku: {
    u: {
      relax:  [-0.02,  0.00,  0.02,  0.04],
      fist:   [ 0.02,  0.00, -0.02, -0.05],
      open:   [-0.08, -0.02,  0.04,  0.10],
      spread: [-0.18, -0.04,  0.08,  0.18],
      cup:    [ 0.03,  0.00, -0.03, -0.06],
      void:   [ 0.04, -0.02, -0.04, -0.08],
      point:  [ 0.00,  0.00, -0.04, -0.08],
      grip:   [ 0.02,  0.00, -0.02, -0.05],
      pinch:  [-0.02,  0.00,  0.01,  0.02],
      carry:  [-0.10, -0.02,  0.04,  0.09],
    },
    th: {
      fist:   [ 0.38,  0.28, 0.52,  0.45, 0.26, 0.58, 0.30],
      relax:  [ 0.10,  0.08, 0.18,  0.12, 0.08, 0.14, 0.10],
      open:   [-0.04, -0.10, 0.04, -0.04, 0.02, 0.02, 0.02],
      spread: [-0.10, -0.22, 0.00, -0.08, 0.00, 0.00, 0.00],
      cup:    [ 0.22,  0.16, 0.26,  0.20, 0.16, 0.24, 0.18],
      void:   [ 0.36,  0.32, 0.54,  0.46, 0.26, 0.58, 0.30],
      point:  [ 0.36,  0.32, 0.54,  0.46, 0.26, 0.58, 0.30],
      grip:   [ 0.30,  0.22, 0.46,  0.38, 0.22, 0.46, 0.24],
      pinch:  [ 0.24,  0.14, 0.34,  0.28, 0.18, 0.30, 0.20],
      carry:  [ 0.08, -0.04, 0.16,  0.12, 0.08, 0.14, 0.10],
    },
  },
  rigify: {
    u: {
      relax:  [ 0.02,  0.00, -0.04, -0.08],
      fist:   [ 0.05,  0.00, -0.06, -0.12],
      open:   [-0.05, -0.01,  0.03,  0.07],
      spread: [-0.14, -0.03,  0.07,  0.15],
      cup:    [ 0.03,  0.00, -0.05, -0.10],
      void:   [ 0.11, -0.05, -0.08, -0.14],
      point:  [ 0.02,  0.00, -0.06, -0.12],
      grip:   [ 0.04,  0.00, -0.05, -0.10],
      pinch:  [ 0.01, -0.01, -0.04, -0.08],
      carry:  [-0.07, -0.01,  0.04,  0.08],
    },
    th: {
      fist:   [ 0.14,  0.04, 0.48,  0.64, 0.10, 0.24, 0.08],
      relax:  [ 0.08,  0.00, 0.16,  0.18, 0.06, 0.12, 0.06],
      open:   [ 0.00, -0.06, 0.04, -0.02, 0.02, 0.02, 0.02],
      spread: [-0.06, -0.16, 0.00, -0.08, 0.00, 0.00, 0.00],
      cup:    [ 0.12,  0.02, 0.28,  0.34, 0.10, 0.18, 0.08],
      void:   [ 0.14,  0.04, 0.46,  0.58, 0.10, 0.24, 0.08],
      point:  [ 0.14,  0.04, 0.46,  0.58, 0.10, 0.24, 0.08],
      grip:   [ 0.16,  0.04, 0.42,  0.48, 0.12, 0.22, 0.08],
      pinch:  [ 0.12,  0.02, 0.34,  0.34, 0.10, 0.18, 0.08],
      carry:  [ 0.06, -0.06, 0.18,  0.18, 0.08, 0.14, 0.08],
    },
  },
  igris: {
    u: {
      relax:  [-0.02,  0.00,  0.02,  0.04],
      fist:   [ 0.03,  0.00, -0.03, -0.06],
      open:   [-0.08, -0.02,  0.04,  0.10],
      spread: [-0.16, -0.04,  0.08,  0.16],
      cup:    [ 0.02,  0.00, -0.03, -0.06],
      void:   [ 0.05, -0.02, -0.04, -0.08],
      point:  [ 0.01,  0.00, -0.04, -0.08],
      grip:   [ 0.03,  0.00, -0.02, -0.05],
      pinch:  [-0.01,  0.00,  0.01,  0.02],
      carry:  [-0.09, -0.02,  0.04,  0.09],
    },
    th: {
      fist:   [ 0.38,  0.28, 0.52,  0.45, 0.26, 0.58, 0.30],
      relax:  [ 0.12,  0.08, 0.18,  0.14, 0.08, 0.16, 0.10],
      open:   [-0.04, -0.10, 0.04, -0.04, 0.02, 0.02, 0.02],
      spread: [-0.10, -0.22, 0.00, -0.08, 0.00, 0.00, 0.00],
      cup:    [ 0.22,  0.16, 0.26,  0.20, 0.16, 0.24, 0.18],
      void:   [ 0.36,  0.30, 0.52,  0.45, 0.26, 0.56, 0.30],
      point:  [ 0.36,  0.30, 0.52,  0.45, 0.26, 0.56, 0.30],
      grip:   [ 0.32,  0.24, 0.46,  0.40, 0.22, 0.48, 0.24],
      pinch:  [ 0.24,  0.16, 0.34,  0.28, 0.18, 0.32, 0.20],
      carry:  [ 0.10, -0.02, 0.16,  0.14, 0.08, 0.16, 0.10],
    },
  },
};

function springDampArray(valArr, velArr, idx, target, smoothTime, dt) {
  const c = finite(valArr[idx], 0);
  const g = finite(target, c);
  if (!Number.isFinite(dt) || dt <= 0) {
    valArr[idx] = g;
    velArr[idx] = 0;
    return g;
  }
  const steps = dt > 0.017 ? Math.min(4, Math.ceil(dt / 0.016)) : 1;
  const subDt = steps > 1 ? (dt / steps) : dt;
  const st = Math.max(0.0001, finite(smoothTime, 0.064));
  const omega = 2 / st;
  let val = c;
  let v = finite(velArr[idx], 0);
  for (let s = 0; s < steps; s++) {
    const x = omega * subDt;
    const exp = 1 / (1 + x + 0.48 * x * x + 0.235 * x * x * x);
    const change = val - g;
    const temp = (v + omega * change) * subDt;
    v = (v - omega * temp) * exp;
    val = g + (change + temp) * exp;
  }
  velArr[idx] = Number.isFinite(v) ? v : 0;
  valArr[idx] = Number.isFinite(val) ? val : g;
  return valArr[idx];
}

/**
 * Calibrate exact local orthonormal rotation axes (axPalm, axUlnar, axPron) at bind pose
 * for all 15 finger bones of a hand (ZERO sign guesswork, 100% L/R symmetrical!).
 * @param {any} THREE
 * @param {any} wristBone
 * @param {Array<Array<{bone:any, bindLocalQ:any}>>} chains [index, middle, ring, little, thumb]
 * @param {number} sideSign +1 for Left hand, -1 for Right hand
 */
function calibrateHandAxes(THREE, wristBone, chains, sideSign) {
  if (!THREE || !wristBone || !Array.isArray(chains) || chains.length < 5) return;
  const sgn = sideSign >= 0 ? 1 : -1;
  const idx0 = chains[0] && chains[0][0] ? chains[0][0].bone : null;
  const mid0 = chains[1] && chains[1][0] ? chains[1][0].bone : null;
  const lit0 = chains[3] && chains[3][0] ? chains[3][0].bone : null;
  if (!idx0 || !mid0 || !lit0) return;

  const pW = new THREE.Vector3();
  const pIdx0 = new THREE.Vector3();
  const pMid0 = new THREE.Vector3();
  const pLit0 = new THREE.Vector3();
  wristBone.getWorldPosition(pW);
  idx0.getWorldPosition(pIdx0);
  mid0.getWorldPosition(pMid0);
  lit0.getWorldPosition(pLit0);

  // Orthonormal world hand frame: F = distal, R = ulnar -> radial (toward thumb/index), P = true anatomical palm-out
  const F = pMid0.clone().sub(pW);
  if (F.lengthSq() < 1e-8) F.set(sgn, 0, 0);
  else F.normalize();

  const R = pIdx0.clone().sub(pLit0);
  R.addScaledVector(F, -R.dot(F));
  if (R.lengthSq() < 1e-8) R.set(0, 0, 1);
  else R.normalize();

  const P = new THREE.Vector3();
  if (sgn > 0) P.crossVectors(F, R);
  else P.crossVectors(R, F);
  if (P.lengthSq() < 1e-8) P.set(0, -1, 0);
  else P.normalize();

  const negR = R.clone().negate();
  const pCur = new THREE.Vector3();
  const pNext = new THREE.Vector3();
  const pPrev = new THREE.Vector3();
  const bAxisW = new THREE.Vector3();
  const axW = new THREE.Vector3();
  const boneWorldQ = new THREE.Quaternion();
  const invBWQ = new THREE.Quaternion();

  for (let fi = 0; fi < chains.length; fi++) {
    const chain = chains[fi];
    if (!chain || !chain.length) continue;
    for (let seg = 0; seg < chain.length; seg++) {
      const entryF = chain[seg];
      const b = entryF && entryF.bone;
      if (!b) continue;
      b.getWorldPosition(pCur);
      b.getWorldQuaternion(boneWorldQ);
      invBWQ.copy(boneWorldQ).invert();

      let gotAxis = false;
      if (seg + 1 < chain.length && chain[seg + 1] && chain[seg + 1].bone) {
        chain[seg + 1].bone.getWorldPosition(pNext);
        bAxisW.subVectors(pNext, pCur);
        if (bAxisW.lengthSq() > 1e-8) {
          bAxisW.normalize();
          gotAxis = true;
        }
      }
      if (!gotAxis && Array.isArray(b.children) && b.children.length > 0) {
        for (let ci = 0; ci < b.children.length; ci++) {
          const ch = b.children[ci];
          if (!ch || typeof ch.getWorldPosition !== 'function') continue;
          ch.getWorldPosition(pNext);
          bAxisW.subVectors(pNext, pCur);
          if (bAxisW.lengthSq() > 1e-8) {
            bAxisW.normalize();
            gotAxis = true;
            break;
          }
        }
      }
      if (!gotAxis && seg > 0 && chain[seg - 1] && chain[seg - 1].bone) {
        chain[seg - 1].bone.getWorldPosition(pPrev);
        bAxisW.subVectors(pCur, pPrev);
        if (bAxisW.lengthSq() > 1e-8) {
          bAxisW.normalize();
          gotAxis = true;
        }
      }
      if (!gotAxis) bAxisW.copy(F);

      // axPalm (+angle curls strictly into palm)
      axW.crossVectors(bAxisW, P);
      if (axW.lengthSq() < 1e-8) axW.copy(R);
      else axW.normalize();
      entryF.axPalm = axW.clone().applyQuaternion(invBWQ).normalize();

      // axUlnar (+angle adducts toward pinky/across palm; -angle abducts/spreads toward radial)
      axW.crossVectors(bAxisW, negR);
      if (axW.lengthSq() < 1e-8) axW.copy(P);
      else axW.normalize();
      entryF.axUlnar = axW.clone().applyQuaternion(invBWQ).normalize();

      // axPron (+angle pronates thumb pad to face curled fingers)
      axW.copy(bAxisW).multiplyScalar(sgn);
      entryF.axPron = axW.clone().applyQuaternion(invBWQ).normalize();
    }
  }
}

function computeHandGestureTargets(profileName, signMode, fistVal, t) {
  const prof = HAND_GESTURE_PROFILES[profileName] || HAND_GESTURE_PROFILES.young_gojo;
  const sign = HAND_GESTURE_SET.has(signMode) ? signMode : 'relax';
  const fBase = clamp(finite(fistVal, 0.28), 0, 1);
  const safeT = finite(t, 0);

  if (sign === 'fist') {
    _handTgtCurl[0] = 1.0; _handTgtCurl[1] = 1.0; _handTgtCurl[2] = 1.0; _handTgtCurl[3] = 1.0; _handTgtCurl[4] = 1.0;
  } else if (sign === 'open') {
    _handTgtCurl[0] = 0.06; _handTgtCurl[1] = 0.08; _handTgtCurl[2] = 0.10; _handTgtCurl[3] = 0.12; _handTgtCurl[4] = 0.06;
  } else if (sign === 'spread') {
    _handTgtCurl[0] = 0.01; _handTgtCurl[1] = 0.01; _handTgtCurl[2] = 0.02; _handTgtCurl[3] = 0.03; _handTgtCurl[4] = 0.02;
  } else if (sign === 'cup') {
    _handTgtCurl[0] = 0.42; _handTgtCurl[1] = 0.46; _handTgtCurl[2] = 0.50; _handTgtCurl[3] = 0.54; _handTgtCurl[4] = 0.48;
  } else if (sign === 'void') {
    _handTgtCurl[0] = 0.03; _handTgtCurl[1] = 0.03; _handTgtCurl[2] = 0.96; _handTgtCurl[3] = 0.98; _handTgtCurl[4] = 0.92;
  } else if (sign === 'point') {
    _handTgtCurl[0] = 0.02; _handTgtCurl[1] = 0.96; _handTgtCurl[2] = 0.98; _handTgtCurl[3] = 1.00; _handTgtCurl[4] = 0.92;
  } else if (sign === 'grip') {
    // Firm cylindrical weapon / lantern / umbrella wrap around ~2.2cm shaft + thumb braced across index/middle
    _handTgtCurl[0] = 0.84; _handTgtCurl[1] = 0.88; _handTgtCurl[2] = 0.91; _handTgtCurl[3] = 0.94; _handTgtCurl[4] = 0.82;
  } else if (sign === 'pinch') {
    // Refined coffee cup / croissant / lantern ring hold: thumb+index gentle arc, middle/ring/little softly curled gracefully
    _handTgtCurl[0] = 0.54; _handTgtCurl[1] = 0.64; _handTgtCurl[2] = 0.72; _handTgtCurl[3] = 0.78; _handTgtCurl[4] = 0.56;
  } else if (sign === 'carry') {
    // Open-cupped ergonomic crate/barrel support palm: fingers gently curved 0.38-0.48 with thumb supporting side
    _handTgtCurl[0] = 0.38; _handTgtCurl[1] = 0.41; _handTgtCurl[2] = 0.44; _handTgtCurl[3] = 0.48; _handTgtCurl[4] = 0.34;
  } else {
    // Living organic 'relax' driven smoothly by fBase + gentle breathing finger micro-wave
    for (let fi = 0; fi < 5; fi++) {
      const wave = 0.032 * Math.sin(safeT * 2.15 - fi * 0.42) * (fi === 4 ? 0.55 : 1.0);
      const baseC = fi === 4
        ? (fBase * 0.90 + 0.06)
        : (fBase * (0.88 + fi * 0.06) + 0.04 + fi * 0.035);
      _handTgtCurl[fi] = clamp(baseC + wave, 0.02, 1.0);
    }
  }

  if (sign === 'relax') {
    const uOpen = prof.u.open;
    const uRel = prof.u.relax;
    const uFist = prof.u.fist;
    const thOpen = prof.th.open;
    const thRel = prof.th.relax;
    const thFist = prof.th.fist;
    if (fBase <= 0.35) {
      const k = clamp(fBase / 0.35, 0, 1);
      for (let i = 0; i < 4; i++) _handTgtUlnar[i] = lerp(uOpen[i], uRel[i], k);
      for (let i = 0; i < 7; i++) _handTgtThumb[i] = lerp(thOpen[i], thRel[i], k);
    } else {
      const k = clamp((fBase - 0.35) / 0.65, 0, 1);
      for (let i = 0; i < 4; i++) _handTgtUlnar[i] = lerp(uRel[i], uFist[i], k);
      for (let i = 0; i < 7; i++) _handTgtThumb[i] = lerp(thRel[i], thFist[i], k);
    }
  } else {
    const uArr = prof.u[sign] || prof.u.relax;
    const thArr = prof.th[sign] || prof.th.relax;
    for (let i = 0; i < 4; i++) _handTgtUlnar[i] = uArr[i];
    for (let i = 0; i < 7; i++) _handTgtThumb[i] = thArr[i];
  }
}

function createSmoothHandState(profileName, initSign = 'relax', initFist = 0.28) {
  const state = {
    profile: HAND_GESTURE_PROFILES[profileName] ? profileName : 'young_gojo',
    sign: HAND_GESTURE_SET.has(initSign) ? initSign : 'relax',
    curl: new Float32Array(5),
    curlVel: new Float32Array(5),
    ulnar: new Float32Array(4),
    ulnarVel: new Float32Array(4),
    thumb: new Float32Array(7),
    thumbVel: new Float32Array(7),
  };
  computeHandGestureTargets(state.profile, state.sign, initFist, 0);
  state.curl.set(_handTgtCurl);
  state.ulnar.set(_handTgtUlnar);
  state.thumb.set(_handTgtThumb);
  return state;
}

function stepSmoothHandState(state, fistVal, signMode, dt, t) {
  if (!state) return;
  const sign = HAND_GESTURE_SET.has(signMode) ? signMode : 'relax';
  state.sign = sign;
  computeHandGestureTargets(state.profile, sign, fistVal, t);

  const safeDt = (Number.isFinite(dt) && dt > 0) ? Math.min(dt, 0.05) : 0;
  // Determine thumb closing vs opening cascade BEFORE mutating state.curl[4]
  const thumbClosing = _handTgtCurl[4] >= state.curl[4];
  const thumbSt = thumbClosing ? HAND_CLOSE_SMOOTH[4] : HAND_OPEN_SMOOTH[4];

  for (let fi = 0; fi < 5; fi++) {
    const closing = _handTgtCurl[fi] >= state.curl[fi];
    const st = closing ? HAND_CLOSE_SMOOTH[fi] : HAND_OPEN_SMOOTH[fi];
    state.curl[fi] = clamp(springDampArray(state.curl, state.curlVel, fi, _handTgtCurl[fi], st, safeDt), 0, 1);
    if (fi < 4) {
      springDampArray(state.ulnar, state.ulnarVel, fi, _handTgtUlnar[fi], st, safeDt);
    }
  }
  for (let ti = 0; ti < 7; ti++) {
    springDampArray(state.thumb, state.thumbVel, ti, _handTgtThumb[ti], thumbSt, safeDt);
  }
}

function applySmoothHandPose(chains, state) {
  if (!chains || !state || !_scratchReady) return;
  const curls = state.curl;
  const ulnars = state.ulnar;
  const th = state.thumb;

  // 4 fingers [index, middle, ring, little]: MCP=1.44, PIP=1.78, DIP=1.15 rad around axPalm + MCP axUlnar adduction
  for (let fi = 0; fi < 4; fi++) {
    const chain = chains[fi];
    if (!chain || !chain.length) continue;
    const c = clamp(finite(curls[fi], 0), 0, 1);
    const u = finite(ulnars[fi], 0);
    for (let seg = 0; seg < chain.length; seg++) {
      const entryF = chain[seg];
      if (!entryF || !entryF.bone || !entryF.axPalm) continue;
      const flexAngle = seg === 0 ? (c * 1.44) : (seg === 1 ? (c * 1.78) : (c * 1.15));
      _sQuatA.setFromAxisAngle(entryF.axPalm, flexAngle);
      if (seg === 0 && entryF.axUlnar) {
        _sQuatB.setFromAxisAngle(entryF.axUlnar, u);
        _sQuatC.copy(entryF.bindLocalQ).multiply(_sQuatA).multiply(_sQuatB);
      } else {
        _sQuatC.copy(entryF.bindLocalQ).multiply(_sQuatA);
      }
      if (
        Number.isFinite(_sQuatC.x) && Number.isFinite(_sQuatC.y) &&
        Number.isFinite(_sQuatC.z) && Number.isFinite(_sQuatC.w)
      ) {
        entryF.bone.quaternion.copy(_sQuatC);
      }
    }
  }

  // Thumb (fi = 4): exact verified composition:
  //   s0 = bindQ * qPalm(p0) * qUlnar(u0) * qPron(pr0)
  //   s1 = bindQ * qUlnar(u1) * qPalm(p1)
  //   s2 = bindQ * qUlnar(u2) * qPalm(p2)
  const thumbChain = chains[4];
  if (thumbChain && thumbChain.length) {
    for (let seg = 0; seg < thumbChain.length; seg++) {
      const entryF = thumbChain[seg];
      if (!entryF || !entryF.bone || !entryF.axPalm || !entryF.axUlnar) continue;
      if (seg === 0 && entryF.axPron) {
        _sQuatA.setFromAxisAngle(entryF.axPalm, finite(th[0], 0));
        _sQuatB.setFromAxisAngle(entryF.axUlnar, finite(th[1], 0));
        _sQuatD.setFromAxisAngle(entryF.axPron, finite(th[2], 0));
        _sQuatC.copy(entryF.bindLocalQ).multiply(_sQuatA).multiply(_sQuatB).multiply(_sQuatD);
      } else if (seg === 1) {
        _sQuatA.setFromAxisAngle(entryF.axUlnar, finite(th[3], 0));
        _sQuatB.setFromAxisAngle(entryF.axPalm, finite(th[4], 0));
        _sQuatC.copy(entryF.bindLocalQ).multiply(_sQuatA).multiply(_sQuatB);
      } else {
        _sQuatA.setFromAxisAngle(entryF.axUlnar, finite(th[5], 0));
        _sQuatB.setFromAxisAngle(entryF.axPalm, finite(th[6], 0));
        _sQuatC.copy(entryF.bindLocalQ).multiply(_sQuatA).multiply(_sQuatB);
      }
      if (
        Number.isFinite(_sQuatC.x) && Number.isFinite(_sQuatC.y) &&
        Number.isFinite(_sQuatC.z) && Number.isFinite(_sQuatC.w)
      ) {
        entryF.bone.quaternion.copy(_sQuatC);
      }
    }
  }
}

/* ============================================================================
 * 4B-2. YOUNG GOJO (HIDDEN INVENTORY) 67-BONE RIG + IK->FK REPARENT + EYELIDS
 * ============================================================================ */

function setupYoungGojoRig(THREE, root, normGroup, model, entry) {
  ensureScratch(THREE);
  model.updateMatrixWorld(true);

  let primarySkinned = null;
  const skinnedMeshes = [];
  model.traverse((obj) => {
    if (!obj || !obj.isSkinnedMesh || !obj.skeleton || !Array.isArray(obj.skeleton.bones) || obj.skeleton.bones.length === 0) return;
    skinnedMeshes.push(obj);
    if (!primarySkinned || obj.skeleton.bones.length > primarySkinned.skeleton.bones.length) {
      primarySkinned = obj;
    }
  });
  if (!primarySkinned || !primarySkinned.skeleton) return null;

  const skeleton = primarySkinned.skeleton;
  const bones = skeleton.bones;
  const boneInverses = skeleton.boneInverses;

  // 1) Recover pristine symmetrical centered 26-deg A-pose local transforms from boneInverses FIRST!
  //    Armature_71 carries RotX(-90deg) + Scale(1.724) while IBM encodes mesh Z-up space.
  //    Extracting pure rotation from primarySkinned.matrixWorld recovers exact upright Y-up bind pose
  //    with 0.000004 max matrix error and uniform 1.0 local bone scales!
  const skP = new THREE.Vector3();
  const skQ = new THREE.Quaternion();
  const skS = new THREE.Vector3();
  primarySkinned.matrixWorld.decompose(skP, skQ, skS);
  const meshRotMat = new THREE.Matrix4().makeRotationFromQuaternion(skQ);

  const bindWorld = new Array(bones.length);
  const boneIndexMap = new Map();
  for (let i = 0; i < bones.length; i++) {
    boneIndexMap.set(bones[i], i);
    const inv = boneInverses && boneInverses[i] ? boneInverses[i] : null;
    if (i <= 1) {
      // Keep root containers (GLTF_created_0_rootJoint & root_01_67) aligned with mesh world transform
      bindWorld[i] = primarySkinned.matrixWorld.clone();
    } else if (inv && inv.isMatrix4) {
      bindWorld[i] = inv.clone().invert().premultiply(meshRotMat);
    } else {
      bindWorld[i] = bones[i].matrixWorld ? bones[i].matrixWorld.clone() : new THREE.Matrix4();
    }
  }

  const mParentInv = new THREE.Matrix4();
  const mLocal = new THREE.Matrix4();
  const tmpPos = new THREE.Vector3();
  const tmpQuat = new THREE.Quaternion();
  const tmpScale = new THREE.Vector3();

  for (let i = 0; i < bones.length; i++) {
    const bone = bones[i];
    if (!bone) continue;
    const p = bone.parent;
    const pIdx = p ? boneIndexMap.get(p) : undefined;
    if (pIdx !== undefined && bindWorld[pIdx]) {
      mParentInv.copy(bindWorld[pIdx]).invert();
    } else if (p && p.matrixWorld) {
      mParentInv.copy(p.matrixWorld).invert();
    } else {
      mParentInv.identity();
    }
    mLocal.multiplyMatrices(mParentInv, bindWorld[i]);
    mLocal.decompose(tmpPos, tmpQuat, tmpScale);
    if (
      Number.isFinite(tmpPos.x) && Number.isFinite(tmpPos.y) && Number.isFinite(tmpPos.z) &&
      Number.isFinite(tmpQuat.x) && Number.isFinite(tmpQuat.y) && Number.isFinite(tmpQuat.z) && Number.isFinite(tmpQuat.w) &&
      Number.isFinite(tmpScale.x) && Number.isFinite(tmpScale.y) && Number.isFinite(tmpScale.z)
    ) {
      bone.position.copy(tmpPos);
      bone.quaternion.copy(tmpQuat).normalize();
      bone.scale.copy(tmpScale);
    }
  }
  model.updateMatrixWorld(true);

  // Robust bone lookup matching both dotted ('hand.L_028_41') & Three.js dot-stripped ('handL_028_41') names
  const findBone = (nameOrRegex) => {
    if (nameOrRegex instanceof RegExp) {
      for (let i = 0; i < bones.length; i++) {
        const b = bones[i];
        if (b && b.name && (nameOrRegex.test(b.name) || nameOrRegex.test(b.name.replace(/\./g, '')))) return b;
      }
      return null;
    }
    const clean = String(nameOrRegex || '').replace(/\./g, '').toLowerCase();
    for (let i = 0; i < bones.length; i++) {
      const b = bones[i];
      if (!b || !b.name) continue;
      if (b.name.toLowerCase() === String(nameOrRegex).toLowerCase() || b.name.replace(/\./g, '').toLowerCase() === clean) return b;
    }
    return null;
  };

  // Exact 67-Joint Bone Map
  const bHips      = findBone('hips_02_60')        || findBone(/^hips_/i);
  const bSpine     = findBone('spine_03_21')       || findBone(/^spine_/i);
  const bChest     = findBone('chest_04_20')       || findBone(/^chest_04/i);
  const bNeck      = findBone('neck_05_11')        || findBone(/^neck_/i);
  const bHead      = findBone('head_06_10')        || findBone(/^head_/i);
  const bShL       = findBone('shoulder.L_015_14') || findBone(/^shoulder\.?L_/i);
  const bUpArmL    = findBone('upper_arm.L_016_13')|| findBone(/^upper_arm\.?L_/i);
  const bLoArmL    = findBone('lower_arm.L_017_12')|| findBone(/^lower_arm\.?L_/i);
  const bHandL     = findBone('hand.L_028_41')     || findBone(/^hand\.?L_/i);
  const bShR       = findBone('shoulder.R_018_17') || findBone(/^shoulder\.?R_/i);
  const bUpArmR    = findBone('upper_arm.R_019_16')|| findBone(/^upper_arm\.?R_/i);
  const bLoArmR    = findBone('lower_arm.R_020_15')|| findBone(/^lower_arm\.?R_/i);
  const bHandR     = findBone('hand.R_045_58')     || findBone(/^hand\.?R_/i);
  const bUpLegL    = findBone('upper_leg.L_023_23')|| findBone(/^upper_leg\.?L_/i);
  const bLoLegL    = findBone('lower_leg.L_024_22')|| findBone(/^lower_leg\.?L_/i);
  const bFootL     = findBone('foot.L_061_62')     || findBone(/^foot\.?L_/i);
  const bToeL      = findBone('toes.L_062_61')     || findBone(/^toes\.?L_/i);
  const bUpLegR    = findBone('upper_leg.R_025_25')|| findBone(/^upper_leg\.?R_/i);
  const bLoLegR    = findBone('lower_leg.R_026_24')|| findBone(/^lower_leg\.?R_/i);
  const bFootR     = findBone('foot.R_064_65')     || findBone(/^foot\.?R_/i);
  const bToeR      = findBone('toes.R_065_64')     || findBone(/^toes\.?R_/i);
  const bEyeL      = findBone('eye.L_07_2')        || findBone(/^eye\.?L_/i);
  const bEyeR      = findBone('eye.R_08_3')        || findBone(/^eye\.?R_/i);
  const bLidTopL   = findBone('Eyelid_top.L_011_6')|| findBone(/^eyelid_top\.?L_/i);
  const bLidBtmL   = findBone('Eyelid_btm.L_012_7')|| findBone(/^eyelid_btm\.?L_/i);
  const bLidTopR   = findBone('Eyelid_top.R_013_8')|| findBone(/^eyelid_top\.?R_/i);
  const bLidBtmR   = findBone('Eyelid_btm.R_014_9')|| findBone(/^eyelid_btm\.?R_/i);

  // 2) CRITICAL RIG FIX: Reparent disconnected IK hands & feet to FK lower_arm & lower_leg via .attach()!
  //    Preserves exact bind-pose world transform while guaranteeing hands & feet NEVER detach in mid-air!
  if (bLoArmL && bHandL && bHandL.parent !== bLoArmL) bLoArmL.attach(bHandL);
  if (bLoArmR && bHandR && bHandR.parent !== bLoArmR) bLoArmR.attach(bHandR);
  if (bLoLegL && bFootL && bFootL.parent !== bLoLegL) bLoLegL.attach(bFootL);
  if (bLoLegR && bFootR && bFootR.parent !== bLoLegR) bLoLegR.attach(bFootR);

  model.updateMatrixWorld(true);
  for (let i = 0; i < skinnedMeshes.length; i++) {
    if (skinnedMeshes[i].skeleton && typeof skinnedMeshes[i].skeleton.update === 'function') {
      skinnedMeshes[i].skeleton.update();
    }
  }

  // 3) Exact bind-pose height (1.90m) & grounding normalization across skinned vertices
  const targetHeight = (entry && Number.isFinite(entry.targetHeight) && entry.targetHeight > 0.2)
    ? entry.targetHeight
    : 1.90;

  root.updateMatrixWorld(true);
  const rawBox = new THREE.Box3();
  for (let mi = 0; mi < skinnedMeshes.length; mi++) {
    const sm = skinnedMeshes[mi];
    if (!sm.geometry || !sm.geometry.attributes || !sm.geometry.attributes.position) continue;
    const pos = sm.geometry.attributes.position;
    if (sm.skeleton && typeof sm.skeleton.update === 'function') sm.skeleton.update();
    for (let i = 0; i < pos.count; i++) {
      _sVecA.fromBufferAttribute(pos, i);
      if (typeof sm.applyBoneTransform === 'function') sm.applyBoneTransform(i, _sVecA);
      _sVecA.applyMatrix4(sm.matrixWorld);
      if (Number.isFinite(_sVecA.x) && Number.isFinite(_sVecA.y) && Number.isFinite(_sVecA.z)) {
        rawBox.expandByPoint(_sVecA);
      }
    }
  }

  const rawSpanY = (!rawBox.isEmpty() && Number.isFinite(rawBox.max.y - rawBox.min.y))
    ? (rawBox.max.y - rawBox.min.y)
    : targetHeight;
  const safeSc = (rawSpanY > 1e-4 && rawSpanY < 1e4) ? (targetHeight / rawSpanY) : 1.0;
  normGroup.scale.setScalar(safeSc);
  root.updateMatrixWorld(true);

  let cx = 0, cz = 0;
  if (bHips && typeof bHips.getWorldPosition === 'function') {
    bHips.getWorldPosition(_sVecA);
    cx = finite(_sVecA.x, 0);
    cz = finite(_sVecA.z, 0);
  } else if (!rawBox.isEmpty()) {
    cx = (rawBox.min.x + rawBox.max.x) * 0.5 * safeSc;
    cz = (rawBox.min.z + rawBox.max.z) * 0.5 * safeSc;
  }
  const baseY = (!rawBox.isEmpty() && Number.isFinite(rawBox.min.y)) ? (-rawBox.min.y * safeSc) : 0;
  normGroup.position.set(-cx, baseY, -cz);
  root.updateMatrixWorld(true);

  // Pre-normalized character-space mounts for VFX & anime accents
  const headMount = attachNormalizedGLBMount(THREE, 'ygojo_headMount', bHead, model, [0, 0, 0], [0, 0, 0], [0, targetHeight * 0.88, 0]);
  const chestMount = attachNormalizedGLBMount(THREE, 'ygojo_chestMount', bChest, model, [0, 0, 0], [0, 0, 0], [0, targetHeight * 0.68, 0]);
  const leftHandTip = attachNormalizedGLBMount(THREE, 'ygojo_leftHandTip', bHandL, model, [0.06, -0.04, 0.02], [0, 0, 0], [0.46, 1.05, 0.04]);
  const rightHandTip = attachNormalizedGLBMount(THREE, 'ygojo_rightHandTip', bHandR, model, [-0.06, -0.04, 0.02], [0, 0, 0], [-0.46, 1.05, 0.04]);

  // 4) Capture parent-world-basis bind frames for every controlled joint
  const namedBones = {
    hips: bHips, spine: bSpine, chest: bChest, neck: bNeck, head: bHead,
    shoulderL: bShL, upperArmL: bUpArmL, lowerArmL: bLoArmL, handL: bHandL,
    shoulderR: bShR, upperArmR: bUpArmR, lowerArmR: bLoArmR, handR: bHandR,
    upperLegL: bUpLegL, lowerLegL: bLoLegL, footL: bFootL, toeL: bToeL,
    upperLegR: bUpLegR, lowerLegR: bLoLegR, footR: bFootR, toeR: bToeR,
    eyeL: bEyeL, eyeR: bEyeR,
    eyelidTopL: bLidTopL, eyelidBtmL: bLidBtmL, eyelidTopR: bLidTopR, eyelidBtmR: bLidBtmR,
  };

  root.updateMatrixWorld(true);
  const rigFrames = Object.create(null);
  const frameKeys = Object.keys(namedBones);
  for (let i = 0; i < frameKeys.length; i++) {
    const k = frameKeys[i];
    const b = namedBones[k];
    if (!b || !b.quaternion) continue;
    const parentBindWorldQ = new THREE.Quaternion();
    if (b.parent && typeof b.parent.getWorldQuaternion === 'function') {
      b.parent.getWorldQuaternion(parentBindWorldQ);
    }
    rigFrames[k] = {
      bone: b,
      bindLocalQ: b.quaternion.clone(),
      bindLocalPos: b.position ? b.position.clone() : new THREE.Vector3(),
      parentBindWorldQ,
      invParentBindWorldQ: parentBindWorldQ.clone().invert(),
    };
  }

  // 5) Capture all 30 finger bones: [index, middle, ring, little, thumb] x [proximal, intermediate, distal]
  const collectYoungGojoFingers = (side) => {
    const names = ['index', 'middle', 'ring', 'little', 'thumb'];
    const segs = ['proximal', 'intermediate', 'distal'];
    const out = [];
    for (let f = 0; f < names.length; f++) {
      const chain = [];
      for (let s = 0; s < segs.length; s++) {
        const re = new RegExp(`^${names[f]}_${segs[s]}\\.?${side}_`, 'i');
        const fb = findBone(re);
        if (fb && fb.quaternion) {
          chain.push({ bone: fb, bindLocalQ: fb.quaternion.clone() });
        }
      }
      out.push(chain);
    }
    return out;
  };
  const fingersL = collectYoungGojoFingers('L');
  const fingersR = collectYoungGojoFingers('R');
  calibrateHandAxes(THREE, bHandL, fingersL, 1);
  calibrateHandAxes(THREE, bHandR, fingersR, -1);

  // Measure real normalized limb dimensions directly from Young Gojo's recovered 26-deg A-pose
  const getWPos = (b, fallback) => {
    const out = new THREE.Vector3(fallback[0], fallback[1], fallback[2]);
    if (b && typeof b.getWorldPosition === 'function') b.getWorldPosition(out);
    return out;
  };
  const pHips  = getWPos(bHips,   [0, 1.02, 0]);
  const pUpArm = getWPos(bUpArmL, [0.16, 1.54, 0]);
  const pHand  = getWPos(bHandL,  [0.58, 1.33, 0]);
  const pThigh = getWPos(bUpLegL, [0.09, 1.08, 0]);
  const pShin  = getWPos(bLoLegL, [0.14, 0.64, 0]);
  const pFoot  = getWPos(bFootL,  [0.19, 0.10, 0]);

  const thighLen = clamp(pThigh.distanceTo(pShin), 0.25, 0.58);
  const shinLen = clamp(pShin.distanceTo(pFoot), 0.28, 0.65);
  const ankleHeight = clamp(pFoot.y, 0.05, 0.14);
  const hipWidth = clamp(Math.abs(pThigh.x), 0.07, 0.16);
  const bindArmSlopeDown = Math.atan2(
    Math.max(0.01, pUpArm.y - pHand.y),
    Math.max(0.05, Math.abs(pHand.x - pUpArm.x))
  );
  const armRestDropZ = clamp(1.28 - bindArmSlopeDown, 0.32, 1.08);
  const bindLegOutAngle = clamp(
    Math.atan2(Math.max(0, Math.abs(pFoot.x) - Math.abs(pThigh.x)), Math.max(0.3, pThigh.y - pFoot.y)),
    0, 0.16
  );

  let hipsYScale = safeSc;
  if (bHips && bHips.parent && typeof bHips.parent.getWorldScale === 'function') {
    bHips.parent.getWorldScale(_sVecA);
    if (Number.isFinite(_sVecA.y) && Math.abs(_sVecA.y) > 1e-4) hipsYScale = Math.abs(_sVecA.y);
  }

  const hb = {};
  for (let i = 0; i < GLB_BONE_KEYS.length; i++) hb[GLB_BONE_KEYS[i]] = null;
  hb.hips = bHips; hb.spine = bSpine; hb.chest = bChest; hb.upperChest = bChest;
  hb.neck = bNeck; hb.head = bHead;
  hb.leftShoulder = bShL; hb.leftUpperArm = bUpArmL; hb.leftLowerArm = bLoArmL; hb.leftHand = bHandL;
  hb.rightShoulder = bShR; hb.rightUpperArm = bUpArmR; hb.rightLowerArm = bLoArmR; hb.rightHand = bHandR;
  hb.leftUpperLeg = bUpLegL; hb.leftLowerLeg = bLoLegL; hb.leftFoot = bFootL;
  hb.rightUpperLeg = bUpLegR; hb.rightLowerLeg = bLoLegR; hb.rightFoot = bFootR;

  const poseState = {};
  const poseVel = {};
  for (let i = 0; i < AUTO_RIG_CHANNELS.length; i++) {
    const ch = AUTO_RIG_CHANNELS[i];
    poseState[ch] = 0;
    poseVel[ch] = 0;
  }
  poseState.rArmZ = armRestDropZ + 0.16;
  poseState.lArmZ = -(armRestDropZ + 0.16);
  poseState.rElX = -0.32;
  poseState.lElX = -0.26;
  poseState.rLegZ = bindLegOutAngle * 0.68;
  poseState.lLegZ = -bindLegOutAngle * 0.68;
  poseState.rFist = 0.26;
  poseState.lFist = 0.26;

  const handStateL = createSmoothHandState('young_gojo', 'relax', poseState.lFist);
  const handStateR = createSmoothHandState('young_gojo', 'relax', poseState.rFist);

  const armBasis = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), HALF_PI - bindArmSlopeDown);
  const armBasisInv = armBasis.clone().invert();

  const facialRigActive = !!(rigFrames.eyelidTopL && rigFrames.eyelidTopR && rigFrames.eyeL && rigFrames.eyeR);
  const faceState = {
    state: 'calm',
    blinkTimer: 2.1,
    blinkAnim: 0,
    blinkCount: 0,
    blinkWeight: 0,
    squint: 0,
    saccadeTimer: 1.4,
    saccadeCount: 0,
    eyeTargetYaw: 0.02,
    eyeTargetPitch: 0,
    eyeYaw: 0,
    eyePitch: 0,
  };
  const faceVel = { blink: 0, squint: 0, eyeYaw: 0, eyePitch: 0 };

  const ctrl = {
    isYoungGojo: true,
    rigType: 'youngGojo',
    modelId: (entry && entry.id) || 'young-gojo-glb',
    combatStyle: (entry && entry.combatStyle) || 'brawler',
    punchStyle: 'gojo_martial',
    skeleton,
    bones,
    skinnedMeshes,
    hb,
    boneMap: namedBones,
    rigFrames,
    facialRigActive,
    faceState,
    fingersL,
    fingersR,
    handStateL,
    handStateR,
    cleanedTris: (model && model.userData && model.userData._youngGojoCleanedTris) || null,
    headMount,
    chestMount,
    leftHandTip,
    rightHandTip,
    hipsRestY: pHips.y,
    hipsYScale,
    thighLen,
    shinLen,
    ankleHeight,
    backDepth: 0.16,
    hasWideSleeves: false,
    hipWidth,
    legOutComp: bindLegOutAngle * 0.72,
    armRestDropZ,
    armBasis,
    armBasisInv,
    targetHeight,
    safeSc,
    baseY,
    profile: (entry && entry.skillProfile) || 'young_gojo',
    poseState,
    poseVel,
    gait: createHeroGait(),
    crawlPh: 0,
    jumpSide: 1,
    jumpAge: 0,
    fallSpeed: 0,
    impact: 0,
    floorOffset: 0,
    floorDeltaHist: new Float32Array(60),
    floorDeltaIdx: 0,
    maxFloorDelta: 0,
    prevSpeed: 0,
    prevGrounded: true,
    landSquatT: 0,
    launchPitch: 0,
    brakeSettle: 0,
    turnBank: 0,
    turnRateCur: 0,
    locoVel: { bank: 0, launch: 0, brake: 0, floor: 0 },
    dashPeak: 0,
    dashElapsed: 0,
    prevDashRem: 0,
    dashSide: 1,
    dashPoseActive: false,
    walkBlend: 0,
    runBlend: 0,
    sprintBlend: 0,
    hipShiftX: 0,
    punchSnapT: 0,
    activePosture: 'idle',
    handSignR: 'relax',
    handSignL: 'relax',
    strikeKind: null,
    isKickHit: false,
    blackFlashWindow: false,
    honoredOne: false,
  };

  function applyDelta(key, rx, ry, rz, useArmBasisSide = 0) {
    const f = rigFrames[key];
    if (!f || !f.bone || !f.bone.quaternion) return;
    _sEuler.set(finite(rx, 0), finite(ry, 0), finite(rz, 0), 'YXZ');
    _sQuatA.setFromEuler(_sEuler);
    if (useArmBasisSide === -1) {
      _sQuatD.copy(armBasisInv).multiply(_sQuatA).multiply(armBasis);
      _sQuatA.copy(_sQuatD);
    } else if (useArmBasisSide === 1) {
      _sQuatD.copy(armBasis).multiply(_sQuatA).multiply(armBasisInv);
      _sQuatA.copy(_sQuatD);
    }
    _sQuatB.copy(f.invParentBindWorldQ).multiply(_sQuatA).multiply(f.parentBindWorldQ);
    _sQuatC.copy(_sQuatB).multiply(f.bindLocalQ);
    if (
      Number.isFinite(_sQuatC.x) && Number.isFinite(_sQuatC.y) &&
      Number.isFinite(_sQuatC.z) && Number.isFinite(_sQuatC.w)
    ) {
      f.bone.quaternion.copy(_sQuatC);
    }
  }

  function applyHandGesture(signL, signR, fistL, fistR, dt = 0, t = 0) {
    if (HAND_GESTURE_SET.has(signL)) ctrl.handSignL = signL;
    if (HAND_GESTURE_SET.has(signR)) ctrl.handSignR = signR;
    if (Number.isFinite(fistL)) poseState.lFist = clamp(fistL, 0, 1);
    if (Number.isFinite(fistR)) poseState.rFist = clamp(fistR, 0, 1);
    stepSmoothHandState(handStateL, poseState.lFist, ctrl.handSignL, dt, t);
    stepSmoothHandState(handStateR, poseState.rFist, ctrl.handSignR, dt, t);
    applySmoothHandPose(fingersL, handStateL);
    applySmoothHandPose(fingersR, handStateR);
  }

  function updateFace(dt, t, P, previewPoseName) {
    if (!facialRigActive) return;
    const safeDt = (Number.isFinite(dt) && dt > 0) ? Math.min(dt, 0.05) : 0;
    const safeT = finite(t, 0);
    const p = P || {};
    const posture = previewPoseName ? 'stand' : (p.posture || 'stand');
    const skillId = (!previewPoseName && p.heroSkill && finite(p.heroSkillT, 0) > 0) ? String(p.heroSkill) : '';
    const atk = (!previewPoseName) ? Math.max(0, finite(p.atk, 0)) : 0;
    const speed = (!previewPoseName) ? Math.max(0, finite(p.speed, 0)) : 0;

    let exprState = 'calm';
    if (posture === 'sleep') exprState = 'sleep';
    else if (skillId === 'ygojo_honored_one' || skillId === 'ygojo_hollow_purple' || ctrl.honoredOne) exprState = 'awakened';
    else if (skillId || atk > 0 || previewPoseName === 'ready' || speed > 3.6 || finite(p.dash, 0) > 0) exprState = 'focus';
    faceState.state = exprState;

    // Natural organic blinking + focus squint during skills/combat
    let tgtBlink = 0;
    if (exprState === 'sleep') {
      tgtBlink = 1.0;
      faceState.blinkAnim = 0;
    } else {
      if (safeDt > 0) {
        if (faceState.blinkAnim > 0) {
          faceState.blinkAnim = Math.max(0, faceState.blinkAnim - safeDt);
        } else {
          const rate = exprState === 'awakened' ? 0.35 : (exprState === 'focus' ? 0.68 : 1.0);
          faceState.blinkTimer -= safeDt * rate;
          if (faceState.blinkTimer <= 0) {
            faceState.blinkAnim = 0.14;
            faceState.blinkCount += 1;
            const h = 0.5 + 0.5 * Math.sin(safeT * 2.19 + faceState.blinkCount * 1.83);
            faceState.blinkTimer = 2.6 + h * 1.6;
          }
        }
      }
      if (faceState.blinkAnim > 0) {
        const bProg = 1.0 - faceState.blinkAnim / 0.14;
        tgtBlink = bProg < 0.38 ? smoothstep(0.0, 0.38, bProg) : (1.0 - smoothstep(0.38, 1.0, bProg));
      }
    }

    const tgtSquint = exprState === 'focus' ? 0.55 : (exprState === 'awakened' ? -0.35 : 0.0);
    const lockFwd = exprState === 'focus' || exprState === 'awakened' || exprState === 'sleep';
    if (lockFwd) {
      faceState.eyeTargetYaw = 0;
      faceState.eyeTargetPitch = exprState === 'sleep' ? 0.05 : 0;
    } else if (safeDt > 0) {
      faceState.saccadeTimer -= safeDt;
      if (faceState.saccadeTimer <= 0) {
        faceState.saccadeCount += 1;
        const n = faceState.saccadeCount;
        faceState.eyeTargetYaw = clamp(Math.sin(n * 2.63 + safeT * 0.41) * 0.068, -0.075, 0.075);
        faceState.eyeTargetPitch = clamp(Math.cos(n * 1.87 + safeT * 0.29) * 0.024, -0.030, 0.030);
        faceState.saccadeTimer = 1.3 + (0.5 + 0.5 * Math.sin(n * 3.07)) * 1.5;
      }
    }

    const blinkSmooth = exprState === 'sleep' ? 0.12 : (faceState.blinkAnim > 0 ? 0.011 : 0.022);
    faceState.blinkWeight = clamp(springDampSub(faceState.blinkWeight, tgtBlink, faceVel, 'blink', blinkSmooth, safeDt), 0, 1);
    faceState.squint      = clamp(springDampSub(faceState.squint, tgtSquint, faceVel, 'squint', 0.065, safeDt), -0.45, 0.75);
    faceState.eyeYaw      = clamp(springDampSub(faceState.eyeYaw, faceState.eyeTargetYaw, faceVel, 'eyeYaw', 0.048, safeDt), -0.09, 0.09);
    faceState.eyePitch    = clamp(springDampSub(faceState.eyePitch, faceState.eyeTargetPitch, faceVel, 'eyePitch', 0.048, safeDt), -0.05, 0.05);

    const bl = faceState.blinkWeight;
    const sq = faceState.squint * (1.0 - bl);
    const topClose = 0.42 * bl + 0.11 * sq;
    const btmRaise = -0.18 * bl - 0.10 * Math.max(0, sq);
    applyDelta('eyelidTopL', topClose, 0, 0);
    applyDelta('eyelidTopR', topClose, 0, 0);
    applyDelta('eyelidBtmL', btmRaise, 0, 0);
    applyDelta('eyelidBtmR', btmRaise, 0, 0);
    applyDelta('eyeL', faceState.eyePitch, faceState.eyeYaw, 0);
    applyDelta('eyeR', faceState.eyePitch, faceState.eyeYaw, 0);
  }

  function applyPoseDirect() {
    const s = poseState;
    const fHips = rigFrames.hips;
    if (fHips && fHips.bone && fHips.bone.position) {
      const invHipsSc = 1 / Math.max(0.05, hipsYScale);
      _sVecA.set(finite(s.hipX, 0) * invHipsSc, finite(s.hipY, 0) * invHipsSc, 0).applyQuaternion(fHips.invParentBindWorldQ);
      fHips.bone.position.copy(fHips.bindLocalPos).add(_sVecA);
    }

    applyDelta('hips',      s.hipRx, s.hipRy, s.hipRz);
    applyDelta('spine',     s.spRx,  s.spRy,  s.spRz);
    applyDelta('chest',     s.chRx,  s.chRy,  s.chRz);
    applyDelta('neck',      s.nkRx,  s.nkRy,  s.nkRz);
    applyDelta('head',      s.hdRx,  s.hdRy,  s.hdRz);

    applyDelta('shoulderR', 0,       s.rShY,  s.rShZ);
    applyDelta('shoulderL', 0,       s.lShY,  s.lShZ);
    applyDelta('upperArmR', s.rArmX, s.rArmY, s.rArmZ);
    applyDelta('lowerArmR', s.rElX,  s.rElY,  s.rElZ,   -1);
    applyDelta('handR',     s.rHandX, s.rHandY, s.rHandZ, -1);
    applyDelta('upperArmL', s.lArmX, s.lArmY, s.lArmZ);
    applyDelta('lowerArmL', s.lElX,  s.lElY,  s.lElZ,    1);
    applyDelta('handL',     s.lHandX, s.lHandY, s.lHandZ, 1);

    applyDelta('upperLegR', s.rLegX, s.rLegY, s.rLegZ);
    applyDelta('lowerLegR', Math.max(0, finite(s.rKnee, 0)), 0, 0);
    applyDelta('footR',     s.rFoot, 0, 0);
    applyDelta('toeR',      s.rToe,  0, 0);

    applyDelta('upperLegL', s.lLegX, s.lLegY, s.lLegZ);
    applyDelta('lowerLegL', Math.max(0, finite(s.lKnee, 0)), 0, 0);
    applyDelta('footL',     s.lFoot, 0, 0);
    applyDelta('toeL',      s.lToe,  0, 0);

    applySmoothHandPose(fingersR, handStateR);
    applySmoothHandPose(fingersL, handStateL);
  }

  function stepYoungGojo(dt, t, P, previewPoseName) {
    const smoothTime = sampleAutoRigTargetPose(ctrl, P, t, previewPoseName, dt);
    ctrl.activePosture = AUTO_RIG_META.activePosture;
    ctrl.handSignR = AUTO_RIG_META.handSignR;
    ctrl.handSignL = AUTO_RIG_META.handSignL;
    if (P && typeof P.handSignR === 'string' && HAND_GESTURE_SET.has(P.handSignR)) {
      ctrl.handSignR = P.handSignR;
    }
    if (P && typeof P.handSignL === 'string' && HAND_GESTURE_SET.has(P.handSignL)) {
      ctrl.handSignL = P.handSignL;
    }
    if (P && Number.isFinite(P.rFist)) AUTO_RIG_TARGET.rFist = clamp(P.rFist, 0, 1);
    if (P && Number.isFinite(P.lFist)) AUTO_RIG_TARGET.lFist = clamp(P.lFist, 0, 1);
    ctrl.strikeKind = AUTO_RIG_META.strikeKind;
    ctrl.isKickHit = AUTO_RIG_META.isKickHit;
    ctrl.blackFlashWindow = AUTO_RIG_META.blackFlashWindow;
    ctrl.dashPoseActive = AUTO_RIG_META.dashPoseActive;
    ctrl.punchSnapT = AUTO_RIG_META.punchSnapT;
    ctrl.walkBlend = finite(ctrl.gait.walkBlend, 0);
    ctrl.runBlend = finite(ctrl.gait.runBlend, 0);
    ctrl.sprintBlend = finite(ctrl.gait.sprintBlend, 0);
    const isSpinKickActive = AUTO_RIG_META.strikeKind === 'bf_spin_kick';
    if (!isSpinKickActive && Math.abs(AUTO_RIG_TARGET.hipRy - poseState.hipRy) > Math.PI) {
      const kWrap = Math.round((poseState.hipRy - AUTO_RIG_TARGET.hipRy) / TAU);
      if (kWrap !== 0) poseState.hipRy -= kWrap * TAU;
    } else if (isSpinKickActive && AUTO_RIG_TARGET.hipRy < 0.6 && poseState.hipRy > Math.PI) {
      const kWrap = Math.round((poseState.hipRy - AUTO_RIG_TARGET.hipRy) / TAU);
      if (kWrap !== 0) poseState.hipRy -= kWrap * TAU;
    }
    const baseSt = finite(smoothTime, 0.06);
    const safeDt = (Number.isFinite(dt) && dt > 0) ? dt : 0;
    const subSteps = safeDt > 0.017 ? Math.min(4, Math.ceil(safeDt / 0.016)) : 1;
    const subDt = subSteps > 1 ? (safeDt / subSteps) : safeDt;
    for (let i = 0; i < AUTO_RIG_CHANNELS.length; i++) {
      const ch = AUTO_RIG_CHANNELS[i];
      const chSt = Math.max(0.020, baseSt * AUTO_RIG_CHANNEL_GROUP_MUL[i]);
      const tgt = AUTO_RIG_TARGET[ch];
      let cur = poseState[ch];
      for (let k = 0; k < subSteps; k++) {
        cur = springDamp(cur, tgt, poseVel, ch, chSt, subDt);
      }
      poseState[ch] = cur;
    }
    ctrl.hipShiftX = finite(poseState.hipX, 0);
    const safeT = finite(t, 0);
    stepSmoothHandState(handStateR, poseState.rFist, ctrl.handSignR, safeDt, safeT);
    stepSmoothHandState(handStateL, poseState.lFist, ctrl.handSignL, safeDt, safeT);
    applyPoseDirect();
    updateFace(dt, t, P, previewPoseName);
  }

  // Zero-GC 4-bone local sole grounding walk (ZERO updateMatrixWorld per frame!)
  const hipsStopParent = bHips ? bHips.parent : null;
  const hipsParentToMotionMat = new THREE.Matrix4();
  if (hipsStopParent && hipsStopParent.matrixWorld) {
    const mg = normGroup && normGroup.parent;
    if (mg && mg.matrixWorld) {
      hipsParentToMotionMat.copy(mg.matrixWorld).invert().multiply(hipsStopParent.matrixWorld);
    } else {
      hipsParentToMotionMat.copy(hipsStopParent.matrixWorld);
    }
  }
  const makeLocalSolePoint = (bone, dz, targetY) => {
    if (!bone || typeof bone.getWorldPosition !== 'function') return null;
    const p = new THREE.Vector3();
    bone.getWorldPosition(p);
    p.y = targetY;
    p.z += dz;
    bone.worldToLocal(p);
    return p;
  };
  const soleHeelL = makeLocalSolePoint(bFootL, -0.052, 0);
  const soleHeelR = makeLocalSolePoint(bFootR, -0.052, 0);
  const soleTipL = makeLocalSolePoint(bToeL, 0.105, 0);
  const soleTipR = makeLocalSolePoint(bToeR, 0.105, 0);

  function walkSoleToMotion(bone, lx, ly, lz, outVec) {
    outVec.set(lx, ly, lz);
    for (let b = bone; b && b !== hipsStopParent; b = b.parent) {
      outVec.multiply(b.scale).applyQuaternion(b.quaternion).add(b.position);
    }
    outVec.applyMatrix4(hipsParentToMotionMat);
    return outVec;
  }

  function computeYoungGojoSoleMinY(bankZ) {
    const bRad = finite(bankZ, 0);
    const s = Math.sin(bRad);
    const c = Math.cos(bRad);
    let minY = Infinity;
    const checkFoot = (fBone, tBone, heelLoc, tipLoc) => {
      if (fBone) {
        walkSoleToMotion(fBone, 0, 0, 0, _sVecA);
        const yAnkle = _sVecA.y * c + _sVecA.x * s - ankleHeight;
        if (Number.isFinite(yAnkle) && yAnkle < minY) minY = yAnkle;
        if (heelLoc) {
          walkSoleToMotion(fBone, heelLoc.x, heelLoc.y, heelLoc.z, _sVecA);
          const yHeel = _sVecA.y * c + _sVecA.x * s;
          if (Number.isFinite(yHeel) && yHeel < minY) minY = yHeel;
        }
      }
      if (tBone) {
        walkSoleToMotion(tBone, 0, 0, 0, _sVecB);
        const yToe = _sVecB.y * c + _sVecB.x * s - 0.028;
        if (Number.isFinite(yToe) && yToe < minY) minY = yToe;
        if (tipLoc) {
          walkSoleToMotion(tBone, tipLoc.x, tipLoc.y, tipLoc.z, _sVecB);
          const yTip = _sVecB.y * c + _sVecB.x * s;
          if (Number.isFinite(yTip) && yTip < minY) minY = yTip;
        }
      }
    };
    checkFoot(bFootL, bToeL, soleHeelL, soleTipL);
    checkFoot(bFootR, bToeR, soleHeelR, soleTipR);
    return Number.isFinite(minY) ? minY : 0;
  }

  ctrl.applyPoseDirect = applyPoseDirect;
  ctrl.applyHandGesture = applyHandGesture;
  ctrl.updateFace = updateFace;
  ctrl.step = stepYoungGojo;
  ctrl.computeSoleMinY = computeYoungGojoSoleMinY;

  // Apply relaxed frame-0 stance immediately (grounded, symmetrical, zero posed hip shift!)
  applyPoseDirect();
  updateFace(0, 0, null, 'idle');
  root.updateMatrixWorld(true);
  return ctrl;
}

/* ============================================================================
 * 4B-3. SON GOKU (DRAGON BALL SPARKING! ZERO) 369-BONE DBSZ CONTROLLER
 * ============================================================================ */

function setupGokuDBSZRig(THREE, root, normGroup, model, entry) {
  ensureScratch(THREE);
  model.updateMatrixWorld(true);

  let primarySkinned = null;
  const skinnedMeshes = [];
  model.traverse((obj) => {
    if (!obj || !obj.isSkinnedMesh || !obj.skeleton || !Array.isArray(obj.skeleton.bones) || obj.skeleton.bones.length === 0) return;
    skinnedMeshes.push(obj);
    if (!primarySkinned || obj.skeleton.bones.length > primarySkinned.skeleton.bones.length) {
      primarySkinned = obj;
    }
  });
  if (!primarySkinned || !primarySkinned.skeleton) return null;

  const skeleton = primarySkinned.skeleton;
  const bones = skeleton.bones;

  // 1) Exact 369-Joint DBSZ Bone Map (ignores _JIGGLE and _end leaf helpers!)
  const findDBSZ = (re) => {
    for (let i = 0; i < bones.length; i++) {
      const b = bones[i];
      if (!b || !b.name) continue;
      if (/_JIGGLE|_end/i.test(b.name)) continue;
      if (re.test(b.name)) return b;
    }
    return null;
  };

  const bHips       = findDBSZ(/^WAIST_\d+$/i);
  const bSpine      = findDBSZ(/^SPINE1_\d+$/i);
  const bChest      = findDBSZ(/^SPINE2_\d+$/i);
  const bUpperChest = findDBSZ(/^SPINE3_\d+$/i);
  const bNeck       = findDBSZ(/^NECK_\d+$/i);
  const bHead       = findDBSZ(/^HEAD_\d+$/i);
  const bShL        = findDBSZ(/^CLAVICLE_L_\d+$/i);
  const bUpArmL     = findDBSZ(/^SHOULDER_L_\d+$/i);
  const bLoArmL     = findDBSZ(/^ELBOW_L_\d+$/i);
  const bHandL      = findDBSZ(/^WRIST_L_\d+$/i);
  const bShR        = findDBSZ(/^CLAVICLE_R_\d+$/i);
  const bUpArmR     = findDBSZ(/^SHOULDER_R_\d+$/i);
  const bLoArmR     = findDBSZ(/^ELBOW_R_\d+$/i);
  const bHandR      = findDBSZ(/^WRIST_R_\d+$/i);
  const bUpLegL     = findDBSZ(/^THIGH_L_\d+$/i);
  const bLoLegL     = findDBSZ(/^CLANK_L_\d+$/i);
  const bFootL      = findDBSZ(/^TOE1_L_\d+$/i);
  const bToeL       = findDBSZ(/^TOE2_L_\d+$/i);
  const bUpLegR     = findDBSZ(/^THIGH_R_\d+$/i);
  const bLoLegR     = findDBSZ(/^CLANK_R_\d+$/i);
  const bFootR      = findDBSZ(/^TOE1_R_\d+$/i);
  const bToeR       = findDBSZ(/^TOE2_R_\d+$/i);

  // 2) Exact bind-pose height (1.82m) & grounding normalization across skinned vertices
  const targetHeight = (entry && Number.isFinite(entry.targetHeight) && entry.targetHeight > 0.2)
    ? entry.targetHeight
    : 1.82;

  root.updateMatrixWorld(true);
  const rawBox = new THREE.Box3();
  for (let mi = 0; mi < skinnedMeshes.length; mi++) {
    const sm = skinnedMeshes[mi];
    if (!sm.geometry || !sm.geometry.attributes || !sm.geometry.attributes.position) continue;
    const matName = String((sm.material && sm.material.name) || '').toLowerCase();
    if (matName.includes('7_decal')) continue;
    const pos = sm.geometry.attributes.position;
    if (sm.skeleton && typeof sm.skeleton.update === 'function') sm.skeleton.update();
    for (let i = 0; i < pos.count; i++) {
      _sVecA.fromBufferAttribute(pos, i);
      if (typeof sm.applyBoneTransform === 'function') sm.applyBoneTransform(i, _sVecA);
      _sVecA.applyMatrix4(sm.matrixWorld);
      if (Number.isFinite(_sVecA.x) && Number.isFinite(_sVecA.y) && Number.isFinite(_sVecA.z)) {
        rawBox.expandByPoint(_sVecA);
      }
    }
  }

  const rawSpanY = (!rawBox.isEmpty() && Number.isFinite(rawBox.max.y - rawBox.min.y))
    ? (rawBox.max.y - rawBox.min.y)
    : targetHeight;
  const safeSc = (rawSpanY > 1e-4 && rawSpanY < 1e4) ? (targetHeight / rawSpanY) : 1.0;
  normGroup.scale.setScalar(safeSc);
  root.updateMatrixWorld(true);

  let cx = 0, cz = 0;
  if (bHips && typeof bHips.getWorldPosition === 'function') {
    bHips.getWorldPosition(_sVecA);
    cx = finite(_sVecA.x, 0);
    cz = finite(_sVecA.z, 0);
  } else if (!rawBox.isEmpty()) {
    cx = (rawBox.min.x + rawBox.max.x) * 0.5 * safeSc;
    cz = (rawBox.min.z + rawBox.max.z) * 0.5 * safeSc;
  }
  const baseY = (!rawBox.isEmpty() && Number.isFinite(rawBox.min.y)) ? (-rawBox.min.y * safeSc) : 0;
  normGroup.position.set(-cx, baseY, -cz);
  root.updateMatrixWorld(true);

  // Pre-normalized upright character-space mounts for VFX & anime accents
  const headMount = attachNormalizedGLBMount(THREE, 'goku_headMount', bHead, model, [0, 0, 0], [0, 0, 0], [0, targetHeight * 0.86, 0]);
  const chestMount = attachNormalizedGLBMount(THREE, 'goku_chestMount', bChest || bUpperChest, model, [0, 0, 0], [0, 0, 0], [0, targetHeight * 0.68, 0]);
  const leftHandTip = attachNormalizedGLBMount(THREE, 'goku_leftHandTip', bHandL, model, [0.09, 0.0, 0.02], [0, 0, 0], [0.60, 1.32, 0.02]);
  const rightHandTip = attachNormalizedGLBMount(THREE, 'goku_rightHandTip', bHandR, model, [-0.09, 0.0, 0.02], [0, 0, 0], [-0.60, 1.32, 0.02]);

  // 3) Capture parent-world-basis bind frames for core humanoid joints
  const namedBones = {
    hips: bHips, spine: bSpine, chest: bChest, upperChest: bUpperChest,
    neck: bNeck, head: bHead,
    shoulderL: bShL, upperArmL: bUpArmL, lowerArmL: bLoArmL, handL: bHandL,
    shoulderR: bShR, upperArmR: bUpArmR, lowerArmR: bLoArmR, handR: bHandR,
    upperLegL: bUpLegL, lowerLegL: bLoLegL, footL: bFootL, toeL: bToeL,
    upperLegR: bUpLegR, lowerLegR: bLoLegR, footR: bFootR, toeR: bToeR,
  };

  root.updateMatrixWorld(true);
  const rigFrames = Object.create(null);
  const frameKeys = Object.keys(namedBones);
  for (let i = 0; i < frameKeys.length; i++) {
    const k = frameKeys[i];
    const b = namedBones[k];
    if (!b || !b.quaternion) continue;
    const parentBindWorldQ = new THREE.Quaternion();
    if (b.parent && typeof b.parent.getWorldQuaternion === 'function') {
      b.parent.getWorldQuaternion(parentBindWorldQ);
    }
    rigFrames[k] = {
      bone: b,
      bindLocalQ: b.quaternion.clone(),
      bindLocalPos: b.position ? b.position.clone() : new THREE.Vector3(),
      parentBindWorldQ,
      invParentBindWorldQ: parentBindWorldQ.clone().invert(),
    };
  }

  // 4) Collect all 30 DBSZ F_* finger bones: [FORE, MIDDLE, MEDICINAL, LITTLE, THUMB] x 1..3
  const collectGokuFingers = (side) => {
    const names = ['FORE', 'MIDDLE', 'MEDICINAL', 'LITTLE', 'THUMB'];
    const out = [];
    for (let f = 0; f < names.length; f++) {
      const chain = [];
      for (let seg = 1; seg <= 3; seg++) {
        const re = new RegExp(`^F_${names[f]}${seg}_${side}_\\d+$`, 'i');
        const fb = findDBSZ(re);
        if (fb && fb.quaternion) {
          chain.push({ bone: fb, bindLocalQ: fb.quaternion.clone() });
        }
      }
      out.push(chain);
    }
    return out;
  };
  const fingersL = collectGokuFingers('L');
  const fingersR = collectGokuFingers('R');
  calibrateHandAxes(THREE, bHandL, fingersL, 1);
  calibrateHandAxes(THREE, bHandR, fingersR, -1);

  // 5) Collect OBI1..5_L/R belt tails & HAIR_01..26 spiky lock chains (seg >= 1 so scalp stays locked!)
  const obiL = [];
  const obiR = [];
  for (let s = 1; s <= 5; s++) {
    const bOL = findDBSZ(new RegExp(`^OBI${s}_L_\\d+$`, 'i'));
    if (bOL && bOL.quaternion) obiL.push({ bone: bOL, bindLocalQ: bOL.quaternion.clone(), seg: s });
    const bOR = findDBSZ(new RegExp(`^OBI${s}_R_\\d+$`, 'i'));
    if (bOR && bOR.quaternion) obiR.push({ bone: bOR, bindLocalQ: bOR.quaternion.clone(), seg: s });
  }

  const hairBones = [];
  for (let i = 0; i < bones.length; i++) {
    const b = bones[i];
    if (!b || !b.name || !b.quaternion) continue;
    if (/_JIGGLE|_end/i.test(b.name)) continue;
    const m = /^HAIR_(\d+)_(\d+)_\d+$/i.exec(b.name);
    if (!m) continue;
    const lockId = parseInt(m[1], 10);
    const segId = parseInt(m[2], 10);
    if (!Number.isFinite(lockId) || !Number.isFinite(segId) || segId < 1) continue;
    hairBones.push({
      bone: b,
      bindLocalQ: b.quaternion.clone(),
      lockId,
      seg: segId,
      phase: lockId * 0.73 + segId * 0.41,
    });
  }

  // Measure real normalized limb dimensions from Goku's horizontal 0.0-deg T-pose
  const getWPos = (b, fallback) => {
    const out = new THREE.Vector3(fallback[0], fallback[1], fallback[2]);
    if (b && typeof b.getWorldPosition === 'function') b.getWorldPosition(out);
    return out;
  };
  const pHips  = getWPos(bHips,   [0, 0.95, 0]);
  const pUpArm = getWPos(bUpArmL, [0.18, 1.35, 0]);
  const pHand  = getWPos(bHandL,  [0.61, 1.35, 0]);
  const pThigh = getWPos(bUpLegL, [0.09, 0.93, 0]);
  const pShin  = getWPos(bLoLegL, [0.10, 0.54, 0]);
  const pFoot  = getWPos(bFootL,  [0.10, 0.10, 0]);

  const thighLen = clamp(pThigh.distanceTo(pShin), 0.25, 0.55);
  const shinLen = clamp(pShin.distanceTo(pFoot), 0.28, 0.60);
  const ankleHeight = clamp(pFoot.y, 0.05, 0.14);
  const hipWidth = clamp(Math.abs(pThigh.x), 0.07, 0.15);
  const bindArmSlopeDown = Math.atan2(
    Math.max(0, pUpArm.y - pHand.y),
    Math.max(0.05, Math.abs(pHand.x - pUpArm.x))
  );
  // Drop horizontal 0.0-deg T-pose arms smoothly by ~1.08 rad into a relaxed martial-arts stance!
  const armRestDropZ = clamp(1.08 - bindArmSlopeDown, 0.92, 1.18);
  const bindLegOutAngle = clamp(
    Math.atan2(Math.max(0, Math.abs(pFoot.x) - Math.abs(pThigh.x)), Math.max(0.3, pThigh.y - pFoot.y)),
    0, 0.12
  );

  let hipsYScale = safeSc;
  if (bHips && bHips.parent && typeof bHips.parent.getWorldScale === 'function') {
    bHips.parent.getWorldScale(_sVecA);
    if (Number.isFinite(_sVecA.y) && Math.abs(_sVecA.y) > 1e-4) hipsYScale = Math.abs(_sVecA.y);
  }

  const hb = {};
  for (let i = 0; i < GLB_BONE_KEYS.length; i++) hb[GLB_BONE_KEYS[i]] = null;
  hb.hips = bHips; hb.spine = bSpine; hb.chest = bChest; hb.upperChest = bUpperChest;
  hb.neck = bNeck; hb.head = bHead;
  hb.leftShoulder = bShL; hb.leftUpperArm = bUpArmL; hb.leftLowerArm = bLoArmL; hb.leftHand = bHandL;
  hb.rightShoulder = bShR; hb.rightUpperArm = bUpArmR; hb.rightLowerArm = bLoArmR; hb.rightHand = bHandR;
  hb.leftUpperLeg = bUpLegL; hb.leftLowerLeg = bLoLegL; hb.leftFoot = bFootL;
  hb.rightUpperLeg = bUpLegR; hb.rightLowerLeg = bLoLegR; hb.rightFoot = bFootR;

  const poseState = {};
  const poseVel = {};
  for (let i = 0; i < AUTO_RIG_CHANNELS.length; i++) {
    const ch = AUTO_RIG_CHANNELS[i];
    poseState[ch] = 0;
    poseVel[ch] = 0;
  }
  poseState.rArmZ = armRestDropZ + 0.05;
  poseState.lArmZ = -(armRestDropZ + 0.05);
  poseState.rElX = -0.44;
  poseState.lElX = -0.38;
  poseState.rLegZ = -0.058 + bindLegOutAngle * 0.5;
  poseState.lLegZ = 0.058 - bindLegOutAngle * 0.5;
  poseState.rFist = 0.48;
  poseState.lFist = 0.48;

  const handStateL = createSmoothHandState('goku', 'relax', poseState.lFist);
  const handStateR = createSmoothHandState('goku', 'relax', poseState.rFist);

  const armBasis = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), HALF_PI - bindArmSlopeDown);
  const armBasisInv = armBasis.clone().invert();

  const ctrl = {
    isGoku: true,
    rigType: 'gokuDBSZ',
    modelId: (entry && entry.id) || 'goku-glb',
    combatStyle: (entry && entry.combatStyle) || 'brawler',
    punchStyle: 'goku_martial',
    skeleton,
    bones,
    skinnedMeshes,
    hb,
    boneMap: namedBones,
    rigFrames,
    fingersL,
    fingersR,
    handStateL,
    handStateR,
    obiL,
    obiR,
    hairBones,
    headMount,
    chestMount,
    leftHandTip,
    rightHandTip,
    hipsRestY: pHips.y,
    hipsYScale,
    thighLen,
    shinLen,
    ankleHeight,
    backDepth: 0.17,
    hasWideSleeves: false,
    hipWidth,
    legOutComp: bindLegOutAngle * 0.5,
    armRestDropZ,
    armBasis,
    armBasisInv,
    targetHeight,
    safeSc,
    baseY,
    profile: (entry && entry.skillProfile) || 'goku',
    poseState,
    poseVel,
    gait: createHeroGait(),
    crawlPh: 0,
    jumpSide: 1,
    jumpAge: 0,
    fallSpeed: 0,
    impact: 0,
    floorOffset: 0,
    floorDeltaHist: new Float32Array(60),
    floorDeltaIdx: 0,
    maxFloorDelta: 0,
    prevSpeed: 0,
    prevGrounded: true,
    landSquatT: 0,
    launchPitch: 0,
    brakeSettle: 0,
    turnBank: 0,
    turnRateCur: 0,
    locoVel: { bank: 0, launch: 0, brake: 0, floor: 0 },
    dashPeak: 0,
    dashElapsed: 0,
    prevDashRem: 0,
    dashSide: 1,
    dashPoseActive: false,
    walkBlend: 0,
    runBlend: 0,
    sprintBlend: 0,
    hipShiftX: 0,
    punchSnapT: 0,
    activePosture: 'idle',
    handSignR: 'relax',
    handSignL: 'relax',
    strikeKind: null,
    isKickHit: false,
    blackFlashWindow: false,
    gokuMode: null,
    kiIntensity: 0,
    windEnergy: 0,
    obiPhase: 0,
    hairPhase: 0,
  };

  function applyDelta(key, rx, ry, rz, useArmBasisSide = 0) {
    const f = rigFrames[key];
    if (!f || !f.bone || !f.bone.quaternion) return;
    _sEuler.set(finite(rx, 0), finite(ry, 0), finite(rz, 0), 'YXZ');
    _sQuatA.setFromEuler(_sEuler);
    if (useArmBasisSide === -1) {
      _sQuatD.copy(armBasisInv).multiply(_sQuatA).multiply(armBasis);
      _sQuatA.copy(_sQuatD);
    } else if (useArmBasisSide === 1) {
      _sQuatD.copy(armBasis).multiply(_sQuatA).multiply(armBasisInv);
      _sQuatA.copy(_sQuatD);
    }
    _sQuatB.copy(f.invParentBindWorldQ).multiply(_sQuatA).multiply(f.parentBindWorldQ);
    _sQuatC.copy(_sQuatB).multiply(f.bindLocalQ);
    if (
      Number.isFinite(_sQuatC.x) && Number.isFinite(_sQuatC.y) &&
      Number.isFinite(_sQuatC.z) && Number.isFinite(_sQuatC.w)
    ) {
      f.bone.quaternion.copy(_sQuatC);
    }
  }

  function applyHandGesture(signL, signR, fistL, fistR, dt = 0, t = 0) {
    if (HAND_GESTURE_SET.has(signL)) ctrl.handSignL = signL;
    if (HAND_GESTURE_SET.has(signR)) ctrl.handSignR = signR;
    if (Number.isFinite(fistL)) poseState.lFist = clamp(fistL, 0, 1);
    if (Number.isFinite(fistR)) poseState.rFist = clamp(fistR, 0, 1);
    stepSmoothHandState(handStateL, poseState.lFist, ctrl.handSignL, dt, t);
    stepSmoothHandState(handStateR, poseState.rFist, ctrl.handSignR, dt, t);
    applySmoothHandPose(fingersL, handStateL);
    applySmoothHandPose(fingersR, handStateR);
  }

  // Zero-GC silky wind/sprint/Ki-charge secondary physics for OBI1..5_L/R belt tails & HAIR_01..26 spiky locks!
  function updateSecondaryPhysics(dt, t, P, previewPoseName) {
    const safeDt = (Number.isFinite(dt) && dt > 0) ? Math.min(dt, 0.05) : 0;
    const p = P || {};
    const speed = previewPoseName ? 0 : Math.max(0, finite(p.speed, 0));
    const flying = !previewPoseName && (!!p.flying || !!p.gliding);
    const dashing = !previewPoseName && finite(p.dash, 0) > 0;
    const skillActive = !previewPoseName && !!(p.heroSkill && finite(p.heroSkillT, 0) > 0);
    const mode = ctrl.gokuMode;

    const tgtWind = clamp(speed / 10.5 + (dashing ? 0.95 : 0) + (flying ? 0.65 : 0), 0, 1.45);
    const tgtKi = clamp(
      (mode === 'ssj' ? 1.0 : (mode === 'kaioken' ? 0.90 : 0.0)) +
      (skillActive ? 0.85 : 0.0) +
      (flying ? 0.35 : 0.0) +
      (previewPoseName === 'ready' ? 0.25 : 0.0),
      0, 1.35
    );
    ctrl.windEnergy = damp(ctrl.windEnergy, tgtWind, 9.0, safeDt);
    ctrl.kiIntensity = damp(ctrl.kiIntensity, tgtKi, 8.5, safeDt);

    const wE = ctrl.windEnergy;
    const kE = ctrl.kiIntensity;
    const obiFreq = 3.2 + wE * 5.8 + kE * 7.4;
    // Keep the phase continuous when speed or aura intensity changes mid-cycle.
    ctrl.obiPhase += safeDt * obiFreq;

    const driveObiChain = (chain, sideSign) => {
      for (let i = 0; i < chain.length; i++) {
        const item = chain[i];
        const depth = (i + 1) / Math.max(1, chain.length);
        const ph = ctrl.obiPhase - i * 0.72 + (sideSign > 0 ? 0.0 : 1.35);
        // Lift/billow outward along local -X (forward/out away from thighs) & flutter laterally on Z
        const baseOut = -(0.04 + wE * 0.14 + kE * 0.16) * depth;
        const flutterX = Math.sin(ph) * (0.045 + wE * 0.095 + kE * 0.11) * depth;
        const flutterZ = Math.cos(ph * 0.86) * (0.035 + wE * 0.075 + kE * 0.09) * depth + sideSign * (0.04 + kE * 0.08) * depth;
        _sEuler.set(clamp(baseOut + flutterX, -0.52, 0.38), 0, clamp(flutterZ, -0.42, 0.42), 'XYZ');
        _sQuatA.setFromEuler(_sEuler);
        _sQuatC.copy(item.bindLocalQ).multiply(_sQuatA);
        if (Number.isFinite(_sQuatC.x) && Number.isFinite(_sQuatC.w)) {
          item.bone.quaternion.copy(_sQuatC);
        }
      }
    };
    driveObiChain(obiL, 1);
    driveObiChain(obiR, -1);

    // Spiky Saiyan hair secondary flutter on HAIR_01..26 (seg >= 1 only, keeping scalp base locked!)
    const hairFreq = 4.6 + wE * 6.5 + kE * 11.5;
    ctrl.hairPhase += safeDt * hairFreq;
    const hairAmp = 0.012 + wE * 0.032 + kE * 0.048;
    for (let i = 0; i < hairBones.length; i++) {
      const hbItem = hairBones[i];
      const segW = Math.min(1.0, hbItem.seg * 0.28);
      const ph = ctrl.hairPhase + hbItem.phase;
      const rx = (Math.sin(ph) * hairAmp + kE * 0.022) * segW;
      const rz = Math.cos(ph * 1.18) * hairAmp * 0.85 * segW;
      _sEuler.set(clamp(rx, -0.18, 0.18), 0, clamp(rz, -0.16, 0.16), 'XYZ');
      _sQuatA.setFromEuler(_sEuler);
      _sQuatC.copy(hbItem.bindLocalQ).multiply(_sQuatA);
      if (Number.isFinite(_sQuatC.x) && Number.isFinite(_sQuatC.w)) {
        hbItem.bone.quaternion.copy(_sQuatC);
      }
    }
  }

  function applyPoseDirect() {
    const s = poseState;
    const fHips = rigFrames.hips;
    if (fHips && fHips.bone && fHips.bone.position) {
      const invHipsSc = 1 / Math.max(0.05, hipsYScale);
      _sVecA.set(finite(s.hipX, 0) * invHipsSc, finite(s.hipY, 0) * invHipsSc, 0).applyQuaternion(fHips.invParentBindWorldQ);
      fHips.bone.position.copy(fHips.bindLocalPos).add(_sVecA);
    }

    applyDelta('hips',       s.hipRx, s.hipRy, s.hipRz);
    applyDelta('spine',      s.spRx,  s.spRy,  s.spRz);
    applyDelta('chest',      s.chRx * 0.52, s.chRy * 0.52, s.chRz * 0.52);
    applyDelta('upperChest', s.chRx * 0.48, s.chRy * 0.48, s.chRz * 0.48);
    applyDelta('neck',       s.nkRx,  s.nkRy,  s.nkRz);
    applyDelta('head',       s.hdRx,  s.hdRy,  s.hdRz);

    applyDelta('shoulderR',  0,       s.rShY,  s.rShZ);
    applyDelta('shoulderL',  0,       s.lShY,  s.lShZ);
    applyDelta('upperArmR',  s.rArmX, s.rArmY, s.rArmZ);
    applyDelta('lowerArmR',  s.rElX,  s.rElY,  s.rElZ,   -1);
    applyDelta('handR',      s.rHandX, s.rHandY, s.rHandZ, -1);
    applyDelta('upperArmL',  s.lArmX, s.lArmY, s.lArmZ);
    applyDelta('lowerArmL',  s.lElX,  s.lElY,  s.lElZ,    1);
    applyDelta('handL',      s.lHandX, s.lHandY, s.lHandZ, 1);

    applyDelta('upperLegR',  s.rLegX, s.rLegY, s.rLegZ);
    applyDelta('lowerLegR',  Math.max(0, finite(s.rKnee, 0)), 0, 0);
    applyDelta('footR',      s.rFoot, 0, 0);
    applyDelta('toeR',       s.rToe,  0, 0);

    applyDelta('upperLegL',  s.lLegX, s.lLegY, s.lLegZ);
    applyDelta('lowerLegL',  Math.max(0, finite(s.lKnee, 0)), 0, 0);
    applyDelta('footL',      s.lFoot, 0, 0);
    applyDelta('toeL',       s.lToe,  0, 0);

    applySmoothHandPose(fingersR, handStateR);
    applySmoothHandPose(fingersL, handStateL);
  }

  function stepGoku(dt, t, P, previewPoseName) {
    const smoothTime = sampleAutoRigTargetPose(ctrl, P, t, previewPoseName, dt);
    ctrl.activePosture = AUTO_RIG_META.activePosture;
    ctrl.handSignR = AUTO_RIG_META.handSignR;
    ctrl.handSignL = AUTO_RIG_META.handSignL;
    if (P && typeof P.handSignR === 'string' && HAND_GESTURE_SET.has(P.handSignR)) {
      ctrl.handSignR = P.handSignR;
    }
    if (P && typeof P.handSignL === 'string' && HAND_GESTURE_SET.has(P.handSignL)) {
      ctrl.handSignL = P.handSignL;
    }
    if (P && Number.isFinite(P.rFist)) AUTO_RIG_TARGET.rFist = clamp(P.rFist, 0, 1);
    if (P && Number.isFinite(P.lFist)) AUTO_RIG_TARGET.lFist = clamp(P.lFist, 0, 1);
    ctrl.strikeKind = AUTO_RIG_META.strikeKind;
    ctrl.isKickHit = AUTO_RIG_META.isKickHit;
    ctrl.blackFlashWindow = AUTO_RIG_META.blackFlashWindow;
    ctrl.dashPoseActive = AUTO_RIG_META.dashPoseActive;
    ctrl.punchSnapT = AUTO_RIG_META.punchSnapT;
    ctrl.walkBlend = finite(ctrl.gait.walkBlend, 0);
    ctrl.runBlend = finite(ctrl.gait.runBlend, 0);
    ctrl.sprintBlend = finite(ctrl.gait.sprintBlend, 0);
    const isSpinKickActive = AUTO_RIG_META.strikeKind === 'bf_spin_kick';
    if (!isSpinKickActive && Math.abs(AUTO_RIG_TARGET.hipRy - poseState.hipRy) > Math.PI) {
      const kWrap = Math.round((poseState.hipRy - AUTO_RIG_TARGET.hipRy) / TAU);
      if (kWrap !== 0) poseState.hipRy -= kWrap * TAU;
    } else if (isSpinKickActive && AUTO_RIG_TARGET.hipRy < 0.6 && poseState.hipRy > Math.PI) {
      const kWrap = Math.round((poseState.hipRy - AUTO_RIG_TARGET.hipRy) / TAU);
      if (kWrap !== 0) poseState.hipRy -= kWrap * TAU;
    }
    const baseSt = finite(smoothTime, 0.06);
    const safeDt = (Number.isFinite(dt) && dt > 0) ? dt : 0;
    const subSteps = safeDt > 0.017 ? Math.min(4, Math.ceil(safeDt / 0.016)) : 1;
    const subDt = subSteps > 1 ? (safeDt / subSteps) : safeDt;
    for (let i = 0; i < AUTO_RIG_CHANNELS.length; i++) {
      const ch = AUTO_RIG_CHANNELS[i];
      const chSt = Math.max(0.020, baseSt * AUTO_RIG_CHANNEL_GROUP_MUL[i]);
      const tgt = AUTO_RIG_TARGET[ch];
      let cur = poseState[ch];
      for (let k = 0; k < subSteps; k++) {
        cur = springDamp(cur, tgt, poseVel, ch, chSt, subDt);
      }
      poseState[ch] = cur;
    }
    ctrl.hipShiftX = finite(poseState.hipX, 0);
    const safeT = finite(t, 0);
    stepSmoothHandState(handStateR, poseState.rFist, ctrl.handSignR, safeDt, safeT);
    stepSmoothHandState(handStateL, poseState.lFist, ctrl.handSignL, safeDt, safeT);
    applyPoseDirect();
    updateSecondaryPhysics(dt, t, P, previewPoseName);
  }

  // Zero-GC 4-bone local sole grounding walk (TOE2 -> TOE1 -> CLANK -> THIGH -> WAIST; ZERO updateMatrixWorld!)
  const hipsStopParent = bHips ? bHips.parent : null;
  const hipsParentToMotionMat = new THREE.Matrix4();
  if (hipsStopParent && hipsStopParent.matrixWorld) {
    const mg = normGroup && normGroup.parent;
    if (mg && mg.matrixWorld) {
      hipsParentToMotionMat.copy(mg.matrixWorld).invert().multiply(hipsStopParent.matrixWorld);
    } else {
      hipsParentToMotionMat.copy(hipsStopParent.matrixWorld);
    }
  }
  const makeLocalSolePoint = (bone, dz, targetY) => {
    if (!bone || typeof bone.getWorldPosition !== 'function') return null;
    const p = new THREE.Vector3();
    bone.getWorldPosition(p);
    p.y = targetY;
    p.z += dz;
    bone.worldToLocal(p);
    return p;
  };
  const soleHeelL = makeLocalSolePoint(bFootL, -0.055, 0);
  const soleHeelR = makeLocalSolePoint(bFootR, -0.055, 0);
  const soleTipL = makeLocalSolePoint(bToeL, 0.105, 0);
  const soleTipR = makeLocalSolePoint(bToeR, 0.105, 0);

  function walkSoleToMotion(bone, lx, ly, lz, outVec) {
    outVec.set(lx, ly, lz);
    for (let b = bone; b && b !== hipsStopParent; b = b.parent) {
      outVec.multiply(b.scale).applyQuaternion(b.quaternion).add(b.position);
    }
    outVec.applyMatrix4(hipsParentToMotionMat);
    return outVec;
  }

  function computeGokuSoleMinY(bankZ) {
    const bRad = finite(bankZ, 0);
    const s = Math.sin(bRad);
    const c = Math.cos(bRad);
    let minY = Infinity;
    const checkFoot = (fBone, tBone, heelLoc, tipLoc) => {
      if (fBone) {
        walkSoleToMotion(fBone, 0, 0, 0, _sVecA);
        const yAnkle = _sVecA.y * c + _sVecA.x * s - ankleHeight;
        if (Number.isFinite(yAnkle) && yAnkle < minY) minY = yAnkle;
        if (heelLoc) {
          walkSoleToMotion(fBone, heelLoc.x, heelLoc.y, heelLoc.z, _sVecA);
          const yHeel = _sVecA.y * c + _sVecA.x * s;
          if (Number.isFinite(yHeel) && yHeel < minY) minY = yHeel;
        }
      }
      if (tBone) {
        walkSoleToMotion(tBone, 0, 0, 0, _sVecB);
        const yToe = _sVecB.y * c + _sVecB.x * s - 0.032;
        if (Number.isFinite(yToe) && yToe < minY) minY = yToe;
        if (tipLoc) {
          walkSoleToMotion(tBone, tipLoc.x, tipLoc.y, tipLoc.z, _sVecB);
          const yTip = _sVecB.y * c + _sVecB.x * s;
          if (Number.isFinite(yTip) && yTip < minY) minY = yTip;
        }
      }
    };
    checkFoot(bFootL, bToeL, soleHeelL, soleTipL);
    checkFoot(bFootR, bToeR, soleHeelR, soleTipR);
    return Number.isFinite(minY) ? minY : 0;
  }

  ctrl.applyPoseDirect = applyPoseDirect;
  ctrl.applyHandGesture = applyHandGesture;
  ctrl.updateSecondaryPhysics = updateSecondaryPhysics;
  ctrl.step = stepGoku;
  ctrl.computeSoleMinY = computeGokuSoleMinY;

  // Apply dropped martial-arts stance immediately on frame 0 (ZERO stiff horizontal T-pose!)
  applyPoseDirect();
  updateSecondaryPhysics(0, 0, null, 'idle');
  root.updateMatrixWorld(true);
  return ctrl;
}

/* ============================================================================
 * 4C. YONKO SHANKS BOUNTY RUSH 61-BONE + 31-CLIP CONTROLLER
 * ============================================================================ */

function resolveGltfMeshName(gltf, meshObj) {
  if (!meshObj) return '';
  if (gltf && gltf.parser && gltf.parser.associations && gltf.parser.json && Array.isArray(gltf.parser.json.meshes)) {
    const assoc = gltf.parser.associations.get(meshObj);
    if (assoc && assoc.meshes !== undefined) {
      const mDef = gltf.parser.json.meshes[assoc.meshes];
      if (mDef && mDef.name) return String(mDef.name);
    }
  }
  return String(meshObj.name || '');
}

/**
 * Configure Shanks Bounty Rush 61-bone rig:
 *  - Clean non-overlapping face (faceNormal / faceAttack / faceDamage),
 *    hand (r_hand_close / r_hand_open), and Gryphon weapon (weapon_01 + weapon_02, hide weapon_03)
 *  - Full 31-clip THREE.AnimationMixer state machine with silky 0.14s crossfades & root-motion lock
 *  - Pinpoint Gryphon blade tip tracker anchored to RHand_Weapon_044
 */
function setupShanksRig(THREE, gltf, model, hb) {
  const parts = {
    faceNormal: null,
    faceAttack: null,
    faceDamage: null,
    handClose: null,
    handOpen: null,
    weapon01: null,
    weapon02: null,
    weapon03: null,
  };

  model.traverse((o) => {
    if (!o || !o.isMesh) return;
    const gName = resolveGltfMeshName(gltf, o).toLowerCase();
    const nName = String(o.name || '').toLowerCase();
    const combined = `${gName} ${nName}`;

    if (combined.includes('face_normal') || nName === 'object_11') parts.faceNormal = o;
    else if (combined.includes('face_attack') || nName === 'object_8') parts.faceAttack = o;
    else if (combined.includes('face_damage') || nName === 'object_9') parts.faceDamage = o;
    else if (combined.includes('r_hand_close') || nName === 'object_14') parts.handClose = o;
    else if (combined.includes('r_hand_open') || nName === 'object_15') parts.handOpen = o;
    else if (combined.includes('weapon_01') || nName === 'object_16') parts.weapon01 = o;
    else if (combined.includes('weapon_02') || nName === 'object_17') parts.weapon02 = o;
    else if (combined.includes('weapon_03') || nName === 'object_18') parts.weapon03 = o;
  });

  // Ensure exact bone mappings on Shanks's 61-bone Bounty Rush skeleton
  const findBone = (name) => model.getObjectByName(name) || null;
  const bPelvis = findBone('Body_Pelvis_05');
  const bBelly = findBone('Body_Belly_06');
  const bChest = findBone('Body_Chest_07');
  const bNeck = findBone('Head_Neck_027');
  const bHead = findBone('Head_Face_028');
  const bLArmUp = findBone('LArm_Upper_034');
  const bLArmLo = findBone('LArm_Fore_035');
  const bLHand = findBone('LHand_Palm_037');
  const bRArmUp = findBone('RArm_Upper_040');
  const bRArmLo = findBone('RArm_Fore_041');
  const bRHand = findBone('RHand_Palm_043');
  const bWeapon = findBone('RHand_Weapon_044');
  const bLLegUp = findBone('LLeg_Thigh_046');
  const bLLegLo = findBone('LLeg_Calf_047');
  const bRLegUp = findBone('RLeg_Thigh_050');
  const bRLegLo = findBone('RLeg_Calf_051');
  const bLFoot = findBone('LFoot_Heel_048');
  const bRFoot = findBone('RFoot_Heel_052');
  if (bLFoot) hb.leftFoot = bLFoot;
  if (bRFoot) hb.rightFoot = bRFoot;
  const bWorldJoint = findBone('world_joint_04');

  // Yonko Coat master hinge + chain bones & scabbard/weapon bones for coherent draping & billowing
  const bCortTop = findBone('Cort_Top_09');
  const bCCort1 = findBone('C_Cort01_010');
  const bCCort2 = findBone('C_Cort02_011');
  const bCCort3 = findBone('C_Cort03_012');
  const bFCort1 = findBone('F_Cort01_014');
  const bFCort2 = findBone('F_Cort02_015');
  const bFCort3 = findBone('F_Cort03_016');
  const bFCortSup = findBone('F_Cort01_sup_018');
  const bLCort1 = findBone('L_Cort01_019');
  const bLCort2 = findBone('L_Cort02_020');
  const bLCort3 = findBone('L_Cort03_021');
  const bRCort1 = findBone('R_Cort01_023');
  const bRCort2 = findBone('R_Cort02_024');
  const bRCort3 = findBone('R_Cort03_025');
  const bSheath = findBone('sword_sheath_joint_054');

  if (bPelvis) hb.hips = bPelvis;
  if (bBelly) hb.spine = bBelly;
  if (bChest) hb.chest = bChest;
  if (bNeck) hb.neck = bNeck;
  if (bHead) hb.head = bHead;
  if (bLArmUp) hb.leftUpperArm = bLArmUp;
  if (bLArmLo) hb.leftLowerArm = bLArmLo;
  if (bLHand) hb.leftHand = bLHand;
  if (bRArmUp) hb.rightUpperArm = bRArmUp;
  if (bRArmLo) hb.rightLowerArm = bRArmLo;
  if (bRHand) hb.rightHand = bRHand;
  if (bLLegUp) hb.leftUpperLeg = bLLegUp;
  if (bLLegLo) hb.leftLowerLeg = bLLegLo;
  if (bRLegUp) hb.rightUpperLeg = bRLegUp;
  if (bRLegLo) hb.rightLowerLeg = bRLegLo;

  const shanksBoneRefs = {
    worldJoint: bWorldJoint,
    pelvis: bPelvis,
    belly: bBelly,
    chest: bChest,
    neck: bNeck,
    head: bHead,
    lArmUp: bLArmUp,
    lArmLo: bLArmLo,
    lHand: bLHand,
    rArmUp: bRArmUp,
    rArmLo: bRArmLo,
    rHand: bRHand,
    rWeapon: bWeapon,
    sheath: bSheath,
    lLegUp: bLLegUp,
    lLegLo: bLLegLo,
    rLegUp: bRLegUp,
    rLegLo: bRLegLo,
    lFoot: bLFoot, rFoot: bRFoot,
    cortTop: bCortTop,
    cCort1: bCCort1, cCort2: bCCort2, cCort3: bCCort3,
    fCort1: bFCort1, fCort2: bFCort2, fCort3: bFCort3, fCortSup: bFCortSup,
    lCort1: bLCort1, lCort2: bLCort2, lCort3: bLCort3,
    rCort1: bRCort1, rCort2: bRCort2, rCort3: bRCort3,
  };
  const shanksBoneKeys = Object.keys(shanksBoneRefs);
  const restFrames = Object.create(null);
  let restCaptured = false;
  let restRootObj = null;
  let pelvisYScale = 1.0;
  const postureBasis = new THREE.Quaternion();
  const idleChestCharQInv = new THREE.Quaternion();
  const idleHeadCharQInv = new THREE.Quaternion();
  // Private zero-GC scratch quaternions for character-space additive run/sprint lean & coat billowing
  const _shQRoot = new THREE.Quaternion();
  const _shQRootInv = new THREE.Quaternion();
  const _shQPar = new THREE.Quaternion();
  const _shQParInv = new THREE.Quaternion();
  const _shQRel = new THREE.Quaternion();

  function setFace(mode) {
    if (parts.faceNormal) parts.faceNormal.visible = (mode === 'normal');
    if (parts.faceAttack) parts.faceAttack.visible = (mode === 'attack');
    if (parts.faceDamage) parts.faceDamage.visible = (mode === 'damage');
  }

  function setHand(openHand) {
    const isOpen = !!openHand;
    if (parts.handClose) parts.handClose.visible = !isOpen;
    if (parts.handOpen) parts.handOpen.visible = isOpen;
  }

  let weaponHiddenForProp = false;

  function setWeaponHiddenForProp(hidden) {
    weaponHiddenForProp = !!hidden;
    syncWeapons();
  }

  function syncWeapons() {
    const showBlade = !weaponHiddenForProp;
    if (parts.weapon01) parts.weapon01.visible = showBlade;
    if (parts.weapon02) parts.weapon02.visible = showBlade;
    if (parts.weapon03) parts.weapon03.visible = false;
  }

  // Apply clean non-overlapping visibility BEFORE bounding box & rendering
  setFace('normal');
  setHand(false);
  syncWeapons();

  // Build full 31-clip AnimationMixer indexed by exact Bounty Rush clip names
  const allClips = Array.isArray(gltf && gltf.animations) ? gltf.animations : [];
  const mixer = (allClips.length > 0 && typeof THREE.AnimationMixer === 'function')
    ? new THREE.AnimationMixer(model)
    : null;
  const actionsByName = Object.create(null);
  const clipByName = Object.create(null);

  if (mixer) {
    for (let i = 0; i < allClips.length; i++) {
      const c = allClips[i];
      if (!c || !c.name) continue;
      // Physics already supplies the jump arc. Remove the second, baked
      // translation from the pelvis, preserving tuck, coat and sword rotations.
      if (/hand01_jump(_lp|_end)?$/.test(c.name)) {
        const track = c.tracks.find(tr => tr.name === 'Body_Pelvis_05.position');
        if (track) {
          const land = c.name.endsWith('_end');
          for (let j = 0; j < track.times.length; j++) {
            const k = 3 * j;
            track.values[k + 2] *= 0.12;
            track.values[k + 1] = land ? Math.min(1.065, track.values[k + 1])
              : 1.04 + 0.10 * (track.values[k + 1] - 1.04);
          }
        }
      }
      clipByName[c.name] = c;
      actionsByName[c.name] = mixer.clipAction(c);
    }
  }

  let activeName = null;
  let activeAction = null;
  const gait = createHeroGait();
  const fadeActions = [];
  const fadeWeights = [];
  let fadeAge = 0, fadeDuration = 0;
  let prevWasAir = false;
  let landHoldT = 0;
  let prevAtk = 0;
  let prevCombo = -1;
  let prevSkillKey = '';

  // Silky blended procedural layer state (ZERO per-frame GC)
  let mixerBlend = 1.0;
  let walkStabW = 0.0;
  let crawlPhAcc = 0.0;
  let lastSpinePitch = 0.0;
  let lastTotalTorsoLean = 0.0;
  let lastHeadCounterPitch = 0.0;
  let runClipTs = 1.18;
  let walkClipTs = 0.72;
  let locoOverlayW = 0.0;
  let locoAddSpine = 0.0;
  let locoAddHead = 0.0;
  let locoCoatBillow = 0.0;
  let locoTurnBank = 0.0;
  let locoTurnLook = 0.0;
  let holdPoseBlend = 0.0;
  const blendVel = {
    mixer: 0, walkStab: 0, runTs: 0, walkTs: 0,
    locoW: 0, addSpine: 0, addHead: 0, coatBillow: 0, turnBank: 0, turnLook: 0, holdW: 0,
  };

  const SHANKS_PROC_CH = [
    'pelvisY', 'pelvisRx', 'pelvisRy', 'pelvisRz',
    'bellyRx', 'bellyRy', 'bellyRz',
    'chestRx', 'chestRy', 'chestRz',
    'neckRx', 'neckRy', 'neckRz',
    'lArmX', 'lArmY', 'lArmZ', 'lElX',
    'rArmX', 'rArmY', 'rArmZ', 'rElX', 'rElY',
    'rWepX', 'rWepY', 'rWepZ',
    'sheathX', 'sheathY', 'sheathZ',
    'lLegX', 'lLegZ', 'lKnee',
    'rLegX', 'rLegZ', 'rKnee',
    'coatRootX', 'coatBack1', 'coatBack2', 'coatBack3',
    'coatFront1', 'coatFront2', 'coatFront3',
    'coatSideL', 'coatSideR', 'coatSideLift', 'coatSway',
  ];
  const procTarget = Object.create(null);
  const procState = Object.create(null);
  const procVel = Object.create(null);
  for (let i = 0; i < SHANKS_PROC_CH.length; i++) {
    const k = SHANKS_PROC_CH[i];
    procTarget[k] = 0;
    procState[k] = 0;
    procVel[k] = 0;
  }

  function lockRootMotion() {
    // OPBR clips bake forward Z root motion onto world_joint_04 (up to +11.3m in combo_c!).
    // Keeping world_joint_04 locked at origin keeps Shanks pinned to P.pos & the preview pedestal!
    if (bWorldJoint && bWorldJoint.position) {
      bWorldJoint.position.set(0, 0, 0);
    }
  }

  function resolveAction(preferredName, fallbackName = 'pl_shanks_hand01_idle_a') {
    if (actionsByName[preferredName]) return preferredName;
    if (actionsByName[fallbackName]) return fallbackName;
    return allClips[0] ? allClips[0].name : null;
  }

  function playClip(preferredName, { fade = 0.14, loop = true, timeScale = 1.0, restart = false } = {}) {
    if (!mixer) return;
    const name = resolveAction(preferredName);
    if (!name) return;
    const next = actionsByName[name];
    if (!next) return;

    next.setLoop(loop ? THREE.LoopRepeat : THREE.LoopOnce, loop ? Infinity : 1);
    next.clampWhenFinished = !loop;
    next.timeScale = finite(timeScale, 1.0);

    if (activeAction === next && !restart) {
      if (!next.isRunning()) next.play();
      return;
    }

    // A third clip can interrupt a fade (e.g. run -> jump -> slash).
    // Keep every outgoing weight and blend from that exact mixture. Warping
    // the short jump to the duration of the idle clip causes a visible hitch.
    const from = activeAction && next.isScheduled() ? next.getEffectiveWeight() : 0;
    if (!next.isScheduled() || restart) next.reset();
    next.enabled = true;
    next.setEffectiveWeight(activeAction ? from : 1);
    next.play();
    if (!fadeActions.includes(next)) fadeActions.push(next);
    fadeAge = 0;
    fadeDuration = Math.max(0.02, finite(fade, 0.14));
    for (let i = 0; i < fadeActions.length; i++) {
      fadeWeights[i] = fadeActions[i].getEffectiveWeight();
    }
    activeName = name;
    activeAction = next;
  }

  function stepMixer(dt) {
    if (!mixer) return;
    // Three skips unchanged tracks. Restore the sampled pose before evaluating
    // so an additive layer never feeds back into a stationary keyframe.
    if (restCaptured) {
      for (const key of shanksBoneKeys) {
        const f = restFrames[key];
        if (!f) continue;
        f.bone.quaternion.copy(f.clipQ);
        f.bone.position.copy(f.clipPos);
      }
    }
    fadeAge += dt;
    const u = smoothstep(0, fadeDuration, fadeAge);
    for (let i = fadeActions.length - 1; i >= 0; i--) {
      const a = fadeActions[i];
      a.setEffectiveWeight(lerp(fadeWeights[i], a === activeAction ? 1 : 0, u));
      if (u >= 1 && a !== activeAction) {
        a.stop();
        fadeActions.splice(i, 1);
        fadeWeights.splice(i, 1);
      }
    }
    mixer.update(dt);
    lockRootMotion();
    if (restCaptured) {
      for (const key of shanksBoneKeys) {
        const f = restFrames[key];
        if (!f) continue;
        f.clipQ.copy(f.bone.quaternion);
        f.clipPos.copy(f.bone.position);
      }
    }
  }

  // Immediately evaluate idle_a at t=0 so Shanks NEVER flashes a single frame of T-pose!
  if (mixer) {
    playClip('pl_shanks_hand01_idle_a', { fade: 0.01, loop: true, timeScale: 1.0, restart: true });
    mixer.update(0);
    lockRootMotion();
  }

  /**
   * Capture Shanks's clean rest pose quaternions & character-space parent alignment frames
   * at `pl_shanks_hand01_idle_a` t=0 (NOT bind T-pose!) right after normGroup normalization.
   */
  function captureRestPose(rootObj) {
    ensureScratch(THREE);
    if (mixer) {
      playClip('pl_shanks_hand01_idle_a', { fade: 0.01, loop: true, timeScale: 1.0, restart: true });
      mixer.update(0);
      lockRootMotion();
    }
    if (rootObj) rootObj.updateMatrixWorld(true);
    else model.updateMatrixWorld(true);

    // The seated, prone and flying poses were authored in the shoulder frame.
    postureBasis.setFromAxisAngle(new THREE.Vector3(0, 1, 0), computeAutoFacingYaw(THREE, rootObj || model, hb));
    for (let i = 0; i < shanksBoneKeys.length; i++) {
      const k = shanksBoneKeys[i];
      const bone = shanksBoneRefs[k];
      if (!bone || !bone.quaternion) continue;
      const worldParentQ = new THREE.Quaternion();
      if (bone.parent && typeof bone.parent.getWorldQuaternion === 'function') {
        bone.parent.getWorldQuaternion(worldParentQ);
      }
      const worldParentQInv = worldParentQ.clone().invert();
      const parentQ = worldParentQ.clone().premultiply(postureBasis);
      const parentQInv = parentQ.clone().invert();
      restFrames[k] = {
        bone,
        restQ: bone.quaternion.clone(),
        clipQ: bone.quaternion.clone(),
        clipPos: bone.position.clone(),
        restPos: bone.position ? bone.position.clone() : new THREE.Vector3(),
        parentQ,
        parentQInv,
        worldParentQ,
        worldParentQInv,
      };
    }

    if (bPelvis && bPelvis.parent && typeof bPelvis.parent.getWorldScale === 'function') {
      bPelvis.parent.getWorldScale(_sVecA);
      if (Number.isFinite(_sVecA.y) && Math.abs(_sVecA.y) > 1e-4) {
        pelvisYScale = Math.abs(_sVecA.y);
      }
    }
    restRootObj = rootObj || model;
    _shQRoot.identity();
    if (restRootObj && typeof restRootObj.getWorldQuaternion === 'function') {
      restRootObj.getWorldQuaternion(_shQRoot);
    }
    _shQRootInv.copy(_shQRoot).invert();
    if (bChest && typeof bChest.getWorldQuaternion === 'function') {
      bChest.getWorldQuaternion(_shQPar);
      idleChestCharQInv.copy(_shQRootInv).multiply(_shQPar).invert();
    }
    if (bHead && typeof bHead.getWorldQuaternion === 'function') {
      bHead.getWorldQuaternion(_shQPar);
      idleHeadCharQInv.copy(_shQRootInv).multiply(_shQPar).invert();
    }
    restCaptured = true;
  }

  // Apply zero-GC additive rotation (rx, ry, rz) in character (root) space on top of the active clip pose
  function applyShanksAdditive(bone, rx, ry, rz) {
    if (!bone || !bone.parent || !bone.quaternion) return;
    if (Math.abs(rx) < 1e-5 && Math.abs(ry) < 1e-5 && Math.abs(rz) < 1e-5) return;
    bone.parent.updateWorldMatrix(true, false);
    bone.parent.getWorldQuaternion(_shQPar);
    _shQPar.premultiply(_shQRootInv);
    _shQParInv.copy(_shQPar).invert();
    _sEuler.set(finite(rx, 0), finite(ry, 0), finite(rz, 0), 'YXZ');
    _sQuatA.setFromEuler(_sEuler);
    _sQuatB.copy(_shQParInv).multiply(_sQuatA).multiply(_shQPar);
    if (!Number.isFinite(_sQuatB.x) || !Number.isFinite(_sQuatB.y) || !Number.isFinite(_sQuatB.z) || !Number.isFinite(_sQuatB.w)) {
      return;
    }
    bone.quaternion.premultiply(_sQuatB);
    bone.updateMatrix();
    bone.updateMatrixWorld(false);
  }

  // Apply character-space delta (rx, ry, rz) on top of Shanks's idle_a t=0 restQ and slerp from mixer pose
  function applyShanksBoneBlended(key, rx, ry, rz, procW) {
    const f = restFrames[key];
    if (!f || !f.bone || !f.bone.quaternion || procW <= 1e-4) return;
    _sEuler.set(finite(rx, 0), finite(ry, 0), finite(rz, 0), 'YXZ');
    _sQuatA.setFromEuler(_sEuler);
    _sQuatB.copy(f.parentQInv).multiply(_sQuatA).multiply(f.parentQ);
    _sQuatC.copy(_sQuatB).multiply(f.restQ);
    if (!Number.isFinite(_sQuatC.x) || !Number.isFinite(_sQuatC.y) || !Number.isFinite(_sQuatC.z) || !Number.isFinite(_sQuatC.w)) {
      return;
    }
    if (procW >= 0.999) {
      f.bone.quaternion.copy(_sQuatC);
    } else {
      f.bone.quaternion.slerp(_sQuatC, clamp(procW, 0, 1));
    }
  }

  // Apply TRUE character +Z space delta (NOT rotated by 64deg postureBasis!) for standing holdPose arm alignment
  function applyShanksHoldChar(key, rx, ry, rz, hw) {
    const f = restFrames[key];
    if (!f || !f.bone || !f.bone.quaternion || hw <= 1e-4) return;
    _sEuler.set(finite(rx, 0), finite(ry, 0), finite(rz, 0), 'YXZ');
    _sQuatA.setFromEuler(_sEuler);
    _sQuatB.copy(f.worldParentQInv).multiply(_sQuatA).multiply(f.worldParentQ);
    _sQuatC.copy(_sQuatB).multiply(f.restQ);
    if (!Number.isFinite(_sQuatC.x) || !Number.isFinite(_sQuatC.y) || !Number.isFinite(_sQuatC.z) || !Number.isFinite(_sQuatC.w)) {
      return;
    }
    if (hw >= 0.999) {
      f.bone.quaternion.copy(_sQuatC);
    } else {
      f.bone.quaternion.slerp(_sQuatC, clamp(hw, 0, 1));
    }
  }

  function blendLocal(bone, rx, ry, rz, w) {
    if (!bone) return;
    _sEuler.set(rx, ry, rz, 'YXZ');
    bone.quaternion.slerp(_sQuatA.setFromEuler(_sEuler), w);
  }

  function walkLeg(thigh, calf, foot, step, sign, w) {
    blendLocal(thigh, step.thigh, -gait.twist, -gait.sway + sign * 0.03, w);
    blendLocal(calf, step.knee, 0, 0, w);
    blendLocal(foot, step.ankle, sign * 0.10, -sign * 0.03, w);
  }

  function updateInGame(dt, t, P, extTurnBank = 0, extTurnRate = 0) {
    ensureScratch(THREE);
    const safeDt = (Number.isFinite(dt) && dt > 0) ? Math.min(dt, 0.05) : 0;
    const safeT = finite(t, 0);
    const p = P || {};
    const speed = Math.max(0, finite(p.speed, 0));
    const grounded = p.grounded !== false;
    const flying = !!p.flying;
    const gliding = !!p.gliding;
    const swimming = !!p.swimming;
    const posture = p.posture || 'stand';
    const emote = typeof p.emote === 'string' ? p.emote : '';
    const vy = finite(p.vy, 0);
    const atk = Math.max(0, finite(p.atk, 0));
    const dash = Math.max(0, finite(p.dash, 0));
    const hurtT = Math.max(0, finite(p.hurtT, 0));
    const heroSkill = (p.heroSkill && finite(p.heroSkillT, 0) > 0) ? p.heroSkill : null;
    const exSkill = (p.exSkill && finite(p.exSkillT, 0) > 0) ? p.exSkill : null;
    const inCombat = atk > 0 || !!heroSkill || !!exSkill || dash > 0 ||
      finite(p.spin, 0) > 0 || finite(p.wave, 0) > 0 || finite(p.ult, 0) > 0 || finite(p.skyUlt, 0) > 0;

    // 1) Dynamic non-overlapping face, hand & Gryphon visibility
    if (hurtT > 0.04) setFace('damage');
    else if (inCombat) setFace('attack');
    else setFace('normal');

    const holdPoseActive = !inCombat && hurtT <= 0.04 && !flying && !gliding && !swimming &&
      posture === 'stand' && !emote && !!(p.holdPose && p.holdPose.active && finite(p.holdPose.blend, 0) > 0.001);
    const hpObj = holdPoseActive ? p.holdPose : null;
    const hpSignR = hpObj
      ? ((typeof hpObj.gestureR === 'string' && HAND_GESTURE_SET.has(hpObj.gestureR))
        ? hpObj.gestureR
        : (hpObj.kind === 'sip' || hpObj.kind === 'lantern' ? 'pinch' : (hpObj.kind === 'carry' ? 'carry' : (hpObj.kind === 'orb' ? 'cup' : 'grip'))))
      : '';
    const signR = (!inCombat && typeof p.handSignR === 'string' && HAND_GESTURE_SET.has(p.handSignR))
      ? p.handSignR
      : hpSignR;
    let wantOpenHand = !inCombat && emote === 'wave';
    if (!inCombat) {
      if (hpObj && hpObj.kind !== 'carry' && hpObj.kind !== 'orb') {
        // Holding any 1H prop (coffee, croissant, lantern, umbrella, torch, bokken):
        // wrap Shanks's closed grip mesh cleanly around the cup/shaft (never splayed open wave hand!)
        wantOpenHand = false;
      } else if (signR) {
        if (signR === 'open' || signR === 'spread' || signR === 'pinch' || signR === 'cup' || signR === 'carry') {
          wantOpenHand = true;
        } else if (signR === 'fist' || signR === 'grip' || signR === 'point' || signR === 'void') {
          wantOpenHand = false;
        }
      }
    }
    setHand(wantOpenHand);
    syncWeapons();

    // 2) Determine procedural posture / wingless-levitation / walk overlay mode
    const levitating = (flying || gliding) && !inCombat && hurtT <= 0.04;
    const procPosture = (!inCombat && hurtT <= 0.04 && !flying && !gliding && !swimming && posture !== 'stand')
      ? posture
      : '';
    const procEmote = (!inCombat && hurtT <= 0.04 && !flying && !gliding && !swimming && !procPosture &&
      (emote === 'meditate' || emote === 'bow' || emote === 'cheer'))
      ? emote
      : '';
    const isWalk = !inCombat && hurtT <= 0.04 && grounded && !flying && !gliding && !swimming &&
      !procPosture && !procEmote && speed > 0.15 && (!!p.walkMode || speed < 4.2);
    if (grounded && !inCombat && !levitating && !procPosture && !procEmote && speed > 0.15) {
      sampleHeroGait(gait, p, speed, safeDt, 0.436, 0.486, 0.105);
    } else {
      decayHeroGait(gait, safeDt);
    }

    // Landing transition timer
    const isAir = !grounded && !flying && !gliding && !swimming;
    if (prevWasAir && grounded && !swimming && !gliding && !flying) {
      landHoldT = speed > 1.0 ? 0.10 : 0.33;
    } else if (landHoldT > 0) {
      landHoldT = Math.max(0, landHoldT - safeDt);
    }
    if (isAir || inCombat || levitating) landHoldT = 0;
    prevWasAir = isAir;

    // 3) 31-clip state machine (0.14s silky crossfades)
    const skillDur = Math.max(0.15, finite(p.heroSkillDur, 1.0));
    const skillRem = Math.max(0, finite(p.heroSkillT, 0));
    const u = heroSkill ? clamp(1 - skillRem / skillDur, 0, 1) : 0;

    if (heroSkill === 'shanks_kamusari') {
      const clipObj = clipByName['pl_shanks_hand01_skill_a'];
      // Skip the long held wind-up while retaining anticipation, the actual
      // sword sweep at ~70% of the clip, and the recovery.
      const skKey = 'kamusari';
      playClip('pl_shanks_hand01_skill_a', { fade: 0.10, loop: false, timeScale: 0, restart: prevSkillKey !== skKey });
      if (clipObj && activeAction) {
        const elapsed = u * skillDur;
        const clipPhase = 0.09 * smoothstep(0, 0.105, elapsed)
          + 0.67 * smoothstep(0.08, 0.32, elapsed)
          + 0.24 * smoothstep(0.32, skillDur, elapsed);
        activeAction.time = clipPhase * clipObj.duration;
      }
      prevSkillKey = skKey;
    } else if (heroSkill === 'shanks_gryphon') {
      const phase = u < 0.48 ? 'pl_shanks_hand01_combo_b' : 'pl_shanks_hand01_combo_c';
      const skKey = `gryphon:${phase}`;
      playClip(phase, { fade: 0.12, loop: false, timeScale: 2.0, restart: prevSkillKey !== skKey });
      prevSkillKey = skKey;
    } else if (heroSkill === 'shanks_haki') {
      const skKey = 'haki';
      playClip('pl_shanks_hand01_boost', { fade: 0.12, loop: false, timeScale: 1.15, restart: prevSkillKey !== skKey });
      prevSkillKey = skKey;
    } else if (heroSkill === 'shanks_domain') {
      const phase = u < 0.56 ? 'pl_shanks_hand01_skill_b' : 'pl_shanks_hand01_skill_a';
      const skKey = `domain:${phase}`;
      playClip(phase, { fade: 0.14, loop: false, timeScale: 1.75, restart: prevSkillKey !== skKey });
      prevSkillKey = skKey;
    } else if (heroSkill === 'shanks_blink') {
      const phase = u < 0.45 ? 'pl_shanks_hand01_dodge' : 'pl_shanks_hand01_skill_a_end';
      const skKey = `blink:${phase}`;
      playClip(phase, { fade: 0.10, loop: false, timeScale: 1.85, restart: prevSkillKey !== skKey });
      prevSkillKey = skKey;
    } else {
      prevSkillKey = '';
      if (hurtT > 0.05 && atk <= 0) {
        playClip('pl_shanks_hand01_damage', { fade: 0.10, loop: false, timeScale: 1.15 });
      } else if (atk > 0) {
        const comboIdx = ((p.combo | 0) % 3 + 3) % 3;
        const comboClip = comboIdx === 0
          ? 'pl_shanks_hand01_combo_a'
          : (comboIdx === 1 ? 'pl_shanks_hand01_combo_b' : 'pl_shanks_hand01_combo_c');
        const freshSwing = prevAtk <= 0 || comboIdx !== prevCombo;
        playClip(comboClip, { fade: 0.10, loop: false, timeScale: 1.65, restart: freshSwing });
        prevCombo = comboIdx;
      } else if (dash > 0) {
        playClip('pl_shanks_hand01_dodge', { fade: 0.10, loop: false, timeScale: 1.6 });
      } else if (levitating || procPosture || procEmote) {
        // Keep calm idle_a running underneath so mixerBlend crossfades smoothly with zero pop!
        playClip('pl_shanks_hand01_idle_a', { fade: 0.16, loop: true, timeScale: 0.85 });
      } else if (isAir) {
        if (vy > 2.2 && activeName !== 'pl_shanks_hand01_jump' && activeName !== 'pl_shanks_hand01_jump_lp') {
          playClip('pl_shanks_hand01_jump', { fade: 0.10, loop: false, timeScale: 1.12, restart: true });
          // The controller already launched, skip the clip's pre-jump crouch.
          if (activeAction) activeAction.time = 0.19;
        } else if (activeName !== 'pl_shanks_hand01_jump' || vy <= 0 || activeAction.time >= 0.54) {
          playClip('pl_shanks_hand01_jump_lp', { fade: 0.12, loop: true });
        }
      } else if (landHoldT > 0) {
        playClip('pl_shanks_hand01_jump_end', { fade: 0.10, loop: false, timeScale: speed > 1 ? 2.6 : 1.68 });
      } else if (isWalk) {
        // Relaxed upper body, with a separate heel-to-toe cycle below (smoothly damped 0.72 walk cadence).
        walkClipTs = clamp(springDamp(walkClipTs, 0.72, blendVel, 'walkTs', 0.09, safeDt), 0.65, 0.85);
        playClip('pl_shanks_hand01_idle_a', { fade: 0.17, timeScale: walkClipTs });
      } else if (speed > 0.35) {
        const runClip = clipByName.pl_shanks_hand01_run;
        // Smoothly damped speed-matched cadence: ~0.92 jog -> 1.18 run (7.6..10.8 m/s) -> 1.42 sprint (10.8..15.2 m/s), zero sudden jump!
        const tgtTs = lerp(lerp(0.92, 1.18, smootherstep(3.4, 7.6, speed)), 1.42, gait.sprint);
        runClipTs = clamp(springDamp(runClipTs, tgtTs, blendVel, 'runTs', 0.095, safeDt), 0.72, 1.55);
        playClip('pl_shanks_hand01_run', { fade: 0.16, timeScale: runClipTs });
        if (activeAction && runClip && Number.isFinite(p.runPh)) {
          // Frame zero of the native clip is left-foot contact.
          activeAction.time = (gait.phase / TAU * runClip.duration - runClipTs * safeDt + runClip.duration) % runClip.duration;
        }
      } else if (emote === 'wave' || emote === 'dance') {
        playClip('pl_shanks_hand01_victory', { fade: 0.16, loop: true, timeScale: 1.0 });
      } else {
        playClip('pl_shanks_hand01_idle_a', { fade: 0.14, loop: true, timeScale: 1.0 });
      }
    }
    prevAtk = atk;

    stepMixer(safeDt);

    // 4) Silky Blended Procedural Posture, Walk Stabilizer & Wingless-Levitation Layer
    if (!restCaptured) return;

    for (let i = 0; i < SHANKS_PROC_CH.length; i++) {
      procTarget[SHANKS_PROC_CH[i]] = 0;
    }

    let tgtMixerBlend = 1.0;
    let tgtWalkStab = 0.0;
    let smoothT = 0.095;
    const br = Math.sin(safeT * 2.15);

    if (procPosture === 'sit') {
      // Shanks sits cleanly grounded ON TOP of grass, knees bent, Gryphon at his side, coat draped softly behind!
      tgtMixerBlend = 0.0;
      smoothT = 0.095;
      procTarget.pelvisY = -0.68 + br * 0.005;
      procTarget.pelvisRx = -0.10;
      procTarget.bellyRx = 0.10;
      procTarget.chestRx = 0.05 + br * 0.014;
      procTarget.neckRx = -0.05;
      procTarget.neckRy = Math.sin(safeT * 0.6) * 0.12;
      // Compensate idle_a leg asymmetry so BOTH boots plant cleanly ON TOP of grass!
      procTarget.rLegX = -1.78; procTarget.rLegZ = -0.12; procTarget.rKnee = 1.24;
      procTarget.lLegX = -2.14; procTarget.lLegZ = -0.06; procTarget.lKnee = 1.28;
      // Right arm holding Gryphon relaxed cleanly along thigh/grass; scabbard tilted horizontal onto grass
      procTarget.rArmX = -0.44; procTarget.rArmY = 0.14; procTarget.rArmZ = 0.12; procTarget.rElX = -0.46;
      procTarget.rWepX = 0.32;  procTarget.rWepY = -0.18;
      procTarget.sheathX = 0.85; procTarget.sheathZ = 0.24;
      procTarget.lArmX = -0.22; procTarget.lArmZ = -0.14; procTarget.lElX = -0.25;
      // Keep Cort_Top_09 locked (0,0,0 like Bandai Namco clips) & curve all 4 coat chains coherently backward!
      procTarget.coatRootX = 0.0;
      procTarget.coatBack1 = 0.44; procTarget.coatBack2 = 0.38; procTarget.coatBack3 = 0.28;
      procTarget.coatFront1 = 0.56; procTarget.coatFront2 = 0.60; procTarget.coatFront3 = 0.44;
      procTarget.coatSideLift = 0.44;
      procTarget.coatSideL = 0.06; procTarget.coatSideR = -0.06;
    } else if (procPosture === 'lie' || procPosture === 'sleep') {
      // Shanks lies relaxed flat on back ON TOP of grass, knees bent, Gryphon flat at his side, coat draped like OPBR down!
      const isSleep = procPosture === 'sleep';
      const lieBr = Math.sin(safeT * (isSleep ? 1.4 : 1.95));
      tgtMixerBlend = 0.0;
      smoothT = 0.105;
      procTarget.pelvisY = -0.82 + lieBr * 0.004;
      procTarget.pelvisRx = -Math.PI * 0.46;
      procTarget.bellyRx = 0.03 + lieBr * 0.012;
      procTarget.chestRx = 0.03 + lieBr * 0.015;
      procTarget.neckRx = 0.14 + (isSleep ? 0.05 : 0);
      procTarget.neckRy = isSleep ? 0.24 : Math.sin(safeT * 0.52) * 0.15;
      procTarget.neckRz = isSleep ? -0.14 : 0;
      procTarget.rLegX = -0.24; procTarget.rLegZ = -0.06; procTarget.rKnee = 0.48;
      procTarget.lLegX = -0.44; procTarget.lLegZ = -0.10; procTarget.lKnee = 0.56;
      // Lower right arm & Gryphon flat alongside hip on grass (hilt ~0.10m, tip ~0.15m, ZERO floating sword!)
      procTarget.rArmX = 0.26 + lieBr * 0.012; procTarget.rArmY = -0.14; procTarget.rArmZ = 0.16; procTarget.rElX = -0.06;
      procTarget.rWepX = 0.72; procTarget.rWepY = -0.26; procTarget.rWepZ = 0.12;
      procTarget.sheathX = -0.78; procTarget.sheathZ = 0.26;
      procTarget.lArmX = 0.08; procTarget.lArmZ = -0.14; procTarget.lElX = -0.10;
      // Keep Cort_Top_09 locked (0,0,0) & curve all 4 coat chains softly forward-flat matching Bandai Namco's down clip!
      procTarget.coatRootX = 0.0;
      procTarget.coatBack1 = -0.44; procTarget.coatBack2 = -0.28; procTarget.coatBack3 = -0.16;
      procTarget.coatFront1 = -0.38; procTarget.coatFront2 = -0.22; procTarget.coatFront3 = -0.12;
      procTarget.coatSideLift = -0.44;
      procTarget.coatSideL = 0.05; procTarget.coatSideR = -0.05;
    } else if (procPosture === 'crawl') {
      // Horizontal crawling synced cleanly to P.crawlPh (hands & knees grounded ON TOP of grass!)
      tgtMixerBlend = 0.0;
      smoothT = 0.08;
      const mv = clamp(speed / 1.35, 0, 1);
      if (safeDt > 0 && speed > 0.08) {
        crawlPhAcc += safeDt * clamp(speed * 3.8, 2.6, 7.2);
      }
      const cPh = (typeof p.crawlPh === 'number' && Number.isFinite(p.crawlPh) && Math.abs(p.crawlPh) > 1e-4)
        ? p.crawlPh
        : crawlPhAcc;
      const sw = Math.sin(cPh) * mv;
      const cw = Math.cos(cPh) * mv;
      const liftR = Math.max(0, cw) * mv;
      const liftL = Math.max(0, -cw) * mv;

      procTarget.pelvisY = -0.56 + Math.abs(sw) * 0.016 + br * 0.005 * (1 - mv);
      procTarget.pelvisRx = 1.24 + mv * 0.04;
      procTarget.pelvisRy = -sw * 0.14;
      procTarget.pelvisRz = cw * 0.05;
      procTarget.bellyRx = -0.10;
      procTarget.chestRx = -0.10;
      procTarget.chestRy = sw * 0.18;
      procTarget.neckRx = -0.88 + Math.sin(cPh * 2.0) * 0.03 * mv;
      procTarget.rArmX = -1.06 + sw * 0.34 - liftR * 0.14; procTarget.rElX = -0.26 - liftR * 0.28;
      procTarget.rWepX = -0.20; procTarget.rWepZ = 0.22;
      procTarget.sheathX = 0.24;
      procTarget.lArmX = -0.92 - sw * 0.32 - liftL * 0.12; procTarget.lElX = -0.24;
      procTarget.rLegX = -1.16 - sw * 0.30; procTarget.rKnee = 1.66 + liftL * 0.20;
      procTarget.lLegX = -1.34 + sw * 0.30; procTarget.lKnee = 1.70 + liftR * 0.20;
      // Keep Cort_Top_09 locked (0,0,0) & gently stream coat over back above grass
      procTarget.coatRootX = 0.0;
      procTarget.coatBack1 = 0.20; procTarget.coatBack2 = 0.16; procTarget.coatBack3 = 0.10;
      procTarget.coatFront1 = 0.16; procTarget.coatFront2 = 0.12; procTarget.coatFront3 = 0.08;
      procTarget.coatSideLift = 0.20;
      procTarget.coatSideL = 0.05; procTarget.coatSideR = -0.05;
    } else if (procEmote === 'meditate') {
      tgtMixerBlend = 0.0;
      smoothT = 0.095;
      procTarget.pelvisY = -0.58 + br * 0.006;
      procTarget.pelvisRx = -0.06;
      procTarget.bellyRx = 0.04;
      procTarget.chestRx = 0.03 + br * 0.012;
      procTarget.neckRx = 0.06;
      procTarget.rLegX = -1.86; procTarget.rLegZ = -0.38; procTarget.rKnee = 1.78;
      procTarget.lLegX = -2.14; procTarget.lLegZ = 0.28;  procTarget.lKnee = 1.82;
      procTarget.rArmX = -0.44; procTarget.rArmY = 0.18; procTarget.rElX = -0.68;
      procTarget.rWepX = 0.42;
      procTarget.sheathX = 0.88; procTarget.sheathZ = 0.24;
      procTarget.lArmX = -0.28; procTarget.lElX = -0.35;
      procTarget.coatRootX = 0.0;
      procTarget.coatBack1 = 0.42; procTarget.coatBack2 = 0.34; procTarget.coatBack3 = 0.24;
      procTarget.coatFront1 = 0.52; procTarget.coatFront2 = 0.56; procTarget.coatFront3 = 0.40;
      procTarget.coatSideLift = 0.42;
      procTarget.coatSideL = 0.05; procTarget.coatSideR = -0.05;
    } else if (procEmote === 'bow') {
      tgtMixerBlend = 0.0;
      smoothT = 0.085;
      procTarget.pelvisY = -0.05;
      procTarget.pelvisRx = 0.16;
      procTarget.bellyRx = 0.30;
      procTarget.chestRx = 0.28;
      procTarget.neckRx = 0.18;
      procTarget.rArmX = 0.12; procTarget.rElX = -0.15;
      procTarget.coatRootX = 0.0;
      procTarget.coatBack1 = -0.10; procTarget.coatBack2 = -0.08;
    } else if (procEmote === 'cheer') {
      const hop = Math.abs(Math.sin(safeT * 5.2));
      const sw = Math.sin(safeT * 5.2);
      tgtMixerBlend = 0.0;
      smoothT = 0.068;
      procTarget.pelvisY = -0.02 + hop * 0.07;
      procTarget.chestRx = -0.08;
      procTarget.neckRx = -0.10;
      procTarget.rArmX = -1.35; procTarget.rArmZ = -0.55 + sw * 0.16; procTarget.rElX = -0.32;
      procTarget.coatRootX = 0.0;
      procTarget.coatBack1 = 0.16 + hop * 0.10; procTarget.coatBack2 = 0.12 + hop * 0.08;
    } else if (levitating) {
      // Heroic Conqueror's Haki sky-hover: upright levitating stance, staggered legs, Gryphon poised, billowing coat!
      const boost = p.flyBoost ? 1 : 0;
      const cruiseW = clamp(speed / 15.0, 0, 1);
      const fastTilt = boost * 0.28 + cruiseW * 0.20;
      const windWave = Math.sin(safeT * 5.4);
      const windWave2 = Math.cos(safeT * 4.2);

      tgtMixerBlend = 0.12;
      smoothT = 0.088;
      procTarget.pelvisY = 0.065 * Math.sin(safeT * 2.35);
      procTarget.pelvisRx = 0.02 + fastTilt * 0.32;
      procTarget.bellyRx = -0.04 + fastTilt * 0.34;
      procTarget.chestRx = -0.04 + fastTilt * 0.34;
      procTarget.chestRy = -0.08;
      procTarget.neckRx = 0.04 - fastTilt * 0.62;
      // Right hand holds Gryphon poised heroically ready for Kamusari!
      procTarget.rArmX = -0.26 + boost * 0.16;
      procTarget.rArmY = 0.14;
      procTarget.rArmZ = -0.18 - boost * 0.10;
      procTarget.rElX = -0.36;
      procTarget.lArmX = 0.14 + boost * 0.18;
      procTarget.lArmZ = -0.18;
      // Staggered mid-air Conqueror hover legs
      procTarget.rLegX = -0.34 + cruiseW * 0.16; procTarget.rLegZ = -0.05; procTarget.rKnee = 0.62 + Math.sin(safeT * 2.35) * 0.04;
      procTarget.lLegX = 0.18 + cruiseW * 0.14;  procTarget.lLegZ = 0.05;  procTarget.lKnee = 0.24;
      // Keep Cort_Top_09 locked (0,0,0) & billow all 4 coat chains coherently in the wind!
      const billow = 0.24 + boost * 0.22 + cruiseW * 0.18;
      procTarget.coatRootX = 0.0;
      procTarget.coatBack1 = billow + windWave * 0.08;
      procTarget.coatBack2 = billow * 0.85 + windWave2 * 0.10;
      procTarget.coatBack3 = billow * 0.70 - windWave * 0.12;
      procTarget.coatFront1 = billow * 0.85 + windWave * 0.07;
      procTarget.coatFront2 = billow * 0.72 + windWave2 * 0.09;
      procTarget.coatFront3 = billow * 0.58 - windWave * 0.10;
      procTarget.coatSideLift = billow + windWave * 0.08;
      procTarget.coatSideL = 0.06 + windWave * 0.05;
      procTarget.coatSideR = -0.06 - windWave2 * 0.05;
      procTarget.coatSway = windWave2 * 0.08;
    } else if (isWalk && landHoldT <= 0) {
      tgtWalkStab = gait.weight;
    }

    mixerBlend = clamp(springDamp(mixerBlend, tgtMixerBlend, blendVel, 'mixer', 0.10, safeDt), 0, 1);
    walkStabW = clamp(springDamp(walkStabW, tgtWalkStab, blendVel, 'walkStab', 0.11, safeDt), 0, 1);

    for (let i = 0; i < SHANKS_PROC_CH.length; i++) {
      const k = SHANKS_PROC_CH[i];
      procState[k] = springDamp(procState[k], procTarget[k], procVel, k, smoothT, safeDt);
    }

    const procW = 1.0 - mixerBlend;
    if (procW > 0.002) {
      // Slerp world_joint_04 back toward idle_a facing orientation so postures stay aligned +Z!
      const wf = restFrames.worldJoint;
      if (wf && wf.bone && wf.bone.quaternion) {
        wf.bone.quaternion.slerp(_sQuatA.copy(postureBasis).multiply(wf.restQ), procW);
      }

      // Smoothly drop/hover pelvis along Y (world_joint_04 remains strictly locked at 0,0,0!)
      const pf = restFrames.pelvis;
      if (pf && pf.bone && pf.bone.position) {
        const tgtLocalY = pf.restPos.y + procState.pelvisY / Math.max(0.05, pelvisYScale);
        pf.bone.position.set(
          lerp(pf.bone.position.x, pf.restPos.x, procW),
          lerp(pf.bone.position.y, tgtLocalY, procW),
          lerp(pf.bone.position.z, pf.restPos.z, procW)
        );
      }

      applyShanksBoneBlended('pelvis',  procState.pelvisRx, procState.pelvisRy, procState.pelvisRz, procW);
      applyShanksBoneBlended('belly',   procState.bellyRx,  procState.bellyRy,  procState.bellyRz,  procW);
      applyShanksBoneBlended('chest',   procState.chestRx,  procState.chestRy,  procState.chestRz,  procW);
      applyShanksBoneBlended('neck',    procState.neckRx,   procState.neckRy,   procState.neckRz,   procW);
      applyShanksBoneBlended('lArmUp',  procState.lArmX,    procState.lArmY,    procState.lArmZ,    procW);
      applyShanksBoneBlended('lArmLo',  procState.lElX,     0,                  0,                  procW);
      applyShanksBoneBlended('rArmUp',  procState.rArmX,    procState.rArmY,    procState.rArmZ,    procW);
      applyShanksBoneBlended('rArmLo',  procState.rElX,     procState.rElY,     0,                  procW);
      applyShanksBoneBlended('rWeapon', procState.rWepX,    procState.rWepY,    procState.rWepZ,    procW);
      applyShanksBoneBlended('sheath',  procState.sheathX,  procState.sheathY,  procState.sheathZ,  procW);
      applyShanksBoneBlended('lLegUp',  procState.lLegX,    0,                  procState.lLegZ,    procW);
      applyShanksBoneBlended('lLegLo',  Math.max(0, procState.lKnee), 0,        0,                  procW);
      applyShanksBoneBlended('rLegUp',  procState.rLegX,    0,                  procState.rLegZ,    procW);
      applyShanksBoneBlended('rLegLo',  Math.max(0, procState.rKnee), 0,        0,                  procW);

      // Coherent Yonko coat draping & billowing driven cleanly from master hinge Cort_Top_09
      applyShanksBoneBlended('cortTop',  procState.coatRootX, procState.coatSway * 0.35, 0, procW);
      applyShanksBoneBlended('cCort1',   procState.coatBack1,  procState.coatSway * 0.4, 0, procW);
      applyShanksBoneBlended('cCort2',   procState.coatBack2,  procState.coatSway * 0.6, 0, procW);
      applyShanksBoneBlended('cCort3',   procState.coatBack3,  procState.coatSway * 0.8, 0, procW);
      applyShanksBoneBlended('fCortSup', procState.coatFront1 * 0.6, 0, 0, procW);
      applyShanksBoneBlended('fCort1',   procState.coatFront1, 0, 0, procW);
      applyShanksBoneBlended('fCort2',   procState.coatFront2, 0, 0, procW);
      applyShanksBoneBlended('fCort3',   procState.coatFront3, 0, 0, procW);
      applyShanksBoneBlended('lCort1',   procState.coatSideLift,        0, procState.coatSideL,        procW);
      applyShanksBoneBlended('lCort2',   procState.coatSideLift * 0.80, 0, procState.coatSideL * 0.75, procW);
      applyShanksBoneBlended('lCort3',   procState.coatSideLift * 0.60, 0, procState.coatSideL * 0.55, procW);
      applyShanksBoneBlended('rCort1',   procState.coatSideLift,        0, procState.coatSideR,        procW);
      applyShanksBoneBlended('rCort2',   procState.coatSideLift * 0.80, 0, procState.coatSideR * 0.75, procW);
      applyShanksBoneBlended('rCort3',   procState.coatSideLift * 0.60, 0, procState.coatSideR * 0.55, procW);
    }

    // Shanks has no walking clip. Keep the sword hand and coat from idle,
    // with the planted leg supporting the pelvis and a delayed coat swing.
    if (walkStabW > 0.002 && bPelvis) {
      const w = walkStabW;
      const sway = Math.sin(gait.phase - 0.55);
      bPelvis.position.lerp(_sVecA.set(0.031 * sway, (1.17 + gait.hipY) / pelvisYScale, 0), w);
      blendLocal(bPelvis, 0, gait.twist, gait.sway, w);
      walkLeg(bLLegUp, bLLegLo, bLFoot, gait.left, 1, w);
      walkLeg(bRLegUp, bRLegLo, bRFoot, gait.right, -1, w);
      blendLocal(bBelly, 0.032, -gait.twist * 1.25, -gait.sway, w);
      blendLocal(bChest, 0.034, -0.21 - gait.twist * 0.50, 0, w);
      blendLocal(bNeck, -0.025, 0.20 + gait.twist * 0.60, 0.015 * sway, w);
      applyShanksBoneBlended('rArmUp', -0.17 * Math.cos(gait.phase), 0, 0.09, w);
      applyShanksBoneBlended('cCort1', 0.13, 0.09 * sway, 0.04 * sway, w);
      applyShanksBoneBlended('cCort2', 0.10, 0.13 * Math.sin(gait.phase - 1.1), 0, w);
      applyShanksBoneBlended('lCort1', 0.09 + sway * 0.07, 0, 0.05, w);
      applyShanksBoneBlended('rCort1', 0.09 - sway * 0.07, 0, -0.05, w);
    }

    // 4B) Smooth P.holdPose upper-body arm/wrist blending on Shanks in TRUE character +Z space!
    //     Compensates idle_a's 64-deg right-back shoulder stance so coffee/lantern/umbrella/sip bring hand cleanly FORWARD (+Z)!
    const tgtHoldW = (hpObj && procW < 0.25) ? clamp(finite(hpObj.blend, 0), 0, 1) : 0.0;
    holdPoseBlend = clamp(springDamp(holdPoseBlend, tgtHoldW, blendVel, 'holdW', 0.075, safeDt), 0, 1);
    if (holdPoseBlend > 0.002 && hpObj && computeHoldPoseTargets(hpObj, safeT, 0.0, _HOLD_POSE_OUT)) {
      const H = _HOLD_POSE_OUT;
      const hw = holdPoseBlend;
      const hk = typeof hpObj.kind === 'string' ? hpObj.kind : 'grip';
      const uEnv = Math.sin(clamp(finite(hpObj.useT, 0), 0, 1) * Math.PI);
      // Square torso slightly toward +Z while counter-rotating neck so Shanks keeps eyes locked forward
      applyShanksHoldChar('belly', 0, -0.18, 0, hw * 0.72);
      applyShanksHoldChar('chest', 0, -0.34, 0, hw * 0.80);
      applyShanksHoldChar('neck', H.hdRx, 0.44 + H.hdRy, 0, hw * 0.80);
      if (H.useRight) {
        // idle_a hangs Shanks's right arm backward (z=-0.38 behind shoulder z=-0.12); add -0.66 rad pitch compensation!
        let rUpX = clamp(H.rArmX - 0.62, -1.68, 0.40);
        let rUpY = clamp(H.rArmY * 0.65, -0.55, 0.55);
        let rUpZ = clamp(H.rArmZ * 0.55 + 0.14, -0.45, 0.45);
        let rLoX = clamp(H.rElX * 0.78 - 0.24, -1.55, 0.20);
        let rLoY = clamp(H.rElY * 0.70, -0.55, 0.55);
        if (hk === 'sip') {
          rUpX = -1.14 - 0.30 * uEnv;
          rUpY = 0.18 + 0.10 * uEnv;
          rUpZ = 0.06;
          rLoX = -0.90 - 0.38 * uEnv;
          rLoY = 0.22 + 0.10 * uEnv;
        } else if (hk === 'umbrella') {
          rUpX = -1.04;
          rUpY = -0.16;
          rUpZ = -0.18;
          rLoX = -0.95;
          rLoY = -0.12;
        } else if (hk === 'lantern') {
          rUpX = -1.36 - 0.22 * uEnv;
          rUpY = 0.10;
          rUpZ = 0.04;
          rLoX = -0.82 - 0.10 * uEnv;
          rLoY = 0.12;
        }
        applyShanksHoldChar('rArmUp', rUpX, rUpY, rUpZ, hw);
        applyShanksHoldChar('rArmLo', rLoX, rLoY, 0, hw);
        applyShanksHoldChar('rHand', clamp(H.rHandX * 0.75, -0.60, 0.60), clamp(H.rHandY * 0.75, -0.60, 0.60), clamp(H.rHandZ * 0.75, -0.50, 0.50), hw);
      }
      if (H.useLeft) {
        applyShanksHoldChar('lArmUp', clamp(H.lArmX * 0.85, -1.35, 0.85), clamp(H.lArmY * 0.85, -0.65, 0.65), clamp(H.lArmZ * 0.65, -0.55, 0.55), hw);
        applyShanksHoldChar('lArmLo', clamp(H.lElX * 0.80, -1.55, 0.25), clamp(H.lElY * 0.78, -0.65, 0.65), 0, hw);
        applyShanksHoldChar('lHand', clamp(H.lHandX * 0.80, -0.65, 0.65), clamp(H.lHandY * 0.80, -0.65, 0.65), clamp(H.lHandZ * 0.80, -0.55, 0.55), hw);
      }
    }

    // 5) Smooth Critically-Damped Additive Yonko Run/Sprint Posture, Head Horizon Lock, Turn Bank & Coat Billowing
    //    Strictly ONLY during ground locomotion run/sprint (NEVER during skills, attacks, postures, flying, jump, or hurt!)
    const isLocoRun = !inCombat && hurtT <= 0.04 && grounded && !flying && !gliding && !swimming &&
      !procPosture && !procEmote && landHoldT <= 0 && !isWalk && speed > 0.35 && procW < 0.5;
    const tgtLocoW = isLocoRun ? gait.weight : 0.0;
    // Native pl_shanks_hand01_run already pitches chest ~0.56 rad relative to idle_a while looking ~0.20 rad down:
    //  - In Run (sprint=0): ease spine -0.09 rad -> crisp athletic ~0.46-0.48 rad lean, lift neck+head -0.18 rad UP to level horizon!
    //  - In Sprint (sprint=1): drive spine +0.04 rad -> blazing ~0.59-0.61 rad Yonko sprint, lift neck+head -0.26 rad UP to level horizon!
    const tgtAddSpine = isLocoRun ? lerp(-0.09, 0.04, gait.sprint) : 0.0;
    const tgtAddHead = isLocoRun ? lerp(-0.18, -0.26, gait.sprint) : 0.0;
    const tgtCoatBillow = isLocoRun ? (0.09 * gait.run + 0.17 * gait.sprint) : 0.0;
    const rawTurnRate = Number.isFinite(p.turnRate) ? clamp(p.turnRate, -6, 6) : finite(extTurnRate, 0);
    const tgtBank = isLocoRun ? clamp(finite(extTurnBank, -rawTurnRate * 0.044), -0.24, 0.24) : 0.0;
    const tgtLook = isLocoRun ? clamp(rawTurnRate * 0.075, -0.26, 0.26) : 0.0;

    locoOverlayW = clamp(springDamp(locoOverlayW, tgtLocoW, blendVel, 'locoW', 0.090, safeDt), 0, 1);
    locoAddSpine = springDamp(locoAddSpine, tgtAddSpine, blendVel, 'addSpine', 0.095, safeDt);
    locoAddHead = springDamp(locoAddHead, tgtAddHead, blendVel, 'addHead', 0.088, safeDt);
    locoCoatBillow = clamp(springDamp(locoCoatBillow, tgtCoatBillow, blendVel, 'coatBillow', 0.10, safeDt), 0, 0.40);
    locoTurnBank = springDamp(locoTurnBank, tgtBank, blendVel, 'turnBank', 0.090, safeDt);
    locoTurnLook = springDamp(locoTurnLook, tgtLook, blendVel, 'turnLook', 0.085, safeDt);

    // Refresh character root frame once for zero-GC additive math & telemetry
    if (restRootObj && typeof restRootObj.updateWorldMatrix === 'function') {
      restRootObj.updateWorldMatrix(true, false);
      restRootObj.getWorldQuaternion(_shQRoot);
      _shQRootInv.copy(_shQRoot).invert();
    } else {
      _shQRoot.identity();
      _shQRootInv.identity();
    }

    if (locoOverlayW > 0.002 && procW < 0.5) {
      const lw = locoOverlayW * (1.0 - procW * 2.0);
      const spPitch = locoAddSpine * lw;
      const hdPitch = locoAddHead * lw;
      const bankR = locoTurnBank * lw;
      const lookY = locoTurnLook * lw;

      // Subtle run/sprint ground-clearance lift so pl_shanks_hand01_run boot toes stay cleanly >= -0.016m across 30/60/120 FPS
      if (bPelvis && bPelvis.position) {
        bPelvis.position.y += (0.014 * lw) / Math.max(0.05, pelvisYScale);
        bPelvis.updateMatrix();
        bPelvis.updateMatrixWorld(false);
      }

      // Apply top-down in character space so parent updates propagate cleanly to children
      applyShanksAdditive(bBelly, spPitch * 0.52, 0, bankR * 0.24);
      applyShanksAdditive(bChest, spPitch * 0.48, 0, bankR * 0.36);
      applyShanksAdditive(bNeck,  hdPitch * 0.54, lookY * 0.45, -bankR * 0.22);
      applyShanksAdditive(bHead,  hdPitch * 0.46, lookY * 0.55, -bankR * 0.30);

      // Heroic Yonko captain coat billowing backward proportional to run/sprint speed + slipstream wind flutter!
      const billow = locoCoatBillow * lw;
      if (billow > 0.002) {
        const w1 = Math.sin(safeT * 10.4) * (0.028 + 0.042 * gait.sprint) * lw;
        const w2 = Math.cos(safeT * 8.2 + 0.85) * (0.036 + 0.052 * gait.sprint) * lw;
        const flare = (0.04 + 0.065 * gait.sprint) * lw;
        const turnSway = bankR * 0.42;
        applyShanksAdditive(bCCort1, billow * 0.85 + w1 * 0.45, turnSway * 0.50, 0);
        applyShanksAdditive(bCCort2, billow * 0.72 + w2 * 0.65, turnSway * 0.75, 0);
        applyShanksAdditive(bCCort3, billow * 0.58 - w1 * 0.80, turnSway,        0);
        applyShanksAdditive(bLCort1, billow * 0.66 + w1 * 0.40, turnSway * 0.45,  flare);
        applyShanksAdditive(bLCort2, billow * 0.52 + w2 * 0.55, turnSway * 0.65,  flare * 0.75);
        applyShanksAdditive(bLCort3, billow * 0.40 - w1 * 0.65, turnSway * 0.85,  flare * 0.55);
        applyShanksAdditive(bRCort1, billow * 0.66 - w1 * 0.40, turnSway * 0.45, -flare);
        applyShanksAdditive(bRCort2, billow * 0.52 - w2 * 0.55, turnSway * 0.65, -flare * 0.75);
        applyShanksAdditive(bRCort3, billow * 0.40 + w1 * 0.65, turnSway * 0.85, -flare * 0.55);
        applyShanksAdditive(bFCortSup, billow * 0.32, 0, 0);
        applyShanksAdditive(bFCort1, billow * 0.44 + w1 * 0.25, 0, 0);
        applyShanksAdditive(bFCort2, billow * 0.34 + w2 * 0.35, 0, 0);
        applyShanksAdditive(bFCort3, billow * 0.24 - w1 * 0.40, 0, 0);
      }
    }

    if (bPelvis && bBelly && bChest) {
      _sQuatA.copy(bPelvis.quaternion).multiply(bBelly.quaternion).multiply(bChest.quaternion);
      lastSpinePitch = _sEuler.setFromQuaternion(_sQuatA, 'YXZ').x;
    }

    // Unified physically-grounded telemetry: totalTorsoLean (+ = forward) & headCounterPitch (- = upward compensation)
    if (procW > 0.5) {
      lastTotalTorsoLean = finite(procState.pelvisRx + procState.bellyRx + procState.chestRx, 0);
      lastHeadCounterPitch = finite(procState.neckRx, 0);
    } else if (walkStabW > 0.02) {
      lastTotalTorsoLean = finite(0.066 * walkStabW, 0);
      lastHeadCounterPitch = finite(-0.025 * walkStabW, 0);
    } else if (bChest && bHead) {
      bChest.updateWorldMatrix(true, false);
      bChest.getWorldQuaternion(_shQPar);
      _shQRel.copy(_shQRootInv).multiply(_shQPar).multiply(idleChestCharQInv);
      const chestLean = finite(_sEuler.setFromQuaternion(_shQRel, 'YXZ').x, 0);
      // Measure true head horizon pitch (+ = looking down, 0 = dead level, - = looking up) in character space
      bHead.updateWorldMatrix(true, false);
      bHead.getWorldQuaternion(_shQPar);
      _shQRel.copy(_shQRootInv).multiply(_shQPar);
      _sVecA.set(0, 0, 1).applyQuaternion(_shQRel);
      const headHorizonPitch = finite(Math.atan2(-_sVecA.y, Math.max(1e-4, Math.hypot(_sVecA.x, _sVecA.z))), 0);
      lastTotalTorsoLean = chestLean;
      lastHeadCounterPitch = finite(headHorizonPitch - chestLean, 0);
    } else {
      lastTotalTorsoLean = 0;
      lastHeadCounterPitch = 0;
    }
    lockRootMotion();
  }

  function updatePreview(poseName, _t, dt) {
    const safeDt = (Number.isFinite(dt) && dt > 0) ? Math.min(dt, MAX_STEP_DT) : 0;
    syncWeapons();
    mixerBlend = 1.0;
    walkStabW = 0.0;
    locoOverlayW = 0.0;
    locoAddSpine = 0.0;
    locoAddHead = 0.0;
    locoCoatBillow = 0.0;
    locoTurnBank = 0.0;
    locoTurnLook = 0.0;
    decayHeroGait(gait, 0);
    lastSpinePitch = 0.0;
    lastTotalTorsoLean = 0.0;
    lastHeadCounterPitch = 0.0;

    if (poseName === 'ready') {
      setFace('attack');
      setHand(false);
      playClip('pl_shanks_hand01_skill_a', { fade: 0.14, loop: true, timeScale: 1.0 });
    } else if (poseName === 'wave') {
      setFace('normal');
      setHand(true);
      playClip('pl_shanks_hand01_victory', { fade: 0.14, loop: true, timeScale: 1.0 });
    } else if (poseName === 'dance') {
      setFace('normal');
      setHand(false);
      playClip('pl_shanks_hand01_victory', { fade: 0.14, loop: true, timeScale: 1.1 });
    } else {
      setFace('normal');
      setHand(false);
      const idlePreview = actionsByName['pl_shanks_hand01_idlehome_a']
        ? 'pl_shanks_hand01_idlehome_a'
        : 'pl_shanks_hand01_idle_a';
      playClip(idlePreview, { fade: 0.14, loop: true, timeScale: 1.0 });
    }

    stepMixer(safeDt);
  }

  return {
    parts,
    mixer,
    actionsByName,
    clipByName,
    clipCount: allClips.length,
    weaponBone: bWeapon,
    leftHandBone: bLHand,
    rightHandBone: bRHand,
    worldJoint: bWorldJoint,
    gait,
    setFace,
    setHand,
    syncWeapons,
    setWeaponHiddenForProp,
    playClip,
    captureRestPose,
    updateInGame,
    updatePreview,
    getActiveClipName: () => activeName,
    getMixerBlend: () => mixerBlend,
    getSpinePitch: () => lastSpinePitch,
    getTotalTorsoLean: () => lastTotalTorsoLean,
    getHeadCounterPitch: () => lastHeadCounterPitch,
  };
}

/* ============================================================================
 * 4D. BLOOD-RED COMMANDER IGRIS RIG (SOLO LEVELING — LOD CULL, GREATSWORD, PLUME & CAPE)
 * ============================================================================ */

function countMeshTris(mesh) {
  if (!mesh || !mesh.geometry) return 0;
  const g = mesh.geometry;
  if (g.index && Number.isFinite(g.index.count)) return Math.floor(g.index.count / 3);
  const pos = g.attributes && g.attributes.position;
  return pos && Number.isFinite(pos.count) ? Math.floor(pos.count / 3) : 0;
}

function setupIgrisRig(THREE, model, hb, _entry) {
  ensureScratch(THREE);

  const culledMeshes = [];
  const visibleMeshes = [];
  let bodyMesh = null;
  let weaponMesh = null;
  let totalRawTris = 0;
  let keptTris = 0;

  // 1) Cull stacked duplicate LODs: hide Body0_NLOD1 (Object_13), Lowmesh0 (Object_15) & Weapon0_NLOD1 (Object_18)
  // Keep ONLY Body0_NLOD0 (Object_11) + Weapon0_NLOD0 (IgrisBoss_Weapon0_NLOD0_ShadowIgris_Body0_0)!
  const hiddenContainers = [];
  model.traverse((obj) => {
    if (!obj) return;
    const nm = String(obj.name || '');
    const low = nm.toLowerCase();
    const parLow = String((obj.parent && obj.parent.name) || '').toLowerCase();

    if (low === 'object_18') {
      hiddenContainers.push(obj);
    }

    if (!obj.isMesh) return;
    const tris = countMeshTris(obj);
    totalRawTris += tris;

    const isWeaponNlod1 = low.includes('weapon0_nlod1') || parLow === 'object_18';
    const isWeaponNlod0 = !isWeaponNlod1 && (low.includes('weapon0_nlod0') || parLow === 'object_16');
    const isBodyDupLod = (
      low === 'object_13' ||
      low === 'object_15' ||
      low.includes('body0_nlod1') ||
      low.includes('lowmesh0') ||
      low.includes('lowmesh') ||
      (low.includes('nlod1') && !isWeaponNlod0)
    );

    if (isBodyDupLod || isWeaponNlod1) {
      obj.visible = false;
      obj.castShadow = false;
      obj.receiveShadow = false;
      culledMeshes.push(obj);
      return;
    }

    obj.visible = true;
    obj.castShadow = true;
    obj.receiveShadow = true;
    obj.frustumCulled = false;
    visibleMeshes.push(obj);
    keptTris += tris;

    if (isWeaponNlod0) {
      weaponMesh = obj;
    } else if (!bodyMesh || low === 'object_11' || low.includes('body0_nlod0')) {
      bodyMesh = obj;
    }
  });

  for (let i = 0; i < hiddenContainers.length; i++) {
    hiddenContainers[i].visible = false;
  }

  // 2) Discover key weapon socket, hands, 30 real Biped finger bones, head, 10-bone helmet plume, 3-chain knight cape & shoulder pauldrons
  let propSocket = null;
  let lHandBone = hb && hb.leftHand ? hb.leftHand : null;
  let rHandBone = hb && hb.rightHand ? hb.rightHand : null;
  let headBone = hb && hb.head ? hb.head : null;
  let weaponTipNode = null;

  const plumeRaw = [];
  const capeCenterRaw = [];
  const capeLeftRaw = [];
  const capeRightRaw = [];
  const pauldronBones = [];
  // Order: [index(1), middle(2), ring(3), little(4), thumb(0)] x 3 phalanges (strictly skipping *_0 duplicates!)
  const fingerMapL = [new Array(3), new Array(3), new Array(3), new Array(3), new Array(3)];
  const fingerMapR = [new Array(3), new Array(3), new Array(3), new Array(3), new Array(3)];

  model.traverse((node) => {
    if (!node || !node.name) return;
    const nm = node.name;
    const low = nm.toLowerCase();
    // Skip Sketchfab duplicate leaf nodes (*_0) and end nubs (*Nub*)
    if (/_\d+_0$/.test(nm) || /_0_0$/.test(nm) || /nub/i.test(low)) return;

    if (!propSocket && (nm === 'Bip001_Prop1_068' || /bip001_prop1|prop1/i.test(low))) {
      propSocket = node;
    } else if (nm === 'Bip001_L_Hand_024') {
      lHandBone = node;
    } else if (nm === 'Bip001_R_Hand_067') {
      rHandBone = node;
    } else if (nm === 'Bip001_Head_047') {
      headBone = node;
    } else if (!weaponTipNode && /fx_point_r_weapon/i.test(low)) {
      weaponTipNode = node;
    }

    // 30 real Biped finger bones: Bip001_L/R_Finger[0..4][|1|2]_### (0=thumb, 1=index, 2=middle, 3=ring, 4=little)
    const fm = /^Bip001_([LR])_Finger([0-4])([12]?)_\d+$/i.exec(nm);
    if (fm && node.quaternion) {
      const fSide = fm[1].toUpperCase();
      const fNum = parseInt(fm[2], 10);
      const segIdx = fm[3] === '' ? 0 : parseInt(fm[3], 10);
      const chainIdx = fNum === 0 ? 4 : (fNum - 1);
      const targetMap = fSide === 'L' ? fingerMapL : fingerMapR;
      if (!targetMap[chainIdx][segIdx]) {
        targetMap[chainIdx][segIdx] = { bone: node, bindLocalQ: node.quaternion.clone() };
      }
      return;
    }

    // 10-bone Helmet Plume: Bip001_Ponytail1_048 .. Bip001_Ponytail19_057
    const pm = /^Bip001_Ponytail(\d+)/i.exec(nm) || /ponytail(\d+)/i.exec(nm);
    if (pm) {
      const idxNum = parseInt(pm[1], 10);
      const order = idxNum === 1 ? 0 : (idxNum >= 11 ? idxNum - 10 : idxNum);
      plumeRaw.push({ bone: node, order });
      return;
    }

    // 3-Chain Knight Cape: Xtra01 (center), Xtra02 (left), Xtra02Opp (right)
    const c1 = /^Bip001_Xtra01(?:0(\d))?_/i.exec(nm);
    if (c1) {
      capeCenterRaw.push({ bone: node, order: c1[1] ? parseInt(c1[1], 10) : 1 });
      return;
    }
    const c2l = /^Bip001_Xtra02(?:0(\d))?_/i.exec(nm);
    if (c2l) {
      capeLeftRaw.push({ bone: node, order: c2l[1] ? parseInt(c2l[1], 10) : 1 });
      return;
    }
    const c2r = /^Bip001_Xtra02Opp(?:0(\d))?_/i.exec(nm);
    if (c2r) {
      capeRightRaw.push({ bone: node, order: c2r[1] ? parseInt(c2r[1], 10) : 1 });
      return;
    }

    // Shoulder Pauldrons: Xtra03 (L) & Xtra03Opp (R)
    if (/^Bip001_Xtra03(?:Opp)?_/i.test(nm)) {
      pauldronBones.push({ bone: node, side: /opp/i.test(nm) ? -1 : 1 });
    }
  });

  plumeRaw.sort((a, b) => a.order - b.order);
  capeCenterRaw.sort((a, b) => a.order - b.order);
  capeLeftRaw.sort((a, b) => a.order - b.order);
  capeRightRaw.sort((a, b) => a.order - b.order);

  const plumeBones = plumeRaw.map((x) => x.bone);
  const capeChains = [
    { name: 'center', phaseOff: 0.0, side: 0, bones: capeCenterRaw.map((x) => x.bone) },
    { name: 'left',   phaseOff: 0.52, side: 1, bones: capeLeftRaw.map((x) => x.bone) },
    { name: 'right',  phaseOff: -0.52, side: -1, bones: capeRightRaw.map((x) => x.bone) },
  ];
  const fingersL = fingerMapL.map((ch) => ch.filter(Boolean));
  const fingersR = fingerMapR.map((ch) => ch.filter(Boolean));
  const handStateL = createSmoothHandState('igris', 'relax', 0.32);
  const handStateR = createSmoothHandState('igris', 'grip', 0.90);

  // 3) Reparent detached Greatsword (Weapon0_NLOD0 / Object_16) onto right-hand socket bone
  //    (Bip001_Prop1_068, fallback Bip001_R_Hand_067), zeroing out its raw [1.0055, 0.3029, 0] floating offset!
  const weaponSocket = propSocket || rHandBone || null;
  let swordReparented = false;
  if (weaponMesh && weaponSocket) {
    const oldParent = weaponMesh.parent;
    model.updateMatrixWorld(true);

    if (weaponSocket === propSocket && rHandBone && propSocket.parent === rHandBone) {
      // Move Bip001_Prop1_068 from its detached floor bind offset [0.0548, 1.8794, 0.1987] cleanly into Igris's right fist palm!
      propSocket.position.set(0.099, -0.003, 0.0143);
      // Orient +Z (blade axis) naturally forward & slightly downward/outward, +X (crossguard/edge) vertical, +Y (blade flat) sideways
      const zAxis = new THREE.Vector3(-0.16, -0.22, 0.96).normalize();
      const yAxis = new THREE.Vector3().crossVectors(zAxis, new THREE.Vector3(0, 1, 0)).normalize();
      const xAxis = new THREE.Vector3().crossVectors(yAxis, zAxis).normalize();
      const basisMat = new THREE.Matrix4().makeBasis(xAxis, yAxis, zAxis);
      const targetWQ = new THREE.Quaternion().setFromRotationMatrix(basisMat);
      const handWQ = new THREE.Quaternion();
      rHandBone.getWorldQuaternion(handWQ);
      propSocket.quaternion.copy(handWQ).invert().multiply(targetWQ);
      propSocket.scale.set(1, 1, 1);
    }

    weaponSocket.add(weaponMesh);
    weaponMesh.position.set(0, 0, 0);
    weaponMesh.rotation.set(0, 0, 0);
    weaponMesh.quaternion.identity();
    weaponMesh.scale.set(1, 1, 1);
    weaponMesh.visible = true;
    swordReparented = true;

    if (oldParent && oldParent !== weaponSocket && oldParent !== model) {
      oldParent.position.set(0, 0, 0);
      oldParent.rotation.set(0, 0, 0);
      if (!oldParent.children || oldParent.children.length === 0) {
        oldParent.visible = false;
      }
    }
    model.updateMatrixWorld(true);
  }

  // 4) Anime Blood-Red Knight Material Polish (dark metallic armor + crimson-violet cel-rim highlight, 0 pow!)
  const igrisUniforms = {
    uIgrisCombatGlow: { value: 0.0 },
    uIgrisTime: { value: 0.0 },
  };
  const seenMats = new Set();
  for (let i = 0; i < visibleMeshes.length; i++) {
    const mesh = visibleMeshes[i];
    const mats = Array.isArray(mesh.material) ? mesh.material : (mesh.material ? [mesh.material] : []);
    for (let j = 0; j < mats.length; j++) {
      const m = mats[j];
      if (!m || seenMats.has(m)) continue;
      seenMats.add(m);
      if (m.map) {
        if (THREE.SRGBColorSpace && m.map.colorSpace !== THREE.SRGBColorSpace) {
          m.map.colorSpace = THREE.SRGBColorSpace;
        }
        m.map.anisotropy = 8;
      }
      if (m.normalMap) m.normalMap.anisotropy = 8;
      if (m.isMeshStandardMaterial) {
        m.metalness = 0.56;
        m.roughness = 0.44;
        m.envMapIntensity = 1.05;
        if (!m.userData) m.userData = {};
        if (!m.userData._igrisCelApplied) {
          m.userData._igrisCelApplied = true;
          m.customProgramCacheKey = () => 'igris_knight_cel_v1';
          m.onBeforeCompile = (shader) => {
            shader.uniforms.uIgrisCombatGlow = igrisUniforms.uIgrisCombatGlow;
            shader.uniforms.uIgrisTime = igrisUniforms.uIgrisTime;
            shader.vertexShader = shader.vertexShader
              .replace(
                '#include <common>',
                `#include <common>
varying vec3 vIgrisUpV;
varying vec3 vIgrisSunV;`
              )
              .replace(
                '#include <project_vertex>',
                `vec3 igUpRaw = (viewMatrix * vec4(0.0, 1.0, 0.0, 0.0)).xyz;
float igUpLen = length(igUpRaw);
vIgrisUpV = igUpLen > 0.0001 ? (igUpRaw / igUpLen) : vec3(0.0, 1.0, 0.0);
vec3 igSunRaw = (viewMatrix * vec4(0.38, 0.74, 0.56, 0.0)).xyz;
float igSunLen = length(igSunRaw);
vIgrisSunV = igSunLen > 0.0001 ? (igSunRaw / igSunLen) : vec3(0.38, 0.74, 0.56);
#include <project_vertex>`
              );
            shader.fragmentShader = shader.fragmentShader
              .replace(
                '#include <common>',
                `#include <common>
uniform float uIgrisCombatGlow;
uniform float uIgrisTime;
varying vec3 vIgrisUpV;
varying vec3 vIgrisSunV;`
              )
              .replace(
                '#include <opaque_fragment>',
                `{
  vec3 igN = normalize(normal);
  vec3 igV = normalize(vViewPosition);
  vec3 igUp = normalize(vIgrisUpV);
  vec3 igSun = normalize(vIgrisSunV);
  float igNdv = clamp(abs(dot(igN, igV)), 0.0, 1.0);
  float igFres = 1.0 - igNdv;
  float igFres2 = igFres * igFres;
  float igFres4 = igFres2 * igFres2;
  float igNds = dot(igN, igSun);
  float igNdu = dot(igN, igUp);
  vec3 igHalf = normalize(igV + igSun);
  float igNdh = clamp(dot(igN, igHalf), 0.0, 1.0);
  float igNdh2 = igNdh * igNdh;
  float igNdh4 = igNdh2 * igNdh2;
  float igCelLit = smoothstep(-0.12, 0.24, igNds);
  float igRedMask = smoothstep(0.06, 0.24, diffuseColor.r - max(diffuseColor.g, diffuseColor.b));
  float igRimGate = smoothstep(-0.24, 0.56, igNds) * 0.58 + 0.42;
  float igRim = smoothstep(0.18, 0.68, igFres4) * igRimGate;
  float igPulse = 0.88 + 0.12 * sin(uIgrisTime * 3.4);
  vec3 igRimCol = mix(vec3(0.96, 0.14, 0.26), vec3(0.54, 0.22, 1.0), smoothstep(-0.4, 0.65, -igNdu) * (0.35 + 0.45 * uIgrisCombatGlow));
  outgoingLight *= mix(0.86, 1.12, igCelLit);
  outgoingLight += vec3(0.24, 0.03, 0.06) * igRedMask * (0.28 + 0.42 * igCelLit + 0.38 * uIgrisCombatGlow);
  outgoingLight += vec3(0.76, 0.80, 0.94) * (igNdh4 * igNdh2) * (1.0 - igRedMask * 0.65) * 0.34;
  outgoingLight += igRimCol * igRim * (0.42 + 0.52 * uIgrisCombatGlow) * igPulse;
}
#include <opaque_fragment>`
              );
          };
          m.needsUpdate = true;
        }
      }
    }
  }

  // 5) Glowing Crimson Visor Eyes + Subtle Greatsword Blood-Violet Aura Strip (ANGLE-safe, 0 pow!)
  const ownedGeos = [];
  const ownedMats = [];
  let visorGroup = null;
  let visorMat = null;
  let bladeAuraGroup = null;
  let bladeAuraMat = null;

  if (headBone) {
    visorGroup = new THREE.Group();
    visorGroup.name = 'igris_visor_eyes';
    visorGroup.userData = { isAnimeAccent: true };
    const eyeGeo = new THREE.PlaneGeometry(0.062, 0.028);
    ownedGeos.push(eyeGeo);
    visorMat = new THREE.ShaderMaterial({
      name: 'igris_crimson_visor_mat',
      vertexShader: HERO_GLINT_VERT,
      fragmentShader: HERO_GLINT_FRAG,
      uniforms: {
        uColor: { value: new THREE.Color().setRGB(1.0, 0.12, 0.24) },
        uCore: { value: new THREE.Color().setRGB(1.0, 0.82, 0.88) },
        uIntensity: { value: 0.88 },
        uTime: { value: 0 },
      },
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
    });
    ownedMats.push(visorMat);

    // Bip001_Head_047 local frame: X = world +Y (up), Y = world +Z (forward), Z = world +X (left).
    // Align plane local X -> parent +Z (world +X horizontal), local Y -> parent +X (world +Y up), local Z -> parent +Y (world +Z forward).
    const eyeBasis = new THREE.Matrix4().makeBasis(
      new THREE.Vector3(0, 0, 1),
      new THREE.Vector3(1, 0, 0),
      new THREE.Vector3(0, 1, 0)
    );
    const eyeBaseQ = new THREE.Quaternion().setFromRotationMatrix(eyeBasis);
    const eyeTiltQ = new THREE.Quaternion();
    const eyeCoords = [
      [0.0214, 0.1063,  0.032],
      [0.0214, 0.1063, -0.032],
    ];
    for (let e = 0; e < 2; e++) {
      const em = new THREE.Mesh(eyeGeo, visorMat);
      em.name = e === 0 ? 'igris_visor_eye_L' : 'igris_visor_eye_R';
      em.position.set(eyeCoords[e][0], eyeCoords[e][1], eyeCoords[e][2]);
      eyeTiltQ.setFromAxisAngle(_sVecA.set(0, 0, 1), e === 0 ? -0.14 : 0.14);
      em.quaternion.copy(eyeBaseQ).multiply(eyeTiltQ);
      em.castShadow = false;
      em.receiveShadow = false;
      em.frustumCulled = false;
      em.renderOrder = 6;
      em.userData = { isAnimeAccent: true };
      visorGroup.add(em);
    }
    headBone.add(visorGroup);
  }

  if (weaponSocket && weaponMesh) {
    bladeAuraGroup = new THREE.Group();
    bladeAuraGroup.name = 'igris_blade_aura';
    bladeAuraGroup.userData = { isAnimeAccent: true };
    const auraGeo = new THREE.PlaneGeometry(0.28, 1.92);
    ownedGeos.push(auraGeo);
    bladeAuraMat = new THREE.ShaderMaterial({
      name: 'igris_blade_aura_mat',
      vertexShader: HERO_GLINT_VERT,
      fragmentShader: HAKI_BLADE_FRAG,
      uniforms: {
        uTime: { value: 0 },
        uIntensity: { value: 0.24 },
        uCrimson: { value: new THREE.Color().setRGB(1.0, 0.12, 0.26) },
        uAmber: { value: new THREE.Color().setRGB(0.62, 0.22, 1.0) },
      },
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
    });
    ownedMats.push(bladeAuraMat);

    // Crossed glowing crimson-violet planes aligned cleanly along Weapon0_NLOD0 +Z blade axis (z=0.22..2.14)
    for (let pIdx = 0; pIdx < 2; pIdx++) {
      const bm = new THREE.Mesh(auraGeo, bladeAuraMat);
      bm.name = `igris_blade_aura_${pIdx}`;
      bm.position.set(0, 0, 1.18);
      bm.rotation.set(HALF_PI, 0, pIdx === 0 ? 0 : HALF_PI);
      bm.castShadow = false;
      bm.receiveShadow = false;
      bm.frustumCulled = false;
      bm.renderOrder = 5;
      bm.userData = { isAnimeAccent: true };
      bladeAuraGroup.add(bm);
    }
    weaponSocket.add(bladeAuraGroup);
  }

  // 6) Bind-pose rest frames for procedural plume (10 bones), cape (3 chains) & pauldrons (captured post-normalization!)
  let plumeFrames = [];
  let capeChainFrames = [];
  let pauldronFrames = [];

  function makeFrame(bone) {
    if (!bone || !bone.quaternion) return null;
    const parentQ = new THREE.Quaternion();
    if (bone.parent && typeof bone.parent.getWorldQuaternion === 'function') {
      bone.parent.getWorldQuaternion(parentQ);
    }
    return {
      bone,
      restQ: bone.quaternion.clone(),
      parentQ,
      parentQInv: parentQ.clone().invert(),
    };
  }

  function captureRestFrames(rootNode) {
    if (rootNode) rootNode.updateMatrixWorld(true);
    plumeFrames = [];
    for (let i = 0; i < plumeBones.length; i++) {
      const fr = makeFrame(plumeBones[i]);
      if (fr) plumeFrames.push(fr);
    }
    capeChainFrames = [];
    for (let c = 0; c < capeChains.length; c++) {
      const ch = capeChains[c];
      const frs = [];
      for (let i = 0; i < ch.bones.length; i++) {
        const fr = makeFrame(ch.bones[i]);
        if (fr) frs.push(fr);
      }
      capeChainFrames.push({ name: ch.name, phaseOff: ch.phaseOff, side: ch.side, frames: frs });
    }
    pauldronFrames = [];
    for (let i = 0; i < pauldronBones.length; i++) {
      const fr = makeFrame(pauldronBones[i].bone);
      if (fr) pauldronFrames.push({ frame: fr, side: pauldronBones[i].side });
    }
    // Calibrate all 30 real Biped finger bones in pristine normalized bind pose, then settle R-hand into natural greatsword grip!
    for (let fi = 0; fi < 5; fi++) {
      for (let seg = 0; seg < fingersL[fi].length; seg++) {
        fingersL[fi][seg].bindLocalQ.copy(fingersL[fi][seg].bone.quaternion);
      }
      for (let seg = 0; seg < fingersR[fi].length; seg++) {
        fingersR[fi][seg].bindLocalQ.copy(fingersR[fi][seg].bone.quaternion);
      }
    }
    if (lHandBone) calibrateHandAxes(THREE, lHandBone, fingersL, 1);
    if (rHandBone) calibrateHandAxes(THREE, rHandBone, fingersR, -1);
    applySmoothHandPose(fingersL, handStateL);
    applySmoothHandPose(fingersR, handStateR);
  }

  // Zero-GC smoothed dynamic cloth/plume simulation state
  const sim = {
    windPhase: 0,
    speedW: 0,
    sprintW: 0,
    airW: 0,
    fallW: 0,
    atkW: 0,
    turnW: 0,
    combatGlow: 0,
    prevFace: 0,
    hasPrevFace: false,
    weaponHidden: false,
  };

  function setWeaponHidden(hidden) {
    const h = !!hidden;
    sim.weaponHidden = h;
    if (weaponMesh) weaponMesh.visible = !h;
    if (bladeAuraGroup) bladeAuraGroup.visible = !h;
  }

  function update(dt, t, P, previewPose) {
    ensureScratch(THREE);
    const safeDt = (Number.isFinite(dt) && dt > 0) ? Math.min(dt, 0.05) : 0;
    const safeT = finite(t, 0);
    const p = P || {};

    const isPreview = typeof previewPose === 'string' && previewPose.length > 0;
    const speed = isPreview ? (previewPose === 'dance' ? 4.8 : (previewPose === 'ready' ? 2.4 : 0)) : Math.max(0, finite(p.speed, 0));
    const sprinting = !isPreview && (!!p.sprinting || speed > 8.2 || finite(p.dash, 0) > 0);
    const grounded = isPreview ? true : (p.grounded !== false);
    const flying = !isPreview && !!(p.flying || p.gliding);
    const vy = isPreview ? 0 : finite(p.vy, 0);
    const atkActive = isPreview
      ? (previewPose === 'ready')
      : (finite(p.atk, 0) > 0 || finite(p.spin, 0) > 0 || finite(p.wave, 0) > 0 || finite(p.ult, 0) > 0 || finite(p.igrisSkillT, 0) > 0 || finite(p.dash, 0) > 0);

    let yawVel = 0;
    if (!isPreview) {
      const curFace = finite(p.face, 0);
      if (typeof p.turnRate === 'number' && Number.isFinite(p.turnRate) && Math.abs(p.turnRate) > 1e-4) {
        yawVel = clamp(p.turnRate, -6, 6);
      } else if (sim.hasPrevFace && safeDt > 0.0005) {
        let df = (curFace - sim.prevFace) % TAU;
        if (df > Math.PI) df -= TAU;
        else if (df < -Math.PI) df += TAU;
        yawVel = clamp(df / safeDt, -8, 8);
      }
      sim.prevFace = curFace;
      sim.hasPrevFace = true;
    }

    const tgtSpeedW = clamp(speed / 7.2, 0, 1.45);
    const tgtSprintW = sprinting ? 1.0 : clamp((speed - 6.0) / 4.5, 0, 1.0);
    const tgtAirW = (!grounded || flying) ? 1.0 : 0.0;
    const tgtFallW = (!grounded && vy < -0.5) ? clamp(-vy / 12.0, 0, 1.0) : 0.0;
    const tgtAtkW = atkActive ? 1.0 : 0.0;
    const tgtTurnW = clamp(yawVel * 0.22, -1.0, 1.0);
    const tgtCombatGlow = clamp((atkActive ? 1.0 : 0.0) + tgtSprintW * 0.35 + (isPreview && previewPose === 'ready' ? 0.85 : 0), 0, 1);

    sim.speedW = damp(sim.speedW, tgtSpeedW, 8.5, safeDt);
    sim.sprintW = damp(sim.sprintW, tgtSprintW, 7.5, safeDt);
    sim.airW = damp(sim.airW, tgtAirW, 9.0, safeDt);
    sim.fallW = damp(sim.fallW, tgtFallW, 9.0, safeDt);
    sim.atkW = damp(sim.atkW, tgtAtkW, 12.0, safeDt);
    sim.turnW = damp(sim.turnW, tgtTurnW, 9.0, safeDt);
    sim.combatGlow = damp(sim.combatGlow, tgtCombatGlow, 7.0, safeDt);

    const blend = expAlpha(14, safeDt);
    const windFreq = 2.6 + sim.speedW * 3.8 + sim.sprintW * 2.4 + sim.atkW * 2.6;
    sim.windPhase += safeDt * windFreq;

    // A) 10-Bone Crimson Helmet Plume (Ponytail1..19) — fluid traveling banner wave
    const pCount = plumeFrames.length;
    if (pCount > 0) {
      const invMax = pCount > 1 ? 1 / (pCount - 1) : 1;
      for (let i = 0; i < pCount; i++) {
        const u = i * invMax;
        // Root stays anchored to helmet crest while mid-to-tip billows freely
        const flex = 0.14 + 0.86 * (u * (0.45 + 0.55 * u));
        const ph = sim.windPhase - i * 0.44;
        const wSin = Math.sin(ph);
        const wCos = Math.cos(ph * 0.78 + 0.4);

        // Upper crest (i < 4) arches up-back (-rx tilts back), trailing tail (i >= 4) lifts smoothly back (+rx lifts away from back)
        const dirSign = i < 4 ? -0.45 : 1.0;
        const liftBack = dirSign * (0.04 + 0.18 * sim.speedW + 0.14 * sim.sprintW + 0.22 * sim.fallW + 0.12 * sim.atkW) * flex;
        const pitchWave = wSin * (0.045 + 0.085 * sim.speedW + 0.065 * sim.sprintW + 0.07 * sim.atkW) * flex;
        const rx = clamp(liftBack + pitchWave, -0.52, 0.58);

        const swayLat = (wCos * (0.055 + 0.095 * sim.speedW + 0.08 * sim.atkW) - sim.turnW * 0.18) * flex;
        const ry = clamp(swayLat, -0.48, 0.48);
        const rz = clamp(-swayLat * 0.55 + Math.sin(ph * 1.15) * 0.04 * flex, -0.38, 0.38);

        applyGLBBoneCharDelta(plumeFrames[i], rx, ry, rz, blend);
      }
    }

    // B) 3-Chain Flowing Knight Cape (Xtra01 center, Xtra02 left, Xtra02Opp right)
    for (let c = 0; c < capeChainFrames.length; c++) {
      const chain = capeChainFrames[c];
      const frs = chain.frames;
      const n = frs.length;
      if (n === 0) continue;
      const invN = n > 1 ? 1 / (n - 1) : 1;
      const sideSign = chain.side;

      for (let i = 0; i < n; i++) {
        const u = i * invN;
        const flex = 0.22 + 0.78 * u;
        const ph = sim.windPhase * 0.92 - i * 0.54 + chain.phaseOff;
        const wSin = Math.sin(ph);
        const wCos = Math.cos(ph * 0.85);

        // +rx sweeps downward-hanging cape cleanly BACKWARD (-Z), never clipping into legs!
        const backStream = (0.04 + 0.22 * sim.speedW + 0.16 * sim.sprintW + 0.24 * sim.fallW + 0.14 * sim.airW + 0.16 * sim.atkW) * flex;
        const billow = wSin * (0.04 + 0.075 * sim.speedW + 0.06 * sim.sprintW + 0.065 * sim.atkW) * flex;
        const rx = clamp(backStream + billow, -0.10, 0.62);

        // Outer left/right edges flare outward gently in wind & turns
        const flareOut = sideSign * (0.02 + 0.06 * sim.speedW + 0.08 * sim.atkW) * flex;
        const ry = clamp(wCos * (0.035 + 0.055 * sim.speedW) * flex - sim.turnW * 0.15 * flex, -0.36, 0.36);
        const rz = clamp(flareOut + wCos * 0.03 * flex - sim.turnW * 0.10 * flex, -0.34, 0.34);

        applyGLBBoneCharDelta(frs[i], rx, ry, rz, blend);
      }
    }

    // C) Subtle Shoulder Pauldrons lift reacting to sprint & attacks
    for (let i = 0; i < pauldronFrames.length; i++) {
      const pf = pauldronFrames[i];
      const liftZ = pf.side * (0.04 * sim.speedW + 0.10 * sim.atkW + Math.sin(safeT * 2.4) * 0.015);
      applyGLBBoneCharDelta(pf.frame, 0, 0, clamp(liftZ, -0.22, 0.22), blend);
    }

    // C2) 30 Real Biped Finger Bones — zero-GC staggered smooth spring cascade!
    //     Right hand defaults to tight natural greatsword 'grip' when holding his sword;
    //     Left hand breathes organically in knight 'relax' & clenches smoothly into 'fist' during combat/sprint!
    let signR = sim.weaponHidden ? 'relax' : 'grip';
    let signL = 'relax';
    let rFist = sim.weaponHidden ? 0.28 : 0.90;
    let lFist = clamp(0.28 + 0.14 * sim.speedW, 0.20, 0.56);

    if (isPreview) {
      if (previewPose === 'ready') {
        signL = 'fist';
        lFist = 0.96;
      } else if (previewPose === 'wave') {
        signL = 'open';
        lFist = 0.10;
      }
    } else {
      if (atkActive || sprinting) {
        signL = 'fist';
        lFist = 0.96;
      }
      const hp = (!atkActive && p.holdPose && p.holdPose.active && finite(p.holdPose.blend, 0) > 0.05)
        ? p.holdPose
        : null;
      if (hp) {
        if (typeof hp.gestureR === 'string' && HAND_GESTURE_SET.has(hp.gestureR)) {
          signR = hp.gestureR;
        } else if (hp.kind === 'sip' || hp.kind === 'lantern') {
          signR = 'pinch';
        } else if (hp.kind === 'carry') {
          signR = 'carry';
        } else if (hp.kind === 'orb') {
          signR = 'cup';
        } else if (hp.kind === 'umbrella' || hp.kind === 'grip') {
          signR = 'grip';
        }
        if (typeof hp.gestureL === 'string' && HAND_GESTURE_SET.has(hp.gestureL)) {
          signL = hp.gestureL;
        } else if (hp.hand === 'both' || hp.kind === 'carry') {
          signL = 'carry';
        } else if (hp.kind === 'orb') {
          signL = 'cup';
        }
      }
      if (typeof p.handSignR === 'string' && HAND_GESTURE_SET.has(p.handSignR)) {
        signR = p.handSignR;
      }
      if (typeof p.handSignL === 'string' && HAND_GESTURE_SET.has(p.handSignL)) {
        signL = p.handSignL;
      }
      if (Number.isFinite(p.rFist)) rFist = clamp(p.rFist, 0, 1);
      if (Number.isFinite(p.lFist)) lFist = clamp(p.lFist, 0, 1);
    }

    stepSmoothHandState(handStateR, rFist, signR, safeDt, safeT);
    stepSmoothHandState(handStateL, lFist, signL, safeDt, safeT);
    applySmoothHandPose(fingersR, handStateR);
    applySmoothHandPose(fingersL, handStateL);

    // D) Update Armor Cel-Rim Glow, Crimson Visor Eyes & Greatsword Aura
    igrisUniforms.uIgrisCombatGlow.value = sim.combatGlow;
    igrisUniforms.uIgrisTime.value = safeT;
    if (visorMat) {
      visorMat.uniforms.uTime.value = safeT;
      visorMat.uniforms.uIntensity.value = lerp(0.86, 1.58, sim.combatGlow);
    }
    if (bladeAuraMat) {
      bladeAuraMat.uniforms.uTime.value = safeT;
      bladeAuraMat.uniforms.uIntensity.value = lerp(0.24, 0.92, sim.combatGlow);
    }
  }

  let disposed = false;
  function dispose() {
    if (disposed) return;
    disposed = true;
    if (visorGroup && visorGroup.parent) visorGroup.parent.remove(visorGroup);
    if (bladeAuraGroup && bladeAuraGroup.parent) bladeAuraGroup.parent.remove(bladeAuraGroup);
    for (let i = 0; i < ownedGeos.length; i++) {
      try { ownedGeos[i]?.dispose?.(); } catch (_e) { /* noop */ }
    }
    for (let i = 0; i < ownedMats.length; i++) {
      try { ownedMats[i]?.dispose?.(); } catch (_e) { /* noop */ }
    }
    ownedGeos.length = 0;
    ownedMats.length = 0;
  }

  return {
    bodyMesh,
    weaponMesh,
    weaponSocket,
    weaponTipNode,
    lHandBone,
    rHandBone,
    headBone,
    culledMeshes,
    visibleMeshes,
    plumeBones,
    capeChains,
    pauldronBones,
    fingersL,
    fingersR,
    handStateL,
    handStateR,
    visorGroup,
    bladeAuraGroup,
    swordReparented,
    stats: {
      totalRawTris,
      keptTris,
      culledTris: totalRawTris - keptTris,
      culledCount: culledMeshes.length,
      visibleCount: visibleMeshes.length,
      plumeBoneCount: plumeBones.length,
      capeChainCount: capeChains.filter((c) => c.bones.length > 0).length,
      capeBoneCount: capeChains.reduce((acc, c) => acc + c.bones.length, 0),
      fingerBoneCount: fingersL.reduce((acc, c) => acc + c.length, 0) + fingersR.reduce((acc, c) => acc + c.length, 0),
    },
    captureRestFrames,
    setWeaponHidden,
    setWeaponHiddenForProp: setWeaponHidden,
    update,
    dispose,
  };
}

/* ============================================================================
 * 5. UNIVERSAL .VRM + .GLB AVATAR LOADER
 * ============================================================================ */

function buildVRMHandle(THREE, gltf, vrm, vm, entry, ctx) {
  const VRMUtils = vm && vm.VRMUtils ? vm.VRMUtils : null;
  if (VRMUtils) {
    if (typeof VRMUtils.removeUnnecessaryVertices === 'function') {
      try { VRMUtils.removeUnnecessaryVertices(gltf.scene); } catch (_e) { /* noop */ }
    }
    if (typeof VRMUtils.combineSkeletons === 'function') {
      try { VRMUtils.combineSkeletons(gltf.scene); } catch (_e) { /* noop */ }
    }
  }

  const isV0 = vrm.meta?.metaVersion === '0';
  if (isV0 && VRMUtils && typeof VRMUtils.rotateVRM0 === 'function') {
    VRMUtils.rotateVRM0(vrm);
  }

  vrm.scene.traverse((o) => {
    if (o && o.isMesh) {
      const isFace = (o.name || '').toLowerCase().includes('face');
      o.castShadow = true;
      o.receiveShadow = !isFace;
      o.frustumCulled = false;
    }
  });

  if (typeof ctx.enhanceVRMTextures === 'function') {
    try { ctx.enhanceVRMTextures(vrm.scene); } catch (_e) { /* noop */ }
  }

  vrm.scene.updateMatrixWorld(true);

  // Extract full humanoid + finger bone map (safely null if missing on custom VRMs)
  const hb = {};
  const hum = vrm.humanoid;
  const getBone = hum && typeof hum.getNormalizedBoneNode === 'function'
    ? (n) => hum.getNormalizedBoneNode(n) || null
    : () => null;
  for (let i = 0; i < VRM_BONE_NAMES.length; i++) {
    const nm = VRM_BONE_NAMES[i];
    hb[nm] = getBone(nm);
  }

  // Normalized bounding box: scale cleanly to targetHeight, center X/Z, ground feet flush at y = 0
  const targetHeight = (entry && Number.isFinite(entry.targetHeight) && entry.targetHeight > 0.2)
    ? entry.targetHeight
    : 1.74;
  const box = new THREE.Box3().setFromObject(vrm.scene);
  const rawSpan = (!box.isEmpty() && Number.isFinite(box.max.y - box.min.y))
    ? (box.max.y - box.min.y)
    : targetHeight;
  const hRaw = Math.max(0.4, rawSpan);
  const sc = finite(targetHeight / hRaw, 1);

  vrm.scene.scale.setScalar(sc);
  vrm.scene.updateMatrixWorld(true);

  const box2 = new THREE.Box3().setFromObject(vrm.scene);
  const center = new THREE.Vector3();
  if (!box2.isEmpty()) {
    box2.getCenter(center);
  }
  const baseX = Number.isFinite(center.x) ? -center.x : 0;
  const baseZ = Number.isFinite(center.z) ? -center.z : 0;
  const baseY = (!box2.isEmpty() && Number.isFinite(box2.min.y)) ? -box2.min.y : 0;
  vrm.scene.position.set(baseX, baseY, baseZ);
  vrm.scene.updateMatrixWorld(true);

  const sgn = isV0 ? 1 : -1;
  const invSc = sc > 1e-4 ? 1 / sc : 1;

  // Exact verified anime mounts matching anime_open_world_rpg.html:2988-3012
  const swordMount = new THREE.Group();
  swordMount.name = 'vrm_swordMount';
  swordMount.position.set(0.072 * sgn, -0.022, -0.002 * sgn);
  swordMount.rotation.set(isV0 ? -HALF_PI : HALF_PI, 0.20, isV0 ? -0.76 : 0.76);
  swordMount.scale.setScalar(invSc);
  (hb.rightHand || hb.rightLowerArm || vrm.scene).add(swordMount);

  const scarfMount = new THREE.Group();
  scarfMount.name = 'vrm_scarfMount';
  scarfMount.position.set(0, 0.135, 0.012 * sgn);
  scarfMount.rotation.set(0, isV0 ? Math.PI : 0, 0);
  scarfMount.scale.setScalar(invSc);
  (hb.upperChest || hb.chest || hb.neck || vrm.scene).add(scarfMount);

  const visionMount = new THREE.Group();
  visionMount.name = 'vrm_visionMount';
  visionMount.position.set(0.118 * sgn * invSc, 0.038 * invSc, 0.112 * sgn * invSc);
  visionMount.rotation.set(-0.14, isV0 ? 0.42 : Math.PI + 0.42, -0.12);
  visionMount.scale.setScalar(invSc);
  (hb.hips || hb.spine || hb.chest || vrm.scene).add(visionMount);

  const sayaMount = new THREE.Group();
  sayaMount.name = 'vrm_sayaMount';
  sayaMount.position.set(-0.194 * sgn * invSc, -0.072 * invSc, 0.132 * sgn * invSc);
  sayaMount.rotation.set(
    isV0 ? (HALF_PI + 0.48) : -(HALF_PI + 0.48),
    isV0 ? (Math.PI - 0.18) : -0.18,
    -0.16
  );
  sayaMount.scale.setScalar(invSc);
  (hb.hips || hb.spine || vrm.scene).add(sayaMount);

  // Universal 1.0m palm-centered hand anchors (inverse-world-scaled, works across 30f & 24f VRMs!)
  vrm.scene.updateMatrixWorld(true);
  const vrmFingersR = {
    index: hb.rightIndexProximal,
    middle: hb.rightMiddleProximal,
    ring: hb.rightRingProximal,
    little: hb.rightLittleProximal,
  };
  const vrmFingersL = {
    index: hb.leftIndexProximal,
    middle: hb.leftMiddleProximal,
    ring: hb.leftRingProximal,
    little: hb.leftLittleProximal,
  };
  const vrmPalmPosR = computePalmWorldPos(
    THREE, hb.rightHand, hb.rightLowerArm, vrmFingersR, -1, null, [-0.068, -0.022, 0.006]
  );
  const vrmPalmPosL = computePalmWorldPos(
    THREE, hb.leftHand, hb.leftLowerArm, vrmFingersL, 1, null, [0.068, -0.022, 0.006]
  );
  const handAnchorR = attachNormalizedHandAnchor(
    THREE, 'vrm_handAnchorR', hb.rightHand || hb.rightLowerArm, vrm.scene,
    vrmPalmPosR, [-0.28, targetHeight * 0.56, 0.14]
  );
  const handAnchorL = attachNormalizedHandAnchor(
    THREE, 'vrm_handAnchorL', hb.leftHand || hb.leftLowerArm, vrm.scene,
    vrmPalmPosL, [0.28, targetHeight * 0.56, 0.14]
  );

  if (vrm.lookAt && ctx.vrmEyeTarget) {
    vrm.lookAt.target = ctx.vrmEyeTarget;
  }

  let weaponHiddenForProp = false;
  const handle = {
    kind: 'vrm',
    entry,
    root: vrm.scene,
    vrm,
    hb,
    isV0,
    sgn,
    sc,
    baseY,
    baseX,
    baseZ,
    height: targetHeight,
    swordMount,
    sayaMount,
    scarfMount,
    visionMount,
    handAnchorR,
    handAnchorL,
    getHandSocket(side) {
      return (side === 'left' || side === 'L' || side === 'l') ? handAnchorL : handAnchorR;
    },
    setWeaponHiddenForProp(hidden) {
      weaponHiddenForProp = !!hidden;
      handle._weaponHiddenForProp = weaponHiddenForProp;
    },
    _weaponHiddenForProp: false,
    blinkT: 2.4,
    blinkP: 0,
    expr: { angry: 0, joy: 0, sorrow: 0, aa: 0 },
    pose: {},
    updateGLB: null,
    getWeaponTipWorldPos(out) {
      const dst = out || new THREE.Vector3();
      const anchor = swordMount || hb.rightHand || hb.rightLowerArm || vrm.scene;
      if (anchor) {
        anchor.updateMatrixWorld(true);
        anchor.getWorldPosition(dst);
        if (Number.isFinite(dst.x) && Number.isFinite(dst.y) && Number.isFinite(dst.z)) return dst;
      }
      return dst.set(0, targetHeight * 0.65, 0.35);
    },
    _vrmUtils: VRMUtils,
    _disposed: false,
    dispose() {
      disposeAvatarHandle(handle, VRMUtils);
    },
  };
  return handle;
}

function buildGLBHandle(THREE, gltf, entry) {
  ensureScratch(THREE);
  const model = (gltf && (gltf.scene || (gltf.scenes && gltf.scenes[0]))) || new THREE.Group();
  calibrateGLBMaterials(model, THREE, entry);

  const root = new THREE.Group();
  root.name = 'glb_avatar_root';
  const motionGroup = new THREE.Group();
  motionGroup.name = 'glb_motion_wrap';
  const normGroup = new THREE.Group();
  normGroup.name = 'glb_norm_wrap';

  normGroup.add(model);
  motionGroup.add(normGroup);
  root.add(motionGroup);

  const targetHeight = (entry && Number.isFinite(entry.targetHeight) && entry.targetHeight > 0.2)
    ? entry.targetHeight
    : ((entry && Number.isFinite(entry.scaleH) && entry.scaleH > 0.2) ? entry.scaleH : 1.78);

  // 1) First-Class Gojo Form 2 (Shinjuku Battle) 162-Bone Rigify Bind-Pose Recovery & Controller
  let rigifyCtrl = null;
  if (entry && entry.rigifyRig === true && modelHasSkins(model)) {
    rigifyCtrl = setupRigifyRig(THREE, root, normGroup, model, entry);
  }

  // 1A) First-Class Young Gojo (Hidden Inventory) 67-Bone Bind-Pose Recovery + IK->FK Hand/Foot Reparent + Eyelids
  let youngGojoCtrl = null;
  if (!rigifyCtrl && entry && entry.youngGojoRig === true && modelHasSkins(model)) {
    youngGojoCtrl = setupYoungGojoRig(THREE, root, normGroup, model, entry);
  }

  // 1A2) First-Class Son Goku (Dragon Ball Sparking! ZERO) 369-Bone DBSZ Rig + T-Pose Drop + Obi & Hair Physics
  let gokuCtrl = null;
  if (!rigifyCtrl && !youngGojoCtrl && entry && entry.gokuRig === true && modelHasSkins(model)) {
    gokuCtrl = setupGokuDBSZRig(THREE, root, normGroup, model, entry);
  }

  // 1B) Runtime 19-Bone Anatomical Humanoid Auto-Skinning for unrigged Anime Legends (Gojo F1 / Sukuna F1 & F2)
  let autoRig = null;
  if (!rigifyCtrl && !youngGojoCtrl && !gokuCtrl && entry && entry.autoRig === true && !modelHasSkins(model)) {
    autoRig = autoSkinHumanoidGLB(THREE, model, entry);
  }

  // 2) Auto-discover humanoid skeleton (or adopt Rigify / Young Gojo / Goku DBSZ / 19-bone autoRig / Shanks rig)
  let hb;
  let boneCount;
  const dedicatedHumanoidCtrl = rigifyCtrl || youngGojoCtrl || gokuCtrl;
  if (dedicatedHumanoidCtrl) {
    hb = dedicatedHumanoidCtrl.hb;
    boneCount = dedicatedHumanoidCtrl.bones.length;
  } else if (autoRig) {
    hb = autoRig.hb;
    boneCount = autoRig.bones.length;
  } else {
    const disc = discoverGLBSkeleton(model);
    hb = disc.hb;
    boneCount = disc.boneCount;
  }

  // 3) First-Class Shanks Bounty Rush 61-Bone + 31-Clip Controller
  let shanksCtrl = null;
  if (!dedicatedHumanoidCtrl && entry && entry.shanksRig === true) {
    shanksCtrl = setupShanksRig(THREE, gltf, model, hb);
    boneCount = Math.max(boneCount, Object.values(hb).filter(Boolean).length);
  }

  // 3B) First-Class Solo Leveling Blood-Red Commander Igris Controller (LOD cull, greatsword reparent, plume & cape)
  let igrisCtrl = null;
  if (!dedicatedHumanoidCtrl && !autoRig && !shanksCtrl && entry && entry.igrisRig === true) {
    igrisCtrl = setupIgrisRig(THREE, model, hb, entry);
  }

  // 4) Orientation & bounding-box normalization
  let safeSc = 1;
  let baseY = 0;

  if (dedicatedHumanoidCtrl) {
    // Dedicated controller already recovered/verified bind pose & normalized normGroup
    safeSc = dedicatedHumanoidCtrl.safeSc;
    baseY = dedicatedHumanoidCtrl.baseY;
    root.updateMatrixWorld(true);
  } else if (autoRig) {
    // autoSkinHumanoidGLB already baked unified upright +Z space (minY=0, maxY=targetHeight, centered X/Z)
    safeSc = 1;
    baseY = 0;
    root.updateMatrixWorld(true);
  } else {
    // Shanks's idle stance twists his shoulders ~63 degrees away from his
    // gaze. His locomotion clips already face +Z in character space.
    const yawFix = shanksCtrl ? 0 : computeAutoFacingYaw(THREE, root, hb);
    if (Math.abs(yawFix) > 1e-4) {
      normGroup.rotation.y = yawFix;
      root.updateMatrixWorld(true);
    }

    // For Igris, temporarily hide greatsword + accent strips during body bbox normalization so his massive
    // sword never shrinks his 1.88m body height or offsets floor grounding!
    const hideIgrisSwordForBox = !!(igrisCtrl && igrisCtrl.weaponMesh);
    if (hideIgrisSwordForBox) {
      igrisCtrl.weaponMesh.visible = false;
      if (igrisCtrl.bladeAuraGroup) igrisCtrl.bladeAuraGroup.visible = false;
    }

    // Safe bounding box normalization (supports tiny centimeter/FBX models like Igris/Shanks AND giant models!)
    root.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(normGroup);
    const rawSpan = (!box.isEmpty() && Number.isFinite(box.max.y - box.min.y))
      ? (box.max.y - box.min.y)
      : 0;
    const sc = (rawSpan > 1e-5 && rawSpan < 1e5) ? (targetHeight / rawSpan) : 1;
    safeSc = (Number.isFinite(sc) && sc > 0) ? sc : 1;

    normGroup.scale.setScalar(safeSc);
    root.updateMatrixWorld(true);

    const box2 = new THREE.Box3().setFromObject(normGroup);
    const center = new THREE.Vector3();
    if (!box2.isEmpty()) {
      box2.getCenter(center);
    }

    // Prefer hips X/Z centering when rigged so asymmetric swords/capes never offset feet from origin
    let cx = Number.isFinite(center.x) ? center.x : 0;
    let cz = Number.isFinite(center.z) ? center.z : 0;
    if (hb.hips && typeof hb.hips.getWorldPosition === 'function') {
      const hipW = new THREE.Vector3();
      hb.hips.getWorldPosition(hipW);
      if (Number.isFinite(hipW.x) && Number.isFinite(hipW.z) && !box2.isEmpty()) {
        const marginX = Math.max(0.35, (box2.max.x - box2.min.x) * 0.35);
        const marginZ = Math.max(0.35, (box2.max.z - box2.min.z) * 0.35);
        if (
          hipW.x >= box2.min.x - marginX && hipW.x <= box2.max.x + marginX &&
          hipW.z >= box2.min.z - marginZ && hipW.z <= box2.max.z + marginZ
        ) {
          cx = hipW.x;
          cz = hipW.z;
        }
      }
    }
    baseY = (!box2.isEmpty() && Number.isFinite(box2.min.y)) ? -box2.min.y : 0;
    normGroup.position.set(shanksCtrl ? 0 : -cx, baseY, shanksCtrl ? 0 : -cz);

    if (hideIgrisSwordForBox) {
      igrisCtrl.weaponMesh.visible = true;
      if (igrisCtrl.bladeAuraGroup) igrisCtrl.bladeAuraGroup.visible = true;
    }
    root.updateMatrixWorld(true);
  }

  // Capture Shanks's clean idle_a t=0 rest pose frames AFTER normGroup normalization!
  if (shanksCtrl && typeof shanksCtrl.captureRestPose === 'function') {
    shanksCtrl.captureRestPose(root);
  }
  // Capture Igris's plume (10 bones), 3-chain cape & pauldron rest frames AFTER normGroup normalization!
  if (igrisCtrl && typeof igrisCtrl.captureRestFrames === 'function') {
    igrisCtrl.captureRestFrames(root);
  }

  // Capture bind-pose rest quaternions + parent character-space alignment frames (for standard rigged GLBs)
  const { frames, restArmDrop } = (dedicatedHumanoidCtrl || autoRig)
    ? { frames: {}, restArmDrop: (dedicatedHumanoidCtrl || autoRig).armRestDropZ }
    : captureGLBRestFrames(THREE, root, hb);

  // Build normalized attachments (inverse-scaled per bone world scale so FBX 0.01 nodes never shrink weapons!)
  const swordMount = attachNormalizedGLBMount(
    THREE,
    'glb_swordMount',
    (shanksCtrl && shanksCtrl.weaponBone) || hb.rightHand || hb.rightLowerArm,
    motionGroup,
    [-0.04, -0.02, 0.04],
    [HALF_PI + 0.35, 0.16, -0.22],
    [-0.36, targetHeight * 0.52, 0.22]
  );

  const sayaMount = attachNormalizedGLBMount(
    THREE,
    'glb_sayaMount',
    hb.hips || hb.spine,
    motionGroup,
    [0.20, -0.06, -0.08],
    [-(HALF_PI + 0.48), -0.18, -0.16],
    [0.22, targetHeight * 0.50, -0.08]
  );

  const scarfMount = attachNormalizedGLBMount(
    THREE,
    'glb_scarfMount',
    hb.upperChest || hb.chest || hb.neck,
    motionGroup,
    [0, 0.12, -0.02],
    [0, 0, 0],
    [0, targetHeight * 0.80, -0.02]
  );

  const visionMount = attachNormalizedGLBMount(
    THREE,
    'glb_visionMount',
    hb.hips || hb.spine || hb.chest,
    motionGroup,
    [-0.13, 0.04, -0.12],
    [-0.14, Math.PI + 0.42, -0.12],
    [-0.14, targetHeight * 0.54, -0.12]
  );

  // Universal 1.0m palm-centered hand anchors (inverse-world-scaled across ALL GLB rigs!)
  root.updateMatrixWorld(true);
  const fingerChainsR = (dedicatedHumanoidCtrl && dedicatedHumanoidCtrl.fingersR)
    || (igrisCtrl && igrisCtrl.fingersR)
    || null;
  const fingerChainsL = (dedicatedHumanoidCtrl && dedicatedHumanoidCtrl.fingersL)
    || (igrisCtrl && igrisCtrl.fingersL)
    || null;
  let palmPosR = null;
  let palmPosL = null;
  if (autoRig && autoRig.rightHandTip && hb.rightHand) {
    const pHR = new THREE.Vector3();
    const pTR = new THREE.Vector3();
    hb.rightHand.getWorldPosition(pHR);
    autoRig.rightHandTip.getWorldPosition(pTR);
    palmPosR = pHR.lerp(pTR, 0.55);
  } else {
    palmPosR = computePalmWorldPos(
      THREE,
      hb.rightHand,
      hb.rightLowerArm,
      fingerChainsR,
      -1,
      shanksCtrl ? shanksCtrl.weaponBone : null,
      [-0.038, -0.052, 0.022]
    );
  }
  if (autoRig && autoRig.leftHandTip && hb.leftHand) {
    const pHL = new THREE.Vector3();
    const pTL = new THREE.Vector3();
    hb.leftHand.getWorldPosition(pHL);
    autoRig.leftHandTip.getWorldPosition(pTL);
    palmPosL = pHL.lerp(pTL, 0.55);
  } else {
    palmPosL = computePalmWorldPos(
      THREE,
      hb.leftHand,
      hb.leftLowerArm,
      fingerChainsL,
      1,
      null,
      [0.038, -0.052, 0.022]
    );
  }
  const handAnchorR = attachNormalizedHandAnchor(
    THREE,
    'glb_handAnchorR',
    hb.rightHand || hb.rightLowerArm,
    motionGroup,
    palmPosR,
    [-0.28, targetHeight * 0.56, 0.14]
  );
  const handAnchorL = attachNormalizedHandAnchor(
    THREE,
    'glb_handAnchorL',
    hb.leftHand || hb.leftLowerArm,
    motionGroup,
    palmPosL,
    [0.28, targetHeight * 0.56, 0.14]
  );

  // Optional embedded AnimationMixer setup (Shanks uses its dedicated 31-clip mixer!)
  const clips = classifyGLBClips(gltf && gltf.animations);
  let mixer = shanksCtrl ? shanksCtrl.mixer : null;
  const actions = {};
  let activeClipKey = null;

  if (!shanksCtrl && clips.all.length > 0 && typeof THREE.AnimationMixer === 'function') {
    mixer = new THREE.AnimationMixer(model);
    const clipKeys = ['idle', 'walk', 'run', 'attack', 'jump', 'dance'];
    for (let i = 0; i < clipKeys.length; i++) {
      const ck = clipKeys[i];
      if (clips[ck]) {
        actions[ck] = mixer.clipAction(clips[ck]);
      }
    }
    if (actions.idle) {
      actions.idle.play();
      activeClipKey = 'idle';
    }
  }

  function crossfadeTo(nextKey, fadeDur = 0.18) {
    if (!mixer || !actions[nextKey] || activeClipKey === nextKey) return;
    const prev = activeClipKey ? actions[activeClipKey] : null;
    const next = actions[nextKey];
    next.reset();
    next.enabled = true;
    next.setEffectiveWeight(1);
    next.play();
    if (prev && prev !== next) {
      prev.crossFadeTo(next, fadeDur, true);
    }
    activeClipKey = nextKey;
  }

  // Persistent per-avatar smoothed state (ZERO per-frame allocations)
  const st = {
    prevFace: 0,
    hasPrevFace: false,
    bankZ: 0,
    bankVel: { z: 0 },
    leanX: 0,
    lungeZ: 0,
    lungeYaw: 0,
    bobY: 0,
    crouchY: 0,
    stretchY: 1,
    hasMixer: !!mixer,
    boneCount,
    restArmDrop,
    previewPhase: 0,
    lastPosture: 'stand',
    lastWalkMode: false,
    lastLevitating: false,
    lastDashing: false,
    visState: {
      heroActive: false,
      inCombat: false,
      levitating: false,
      isDomain: false,
      previewReady: false,
      punchFlare: 0,
      blackFlash: false,
      blinkHide: 0,
      gokuMode: null,
      honoredOne: false,
    },
  };

  /**
   * Pinpoint animated weapon/hand tip position in world space:
   *  - Shanks: anchored directly to Gryphon blade tip on RHand_Weapon_044
   *  - Gojo / Sukuna / Young Gojo / Goku: anchored to animated rightHandTip palm/fingertips
   *  - Other GLBs: anchored cleanly to swordMount / rightHand
   */
  function getWeaponTipWorldPos(out) {
    const dst = out || new THREE.Vector3();
    if (igrisCtrl && igrisCtrl.weaponSocket) {
      igrisCtrl.weaponSocket.updateMatrixWorld(true);
      if (igrisCtrl.weaponTipNode) {
        igrisCtrl.weaponTipNode.getWorldPosition(dst);
      } else {
        dst.set(0, 0, 2.21);
        igrisCtrl.weaponSocket.localToWorld(dst);
      }
      if (Number.isFinite(dst.x) && Number.isFinite(dst.y) && Number.isFinite(dst.z)) return dst;
    }
    if (shanksCtrl && shanksCtrl.weaponBone) {
      shanksCtrl.weaponBone.updateMatrixWorld(true);
      // The curved blade ends slightly off the weapon bone's local Z axis.
      dst.set(0.055, 0, 1.443);
      shanksCtrl.weaponBone.localToWorld(dst);
      if (Number.isFinite(dst.x) && Number.isFinite(dst.y) && Number.isFinite(dst.z)) return dst;
    }
    if (dedicatedHumanoidCtrl && dedicatedHumanoidCtrl.rightHandTip) {
      dedicatedHumanoidCtrl.rightHandTip.updateMatrixWorld(true);
      dedicatedHumanoidCtrl.rightHandTip.getWorldPosition(dst);
      if (Number.isFinite(dst.x) && Number.isFinite(dst.y) && Number.isFinite(dst.z)) return dst;
    }
    if (autoRig && autoRig.rightHandTip) {
      autoRig.rightHandTip.updateMatrixWorld(true);
      autoRig.rightHandTip.getWorldPosition(dst);
      if (Number.isFinite(dst.x) && Number.isFinite(dst.y) && Number.isFinite(dst.z)) return dst;
    }
    const anchor = swordMount || hb.rightHand || hb.rightLowerArm;
    if (anchor) {
      anchor.updateMatrixWorld(true);
      anchor.getWorldPosition(dst);
      if (Number.isFinite(dst.x) && Number.isFinite(dst.y) && Number.isFinite(dst.z)) return dst;
    }
    root.updateMatrixWorld(true);
    return dst.set(0, targetHeight * 0.68, 0.42).applyMatrix4(root.matrixWorld);
  }

  /**
   * Zero-GC in-game GLB locomotion, combat & posture animator.
   */
  function updateGLB(dt, t, P, AP) {
    ensureScratch(THREE);
    const safeDt = (Number.isFinite(dt) && dt > 0) ? Math.min(dt, 0.05) : 0;
    const safeT = finite(t, 0);
    const p = P || {};
    const ap = AP || {};

    const speed = Math.max(0, finite(p.speed, 0));
    const runPh = finite(p.runPh, safeT * 6.0);
    const grounded = p.grounded !== false;
    const swimming = !!p.swimming;
    const flying = !!p.flying;
    const gliding = !!p.gliding;
    const flyBoost = !!p.flyBoost;
    const atk = Math.max(0, finite(p.atk, 0));
    const atkDur = Math.max(0.08, finite(p.atkDur, 0.42));
    const atkDir = finite(p.atkDir, 1) >= 0 ? 1 : -1;
    const spin = Math.max(0, finite(p.spin, 0));
    const wave = Math.max(0, finite(p.wave, 0));
    const ult = Math.max(0, finite(p.ult, 0));
    const skyUlt = Math.max(0, finite(p.skyUlt, 0));
    const dash = Math.max(0, finite(p.dash, 0));
    const heroSkillId = (p.heroSkill && finite(p.heroSkillT, 0) > 0) ? String(p.heroSkill) : '';
    const heroActive = heroSkillId.length > 0;
    const isDomain = heroSkillId === 'gojo_void' || heroSkillId === 'sukuna_shrine' || heroSkillId === 'shanks_domain'
      || heroSkillId === 'ygojo_honored_one' || heroSkillId === 'goku_ssj_surge' || heroSkillId === 'goku_spirit_bomb';
    const exActive = !!(p.exSkill && finite(p.exSkillT, 0) > 0);
    const inCombat = atk > 0 || spin > 0 || wave > 0 || ult > 0 || skyUlt > 0 || exActive || heroActive;
    const postureNow = p.posture || 'stand';
    const levitatingNow = !!(flying || gliding);
    const rawGokuMode = p.gokuMode || ap.gokuMode || (heroSkillId === 'goku_ssj_surge' ? 'ssj' : (heroSkillId === 'goku_kaioken_rush' ? 'kaioken' : null));
    const gokuModeNow = (rawGokuMode === 'ssj' || rawGokuMode === 'kaioken') ? rawGokuMode : null;
    const honoredOneNow = !!(p.honoredOne || ap.honoredOne || heroSkillId === 'ygojo_honored_one');

    if ((dedicatedHumanoidCtrl || autoRig || shanksCtrl) && safeDt === 0) return;
    st.lastPosture = postureNow;
    st.lastWalkMode = !!p.walkMode;
    st.lastLevitating = levitatingNow;
    st.lastDashing = dash > 0;

    st.visState.heroActive = heroActive;
    st.visState.inCombat = inCombat || dash > 0;
    st.visState.levitating = levitatingNow;
    st.visState.isDomain = isDomain;
    st.visState.previewReady = false;
    st.visState.punchFlare = (atk > 0 && !heroActive) ? Math.sin(clamp(1 - atk / atkDur, 0, 1) * Math.PI) : 0;
    st.visState.blackFlash = false;
    st.visState.blinkHide = 0;
    st.visState.gokuMode = gokuModeNow;
    st.visState.honoredOne = honoredOneNow;

    // 1R) First-Class Gojo Shinjuku (Rigify 162) / Young Gojo (67) / Son Goku DBSZ (369) Controllers
    if (dedicatedHumanoidCtrl) {
      let yawVel = 0;
      const curFace = finite(p.face, 0);
      if (typeof p.turnRate === 'number' && Number.isFinite(p.turnRate) && Math.abs(p.turnRate) > 1e-4) {
        yawVel = clamp(p.turnRate, -6, 6);
      } else if (st.hasPrevFace && safeDt > 0.0005) {
        let df = (curFace - st.prevFace) % TAU;
        if (df > Math.PI) df -= TAU;
        else if (df < -Math.PI) df += TAU;
        yawVel = clamp(df / safeDt, -8, 8);
      }
      st.prevFace = curFace;
      st.hasPrevFace = true;

      dedicatedHumanoidCtrl.turnRateCur = damp(dedicatedHumanoidCtrl.turnRateCur, yawVel, 11, safeDt);
      const runW = clamp(speed / 7.5, 0, 1.25);
      const tgtBank = (heroActive || postureNow !== 'stand')
        ? 0
        : clamp(-yawVel * (levitatingNow ? 0.062 : 0.048) * (0.30 + runW * 0.70), -0.28, 0.28);
      dedicatedHumanoidCtrl.turnBank = springDamp(dedicatedHumanoidCtrl.turnBank, tgtBank, dedicatedHumanoidCtrl.locoVel, 'bank', 0.09, safeDt);

      if (gokuCtrl) gokuCtrl.gokuMode = gokuModeNow;
      if (youngGojoCtrl) youngGojoCtrl.honoredOne = honoredOneNow;

      dedicatedHumanoidCtrl.step(safeDt, safeT, p, null);
      st.visState.blackFlash = !!dedicatedHumanoidCtrl.blackFlashWindow;
      st.visState.blinkHide = dedicatedHumanoidCtrl.faceState ? finite(dedicatedHumanoidCtrl.faceState.blinkWeight, 0) : 0;

      const tgtPitch = swimming ? 0.95 : 0;
      const hitIdxNow = ((p.combo | 0) % 6 + 6) % 6;
      const isFinisherHit = hitIdxNow === 3 || hitIdxNow === 5;
      const isJumpKick = atk > 0 && !heroActive && (hitIdxNow === 4 || hitIdxNow === 5);
      const tgtZ = (atk > 0 && !heroActive)
        ? clamp(dedicatedHumanoidCtrl.punchSnapT, 0, 1) * (isFinisherHit ? 0.16 : 0.12)
        : 0;

      st.leanX = damp(st.leanX, tgtPitch, 11, safeDt);
      st.bankZ = dedicatedHumanoidCtrl.turnBank;
      st.lungeZ = damp(st.lungeZ, tgtZ, 28, safeDt);

      motionGroup.rotation.set(
        clamp(finite(st.leanX, 0), -1.42, 1.42),
        0,
        clamp(finite(st.bankZ, 0), -0.36, 0.36)
      );
      motionGroup.scale.set(1, 1, 1);

      const prevFloor = dedicatedHumanoidCtrl.floorOffset;
      const onFootOrSit = grounded && !levitatingNow && !swimming && !heroActive
        && (postureNow === 'stand' || postureNow === 'sit') && !p.emote;
      if (onFootOrSit) {
        const low = dedicatedHumanoidCtrl.computeSoleMinY(st.bankZ);
        if (postureNow === 'sit') {
          dedicatedHumanoidCtrl.floorOffset = springDampSub(dedicatedHumanoidCtrl.floorOffset, clamp(-low, -0.14, 0.22), dedicatedHumanoidCtrl.locoVel, 'floor', 0.036, safeDt);
        } else if (dash > 0) {
          const dashLift = clamp(-low, 0, 0.18);
          dedicatedHumanoidCtrl.floorOffset = springDampSub(dedicatedHumanoidCtrl.floorOffset, dashLift, dedicatedHumanoidCtrl.locoVel, 'floor', 0.036, safeDt);
        } else if (isJumpKick) {
          // Allow jumping kicks (Hits 4 & 5) to hop genuinely airborne (minFootY > 0.08m) while catching soft landings cleanly!
          const jumpKickLift = clamp(-low, 0, 0.24);
          dedicatedHumanoidCtrl.floorOffset = springDampSub(dedicatedHumanoidCtrl.floorOffset, jumpKickLift, dedicatedHumanoidCtrl.locoVel, 'floor', 0.036, safeDt);
        } else if (dedicatedHumanoidCtrl.poseState.hipY > -0.28) {
          // Pure symmetric critically-damped floorOffset (smoothTime=0.036s, sub-stepped <=16ms, ZERO step-snaps!)
          const rawTgt = clamp(-low, -0.018 * (1 - smootherstep(2.55, 4.2, speed)), 0.28);
          dedicatedHumanoidCtrl.floorOffset = springDampSub(dedicatedHumanoidCtrl.floorOffset, rawTgt, dedicatedHumanoidCtrl.locoVel, 'floor', 0.036, safeDt);
        } else {
          dedicatedHumanoidCtrl.floorOffset = springDampSub(dedicatedHumanoidCtrl.floorOffset, 0, dedicatedHumanoidCtrl.locoVel, 'floor', 0.036, safeDt);
        }
      } else {
        dedicatedHumanoidCtrl.floorOffset = springDampSub(dedicatedHumanoidCtrl.floorOffset, 0, dedicatedHumanoidCtrl.locoVel, 'floor', 0.036, safeDt);
      }
      recordFloorDelta(dedicatedHumanoidCtrl, prevFloor, dedicatedHumanoidCtrl.floorOffset);
      motionGroup.position.set(0, finite(dedicatedHumanoidCtrl.floorOffset, 0), clamp(finite(st.lungeZ, 0), -0.25, 0.25));

      if (handle._animeVisuals) {
        handle._animeVisuals.update(safeDt, safeT, st.visState);
      }
      return;
    }

    // 1A) Shanks Bounty Rush 61-bone + 31-clip dedicated state machine + blended procedural posture/levitation/run-lean layer
    if (shanksCtrl) {
      // Critically-damped aerodynamic turn banking (reads P.turnRate first, falling back to face delta!)
      let yawVel = 0;
      const curFace = finite(p.face, 0);
      if (typeof p.turnRate === 'number' && Number.isFinite(p.turnRate) && Math.abs(p.turnRate) > 1e-4) {
        yawVel = clamp(p.turnRate, -6, 6);
      } else if (st.hasPrevFace && safeDt > 0.0005) {
        let df = (curFace - st.prevFace) % TAU;
        if (df > Math.PI) df -= TAU;
        else if (df < -Math.PI) df += TAU;
        yawVel = clamp(df / safeDt, -8, 8);
      }
      st.prevFace = curFace;
      st.hasPrevFace = true;

      const runW = clamp(speed / 7.5, 0, 1.35);
      const tgtLean = swimming ? 0.95 : 0;
      const tgtBank = (inCombat || postureNow !== 'stand')
        ? 0
        : clamp(-yawVel * (levitatingNow ? 0.060 : 0.044) * (0.28 + runW * 0.72), -0.26, 0.26);
      st.crouchY = damp(st.crouchY, swimming ? -0.10 : 0, 11, safeDt);
      st.leanX = damp(st.leanX, tgtLean, 11, safeDt);
      st.bankZ = springDamp(st.bankZ, tgtBank, st.bankVel, 'z', 0.09, safeDt);

      motionGroup.position.set(0, clamp(finite(st.crouchY, 0), -0.85, 0.35), 0);
      motionGroup.rotation.set(
        clamp(finite(st.leanX, 0), -1.40, 1.40),
        0,
        clamp(finite(st.bankZ, 0), -0.35, 0.35)
      );
      motionGroup.scale.set(1, 1, 1);

      shanksCtrl.updateInGame(safeDt, safeT, p, st.bankZ, yawVel);

      if (handle._animeVisuals) {
        handle._animeVisuals.update(safeDt, safeT, st.visState);
      }
      return;
    }

    // 1B) Auto-Skinned 19-Bone Anime Heroes (Gojo F1 / Sukuna F1 & F2) with critically-damped springDamp!
    if (autoRig) {
      // Compute critically-damped velocity-driven cornering bank FIRST so spine/head/hips lean with turns!
      let yawVel = 0;
      const curFace = finite(p.face, 0);
      if (typeof p.turnRate === 'number' && Number.isFinite(p.turnRate) && Math.abs(p.turnRate) > 1e-4) {
        yawVel = clamp(p.turnRate, -6, 6);
      } else if (st.hasPrevFace && safeDt > 0.0005) {
        let df = (curFace - st.prevFace) % TAU;
        if (df > Math.PI) df -= TAU;
        else if (df < -Math.PI) df += TAU;
        yawVel = clamp(df / safeDt, -8, 8);
      }
      st.prevFace = curFace;
      st.hasPrevFace = true;

      autoRig.turnRateCur = damp(autoRig.turnRateCur, yawVel, 11, safeDt);
      const runW = clamp(speed / 7.5, 0, 1.25);
      const tgtBank = (heroActive || postureNow !== 'stand')
        ? 0
        : clamp(-yawVel * (levitatingNow ? 0.062 : 0.048) * (0.30 + runW * 0.70), -0.28, 0.28);
      autoRig.turnBank = springDamp(autoRig.turnBank, tgtBank, autoRig.locoVel, 'bank', 0.09, safeDt);

      const smoothTime = sampleAutoRigTargetPose(autoRig, p, safeT, null, safeDt);
      stepAutoRigBones(autoRig, safeDt, smoothTime);
      st.visState.blackFlash = !!autoRig.blackFlashWindow;

      // Subtle aerodynamic wrapper bank & swim pitch (bones carry full sit/lie/sleep/crawl/levitation!)
      const tgtPitch = swimming ? 0.95 : 0;
      const hitIdxNow = ((p.combo | 0) % 6 + 6) % 6;
      const isFinisherHit = hitIdxNow === 3 || hitIdxNow === 5;
      const isJumpKick = atk > 0 && !heroActive && (hitIdxNow === 4 || hitIdxNow === 5);
      const tgtZ = (atk > 0 && !heroActive)
        ? clamp(autoRig.punchSnapT, 0, 1) * (isFinisherHit ? 0.16 : 0.12)
        : 0;

      st.leanX = damp(st.leanX, tgtPitch, 11, safeDt);
      st.bankZ = autoRig.turnBank;
      st.lungeZ = damp(st.lungeZ, tgtZ, 28, safeDt);

      const prevFloor = autoRig.floorOffset;
      const onFootOrSit = grounded && !levitatingNow && !swimming && !heroActive
        && (postureNow === 'stand' || postureNow === 'sit') && !p.emote;
      if (onFootOrSit) {
        const bm = autoRig.boneMap;
        const hZ = autoRig.soleHeelZ;
        const tZ = autoRig.soleToeZ;
        const low = Math.min(soleHeight(bm.footL, targetHeight, st.bankZ, hZ, tZ), soleHeight(bm.footR, targetHeight, st.bankZ, hZ, tZ));
        if (postureNow === 'sit') {
          autoRig.floorOffset = springDampSub(autoRig.floorOffset, clamp(-low, -0.12, 0.20), autoRig.locoVel, 'floor', 0.036, safeDt);
        } else if (dash > 0) {
          const dashLift = clamp(-low, 0, 0.18);
          autoRig.floorOffset = springDampSub(autoRig.floorOffset, dashLift, autoRig.locoVel, 'floor', 0.036, safeDt);
        } else if (isJumpKick) {
          // Allow jumping kicks (Hits 4 & 5) to hop genuinely airborne (minFootY > 0.08m) while catching soft landings cleanly!
          const jumpKickLift = clamp(-low, 0, 0.24);
          autoRig.floorOffset = springDampSub(autoRig.floorOffset, jumpKickLift, autoRig.locoVel, 'floor', 0.036, safeDt);
        } else if (autoRig.poseState.hipY > -0.28) {
          // Pure symmetric critically-damped floorOffset (smoothTime=0.036s, sub-stepped <=16ms, ZERO step-snaps!)
          const rawTgt = clamp(-low, -0.018 * (1 - smootherstep(2.55, 4.2, speed)), 0.28);
          autoRig.floorOffset = springDampSub(autoRig.floorOffset, rawTgt, autoRig.locoVel, 'floor', 0.036, safeDt);
        } else {
          autoRig.floorOffset = springDampSub(autoRig.floorOffset, 0, autoRig.locoVel, 'floor', 0.036, safeDt);
        }
      } else {
        autoRig.floorOffset = springDampSub(autoRig.floorOffset, 0, autoRig.locoVel, 'floor', 0.036, safeDt);
      }
      recordFloorDelta(autoRig, prevFloor, autoRig.floorOffset);
      motionGroup.position.set(0, finite(autoRig.floorOffset, 0), clamp(finite(st.lungeZ, 0), -0.25, 0.25));
      motionGroup.rotation.set(
        clamp(finite(st.leanX, 0), -1.42, 1.42),
        0,
        clamp(finite(st.bankZ, 0), -0.36, 0.36)
      );
      motionGroup.scale.set(1, 1, 1);

      if (handle._animeVisuals) {
        handle._animeVisuals.update(safeDt, safeT, st.visState);
      }
      return;
    }

    // 1C) Standard embedded glTF AnimationMixer when clips exist
    if (mixer) {
      let desired = 'idle';
      if (inCombat && actions.attack) desired = 'attack';
      else if ((!grounded || flying) && actions.jump) desired = 'jump';
      else if (speed > 4.2 && actions.run) desired = 'run';
      else if (speed > 0.35 && (actions.walk || actions.run)) desired = actions.walk ? 'walk' : 'run';

      crossfadeTo(desired, inCombat ? 0.10 : 0.20);
      const ts = inCombat
        ? 1.18
        : (speed > 0.35 ? clamp(0.75 + speed * 0.09, 0.75, 1.55) : 1.0);
      mixer.timeScale = finite(ts, 1);
      if (safeDt > 0) mixer.update(safeDt);
    }

    // 2) Compute smooth wrapper locomotion + combat feel (brings BOTH rigged & static GLBs to life!)
    const runW = clamp(speed / 7.5, 0, 1.25);
    const moveW = clamp(speed / 1.8, 0, 1);
    const breath = Math.sin(safeT * 2.35);

    // Turn banking from facing angular velocity
    let yawVel = 0;
    const curFace = finite(p.face, 0);
    if (st.hasPrevFace && safeDt > 0.0005) {
      let df = (curFace - st.prevFace) % TAU;
      if (df > Math.PI) df -= TAU;
      else if (df < -Math.PI) df += TAU;
      yawVel = clamp(df / safeDt, -8, 8);
    }
    st.prevFace = curFace;
    st.hasPrevFace = true;

    const posture = p.posture || 'stand';
    let posturePitch = 0;
    let postureDrop = 0;
    if (posture === 'sit') {
      posturePitch = 0.08;
      postureDrop = -0.34;
    } else if (posture === 'crawl') {
      posturePitch = 0.88;
      postureDrop = -0.52;
    } else if (posture === 'lie' || posture === 'sleep') {
      posturePitch = -1.32;
      postureDrop = -0.78;
    }

    const apHipY = clamp(finite(ap.hipY, 0), -0.85, 0.45);
    const targetCrouchY = posture !== 'stand'
      ? Math.min(postureDrop, apHipY)
      : (swimming ? -0.12 : apHipY * 0.72);

    const strideBob = (!flying && !swimming && grounded && posture === 'stand')
      ? Math.abs(Math.sin(runPh)) * 0.042 * Math.min(1, runW)
      : 0;
    const targetBobY = breath * 0.011 + strideBob + (flying ? Math.sin(safeT * 2.8) * 0.05 : 0);

    const targetLeanX = swimming
      ? 1.05
      : (flying
        ? (0.14 + (flyBoost ? 0.36 : runW * 0.22))
        : (posture !== 'stand'
          ? posturePitch
          : (0.04 * moveW + 0.14 * Math.min(1, runW) + (dash > 0 ? 0.24 : 0))));

    const targetBankZ = clamp(-yawVel * 0.048 * (0.35 + runW * 0.65), -0.26, 0.26);

    // Combat lunge & slash twist
    let targetLungeZ = 0;
    let targetLungeYaw = 0;
    if (atk > 0) {
      const prog = clamp(1 - atk / atkDur, 0, 1);
      const snap = Math.sin(prog * Math.PI);
      const sweep = Math.sin((prog - 0.35) * Math.PI * 1.15);
      targetLungeZ = 0.14 * snap;
      targetLungeYaw = atkDir * 0.46 * sweep;
    } else if (spin > 0) {
      targetLungeYaw = (safeT * 14.0) % TAU;
    } else if (wave > 0 || ult > 0 || skyUlt > 0 || exActive) {
      targetLungeZ = 0.12;
      targetLungeYaw = Math.sin(safeT * 9.0) * 0.28;
    }

    const vy = finite(p.vy, 0);
    const targetStretchY = (!grounded && !flying && !swimming)
      ? clamp(1 + vy * 0.008, 0.94, 1.06)
      : 1.0;

    const kMove = safeDt > 0 ? 12 : 999;
    st.bobY = damp(st.bobY, targetBobY, kMove, safeDt);
    st.crouchY = damp(st.crouchY, targetCrouchY, 10, safeDt);
    st.leanX = damp(st.leanX, targetLeanX, 10, safeDt);
    st.bankZ = damp(st.bankZ, targetBankZ, 11, safeDt);
    st.lungeZ = damp(st.lungeZ, targetLungeZ, 18, safeDt);
    st.lungeYaw = spin > 0 ? targetLungeYaw : damp(st.lungeYaw, targetLungeYaw, 18, safeDt);
    st.stretchY = damp(st.stretchY, targetStretchY, 14, safeDt);

    const finalY = clamp(finite(st.bobY + st.crouchY, 0), -0.88, 0.55);
    const finalZ = clamp(finite(st.lungeZ, 0), -0.35, 0.35);
    motionGroup.position.set(0, finalY, finalZ);
    motionGroup.rotation.set(
      clamp(finite(st.leanX, 0), -1.45, 1.45),
      finite(st.lungeYaw, 0),
      clamp(finite(st.bankZ, 0), -0.45, 0.45)
    );
    const sy = clamp(finite(st.stretchY, 1), 0.92, 1.08);
    const sxz = 1 / Math.sqrt(sy);
    motionGroup.scale.set(sxz, sy, sxz);

    // 3) Procedural humanoid bone overlay when skeleton exists and no embedded AnimationMixer drives bones
    if (!mixer && boneCount > 0) {
      const a = expAlpha(13, safeDt);
      const stride = Math.sin(runPh);
      const strideCos = Math.cos(runPh);
      const hasAP = AP && typeof ap.rArmZ === 'number';

      // Extract clean deltas from AP (subtracting VRM neutral idle arm offsets so A-pose GLBs never fold inward!)
      const dChRx = hasAP ? clamp(-finite(ap.chRx, 0), -0.45, 0.55) : 0;
      const dChRy = hasAP ? clamp(finite(ap.chRy, 0), -0.85, 0.85) : 0;
      const dChRz = hasAP ? clamp(finite(ap.chRz, 0), -0.35, 0.35) : 0;
      const dHdRx = hasAP ? clamp(-finite(ap.hdRx, 0), -0.45, 0.45) : 0;
      const dHdRy = hasAP ? clamp(finite(ap.hdRy, 0), -0.65, 0.65) : 0;
      const dHdRz = hasAP ? clamp(finite(ap.hdRz, 0), -0.30, 0.30) : 0;

      const dRArmX = hasAP ? clamp(-finite(ap.rArmX, 0), -1.65, 1.35) : 0;
      const dLArmX = hasAP ? clamp(-finite(ap.lArmX, 0), -1.65, 1.35) : 0;
      const dRArmZ = hasAP ? clamp(-(finite(ap.rArmZ, -1.24) + 1.24) * 0.72, -1.25, 0.70) : 0;
      const dLArmZ = hasAP ? clamp(-(finite(ap.lArmZ, 1.08) - 1.08) * 0.72, -0.70, 1.25) : 0;
      const dREl = hasAP ? clamp((finite(ap.rElY, 0.38) - 0.38) * 0.65, -0.65, 1.15) : 0;
      const dLEl = hasAP ? clamp((finite(ap.lElY, -0.22) + 0.22) * 0.65, -1.15, 0.65) : 0;

      const dRLegX = hasAP ? clamp(-finite(ap.rLegX, 0) * 0.82, -1.15, 0.95) : 0;
      const dLLegX = hasAP ? clamp(-finite(ap.lLegX, 0) * 0.82, -1.15, 0.95) : 0;
      // Knee bend in character space: +X bends shin backward (AP.rKnee is negative for bend -> negate!)
      const dRKnee = hasAP ? clamp(-finite(ap.rKnee, 0) * 0.82, 0, 1.45) : 0;
      const dLKnee = hasAP ? clamp(-finite(ap.lKnee, 0) * 0.82, 0, 1.45) : 0;

      // Blend AP-driven deltas with fallback rhythmic locomotion when AP isn't supplied
      const legSwing = hasAP ? 0 : (stride * 0.56 * Math.min(1, runW));
      const armSwing = hasAP ? 0 : (stride * 0.44 * Math.min(1, runW));
      const kneeBendR = hasAP ? dRKnee : Math.max(0, -strideCos) * 0.72 * Math.min(1, runW);
      const kneeBendL = hasAP ? dLKnee : Math.max(0, strideCos) * 0.72 * Math.min(1, runW);

      const hipYaw = hasAP ? clamp(finite(ap.hipRy, 0) * 0.7, -0.5, 0.5) : (stride * 0.08 * moveW);
      const drop = st.restArmDrop;

      if (frames.hips) {
        applyGLBBoneCharDelta(frames.hips, 0, hipYaw, stride * 0.03 * moveW, a);
      }
      if (frames.spine) {
        applyGLBBoneCharDelta(frames.spine, breath * 0.025 + dChRx * 0.45, dChRy * 0.42, dChRz * 0.45, a);
      }
      if (frames.chest) {
        applyGLBBoneCharDelta(frames.chest, breath * 0.03 + dChRx * 0.55, dChRy * 0.58, dChRz * 0.55, a);
      }
      if (frames.upperChest && frames.upperChest !== frames.chest) {
        applyGLBBoneCharDelta(frames.upperChest, breath * 0.02 + dChRx * 0.25, dChRy * 0.25, 0, a);
      }
      if (frames.neck) {
        applyGLBBoneCharDelta(frames.neck, dHdRx * 0.35, dHdRy * 0.35, dHdRz * 0.35, a);
      }
      if (frames.head) {
        applyGLBBoneCharDelta(frames.head, dHdRx * 0.65, dHdRy * 0.65 - dChRy * 0.25, dHdRz * 0.65, a);
      }

      // Arms (character space: -X swings forward, -Z raises Right arm, +Z raises Left arm; +Z drops Right T-pose, -Z drops Left T-pose)
      let rArmXFin = dRArmX - armSwing;
      let rArmYFin = 0;
      let rArmZFin = drop + dRArmZ;
      let rElXFin = -Math.max(0, dREl) * 0.65;
      let rElYFin = dREl * 0.55;
      let rHandXFin = hasAP ? clamp(-finite(ap.rHandX, 0), -0.65, 0.65) : (-0.05 - strideCos * 0.08 * moveW);
      let rHandYFin = hasAP ? clamp(finite(ap.rHandY, 0), -0.65, 0.65) : (0.04 + breath * 0.03);
      let rHandZFin = hasAP ? clamp(finite(ap.rHandZ, 0), -0.55, 0.55) : (-0.04 * moveW * stride);

      let lArmXFin = dLArmX + armSwing;
      let lArmYFin = 0;
      let lArmZFin = -drop + dLArmZ;
      let lElXFin = -Math.max(0, -dLEl) * 0.65;
      let lElYFin = dLEl * 0.55;
      let lHandXFin = hasAP ? clamp(-finite(ap.lHandX, 0), -0.65, 0.65) : (-0.05 + strideCos * 0.08 * moveW);
      let lHandYFin = hasAP ? clamp(finite(ap.lHandY, 0), -0.65, 0.65) : (-0.04 - breath * 0.03);
      let lHandZFin = hasAP ? clamp(finite(ap.lHandZ, 0), -0.55, 0.55) : (0.04 * moveW * stride);

      // Smooth P.holdPose upper-body arm & wrist blending for generic GLBs (Kurogane, uploads) & Igris!
      if (
        !inCombat && !flying && !gliding && !swimming && posture === 'stand' &&
        p.holdPose && p.holdPose.active && computeHoldPoseTargets(p.holdPose, safeT, drop, _HOLD_POSE_OUT)
      ) {
        const H = _HOLD_POSE_OUT;
        const hbW = H.blend;
        if (H.useRight) {
          rArmXFin = lerp(rArmXFin, H.rArmX, hbW);
          rArmYFin = lerp(rArmYFin, H.rArmY, hbW);
          rArmZFin = lerp(rArmZFin, H.rArmZ, hbW);
          rElXFin = lerp(rElXFin, H.rElX, hbW);
          rElYFin = lerp(rElYFin, H.rElY, hbW);
          rHandXFin = lerp(rHandXFin, H.rHandX, hbW);
          rHandYFin = lerp(rHandYFin, H.rHandY, hbW);
          rHandZFin = lerp(rHandZFin, H.rHandZ, hbW);
        }
        if (H.useLeft) {
          lArmXFin = lerp(lArmXFin, H.lArmX, hbW);
          lArmYFin = lerp(lArmYFin, H.lArmY, hbW);
          lArmZFin = lerp(lArmZFin, H.lArmZ, hbW);
          lElXFin = lerp(lElXFin, H.lElX, hbW);
          lElYFin = lerp(lElYFin, H.lElY, hbW);
          lHandXFin = lerp(lHandXFin, H.lHandX, hbW);
          lHandYFin = lerp(lHandYFin, H.lHandY, hbW);
          lHandZFin = lerp(lHandZFin, H.lHandZ, hbW);
        }
      }

      if (frames.rightUpperArm) {
        applyGLBBoneCharDelta(frames.rightUpperArm, rArmXFin, rArmYFin, rArmZFin, a);
      }
      if (frames.leftUpperArm) {
        applyGLBBoneCharDelta(frames.leftUpperArm, lArmXFin, lArmYFin, lArmZFin, a);
      }
      if (frames.rightLowerArm) {
        applyGLBBoneCharDelta(frames.rightLowerArm, rElXFin, rElYFin, 0, a);
      }
      if (frames.leftLowerArm) {
        applyGLBBoneCharDelta(frames.leftLowerArm, lElXFin, lElYFin, 0, a);
      }
      if (frames.rightHand) {
        applyGLBBoneCharDelta(frames.rightHand, rHandXFin, rHandYFin, rHandZFin, a);
      }
      if (frames.leftHand) {
        applyGLBBoneCharDelta(frames.leftHand, lHandXFin, lHandYFin, lHandZFin, a);
      }

      // Legs (character space: -X swings thigh forward, +X bends knee backward)
      if (frames.rightUpperLeg) {
        applyGLBBoneCharDelta(frames.rightUpperLeg, dRLegX + legSwing, 0, 0, a);
      }
      if (frames.leftUpperLeg) {
        applyGLBBoneCharDelta(frames.leftUpperLeg, dLLegX - legSwing, 0, 0, a);
      }
      if (frames.rightLowerLeg) {
        applyGLBBoneCharDelta(frames.rightLowerLeg, kneeBendR, 0, 0, a);
      }
      if (frames.leftLowerLeg) {
        applyGLBBoneCharDelta(frames.leftLowerLeg, kneeBendL, 0, 0, a);
      }
    }

    // 4) Procedural Igris helmet plume (10 bones), 3-chain knight cape, pauldrons & crimson visor/aura glow
    if (igrisCtrl) {
      igrisCtrl.update(safeDt, safeT, p, null);
    }
  }

  /**
   * Expose live pose & visual diagnostics for automated QA verification
   * (computes true bone-skinned posed vertex minY relative to root ground origin, excluding outlines/FX).
   */
  function getPoseDebug() {
    ensureScratch(THREE);
    // Update ancestor chain (hero.root terrain pos) FIRST, then full SkinnedMesh subtree via updateMatrixWorld!
    root.updateWorldMatrix(true, false);
    root.updateMatrixWorld(true);
    root.getWorldPosition(_sVecC);
    const rootY = finite(_sVecC.y, 0);

    let minWorldY = Infinity;
    model.traverse((obj) => {
      if (!obj || !obj.isMesh || !obj.visible) return;
      if (obj.userData && (obj.userData.isAnimeOutline || obj.userData.isAnimeAccent)) return;
      const posAttr = obj.geometry && obj.geometry.attributes && obj.geometry.attributes.position;
      if (!posAttr) return;
      if (obj.isSkinnedMesh && obj.skeleton && typeof obj.skeleton.update === 'function') {
        obj.skeleton.update();
      }
      const stride = posAttr.count > 4000 ? 2 : 1;
      for (let i = 0; i < posAttr.count; i += stride) {
        _sVecA.fromBufferAttribute(posAttr, i);
        if (obj.isSkinnedMesh && typeof obj.applyBoneTransform === 'function') {
          obj.applyBoneTransform(i, _sVecA);
        }
        _sVecA.applyMatrix4(obj.matrixWorld);
        if (Number.isFinite(_sVecA.y) && _sVecA.y < minWorldY) {
          minWorldY = _sVecA.y;
        }
      }
    });
    const rootMinY = Number.isFinite(minWorldY) ? (minWorldY - rootY) : 0;

    let spinePitch = finite(motionGroup.rotation.x, 0);
    let totalTorsoLean = finite(motionGroup.rotation.x, 0);
    let headCounterPitch = 0;
    let kneeBendL = 0;
    let kneeBendR = 0;
    let activePosture = st.lastPosture;
    const activeCtrl = dedicatedHumanoidCtrl || autoRig;

    if (activeCtrl && activeCtrl.poseState) {
      const ps = activeCtrl.poseState;
      totalTorsoLean = finite(ps.hipRx + ps.spRx + ps.chRx, 0);
      headCounterPitch = finite(ps.nkRx + ps.hdRx, 0);
      spinePitch = finite(totalTorsoLean + motionGroup.rotation.x, 0);
      kneeBendL = Math.max(0, finite(ps.lKnee, 0));
      kneeBendR = Math.max(0, finite(ps.rKnee, 0));
      activePosture = activeCtrl.activePosture || st.lastPosture;
    } else if (shanksCtrl && typeof shanksCtrl.getSpinePitch === 'function') {
      spinePitch = finite(shanksCtrl.getSpinePitch() + motionGroup.rotation.x, 0);
      totalTorsoLean = typeof shanksCtrl.getTotalTorsoLean === 'function'
        ? finite(shanksCtrl.getTotalTorsoLean(), 0)
        : spinePitch;
      headCounterPitch = typeof shanksCtrl.getHeadCounterPitch === 'function'
        ? finite(shanksCtrl.getHeadCounterPitch(), 0)
        : 0;
      activePosture = st.lastLevitating ? 'levitate' : st.lastPosture;
    }

    // Live world-space armSpan between left and right hand anchors
    let armSpan = 0;
    const lAnchor = (activeCtrl && activeCtrl.leftHandTip) || hb.leftHand || hb.leftLowerArm;
    const rAnchor = (activeCtrl && activeCtrl.rightHandTip) || hb.rightHand || hb.rightLowerArm;
    if (lAnchor && rAnchor && typeof lAnchor.getWorldPosition === 'function' && typeof rAnchor.getWorldPosition === 'function') {
      lAnchor.getWorldPosition(_sVecA);
      rAnchor.getWorldPosition(_sVecB);
      const d = _sVecA.distanceTo(_sVecB);
      if (Number.isFinite(d)) armSpan = d;
    }

    const rigType = rigifyCtrl
      ? 'rigify'
      : (youngGojoCtrl ? 'youngGojo' : (gokuCtrl ? 'gokuDBSZ' : (autoRig ? 'autoRig18' : (shanksCtrl ? 'shanks' : 'glb'))));
    const av = handle._animeVisuals;
    const minFootY = finite(rootMinY, 0);
    const fState = activeCtrl?.faceState;
    const punchStyle = (activeCtrl && activeCtrl.punchStyle)
      || (shanksCtrl ? 'shanks_sword' : null);
    const shGait = shanksCtrl ? shanksCtrl.gait : null;
    const handSrc = (activeCtrl && activeCtrl.handStateL) ? activeCtrl : (igrisCtrl && igrisCtrl.handStateL ? igrisCtrl : activeCtrl);
    return {
      rigType,
      modelId: (entry && entry.id) || null,
      formTier: (entry && Number.isFinite(entry.formTier)) ? entry.formTier : 1,
      combatStyle: (entry && entry.combatStyle) || null,
      boneCount,
      activePosture,
      groundOffsetY: finite(motionGroup.position.y, 0),
      minFootY,
      orbsVisible: !!(rigifyCtrl && typeof rigifyCtrl.areOrbsVisible === 'function' && rigifyCtrl.areOrbsVisible()),
      armSpan: finite(armSpan, 0),
      kneeBendL,
      kneeBendR,
      posture: st.lastPosture,
      walkMode: !!st.lastWalkMode,
      levitating: !!st.lastLevitating,
      rootMinY: minFootY,
      spinePitch,
      totalTorsoLean,
      headCounterPitch,
      hasOutline: !!(av && !av.disposed && Array.isArray(av.outlineMeshes) && av.outlineMeshes.length > 0),
      hasAccentFX: !!(av && !av.disposed && Array.isArray(av.accentMeshes) && av.accentMeshes.length > 0),
      shaderVersion: (av && !av.disposed) ? (av.shaderVersion || 'anime_hero_cel_v6') : null,
      maxFloorDelta: activeCtrl ? finite(activeCtrl.maxFloorDelta, 0) : 0,
      subStepped: true,
      outlineCount: (av && !av.disposed && Array.isArray(av.outlineMeshes)) ? av.outlineMeshes.length : 0,
      facialRigActive: !!(rigifyCtrl?.facialRigActive || youngGojoCtrl?.facialRigActive || autoRig?.updateShapes),
      facialState: fState ? fState.state : null,
      blinkWeight: fState ? finite(fState.blinkWeight, 0) : 0,
      jawOpen: fState ? finite(fState.jawOpen, 0) : 0,
      browFurrow: fState ? finite(fState.browFurrow, 0) : 0,
      gokuMode: gokuCtrl ? (gokuCtrl.gokuMode || null) : null,
      honoredOne: youngGojoCtrl ? !!youngGojoCtrl.honoredOne : false,
      handGestureL: handSrc?.handStateL ? handSrc.handStateL.sign : (handSrc?.handSignL || null),
      handGestureR: handSrc?.handStateR ? handSrc.handStateR.sign : (handSrc?.handSignR || null),
      fingerCurlL: handSrc?.handStateL
        ? [
            finite(handSrc.handStateL.curl[0], 0),
            finite(handSrc.handStateL.curl[1], 0),
            finite(handSrc.handStateL.curl[2], 0),
            finite(handSrc.handStateL.curl[3], 0),
            finite(handSrc.handStateL.curl[4], 0),
          ]
        : null,
      fingerCurlR: handSrc?.handStateR
        ? [
            finite(handSrc.handStateR.curl[0], 0),
            finite(handSrc.handStateR.curl[1], 0),
            finite(handSrc.handStateR.curl[2], 0),
            finite(handSrc.handStateR.curl[3], 0),
            finite(handSrc.handStateR.curl[4], 0),
          ]
        : null,
      youngGojoCleanedTris: youngGojoCtrl
        ? (youngGojoCtrl.cleanedTris || (model && model.userData && model.userData._youngGojoCleanedTris) || null)
        : null,
      punchStyle,
      strikeKind: activeCtrl ? (activeCtrl.strikeKind || null) : null,
      isKickHit: activeCtrl ? !!activeCtrl.isKickHit : false,
      dashPoseActive: activeCtrl ? !!activeCtrl.dashPoseActive : !!st.lastDashing,
      walkBlend: activeCtrl ? clamp(finite(activeCtrl.walkBlend, 0), 0, 1) : (shGait ? clamp(finite(shGait.walkBlend, 0), 0, 1) : 0),
      runBlend: activeCtrl ? clamp(finite(activeCtrl.runBlend, 0), 0, 1) : (shGait ? clamp(finite(shGait.runBlend, 0), 0, 1) : 0),
      sprintBlend: activeCtrl ? clamp(finite(activeCtrl.sprintBlend, 0), 0, 1) : (shGait ? clamp(finite(shGait.sprintBlend, 0), 0, 1) : 0),
      hipShiftX: activeCtrl ? finite(activeCtrl.hipShiftX, 0) : 0,
      punchSnapT: activeCtrl ? clamp(finite(activeCtrl.punchSnapT, 0), 0, 1) : 0,
    };
  }

  let weaponHiddenForProp = false;
  function setWeaponHiddenForProp(hidden) {
    const h = !!hidden;
    weaponHiddenForProp = h;
    handle._weaponHiddenForProp = h;
    if (igrisCtrl && typeof igrisCtrl.setWeaponHidden === 'function') {
      igrisCtrl.setWeaponHidden(h);
    }
    if (shanksCtrl && typeof shanksCtrl.setWeaponHiddenForProp === 'function') {
      shanksCtrl.setWeaponHiddenForProp(h);
    }
  }

  const handle = {
    kind: 'glb',
    entry,
    root,
    model,
    vrm: null,
    hb,
    sc: safeSc,
    baseY,
    height: targetHeight,
    swordMount,
    sayaMount,
    scarfMount,
    visionMount,
    handAnchorR,
    handAnchorL,
    getHandSocket(side) {
      return (side === 'left' || side === 'L' || side === 'l') ? handAnchorL : handAnchorR;
    },
    setWeaponHiddenForProp,
    _weaponHiddenForProp: false,
    mixer,
    clips,
    updateGLB,
    update: updateGLB,
    getWeaponTipWorldPos,
    getPoseDebug,
    rigifyRig: rigifyCtrl,
    youngGojoRig: youngGojoCtrl,
    gokuRig: gokuCtrl,
    // Expose dedicated controllers on autoRig as well so anime_hero_skills.js hand-trail anchors work seamlessly!
    autoRig: autoRig || rigifyCtrl || youngGojoCtrl || gokuCtrl,
    shanks: shanksCtrl,
    igris: igrisCtrl,
    _motionGroup: motionGroup,
    _normGroup: normGroup,
    _frames: frames,
    _restArmDrop: restArmDrop,
    _actions: actions,
    _crossfadeTo: crossfadeTo,
    _animeVisuals: null,
    _disposed: false,
    dispose() {
      disposeAvatarHandle(handle);
    },
  };

  // Automatically upgrade graphics, inverted-hull anime ink outlines & 3D detail accents on Featured Anime Legends
  // (runs uniformly for BOTH in-game play AND the 3D studio preview pedestal!)
  const skillProf = entry && entry.skillProfile;
  if (skillProf === 'gojo' || skillProf === 'sukuna' || skillProf === 'shanks' || skillProf === 'young_gojo' || skillProf === 'goku') {
    if (handle.autoRig && !youngGojoCtrl && !gokuCtrl) prepareHeroDeformation(THREE, handle.autoRig);
    enhanceAnimeHeroVisuals(THREE, handle, skillProf);
  }

  return handle;
}

/**
 * Universal .VRM + .GLB Playable Avatar Loader.
 * Auto-detects format cleanly and falls back to GLB if a .vrm-named file has no VRM extension.
 *
 * @param {{ THREE: any, GLTFLoader: any, importVRM?: Function, enhanceVRMTextures?: Function, vrmEyeTarget?: any, forPreview?: boolean }} ctx
 * @param {object} entry
 */
export async function loadAvatarModel(ctx, entry) {
  if (!ctx || !ctx.THREE) {
    throw new Error('loadAvatarModel requires ctx.THREE');
  }
  const { THREE, GLTFLoader, importVRM } = ctx;
  ensureScratch(THREE);

  if (!entry || entry.format === 'proc' || !entry.url) {
    return {
      kind: 'proc',
      entry: entry || CHARACTER_ROSTER[CHARACTER_ROSTER.length - 1],
      root: null,
      vrm: null,
      hb: null,
      sc: 1,
      baseY: 0,
      height: 1.74,
      swordMount: null,
      sayaMount: null,
      scarfMount: null,
      visionMount: null,
      handAnchorR: null,
      handAnchorL: null,
      getHandSocket() { return null; },
      setWeaponHiddenForProp() {},
      updateGLB: null,
      dispose() {},
    };
  }

  if (!GLTFLoader) {
    throw new Error('loadAvatarModel requires ctx.GLTFLoader');
  }

  const fmtHint = (entry.format === 'vrm' || entry.format === 'glb')
    ? entry.format
    : detectAvatarFormat(entry.url || entry.name);

  let vm = null;
  let gltf = null;

  if (fmtHint === 'vrm' && typeof importVRM === 'function') {
    try {
      vm = await importVRM();
    } catch (_err) {
      vm = null;
    }
  }

  if (vm && vm.VRMLoaderPlugin) {
    const vrmLoader = new GLTFLoader();
    if (entry.id === 'kaito-vrm' && entry.url === './models/kaito.vrm') vrmLoader.register(avatarBatches);
    vrmLoader.register((parser) => new vm.VRMLoaderPlugin(parser));
    try {
      gltf = await vrmLoader.loadAsync(entry.url);
    } catch (vrmErr) {
      // If a .vrm-named upload fails inside VRMLoaderPlugin, retry once as plain GLB before propagating
      const msg = String(vrmErr && vrmErr.message || '');
      const isNetworkErr = /404|failed to fetch|network|enoent|abort/i.test(msg);
      if (isNetworkErr) throw vrmErr;
      const plainLoader = new GLTFLoader();
      gltf = await plainLoader.loadAsync(entry.url);
    }
  } else {
    const plainLoader = new GLTFLoader();
    gltf = await plainLoader.loadAsync(entry.url);
  }

  const vrm = gltf && gltf.userData && gltf.userData.vrm ? gltf.userData.vrm : null;
  if (vrm) {
    return buildVRMHandle(THREE, gltf, vrm, vm, entry, ctx);
  }
  return buildGLBHandle(THREE, gltf, entry);
}

/* ============================================================================
 * 6. LIVE PREVIEW POSE DRIVER (VRM + GLB + PROC, 4 SHOWCASE POSES)
 * ============================================================================ */

function setVrmExprSafe(em, names, val) {
  if (!em || typeof em.setValue !== 'function') return;
  const safeVal = clamp(finite(val, 0), 0, 1);
  for (let i = 0; i < names.length; i++) {
    const nm = names[i];
    if (typeof em.getExpression === 'function' && em.getExpression(nm)) {
      em.setValue(nm, safeVal);
      return;
    }
  }
  try { em.setValue(names[0], safeVal); } catch (_e) { /* noop */ }
}

function dampVrmBone(b, sgn, rx, ry, rz, a) {
  if (!b || !b.rotation) return;
  const tx = finite(sgn * rx, 0);
  const ty = finite(ry, 0);
  const tz = finite(sgn * rz, 0);
  const cx = finite(b.rotation.x, 0);
  const cy = finite(b.rotation.y, 0);
  const cz = finite(b.rotation.z, 0);
  b.rotation.set(
    cx + (tx - cx) * a,
    cy + (ty - cy) * a,
    cz + (tz - cz) * a
  );
}

function posePreviewVrmFingers(hb, sgn, fistL, fistR, a) {
  const fL = clamp(finite(fistL, 0.16), 0, 1);
  const fR = clamp(finite(fistR, 0.16), 0, 1);
  for (let i = 0; i < 4; i++) {
    const k = 1 + i * 0.06;
    const rProx = lerp(-0.14 - i * 0.04, -1.06 * k, fR);
    const rInt  = lerp(-0.18 - i * 0.04, -1.24 * k, fR);
    const rDist = lerp(-0.10, -0.78, fR);
    dampVrmBone(hb[R_FINGER_PROX[i]], sgn, 0, 0, rProx, a);
    dampVrmBone(hb[R_FINGER_INT[i]],  sgn, 0, 0, rInt,  a);
    dampVrmBone(hb[R_FINGER_DIST[i]], sgn, 0, 0, rDist, a);

    const lCurl = lerp(0.12 + i * 0.04, 1.05 + i * 0.05, fL);
    dampVrmBone(hb[L_FINGER_PROX[i]], sgn, 0, 0, lCurl, a);
    dampVrmBone(hb[L_FINGER_INT[i]],  sgn, 0, 0, lCurl * 1.12, a);
    dampVrmBone(hb[L_FINGER_DIST[i]], sgn, 0, 0, lCurl * 0.65, a);
  }
  dampVrmBone(hb.rightThumbProximal, sgn, lerp(0.10, 0.40, fR), lerp(-0.08, -0.30, fR), lerp(-0.10, -0.45, fR), a);
  dampVrmBone(hb.leftThumbProximal,  sgn, lerp(0.10, 0.40, fL), lerp(0.08, 0.30, fL),   lerp(0.10, 0.45, fL),  a);
}

function computePreviewPoseValues(poseName, t) {
  const P = PREVIEW_POSE;
  const br = Math.sin(t * 2.15);
  const br2 = Math.cos(t * 1.35);

  // Reset to clean heroic relaxed idle baseline
  P.hipY = br * 0.009;
  P.hipRx = 0; P.hipRy = br2 * 0.035; P.hipRz = Math.sin(t * 0.95) * 0.018;
  P.spRx = -0.02 + br * 0.014; P.spRz = -P.hipRz * 0.55;
  P.chRx = -0.015 + br * 0.016; P.chRy = -P.hipRy * 0.4; P.chRz = -P.hipRz * 0.45;
  P.hdRx = 0.02 + Math.sin(t * 1.1) * 0.025;
  P.hdRy = Math.sin(t * 0.72) * 0.095;
  P.hdRz = Math.sin(t * 0.85) * 0.035;
  P.rShZ = -0.04 + br * 0.012;
  P.lShZ = 0.04 - br * 0.012;

  P.rArmX = 0.05 + br * 0.025; P.rArmY = -0.05; P.rArmZ = -1.24 - br * 0.022;
  P.rElX = 0; P.rElY = 0.28 + br * 0.03; P.rHandY = 0; P.rHandZ = -0.04;
  P.lArmX = 0.04 - br * 0.02; P.lArmY = 0.05; P.lArmZ = 1.24 + br * 0.022;
  P.lElX = 0; P.lElY = -0.26 - br * 0.03; P.lHandY = 0; P.lHandZ = 0.04;

  P.rLegX = 0.03;  P.rLegY = -0.08; P.rLegZ = 0.065;  P.rKnee = -0.05; P.rFoot = 0.02;
  P.lLegX = -0.02; P.lLegY = 0.08;  P.lLegZ = -0.065; P.lKnee = -0.03; P.lFoot = 0.01;
  P.fistL = 0.18; P.fistR = 0.18;
  P.joy = 0.08; P.angry = 0; P.aa = 0;

  if (poseName === 'ready') {
    const pulse = Math.sin(t * 3.1);
    P.hipY = -0.055 + pulse * 0.010;
    P.hipRx = -0.06; P.hipRy = -0.34; P.hipRz = 0.03;
    P.spRx = -0.09 + pulse * 0.015; P.spRz = 0.02;
    P.chRx = -0.07 + pulse * 0.015; P.chRy = -0.18; P.chRz = 0.02;
    P.hdRx = 0.09; P.hdRy = 0.44 + Math.sin(t * 1.4) * 0.04; P.hdRz = -0.05;
    P.rShZ = 0.08; P.lShZ = -0.02;

    // Right arm raised in crisp diagonal anime swordsman combat guard!
    P.rArmX = 0.92 + pulse * 0.045;
    P.rArmY = 0.24;
    P.rArmZ = -0.46 + pulse * 0.035;
    P.rElX = 0.12;
    P.rElY = 0.88 - pulse * 0.04;
    P.rHandY = -0.14;
    P.rHandZ = -0.18;

    // Left arm extended forward/out as balanced counter-guard
    P.lArmX = 0.56 - pulse * 0.03;
    P.lArmY = -0.32;
    P.lArmZ = 0.82 - pulse * 0.025;
    P.lElX = 0;
    P.lElY = -0.68;
    P.lHandZ = 0.12;

    // Grounded martial wide stance
    P.rLegX = -0.26; P.rLegY = -0.20; P.rLegZ = 0.16;  P.rKnee = -0.28; P.rFoot = 0.14;
    P.lLegX = 0.30;  P.lLegY = 0.12;  P.lLegZ = -0.13; P.lKnee = -0.34; P.lFoot = 0.16;
    P.fistL = 0.86; P.fistR = 0.96;
    P.joy = 0; P.angry = 0.52; P.aa = 0;
    return P;
  }

  if (poseName === 'wave') {
    const w = Math.sin(t * 6.4);
    const sway = Math.sin(t * 2.1);
    P.hipY = 0.008 + Math.abs(sway) * 0.008;
    P.hipRy = sway * 0.08; P.hipRz = sway * 0.035;
    P.spRx = -0.01; P.spRz = -sway * 0.02;
    P.chRx = 0.02; P.chRy = 0.10 + sway * 0.05; P.chRz = 0.04 + sway * 0.025;
    P.hdRx = 0.03; P.hdRy = -0.08 - sway * 0.05; P.hdRz = 0.12 + w * 0.035;
    P.rShZ = 0.24; P.lShZ = 0.04;

    // Right arm lifted high & waving joyfully!
    P.rArmX = 0.42;
    P.rArmY = 0.12;
    P.rArmZ = 0.68 + w * 0.16;
    P.rElX = 0.16;
    P.rElY = 1.28 + w * 0.30;
    P.rHandY = w * 0.18;
    P.rHandZ = w * 0.22;

    // Left hand tucked playfully at waist/side
    P.lArmX = 0.14;
    P.lArmY = 0.18;
    P.lArmZ = 1.06;
    P.lElY = -0.64;
    P.lHandZ = 0.12;

    P.rLegX = 0.04; P.rLegZ = 0.06;  P.rKnee = -0.06;
    P.lLegX = -0.02; P.lLegZ = -0.08; P.lKnee = -0.04;
    P.fistL = 0.22; P.fistR = 0.05;
    P.joy = 0.88; P.angry = 0; P.aa = 0.16 + Math.max(0, w) * 0.12;
    return P;
  }

  if (poseName === 'dance') {
    const beat = t * 4.5;
    const sw = Math.sin(beat);
    const sw2 = Math.cos(beat);
    const hop = Math.abs(Math.sin(beat));
    const half = Math.sin(beat * 0.5);

    P.hipY = -0.045 + hop * 0.075;
    P.hipRx = -0.03 + hop * 0.03;
    P.hipRy = sw * 0.24;
    P.hipRz = sw * 0.095;
    P.spRx = -0.02; P.spRz = -sw * 0.06;
    P.chRx = 0.02 + hop * 0.04;
    P.chRy = -sw * 0.20;
    P.chRz = -sw * 0.08;
    P.hdRx = 0.03 - hop * 0.04;
    P.hdRy = sw * 0.16;
    P.hdRz = sw * 0.13;
    P.rShZ = 0.10 + sw * 0.12;
    P.lShZ = -0.10 + sw * 0.12;

    // Joyful alternating rhythmic anime arms
    P.rArmX = 0.58 + half * 0.45;
    P.rArmY = 0.22 * sw2;
    P.rArmZ = -0.22 + sw * 0.62;
    P.rElX = 0.15;
    P.rElY = 0.86 + sw2 * 0.42;
    P.rHandZ = sw * 0.24;

    P.lArmX = 0.58 - half * 0.45;
    P.lArmY = -0.22 * sw2;
    P.lArmZ = 0.22 + sw * 0.62;
    P.lElX = 0.15;
    P.lElY = -0.86 + sw2 * 0.42;
    P.lHandZ = sw * 0.24;

    // Rhythmic stepping bounce
    P.rLegX = Math.max(0, sw) * 0.34 - 0.04;
    P.rLegZ = 0.09 + Math.max(0, sw) * 0.06;
    P.rKnee = -0.10 - (1 - hop) * 0.28 - Math.max(0, sw) * 0.24;
    P.rFoot = Math.max(0, sw) * 0.18;

    P.lLegX = Math.max(0, -sw) * 0.34 - 0.04;
    P.lLegZ = -0.09 - Math.max(0, -sw) * 0.06;
    P.lKnee = -0.10 - (1 - hop) * 0.28 - Math.max(0, -sw) * 0.24;
    P.lFoot = Math.max(0, -sw) * 0.18;

    P.fistL = 0.12; P.fistR = 0.12;
    P.joy = 0.78; P.angry = 0; P.aa = 0.10 + hop * 0.16;
    return P;
  }

  return P;
}

/**
 * Animate ANY loaded VRM, GLB, or Procedural preview avatar cleanly across 4 showcase poses:
 * 'idle' | 'ready' | 'wave' | 'dance'
 *
 * @param {object} avatar - Handle from loadAvatarModel() OR { kind: 'proc', root } OR raw THREE.Object3D
 * @param {'idle'|'ready'|'wave'|'dance'} poseName
 * @param {number} t
 * @param {number} dt
 */
export function applyPreviewPose(avatar, poseName, t, dt) {
  if (!avatar) return;
  const safeT = finite(t, 0);
  const safeDt = (Number.isFinite(dt) && dt > 0) ? Math.min(dt, MAX_STEP_DT) : 0;
  const pose = (poseName === 'ready' || poseName === 'wave' || poseName === 'dance') ? poseName : 'idle';
  const P = computePreviewPoseValues(pose, safeT);
  const a = expAlpha(10.5, safeDt);

  // ---- 1) VRM PREVIEW ----
  if (avatar.kind === 'vrm' && avatar.vrm && avatar.hb) {
    const h = avatar.hb;
    const s = avatar.sgn != null ? avatar.sgn : (avatar.isV0 ? 1 : -1);

    dampVrmBone(h.hips, s, P.hipRx, P.hipRy, P.hipRz, a);
    dampVrmBone(h.spine, s, P.spRx, 0, P.spRz, a);
    if (h.chest && h.upperChest) {
      dampVrmBone(h.chest, s, P.chRx * 0.55, P.chRy * 0.55, P.chRz * 0.55, a);
      dampVrmBone(h.upperChest, s, P.chRx * 0.45, P.chRy * 0.45, P.chRz * 0.45, a);
    } else {
      dampVrmBone(h.chest || h.upperChest, s, P.chRx, P.chRy, P.chRz, a);
    }
    dampVrmBone(h.neck, s, P.hdRx * 0.35, P.hdRy * 0.35, P.hdRz * 0.35, a);
    dampVrmBone(h.head, s, P.hdRx * 0.65, P.hdRy * 0.65, P.hdRz * 0.65, a);

    dampVrmBone(h.rightShoulder, s, 0, 0, P.rShZ, a);
    dampVrmBone(h.leftShoulder,  s, 0, 0, P.lShZ, a);

    dampVrmBone(h.rightUpperArm, s, P.rArmX, P.rArmY, P.rArmZ, a);
    dampVrmBone(h.rightLowerArm, s, P.rElX, P.rElY, 0, a);
    dampVrmBone(h.rightHand, s, 0, P.rHandY, P.rHandZ, a);

    dampVrmBone(h.leftUpperArm, s, P.lArmX, P.lArmY, P.lArmZ, a);
    dampVrmBone(h.leftLowerArm, s, P.lElX, P.lElY, 0, a);
    dampVrmBone(h.leftHand, s, 0, P.lHandY, P.lHandZ, a);

    dampVrmBone(h.rightUpperLeg, s, P.rLegX, P.rLegY, P.rLegZ, a);
    dampVrmBone(h.rightLowerLeg, s, P.rKnee, 0, 0, a);
    dampVrmBone(h.rightFoot, s, P.rFoot, 0, 0, a);

    dampVrmBone(h.leftUpperLeg, s, P.lLegX, P.lLegY, P.lLegZ, a);
    dampVrmBone(h.leftLowerLeg, s, P.lKnee, 0, 0, a);
    dampVrmBone(h.leftFoot, s, P.lFoot, 0, 0, a);

    posePreviewVrmFingers(h, s, P.fistL, P.fistR, a);

    if (avatar.vrm.scene && avatar.vrm.scene.position) {
      avatar.vrm.scene.position.y = finite(avatar.baseY, 0) + finite(P.hipY, 0);
    }

    // Natural studio blinking + pose facial expression
    if (safeDt > 0) {
      avatar.blinkT = (Number.isFinite(avatar.blinkT) ? avatar.blinkT : 2.4) - safeDt;
      if (avatar.blinkT <= 0) {
        avatar.blinkP = 1.0;
        avatar.blinkT = 2.4 + Math.abs(Math.sin(safeT * 1.73)) * 2.4;
      }
      if ((avatar.blinkP || 0) > 0) {
        avatar.blinkP = Math.max(0, avatar.blinkP - safeDt * 7.2);
      }
    }
    const bl = (avatar.blinkP || 0) > 0 ? Math.sin(avatar.blinkP * Math.PI) : 0;

    if (!avatar.expr) avatar.expr = { angry: 0, joy: 0, sorrow: 0, aa: 0 };
    avatar.expr.joy   = damp(avatar.expr.joy,   P.joy,   9, safeDt);
    avatar.expr.angry = damp(avatar.expr.angry, P.angry, 9, safeDt);
    avatar.expr.aa    = damp(avatar.expr.aa,    P.aa,    11, safeDt);

    const em = avatar.vrm.expressionManager;
    if (em && typeof em.setValue === 'function') {
      setVrmExprSafe(em, EX_BLINK, bl);
      setVrmExprSafe(em, EX_JOY,   avatar.expr.joy);
      setVrmExprSafe(em, EX_ANGRY, avatar.expr.angry);
      setVrmExprSafe(em, EX_AA,    avatar.expr.aa);
    }

    // Step VRM SpringBone hair & cloth gently with safe clamped dt <= 0.04
    if (safeDt > 0 && typeof avatar.vrm.update === 'function') {
      avatar.vrm.update(safeDt);
    }
    return;
  }

  // ---- 2) GLB PREVIEW ----
  if (avatar.kind === 'glb') {
    const mg = avatar._motionGroup || avatar.root;
    const frames = avatar._frames;
    const drop = finite(avatar._restArmDrop, 0);

    // 2A) Shanks Bounty Rush 61-bone + 31-clip live studio preview
    if (avatar.shanks) {
      avatar.shanks.updatePreview(pose, safeT, safeDt);
      if (mg && mg.position && mg.rotation) {
        mg.position.set(0, damp(mg.position.y, 0, 12, safeDt), 0);
        mg.rotation.set(
          damp(mg.rotation.x, 0, 12, safeDt),
          damp(mg.rotation.y, pose === 'idle' ? Math.sin(safeT * 0.85) * 0.04 : 0, 10, safeDt),
          damp(mg.rotation.z, 0, 12, safeDt)
        );
        if (mg.scale) mg.scale.set(1, 1, 1);
      }
      if (avatar._animeVisuals) {
        PREVIEW_VIS_STATE.heroActive = false;
        PREVIEW_VIS_STATE.inCombat = pose === 'ready';
        PREVIEW_VIS_STATE.levitating = false;
        PREVIEW_VIS_STATE.isDomain = false;
        PREVIEW_VIS_STATE.previewReady = pose === 'ready';
        avatar._animeVisuals.update(safeDt, safeT, PREVIEW_VIS_STATE);
      }
      return;
    }

    // 2R) Gojo Shinjuku (Rigify 162) / Young Gojo (67) / Son Goku DBSZ (369) live studio preview
    const previewDedicatedCtrl = avatar.rigifyRig || avatar.youngGojoRig || avatar.gokuRig;
    if (previewDedicatedCtrl) {
      if (avatar.gokuRig) avatar.gokuRig.gokuMode = null;
      if (avatar.youngGojoRig) avatar.youngGojoRig.honoredOne = false;
      previewDedicatedCtrl.step(safeDt, safeT, null, pose);
      if (mg && mg.position && mg.rotation) {
        mg.position.set(0, damp(mg.position.y, 0, 12, safeDt), 0);
        mg.rotation.set(
          damp(mg.rotation.x, 0, 12, safeDt),
          damp(mg.rotation.y, pose === 'idle' ? Math.sin(safeT * 0.9) * 0.05 : 0, 10, safeDt),
          damp(mg.rotation.z, 0, 12, safeDt)
        );
        if (mg.scale) mg.scale.set(1, 1, 1);
      }
      if (avatar._animeVisuals) {
        PREVIEW_VIS_STATE.heroActive = false;
        PREVIEW_VIS_STATE.inCombat = pose === 'ready';
        PREVIEW_VIS_STATE.levitating = false;
        PREVIEW_VIS_STATE.isDomain = false;
        PREVIEW_VIS_STATE.previewReady = pose === 'ready';
        PREVIEW_VIS_STATE.punchFlare = 0;
        PREVIEW_VIS_STATE.blackFlash = false;
        PREVIEW_VIS_STATE.blinkHide = previewDedicatedCtrl.faceState ? finite(previewDedicatedCtrl.faceState.blinkWeight, 0) : 0;
        PREVIEW_VIS_STATE.gokuMode = null;
        PREVIEW_VIS_STATE.honoredOne = false;
        avatar._animeVisuals.update(safeDt, safeT, PREVIEW_VIS_STATE);
      }
      return;
    }

    // 2B) Auto-Skinned 19-Bone Anime Heroes (Gojo F1 / Sukuna F1 & F2) studio preview via springDamp!
    if (avatar.autoRig) {
      const smoothTime = sampleAutoRigTargetPose(avatar.autoRig, null, safeT, pose, safeDt);
      stepAutoRigBones(avatar.autoRig, safeDt, smoothTime);
      if (mg && mg.position && mg.rotation) {
        mg.position.set(0, damp(mg.position.y, 0, 12, safeDt), 0);
        mg.rotation.set(
          damp(mg.rotation.x, 0, 12, safeDt),
          damp(mg.rotation.y, pose === 'idle' ? Math.sin(safeT * 0.9) * 0.05 : 0, 10, safeDt),
          damp(mg.rotation.z, 0, 12, safeDt)
        );
        if (mg.scale) mg.scale.set(1, 1, 1);
      }
      if (avatar._animeVisuals) {
        PREVIEW_VIS_STATE.heroActive = false;
        PREVIEW_VIS_STATE.inCombat = pose === 'ready';
        PREVIEW_VIS_STATE.levitating = false;
        PREVIEW_VIS_STATE.isDomain = false;
        PREVIEW_VIS_STATE.previewReady = pose === 'ready';
        PREVIEW_VIS_STATE.punchFlare = 0;
        PREVIEW_VIS_STATE.blackFlash = false;
        PREVIEW_VIS_STATE.blinkHide = 0;
        avatar._animeVisuals.update(safeDt, safeT, PREVIEW_VIS_STATE);
      }
      return;
    }

    // Step embedded mixer if present (crossfading between idle/dance/attack clips when available)
    if (avatar.mixer && typeof avatar.mixer.update === 'function') {
      if (typeof avatar._crossfadeTo === 'function') {
        if (pose === 'ready' && avatar._actions?.attack) avatar._crossfadeTo('attack', 0.22);
        else if ((pose === 'dance' || pose === 'wave') && avatar._actions?.dance) avatar._crossfadeTo('dance', 0.22);
        else if (avatar._actions?.idle) avatar._crossfadeTo('idle', 0.25);
      }
      if (safeDt > 0) avatar.mixer.update(safeDt);
    }

    // Apply live showcase wrapper motion (breathing, combat stance angle, wave sway, dance bounce)
    if (mg && mg.position && mg.rotation) {
      let targetY = finite(P.hipY, 0);
      let targetRx = 0;
      let targetRy = 0;
      let targetRz = 0;
      if (pose === 'idle') {
        targetY = Math.sin(safeT * 2.15) * 0.012;
        targetRy = Math.sin(safeT * 1.1) * 0.04;
      } else if (pose === 'ready') {
        targetY = -0.035 + Math.sin(safeT * 3.1) * 0.010;
        targetRx = 0.06;
        targetRy = -0.26;
        targetRz = -0.025;
      } else if (pose === 'wave') {
        targetY = 0.010 + Math.abs(Math.sin(safeT * 2.1)) * 0.014;
        targetRy = Math.sin(safeT * 2.1) * 0.12;
        targetRz = Math.sin(safeT * 3.2) * 0.045;
      } else if (pose === 'dance') {
        const beat = safeT * 4.5;
        targetY = -0.02 + Math.abs(Math.sin(beat)) * 0.085;
        targetRx = Math.cos(beat) * 0.045;
        targetRy = Math.sin(beat) * 0.26;
        targetRz = Math.sin(beat) * 0.08;
      }
      mg.position.set(0, damp(mg.position.y, targetY, 10, safeDt), 0);
      mg.rotation.set(
        damp(mg.rotation.x, targetRx, 10, safeDt),
        damp(mg.rotation.y, targetRy, 10, safeDt),
        damp(mg.rotation.z, targetRz, 10, safeDt)
      );
      if (mg.scale) mg.scale.set(1, 1, 1);
    }

    // Apply expressive character-space humanoid bone pose when rigged and not driven by embedded mixer
    if (!avatar.mixer && frames && _scratchReady) {
      const D = GLB_DELTA;
      D.hipRx = -P.hipRx; D.hipRy = P.hipRy; D.hipRz = -P.hipRz;
      D.spRx = -P.spRx;   D.spRy = 0;        D.spRz = -P.spRz;
      D.chRx = -P.chRx;   D.chRy = P.chRy;   D.chRz = -P.chRz;
      D.hdRx = -P.hdRx;   D.hdRy = P.hdRy;   D.hdRz = -P.hdRz;

      // Subtract neutral VRM idle offsets (-1.24 / +1.24) so A-pose GLBs pivot cleanly from rest!
      D.rArmX = -P.rArmX;
      D.rArmZ = drop - (P.rArmZ + 1.24) * 0.78;
      D.lArmX = -P.lArmX;
      D.lArmZ = -drop - (P.lArmZ - 1.24) * 0.78;

      const dREl = clamp((P.rElY - 0.28) * 0.72, -0.5, 1.15);
      const dLEl = clamp((P.lElY + 0.26) * 0.72, -1.15, 0.5);
      D.rElX = -Math.max(0, dREl) * 0.65;
      D.rElY = dREl * 0.55;
      D.lElX = -Math.max(0, -dLEl) * 0.65;
      D.lElY = dLEl * 0.55;

      D.rLegX = -P.rLegX * 0.75;
      D.lLegX = -P.lLegX * 0.75;
      D.rKnee = clamp(-P.rKnee * 0.75, 0, 1.35);
      D.lKnee = clamp(-P.lKnee * 0.75, 0, 1.35);

      if (frames.hips) applyGLBBoneCharDelta(frames.hips, D.hipRx, D.hipRy, D.hipRz, a);
      if (frames.spine) applyGLBBoneCharDelta(frames.spine, D.spRx, D.spRy, D.spRz, a);
      if (frames.chest) applyGLBBoneCharDelta(frames.chest, D.chRx, D.chRy, D.chRz, a);
      if (frames.upperChest && frames.upperChest !== frames.chest) {
        applyGLBBoneCharDelta(frames.upperChest, D.chRx * 0.4, D.chRy * 0.4, D.chRz * 0.4, a);
      }
      if (frames.neck) applyGLBBoneCharDelta(frames.neck, D.hdRx * 0.35, D.hdRy * 0.35, D.hdRz * 0.35, a);
      if (frames.head) applyGLBBoneCharDelta(frames.head, D.hdRx * 0.65, D.hdRy * 0.65, D.hdRz * 0.65, a);

      if (frames.rightUpperArm) applyGLBBoneCharDelta(frames.rightUpperArm, D.rArmX, 0, D.rArmZ, a);
      if (frames.leftUpperArm)  applyGLBBoneCharDelta(frames.leftUpperArm,  D.lArmX, 0, D.lArmZ, a);
      if (frames.rightLowerArm) applyGLBBoneCharDelta(frames.rightLowerArm, D.rElX, D.rElY, 0, a);
      if (frames.leftLowerArm)  applyGLBBoneCharDelta(frames.leftLowerArm,  D.lElX, D.lElY, 0, a);
      if (frames.rightHand)     applyGLBBoneCharDelta(frames.rightHand, 0, finite(P.rHandY, 0) * 0.75, finite(P.rHandZ, 0) * 0.75, a);
      if (frames.leftHand)      applyGLBBoneCharDelta(frames.leftHand,  0, finite(P.lHandY, 0) * 0.75, finite(P.lHandZ, 0) * 0.75, a);

      if (frames.rightUpperLeg) applyGLBBoneCharDelta(frames.rightUpperLeg, D.rLegX, 0, 0, a);
      if (frames.leftUpperLeg)  applyGLBBoneCharDelta(frames.leftUpperLeg,  D.lLegX, 0, 0, a);
      if (frames.rightLowerLeg) applyGLBBoneCharDelta(frames.rightLowerLeg, D.rKnee, 0, 0, a);
      if (frames.leftLowerLeg)  applyGLBBoneCharDelta(frames.leftLowerLeg,  D.lKnee, 0, 0, a);
    }
    if (avatar.igris) {
      avatar.igris.update(safeDt, safeT, null, pose);
    }
    return;
  }

  // ---- 3) PROCEDURAL 3D AVATAR PREVIEW ----
  const procRoot = avatar.root || (avatar.isObject3D ? avatar : null);
  if (procRoot && procRoot.position && procRoot.rotation) {
    const baseY = finite(avatar.baseY, 0);
    let ty = baseY + Math.sin(safeT * 2.2) * 0.012;
    let rx = 0;
    let ry = Math.sin(safeT * 1.1) * 0.05;
    let rz = 0;

    if (pose === 'ready') {
      ty = baseY - 0.03 + Math.sin(safeT * 3.1) * 0.010;
      rx = 0.06;
      ry = -0.32;
      rz = -0.025;
    } else if (pose === 'wave') {
      ty = baseY + 0.012 + Math.abs(Math.sin(safeT * 2.2)) * 0.014;
      ry = Math.sin(safeT * 2.4) * 0.14;
      rz = Math.sin(safeT * 5.8) * 0.055;
    } else if (pose === 'dance') {
      const beat = safeT * 4.5;
      ty = baseY + Math.abs(Math.sin(beat)) * 0.085;
      rx = Math.cos(beat) * 0.045;
      ry = Math.sin(beat) * 0.28;
      rz = Math.sin(beat) * 0.085;
    }

    procRoot.position.y = damp(procRoot.position.y, ty, 10, safeDt);
    procRoot.rotation.x = damp(procRoot.rotation.x, rx, 10, safeDt);
    procRoot.rotation.y = damp(procRoot.rotation.y, ry, 10, safeDt);
    procRoot.rotation.z = damp(procRoot.rotation.z, rz, 10, safeDt);
  }
}

/* ============================================================================
 * 7. CELESTIAL 3D PREVIEW PEDESTAL (100% ANGLE-SAFE GLSL — PURE MULTIPLICATION)
 * ============================================================================ */

const RUNE_VERT = /* glsl */ `
varying vec2 vUv;
varying vec3 vLocal;
void main() {
  vUv = uv;
  vLocal = position;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}
`;

// Outer celestial astrolabe rune ring (pure multiplication + smoothstep)
const OUTER_RUNE_FRAG = /* glsl */ `
precision mediump float;
uniform float uTime;
uniform vec3 uAccent;
uniform vec3 uGold;
varying vec2 vUv;
varying vec3 vLocal;

void main() {
  float r = length(vLocal.xy);
  float rNorm = clamp((r - 0.90) / 0.38, 0.0, 1.0);
  float ang = atan(vLocal.y, vLocal.x);

  // Crisp inner & outer glowing ring borders
  float rimIn  = smoothstep(0.08, 0.01, abs(rNorm - 0.10));
  float rimOut = smoothstep(0.08, 0.01, abs(rNorm - 0.90));
  float midArc = smoothstep(0.045, 0.008, abs(rNorm - 0.52));

  // 12 zodiac constellation notches + 36 fine compass ticks
  float tick12 = smoothstep(0.84, 0.98, cos(ang * 12.0));
  float tick36 = smoothstep(0.90, 0.99, cos(ang * 36.0));
  float band12 = smoothstep(0.18, 0.30, rNorm) * (1.0 - smoothstep(0.72, 0.84, rNorm));
  float band36 = smoothstep(0.62, 0.70, rNorm) * (1.0 - smoothstep(0.84, 0.90, rNorm));

  // 4-point celestial diamond inlays around the ring
  float diaWave = 0.5 + 0.5 * sin(ang * 8.0 + uTime * 0.45);
  float dia = smoothstep(0.16, 0.02, abs(rNorm - 0.50) + abs(fract(ang * 1.27324 + 0.5) - 0.5) * 0.42);

  // Flowing starlight energy pulse sweeping around the ring
  float sweep = 0.58 + 0.42 * sin(ang * 2.0 - uTime * 1.65);
  float sweep2 = sweep * sweep;

  float pattern = rimIn * 0.95 + rimOut * 0.85 + midArc * (0.36 + 0.44 * sweep2)
                + tick12 * band12 * 0.82 + tick36 * band36 * 0.42 + dia * (0.45 + 0.35 * diaWave);

  float edgeFade = smoothstep(0.0, 0.09, rNorm) * (1.0 - smoothstep(0.91, 1.0, rNorm));
  float alpha = clamp(pattern * edgeFade * (0.68 + 0.24 * sweep), 0.0, 0.92);

  vec3 col = mix(uAccent, uGold, clamp(rimOut * 0.65 + tick12 * 0.45 + dia * 0.35, 0.0, 1.0));
  col *= (0.95 + 0.45 * sweep2);
  gl_FragColor = vec4(col, alpha);
}
`;

// Inner counter-rotating arcane star glyph ring (pure multiplication)
const INNER_RUNE_FRAG = /* glsl */ `
precision mediump float;
uniform float uTime;
uniform vec3 uAccent;
uniform vec3 uGold;
varying vec2 vUv;
varying vec3 vLocal;

void main() {
  float r = length(vLocal.xy);
  float rNorm = clamp((r - 0.52) / 0.35, 0.0, 1.0);
  float ang = atan(vLocal.y, vLocal.x);

  float ringA = smoothstep(0.07, 0.01, abs(rNorm - 0.16));
  float ringB = smoothstep(0.06, 0.01, abs(rNorm - 0.82));

  // Dashed celestial orbit track
  float dash = smoothstep(0.15, 0.55, sin(ang * 16.0 + uTime * 0.6));
  float orbit = smoothstep(0.07, 0.015, abs(rNorm - 0.48)) * dash;

  // 8-fold star petal wave
  float petalCurve = 0.50 + 0.28 * cos(ang * 8.0);
  float petal = smoothstep(0.075, 0.012, abs(rNorm - petalCurve));

  float pulse = 0.72 + 0.28 * sin(uTime * 2.2 + ang * 4.0);
  float pattern = ringA * 0.72 + ringB * 0.80 + orbit * 0.85 + petal * 0.78;
  float edgeFade = smoothstep(0.0, 0.10, rNorm) * (1.0 - smoothstep(0.90, 1.0, rNorm));
  float alpha = clamp(pattern * edgeFade * pulse * 0.78, 0.0, 0.88);

  vec3 col = mix(uGold, uAccent, clamp(0.45 + petal * 0.45 + orbit * 0.25, 0.0, 1.0));
  gl_FragColor = vec4(col * 1.15, alpha);
}
`;

// Subtle obsidian starlight deck inlay shimmer (pure multiplication)
const DECK_GLOW_FRAG = /* glsl */ `
precision mediump float;
uniform float uTime;
uniform vec3 uAccent;
varying vec2 vUv;
varying vec3 vLocal;

void main() {
  float r = length(vLocal.xy);
  float rNorm = clamp(r / 1.02, 0.0, 1.0);
  float inv = 1.0 - rNorm;
  float core = inv * inv * inv;
  float ring = smoothstep(0.04, 0.008, abs(rNorm - 0.42)) * 0.45
             + smoothstep(0.035, 0.006, abs(rNorm - 0.74)) * 0.35;
  float breath = 0.82 + 0.18 * sin(uTime * 1.9);
  float alpha = clamp((core * 0.34 + ring * 0.55) * breath * (1.0 - smoothstep(0.88, 1.0, rNorm)), 0.0, 0.52);
  gl_FragColor = vec4(uAccent * 1.12, alpha);
}
`;

// Soft volumetric upward spotlight cone glow (smooth Fresnel edge fade via NdotV*NdotV)
const CONE_VERT = /* glsl */ `
varying vec2 vUv;
varying vec3 vNormalV;
varying vec3 vViewDir;
void main() {
  vUv = uv;
  vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
  vNormalV = normalize(normalMatrix * normal);
  vViewDir = normalize(-mvPos.xyz);
  gl_Position = projectionMatrix * mvPos;
}
`;

const CONE_FRAG = /* glsl */ `
precision mediump float;
uniform float uTime;
uniform vec3 uAccent;
varying vec2 vUv;
varying vec3 vNormalV;
varying vec3 vViewDir;

void main() {
  // vUv.y = 0 at base (pedestal), 1 at top
  float vFadeBase = smoothstep(0.0, 0.14, vUv.y);
  float vFadeTop  = 1.0 - smoothstep(0.18, 1.0, vUv.y);
  float vFade = vFadeBase * vFadeTop * vFadeTop;

  // Soft silhouette falloff so cone edges never look sharp
  float ndv = abs(dot(normalize(vNormalV), normalize(vViewDir)));
  float softEdge = ndv * ndv;

  // Subtle vertical aurora shimmer curtain
  float curtain = 0.78 + 0.22 * sin(vUv.x * 18.84955 + uTime * 1.25) * cos(vUv.y * 5.0 - uTime * 0.85);
  float alpha = clamp(vFade * softEdge * curtain * 0.18, 0.0, 0.24);
  gl_FragColor = vec4(uAccent * 1.15 + vec3(0.08, 0.09, 0.12), alpha);
}
`;

// Crisp starlight rising motes shader (pure multiplication)
const MOTE_VERT = /* glsl */ `
attribute float aAlpha;
attribute float aScale;
varying float vAlpha;
void main() {
  vAlpha = aAlpha;
  vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
  float dist = max(0.8, -mvPos.z);
  gl_PointSize = clamp(aScale * (110.0 / dist), 2.0, 18.0);
  gl_Position = projectionMatrix * mvPos;
}
`;

const MOTE_FRAG = /* glsl */ `
precision mediump float;
uniform vec3 uAccent;
varying float vAlpha;

void main() {
  vec2 p = gl_PointCoord - vec2(0.5);
  float d2 = dot(p, p);
  if (d2 > 0.25) discard;
  float radial = clamp(1.0 - d2 * 4.0, 0.0, 1.0);
  float glow = radial * radial;
  float core = glow * glow;
  vec3 col = mix(uAccent, vec3(1.0, 0.97, 0.88), core * 0.75);
  gl_FragColor = vec4(col, glow * vAlpha * 0.92);
}
`;

/**
 * Create the Celestial 3D Character Preview Pedestal (radius ~ 1.15m, top flush at y = 0).
 *
 * @param {any} THREE
 * @param {string|number} [accentHex='#5ef4ff']
 * @returns {{ group: any, setAccent: (hex: string|number) => void, update: (dt: number, t: number) => void, dispose: () => void }}
 */
export function createPreviewPedestal(THREE, accentHex = '#5ef4ff') {
  ensureScratch(THREE);
  const group = new THREE.Group();
  group.name = 'celestial_preview_pedestal';

  const geometries = [];
  const materials = [];
  const trackGeo = (g) => { geometries.push(g); return g; };
  const trackMat = (m) => { materials.push(m); return m; };

  const targetAccent = new THREE.Color();
  const currentAccent = new THREE.Color();
  const goldColor = new THREE.Color('#f0d796');

  function parseAccentInto(hex, dst) {
    try {
      if (hex !== undefined && hex !== null) dst.set(hex);
      else dst.set('#5ef4ff');
    } catch (_err) {
      dst.set('#5ef4ff');
    }
  }
  parseAccentInto(accentHex, targetAccent);
  currentAccent.copy(targetAccent);

  // 1) Obsidian Starlight Platform (top flush at y = 0 so character feet ground seamlessly!)
  const obsidianMat = trackMat(new THREE.MeshStandardMaterial({
    color: 0x10172b,
    roughness: 0.30,
    metalness: 0.56,
  }));
  const plinthMat = trackMat(new THREE.MeshStandardMaterial({
    color: 0x0a0f1f,
    roughness: 0.42,
    metalness: 0.44,
  }));

  const deckGeo = trackGeo(new THREE.CylinderGeometry(1.12, 1.16, 0.11, 56));
  const deckMesh = new THREE.Mesh(deckGeo, obsidianMat);
  deckMesh.position.y = -0.055;
  deckMesh.receiveShadow = true;
  group.add(deckMesh);

  const plinthGeo = trackGeo(new THREE.CylinderGeometry(1.24, 1.32, 0.09, 56));
  const plinthMesh = new THREE.Mesh(plinthGeo, plinthMat);
  plinthMesh.position.y = -0.155;
  plinthMesh.receiveShadow = true;
  group.add(plinthMesh);

  // Subtle inlaid starlight mirror glow on deck surface
  const deckGlowGeo = trackGeo(new THREE.CircleGeometry(1.02, 48));
  const deckGlowMat = trackMat(new THREE.ShaderMaterial({
    vertexShader: RUNE_VERT,
    fragmentShader: DECK_GLOW_FRAG,
    uniforms: {
      uTime: { value: 0 },
      uAccent: { value: currentAccent.clone() },
    },
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  }));
  const deckGlowMesh = new THREE.Mesh(deckGlowGeo, deckGlowMat);
  deckGlowMesh.rotation.x = -HALF_PI;
  deckGlowMesh.position.y = 0.003;
  deckGlowMesh.renderOrder = 1;
  group.add(deckGlowMesh);

  // 2) Golden Beveled Trim Rings & 8 Celestial Rim Studs
  const goldMat = trackMat(new THREE.MeshStandardMaterial({
    color: 0xe8d094,
    roughness: 0.25,
    metalness: 0.80,
    emissive: 0x2b200a,
    emissiveIntensity: 0.32,
  }));
  const goldSubMat = trackMat(new THREE.MeshStandardMaterial({
    color: 0xc5a864,
    roughness: 0.30,
    metalness: 0.76,
    emissive: 0x1e1607,
    emissiveIntensity: 0.24,
  }));

  const topTrimGeo = trackGeo(new THREE.TorusGeometry(1.135, 0.021, 14, 72));
  const topTrim = new THREE.Mesh(topTrimGeo, goldMat);
  topTrim.rotation.x = HALF_PI;
  topTrim.position.y = -0.004;
  group.add(topTrim);

  const botTrimGeo = trackGeo(new THREE.TorusGeometry(1.255, 0.015, 12, 72));
  const botTrim = new THREE.Mesh(botTrimGeo, goldSubMat);
  botTrim.rotation.x = HALF_PI;
  botTrim.position.y = -0.112;
  group.add(botTrim);

  const studGeo = trackGeo(new THREE.OctahedronGeometry(0.030, 0));
  const studMat = trackMat(new THREE.MeshStandardMaterial({
    color: 0xffffff,
    emissive: currentAccent.clone(),
    emissiveIntensity: 1.25,
    roughness: 0.22,
    metalness: 0.45,
  }));
  for (let i = 0; i < 8; i++) {
    const ang = (i / 8) * TAU;
    const stud = new THREE.Mesh(studGeo, studMat);
    stud.position.set(Math.cos(ang) * 1.135, 0.006, Math.sin(ang) * 1.135);
    stud.scale.set(0.85, 0.45, 0.85);
    stud.rotation.y = -ang;
    group.add(stud);
  }

  // 3) Two Counter-Rotating Luminous Rune Rings (ANGLE-safe GLSL)
  const outerRuneGeo = trackGeo(new THREE.RingGeometry(0.90, 1.28, 72, 1));
  const outerRuneMat = trackMat(new THREE.ShaderMaterial({
    vertexShader: RUNE_VERT,
    fragmentShader: OUTER_RUNE_FRAG,
    uniforms: {
      uTime: { value: 0 },
      uAccent: { value: currentAccent.clone() },
      uGold: { value: goldColor.clone() },
    },
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
  }));
  const outerRune = new THREE.Mesh(outerRuneGeo, outerRuneMat);
  outerRune.rotation.x = -HALF_PI;
  outerRune.position.y = 0.014;
  outerRune.renderOrder = 2;
  group.add(outerRune);

  const innerRuneGeo = trackGeo(new THREE.RingGeometry(0.52, 0.87, 64, 1));
  const innerRuneMat = trackMat(new THREE.ShaderMaterial({
    vertexShader: RUNE_VERT,
    fragmentShader: INNER_RUNE_FRAG,
    uniforms: {
      uTime: { value: 0 },
      uAccent: { value: currentAccent.clone() },
      uGold: { value: goldColor.clone() },
    },
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
  }));
  const innerRune = new THREE.Mesh(innerRuneGeo, innerRuneMat);
  innerRune.rotation.x = -HALF_PI;
  innerRune.position.y = 0.019;
  innerRune.renderOrder = 3;
  group.add(innerRune);

  // 4) Subtle Upward Spotlight Cone Glow
  const coneGeo = trackGeo(new THREE.CylinderGeometry(0.92, 1.14, 2.25, 48, 1, true));
  const coneMat = trackMat(new THREE.ShaderMaterial({
    vertexShader: CONE_VERT,
    fragmentShader: CONE_FRAG,
    uniforms: {
      uTime: { value: 0 },
      uAccent: { value: currentAccent.clone() },
    },
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
  }));
  const coneMesh = new THREE.Mesh(coneGeo, coneMat);
  coneMesh.position.y = 1.125;
  coneMesh.renderOrder = 4;
  group.add(coneMesh);

  // 5) 42 Gently Rising Starlight Motes (deterministic golden-angle distribution, ZERO per-frame GC!)
  const MOTE_COUNT = 42;
  const motePos = new Float32Array(MOTE_COUNT * 3);
  const moteAlpha = new Float32Array(MOTE_COUNT);
  const moteScale = new Float32Array(MOTE_COUNT);
  const moteRadius = new Float32Array(MOTE_COUNT);
  const moteAngle0 = new Float32Array(MOTE_COUNT);
  const moteSpeed = new Float32Array(MOTE_COUNT);
  const motePhase = new Float32Array(MOTE_COUNT);
  const moteSwirl = new Float32Array(MOTE_COUNT);

  for (let i = 0; i < MOTE_COUNT; i++) {
    const f = i / MOTE_COUNT;
    moteAngle0[i] = i * 2.3999632; // Golden angle
    moteRadius[i] = 0.52 + ((i * 37) % 100) / 100 * 0.66;
    moteSpeed[i] = 0.16 + ((i * 53) % 100) / 100 * 0.18;
    motePhase[i] = f;
    moteSwirl[i] = (i % 2 === 0 ? 1 : -1) * (0.28 + ((i * 19) % 100) / 100 * 0.34);
    moteScale[i] = 0.55 + ((i * 29) % 100) / 100 * 0.85;
  }

  const moteGeo = trackGeo(new THREE.BufferGeometry());
  const posAttr = new THREE.BufferAttribute(motePos, 3);
  const alphaAttr = new THREE.BufferAttribute(moteAlpha, 1);
  const scaleAttr = new THREE.BufferAttribute(moteScale, 1);
  moteGeo.setAttribute('position', posAttr);
  moteGeo.setAttribute('aAlpha', alphaAttr);
  moteGeo.setAttribute('aScale', scaleAttr);

  const moteMat = trackMat(new THREE.ShaderMaterial({
    vertexShader: MOTE_VERT,
    fragmentShader: MOTE_FRAG,
    uniforms: {
      uAccent: { value: currentAccent.clone() },
    },
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  }));
  const motes = new THREE.Points(moteGeo, moteMat);
  motes.frustumCulled = false;
  motes.renderOrder = 5;
  group.add(motes);

  function syncAccentUniforms() {
    deckGlowMat.uniforms.uAccent.value.copy(currentAccent);
    outerRuneMat.uniforms.uAccent.value.copy(currentAccent);
    innerRuneMat.uniforms.uAccent.value.copy(currentAccent);
    coneMat.uniforms.uAccent.value.copy(currentAccent);
    moteMat.uniforms.uAccent.value.copy(currentAccent);
    studMat.emissive.copy(currentAccent);
  }

  function updateMotes(safeT) {
    for (let i = 0; i < MOTE_COUNT; i++) {
      const life = (motePhase[i] + safeT * moteSpeed[i]) % 1.0;
      const y = 0.05 + life * 2.28;
      const ang = moteAngle0[i] + safeT * moteSwirl[i] + Math.sin(safeT * 1.1 + i) * 0.14;
      const r = moteRadius[i] * (1.0 - life * 0.16);
      const o = i * 3;
      motePos[o] = Math.cos(ang) * r;
      motePos[o + 1] = y;
      motePos[o + 2] = Math.sin(ang) * r;

      const fadeIn = clamp(life / 0.18, 0, 1);
      const fadeOut = clamp((1.0 - life) / 0.28, 0, 1);
      const twinkle = 0.65 + 0.35 * Math.sin(safeT * 3.8 + i * 1.7);
      moteAlpha[i] = fadeIn * fadeOut * twinkle;
    }
    posAttr.needsUpdate = true;
    alphaAttr.needsUpdate = true;
  }

  // Initialize motes at t = 0 so pedestal looks lush immediately on frame 0
  updateMotes(0);

  let disposed = false;
  let elapsed = 0;

  return {
    group,

    setAccent(hex) {
      parseAccentInto(hex, targetAccent);
      // Apply immediately when paused / before first update, while update() keeps it smooth
      currentAccent.lerp(targetAccent, 0.35);
      if (elapsed <= 0) currentAccent.copy(targetAccent);
      syncAccentUniforms();
    },

    update(dt, t) {
      if (disposed) return;
      const safeDt = (Number.isFinite(dt) && dt > 0) ? Math.min(dt, 0.05) : 0;
      elapsed += safeDt;
      const safeT = Number.isFinite(t) ? t : elapsed;

      // Smoothly interpolate accent tint toward target
      if (safeDt > 0) {
        currentAccent.lerp(targetAccent, expAlpha(7.5, safeDt));
        syncAccentUniforms();
      }

      // Counter-rotate luminous celestial rune rings
      outerRune.rotation.z = safeT * 0.26;
      innerRune.rotation.z = -safeT * 0.44;

      deckGlowMat.uniforms.uTime.value = safeT;
      outerRuneMat.uniforms.uTime.value = safeT;
      innerRuneMat.uniforms.uTime.value = safeT;
      coneMat.uniforms.uTime.value = safeT;

      // Subtle rim stud pulse
      studMat.emissiveIntensity = 1.12 + 0.32 * Math.sin(safeT * 2.4);

      updateMotes(safeT);
    },

    dispose() {
      if (disposed) return;
      disposed = true;
      if (group.parent && typeof group.parent.remove === 'function') {
        group.parent.remove(group);
      }
      for (let i = 0; i < geometries.length; i++) {
        try { geometries[i]?.dispose?.(); } catch (_e) { /* noop */ }
      }
      for (let i = 0; i < materials.length; i++) {
        try { materials[i]?.dispose?.(); } catch (_e) { /* noop */ }
      }
      geometries.length = 0;
      materials.length = 0;
    },
  };
}

/* ============================================================================
 * 8. THOROUGH SAFE AVATAR DISPOSAL (NODE & CHROME SAFE)
 * ============================================================================ */

function disposeMaterialTree(mat, seenMats, seenTex) {
  if (!mat || seenMats.has(mat)) return;
  seenMats.add(mat);
  for (let i = 0; i < DISPOSE_TEX_SLOTS.length; i++) {
    const tex = mat[DISPOSE_TEX_SLOTS[i]];
    if (tex && !seenTex.has(tex) && typeof tex.dispose === 'function') {
      seenTex.add(tex);
      try { tex.dispose(); } catch (_e) { /* noop */ }
    }
  }
  if (typeof mat.dispose === 'function') {
    try { mat.dispose(); } catch (_e) { /* noop */ }
  }
}

/**
 * Thoroughly dispose an avatar handle's geometries, materials, textures, mixer,
 * and VRMUtils.deepDispose without throwing in Node or Chrome.
 *
 * @param {object|null|undefined} avatar
 * @param {object} [VRMUtils]
 */
export function disposeAvatarHandle(avatar, VRMUtils) {
  if (!avatar || avatar._disposed) return;
  avatar._disposed = true;

  // Dispose anime hero visuals (inverted-hull ink outlines, bone-anchored accents & custom ShaderMaterials)
  if (avatar._animeVisuals && typeof avatar._animeVisuals.dispose === 'function') {
    try { avatar._animeVisuals.dispose(); } catch (_e) { /* noop */ }
  }
  if (avatar.igris && typeof avatar.igris.dispose === 'function') {
    try { avatar.igris.dispose(); } catch (_e) { /* noop */ }
  }
  if (avatar.rigifyRig && typeof avatar.rigifyRig.disposeOrbs === 'function') {
    try { avatar.rigifyRig.disposeOrbs(); } catch (_e) { /* noop */ }
  }

  // Stop & uncache AnimationMixer
  if (avatar.mixer) {
    try {
      if (typeof avatar.mixer.stopAllAction === 'function') avatar.mixer.stopAllAction();
      if (typeof avatar.mixer.uncacheRoot === 'function') {
        avatar.mixer.uncacheRoot(avatar.model || avatar.root);
      }
    } catch (_e) { /* noop */ }
    avatar.mixer = null;
  }

  // Detach from parent scene graph cleanly
  const root = avatar.root || (avatar.vrm && avatar.vrm.scene) || null;
  if (root && root.parent && typeof root.parent.remove === 'function') {
    try { root.parent.remove(root); } catch (_e) { /* noop */ }
  }

  // Invoke VRMUtils.deepDispose when available
  const utils = VRMUtils || avatar._vrmUtils || null;
  if (utils && typeof utils.deepDispose === 'function') {
    if (avatar.vrm && avatar.vrm.scene) {
      try { utils.deepDispose(avatar.vrm.scene); } catch (_e) { /* noop */ }
    } else if (root) {
      try { utils.deepDispose(root); } catch (_e) { /* noop */ }
    }
  }

  // Explicitly dispose remaining geometries, materials, textures & skeletons across scene graph
  const seenGeos = new Set();
  const seenMats = new Set();
  const seenTex = new Set();
  const seenSkels = new Set();

  const traverseAndDispose = (node) => {
    if (!node || typeof node.traverse !== 'function') return;
    node.traverse((obj) => {
      if (!obj) return;
      if (obj.isSkinnedMesh && obj.skeleton && !seenSkels.has(obj.skeleton)) {
        seenSkels.add(obj.skeleton);
        if (typeof obj.skeleton.dispose === 'function') {
          try { obj.skeleton.dispose(); } catch (_e) { /* noop */ }
        }
      }
      if (obj.geometry && !seenGeos.has(obj.geometry) && typeof obj.geometry.dispose === 'function') {
        seenGeos.add(obj.geometry);
        try { obj.geometry.dispose(); } catch (_e) { /* noop */ }
      }
      if (obj.material) {
        if (Array.isArray(obj.material)) {
          for (let i = 0; i < obj.material.length; i++) {
            disposeMaterialTree(obj.material[i], seenMats, seenTex);
          }
        } else {
          disposeMaterialTree(obj.material, seenMats, seenTex);
        }
      }
    });
  };

  if (root) traverseAndDispose(root);
  if (avatar.vrm && avatar.vrm.scene && avatar.vrm.scene !== root) {
    traverseAndDispose(avatar.vrm.scene);
  }
}
