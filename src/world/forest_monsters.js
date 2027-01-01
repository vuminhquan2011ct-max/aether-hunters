// 3D GLB Forest Monster Ecosystem & Combat System for Aether Hunters
// Owns:
//  - Single-load async GLTF template loader + self-contained SkinnedMesh cloning (Three.js r170)
//  - 5 distinct species with zero-drift rest-pose procedural skeletal animation:
//      1. black_dragon  (Hắc Long Rừng Cổ)         — wide majestic wingbeats, sinuous neck/jaw roar, sweeping tail, quadruped stalk
//      2. the_monster   (Bọ Cạp Quái Thú)          — crouched insectoid prowl, snapping mandibles, arching scorpion tail & stinger-lash
//      3. forest_mutant (Quái Nhân Rừng Đột Biến)  — heavy hulking lumbering stride, shoulder roll, overhead double-fist ground slam
//      4. rachnera      (Nữ Vương Nhện Rachnera)   — authentic 8-leg alternating tetrapod spider skitter, poised torso & arm-slash lunge
//      5. miia          (Xà Nữ Miia)               — traveling sinusoidal S-wave across tail_1..10, swaying torso & whipping tail-strike
//  - 34 roaming monsters across BOTH forests:
//      * 24 in Primeval Rocky Mountain Forest Realm (realm_forest.js, center = (-4000, -7200), 1,300m x 1,300m)
//        including a dramatic 5-species showcase group right ahead of the spawn valley / stone bridge / natural rock arch
//      * 10 in Overworld Shadow Forest (Rừng Bóng Đêm Cổ Thụ, 2 of each species, strictly clear of POIs)
//  - Smooth AI state machine (patrol -> chase -> attack -> recover -> dying -> 30s respawn),
//    distance-culled rendering / bone animation / shadow casting for crisp 50-60 FPS,
//    full combat integration (damageInSlash, target HUD, auto-aim nearestTarget, minimap markers) & clean disposal.

const FOREST_CENTER_X = -4000;
const FOREST_CENTER_Z = -7200;
const FOREST_BASE_Y = 120.0;
const FOREST_WATER_Y = 119.80; // POOL_Y = -0.20 in realm_forest.js
const FOREST_MAX_R = 634; // Stay smoothly inside 650m realm radius

const RENDER_CULL_FOREST = 155;
const RENDER_CULL_OVERWORLD = 115;
const ANIM_CULL_DIST = 130;
const SHADOW_CULL_DIST = 42;
const RESPAWN_SECONDS = 30.0;
const DYING_SECONDS = 1.35;
const TARGET_HUD_TTL = 5.0;

export const FOREST_MONSTER_SPECIES = {
  black_dragon: {
    id: 'black_dragon',
    url: './models/monsters/black_dragon.glb',
    name: 'Ancient Forest Black Dragon',
    hp: 420,
    atk: 26,
    xp: 140,
    hitRadius: 3.6,
    speed: 5.4,
    color: 0xff5a36,
    accentCss: '#ff6a42',
    isDragon: true,
    height: 4.2,
    aggroRange: 27,
    leashRange: 68,
    attackRange: 5.6,
    attackDuration: 1.12,
    hitNorm: 0.54,
    recoverDuration: 0.92,
    attackCooldown: 1.35,
    kbResist: 0.35,
    dropChance: 1.0,
    darkBoost: {
      colorLift: 1.18,
      colorFloor: [0.72, 0.72, 0.76],
      bindMapAsEmissive: true,
      emissiveHex: 0x584844,
      emissiveIntensity: 0.24,
      eyeEmissiveHex: 0xff8f14,
      eyeEmissiveIntensity: 1.6,
      roughnessMin: 0.42,
      roughnessMax: 0.56,
      metalnessMax: 0.12,
    },
    bones: [
      'root', 'hips', 'spine', 'chest', 'neck', 'head', 'jaw',
      'tail_1', 'tail_2', 'tail_3', 'tail_4',
      'wing_L_1', 'wing_L_2', 'wing_L_3', 'wing_R_1', 'wing_R_2', 'wing_R_3',
      'arm_L', 'forearm_L', 'hand_L', 'arm_R', 'forearm_R', 'hand_R',
      'leg_L', 'shin_L', 'foot_L', 'leg_R', 'shin_R', 'foot_R',
    ],
  },
  the_monster: {
    id: 'the_monster',
    url: './models/monsters/the_monster.glb',
    name: 'Monster Scorpion',
    hp: 260,
    atk: 20,
    xp: 95,
    hitRadius: 2.2,
    speed: 6.2,
    color: 0xa4f038,
    accentCss: '#a4f038',
    isDragon: false,
    height: 2.85,
    aggroRange: 24,
    leashRange: 58,
    attackRange: 4.1,
    attackDuration: 0.86,
    hitNorm: 0.52,
    recoverDuration: 0.68,
    attackCooldown: 1.05,
    kbResist: 0.75,
    dropChance: 0.55,
    darkBoost: {
      colorLift: 1.16,
      bindMapAsEmissive: true,
      emissiveHex: 0x506044,
      emissiveIntensity: 0.28,
      eyeEmissiveHex: 0xf24714,
      eyeEmissiveIntensity: 1.4,
      roughnessMin: 0.36,
      roughnessMax: 0.54,
      metalnessMax: 0.16,
    },
    bones: [
      'root', 'hips', 'spine', 'chest', 'neck', 'head',
      'mandible_L', 'mandible_R',
      'arm_L', 'forearm_L', 'hand_L', 'arm_R', 'forearm_R', 'hand_R',
      'leg_L', 'shin_L', 'foot_L', 'leg_R', 'shin_R', 'foot_R',
      'tail_1', 'tail_2', 'tail_3', 'stinger',
    ],
  },
  forest_mutant: {
    id: 'forest_mutant',
    url: './models/monsters/forest_mutant.glb',
    name: 'Deepwood Mutant',
    hp: 310,
    atk: 24,
    xp: 110,
    hitRadius: 2.3,
    speed: 4.8,
    color: 0xd858ff,
    accentCss: '#d858ff',
    isDragon: false,
    height: 3.35,
    aggroRange: 23,
    leashRange: 56,
    attackRange: 4.3,
    attackDuration: 1.08,
    hitNorm: 0.56,
    recoverDuration: 0.88,
    attackCooldown: 1.25,
    kbResist: 0.45,
    dropChance: 0.60,
    darkBoost: {
      colorLift: 1.18,
      emissiveHex: 0x2a1438,
      emissiveIntensity: 0.13,
      roughnessMin: 0.38,
      roughnessMax: 0.84,
      metalnessMax: 0.35,
    },
    bones: [
      'root', 'hips', 'spine', 'chest', 'neck', 'head',
      'shoulder_L', 'arm_L', 'forearm_L', 'hand_L',
      'shoulder_R', 'arm_R', 'forearm_R', 'hand_R',
      'leg_L', 'shin_L', 'foot_L', 'leg_R', 'shin_R', 'foot_R',
    ],
  },
  rachnera: {
    id: 'rachnera',
    url: './models/monsters/rachnera.glb',
    name: 'Arachne Rachnera',
    hp: 240,
    atk: 19,
    xp: 90,
    hitRadius: 2.1,
    speed: 6.0,
    color: 0xff4ea8,
    accentCss: '#ff5eb2',
    isDragon: false,
    height: 2.6,
    aggroRange: 24,
    leashRange: 58,
    attackRange: 3.8,
    attackDuration: 0.78,
    hitNorm: 0.50,
    recoverDuration: 0.62,
    attackCooldown: 0.95,
    kbResist: 0.82,
    dropChance: 0.50,
    darkBoost: {
      colorLift: 1.06,
      emissiveHex: 0x26101c,
      emissiveIntensity: 0.08,
      roughnessMin: 0.42,
      roughnessMax: 0.82,
      metalnessMax: 0.25,
    },
    bones: [
      'root', 'hips', 'abdomen', 'spine', 'chest', 'neck', 'head',
      'arm_L', 'forearm_L', 'arm_R', 'forearm_R',
      'spleg_1_L', 'spknee_1_L', 'spleg_2_L', 'spknee_2_L',
      'spleg_3_L', 'spknee_3_L', 'spleg_4_L', 'spknee_4_L',
      'spleg_1_R', 'spknee_1_R', 'spleg_2_R', 'spknee_2_R',
      'spleg_3_R', 'spknee_3_R', 'spleg_4_R', 'spknee_4_R',
    ],
  },
  miia: {
    id: 'miia',
    url: './models/monsters/miia.glb',
    name: 'Venomous Lamia Miia',
    hp: 220,
    atk: 18,
    xp: 85,
    hitRadius: 1.9,
    speed: 5.8,
    color: 0xff7050,
    accentCss: '#ff7a5c',
    isDragon: false,
    height: 2.15,
    aggroRange: 23,
    leashRange: 56,
    attackRange: 3.7,
    attackDuration: 0.82,
    hitNorm: 0.52,
    recoverDuration: 0.60,
    attackCooldown: 0.95,
    kbResist: 0.88,
    dropChance: 0.50,
    darkBoost: {
      colorLift: 1.05,
      emissiveHex: 0x261410,
      emissiveIntensity: 0.07,
      roughnessMin: 0.42,
      roughnessMax: 0.82,
      metalnessMax: 0.25,
    },
    bones: [
      'root', 'hips', 'spine', 'chest', 'neck', 'head',
      'arm_L', 'forearm_L', 'arm_R', 'forearm_R',
      'tail_1', 'tail_2', 'tail_3', 'tail_4', 'tail_5',
      'tail_6', 'tail_7', 'tail_8', 'tail_9', 'tail_10',
    ],
  },
};

const SPECIES_KEYS = ['black_dragon', 'the_monster', 'forest_mutant', 'rachnera', 'miia'];

/* ===== SPAWN TABLE: 24 FOREST REALM + 10 OVERWORLD SHADOW FOREST = 34 TOTAL ===== */

// Local offsets inside realm_forest.js (center = (-4000, -7200), spawn = (0, 36), return = (0, 50))
const FOREST_REALM_SPAWNS = [
  // --- Dramatic 5-Species Showcase Group right ahead of spawn valley / bridge / stone arch ---
  { species: 'black_dragon', lx: 22, lz: -26, yaw: -2.4, patrolR: 13, scale: 1.04, showcase: true },
  { species: 'the_monster', lx: -18, lz: 14, yaw: 0.72, patrolR: 10, scale: 1.0, showcase: true },
  { species: 'forest_mutant', lx: 21, lz: 22, yaw: -0.68, patrolR: 10, scale: 1.02, showcase: true },
  { species: 'rachnera', lx: -24, lz: -10, yaw: 1.08, patrolR: 11, scale: 1.0, showcase: true },
  { species: 'miia', lx: 16, lz: -8, yaw: -1.12, patrolR: 10, scale: 1.0, showcase: true },

  // --- 19 Wild Roaming Monsters across Waterfalls, Spires, Pagoda Ridge & Outer Valleys ---
  { species: 'black_dragon', lx: 198, lz: -195, yaw: -2.1, patrolR: 22, scale: 1.06 },
  { species: 'black_dragon', lx: -245, lz: -185, yaw: 1.35, patrolR: 22, scale: 1.02 },
  { species: 'black_dragon', lx: -85, lz: 310, yaw: 0.4, patrolR: 24, scale: 1.08 },

  { species: 'the_monster', lx: -118, lz: -142, yaw: 0.85, patrolR: 18, scale: 1.02 },
  { species: 'the_monster', lx: 95, lz: -95, yaw: -1.7, patrolR: 18, scale: 0.96 },
  { species: 'the_monster', lx: -160, lz: 98, yaw: 1.1, patrolR: 18, scale: 1.05 },
  { species: 'the_monster', lx: 285, lz: 155, yaw: -2.4, patrolR: 20, scale: 0.98 },

  { species: 'forest_mutant', lx: 176, lz: -134, yaw: -2.2, patrolR: 16, scale: 1.04 },
  { species: 'forest_mutant', lx: -35, lz: 105, yaw: 0.25, patrolR: 17, scale: 0.98 },
  { species: 'forest_mutant', lx: 45, lz: 245, yaw: -0.95, patrolR: 18, scale: 1.06 },
  { species: 'forest_mutant', lx: -310, lz: -75, yaw: 1.5, patrolR: 20, scale: 1.0 },

  { species: 'rachnera', lx: -88, lz: -68, yaw: 0.6, patrolR: 17, scale: 1.03 },
  { species: 'rachnera', lx: 225, lz: -135, yaw: -1.85, patrolR: 15, scale: 0.97 },
  { species: 'rachnera', lx: -235, lz: 155, yaw: 0.9, patrolR: 18, scale: 1.04 },
  { species: 'rachnera', lx: 145, lz: -245, yaw: -2.6, patrolR: 19, scale: 1.0 },

  { species: 'miia', lx: 155, lz: -205, yaw: -1.2, patrolR: 17, scale: 1.02 },
  { species: 'miia', lx: -164, lz: -232, yaw: 0.75, patrolR: 17, scale: 0.96 },
  { species: 'miia', lx: 158, lz: 52, yaw: -2.0, patrolR: 18, scale: 1.04 },
  { species: 'miia', lx: -45, lz: 385, yaw: 0.15, patrolR: 20, scale: 1.0 },
];

// Overworld Shadow Forest (Rừng Bóng Đêm Cổ Thụ) — 2 of each of the 5 species, clear of Village/Outpost/Boss Portal/Waypoint/Relic
const OVERWORLD_SHADOW_SPAWNS = [
  { species: 'black_dragon', x: -110, z: -265, yaw: 0.65, patrolR: 15, scale: 1.0 },
  { species: 'the_monster', x: -20, z: -225, yaw: -0.8, patrolR: 14, scale: 1.0 },
  { species: 'forest_mutant', x: -85, z: -320, yaw: 1.2, patrolR: 14, scale: 1.02 },
  { species: 'rachnera', x: 18, z: -260, yaw: -1.65, patrolR: 14, scale: 1.0 },
  { species: 'miia', x: -145, z: -295, yaw: 0.95, patrolR: 14, scale: 1.0 },
  { species: 'black_dragon', x: -35, z: -335, yaw: -2.1, patrolR: 15, scale: 1.03 },
  { species: 'the_monster', x: -130, z: -235, yaw: 0.45, patrolR: 13, scale: 0.97 },
  { species: 'forest_mutant', x: -15, z: -300, yaw: -1.35, patrolR: 14, scale: 0.98 },
  { species: 'rachnera', x: -95, z: -200, yaw: 0.25, patrolR: 13, scale: 1.02 },
  { species: 'miia', x: -55, z: -195, yaw: -0.5, patrolR: 13, scale: 0.98 },
];

/* ===== PURE-MATH HELPERS (ZERO EXPONENTIATION BUILTINS) ===== */

function clamp(v, lo, hi) {
  return v < lo ? lo : v > hi ? hi : v;
}

function lerp(a, b, t) {
  return a + (b - a) * t;
}

function damp(a, b, k, dt) {
  return lerp(a, b, 1 - Math.exp(-k * dt));
}

function finite(v, fallback = 0) {
  return Number.isFinite(v) ? v : fallback;
}

function smoothstep(e0, e1, x) {
  const d = e1 - e0;
  const t = clamp(d !== 0 ? (x - e0) / d : 0, 0, 1);
  return t * t * (3 - 2 * t);
}

function angDiff(a, b) {
  let d = (b - a) % (Math.PI * 2);
  if (d > Math.PI) d -= Math.PI * 2;
  if (d < -Math.PI) d += Math.PI * 2;
  return d;
}

function mulberry32(seed) {
  let a = seed >>> 0;
  return function next() {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/* ===== SELF-CONTAINED THREE.JS R170 SKINNED-MESH CLONER (SKELETONUTILS EQUIVALENT) ===== */

function parallelTraverse(a, b, callback) {
  callback(a, b);
  const len = Math.min(a.children.length, b.children.length);
  for (let i = 0; i < len; i++) {
    parallelTraverse(a.children[i], b.children[i], callback);
  }
}

function cloneSkinnedScene(THREE, source) {
  const sourceLookup = new Map();
  const cloneLookup = new Map();
  const clone = source.clone(true);

  parallelTraverse(source, clone, (sourceNode, clonedNode) => {
    sourceLookup.set(clonedNode, sourceNode);
    cloneLookup.set(sourceNode, clonedNode);
  });

  const skeletons = [];
  clone.traverse((node) => {
    if (!node.isSkinnedMesh) return;
    const sourceMesh = sourceLookup.get(node);
    if (!sourceMesh || !sourceMesh.skeleton) return;

    const srcBones = sourceMesh.skeleton.bones;
    const dstBones = new Array(srcBones.length);
    for (let i = 0; i < srcBones.length; i++) {
      dstBones[i] = cloneLookup.get(srcBones[i]) || srcBones[i];
    }

    const srcInverses = sourceMesh.skeleton.boneInverses;
    const dstInverses = new Array(srcInverses.length);
    for (let i = 0; i < srcInverses.length; i++) {
      dstInverses[i] = srcInverses[i].clone();
    }

    const skeleton = new THREE.Skeleton(dstBones, dstInverses);
    node.bindMatrix.copy(sourceMesh.bindMatrix);
    node.bind(skeleton, node.bindMatrix);
    if (sourceMesh.bindMatrixInverse && node.bindMatrixInverse) {
      node.bindMatrixInverse.copy(sourceMesh.bindMatrixInverse);
    }
    skeletons.push(skeleton);
  });

  return { clone, skeletons };
}

/* ===== MATERIAL CALIBRATION & TEXTURE REGISTRY ===== */

const TEXTURE_SLOTS = [
  'map', 'normalMap', 'roughnessMap', 'metalnessMap',
  'aoMap', 'emissiveMap', 'alphaMap', 'bumpMap',
];

function collectTemplateAssets(root, geoSet, matSet, texSet) {
  root.traverse((obj) => {
    if (obj.geometry && typeof obj.geometry.dispose === 'function') {
      geoSet.add(obj.geometry);
    }
    const mats = Array.isArray(obj.material) ? obj.material : obj.material ? [obj.material] : [];
    for (let i = 0; i < mats.length; i++) {
      const mat = mats[i];
      if (!mat) continue;
      matSet.add(mat);
      for (let s = 0; s < TEXTURE_SLOTS.length; s++) {
        const tex = mat[TEXTURE_SLOTS[s]];
        if (tex && typeof tex.dispose === 'function') texSet.add(tex);
      }
    }
  });
}

function calibrateMonsterMaterial(THREE, mat, speciesDef) {
  if (!mat) return null;
  const cloned = mat.clone();
  const boost = speciesDef.darkBoost;
  const matName = String(cloned.name || '');
  const isEyeMat = /eye/i.test(matName) && !/ao/i.test(matName);

  if (cloned.color && boost) {
    if (boost.colorLift && boost.colorLift !== 1) {
      cloned.color.r = clamp(cloned.color.r * boost.colorLift, 0, 1);
      cloned.color.g = clamp(cloned.color.g * boost.colorLift, 0, 1);
      cloned.color.b = clamp(cloned.color.b * boost.colorLift, 0, 1);
    }
    if (!isEyeMat && Array.isArray(boost.colorFloor) && boost.colorFloor.length === 3) {
      cloned.color.r = Math.max(cloned.color.r, boost.colorFloor[0]);
      cloned.color.g = Math.max(cloned.color.g, boost.colorFloor[1]);
      cloned.color.b = Math.max(cloned.color.b, boost.colorFloor[2]);
    }
  }

  if (typeof cloned.roughness === 'number' && boost) {
    cloned.roughness = clamp(cloned.roughness, boost.roughnessMin, boost.roughnessMax);
  }
  if (typeof cloned.metalness === 'number' && boost) {
    cloned.metalness = clamp(cloned.metalness, 0, boost.metalnessMax);
  }

  // Eye glow boost for obsidian/chitin species so eyes read vividly under dense forest canopy
  if (isEyeMat && boost && boost.eyeEmissiveIntensity) {
    if (cloned.emissive) {
      const emSum = cloned.emissive.r + cloned.emissive.g + cloned.emissive.b;
      if (emSum < 0.15 && boost.eyeEmissiveHex) {
        cloned.emissive.setHex(boost.eyeEmissiveHex);
      }
      cloned.emissiveIntensity = boost.eyeEmissiveIntensity;
    }
  } else if (boost && boost.bindMapAsEmissive && cloned.emissive) {
    // Bind diffuse map as emissiveMap on dark obsidian/chitin bodies so scale & chitin relief
    // stays readable under shaded forest canopy without washing out or crushing to flat black.
    if (cloned.map && !cloned.emissiveMap) {
      cloned.emissiveMap = cloned.map;
    }
    cloned.emissive.setHex(boost.emissiveHex);
    cloned.emissiveIntensity = boost.emissiveIntensity;
  } else {
    // Gentle ambient emissive fill on standard models while preserving existing emissive maps
    const hasExistingGlow =
      !!cloned.emissiveMap ||
      (cloned.emissive &&
        (cloned.emissive.r + cloned.emissive.g + cloned.emissive.b) > 0.25 &&
        (cloned.emissiveIntensity || 0) > 0.25);

    if (!hasExistingGlow && cloned.emissive && boost) {
      cloned.emissive.setHex(boost.emissiveHex);
      cloned.emissiveIntensity = Math.min(0.14, boost.emissiveIntensity);
    } else if (cloned.emissive && typeof cloned.emissiveIntensity === 'number') {
      cloned.emissiveIntensity = Math.min(1.15, cloned.emissiveIntensity);
    }
  }

  cloned.userData._baseEmissive = cloned.emissive ? cloned.emissive.clone() : null;
  cloned.userData._baseEmissiveIntensity =
    typeof cloned.emissiveIntensity === 'number' ? cloned.emissiveIntensity : 0;
  cloned.userData._baseOpacity = typeof cloned.opacity === 'number' ? cloned.opacity : 1;
  cloned.userData._baseTransparent = !!cloned.transparent;
  return cloned;
}

/* ===== MAIN FACTORY ===== */

export function createForestMonsterSystem(ctx = {}) {
  const THREE = ctx.THREE;
  if (!THREE) throw new Error('createForestMonsterSystem requires ctx.THREE');

  const scene = ctx.scene || null;
  const GLTFLoader = ctx.GLTFLoader || null;
  const P = ctx.P || null;
  const G = ctx.G || null;
  const realmPortals = ctx.realmPortals || null;
  const bossPortals = ctx.bossPortals || null;
  const groundY = typeof ctx.groundY === 'function' ? ctx.groundY : null;
  const WATER_Y = Number.isFinite(ctx.WATER_Y) ? ctx.WATER_Y : -1.2;

  const hurtPlayer = typeof ctx.hurtPlayer === 'function' ? ctx.hurtPlayer : null;
  const burst = typeof ctx.burst === 'function' ? ctx.burst : null;
  const spawnDmg = typeof ctx.spawnDmg === 'function' ? ctx.spawnDmg : null;
  const addShake = typeof ctx.addShake === 'function' ? ctx.addShake : null;
  const addHitStop = typeof ctx.addHitStop === 'function' ? ctx.addHitStop : null;
  const addXp = typeof ctx.addXp === 'function' ? ctx.addXp : null;
  const spawnDrop = typeof ctx.spawnDrop === 'function' ? ctx.spawnDrop : null;
  const skillFX = ctx.skillFX || null;
  const logMsg = typeof ctx.logMsg === 'function' ? ctx.logMsg : null;
  const toast = typeof ctx.toast === 'function' ? ctx.toast : null;
  const onMonsterKill = typeof ctx.onMonsterKill === 'function' ? ctx.onMonsterKill : null;

  // Reusable scratch math objects (zero allocations in update loop)
  const _tmpEuler = new THREE.Euler(0, 0, 0, 'XYZ');
  const _tmpQuat = new THREE.Quaternion();
  const _hurtCol = new THREE.Color(0xff5238);
  const _tmpCol = new THREE.Color();
  const _probePos = new THREE.Vector3();

  // Disposal registries
  const ownedGeos = new Set();
  const ownedMats = new Set();
  const ownedTextures = new Set();
  const ownedSkeletons = new Set();

  // Shared lightweight shockwave/telegraph ring pool (zero custom GLSL, 0 pow)
  const fxRingGeo = new THREE.RingGeometry(0.62, 1.0, 28);
  fxRingGeo.rotateX(-Math.PI * 0.5);
  ownedGeos.add(fxRingGeo);

  const fxRingPool = [];
  const FX_RING_COUNT = 8;
  for (let i = 0; i < FX_RING_COUNT; i++) {
    const mat = new THREE.MeshBasicMaterial({
      color: 0xff6a42,
      transparent: true,
      opacity: 0,
      depthWrite: false,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
    });
    ownedMats.add(mat);
    const mesh = new THREE.Mesh(fxRingGeo, mat);
    mesh.visible = false;
    mesh.frustumCulled = false;
    mesh.renderOrder = 4;
    if (scene) scene.add(mesh);
    fxRingPool.push({
      mesh,
      mat,
      life: 0,
      maxLife: 0.5,
      r0: 0.6,
      r1: 4.5,
      realm: null,
    });
  }
  let fxRingHead = 0;

  function spawnShockRing(x, y, z, colorHex, r0, r1, duration, realm) {
    const slot = fxRingPool[fxRingHead];
    fxRingHead = (fxRingHead + 1) % fxRingPool.length;
    slot.mat.color.setHex(colorHex);
    slot.mat.opacity = 0.72;
    slot.mesh.position.set(finite(x, 0), finite(y, 0) + 0.14, finite(z, 0));
    slot.mesh.scale.setScalar(r0);
    slot.mesh.visible = true;
    slot.life = duration;
    slot.maxLife = duration;
    slot.r0 = r0;
    slot.r1 = r1;
    slot.realm = realm;
  }

  function updateShockRings(dt, activeWorld) {
    for (let i = 0; i < fxRingPool.length; i++) {
      const s = fxRingPool[i];
      if (s.life <= 0) {
        if (s.mesh.visible) s.mesh.visible = false;
        continue;
      }
      s.life -= dt;
      if (s.life <= 0 || s.realm !== activeWorld) {
        s.life = 0;
        s.mesh.visible = false;
        continue;
      }
      const p = 1 - s.life / (s.maxLife || 0.5);
      const easeOut = 1 - (1 - p) * (1 - p);
      const rad = lerp(s.r0, s.r1, easeOut);
      s.mesh.scale.setScalar(rad);
      s.mat.opacity = (1 - p) * 0.68;
      s.mesh.visible = true;
    }
  }

  /* ===== GROUNDING & WORLD HELPERS ===== */

  function sampleFloor(realm, x, z, fallbackY) {
    if (!Number.isFinite(x) || !Number.isFinite(z)) return fallbackY;
    if (realm === 'forest') {
      if (realmPortals && typeof realmPortals.floorAt === 'function') {
        const y = realmPortals.floorAt(x, z);
        if (Number.isFinite(y)) return y;
      }
      return FOREST_BASE_Y;
    }
    if (groundY) {
      const y = groundY(x, z);
      if (Number.isFinite(y)) return y;
    }
    return fallbackY;
  }

  function isDeepWater(realm, y) {
    if (!Number.isFinite(y)) return true;
    if (realm === 'forest') return y < FOREST_WATER_Y - 0.08;
    return y < WATER_Y + 0.28;
  }

  function resolveActiveWorld(activeRealmId, inBossArena) {
    if (activeRealmId === 'forest') return 'forest';
    if (!activeRealmId && !inBossArena) return 'overworld';
    return null;
  }

  function getTrackedActiveWorld() {
    if (hasTicked) return resolveActiveWorld(currentRealmId, currentInBossArena);
    const rId = realmPortals?.getActiveRealm?.()?.id || null;
    const inBoss = !!bossPortals?.isInArena?.();
    return resolveActiveWorld(rId, inBoss);
  }

  /* ===== MONSTER INSTANCE CREATION (34 INSTANCES) ===== */

  const rng = mulberry32(842917);
  const monsters = [];
  const speciesCounts = {
    black_dragon: 0,
    the_monster: 0,
    forest_mutant: 0,
    rachnera: 0,
    miia: 0,
  };

  function createMonsterInstance(spec, realm, index) {
    const def = FOREST_MONSTER_SPECIES[spec.species];
    const homeX = realm === 'forest' ? FOREST_CENTER_X + spec.lx : spec.x;
    const homeZ = realm === 'forest' ? FOREST_CENTER_Z + spec.lz : spec.z;
    const baseY = realm === 'forest' ? FOREST_BASE_Y : 0;
    const homeY = sampleFloor(realm, homeX, homeZ, baseY);

    const root = new THREE.Group();
    root.name = `forest_monster_${realm}_${spec.species}_${index}`;
    root.position.set(homeX, homeY, homeZ);
    root.rotation.y = spec.yaw || 0;
    root.visible = false;
    if (scene) scene.add(root);

    speciesCounts[spec.species] = (speciesCounts[spec.species] || 0) + 1;

    const isShowcase = !!spec.showcase;
    const m = {
      id: `${realm}_${spec.species}_${index}`,
      species: spec.species,
      name: def.name,
      realm,
      showcase: isShowcase,
      pos: new THREE.Vector3(homeX, homeY, homeZ),
      vel: new THREE.Vector3(0, 0, 0),
      kbVx: 0,
      kbVz: 0,
      homeX,
      homeY,
      homeZ,
      patrolR: spec.patrolR || 15,
      wpX: homeX,
      wpZ: homeZ,
      waitT: 0.8 + rng() * 2.2,
      yaw: spec.yaw || 0,
      scale: spec.scale || 1.0,

      hp: def.hp,
      maxHp: def.hp,
      atk: def.atk,
      xp: def.xp,
      hitRadius: def.hitRadius * (spec.scale || 1.0),
      speed: def.speed,
      color: def.color,
      accentCss: def.accentCss,
      isDragon: def.isDragon,
      height: def.height * (spec.scale || 1.0),
      aggroRange: isShowcase ? Math.min(def.aggroRange, 19.5) : def.aggroRange,
      leashRange: def.leashRange,
      attackRange: def.attackRange,
      attackDuration: def.attackDuration,
      hitNorm: def.hitNorm,
      recoverDuration: def.recoverDuration,
      attackCooldown: def.attackCooldown,
      kbResist: def.kbResist,
      dropChance: def.dropChance,

      // State machine: 'patrol' | 'chase' | 'attack' | 'recover' | 'dying' | 'respawn'
      state: 'patrol',
      stateT: 0,
      attackCd: 0.4 + rng() * 0.6,
      attackHitDone: false,
      hurtFlash: 0,
      // Empty scene groups must not attack, appear on the map or take damage.
      alive: false,
      active: false,
      dying: 0,
      respawnT: 0,

      // Animation state
      animPhase: rng() * Math.PI * 2,
      walkPhase: rng() * Math.PI * 2,
      moveBlend: 0,
      castingShadow: false,
      modelLoaded: false,

      // Scene & skeletal refs (populated when GLB template attaches)
      root,
      modelGroup: null,
      meshes: [],
      materials: [],
      bones: Object.create(null),
      baseQuats: Object.create(null),
      basePos: Object.create(null),
    };

    return m;
  }

  for (let i = 0; i < FOREST_REALM_SPAWNS.length; i++) {
    monsters.push(createMonsterInstance(FOREST_REALM_SPAWNS[i], 'forest', i));
  }
  for (let i = 0; i < OVERWORLD_SHADOW_SPAWNS.length; i++) {
    monsters.push(createMonsterInstance(OVERWORLD_SHADOW_SPAWNS[i], 'overworld', i));
  }

  /* ===== TEMPLATE LOADING & SKINNED CLONING ===== */

  const templates = Object.create(null);
  let loadedSpeciesCount = 0;
  let disposed = false;

  function indexMonsterBones(m, cloneRoot) {
    const bones = Object.create(null);
    const baseQuats = Object.create(null);
    const basePos = Object.create(null);
    const lowerMap = Object.create(null);

    cloneRoot.traverse((obj) => {
      if (!obj.name) return;
      if (obj.isBone || obj.type === 'Bone') {
        bones[obj.name] = obj;
        baseQuats[obj.name] = obj.quaternion.clone();
        basePos[obj.name] = obj.position.clone();
        lowerMap[obj.name.toLowerCase()] = obj.name;
      }
    });

    // Fallback alias lookup for any sanitized or case-varied bone names
    const def = FOREST_MONSTER_SPECIES[m.species];
    if (def && def.bones) {
      for (let i = 0; i < def.bones.length; i++) {
        const expected = def.bones[i];
        if (bones[expected]) continue;
        const matched = lowerMap[expected.toLowerCase()];
        if (matched && bones[matched]) {
          bones[expected] = bones[matched];
          baseQuats[expected] = baseQuats[matched];
          basePos[expected] = basePos[matched];
        }
      }
    }

    m.bones = bones;
    m.baseQuats = baseQuats;
    m.basePos = basePos;
  }

  function attachModelToMonster(m, templateScene) {
    if (disposed || m.modelLoaded || !templateScene) return;
    const def = FOREST_MONSTER_SPECIES[m.species];
    const { clone, skeletons } = cloneSkinnedScene(THREE, templateScene);
    for (let i = 0; i < skeletons.length; i++) ownedSkeletons.add(skeletons[i]);

    clone.scale.setScalar(m.scale);

    const meshes = [];
    const materials = [];

    clone.traverse((obj) => {
      if (!obj.isMesh && !obj.isSkinnedMesh) return;
      obj.frustumCulled = false;
      obj.castShadow = false;
      obj.receiveShadow = true;

      if (Array.isArray(obj.material)) {
        const nextMats = new Array(obj.material.length);
        for (let k = 0; k < obj.material.length; k++) {
          const cm = calibrateMonsterMaterial(THREE, obj.material[k], def);
          nextMats[k] = cm || obj.material[k];
          if (cm) {
            ownedMats.add(cm);
            materials.push(cm);
          }
        }
        obj.material = nextMats;
      } else if (obj.material) {
        const cm = calibrateMonsterMaterial(THREE, obj.material, def);
        if (cm) {
          obj.material = cm;
          ownedMats.add(cm);
          materials.push(cm);
        }
      }
      meshes.push(obj);
    });

    m.root.add(clone);
    m.modelGroup = clone;
    m.meshes = meshes;
    m.materials = materials;
    indexMonsterBones(m, clone);
    m.modelLoaded = true;
    m.alive = true;
    m.active = true;
  }

  async function loadSingleGLB(loader, url) {
    if (typeof loader.loadAsync === 'function') {
      return await loader.loadAsync(url);
    }
    return await new Promise((resolve, reject) => {
      loader.load(url, resolve, undefined, reject);
    });
  }

  const speciesPromises = Object.create(null);
  const retryAfter = Object.create(null);
  let allLoadPromise = null;

  function ensureSpeciesLoaded(key) {
    if (disposed || !GLTFLoader || !FOREST_MONSTER_SPECIES[key]) return Promise.resolve(false);
    if (templates[key]) return Promise.resolve(true);
    if (speciesPromises[key]) return speciesPromises[key];
    if (Date.now() < retryAfter[key]) return Promise.resolve(false);
    const loader = typeof GLTFLoader === 'function' ? new GLTFLoader() : GLTFLoader;
    if (!loader || (typeof loader.loadAsync !== 'function' && typeof loader.load !== 'function')) {
      return Promise.resolve(false);
    }
    const def = FOREST_MONSTER_SPECIES[key];
    const p = (async () => {
      try {
        const gltf = await loadSingleGLB(loader, def.url);
        if (disposed) return false;
        const tpl = gltf && (gltf.scene || (gltf.scenes && gltf.scenes[0]));
        if (!tpl) throw new Error('Missing monster scene');

        collectTemplateAssets(tpl, ownedGeos, ownedMats, ownedTextures);
        for (let i = 0; i < monsters.length; i++) {
          if (monsters[i].species === key && !monsters[i].modelLoaded) {
            attachModelToMonster(monsters[i], tpl);
          }
        }
        templates[key] = tpl;
        loadedSpeciesCount++;
        return true;
      } catch (err) {
        // Proximity checks run every frame. Allow recovery without flooding the loader.
        retryAfter[key] = Date.now() + 10000;
        if (typeof console !== 'undefined' && console.warn) {
          console.warn(`[forest_monsters] Failed to load ${def.url}:`, err && err.message ? err.message : err);
        }
        return false;
      } finally {
        delete speciesPromises[key];
      }
    })();
    speciesPromises[key] = p;
    return p;
  }

  async function ensureLoaded(speciesKey = null) {
    if (disposed || !GLTFLoader) return 0;
    if (speciesKey) {
      await ensureSpeciesLoaded(speciesKey);
      return loadedSpeciesCount;
    }
    if (allLoadPromise) return allLoadPromise;
    allLoadPromise = (async () => {
      // Stagger with max 2 concurrent loads so bandwidth stays smooth
      const queue = SPECIES_KEYS.filter((k) => !templates[k]);
      async function worker() {
        while (queue.length > 0 && !disposed) {
          const k = queue.shift();
          await ensureSpeciesLoaded(k);
        }
      }
      await Promise.all([worker(), worker()]);
      return loadedSpeciesCount;
    })().finally(() => { allLoadPromise = null; });
    return allLoadPromise;
  }

  /* ===== ZERO-DRIFT PROCEDURAL SKELETAL ANIMATORS ===== */

  function setBoneRot(m, name, rx, ry, rz) {
    const b = m.bones[name];
    if (!b) return;
    const bq = m.baseQuats[name];
    if (bq) b.quaternion.copy(bq);
    else b.quaternion.identity();
    _tmpEuler.set(finite(rx, 0), finite(ry, 0), finite(rz, 0), 'XYZ');
    _tmpQuat.setFromEuler(_tmpEuler);
    b.quaternion.multiply(_tmpQuat);
  }

  function setBonePosY(m, name, dy) {
    const b = m.bones[name];
    const bp = m.basePos[name];
    if (!b || !bp) return;
    b.position.set(bp.x, bp.y + finite(dy, 0), bp.z);
  }

  function computeAttackCurve(m) {
    if (m.state !== 'attack') return { wind: 0, strike: 0, active: false };
    const u = clamp(m.stateT / (m.attackDuration || 0.9), 0, 1);
    const wind = smoothstep(0.0, 0.36, u) * (1 - smoothstep(0.38, 0.54, u));
    const strike = smoothstep(0.38, 0.56, u) * (1 - smoothstep(0.68, 1.0, u));
    return { wind, strike, active: true };
  }

  function animateBlackDragon(m, dt, t) {
    const speedRatio = m.moveBlend;
    const chaseBoost = m.state === 'chase' ? 1.35 : m.state === 'attack' ? 1.55 : 1.0;
    const { wind, strike } = computeAttackCurve(m);
    const hurt = m.hurtFlash;

    m.animPhase += dt * (2.6 * chaseBoost);
    m.walkPhase += dt * (2.2 + speedRatio * 5.6);

    const wPh = m.animPhase;
    const gPh = m.walkPhase;
    const wingAmp = lerp(0.32, 0.56, speedRatio) + wind * 0.36 + strike * 0.24;
    const wingFlap = Math.sin(wPh) * wingAmp;
    const wingMid = Math.sin(wPh - 0.58) * (wingAmp * 0.72);
    const wingTip = Math.sin(wPh - 1.12) * (wingAmp * 0.58);
    const wingSweep = Math.cos(wPh) * 0.14;

    // Majestic wide wingbeats (+X left wing lifts on +rz; -X right wing lifts on -rz)
    setBoneRot(m, 'wing_L_1', wingSweep * 0.5, -0.08 + wingSweep, 0.12 + wingFlap);
    setBoneRot(m, 'wing_L_2', 0, -0.05, -0.14 + wingMid);
    setBoneRot(m, 'wing_L_3', 0, -0.04, -0.08 + wingTip);
    setBoneRot(m, 'wing_R_1', wingSweep * 0.5, 0.08 - wingSweep, -0.12 - wingFlap);
    setBoneRot(m, 'wing_R_2', 0, 0.05, 0.14 - wingMid);
    setBoneRot(m, 'wing_R_3', 0, 0.04, 0.08 - wingTip);

    // Body heave & quadruped stalk
    const breath = Math.sin(t * 2.1 + m.homeX * 0.1) * 0.04;
    const stalkBob = Math.abs(Math.sin(gPh)) * 0.09 * speedRatio;
    setBonePosY(m, 'hips', stalkBob + Math.sin(wPh) * 0.05);
    setBoneRot(m, 'hips', breath + strike * 0.14 - wind * 0.14 - hurt * 0.12, Math.sin(gPh) * 0.06 * speedRatio, Math.cos(gPh) * 0.04 * speedRatio);
    setBoneRot(m, 'spine', breath * 0.8 + strike * 0.14 - wind * 0.16, Math.sin(gPh + 0.5) * 0.08 * speedRatio, 0);
    setBoneRot(m, 'chest', breath * 1.1 + strike * 0.12 - wind * 0.18, -Math.sin(gPh) * 0.06 * speedRatio, 0);

    // Sinuous neck, head & roaring jaw snap (+rx opens +Z jaw downward)
    const neckSway = Math.sin(t * 1.65 + m.homeZ * 0.07) * 0.14;
    setBoneRot(m, 'neck', -0.06 - wind * 0.30 + strike * 0.42 - hurt * 0.22, neckSway, 0);
    setBoneRot(m, 'head', 0.05 - wind * 0.18 + strike * 0.24, -neckSway * 0.65, 0);
    const jawOpen = 0.08 + Math.max(0, Math.sin(t * 1.8)) * 0.08 + wind * 0.52 + strike * 0.36 + hurt * 0.28;
    setBoneRot(m, 'jaw', jawOpen, 0, 0);

    // Sweeping 4-segment tail
    const tailAmp = 0.22 + speedRatio * 0.15 + strike * 0.18;
    setBoneRot(m, 'tail_1', 0.06 + Math.sin(wPh * 0.7) * 0.05, Math.sin(wPh * 0.85) * tailAmp, 0);
    setBoneRot(m, 'tail_2', Math.sin(wPh * 0.7 - 0.65) * 0.06, Math.sin(wPh * 0.85 - 0.7) * tailAmp * 1.2, 0);
    setBoneRot(m, 'tail_3', Math.sin(wPh * 0.7 - 1.3) * 0.07, Math.sin(wPh * 0.85 - 1.4) * tailAmp * 1.35, 0);
    setBoneRot(m, 'tail_4', Math.sin(wPh * 0.7 - 1.95) * 0.08, Math.sin(wPh * 0.85 - 2.1) * tailAmp * 1.5, 0);

    // Grounded quadruped gait (diagonal pairs: arm_L + leg_R opposite arm_R + leg_L)
    const stride = 0.42 * speedRatio;
    const sA = Math.sin(gPh);
    const sB = Math.sin(gPh + Math.PI);
    setBoneRot(m, 'arm_L', -sA * stride - wind * 0.22, 0, 0);
    setBoneRot(m, 'forearm_L', Math.max(0, sA) * 0.36 * speedRatio, 0, 0);
    setBoneRot(m, 'hand_L', Math.max(0, sA) * 0.20 * speedRatio, 0, 0);
    setBoneRot(m, 'arm_R', -sB * stride - wind * 0.22, 0, 0);
    setBoneRot(m, 'forearm_R', Math.max(0, sB) * 0.36 * speedRatio, 0, 0);
    setBoneRot(m, 'hand_R', Math.max(0, sB) * 0.20 * speedRatio, 0, 0);
    setBoneRot(m, 'leg_L', -sB * stride * 0.88, 0, 0);
    setBoneRot(m, 'shin_L', Math.max(0, sB) * 0.35 * speedRatio, 0, 0);
    setBoneRot(m, 'foot_L', -Math.max(0, sB) * 0.20 * speedRatio, 0, 0);
    setBoneRot(m, 'leg_R', -sA * stride * 0.88, 0, 0);
    setBoneRot(m, 'shin_R', Math.max(0, sA) * 0.35 * speedRatio, 0, 0);
    setBoneRot(m, 'foot_R', -Math.max(0, sA) * 0.20 * speedRatio, 0, 0);
  }

  function animateTheMonster(m, dt, t) {
    const speedRatio = m.moveBlend;
    const { wind, strike } = computeAttackCurve(m);
    const hurt = m.hurtFlash;

    m.animPhase += dt * (m.state === 'chase' ? 6.4 : 4.2);
    m.walkPhase += dt * (2.6 + speedRatio * 7.8);

    const p = m.animPhase;
    const g = m.walkPhase;
    const crouchPitch = 0.16 + speedRatio * 0.14;

    // Aggressive crouched insectoid prowl (+rx pitches +Y torso forward)
    setBonePosY(m, 'hips', Math.abs(Math.sin(g)) * 0.08 * speedRatio - wind * 0.08);
    setBoneRot(m, 'hips', crouchPitch * 0.45 - hurt * 0.16, Math.sin(g) * 0.11 * speedRatio, Math.cos(g) * 0.05 * speedRatio);
    setBoneRot(m, 'spine', crouchPitch * 0.55 - wind * 0.22 + strike * 0.28, -Math.sin(g) * 0.09 * speedRatio, 0);
    setBoneRot(m, 'chest', crouchPitch * 0.35 - wind * 0.18 + strike * 0.22, Math.sin(p * 0.5) * 0.06, 0);
    setBoneRot(m, 'neck', -0.12 + strike * 0.18 - hurt * 0.2, Math.sin(t * 3.1 + m.homeX) * 0.14, 0);
    setBoneRot(m, 'head', -0.06 + Math.sin(p * 0.8) * 0.06, Math.cos(t * 2.7 + m.homeZ) * 0.16, 0);

    // Rapid snapping scissor mandibles
    const snap = 0.16 + Math.abs(Math.sin(t * 8.5 + m.homeX)) * (0.22 + (m.state === 'chase' ? 0.18 : 0)) + wind * 0.35 + strike * 0.28;
    setBoneRot(m, 'mandible_L', 0.04, -snap, 0);
    setBoneRot(m, 'mandible_R', 0.04, snap, 0);

    // Slashing insectoid forelimbs (-rx swings hanging limb forward)
    const armSw = Math.sin(g) * 0.44 * speedRatio;
    setBoneRot(m, 'arm_L', -0.18 - armSw + wind * 0.42 - strike * 0.92, -0.12 - strike * 0.24, 0.16 + wind * 0.22);
    setBoneRot(m, 'forearm_L', -0.28 - wind * 0.22 - strike * 0.36, 0, 0);
    setBoneRot(m, 'hand_L', -strike * 0.28, 0, 0);
    setBoneRot(m, 'arm_R', -0.18 + armSw + wind * 0.42 - strike * 0.92, 0.12 + strike * 0.24, -0.16 - wind * 0.22);
    setBoneRot(m, 'forearm_R', -0.28 - wind * 0.22 - strike * 0.36, 0, 0);
    setBoneRot(m, 'hand_R', -strike * 0.28, 0, 0);

    // Snappy predatory legs (-rx forward swing, +rx knee bend)
    const legA = -Math.sin(g) * 0.50 * speedRatio;
    const legB = -legA;
    setBoneRot(m, 'leg_L', legA, 0, 0);
    setBoneRot(m, 'shin_L', Math.max(0, Math.sin(g)) * 0.48 * speedRatio, 0, 0);
    setBoneRot(m, 'foot_L', -legA * 0.30, 0, 0);
    setBoneRot(m, 'leg_R', legB, 0, 0);
    setBoneRot(m, 'shin_R', Math.max(0, -Math.sin(g)) * 0.48 * speedRatio, 0, 0);
    setBoneRot(m, 'foot_R', -legB * 0.30, 0, 0);

    // Arching scorpion tail (+rx lifts -Z tail UP and curls forward over head for explosive stinger-lash!)
    const tailSway = Math.sin(p * 0.85) * (0.16 + speedRatio * 0.10);
    const tailArch = 0.26 - wind * 0.36 + strike * 0.88;
    setBoneRot(m, 'tail_1', tailArch * 0.58, tailSway * 0.65, 0);
    setBoneRot(m, 'tail_2', tailArch * 0.72, tailSway * 0.95, 0);
    setBoneRot(m, 'tail_3', tailArch * 0.82 + strike * 0.34, tailSway * 1.2, 0);
    setBoneRot(m, 'stinger', 0.18 - wind * 0.25 + strike * 0.85, 0, 0);
  }

  function animateForestMutant(m, dt, t) {
    const speedRatio = m.moveBlend;
    const { wind, strike } = computeAttackCurve(m);
    const hurt = m.hurtFlash;

    m.animPhase += dt * 2.2;
    m.walkPhase += dt * (1.8 + speedRatio * 5.0);

    const g = m.walkPhase;
    const breath = Math.sin(t * 2.4 + m.homeX) * 0.045;

    // Heavy hulking lumbering stride & pronounced shoulder roll
    const stompBob = Math.abs(Math.sin(g)) * 0.11 * speedRatio;
    setBonePosY(m, 'hips', stompBob - strike * 0.18);
    setBoneRot(m, 'hips', 0.08 - wind * 0.16 + strike * 0.24 - hurt * 0.14, Math.sin(g) * 0.14 * speedRatio, Math.cos(g) * 0.08 * speedRatio);
    setBoneRot(m, 'spine', 0.12 + breath - wind * 0.26 + strike * 0.44, -Math.sin(g) * 0.16 * speedRatio, -Math.cos(g) * 0.09 * speedRatio);
    setBoneRot(m, 'chest', 0.08 + breath * 1.1 - wind * 0.24 + strike * 0.38, -Math.sin(g) * 0.18 * speedRatio, Math.cos(g) * 0.08 * speedRatio);
    setBoneRot(m, 'neck', -0.06 - wind * 0.20 + strike * 0.22 - hurt * 0.22, Math.sin(t * 1.5 + m.homeZ) * 0.1, 0);
    setBoneRot(m, 'head', -0.04 + strike * 0.16, Math.cos(t * 1.3 + m.homeX) * 0.1, 0);

    // Forest Mutant rest pose is T-pose (+X left arm, -X right arm):
    // Drop arms into natural hulking brute posture (-1.08 rz left / +1.08 rz right),
    // then hoist HIGH OVERHEAD on windup (+1.85 delta) and SLAM hard forward-down on strike!
    const armFwd = Math.sin(g) * 0.44 * speedRatio;
    const slamRaise = wind * 1.72 - strike * 0.32;
    const slamReach = wind * 0.45 + strike * 0.92;
    setBoneRot(m, 'shoulder_L', 0, -armFwd * 0.25 - slamReach * 0.2, -0.08 + wind * 0.32 - strike * 0.18);
    setBoneRot(m, 'arm_L', 0.08 + strike * 0.24, -0.22 - armFwd - slamReach, -1.08 + slamRaise);
    setBoneRot(m, 'forearm_L', 0, -0.42 - Math.max(0, armFwd) * 0.35 - wind * 0.35 - strike * 0.25, 0);
    setBoneRot(m, 'hand_L', 0, -0.15 - strike * 0.2, 0);

    setBoneRot(m, 'shoulder_R', 0, armFwd * 0.25 + slamReach * 0.2, 0.08 - wind * 0.32 + strike * 0.18);
    setBoneRot(m, 'arm_R', 0.08 + strike * 0.24, 0.22 - armFwd + slamReach, 1.08 - slamRaise);
    setBoneRot(m, 'forearm_R', 0, 0.42 + Math.max(0, -armFwd) * 0.35 + wind * 0.35 + strike * 0.25, 0);
    setBoneRot(m, 'hand_R', 0, 0.15 + strike * 0.2, 0);

    // Heavy planted legs (-rx swings leg forward, +rx bends knee backward)
    const legA = -Math.sin(g) * 0.46 * speedRatio;
    const legB = -legA;
    setBoneRot(m, 'leg_L', legA - strike * 0.18, 0, -0.04);
    setBoneRot(m, 'shin_L', Math.max(0, Math.sin(g)) * 0.48 * speedRatio + strike * 0.28, 0, 0);
    setBoneRot(m, 'foot_L', -legA * 0.35, 0, 0);
    setBoneRot(m, 'leg_R', legB - strike * 0.18, 0, 0.04);
    setBoneRot(m, 'shin_R', Math.max(0, -Math.sin(g)) * 0.48 * speedRatio + strike * 0.28, 0, 0);
    setBoneRot(m, 'foot_R', -legB * 0.35, 0, 0);
  }

  function animateRachnera(m, dt, t) {
    const speedRatio = m.moveBlend;
    const { wind, strike } = computeAttackCurve(m);
    const hurt = m.hurtFlash;

    m.animPhase += dt * 3.0;
    m.walkPhase += dt * (3.2 + speedRatio * 10.5);

    const g = m.walkPhase;
    const idlePulse = Math.sin(t * 2.6 + m.homeX * 0.2);

    // Authentic 8-leg alternating tetrapod spider skitter!
    // Group A: 1L, 3L, 2R, 4R   |   Group B: 2L, 4L, 1R, 3R
    // +X left legs lift on +rz (knee bends down on -rz); -X right legs lift on -rz (knee bends down on +rz)!
    const liftAmp = 0.06 + speedRatio * 0.30;
    const sweepAmp = 0.05 + speedRatio * 0.28;
    for (let i = 1; i <= 4; i++) {
      const phaseL = (i === 1 || i === 3) ? g : g + Math.PI;
      const phaseR = (i === 2 || i === 4) ? g : g + Math.PI;
      const liftL = Math.max(0, Math.sin(phaseL)) * liftAmp;
      const sweepL = Math.cos(phaseL) * sweepAmp;
      const liftR = Math.max(0, Math.sin(phaseR)) * liftAmp;
      const sweepR = Math.cos(phaseR) * sweepAmp;

      const rearBias = (i - 2.5) * 0.05;
      setBoneRot(m, `spleg_${i}_L`, rearBias, -sweepL, liftL);
      setBoneRot(m, `spknee_${i}_L`, 0, 0, -liftL * 1.15 - 0.04);
      setBoneRot(m, `spleg_${i}_R`, rearBias, sweepR, -liftR);
      setBoneRot(m, `spknee_${i}_R`, 0, 0, liftR * 1.15 + 0.04);
    }

    // Spider thorax & predatory abdomen sway
    setBonePosY(m, 'hips', Math.abs(Math.sin(g)) * 0.06 * speedRatio + idlePulse * 0.025);
    setBoneRot(m, 'hips', strike * 0.14 - wind * 0.1 - hurt * 0.12, Math.sin(g * 0.5) * 0.06 * speedRatio, Math.cos(g) * 0.04 * speedRatio);
    setBoneRot(m, 'abdomen', 0.05 + idlePulse * 0.07 + wind * 0.14, Math.sin(t * 2.2 + m.homeZ) * 0.12, 0);

    // Graceful poised upper human torso & swift twin-arm slash lunge
    setBoneRot(m, 'spine', 0.04 - wind * 0.18 + strike * 0.32 - hurt * 0.15, Math.sin(t * 1.9) * 0.08, 0);
    setBoneRot(m, 'chest', -wind * 0.14 + strike * 0.24, Math.sin(t * 1.9 - 0.4) * 0.10, 0);
    setBoneRot(m, 'neck', -0.03 + idlePulse * 0.04, Math.cos(t * 1.7 + m.homeX) * 0.12, 0);
    setBoneRot(m, 'head', 0.03 - strike * 0.1, Math.sin(t * 1.5 + m.homeZ) * 0.10, 0);

    const poise = Math.sin(t * 2.3 + m.homeX) * 0.12;
    setBoneRot(m, 'arm_L', -0.14 + poise + wind * 0.45 - strike * 1.05, -0.16 - strike * 0.32, 0.18 + wind * 0.25);
    setBoneRot(m, 'forearm_L', -0.26 - wind * 0.22 - strike * 0.32, 0, 0);
    setBoneRot(m, 'arm_R', -0.14 - poise + wind * 0.45 - strike * 1.05, 0.16 + strike * 0.32, -0.18 - wind * 0.25);
    setBoneRot(m, 'forearm_R', -0.26 - wind * 0.22 - strike * 0.32, 0, 0);
  }

  function animateMiia(m, dt, t) {
    const speedRatio = m.moveBlend;
    const { wind, strike } = computeAttackCurve(m);
    const hurt = m.hurtFlash;

    m.walkPhase += dt * (2.6 + speedRatio * 5.8);
    const sPh = m.walkPhase;
    const idleWave = Math.sin(t * 2.3 + m.homeX * 0.15);

    // Smooth traveling sinusoidal S-wave down tail_1..tail_10 as she slithers!
    const waveAmp = 0.13 + speedRatio * 0.20 + strike * 0.25;
    const coilBias = wind * 0.22 - strike * 0.34;
    for (let i = 1; i <= 10; i++) {
      const progress = (i - 1) / 9;
      const segAmp = waveAmp * (0.50 + progress * 0.90);
      const yawWave = Math.sin(sPh - i * 0.62) * segAmp + coilBias * (0.4 + progress * 0.6);
      const pitchRipple = Math.cos(sPh - i * 0.55) * (0.025 + speedRatio * 0.025);
      setBoneRot(m, `tail_${i}`, pitchRipple, yawWave, 0);
    }

    // Counter-swaying hips & graceful swaying upper torso/arms
    const hipCounterYaw = -Math.sin(sPh) * (0.09 + speedRatio * 0.11);
    setBonePosY(m, 'hips', idleWave * 0.03 + Math.sin(sPh * 2) * 0.025 * speedRatio);
    setBoneRot(m, 'hips', strike * 0.14 - wind * 0.12 - hurt * 0.12, hipCounterYaw + wind * 0.28 - strike * 0.42, Math.sin(sPh) * 0.05 * speedRatio);
    setBoneRot(m, 'spine', 0.04 - wind * 0.16 + strike * 0.28, -hipCounterYaw * 0.55 + wind * 0.22 - strike * 0.36, -Math.sin(sPh) * 0.05);
    setBoneRot(m, 'chest', 0.03 + idleWave * 0.04, Math.sin(t * 2.1 + m.homeZ) * 0.10 - strike * 0.25, 0);
    setBoneRot(m, 'neck', -0.02 + idleWave * 0.03, Math.cos(t * 1.9 + m.homeX) * 0.11, 0);
    setBoneRot(m, 'head', 0.02 - strike * 0.08, Math.sin(t * 1.6 + m.homeZ) * 0.09, 0);

    const armGrace = Math.sin(sPh + 0.4) * (0.14 + speedRatio * 0.14);
    setBoneRot(m, 'arm_L', -0.10 + armGrace + wind * 0.35 - strike * 0.82, -0.12 - strike * 0.2, 0.14 + wind * 0.18);
    setBoneRot(m, 'forearm_L', -0.22 - wind * 0.18 - strike * 0.28, 0, 0);
    setBoneRot(m, 'arm_R', -0.10 - armGrace + wind * 0.35 - strike * 0.82, 0.12 + strike * 0.2, 0.36 - wind * 0.22);
    setBoneRot(m, 'forearm_R', -0.22 - wind * 0.18 - strike * 0.28, 0, 0);
  }

  function animateMonsterBones(m, dt, t) {
    if (!m.modelLoaded) return;

    if (m.state === 'dying') {
      const p = clamp(m.stateT / DYING_SECONDS, 0, 1);
      const ease = p * p;
      m.root.rotation.x = lerp(0, m.isDragon ? 0.32 : 0.92, ease);
      m.root.rotation.z = lerp(0, m.isDragon ? 0.45 : 0.28, ease);
      if (m.modelGroup) {
        const shrink = lerp(1.0, 0.72, smoothstep(0.55, 1.0, p));
        m.modelGroup.scale.setScalar(m.scale * shrink);
        m.modelGroup.position.y = -ease * (m.isDragon ? 0.65 : 0.45);
      }
      setBoneRot(m, 'head', 0.35 * ease, 0.2 * ease, 0);
      setBoneRot(m, 'jaw', 0.45 * ease, 0, 0);
      return;
    }

    // Ensure upright root & full scale when alive
    m.root.rotation.x = 0;
    m.root.rotation.z = 0;
    if (m.modelGroup) {
      m.modelGroup.scale.setScalar(m.scale);
      m.modelGroup.position.y = 0;
    }

    switch (m.species) {
      case 'black_dragon':
        animateBlackDragon(m, dt, t);
        break;
      case 'the_monster':
        animateTheMonster(m, dt, t);
        break;
      case 'forest_mutant':
        animateForestMutant(m, dt, t);
        break;
      case 'rachnera':
        animateRachnera(m, dt, t);
        break;
      case 'miia':
        animateMiia(m, dt, t);
        break;
      default:
        break;
    }
  }

  function updateMonsterMaterials(m) {
    if (!m.modelLoaded || m.materials.length === 0) return;
    const flash = m.hurtFlash;
    const isDying = m.state === 'dying';
    const fadeAlpha = isDying ? clamp(1 - smoothstep(0.45, 1.0, m.stateT / DYING_SECONDS), 0, 1) : 1;

    for (let i = 0; i < m.materials.length; i++) {
      const mat = m.materials[i];
      const baseEm = mat.userData._baseEmissive;
      const baseEmI = mat.userData._baseEmissiveIntensity || 0;
      if (mat.emissive && baseEm) {
        if (flash > 0.005) {
          _tmpCol.copy(baseEm).lerp(_hurtCol, flash * 0.88);
          mat.emissive.copy(_tmpCol);
          mat.emissiveIntensity = lerp(baseEmI, Math.max(0.95, baseEmI + 0.45), flash);
        } else {
          mat.emissive.copy(baseEm);
          mat.emissiveIntensity = baseEmI;
        }
      }
      if (isDying) {
        mat.transparent = true;
        mat.opacity = (mat.userData._baseOpacity || 1) * fadeAlpha;
      } else if (mat.opacity !== (mat.userData._baseOpacity || 1) || mat.transparent !== !!mat.userData._baseTransparent) {
        mat.transparent = !!mat.userData._baseTransparent;
        mat.opacity = mat.userData._baseOpacity || 1;
      }
    }
  }

  function setShadowState(m, enable) {
    if (m.castingShadow === enable) return;
    m.castingShadow = enable;
    for (let i = 0; i < m.meshes.length; i++) {
      m.meshes[i].castShadow = enable;
    }
  }

  /* ===== PATROL WAYPOINT PICKER & SMOOTH MOVEMENT ===== */

  function pickPatrolWaypoint(m) {
    for (let attempt = 0; attempt < 6; attempt++) {
      const ang = rng() * Math.PI * 2;
      const rad = (0.28 + rng() * 0.72) * m.patrolR;
      const tx = m.homeX + Math.cos(ang) * rad;
      const tz = m.homeZ + Math.sin(ang) * rad;

      if (m.realm === 'forest') {
        if (Math.hypot(tx - FOREST_CENTER_X, tz - FOREST_CENTER_Z) > FOREST_MAX_R) continue;
        // Keep clear of spawn pad (0, 36) & return portal (0, 50)
        const lx = tx - FOREST_CENTER_X;
        const lz = tz - FOREST_CENTER_Z;
        if (Math.hypot(lx, lz - 36) < 13 || Math.hypot(lx, lz - 50) < 13) continue;
      }

      const fy = sampleFloor(m.realm, tx, tz, m.homeY);
      if (!isDeepWater(m.realm, fy) && Math.abs(fy - m.homeY) < 7.5) {
        m.wpX = tx;
        m.wpZ = tz;
        return;
      }
    }
    m.wpX = m.homeX;
    m.wpZ = m.homeZ;
  }

  function stepMonsterMovement(m, desiredVx, desiredVz, dt, activeRealmId) {
    // Decay knockback smoothly
    const kbDecay = Math.exp(-7.5 * dt);
    m.kbVx *= kbDecay;
    m.kbVz *= kbDecay;
    if (Math.abs(m.kbVx) < 0.02) m.kbVx = 0;
    if (Math.abs(m.kbVz) < 0.02) m.kbVz = 0;

    // Smooth damped horizontal velocity
    m.vel.x = damp(m.vel.x, desiredVx, 7.5, dt);
    m.vel.z = damp(m.vel.z, desiredVz, 7.5, dt);

    const stepX = (m.vel.x + m.kbVx) * dt;
    const stepZ = (m.vel.z + m.kbVz) * dt;
    let nextX = m.pos.x + stepX;
    let nextZ = m.pos.z + stepZ;

    // Clamp inside Forest Realm boundary
    if (m.realm === 'forest') {
      const dxC = nextX - FOREST_CENTER_X;
      const dzC = nextZ - FOREST_CENTER_Z;
      const rC = Math.hypot(dxC, dzC);
      if (rC > FOREST_MAX_R && rC > 1e-4) {
        nextX = FOREST_CENTER_X + (dxC / rC) * FOREST_MAX_R;
        nextZ = FOREST_CENTER_Z + (dzC / rC) * FOREST_MAX_R;
        m.vel.x *= -0.35;
        m.vel.z *= -0.35;
      }
    }

    // Check candidate floor height & avoid deep water or sheer cliffs
    const nextY = sampleFloor(m.realm, nextX, nextZ, m.pos.y);
    if (isDeepWater(m.realm, nextY) || Math.abs(nextY - m.pos.y) > 2.6) {
      // Gently steer back toward home instead of plunging into deep water
      const hx = m.homeX - m.pos.x;
      const hz = m.homeZ - m.pos.z;
      const hd = Math.hypot(hx, hz) || 1;
      nextX = m.pos.x + (hx / hd) * Math.min(hd, m.speed * 0.35 * dt);
      nextZ = m.pos.z + (hz / hd) * Math.min(hd, m.speed * 0.35 * dt);
      m.vel.x *= 0.35;
      m.vel.z *= 0.35;
      if (m.state === 'patrol') pickPatrolWaypoint(m);
    }

    m.pos.x = finite(nextX, m.homeX);
    m.pos.z = finite(nextZ, m.homeZ);

    // Solid obstacle collision inside Forest Realm
    if (m.realm === 'forest' && activeRealmId === 'forest' && realmPortals && typeof realmPortals.collide === 'function') {
      _probePos.copy(m.pos);
      realmPortals.collide(_probePos, Math.min(2.1, m.hitRadius * 0.55));
      if (Number.isFinite(_probePos.x) && Number.isFinite(_probePos.z)) {
        m.pos.x = _probePos.x;
        m.pos.z = _probePos.z;
      }
    }

    // Final smooth terrain grounding
    const groundedY = sampleFloor(m.realm, m.pos.x, m.pos.z, m.homeY);
    m.pos.y = damp(m.pos.y, groundedY, 16.0, dt);
    if (!Number.isFinite(m.pos.y)) m.pos.y = m.homeY;

    const horizSpeed = Math.hypot(m.vel.x, m.vel.z);
    const targetMoveBlend = clamp(horizSpeed / (m.speed || 5), 0, 1);
    m.moveBlend = damp(m.moveBlend, targetMoveBlend, 9.0, dt);
  }

  /* ===== RUNTIME STATE ===== */

  let currentRealmId = null;
  let currentInBossArena = false;
  let hasTicked = false;
  let lastHitTarget = null;
  let lastHitTimer = 0;

  /* ===== MAIN UPDATE LOOP ===== */

  function update(dt, t, activeRealmId = null, inBossArena = false) {
    if (disposed) return;
    currentRealmId = activeRealmId || null;
    currentInBossArena = !!inBossArena;
    hasTicked = true;

    const safeDt = clamp(finite(dt, 0), 0, 0.08);
    const safeT = finite(t, 0);
    const activeWorld = resolveActiveWorld(currentRealmId, currentInBossArena);

    if (lastHitTimer > 0) {
      lastHitTimer = Math.max(0, lastHitTimer - safeDt);
      if (lastHitTimer <= 0 || !lastHitTarget || !lastHitTarget.alive || lastHitTarget.realm !== activeWorld) {
        if (lastHitTimer <= 0) lastHitTarget = null;
      }
    }

    updateShockRings(safeDt, activeWorld);

    const playerPos = P && P.pos ? P.pos : null;
    const px = playerPos ? finite(playerPos.x, 0) : 0;
    const py = playerPos ? finite(playerPos.y, 0) : 0;
    const pz = playerPos ? finite(playerPos.z, 0) : 0;
    const playerDead = !!(P && P.dead);
    const cullDist = activeWorld === 'forest' ? RENDER_CULL_FOREST : RENDER_CULL_OVERWORLD;
    const gameRunning = !G || G.run !== false;

    // 1. Update each monster's visibility, AI state, movement, and animation
    for (let i = 0; i < monsters.length; i++) {
      const m = monsters[i];

      // Strictly hide monsters belonging to inactive worlds!
      if (!activeWorld || m.realm !== activeWorld) {
        if (m.root.visible) m.root.visible = false;
        setShadowState(m, false);
        continue;
      }

      // Respawn countdown for dead monsters
      if (m.state === 'respawn') {
        if (m.root.visible) m.root.visible = false;
        setShadowState(m, false);
        if (safeDt > 0) {
          m.respawnT -= safeDt;
          if (m.respawnT <= 0) {
            m.hp = m.maxHp;
            m.alive = true;
            m.active = true;
            m.dying = 0;
            m.state = 'patrol';
            m.stateT = 0;
            m.hurtFlash = 0;
            m.kbVx = 0;
            m.kbVz = 0;
            m.vel.set(0, 0, 0);
            m.homeY = sampleFloor(m.realm, m.homeX, m.homeZ, m.homeY);
            m.pos.set(m.homeX, m.homeY, m.homeZ);
            m.root.position.copy(m.pos);
            m.root.rotation.set(0, m.yaw, 0);
            pickPatrolWaypoint(m);
            if (burst && Math.hypot(m.pos.x - px, m.pos.z - pz) < 90) {
              burst(m.pos.x, m.pos.y + 1.4, m.pos.z, 22, m.color, 6.5, 2.2);
            }
          }
        }
        continue;
      }

      const dxP = px - m.pos.x;
      const dzP = pz - m.pos.z;
      const distP = Math.hypot(dxP, dzP);
      if (!m.modelLoaded) {
        if (gameRunning && distP < cullDist + 45 && !speciesPromises[m.species]) {
          ensureSpeciesLoaded(m.species);
        }
        continue;
      }
      const visible = distP < cullDist;
      m.root.visible = visible;

      // Shadow culling (<= 42m)
      setShadowState(m, visible && m.alive && distP < SHADOW_CULL_DIST);

      if (safeDt <= 0) {
        m.root.position.copy(m.pos);
        m.root.rotation.y = m.yaw;
        continue;
      }

      m.stateT += safeDt;
      m.hurtFlash = Math.max(0, m.hurtFlash - safeDt * 4.5);
      if (m.attackCd > 0) m.attackCd = Math.max(0, m.attackCd - safeDt);

      // Dying collapse progression
      if (m.state === 'dying') {
        m.dying = Math.max(0, DYING_SECONDS - m.stateT);
        animateMonsterBones(m, safeDt, safeT);
        updateMonsterMaterials(m);
        if (m.stateT >= DYING_SECONDS) {
          m.state = 'respawn';
          m.stateT = 0;
          m.dying = 0;
          m.respawnT = RESPAWN_SECONDS;
          m.root.visible = false;
          setShadowState(m, false);
        }
        continue;
      }

      // Skip far AI updates beyond cull range + margin (gentle home grounding only)
      if (distP > cullDist + 24) {
        m.moveBlend = damp(m.moveBlend, 0, 4, safeDt);
        continue;
      }

      const distHome = Math.hypot(m.pos.x - m.homeX, m.pos.z - m.homeZ);
      let desiredVx = 0;
      let desiredVz = 0;
      let targetYaw = m.yaw;

      if (m.state === 'patrol') {
        // Engage player if close & alive (and clear of Forest Realm immediate spawn pad)
        const playerAtForestSpawn =
          m.realm === 'forest' && Math.hypot(px - FOREST_CENTER_X, pz - (FOREST_CENTER_Z + 36)) < 11.5;
        if (playerPos && !playerDead && !playerAtForestSpawn && distP < m.aggroRange && Math.abs(py - m.pos.y) < 12) {
          m.state = 'chase';
          m.stateT = 0;
        } else {
          const dxW = m.wpX - m.pos.x;
          const dzW = m.wpZ - m.pos.z;
          const distW = Math.hypot(dxW, dzW);
          if (distW < 1.6) {
            m.waitT -= safeDt;
            if (m.waitT <= 0) {
              pickPatrolWaypoint(m);
              m.waitT = 1.3 + rng() * 2.5;
            }
          } else {
            const patrolSpd = m.speed * 0.42;
            desiredVx = (dxW / distW) * patrolSpd;
            desiredVz = (dzW / distW) * patrolSpd;
            targetYaw = Math.atan2(dxW, dzW);
          }
        }
      } else if (m.state === 'chase') {
        if (!playerPos || playerDead || distHome > m.leashRange || distP > m.aggroRange * 1.95) {
          m.state = 'patrol';
          m.stateT = 0;
          m.wpX = m.homeX;
          m.wpZ = m.homeZ;
        } else if (distP <= m.attackRange && m.attackCd <= 0 && Math.abs(py - m.pos.y) < 5.5) {
          m.state = 'attack';
          m.stateT = 0;
          m.attackHitDone = false;
          targetYaw = Math.atan2(dxP, dzP);
          // Subtle telegraph ground ring on attack windup!
          spawnShockRing(m.pos.x, m.pos.y, m.pos.z, m.color, 0.7, m.hitRadius * 1.15, 0.36, m.realm);
        } else {
          const chaseSpd = m.speed * (distP > m.attackRange * 1.6 ? 1.0 : 0.78);
          const invD = 1 / (distP || 1);
          desiredVx = dxP * invD * chaseSpd;
          desiredVz = dzP * invD * chaseSpd;
          targetYaw = Math.atan2(dxP, dzP);
        }
      } else if (m.state === 'attack') {
        if (playerPos) {
          const u = clamp(m.stateT / (m.attackDuration || 0.9), 0, 1);
          if (u < 0.42) targetYaw = Math.atan2(dxP, dzP);
          // Brief forward lunge during strike window
          if (u >= 0.40 && u <= 0.62 && distP > m.hitRadius * 0.65) {
            const invD = 1 / (distP || 1);
            const lungeSpd = m.speed * (m.species === 'forest_mutant' ? 0.55 : 0.95);
            desiredVx = dxP * invD * lungeSpd;
            desiredVz = dzP * invD * lungeSpd;
          }
          // Deliver damage cleanly at hitNorm!
          if (!m.attackHitDone && u >= m.hitNorm) {
            m.attackHitDone = true;
            const hitX = m.pos.x + Math.sin(m.yaw) * (m.hitRadius * 0.85);
            const hitZ = m.pos.z + Math.cos(m.yaw) * (m.hitRadius * 0.85);
            const ringR = m.species === 'forest_mutant' ? 5.6 : m.isDragon ? 6.4 : 4.2;
            spawnShockRing(hitX, m.pos.y, hitZ, m.color, 0.85, ringR, 0.44, m.realm);
            if (burst) {
              burst(hitX, m.pos.y + 0.9, hitZ, m.isDragon || m.species === 'forest_mutant' ? 28 : 16, m.color, 8.5, 2.4);
            }
            if ((m.isDragon || m.species === 'forest_mutant') && addShake && distP < 18) {
              addShake(m.isDragon ? 0.34 : 0.28);
            }
            if (hurtPlayer && !playerDead && distP <= m.attackRange + 1.35 && Math.abs(py - m.pos.y) < 4.5) {
              hurtPlayer(m.atk);
            }
          }
        }
        if (m.stateT >= m.attackDuration) {
          m.state = 'recover';
          m.stateT = 0;
          m.attackCd = m.attackCooldown;
        }
      } else if (m.state === 'recover') {
        if (playerPos) targetYaw = Math.atan2(dxP, dzP);
        if (m.stateT >= m.recoverDuration) {
          m.state = playerPos && !playerDead && distP < m.aggroRange * 1.45 ? 'chase' : 'patrol';
          m.stateT = 0;
        }
      }

      // Smooth angular turning via angDiff
      const turnRate = m.state === 'attack' ? 9.0 : m.state === 'chase' ? 7.2 : 4.5;
      m.yaw = m.yaw + angDiff(m.yaw, targetYaw) * (1 - Math.exp(-turnRate * safeDt));
      if (!Number.isFinite(m.yaw)) m.yaw = 0;

      // Apply movement, water avoidance, collision & terrain grounding
      stepMonsterMovement(m, desiredVx, desiredVz, safeDt, currentRealmId);

      // Sync Transform
      m.root.position.copy(m.pos);
      m.root.rotation.y = m.yaw;

      // Distance-culled procedural skeletal animation (< 130m)
      if (visible && distP < ANIM_CULL_DIST && m.modelLoaded) {
        animateMonsterBones(m, safeDt, safeT);
        updateMonsterMaterials(m);
      }
    }

    // 2. Gentle monster-to-monster separation among active visible monsters so packs never stack
    if (safeDt > 0 && activeWorld) {
      for (let i = 0; i < monsters.length; i++) {
        const a = monsters[i];
        if (a.realm !== activeWorld || !a.alive || !a.root.visible) continue;
        for (let j = i + 1; j < monsters.length; j++) {
          const b = monsters[j];
          if (b.realm !== activeWorld || !b.alive || !b.root.visible) continue;
          const dx = b.pos.x - a.pos.x;
          const dz = b.pos.z - a.pos.z;
          const minSep = (a.hitRadius + b.hitRadius) * 0.92;
          const dSq = dx * dx + dz * dz;
          if (dSq > 1e-5 && dSq < minSep * minSep) {
            const d = Math.sqrt(dSq);
            const push = (minSep - d) * 0.5 * Math.min(1, safeDt * 6.0);
            const nx = dx / d;
            const nz = dz / d;
            a.pos.x -= nx * push;
            a.pos.z -= nz * push;
            b.pos.x += nx * push;
            b.pos.z += nz * push;
            a.root.position.x = a.pos.x;
            a.root.position.z = a.pos.z;
            b.root.position.x = b.pos.x;
            b.root.position.z = b.pos.z;
          }
        }
      }
    }
  }

  /* ===== COMBAT: DAMAGE IN SLASH ===== */

  function damageInSlash(pos, face, range, arc, dmg, pow = 10, full = false, isCounter = false) {
    if (disposed || !pos) return 0;
    const activeWorld = getTrackedActiveWorld();
    if (!activeWorld) return 0;

    const px = finite(pos.x, 0);
    const py = finite(pos.y, 0);
    const pz = finite(pos.z, 0);
    const fx = Math.sin(finite(face, 0));
    const fz = Math.cos(finite(face, 0));
    const cosArc = Math.cos(finite(arc, 1.2));
    const maxDy = P && P.flying ? 52 : 7.5;
    const baseDmg = Math.max(1, finite(dmg, 10));
    const kbPow = finite(pow, 10);

    let hits = 0;
    for (let i = 0; i < monsters.length; i++) {
      const m = monsters[i];
      if (m.realm !== activeWorld || !m.alive || m.state === 'dying' || m.state === 'respawn') continue;
      if (Math.abs(m.pos.y - py) > maxDy) continue;

      const dx = m.pos.x - px;
      const dz = m.pos.z - pz;
      const dist = Math.hypot(dx, dz);
      if (dist > range + m.hitRadius) continue;

      if (!full && dist > m.hitRadius * 0.85) {
        const dot = (dx * fx + dz * fz) / (dist || 1);
        if (dot < cosArc) continue;
      }

      const crit = !!isCounter || Math.random() < 0.2;
      const mult = isCounter ? 2.2 : crit ? 1.85 : 1.0;
      const finalDmg = Math.max(1, Math.round(baseDmg * (0.88 + Math.random() * 0.24) * mult));

      m.hp = Math.max(0, m.hp - finalDmg);
      m.hurtFlash = 1.0;

      const invD = 1 / (dist || 1);
      const kbScale = kbPow * (crit ? 1.35 : 1.0) * m.kbResist;
      m.kbVx = dx * invD * kbScale;
      m.kbVz = dz * invD * kbScale;

      if (m.state === 'patrol') {
        m.state = 'chase';
        m.stateT = 0;
      }

      lastHitTarget = m;
      lastHitTimer = TARGET_HUD_TTL;

      const hitY = m.pos.y + m.height * 0.62;
      if (spawnDmg) spawnDmg(m.pos.x, m.pos.y + m.height * 0.92, m.pos.z, finalDmg, crit);
      if (burst) burst(m.pos.x, hitY, m.pos.z, crit ? 30 : 16, crit ? 0xffd77a : m.color, crit ? 9.5 : 6.5, 3.0);
      if (skillFX && typeof skillFX.impact === 'function') {
        skillFX.impact(m.pos.x, hitY, m.pos.z, crit, crit ? 0xffdd5c : m.color);
      }
      if (addHitStop) addHitStop(crit ? 58 : 36);
      if (addShake) addShake(crit ? 0.34 : 0.16);
      if (G) G.score = (G.score || 0) + finalDmg;

      if (m.hp <= 0) {
        m.hp = 0;
        m.alive = false;
        m.active = false;
        m.state = 'dying';
        m.stateT = 0;
        m.dying = DYING_SECONDS;
        m.respawnT = RESPAWN_SECONDS;

        if (G) G.kills = (G.kills || 0) + 1;
        if (addXp) addXp(m.xp);
        if (P && Number.isFinite(P.hp) && Number.isFinite(P.maxHp)) {
          P.hp = Math.min(P.maxHp, P.hp + Math.ceil(P.maxHp * 0.03));
        }
        if (burst) burst(m.pos.x, m.pos.y + m.height * 0.5, m.pos.z, 46, m.color, 9.5, 3.6);
        spawnShockRing(m.pos.x, m.pos.y, m.pos.z, m.color, 1.0, m.hitRadius * 2.2, 0.58, m.realm);
        if (logMsg) logMsg(`Defeated ${m.name} +${m.xp} XP`);
        if (m.isDragon && toast) toast(`✦ DEFEATED ${m.name.toUpperCase()}! +${m.xp} XP`);

        if (Math.random() < m.dropChance) {
          if (G) G.crystals = (G.crystals || 0) + 1;
          if (spawnDrop) spawnDrop(m.pos.x, m.pos.y, m.pos.z);
          if (logMsg && G) logMsg(`Collected Aether Crystal x${G.crystals}`);
        }
        if (onMonsterKill) onMonsterKill(m.species, m.name);
      }

      hits++;
    }

    return hits;
  }

  /* ===== TARGET HUD, AUTO-AIM & MINIMAP QUERIES ===== */

  function getTargetHUD() {
    if (disposed || !lastHitTarget || lastHitTimer <= 0) return null;
    const activeWorld = getTrackedActiveWorld();
    if (!activeWorld || !lastHitTarget.alive || lastHitTarget.realm !== activeWorld) return null;
    return {
      name: lastHitTarget.name,
      hp: Math.ceil(lastHitTarget.hp),
      maxHp: lastHitTarget.maxHp,
      active: true,
    };
  }

  function nearestTarget(pos, maxDist, yaw = null, minDot = -2) {
    if (disposed || !pos) return null;
    const activeWorld = getTrackedActiveWorld();
    if (!activeWorld) return null;

    const px = finite(pos.x, 0);
    const py = finite(pos.y, 0);
    const pz = finite(pos.z, 0);
    const maxDy = P && P.flying ? 52 : 16;
    const checkFwd = Number.isFinite(yaw) && minDot > -1.5;
    const afx = checkFwd ? Math.sin(yaw) : 0;
    const afz = checkFwd ? Math.cos(yaw) : 1;

    let best = null;
    let bestDist = finite(maxDist, 20);

    for (let i = 0; i < monsters.length; i++) {
      const m = monsters[i];
      if (m.realm !== activeWorld || !m.alive || m.state === 'dying' || m.state === 'respawn') continue;
      if (Math.abs(m.pos.y - py) > maxDy) continue;

      const dx = m.pos.x - px;
      const dz = m.pos.z - pz;
      const d = Math.hypot(dx, dz);
      if (d > bestDist + m.hitRadius) continue;

      if (checkFwd && d > 0.01) {
        const dot = (dx * afx + dz * afz) / d;
        if (dot < minDot) continue;
      }

      const effD = Math.max(0, d - m.hitRadius);
      if (effD < bestDist) {
        bestDist = effD;
        best = m;
      }
    }

    return best;
  }

  function getMinimapMarkers(activeRealmId = currentRealmId, inBossArena = currentInBossArena) {
    if (disposed) return [];
    const activeWorld = resolveActiveWorld(activeRealmId, inBossArena);
    if (!activeWorld) return [];

    const out = [];
    for (let i = 0; i < monsters.length; i++) {
      const m = monsters[i];
      if (m.realm !== activeWorld || !m.alive || m.state === 'dying' || m.state === 'respawn') continue;
      out.push({
        x: m.pos.x,
        z: m.pos.z,
        color: m.accentCss,
        colorHex: m.color,
        species: m.species,
        isDragon: m.isDragon,
      });
    }
    return out;
  }

  function getStats() {
    let activeVisible = 0;
    let forestRealmCount = 0;
    let overworldCount = 0;
    for (let i = 0; i < monsters.length; i++) {
      const m = monsters[i];
      if (m.realm === 'forest') forestRealmCount++;
      else overworldCount++;
      if (m.root && m.root.visible) activeVisible++;
    }
    return {
      loadedSpecies: loadedSpeciesCount,
      totalMonsters: monsters.length,
      forestRealmCount,
      overworldCount,
      activeVisible,
      speciesCounts: { ...speciesCounts },
    };
  }

  /* ===== CLEAN DISPOSAL ===== */

  function dispose() {
    if (disposed) return;
    disposed = true;
    lastHitTarget = null;
    lastHitTimer = 0;

    for (let i = 0; i < monsters.length; i++) {
      const m = monsters[i];
      if (m.root && m.root.parent) m.root.parent.remove(m.root);
      m.meshes.length = 0;
      m.materials.length = 0;
      m.modelGroup = null;
      m.modelLoaded = false;
    }

    for (let i = 0; i < fxRingPool.length; i++) {
      const s = fxRingPool[i];
      if (s.mesh && s.mesh.parent) s.mesh.parent.remove(s.mesh);
    }

    ownedSkeletons.forEach((sk) => {
      if (sk && typeof sk.dispose === 'function') sk.dispose();
    });
    ownedSkeletons.clear();

    ownedMats.forEach((mat) => {
      if (mat && typeof mat.dispose === 'function') mat.dispose();
    });
    ownedMats.clear();

    ownedGeos.forEach((geo) => {
      if (geo && typeof geo.dispose === 'function') geo.dispose();
    });
    ownedGeos.clear();

    ownedTextures.forEach((tex) => {
      if (tex && typeof tex.dispose === 'function') tex.dispose();
    });
    ownedTextures.clear();

    for (let i = 0; i < SPECIES_KEYS.length; i++) {
      delete templates[SPECIES_KEYS[i]];
    }
  }

  return {
    monsters,
    get ready() { return ensureLoaded(); },
    ensureLoaded,
    update,
    damageInSlash,
    getTargetHUD,
    nearestTarget,
    getMinimapMarkers,
    getStats,
    dispose,
  };
}
