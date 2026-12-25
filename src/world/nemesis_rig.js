// Dragon Nemesis (The Infernal Wyrm) SkinnedMesh Rig & Procedural Animator
// The supplied asset is one unrigged surface. Its local Y axis is up and its
// sword is on the knight's right (-X). Build the skin once, in bind space.
// Owns: Runtime manifold skinning, infernal magma blade aura, live world-space Infernal
//       BladeRibbon (28 samples, 0 idle DC), critically-damped harmonic spring smoothing
//       (springDamp) across all bones & transitions, and cinematic sword-plunge Inferno Nova.

export const NEMESIS_URL = './models/dragon_nemesis__the_infernal_wyrm.glb';
export const NEMESIS_HEIGHT = 11;

export function disposeNemesisAsset(asset) {
  const resources = new Set();
  asset.traverse(o => {
    if (!o.isMesh) return;
    resources.add(o.geometry);
    if (o.skeleton) resources.add(o.skeleton);
    for (const m of [o.material].flat()) {
      resources.add(m);
      for (const tex of Object.values(m)) if (tex?.isTexture) resources.add(tex);
    }
  });
  for (const resource of resources) resource.dispose();
}

const clamp = x => Math.min(1, Math.max(0, x));
function smooth(a, b, x) {
  const d = b - a;
  const f = clamp(d !== 0 ? (x - a) / d : 0);
  return f * f * (3 - 2 * f);
}
function easeSegment(f, mode) {
  if (mode === 1) {
    // Crisp whip-strike S-curve: fast smooth acceleration through midpoint without frame-skipping spikes
    return f * f * (3 - 2 * f);
  }
  if (mode === 2) {
    // Heavy weighty ease-out settle
    const u = 1 - f;
    return 1 - u * u * u;
  }
  return f * f * f * (f * (f * 6 - 15) + 10);
}

// Exact analytical critically-damped harmonic spring (C1 continuous, 0 overshoot, unconditionally stable)
function makeSpring(v = 0) {
  return { v, vel: 0 };
}
function snapSpring(s, v) {
  const sv = Number.isFinite(v) ? v : 0;
  s.v = sv;
  s.vel = 0;
  return sv;
}
function springDamp(s, target, omega, dt) {
  const safeT = Number.isFinite(target) ? target : s.v;
  if (!(dt > 0) || !Number.isFinite(dt)) return s.v;
  const w = omega > 0.5 ? omega : 0.5;
  const x = s.v - safeT;
  const exp = Math.exp(-w * dt);
  const tmp = s.vel + w * x;
  const nextX = (x + tmp * dt) * exp;
  const nextVel = (s.vel - tmp * w * dt) * exp;
  s.v = Number.isFinite(nextX) ? safeT + nextX : safeT;
  s.vel = Number.isFinite(nextVel) ? nextVel : 0;
  return s.v;
}

// Keyframe layout:
// [t, easeIn, blendW, pelRx, pelRy, spRx, spRy, spRz, hdRx, armRx, armRy, armRz, swRx, swRy, swRz, offRx, offRy, offRz, crouch, capeRx, glow]
const TRACK_LEN = 19;
function evalTrack(keys, t, out) {
  const n = keys.length;
  if (t <= keys[0][0]) {
    const k = keys[0];
    for (let i = 0; i < TRACK_LEN; i++) out[i] = k[i + 2];
    return;
  }
  const last = keys[n - 1];
  if (t >= last[0]) {
    for (let i = 0; i < TRACK_LEN; i++) out[i] = last[i + 2];
    return;
  }
  let idx = 0;
  while (idx < n - 2 && t > keys[idx + 1][0]) idx++;
  const a = keys[idx], b = keys[idx + 1];
  const span = Math.max(1e-5, b[0] - a[0]);
  const u = easeSegment(clamp((t - a[0]) / span), b[1]);
  for (let i = 0; i < TRACK_LEN; i++) {
    out[i] = a[i + 2] + (b[i + 2] - a[i + 2]) * u;
  }
}

// Magma Cleave P1 (2-hit: Forehand Diagonal -> Backhand Cross-Slash -> Recovery)
// Impact timestamps in bosses.js: Hit 1 @ 0.42s, Hit 2 @ 0.98s, end @ 2.09s
const CLEAVE_P1_KEYS = [
  // t,   ease, w,   pelRx, pelRy, spRx,  spRy,  spRz,  hdRx,  armRx, armRy, armRz, swRx,  swRy,  swRz,  offRx, offRy, offRz, crouch, capeRx, glow
  [0.00,  0,  0.00,   0.00,  0.00,  0.04, -0.10,  0.00,  0.06, -0.44, -0.08, -0.22, -0.44,  0.04, -0.14, -0.26,  0.14,  0.14,  0.00,  0.08,  0.30],
  [0.22,  0,  1.00,  -0.06, -0.24, -0.14, -0.56, -0.12, -0.04, -1.36, -0.24, -0.66, -0.74, -0.12, -0.32, -0.56,  0.34,  0.18,  0.14,  0.18,  1.05],
  [0.40,  1,  1.00,   0.10,  0.06,  0.20,  0.14,  0.06,  0.08, -0.66,  0.32, -0.06, -0.78,  0.14,  0.16, -0.10, -0.04,  0.28,  0.16,  0.34,  1.55],
  [0.57,  2,  1.00,   0.12,  0.26,  0.22,  0.58,  0.14,  0.10, -0.30,  0.56,  0.28, -0.74,  0.22,  0.54,  0.28, -0.28,  0.42,  0.18,  0.40,  1.15],
  [0.76,  0,  1.00,   0.08,  0.28,  0.14,  0.64,  0.16,  0.06, -0.58,  0.62,  0.36, -0.70,  0.26,  0.62,  0.34, -0.34,  0.48,  0.14,  0.24,  1.10],
  [0.97,  1,  1.00,   0.08, -0.04,  0.16, -0.08, -0.06,  0.08, -0.70,  0.04, -0.22, -0.72, -0.10, -0.18, -0.16,  0.06,  0.32,  0.16,  0.38,  1.60],
  [1.16,  2,  1.00,  -0.02, -0.26, -0.04, -0.60, -0.16,  0.02, -0.54, -0.38, -0.80, -0.58, -0.20, -0.62, -0.52,  0.30,  0.24,  0.14,  0.44,  1.20],
  [1.42,  0,  0.85,   0.00, -0.18,  0.00, -0.40, -0.08,  0.04, -0.52, -0.24, -0.54, -0.54, -0.10, -0.40, -0.42,  0.22,  0.20,  0.08,  0.24,  0.65],
  [1.94,  0,  0.00,   0.00,  0.00,  0.04, -0.10,  0.00,  0.06, -0.44, -0.08, -0.22, -0.44,  0.04, -0.14, -0.26,  0.14,  0.14,  0.00,  0.08,  0.30]
];

// Magma Cleave P2 (3-hit: Forehand Diagonal -> Backhand Cross-Slash -> Sky-High Overhead Execution Cleave)
// Impact timestamps in bosses.js: Hit 1 @ 0.42s, Hit 2 @ 0.98s, Hit 3 @ 1.54s, end @ 2.65s
const CLEAVE_P2_KEYS = [
  [0.00,  0,  0.00,   0.00,  0.00,  0.04, -0.10,  0.00,  0.06, -0.44, -0.08, -0.22, -0.44,  0.04, -0.14, -0.26,  0.14,  0.14,  0.00,  0.08,  0.45],
  [0.22,  0,  1.00,  -0.06, -0.24, -0.14, -0.56, -0.12, -0.04, -1.36, -0.24, -0.66, -0.74, -0.12, -0.32, -0.56,  0.34,  0.18,  0.14,  0.18,  1.25],
  [0.40,  1,  1.00,   0.10,  0.06,  0.20,  0.14,  0.06,  0.08, -0.66,  0.32, -0.06, -0.78,  0.14,  0.16, -0.10, -0.04,  0.28,  0.16,  0.34,  1.70],
  [0.57,  2,  1.00,   0.12,  0.26,  0.22,  0.58,  0.14,  0.10, -0.30,  0.56,  0.28, -0.74,  0.22,  0.54,  0.28, -0.28,  0.42,  0.18,  0.40,  1.30],
  [0.76,  0,  1.00,   0.08,  0.28,  0.14,  0.64,  0.16,  0.06, -0.58,  0.62,  0.36, -0.70,  0.26,  0.62,  0.34, -0.34,  0.48,  0.14,  0.24,  1.25],
  [0.97,  1,  1.00,   0.08, -0.04,  0.16, -0.08, -0.06,  0.08, -0.70,  0.04, -0.22, -0.72, -0.10, -0.18, -0.16,  0.06,  0.32,  0.16,  0.38,  1.75],
  [1.14,  2,  1.00,  -0.02, -0.24, -0.04, -0.58, -0.16,  0.02, -0.62, -0.36, -0.78, -0.58, -0.20, -0.58, -0.52,  0.30,  0.24,  0.12,  0.44,  1.35],
  [1.35,  0,  1.00,  -0.10, -0.10, -0.26, -0.18, -0.06, -0.18, -2.06, -0.08, -0.22, -0.54,  0.00, -0.08, -1.20,  0.14,  0.36,  0.06,  0.34,  1.65],
  [1.56,  1,  1.00,   0.14,  0.10,  0.38,  0.14,  0.06,  0.18, -0.22,  0.14, -0.04, -0.48,  0.06,  0.04,  0.32, -0.18,  0.42,  0.34,  0.52,  1.95],
  [1.84,  2,  1.00,   0.12,  0.08,  0.32,  0.10,  0.04,  0.15, -0.26,  0.10, -0.08, -0.48,  0.04,  0.02,  0.20, -0.10,  0.32,  0.26,  0.28,  1.15],
  [2.48,  0,  0.00,   0.00,  0.00,  0.04, -0.10,  0.00,  0.06, -0.44, -0.08, -0.22, -0.44,  0.04, -0.14, -0.26,  0.14,  0.14,  0.00,  0.08,  0.45]
];

// Hellfire Fissures (0..1.95s, impact @ 0.38s): High Overhead Hoist -> Ground-Splitting Sword Smash -> Heavy Pull-Up
const FISSURE_KEYS = [
  [0.00,  0,  0.00,   0.00,  0.00,  0.04, -0.10,  0.00,  0.06, -0.44, -0.08, -0.22, -0.44,  0.04, -0.14, -0.26,  0.14,  0.14,  0.00,  0.08,  0.35],
  [0.21,  0,  1.00,  -0.08, -0.08, -0.24, -0.16, -0.05, -0.16, -1.96, -0.08, -0.18, -0.54,  0.00, -0.08, -1.10,  0.12,  0.34,  0.08,  0.26,  1.45],
  [0.42,  1,  1.00,   0.14,  0.08,  0.40,  0.10,  0.05,  0.18, -0.20,  0.10, -0.04, -0.48,  0.04,  0.04,  0.26, -0.14,  0.38,  0.32,  0.48,  1.90],
  [0.66,  2,  1.00,   0.13,  0.06,  0.34,  0.08,  0.04,  0.15, -0.24,  0.08, -0.06, -0.48,  0.04,  0.02,  0.20, -0.10,  0.32,  0.26,  0.32,  1.40],
  [1.08,  0,  0.95,   0.09,  0.02,  0.22,  0.02,  0.02,  0.10, -0.32,  0.02, -0.12, -0.48,  0.02, -0.04,  0.04,  0.00,  0.24,  0.18,  0.20,  0.90],
  [1.44,  0,  0.65,   0.02, -0.04,  0.06, -0.08,  0.00,  0.04, -0.58, -0.08, -0.24, -0.50,  0.04, -0.14, -0.22,  0.10,  0.18,  0.06,  0.16,  0.55],
  [1.88,  0,  0.00,   0.00,  0.00,  0.04, -0.10,  0.00,  0.06, -0.44, -0.08, -0.22, -0.44,  0.04, -0.14, -0.26,  0.14,  0.14,  0.00,  0.08,  0.35]
];

// Meteor Leap (0..1.75s, airborne 0..1.05s, slam @ 1.05s): Launch Coil -> Sky-High Apex Hoist -> Meteoric Overhead Slam
const LEAP_KEYS = [
  [0.00,  0,  0.00,   0.00,  0.00,  0.04, -0.10,  0.00,  0.06, -0.44, -0.08, -0.22, -0.44,  0.04, -0.14, -0.26,  0.14,  0.14,  0.00,  0.08,  0.35],
  [0.14,  0,  1.00,   0.10, -0.10,  0.18, -0.18, -0.04,  0.06, -0.82, -0.14, -0.38, -0.56, -0.04, -0.22, -0.46,  0.16,  0.26,  0.26,  0.34,  1.00],
  [0.44,  0,  1.00,  -0.12, -0.08, -0.24, -0.14, -0.05, -0.18, -2.10, -0.08, -0.22, -0.48,  0.00, -0.08, -1.16,  0.12,  0.42,  0.04,  0.62,  1.55],
  [0.72,  0,  1.00,  -0.06, -0.06, -0.12, -0.10, -0.03, -0.10, -1.98, -0.06, -0.18, -0.52,  0.00, -0.06, -0.96,  0.08,  0.38,  0.06,  0.68,  1.70],
  [0.94,  1,  1.00,   0.10,  0.06,  0.26,  0.08,  0.04,  0.12, -0.86,  0.08, -0.06, -0.50,  0.04,  0.02, -0.06, -0.06,  0.36,  0.16,  0.64,  1.85],
  [1.08,  1,  1.00,   0.15,  0.10,  0.42,  0.14,  0.06,  0.20, -0.20,  0.12, -0.04, -0.48,  0.06,  0.04,  0.32, -0.16,  0.42,  0.38,  0.54,  2.00],
  [1.32,  2,  1.00,   0.13,  0.06,  0.32,  0.08,  0.04,  0.14, -0.26,  0.08, -0.08, -0.48,  0.04,  0.02,  0.18, -0.08,  0.30,  0.26,  0.30,  1.15],
  [1.70,  0,  0.00,   0.00,  0.00,  0.04, -0.10,  0.00,  0.06, -0.44, -0.08, -0.22, -0.44,  0.04, -0.14, -0.26,  0.14,  0.14,  0.00,  0.08,  0.35]
];

// Inferno Nova (0..2.00s, detonation @ 1.35s): Cinematic Sword-Plunge Hellfire Awakening!
// 0.00..0.92s: Skyward Overhead Hoist channeling magma rings straight into blade
// 0.92..1.35s: Point-first Vertical Greatsword Plunge into arena floor + deep knightly kneel + billowing cape!
// 1.35..2.00s: Weighty regal sword pull-out back into battle-ready stance
const NOVA_KEYS = [
  // t,   ease, w,   pelRx, pelRy, spRx,  spRy,  spRz,  hdRx,  armRx, armRy, armRz, swRx,  swRy,  swRz,  offRx, offRy, offRz, crouch, capeRx, glow
  [0.00,  0,  0.00,   0.00,  0.00,  0.04, -0.10,  0.00,  0.06, -0.44, -0.08, -0.22, -0.44,  0.04, -0.14, -0.26,  0.14,  0.14,  0.00,  0.08,  0.40],
  [0.38,  0,  1.00,  -0.06, -0.06, -0.16, -0.10, -0.02, -0.18, -1.78,  0.02, -0.04, -0.56,  0.00, -0.06, -1.24, -0.08, -0.10,  0.06,  0.32,  1.35],
  [0.92,  0,  1.00,  -0.10, -0.04, -0.26, -0.06,  0.00, -0.28, -2.18,  0.08,  0.08, -0.52,  0.02,  0.02, -1.56, -0.16, -0.18,  0.04,  0.48,  1.88],
  [1.16,  1,  1.00,   0.10,  0.04,  0.22,  0.04,  0.02,  0.14, -0.96,  0.20,  0.22,  0.08,  0.06,  0.08, -0.84, -0.24, -0.20,  0.28,  0.66,  2.05],
  [1.35,  1,  1.00,   0.20,  0.06,  0.44,  0.06,  0.02,  0.26, -0.34,  0.24,  0.26,  0.32,  0.06,  0.08, -0.58, -0.28, -0.18,  0.46,  0.76,  2.25],
  [1.56,  2,  1.00,   0.18,  0.04,  0.38,  0.04,  0.02,  0.22, -0.36,  0.20,  0.24,  0.30,  0.06,  0.08, -0.52, -0.22, -0.12,  0.42,  0.56,  1.45],
  [1.78,  0,  0.75,   0.08, -0.02,  0.16, -0.06,  0.00,  0.10, -0.78,  0.02, -0.10, -0.50,  0.04, -0.08, -0.34,  0.04,  0.12,  0.16,  0.26,  0.78],
  [1.98,  0,  0.00,   0.00,  0.00,  0.04, -0.10,  0.00,  0.06, -0.44, -0.08, -0.22, -0.44,  0.04, -0.14, -0.26,  0.14,  0.14,  0.00,  0.08,  0.40]
];

function buildBladeAuraGeometry(T, yTop, yMid, yTip, halfWTop, halfWMid, halfZTop, halfZMid) {
  const positions = [
    -halfWTop, yTop, 0,
     0,        yTop, halfZTop,
     halfWTop, yTop, 0,
     0,        yTop, -halfZTop,
    -halfWMid, yMid, 0,
     0,        yMid, halfZMid,
     halfWMid, yMid, 0,
     0,        yMid, -halfZMid,
    -halfWMid * 0.78, yMid + (yTip - yMid) * 0.68, 0,
     0,               yMid + (yTip - yMid) * 0.68, halfZMid * 0.72,
     halfWMid * 0.78, yMid + (yTip - yMid) * 0.68, 0,
     0,               yMid + (yTip - yMid) * 0.68, -halfZMid * 0.72,
     0, yTip, 0
  ];
  const uvs = [
    0.0, 0.00,  0.5, 0.00,  1.0, 0.00,  0.5, 0.00,
    0.0, 0.28,  0.5, 0.28,  1.0, 0.28,  0.5, 0.28,
    0.0, 0.78,  0.5, 0.78,  1.0, 0.78,  0.5, 0.78,
    0.5, 1.00
  ];
  const indices = [];
  for (let r = 0; r < 2; r++) {
    const a = r * 4, b = (r + 1) * 4;
    for (let s = 0; s < 4; s++) {
      const s2 = (s + 1) & 3;
      indices.push(a + s, b + s, b + s2, a + s, b + s2, a + s2);
    }
  }
  const lastRing = 8, tip = 12;
  for (let s = 0; s < 4; s++) {
    const s2 = (s + 1) & 3;
    indices.push(lastRing + s, tip, lastRing + s2);
  }
  const geo = new T.BufferGeometry();
  geo.setAttribute('position', new T.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new T.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

function createBladeAuraMaterial(T, uniforms, isOuter) {
  return new T.ShaderMaterial({
    uniforms,
    transparent: true,
    depthWrite: false,
    blending: T.AdditiveBlending,
    side: T.DoubleSide,
    vertexShader: `
      varying vec2 vUv;
      varying float vEdge;
      void main() {
        vUv = uv;
        vEdge = abs(uv.x - 0.5) * 2.0;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      uniform float uTime;
      uniform float uIntensity;
      varying vec2 vUv;
      varying float vEdge;
      void main() {
        float fadeGuard = smoothstep(0.0, 0.16, vUv.y);
        float fadeTip = 1.0 - smoothstep(0.86, 1.0, vUv.y);
        float edgeGlow = 0.42 + 0.58 * (vEdge * vEdge);
        float waveA = 0.5 + 0.5 * sin(vUv.y * 18.0 - uTime * 9.5 + vEdge * 2.6);
        float waveB = 0.5 + 0.5 * sin(vUv.y * 31.0 - uTime * 14.2 - vEdge * 3.1);
        float veins = smoothstep(0.28, 0.92, waveA * 0.62 + waveB * 0.38);
        float hot = clamp(veins * 0.65 + vUv.y * 0.35 + uIntensity * 0.22, 0.0, 1.0);
        vec3 magma = vec3(1.0, 0.24, 0.03);
        vec3 gold = vec3(1.0, 0.86, 0.38);
        vec3 col = mix(magma, gold, hot * hot);
        float alpha = fadeGuard * fadeTip * edgeGlow * (${isOuter ? '0.26 + 0.32 * veins' : '0.40 + 0.48 * veins'}) * uIntensity;
        gl_FragColor = vec4(col * alpha, clamp(alpha, 0.0, 1.0));
      }
    `
  });
}

/* ===== REAL-TIME WORLD-SPACE INFERNAL BLADE RIBBON (28 SAMPLES, 0 IDLE DC, 0 pow) ===== */
function createInfernalBladeRibbon(T, samples = 28) {
  const N = samples;
  const vertCount = N * 2;
  const positions = new Float32Array(vertCount * 3);
  const uvs = new Float32Array(vertCount * 2);
  const alphas = new Float32Array(vertCount);
  const indices = new Uint16Array((N - 1) * 6);

  for (let i = 0; i < N; i++) {
    const u = i / (N - 1);
    uvs[i * 4 + 0] = u; uvs[i * 4 + 1] = 0.0;
    uvs[i * 4 + 2] = u; uvs[i * 4 + 3] = 1.0;
    if (i < N - 1) {
      const b = i * 2;
      const k = i * 6;
      indices[k + 0] = b;     indices[k + 1] = b + 1; indices[k + 2] = b + 2;
      indices[k + 3] = b + 1; indices[k + 4] = b + 3; indices[k + 5] = b + 2;
    }
  }

  const geo = new T.BufferGeometry();
  const posAttr = new T.BufferAttribute(positions, 3);
  posAttr.setUsage(T.DynamicDrawUsage);
  const alphaAttr = new T.BufferAttribute(alphas, 1);
  alphaAttr.setUsage(T.DynamicDrawUsage);
  geo.setAttribute('position', posAttr);
  geo.setAttribute('uv', new T.BufferAttribute(uvs, 2));
  geo.setAttribute('aAlpha', alphaAttr);
  geo.setIndex(new T.BufferAttribute(indices, 1));

  const uniforms = {
    uTime: { value: 0 },
    uEnergy: { value: 0 },
    uSmokeCol: { value: new T.Color(0.14, 0.04, 0.02) },
    uCrimsonCol: { value: new T.Color(1.14, 0.12, 0.02) },
    uOrangeCol: { value: new T.Color(1.26, 0.42, 0.04) },
    uGoldCol: { value: new T.Color(1.28, 0.86, 0.18) },
  };

  // Molten crimson-orange-gold ribbon framed with volcanic charcoal smoke edge (pure multiplication only)
  const mat = new T.ShaderMaterial({
    uniforms,
    transparent: true,
    depthWrite: false,
    blending: T.NormalBlending,
    side: T.DoubleSide,
    vertexShader: `
      attribute float aAlpha;
      varying vec2 vUv;
      varying float vAlpha;
      void main() {
        vUv = uv;
        vAlpha = aAlpha;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      uniform float uTime;
      uniform float uEnergy;
      uniform vec3 uSmokeCol;
      uniform vec3 uCrimsonCol;
      uniform vec3 uOrangeCol;
      uniform vec3 uGoldCol;
      varying vec2 vUv;
      varying float vAlpha;
      void main() {
        float u = clamp(vUv.x, 0.0, 1.0);
        float v = clamp(vUv.y, 0.0, 1.0);
        float head = smoothstep(0.0, 0.045, u);
        float tailInv = 1.0 - u;
        float tail = tailInv * (1.0 - 0.46 * u);

        // Turbulent volcanic ember streaks along the molten blade wake
        float f1 = 0.5 + 0.5 * sin(v * 24.0 + u * 19.0 - uTime * 21.0);
        float f2 = 0.5 + 0.5 * sin(v * 48.0 - u * 30.0 + uTime * 29.0);
        float brush = 0.80 + 0.20 * (f1 * 0.60 + f2 * 0.40);

        float innerCut = 0.04 + u * 0.30 + (f1 - 0.5) * 0.06 * u;
        float bladeMask = smoothstep(innerCut, innerCut + 0.20, v) * (1.0 - smoothstep(0.975, 1.0, v));

        // Crisp volcanic charcoal cel-ink outer edge framing blazing molten magma body
        float outerSmoke = smoothstep(0.925, 0.965, v) * (1.0 - smoothstep(0.985, 1.0, v));
        float innerSmoke = smoothstep(innerCut, innerCut + 0.07, v) * (1.0 - smoothstep(innerCut + 0.10, innerCut + 0.18, v));
        float smokeMask = clamp(outerSmoke + innerSmoke * 0.55, 0.0, 1.0);

        float coreBand = smoothstep(0.56, 0.86, v) * (1.0 - smoothstep(0.92, 0.975, v));

        vec3 col = mix(uCrimsonCol, uOrangeCol, smoothstep(0.14, 0.66, v));
        col = mix(col, uGoldCol, coreBand * (0.78 + 0.22 * uEnergy));
        col = mix(col, uSmokeCol, smokeMask * 0.76);

        float rawAlpha = head * tail * bladeMask * brush * clamp(vAlpha, 0.0, 1.0) * 1.42;
        if (rawAlpha < 0.015) discard;
        gl_FragColor = vec4(col, clamp(rawAlpha, 0.0, 0.96));
      }
    `,
  });

  const mesh = new T.Mesh(geo, mat);
  mesh.name = 'NemesisBladeRibbon';
  mesh.frustumCulled = false;
  mesh.castShadow = false;
  mesh.receiveShadow = false;
  mesh.renderOrder = 5;
  mesh.visible = false;

  const basePts = new Float32Array(N * 3);
  const tipPts = new Float32Array(N * 3);
  const sampleLife = new Float32Array(N);
  const sampleAmp = new Float32Array(N);
  let initialized = false;
  const maxLife = 0.38;
  const vTmp = new T.Vector3();
  const prevTip = new T.Vector3();
  const prevBase = new T.Vector3();
  const midTip = new T.Vector3();
  const midBase = new T.Vector3();

  function shiftIn(bx, by, bz, tx, ty, tz, amp) {
    for (let i = N - 1; i > 0; i--) {
      const i3 = i * 3;
      const p3 = (i - 1) * 3;
      basePts[i3] = basePts[p3]; basePts[i3 + 1] = basePts[p3 + 1]; basePts[i3 + 2] = basePts[p3 + 2];
      tipPts[i3] = tipPts[p3]; tipPts[i3 + 1] = tipPts[p3 + 1]; tipPts[i3 + 2] = tipPts[p3 + 2];
      sampleLife[i] = sampleLife[i - 1];
      sampleAmp[i] = sampleAmp[i - 1];
    }
    basePts[0] = bx; basePts[1] = by; basePts[2] = bz;
    tipPts[0] = tx; tipPts[1] = ty; tipPts[2] = tz;
    sampleLife[0] = maxLife;
    sampleAmp[0] = amp;
  }

  function reset() {
    initialized = false;
    sampleLife.fill(0);
    sampleAmp.fill(0);
    alphas.fill(0);
    alphaAttr.needsUpdate = true;
    mesh.visible = false;
  }

  function step(dt, clock, baseWorld, tipWorld, intensity, invRootMat) {
    if (!(dt > 0) || !Number.isFinite(dt)) return;
    uniforms.uTime.value = clock;
    uniforms.uEnergy.value = intensity;

    if (!Number.isFinite(tipWorld.x) || !Number.isFinite(baseWorld.x)) {
      reset();
      return;
    }

    const activeAmp = intensity > 0.04 ? clamp(intensity) : 0;

    if (!initialized) {
      if (activeAmp <= 0) {
        mesh.visible = false;
        return;
      }
      for (let i = 0; i < N; i++) {
        const i3 = i * 3;
        basePts[i3] = baseWorld.x; basePts[i3 + 1] = baseWorld.y; basePts[i3 + 2] = baseWorld.z;
        tipPts[i3] = tipWorld.x; tipPts[i3 + 1] = tipWorld.y; tipPts[i3 + 2] = tipWorld.z;
        sampleLife[i] = 0;
        sampleAmp[i] = 0;
      }
      sampleLife[0] = maxLife;
      sampleAmp[0] = activeAmp;
      initialized = true;
    } else {
      for (let i = 0; i < N; i++) {
        if (sampleLife[i] > 0) sampleLife[i] = Math.max(0, sampleLife[i] - dt);
      }

      prevBase.set(basePts[0], basePts[1], basePts[2]);
      prevTip.set(tipPts[0], tipPts[1], tipPts[2]);
      const tipJump = prevTip.distanceTo(tipWorld);

      if (tipJump > 22.0) {
        reset();
        return;
      }

      const subSteps = activeAmp > 0 && tipJump > 0.9 ? (tipJump > 2.4 ? 3 : 2) : 1;
      for (let s = 1; s <= subSteps; s++) {
        const f = s / subSteps;
        midBase.lerpVectors(prevBase, baseWorld, f);
        midTip.lerpVectors(prevTip, tipWorld, f);
        shiftIn(midBase.x, midBase.y, midBase.z, midTip.x, midTip.y, midTip.z, activeAmp);
      }
    }

    let maxVis = 0;
    for (let i = 0; i < N; i++) {
      const lifeNorm = clamp(sampleLife[i] / maxLife);
      const a = sampleAmp[i] * lifeNorm;
      if (a > maxVis) maxVis = a;
      const vIdx = i * 2;
      alphas[vIdx] = a;
      alphas[vIdx + 1] = a;
    }

    if (maxVis < 0.015) {
      mesh.visible = false;
      if (activeAmp <= 0) initialized = false;
      return;
    }

    for (let i = 0; i < N; i++) {
      const i3 = i * 3;
      const pIdx = i * 6;
      vTmp.set(basePts[i3], basePts[i3 + 1], basePts[i3 + 2]).applyMatrix4(invRootMat);
      positions[pIdx + 0] = vTmp.x;
      positions[pIdx + 1] = vTmp.y;
      positions[pIdx + 2] = vTmp.z;

      vTmp.set(tipPts[i3], tipPts[i3 + 1], tipPts[i3 + 2]).applyMatrix4(invRootMat);
      positions[pIdx + 3] = vTmp.x;
      positions[pIdx + 4] = vTmp.y;
      positions[pIdx + 5] = vTmp.z;
    }

    posAttr.needsUpdate = true;
    alphaAttr.needsUpdate = true;
    mesh.visible = true;
  }

  function dispose() {
    mesh.removeFromParent();
    geo.dispose();
    mat.dispose();
  }

  return { mesh, step, reset, dispose };
}

function skinArmor(T, geometry, bones) {
  const pos = geometry.attributes.position, indices = geometry.index.array;
  const ids = new Map(bones.map((b, i) => [b.name, i]));
  const lookup = new Map(), points = [], refs = new Uint16Array(pos.count);
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
    const key = [x, y, z].map(n => Math.round(n * 1e5)).join(',');
    if (!lookup.has(key)) {
      lookup.set(key, points.length);
      points.push({ x, y, z, neighbors: new Set(), weights: new Float32Array(bones.length) });
    }
    refs[i] = lookup.get(key);
  }
  for (let i = 0; i < indices.length; i += 3) {
    for (let k = 0; k < 3; k++) {
      const a = points[refs[indices[i + k]]], b = points[refs[indices[i + (k + 1) % 3]]];
      a.neighbors.add(b); b.neighbors.add(a);
    }
  }
  function island(x, y, z, within) {
    let best = Infinity, seed;
    for (const p of points) {
      const dx = p.x - x, dy = p.y - y, dz = p.z - z;
      const d = dx * dx + dy * dy + dz * dz;
      if (d < best && within(p)) { seed = p; best = d; }
    }
    if (!seed) throw new Error('Nemesis mesh does not match the bind pose');
    const found = new Set([seed]);
    for (const p of found) for (const q of p.neighbors) if (!found.has(q) && within(q)) found.add(q);
    return found;
  }
  const sword = island(-0.39, -0.83, 0.1, p => p.x < -0.13 && p.z > 0.028 && (p.y < 0.405 || p.x < -0.302));
  const below = p => p.y < -0.17;
  const cape = island(0, -0.82, -0.44, below);
  const right = island(-0.16, -0.87, -0.03, below);
  const left = island(0.27, -0.87, 0.23, below);
  for (const p of points) {
    const { x, y, z, weights: w } = p;
    const mix = (a, b, t) => { w[ids.get(a)] = 1 - t; w[ids.get(b)] = t; };
    if (sword.has(p)) {
      w[ids.get('sword')] = 1;
    } else if (left.has(p) || right.has(p)) {
      const side = left.has(p) ? 'L' : 'R';
      mix('thigh_' + side, 'shin_' + side, smooth(-0.18, -0.42, y));
    } else if (cape.has(p) || (y < 0.32 && (z < -0.12 || x > 0.45))) {
      mix('pelvis', 'cape', smooth(0.24, -0.52, y));
    } else if (y < -0.17) {
      w[ids.get('pelvis')] = 1;
    } else if (x < -0.13 && y > 0.26) {
      mix('spine', 'arm_R', smooth(-0.12, -0.32, x));
    } else if (y > 0.55 && x > -0.12 && x < 0.21) {
      mix('spine', 'head', smooth(0.55, 0.69, y));
    } else if (x > 0.20 && z > 0.04 && y > -0.12) {
      mix('spine', 'arm_L', smooth(0.20, 0.33, x) * smooth(0.62, 0.26, y));
    } else if (y < 0 && Math.abs(x) > 0.09) {
      mix('pelvis', x > 0 ? 'thigh_L' : 'thigh_R', smooth(0, -0.18, y));
    } else {
      mix('pelvis', 'spine', smooth(0.06, 0.43, y));
    }
  }
  for (let pass = 0; pass < 3; pass++) {
    for (const p of points) {
      if (sword.has(p) && (p.y < 0.32 || p.y > 0.62)) continue;
      const next = p.next = new Float32Array(bones.length);
      for (const q of p.neighbors) {
        for (let k = 0; k < next.length; k++) next[k] += q.weights[k];
      }
      for (let k = 0; k < next.length; k++) next[k] = p.weights[k] * 0.5 + next[k] * 0.5 / p.neighbors.size;
    }
    for (const p of points) if (p.next) p.weights = p.next;
  }
  const index = new Uint16Array(pos.count * 4), weight = new Float32Array(pos.count * 4);
  for (const p of points) p.order = bones.map((_, i) => i).sort((a, b) => p.weights[b] - p.weights[a]).slice(0, 4);
  for (let i = 0; i < pos.count; i++) {
    const p = points[refs[i]];
    const sum = p.order.reduce((a, k) => a + p.weights[k], 0);
    for (let j = 0; j < 4; j++) {
      const k = p.order[j];
      index[4 * i + j] = k;
      weight[4 * i + j] = p.weights[k] / sum;
    }
  }
  geometry.setAttribute('skinIndex', new T.BufferAttribute(index, 4));
  geometry.setAttribute('skinWeight', new T.BufferAttribute(weight, 4));
}

export function createNemesis(T, asset, boss) {
  const source = asset.getObjectByProperty('isMesh', true);
  if (!source?.geometry?.index) throw new Error('Missing Dragon Nemesis mesh');
  const { geometry, material } = source;
  geometry.computeBoundingBox();
  const bounds = geometry.boundingBox;
  const model = new T.Group();
  model.name = 'Dragon Nemesis';
  const mesh = new T.SkinnedMesh(geometry, material);
  mesh.name = 'NemesisArmor';
  mesh.frustumCulled = false;
  mesh.castShadow = boss.shadowsOn;
  mesh.receiveShadow = true;

  const bones = [], joints = {}, boneSprings = {};
  function bone(name, parent, x, y, z) {
    const b = new T.Bone();
    b.name = name;
    b.position.set(x, y, z);
    if (parent) b.position.sub(parent.userData.pivot);
    b.userData.pivot = new T.Vector3(x, y, z);
    (parent || mesh).add(b);
    bones.push(b);
    joints[name] = b;
    boneSprings[name] = { sx: makeSpring(0), sy: makeSpring(0), sz: makeSpring(0) };
    return b;
  }
  const root = bone('root', null, 0, 0, 0);
  const pelvis = bone('pelvis', root, 0.04, 0.025, 0.07);
  const spine = bone('spine', pelvis, 0.04, 0.17, 0.08);
  const head = bone('head', spine, 0.055, 0.585, 0.11);
  const arm = bone('arm_R', spine, -0.13, 0.49, 0.055);
  const sword = bone('sword', arm, -0.385, 0.55, 0.10);
  const offhand = bone('arm_L', spine, 0.275, 0.44, 0.19);
  const cape = bone('cape', pelvis, 0.04, 0.37, -0.11);
  for (const [side, x, z] of [['L', 0.20, 0.20], ['R', -0.12, -0.035]]) {
    const thigh = bone('thigh_' + side, pelvis, x, 0.01, z);
    bone('shin_' + side, thigh, x, -0.32, z + 0.05);
  }
  skinArmor(T, geometry, bones);
  mesh.bind(new T.Skeleton(bones));
  model.add(mesh);

  // Live Greatsword World-Tracking Anchors (base near crossguard, tip at greatsword point)
  const swordBaseAnchor = new T.Object3D();
  swordBaseAnchor.name = 'NemesisSwordBaseAnchor';
  swordBaseAnchor.position.set(-0.005, -0.20, -0.003);
  sword.add(swordBaseAnchor);

  const swordTipAnchor = new T.Object3D();
  swordTipAnchor.name = 'NemesisSwordTipAnchor';
  swordTipAnchor.position.set(-0.005, -1.54, -0.003);
  sword.add(swordTipAnchor);

  // Bone-anchored glowing infernal magma blade aura (2 lightweight additive meshes on sword bone)
  const auraUniforms = { uTime: { value: 0 }, uIntensity: { value: 0.28 } };
  const bladeCoreGeo = buildBladeAuraGeometry(T, -0.22, -0.58, -1.56, 0.145, 0.122, 0.052, 0.044);
  const bladeFlareGeo = buildBladeAuraGeometry(T, -0.18, -0.56, -1.68, 0.215, 0.178, 0.076, 0.058);
  const bladeCoreMat = createBladeAuraMaterial(T, auraUniforms, false);
  const bladeFlareMat = createBladeAuraMaterial(T, auraUniforms, true);
  const bladeCore = new T.Mesh(bladeCoreGeo, bladeCoreMat);
  bladeCore.name = 'NemesisBladeCore';
  bladeCore.position.set(-0.005, 0, -0.003);
  bladeCore.renderOrder = 2;
  bladeCore.frustumCulled = false;
  bladeCore.castShadow = false;
  bladeCore.receiveShadow = false;
  const bladeFlare = new T.Mesh(bladeFlareGeo, bladeFlareMat);
  bladeFlare.name = 'NemesisBladeFlare';
  bladeFlare.position.set(-0.005, 0, -0.003);
  bladeFlare.renderOrder = 2;
  bladeFlare.frustumCulled = false;
  bladeFlare.castShadow = false;
  bladeFlare.receiveShadow = false;
  sword.add(bladeCore);
  sword.add(bladeFlare);

  // Live GPU World-Space Infernal BladeRibbon (28 samples = 56 verts, 0 idle DC)
  const bladeRibbon = createInfernalBladeRibbon(T, 28);

  const scale = NEMESIS_HEIGHT / (bounds.max.y - bounds.min.y);
  model.scale.setScalar(scale);
  model.position.y = -bounds.min.y * scale;
  const baseY = model.position.y;

  // Keep the original albedo, normals and metal/roughness; use red seams as glowing lava channels
  const heat = { value: 0 }, flash = { value: 0 }, burn = { value: 0 };
  material.metalness = 0.56;
  material.roughness = 0.86;
  material.onBeforeCompile = shader => {
    Object.assign(shader.uniforms, { nemHeat: heat, nemFlash: flash, nemBurn: burn });
    shader.fragmentShader = 'uniform float nemHeat, nemFlash, nemBurn;\n' + shader.fragmentShader
      .replace('#include <opaque_fragment>', `
        float rim = 1.0 - clamp(dot(normalize(vViewPosition),normal),0.0,1.0);
        float red = smoothstep(0.045,0.40,diffuseColor.r-max(diffuseColor.g,diffuseColor.b));
        outgoingLight += diffuseColor.rgb*0.54 + vec3(0.095,0.075,0.084)*rim;
        outgoingLight += vec3(1.0,0.105,0.012)*red*(0.4+nemHeat);
        outgoingLight += vec3(0.86,0.095,0.014)*rim*rim*(0.15+nemHeat*0.32);
        outgoingLight += vec3(1.0,0.78,0.49)*nemFlash;
        #ifdef USE_MAP
          if(nemBurn>0.0){
            float cinder=fract(sin(dot(floor(vMapUv*190.0),vec2(12.9898,78.233)))*43758.5453);
            if(cinder<nemBurn) discard;
            outgoingLight+=vec3(3.0,0.42,0.04)*(1.0-smoothstep(nemBurn,nemBurn+0.09,cinder));
          }
        #endif
        #include <opaque_fragment>`);
  };
  material.customProgramCacheKey = () => 'nemesis-lava-v2';

  // Critically-damped springs for locomotion, posture, floor pin, aura & slash intensity
  const spWalk = makeSpring(0);
  const spTurnLead = makeSpring(0);
  const spStrafe = makeSpring(0);
  const spFwd = makeSpring(0);
  const spModelY = makeSpring(baseY);
  const spAura = makeSpring(0.28);
  const spSlashIntensity = makeSpring(0);

  let cycle = 0, clock = 0, rage = 0;
  let kneelW = 0, impactW = 0, crackW = 0, novaW = 0, shiftW = 0, cleaveW = 0, leapW = 0, lungeW = 0, hurtW = 0;
  let airborneS = 0, leapProgS = 0, chargeS = 0, atkBlendS = 0;
  let fbSpeed = 0, fbVFwd = 0, fbVRight = 0, fbYawVel = 0;
  let liveSlashIntensity = 0;

  const last = boss.pos.clone();
  let lastYaw = Number.isFinite(boss.yaw) ? boss.yaw : 0;
  const soleLocalL = new T.Vector3(0, bounds.min.y - (-0.32), 0);
  const soleLocalR = new T.Vector3(0, bounds.min.y - (-0.32), 0);
  const vSoleL = new T.Vector3();
  const vSoleR = new T.Vector3();
  const vBaseLocal = new T.Vector3();
  const vTipLocal = new T.Vector3();
  const vBaseWorld = new T.Vector3();
  const vTipWorld = new T.Vector3();
  const mRenderRoot = new T.Matrix4();
  const mInvRenderRoot = new T.Matrix4();
  const qRenderRoot = new T.Quaternion();
  const eRenderRoot = new T.Euler();
  const vRenderPos = new T.Vector3();
  const vRenderScale = new T.Vector3(1, 1, 1);

  const poseBody = new Float32Array(TRACK_LEN);
  const poseArm = new Float32Array(TRACK_LEN);
  const poseSword = new Float32Array(TRACK_LEN);
  const finite = (v, fb = 0) => Number.isFinite(v) ? v : fb;
  const clampR = (v, lo, hi) => v < lo ? lo : v > hi ? hi : v;
  const wrapAngle = a => Math.atan2(Math.sin(a), Math.cos(a));
  const bell = (t, at, width) => {
    const z = (t - at) / (width || 1);
    return Math.exp(-(z * z));
  };

  function getSwordTipWorldPos(outVec) {
    const target = outVec || new T.Vector3();
    boss.root.updateMatrixWorld(true);
    return swordTipAnchor.getWorldPosition(target);
  }

  function getSwordBaseWorldPos(outVec) {
    const target = outVec || new T.Vector3();
    boss.root.updateMatrixWorld(true);
    return swordBaseAnchor.getWorldPosition(target);
  }

  function getSlashIntensity() {
    return clamp(liveSlashIntensity);
  }

  function clearAttackFX() {
    liveSlashIntensity = 0;
    snapSpring(spSlashIntensity, 0);
    bladeRibbon.reset();
  }

  function springTurn(name, b, tx, ty, tz, omega, dt, initial) {
    const sp = boneSprings[name];
    if (initial) {
      b.rotation.x = snapSpring(sp.sx, tx);
      b.rotation.y = snapSpring(sp.sy, ty);
      b.rotation.z = snapSpring(sp.sz, tz);
    } else {
      b.rotation.x = springDamp(sp.sx, tx, omega, dt);
      b.rotation.y = springDamp(sp.sy, ty, omega, dt);
      b.rotation.z = springDamp(sp.sz, tz, omega, dt);
    }
  }

  function update(dt, _t = 0, initial = false) {
    if (!initial && !(dt > 0)) return;
    const safeDt = initial ? 0 : clampR(dt, 0, 0.1);
    const time = finite(boss.stateT, 0);
    const isDead = !!boss.dead || finite(boss.dying, 0) > 0 || boss.state === 'dead';
    const attack = !isDead && boss.state === 'attack' ? (boss.attackId || '') : '';
    const curYaw = finite(boss.yaw, 0);
    const dx = boss.pos.x - last.x, dz = boss.pos.z - last.z;
    const dist = initial ? 0 : Math.hypot(dx, dz);
    const dYaw = initial ? 0 : wrapAngle(curYaw - lastYaw);
    last.copy(boss.pos);
    lastYaw = curYaw;

    // Shared smooth-locomotion contract (boss.locoVersion >= 1) with clean fallback for unit tests
    const hasLoco = finite(boss.locoVersion, 0) >= 1;
    const maxSpd = Math.max(1, finite(boss.maxSpeed, 5.2));
    let moveSpeed = 0, speedNorm = 0, vFwd = 0, vRight = 0, yawVel = 0, turnLead = 0, lungeFactor = 0, airborne = 0, leapProgress = 0, castCharge = 0;
    if (hasLoco) {
      moveSpeed = Math.max(0, finite(boss.moveSpeed, 0));
      speedNorm = clampR(finite(boss.speedNorm, moveSpeed / maxSpd), 0, 1.5);
      vFwd = finite(boss.vFwd, 0);
      vRight = finite(boss.vRight, 0);
      yawVel = finite(boss.yawVel, 0);
      turnLead = clampR(finite(boss.turnLead, clampR(yawVel / 3.4, -1, 1)), -1, 1);
      lungeFactor = clampR(finite(boss.lungeFactor, 0), 0, 1);
      airborne = clampR(finite(boss.airborne, 0), 0, 1);
      leapProgress = clampR(finite(boss.leapProgress, 0), 0, 1);
      castCharge = clampR(finite(boss.castCharge, 0), 0, 1);
    } else {
      const validStep = !initial && safeDt > 1e-4 && dist < 4.5;
      const rawSpd = validStep ? dist / safeDt : 0;
      const sinY = Math.sin(curYaw), cosY = Math.cos(curYaw);
      const rawFwd = validStep ? (dx * sinY + dz * cosY) / safeDt : 0;
      const rawRight = validStep ? (dx * cosY - dz * sinY) / safeDt : 0;
      const rawYawV = !initial && safeDt > 1e-4 && Math.abs(dYaw) < 2.5 ? dYaw / safeDt : 0;
      const kFb = initial ? 1 : 1 - Math.exp(-safeDt * 12);
      fbSpeed += (rawSpd - fbSpeed) * kFb;
      fbVFwd += (rawFwd - fbVFwd) * kFb;
      fbVRight += (rawRight - fbVRight) * kFb;
      fbYawVel += (rawYawV - fbYawVel) * (initial ? 1 : 1 - Math.exp(-safeDt * 9));
      moveSpeed = fbSpeed;
      speedNorm = clampR(fbSpeed / maxSpd, 0, 1.5);
      vFwd = fbVFwd;
      vRight = fbVRight;
      yawVel = fbYawVel;
      turnLead = clampR(fbYawVel / 3.4, -1, 1);
      if (attack === 'meteor_leap') {
        leapProgress = clamp(time / 1.05);
        airborne = time <= 1.06 ? Math.sin(Math.PI * leapProgress) : 0;
      }
      if (attack === 'inferno_nova') {
        castCharge = smooth(0, 1.25, time) * (1 - smooth(1.32, 1.5, time));
      } else if (attack === 'hellfire_fissures') {
        castCharge = smooth(0, 0.34, time) * (1 - smooth(0.38, 0.55, time));
      }
    }

    // Detect magma_cleave lunge impulse even when fallback telemetry is used
    let cleaveLunge = lungeFactor;
    if (attack === 'magma_cleave') {
      const hits = boss.phase > 1 ? 3 : 2;
      for (let i = 0; i < hits; i++) {
        const impactT = 0.42 + i * 0.56;
        if (time >= impactT - 0.28 && time <= impactT + 0.08) {
          const lf = Math.sin(Math.PI * clamp((time - (impactT - 0.28)) / 0.36));
          if (lf > cleaveLunge) cleaveLunge = lf;
        }
      }
    }
    if (isDead) {
      moveSpeed = speedNorm = vFwd = vRight = yawVel = turnLead = cleaveLunge = airborne = castCharge = 0;
    }

    const kSlow = initial ? 1 : 1 - Math.exp(-safeDt * 6.5);
    const kMed = initial ? 1 : 1 - Math.exp(-safeDt * 11.0);
    const kFast = initial ? 1 : 1 - Math.exp(-safeDt * 18.0);

    const death = isDead ? clamp(1 - finite(boss.dying, 0) / 2.6) : 0;
    const rawKneel = isDead ? smooth(0, 0.48, death) : (finite(boss.staggeredT, 0) > 0 || boss.state === 'staggered' ? 1 : 0);
    const rawLeap = attack === 'meteor_leap' ? Math.max(airborne, time <= 1.06 ? Math.sin(Math.PI * clamp(time / 1.05)) : 0) : 0;
    const rawImpact = attack === 'meteor_leap' ? bell(time, 1.05, 0.16) : 0;
    const rawCrack = attack === 'hellfire_fissures' ? bell(time, 0.39, 0.16) : 0;
    const rawNova = attack === 'inferno_nova' ? smooth(0, 1.30, time) * (1 - smooth(1.42, 1.96, time)) : 0;
    const rawShift = !isDead && boss.state === 'phase_shift' ? Math.sin(Math.PI * clamp(time / 1.25)) : 0;
    const rawCleave = attack === 'magma_cleave' ? 1 : 0;

    rage += ((boss.phase > 1 ? 1 : 0) - rage) * (initial ? 1 : 1 - Math.exp(-4 * safeDt));
    kneelW += (rawKneel - kneelW) * kMed;
    leapW += (rawLeap - leapW) * kFast;
    impactW += (rawImpact - impactW) * kFast;
    crackW += (rawCrack - crackW) * kFast;
    novaW += (rawNova - novaW) * kMed;
    shiftW += (rawShift - shiftW) * kMed;
    cleaveW += (rawCleave - cleaveW) * kFast;
    lungeW += (cleaveLunge - lungeW) * kFast;
    hurtW += (clamp(finite(boss.hurt, 0)) - hurtW) * kFast;

    const turnLeadS = initial ? snapSpring(spTurnLead, turnLead) : springDamp(spTurnLead, turnLead, 13.0, safeDt);
    const strafeS = initial ? snapSpring(spStrafe, clampR(vRight / maxSpd, -1.2, 1.2)) : springDamp(spStrafe, clampR(vRight / maxSpd, -1.2, 1.2), 13.0, safeDt);
    const fwdS = initial ? snapSpring(spFwd, clampR(vFwd / maxSpd, -1.2, 1.5)) : springDamp(spFwd, clampR(vFwd / maxSpd, -1.2, 1.5), 13.0, safeDt);

    airborneS += (airborne - airborneS) * kFast;
    chargeS += (castCharge - chargeS) * kMed;
    if (attack === 'meteor_leap') {
      const targetLp = hasLoco && leapProgress > 0 ? leapProgress : clamp(time / 1.05);
      leapProgS += (targetLp - leapProgS) * kFast;
    } else {
      leapProgS += (0 - leapProgS) * kSlow;
    }

    // Continuous velocity-driven stride + active magma_cleave lunge footwork + smooth coast-to-neutral
    const locoDrive = isDead ? 0 : Math.max(speedNorm, lungeW * 1.25);
    const groundMask = (1 - airborneS * 0.92) * (1 - kneelW * 0.75) * (1 - smooth(0, 0.2, death));
    const walkTarget = clamp(locoDrive * groundMask);
    const walk = initial ? snapSpring(spWalk, walkTarget) : springDamp(spWalk, walkTarget, 12.0, safeDt);

    if (locoDrive >= 0.08 && !isDead && airborneS < 0.55) {
      const strideSpeed = Math.max(moveSpeed, lungeW * 7.2);
      cycle += strideSpeed * safeDt * 1.46;
    } else if (!initial) {
      const neutral = Math.round(cycle / Math.PI) * Math.PI;
      cycle += (neutral - cycle) * (1 - Math.exp(-7.5 * safeDt));
    }

    clock += safeDt * (1.85 + 0.56 * rage) * (1 - 0.75 * smooth(0, 0.4, death));
    const aliveMask = 1 - smooth(0, 0.35, death);
    const step = Math.sin(cycle) * walk, breath = Math.sin(clock) * aliveMask;
    const bankAtten = 1 - smooth(0, 0.3, death);
    const strafeRoll = strafeS * bankAtten;
    const turnBank = turnLeadS * bankAtten;

    // 1. Heroic Battle-Ready Greatsword Stance (idle & dynamic athletic sword-knight stride)
    let pelRx = 0.025 * breath + 0.19 * kneelW + 0.07 * lungeW;
    let pelRy = 0.085 * step + 0.09 * strafeRoll * step + 0.08 * turnBank;
    let pelRz = 0.032 * step - 0.06 * turnBank - 0.07 * strafeRoll;

    let spRx = 0.04 + 0.025 * breath + 0.11 * walk + 0.23 * kneelW - 0.14 * shiftW - 0.09 * hurtW + 0.08 * fwdS * bankAtten;
    let spRy = -0.10 * (1 - 0.45 * walk) - 0.16 * step + 0.18 * turnBank - 0.06 * strafeRoll + 0.028 * Math.sin(clock * 0.6);
    let spRz = 0.02 * breath + 0.06 * kneelW - 0.10 * turnBank - 0.09 * strafeRoll;

    let hdRx = 0.07 + 0.10 * kneelW - 0.22 * shiftW - 0.05 * chargeS;
    let hdRy = 0.10 * (1 - 0.45 * walk) + 0.08 * step + 0.038 * Math.sin(clock * 0.64) + 0.28 * turnBank;
    let hdRz = -0.06 * turnBank + 0.04 * strafeRoll;

    const deathFall = smooth(0.12, 0.85, death);
    const guardAtten = (1 - 0.65 * kneelW) * (1 - deathFall);
    let armRx = (-0.44 + 0.04 * breath + 0.10 * walk + 0.14 * step) * guardAtten - 0.14 * kneelW * (1 - deathFall) - 0.78 * deathFall - 1.10 * shiftW;
    let armRy = (-0.08 + 0.03 * breath - 0.06 * walk + 0.08 * step) * guardAtten - 0.12 * shiftW;
    let armRz = (-0.22 - 0.03 * breath - 0.07 * walk - 0.06 * step) * guardAtten - 0.38 * deathFall - 0.34 * shiftW;

    let swRx = (-0.44 - 0.04 * breath - 0.08 * walk - 0.10 * step) * guardAtten - 0.16 * kneelW * (1 - deathFall) - 0.62 * deathFall - 0.16 * shiftW;
    let swRy = (0.04 + 0.06 * turnBank + 0.05 * step) * guardAtten;
    let swRz = (-0.14 + 0.02 * breath - 0.06 * walk + 0.08 * step) * guardAtten - 0.22 * deathFall - 0.14 * shiftW;

    let offRx = (-0.26 - 0.04 * breath - 0.28 * step) * guardAtten + 0.16 * kneelW - 0.72 * shiftW;
    let offRy = (0.14 - 0.08 * turnBank) * guardAtten;
    let offRz = (0.14 + 0.03 * breath + 0.06 * walk) * guardAtten + 0.36 * shiftW;

    let crouch = 0.22 * kneelW + 0.04 * walk;
    let capeRx = 0.08 + 0.035 * Math.sin(clock * 1.4) + 0.24 * walk + 0.20 * lungeW + 0.26 * shiftW;
    let capeRy = 0.05 * breath - 0.22 * turnBank - 0.14 * strafeRoll;
    let capeRz = 0.035 * step + 0.10 * turnBank + 0.12 * strafeRoll;

    // 2. Movie-Grade Greatsword Attack Choreography + Active Slash Intensity Envelope
    let activeTrack = null;
    let trackSpeed = 0;
    let rawSlashInt = shiftW * 0.55;
    if (attack === 'magma_cleave') {
      activeTrack = boss.phase > 1 ? CLEAVE_P2_KEYS : CLEAVE_P1_KEYS;
      trackSpeed = 1.0;
      const c1 = bell(time, 0.42, 0.25);
      const c2 = bell(time, 0.98, 0.25);
      const c3 = boss.phase > 1 ? bell(time, 1.54, 0.26) * 1.15 : 0;
      const cleaveHold = smooth(0.16, 0.28, time) * (1 - smooth(boss.phase > 1 ? 1.78 : 1.30, boss.phase > 1 ? 2.05 : 1.56, time)) * 0.46;
      rawSlashInt = Math.max(rawSlashInt, clamp(Math.max(cleaveHold, c1 * 1.08 + c2 * 1.10 + c3)));
    } else if (attack === 'hellfire_fissures') {
      activeTrack = FISSURE_KEYS;
      trackSpeed = 0.95;
      rawSlashInt = Math.max(rawSlashInt, clamp(bell(time, 0.38, 0.20) * 1.15));
    } else if (attack === 'meteor_leap') {
      activeTrack = LEAP_KEYS;
      trackSpeed = 0.95;
      rawSlashInt = Math.max(rawSlashInt, clamp(smooth(0.45, 0.78, time) * (1 - smooth(1.16, 1.38, time))));
    } else if (attack === 'inferno_nova') {
      activeTrack = NOVA_KEYS;
      trackSpeed = 0.90;
      // Blazing ribbon during overhead hoist-to-vertical sword-plunge drive (0.90..1.42s)!
      const plungeCut = smooth(0.86, 1.06, time) * (1 - smooth(1.36, 1.56, time));
      const hoistFlare = smooth(0.16, 0.42, time) * (1 - smooth(0.70, 0.90, time)) * 0.45;
      rawSlashInt = Math.max(rawSlashInt, clamp(plungeCut * 1.15 + hoistFlare));
    }

    if (isDead) rawSlashInt = 0;
    liveSlashIntensity = initial
      ? snapSpring(spSlashIntensity, rawSlashInt)
      : clamp(springDamp(spSlashIntensity, rawSlashInt, 20.0, safeDt));

    let atkGlow = 0.28 + 0.22 * rage + 0.06 * breath + 0.95 * shiftW;
    let rawAtkBlend = 0;
    if (activeTrack && !isDead) {
      const tEnd = activeTrack[activeTrack.length - 1][0];
      // Kinematic chain overlap: pelvis/spine lead +22ms, arm on beat, sword snaps -18ms behind!
      evalTrack(activeTrack, clampR(time + 0.022, 0, tEnd), poseBody);
      evalTrack(activeTrack, clampR(time, 0, tEnd), poseArm);
      evalTrack(activeTrack, clampR(time - 0.018, 0, tEnd), poseSword);

      // Subtle magma channeling tremor during overhead Sword-Plunge Awakening hoist (0.42..0.94s)
      const novaQuiver = attack === 'inferno_nova'
        ? smooth(0.40, 0.88, time) * (1 - smooth(0.92, 1.06, time)) * Math.sin(clock * 28) * 0.032
        : 0;
      const wBody = poseBody[0], wArm = poseArm[0], wSw = poseSword[0];
      rawAtkBlend = Math.max(wBody, wArm, wSw);

      const mix = (base, tgt, w) => base + (tgt - base) * w;
      pelRx = mix(pelRx, poseBody[1] + 0.06 * lungeW, wBody);
      pelRy = mix(pelRy, poseBody[2] + 0.08 * turnBank, wBody);
      spRx = mix(spRx, poseBody[3] + novaQuiver, wBody);
      spRy = mix(spRy, poseBody[4] + 0.12 * turnBank, wBody);
      spRz = mix(spRz, poseBody[5] - 0.06 * turnBank, wBody);
      hdRx = mix(hdRx, poseBody[6], wBody);
      hdRy = mix(hdRy, -poseBody[4] * 0.55 + 0.22 * turnBank, wBody);

      armRx = mix(armRx, poseArm[7] + novaQuiver, wArm);
      armRy = mix(armRy, poseArm[8], wArm);
      armRz = mix(armRz, poseArm[9], wArm);

      swRx = mix(swRx, poseSword[10] - novaQuiver, wSw);
      swRy = mix(swRy, poseSword[11], wSw);
      swRz = mix(swRz, poseSword[12], wSw);

      offRx = mix(offRx, poseArm[13], wArm);
      offRy = mix(offRy, poseArm[14], wArm);
      offRz = mix(offRz, poseArm[15], wArm);

      crouch = mix(crouch, poseBody[16], wBody) + 0.10 * impactW;
      capeRx = mix(capeRx, poseBody[17] + 0.05 * Math.sin(clock * 2.2), wBody);
      capeRy += -poseBody[4] * 0.32 * wBody;
      atkGlow = mix(atkGlow, poseArm[18] + 0.25 * rage, wArm);
    }

    // Smoothly attenuate attack blend into kneel/death so stagger or kill mid-swing never pops
    atkBlendS += (rawAtkBlend * trackSpeed * (1 - kneelW * 0.85) - atkBlendS) * kFast;
    const omegaBody = 17.0 + 9.0 * atkBlendS;
    const omegaWeapon = 19.0 + 11.0 * atkBlendS;
    const omegaCape = 12.0 + 5.0 * atkBlendS;

    springTurn('pelvis', pelvis, pelRx, pelRy, pelRz, omegaBody, safeDt, initial);
    springTurn('spine', spine, spRx, spRy, spRz, omegaBody, safeDt, initial);
    springTurn('head', head, hdRx, hdRy, hdRz, omegaBody, safeDt, initial);
    springTurn('arm_R', arm, armRx, armRy, armRz, omegaWeapon, safeDt, initial);
    springTurn('sword', sword, swRx, swRy, swRz, omegaWeapon, safeDt, initial);
    springTurn('arm_L', offhand, offRx, offRy, offRz, omegaBody, safeDt, initial);
    springTurn('cape', cape, capeRx, capeRy, capeRz, omegaCape, safeDt, initial);

    // Sculpted aerial leg tuck during meteor_leap, deep knightly kneel during inferno_nova & athletic stride
    const leapActive = Math.max(leapW, airborneS);
    const leapLaunch = leapActive * smooth(0.0, 0.14, leapProgS) * (1 - smooth(0.32, 0.54, leapProgS));
    const leapApex = leapActive * smooth(0.24, 0.46, leapProgS) * (1 - smooth(0.62, 0.84, leapProgS));
    const leapDive = leapActive * smooth(0.56, 0.78, leapProgS) * (1 - smooth(0.95, 1.0, leapProgS));
    const novaKneel = attack === 'inferno_nova' ? smooth(1.06, 1.32, time) * (1 - smooth(1.56, 1.84, time)) : 0;

    for (const side of ['L', 'R']) {
      const s = side === 'L' ? 1 : -1;
      const lift = walk * Math.max(0, s * Math.cos(cycle));
      const lungeDrive = lungeW * 0.22 * s * step;
      const strafeFoot = strafeRoll * 0.10 * s * (0.5 + 0.5 * Math.cos(cycle));
      const aerialThigh = -0.26 * leapW - 0.22 * leapLaunch - 0.20 * leapApex + 0.14 * leapDive;
      const aerialShin = 0.38 * leapW + 0.28 * leapLaunch + 0.26 * leapApex - 0.10 * leapDive;
      // Asymmetric heroic one-knee plunge stance during Inferno Nova detonation!
      const nkThigh = novaKneel * (s > 0 ? -0.34 : 0.22);
      const nkShin = novaKneel * (s > 0 ? 0.18 : 0.42);
      springTurn(
        'thigh_' + side,
        joints['thigh_' + side],
        -0.24 * s * step - lungeDrive - 0.20 * lift - crouch + aerialThigh + nkThigh,
        0,
        strafeFoot,
        omegaBody,
        safeDt,
        initial
      );
      springTurn(
        'shin_' + side,
        joints['shin_' + side],
        0.36 * lift + 1.55 * crouch + aerialShin + nkShin,
        0,
        0,
        omegaBody,
        safeDt,
        initial
      );
    }

    // Critically-damped floor-pinning after updating world matrices
    let targetY = baseY + 0.063 * step * step - 0.53 * crouch - 3.2 * smooth(0.22, 0.98, death);
    const pinWeight = (1 - smooth(0.0, 0.16, death)) * (1 - smooth(0.04, 0.20, leapActive));
    if (pinWeight > 0.01) {
      boss.root.updateMatrixWorld(true);
      vSoleL.copy(soleLocalL);
      vSoleR.copy(soleLocalR);
      joints.shin_L.localToWorld(vSoleL);
      joints.shin_R.localToWorld(vSoleR);
      const minSoleY = Math.min(vSoleL.y, vSoleR.y);
      if (Number.isFinite(minSoleY)) {
        const pinDelta = clampR(boss.pos.y - minSoleY, -0.32, 0.32);
        targetY += pinDelta * pinWeight * 0.45;
      }
    }
    model.position.y = initial
      ? snapSpring(spModelY, targetY)
      : springDamp(spModelY, targetY, 26.0, safeDt);
    boss.root.updateMatrixWorld(true);

    // Update Live World-Space Infernal BladeRibbon (0 idle DC)
    if (isDead || death > 0.15) {
      bladeRibbon.reset();
    } else {
      mInvRenderRoot.copy(boss.root.matrixWorld).invert();
      swordBaseAnchor.getWorldPosition(vBaseWorld);
      swordTipAnchor.getWorldPosition(vTipWorld);
      bladeRibbon.step(safeDt, clock, vBaseWorld, vTipWorld, liveSlashIntensity, mInvRenderRoot);
    }

    // Update infernal armor seams + bone-anchored magma blade aura (fades cleanly to 0 on death!)
    const targetAura = Math.max(0, atkGlow * (1 - smooth(0.05, 0.55, death)));
    const auraS = initial
      ? snapSpring(spAura, targetAura)
      : springDamp(spAura, targetAura, 14.0, safeDt);
    auraUniforms.uTime.value = clock;
    auraUniforms.uIntensity.value = Math.max(0, auraS);
    const auraVis = auraS > 0.01;
    bladeCore.visible = auraVis;
    bladeFlare.visible = auraVis;

    heat.value = 0.17 + 0.09 * breath + 0.43 * rage + 1.24 * novaW + shiftW + 0.55 * cleaveW * atkBlendS + 0.6 * leapW + 0.8 * crackW + 0.35 * chargeS + death;
    flash.value = hurtW * 0.96;
    burn.value = smooth(0.18, 0.98, death);
    mesh.castShadow = boss.shadowsOn && death < 0.38;
  }

  function resetPose() {
    for (const b of bones) {
      b.quaternion.identity();
      b.rotation.set(0, 0, 0);
      const sp = boneSprings[b.name];
      if (sp) {
        snapSpring(sp.sx, 0);
        snapSpring(sp.sy, 0);
        snapSpring(sp.sz, 0);
      }
    }
    model.position.y = baseY;
    snapSpring(spWalk, 0);
    snapSpring(spTurnLead, 0);
    snapSpring(spStrafe, 0);
    snapSpring(spFwd, 0);
    snapSpring(spModelY, baseY);
    snapSpring(spAura, 0.28);
    snapSpring(spSlashIntensity, 0);
    cycle = clock = rage = 0;
    kneelW = impactW = crackW = novaW = shiftW = cleaveW = leapW = lungeW = hurtW = 0;
    airborneS = leapProgS = chargeS = atkBlendS = 0;
    fbSpeed = fbVFwd = fbVRight = fbYawVel = 0;
    liveSlashIntensity = 0;
    auraUniforms.uTime.value = 0;
    auraUniforms.uIntensity.value = 0.28;
    bladeCore.visible = true;
    bladeFlare.visible = true;
    bladeRibbon.reset();
    heat.value = flash.value = burn.value = 0;
    mesh.castShadow = boss.shadowsOn;
    last.copy(boss.pos);
    lastYaw = finite(boss.yaw, 0);
    boss.root.updateMatrixWorld(true);
  }

  boss.root.add(model, bladeRibbon.mesh);

  return {
    model,
    mesh,
    joints,
    bladeRibbon,
    update,
    resetPose,
    clearAttackFX,
    getSwordTipWorldPos,
    getSwordBaseWorldPos,
    getSlashIntensity,
    dispose() {
      clearAttackFX();
      bladeRibbon.dispose();
      model.removeFromParent();
      disposeNemesisAsset(model);
    },
  };
}
