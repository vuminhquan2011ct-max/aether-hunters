/* ===== UFOTABLE ANIME HYDRO-SPLASH & REALISTIC WATER BURST ENGINE =====
 * Demon Slayer Water Breathing x Cinematic Fluid Splash for Aether Hunters (Three.js r170).
 * Self-contained ES module; zero external runtime dependencies beyond ctx.THREE.
 *
 * Exported API: export function createWaterBurst(ctx)
 *   ctx = { THREE, scene, camera, WATER_Y, groundY, hdWater, S, renderer }
 *   returns {
 *     isWaterImpact(x, z, radius = 3.0),
 *     triggerSlashSpray(x, z, face, range, power),
 *     triggerWaterSpout(x, z, radius, dur, accentHex),
 *     triggerHydroExplosion(x, z, opts),
 *     triggerWaterGather(x, z, radius, dur),
 *     update(dt, t),
 *     dispose(),
 *     getActiveStats()
 *   }
 *
 * Engineering guarantees:
 *   - Sculpted 3D fluted water crowns (x2 instanced) & towering central geyser columns (x2 instanced)
 *   - Multi-ring 3D breaking parting wave walls (x3 instanced) + live hdWater.spawnRipple sync
 *   - Coiled 3-layer helical anime waterspout (Spin & Ultimate Phase 1 Water Gather)
 *   - Sculpted 3D sweeping Water-Breathing slash crest sheet (triggerSlashSpray)
 *   - Ballistic 3D velocity-stretched water droplets (x140, gravity -21 m/s^2, secondary splash-down at WATER_Y)
 *   - Tumbling 3D sunlit foam globules (x64) + soft NormalBlending painted sea-spray mist (x48)
 *   - 0 draw calls when idle; <= 8 draw calls peak (strictly <= 10 DC peak)
 *   - 100% pre-allocated pools & scratch math (ZERO per-frame GC allocations)
 *   - Windows ANGLE/D3D11 safe: EVERY GLSL pow() goes through safePow(max(b, 0.0001), e),
 *     all fragment outputs strictly sub-bloom clamped (main body <= 0.90..0.94, thin spec/foam <= 1.02,
 *     mist <= 0.85 & alpha <= 0.28), NormalBlending (zero bloom whiteout), zero NaNs, headless Node Three.js safe.
 */

const TAU = Math.PI * 2;
const GRAVITY = -21.0; // Realistic anime-cinematic falling water gravity (m/s^2)
const DEFAULT_WATER_Y = -1.2;
const WATER_DETECT_MARGIN = 0.38; // Detects deep lakes, wading shallows & wet shorelines

const MAX_CROWNS = 2;
const MAX_COLUMNS = 2;
const MAX_WAVE_WALLS = 3;
const MAX_DROPS = 140;
const MAX_FOAMS = 64;
const MAX_MIST = 48;
const MAX_SCHED_RIPPLES = 16;

const DROP_IDLE = 0;
const DROP_BALLISTIC = 1;
const DROP_GATHER = 2;

const SPOUT_IDLE = 0;
const SPOUT_SPIN = 1;
const SPOUT_GATHER = 2;

const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const lerp = (a, b, t) => a + (b - a) * t;
const smoothstep = (e0, e1, x) => {
  if (e0 === e1) return x < e0 ? 0 : 1;
  const t = clamp((x - e0) / (e1 - e0), 0, 1);
  return t * t * (3 - 2 * t);
};
const safeNum = (v, fallback) => (Number.isFinite(v) ? v : fallback);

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
 * 1. HEADLESS-SAFE PROCEDURAL SEA-SPRAY MIST TEXTURE (256x256, NormalBlending)
 * ============================================================================ */

function makeCanvas(w, h) {
  if (typeof document !== 'undefined' && typeof document.createElement === 'function') {
    const c = document.createElement('canvas');
    c.width = w;
    c.height = h;
    return c;
  }
  if (typeof OffscreenCanvas !== 'undefined') {
    return new OffscreenCanvas(w, h);
  }
  return null;
}

function get2d(canvas) {
  if (!canvas || typeof canvas.getContext !== 'function') return null;
  try {
    const g = canvas.getContext('2d');
    if (g && typeof g.fillRect === 'function') return g;
  } catch (_) {
    // Headless fallback
  }
  return null;
}

function buildSeaMistTexture(THREE, renderer) {
  const S = 256;
  const canvas = makeCanvas(S, S);
  const g = get2d(canvas);
  const aniso =
    renderer && renderer.capabilities && typeof renderer.capabilities.getMaxAnisotropy === 'function'
      ? clamp(Math.floor(renderer.capabilities.getMaxAnisotropy()), 1, 8)
      : 4;

  if (g) {
    const rnd = makeRng(4271);
    g.clearRect(0, 0, S, S);

    // Layer 1: Soft billowing multi-lobe cool-aqua sea-spray cloud base (#a8dff2, sub-bloom)
    const cx = S * 0.5;
    const cy = S * 0.5;
    for (let i = 0; i < 20; i++) {
      const ang = rnd() * TAU;
      const dist = Math.pow(rnd(), 0.72) * S * 0.23;
      const px = cx + Math.cos(ang) * dist;
      const py = cy + Math.sin(ang) * dist;
      const rad = S * (0.13 + rnd() * 0.14);
      const gr = g.createRadialGradient(px, py, rad * 0.06, px, py, rad);
      const alpha = 0.11 + rnd() * 0.11;
      gr.addColorStop(0.0, `rgba(182, 232, 246, ${alpha.toFixed(3)})`);
      gr.addColorStop(0.45, `rgba(146, 214, 238, ${(alpha * 0.62).toFixed(3)})`);
      gr.addColorStop(0.78, `rgba(92, 186, 224, ${(alpha * 0.22).toFixed(3)})`);
      gr.addColorStop(1.0, 'rgba(72, 170, 214, 0.0)');
      g.fillStyle = gr;
      g.beginPath();
      g.arc(px, py, rad, 0, TAU);
      g.fill();
    }

    // Layer 2: Soft cool-aqua central spray puffs (never harsh pure white)
    for (let i = 0; i < 8; i++) {
      const ang = rnd() * TAU;
      const dist = rnd() * S * 0.14;
      const px = cx + Math.cos(ang) * dist;
      const py = cy + Math.sin(ang) * dist - S * 0.03;
      const rad = S * (0.07 + rnd() * 0.08);
      const gr = g.createRadialGradient(px, py, 0, px, py, rad);
      gr.addColorStop(0.0, 'rgba(206, 240, 250, 0.18)');
      gr.addColorStop(0.6, 'rgba(156, 220, 240, 0.06)');
      gr.addColorStop(1.0, 'rgba(140, 212, 236, 0.0)');
      g.fillStyle = gr;
      g.beginPath();
      g.arc(px, py, rad, 0, TAU);
      g.fill();
    }

    // Layer 3: Fine airborne sea-spray micro-speckles around cloud rim
    for (let i = 0; i < 42; i++) {
      const ang = rnd() * TAU;
      const dist = S * (0.14 + rnd() * 0.27);
      const px = cx + Math.cos(ang) * dist;
      const py = cy + Math.sin(ang) * dist;
      const rDot = 1.0 + rnd() * 2.2;
      const aDot = (0.16 + rnd() * 0.28) * (1.0 - smoothstep(S * 0.30, S * 0.45, dist));
      if (aDot <= 0.02) continue;
      g.fillStyle = `rgba(196, 236, 248, ${aDot.toFixed(3)})`;
      g.beginPath();
      g.arc(px, py, rDot, 0, TAU);
      g.fill();
    }

    // Feathered outer circular vignette mask so billboard edges NEVER clip visibly
    g.globalCompositeOperation = 'destination-in';
    const mask = g.createRadialGradient(cx, cy, S * 0.08, cx, cy, S * 0.48);
    mask.addColorStop(0.0, 'rgba(255,255,255,1.0)');
    mask.addColorStop(0.58, 'rgba(255,255,255,0.88)');
    mask.addColorStop(0.84, 'rgba(255,255,255,0.28)');
    mask.addColorStop(1.0, 'rgba(255,255,255,0.0)');
    g.fillStyle = mask;
    g.fillRect(0, 0, S, S);
    g.globalCompositeOperation = 'source-over';

    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.wrapS = THREE.ClampToEdgeWrapping;
    tex.wrapT = THREE.ClampToEdgeWrapping;
    tex.anisotropy = aniso;
    tex.needsUpdate = true;
    return tex;
  }

  // Headless Node DataTexture fallback (radial feathered soft cloud puff)
  const size = 32;
  const data = new Uint8Array(size * size * 4);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const dx = (x + 0.5) / size * 2 - 1;
      const dy = (y + 0.5) / size * 2 - 1;
      const r = Math.hypot(dx, dy);
      const a = Math.max(0, 1 - r * r);
      const idx = (y * size + x) * 4;
      data[idx] = 168;
      data[idx + 1] = 223;
      data[idx + 2] = 242;
      data[idx + 3] = Math.round(a * a * 210);
    }
  }
  const tex = new THREE.DataTexture(data, size, size, THREE.RGBAFormat);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.needsUpdate = true;
  return tex;
}

/* ============================================================================
 * 2. CUSTOM ANIME-FLUID GLSL SHADERS (100% ANGLE/D3D11 SAFE — ZERO RAW pow!)
 * ============================================================================ */

const GLSL_WATER_COMMON = `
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
    p = p * 2.09 + vec2(11.3, 7.1);
    a *= 0.48;
  }
  return v;
}

// Lacy cellular liquid-foam web (bright along foam filaments, dark inside water bubbles)
float foamLace(vec2 p) {
  float n1 = vnoise(p);
  float n2 = vnoise(p * 2.15 + vec2(4.3, -2.7));
  float ridge = 1.0 - abs(n1 * 2.0 - 1.0);
  float ridge2 = 1.0 - abs(n2 * 2.0 - 1.0);
  return safePow(clamp(ridge * 0.68 + ridge2 * 0.42, 0.0, 1.0), 2.1);
}
`;

// 2A. Sculpted 3D Water Crown & Towering Geyser Column Instanced Shader
//     modeFlag: 0.0 = Erupting Water Crown, 1.0 = Towering Geyser Column
const LIQUID_ERUPT_VERT = `
attribute float aLayer;
attribute vec4 aEruptParam; // (prog, seed, intensity, heightScale)
attribute vec3 aAccentCol;

uniform float uTime;
uniform float uMode; // 0 = crown, 1 = column

varying vec2 vUv;
varying vec3 vWorldPos;
varying vec3 vWorldNorm;
varying vec4 vParam;
varying vec3 vAccent;
varying float vLayer;

void main() {
  vUv = uv;
  vParam = aEruptParam;
  vAccent = aAccentCol;
  vLayer = aLayer;

  float prog = clamp(aEruptParam.x, 0.0, 1.0);
  float seed = aEruptParam.y;
  vec3 pos = position;
  vec3 nrm = normal;

  // Dynamic liquid billowing & upward hydraulic surge along sheet
  float theta = uv.x * 6.2831853;
  float upWave = sin(uv.y * 10.5 - uTime * 11.5 + seed * 17.0 + theta * 3.0);
  float sideChop = cos(theta * 7.0 + uv.y * 6.0 - uTime * 8.5 + seed * 9.0);

  if (uMode < 0.5) {
    // Crown: flares wider and tips curl gracefully outward as the splash matures
    float flareAmt = (0.14 + prog * 0.42) * smoothstep(0.15, 1.0, uv.y);
    float droop = smoothstep(0.50, 1.0, prog) * smoothstep(0.45, 1.0, uv.y) * 0.24;
    vec2 radDir = length(pos.xz) > 0.0001 ? normalize(pos.xz) : vec2(1.0, 0.0);
    pos.xz += radDir * (flareAmt + (upWave * 0.055 + sideChop * 0.045) * uv.y);
    pos.y -= droop;
  } else {
    // Geyser column: vigorous upward churning ripple + dramatic apex umbrella spread
    float apexBloom = smoothstep(0.62, 1.0, uv.y) * (0.12 + prog * 0.36);
    float jetPulse = (upWave * 0.05 + sideChop * 0.04) * smoothstep(0.08, 0.92, uv.y);
    vec2 radDir = length(pos.xz) > 0.0001 ? normalize(pos.xz) : vec2(1.0, 0.0);
    pos.xz += radDir * (apexBloom + jetPulse);
    pos.y -= smoothstep(0.62, 1.0, prog) * smoothstep(0.55, 1.0, uv.y) * 0.16;
  }

  #ifdef USE_INSTANCING
    mat4 worldMat = modelMatrix * instanceMatrix;
  #else
    mat4 worldMat = modelMatrix;
  #endif
  vec4 wp = worldMat * vec4(pos, 1.0);
  vec3 c0 = worldMat[0].xyz;
  vec3 c1 = worldMat[1].xyz;
  vec3 c2 = worldMat[2].xyz;
  vec3 wn = c0 * (nrm.x / max(dot(c0, c0), 0.0001))
          + c1 * (nrm.y / max(dot(c1, c1), 0.0001))
          + c2 * (nrm.z / max(dot(c2, c2), 0.0001));

  vWorldPos = wp.xyz;
  vWorldNorm = normalize(wn + vec3(0.0, 0.0001, 0.0));
  gl_Position = projectionMatrix * viewMatrix * wp;
}
`;

const LIQUID_ERUPT_FRAG = `
uniform float uTime;
uniform float uMode; // 0 = crown, 1 = column
uniform vec3 uSunDir;
uniform float uNight;

varying vec2 vUv;
varying vec3 vWorldPos;
varying vec3 vWorldNorm;
varying vec4 vParam;
varying vec3 vAccent;
varying float vLayer;

${GLSL_WATER_COMMON}

void main() {
  float prog = clamp(vParam.x, 0.0, 1.0);
  float seed = vParam.y;
  float intensity = clamp(vParam.z, 0.3, 2.2);

  if (prog >= 0.998) discard;

  vec3 N = normalize((gl_FrontFacing ? vWorldNorm : -vWorldNorm) + vec3(0.0, 0.0001, 0.0));
  vec3 viewVec = cameraPosition - vWorldPos;
  float viewLen = length(viewVec);
  vec3 V = viewLen > 0.0001 ? (viewVec / viewLen) : vec3(0.0, 1.0, 0.0);
  float ndv = clamp(abs(dot(N, V)), 0.0, 1.0);
  float fresnel = safePow(1.0 - ndv, 2.35);

  vec3 L = normalize(vec3(uSunDir.x, max(0.24, abs(uSunDir.y)), uSunDir.z) + vec3(0.0, 0.0001, 0.0));
  float ndl = clamp(dot(N, L) * 0.5 + 0.5, 0.0, 1.0);
  vec3 H = normalize(L + V + vec3(0.0, 0.0001, 0.0));
  float spec = safePow(clamp(dot(N, H), 0.0, 1.0), 64.0) * (0.46 - uNight * 0.20);
  float backLight = safePow(clamp(dot(-V, L) * 0.5 + 0.5, 0.0, 1.0), 2.8) * (1.0 - uNight * 0.5);

  // Upward-rushing multi-scale liquid flow coordinates
  float flowSpeed = uMode < 0.5 ? 2.65 : 3.45;
  vec2 flowUv = vec2(vUv.x * 7.5 + seed * 3.1, vUv.y * 4.4 - uTime * flowSpeed - prog * 1.4);
  float streaks = fbm(vec2(vUv.x * 13.0 + seed * 5.7, vUv.y * 3.2 - uTime * (flowSpeed * 1.28)));
  float lace = foamLace(flowUv * vec2(1.15, 1.45) + vec2(streaks * 0.45, 0.0));
  float fineNoise = vnoise(vec2(vUv.x * 22.0, vUv.y * 12.0 - uTime * 5.2 + seed * 11.0));

  // Jagged liquid tendrils & lacy sheet perforation at upper rim & collapse phase
  float rimTear = streaks * 0.44 + fineNoise * 0.24;
  float topEdge = 1.0 - smoothstep(0.68 - rimTear * 0.36, 0.99, vUv.y);
  float baseFade = smoothstep(0.0, 0.085, vUv.y);

  // Sheet breaks up into frothy webs & droplets as prog advances (cinematic fluid breakup!)
  float dissolveThresh = smoothstep(0.46, 0.98, prog) * 0.88 + smoothstep(0.66, 0.98, vUv.y) * 0.22;
  float liquidDensity = (streaks * 0.62 + lace * 0.55 + (1.0 - vUv.y) * 0.42) - dissolveThresh;
  float sheetMask = smoothstep(-0.08, 0.24, liquidDensity) * topEdge * baseFade;

  if (sheetMask < 0.025) discard;

  // Linear-calibrated ufotable Water Breathing palette (strictly sub-bloom < 1.08!)
  // Deep Prussian #073a6b -> rich ocean #0d6ea8 -> cerulean #14a8d8 -> turquoise #28d2ee -> cel-ink #0a2244 -> crisp foam
  vec3 deepPrussian = mix(vec3(0.005, 0.044, 0.158), vec3(0.004, 0.022, 0.082), uNight);
  vec3 oceanMid = mix(vec3(0.010, 0.168, 0.405), vec3(0.008, 0.082, 0.225), uNight);
  vec3 ceruleanBody = mix(vec3(0.018, 0.395, 0.685), vec3(0.014, 0.195, 0.420), uNight);
  vec3 vividTurq = mix(vec3(0.042, 0.635, 0.845), vec3(0.032, 0.340, 0.620), uNight);
  vec3 inkNavy = vec3(0.004, 0.016, 0.056); // #0a2244 sumi-e contour stroke
  vec3 foamWhite = mix(vec3(0.84, 0.91, 0.94), vec3(0.48, 0.62, 0.80), uNight * 0.68);

  // Rich cel-stepped liquid volume from deep Prussian shadow to luminous turquoise body
  float litGrad = clamp(ndl * 0.48 + vUv.y * 0.34 + backLight * 0.18 + streaks * 0.22, 0.0, 1.0);
  vec3 waterCol = mix(deepPrussian, oceanMid, smoothstep(0.10, 0.46, litGrad));
  waterCol = mix(waterCol, ceruleanBody, smoothstep(0.38, 0.74, litGrad));
  waterCol = mix(waterCol, vividTurq, smoothstep(0.68, 0.96, litGrad) * 0.62 + fresnel * 0.22);

  // Subtle skill accent tint strictly bounded sub-bloom
  vec3 safeAccent = clamp(vAccent, 0.0, 0.82);
  waterCol = mix(waterCol, safeAccent, clamp(fresnel * 0.18 + streaks * 0.08, 0.0, 0.24));

  // Crisp localized anime cel-white foam crests (breaking rim, root churn, thin lace ridges)
  float crestBand = smoothstep(0.66, 0.94, vUv.y + streaks * 0.20 - 0.08);
  float baseChurn = (1.0 - smoothstep(0.0, 0.19, vUv.y)) * (0.42 + lace * 0.55);
  float streakFoam = smoothstep(0.58, 0.86, lace * 0.85 + streaks * 0.26);
  float foamVal = clamp(crestBand * 0.92 + baseChurn * 0.68 + streakFoam * 0.58, 0.0, 1.0);
  float celFoam = smoothstep(0.46, 0.68, foamVal);

  // Razor-crisp ufotable sumi-e dark-navy ink line along foam border AND outer silhouette rim!
  float foamInk = smoothstep(0.30, 0.44, foamVal) * (1.0 - smoothstep(0.46, 0.58, foamVal));
  float rimInk = smoothstep(0.66, 0.90, fresnel) * (1.0 - celFoam * 0.65);
  float edgeInk = (1.0 - smoothstep(0.02, 0.16, sheetMask)) * 0.75;
  vec3 col = mix(waterCol, inkNavy, clamp(foamInk * 0.68 + rimInk * 0.58 + edgeInk * 0.55, 0.0, 0.82));
  col = mix(col, foamWhite, celFoam * 0.88);
  col = clamp(col, 0.0, 0.92);

  // Tight sub-bloom sunlight diamond sparkle strictly on specular peaks & breaking foam edge
  vec3 sunGlintCol = mix(vec3(0.95, 0.97, 0.98), vec3(0.62, 0.78, 0.95), uNight);
  float edgeSpark = smoothstep(0.62, 0.92, celFoam) * fresnel * (0.14 + 0.04 * intensity);
  col += sunGlintCol * (spec * 0.55 + edgeSpark);

  // Inner crown/column tier slightly deeper Prussian for rich 3D depth layering
  col *= mix(1.0, 0.80, clamp(vLayer, 0.0, 1.0));

  float fadeIn = smoothstep(0.0, 0.08, prog);
  float fadeOut = 1.0 - smoothstep(0.68, 1.0, prog);
  float alpha = sheetMask * fadeIn * fadeOut * mix(0.68, 0.93, clamp(celFoam * 0.55 + fresnel * 0.35, 0.0, 1.0));

  gl_FragColor = vec4(clamp(col, 0.0, 1.02), clamp(alpha, 0.0, 0.93));
}
`;

// 2B. Multi-Ring Sculpted 3D Parting Water Wave Wall Instanced Shader (waveWallInst x3)
const WAVE_WALL_VERT = `
attribute vec4 aWaveParam; // (prog, seed, intensity, curlScale)
attribute vec3 aAccentCol;

uniform float uTime;

varying vec2 vUv;
varying vec3 vWorldPos;
varying vec3 vWorldNorm;
varying vec4 vParam;
varying vec3 vAccent;

void main() {
  vUv = uv;
  vParam = aWaveParam;
  vAccent = aAccentCol;

  float prog = clamp(aWaveParam.x, 0.0, 1.0);
  float seed = aWaveParam.y;
  vec3 pos = position;

  // Dynamic crest surge & curling overhang wave motion
  float theta = uv.x * 6.2831853;
  float chop = sin(theta * 9.0 + uTime * 6.5 + seed * 13.0) * 0.075
             + cos(theta * 15.0 - uTime * 8.2 + seed * 7.0) * 0.045;
  float crestMask = smoothstep(0.20, 0.62, uv.y) * (1.0 - smoothstep(0.66, 0.98, uv.y));
  pos.y += chop * crestMask;

  // Curl the breaking wave lip forward outward as the ring surges across the lake
  vec2 outDir = length(pos.xz) > 0.0001 ? normalize(pos.xz) : vec2(1.0, 0.0);
  pos.xz += outDir * (crestMask * (0.06 + prog * 0.18 + chop * 0.4));

  #ifdef USE_INSTANCING
    mat4 worldMat = modelMatrix * instanceMatrix;
  #else
    mat4 worldMat = modelMatrix;
  #endif
  vec4 wp = worldMat * vec4(pos, 1.0);
  vec3 c0 = worldMat[0].xyz;
  vec3 c1 = worldMat[1].xyz;
  vec3 c2 = worldMat[2].xyz;
  vec3 wn = c0 * (normal.x / max(dot(c0, c0), 0.0001))
          + c1 * (normal.y / max(dot(c1, c1), 0.0001))
          + c2 * (normal.z / max(dot(c2, c2), 0.0001));

  vWorldPos = wp.xyz;
  vWorldNorm = normalize(wn + vec3(0.0, 0.0001, 0.0));
  gl_Position = projectionMatrix * viewMatrix * wp;
}
`;

const WAVE_WALL_FRAG = `
uniform float uTime;
uniform vec3 uSunDir;
uniform float uNight;

varying vec2 vUv;
varying vec3 vWorldPos;
varying vec3 vWorldNorm;
varying vec4 vParam;
varying vec3 vAccent;

${GLSL_WATER_COMMON}

void main() {
  float prog = clamp(vParam.x, 0.0, 1.0);
  float seed = vParam.y;
  if (prog >= 0.998) discard;

  vec3 N = normalize((gl_FrontFacing ? vWorldNorm : -vWorldNorm) + vec3(0.0, 0.0001, 0.0));
  vec3 viewVec = cameraPosition - vWorldPos;
  float viewLen = length(viewVec);
  vec3 V = viewLen > 0.0001 ? (viewVec / viewLen) : vec3(0.0, 1.0, 0.0);
  float ndv = clamp(abs(dot(N, V)), 0.0, 1.0);
  float fresnel = safePow(1.0 - ndv, 2.4);

  vec3 L = normalize(vec3(uSunDir.x, max(0.22, abs(uSunDir.y)), uSunDir.z) + vec3(0.0, 0.0001, 0.0));
  float ndl = clamp(dot(N, L) * 0.5 + 0.5, 0.0, 1.0);
  vec3 H = normalize(L + V + vec3(0.0, 0.0001, 0.0));
  float spec = safePow(clamp(dot(N, H), 0.0, 1.0), 60.0) * (0.42 - uNight * 0.18);

  // Rolling foam lacing over the breaking crest lip (uv.y ~ 0.44..0.64)
  vec2 flow = vec2(vUv.x * 11.0 + seed * 4.1, vUv.y * 4.5 - uTime * 2.9);
  float nFlow = fbm(flow);
  float lace = foamLace(flow * 1.4 + vec2(nFlow * 0.5, 0.0));

  float innerEdge = smoothstep(0.0, 0.14, vUv.y);
  float outerEdge = 1.0 - smoothstep(0.84, 1.0, vUv.y);
  float crestBand = exp(-safePow((vUv.y - 0.53) / 0.14, 2.0));
  float trailingFoam = smoothstep(0.60, 0.88, vUv.y) * lace * 0.58;

  // Linear sub-bloom ufotable breaking wave palette (#073a6b -> #0d6ea8 -> #14a8d8 -> #0a2244 ink -> crisp foam)
  vec3 deepPrussian = mix(vec3(0.005, 0.044, 0.158), vec3(0.004, 0.020, 0.080), uNight);
  vec3 oceanMid = mix(vec3(0.010, 0.168, 0.405), vec3(0.008, 0.080, 0.225), uNight);
  vec3 cerulean = mix(vec3(0.018, 0.395, 0.685), vec3(0.014, 0.195, 0.420), uNight);
  vec3 inkNavy = vec3(0.004, 0.016, 0.056);
  vec3 foamWhite = mix(vec3(0.84, 0.91, 0.94), vec3(0.48, 0.62, 0.80), uNight * 0.68);

  vec3 col = mix(deepPrussian, oceanMid, clamp(ndl * 0.55 + crestBand * 0.25, 0.0, 1.0));
  col = mix(col, cerulean, clamp(fresnel * 0.36 + crestBand * 0.38, 0.0, 0.72));
  col = mix(col, clamp(vAccent, 0.0, 0.80), fresnel * 0.16);

  float foamMask = clamp(crestBand * (0.64 + nFlow * 0.42) + trailingFoam + lace * 0.34, 0.0, 1.0);
  float celFoam = smoothstep(0.48, 0.70, foamMask);
  float inkBand = smoothstep(0.32, 0.46, foamMask) * (1.0 - smoothstep(0.48, 0.60, foamMask));
  float rimInk = smoothstep(0.68, 0.92, fresnel) * (1.0 - celFoam * 0.6);

  col = mix(col, inkNavy, clamp(inkBand * 0.65 + rimInk * 0.52, 0.0, 0.78));
  col = mix(col, foamWhite, celFoam * 0.88);
  col = clamp(col, 0.0, 0.90);
  col += vec3(0.95, 0.97, 0.98) * (spec * 0.52);

  float fadeIn = smoothstep(0.0, 0.10, prog);
  float fadeOut = 1.0 - smoothstep(0.56, 1.0, prog);
  float alpha = innerEdge * outerEdge * fadeIn * fadeOut * mix(0.66, 0.92, celFoam);

  if (alpha < 0.02) discard;
  gl_FragColor = vec4(clamp(col, 0.0, 1.00), clamp(alpha, 0.0, 0.92));
}
`;

// 2C. Swirling Multi-Ribbon Helical Anime Waterspout Shader (spoutMesh)
const WATERSPOUT_VERT = `
attribute float aPart; // 0 = vortex funnel, 1 = coiled helical ribbons, 2 = base collar wave

uniform float uTime;
uniform float uProg;
uniform float uMode; // 0 = Spin Waterspout, 1 = Ultimate Water Gather

varying vec2 vUv;
varying vec3 vWorldPos;
varying vec3 vWorldNorm;
varying float vPart;

void main() {
  vUv = uv;
  vPart = aPart;
  vec3 pos = position;

  // Dynamic helical torsion & breathing surge
  float twistSpeed = uMode < 0.5 ? 8.2 : 5.6;
  float ang = pos.y * (uMode < 0.5 ? 2.4 : 3.2) - uTime * twistSpeed;
  float ca = cos(ang * 0.22);
  float sa = sin(ang * 0.22);
  pos.xz = mat2(ca, -sa, sa, ca) * pos.xz;

  // Gather mode subtly tightens inward as energy charges up
  if (uMode > 0.5 && aPart < 1.5) {
    float squeeze = 1.0 - uProg * 0.26 * smoothstep(0.15, 0.9, pos.y);
    pos.xz *= squeeze;
  }

  float wave = sin(pos.y * 14.0 - uTime * 11.0 + uv.x * 12.566) * 0.035;
  vec2 rad = length(pos.xz) > 0.0001 ? normalize(pos.xz) : vec2(1.0, 0.0);
  pos.xz += rad * wave;

  vec4 wp = modelMatrix * vec4(pos, 1.0);
  vec3 c0 = modelMatrix[0].xyz;
  vec3 c1 = modelMatrix[1].xyz;
  vec3 c2 = modelMatrix[2].xyz;
  vec3 wn = c0 * (normal.x / max(dot(c0, c0), 0.0001))
          + c1 * (normal.y / max(dot(c1, c1), 0.0001))
          + c2 * (normal.z / max(dot(c2, c2), 0.0001));
  vWorldPos = wp.xyz;
  vWorldNorm = normalize(wn + vec3(0.0, 0.0001, 0.0));
  gl_Position = projectionMatrix * viewMatrix * wp;
}
`;

const WATERSPOUT_FRAG = `
uniform float uTime;
uniform float uProg;
uniform float uAlpha;
uniform float uMode; // 0 = Spin Waterspout, 1 = Ultimate Water Gather
uniform vec3 uAccent;
uniform vec3 uSunDir;
uniform float uNight;

varying vec2 vUv;
varying vec3 vWorldPos;
varying vec3 vWorldNorm;
varying float vPart;

${GLSL_WATER_COMMON}

void main() {
  if (uAlpha <= 0.01) discard;

  vec3 N = normalize((gl_FrontFacing ? vWorldNorm : -vWorldNorm) + vec3(0.0, 0.0001, 0.0));
  vec3 viewVec = cameraPosition - vWorldPos;
  float viewLen = length(viewVec);
  vec3 V = viewLen > 0.0001 ? (viewVec / viewLen) : vec3(0.0, 1.0, 0.0);
  float ndv = clamp(abs(dot(N, V)), 0.0, 1.0);
  float fresnel = safePow(1.0 - ndv, 2.2);

  vec3 L = normalize(vec3(uSunDir.x, max(0.24, abs(uSunDir.y)), uSunDir.z) + vec3(0.0, 0.0001, 0.0));
  float ndl = clamp(dot(N, L) * 0.5 + 0.5, 0.0, 1.0);
  vec3 H = normalize(L + V + vec3(0.0, 0.0001, 0.0));
  float spec = safePow(clamp(dot(N, H), 0.0, 1.0), 56.0) * (0.44 - uNight * 0.18);

  // Linear sub-bloom ufotable Water Breathing vortex palette
  vec3 deepPrussian = mix(vec3(0.005, 0.044, 0.158), vec3(0.004, 0.020, 0.080), uNight);
  vec3 oceanMid = mix(vec3(0.010, 0.168, 0.405), vec3(0.008, 0.080, 0.225), uNight);
  vec3 cerulean = mix(vec3(0.018, 0.395, 0.685), vec3(0.014, 0.195, 0.420), uNight);
  vec3 vividTurq = mix(vec3(0.042, 0.635, 0.845), vec3(0.032, 0.340, 0.620), uNight);
  vec3 inkNavy = vec3(0.004, 0.016, 0.056);
  vec3 foamWhite = mix(vec3(0.84, 0.91, 0.94), vec3(0.48, 0.62, 0.80), uNight * 0.68);
  vec3 safeAccent = clamp(uAccent, 0.0, 0.82);

  vec3 col;
  float alpha;

  if (vPart > 0.5 && vPart < 1.5) {
    // Part 1: Sculpted coiled ufotable Water-Breathing helical ribbons!
    float edgeDist = abs(vUv.y - 0.5) * 2.0; // 0 center, 1 edge
    float flow = fbm(vec2(vUv.x * 12.0 - uTime * 4.4, vUv.y * 3.0));
    float lace = foamLace(vec2(vUv.x * 16.0 - uTime * 5.2, vUv.y * 4.5));

    float tipMask = smoothstep(0.0, 0.08, vUv.x) * (1.0 - smoothstep(0.84, 1.0, vUv.x));
    float widthEdge = 1.0 - smoothstep(0.74 - flow * 0.22, 1.0, edgeDist);
    float foamEdge = smoothstep(0.50, 0.80, edgeDist + flow * 0.22);
    float celInk = smoothstep(0.32, 0.48, edgeDist + flow * 0.16) * (1.0 - smoothstep(0.52, 0.66, edgeDist + flow * 0.16));
    float outerStroke = smoothstep(0.66, 0.90, edgeDist) * widthEdge;

    col = mix(deepPrussian, oceanMid, clamp(ndl * 0.55 + 0.25, 0.0, 1.0));
    col = mix(col, cerulean, clamp(0.35 + lace * 0.42, 0.0, 1.0));
    col = mix(col, vividTurq, fresnel * 0.30 + lace * 0.18);
    // Crisp luminous Sakura/Cyan accent on helical ribbon edge (sub-bloom!)
    col = mix(col, safeAccent, clamp(fresnel * 0.28 + foamEdge * 0.18, 0.0, 0.34));
    col = mix(col, inkNavy, clamp(celInk * 0.68 + outerStroke * 0.52, 0.0, 0.80));
    col = mix(col, foamWhite, clamp(foamEdge * 0.86 + lace * 0.32, 0.0, 0.90));
    col = clamp(col, 0.0, 0.92);
    col += vec3(0.95, 0.97, 0.98) * spec * 0.52;

    alpha = tipMask * widthEdge * uAlpha * mix(0.70, 0.92, foamEdge);
  } else if (vPart >= 1.5) {
    // Part 2: Churning foamy base collar ring on WATER_Y
    float swirl = fbm(vec2(vUv.x * 10.0 - uTime * 4.0, vUv.y * 3.5 - uTime * 2.2));
    float lace = foamLace(vec2(vUv.x * 14.0 - uTime * 5.0, vUv.y * 4.0));
    float band = smoothstep(0.0, 0.18, vUv.y) * (1.0 - smoothstep(0.76, 1.0, vUv.y));
    float foam = smoothstep(0.42, 0.72, lace * 0.74 + swirl * 0.42 + (1.0 - abs(vUv.y - 0.45) * 2.0) * 0.32);
    float inkBand = smoothstep(0.28, 0.42, lace * 0.74 + swirl * 0.42) * (1.0 - foam);

    col = mix(oceanMid, cerulean, fresnel * 0.4 + 0.35);
    col = mix(col, safeAccent, fresnel * 0.20);
    col = mix(col, inkNavy, inkBand * 0.55);
    col = mix(col, foamWhite, foam * 0.88);
    col = clamp(col, 0.0, 0.90);
    col += vec3(0.95, 0.97, 0.98) * spec * 0.45;

    alpha = band * uAlpha * mix(0.48, 0.88, foam);
  } else {
    // Part 0: Translucent swirling inner vortex water-curtain (clear center so Kaito stays razor-readable!)
    vec2 spUv = vec2(vUv.x * 6.0 - vUv.y * 3.2 - uTime * 3.8, vUv.y * 4.5 - uTime * 2.8);
    float streaks = fbm(spUv);
    float lace = foamLace(spUv * 1.45);
    float vertEnv = smoothstep(0.0, 0.10, vUv.y) * (1.0 - smoothstep(0.74 - streaks * 0.2, 1.0, vUv.y));
    float foam = smoothstep(0.54, 0.82, lace * 0.78 + streaks * 0.32 + smoothstep(0.66, 0.95, vUv.y) * 0.48);
    float rimInk = smoothstep(0.68, 0.92, fresnel) * (1.0 - foam * 0.6);

    col = mix(deepPrussian, oceanMid, clamp(ndl * 0.45 + streaks * 0.45 + 0.12, 0.0, 1.0));
    col = mix(col, cerulean, fresnel * 0.48 + streaks * 0.22);
    col = mix(col, safeAccent, fresnel * 0.22);
    col = mix(col, inkNavy, rimInk * 0.55);
    col = mix(col, foamWhite, foam * 0.84);
    col = clamp(col, 0.0, 0.90);
    col += vec3(0.95, 0.97, 0.98) * spec * 0.44;

    float modeOpacity = uMode < 0.5 ? 0.48 : 0.34;
    alpha = vertEnv * uAlpha * mix(modeOpacity * 0.35, modeOpacity + 0.28, clamp(fresnel * 0.75 + foam * 0.50, 0.0, 1.0));
  }

  if (alpha < 0.02) discard;
  gl_FragColor = vec4(clamp(col, 0.0, 1.02), clamp(alpha, 0.0, 0.91));
}
`;

// 2D. Sculpted 3D Directional Water-Breathing Slash Wave Sheet Shader (slashArcMesh)
const SLASH_WAVE_VERT = `
uniform float uProg;
uniform float uTime;

varying vec2 vUv;
varying vec3 vWorldPos;
varying vec3 vWorldNorm;

void main() {
  vUv = uv;
  vec3 pos = position;

  // Sweep forward & whip crest tip upward with slash momentum
  float reach = 0.62 + smoothstep(0.0, 0.65, uProg) * 0.58;
  pos.xz *= reach;
  pos.y *= (0.72 + sin(clamp(uProg, 0.0, 1.0) * 3.14159) * 0.52);
  pos.y += sin(uv.x * 16.0 - uTime * 12.0) * 0.06 * uv.y;

  vec4 wp = modelMatrix * vec4(pos, 1.0);
  vec3 c0 = modelMatrix[0].xyz;
  vec3 c1 = modelMatrix[1].xyz;
  vec3 c2 = modelMatrix[2].xyz;
  vec3 wn = c0 * (normal.x / max(dot(c0, c0), 0.0001))
          + c1 * (normal.y / max(dot(c1, c1), 0.0001))
          + c2 * (normal.z / max(dot(c2, c2), 0.0001));
  vWorldPos = wp.xyz;
  vWorldNorm = normalize(wn + vec3(0.0, 0.0001, 0.0));
  gl_Position = projectionMatrix * viewMatrix * wp;
}
`;

const SLASH_WAVE_FRAG = `
uniform float uProg;
uniform float uTime;
uniform float uPower;
uniform vec3 uSunDir;
uniform float uNight;

varying vec2 vUv;
varying vec3 vWorldPos;
varying vec3 vWorldNorm;

${GLSL_WATER_COMMON}

void main() {
  if (uProg >= 0.998) discard;

  vec3 N = normalize((gl_FrontFacing ? vWorldNorm : -vWorldNorm) + vec3(0.0, 0.0001, 0.0));
  vec3 viewVec = cameraPosition - vWorldPos;
  float viewLen = length(viewVec);
  vec3 V = viewLen > 0.0001 ? (viewVec / viewLen) : vec3(0.0, 1.0, 0.0);
  float ndv = clamp(abs(dot(N, V)), 0.0, 1.0);
  float fresnel = safePow(1.0 - ndv, 2.1);

  vec3 L = normalize(vec3(uSunDir.x, max(0.24, abs(uSunDir.y)), uSunDir.z) + vec3(0.0, 0.0001, 0.0));
  vec3 H = normalize(L + V + vec3(0.0, 0.0001, 0.0));
  float spec = safePow(clamp(dot(N, H), 0.0, 1.0), 58.0) * (0.45 - uNight * 0.18);

  // Sweeping directional arc reveal across vUv.x
  float arcSweep = smoothstep(0.0, 0.20, vUv.x) * (1.0 - smoothstep(0.80, 1.0, vUv.x));
  float headCut = smoothstep(uProg * 1.45 + 0.18, uProg * 1.45 - 0.16, vUv.x);
  float tailCut = smoothstep(uProg * 1.05 - 0.35, uProg * 1.05 + 0.05, vUv.x);
  float sweepEnv = arcSweep * max(headCut * tailCut, 1.0 - smoothstep(0.35, 0.95, uProg));

  float flow = fbm(vec2(vUv.x * 10.0 - uTime * 5.2, vUv.y * 4.5 - uTime * 3.0));
  float lace = foamLace(vec2(vUv.x * 14.0 - uTime * 6.0, vUv.y * 5.0));

  float edgeMask = smoothstep(0.0, 0.10, vUv.y) * (1.0 - smoothstep(0.74 - flow * 0.22, 1.0, vUv.y));
  float foamCrest = smoothstep(0.58, 0.86, vUv.y + flow * 0.20 - 0.06);
  float inkStroke = smoothstep(0.42, 0.56, vUv.y + flow * 0.16) * (1.0 - smoothstep(0.58, 0.70, vUv.y + flow * 0.16));

  vec3 deepPrussian = mix(vec3(0.005, 0.044, 0.158), vec3(0.004, 0.020, 0.080), uNight);
  vec3 oceanMid = mix(vec3(0.010, 0.168, 0.405), vec3(0.008, 0.080, 0.225), uNight);
  vec3 cerulean = mix(vec3(0.018, 0.395, 0.685), vec3(0.014, 0.195, 0.420), uNight);
  vec3 inkNavy = vec3(0.004, 0.016, 0.056);
  vec3 foamWhite = mix(vec3(0.84, 0.91, 0.94), vec3(0.48, 0.62, 0.80), uNight * 0.68);

  vec3 col = mix(deepPrussian, oceanMid, clamp(vUv.y * 0.65 + flow * 0.25, 0.0, 1.0));
  col = mix(col, cerulean, clamp(fresnel * 0.42 + lace * 0.28 + vUv.y * 0.35, 0.0, 0.9));
  col = mix(col, inkNavy, clamp(inkStroke * 0.68 + smoothstep(0.68, 0.92, fresnel) * 0.45, 0.0, 0.8));
  col = mix(col, foamWhite, clamp(foamCrest * 0.88 + lace * 0.32, 0.0, 0.90));
  col = clamp(col, 0.0, 0.92);
  col += vec3(0.95, 0.97, 0.98) * (spec * 0.50 * clamp(uPower, 0.6, 1.3));

  float fade = smoothstep(0.0, 0.08, uProg) * (1.0 - smoothstep(0.58, 1.0, uProg));
  float alpha = edgeMask * sweepEnv * fade * mix(0.66, 0.92, foamCrest);
  if (alpha < 0.02) discard;

  gl_FragColor = vec4(clamp(col, 0.0, 1.02), clamp(alpha, 0.0, 0.92));
}
`;

// 2E. Ballistic 3D Velocity-Stretched Water Droplets & Foam Globules Instanced Shader
//     uKind: 0.0 = translucent sunlit turquoise-crystal droplets, 1.0 = frothy bright foam globules
const DROP_FOAM_VERT = `
attribute vec4 aTint; // rgb = tint/accent, a = alpha

varying vec3 vWorldPos;
varying vec3 vWorldNorm;
varying vec4 vTint;
varying float vLocalY;

void main() {
  vTint = aTint;
  vLocalY = position.y;
  #ifdef USE_INSTANCING
    mat4 worldMat = modelMatrix * instanceMatrix;
  #else
    mat4 worldMat = modelMatrix;
  #endif
  vec4 wp = worldMat * vec4(position, 1.0);
  vec3 c0 = worldMat[0].xyz;
  vec3 c1 = worldMat[1].xyz;
  vec3 c2 = worldMat[2].xyz;
  vec3 wn = c0 * (normal.x / max(dot(c0, c0), 0.0001))
          + c1 * (normal.y / max(dot(c1, c1), 0.0001))
          + c2 * (normal.z / max(dot(c2, c2), 0.0001));
  vWorldPos = wp.xyz;
  vWorldNorm = normalize(wn + vec3(0.0, 0.0001, 0.0));
  gl_Position = projectionMatrix * viewMatrix * wp;
}
`;

const DROP_FOAM_FRAG = `
uniform float uKind; // 0 = water droplet, 1 = foam globule
uniform vec3 uSunDir;
uniform float uNight;

varying vec3 vWorldPos;
varying vec3 vWorldNorm;
varying vec4 vTint;
varying float vLocalY;

${GLSL_WATER_COMMON}

void main() {
  float alphaIn = clamp(vTint.a, 0.0, 1.0);
  if (alphaIn <= 0.015) discard;

  vec3 N = normalize(vWorldNorm + vec3(0.0, 0.0001, 0.0));
  vec3 viewVec = cameraPosition - vWorldPos;
  float viewLen = length(viewVec);
  vec3 V = viewLen > 0.0001 ? (viewVec / viewLen) : vec3(0.0, 1.0, 0.0);
  float ndv = clamp(abs(dot(N, V)), 0.0, 1.0);
  float fresnel = safePow(1.0 - ndv, 2.15);

  vec3 L = normalize(vec3(uSunDir.x, max(0.25, abs(uSunDir.y)), uSunDir.z) + vec3(0.0, 0.0001, 0.0));
  float ndl = clamp(dot(N, L) * 0.5 + 0.5, 0.0, 1.0);
  vec3 H = normalize(L + V + vec3(0.0, 0.0001, 0.0));
  float spec = safePow(clamp(dot(N, H), 0.0, 1.0), 64.0) * (0.52 - uNight * 0.22);

  vec3 inkNavy = vec3(0.004, 0.016, 0.056);
  vec3 col;
  float alpha;
  if (uKind < 0.5) {
    // Sleek 3D ufotable water droplet: deep Prussian-cerulean body + crisp dark-navy rim contrast + tiny sun sparkle
    vec3 deepDrop = mix(vec3(0.006, 0.068, 0.215), vec3(0.004, 0.032, 0.115), uNight);
    vec3 cerulDrop = mix(vec3(0.018, 0.415, 0.715), vec3(0.014, 0.210, 0.440), uNight);
    vec3 aquaTip = mix(vec3(0.052, 0.650, 0.860), vec3(0.034, 0.350, 0.620), uNight);

    float tipBright = smoothstep(-0.35, 0.42, vLocalY);
    col = mix(deepDrop, cerulDrop, clamp(ndl * 0.52 + tipBright * 0.38, 0.0, 1.0));
    col = mix(col, aquaTip, smoothstep(0.55, 0.95, ndl + tipBright * 0.25) * 0.55);
    col = mix(col, clamp(vTint.rgb, 0.0, 0.80), 0.18);
    // Crisp dark-blue rim contrast so flying droplets pop cleanly against sunlit sky & lake!
    float rimStroke = smoothstep(0.52, 0.86, fresnel);
    col = mix(col, inkNavy, rimStroke * 0.68);
    col = clamp(col, 0.0, 0.90);
    col += vec3(0.94, 0.98, 1.0) * spec * 0.72;
    alpha = alphaIn * mix(0.74, 0.94, clamp(rimStroke * 0.5 + spec * 0.6, 0.0, 1.0));
  } else {
    // 3D frothy sunlit sea-foam globule: cerulean-aqua underside -> crisp localized foam white top + dark-navy rim
    vec3 shadeFoam = mix(vec3(0.055, 0.295, 0.510), vec3(0.028, 0.135, 0.300), uNight);
    vec3 litFoam = mix(vec3(0.82, 0.90, 0.93), vec3(0.46, 0.60, 0.78), uNight * 0.68);
    float celLit = smoothstep(0.32, 0.66, ndl);
    col = mix(shadeFoam, litFoam, celLit);
    col = mix(col, clamp(vTint.rgb, 0.0, 0.82), 0.10);
    col = mix(col, inkNavy, smoothstep(0.68, 0.94, fresnel) * 0.45);
    col = clamp(col, 0.0, 0.92);
    col += vec3(0.95, 0.97, 0.98) * spec * 0.22;
    alpha = alphaIn * 0.90;
  }

  gl_FragColor = vec4(clamp(col, 0.0, 1.00), clamp(alpha, 0.0, 0.94));
}
`;

// 2F. Soft Billowing Sea-Spray Mist Instanced Shader (mistInst x48, NormalBlending)
const SEA_MIST_VERT = `
attribute vec4 aMistCol; // rgb = soft aqua-white tint, a = opacity

varying vec2 vUv;
varying vec4 vMistCol;

void main() {
  vUv = uv;
  vMistCol = aMistCol;
  #ifdef USE_INSTANCING
    vec4 wp = modelMatrix * instanceMatrix * vec4(position, 1.0);
  #else
    vec4 wp = modelMatrix * vec4(position, 1.0);
  #endif
  gl_Position = projectionMatrix * viewMatrix * wp;
}
`;

const SEA_MIST_FRAG = `
uniform sampler2D uMistMap;
uniform float uNight;

varying vec2 vUv;
varying vec4 vMistCol;

void main() {
  float aIn = clamp(vMistCol.a, 0.0, 1.0);
  if (aIn <= 0.01) discard;

  vec4 tex = texture2D(uMistMap, vUv);
  float alpha = tex.a * aIn;
  if (alpha < 0.015) discard;

  // Cool aqua sea-spray (#a8dff2 linear ~ 0.39, 0.72, 0.84), strictly sub-bloom & light opacity
  vec3 coolAqua = mix(vec3(0.39, 0.72, 0.84), vec3(0.18, 0.38, 0.58), uNight * 0.68);
  vec3 col = tex.rgb * clamp(vMistCol.rgb, 0.0, 0.85) * coolAqua;
  gl_FragColor = vec4(clamp(col, 0.0, 0.85), clamp(alpha, 0.0, 0.28));
}
`;

/* ============================================================================
 * 3. SCULPTED 3D PROCEDURAL FLUID GEOMETRIES (ZERO NaNs, CRISP NORMALS)
 * ============================================================================ */

function mergeGeometriesWithAttr(THREE, parts) {
  let totalVerts = 0;
  let totalIdx = 0;
  for (let p = 0; p < parts.length; p++) {
    totalVerts += parts[p].pos.length / 3;
    totalIdx += parts[p].idx.length;
  }
  const pos = new Float32Array(totalVerts * 3);
  const uv = new Float32Array(totalVerts * 2);
  const layer = new Float32Array(totalVerts);
  const idx = new Uint32Array(totalIdx);

  let vOff = 0;
  let iOff = 0;
  for (let p = 0; p < parts.length; p++) {
    const part = parts[p];
    const vCount = part.pos.length / 3;
    pos.set(part.pos, vOff * 3);
    uv.set(part.uv, vOff * 2);
    layer.fill(part.layer, vOff, vOff + vCount);
    for (let k = 0; k < part.idx.length; k++) {
      idx[iOff + k] = part.idx[k] + vOff;
    }
    vOff += vCount;
    iOff += part.idx.length;
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  geo.setAttribute(parts[0].attrName || 'aLayer', new THREE.BufferAttribute(layer, 1));
  geo.setIndex(new THREE.BufferAttribute(idx, 1));
  geo.computeVertexNormals();
  geo.computeBoundingSphere();
  return geo;
}

// 3A. Sculpted Twin-Tier Fluted Erupting Water Crown (outer flaring petal-spikes + inner splash curtain)
function buildWaterCrownGeo(THREE) {
  function makeCrownTier(radialSegs, heightSegs, baseR, neckR, rimR, hMult, phase, spikeCountA, spikeCountB, layerVal) {
    const cols = radialSegs + 1;
    const rows = heightSegs + 1;
    const pos = new Float32Array(cols * rows * 3);
    const uv = new Float32Array(cols * rows * 2);
    const idx = [];

    for (let j = 0; j < rows; j++) {
      const v = j / heightSegs;
      const vPow = Math.pow(v, 1.55);
      // Concave neck -> sweeping trumpet flare -> slightly curling outer rim
      const baseProfile =
        v < 0.24
          ? lerp(baseR, neckR, smoothstep(0, 0.24, v))
          : lerp(neckR, rimR, Math.pow(smoothstep(0.24, 1.0, v), 1.18));

      for (let i = 0; i < cols; i++) {
        const u = i / radialSegs;
        const theta = u * TAU;

        // Asymmetric multi-harmonic jagged liquid fingers & vertical crown flutes
        const fluteA = Math.sin(theta * spikeCountA + phase);
        const fluteB = Math.cos(theta * spikeCountB - phase * 1.7);
        const fluteC = Math.sin(theta * (spikeCountA + spikeCountB) + 0.9);
        const spikeWave = fluteA * 0.52 + fluteB * 0.34 + fluteC * 0.14; // -1..1

        const rFlute = 1.0 + (fluteA * 0.13 + fluteB * 0.08) * smoothstep(0.12, 0.95, v);
        const r = Math.max(0.08, baseProfile * rFlute);

        // Upper tips pull sharply upward into dramatic splash crown prongs & curl subtly outward at top
        const tipLift = (0.78 + spikeWave * 0.26) * hMult;
        const curlDrop = v > 0.86 ? Math.pow((v - 0.86) / 0.14, 2) * 0.075 * hMult : 0;
        const y = Math.max(-0.04, v * tipLift - curlDrop + (v < 0.06 ? -0.04 * (1 - v / 0.06) : 0));
        const rCurl = r + (v > 0.82 ? Math.pow((v - 0.82) / 0.18, 1.7) * 0.14 * rimR : 0) + vPow * spikeWave * 0.08;

        const vi = j * cols + i;
        pos[vi * 3] = Math.cos(theta) * rCurl;
        pos[vi * 3 + 1] = y;
        pos[vi * 3 + 2] = Math.sin(theta) * rCurl;
        uv[vi * 2] = u;
        uv[vi * 2 + 1] = v;
      }
    }

    for (let j = 0; j < heightSegs; j++) {
      for (let i = 0; i < radialSegs; i++) {
        const a = j * cols + i;
        const b = a + 1;
        const c = (j + 1) * cols + i;
        const d = c + 1;
        idx.push(a, c, b, b, c, d);
      }
    }
    return { pos, uv, idx, layer: layerVal, attrName: 'aLayer' };
  }

  const outerTier = makeCrownTier(44, 18, 0.68, 0.58, 1.18, 1.0, 0.3, 7, 11, 0.0);
  const innerTier = makeCrownTier(30, 12, 0.42, 0.34, 0.72, 1.12, 1.9, 5, 9, 1.0);
  return mergeGeometriesWithAttr(THREE, [outerTier, innerTier]);
}

// 3B. Sculpted Towering Central Geyser Column + 4 Spiraling Liquid Fins (normalized Y: 0..1)
function buildGeyserColumnGeo(THREE) {
  const parts = [];

  // Part 0: Main fluted surging hydraulic pillar with mushrooming apex splash umbrella
  const radialSegs = 32;
  const heightSegs = 22;
  const cols = radialSegs + 1;
  const rows = heightSegs + 1;
  const pos = new Float32Array(cols * rows * 3);
  const uv = new Float32Array(cols * rows * 2);
  const idx = [];

  for (let j = 0; j < rows; j++) {
    const v = j / heightSegs;
    // Wide foaming root -> tight hydraulic waist -> billowing umbrella crest at top
    let baseR;
    if (v < 0.22) {
      baseR = lerp(0.56, 0.31, smoothstep(0, 0.22, v));
    } else if (v < 0.72) {
      baseR = lerp(0.31, 0.36, smoothstep(0.22, 0.72, v));
    } else {
      const topT = smoothstep(0.72, 1.0, v);
      baseR = lerp(0.36, 0.78, Math.pow(topT, 1.15));
    }

    for (let i = 0; i < cols; i++) {
      const u = i / radialSegs;
      const theta = u * TAU;
      const twist = theta + v * 1.45;
      const rib =
        Math.sin(twist * 6.0) * 0.14 +
        Math.cos(twist * 10.0 + 0.8) * 0.08 +
        Math.sin(theta * 14.0 - v * 5.0) * 0.04;
      const r = Math.max(0.10, baseR * (1.0 + rib * smoothstep(0.05, 0.96, v)));

      // Top rim forms dramatic uneven billowing splash plumes
      const apexLobe = v > 0.80 ? (Math.sin(theta * 5.0 + 0.5) * 0.06 + Math.cos(theta * 8.0) * 0.04) * smoothstep(0.80, 1.0, v) : 0;
      const umbrellaDroop = v > 0.92 ? Math.pow((v - 0.92) / 0.08, 2) * 0.055 : 0;
      const y = clamp(v + apexLobe - umbrellaDroop, -0.02, 1.04);

      const vi = j * cols + i;
      pos[vi * 3] = Math.cos(theta) * r;
      pos[vi * 3 + 1] = y;
      pos[vi * 3 + 2] = Math.sin(theta) * r;
      uv[vi * 2] = u;
      uv[vi * 2 + 1] = v;
    }
  }

  for (let j = 0; j < heightSegs; j++) {
    for (let i = 0; i < radialSegs; i++) {
      const a = j * cols + i;
      const b = a + 1;
      const c = (j + 1) * cols + i;
      const d = c + 1;
      idx.push(a, c, b, b, c, d);
    }
  }
  parts.push({ pos, uv, idx, layer: 0.0, attrName: 'aLayer' });

  // Part 1: 4 sculpted spiraling anime water-tendril fins leaping up the geyser column
  const finCount = 4;
  const finSteps = 16;
  const finW = 3;
  for (let f = 0; f < finCount; f++) {
    const startAng = (f / finCount) * TAU + 0.4;
    const fPos = new Float32Array((finSteps + 1) * finW * 3);
    const fUv = new Float32Array((finSteps + 1) * finW * 2);
    const fIdx = [];

    for (let j = 0; j <= finSteps; j++) {
      const v = j / finSteps;
      const y = lerp(0.06, 0.96, v);
      const ang = startAng + v * 2.25;
      const baseRadius = lerp(0.36, 0.42, v) + smoothstep(0.68, 1.0, v) * 0.34;
      const finReach = Math.sin(v * Math.PI) * (0.28 + (f % 2) * 0.08);
      const ca = Math.cos(ang);
      const sa = Math.sin(ang);
      const tx = -sa;
      const tz = ca;

      for (let w = 0; w < finW; w++) {
        const wt = w / (finW - 1); // 0 inner root -> 1 outer razor tip
        const r = baseRadius + wt * finReach;
        const curlSide = wt * wt * 0.14;
        const vi = j * finW + w;
        fPos[vi * 3] = ca * r + tx * curlSide;
        fPos[vi * 3 + 1] = y + wt * 0.04;
        fPos[vi * 3 + 2] = sa * r + tz * curlSide;
        fUv[vi * 2] = wt * 0.5 + f * 0.25;
        fUv[vi * 2 + 1] = v;
      }
    }
    for (let j = 0; j < finSteps; j++) {
      for (let w = 0; w < finW - 1; w++) {
        const a = j * finW + w;
        const b = a + 1;
        const c = (j + 1) * finW + w;
        const d = c + 1;
        fIdx.push(a, c, b, b, c, d);
      }
    }
    parts.push({ pos: fPos, uv: fUv, idx: fIdx, layer: 1.0, attrName: 'aLayer' });
  }

  return mergeGeometriesWithAttr(THREE, parts);
}

// 3C. Sculpted 3D Breaking Parting Water Wave-Crest Wall Ring (cross-section curls outward!)
function buildWaveWallGeo(THREE) {
  const radialSegs = 52;
  const profileSegs = 12;
  const cols = radialSegs + 1;
  const rows = profileSegs + 1;
  const pos = new Float32Array(cols * rows * 3);
  const uv = new Float32Array(cols * rows * 2);
  const idx = [];

  // Hand-sculpted breaking tsunami wave cross-section (r, y) for v = 0..1
  const profR = [0.68, 0.75, 0.82, 0.88, 0.93, 0.99, 1.05, 1.08, 1.12, 1.18, 1.25, 1.33, 1.42];
  const profY = [-0.06, 0.08, 0.30, 0.58, 0.84, 1.00, 0.94, 0.74, 0.52, 0.33, 0.16, 0.04, -0.05];

  for (let j = 0; j < rows; j++) {
    const v = j / profileSegs;
    const baseR = profR[j];
    const baseY = profY[j];
    const crestInfluence = smoothstep(0.15, 0.55, v) * (1.0 - smoothstep(0.75, 1.0, v));

    for (let i = 0; i < cols; i++) {
      const u = i / radialSegs;
      const theta = u * TAU;
      const chop =
        Math.sin(theta * 7.0 + 0.5) * 0.11 +
        Math.cos(theta * 12.0 - 0.9) * 0.07 +
        Math.sin(theta * 19.0 + 1.4) * 0.03;

      const r = baseR * (1.0 + chop * 0.35 * crestInfluence);
      const y = baseY * (1.0 + chop * 1.15 * crestInfluence);

      const vi = j * cols + i;
      pos[vi * 3] = Math.cos(theta) * r;
      pos[vi * 3 + 1] = y;
      pos[vi * 3 + 2] = Math.sin(theta) * r;
      uv[vi * 2] = u;
      uv[vi * 2 + 1] = v;
    }
  }

  for (let j = 0; j < profileSegs; j++) {
    for (let i = 0; i < radialSegs; i++) {
      const a = j * cols + i;
      const b = a + 1;
      const c = (j + 1) * cols + i;
      const d = c + 1;
      idx.push(a, c, b, b, c, d);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  geo.setIndex(idx);
  geo.computeVertexNormals();
  geo.computeBoundingSphere();
  return geo;
}

// 3D. Coiled 3-Layer Helical Anime Waterspout (core funnel + 3 sculpted water-current ribbons + base collar)
function buildWaterspoutGeo(THREE) {
  const parts = [];

  // Part 0: Translucent swirling inner vortex funnel (Y: 0..1, R: 0.42..0.95)
  {
    const rSegs = 32;
    const hSegs = 16;
    const cols = rSegs + 1;
    const rows = hSegs + 1;
    const pos = new Float32Array(cols * rows * 3);
    const uv = new Float32Array(cols * rows * 2);
    const idx = [];

    for (let j = 0; j < rows; j++) {
      const v = j / hSegs;
      const rBase = lerp(0.42, 0.96, Math.pow(v, 1.35)) + Math.sin(v * Math.PI) * 0.08;
      for (let i = 0; i < cols; i++) {
        const u = i / rSegs;
        const theta = u * TAU;
        const ridge = Math.sin(theta * 5.0 - v * 9.0) * 0.07;
        const r = rBase * (1.0 + ridge);
        const vi = j * cols + i;
        pos[vi * 3] = Math.cos(theta) * r;
        pos[vi * 3 + 1] = v;
        pos[vi * 3 + 2] = Math.sin(theta) * r;
        uv[vi * 2] = u;
        uv[vi * 2 + 1] = v;
      }
    }
    for (let j = 0; j < hSegs; j++) {
      for (let i = 0; i < rSegs; i++) {
        const a = j * cols + i;
        const b = a + 1;
        const c = (j + 1) * cols + i;
        const d = c + 1;
        idx.push(a, c, b, b, c, d);
      }
    }
    parts.push({ pos, uv, idx, layer: 0.0, attrName: 'aPart' });
  }

  // Part 1: 3 coiled helical anime Water-Breathing sculpted ribbons spiraling upward!
  const ribbonCount = 3;
  const lenSteps = 44;
  const crossSegs = 4;
  const crossCols = crossSegs + 1;
  for (let k = 0; k < ribbonCount; k++) {
    const phase = (k / ribbonCount) * TAU;
    const pos = new Float32Array((lenSteps + 1) * crossCols * 3);
    const uv = new Float32Array((lenSteps + 1) * crossCols * 2);
    const idx = [];
    const turns = 1.95 + (k % 2) * 0.25;

    for (let j = 0; j <= lenSteps; j++) {
      const t = j / lenSteps;
      const theta = phase + t * TAU * turns;
      const yCenter = lerp(0.03, 1.04, t);
      const rCenter = lerp(0.56, 1.16, Math.pow(t, 1.15)) + Math.sin(t * Math.PI * 3.0 + k) * 0.08;
      // Taper ribbon width smoothly at bottom root and whip-like top tip
      const halfW = (0.14 + Math.sin(t * Math.PI) * 0.13) * (1.0 - smoothstep(0.82, 1.0, t) * 0.65);

      const ca = Math.cos(theta);
      const sa = Math.sin(theta);

      for (let w = 0; w < crossCols; w++) {
        const wt = w / crossSegs; // 0..1 across ribbon height/curl
        const signed = (wt - 0.5) * 2.0; // -1..1
        // Sculpted curved wave-ribbon cross-section (convex liquid belly + flared foam edges)
        const bulge = (1.0 - signed * signed) * 0.12;
        const scallop = Math.sin(t * 22.0 + k * 2.1) * 0.035 * Math.abs(signed);
        const r = rCenter + bulge + signed * 0.06 + scallop;
        const y = yCenter + signed * halfW;

        const vi = j * crossCols + w;
        pos[vi * 3] = ca * r;
        pos[vi * 3 + 1] = Math.max(-0.02, y);
        pos[vi * 3 + 2] = sa * r;
        uv[vi * 2] = t;
        uv[vi * 2 + 1] = wt;
      }
    }
    for (let j = 0; j < lenSteps; j++) {
      for (let w = 0; w < crossSegs; w++) {
        const a = j * crossCols + w;
        const b = a + 1;
        const c = (j + 1) * crossCols + w;
        const d = c + 1;
        idx.push(a, c, b, b, c, d);
      }
    }
    parts.push({ pos, uv, idx, layer: 1.0, attrName: 'aPart' });
  }

  // Part 2: Churning base splash collar wave around WATER_Y
  {
    const rSegs = 36;
    const pSegs = 6;
    const cols = rSegs + 1;
    const rows = pSegs + 1;
    const pos = new Float32Array(cols * rows * 3);
    const uv = new Float32Array(cols * rows * 2);
    const idx = [];
    const cR = [0.46, 0.60, 0.76, 0.94, 1.12, 1.28, 1.44];
    const cY = [-0.03, 0.12, 0.24, 0.22, 0.14, 0.05, -0.03];

    for (let j = 0; j < rows; j++) {
      const v = j / pSegs;
      for (let i = 0; i < cols; i++) {
        const u = i / rSegs;
        const theta = u * TAU;
        const wave = 1.0 + Math.sin(theta * 8.0) * 0.12 * Math.sin(v * Math.PI);
        const vi = j * cols + i;
        pos[vi * 3] = Math.cos(theta) * cR[j] * wave;
        pos[vi * 3 + 1] = cY[j] * wave;
        pos[vi * 3 + 2] = Math.sin(theta) * cR[j] * wave;
        uv[vi * 2] = u;
        uv[vi * 2 + 1] = v;
      }
    }
    for (let j = 0; j < pSegs; j++) {
      for (let i = 0; i < rSegs; i++) {
        const a = j * cols + i;
        const b = a + 1;
        const c = (j + 1) * cols + i;
        const d = c + 1;
        idx.push(a, c, b, b, c, d);
      }
    }
    parts.push({ pos, uv, idx, layer: 2.0, attrName: 'aPart' });
  }

  return mergeGeometriesWithAttr(THREE, parts);
}

// 3E. Sculpted 3D Sweeping Directional Water-Breathing Slash Wave Arc (oriented along +Z forward!)
function buildSlashWaveGeo(THREE) {
  const arcSegs = 28;
  const widthSegs = 8;
  const cols = arcSegs + 1;
  const rows = widthSegs + 1;
  const pos = new Float32Array(cols * rows * 3);
  const uv = new Float32Array(cols * rows * 2);
  const idx = [];

  const arcHalf = 1.18; // ~135 degree sweeping slash fan around +Z forward!

  for (let j = 0; j < rows; j++) {
    const v = j / widthSegs; // 0 = water surface root -> 1 = curled foaming upper blade crest
    for (let i = 0; i < cols; i++) {
      const u = i / arcSegs;
      const ang = lerp(-arcHalf, arcHalf, u);
      const centerEnv = Math.sin(u * Math.PI); // tallest & deepest at front center
      const claw = Math.sin(u * Math.PI * 7.0) * 0.08 * smoothstep(0.45, 1.0, v);

      const r = lerp(0.55, 1.18, Math.pow(v, 0.85)) * (0.78 + centerEnv * 0.32) + claw;
      const curlForward = v > 0.72 ? Math.pow((v - 0.72) / 0.28, 1.6) * 0.14 : 0;
      const y =
        -0.05 * (1.0 - v) +
        Math.sin(v * Math.PI * 0.62) * (0.38 + centerEnv * 0.68) +
        claw * 1.4 -
        curlForward * 0.35;

      // Forward is +Z: x = sin(ang)*r, z = cos(ang)*r
      const vi = j * cols + i;
      pos[vi * 3] = Math.sin(ang) * (r + curlForward);
      pos[vi * 3 + 1] = y;
      pos[vi * 3 + 2] = Math.cos(ang) * (r + curlForward);
      uv[vi * 2] = u;
      uv[vi * 2 + 1] = v;
    }
  }

  for (let j = 0; j < widthSegs; j++) {
    for (let i = 0; i < arcSegs; i++) {
      const a = j * cols + i;
      const b = a + 1;
      const c = (j + 1) * cols + i;
      const d = c + 1;
      idx.push(a, c, b, b, c, d);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  geo.setIndex(idx);
  geo.computeVertexNormals();
  geo.computeBoundingSphere();
  return geo;
}

// 3F. Sculpted 3D Hydrodynamic Teardrop Water Droplet (aligned along +Y velocity axis)
function buildDropletGeo(THREE) {
  const rSegs = 8;
  const hSegs = 6;
  const cols = rSegs + 1;
  const rows = hSegs + 1;
  const pos = new Float32Array(cols * rows * 3);
  const idx = [];

  for (let j = 0; j < rows; j++) {
    const v = j / hSegs; // 0 = tapered trailing tail (-0.65), 1 = rounded leading nose (+0.45)
    const y = lerp(-0.65, 0.45, v);
    // Hydrodynamic teardrop radius profile: sharp tail -> bulbous front nose
    const rad =
      v <= 0.001 || v >= 0.999
        ? 0.002
        : Math.sin(Math.pow(v, 0.62) * Math.PI) * 0.28;

    for (let i = 0; i < cols; i++) {
      const theta = (i / rSegs) * TAU;
      const vi = j * cols + i;
      pos[vi * 3] = Math.cos(theta) * rad;
      pos[vi * 3 + 1] = y;
      pos[vi * 3 + 2] = Math.sin(theta) * rad;
    }
  }

  for (let j = 0; j < hSegs; j++) {
    for (let i = 0; i < rSegs; i++) {
      const a = j * cols + i;
      const b = a + 1;
      const c = (j + 1) * cols + i;
      const d = c + 1;
      idx.push(a, b, c, b, d, c);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setIndex(idx);
  geo.computeVertexNormals();
  geo.computeBoundingSphere();
  return geo;
}

// 3G. Sculpted 3D Bubbly Organic Sea-Foam Globule Cluster
function buildFoamGlobuleGeo(THREE) {
  const base = new THREE.IcosahedronGeometry(0.24, 1);
  const pos = base.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    const bump =
      1.0 +
      0.22 * Math.sin(x * 16.0 + y * 11.0) +
      0.16 * Math.cos(z * 14.0 - x * 9.0);
    pos.setXYZ(i, x * bump, y * bump * 0.86, z * bump);
  }
  pos.needsUpdate = true;
  base.computeVertexNormals();
  base.computeBoundingSphere();
  return base;
}

/* ============================================================================
 * 4. MAIN FACTORY: createWaterBurst(ctx)
 * ============================================================================ */

export function createWaterBurst(ctx = {}) {
  const safeCtx = ctx && typeof ctx === 'object' ? ctx : {};
  const THREE = safeCtx.THREE || null;
  const scene = safeCtx.scene || null;
  const camera = safeCtx.camera || null;
  const WATER_Y = safeNum(safeCtx.WATER_Y, DEFAULT_WATER_Y);
  const groundY = typeof safeCtx.groundY === 'function' ? safeCtx.groundY : null;
  const hdWater = safeCtx.hdWater || null;
  const S = safeCtx.S || null;
  const renderer = safeCtx.renderer || null;

  function sampleGround(wx, wz) {
    if (!groundY) return WATER_Y + 2.0;
    const h = groundY(wx, wz);
    return Number.isFinite(h) ? h : WATER_Y + 2.0;
  }

  // Always-available water detection (works identically in headless or no-Three tests!)
  function isWaterImpact(x, z, radius = 3.0) {
    const sx = safeNum(x, 0);
    const sz = safeNum(z, 0);
    const r = clamp(safeNum(radius, 3.0), 0.25, 18.0);
    if (!groundY) {
      return { inWater: false, onShore: false, waterFrac: 0, waterY: WATER_Y };
    }
    const thresh = WATER_Y + WATER_DETECT_MARGIN;
    const h0 = sampleGround(sx, sz);
    const h1 = sampleGround(sx + r, sz);
    const h2 = sampleGround(sx - r, sz);
    const h3 = sampleGround(sx, sz + r);
    const h4 = sampleGround(sx, sz - r);

    const cIn = h0 <= thresh;
    let hits = cIn ? 1 : 0;
    if (h1 <= thresh) hits++;
    if (h2 <= thresh) hits++;
    if (h3 <= thresh) hits++;
    if (h4 <= thresh) hits++;

    const waterFrac = hits * 0.2;
    const inWater = cIn || waterFrac >= 0.6;
    const onShore = (waterFrac > 0 && waterFrac < 1.0) || (cIn && h0 > WATER_Y - 0.30);
    return { inWater, onShore, waterFrac, waterY: WATER_Y };
  }

  // Headless / missing THREE or scene no-op guard
  if (!THREE || !scene) {
    return {
      isWaterImpact,
      triggerSlashSpray() {},
      triggerWaterSpout() {},
      triggerHydroExplosion() {},
      triggerWaterGather() {},
      update() {},
      dispose() {},
      getActiveStats() {
        return {
          activeCrowns: 0,
          activeColumns: 0,
          activeWaveWalls: 0,
          activeSpouts: 0,
          activeDrops: 0,
          activeFoams: 0,
          activeMist: 0,
          visibleMeshes: 0,
          drawCalls: 0,
          splashDownCount: 0,
        };
      },
    };
  }

  // Quality budget multiplier from ctx.S?.preset
  function getQualityScale() {
    const preset = S && Number.isFinite(S.preset) ? S.preset : 2;
    if (preset <= 0) return 0.55;
    if (preset === 1) return 0.78;
    return 1.0;
  }

  function spawnRippleSafe(x, z, strength) {
    if (hdWater && typeof hdWater.spawnRipple === 'function' && Number.isFinite(x) && Number.isFinite(z)) {
      hdWater.spawnRipple(x, z, clamp(safeNum(strength, 1.0), 0.2, 2.5));
    }
  }

  const root = new THREE.Group();
  root.name = 'water_burst_root';
  scene.add(root);

  const rnd = makeRng(202607);
  const rand = (a, b) => a + rnd() * (b - a);

  // Shared live sun/night uniforms (auto-synced with hdWater if present)
  const sharedSunDir = new THREE.Vector3(0.54, 0.74, 0.40).normalize();
  let sharedNight = 0.0;

  /* --------------------------------------------------------------------------
   * 4A. TEXTURES, GEOMETRIES, MATERIALS & POOLED MESHES (8 MESHES MAX -> <= 8 DC)
   * -------------------------------------------------------------------------- */

  const mistTex = buildSeaMistTexture(THREE, renderer);

  // 1. Erupting Water Crowns (InstancedMesh x2, 1 DC)
  const crownGeo = buildWaterCrownGeo(THREE);
  const crownParamArr = new Float32Array(MAX_CROWNS * 4);
  const crownColArr = new Float32Array(MAX_CROWNS * 3);
  const crownParamAttr = new THREE.InstancedBufferAttribute(crownParamArr, 4);
  const crownColAttr = new THREE.InstancedBufferAttribute(crownColArr, 3);
  crownParamAttr.setUsage(THREE.DynamicDrawUsage);
  crownColAttr.setUsage(THREE.DynamicDrawUsage);
  crownGeo.setAttribute('aEruptParam', crownParamAttr);
  crownGeo.setAttribute('aAccentCol', crownColAttr);

  const crownMat = new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uMode: { value: 0.0 },
      uSunDir: { value: sharedSunDir },
      uNight: { value: 0.0 },
    },
    vertexShader: LIQUID_ERUPT_VERT,
    fragmentShader: LIQUID_ERUPT_FRAG,
    transparent: true,
    depthWrite: false,
    depthTest: true,
    side: THREE.DoubleSide,
    blending: THREE.NormalBlending,
  });
  const crownInst = new THREE.InstancedMesh(crownGeo, crownMat, MAX_CROWNS);
  crownInst.count = 0;
  crownInst.visible = false;
  crownInst.frustumCulled = false;
  crownInst.renderOrder = 16;
  root.add(crownInst);

  // 2. Towering Central Geyser Columns (InstancedMesh x2, 1 DC)
  const columnGeo = buildGeyserColumnGeo(THREE);
  const columnParamArr = new Float32Array(MAX_COLUMNS * 4);
  const columnColArr = new Float32Array(MAX_COLUMNS * 3);
  const columnParamAttr = new THREE.InstancedBufferAttribute(columnParamArr, 4);
  const columnColAttr = new THREE.InstancedBufferAttribute(columnColArr, 3);
  columnParamAttr.setUsage(THREE.DynamicDrawUsage);
  columnColAttr.setUsage(THREE.DynamicDrawUsage);
  columnGeo.setAttribute('aEruptParam', columnParamAttr);
  columnGeo.setAttribute('aAccentCol', columnColAttr);

  const columnMat = new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uMode: { value: 1.0 },
      uSunDir: { value: sharedSunDir },
      uNight: { value: 0.0 },
    },
    vertexShader: LIQUID_ERUPT_VERT,
    fragmentShader: LIQUID_ERUPT_FRAG,
    transparent: true,
    depthWrite: false,
    depthTest: true,
    side: THREE.DoubleSide,
    blending: THREE.NormalBlending,
  });
  const columnInst = new THREE.InstancedMesh(columnGeo, columnMat, MAX_COLUMNS);
  columnInst.count = 0;
  columnInst.visible = false;
  columnInst.frustumCulled = false;
  columnInst.renderOrder = 17;
  root.add(columnInst);

  // 3. Multi-Ring Parting Water Wave Walls (InstancedMesh x3, 1 DC)
  const waveWallGeo = buildWaveWallGeo(THREE);
  const waveParamArr = new Float32Array(MAX_WAVE_WALLS * 4);
  const waveColArr = new Float32Array(MAX_WAVE_WALLS * 3);
  const waveParamAttr = new THREE.InstancedBufferAttribute(waveParamArr, 4);
  const waveColAttr = new THREE.InstancedBufferAttribute(waveColArr, 3);
  waveParamAttr.setUsage(THREE.DynamicDrawUsage);
  waveColAttr.setUsage(THREE.DynamicDrawUsage);
  waveWallGeo.setAttribute('aWaveParam', waveParamAttr);
  waveWallGeo.setAttribute('aAccentCol', waveColAttr);

  const waveWallMat = new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uSunDir: { value: sharedSunDir },
      uNight: { value: 0.0 },
    },
    vertexShader: WAVE_WALL_VERT,
    fragmentShader: WAVE_WALL_FRAG,
    transparent: true,
    depthWrite: false,
    depthTest: true,
    side: THREE.DoubleSide,
    blending: THREE.NormalBlending,
  });
  const waveWallInst = new THREE.InstancedMesh(waveWallGeo, waveWallMat, MAX_WAVE_WALLS);
  waveWallInst.count = 0;
  waveWallInst.visible = false;
  waveWallInst.frustumCulled = false;
  waveWallInst.renderOrder = 14;
  root.add(waveWallInst);

  // 4. Coiled Helical Anime Waterspout (Mesh x1, 1 DC)
  const spoutGeo = buildWaterspoutGeo(THREE);
  const spoutMat = new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uProg: { value: 0 },
      uAlpha: { value: 0 },
      uMode: { value: 0 },
      uAccent: { value: new THREE.Color(0x48eeff) },
      uSunDir: { value: sharedSunDir },
      uNight: { value: 0.0 },
    },
    vertexShader: WATERSPOUT_VERT,
    fragmentShader: WATERSPOUT_FRAG,
    transparent: true,
    depthWrite: false,
    depthTest: true,
    side: THREE.DoubleSide,
    blending: THREE.NormalBlending,
  });
  const spoutMesh = new THREE.Mesh(spoutGeo, spoutMat);
  spoutMesh.visible = false;
  spoutMesh.frustumCulled = false;
  spoutMesh.renderOrder = 18;
  root.add(spoutMesh);

  // 5. Directional Water-Breathing Slash Wave Sheet (Mesh x1, 1 DC)
  const slashArcGeo = buildSlashWaveGeo(THREE);
  const slashArcMat = new THREE.ShaderMaterial({
    uniforms: {
      uProg: { value: 1 },
      uTime: { value: 0 },
      uPower: { value: 1 },
      uSunDir: { value: sharedSunDir },
      uNight: { value: 0.0 },
    },
    vertexShader: SLASH_WAVE_VERT,
    fragmentShader: SLASH_WAVE_FRAG,
    transparent: true,
    depthWrite: false,
    depthTest: true,
    side: THREE.DoubleSide,
    blending: THREE.NormalBlending,
  });
  const slashArcMesh = new THREE.Mesh(slashArcGeo, slashArcMat);
  slashArcMesh.visible = false;
  slashArcMesh.frustumCulled = false;
  slashArcMesh.renderOrder = 18;
  root.add(slashArcMesh);

  // 6. Ballistic 3D Velocity-Stretched Water Droplets (InstancedMesh x140, 1 DC)
  const dropGeo = buildDropletGeo(THREE);
  const dropTintArr = new Float32Array(MAX_DROPS * 4);
  const dropTintAttr = new THREE.InstancedBufferAttribute(dropTintArr, 4);
  dropTintAttr.setUsage(THREE.DynamicDrawUsage);
  dropGeo.setAttribute('aTint', dropTintAttr);

  const dropMat = new THREE.ShaderMaterial({
    uniforms: {
      uKind: { value: 0.0 },
      uSunDir: { value: sharedSunDir },
      uNight: { value: 0.0 },
    },
    vertexShader: DROP_FOAM_VERT,
    fragmentShader: DROP_FOAM_FRAG,
    transparent: true,
    depthWrite: false,
    depthTest: true,
    side: THREE.FrontSide,
    blending: THREE.NormalBlending,
  });
  const dropInst = new THREE.InstancedMesh(dropGeo, dropMat, MAX_DROPS);
  dropInst.count = 0;
  dropInst.visible = false;
  dropInst.frustumCulled = false;
  dropInst.renderOrder = 19;
  root.add(dropInst);

  // 7. Tumbling 3D Sunlit Sea-Foam Globules (InstancedMesh x64, 1 DC)
  const foamGeo = buildFoamGlobuleGeo(THREE);
  const foamTintArr = new Float32Array(MAX_FOAMS * 4);
  const foamTintAttr = new THREE.InstancedBufferAttribute(foamTintArr, 4);
  foamTintAttr.setUsage(THREE.DynamicDrawUsage);
  foamGeo.setAttribute('aTint', foamTintAttr);

  const foamMat = new THREE.ShaderMaterial({
    uniforms: {
      uKind: { value: 1.0 },
      uSunDir: { value: sharedSunDir },
      uNight: { value: 0.0 },
    },
    vertexShader: DROP_FOAM_VERT,
    fragmentShader: DROP_FOAM_FRAG,
    transparent: true,
    depthWrite: false,
    depthTest: true,
    side: THREE.FrontSide,
    blending: THREE.NormalBlending,
  });
  const foamInst = new THREE.InstancedMesh(foamGeo, foamMat, MAX_FOAMS);
  foamInst.count = 0;
  foamInst.visible = false;
  foamInst.frustumCulled = false;
  foamInst.renderOrder = 20;
  root.add(foamInst);

  // 8. Soft Billowing Sea-Spray Mist Clouds (InstancedMesh x48, 1 DC, NormalBlending)
  const mistGeo = new THREE.PlaneGeometry(1, 1);
  const mistColArr = new Float32Array(MAX_MIST * 4);
  const mistColAttr = new THREE.InstancedBufferAttribute(mistColArr, 4);
  mistColAttr.setUsage(THREE.DynamicDrawUsage);
  mistGeo.setAttribute('aMistCol', mistColAttr);

  const mistMat = new THREE.ShaderMaterial({
    uniforms: {
      uMistMap: { value: mistTex },
      uNight: { value: 0.0 },
    },
    vertexShader: SEA_MIST_VERT,
    fragmentShader: SEA_MIST_FRAG,
    transparent: true,
    depthWrite: false,
    depthTest: true,
    side: THREE.DoubleSide,
    blending: THREE.NormalBlending,
  });
  const mistInst = new THREE.InstancedMesh(mistGeo, mistMat, MAX_MIST);
  mistInst.count = 0;
  mistInst.visible = false;
  mistInst.frustumCulled = false;
  mistInst.renderOrder = 15;
  root.add(mistInst);

  /* --------------------------------------------------------------------------
   * 4B. PRE-ALLOCATED SIMULATION POOLS & ZERO-GC SCRATCH MATH
   * -------------------------------------------------------------------------- */

  const crowns = [];
  for (let i = 0; i < MAX_CROWNS; i++) {
    crowns.push({
      active: false,
      delay: 0,
      age: 0,
      dur: 1.5,
      x: 0,
      z: 0,
      rotY: 0,
      rStart: 1.2,
      rEnd: 5.5,
      height: 5.5,
      intensity: 1.0,
      seed: i * 1.7 + 0.4,
      r: 0.35,
      g: 0.92,
      b: 1.0,
    });
  }
  let crownHead = 0;

  const columns = [];
  for (let i = 0; i < MAX_COLUMNS; i++) {
    columns.push({
      active: false,
      delay: 0,
      age: 0,
      dur: 1.7,
      x: 0,
      z: 0,
      rotY: 0,
      radius: 2.2,
      height: 8.5,
      intensity: 1.0,
      seed: i * 2.3 + 0.9,
      r: 0.35,
      g: 0.92,
      b: 1.0,
    });
  }
  let columnHead = 0;

  const waveWalls = [];
  for (let i = 0; i < MAX_WAVE_WALLS; i++) {
    waveWalls.push({
      active: false,
      delay: 0,
      age: 0,
      dur: 1.35,
      x: 0,
      z: 0,
      rotY: 0,
      rStart: 1.2,
      rEnd: 9.0,
      height: 2.2,
      intensity: 1.0,
      seed: i * 1.9 + 0.2,
      r: 0.35,
      g: 0.92,
      b: 1.0,
    });
  }
  let waveWallHead = 0;

  const spout = {
    mode: SPOUT_IDLE,
    age: 0,
    dur: 0.85,
    x: 0,
    z: 0,
    radius: 5.0,
    height: 6.2,
    spinAngle: 0,
    emitAcc: 0,
    rippleAcc: 0,
    r: 0.28,
    g: 0.93,
    b: 1.0,
  };

  const slashArc = {
    active: false,
    age: 0,
    dur: 0.55,
    x: 0,
    z: 0,
    face: 0,
    range: 4.5,
    power: 1.0,
    tiltZ: 0.14,
  };

  // Droplet Structure-of-Arrays (zero per-frame GC!)
  const dState = new Uint8Array(MAX_DROPS);
  const dX = new Float32Array(MAX_DROPS);
  const dY = new Float32Array(MAX_DROPS);
  const dZ = new Float32Array(MAX_DROPS);
  const dVx = new Float32Array(MAX_DROPS);
  const dVy = new Float32Array(MAX_DROPS);
  const dVz = new Float32Array(MAX_DROPS);
  const dAge = new Float32Array(MAX_DROPS);
  const dDur = new Float32Array(MAX_DROPS);
  const dSize = new Float32Array(MAX_DROPS);
  const dColR = new Float32Array(MAX_DROPS);
  const dColG = new Float32Array(MAX_DROPS);
  const dColB = new Float32Array(MAX_DROPS);
  // Gather orbit fields (used when dState === DROP_GATHER)
  const dGx = new Float32Array(MAX_DROPS);
  const dGz = new Float32Array(MAX_DROPS);
  const dGAng = new Float32Array(MAX_DROPS);
  const dGRad = new Float32Array(MAX_DROPS);
  const dGSpd = new Float32Array(MAX_DROPS);
  const dGLift = new Float32Array(MAX_DROPS);
  let dropHead = 0;

  // Foam Globules SoA
  const fActive = new Uint8Array(MAX_FOAMS);
  const fX = new Float32Array(MAX_FOAMS);
  const fY = new Float32Array(MAX_FOAMS);
  const fZ = new Float32Array(MAX_FOAMS);
  const fVx = new Float32Array(MAX_FOAMS);
  const fVy = new Float32Array(MAX_FOAMS);
  const fVz = new Float32Array(MAX_FOAMS);
  const fRx = new Float32Array(MAX_FOAMS);
  const fRy = new Float32Array(MAX_FOAMS);
  const fRz = new Float32Array(MAX_FOAMS);
  const fAvx = new Float32Array(MAX_FOAMS);
  const fAvy = new Float32Array(MAX_FOAMS);
  const fAge = new Float32Array(MAX_FOAMS);
  const fDur = new Float32Array(MAX_FOAMS);
  const fSize = new Float32Array(MAX_FOAMS);
  const fColR = new Float32Array(MAX_FOAMS);
  const fColG = new Float32Array(MAX_FOAMS);
  const fColB = new Float32Array(MAX_FOAMS);
  let foamHead = 0;

  // Billowing Sea-Spray Mist SoA
  const mActive = new Uint8Array(MAX_MIST);
  const mX = new Float32Array(MAX_MIST);
  const mY = new Float32Array(MAX_MIST);
  const mZ = new Float32Array(MAX_MIST);
  const mVx = new Float32Array(MAX_MIST);
  const mVy = new Float32Array(MAX_MIST);
  const mVz = new Float32Array(MAX_MIST);
  const mAge = new Float32Array(MAX_MIST);
  const mDur = new Float32Array(MAX_MIST);
  const mS0 = new Float32Array(MAX_MIST);
  const mS1 = new Float32Array(MAX_MIST);
  const mSpin = new Float32Array(MAX_MIST);
  const mSpinSpd = new Float32Array(MAX_MIST);
  const mAlpha = new Float32Array(MAX_MIST);
  const mColR = new Float32Array(MAX_MIST);
  const mColG = new Float32Array(MAX_MIST);
  const mColB = new Float32Array(MAX_MIST);
  let mistHead = 0;

  // Scheduled ripples ring buffer (zero GC)
  const srActive = new Uint8Array(MAX_SCHED_RIPPLES);
  const srDelay = new Float32Array(MAX_SCHED_RIPPLES);
  const srX = new Float32Array(MAX_SCHED_RIPPLES);
  const srZ = new Float32Array(MAX_SCHED_RIPPLES);
  const srStr = new Float32Array(MAX_SCHED_RIPPLES);
  let srHead = 0;

  // Pre-allocated scratch math objects (ZERO per-frame allocations)
  const _vPos = new THREE.Vector3();
  const _vVel = new THREE.Vector3();
  const _vScale = new THREE.Vector3();
  const _vUp = new THREE.Vector3(0, 1, 0);
  const _vZ = new THREE.Vector3(0, 0, 1);
  const _qRot = new THREE.Quaternion();
  const _qSpin = new THREE.Quaternion();
  const _eul = new THREE.Euler(0, 0, 0, 'YXZ');
  const _m4 = new THREE.Matrix4();
  const _tmpCol = new THREE.Color();

  // Live metrics & secondary splash throttles
  let activeCrowns = 0;
  let activeColumns = 0;
  let activeWaveWalls = 0;
  let activeSpouts = 0;
  let activeDrops = 0;
  let activeFoams = 0;
  let activeMist = 0;
  let visibleMeshes = 0;
  let splashDownCount = 0;
  let splashRippleCd = 0;
  let splashMistCd = 0;
  let internalTime = 0;
  let disposed = false;

  /* --------------------------------------------------------------------------
   * 4C. INTERNAL SPAWNERS (ZERO ALLOCATIONS)
   * -------------------------------------------------------------------------- */

  function hexToRgb(hex) {
    _tmpCol.setHex(Number.isFinite(hex) ? (hex >>> 0) : 0x58eaff);
  }

  function scheduleRipple(delay, x, z, strength) {
    const idx = srHead;
    srHead = (srHead + 1) % MAX_SCHED_RIPPLES;
    srActive[idx] = 1;
    srDelay[idx] = Math.max(0, delay);
    srX[idx] = x;
    srZ[idx] = z;
    srStr[idx] = clamp(strength, 0.25, 2.5);
  }

  function spawnCrown(x, z, rStart, rEnd, height, dur, delay, intensity, r, g, b) {
    const c = crowns[crownHead];
    crownHead = (crownHead + 1) % MAX_CROWNS;
    c.active = true;
    c.delay = delay;
    c.age = 0;
    c.dur = dur;
    c.x = x;
    c.z = z;
    c.rotY = rand(0, TAU);
    c.rStart = rStart;
    c.rEnd = rEnd;
    c.height = height;
    c.intensity = intensity;
    c.seed = rand(0.1, 9.7);
    c.r = r;
    c.g = g;
    c.b = b;
  }

  function spawnColumn(x, z, radius, height, dur, delay, intensity, r, g, b) {
    const c = columns[columnHead];
    columnHead = (columnHead + 1) % MAX_COLUMNS;
    c.active = true;
    c.delay = delay;
    c.age = 0;
    c.dur = dur;
    c.x = x;
    c.z = z;
    c.rotY = rand(0, TAU);
    c.radius = radius;
    c.height = height;
    c.intensity = intensity;
    c.seed = rand(0.1, 9.7);
    c.r = r;
    c.g = g;
    c.b = b;
  }

  function spawnWaveWall(x, z, rStart, rEnd, height, dur, delay, intensity, r, g, b) {
    const w = waveWalls[waveWallHead];
    waveWallHead = (waveWallHead + 1) % MAX_WAVE_WALLS;
    w.active = true;
    w.delay = delay;
    w.age = 0;
    w.dur = dur;
    w.x = x;
    w.z = z;
    w.rotY = rand(0, TAU);
    w.rStart = rStart;
    w.rEnd = rEnd;
    w.height = height;
    w.intensity = intensity;
    w.seed = rand(0.1, 9.7);
    w.r = r;
    w.g = g;
    w.b = b;
  }

  function spawnBallisticDrop(x, y, z, vx, vy, vz, size, dur, r, g, b) {
    const i = dropHead;
    dropHead = (dropHead + 1) % MAX_DROPS;
    dState[i] = DROP_BALLISTIC;
    dX[i] = x;
    dY[i] = y;
    dZ[i] = z;
    dVx[i] = vx;
    dVy[i] = vy;
    dVz[i] = vz;
    dAge[i] = 0;
    dDur[i] = dur;
    dSize[i] = size;
    dColR[i] = r;
    dColG[i] = g;
    dColB[i] = b;
  }

  function spawnGatherDrop(cx, cz, ang, rad, spd, liftSpd, size, dur, r, g, b) {
    const i = dropHead;
    dropHead = (dropHead + 1) % MAX_DROPS;
    dState[i] = DROP_GATHER;
    dGx[i] = cx;
    dGz[i] = cz;
    dGAng[i] = ang;
    dGRad[i] = rad;
    dGSpd[i] = spd;
    dGLift[i] = liftSpd;
    dX[i] = cx + Math.cos(ang) * rad;
    dY[i] = WATER_Y + rand(0.05, 0.35);
    dZ[i] = cz + Math.sin(ang) * rad;
    dVx[i] = -Math.sin(ang) * spd * rad;
    dVy[i] = liftSpd;
    dVz[i] = Math.cos(ang) * spd * rad;
    dAge[i] = 0;
    dDur[i] = dur;
    dSize[i] = size;
    dColR[i] = r;
    dColG[i] = g;
    dColB[i] = b;
  }

  function spawnFoam(x, y, z, vx, vy, vz, size, dur, r, g, b) {
    const i = foamHead;
    foamHead = (foamHead + 1) % MAX_FOAMS;
    fActive[i] = 1;
    fX[i] = x;
    fY[i] = y;
    fZ[i] = z;
    fVx[i] = vx;
    fVy[i] = vy;
    fVz[i] = vz;
    fRx[i] = rand(0, TAU);
    fRy[i] = rand(0, TAU);
    fRz[i] = rand(0, TAU);
    fAvx[i] = rand(-5.5, 5.5);
    fAvy[i] = rand(-6.5, 6.5);
    fAge[i] = 0;
    fDur[i] = dur;
    fSize[i] = size;
    fColR[i] = r;
    fColG[i] = g;
    fColB[i] = b;
  }

  function spawnMist(x, y, z, vx, vy, vz, s0, s1, dur, alpha, r, g, b) {
    const i = mistHead;
    mistHead = (mistHead + 1) % MAX_MIST;
    mActive[i] = 1;
    mX[i] = x;
    mY[i] = y;
    mZ[i] = z;
    mVx[i] = vx;
    mVy[i] = vy;
    mVz[i] = vz;
    mAge[i] = 0;
    mDur[i] = dur;
    mS0[i] = s0;
    mS1[i] = s1;
    mSpin[i] = rand(0, TAU);
    mSpinSpd[i] = rand(-1.35, 1.35);
    mAlpha[i] = alpha;
    mColR[i] = r;
    mColG[i] = g;
    mColB[i] = b;
  }

  /* --------------------------------------------------------------------------
   * 4D. PUBLIC SKILL TRIGGERS
   * -------------------------------------------------------------------------- */

  // 1. Directional Sweeping Water-Blade Spray (Combo 1/2/3 & Counter in/beside water)
  function triggerSlashSpray(x, z, face = 0, range = 4.5, power = 1.0) {
    if (disposed) return;
    const sx = safeNum(x, 0);
    const sz = safeNum(z, 0);
    const yaw = safeNum(face, 0);
    const rngDist = clamp(safeNum(range, 4.5), 1.8, 12.0);
    const pwr = clamp(safeNum(power, 1.0), 0.4, 2.2);
    const q = getQualityScale();

    const fx = Math.sin(yaw);
    const fz = Math.cos(yaw);
    const rx = Math.cos(yaw);
    const rz = -Math.sin(yaw);

    // Sculpted 3D Water-Breathing slash wave crest sweeping along forward arc
    slashArc.active = true;
    slashArc.age = 0;
    slashArc.dur = clamp(0.46 + pwr * 0.14, 0.42, 0.72);
    slashArc.x = sx + fx * 0.35;
    slashArc.z = sz + fz * 0.35;
    slashArc.face = yaw;
    slashArc.range = rngDist;
    slashArc.power = pwr;
    slashArc.tiltZ = (rnd() > 0.5 ? 1 : -1) * rand(0.08, 0.24);

    // Live water surface ripples swept forward along the blade path
    spawnRippleSafe(sx + fx * rngDist * 0.42, sz + fz * rngDist * 0.42, 0.85 + pwr * 0.55);
    scheduleRipple(0.08, sx + fx * rngDist * 0.82, sz + fz * rngDist * 0.82, 0.65 + pwr * 0.45);

    // Strong Combo 3 / Counter also kicks up a surge wave ring!
    if (pwr >= 1.2) {
      spawnWaveWall(
        sx + fx * rngDist * 0.35,
        sz + fz * rngDist * 0.35,
        0.9,
        rngDist * 1.05,
        clamp(1.15 * pwr, 1.0, 2.2),
        0.78,
        0,
        pwr * 0.85,
        0.38,
        0.94,
        1.0
      );
    }

    // Sweeping directional fan of velocity-stretched water droplets
    const dropCount = Math.max(10, Math.round((20 + pwr * 14) * q));
    for (let i = 0; i < dropCount; i++) {
      const fanFrac = (i / Math.max(1, dropCount - 1)) * 2 - 1; // -1..1
      const fanAng = fanFrac * 1.05 + rand(-0.14, 0.14);
      const ca = Math.cos(fanAng);
      const sa = Math.sin(fanAng);
      const dirX = fx * ca + rx * sa;
      const dirZ = fz * ca + rz * sa;
      const spd = (6.8 + rand(0, 7.6)) * (0.78 + pwr * 0.32);
      const vy = (4.6 + rand(0, 5.8)) * (0.75 + pwr * 0.30);
      const offDist = rand(0.45, rngDist * 0.55);

      spawnBallisticDrop(
        sx + dirX * offDist,
        WATER_Y + rand(0.12, 0.55),
        sz + dirZ * offDist,
        dirX * spd,
        vy,
        dirZ * spd,
        rand(0.36, 0.78) * (0.82 + pwr * 0.20),
        rand(1.1, 1.85),
        0.04,
        0.58,
        0.84
      );
    }

    // Frothy foam globules whipped off the slash crest
    const foamCount = Math.max(5, Math.round((9 + pwr * 7) * q));
    for (let i = 0; i < foamCount; i++) {
      const fanAng = rand(-1.05, 1.05);
      const ca = Math.cos(fanAng);
      const sa = Math.sin(fanAng);
      const dirX = fx * ca + rx * sa;
      const dirZ = fz * ca + rz * sa;
      const spd = rand(4.5, 10.5) * (0.8 + pwr * 0.24);
      spawnFoam(
        sx + dirX * rand(0.6, rngDist * 0.65),
        WATER_Y + rand(0.25, 0.95),
        sz + dirZ * rand(0.6, rngDist * 0.65),
        dirX * spd,
        rand(3.2, 7.4),
        dirZ * spd,
        rand(0.45, 0.92),
        rand(0.65, 1.25),
        0.55,
        0.78,
        0.86
      );
    }

    // Compact cool-aqua sea-spray mist puffs hugging the slash base (sub-bloom, ~40% smaller)
    const mistCount = Math.max(4, Math.round((5 + pwr * 3) * q));
    for (let i = 0; i < mistCount; i++) {
      const fanAng = lerp(-0.92, 0.92, i / Math.max(1, mistCount - 1)) + rand(-0.1, 0.1);
      const ca = Math.cos(fanAng);
      const sa = Math.sin(fanAng);
      const dirX = fx * ca + rx * sa;
      const dirZ = fz * ca + rz * sa;
      const dist = rand(0.9, rngDist * 0.72);
      spawnMist(
        sx + dirX * dist,
        WATER_Y + rand(0.25, 0.72),
        sz + dirZ * dist,
        dirX * rand(2.0, 4.6),
        rand(0.7, 1.8),
        dirZ * rand(2.0, 4.6),
        rand(0.68, 1.12),
        rand(1.55, 2.55) * (0.82 + pwr * 0.18),
        rand(0.48, 0.82),
        rand(0.18, 0.26),
        0.62,
        0.80,
        0.85
      );
    }
  }

  // 2. Swirling Coiled Anime Waterspout (Skill 1 Spin on water — e.g. Sakura-Hydro Waterspout!)
  function triggerWaterSpout(x, z, radius = 5.0, dur = 0.85, accentHex = 0x48eeff) {
    if (disposed) return;
    const sx = safeNum(x, 0);
    const sz = safeNum(z, 0);
    const rad = clamp(safeNum(radius, 5.0), 2.2, 12.0);
    const duration = clamp(safeNum(dur, 0.85), 0.35, 3.0);
    const q = getQualityScale();

    hexToRgb(accentHex);
    const ar = _tmpCol.r;
    const ag = _tmpCol.g;
    const ab = _tmpCol.b;

    spout.mode = SPOUT_SPIN;
    spout.age = 0;
    spout.dur = duration;
    spout.x = sx;
    spout.z = sz;
    spout.radius = rad;
    spout.height = clamp(rad * 1.28, 4.8, 8.6);
    spout.spinAngle = 0;
    spout.emitAcc = 0;
    spout.rippleAcc = 0;
    spout.r = ar;
    spout.g = ag;
    spout.b = ab;

    // Immediate churning ripple + outward parting collar wave wall + snappy base crown splash
    spawnRippleSafe(sx, sz, 1.65);
    spawnWaveWall(sx, sz, rad * 0.28, rad * 1.38, clamp(rad * 0.34, 1.3, 2.5), duration * 1.25, 0, 1.05, ar, ag, ab);
    spawnCrown(sx, sz, rad * 0.32, rad * 0.92, clamp(rad * 0.50, 2.1, 3.4), duration * 0.85, 0, 0.92, ar, ag, ab);
    scheduleRipple(duration * 0.45, sx, sz, 1.45);
    scheduleRipple(duration * 0.88, sx, sz, 1.75);

    // Initial burst of spiraling tangential water droplets & mist
    const initDrops = Math.max(12, Math.round(28 * q));
    for (let i = 0; i < initDrops; i++) {
      const ang = (i / initDrops) * TAU + rand(-0.15, 0.15);
      const ca = Math.cos(ang);
      const sa = Math.sin(ang);
      const tx = -sa;
      const tz = ca;
      const r0 = rad * rand(0.28, 0.72);
      const outSpd = rand(3.5, 8.2);
      const tangSpd = rand(5.5, 11.0);
      spawnBallisticDrop(
        sx + ca * r0,
        WATER_Y + rand(0.15, 1.4),
        sz + sa * r0,
        ca * outSpd + tx * tangSpd,
        rand(6.5, 12.8),
        sa * outSpd + tz * tangSpd,
        rand(0.38, 0.84),
        rand(1.2, 2.0),
        lerp(0.05, ar, 0.36),
        lerp(0.56, ag, 0.36),
        lerp(0.84, ab, 0.36)
      );
    }

    const initFoam = Math.max(6, Math.round(14 * q));
    for (let i = 0; i < initFoam; i++) {
      const ang = rand(0, TAU);
      const ca = Math.cos(ang);
      const sa = Math.sin(ang);
      const r0 = rad * rand(0.32, 0.85);
      spawnFoam(
        sx + ca * r0,
        WATER_Y + rand(0.2, 1.8),
        sz + sa * r0,
        ca * rand(2.5, 6.5) - sa * rand(3.5, 7.5),
        rand(4.2, 8.6),
        sa * rand(2.5, 6.5) + ca * rand(3.5, 7.5),
        rand(0.50, 0.98),
        rand(0.85, 1.55),
        lerp(0.62, ar, 0.18),
        lerp(0.78, ag, 0.18),
        lerp(0.84, ab, 0.18)
      );
    }

    const initMist = Math.max(4, Math.round(8 * q));
    for (let i = 0; i < initMist; i++) {
      const ang = (i / initMist) * TAU + rand(-0.2, 0.2);
      const ca = Math.cos(ang);
      const sa = Math.sin(ang);
      const r0 = rad * rand(0.52, 0.95);
      spawnMist(
        sx + ca * r0,
        WATER_Y + rand(0.25, 0.95),
        sz + sa * r0,
        ca * rand(1.6, 3.6) - sa * rand(1.6, 3.4),
        rand(0.9, 2.1),
        sa * rand(1.6, 3.6) + ca * rand(1.6, 3.4),
        rand(0.95, 1.48),
        rand(2.1, 3.2),
        rand(0.68, 1.12),
        rand(0.18, 0.26),
        lerp(0.62, ar, 0.14),
        lerp(0.80, ag, 0.14),
        lerp(0.85, ab, 0.14)
      );
    }
  }

  // 3. Ultimate Phase 1 Water Gather (pulls shimmering lake orbs & coiled spray vortex skyward!)
  function triggerWaterGather(x, z, radius = 8.5, dur = 0.78) {
    if (disposed) return;
    const sx = safeNum(x, 0);
    const sz = safeNum(z, 0);
    const rad = clamp(safeNum(radius, 8.5), 3.0, 16.0);
    const duration = clamp(safeNum(dur, 0.78), 0.3, 2.5);
    const q = getQualityScale();

    spout.mode = SPOUT_GATHER;
    spout.age = 0;
    spout.dur = duration + 0.12;
    spout.x = sx;
    spout.z = sz;
    spout.radius = rad * 0.58;
    spout.height = clamp(rad * 0.85, 5.2, 8.5);
    spout.spinAngle = 0;
    spout.emitAcc = 0;
    spout.rippleAcc = 0;
    spout.r = 0.34;
    spout.g = 0.94;
    spout.b = 1.0;

    // Rhythmic lake ripples as water gathers toward Kaito
    spawnRippleSafe(sx, sz, 1.35);
    scheduleRipple(duration * 0.45, sx, sz, 1.55);
    spawnWaveWall(sx, sz, rad * 0.52, rad * 0.96, 1.35, duration * 1.15, 0, 0.82, 0.38, 0.95, 1.0);

    // Lift shimmering orbs & swirling spray droplets upward out of the lake!
    const gatherDrops = Math.max(20, Math.round(48 * q));
    for (let i = 0; i < gatherDrops; i++) {
      const ang = (i / gatherDrops) * TAU + rand(-0.18, 0.18);
      const r0 = rad * rand(0.18, 0.88);
      const spinSpd = rand(2.6, 5.4) * (rnd() > 0.15 ? 1 : -1);
      const liftSpd = rand(3.2, 8.4);
      spawnGatherDrop(
        sx,
        sz,
        ang,
        r0,
        spinSpd,
        liftSpd,
        rand(0.48, 0.98),
        duration + 0.45,
        0.06,
        0.58,
        0.84
      );
    }

    // Rising buoyant foam pearls & subtle base mist
    const foamCount = Math.max(8, Math.round(14 * q));
    for (let i = 0; i < foamCount; i++) {
      const ang = rand(0, TAU);
      const r0 = rad * rand(0.24, 0.78);
      const ca = Math.cos(ang);
      const sa = Math.sin(ang);
      spawnFoam(
        sx + ca * r0,
        WATER_Y + rand(0.1, 0.8),
        sz + sa * r0,
        -ca * rand(1.4, 3.2) - sa * rand(2.0, 4.2),
        rand(4.5, 8.5),
        -sa * rand(1.4, 3.2) + ca * rand(2.0, 4.2),
        rand(0.48, 0.90),
        duration + 0.35,
        0.58,
        0.78,
        0.85
      );
    }

    const mistCount = Math.max(4, Math.round(8 * q));
    for (let i = 0; i < mistCount; i++) {
      const ang = (i / mistCount) * TAU + rand(-0.2, 0.2);
      const ca = Math.cos(ang);
      const sa = Math.sin(ang);
      const r0 = rad * rand(0.38, 0.80);
      spawnMist(
        sx + ca * r0,
        WATER_Y + rand(0.25, 0.95),
        sz + sa * r0,
        -ca * rand(0.8, 2.0) - sa * rand(1.1, 2.4),
        rand(1.4, 3.0),
        -sa * rand(0.8, 2.0) + ca * rand(1.1, 2.4),
        rand(1.05, 1.65),
        rand(2.2, 3.4),
        duration + 0.25,
        rand(0.16, 0.24),
        0.62,
        0.80,
        0.85
      );
    }
  }

  // 4. Colossal Hydro Explosion: Water Crowns + Towering Geyser Column + Parting Wave Walls + Droplet Fountain!
  function triggerHydroExplosion(x, z, opts = {}) {
    if (disposed) return;
    const sx = safeNum(x, 0);
    const sz = safeNum(z, 0);
    const o = opts && typeof opts === 'object' ? opts : {};
    const rad = clamp(safeNum(o.radius, 8.5), 2.5, 22.0);
    const height = clamp(safeNum(o.height, 8.5), 3.0, 18.5);
    const intensity = clamp(safeNum(o.intensity, 1.0), 0.35, 2.2);
    const q = getQualityScale();

    hexToRgb(Number.isFinite(o.energyHex) ? o.energyHex : 0x58eaff);
    const er = _tmpCol.r;
    const eg = _tmpCol.g;
    const eb = _tmpCol.b;

    // Release any gathered Ultimate Phase 1 orbs explosively outward right on detonation!
    if (spout.mode === SPOUT_GATHER) {
      spout.mode = SPOUT_IDLE;
      spout.age = 0;
    }
    for (let i = 0; i < MAX_DROPS; i++) {
      if (dState[i] === DROP_GATHER) {
        dState[i] = DROP_BALLISTIC;
        const dx = dX[i] - sx;
        const dz = dZ[i] - sz;
        const dist = Math.hypot(dx, dz);
        const nx = dist > 0.05 ? dx / dist : Math.cos(dGAng[i]);
        const nz = dist > 0.05 ? dz / dist : Math.sin(dGAng[i]);
        const blastSpd = (7.2 + rand(0, 8.8)) * (0.8 + intensity * 0.32);
        dVx[i] = nx * blastSpd;
        dVy[i] = (6.2 + rand(0, 7.2)) * clamp(height / 8.5, 0.85, 1.32);
        dVz[i] = nz * blastSpd;
        dAge[i] = 0;
        dDur[i] = rand(1.6, 2.6);
      }
    }

    const isColossal = height >= 11.0 || intensity >= 1.22;
    const baseDur = clamp(1.38 + intensity * 0.36, 1.25, 2.25);

    // 4a. Sculpted 3D Erupting Water Crowns (primary towering crown + wide outer crown on Ultimate!)
    spawnCrown(
      sx,
      sz,
      rad * 0.24,
      rad * (isColossal ? 0.84 : 0.76),
      height * (isColossal ? 0.64 : 0.68),
      baseDur,
      0.0,
      intensity,
      er,
      eg,
      eb
    );
    if (isColossal || q >= 0.75) {
      spawnCrown(
        sx,
        sz,
        rad * 0.42,
        rad * (isColossal ? 1.08 : 0.94),
        height * (isColossal ? 0.44 : 0.40),
        baseDur * 1.08,
        0.06,
        intensity * 0.88,
        er,
        eg,
        eb
      );
    }

    // 4b. Sculpted Towering Central Geyser Column (exact 6.5–8.5m Wave / 12–14.5m Ultimate!)
    spawnColumn(
      sx,
      sz,
      clamp(rad * 0.34, 1.8, 5.2),
      height,
      baseDur * 1.12,
      0.0,
      intensity,
      er,
      eg,
      eb
    );
    if (isColossal) {
      // Secondary slightly offset turbulent twin surge jet for cinema-scale tsunami body
      spawnColumn(
        sx + rand(-0.65, 0.65),
        sz + rand(-0.65, 0.65),
        clamp(rad * 0.26, 1.5, 3.8),
        height * 0.84,
        baseDur * 1.18,
        0.07,
        intensity * 0.92,
        er,
        eg,
        eb
      );
    }

    // 4c. Multi-Ring Sculpted 3D Parting Water Wave Walls (2–3 staggered tsunami breaker rings!)
    const ringH = clamp(height * 0.24, 1.35, 3.65);
    spawnWaveWall(sx, sz, rad * 0.16, rad * 1.08, ringH, baseDur * 0.88, 0.0, intensity, er, eg, eb);
    spawnWaveWall(sx, sz, rad * 0.24, rad * 1.28, ringH * 0.72, baseDur * 1.02, 0.11, intensity * 0.88, er, eg, eb);
    if (intensity >= 0.85 || isColossal) {
      spawnWaveWall(sx, sz, rad * 0.32, rad * 1.46, ringH * 0.48, baseDur * 1.16, 0.23, intensity * 0.72, er, eg, eb);
    }

    // 4d. Live hdWater surface ripples (center blast + expanding perimeter churn)
    spawnRippleSafe(sx, sz, clamp(1.45 + intensity * 0.85, 1.1, 2.5));
    scheduleRipple(0.14, sx + rad * 0.42, sz, clamp(1.1 + intensity * 0.55, 0.8, 2.3));
    scheduleRipple(0.18, sx - rad * 0.42, sz, clamp(1.1 + intensity * 0.55, 0.8, 2.3));
    scheduleRipple(0.24, sx, sz + rad * 0.42, clamp(1.0 + intensity * 0.50, 0.8, 2.2));
    scheduleRipple(0.28, sx, sz - rad * 0.42, clamp(1.0 + intensity * 0.50, 0.8, 2.2));

    // 4e. Ballistic 3D Velocity-Stretched Water Droplets (high central fountain + wide crown spray!)
    const dropTotal = Math.max(24, Math.round((44 + intensity * 30) * q));
    const jetHeightScale = clamp(Math.sqrt(height / 8.5), 0.75, 1.42);
    for (let i = 0; i < dropTotal; i++) {
      const ang = (i / dropTotal) * TAU + rand(-0.18, 0.18);
      const ca = Math.cos(ang);
      const sa = Math.sin(ang);
      const isJet = i < dropTotal * 0.46;

      let r0, outSpd, vy, szDrop;
      if (isJet) {
        // High soaring central geyser fountain arcs
        r0 = rad * rand(0.05, 0.28);
        outSpd = rand(2.2, 8.8) * (0.75 + intensity * 0.25);
        vy = rand(12.2, 20.8) * jetHeightScale;
        szDrop = rand(0.48, 1.06) * (0.85 + intensity * 0.16);
      } else {
        // Wide explosive crown & wave-wall spray arcs
        r0 = rad * rand(0.22, 0.56);
        outSpd = rand(6.4, 15.8) * (0.80 + intensity * 0.24);
        vy = rand(6.5, 14.5) * jetHeightScale;
        szDrop = rand(0.38, 0.86) * (0.85 + intensity * 0.14);
      }

      spawnBallisticDrop(
        sx + ca * r0,
        WATER_Y + rand(0.18, isJet ? 2.2 : 1.1),
        sz + sa * r0,
        ca * outSpd,
        vy,
        sa * outSpd,
        szDrop,
        rand(1.65, 2.75),
        lerp(0.06, er, 0.28),
        lerp(0.56, eg, 0.28),
        lerp(0.84, eb, 0.28)
      );
    }

    // 4f. Tumbling 3D Frothy Sea-Foam Globules bursting off the crown & wave crest
    const foamTotal = Math.max(12, Math.round((22 + intensity * 16) * q));
    for (let i = 0; i < foamTotal; i++) {
      const ang = (i / foamTotal) * TAU + rand(-0.22, 0.22);
      const ca = Math.cos(ang);
      const sa = Math.sin(ang);
      const r0 = rad * rand(0.18, 0.55);
      const outSpd = rand(4.2, 12.2) * (0.82 + intensity * 0.22);
      spawnFoam(
        sx + ca * r0,
        WATER_Y + rand(0.35, 2.4),
        sz + sa * r0,
        ca * outSpd,
        rand(6.2, 14.2) * jetHeightScale,
        sa * outSpd,
        rand(0.52, 1.12) * (0.85 + intensity * 0.14),
        rand(1.15, 2.15),
        0.58,
        0.78,
        0.85
      );
    }

    // 4g. Compact Cool-Aqua Base Sea-Spray Mist (NormalBlending, alpha <= 0.28, ~40% smaller — zero viewport haze!)
    const mistTotal = Math.max(8, Math.round((10 + intensity * 7) * q));
    for (let i = 0; i < mistTotal; i++) {
      const ang = (i / mistTotal) * TAU + rand(-0.22, 0.22);
      const ca = Math.cos(ang);
      const sa = Math.sin(ang);
      const r0 = rad * rand(0.38, 0.80);
      const y0 = WATER_Y + rand(0.32, 1.35);
      const outSpd = rand(2.2, 5.8) * (0.8 + intensity * 0.22);
      spawnMist(
        sx + ca * r0,
        y0,
        sz + sa * r0,
        ca * outSpd,
        rand(0.65, 1.85),
        sa * outSpd,
        rand(1.15, 1.95) * (0.85 + intensity * 0.16),
        rand(2.75, 4.65) * (0.85 + intensity * 0.20),
        rand(0.85, 1.45),
        rand(0.18, 0.27),
        0.62,
        0.80,
        0.85
      );
    }
  }

  /* --------------------------------------------------------------------------
   * 4E. PER-FRAME UPDATE (ZERO GC, STRICT 0 DC IDLE -> <= 8 DC PEAK)
   * -------------------------------------------------------------------------- */

  function update(dt, t) {
    if (disposed) return;
    const safeDt = clamp(safeNum(dt, 0.016), 0, 0.05);
    internalTime = Number.isFinite(t) ? t : internalTime + safeDt;

    if (splashRippleCd > 0) splashRippleCd = Math.max(0, splashRippleCd - safeDt);
    if (splashMistCd > 0) splashMistCd = Math.max(0, splashMistCd - safeDt);

    // Sync sun direction & night lighting from hdWater if live (zero allocation)
    if (hdWater && hdWater.uniforms) {
      const uSun = hdWater.uniforms.uSun && hdWater.uniforms.uSun.value;
      if (uSun && Number.isFinite(uSun.x) && Number.isFinite(uSun.y) && Number.isFinite(uSun.z)) {
        sharedSunDir.set(uSun.x, uSun.y, uSun.z);
        if (sharedSunDir.lengthSq() > 1e-6) sharedSunDir.normalize();
        else sharedSunDir.set(0.54, 0.74, 0.40).normalize();
      }
      const uN = hdWater.uniforms.uNight;
      if (uN && Number.isFinite(uN.value)) {
        sharedNight = clamp(uN.value, 0, 1);
      }
    }

    // Step scheduled ripples
    for (let i = 0; i < MAX_SCHED_RIPPLES; i++) {
      if (!srActive[i]) continue;
      srDelay[i] -= safeDt;
      if (srDelay[i] <= 0) {
        srActive[i] = 0;
        spawnRippleSafe(srX[i], srZ[i], srStr[i]);
      }
    }

    // 1. Update Erupting Water Crowns (crownInst)
    let cCount = 0;
    for (let i = 0; i < MAX_CROWNS; i++) {
      const c = crowns[i];
      if (!c.active) continue;
      if (c.delay > 0) {
        c.delay -= safeDt;
        continue;
      }
      c.age += safeDt;
      const prog = c.age / c.dur;
      if (prog >= 1.0) {
        c.active = false;
        continue;
      }

      // Fast explosive vertical rise -> dramatic apex hang -> natural liquid slump
      const riseEnv = prog < 0.24 ? 1.0 - Math.pow(1.0 - prog / 0.24, 3.0) : 1.0;
      const slump = prog > 0.56 ? 1.0 - Math.pow((prog - 0.56) / 0.44, 1.8) * 0.46 : 1.0;
      const curR = lerp(c.rStart, c.rEnd, Math.pow(prog, 0.58));
      const curH = Math.max(0.15, c.height * riseEnv * slump);

      _vPos.set(c.x, WATER_Y, c.z);
      _eul.set(0, c.rotY + prog * 0.42, 0);
      _qRot.setFromEuler(_eul);
      _vScale.set(curR, curH, curR);
      _m4.compose(_vPos, _qRot, _vScale);
      crownInst.setMatrixAt(cCount, _m4);

      const p4 = cCount * 4;
      crownParamArr[p4] = prog;
      crownParamArr[p4 + 1] = c.seed;
      crownParamArr[p4 + 2] = c.intensity;
      crownParamArr[p4 + 3] = curH;

      const p3 = cCount * 3;
      crownColArr[p3] = c.r;
      crownColArr[p3 + 1] = c.g;
      crownColArr[p3 + 2] = c.b;
      cCount++;
    }
    activeCrowns = cCount;
    if (cCount > 0) {
      crownInst.count = cCount;
      crownInst.visible = true;
      crownInst.instanceMatrix.needsUpdate = true;
      crownParamAttr.needsUpdate = true;
      crownColAttr.needsUpdate = true;
      crownMat.uniforms.uTime.value = internalTime;
      crownMat.uniforms.uNight.value = sharedNight;
    } else {
      crownInst.count = 0;
      crownInst.visible = false;
    }

    // 2. Update Towering Geyser Columns (columnInst)
    let colCount = 0;
    for (let i = 0; i < MAX_COLUMNS; i++) {
      const c = columns[i];
      if (!c.active) continue;
      if (c.delay > 0) {
        c.delay -= safeDt;
        continue;
      }
      c.age += safeDt;
      const prog = c.age / c.dur;
      if (prog >= 1.0) {
        c.active = false;
        continue;
      }

      // Rocket straight up to full height (6.5-8.5m Wave / 12-14.5m Ultimate!) then cascade down
      const shootUp = prog < 0.20 ? 1.0 - Math.pow(1.0 - prog / 0.20, 3.0) : 1.0;
      const collapse = prog > 0.62 ? 1.0 - Math.pow((prog - 0.62) / 0.38, 1.75) * 0.52 : 1.0;
      const curH = Math.max(0.25, c.height * shootUp * collapse);
      const curR = c.radius * (0.76 + smoothstep(0.0, 0.35, prog) * 0.42 + smoothstep(0.55, 1.0, prog) * 0.25);

      _vPos.set(c.x, WATER_Y, c.z);
      _eul.set(0, c.rotY + prog * 1.15, 0);
      _qRot.setFromEuler(_eul);
      _vScale.set(curR, curH, curR);
      _m4.compose(_vPos, _qRot, _vScale);
      columnInst.setMatrixAt(colCount, _m4);

      const p4 = colCount * 4;
      columnParamArr[p4] = prog;
      columnParamArr[p4 + 1] = c.seed;
      columnParamArr[p4 + 2] = c.intensity;
      columnParamArr[p4 + 3] = curH;

      const p3 = colCount * 3;
      columnColArr[p3] = c.r;
      columnColArr[p3 + 1] = c.g;
      columnColArr[p3 + 2] = c.b;
      colCount++;
    }
    activeColumns = colCount;
    if (colCount > 0) {
      columnInst.count = colCount;
      columnInst.visible = true;
      columnInst.instanceMatrix.needsUpdate = true;
      columnParamAttr.needsUpdate = true;
      columnColAttr.needsUpdate = true;
      columnMat.uniforms.uTime.value = internalTime;
      columnMat.uniforms.uNight.value = sharedNight;
    } else {
      columnInst.count = 0;
      columnInst.visible = false;
    }

    // 3. Update Multi-Ring Parting Water Wave Walls (waveWallInst)
    let wCount = 0;
    for (let i = 0; i < MAX_WAVE_WALLS; i++) {
      const w = waveWalls[i];
      if (!w.active) continue;
      if (w.delay > 0) {
        w.delay -= safeDt;
        continue;
      }
      w.age += safeDt;
      const prog = w.age / w.dur;
      if (prog >= 1.0) {
        w.active = false;
        continue;
      }

      const curR = lerp(w.rStart, w.rEnd, Math.pow(prog, 0.68));
      const crestH =
        w.height *
        smoothstep(0.0, 0.14, prog) *
        (1.0 - smoothstep(0.45, 1.0, prog) * 0.72);

      _vPos.set(w.x, WATER_Y, w.z);
      _eul.set(0, w.rotY + prog * 0.28, 0);
      _qRot.setFromEuler(_eul);
      _vScale.set(curR, Math.max(0.12, crestH), curR);
      _m4.compose(_vPos, _qRot, _vScale);
      waveWallInst.setMatrixAt(wCount, _m4);

      const p4 = wCount * 4;
      waveParamArr[p4] = prog;
      waveParamArr[p4 + 1] = w.seed;
      waveParamArr[p4 + 2] = w.intensity;
      waveParamArr[p4 + 3] = crestH;

      const p3 = wCount * 3;
      waveColArr[p3] = w.r;
      waveColArr[p3 + 1] = w.g;
      waveColArr[p3 + 2] = w.b;
      wCount++;
    }
    activeWaveWalls = wCount;
    if (wCount > 0) {
      waveWallInst.count = wCount;
      waveWallInst.visible = true;
      waveWallInst.instanceMatrix.needsUpdate = true;
      waveParamAttr.needsUpdate = true;
      waveColAttr.needsUpdate = true;
      waveWallMat.uniforms.uTime.value = internalTime;
      waveWallMat.uniforms.uNight.value = sharedNight;
    } else {
      waveWallInst.count = 0;
      waveWallInst.visible = false;
    }

    // 4. Update Coiled Helical Anime Waterspout (spoutMesh)
    if (spout.mode !== SPOUT_IDLE) {
      spout.age += safeDt;
      const prog = spout.age / spout.dur;
      if (prog >= 1.0) {
        spout.mode = SPOUT_IDLE;
        spoutMesh.visible = false;
        activeSpouts = 0;
      } else {
        const isGather = spout.mode === SPOUT_GATHER;
        spout.spinAngle += safeDt * (isGather ? 4.4 : 7.8);
        const growEnv = smoothstep(0.0, 0.16, prog);
        const fadeOut = 1.0 - smoothstep(0.74, 1.0, prog);
        const curR = spout.radius * (isGather ? lerp(1.02, 0.62, prog) : lerp(0.68, 1.18, Math.pow(prog, 0.65)));
        const curH = spout.height * growEnv * (isGather ? lerp(0.55, 1.08, prog) : lerp(0.92, 1.12, prog));

        spoutMesh.position.set(spout.x, WATER_Y, spout.z);
        spoutMesh.rotation.set(0, spout.spinAngle, 0);
        spoutMesh.scale.set(Math.max(0.25, curR), Math.max(0.25, curH), Math.max(0.25, curR));
        spoutMesh.visible = true;

        spoutMat.uniforms.uTime.value = internalTime;
        spoutMat.uniforms.uProg.value = prog;
        spoutMat.uniforms.uAlpha.value = growEnv * fadeOut;
        spoutMat.uniforms.uMode.value = isGather ? 1.0 : 0.0;
        spoutMat.uniforms.uAccent.value.setRGB(spout.r, spout.g, spout.b);
        spoutMat.uniforms.uNight.value = sharedNight;
        activeSpouts = 1;

        // Continuous spray flinging during Skill 1 Spin waterspout
        if (!isGather && prog < 0.86) {
          const q = getQualityScale();
          spout.emitAcc += safeDt * (34 * q);
          while (spout.emitAcc >= 1.0) {
            spout.emitAcc -= 1.0;
            const ang = spout.spinAngle + rand(0, TAU);
            const ca = Math.cos(ang);
            const sa = Math.sin(ang);
            const r0 = curR * rand(0.45, 0.95);
            spawnBallisticDrop(
              spout.x + ca * r0,
              WATER_Y + rand(0.4, curH * 0.72),
              spout.z + sa * r0,
              ca * rand(3.5, 7.8) - sa * rand(5.5, 10.5),
              rand(4.5, 10.2),
              sa * rand(3.5, 7.8) + ca * rand(5.5, 10.5),
              rand(0.36, 0.78),
              rand(0.95, 1.65),
              lerp(0.05, spout.r, 0.36),
              lerp(0.56, spout.g, 0.36),
              lerp(0.84, spout.b, 0.36)
            );
          }
          spout.rippleAcc += safeDt;
          if (spout.rippleAcc >= 0.24) {
            spout.rippleAcc = 0;
            spawnRippleSafe(spout.x, spout.z, 1.25);
          }
        }
      }
    } else {
      spoutMesh.visible = false;
      activeSpouts = 0;
    }

    // 5. Update Directional Water-Breathing Slash Wave Sheet (slashArcMesh)
    if (slashArc.active) {
      slashArc.age += safeDt;
      const prog = slashArc.age / slashArc.dur;
      if (prog >= 1.0) {
        slashArc.active = false;
        slashArcMesh.visible = false;
      } else {
        slashArcMesh.position.set(slashArc.x, WATER_Y, slashArc.z);
        slashArcMesh.rotation.set(0, slashArc.face, slashArc.tiltZ);
        const hScale = clamp(1.35 + slashArc.power * 1.15, 1.3, 3.6);
        slashArcMesh.scale.set(slashArc.range * 0.86, hScale, slashArc.range * 0.95);
        slashArcMesh.visible = true;
        slashArcMat.uniforms.uProg.value = prog;
        slashArcMat.uniforms.uTime.value = internalTime;
        slashArcMat.uniforms.uPower.value = slashArc.power;
        slashArcMat.uniforms.uNight.value = sharedNight;
      }
    } else {
      slashArcMesh.visible = false;
    }

    // 6. Update Ballistic & Gathering 3D Velocity-Stretched Water Droplets (dropInst x140)
    const dragH = Math.exp(-0.28 * safeDt);
    let dCount = 0;
    for (let i = 0; i < MAX_DROPS; i++) {
      const st = dState[i];
      if (st === DROP_IDLE) continue;

      dAge[i] += safeDt;
      const prog = dAge[i] / dDur[i];
      if (prog >= 1.0) {
        dState[i] = DROP_IDLE;
        continue;
      }

      if (st === DROP_GATHER) {
        // Spiraling upward water-orb gather (transitions smoothly to ballistic drop near end if not exploded)
        const prevX = dX[i];
        const prevY = dY[i];
        const prevZ = dZ[i];
        dGAng[i] += dGSpd[i] * safeDt;
        dGRad[i] = Math.max(0.75, dGRad[i] * Math.exp(-0.62 * safeDt));
        dX[i] = dGx[i] + Math.cos(dGAng[i]) * dGRad[i];
        dY[i] += dGLift[i] * (1.0 - prog * 0.35) * safeDt;
        dZ[i] = dGz[i] + Math.sin(dGAng[i]) * dGRad[i];
        if (safeDt > 1e-4) {
          dVx[i] = (dX[i] - prevX) / safeDt;
          dVy[i] = (dY[i] - prevY) / safeDt;
          dVz[i] = (dZ[i] - prevZ) / safeDt;
        }
        // If Ultimate explosion didn't detonate it, transition gently to falling gravity!
        if (prog > 0.72) {
          dState[i] = DROP_BALLISTIC;
          dAge[i] = 0;
          dDur[i] = 1.35;
          dVy[i] *= 0.35;
        }
      } else {
        // Ballistic parabolic flight under real water gravity (-21 m/s^2)
        dVx[i] *= dragH;
        dVz[i] *= dragH;
        dVy[i] += GRAVITY * safeDt;
        dX[i] += dVx[i] * safeDt;
        dY[i] += dVy[i] * safeDt;
        dZ[i] += dVz[i] * safeDt;

        // Secondary splash-down when plunging back through WATER_Y!
        if (dY[i] <= WATER_Y + 0.05 && dVy[i] < -2.5) {
          dState[i] = DROP_IDLE;
          splashDownCount++;
          const impactSpd = -dVy[i];

          if (splashRippleCd <= 0) {
            splashRippleCd = 0.068;
            spawnRippleSafe(dX[i], dZ[i], clamp(0.28 + impactSpd * 0.042, 0.28, 0.92));
          }
          if (splashMistCd <= 0) {
            splashMistCd = 0.048;
            spawnMist(
              dX[i],
              WATER_Y + 0.15,
              dZ[i],
              dVx[i] * 0.14,
              clamp(0.9 + impactSpd * 0.10, 0.9, 2.2),
              dVz[i] * 0.14,
              0.36,
              clamp(0.82 + impactSpd * 0.05, 0.82, 1.45),
              rand(0.32, 0.48),
              0.22,
              0.62,
              0.80,
              0.85
            );
            // Tiny secondary white splash bead rebound
            if (rnd() < 0.55) {
              spawnFoam(
                dX[i],
                WATER_Y + 0.08,
                dZ[i],
                rand(-1.8, 1.8),
                clamp(2.2 + impactSpd * 0.22, 2.2, 5.2),
                rand(-1.8, 1.8),
                rand(0.28, 0.50),
                rand(0.38, 0.65),
                0.60,
                0.78,
                0.85
              );
            }
          }
          continue;
        }
        // Clean safety floor below water
        if (dY[i] < WATER_Y - 1.2) {
          dState[i] = DROP_IDLE;
          continue;
        }
      }

      // Dynamically orient & stretch along 3D velocity vector (zero NaN!)
      const vx = dVx[i];
      const vy = dVy[i];
      const vz = dVz[i];
      const spd = Math.hypot(vx, vy, vz);

      if (spd > 1e-4) {
        const inv = 1.0 / spd;
        const ny = vy * inv;
        if (ny < -0.9995) {
          _qRot.set(1, 0, 0, 0); // Exact 180° flip to -Y without degenerate cross-product
        } else {
          _vVel.set(vx * inv, ny, vz * inv);
          _qRot.setFromUnitVectors(_vUp, _vVel);
        }
      } else {
        _qRot.identity();
      }

      const stretch =
        st === DROP_GATHER
          ? clamp(1.0 + spd * 0.032, 1.0, 1.45)
          : clamp(0.92 + spd * 0.098, 0.92, 3.55);
      const lifeShrink = 1.0 - smoothstep(0.78, 1.0, prog) * 0.55;
      const baseSz = dSize[i] * lifeShrink;
      const radSz = (baseSz * 0.74) / Math.sqrt(stretch);

      _vPos.set(dX[i], dY[i], dZ[i]);
      _vScale.set(radSz, baseSz * stretch, radSz);
      _m4.compose(_vPos, _qRot, _vScale);
      dropInst.setMatrixAt(dCount, _m4);

      const fade = smoothstep(0.0, 0.06, prog) * (1.0 - smoothstep(0.80, 1.0, prog));
      const t4 = dCount * 4;
      dropTintArr[t4] = dColR[i];
      dropTintArr[t4 + 1] = dColG[i];
      dropTintArr[t4 + 2] = dColB[i];
      dropTintArr[t4 + 3] = fade;
      dCount++;
    }
    activeDrops = dCount;
    if (dCount > 0) {
      dropInst.count = dCount;
      dropInst.visible = true;
      dropInst.instanceMatrix.needsUpdate = true;
      dropTintAttr.needsUpdate = true;
      dropMat.uniforms.uNight.value = sharedNight;
    } else {
      dropInst.count = 0;
      dropInst.visible = false;
    }

    // 7. Update Tumbling 3D Sunlit Sea-Foam Globules (foamInst x64)
    const foamDrag = Math.exp(-0.55 * safeDt);
    let fCount = 0;
    for (let i = 0; i < MAX_FOAMS; i++) {
      if (!fActive[i]) continue;
      fAge[i] += safeDt;
      const prog = fAge[i] / fDur[i];
      if (prog >= 1.0) {
        fActive[i] = 0;
        continue;
      }

      fVx[i] *= foamDrag;
      fVz[i] *= foamDrag;
      fVy[i] += GRAVITY * 0.82 * safeDt;
      fX[i] += fVx[i] * safeDt;
      fY[i] += fVy[i] * safeDt;
      fZ[i] += fVz[i] * safeDt;

      // Float & dissolve gently on hitting WATER_Y
      if (fY[i] <= WATER_Y + 0.04) {
        fY[i] = WATER_Y + 0.04;
        fVy[i] = 0;
        fVx[i] *= Math.exp(-4.0 * safeDt);
        fVz[i] *= Math.exp(-4.0 * safeDt);
      }

      fRx[i] += fAvx[i] * safeDt;
      fRy[i] += fAvy[i] * safeDt;

      const scaleEnv = smoothstep(0.0, 0.10, prog) * (1.0 - smoothstep(0.55, 1.0, prog));
      const sz = Math.max(0.02, fSize[i] * scaleEnv);

      _vPos.set(fX[i], fY[i], fZ[i]);
      _eul.set(fRx[i], fRy[i], fRz[i]);
      _qRot.setFromEuler(_eul);
      _vScale.set(sz, sz * 0.88, sz);
      _m4.compose(_vPos, _qRot, _vScale);
      foamInst.setMatrixAt(fCount, _m4);

      const alpha = smoothstep(0.0, 0.08, prog) * (1.0 - smoothstep(0.60, 1.0, prog));
      const t4 = fCount * 4;
      foamTintArr[t4] = fColR[i];
      foamTintArr[t4 + 1] = fColG[i];
      foamTintArr[t4 + 2] = fColB[i];
      foamTintArr[t4 + 3] = alpha;
      fCount++;
    }
    activeFoams = fCount;
    if (fCount > 0) {
      foamInst.count = fCount;
      foamInst.visible = true;
      foamInst.instanceMatrix.needsUpdate = true;
      foamTintAttr.needsUpdate = true;
      foamMat.uniforms.uNight.value = sharedNight;
    } else {
      foamInst.count = 0;
      foamInst.visible = false;
    }

    // 8. Update Soft Billowing Sea-Spray Mist Clouds (mistInst x48, NormalBlending billboards)
    const mistDrag = Math.exp(-1.85 * safeDt);
    const hasCamQ = !!(camera && camera.quaternion && Number.isFinite(camera.quaternion.x));
    let mCount = 0;
    for (let i = 0; i < MAX_MIST; i++) {
      if (!mActive[i]) continue;
      mAge[i] += safeDt;
      const prog = mAge[i] / mDur[i];
      if (prog >= 1.0) {
        mActive[i] = 0;
        continue;
      }

      mVx[i] *= mistDrag;
      mVz[i] *= mistDrag;
      mVy[i] = mVy[i] * Math.exp(-1.1 * safeDt) - 0.85 * safeDt;
      mX[i] += mVx[i] * safeDt;
      mY[i] = Math.max(WATER_Y + 0.14, mY[i] + mVy[i] * safeDt);
      mZ[i] += mVz[i] * safeDt;
      mSpin[i] += mSpinSpd[i] * safeDt;

      const sz = lerp(mS0[i], mS1[i], Math.pow(prog, 0.65));
      const alpha = mAlpha[i] * smoothstep(0.0, 0.14, prog) * (1.0 - smoothstep(0.42, 1.0, prog));

      _vPos.set(mX[i], mY[i], mZ[i]);
      if (hasCamQ) {
        _qRot.copy(camera.quaternion);
      } else {
        _qRot.identity();
      }
      _qSpin.setFromAxisAngle(_vZ, mSpin[i]);
      _qRot.multiply(_qSpin);
      _vScale.set(sz, sz, 1.0);
      _m4.compose(_vPos, _qRot, _vScale);
      mistInst.setMatrixAt(mCount, _m4);

      const t4 = mCount * 4;
      mistColArr[t4] = mColR[i];
      mistColArr[t4 + 1] = mColG[i];
      mistColArr[t4 + 2] = mColB[i];
      mistColArr[t4 + 3] = alpha;
      mCount++;
    }
    activeMist = mCount;
    if (mCount > 0) {
      mistInst.count = mCount;
      mistInst.visible = true;
      mistInst.instanceMatrix.needsUpdate = true;
      mistColAttr.needsUpdate = true;
      mistMat.uniforms.uNight.value = sharedNight;
    } else {
      mistInst.count = 0;
      mistInst.visible = false;
    }

    // Track exact visible draw calls
    visibleMeshes =
      (crownInst.visible ? 1 : 0) +
      (columnInst.visible ? 1 : 0) +
      (waveWallInst.visible ? 1 : 0) +
      (spoutMesh.visible ? 1 : 0) +
      (slashArcMesh.visible ? 1 : 0) +
      (dropInst.visible ? 1 : 0) +
      (foamInst.visible ? 1 : 0) +
      (mistInst.visible ? 1 : 0);
  }

  function getActiveStats() {
    return {
      activeCrowns,
      activeColumns,
      activeWaveWalls,
      activeSpouts,
      activeDrops,
      activeFoams,
      activeMist,
      visibleMeshes,
      drawCalls: visibleMeshes,
      splashDownCount,
    };
  }

  function dispose() {
    if (disposed) return;
    disposed = true;
    crownGeo.dispose();
    crownMat.dispose();
    columnGeo.dispose();
    columnMat.dispose();
    waveWallGeo.dispose();
    waveWallMat.dispose();
    spoutGeo.dispose();
    spoutMat.dispose();
    slashArcGeo.dispose();
    slashArcMat.dispose();
    dropGeo.dispose();
    dropMat.dispose();
    foamGeo.dispose();
    foamMat.dispose();
    mistGeo.dispose();
    mistMat.dispose();
    mistTex.dispose();
    if (root.parent) root.parent.remove(root);
    activeCrowns = 0;
    activeColumns = 0;
    activeWaveWalls = 0;
    activeSpouts = 0;
    activeDrops = 0;
    activeFoams = 0;
    activeMist = 0;
    visibleMeshes = 0;
  }

  return {
    isWaterImpact,
    triggerSlashSpray,
    triggerWaterSpout,
    triggerHydroExplosion,
    triggerWaterGather,
    update,
    dispose,
    getActiveStats,
  };
}
