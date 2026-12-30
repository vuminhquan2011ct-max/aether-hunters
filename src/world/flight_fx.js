/* ===== KAITO LUMINOUS AETHER WINGS & SKY SLIPSTREAM VFX ENGINE =====
 * Genshin Impact x ufotable anime-movie grade 3D Free Flight VFX for Aether Hunters (Three.js r170).
 * Self-contained ES module; zero external runtime dependencies beyond ctx.THREE.
 *
 * Locked ES Export Contract:
 *   export function createFlightFX(ctx)
 *   ctx = { THREE, scene, hero, getVRM, P, S, burst }
 *   returns {
 *     onTakeoff(pos),
 *     onLand(pos),
 *     onBoostStart(pos, dir),
 *     update(dt, t, state),   // state = { flying, boost, alt, speed, climbRate, turnRate, wFly, wFlyMove, wFlyBoost }
 *     dispose(),
 *     getActiveStats()        // returns { activeDrawCalls, wingsVisible, feathersActive, ribbonsActive }
 *   }
 *
 * Engineering Guarantees:
 *   - Dynamic back-mount to BOTH VRM (VRM0 & VRM1 via invSc/sgn on upperChest/chest) & Procedural Kaito (hero.chest)
 *     with ZERO gap & ZERO 1-frame lag, plus clean fallback for headless Node Three.js tests.
 *   - 0 draw calls when idle (every mesh/InstancedMesh visible = false when grounded & after transient decay).
 *   - Peak <= 10 draw calls during simultaneous flight + takeoff + boost + ribbons + feathers + needles.
 *   - Windows ANGLE/D3D11 WebGL2 safe: 0 unguarded GLSL pow() (always pow(max(b, 0.0001), e)),
 *     every shader RGB strictly sub-bloom clamped <= 1.04 (vs UnrealBloomPass threshold 1.08), zero NaNs.
 *   - 100% zero per-frame GC allocations (all scratch vectors, quaternions, matrices, colors, typed arrays pre-allocated).
 */

const TAU = Math.PI * 2;
const RIBBON_SEGS = 24;
const MAX_FEATHERS = 48;
const MAX_NEEDLES = 36;
const TAKEOFF_DUR = 0.85;
const MACH_DUR = 0.45;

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
 * 1. ANGLE/D3D11-SAFE CEL-INK ANIME GLSL SHADERS (SUB-BLOOM <= 1.04)
 * ============================================================================ */

const GLSL_COMMON = `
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
  float a = 0.55;
  for (int i = 0; i < 3; i++) {
    v += a * vnoise(p);
    p = p * 2.08 + vec2(11.7, 6.3);
    a *= 0.48;
  }
  return v;
}
`;

// 1A. Sculpted Luminous Aether Wing Shader (Feathers + Gilded Spar + Inner Energy Webbing)
const WING_VERT = `
attribute vec4 aMeta; // x=partType (0=feather,1=goldSpar,2=web), y=featherRank(0..1), z=sideCurve(-1..1), w=seed

uniform float uTime;
uniform float uUnfurl;
uniform float uBoost;
uniform float uSpeedNorm;
uniform float uFlapPhase;

varying vec2 vUv;
varying vec4 vMeta;
varying vec3 vWorldNorm;
varying vec3 vViewDir;

void main() {
  vUv = uv;
  vMeta = aMeta;

  vec3 pos = position;
  float partType = aMeta.x;
  float rank = aMeta.y;
  float seed = aMeta.w;

  // Aero-elastic feather tip shimmer & boost slipstream flex (only on blades & webbing)
  if (partType < 0.5 || partType > 1.5) {
    float tipFlex = smoothstep(0.28, 1.0, uv.y);
    float freq = 5.4 + uSpeedNorm * 8.2 + uBoost * 7.5;
    float flutter = sin(uTime * freq - uv.y * 5.2 + seed * 6.2831853 + uFlapPhase);
    float amp = (0.012 + uSpeedNorm * 0.022 + uBoost * 0.016) * tipFlex;
    pos.z += flutter * amp - uBoost * tipFlex * 0.065;
    pos.y += cos(uTime * (freq * 0.72) + rank * 3.8 + seed * 4.0) * amp * 0.55;
  }

  vec4 wp = modelMatrix * vec4(pos, 1.0);
  vec3 wn = mat3(modelMatrix) * normal;
  float wnLen = length(wn);
  vWorldNorm = wnLen > 0.0001 ? (wn / wnLen) : vec3(0.0, 1.0, 0.0);

  vec3 vd = cameraPosition - wp.xyz;
  float vdLen = length(vd);
  vViewDir = vdLen > 0.0001 ? (vd / vdLen) : vec3(0.0, 0.0, 1.0);

  gl_Position = projectionMatrix * viewMatrix * wp;
}
`;

const WING_FRAG = `
${GLSL_COMMON}

uniform float uTime;
uniform float uUnfurl;
uniform float uBoost;
uniform float uAlpha;

varying vec2 vUv;
varying vec4 vMeta;
varying vec3 vWorldNorm;
varying vec3 vViewDir;

void main() {
  float partType = vMeta.x;
  float rank = vMeta.y;
  float sideCurve = vMeta.z;
  float seed = vMeta.w;
  float absEdge = clamp(abs(sideCurve), 0.0, 1.0);

  // Staggered anime unfurl reveal (upper primary pinions flash open slightly ahead of lower plumes)
  float stagger = rank * 0.24;
  float revealPos = clamp((uUnfurl * 1.32 - stagger) / 0.88, 0.0, 1.15);
  float revealMask = smoothstep(vUv.y - 0.14, vUv.y + 0.04, revealPos);
  if (partType < 0.5 || partType > 1.5) {
    if (revealMask < 0.01) discard;
  }

  vec3 n = gl_FrontFacing ? vWorldNorm : -vWorldNorm;
  float nLen = length(n);
  n = nLen > 0.0001 ? (n / nLen) : vec3(0.0, 1.0, 0.0);
  float ndv = clamp(abs(dot(n, vViewDir)), 0.0, 1.0);
  float fres = safePow(1.0 - ndv, 2.25);

  vec3 lightDir = normalize(vec3(0.45, 0.82, 0.36));
  float ndl = dot(n, lightDir) * 0.5 + 0.5;
  float celBand = smoothstep(0.42, 0.54, ndl);

  vec3 col = vec3(0.0);
  float alpha = 1.0;

  if (partType > 0.5 && partType < 1.5) {
    // Gilded Aether Leading-Edge Wing Spar & Feather Clasps
    vec3 goldShadow = vec3(0.40, 0.21, 0.045);
    vec3 goldLit = vec3(0.86, 0.64, 0.16);
    vec3 goldSpec = vec3(1.02, 0.94, 0.64);
    vec3 inkCol = vec3(0.03, 0.045, 0.14);

    col = mix(goldShadow, goldLit, celBand);
    float ridgeSpec = smoothstep(0.55, 0.92, 1.0 - absEdge) * (0.45 + 0.55 * fres);
    col = mix(col, goldSpec, ridgeSpec * 0.55);
    // Subtle cyan Aether inlay groove down center of gold spar
    float inlay = (1.0 - smoothstep(0.0, 0.18, absEdge)) * smoothstep(0.08, 0.86, vUv.y);
    col = mix(col, vec3(0.18, 0.86, 0.96), inlay * (0.55 + uBoost * 0.35));
    // Crisp dark indigo cel-ink edge
    float edgeInk = smoothstep(0.76, 0.95, absEdge);
    col = mix(col, inkCol, edgeInk * 0.82);
    alpha = smoothstep(0.0, 0.25, uUnfurl) * uAlpha;
  } else if (partType >= 1.5) {
    // Delicate Inner Luminous Aether Energy Webbing
    float wave = fbm(vec2(vUv.x * 5.0 + seed * 3.0, vUv.y * 6.0 - uTime * 2.4));
    vec3 webDeep = vec3(0.04, 0.32, 0.72);
    vec3 webBright = mix(vec3(0.14, 0.78, 0.90), vec3(0.68, 0.86, 0.82), uBoost * 0.40);
    col = mix(webDeep, webBright, smoothstep(0.25, 0.85, wave + fres * 0.35));
    float laceEdge = smoothstep(0.70, 0.98, vUv.y);
    col = mix(col, vec3(0.92, 0.98, 1.02), laceEdge * 0.45);
    float fadeOut = (1.0 - smoothstep(0.72, 1.0, vUv.y)) * smoothstep(0.0, 0.16, vUv.y);
    alpha = (0.28 + 0.24 * wave + 0.14 * fres) * fadeOut * revealMask * uAlpha;
  } else {
    // Sculpted Crystal-Feather Blade (Genshin / ufotable sub-bloom cel-ink palette)
    vec3 rootCobalt = vec3(0.028, 0.22, 0.66);
    vec3 midCerulean = vec3(0.045, 0.58, 0.86);
    vec3 tipTurquoise = vec3(0.15, 0.82, 0.89);

    // Rich root -> mid -> tip cyan-cerulean-turquoise body (strictly <= 0.90 linear RGB!)
    vec3 bodyCol = mix(rootCobalt, midCerulean, smoothstep(0.04, 0.56, vUv.y));
    bodyCol = mix(bodyCol, tipTurquoise, smoothstep(0.50, 0.96, vUv.y));
    // Subtle 2-step cel highlight across 3D faceted blade
    bodyCol *= mix(0.82, 1.03, celBand * 0.65 + (1.0 - absEdge) * 0.35);
    bodyCol = min(bodyCol, vec3(0.90));

    // Flowing anime Aether energy ripple & V-shaped crystal feather barbs
    float barbCoord = vUv.y * 16.0 - absEdge * 4.2;
    float barbWave = 0.5 + 0.5 * sin(barbCoord * 3.14159 - uTime * 3.8 + seed * 6.28318);
    float barbLines = smoothstep(0.72, 0.96, barbWave) * (1.0 - smoothstep(0.68, 0.92, absEdge));
    float energyPulse = 0.5 + 0.5 * sin(vUv.y * 8.0 - uTime * (4.6 + uBoost * 5.2) + rank * 2.5);

    // Luminous central rachis vein & gilded boost resonance (strictly <= 1.04!)
    float rachis = (1.0 - smoothstep(0.03, 0.14, absEdge)) * (1.0 - smoothstep(0.84, 0.99, vUv.y));
    vec3 veinCol = mix(vec3(0.88, 0.98, 1.04), vec3(1.04, 0.94, 0.64), uBoost * 0.72 + (1.0 - vUv.y) * 0.22);

    col = bodyCol;
    col = mix(col, veinCol, clamp(rachis * (0.76 + 0.22 * energyPulse), 0.0, 0.94));
    col = mix(col, mix(vec3(0.58, 0.92, 0.98), vec3(1.00, 0.90, 0.62), uBoost * 0.58), barbLines * (0.28 + 0.16 * energyPulse));

    // Soft grazing crystal Fresnel sheen
    col += mix(vec3(0.08, 0.20, 0.26), vec3(0.24, 0.20, 0.08), uBoost) * fres * 0.68;

    // Leading unfurl flash line during wing materialization
    float revealEdge = smoothstep(0.0, 0.10, revealMask) * (1.0 - smoothstep(0.65, 1.0, revealMask));
    col = mix(col, vec3(1.02, 0.96, 0.72), revealEdge * 0.85);

    // Crisp midnight-indigo ufotable cel-ink outer edge contour
    float edgeInk = max(
      smoothstep(0.76, 0.93, absEdge),
      smoothstep(0.91, 0.985, vUv.y)
    );
    vec3 inkCol = vec3(0.025, 0.045, 0.16);
    col = mix(col, inkCol, edgeInk * 0.86);

    // Crisp opaque core tapering cleanly at outer tip and feathered edge
    float edgeSoft = 1.0 - smoothstep(0.94, 1.0, absEdge);
    float tipSoft = 1.0 - smoothstep(0.97, 1.0, vUv.y);
    alpha = (0.78 + 0.18 * (1.0 - absEdge) + 0.04 * edgeInk) * edgeSoft * tipSoft * revealMask * uAlpha;
  }

  col = clamp(col, vec3(0.0), vec3(1.04));
  alpha = clamp(alpha, 0.0, 0.96);
  if (alpha < 0.01) discard;
  gl_FragColor = vec4(col, alpha);
}
`;

// 1B. Gilded Spinal Bracket + Glowing Aether Diamond Core Shader
const SPINE_VERT = `
attribute vec4 aMeta; // x=partType (0=goldBracket, 1=diamondCore), y=edgeFactor
varying vec2 vUv;
varying vec4 vMeta;
varying vec3 vWorldNorm;
varying vec3 vViewDir;

void main() {
  vUv = uv;
  vMeta = aMeta;
  vec4 wp = modelMatrix * vec4(position, 1.0);
  vec3 wn = mat3(modelMatrix) * normal;
  float wnLen = length(wn);
  vWorldNorm = wnLen > 0.0001 ? (wn / wnLen) : vec3(0.0, 0.0, -1.0);
  vec3 vd = cameraPosition - wp.xyz;
  float vdLen = length(vd);
  vViewDir = vdLen > 0.0001 ? (vd / vdLen) : vec3(0.0, 0.0, 1.0);
  gl_Position = projectionMatrix * viewMatrix * wp;
}
`;

const SPINE_FRAG = `
${GLSL_COMMON}

uniform float uTime;
uniform float uBoost;
uniform float uAlpha;

varying vec2 vUv;
varying vec4 vMeta;
varying vec3 vWorldNorm;
varying vec3 vViewDir;

void main() {
  vec3 n = gl_FrontFacing ? vWorldNorm : -vWorldNorm;
  float nLen = length(n);
  n = nLen > 0.0001 ? (n / nLen) : vec3(0.0, 0.0, -1.0);
  float ndv = clamp(abs(dot(n, vViewDir)), 0.0, 1.0);
  float fres = safePow(1.0 - ndv, 2.2);
  vec3 lightDir = normalize(vec3(0.35, 0.85, 0.38));
  float cel = smoothstep(0.38, 0.56, dot(n, lightDir) * 0.5 + 0.5);

  vec3 col;
  if (vMeta.x > 0.5) {
    // Glowing Aether Diamond Core
    float pulse = 0.5 + 0.5 * sin(uTime * (3.8 + uBoost * 5.0));
    vec3 gemBase = mix(vec3(0.10, 0.72, 0.94), vec3(0.96, 0.78, 0.28), uBoost * 0.55);
    vec3 gemCore = mix(vec3(0.86, 0.98, 1.04), vec3(1.04, 0.98, 0.74), uBoost * 0.65);
    col = mix(gemBase, gemCore, clamp(ndv * 0.65 + pulse * 0.30, 0.0, 1.0));
    col = mix(col, vec3(0.04, 0.14, 0.42), fres * 0.65);
  } else {
    // Gilded Spinal Clasp Bracket
    vec3 gDark = vec3(0.38, 0.20, 0.045);
    vec3 gLit = vec3(0.88, 0.66, 0.18);
    vec3 gSpec = vec3(1.02, 0.94, 0.66);
    col = mix(gDark, gLit, cel);
    col = mix(col, gSpec, smoothstep(0.62, 0.92, ndv) * 0.45);
    col = mix(col, vec3(0.03, 0.045, 0.14), smoothstep(0.62, 0.94, fres) * 0.78);
  }

  col = clamp(col, vec3(0.0), vec3(1.04));
  float alpha = clamp(uAlpha, 0.0, 1.0);
  if (alpha < 0.01) discard;
  gl_FragColor = vec4(col, alpha);
}
`;

// 1C. Takeoff Updraft Geometric Aether Rune Ring Shader
const BASIC_VERT = `
varying vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}
`;

const RUNE_FRAG = `
${GLSL_COMMON}

uniform float uTime;
uniform float uProg; // 0..1

varying vec2 vUv;

void main() {
  vec2 p = vUv * 2.0 - 1.0;
  float r = length(p);
  if (r > 1.0) discard;

  float ang = (r > 0.0001) ? atan(p.y, p.x) : 0.0;
  float rotA = ang + uTime * 2.2 + uProg * 2.4;
  float rotB = ang - uTime * 3.1 - uProg * 1.8;

  // Outer double sacred circle & inner ring
  float outerBand = smoothstep(0.84, 0.89, r) * (1.0 - smoothstep(0.93, 0.98, r));
  float midBand = smoothstep(0.56, 0.60, r) * (1.0 - smoothstep(0.63, 0.67, r));
  float innerBand = smoothstep(0.24, 0.27, r) * (1.0 - smoothstep(0.30, 0.33, r));

  // 8-pointed Aether wind-compass star
  float star8 = cos(rotA * 4.0);
  float star8Alt = cos((rotA + 0.392699) * 4.0);
  float starRadius = 0.56 + 0.28 * abs(star8);
  float starLine = (1.0 - smoothstep(0.018, 0.052, abs(r - starRadius))) * step(0.28, r);
  float starInnerLine = (1.0 - smoothstep(0.015, 0.042, abs(r - (0.34 + 0.16 * abs(star8Alt))))) * step(0.18, r);

  // Rotating runic glyph dashes between mid & outer circles
  float glyphZone = smoothstep(0.66, 0.70, r) * (1.0 - smoothstep(0.80, 0.84, r));
  float glyphTicks = smoothstep(0.25, 0.75, sin(rotB * 16.0)) * smoothstep(0.1, 0.6, cos(rotB * 8.0 + 0.6));
  float glyphs = glyphZone * glyphTicks;

  // Swirling wind spiral arcs
  float spiralWave = sin(ang * 3.0 - r * 11.0 + uTime * 8.0);
  float windSpiral = smoothstep(0.55, 0.95, spiralWave) * smoothstep(0.15, 0.45, r) * (1.0 - smoothstep(0.75, 0.98, r));

  float goldMask = clamp(outerBand + midBand * 0.85 + glyphs * 0.90 + starInnerLine * 0.65, 0.0, 1.0);
  float cyanMask = clamp(starLine + innerBand + windSpiral * 0.75, 0.0, 1.0);
  float totalShape = clamp(goldMask + cyanMask, 0.0, 1.0);

  // Soft radial energy wash behind runes
  float radialWash = (1.0 - smoothstep(0.18, 0.96, r)) * (0.20 + 0.14 * windSpiral);

  // Envelope: punchy appear -> smooth fade
  float env = smoothstep(0.0, 0.12, uProg) * (1.0 - smoothstep(0.55, 1.0, uProg));
  float alpha = clamp((totalShape * 0.88 + radialWash) * env, 0.0, 0.92);
  if (alpha < 0.01) discard;

  vec3 cyanCol = vec3(0.12, 0.78, 0.94);
  vec3 goldCol = vec3(0.98, 0.82, 0.34);
  vec3 coreWhite = vec3(0.96, 1.02, 1.04);
  vec3 inkCol = vec3(0.03, 0.06, 0.18);

  vec3 col = mix(cyanCol, goldCol, clamp(goldMask / max(totalShape, 0.001), 0.0, 1.0));
  col = mix(col, coreWhite, smoothstep(0.75, 1.0, totalShape) * 0.45);
  // Crisp cel-ink rim around outer ring
  float inkRim = smoothstep(0.92, 0.97, r) * (1.0 - smoothstep(0.97, 1.0, r));
  col = mix(col, inkCol, inkRim * 0.75);

  col = clamp(col, vec3(0.0), vec3(1.04));
  gl_FragColor = vec4(col, alpha);
}
`;

// 1D. Takeoff Ascending Swirling Wind Spiral Ribbon Shader
const SPIRAL_FRAG = `
${GLSL_COMMON}

uniform float uTime;
uniform float uProg;

varying vec2 vUv; // x=across ribbon (0..1), y=along ascending helix (0..1)

void main() {
  float across = abs(vUv.x * 2.0 - 1.0);
  float ribbonShape = 1.0 - smoothstep(0.72, 1.0, across);

  // Ascending travel window rising from bottom to top over takeoff duration
  float head = clamp(uProg * 1.45, 0.0, 1.25);
  float tail = clamp(uProg * 1.45 - 0.68, -0.2, 1.05);
  float travelMask = smoothstep(tail - 0.12, tail + 0.16, vUv.y) * (1.0 - smoothstep(head - 0.16, head + 0.06, vUv.y));

  float streak = fbm(vec2(vUv.x * 3.0, vUv.y * 9.0 - uTime * 9.5));
  float env = smoothstep(0.0, 0.10, uProg) * (1.0 - smoothstep(0.62, 1.0, uProg));
  float alpha = ribbonShape * travelMask * (0.45 + 0.55 * streak) * env * 0.86;
  if (alpha < 0.01) discard;

  vec3 deepCyan = vec3(0.06, 0.56, 0.88);
  vec3 paleIce = vec3(0.86, 0.98, 1.02);
  vec3 goldThread = vec3(0.98, 0.86, 0.42);
  vec3 inkEdge = vec3(0.03, 0.06, 0.18);

  vec3 col = mix(deepCyan, paleIce, (1.0 - across) * 0.72 + streak * 0.25);
  float thread = 1.0 - smoothstep(0.04, 0.16, abs(vUv.x - 0.5));
  col = mix(col, goldThread, thread * 0.42);
  float edgeInk = smoothstep(0.62, 0.86, across);
  col = mix(col, inkEdge, edgeInk * 0.78);

  col = clamp(col, vec3(0.0), vec3(1.02));
  gl_FragColor = vec4(col, clamp(alpha, 0.0, 0.90));
}
`;

// 1E. Supersonic Sky-Boost Mach Shock-Cone Ring Shader
const MACH_FRAG = `
${GLSL_COMMON}

uniform float uTime;
uniform float uProg; // 0..1

varying vec2 vUv; // x=angle (0..1), y=cone front-lip (0) to trailing skirt (1)

void main() {
  float theta = vUv.x * 6.2831853;
  float streakN = fbm(vec2(vUv.x * 18.0 + uTime * 2.5, vUv.y * 5.0 - uProg * 6.0));
  float speedLines = smoothstep(0.35, 0.88, 0.5 + 0.5 * sin(theta * 24.0 + streakN * 3.2));

  // Crisp compressed vapor lip at leading edge (y ~ 0.14), trailing pressure streaks toward y = 1
  float frontLip = smoothstep(0.0, 0.12, vUv.y) * (1.0 - smoothstep(0.18, 0.42, vUv.y));
  float skirt = smoothstep(0.06, 0.22, vUv.y) * (1.0 - smoothstep(0.45, 1.0, vUv.y)) * (0.35 + 0.65 * speedLines);

  float env = smoothstep(0.0, 0.08, uProg) * (1.0 - smoothstep(0.32, 1.0, uProg));
  float shape = clamp(frontLip * 0.95 + skirt * 0.62, 0.0, 1.0);
  float alpha = shape * env * 0.92;
  if (alpha < 0.01) discard;

  vec3 cyanAero = vec3(0.10, 0.72, 0.92);
  vec3 goldShock = vec3(1.00, 0.90, 0.52);
  vec3 iceWhite = vec3(0.96, 1.02, 1.04);
  vec3 inkCol = vec3(0.03, 0.06, 0.18);

  vec3 col = mix(cyanAero, iceWhite, frontLip * 0.80);
  col = mix(col, goldShock, speedLines * (1.0 - vUv.y) * 0.42);
  // Crisp ufotable cel-ink outer rim right at shock front & skirt edge
  float inkRim = smoothstep(0.02, 0.08, vUv.y) * (1.0 - smoothstep(0.09, 0.15, vUv.y));
  col = mix(col, inkCol, inkRim * 0.72);

  col = clamp(col, vec3(0.0), vec3(1.04));
  gl_FragColor = vec4(col, clamp(alpha, 0.0, 0.92));
}
`;

// 1F. Wingtip Contrail Ribbon Shader (Pre-allocated Ring-Buffer BufferGeometry)
const RIBBON_VERT = `
attribute float aTailFade;
varying vec2 vUv;
varying float vTailFade;

void main() {
  vUv = uv;
  vTailFade = aTailFade;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}
`;

const RIBBON_FRAG = `
${GLSL_COMMON}

uniform float uTime;
uniform float uBoost;
uniform float uAlpha;

varying vec2 vUv; // x=across width (0..1), y=0 (newest tip) -> 1 (oldest tail)
varying float vTailFade;

void main() {
  float across = abs(vUv.x * 2.0 - 1.0);
  float wisp = vnoise(vec2(vUv.x * 3.0, vUv.y * 8.0 - uTime * 9.0));

  // Delicate wispy anime air-streamline ribbon (never blocks chase camera!)
  float coreBand = 1.0 - smoothstep(0.08, 0.46, across);
  float edgeMask = 1.0 - smoothstep(0.66, 1.0, across);
  float headFade = smoothstep(0.0, 0.08, vUv.y);
  float tailFade = (1.0 - smoothstep(0.24, 1.0, vUv.y)) * vTailFade;

  float alpha = edgeMask * headFade * tailFade * (0.34 + 0.34 * coreBand + 0.14 * wisp) * uAlpha;
  if (alpha < 0.008) discard;

  vec3 outerCyan = vec3(0.08, 0.64, 0.90);
  vec3 coreCol = mix(vec3(0.76, 0.92, 0.96), vec3(0.96, 0.88, 0.56), uBoost * 0.68);
  vec3 inkCol = vec3(0.04, 0.10, 0.24);

  vec3 col = mix(outerCyan, coreCol, coreBand);
  float inkEdge = smoothstep(0.62, 0.88, across);
  col = mix(col, inkCol, inkEdge * 0.22);

  col = clamp(col, vec3(0.0), vec3(0.94));
  gl_FragColor = vec4(col, clamp(alpha, 0.0, mix(0.42, 0.58, uBoost)));
}
`;

// 1G. Instanced Drifting Luminous Aether Feathers Shader
const FEATHER_INST_VERT = `
attribute vec4 aInstParam; // x=ageFrac(0..1), y=seed, z=boostMix, w=brightness
varying vec2 vUv;
varying vec4 vParam;

void main() {
  vUv = uv;
  vParam = aInstParam;
  #ifdef USE_INSTANCING
    gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(position, 1.0);
  #else
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  #endif
}
`;

const FEATHER_INST_FRAG = `
${GLSL_COMMON}

uniform float uTime;

varying vec2 vUv; // x=across (0..1), y=root..tip (0..1)
varying vec4 vParam;

void main() {
  float age = clamp(vParam.x, 0.0, 1.0);
  float seed = vParam.y;
  float boostMix = clamp(vParam.z, 0.0, 1.0);
  float bright = clamp(vParam.w, 0.5, 1.1);

  float across = abs(vUv.x * 2.0 - 1.0);
  float env = smoothstep(0.0, 0.12, age) * (1.0 - smoothstep(0.58, 1.0, age));
  float shimmer = 0.84 + 0.16 * sin(uTime * 8.5 + seed * 19.0);

  vec3 baseCol = mix(vec3(0.05, 0.56, 0.88), vec3(0.18, 0.82, 0.90), vUv.y);
  vec3 veinCol = mix(vec3(0.90, 0.99, 1.04), vec3(1.04, 0.93, 0.58), boostMix * 0.70);
  vec3 inkCol = vec3(0.03, 0.05, 0.16);

  float vein = 1.0 - smoothstep(0.04, 0.18, across);
  vec3 col = mix(baseCol, veinCol, vein * 0.85) * shimmer * bright;
  float edgeInk = smoothstep(0.70, 0.92, across);
  col = mix(col, inkCol, edgeInk * 0.82);

  float alpha = (1.0 - smoothstep(0.90, 1.0, across)) * env * 0.92;
  if (alpha < 0.01) discard;

  col = clamp(col, vec3(0.0), vec3(1.04));
  gl_FragColor = vec4(col, clamp(alpha, 0.0, 0.94));
}
`;

// 1H. Instanced Velocity-Aligned Air Slipstream Wind Needles Shader
const NEEDLE_INST_VERT = `
attribute vec4 aInstParam; // x=ageFrac(0..1), y=seed, z=boostMix, w=alphaScale
varying vec2 vUv;
varying vec4 vParam;

void main() {
  vUv = uv;
  vParam = aInstParam;
  #ifdef USE_INSTANCING
    gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(position, 1.0);
  #else
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  #endif
}
`;

const NEEDLE_INST_FRAG = `
${GLSL_COMMON}

varying vec2 vUv; // x=circumference, y=0..1 tail-to-head
varying vec4 vParam;

void main() {
  float age = clamp(vParam.x, 0.0, 1.0);
  float boostMix = clamp(vParam.z, 0.0, 1.0);
  float alphaScale = clamp(vParam.w, 0.0, 1.0);

  float lengthMask = smoothstep(0.0, 0.25, vUv.y) * (1.0 - smoothstep(0.75, 1.0, vUv.y));
  float env = smoothstep(0.0, 0.16, age) * (1.0 - smoothstep(0.42, 1.0, age));
  float alpha = lengthMask * env * alphaScale * 0.78;
  if (alpha < 0.01) discard;

  vec3 cyanStreak = vec3(0.24, 0.82, 0.96);
  vec3 goldStreak = vec3(1.00, 0.92, 0.62);
  vec3 inkCol = vec3(0.04, 0.09, 0.22);

  vec3 col = mix(cyanStreak, vec3(0.94, 1.01, 1.04), smoothstep(0.35, 0.82, vUv.y));
  col = mix(col, goldStreak, boostMix * 0.55);
  float endInk = (1.0 - smoothstep(0.08, 0.24, vUv.y));
  col = mix(col, inkCol, endInk * 0.45);

  col = clamp(col, vec3(0.0), vec3(1.02));
  gl_FragColor = vec4(col, clamp(alpha, 0.0, 0.86));
}
`;

/* ============================================================================
 * 2. SCULPTED 3D PROCEDURAL GEOMETRY BUILDERS (ZERO EXTERNAL DEPS)
 * ============================================================================ */

function sanitizeGeometryNormals(geo) {
  geo.computeVertexNormals();
  const nrm = geo.getAttribute('normal');
  if (!nrm) return geo;
  const arr = nrm.array;
  for (let i = 0; i < arr.length; i += 3) {
    const nx = arr[i];
    const ny = arr[i + 1];
    const nz = arr[i + 2];
    const len = Math.hypot(nx, ny, nz);
    if (!Number.isFinite(len) || len < 1e-5) {
      arr[i] = 0;
      arr[i + 1] = 1;
      arr[i + 2] = 0;
    } else {
      arr[i] = nx / len;
      arr[i + 1] = ny / len;
      arr[i + 2] = nz / len;
    }
  }
  nrm.needsUpdate = true;
  return geo;
}

/**
 * Merge plain indexed/non-indexed sub-parts ({ pos, uv, meta, idx }) into 1 BufferGeometry.
 */
function finalizeMergedGeometry(THREE, acc) {
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(acc.pos), 3));
  geo.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(acc.uv), 2));
  geo.setAttribute('aMeta', new THREE.BufferAttribute(new Float32Array(acc.meta), 4));
  geo.setIndex(acc.idx);
  return sanitizeGeometryNormals(geo);
}

/**
 * Append a sculpted 3D diamond-section tapered feather blade into accumulator `acc`.
 * Local wing space: side * +X = span outward, +Y = up, -Z = back behind Kaito.
 */
function appendFeatherBlade(acc, side, cfg) {
  const segs = cfg.segs || 12;
  const baseVert = acc.pos.length / 3;
  const {
    rx, ry, rz,
    cx, cy, cz,
    tx, ty, tz,
    maxW, maxT,
    partType, rank, seed,
    chordTilt
  } = cfg;

  // Evaluate quadratic Bezier spine point & tangent
  const evalP = (v, out) => {
    const iv = 1 - v;
    const x = iv * iv * rx + 2 * iv * v * cx + v * v * tx;
    const y = iv * iv * ry + 2 * iv * v * cy + v * v * ty;
    const z = iv * iv * rz + 2 * iv * v * cz + v * v * tz;
    // Graceful anime upturned falcon-tip flick on final 25%
    const tipFlick = Math.pow(Math.max(v - 0.72, 0) / 0.28, 2.0) * (cfg.tipFlick || 0.055);
    out[0] = side * x;
    out[1] = y + tipFlick;
    out[2] = z - tipFlick * 0.35;
  };

  const pCur = [0, 0, 0];
  const pPrev = [0, 0, 0];
  const pNext = [0, 0, 0];
  const ringStride = 5; // 0:lead(-1), 1:frontRidge(0), 2:trail(+1), 3:backRidge(0), 4:leadWrap(-1)

  for (let i = 0; i <= segs; i++) {
    const v = i / segs;
    evalP(v, pCur);
    evalP(Math.max(0, v - 0.02), pPrev);
    evalP(Math.min(1, v + 0.02), pNext);

    // Tangent along blade
    let txv = pNext[0] - pPrev[0];
    let tyv = pNext[1] - pPrev[1];
    let tzv = pNext[2] - pPrev[2];
    const tLen = Math.hypot(txv, tyv, tzv) || 1;
    txv /= tLen; tyv /= tLen; tzv /= tLen;

    // Reference normal roughly pointing toward Kaito's back (-Z) tilted slightly by chordTilt
    const refX = 0;
    const refY = Math.sin(chordTilt || 0.22);
    const refZ = -Math.cos(chordTilt || 0.22);

    // Blade chord width axis = normalize(cross(T, ref)) -> points downward-back in wing plane
    let wx = tyv * refZ - tzv * refY;
    let wy = tzv * refX - txv * refZ;
    let wz = txv * refY - tyv * refX;
    let wLen = Math.hypot(wx, wy, wz);
    if (wLen < 1e-4) {
      wx = 0; wy = -1; wz = 0; wLen = 1;
    } else {
      wx /= wLen; wy /= wLen; wz /= wLen;
    }
    // Keep chord consistently oriented so leading edge is upper/forward on both wings
    if (side < 0) {
      wx = -wx; wy = -wy; wz = -wz;
    }

    // Thickness axis = normalize(cross(W, T))
    let nx = wy * tzv - wz * tyv;
    let ny = wz * txv - wx * tzv;
    let nz = wx * tyv - wy * txv;
    const nLen = Math.hypot(nx, ny, nz) || 1;
    nx /= nLen; ny /= nLen; nz /= nLen;

    // Tapered anime crystal-sword-feather silhouette profile
    const swell = Math.sin(Math.pow(clamp(v, 0.0001, 1), 0.68) * Math.PI);
    // Subtle stylized stepped notch at v ~ 0.72
    const notch = 1.0 - 0.14 * Math.exp(-Math.pow((v - 0.73) / 0.065, 2.0));
    const rootStub = 0.26 * (1.0 - smoothstep(0.0, 0.18, v));
    const tipPinch = 1.0 - smoothstep(0.86, 1.0, v);
    const w = maxW * clamp((swell * 0.94 + rootStub) * notch, 0.0, 1.0) * (0.04 + 0.96 * tipPinch);
    const th = maxT * (0.28 + 0.72 * swell) * (0.12 + 0.88 * tipPinch);

    // Asymmetric airfoil-feather chord (sharper leading edge 36%, sweeping trailing vane 64%)
    const leadW = -0.36 * w;
    const trailW = 0.64 * w;
    const camber = 0.14 * th;

    const ringPts = [
      [pCur[0] + wx * leadW, pCur[1] + wy * leadW, pCur[2] + wz * leadW, 0.0, -1.0],
      [pCur[0] + nx * (th + camber), pCur[1] + ny * (th + camber), pCur[2] + nz * (th + camber), 0.5, 0.0],
      [pCur[0] + wx * trailW, pCur[1] + wy * trailW, pCur[2] + wz * trailW, 1.0, 1.0],
      [pCur[0] - nx * (th * 0.82), pCur[1] - ny * (th * 0.82), pCur[2] - nz * (th * 0.82), 0.5, 0.0],
      [pCur[0] + wx * leadW, pCur[1] + wy * leadW, pCur[2] + wz * leadW, 0.0, -1.0]
    ];

    for (let k = 0; k < ringStride; k++) {
      const pt = ringPts[k];
      acc.pos.push(pt[0], pt[1], pt[2]);
      acc.uv.push(pt[3], v);
      acc.meta.push(partType, rank, pt[4], seed);
    }
  }

  // Stitch diamond tube triangles with consistent outward winding
  for (let i = 0; i < segs; i++) {
    const r0 = baseVert + i * ringStride;
    const r1 = baseVert + (i + 1) * ringStride;
    for (let k = 0; k < ringStride - 1; k++) {
      const a = r0 + k;
      const b = r0 + k + 1;
      const c = r1 + k;
      const d = r1 + k + 1;
      if (side > 0) {
        acc.idx.push(a, c, b, b, c, d);
      } else {
        acc.idx.push(a, b, c, b, d, c);
      }
    }
  }
}

/**
 * Append inner translucent scalloped energy membrane bridging the inner 46% of adjacent feathers.
 */
function appendEnergyWeb(acc, side, bladeA, bladeB, rank, seed) {
  const segs = 7;
  const baseVert = acc.pos.length / 3;
  const maxSpan = 0.48;

  const evalSpine = (cfg, v, out) => {
    const iv = 1 - v;
    out[0] = side * (iv * iv * cfg.rx + 2 * iv * v * cfg.cx + v * v * cfg.tx);
    out[1] = iv * iv * cfg.ry + 2 * iv * v * cfg.cy + v * v * cfg.ty;
    out[2] = iv * iv * cfg.rz + 2 * iv * v * cfg.cz + v * v * cfg.tz;
  };

  const pA = [0, 0, 0];
  const pB = [0, 0, 0];

  for (let i = 0; i <= segs; i++) {
    const t = i / segs;
    const v = 0.06 + t * maxSpan;
    evalSpine(bladeA, v, pA);
    evalSpine(bladeB, v * 0.96, pB);

    // Mid point pushed slightly back for graceful concave scalloped arch
    const mx = (pA[0] + pB[0]) * 0.5;
    const my = (pA[1] + pB[1]) * 0.5;
    const mz = (pA[2] + pB[2]) * 0.5 - 0.015 * Math.sin(t * Math.PI);

    acc.pos.push(pA[0], pA[1], pA[2]);
    acc.uv.push(0.0, t);
    acc.meta.push(2.0, rank, -1.0, seed);

    acc.pos.push(mx, my, mz);
    acc.uv.push(0.5, t);
    acc.meta.push(2.0, rank, 0.0, seed);

    acc.pos.push(pB[0], pB[1], pB[2]);
    acc.uv.push(1.0, t);
    acc.meta.push(2.0, rank, 1.0, seed);
  }

  for (let i = 0; i < segs; i++) {
    const r0 = baseVert + i * 3;
    const r1 = baseVert + (i + 1) * 3;
    for (let k = 0; k < 2; k++) {
      const a = r0 + k;
      const b = r0 + k + 1;
      const c = r1 + k;
      const d = r1 + k + 1;
      if (side > 0) {
        acc.idx.push(a, c, b, b, c, d);
      } else {
        acc.idx.push(a, b, c, b, d, c);
      }
    }
  }
}

/**
 * Build ONE complete sculpted Luminous Aether Wing (merged 1 BufferGeometry = 1 Draw Call!):
 *   - 6 arched primary & secondary crystal-feather blades (~1.38m + 0.075m pivot = ~1.455m per side)
 *   - Sculpted gilded leading-edge structural arch spar + stepped shoulder feather clasp
 *   - Translucent inner Aether energy webbing between inner feather roots
 * Returns { geometry, tipLocal: [x, y, z] } where tipLocal is the exact Blade 0 tip for wingtip contrails.
 */
function buildWingGeometry(THREE, side) {
  const acc = { pos: [], uv: [], meta: [], idx: [] };

  // 6 sculpted arched primary & secondary crystal-feather blades (~1.45m span per side -> ~2.9m live wingspan!)
  const blades = [
    // 0: Longest primary upper sweeping pinion (~1.42m + 0.075m pivot -> ~2.9m majestic live wingspan!)
    {
      rx: 0.05, ry: 0.08, rz: -0.015,
      cx: 0.70, cy: 0.52, cz: -0.10,
      tx: 1.42, ty: 0.36, tz: -0.22,
      maxW: 0.165, maxT: 0.020, tipFlick: 0.068, chordTilt: 0.16,
      partType: 0.0, rank: 0.00, seed: 0.11, segs: 14
    },
    // 1: 2nd Primary Pinion
    {
      rx: 0.06, ry: 0.04, rz: -0.02,
      cx: 0.63, cy: 0.30, cz: -0.10,
      tx: 1.28, ty: 0.10, tz: -0.20,
      maxW: 0.150, maxT: 0.018, tipFlick: 0.056, chordTilt: 0.20,
      partType: 0.0, rank: 0.18, seed: 0.27, segs: 13
    },
    // 2: 3rd Primary Pinion
    {
      rx: 0.06, ry: -0.01, rz: -0.02,
      cx: 0.55, cy: 0.08, cz: -0.09,
      tx: 1.09, ty: -0.12, tz: -0.18,
      maxW: 0.138, maxT: 0.017, tipFlick: 0.044, chordTilt: 0.24,
      partType: 0.0, rank: 0.36, seed: 0.43, segs: 12
    },
    // 3: Upper Secondary Feather
    {
      rx: 0.05, ry: -0.05, rz: -0.02,
      cx: 0.45, cy: -0.12, cz: -0.08,
      tx: 0.89, ty: -0.32, tz: -0.15,
      maxW: 0.124, maxT: 0.015, tipFlick: 0.034, chordTilt: 0.28,
      partType: 0.0, rank: 0.56, seed: 0.61, segs: 11
    },
    // 4: Mid Secondary Feather
    {
      rx: 0.04, ry: -0.09, rz: -0.018,
      cx: 0.34, cy: -0.28, cz: -0.07,
      tx: 0.70, ty: -0.48, tz: -0.13,
      maxW: 0.108, maxT: 0.014, tipFlick: 0.026, chordTilt: 0.30,
      partType: 0.0, rank: 0.78, seed: 0.79, segs: 10
    },
    // 5: Lower Tail Plume
    {
      rx: 0.03, ry: -0.12, rz: -0.015,
      cx: 0.24, cy: -0.40, cz: -0.06,
      tx: 0.50, ty: -0.60, tz: -0.10,
      maxW: 0.094, maxT: 0.012, tipFlick: 0.020, chordTilt: 0.32,
      partType: 0.0, rank: 1.00, seed: 0.93, segs: 9
    }
  ];

  for (let i = 0; i < blades.length; i++) {
    appendFeatherBlade(acc, side, blades[i]);
  }

  // Gilded Leading-Edge Structural Wing Spar arching cleanly over upper pinion roots
  appendFeatherBlade(acc, side, {
    rx: 0.00, ry: 0.05, rz: -0.005,
    cx: 0.34, cy: 0.36, cz: -0.05,
    tx: 0.74, ty: 0.42, tz: -0.11,
    maxW: 0.064, maxT: 0.022, tipFlick: 0.02, chordTilt: 0.10,
    partType: 1.0, rank: 0.0, seed: 0.05, segs: 10
  });

  // Secondary lower golden collar-filigree rib framing the wing root
  appendFeatherBlade(acc, side, {
    rx: 0.00, ry: -0.02, rz: -0.006,
    cx: 0.18, cy: -0.04, cz: -0.045,
    tx: 0.36, ty: -0.22, tz: -0.095,
    maxW: 0.044, maxT: 0.016, tipFlick: 0.0, chordTilt: 0.25,
    partType: 1.0, rank: 0.2, seed: 0.15, segs: 8
  });

  // Subtle translucent inner energy webbing between adjacent feather roots
  for (let i = 0; i < 4; i++) {
    appendEnergyWeb(acc, side, blades[i], blades[i + 1], i * 0.22, 0.2 + i * 0.19);
  }

  const b0 = blades[0];
  const tipLocal = [
    side * b0.tx,
    b0.ty + b0.tipFlick,
    b0.tz - b0.tipFlick * 0.35
  ];

  return {
    geometry: finalizeMergedGeometry(THREE, acc),
    tipLocal
  };
}

/**
 * Append a faceted 3D prism/octahedron sub-part into accumulator `acc`.
 */
function appendFacetedDiamond(acc, cx, cy, cz, sx, sy, sz, partType) {
  const base = acc.pos.length / 3;
  const pts = [
    [0, 1, 0],     // 0: top
    [0, -1, 0],    // 1: bottom
    [1, 0, 0],     // 2: +x
    [-1, 0, 0],    // 3: -x
    [0, 0, 1],     // 4: +z
    [0, 0, -1]     // 5: -z
  ];
  for (let i = 0; i < pts.length; i++) {
    acc.pos.push(cx + pts[i][0] * sx, cy + pts[i][1] * sy, cz + pts[i][2] * sz);
    acc.uv.push(0.5 + pts[i][0] * 0.5, 0.5 + pts[i][1] * 0.5);
    acc.meta.push(partType, 0, 0, 0);
  }
  const faces = [
    [0, 4, 2], [0, 2, 5], [0, 5, 3], [0, 3, 4],
    [1, 2, 4], [1, 5, 2], [1, 3, 5], [1, 4, 3]
  ];
  for (let i = 0; i < faces.length; i++) {
    acc.idx.push(base + faces[i][0], base + faces[i][1], base + faces[i][2]);
  }
}

/**
 * Build Gilded Aether Spinal Bracket + Glowing Central Diamond Core (1 Draw Call).
 */
function buildSpineCoreGeometry(THREE) {
  const acc = { pos: [], uv: [], meta: [], idx: [] };

  // Central gilded spine chevron harness
  appendFacetedDiamond(acc, 0, 0.01, -0.016, 0.088, 0.135, 0.026, 0.0);
  // Twin curved upper gilded shoulder-blade horns
  appendFacetedDiamond(acc, 0.072, 0.068, -0.022, 0.068, 0.032, 0.020, 0.0);
  appendFacetedDiamond(acc, -0.072, 0.068, -0.022, 0.068, 0.032, 0.020, 0.0);
  // Lower gilded spine tail drop
  appendFacetedDiamond(acc, 0, -0.105, -0.018, 0.036, 0.078, 0.018, 0.0);
  // Faceted Luminous Aether Diamond Core mounted proudly on the back clasp
  appendFacetedDiamond(acc, 0, 0.018, -0.036, 0.044, 0.068, 0.028, 1.0);

  return finalizeMergedGeometry(THREE, acc);
}

/**
 * Build Takeoff Ascending 3-Ribbon Helical Wind Spiral Geometry (1 Draw Call).
 */
function buildWindSpiralGeometry(THREE) {
  const acc = { pos: [], uv: [], meta: [], idx: [] };
  const ribbons = 3;
  const segs = 28;

  for (let r = 0; r < ribbons; r++) {
    const baseAngle = (r / ribbons) * TAU;
    const baseVert = acc.pos.length / 3;
    for (let i = 0; i <= segs; i++) {
      const v = i / segs;
      const ang = baseAngle + v * TAU * 1.45;
      const radius = 0.68 + v * 1.15 + Math.sin(v * Math.PI) * 0.28;
      const y = v * 3.35;
      const halfH = (0.16 + 0.14 * Math.sin(v * Math.PI)) * (1.0 - 0.35 * v);
      const ca = Math.cos(ang);
      const sa = Math.sin(ang);

      // Ribbon tilts slightly outward as it ascends
      const xIn = ca * (radius - halfH * 0.35);
      const zIn = sa * (radius - halfH * 0.35);
      const xOut = ca * (radius + halfH * 0.35);
      const zOut = sa * (radius + halfH * 0.35);

      acc.pos.push(xIn, y - halfH, zIn);
      acc.uv.push(0.0, v);
      acc.meta.push(0, r / ribbons, -1, r);

      acc.pos.push(xOut, y + halfH, zOut);
      acc.uv.push(1.0, v);
      acc.meta.push(0, r / ribbons, 1, r);
    }

    for (let i = 0; i < segs; i++) {
      const a = baseVert + i * 2;
      const b = a + 1;
      const c = a + 2;
      const d = a + 3;
      acc.idx.push(a, c, b, b, c, d);
    }
  }

  return finalizeMergedGeometry(THREE, acc);
}

/**
 * Build Supersonic Mach Shock-Cone Ring Geometry aligned along +Z (1 Draw Call).
 * Leading edge at z = +0.22, flared aerodynamic cone skirt trailing to z = -1.25.
 */
function buildMachConeGeometry(THREE) {
  const radSegs = 36;
  const lenSegs = 8;
  const pos = [];
  const uv = [];
  const idx = [];

  for (let j = 0; j <= lenSegs; j++) {
    const v = j / lenSegs; // 0 = compressed front shock lip, 1 = flared trailing skirt
    const radius = 0.58 + Math.pow(v, 0.78) * 1.38;
    const z = 0.26 - v * 1.55;
    for (let i = 0; i <= radSegs; i++) {
      const u = i / radSegs;
      const ang = u * TAU;
      pos.push(Math.cos(ang) * radius, Math.sin(ang) * radius, z);
      uv.push(u, v);
    }
  }

  const stride = radSegs + 1;
  for (let j = 0; j < lenSegs; j++) {
    for (let i = 0; i < radSegs; i++) {
      const a = j * stride + i;
      const b = a + 1;
      const c = a + stride;
      const d = c + 1;
      idx.push(a, c, b, b, c, d);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(pos), 3));
  geo.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(uv), 2));
  geo.setIndex(idx);
  return sanitizeGeometryNormals(geo);
}

/**
 * Build Sculpted 3D Drifting Diamond-Feather Blade Geometry for featherInst.
 */
function buildSingleFeatherGeometry(THREE) {
  const segs = 6;
  const pos = [];
  const uv = [];
  const idx = [];

  for (let i = 0; i <= segs; i++) {
    const v = i / segs;
    const y = (v - 0.5) * 0.28;
    const swell = Math.sin(Math.pow(clamp(v, 0.0001, 1), 0.75) * Math.PI);
    const w = 0.044 * swell;
    const archZ = Math.sin(v * Math.PI) * 0.026;
    const ridgeZ = 0.009 * swell;

    // 3 vertices across: left edge, raised center rachis, right edge
    pos.push(-w, y, archZ);
    uv.push(0.0, v);

    pos.push(0.0, y, archZ + ridgeZ);
    uv.push(0.5, v);

    pos.push(w, y, archZ);
    uv.push(1.0, v);
  }

  for (let i = 0; i < segs; i++) {
    const r0 = i * 3;
    const r1 = (i + 1) * 3;
    idx.push(
      r0, r1, r0 + 1,
      r0 + 1, r1, r1 + 1,
      r0 + 1, r1 + 1, r0 + 2,
      r0 + 2, r1 + 1, r1 + 2
    );
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(pos), 3));
  geo.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(uv), 2));
  geo.setIndex(idx);
  return sanitizeGeometryNormals(geo);
}

/**
 * Build Sleek Velocity-Aligned Slipstream Wind Needle Geometry (aligned along +Z) for needleInst.
 */
function buildWindNeedleGeometry(THREE) {
  const radSegs = 4; // Crisp diamond-section aero needle (low vertex count, readable from every angle!)
  const lenSegs = 5;
  const pos = [];
  const uv = [];
  const idx = [];

  for (let j = 0; j <= lenSegs; j++) {
    const v = j / lenSegs;
    const z = (v - 0.5) * 1.55;
    const rad = 0.022 * Math.sin(v * Math.PI);
    for (let i = 0; i <= radSegs; i++) {
      const u = i / radSegs;
      const ang = u * TAU;
      pos.push(Math.cos(ang) * rad, Math.sin(ang) * rad, z);
      uv.push(u, v);
    }
  }

  const stride = radSegs + 1;
  for (let j = 0; j < lenSegs; j++) {
    for (let i = 0; i < radSegs; i++) {
      const a = j * stride + i;
      const b = a + 1;
      const c = a + stride;
      const d = c + 1;
      idx.push(a, c, b, b, c, d);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(pos), 3));
  geo.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(uv), 2));
  geo.setIndex(idx);
  return sanitizeGeometryNormals(geo);
}

/**
 * Build Pre-Allocated 24-Segment Ring-Buffer Contrail Ribbon Mesh (Zero GC).
 */
function createContrailRibbon(THREE, mat) {
  const vertCount = RIBBON_SEGS * 2;
  const posArr = new Float32Array(vertCount * 3);
  const uvArr = new Float32Array(vertCount * 2);
  const fadeArr = new Float32Array(vertCount);
  const idx = [];

  for (let i = 0; i < RIBBON_SEGS; i++) {
    const v = i / (RIBBON_SEGS - 1);
    uvArr[i * 4] = 0;
    uvArr[i * 4 + 1] = v;
    uvArr[i * 4 + 2] = 1;
    uvArr[i * 4 + 3] = v;
    fadeArr[i * 2] = 1;
    fadeArr[i * 2 + 1] = 1;
  }
  for (let i = 0; i < RIBBON_SEGS - 1; i++) {
    const a = i * 2;
    const b = a + 1;
    const c = a + 2;
    const d = a + 3;
    idx.push(a, b, c, b, d, c);
  }

  const geo = new THREE.BufferGeometry();
  const posAttr = new THREE.BufferAttribute(posArr, 3);
  const fadeAttr = new THREE.BufferAttribute(fadeArr, 1);
  if (typeof posAttr.setUsage === 'function' && THREE.DynamicDrawUsage !== undefined) {
    posAttr.setUsage(THREE.DynamicDrawUsage);
    fadeAttr.setUsage(THREE.DynamicDrawUsage);
  }
  geo.setAttribute('position', posAttr);
  geo.setAttribute('uv', new THREE.BufferAttribute(uvArr, 2));
  geo.setAttribute('aTailFade', fadeAttr);
  geo.setIndex(idx);

  const mesh = new THREE.Mesh(geo, mat);
  mesh.frustumCulled = false;
  mesh.renderOrder = 26;
  mesh.visible = false;

  return {
    mesh,
    geo,
    posAttr,
    fadeAttr,
    posArr,
    fadeArr,
    // Ring buffer stores (px, py, pz, sx, sy, sz, halfWidth, fade) -> 8 floats per slot
    ring: new Float32Array(RIBBON_SEGS * 8),
    times: new Float32Array(RIBBON_SEGS),
    head: 0,
    count: 0,
    alpha: 0,
    sampleAcc: 0,
    lastX: 0,
    lastY: 0,
    lastZ: 0,
    hasLast: false
  };
}

/* ============================================================================
 * 3. MAIN EXPORTED FLIGHT VFX CONTROLLER: createFlightFX(ctx)
 * ============================================================================ */

export function createFlightFX(ctx = {}) {
  const { THREE, scene, hero, getVRM, P, S, burst } = ctx;
  if (!THREE || !scene) {
    const emptyStats = { activeDrawCalls: 0, wingsVisible: false, feathersActive: 0, ribbonsActive: 0 };
    return {
      onTakeoff() {},
      onLand() {},
      onBoostStart() {},
      update() {},
      dispose() {},
      getActiveStats() { return emptyStats; }
    };
  }

  const rnd = makeRng(20261214);
  let disposed = false;

  // Quality preset helper (0 = Low, 1 = Medium, 2 = High/Ultra)
  const getQuality = () => {
    const p = S && Number.isFinite(S.preset) ? S.preset : 2;
    return clamp(Math.round(p), 0, 2);
  };

  /* --------------------------------------------------------------------------
   * 3A. BACK-MOUNTED DUAL SCULPTED LUMINOUS AETHER WINGS (3 MESHES MAX)
   * -------------------------------------------------------------------------- */
  const wingRig = new THREE.Group();
  wingRig.name = 'aetherWingRig';
  wingRig.visible = false;

  // Shared Wing ShaderMaterial (left & right share uniforms; 2 wing meshes + 1 spine core = 3 DC)
  const wingMat = new THREE.ShaderMaterial({
    vertexShader: WING_VERT,
    fragmentShader: WING_FRAG,
    uniforms: {
      uTime: { value: 0 },
      uUnfurl: { value: 0 },
      uBoost: { value: 0 },
      uSpeedNorm: { value: 0 },
      uFlapPhase: { value: 0 },
      uAlpha: { value: 0 }
    },
    transparent: true,
    depthWrite: false,
    depthTest: true,
    side: THREE.DoubleSide,
    blending: THREE.NormalBlending
  });

  const spineMat = new THREE.ShaderMaterial({
    vertexShader: SPINE_VERT,
    fragmentShader: SPINE_FRAG,
    uniforms: {
      uTime: { value: 0 },
      uBoost: { value: 0 },
      uAlpha: { value: 0 }
    },
    transparent: true,
    depthWrite: true,
    depthTest: true,
    side: THREE.DoubleSide,
    blending: THREE.NormalBlending
  });

  const spineGeo = buildSpineCoreGeometry(THREE);
  const spineCoreMesh = new THREE.Mesh(spineGeo, spineMat);
  spineCoreMesh.frustumCulled = false;
  spineCoreMesh.renderOrder = 22;
  spineCoreMesh.visible = false;
  wingRig.add(spineCoreMesh);

  // Left wing pivot (+X left shoulder) & Right wing pivot (-X right shoulder)
  const leftPivot = new THREE.Group();
  leftPivot.position.set(0.075, 0.025, -0.022);
  wingRig.add(leftPivot);

  const rightPivot = new THREE.Group();
  rightPivot.position.set(-0.075, 0.025, -0.022);
  wingRig.add(rightPivot);

  const leftBuilt = buildWingGeometry(THREE, 1);
  const rightBuilt = buildWingGeometry(THREE, -1);

  const leftWingMesh = new THREE.Mesh(leftBuilt.geometry, wingMat);
  leftWingMesh.frustumCulled = false;
  leftWingMesh.renderOrder = 24;
  leftWingMesh.visible = false;
  leftPivot.add(leftWingMesh);

  const rightWingMesh = new THREE.Mesh(rightBuilt.geometry, wingMat);
  rightWingMesh.frustumCulled = false;
  rightWingMesh.renderOrder = 24;
  rightWingMesh.visible = false;
  rightPivot.add(rightWingMesh);

  // Exact world-space wingtip markers for zero-lag contrail ribbons & feather spawns
  const leftTipMarker = new THREE.Object3D();
  leftTipMarker.position.set(leftBuilt.tipLocal[0], leftBuilt.tipLocal[1], leftBuilt.tipLocal[2]);
  leftPivot.add(leftTipMarker);

  const rightTipMarker = new THREE.Object3D();
  rightTipMarker.position.set(rightBuilt.tipLocal[0], rightBuilt.tipLocal[1], rightBuilt.tipLocal[2]);
  rightPivot.add(rightTipMarker);

  // Secondary mid-wingtip markers to derive crisp ribbon side vectors
  const leftMidMarker = new THREE.Object3D();
  leftMidMarker.position.set(leftBuilt.tipLocal[0] * 0.72, leftBuilt.tipLocal[1] - 0.16, leftBuilt.tipLocal[2] + 0.08);
  leftPivot.add(leftMidMarker);

  const rightMidMarker = new THREE.Object3D();
  rightMidMarker.position.set(rightBuilt.tipLocal[0] * 0.72, rightBuilt.tipLocal[1] - 0.16, rightBuilt.tipLocal[2] + 0.08);
  rightPivot.add(rightMidMarker);

  // Fallback world anchor used ONLY if hero is absent (e.g. standalone headless tests)
  const fallbackMount = new THREE.Group();
  fallbackMount.visible = true;
  let fallbackAdded = false;

  /**
   * Dynamically mount wingRig to active Kaito skeleton (VRM0, VRM1, Procedural, or fallback)
   * with ZERO gap & ZERO 1-frame lag.
   */
  function syncWingMount() {
    const V = typeof getVRM === 'function' ? getVRM() : null;
    const useVRM = !!(V && hero && hero.vrmWrap && hero.vrmWrap.visible);
    let targetMount = null;

    if (useVRM) {
      const chestBone = V.hb && (V.hb.upperChest || V.hb.chest);
      if (chestBone) {
        if (!V.wingMount) {
          const wm = new THREE.Group();
          wm.name = 'vrmAetherWingMount';
          const invSc = 1 / (V.sc || 1);
          const sgn = V.sgn != null ? V.sgn : (V.isV0 === false ? -1 : 1);
          const yBack = V.hb.upperChest ? 0.085 : 0.20;
          // Exact back-axis match to V.backSwordMount (locomotion.js L711-722) & scarfMount (HTML L2437-2448):
          // VRM0 (sgn=+1, scene rotated PI): bone +Z is Kaito's back; rotateY(PI) aligns local -Z to back!
          // VRM1 (sgn=-1, unrotated): bone -Z is Kaito's back; rotateY(0) keeps local -Z to back!
          wm.position.set(0, yBack * invSc, 0.128 * sgn * invSc);
          wm.rotation.set(0, sgn > 0 ? Math.PI : 0, 0);
          wm.scale.setScalar(invSc);
          chestBone.add(wm);
          V.wingMount = wm;
        }
        targetMount = V.wingMount;
      }
    } else if (hero && hero.chest && (!hero.procRoot || hero.procRoot.visible !== false)) {
      if (!hero.procWingMount) {
        const pm = new THREE.Group();
        pm.name = 'procAetherWingMount';
        // Procedural Kaito chest faces +Z, back is -Z
        pm.position.set(0, 0.18, -0.14);
        pm.rotation.set(0, 0, 0);
        hero.chest.add(pm);
        hero.procWingMount = pm;
      }
      targetMount = hero.procWingMount;
    } else if (hero && hero.root) {
      if (!hero.fallbackWingMount) {
        const fm = new THREE.Group();
        fm.position.set(0, 1.32, -0.14);
        hero.root.add(fm);
        hero.fallbackWingMount = fm;
      }
      targetMount = hero.fallbackWingMount;
    }

    if (!targetMount) {
      if (!fallbackAdded) {
        scene.add(fallbackMount);
        fallbackAdded = true;
      }
      if (P && P.pos) {
        fallbackMount.position.set(
          safeNum(P.pos.x, 0),
          safeNum(P.pos.y, 0) + 1.32,
          safeNum(P.pos.z, 0)
        );
      }
      fallbackMount.rotation.set(0, safeNum(P && P.face, 0), 0);
      targetMount = fallbackMount;
    }

    if (wingRig.parent !== targetMount && typeof targetMount.add === 'function') {
      targetMount.add(wingRig);
      wingRig.position.set(0, 0, 0);
      wingRig.rotation.set(0, 0, 0);
      wingRig.scale.set(1, 1, 1);
    }
  }

  /* --------------------------------------------------------------------------
   * 3B. TAKEOFF UPDRAFT RUNE RING & ASCENDING WIND SPIRAL (2 MESHES MAX)
   * -------------------------------------------------------------------------- */
  const runeGeo = new THREE.PlaneGeometry(5.2, 5.2, 1, 1);
  runeGeo.rotateX(-Math.PI / 2);
  const runeMat = new THREE.ShaderMaterial({
    vertexShader: BASIC_VERT,
    fragmentShader: RUNE_FRAG,
    uniforms: {
      uTime: { value: 0 },
      uProg: { value: 0 }
    },
    transparent: true,
    depthWrite: false,
    depthTest: true,
    side: THREE.DoubleSide,
    blending: THREE.NormalBlending
  });
  const takeoffRuneMesh = new THREE.Mesh(runeGeo, runeMat);
  takeoffRuneMesh.frustumCulled = false;
  takeoffRuneMesh.renderOrder = 20;
  takeoffRuneMesh.visible = false;
  scene.add(takeoffRuneMesh);

  const spiralGeo = buildWindSpiralGeometry(THREE);
  const spiralMat = new THREE.ShaderMaterial({
    vertexShader: BASIC_VERT,
    fragmentShader: SPIRAL_FRAG,
    uniforms: {
      uTime: { value: 0 },
      uProg: { value: 0 }
    },
    transparent: true,
    depthWrite: false,
    depthTest: true,
    side: THREE.DoubleSide,
    blending: THREE.NormalBlending
  });
  const takeoffSpiralMesh = new THREE.Mesh(spiralGeo, spiralMat);
  takeoffSpiralMesh.frustumCulled = false;
  takeoffSpiralMesh.renderOrder = 23;
  takeoffSpiralMesh.visible = false;
  scene.add(takeoffSpiralMesh);

  /* --------------------------------------------------------------------------
   * 3C. SUPERSONIC SKY-BOOST MACH RING & DUAL CONTRAIL RIBBONS (3 MESHES MAX)
   * -------------------------------------------------------------------------- */
  const machGeo = buildMachConeGeometry(THREE);
  const machMat = new THREE.ShaderMaterial({
    vertexShader: BASIC_VERT,
    fragmentShader: MACH_FRAG,
    uniforms: {
      uTime: { value: 0 },
      uProg: { value: 0 }
    },
    transparent: true,
    depthWrite: false,
    depthTest: true,
    side: THREE.DoubleSide,
    blending: THREE.NormalBlending
  });
  const machRingMesh = new THREE.Mesh(machGeo, machMat);
  machRingMesh.frustumCulled = false;
  machRingMesh.renderOrder = 27;
  machRingMesh.visible = false;
  scene.add(machRingMesh);

  const ribbonMat = new THREE.ShaderMaterial({
    vertexShader: RIBBON_VERT,
    fragmentShader: RIBBON_FRAG,
    uniforms: {
      uTime: { value: 0 },
      uBoost: { value: 0 },
      uAlpha: { value: 0 }
    },
    transparent: true,
    depthWrite: false,
    depthTest: true,
    side: THREE.DoubleSide,
    blending: THREE.NormalBlending
  });

  const leftRibbon = createContrailRibbon(THREE, ribbonMat);
  const rightRibbon = createContrailRibbon(THREE, ribbonMat);
  scene.add(leftRibbon.mesh);
  scene.add(rightRibbon.mesh);

  /* --------------------------------------------------------------------------
   * 3D. INSTANCED LUMINOUS FEATHERS (48) & VELOCITY WIND NEEDLES (36) (2 DC)
   * -------------------------------------------------------------------------- */
  const featherGeo = buildSingleFeatherGeometry(THREE);
  const featherParamArr = new Float32Array(MAX_FEATHERS * 4);
  const featherParamAttr = new THREE.InstancedBufferAttribute(featherParamArr, 4);
  if (typeof featherParamAttr.setUsage === 'function' && THREE.DynamicDrawUsage !== undefined) {
    featherParamAttr.setUsage(THREE.DynamicDrawUsage);
  }
  featherGeo.setAttribute('aInstParam', featherParamAttr);

  const featherMat = new THREE.ShaderMaterial({
    vertexShader: FEATHER_INST_VERT,
    fragmentShader: FEATHER_INST_FRAG,
    uniforms: {
      uTime: { value: 0 }
    },
    transparent: true,
    depthWrite: false,
    depthTest: true,
    side: THREE.DoubleSide,
    blending: THREE.NormalBlending
  });

  const featherInst = new THREE.InstancedMesh(featherGeo, featherMat, MAX_FEATHERS);
  featherInst.frustumCulled = false;
  featherInst.renderOrder = 25;
  featherInst.count = 0;
  featherInst.visible = false;
  scene.add(featherInst);

  const needleGeo = buildWindNeedleGeometry(THREE);
  const needleParamArr = new Float32Array(MAX_NEEDLES * 4);
  const needleParamAttr = new THREE.InstancedBufferAttribute(needleParamArr, 4);
  if (typeof needleParamAttr.setUsage === 'function' && THREE.DynamicDrawUsage !== undefined) {
    needleParamAttr.setUsage(THREE.DynamicDrawUsage);
  }
  needleGeo.setAttribute('aInstParam', needleParamAttr);

  const needleMat = new THREE.ShaderMaterial({
    vertexShader: NEEDLE_INST_VERT,
    fragmentShader: NEEDLE_INST_FRAG,
    uniforms: {},
    transparent: true,
    depthWrite: false,
    depthTest: true,
    side: THREE.DoubleSide,
    blending: THREE.NormalBlending
  });

  const needleInst = new THREE.InstancedMesh(needleGeo, needleMat, MAX_NEEDLES);
  needleInst.frustumCulled = false;
  needleInst.renderOrder = 26;
  needleInst.count = 0;
  needleInst.visible = false;
  scene.add(needleInst);

  /* --------------------------------------------------------------------------
   * 3E. PRE-ALLOCATED SIMULATION POOLS & SCRATCH MATH (ZERO PER-FRAME GC)
   * -------------------------------------------------------------------------- */
  // Feather particle pool (SoA typed arrays — 0 objects allocated during gameplay)
  const fAlive = new Uint8Array(MAX_FEATHERS);
  const fAge = new Float32Array(MAX_FEATHERS);
  const fDur = new Float32Array(MAX_FEATHERS);
  const fPos = new Float32Array(MAX_FEATHERS * 3);
  const fVel = new Float32Array(MAX_FEATHERS * 3);
  const fRot = new Float32Array(MAX_FEATHERS * 3);
  const fSpin = new Float32Array(MAX_FEATHERS * 3);
  const fScale = new Float32Array(MAX_FEATHERS);
  const fSeed = new Float32Array(MAX_FEATHERS);
  const fBoost = new Float32Array(MAX_FEATHERS);
  let fCursor = 0;
  let feathersActiveCount = 0;

  // Wind needle particle pool (SoA typed arrays)
  const nAlive = new Uint8Array(MAX_NEEDLES);
  const nAge = new Float32Array(MAX_NEEDLES);
  const nDur = new Float32Array(MAX_NEEDLES);
  const nPos = new Float32Array(MAX_NEEDLES * 3);
  const nVel = new Float32Array(MAX_NEEDLES * 3);
  const nDir = new Float32Array(MAX_NEEDLES * 3);
  const nLenScale = new Float32Array(MAX_NEEDLES);
  const nSeed = new Float32Array(MAX_NEEDLES);
  const nBoost = new Float32Array(MAX_NEEDLES);
  const nAlpha = new Float32Array(MAX_NEEDLES);
  let nCursor = 0;
  let needlesActiveCount = 0;

  // Scratch Three.js objects (100% pre-allocated)
  const _tipL = new THREE.Vector3();
  const _tipR = new THREE.Vector3();
  const _midL = new THREE.Vector3();
  const _midR = new THREE.Vector3();
  const _sideVec = new THREE.Vector3();
  const _flightVel = new THREE.Vector3(0, 0, 1);
  const _flightDir = new THREE.Vector3(0, 0, 1);
  const _rightAxis = new THREE.Vector3(1, 0, 0);
  const _upAxis = new THREE.Vector3(0, 1, 0);
  const _worldUp = new THREE.Vector3(0, 1, 0);
  const _zAxis = new THREE.Vector3(0, 0, 1);
  const _machDir = new THREE.Vector3(0, 0, 1);
  const _machOrigin = new THREE.Vector3();
  const _takeoffOrigin = new THREE.Vector3();
  const _prevHeroPos = new THREE.Vector3();
  const _curHeroPos = new THREE.Vector3();
  const _instPos = new THREE.Vector3();
  const _instScale = new THREE.Vector3();
  const _instEuler = new THREE.Euler(0, 0, 0, 'YXZ');
  const _instQuat = new THREE.Quaternion();
  const _instMat = new THREE.Matrix4();
  const _tmpDir = new THREE.Vector3();

  // Persistent animation state
  let unfurlVal = 0;
  let unfurlVel = 0;
  let wingAlpha = 0;
  let flapPhase = 0;
  let boostSmooth = 0;
  let speedSmooth = 0;
  let climbSmooth = 0;
  let turnSmooth = 0;
  let takeoffTimer = -1;
  let machTimer = -1;
  let featherSpawnAcc = 0;
  let needleSpawnAcc = 0;
  let hasPrevHeroPos = false;
  let prevFlying = false;
  let simTime = 0;

  /* --------------------------------------------------------------------------
   * 3F. ZERO-GC POOL SPAWNERS & RIBBON RING-BUFFER HELPERS
   * -------------------------------------------------------------------------- */

  function spawnFeather(px, py, pz, vx, vy, vz, scale, dur, boostMix) {
    // Find free slot or overwrite oldest via round-robin cursor
    let slot = -1;
    for (let k = 0; k < MAX_FEATHERS; k++) {
      const idx = (fCursor + k) % MAX_FEATHERS;
      if (!fAlive[idx]) {
        slot = idx;
        break;
      }
    }
    if (slot < 0) slot = fCursor;
    fCursor = (slot + 1) % MAX_FEATHERS;

    fAlive[slot] = 1;
    fAge[slot] = 0;
    fDur[slot] = clamp(safeNum(dur, 1.0), 0.35, 2.0);
    const o3 = slot * 3;
    fPos[o3] = safeNum(px, 0);
    fPos[o3 + 1] = safeNum(py, 0);
    fPos[o3 + 2] = safeNum(pz, 0);
    fVel[o3] = safeNum(vx, 0);
    fVel[o3 + 1] = safeNum(vy, 0);
    fVel[o3 + 2] = safeNum(vz, 0);
    fRot[o3] = (rnd() - 0.5) * TAU;
    fRot[o3 + 1] = (rnd() - 0.5) * TAU;
    fRot[o3 + 2] = (rnd() - 0.5) * TAU;
    fSpin[o3] = (rnd() - 0.5) * 3.8;
    fSpin[o3 + 1] = (rnd() - 0.5) * 4.5;
    fSpin[o3 + 2] = (rnd() - 0.5) * 3.2;
    fScale[slot] = clamp(safeNum(scale, 1.0), 0.4, 2.0);
    fSeed[slot] = rnd();
    fBoost[slot] = clamp(safeNum(boostMix, 0), 0, 1);
  }

  function spawnNeedle(px, py, pz, dx, dy, dz, spd, lenScale, dur, boostMix, alphaScale) {
    let slot = -1;
    for (let k = 0; k < MAX_NEEDLES; k++) {
      const idx = (nCursor + k) % MAX_NEEDLES;
      if (!nAlive[idx]) {
        slot = idx;
        break;
      }
    }
    if (slot < 0) slot = nCursor;
    nCursor = (slot + 1) % MAX_NEEDLES;

    const dLen = Math.hypot(dx, dy, dz);
    const ndx = dLen > 1e-4 ? dx / dLen : 0;
    const ndy = dLen > 1e-4 ? dy / dLen : 0;
    const ndz = dLen > 1e-4 ? dz / dLen : 1;

    nAlive[slot] = 1;
    nAge[slot] = 0;
    nDur[slot] = clamp(safeNum(dur, 0.34), 0.14, 0.9);
    const o3 = slot * 3;
    nPos[o3] = safeNum(px, 0);
    nPos[o3 + 1] = safeNum(py, 0);
    nPos[o3 + 2] = safeNum(pz, 0);
    // Needle zips backward along flight vector relative to Kaito
    nDir[o3] = ndx;
    nDir[o3 + 1] = ndy;
    nDir[o3 + 2] = ndz;
    nVel[o3] = -ndx * spd;
    nVel[o3 + 1] = -ndy * spd;
    nVel[o3 + 2] = -ndz * spd;
    nLenScale[slot] = clamp(safeNum(lenScale, 1.0), 0.45, 2.8);
    nSeed[slot] = rnd();
    nBoost[slot] = clamp(safeNum(boostMix, 0), 0, 1);
    nAlpha[slot] = clamp(safeNum(alphaScale, 0.85), 0.1, 1.0);
  }

  function resetRibbon(rb) {
    rb.head = 0;
    rb.count = 0;
    rb.alpha = 0;
    rb.sampleAcc = 0;
    rb.hasLast = false;
    rb.mesh.visible = false;
  }

  function pushRibbonSample(rb, px, py, pz, sx, sy, sz, halfW, fadeVal) {
    rb.head = (rb.head + 1) % RIBBON_SEGS;
    const o = rb.head * 8;
    rb.ring[o] = px;
    rb.ring[o + 1] = py;
    rb.ring[o + 2] = pz;
    rb.ring[o + 3] = sx;
    rb.ring[o + 4] = sy;
    rb.ring[o + 5] = sz;
    rb.ring[o + 6] = halfW;
    rb.ring[o + 7] = fadeVal;
    rb.times[rb.head] = simTime;
    if (rb.count < RIBBON_SEGS) rb.count++;
    rb.lastX = px;
    rb.lastY = py;
    rb.lastZ = pz;
    rb.hasLast = true;
  }

  function rebuildRibbonGeometry(rb) {
    if (rb.count < 2 || rb.alpha < 0.01) {
      rb.mesh.visible = false;
      return;
    }
    const ring = rb.ring;
    const times = rb.times;
    const pos = rb.posArr;
    const fade = rb.fadeArr;
    const maxDist = lerp(4.2, 5.4, boostSmooth);
    const maxAge = lerp(0.24, 0.30, boostSmooth);

    let prevX = 0;
    let prevY = 0;
    let prevZ = 0;
    let cumDist = 0;
    let anyVisible = false;

    for (let i = 0; i < RIBBON_SEGS; i++) {
      // Sample i=0 is newest (head), i=count-1 is oldest; clamp remaining slots to oldest sample
      const stepBack = i < rb.count ? i : rb.count - 1;
      const slot = (rb.head - stepBack + RIBBON_SEGS) % RIBBON_SEGS;
      const ro = slot * 8;
      let px = ring[ro];
      let py = ring[ro + 1];
      let pz = ring[ro + 2];
      const sx = ring[ro + 3];
      const sy = ring[ro + 4];
      const sz = ring[ro + 5];
      const hw = ring[ro + 6];
      const rawFv = i < rb.count ? ring[ro + 7] : 0.0;

      if (i > 0) {
        const segDx = px - prevX;
        const segDy = py - prevY;
        const segDz = pz - prevZ;
        const segLen = Math.hypot(segDx, segDy, segDz);
        if (cumDist + segLen > maxDist && segLen > 1e-4) {
          const rem = Math.max(0, maxDist - cumDist);
          const frac = rem / segLen;
          px = prevX + segDx * frac;
          py = prevY + segDy * frac;
          pz = prevZ + segDz * frac;
          cumDist = maxDist;
        } else {
          cumDist += segLen;
        }
      }
      prevX = px;
      prevY = py;
      prevZ = pz;

      const age = Math.max(0, simTime - times[slot]);
      const distFade = 1.0 - smoothstep(maxDist * 0.22, maxDist, cumDist);
      const ageFade = 1.0 - smoothstep(maxAge * 0.22, maxAge, age);
      const lifeEnv = distFade * ageFade;
      const fv = rawFv * lifeEnv;
      if (fv > 0.01) anyVisible = true;

      // Sleek aerodynamic taper shrinking smoothly to a pinpoint before reaching chase camera
      const tNorm = i / (RIBBON_SEGS - 1);
      const taper = (1.0 - tNorm * 0.72) * (0.18 + 0.82 * lifeEnv) * hw;

      const vOff = i * 6;
      pos[vOff] = px - sx * taper;
      pos[vOff + 1] = py - sy * taper;
      pos[vOff + 2] = pz - sz * taper;
      pos[vOff + 3] = px + sx * taper;
      pos[vOff + 4] = py + sy * taper;
      pos[vOff + 5] = pz + sz * taper;

      const fOff = i * 2;
      fade[fOff] = fv;
      fade[fOff + 1] = fv;
    }

    rb.posAttr.needsUpdate = true;
    rb.fadeAttr.needsUpdate = true;
    rb.mesh.visible = anyVisible;
  }

  function updateOneRibbon(rb, tipPos, midPos, emitRibbon, ribbonTargetAlpha, dt) {
    rb.alpha = lerp(rb.alpha, ribbonTargetAlpha, 1 - Math.exp(-(emitRibbon ? 9.0 : 6.5) * dt));
    if (!emitRibbon && rb.alpha < 0.012) {
      resetRibbon(rb);
      return;
    }
    if (emitRibbon) {
      // Compute wing-aligned ribbon side vector so contrail stays visibly sculptural from chase & side views
      _sideVec.subVectors(tipPos, midPos);
      const sLen = _sideVec.length();
      if (sLen > 1e-4) {
        _sideVec.multiplyScalar(1 / sLen);
      } else {
        _sideVec.set(0, 1, 0);
      }

      const halfW = lerp(0.022, 0.046, boostSmooth) * clamp(0.70 + speedSmooth * 0.30, 0.70, 1.05);
      let distMoved = 999;
      if (rb.hasLast) {
        distMoved = Math.hypot(tipPos.x - rb.lastX, tipPos.y - rb.lastY, tipPos.z - rb.lastZ);
      }
      if (rb.hasLast && distMoved > 5.0) {
        rb.count = 0;
      }

      rb.sampleAcc += dt;
      // Push sample at ~60Hz or whenever wingtip moves >= 0.12m so curves stay silky at any framerate
      if (!rb.hasLast || rb.count === 0 || distMoved >= 0.12 || rb.sampleAcc >= 0.018) {
        rb.sampleAcc = 0;
        pushRibbonSample(
          rb,
          tipPos.x, tipPos.y, tipPos.z,
          _sideVec.x, _sideVec.y, _sideVec.z,
          halfW,
          clamp(rb.alpha, 0, 1)
        );
      } else if (rb.count > 0) {
        // Keep newest head pinned directly to current exact wingtip for ZERO visual gap!
        const ho = rb.head * 8;
        rb.ring[ho] = tipPos.x;
        rb.ring[ho + 1] = tipPos.y;
        rb.ring[ho + 2] = tipPos.z;
        rb.ring[ho + 3] = _sideVec.x;
        rb.ring[ho + 4] = _sideVec.y;
        rb.ring[ho + 5] = _sideVec.z;
        rb.ring[ho + 6] = halfW;
        rb.ring[ho + 7] = clamp(rb.alpha, 0, 1);
        rb.times[rb.head] = simTime;
      }
    } else if (rb.count > 0) {
      // Softly decay existing samples while fading out
      for (let i = 0; i < RIBBON_SEGS; i++) {
        rb.ring[i * 8 + 7] *= Math.exp(-5.2 * dt);
      }
    }
    rebuildRibbonGeometry(rb);
  }

  function resolveOrigin(pos, out) {
    if (pos && Number.isFinite(pos.x) && Number.isFinite(pos.y) && Number.isFinite(pos.z)) {
      out.set(pos.x, pos.y, pos.z);
      return out;
    }
    if (P && P.pos && Number.isFinite(P.pos.x)) {
      out.set(P.pos.x, safeNum(P.pos.y, 0), safeNum(P.pos.z, 0));
      return out;
    }
    if (hero && hero.root && hero.root.position) {
      out.copy(hero.root.position);
      return out;
    }
    out.set(0, 0, 0);
    return out;
  }

  /* --------------------------------------------------------------------------
   * 3G. PUBLIC EVENT TRIGGERS: onTakeoff / onLand / onBoostStart
   * -------------------------------------------------------------------------- */

  function onTakeoff(pos) {
    if (disposed || (P && P.winglessFlight)) return;
    resolveOrigin(pos, _takeoffOrigin);

    // Kick dramatic spring unfurl bounce on wings
    unfurlVal = Math.max(unfurlVal, 0.08);
    unfurlVel = 5.4;
    wingAlpha = Math.max(wingAlpha, 0.25);

    // Activate takeoff updraft rune ring & ascending wind spiral
    takeoffTimer = 0;
    takeoffRuneMesh.position.set(_takeoffOrigin.x, _takeoffOrigin.y + 0.08, _takeoffOrigin.z);
    takeoffRuneMesh.scale.set(0.35, 1, 0.35);
    takeoffRuneMesh.rotation.y = rnd() * TAU;
    runeMat.uniforms.uProg.value = 0;
    takeoffRuneMesh.visible = true;

    takeoffSpiralMesh.position.set(_takeoffOrigin.x, _takeoffOrigin.y + 0.04, _takeoffOrigin.z);
    takeoffSpiralMesh.scale.set(0.65, 0.45, 0.65);
    takeoffSpiralMesh.rotation.y = rnd() * TAU;
    spiralMat.uniforms.uProg.value = 0;
    takeoffSpiralMesh.visible = true;

    // Reset contrails cleanly on fresh takeoff so there's zero stale jump line
    resetRibbon(leftRibbon);
    resetRibbon(rightRibbon);

    // Burst of 14 luminous Aether feathers spiraling upward
    const q = getQuality();
    const fCount = q === 0 ? 8 : q === 1 ? 11 : 14;
    for (let i = 0; i < fCount; i++) {
      const a = (i / fCount) * TAU + (rnd() - 0.5) * 0.35;
      const rad = 0.45 + rnd() * 0.95;
      const h = 0.25 + rnd() * 1.35;
      const spd = 1.6 + rnd() * 2.4;
      spawnFeather(
        _takeoffOrigin.x + Math.cos(a) * rad,
        _takeoffOrigin.y + h,
        _takeoffOrigin.z + Math.sin(a) * rad,
        Math.cos(a) * spd,
        2.2 + rnd() * 2.6,
        Math.sin(a) * spd,
        0.85 + rnd() * 0.55,
        0.85 + rnd() * 0.50,
        0.35
      );
    }

    // Burst of 10 upward updraft wind needles
    const nCount = q === 0 ? 5 : q === 1 ? 8 : 10;
    for (let i = 0; i < nCount; i++) {
      const a = (i / nCount) * TAU + rnd() * 0.4;
      const rad = 0.55 + rnd() * 1.15;
      spawnNeedle(
        _takeoffOrigin.x + Math.cos(a) * rad,
        _takeoffOrigin.y + 0.15 + rnd() * 0.7,
        _takeoffOrigin.z + Math.sin(a) * rad,
        0, -1, 0, // Negative dir so needle shoots UPWARD along +Y!
        8.5 + rnd() * 5.0,
        0.85 + rnd() * 0.65,
        0.32 + rnd() * 0.18,
        0.25,
        0.82
      );
    }

    if (typeof burst === 'function') {
      burst(_takeoffOrigin.x, _takeoffOrigin.y + 0.35, _takeoffOrigin.z, 18, 0x48e6ff, 5.2, 1.35);
    }
  }

  function onLand(pos) {
    if (disposed || (P && P.winglessFlight)) return;
    resolveOrigin(pos, _curHeroPos);

    // Gently pull wing unfurl spring inward for crisp fold-away
    unfurlVel = Math.min(unfurlVel, -3.2);

    // 6 soft dissipating feathers fluttering outward on touchdown
    const q = getQuality();
    const fCount = q === 0 ? 3 : 6;
    for (let i = 0; i < fCount; i++) {
      const a = (i / fCount) * TAU + rnd() * 0.5;
      const spd = 1.2 + rnd() * 1.4;
      spawnFeather(
        _curHeroPos.x + Math.cos(a) * 0.45,
        _curHeroPos.y + 0.95 + rnd() * 0.45,
        _curHeroPos.z + Math.sin(a) * 0.45,
        Math.cos(a) * spd,
        0.4 + rnd() * 0.9,
        Math.sin(a) * spd,
        0.70 + rnd() * 0.38,
        0.65 + rnd() * 0.38,
        0.15
      );
    }

    if (typeof burst === 'function') {
      burst(_curHeroPos.x, _curHeroPos.y + 0.22, _curHeroPos.z, 10, 0x70ecff, 3.2, 0.55);
    }
  }

  function onBoostStart(pos, dir) {
    if (disposed || (P && P.winglessFlight)) return;
    resolveOrigin(pos, _machOrigin);

    // Determine exact 3D boost flight direction with safe fallbacks
    let dx = 0;
    let dy = 0;
    let dz = 0;
    if (dir && Number.isFinite(dir.x) && Number.isFinite(dir.y) && Number.isFinite(dir.z)) {
      dx = dir.x; dy = dir.y; dz = dir.z;
    } else if (P && P.vel && Number.isFinite(P.vel.x)) {
      dx = P.vel.x; dy = safeNum(P.vy, 0); dz = safeNum(P.vel.z, 0);
    }
    let dLen = Math.hypot(dx, dy, dz);
    if (dLen < 0.05) {
      const face = safeNum(P && P.face, 0);
      dx = Math.sin(face);
      dy = 0;
      dz = Math.cos(face);
      dLen = 1;
    }
    _machDir.set(dx / dLen, dy / dLen, dz / dLen);

    // Spawn expanding cel-ink supersonic Mach shock-cone ring centered on Kaito's torso
    machTimer = 0;
    _machOrigin.y += 1.05;
    machRingMesh.position.copy(_machOrigin).addScaledVector(_machDir, 0.35);
    _instQuat.setFromUnitVectors(_zAxis, _machDir);
    machRingMesh.quaternion.copy(_instQuat);
    machRingMesh.scale.set(0.48, 0.48, 0.65);
    machMat.uniforms.uProg.value = 0;
    machRingMesh.visible = true;

    // Build perpendicular basis for radial needle & feather burst
    const upRef = Math.abs(_machDir.y) > 0.92 ? _zAxis : _worldUp;
    _rightAxis.crossVectors(upRef, _machDir).normalize();
    _upAxis.crossVectors(_machDir, _rightAxis).normalize();

    const q = getQuality();
    const nCount = q === 0 ? 6 : q === 1 ? 9 : 12;
    for (let i = 0; i < nCount; i++) {
      const a = (i / nCount) * TAU + (rnd() - 0.5) * 0.25;
      const rad = 0.75 + rnd() * 1.25;
      const ca = Math.cos(a) * rad;
      const sa = Math.sin(a) * rad;
      const px = _machOrigin.x + _rightAxis.x * ca + _upAxis.x * sa + _machDir.x * (0.4 + rnd() * 1.4);
      const py = _machOrigin.y + _rightAxis.y * ca + _upAxis.y * sa + _machDir.y * (0.4 + rnd() * 1.4);
      const pz = _machOrigin.z + _rightAxis.z * ca + _upAxis.z * sa + _machDir.z * (0.4 + rnd() * 1.4);
      spawnNeedle(px, py, pz, _machDir.x, _machDir.y, _machDir.z, 22.0 + rnd() * 10.0, 1.35 + rnd() * 0.9, 0.26 + rnd() * 0.14, 1.0, 0.95);
    }

    const fCount = q === 0 ? 4 : 8;
    for (let i = 0; i < fCount; i++) {
      const a = (i / fCount) * TAU + rnd() * 0.4;
      const rad = 0.45 + rnd() * 0.85;
      const ca = Math.cos(a);
      const sa = Math.sin(a);
      const px = _machOrigin.x + (_rightAxis.x * ca + _upAxis.x * sa) * rad;
      const py = _machOrigin.y + (_rightAxis.y * ca + _upAxis.y * sa) * rad;
      const pz = _machOrigin.z + (_rightAxis.z * ca + _upAxis.z * sa) * rad;
      spawnFeather(
        px, py, pz,
        -_machDir.x * (3.5 + rnd() * 3.0) + (_rightAxis.x * ca + _upAxis.x * sa) * 1.4,
        -_machDir.y * (3.5 + rnd() * 3.0) + (_rightAxis.y * ca + _upAxis.y * sa) * 1.4,
        -_machDir.z * (3.5 + rnd() * 3.0) + (_rightAxis.z * ca + _upAxis.z * sa) * 1.4,
        0.8 + rnd() * 0.5,
        0.75 + rnd() * 0.42,
        1.0
      );
    }

    if (typeof burst === 'function') {
      burst(_machOrigin.x, _machOrigin.y, _machOrigin.z, 16, 0xffe484, 6.5, 0.4);
    }
  }

  /* --------------------------------------------------------------------------
   * 3H. MAIN PER-FRAME UPDATE (ZERO GC, ZERO 1-FRAME LAG, STRICT 0 DC IDLE)
   * -------------------------------------------------------------------------- */

  function update(dtIn, tIn, state) {
    if (disposed) return;

    const wingless = !!(state?.wingless || P?.winglessFlight);
    if (wingless) {
      unfurlVal = 0;
      unfurlVel = 0;
      wingAlpha = 0;
      prevFlying = false;
      takeoffTimer = -1;
      machTimer = -1;
      featherSpawnAcc = 0;
      needleSpawnAcc = 0;

      wingRig.visible = false;
      spineCoreMesh.visible = false;
      leftWingMesh.visible = false;
      rightWingMesh.visible = false;
      takeoffRuneMesh.visible = false;
      takeoffSpiralMesh.visible = false;
      machRingMesh.visible = false;

      if (leftRibbon.count > 0 || leftRibbon.mesh.visible) resetRibbon(leftRibbon);
      if (rightRibbon.count > 0 || rightRibbon.mesh.visible) resetRibbon(rightRibbon);
      ribbonMat.uniforms.uAlpha.value = 0;

      if (feathersActiveCount > 0 || featherInst.visible) {
        fAlive.fill(0);
        feathersActiveCount = 0;
        featherInst.count = 0;
        featherInst.visible = false;
      }
      if (needlesActiveCount > 0 || needleInst.visible) {
        nAlive.fill(0);
        needlesActiveCount = 0;
        needleInst.count = 0;
        needleInst.visible = false;
      }
      return;
    }

    const dt = clamp(safeNum(dtIn, 0.016), 0, 0.1);
    simTime = Number.isFinite(tIn) ? tIn : (simTime + dt);

    // Parse flight state safely (supports full locomotion snapshot OR fallback to P)
    const flying = state ? !!state.flying : !!(P && P.flying);
    const boost = state ? !!state.boost : !!(P && P.flyBoost);
    const speed = clamp(safeNum(state ? state.speed : (P ? P.speed : 0), 0), 0, 60);
    const climbRate = clamp(safeNum(state ? state.climbRate : (P ? P.vy : 0), 0), -40, 40);
    const turnRate = clamp(safeNum(state ? state.turnRate : 0, 0), -12, 12);
    const wFly = clamp(safeNum(state ? state.wFly : (flying ? 1 : 0), flying ? 1 : 0), 0, 1);
    const wFlyMove = clamp(safeNum(state ? state.wFlyMove : (flying ? clamp(speed / 12, 0, 1) : 0), 0), 0, 1);
    const wFlyBoost = clamp(safeNum(state ? state.wFlyBoost : (boost ? 1 : 0), 0), 0, 1);

    // Auto-kick spring if flying flipped true without explicit onTakeoff call
    if (flying && !prevFlying && unfurlVal < 0.25) {
      unfurlVel = Math.max(unfurlVel, 4.8);
    }
    prevFlying = flying;

    // 1. Update Kaito's 3D world position & smoothed flight velocity vector
    resolveOrigin(null, _curHeroPos);
    if (hasPrevHeroPos && dt > 1e-4) {
      const jumpDist = _curHeroPos.distanceTo(_prevHeroPos);
      if (jumpDist > 8.0) {
        // Fast-travel / teleport guard: reset ribbons so no giant sky line stretches across the map
        resetRibbon(leftRibbon);
        resetRibbon(rightRibbon);
      }
    }
    if (P && P.vel && Number.isFinite(P.vel.x)) {
      _flightVel.set(P.vel.x, safeNum(P.vy, climbRate), safeNum(P.vel.z, 0));
    } else if (hasPrevHeroPos && dt > 1e-4) {
      _flightVel.subVectors(_curHeroPos, _prevHeroPos).multiplyScalar(1 / dt);
    } else {
      const face = safeNum(P && P.face, 0);
      _flightVel.set(Math.sin(face) * speed, climbRate, Math.cos(face) * speed);
    }
    _prevHeroPos.copy(_curHeroPos);
    hasPrevHeroPos = true;

    const velMag = _flightVel.length();
    if (velMag > 0.2) {
      _flightDir.copy(_flightVel).multiplyScalar(1 / velMag);
    } else {
      const face = safeNum(P && P.face, 0);
      _flightDir.set(Math.sin(face), 0, Math.cos(face));
    }

    // Smooth aerodynamic control signals (exponential critically-damped blends)
    const dampFast = 1 - Math.exp(-10.0 * dt);
    const dampMed = 1 - Math.exp(-7.0 * dt);
    boostSmooth = lerp(boostSmooth, Math.max(wFlyBoost, boost ? 1 : 0), dampFast);
    speedSmooth = lerp(speedSmooth, clamp(speed / 16.0, 0, 1.5), dampMed);
    climbSmooth = lerp(climbSmooth, clamp(climbRate / 10.0, -1.2, 1.2), dampMed);
    turnSmooth = lerp(turnSmooth, clamp(turnRate, -4.0, 4.0), dampFast);

    // 2. Wing Spring Unfurl & Visibility Lifecycle (strictly 0 DC when folded & idle!)
    const targetUnfurl = flying ? Math.max(wFly, 0.85) : 0;
    const springK = flying ? 115.0 : 82.0;
    const springD = flying ? 13.5 : 16.5;
    unfurlVel += ((targetUnfurl - unfurlVal) * springK - unfurlVel * springD) * dt;
    unfurlVal = clamp(unfurlVal + unfurlVel * dt, 0, 1.14);
    if (!flying && unfurlVal < 0.004 && Math.abs(unfurlVel) < 0.05) {
      unfurlVal = 0;
      unfurlVel = 0;
    }

    const targetAlpha = flying ? clamp(Math.max(wFly, unfurlVal), 0, 1) : 0;
    wingAlpha = lerp(wingAlpha, targetAlpha, 1 - Math.exp(-(flying ? 14.0 : 9.5) * dt));
    if (!flying && wingAlpha < 0.008 && wFly < 0.01) {
      wingAlpha = 0;
    }

    const showWings = wingAlpha > 0.008 && unfurlVal > 0.008;

    // 3. Wing Articulation & Zero-Lag Back Mount Sync
    if (showWings) {
      syncWingMount();
      wingRig.visible = true;
      spineCoreMesh.visible = true;
      leftWingMesh.visible = true;
      rightWingMesh.visible = true;

      // Dynamic wing-beat cadence: rhythmic eagle/angel beat while hovering or climbing,
      // smooth aerodynamic glide pulse during high-speed soaring
      const hoverFactor = clamp(1.0 - Math.max(wFlyMove, clamp((speed - 1.2) / 3.0, 0, 1)), 0, 1);
      const climbBoost = clamp(climbSmooth, 0, 1.2);
      const flapFreq = lerp(2.1, 3.0, hoverFactor) + climbBoost * 2.4 + boostSmooth * 1.2;
      flapPhase = (flapPhase + dt * flapFreq) % (TAU * 64);

      // Asymmetric eagle/angel wing-beat wave (powerful smooth downstroke, graceful recovery)
      const beatWave = Math.sin(flapPhase) + 0.22 * Math.sin(flapPhase * 2.0);
      const beatDepth = hoverFactor * 0.34 + climbBoost * 0.24 + (1.0 - hoverFactor) * 0.045 * (1.0 - boostSmooth * 0.7);
      const beatSweep = Math.cos(flapPhase) * (hoverFactor * 0.14 + climbBoost * 0.11);

      // Unfurl spring blend (0 = tucked tight behind spine, 1 = majestic open span)
      const openAmt = clamp(unfurlVal, 0, 1.08);
      const tuckClosed = clamp(1.0 - openAmt, 0, 1);

      // Base aerodynamic sweep angle (+sweep swings BOTH wings backward toward -Z!)
      let baseSweep = lerp(0.16, 0.52, wFlyMove);
      baseSweep = lerp(baseSweep, 0.88, boostSmooth);
      baseSweep -= climbBoost * 0.16; // Flare wider when thrusting upward
      baseSweep += beatSweep;
      baseSweep = lerp(baseSweep, 1.18, tuckClosed);

      // Base dihedral lift angle (+dihedral lifts BOTH wingtips toward +Y!)
      let baseDihedral = lerp(0.08, 0.18, wFlyMove);
      baseDihedral = lerp(baseDihedral, 0.06, boostSmooth);
      baseDihedral += beatWave * beatDepth;
      baseDihedral += climbBoost * 0.10;
      baseDihedral = lerp(baseDihedral, -0.18, tuckClosed);

      // Pitch twist around local X: negative rx sweeps upper wingtips aerodynamically back into the slipstream
      const aeroTremor = boostSmooth * Math.sin(simTime * 34.0) * 0.016;
      const basePitch = lerp(0.06, -0.14, wFlyMove) - boostSmooth * 0.24 + climbBoost * 0.14 - Math.cos(flapPhase) * hoverFactor * 0.08 + aeroTremor;

      // Asymmetric roll banking into turns (turnRate > 0 banks wings cleanly)
      const bankRoll = clamp(turnSmooth * 0.12 * (0.35 + 0.65 * wFlyMove), -0.34, 0.34);
      const bankSweepDiff = bankRoll * 0.22;

      // Apply exact mirrored rotations to Left (+1) and Right (-1) pivots
      const scUnfurl = clamp(0.18 + 0.82 * openAmt, 0.18, 1.07);
      const boostStretch = 1.0 + boostSmooth * 0.06;

      leftPivot.rotation.set(
        basePitch,
        clamp(baseSweep + bankSweepDiff, 0.04, 1.28),
        clamp(baseDihedral + bankRoll, -0.68, 0.78)
      );
      leftPivot.scale.set(scUnfurl * boostStretch, scUnfurl, scUnfurl);

      rightPivot.rotation.set(
        basePitch,
        -clamp(baseSweep - bankSweepDiff, 0.04, 1.28),
        -clamp(baseDihedral - bankRoll, -0.68, 0.78)
      );
      rightPivot.scale.set(scUnfurl * boostStretch, scUnfurl, scUnfurl);

      // Update wing & spine core uniforms
      wingMat.uniforms.uTime.value = simTime;
      wingMat.uniforms.uUnfurl.value = clamp(unfurlVal, 0, 1);
      wingMat.uniforms.uBoost.value = boostSmooth;
      wingMat.uniforms.uSpeedNorm.value = clamp(speedSmooth, 0, 1);
      wingMat.uniforms.uFlapPhase.value = flapPhase;
      wingMat.uniforms.uAlpha.value = wingAlpha;

      spineMat.uniforms.uTime.value = simTime;
      spineMat.uniforms.uBoost.value = boostSmooth;
      spineMat.uniforms.uAlpha.value = wingAlpha;

      // Force exact same-frame world matrix update so wingtip contrails have ZERO 1-frame lag!
      if (hero && hero.root && typeof hero.root.updateMatrixWorld === 'function') {
        hero.root.updateMatrixWorld(true);
      } else {
        wingRig.updateMatrixWorld(true);
      }
      leftTipMarker.getWorldPosition(_tipL);
      rightTipMarker.getWorldPosition(_tipR);
      leftMidMarker.getWorldPosition(_midL);
      rightMidMarker.getWorldPosition(_midR);
    } else {
      wingRig.visible = false;
      spineCoreMesh.visible = false;
      leftWingMesh.visible = false;
      rightWingMesh.visible = false;
    }

    // 4. Update Takeoff Updraft Rune Ring & Ascending Wind Spiral (~0.85s)
    if (takeoffTimer >= 0) {
      takeoffTimer += dt;
      const prog = takeoffTimer / TAKEOFF_DUR;
      if (prog >= 1.0) {
        takeoffTimer = -1;
        takeoffRuneMesh.visible = false;
        takeoffSpiralMesh.visible = false;
      } else {
        const easeOut = 1.0 - Math.pow(1.0 - prog, 2.4);
        const rScale = 0.35 + easeOut * 1.05;
        takeoffRuneMesh.scale.set(rScale, 1, rScale);
        takeoffRuneMesh.rotation.y += dt * 1.85;
        runeMat.uniforms.uTime.value = simTime;
        runeMat.uniforms.uProg.value = prog;
        takeoffRuneMesh.visible = true;

        const sRad = 0.65 + easeOut * 0.72;
        const sHeight = 0.50 + easeOut * 0.92;
        takeoffSpiralMesh.scale.set(sRad, sHeight, sRad);
        takeoffSpiralMesh.rotation.y += dt * 5.2;
        spiralMat.uniforms.uTime.value = simTime;
        spiralMat.uniforms.uProg.value = prog;
        takeoffSpiralMesh.visible = true;
      }
    }

    // 5. Update Supersonic Sky-Boost Mach Shock-Cone Ring (~0.45s)
    if (machTimer >= 0) {
      machTimer += dt;
      const prog = machTimer / MACH_DUR;
      if (prog >= 1.0) {
        machTimer = -1;
        machRingMesh.visible = false;
      } else {
        const ease = 1.0 - Math.pow(1.0 - prog, 2.2);
        const radScale = 0.45 + ease * 1.48;
        const lenScale = 0.65 + ease * 0.85;
        machRingMesh.position.copy(_machOrigin).addScaledVector(_machDir, 0.35 - ease * 1.15);
        machRingMesh.scale.set(radScale, radScale, lenScale);
        machMat.uniforms.uTime.value = simTime;
        machMat.uniforms.uProg.value = prog;
        machRingMesh.visible = true;
      }
    }

    // 6. Update Dual Wingtip Contrail Ribbons (24-Segment Pre-Allocated Ring Buffer)
    const emitRibbon = showWings && flying && (speed > 2.6 || wFlyMove > 0.28 || boostSmooth > 0.12);
    const ribbonTargetAlpha = emitRibbon
      ? clamp(Math.max((speed - 2.2) / 6.0, wFlyMove * 0.82, boostSmooth), 0, 1)
      : 0;

    ribbonMat.uniforms.uTime.value = simTime;
    ribbonMat.uniforms.uBoost.value = boostSmooth;
    updateOneRibbon(leftRibbon, _tipL, _midL, emitRibbon, ribbonTargetAlpha, dt);
    updateOneRibbon(rightRibbon, _tipR, _midR, emitRibbon, ribbonTargetAlpha, dt);
    ribbonMat.uniforms.uAlpha.value = Math.max(leftRibbon.alpha, rightRibbon.alpha);

    // 7. Continuous Flight Emission of Luminous Feathers & Slipstream Wind Needles
    const q = getQuality();
    const qMul = q === 0 ? 0.5 : q === 1 ? 0.78 : 1.0;

    if (showWings && flying) {
      const fRate = (5.5 + wFlyMove * 8.5 + boostSmooth * 12.0) * qMul;
      featherSpawnAcc += dt * fRate;
      while (featherSpawnAcc >= 1.0) {
        featherSpawnAcc -= 1.0;
        const useLeft = rnd() < 0.5;
        const tip = useLeft ? _tipL : _tipR;
        const mid = useLeft ? _midL : _midR;
        const spanMix = 0.25 + rnd() * 0.75;
        const sx = lerp(mid.x, tip.x, spanMix) + (rnd() - 0.5) * 0.24;
        const sy = lerp(mid.y, tip.y, spanMix) + (rnd() - 0.5) * 0.20;
        const sz = lerp(mid.z, tip.z, spanMix) + (rnd() - 0.5) * 0.24;
        spawnFeather(
          sx, sy, sz,
          -_flightDir.x * (0.8 + speed * 0.14) + (rnd() - 0.5) * 0.9,
          -0.35 + (rnd() - 0.5) * 0.65,
          -_flightDir.z * (0.8 + speed * 0.14) + (rnd() - 0.5) * 0.9,
          0.65 + rnd() * 0.55,
          0.78 + rnd() * 0.56,
          boostSmooth
        );
      }

      if (speed > 4.2 || boostSmooth > 0.12) {
        const nRate = (clamp((speed - 3.8) / 8.0, 0, 1.5) * 14.0 + boostSmooth * 26.0) * qMul;
        needleSpawnAcc += dt * nRate;
        const upRef = Math.abs(_flightDir.y) > 0.92 ? _zAxis : _worldUp;
        _rightAxis.crossVectors(upRef, _flightDir).normalize();
        _upAxis.crossVectors(_flightDir, _rightAxis).normalize();

        while (needleSpawnAcc >= 1.0) {
          needleSpawnAcc -= 1.0;
          const a = rnd() * TAU;
          // Hollow slipstream tunnel (radius 0.85..2.8m) so center sightline stays crystal clear!
          const rad = 0.85 + rnd() * (1.75 + boostSmooth * 0.55);
          const ca = Math.cos(a) * rad;
          const sa = Math.sin(a) * rad;
          const ahead = 2.2 + rnd() * 3.8;
          const px = _curHeroPos.x + _rightAxis.x * ca + _upAxis.x * sa + _flightDir.x * ahead;
          const py = _curHeroPos.y + 1.05 + _rightAxis.y * ca + _upAxis.y * sa + _flightDir.y * ahead;
          const pz = _curHeroPos.z + _rightAxis.z * ca + _upAxis.z * sa + _flightDir.z * ahead;
          const nSpd = 12.0 + speed * 0.95 + boostSmooth * 14.0;
          spawnNeedle(
            px, py, pz,
            _flightDir.x, _flightDir.y, _flightDir.z,
            nSpd,
            0.75 + boostSmooth * 0.95 + rnd() * 0.55,
            0.24 + rnd() * 0.18,
            boostSmooth,
            0.55 + boostSmooth * 0.35
          );
        }
      } else {
        needleSpawnAcc = 0;
      }
    } else {
      featherSpawnAcc = 0;
      needleSpawnAcc = 0;
    }

    // 8. Simulate & Pack Active Luminous Feathers into featherInst (1 DC when > 0, 0 DC when idle)
    featherMat.uniforms.uTime.value = simTime;
    let fOut = 0;
    for (let i = 0; i < MAX_FEATHERS; i++) {
      if (!fAlive[i]) continue;
      const age = fAge[i] + dt;
      const dur = fDur[i];
      if (age >= dur) {
        fAlive[i] = 0;
        continue;
      }
      fAge[i] = age;
      const frac = age / dur;
      const o3 = i * 3;
      const seed = fSeed[i];

      // Air drag + gentle floating leaf-flutter descent
      const drag = Math.exp(-2.3 * dt);
      fVel[o3] *= drag;
      fVel[o3 + 1] = fVel[o3 + 1] * drag - 0.55 * dt;
      fVel[o3 + 2] *= drag;

      const sway = Math.sin(simTime * 4.2 + seed * 18.0) * 0.45;
      fPos[o3] += (fVel[o3] + sway * Math.cos(seed * TAU)) * dt;
      fPos[o3 + 1] += fVel[o3 + 1] * dt;
      fPos[o3 + 2] += (fVel[o3 + 2] + sway * Math.sin(seed * TAU)) * dt;

      fRot[o3] += fSpin[o3] * dt;
      fRot[o3 + 1] += fSpin[o3 + 1] * dt;
      fRot[o3 + 2] += fSpin[o3 + 2] * dt;

      const scPop = smoothstep(0.0, 0.14, frac) * (1.0 - smoothstep(0.72, 1.0, frac) * 0.55);
      const sc = fScale[i] * Math.max(scPop, 0.01);

      _instPos.set(fPos[o3], fPos[o3 + 1], fPos[o3 + 2]);
      _instEuler.set(fRot[o3], fRot[o3 + 1], fRot[o3 + 2]);
      _instQuat.setFromEuler(_instEuler);
      _instScale.set(sc, sc, sc);
      _instMat.compose(_instPos, _instQuat, _instScale);
      featherInst.setMatrixAt(fOut, _instMat);

      const po = fOut * 4;
      featherParamArr[po] = frac;
      featherParamArr[po + 1] = seed;
      featherParamArr[po + 2] = fBoost[i];
      featherParamArr[po + 3] = 0.88 + 0.18 * (1.0 - frac);
      fOut++;
    }
    feathersActiveCount = fOut;
    featherInst.count = fOut;
    featherInst.visible = fOut > 0;
    if (fOut > 0) {
      featherInst.instanceMatrix.needsUpdate = true;
      featherParamAttr.needsUpdate = true;
    }

    // 9. Simulate & Pack Active Slipstream Wind Needles into needleInst (1 DC when > 0, 0 DC when idle)
    let nOut = 0;
    for (let i = 0; i < MAX_NEEDLES; i++) {
      if (!nAlive[i]) continue;
      const age = nAge[i] + dt;
      const dur = nDur[i];
      if (age >= dur) {
        nAlive[i] = 0;
        continue;
      }
      nAge[i] = age;
      const frac = age / dur;
      const o3 = i * 3;

      nPos[o3] += nVel[o3] * dt;
      nPos[o3 + 1] += nVel[o3 + 1] * dt;
      nPos[o3 + 2] += nVel[o3 + 2] * dt;

      _instPos.set(nPos[o3], nPos[o3 + 1], nPos[o3 + 2]);
      _tmpDir.set(nDir[o3], nDir[o3 + 1], nDir[o3 + 2]);
      if (_tmpDir.lengthSq() < 1e-5) _tmpDir.set(0, 0, 1);
      else _tmpDir.normalize();
      _instQuat.setFromUnitVectors(_zAxis, _tmpDir);

      const lenStretch = nLenScale[i] * (0.7 + 0.6 * smoothstep(0.0, 0.25, frac));
      const radThick = 0.85 + nBoost[i] * 0.45;
      _instScale.set(radThick, radThick, lenStretch);
      _instMat.compose(_instPos, _instQuat, _instScale);
      needleInst.setMatrixAt(nOut, _instMat);

      const po = nOut * 4;
      needleParamArr[po] = frac;
      needleParamArr[po + 1] = nSeed[i];
      needleParamArr[po + 2] = nBoost[i];
      needleParamArr[po + 3] = nAlpha[i];
      nOut++;
    }
    needlesActiveCount = nOut;
    needleInst.count = nOut;
    needleInst.visible = nOut > 0;
    if (nOut > 0) {
      needleInst.instanceMatrix.needsUpdate = true;
      needleParamAttr.needsUpdate = true;
    }
  }

  /* --------------------------------------------------------------------------
   * 3I. STATS & CLEAN DISPOSAL
   * -------------------------------------------------------------------------- */

  function getActiveStats() {
    if (disposed) {
      return { activeDrawCalls: 0, wingsVisible: false, feathersActive: 0, ribbonsActive: 0 };
    }
    let dc = 0;
    const wingsVis = !!(wingRig.visible && (leftWingMesh.visible || rightWingMesh.visible));
    if (wingsVis) {
      if (spineCoreMesh.visible) dc++;
      if (leftWingMesh.visible) dc++;
      if (rightWingMesh.visible) dc++;
    }
    if (takeoffRuneMesh.visible) dc++;
    if (takeoffSpiralMesh.visible) dc++;
    if (machRingMesh.visible) dc++;
    let ribbonsAct = 0;
    if (leftRibbon.mesh.visible) { dc++; ribbonsAct++; }
    if (rightRibbon.mesh.visible) { dc++; ribbonsAct++; }
    if (featherInst.visible && featherInst.count > 0) dc++;
    if (needleInst.visible && needleInst.count > 0) dc++;

    return {
      activeDrawCalls: dc,
      wingsVisible: wingsVis,
      feathersActive: feathersActiveCount,
      ribbonsActive: ribbonsAct
    };
  }

  function dispose() {
    if (disposed) return;
    disposed = true;

    if (wingRig.parent) wingRig.parent.remove(wingRig);
    if (fallbackAdded && fallbackMount.parent) fallbackMount.parent.remove(fallbackMount);
    if (takeoffRuneMesh.parent) takeoffRuneMesh.parent.remove(takeoffRuneMesh);
    if (takeoffSpiralMesh.parent) takeoffSpiralMesh.parent.remove(takeoffSpiralMesh);
    if (machRingMesh.parent) machRingMesh.parent.remove(machRingMesh);
    if (leftRibbon.mesh.parent) leftRibbon.mesh.parent.remove(leftRibbon.mesh);
    if (rightRibbon.mesh.parent) rightRibbon.mesh.parent.remove(rightRibbon.mesh);
    if (featherInst.parent) featherInst.parent.remove(featherInst);
    if (needleInst.parent) needleInst.parent.remove(needleInst);

    spineGeo.dispose();
    leftBuilt.geometry.dispose();
    rightBuilt.geometry.dispose();
    runeGeo.dispose();
    spiralGeo.dispose();
    machGeo.dispose();
    leftRibbon.geo.dispose();
    rightRibbon.geo.dispose();
    featherGeo.dispose();
    needleGeo.dispose();

    wingMat.dispose();
    spineMat.dispose();
    runeMat.dispose();
    spiralMat.dispose();
    machMat.dispose();
    ribbonMat.dispose();
    featherMat.dispose();
    needleMat.dispose();

    wingRig.visible = false;
    spineCoreMesh.visible = false;
    leftWingMesh.visible = false;
    rightWingMesh.visible = false;
    takeoffRuneMesh.visible = false;
    takeoffSpiralMesh.visible = false;
    machRingMesh.visible = false;
    leftRibbon.mesh.visible = false;
    rightRibbon.mesh.visible = false;
    featherInst.visible = false;
    needleInst.visible = false;
    feathersActiveCount = 0;
    needlesActiveCount = 0;
  }

  return {
    onTakeoff,
    onLand,
    onBoostStart,
    update,
    dispose,
    getActiveStats
  };
}
