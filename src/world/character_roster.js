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
  { id: 'kaito-vrm',   name: 'Kaito',    title: 'Kiếm Sĩ Tinh Tú',       format: 'vrm', url: './models/kaito.vrm',                         element: 'Tinh Tú',  accent: '#5ef4ff', badge: '✦', stats: { atk: 90, spd: 92, mag: 88 }, desc: 'Kiếm sĩ trẻ tuổi mang Ấn Tinh Tú Aether, tinh thông 9 tuyệt kỹ kiếm thuật.' },
  { id: 'crimson-vrm', name: 'Crimson',  title: 'Huyết Ảnh Kiếm Khách',  format: 'vrm', url: './models/100Avatars_001_Crimsom.vrm',        element: 'Hỏa Viêm', accent: '#ff5d7a', badge: '🔥', stats: { atk: 95, spd: 89, mag: 80 }, desc: 'Sát thủ huyền ảnh với bước chân chớp nhoáng và đường kiếm rực lửa.' },
  { id: 'lemon-vrm',   name: 'Lemon',    title: 'Tinh Linh Ánh Dương',   format: 'vrm', url: './models/AwesomeLemon.vrm',                    element: 'Quang Minh', accent: '#ffd85e', badge: '☀', stats: { atk: 82, spd: 94, mag: 95 }, desc: 'Lữ khách rực rỡ mang nguồn sáng rạng đông và tốc độ cực linh hoạt.' },
  { id: 'sora-vrm',    name: 'Sora',     title: 'Lữ Khách Rừng Xanh',    format: 'vrm', url: './models/SnailKid.vrm',                        element: 'Phong Linh', accent: '#62f2a6', badge: '🍃', stats: { atk: 80, spd: 96, mag: 86 }, desc: 'Nhà thám hiểm tinh nghịch băng qua mọi thảo nguyên và rừng thẳm.' },
  { id: 'fenrir-vrm',  name: 'Fenrir',   title: 'Chiến Lang Bão Táp',    format: 'vrm', url: './models/Buffedwolf.vrm',                      element: 'Lôi Điện', accent: '#78b8ff', badge: '⚡', stats: { atk: 98, spd: 85, mag: 76 }, desc: 'Chiến binh sói uy mãnh với sức mạnh cận chiến và cú đấm sấm sét.' },
  { id: 'drake-vrm',   name: 'Drake',    title: 'Thương Nhân Đế Đô',     format: 'vrm', url: './models/DrakeTheTrader%20(1).vrm',            element: 'Thổ Kim',  accent: '#f0b868', badge: '◈', stats: { atk: 86, spd: 84, mag: 90 }, desc: 'Bậc thầy cổ vật tinh thông ma đạo và kiếm pháp phòng ngự.' },
  { id: 'haru-vrm',    name: 'Haru',     title: 'Kiếm Sĩ Anh Đào',       format: 'vrm', url: './models/npcs/haru.vrm',                       element: 'Anh Đào',  accent: '#ff9ec8', badge: '🌸', stats: { atk: 88, spd: 93, mag: 91 }, desc: 'Đệ tử đền Anh Đào với kiếm vũ mềm mại như cánh hoa rơi.' },
  { id: 'igris-glb',   name: 'Igris',    title: 'Hiệp Sĩ Huyết Giáp',    format: 'glb', url: './models/igris-bosssolo_leveling_arsie.glb',   element: 'Huyết Ảnh', accent: '#ff4258', badge: '⚔', stats: { atk: 99, spd: 91, mag: 84 }, targetHeight: 1.86, desc: 'Hiệp sĩ giáp đỏ huyền thoại với kiếm thuật uy chấn đấu trường.' },
  { id: 'kurogane-glb',name: 'Kurogane', title: 'Võ Sĩ Hắc Viêm',        format: 'glb', url: './models/bosses/shadowflame_samurai.glb',      element: 'Hắc Viêm', accent: '#b478ff', badge: '☾', stats: { atk: 97, spd: 88, mag: 92 }, targetHeight: 1.84, desc: 'Võ sĩ bóng đêm khoác giáp hắc viêm, chém nát không gian.' },
  { id: 'kaito-proc',  name: 'Kaito 3D', title: 'Kiếm Sĩ Anime 3D',      format: 'proc', url: null,                                          element: 'Aether',   accent: '#78e6ff', badge: '✧', stats: { atk: 90, spd: 92, mag: 88 }, desc: 'Mô hình Anime 3D dựng sẵn siêu nhẹ, tải tức thì không cần chờ.' },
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
let _sVecA = null;
let _sVecB = null;
let _sVecC = null;
let _sColorA = null;

function ensureScratch(THREE) {
  if (_scratchReady || !THREE) return;
  _sEuler = new THREE.Euler(0, 0, 0, 'YXZ');
  _sQuatA = new THREE.Quaternion();
  _sQuatB = new THREE.Quaternion();
  _sQuatC = new THREE.Quaternion();
  _sVecA = new THREE.Vector3();
  _sVecB = new THREE.Vector3();
  _sVecC = new THREE.Vector3();
  _sColorA = new THREE.Color();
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
    cleanName = fmt === 'vrm' ? 'VRM Tùy Chỉnh' : (fmt === 'glb' ? 'GLB Tùy Chỉnh' : 'Kaito 3D');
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
    title: isVrm ? 'Nhân Vật VRM Tải Lên' : (isGlb ? 'Chiến Binh 3D GLB' : 'Nhân Vật 3D Tùy Chỉnh'),
    format: fmt,
    url: url || null,
    element: isVrm ? 'Tải Lên · VRM' : (isGlb ? 'Tải Lên · GLB' : 'Aether'),
    accent: isVrm ? '#62f2ff' : (isGlb ? '#ff945c' : '#78e6ff'),
    badge: isVrm ? '✦' : (isGlb ? '⚔' : '✧'),
    stats: { atk: 92, spd: 90, mag: 90 },
    targetHeight: isGlb ? 1.78 : 1.74,
    desc: sizeLabel
      ? `Mô hình ${fmt.toUpperCase()} tải lên từ máy (${sizeLabel}), hỗ trợ xem trước 3D & chiến đấu trực tiếp.`
      : `Mô hình ${fmt.toUpperCase()} tải lên từ máy, hỗ trợ xem trước 3D & chiến đấu trực tiếp.`,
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

function calibrateGLBMaterials(model) {
  const seen = new Set();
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

    const mats = Array.isArray(o.material) ? o.material : (o.material ? [o.material] : []);
    for (let i = 0; i < mats.length; i++) {
      const m = mats[i];
      if (!m || seen.has(m)) continue;
      seen.add(m);

      // Soften harsh pure-black metallic PBR materials so dark armored GLBs read crisply
      if (typeof m.metalness === 'number' && Number.isFinite(m.metalness) && m.metalness > 0.78) {
        m.metalness = 0.78;
      }
      if (typeof m.roughness === 'number' && Number.isFinite(m.roughness) && m.roughness < 0.25) {
        m.roughness = 0.25;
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
      if (typeof m.envMapIntensity === 'number' && m.envMapIntensity < 0.95) {
        m.envMapIntensity = 0.95;
      }
    }
  });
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

  if (vrm.lookAt && ctx.vrmEyeTarget) {
    vrm.lookAt.target = ctx.vrmEyeTarget;
  }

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
    blinkT: 2.4,
    blinkP: 0,
    expr: { angry: 0, joy: 0, sorrow: 0, aa: 0 },
    pose: {},
    updateGLB: null,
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
  calibrateGLBMaterials(model);

  const root = new THREE.Group();
  root.name = 'glb_avatar_root';
  const motionGroup = new THREE.Group();
  motionGroup.name = 'glb_motion_wrap';
  const normGroup = new THREE.Group();
  normGroup.name = 'glb_norm_wrap';

  normGroup.add(model);
  motionGroup.add(normGroup);
  root.add(motionGroup);

  // Auto-discover humanoid skeleton & facing direction
  const { hb, boneCount } = discoverGLBSkeleton(model);
  const yawFix = computeAutoFacingYaw(THREE, root, hb);
  if (Math.abs(yawFix) > 1e-4) {
    normGroup.rotation.y = yawFix;
    root.updateMatrixWorld(true);
  }

  // Safe bounding box normalization (supports tiny centimeter/FBX models like Igris AND giant models!)
  const targetHeight = (entry && Number.isFinite(entry.targetHeight) && entry.targetHeight > 0.2)
    ? entry.targetHeight
    : 1.78;
  root.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(normGroup);
  const rawSpan = (!box.isEmpty() && Number.isFinite(box.max.y - box.min.y))
    ? (box.max.y - box.min.y)
    : 0;
  const sc = (rawSpan > 1e-5 && rawSpan < 1e5) ? (targetHeight / rawSpan) : 1;
  const safeSc = (Number.isFinite(sc) && sc > 0) ? sc : 1;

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
  const baseY = (!box2.isEmpty() && Number.isFinite(box2.min.y)) ? -box2.min.y : 0;
  normGroup.position.set(-cx, baseY, -cz);
  root.updateMatrixWorld(true);

  // Capture bind-pose rest quaternions + parent character-space alignment frames
  const { frames, restArmDrop } = captureGLBRestFrames(THREE, root, hb);

  // Build normalized attachments (inverse-scaled per bone world scale so FBX 0.01 nodes never shrink weapons!)
  const swordMount = attachNormalizedGLBMount(
    THREE,
    'glb_swordMount',
    hb.rightHand || hb.rightLowerArm,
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

  // Optional embedded AnimationMixer setup
  const clips = classifyGLBClips(gltf && gltf.animations);
  let mixer = null;
  const actions = {};
  let activeClipKey = null;

  if (clips.all.length > 0 && typeof THREE.AnimationMixer === 'function') {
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
  };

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
    const flyBoost = !!p.flyBoost;
    const atk = Math.max(0, finite(p.atk, 0));
    const atkDur = Math.max(0.08, finite(p.atkDur, 0.42));
    const atkDir = finite(p.atkDir, 1) >= 0 ? 1 : -1;
    const spin = Math.max(0, finite(p.spin, 0));
    const wave = Math.max(0, finite(p.wave, 0));
    const ult = Math.max(0, finite(p.ult, 0));
    const skyUlt = Math.max(0, finite(p.skyUlt, 0));
    const dash = Math.max(0, finite(p.dash, 0));
    const exActive = !!(p.exSkill && finite(p.exSkillT, 0) > 0);
    const inCombat = atk > 0 || spin > 0 || wave > 0 || ult > 0 || skyUlt > 0 || exActive;

    // 1) Step embedded glTF AnimationMixer when clips exist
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
      if (frames.rightUpperArm) {
        applyGLBBoneCharDelta(frames.rightUpperArm, dRArmX - armSwing, 0, drop + dRArmZ, a);
      }
      if (frames.leftUpperArm) {
        applyGLBBoneCharDelta(frames.leftUpperArm, dLArmX + armSwing, 0, -drop + dLArmZ, a);
      }
      if (frames.rightLowerArm) {
        applyGLBBoneCharDelta(frames.rightLowerArm, -Math.max(0, dREl) * 0.65, dREl * 0.55, 0, a);
      }
      if (frames.leftLowerArm) {
        applyGLBBoneCharDelta(frames.leftLowerArm, -Math.max(0, -dLEl) * 0.65, dLEl * 0.55, 0, a);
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
    mixer,
    clips,
    updateGLB,
    _motionGroup: motionGroup,
    _normGroup: normGroup,
    _frames: frames,
    _restArmDrop: restArmDrop,
    _actions: actions,
    _crossfadeTo: crossfadeTo,
    _disposed: false,
    dispose() {
      disposeAvatarHandle(handle);
    },
  };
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

      if (frames.rightUpperLeg) applyGLBBoneCharDelta(frames.rightUpperLeg, D.rLegX, 0, 0, a);
      if (frames.leftUpperLeg)  applyGLBBoneCharDelta(frames.leftUpperLeg,  D.lLegX, 0, 0, a);
      if (frames.rightLowerLeg) applyGLBBoneCharDelta(frames.rightLowerLeg, D.rKnee, 0, 0, a);
      if (frames.leftLowerLeg)  applyGLBBoneCharDelta(frames.leftLowerLeg,  D.lKnee, 0, 0, a);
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

  // Explicitly dispose remaining geometries, materials & textures across scene graph
  const seenGeos = new Set();
  const seenMats = new Set();
  const seenTex = new Set();

  const traverseAndDispose = (node) => {
    if (!node || typeof node.traverse !== 'function') return;
    node.traverse((obj) => {
      if (!obj) return;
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
