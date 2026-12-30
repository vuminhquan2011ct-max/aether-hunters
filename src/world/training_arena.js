// Endless Escalating Training Arena — Đấu Trường Huấn Luyện Thiên Võ
// Owns:
//  - Ordered roster, endless climbing and individual boss gates inside the colosseum
//  - Infinite Stage Escalation (Stage 1..∞, Prestige Vòng I, II, III...) + Lock-Target Continuous Respawn Mode
//  - Seamless GLB template caching, next-tier background preloading, Box3 grounding, SkinnedMesh deep cloning,
//    AnimationMixer support & multi-archetype procedural skeletal/body animation
//  - 4 Combat AI Archetypes (beast, caster, knight, dragon) with pooled telegraphs, orbs, breath cones & shockwaves
//  - Rolling 5-second DPS meter, peak DPS, kill streak, best stage, Immortal toggle (default ON)
//  - 3D Martial Colosseum at isolated pocket ARENA_POS = { x: 7600, y: 120, z: -2400 } (r = 44m, 0 DC when inactive!)
//  - Compact Overworld Portal Archway at PORTAL_POS = { x: 34, z: -48 } (5 DC <= 6 DC)
//  - Pure multiplication math/shaders (zero exponentiation), 0 NaN, 100% headless Node safe, clean dispose().

import { createTrainingArenaUI } from './training_arena_ui.js';
import { TRAINING_ROSTER } from './training_roster.js';

export { TRAINING_ROSTER };

export const ARENA_POS = Object.freeze({ x: 7600, y: 120, z: -2400 });
export const ARENA_RADIUS = 44;
export const PORTAL_POS = Object.freeze({ x: 34, z: -48 });

const PORTAL_INTERACT_RADIUS = 5.6;
const RETURN_OFFSET_Z = 34.0;
const PLAYER_SPAWN_OFFSET_Z = 22.0;
const ENEMY_SPAWN_OFFSET_Z = -12.0;
const RESPAWN_DELAY_SEC = 1.2;
const DPS_WINDOW_SEC = 5.0;

const ROSTER_LEN = TRAINING_ROSTER.length;
const BOSS_GATE_RADIUS = 5;
export const TRAINING_BOSS_GATES = Object.freeze(TRAINING_ROSTER
  .filter(spec => Number.isFinite(spec.gateAngle))
  .map(spec => {
    const angle = spec.gateAngle * Math.PI / 180;
    const radius = ARENA_RADIUS - 8;
    return Object.freeze({
      id: spec.id, name: spec.name, tier: spec.tier, aura: spec.aura,
      x: ARENA_POS.x + Math.sin(angle) * radius,
      y: ARENA_POS.y,
      z: ARENA_POS.z - Math.cos(angle) * radius,
    });
  }));

/* ===== PURE MULTIPLICATION MATH & GEOMETRY SANITIZERS ===== */

function clamp(v, lo, hi) {
  return v < lo ? lo : v > hi ? hi : v;
}

function lerp(a, b, t) {
  return a + (b - a) * t;
}

function damp(value, target, rate, dt) {
  return lerp(value, target, -Math.expm1(-rate * dt));
}

function smoothstep(e0, e1, x) {
  const d = e1 - e0;
  if (Math.abs(d) < 1e-9) return x >= e1 ? 1 : 0;
  const t = clamp((x - e0) / d, 0, 1);
  return t * t * (3 - 2 * t);
}

function finite(v, fallback = 0) {
  return Number.isFinite(v) ? v : fallback;
}

function wrapAngle(a) {
  let r = finite(a, 0);
  while (r > Math.PI) r -= Math.PI * 2;
  while (r < -Math.PI) r += Math.PI * 2;
  return r;
}

function turnToward(cur, tgt, maxStep) {
  const diff = wrapAngle(tgt - cur);
  if (Math.abs(diff) <= maxStep) return tgt;
  return cur + Math.sign(diff) * maxStep;
}

function computeScaling(spec, stageNum, lockMode, killStreakInLock) {
  const safeStage = Math.max(1, Math.floor(finite(stageNum, 1)));
  const prestige = Math.floor((safeStage - 1) / ROSTER_LEN) + 1;
  const pOff = prestige - 1;
  const lockKills = lockMode ? Math.max(0, Math.floor(finite(killStreakInLock, 0))) : 0;

  // Pure algebraic scaling (strictly zero exponentiation!)
  const powerMult = 1 + pOff * 1.15 + pOff * pOff * 0.45 + lockKills * 0.28;
  const atkMult = 1 + pOff * 0.55 + lockKills * 0.14;
  const speedMult = Math.min(1.65, 1 + pOff * 0.12 + lockKills * 0.04);

  return {
    stage: safeStage,
    prestige,
    powerMult,
    maxHp: Math.max(1, Math.round(spec.baseHP * powerMult)),
    atk: Math.max(1, Math.round(spec.baseAtk * atkMult)),
    speedMult,
  };
}

function sanitizeGeometry(THREE, geo) {
  if (!geo || !geo.attributes || !geo.attributes.position) return geo;
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    pos.setXYZ(i, finite(pos.getX(i), 0), finite(pos.getY(i), 0), finite(pos.getZ(i), 0));
  }
  pos.needsUpdate = true;

  if (!geo.attributes.normal) geo.computeVertexNormals();
  const nor = geo.attributes.normal;
  if (nor) {
    for (let i = 0; i < nor.count; i++) {
      const nx = finite(nor.getX(i), 0);
      const ny = finite(nor.getY(i), 1);
      const nz = finite(nor.getZ(i), 0);
      const l = Math.hypot(nx, ny, nz);
      if (l < 1e-4) nor.setXYZ(i, 0, 1, 0);
      else nor.setXYZ(i, nx / l, ny / l, nz / l);
    }
    nor.needsUpdate = true;
  }

  if (!geo.attributes.uv) {
    const uvs = new Float32Array(pos.count * 2);
    for (let i = 0; i < pos.count; i++) {
      uvs[i * 2] = pos.getX(i) * 0.5 + 0.5;
      uvs[i * 2 + 1] = pos.getY(i) * 0.5 + 0.5;
    }
    geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  }
  geo.computeBoundingBox();
  geo.computeBoundingSphere();
  return geo;
}

function mergeGeometries(THREE, parts) {
  const expanded = [];
  let totalVerts = 0;
  for (let i = 0; i < parts.length; i++) {
    const g = parts[i].index ? parts[i].toNonIndexed() : parts[i].clone();
    sanitizeGeometry(THREE, g);
    expanded.push(g);
    totalVerts += g.attributes.position.count;
  }
  const posArr = new Float32Array(totalVerts * 3);
  const norArr = new Float32Array(totalVerts * 3);
  const uvArr = new Float32Array(totalVerts * 2);
  let off = 0;
  for (let i = 0; i < expanded.length; i++) {
    const g = expanded[i];
    const p = g.attributes.position;
    const n = g.attributes.normal;
    const u = g.attributes.uv;
    for (let k = 0; k < p.count; k++) {
      const o3 = (off + k) * 3;
      const o2 = (off + k) * 2;
      posArr[o3] = p.getX(k);
      posArr[o3 + 1] = p.getY(k);
      posArr[o3 + 2] = p.getZ(k);
      norArr[o3] = n.getX(k);
      norArr[o3 + 1] = n.getY(k);
      norArr[o3 + 2] = n.getZ(k);
      uvArr[o2] = u.getX(k);
      uvArr[o2 + 1] = u.getY(k);
    }
    off += p.count;
    g.dispose();
  }
  const merged = new THREE.BufferGeometry();
  merged.setAttribute('position', new THREE.BufferAttribute(posArr, 3));
  merged.setAttribute('normal', new THREE.BufferAttribute(norArr, 3));
  merged.setAttribute('uv', new THREE.BufferAttribute(uvArr, 2));
  return sanitizeGeometry(THREE, merged);
}

function makeCanvas2D(w, h) {
  if (typeof document !== 'undefined' && document.createElement) {
    const c = document.createElement('canvas');
    c.width = w;
    c.height = h;
    const g = c.getContext && c.getContext('2d');
    if (g) return { canvas: c, g };
  }
  return null;
}

function makeDataFallbackTexture(THREE, hexColor) {
  const col = new THREE.Color(hexColor);
  const data = new Uint8Array([
    Math.round(col.r * 255),
    Math.round(col.g * 255),
    Math.round(col.b * 255),
    255,
  ]);
  const tex = new THREE.DataTexture(data, 1, 1, THREE.RGBAFormat);
  tex.needsUpdate = true;
  return tex;
}

/* ===== PROCEDURAL TEXTURES (CARVED MARBLE-OBSIDIAN FLOOR + MARTIAL BANNERS) ===== */

function createMartialFloorTexture(THREE) {
  const ctx = makeCanvas2D(512, 512);
  if (!ctx) return makeDataFallbackTexture(THREE, 0x161d2e);
  const { canvas, g } = ctx;

  // Carved marble & obsidian colosseum radial stonework
  const rad = g.createRadialGradient(256, 256, 10, 256, 256, 256);
  rad.addColorStop(0, '#2a3348');
  rad.addColorStop(0.28, '#1d2538');
  rad.addColorStop(0.68, '#151c2c');
  rad.addColorStop(0.92, '#101522');
  rad.addColorStop(1, '#090d16');
  g.fillStyle = rad;
  g.fillRect(0, 0, 512, 512);

  // Subtle inlaid marble sector rays (12 martial pillar alignments)
  g.strokeStyle = 'rgba(218, 188, 128, 0.24)';
  g.lineWidth = 2;
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    g.beginPath();
    g.moveTo(256 + Math.cos(a) * 34, 256 + Math.sin(a) * 34);
    g.lineTo(256 + Math.cos(a) * 248, 256 + Math.sin(a) * 248);
    g.stroke();
  }

  // Luminous concentric 10m / 20m / 30m range rings + outer boundary trim
  const meterToPx = 250 / ARENA_RADIUS;
  const rangeRings = [
    { m: 10, c: '#5ef2ff', w: 3.0, label: '10m' },
    { m: 20, c: '#ffd978', w: 3.0, label: '20m' },
    { m: 30, c: '#b88aff', w: 3.0, label: '30m' },
    { m: 41.5, c: '#e8c472', w: 4.0, label: null },
  ];
  for (const rg of rangeRings) {
    const r = rg.m * meterToPx;
    g.beginPath();
    g.arc(256, 256, r, 0, Math.PI * 2);
    g.strokeStyle = rg.c;
    g.lineWidth = rg.w;
    g.stroke();

    if (rg.label) {
      g.save();
      g.font = '700 13px "Segoe UI", system-ui, sans-serif';
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      g.fillStyle = rg.c;
      g.fillText(rg.label, 256, 256 + r - 10);
      g.fillText(rg.label, 256, 256 - r + 10);
      g.restore();
    }
  }

  // Inner carved octagonal martial compass emblem
  g.strokeStyle = 'rgba(240, 212, 146, 0.52)';
  g.lineWidth = 2.2;
  g.beginPath();
  for (let i = 0; i <= 8; i++) {
    const a = (i / 8) * Math.PI * 2 + Math.PI / 8;
    const x = 256 + Math.cos(a) * (10 * meterToPx);
    const y = 256 + Math.sin(a) * (10 * meterToPx);
    if (i === 0) g.moveTo(x, y);
    else g.lineTo(x, y);
  }
  g.stroke();

  // Outer carved rune ticks
  g.fillStyle = 'rgba(116, 224, 255, 0.65)';
  for (let i = 0; i < 48; i++) {
    const a = (i / 48) * Math.PI * 2;
    g.save();
    g.translate(256 + Math.cos(a) * 242, 256 + Math.sin(a) * 242);
    g.rotate(a + Math.PI * 0.5);
    g.fillRect(-2, -5, 4, 10);
    g.restore();
  }

  const tex = new THREE.CanvasTexture(canvas);
  if (THREE.SRGBColorSpace) tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function createBannerTexture(THREE, header, title, subline, primaryCss = '#58e2ff', goldCss = '#ffd978') {
  const ctx = makeCanvas2D(512, 160);
  if (!ctx) return makeDataFallbackTexture(THREE, 0x101c34);
  const { canvas, g } = ctx;

  g.clearRect(0, 0, 512, 160);
  const bg = g.createLinearGradient(0, 0, 512, 160);
  bg.addColorStop(0, 'rgba(10, 18, 36, 0.94)');
  bg.addColorStop(0.5, 'rgba(18, 34, 62, 0.95)');
  bg.addColorStop(1, 'rgba(10, 18, 36, 0.94)');
  g.fillStyle = bg;
  g.fillRect(10, 12, 492, 136);

  g.strokeStyle = goldCss;
  g.lineWidth = 3;
  g.strokeRect(12, 14, 488, 132);
  g.strokeStyle = primaryCss;
  g.lineWidth = 1.6;
  g.strokeRect(18, 20, 476, 120);

  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.font = '700 16px "Segoe UI", system-ui, sans-serif';
  g.fillStyle = goldCss;
  g.fillText(header, 256, 40);

  g.font = '800 36px "Segoe UI", system-ui, sans-serif';
  g.fillStyle = '#050812';
  g.fillText(title, 258, 82, 452);
  g.fillStyle = '#ffffff';
  g.fillText(title, 256, 80, 452);

  g.font = '700 17px "Segoe UI", system-ui, sans-serif';
  g.fillStyle = primaryCss;
  g.fillText(subline, 256, 120, 456);

  const tex = new THREE.CanvasTexture(canvas);
  if (THREE.SRGBColorSpace) tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

/* ===== NAN-SAFE GLSL SHADERS (PURE MULTIPLICATION ONLY) ===== */

function createVortexShader(THREE, colAHex, colBHex, coreHex) {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    uniforms: {
      uTime: { value: 0 },
      uColA: { value: new THREE.Color(colAHex) },
      uColB: { value: new THREE.Color(colBHex) },
      uCore: { value: new THREE.Color(coreHex) },
    },
    vertexShader: `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      uniform float uTime;
      uniform vec3 uColA;
      uniform vec3 uColB;
      uniform vec3 uCore;
      varying vec2 vUv;
      void main() {
        vec2 p = vUv * 2.0 - 1.0;
        float r = length(p);
        if (r > 1.0) discard;
        float angle = (r > 0.0002) ? atan(p.y, p.x) : 0.0;
        float sw1 = sin(angle * 3.0 - r * 11.0 + uTime * 2.8) * 0.5 + 0.5;
        float sw2 = sin(angle * 6.0 + r * 14.0 - uTime * 3.4) * 0.5 + 0.5;
        float ring = sin(r * 18.0 - uTime * 4.2) * 0.5 + 0.5;
        float s1 = sw1 * sw1;
        float s2 = sw2 * sw2;
        float rq = ring * ring;
        float coreMask = smoothstep(0.05, 0.54, r);
        float rim = smoothstep(0.58, 0.90, r) * (1.0 - smoothstep(0.90, 1.0, r));
        float edge = 1.0 - smoothstep(0.84, 1.0, r);
        vec3 swirl = mix(uColA, uColB, s2 * 0.62 + rq * 0.38);
        vec3 col = mix(uCore, swirl, coreMask * (0.52 + 0.48 * s1));
        col += uColB * (rim * 1.15 + rq * 0.24 * coreMask);
        float alpha = (0.76 + 0.20 * rim) * edge;
        gl_FragColor = vec4(min(col, vec3(1.45)), clamp(alpha, 0.0, 0.94));
      }
    `,
  });
}

function createTwilightDomeShader(THREE) {
  return new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
    uniforms: {
      uTime: { value: 0 },
      uTop: { value: new THREE.Color(0x060b1c) },
      uMid: { value: new THREE.Color(0x162447) },
      uBot: { value: new THREE.Color(0x3a2c54) },
      uAccent: { value: new THREE.Color(0x5ee87a) },
      uGold: { value: new THREE.Color(0xffc966) },
    },
    vertexShader: `
      varying vec3 vDir;
      void main() {
        float l = length(position);
        vDir = (l > 0.0001) ? (position / l) : vec3(0.0, 1.0, 0.0);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      uniform float uTime;
      uniform vec3 uTop;
      uniform vec3 uMid;
      uniform vec3 uBot;
      uniform vec3 uAccent;
      uniform vec3 uGold;
      varying vec3 vDir;
      void main() {
        float l = length(vDir);
        vec3 d = (l > 0.0001) ? (vDir / l) : vec3(0.0, 1.0, 0.0);
        float h = clamp(d.y, -1.0, 1.0);
        vec3 col = mix(uBot * 0.62, uBot, smoothstep(-0.38, 0.06, h));
        col = mix(col, uMid, smoothstep(-0.02, 0.30, h));
        col = mix(col, uTop, smoothstep(0.14, 0.80, h));
        float horizon = 1.0 - clamp(abs(h - 0.01) * 3.8, 0.0, 1.0);
        float hSq = horizon * horizon;
        col += mix(uGold, uAccent, 0.42) * (hSq * 0.34);
        float az = (length(d.xz) > 0.0002) ? atan(d.z, d.x) : 0.0;
        float w1 = sin(az * 4.0 + h * 7.0 + uTime * 0.28) * 0.5 + 0.5;
        float w2 = cos(az * 7.0 - h * 10.0 - uTime * 0.22) * 0.5 + 0.5;
        float auroraMask = smoothstep(0.08, 0.44, h) * (1.0 - smoothstep(0.56, 0.92, h));
        col += mix(uAccent, vec3(0.32, 0.78, 1.0), 0.5) * (w1 * w1 * w2 * auroraMask * 0.30);
        float stA = sin(az * 43.0 + h * 57.0) * sin(az * 29.0 - h * 41.0);
        float stB = sin(az * 61.0 - h * 37.0) * cos(az * 33.0 + h * 53.0);
        float star = (smoothstep(0.91, 0.99, stA) + smoothstep(0.93, 0.995, stB) * 0.8) * smoothstep(0.14, 0.62, h);
        col += vec3(0.95, 0.97, 1.0) * (star * 0.78);
        gl_FragColor = vec4(min(col, vec3(1.32)), 1.0);
      }
    `,
  });
}

function createBarrierShader(THREE) {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    uniforms: {
      uTime: { value: 0 },
      uColA: { value: new THREE.Color(0x45c8ff) },
      uColB: { value: new THREE.Color(0xffd268) },
    },
    vertexShader: `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      uniform float uTime;
      uniform vec3 uColA;
      uniform vec3 uColB;
      varying vec2 vUv;
      void main() {
        float invY = clamp(1.0 - vUv.y, 0.0, 1.0);
        float bot = invY * invY * invY;
        float w1 = sin(vUv.x * 76.0 + uTime * 1.4) * 0.5 + 0.5;
        float w2 = sin(vUv.y * 16.0 - uTime * 2.2) * 0.5 + 0.5;
        float lat = smoothstep(0.66, 0.96, w1 * w2);
        float rim = smoothstep(0.88, 0.96, vUv.y) * (1.0 - smoothstep(0.96, 1.0, vUv.y));
        vec3 col = mix(uColA, uColB, lat * 0.55 + rim * 0.72);
        float a = 0.04 + 0.22 * bot + 0.14 * lat + 0.18 * rim;
        gl_FragColor = vec4(min(col, vec3(1.35)), clamp(a, 0.0, 0.42));
      }
    `,
  });
}

/* ===== SELF-CONTAINED SKINNED MESH CLONER (THREE.JS r170) ===== */

function parallelTraverse(a, b, cb) {
  cb(a, b);
  const len = Math.min(a.children.length, b.children.length);
  for (let i = 0; i < len; i++) {
    parallelTraverse(a.children[i], b.children[i], cb);
  }
}

function cloneSkinnedHierarchy(THREE, source) {
  const sourceLookup = new Map();
  const cloneLookup = new Map();
  const clone = source.clone(true);
  const skeletons = [];
  const clonedRigs = new Map();

  parallelTraverse(source, clone, (srcNode, clnNode) => {
    sourceLookup.set(clnNode, srcNode);
    cloneLookup.set(srcNode, clnNode);
  });

  clone.traverse((node) => {
    if (!node.isSkinnedMesh) return;
    const srcMesh = sourceLookup.get(node);
    if (!srcMesh || !srcMesh.skeleton) return;
    // Gwyndolin has 27 meshes sharing one 545-bone rig.
    let skel = clonedRigs.get(srcMesh.skeleton);
    if (!skel) {
      const newBones = srcMesh.skeleton.bones.map((b) => cloneLookup.get(b) || b);
      const newInverses = srcMesh.skeleton.boneInverses.map((m) => m.clone());
      skel = new THREE.Skeleton(newBones, newInverses);
      clonedRigs.set(srcMesh.skeleton, skel);
      skeletons.push(skel);
    }
    node.bindMatrix.copy(srcMesh.bindMatrix);
    node.bind(skel, node.bindMatrix);
    if (srcMesh.bindMatrixInverse && node.bindMatrixInverse) {
      node.bindMatrixInverse.copy(srcMesh.bindMatrixInverse);
    }
  });

  return { clone, skeletons };
}

/* ===== MAIN FACTORY ===== */

export function createTrainingArena({
  THREE,
  scene,
  GLTFLoader,
  groundY,
  P,
  burst,
  addShake,
  onToast,
  onReward,
  onPlayerHit,
  onHealPlayer,
  onBossGate,
  autoUI = true,
} = {}) {
  if (!THREE) throw new Error('createTrainingArena requires THREE');

  const ownedGeos = [];
  const ownedMats = [];
  const ownedTextures = [];
  const templateGeos = new Set();
  const templateMats = new Set();
  const templateTextures = new Set();
  const trackGeo = (g) => { if (g) ownedGeos.push(g); return g; };
  const trackMat = (m) => { if (m) ownedMats.push(m); return m; };
  const trackTex = (t) => { if (t) ownedTextures.push(t); return t; };

  const sampleGround = (x, z, fallback = 0) => {
    if (typeof groundY === 'function') {
      const y = groundY(x, z);
      if (Number.isFinite(y)) return y;
    }
    return fallback;
  };

  const portalY = sampleGround(PORTAL_POS.x, PORTAL_POS.z, 0);
  const portalPosFull = Object.freeze({ x: PORTAL_POS.x, y: portalY, z: PORTAL_POS.z });
  const returnPortalPos = Object.freeze({ x: ARENA_POS.x, y: ARENA_POS.y, z: ARENA_POS.z + RETURN_OFFSET_Z });

  const root = new THREE.Group();
  root.name = 'TrainingArenaRoot';
  if (scene) scene.add(root);

  /* ----- 1. OVERWORLD PORTAL ARCHWAY (PORTAL_POS = { x: 34, z: -48 }, EXACTLY 5 DC <= 6 DC!) ----- */
  const portalGroup = new THREE.Group();
  portalGroup.name = 'TrainingArenaOverworldPortal';
  portalGroup.position.set(PORTAL_POS.x, portalY, PORTAL_POS.z);
  root.add(portalGroup);

  const martialStoneMat = trackMat(new THREE.MeshStandardMaterial({
    color: 0x3b4d6e,
    emissive: 0x15223a,
    emissiveIntensity: 0.42,
    roughness: 0.54,
    metalness: 0.24,
  }));
  const goldTrimMat = trackMat(new THREE.MeshStandardMaterial({
    color: 0xf4cf72,
    emissive: 0x996418,
    emissiveIntensity: 0.85,
    roughness: 0.26,
    metalness: 0.72,
  }));
  const azureRuneMat = trackMat(new THREE.MeshStandardMaterial({
    color: 0x4ee2ff,
    emissive: 0x24b8ff,
    emissiveIntensity: 1.35,
    roughness: 0.22,
    metalness: 0.35,
  }));

  // 1/5 DC: Merged sculpted golden-azure martial stone archway
  const archParts = [];
  const stepA = new THREE.CylinderGeometry(4.0, 4.5, 0.36, 8);
  stepA.translate(0, 0.18, 0);
  archParts.push(stepA);
  const stepB = new THREE.CylinderGeometry(3.2, 3.6, 0.26, 8);
  stepB.translate(0, 0.48, 0);
  archParts.push(stepB);

  for (const s of [-1, 1]) {
    const plinth = new THREE.BoxGeometry(1.25, 0.95, 1.25);
    plinth.translate(s * 2.55, 0.92, 0);
    archParts.push(plinth);
    const col = new THREE.CylinderGeometry(0.44, 0.54, 5.4, 8);
    col.translate(s * 2.55, 4.05, 0);
    archParts.push(col);
    const cap = new THREE.BoxGeometry(1.24, 0.52, 1.24);
    cap.translate(s * 2.55, 6.85, 0);
    archParts.push(cap);
    const finial = new THREE.ConeGeometry(0.42, 1.3, 6);
    finial.translate(s * 2.55, 7.76, 0);
    archParts.push(finial);
  }
  const lowerBeam = new THREE.BoxGeometry(6.6, 0.56, 0.92);
  lowerBeam.translate(0, 6.65, 0);
  archParts.push(lowerBeam);
  const upperBeam = new THREE.BoxGeometry(7.6, 0.62, 1.12);
  upperBeam.translate(0, 7.45, 0);
  archParts.push(upperBeam);
  const emblem = new THREE.OctahedronGeometry(0.86, 0);
  emblem.scale(1.1, 1.35, 0.65);
  emblem.translate(0, 8.52, 0);
  archParts.push(emblem);

  const archMesh = new THREE.Mesh(trackGeo(mergeGeometries(THREE, archParts)), martialStoneMat);
  archMesh.name = 'TrainingPortalArchStone';
  archMesh.castShadow = true;
  archMesh.receiveShadow = true;
  portalGroup.add(archMesh);
  for (const p of archParts) p.dispose();

  // 2/5 DC: Spinning golden outer rune halo
  const outerRuneRing = new THREE.Mesh(
    trackGeo(sanitizeGeometry(THREE, new THREE.TorusGeometry(2.26, 0.085, 10, 36))),
    goldTrimMat
  );
  outerRuneRing.position.set(0, 3.72, 0);
  portalGroup.add(outerRuneRing);

  // 3/5 DC: Counter-spinning azure inner rune halo
  const innerRuneRing = new THREE.Mesh(
    trackGeo(sanitizeGeometry(THREE, new THREE.TorusGeometry(1.78, 0.055, 8, 28))),
    azureRuneMat
  );
  innerRuneRing.position.set(0, 3.72, 0);
  portalGroup.add(innerRuneRing);

  // 4/5 DC: Swirling martial energy vortex disc
  const portalVortexMat = trackMat(createVortexShader(THREE, 0x38d8ff, 0xffd066, 0x0a1630));
  const portalVortex = new THREE.Mesh(
    trackGeo(sanitizeGeometry(THREE, new THREE.CircleGeometry(2.04, 32))),
    portalVortexMat
  );
  portalVortex.position.set(0, 3.72, 0);
  portalGroup.add(portalVortex);

  // 5/5 DC: Crisp canvas title banner
  const portalBannerTex = trackTex(createBannerTexture(
    THREE,
    `VÕ ĐÀI THIÊN VÕ · ${ROSTER_LEN} TẦNG · ${TRAINING_BOSS_GATES.length} CỔNG BOSS`,
    'ĐẤU TRƯỜNG HUẤN LUYỆN',
    '[E] Bước Vào · Hồi Sinh Liên Tục & Bất Tử Tập Combo',
    '#5ce8ff',
    '#ffd978'
  ));
  const portalBannerMat = trackMat(new THREE.MeshBasicMaterial({
    map: portalBannerTex,
    transparent: true,
    side: THREE.DoubleSide,
    depthWrite: false,
  }));
  const portalBanner = new THREE.Mesh(
    trackGeo(sanitizeGeometry(THREE, new THREE.PlaneGeometry(5.8, 1.8))),
    portalBannerMat
  );
  portalBanner.position.set(0, 9.85, 0);
  portalGroup.add(portalBanner);

  /* ----- 2. ISOLATED 3D MARTIAL COLOSSEUM (ARENA_POS = { x: 7600, y: 120, z: -2400 }, r = 44m) ----- */
  const arenaGroup = new THREE.Group();
  arenaGroup.name = 'TrainingMartialColosseum';
  arenaGroup.position.set(ARENA_POS.x, ARENA_POS.y, ARENA_POS.z);
  arenaGroup.visible = false; // Strictly 0 DC when inactive in Overworld!
  root.add(arenaGroup);

  // Carved marble & obsidian circular floor with 10m / 20m / 30m distance rings
  const floorTex = trackTex(createMartialFloorTexture(THREE));
  const floorMat = trackMat(new THREE.MeshStandardMaterial({
    map: floorTex,
    roughness: 0.50,
    metalness: 0.22,
    emissive: 0x243a5e,
    emissiveMap: floorTex,
    emissiveIntensity: 0.65,
  }));
  const floorMesh = new THREE.Mesh(
    trackGeo(sanitizeGeometry(THREE, new THREE.CylinderGeometry(ARENA_RADIUS, ARENA_RADIUS + 2.6, 2.4, 56))),
    floorMat
  );
  floorMesh.position.set(0, -1.2, 0);
  floorMesh.receiveShadow = true;
  arenaGroup.add(floorMesh);

  // Perimeter carved stone parapet rim
  const rimMesh = new THREE.Mesh(
    trackGeo(sanitizeGeometry(THREE, new THREE.TorusGeometry(ARENA_RADIUS - 0.35, 0.58, 8, 56))),
    martialStoneMat
  );
  rimMesh.rotation.x = Math.PI * 0.5;
  rimMesh.position.y = 0.26;
  arenaGroup.add(rimMesh);

  // Dynamic Tier-Colored Central Summoning Sigil + Respawn Beacon
  const sigilColor = new THREE.Color(TRAINING_ROSTER[0].auraHex);
  const sigilTargetColor = new THREE.Color(TRAINING_ROSTER[0].auraHex);

  const sigilRingMat = trackMat(new THREE.MeshBasicMaterial({
    color: TRAINING_ROSTER[0].auraHex,
    transparent: true,
    opacity: 0.58,
    side: THREE.DoubleSide,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  }));
  const sigilOuter = new THREE.Mesh(
    trackGeo(sanitizeGeometry(THREE, new THREE.RingGeometry(4.42, 4.75, 48))),
    sigilRingMat
  );
  sigilOuter.rotation.x = -Math.PI * 0.5;
  sigilOuter.position.set(0, 0.05, ENEMY_SPAWN_OFFSET_Z);
  arenaGroup.add(sigilOuter);

  const sigilInner = new THREE.Mesh(
    trackGeo(sanitizeGeometry(THREE, new THREE.RingGeometry(2.44, 2.66, 6))),
    sigilRingMat
  );
  sigilInner.rotation.x = -Math.PI * 0.5;
  sigilInner.position.set(0, 0.06, ENEMY_SPAWN_OFFSET_Z);
  arenaGroup.add(sigilInner);

  const summonBeamMat = trackMat(new THREE.MeshBasicMaterial({
    color: TRAINING_ROSTER[0].auraHex,
    transparent: true,
    opacity: 0,
    side: THREE.DoubleSide,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  }));
  const summonBeam = new THREE.Mesh(
    trackGeo(sanitizeGeometry(THREE, new THREE.CylinderGeometry(3.2, 4.1, 14.0, 24, 1, true))),
    summonBeamMat
  );
  summonBeam.position.set(0, 7.0, ENEMY_SPAWN_OFFSET_Z);
  summonBeam.visible = false;
  arenaGroup.add(summonBeam);

  // 12 Carved Martial Columns + Gold Bands + Glowing Floating Flame Braziers (3 merged DCs!)
  const colStoneParts = [];
  const colGoldParts = [];
  const colFlameParts = [];
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2 + Math.PI / 12;
    const r = ARENA_RADIUS - 2.6;
    const px = Math.cos(a) * r;
    const pz = Math.sin(a) * r;
    const h = 10.6 + (i % 2) * 1.4;

    const plinth = new THREE.BoxGeometry(2.6, 1.35, 2.6);
    plinth.rotateY(-a);
    plinth.translate(px, 0.675, pz);
    colStoneParts.push(plinth);

    const shaft = new THREE.CylinderGeometry(0.76, 0.96, h, 8);
    shaft.translate(px, 1.35 + h * 0.5, pz);
    colStoneParts.push(shaft);

    const cap = new THREE.BoxGeometry(2.3, 0.72, 2.3);
    cap.rotateY(-a);
    cap.translate(px, 1.35 + h + 0.36, pz);
    colStoneParts.push(cap);

    const brazierBowl = new THREE.CylinderGeometry(1.12, 0.62, 0.68, 8);
    brazierBowl.translate(px, 1.35 + h + 1.05, pz);
    colStoneParts.push(brazierBowl);

    const band = new THREE.TorusGeometry(0.86, 0.11, 6, 12);
    band.rotateX(Math.PI * 0.5);
    band.translate(px, 1.35 + h * 0.72, pz);
    colGoldParts.push(band);

    const flame = new THREE.OctahedronGeometry(0.76, 0);
    flame.scale(0.85, 1.75, 0.85);
    flame.translate(px, 1.35 + h + 2.35, pz);
    colFlameParts.push(flame);
  }

  const columnsMesh = new THREE.Mesh(trackGeo(mergeGeometries(THREE, colStoneParts)), martialStoneMat);
  columnsMesh.name = 'TrainingColosseumColumns';
  columnsMesh.castShadow = true;
  columnsMesh.receiveShadow = true;
  arenaGroup.add(columnsMesh);
  for (const g of colStoneParts) g.dispose();

  const columnGoldMesh = new THREE.Mesh(trackGeo(mergeGeometries(THREE, colGoldParts)), goldTrimMat);
  columnGoldMesh.name = 'TrainingColosseumGoldBands';
  arenaGroup.add(columnGoldMesh);
  for (const g of colGoldParts) g.dispose();

  const brazierFlameMat = trackMat(new THREE.MeshStandardMaterial({
    color: 0xffd278,
    emissive: 0xffaa38,
    emissiveIntensity: 1.55,
    roughness: 0.2,
    metalness: 0.1,
  }));
  const braziersMesh = new THREE.Mesh(trackGeo(mergeGeometries(THREE, colFlameParts)), brazierFlameMat);
  braziersMesh.name = 'TrainingColosseumBraziers';
  arenaGroup.add(braziersMesh);
  for (const g of colFlameParts) g.dispose();

  // Transparent Boundary Barrier Ring
  const barrierMat = trackMat(createBarrierShader(THREE));
  const barrierMesh = new THREE.Mesh(
    trackGeo(sanitizeGeometry(THREE, new THREE.CylinderGeometry(ARENA_RADIUS - 0.3, ARENA_RADIUS - 0.3, 11.5, 56, 1, true))),
    barrierMat
  );
  barrierMesh.position.y = 5.75;
  arenaGroup.add(barrierMesh);

  // Scenic Starlit Twilight Training Dome
  const domeMat = trackMat(createTwilightDomeShader(THREE));
  const domeMesh = new THREE.Mesh(
    trackGeo(sanitizeGeometry(THREE, new THREE.SphereGeometry(175, 28, 18))),
    domeMat
  );
  arenaGroup.add(domeMesh);

  // Dedicated 3-point arena lighting rig (inside arenaGroup -> 0 cost when hidden!)
  const arenaHemiLight = new THREE.HemisphereLight(0xc2e2ff, 0x3f4e72, 1.35);
  arenaGroup.add(arenaHemiLight);

  const arenaKeyLight = new THREE.PointLight(0xfff1d8, 3.4, 140, 0.8);
  arenaKeyLight.position.set(10, 24, 18);
  arenaGroup.add(arenaKeyLight);

  const arenaLight = new THREE.PointLight(0x88d8ff, 2.4, 120, 0.95);
  arenaLight.position.set(-12, 18, -18);
  arenaGroup.add(arenaLight);

  // Glowing South Return Portal (z = ARENA_POS.z + 34)
  const returnGroup = new THREE.Group();
  returnGroup.position.set(0, 0, RETURN_OFFSET_Z);
  arenaGroup.add(returnGroup);

  const returnRingMat = trackMat(new THREE.MeshStandardMaterial({
    color: 0x44f5c8,
    emissive: 0x18cc9e,
    emissiveIntensity: 1.35,
    roughness: 0.22,
    metalness: 0.4,
  }));
  const returnRing = new THREE.Mesh(
    trackGeo(sanitizeGeometry(THREE, new THREE.TorusGeometry(1.82, 0.10, 10, 32))),
    returnRingMat
  );
  returnRing.position.y = 2.45;
  returnGroup.add(returnRing);

  const returnVortexMat = trackMat(createVortexShader(THREE, 0x2cecb8, 0xffe07d, 0x06241f));
  const returnVortex = new THREE.Mesh(
    trackGeo(sanitizeGeometry(THREE, new THREE.CircleGeometry(1.68, 28))),
    returnVortexMat
  );
  returnVortex.position.y = 2.45;
  returnGroup.add(returnVortex);

  const returnBannerTex = trackTex(createBannerTexture(
    THREE,
    'CỔNG HỒI QUY · RỜI VÕ ĐÀI',
    'TRỞ VỀ THẾ GIỚI MỞ',
    '[E] Thoát Đấu Trường Huấn Luyện',
    '#44ffd2',
    '#ffe082'
  ));
  const returnBannerMat = trackMat(new THREE.MeshBasicMaterial({
    map: returnBannerTex,
    transparent: true,
    side: THREE.DoubleSide,
    depthWrite: false,
  }));
  const returnBanner = new THREE.Mesh(
    trackGeo(sanitizeGeometry(THREE, new THREE.PlaneGeometry(4.5, 1.4))),
    returnBannerMat
  );
  returnBanner.position.y = 5.25;
  returnGroup.add(returnBanner);

  // The five duel gates face the arena centre. Reuse the stonework and keep
  // everything under arenaGroup so the gates cost no draws in the overworld.
  const orbitParts = [new THREE.TorusGeometry(2.24, 0.045, 6, 48)];
  for (let i = 0; i < 16; i++) {
    const angle = i * Math.PI / 8;
    const gem = new THREE.OctahedronGeometry(i % 4 === 0 ? 0.23 : 0.105);
    gem.scale(0.65, 1.65, 0.8);
    gem.translate(0, 2.24, 0);
    gem.rotateZ(angle);
    orbitParts.push(gem);
  }
  const orbitGeo = trackGeo(mergeGeometries(THREE, orbitParts));
  for (const part of orbitParts) part.dispose();
  const gateLabelGeo = trackGeo(new THREE.PlaneGeometry(10.5, 3.28));
  const bossGates = TRAINING_BOSS_GATES.map(gate => {
    const spec = TRAINING_ROSTER[gate.tier - 1];
    const group = new THREE.Group();
    group.name = `TrainingBossGate_${gate.id}`;
    group.position.set(gate.x - ARENA_POS.x, 0, gate.z - ARENA_POS.z);
    group.rotation.y = Math.atan2(-group.position.x, -group.position.z);
    if (spec.finalBoss) group.scale.setScalar(1.22);
    arenaGroup.add(group);

    const stone = new THREE.Mesh(archMesh.geometry, martialStoneMat);
    const orbit = new THREE.Mesh(orbitGeo, trackMat(new THREE.MeshBasicMaterial({ color: spec.auraHex })));
    const vortexMat = trackMat(createVortexShader(THREE, 0x322160, spec.auraHex, 0x080b21));
    const vortex = new THREE.Mesh(portalVortex.geometry, vortexMat);
    const rim = new THREE.Mesh(innerRuneRing.geometry, goldTrimMat);
    orbit.position.y = vortex.position.y = rim.position.y = 3.72;
    rim.scale.setScalar(1.1);
    const label = new THREE.Mesh(gateLabelGeo, trackMat(new THREE.MeshBasicMaterial({
      map: trackTex(createBannerTexture(THREE,
        spec.finalBoss ? '✦ BOSS MẠNH NHẤT ✦' : `CỔNG BOSS · TẦNG ${spec.tier}`,
        spec.name, '[E] Thách đấu', spec.aura, spec.aura)),
      transparent: true, depthWrite: false, toneMapped: false,
    })));
    label.position.set(0, 10.6, 0);
    group.add(stone, vortex, orbit, rim, label);
    return { orbit, vortexMat };
  });

  /* ----- 3. POOLED COMBAT VFX (ORBS, TELEGRAPHS, CHARGE LANE, DRAGON BREATH CONE, SHOCKWAVE) ----- */
  const fxGroup = new THREE.Group();
  fxGroup.name = 'TrainingArenaFX';
  arenaGroup.add(fxGroup);

  const orbGeo = trackGeo(sanitizeGeometry(THREE, new THREE.SphereGeometry(0.46, 12, 10)));
  const orbHaloGeo = trackGeo(sanitizeGeometry(THREE, new THREE.RingGeometry(0.56, 0.84, 16)));
  const MAX_ORBS = 8;
  const orbs = [];
  for (let i = 0; i < MAX_ORBS; i++) {
    const g = new THREE.Group();
    const coreMat = trackMat(new THREE.MeshBasicMaterial({ color: 0x45c8ff }));
    const haloMat = trackMat(new THREE.MeshBasicMaterial({
      color: 0xd462ff,
      transparent: true,
      opacity: 0.72,
      side: THREE.DoubleSide,
      depthWrite: false,
    }));
    const core = new THREE.Mesh(orbGeo, coreMat);
    const halo = new THREE.Mesh(orbHaloGeo, haloMat);
    g.add(core, halo);
    g.visible = false;
    fxGroup.add(g);
    orbs.push({
      active: false,
      mesh: g,
      halo,
      coreMat,
      haloMat,
      pos: new THREE.Vector3(),
      vel: new THREE.Vector3(),
      life: 0,
      dmg: 14,
      speed: 13.5,
      colorHex: 0x45c8ff,
    });
  }

  const ringGeo = trackGeo(sanitizeGeometry(THREE, new THREE.RingGeometry(0.86, 1.0, 36)));
  ringGeo.rotateX(-Math.PI * 0.5);
  const discGeo = trackGeo(sanitizeGeometry(THREE, new THREE.CircleGeometry(1.0, 36)));
  discGeo.rotateX(-Math.PI * 0.5);
  const pillarGeo = trackGeo(sanitizeGeometry(THREE, new THREE.CylinderGeometry(0.82, 0.96, 7.6, 16, 1, true)));
  pillarGeo.translate(0, 3.8, 0);

  const MAX_TELEGRAPHS = 5;
  const telegraphs = [];
  for (let i = 0; i < MAX_TELEGRAPHS; i++) {
    const g = new THREE.Group();
    const rMat = trackMat(new THREE.MeshBasicMaterial({
      color: 0x45c8ff,
      transparent: true,
      opacity: 0.42,
      side: THREE.DoubleSide,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    }));
    const dMat = trackMat(new THREE.MeshBasicMaterial({
      color: 0xb86bff,
      transparent: true,
      opacity: 0.16,
      side: THREE.DoubleSide,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    }));
    const pMat = trackMat(new THREE.MeshBasicMaterial({
      color: 0x5ee87a,
      transparent: true,
      opacity: 0.0,
      side: THREE.DoubleSide,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    }));
    const ring = new THREE.Mesh(ringGeo, rMat);
    const disc = new THREE.Mesh(discGeo, dMat);
    const pillar = new THREE.Mesh(pillarGeo, pMat);
    pillar.visible = false;
    g.add(disc, ring, pillar);
    g.visible = false;
    fxGroup.add(g);
    telegraphs.push({
      active: false,
      mesh: g,
      ring,
      disc,
      pillar,
      rMat,
      dMat,
      pMat,
      lx: 0,
      lz: 0,
      radius: 4.0,
      t: 0,
      chargeDur: 1.0,
      blastDur: 0.42,
      detonated: false,
      dmg: 18,
      colorHex: 0x45c8ff,
      label: 'Vòng Ma Pháp',
    });
  }

  // Knight rush-charge telegraphed floor lane (sleek translucent additive glow)
  const laneGeo = trackGeo(sanitizeGeometry(THREE, new THREE.PlaneGeometry(4.2, 22.0)));
  laneGeo.rotateX(-Math.PI * 0.5);
  laneGeo.translate(0, 0.08, 11.0);
  const laneMat = trackMat(new THREE.MeshBasicMaterial({
    color: 0xff5a2b,
    transparent: true,
    opacity: 0.18,
    side: THREE.DoubleSide,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  }));
  const chargeLane = new THREE.Mesh(laneGeo, laneMat);
  chargeLane.visible = false;
  fxGroup.add(chargeLane);

  // Dragon sweeping fire/ice breath cone sector (points along +Z, sleek additive glow)
  const breathGeo = trackGeo(sanitizeGeometry(THREE, new THREE.CircleGeometry(15.5, 24, -Math.PI * 0.5 - 0.36, 0.72)));
  breathGeo.rotateX(-Math.PI * 0.5);
  breathGeo.rotateY(Math.PI);
  const breathMat = trackMat(new THREE.MeshBasicMaterial({
    color: 0xff6a2b,
    transparent: true,
    opacity: 0.22,
    side: THREE.DoubleSide,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  }));
  const breathCone = new THREE.Mesh(breathGeo, breathMat);
  breathCone.position.y = 0.10;
  breathCone.visible = false;
  fxGroup.add(breathCone);

  // Expanding shockwave ring (beast pounce / knight slam / dragon dive)
  const shockMat = trackMat(new THREE.MeshBasicMaterial({
    color: 0xffaa2b,
    transparent: true,
    opacity: 0.56,
    side: THREE.DoubleSide,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  }));
  const shockMesh = new THREE.Mesh(ringGeo, shockMat);
  shockMesh.visible = false;
  fxGroup.add(shockMesh);
  const shockwave = { active: false, lx: 0, lz: 0, r: 1.4, maxR: 14.0, t: 0, hitDone: false, dmg: 20, label: 'Sóng Địa Chấn' };

  /* ----- 4. GLB TEMPLATE CACHE, NEXT-TIER PRELOADER & PROCEDURAL FALLBACK ----- */
  const templateCache = Object.create(null); // spec.id -> { scene, animations }
  const loadingPromises = Object.create(null);
  let gltfLoaderInstance = null;
  let disposed = false;

  const TEXTURE_SLOTS = [
    'map', 'normalMap', 'roughnessMap', 'metalnessMap',
    'aoMap', 'emissiveMap', 'alphaMap', 'bumpMap',
  ];

  function collectTemplateAssets(tplRoot) {
    tplRoot.traverse((obj) => {
      if (obj.geometry && typeof obj.geometry.dispose === 'function') {
        templateGeos.add(obj.geometry);
      }
      const mats = Array.isArray(obj.material) ? obj.material : obj.material ? [obj.material] : [];
      for (let i = 0; i < mats.length; i++) {
        const m = mats[i];
        if (!m) continue;
        templateMats.add(m);
        for (let s = 0; s < TEXTURE_SLOTS.length; s++) {
          const tex = m[TEXTURE_SLOTS[s]];
          if (tex && typeof tex.dispose === 'function') templateTextures.add(tex);
        }
      }
    });
  }

  function preloadTemplateByIndex(idx) {
    const safeIdx = ((Math.floor(finite(idx, 0)) % ROSTER_LEN) + ROSTER_LEN) % ROSTER_LEN;
    const spec = TRAINING_ROSTER[safeIdx];
    if (!spec || disposed) return Promise.resolve(false);
    if (templateCache[spec.id]) return Promise.resolve(true);
    if (loadingPromises[spec.id]) return loadingPromises[spec.id];
    if (!GLTFLoader) return Promise.resolve(false);

    if (!gltfLoaderInstance) {
      gltfLoaderInstance = typeof GLTFLoader === 'function' ? new GLTFLoader() : GLTFLoader;
    }
    const loader = gltfLoaderInstance;
    if (!loader) return Promise.resolve(false);

    const p = (async () => {
      try {
        const gltf = typeof loader.loadAsync === 'function'
          ? await loader.loadAsync(spec.url)
          : await new Promise((res, rej) => loader.load(spec.url, res, undefined, rej));
        if (disposed) return false;
        const tpl = gltf && (gltf.scene || (gltf.scenes && gltf.scenes[0]));
        if (!tpl) return false;
        collectTemplateAssets(tpl);
        templateCache[spec.id] = {
          scene: tpl,
          animations: Array.isArray(gltf.animations) ? gltf.animations : [],
        };
        if (activeEnemy && activeEnemy.alive && activeEnemy.spec.id === spec.id && !activeEnemy.usingGlb) {
          attachEnemyVisual(activeEnemy);
        }
        return true;
      } catch (err) {
        if (typeof console !== 'undefined' && console.warn) {
          console.warn(`[training_arena] Failed to load ${spec.url}:`, err?.message || err);
        }
        return false;
      } finally {
        delete loadingPromises[spec.id];
      }
    })();

    loadingPromises[spec.id] = p;
    return p;
  }

  function buildFallbackMesh(spec, instanceMats, instanceGeos) {
    const g = new THREE.Group();
    g.name = `Fallback_${spec.id}`;
    const bodyMat = new THREE.MeshStandardMaterial({
      color: spec.auraHex,
      emissive: spec.auraHex,
      emissiveIntensity: 0.32,
      roughness: 0.42,
      metalness: 0.28,
    });
    const eyeMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
    instanceMats.push(bodyMat, eyeMat);

    const h = Math.max(1.6, spec.h);
    const bodyRad = clamp(h * 0.20, 0.38, 1.05);
    const bodyLen = Math.max(0.45, h - bodyRad * 2.2);
    const bodyGeo = sanitizeGeometry(THREE, new THREE.CapsuleGeometry(bodyRad, bodyLen, 6, 12));
    instanceGeos.push(bodyGeo);
    const body = new THREE.Mesh(bodyGeo, bodyMat);
    body.position.y = h * 0.5;
    g.add(body);

    // Distinct silhouette cue per archetype
    if (spec.archetype === 'dragon') {
      const wingGeo = sanitizeGeometry(THREE, new THREE.BoxGeometry(h * 1.15, 0.14, h * 0.34));
      instanceGeos.push(wingGeo);
      const wings = new THREE.Mesh(wingGeo, bodyMat);
      wings.position.set(0, h * 0.62, -bodyRad * 0.3);
      g.add(wings);
    } else if (spec.archetype === 'knight') {
      const bladeGeo = sanitizeGeometry(THREE, new THREE.BoxGeometry(0.18, h * 0.72, 0.24));
      instanceGeos.push(bladeGeo);
      const blade = new THREE.Mesh(bladeGeo, eyeMat);
      blade.position.set(bodyRad * 1.25, h * 0.55, 0.25);
      blade.rotation.z = -0.2;
      g.add(blade);
    } else if (spec.archetype === 'caster') {
      const haloGeo = sanitizeGeometry(THREE, new THREE.TorusGeometry(bodyRad * 1.35, 0.06, 6, 18));
      instanceGeos.push(haloGeo);
      const halo = new THREE.Mesh(haloGeo, eyeMat);
      halo.position.set(0, h * 0.78, -bodyRad * 0.55);
      g.add(halo);
    }

    const eyeGeo = sanitizeGeometry(THREE, new THREE.SphereGeometry(Math.max(0.08, bodyRad * 0.16), 8, 6));
    instanceGeos.push(eyeGeo);
    for (const s of [-1, 1]) {
      const eye = new THREE.Mesh(eyeGeo, eyeMat);
      eye.position.set(s * bodyRad * 0.36, h * 0.80, bodyRad * 0.82);
      g.add(eye);
    }
    return g;
  }

  /* ----- 5. ARENA & PROGRESSION STATE ----- */
  let active = false;
  let immortal = true; // Default ON for smooth training!
  let stage = 1;
  let bestStage = 0;
  let lockMode = false;
  let lockedRosterIdx = 0;
  let killStreakInLock = 0;
  let killStreak = 0;
  let totalKills = 0;
  let totalDamageDealt = 0;
  let totalCoinsEarned = 0;
  let respawnTimer = 0;
  let arenaClock = 0;
  let savedReturnPos = { x: PORTAL_POS.x, y: portalY, z: PORTAL_POS.z + 6.5 };

  // Rolling 5-second DPS meter
  const dpsEvents = [];
  let currentDps = 0;
  let peakDps = 0;
  let dpsWindowStart = null;

  let activeEnemy = null;
  let activeInstanceMats = [];
  let activeInstanceGeos = [];
  let activeInstanceSkeletons = [];

  const enemyContainer = new THREE.Group();
  enemyContainer.name = 'TrainingArenaEnemyContainer';
  arenaGroup.add(enemyContainer);

  const _tmpEuler = new THREE.Euler(0, 0, 0, 'XYZ');
  const _tmpQuat = new THREE.Quaternion();
  const _hurtColor = new THREE.Color(0xff5272);

  function currentRosterIdx() {
    if (lockMode) return clamp(Math.floor(finite(lockedRosterIdx, 0)), 0, ROSTER_LEN - 1);
    return ((Math.max(1, stage) - 1) % ROSTER_LEN + ROSTER_LEN) % ROSTER_LEN;
  }

  function currentPrestige() {
    return Math.floor((Math.max(1, stage) - 1) / ROSTER_LEN) + 1;
  }

  function disposeActiveEnemyInstance() {
    if (activeEnemy && activeEnemy.mixer) {
      activeEnemy.mixer.stopAllAction();
      activeEnemy.mixer = null;
    }
    while (enemyContainer.children.length) {
      enemyContainer.remove(enemyContainer.children[0]);
    }
    for (let i = 0; i < activeInstanceSkeletons.length; i++) {
      if (activeInstanceSkeletons[i] && typeof activeInstanceSkeletons[i].dispose === 'function') {
        activeInstanceSkeletons[i].dispose();
      }
    }
    for (let i = 0; i < activeInstanceMats.length; i++) {
      if (activeInstanceMats[i] && typeof activeInstanceMats[i].dispose === 'function') {
        activeInstanceMats[i].dispose();
      }
    }
    for (let i = 0; i < activeInstanceGeos.length; i++) {
      if (activeInstanceGeos[i] && typeof activeInstanceGeos[i].dispose === 'function') {
        activeInstanceGeos[i].dispose();
      }
    }
    activeInstanceSkeletons = [];
    activeInstanceMats = [];
    activeInstanceGeos = [];
  }

  function clearArenaFX() {
    for (let i = 0; i < orbs.length; i++) {
      orbs[i].active = false;
      orbs[i].mesh.visible = false;
    }
    for (let i = 0; i < telegraphs.length; i++) {
      telegraphs[i].active = false;
      telegraphs[i].mesh.visible = false;
      telegraphs[i].pillar.visible = false;
    }
    chargeLane.visible = false;
    breathCone.visible = false;
    shockwave.active = false;
    shockMesh.visible = false;
  }

  function classifyBones(model) {
    const groups = {
      hips: [],
      spine: [],
      head: [],
      jaw: [],
      armL: [],
      armR: [],
      legL: [],
      legR: [],
      wingL: [],
      wingR: [],
      tail: [],
      cloth: [],
    };
    const baseQuats = new Map();
    const basePos = new Map();

    model.traverse((obj) => {
      if (!obj.isBone && obj.type !== 'Bone') return;
      const n = String(obj.name || '');
      const nl = n.toLowerCase();
      baseQuats.set(obj, obj.quaternion.clone());
      basePos.set(obj, obj.position.clone());

      // Match known dragon wing/tail bone functions (Velkhana/Red Dragon) + standard names
      if (/^(bip001_l_upperarm|larm11)_/.test(nl)) groups.armL.push(obj);
      else if (/^(bip001_r_upperarm|rarm11)_/.test(nl)) groups.armR.push(obj);
      else if (/^bip001_l_thigh_/.test(nl)) groups.legL.push(obj);
      else if (/^bip001_r_thigh_/.test(nl)) groups.legR.push(obj);
      else if (/wing.*_?l|bonefunction\.02[1-4]|leftwing/i.test(nl)) groups.wingL.push(obj);
      else if (/wing.*_?r|bonefunction\.02[5-8]|rightwing/i.test(nl)) groups.wingR.push(obj);
      else if (/tail|stinger|bonefunction\.14[0-9]|underspine/i.test(nl)) groups.tail.push(obj);
      else if (/jaw|mandible/i.test(nl)) groups.jaw.push(obj);
      else if (/head|neck|bonefunction\.003|bonefunction\.10[0-3]/i.test(nl)) groups.head.push(obj);
      else if (/hips?|pelvis|waist|bonefunction\.000/i.test(nl)) groups.hips.push(obj);
      else if (/spine|chest|abdomen|bonefunction\.00[12]/i.test(nl)) groups.spine.push(obj);
      else if (/(?:upperarm|arm|shoulder|forearm|elbow|hand|wrist).*?(?:_?l\b|l$|\.l)/i.test(nl) || /arm_l|arml|handl|shoulderl/i.test(nl)) groups.armL.push(obj);
      else if (/(?:upperarm|arm|shoulder|forearm|elbow|hand|wrist).*?(?:_?r\b|r$|\.r)/i.test(nl) || /arm_r|armr|handr|shoulderr/i.test(nl)) groups.armR.push(obj);
      else if (/(?:thigh|shin|calf|leg|spleg|spknee|hip).*?(?:_?l\b|l$|\.l)/i.test(nl) || /leg_l|legl|thighl|shinl/i.test(nl)) groups.legL.push(obj);
      else if (/(?:thigh|shin|calf|leg|spleg|spknee|hip).*?(?:_?r\b|r$|\.r)/i.test(nl) || /leg_r|legr|thighr|shinr/i.test(nl)) groups.legR.push(obj);
      else if (/coat|skirt|hair|cape|tasset|hat/i.test(nl)) groups.cloth.push(obj);
    });

    return { groups, baseQuats, basePos };
  }

  function applyBoneDelta(bone, baseQuats, rx, ry, rz) {
    if (!bone) return;
    const bq = baseQuats.get(bone);
    if (bq) bone.quaternion.copy(bq);
    else bone.quaternion.identity();
    _tmpEuler.set(finite(rx, 0), finite(ry, 0), finite(rz, 0), 'XYZ');
    _tmpQuat.setFromEuler(_tmpEuler);
    bone.quaternion.multiply(_tmpQuat);
  }

  function attachEnemyVisual(enemy) {
    // Cleanly dispose any previous instance materials/skeletons before re-attaching
    if (enemy.mixer) {
      enemy.mixer.stopAllAction();
      enemy.mixer = null;
    }
    while (enemy.visualRoot.children.length) {
      enemy.visualRoot.remove(enemy.visualRoot.children[0]);
    }
    for (let i = 0; i < activeInstanceSkeletons.length; i++) {
      if (activeInstanceSkeletons[i] && typeof activeInstanceSkeletons[i].dispose === 'function') {
        activeInstanceSkeletons[i].dispose();
      }
    }
    for (let i = 0; i < activeInstanceMats.length; i++) {
      if (activeInstanceMats[i] && typeof activeInstanceMats[i].dispose === 'function') {
        activeInstanceMats[i].dispose();
      }
    }
    for (let i = 0; i < activeInstanceGeos.length; i++) {
      if (activeInstanceGeos[i] && typeof activeInstanceGeos[i].dispose === 'function') {
        activeInstanceGeos[i].dispose();
      }
    }
    activeInstanceSkeletons = [];
    activeInstanceMats = [];
    activeInstanceGeos = [];
    enemy.materials = [];

    const spec = enemy.spec;
    const cached = templateCache[spec.id];
    const normWrap = new THREE.Group();
    normWrap.name = `NormWrap_${spec.id}`;

    let model;
    if (cached && cached.scene) {
      const cloned = cloneSkinnedHierarchy(THREE, cached.scene);
      model = cloned.clone;
      if (spec.modelYaw) model.rotation.y += spec.modelYaw;
      activeInstanceSkeletons.push(...cloned.skeletons);
      enemy.usingGlb = true;

      // Filter known exporter quirks & clone materials cleanly for per-instance hurt flash
      model.traverse((obj) => {
        if (!obj.isMesh && !obj.isSkinnedMesh) return;
        const mats = Array.isArray(obj.material) ? obj.material : obj.material ? [obj.material] : [];
        if (spec.id === 'deep_sea_king') {
          const m0 = mats[0];
          if (m0 && (m0.opacity === 0 || /^(face_old|face[12]Shape)/.test(String(m0.name || '')))) {
            obj.visible = false;
            return;
          }
        }
        obj.castShadow = true;
        obj.receiveShadow = true;
        obj.frustumCulled = false;

        for (let i = 0; i < mats.length; i++) {
          const m = mats[i];
          if (!m) continue;
          const cm = m.clone();
          if (spec.id === 'xeno_raven') {
            cm.color.multiplyScalar(2.4);
            // Keep the dark carapace readable against the night sky.
            cm.metalness = 0.26;
          }
          // Calibrate dark PBR boss materials so details read vividly under twilight colosseum lighting
          if (typeof cm.roughness === 'number') cm.roughness = clamp(cm.roughness, 0.34, 0.78);
          if (typeof cm.metalness === 'number') cm.metalness = clamp(cm.metalness, 0, 0.58);
          if (cm.emissive) {
            const emSum = cm.emissive.r + cm.emissive.g + cm.emissive.b;
            if (!cm.emissiveMap && emSum < 0.14) {
              if (cm.map) {
                cm.emissiveMap = cm.map;
                cm.emissive.setHex(0x64748e);
                cm.emissiveIntensity = 0.36;
              } else {
                cm.emissive.setHex(0x28344c);
                cm.emissiveIntensity = 0.28;
              }
            }
            if (spec.id === 'xeno_raven') {
              cm.emissive.setHex(0x69dfca);
              cm.emissiveIntensity = 0.48;
            }
            cm.userData.baseEmissive = cm.emissive.clone();
          }
          cm.userData.baseEmissiveIntensity = Number.isFinite(cm.emissiveIntensity) ? cm.emissiveIntensity : 0;
          activeInstanceMats.push(cm);
          enemy.materials.push(cm);
          if (Array.isArray(obj.material)) obj.material[i] = cm;
          else obj.material = cm;
        }
      });

      normWrap.add(model);
      // The bind pose is identical on respawn. Measure its skinned vertices only once.
      if (!cached.fit) {
        normWrap.updateMatrixWorld(true);
        for (const skeleton of cloned.skeletons) skeleton.update?.();
        const bbox = new THREE.Box3().setFromObject(normWrap, true);
        const sizeY = bbox.max.y - bbox.min.y;
        if (Number.isFinite(sizeY) && sizeY > 1e-4) {
          const scale = spec.h / sizeY;
          cached.fit = { scale, offsetY: -bbox.min.y * scale };
        }
      }
      if (cached.fit) {
        normWrap.scale.setScalar(cached.fit.scale);
        normWrap.position.y = cached.fit.offsetY;
        normWrap.updateMatrixWorld(true);
      }

      if (cached.animations && cached.animations.length > 0 && typeof THREE.AnimationMixer === 'function') {
        enemy.mixer = new THREE.AnimationMixer(model);
        const action = enemy.mixer.clipAction(cached.animations[0]);
        if (action) action.play();
      }
    } else {
      model = buildFallbackMesh(spec, activeInstanceMats, activeInstanceGeos);
      enemy.usingGlb = false;
      enemy.materials.push(...activeInstanceMats);
      normWrap.add(model);
    }

    const boneInfo = classifyBones(model);
    enemy.boneGroups = boneInfo.groups;
    enemy.baseQuats = boneInfo.baseQuats;
    enemy.basePos = boneInfo.basePos;
    enemy.normWrap = normWrap;
    enemy.baseNormY = normWrap.position.y;
    enemy.visualRoot.add(normWrap);
  }

  function spawnCurrentEnemy(silent = false) {
    clearArenaFX();
    disposeActiveEnemyInstance();
    respawnTimer = 0;
    summonBeam.visible = false;
    sigilOuter.scale.setScalar(1);
    sigilInner.scale.setScalar(1);

    const rIdx = currentRosterIdx();
    const spec = TRAINING_ROSTER[rIdx];
    const scaled = computeScaling(spec, stage, lockMode, killStreakInLock);

    sigilTargetColor.setHex(spec.auraHex);
    arenaLight.color.setHex(spec.auraHex);

    const visualRoot = new THREE.Group();
    visualRoot.name = `TrainingEnemy_${spec.id}_S${scaled.stage}`;
    visualRoot.position.set(0, spec.hoverHeight, ENEMY_SPAWN_OFFSET_Z);
    enemyContainer.add(visualRoot);

    activeEnemy = {
      rosterIdx: rIdx,
      spec,
      stage: scaled.stage,
      prestige: scaled.prestige,
      powerMult: scaled.powerMult,
      hp: scaled.maxHp,
      maxHp: scaled.maxHp,
      displayHp: scaled.maxHp,
      atk: scaled.atk,
      speed: spec.speed * scaled.speedMult,
      hitRadius: spec.hitRadius,
      hoverHeight: spec.hoverHeight,
      lx: 0,
      ly: spec.hoverHeight,
      lz: ENEMY_SPAWN_OFFSET_Z,
      pos: new THREE.Vector3(ARENA_POS.x, ARENA_POS.y + spec.hoverHeight, ARENA_POS.z + ENEMY_SPAWN_OFFSET_Z),
      yaw: 0,
      alive: true,
      hurtFlash: 0,
      usingGlb: false,
      mixer: null,
      eclipse: false,

      // AI state machine
      aiState: 'chase',
      aiT: 0,
      aiCd: 1.55,
      attackIndex: 0,
      actionFired: false,
      dashDirX: 0,
      dashDirZ: 1,
      hitDone: false,
      breathTickAcc: 0,
      breathBaseYaw: 0,
      leapStartX: 0,
      leapStartZ: 0,
      leapTargetX: 0,
      leapTargetZ: 0,

      // Animation state
      animPhase: 0,
      flapPhase: 0,
      flapAmp: 0.22,
      breathBlend: 0,
      recoil: 0,
      hoverTime: 0,
      moveBlend: 0,
      visualRoot,
      normWrap: null,
      baseNormY: 0,
      boneGroups: null,
      baseQuats: null,
      basePos: null,
      materials: [],
    };

    attachEnemyVisual(activeEnemy);

    // A locked duel only needs the current template, even after a kill.
    preloadTemplateByIndex(rIdx);
    if (!lockMode) preloadTemplateByIndex((rIdx + 1) % ROSTER_LEN);

    if (typeof burst === 'function') {
      burst(activeEnemy.pos.x, activeEnemy.pos.y + spec.h * 0.5, activeEnemy.pos.z, 26, spec.auraHex, 8, 3);
    }
    if (!silent && typeof onToast === 'function') {
      const lockTag = lockMode && killStreakInLock > 0 ? ` · Cấp Mạnh Hóa +${killStreakInLock}` : '';
      onToast(`⚔️ Tầng ${scaled.stage} (Vòng ${scaled.prestige}) · ${spec.name}${lockTag}`);
    }
  }

  /* ----- 6. FX SPAWNERS & PLAYER HIT HELPER ----- */

  function spawnArcaneOrb(lx, ly, lz, dirX, dirZ, dmg, colorHex) {
    const slot = orbs.find((o) => !o.active);
    if (!slot) return;
    const len = Math.hypot(dirX, dirZ) || 1;
    slot.active = true;
    slot.colorHex = colorHex;
    slot.coreMat.color.setHex(colorHex);
    slot.haloMat.color.setHex(0xffffff);
    slot.pos.set(lx, ly, lz);
    slot.vel.set((dirX / len) * slot.speed, 0, (dirZ / len) * slot.speed);
    slot.life = 4.0;
    slot.dmg = dmg;
    slot.mesh.position.copy(slot.pos);
    slot.mesh.visible = true;
  }

  function spawnTelegraphRing(lx, lz, radius, chargeDur, dmg, colorHex, label) {
    const slot = telegraphs.find((tg) => !tg.active);
    if (!slot) return;
    slot.active = true;
    slot.lx = lx;
    slot.lz = lz;
    slot.radius = radius;
    slot.t = 0;
    slot.chargeDur = chargeDur;
    slot.blastDur = 0.42;
    slot.detonated = false;
    slot.dmg = dmg;
    slot.colorHex = colorHex;
    slot.label = label || 'Vòng Năng Lượng';
    slot.rMat.color.setHex(colorHex);
    slot.dMat.color.setHex(colorHex);
    slot.pMat.color.setHex(colorHex);
    slot.mesh.position.set(lx, 0.06, lz);
    slot.ring.scale.setScalar(radius);
    slot.disc.scale.setScalar(0.1);
    slot.pillar.visible = false;
    slot.pillar.scale.set(radius * 0.72, 1, radius * 0.72);
    slot.mesh.visible = true;
  }

  function triggerShockwave(lx, lz, maxR, dmg, colorHex, label) {
    shockwave.active = true;
    shockwave.lx = lx;
    shockwave.lz = lz;
    shockwave.r = 1.4;
    shockwave.maxR = maxR;
    shockwave.t = 0;
    shockwave.hitDone = false;
    shockwave.dmg = dmg;
    shockwave.label = label || 'Sóng Địa Chấn';
    shockMat.color.setHex(colorHex);
    shockMesh.position.set(lx, 0.14, lz);
    shockMesh.scale.setScalar(1.4);
    shockMesh.visible = true;
  }

  function dealPlayerDamage(amount, sourceLabel) {
    if (!active || amount <= 0) return;
    if (immortal) {
      // Immortal training mode: show subtle guard feedback without hurting player!
      if (typeof burst === 'function' && P?.pos) {
        burst(P.pos.x, P.pos.y + 1.2, P.pos.z, 8, 0x6ef096, 4, 1);
      }
      if (typeof addShake === 'function') addShake(0.10);
      return;
    }
    if (typeof onPlayerHit === 'function') {
      onPlayerHit(amount, {
        source: sourceLabel,
        stage,
        prestige: currentPrestige(),
        enemyId: activeEnemy?.spec?.id || null,
        enemyName: activeEnemy?.spec?.name || null,
      });
    }
  }

  /* ----- 7. PROCEDURAL ANIMATION ENGINE ----- */

  // Match the release of each pose to its existing AI damage or cast time.
  const releaseTime = {
    lunge_claw: 0.34, pounce: 0.78, hex_orbs: 0.40, hex_rings: 0.34, blink: 0.30,
    cleave: 0.48, rush_charge: 0.82, slam_ring: 0.84, breath_cone: 0.65,
    dive_slam: 0.96, tail_sweep: 0.42,
  };

  function animateEnemy(e, dt, t) {
    if (e.mixer) {
      e.mixer.update(dt);
    }

    const arch = e.spec.archetype;
    const impact = releaseTime[e.aiState] || 0;
    const release = impact ? smoothstep(impact - 0.18, impact, e.aiT) : 0;
    const wind = impact ? smoothstep(0, impact - 0.18, e.aiT) * (1 - release) : 0;
    const atkWave = release * (1 - smoothstep(impact, impact + 0.34, e.aiT));
    const rate = lerp(2.6 + e.moveBlend * 4.4, 7.2, wind + atkWave);
    e.animPhase += dt * rate;
    const ph = e.animPhase;
    const hurt = e.recoil = damp(e.recoil, e.hurtFlash, 22, dt);

    // Whole-body dynamic squash/stretch, breathing & hover motion (animates even unrigged models!)
    if (e.normWrap) {
      const breath = 1 + Math.sin(t * 2.8) * 0.018;
      const lungePitch = e.moveBlend * 0.05 - wind * 0.075 + atkWave * 0.14;
      const swayRoll = Math.sin(ph) * (0.045 * e.moveBlend + (arch === 'beast' ? 0.03 : 0.015));
      const twist = arch === 'knight' ? -0.20 * wind + 0.27 * atkWave : 0;
      // Tilt about the grounded feet, independent of the source model's pivot.
      e.visualRoot.rotation.set(lungePitch - hurt * 0.14, e.yaw + twist, swayRoll, 'YXZ');
      e.normWrap.position.y = e.baseNormY + (arch === 'caster' ? 0 : Math.sin(ph) ** 2 * 0.08 * e.moveBlend);
      e.visualRoot.scale.set(1, breath, 1);
    }

    if (e.mixer || !e.boneGroups || !e.baseQuats) return;

    const g = e.boneGroups;
    const bq = e.baseQuats;
    const stride = 0.34 * e.moveBlend;
    const swing = Math.sin(ph) * stride;

    // Spine & Hips breathing + combat torso twist
    for (let i = 0; i < g.hips.length; i++) {
      applyBoneDelta(g.hips[i], bq, 0.05 * e.moveBlend - hurt * 0.1, Math.sin(ph) * 0.08 * e.moveBlend, 0);
    }
    for (let i = 0; i < g.spine.length; i++) {
      const w = i === 0 ? 1 : 0.65;
      applyBoneDelta(g.spine[i], bq, (0.04 + atkWave * 0.18 - hurt * 0.1) * w, (-Math.sin(ph) * 0.08 * e.moveBlend + atkWave * 0.16) * w, 0);
    }

    // Head & Jaw roar
    for (let i = 0; i < g.head.length; i++) {
      applyBoneDelta(g.head[i], bq, -0.04 - hurt * 0.15 + atkWave * 0.12, Math.sin(t * 1.4) * 0.09, 0);
    }
    e.breathBlend = damp(e.breathBlend, e.aiState === 'breath_cone' ? 1 : 0, 12, dt);
    for (let i = 0; i < g.jaw.length; i++) {
      const roarOpen = lerp(atkWave * 0.22 + Math.max(0, Math.sin(t * 2.1)) * 0.06, 0.38, e.breathBlend);
      applyBoneDelta(g.jaw[i], bq, roarOpen, 0, 0);
    }

    // Arms (battle stance, walk swing, cleave/cast)
    for (let i = 0; i < g.armL.length; i++) {
      const castRaise = arch === 'caster' ? -0.52 * (wind + atkWave) : -atkWave * 0.42;
      applyBoneDelta(g.armL[i], bq, swing * 0.55 + castRaise, 0, -0.08);
    }
    for (let i = 0; i < g.armR.length; i++) {
      const slashRaise = arch === 'knight' ? -0.65 * wind + 0.50 * atkWave : -atkWave * 0.55;
      applyBoneDelta(g.armR[i], bq, -swing * 0.55 + slashRaise, 0, 0.08);
    }

    // Bipedal / spider legs
    for (let i = 0; i < g.legL.length; i++) {
      const alt = i % 2 === 0 ? 1 : -1;
      applyBoneDelta(g.legL[i], bq, -swing * alt, 0, 0);
    }
    for (let i = 0; i < g.legR.length; i++) {
      const alt = i % 2 === 0 ? 1 : -1;
      applyBoneDelta(g.legR[i], bq, swing * alt, 0, 0);
    }

    // Dragon wings (sinuous aerodynamic wingbeat)
    const flapFreq = e.aiState === 'dive_slam' ? 8.5 : e.aiState === 'breath_cone' ? 5.2 : 3.2;
    e.flapPhase += flapFreq * dt;
    e.flapAmp = damp(e.flapAmp, e.aiState === 'dive_slam' ? 0.42 : 0.22, 9, dt);
    for (let i = 0; i < g.wingL.length; i++) {
      const lag = i * 0.35;
      const wAng = Math.sin(e.flapPhase - lag) * e.flapAmp;
      applyBoneDelta(g.wingL[i], bq, 0, 0, wAng);
    }
    for (let i = 0; i < g.wingR.length; i++) {
      const lag = i * 0.35;
      const wAng = Math.sin(e.flapPhase - lag) * e.flapAmp;
      applyBoneDelta(g.wingR[i], bq, 0, 0, -wAng);
    }

    // Serpentine tail S-wave (Miia, Black Dragon, Aldrich, Red Dragon, Velkhana, The Monster)
    for (let i = 0; i < g.tail.length; i++) {
      const wave = Math.sin(t * 3.4 - i * 0.52) * (0.14 + 0.05 * e.moveBlend);
      applyBoneDelta(g.tail[i], bq, 0.03 * Math.cos(t * 2.5 - i * 0.4), wave, 0);
    }

    // Cloth / coat / hair flutter
    for (let i = 0; i < g.cloth.length; i++) {
      applyBoneDelta(g.cloth[i], bq, 0.08 + Math.sin(t * 3.8 + i) * 0.08, 0, Math.cos(t * 3.2 + i) * 0.06);
    }
  }

  /* ----- 8. 4 COMBAT AI ARCHETYPES (BEAST, CASTER, KNIGHT, DRAGON) ----- */

  function updateLeap(e, dt, takeoff, height, floorY) {
    if (e.hitDone) return;
    e.moveBlend = damp(e.moveBlend, 0, 8, dt);
    const dx = e.leapTargetX - e.leapStartX;
    const dz = e.leapTargetZ - e.leapStartZ;
    if (dx * dx + dz * dz > 0.001) {
      e.yaw = turnToward(e.yaw, Math.atan2(dx, dz), dt * 6);
    }
    if (e.aiT < takeoff) {
      e.ly = damp(e.ly, floorY, 22, dt);
      return;
    }
    // Clamp the first frame past touchdown to the exact telegraphed location.
    const u = clamp((e.aiT - takeoff) / (releaseTime[e.aiState] - takeoff), 0, 1);
    const travel = smoothstep(0, 1, u);
    e.lx = e.leapStartX + dx * travel;
    e.lz = e.leapStartZ + dz * travel;
    e.ly = floorY + 4 * u * (1 - u) * height;
  }

  function updateBeastAI(e, dt, plx, plz) {
    const dx = plx - e.lx;
    const dz = plz - e.lz;
    const dist = Math.hypot(dx, dz) || 0.001;
    const aimYaw = Math.atan2(dx, dz);

    e.aiT += dt;
    e.aiCd = Math.max(0, e.aiCd - dt);

    if (e.aiState === 'chase') {
      e.yaw = turnToward(e.yaw, aimYaw, dt * 5.6);
      e.ly = e.hoverHeight;
      if (dist > e.hitRadius + 1.5) {
        e.lx += (dx / dist) * e.speed * dt;
        e.lz += (dz / dist) * e.speed * dt;
        e.moveBlend = damp(e.moveBlend, 1, 7, dt);
      } else {
        e.moveBlend = damp(e.moveBlend, 0.12, 8, dt);
      }
      if (e.aiCd <= 0) {
        e.aiState = (dist > 6.5 || e.attackIndex % 2 === 1) ? 'pounce' : 'lunge_claw';
        e.attackIndex++;
        e.aiT = 0;
        e.actionFired = false;
        e.hitDone = false;
        e.dashDirX = dx / dist;
        e.dashDirZ = dz / dist;
        e.leapStartX = e.lx;
        e.leapStartZ = e.lz;
        e.leapTargetX = clamp(plx, -ARENA_RADIUS + 5, ARENA_RADIUS - 5);
        e.leapTargetZ = clamp(plz, -ARENA_RADIUS + 5, ARENA_RADIUS - 5);
      }
    } else if (e.aiState === 'lunge_claw') {
      if (e.aiT < 0.34) {
        e.yaw = turnToward(e.yaw, aimYaw, dt * 6.0);
        e.dashDirX = Math.sin(e.yaw);
        e.dashDirZ = Math.cos(e.yaw);
        e.moveBlend = damp(e.moveBlend, 0.15, 8, dt);
      } else if (e.aiT < 0.68) {
        e.moveBlend = damp(e.moveBlend, 1, 18, dt);
        e.lx += e.dashDirX * (e.speed * 2.4) * dt;
        e.lz += e.dashDirZ * (e.speed * 2.4) * dt;
        if (!e.hitDone && Math.hypot(plx - e.lx, plz - e.lz) < e.hitRadius + 2.0) {
          e.hitDone = true;
          dealPlayerDamage(e.atk, `${e.spec.name} · Trảo Kích`);
          if (typeof burst === 'function') {
            burst(ARENA_POS.x + e.lx + e.dashDirX * 1.5, ARENA_POS.y + 1.4, ARENA_POS.z + e.lz + e.dashDirZ * 1.5, 14, e.spec.auraHex, 6, 2);
          }
        }
      } else {
        e.aiState = 'chase';
        e.aiT = 0;
        e.aiCd = 1.15;
      }
    } else if (e.aiState === 'pounce') {
      if (!e.actionFired) {
        e.actionFired = true;
        spawnTelegraphRing(e.leapTargetX, e.leapTargetZ, 4.6, 0.78, Math.round(e.atk * 1.25), e.spec.auraHex, `${e.spec.name} · Vồ Chấn Động`);
      }
      updateLeap(e, dt, 0.18, 2.1, e.hoverHeight);
      if (e.aiT > releaseTime.pounce) {
        if (!e.hitDone) {
          e.hitDone = true;
          triggerShockwave(e.lx, e.lz, 11.0, e.atk, e.spec.auraHex, `${e.spec.name} · Sóng Vồ`);
          if (typeof addShake === 'function') addShake(0.38);
          if (typeof burst === 'function') {
            burst(ARENA_POS.x + e.lx, ARENA_POS.y + 0.5, ARENA_POS.z + e.lz, 20, e.spec.auraHex, 8, 3);
          }
        }
      }
      if (e.aiT >= 1.28) {
        e.ly = e.hoverHeight;
        e.aiState = 'chase';
        e.aiT = 0;
        e.aiCd = 1.35;
      }
    }
  }

  function updateCasterAI(e, dt, plx, plz) {
    const dx = plx - e.lx;
    const dz = plz - e.lz;
    const dist = Math.hypot(dx, dz) || 0.001;
    const aimYaw = Math.atan2(dx, dz);
    e.yaw = turnToward(e.yaw, aimYaw, dt * 5.0);

    // Gwyndolin's second phase opens with a marked blast, then casts faster.
    if (e.spec.finalBoss && !e.eclipse && e.hp <= e.maxHp * 0.5) {
      e.eclipse = true;
      spawnTelegraphRing(plx, plz, 6.5, 1.45, Math.round(e.atk * 1.5), e.spec.auraHex, 'Nhật Thực');
      onToast?.('☀ Dark Sun Gwyndolin · Nhật Thực! Rời khỏi vòng sáng!');
    }

    e.aiT += dt;
    e.aiCd = Math.max(0, e.aiCd - dt * (e.eclipse ? 1.6 : 1));
    e.hoverTime += dt;
    e.ly = e.hoverHeight + Math.sin(e.hoverTime * 2.8) * 0.20;

    if (e.aiState === 'chase') {
      const orbDir = e.attackIndex % 2 === 0 ? 1 : -1;
      let vx = 0, vz = 0;
      if (dist > 16.5) {
        vx = (dx / dist) * e.speed;
        vz = (dz / dist) * e.speed;
      } else if (dist < 8.0) {
        vx = -(dx / dist) * e.speed * 0.72;
        vz = -(dz / dist) * e.speed * 0.72;
      }
      vx += (-dz / dist) * orbDir * e.speed * 0.48;
      vz += (dx / dist) * orbDir * e.speed * 0.48;
      e.lx += vx * dt;
      e.lz += vz * dt;
      e.moveBlend = damp(e.moveBlend, 1, 6, dt);

      if (e.aiCd <= 0) {
        e.aiState = ['hex_orbs', 'hex_rings', 'blink'][e.attackIndex % 3];
        e.attackIndex++;
        e.aiT = 0;
        e.actionFired = false;
      }
    } else if (e.aiState === 'hex_orbs') {
      e.moveBlend = damp(e.moveBlend, 0.2, 6, dt);
      if (!e.actionFired && e.aiT >= 0.40) {
        e.actionFired = true;
        const baseA = Math.atan2(dx, dz);
        const wings = e.eclipse ? 3 : e.spec.finalBoss ? 2 : 1;
        for (let i = -wings; i <= wings; i++) {
          const a = baseA + i * 0.32;
          spawnArcaneOrb(e.lx + Math.sin(a) * 1.6, Math.min(2.2, e.spec.h * 0.65), e.lz + Math.cos(a) * 1.6, Math.sin(a), Math.cos(a), e.atk, e.spec.auraHex);
        }
        if (typeof burst === 'function') {
          burst(ARENA_POS.x + e.lx, ARENA_POS.y + 1.8, ARENA_POS.z + e.lz, 14, e.spec.auraHex, 6, 2);
        }
      }
      if (e.aiT >= 1.1) {
        e.aiState = 'chase';
        e.aiT = 0;
        e.aiCd = 1.35;
      }
    } else if (e.aiState === 'hex_rings') {
      e.moveBlend = damp(e.moveBlend, 0.15, 6, dt);
      if (!e.actionFired && e.aiT >= 0.34) {
        e.actionFired = true;
        spawnTelegraphRing(plx, plz, 4.4, 1.0, Math.round(e.atk * 1.25), e.spec.auraHex, `${e.spec.name} · Ma Trận Phán Quyết`);
        const flankA = Math.atan2(dz, dx) + 1.18;
        spawnTelegraphRing(
          clamp(plx + Math.cos(flankA) * 5.8, -ARENA_RADIUS + 5, ARENA_RADIUS - 5),
          clamp(plz + Math.sin(flankA) * 5.8, -ARENA_RADIUS + 5, ARENA_RADIUS - 5),
          3.8,
          1.18,
          e.atk,
          e.spec.auraHex,
          `${e.spec.name} · Ma Trận Dư Chấn`
        );
      }
      if (e.aiT >= 1.2) {
        e.aiState = 'chase';
        e.aiT = 0;
        e.aiCd = 1.45;
      }
    } else if (e.aiState === 'blink') {
      e.moveBlend = damp(e.moveBlend, 0.1, 8, dt);
      if (!e.actionFired && e.aiT >= 0.30) {
        e.actionFired = true;
        if (typeof burst === 'function') {
          burst(ARENA_POS.x + e.lx, ARENA_POS.y + 1.6, ARENA_POS.z + e.lz, 16, e.spec.auraHex, 7, 2);
        }
        const angle = Math.atan2(e.lz - plz, e.lx - plx) + 1.7;
        e.lx = clamp(plx + Math.cos(angle) * 13.5, -ARENA_RADIUS + 6, ARENA_RADIUS - 6);
        e.lz = clamp(plz + Math.sin(angle) * 13.5, -ARENA_RADIUS + 6, ARENA_RADIUS - 6);
        const ndx = plx - e.lx, ndz = plz - e.lz;
        e.yaw = Math.atan2(ndx, ndz);
        spawnArcaneOrb(e.lx, 1.85, e.lz, ndx, ndz, e.atk, e.spec.auraHex);
        if (typeof burst === 'function') {
          burst(ARENA_POS.x + e.lx, ARENA_POS.y + 1.6, ARENA_POS.z + e.lz, 18, e.spec.auraHex, 7, 2);
        }
      }
      if (e.aiT >= 0.82) {
        e.aiState = 'chase';
        e.aiT = 0;
        e.aiCd = 1.15;
      }
    }
  }

  function updateKnightAI(e, dt, plx, plz) {
    const dx = plx - e.lx;
    const dz = plz - e.lz;
    const dist = Math.hypot(dx, dz) || 0.001;
    const aimYaw = Math.atan2(dx, dz);

    e.aiT += dt;
    e.aiCd = Math.max(0, e.aiCd - dt);

    if (e.aiState === 'chase') {
      e.yaw = turnToward(e.yaw, aimYaw, dt * 4.4);
      e.ly = 0;
      if (dist > e.hitRadius + 1.8) {
        e.lx += (dx / dist) * e.speed * dt;
        e.lz += (dz / dist) * e.speed * dt;
        e.moveBlend = damp(e.moveBlend, 1, 6, dt);
      } else {
        e.moveBlend = damp(e.moveBlend, 0.1, 8, dt);
      }
      if (e.aiCd <= 0) {
        let next = 'cleave';
        if (dist > 7.5) next = e.attackIndex % 2 === 0 ? 'rush_charge' : 'slam_ring';
        else next = e.attackIndex % 3 === 2 ? 'slam_ring' : 'cleave';
        e.attackIndex++;
        e.aiState = next;
        e.aiT = 0;
        e.actionFired = false;
        e.hitDone = false;
        e.dashDirX = dx / dist;
        e.dashDirZ = dz / dist;
        e.leapStartX = e.lx;
        e.leapStartZ = e.lz;
        e.leapTargetX = clamp(plx, -ARENA_RADIUS + 5, ARENA_RADIUS - 5);
        e.leapTargetZ = clamp(plz, -ARENA_RADIUS + 5, ARENA_RADIUS - 5);
      }
    } else if (e.aiState === 'cleave') {
      e.moveBlend = damp(e.moveBlend, 0.1, 8, dt);
      e.yaw = turnToward(e.yaw, aimYaw, dt * 3.8);
      if (!e.actionFired && e.aiT >= 0.48) {
        e.actionFired = true;
        if (dist < e.hitRadius + 2.8) {
          dealPlayerDamage(e.atk, `${e.spec.name} · Trảm Kích`);
          if (typeof addShake === 'function') addShake(0.35);
        }
        if (typeof burst === 'function') {
          burst(ARENA_POS.x + e.lx + Math.sin(e.yaw) * 2.2, ARENA_POS.y + 1.5, ARENA_POS.z + e.lz + Math.cos(e.yaw) * 2.2, 16, e.spec.auraHex, 7, 2);
        }
      }
      if (e.aiT >= 1.05) {
        e.aiState = 'chase';
        e.aiT = 0;
        e.aiCd = 1.2;
      }
    } else if (e.aiState === 'rush_charge') {
      if (e.aiT < 0.82) {
        e.moveBlend = damp(e.moveBlend, 0, 8, dt);
        e.yaw = turnToward(e.yaw, aimYaw, dt * 3.2);
        e.dashDirX = Math.sin(e.yaw);
        e.dashDirZ = Math.cos(e.yaw);
        chargeLane.visible = true;
        chargeLane.position.set(e.lx, 0.07, e.lz);
        chargeLane.rotation.y = e.yaw;
        laneMat.color.setHex(e.spec.auraHex);
        laneMat.opacity = 0.16 + Math.sin(e.aiT * 18) * 0.06;
      } else if (e.aiT < 1.68) {
        chargeLane.visible = false;
        e.moveBlend = damp(e.moveBlend, 1, 18, dt);
        e.lx += e.dashDirX * 22.0 * dt;
        e.lz += e.dashDirZ * 22.0 * dt;
        if (!e.hitDone && Math.hypot(plx - e.lx, plz - e.lz) < e.hitRadius + 1.4) {
          e.hitDone = true;
          dealPlayerDamage(Math.round(e.atk * 1.3), `${e.spec.name} · Xung Phong Phá Trận`);
          if (typeof addShake === 'function') addShake(0.45);
        }
      } else {
        chargeLane.visible = false;
        e.aiState = 'chase';
        e.aiT = 0;
        e.aiCd = 1.45;
      }
    } else if (e.aiState === 'slam_ring') {
      if (!e.actionFired) {
        e.actionFired = true;
        spawnTelegraphRing(e.leapTargetX, e.leapTargetZ, 5.2, 0.84, Math.round(e.atk * 1.35), e.spec.auraHex, `${e.spec.name} · Nghiền Nát`);
      }
      updateLeap(e, dt, 0.20, 2.8, 0);
      if (e.aiT > releaseTime.slam_ring) {
        if (!e.hitDone) {
          e.hitDone = true;
          triggerShockwave(e.lx, e.lz, 14.0, e.atk, e.spec.auraHex, `${e.spec.name} · Sóng Địa Chấn`);
          if (typeof addShake === 'function') addShake(0.55);
          if (typeof burst === 'function') {
            burst(ARENA_POS.x + e.lx, ARENA_POS.y + 0.6, ARENA_POS.z + e.lz, 26, e.spec.auraHex, 10, 3);
          }
        }
      }
      if (e.aiT >= 1.42) {
        e.ly = 0;
        e.aiState = 'chase';
        e.aiT = 0;
        e.aiCd = 1.5;
      }
    }
  }

  function updateDragonAI(e, dt, plx, plz) {
    const dx = plx - e.lx;
    const dz = plz - e.lz;
    const dist = Math.hypot(dx, dz) || 0.001;
    const aimYaw = Math.atan2(dx, dz);
    const breathHex = e.spec.iceBreath ? 0x62e8ff : 0xff6a24;

    e.aiT += dt;
    e.aiCd = Math.max(0, e.aiCd - dt);

    if (e.aiState === 'chase') {
      e.yaw = turnToward(e.yaw, aimYaw, dt * 3.6);
      e.ly = damp(e.ly, 0.125 * (1 - Math.cos(arenaClock * 2.4)), 12, dt);
      if (dist > e.hitRadius + 3.2) {
        e.lx += (dx / dist) * e.speed * dt;
        e.lz += (dz / dist) * e.speed * dt;
        e.moveBlend = damp(e.moveBlend, 1, 5, dt);
      } else {
        e.moveBlend = damp(e.moveBlend, 0.15, 6, dt);
      }
      if (e.aiCd <= 0) {
        const next = dist < 6.0 && e.attackIndex % 3 === 2
          ? 'tail_sweep'
          : (e.attackIndex % 2 === 0 ? 'breath_cone' : 'dive_slam');
        e.attackIndex++;
        e.aiState = next;
        e.aiT = 0;
        e.actionFired = false;
        e.hitDone = false;
        e.breathTickAcc = 0;
        e.breathBaseYaw = aimYaw;
        e.leapStartX = e.lx;
        e.leapStartZ = e.lz;
        e.leapTargetX = clamp(plx, -ARENA_RADIUS + 6, ARENA_RADIUS - 6);
        e.leapTargetZ = clamp(plz, -ARENA_RADIUS + 6, ARENA_RADIUS - 6);
      }
    } else if (e.aiState === 'breath_cone') {
      e.moveBlend = damp(e.moveBlend, 0.1, 6, dt);
      breathCone.visible = true;
      breathCone.position.set(e.lx, 0.10, e.lz);
      breathMat.color.setHex(breathHex);

      if (e.aiT < 0.65) {
        // Telegraph inhale before sweeping breath!
        e.breathBaseYaw = turnToward(e.breathBaseYaw, aimYaw, dt * 3.0);
        e.yaw = turnToward(e.yaw, e.breathBaseYaw - 0.52, dt * 7.5);
        breathCone.rotation.y = e.yaw;
        breathMat.opacity = 0.16 + Math.sin(e.aiT * 18) * 0.06;
      } else if (e.aiT < 2.05) {
        // Sweep fiery/icy breath across 60° arc
        const u = clamp((e.aiT - 0.65) / 1.40, 0, 1);
        e.yaw = lerp(e.breathBaseYaw - 0.52, e.breathBaseYaw + 0.52, u);
        breathCone.rotation.y = e.yaw;
        breathMat.opacity = 0.28;
        e.breathTickAcc += dt;
        if (e.breathTickAcc >= 0.28) {
          e.breathTickAcc = 0;
          const toPlayer = Math.atan2(plx - e.lx, plz - e.lz);
          const ang = Math.abs(wrapAngle(toPlayer - e.yaw));
          if (dist < 15.8 && ang < 0.42) {
            dealPlayerDamage(Math.round(e.atk * 0.55), e.spec.iceBreath ? `${e.spec.name} · Hơi Thở Băng Giá` : `${e.spec.name} · Long Hỏa Phun Trào`);
          }
          if (typeof burst === 'function') {
            burst(ARENA_POS.x + e.lx + Math.sin(e.yaw) * 6.5, ARENA_POS.y + 1.8, ARENA_POS.z + e.lz + Math.cos(e.yaw) * 6.5, 10, breathHex, 8, 2);
          }
        }
      } else {
        breathCone.visible = false;
        e.aiState = 'chase';
        e.aiT = 0;
        e.aiCd = 1.55;
      }
    } else if (e.aiState === 'dive_slam') {
      if (!e.actionFired) {
        e.actionFired = true;
        spawnTelegraphRing(e.leapTargetX, e.leapTargetZ, 6.4, 0.96, Math.round(e.atk * 1.4), e.spec.auraHex, `${e.spec.name} · Long Trụy Địa Chấn`);
      }
      updateLeap(e, dt, 0.16, 3.8, 0);
      if (e.aiT > releaseTime.dive_slam) {
        if (!e.hitDone) {
          e.hitDone = true;
          triggerShockwave(e.lx, e.lz, 16.5, Math.round(e.atk * 1.1), breathHex, `${e.spec.name} · Long Uy Chấn Động`);
          if (typeof addShake === 'function') addShake(0.65);
          if (typeof burst === 'function') {
            burst(ARENA_POS.x + e.lx, ARENA_POS.y + 0.8, ARENA_POS.z + e.lz, 32, breathHex, 12, 4);
          }
        }
      }
      if (e.aiT >= 1.55) {
        e.ly = 0;
        e.aiState = 'chase';
        e.aiT = 0;
        e.aiCd = 1.65;
      }
    } else if (e.aiState === 'tail_sweep') {
      e.yaw += dt * 7.5;
      if (!e.actionFired && e.aiT >= 0.42) {
        e.actionFired = true;
        triggerShockwave(e.lx, e.lz, 9.5, e.atk, e.spec.auraHex, `${e.spec.name} · Long Vĩ Quét Ngang`);
        if (dist < e.hitRadius + 3.2) {
          dealPlayerDamage(e.atk, `${e.spec.name} · Long Vĩ Quét Ngang`);
        }
      }
      if (e.aiT >= 0.95) {
        e.aiState = 'chase';
        e.aiT = 0;
        e.aiCd = 1.3;
      }
    }
  }

  /* ----- 9. DPS METER & KILL / ESCALATION HANDLER ----- */

  function refreshDps(now) {
    const cutoff = now - DPS_WINDOW_SEC;
    while (dpsEvents.length > 0 && dpsEvents[0].t < cutoff) {
      dpsEvents.shift();
    }
    if (dpsEvents.length === 0) {
      currentDps = 0;
      dpsWindowStart = null;
      return;
    }
    let sum = 0;
    for (let i = 0; i < dpsEvents.length; i++) sum += dpsEvents[i].dmg;
    const elapsed = dpsWindowStart !== null ? clamp(now - dpsWindowStart, 1.0, DPS_WINDOW_SEC) : 1.0;
    currentDps = sum / elapsed;
    if (currentDps > peakDps) peakDps = currentDps;
  }

  function handleEnemyDefeated(enemy) {
    enemy.alive = false;
    enemy.hp = 0;
    clearArenaFX();

    const clearedStage = enemy.stage;
    const clearedPrestige = enemy.prestige;
    const spec = enemy.spec;

    totalKills++;
    killStreak++;
    if (clearedStage > bestStage) bestStage = clearedStage;

    const rewardMult = 1 + (clearedPrestige - 1) * 0.45 + (lockMode ? killStreakInLock * 0.12 : 0);
    const coins = Math.max(10, Math.round(spec.coinBase * rewardMult));
    const xp = Math.max(10, Math.round(spec.xpBase * rewardMult));
    totalCoinsEarned += coins;

    if (typeof burst === 'function') {
      burst(enemy.pos.x, enemy.pos.y + spec.h * 0.5, enemy.pos.z, 36, 0xffd862, 11, 4);
    }
    if (typeof addShake === 'function') addShake(0.42);
    if (typeof onReward === 'function') {
      onReward({
        stage: clearedStage,
        prestige: clearedPrestige,
        tier: spec.tier,
        rosterIdx: enemy.rosterIdx,
        enemyId: spec.id,
        name: spec.name,
        enemyName: spec.name,
        coins,
        xp,
        kills: totalKills,
        killStreak,
        bestStage,
        lockMode,
        lockLevel: killStreakInLock,
      });
    }
    if (typeof onHealPlayer === 'function') {
      onHealPlayer(0.35);
    }

    // Escalate for next continuous spawn!
    if (lockMode) {
      killStreakInLock++;
    } else {
      stage = Math.max(1, stage + 1);
    }

    const nextIdx = currentRosterIdx();
    const nextSpec = TRAINING_ROSTER[nextIdx];
    sigilTargetColor.setHex(nextSpec.auraHex);
    preloadTemplateByIndex(nextIdx);
    if (!lockMode) preloadTemplateByIndex((nextIdx + 1) % ROSTER_LEN);

    respawnTimer = RESPAWN_DELAY_SEC;
    summonBeam.visible = true;

    if (typeof onToast === 'function') {
      if (lockMode) {
        onToast(`🏆 Hạ ${spec.name}! +${coins} Vàng · +${xp} XP · Hồi sinh mạnh hơn (+${killStreakInLock})`);
      } else {
        onToast(`🏆 Qua Tầng ${clearedStage}! +${coins} Vàng · +${xp} XP · Tiếp theo: ${nextSpec.name}`);
      }
    }
  }

  /* ----- 10. DEDICATED TRAINING ARENA HUD INTEGRATION (HEADLESS SAFE) ----- */
  let ui = null;
  function syncUI() {
    if (!ui || disposed) return;
    ui.setVisible(active);
    if (active) ui.update(getState());
  }

  /* ----- 11. PUBLIC CONTRACT METHODS ----- */

  function isActive() {
    return active;
  }

  function isImmortal() {
    return immortal;
  }

  function setImmortal(v) {
    immortal = !!v;
    syncUI();
    return immortal;
  }

  function isNearPortal(pos) {
    if (!pos || active) return false;
    const dx = finite(pos.x, 99999) - PORTAL_POS.x;
    const dz = finite(pos.z, 99999) - PORTAL_POS.z;
    return Math.hypot(dx, dz) <= PORTAL_INTERACT_RADIUS;
  }

  function isNearReturnPortal(pos) {
    if (!pos || !active) return false;
    const dx = finite(pos.x, 0) - returnPortalPos.x;
    const dz = finite(pos.z, 0) - returnPortalPos.z;
    return Math.hypot(dx, dz) <= PORTAL_INTERACT_RADIUS;
  }

  function getNearbyBossGate(pos) {
    if (!active || !pos || Math.abs(finite(pos.y, ARENA_POS.y) - ARENA_POS.y) > BOSS_GATE_RADIUS) return null;
    for (const gate of TRAINING_BOSS_GATES) {
      if (Math.hypot(pos.x - gate.x, pos.z - gate.z) <= BOSS_GATE_RADIUS) return gate;
    }
    return null;
  }

  function getInteractPrompt(pos) {
    if (!pos) return null;
    if (!active && isNearPortal(pos)) {
      return `[E] Vào Đấu Trường Huấn Luyện · ${ROSTER_LEN} tầng · ${TRAINING_BOSS_GATES.length} cổng boss`;
    }
    if (active && isNearReturnPortal(pos)) {
      return '[E] Rời Đấu Trường Huấn Luyện · Trở Về Thế Giới Mở';
    }
    const gate = getNearbyBossGate(pos);
    return gate ? `[E] Thách đấu ${gate.name} · Khóa boss tầng ${gate.tier}` : null;
  }

  function enterArena(playerPos) {
    if (disposed) return false;
    const targetPos = playerPos || P?.pos;
    if (!active && targetPos && Number.isFinite(targetPos.x) && Number.isFinite(targetPos.z)) {
      savedReturnPos = {
        x: targetPos.x,
        y: finite(targetPos.y, sampleGround(targetPos.x, targetPos.z, portalY)),
        z: targetPos.z,
      };
    } else if (!active) {
      savedReturnPos = { x: PORTAL_POS.x, y: portalY, z: PORTAL_POS.z + 6.5 };
    }

    active = true;
    arenaGroup.visible = true;
    killStreak = 0;
    dpsEvents.length = 0;
    currentDps = 0;
    dpsWindowStart = null;

    positionPlayer(targetPos, PLAYER_SPAWN_OFFSET_Z, 2.6);
    spawnCurrentEnemy(true);
    syncUI();
    return true;
  }

  function positionPlayer(targetPos, offsetZ, offsetX) {
    // Separate the two silhouettes in the default over-the-shoulder view.
    const spawnX = ARENA_POS.x + offsetX;
    const spawnY = ARENA_POS.y;
    const spawnZ = ARENA_POS.z + offsetZ;
    if (targetPos && typeof targetPos.set === 'function') {
      targetPos.set(spawnX, spawnY, spawnZ);
    } else if (targetPos) {
      targetPos.x = spawnX;
      targetPos.y = spawnY;
      targetPos.z = spawnZ;
    }
    if (P && P.pos && P.pos !== targetPos) {
      P.pos.set(spawnX, spawnY, spawnZ);
    }
    if (P) {
      P.face = Math.atan2(-offsetX, ENEMY_SPAWN_OFFSET_Z - offsetZ);
      P.faceT = P.face;
      P.vel?.set?.(0, 0, 0);
      P.vy = 0;
      P.grounded = true;
    }
  }

  function enterBossGate(id, playerPos = P?.pos) {
    if (!active || disposed) return false;
    const gate = TRAINING_BOSS_GATES.find(g => g.id === id);
    if (!gate) return false;
    // Resolve the duel in the current prestige round, away from the trigger.
    stage = (currentPrestige() - 1) * ROSTER_LEN + gate.tier;
    lockMode = true;
    lockedRosterIdx = gate.tier - 1;
    killStreakInLock = 0;
    positionPlayer(playerPos, 8, 3.2);
    spawnCurrentEnemy(true);
    onBossGate?.(gate);
    syncUI();
    return true;
  }

  function exitArena(playerPos) {
    if (!active) return false;
    active = false;
    arenaGroup.visible = false;
    clearArenaFX();
    disposeActiveEnemyInstance();
    activeEnemy = null;
    respawnTimer = 0;
    summonBeam.visible = false;

    const rx = finite(savedReturnPos.x, PORTAL_POS.x);
    const rz = finite(savedReturnPos.z, PORTAL_POS.z + 6.5);
    const ry = sampleGround(rx, rz, portalY);
    const targetPos = playerPos || P?.pos;
    if (targetPos && typeof targetPos.set === 'function') {
      targetPos.set(rx, ry, rz);
    } else if (targetPos) {
      targetPos.x = rx;
      targetPos.y = ry;
      targetPos.z = rz;
    }
    if (P && P.pos && P.pos !== targetPos) {
      P.pos.set(rx, ry, rz);
    }
    if (P) {
      P.vy = 0;
      P.grounded = true;
    }

    if (typeof onToast === 'function') {
      onToast(`🚪 Đã rời Đấu Trường Huấn Luyện · Kỷ lục: Tầng ${bestStage}`);
    }
    syncUI();
    return true;
  }

  function interact(playerPos) {
    if (!active && isNearPortal(playerPos)) return enterArena(playerPos);
    if (active && isNearReturnPortal(playerPos)) return exitArena(playerPos);
    const gate = getNearbyBossGate(playerPos);
    return gate ? enterBossGate(gate.id, playerPos) : false;
  }

  function setStage(stageNum) {
    const nextStage = Math.max(1, Math.floor(finite(stageNum, 1)));
    stage = nextStage;
    lockMode = false;
    killStreakInLock = 0;
    if (active) spawnCurrentEnemy(false);
    syncUI();
    return stage;
  }

  function skipStage(delta) {
    const d = Math.trunc(finite(delta, 1));
    if (d === 0) return stage;
    if (lockMode) {
      lockedRosterIdx = ((lockedRosterIdx + d) % ROSTER_LEN + ROSTER_LEN) % ROSTER_LEN;
      stage = (currentPrestige() - 1) * ROSTER_LEN + lockedRosterIdx + 1;
      killStreakInLock = 0;
      if (active) spawnCurrentEnemy(false);
      syncUI();
      return stage;
    }
    return setStage(Math.max(1, stage + d));
  }

  function setLockMode(enabled, rosterIdx) {
    const wantLock = !!enabled;
    const hasIdx = rosterIdx !== undefined && rosterIdx !== null && Number.isFinite(Number(rosterIdx));
    const targetIdx = hasIdx
      ? clamp(Math.floor(Number(rosterIdx)), 0, ROSTER_LEN - 1)
      : currentRosterIdx();

    const changed = (wantLock !== lockMode) || (wantLock && targetIdx !== lockedRosterIdx);
    lockMode = wantLock;
    if (wantLock) {
      lockedRosterIdx = targetIdx;
      stage = (currentPrestige() - 1) * ROSTER_LEN + lockedRosterIdx + 1;
      if (changed) killStreakInLock = 0;
    } else {
      killStreakInLock = 0;
    }
    if (active && (changed || respawnTimer > 0)) {
      spawnCurrentEnemy(false);
    }
    syncUI();
    return { lockMode, lockedRosterIdx, killStreakInLock };
  }

  function respawnNow() {
    if (!active) return false;
    spawnCurrentEnemy(false);
    syncUI();
    return true;
  }

  function damageActiveEnemy(pos, face = 0, range = 4.2, arc = Math.PI * 0.85, dmg = 25, meta = null) {
    if (!active || !activeEnemy || !activeEnemy.alive || respawnTimer > 0 || !pos) return 0;
    const e = activeEnemy;
    const dx = e.pos.x - finite(pos.x, 0);
    const dz = e.pos.z - finite(pos.z, 0);
    const dy = Math.abs(e.pos.y - finite(pos.y, ARENA_POS.y));
    const dist = Math.hypot(dx, dz);
    const hitR = e.hitRadius;
    const maxDy = (meta && meta.allowElevated) ? 65 : Math.max(8.5, e.spec.h + 4.5);

    if (dist > finite(range, 4.2) + hitR || dy > maxDy) return 0;

    // Exact half-angle arc convention: arc >= Math.PI is 360° AoE!
    if (arc < Math.PI - 0.05 && dist > hitR + 1.2) {
      const toAngle = Math.atan2(dx, dz);
      const diff = Math.abs(wrapAngle(toAngle - finite(face, 0)));
      if (diff > arc + 0.25) return 0;
    }

    const deal = Math.max(1, Math.round(finite(dmg, 25)));
    e.hp = Math.max(0, e.hp - deal);
    e.hurtFlash = 1.0;
    totalDamageDealt += deal;

    // Record in rolling 5s DPS log
    if (dpsWindowStart === null) dpsWindowStart = arenaClock;
    dpsEvents.push({ t: arenaClock, dmg: deal });
    refreshDps(arenaClock);

    // Subtle knockback scaled by tier weight
    if (dist > 0.01) {
      const kb = e.spec.tierBand === 1 ? 0.55 : e.spec.tierBand === 2 ? 0.35 : 0.16;
      e.lx += (dx / dist) * kb;
      e.lz += (dz / dist) * kb;
    }

    if (typeof burst === 'function') {
      burst(e.pos.x, e.pos.y + Math.min(2.8, e.spec.h * 0.55), e.pos.z, 12, e.spec.auraHex, 6, 2);
    }

    if (e.hp <= 0) {
      handleEnemyDefeated(e);
    }
    syncUI();
    return 1;
  }

  function getActiveTarget() {
    if (!active || !activeEnemy || !activeEnemy.alive || respawnTimer > 0) return null;
    const e = activeEnemy;
    return {
      pos: e.pos,
      hp: e.hp,
      maxHp: e.maxHp,
      hitRadius: e.hitRadius,
      alive: e.alive,
      name: e.spec.name,
      tier: e.spec.tier,
      stage: e.stage,
      prestige: e.prestige,
      id: e.spec.id,
    };
  }

  function floorAt(x, z) {
    if (!active) return null;
    const dx = finite(x, 1e9) - ARENA_POS.x;
    const dz = finite(z, 1e9) - ARENA_POS.z;
    return Math.hypot(dx, dz) <= ARENA_RADIUS + 2.5 ? ARENA_POS.y : null;
  }

  function collide(pos, rad = 0.45) {
    if (!active || !pos) return false;
    let clamped = false;
    const maxR = ARENA_RADIUS - 1.2 - Math.max(0, finite(rad, 0.45));
    const dx = pos.x - ARENA_POS.x;
    const dz = pos.z - ARENA_POS.z;
    const d = Math.hypot(dx, dz);
    if (d > maxR && d > 1e-5) {
      const s = maxR / d;
      pos.x = ARENA_POS.x + dx * s;
      pos.z = ARENA_POS.z + dz * s;
      clamped = true;
    }
    if (pos.y < ARENA_POS.y) {
      pos.y = ARENA_POS.y;
      clamped = true;
    }
    return clamped;
  }

  function getAtmosphereOverride() {
    if (!active) return null;
    return {
      fogHex: 0x111a34,
      skyTintHex: 0x1d2b52,
      ambientHex: 0x9ed8ff,
      fogBlend: 0.48,
    };
  }

  function update(dt, t = 0, playerPos = null, night = 0) {
    if (disposed) return;
    const safeDt = clamp(finite(dt, 0), 0, 0.1);
    const safeT = finite(t, 0);
    const nightBoost = 1 + clamp(finite(night, 0), 0, 1) * 0.5;

    // 1. Overworld Portal Archway animation (compact 5 DC)
    portalVortexMat.uniforms.uTime.value = safeT;
    outerRuneRing.rotation.z = safeT * 0.65;
    innerRuneRing.rotation.z = -safeT * 1.15;
    innerRuneRing.rotation.x = Math.sin(safeT * 1.35) * 0.22;
    azureRuneMat.emissiveIntensity = (1.2 + Math.sin(safeT * 2.6) * 0.24) * nightBoost;

    if (!active) {
      if (arenaGroup.visible) arenaGroup.visible = false;
      return;
    }

    arenaClock += safeDt;
    refreshDps(arenaClock);

    // 2. Arena atmosphere, shaders, tier-reactive summoning sigil & return portal
    sigilColor.lerp(sigilTargetColor, clamp(safeDt * 4.5, 0, 1));
    sigilRingMat.color.copy(sigilColor);
    summonBeamMat.color.copy(sigilColor);
    domeMat.uniforms.uTime.value = safeT;
    domeMat.uniforms.uAccent.value.copy(sigilColor);
    barrierMat.uniforms.uTime.value = safeT;
    barrierMat.uniforms.uColA.value.copy(sigilColor);
    returnVortexMat.uniforms.uTime.value = safeT;
    returnRing.rotation.z = -safeT * 0.92;
    for (let i = 0; i < bossGates.length; i++) {
      const gate = bossGates[i];
      gate.vortexMat.uniforms.uTime.value = safeT + i;
      gate.orbit.rotation.z = (i % 2 ? -1 : 1) * safeT * 0.45;
    }
    sigilOuter.rotation.z = safeT * 0.45;
    sigilInner.rotation.z = -safeT * 0.88;
    brazierFlameMat.emissiveIntensity = (1.35 + Math.sin(safeT * 4.0) * 0.25) * nightBoost;

    const pRef = playerPos || P?.pos;
    const plx = pRef ? clamp(finite(pRef.x, ARENA_POS.x) - ARENA_POS.x, -ARENA_RADIUS + 2, ARENA_RADIUS - 2) : 0;
    const plz = pRef ? clamp(finite(pRef.z, ARENA_POS.z + PLAYER_SPAWN_OFFSET_Z) - ARENA_POS.z, -ARENA_RADIUS + 2, ARENA_RADIUS - 2) : PLAYER_SPAWN_OFFSET_Z;

    // 3. Crisp 1.2s continuous respawn countdown with glowing summoning circle
    if (respawnTimer > 0) {
      respawnTimer = Math.max(0, respawnTimer - safeDt);
      const prog = 1 - respawnTimer / RESPAWN_DELAY_SEC;
      summonBeam.visible = true;
      summonBeamMat.opacity = smoothstep(0, 0.35, prog) * (0.48 + Math.sin(safeT * 18) * 0.14);
      const pulseScale = 1 + Math.sin(prog * Math.PI) * 0.22;
      sigilOuter.scale.setScalar(pulseScale);
      sigilInner.scale.setScalar(1 + (1 - prog) * 0.45);
      if (activeEnemy) {
        activeEnemy.visualRoot.scale.multiplyScalar(Math.max(0.01, 1 - safeDt * 2.4));
      }
      if (respawnTimer <= 0) {
        sigilOuter.scale.setScalar(1);
        sigilInner.scale.setScalar(1);
        spawnCurrentEnemy(false);
      }
      syncUI();
      return;
    }

    // 4. Update Active Enemy AI, procedural animation & hurt flash
    if (activeEnemy && activeEnemy.alive) {
      const e = activeEnemy;
      const arch = e.spec.archetype;
      if (arch === 'beast') updateBeastAI(e, safeDt, plx, plz);
      else if (arch === 'caster') updateCasterAI(e, safeDt, plx, plz);
      else if (arch === 'knight') updateKnightAI(e, safeDt, plx, plz);
      else updateDragonAI(e, safeDt, plx, plz);

      animateEnemy(e, safeDt, safeT);

      // Clamp enemy cleanly inside colosseum floor
      const er = Math.hypot(e.lx, e.lz);
      const maxEr = ARENA_RADIUS - Math.max(3.2, e.hitRadius + 1.0);
      if (er > maxEr && er > 1e-4) {
        e.lx = (e.lx / er) * maxEr;
        e.lz = (e.lz / er) * maxEr;
      }

      e.visualRoot.position.set(e.lx, e.ly, e.lz);
      e.pos.set(ARENA_POS.x + e.lx, ARENA_POS.y + e.ly, ARENA_POS.z + e.lz);

      e.displayHp = lerp(e.displayHp, e.hp, clamp(safeDt * 7.0, 0, 1));
      if (e.hurtFlash > 0) {
        e.hurtFlash = Math.max(0, e.hurtFlash - safeDt * 4.8);
        for (let i = 0; i < e.materials.length; i++) {
          const m = e.materials[i];
          if (!m || !m.emissive) continue;
          if (e.hurtFlash > 0.02) {
            m.emissive.copy(_hurtColor);
            m.emissiveIntensity = 0.72 * e.hurtFlash;
          } else if (m.userData.baseEmissive) {
            m.emissive.copy(m.userData.baseEmissive);
            m.emissiveIntensity = m.userData.baseEmissiveIntensity;
          } else {
            m.emissive.setHex(0x000000);
            m.emissiveIntensity = 0;
          }
        }
      }
    }

    // 5. Update homing caster orbs
    for (let i = 0; i < orbs.length; i++) {
      const o = orbs[i];
      if (!o.active) continue;
      o.life -= safeDt;
      if (o.life <= 0) {
        o.active = false;
        o.mesh.visible = false;
        continue;
      }
      const toX = plx - o.pos.x;
      const toZ = plz - o.pos.z;
      const d = Math.hypot(toX, toZ) || 0.001;
      const steer = clamp(safeDt * 2.2, 0, 1);
      o.vel.x = lerp(o.vel.x, (toX / d) * o.speed, steer);
      o.vel.z = lerp(o.vel.z, (toZ / d) * o.speed, steer);
      o.pos.x += o.vel.x * safeDt;
      o.pos.z += o.vel.z * safeDt;
      o.pos.y = 1.35 + Math.sin(safeT * 8 + o.life * 4) * 0.18;
      o.mesh.position.copy(o.pos);
      o.halo.rotation.z = safeT * 5.0;

      if (d < 1.35) {
        o.active = false;
        o.mesh.visible = false;
        dealPlayerDamage(o.dmg, 'Cầu Năng Lượng');
        if (typeof burst === 'function') {
          burst(ARENA_POS.x + o.pos.x, ARENA_POS.y + o.pos.y, ARENA_POS.z + o.pos.z, 12, o.colorHex, 6, 2);
        }
      } else if (Math.hypot(o.pos.x, o.pos.z) > ARENA_RADIUS) {
        o.active = false;
        o.mesh.visible = false;
      }
    }

    // 6. Update telegraphed ground rings
    for (let i = 0; i < telegraphs.length; i++) {
      const tg = telegraphs[i];
      if (!tg.active) continue;
      tg.t += safeDt;
      if (tg.t < tg.chargeDur) {
        const u = clamp(tg.t / tg.chargeDur, 0, 1);
        tg.disc.scale.setScalar(Math.max(0.08, u * tg.radius));
        tg.rMat.opacity = 0.24 + u * 0.28;
        tg.dMat.opacity = 0.10 + u * 0.12;
      } else if (!tg.detonated) {
        tg.detonated = true;
        tg.pillar.visible = true;
        tg.pMat.opacity = 0.48;
        if (Math.hypot(plx - tg.lx, plz - tg.lz) <= tg.radius + 0.5) {
          dealPlayerDamage(tg.dmg, tg.label);
        }
        if (typeof addShake === 'function') addShake(0.28);
        if (typeof burst === 'function') {
          burst(ARENA_POS.x + tg.lx, ARENA_POS.y + 0.8, ARENA_POS.z + tg.lz, 16, tg.colorHex, 8, 3);
        }
      } else {
        const bt = clamp((tg.t - tg.chargeDur) / tg.blastDur, 0, 1);
        tg.pMat.opacity = (1 - bt) * 0.48;
        tg.rMat.opacity = (1 - bt) * 0.36;
        tg.dMat.opacity = (1 - bt) * 0.16;
        if (bt >= 1) {
          tg.active = false;
          tg.mesh.visible = false;
          tg.pillar.visible = false;
        }
      }
    }

    // 7. Update expanding shockwave ring
    if (shockwave.active) {
      shockwave.t += safeDt;
      const u = clamp(shockwave.t / 0.65, 0, 1);
      shockwave.r = lerp(1.4, shockwave.maxR, u);
      shockMesh.scale.setScalar(shockwave.r);
      shockMat.opacity = (1 - u) * 0.52;
      const pd = Math.hypot(plx - shockwave.lx, plz - shockwave.lz);
      if (!shockwave.hitDone && Math.abs(pd - shockwave.r) < 1.35) {
        shockwave.hitDone = true;
        dealPlayerDamage(shockwave.dmg, shockwave.label);
      }
      if (u >= 1) {
        shockwave.active = false;
        shockMesh.visible = false;
      }
    }

    syncUI();
  }

  function getState() {
    const rIdx = currentRosterIdx();
    const nextSpec = TRAINING_ROSTER[rIdx];
    const scaled = computeScaling(nextSpec, stage, lockMode, killStreakInLock);
    return {
      active,
      immortal,
      stage,
      prestige: scaled.prestige,
      rosterIdx: rIdx,
      lockMode,
      lockedRosterIdx,
      killStreakInLock,
      powerMult: activeEnemy ? activeEnemy.powerMult : scaled.powerMult,
      respawning: respawnTimer > 0,
      respawnTimer: Math.max(0, respawnTimer),
      nextEnemyName: nextSpec.name,
      nextEnemyTier: nextSpec.tier,
      nextEnemyBadge: nextSpec.badge,
      nextEnemyAura: nextSpec.aura,
      dps: Math.round(currentDps),
      peakDps: Math.round(peakDps),
      totalDamageDealt,
      killStreak,
      totalKills,
      bestStage,
      totalCoinsEarned,
      arenaVisible: arenaGroup.visible,
      enemy: activeEnemy
        ? {
            id: activeEnemy.spec.id,
            name: activeEnemy.spec.name,
            tier: activeEnemy.spec.tier,
            tierBand: activeEnemy.spec.tierBand,
            badge: activeEnemy.spec.badge,
            tierLabel: activeEnemy.spec.tierLabel,
            aura: activeEnemy.spec.aura,
            archetype: activeEnemy.spec.archetype,
            stage: activeEnemy.stage,
            prestige: activeEnemy.prestige,
            powerMult: activeEnemy.powerMult,
            hp: activeEnemy.hp,
            maxHp: activeEnemy.maxHp,
            displayHp: activeEnemy.displayHp,
            atk: activeEnemy.atk,
            hitRadius: activeEnemy.hitRadius,
            alive: activeEnemy.alive,
            aiState: activeEnemy.aiState,
            eclipse: activeEnemy.eclipse,
            usingGlb: activeEnemy.usingGlb,
            pos: { x: activeEnemy.pos.x, y: activeEnemy.pos.y, z: activeEnemy.pos.z },
          }
        : null,
    };
  }

  function snapshot() {
    return {
      rosterLength: ROSTER_LEN,
      stage,
      bestStage,
      totalKills,
      peakDps: Math.round(peakDps),
      totalDamageDealt,
      totalCoinsEarned,
      immortal,
      lockMode,
      lockedRosterIdx,
    };
  }

  function restore(data) {
    if (!data || typeof data !== 'object') return false;
    // Saves made before the boss gates had 14 opponents per prestige round.
    const oldLength = Number.isInteger(data.rosterLength) && data.rosterLength > 0 ? data.rosterLength : 14;
    const migrate = n => n === 0 ? 0 : Math.floor((n - 1) / oldLength) * ROSTER_LEN + (n - 1) % oldLength + 1;
    if (Number.isFinite(data.stage) && data.stage >= 1) stage = migrate(Math.floor(data.stage));
    if (Number.isFinite(data.bestStage) && data.bestStage >= 0) bestStage = migrate(Math.floor(data.bestStage));
    if (Number.isFinite(data.totalKills) && data.totalKills >= 0) totalKills = Math.floor(data.totalKills);
    if (Number.isFinite(data.peakDps) && data.peakDps >= 0) peakDps = data.peakDps;
    if (Number.isFinite(data.totalDamageDealt) && data.totalDamageDealt >= 0) totalDamageDealt = Math.floor(data.totalDamageDealt);
    if (Number.isFinite(data.totalCoinsEarned) && data.totalCoinsEarned >= 0) totalCoinsEarned = Math.floor(data.totalCoinsEarned);
    if (typeof data.immortal === 'boolean') immortal = data.immortal;
    if (typeof data.lockMode === 'boolean') lockMode = data.lockMode;
    if (Number.isFinite(data.lockedRosterIdx)) {
      lockedRosterIdx = clamp(Math.floor(data.lockedRosterIdx), 0, ROSTER_LEN - 1);
    }
    if (lockMode) stage = (currentPrestige() - 1) * ROSTER_LEN + lockedRosterIdx + 1;
    syncUI();
    return true;
  }

  function getStats() {
    let arenaDrawCalls = 0;
    if (arenaGroup.visible) {
      arenaGroup.traverse((o) => {
        if ((o.isMesh || o.isSkinnedMesh) && o.visible) arenaDrawCalls++;
      });
    }
    let portalDrawCalls = 0;
    if (portalGroup.visible) {
      portalGroup.traverse((o) => {
        if ((o.isMesh || o.isSkinnedMesh) && o.visible) portalDrawCalls++;
      });
    }
    return {
      active,
      immortal,
      stage,
      prestige: currentPrestige(),
      bestStage,
      totalKills,
      killStreak,
      lockMode,
      lockedRosterIdx,
      killStreakInLock,
      dps: Math.round(currentDps),
      peakDps: Math.round(peakDps),
      totalDamageDealt,
      totalCoinsEarned,
      arenaVisible: arenaGroup.visible,
      arenaDrawCalls,
      portalDrawCalls,
      loadedTemplates: Object.keys(templateCache),
      portalPos: portalPosFull,
      arenaPos: ARENA_POS,
      arenaRadius: ARENA_RADIUS,
    };
  }

  function dispose() {
    if (disposed) return;
    disposed = true;
    active = false;
    arenaGroup.visible = false;
    clearArenaFX();
    disposeActiveEnemyInstance();
    activeEnemy = null;
    respawnTimer = 0;
    dpsEvents.length = 0;

    if (ui) {
      ui.dispose();
      ui = null;
    }

    if (root.parent) root.parent.remove(root);

    for (let i = 0; i < ownedGeos.length; i++) {
      if (ownedGeos[i] && typeof ownedGeos[i].dispose === 'function') ownedGeos[i].dispose();
    }
    for (let i = 0; i < ownedMats.length; i++) {
      if (ownedMats[i] && typeof ownedMats[i].dispose === 'function') ownedMats[i].dispose();
    }
    for (let i = 0; i < ownedTextures.length; i++) {
      if (ownedTextures[i] && typeof ownedTextures[i].dispose === 'function') ownedTextures[i].dispose();
    }
    for (const g of templateGeos) {
      if (g && typeof g.dispose === 'function') g.dispose();
    }
    for (const m of templateMats) {
      if (m && typeof m.dispose === 'function') m.dispose();
    }
    for (const tex of templateTextures) {
      if (tex && typeof tex.dispose === 'function') tex.dispose();
    }
    ownedGeos.length = 0;
    ownedMats.length = 0;
    ownedTextures.length = 0;
    templateGeos.clear();
    templateMats.clear();
    templateTextures.clear();
  }

  if (autoUI) {
    ui = createTrainingArenaUI({
      roster: TRAINING_ROSTER,
      gates: TRAINING_BOSS_GATES,
      onEnterGate: enterBossGate,
      onSkipStage: (delta) => skipStage(delta),
      onSelectRoster: (idx) => {
        if (lockMode) setLockMode(true, idx);
        else setStage((currentPrestige() - 1) * ROSTER_LEN + idx + 1);
      },
      onToggleLock: () => setLockMode(!lockMode, currentRosterIdx()),
      onToggleImmortal: () => setImmortal(!immortal),
      onRespawnNow: () => respawnNow(),
      onExit: () => exitArena(P?.pos),
    });
  }

  return {
    root,
    ARENA_POS,
    ARENA_RADIUS,
    PORTAL_POS: portalPosFull,
    TRAINING_ROSTER,
    TRAINING_BOSS_GATES,
    isActive,
    isImmortal,
    setImmortal,
    isNearPortal,
    isNearReturnPortal,
    getNearbyBossGate,
    enterBossGate,
    getInteractPrompt,
    interact,
    enterArena,
    exitArena,
    setStage,
    skipStage,
    setLockMode,
    respawnNow,
    damageActiveEnemy,
    getActiveTarget,
    floorAt,
    collide,
    getAtmosphereOverride,
    getState,
    update,
    snapshot,
    restore,
    getStats,
    dispose,
  };
}
