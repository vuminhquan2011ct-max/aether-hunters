// Full-body VRM humanoid animation engine for village & companion NPCs.
// Missing file or load error -> NPC keeps its procedural mesh.
// > SHOW_DIST: procedural mesh. > ANIM_DIST: keep walking poses, skip secondary physics.
const SHOW_DIST_SQ = 58 * 58;
const ANIM_DIST_SQ = 44 * 44;

const TAU = Math.PI * 2;
const MAX_VRM_DT = 0.033;

const L_FINGER_PROX_NAMES = ['leftIndexProximal', 'leftMiddleProximal', 'leftRingProximal', 'leftLittleProximal'];
const L_FINGER_INT_NAMES  = ['leftIndexIntermediate', 'leftMiddleIntermediate', 'leftRingIntermediate', 'leftLittleIntermediate'];
const R_FINGER_PROX_NAMES = ['rightIndexProximal', 'rightMiddleProximal', 'rightRingProximal', 'rightLittleProximal'];
const R_FINGER_INT_NAMES  = ['rightIndexIntermediate', 'rightMiddleIntermediate', 'rightRingIntermediate', 'rightLittleIntermediate'];

const EX_BLINK = ['blink'];
const EX_JOY   = ['happy', 'joy'];
const EX_ANGRY = ['angry'];

const DEFAULT_ACTION_BY_ID = {
  ayaka: 'pray',
  renji: 'forge',
  sora: 'alchemy',
  elder: 'sage',
  genkei: 'sage',
  mei: 'tea',
  hana: 'flower',
  haru: 'play_hop',
  takeshi: 'guard_salute',
  daiki: 'chop',
  ken: 'fish',
  haku: 'katana_ready'
};

// Reusable zero-GC scratch pose buffer populated each frame per NPC.
const POSE = {
  hipY: 0, hipFwd: 0, hipYaw: 0, hipRoll: 0,
  spFwd: 0, spYaw: 0, spRoll: 0,
  chFwd: 0, chYaw: 0, chRoll: 0,
  hdPitch: 0, hdYaw: 0, hdRoll: 0,
  lShDrop: 0.045, rShDrop: 0.045,
  lArmFwd: 0, lArmIn: 0, lArmDrop: 1.26, lElbow: 0.22, lElbowX: 0, lHandY: 0, lHandZ: 0,
  rArmFwd: 0, rArmIn: 0, rArmDrop: 1.26, rElbow: 0.22, rElbowX: 0, rHandY: 0, rHandZ: 0,
  lLegFwd: 0, lLegOut: 0.045, lKnee: 0.04, lFoot: 0,
  rLegFwd: 0, rLegOut: 0.045, rKnee: 0.04, rFoot: 0,
  curlL: 0.16, curlR: 0.16
};

// Reusable scratch sub-pose for role action / combat blending (ZERO GC).
const ACT = {
  hipY: 0, hipYaw: 0,
  spFwd: 0, chFwd: 0, chYaw: 0,
  hdPitch: 0, hdYaw: 0, hdRoll: 0,
  lArmFwd: 0, lArmIn: 0, lArmDrop: 1.26, lElbow: 0.22, lHandY: 0, lHandZ: 0,
  rArmFwd: 0, rArmIn: 0, rArmDrop: 1.26, rElbow: 0.22, rHandY: 0, rHandZ: 0,
  lLegFwd: 0, rLegFwd: 0, lLegOut: 0.045, rLegOut: 0.045,
  lKnee: 0.04, rKnee: 0.04, lFoot: 0, rFoot: 0,
  curlL: 0.2, curlR: 0.2,
  blendLegs: 0
};

function clamp(v, a, b) {
  return v < a ? a : v > b ? b : v;
}

function lerp(a, b, t) {
  return a + (b - a) * t;
}

function smoothstep(edge0, edge1, x) {
  if (edge0 === edge1) return x < edge0 ? 0 : 1;
  const t = clamp((x - edge0) / (edge1 - edge0), 0, 1);
  return t * t * (3 - 2 * t);
}

function finite(v, fallback = 0) {
  return typeof v === 'number' && Number.isFinite(v) ? v : fallback;
}

function expAlpha(k, dt) {
  return dt > 0 ? 1 - Math.exp(-k * dt) : 1;
}

// Smooth 3-phase anime sword slash curve (anticipation coil -> whip snap -> resonant follow-through).
function swingCurve(p) {
  const c = clamp(p, 0, 1);
  if (c < 0.22) {
    const k = c / 0.22;
    return -1.08 * k * k * (3 - 2 * k);
  }
  if (c < 0.48) {
    const k = (c - 0.22) / 0.26;
    return -1.08 + 2.38 * (1 - Math.pow(1 - k, 4));
  }
  const k = (c - 0.48) / 0.52;
  return 1.30 * Math.pow(1 - k, 1.85) + 0.07 * Math.sin(k * 10.0) * (1 - k);
}

function classify(name) {
  const n = (name || '').toLowerCase();
  if (n.includes('eye') || n.includes('iris') || n.includes('highlight')) return 'eye';
  if (n.includes('face') || n.includes('mouth') || n.includes('brow')) return 'face';
  if (n.includes('hair')) return 'hair';
  if (n.includes('skin') || n.includes('body')) return 'skin';
  return 'cloth';
}

function dampBone(b, tx, ty, tz, a, snap) {
  if (!b || !b.rotation) return;
  const x = Number.isFinite(tx) ? tx : 0;
  const y = Number.isFinite(ty) ? ty : 0;
  const z = Number.isFinite(tz) ? tz : 0;
  if (snap) {
    b.rotation.x = x;
    b.rotation.y = y;
    b.rotation.z = z;
    return;
  }
  const cx = Number.isFinite(b.rotation.x) ? b.rotation.x : 0;
  const cy = Number.isFinite(b.rotation.y) ? b.rotation.y : 0;
  const cz = Number.isFinite(b.rotation.z) ? b.rotation.z : 0;
  b.rotation.x = cx + (x - cx) * a;
  b.rotation.y = cy + (y - cy) * a;
  b.rotation.z = cz + (z - cz) * a;
}

function setVrmExpr(em, names, val) {
  if (!em || typeof em.setValue !== 'function') return;
  const safeVal = clamp(finite(val, 0), 0, 1);
  for (let i = 0; i < names.length; i++) {
    const nm = names[i];
    if (typeof em.getExpression === 'function' && em.getExpression(nm)) {
      em.setValue(nm, safeVal);
      return;
    }
  }
  em.setValue(names[0], safeVal);
}

function collectFingerNodes(h, names) {
  const arr = [];
  if (!h || typeof h.getNormalizedBoneNode !== 'function') return arr;
  for (let i = 0; i < names.length; i++) {
    arr.push(h.getNormalizedBoneNode(names[i]) || null);
  }
  return arr;
}

function poseFingerChain(proxArr, intArr, curl, zSign, a, snap) {
  const c = clamp(finite(curl, 0.16), 0, 1);
  for (let i = 0; i < proxArr.length; i++) {
    const stagger = 1 + i * 0.065;
    const pAngle = zSign * lerp(0.10 + i * 0.035, 1.05 * stagger, c);
    const iAngle = zSign * lerp(0.14 + i * 0.04, 1.22 * stagger, c);
    if (proxArr[i]) dampBone(proxArr[i], 0, 0, pAngle, a, snap);
    if (intArr[i]) dampBone(intArr[i], 0, 0, iAngle, a, snap);
  }
}

function resetActScratch() {
  ACT.hipY = 0; ACT.hipYaw = 0;
  ACT.spFwd = 0.04; ACT.chFwd = 0.03; ACT.chYaw = 0;
  ACT.hdPitch = 0; ACT.hdYaw = 0; ACT.hdRoll = 0;
  ACT.lArmFwd = 0.08; ACT.lArmIn = 0.06; ACT.lArmDrop = 1.24; ACT.lElbow = 0.28; ACT.lHandY = 0; ACT.lHandZ = 0;
  ACT.rArmFwd = 0.08; ACT.rArmIn = 0.06; ACT.rArmDrop = 1.24; ACT.rElbow = 0.28; ACT.rHandY = 0; ACT.rHandZ = 0;
  ACT.lLegFwd = 0; ACT.rLegFwd = 0; ACT.lLegOut = 0.045; ACT.rLegOut = 0.045;
  ACT.lKnee = 0.06; ACT.rKnee = 0.06; ACT.lFoot = 0; ACT.rFoot = 0;
  ACT.curlL = 0.22; ACT.curlR = 0.22;
  ACT.blendLegs = 0;
}

function computeRoleAction(kind, ap) {
  resetActScratch();
  const s1 = Math.sin(ap);
  const c1 = Math.cos(ap);

  if (kind === 'pray') {
    const bow = Math.sin(ap * 0.55);
    ACT.spFwd = 0.11 + bow * 0.045;
    ACT.chFwd = 0.09 + bow * 0.035;
    ACT.hdPitch = 0.14 + bow * 0.05;
    ACT.hdRoll = 0.045 * Math.sin(ap * 0.4);
    ACT.lArmFwd = 0.54; ACT.lArmDrop = 1.06; ACT.lArmIn = 0.46; ACT.lElbow = 1.48; ACT.lHandZ = 0.16;
    ACT.rArmFwd = 0.54; ACT.rArmDrop = 1.06; ACT.rArmIn = 0.46; ACT.rElbow = 1.48; ACT.rHandZ = -0.16;
    ACT.curlL = 0.08; ACT.curlR = 0.08;
    return;
  }

  if (kind === 'forge') {
    const u = ((ap / TAU) % 1 + 1) % 1;
    let strike = 0;
    if (u < 0.58) {
      strike = -smoothstep(0, 0.58, u);
    } else if (u < 0.74) {
      const k = (u - 0.58) / 0.16;
      strike = -1 + 1.92 * k * k;
    } else {
      const k = (u - 0.74) / 0.26;
      strike = 0.92 * (1 - k * 0.85);
    }
    ACT.hipY = -0.05 - Math.max(0, strike) * 0.045;
    ACT.spFwd = 0.10 + strike * 0.15;
    ACT.chFwd = 0.08 + strike * 0.13;
    ACT.chYaw = -0.16 + strike * 0.26;
    ACT.hdPitch = 0.10 + strike * 0.08;
    ACT.rArmFwd = 0.94 - strike * 0.64;
    ACT.rArmDrop = 0.58 + strike * 0.50;
    ACT.rArmIn = 0.18;
    ACT.rElbow = 1.18 - strike * 0.52;
    ACT.rHandZ = -0.24 * strike;
    ACT.lArmFwd = 0.58; ACT.lArmDrop = 1.12; ACT.lArmIn = 0.28; ACT.lElbow = 0.92;
    ACT.curlL = 0.86; ACT.curlR = 0.95;
    return;
  }

  if (kind === 'alchemy') {
    const sw = Math.sin(ap * 1.45);
    const cw = Math.cos(ap * 1.45);
    ACT.spFwd = 0.06;
    ACT.chFwd = 0.06;
    ACT.chYaw = 0.08 + sw * 0.05;
    ACT.hdPitch = 0.16;
    ACT.hdRoll = 0.11 * Math.sin(ap * 0.7);
    ACT.rArmFwd = 0.64 + sw * 0.12;
    ACT.rArmDrop = 1.02 + cw * 0.06;
    ACT.rArmIn = 0.24 + cw * 0.15;
    ACT.rElbow = 1.20 + sw * 0.12;
    ACT.rHandZ = sw * 0.28;
    ACT.rHandY = cw * 0.22;
    ACT.lArmFwd = 0.50; ACT.lArmDrop = 1.12; ACT.lArmIn = 0.30; ACT.lElbow = 1.14;
    ACT.curlL = 0.44; ACT.curlR = 0.74;
    return;
  }

  if (kind === 'sage') {
    const nod = Math.sin(ap * 0.9);
    const stroke = Math.sin(ap * 1.65);
    ACT.spFwd = 0.04;
    ACT.chFwd = 0.03 + nod * 0.025;
    ACT.hdPitch = 0.06 + Math.max(0, nod) * 0.11;
    ACT.hdYaw = Math.sin(ap * 0.45) * 0.15;
    ACT.rArmFwd = 0.76 + stroke * 0.05;
    ACT.rArmDrop = 0.96;
    ACT.rArmIn = 0.36;
    ACT.rElbow = 1.60 + stroke * 0.08;
    ACT.lArmFwd = -0.18; ACT.lArmDrop = 1.16; ACT.lArmIn = -0.20; ACT.lElbow = 0.78;
    ACT.curlL = 0.35; ACT.curlR = 0.48;
    return;
  }

  if (kind === 'tea') {
    const sway = Math.sin(ap * 0.9);
    ACT.hipYaw = sway * 0.06;
    ACT.spFwd = 0.05;
    ACT.chFwd = 0.04;
    ACT.chYaw = -sway * 0.08;
    ACT.hdRoll = sway * 0.065;
    ACT.lArmFwd = 0.56; ACT.lArmDrop = 1.14; ACT.lArmIn = 0.22; ACT.lElbow = 1.24; ACT.lHandZ = 0.14;
    ACT.rArmFwd = 0.56; ACT.rArmDrop = 1.14; ACT.rArmIn = 0.22; ACT.rElbow = 1.24; ACT.rHandZ = -0.14;
    ACT.curlL = 0.26; ACT.curlR = 0.26;
    return;
  }

  if (kind === 'flower') {
    const sw = Math.sin(ap * 1.1);
    const cw = Math.cos(ap * 1.1);
    ACT.spFwd = 0.06;
    ACT.chFwd = 0.05;
    ACT.chYaw = -0.10 + sw * 0.08;
    ACT.hdPitch = 0.10;
    ACT.hdRoll = 0.11 + sw * 0.05;
    ACT.rArmFwd = 0.74 + sw * 0.14;
    ACT.rArmDrop = 0.90 + cw * 0.08;
    ACT.rArmIn = 0.18 + cw * 0.10;
    ACT.rElbow = 0.72 + sw * 0.14;
    ACT.rHandZ = sw * 0.18;
    ACT.lArmFwd = 0.44; ACT.lArmDrop = 1.14; ACT.lArmIn = 0.24; ACT.lElbow = 1.08;
    ACT.curlL = 0.34; ACT.curlR = 0.14;
    return;
  }

  if (kind === 'play_hop') {
    const hop = Math.max(0, Math.sin(ap * 1.45)) ** 2;
    const load = ease(0.32, 1, Math.cos(ap * 2.9 + 0.52));
    const sw = Math.sin(ap * 2.9);
    ACT.hipY = -0.085 * load + hop * 0.15;
    ACT.spFwd = 0.03 + 0.15 * load;
    ACT.chFwd = -0.03 + hop * 0.05;
    ACT.hdRoll = sw * 0.10;
    ACT.lArmFwd = 0.48 + sw * 0.18; ACT.lArmDrop = 0.24 + sw * 0.22; ACT.lArmIn = 0.10; ACT.lElbow = 0.68 + hop * 0.26;
    ACT.rArmFwd = 0.48 - sw * 0.18; ACT.rArmDrop = 0.24 - sw * 0.22; ACT.rArmIn = 0.10; ACT.rElbow = 0.68 + hop * 0.26;
    ACT.lLegFwd = 0.12 + hop * 0.18; ACT.rLegFwd = 0.12 - hop * 0.12;
    ACT.lKnee = 0.12 + load * 0.55 + hop * 0.28; ACT.rKnee = 0.12 + load * 0.55 + hop * 0.45;
    ACT.lFoot = hop * 0.32; ACT.rFoot = hop * 0.32;
    ACT.curlL = 0.14; ACT.curlR = 0.14;
    ACT.blendLegs = 0.85;
    return;
  }

  if (kind === 'guard_salute') {
    const scan = Math.sin(ap * 0.65);
    ACT.spFwd = -0.03;
    ACT.chFwd = -0.03;
    ACT.hdYaw = scan * 0.34;
    ACT.hdPitch = -0.02;
    ACT.rArmFwd = 0.88; ACT.rArmDrop = 0.38; ACT.rArmIn = 0.32; ACT.rElbow = 1.66; ACT.rHandZ = -0.10;
    ACT.lArmFwd = 0.28; ACT.lArmDrop = 1.18; ACT.lArmIn = 0.12; ACT.lElbow = 0.58;
    ACT.lLegOut = 0.085; ACT.rLegOut = 0.085;
    ACT.curlL = 0.68; ACT.curlR = 0.08;
    ACT.blendLegs = 0.45;
    return;
  }

  if (kind === 'chop') {
    const u = ((ap / TAU) % 1 + 1) % 1;
    let sw = 0;
    if (u < 0.55) {
      sw = -smoothstep(0, 0.55, u);
    } else if (u < 0.72) {
      const k = (u - 0.55) / 0.17;
      sw = -1 + 2.0 * k * k;
    } else {
      const k = (u - 0.72) / 0.28;
      sw = 1.0 * (1 - k * 0.88);
    }
    ACT.hipY = -0.06 - Math.max(0, sw) * 0.06;
    ACT.spFwd = 0.10 + sw * 0.20;
    ACT.chFwd = 0.08 + sw * 0.16;
    ACT.chYaw = -0.26 + sw * 0.44;
    ACT.rArmFwd = 1.10 - sw * 0.78; ACT.rArmDrop = 0.22 + sw * 0.66; ACT.rArmIn = 0.28; ACT.rElbow = 0.74 - sw * 0.28;
    ACT.lArmFwd = 1.00 - sw * 0.72; ACT.lArmDrop = 0.38 + sw * 0.60; ACT.lArmIn = 0.36; ACT.lElbow = 0.86 - sw * 0.25;
    ACT.lLegFwd = 0.14; ACT.rLegFwd = -0.14;
    ACT.lKnee = 0.18 + Math.max(0, sw) * 0.22; ACT.rKnee = 0.18 + Math.max(0, sw) * 0.22;
    ACT.curlL = 0.92; ACT.curlR = 0.94;
    ACT.blendLegs = 0.65;
    return;
  }

  if (kind === 'fish') {
    const sw = Math.sin(ap * 0.85);
    const tug = Math.pow(Math.max(0, Math.sin(ap * 1.15)), 5);
    ACT.spFwd = 0.06 - tug * 0.12;
    ACT.chFwd = 0.05 - tug * 0.10 + sw * 0.03;
    ACT.hdPitch = 0.08 - tug * 0.08;
    ACT.rArmFwd = 0.66 + tug * 0.34 + sw * 0.06; ACT.rArmDrop = 1.06 - tug * 0.28; ACT.rArmIn = 0.22; ACT.rElbow = 0.88 + tug * 0.22;
    ACT.lArmFwd = 0.58 + tug * 0.28 + sw * 0.05; ACT.lArmDrop = 1.10 - tug * 0.22; ACT.lArmIn = 0.28; ACT.lElbow = 0.94 + tug * 0.18;
    ACT.curlL = 0.82; ACT.curlR = 0.86;
    return;
  }

  if (kind === 'katana_ready') {
    const br = Math.sin(ap * 1.2);
    ACT.hipY = -0.06;
    ACT.hipYaw = 0.22;
    ACT.spFwd = 0.08;
    ACT.chFwd = 0.06;
    ACT.chYaw = -0.18;
    ACT.hdYaw = 0.12;
    ACT.rArmFwd = 0.44 + br * 0.04; ACT.rArmDrop = 1.02; ACT.rArmIn = 0.24; ACT.rElbow = 0.94; ACT.rHandZ = -0.18;
    ACT.lArmFwd = 0.38 - br * 0.03; ACT.lArmDrop = 1.08; ACT.lArmIn = 0.34; ACT.lElbow = 1.04;
    ACT.lLegFwd = 0.24; ACT.rLegFwd = -0.22;
    ACT.lKnee = 0.26; ACT.rKnee = 0.22;
    ACT.curlL = 0.84; ACT.curlR = 0.96;
    ACT.blendLegs = 0.72;
    return;
  }

  // Fallback gentle attentive gesture
  ACT.spFwd = 0.04;
  ACT.chFwd = 0.03 + s1 * 0.02;
  ACT.rArmFwd = 0.40 + c1 * 0.08; ACT.rArmDrop = 1.10; ACT.rArmIn = 0.16; ACT.rElbow = 0.82;
  ACT.lArmFwd = 0.22; ACT.lArmDrop = 1.18; ACT.lArmIn = 0.10; ACT.lElbow = 0.56;
}

import { ease } from './human_motion.js';

const COMPANION_JOINTS = [
  'hipY', 'hipFwd', 'hipYaw', 'spFwd', 'chFwd', 'chYaw', 'hdPitch', 'hdYaw',
  'rArmFwd', 'lArmFwd', 'rArmDrop', 'lArmDrop', 'rElbow', 'lElbow',
  'rLegFwd', 'lLegFwd', 'rKnee', 'lKnee', 'rFoot', 'lFoot'
];

export function createNPCVRMManager(ctx = {}) {
  const { THREE, GLTFLoader } = ctx;
  let vm = null;
  let loader = null;
  const all = new Set();

  async function ensureLoader() {
    if (!vm) vm = ctx.importVRM ? await ctx.importVRM() : await import('@pixiv/three-vrm');
    if (!loader) {
      loader = new GLTFLoader();
      if (typeof loader.register === 'function' && vm && vm.VRMLoaderPlugin) {
        loader.register((p) => new vm.VRMLoaderPlugin(p));
      }
    }
  }

  async function fileExists(url) {
    // In headless Node tests without a browser origin, skip HEAD pre-check on relative paths so mock loaders work cleanly.
    if (typeof fetch !== 'function') return true;
    if (typeof window === 'undefined' && !/^https?:\/\//i.test(String(url))) return true;
    try {
      const r = await fetch(url, { method: 'HEAD' });
      return r.ok;
    } catch (e) {
      return false;
    }
  }

  // Starts loading in the background; never throws.
  async function attach(npc, url, parent, heightM = 1.68) {
    if (!url || !npc || npc.vrmState || !THREE || !GLTFLoader) return;
    npc.vrmState = { loading: true };
    try {
      if (!(await fileExists(url))) throw new Error('file not found');
      await ensureLoader();
      const gltf = await loader.loadAsync(url);
      const vrm = gltf && gltf.userData ? gltf.userData.vrm : null;
      if (!vrm) throw new Error('not a VRM');
      const vu = vm && vm.VRMUtils;
      if (vu && typeof vu.removeUnnecessaryVertices === 'function') vu.removeUnnecessaryVertices(gltf.scene);
      if (vu && typeof vu.combineSkeletons === 'function') vu.combineSkeletons(gltf.scene);
      const isV0 = !!(vrm.meta && vrm.meta.metaVersion === '0');
      if (isV0 && vu && typeof vu.rotateVRM0 === 'function') vu.rotateVRM0(vrm);

      if (vrm.scene && typeof vrm.scene.traverse === 'function') {
        vrm.scene.traverse((o) => {
          if (!o.isMesh) return;
          o.castShadow = false; // shadows are the main per-NPC draw-call cost
          o.receiveShadow = false;
          o.frustumCulled = false; // skinned bounds are unreliable; distance guard hides it instead
          const mats = Array.isArray(o.material) ? o.material : [o.material];
          mats.forEach((m) => {
            if (m && m.isMToonMaterial && typeof ctx.calibrate === 'function') {
              try { ctx.calibrate(m, classify(m.name)); } catch (e) { /* keep original look */ }
            }
          });
        });
      }

      if (typeof THREE.Box3 === 'function' && vrm.scene) {
        const box = new THREE.Box3().setFromObject(vrm.scene);
        const span = box.max.y - box.min.y;
        if (Number.isFinite(span) && span > 0.1) {
          const sc = heightM / Math.max(0.5, span);
          vrm.scene.scale.setScalar(sc);
          vrm.scene.updateMatrixWorld(true);
          const minY = new THREE.Box3().setFromObject(vrm.scene).min.y;
          if (Number.isFinite(minY)) vrm.scene.position.y = -minY;
        }
      }

      const wrap = new THREE.Group();
      wrap.name = 'npc_vrm_' + (npc.id || '');
      wrap.visible = false;
      wrap.add(vrm.scene);

      const h = vrm.humanoid;
      const bone = (nm) => (h && typeof h.getNormalizedBoneNode === 'function' ? h.getNormalizedBoneNode(nm) || null : null);

      const hips = bone('hips');
      const spine = bone('spine');
      const chest = bone('chest');
      const upperChest = bone('upperChest');
      const neck = bone('neck');
      const head = bone('head');
      const lSh = bone('leftShoulder');
      const rSh = bone('rightShoulder');
      const lUA = bone('leftUpperArm');
      const rUA = bone('rightUpperArm');
      const lLA = bone('leftLowerArm');
      const rLA = bone('rightLowerArm');
      const lHand = bone('leftHand');
      const rHand = bone('rightHand');
      const lUL = bone('leftUpperLeg');
      const rUL = bone('rightUpperLeg');
      const lLL = bone('leftLowerLeg');
      const rLL = bone('rightLowerLeg');
      const lFoot = bone('leftFoot');
      const rFoot = bone('rightFoot');
      const lToes = bone('leftToes');

      const lFingersProx = collectFingerNodes(h, L_FINGER_PROX_NAMES);
      const lFingersInt  = collectFingerNodes(h, L_FINGER_INT_NAMES);
      const rFingersProx = collectFingerNodes(h, R_FINGER_PROX_NAMES);
      const rFingersInt  = collectFingerNodes(h, R_FINGER_INT_NAMES);

      // One-time anatomical axis sign auto-detection in identity wrap space (works for ALL VRM 0.x and VRM 1.0 rigs!)
      let armSign = isV0 ? 1 : -1;
      let legFwdSign = isV0 ? 1 : -1;
      let kneeBendSign = -legFwdSign;
      let elbowBendSign = -1;
      let torsoFwdSign = -legFwdSign;

      try {
        const p0 = new THREE.Vector3();
        const p1 = new THREE.Vector3();
        wrap.updateMatrixWorld(true);

        // 1. Detect armSign: which rotation.z sign lowers leftUpperArm (hand drops in -Y)
        const armTip = lHand || lLA;
        if (lUA && armTip) {
          const z0 = lUA.rotation.z;
          armTip.getWorldPosition(p0);
          lUA.rotation.z = z0 + 0.6;
          wrap.updateMatrixWorld(true);
          armTip.getWorldPosition(p1);
          lUA.rotation.z = z0;
          wrap.updateMatrixWorld(true);
          if (Math.abs(p1.y - p0.y) > 1e-4) armSign = p1.y < p0.y ? 1 : -1;
        }

        // 2. Detect legFwdSign: which rotation.x sign swings leftUpperLeg forward (+Z)
        const legTip = lFoot || lLL;
        if (lUL && legTip) {
          const x0 = lUL.rotation.x;
          legTip.getWorldPosition(p0);
          lUL.rotation.x = x0 + 0.5;
          wrap.updateMatrixWorld(true);
          legTip.getWorldPosition(p1);
          lUL.rotation.x = x0;
          wrap.updateMatrixWorld(true);
          if (Math.abs(p1.z - p0.z) > 1e-4) {
            legFwdSign = p1.z > p0.z ? 1 : -1;
            kneeBendSign = -legFwdSign;
            torsoFwdSign = -legFwdSign;
          }
        }

        // 3. Detect kneeBendSign: which rotation.x sign bends leftLowerLeg backward (-Z)
        const kneeTip = lFoot || lToes;
        if (lLL && kneeTip) {
          const x0 = lLL.rotation.x;
          kneeTip.getWorldPosition(p0);
          lLL.rotation.x = x0 + 0.5;
          wrap.updateMatrixWorld(true);
          kneeTip.getWorldPosition(p1);
          lLL.rotation.x = x0;
          wrap.updateMatrixWorld(true);
          if (Math.abs(p1.z - p0.z) > 1e-4) kneeBendSign = p1.z < p0.z ? 1 : -1;
        }

        // 4. Detect elbowBendSign: which rotation.y sign bends leftLowerArm forward (+Z)
        if (lLA && lHand) {
          const y0 = lLA.rotation.y;
          lHand.getWorldPosition(p0);
          lLA.rotation.y = y0 + 0.5;
          wrap.updateMatrixWorld(true);
          lHand.getWorldPosition(p1);
          lLA.rotation.y = y0;
          wrap.updateMatrixWorld(true);
          if (Math.abs(p1.z - p0.z) > 1e-4) elbowBendSign = p1.z > p0.z ? 1 : -1;
        }

        // 5. Detect torsoFwdSign: which spine/chest rotation.x sign leans upper body forward (+Z)
        const torsoBone = spine || chest || upperChest;
        const torsoTip = head || neck;
        if (torsoBone && torsoTip) {
          const x0 = torsoBone.rotation.x;
          torsoTip.getWorldPosition(p0);
          torsoBone.rotation.x = x0 + 0.35;
          wrap.updateMatrixWorld(true);
          torsoTip.getWorldPosition(p1);
          torsoBone.rotation.x = x0;
          wrap.updateMatrixWorld(true);
          if (Math.abs(p1.z - p0.z) > 1e-4) torsoFwdSign = p1.z > p0.z ? 1 : -1;
        }
      } catch (e) { /* keep version-based fallbacks */ }

      if (ctx.prepareModel) await ctx.prepareModel(wrap);
      if (parent) parent.add(wrap);

      const seed = finite(npc.idlePh, 0);
      npc.vrmState = {
        isV0, armSign, legFwdSign, kneeBendSign, elbowBendSign, torsoFwdSign,
        ok: true, vrm, wrap,
        hips, spine, chest, upperChest, neck, head,
        lSh, rSh,
        lUA, rUA, lLA, rLA, lHand, rHand,
        lUL, rUL, lLL, rLL, lFoot, rFoot,
        lFingersProx, lFingersInt, rFingersProx, rFingersInt,
        hipsY0: hips && hips.position && Number.isFinite(hips.position.y) ? hips.position.y : null,
        poseInit: false,
        wWalk: 0, wRun: 0, wDash: 0, wAction: 0, wWave: 0, wAtk: 0,
        walkPh: finite(npc.walkPh, 0),
        actionPh: finite(npc.actionPh, seed),
        lastNpcActionPh: finite(npc.actionPh, NaN),
        sameActionPhFrames: 0,
        atkPh: 0,
        lastNpcAtkPh: NaN,
        blinkT: 3.5 + ((Math.sin(seed * 3.7) * 0.5 + 0.5) * 2.0),
        blinkP: 0,
        exprJoy: 0,
        exprFocus: 0,
        accum: 0
      };
      all.add(npc);
    } catch (e) {
      npc.vrmState = { failed: true };
      if (typeof console !== 'undefined') {
        console.info('[npc_vrm] ' + (npc.id || '?') + ' uses procedural mesh:', e && e.message ? e.message : e);
      }
    }
  }

  // Call each frame after the procedural animator. Returns true while the VRM is shown.
  function update(npc, dt, t, distSq, procRoot) {
    const s = npc && npc.vrmState;
    if (!s || !s.ok) return false;

    const d2 = finite(distSq, 0);
    const show = d2 <= SHOW_DIST_SQ;
    if (s.wrap.visible !== show) s.wrap.visible = show;
    if (procRoot) procRoot.visible = !show; // never draw both versions
    if (!show) {
      s.accum = 0;
      return false;
    }

    if (npc.pos && s.wrap.position) {
      s.wrap.position.set(finite(npc.pos.x, 0), finite(npc.pos.y, 0), finite(npc.pos.z, 0));
    }
    s.wrap.rotation.y = finite(npc.rotY, 0);

    const distant = d2 > ANIM_DIST_SQ;
    if (distant && !(npc.speed > 0.01 || npc.walkW > 0.01 || npc.runW > 0.01 || npc.dashW > 0.01)) {
      s.accum = 0;
      return true;
    }

    const rawDt = finite(dt, 1 / 60);
    const safeDt = clamp(rawDt, 0, 0.05);
    const stepDt = clamp(rawDt, 0, MAX_VRM_DT);
    const time = finite(t, 0);
    const idlePh = finite(npc.idlePh, 0);
    const spd = Math.max(0, finite(npc.speed, 0));
    const gaitMode = typeof npc.gaitMode === 'string' ? npc.gaitMode : '';

    // 1. Read shared motion contract gracefully (with full standalone fallbacks)
    const hasMotionWeights =
      typeof npc.walkW === 'number' || typeof npc.runW === 'number' || typeof npc.dashW === 'number';

    let tgtWalk = 0;
    let tgtRun = 0;
    let tgtDash = 0;
    if (hasMotionWeights) {
      tgtWalk = clamp(finite(npc.walkW, 0), 0, 1);
      tgtRun = clamp(finite(npc.runW, 0), 0, 1);
      tgtDash = clamp(finite(npc.dashW, 0), 0, 1);
    } else {
      tgtDash = (gaitMode === 'dash' || finite(npc.dashT, 0) > 0) ? 1 : 0;
      if (gaitMode === 'run') {
        tgtRun = 1 - tgtDash;
      } else if (gaitMode === 'walk') {
        tgtWalk = 1 - tgtDash;
      } else {
        tgtWalk = smoothstep(0.08, 0.95, spd) * smoothstep(4.2, 2.3, spd) * (1 - tgtDash);
        tgtRun = smoothstep(2.1, 4.3, spd) * (1 - tgtDash);
      }
    }

    const tgtAction = typeof npc.actionW === 'number'
      ? clamp(finite(npc.actionW, 0), 0, 1)
      : (gaitMode === 'action' ? 1 : 0);
    const tgtWave = clamp(finite(npc.waveW, 0), 0, 1);
    const tgtAtk = typeof npc.atkW === 'number'
      ? clamp(finite(npc.atkW, 0), 0, 1)
      : ((finite(npc.atkT, 0) > 0 || gaitMode === 'combat') ? 1 : 0);

    // Smooth blend weights via critically-damped exponential approach (1 - exp(-k * dt))
    const snap = !s.poseInit;
    const waSlow = snap ? 1 : expAlpha(11, safeDt);
    const waFast = snap ? 1 : expAlpha(15, safeDt);
    s.wWalk += (tgtWalk - s.wWalk) * waSlow;
    s.wRun += (tgtRun - s.wRun) * waFast;
    s.wDash += (tgtDash - s.wDash) * waFast;
    s.wAction += (tgtAction - s.wAction) * waSlow;
    s.wWave += (tgtWave - s.wWave) * waSlow;
    s.wAtk += (tgtAtk - s.wAtk) * waFast;

    const wWalk = clamp(s.wWalk, 0, 1);
    const wRun = clamp(s.wRun, 0, 1);
    const wDash = clamp(s.wDash, 0, 1);
    const wAction = clamp(s.wAction, 0, 1);
    const wWave = clamp(s.wWave, 0, 1);
    const wAtk = clamp(s.wAtk, 0, 1);

    // Normalize ground locomotion blend weights cleanly
    const locSum = wWalk + wRun + wDash;
    const locScale = locSum > 1 ? 1 / locSum : 1;
    const nwWalk = wWalk * locScale;
    const nwRun = wRun * locScale;
    const nwDash = wDash * locScale;
    const nwIdle = clamp(1 - (nwWalk + nwRun + nwDash), 0, 1);

    // 2. Advance / synchronize stride, action & attack phases safely
    if (typeof npc.walkPh === 'number' && Number.isFinite(npc.walkPh)) {
      s.walkPh = npc.walkPh;
    } else if (nwWalk + nwRun > 0.04) {
      s.walkPh += safeDt * (4.6 + Math.max(spd, nwWalk * 1.8 + nwRun * 5.2) * 1.45);
    }

    if (typeof npc.actionPh === 'number' && Number.isFinite(npc.actionPh)) {
      if (!Number.isFinite(s.lastNpcActionPh) || Math.abs(npc.actionPh - s.lastNpcActionPh) > 1e-6) {
        s.actionPh = npc.actionPh;
        s.lastNpcActionPh = npc.actionPh;
        s.sameActionPhFrames = 0;
      } else {
        s.sameActionPhFrames++;
        if (wAction > 0.04 && s.sameActionPhFrames > 1) {
          s.actionPh += safeDt * 2.6;
        }
      }
    } else {
      s.actionPh += safeDt * 2.6;
    }

    if (typeof npc.atkPh === 'number' && Number.isFinite(npc.atkPh)) {
      if (!Number.isFinite(s.lastNpcAtkPh) || Math.abs(npc.atkPh - s.lastNpcAtkPh) > 1e-6) {
        s.atkPh = clamp(npc.atkPh, 0, 1);
        s.lastNpcAtkPh = npc.atkPh;
      } else if (wAtk > 0.04) {
        s.atkPh = (s.atkPh + safeDt * 1.9) % 1;
      }
    } else if (finite(npc.atkT, 0) > 0 && finite(npc.atkDur, 0) > 0.01) {
      s.atkPh = clamp(1 - npc.atkT / npc.atkDur, 0, 1);
    } else if (wAtk > 0.04) {
      s.atkPh = (s.atkPh + safeDt * 1.9) % 1;
    }

    const turnLean = clamp(finite(npc.turnLean, 0), -0.45, 0.45);
    const actionKind = (typeof npc.actionKind === 'string' && npc.actionKind)
      ? npc.actionKind
      : (DEFAULT_ACTION_BY_ID[npc.id] || '');
    const isBlade = npc.id === 'haku' || actionKind === 'katana_ready';

    const br = Math.sin(time * 2.15 + idlePh);
    const shift = Math.sin(time * 0.72 + idlePh);
    const sw = Math.sin(s.walkPh);
    const cw = Math.cos(s.walkPh);
    const lSwing = ease(-0.22, 1, cw - 0.26 * sw);
    const rSwing = ease(-0.22, 1, -cw + 0.26 * sw);

    // 3. Layer 1-4 Blended Locomotion: Idle + Walk + Run/Sprint + Dash/Wind-Glide
    // --- Idle base ---
    let hipY = br * 0.008 * nwIdle;
    let hipFwd = 0;
    let hipYaw = shift * 0.035 * nwIdle;
    let hipRoll = shift * 0.022 * nwIdle;
    let spFwd = 0.015 * nwIdle;
    let spYaw = 0;
    let spRoll = -shift * 0.015 * nwIdle;
    let chFwd = br * 0.028 * nwIdle;
    let chYaw = -shift * 0.04 * nwIdle;
    let chRoll = 0;
    let hdPitch = 0;
    let hdYaw = 0;
    let hdRoll = (shift * 0.025 + Math.sin(time * 0.55 + idlePh * 1.7) * 0.018) * nwIdle;
    let lShDrop = 0.045 * nwIdle;
    let rShDrop = 0.045 * nwIdle;

    let lArmFwd = (0.04 + br * 0.02) * nwIdle;
    let rArmFwd = (0.04 - br * 0.02) * nwIdle;
    let lArmIn = 0.05 * nwIdle;
    let rArmIn = 0.05 * nwIdle;
    let lArmDrop = 1.26 * nwIdle;
    let rArmDrop = 1.26 * nwIdle;
    let lElbow = (0.22 + br * 0.022) * nwIdle;
    let rElbow = (0.22 - br * 0.022) * nwIdle;
    let lElbowX = 0;
    let rElbowX = 0;
    let lHandY = 0;
    let rHandY = 0;
    let lHandZ = 0;
    let rHandZ = 0;

    let lLegFwd = 0;
    let rLegFwd = 0;
    let lLegOut = 0.045 * nwIdle;
    let rLegOut = 0.045 * nwIdle;
    let lKnee = 0.04 * nwIdle;
    let rKnee = 0.04 * nwIdle;
    let lFoot = 0;
    let rFoot = 0;
    let curlL = 0.16 * nwIdle;
    let curlR = 0.16 * nwIdle;

    // --- Walk contribution (graceful heel-to-toe anime stroll) ---
    if (nwWalk > 0.0005) {
      const wLKnee = 0.06 + lSwing * 0.62;
      const wRKnee = 0.06 + rSwing * 0.62;
      hipY += (-sw * sw * 0.026 + 0.008) * nwWalk;
      hipFwd += 0.02 * nwWalk;
      hipYaw += sw * 0.11 * nwWalk;
      hipRoll += (-sw * 0.045 + turnLean * 0.24) * nwWalk;
      spFwd += 0.055 * nwWalk;
      spYaw += -sw * 0.06 * nwWalk;
      spRoll += (sw * 0.03 + turnLean * 0.28) * nwWalk;
      chFwd += (0.045 + br * 0.012) * nwWalk;
      chYaw += -sw * 0.13 * nwWalk;
      chRoll += turnLean * 0.18 * nwWalk;
      hdPitch += -0.04 * nwWalk;
      hdRoll += -turnLean * 0.20 * nwWalk;
      lShDrop += (0.04 - sw * 0.02) * nwWalk;
      rShDrop += (0.04 + sw * 0.02) * nwWalk;

      lArmFwd += (-sw * 0.42) * nwWalk;
      rArmFwd += (sw * 0.42) * nwWalk;
      lArmIn += (0.07 + Math.max(0, -sw) * 0.06) * nwWalk;
      rArmIn += (0.07 + Math.max(0, sw) * 0.06) * nwWalk;
      lArmDrop += 1.24 * nwWalk;
      rArmDrop += 1.24 * nwWalk;
      lElbow += (0.31 + Math.max(0, -sw) * 0.20) * nwWalk;
      rElbow += (0.31 + Math.max(0, sw) * 0.20) * nwWalk;

      lLegFwd += (sw * 0.48) * nwWalk;
      rLegFwd += (-sw * 0.48) * nwWalk;
      lLegOut += 0.03 * nwWalk;
      rLegOut += 0.03 * nwWalk;
      lKnee += wLKnee * nwWalk;
      rKnee += wRKnee * nwWalk;
      lFoot += (-sw * 0.22 + Math.max(0, -cw) * 0.10) * nwWalk;
      rFoot += (sw * 0.22 + Math.max(0, cw) * 0.10) * nwWalk;
      curlL += 0.22 * nwWalk;
      curlR += 0.22 * nwWalk;
    }

    // --- Run / Sprint contribution (dynamic anime athletic sprint with ~85 deg pumping elbows) ---
    if (nwRun > 0.0005) {
      const rLKnee = 0.14 + lSwing * 1.15;
      const rRKnee = 0.14 + rSwing * 1.15;
      hipY += (-0.055 - sw * sw * 0.048) * nwRun;
      hipFwd += 0.06 * nwRun;
      hipYaw += sw * 0.18 * nwRun;
      hipRoll += (-sw * 0.065 + turnLean * 0.48) * nwRun;
      spFwd += 0.14 * nwRun;
      spYaw += -sw * 0.11 * nwRun;
      spRoll += turnLean * 0.55 * nwRun;
      chFwd += 0.12 * nwRun;
      chYaw += -sw * 0.24 * nwRun;
      chRoll += turnLean * 0.38 * nwRun;
      hdPitch += -0.14 * nwRun;
      hdRoll += -turnLean * 0.35 * nwRun;
      lShDrop += (0.02 - sw * 0.055) * nwRun;
      rShDrop += (0.02 + sw * 0.055) * nwRun;

      lArmFwd += (-sw * 0.84) * nwRun;
      rArmFwd += (sw * 0.84) * nwRun;
      lArmIn += (0.12 + Math.max(0, -sw) * 0.16) * nwRun;
      rArmIn += (0.12 + Math.max(0, sw) * 0.16) * nwRun;
      lArmDrop += 1.14 * nwRun;
      rArmDrop += 1.14 * nwRun;
      lElbow += (1.26 + Math.max(0, -sw) * 0.24) * nwRun;
      rElbow += (1.26 + Math.max(0, sw) * 0.24) * nwRun;

      lLegFwd += (sw * 0.88 + 0.08) * nwRun;
      rLegFwd += (-sw * 0.88 + 0.08) * nwRun;
      lLegOut += 0.025 * nwRun;
      rLegOut += 0.025 * nwRun;
      lKnee += rLKnee * nwRun;
      rKnee += rRKnee * nwRun;
      lFoot += (-sw * 0.32 + Math.max(0, -sw) * 0.24) * nwRun;
      rFoot += (sw * 0.32 + Math.max(0, sw) * 0.24) * nwRun;
      curlL += 0.66 * nwRun;
      curlR += 0.66 * nwRun;
    }

    // --- Dash / Wind-Glide contribution (low aero crouch + bold forward lean + swept arms) ---
    if (nwDash > 0.0005) {
      const flutter = Math.sin(time * 14 + idlePh) * 0.012;
      hipY += (-0.13 + flutter) * nwDash;
      hipFwd += 0.14 * nwDash;
      hipYaw += 0.16 * nwDash;
      hipRoll += turnLean * 0.65 * nwDash;
      spFwd += 0.24 * nwDash;
      spYaw += -0.08 * nwDash;
      spRoll += turnLean * 0.55 * nwDash;
      chFwd += 0.22 * nwDash;
      chYaw += -0.16 * nwDash;
      chRoll += turnLean * 0.40 * nwDash;
      hdPitch += -0.34 * nwDash;
      hdRoll += -turnLean * 0.42 * nwDash;
      lShDrop += 0.01 * nwDash;
      rShDrop += 0.01 * nwDash;

      lArmFwd += -0.68 * nwDash;
      lArmIn += -0.16 * nwDash;
      lArmDrop += 0.96 * nwDash;
      lElbow += 0.42 * nwDash;

      if (isBlade) {
        rArmFwd += -0.82 * nwDash;
        rArmIn += -0.22 * nwDash;
        rArmDrop += 0.92 * nwDash;
        rElbow += 0.34 * nwDash;
        rHandZ += -0.18 * nwDash;
        curlR += 0.94 * nwDash;
      } else {
        rArmFwd += -0.68 * nwDash;
        rArmIn += -0.16 * nwDash;
        rArmDrop += 0.96 * nwDash;
        rElbow += 0.42 * nwDash;
        curlR += 0.58 * nwDash;
      }
      curlL += 0.58 * nwDash;

      lLegFwd += 0.62 * nwDash;
      rLegFwd += -0.58 * nwDash;
      lLegOut += 0.05 * nwDash;
      rLegOut += 0.05 * nwDash;
      lKnee += 0.72 * nwDash;
      rKnee += 0.38 * nwDash;
      lFoot += -0.15 * nwDash;
      rFoot += 0.42 * nwDash;
    }

    // 4. Layer 5: Role Actions (all 11 village & companion roles!)
    const effActionW = wAction * (1 - nwDash * 0.85) * (1 - wAtk * 0.9);
    if (effActionW > 0.005) {
      computeRoleAction(actionKind, s.actionPh);
      const aW = effActionW;
      const legW = aW * ACT.blendLegs * (1 - clamp(nwWalk + nwRun, 0, 1) * 0.75);

      hipY = lerp(hipY, ACT.hipY, aW * (ACT.hipY !== 0 ? 0.9 : 0.35));
      hipYaw = lerp(hipYaw, ACT.hipYaw, aW * 0.75);
      spFwd = lerp(spFwd, ACT.spFwd, aW);
      chFwd = lerp(chFwd, ACT.chFwd, aW);
      chYaw = lerp(chYaw, ACT.chYaw, aW);
      hdPitch = lerp(hdPitch, ACT.hdPitch, aW * 0.85);
      hdYaw = lerp(hdYaw, ACT.hdYaw, aW * 0.65);
      hdRoll = lerp(hdRoll, ACT.hdRoll, aW * 0.85);

      lArmFwd = lerp(lArmFwd, ACT.lArmFwd, aW);
      lArmIn = lerp(lArmIn, ACT.lArmIn, aW);
      lArmDrop = lerp(lArmDrop, ACT.lArmDrop, aW);
      lElbow = lerp(lElbow, ACT.lElbow, aW);
      lHandY = lerp(lHandY, ACT.lHandY, aW);
      lHandZ = lerp(lHandZ, ACT.lHandZ, aW);

      rArmFwd = lerp(rArmFwd, ACT.rArmFwd, aW);
      rArmIn = lerp(rArmIn, ACT.rArmIn, aW);
      rArmDrop = lerp(rArmDrop, ACT.rArmDrop, aW);
      rElbow = lerp(rElbow, ACT.rElbow, aW);
      rHandY = lerp(rHandY, ACT.rHandY, aW);
      rHandZ = lerp(rHandZ, ACT.rHandZ, aW);

      curlL = lerp(curlL, ACT.curlL, aW);
      curlR = lerp(curlR, ACT.curlR, aW);

      if (legW > 0.005) {
        lLegFwd = lerp(lLegFwd, ACT.lLegFwd, legW);
        rLegFwd = lerp(rLegFwd, ACT.rLegFwd, legW);
        lLegOut = lerp(lLegOut, ACT.lLegOut, legW);
        rLegOut = lerp(rLegOut, ACT.rLegOut, legW);
        lKnee = lerp(lKnee, ACT.lKnee, legW);
        rKnee = lerp(rKnee, ACT.rKnee, legW);
        lFoot = lerp(lFoot, ACT.lFoot, legW);
        rFoot = lerp(rFoot, ACT.rFoot, legW);
      }
    }

    // 5. Layer 6: Combat Katana Slash Overlay (Haku 3-stage diagonal slash arc!)
    if (wAtk > 0.005) {
      const w = swingCurve(s.atkPh);
      const combo = Math.abs(Math.floor(finite(npc.combo, 0))) % 3;
      let aHipY = -0.08, aHipYaw = 0, aSpFwd = 0.14, aChFwd = 0.10, aChYaw = 0;
      let aRArmFwd = 0.92, aRArmDrop = 0.48, aRArmIn = 0, aRElbow = 0.62, aRHandZ = -0.22;
      let aLArmFwd = -0.28, aLArmDrop = 0.90, aLArmIn = -0.16, aLElbow = 0.68;

      if (combo === 0) {
        aHipYaw = -0.20 + w * 0.46;
        aSpFwd = 0.14 + Math.max(0, w) * 0.12;
        aChFwd = 0.12 + w * 0.12;
        aChYaw = 0.42 - w * 0.86;
        aRArmFwd = 0.92 + w * 0.34;
        aRArmDrop = 0.44 + w * 0.44;
        aRArmIn = -0.58 + w * 1.24;
        aRElbow = 0.62 - Math.abs(w) * 0.18;
        aRHandZ = -0.22 - w * 0.18;
      } else if (combo === 1) {
        aHipY = -0.07;
        aHipYaw = 0.22 - w * 0.46;
        aSpFwd = 0.10;
        aChFwd = 0.08 - w * 0.08;
        aChYaw = -0.44 + w * 0.88;
        aRArmFwd = 0.84 + w * 0.38;
        aRArmDrop = 0.86 - w * 0.56;
        aRArmIn = 0.62 - w * 1.20;
        aRElbow = 0.66 - Math.abs(w) * 0.16;
        aRHandZ = 0.16 - w * 0.22;
        aLArmFwd = -0.24; aLArmDrop = 0.92; aLElbow = 0.74;
      } else {
        aHipY = -0.10;
        aHipYaw = -0.16 + w * 0.36;
        aSpFwd = -0.08 + w * 0.34;
        aChFwd = -0.10 + w * 0.32;
        aChYaw = 0.30 - w * 0.62;
        aRArmFwd = 1.28 - w * 0.72;
        aRArmDrop = -0.35 + w * 1.18;
        aRArmIn = 0.24 - w * 0.36;
        aRElbow = 0.58 - Math.max(0, w) * 0.20;
        aRHandZ = -0.26;
        aLArmFwd = -0.22; aLArmDrop = 0.90; aLElbow = 0.64;
      }

      hipY = lerp(hipY, aHipY, wAtk * 0.85);
      hipYaw = lerp(hipYaw, aHipYaw, wAtk);
      spFwd = lerp(spFwd, aSpFwd, wAtk);
      chFwd = lerp(chFwd, aChFwd, wAtk);
      chYaw = lerp(chYaw, aChYaw, wAtk);
      rArmFwd = lerp(rArmFwd, aRArmFwd, wAtk);
      rArmDrop = lerp(rArmDrop, aRArmDrop, wAtk);
      rArmIn = lerp(rArmIn, aRArmIn, wAtk);
      rElbow = lerp(rElbow, aRElbow, wAtk);
      rHandZ = lerp(rHandZ, aRHandZ, wAtk);
      lArmFwd = lerp(lArmFwd, aLArmFwd, wAtk);
      lArmDrop = lerp(lArmDrop, aLArmDrop, wAtk);
      lArmIn = lerp(lArmIn, aLArmIn, wAtk);
      lElbow = lerp(lElbow, aLElbow, wAtk);
      curlL = lerp(curlL, 0.82, wAtk);
      curlR = lerp(curlR, 0.98, wAtk);

      const stanceLegW = wAtk * (1 - clamp(nwWalk + nwRun, 0, 1) * 0.7);
      if (stanceLegW > 0.01) {
        lLegFwd = lerp(lLegFwd, 0.28, stanceLegW);
        rLegFwd = lerp(rLegFwd, -0.24, stanceLegW);
        lKnee = lerp(lKnee, 0.30, stanceLegW);
        rKnee = lerp(rKnee, 0.24, stanceLegW);
      }
    }

    // 6. Layer 7: Friendly Greeting Wave Overlay (right hand raise + wrist wave + warm bow)
    const effWaveW = wWave * (1 - wAtk * 0.95) * (1 - nwDash * 0.85);
    if (effWaveW > 0.005) {
      const wv = Math.sin(time * 7.2 + idlePh);
      rArmFwd = lerp(rArmFwd, 0.58, effWaveW);
      rArmDrop = lerp(rArmDrop, -0.36 + wv * 0.14, effWaveW);
      rArmIn = lerp(rArmIn, 0.14, effWaveW);
      rElbow = lerp(rElbow, 1.05 - wv * 0.22, effWaveW);
      rHandZ = lerp(rHandZ, -0.28 * wv, effWaveW);
      rHandY = lerp(rHandY, 0.16 * wv, effWaveW);
      rShDrop = lerp(rShDrop, -0.08, effWaveW);
      hdRoll = lerp(hdRoll, 0.08 + wv * 0.035, effWaveW);
      spFwd = lerp(spFwd, spFwd + 0.055, effWaveW);
      curlR = lerp(curlR, 0.06, effWaveW);
    }

    // Combine explicit NPC look-at headYaw / headPitch
    const finalHdYaw = clamp(hdYaw + finite(npc.headYaw, 0), -0.95, 0.95);
    const finalHdPitch = clamp(hdPitch + finite(npc.headPitch, 0), -0.55, 0.55);
    const finalHdRoll = clamp(hdRoll, -0.35, 0.35);

    // Store in scratch POSE (strictly clamped knee/elbow anatomical bounds -> ZERO hyperextension!)
    POSE.hipY = clamp(hipY, -0.22, 0.20);
    POSE.hipFwd = hipFwd; POSE.hipYaw = hipYaw; POSE.hipRoll = hipRoll;
    POSE.spFwd = spFwd; POSE.spYaw = spYaw; POSE.spRoll = spRoll;
    POSE.chFwd = chFwd; POSE.chYaw = chYaw; POSE.chRoll = chRoll;
    POSE.hdPitch = finalHdPitch; POSE.hdYaw = finalHdYaw; POSE.hdRoll = finalHdRoll;
    POSE.lShDrop = lShDrop; POSE.rShDrop = rShDrop;
    POSE.lArmFwd = lArmFwd; POSE.lArmIn = lArmIn; POSE.lArmDrop = lArmDrop;
    POSE.lElbow = clamp(lElbow, 0.04, 2.15); POSE.lElbowX = lElbowX; POSE.lHandY = lHandY; POSE.lHandZ = lHandZ;
    POSE.rArmFwd = rArmFwd; POSE.rArmIn = rArmIn; POSE.rArmDrop = rArmDrop;
    POSE.rElbow = clamp(rElbow, 0.04, 2.15); POSE.rElbowX = rElbowX; POSE.rHandY = rHandY; POSE.rHandZ = rHandZ;
    POSE.lLegFwd = lLegFwd; POSE.lLegOut = lLegOut; POSE.lKnee = clamp(lKnee, 0.02, 2.15); POSE.lFoot = clamp(lFoot, -0.65, 0.75);
    POSE.rLegFwd = rLegFwd; POSE.rLegOut = rLegOut; POSE.rKnee = clamp(rKnee, 0.02, 2.15); POSE.rFoot = clamp(rFoot, -0.65, 0.75);
    POSE.curlL = clamp(curlL, 0, 1); POSE.curlR = clamp(curlR, 0, 1);

    const motion = npc.companionPose;
    if (motion?.weight > 0.001) {
      for (const key of COMPANION_JOINTS) POSE[key] = lerp(POSE[key], motion[key], motion.weight);
    }

    if (motion?.drinkW) POSE.curlL = lerp(POSE.curlL, 0.81, motion.drinkW);

    // 7. Apply Full Humanoid Articulation using Auto-Detected Rig Signs (ZERO inverted knees/elbows!)
    const as = s.armSign || 1;
    const ls = s.legFwdSign || 1;
    const ks = s.kneeBendSign || -ls;
    const es = s.elbowBendSign || -1;
    const ts = s.torsoFwdSign || -ls;

    // Adaptive smoothing rate k = 10..16
    const kBone = 10.5 + nwRun * 3.0 + nwDash * 5.0 + wAtk * 5.5 + effWaveW * 2.5;
    const aBone = snap ? 1 : expAlpha(clamp(kBone, 10, 16), safeDt);
    const aHead = snap ? 1 : expAlpha(12.5, safeDt);
    const aFinger = snap ? 1 : expAlpha(12, safeDt);

    if (s.hips) {
      if (s.hipsY0 === null && s.hips.position) {
        s.hipsY0 = finite(s.hips.position.y, 0);
      }
      if (s.hips.position && s.hipsY0 !== null) {
        const tgtY = s.hipsY0 + POSE.hipY;
        const curY = finite(s.hips.position.y, tgtY);
        s.hips.position.y = snap ? tgtY : curY + (tgtY - curY) * aBone;
      }
      dampBone(s.hips, ts * POSE.hipFwd, POSE.hipYaw, as * POSE.hipRoll, aBone, snap);
    }

    dampBone(s.spine, ts * POSE.spFwd, POSE.spYaw, as * POSE.spRoll, aBone, snap);

    if (s.chest && s.upperChest) {
      dampBone(s.chest, ts * POSE.chFwd * 0.55, POSE.chYaw * 0.55, as * POSE.chRoll * 0.55, aBone, snap);
      dampBone(s.upperChest, ts * POSE.chFwd * 0.45, POSE.chYaw * 0.45, as * POSE.chRoll * 0.45, aBone, snap);
    } else {
      dampBone(s.upperChest || s.chest, ts * POSE.chFwd, POSE.chYaw, as * POSE.chRoll, aBone, snap);
    }

    if (s.neck && s.head) {
      dampBone(s.neck, ts * POSE.hdPitch * 0.35, POSE.hdYaw * 0.35, as * POSE.hdRoll * 0.35, aHead, snap);
      dampBone(s.head, ts * POSE.hdPitch * 0.65, POSE.hdYaw * 0.65, as * POSE.hdRoll * 0.65, aHead, snap);
    } else {
      dampBone(s.head || s.neck, ts * POSE.hdPitch, POSE.hdYaw, as * POSE.hdRoll, aHead, snap);
    }

    dampBone(s.lSh, 0, 0, as * POSE.lShDrop, aBone, snap);
    dampBone(s.rSh, 0, 0, -as * POSE.rShDrop, aBone, snap);

    dampBone(s.lUA, ls * POSE.lArmFwd, -POSE.lArmIn, as * POSE.lArmDrop, aBone, snap);
    dampBone(s.rUA, ls * POSE.rArmFwd, POSE.rArmIn, -as * POSE.rArmDrop, aBone, snap);

    dampBone(s.lLA, ls * POSE.lElbowX, es * POSE.lElbow, 0, aBone, snap);
    dampBone(s.rLA, ls * POSE.rElbowX, -es * POSE.rElbow, 0, aBone, snap);

    dampBone(s.lHand, 0, POSE.lHandY, as * POSE.lHandZ, aBone, snap);
    dampBone(s.rHand, 0, POSE.rHandY, as * POSE.rHandZ, aBone, snap);

    dampBone(s.lUL, ls * POSE.lLegFwd, 0, -as * POSE.lLegOut, aBone, snap);
    dampBone(s.rUL, ls * POSE.rLegFwd, 0, as * POSE.rLegOut, aBone, snap);

    dampBone(s.lLL, ks * POSE.lKnee, 0, 0, aBone, snap);
    dampBone(s.rLL, ks * POSE.rKnee, 0, 0, aBone, snap);

    dampBone(s.lFoot, ks * POSE.lFoot, 0, 0, aBone, snap);
    dampBone(s.rFoot, ks * POSE.rFoot, 0, 0, aBone, snap);

    // Soft curved fingers in idle/walk -> sprinter/action fists in run/dash/combat
    poseFingerChain(s.lFingersProx, s.lFingersInt, POSE.curlL, as, aFinger, snap);
    poseFingerChain(s.rFingersProx, s.rFingersInt, POSE.curlR, -as, aFinger, snap);

    s.poseInit = true;

    // 8. Natural Facial Expressions (organic eye-blinking ~3.5-5.5s + warm smile + action focus)
    const em = s.vrm && s.vrm.expressionManager;
    if (em && typeof em.setValue === 'function') {
      if (safeDt > 0) {
        s.blinkT -= safeDt;
        if (s.blinkT <= 0) {
          s.blinkP = 1;
          const hRand = Math.sin(time * 12.9898 + idlePh * 78.233) * 43758.5453;
          const frac = hRand - Math.floor(hRand);
          s.blinkT = frac < 0.14 ? 0.24 : 3.5 + frac * 2.0;
        }
      }
      let blinkVal = 0;
      if (s.blinkP > 0) {
        if (safeDt > 0) s.blinkP = Math.max(0, s.blinkP - safeDt * 7.2);
        blinkVal = Math.sin(s.blinkP * Math.PI);
      }
      if (motion?.blink) blinkVal = Math.max(blinkVal, motion.blink);
      if (actionKind === 'pray' && effActionW > 0.15) {
        blinkVal = Math.max(blinkVal, effActionW * 0.36);
      }

      const cheerfulRole = (actionKind === 'play_hop' || actionKind === 'flower' || actionKind === 'tea') ? effActionW * 0.30 : 0;
      const intenseRole = (actionKind === 'forge' || actionKind === 'chop' || actionKind === 'katana_ready') ? effActionW * 0.32 : 0;
      const joyTarget = clamp(effWaveW * 0.45 + cheerfulRole, 0, 0.65);
      const focusTarget = clamp(wAtk * 0.68 + nwDash * 0.48 + nwRun * 0.22 + intenseRole, 0, 0.78);

      const aExpr = expAlpha(10, safeDt);
      s.exprJoy += (joyTarget - s.exprJoy) * aExpr;
      s.exprFocus += (focusTarget - s.exprFocus) * aExpr;

      setVrmExpr(em, EX_BLINK, blinkVal);
      setVrmExpr(em, EX_JOY, s.exprJoy);
      setVrmExpr(em, EX_ANGRY, s.exprFocus);
    }

    // 9. Spike-Protected SpringBone Update (never pass giant dt spikes to vrm.update!)
    if (distant) {
      s.vrm?.humanoid?.update?.();
    } else if (s.vrm && typeof s.vrm.update === 'function' && stepDt > 0) {
      s.vrm.update(stepDt);
    }
    return true;
  }

  function dispose() {
    all.forEach((npc) => {
      const s = npc.vrmState;
      if (s && s.ok) {
        if (s.wrap && s.wrap.parent) s.wrap.parent.remove(s.wrap);
        if (vm && vm.VRMUtils && typeof vm.VRMUtils.deepDispose === 'function') {
          vm.VRMUtils.deepDispose(s.vrm.scene);
        }
      }
      npc.vrmState = null;
    });
    all.clear();
  }

  return { attach, update, dispose };
}
