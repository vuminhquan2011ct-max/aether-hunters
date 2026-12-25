/* ===== KAITO EXPLOSIVE SKY-BURST ULTIMATE & AERIAL STAR-RAIN VFX ENGINE =====
 * "Tinh Vân Thiên Giáng" (Skill 4 / V) + "Lôi Vũ Thiên Giáng" (Aerial Skill 2) + Anime Blade-Draw Glint
 * ufotable (Fate / Demon Slayer) x Genshin Impact 5-Star Archon Burst grade VFX for Aether Hunters (Three.js r170).
 * Self-contained ES module; zero external runtime dependencies beyond ctx.THREE.
 *
 * Locked ES Export Contract:
 *   export function createSkyBurst(ctx)
 *   ctx = { THREE, scene, camera, hero, P, S, groundY, WATER_Y, burst, addShake, addHitStop, earthShatter, waterBurst, skillFX }
 *   returns {
 *     triggerSkyUlt(pos, face),
 *     triggerSkyRain(pos, face),
 *     triggerBladeGlint(pos, face, mode),
 *     update(dt, t),
 *     dispose(),
 *     getActiveStats(),
 *     SKY_ULT_DURATION: 2.05,
 *     SKY_ULT_HIT_TIME: 1.18
 *   }
 *
 * Engineering Guarantees:
 *   - 0 draw calls when idle (all 13 pooled meshes/InstancedMeshes visible = false & PointLight off)
 *   - Peak <= 13 draw calls (strictly <= 16 DC even if Sky-Ult, Sky-Rain & Blade-Glint overlap!)
 *   - 100% zero per-frame GC allocations (all scratch vectors, quaternions, matrices, colors & typed arrays pre-allocated)
 *   - Windows ANGLE/D3D11 WebGL2 safe: 0 unguarded GLSL pow() (every pow goes through safePow(max(b, 0.0001), e)),
 *     strict sub-bloom RGB clamp (<= 1.25 on land/sky, <= 0.94 over sunlit water) with midnight-indigo cel-ink contours
 *   - Safe in headless Node Three.js (no DOM assumptions; works cleanly when earthShatter/waterBurst/skillFX/hero are null)
 */

const TAU = Math.PI * 2;
const SKY_ULT_DURATION = 2.05;
const SKY_ULT_HIT_TIME = 1.18;
const BLADE_GLINT_DURATION = 0.42;
const DEFAULT_WATER_Y = -1.2;

const ORBITAL_LANCE_COUNT = 6;
const SKY_RAIN_COUNT = 5;
const LANCE_POOL_MAX = ORBITAL_LANCE_COUNT + SKY_RAIN_COUNT; // 11 total in 1 InstancedMesh
const SHOCK_RING_MAX = 10;
const LIGHTNING_MAX = 24;
const SHARD_MAX = 120;
const RAIN_IMPACT_MAX = 8;

const SHARD_IDLE = 0;
const SHARD_TRAIL = 1;
const SHARD_BURST = 2;

const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const lerp = (a, b, t) => a + (b - a) * t;
const smoothstep = (e0, e1, x) => {
  if (e0 === e1) return x < e0 ? 0 : 1;
  const t = clamp((x - e0) / (e1 - e0), 0, 1);
  return t * t * (3 - 2 * t);
};
const safeNum = (v, fb = 0) => (Number.isFinite(v) ? v : fb);

function makeRng(seed) {
  let a = seed | 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/* ============================================================================
 * 1. WINDOWS ANGLE/D3D11-SAFE ANIME CEL-INK GLSL SHADERS (0 UNGUARDED pow!)
 * ============================================================================ */

const GLSL_COMMON = `
float sq(float x) { return x * x; }
float safePow(float b, float e) { return pow(max(b, 0.0001), e); }

float hash21(vec2 p) {
  p = fract(p * vec2(127.1, 311.7));
  p += dot(p, p + 34.53);
  return fract(p.x * p.y);
}

float vnoise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  float a = hash21(i);
  float b = hash21(i + vec2(1.0, 0.0));
  float c = hash21(i + vec2(0.0, 1.0));
  float d = hash21(i + vec2(1.0, 1.0));
  return mix(mix(a, b, u.x), mix(c, d, u.x), u.y);
}

float fbm(vec2 p) {
  float v = 0.0;
  float a = 0.54;
  for (int i = 0; i < 3; i++) {
    v += a * vnoise(p);
    p = p * 2.08 + vec2(13.7, 7.3);
    a *= 0.48;
  }
  return v;
}
`;

const SIMPLE_VERT = `
varying vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}
`;

// 1A. Anime Front-Face Sword-Draw Cross-Star Glint (Razor Anamorphic Streak + Pinpoint 4-Point Diamond Star + Hairline Halo)
const BLADE_GLINT_FRAG = `
uniform float uProg;
uniform float uTime;
uniform float uMode;   // 0.0 = sky-ult celestial gold-cyan, 1.0 = ult electric azure-gold
uniform float uMaxRgb;
varying vec2 vUv;
${GLSL_COMMON}

void main() {
  vec2 p = vUv * 2.0 - 1.0;
  // Aspect-compensated space: plane is stretched horizontally (scX ~ 0.90m, scY ~ 0.36m) for razor anamorphic flare
  vec2 q = vec2(p.x * 2.15, p.y);
  float r = length(q);
  if (abs(p.x) > 0.99 || abs(p.y) > 0.99) discard;

  float prog = clamp(uProg, 0.0, 1.0);
  // Snappy anime sword-draw flash ignition -> crisp jewel hold -> razor horizontal slit collapse
  float envIn = smoothstep(0.0, 0.08, prog);
  float envOut = 1.0 - smoothstep(0.32, 1.0, prog);
  float flashPeak = exp(-sq((prog - 0.14) / 0.10));

  // Subtle shimmering twinkle rotation on secondary rays
  float rot = prog * 0.50 + (uMode > 0.5 ? 0.18 : 0.0);
  float cs = cos(rot);
  float sn = sin(rot);

  // 1. Razor-thin horizontal anamorphic cyan-gold flash needle (zero milky wash!)
  float slitTight = mix(54.0, 82.0, smoothstep(0.22, 1.0, prog));
  float anamorphicCore = exp(-abs(p.y) * slitTight) * exp(-abs(p.x) * mix(2.2, 3.5, prog));
  float anamorphicGlow = exp(-abs(p.y) * 24.0) * exp(-abs(p.x) * 3.4) * 0.24;

  // 2. Pinpoint 4-point primary anime diamond cross-star
  float hSpike = exp(-abs(q.y) * 44.0 - abs(q.x) * 3.4);
  float vSpike = exp(-abs(q.x) * 44.0 - abs(q.y) * 4.2) * (1.0 - smoothstep(0.42, 0.95, prog) * 0.68);
  float cross4 = hSpike * 1.10 + vSpike * 1.02;

  // 3. Delicate 45-degree diagonal diamond micro-rays
  vec2 rp = vec2(q.x * cs - q.y * sn, q.x * sn + q.y * cs);
  vec2 dp = vec2(rp.x + rp.y, rp.x - rp.y) * 0.70710678;
  float diag4 = (exp(-abs(dp.x) * 52.0 - abs(dp.y) * 8.2)
               + exp(-abs(dp.y) * 52.0 - abs(dp.x) * 8.2)) * (uMode < 0.5 ? 0.62 : 0.45) * (1.0 - smoothstep(0.28, 0.86, prog));

  // 4. Delicate hairline lens-halo ring (crisp & airy — never a thick fog ring!)
  float ringR = mix(0.05, 0.38, safePow(prog, 0.56));
  float ringW = mix(0.013, 0.006, prog);
  float haloRing = exp(-sq((r - ringR) / max(ringW, 0.004))) * (1.0 - smoothstep(0.26, 0.90, prog)) * 0.42;

  // 5. Razor pinpoint diamond heart
  float coreDiamond = exp(-(abs(q.x) + abs(q.y)) * mix(19.0, 28.0, prog)) * (0.85 + 0.48 * flashPeak);

  // Chromatic cyan-to-gold anamorphic split across horizontal flare
  float chromaT = clamp(p.x * 0.65 + 0.5, 0.0, 1.0);
  vec3 cyanCol = uMode < 0.5 ? vec3(0.20, 0.92, 1.00) : vec3(0.16, 0.86, 1.00);
  vec3 goldCol = uMode < 0.5 ? vec3(1.00, 0.84, 0.34) : vec3(1.00, 0.80, 0.30);

  vec3 streakCol = mix(cyanCol, goldCol, chromaT);
  float shape = anamorphicCore * 1.10 + anamorphicGlow + cross4 * 0.92 + diag4 * 0.58 + coreDiamond * 1.18 + haloRing;
  float alpha = clamp(shape * envIn * envOut * 0.92, 0.0, 0.95);
  if (alpha < 0.015) discard;

  vec3 col = mix(streakCol, vec3(1.0, 0.99, 0.94), clamp(coreDiamond * 0.72 + anamorphicCore * 0.45, 0.0, 0.85));
  gl_FragColor = vec4(clamp(col * alpha, 0.0, max(0.5, uMaxRgb)), alpha);
}
`;

// 1B. Colossal 24m Celestial Astrolabe Star-Gate (Disc + 3D Armillary Ring + Astral Vortex Funnel)
const STAR_GATE_VERT = `
attribute float aLayer; // 0 = astrolabe disc, 1 = 3D armillary ring, 2 = inner astral vortex funnel
uniform float uTime;
uniform float uOpen;
uniform float uPulse;
varying vec2 vUv;
varying float vLayer;
varying vec3 vLocalPos;
varying vec3 vNormalV;
varying vec3 vViewPos;

void main() {
  vUv = uv;
  vLayer = aLayer;
  vec3 pos = position;

  if (aLayer > 0.5 && aLayer < 1.5) {
    // 3D outer armillary ring gently counter-tilts & breathes
    float ang = uTime * 0.85;
    float c = cos(ang), s = sin(ang);
    vec2 rxz = vec2(pos.x * c - pos.z * s, pos.x * s + pos.z * c);
    pos.x = rxz.x;
    pos.z = rxz.y;
    pos.y += sin(uv.x * 12.56637 + uTime * 3.5) * 0.16;
  } else if (aLayer > 1.5) {
    // Astral rift funnel churns slightly downward with harmonic ripples
    float swirl = sin(uv.x * 18.8495 - uTime * 7.2 + uv.y * 8.0) * 0.22 * (1.0 - uv.y * 0.45);
    vec2 rad = length(pos.xz) > 0.0001 ? normalize(pos.xz) : vec2(1.0, 0.0);
    pos.xz += rad * swirl;
  }

  pos.xz *= (0.18 + 0.82 * uOpen) * (1.0 + uPulse * 0.08);
  vLocalPos = pos;

  vec4 mv = modelViewMatrix * vec4(pos, 1.0);
  vViewPos = -mv.xyz;
  vNormalV = normalMatrix * normal;
  gl_Position = projectionMatrix * mv;
}
`;

const STAR_GATE_FRAG = `
uniform float uTime;
uniform float uProg;
uniform float uOpen;
uniform float uPulse;
uniform float uMaxRgb;
varying vec2 vUv;
varying float vLayer;
varying vec3 vLocalPos;
varying vec3 vNormalV;
varying vec3 vViewPos;
${GLSL_COMMON}

void main() {
  float envIn = smoothstep(0.0, 0.10, uProg);
  float envOut = 1.0 - smoothstep(0.80, 1.0, uProg);
  float lifeEnv = envIn * envOut;
  if (lifeEnv < 0.005) discard;

  vec3 deepCosmos = vec3(0.042, 0.062, 0.205);
  vec3 nebulaCol  = vec3(0.11, 0.24, 0.58);
  vec3 cyanCol    = vec3(0.18, 0.88, 1.00);
  vec3 goldCol    = vec3(1.00, 0.83, 0.32);
  vec3 hotCore    = vec3(0.95, 0.98, 1.00);

  if (vLayer < 0.5) {
    // LAYER 0: Colossal 24m Celestial Astrolabe Disc + Starry Rift Interior
    vec2 p = vUv * 2.0 - 1.0;
    float r = length(p);
    if (r > 1.0) discard;
    float ang = atan(p.y, p.x + 0.00001);

    // Concentric sacred astrolabe circles
    float ringOuter = exp(-sq((r - 0.945) / 0.017));
    float ringBand  = exp(-sq((r - 0.815) / 0.014));
    float ringMid   = exp(-sq((r - 0.595) / 0.015));
    float ringInner = exp(-sq((r - 0.345) / 0.018));

    // Counter-rotating sacred octagram + hexagram polygons
    float a1 = ang + uTime * 1.15;
    float a2 = ang - uTime * 1.15 + 0.785398;
    vec2 q1 = abs(vec2(cos(a1), sin(a1))) * r;
    vec2 q2 = abs(vec2(cos(a2), sin(a2))) * r;
    float sq1 = exp(-sq((max(q1.x, q1.y) - 0.565) / 0.013));
    float sq2 = exp(-sq((max(q2.x, q2.y) - 0.565) / 0.013));

    // 6-pointed astral star inscribed between inner & mid rings
    float a3 = ang + uTime * 0.75;
    float tri1 = max(abs(cos(a3)) * 0.866025 + sin(a3) * 0.5, -sin(a3)) * r;
    float tri2 = max(abs(cos(a3)) * 0.866025 - sin(a3) * 0.5,  sin(a3)) * r;
    float hexStar = exp(-sq((tri1 - 0.36) / 0.014)) + exp(-sq((tri2 - 0.36) / 0.014));

    // 24 zodiac ticks & 12 glowing celestial constellation pips on outer astrolabe band
    float bandMask = smoothstep(0.815, 0.835, r) * (1.0 - smoothstep(0.925, 0.945, r));
    float ticks24 = smoothstep(0.62, 0.92, sin(ang * 24.0 - uTime * 2.4)) * bandMask;
    float orbAng = mod(ang + uTime * 0.9 + 3.14159265, 0.5235988) - 0.2617994;
    float orbNodes = exp(-sq((r - 0.88) / 0.024) - sq(orbAng / 0.055));

    // 12 radial compass star spokes
    float spokes = safePow(abs(cos(ang * 6.0 - uTime * 0.65)), 18.0) * smoothstep(0.32, 0.82, r) * (1.0 - smoothstep(0.82, 0.94, r)) * 0.68;

    // Swirling cosmic rift vortex inside the astrolabe aperture (deep starry midnight-indigo!)
    float swirlA = ang + (1.0 - r) * 4.2 - uTime * 2.8;
    float neb = fbm(vec2(cos(swirlA) * r * 3.8 + uTime * 0.6, sin(swirlA) * r * 3.8 - uTime * 0.5));
    float stars = safePow(vnoise(vec2(ang * 14.0 + uTime * 0.4, r * 22.0)), 6.5) * smoothstep(0.12, 0.82, r);
    float cosmosFill = (1.0 - smoothstep(0.78, 0.955, r)) * (0.76 + 0.18 * neb);
    float vortexEye = exp(-r * r * 11.5) * (0.72 + 0.45 * uPulse);

    float goldRunes = clamp(ringOuter + ringBand * 0.92 + (sq1 + sq2) * 0.88 + ticks24 * 0.72 + orbNodes * 1.15, 0.0, 1.35);
    float cyanRunes = clamp(ringMid * 0.95 + ringInner * 1.05 + hexStar * 0.82 + spokes + vortexEye, 0.0, 1.35);
    float runeTotal = clamp(goldRunes + cyanRunes, 0.0, 1.5);

    // Rich starry indigo sky rift -> vivid cyan-gold sacred geometry -> blazing vortex aperture
    vec3 col = mix(deepCosmos, nebulaCol, clamp(neb * 0.75 + (1.0 - r) * 0.35, 0.0, 1.0));
    col += vec3(0.65, 0.92, 1.0) * stars * 1.1;
    col = mix(col, cyanCol * 1.10, clamp(cyanRunes * 0.86, 0.0, 1.0));
    col = mix(col, goldCol * 1.14, clamp(goldRunes * 0.88, 0.0, 1.0));
    col = mix(col, hotCore, clamp(vortexEye * 0.78 + (goldRunes * cyanRunes) * 0.65 + uPulse * runeTotal * 0.32, 0.0, 1.0));

    // Crisp outer cel-ink rim framing the astrolabe against bright sky
    float outerInk = exp(-sq((r - 0.972) / 0.019));
    col = mix(col, deepCosmos, outerInk * 0.88);

    float alpha = clamp(max(cosmosFill * 0.82, max(runeTotal * 0.96, outerInk * 0.88)) * lifeEnv, 0.0, 0.95);
    if (alpha < 0.012) discard;
    gl_FragColor = vec4(clamp(col, 0.0, max(0.5, uMaxRgb)), alpha);
    return;
  }

  if (vLayer < 1.5) {
    // LAYER 1: Sculpted 3D Raised Celestial Astrolabe Armillary Hoop
    float u = vUv.x;
    float v = clamp(vUv.y, 0.0, 1.0);
    float edge = abs(v - 0.5) * 2.0;
    float glyph = smoothstep(0.42, 0.86, sin(u * 150.796 - uTime * 6.0) * 0.5 + 0.5);
    float rim = exp(-sq((edge - 0.86) / 0.14));
    float ink = smoothstep(0.76, 0.98, edge);

    vec3 col = mix(goldCol * 1.06, cyanCol * 1.12, clamp(glyph * 0.58 + uPulse * 0.38, 0.0, 1.0));
    col += hotCore * rim * 0.28;
    col = mix(col, deepCosmos, ink * 0.82);

    float alpha = clamp((0.58 + 0.34 * glyph + 0.28 * rim) * lifeEnv, 0.0, 0.92);
    if (alpha < 0.015) discard;
    gl_FragColor = vec4(clamp(col, 0.0, max(0.5, uMaxRgb)), alpha);
    return;
  }

  // LAYER 2: Descending Astral Rift Vortex Funnel
  float u = vUv.x;
  float v = clamp(vUv.y, 0.0, 1.0); // 0 = top at gate, 1 = lower mouth
  float swirl = fbm(vec2(u * 10.0 - uTime * 3.8 + v * 3.4, v * 5.2 - uTime * 6.5));
  float streaks = safePow(vnoise(vec2(u * 26.0 - uTime * 7.0, v * 4.0 - uTime * 11.0)), 1.7);
  float vFade = smoothstep(0.0, 0.14, v) * (1.0 - smoothstep(0.68, 1.0, v));

  vec3 N = normalize(vNormalV + vec3(0.0, 0.0, 0.0001));
  vec3 V = normalize(vViewPos + vec3(0.0, 0.0, 0.0001));
  float fres = 1.0 - clamp(abs(dot(N, V)), 0.0, 1.0);
  float inkRim = smoothstep(0.68, 0.92, fres);

  vec3 col = mix(deepCosmos * 1.4, cyanCol * 1.08, clamp(swirl * 0.72 + streaks * 0.45, 0.0, 1.0));
  col = mix(col, goldCol * 1.14, clamp(streaks * 0.62 + uPulse * 0.35, 0.0, 1.0));
  col = mix(col, deepCosmos, inkRim * 0.72);

  float alpha = clamp((0.36 + 0.56 * swirl + 0.34 * streaks) * vFade * lifeEnv * (0.72 + 0.28 * uOpen), 0.0, 0.86);
  if (alpha < 0.012) discard;
  gl_FragColor = vec4(clamp(col, 0.0, max(0.5, uMaxRgb)), alpha);
}
`;

// 1C. Converging Vertical Golden-Cyan Celestial Light Shafts
const LIGHT_SHAFT_FRAG = `
uniform float uTime;
uniform float uProg;
uniform float uMaxRgb;
varying vec2 vUv;
${GLSL_COMMON}

void main() {
  float u = vUv.x;
  float v = clamp(vUv.y, 0.0, 1.0); // 0 = bottom, 1 = top at Star-Gate
  float edge = abs(u - 0.5) * 2.0;

  float beamProfile = exp(-edge * edge * 3.8) * (1.0 - smoothstep(0.75, 1.0, edge));
  float stream = fbm(vec2(u * 6.5, v * 5.0 + uTime * 4.8));
  float shimmer = safePow(vnoise(vec2(u * 16.0, v * 10.0 + uTime * 9.2)), 1.65);

  float vMask = smoothstep(0.0, 0.26, v) * (1.0 - smoothstep(0.86, 1.0, v));
  float env = smoothstep(0.0, 0.16, uProg) * (1.0 - smoothstep(0.74, 1.0, uProg));

  vec3 cyanCol = vec3(0.20, 0.88, 1.00);
  vec3 goldCol = vec3(1.00, 0.84, 0.36);
  vec3 inkCol  = vec3(0.055, 0.085, 0.25);

  vec3 col = mix(cyanCol, goldCol, clamp(v * 0.55 + shimmer * 0.55, 0.0, 1.0));
  col = mix(col, inkCol, smoothstep(0.56, 0.92, edge) * 0.55);

  float alpha = clamp(beamProfile * (0.34 + 0.52 * stream + 0.34 * shimmer) * vMask * env * 0.58, 0.0, 0.62);
  if (alpha < 0.01) discard;
  gl_FragColor = vec4(clamp(col, 0.0, max(0.5, uMaxRgb)), alpha);
}
`;

// 1D. Swirling Ascending Golden-Cyan Starlight Ribbons Around Kaito (Act 1 — Wide Radius + Near-Camera Clear!)
const HERO_ASCEND_VERT = `
attribute float aStrand;
uniform float uTime;
uniform float uProg;
varying vec2 vUv;
varying float vStrand;
varying vec3 vWorldPos;
void main() {
  vUv = uv;
  vStrand = aStrand;
  vec3 pos = position;
  float arch = sin(clamp(uv.x, 0.0, 1.0) * 3.14159265);
  float wave = sin(uv.x * 13.0 - uTime * 14.5 + aStrand * 2.1) * 0.12 * arch;
  float expand = 1.0 + smoothstep(0.45, 1.0, uProg) * 0.36;
  pos.x = pos.x * expand + cos(aStrand * 2.094 + uv.x * 5.0) * wave;
  pos.z = pos.z * expand + sin(aStrand * 2.094 + uv.x * 5.0) * wave;
  pos.y += uProg * 0.85;
  vec4 wp = modelMatrix * vec4(pos, 1.0);
  vWorldPos = wp.xyz;
  gl_Position = projectionMatrix * viewMatrix * wp;
}
`;

const HERO_ASCEND_FRAG = `
uniform float uTime;
uniform float uProg;
uniform float uMaxRgb;
varying vec2 vUv;
varying float vStrand;
varying vec3 vWorldPos;
${GLSL_COMMON}

void main() {
  // Never pass between close-up portrait camera and Kaito's face!
  float camClear = smoothstep(1.35, 2.75, distance(vWorldPos, cameraPosition));
  if (camClear < 0.02) discard;

  float u = clamp(vUv.x, 0.0, 1.0);
  float v = clamp(vUv.y, 0.0, 1.0);
  float edge = abs(v - 0.5) * 2.0;

  float brush = fbm(vec2(u * 10.0 - uTime * 11.0 + vStrand * 3.1, edge * 4.4));
  float spark = safePow(vnoise(vec2(u * 26.0 - uTime * 18.0 + vStrand * 4.5, v * 5.0)), 1.65);

  float tipMask = smoothstep(0.0, 0.10, u) * (1.0 - smoothstep(0.84, 1.0, u));
  float widthMask = 1.0 - smoothstep(0.48, 0.98, edge + (brush - 0.5) * 0.34);
  float spine = exp(-edge * edge * 6.5);
  float inkEdge = smoothstep(0.46, 0.74, edge + (brush - 0.5) * 0.24) * (1.0 - smoothstep(0.88, 1.0, edge + (brush - 0.5) * 0.20));

  float env = smoothstep(0.0, 0.14, uProg) * (1.0 - smoothstep(0.68, 1.0, uProg));
  vec3 cyanCol = vec3(0.18, 0.88, 1.00);
  vec3 goldCol = vec3(1.00, 0.84, 0.34);
  vec3 inkCol  = vec3(0.052, 0.072, 0.235);

  vec3 col = mix(cyanCol, goldCol, clamp(spark * 0.72 + u * 0.42, 0.0, 1.0));
  col = mix(col, vec3(0.98, 0.99, 1.0), clamp(spine * 0.55, 0.0, 1.0));
  col = mix(col, inkCol, clamp(inkEdge * 0.90 * (1.0 - spine * 0.55), 0.0, 0.90));

  float alpha = max(widthMask, inkEdge * 0.85) * tipMask * env * camClear * 0.78;
  alpha = clamp(alpha, 0.0, 0.82);
  if (alpha < 0.012) discard;
  gl_FragColor = vec4(clamp(col, 0.0, max(0.5, uMaxRgb)), alpha);
}
`;

// 1E. Sculpted 3D 16m Golden-Azure Astral Greatsword-Meteor (Cel-Ink Shader)
const COLOSSAL_SWORD_VERT = `
attribute float aPart; // 0 = blade, 1 = winged cross-guard, 2 = hilt/halo/pommel
varying vec2 vUv;
varying float vPart;
varying vec3 vNormalV;
varying vec3 vViewPos;
varying vec3 vLocalPos;

void main() {
  vUv = uv;
  vPart = aPart;
  vLocalPos = position;
  vec4 mv = modelViewMatrix * vec4(position, 1.0);
  vViewPos = -mv.xyz;
  vNormalV = normalMatrix * normal;
  gl_Position = projectionMatrix * mv;
}
`;

const COLOSSAL_SWORD_FRAG = `
uniform float uTime;
uniform float uDissolve;
uniform float uHeat;
uniform float uMaxRgb;
varying vec2 vUv;
varying float vPart;
varying vec3 vNormalV;
varying vec3 vViewPos;
varying vec3 vLocalPos;
${GLSL_COMMON}

void main() {
  // Shattering starlight dissolve after impact embed
  float nDiss = fbm(vec2(vLocalPos.x * 1.4 + vLocalPos.z * 1.4, vLocalPos.y * 0.55 - uTime * 3.5));
  if (uDissolve > 0.001) {
    float cut = uDissolve * 1.25 - (1.0 - clamp(vLocalPos.y / 16.0, 0.0, 1.0)) * 0.25;
    if (nDiss < cut) discard;
  }

  vec3 N = normalize(vNormalV + vec3(0.0, 0.0, 0.0001));
  vec3 V = normalize(vViewPos + vec3(0.0, 0.0, 0.0001));
  float ndv = clamp(abs(dot(N, V)), 0.0, 1.0);
  float fres = 1.0 - ndv;

  // Stylized anime directional lighting (crisp 3-band Genshin cel ramp)
  vec3 L = normalize(vec3(0.42, 0.72, 0.55));
  float ndl = dot(N, L) * 0.5 + 0.5;
  float cel = smoothstep(0.32, 0.38, ndl) * 0.55 + smoothstep(0.68, 0.74, ndl) * 0.45;

  vec3 inkCol   = vec3(0.048, 0.064, 0.215);
  vec3 cyanDeep = vec3(0.10, 0.56, 0.96);
  vec3 cyanCore = vec3(0.34, 0.94, 1.00);
  vec3 goldDark = vec3(0.68, 0.44, 0.12);
  vec3 goldMid  = vec3(0.98, 0.78, 0.28);
  vec3 goldHi   = vec3(1.00, 0.94, 0.66);

  vec3 col;
  if (vPart < 0.5) {
    // Part 0: Double-edged Celestial Astral Blade with blazing cyan starlight fuller + re-entry heat tip
    float edgeDist = abs(vLocalPos.x) / max(0.25, 1.12 * smoothstep(0.0, 2.2, vLocalPos.y));
    float fuller = exp(-sq(vLocalPos.x / 0.28)) * smoothstep(0.6, 2.0, vLocalPos.y) * (1.0 - smoothstep(10.5, 11.8, vLocalPos.y));
    float runeFlow = safePow(vnoise(vec2(vLocalPos.x * 4.0, vLocalPos.y * 1.4 - uTime * 9.5)), 1.8);
    float tipHeat = exp(-vLocalPos.y * 0.34) * uHeat;
    float razorEdge = smoothstep(0.68, 0.96, edgeDist);

    col = mix(cyanDeep, cyanCore, clamp(cel * 0.68 + razorEdge * 0.45, 0.0, 1.0));
    col = mix(col, vec3(0.92, 0.99, 1.00), clamp(fuller * (0.72 + 0.35 * runeFlow) + razorEdge * 0.38, 0.0, 1.0));
    col = mix(col, goldHi, clamp(tipHeat * 0.82 + runeFlow * fuller * 0.52, 0.0, 1.0));
  } else if (vPart < 1.5) {
    // Part 1: Ornate Sweeping Angelic Wing Cross-Guard (burnished Genshin royal gold + cyan star heart)
    float gem = exp(-(sq(vLocalPos.x / 0.42) + sq((vLocalPos.y - 11.9) / 0.42)));
    col = mix(goldDark, goldMid, cel);
    col = mix(col, goldHi, smoothstep(0.72, 0.95, ndl) * 0.65);
    col = mix(col, cyanCore * 1.15, clamp(gem, 0.0, 1.0));
  } else {
    // Part 2: Celestial Halo Ring, Grip & Faceted Star-Crystal Pommel
    float isPommel = smoothstep(14.8, 15.1, vLocalPos.y);
    float isHalo = step(1.05, length(vLocalPos.xz));
    col = mix(goldDark * 0.85, goldMid, cel);
    col = mix(col, cyanCore * 1.15, clamp(isPommel * 0.88 + isHalo * 0.55, 0.0, 1.0));
    col = mix(col, goldHi, isHalo * 0.55);
  }

  // Glowing shatter edge right along dissolve boundary
  if (uDissolve > 0.001) {
    float cut = uDissolve * 1.25 - (1.0 - clamp(vLocalPos.y / 16.0, 0.0, 1.0)) * 0.25;
    float edgeGlow = 1.0 - smoothstep(0.0, 0.16, nDiss - cut);
    col = mix(col, goldHi, clamp(edgeGlow * 0.9, 0.0, 1.0));
  }

  // Razor ufotable midnight-indigo cel-ink Fresnel contour outline!
  float inkOutline = smoothstep(0.66, 0.88, fres);
  col = mix(col, inkCol, inkOutline * 0.88);

  float alpha = 1.0 - smoothstep(0.84, 1.0, uDissolve);
  if (alpha < 0.02) discard;
  gl_FragColor = vec4(clamp(col, 0.0, max(0.5, uMaxRgb)), alpha);
}
`;

// 1F. Fiery Helical Comet Trail & Atmospheric Re-Entry Mach Cone
const COMET_AURA_VERT = `
attribute float aLayer; // 0 = re-entry mach cone, 1 = helical flame ribbons
uniform float uTime;
uniform float uProg;
varying vec2 vUv;
varying float vLayer;
varying vec3 vNormalV;
varying vec3 vViewPos;

void main() {
  vUv = uv;
  vLayer = aLayer;
  vec3 pos = position;
  if (aLayer < 0.5) {
    float flutter = sin(uv.y * 16.0 - uTime * 28.0 + uv.x * 12.566) * 0.14 * uv.y;
    vec2 rad = length(pos.xz) > 0.0001 ? normalize(pos.xz) : vec2(1.0, 0.0);
    pos.xz += rad * flutter;
  } else {
    float whip = sin(uv.x * 18.0 - uTime * 24.0) * 0.22 * uv.x;
    pos.x += whip;
    pos.z -= whip * 0.7;
  }
  vec4 mv = modelViewMatrix * vec4(pos, 1.0);
  vViewPos = -mv.xyz;
  vNormalV = normalMatrix * normal;
  gl_Position = projectionMatrix * mv;
}
`;

const COMET_AURA_FRAG = `
uniform float uTime;
uniform float uProg;
uniform float uMaxRgb;
varying vec2 vUv;
varying float vLayer;
varying vec3 vNormalV;
varying vec3 vViewPos;
${GLSL_COMMON}

void main() {
  float env = smoothstep(0.0, 0.12, uProg) * (1.0 - smoothstep(0.76, 1.0, uProg));
  vec3 cyanCol = vec3(0.20, 0.90, 1.00);
  vec3 goldCol = vec3(1.00, 0.80, 0.28);
  vec3 inkCol  = vec3(0.052, 0.070, 0.225);

  if (vLayer < 0.5) {
    // Re-entry Mach shock cone
    float v = clamp(vUv.y, 0.0, 1.0); // 0 = leading tip bow, 1 = trailing skirt
    vec3 N = normalize(vNormalV + vec3(0.0, 0.0, 0.0001));
    vec3 V = normalize(vViewPos + vec3(0.0, 0.0, 0.0001));
    float fres = 1.0 - clamp(abs(dot(N, V)), 0.0, 1.0);

    float flame = fbm(vec2(vUv.x * 12.0, v * 7.0 - uTime * 16.0));
    float bow = exp(-v * 4.2);
    float tail = (1.0 - smoothstep(0.45, 1.0, v + (flame - 0.5) * 0.32));
    float inkRim = smoothstep(0.64, 0.90, fres + (flame - 0.5) * 0.14);

    vec3 col = mix(cyanCol, goldCol, clamp(bow * 0.85 + flame * 0.45, 0.0, 1.0));
    col = mix(col, vec3(1.0, 0.97, 0.88), bow * 0.65);
    col = mix(col, inkCol, inkRim * 0.82 * (1.0 - bow * 0.6));

    float alpha = clamp((bow * 0.88 + safePow(fres, 1.45) * 0.72 + flame * 0.36) * tail * env * 0.82, 0.0, 0.88);
    if (alpha < 0.012) discard;
    gl_FragColor = vec4(clamp(col, 0.0, max(0.5, uMaxRgb)), alpha);
    return;
  }

  // Helical comet flame ribbons
  float u = clamp(vUv.x, 0.0, 1.0);
  float edge = abs(vUv.y - 0.5) * 2.0;
  float flame = fbm(vec2(u * 12.0 - uTime * 18.0, edge * 4.0));
  float mask = (1.0 - smoothstep(0.46, 0.98, edge + (flame - 0.5) * 0.36)) * smoothstep(0.0, 0.08, u) * (1.0 - smoothstep(0.76, 1.0, u));
  float spine = exp(-edge * edge * 5.8);
  float ink = smoothstep(0.50, 0.80, edge + (flame - 0.5) * 0.22);

  vec3 col = mix(cyanCol, goldCol, clamp(spine * 0.70 + (1.0 - u) * 0.45, 0.0, 1.0));
  col = mix(col, inkCol, ink * 0.86 * (1.0 - spine * 0.65));

  float alpha = clamp(max(mask, ink * 0.65 * (1.0 - u)) * env * 0.84, 0.0, 0.88);
  if (alpha < 0.012) discard;
  gl_FragColor = vec4(clamp(col, 0.0, max(0.5, uMaxRgb)), alpha);
}
`;

// 1G. Instanced Orbital Celestial Star-Lances (6 Sky-Ult) & Aerial Sky-Rain Sword-Beams (5)
const ORBITAL_LANCE_VERT = `
attribute float aPart;       // 0 = 3D sword-lance body, 1 = blazing comet wake fins
attribute vec4 aLanceParam;  // (prog, seed, dissolve, maxRgb)
attribute vec3 aLanceColA;
attribute vec3 aLanceColB;

varying vec2 vUv;
varying float vPart;
varying vec4 vParam;
varying vec3 vColA;
varying vec3 vColB;
varying vec3 vNormalV;
varying vec3 vViewPos;
varying vec3 vLocalPos;

void main() {
  vUv = uv;
  vPart = aPart;
  vParam = aLanceParam;
  vColA = aLanceColA;
  vColB = aLanceColB;
  vLocalPos = position;

  #ifdef USE_INSTANCING
    vec4 mv = modelViewMatrix * instanceMatrix * vec4(position, 1.0);
    vec3 c0 = instanceMatrix[0].xyz;
    vec3 c1 = instanceMatrix[1].xyz;
    vec3 c2 = instanceMatrix[2].xyz;
    vec3 instNorm = c0 * (normal.x / max(dot(c0, c0), 0.0001))
                  + c1 * (normal.y / max(dot(c1, c1), 0.0001))
                  + c2 * (normal.z / max(dot(c2, c2), 0.0001));
    vNormalV = normalMatrix * instNorm;
  #else
    vec4 mv = modelViewMatrix * vec4(position, 1.0);
    vNormalV = normalMatrix * normal;
  #endif
  vViewPos = -mv.xyz;
  gl_Position = projectionMatrix * mv;
}
`;

const ORBITAL_LANCE_FRAG = `
uniform float uTime;
varying vec2 vUv;
varying float vPart;
varying vec4 vParam;
varying vec3 vColA;
varying vec3 vColB;
varying vec3 vNormalV;
varying vec3 vViewPos;
varying vec3 vLocalPos;
${GLSL_COMMON}

void main() {
  float prog = clamp(vParam.x, 0.0, 1.0);
  float seed = vParam.y;
  float dissolve = clamp(vParam.z, 0.0, 1.0);
  float maxRgb = max(0.5, vParam.w);

  float env = smoothstep(0.0, 0.08, prog) * (1.0 - smoothstep(0.82, 1.0, dissolve));
  if (env < 0.01) discard;

  vec3 inkCol = vec3(0.048, 0.066, 0.22);

  if (vPart < 0.5) {
    // 3D sculpted cel-ink celestial sword-lance
    if (dissolve > 0.01) {
      float dn = vnoise(vec2(vLocalPos.x * 16.0 + seed, vLocalPos.y * 8.0 - uTime * 5.0));
      if (dn < dissolve * 1.08) discard;
    }
    vec3 N = normalize(vNormalV + vec3(0.0, 0.0, 0.0001));
    vec3 V = normalize(vViewPos + vec3(0.0, 0.0, 0.0001));
    float fres = 1.0 - clamp(abs(dot(N, V)), 0.0, 1.0);
    float tipHot = exp(-vLocalPos.y * 4.5);
    float guardMask = smoothstep(0.68, 0.78, vLocalPos.y);

    vec3 col = mix(vColA, vColB, clamp(tipHot * 0.75 + guardMask * 0.70, 0.0, 1.0));
    col = mix(col, vec3(0.98, 0.99, 1.0), tipHot * 0.55);
    col = mix(col, inkCol, smoothstep(0.62, 0.88, fres) * 0.86);

    gl_FragColor = vec4(clamp(col, 0.0, maxRgb), clamp(env * 0.96, 0.0, 0.96));
    return;
  }

  // Blazing trailing comet-beam wake fins behind each sword
  float u = clamp(vUv.x, 0.0, 1.0); // 0 = sword edge, 1 = tail end
  float edge = abs(vUv.y - 0.5) * 2.0;
  float flame = fbm(vec2(u * 9.0 - uTime * 19.0 + seed, edge * 4.5));
  float spine = exp(-edge * edge * 5.2);
  float tailFade = smoothstep(0.0, 0.08, u) * (1.0 - smoothstep(0.45, 1.0, u + (flame - 0.5) * 0.25));
  float inkRim = smoothstep(0.54, 0.86, edge + (flame - 0.5) * 0.20);

  vec3 col = mix(vColA, vColB, clamp(spine * 0.72 + (1.0 - u) * 0.42, 0.0, 1.0));
  col = mix(col, inkCol, inkRim * 0.84 * (1.0 - spine * 0.65));

  float alpha = clamp((spine * 0.85 + (1.0 - edge) * 0.45) * tailFade * env * (1.0 - dissolve) * 0.84, 0.0, 0.88);
  if (alpha < 0.012) discard;
  gl_FragColor = vec4(clamp(col, 0.0, maxRgb), alpha);
}
`;

// 1H. Towering 48m Celestial Sky-Pillar Beam (3-Layer Merged Composite)
const SKY_PILLAR_VERT = `
attribute float aLayer; // 0 = inner core, 1 = helical plasma mantle, 2 = outer flaring celestial curtain
uniform float uTime;
uniform float uProg;
varying vec2 vUv;
varying float vLayer;
varying vec3 vNormalV;
varying vec3 vViewPos;

void main() {
  vUv = uv;
  vLayer = aLayer;
  vec3 pos = position;

  float pulse = sin(uv.y * 22.0 - uTime * 26.0 + aLayer * 2.0) * 0.14 * (1.0 - uProg * 0.6);
  vec2 rad = length(pos.xz) > 0.0001 ? normalize(pos.xz) : vec2(1.0, 0.0);
  pos.xz += rad * pulse;

  vec4 mv = modelViewMatrix * vec4(pos, 1.0);
  vViewPos = -mv.xyz;
  vNormalV = normalMatrix * normal;
  gl_Position = projectionMatrix * mv;
}
`;

const SKY_PILLAR_FRAG = `
uniform float uTime;
uniform float uProg;
uniform float uMaxRgb;
uniform vec3 uColA;
uniform vec3 uColB;
varying vec2 vUv;
varying float vLayer;
varying vec3 vNormalV;
varying vec3 vViewPos;
${GLSL_COMMON}

void main() {
  float u = vUv.x;
  float v = clamp(vUv.y, 0.0, 1.0); // 0 = crater/water impact base, 1 = 48m sky zenith

  vec3 N = normalize(vNormalV + vec3(0.0, 0.0, 0.0001));
  vec3 V = normalize(vViewPos + vec3(0.0, 0.0, 0.0001));
  float fres = 1.0 - clamp(abs(dot(N, V)), 0.0, 1.0);

  float rush = fbm(vec2(u * 14.0, v * 12.0 - uTime * 16.5));
  float streaks = safePow(vnoise(vec2(u * 32.0, v * 8.0 - uTime * 22.0)), 1.65);
  float rings = safePow(0.5 + 0.5 * sin(v * 34.0 - uTime * 28.0), 5.0);

  float baseFade = smoothstep(0.0, 0.04, v);
  float topFade = 1.0 - smoothstep(0.76, 1.0, v);
  float baseFlare = exp(-v * 6.5);
  float envIn = smoothstep(0.0, 0.06, uProg);
  float envOut = 1.0 - smoothstep(0.46, 1.0, uProg);
  float env = envIn * envOut;

  vec3 inkCol = vec3(0.048, 0.068, 0.22);
  vec3 col;
  float alpha;

  if (vLayer < 0.5) {
    // Inner dense striated astral column
    col = mix(uColA, uColB, clamp(0.42 + streaks * 0.55 + baseFlare * 0.32, 0.0, 1.0));
    col = mix(col, vec3(0.98, 0.99, 1.0), clamp(0.35 + baseFlare * 0.35 + rings * 0.22, 0.0, 0.85));
    col = mix(col, inkCol, smoothstep(0.74, 0.96, fres) * 0.72);
    alpha = (0.52 + 0.38 * streaks + 0.24 * baseFlare) * baseFade * topFade * env;
  } else if (vLayer < 1.5) {
    // Swirling counter-helical golden-cyan plasma sheath + rising shock rings
    float helix = smoothstep(0.30, 0.86, sin((u * 4.0 + v * 7.0) * 6.2831853 - uTime * 16.0) * 0.5 + 0.5);
    col = mix(uColA, uColB, clamp(helix * 0.65 + rings * 0.72, 0.0, 1.0));
    col = mix(col, inkCol, smoothstep(0.68, 0.94, fres) * 0.82);
    alpha = (helix * 0.44 + rings * 0.46 + rush * 0.30) * baseFade * topFade * env * 0.76;
  } else {
    // Wide outer celestial bell skirt + grazing cel-ink silhouette contour
    float rim = safePow(fres, 1.55);
    float outerInk = smoothstep(0.66, 0.90, fres + (rush - 0.5) * 0.12);
    col = mix(uColA * 0.95, uColB * 1.08, clamp(baseFlare * 0.62 + rush * 0.45, 0.0, 1.0));
    col = mix(col, inkCol, outerInk * 0.86);
    alpha = (rim * 0.66 + baseFlare * 0.44 * rush + outerInk * 0.32) * baseFade * topFade * env * 0.72;
  }

  alpha = clamp(alpha, 0.0, 0.84);
  if (alpha < 0.012) discard;
  gl_FragColor = vec4(clamp(col, 0.0, max(0.5, uMaxRgb)), alpha);
}
`;

// 1I. Expanding 22m Cel-Ink Astral Supernova Shock-Dome (Hollow Fresnel + Cel-Ink Rim)
const SUPERNOVA_DOME_VERT = `
uniform float uTime;
uniform float uProg;
varying vec3 vNormalV;
varying vec3 vViewPos;
varying vec3 vLocalPos;

void main() {
  vLocalPos = position;
  float ripple = sin(position.y * 16.0 - uTime * 24.0 + uProg * 14.0) * 0.025 * (1.0 - uProg);
  vec3 pos = position + normal * ripple;
  vec4 mv = modelViewMatrix * vec4(pos, 1.0);
  vViewPos = -mv.xyz;
  vNormalV = normalMatrix * normal;
  gl_Position = projectionMatrix * mv;
}
`;

const SUPERNOVA_DOME_FRAG = `
uniform float uTime;
uniform float uProg;
uniform float uMaxRgb;
uniform vec3 uColA;
uniform vec3 uColB;
varying vec3 vNormalV;
varying vec3 vViewPos;
varying vec3 vLocalPos;
${GLSL_COMMON}

void main() {
  vec3 N = normalize(vNormalV + vec3(0.0, 0.0, 0.0001));
  vec3 V = normalize(vViewPos + vec3(0.0, 0.0, 0.0001));
  float ndv = clamp(abs(dot(N, V)), 0.0, 1.0);
  float fresRaw = 1.0 - ndv;
  float fres = safePow(fresRaw, 2.55);

  float ang = atan(vLocalPos.z, vLocalPos.x + 0.00001);
  float lat = clamp(vLocalPos.y, -1.0, 1.0);

  // Astral fracture veins & painted sumi-e brushstroke edge breakup
  float veins = safePow(fbm(vec2(ang * 5.0 + uTime * 2.6, lat * 7.0 - uProg * 5.8)), 1.55);
  float brush = fbm(vec2(ang * 12.0 - uTime * 3.4, lat * 10.0 + uProg * 4.5));
  float groundSkirt = exp(-sq((lat + 0.08) / 0.22)) * (1.0 - smoothstep(0.45, 1.0, uProg));
  float underClip = smoothstep(-0.55, -0.14, lat);

  float celRim = smoothstep(0.24, 0.48, fres + (brush - 0.5) * 0.16);
  float outerInk = smoothstep(0.68, 0.87, fresRaw + (brush - 0.5) * 0.14);

  vec3 inkCol = vec3(0.048, 0.068, 0.22);
  vec3 col = mix(uColA * 1.04, uColB * 1.15, clamp(celRim * 0.68 + veins * 0.40 + groundSkirt * 0.34, 0.0, 1.0));
  col += vec3(0.96, 0.98, 1.0) * safePow(fres, 3.0) * (1.0 - outerInk * 0.80) * 0.36;
  col = mix(col, inkCol, clamp(outerInk * (0.76 + 0.24 * brush), 0.0, 0.90));

  float env = smoothstep(0.0, 0.07, uProg) * (1.0 - smoothstep(0.38, 1.0, uProg));
  float alpha = (0.04 + fres * 0.88 + groundSkirt * 0.48 + outerInk * 0.36) * (0.76 + 0.24 * veins) * underClip * env;
  alpha = clamp(alpha * 0.86, 0.0, 0.86);
  if (alpha < 0.012) discard;

  gl_FragColor = vec4(clamp(col, 0.0, max(0.5, uMaxRgb)), alpha);
}
`;

// 1J. Instanced Counter-Rotating Shockwave Rings (Ground Blast + Tilted Orbital Ring + Sky-Rain Rings)
const SHOCK_RING_VERT = `
attribute vec4 aRingParam; // (prog, mode, seed, maxRgb)
attribute vec3 aRingColA;
attribute vec3 aRingColB;
varying vec2 vUv;
varying vec4 vParam;
varying vec3 vColA;
varying vec3 vColB;

void main() {
  vUv = uv;
  vParam = aRingParam;
  vColA = aRingColA;
  vColB = aRingColB;
  #ifdef USE_INSTANCING
    gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(position, 1.0);
  #else
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  #endif
}
`;

const SHOCK_RING_FRAG = `
uniform float uTime;
varying vec2 vUv;
varying vec4 vParam;
varying vec3 vColA;
varying vec3 vColB;
${GLSL_COMMON}

void main() {
  vec2 p = vUv * 2.0 - 1.0;
  float r = length(p);
  if (r > 1.0) discard;

  float prog = clamp(vParam.x, 0.0, 1.0);
  float mode = vParam.y; // 0 = horizontal ground/sky blast, 1 = orbital rune ring, 2 = sky-rain snap ring
  float seed = vParam.z;
  float maxRgb = max(0.5, vParam.w);

  float ang = atan(p.y, p.x + 0.00001);
  float jag = fbm(vec2(ang * 7.0 + seed, r * 6.0 - prog * 5.5));
  float brush = vnoise(vec2(ang * 22.0 + seed * 2.0, r * 12.0 - uTime * 5.0));

  float ringRad = mix(0.28, 0.90, safePow(prog, 0.56));
  float ringW = mix(0.115, 0.032, prog);
  float rPert = r + (jag - 0.5) * (mode > 0.5 && mode < 1.5 ? 0.035 : 0.095);

  float mainBand = exp(-sq((rPert - ringRad) / max(ringW, 0.01)));
  float innerWave = exp(-sq((rPert - (ringRad - 0.14)) / max(ringW * 0.72, 0.01))) * 0.58;
  float runeNotch = mode > 0.5 && mode < 1.5
    ? smoothstep(0.52, 0.90, sin(ang * 16.0 - uTime * 4.5 + seed)) * exp(-sq((r - (ringRad - 0.07)) / 0.055)) * 0.72
    : 0.0;

  float outerInk = exp(-sq((rPert - (ringRad + ringW * 1.15)) / max(ringW * 0.65, 0.012))) * (0.65 + 0.35 * brush);
  vec3 inkCol = vec3(0.048, 0.068, 0.225);

  vec3 col = mix(vColA, vColB, clamp(mainBand * 0.68 + runeNotch * 0.75 + brush * 0.28, 0.0, 1.0));
  col = mix(col, vec3(0.98, 0.99, 1.0), clamp(mainBand * 0.45 * (1.0 - prog * 0.7), 0.0, 0.65));
  col = mix(col, inkCol, clamp(outerInk * 0.88 * (1.0 - mainBand * 0.55), 0.0, 0.90));

  float env = smoothstep(0.0, 0.08, prog) * (1.0 - smoothstep(0.42, 1.0, prog));
  float shape = max(mainBand + innerWave + runeNotch, outerInk * 0.82);
  float alpha = clamp(shape * env * 0.90, 0.0, 0.90);
  if (alpha < 0.012) discard;

  gl_FragColor = vec4(clamp(col, 0.0, maxRgb), alpha);
}
`;

// 1K. Instanced 3D Forked Celestial Lightning Bolts
const LIGHTNING_VERT = `
attribute vec4 aBoltParam; // (prog, seed, flickFreq, maxRgb)
attribute vec3 aBoltColA;
attribute vec3 aBoltColB;
varying vec2 vUv;
varying vec4 vParam;
varying vec3 vColA;
varying vec3 vColB;

void main() {
  vUv = uv;
  vParam = aBoltParam;
  vColA = aBoltColA;
  vColB = aBoltColB;
  #ifdef USE_INSTANCING
    gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(position, 1.0);
  #else
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  #endif
}
`;

const LIGHTNING_FRAG = `
uniform float uTime;
varying vec2 vUv;
varying vec4 vParam;
varying vec3 vColA;
varying vec3 vColB;
${GLSL_COMMON}

void main() {
  float prog = clamp(vParam.x, 0.0, 1.0);
  float seed = vParam.y;
  float freq = max(8.0, vParam.z);
  float maxRgb = max(0.5, vParam.w);

  float edge = abs(vUv.x - 0.5) * 2.0;
  float v = clamp(vUv.y, 0.0, 1.0);

  float core = exp(-edge * edge * 7.8);
  float inkRim = smoothstep(0.56, 0.92, edge);
  float strobe = 0.62 + 0.38 * sin(uTime * freq + seed * 9.0 + v * 12.0);
  float env = smoothstep(0.0, 0.08, prog) * (1.0 - smoothstep(0.45, 1.0, prog));
  float endFade = smoothstep(0.0, 0.05, v) * (1.0 - smoothstep(0.92, 1.0, v));

  vec3 inkCol = vec3(0.048, 0.068, 0.225);
  vec3 col = mix(vColA, vColB, clamp(core * 0.78 + strobe * 0.22, 0.0, 1.0));
  col = mix(col, vec3(0.98, 0.99, 1.0), clamp(core * 0.58, 0.0, 0.72));
  col = mix(col, inkCol, inkRim * 0.85 * (1.0 - core * 0.7));

  float alpha = clamp((core * 0.92 + (1.0 - edge) * 0.45) * strobe * env * endFade, 0.0, 0.94);
  if (alpha < 0.015) discard;
  gl_FragColor = vec4(clamp(col, 0.0, maxRgb), alpha);
}
`;

// 1L. 120 Instanced Shooting Starlight Shards & Golden-Cyan Embers
const STAR_SHARD_VERT = `
attribute vec4 aShardCol;   // (r, g, b, alpha)
attribute vec2 aShardMeta;  // (twinklePhase, maxRgb)
varying vec4 vCol;
varying vec2 vMeta;
varying vec3 vNormalV;
varying vec3 vViewPos;

void main() {
  vCol = aShardCol;
  vMeta = aShardMeta;
  #ifdef USE_INSTANCING
    vec4 mv = modelViewMatrix * instanceMatrix * vec4(position, 1.0);
    vec3 c0 = instanceMatrix[0].xyz;
    vec3 c1 = instanceMatrix[1].xyz;
    vec3 c2 = instanceMatrix[2].xyz;
    vec3 instNorm = c0 * (normal.x / max(dot(c0, c0), 0.0001))
                  + c1 * (normal.y / max(dot(c1, c1), 0.0001))
                  + c2 * (normal.z / max(dot(c2, c2), 0.0001));
    vNormalV = normalMatrix * instNorm;
  #else
    vec4 mv = modelViewMatrix * vec4(position, 1.0);
    vNormalV = normalMatrix * normal;
  #endif
  vViewPos = -mv.xyz;
  gl_Position = projectionMatrix * mv;
}
`;

const STAR_SHARD_FRAG = `
uniform float uTime;
varying vec4 vCol;
varying vec2 vMeta;
varying vec3 vNormalV;
varying vec3 vViewPos;

void main() {
  float a = clamp(vCol.a, 0.0, 1.0);
  if (a < 0.015) discard;

  vec3 N = normalize(vNormalV + vec3(0.0, 0.0, 0.0001));
  vec3 V = normalize(vViewPos + vec3(0.0, 0.0, 0.0001));
  float ndv = clamp(abs(dot(N, V)), 0.0, 1.0);
  float fres = 1.0 - ndv;

  float twinkle = 0.78 + 0.28 * sin(uTime * 18.0 + vMeta.x);
  vec3 inkCol = vec3(0.052, 0.072, 0.23);
  vec3 col = mix(vCol.rgb * twinkle, vec3(0.98, 0.99, 1.0), clamp(ndv * 0.42, 0.0, 0.55));
  col = mix(col, inkCol, smoothstep(0.68, 0.94, fres) * 0.72);

  gl_FragColor = vec4(clamp(col, 0.0, max(0.5, vMeta.y)), a);
}
`;

// 1M. Staggered Sky-Rain Ground Scorch / Water Flash Crest & Vertical Impact Flare (InstancedMesh x8)
const RAIN_IMPACT_VERT = `
attribute float aPart;     // 0 = ground scorch/crest disc, 1 = vertical flare column
attribute vec4 aImpParam;  // (prog, seed, isWater, maxRgb)
attribute vec3 aImpColA;
attribute vec3 aImpColB;
varying vec2 vUv;
varying float vPart;
varying vec4 vParam;
varying vec3 vColA;
varying vec3 vColB;

void main() {
  vUv = uv;
  vPart = aPart;
  vParam = aImpParam;
  vColA = aImpColA;
  vColB = aImpColB;
  #ifdef USE_INSTANCING
    gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(position, 1.0);
  #else
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  #endif
}
`;

const RAIN_IMPACT_FRAG = `
uniform float uTime;
varying vec2 vUv;
varying float vPart;
varying vec4 vParam;
varying vec3 vColA;
varying vec3 vColB;
${GLSL_COMMON}

void main() {
  float prog = clamp(vParam.x, 0.0, 1.0);
  float seed = vParam.y;
  float isWater = vParam.z;
  float maxRgb = max(0.5, vParam.w);

  vec3 inkCol = vec3(0.05, 0.068, 0.21);

  if (vPart < 0.5) {
    // Ground scorch starburst & glowing fissures (on water: crisp cerulean aqua ring only)
    vec2 p = vUv * 2.0 - 1.0;
    float r = length(p);
    if (r > 1.0) discard;
    float ang = atan(p.y, p.x + 0.00001);
    float n = fbm(vec2(ang * 5.0 + seed, r * 5.0));
    float cracks = safePow(1.0 - abs(sin(ang * 5.0 + n * 3.0 + seed)), 5.0) * (1.0 - smoothstep(0.55, 0.96, r));
    float env = smoothstep(0.0, 0.08, prog) * (1.0 - smoothstep(0.45, 1.0, prog));

    if (isWater > 0.5) {
      float crest = exp(-sq((r - mix(0.22, 0.86, prog)) / 0.10)) * (0.65 + 0.35 * n);
      vec3 col = mix(vColA, vColB, crest * 0.65);
      col = mix(col, inkCol, smoothstep(0.75, 0.95, r) * 0.55);
      float a = clamp(crest * env * 0.72, 0.0, 0.76);
      if (a < 0.012) discard;
      gl_FragColor = vec4(clamp(col, 0.0, maxRgb), a);
      return;
    }

    float scorch = (1.0 - smoothstep(0.32, 0.88, r + (n - 0.5) * 0.28)) * 0.76;
    vec3 col = mix(vec3(0.06, 0.075, 0.16), mix(vColA, vColB, cracks), clamp(cracks * 1.15, 0.0, 1.0));
    float a = clamp(max(scorch, cracks * 0.92) * env, 0.0, 0.88);
    if (a < 0.012) discard;
    gl_FragColor = vec4(clamp(col, 0.0, maxRgb), a);
    return;
  }

  // Vertical snapping sword-impact starburst flare column
  float edge = abs(vUv.x - 0.5) * 2.0;
  float v = clamp(vUv.y, 0.0, 1.0);
  float env = smoothstep(0.0, 0.06, prog) * (1.0 - smoothstep(0.28, 0.82, prog));
  float colW = mix(1.0, 0.25, prog);
  float beam = exp(-sq(edge / max(0.18, 0.42 * colW))) * smoothstep(0.0, 0.08, v) * (1.0 - smoothstep(0.48, 1.0, v));
  float streak = fbm(vec2(vUv.x * 6.0 + seed, v * 8.0 - uTime * 16.0));
  float inkRim = smoothstep(0.52, 0.88, edge);

  vec3 col = mix(vColA, vColB, clamp(streak * 0.55 + (1.0 - v) * 0.55, 0.0, 1.0));
  col = mix(col, inkCol, inkRim * 0.80 * (1.0 - beam * 0.65));

  float a = clamp(beam * (0.65 + 0.45 * streak) * env * 0.86, 0.0, 0.88);
  if (a < 0.012) discard;
  gl_FragColor = vec4(clamp(col, 0.0, maxRgb), a);
}
`;

/* ============================================================================
 * 2. PROCEDURAL 3D ANIME GEOMETRY BUILDERS (CLEAN UNIT NORMALS, ALLOCATED ONCE)
 * ============================================================================ */

function sanitizeNormals(geo) {
  if (!geo.getAttribute('normal')) geo.computeVertexNormals();
  const n = geo.getAttribute('normal');
  if (!n) return geo;
  for (let i = 0; i < n.count; i++) {
    const x = n.getX(i);
    const y = n.getY(i);
    const z = n.getZ(i);
    const len = Math.hypot(x, y, z);
    if (!Number.isFinite(len) || len < 1e-5) {
      n.setXYZ(i, 0, 1, 0);
    } else {
      n.setXYZ(i, x / len, y / len, z / len);
    }
  }
  n.needsUpdate = true;
  return geo;
}

/** Merge multiple BufferGeometries with optional aLayer / aPart / aStrand scalar attributes into 1 DC. */
function mergeTaggedGeos(THREE, geos, tagAttrName = null) {
  let totalVerts = 0;
  let totalIdx = 0;
  for (let g = 0; g < geos.length; g++) {
    const p = geos[g].getAttribute('position');
    totalVerts += p.count;
    const idx = geos[g].getIndex();
    totalIdx += idx ? idx.count : p.count;
  }

  const pos = new Float32Array(totalVerts * 3);
  const uvs = new Float32Array(totalVerts * 2);
  const tags = tagAttrName ? new Float32Array(totalVerts) : null;
  const outIdx = new Uint32Array(totalIdx);

  let vOff = 0;
  let iOff = 0;
  for (let g = 0; g < geos.length; g++) {
    const geo = geos[g];
    const pAttr = geo.getAttribute('position');
    const uAttr = geo.getAttribute('uv');
    const tAttr = tagAttrName ? geo.getAttribute(tagAttrName) : null;
    const cnt = pAttr.count;

    for (let i = 0; i < cnt; i++) {
      const k = vOff + i;
      pos[k * 3]     = pAttr.getX(i);
      pos[k * 3 + 1] = pAttr.getY(i);
      pos[k * 3 + 2] = pAttr.getZ(i);
      if (uAttr) {
        uvs[k * 2]     = uAttr.getX(i);
        uvs[k * 2 + 1] = uAttr.getY(i);
      }
      if (tags && tAttr) tags[k] = tAttr.getX(i);
    }

    const idx = geo.getIndex();
    if (idx) {
      for (let i = 0; i < idx.count; i++) outIdx[iOff++] = idx.getX(i) + vOff;
    } else {
      for (let i = 0; i < cnt; i++) outIdx[iOff++] = vOff + i;
    }
    vOff += cnt;
    geo.dispose();
  }

  const merged = new THREE.BufferGeometry();
  merged.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  merged.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  if (tags) merged.setAttribute(tagAttrName, new THREE.BufferAttribute(tags, 1));
  merged.setIndex(new THREE.BufferAttribute(outIdx, 1));
  merged.computeVertexNormals();
  return sanitizeNormals(merged);
}

function tagGeo(THREE, geo, attrName, val) {
  const cnt = geo.getAttribute('position').count;
  const arr = new Float32Array(cnt);
  arr.fill(val);
  geo.setAttribute(attrName, new THREE.BufferAttribute(arr, 1));
  return geo;
}

/** Colossal 24m Celestial Astrolabe Star-Gate (Disc + 3D Armillary Hoop + Astral Vortex Funnel in 1 DC!). */
function buildStarGateGeo(THREE) {
  const parts = [];

  // Layer 0: Slightly cupped 24m horizontal astrolabe disc (radius 12m, subtle upward dish for dramatic low-angle read)
  const disc = new THREE.PlaneGeometry(24.0, 24.0, 12, 12);
  disc.rotateX(Math.PI * 0.5);
  const dp = disc.getAttribute('position');
  for (let i = 0; i < dp.count; i++) {
    const x = dp.getX(i), z = dp.getZ(i);
    const r = Math.min(1.0, Math.hypot(x, z) / 12.0);
    dp.setY(i, r * r * 0.95);
  }
  dp.needsUpdate = true;
  parts.push(tagGeo(THREE, disc, 'aLayer', 0.0));

  // Layer 1: Raised 3D celestial armillary rune hoop (r = 10.7m, height = 1.15m, tilted 8 deg)
  const hoop = new THREE.CylinderGeometry(10.7, 10.95, 1.15, 48, 1, true);
  hoop.rotateZ(0.14);
  hoop.translate(0, 0.55, 0);
  parts.push(tagGeo(THREE, hoop, 'aLayer', 1.0));

  // 12 sculpted floating 3D celestial star-pylon diamonds crowning the astrolabe rim (0 extra DC!)
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * TAU;
    const pylon = new THREE.OctahedronGeometry(i % 3 === 0 ? 0.82 : 0.52, 0);
    pylon.scale(0.68, 1.95, 0.68);
    pylon.rotateY(a);
    pylon.translate(Math.cos(a) * 11.45, 0.65 + (i % 2) * 0.45, Math.sin(a) * 11.45);
    parts.push(tagGeo(THREE, pylon, 'aLayer', 1.0));
  }

  // Layer 2: Inner astral rift vortex funnel descending -4.2m below gate center
  const funnel = new THREE.CylinderGeometry(5.6, 1.65, 4.2, 32, 6, true);
  funnel.translate(0, -1.85, 0);
  // Flip uv.y so 0 = top at gate, 1 = lower mouth
  const fuv = funnel.getAttribute('uv');
  for (let i = 0; i < fuv.count; i++) fuv.setY(i, 1.0 - fuv.getY(i));
  fuv.needsUpdate = true;
  parts.push(tagGeo(THREE, funnel, 'aLayer', 2.0));

  return mergeTaggedGeos(THREE, parts, 'aLayer');
}

/** Converging Vertical Golden-Cyan Celestial Light Shafts (8 cathedral blades + inner ray cone in 1 DC). */
function buildLightShaftsGeo(THREE) {
  const parts = [];
  const blades = 8;
  const h = 26.0;

  for (let b = 0; b < blades; b++) {
    const ang = (b / blades) * TAU;
    const ca = Math.cos(ang), sa = Math.sin(ang);
    const tx = -sa, tz = ca;
    const rTop = 8.8 + (b % 2) * 1.4;
    const rBot = 2.8 + (b % 2) * 0.7;
    const wTop = 2.35;
    const wBot = 1.05;

    const pos = new Float32Array([
      ca * rBot - tx * wBot, -h, sa * rBot - tz * wBot,
      ca * rBot + tx * wBot, -h, sa * rBot + tz * wBot,
      ca * rTop - tx * wTop,  0, sa * rTop - tz * wTop,
      ca * rTop + tx * wTop,  0, sa * rTop + tz * wTop
    ]);
    const uvs = new Float32Array([0, 0, 1, 0, 0, 1, 1, 1]);
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    g.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
    g.setIndex([0, 1, 2, 1, 3, 2]);
    parts.push(g);
  }

  // Inner translucent converging sky-shaft funnel
  const core = new THREE.CylinderGeometry(4.6, 1.75, h, 24, 1, true);
  core.translate(0, -h * 0.5, 0);
  parts.push(core);

  return mergeTaggedGeos(THREE, parts);
}

/** 3-Strand Ascending Golden-Cyan Starlight Ribbons Spiraling Around Kaito (1 DC, wide r >= 2.65m clearing close-up camera!). */
function buildHeroAscendGeo(THREE) {
  const parts = [];
  const segs = 36;
  for (let s = 0; s < 3; s++) {
    const pos = new Float32Array((segs + 1) * 2 * 3);
    const uvs = new Float32Array((segs + 1) * 2 * 2);
    const idx = [];
    const baseAng = (s / 3) * TAU;
    const turns = 1.55;

    for (let i = 0; i <= segs; i++) {
      const u = i / segs;
      const ang = baseAng + u * turns * TAU;
      const r = 2.68 + u * 0.85 + Math.sin(u * Math.PI) * 0.24;
      const yMid = -1.40 + u * 3.10;
      const halfH = 0.05 + 0.13 * Math.sin(u * Math.PI);
      const cx = Math.cos(ang) * r;
      const cz = Math.sin(ang) * r;
      const k0 = i * 2, k1 = k0 + 1;
      pos[k0 * 3]     = cx * 0.97;
      pos[k0 * 3 + 1] = yMid - halfH;
      pos[k0 * 3 + 2] = cz * 0.97;
      pos[k1 * 3]     = cx * 1.04;
      pos[k1 * 3 + 1] = yMid + halfH;
      pos[k1 * 3 + 2] = cz * 1.04;
      uvs[k0 * 2] = u; uvs[k0 * 2 + 1] = 0;
      uvs[k1 * 2] = u; uvs[k1 * 2 + 1] = 1;
    }
    for (let i = 0; i < segs; i++) {
      const a = i * 2, b = a + 1, c = a + 2, d = a + 3;
      idx.push(a, c, b, b, c, d);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    g.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
    g.setIndex(idx);
    parts.push(tagGeo(THREE, g, 'aStrand', s));
  }
  return mergeTaggedGeos(THREE, parts, 'aStrand');
}

/** Sculpted 3D 16m Golden-Azure Astral Greatsword-Meteor (Beveled Diamond Blade + Winged Cross-Guard + Halo + Pommel in 1 DC). */
function buildColossalSwordGeo(THREE) {
  const parts = [];

  // Part 0: Sculpted 4-facet beveled diamond claymore blade (tip at y=0, ricasso at y=11.8m)
  // Stations: [y, halfWidthX, halfThickZ] (non-zero tiny epsilon at tip prevents zero-area normals!)
  const bladeStations = [
    [0.00, 0.025, 0.020],
    [0.90, 0.62,  0.17],
    [2.60, 1.18,  0.34],
    [5.20, 1.02,  0.32],
    [7.80, 0.88,  0.30],
    [10.20, 1.00, 0.33],
    [11.75, 1.16, 0.36]
  ];
  const rings = bladeStations.length;
  const bPos = new Float32Array(rings * 4 * 3);
  const bUvs = new Float32Array(rings * 4 * 2);
  const bIdx = [];
  for (let i = 0; i < rings; i++) {
    const [y, wx, wz] = bladeStations[i];
    const v = y / 11.75;
    const pts = [
      [ wx, y,  0.0],
      [ 0.0, y,  wz],
      [-wx, y,  0.0],
      [ 0.0, y, -wz]
    ];
    for (let c = 0; c < 4; c++) {
      const k = i * 4 + c;
      bPos[k * 3]     = pts[c][0];
      bPos[k * 3 + 1] = pts[c][1];
      bPos[k * 3 + 2] = pts[c][2];
      bUvs[k * 2]     = c * 0.25;
      bUvs[k * 2 + 1] = v;
    }
  }
  for (let i = 0; i < rings - 1; i++) {
    for (let c = 0; c < 4; c++) {
      const nc = (c + 1) % 4;
      const a = i * 4 + c;
      const b = i * 4 + nc;
      const d = (i + 1) * 4 + c;
      const e = (i + 1) * 4 + nc;
      bIdx.push(a, d, b, b, d, e);
    }
  }
  const bladeGeo = new THREE.BufferGeometry();
  bladeGeo.setAttribute('position', new THREE.BufferAttribute(bPos, 3));
  bladeGeo.setAttribute('uv', new THREE.BufferAttribute(bUvs, 2));
  bladeGeo.setIndex(bIdx);
  parts.push(tagGeo(THREE, bladeGeo, 'aPart', 0.0));

  // Part 1: Ornate Sweeping Angelic Wing Cross-Guard (wingspan 5.2m) + Central Octagonal Boss
  const boss = new THREE.OctahedronGeometry(0.86, 1);
  boss.scale(1.15, 0.88, 0.72);
  boss.translate(0, 11.95, 0);
  parts.push(tagGeo(THREE, boss, 'aPart', 1.0));

  for (let side = -1; side <= 1; side += 2) {
    // Upper primary swept wing
    const w1 = new THREE.ConeGeometry(0.54, 2.75, 4);
    w1.scale(1.0, 1.0, 0.42);
    w1.rotateZ(side * -1.16);
    w1.translate(side * 1.55, 12.42, 0);
    parts.push(tagGeo(THREE, w1, 'aPart', 1.0));

    // Secondary lower pinion feather guard
    const w2 = new THREE.ConeGeometry(0.36, 1.85, 4);
    w2.scale(1.0, 1.0, 0.40);
    w2.rotateZ(side * -1.68);
    w2.translate(side * 1.25, 11.45, 0);
    parts.push(tagGeo(THREE, w2, 'aPart', 1.0));
  }

  // Part 2: Hexagonal Grip + Faceted Star-Crystal Pommel + Floating Golden Celestial Halo Ring
  const grip = new THREE.CylinderGeometry(0.24, 0.30, 2.75, 6);
  grip.translate(0, 13.70, 0);
  parts.push(tagGeo(THREE, grip, 'aPart', 2.0));

  const pommel = new THREE.OctahedronGeometry(0.56, 0);
  pommel.scale(0.88, 1.25, 0.88);
  pommel.translate(0, 15.48, 0);
  parts.push(tagGeo(THREE, pommel, 'aPart', 2.0));

  const halo = new THREE.TorusGeometry(1.75, 0.11, 6, 28);
  halo.translate(0, 12.15, 0);
  parts.push(tagGeo(THREE, halo, 'aPart', 2.0));

  return mergeTaggedGeos(THREE, parts, 'aPart');
}

/** Fiery Helical Comet Trail & Atmospheric Mach Shock-Cone Wrapping the Colossal Sword (1 DC). */
function buildCometAuraGeo(THREE) {
  const parts = [];

  // Layer 0: Parabolic open Mach re-entry shock cone (tip near y = -0.25 -> flaring to r = 3.2m at y = 9.0m)
  const coneSegsY = 10;
  const coneSegsR = 24;
  const cPos = new Float32Array((coneSegsY + 1) * (coneSegsR + 1) * 3);
  const cUvs = new Float32Array((coneSegsY + 1) * (coneSegsR + 1) * 2);
  const cIdx = [];
  for (let iy = 0; iy <= coneSegsY; iy++) {
    const v = iy / coneSegsY;
    const y = -0.25 + v * 9.5;
    const r = 0.24 + Math.pow(v, 0.62) * 3.15;
    for (let ir = 0; ir <= coneSegsR; ir++) {
      const u = ir / coneSegsR;
      const a = u * TAU;
      const k = iy * (coneSegsR + 1) + ir;
      cPos[k * 3]     = Math.cos(a) * r;
      cPos[k * 3 + 1] = y;
      cPos[k * 3 + 2] = Math.sin(a) * r;
      cUvs[k * 2]     = u;
      cUvs[k * 2 + 1] = v;
    }
  }
  for (let iy = 0; iy < coneSegsY; iy++) {
    for (let ir = 0; ir < coneSegsR; ir++) {
      const a = iy * (coneSegsR + 1) + ir;
      const b = a + 1;
      const c = a + (coneSegsR + 1);
      const d = c + 1;
      cIdx.push(a, c, b, b, c, d);
    }
  }
  const coneGeo = new THREE.BufferGeometry();
  coneGeo.setAttribute('position', new THREE.BufferAttribute(cPos, 3));
  coneGeo.setAttribute('uv', new THREE.BufferAttribute(cUvs, 2));
  coneGeo.setIndex(cIdx);
  parts.push(tagGeo(THREE, coneGeo, 'aLayer', 0.0));

  // Layer 1: Twin intertwined blazing helical comet flame ribbons trailing behind the blade
  const segs = 36;
  for (let s = 0; s < 2; s++) {
    const pos = new Float32Array((segs + 1) * 2 * 3);
    const uvs = new Float32Array((segs + 1) * 2 * 2);
    const idx = [];
    const ph = s * Math.PI;
    for (let i = 0; i <= segs; i++) {
      const u = i / segs;
      const ang = ph + u * 2.4 * TAU;
      const r = 0.85 + Math.pow(u, 0.72) * 2.65;
      const y = 0.4 + u * 18.5;
      const halfW = 0.32 + 0.65 * Math.sin(u * Math.PI);
      const cx = Math.cos(ang) * r;
      const cz = Math.sin(ang) * r;
      const k0 = i * 2, k1 = k0 + 1;
      pos[k0 * 3]     = cx * 0.88;
      pos[k0 * 3 + 1] = y - halfW;
      pos[k0 * 3 + 2] = cz * 0.88;
      pos[k1 * 3]     = cx * 1.12;
      pos[k1 * 3 + 1] = y + halfW;
      pos[k1 * 3 + 2] = cz * 1.12;
      uvs[k0 * 2] = u; uvs[k0 * 2 + 1] = 0;
      uvs[k1 * 2] = u; uvs[k1 * 2 + 1] = 1;
    }
    for (let i = 0; i < segs; i++) {
      const a = i * 2, b = a + 1, c = a + 2, d = a + 3;
      idx.push(a, c, b, b, c, d);
    }
    const rGeo = new THREE.BufferGeometry();
    rGeo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    rGeo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
    rGeo.setIndex(idx);
    parts.push(tagGeo(THREE, rGeo, 'aLayer', 1.0));
  }

  return mergeTaggedGeos(THREE, parts, 'aLayer');
}

/** Unit-Length Sculpted 3D Celestial Star-Lance / Sky-Rain Sword + Crossed Comet Wake Fins (tip y=0 -> pommel y=1.0). */
function buildSkyLanceGeo(THREE) {
  const parts = [];

  // Part 0: Beveled 3D sword-lance blade + crescent guard + pommel
  const st = [
    [0.00, 0.006, 0.005],
    [0.18, 0.075, 0.028],
    [0.48, 0.062, 0.025],
    [0.72, 0.072, 0.028]
  ];
  const rN = st.length;
  const bPos = new Float32Array(rN * 4 * 3);
  const bUvs = new Float32Array(rN * 4 * 2);
  const bIdx = [];
  for (let i = 0; i < rN; i++) {
    const [y, wx, wz] = st[i];
    const pts = [[wx, y, 0], [0, y, wz], [-wx, y, 0], [0, y, -wz]];
    for (let c = 0; c < 4; c++) {
      const k = i * 4 + c;
      bPos[k * 3] = pts[c][0]; bPos[k * 3 + 1] = pts[c][1]; bPos[k * 3 + 2] = pts[c][2];
      bUvs[k * 2] = c * 0.25;  bUvs[k * 2 + 1] = y;
    }
  }
  for (let i = 0; i < rN - 1; i++) {
    for (let c = 0; c < 4; c++) {
      const nc = (c + 1) % 4;
      const a = i * 4 + c, b = i * 4 + nc, d = (i + 1) * 4 + c, e = (i + 1) * 4 + nc;
      bIdx.push(a, d, b, b, d, e);
    }
  }
  const blade = new THREE.BufferGeometry();
  blade.setAttribute('position', new THREE.BufferAttribute(bPos, 3));
  blade.setAttribute('uv', new THREE.BufferAttribute(bUvs, 2));
  blade.setIndex(bIdx);
  parts.push(tagGeo(THREE, blade, 'aPart', 0.0));

  const guard = new THREE.OctahedronGeometry(0.11, 0);
  guard.scale(2.35, 0.42, 0.55);
  guard.translate(0, 0.74, 0);
  parts.push(tagGeo(THREE, guard, 'aPart', 0.0));

  const hilt = new THREE.CylinderGeometry(0.020, 0.024, 0.24, 6);
  hilt.translate(0, 0.87, 0);
  parts.push(tagGeo(THREE, hilt, 'aPart', 0.0));

  // Part 1: Crossed 3D trailing comet-beam wake fins extending behind the sword (y = 0.14 -> 1.55)
  for (let p = 0; p < 2; p++) {
    const fPos = new Float32Array(
      p === 0
        ? [-0.16, 0.14, 0,  0.16, 0.14, 0,  -0.08, 1.58, 0,  0.08, 1.58, 0]
        : [0, 0.14, -0.16,  0, 0.14, 0.16,  0, 1.58, -0.08,  0, 1.58, 0.08]
    );
    const fUvs = new Float32Array([0, 0, 0, 1, 1, 0, 1, 1]);
    const fg = new THREE.BufferGeometry();
    fg.setAttribute('position', new THREE.BufferAttribute(fPos, 3));
    fg.setAttribute('uv', new THREE.BufferAttribute(fUvs, 2));
    fg.setIndex([0, 1, 2, 1, 3, 2]);
    parts.push(tagGeo(THREE, fg, 'aPart', 1.0));
  }

  return mergeTaggedGeos(THREE, parts, 'aPart');
}

/** Towering 48m Celestial Sky-Pillar Beam (3 concentric layers merged into 1 DC). */
function buildSkyPillarGeo(THREE) {
  const parts = [];
  const H = 48.0;

  // Layer 0: Dense inner astral beam core (r = 2.3m -> 1.85m)
  const inner = new THREE.CylinderGeometry(1.85, 2.45, H, 24, 6, true);
  inner.translate(0, H * 0.5, 0);
  parts.push(tagGeo(THREE, inner, 'aLayer', 0.0));

  // Layer 1: Swirling helical plasma mantle (r = 4.5m -> 3.6m)
  const mid = new THREE.CylinderGeometry(3.6, 4.7, H, 28, 8, true);
  mid.translate(0, H * 0.5, 0);
  parts.push(tagGeo(THREE, mid, 'aLayer', 1.0));

  // Layer 2: Wide flaring celestial bell skirt & sky curtain (base r = 8.0m tapering smoothly up to 4.4m)
  const outer = new THREE.CylinderGeometry(4.4, 8.0, H, 32, 10, true);
  const op = outer.getAttribute('position');
  for (let i = 0; i < op.count; i++) {
    const y = op.getY(i) + H * 0.5;
    const t = clamp(y / H, 0, 1);
    const flare = 1.0 + Math.exp(-t * 9.5) * 0.42;
    op.setX(i, op.getX(i) * flare);
    op.setZ(i, op.getZ(i) * flare);
    op.setY(i, y);
  }
  op.needsUpdate = true;
  parts.push(tagGeo(THREE, outer, 'aLayer', 2.0));

  return mergeTaggedGeos(THREE, parts, 'aLayer');
}

/** Sculpted 3D Cross-Ribbon Jagged Forked Lightning Bolt Geometry (unit length along +Y). */
function buildSkyLightningGeo(THREE) {
  const parts = [];

  function makeRibbon(pts, w0, w1, planeIdx) {
    const n = pts.length;
    const pos = new Float32Array(n * 2 * 3);
    const uvs = new Float32Array(n * 2 * 2);
    const idx = [];
    for (let i = 0; i < n; i++) {
      const u = i / (n - 1);
      const hw = lerp(w0, w1, u);
      const px = pts[i][0], py = pts[i][1], pz = pts[i][2];
      const wx = planeIdx === 0 ? hw : 0;
      const wz = planeIdx === 0 ? 0 : hw;
      const k0 = i * 2, k1 = k0 + 1;
      pos[k0 * 3] = px - wx; pos[k0 * 3 + 1] = py; pos[k0 * 3 + 2] = pz - wz;
      pos[k1 * 3] = px + wx; pos[k1 * 3 + 1] = py; pos[k1 * 3 + 2] = pz + wz;
      uvs[k0 * 2] = 0; uvs[k0 * 2 + 1] = u;
      uvs[k1 * 2] = 1; uvs[k1 * 2 + 1] = u;
    }
    for (let i = 0; i < n - 1; i++) {
      const a = i * 2, b = a + 1, c = a + 2, d = a + 3;
      idx.push(a, c, b, b, c, d);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    g.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
    g.setIndex(idx);
    return g;
  }

  const trunk = [
    [ 0.000, 0.00,  0.000],
    [ 0.058, 0.11, -0.028],
    [-0.072, 0.23,  0.044],
    [ 0.086, 0.35,  0.018],
    [-0.048, 0.47, -0.064],
    [ 0.076, 0.59,  0.038],
    [-0.074, 0.71,  0.042],
    [ 0.052, 0.82, -0.035],
    [-0.034, 0.92,  0.022],
    [ 0.000, 1.00,  0.000]
  ];
  parts.push(makeRibbon(trunk, 0.072, 0.026, 0));
  parts.push(makeRibbon(trunk, 0.072, 0.026, 1));

  const forkA = [
    [-0.048, 0.47, -0.064],
    [ 0.082, 0.57, -0.105],
    [ 0.168, 0.68, -0.042],
    [ 0.252, 0.80, -0.088]
  ];
  parts.push(makeRibbon(forkA, 0.040, 0.012, 0));
  parts.push(makeRibbon(forkA, 0.040, 0.012, 1));

  const forkB = [
    [ 0.076, 0.59,  0.038],
    [-0.062, 0.70,  0.118],
    [-0.145, 0.82,  0.088],
    [-0.220, 0.91,  0.140]
  ];
  parts.push(makeRibbon(forkB, 0.034, 0.010, 0));
  parts.push(makeRibbon(forkB, 0.034, 0.010, 1));

  return mergeTaggedGeos(THREE, parts);
}

/** Sculpted 3D Elongated Shooting Starlight Shard / Celestial Crystal Prism (unit length along +Y). */
function buildStarShardGeo(THREE) {
  const geo = new THREE.OctahedronGeometry(0.18, 0);
  geo.scale(0.62, 2.35, 0.62);
  geo.computeVertexNormals();
  return sanitizeNormals(geo);
}

/** Sky-Rain Staggered Impact Marker (Ground Scorch/Water Crest Disc + Crossed Vertical Flare Pillar in 1 DC). */
function buildRainImpactGeo(THREE) {
  const parts = [];

  // Part 0: Ground scorch / water crest disc (radius 2.6m)
  const disc = new THREE.PlaneGeometry(5.2, 5.2, 1, 1);
  disc.rotateX(-Math.PI * 0.5);
  disc.translate(0, 0.07, 0);
  parts.push(tagGeo(THREE, disc, 'aPart', 0.0));

  // Part 1: Crossed 3D vertical starburst impact flare (height 6.5m)
  for (let p = 0; p < 2; p++) {
    const col = new THREE.PlaneGeometry(2.1, 6.5, 1, 1);
    if (p === 1) col.rotateY(Math.PI * 0.5);
    col.translate(0, 3.25, 0);
    parts.push(tagGeo(THREE, col, 'aPart', 1.0));
  }

  return mergeTaggedGeos(THREE, parts, 'aPart');
}

/* ============================================================================
 * 3. MAIN FACTORY: createSkyBurst(ctx)
 * ============================================================================ */

export function createSkyBurst(ctx = {}) {
  const {
    THREE,
    scene,
    camera,
    hero,
    P,
    S,
    groundY,
    WATER_Y: rawWaterY,
    burst,
    addShake,
    addHitStop,
    earthShatter,
    waterBurst,
    skillFX
  } = ctx || {};

  const WATER_Y = safeNum(rawWaterY, DEFAULT_WATER_Y);

  // Headless / missing THREE or scene safe no-op fallback
  if (!THREE || !scene) {
    return {
      triggerSkyUlt() {},
      triggerSkyRain() {},
      triggerBladeGlint() {},
      update() {},
      dispose() {},
      getActiveStats() {
        return {
          activeDrawCalls: 0,
          skyUltActive: false,
          meteorsActive: 0,
          rainActive: 0,
          glintActive: false
        };
      },
      SKY_ULT_DURATION,
      SKY_ULT_HIT_TIME
    };
  }

  let disposed = false;
  let simTime = 0;
  const rng = makeRng(20261215);

  const root = new THREE.Group();
  root.name = 'SkyBurstFXRoot';
  scene.add(root);

  const disposableGeos = [];
  const disposableMats = [];
  const pooledMeshes = [];

  const trackGeo = (g) => { disposableGeos.push(g); return g; };
  const trackMat = (m) => { disposableMats.push(m); return m; };
  const trackMesh = (m) => {
    m.visible = false;
    m.frustumCulled = false;
    pooledMeshes.push(m);
    root.add(m);
    return m;
  };

  function getQuality() {
    const p = S && Number.isFinite(S.preset) ? S.preset : 2;
    return p <= 0 ? 0 : p === 1 ? 1 : 2;
  }

  function safeGroundY(x, z, fallback = 0) {
    if (typeof groundY === 'function') {
      const y = groundY(x, z);
      if (Number.isFinite(y)) return y;
    }
    return safeNum(fallback, 0);
  }

  // Pre-allocated scratch math & reusable option structs (100% ZERO per-frame GC!)
  const _v0 = new THREE.Vector3();
  const _v1 = new THREE.Vector3();
  const _v2 = new THREE.Vector3();
  const _vDir = new THREE.Vector3();
  const _vUp = new THREE.Vector3(0, 1, 0);
  const _q0 = new THREE.Quaternion();
  const _q1 = new THREE.Quaternion();
  const _e0 = new THREE.Euler(0, 0, 0, 'YXZ');
  const _s0 = new THREE.Vector3();
  const _m0 = new THREE.Matrix4();
  const _c0 = new THREE.Color();

  const _wiScratch = { inWater: false, isDeepWater: false, isShore: false, isDryLand: true, waterFrac: 0, waterY: WATER_Y };
  const _shatterOpts = { radius: 13.5, depth: 2.35, intensity: 1.45, mode: 'radial', dirYaw: 0, energyHex: 0x38e8ff, coreHex: 0xffd95a, duration: 7.5 };
  const _hydroOpts = { radius: 14.0, height: 16.0, intensity: 1.45, energyHex: 0x38dcff };
  const _rainHydroOpts = { radius: 4.5, height: 5.5, intensity: 0.92, energyHex: 0x38dcff };

  function querySurfaceWater(x, z, radius, out) {
    let inWater = false;
    let onShore = false;
    let waterFrac = 0;
    let waterY = WATER_Y;

    if (waterBurst && typeof waterBurst.isWaterImpact === 'function') {
      const wi = waterBurst.isWaterImpact(x, z, radius);
      if (wi && typeof wi === 'object') {
        inWater = !!wi.inWater;
        onShore = !!wi.onShore;
        waterFrac = Number.isFinite(wi.waterFrac) ? clamp(wi.waterFrac, 0, 1) : 0;
        if (Number.isFinite(wi.waterY)) waterY = wi.waterY;
      }
    } else if (typeof groundY === 'function') {
      const gy = safeGroundY(x, z, 0);
      if (gy <= waterY - 0.45) {
        inWater = true;
        waterFrac = 1.0;
      } else if (gy <= waterY + 0.38) {
        onShore = true;
        waterFrac = 0.45;
      }
    }

    const isDeepWater = waterFrac >= 0.75 || (inWater && !onShore && waterFrac >= 0.6);
    const isShore = !isDeepWater && (onShore || waterFrac >= 0.15);
    out.inWater = inWater || isDeepWater;
    out.isDeepWater = isDeepWater;
    out.isShore = isShore;
    out.isDryLand = !isDeepWater && !isShore;
    out.waterFrac = waterFrac;
    out.waterY = waterY;
    return out;
  }

  function setDynamicUsage(attr) {
    if (attr && typeof attr.setUsage === 'function' && THREE.DynamicDrawUsage != null) {
      attr.setUsage(THREE.DynamicDrawUsage);
    }
    return attr;
  }

  /* ==========================================================================
   * 4. ALLOCATE ALL 13 POOLED MESHES / INSTANCEDMESHES (0 DC IDLE, <= 13 PEAK)
   * ========================================================================== */

  // --- DC 1: Anime Front-Face Sword-Draw Cross-Star Glint ---
  const bladeGlintGeo = trackGeo(sanitizeNormals(new THREE.PlaneGeometry(1.0, 1.0, 1, 1)));
  const bladeGlintMat = trackMat(new THREE.ShaderMaterial({
    vertexShader: SIMPLE_VERT,
    fragmentShader: BLADE_GLINT_FRAG,
    uniforms: {
      uProg: { value: 0 },
      uTime: { value: 0 },
      uMode: { value: 0 },
      uMaxRgb: { value: 1.12 }
    },
    transparent: true,
    depthWrite: false,
    depthTest: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide
  }));
  const bladeGlintMesh = trackMesh(new THREE.Mesh(bladeGlintGeo, bladeGlintMat));
  bladeGlintMesh.renderOrder = 46;

  // --- DC 2: Colossal 24m Celestial Astrolabe Star-Gate ---
  const starGateGeo = trackGeo(buildStarGateGeo(THREE));
  const starGateMat = trackMat(new THREE.ShaderMaterial({
    vertexShader: STAR_GATE_VERT,
    fragmentShader: STAR_GATE_FRAG,
    uniforms: {
      uTime: { value: 0 },
      uProg: { value: 0 },
      uOpen: { value: 0 },
      uPulse: { value: 0 },
      uMaxRgb: { value: 1.24 }
    },
    transparent: true,
    depthWrite: false,
    blending: THREE.NormalBlending,
    side: THREE.DoubleSide
  }));
  const starGateMesh = trackMesh(new THREE.Mesh(starGateGeo, starGateMat));
  starGateMesh.renderOrder = 24;

  // --- DC 3: Converging Vertical Golden-Cyan Celestial Light Shafts ---
  const lightShaftsGeo = trackGeo(buildLightShaftsGeo(THREE));
  const lightShaftsMat = trackMat(new THREE.ShaderMaterial({
    vertexShader: SIMPLE_VERT,
    fragmentShader: LIGHT_SHAFT_FRAG,
    uniforms: {
      uTime: { value: 0 },
      uProg: { value: 0 },
      uMaxRgb: { value: 1.15 }
    },
    transparent: true,
    depthWrite: false,
    blending: THREE.NormalBlending,
    side: THREE.DoubleSide
  }));
  const lightShaftsMesh = trackMesh(new THREE.Mesh(lightShaftsGeo, lightShaftsMat));
  lightShaftsMesh.renderOrder = 23;

  // --- DC 4: Ascending Golden-Cyan Starlight Ribbons Around Kaito ---
  const heroAscendGeo = trackGeo(buildHeroAscendGeo(THREE));
  const heroAscendMat = trackMat(new THREE.ShaderMaterial({
    vertexShader: HERO_ASCEND_VERT,
    fragmentShader: HERO_ASCEND_FRAG,
    uniforms: {
      uTime: { value: 0 },
      uProg: { value: 0 },
      uMaxRgb: { value: 1.18 }
    },
    transparent: true,
    depthWrite: false,
    blending: THREE.NormalBlending,
    side: THREE.DoubleSide
  }));
  const heroAscendMesh = trackMesh(new THREE.Mesh(heroAscendGeo, heroAscendMat));
  heroAscendMesh.renderOrder = 29;

  // --- DC 5: Colossal 16m Sculpted 3D Golden-Azure Astral Greatsword-Meteor ---
  const colossalSwordGeo = trackGeo(buildColossalSwordGeo(THREE));
  const colossalSwordMat = trackMat(new THREE.ShaderMaterial({
    vertexShader: COLOSSAL_SWORD_VERT,
    fragmentShader: COLOSSAL_SWORD_FRAG,
    uniforms: {
      uTime: { value: 0 },
      uDissolve: { value: 0 },
      uHeat: { value: 1.0 },
      uMaxRgb: { value: 1.24 }
    },
    transparent: true,
    depthWrite: true,
    blending: THREE.NormalBlending,
    side: THREE.DoubleSide
  }));
  const colossalSwordMesh = trackMesh(new THREE.Mesh(colossalSwordGeo, colossalSwordMat));
  colossalSwordMesh.renderOrder = 27;

  // --- DC 6: Fiery Helical Comet Trail & Re-Entry Mach Cone ---
  const cometAuraGeo = trackGeo(buildCometAuraGeo(THREE));
  const cometAuraMat = trackMat(new THREE.ShaderMaterial({
    vertexShader: COMET_AURA_VERT,
    fragmentShader: COMET_AURA_FRAG,
    uniforms: {
      uTime: { value: 0 },
      uProg: { value: 0 },
      uMaxRgb: { value: 1.22 }
    },
    transparent: true,
    depthWrite: false,
    blending: THREE.NormalBlending,
    side: THREE.DoubleSide
  }));
  const cometAuraMesh = trackMesh(new THREE.Mesh(cometAuraGeo, cometAuraMat));
  cometAuraMesh.renderOrder = 28;

  // --- DC 7: Instanced Orbital Star-Lances (6) + Aerial Sky-Rain Sword-Beams (5) = 11 max ---
  const lanceGeo = trackGeo(buildSkyLanceGeo(THREE));
  const lanceParamBuf = new Float32Array(LANCE_POOL_MAX * 4);
  const lanceColABuf = new Float32Array(LANCE_POOL_MAX * 3);
  const lanceColBBuf = new Float32Array(LANCE_POOL_MAX * 3);
  const lanceParamAttr = setDynamicUsage(new THREE.InstancedBufferAttribute(lanceParamBuf, 4));
  const lanceColAAttr = setDynamicUsage(new THREE.InstancedBufferAttribute(lanceColABuf, 3));
  const lanceColBAttr = setDynamicUsage(new THREE.InstancedBufferAttribute(lanceColBBuf, 3));
  lanceGeo.setAttribute('aLanceParam', lanceParamAttr);
  lanceGeo.setAttribute('aLanceColA', lanceColAAttr);
  lanceGeo.setAttribute('aLanceColB', lanceColBAttr);

  const lanceMat = trackMat(new THREE.ShaderMaterial({
    vertexShader: ORBITAL_LANCE_VERT,
    fragmentShader: ORBITAL_LANCE_FRAG,
    uniforms: { uTime: { value: 0 } },
    transparent: true,
    depthWrite: false,
    blending: THREE.NormalBlending,
    side: THREE.DoubleSide
  }));
  const orbitalLanceInst = trackMesh(new THREE.InstancedMesh(lanceGeo, lanceMat, LANCE_POOL_MAX));
  orbitalLanceInst.count = 0;
  orbitalLanceInst.renderOrder = 27;

  // --- DC 8: Towering 48m Celestial Sky-Pillar Beam ---
  const skyPillarGeo = trackGeo(buildSkyPillarGeo(THREE));
  const skyPillarMat = trackMat(new THREE.ShaderMaterial({
    vertexShader: SKY_PILLAR_VERT,
    fragmentShader: SKY_PILLAR_FRAG,
    uniforms: {
      uTime: { value: 0 },
      uProg: { value: 0 },
      uMaxRgb: { value: 1.24 },
      uColA: { value: new THREE.Color(0x22dcff) },
      uColB: { value: new THREE.Color(0xffd858) }
    },
    transparent: true,
    depthWrite: false,
    blending: THREE.NormalBlending,
    side: THREE.DoubleSide
  }));
  const skyPillarMesh = trackMesh(new THREE.Mesh(skyPillarGeo, skyPillarMat));
  skyPillarMesh.renderOrder = 26;

  // --- DC 9: Expanding 22m Cel-Ink Astral Supernova Shock-Dome ---
  const supernovaDomeGeo = trackGeo(sanitizeNormals(new THREE.IcosahedronGeometry(1.0, 3)));
  const supernovaDomeMat = trackMat(new THREE.ShaderMaterial({
    vertexShader: SUPERNOVA_DOME_VERT,
    fragmentShader: SUPERNOVA_DOME_FRAG,
    uniforms: {
      uTime: { value: 0 },
      uProg: { value: 0 },
      uMaxRgb: { value: 1.24 },
      uColA: { value: new THREE.Color(0x1cd8ff) },
      uColB: { value: new THREE.Color(0xffd24c) }
    },
    transparent: true,
    depthWrite: false,
    blending: THREE.NormalBlending,
    side: THREE.DoubleSide
  }));
  const supernovaDomeMesh = trackMesh(new THREE.Mesh(supernovaDomeGeo, supernovaDomeMat));
  supernovaDomeMesh.renderOrder = 28;

  // --- DC 10: Instanced Shockwave Rings (Twin Counter-Rotating + Gate + Sky-Rain, max 10) ---
  const shockRingGeo = trackGeo(new THREE.PlaneGeometry(2.0, 2.0, 1, 1));
  shockRingGeo.rotateX(-Math.PI * 0.5);
  sanitizeNormals(shockRingGeo);
  const ringParamBuf = new Float32Array(SHOCK_RING_MAX * 4);
  const ringColABuf = new Float32Array(SHOCK_RING_MAX * 3);
  const ringColBBuf = new Float32Array(SHOCK_RING_MAX * 3);
  const ringParamAttr = setDynamicUsage(new THREE.InstancedBufferAttribute(ringParamBuf, 4));
  const ringColAAttr = setDynamicUsage(new THREE.InstancedBufferAttribute(ringColABuf, 3));
  const ringColBAttr = setDynamicUsage(new THREE.InstancedBufferAttribute(ringColBBuf, 3));
  shockRingGeo.setAttribute('aRingParam', ringParamAttr);
  shockRingGeo.setAttribute('aRingColA', ringColAAttr);
  shockRingGeo.setAttribute('aRingColB', ringColBAttr);

  const shockRingMat = trackMat(new THREE.ShaderMaterial({
    vertexShader: SHOCK_RING_VERT,
    fragmentShader: SHOCK_RING_FRAG,
    uniforms: { uTime: { value: 0 } },
    transparent: true,
    depthWrite: false,
    blending: THREE.NormalBlending,
    side: THREE.DoubleSide
  }));
  const shockRingInst = trackMesh(new THREE.InstancedMesh(shockRingGeo, shockRingMat, SHOCK_RING_MAX));
  shockRingInst.count = 0;
  shockRingInst.renderOrder = 25;

  // --- DC 11: Instanced 3D Forked Celestial Lightning Bolts (max 24) ---
  const lightningGeo = trackGeo(buildSkyLightningGeo(THREE));
  const boltParamBuf = new Float32Array(LIGHTNING_MAX * 4);
  const boltColABuf = new Float32Array(LIGHTNING_MAX * 3);
  const boltColBBuf = new Float32Array(LIGHTNING_MAX * 3);
  const boltParamAttr = setDynamicUsage(new THREE.InstancedBufferAttribute(boltParamBuf, 4));
  const boltColAAttr = setDynamicUsage(new THREE.InstancedBufferAttribute(boltColABuf, 3));
  const boltColBAttr = setDynamicUsage(new THREE.InstancedBufferAttribute(boltColBBuf, 3));
  lightningGeo.setAttribute('aBoltParam', boltParamAttr);
  lightningGeo.setAttribute('aBoltColA', boltColAAttr);
  lightningGeo.setAttribute('aBoltColB', boltColBAttr);

  const lightningMat = trackMat(new THREE.ShaderMaterial({
    vertexShader: LIGHTNING_VERT,
    fragmentShader: LIGHTNING_FRAG,
    uniforms: { uTime: { value: 0 } },
    transparent: true,
    depthWrite: false,
    blending: THREE.NormalBlending,
    side: THREE.DoubleSide
  }));
  const lightningInst = trackMesh(new THREE.InstancedMesh(lightningGeo, lightningMat, LIGHTNING_MAX));
  lightningInst.count = 0;
  lightningInst.renderOrder = 30;

  // --- DC 12: 120 Instanced Shooting Starlight Shards & Golden-Cyan Embers ---
  const starShardGeo = trackGeo(buildStarShardGeo(THREE));
  const shardColBuf = new Float32Array(SHARD_MAX * 4);
  const shardMetaBuf = new Float32Array(SHARD_MAX * 2);
  const shardColAttr = setDynamicUsage(new THREE.InstancedBufferAttribute(shardColBuf, 4));
  const shardMetaAttr = setDynamicUsage(new THREE.InstancedBufferAttribute(shardMetaBuf, 2));
  starShardGeo.setAttribute('aShardCol', shardColAttr);
  starShardGeo.setAttribute('aShardMeta', shardMetaAttr);

  const starShardMat = trackMat(new THREE.ShaderMaterial({
    vertexShader: STAR_SHARD_VERT,
    fragmentShader: STAR_SHARD_FRAG,
    uniforms: { uTime: { value: 0 } },
    transparent: true,
    depthWrite: false,
    blending: THREE.NormalBlending,
    side: THREE.DoubleSide
  }));
  const starShardInst = trackMesh(new THREE.InstancedMesh(starShardGeo, starShardMat, SHARD_MAX));
  starShardInst.count = 0;
  starShardInst.renderOrder = 31;

  // --- DC 13: Instanced Staggered Sky-Rain Ground Scorch / Water Crest & Impact Flares (max 8) ---
  const rainImpactGeo = trackGeo(buildRainImpactGeo(THREE));
  const impParamBuf = new Float32Array(RAIN_IMPACT_MAX * 4);
  const impColABuf = new Float32Array(RAIN_IMPACT_MAX * 3);
  const impColBBuf = new Float32Array(RAIN_IMPACT_MAX * 3);
  const impParamAttr = setDynamicUsage(new THREE.InstancedBufferAttribute(impParamBuf, 4));
  const impColAAttr = setDynamicUsage(new THREE.InstancedBufferAttribute(impColABuf, 3));
  const impColBAttr = setDynamicUsage(new THREE.InstancedBufferAttribute(impColBBuf, 3));
  rainImpactGeo.setAttribute('aImpParam', impParamAttr);
  rainImpactGeo.setAttribute('aImpColA', impColAAttr);
  rainImpactGeo.setAttribute('aImpColB', impColBAttr);

  const rainImpactMat = trackMat(new THREE.ShaderMaterial({
    vertexShader: RAIN_IMPACT_VERT,
    fragmentShader: RAIN_IMPACT_FRAG,
    uniforms: { uTime: { value: 0 } },
    transparent: true,
    depthWrite: false,
    blending: THREE.NormalBlending,
    side: THREE.DoubleSide
  }));
  const rainImpactInst = trackMesh(new THREE.InstancedMesh(rainImpactGeo, rainImpactMat, RAIN_IMPACT_MAX));
  rainImpactInst.count = 0;
  rainImpactInst.renderOrder = 24;

  // Subtle dynamic detonation bounce PointLight (strictly off when idle; capped low over sunlit water!)
  const blastLight = new THREE.PointLight(0x4eeeff, 0, 36, 1.5);
  blastLight.visible = false;
  root.add(blastLight);
  const lightState = { active: false, t: 0, dur: 0.78, peak: 0 };

  /* ==========================================================================
   * 5. PRE-ALLOCATED RUNTIME POOLS & STATE (ZERO GC)
   * ========================================================================== */

  // Blade Glint state
  const bladeGlint = {
    active: false,
    t: 0,
    dur: BLADE_GLINT_DURATION,
    mode: 0,
    ox: 0, oy: 0, oz: 0,
    face: 0,
    maxRgb: 1.24,
    followHero: true
  };

  // Sky-Burst Ultimate ("Tinh Vân Thiên Giáng") state
  const skyUlt = {
    active: false,
    t: 0,
    dur: SKY_ULT_DURATION,
    ox: 0, oy: 0, oz: 0,
    ix: 0, iy: 0, iz: 0,
    gateX: 0, gateY: 26, gateZ: 0,
    face: 0,
    fx: 0, fz: 1,
    isDeepWater: false,
    isShore: false,
    waterY: WATER_Y,
    maxRgb: 1.24,
    glintFired: false,
    meteorsSpawned: false,
    hitTriggered: false,
    boltAccum: 0,
    dustAccum: 0,
    ascendSparkAccum: 0
  };

  // 6 Orbital Star-Lances (indices 0..5) + 5 Aerial Sky-Rain Sword-Beams (indices 6..10)
  const lances = [];
  for (let i = 0; i < LANCE_POOL_MAX; i++) {
    lances.push({
      active: false,
      kind: i < ORBITAL_LANCE_COUNT ? 0 : 1, // 0 = Sky-Ult orbital lance, 1 = Sky-Rain sword-beam
      t: 0,
      delay: 0,
      flightDur: 0.50,
      embedDur: 0.16,
      sx: 0, sy: 0, sz: 0,
      ex: 0, ey: 0, ez: 0,
      length: 8.5,
      thickness: 1.0,
      seed: i * 1.91,
      maxRgb: 1.24,
      rA: 0.18, gA: 0.88, bA: 1.0,
      rB: 1.0,  gB: 0.84, bB: 0.34,
      impacted: false,
      isWater: false,
      isPrimaryLand: false
    });
  }

  // Shockwave Rings pool (x10)
  const shockRings = [];
  let shockRingHead = 0;
  for (let i = 0; i < SHOCK_RING_MAX; i++) {
    shockRings.push({
      active: false,
      t: 0,
      dur: 0.72,
      mode: 0,
      seed: i * 2.37,
      maxRgb: 1.24,
      ox: 0, oy: 0, oz: 0,
      rx: 0, ry: 0, rz: 0,
      spinRate: 0,
      sc0: 1.5, sc1: 20.0,
      rA: 0.18, gA: 0.88, bA: 1.0,
      rB: 1.0,  gB: 0.84, bB: 0.34
    });
  }

  // 3D Forked Lightning pool (x24)
  const bolts = [];
  let boltHead = 0;
  for (let i = 0; i < LIGHTNING_MAX; i++) {
    bolts.push({
      active: false,
      t: 0,
      dur: 0.36,
      seed: i * 3.17,
      freq: 46.0,
      maxRgb: 1.24,
      ax: 0, ay: 0, az: 0,
      bx: 0, by: 1, bz: 0,
      thickness: 1.0,
      twist: 0,
      rA: 0.22, gA: 0.90, bA: 1.0,
      rB: 1.0,  gB: 0.86, bB: 0.38
    });
  }

  // 120 Shooting Starlight Shards & Golden-Cyan Embers (typed arrays — 0 GC!)
  const sState = new Uint8Array(SHARD_MAX);
  const sAge = new Float32Array(SHARD_MAX);
  const sDur = new Float32Array(SHARD_MAX);
  const sX = new Float32Array(SHARD_MAX);
  const sY = new Float32Array(SHARD_MAX);
  const sZ = new Float32Array(SHARD_MAX);
  const sVx = new Float32Array(SHARD_MAX);
  const sVy = new Float32Array(SHARD_MAX);
  const sVz = new Float32Array(SHARD_MAX);
  const sSize = new Float32Array(SHARD_MAX);
  const sFloorY = new Float32Array(SHARD_MAX);
  const sPhase = new Float32Array(SHARD_MAX);
  const sMaxRgb = new Float32Array(SHARD_MAX);
  const sR = new Float32Array(SHARD_MAX);
  const sG = new Float32Array(SHARD_MAX);
  const sB = new Float32Array(SHARD_MAX);
  let shardHead = 0;

  // Sky-Rain Impact Markers pool (x8)
  const rainImpacts = [];
  let rainImpactHead = 0;
  for (let i = 0; i < RAIN_IMPACT_MAX; i++) {
    rainImpacts.push({
      active: false,
      t: 0,
      dur: 0.54,
      seed: i * 2.71,
      isWater: 0,
      maxRgb: 1.22,
      ox: 0, oy: 0, oz: 0,
      yaw: 0,
      sc: 1.0,
      rA: 0.18, gA: 0.88, bA: 1.0,
      rB: 1.0,  gB: 0.84, bB: 0.34
    });
  }

  // Live counters for getActiveStats()
  let activeMeteorsCount = 0;
  let activeRainCount = 0;

  /* ==========================================================================
   * 6. INTERNAL SPAWN HELPERS (ZERO ALLOCATIONS)
   * ========================================================================== */

  function spawnShockRing(ox, oy, oz, sc0, sc1, dur, mode, rx, rz, spinRate, colAHex, colBHex, maxRgb) {
    const sr = shockRings[shockRingHead];
    shockRingHead = (shockRingHead + 1) % SHOCK_RING_MAX;
    sr.active = true;
    sr.t = 0;
    sr.dur = Math.max(0.18, dur);
    sr.mode = mode;
    sr.seed = rng() * 16.0;
    sr.maxRgb = clamp(maxRgb, 0.5, 1.25);
    sr.ox = ox; sr.oy = oy; sr.oz = oz;
    sr.rx = rx; sr.ry = rng() * TAU; sr.rz = rz;
    sr.spinRate = spinRate;
    sr.sc0 = sc0; sr.sc1 = sc1;
    _c0.setHex(colAHex); sr.rA = _c0.r; sr.gA = _c0.g; sr.bA = _c0.b;
    _c0.setHex(colBHex); sr.rB = _c0.r; sr.gB = _c0.g; sr.bB = _c0.b;
  }

  function spawnLightningArc(ax, ay, az, bx, by, bz, dur, thickness, colAHex, colBHex, maxRgb) {
    const b = bolts[boltHead];
    boltHead = (boltHead + 1) % LIGHTNING_MAX;
    b.active = true;
    b.t = 0;
    b.dur = Math.max(0.14, dur);
    b.seed = rng() * 24.0;
    b.freq = 36.0 + rng() * 26.0;
    b.maxRgb = clamp(maxRgb, 0.5, 1.25);
    b.ax = ax; b.ay = ay; b.az = az;
    b.bx = bx; b.by = by; b.bz = bz;
    b.thickness = Math.max(0.2, thickness);
    b.twist = rng() * TAU;
    _c0.setHex(colAHex); b.rA = _c0.r; b.gA = _c0.g; b.bA = _c0.b;
    _c0.setHex(colBHex); b.rB = _c0.r; b.gB = _c0.g; b.bB = _c0.b;
  }

  function spawnShard(mode, x, y, z, vx, vy, vz, dur, size, floorY, hexCol, maxRgb) {
    const k = shardHead;
    shardHead = (shardHead + 1) % SHARD_MAX;
    sState[k] = mode;
    sAge[k] = 0;
    sDur[k] = Math.max(0.18, dur);
    sX[k] = x; sY[k] = y; sZ[k] = z;
    sVx[k] = vx; sVy[k] = vy; sVz[k] = vz;
    sSize[k] = size;
    sFloorY[k] = floorY;
    sPhase[k] = rng() * TAU;
    sMaxRgb[k] = clamp(maxRgb, 0.5, 1.25);
    _c0.setHex(hexCol);
    sR[k] = _c0.r; sG[k] = _c0.g; sB[k] = _c0.b;
  }

  function spawnRainImpactMarker(ox, oy, oz, sc, dur, isWater, colAHex, colBHex, maxRgb) {
    const m = rainImpacts[rainImpactHead];
    rainImpactHead = (rainImpactHead + 1) % RAIN_IMPACT_MAX;
    m.active = true;
    m.t = 0;
    m.dur = Math.max(0.24, dur);
    m.seed = rng() * 14.0;
    m.isWater = isWater ? 1.0 : 0.0;
    m.maxRgb = clamp(maxRgb, 0.5, 1.24);
    m.ox = ox; m.oy = oy; m.oz = oz;
    m.yaw = rng() * TAU;
    m.sc = sc;
    _c0.setHex(colAHex); m.rA = _c0.r; m.gA = _c0.g; m.bA = _c0.b;
    _c0.setHex(colBHex); m.rB = _c0.r; m.gB = _c0.g; m.bB = _c0.b;
  }

  function resolveBladeGlintPos(outPos, fallbackX, fallbackY, fallbackZ, face) {
    const fx = Math.sin(face);
    const fz = Math.cos(face);
    const rx = -fz; // Kaito's right hand is -X when facing +Z
    const rz = fx;

    let px = fallbackX;
    let py = fallbackY;
    let pz = fallbackZ;
    if (bladeGlint.followHero && P && P.pos && Number.isFinite(P.pos.x)) {
      px = P.pos.x;
      py = P.pos.y;
      pz = P.pos.z;
    }

    let foundBlade = false;
    if (
      hero &&
      hero.base &&
      hero.tip &&
      typeof hero.base.getWorldPosition === 'function' &&
      typeof hero.tip.getWorldPosition === 'function'
    ) {
      if (hero.root && typeof hero.root.updateMatrixWorld === 'function') {
        hero.root.updateMatrixWorld(true);
      }
      hero.base.getWorldPosition(_v0);
      hero.tip.getWorldPosition(_v1);
      if (Number.isFinite(_v0.x) && Number.isFinite(_v0.y) && Number.isFinite(_v0.z) &&
          Number.isFinite(_v1.x) && Number.isFinite(_v1.y) && Number.isFinite(_v1.z)) {
        const bladeLen = _v0.distanceTo(_v1);
        const distToHero = Math.hypot(_v0.x - px, _v0.y - py, _v0.z - pz);
        if (bladeLen > 0.12 && bladeLen < 5.5 && distToHero < 4.5) {
          // Place star-glint along gleaming upper blade/guard edge, sliding away from Kaito's face/eyes!
          outPos.lerpVectors(_v0, _v1, 0.58);
          const headY = py + 1.46;
          if (Math.hypot(outPos.x - px, outPos.y - headY, outPos.z - pz) < 0.42) {
            outPos.lerpVectors(_v0, _v1, 0.82);
          }
          if (Math.hypot(outPos.x - px, outPos.y - headY, outPos.z - pz) >= 0.36) {
            foundBlade = true;
          }
        }
      }
    }

    if (!foundBlade) {
      // Heroic blade-side sparkle beside Kaito's right cheek/shoulder (NEVER covering eyes!)
      outPos.set(
        px + fx * 0.34 + rx * 0.44,
        py + 1.32,
        pz + fz * 0.34 + rz * 0.44
      );
    }

    // Subtle 0.07m nudge toward close-up camera so razor star sits cleanly on blade edge
    if (camera && camera.position && Number.isFinite(camera.position.x)) {
      _vDir.subVectors(camera.position, outPos);
      const camDist = _vDir.length();
      if (camDist > 0.45 && Number.isFinite(camDist)) {
        outPos.addScaledVector(_vDir, Math.min(0.07, camDist * 0.05) / camDist);
      }
    }
    return outPos;
  }

  /* ==========================================================================
   * 7. PUBLIC TRIGGER METHODS (LOCKED API)
   * ========================================================================== */

  /** 1. Anime Front-Face Sword-Draw Cross-Star Glint (~0.42s, 1 DC). */
  function triggerBladeGlint(pos, face, mode = 'sky') {
    if (disposed) return;
    const px = pos && Number.isFinite(pos.x) ? pos.x : (P && P.pos && Number.isFinite(P.pos.x) ? P.pos.x : 0);
    const py = pos && Number.isFinite(pos.y) ? pos.y : (P && P.pos && Number.isFinite(P.pos.y) ? P.pos.y : safeGroundY(px, 0, 0));
    const pz = pos && Number.isFinite(pos.z) ? pos.z : (P && P.pos && Number.isFinite(P.pos.z) ? P.pos.z : 0);
    const f = Number.isFinite(face) ? face : (P && Number.isFinite(P.face) ? P.face : 0);

    const wi = querySurfaceWater(px, pz, 4.0, _wiScratch);
    const overWater = wi.isDeepWater || (skyUlt.active && skyUlt.isDeepWater);

    bladeGlint.active = true;
    bladeGlint.t = 0;
    bladeGlint.dur = BLADE_GLINT_DURATION;
    bladeGlint.mode = mode === 'ult' ? 1.0 : 0.0;
    bladeGlint.ox = px;
    bladeGlint.oy = py;
    bladeGlint.oz = pz;
    bladeGlint.face = f;
    bladeGlint.maxRgb = overWater ? 0.90 : 1.12;
    bladeGlint.followHero = !!(P && P.pos && Number.isFinite(P.pos.x) && Math.hypot(px - P.pos.x, pz - P.pos.z) < 4.5);

    bladeGlintMat.uniforms.uProg.value = 0;
    bladeGlintMat.uniforms.uMode.value = bladeGlint.mode;
    bladeGlintMat.uniforms.uMaxRgb.value = bladeGlint.maxRgb;

    resolveBladeGlintPos(_v2, px, py, pz, f);
    bladeGlintMesh.position.copy(_v2);
    if (camera && camera.quaternion && Number.isFinite(camera.quaternion.x)) {
      bladeGlintMesh.quaternion.copy(camera.quaternion);
    } else {
      _e0.set(0, f + 0.25, 0, 'YXZ');
      bladeGlintMesh.quaternion.setFromEuler(_e0);
    }
    bladeGlintMesh.scale.set(0.24, 0.14, 1.0);
    bladeGlintMesh.visible = true;
  }

  /** 2. Sky-Burst Ultimate: "TINH VÂN THIÊN GIÁNG" (2.05s, Cataclysm Detonation at t = 1.18s!). */
  function triggerSkyUlt(pos, face) {
    if (disposed) return;

    const ox = pos && Number.isFinite(pos.x) ? pos.x : (P && P.pos && Number.isFinite(P.pos.x) ? P.pos.x : 0);
    const oz = pos && Number.isFinite(pos.z) ? pos.z : (P && P.pos && Number.isFinite(P.pos.z) ? P.pos.z : 0);
    const oy = pos && Number.isFinite(pos.y) ? pos.y : (P && P.pos && Number.isFinite(P.pos.y) ? P.pos.y : safeGroundY(ox, oz, 0));
    const f = Number.isFinite(face) ? face : (P && Number.isFinite(P.face) ? P.face : 0);

    const fx = Math.sin(f);
    const fz = Math.cos(f);
    const ix = ox + fx * 7.5;
    const iz = oz + fz * 7.5;

    const wi = querySurfaceWater(ix, iz, 12.0, _wiScratch);
    const surfY = wi.isDeepWater ? wi.waterY : Math.max(safeGroundY(ix, iz, oy), wi.isShore ? wi.waterY : -9999);
    const gateY = Math.max(oy + 10.5, surfY + 19.5);
    const maxRgb = wi.isDeepWater ? 0.92 : 1.24;

    skyUlt.active = true;
    skyUlt.t = 0;
    skyUlt.dur = SKY_ULT_DURATION;
    skyUlt.ox = ox; skyUlt.oy = oy; skyUlt.oz = oz;
    skyUlt.ix = ix; skyUlt.iy = surfY; skyUlt.iz = iz;
    skyUlt.gateX = ix; skyUlt.gateY = gateY; skyUlt.gateZ = iz;
    skyUlt.face = f;
    skyUlt.fx = fx; skyUlt.fz = fz;
    skyUlt.isDeepWater = wi.isDeepWater;
    skyUlt.isShore = wi.isShore;
    skyUlt.waterY = wi.waterY;
    skyUlt.maxRgb = maxRgb;
    skyUlt.glintFired = false;
    skyUlt.meteorsSpawned = false;
    skyUlt.hitTriggered = false;
    skyUlt.boltAccum = 0;
    skyUlt.dustAccum = 0;
    skyUlt.ascendSparkAccum = 0;

    // Reset previous Act 2/3 dedicated visuals cleanly if re-triggered mid-animation
    colossalSwordMesh.visible = false;
    cometAuraMesh.visible = false;
    skyPillarMesh.visible = false;
    supernovaDomeMesh.visible = false;
    for (let i = 0; i < ORBITAL_LANCE_COUNT; i++) lances[i].active = false;

    // Trigger cinema letterbox bars cleanly for the full 2.05s Sky-Ult!
    skillFX?.triggerCinemaBars?.(SKY_ULT_DURATION);

    // Act 1: Colossal 24m Celestial Magic Astrolabe Star-Gate unfolds in sky (tilted 14 deg toward Kaito/camera!)
    starGateMat.uniforms.uProg.value = 0;
    starGateMat.uniforms.uOpen.value = 0;
    starGateMat.uniforms.uPulse.value = 0;
    starGateMat.uniforms.uMaxRgb.value = maxRgb;
    starGateMesh.position.set(ix, gateY, iz);
    _e0.set(0.24, f, 0, 'YXZ');
    starGateMesh.quaternion.setFromEuler(_e0);
    starGateMesh.scale.set(1, 1, 1);
    starGateMesh.visible = true;

    // Act 1: Converging vertical golden-cyan light shafts
    const shaftScaleY = Math.max(0.55, (gateY - surfY) / 26.0);
    lightShaftsMat.uniforms.uProg.value = 0;
    lightShaftsMat.uniforms.uMaxRgb.value = wi.isDeepWater ? 0.88 : 1.16;
    lightShaftsMesh.position.set(ix, gateY, iz);
    lightShaftsMesh.rotation.set(0, f, 0);
    lightShaftsMesh.scale.set(1, shaftScaleY, 1);
    lightShaftsMesh.visible = true;

    // Act 1: Swirling ascending golden-cyan starlight ribbons around Kaito
    heroAscendMat.uniforms.uProg.value = 0;
    heroAscendMat.uniforms.uMaxRgb.value = wi.isDeepWater ? 0.90 : 1.18;
    heroAscendMesh.position.set(ox, oy, oz);
    heroAscendMesh.rotation.set(0, f, 0);
    heroAscendMesh.scale.set(1, 1, 1);
    heroAscendMesh.visible = true;

    // Subtle heroic camera pulse as the heavens part
    if (typeof addShake === 'function') addShake(0.28);
  }

  /** 3. Aerial Skill 2: "Lôi Vũ Thiên Giáng" — 5 Blazing Sky-Swords Raining Diagonally (~1.15s). */
  function triggerSkyRain(pos, face) {
    if (disposed) return;

    const ox = pos && Number.isFinite(pos.x) ? pos.x : (P && P.pos && Number.isFinite(P.pos.x) ? P.pos.x : 0);
    const oz = pos && Number.isFinite(pos.z) ? pos.z : (P && P.pos && Number.isFinite(P.pos.z) ? P.pos.z : 0);
    const groundHere = Math.max(safeGroundY(ox, oz, 0), WATER_Y);
    const rawY = pos && Number.isFinite(pos.y) ? pos.y : (P && P.pos && Number.isFinite(P.pos.y) ? P.pos.y : groundHere + 9.0);
    const oy = Math.max(rawY, groundHere + 4.5); // ensure dramatic aerial diagonal angle even if cast low
    const f = Number.isFinite(face) ? face : (P && Number.isFinite(P.face) ? P.face : 0);

    const fx = Math.sin(f);
    const fz = Math.cos(f);
    const rx = -fz;
    const rz = fx;

    // 5 staggered diagonal volley fan targets (8.4m..18.0m forward, bold wide chevron anime spread!)
    const fwdDists  = [8.4, 10.8, 13.4, 15.8, 18.0];
    const sideOffs  = [-5.0, 4.8, 0.0, -3.8, 4.4];
    const launchLat = [-2.2, 2.2, 0.0, -1.3, 1.3];
    const delays    = [0.00, 0.065, 0.13, 0.195, 0.26];

    for (let i = 0; i < SKY_RAIN_COUNT; i++) {
      const slot = lances[ORBITAL_LANCE_COUNT + i];
      const sx = ox + fx * 2.2 + rx * launchLat[i];
      const sy = oy + 1.85 + (i % 2) * 0.70;
      const sz = oz + fz * 2.2 + rz * launchLat[i];

      const tx = ox + fx * fwdDists[i] + rx * sideOffs[i];
      const tz = oz + fz * fwdDists[i] + rz * sideOffs[i];
      const wi = querySurfaceWater(tx, tz, 3.0, _wiScratch);
      const ty = wi.isDeepWater ? wi.waterY : Math.max(safeGroundY(tx, tz, groundHere), wi.isShore ? wi.waterY : -9999);

      slot.active = true;
      slot.kind = 1;
      slot.t = 0;
      slot.delay = delays[i];
      slot.flightDur = 0.33;
      slot.embedDur = 0.17;
      slot.sx = sx; slot.sy = sy; slot.sz = sz;
      slot.ex = tx; slot.ey = ty; slot.ez = tz;
      slot.length = i === 2 ? 9.0 : 7.6;
      slot.thickness = i === 2 ? 1.55 : 1.32;
      slot.seed = 11.3 + i * 2.41;
      slot.maxRgb = wi.isDeepWater ? 0.92 : 1.24;
      slot.impacted = false;
      slot.isWater = wi.isDeepWater || wi.isShore;
      slot.isPrimaryLand = (i === 2 && !wi.isDeepWater);

      if (i % 2 === 0) {
        _c0.setHex(wi.isDeepWater ? 0x16a8ec : 0x2ce8ff);
        slot.rA = _c0.r; slot.gA = _c0.g; slot.bA = _c0.b;
        _c0.setHex(wi.isDeepWater ? 0x58dcf8 : 0xffdc5e);
        slot.rB = _c0.r; slot.gB = _c0.g; slot.bB = _c0.b;
      } else {
        _c0.setHex(wi.isDeepWater ? 0x24c6f2 : 0xffd654);
        slot.rA = _c0.r; slot.gA = _c0.g; slot.bA = _c0.b;
        _c0.setHex(wi.isDeepWater ? 0x1490e0 : 0x38ecff);
        slot.rB = _c0.r; slot.gB = _c0.g; slot.bB = _c0.b;
      }
    }

    // Crisp aerial launch starburst around Kaito's wings
    if (typeof addShake === 'function') addShake(0.24);
    if (typeof burst === 'function') {
      burst(ox + fx * 1.2, oy + 1.2, oz + fz * 1.2, getQuality() === 0 ? 10 : 18, 0x48ecff, 11.5, 2.2);
    }
  }

  /* ==========================================================================
   * 8. INTERNAL ACT 2 / ACT 3 & IMPACT CHOREOGRAPHY
   * ========================================================================== */

  function spawnSkyUltOrbitalLances() {
    const q = getQuality();
    const count = q === 0 ? 4 : ORBITAL_LANCE_COUNT;
    const gx = skyUlt.gateX;
    const gy = skyUlt.gateY;
    const gz = skyUlt.gateZ;
    const ix = skyUlt.ix;
    const iy = skyUlt.iy;
    const iz = skyUlt.iz;
    const maxRgb = skyUlt.maxRgb;

    for (let i = 0; i < ORBITAL_LANCE_COUNT; i++) {
      const slot = lances[i];
      if (i >= count) {
        slot.active = false;
        continue;
      }
      const ang = skyUlt.face + (i / count) * TAU + 0.5236;
      const topR = 7.4;
      const botR = 4.6;
      const sx = gx + Math.cos(ang) * topR;
      const sz = gz + Math.sin(ang) * topR;
      const tx = ix + Math.cos(ang + 0.14) * botR;
      const tz = iz + Math.sin(ang + 0.14) * botR;
      const wi = querySurfaceWater(tx, tz, 2.5, _wiScratch);
      const ty = skyUlt.isDeepWater ? skyUlt.waterY : Math.max(safeGroundY(tx, tz, iy), wi.isShore ? wi.waterY : -9999);

      slot.active = true;
      slot.kind = 0;
      slot.t = 0;
      slot.delay = i * 0.022;
      slot.flightDur = 0.50 + (i % 3) * 0.032; // Impacts stagger rapidly right into t = 1.18s!
      slot.embedDur = 0.14;
      slot.sx = sx; slot.sy = gy - 0.6; slot.sz = sz;
      slot.ex = tx; slot.ey = ty; slot.ez = tz;
      slot.length = 8.6;
      slot.thickness = 1.15;
      slot.seed = 2.7 + i * 3.13;
      slot.maxRgb = maxRgb;
      slot.impacted = false;
      slot.isWater = skyUlt.isDeepWater || wi.isDeepWater;
      slot.isPrimaryLand = false;

      _c0.setHex(i % 2 === 0 ? (skyUlt.isDeepWater ? 0x16a2e8 : 0x2ce8ff) : (skyUlt.isDeepWater ? 0x26c6f0 : 0xffd858));
      slot.rA = _c0.r; slot.gA = _c0.g; slot.bA = _c0.b;
      _c0.setHex(i % 2 === 0 ? (skyUlt.isDeepWater ? 0x5ae0ff : 0xffe066) : (skyUlt.isDeepWater ? 0x1288d8 : 0x3ceeff));
      slot.rB = _c0.r; slot.gB = _c0.g; slot.bB = _c0.b;
    }
  }

  function triggerSkyUltDetonation() {
    const q = getQuality();
    const ix = skyUlt.ix;
    const iz = skyUlt.iz;
    const wi = querySurfaceWater(ix, iz, 12.0, _wiScratch);
    const isDeepWater = wi.isDeepWater || skyUlt.isDeepWater;
    const isShore = !isDeepWater && (wi.isShore || skyUlt.isShore);
    const surfY = isDeepWater ? wi.waterY : Math.max(safeGroundY(ix, iz, skyUlt.iy), isShore ? wi.waterY : -9999);
    const maxRgb = isDeepWater ? 0.92 : 1.24;

    skyUlt.iy = surfY;
    skyUlt.isDeepWater = isDeepWater;
    skyUlt.isShore = isShore;
    skyUlt.maxRgb = maxRgb;

    // 1. Anime Impact Frame + Heavy Hitstop & Camera Shake!
    skillFX?.triggerImpactFrame?.(0.11, '#58ecff');
    if (typeof addHitStop === 'function') addHitStop(85);
    if (typeof addShake === 'function') addShake(1.15);

    // 2. Smart Surface Impact (Deep Water vs Dry Land vs Shoreline!)
    if (isDeepWater) {
      _hydroOpts.radius = 14.0;
      _hydroOpts.height = 16.0;
      _hydroOpts.intensity = 1.45;
      _hydroOpts.energyHex = 0x38dcff;
      waterBurst?.triggerHydroExplosion?.(ix, iz, _hydroOpts);
    } else if (isShore) {
      _shatterOpts.radius = 13.5;
      _shatterOpts.depth = 2.35;
      _shatterOpts.intensity = 1.45;
      _shatterOpts.mode = 'radial';
      _shatterOpts.dirYaw = skyUlt.face;
      _shatterOpts.energyHex = 0x38e8ff;
      _shatterOpts.coreHex = 0xffd95a;
      _shatterOpts.duration = 7.5;
      earthShatter?.shatter?.(ix, iz, _shatterOpts);

      _hydroOpts.radius = 14.0;
      _hydroOpts.height = 16.0;
      _hydroOpts.intensity = 1.45;
      _hydroOpts.energyHex = 0x38dcff;
      waterBurst?.triggerHydroExplosion?.(ix, iz, _hydroOpts);
    } else {
      _shatterOpts.radius = 13.5;
      _shatterOpts.depth = 2.35;
      _shatterOpts.intensity = 1.45;
      _shatterOpts.mode = 'radial';
      _shatterOpts.dirYaw = skyUlt.face;
      _shatterOpts.energyHex = 0x38e8ff;
      _shatterOpts.coreHex = 0xffd95a;
      _shatterOpts.duration = 7.5;
      earthShatter?.shatter?.(ix, iz, _shatterOpts);
    }

    // 3. Towering 48m Celestial Sky-Pillar Beam (piercing straight from Star-Gate to crater/lake!)
    skyPillarMat.uniforms.uProg.value = 0;
    skyPillarMat.uniforms.uMaxRgb.value = maxRgb;
    skyPillarMat.uniforms.uColA.value.setHex(isDeepWater ? 0x1094e2 : 0x20e0ff);
    skyPillarMat.uniforms.uColB.value.setHex(isDeepWater ? 0x42d2f4 : 0xffd858);
    skyPillarMesh.position.set(ix, surfY - 0.5, iz);
    skyPillarMesh.rotation.set(0, skyUlt.face, 0);
    skyPillarMesh.scale.set(1.0, 0.15, 1.0);
    skyPillarMesh.visible = true;

    // 4. Expanding 22m Cel-Ink Astral Supernova Shock-Dome
    supernovaDomeMat.uniforms.uProg.value = 0;
    supernovaDomeMat.uniforms.uMaxRgb.value = maxRgb;
    supernovaDomeMat.uniforms.uColA.value.setHex(isDeepWater ? 0x0e84d4 : 0x1cd8ff);
    supernovaDomeMat.uniforms.uColB.value.setHex(isDeepWater ? 0x38cef2 : 0xffd452);
    supernovaDomeMesh.position.set(ix, surfY + 0.75, iz);
    supernovaDomeMesh.scale.set(2.2, 2.2, 2.2);
    supernovaDomeMesh.visible = true;

    // 5. Twin Counter-Rotating Golden-Cyan Shockwave Rings (1 horizontal blast + 1 tilted orbital + 1 upper Gate shock)
    const ringColA = isDeepWater ? 0x129ae8 : 0x24e4ff;
    const ringColB = isDeepWater ? 0x48daf8 : 0xffd858;
    spawnShockRing(ix, surfY + 0.25, iz, 2.4, 24.5, 0.78, 0.0, 0.0, 0.0,  3.6, ringColA, ringColB, maxRgb);
    spawnShockRing(ix, surfY + 4.20, iz, 2.2, 21.0, 0.82, 1.0, 0.46, -0.28, -4.4, ringColB, ringColA, maxRgb);
    spawnShockRing(skyUlt.gateX, skyUlt.gateY - 0.8, skyUlt.gateZ, 4.0, 26.0, 0.72, 1.0, 0.0, 0.0, 2.8, ringColB, ringColA, maxRgb);

    // 6. Explosive 3D Celestial Lightning Crown shooting radially & skyward!
    const boltCount = q === 0 ? 8 : q === 1 ? 12 : 16;
    for (let i = 0; i < boltCount; i++) {
      const ang = (i / boltCount) * TAU + (rng() - 0.5) * 0.28;
      const isSkyArc = i % 3 === 0;
      const dist = isSkyArc ? (3.5 + rng() * 4.5) : (8.5 + rng() * 8.5);
      const endY = isSkyArc ? (surfY + 14.0 + rng() * 14.0) : (surfY + 1.2 + rng() * 5.8);
      spawnLightningArc(
        ix + Math.cos(ang) * 1.4, surfY + 0.6, iz + Math.sin(ang) * 1.4,
        ix + Math.cos(ang) * dist, endY, iz + Math.sin(ang) * dist,
        0.34 + rng() * 0.22,
        isSkyArc ? 1.55 : 1.20,
        i % 2 === 0 ? ringColA : ringColB,
        i % 2 === 0 ? ringColB : ringColA,
        maxRgb
      );
    }

    // 7. 120 Instanced Shooting Starlight Shards & Golden-Cyan Embers in 360° Spherical Supernova Burst!
    const shardCount = q === 0 ? 72 : q === 1 ? 96 : SHARD_MAX;
    const palette = isDeepWater
      ? [0x1498e6, 0x3cd4f6, 0x76e8ff, 0xe0d284]
      : [0x2ce8ff, 0xffdc5a, 0x72f4ff, 0xffaa38];
    for (let i = 0; i < shardCount; i++) {
      // Uniform golden-angle 360° hemispherical/spherical distribution biased cleanly above impact plane
      const phi = Math.acos(clamp(1.0 - (i + 0.5) / shardCount * 1.22, -0.22, 0.99));
      const theta = i * 2.39996323 + rng() * 0.35;
      const spd = 12.0 + rng() * 24.0;
      const sPhi = Math.sin(phi);
      const vx = Math.cos(theta) * sPhi * spd;
      const vy = Math.max(2.2, Math.cos(phi) * spd * 1.15 + 3.5);
      const vz = Math.sin(theta) * sPhi * spd;
      spawnShard(
        SHARD_BURST,
        ix + vx * 0.04, surfY + 1.1 + rng() * 1.8, iz + vz * 0.04,
        vx, vy, vz,
        0.54 + rng() * 0.30,
        0.55 + rng() * 0.85,
        surfY + 0.12,
        palette[i & 3],
        maxRgb
      );
    }

    // 8. Dynamic Explosion Bounce PointLight (strictly capped <= 2.0 on deep water!)
    blastLight.color.setHex(isDeepWater ? 0x1ca8e8 : 0x52e8ff);
    blastLight.position.set(ix, surfY + 4.5, iz);
    lightState.active = true;
    lightState.t = 0;
    lightState.dur = 0.80;
    lightState.peak = isDeepWater ? 2.0 : 10.5;
    blastLight.intensity = lightState.peak;
    blastLight.visible = true;

    // 9. Particle bursts for extra micro-sparkle density
    if (typeof burst === 'function') {
      burst(ix, surfY + 1.8, iz, q === 0 ? 18 : (isDeepWater ? 26 : 48), isDeepWater ? 0x22b2ec : 0x48f0ff, 18.0, 5.2);
      burst(ix, surfY + 1.4, iz, q === 0 ? 14 : (isDeepWater ? 20 : 38), isDeepWater ? 0x4ad2f4 : 0xffdc5c, 15.5, 4.6);
    }
  }

  function onLanceImpact(slot) {
    const q = getQuality();
    const tx = slot.ex;
    const ty = slot.ey;
    const tz = slot.ez;
    const maxRgb = slot.maxRgb;
    const isWater = slot.isWater;
    const colA = isWater ? 0x149ce6 : 0x28e6ff;
    const colB = isWater ? 0x4cd6f6 : 0xffda58;

    if (slot.kind === 1) {
      // Aerial Skill 2 ("Lôi Vũ Thiên Giáng") staggered diagonal sword impact!
      spawnRainImpactMarker(tx, ty, tz, slot.isPrimaryLand ? 1.25 : 0.96, 0.54, isWater, colA, colB, maxRgb);
      spawnShockRing(tx, ty + 0.14, tz, 0.75, slot.isPrimaryLand ? 7.6 : 5.8, 0.48, 2.0, 0, 0, 4.2, colA, colB, maxRgb);

      // Snap 2 jagged lightning arcs skyward/outward from impact point
      const nBolts = q === 0 ? 1 : 2;
      for (let b = 0; b < nBolts; b++) {
        const a = rng() * TAU;
        spawnLightningArc(
          tx, ty + 0.25, tz,
          tx + Math.cos(a) * (2.6 + rng() * 2.2), ty + 2.8 + rng() * 3.0, tz + Math.sin(a) * (2.6 + rng() * 2.2),
          0.26 + rng() * 0.08, 0.85, colA, colB, maxRgb
        );
      }

      // Shooting starlight sparks on each sword touchdown
      const nShards = q === 0 ? 8 : 14;
      for (let s = 0; s < nShards; s++) {
        const a = rng() * TAU;
        const sp = 5.5 + rng() * 9.5;
        spawnShard(
          SHARD_BURST,
          tx, ty + 0.45, tz,
          Math.cos(a) * sp, 4.5 + rng() * 8.5, Math.sin(a) * sp,
          0.36 + rng() * 0.18, 0.34 + rng() * 0.36, ty + 0.08,
          s % 2 === 0 ? colA : colB, maxRgb
        );
      }

      // Surface-aware water splash OR ground slab quake
      if (isWater) {
        _rainHydroOpts.radius = 4.4;
        _rainHydroOpts.height = 5.4;
        _rainHydroOpts.intensity = 0.90;
        _rainHydroOpts.energyHex = 0x38dcff;
        waterBurst?.triggerHydroExplosion?.(tx, tz, _rainHydroOpts);
      } else if (slot.isPrimaryLand) {
        earthShatter?.triggerSlabQuake?.(tx, tz, 4.6, 0x38e8ff);
      }

      if (typeof addShake === 'function') addShake(0.24);
      if (typeof burst === 'function') {
        burst(tx, ty + 0.65, tz, q === 0 ? 6 : 12, colA, 9.5, 2.8);
      }
    } else {
      // Sky-Ult Act 2 Orbital Star-Lance pre-detonation touchdown beat!
      spawnShockRing(tx, ty + 0.16, tz, 0.85, 5.2, 0.40, 2.0, 0, 0, -4.5, colA, colB, maxRgb);
      spawnLightningArc(
        tx, ty + 0.3, tz,
        skyUlt.ix, ty + 2.4 + rng() * 2.5, skyUlt.iz,
        0.24, 0.95, colA, colB, maxRgb
      );
      if (typeof addShake === 'function') addShake(0.18);
      if (typeof burst === 'function') {
        burst(tx, ty + 0.7, tz, q === 0 ? 5 : 9, colB, 8.2, 2.5);
      }
    }
  }

  /* ==========================================================================
   * 9. MAIN FRAME UPDATE LOOP (100% ZERO-GC, 0 DC WHEN IDLE)
   * ========================================================================== */

  function update(rawDt, tArg) {
    if (disposed) return;

    const dt = Number.isFinite(rawDt) && rawDt > 0 ? clamp(rawDt, 0.0001, 0.1) : 0;
    simTime = Number.isFinite(tArg) ? tArg : (simTime + dt);
    const t = simTime;
    const q = getQuality();

    // --- 1. Anime Front-Face Sword-Draw Cross-Star Glint (DC 1) ---
    if (bladeGlint.active) {
      bladeGlint.t += dt;
      const gu = bladeGlint.t / bladeGlint.dur;
      if (gu >= 1.0) {
        bladeGlint.active = false;
        bladeGlintMesh.visible = false;
      } else {
        bladeGlintMat.uniforms.uProg.value = gu;
        bladeGlintMat.uniforms.uTime.value = t;

        resolveBladeGlintPos(_v2, bladeGlint.ox, bladeGlint.oy, bladeGlint.oz, bladeGlint.face);
        bladeGlintMesh.position.copy(_v2);

        if (camera && camera.quaternion && Number.isFinite(camera.quaternion.x)) {
          bladeGlintMesh.quaternion.copy(camera.quaternion);
        } else {
          _e0.set(0, bladeGlint.face + 0.25, 0, 'YXZ');
          bladeGlintMesh.quaternion.setFromEuler(_e0);
        }

        // Razor-crisp anime jewelry star-glint (scX <= 0.90m, scY <= 0.36m — never washes out close-up face!)
        const pop = smoothstep(0.0, 0.14, gu);
        const shrinkY = 1.0 - smoothstep(0.42, 1.0, gu) * 0.62;
        const scX = lerp(0.24, 0.90, Math.pow(pop, 0.55)) * (1.0 - smoothstep(0.65, 1.0, gu) * 0.42);
        const scY = lerp(0.14, 0.36, pop) * shrinkY;
        bladeGlintMesh.scale.set(Math.max(0.03, scX), Math.max(0.03, scY), 1.0);
        bladeGlintMesh.visible = true;
      }
    }

    // --- 2. Sky-Burst Ultimate: "Tinh Vân Thiên Giáng" 3-Act Choreography ---
    let colossalActive = 0;
    if (skyUlt.active) {
      skyUlt.t += dt;
      const ut = skyUlt.t;
      const u = ut / skyUlt.dur;

      // Fire sword-draw glint at t = 0.32s during front-face portrait close-up!
      if (!skyUlt.glintFired && ut >= 0.32 && u < 1.0) {
        skyUlt.glintFired = true;
        const livePos = (P && P.pos && Number.isFinite(P.pos.x)) ? P.pos : _v0.set(skyUlt.ox, skyUlt.oy, skyUlt.oz);
        triggerBladeGlint(livePos, skyUlt.face, 'sky');
      }

      // Act 2 Launch at t = 0.54s: 1 Colossal 16m Greatsword + 6 Orbital Celestial Star-Lances!
      if (!skyUlt.meteorsSpawned && ut >= 0.54 && u < 1.0) {
        skyUlt.meteorsSpawned = true;
        spawnSkyUltOrbitalLances();
        if (typeof addShake === 'function') addShake(0.42);
      }

      // Act 3 Cataclysmic Supernova Detonation at t = 1.18s!
      if (!skyUlt.hitTriggered && ut >= SKY_ULT_HIT_TIME && u < 1.0) {
        skyUlt.hitTriggered = true;
        triggerSkyUltDetonation();
      }

      if (u >= 1.0) {
        skyUlt.active = false;
        starGateMesh.visible = false;
        lightShaftsMesh.visible = false;
        heroAscendMesh.visible = false;
        colossalSwordMesh.visible = false;
        cometAuraMesh.visible = false;
        skyPillarMesh.visible = false;
        supernovaDomeMesh.visible = false;
      } else {
        // 2A. Colossal 24m Celestial Astrolabe Star-Gate (0.00s -> 2.05s)
        const gateOpen = smoothstep(0.0, 0.40, ut) * (1.0 - smoothstep(1.78, 2.05, ut) * 0.45);
        const gatePulse =
          Math.exp(-((ut - 0.56) * (ut - 0.56)) / 0.012) * 0.72 +
          Math.exp(-((ut - SKY_ULT_HIT_TIME) * (ut - SKY_ULT_HIT_TIME)) / 0.018) * 1.15;
        starGateMat.uniforms.uTime.value = t;
        starGateMat.uniforms.uProg.value = u;
        starGateMat.uniforms.uOpen.value = gateOpen;
        starGateMat.uniforms.uPulse.value = gatePulse;
        starGateMesh.position.set(skyUlt.gateX, skyUlt.gateY, skyUlt.gateZ);
        // Keep Star-Gate tilted 14 deg toward Kaito/camera while sacred runes spin around its tilted normal!
        _e0.set(0.24, skyUlt.face, 0, 'YXZ');
        _q0.setFromEuler(_e0);
        _q1.setFromAxisAngle(_vUp, ut * 0.36);
        starGateMesh.quaternion.copy(_q0).multiply(_q1);
        starGateMesh.visible = true;

        // 2B. Converging Vertical Golden-Cyan Light Shafts (0.04s -> 1.40s)
        if (ut >= 0.04 && ut < 1.40) {
          const lsu = (ut - 0.04) / 1.36;
          lightShaftsMat.uniforms.uTime.value = t;
          lightShaftsMat.uniforms.uProg.value = lsu;
          const squeeze = lerp(1.12, 0.62, smoothstep(0.0, 0.75, lsu));
          const shaftScaleY = Math.max(0.55, (skyUlt.gateY - skyUlt.iy) / 26.0);
          lightShaftsMesh.position.set(skyUlt.gateX, skyUlt.gateY, skyUlt.gateZ);
          lightShaftsMesh.rotation.set(0, skyUlt.face - ut * 0.45, 0);
          lightShaftsMesh.scale.set(squeeze, shaftScaleY, squeeze);
          lightShaftsMesh.visible = true;
        } else {
          lightShaftsMesh.visible = false;
        }

        // 2C. Ascending Golden-Cyan Starlight Ribbons Around Kaito (0.00s -> 0.80s, wide r >= 2.65m + cam-clear!)
        if (ut < 0.80) {
          const au = ut / 0.80;
          const lx = (P && P.pos && Number.isFinite(P.pos.x)) ? P.pos.x : skyUlt.ox;
          const ly = (P && P.pos && Number.isFinite(P.pos.y)) ? P.pos.y : (skyUlt.oy + smoothstep(0.0, 0.65, ut) * 12.0);
          const lz = (P && P.pos && Number.isFinite(P.pos.z)) ? P.pos.z : skyUlt.oz;
          heroAscendMat.uniforms.uTime.value = t;
          heroAscendMat.uniforms.uProg.value = au;
          heroAscendMesh.position.set(lx, ly - 0.55, lz);
          heroAscendMesh.rotation.set(0, skyUlt.face + ut * 3.8, 0);
          heroAscendMesh.visible = true;

          // Wide outer stardust ring around Kaito (never crossing close-up face!)
          if (typeof burst === 'function' && ut < 0.56) {
            skyUlt.ascendSparkAccum += dt;
            if (skyUlt.ascendSparkAccum >= (q === 0 ? 0.14 : 0.085)) {
              skyUlt.ascendSparkAccum = 0;
              const a = rng() * TAU;
              const rad = 2.65 + rng() * 1.55;
              burst(lx + Math.cos(a) * rad, ly - 0.35 + rng() * 1.2, lz + Math.sin(a) * rad, q === 0 ? 3 : 5, rng() < 0.5 ? 0x32e8ff : 0xffda58, 4.8, 3.6);
            }
          }
        } else {
          heroAscendMesh.visible = false;
        }

        // 2D. Colossal 16m Golden-Azure Astral Greatsword-Meteor + Fiery Helical Comet Aura (0.54s -> 1.46s)
        if (ut >= 0.54 && ut < 1.46) {
          const descentDur = SKY_ULT_HIT_TIME - 0.54; // 0.64s
          const du = clamp((ut - 0.54) / descentDur, 0, 1);
          // Slight dramatic emergence hang from Star-Gate, then hypersonic acceleration straight into earth!
          const fallT = Math.pow(du, 1.52);

          const startX = skyUlt.gateX - skyUlt.fx * 2.0;
          const startY = skyUlt.gateY + 0.5;
          const startZ = skyUlt.gateZ - skyUlt.fz * 2.0;
          const endX = skyUlt.ix;
          const endY = skyUlt.iy - 1.25; // embeds tip dramatically into crater/water!
          const endZ = skyUlt.iz;

          const curX = lerp(startX, endX, fallT);
          const curY = lerp(startY, endY, fallT);
          const curZ = lerp(startZ, endZ, fallT);

          // Align sword axis (+Y from tip to pommel) opposite flight vector (so tip points cleanly at impact!)
          _vDir.set(startX - endX, startY - endY, startZ - endZ);
          if (_vDir.lengthSq() > 1e-6) _vDir.normalize();
          else _vDir.set(0, 1, 0);
          _q0.setFromUnitVectors(_vUp, _vDir);
          _q1.setFromAxisAngle(_vUp, skyUlt.face);
          _q0.multiply(_q1);

          const dissolve = ut > SKY_ULT_HIT_TIME + 0.06 ? clamp((ut - (SKY_ULT_HIT_TIME + 0.06)) / 0.22, 0, 1) : 0;
          const swordScale = smoothstep(0.0, 0.14, du) * (1.0 + Math.exp(-((ut - SKY_ULT_HIT_TIME) * (ut - SKY_ULT_HIT_TIME)) / 0.008) * 0.14);

          colossalSwordMat.uniforms.uTime.value = t;
          colossalSwordMat.uniforms.uDissolve.value = dissolve;
          colossalSwordMat.uniforms.uHeat.value = 0.65 + 0.65 * du;
          colossalSwordMat.uniforms.uMaxRgb.value = skyUlt.maxRgb;
          colossalSwordMesh.position.set(curX, curY, curZ);
          colossalSwordMesh.quaternion.copy(_q0);
          colossalSwordMesh.scale.setScalar(Math.max(0.05, swordScale));
          colossalSwordMesh.visible = true;
          if (du < 1.0) colossalActive = 1;

          // Fiery helical comet trail & atmospheric re-entry Mach shock cone (0.54s -> 1.28s)
          if (ut < 1.28) {
            const cu = clamp((ut - 0.54) / 0.74, 0, 1);
            cometAuraMat.uniforms.uTime.value = t;
            cometAuraMat.uniforms.uProg.value = cu;
            cometAuraMat.uniforms.uMaxRgb.value = skyUlt.maxRgb;
            cometAuraMesh.position.set(curX, curY, curZ);
            cometAuraMesh.quaternion.copy(_q0);
            _q1.setFromAxisAngle(_vUp, ut * 8.5);
            cometAuraMesh.quaternion.multiply(_q1);
            cometAuraMesh.scale.setScalar(Math.max(0.05, swordScale));
            cometAuraMesh.visible = true;
          } else {
            cometAuraMesh.visible = false;
          }

          // Act 2 Crackling 3D Lightning Arcs leaping between descending Greatsword & Orbital Lances + Comet Stardust!
          if (ut < SKY_ULT_HIT_TIME) {
            skyUlt.boltAccum += dt;
            if (skyUlt.boltAccum >= (q === 0 ? 0.14 : 0.085)) {
              skyUlt.boltAccum = 0;
              const lanceIdx = Math.floor(rng() * ORBITAL_LANCE_COUNT);
              const l = lances[lanceIdx];
              const colA = skyUlt.isDeepWater ? 0x16a2e8 : 0x2ce8ff;
              const colB = skyUlt.isDeepWater ? 0x4cd6f8 : 0xffdc5a;
              if (l.active && l.t > l.delay) {
                const lProg = clamp((l.t - l.delay) / l.flightDur, 0, 1);
                const lf = Math.pow(lProg, 1.45);
                const lx = lerp(l.sx, l.ex, lf);
                const ly = lerp(l.sy, l.ey, lf);
                const lz = lerp(l.sz, l.ez, lf);
                spawnLightningArc(
                  curX + (rng() - 0.5) * 1.6, curY + 2.0 + rng() * 5.0, curZ + (rng() - 0.5) * 1.6,
                  lx, ly + 1.5, lz,
                  0.19, 1.15, colA, colB, skyUlt.maxRgb
                );
              } else {
                const a = rng() * TAU;
                spawnLightningArc(
                  curX, curY + 2.5, curZ,
                  curX + Math.cos(a) * 5.2, curY + 6.5, curZ + Math.sin(a) * 5.2,
                  0.18, 1.05, colA, colB, skyUlt.maxRgb
                );
              }
            }

            skyUlt.dustAccum += dt;
            if (skyUlt.dustAccum >= (q === 0 ? 0.06 : 0.032)) {
              skyUlt.dustAccum = 0;
              const dSp = q === 0 ? 2 : 4;
              for (let k = 0; k < dSp; k++) {
                const a = rng() * TAU;
                const rad = 1.2 + rng() * 2.8;
                spawnShard(
                  SHARD_TRAIL,
                  curX + Math.cos(a) * rad, curY + 1.0 + rng() * 6.5, curZ + Math.sin(a) * rad,
                  Math.cos(a) * (2.5 + rng() * 4.5), 4.5 + rng() * 6.0, Math.sin(a) * (2.5 + rng() * 4.5),
                  0.36 + rng() * 0.20, 0.34 + rng() * 0.40, skyUlt.iy + 0.1,
                  k % 2 === 0 ? (skyUlt.isDeepWater ? 0x22b8f0 : 0x38ecff) : (skyUlt.isDeepWater ? 0x62e0fc : 0xffdc5a),
                  skyUlt.maxRgb
                );
              }
            }
          }
        } else {
          colossalSwordMesh.visible = false;
          cometAuraMesh.visible = false;
        }

        // 2E. Act 3 Towering 48m Celestial Sky-Pillar Beam & 22m Supernova Shock-Dome (1.18s -> 2.05s)
        if (ut >= SKY_ULT_HIT_TIME) {
          const act3Dur = SKY_ULT_DURATION - SKY_ULT_HIT_TIME; // 0.87s
          const a3u = clamp((ut - SKY_ULT_HIT_TIME) / act3Dur, 0, 1);

          // 48m Celestial Sky-Pillar Beam
          skyPillarMat.uniforms.uTime.value = t;
          skyPillarMat.uniforms.uProg.value = a3u;
          const shootY = smoothstep(0.0, 0.10, a3u);
          const radProf = lerp(1.18, 0.24, smoothstep(0.22, 1.0, a3u)) * (0.92 + 0.08 * Math.sin(t * 42.0));
          skyPillarMesh.position.set(skyUlt.ix, skyUlt.iy - 0.5, skyUlt.iz);
          skyPillarMesh.rotation.set(0, skyUlt.face + a3u * 3.2, 0);
          skyPillarMesh.scale.set(Math.max(0.05, radProf), Math.max(0.05, shootY), Math.max(0.05, radProf));
          skyPillarMesh.visible = true;

          // Expanding 22m Cel-Ink Astral Supernova Shock-Dome (0.80s span -> dissolves cleanly before 2.05s)
          const domeU = (ut - SKY_ULT_HIT_TIME) / 0.80;
          if (domeU < 1.0) {
            supernovaDomeMat.uniforms.uTime.value = t;
            supernovaDomeMat.uniforms.uProg.value = domeU;
            const domeSc = lerp(2.2, 21.5, 1.0 - Math.pow(1.0 - domeU, 2.55));
            supernovaDomeMesh.position.set(skyUlt.ix, skyUlt.iy + 0.75, skyUlt.iz);
            supernovaDomeMesh.rotation.y = domeU * 1.45;
            supernovaDomeMesh.scale.set(domeSc, domeSc * 0.92, domeSc);
            supernovaDomeMesh.visible = true;
          } else {
            supernovaDomeMesh.visible = false;
          }
        }
      }
    }

    // --- 3. Orbital Celestial Star-Lances (6) + Aerial Sky-Rain Sword-Beams (5) (DC 7) ---
    let instLances = 0;
    let orbActive = 0;
    let rainLancesActive = 0;

    for (let i = 0; i < LANCE_POOL_MAX; i++) {
      const l = lances[i];
      if (!l.active) continue;
      l.t += dt;
      const totalDur = l.delay + l.flightDur + l.embedDur;
      if (l.t >= totalDur) {
        l.active = false;
        continue;
      }
      if (l.kind === 1) rainLancesActive++;
      if (l.t < l.delay) continue; // staggered launch delay

      const lt = l.t - l.delay;
      const fProg = clamp(lt / l.flightDur, 0, 1);

      if (fProg >= 1.0 && !l.impacted) {
        l.impacted = true;
        onLanceImpact(l);
      }

      if (l.kind === 0 && fProg < 1.0) orbActive++;

      const ease = Math.pow(fProg, l.kind === 0 ? 1.45 : 1.32);
      const curX = lerp(l.sx, l.ex, ease);
      const curY = lerp(l.sy, l.ey, ease) - (l.impacted ? 0.45 : 0);
      const curZ = lerp(l.sz, l.ez, ease);

      // Orient tip (local y=0) cleanly along flight direction toward target
      _vDir.set(l.sx - l.ex, l.sy - l.ey, l.sz - l.ez);
      if (_vDir.lengthSq() > 1e-6) _vDir.normalize();
      else _vDir.set(0, 1, 0);
      _q0.setFromUnitVectors(_vUp, _vDir);

      const pop = smoothstep(0.0, 0.14, fProg);
      const dissolve = l.impacted ? clamp((lt - l.flightDur) / Math.max(0.05, l.embedDur), 0, 1) : 0;
      const wSc = Math.max(0.05, l.length * 0.56 * l.thickness * (0.45 + 0.55 * pop));
      const lenSc = Math.max(0.05, l.length * (0.35 + 0.65 * pop));

      _v0.set(curX, curY, curZ);
      _s0.set(wSc, lenSc, wSc);
      _m0.compose(_v0, _q0, _s0);
      orbitalLanceInst.setMatrixAt(instLances, _m0);

      const p4 = instLances * 4;
      lanceParamBuf[p4]     = clamp(lt / (l.flightDur + l.embedDur), 0, 1);
      lanceParamBuf[p4 + 1] = l.seed;
      lanceParamBuf[p4 + 2] = dissolve;
      lanceParamBuf[p4 + 3] = l.maxRgb;

      const p3 = instLances * 3;
      lanceColABuf[p3] = l.rA; lanceColABuf[p3 + 1] = l.gA; lanceColABuf[p3 + 2] = l.bA;
      lanceColBBuf[p3] = l.rB; lanceColBBuf[p3 + 1] = l.gB; lanceColBBuf[p3 + 2] = l.bB;
      instLances++;
    }

    if (instLances > 0) {
      lanceMat.uniforms.uTime.value = t;
      orbitalLanceInst.count = instLances;
      orbitalLanceInst.instanceMatrix.needsUpdate = true;
      lanceParamAttr.needsUpdate = true;
      lanceColAAttr.needsUpdate = true;
      lanceColBAttr.needsUpdate = true;
      orbitalLanceInst.visible = true;
    } else {
      orbitalLanceInst.count = 0;
      orbitalLanceInst.visible = false;
    }

    activeMeteorsCount = colossalActive + orbActive;

    // --- 4. Instanced Shockwave Rings (DC 10) ---
    let activeRings = 0;
    for (let i = 0; i < SHOCK_RING_MAX; i++) {
      const sr = shockRings[i];
      if (!sr.active) continue;
      sr.t += dt;
      const ru = sr.t / sr.dur;
      if (ru >= 1.0) {
        sr.active = false;
        continue;
      }
      sr.ry += sr.spinRate * dt;
      const sc = lerp(sr.sc0, sr.sc1, 1.0 - Math.pow(1.0 - ru, 2.35));
      _v0.set(sr.ox, sr.oy, sr.oz);
      _e0.set(sr.rx, sr.ry, sr.rz, 'YXZ');
      _q0.setFromEuler(_e0);
      _s0.set(Math.max(0.05, sc), 1.0, Math.max(0.05, sc));
      _m0.compose(_v0, _q0, _s0);
      shockRingInst.setMatrixAt(activeRings, _m0);

      const p4 = activeRings * 4;
      ringParamBuf[p4]     = ru;
      ringParamBuf[p4 + 1] = sr.mode;
      ringParamBuf[p4 + 2] = sr.seed;
      ringParamBuf[p4 + 3] = sr.maxRgb;

      const p3 = activeRings * 3;
      ringColABuf[p3] = sr.rA; ringColABuf[p3 + 1] = sr.gA; ringColABuf[p3 + 2] = sr.bA;
      ringColBBuf[p3] = sr.rB; ringColBBuf[p3 + 1] = sr.gB; ringColBBuf[p3 + 2] = sr.bB;
      activeRings++;
    }
    if (activeRings > 0) {
      shockRingMat.uniforms.uTime.value = t;
      shockRingInst.count = activeRings;
      shockRingInst.instanceMatrix.needsUpdate = true;
      ringParamAttr.needsUpdate = true;
      ringColAAttr.needsUpdate = true;
      ringColBAttr.needsUpdate = true;
      shockRingInst.visible = true;
    } else {
      shockRingInst.count = 0;
      shockRingInst.visible = false;
    }

    // --- 5. Instanced 3D Forked Celestial Lightning Bolts (DC 11) ---
    let activeBolts = 0;
    for (let i = 0; i < LIGHTNING_MAX; i++) {
      const b = bolts[i];
      if (!b.active) continue;
      b.t += dt;
      const bu = b.t / b.dur;
      if (bu >= 1.0) {
        b.active = false;
        continue;
      }
      _vDir.set(b.bx - b.ax, b.by - b.ay, b.bz - b.az);
      const len = _vDir.length();
      if (len < 0.05 || !Number.isFinite(len)) {
        b.active = false;
        continue;
      }
      _vDir.multiplyScalar(1.0 / len);
      _q0.setFromUnitVectors(_vUp, _vDir);
      _q1.setFromAxisAngle(_vUp, b.twist);
      _q0.multiply(_q1);

      const wSc = Math.max(0.08, b.thickness * lerp(1.25, 0.35, bu));
      _v0.set(b.ax, b.ay, b.az);
      _s0.set(wSc, len, wSc);
      _m0.compose(_v0, _q0, _s0);
      lightningInst.setMatrixAt(activeBolts, _m0);

      const p4 = activeBolts * 4;
      boltParamBuf[p4]     = bu;
      boltParamBuf[p4 + 1] = b.seed;
      boltParamBuf[p4 + 2] = b.freq;
      boltParamBuf[p4 + 3] = b.maxRgb;

      const p3 = activeBolts * 3;
      boltColABuf[p3] = b.rA; boltColABuf[p3 + 1] = b.gA; boltColABuf[p3 + 2] = b.bA;
      boltColBBuf[p3] = b.rB; boltColBBuf[p3 + 1] = b.gB; boltColBBuf[p3 + 2] = b.bB;
      activeBolts++;
    }
    if (activeBolts > 0) {
      lightningMat.uniforms.uTime.value = t;
      lightningInst.count = activeBolts;
      lightningInst.instanceMatrix.needsUpdate = true;
      boltParamAttr.needsUpdate = true;
      boltColAAttr.needsUpdate = true;
      boltColBAttr.needsUpdate = true;
      lightningInst.visible = true;
    } else {
      lightningInst.count = 0;
      lightningInst.visible = false;
    }

    // --- 6. 120 Instanced Shooting Starlight Shards & Golden-Cyan Embers (DC 12) ---
    let activeShards = 0;
    const burstDrag = Math.exp(-1.75 * dt);
    const trailDrag = Math.exp(-2.8 * dt);

    for (let i = 0; i < SHARD_MAX; i++) {
      const st = sState[i];
      if (st === SHARD_IDLE) continue;
      sAge[i] += dt;
      const su = sAge[i] / sDur[i];
      if (su >= 1.0) {
        sState[i] = SHARD_IDLE;
        continue;
      }

      if (st === SHARD_BURST) {
        sVx[i] *= burstDrag;
        sVz[i] *= burstDrag;
        sVy[i] = sVy[i] * burstDrag - 16.5 * dt;
      } else {
        sVx[i] *= trailDrag;
        sVz[i] *= trailDrag;
        sVy[i] = sVy[i] * trailDrag + 1.5 * dt;
      }

      sX[i] += sVx[i] * dt;
      sY[i] += sVy[i] * dt;
      sZ[i] += sVz[i] * dt;

      if (sY[i] < sFloorY[i]) {
        sY[i] = sFloorY[i];
        sVy[i] = Math.abs(sVy[i]) * 0.38;
        sVx[i] *= 0.65;
        sVz[i] *= 0.65;
      }

      const spd = Math.hypot(sVx[i], sVy[i], sVz[i]);
      if (spd > 0.15) {
        _vDir.set(sVx[i] / spd, sVy[i] / spd, sVz[i] / spd);
        _q0.setFromUnitVectors(_vUp, _vDir);
      } else {
        _q0.identity();
      }

      const env = smoothstep(0.0, 0.08, su) * (1.0 - smoothstep(0.58, 1.0, su));
      const baseSz = Math.max(0.02, sSize[i] * (0.35 + 0.85 * env));
      const stretch = clamp(1.0 + spd * 0.12, 1.0, 3.6);

      _v0.set(sX[i], sY[i], sZ[i]);
      _s0.set(baseSz, baseSz * stretch, baseSz);
      _m0.compose(_v0, _q0, _s0);
      starShardInst.setMatrixAt(activeShards, _m0);

      const c4 = activeShards * 4;
      shardColBuf[c4]     = sR[i];
      shardColBuf[c4 + 1] = sG[i];
      shardColBuf[c4 + 2] = sB[i];
      shardColBuf[c4 + 3] = env * 0.94;

      const m2 = activeShards * 2;
      shardMetaBuf[m2]     = sPhase[i];
      shardMetaBuf[m2 + 1] = sMaxRgb[i];
      activeShards++;
    }
    if (activeShards > 0) {
      starShardMat.uniforms.uTime.value = t;
      starShardInst.count = activeShards;
      starShardInst.instanceMatrix.needsUpdate = true;
      shardColAttr.needsUpdate = true;
      shardMetaAttr.needsUpdate = true;
      starShardInst.visible = true;
    } else {
      starShardInst.count = 0;
      starShardInst.visible = false;
    }

    // --- 7. Staggered Sky-Rain Ground Scorch / Water Crest & Impact Flares (DC 13) ---
    let activeImpacts = 0;
    for (let i = 0; i < RAIN_IMPACT_MAX; i++) {
      const m = rainImpacts[i];
      if (!m.active) continue;
      m.t += dt;
      const mu = m.t / m.dur;
      if (mu >= 1.0) {
        m.active = false;
        continue;
      }
      _v0.set(m.ox, m.oy, m.oz);
      _e0.set(0, m.yaw, 0, 'YXZ');
      _q0.setFromEuler(_e0);
      const scXZ = Math.max(0.05, m.sc * lerp(0.55, 1.18, smoothstep(0.0, 0.25, mu)));
      const scY = Math.max(0.05, m.sc * lerp(1.35, 0.55, smoothstep(0.15, 1.0, mu)));
      _s0.set(scXZ, scY, scXZ);
      _m0.compose(_v0, _q0, _s0);
      rainImpactInst.setMatrixAt(activeImpacts, _m0);

      const p4 = activeImpacts * 4;
      impParamBuf[p4]     = mu;
      impParamBuf[p4 + 1] = m.seed;
      impParamBuf[p4 + 2] = m.isWater;
      impParamBuf[p4 + 3] = m.maxRgb;

      const p3 = activeImpacts * 3;
      impColABuf[p3] = m.rA; impColABuf[p3 + 1] = m.gA; impColABuf[p3 + 2] = m.bA;
      impColBBuf[p3] = m.rB; impColBBuf[p3 + 1] = m.gB; impColBBuf[p3 + 2] = m.bB;
      activeImpacts++;
    }
    if (activeImpacts > 0) {
      rainImpactMat.uniforms.uTime.value = t;
      rainImpactInst.count = activeImpacts;
      rainImpactInst.instanceMatrix.needsUpdate = true;
      impParamAttr.needsUpdate = true;
      impColAAttr.needsUpdate = true;
      impColBAttr.needsUpdate = true;
      rainImpactInst.visible = true;
    } else {
      rainImpactInst.count = 0;
      rainImpactInst.visible = false;
    }

    activeRainCount = Math.max(rainLancesActive, activeImpacts);

    // --- 8. Dynamic Detonation Bounce PointLight (0 DC, strictly off when idle) ---
    if (lightState.active) {
      lightState.t += dt;
      const lu = lightState.t / lightState.dur;
      if (lu >= 1.0) {
        lightState.active = false;
        blastLight.intensity = 0;
        blastLight.visible = false;
      } else {
        blastLight.intensity = lightState.peak * Math.pow(1.0 - lu, 1.85);
        blastLight.visible = true;
      }
    }
  }

  function getActiveStats() {
    let activeDrawCalls = 0;
    for (let i = 0; i < pooledMeshes.length; i++) {
      if (pooledMeshes[i].visible) activeDrawCalls++;
    }
    return {
      activeDrawCalls,
      skyUltActive: skyUlt.active,
      meteorsActive: activeMeteorsCount,
      rainActive: activeRainCount > 0,
      rainCount: activeRainCount,
      glintActive: bladeGlint.active
    };
  }

  function dispose() {
    if (disposed) return;
    disposed = true;
    for (let i = 0; i < disposableGeos.length; i++) disposableGeos[i].dispose();
    for (let i = 0; i < disposableMats.length; i++) disposableMats[i].dispose();
    disposableGeos.length = 0;
    disposableMats.length = 0;
    pooledMeshes.length = 0;
    blastLight.intensity = 0;
    blastLight.visible = false;
    if (root.parent) root.parent.remove(root);
    skyUlt.active = false;
    bladeGlint.active = false;
    activeMeteorsCount = 0;
    activeRainCount = 0;
  }

  return {
    triggerSkyUlt,
    triggerSkyRain,
    triggerBladeGlint,
    update,
    dispose,
    getActiveStats,
    SKY_ULT_DURATION,
    SKY_ULT_HIT_TIME
  };
}
