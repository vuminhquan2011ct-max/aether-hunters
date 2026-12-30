/**
 * Blood-Red Commander Igris (Solo Leveling) — 5 Canon Knight Skills & ARISE Shadow Army
 *
 * 100% self-contained ES module for Aether Hunters (Three.js r170).
 * Zero external runtime dependencies beyond `THREE`.
 *
 * Exports:
 *   - IGRIS_SKILLS (5 canon skills mapped to keys 1, 2, 3, 4, 5)
 *   - createIgrisSkillSystem({ THREE, scene, P, groundY, burst, addShake, damageTargets, onToast })
 *
 * Engineering Guarantees:
 *   - Strictly 0 raw exponentiation calls and 0 Math exponentiation calls (pure multiplication only — ANGLE/D3D11 safe)
 *   - Strictly 0 draw calls when idle (all pooled meshes visible=false, InstancedMesh count=0, PointLight off)
 *   - ZERO per-frame GC allocations in hot update() loop (all scratch vectors, matrices, quaternions & pools pre-allocated)
 *   - Strict Number.isFinite guards throughout (0 NaN even under NaN/Infinity inputs)
 *   - Clean idempotent dispose() removing root, GPU resources & any optional DOM overlay
 */

const PI = Math.PI;
const TAU = Math.PI * 2;
const HALF_PI = Math.PI * 0.5;

const RING_MAX = 20;
const CRESCENT_MAX = 24;
const RIBBON_MAX = 20;
const PILLAR_MAX = 10;
const SOLDIER_MAX = 2;
const MOTE_MAX = 96;

const clamp = (v, lo, hi) => (v < lo ? lo : v > hi ? hi : v);
const lerp = (a, b, t) => a + (b - a) * t;
const finite = (v, fb = 0) => (typeof v === 'number' && Number.isFinite(v) ? v : fb);
const smoothstep = (e0, e1, x) => {
  if (e0 === e1) return x < e0 ? 0 : 1;
  const t = clamp((x - e0) / (e1 - e0), 0, 1);
  return t * t * (3 - 2 * t);
};
const easeOutCubic = (x) => {
  const inv = 1 - clamp(x, 0, 1);
  return 1 - inv * inv * inv;
};

/* ============================================================================
 * 1. 5 CANON SOLO LEVELING BLOOD-RED KNIGHT SKILLS
 * ============================================================================ */

export const IGRIS_SKILLS = [
  {
    id: 'igris_blood_dash',
    slot: 0,
    key: '1',
    name: 'Huyết Trảm Đột Kích',
    enName: 'Blood-Red Dash Slash',
    shortName: 'Huyết Trảm',
    icon: '⚔️',
    color: '#ff2442',
    cd: 3.5,
    cost: 20,
    dashDist: 13.0,
    radius: 5.5,
    dmg: 48,
    element: 'aether',
    desc: 'Lướt huyết ảnh siêu tốc 13m để lại tàn ảnh đỏ tím và quét sóng xung kích trọng kiếm.',
  },
  {
    id: 'igris_blade_tempest',
    slot: 1,
    key: '2',
    name: 'Bão Kiếm Điều Khí',
    enName: 'Telekinetic Blade Tempest',
    shortName: 'Bão Kiếm',
    icon: '🌪️',
    color: '#ff3860',
    cd: 6.5,
    cost: 28,
    throwDist: 12.0,
    radius: 9.0,
    dur: 2.35,
    dmg: 32,
    element: 'aether',
    desc: 'Phóng trọng kiếm xoay tròn tạo lốc xoáy điều khí bán kính 9m xé nát kẻ địch rồi thu kiếm về tay.',
  },
  {
    id: 'igris_arise',
    slot: 2,
    key: '3',
    name: 'TRỖI DẬY · ARISE!',
    enName: 'Shadow Soldier Legion',
    shortName: 'ARISE!',
    icon: '👑',
    color: '#9b4dff',
    cd: 14.0,
    cost: 42,
    radius: 10.0,
    dur: 25.0,
    soldierCount: 2,
    dmg: 26,
    element: 'electro',
    callout: '「 TRỖI DẬY · ARISE 」',
    desc: 'Sóng bóng tối tím đen bùng nổ, triệu hồi 2 Kỵ Sĩ Bóng Tối truy sát và chém kẻ địch trong 25 giây!',
  },
  {
    id: 'igris_shadow_domain',
    slot: 3,
    key: '4',
    name: 'Lãnh Địa Quân Vương Bóng Tối',
    enName: "Monarch's Shadow Domain",
    shortName: 'Lãnh Địa Bóng Tối',
    icon: '🌌',
    color: '#8b2cff',
    cd: 18.0,
    cost: 55,
    radius: 26.0,
    dur: 10.0,
    dmg: 95,
    element: 'aether',
    desc: 'Bành trướng Lãnh Địa Quân Vương (r=26m): vòm trời hắc huyết, ấn chú bóng tối, cột trụ trỗi dậy và bão trảm hủy diệt.',
  },
  {
    id: 'igris_shadow_blink',
    slot: 4,
    key: '5',
    name: 'Bước Nhảy Huyết Ảnh',
    enName: 'Shadow Blink Execution',
    shortName: 'Huyết Ảnh Bộ',
    icon: '⚡',
    color: '#ff1e56',
    cd: 4.5,
    cost: 22,
    blinkDist: 18.0,
    lockRange: 26.0,
    radius: 5.2,
    dmg: 68,
    element: 'pyro',
    desc: 'Thuấn di tức thì 18m (hoặc ra ngay sau lưng kẻ địch trong 26m) kết liễu bằng nhát trảm huyết ảnh.',
  },
];

/* ============================================================================
 * 2. ANGLE/D3D11-SAFE GLSL SHADERS (PURE MULTIPLICATION ONLY — 0 EXPONENT CALLS)
 * ============================================================================ */

const INST_VERT = /* glsl */ `
attribute vec3 aColor;
attribute float aAlpha;
varying vec2 vUv;
varying vec3 vColor;
varying float vAlpha;
void main() {
  vUv = uv;
  vColor = aColor;
  vAlpha = aAlpha;
  vec4 mvPosition = modelViewMatrix * instanceMatrix * vec4(position, 1.0);
  gl_Position = projectionMatrix * mvPosition;
}
`;

const RING_FRAG = /* glsl */ `
precision mediump float;
uniform float uTime;
varying vec2 vUv;
varying vec3 vColor;
varying float vAlpha;

void main() {
  vec2 p = (vUv - vec2(0.5)) * 2.0;
  float r = length(p);
  if (r > 1.0 || r < 0.18) discard;
  float ang = atan(p.y, p.x);
  float rimOuter = 1.0 - smoothstep(0.015, 0.14, abs(r - 0.86));
  float rimInner = 1.0 - smoothstep(0.012, 0.10, abs(r - 0.56));
  float sweep = 0.65 + 0.35 * sin(ang * 6.0 - uTime * 5.2);
  float band = smoothstep(0.24, 0.78, r) * (1.0 - smoothstep(0.84, 1.0, r));
  float energy = rimOuter * 1.15 + rimInner * 0.55 + band * 0.42 * sweep;
  float core = rimOuter * rimOuter;
  vec3 col = mix(vColor, vec3(1.0, 0.90, 0.96), clamp(core * 0.68, 0.0, 1.0));
  float alpha = clamp(energy * vAlpha, 0.0, 0.96);
  if (alpha < 0.004) discard;
  gl_FragColor = vec4(col * 1.24, alpha);
}
`;

const CRESCENT_FRAG = /* glsl */ `
precision mediump float;
uniform float uTime;
varying vec2 vUv;
varying vec3 vColor;
varying float vAlpha;

void main() {
  // vUv.x runs around the arc (0..1), vUv.y runs inner (0) to outer sharp blade edge (1)
  float arcFade = smoothstep(0.0, 0.18, vUv.x) * (1.0 - smoothstep(0.80, 1.0, vUv.x));
  float bladeEdge = smoothstep(0.42, 0.92, vUv.y) * (1.0 - smoothstep(0.92, 1.0, vUv.y));
  float trail = smoothstep(0.0, 0.65, vUv.y) * (1.0 - smoothstep(0.75, 1.0, vUv.y));
  float streak = 0.72 + 0.28 * sin(vUv.x * 24.0 - uTime * 14.0 + vUv.y * 6.0);
  float core = bladeEdge * bladeEdge;
  vec3 darkBase = vec3(0.07, 0.01, 0.09);
  vec3 col = mix(darkBase, vColor * 1.28, clamp(trail * 0.82 + bladeEdge * 1.1, 0.0, 1.0));
  col = mix(col, vec3(1.0, 0.92, 0.95), clamp(core * 0.85, 0.0, 1.0));
  float alpha = clamp((trail * 0.58 + bladeEdge * 1.18) * arcFade * streak * vAlpha, 0.0, 0.98);
  if (alpha < 0.004) discard;
  gl_FragColor = vec4(col, alpha);
}
`;

const RIBBON_FRAG = /* glsl */ `
precision mediump float;
uniform float uTime;
varying vec2 vUv;
varying vec3 vColor;
varying float vAlpha;

void main() {
  float xDist = abs(vUv.x - 0.5) * 2.0;
  float xEnv = clamp(1.0 - xDist, 0.0, 1.0);
  float xCore = xEnv * xEnv;
  float yEnv = smoothstep(0.0, 0.18, vUv.y) * (1.0 - smoothstep(0.72, 1.0, vUv.y));
  float wisp = 0.68 + 0.32 * sin(vUv.y * 16.0 - uTime * 9.5 + xDist * 5.0);
  vec3 col = mix(vec3(0.08, 0.02, 0.14), vColor * 1.25, clamp(xEnv * 0.92 + wisp * 0.2, 0.0, 1.0));
  col = mix(col, vec3(1.0, 0.88, 0.96), clamp(xCore * xCore * 0.75, 0.0, 1.0));
  float alpha = clamp((xCore * 0.95 + xEnv * 0.35) * yEnv * wisp * vAlpha, 0.0, 0.94);
  if (alpha < 0.004) discard;
  gl_FragColor = vec4(col, alpha);
}
`;

const MOTE_FRAG = /* glsl */ `
precision mediump float;
varying vec2 vUv;
varying vec3 vColor;
varying float vAlpha;

void main() {
  vec2 p = (vUv - vec2(0.5)) * 2.0;
  float d2 = dot(p, p);
  if (d2 > 1.0) discard;
  float inv = 1.0 - d2;
  float g2 = inv * inv;
  float g4 = g2 * g2;
  vec3 col = mix(vColor, vec3(0.95, 0.94, 1.0), clamp(g4 * 0.68, 0.0, 1.0));
  float alpha = clamp(g2 * vAlpha, 0.0, 0.92);
  if (alpha < 0.004) discard;
  gl_FragColor = vec4(col * 1.18, alpha);
}
`;

const STD_VERT = /* glsl */ `
varying vec2 vUv;
varying vec3 vNormalV;
varying vec3 vViewDir;
varying vec3 vLocal;
void main() {
  vUv = uv;
  vLocal = position;
  vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
  vNormalV = normalize(normalMatrix * normal);
  vViewDir = normalize(-mvPos.xyz);
  gl_Position = projectionMatrix * mvPos;
}
`;

const CYCLONE_FRAG = /* glsl */ `
precision mediump float;
uniform float uTime;
uniform float uOpacity;
varying vec2 vUv;
varying vec3 vNormalV;
varying vec3 vViewDir;
varying vec3 vLocal;

void main() {
  float vFade = smoothstep(0.0, 0.16, vUv.y) * (1.0 - smoothstep(0.76, 1.0, vUv.y));
  float ndv = abs(dot(normalize(vNormalV), normalize(vViewDir)));
  float edge = 1.0 - ndv;
  float rim = edge * edge;

  // Spiraling blood-crimson & shadow-violet telekinetic wind ribbons
  float spiralA = sin(vUv.x * 37.6991 - vUv.y * 14.0 - uTime * 16.0);
  float spiralB = cos(vUv.x * 25.1327 - vUv.y * 22.0 - uTime * 21.0);
  float bandA = smoothstep(0.25, 0.92, spiralA * 0.5 + 0.5);
  float bandB = smoothstep(0.45, 0.95, spiralB * 0.5 + 0.5);
  float blades = bandA * 0.68 + bandB * 0.52;

  vec3 crimson = vec3(1.0, 0.14, 0.28);
  vec3 violet  = vec3(0.48, 0.14, 0.95);
  vec3 dark    = vec3(0.08, 0.01, 0.10);
  vec3 col = mix(dark, mix(violet, crimson, bandA), clamp(blades + rim * 0.55, 0.0, 1.0));
  col += vec3(1.0, 0.78, 0.86) * (bandA * bandB) * 0.45;

  float alpha = clamp((blades * 0.52 + rim * 0.46) * vFade * uOpacity, 0.0, 0.86);
  if (alpha < 0.004) discard;
  gl_FragColor = vec4(col * 1.18, alpha);
}
`;

const TEMPEST_SWORD_FRAG = /* glsl */ `
precision mediump float;
uniform float uTime;
uniform float uIntensity;
varying vec2 vUv;
varying vec3 vNormalV;
varying vec3 vViewDir;
varying vec3 vLocal;

void main() {
  float ndv = clamp(abs(dot(normalize(vNormalV), normalize(vViewDir))), 0.0, 1.0);
  float fres = 1.0 - ndv;
  float fres2 = fres * fres;
  float pulse = 0.78 + 0.22 * sin(uTime * 18.0 - vLocal.z * 5.0);
  float bladeZone = smoothstep(0.05, 0.35, vLocal.z);
  vec3 darkSteel = vec3(0.11, 0.05, 0.10);
  vec3 crimsonEdge = vec3(1.0, 0.16, 0.30);
  vec3 violetCore = vec3(0.68, 0.24, 1.0);
  vec3 col = mix(darkSteel, mix(violetCore, crimsonEdge, bladeZone), clamp(fres2 * 1.35 + bladeZone * 0.45, 0.0, 1.0));
  col += vec3(1.0, 0.86, 0.92) * (fres2 * fres2) * bladeZone * 0.75;
  gl_FragColor = vec4(col * (0.95 + 0.45 * pulse) * uIntensity, 0.96);
}
`;

const DOMAIN_DOME_FRAG = /* glsl */ `
precision mediump float;
uniform float uTime;
uniform float uOpacity;
varying vec2 vUv;
varying vec3 vNormalV;
varying vec3 vViewDir;
varying vec3 vLocal;

void main() {
  vec3 dir = normalize(vLocal);
  float h = clamp(dir.y, -0.2, 1.0);
  float ang = atan(dir.z, dir.x);

  // Swirling obsidian-crimson Shadow Monarch sky clouds + blood-violet lightning veins
  float swirl1 = sin(ang * 5.0 + h * 7.0 - uTime * 1.15);
  float swirl2 = cos(ang * 9.0 - h * 11.0 + uTime * 1.65);
  float clouds = smoothstep(-0.35, 0.85, swirl1 * 0.58 + swirl2 * 0.42);
  float veins = 1.0 - smoothstep(0.02, 0.16, abs(sin(ang * 7.0 + swirl1 * 1.6 + uTime * 0.85)));
  float veins2 = veins * veins;

  // Horizon crimson blood-mist band + zenith deep void obsidian
  float horizon = 1.0 - smoothstep(0.0, 0.52, max(0.0, h));
  float hor2 = horizon * horizon;
  float zenith = smoothstep(0.35, 0.95, h);

  vec3 voidDark = vec3(0.025, 0.012, 0.058);
  vec3 royalViolet = vec3(0.28, 0.06, 0.56);
  vec3 bloodRed = vec3(0.84, 0.08, 0.22);

  vec3 col = mix(voidDark, royalViolet, clouds * 0.62 * (1.0 - zenith * 0.45));
  col = mix(col, bloodRed, clamp(hor2 * 0.72 + veins2 * 0.34, 0.0, 1.0));
  col += vec3(0.96, 0.30, 0.48) * veins2 * (0.35 + 0.45 * hor2);

  float bottomFade = smoothstep(-0.08, 0.06, h);
  float alpha = clamp((0.76 + 0.20 * hor2) * bottomFade * uOpacity, 0.0, 0.92);
  if (alpha < 0.004) discard;
  gl_FragColor = vec4(col, alpha);
}
`;

const MANDALA_VERT = /* glsl */ `
varying vec2 vUv;
varying vec3 vLocal;
void main() {
  vUv = uv;
  vLocal = position;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}
`;

const MANDALA_FRAG = /* glsl */ `
precision mediump float;
uniform float uTime;
uniform float uOpacity;
varying vec2 vUv;
varying vec3 vLocal;

void main() {
  // CircleGeometry has baked -HALF_PI X rotation so vertices lie in XZ plane (r in [0..26])
  float r = length(vLocal.xz) / 26.0;
  if (r > 1.0) discard;
  float ang = atan(vLocal.z, vLocal.x);

  float outerRing = 1.0 - smoothstep(0.006, 0.026, abs(r - 0.94));
  float midRing   = 1.0 - smoothstep(0.006, 0.022, abs(r - 0.68));
  float innerRing = 1.0 - smoothstep(0.006, 0.022, abs(r - 0.36));

  // 8-point Monarch Star + 16 shadow rune notches
  float star8 = 0.52 + 0.16 * cos(ang * 8.0 + uTime * 0.5);
  float starLine = 1.0 - smoothstep(0.008, 0.028, abs(r - star8));
  float runes16 = smoothstep(0.78, 0.96, cos(ang * 16.0 - uTime * 0.8))
                * smoothstep(0.70, 0.76, r) * (1.0 - smoothstep(0.88, 0.93, r));
  float spokes = smoothstep(0.94, 0.995, abs(cos(ang * 4.0))) * smoothstep(0.14, 0.24, r) * (1.0 - smoothstep(0.90, 0.95, r));

  // Expanding crimson-violet energy ripples across domain floor
  float wave = 0.5 + 0.5 * sin(r * 24.0 - uTime * 4.6);
  float wave2 = wave * wave;
  float invR = 1.0 - r;
  float darkPool = invR * invR * 0.42;

  float sigil = outerRing * 1.1 + midRing * 0.85 + innerRing * 0.82 + starLine * 0.92 + runes16 * 0.88 + spokes * 0.65;
  vec3 darkFloor = vec3(0.05, 0.01, 0.12);
  vec3 violet    = vec3(0.56, 0.18, 1.0);
  vec3 crimson   = vec3(1.0, 0.16, 0.32);

  vec3 lineCol = mix(violet, crimson, clamp(outerRing * 0.72 + starLine * 0.48 + wave2 * 0.32, 0.0, 1.0));
  vec3 col = mix(darkFloor, lineCol * 1.25, clamp(sigil, 0.0, 1.0));
  col += crimson * wave2 * (1.0 - r) * 0.22;

  float edgeFade = 1.0 - smoothstep(0.94, 1.0, r);
  float alpha = clamp((darkPool + sigil * 0.85) * edgeFade * uOpacity, 0.0, 0.92);
  if (alpha < 0.004) discard;
  gl_FragColor = vec4(col, alpha);
}
`;

const PILLAR_VERT = /* glsl */ `
varying vec2 vUv;
varying vec3 vNormalV;
varying vec3 vViewDir;
void main() {
  vUv = uv;
  vec4 mvPos = modelViewMatrix * instanceMatrix * vec4(position, 1.0);
  vNormalV = normalize(normalMatrix * mat3(instanceMatrix) * normal);
  vViewDir = normalize(-mvPos.xyz);
  gl_Position = projectionMatrix * mvPos;
}
`;

const PILLAR_FRAG = /* glsl */ `
precision mediump float;
uniform float uTime;
uniform float uOpacity;
varying vec2 vUv;
varying vec3 vNormalV;
varying vec3 vViewDir;

void main() {
  float ndv = clamp(abs(dot(normalize(vNormalV), normalize(vViewDir))), 0.0, 1.0);
  float fres = 1.0 - ndv;
  float fres2 = fres * fres;
  float vein = smoothstep(0.68, 0.96, sin(vUv.y * 18.0 - uTime * 6.5 + vUv.x * 12.566));
  float tipGlow = smoothstep(0.62, 1.0, vUv.y);
  vec3 obs = vec3(0.04, 0.02, 0.08);
  vec3 rimCol = mix(vec3(0.58, 0.16, 1.0), vec3(1.0, 0.16, 0.30), tipGlow * 0.65 + vein * 0.35);
  vec3 col = obs + rimCol * (fres2 * 1.15 + vein * 0.65 + tipGlow * 0.45);
  float alpha = clamp((0.88 - tipGlow * 0.18) * uOpacity, 0.0, 0.95);
  if (alpha < 0.004) discard;
  gl_FragColor = vec4(col, alpha);
}
`;

const SHADOW_ARMOR_VERT = /* glsl */ `
varying vec3 vNormalV;
varying vec3 vViewDir;
varying float vY;
void main() {
  vY = position.y;
  vec4 mvPos = modelViewMatrix * instanceMatrix * vec4(position, 1.0);
  vNormalV = normalize(normalMatrix * mat3(instanceMatrix) * normal);
  vViewDir = normalize(-mvPos.xyz);
  gl_Position = projectionMatrix * mvPos;
}
`;

const SHADOW_ARMOR_FRAG = /* glsl */ `
precision mediump float;
uniform float uTime;
varying vec3 vNormalV;
varying vec3 vViewDir;
varying float vY;

void main() {
  float ndv = clamp(abs(dot(normalize(vNormalV), normalize(vViewDir))), 0.0, 1.0);
  float fres = 1.0 - ndv;
  float fres2 = fres * fres;
  float fres4 = fres2 * fres2;
  float pulse = 0.82 + 0.18 * sin(uTime * 5.4 - vY * 4.5);
  // Deep Solo Leveling Shadow Soldier obsidian core + luminous cyan-violet monarch aura rim!
  vec3 core = vec3(0.025, 0.020, 0.055);
  vec3 cyanGlow = vec3(0.18, 0.78, 1.0);
  vec3 violetGlow = vec3(0.56, 0.24, 1.0);
  vec3 rim = mix(violetGlow, cyanGlow, smoothstep(0.45, 1.65, vY) * 0.72 + 0.22);
  float smokeBand = 0.5 + 0.5 * sin(vY * 9.0 - uTime * 6.0);
  vec3 col = core + rim * (fres2 * 0.78 + fres4 * 0.95 + smokeBand * 0.10) * pulse;
  gl_FragColor = vec4(col, 0.96);
}
`;

/* ============================================================================
 * 3. PROCEDURAL MERGED BUFFERGEOMETRY BUILDERS (MINIMAL DRAW CALLS, 0 DEPS)
 * ============================================================================ */

function mergeSimpleGeos(THREE, parts) {
  let totalVerts = 0;
  for (let i = 0; i < parts.length; i++) {
    const g = parts[i].geo.index ? parts[i].geo.toNonIndexed() : parts[i].geo;
    parts[i].nonIdx = g;
    totalVerts += g.attributes.position.count;
  }

  const pos = new Float32Array(totalVerts * 3);
  const norm = new Float32Array(totalVerts * 3);
  const uv = new Float32Array(totalVerts * 2);

  const m4 = new THREE.Matrix4();
  const n3 = new THREE.Matrix3();
  const v = new THREE.Vector3();
  const n = new THREE.Vector3();
  const q = new THREE.Quaternion();
  const e = new THREE.Euler();
  const s = new THREE.Vector3();
  const p = new THREE.Vector3();

  let offset = 0;
  for (let i = 0; i < parts.length; i++) {
    const pt = parts[i];
    const g = pt.nonIdx;
    p.set(pt.px || 0, pt.py || 0, pt.pz || 0);
    e.set(pt.rx || 0, pt.ry || 0, pt.rz || 0);
    q.setFromEuler(e);
    s.set(pt.sx || 1, pt.sy || 1, pt.sz || 1);
    m4.compose(p, q, s);
    n3.getNormalMatrix(m4);

    const pa = g.attributes.position;
    const na = g.attributes.normal;
    const ua = g.attributes.uv;
    for (let k = 0; k < pa.count; k++) {
      v.fromBufferAttribute(pa, k).applyMatrix4(m4);
      const o3 = (offset + k) * 3;
      pos[o3] = v.x;
      pos[o3 + 1] = v.y;
      pos[o3 + 2] = v.z;

      if (na) {
        n.fromBufferAttribute(na, k).applyMatrix3(n3).normalize();
      } else {
        n.set(0, 1, 0);
      }
      norm[o3] = n.x;
      norm[o3 + 1] = n.y;
      norm[o3 + 2] = n.z;

      const o2 = (offset + k) * 2;
      if (ua) {
        uv[o2] = ua.getX(k);
        uv[o2 + 1] = ua.getY(k);
      } else {
        uv[o2] = 0.5;
        uv[o2 + 1] = 0.5;
      }
    }
    offset += pa.count;
    if (g !== pt.geo) g.dispose();
    pt.geo.dispose();
  }

  const merged = new THREE.BufferGeometry();
  merged.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  merged.setAttribute('normal', new THREE.BufferAttribute(norm, 3));
  merged.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  merged.computeBoundingSphere();
  return merged;
}

/** Single-draw-call Crimson Greatsword geometry (origin at hilt grip, blade along +Z). */
function buildCrimsonGreatswordGeo(THREE) {
  return mergeSimpleGeos(THREE, [
    // Pommel gem
    { geo: new THREE.OctahedronGeometry(0.065, 0), pz: -0.34, sx: 1, sy: 0.8, sz: 1.2 },
    // Grip shaft
    { geo: new THREE.CylinderGeometry(0.028, 0.032, 0.34, 8), pz: -0.16, rx: HALF_PI },
    // Ornate winged crossguard
    { geo: new THREE.BoxGeometry(0.46, 0.065, 0.08), pz: 0.04 },
    { geo: new THREE.ConeGeometry(0.055, 0.18, 4), px: 0.26, pz: 0.09, rz: -1.15 },
    { geo: new THREE.ConeGeometry(0.055, 0.18, 4), px: -0.26, pz: 0.09, rz: 1.15 },
    // Broad main blade body
    { geo: new THREE.BoxGeometry(0.15, 0.034, 1.48), pz: 0.80 },
    // Tapered razor spear point
    { geo: new THREE.ConeGeometry(0.105, 0.48, 4), pz: 1.76, rx: HALF_PI, ry: PI * 0.25, sy: 0.38 },
  ]);
}

/** Single-draw-call Shadow Knight Soldier armored silhouette geometry (feet at y=0, height ~1.88m). */
function buildShadowKnightArmorGeo(THREE) {
  return mergeSimpleGeos(THREE, [
    // Armored greaves (left/right)
    { geo: new THREE.BoxGeometry(0.16, 0.78, 0.19), px: -0.14, py: 0.39 },
    { geo: new THREE.BoxGeometry(0.16, 0.78, 0.19), px:  0.14, py: 0.39 },
    // Waist tassets & dark knight cuirass
    { geo: new THREE.CylinderGeometry(0.24, 0.17, 0.62, 7), py: 1.06, sz: 0.78 },
    // Broad spiked obsidian pauldrons
    { geo: new THREE.ConeGeometry(0.18, 0.30, 5), px: -0.31, py: 1.38, rz:  0.82 },
    { geo: new THREE.ConeGeometry(0.18, 0.30, 5), px:  0.31, py: 1.38, rz: -0.82 },
    // Left guard arm + right sword arm silhouette
    { geo: new THREE.BoxGeometry(0.12, 0.56, 0.13), px: -0.34, py: 1.05, rz:  0.14 },
    { geo: new THREE.BoxGeometry(0.12, 0.56, 0.13), px:  0.34, py: 1.08, rx: -0.38, rz: -0.18 },
    // Pointed Solo Leveling Shadow Knight helm + tall crest plume
    { geo: new THREE.ConeGeometry(0.16, 0.34, 6), py: 1.62 },
    { geo: new THREE.BoxGeometry(0.05, 0.36, 0.26), py: 1.78, pz: -0.12, rx: -0.35 },
    // Flowing jagged shadow cloak down back
    { geo: new THREE.ConeGeometry(0.36, 1.18, 5, 1, true), py: 0.84, pz: -0.18, rx: 0.16, sx: 1.0, sz: 0.45 },
  ]);
}

/** Curved horizontal crescent slash ribbon geometry (arc around origin, radius 1). */
function buildCrescentGeo(THREE) {
  const segs = 24;
  const positions = new Float32Array((segs + 1) * 2 * 3);
  const uvs = new Float32Array((segs + 1) * 2 * 2);
  const indices = [];
  const startAng = -PI * 0.68;
  const endAng = PI * 0.68;

  for (let i = 0; i <= segs; i++) {
    const u = i / segs;
    const ang = lerp(startAng, endAng, u);
    const ca = Math.cos(ang);
    const sa = Math.sin(ang);
    const innerR = 0.46 + 0.18 * Math.abs(u - 0.5);
    const outerR = 1.0;

    const vi = i * 2;
    positions[vi * 3] = sa * innerR;
    positions[vi * 3 + 1] = 0;
    positions[vi * 3 + 2] = ca * innerR;
    uvs[vi * 2] = u;
    uvs[vi * 2 + 1] = 0;

    const vo = vi + 1;
    positions[vo * 3] = sa * outerR;
    positions[vo * 3 + 1] = 0;
    positions[vo * 3 + 2] = ca * outerR;
    uvs[vo * 2] = u;
    uvs[vo * 2 + 1] = 1;

    if (i < segs) {
      indices.push(vi, vo, vi + 2, vo, vo + 2, vi + 2);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  geo.computeBoundingSphere();
  return geo;
}

/* ============================================================================
 * 4. IGRIS SKILL & ARISE SHADOW ARMY SYSTEM
 * ============================================================================ */

export function createIgrisSkillSystem({
  THREE,
  scene,
  P = null,
  groundY = null,
  burst = null,
  addShake = null,
  damageTargets = null,
  onToast = null,
} = {}) {
  if (!THREE) throw new Error('createIgrisSkillSystem requires THREE');

  const root = new THREE.Group();
  root.name = 'igrisSkillSystemRoot';
  if (scene && typeof scene.add === 'function') {
    scene.add(root);
  }

  const ownedGeos = [];
  const ownedMats = [];
  const pooledMeshes = [];
  const trackGeo = (g) => { ownedGeos.push(g); return g; };
  const trackMat = (m) => { ownedMats.push(m); return m; };
  const registerMesh = (m) => {
    m.visible = false;
    m.frustumCulled = false;
    m.castShadow = false;
    m.receiveShadow = false;
    pooledMeshes.push(m);
    root.add(m);
    return m;
  };

  // Helper to attach per-instance aColor & aAlpha attributes on InstancedMesh
  function makeInstancedPool(name, geo, mat, maxCount) {
    const colors = new Float32Array(maxCount * 3);
    const alphas = new Float32Array(maxCount);
    geo.setAttribute('aColor', new THREE.InstancedBufferAttribute(colors, 3));
    geo.setAttribute('aAlpha', new THREE.InstancedBufferAttribute(alphas, 1));
    const mesh = new THREE.InstancedMesh(geo, mat, maxCount);
    mesh.name = name;
    mesh.count = 0;
    mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    registerMesh(mesh);
    return {
      mesh,
      colors,
      alphas,
      colAttr: geo.getAttribute('aColor'),
      alphaAttr: geo.getAttribute('aAlpha'),
      maxCount,
    };
  }

  // ---- POOLED VFX MESHES (STRICTLY 0 DC WHEN IDLE!) ----

  // 1) Shockwave Rings (horizontal & vertical)
  const ringGeo = trackGeo(new THREE.PlaneGeometry(2, 2));
  ringGeo.rotateX(-HALF_PI);
  const ringMat = trackMat(new THREE.ShaderMaterial({
    name: 'igris_ring_mat',
    vertexShader: INST_VERT,
    fragmentShader: RING_FRAG,
    uniforms: { uTime: { value: 0 } },
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
  }));
  const ringPool = makeInstancedPool('igrisShockRings', ringGeo, ringMat, RING_MAX);

  // 2) Sweeping Crescent Greatsword Slashes
  const crescentGeo = trackGeo(buildCrescentGeo(THREE));
  const crescentMat = trackMat(new THREE.ShaderMaterial({
    name: 'igris_crescent_mat',
    vertexShader: INST_VERT,
    fragmentShader: CRESCENT_FRAG,
    uniforms: { uTime: { value: 0 } },
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
  }));
  const crescentPool = makeInstancedPool('igrisSlashArcs', crescentGeo, crescentMat, CRESCENT_MAX);

  // 3) Afterimage Ribbons & Shadow Blink Streaks
  const ribbonGeo = trackGeo(new THREE.PlaneGeometry(1, 1));
  const ribbonMat = trackMat(new THREE.ShaderMaterial({
    name: 'igris_ribbon_mat',
    vertexShader: INST_VERT,
    fragmentShader: RIBBON_FRAG,
    uniforms: { uTime: { value: 0 } },
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
  }));
  const ribbonPool = makeInstancedPool('igrisAfterimages', ribbonGeo, ribbonMat, RIBBON_MAX);

  // 4) Telekinetic Spinning Crimson Greatsword (Skill 2)
  const tempestSwordGeo = trackGeo(buildCrimsonGreatswordGeo(THREE));
  const tempestSwordMat = trackMat(new THREE.ShaderMaterial({
    name: 'igris_tempest_sword_mat',
    vertexShader: STD_VERT,
    fragmentShader: TEMPEST_SWORD_FRAG,
    uniforms: {
      uTime: { value: 0 },
      uIntensity: { value: 1.25 },
    },
    transparent: true,
    depthWrite: true,
    side: THREE.DoubleSide,
  }));
  const tempestSwordMesh = registerMesh(new THREE.Mesh(tempestSwordGeo, tempestSwordMat));
  tempestSwordMesh.name = 'igrisTempestSword';

  // 5) Telekinetic Blade Tempest Vortex Cyclone (Skill 2, r=9m)
  const cycloneGeo = trackGeo(new THREE.CylinderGeometry(8.8, 3.4, 5.4, 36, 1, true));
  cycloneGeo.translate(0, 2.7, 0);
  const cycloneMat = trackMat(new THREE.ShaderMaterial({
    name: 'igris_cyclone_mat',
    vertexShader: STD_VERT,
    fragmentShader: CYCLONE_FRAG,
    uniforms: {
      uTime: { value: 0 },
      uOpacity: { value: 0 },
    },
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
  }));
  const cycloneMesh = registerMesh(new THREE.Mesh(cycloneGeo, cycloneMat));
  cycloneMesh.name = 'igrisTempestCyclone';

  // 6) Monarch's Shadow Domain Sky Dome (Skill 4)
  const domeGeo = trackGeo(new THREE.SphereGeometry(30, 32, 20));
  const domeMat = trackMat(new THREE.ShaderMaterial({
    name: 'igris_domain_dome_mat',
    vertexShader: STD_VERT,
    fragmentShader: DOMAIN_DOME_FRAG,
    uniforms: {
      uTime: { value: 0 },
      uOpacity: { value: 0 },
    },
    transparent: true,
    depthWrite: false,
    side: THREE.BackSide,
  }));
  const domeMesh = registerMesh(new THREE.Mesh(domeGeo, domeMat));
  domeMesh.name = 'igrisDomainSkyDome';

  // 7) Monarch's Shadow Domain Ground Rune Mandala (Skill 4, r=26m, baked horizontal!)
  const mandalaGeo = trackGeo(new THREE.CircleGeometry(26, 64));
  mandalaGeo.rotateX(-HALF_PI);
  const mandalaMat = trackMat(new THREE.ShaderMaterial({
    name: 'igris_domain_mandala_mat',
    vertexShader: MANDALA_VERT,
    fragmentShader: MANDALA_FRAG,
    uniforms: {
      uTime: { value: 0 },
      uOpacity: { value: 0 },
    },
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
  }));
  const mandalaMesh = registerMesh(new THREE.Mesh(mandalaGeo, mandalaMat));
  mandalaMesh.name = 'igrisDomainMandala';

  // 8) Monarch's Shadow Domain Rising Obsidian Pillars (Skill 4)
  const pillarGeo = trackGeo(new THREE.ConeGeometry(1.15, 13.5, 6));
  pillarGeo.translate(0, 6.75, 0);
  const pillarMat = trackMat(new THREE.ShaderMaterial({
    name: 'igris_domain_pillar_mat',
    vertexShader: PILLAR_VERT,
    fragmentShader: PILLAR_FRAG,
    uniforms: {
      uTime: { value: 0 },
      uOpacity: { value: 0 },
    },
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
  }));
  const pillarMesh = new THREE.InstancedMesh(pillarGeo, pillarMat, PILLAR_MAX);
  pillarMesh.name = 'igrisDomainPillars';
  pillarMesh.count = 0;
  pillarMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  registerMesh(pillarMesh);

  // 9, 10, 11) ARISE Shadow Knight Soldiers (Instanced Armor + Cyan-Violet Eyes + Shadow Greatswords)
  const soldierArmorGeo = trackGeo(buildShadowKnightArmorGeo(THREE));
  const soldierArmorMat = trackMat(new THREE.ShaderMaterial({
    name: 'igris_shadow_soldier_armor_mat',
    vertexShader: SHADOW_ARMOR_VERT,
    fragmentShader: SHADOW_ARMOR_FRAG,
    uniforms: { uTime: { value: 0 } },
    transparent: true,
    depthWrite: true,
    side: THREE.DoubleSide,
  }));
  const soldierArmorMesh = new THREE.InstancedMesh(soldierArmorGeo, soldierArmorMat, SOLDIER_MAX);
  soldierArmorMesh.name = 'igrisShadowSoldierArmor';
  soldierArmorMesh.count = 0;
  soldierArmorMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  registerMesh(soldierArmorMesh);

  const soldierEyeGeo = trackGeo(new THREE.OctahedronGeometry(0.052, 0));
  const soldierEyeMat = trackMat(new THREE.MeshBasicMaterial({
    name: 'igris_shadow_soldier_eye_mat',
    color: 0x58e4ff,
    transparent: true,
    opacity: 0.96,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  }));
  const soldierEyeMesh = new THREE.InstancedMesh(soldierEyeGeo, soldierEyeMat, SOLDIER_MAX * 2);
  soldierEyeMesh.name = 'igrisShadowSoldierEyes';
  soldierEyeMesh.count = 0;
  soldierEyeMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  registerMesh(soldierEyeMesh);

  const soldierSwordGeo = trackGeo(buildCrimsonGreatswordGeo(THREE));
  const soldierSwordMat = trackMat(new THREE.ShaderMaterial({
    name: 'igris_shadow_soldier_sword_mat',
    vertexShader: SHADOW_ARMOR_VERT,
    fragmentShader: SHADOW_ARMOR_FRAG,
    uniforms: { uTime: { value: 0 } },
    transparent: true,
    depthWrite: true,
    side: THREE.DoubleSide,
  }));
  const soldierSwordMesh = new THREE.InstancedMesh(soldierSwordGeo, soldierSwordMat, SOLDIER_MAX);
  soldierSwordMesh.name = 'igrisShadowSoldierSwords';
  soldierSwordMesh.count = 0;
  soldierSwordMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  registerMesh(soldierSwordMesh);

  // 12) Pooled Rising Shadow Mist & Crimson Spark Motes
  const moteGeo = trackGeo(new THREE.PlaneGeometry(1, 1));
  const moteMat = trackMat(new THREE.ShaderMaterial({
    name: 'igris_mote_mat',
    vertexShader: INST_VERT,
    fragmentShader: MOTE_FRAG,
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
  }));
  const motePool = makeInstancedPool('igrisShadowMotes', moteGeo, moteMat, MOTE_MAX);

  // Dynamic bounce PointLight (strictly OFF when idle!)
  const fxLight = new THREE.PointLight(0xff2442, 0, 22, 1.6);
  fxLight.visible = false;
  root.add(fxLight);

  /* ==========================================================================
   * 5. ZERO-GC POOLS, STATE & SCRATCH MATH
   * ========================================================================== */

  const _pos = new THREE.Vector3();
  const _posB = new THREE.Vector3();
  const _scl = new THREE.Vector3();
  const _eul = new THREE.Euler(0, 0, 0, 'YXZ');
  const _quat = new THREE.Quaternion();
  const _mat4 = new THREE.Matrix4();
  const _hitPos = new THREE.Vector3();
  const _enemyPos = new THREE.Vector3();
  const _pPosSnap = new THREE.Vector3();

  const cooldowns = new Float32Array(5);
  const cdSnapshot = [0, 0, 0, 0, 0];

  const rings = Array.from({ length: RING_MAX }, () => ({
    active: false, t: 0, dur: 0.5,
    x: 0, y: 0, z: 0,
    rx: 0, ry: 0, rz: 0,
    s0: 1, s1: 8,
    r: 1, g: 0.2, b: 0.3,
  }));

  const crescents = Array.from({ length: CRESCENT_MAX }, () => ({
    active: false, t: 0, dur: 0.38,
    x: 0, y: 0, z: 0,
    rx: 0, ry: 0, rz: 0,
    spinVel: 0,
    s0: 1.5, s1: 5.5,
    r: 1, g: 0.16, b: 0.28,
  }));

  const ribbons = Array.from({ length: RIBBON_MAX }, () => ({
    active: false, t: 0, dur: 0.55,
    x: 0, y: 0, z: 0,
    rx: 0, ry: 0, rz: 0,
    w: 1.0, h: 2.2,
    r: 0.9, g: 0.14, b: 0.42,
  }));

  const motes = Array.from({ length: MOTE_MAX }, () => ({
    active: false, t: 0, dur: 0.8,
    x: 0, y: 0, z: 0,
    vx: 0, vy: 0, vz: 0,
    size: 0.35,
    r: 0.45, g: 0.14, b: 0.95,
  }));

  const dashState = {
    active: false, t: 0, dur: 0.22,
    sx: 0, sy: 0, sz: 0,
    ex: 0, ey: 0, ez: 0,
    face: 0,
    afterSpawned: 0,
    impactDone: false,
  };

  const tempestState = {
    active: false, t: 0, dur: 2.35,
    sx: 0, sy: 0, sz: 0,
    cx: 0, cy: 0, cz: 0,
    x: 0, y: 0, z: 0,
    face: 0,
    tickTimer: 0,
    spinAng: 0,
    returned: false,
  };

  const domainState = {
    active: false, t: 0, dur: 10.0,
    cx: 0, cy: 0, cz: 0,
    radius: 26.0,
    tickTimer: 0,
    slashBurstTimer: 0,
    pillarAngles: new Float32Array(8),
    pillarHeights: new Float32Array(8),
  };
  for (let i = 0; i < 8; i++) {
    domainState.pillarAngles[i] = (i / 8) * TAU + 0.22;
    domainState.pillarHeights[i] = 0.82 + (i % 3) * 0.18;
  }

  const soldiers = Array.from({ length: SOLDIER_MAX }, (_, idx) => ({
    id: `shadow_knight_${idx + 1}`,
    active: false,
    x: 0, y: 0, z: 0,
    vx: 0, vz: 0,
    face: 0,
    ttl: 0,
    maxTtl: 25.0,
    age: 0,
    hp: 320,
    maxHp: 320,
    state: 'idle',
    atkCd: 0,
    atkAnim: 0,
    stridePh: idx * 2.1,
    mistTimer: 0,
    hitsDealt: 0,
    damageDealt: 0,
    targetDist: Infinity,
    posOut: new THREE.Vector3(),
  }));

  const lightState = { active: false, t: 0, dur: 0.5, peak: 0 };

  let lastEnemies = null;
  let lastPlayerFace = 0;
  let elapsedClock = 0;
  let totalCasts = 0;
  let totalDamageDealt = 0;
  let soldierHits = 0;
  let bannerTimer = 0;
  let bannerEl = null;
  let disposed = false;

  /* ==========================================================================
   * 6. HELPER FUNCTIONS (GROUND, ENEMY READING, DAMAGE, SPAWNERS, CALLOUT)
   * ========================================================================== */

  function sampleGround(x, z, fallbackY = 0) {
    if (typeof groundY === 'function') {
      const gy = groundY(x, z);
      if (Number.isFinite(gy)) return gy;
    }
    return finite(fallbackY, 0);
  }

  function safeBurst(x, y, z, n, hex, spd, up) {
    if (typeof burst === 'function') {
      try {
        burst(finite(x, 0), finite(y, 0), finite(z, 0), n | 0, hex | 0, finite(spd, 4), finite(up, 2));
      } catch (_e) { /* noop */ }
    }
  }

  function safeShake(amount) {
    if (typeof addShake === 'function') {
      try { addShake(finite(amount, 0.25)); } catch (_e) { /* noop */ }
    }
  }

  function safeToast(msg) {
    if (typeof onToast === 'function' && msg) {
      try { onToast(String(msg)); } catch (_e) { /* noop */ }
    }
  }

  function showAriseCalloutDOM() {
    if (typeof document === 'undefined' || !document.body) return;
    if (!bannerEl) {
      bannerEl = document.createElement('div');
      bannerEl.id = 'igrisAriseCallout';
      bannerEl.style.cssText =
        'position:fixed;left:50%;top:22%;transform:translate(-50%,-50%) scale(0.92);' +
        'pointer-events:none;z-index:90;padding:12px 28px;border-radius:999px;' +
        'font:900 26px/1.15 system-ui,-apple-system,Segoe UI,sans-serif;letter-spacing:0.16em;' +
        'color:#f4e8ff;text-shadow:0 0 18px #9b4dff,0 0 36px #ff2442;' +
        'background:linear-gradient(90deg,rgba(14,4,28,0.12),rgba(42,10,74,0.88),rgba(14,4,28,0.12));' +
        'border:1px solid rgba(168,108,255,0.68);box-shadow:0 0 32px rgba(139,44,255,0.52);' +
        'opacity:0;transition:opacity 0.22s ease,transform 0.26s ease;';
      bannerEl.textContent = '「 TRỖI DẬY · ARISE 」';
      document.body.appendChild(bannerEl);
    }
    bannerEl.style.opacity = '1';
    bannerEl.style.transform = 'translate(-50%,-50%) scale(1.04)';
    bannerTimer = 2.15;
  }

  function readEnemyPos(e, out) {
    if (!e) return false;
    const p = e.pos || e.position || e;
    const x = p.x;
    const z = p.z;
    if (!Number.isFinite(x) || !Number.isFinite(z)) return false;
    const y = Number.isFinite(p.y) ? p.y : sampleGround(x, z, 0);
    out.set(x, y, z);
    return true;
  }

  function isEnemyAlive(e) {
    if (!e) return false;
    if (e.active === false || e.alive === false || e.dead === true) return false;
    if (typeof e.dying === 'number' && e.dying > 0) return false;
    if (typeof e.hp === 'number' && (!Number.isFinite(e.hp) || e.hp <= 0)) return false;
    return true;
  }

  function applyDamageToArea(cx, cy, cz, radius, dmg, meta, enemiesList) {
    _hitPos.set(finite(cx, 0), finite(cy, 0), finite(cz, 0));
    const safeRad = Math.max(0.5, finite(radius, 4));
    const safeDmg = Math.max(1, finite(dmg, 20));
    const list = Array.isArray(enemiesList) ? enemiesList : lastEnemies;

    // Snapshot enemy HPs so we never double-damage if damageTargets already decrements enemy.hp
    let cbHits = 0;
    const preHps = list ? [] : null;
    if (list) {
      for (let i = 0; i < list.length; i++) {
        preHps.push(list[i] && typeof list[i].hp === 'number' ? list[i].hp : NaN);
      }
    }

    if (typeof damageTargets === 'function') {
      try {
        const res = damageTargets(_hitPos, safeRad, safeDmg, meta);
        if (typeof res === 'number' && Number.isFinite(res)) cbHits = res;
      } catch (_e) { /* noop */ }
    }

    let directHits = 0;
    if (list) {
      for (let i = 0; i < list.length; i++) {
        const e = list[i];
        if (!isEnemyAlive(e) || !readEnemyPos(e, _enemyPos)) continue;
        const dx = _enemyPos.x - _hitPos.x;
        const dz = _enemyPos.z - _hitPos.z;
        const dist = Math.hypot(dx, dz);
        if (dist <= safeRad) {
          const prevHp = preHps[i];
          const alreadyDamaged = Number.isFinite(prevHp) && typeof e.hp === 'number' && e.hp < prevHp;
          if (!alreadyDamaged && typeof e.hp === 'number') {
            if (typeof e.takeDamage === 'function') {
              try { e.takeDamage(safeDmg, meta); } catch (_err) { e.hp = Math.max(0, e.hp - safeDmg); }
            } else {
              e.hp = Math.max(0, e.hp - safeDmg);
            }
          }
          directHits += 1;
          totalDamageDealt += safeDmg;
        }
      }
    } else if (cbHits > 0) {
      totalDamageDealt += safeDmg * cbHits;
    }

    return Math.max(cbHits, directHits);
  }

  function applySoldierSlashHit(soldierIdx, enemy, hitX, hitY, hitZ, dmg) {
    const safeDmg = Math.max(1, finite(dmg, 26));
    const preHp = (enemy && typeof enemy.hp === 'number') ? enemy.hp : NaN;
    _hitPos.set(finite(hitX, 0), finite(hitY, 0), finite(hitZ, 0));

    if (typeof damageTargets === 'function') {
      try {
        damageTargets(_hitPos, 3.0, safeDmg, {
          skillId: 'igris_arise_soldier',
          source: 'shadow_soldier',
          soldierIndex: soldierIdx,
          target: enemy,
          element: 'electro',
        });
      } catch (_e) { /* noop */ }
    }

    const alreadyDamaged = Number.isFinite(preHp) && enemy && typeof enemy.hp === 'number' && enemy.hp < preHp;
    if (!alreadyDamaged && enemy && typeof enemy.hp === 'number') {
      if (typeof enemy.takeDamage === 'function') {
        try { enemy.takeDamage(safeDmg, { source: 'shadow_soldier', soldierIndex: soldierIdx }); }
        catch (_e) { enemy.hp = Math.max(0, enemy.hp - safeDmg); }
      } else {
        enemy.hp = Math.max(0, enemy.hp - safeDmg);
      }
    }

    totalDamageDealt += safeDmg;
    soldierHits += 1;
    soldiers[soldierIdx].hitsDealt += 1;
    soldiers[soldierIdx].damageDealt += safeDmg;
  }

  function spawnRing(x, y, z, s0, s1, dur, r, g, b, rx = 0, ry = 0, rz = 0) {
    let slot = null;
    for (let i = 0; i < RING_MAX; i++) {
      if (!rings[i].active) { slot = rings[i]; break; }
    }
    if (!slot) slot = rings[0];
    slot.active = true;
    slot.t = 0;
    slot.dur = Math.max(0.08, finite(dur, 0.45));
    slot.x = finite(x, 0);
    slot.y = finite(y, 0);
    slot.z = finite(z, 0);
    slot.rx = finite(rx, 0);
    slot.ry = finite(ry, 0);
    slot.rz = finite(rz, 0);
    slot.s0 = finite(s0, 1);
    slot.s1 = finite(s1, 6);
    slot.r = r; slot.g = g; slot.b = b;
  }

  function spawnCrescent(x, y, z, ry, rx, rz, s0, s1, dur, spinVel, r, g, b) {
    let slot = null;
    for (let i = 0; i < CRESCENT_MAX; i++) {
      if (!crescents[i].active) { slot = crescents[i]; break; }
    }
    if (!slot) slot = crescents[0];
    slot.active = true;
    slot.t = 0;
    slot.dur = Math.max(0.08, finite(dur, 0.36));
    slot.x = finite(x, 0);
    slot.y = finite(y, 0);
    slot.z = finite(z, 0);
    slot.rx = finite(rx, 0);
    slot.ry = finite(ry, 0);
    slot.rz = finite(rz, 0);
    slot.spinVel = finite(spinVel, 0);
    slot.s0 = finite(s0, 1.8);
    slot.s1 = finite(s1, 5.2);
    slot.r = r; slot.g = g; slot.b = b;
  }

  function spawnRibbon(x, y, z, ry, rx, rz, w, h, dur, r, g, b) {
    let slot = null;
    for (let i = 0; i < RIBBON_MAX; i++) {
      if (!ribbons[i].active) { slot = ribbons[i]; break; }
    }
    if (!slot) slot = ribbons[0];
    slot.active = true;
    slot.t = 0;
    slot.dur = Math.max(0.08, finite(dur, 0.45));
    slot.x = finite(x, 0);
    slot.y = finite(y, 0);
    slot.z = finite(z, 0);
    slot.rx = finite(rx, 0);
    slot.ry = finite(ry, 0);
    slot.rz = finite(rz, 0);
    slot.w = finite(w, 0.9);
    slot.h = finite(h, 2.2);
    slot.r = r; slot.g = g; slot.b = b;
  }

  function spawnMote(x, y, z, vx, vy, vz, size, dur, r, g, b) {
    let slot = null;
    for (let i = 0; i < MOTE_MAX; i++) {
      if (!motes[i].active) { slot = motes[i]; break; }
    }
    if (!slot) return;
    slot.active = true;
    slot.t = 0;
    slot.dur = Math.max(0.12, finite(dur, 0.7));
    slot.x = finite(x, 0);
    slot.y = finite(y, 0);
    slot.z = finite(z, 0);
    slot.vx = finite(vx, 0);
    slot.vy = finite(vy, 0);
    slot.vz = finite(vz, 0);
    slot.size = finite(size, 0.35);
    slot.r = r; slot.g = g; slot.b = b;
  }

  function pulseLight(x, y, z, hex, peak, dur) {
    fxLight.position.set(finite(x, 0), finite(y, 1.5), finite(z, 0));
    fxLight.color.setHex(hex | 0);
    fxLight.intensity = finite(peak, 4.5);
    fxLight.visible = true;
    lightState.active = true;
    lightState.t = 0;
    lightState.dur = Math.max(0.1, finite(dur, 0.55));
    lightState.peak = finite(peak, 4.5);
  }

  /* ==========================================================================
   * 7. CAST SKILL DISPATCH (SLOTS 0..4 -> KEYS 1..5)
   * ========================================================================== */

  function resolveSlotIndex(slotIdx) {
    if (typeof slotIdx === 'number' && Number.isFinite(slotIdx)) {
      const i = Math.floor(slotIdx);
      return (i >= 0 && i < IGRIS_SKILLS.length) ? i : -1;
    }
    if (typeof slotIdx === 'string') {
      for (let i = 0; i < IGRIS_SKILLS.length; i++) {
        if (IGRIS_SKILLS[i].id === slotIdx || IGRIS_SKILLS[i].key === slotIdx) return i;
      }
    }
    return -1;
  }

  function castSkill(slotIdx, playerPos, playerFace, enemiesOpt) {
    if (disposed) return { ok: false, reason: 'disposed' };
    const idx = resolveSlotIndex(slotIdx);
    if (idx < 0) return { ok: false, reason: 'invalid_slot' };

    const skill = IGRIS_SKILLS[idx];
    if (cooldowns[idx] > 0.001) {
      return { ok: false, reason: 'cooldown', remaining: cooldowns[idx], skill };
    }

    if (Array.isArray(enemiesOpt)) {
      lastEnemies = enemiesOpt;
    }

    const srcPos = playerPos || (P && P.pos) || null;
    const px = finite(srcPos && srcPos.x, 0);
    const pz = finite(srcPos && srcPos.z, 0);
    const py = finite(srcPos && srcPos.y, sampleGround(px, pz, 0));
    const face = finite(playerFace, finite(P && P.face, lastPlayerFace));
    lastPlayerFace = face;
    const fx = Math.sin(face);
    const fz = Math.cos(face);

    cooldowns[idx] = skill.cd;
    totalCasts += 1;
    if (P && typeof P === 'object') {
      P.igrisSkillT = Math.max(finite(P.igrisSkillT, 0), 0.72);
    }

    // ---- SKILL 1 [slot 0]: HUYẾT TRẢM ĐỘT KÍCH (Blood-Red Dash Slash, 13m) ----
    if (idx === 0) {
      const ex = px + fx * skill.dashDist;
      const ez = pz + fz * skill.dashDist;
      const ey = sampleGround(ex, ez, py);

      dashState.active = true;
      dashState.t = 0;
      dashState.dur = 0.22;
      dashState.sx = px; dashState.sy = py; dashState.sz = pz;
      dashState.ex = ex; dashState.ey = ey; dashState.ez = ez;
      dashState.face = face;
      dashState.afterSpawned = 0;
      dashState.impactDone = false;

      // Departure blood-violet shockwave + initial forward slash ribbon
      spawnRing(px, py + 0.14, pz, 0.8, 4.6, 0.36, 1.0, 0.14, 0.28);
      spawnRibbon(px, py + 1.05, pz, face, 0, 0, 1.1, 2.2, 0.48, 0.92, 0.12, 0.36);
      spawnCrescent(px + fx * 3.5, py + 1.15, pz + fz * 3.5, face, 0.18, -0.24, 2.2, 5.6, 0.38, 3.8, 1.0, 0.14, 0.26);
      pulseLight(px + fx * 4, py + 1.4, pz + fz * 4, 0xff2442, 6.2, 0.45);
      safeBurst(px, py + 0.9, pz, 18, 0xff2442, 7.5, 2.4);
      safeShake(0.36);
      safeToast('⚔️ Huyết Trảm Đột Kích!');

      // Mid-dash cleave hit
      applyDamageToArea(px + fx * 6.5, py + 1.0, pz + fz * 6.5, 5.2, skill.dmg * 0.55, {
        skillId: skill.id, element: skill.element, face,
      }, lastEnemies);

      return {
        ok: true,
        slot: idx,
        skill,
        startPos: new THREE.Vector3(px, py, pz),
        endPos: new THREE.Vector3(ex, ey, ez),
      };
    }

    // ---- SKILL 2 [slot 1]: BÃO KIẾM ĐIỀU KHÍ (Telekinetic Blade Tempest, r=9m) ----
    if (idx === 1) {
      const cx = px + fx * skill.throwDist;
      const cz = pz + fz * skill.throwDist;
      const cy = sampleGround(cx, cz, py);

      tempestState.active = true;
      tempestState.t = 0;
      tempestState.dur = skill.dur;
      tempestState.sx = px; tempestState.sy = py + 1.25; tempestState.sz = pz;
      tempestState.cx = cx; tempestState.cy = cy + 1.35; tempestState.cz = cz;
      tempestState.x = px; tempestState.y = py + 1.25; tempestState.z = pz;
      tempestState.face = face;
      tempestState.tickTimer = 0.16;
      tempestState.spinAng = 0;
      tempestState.returned = false;

      spawnRing(px, py + 0.15, pz, 0.6, 3.8, 0.35, 1.0, 0.20, 0.36);
      spawnCrescent(px + fx * 2.2, py + 1.25, pz + fz * 2.2, face, 0.08, 0.15, 1.8, 4.4, 0.32, 6.0, 1.0, 0.18, 0.34);
      pulseLight(cx, cy + 1.8, cz, 0xff2c58, 7.5, 1.9);
      safeBurst(cx, cy + 1.2, cz, 24, 0xff3058, 8.5, 3.2);
      safeShake(0.42);
      safeToast('🌪️ Bão Kiếm Điều Khí!');

      return {
        ok: true,
        slot: idx,
        skill,
        vortexCenter: new THREE.Vector3(cx, cy, cz),
      };
    }

    // ---- SKILL 3 [slot 2]: TRỖI DẬY · ARISE! (Summon 2 Shadow Knight Soldiers for 25s) ----
    if (idx === 2) {
      // Dark purple-black shockwave eruption from the ground
      spawnRing(px, py + 0.12, pz, 1.0, 12.5, 0.72, 0.54, 0.14, 1.0);
      spawnRing(px, py + 0.18, pz, 0.8, 8.5, 0.55, 0.16, 0.78, 1.0);
      spawnRing(px, py + 0.24, pz, 0.6, 6.2, 0.42, 0.96, 0.16, 0.34);

      const rightX = Math.cos(face);
      const rightZ = -Math.sin(face);
      for (let i = 0; i < SOLDIER_MAX; i++) {
        const side = i === 0 ? -1 : 1;
        const sx = px + fx * 2.0 + rightX * (side * 2.1);
        const sz = pz + fz * 2.0 + rightZ * (side * 2.1);
        const sy = sampleGround(sx, sz, py);

        const s = soldiers[i];
        s.active = true;
        s.x = sx;
        s.y = sy;
        s.z = sz;
        s.vx = 0;
        s.vz = 0;
        s.face = face;
        s.ttl = skill.dur;
        s.maxTtl = skill.dur;
        s.age = 0;
        s.hp = s.maxHp;
        s.state = 'spawn';
        s.atkCd = 0;
        s.atkAnim = 0;
        s.stridePh = i * 2.4;
        s.mistTimer = 0;
        s.hitsDealt = 0;
        s.damageDealt = 0;
        s.targetDist = Infinity;
        s.posOut.set(sx, sy, sz);

        // Rising shadow pillar ribbon & mist burst at each soldier's emergence point
        spawnRibbon(sx, sy + 1.5, sz, face + i * 0.7, 0, 0, 1.35, 3.4, 0.68, 0.42, 0.14, 1.0);
        spawnRing(sx, sy + 0.14, sz, 0.4, 3.6, 0.52, 0.22, 0.78, 1.0);
        for (let m = 0; m < 10; m++) {
          const ang = (m / 10) * TAU + i;
          spawnMote(
            sx + Math.cos(ang) * 0.65, sy + 0.2, sz + Math.sin(ang) * 0.65,
            Math.cos(ang) * 1.4, 2.2 + (m % 4) * 0.55, Math.sin(ang) * 1.4,
            0.52, 0.78, 0.42, 0.14, 0.96
          );
        }
      }

      // Eruption shockwave damage around Igris
      applyDamageToArea(px, py + 0.8, pz, skill.radius, 42, {
        skillId: skill.id, element: skill.element, face,
      }, lastEnemies);

      pulseLight(px, py + 1.8, pz, 0x8a38ff, 8.8, 0.95);
      safeBurst(px, py + 0.6, pz, 36, 0x8c3aff, 9.5, 4.2);
      safeShake(0.62);
      showAriseCalloutDOM();
      safeToast('「 TRỖI DẬY · ARISE 」 — Triệu hồi 2 Kỵ Sĩ Bóng Tối chiến đấu 25s!');

      return {
        ok: true,
        slot: idx,
        skill,
        callout: skill.callout,
        soldierCount: SOLDIER_MAX,
      };
    }

    // ---- SKILL 4 [slot 3]: LÃNH ĐỊA QUÂN VƯƠNG BÓNG TỐI (Monarch's Shadow Domain, r=26m) ----
    if (idx === 3) {
      domainState.active = true;
      domainState.t = 0;
      domainState.dur = skill.dur;
      domainState.cx = px;
      domainState.cy = py;
      domainState.cz = pz;
      domainState.radius = skill.radius;
      domainState.tickTimer = 1.15;
      domainState.slashBurstTimer = 0.28;

      // Massive expanding blood-violet shockwaves & initial crimson-violet slash eruption!
      spawnRing(px, py + 0.16, pz, 1.5, 26.0, 0.85, 0.96, 0.14, 0.30);
      spawnRing(px, py + 0.24, pz, 1.0, 20.0, 0.72, 0.56, 0.18, 1.0);
      for (let k = 0; k < 8; k++) {
        const ang = (k / 8) * TAU + face;
        const dist = 4.2 + (k % 3) * 3.8;
        const isRed = k % 2 === 0;
        spawnCrescent(
          px + Math.sin(ang) * dist,
          py + 1.4 + (k % 3) * 0.9,
          pz + Math.cos(ang) * dist,
          ang,
          (k % 2 === 0 ? 0.35 : -0.35),
          (k % 3 - 1) * 0.42,
          2.6, 8.8, 0.58, isRed ? 4.5 : -4.5,
          isRed ? 1.0 : 0.62, isRed ? 0.14 : 0.20, isRed ? 0.28 : 1.0
        );
      }

      // Immediate devastating Domain Expansion eruption damage (r=26m)
      applyDamageToArea(px, py + 1.0, pz, skill.radius, skill.dmg, {
        skillId: skill.id, element: skill.element, face, isDomain: true,
      }, lastEnemies);

      pulseLight(px, py + 3.2, pz, 0x9b28ff, 11.0, 1.4);
      safeBurst(px, py + 1.2, pz, 48, 0xff2448, 13.0, 5.2);
      safeShake(0.82);
      safeToast('🌌 Lãnh Địa Quân Vương Bóng Tối · Monarch Domain!');

      return {
        ok: true,
        slot: idx,
        skill,
        domainCenter: new THREE.Vector3(px, py, pz),
        radius: skill.radius,
      };
    }

    // ---- SKILL 5 [slot 4]: BƯỚC NHẢY HUYẾT ẢNH (Shadow Blink Execution, 18m or behind enemy in 26m) ----
    if (idx === 4) {
      let tx = px + fx * skill.blinkDist;
      let tz = pz + fz * skill.blinkDist;
      let newFace = face;
      let backstabTarget = null;
      let bestDist = skill.lockRange;

      if (Array.isArray(lastEnemies)) {
        for (let i = 0; i < lastEnemies.length; i++) {
          const e = lastEnemies[i];
          if (!isEnemyAlive(e) || !readEnemyPos(e, _enemyPos)) continue;
          const d = Math.hypot(_enemyPos.x - px, _enemyPos.z - pz);
          if (d <= bestDist && d > 0.2) {
            bestDist = d;
            backstabTarget = e;
          }
        }
      }

      if (backstabTarget && readEnemyPos(backstabTarget, _enemyPos)) {
        // Teleport directly 1.85m BEHIND the enemy along the approach vector, facing straight back at them!
        const dx = _enemyPos.x - px;
        const dz = _enemyPos.z - pz;
        const len = Math.max(0.001, Math.hypot(dx, dz));
        const dirX = dx / len;
        const dirZ = dz / len;
        tx = _enemyPos.x + dirX * 1.85;
        tz = _enemyPos.z + dirZ * 1.85;
        newFace = Math.atan2(-dirX, -dirZ);
      }
      const ty = sampleGround(tx, tz, py);

      // Commit instant shadow-step teleport onto player state P if provided
      if (P && P.pos && typeof P.pos.set === 'function') {
        P.pos.set(tx, ty, tz);
        if (typeof P.face === 'number') P.face = newFace;
        if (typeof P.faceT === 'number') P.faceT = newFace;
      }
      lastPlayerFace = newFace;

      // Departure dark shadow implosion + blink streak beam + arrival crimson X-cleave execution!
      spawnRing(px, py + 0.16, pz, 0.5, 3.8, 0.34, 0.45, 0.12, 0.95);
      spawnRibbon(px, py + 1.05, pz, face, 0, 0, 1.05, 2.2, 0.36, 0.42, 0.12, 0.95);

      const midX = (px + tx) * 0.5;
      const midY = (py + ty) * 0.5 + 1.05;
      const midZ = (pz + tz) * 0.5;
      const span = Math.max(1.2, Math.hypot(tx - px, tz - pz));
      const travelYaw = Math.atan2(tx - px, tz - pz);
      spawnRibbon(midX, midY, midZ, travelYaw, HALF_PI, 0, 0.52, span, 0.30, 1.0, 0.12, 0.32);

      // Arrival crimson flash + twin X-cleave execution arcs
      spawnRing(tx, ty + 0.16, tz, 0.6, 5.4, 0.40, 1.0, 0.14, 0.30);
      spawnCrescent(tx, ty + 1.22, tz, newFace, 0.38,  0.45, 2.0, 5.8, 0.36,  5.2, 1.0, 0.12, 0.28);
      spawnCrescent(tx, ty + 1.22, tz, newFace, -0.38, -0.45, 2.0, 5.8, 0.36, -5.2, 0.72, 0.18, 1.0);

      for (let m = 0; m < 12; m++) {
        const ang = (m / 12) * TAU;
        spawnMote(
          tx + Math.cos(ang) * 0.6, ty + 0.9, tz + Math.sin(ang) * 0.6,
          Math.cos(ang) * 5.2, 1.8 + (m % 3) * 1.1, Math.sin(ang) * 5.2,
          0.42, 0.46, 1.0, 0.14, 0.32
        );
      }

      const hitCenterX = backstabTarget && readEnemyPos(backstabTarget, _enemyPos) ? _enemyPos.x : tx + Math.sin(newFace) * 1.8;
      const hitCenterZ = backstabTarget && readEnemyPos(backstabTarget, _enemyPos) ? _enemyPos.z : tz + Math.cos(newFace) * 1.8;
      applyDamageToArea(hitCenterX, ty + 1.0, hitCenterZ, skill.radius, skill.dmg, {
        skillId: skill.id, element: skill.element, face: newFace, backstab: !!backstabTarget,
      }, lastEnemies);

      pulseLight(tx, ty + 1.6, tz, 0xff1e56, 7.6, 0.46);
      safeBurst(tx, ty + 1.0, tz, 26, 0xff1e56, 9.5, 3.0);
      safeShake(0.46);
      safeToast(backstabTarget ? '⚡ Bước Nhảy Huyết Ảnh · Ám Sát Sau Lưng!' : '⚡ Bước Nhảy Huyết Ảnh!');

      return {
        ok: true,
        slot: idx,
        skill,
        backstab: !!backstabTarget,
        targetPos: new THREE.Vector3(tx, ty, tz),
        face: newFace,
      };
    }

    return { ok: false, reason: 'unhandled_slot' };
  }

  /* ==========================================================================
   * 8. ZERO-GC FRAME UPDATE (COOLDOWNS, SKILL TIMELINES, ARISE AI & POOLED GPU SYNC)
   * ========================================================================== */

  function update(dt, t, playerPos, enemies) {
    if (disposed) return;
    const safeDt = (Number.isFinite(dt) && dt > 0) ? Math.min(dt, 0.05) : 0;
    elapsedClock += safeDt;
    const safeT = Number.isFinite(t) ? t : elapsedClock;

    if (Array.isArray(enemies)) {
      lastEnemies = enemies;
    }

    // Resolve live player position snapshot
    const pSrc = playerPos || (P && P.pos) || null;
    const px = finite(pSrc && pSrc.x, _pPosSnap.x);
    const pz = finite(pSrc && pSrc.z, _pPosSnap.z);
    const py = finite(pSrc && pSrc.y, sampleGround(px, pz, _pPosSnap.y));
    _pPosSnap.set(px, py, pz);
    if (P && typeof P.face === 'number' && Number.isFinite(P.face)) {
      lastPlayerFace = P.face;
    }

    // 1) Decrement cooldowns & optional DOM ARISE banner timer
    for (let i = 0; i < 5; i++) {
      if (cooldowns[i] > 0) {
        cooldowns[i] = Math.max(0, cooldowns[i] - safeDt);
      }
    }
    if (P && typeof P.igrisSkillT === 'number' && P.igrisSkillT > 0) {
      P.igrisSkillT = Math.max(0, P.igrisSkillT - safeDt);
    }
    if (bannerTimer > 0 && bannerEl) {
      bannerTimer -= safeDt;
      if (bannerTimer <= 0) {
        bannerEl.style.opacity = '0';
        bannerEl.style.transform = 'translate(-50%,-50%) scale(0.92)';
      }
    }

    // 2) Update Skill 1: Blood-Red Dash Slash (smooth 13m trajectory + 5 afterimages + end shockwave)
    if (dashState.active) {
      dashState.t += safeDt;
      const u = clamp(dashState.t / dashState.dur, 0, 1);
      const eu = easeOutCubic(u);
      const curX = lerp(dashState.sx, dashState.ex, eu);
      const curZ = lerp(dashState.sz, dashState.ez, eu);
      const curY = sampleGround(curX, curZ, lerp(dashState.sy, dashState.ey, eu));

      if (P && P.pos && typeof P.pos.set === 'function') {
        P.pos.set(curX, curY, curZ);
      }

      // Drop 5 glowing blood-violet afterimage ribbons spaced cleanly along the 13m dash!
      const targetAfter = Math.min(5, Math.floor(u * 5) + 1);
      while (dashState.afterSpawned < targetAfter) {
        dashState.afterSpawned += 1;
        const frac = dashState.afterSpawned / 5;
        const ax = lerp(dashState.sx, dashState.ex, frac);
        const az = lerp(dashState.sz, dashState.ez, frac);
        const ay = sampleGround(ax, az, curY);
        const isCrimson = dashState.afterSpawned % 2 === 1;
        spawnRibbon(
          ax, ay + 1.05, az, dashState.face + (isCrimson ? 0.14 : -0.14), 0, 0,
          0.95, 2.15, 0.44,
          isCrimson ? 1.0 : 0.62, isCrimson ? 0.12 : 0.18, isCrimson ? 0.30 : 1.0
        );
        spawnMote(ax, ay + 0.9, az, (Math.sin(frac * 9) * 2.2), 1.8, (Math.cos(frac * 9) * 2.2), 0.38, 0.45, 1.0, 0.16, 0.34);
      }

      if (u >= 1.0) {
        if (!dashState.impactDone) {
          dashState.impactDone = true;
          const sk = IGRIS_SKILLS[0];
          spawnRing(dashState.ex, dashState.ey + 0.16, dashState.ez, 0.9, 6.2, 0.44, 1.0, 0.14, 0.28);
          spawnCrescent(dashState.ex, dashState.ey + 1.18, dashState.ez, dashState.face, 0.12, 0.28, 2.2, 6.8, 0.42, 6.4, 1.0, 0.16, 0.30);
          safeBurst(dashState.ex, dashState.ey + 1.0, dashState.ez, 22, 0xff2442, 9.0, 3.0);
          safeShake(0.32);
          applyDamageToArea(dashState.ex, dashState.ey + 1.0, dashState.ez, sk.radius, sk.dmg, {
            skillId: sk.id, element: sk.element, face: dashState.face, finisher: true,
          }, lastEnemies);
        }
        dashState.active = false;
      }
    }

    // 3) Update Skill 2: Telekinetic Blade Tempest (throw -> 9m shredding cyclone -> snap back to hand!)
    if (tempestState.active) {
      tempestState.t += safeDt;
      const u = clamp(tempestState.t / tempestState.dur, 0, 1);
      tempestState.spinAng = (tempestState.spinAng + safeDt * 24.0) % TAU;

      let cycOpacity = 0;
      if (u < 0.18) {
        // Phase A: Throw crimson greatsword forward
        const k = easeOutCubic(u / 0.18);
        tempestState.x = lerp(tempestState.sx, tempestState.cx, k);
        tempestState.y = lerp(tempestState.sy, tempestState.cy, k) + Math.sin(k * PI) * 0.65;
        tempestState.z = lerp(tempestState.sz, tempestState.cz, k);
        cycOpacity = k * 0.72;
      } else if (u < 0.80) {
        // Phase B: Raging telekinetic vortex cyclone shredding 9m radius!
        const wu = (u - 0.18) / 0.62;
        const orbitR = 1.65 * Math.sin(wu * PI);
        tempestState.x = tempestState.cx + Math.cos(tempestState.spinAng * 0.5) * orbitR;
        tempestState.y = tempestState.cy + Math.sin(safeT * 7.5) * 0.28;
        tempestState.z = tempestState.cz + Math.sin(tempestState.spinAng * 0.5) * orbitR;
        cycOpacity = smoothstep(0.0, 0.12, wu) * (1 - smoothstep(0.86, 1.0, wu)) * 0.96;

        tempestState.tickTimer -= safeDt;
        if (tempestState.tickTimer <= 0) {
          tempestState.tickTimer = 0.28;
          const sk = IGRIS_SKILLS[1];
          spawnCrescent(
            tempestState.cx, tempestState.cy + (Math.sin(safeT * 11) * 0.55), tempestState.cz,
            tempestState.spinAng, (Math.cos(safeT * 9) * 0.28), 0.18,
            2.8, 8.9, 0.34, 8.5, 1.0, 0.16, 0.32
          );
          spawnRing(tempestState.cx, sampleGround(tempestState.cx, tempestState.cz, py) + 0.14, tempestState.cz, 2.2, 9.0, 0.36, 0.72, 0.18, 0.96);
          for (let m = 0; m < 4; m++) {
            const ma = tempestState.spinAng + m * HALF_PI;
            spawnMote(
              tempestState.cx + Math.cos(ma) * 3.8, tempestState.cy - 0.5, tempestState.cz + Math.sin(ma) * 3.8,
              -Math.sin(ma) * 4.5, 2.8, Math.cos(ma) * 4.5,
              0.42, 0.52, 1.0, 0.18, 0.36
            );
          }
          applyDamageToArea(tempestState.cx, tempestState.cy, tempestState.cz, sk.radius, sk.dmg, {
            skillId: sk.id, element: sk.element, tick: true,
          }, lastEnemies);
        }
      } else {
        // Phase C: Snap greatsword rapidly back to Igris's hand!
        const rk = smoothstep(0.80, 1.0, u);
        tempestState.x = lerp(tempestState.cx, px, rk);
        tempestState.y = lerp(tempestState.cy, py + 1.25, rk);
        tempestState.z = lerp(tempestState.cz, pz, rk);
        cycOpacity = (1 - rk) * 0.45;
      }

      // Update Tempest Sword Mesh
      tempestSwordMesh.visible = true;
      tempestSwordMesh.position.set(tempestState.x, tempestState.y, tempestState.z);
      tempestSwordMesh.rotation.set(0.22, tempestState.spinAng, 0.18);
      tempestSwordMesh.scale.setScalar(1.18);
      tempestSwordMat.uniforms.uTime.value = safeT;

      // Update Cyclone Mesh
      if (cycOpacity > 0.01) {
        cycloneMesh.visible = true;
        cycloneMesh.position.set(tempestState.cx, sampleGround(tempestState.cx, tempestState.cz, py) + 0.06, tempestState.cz);
        cycloneMesh.rotation.y = safeT * 4.2;
        const scR = 0.72 + 0.28 * smoothstep(0.0, 0.22, u);
        cycloneMesh.scale.set(scR, 0.85 + 0.25 * cycOpacity, scR);
        cycloneMat.uniforms.uTime.value = safeT;
        cycloneMat.uniforms.uOpacity.value = cycOpacity;
      } else {
        cycloneMesh.visible = false;
      }

      if (u >= 1.0) {
        tempestState.active = false;
        tempestState.returned = true;
        tempestSwordMesh.visible = false;
        cycloneMesh.visible = false;
        // Catch flash back in Igris's hand
        spawnRing(px, py + 1.15, pz, 0.4, 2.4, 0.28, 1.0, 0.22, 0.38, HALF_PI, lastPlayerFace, 0);
        safeBurst(px, py + 1.15, pz, 12, 0xff2c50, 5.5, 1.8);
      }
    } else {
      tempestSwordMesh.visible = false;
      cycloneMesh.visible = false;
    }

    // 4) Update Skill 3: ARISE 2 Animated Shadow Knight Soldiers AI & Instanced Rendering!
    let activeSoldierCount = 0;
    let activeEyeCount = 0;
    const rightX = Math.cos(lastPlayerFace);
    const rightZ = -Math.sin(lastPlayerFace);
    const backX = -Math.sin(lastPlayerFace);
    const backZ = -Math.cos(lastPlayerFace);

    for (let i = 0; i < SOLDIER_MAX; i++) {
      const s = soldiers[i];
      if (!s.active) continue;

      s.ttl -= safeDt;
      s.age += safeDt;
      if (s.ttl <= 0) {
        s.active = false;
        s.state = 'expired';
        safeBurst(s.x, s.y + 1.0, s.z, 14, 0x7b32ff, 5.0, 2.8);
        spawnRing(s.x, s.y + 0.14, s.z, 0.4, 2.8, 0.38, 0.48, 0.18, 1.0);
        continue;
      }

      if (s.atkCd > 0) s.atkCd = Math.max(0, s.atkCd - safeDt);
      if (s.atkAnim > 0) s.atkAnim = Math.max(0, s.atkAnim - safeDt);

      // Acquire nearest alive enemy within 40m of soldier or player
      let nearestEnemy = null;
      let bestDist = 40.0;
      let targetX = px;
      let targetY = py;
      let targetZ = pz;

      if (Array.isArray(lastEnemies)) {
        for (let ei = 0; ei < lastEnemies.length; ei++) {
          const e = lastEnemies[ei];
          if (!isEnemyAlive(e) || !readEnemyPos(e, _enemyPos)) continue;
          const d = Math.hypot(_enemyPos.x - s.x, _enemyPos.z - s.z);
          if (d < bestDist) {
            bestDist = d;
            nearestEnemy = e;
            targetX = _enemyPos.x;
            targetY = _enemyPos.y;
            targetZ = _enemyPos.z;
          }
        }
      }

      const spawnProgress = clamp(s.age / 0.18, 0, 1);
      const side = i === 0 ? -1 : 1;

      if (nearestEnemy) {
        s.targetDist = bestDist;
        const dx = targetX - s.x;
        const dz = targetZ - s.z;
        const dist = Math.max(0.001, Math.hypot(dx, dz));
        const desiredFace = Math.atan2(dx, dz);
        s.face = desiredFace;

        if (dist > 2.45) {
          s.state = spawnProgress < 1 ? 'spawn' : 'chase';
          const moveSpd = 11.5 * (0.55 + 0.45 * spawnProgress);
          const step = Math.min(dist - 1.85, moveSpd * safeDt);
          if (step > 0) {
            s.vx = (dx / dist) * moveSpd;
            s.vz = (dz / dist) * moveSpd;
            s.x += (dx / dist) * step;
            s.z += (dz / dist) * step;
            s.stridePh += safeDt * 13.0;
          }
        } else {
          s.vx = 0;
          s.vz = 0;
          s.state = 'slash';
        }

        // Melee greatsword cleave whenever within 2.85m and cooldown ready!
        const postDist = Math.hypot(targetX - s.x, targetZ - s.z);
        s.targetDist = postDist;
        if (postDist <= 2.85 && s.atkCd <= 0) {
          s.state = 'slash';
          s.atkCd = 0.88;
          s.atkAnim = 0.40;
          const sk = IGRIS_SKILLS[2];
          applySoldierSlashHit(i, nearestEnemy, targetX, targetY + 1.0, targetZ, sk.dmg);
          spawnCrescent(
            s.x + Math.sin(s.face) * 1.15, s.y + 1.12, s.z + Math.cos(s.face) * 1.15,
            s.face, 0.22, (i === 0 ? -0.35 : 0.35),
            1.2, 3.6, 0.30, (i === 0 ? 6.5 : -6.5),
            0.26, 0.72, 1.0
          );
          safeBurst(targetX, targetY + 1.0, targetZ, 10, 0x62d8ff, 6.2, 2.2);
        }
      } else {
        // Loyal shadow flank formation beside Igris
        s.targetDist = Infinity;
        const formX = px + backX * 1.9 + rightX * (side * 2.1);
        const formZ = pz + backZ * 1.9 + rightZ * (side * 2.1);
        const dx = formX - s.x;
        const dz = formZ - s.z;
        const dist = Math.hypot(dx, dz);
        if (dist > 0.45) {
          s.state = 'follow';
          const followSpd = clamp(dist * 3.8, 3.5, 11.5);
          const step = Math.min(dist, followSpd * safeDt);
          s.x += (dx / dist) * step;
          s.z += (dz / dist) * step;
          s.face = Math.atan2(dx, dz);
          s.stridePh += safeDt * 10.5;
        } else {
          s.state = spawnProgress < 1 ? 'spawn' : 'guard';
          s.face = lastPlayerFace;
        }
      }

      s.y = sampleGround(s.x, s.z, py);
      s.posOut.set(s.x, s.y, s.z);

      // Rising dark shadow mist particles around each active Shadow Knight Soldier
      s.mistTimer -= safeDt;
      if (s.mistTimer <= 0) {
        s.mistTimer = 0.14;
        const ma = safeT * 3.4 + i * PI;
        spawnMote(
          s.x + Math.cos(ma) * 0.42, s.y + 0.18, s.z + Math.sin(ma) * 0.42,
          Math.cos(ma) * 0.45, 1.45, Math.sin(ma) * 0.45,
          0.38, 0.58, 0.24, 0.56, 1.0
        );
      }

      // Compose InstancedMesh transform for Shadow Soldier armor, glowing eyes & swinging greatsword!
      const ariseScaleY = 0.25 + 0.75 * easeOutCubic(spawnProgress);
      const fadeOutScale = clamp(s.ttl / 0.45, 0, 1);
      const sc = ariseScaleY * fadeOutScale;
      const runBob = (s.state === 'chase' || s.state === 'follow') ? Math.abs(Math.sin(s.stridePh)) * 0.09 : Math.sin(safeT * 2.4 + i) * 0.025;
      const leanPitch = (s.state === 'chase' || s.state === 'follow') ? 0.18 : 0.04;
      const slashProg = s.atkAnim > 0 ? (1 - s.atkAnim / 0.40) : 0;
      const slashYaw = s.atkAnim > 0 ? Math.sin((slashProg - 0.35) * PI) * 0.72 * (i === 0 ? 1 : -1) : 0;

      // Soldier armor body
      _pos.set(s.x, s.y + runBob, s.z);
      _eul.set(leanPitch, s.face + slashYaw * 0.45, 0);
      _quat.setFromEuler(_eul);
      _scl.set(0.96 * fadeOutScale, 1.02 * sc, 0.96 * fadeOutScale);
      _mat4.compose(_pos, _quat, _scl);
      soldierArmorMesh.setMatrixAt(activeSoldierCount, _mat4);

      // Soldier glowing cyan-violet eyes (2 per soldier)
      const sinF = Math.sin(s.face + slashYaw * 0.45);
      const cosF = Math.cos(s.face + slashYaw * 0.45);
      const eyeY = s.y + runBob + 1.56 * sc;
      const eyeFwd = 0.145 * fadeOutScale;
      for (let eIdx = 0; eIdx < 2; eIdx++) {
        const eSide = eIdx === 0 ? -0.048 : 0.048;
        _pos.set(
          s.x + sinF * eyeFwd + cosF * eSide,
          eyeY,
          s.z + cosF * eyeFwd - sinF * eSide
        );
        _scl.setScalar(0.85 * fadeOutScale);
        _mat4.compose(_pos, _quat, _scl);
        soldierEyeMesh.setMatrixAt(activeEyeCount, _mat4);
        activeEyeCount += 1;
      }

      // Soldier swinging shadow greatsword (held in right hand, sweeps across enemy on slash!)
      const handOffR = 0.38 * fadeOutScale;
      const handFwd = 0.24 * fadeOutScale;
      _pos.set(
        s.x + sinF * handFwd + cosF * handOffR,
        s.y + runBob + 1.02 * sc,
        s.z + cosF * handFwd - sinF * handOffR
      );
      const swordPitch = s.atkAnim > 0 ? lerp(-0.95, 0.85, easeOutCubic(slashProg)) : (-0.28 + Math.sin(s.stridePh) * 0.12);
      const swordYaw = s.face + (s.atkAnim > 0 ? lerp(-0.85, 0.95, easeOutCubic(slashProg)) : -0.18);
      _eul.set(swordPitch, swordYaw, 0.24);
      _quat.setFromEuler(_eul);
      _scl.setScalar(0.76 * fadeOutScale);
      _mat4.compose(_pos, _quat, _scl);
      soldierSwordMesh.setMatrixAt(activeSoldierCount, _mat4);

      activeSoldierCount += 1;
    }

    if (activeSoldierCount > 0) {
      soldierArmorMat.uniforms.uTime.value = safeT;
      soldierSwordMat.uniforms.uTime.value = safeT;
      soldierArmorMesh.count = activeSoldierCount;
      soldierArmorMesh.visible = true;
      soldierArmorMesh.instanceMatrix.needsUpdate = true;

      soldierEyeMesh.count = activeEyeCount;
      soldierEyeMesh.visible = true;
      soldierEyeMesh.instanceMatrix.needsUpdate = true;

      soldierSwordMesh.count = activeSoldierCount;
      soldierSwordMesh.visible = true;
      soldierSwordMesh.instanceMatrix.needsUpdate = true;
    } else {
      soldierArmorMesh.count = 0;
      soldierArmorMesh.visible = false;
      soldierEyeMesh.count = 0;
      soldierEyeMesh.visible = false;
      soldierSwordMesh.count = 0;
      soldierSwordMesh.visible = false;
    }

    // 5) Update Skill 4: Monarch's Shadow Domain (Sky Dome + r=26m Rune Mandala + 8 Rising Pillars + Slashes)
    if (domainState.active) {
      domainState.t += safeDt;
      const u = clamp(domainState.t / domainState.dur, 0, 1);
      const fadeIn = smoothstep(0.0, 0.08, u);
      const fadeOut = 1.0 - smoothstep(0.86, 1.0, u);
      const domAlpha = fadeIn * fadeOut;

      // Swirling Obsidian-Crimson Sky Dome
      domeMesh.visible = true;
      domeMesh.position.set(domainState.cx, domainState.cy - 1.5, domainState.cz);
      domeMesh.rotation.y = safeT * 0.12;
      domeMat.uniforms.uTime.value = safeT;
      domeMat.uniforms.uOpacity.value = domAlpha;

      // Glowing Shadow Rune Mandala flat on ground (r=26m, pure Y spin!)
      mandalaMesh.visible = true;
      mandalaMesh.position.set(domainState.cx, domainState.cy + 0.09, domainState.cz);
      mandalaMesh.rotation.set(0, safeT * 0.22, 0);
      const mandScale = 0.25 + 0.75 * easeOutCubic(clamp(domainState.t / 0.45, 0, 1));
      mandalaMesh.scale.setScalar(mandScale);
      mandalaMat.uniforms.uTime.value = safeT;
      mandalaMat.uniforms.uOpacity.value = domAlpha;

      // 8 Rising Obsidian-Crimson Shadow Pillars around perimeter (r=22.5m)
      const pillarRise = easeOutCubic(clamp(domainState.t / 0.65, 0, 1)) * fadeOut;
      pillarMat.uniforms.uTime.value = safeT;
      pillarMat.uniforms.uOpacity.value = domAlpha;
      for (let i = 0; i < 8; i++) {
        const ang = domainState.pillarAngles[i] + safeT * 0.03;
        const rad = 22.5;
        const x = domainState.cx + Math.cos(ang) * rad;
        const z = domainState.cz + Math.sin(ang) * rad;
        const gy = sampleGround(x, z, domainState.cy);
        const hScale = domainState.pillarHeights[i] * Math.max(0.05, pillarRise);
        _pos.set(x, gy - (1 - pillarRise) * 2.5, z);
        _eul.set(0, ang, 0);
        _quat.setFromEuler(_eul);
        _scl.set(1.0 + 0.15 * Math.sin(safeT * 2 + i), hScale, 1.0 + 0.15 * Math.sin(safeT * 2 + i));
        _mat4.compose(_pos, _quat, _scl);
        pillarMesh.setMatrixAt(i, _mat4);
      }
      pillarMesh.count = 8;
      pillarMesh.visible = true;
      pillarMesh.instanceMatrix.needsUpdate = true;

      // Periodic Crimson-Violet Slash Eruption inside Domain
      domainState.slashBurstTimer -= safeDt;
      if (domainState.slashBurstTimer <= 0 && u < 0.85) {
        domainState.slashBurstTimer = 0.48;
        const a = safeT * 2.9;
        const d = 3.5 + ((Math.floor(safeT * 7) % 5) * 3.6);
        const isRed = Math.floor(safeT * 5) % 2 === 0;
        spawnCrescent(
          domainState.cx + Math.cos(a) * d,
          domainState.cy + 1.5 + (Math.sin(a * 3) * 0.6),
          domainState.cz + Math.sin(a) * d,
          a, 0.28, -0.35, 2.2, 7.2, 0.42, isRed ? 5.0 : -5.0,
          isRed ? 1.0 : 0.56, isRed ? 0.14 : 0.20, isRed ? 0.30 : 1.0
        );
      }

      domainState.tickTimer -= safeDt;
      if (domainState.tickTimer <= 0 && u < 0.88) {
        domainState.tickTimer = 1.25;
        applyDamageToArea(domainState.cx, domainState.cy + 1.0, domainState.cz, domainState.radius, 22, {
          skillId: 'igris_shadow_domain', element: 'aether', isDomain: true, tick: true,
        }, lastEnemies);
      }

      if (u >= 1.0) {
        domainState.active = false;
        domeMesh.visible = false;
        mandalaMesh.visible = false;
        pillarMesh.count = 0;
        pillarMesh.visible = false;
      }
    } else {
      domeMesh.visible = false;
      mandalaMesh.visible = false;
      pillarMesh.count = 0;
      pillarMesh.visible = false;
    }

    // 6) Sync Pooled Shockwave Rings
    let ringCount = 0;
    for (let i = 0; i < RING_MAX; i++) {
      const r = rings[i];
      if (!r.active) continue;
      r.t += safeDt;
      const u = r.t / r.dur;
      if (u >= 1.0) { r.active = false; continue; }
      const eu = easeOutCubic(u);
      const sc = lerp(r.s0, r.s1, eu);
      const alpha = (1 - u) * (1 - u);
      _pos.set(r.x, r.y, r.z);
      _eul.set(r.rx, r.ry, r.rz);
      _quat.setFromEuler(_eul);
      _scl.set(sc, sc, sc);
      _mat4.compose(_pos, _quat, _scl);
      ringPool.mesh.setMatrixAt(ringCount, _mat4);
      const o3 = ringCount * 3;
      ringPool.colors[o3] = r.r; ringPool.colors[o3 + 1] = r.g; ringPool.colors[o3 + 2] = r.b;
      ringPool.alphas[ringCount] = alpha;
      ringCount += 1;
    }
    ringPool.mesh.count = ringCount;
    ringPool.mesh.visible = ringCount > 0;
    if (ringCount > 0) {
      ringMat.uniforms.uTime.value = safeT;
      ringPool.mesh.instanceMatrix.needsUpdate = true;
      ringPool.colAttr.needsUpdate = true;
      ringPool.alphaAttr.needsUpdate = true;
    }

    // 7) Sync Pooled Crescent Greatsword Slashes
    let cresCount = 0;
    for (let i = 0; i < CRESCENT_MAX; i++) {
      const c = crescents[i];
      if (!c.active) continue;
      c.t += safeDt;
      const u = c.t / c.dur;
      if (u >= 1.0) { c.active = false; continue; }
      const eu = easeOutCubic(u);
      const sc = lerp(c.s0, c.s1, eu);
      const alpha = smoothstep(0.0, 0.14, u) * (1 - smoothstep(0.55, 1.0, u));
      _pos.set(c.x, c.y, c.z);
      _eul.set(c.rx, c.ry + c.spinVel * c.t, c.rz);
      _quat.setFromEuler(_eul);
      _scl.set(sc, sc, sc);
      _mat4.compose(_pos, _quat, _scl);
      crescentPool.mesh.setMatrixAt(cresCount, _mat4);
      const o3 = cresCount * 3;
      crescentPool.colors[o3] = c.r; crescentPool.colors[o3 + 1] = c.g; crescentPool.colors[o3 + 2] = c.b;
      crescentPool.alphas[cresCount] = alpha;
      cresCount += 1;
    }
    crescentPool.mesh.count = cresCount;
    crescentPool.mesh.visible = cresCount > 0;
    if (cresCount > 0) {
      crescentMat.uniforms.uTime.value = safeT;
      crescentPool.mesh.instanceMatrix.needsUpdate = true;
      crescentPool.colAttr.needsUpdate = true;
      crescentPool.alphaAttr.needsUpdate = true;
    }

    // 8) Sync Pooled Afterimage Ribbons & Shadow Streaks
    let ribCount = 0;
    for (let i = 0; i < RIBBON_MAX; i++) {
      const rb = ribbons[i];
      if (!rb.active) continue;
      rb.t += safeDt;
      const u = rb.t / rb.dur;
      if (u >= 1.0) { rb.active = false; continue; }
      const alpha = (1 - u) * (1 - u * 0.5);
      _pos.set(rb.x, rb.y + u * 0.25, rb.z);
      _eul.set(rb.rx, rb.ry, rb.rz);
      _quat.setFromEuler(_eul);
      _scl.set(rb.w * (1 - u * 0.3), rb.h * (1 + u * 0.18), 1);
      _mat4.compose(_pos, _quat, _scl);
      ribbonPool.mesh.setMatrixAt(ribCount, _mat4);
      const o3 = ribCount * 3;
      ribbonPool.colors[o3] = rb.r; ribbonPool.colors[o3 + 1] = rb.g; ribbonPool.colors[o3 + 2] = rb.b;
      ribbonPool.alphas[ribCount] = alpha;
      ribCount += 1;
    }
    ribbonPool.mesh.count = ribCount;
    ribbonPool.mesh.visible = ribCount > 0;
    if (ribCount > 0) {
      ribbonMat.uniforms.uTime.value = safeT;
      ribbonPool.mesh.instanceMatrix.needsUpdate = true;
      ribbonPool.colAttr.needsUpdate = true;
      ribbonPool.alphaAttr.needsUpdate = true;
    }

    // 9) Sync Pooled Rising Shadow Mist & Crimson Motes
    let moteCount = 0;
    for (let i = 0; i < MOTE_MAX; i++) {
      const m = motes[i];
      if (!m.active) continue;
      m.t += safeDt;
      const u = m.t / m.dur;
      if (u >= 1.0) { m.active = false; continue; }
      m.x += m.vx * safeDt;
      m.y += m.vy * safeDt;
      m.z += m.vz * safeDt;
      const sc = m.size * (0.65 + 0.55 * (1 - u));
      const alpha = smoothstep(0.0, 0.18, u) * (1 - u);
      _pos.set(m.x, m.y, m.z);
      _eul.set(0, safeT * 2.2 + i, 0);
      _quat.setFromEuler(_eul);
      _scl.set(sc, sc, sc);
      _mat4.compose(_pos, _quat, _scl);
      motePool.mesh.setMatrixAt(moteCount, _mat4);
      const o3 = moteCount * 3;
      motePool.colors[o3] = m.r; motePool.colors[o3 + 1] = m.g; motePool.colors[o3 + 2] = m.b;
      motePool.alphas[moteCount] = alpha;
      moteCount += 1;
    }
    motePool.mesh.count = moteCount;
    motePool.mesh.visible = moteCount > 0;
    if (moteCount > 0) {
      motePool.mesh.instanceMatrix.needsUpdate = true;
      motePool.colAttr.needsUpdate = true;
      motePool.alphaAttr.needsUpdate = true;
    }

    // 10) Sync Dynamic Bounce Light (pure multiplication decay, strictly OFF when idle)
    if (lightState.active) {
      lightState.t += safeDt;
      const lu = lightState.t / lightState.dur;
      if (lu >= 1.0) {
        lightState.active = false;
        fxLight.intensity = 0;
        fxLight.visible = false;
      } else {
        const inv = 1 - lu;
        fxLight.intensity = lightState.peak * inv * inv;
        fxLight.visible = true;
      }
    }
  }

  /* ==========================================================================
   * 9. QUERIES, TELEMETRY & CLEAN DISPOSE
   * ========================================================================== */

  function getCooldowns() {
    for (let i = 0; i < 5; i++) {
      cdSnapshot[i] = finite(cooldowns[i], 0);
    }
    return cdSnapshot.slice();
  }

  function isDomainActive() {
    return !disposed && domainState.active;
  }

  function getShadowSoldiers() {
    const out = [];
    for (let i = 0; i < SOLDIER_MAX; i++) {
      const s = soldiers[i];
      if (!s.active) continue;
      out.push({
        id: s.id,
        active: true,
        pos: s.posOut,
        face: s.face,
        state: s.state,
        ttl: s.ttl,
        maxTtl: s.maxTtl,
        hp: s.hp,
        hitsDealt: s.hitsDealt,
        damageDealt: s.damageDealt,
        targetDist: s.targetDist,
      });
    }
    return out;
  }

  function scanNaNCount() {
    let nans = 0;
    for (let i = 0; i < pooledMeshes.length; i++) {
      const m = pooledMeshes[i];
      if (!m.visible) continue;
      if (!Number.isFinite(m.position.x) || !Number.isFinite(m.position.y) || !Number.isFinite(m.position.z)) nans++;
      if (!Number.isFinite(m.scale.x) || !Number.isFinite(m.scale.y) || !Number.isFinite(m.scale.z)) nans++;
      if (m.isInstancedMesh && m.count > 0 && m.instanceMatrix && m.instanceMatrix.array) {
        const arr = m.instanceMatrix.array;
        const lim = Math.min(arr.length, m.count * 16);
        for (let k = 0; k < lim; k++) {
          if (!Number.isFinite(arr[k])) nans++;
        }
      }
    }
    for (let i = 0; i < SOLDIER_MAX; i++) {
      const s = soldiers[i];
      if (!s.active) continue;
      if (!Number.isFinite(s.x) || !Number.isFinite(s.y) || !Number.isFinite(s.z) || !Number.isFinite(s.face)) nans++;
    }
    return nans;
  }

  function getStats() {
    let visibleMeshes = 0;
    for (let i = 0; i < pooledMeshes.length; i++) {
      if (pooledMeshes[i].visible) visibleMeshes += 1;
    }
    let activeSoldiers = 0;
    for (let i = 0; i < SOLDIER_MAX; i++) {
      if (soldiers[i].active) activeSoldiers += 1;
    }
    let activeEffects = 0;
    if (dashState.active) activeEffects += 1;
    if (tempestState.active) activeEffects += 1;
    if (activeSoldiers > 0) activeEffects += 1;
    if (domainState.active) activeEffects += 1;

    return {
      drawCalls: visibleMeshes,
      visibleMeshes,
      activeEffects,
      activeSoldiers,
      domainActive: isDomainActive(),
      domainRemaining: domainState.active ? Math.max(0, domainState.dur - domainState.t) : 0,
      totalCasts,
      totalDamageDealt,
      soldierHits,
      naNCount: scanNaNCount(),
      disposed,
    };
  }

  function dispose() {
    if (disposed) return;
    disposed = true;

    dashState.active = false;
    tempestState.active = false;
    domainState.active = false;
    lightState.active = false;
    fxLight.intensity = 0;
    fxLight.visible = false;

    for (let i = 0; i < SOLDIER_MAX; i++) soldiers[i].active = false;
    for (let i = 0; i < RING_MAX; i++) rings[i].active = false;
    for (let i = 0; i < CRESCENT_MAX; i++) crescents[i].active = false;
    for (let i = 0; i < RIBBON_MAX; i++) ribbons[i].active = false;
    for (let i = 0; i < MOTE_MAX; i++) motes[i].active = false;
    for (let i = 0; i < pooledMeshes.length; i++) {
      pooledMeshes[i].visible = false;
      if (pooledMeshes[i].isInstancedMesh) pooledMeshes[i].count = 0;
    }
    for (let i = 0; i < ownedGeos.length; i++) {
      try { ownedGeos[i]?.dispose?.(); } catch (_e) { /* noop */ }
    }
    for (let i = 0; i < ownedMats.length; i++) {
      try { ownedMats[i]?.dispose?.(); } catch (_e) { /* noop */ }
    }
    ownedGeos.length = 0;
    ownedMats.length = 0;
    pooledMeshes.length = 0;

    if (bannerEl && bannerEl.parentNode) {
      bannerEl.parentNode.removeChild(bannerEl);
    }
    bannerEl = null;

    if (root.parent && typeof root.parent.remove === 'function') {
      root.parent.remove(root);
    }
  }

  return {
    root,
    IGRIS_SKILLS,
    castSkill,
    getCooldowns,
    isDomainActive,
    getShadowSoldiers,
    update,
    getStats,
    dispose,
  };
}
