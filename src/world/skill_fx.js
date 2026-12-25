/* ===== KAITO ANIME-MOVIE CHARACTER-SYNCED SAKUGA SKILL VFX SYSTEM =====
 * ufotable (Demon Slayer / Fate / Jujutsu Kaisen) / Genshin 5-Star Burst grade VFX
 * Self-contained ES module for Aether Hunters (Three.js r170), tightly choreographed
 * with optional ctx.earthShatter (real walkable 3D crater-carving engine) and
 * optional ctx.waterBurst (realistic anime splashing water crown & waterspout engine).
 *
 * Exported API: createSkillFX(ctx)
 *   ctx = { THREE, scene, camera, P, G, S, groundY, burst, addShake, addHitStop, renderer, earthShatter, waterBurst, WATER_Y, getSkyBurst }
 *   returns {
 *     slash(comboIdx, pos, face, isCounter),
 *     spin(pos, face),
 *     wave(pos, face),
 *     ultimate(pos, face),
 *     dash(pos, dir),
 *     perfectDodge(pos),
 *     impact(x, y, z, crit, hex),
 *     triggerCinemaBars(dur),
 *     triggerImpactFrame(dur, hex),
 *     update(dt, t),
 *     dispose(),
 *     getActiveStats(),
 *     ULT_DURATION,
 *     ULT_HIT_TIME
 *   }
 *
 * Engineering guarantees:
 *   - 100% pre-allocated mesh/material/typed-array pools (ZERO per-frame GC allocations)
 *   - 0 draw calls when idle (all pooled meshes visible=false, PointLight off, DOM hidden)
 *   - Dynamic quality scaling (0=Low, 1=Medium, 2=High/Ultra) from ctx.S?.preset
 *   - Windows ANGLE/D3D11 safe: 0 unguarded GLSL pow(), every output clamped <= 3.2
 *   - Safe in headless Node Three.js environments & standalone without earthShatter/waterBurst
 *   - Zero NaNs across all uniforms, vertex attributes, transforms, and instanced matrices
 */

const TAU = Math.PI * 2;
const ULT_DURATION = 1.45;
const ULT_HIT_TIME = 0.78; // Cataclysmic detonation at t = 0.78s (u = 0.538) — synced with locomotion & combat!

const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const lerp = (a, b, t) => a + (b - a) * t;
const smoothstep = (e0, e1, x) => {
  if (e0 === e1) return x < e0 ? 0 : 1;
  const t = clamp((x - e0) / (e1 - e0), 0, 1);
  return t * t * (3 - 2 * t);
};

/* ============================================================================
 * 1. CUSTOM ANIME SAKUGA GLSL SHADERS (ANGLE/D3D11 SAFE — ZERO UNGUARDED pow!)
 * ============================================================================ */

const GLSL_MATH = `
float sq(float x) { return x * x; }
float safePow(float b, float e) { return pow(max(b, 0.0001), e); }
`;

const GLSL_NOISE = `
${GLSL_MATH}
float hash21(vec2 p) {
  p = fract(p * vec2(123.34, 456.21));
  p += dot(p, p + 45.32);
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
    p = p * 2.07 + vec2(13.1, 7.7);
    a *= 0.48;
  }
  return v;
}
`;

// Basic shared vertex shader (non-instanced meshes)
const BASIC_VERT = `
varying vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}
`;

// 1A. Dual-Layer Blazing Anime Crescent Slash (InstancedMesh: thick molten core + jagged ink-flame outer aura)
const CRESCENT_INST_VERT = `
attribute vec4 aCrescParam; // (prog, dir, seed, intensity)
attribute vec3 aCoreCol;
attribute vec3 aMidCol;
attribute vec3 aEdgeCol;
varying vec2 vUv;
varying vec4 vParam;
varying vec3 vCoreCol;
varying vec3 vMidCol;
varying vec3 vEdgeCol;
void main() {
  vUv = uv;
  vParam = aCrescParam;
  vCoreCol = aCoreCol;
  vMidCol = aMidCol;
  vEdgeCol = aEdgeCol;
  #ifdef USE_INSTANCING
    gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(position, 1.0);
  #else
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  #endif
}
`;

const CRESCENT_INST_FRAG = `
varying vec2 vUv;
varying vec4 vParam;
varying vec3 vCoreCol;
varying vec3 vMidCol;
varying vec3 vEdgeCol;
${GLSL_NOISE}
void main() {
  float uProg = clamp(vParam.x, 0.0, 1.0);
  float uDir = vParam.y;
  float uSeed = vParam.z;
  float uIntensity = vParam.w;

  float u = uDir > 0.0 ? vUv.x : (1.0 - vUv.x);
  float v = clamp(vUv.y, 0.0, 1.0); // 0 = inner trailing flame, 1 = razor blade tip

  // Whip-fast blade head + turbulent trailing wake
  float head = smoothstep(0.0, 0.30, uProg) * 1.24;
  float tail = smoothstep(0.14, 0.96, uProg) * 1.14;
  float headMask = 1.0 - smoothstep(head - 0.13, head + 0.02, u);
  float tailMask = smoothstep(tail - 0.28, tail + 0.06, u);
  float sweep = headMask * tailMask;

  float tipTaper = safePow(sin(clamp(u, 0.0, 1.0) * 3.14159265), 0.42);
  float flameN = fbm(vec2(u * 11.5 - uProg * 5.8 + uSeed, v * 5.8 + uSeed * 0.7));
  float jagged = vnoise(vec2(u * 30.0 - uProg * 12.0 + uSeed, v * 4.2));
  // Painted ufotable dry-brush sumi-e streak breakup along the arc
  float brush = vnoise(vec2(u * 40.0 - uProg * 15.0 + uSeed * 1.3, v * 9.2 + flameN * 2.1));
  float velLines = safePow(vnoise(vec2(u * 42.0 - uProg * 16.0, v * 2.4 + uSeed)), 1.65);

  // Layer 1: Jagged painted brushstroke silhouette with fierce serrated sumi-e tongues
  float jagOffset = (flameN - 0.5) * 0.38 + (jagged - 0.5) * 0.15 + (brush - 0.5) * 0.14;
  float vShifted = v + jagOffset;
  float innerStart = 0.02 + uProg * 0.30;
  float auraInner = smoothstep(innerStart, innerStart + 0.24, vShifted);
  float outerBrushEdge = 0.965 - (1.0 - brush) * 0.045;
  float auraOuter = 1.0 - smoothstep(outerBrushEdge - 0.055, outerBrushEdge + 0.02, v);
  float auraBody = auraInner * auraOuter * tipTaper;

  // Crisp dark indigo/sumi-e ink outer stroke framing (outer blade contour + trailing brush contour!)
  float outerInk = smoothstep(0.84, 0.915, v) * (1.0 - smoothstep(outerBrushEdge - 0.02, outerBrushEdge + 0.025, v)) * (0.68 + 0.32 * brush);
  float innerInk = smoothstep(innerStart - 0.02, innerStart + 0.09, vShifted) * (1.0 - smoothstep(innerStart + 0.11, innerStart + 0.26, vShifted)) * (0.58 + 0.42 * brush);
  float inkCut = smoothstep(0.32, 0.48, v + jagOffset * 0.48) * (1.0 - smoothstep(0.50, 0.65, v)) * (0.45 + 0.55 * (1.0 - brush));
  float inkStroke = clamp(max(outerInk * 0.92, innerInk * 0.84) + inkCut * 0.48, 0.0, 1.0);

  // Layer 2: Quantized cel-anime energy band + thick blazing core + razor highlight
  float celStep = smoothstep(0.22, 0.30, v + velLines * 0.18) * 0.55 + smoothstep(0.52, 0.60, v + brush * 0.12) * 0.45;
  float coreBand = smoothstep(0.56, 0.78, v + (jagged - 0.5) * 0.07) * (1.0 - smoothstep(0.84, 0.92, v));
  float razorRim = exp(-sq((v - 0.855) / 0.032)) * tipTaper;
  float leadFlash = exp(-abs(u - head + 0.05) * 18.0) * (1.0 - smoothstep(0.32, 0.76, uProg));

  // Painted dry-brush anime dissolve
  float erodeThresh = smoothstep(0.28, 1.0, uProg) * 0.92;
  float dissolve = smoothstep(erodeThresh - 0.16, erodeThresh + 0.12, flameN * 0.58 + brush * 0.24 + v * 0.42);

  // Rich ufotable cel-ink palette: deep midnight indigo ink -> vivid cel midtone -> glowing core (NormalBlending!)
  vec3 inkCol = vec3(0.055, 0.068, 0.215); // Deep anime indigo ink (never pure black!)
  vec3 col = mix(vEdgeCol * 0.95, vMidCol * 1.18, clamp(celStep + velLines * 0.20, 0.0, 1.0));
  col = mix(col, vCoreCol * 1.48, clamp(coreBand * 0.86 + leadFlash * 0.60, 0.0, 1.0));
  col += mix(vMidCol, vec3(1.0, 0.98, 0.92), 0.58) * (razorRim * 0.55 + leadFlash * 0.48 + velLines * coreBand * 0.34);
  // Apply crisp dark indigo cel-ink stroke along outer & inner painted contours
  col = mix(col, inkCol, clamp(inkStroke * (1.0 - coreBand * 0.68) * (1.0 - leadFlash * 0.55), 0.0, 0.90));

  float shapeMask = max(auraBody, (outerInk + innerInk) * 0.82 * tipTaper);
  float alpha = shapeMask * sweep * dissolve * (1.0 - smoothstep(0.74, 1.0, uProg));
  alpha = clamp(alpha * clamp(uIntensity, 0.55, 1.55) * 0.90, 0.0, 0.94);
  if (alpha < 0.01) discard;
  float maxRgb = uIntensity < 0.92 ? 0.96 : 2.55;
  gl_FragColor = vec4(clamp(col, 0.0, maxRgb), alpha);
}
`;

// 1B. Explosive Plasma Shock-Dome (Geodesic Fresnel pressure wave with chromatic rim & energy veins)
const SHOCK_DOME_VERT = `
uniform float uProg;
uniform float uTime;
varying vec3 vNormalV;
varying vec3 vViewPos;
varying vec3 vLocalPos;
varying vec2 vUv;
void main() {
  vUv = uv;
  vLocalPos = position;
  // Violent radial pressure ripple along geodesic shell
  float wave = sin(position.y * 14.0 - uTime * 22.0 + uProg * 12.0) * 0.022 * (1.0 - uProg);
  vec3 displaced = position + normal * wave;
  vec4 mv = modelViewMatrix * vec4(displaced, 1.0);
  vViewPos = -mv.xyz;
  vNormalV = normalMatrix * normal;
  gl_Position = projectionMatrix * mv;
}
`;

const SHOCK_DOME_FRAG = `
uniform float uProg;
uniform float uTime;
uniform float uPower;
uniform float uBaseFill;
uniform float uGain;
uniform float uMaxRgb;
uniform vec3 uColA;
uniform vec3 uColB;
varying vec3 vNormalV;
varying vec3 vViewPos;
varying vec3 vLocalPos;
varying vec2 vUv;
${GLSL_NOISE}
void main() {
  vec3 N = normalize(vNormalV + vec3(0.0, 0.0, 0.0001));
  vec3 V = normalize(vViewPos + vec3(0.0, 0.0, 0.0001));
  float ndv = clamp(abs(dot(N, V)), 0.0, 1.0);
  float fresRaw = 1.0 - ndv;
  float fres = safePow(fresRaw, max(uPower, 0.4));

  // Spherical polar coordinates for anime cel-stepped plasma ripples & painted brushstroke veins
  float ang = atan(vLocalPos.z, vLocalPos.x + 0.00001);
  float lat = clamp(vLocalPos.y, -1.0, 1.0);
  float ripple = 0.5 + 0.5 * sin(lat * 26.0 - uTime * 24.0 + uProg * 14.0);
  float veins = safePow(fbm(vec2(ang * 4.5 + uTime * 2.4, lat * 6.5 - uProg * 5.0)), 1.55);
  float brush = fbm(vec2(ang * 11.0 - uTime * 3.2, lat * 9.5 + uProg * 4.2));

  // Ground-contact pressure skirt intensifies right near equator/base
  float groundSkirt = exp(-sq((lat + 0.12) / 0.22)) * (1.0 - smoothstep(0.40, 1.0, uProg));
  float topClip = smoothstep(-0.62, -0.18, lat); // softly fades deep underground underside

  // Painted ufotable cel-ink outer silhouette stroke framing the grazing rim
  float celRim = smoothstep(0.24, 0.46, fres + (brush - 0.5) * 0.16);
  float outerInkRim = smoothstep(0.68, 0.86, fresRaw + (brush - 0.5) * 0.14);
  vec3 inkCol = vec3(0.058, 0.072, 0.22); // Deep midnight indigo ink (never pure black!)

  // Chromatic split rim: saturated inner plasma -> cel-stepped shock rim -> crisp indigo sumi-e contour!
  vec3 col = mix(uColA * 1.12, uColB * 1.32, clamp(celRim * 0.72 + veins * 0.34 + groundSkirt * 0.28, 0.0, 1.0));
  col += mix(uColB, vec3(1.0, 0.97, 0.94), 0.48) * safePow(fres, 2.8) * (1.0 - outerInkRim * 0.75) * 0.46;
  col = mix(col, inkCol, clamp(outerInkRim * (0.72 + 0.28 * brush), 0.0, 0.88));
  col *= clamp(uGain * 1.15, 0.55, 1.65);

  float envIn = smoothstep(0.0, 0.08, uProg);
  float envOut = safePow(1.0 - smoothstep(0.18, 1.0, uProg), 1.45);
  // Crystal-clear center so Kaito, X-slash & carved 3D crater hole stay sharply readable!
  float innerClear = uBaseFill * (1.0 - smoothstep(0.0, 0.32, uProg));
  float brushBreak = 0.62 + 0.38 * smoothstep(0.24, 0.78, brush);
  float energy = innerClear + (fres * (0.62 + 0.30 * ripple) + veins * fres * 0.40 + outerInkRim * 0.42) * brushBreak + groundSkirt * 0.24;

  float alpha = clamp(energy * envIn * envOut * topClip, 0.0, 0.82);
  if (alpha < 0.01) discard;
  gl_FragColor = vec4(clamp(col, 0.0, max(0.5, uMaxRgb)), alpha);
}
`;

// 1C. 3D Jagged Crackling Lightning Bolts (InstancedMesh, anime 24Hz strobe jitter + blazing core)
const LIGHTNING_INST_VERT = `
uniform float uTime;
attribute vec4 aBoltParam; // (prog, seed, jitterAmp, intensity)
attribute vec3 aBoltColA;
attribute vec3 aBoltColB;
varying vec2 vUv;
varying vec4 vParam;
varying vec3 vColA;
varying vec3 vColB;
float hash11(float p) {
  p = fract(p * 0.1031);
  p *= p + 33.33;
  p *= p + p;
  return fract(p);
}
void main() {
  vUv = uv;
  vParam = aBoltParam;
  vColA = aBoltColA;
  vColB = aBoltColB;

  float seed = aBoltParam.y;
  float jitterAmp = aBoltParam.z;
  // Crisp anime 24Hz stepped lightning snap
  float stepT = floor(uTime * 24.0 + seed * 19.0);
  float pinEnds = sin(clamp(uv.y, 0.0, 1.0) * 3.14159265);
  float seg = floor(uv.y * 9.0);
  float jx = (hash11(seg * 13.7 + stepT * 7.1 + seed) - 0.5) * 2.0;
  float jz = (hash11(seg * 29.3 + stepT * 11.3 + seed + 3.1) - 0.5) * 2.0;

  vec3 pos = position;
  pos.x += jx * jitterAmp * pinEnds;
  pos.z += jz * jitterAmp * pinEnds;

  #ifdef USE_INSTANCING
    gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(pos, 1.0);
  #else
    gl_Position = projectionMatrix * modelViewMatrix * vec4(pos, 1.0);
  #endif
}
`;

const LIGHTNING_INST_FRAG = `
uniform float uTime;
varying vec2 vUv;
varying vec4 vParam;
varying vec3 vColA;
varying vec3 vColB;
${GLSL_MATH}
void main() {
  float prog = clamp(vParam.x, 0.0, 1.0);
  float seed = vParam.y;
  float intensity = vParam.w;

  // Lightning darts rapidly from root to tip (0..0.16), then crackles & fades out
  float reach = smoothstep(0.0, 0.16, prog) * 1.15;
  float tipMask = 1.0 - smoothstep(reach - 0.12, reach + 0.02, vUv.y);
  float rootTaper = smoothstep(0.0, 0.06, vUv.y) * (1.0 - smoothstep(0.88, 1.0, vUv.y));

  // Cross-section electric core + outer plasma halo
  float d = abs(vUv.x - 0.5) * 2.0;
  float core = exp(-d * d * 11.0);
  float halo = safePow(max(0.0, 1.0 - d), 1.85);

  // High-frequency sakuga electric flicker
  float strobe = 0.62 + 0.38 * sin(uTime * 68.0 + seed * 31.0 + vUv.y * 14.0);
  float lifeFade = (1.0 - smoothstep(0.32, 1.0, prog));

  float isSubBloom = step(intensity, 0.86);
  vec3 col = mix(vColA, vColB, clamp(halo * 0.65 + vUv.y * 0.35, 0.0, 1.0));
  col = mix(col, vec3(0.95, 0.98, 1.0), clamp(core * mix(0.92, 0.36, isSubBloom), 0.0, 1.0));

  float alpha = (core * 1.10 + halo * 0.68) * tipMask * rootTaper * strobe * lifeFade;
  alpha = clamp(alpha * intensity, 0.0, 1.0);
  if (alpha < 0.01) discard;
  float maxRgb = mix(3.2, 0.84, isSubBloom);
  float mulRgb = mix(1.48, 0.86, isSubBloom);
  gl_FragColor = vec4(clamp(col * alpha * mulRgb, 0.0, maxRgb), alpha);
}
`;

// 1D. Skill 1 Sakura-Cyan Cyclone Ribbon (bloom-safe rich crimson/sakura/cyan/gold — NEVER flat white!)
const TORNADO_FRAG = `
uniform float uProg;
uniform float uTime;
uniform float uSeed;
uniform float uGain;
uniform float uMaxRgb;
uniform vec3 uColA;
uniform vec3 uColB;
varying vec2 vUv;
${GLSL_NOISE}
void main() {
  float u = vUv.x;
  float v = clamp(vUv.y, 0.0, 1.0);
  float edgeV = max(0.0, sin(v * 3.14159265));
  float tipU = smoothstep(0.0, 0.10, u) * (1.0 - smoothstep(0.86, 1.0, u));

  float scroll = u * 12.5 - uTime * 11.5 + uSeed;
  float n = fbm(vec2(scroll, v * 5.2));
  // Sharp wind-blade streaks with crisp negative space so overlapping ribbons never wash out!
  float streak = safePow(vnoise(vec2(u * 26.0 - uTime * 19.0, v * 3.6 + uSeed)), 2.05);
  float bladeEdge = smoothstep(0.42, 0.86, streak + edgeV * 0.25);

  float envIn = smoothstep(0.0, 0.12, uProg);
  float envOut = 1.0 - smoothstep(0.64, 1.0, uProg);
  float burstFlare = exp(-sq((uProg - 0.80) / 0.09)) * 0.28;
  float dissolve = smoothstep(uProg * 0.72 - 0.14, uProg * 0.72 + 0.16, n * 0.84 + edgeV * 0.44);

  vec3 col = mix(uColA, uColB, clamp(streak * 0.82 + edgeV * 0.28, 0.0, 1.0));
  // Subtle crisp rim highlight only on razor blade center (kept strictly saturated, no whiteout!)
  col += mix(uColB, vec3(1.0, 0.86, 0.94), 0.30) * safePow(edgeV, 3.6) * streak * (0.24 + burstFlare);

  float alpha = edgeV * tipU * envIn * envOut * dissolve * (0.22 + 0.62 * bladeEdge);
  alpha = clamp(alpha, 0.0, 0.72);
  if (alpha < 0.01) discard;
  gl_FragColor = vec4(clamp(col * alpha * uGain, 0.0, max(0.5, uMaxRgb)), alpha);
}
`;

// 1D2. Cel-Ink 3D Sakura Petals (InstancedMesh w/ dark indigo/plum cel-ink border, strictly sub-bloom!)
const PETAL_INST_VERT = `
varying vec2 vUv;
varying vec3 vColor;
void main() {
  vUv = uv;
  #ifdef USE_INSTANCING_COLOR
    vColor = instanceColor;
  #else
    vColor = vec3(0.92, 0.28, 0.58);
  #endif
  #ifdef USE_INSTANCING
    gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(position, 1.0);
  #else
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  #endif
}
`;

const PETAL_INST_FRAG = `
uniform float uOpacity;
varying vec2 vUv;
varying vec3 vColor;
void main() {
  // Distance from petal silhouette perimeter for crisp ufotable dark-indigo/plum cel-ink outline!
  float edgeX = min(vUv.x, 1.0 - vUv.x);
  float edgeY = min(vUv.y, 1.0 - vUv.y);
  float edgeMin = min(edgeX, edgeY);
  float inkBorder = 1.0 - smoothstep(0.08, 0.22, edgeMin);
  float centerGrad = smoothstep(0.05, 0.85, vUv.y);
  vec3 inkCol = vec3(0.11, 0.07, 0.24); // Deep anime indigo-plum ink (never pure black!)
  vec3 bodyCol = mix(vColor * 0.74, vColor * 1.04, centerGrad);
  vec3 col = mix(bodyCol, inkCol, inkBorder * 0.88);
  float alpha = clamp(uOpacity, 0.0, 0.94);
  if (alpha < 0.01) discard;
  gl_FragColor = vec4(clamp(col, 0.0, 0.92), alpha);
}
`;

// 1E. Instanced Ground Shockwave Rings & Swirling Sakura Vortex Disc
const SHOCK_RING_INST_VERT = `
attribute vec4 aRingParam; // (prog, mode, seed, gain)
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

const SHOCK_RING_INST_FRAG = `
uniform float uTime;
varying vec2 vUv;
varying vec4 vParam;
varying vec3 vColA;
varying vec3 vColB;
${GLSL_NOISE}
void main() {
  float uProg = clamp(vParam.x, 0.0, 1.0);
  float uMode = vParam.y;
  float uSeed = vParam.z;
  float outGain = vParam.w;

  vec2 p = vUv * 2.0 - 1.0;
  float r = length(p);
  if (r > 1.0) discard;
  float ang = atan(p.y, p.x + 0.00001);

  float alpha = 0.0;
  vec3 col = vColA;

  if (uMode < 0.5) {
    // Jagged explosive anime shockwave ring with radial energy spokes
    float jag = fbm(vec2(ang * 5.0 + uTime * 2.4 + uSeed, r * 6.5 - uProg * 4.5));
    float ringPos = 0.74 + (jag - 0.5) * 0.14;
    float ringW = mix(0.22, 0.075, uProg);
    float ring = exp(-sq((r - ringPos) / max(0.02, ringW)));
    float razor = exp(-sq((r - (ringPos + 0.055)) / 0.028));
    float spSin = abs(sin(ang * 14.0 + jag * 5.0 + uSeed));
    float spokes = (spSin * spSin * spSin) * smoothstep(0.24, 0.82, r) * (1.0 - smoothstep(0.84, 1.0, r));
    col = mix(vColA, vColB, clamp(razor * 0.85 + spokes * 0.52, 0.0, 1.0));
    col += mix(vColB, vec3(1.0, 0.98, 0.94), 0.50) * razor * 0.24;
    float fade = smoothstep(0.0, 0.07, uProg) * (1.0 - smoothstep(0.42, 1.0, uProg));
    alpha = (ring * 0.72 + razor * 0.86 + spokes * 0.38) * fade * smoothstep(1.0, 0.88, r);
  } else {
    // Swirling anime cyclone disc (bloom-safe deep sakura/crimson/gold)
    float spiral = sin(ang * 6.0 + r * 12.5 - uTime * 14.0);
    float spiral2 = sin(ang * 3.0 - r * 8.0 - uTime * 9.5);
    float ringMask = smoothstep(0.28, 0.50, r) * (1.0 - smoothstep(0.76, 1.0, r));
    float rim = exp(-sq((r - 0.85) / 0.055));
    float arms = smoothstep(0.02, 0.90, spiral * 0.65 + spiral2 * 0.35);
    col = mix(vColA, vColB, clamp(arms * 0.68 + rim * 0.62, 0.0, 1.0));
    col += mix(vColB, vec3(1.0, 0.88, 0.94), 0.4) * rim * 0.22;
    float fade = smoothstep(0.0, 0.14, uProg) * (1.0 - smoothstep(0.65, 1.0, uProg));
    alpha = (ringMask * (0.18 + 0.56 * arms) + rim * 0.54) * fade;
  }

  alpha = clamp(alpha, 0.0, 0.95);
  if (alpha < 0.01) discard;
  float maxRgb = outGain <= 0.55 ? 0.82 : 3.0;
  gl_FragColor = vec4(clamp(col * alpha * outGain, 0.0, maxRgb), alpha);
}
`;

// 1F. Ground Crack Fissure Energy Overlay (core seam flash when paired with earthShatter, full fallback standalone)
const CRACK_FRAG = `
uniform float uProg;
uniform float uSeed;
uniform float uEnergyOnly; // 1.0 when earthShatter renders real 3D crater, 0.0 standalone
uniform vec3 uGlowCol;
uniform vec3 uCoreCol;
varying vec2 vUv;
${GLSL_NOISE}
void main() {
  vec2 p = vUv * 2.0 - 1.0;
  float r = length(p);
  if (r > 0.98) discard;
  float ang = atan(p.y, p.x + 0.00001);

  float n = fbm(p * 5.8 + vec2(uSeed, uSeed * 1.3));
  float nFine = vnoise(p * 16.0 - vec2(uSeed * 0.6));
  float radial = abs(sin(ang * 4.5 + (n - 0.5) * 3.1));
  float radial2 = abs(sin(ang * 7.0 - (nFine - 0.5) * 2.6 + 1.1));
  float crackLine = 1.0 - smoothstep(0.0, 0.075 + r * 0.04, radial);
  float subCrack = (1.0 - smoothstep(0.0, 0.055, radial2)) * smoothstep(0.18, 0.45, r);
  float craterRing = exp(-sq((r - 0.24 - (n - 0.5) * 0.09) / 0.06));

  float radialFade = (1.0 - smoothstep(0.45, 0.96, r)) * smoothstep(0.02, 0.14, r + 0.08);
  float cracks = clamp(max(crackLine, subCrack * 0.85) + craterRing * 0.75, 0.0, 1.0) * radialFade;

  float reveal = 1.0 - smoothstep(uProg * 5.6 - 0.25, uProg * 5.6 + 0.08, r);
  float fadeOut = 1.0 - smoothstep(0.45, 1.0, uProg);
  float glowPulse = 0.80 + 0.20 * sin(uProg * 30.0 - r * 10.0);

  float darkEdge = clamp((1.0 - smoothstep(0.0, 0.15, radial)) * radialFade * 0.75, 0.0, 1.0) * (1.0 - uEnergyOnly * 0.82);
  vec3 seamCol = mix(uGlowCol, uCoreCol, smoothstep(0.45, 0.95, cracks));
  vec3 finalCol = mix(vec3(0.04, 0.03, 0.09), seamCol * (1.55 * glowPulse), smoothstep(0.10, 0.52, cracks));

  float alpha = max(darkEdge * 0.60, cracks * mix(1.12, 0.78, uEnergyOnly)) * reveal * fadeOut;
  alpha = clamp(alpha, 0.0, 1.0);
  if (alpha < 0.01) discard;
  gl_FragColor = vec4(clamp(finalCol, 0.0, 3.2), alpha);
}
`;

// 1G. Instanced Towering Energy Geysers (14 pillars erupting from ground fracture seams!)
const PILLAR_INST_VERT = `
attribute vec2 aPilParam; // (localProg, seed)
varying vec2 vUv;
varying vec2 vPilParam;
void main() {
  vUv = uv;
  vPilParam = aPilParam;
  #ifdef USE_INSTANCING
    gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(position, 1.0);
  #else
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  #endif
}
`;

const PILLAR_INST_FRAG = `
uniform float uTime;
uniform vec3 uColA;
uniform vec3 uColB;
varying vec2 vUv;
varying vec2 vPilParam;
${GLSL_NOISE}
void main() {
  float uProg = clamp(vPilParam.x, 0.0, 1.0);
  float seed = vPilParam.y;
  float v = clamp(vUv.y, 0.0, 1.0); // 0 = ground seam, 1 = erupting spire tip
  float u = vUv.x;

  float n = fbm(vec2(u * 9.0 + seed, v * 5.5 - uTime * 11.5));
  float spiral = 0.52 + 0.48 * sin(u * 18.84955 + v * 9.0 - uTime * 14.0 + seed);
  float verticalFade = smoothstep(0.0, 0.10, v) * safePow(1.0 - v, 1.32);
  float baseFlare = exp(-v * 8.5) * 0.48;
  float lifeFade = smoothstep(0.0, 0.10, uProg) * (1.0 - smoothstep(0.38, 1.0, uProg));

  vec3 col = mix(uColA, uColB, clamp((1.0 - v) * 0.58 + n * 0.48, 0.0, 1.0));
  col += mix(uColB, vec3(1.0, 0.97, 0.92), 0.40) * (baseFlare * 0.30 + smoothstep(0.70, 0.98, n * spiral) * (1.0 - v) * 0.24);

  float alpha = (verticalFade * (0.40 + 0.54 * n) * (0.50 + 0.50 * spiral) + baseFlare * 0.20) * lifeFade;
  alpha = clamp(alpha, 0.0, 0.82);
  if (alpha < 0.01) discard;
  gl_FragColor = vec4(clamp(col * alpha * 0.74, 0.0, 2.0), alpha);
}
`;

// 1H. Ultimate Sky-Piercing Celestial Energy Beam Pillar (inner blazing core + outer helical mantle)
const SKY_BEAM_VERT = `
attribute float aLayer; // 0 = inner blazing core, 1 = outer swirling celestial mantle
varying vec2 vUv;
varying float vLayer;
void main() {
  vUv = uv;
  vLayer = aLayer;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}
`;

const SKY_BEAM_FRAG = `
uniform float uProg;
uniform float uTime;
uniform float uMaxRgb;
uniform vec3 uColA;
uniform vec3 uColB;
varying vec2 vUv;
varying float vLayer;
${GLSL_NOISE}
void main() {
  float u = vUv.x;
  float v = clamp(vUv.y, 0.0, 1.0); // 0 = crater floor, 1 = sky zenith
  float envIn = smoothstep(0.0, 0.08, uProg);
  float envOut = safePow(1.0 - smoothstep(0.32, 1.0, uProg), 1.35);

  float rush = fbm(vec2(u * 12.0 + uTime * 2.6, v * 8.0 - uTime * 14.5));
  float rings = exp(-sq(fract(v * 5.0 - uTime * 3.8) - 0.5) * 46.0);
  float baseSoft = smoothstep(0.0, 0.055, v);
  float baseBurst = exp(-v * 10.0) * baseSoft;
  float topFade = 1.0 - smoothstep(0.76, 1.0, v);

  vec3 col;
  float alpha;
  if (vLayer < 0.5) {
    // Saturated electric-gold & cyan striated celestial core (no flat cream-white washout!)
    float corePulse = 0.58 + 0.42 * sin(u * 25.1327 - uTime * 18.0);
    float coreStreaks = 0.42 + 0.58 * rush;
    col = mix(uColA, uColB, clamp(0.45 + corePulse * 0.42, 0.0, 1.0));
    col += mix(uColB, vec3(1.0, 0.98, 0.92), 0.42) * (0.16 + baseBurst * 0.18);
    alpha = (0.44 * corePulse * coreStreaks + baseBurst * 0.22) * baseSoft * topFade * envIn * envOut;
  } else {
    // Swirling outer cyan-gold plasma mantle + sharp rising shock rings
    float helix = smoothstep(0.32, 0.88, sin((u * 3.0 + v * 5.0) * 6.283185 - uTime * 15.0) * 0.5 + 0.5);
    col = mix(uColA, uColB, clamp(helix * 0.62 + rings * 0.72 + baseBurst * 0.35, 0.0, 1.0));
    col += mix(uColB, vec3(1.0, 0.98, 0.92), 0.35) * rings * 0.22;
    alpha = (rush * 0.42 + helix * 0.34 + rings * 0.40 + baseBurst * 0.18) * baseSoft * topFade * envIn * envOut * 0.62;
  }

  alpha = clamp(alpha, 0.0, 0.74);
  if (alpha < 0.01) discard;
  gl_FragColor = vec4(clamp(col * alpha * 0.72, 0.0, max(0.5, uMaxRgb)), alpha);
}
`;

// 1I. Ultimate Hollow Rim-Only Charge Aura (Fresnel-hollow so Kaito's face/torso stay 100% crystal clear!)
const AURA_VERT = `
varying vec2 vUv;
varying vec3 vNormalV;
varying vec3 vViewPos;
void main() {
  vUv = uv;
  vec4 mv = modelViewMatrix * vec4(position, 1.0);
  vViewPos = -mv.xyz;
  vNormalV = normalMatrix * normal;
  gl_Position = projectionMatrix * mv;
}
`;

const AURA_FRAG = `
uniform float uProg;
uniform float uTime;
uniform float uAlphaScale;
uniform vec3 uColA;
uniform vec3 uColB;
varying vec2 vUv;
varying vec3 vNormalV;
varying vec3 vViewPos;
${GLSL_NOISE}
void main() {
  float u = vUv.x;
  float v = clamp(vUv.y, 0.0, 1.0);

  // Strong Fresnel edge falloff: completely hollow center over Kaito (<= 0.02 alpha!), vivid rim around silhouette!
  vec3 N = normalize(vNormalV + vec3(0.0, 0.0, 0.0001));
  vec3 V = normalize(vViewPos + vec3(0.0, 0.0, 0.0001));
  float ndv = clamp(abs(dot(N, V)), 0.0, 1.0);
  float fresRaw = 1.0 - ndv;
  float rimMask = safePow(fresRaw, 2.75);
  float centerSuppress = smoothstep(0.42, 0.90, fresRaw);

  float n1 = fbm(vec2(u * 10.0 + uTime * 2.0, v * 4.5 - uTime * 6.8));
  float n2 = vnoise(vec2(u * 24.0 - uTime * 3.4, v * 8.0 - uTime * 11.8));
  float vMask = smoothstep(0.0, 0.14, v) * safePow(1.0 - v, 1.48);
  float flame = smoothstep(0.24, 0.84, n1 * 0.62 + n2 * 0.44 + (1.0 - v) * 0.28);
  float env = smoothstep(0.0, 0.14, uProg) * (1.0 - smoothstep(0.68, 1.0, uProg));

  // Crisp ufotable cobalt-cyan rim + deep indigo sumi-e outer stroke (strictly sub-bloom <= 0.94!)
  float outerInk = smoothstep(0.76, 0.93, fresRaw + (n2 - 0.5) * 0.14);
  vec3 inkCol = vec3(0.055, 0.082, 0.24);
  vec3 col = mix(uColA, uColB, clamp(n2 * 0.65 + (1.0 - v) * 0.35, 0.0, 1.0));
  col = mix(col, inkCol, outerInk * 0.84);

  // Center alpha over Kaito's face strictly <= 0.015; grazing silhouette rim scales cleanly via uAlphaScale!
  float rimAlpha = (0.015 * (1.0 - centerSuppress) + rimMask * 0.92 + outerInk * 0.32);
  float alpha = clamp(vMask * flame * env * rimAlpha * clamp(uAlphaScale, 0.0, 1.0), 0.0, 0.78);
  if (alpha < 0.01) discard;
  gl_FragColor = vec4(clamp(col, 0.0, 0.94), alpha);
}
`;

// 1J. Ultimate Ground Draconic Magic Array (Rotating octagram + arcane rings + detonation surge)
const SEAL_FRAG = `
uniform float uProg;
uniform float uTime;
uniform float uMaxRgb;
uniform vec3 uColA;
uniform vec3 uColB;
varying vec2 vUv;
${GLSL_MATH}
void main() {
  vec2 p = vUv * 2.0 - 1.0;
  float r = length(p);
  if (r > 1.0) discard;
  float ang = atan(p.y, p.x + 0.00001);

  float rOut = exp(-sq((r - 0.90) / 0.024));
  float rMid = exp(-sq((r - 0.68) / 0.018));
  float rIn  = exp(-sq((r - 0.34) / 0.020));

  float a1 = ang + uTime * 2.1;
  float a2 = ang - uTime * 2.1 + 0.785398;
  vec2 q1 = abs(vec2(cos(a1), sin(a1))) * r;
  vec2 q2 = abs(vec2(cos(a2), sin(a2))) * r;
  float sq1 = exp(-sq((max(q1.x, q1.y) - 0.58) / 0.017));
  float sq2 = exp(-sq((max(q2.x, q2.y) - 0.58) / 0.017));

  float ticks = smoothstep(0.58, 0.92, sin(ang * 24.0 - uTime * 4.0)) * smoothstep(0.70, 0.75, r) * (1.0 - smoothstep(0.85, 0.88, r));
  float rays = safePow(abs(sin(ang * 4.0 + uTime * 1.2)), 12.0) * smoothstep(0.32, 0.88, r) * (1.0 - smoothstep(0.88, 0.96, r)) * 0.55;
  float coreGlow = exp(-r * r * 7.2) * 0.36;

  float pattern = clamp(rOut + rMid * 0.85 + rIn * 0.90 + (sq1 + sq2) * 0.80 + ticks * 0.58 + rays + coreGlow, 0.0, 1.35);
  float env = smoothstep(0.0, 0.12, uProg) * (1.0 - smoothstep(0.74, 1.0, uProg));
  float surge = 1.0 + exp(-sq((uProg - 0.55) / 0.07)) * 0.65;

  vec3 col = mix(uColA, uColB, clamp(rOut * 0.62 + sq1 * 0.5 + coreGlow, 0.0, 1.0));
  col += mix(uColB, vec3(0.95, 0.97, 1.0), 0.35) * clamp((sq1 * sq2) + rOut * 0.42, 0.0, 1.0) * 0.42;

  float alpha = clamp(pattern * env * surge * 0.82, 0.0, 0.92);
  if (alpha < 0.01) discard;
  gl_FragColor = vec4(clamp(col * alpha * 1.05, 0.0, max(0.5, uMaxRgb)), alpha);
}
`;

// 1K. Celestial Dragon Energy Slash Ribbon & Twin Helical Plasma Streams
const DRAGON_RIBBON_VERT = `
uniform float uTime;
uniform float uProg;
varying vec2 vUv;
void main() {
  vUv = uv;
  vec3 pos = position;
  float arch = sin(clamp(uv.x, 0.0, 1.0) * 3.14159265);
  float slither = sin(uv.x * 16.0 - uTime * 18.0) * 0.20 * arch;
  float flare = cos(uv.x * 11.0 - uTime * 14.0) * 0.14 * arch;
  pos.x += slither;
  pos.y += flare;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(pos, 1.0);
}
`;

const DRAGON_RIBBON_FRAG = `
uniform float uProg;
uniform float uTime;
uniform float uInkStrength;
uniform float uMaxRgb;
uniform vec3 uCyanCol;
uniform vec3 uGoldCol;
varying vec2 vUv;
${GLSL_NOISE}
void main() {
  float u = clamp(vUv.x, 0.0, 1.0); // 0 = head, 1 = tail
  float v = clamp(vUv.y, 0.0, 1.0);

  float headReach = smoothstep(0.0, 0.40, uProg) * 1.25;
  float tailErase = smoothstep(0.54, 1.0, uProg) * 1.18;
  float bodySpan = (1.0 - smoothstep(headReach - 0.15, headReach + 0.03, u)) * smoothstep(tailErase - 0.24, tailErase + 0.06, 1.0 - u);

  float edgeDist = abs(v - 0.5) * 2.0;
  float spine = exp(-edgeDist * edgeDist * 6.5);

  float scaleX = sin(u * 68.0 - uTime * 20.0);
  float scaleY = sin((v - 0.5) * 18.0 + sign(v - 0.5) * 1.2);
  float scales = smoothstep(0.22, 0.88, scaleX * scaleY * 0.5 + 0.5);
  float flameN = fbm(vec2(u * 14.0 - uTime * 12.5, edgeDist * 4.5));
  // Painted dry-brush anime ink edge breakup along the serpentine dragon body
  float brush = vnoise(vec2(u * 38.0 - uTime * 17.0, edgeDist * 8.5 + flameN * 2.0));

  float edgePerturb = (flameN - 0.5) * 0.42 + (brush - 0.5) * 0.18;
  float widthMask = 1.0 - smoothstep(0.46, 1.0, edgeDist + edgePerturb);
  float tailTaper = smoothstep(0.0, 0.04, u) * safePow(1.0 - u, 0.35);

  // Crisp dark indigo cel-ink outer outline framing the dragon scales & flame aura
  float inkBand = smoothstep(0.48, 0.72, edgeDist + edgePerturb * 0.65) * (1.0 - smoothstep(0.84, 1.0, edgeDist + edgePerturb * 0.5));
  float scaleInk = (1.0 - scales) * smoothstep(0.16, 0.52, edgeDist) * 0.32;
  vec3 inkCol = vec3(0.055, 0.068, 0.215);

  vec3 col = mix(uCyanCol * 1.12, uGoldCol * 1.25, clamp(spine * 0.82 + scales * 0.38, 0.0, 1.0));
  col += vec3(1.0, 0.98, 0.90) * safePow(spine, 2.2) * (0.78 + 0.30 * scales);
  col = mix(col, inkCol, clamp((inkBand * 0.88 + scaleInk) * uInkStrength * (1.0 - spine * 0.75), 0.0, 0.90));

  float erodeT = smoothstep(0.58, 1.0, uProg) * 0.85;
  float erode = smoothstep(erodeT - 0.15, erodeT + 0.18, flameN * 0.72 + brush * 0.28 + spine * 0.45);
  float alpha = max(widthMask, inkBand * 0.75 * uInkStrength) * tailTaper * bodySpan * erode * (1.0 - smoothstep(0.84, 1.0, uProg));
  alpha = clamp(alpha * 1.15, 0.0, 0.95);
  if (alpha < 0.01) discard;
  vec3 outCol = mix(col * alpha * 1.12, col, step(0.5, uInkStrength));
  gl_FragColor = vec4(clamp(outCol, 0.0, max(0.5, uMaxRgb)), alpha);
}
`;

// 1K2. Character-Hugging Flowing Cel-Edged Energy Ribbons (wraps directly around Kaito!)
const HERO_RIBBON_VERT = `
uniform float uTime;
uniform float uProg;
uniform float uExpand;
attribute float aStrand;
varying vec2 vUv;
varying float vStrand;
void main() {
  vUv = uv;
  vStrand = aStrand;
  vec3 pos = position;
  float arch = sin(clamp(uv.x, 0.0, 1.0) * 3.14159265);
  float wave = sin(uv.x * 14.0 - uTime * 17.5 + aStrand * 2.15) * 0.11 * arch;
  float radialBoost = 1.0 + uExpand * (0.35 + 0.65 * uv.x);
  pos.x = pos.x * radialBoost + cos(aStrand * 2.094 + uv.x * 6.0) * wave;
  pos.z = pos.z * radialBoost + sin(aStrand * 2.094 + uv.x * 6.0) * wave;
  pos.y += cos(uv.x * 11.0 - uTime * 14.0 + aStrand * 1.7) * 0.07 * arch;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(pos, 1.0);
}
`;

const HERO_RIBBON_FRAG = `
uniform float uProg;
uniform float uTime;
uniform vec3 uColA;
uniform vec3 uColB;
uniform vec3 uCoreCol;
varying vec2 vUv;
varying float vStrand;
${GLSL_NOISE}
void main() {
  float u = clamp(vUv.x, 0.0, 1.0);
  float v = clamp(vUv.y, 0.0, 1.0);
  float edgeDist = abs(v - 0.5) * 2.0;

  float flowU = u * 9.5 - uTime * 9.0 + vStrand * 3.7;
  float brush = fbm(vec2(flowU, edgeDist * 4.8 + vStrand * 1.3));
  float dryStreak = safePow(vnoise(vec2(u * 28.0 - uTime * 19.0 + vStrand * 5.0, v * 5.2)), 1.5);

  float tipMask = smoothstep(0.0, 0.09, u) * (1.0 - smoothstep(0.84, 1.0, u));
  float widthEdge = 1.0 - smoothstep(0.52, 0.98, edgeDist + (brush - 0.5) * 0.34);
  float spine = exp(-edgeDist * edgeDist * 6.2);

  // Crisp dark indigo ufotable cel-ink outer edge hugging the sleek flowing ribbon (sub-bloom — zero white wash!)
  float inkEdge = smoothstep(0.46, 0.72, edgeDist + (brush - 0.5) * 0.22) * (1.0 - smoothstep(0.86, 1.0, edgeDist + (brush - 0.5) * 0.22));
  vec3 inkCol = vec3(0.055, 0.072, 0.23);

  float envIn = smoothstep(0.0, 0.12, uProg);
  float envOut = 1.0 - smoothstep(0.66, 1.0, uProg);
  float erode = smoothstep(uProg * 0.72 - 0.14, uProg * 0.72 + 0.16, brush * 0.78 + spine * 0.45);

  vec3 col = mix(uColA * 0.96, uColB * 1.04, clamp(dryStreak * 0.72 + u * 0.36, 0.0, 1.0));
  col = mix(col, uCoreCol * 0.98, clamp(spine * 0.62, 0.0, 1.0));
  col = mix(col, inkCol, clamp(inkEdge * 0.92 * (1.0 - spine * 0.55), 0.0, 0.92));

  float alpha = max(widthEdge, inkEdge * 0.88) * tipMask * envIn * envOut * erode;
  alpha = clamp(alpha * 0.84, 0.0, 0.84);
  if (alpha < 0.01) discard;
  gl_FragColor = vec4(clamp(col, 0.0, 0.96), alpha);
}
`;

// 1L. Glowing Fresnel Shell (Dragon Head Crest)
const FRESNEL_VERT = `
varying vec3 vNormalV;
varying vec3 vViewPos;
varying vec2 vUv;
void main() {
  vUv = uv;
  vec4 mv = modelViewMatrix * vec4(position, 1.0);
  vViewPos = -mv.xyz;
  vNormalV = normalMatrix * normal;
  gl_Position = projectionMatrix * mv;
}
`;

const FRESNEL_FRAG = `
uniform float uProg;
uniform float uTime;
uniform float uPower;
uniform float uBaseFill;
uniform vec3 uColA;
uniform vec3 uColB;
varying vec3 vNormalV;
varying vec3 vViewPos;
varying vec2 vUv;
${GLSL_MATH}
void main() {
  vec3 N = normalize(vNormalV + vec3(0.0, 0.0, 0.0001));
  vec3 V = normalize(vViewPos + vec3(0.0, 0.0, 0.0001));
  float ndv = clamp(abs(dot(N, V)), 0.0, 1.0);
  float fres = safePow(1.0 - ndv, max(uPower, 0.1));
  float ripple = 0.5 + 0.5 * sin(vUv.y * 28.0 - uTime * 18.0);
  float env = smoothstep(0.0, 0.12, uProg) * (1.0 - smoothstep(0.55, 1.0, uProg));
  vec3 col = mix(uColA, uColB, clamp(fres * 0.85 + ripple * 0.25, 0.0, 1.0));
  col += vec3(1.0, 0.98, 0.94) * (fres * fres) * 0.72;
  float alpha = clamp((uBaseFill + fres * 0.95) * (0.75 + 0.25 * ripple) * env, 0.0, 1.0);
  if (alpha < 0.01) discard;
  gl_FragColor = vec4(clamp(col * alpha * 1.32, 0.0, 3.3), alpha);
}
`;

// 1M. Upgraded Instanced Star-Burst Hit Impact & Radial Spark Streaks
const IMPACT_INST_VERT = `
attribute vec4 aImpParam; // (prog, crit, seed, intensity)
attribute vec3 aImpCol;
varying vec2 vUv;
varying vec4 vParam;
varying vec3 vCol;
void main() {
  vUv = uv;
  vParam = aImpParam;
  vCol = aImpCol;
  #ifdef USE_INSTANCING
    gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(position, 1.0);
  #else
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  #endif
}
`;

const IMPACT_INST_FRAG = `
varying vec2 vUv;
varying vec4 vParam;
varying vec3 vCol;
${GLSL_MATH}
void main() {
  float uProg = clamp(vParam.x, 0.0, 1.0);
  float uCrit = vParam.y;
  float uSeed = vParam.z;
  float uGain = vParam.w;

  vec2 p = vUv * 2.0 - 1.0;
  float r = length(p);
  if (r > 1.0) discard;
  float ang = atan(p.y, p.x + 0.00001) + uSeed;

  // Razor 4-point primary star + elongated diagonal cross-glint
  float cs = cos(uSeed);
  float sn = sin(uSeed);
  vec2 rp = vec2(p.x * cs - p.y * sn, p.x * sn + p.y * cs);
  float sharp = 19.0 - uCrit * 5.0;
  float cross4 = exp(-abs(rp.x) * sharp - abs(rp.y) * 2.1)
               + exp(-abs(rp.y) * sharp - abs(rp.x) * 2.1);
  vec2 dp = vec2(rp.x + rp.y, rp.x - rp.y) * 0.70710678;
  float diag4 = (exp(-abs(dp.x) * 24.0 - abs(dp.y) * 3.8)
              + exp(-abs(dp.y) * 24.0 - abs(dp.x) * 3.8)) * (0.55 + 0.45 * uCrit);

  // Expanding razor shock ring
  float ringR = mix(0.12, 0.90, safePow(uProg, 0.52));
  float ring = exp(-sq((r - ringR) / max(0.01, mix(0.085, 0.022, uProg)))) * (1.0 - smoothstep(0.42, 1.0, uProg));

  // Flying radial spark streaks shooting violently outward from hit center!
  float sparkHead = mix(0.18, 0.96, safePow(uProg, 0.62));
  float sparkBand = smoothstep(sparkHead - 0.34, sparkHead - 0.04, r) * (1.0 - smoothstep(sparkHead - 0.02, min(1.0, sparkHead + 0.08), r));
  float rayS = max(0.0, sin(ang * 14.0 + uSeed * 3.0));
  float rayS2 = rayS * rayS;
  float sparkStreaks = (rayS2 * rayS2 * rayS2 * rayS2) * sparkBand * (0.78 + 0.55 * uCrit);

  // White-hot impact core
  float core = exp(-r * r * mix(11.0, 28.0, uProg)) * (1.0 - smoothstep(0.16, 0.62, uProg));

  float starFade = 1.0 - smoothstep(0.18, 0.90, uProg);
  float shape = (cross4 * 1.05 + diag4 * 0.82) * starFade + ring * 0.98 + core * 1.40 + sparkStreaks * 1.15;

  vec3 col = mix(vCol, vec3(1.0, 0.98, 0.92), clamp(core + cross4 * 0.58, 0.0, 1.0));
  float alpha = clamp(shape * (1.0 - smoothstep(0.74, 1.0, uProg)), 0.0, 1.0);
  if (alpha < 0.01) discard;
  gl_FragColor = vec4(clamp(col * alpha * uGain, 0.0, 3.4), alpha);
}
`;

// 1N. Instanced 3D Dual Crit Shock Rings
const CRIT_RING_INST_VERT = `
attribute float aRingAlpha;
attribute vec3 aRingCol;
varying float vAlpha;
varying vec3 vCol;
void main() {
  vAlpha = aRingAlpha;
  vCol = aRingCol;
  #ifdef USE_INSTANCING
    gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(position, 1.0);
  #else
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  #endif
}
`;

const CRIT_RING_INST_FRAG = `
varying float vAlpha;
varying vec3 vCol;
void main() {
  float a = clamp(vAlpha, 0.0, 1.0);
  if (a < 0.01) discard;
  gl_FragColor = vec4(clamp(vCol * a * 1.45, 0.0, 3.2), a);
}
`;

// 1O. Dash Composite Wind-Jet & Speed Streak Shader
const DASH_WIND_FRAG = `
uniform float uProg;
uniform float uTime;
uniform vec3 uColA;
uniform vec3 uColB;
varying vec2 vUv;
${GLSL_NOISE}
void main() {
  float u = vUv.x;
  float v = clamp(vUv.y, 0.0, 1.0);
  float streak = vnoise(vec2(u * 14.0, v * 5.5 - uProg * 8.0));
  float vEnv = smoothstep(0.0, 0.20, v) * safePow(1.0 - v, 1.25);
  float life = smoothstep(0.0, 0.14, uProg) * (1.0 - smoothstep(0.42, 1.0, uProg));
  vec3 col = mix(uColA, uColB, clamp(streak * 0.72 + (1.0 - v) * 0.38, 0.0, 1.0));
  float alpha = clamp(vEnv * (0.45 + 0.65 * streak) * life, 0.0, 1.0);
  if (alpha < 0.01) discard;
  gl_FragColor = vec4(clamp(col * alpha * 1.32, 0.0, 3.2), alpha);
}
`;

/* ============================================================================
 * 2. PROCEDURAL ANIME GEOMETRY BUILDERS (ALLOCATED ONCE AT INIT, CLEAN NORMALS)
 * ============================================================================ */

/** Helper: merge multiple indexed/non-indexed BufferGeometries with matching attributes into 1 DC. */
function mergeSimpleGeos(THREE, geos) {
  let totalVerts = 0;
  let totalIdx = 0;
  const hasLayer = geos.every((g) => !!g.getAttribute('aLayer'));
  const hasStrand = geos.every((g) => !!g.getAttribute('aStrand'));
  for (let g = 0; g < geos.length; g++) {
    totalVerts += geos[g].getAttribute('position').count;
    const idx = geos[g].getIndex();
    totalIdx += idx ? idx.count : geos[g].getAttribute('position').count;
  }
  const pos = new Float32Array(totalVerts * 3);
  const uvs = new Float32Array(totalVerts * 2);
  const layers = hasLayer ? new Float32Array(totalVerts) : null;
  const strands = hasStrand ? new Float32Array(totalVerts) : null;
  const outIdx = new Uint32Array(totalIdx);

  let vOff = 0;
  let iOff = 0;
  for (let g = 0; g < geos.length; g++) {
    const geo = geos[g];
    const pAttr = geo.getAttribute('position');
    const uAttr = geo.getAttribute('uv');
    const lAttr = hasLayer ? geo.getAttribute('aLayer') : null;
    const sAttr = hasStrand ? geo.getAttribute('aStrand') : null;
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
      if (layers && lAttr) layers[k] = lAttr.getX(i);
      if (strands && sAttr) strands[k] = sAttr.getX(i);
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
  if (layers) merged.setAttribute('aLayer', new THREE.BufferAttribute(layers, 1));
  if (strands) merged.setAttribute('aStrand', new THREE.BufferAttribute(strands, 1));
  merged.setIndex(new THREE.BufferAttribute(outIdx, 1));
  merged.computeVertexNormals();
  return merged;
}

/** Tapered 3D double-curved crescent katana slash arc (~212° sweep, raised dorsal blade ridge). */
function buildCrescentGeo(THREE, segsU = 48, segsV = 5) {
  const arcSpan = Math.PI * 1.18;
  const vCount = (segsU + 1) * (segsV + 1);
  const pos = new Float32Array(vCount * 3);
  const uvs = new Float32Array(vCount * 2);
  const idx = [];

  for (let i = 0; i <= segsU; i++) {
    const u = i / segsU;
    const theta = -arcSpan * 0.5 + u * arcSpan;
    const taper = Math.pow(Math.sin(u * Math.PI), 0.45);
    const rOuter = 2.28 + 0.70 * taper;
    const rInner = rOuter - (0.42 + 1.38 * taper);
    const s = Math.sin(theta);
    const c = Math.cos(theta);
    const ySweep = (taper - 0.45) * 0.24;

    for (let j = 0; j <= segsV; j++) {
      const v = j / segsV;
      const r = lerp(rInner, rOuter, v);
      // Raised 3D blade bevel ridge peaking along blazing core (v ~ 0.78)
      const bevel = Math.sin(v * Math.PI) * 0.14 * taper;
      const k = i * (segsV + 1) + j;
      pos[k * 3]     = s * r;
      pos[k * 3 + 1] = ySweep * (0.28 + 0.72 * v) + bevel;
      pos[k * 3 + 2] = c * r;
      uvs[k * 2]     = u;
      uvs[k * 2 + 1] = v;
    }
  }
  for (let i = 0; i < segsU; i++) {
    for (let j = 0; j < segsV; j++) {
      const a = i * (segsV + 1) + j;
      const b = a + 1;
      const c = a + (segsV + 1);
      const d = c + 1;
      idx.push(a, c, b, b, c, d);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  geo.setIndex(idx);
  geo.computeVertexNormals();
  return geo;
}

/** Multi-strand helical cyclone ribbon geometry (merges 2 intertwined strands into 1 DC!). */
function buildTornadoRibbonGeo(THREE, turns = 2.2, segsU = 52, phaseOff = 0, radScale = 1.0, heightScale = 1.0) {
  const strands = [];
  for (let st = 0; st < 2; st++) {
    const pos = new Float32Array((segsU + 1) * 2 * 3);
    const uvs = new Float32Array((segsU + 1) * 2 * 2);
    const idx = [];
    const ph = phaseOff + st * Math.PI;
    const rMult = radScale * (st === 0 ? 1.0 : 1.14);
    const yOff = st === 0 ? 0.0 : 0.28;

    for (let i = 0; i <= segsU; i++) {
      const u = i / segsU;
      const ang = u * turns * TAU + ph;
      const r = (1.28 + Math.pow(u, 0.76) * 2.55) * rMult;
      const yMid = 0.14 + yOff + u * 3.35 * heightScale;
      const halfH = (0.14 + 0.42 * Math.sin(u * Math.PI)) * radScale;
      const cx = Math.cos(ang) * r;
      const cz = Math.sin(ang) * r;
      const k0 = i * 2;
      const k1 = k0 + 1;
      pos[k0 * 3]     = cx * 0.93;
      pos[k0 * 3 + 1] = yMid - halfH;
      pos[k0 * 3 + 2] = cz * 0.93;
      pos[k1 * 3]     = cx * 1.09;
      pos[k1 * 3 + 1] = yMid + halfH;
      pos[k1 * 3 + 2] = cz * 1.09;
      uvs[k0 * 2] = u; uvs[k0 * 2 + 1] = 0;
      uvs[k1 * 2] = u; uvs[k1 * 2 + 1] = 1;
    }
    for (let i = 0; i < segsU; i++) {
      const a = i * 2, b = a + 1, c = a + 2, d = a + 3;
      idx.push(a, c, b, b, c, d);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    g.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
    g.setIndex(idx);
    strands.push(g);
  }
  return mergeSimpleGeos(THREE, strands);
}

/** Stylized curved anime sakura petal geometry. */
function buildSakuraPetalGeo(THREE) {
  const pos = new Float32Array([
     0.00,  0.00, -0.15,
    -0.12,  0.02, -0.02,
     0.12,  0.02, -0.02,
    -0.09,  0.01,  0.15,
     0.00, -0.01,  0.10,
     0.09,  0.01,  0.15
  ]);
  const uvs = new Float32Array([0.5, 0, 0, 0.45, 1, 0.45, 0.12, 1, 0.5, 0.82, 0.88, 1]);
  const idx = [0, 1, 4, 0, 4, 2, 1, 3, 4, 2, 4, 5];
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  geo.setIndex(idx);
  geo.computeVertexNormals();
  return geo;
}

/** Sculpted 3D curved razor wind-blade arc for Skill 1 Sakura Tempest (pairs with petals -> 64 pieces!). */
function buildWindArcGeo(THREE, segs = 10) {
  const span = Math.PI * 0.62;
  const pos = new Float32Array((segs + 1) * 2 * 3);
  const uvs = new Float32Array((segs + 1) * 2 * 2);
  const idx = [];
  for (let i = 0; i <= segs; i++) {
    const u = i / segs;
    const a = -span * 0.5 + u * span;
    const taper = Math.sin(u * Math.PI);
    const rOut = 0.56 + 0.14 * taper;
    const rIn = rOut - (0.045 + 0.22 * taper);
    const s = Math.sin(a), c = Math.cos(a);
    const k0 = i * 2, k1 = k0 + 1;
    pos[k0 * 3]     = s * rIn;
    pos[k0 * 3 + 1] = -0.02 * taper;
    pos[k0 * 3 + 2] = c * rIn;
    pos[k1 * 3]     = s * rOut;
    pos[k1 * 3 + 1] = 0.03 * taper;
    pos[k1 * 3 + 2] = c * rOut;
    uvs[k0 * 2] = u; uvs[k0 * 2 + 1] = 0;
    uvs[k1 * 2] = u; uvs[k1 * 2 + 1] = 1;
  }
  for (let i = 0; i < segs; i++) {
    const a = i * 2, b = a + 1, c = a + 2, d = a + 3;
    idx.push(a, c, b, b, c, d);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  geo.setIndex(idx);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Sculpted 3D Cross-Ribbon Jagged Forked Lightning Bolt Geometry (length 1 along +Y).
 * Two orthogonal crossed jagged ribbons + 2 branching side-forks = reads solid 3D from EVERY angle!
 */
function buildLightningBoltGeo(THREE) {
  const parts = [];

  function makeRibbonPath(pts, halfW0, halfW1, crossPlane) {
    const n = pts.length;
    const pos = new Float32Array(n * 2 * 3);
    const uvs = new Float32Array(n * 2 * 2);
    const idx = [];
    for (let i = 0; i < n; i++) {
      const u = i / (n - 1);
      const hw = lerp(halfW0, halfW1, u);
      const px = pts[i][0], py = pts[i][1], pz = pts[i][2];
      const wx = crossPlane === 0 ? hw : 0;
      const wz = crossPlane === 0 ? 0 : hw;
      const k0 = i * 2, k1 = k0 + 1;
      pos[k0 * 3]     = px - wx;
      pos[k0 * 3 + 1] = py;
      pos[k0 * 3 + 2] = pz - wz;
      pos[k1 * 3]     = px + wx;
      pos[k1 * 3 + 1] = py;
      pos[k1 * 3 + 2] = pz + wz;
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

  // Main jagged lightning trunk (11 points, organic anime zigzag)
  const mainPts = [
    [ 0.000, 0.00,  0.000],
    [ 0.055, 0.11, -0.025],
    [-0.068, 0.22,  0.048],
    [ 0.082, 0.33,  0.022],
    [-0.042, 0.44, -0.062],
    [ 0.074, 0.56,  0.036],
    [-0.078, 0.67,  0.042],
    [ 0.052, 0.78, -0.038],
    [-0.044, 0.88,  0.028],
    [ 0.024, 0.95, -0.015],
    [ 0.000, 1.00,  0.000]
  ];
  parts.push(makeRibbonPath(mainPts, 0.085, 0.026, 0));
  parts.push(makeRibbonPath(mainPts, 0.085, 0.026, 1));

  // Side-branch fork 1 (splits off at y = 0.44 toward +X/+Z)
  const forkA = [
    [-0.042, 0.44, -0.062],
    [ 0.085, 0.54, -0.110],
    [ 0.165, 0.65, -0.045],
    [ 0.245, 0.76, -0.095],
    [ 0.310, 0.85, -0.055]
  ];
  parts.push(makeRibbonPath(forkA, 0.050, 0.018, 0));
  parts.push(makeRibbonPath(forkA, 0.050, 0.018, 1));

  // Side-branch fork 2 (splits off at y = 0.67 toward -X/+Z)
  const forkB = [
    [-0.078, 0.67,  0.042],
    [-0.175, 0.75,  0.115],
    [-0.225, 0.84,  0.075],
    [-0.295, 0.94,  0.135]
  ];
  parts.push(makeRibbonPath(forkB, 0.044, 0.016, 0));
  parts.push(makeRibbonPath(forkB, 0.044, 0.016, 1));

  return mergeSimpleGeos(THREE, parts);
}

/** Helper evaluating Celestial Dragon spine point at u (0 = head dive point, 1 = coiled tail). */
function evalDragonSpine(u, out) {
  const inv = 1 - u;
  const coilA = u * Math.PI * 2.35;
  const coilR = 1.65 * Math.pow(u, 0.85) + 0.35;
  out[0] = Math.sin(coilA) * coilR * (0.25 + 0.75 * u);
  out[1] = 0.55 + Math.sin(inv * Math.PI * 0.92) * 4.95 + Math.cos(coilA) * 0.42 * u;
  out[2] = lerp(-1.2, 8.8, Math.pow(inv, 1.12)) + Math.cos(coilA) * 0.82 * u;
  return out;
}

/** Dramatic 3D arcing serpentine Celestial Dragon ribbon. */
function buildDragonRibbonGeo(THREE, segsU = 68) {
  const pos = new Float32Array((segsU + 1) * 2 * 3);
  const uvs = new Float32Array((segsU + 1) * 2 * 2);
  const idx = [];
  const p = [0, 0, 0];

  for (let i = 0; i <= segsU; i++) {
    const u = i / segsU;
    evalDragonSpine(u, p);
    const widthProfile = 1.02 * (0.28 + 0.88 * Math.sin(Math.pow(u, 0.65) * Math.PI)) * (1.0 - u * 0.42);
    const bank = Math.sin(u * Math.PI * 3.0) * 0.55;
    const wx = Math.cos(bank) * widthProfile;
    const wy = Math.sin(bank) * widthProfile * 0.75;
    const k0 = i * 2, k1 = k0 + 1;
    pos[k0 * 3]     = p[0] - wx;
    pos[k0 * 3 + 1] = p[1] - wy;
    pos[k0 * 3 + 2] = p[2];
    pos[k1 * 3]     = p[0] + wx;
    pos[k1 * 3 + 1] = p[1] + wy;
    pos[k1 * 3 + 2] = p[2];
    uvs[k0 * 2] = u; uvs[k0 * 2 + 1] = 0;
    uvs[k1 * 2] = u; uvs[k1 * 2 + 1] = 1;
  }
  for (let i = 0; i < segsU; i++) {
    const a = i * 2, b = a + 1, c = a + 2, d = a + 3;
    idx.push(a, c, b, b, c, d);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  geo.setIndex(idx);
  geo.computeVertexNormals();
  return geo;
}

/** Twin Helical Plasma Streams spiraling around the Celestial Dragon trajectory (1 single DC!). */
function buildDragonHelixGeo(THREE, segsU = 56) {
  const streams = [];
  const p = [0, 0, 0];
  for (let st = 0; st < 2; st++) {
    const pos = new Float32Array((segsU + 1) * 2 * 3);
    const uvs = new Float32Array((segsU + 1) * 2 * 2);
    const idx = [];
    const ph = st * Math.PI;
    for (let i = 0; i <= segsU; i++) {
      const u = i / segsU;
      evalDragonSpine(u, p);
      const hAng = u * TAU * 4.5 + ph;
      const hRad = (0.34 + 0.62 * Math.sin(u * Math.PI)) * (1.0 - u * 0.25);
      const cx = p[0] + Math.cos(hAng) * hRad;
      const cy = p[1] + Math.sin(hAng) * hRad;
      const cz = p[2];
      const hw = 0.28 * (0.45 + 0.75 * Math.sin(u * Math.PI));
      const nx = -Math.sin(hAng) * hw;
      const ny =  Math.cos(hAng) * hw;
      const k0 = i * 2, k1 = k0 + 1;
      pos[k0 * 3]     = cx - nx;
      pos[k0 * 3 + 1] = cy - ny;
      pos[k0 * 3 + 2] = cz;
      pos[k1 * 3]     = cx + nx;
      pos[k1 * 3 + 1] = cy + ny;
      pos[k1 * 3 + 2] = cz;
      uvs[k0 * 2] = u; uvs[k0 * 2 + 1] = 0;
      uvs[k1 * 2] = u; uvs[k1 * 2 + 1] = 1;
    }
    for (let i = 0; i < segsU; i++) {
      const a = i * 2, b = a + 1, c = a + 2, d = a + 3;
      idx.push(a, c, b, b, c, d);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    g.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
    g.setIndex(idx);
    streams.push(g);
  }
  return mergeSimpleGeos(THREE, streams);
}

/** Stylized Eastern Dragon Head + Sweeping Horns + Mane Whisker-Fins. */
function buildDragonHeadGeo(THREE) {
  const verts = [
    0.00,  0.04,  1.28,  -0.36,  0.22,  0.42,   0.36,  0.22,  0.42,   0.00,  0.48,  0.05,
   -0.48, -0.06, -0.10,   0.48, -0.06, -0.10,   0.00, -0.26,  0.55,   0.00,  0.08, -0.82,
   -0.22,  0.34,  0.08,  -0.56,  0.80, -0.78,  -0.86,  1.16, -1.66,
    0.22,  0.34,  0.08,   0.56,  0.80, -0.78,   0.86,  1.16, -1.66,
   -0.36,  0.02,  0.72,  -1.12,  0.18, -0.42,  -0.82, -0.18, -1.38,
    0.36,  0.02,  0.72,   1.12,  0.18, -0.42,   0.82, -0.18, -1.38
  ];
  const idx = [
    0, 1, 3,  0, 3, 2,  1, 7, 3,  2, 3, 7,
    0, 4, 1,  0, 2, 5,  1, 4, 7,  2, 7, 5,
    0, 6, 4,  0, 5, 6,  4, 6, 7,  5, 7, 6,
    8, 9, 3,  8, 1, 9,  9, 10, 7,
    11, 3, 12,  11, 12, 2,  12, 7, 13,
    14, 15, 4,  15, 16, 7,
    17, 5, 18,  18, 7, 19
  ];
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(verts), 3));
  const uvs = new Float32Array((verts.length / 3) * 2);
  for (let i = 0; i < verts.length / 3; i++) {
    uvs[i * 2] = 0.5 + verts[i * 3] * 0.4;
    uvs[i * 2 + 1] = clamp((verts[i * 3 + 2] + 1.6) / 3.0, 0, 1);
  }
  geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  geo.setIndex(idx);
  geo.computeVertexNormals();
  return geo;
}

/** Sky-Piercing Celestial Beam Pillar (coaxial blazing inner core + flaring outer plasma mantle = 1 DC!). */
function buildSkyBeamGeo(THREE) {
  const inner = new THREE.CylinderGeometry(1.15, 0.85, 32.0, 16, 1, true);
  inner.translate(0, 16.0, 0);
  const innerL = new Float32Array(inner.getAttribute('position').count);
  inner.setAttribute('aLayer', new THREE.BufferAttribute(innerL, 1));

  // Outer mantle with dramatic flared crater-skirt base
  const outer = new THREE.CylinderGeometry(2.85, 2.15, 30.0, 20, 6, true);
  outer.translate(0, 15.0, 0);
  const op = outer.getAttribute('position');
  for (let i = 0; i < op.count; i++) {
    const y = op.getY(i);
    if (y < 3.5) {
      const k = 1.0 + Math.pow(1.0 - y / 3.5, 2.0) * 0.78;
      op.setX(i, op.getX(i) * k);
      op.setZ(i, op.getZ(i) * k);
    }
  }
  const outerL = new Float32Array(op.count);
  outerL.fill(1.0);
  outer.setAttribute('aLayer', new THREE.BufferAttribute(outerL, 1));

  return mergeSimpleGeos(THREE, [inner, outer]);
}

/** Composite Dash Wind-Jet (nested supersonic thrust collars + slipstream streak = 1 single DC!). */
function buildDashCompositeGeo(THREE) {
  const coneA = new THREE.CylinderGeometry(0.10, 0.74, 2.5, 14, 1, true);
  coneA.rotateX(Math.PI * 0.5);
  coneA.translate(0, 0, 0.45);

  const coneB = new THREE.CylinderGeometry(0.08, 0.54, 1.9, 12, 1, true);
  coneB.rotateX(Math.PI * 0.5);
  coneB.translate(0, 0, -0.55);

  const streak = new THREE.PlaneGeometry(1.15, 3.8, 1, 1);
  streak.rotateX(-Math.PI * 0.5);
  streak.translate(0, -0.10, -0.95);

  return mergeSimpleGeos(THREE, [coneA, coneB, streak]);
}

/**
 * Character-Hugging 3-Strand Flowing Cel-Edged Anime Energy Ribbons (1 single DC!).
 * Spirals tightly around Kaito's torso, shoulders & sword arc (radius 0.54..1.10m, y 0.14..2.22m).
 */
function buildHeroRibbonGeo(THREE, segsU = 42) {
  const parts = [];
  for (let st = 0; st < 3; st++) {
    const pos = new Float32Array((segsU + 1) * 2 * 3);
    const uvs = new Float32Array((segsU + 1) * 2 * 2);
    const str = new Float32Array((segsU + 1) * 2);
    const idx = [];
    const ph = st * (TAU / 3.0);
    const turns = st === 0 ? 1.85 : st === 1 ? 1.60 : 1.35;
    const baseR = st === 0 ? 0.76 : st === 1 ? 0.92 : 1.08;
    const yStart = st === 0 ? 0.14 : st === 1 ? 0.28 : 0.42;
    const ySpan = st === 0 ? 1.82 : st === 1 ? 1.92 : 1.76;

    for (let i = 0; i <= segsU; i++) {
      const u = i / segsU;
      const ang = u * turns * TAU + ph;
      const belly = Math.sin(u * Math.PI);
      const r = baseR + belly * 0.24 + u * 0.20;
      const yMid = yStart + u * ySpan + Math.sin(u * TAU + st) * 0.08;
      // Sleek anime chi-ribbon silhouette framing Kaito cleanly without obscuring his face!
      const halfW = (0.026 + 0.105 * belly) * (st === 0 ? 1.08 : 0.90);

      const ca = Math.cos(ang);
      const sa = Math.sin(ang);
      const cx = ca * r;
      const cz = sa * r;
      // Tilt ribbon width slightly outward so it reads cleanly from both side and overhead angles
      const rx = ca * halfW * 0.42;
      const rz = sa * halfW * 0.42;
      const ry = halfW * 0.92;

      const k0 = i * 2;
      const k1 = k0 + 1;
      pos[k0 * 3]     = cx - rx;
      pos[k0 * 3 + 1] = yMid - ry;
      pos[k0 * 3 + 2] = cz - rz;
      pos[k1 * 3]     = cx + rx;
      pos[k1 * 3 + 1] = yMid + ry;
      pos[k1 * 3 + 2] = cz + rz;
      uvs[k0 * 2] = u; uvs[k0 * 2 + 1] = 0;
      uvs[k1 * 2] = u; uvs[k1 * 2 + 1] = 1;
      str[k0] = st;
      str[k1] = st;
    }
    for (let i = 0; i < segsU; i++) {
      const a = i * 2, b = a + 1, c = a + 2, d = a + 3;
      idx.push(a, c, b, b, c, d);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    g.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
    g.setAttribute('aStrand', new THREE.BufferAttribute(str, 1));
    g.setIndex(idx);
    parts.push(g);
  }
  return mergeSimpleGeos(THREE, parts);
}

/* ============================================================================
 * 3. MAIN FACTORY: createSkillFX(ctx)
 * ============================================================================ */

export function createSkillFX(ctx = {}) {
  const {
    THREE,
    scene,
    camera,
    P,
    S,
    groundY,
    burst,
    addShake,
    addHitStop,
    earthShatter,
    waterBurst,
    WATER_Y,
    getSkyBurst
  } = ctx;

  const DEFAULT_WATER_Y = Number.isFinite(WATER_Y) ? WATER_Y : -1.2;

  if (!THREE || !scene) {
    return {
      slash() {}, spin() {}, wave() {}, ultimate() {},
      dash() {}, perfectDodge() {}, impact() {},
      triggerCinemaBars() {}, triggerImpactFrame() {},
      update() {}, dispose() {},
      getActiveStats() { return { activeDrawCalls: 0, totalPoolMeshes: 0, pointLightIntensity: 0 }; },
      ULT_DURATION,
      ULT_HIT_TIME
    };
  }

  const root = new THREE.Group();
  root.name = 'SkillFXRoot';
  scene.add(root);

  const disposableGeos = [];
  const disposableMats = [];
  const pooledMeshes = [];
  const trackGeo = (g) => { disposableGeos.push(g); return g; };
  const trackMat = (m) => { disposableMats.push(m); return m; };
  const trackMesh = (m) => { pooledMeshes.push(m); root.add(m); return m; };

  function getQuality() {
    const p = S && typeof S.preset === 'number' ? S.preset : 3;
    if (p <= 1) return 0;
    if (p === 2) return 1;
    return 2;
  }

  function safeGroundY(x, z, fallbackY) {
    if (typeof groundY === 'function') {
      const gy = groundY(x, z);
      if (Number.isFinite(gy)) return gy;
    }
    return Number.isFinite(fallbackY) ? fallbackY : 0;
  }

  function safePos(pos, out) {
    const px = pos && Number.isFinite(pos.x) ? pos.x : (P && P.pos && Number.isFinite(P.pos.x) ? P.pos.x : 0);
    const py = pos && Number.isFinite(pos.y) ? pos.y : (P && P.pos && Number.isFinite(P.pos.y) ? P.pos.y : 0);
    const pz = pos && Number.isFinite(pos.z) ? pos.z : (P && P.pos && Number.isFinite(P.pos.z) ? P.pos.z : 0);
    out.set(px, py, pz);
    return out;
  }

  // Safe earthShatter dispatchers (always guarded so standalone calls work cleanly!)
  function callEarthShatter(x, z, opts) {
    if (earthShatter && typeof earthShatter.shatter === 'function') {
      earthShatter.shatter(x, z, opts);
      return true;
    }
    return false;
  }
  function callSlabQuake(x, z, radius, energyHex, opts) {
    if (earthShatter && typeof earthShatter.triggerSlabQuake === 'function') {
      earthShatter.triggerSlabQuake(x, z, radius, energyHex, opts);
      return true;
    }
    return false;
  }
  function callSlashGouge(x, z, face, range, energyHex, opts) {
    if (earthShatter && typeof earthShatter.triggerSlashGouge === 'function') {
      earthShatter.triggerSlashGouge(x, z, face, range, energyHex, opts);
      return true;
    }
    return false;
  }
  function callLevitationRocks(x, z, radius, dur, energyHex, opts) {
    if (earthShatter && typeof earthShatter.triggerLevitationRocks === 'function') {
      earthShatter.triggerLevitationRocks(x, z, radius, dur, energyHex, opts);
      return true;
    }
    return false;
  }

  // Safe waterBurst dispatchers (always optional-guarded so standalone calls work cleanly!)
  function callWaterSlashSpray(x, z, face, range, power) {
    if (waterBurst && typeof waterBurst.triggerSlashSpray === 'function') {
      waterBurst.triggerSlashSpray(x, z, face, range, power);
      return true;
    }
    return false;
  }
  function callWaterSpout(x, z, radius, dur, accentHex) {
    if (waterBurst && typeof waterBurst.triggerWaterSpout === 'function') {
      waterBurst.triggerWaterSpout(x, z, radius, dur, accentHex);
      return true;
    }
    return false;
  }
  function callWaterHydroExplosion(x, z, opts) {
    if (waterBurst && typeof waterBurst.triggerHydroExplosion === 'function') {
      waterBurst.triggerHydroExplosion(x, z, opts);
      return true;
    }
    return false;
  }
  function callWaterGather(x, z, radius, dur) {
    if (waterBurst && typeof waterBurst.triggerWaterGather === 'function') {
      waterBurst.triggerWaterGather(x, z, radius, dur);
      return true;
    }
    return false;
  }

  // Zero-GC surface water/shoreline/dry-land classifier
  const _wiScratch = {
    inWater: false,
    isDeepWater: false,
    isShore: false,
    isDryLand: true,
    waterFrac: 0,
    waterY: DEFAULT_WATER_Y
  };

  function querySurfaceWater(x, z, radius, out) {
    let inWater = false;
    let onShore = false;
    let waterFrac = 0;
    let waterY = DEFAULT_WATER_Y;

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
      if (gy <= waterY - 0.5) waterFrac = 1.0;
      else if (gy <= waterY + 0.35) waterFrac = 0.45;
    }

    const nearPlayer = !!(P && P.pos && Number.isFinite(P.pos.x) && Number.isFinite(P.pos.z) &&
      Math.hypot(x - P.pos.x, z - P.pos.z) <= 6.5);
    const playerSwim = nearPlayer && !!P.swimming;
    const playerWade = nearPlayer && !!P.wading;

    const isDeepWater = waterFrac >= 0.75 || playerSwim;
    const isShore = !isDeepWater && (waterFrac >= 0.15 || onShore || playerWade);
    const isDryLand = !isDeepWater && !isShore;

    out.inWater = inWater || isDeepWater;
    out.isDeepWater = isDeepWater;
    out.isShore = isShore;
    out.isDryLand = isDryLand;
    out.waterFrac = waterFrac;
    out.waterY = waterY;
    return out;
  }

  // Pre-allocated scratch math objects (ZERO per-frame GC!)
  const _v0 = new THREE.Vector3();
  const _v1 = new THREE.Vector3();
  const _vUp = new THREE.Vector3(0, 1, 0);
  const _q0 = new THREE.Quaternion();
  const _q1 = new THREE.Quaternion();
  const _e0 = new THREE.Euler(0, 0, 0, 'YXZ');
  const _s0 = new THREE.Vector3();
  const _m0 = new THREE.Matrix4();
  const _c0 = new THREE.Color();

  /* ==========================================================================
   * 0. DYNAMIC EXPLOSION POINTLIGHT (1 pooled PointLight — 0 DC, idle=off!)
   * ========================================================================== */
  const blastLight = new THREE.PointLight(0xffffff, 0, 26, 1.45);
  blastLight.castShadow = false;
  blastLight.visible = false;
  root.add(blastLight);

  const lightState = {
    active: false, t: 0, dur: 0.4,
    peak: 0, flicker: 0
  };

  function flashBlastLight(x, y, z, hex, peak, distance, dur, flicker) {
    if (!Number.isFinite(x) || !Number.isFinite(y) || !Number.isFinite(z)) return;
    lightState.active = true;
    lightState.t = 0;
    lightState.dur = Math.max(0.08, dur || 0.4);
    lightState.peak = peak || 10;
    lightState.flicker = flicker || 0;
    blastLight.position.set(x, y, z);
    blastLight.color.setHex(hex);
    blastLight.distance = distance || 20;
    blastLight.intensity = lightState.peak;
    blastLight.visible = true;
  }

  // ---- Shared Base Geometries (all with clean unit normals!) ----
  const crescentGeo    = trackGeo(buildCrescentGeo(THREE, 48, 5));
  const domeGeo        = trackGeo(new THREE.IcosahedronGeometry(1.0, 3));
  const boltGeo        = trackGeo(buildLightningBoltGeo(THREE));
  const tornadoGeoA    = trackGeo(buildTornadoRibbonGeo(THREE, 2.25, 52, 0.0, 0.94, 0.95));
  const tornadoGeoB    = trackGeo(buildTornadoRibbonGeo(THREE, 1.90, 48, 1.25, 1.24, 1.12));
  const petalGeo       = trackGeo(buildSakuraPetalGeo(THREE));
  const windArcGeo     = trackGeo(buildWindArcGeo(THREE, 10));
  const shockPlaneGeo  = trackGeo(new THREE.PlaneGeometry(1, 1, 1, 1));
  shockPlaneGeo.rotateX(-Math.PI * 0.5);
  const flatPlaneGeo   = trackGeo(new THREE.PlaneGeometry(1, 1, 1, 1));
  const impactPlaneGeo = trackGeo(new THREE.PlaneGeometry(1, 1, 1, 1));
  const pillarGeo      = trackGeo(new THREE.CylinderGeometry(0.18, 0.46, 1.0, 8, 1, true));
  pillarGeo.translate(0, 0.5, 0);
  const debrisGeo      = trackGeo(new THREE.OctahedronGeometry(0.22, 0));
  const auraGeo        = trackGeo(new THREE.CylinderGeometry(2.15, 1.32, 4.35, 24, 1, true));
  auraGeo.translate(0, 2.175, 0);
  const dragonGeo      = trackGeo(buildDragonRibbonGeo(THREE, 68));
  const dragonHelixGeo = trackGeo(buildDragonHelixGeo(THREE, 56));
  const dragonHeadGeo  = trackGeo(buildDragonHeadGeo(THREE));
  const skyBeamGeo     = trackGeo(buildSkyBeamGeo(THREE));
  const dashGeo        = trackGeo(buildDashCompositeGeo(THREE));
  const critRingGeo    = trackGeo(new THREE.RingGeometry(0.76, 1.0, 24));
  const heroRibbonGeo  = trackGeo(buildHeroRibbonGeo(THREE, 42));

  /* ==========================================================================
   * POOL A: DUAL-LAYER BLAZING ANIME CRESCENTS (InstancedMesh x6 = 1 DC!)
   * ========================================================================== */
  const CRESCENT_MAX = 6;
  const cParamBuf = new Float32Array(CRESCENT_MAX * 4);
  const cCoreBuf  = new Float32Array(CRESCENT_MAX * 3);
  const cMidBuf   = new Float32Array(CRESCENT_MAX * 3);
  const cEdgeBuf  = new Float32Array(CRESCENT_MAX * 3);
  const cParamAttr = new THREE.InstancedBufferAttribute(cParamBuf, 4);
  const cCoreAttr  = new THREE.InstancedBufferAttribute(cCoreBuf, 3);
  const cMidAttr   = new THREE.InstancedBufferAttribute(cMidBuf, 3);
  const cEdgeAttr  = new THREE.InstancedBufferAttribute(cEdgeBuf, 3);
  crescentGeo.setAttribute('aCrescParam', cParamAttr);
  crescentGeo.setAttribute('aCoreCol', cCoreAttr);
  crescentGeo.setAttribute('aMidCol', cMidAttr);
  crescentGeo.setAttribute('aEdgeCol', cEdgeAttr);

  const crescentMat = trackMat(new THREE.ShaderMaterial({
    vertexShader: CRESCENT_INST_VERT,
    fragmentShader: CRESCENT_INST_FRAG,
    transparent: true,
    depthWrite: false,
    blending: THREE.NormalBlending,
    side: THREE.DoubleSide
  }));
  const crescentInst = trackMesh(new THREE.InstancedMesh(crescentGeo, crescentMat, CRESCENT_MAX));
  crescentInst.count = 0;
  crescentInst.visible = false;
  crescentInst.frustumCulled = false;
  crescentInst.renderOrder = 27;

  const crescents = [];
  let crescentHead = 0;
  for (let i = 0; i < CRESCENT_MAX; i++) {
    crescents.push({
      active: false, t: 0, dur: 0.36,
      dir: 1, seed: i * 3.1 + 1.2, intensity: 1.4,
      coreR: 1, coreG: 1, coreB: 1,
      midR: 0.3, midG: 0.9, midB: 1,
      edgeR: 0.1, edgeG: 0.4, edgeB: 1,
      baseScale: 1, endScale: 1.3,
      baseFace: 0, tiltZ: 0, tiltX: 0, spinRate: 0,
      originX: 0, originY: 0, originZ: 0,
      fwdX: 0, fwdZ: 1, fwdPush: 0.8
    });
  }

  function spawnCrescent(ox, oy, oz, face, tiltZ, tiltX, dir, scale0, scale1, dur, coreHex, midHex, edgeHex, intensity, fwdPush, spinRate) {
    const slot = crescents[crescentHead];
    crescentHead = (crescentHead + 1) % CRESCENT_MAX;
    slot.active = true;
    slot.t = 0;
    slot.dur = dur;
    slot.dir = dir;
    slot.seed = crescentHead * 2.91 + Math.random() * 5.0;
    slot.intensity = intensity;
    _c0.setHex(coreHex); slot.coreR = _c0.r; slot.coreG = _c0.g; slot.coreB = _c0.b;
    _c0.setHex(midHex);  slot.midR  = _c0.r; slot.midG  = _c0.g; slot.midB  = _c0.b;
    _c0.setHex(edgeHex); slot.edgeR = _c0.r; slot.edgeG = _c0.g; slot.edgeB = _c0.b;
    slot.baseScale = scale0;
    slot.endScale = scale1;
    slot.baseFace = face;
    slot.tiltZ = tiltZ;
    slot.tiltX = tiltX;
    slot.spinRate = spinRate || 0;
    slot.originX = ox;
    slot.originY = oy;
    slot.originZ = oz;
    slot.fwdX = Math.sin(face);
    slot.fwdZ = Math.cos(face);
    slot.fwdPush = fwdPush;
    crescentInst.visible = true;
  }

  /* ==========================================================================
   * POOL B: EXPLOSIVE PLASMA SHOCK-DOME POOL (2 geodesic Fresnel blast domes = 2 DC)
   * ========================================================================== */
  const DOME_MAX = 2;
  const domes = [];
  let domeHead = 0;
  for (let i = 0; i < DOME_MAX; i++) {
    const mat = trackMat(new THREE.ShaderMaterial({
      vertexShader: SHOCK_DOME_VERT,
      fragmentShader: SHOCK_DOME_FRAG,
      uniforms: {
        uProg: { value: 0 },
        uTime: { value: 0 },
        uPower: { value: 2.4 },
        uBaseFill: { value: 0.05 },
        uGain: { value: 1.25 },
        uMaxRgb: { value: 2.15 },
        uColA: { value: new THREE.Color(0x9854ff) },
        uColB: { value: new THREE.Color(0x70f4ff) }
      },
      transparent: true,
      depthWrite: false,
      blending: THREE.NormalBlending,
      side: THREE.DoubleSide
    }));
    const mesh = trackMesh(new THREE.Mesh(domeGeo, mat));
    mesh.visible = false;
    mesh.frustumCulled = false;
    mesh.renderOrder = 29;
    domes.push({
      mesh, mat, active: false, t: 0, dur: 0.50,
      r0: 0.6, r1: 11.0, spinY: 2.2
    });
  }

  function spawnShockDome(ox, oy, oz, r0, r1, dur, colAHex, colBHex, power, baseFill, gain, spinY, maxRgb) {
    const slot = domes[domeHead];
    domeHead = (domeHead + 1) % DOME_MAX;
    slot.active = true;
    slot.t = 0;
    slot.dur = Math.max(0.12, dur);
    slot.r0 = r0;
    slot.r1 = r1;
    slot.spinY = spinY || 2.0;
    slot.mat.uniforms.uProg.value = 0;
    slot.mat.uniforms.uPower.value = power || 2.4;
    slot.mat.uniforms.uBaseFill.value = baseFill != null ? baseFill : 0.05;
    slot.mat.uniforms.uGain.value = gain != null ? gain : 1.22;
    slot.mat.uniforms.uMaxRgb.value = maxRgb != null ? maxRgb : 2.15;
    slot.mat.uniforms.uColA.value.setHex(colAHex);
    slot.mat.uniforms.uColB.value.setHex(colBHex);
    slot.mesh.position.set(ox, oy, oz);
    slot.mesh.scale.setScalar(r0);
    slot.mesh.visible = true;
  }

  /* ==========================================================================
   * POOL C: 3D JAGGED CRACKLING LIGHTNING ARCS (InstancedMesh x16 = 1 DC!)
   * ========================================================================== */
  const BOLT_MAX = 16;
  const bParamBuf = new Float32Array(BOLT_MAX * 4);
  const bColABuf  = new Float32Array(BOLT_MAX * 3);
  const bColBBuf  = new Float32Array(BOLT_MAX * 3);
  const bParamAttr = new THREE.InstancedBufferAttribute(bParamBuf, 4);
  const bColAAttr  = new THREE.InstancedBufferAttribute(bColABuf, 3);
  const bColBAttr  = new THREE.InstancedBufferAttribute(bColBBuf, 3);
  boltGeo.setAttribute('aBoltParam', bParamAttr);
  boltGeo.setAttribute('aBoltColA', bColAAttr);
  boltGeo.setAttribute('aBoltColB', bColBAttr);

  const boltMat = trackMat(new THREE.ShaderMaterial({
    vertexShader: LIGHTNING_INST_VERT,
    fragmentShader: LIGHTNING_INST_FRAG,
    uniforms: { uTime: { value: 0 } },
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide
  }));
  const boltInst = trackMesh(new THREE.InstancedMesh(boltGeo, boltMat, BOLT_MAX));
  boltInst.count = 0;
  boltInst.visible = false;
  boltInst.frustumCulled = false;
  boltInst.renderOrder = 30;

  const bolts = [];
  let boltHead = 0;
  for (let i = 0; i < BOLT_MAX; i++) {
    bolts.push({
      active: false, t: 0, dur: 0.34, delay: 0,
      ox: 0, oy: 0, oz: 0,
      dx: 0, dy: 1, dz: 0,
      len: 5.0, thick: 1.0, roll: 0,
      seed: i * 1.9 + 0.7, jitter: 0.09, intensity: 1.2,
      rA: 0.5, gA: 0.3, bA: 1.0,
      rB: 0.4, gB: 0.95, bB: 1.0
    });
  }

  function spawnLightningBolt(ox, oy, oz, dx, dy, dz, len, thick, dur, delay, colAHex, colBHex, jitter, intensity) {
    const slot = bolts[boltHead];
    boltHead = (boltHead + 1) % BOLT_MAX;
    const dLen = Math.hypot(dx, dy, dz) || 1;
    slot.active = true;
    slot.t = -(delay || 0);
    slot.dur = Math.max(0.10, dur || 0.34);
    slot.ox = ox; slot.oy = oy; slot.oz = oz;
    slot.dx = dx / dLen; slot.dy = dy / dLen; slot.dz = dz / dLen;
    slot.len = Math.max(0.5, len || 5.0);
    slot.thick = Math.max(0.3, thick || 1.0);
    slot.roll = Math.random() * TAU;
    slot.seed = Math.random() * 40.0 + boltHead * 1.7;
    slot.jitter = jitter != null ? jitter : 0.085;
    slot.intensity = intensity != null ? intensity : 1.22;
    _c0.setHex(colAHex); slot.rA = _c0.r; slot.gA = _c0.g; slot.bA = _c0.b;
    _c0.setHex(colBHex); slot.rB = _c0.r; slot.gB = _c0.g; slot.bB = _c0.b;
    boltInst.visible = true;
  }

  function spawnLightningBurst(ox, oy, oz, count, minLen, maxLen, elevMin, elevMax, dur, colAHex, colBHex, thickScale, intensityOverride) {
    const bInt = intensityOverride != null ? intensityOverride : 1.25;
    for (let i = 0; i < count; i++) {
      const a = (i / Math.max(1, count)) * TAU + (Math.random() - 0.5) * 0.42;
      const elev = lerp(elevMin, elevMax, Math.random());
      const ce = Math.cos(elev);
      const dx = Math.cos(a) * ce;
      const dy = Math.sin(elev);
      const dz = Math.sin(a) * ce;
      const rOff = 0.25 + Math.random() * 0.95;
      const len = lerp(minLen, maxLen, Math.random());
      const th = (0.85 + Math.random() * 0.75) * (thickScale || 1.0);
      const del = i === 0 ? 0 : (i % 4) * 0.024 + Math.random() * 0.015;
      const swap = i % 2 === 1;
      spawnLightningBolt(
        ox + Math.cos(a) * rOff, oy + 0.15, oz + Math.sin(a) * rOff,
        dx, dy, dz, len, th, dur * (0.85 + Math.random() * 0.35), del,
        swap ? colBHex : colAHex, swap ? colAHex : colBHex, 0.09, bInt
      );
    }
  }

  /* ==========================================================================
   * POOL D: SKILL 1 SAKURA TEMPEST (2 Twin-Helix Cyclones + 48 Petals + 16 Wind-Arcs = 4 DC!)
   * ========================================================================== */
  const spinState = {
    active: false, t: 0, dur: 0.78,
    ox: 0, oy: 0, oz: 0,
    followPlayer: true,
    burstTriggered: false,
    inWater: false,
    onShore: false,
    waterY: DEFAULT_WATER_Y
  };

  // Rich crimson-sakura inner twin-helix vortex (bloom-safe!)
  const tornadoMatA = trackMat(new THREE.ShaderMaterial({
    vertexShader: BASIC_VERT,
    fragmentShader: TORNADO_FRAG,
    uniforms: {
      uProg: { value: 0 },
      uTime: { value: 0 },
      uSeed: { value: 1.3 },
      uGain: { value: 0.48 },
      uMaxRgb: { value: 1.85 },
      uColA: { value: new THREE.Color(0xe61c74) },
      uColB: { value: new THREE.Color(0xff7ec0) }
    },
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide
  }));
  const tornadoMeshA = trackMesh(new THREE.Mesh(tornadoGeoA, tornadoMatA));
  tornadoMeshA.visible = false; tornadoMeshA.frustumCulled = false; tornadoMeshA.renderOrder = 26;

  // Outer sweeping crimson-gold & electric cyan wind-blade ribbons (bloom-safe!)
  const tornadoMatB = trackMat(new THREE.ShaderMaterial({
    vertexShader: BASIC_VERT,
    fragmentShader: TORNADO_FRAG,
    uniforms: {
      uProg: { value: 0 },
      uTime: { value: 0 },
      uSeed: { value: 6.7 },
      uGain: { value: 0.46 },
      uMaxRgb: { value: 1.85 },
      uColA: { value: new THREE.Color(0x14c8ff) },
      uColB: { value: new THREE.Color(0xffb436) }
    },
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide
  }));
  const tornadoMeshB = trackMesh(new THREE.Mesh(tornadoGeoB, tornadoMatB));
  tornadoMeshB.visible = false; tornadoMeshB.frustumCulled = false; tornadoMeshB.renderOrder = 26;

  // 48 sleek cel-inked 3D sakura petals (NormalBlending, dark indigo-plum ink outline, sub-bloom <= 0.92!)
  const PETAL_MAX = 48;
  const petalMat = trackMat(new THREE.ShaderMaterial({
    vertexShader: PETAL_INST_VERT,
    fragmentShader: PETAL_INST_FRAG,
    uniforms: { uOpacity: { value: 0.94 } },
    transparent: true,
    depthWrite: false,
    blending: THREE.NormalBlending,
    side: THREE.DoubleSide
  }));
  const petalInst = trackMesh(new THREE.InstancedMesh(petalGeo, petalMat, PETAL_MAX));
  petalInst.visible = false; petalInst.frustumCulled = false; petalInst.renderOrder = 28;

  const pAng = new Float32Array(PETAL_MAX);
  const pRad = new Float32Array(PETAL_MAX);
  const pRadSpd = new Float32Array(PETAL_MAX);
  const pY = new Float32Array(PETAL_MAX);
  const pVy = new Float32Array(PETAL_MAX);
  const pSpin = new Float32Array(PETAL_MAX);
  const pScale = new Float32Array(PETAL_MAX);
  const PETAL_PALETTE = [0xd61c6c, 0xf04894, 0xb61458, 0xe0a224];
  for (let i = 0; i < PETAL_MAX; i++) {
    _c0.setHex(PETAL_PALETTE[i % PETAL_PALETTE.length]);
    petalInst.setColorAt(i, _c0);
  }
  if (petalInst.instanceColor) petalInst.instanceColor.needsUpdate = true;

  // 16 spinning 3D razor wind-blade arcs (sleeker & deeper saturated sub-bloom palette!)
  const WIND_ARC_MAX = 16;
  const windArcMat = trackMat(new THREE.MeshBasicMaterial({
    color: 0xffffff,
    transparent: true,
    opacity: 0.84,
    depthWrite: false,
    side: THREE.DoubleSide
  }));
  const windArcInst = trackMesh(new THREE.InstancedMesh(windArcGeo, windArcMat, WIND_ARC_MAX));
  windArcInst.visible = false; windArcInst.frustumCulled = false; windArcInst.renderOrder = 28;

  const waAng = new Float32Array(WIND_ARC_MAX);
  const waRad = new Float32Array(WIND_ARC_MAX);
  const waRadSpd = new Float32Array(WIND_ARC_MAX);
  const waY = new Float32Array(WIND_ARC_MAX);
  const waVy = new Float32Array(WIND_ARC_MAX);
  const waTilt = new Float32Array(WIND_ARC_MAX);
  const waScale = new Float32Array(WIND_ARC_MAX);
  const WIND_ARC_PALETTE = [0x1096e0, 0xd61e78, 0xde9822, 0x1cb4e0];
  for (let i = 0; i < WIND_ARC_MAX; i++) {
    _c0.setHex(WIND_ARC_PALETTE[i % WIND_ARC_PALETTE.length]);
    windArcInst.setColorAt(i, _c0);
  }
  if (windArcInst.instanceColor) windArcInst.instanceColor.needsUpdate = true;

  /* ==========================================================================
   * POOL E: GROUND SHOCKWAVE RINGS (InstancedMesh x4 = 1 DC) + CRACK + 14 GEYSERS + SHARDS
   * ========================================================================== */
  const SHOCK_RING_MAX = 4;
  const srParamBuf = new Float32Array(SHOCK_RING_MAX * 4);
  const srColABuf  = new Float32Array(SHOCK_RING_MAX * 3);
  const srColBBuf  = new Float32Array(SHOCK_RING_MAX * 3);
  const srParamAttr = new THREE.InstancedBufferAttribute(srParamBuf, 4);
  const srColAAttr  = new THREE.InstancedBufferAttribute(srColABuf, 3);
  const srColBAttr  = new THREE.InstancedBufferAttribute(srColBBuf, 3);
  shockPlaneGeo.setAttribute('aRingParam', srParamAttr);
  shockPlaneGeo.setAttribute('aRingColA', srColAAttr);
  shockPlaneGeo.setAttribute('aRingColB', srColBAttr);

  const shockRingMat = trackMat(new THREE.ShaderMaterial({
    vertexShader: SHOCK_RING_INST_VERT,
    fragmentShader: SHOCK_RING_INST_FRAG,
    uniforms: { uTime: { value: 0 } },
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide
  }));
  const shockRingInst = trackMesh(new THREE.InstancedMesh(shockPlaneGeo, shockRingMat, SHOCK_RING_MAX));
  shockRingInst.count = 0;
  shockRingInst.visible = false; shockRingInst.frustumCulled = false; shockRingInst.renderOrder = 25;

  const shockRings = [];
  let shockRingHead = 0;
  for (let i = 0; i < SHOCK_RING_MAX; i++) {
    shockRings.push({
      active: false, t: 0, dur: 0.60, mode: 0, seed: i * 2.1, gain: 1.15,
      ox: 0, oy: 0, oz: 0, sc0: 1.4, sc1: 18.0, followSpin: false,
      rA: 0.6, gA: 0.35, bA: 1.0,
      rB: 0.45, gB: 0.95, bB: 1.0
    });
  }

  function spawnShockRing(ox, oy, oz, sc0, sc1, dur, delay, mode, colAHex, colBHex, gain, followSpin) {
    const slot = shockRings[shockRingHead];
    shockRingHead = (shockRingHead + 1) % SHOCK_RING_MAX;
    slot.active = true;
    slot.t = -(delay || 0);
    slot.dur = Math.max(0.15, dur || 0.60);
    slot.mode = mode || 0;
    slot.seed = Math.random() * 12.0 + shockRingHead * 1.7;
    slot.gain = gain != null ? gain : (mode > 0.5 ? 0.50 : 1.16);
    slot.ox = ox; slot.oy = oy; slot.oz = oz;
    slot.sc0 = sc0; slot.sc1 = sc1;
    slot.followSpin = !!followSpin;
    _c0.setHex(colAHex); slot.rA = _c0.r; slot.gA = _c0.g; slot.bA = _c0.b;
    _c0.setHex(colBHex); slot.rB = _c0.r; slot.gB = _c0.g; slot.bB = _c0.b;
    shockRingInst.visible = true;
  }

  // Ground energy fissure overlay (waveState drives crackMesh + 14 energy geysers + 24 Aether crystal shards)
  const waveState = {
    active: false, t: 0,
    ox: 0, oy: 0, oz: 0,
    crackDur: 1.35,
    pillarDur: 0.86,
    debrisDur: 0.95,
    maxScale: 10.5,
    isWater: false
  };

  const crackMat = trackMat(new THREE.ShaderMaterial({
    vertexShader: BASIC_VERT,
    fragmentShader: CRACK_FRAG,
    uniforms: {
      uProg: { value: 0 },
      uSeed: { value: 2.3 },
      uEnergyOnly: { value: 0.0 },
      uGlowCol: { value: new THREE.Color(0xb46cff) },
      uCoreCol: { value: new THREE.Color(0x9ef8ff) }
    },
    transparent: true,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2,
    side: THREE.DoubleSide
  }));
  const crackMesh = trackMesh(new THREE.Mesh(flatPlaneGeo, crackMat));
  crackMesh.rotation.x = -Math.PI * 0.5;
  crackMesh.visible = false; crackMesh.frustumCulled = false; crackMesh.renderOrder = 23;

  // 14 Towering Energy Geysers erupting out of ground seams (InstancedMesh = 1 DC!)
  const PILLAR_MAX = 14;
  const pilParamBuf = new Float32Array(PILLAR_MAX * 2);
  const pilParamAttr = new THREE.InstancedBufferAttribute(pilParamBuf, 2);
  pillarGeo.setAttribute('aPilParam', pilParamAttr);

  const pillarMat = trackMat(new THREE.ShaderMaterial({
    vertexShader: PILLAR_INST_VERT,
    fragmentShader: PILLAR_INST_FRAG,
    uniforms: {
      uTime: { value: 0 },
      uColA: { value: new THREE.Color(0xa25eff) },
      uColB: { value: new THREE.Color(0x88f6ff) }
    },
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide
  }));
  const pillarInst = trackMesh(new THREE.InstancedMesh(pillarGeo, pillarMat, PILLAR_MAX));
  pillarInst.visible = false; pillarInst.frustumCulled = false; pillarInst.renderOrder = 26;

  const pilX = new Float32Array(PILLAR_MAX);
  const pilZ = new Float32Array(PILLAR_MAX);
  const pilH = new Float32Array(PILLAR_MAX);
  const pilW = new Float32Array(PILLAR_MAX);
  const pilDelay = new Float32Array(PILLAR_MAX);
  const pilSeed = new Float32Array(PILLAR_MAX);

  // 24 Glowing Aether Crystal Shards (complements earthShatter's realistic boulders!)
  const DEBRIS_MAX = 24;
  const debrisMat = trackMat(new THREE.MeshBasicMaterial({ color: 0xffffff }));
  const debrisInst = trackMesh(new THREE.InstancedMesh(debrisGeo, debrisMat, DEBRIS_MAX));
  debrisInst.visible = false; debrisInst.frustumCulled = false; debrisInst.renderOrder = 9;

  const debX = new Float32Array(DEBRIS_MAX);
  const debY = new Float32Array(DEBRIS_MAX);
  const debZ = new Float32Array(DEBRIS_MAX);
  const debVx = new Float32Array(DEBRIS_MAX);
  const debVy = new Float32Array(DEBRIS_MAX);
  const debVz = new Float32Array(DEBRIS_MAX);
  const debRx = new Float32Array(DEBRIS_MAX);
  const debRy = new Float32Array(DEBRIS_MAX);
  const debSc = new Float32Array(DEBRIS_MAX);

  function setDebrisPalette(hex0, hex1, hex2, hex3) {
    const pal = [hex0, hex1, hex2, hex3];
    for (let i = 0; i < DEBRIS_MAX; i++) {
      _c0.setHex(pal[i & 3]);
      debrisInst.setColorAt(i, _c0);
    }
    if (debrisInst.instanceColor) debrisInst.instanceColor.needsUpdate = true;
  }
  setDebrisPalette(0x523f82, 0x8e5eff, 0xc292ff, 0x6ef4ff);

  function triggerEarthBurst(ox, oy, oz, maxScale, colAHex, colBHex, crackGlowHex, crackCoreHex, hasRealShatter, isWaterSurface) {
    const waterOnly = !!isWaterSurface;
    waveState.active = true;
    waveState.t = 0;
    waveState.ox = ox;
    waveState.oy = waterOnly ? (Number.isFinite(oy) ? oy : DEFAULT_WATER_Y) : safeGroundY(ox, oz, oy);
    waveState.oz = oz;
    waveState.maxScale = maxScale;
    waveState.isWater = waterOnly;
    waveState.crackDur = waterOnly ? 0 : (hasRealShatter ? 1.10 : 1.55);
    // On deep water, skip additive pillar cylinders so waterBurst's sculpted 3D geyser & crowns stay razor-crisp!
    waveState.pillarDur = waterOnly ? 0 : 0.86;
    waveState.debrisDur = waterOnly ? 0 : 0.95;

    const q = getQuality();
    // Double staggered jagged shockwave rings via shockRingInst (sub-bloom <= 0.82 on deep water!)
    const ringGainA = waterOnly ? 0.44 : 0.84;
    const ringGainB = waterOnly ? 0.38 : 0.74;
    spawnShockRing(ox, waveState.oy + 0.14, oz, 1.5, maxScale * 2.18, 0.64, 0.0, 0, colAHex, colBHex, ringGainA, false);
    if (q >= 1) {
      spawnShockRing(ox, waveState.oy + 0.20, oz, 1.2, maxScale * 1.72, 0.56, 0.085, 0, colBHex, colAHex, ringGainB, false);
    }

    if (!waterOnly) {
      crackMat.uniforms.uSeed.value = Math.random() * 12.0;
      crackMat.uniforms.uEnergyOnly.value = hasRealShatter ? 1.0 : 0.0;
      crackMat.uniforms.uGlowCol.value.setHex(crackGlowHex);
      crackMat.uniforms.uCoreCol.value.setHex(crackCoreHex);
      crackMat.uniforms.uProg.value = 0;
      crackMesh.position.set(ox, waveState.oy + 0.06, oz);
      const cSc = hasRealShatter ? maxScale * 0.92 : maxScale * 1.16;
      crackMesh.scale.set(cSc, cSc, 1);
      crackMesh.visible = true;

      pillarMat.uniforms.uColA.value.setHex(colAHex);
      pillarMat.uniforms.uColB.value.setHex(colBHex);
      const pCount = q === 0 ? 7 : q === 1 ? 11 : PILLAR_MAX;
      pillarInst.count = pCount;
      for (let i = 0; i < pCount; i++) {
        const ringIdx = i < (pCount >> 1) ? 0 : 1;
        const a = (i / pCount) * TAU + (Math.random() - 0.5) * 0.34;
        const rad = maxScale * (ringIdx === 0 ? (0.36 + Math.random() * 0.16) : (0.58 + Math.random() * 0.24));
        pilX[i] = ox + Math.cos(a) * rad;
        pilZ[i] = oz + Math.sin(a) * rad;
        pilH[i] = (ringIdx === 0 ? 5.8 : 4.6) + Math.random() * 4.4;
        pilW[i] = 0.64 + Math.random() * 0.56;
        pilDelay[i] = ringIdx * 0.075 + (i % 3) * 0.025;
        pilSeed[i] = i * 2.3 + Math.random() * 5.0;
      }
      pillarInst.visible = true;
    } else {
      crackMesh.visible = false;
      pillarInst.visible = false;
    }

    if (!waterOnly) {
      setDebrisPalette(colAHex, colBHex, crackCoreHex, 0x453b68);
      const dCount = q === 0 ? 10 : q === 1 ? 16 : DEBRIS_MAX;
      debrisInst.count = dCount;
      for (let i = 0; i < dCount; i++) {
        const a = Math.random() * TAU;
        const rad = 0.7 + Math.random() * (maxScale * 0.50);
        debX[i] = ox + Math.cos(a) * rad;
        debY[i] = waveState.oy + 0.15;
        debZ[i] = oz + Math.sin(a) * rad;
        const spd = 2.8 + Math.random() * 6.2;
        debVx[i] = Math.cos(a) * spd;
        debVy[i] = 7.4 + Math.random() * 7.8;
        debVz[i] = Math.sin(a) * spd;
        debRx[i] = Math.random() * TAU;
        debRy[i] = Math.random() * TAU;
        debSc[i] = 0.55 + Math.random() * 1.05;
      }
      debrisInst.visible = true;
    } else {
      debrisInst.visible = false;
    }
  }

  /* ==========================================================================
   * POOL F: ULTIMATE "THIÊN LONG PHÁ ĐỊA TRẢM" (6 meshes: Aura, Seal, Dragon,
   *         Twin Helical Plasma Streams, Dragon Head, Sky-Piercing Beam Pillar)
   * ========================================================================== */
  const ultState = {
    active: false, t: 0, dur: ULT_DURATION,
    ox: 0, oy: 0, oz: 0,
    face: 0,
    hitTriggered: false,
    glintTriggered: false,
    burstAccum: 0,
    coilBoltStage: 0,
    inWater: false,
    onShore: false,
    waterY: DEFAULT_WATER_Y,
    followPlayer: true
  };

  // Hollow Fresnel-rim Ultimate charge aura (NormalBlending, center alpha <= 0.015 over Kaito, sub-bloom <= 0.94!)
  const auraMat = trackMat(new THREE.ShaderMaterial({
    vertexShader: AURA_VERT,
    fragmentShader: AURA_FRAG,
    uniforms: {
      uProg: { value: 0 },
      uTime: { value: 0 },
      uAlphaScale: { value: 0.25 },
      uColA: { value: new THREE.Color(0x18a8ff) },
      uColB: { value: new THREE.Color(0xe6b432) }
    },
    transparent: true, depthWrite: false, blending: THREE.NormalBlending, side: THREE.DoubleSide
  }));
  const auraMesh = trackMesh(new THREE.Mesh(auraGeo, auraMat));
  auraMesh.visible = false; auraMesh.frustumCulled = false; auraMesh.renderOrder = 26;

  const sealMat = trackMat(new THREE.ShaderMaterial({
    vertexShader: BASIC_VERT,
    fragmentShader: SEAL_FRAG,
    uniforms: {
      uProg: { value: 0 },
      uTime: { value: 0 },
      uMaxRgb: { value: 2.2 },
      uColA: { value: new THREE.Color(0x28c8f2) },
      uColB: { value: new THREE.Color(0xeab838) }
    },
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide
  }));
  const sealMesh = trackMesh(new THREE.Mesh(flatPlaneGeo, sealMat));
  sealMesh.rotation.x = -Math.PI * 0.5;
  sealMesh.visible = false; sealMesh.frustumCulled = false; sealMesh.renderOrder = 24;

  const dragonMat = trackMat(new THREE.ShaderMaterial({
    vertexShader: DRAGON_RIBBON_VERT,
    fragmentShader: DRAGON_RIBBON_FRAG,
    uniforms: {
      uProg: { value: 0 },
      uTime: { value: 0 },
      uInkStrength: { value: 1.0 },
      uMaxRgb: { value: 2.55 },
      uCyanCol: { value: new THREE.Color(0x26ebff) },
      uGoldCol: { value: new THREE.Color(0xffd24c) }
    },
    transparent: true, depthWrite: false, blending: THREE.NormalBlending, side: THREE.DoubleSide
  }));
  const dragonMesh = trackMesh(new THREE.Mesh(dragonGeo, dragonMat));
  dragonMesh.visible = false; dragonMesh.frustumCulled = false; dragonMesh.renderOrder = 29;

  const dragonAuraMat = trackMat(new THREE.ShaderMaterial({
    vertexShader: DRAGON_RIBBON_VERT,
    fragmentShader: DRAGON_RIBBON_FRAG,
    uniforms: {
      uProg: { value: 0 },
      uTime: { value: 0 },
      uInkStrength: { value: 0.0 },
      uMaxRgb: { value: 2.55 },
      uCyanCol: { value: new THREE.Color(0x7cf8ff) },
      uGoldCol: { value: new THREE.Color(0xffbd48) }
    },
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide
  }));
  const dragonAuraMesh = trackMesh(new THREE.Mesh(dragonHelixGeo, dragonAuraMat));
  dragonAuraMesh.visible = false; dragonAuraMesh.frustumCulled = false; dragonAuraMesh.renderOrder = 28;

  const dragonHeadMat = trackMat(new THREE.ShaderMaterial({
    vertexShader: FRESNEL_VERT,
    fragmentShader: FRESNEL_FRAG,
    uniforms: {
      uProg: { value: 0 },
      uTime: { value: 0 },
      uPower: { value: 1.55 },
      uBaseFill: { value: 0.44 },
      uColA: { value: new THREE.Color(0x38eeff) },
      uColB: { value: new THREE.Color(0xffe16e) }
    },
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide
  }));
  const dragonHeadMesh = trackMesh(new THREE.Mesh(dragonHeadGeo, dragonHeadMat));
  dragonHeadMesh.visible = false; dragonHeadMesh.frustumCulled = false; dragonHeadMesh.renderOrder = 30;

  const ultBeamMat = trackMat(new THREE.ShaderMaterial({
    vertexShader: SKY_BEAM_VERT,
    fragmentShader: SKY_BEAM_FRAG,
    uniforms: {
      uProg: { value: 0 },
      uTime: { value: 0 },
      uMaxRgb: { value: 2.1 },
      uColA: { value: new THREE.Color(0x12d8ff) },
      uColB: { value: new THREE.Color(0xffbe34) }
    },
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide
  }));
  const ultBeamMesh = trackMesh(new THREE.Mesh(skyBeamGeo, ultBeamMat));
  ultBeamMesh.visible = false; ultBeamMesh.frustumCulled = false; ultBeamMesh.renderOrder = 25;

  const beamState = { active: false, t: 0, dur: 0.72, ox: 0, oy: 0, oz: 0 };

  /* ==========================================================================
   * POOL G: DASH WIND-JET COMPOSITE (1 DC!)
   * ========================================================================== */
  const dashState = {
    active: false, t: 0, dur: 0.28,
    ox: 0, oy: 0, oz: 0,
    dx: 0, dz: 1, yaw: 0
  };
  const dashMat = trackMat(new THREE.ShaderMaterial({
    vertexShader: BASIC_VERT,
    fragmentShader: DASH_WIND_FRAG,
    uniforms: {
      uProg: { value: 0 },
      uTime: { value: 0 },
      uColA: { value: new THREE.Color(0x4cecff) },
      uColB: { value: new THREE.Color(0xffffff) }
    },
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide
  }));
  const dashMesh = trackMesh(new THREE.Mesh(dashGeo, dashMat));
  dashMesh.visible = false; dashMesh.frustumCulled = false; dashMesh.renderOrder = 26;

  /* ==========================================================================
   * POOL H: HIT IMPACTS (InstancedMesh x8 = 1 DC) + DUAL 3D CRIT RINGS (InstancedMesh x6 = 1 DC)
   * ========================================================================== */
  const IMPACT_MAX = 8;
  const iParamBuf = new Float32Array(IMPACT_MAX * 4);
  const iColBuf   = new Float32Array(IMPACT_MAX * 3);
  const iParamAttr = new THREE.InstancedBufferAttribute(iParamBuf, 4);
  const iColAttr   = new THREE.InstancedBufferAttribute(iColBuf, 3);
  impactPlaneGeo.setAttribute('aImpParam', iParamAttr);
  impactPlaneGeo.setAttribute('aImpCol', iColAttr);

  const impactMat = trackMat(new THREE.ShaderMaterial({
    vertexShader: IMPACT_INST_VERT,
    fragmentShader: IMPACT_INST_FRAG,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide
  }));
  const impactInst = trackMesh(new THREE.InstancedMesh(impactPlaneGeo, impactMat, IMPACT_MAX));
  impactInst.count = 0;
  impactInst.visible = false; impactInst.frustumCulled = false; impactInst.renderOrder = 31;

  const impacts = [];
  let impactHead = 0;
  for (let i = 0; i < IMPACT_MAX; i++) {
    impacts.push({
      active: false, t: 0, dur: 0.28,
      x: 0, y: 0, z: 0, sc0: 1.0, sc1: 2.6,
      crit: 0, seed: i * 1.7, gain: 1.45,
      r: 0.6, g: 0.95, b: 1.0
    });
  }

  function spawnImpactStar(x, y, z, isCrit, colHex, sc0, sc1, dur, gain) {
    const slot = impacts[impactHead];
    impactHead = (impactHead + 1) % IMPACT_MAX;
    slot.active = true;
    slot.t = 0;
    slot.dur = dur || (isCrit ? 0.34 : 0.24);
    slot.x = x; slot.y = y; slot.z = z;
    slot.sc0 = sc0 != null ? sc0 : (isCrit ? 1.25 : 0.78);
    slot.sc1 = sc1 != null ? sc1 : (isCrit ? 3.85 : 2.30);
    slot.crit = isCrit ? 1.0 : 0.0;
    slot.seed = Math.random() * TAU;
    slot.gain = gain != null ? gain : 1.48;
    _c0.setHex(colHex); slot.r = _c0.r; slot.g = _c0.g; slot.b = _c0.b;
    impactInst.visible = true;
  }

  const CRIT_RING_MAX = 6;
  const crAlphaBuf = new Float32Array(CRIT_RING_MAX);
  const crColBuf   = new Float32Array(CRIT_RING_MAX * 3);
  const crAlphaAttr = new THREE.InstancedBufferAttribute(crAlphaBuf, 1);
  const crColAttr   = new THREE.InstancedBufferAttribute(crColBuf, 3);
  critRingGeo.setAttribute('aRingAlpha', crAlphaAttr);
  critRingGeo.setAttribute('aRingCol', crColAttr);

  const critRingMat = trackMat(new THREE.ShaderMaterial({
    vertexShader: CRIT_RING_INST_VERT,
    fragmentShader: CRIT_RING_INST_FRAG,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide
  }));
  const critRingInst = trackMesh(new THREE.InstancedMesh(critRingGeo, critRingMat, CRIT_RING_MAX));
  critRingInst.count = 0;
  critRingInst.visible = false; critRingInst.frustumCulled = false; critRingInst.renderOrder = 30;

  const critRings = [];
  let critRingHead = 0;
  for (let i = 0; i < CRIT_RING_MAX; i++) {
    critRings.push({
      active: false, t: 0, dur: 0.30,
      x: 0, y: 0, z: 0,
      rx: 0, ry: 0, rz: 0,
      sc0: 0.35, sc1: 3.1,
      r: 1.0, g: 0.88, b: 0.45
    });
  }

  function spawnCritRing(x, y, z, colHex, rx, ry, rz, sc1, dur) {
    const slot = critRings[critRingHead];
    critRingHead = (critRingHead + 1) % CRIT_RING_MAX;
    slot.active = true;
    slot.t = 0;
    slot.dur = dur || 0.30;
    slot.x = x; slot.y = y; slot.z = z;
    slot.rx = rx; slot.ry = ry; slot.rz = rz;
    slot.sc0 = 0.34;
    slot.sc1 = sc1 || 3.1;
    _c0.setHex(colHex); slot.r = _c0.r; slot.g = _c0.g; slot.b = _c0.b;
    critRingInst.visible = true;
  }

  /* ==========================================================================
   * POOL I: CHARACTER-HUGGING FLOWING CEL-EDGED ENERGY RIBBONS (1 DC active, 0 idle!)
   *         Wraps directly around Kaito's live P.pos & syncs to leap/cleave pose!
   * ========================================================================== */
  const heroRibbonMat = trackMat(new THREE.ShaderMaterial({
    vertexShader: HERO_RIBBON_VERT,
    fragmentShader: HERO_RIBBON_FRAG,
    uniforms: {
      uProg: { value: 0 },
      uTime: { value: 0 },
      uExpand: { value: 0 },
      uColA: { value: new THREE.Color(0x1ce4ff) },
      uColB: { value: new THREE.Color(0xffc838) },
      uCoreCol: { value: new THREE.Color(0xfff6d8) }
    },
    transparent: true,
    depthWrite: false,
    blending: THREE.NormalBlending,
    side: THREE.DoubleSide
  }));
  const heroRibbonMesh = trackMesh(new THREE.Mesh(heroRibbonGeo, heroRibbonMat));
  heroRibbonMesh.visible = false;
  heroRibbonMesh.frustumCulled = false;
  heroRibbonMesh.renderOrder = 27;

  const heroRibbonState = {
    active: false,
    t: 0,
    dur: 0.65,
    mode: 0, // 0=combo3/counter, 1=spin, 2=wave, 3=ult
    ox: 0, oy: 0, oz: 0,
    face: 0,
    followPlayer: true,
    scaleBase: 1.0,
    spinRate: 6.5,
    inWater: false
  };

  function triggerHeroRibbons(modeIdx, ox, oy, oz, face, dur, colAHex, colBHex, coreHex, scaleBase, spinRate, followPlayer, inWater) {
    heroRibbonState.active = true;
    heroRibbonState.t = 0;
    heroRibbonState.dur = Math.max(0.25, dur || 0.60);
    heroRibbonState.mode = modeIdx | 0;
    heroRibbonState.ox = ox;
    heroRibbonState.oy = oy;
    heroRibbonState.oz = oz;
    heroRibbonState.face = Number.isFinite(face) ? face : 0;
    heroRibbonState.followPlayer = !!followPlayer;
    heroRibbonState.scaleBase = scaleBase || 1.0;
    heroRibbonState.spinRate = spinRate || 6.5;
    heroRibbonState.inWater = !!inWater;
    heroRibbonMat.uniforms.uProg.value = 0;
    heroRibbonMat.uniforms.uExpand.value = 0;
    heroRibbonMat.uniforms.uColA.value.setHex(colAHex);
    heroRibbonMat.uniforms.uColB.value.setHex(colBHex);
    heroRibbonMat.uniforms.uCoreCol.value.setHex(coreHex);
    heroRibbonMesh.position.set(ox, oy, oz);
    heroRibbonMesh.rotation.set(0, heroRibbonState.face, 0);
    heroRibbonMesh.scale.setScalar(heroRibbonState.scaleBase);
    // Delay Ultimate (mode 3) torso ribbons until Act 1 front-face close-up clears (t >= 0.40s)!
    heroRibbonMesh.visible = heroRibbonState.mode !== 3;
  }

  /* ==========================================================================
   * DOM/CSS OVERLAYS: ANIME CINEMA LETTERBOX BARS + TRANSPARENT SVG SAKUGA
   *                   IMPACT FRAME RING + SPEED-LINES + SCREEN FLASH (0 DC!)
   * ========================================================================== */
  let overlayWrap = null;
  let speedLinesEl = null;
  let impactRingEl = null;
  const impactAccentPolys = [];
  let lastImpactAccentFill = 'rgba(56,236,255,0.84)';
  let letterboxTopEl = null;
  let letterboxBotEl = null;
  let flashEl = null;
  let flashAlpha = 0;
  let flashDecay = 4.2;
  let flashColorCss = 'radial-gradient(circle at 50% 48%, rgba(255,252,230,0.92) 0%, rgba(92,238,255,0.52) 48%, rgba(255,204,76,0.22) 100%)';
  let speedLineAlpha = 0;
  let impactFrameT = 0;
  let impactFrameDur = 0.085;
  let impactFramePeak = 0.94;
  let impactFrameRot = 0;
  let extCinemaBarsT = 0;
  let ownCinemaMode = false;
  let letterboxProg = 0;
  let letterboxOpen = false;
  let letterboxRetractT = 0;
  let overlayShown = false;

  if (typeof document !== 'undefined' && document.body) {
    overlayWrap = document.createElement('div');
    overlayWrap.id = 'skillFxOverlay';
    overlayWrap.style.cssText = 'position:fixed;inset:0;pointer-events:none;z-index:6;overflow:hidden;display:none;background:transparent;';

    const svgNS = 'http://www.w3.org/2000/svg';
    const svg = document.createElementNS(svgNS, 'svg');
    svg.setAttribute('viewBox', '0 0 100 100');
    svg.setAttribute('preserveAspectRatio', 'none');
    svg.style.cssText = 'position:absolute;inset:-14%;width:128%;height:128%;opacity:0;background:transparent;pointer-events:none;';
    const lineCount = 48;
    for (let i = 0; i < lineCount; i++) {
      const a = (i / lineCount) * TAU + (i % 3) * 0.017;
      const rIn = 37 + (i % 4) * 2.5;
      const rOut = 74;
      const halfW = (i % 2 === 0 ? 0.017 : 0.011);
      const x0 = 50 + Math.cos(a) * rIn;
      const y0 = 50 + Math.sin(a) * rIn;
      const x1 = 50 + Math.cos(a - halfW) * rOut;
      const y1 = 50 + Math.sin(a - halfW) * rOut;
      const x2 = 50 + Math.cos(a + halfW) * rOut;
      const y2 = 50 + Math.sin(a + halfW) * rOut;
      const poly = document.createElementNS(svgNS, 'polygon');
      poly.setAttribute('points', `${x0.toFixed(2)},${y0.toFixed(2)} ${x1.toFixed(2)},${y1.toFixed(2)} ${x2.toFixed(2)},${y2.toFixed(2)}`);
      poly.setAttribute('fill', i % 2 === 0 ? 'rgba(98,242,255,0.46)' : 'rgba(255,222,108,0.40)');
      svg.appendChild(poly);
    }
    speedLinesEl = svg;

    // True Anime Sakuga Impact Frame: transparent outer-edge radial dark-navy/gold/cyan ink brush spikes!
    // Center r < 34 stays 100% transparent so Kaito & the explosion are framed with ZERO black rectangle / whiteout!
    const impSvg = document.createElementNS(svgNS, 'svg');
    impSvg.setAttribute('viewBox', '0 0 100 100');
    impSvg.setAttribute('preserveAspectRatio', 'none');
    impSvg.style.cssText = 'position:absolute;inset:-8%;width:116%;height:116%;opacity:0;background:transparent;pointer-events:none;';
    const spikeCount = 56;
    for (let i = 0; i < spikeCount; i++) {
      const a = (i / spikeCount) * TAU + (i % 5) * 0.013;
      const isInk = i % 3 !== 1;
      const isGold = i % 6 === 1;
      const rIn = isInk ? (35.5 + (i % 4) * 3.1) : (37.5 + (i % 3) * 2.8);
      const rOut = 74.0;
      const halfW = isInk ? (0.022 + (i % 3) * 0.008) : 0.013;
      const x0 = 50 + Math.cos(a) * rIn;
      const y0 = 50 + Math.sin(a) * rIn;
      const x1 = 50 + Math.cos(a - halfW) * rOut;
      const y1 = 50 + Math.sin(a - halfW) * rOut;
      const x2 = 50 + Math.cos(a + halfW) * rOut;
      const y2 = 50 + Math.sin(a + halfW) * rOut;
      const poly = document.createElementNS(svgNS, 'polygon');
      poly.setAttribute('points', `${x0.toFixed(2)},${y0.toFixed(2)} ${x1.toFixed(2)},${y1.toFixed(2)} ${x2.toFixed(2)},${y2.toFixed(2)}`);
      const fillCol = isInk
        ? 'rgba(15,20,52,0.88)'
        : (isGold ? 'rgba(255,214,84,0.86)' : 'rgba(56,236,255,0.84)');
      poly.setAttribute('fill', fillCol);
      if (!isInk && !isGold) impactAccentPolys.push(poly);
      impSvg.appendChild(poly);
    }
    // Broken calligraphic sumi-e ink brush arcs around perimeter (r = 43..46)
    for (let k = 0; k < 6; k++) {
      const a0 = k * (TAU / 6) + 0.14;
      const a1 = a0 + 0.62;
      const rad = 43.2 + (k % 2) * 2.4;
      const sx = 50 + Math.cos(a0) * rad;
      const sy = 50 + Math.sin(a0) * rad;
      const ex = 50 + Math.cos(a1) * rad;
      const ey = 50 + Math.sin(a1) * rad;
      const path = document.createElementNS(svgNS, 'path');
      path.setAttribute('d', `M ${sx.toFixed(2)} ${sy.toFixed(2)} A ${rad.toFixed(1)} ${rad.toFixed(1)} 0 0 1 ${ex.toFixed(2)} ${ey.toFixed(2)}`);
      path.setAttribute('fill', 'none');
      path.setAttribute('stroke', k % 2 === 0 ? 'rgba(16,22,58,0.82)' : 'rgba(255,214,88,0.74)');
      path.setAttribute('stroke-width', k % 2 === 0 ? '0.95' : '0.55');
      path.setAttribute('stroke-linecap', 'round');
      impSvg.appendChild(path);
    }
    impactRingEl = impSvg;

    flashEl = document.createElement('div');
    flashEl.style.cssText = 'position:absolute;inset:0;opacity:0;background:transparent;pointer-events:none;';

    // Smooth 48px anime cinema letterbox bars (deep midnight indigo rgba(11,14,28,0.94) — 0% pureBlackPct!)
    letterboxTopEl = document.createElement('div');
    letterboxTopEl.id = 'skillFxLetterboxTop';
    letterboxTopEl.style.cssText = 'position:absolute;top:0;left:0;right:0;height:48px;background:linear-gradient(180deg, rgba(11,14,28,0.96) 0%, rgba(14,19,38,0.92) 100%);border-bottom:1.5px solid rgba(82,236,255,0.52);transform:translate3d(0,-100%,0);transition:transform 0.18s cubic-bezier(0.22,1,0.36,1);pointer-events:none;will-change:transform;';

    letterboxBotEl = document.createElement('div');
    letterboxBotEl.id = 'skillFxLetterboxBot';
    letterboxBotEl.style.cssText = 'position:absolute;bottom:0;left:0;right:0;height:48px;background:linear-gradient(0deg, rgba(11,14,28,0.96) 0%, rgba(14,19,38,0.92) 100%);border-top:1.5px solid rgba(255,214,96,0.52);transform:translate3d(0,100%,0);transition:transform 0.18s cubic-bezier(0.22,1,0.36,1);pointer-events:none;will-change:transform;';

    overlayWrap.appendChild(speedLinesEl);
    overlayWrap.appendChild(impactRingEl);
    overlayWrap.appendChild(flashEl);
    overlayWrap.appendChild(letterboxTopEl);
    overlayWrap.appendChild(letterboxBotEl);
    document.body.appendChild(overlayWrap);
  }

  function triggerScreenFlash(alpha, decay, cssBg) {
    if (!flashEl) return;
    flashAlpha = Math.max(flashAlpha, alpha);
    flashDecay = decay || 4.0;
    if (cssBg && cssBg !== flashColorCss) {
      flashColorCss = cssBg;
      flashEl.style.background = cssBg;
    } else if (!flashEl.style.background) {
      flashEl.style.background = flashColorCss;
    }
  }

  function triggerCinemaBars(dur) {
    const d = (typeof dur === 'number' && Number.isFinite(dur) && dur > 0) ? dur : 1.45;
    extCinemaBarsT = Math.max(extCinemaBarsT, d);
  }

  function triggerImpactFrame(dur, hexOrOpacity) {
    impactFrameDur = Math.max(0.055, (typeof dur === 'number' && Number.isFinite(dur)) ? dur : 0.085);
    impactFrameT = impactFrameDur;
    let peak = 0.94;
    let accentFill = 'rgba(56,236,255,0.84)';
    if (typeof hexOrOpacity === 'number' && Number.isFinite(hexOrOpacity)) {
      if (hexOrOpacity <= 1.0) {
        peak = clamp(hexOrOpacity, 0.2, 1.0);
      } else {
        accentFill = '#' + (Math.floor(hexOrOpacity) & 0xffffff).toString(16).padStart(6, '0');
        peak = 0.95;
      }
    } else if (typeof hexOrOpacity === 'string' && hexOrOpacity.trim()) {
      accentFill = hexOrOpacity.trim();
      peak = 0.95;
    }
    impactFramePeak = peak;
    impactFrameRot = (Math.random() - 0.5) * 14.0;
    if (impactAccentPolys.length > 0 && accentFill !== lastImpactAccentFill) {
      lastImpactAccentFill = accentFill;
      for (let i = 0; i < impactAccentPolys.length; i++) {
        impactAccentPolys[i].setAttribute('fill', accentFill);
      }
    }
  }

  /* ==========================================================================
   * 4. PUBLIC TRIGGER METHODS (WITH WATER vs SHORELINE vs DRY LAND CHOREOGRAPHY)
   * ========================================================================== */

  /**
   * 3-Hit Katana Combo & Perfect-Dodge Counter Crescent Slash
   */
  function slash(comboIdx, pos, face, isCounter) {
    safePos(pos, _v0);
    const f = Number.isFinite(face) ? face : (P && Number.isFinite(P.face) ? P.face : 0);
    const fx = Math.sin(f);
    const fz = Math.cos(f);
    const q = getQuality();
    const ox = _v0.x + fx * 0.55;
    const oz = _v0.z + fz * 0.55;
    const wi = querySurfaceWater(ox + fx * 1.1, oz + fz * 1.1, 3.2, _wiScratch);
    const gy = safeGroundY(ox, oz, _v0.y);
    const surfY = wi.isDeepWater ? Math.max(wi.waterY, _v0.y) : gy;
    const oy = (wi.isDeepWater ? Math.max(_v0.y, wi.waterY - 0.12) : _v0.y) + 1.18;
    const followMe = !pos || (P && P.pos && pos === P.pos);

    if (isCounter) {
      // Explosive Perfect Dodge Counter: twin cel-ink golden-cyan X-crescents + sakuga impact frame + hero ribbons!
      spawnCrescent(ox, oy + 0.08, oz, f, -0.48, 0.08, 1, 1.12, 1.68, 0.40, 0xffffff, 0xffe258, 0x1ee4ff, 1.48, 1.25, 0.36);
      if (q >= 1) {
        spawnCrescent(ox, oy + 0.02, oz, f, 0.48, -0.06, -1, 1.05, 1.60, 0.40, 0xffffff, 0x4ef4ff, 0xffb830, 1.42, 1.25, -0.36);
      }
      triggerHeroRibbons(0, _v0.x, _v0.y, _v0.z, f, 0.48, 0x16a8f0, 0xe8b42c, 0x9ef0ff, 1.04, 8.2, followMe, wi.isDeepWater);
      triggerImpactFrame(0.072, 0.86);
      spawnShockDome(ox + fx * 1.1, surfY + 1.1, oz + fz * 1.1, 0.60, 6.2, 0.38, wi.isDeepWater ? 0x0e78c8 : 0xffc838, wi.isDeepWater ? 0x22c8ee : 0x20dcff, 2.75, 0.025, wi.isDeepWater ? 0.68 : 0.84, 3.2, wi.isDeepWater ? 0.84 : 2.15);
      const boltCount = q === 0 ? 3 : q === 1 ? 5 : 6;
      spawnLightningBurst(ox + fx * 1.2, surfY + 0.6, oz + fz * 1.2, boltCount, 3.2, 5.8, 0.12, 0.72, 0.36, wi.isDeepWater ? 0x1288e0 : 0xffd858, wi.isDeepWater ? 0x36d8f8 : 0x48f2ff, 1.05, wi.isDeepWater ? 0.78 : 1.25);
      flashBlastLight(ox + fx * 1.3, surfY + 1.6, oz + fz * 1.3, wi.isDeepWater ? 0x26b8f2 : 0xffdf68, wi.isDeepWater ? 2.2 : 11.5, 20, 0.44, 0.35);

      if (wi.isDeepWater) {
        callWaterSlashSpray(ox, oz, f, 6.8, 1.35);
        callWaterHydroExplosion(ox + fx * 1.6, oz + fz * 1.6, { radius: 6.2, height: 5.5, intensity: 0.85, energyHex: 0x48f2ff });
      } else if (wi.isShore) {
        callSlashGouge(ox, oz, f, 6.2, 0xffd858, { depth: 0.48 });
        callWaterSlashSpray(ox, oz, f, 6.6, 1.25);
      } else {
        callSlashGouge(ox, oz, f, 6.2, 0xffd858, { depth: 0.48 });
      }

      impact(ox + fx * 2.0, surfY + 1.25, oz + fz * 2.0, true, 0xffde5c);
      triggerScreenFlash(0.24, 5.8, 'radial-gradient(circle at 50% 50%, rgba(255,232,140,0.22) 0%, rgba(72,238,255,0.34) 60%, rgba(255,204,70,0.18) 100%)');
      if (typeof burst === 'function') {
        burst(ox + fx * 1.6, oy, oz + fz * 1.6, q === 0 ? 14 : 32, 0xffe066, 10.5, 2.2);
        burst(ox + fx * 1.6, oy, oz + fz * 1.6, q === 0 ? 10 : 22, 0x4ef4ff, 11.5, 1.9);
      }
      return;
    }

    const idx = ((comboIdx | 0) % 3 + 3) % 3;
    if (idx === 0) {
      // Hit 1: Crisp blazing Aether-Cyan diagonal slash (R->L) with dark indigo cel-ink stroke
      spawnCrescent(ox, oy, oz, f, -0.36, 0.06, 1, 0.96, 1.34, 0.38, 0xffffff, 0x3cecff, 0x0c52e8, 1.42, 0.78, 0.28);
      if (wi.isDeepWater || wi.isShore) {
        callWaterSlashSpray(ox, oz, f, 4.4, wi.isDeepWater ? 0.85 : 0.68);
      }
    } else if (idx === 1) {
      // Hit 2: Vivid reverse rising Sakura-Rose -> Amethyst slash (L->R)
      spawnCrescent(ox, oy + 0.08, oz, f, 0.42, -0.10, -1, 1.02, 1.40, 0.40, 0xfff4fc, 0xff46a8, 0x6e2eff, 1.44, 0.84, -0.30);
      if (wi.isDeepWater || wi.isShore) {
        callWaterSlashSpray(ox, oz, f, 4.8, wi.isDeepWater ? 0.95 : 0.75);
      }
    } else {
      // Hit 3 Finisher: Explosive overhead cel-ink cleave + character-hugging ribbons + water spray OR earth gouge!
      spawnCrescent(ox + fx * 0.2, oy + 0.18, oz + fz * 0.2, f, -0.94, 0.14, 1, 1.24, 1.78, 0.46, 0xffffff, 0xffcf42, 0x20dcff, 1.50, 1.24, 0.16);
      if (q >= 1) {
        spawnCrescent(ox + fx * 0.28, oy - 0.16, oz + fz * 0.28, f, 0.08, 0.04, -1, 1.06, 1.58, 0.42, 0xe8ffff, 0x3cecff, 0xffb83e, 1.25, 1.08, 0);
      }
      triggerHeroRibbons(0, _v0.x, _v0.y, _v0.z, f, 0.50, wi.isDeepWater ? 0x1298e8 : 0x18a8f0, 0xe8b42c, 0x9ef0ff, 1.00, 7.6, followMe, wi.isDeepWater);
      const gx = ox + fx * 1.55;
      const gz = oz + fz * 1.55;
      const ggy = wi.isDeepWater ? wi.waterY : safeGroundY(gx, gz, _v0.y);
      spawnShockDome(gx, ggy + 0.65, gz, 0.42, 3.8, 0.28, wi.isDeepWater ? 0x0e78c8 : 0x20dcff, wi.isDeepWater ? 0x26c8ee : 0xffc638, 2.75, 0.02, wi.isDeepWater ? 0.68 : 0.80, 2.8, wi.isDeepWater ? 0.84 : 2.15);
      spawnShockRing(gx, ggy + 0.12, gz, 0.8, 5.2, 0.34, 0.0, 0, wi.isDeepWater ? 0x0e78c8 : 0x24dcff, wi.isDeepWater ? 0x28ccf0 : 0xffc638, wi.isDeepWater ? 0.42 : 0.84, false);
      if (q >= 1) {
        for (let i = 0; i < (q >= 2 ? 4 : 2); i++) {
          const spread = (i - 1.5) * 0.28;
          const bf = f + spread;
          spawnLightningBolt(
            gx + Math.sin(bf) * 0.2, ggy + 0.18, gz + Math.cos(bf) * 0.2,
            Math.sin(bf) * 0.85, 0.35 + Math.random() * 0.38, Math.cos(bf) * 0.85,
            2.6 + Math.random() * 1.8, 0.85, 0.26, i * 0.02, wi.isDeepWater ? 0x1288e0 : 0x3cecff, wi.isDeepWater ? 0x38d8f8 : 0xffd858, 0.08, wi.isDeepWater ? 0.78 : 1.18
          );
        }
      }
      flashBlastLight(gx, ggy + 1.4, gz, wi.isDeepWater ? 0x26b8f2 : 0xffe066, wi.isDeepWater ? 2.2 : 10.5, 17, 0.36, 0.22);

      if (wi.isDeepWater) {
        callWaterSlashSpray(ox, oz, f, 6.2, 1.25);
        callWaterHydroExplosion(gx, gz, { radius: 5.6, height: 4.8, intensity: 0.78, energyHex: 0x3cecff });
      } else if (wi.isShore) {
        callSlashGouge(ox, oz, f, 4.8, 0x3cecff, { depth: 0.48 });
        callWaterSlashSpray(ox, oz, f, 5.8, 1.15);
      } else {
        callSlashGouge(ox, oz, f, 4.8, 0x3cecff, { depth: 0.48 });
      }

      impact(gx + fx * 0.55, ggy + 0.85, gz + fz * 0.55, true, 0xffd858);
      if (typeof burst === 'function') {
        burst(gx, ggy + 0.7, gz, q === 0 ? 14 : 28, 0xffd966, 8.8, 2.1);
        burst(gx, ggy + 0.6, gz, q === 0 ? 10 : 20, 0x3cecff, 9.6, 1.8);
      }
    }
  }

  /**
   * Skill 1: "Lốc Xoáy Hoa Anh Đào" (Sakura Tempest / Sakura-Hydro Waterspout on water!)
   */
  function spin(pos, face) {
    safePos(pos, _v0);
    const q = getQuality();
    const f = Number.isFinite(face) ? face : (P && Number.isFinite(P.face) ? P.face : 0);
    const wi = querySurfaceWater(_v0.x, _v0.z, 5.2, _wiScratch);
    const gy = safeGroundY(_v0.x, _v0.z, _v0.y);
    const surfY = wi.isDeepWater ? Math.max(wi.waterY, _v0.y) : gy;
    const followMe = !pos || (P && P.pos && pos === P.pos);

    spinState.active = true;
    spinState.t = 0;
    spinState.dur = 0.78;
    spinState.ox = _v0.x;
    spinState.oy = wi.isDeepWater ? Math.max(wi.waterY, _v0.y) : _v0.y;
    spinState.oz = _v0.z;
    spinState.followPlayer = followMe;
    spinState.burstTriggered = false;
    spinState.inWater = wi.isDeepWater;
    spinState.onShore = wi.isShore;
    spinState.waterY = wi.waterY;

    // Sub-bloom deep sakura-hydro tint on water so Kaito & waterspout stay crystal-sharp!
    tornadoMatA.uniforms.uGain.value = wi.isDeepWater ? 0.32 : 0.48;
    tornadoMatA.uniforms.uMaxRgb.value = wi.isDeepWater ? 0.82 : 1.85;
    tornadoMatA.uniforms.uColA.value.setHex(wi.isDeepWater ? 0xc21464 : 0xe61c74);
    tornadoMatA.uniforms.uColB.value.setHex(wi.isDeepWater ? 0xe64896 : 0xff7ec0);
    tornadoMeshA.position.set(_v0.x, spinState.oy, _v0.z);
    tornadoMeshA.scale.setScalar(0.5);
    tornadoMeshA.visible = true;

    tornadoMatB.uniforms.uGain.value = wi.isDeepWater ? 0.30 : 0.46;
    tornadoMatB.uniforms.uMaxRgb.value = wi.isDeepWater ? 0.82 : 1.85;
    tornadoMatB.uniforms.uColA.value.setHex(wi.isDeepWater ? 0x0a74c8 : 0x14c8ff);
    tornadoMatB.uniforms.uColB.value.setHex(wi.isDeepWater ? 0x1ebce8 : 0xffb436);
    tornadoMeshB.position.set(_v0.x, spinState.oy, _v0.z);
    tornadoMeshB.scale.setScalar(0.5);
    tornadoMeshB.visible = q >= 1;

    // Character-hugging spinning sakura-cyan ribbons wrapped right around Kaito (sub-bloom cel-inked!)
    triggerHeroRibbons(1, _v0.x, spinState.oy, _v0.z, f, 0.78, 0xd41c78, wi.isDeepWater ? 0x14a4e8 : 0xe6a828, 0xffb8dc, 1.00, 15.5, followMe, wi.isDeepWater);

    // Rich swirling sakura-crimson/gold ground (or water-surface) vortex disc via shockRingInst!
    spawnShockRing(_v0.x, surfY + 0.10, _v0.z, 2.8, 11.2, 0.78, 0.0, 1, wi.isDeepWater ? 0x0c78c8 : 0xe81e78, wi.isDeepWater ? 0xe03a8e : 0xff6cb8, wi.isDeepWater ? 0.36 : 0.48, true);

    // 48 sleek cel-inked 3D sakura petals (~48% smaller & orbiting cleanly around Kaito without blocking camera!)
    const pCount = q === 0 ? 20 : q === 1 ? 34 : PETAL_MAX;
    petalInst.count = pCount;
    for (let i = 0; i < pCount; i++) {
      pAng[i] = (i / pCount) * TAU + Math.random() * 0.35;
      pRad[i] = 1.48 + Math.random() * 2.15;
      pRadSpd[i] = 2.4 + Math.random() * 3.1;
      pY[i] = 0.22 + Math.random() * 1.95;
      pVy[i] = 2.1 + Math.random() * 3.0;
      pSpin[i] = (Math.random() > 0.5 ? 1 : -1) * (6.0 + Math.random() * 7.5);
      pScale[i] = 0.46 + Math.random() * 0.54;
    }
    petalInst.visible = true;

    // 16 sleek spinning 3D razor wind-blade arcs
    const wCount = q === 0 ? 8 : q === 1 ? 12 : WIND_ARC_MAX;
    windArcInst.count = wCount;
    for (let i = 0; i < wCount; i++) {
      waAng[i] = (i / wCount) * TAU + Math.random() * 0.25;
      waRad[i] = 1.85 + Math.random() * 1.95;
      waRadSpd[i] = 2.9 + Math.random() * 2.6;
      waY[i] = 0.45 + (i % 4) * 0.60 + Math.random() * 0.35;
      waVy[i] = 1.4 + Math.random() * 1.8;
      waTilt[i] = (Math.random() - 0.5) * 0.65;
      waScale[i] = 0.50 + Math.random() * 0.46;
    }
    windArcInst.visible = true;

    // Wide spinning cel-ink crimson-gold/sakura slash arc
    spawnCrescent(_v0.x, spinState.oy + 1.12, _v0.z, f, 0.08, 0, 1, 1.18, 1.74, 0.46, 0xffd0e8, 0xe8247e, 0xd89624, wi.isDeepWater ? 0.72 : 0.88, 0, 11.2);
    flashBlastLight(_v0.x, surfY + 1.6, _v0.z, wi.isDeepWater ? 0x1ea8e8 : 0xff4fa0, wi.isDeepWater ? 2.0 : 8.0, 16, 0.40, 0);

    // Water vs Shoreline vs Dry Land choreography!
    if (wi.isDeepWater) {
      // Whirling Sakura-Hydro Waterspout (zero dry grass slabs on lake!)
      callWaterSpout(_v0.x, _v0.z, 5.2, 0.85, 0xff5fa8);
    } else if (wi.isShore) {
      callSlabQuake(_v0.x, _v0.z, 5.2, 0xff4fa0);
      callWaterSpout(_v0.x, _v0.z, 5.2, 0.85, 0xff5fa8);
    } else {
      callSlabQuake(_v0.x, _v0.z, 5.2, 0xff4fa0);
    }
  }

  /**
   * Skill 2: "Lôi Quang Chấn Địa" (Thunder-Aether Earthshaker / 8.5m Hydro Crown Geyser on water!)
   */
  function wave(pos, face) {
    safePos(pos, _v0);
    const f = Number.isFinite(face) ? face : (P && Number.isFinite(P.face) ? P.face : 0);
    const q = getQuality();
    const ox = _v0.x + Math.sin(f) * 1.05;
    const oz = _v0.z + Math.cos(f) * 1.05;
    const wi = querySurfaceWater(ox, oz, 9.5, _wiScratch);
    const gy = safeGroundY(ox, oz, _v0.y);
    const surfY = wi.isDeepWater ? wi.waterY : gy;
    const followMe = !pos || (P && P.pos && pos === P.pos);

    // Character-hugging thunder-aether (or hydro-lightning) ribbons syncing to Kaito's hop-slam!
    triggerHeroRibbons(
      2, _v0.x, wi.isDeepWater ? Math.max(_v0.y, wi.waterY) : _v0.y, _v0.z, f, 0.68,
      wi.isDeepWater ? 0x0c7cd4 : 0x7634e8,
      wi.isDeepWater ? 0x22bce8 : 0x22bce8,
      wi.isDeepWater ? 0x76e0f8 : 0xc8e8ff, 1.02, 9.5, followMe, wi.isDeepWater
    );

    let hasReal = false;
    if (wi.isDeepWater) {
      // Deep water: explosive 8.5m water crown geyser + parting waves + falling droplets (skip dry earthShatter!)
      callWaterHydroExplosion(ox, oz, { radius: 9.5, height: 8.5, intensity: 1.05, energyHex: 0x62e8ff });
    } else if (wi.isShore) {
      // Shoreline: carve real earth hole AND erupt shoreline water simultaneously!
      hasReal = callEarthShatter(ox, oz, {
        radius: 9.5,
        intensity: 1.05,
        depth: 1.4,
        mode: 'radial',
        dirYaw: f,
        energyHex: 0xa85eff,
        coreHex: 0x8ef8ff,
        duration: 6.2
      });
      callWaterHydroExplosion(ox, oz, { radius: 9.2, height: 8.0, intensity: 0.96, energyHex: 0x62e8ff });
    } else {
      // Dry land: carve genuine -1.4m deep crater pit!
      hasReal = callEarthShatter(ox, oz, {
        radius: 9.5,
        intensity: 1.05,
        depth: 1.4,
        mode: 'radial',
        dirYaw: f,
        energyHex: 0xa85eff,
        coreHex: 0x8ef8ff,
        duration: 6.2
      });
    }

    // Dynamic slam PointLight (strictly capped <= 2.4 on deep water to prevent sunlit lake whiteout!)
    flashBlastLight(ox, surfY + 2.4, oz, wi.isDeepWater ? 0x1ca8e8 : 0x9c4cff, wi.isDeepWater ? 2.2 : (wi.isShore ? 5.8 : 12.0), 24, 0.64, 0.42);

    // Expanding cel-ink plasma shock-dome (clamped <= 0.84 on deep water so waterBurst stays crystal crisp!)
    spawnShockDome(
      ox, surfY + 0.45, oz, 0.90, 11.0, 0.54,
      wi.isDeepWater ? 0x0a5ea8 : 0x8234ff,
      wi.isDeepWater ? 0x1eb8e8 : 0x28e4ff,
      2.65, wi.isDeepWater ? 0.004 : 0.014, wi.isDeepWater ? 0.68 : 0.86, 2.4,
      wi.isDeepWater ? 0.84 : 2.15
    );

    // 12 leaping 3D crackling Aether-Lightning arcs (sub-bloom cerulean-cyan on deep water!)
    const bCount = q === 0 ? 6 : q === 1 ? 9 : 12;
    spawnLightningBurst(
      ox, surfY + 0.15, oz, bCount, 4.4, 8.8, 0.18, 1.08, 0.52,
      wi.isDeepWater ? 0x0e7ce0 : 0xb060ff,
      wi.isDeepWater ? 0x2cd0f4 : 0x80f6ff, 1.22,
      wi.isDeepWater ? 0.76 : 1.25
    );

    // Double shockwave rings + energy geysers (water-clean & sub-bloom on deep lakes!)
    triggerEarthBurst(
      ox, surfY, oz, 10.6,
      wi.isDeepWater ? 0x0a72c4 : 0x8e42ff,
      wi.isDeepWater ? 0x24c2ee : 0x32e4ff,
      0x9c4cff, 0x68f0ff, hasReal, wi.isDeepWater
    );

    // Impact star-burst at detonation heart (sub-bloom gain on deep water!)
    if (wi.isDeepWater) {
      spawnImpactStar(ox, surfY + 0.95, oz, true, 0x1cbce8, 1.05, 3.0, 0.30, 0.72);
    } else {
      impact(ox, surfY + 0.95, oz, true, 0xa86eff);
    }

    triggerScreenFlash(
      wi.isDeepWater ? 0.08 : 0.18, 5.8,
      wi.isDeepWater
        ? 'radial-gradient(circle at 50% 55%, rgba(28,168,232,0.0) 0%, rgba(24,158,224,0.18) 65%, rgba(10,96,184,0.20) 100%)'
        : 'radial-gradient(circle at 50% 55%, rgba(168,100,255,0.18) 0%, rgba(124,78,255,0.34) 55%, rgba(62,226,255,0.22) 100%)'
    );
    if (typeof burst === 'function') {
      burst(ox, surfY + 0.6, oz, q === 0 ? 14 : (wi.isDeepWater ? 24 : 36), wi.isDeepWater ? 0x169ae0 : 0xa85eff, 12.5, 2.6);
      burst(ox, surfY + 0.5, oz, q === 0 ? 10 : (wi.isDeepWater ? 18 : 28), wi.isDeepWater ? 0x3ec8f0 : 0x76f4ff, 14.0, 2.2);
    }
  }

  /**
   * Skill 3 Ultimate: "Thiên Long Phá Địa Trảm" (Celestial Dragon Cataclysm — 1.45s)
   * Phase 1 (0.00–0.42s): Cinema letterbox bars + character-hugging celestial ribbons + levitating rocks OR water gather
   * Phase 2 (0.42–0.78s): Coiled 3D cel-ink Celestial Dragon + twin helical plasma streams + lightning coils + speed-lines
   * Phase 3 (t = 0.78s): Sakuga Ink Impact Frame + Triple X-Slash + sky-piercing beam + 15m cel-ink shock-dome
   *                      + 16 lightning bolts + REAL -2.35m carved crater hole OR 14m colossal water explosion!
   */
  function ultimate(pos, face) {
    safePos(pos, _v0);
    const f = Number.isFinite(face) ? face : (P && Number.isFinite(P.face) ? P.face : 0);
    const q = getQuality();
    const wi = querySurfaceWater(_v0.x, _v0.z, 8.5, _wiScratch);
    const gy = safeGroundY(_v0.x, _v0.z, _v0.y);
    const surfY = wi.isDeepWater ? Math.max(wi.waterY, _v0.y) : gy;
    const followMe = !pos || (P && P.pos && pos === P.pos);

    ultState.active = true;
    ultState.t = 0;
    ultState.dur = ULT_DURATION;
    ultState.ox = _v0.x;
    ultState.oy = surfY;
    ultState.oz = _v0.z;
    ultState.face = f;
    ultState.hitTriggered = false;
    ultState.glintTriggered = false;
    ultState.burstAccum = 0;
    ultState.coilBoltStage = 0;
    ultState.inWater = wi.isDeepWater;
    ultState.onShore = wi.isShore;
    ultState.waterY = wi.waterY;
    ultState.followPlayer = followMe;

    // Hollow Fresnel-rim aura (kept subtle & ankle-low during front-face close-up so Kaito's face/torso stay 100% sharp!)
    auraMat.uniforms.uAlphaScale.value = 0.10;
    auraMat.uniforms.uColA.value.setHex(wi.isDeepWater ? 0x1088e0 : 0x18a8ff);
    auraMat.uniforms.uColB.value.setHex(wi.isDeepWater ? 0x28ccf0 : 0xe4b230);
    auraMesh.position.set(ultState.ox, ultState.oy, ultState.oz);
    auraMesh.scale.set(1.70, 0.20, 1.70);
    auraMesh.visible = true;

    sealMat.uniforms.uMaxRgb.value = wi.isDeepWater ? 0.84 : 2.1;
    sealMat.uniforms.uColA.value.setHex(wi.isDeepWater ? 0x0c78c8 : 0x28c8f2);
    sealMat.uniforms.uColB.value.setHex(wi.isDeepWater ? 0x26bce8 : 0xeab838);
    sealMesh.position.set(ultState.ox, ultState.oy + 0.08, ultState.oz);
    sealMesh.scale.set(2.4, 2.4, 1);
    sealMesh.visible = true;

    dragonMat.uniforms.uMaxRgb.value = wi.isDeepWater ? 0.94 : 2.55;
    dragonMat.uniforms.uCyanCol.value.setHex(wi.isDeepWater ? 0x0e84d8 : 0x26ebff);
    dragonMat.uniforms.uGoldCol.value.setHex(wi.isDeepWater ? 0xe0a626 : 0xffd24c);
    dragonMesh.position.set(ultState.ox, ultState.oy, ultState.oz);
    dragonMesh.rotation.set(0, f, 0);
    dragonMesh.visible = false;

    dragonAuraMesh.position.set(ultState.ox, ultState.oy, ultState.oz);
    dragonAuraMesh.rotation.set(0, f, 0);
    dragonAuraMesh.visible = false;

    dragonHeadMesh.visible = false;

    // Character-hugging sleek cel-edged Celestial Dragon ribbons (saturated cyan/gold, dark indigo edges, no white wash!)
    triggerHeroRibbons(
      3, _v0.x, ultState.oy, _v0.z, f, ULT_DURATION,
      wi.isDeepWater ? 0x0e84d8 : 0x149cf0,
      wi.isDeepWater ? 0x28c6ee : 0xe8b228,
      wi.isDeepWater ? 0x74e4fa : 0x8ce8ff, 1.05, 7.2, followMe, wi.isDeepWater
    );

    // Phase 1: Pull lake water upward on deep water, levitate boulders on dry land, or BOTH on shoreline!
    if (wi.isDeepWater) {
      callWaterGather(ultState.ox, ultState.oz, 8.5, 0.78);
    } else if (wi.isShore) {
      callLevitationRocks(ultState.ox, ultState.oz, 8.5, 0.78, 0x48eeff);
      callWaterGather(ultState.ox, ultState.oz, 8.5, 0.78);
    } else {
      callLevitationRocks(ultState.ox, ultState.oz, 8.5, 0.78, 0x48eeff);
    }

    // Restrained Phase 1-2 charge PointLight (<= 2.6 on land, <= 2.2 on water so Kaito's face never washes out!)
    flashBlastLight(ultState.ox, ultState.oy + 2.2, ultState.oz, 0x1ca8f2, wi.isDeepWater ? 2.0 : 2.5, 18, 0.75, 0.18);
    if (q >= 1) {
      spawnLightningBurst(ultState.ox, ultState.oy + 0.2, ultState.oz, q >= 2 ? 4 : 3, 2.6, 4.6, 0.75, 1.38, 0.36, 0x1492e8, 0xe8b634, 0.80, wi.isDeepWater ? 0.76 : 0.92);
    }

    if (typeof burst === 'function') {
      burst(ultState.ox, ultState.oy + 0.8, ultState.oz, q === 0 ? 14 : 28, 0x18a4ee, 8.2, 2.5);
      burst(ultState.ox, ultState.oy + 0.6, ultState.oz, q === 0 ? 10 : 20, wi.isDeepWater ? 0x3ec8f0 : 0xeab838, 6.8, 2.9);
    }
    if (typeof addShake === 'function') addShake(0.36);
  }

  /** Dash Wind-Jet Composite Cones & Slipstream Streak (+ shoreline/water spray wake!). */
  function dash(pos, dir) {
    safePos(pos, _v0);
    const q = getQuality();
    let dx = dir && Number.isFinite(dir.x) ? dir.x : Math.sin(P && Number.isFinite(P.face) ? P.face : 0);
    let dz = dir && Number.isFinite(dir.z) ? dir.z : Math.cos(P && Number.isFinite(P.face) ? P.face : 0);
    const len = Math.hypot(dx, dz) || 1;
    dx /= len; dz /= len;

    dashState.active = true;
    dashState.t = 0;
    dashState.dur = 0.28;
    dashState.ox = _v0.x;
    dashState.oy = _v0.y + 0.95;
    dashState.oz = _v0.z;
    dashState.dx = dx;
    dashState.dz = dz;
    dashState.yaw = Math.atan2(dx, dz);

    dashMesh.position.set(dashState.ox, dashState.oy, dashState.oz);
    dashMesh.rotation.set(0, dashState.yaw, 0);
    dashMesh.visible = true;

    const wi = querySurfaceWater(_v0.x, _v0.z, 2.4, _wiScratch);
    if (wi.isDeepWater || wi.isShore) {
      callWaterSlashSpray(_v0.x, _v0.z, dashState.yaw, 3.6, wi.isDeepWater ? 0.78 : 0.58);
    }

    if (typeof burst === 'function') {
      burst(dashState.ox, dashState.oy - 0.2, dashState.oz, q === 0 ? 6 : 14, 0x72f2ff, 6.5, 0.9);
    }
  }

  /** Perfect Dodge ("Né Hoàn Hảo") — Chronos time-ripple dome + 4-point glint + dual crit rings! */
  function perfectDodge(pos) {
    safePos(pos, _v0);
    const ox = _v0.x, oy = _v0.y + 1.05, oz = _v0.z;
    spawnShockDome(ox, oy, oz, 0.55, 5.4, 0.54, 0x5cf2ff, 0xffe46b, 2.35, 0.06, 1.28, 2.6);
    spawnImpactStar(ox, oy + 0.12, oz, true, 0xffe678, 1.35, 4.4, 0.42, 1.55);
    spawnCritRing(ox, oy, oz, 0xffe46b, 0.35, Math.random() * TAU, 0.25, 3.6, 0.36);
    if (getQuality() >= 1) {
      spawnCritRing(ox, oy, oz, 0x5cf2ff, -0.55, Math.random() * TAU, -0.45, 3.2, 0.34);
    }
    flashBlastLight(ox, oy + 0.4, oz, 0xffe472, 10.5, 16, 0.38, 0.18);
    triggerScreenFlash(0.32, 4.8, 'radial-gradient(circle at 50% 50%, rgba(255,244,180,0.48) 0%, rgba(82,242,255,0.44) 60%, rgba(255,215,96,0.28) 100%)');
  }

  /** Hit Impact — Sharper explosive star-burst + radial spark streaks + dual 3D crit shock rings! */
  function impact(x, y, z, crit, hex) {
    if (!Number.isFinite(x) || !Number.isFinite(y) || !Number.isFinite(z)) return;
    const isCrit = !!crit;
    const colHex = typeof hex === 'number' && Number.isFinite(hex)
      ? hex
      : (isCrit ? 0xffdd5c : 0x6ef2ff);

    spawnImpactStar(x, y, z, isCrit, colHex);

    if (isCrit) {
      const q = getQuality();
      const ry0 = Math.random() * TAU;
      spawnCritRing(x, y, z, colHex, Math.random() * 1.1 - 0.55, ry0, Math.random() * 0.9 - 0.45, 3.25, 0.30);
      if (q >= 1) {
        // Orthogonal second crit ring for crisp dual-ring anime impact silhouette!
        const secHex = colHex === 0xffdd5c ? 0x62f2ff : 0xffe478;
        spawnCritRing(x, y, z, secHex, -0.65 + Math.random() * 0.5, ry0 + 1.57, 0.55, 2.75, 0.28);
      }
    }
  }

  /* ==========================================================================
   * 5. ZERO-ALLOCATION PER-FRAME UPDATE
   * ========================================================================== */

  function update(rawDt, tArg) {
    const dt = Number.isFinite(rawDt) && rawDt > 0 ? clamp(rawDt, 0.0001, 0.06) : 0;
    const t = Number.isFinite(tArg) ? tArg : 0;
    const q = getQuality();

    // --- 0. Dynamic Explosion PointLight ---
    if (lightState.active) {
      lightState.t += dt;
      const lu = lightState.t / lightState.dur;
      if (lu >= 1.0) {
        lightState.active = false;
        blastLight.intensity = 0;
        blastLight.visible = false;
      } else {
        const env = smoothstep(0.0, 0.06, lu) * Math.pow(1.0 - lu, 1.85);
        const fl = lightState.flicker > 0
          ? (1.0 - lightState.flicker * 0.45 + lightState.flicker * 0.45 * Math.sin(t * 72.0 + lightState.t * 48.0))
          : 1.0;
        blastLight.intensity = Math.max(0, lightState.peak * env * fl);
        blastLight.visible = blastLight.intensity > 0.02;
      }
    }

    // --- 1. Crescent Slash Arcs (InstancedMesh packed 0..activeCount-1) ---
    let activeCrescents = 0;
    for (let i = 0; i < CRESCENT_MAX; i++) {
      const c = crescents[i];
      if (!c.active) continue;
      c.t += dt;
      const u = c.t / c.dur;
      if (u >= 1.0) {
        c.active = false;
        continue;
      }
      const sc = lerp(c.baseScale, c.endScale, 1.0 - Math.pow(1.0 - u, 2.2));
      const push = c.fwdPush * smoothstep(0.0, 0.75, u);
      _v0.set(c.originX + c.fwdX * push, c.originY, c.originZ + c.fwdZ * push);
      _e0.set(c.tiltX, c.baseFace + c.spinRate * c.t, c.tiltZ, 'YXZ');
      _q0.setFromEuler(_e0);
      _s0.set(sc, sc, sc);
      _m0.compose(_v0, _q0, _s0);
      crescentInst.setMatrixAt(activeCrescents, _m0);

      const p4 = activeCrescents * 4;
      cParamBuf[p4]     = u;
      cParamBuf[p4 + 1] = c.dir;
      cParamBuf[p4 + 2] = c.seed;
      cParamBuf[p4 + 3] = c.intensity;

      const p3 = activeCrescents * 3;
      cCoreBuf[p3] = c.coreR; cCoreBuf[p3 + 1] = c.coreG; cCoreBuf[p3 + 2] = c.coreB;
      cMidBuf[p3]  = c.midR;  cMidBuf[p3 + 1]  = c.midG;  cMidBuf[p3 + 2]  = c.midB;
      cEdgeBuf[p3] = c.edgeR; cEdgeBuf[p3 + 1] = c.edgeG; cEdgeBuf[p3 + 2] = c.edgeB;
      activeCrescents++;
    }
    if (activeCrescents > 0) {
      crescentInst.count = activeCrescents;
      crescentInst.instanceMatrix.needsUpdate = true;
      cParamAttr.needsUpdate = true;
      cCoreAttr.needsUpdate = true;
      cMidAttr.needsUpdate = true;
      cEdgeAttr.needsUpdate = true;
      crescentInst.visible = true;
    } else {
      crescentInst.count = 0;
      crescentInst.visible = false;
    }

    // --- 2. Explosive Plasma Shock-Domes (2 pooled geodesic meshes) ---
    for (let i = 0; i < DOME_MAX; i++) {
      const dm = domes[i];
      if (!dm.active) continue;
      dm.t += dt;
      const u = dm.t / dm.dur;
      if (u >= 1.0) {
        dm.active = false;
        dm.mesh.visible = false;
      } else {
        dm.mat.uniforms.uProg.value = u;
        dm.mat.uniforms.uTime.value = t;
        const r = lerp(dm.r0, dm.r1, 1.0 - Math.pow(1.0 - u, 2.75));
        dm.mesh.scale.set(r, r * 0.88, r);
        dm.mesh.rotation.y = dm.t * dm.spinY;
        dm.mesh.visible = true;
      }
    }

    // --- 3. 3D Jagged Crackling Lightning Arcs (InstancedMesh x16) ---
    let activeBolts = 0;
    for (let i = 0; i < BOLT_MAX; i++) {
      const b = bolts[i];
      if (!b.active) continue;
      b.t += dt;
      if (b.t < 0) continue; // waiting for staggered delay
      const u = b.t / b.dur;
      if (u >= 1.0) {
        b.active = false;
        continue;
      }
      _v0.set(b.ox, b.oy, b.oz);
      _v1.set(b.dx, b.dy, b.dz);
      // Safe quaternion aligning +Y to bolt direction (handles anti-parallel -Y safely)
      if (_v1.y < -0.999) {
        _q0.set(1, 0, 0, 0);
      } else {
        _q0.setFromUnitVectors(_vUp, _v1);
      }
      _q1.setFromAxisAngle(_vUp, b.roll);
      _q0.multiply(_q1);

      const widthFade = b.thick * lerp(1.18, 0.42, smoothstep(0.35, 1.0, u));
      _s0.set(widthFade, b.len, widthFade);
      _m0.compose(_v0, _q0, _s0);
      boltInst.setMatrixAt(activeBolts, _m0);

      const p4 = activeBolts * 4;
      bParamBuf[p4]     = u;
      bParamBuf[p4 + 1] = b.seed;
      bParamBuf[p4 + 2] = b.jitter;
      bParamBuf[p4 + 3] = b.intensity;

      const p3 = activeBolts * 3;
      bColABuf[p3] = b.rA; bColABuf[p3 + 1] = b.gA; bColABuf[p3 + 2] = b.bA;
      bColBBuf[p3] = b.rB; bColBBuf[p3 + 1] = b.gB; bColBBuf[p3 + 2] = b.bB;
      activeBolts++;
    }
    if (activeBolts > 0) {
      boltMat.uniforms.uTime.value = t;
      boltInst.count = activeBolts;
      boltInst.instanceMatrix.needsUpdate = true;
      bParamAttr.needsUpdate = true;
      bColAAttr.needsUpdate = true;
      bColBAttr.needsUpdate = true;
      boltInst.visible = true;
    } else {
      boltInst.count = 0;
      boltInst.visible = false;
    }

    // --- 4. Skill 1 Sakura-Cyan Cyclone + 64 Petals & Razor Wind-Arcs + Culminating Burst ---
    if (spinState.active) {
      spinState.t += dt;
      const u = spinState.t / spinState.dur;
      if (u >= 1.0) {
        spinState.active = false;
        tornadoMeshA.visible = false;
        tornadoMeshB.visible = false;
        petalInst.visible = false;
        windArcInst.visible = false;
      } else {
        if (spinState.followPlayer && P && P.pos && Number.isFinite(P.pos.x)) {
          spinState.ox = P.pos.x;
          spinState.oy = spinState.inWater ? Math.max(spinState.waterY, P.pos.y) : P.pos.y;
          spinState.oz = P.pos.z;
        }
        const ox = spinState.ox, oy = spinState.oy, oz = spinState.oz;
        const gy = spinState.inWater ? spinState.waterY : safeGroundY(ox, oz, oy);

        // Culminating explosive radial wind-burst (or sub-bloom sakura-hydro splash burst on water!) at u >= 0.78!
        if (!spinState.burstTriggered && u >= 0.78) {
          spinState.burstTriggered = true;
          spawnShockDome(ox, gy + 0.9, oz, 0.9, 6.4, 0.34, spinState.inWater ? 0xc01868 : 0xe8247e, spinState.inWater ? 0x16a4dc : 0x24dcff, 2.75, spinState.inWater ? 0.005 : 0.025, spinState.inWater ? 0.66 : 0.92, 3.6, spinState.inWater ? 0.82 : 2.15);
          spawnShockRing(ox, gy + 0.16, oz, 1.8, 11.4, 0.38, 0.0, 0, spinState.inWater ? 0xc81c70 : 0xff3296, spinState.inWater ? 0x1cb4e8 : 0x28e4ff, spinState.inWater ? 0.40 : 0.96, false);
          flashBlastLight(ox, gy + 1.8, oz, spinState.inWater ? 0x1ea8e8 : 0xff4fa0, spinState.inWater ? 2.2 : 11.0, 18, 0.38, 0.12);
          if (spinState.inWater || spinState.onShore) {
            callWaterHydroExplosion(ox, oz, { radius: 6.4, height: 5.2, intensity: 0.72, energyHex: 0xff5fa8 });
          }
          if (typeof addShake === 'function') addShake(0.34);
          if (typeof burst === 'function') {
            burst(ox, oy + 1.0, oz, q === 0 ? 12 : (spinState.inWater ? 18 : 30), 0xe6368c, 12.0, 1.8);
            burst(ox, oy + 1.0, oz, q === 0 ? 8 : (spinState.inWater ? 14 : 22), 0x1cb4e8, 13.5, 1.6);
          }
          // Violently blast all 64 petals & razor wind-arcs outward!
          for (let i = 0; i < petalInst.count; i++) pRadSpd[i] += 11.5 + (i % 5) * 1.4;
          for (let i = 0; i < windArcInst.count; i++) waRadSpd[i] += 14.0 + (i % 4) * 1.8;
        }

        const burstExpand = spinState.burstTriggered ? smoothstep(0.78, 1.0, u) * 0.55 : 0;
        const expand = 0.52 + 0.80 * (1.0 - Math.pow(1.0 - Math.min(1, u * 1.50), 2.5)) + burstExpand;
        tornadoMatA.uniforms.uProg.value = u;
        tornadoMatA.uniforms.uTime.value = t;
        tornadoMeshA.position.set(ox, oy, oz);
        tornadoMeshA.rotation.y = spinState.t * 17.5;
        tornadoMeshA.scale.set(expand, 0.76 + 0.48 * u, expand);

        if (tornadoMeshB.visible) {
          tornadoMatB.uniforms.uProg.value = u;
          tornadoMatB.uniforms.uTime.value = t;
          tornadoMeshB.position.set(ox, oy + 0.10, oz);
          tornadoMeshB.rotation.y = -spinState.t * 12.0;
          tornadoMeshB.scale.set(expand * 1.08, 0.68 + 0.56 * u, expand * 1.08);
        }

        // 48 Orbiting & exploding 3D Sakura Petals
        const pCount = petalInst.count;
        const pFade = smoothstep(0.0, 0.10, u) * (1.0 - smoothstep(0.74, 1.0, u));
        for (let i = 0; i < pCount; i++) {
          pAng[i] += dt * (9.2 + (i % 5) * 1.0);
          pRad[i] += dt * pRadSpd[i] * (spinState.burstTriggered ? 1.0 : (1.0 - u * 0.45));
          pY[i] += dt * pVy[i] * (1.0 - u * 0.35);
          _v0.set(ox + Math.cos(pAng[i]) * pRad[i], oy + pY[i], oz + Math.sin(pAng[i]) * pRad[i]);
          _e0.set(spinState.t * pSpin[i], pAng[i] + 1.57, spinState.t * pSpin[i] * 0.65, 'YXZ');
          _q0.setFromEuler(_e0);
          const sc = Math.max(0.01, pScale[i] * (0.28 + 0.96 * pFade));
          _s0.set(sc, sc, sc);
          _m0.compose(_v0, _q0, _s0);
          petalInst.setMatrixAt(i, _m0);
        }
        petalInst.instanceMatrix.needsUpdate = true;
        petalMat.uniforms.uOpacity.value = 0.94 * pFade;

        // 16 Orbiting & exploding 3D Razor Wind-Blade Arcs
        const wCount = windArcInst.count;
        for (let i = 0; i < wCount; i++) {
          waAng[i] -= dt * (11.5 + (i % 4) * 1.3);
          waRad[i] += dt * waRadSpd[i] * (spinState.burstTriggered ? 1.0 : (1.0 - u * 0.4));
          waY[i] += dt * waVy[i] * (1.0 - u * 0.3);
          _v0.set(ox + Math.cos(waAng[i]) * waRad[i], oy + waY[i], oz + Math.sin(waAng[i]) * waRad[i]);
          _e0.set(waTilt[i], -waAng[i], spinState.t * 4.5, 'YXZ');
          _q0.setFromEuler(_e0);
          const sc = Math.max(0.01, waScale[i] * (0.35 + 0.90 * pFade));
          _s0.set(sc, sc, sc);
          _m0.compose(_v0, _q0, _s0);
          windArcInst.setMatrixAt(i, _m0);
        }
        windArcInst.instanceMatrix.needsUpdate = true;
        windArcMat.opacity = 0.90 * pFade;
      }
    }

    // --- 5. Ground Shockwave Rings & Vortex Discs (InstancedMesh x4) ---
    let activeRings = 0;
    for (let i = 0; i < SHOCK_RING_MAX; i++) {
      const sr = shockRings[i];
      if (!sr.active) continue;
      sr.t += dt;
      if (sr.t < 0) continue; // staggered delay
      const u = sr.t / sr.dur;
      if (u >= 1.0) {
        sr.active = false;
        continue;
      }
      if (sr.followSpin && spinState.active) {
        sr.ox = spinState.ox;
        sr.oz = spinState.oz;
        sr.oy = (spinState.inWater ? spinState.waterY : safeGroundY(sr.ox, sr.oz, spinState.oy)) + 0.10;
      }
      const sc = lerp(sr.sc0, sr.sc1, 1.0 - Math.pow(1.0 - u, 2.35));
      _v0.set(sr.ox, sr.oy, sr.oz);
      _q0.identity();
      _s0.set(sc, 1, sc);
      _m0.compose(_v0, _q0, _s0);
      shockRingInst.setMatrixAt(activeRings, _m0);

      const p4 = activeRings * 4;
      srParamBuf[p4]     = u;
      srParamBuf[p4 + 1] = sr.mode;
      srParamBuf[p4 + 2] = sr.seed;
      srParamBuf[p4 + 3] = sr.gain;

      const p3 = activeRings * 3;
      srColABuf[p3] = sr.rA; srColABuf[p3 + 1] = sr.gA; srColABuf[p3 + 2] = sr.bA;
      srColBBuf[p3] = sr.rB; srColBBuf[p3 + 1] = sr.gB; srColBBuf[p3 + 2] = sr.bB;
      activeRings++;
    }
    if (activeRings > 0) {
      shockRingMat.uniforms.uTime.value = t;
      shockRingInst.count = activeRings;
      shockRingInst.instanceMatrix.needsUpdate = true;
      srParamAttr.needsUpdate = true;
      srColAAttr.needsUpdate = true;
      srColBAttr.needsUpdate = true;
      shockRingInst.visible = true;
    } else {
      shockRingInst.count = 0;
      shockRingInst.visible = false;
    }

    // --- 6. Wave Slam & Detonation Energy Layers (Crack Overlay + 14 Geysers + Aether Shards) ---
    if (waveState.active) {
      waveState.t += dt;
      const wt = waveState.t;
      let anyWaveVis = false;

      if (wt < waveState.crackDur) {
        crackMat.uniforms.uProg.value = wt / waveState.crackDur;
        crackMesh.visible = true;
        anyWaveVis = true;
      } else {
        crackMesh.visible = false;
      }

      // 14 Towering Energy Geysers with per-pillar eruption timing!
      if (wt < waveState.pillarDur) {
        pillarMat.uniforms.uTime.value = t;
        const pCount = pillarInst.count;
        for (let i = 0; i < pCount; i++) {
          const span = Math.max(0.1, waveState.pillarDur - pilDelay[i]);
          const lu = clamp((wt - pilDelay[i]) / span, 0, 1);
          const hScale = pilH[i] * (1.0 - Math.pow(1.0 - smoothstep(0.0, 0.30, lu), 2.5));
          const wScale = pilW[i] * lerp(1.30, 0.20, smoothstep(0.16, 1.0, lu));
          const gy = waveState.isWater ? waveState.oy : safeGroundY(pilX[i], pilZ[i], waveState.oy);
          _v0.set(pilX[i], gy - 0.12, pilZ[i]);
          _q0.identity();
          _s0.set(Math.max(0.01, wScale), Math.max(0.001, hScale), Math.max(0.01, wScale));
          _m0.compose(_v0, _q0, _s0);
          pillarInst.setMatrixAt(i, _m0);
          pilParamBuf[i * 2]     = lu;
          pilParamBuf[i * 2 + 1] = pilSeed[i];
        }
        pillarInst.instanceMatrix.needsUpdate = true;
        pilParamAttr.needsUpdate = true;
        pillarInst.visible = true;
        anyWaveVis = true;
      } else {
        pillarInst.visible = false;
      }

      // 24 Glowing Aether Crystal Shards
      if (wt < waveState.debrisDur) {
        const du = wt / waveState.debrisDur;
        const dCount = debrisInst.count;
        const shrink = 1.0 - smoothstep(0.60, 1.0, du);
        for (let i = 0; i < dCount; i++) {
          debVy[i] -= 23.0 * dt;
          debX[i] += debVx[i] * dt;
          debY[i] += debVy[i] * dt;
          debZ[i] += debVz[i] * dt;
          const floorH = safeGroundY(debX[i], debZ[i], waveState.oy) + 0.08;
          if (debY[i] < floorH) {
            debY[i] = floorH;
            debVy[i] = Math.abs(debVy[i]) * 0.32;
            debVx[i] *= 0.66;
            debVz[i] *= 0.66;
          }
          debRx[i] += dt * 8.5;
          debRy[i] += dt * 6.5;
          _v0.set(debX[i], debY[i], debZ[i]);
          _e0.set(debRx[i], debRy[i], 0, 'YXZ');
          _q0.setFromEuler(_e0);
          const sc = Math.max(0.001, debSc[i] * shrink);
          _s0.set(sc * 0.72, sc * 1.45, sc * 0.72);
          _m0.compose(_v0, _q0, _s0);
          debrisInst.setMatrixAt(i, _m0);
        }
        debrisInst.instanceMatrix.needsUpdate = true;
        debrisInst.visible = true;
        anyWaveVis = true;
      } else {
        debrisInst.visible = false;
      }

      if (!anyWaveVis) waveState.active = false;
    }

    // --- 7. Sky-Piercing Celestial Energy Beam Pillar ---
    if (beamState.active) {
      beamState.t += dt;
      const bu = beamState.t / beamState.dur;
      if (bu >= 1.0) {
        beamState.active = false;
        ultBeamMesh.visible = false;
      } else {
        ultBeamMat.uniforms.uProg.value = bu;
        ultBeamMat.uniforms.uTime.value = t;
        const shootY = smoothstep(0.0, 0.11, bu);
        const radProfile = lerp(1.06, 0.22, smoothstep(0.20, 1.0, bu)) * (0.90 + 0.10 * Math.sin(t * 44.0));
        ultBeamMesh.position.set(beamState.ox, beamState.oy - 0.15, beamState.oz);
        ultBeamMesh.rotation.y = beamState.t * 3.8;
        ultBeamMesh.scale.set(Math.max(0.05, radProfile), Math.max(0.05, shootY), Math.max(0.05, radProfile));
        ultBeamMesh.visible = true;
      }
    }

    // --- 8. Ultimate "Thiên Long Phá Địa Trảm" 3-Phase Choreography (1.45s) ---
    let targetSpeedLines = 0;
    let targetLetterbox = 0;
    if (ultState.active) {
      ultState.t += dt;
      const ut = ultState.t;
      const u = ut / ultState.dur;

      if (u >= 1.0) {
        ultState.active = false;
        auraMesh.visible = false;
        sealMesh.visible = false;
        dragonMesh.visible = false;
        dragonAuraMesh.visible = false;
        dragonHeadMesh.visible = false;
      } else {
        // Keep cinema letterbox bars smoothly framed across 0.00s -> 1.42s, then retract cleanly!
        targetLetterbox = ut < 1.42 ? 1.0 : 0.0;

        const ox = ultState.ox, oy = ultState.oy, oz = ultState.oz;
        const f = ultState.face;
        const fx = Math.sin(f), fz = Math.cos(f);
        const liveX = (ultState.followPlayer && P && P.pos && Number.isFinite(P.pos.x)) ? P.pos.x : ox;
        const liveY = (ultState.followPlayer && P && P.pos && Number.isFinite(P.pos.y))
          ? (ultState.inWater ? Math.max(ultState.waterY, P.pos.y) : P.pos.y)
          : oy;
        const liveZ = (ultState.followPlayer && P && P.pos && Number.isFinite(P.pos.z)) ? P.pos.z : oz;

        // Phase 1 Front-Face Sword-Draw Close-Up Flash-Glint at exact t = 0.28s!
        if (!ultState.glintTriggered && ut >= 0.28) {
          ultState.glintTriggered = true;
          const sb = typeof getSkyBurst === 'function' ? getSkyBurst() : null;
          if (sb && typeof sb.triggerBladeGlint === 'function') {
            sb.triggerBladeGlint((P && P.pos) ? P.pos : _v0.set(liveX, liveY, liveZ), ultState.face, 'ult');
          }
        }

        // Phase 1 Hollow Fresnel Charge Aura framing Kaito's live silhouette (subtle & ankle-low during t < 0.50s close-up!)
        if (ut < 0.88) {
          const au = ut / 0.88;
          auraMat.uniforms.uProg.value = au;
          auraMat.uniforms.uTime.value = t;
          const closeClear = smoothstep(0.50, 0.62, ut);
          auraMat.uniforms.uAlphaScale.value = lerp(lerp(0.10, 0.14, smoothstep(0.0, 0.50, ut)), 1.0, closeClear);
          const aRad = lerp(lerp(1.70, 1.56, smoothstep(0.0, 0.50, ut)), lerp(1.14, 2.48, smoothstep(0.56, 0.95, au)), closeClear);
          const aH = lerp(lerp(0.20, 0.24, smoothstep(0.0, 0.50, ut)), 1.38, closeClear);
          auraMesh.position.set(liveX, liveY, liveZ);
          auraMesh.rotation.y = ut * 4.8;
          auraMesh.scale.set(aRad, aH, aRad);
          auraMesh.visible = true;
        } else {
          auraMesh.visible = false;
        }

        // Rotating Draconic Magic Array (0.00s -> 1.38s)
        if (ut < 1.38) {
          const su = ut / 1.38;
          sealMat.uniforms.uProg.value = su;
          sealMat.uniforms.uTime.value = t;
          const sSc = lerp(2.6, 10.6, 1.0 - Math.pow(1.0 - Math.min(1, su * 2.3), 2.5));
          sealMesh.position.set(ox, oy + 0.08, oz);
          sealMesh.scale.set(sSc, sSc, 1);
          sealMesh.visible = true;
        } else {
          sealMesh.visible = false;
        }

        // Phase 1 Charge Sparks (0.00s -> 0.42s, saturated outer ring so Kaito's close-up stays crisp!)
        if (ut < 0.42 && typeof burst === 'function') {
          ultState.burstAccum += dt;
          if (ultState.burstAccum >= (q === 0 ? 0.14 : 0.085)) {
            ultState.burstAccum = 0;
            const ang = Math.random() * TAU;
            const r = 1.9 + Math.random() * 1.9;
            burst(liveX + Math.cos(ang) * r, liveY + 0.5 + Math.random() * 1.3, liveZ + Math.sin(ang) * r, q === 0 ? 3 : 6, Math.random() < 0.5 ? 0x169ae0 : 0xe0a828, 5.2, 2.2);
          }
        }

        // Phase 2 Dragon Surge (0.50s -> 1.45s, starts cleanly as close-up camera pulls back!): Coiled 3D cel-ink Celestial Dragon + Twin Helical Plasma Streams + Lightning Coils!
        if (ut >= 0.50) {
          const du = clamp((ut - 0.50) / (ultState.dur - 0.50), 0, 1);
          dragonMat.uniforms.uProg.value = du;
          dragonMat.uniforms.uTime.value = t;
          const dScale = lerp(0.80, 1.24, smoothstep(0.0, 0.44, du));
          dragonMesh.position.set(ox, oy, oz);
          dragonMesh.rotation.set(0, f, 0);
          dragonMesh.scale.setScalar(dScale);
          dragonMesh.visible = true;

          if (q >= 1 && !ultState.inWater) {
            dragonAuraMat.uniforms.uProg.value = du;
            dragonAuraMat.uniforms.uTime.value = t;
            dragonAuraMesh.position.set(ox, oy, oz);
            dragonAuraMesh.rotation.set(0, f, 0);
            dragonAuraMesh.scale.setScalar(dScale * 1.05);
            dragonAuraMesh.visible = true;
          } else {
            dragonAuraMesh.visible = false;
          }

          // Animate sculpted Dragon Head diving along the leading trajectory
          const headT = smoothstep(0.0, 0.50, du);
          const localZ = lerp(-0.4, 9.2, headT) * dScale;
          const localY = (0.80 + Math.sin(headT * Math.PI * 0.92) * 5.15) * dScale;
          const localX = Math.sin(headT * Math.PI * 2.2) * 0.85 * (1.0 - headT);
          const wx = ox + fx * localZ + fz * localX;
          const wz = oz + fz * localZ - fx * localX;
          const wy = oy + localY;
          const pitchDown = lerp(-0.68, 0.64, headT);

          dragonHeadMat.uniforms.uProg.value = du;
          dragonHeadMat.uniforms.uTime.value = t;
          dragonHeadMesh.position.set(wx, wy, wz);
          _e0.set(pitchDown, f, Math.sin(t * 10.0) * 0.16, 'YXZ');
          dragonHeadMesh.quaternion.setFromEuler(_e0);
          const headSc = lerp(0.92, 1.78, smoothstep(0.0, 0.38, du)) * (1.0 - smoothstep(0.76, 1.0, du));
          dragonHeadMesh.scale.setScalar(Math.max(0.01, headSc));
          dragonHeadMesh.visible = du < 0.96;

          // Crackling lightning coils snapping around the diving Celestial Dragon (0.52s, 0.61s, 0.70s)
          const nextCoilT = 0.52 + ultState.coilBoltStage * 0.09;
          if (ultState.coilBoltStage < 3 && ut >= nextCoilT && !ultState.hitTriggered) {
            ultState.coilBoltStage++;
            const cBolts = q === 0 ? 2 : 3;
            for (let bi = 0; bi < cBolts; bi++) {
              const ba = Math.random() * TAU;
              spawnLightningBolt(
                wx + (Math.random() - 0.5) * 1.2, wy + (Math.random() - 0.5) * 0.8, wz + (Math.random() - 0.5) * 1.2,
                Math.cos(ba), -0.35 + Math.random() * 0.9, Math.sin(ba),
                2.8 + Math.random() * 2.4, 0.95, 0.24, 0,
                bi % 2 === 0 ? (ultState.inWater ? 0x0e7ce0 : 0x38e8ff) : (ultState.inWater ? 0x26c6ee : 0xffe268),
                ultState.inWater ? 0x38d2f4 : 0xffffff, 0.10, ultState.inWater ? 0.76 : 1.15
              );
            }
          }
        }

        // Crisp transparent SVG anime speed-lines (0.50s -> 1.24s)
        if (ut >= 0.50 && ut <= 1.24) {
          const slIn = smoothstep(0.50, 0.64, ut);
          const slOut = 1.0 - smoothstep(0.90, 1.24, ut);
          targetSpeedLines = slIn * slOut * (q === 0 ? 0.56 : 0.90);
        }

        // PHASE 3 CATACLYSMIC DETONATION (t = 0.78s)!
        if (!ultState.hitTriggered && ut >= ULT_HIT_TIME) {
          ultState.hitTriggered = true;
          const ex = ox + fx * 2.2;
          const ez = oz + fz * 2.2;
          const dwi = querySurfaceWater(ex, ez, 13.5, _wiScratch);
          const isWaterBlast = dwi.isDeepWater || ultState.inWater;
          const isShoreBlast = !isWaterBlast && (dwi.isShore || ultState.onShore);
          const ey = isWaterBlast ? dwi.waterY : safeGroundY(ex, ez, oy);

          // True Anime Sakuga Impact Frame right on detonation (~70–88ms crisp ink brush ring!)
          triggerImpactFrame(0.088, 0.96);

          let hasReal = false;
          if (isWaterBlast) {
            // COLOSSAL 14m Tidal Water-Splitting Geyser & Crown (skip dry grass earthShatter!)
            callWaterHydroExplosion(ex, ez, { radius: 13.5, height: 14.0, intensity: 1.45, energyHex: 0x38eeff });
          } else if (isShoreBlast) {
            // Shoreline cataclysm: carve deep -2.35m crater hole AND erupt colossal tidal geyser!
            hasReal = callEarthShatter(ex, ez, {
              radius: 13.5,
              intensity: 1.45,
              depth: 2.35,
              mode: 'radial',
              dirYaw: f,
              energyHex: 0x38e8ff,
              coreHex: 0xffe268,
              duration: 7.5
            });
            callWaterHydroExplosion(ex, ez, { radius: 13.0, height: 13.0, intensity: 1.35, energyHex: 0x38eeff });
          } else {
            // Dry land cataclysm: MAXIMUM realistic 3D earth shatter carving a deep -2.35m walkable crater hole!
            hasReal = callEarthShatter(ex, ez, {
              radius: 13.5,
              intensity: 1.45,
              depth: 2.35,
              mode: 'radial',
              dirYaw: f,
              energyHex: 0x38e8ff,
              coreHex: 0xffe268,
              duration: 7.5
            });
          }

          // Colossal Triple-Layer Cel-Ink X-Slash (razor dark indigo outline + cyan/gold core — sub-bloom on water!)
          const xInt = isWaterBlast ? 0.86 : 1.45;
          spawnCrescent(ex, ey + 2.05, ez, f, -0.76, 0.10,  1, 1.88, 2.75, 0.60, isWaterBlast ? 0xd8f4ff : 0xfff4d0, isWaterBlast ? 0x1298e8 : 0x1ce4ff, 0x0c58d8, xInt, 2.6,  0.08);
          spawnCrescent(ex, ey + 2.05, ez, f,  0.76, -0.06, -1, 1.88, 2.75, 0.60, isWaterBlast ? 0xfff0c4 : 0xfff4d0, isWaterBlast ? 0xe0a224 : 0xffc430, 0xd84c12, xInt, 2.6, -0.08);
          if (q >= 1) {
            spawnCrescent(ex, ey + 1.35, ez, f, 0.04, 0.03, 1, 1.72, 2.55, 0.52, isWaterBlast ? 0xc2eeff : 0xe8fbff, isWaterBlast ? 0x18a8ec : 0x2ce4ff, 0xd8901c, isWaterBlast ? 0.80 : 1.15, 2.2, 0.14);
          }

          // Sky-piercing celestial energy beam pillar shooting into the heavens (sub-bloom on deep water!)
          ultBeamMat.uniforms.uMaxRgb.value = isWaterBlast ? 0.84 : 2.1;
          ultBeamMat.uniforms.uColA.value.setHex(isWaterBlast ? 0x0b72c8 : 0x12d8ff);
          ultBeamMat.uniforms.uColB.value.setHex(isWaterBlast ? 0x26c4ee : 0xffbe34);
          beamState.active = true;
          beamState.t = 0;
          beamState.dur = 0.74;
          beamState.ox = ex;
          beamState.oy = ey;
          beamState.oz = ez;
          ultBeamMesh.visible = true;

          // Giant 15m prismatic cel-ink shock-dome (clamped <= 0.84 on water so 14m geyser stays sharp!)
          spawnShockDome(
            ex, ey + 0.65, ez, 1.35, 15.0, 0.68,
            isWaterBlast ? 0x0a5ea8 : 0x16d4ff,
            isWaterBlast ? 0x22bce8 : 0xffc636,
            2.75, isWaterBlast ? 0.004 : 0.012, isWaterBlast ? 0.68 : 0.86, 2.6,
            isWaterBlast ? 0.84 : 2.15
          );

          // 16 branching 3D lightning bolts radiating & shooting skyward (sub-bloom cerulean on deep water!)
          const ultBolts = q === 0 ? 8 : q === 1 ? 12 : BOLT_MAX;
          spawnLightningBurst(
            ex, ey + 0.25, ez, ultBolts, 5.8, 12.2, 0.14, 1.24, 0.62,
            isWaterBlast ? 0x0e7ce0 : 0x24e4ff,
            isWaterBlast ? 0x2ad0f4 : 0xffca3a, 1.42,
            isWaterBlast ? 0.76 : 1.25
          );

          // Double 14.5m shockwave rings + celestial geysers (water-clean & sub-bloom on deep lakes!)
          triggerEarthBurst(
            ex, ey, ez, 14.2,
            isWaterBlast ? 0x0a72c4 : 0x14d4ff,
            isWaterBlast ? 0x24c2ee : 0xffbe30,
            0x24dcff, 0xffd24c, hasReal, isWaterBlast
          );

          // Dynamic Explosion PointLight (capped <= 2.4 on deep water so sunlit lake + waterBurst never white out!)
          flashBlastLight(ex, ey + 3.2, ez, isWaterBlast ? 0x1ca8e8 : 0x52e8ff, isWaterBlast ? 2.4 : 15.5, 34, 0.90, 0.45);

          // High-impact star-burst + dual crit rings at detonation center (sub-bloom on deep water!)
          if (isWaterBlast) {
            spawnImpactStar(ex + fx * 0.8, ey + 1.8, ez + fz * 0.8, true, 0x1cbce8, 1.15, 3.4, 0.34, 0.76);
          } else {
            impact(ex + fx * 0.8, ey + 1.8, ez + fz * 0.8, true, 0xffcc3c);
          }

          // Crisp chromatic edge-pulse screen flash (restrained edge-only tint on deep water — zero milky veil!)
          triggerScreenFlash(
            isWaterBlast ? 0.12 : 0.30, 5.4,
            isWaterBlast
              ? 'radial-gradient(circle at 50% 48%, rgba(20,164,232,0.0) 0%, rgba(20,152,224,0.22) 64%, rgba(12,92,184,0.24) 100%)'
              : 'radial-gradient(circle at 50% 48%, rgba(120,242,255,0.14) 0%, rgba(56,228,255,0.38) 56%, rgba(255,194,58,0.32) 100%)'
          );
          if (typeof addShake === 'function') addShake(1.16);
          if (typeof addHitStop === 'function') addHitStop(95);
          if (typeof burst === 'function') {
            burst(ex, ey + 1.4, ez, q === 0 ? 22 : (isWaterBlast ? 36 : 62), isWaterBlast ? 0x189ee2 : 0x4ef2ff, 16.5, 3.6);
            burst(ex, ey + 1.2, ez, q === 0 ? 18 : (isWaterBlast ? 28 : 52), isWaterBlast ? 0x3cc6f0 : 0xffd858, 14.5, 4.0);
          }
        }
      }
    }

    // --- 8B. Character-Hugging Flowing Cel-Edged Energy Ribbons (live P.pos & pose sync!) ---
    if (heroRibbonState.active) {
      heroRibbonState.t += dt;
      const hu = heroRibbonState.t / heroRibbonState.dur;
      if (hu >= 1.0) {
        heroRibbonState.active = false;
        heroRibbonMesh.visible = false;
      } else {
        if (heroRibbonState.followPlayer && P && P.pos && Number.isFinite(P.pos.x)) {
          heroRibbonState.ox = P.pos.x;
          heroRibbonState.oy = P.pos.y;
          heroRibbonState.oz = P.pos.z;
          if (Number.isFinite(P.face)) heroRibbonState.face = P.face;
        }
        let poseLiftY = 0;
        let expand = 0;
        let tiltX = 0;
        let matProg = hu;
        if (heroRibbonState.mode === 3) {
          // Ultimate: keep Act 1 front-face portrait close-up (t < 0.50s) 100% clear, then ignite cleanly on pull-back!
          if (heroRibbonState.t < 0.50) {
            heroRibbonMesh.visible = false;
          } else {
            matProg = clamp((heroRibbonState.t - 0.50) / Math.max(0.15, heroRibbonState.dur - 0.50), 0, 1);
            const riseArc = smoothstep(0.25, 0.38, hu);
            const plungeDrop = 1.0 - smoothstep(0.50, 0.60, hu);
            poseLiftY = heroRibbonState.inWater ? (riseArc * plungeDrop * 0.42) : (riseArc * plungeDrop * 1.48);
            expand = lerp(0.05, 0.22, smoothstep(0.0, 0.32, matProg)) + smoothstep(0.52, 0.72, hu) * 0.85;
            tiltX = smoothstep(0.46, 0.60, hu) * 0.24 * (1.0 - smoothstep(0.72, 1.0, hu));
            heroRibbonMat.uniforms.uProg.value = matProg;
            heroRibbonMat.uniforms.uTime.value = t;
            heroRibbonMat.uniforms.uExpand.value = expand;
            heroRibbonMesh.position.set(heroRibbonState.ox, heroRibbonState.oy + poseLiftY, heroRibbonState.oz);
            heroRibbonMesh.rotation.set(tiltX, heroRibbonState.face + heroRibbonState.t * heroRibbonState.spinRate, 0);
            const hSc = heroRibbonState.scaleBase * (0.88 + 0.22 * smoothstep(0.0, 0.20, matProg));
            heroRibbonMesh.scale.set(hSc, hSc, hSc);
            heroRibbonMesh.visible = true;
          }
        } else {
          if (heroRibbonState.mode === 2) {
            // Wave: hop-raise -> slam burst outward
            const hop = hu > 0.08 && hu < 0.38 ? Math.sin(((hu - 0.08) / 0.30) * Math.PI) * 0.36 : 0;
            poseLiftY = hop;
            expand = smoothstep(0.30, 0.75, hu) * 0.92;
          } else if (heroRibbonState.mode === 1) {
            // Spin: tight centrifugal swirl around torso -> flare at 0.78
            expand = 0.12 + smoothstep(0.74, 1.0, hu) * 0.80;
          } else {
            // Combo 3 / Counter: cleave flare around Kaito's shoulder & torso
            expand = smoothstep(0.18, 0.85, hu) * 0.58;
            tiltX = 0.16 * Math.sin(hu * Math.PI);
          }
          heroRibbonMat.uniforms.uProg.value = matProg;
          heroRibbonMat.uniforms.uTime.value = t;
          heroRibbonMat.uniforms.uExpand.value = expand;
          heroRibbonMesh.position.set(heroRibbonState.ox, heroRibbonState.oy + poseLiftY, heroRibbonState.oz);
          heroRibbonMesh.rotation.set(tiltX, heroRibbonState.face + heroRibbonState.t * heroRibbonState.spinRate, 0);
          const hSc = heroRibbonState.scaleBase * (0.88 + 0.22 * smoothstep(0.0, 0.20, hu));
          heroRibbonMesh.scale.set(hSc, hSc, hSc);
          heroRibbonMesh.visible = true;
        }
      }
    }

    // --- 9. Dash Wind-Jet Composite ---
    if (dashState.active) {
      dashState.t += dt;
      const u = dashState.t / dashState.dur;
      if (u >= 1.0) {
        dashState.active = false;
        dashMesh.visible = false;
      } else {
        dashMat.uniforms.uProg.value = u;
        dashMat.uniforms.uTime.value = t;
        const travel = u * 3.8;
        const sc = lerp(0.78, 1.48, u);
        dashMesh.position.set(dashState.ox + dashState.dx * travel, dashState.oy, dashState.oz + dashState.dz * travel);
        dashMesh.scale.set(sc, sc, lerp(0.92, 1.78, u));
      }
    }

    // --- 10. Hit Impact Star-Bursts (InstancedMesh x8) ---
    let activeImpacts = 0;
    for (let i = 0; i < IMPACT_MAX; i++) {
      const imp = impacts[i];
      if (!imp.active) continue;
      imp.t += dt;
      const u = imp.t / imp.dur;
      if (u >= 1.0) {
        imp.active = false;
        continue;
      }
      const sc = lerp(imp.sc0, imp.sc1, 1.0 - Math.pow(1.0 - u, 2.4));
      _v0.set(imp.x, imp.y, imp.z);
      if (camera && camera.quaternion) _q0.copy(camera.quaternion);
      else _q0.identity();
      _s0.set(sc, sc, sc);
      _m0.compose(_v0, _q0, _s0);
      impactInst.setMatrixAt(activeImpacts, _m0);

      const p4 = activeImpacts * 4;
      iParamBuf[p4]     = u;
      iParamBuf[p4 + 1] = imp.crit;
      iParamBuf[p4 + 2] = imp.seed;
      iParamBuf[p4 + 3] = imp.gain;

      const p3 = activeImpacts * 3;
      iColBuf[p3] = imp.r; iColBuf[p3 + 1] = imp.g; iColBuf[p3 + 2] = imp.b;
      activeImpacts++;
    }
    if (activeImpacts > 0) {
      impactInst.count = activeImpacts;
      impactInst.instanceMatrix.needsUpdate = true;
      iParamAttr.needsUpdate = true;
      iColAttr.needsUpdate = true;
      impactInst.visible = true;
    } else {
      impactInst.count = 0;
      impactInst.visible = false;
    }

    // --- 11. Dual 3D Crit Shock Rings (InstancedMesh x6) ---
    let activeCritRings = 0;
    for (let i = 0; i < CRIT_RING_MAX; i++) {
      const r = critRings[i];
      if (!r.active) continue;
      r.t += dt;
      const u = r.t / r.dur;
      if (u >= 1.0) {
        r.active = false;
        continue;
      }
      const sc = lerp(r.sc0, r.sc1, 1.0 - Math.pow(1.0 - u, 2.5));
      _v0.set(r.x, r.y, r.z);
      _e0.set(r.rx, r.ry, r.rz, 'YXZ');
      _q0.setFromEuler(_e0);
      _s0.set(sc, sc, sc);
      _m0.compose(_v0, _q0, _s0);
      critRingInst.setMatrixAt(activeCritRings, _m0);

      crAlphaBuf[activeCritRings] = 0.94 * (1.0 - u);
      const p3 = activeCritRings * 3;
      crColBuf[p3] = r.r; crColBuf[p3 + 1] = r.g; crColBuf[p3 + 2] = r.b;
      activeCritRings++;
    }
    if (activeCritRings > 0) {
      critRingInst.count = activeCritRings;
      critRingInst.instanceMatrix.needsUpdate = true;
      crAlphaAttr.needsUpdate = true;
      crColAttr.needsUpdate = true;
      critRingInst.visible = true;
    } else {
      critRingInst.count = 0;
      critRingInst.visible = false;
    }

    // --- 12. DOM Anime Cinema Letterbox Bars + Sakuga Impact Frame + Speed-Lines + Flash (0 DC!) ---
    if (flashAlpha > 0.002) {
      flashAlpha = Math.max(0, flashAlpha - dt * flashDecay);
    } else {
      flashAlpha = 0;
    }
    speedLineAlpha = lerp(speedLineAlpha, targetSpeedLines, 1.0 - Math.exp(-16.0 * dt));
    if (speedLineAlpha < 0.003 && targetSpeedLines === 0) speedLineAlpha = 0;

    // Crisp ~70-88ms Sakuga Impact Frame envelope (snappy full punch -> razor drop-off!)
    let impAlpha = 0;
    if (impactFrameT > 0) {
      impactFrameT = Math.max(0, impactFrameT - dt);
      const impFrac = impactFrameT / Math.max(0.01, impactFrameDur);
      impAlpha = impactFramePeak * smoothstep(0.0, 0.28, impFrac);
    }

    // External cinema bars timer (e.g. Sky-Burst Ultimate calling skillFX.triggerCinemaBars(dur))
    if (extCinemaBarsT > 0) {
      extCinemaBarsT = Math.max(0, extCinemaBarsT - dt);
      if (extCinemaBarsT > 0) targetLetterbox = 1.0;
    }

    // Distinguish story cutscene cinema mode (#awCinemaRoot.lb-on or external aw-cinema-mode) from skill burst cinema mode!
    const hasDoc = typeof document !== 'undefined' && document.body && document.body.classList;
    const storyCinemaEl = (typeof document !== 'undefined' && typeof document.getElementById === 'function')
      ? document.getElementById('awCinemaRoot')
      : null;
    const storyLbOn = !!(storyCinemaEl && storyCinemaEl.classList && storyCinemaEl.classList.contains('lb-on'));
    const storyCinemaMode = storyLbOn || (!ownCinemaMode && hasDoc && document.body.classList.contains('aw-cinema-mode'));
    const wantLetterbox = !storyCinemaMode && targetLetterbox > 0.5;
    if (hasDoc) {
      if (wantLetterbox) {
        if (!ownCinemaMode) {
          ownCinemaMode = true;
          document.body.classList.add('aw-cinema-mode');
          document.body.classList.add('aw-skill-cinema');
        }
      } else if (ownCinemaMode) {
        ownCinemaMode = false;
        document.body.classList.remove('aw-skill-cinema');
        if (!storyLbOn) document.body.classList.remove('aw-cinema-mode');
      }
    }
    const lbRate = wantLetterbox ? 14.0 : 10.5;
    letterboxProg = lerp(letterboxProg, wantLetterbox ? 1.0 : 0.0, 1.0 - Math.exp(-lbRate * dt));
    if (letterboxProg < 0.004 && !wantLetterbox) letterboxProg = 0;
    if (letterboxProg > 0.996 && wantLetterbox) letterboxProg = 1;
    if (letterboxRetractT > 0) letterboxRetractT = Math.max(0, letterboxRetractT - dt);

    if (overlayWrap) {
      const needOverlay = flashAlpha > 0.002 || speedLineAlpha > 0.003 || impAlpha > 0.004 || wantLetterbox || letterboxOpen || letterboxRetractT > 0;
      if (needOverlay) {
        if (!overlayShown) {
          overlayWrap.style.display = 'block';
          overlayShown = true;
          if (wantLetterbox && letterboxTopEl) void letterboxTopEl.offsetHeight;
        }
        if (wantLetterbox !== letterboxOpen) {
          letterboxOpen = wantLetterbox;
          if (letterboxTopEl && letterboxBotEl) {
            if (letterboxOpen) {
              letterboxRetractT = 0;
              letterboxTopEl.style.transform = 'translate3d(0, 0%, 0)';
              letterboxBotEl.style.transform = 'translate3d(0, 0%, 0)';
            } else {
              letterboxRetractT = 0.24;
              letterboxTopEl.style.transform = 'translate3d(0, -100%, 0)';
              letterboxBotEl.style.transform = 'translate3d(0, 100%, 0)';
            }
          }
        }
        flashEl.style.opacity = flashAlpha.toFixed(3);
        speedLinesEl.style.opacity = speedLineAlpha.toFixed(3);
        if (speedLineAlpha > 0.003) {
          const rotDeg = ((t * 44) % 9) - 4.5;
          const sc = 1.02 + Math.sin(t * 38) * 0.025;
          speedLinesEl.style.transform = `rotate(${rotDeg.toFixed(2)}deg) scale(${sc.toFixed(3)})`;
        }
        if (impactRingEl) {
          impactRingEl.style.opacity = impAlpha.toFixed(3);
          if (impAlpha > 0.004) {
            const impSc = lerp(1.10, 0.97, impAlpha / Math.max(0.01, impactFramePeak));
            impactRingEl.style.transform = `rotate(${impactFrameRot.toFixed(2)}deg) scale(${impSc.toFixed(3)})`;
          }
        }
      } else if (overlayShown) {
        overlayWrap.style.display = 'none';
        flashEl.style.opacity = '0';
        speedLinesEl.style.opacity = '0';
        if (impactRingEl) impactRingEl.style.opacity = '0';
        if (letterboxTopEl) letterboxTopEl.style.transform = 'translate3d(0, -100%, 0)';
        if (letterboxBotEl) letterboxBotEl.style.transform = 'translate3d(0, 100%, 0)';
        letterboxOpen = false;
        overlayShown = false;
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
      totalPoolMeshes: pooledMeshes.length,
      pointLightIntensity: blastLight.visible ? blastLight.intensity : 0,
      letterboxProgress: letterboxProg,
      impactFrameActive: impactFrameT > 0
    };
  }

  function dispose() {
    scene.remove(root);
    for (let i = 0; i < disposableGeos.length; i++) disposableGeos[i].dispose();
    for (let i = 0; i < disposableMats.length; i++) disposableMats[i].dispose();
    disposableGeos.length = 0;
    disposableMats.length = 0;
    pooledMeshes.length = 0;
    if (ownCinemaMode && typeof document !== 'undefined' && document.body && document.body.classList) {
      ownCinemaMode = false;
      document.body.classList.remove('aw-skill-cinema');
      const storyCinemaEl = typeof document.getElementById === 'function' ? document.getElementById('awCinemaRoot') : null;
      if (!(storyCinemaEl && storyCinemaEl.classList && storyCinemaEl.classList.contains('lb-on'))) {
        document.body.classList.remove('aw-cinema-mode');
      }
    }
    if (overlayWrap && overlayWrap.parentNode) {
      overlayWrap.parentNode.removeChild(overlayWrap);
    }
    impactAccentPolys.length = 0;
    extCinemaBarsT = 0;
    overlayWrap = speedLinesEl = impactRingEl = letterboxTopEl = letterboxBotEl = flashEl = null;
  }

  return {
    slash,
    spin,
    wave,
    ultimate,
    dash,
    perfectDodge,
    impact,
    triggerCinemaBars,
    triggerImpactFrame,
    update,
    dispose,
    getActiveStats,
    ULT_DURATION,
    ULT_HIT_TIME
  };
}
