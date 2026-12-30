/* ============================================================================
 * AETHER HUNTERS — Volumetric Anime-Realist Layered Sky & Billowing Cloud Banks
 *
 * Replaces blocky low-poly icosahedron clouds with 2 ultra-clean domed canopy
 * ShaderMaterial layers centered on camera position:
 *   1) High-altitude delicate wispy cirrus veil (anisotropic ice-crystal streaks)
 *   2) Mid-altitude billowing 3D-lit volumetric cumulus cloud banks with
 *      directional sun self-shadowing, Mie silver-lining forward scattering,
 *      golden-hour coral/amber rims, cool lavender-blue shadowed bases,
 *      subtle moonlit night illumination, and dynamic weather overcast/rain.
 *
 * Contract:
 *   export function createRealisticSky({ THREE, scene })
 *   returns { group, update(dt, t, sunDir, night, weatherState, camPos), dispose() }
 *
 * Guarantees:
 *   - Strictly <= 2 draw calls (2 meshes total)
 *   - ZERO raw power calls, ZERO mat3(mat4) casts
 *   - ZERO per-frame GC allocations inside update()
 *   - ZERO NaN matrices/vertices/uniforms
 *   - Clean dispose() removing group from scene and freeing all GPU resources
 * ============================================================================ */

import * as THREE_DEFAULT from 'three';

const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const safeNum = (v, fb = 0) => (Number.isFinite(v) ? v : fb);

function buildSkyDomeGeo(T, radius, widthSegs, heightSegs) {
  // Upper-hemisphere + slight below-horizon skirt so clouds fade smoothly into horizon haze
  const geo = new T.SphereGeometry(radius, widthSegs, heightSegs, 0, Math.PI * 2, 0, Math.PI * 0.56);
  geo.computeBoundingBox();
  geo.computeBoundingSphere();
  return geo;
}

const SKY_DOME_VERT = `
varying vec3 vRayDir;

void main() {
  float len = length(position);
  vRayDir = len > 1e-4 ? (position / len) : vec3(0.0, 1.0, 0.0);
  vec4 wp = modelMatrix * vec4(position, 1.0);
  gl_Position = projectionMatrix * viewMatrix * wp;
}
`;

/* ----------------------------------------------------------------------------
 * LAYER 1: High-Altitude Delicate Wispy Cirrus Veil (Anisotropic FBM Ice Streaks)
 * ---------------------------------------------------------------------------- */
const CIRRUS_FRAG = `
uniform float uTime;
uniform float uDrift;
uniform float uNight;
uniform float uOvercast;
uniform float uRain;
uniform float uLightning;
uniform vec3 uSunDir;
uniform vec2 uCamXZ;

varying vec3 vRayDir;

float cHash(vec2 p) {
  vec3 p3 = fract(vec3(p.xyx) * 0.1031);
  p3 += dot(p3, p3.yzx + 33.33);
  return fract((p3.x + p3.y) * p3.z);
}

float cNoise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(
    mix(cHash(i), cHash(i + vec2(1.0, 0.0)), u.x),
    mix(cHash(i + vec2(0.0, 1.0)), cHash(i + vec2(1.0, 1.0)), u.x),
    u.y
  );
}

float cirrusFbm(vec2 p) {
  float v = 0.0;
  float a = 0.52;
  mat2 rot = mat2(0.80, -0.60, 0.60, 0.80);
  for (int i = 0; i < 4; i++) {
    v += cNoise(p) * a;
    p = rot * p * 2.08 + vec2(2.3, -1.7);
    a *= 0.48;
  }
  return v;
}

void main() {
  float rLen = length(vRayDir);
  vec3 rd = rLen > 1e-4 ? (vRayDir / rLen) : vec3(0.0, 1.0, 0.0);
  if (rd.y < -0.015) discard;

  float horizonFade = smoothstep(0.015, 0.17, rd.y);
  if (horizonFade < 0.002) discard;

  // Curved planetary shell intersection for high-altitude cirrus canopy (H = 54)
  float RE = 680.0;
  float H = 54.0;
  float b = RE * max(rd.y, 0.0);
  float shellDist = sqrt(max(b * b + 2.0 * RE * H + H * H, 1.0)) - b;
  vec2 p = rd.xz * (shellDist * 0.0115) + uCamXZ * 0.00055;

  vec2 windOff = vec2(uDrift * 0.022, uDrift * 0.008);

  // Domain-warped stretched mare's-tail cirrus filaments
  vec2 warp = vec2(
    cirrusFbm(p * 0.65 + windOff * 0.55),
    cirrusFbm(p * 0.65 - windOff * 0.40 + vec2(5.2, 3.1))
  );
  vec2 q = p + (warp - 0.5) * 1.15;

  float streak1 = cirrusFbm(q * vec2(0.85, 2.25) + windOff);
  float streak2 = cirrusFbm(q * vec2(2.10, 0.95) - windOff * 0.65 + vec2(7.4, -2.8));
  float fineHair = cNoise(q * vec2(3.6, 8.2) + windOff * 1.35);

  float rawField = streak1 * 0.58 + streak2 * 0.30 + fineHair * 0.12;
  float coverBias = uOvercast * 0.16 + uRain * 0.10;
  float wisp = smoothstep(0.60 - coverBias, 0.86 - coverBias * 0.45, rawField);
  wisp *= smoothstep(0.36, 0.72, streak1 + coverBias * 0.6);

  // Sun & moon lighting geometry
  float sLen = length(uSunDir);
  vec3 sd = sLen > 1e-4 ? (uSunDir / sLen) : vec3(0.4, 0.7, 0.3);
  float sunCos = max(dot(rd, sd), 0.0);
  float sunCos2 = sunCos * sunCos;
  float sunCos4 = sunCos2 * sunCos2;

  float dayF = 1.0 - uNight;
  float golden = (1.0 - smoothstep(0.02, 0.44, abs(sd.y))) * dayF;
  float gloom = clamp(uOvercast * 0.72 + uRain * 0.45, 0.0, 1.0);

  // Delicate luminous cream-white cirrus by day, peach-coral-gold at sunset, silver-indigo at night
  vec3 dayBase = mix(vec3(0.96, 0.98, 1.02), vec3(0.74, 0.79, 0.86), gloom * 0.75);
  vec3 sunsetTint = vec3(1.08, 0.76, 0.62);
  vec3 litCol = mix(dayBase, sunsetTint, golden * 0.78);

  // Soft Mie forward scattering glow around the sun through ice crystals
  vec3 mieCol = mix(vec3(1.06, 0.98, 0.84), vec3(1.14, 0.70, 0.46), golden);
  litCol += mieCol * (sunCos4 * 0.28 + sunCos2 * 0.10) * dayF * (1.0 - gloom * 0.55);

  // Nighttime subtle moonlit silver-blue veil
  vec3 moonRaw = vec3(-sd.x, max(0.24, -sd.y + 0.12), -sd.z);
  float mLen = length(moonRaw);
  vec3 mDir = mLen > 1e-4 ? (moonRaw / mLen) : vec3(0.0, 0.6, -0.8);
  float mCos = max(dot(rd, mDir), 0.0);
  float mCos4 = mCos * mCos * mCos * mCos;
  vec3 nightCol = vec3(0.24, 0.33, 0.54) + vec3(0.32, 0.44, 0.66) * mCos4;

  vec3 col = mix(litCol, nightCol, uNight);
  col += vec3(0.55, 0.68, 0.92) * (uLightning * 0.42);
  col = clamp(col, 0.0, 1.24);

  // Soft wispy veil alpha (thickens gently into high overcast stratus sheet in heavy weather)
  float stratusSheet = gloom * gloom * 0.28 * smoothstep(0.18, 0.68, rawField);
  float alpha = clamp((wisp * mix(0.46, 0.24, uNight) + stratusSheet) * horizonFade, 0.0, 0.76);
  if (alpha < 0.003) discard;

  gl_FragColor = vec4(col, alpha);
}
`;

/* ----------------------------------------------------------------------------
 * LAYER 2: Mid-Altitude Volumetric 3D-Lit Billowing Cumulus Cloud Banks
 *   - Multi-octave billowy cauliflower FBM silhouettes
 *   - 4-tap directional light march toward sunDir for 3D self-shadowing
 *   - Exact Henyey-Greenstein Mie silver-lining forward scattering (pure algebra)
 *   - Warm cream-gold sunlit tops, cool blue-lavender shadowed bases
 *   - Vivid sunset amber/coral/rose rims during golden hour
 *   - Moonlit twilight clouds at night + dynamic overcast/rain cloud expansion
 * ---------------------------------------------------------------------------- */
const CUMULUS_FRAG = `
uniform float uTime;
uniform float uDrift;
uniform float uNight;
uniform float uOvercast;
uniform float uRain;
uniform float uWind;
uniform float uLightning;
uniform vec3 uSunDir;
uniform vec2 uCamXZ;

varying vec3 vRayDir;

float kHash(vec2 p) {
  vec3 p3 = fract(vec3(p.xyx) * 0.1031);
  p3 += dot(p3, p3.yzx + 33.33);
  return fract((p3.x + p3.y) * p3.z);
}

float kNoise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(
    mix(kHash(i), kHash(i + vec2(1.0, 0.0)), u.x),
    mix(kHash(i + vec2(0.0, 1.0)), kHash(i + vec2(1.0, 1.0)), u.x),
    u.y
  );
}

// Volumetric billowing cumulus cloud field: solid sunlit puffs (positive 5-octave FBM + soft Worley-like domes)
float cloudField(vec2 p, float coverage) {
  mat2 rot = mat2(0.80, -0.60, 0.60, 0.80);

  // Subtle domain warp for organic wind-sculpted cloud silhouettes
  vec2 warp = vec2(
    kNoise(p * 0.55 + vec2(1.7, -3.1)),
    kNoise(p * 0.55 + vec2(-2.9, 4.3))
  ) - 0.5;
  vec2 q = p + warp * 0.65;

  // 5-octave positive FBM: crisp multi-puff billowing cumulus banks with fine cauliflower fringes
  float f = 0.0;
  float amp = 0.48;
  vec2 s = q * 0.62;
  for (int i = 0; i < 5; i++) {
    f += kNoise(s) * amp;
    s = rot * s * 2.12 + vec2(3.1, -1.9);
    amp *= 0.52;
  }

  // Secondary crisp cauliflower puff lobes for sculpted Makoto Shinkai cumulus rims
  float lobe = kNoise(q * 1.95 + vec2(-4.2, 2.6)) * 0.58 + kNoise(rot * q * 4.2 + vec2(1.4, -3.7)) * 0.42;
  float shape = f * 0.78 + lobe * 0.28;

  // Threshold smoothly controlled by weather overcast/rain coverage
  float lo = mix(0.60, 0.25, coverage);
  float hi = mix(0.79, 0.62, coverage);
  float d = smoothstep(lo, hi, shape);
  return smoothstep(0.02, 0.85, d);
}

// Fast 3-octave positive FBM field matching cloudField for directional self-shadow light-marching
float cloudShadowSample(vec2 p, float coverage) {
  mat2 rot = mat2(0.80, -0.60, 0.60, 0.80);
  vec2 warp = vec2(
    kNoise(p * 0.55 + vec2(1.7, -3.1)),
    kNoise(p * 0.55 + vec2(-2.9, 4.3))
  ) - 0.5;
  vec2 q = p + warp * 0.65;
  vec2 s = q * 0.62;
  float f = kNoise(s) * 0.48;
  s = rot * s * 2.12 + vec2(3.1, -1.9);
  f += kNoise(s) * 0.25;
  s = rot * s * 2.12 + vec2(3.1, -1.9);
  f += kNoise(s) * 0.13;
  float lobe = kNoise(q * 1.95 + vec2(-4.2, 2.6)) * 0.58 + 0.21;
  float shape = (f + 0.06) * 0.78 + lobe * 0.28;
  float lo = mix(0.59, 0.24, coverage);
  float hi = mix(0.79, 0.62, coverage);
  return smoothstep(lo, hi, shape);
}

void main() {
  float rLen = length(vRayDir);
  vec3 rd = rLen > 1e-4 ? (vRayDir / rLen) : vec3(0.0, 1.0, 0.0);
  if (rd.y < -0.015) discard;

  // Smooth horizon dissolution so clouds sit naturally in distant atmospheric haze
  float horizonMask = smoothstep(0.018, 0.145, rd.y);
  if (horizonMask < 0.002) discard;

  // Curved planetary shell intersection for mid-altitude cumulus layer (H = 26)
  float RE = 640.0;
  float H = 26.0;
  float b = RE * max(rd.y, 0.0);
  float shellDist = sqrt(max(b * b + 2.0 * RE * H + H * H, 1.0)) - b;

  // World-space cloud coordinates with smooth wind drift & subtle camera parallax
  vec2 windDrift = vec2(uDrift * 0.068, uDrift * 0.024);
  vec2 p = rd.xz * (shellDist * 0.046) + uCamXZ * 0.0026 + windDrift;

  // Coverage expands cleanly from crisp scattered anime cumulus (0.14) to full rain deck (0.94)
  float weatherCover = clamp(uOvercast * 0.74 + uRain * 0.44, 0.0, 1.0);
  float coverage = mix(0.14, 0.94, weatherCover);

  // Main volumetric density + upper-lobe bulge for 3D puff height
  float dens = cloudField(p, coverage);
  if (dens < 0.004) discard;

  // Sun & moon directions
  float sLen = length(uSunDir);
  vec3 sd = sLen > 1e-4 ? (uSunDir / sLen) : vec3(0.45, 0.65, 0.35);
  vec3 moonRaw = vec3(-sd.x, max(0.26, -sd.y + 0.14), -sd.z);
  float mLen = length(moonRaw);
  vec3 mDir = mLen > 1e-4 ? (moonRaw / mLen) : vec3(0.0, 0.6, -0.8);

  // Active light source transitions smoothly from sun (day) to moon (night)
  vec3 lightDir = normalize(mix(sd, mDir, uNight) + vec3(0.0, 1e-4, 0.0));
  vec2 sunStep = lightDir.xz / max(abs(lightDir.y) + 0.35, 0.42);
  float stepLen = length(sunStep);
  if (stepLen > 1.35) sunStep *= (1.35 / stepLen);

  // 4-tap directional light march toward lightDir for authentic 3D cloud self-shadowing
  float occ = 0.0;
  occ += cloudShadowSample(p + sunStep * 0.12 + vec2(0.0, 0.03), coverage) * 0.34;
  occ += cloudShadowSample(p + sunStep * 0.28 + vec2(0.0, 0.07), coverage) * 0.30;
  occ += cloudShadowSample(p + sunStep * 0.52 + vec2(0.0, 0.11), coverage) * 0.22;
  occ += cloudShadowSample(p + sunStep * 0.84 + vec2(0.0, 0.16), coverage) * 0.14;

  // Beer-Lambert optical attenuation + Powder multiple-scattering effect (pure exp, 0 pow!)
  float opticalD = occ * mix(2.35, 3.65, weatherCover);
  float beer = exp(-opticalD);
  float powder = 1.0 - exp(-dens * 3.2);
  float sunLit = clamp(beer * (0.42 + 0.68 * powder) + (1.0 - dens) * 0.24 * beer, 0.0, 1.0);

  // Volumetric top-to-base height shading (bright sunlit crowns vs shaded flat bases)
  float heightGrad = smoothstep(0.10, 0.78, dens) * 0.45 + (1.0 - occ) * 0.55;
  float litFactor = clamp(mix(heightGrad, sunLit, 0.68), 0.0, 1.0);

  // Exact Henyey-Greenstein Mie forward scattering silver lining (pure algebra)
  float cosSun = max(dot(rd, sd), 0.0);
  float g = 0.70;
  float hgDen = max(1.0 + g * g - 2.0 * g * cosSun, 0.045);
  float hgPhase = (1.0 - g * g) / (hgDen * sqrt(hgDen));
  float mieRim = clamp(hgPhase * 0.16, 0.0, 1.35);
  // Silver lining shines strongest on thin cloud edges & sunlit rims
  float edgeThin = smoothstep(0.04, 0.34, dens) * (1.0 - smoothstep(0.32, 0.88, dens) * 0.62);
  float silverLining = mieRim * edgeThin * (0.35 + 0.65 * beer);

  // Time-of-day & weather palette
  float dayF = 1.0 - uNight;
  float golden = (1.0 - smoothstep(0.02, 0.44, abs(sd.y))) * dayF;
  float storm = clamp(uOvercast * 0.65 + uRain * 0.55, 0.0, 1.0);

  // 1) Sunlit cloud crowns: warm sunlit cream-gold -> vivid sunset amber/coral/rose -> brooding rain silver
  vec3 topClear = vec3(1.08, 1.06, 1.01);
  vec3 topSunset = vec3(1.18, 0.74, 0.48);
  vec3 topStorm = vec3(0.52, 0.57, 0.65);
  vec3 topCol = mix(topClear, topSunset, golden * 0.88);
  topCol = mix(topCol, topStorm, storm * 0.82);

  // 2) Shadowed cloud undersides: cool atmospheric blue-lavender -> twilight violet-plum -> heavy rain slate
  vec3 baseClear = vec3(0.46, 0.57, 0.78);
  vec3 baseSunset = vec3(0.44, 0.30, 0.48);
  vec3 baseStorm = vec3(0.22, 0.26, 0.34);
  vec3 baseCol = mix(baseClear, baseSunset, golden * 0.85);
  baseCol = mix(baseCol, baseStorm, storm * 0.86);

  // Soft anime-realist midtone bridge (keeps billowing puffs painterly & sculpted!)
  vec3 midTone = mix(baseCol, topCol, smoothstep(0.14, 0.74, litFactor));
  vec3 dayCloud = mix(midTone, topCol, smoothstep(0.56, 0.92, litFactor) * 0.65);

  // Add Mie silver-lining & golden-hour coral/amber rim scattering
  vec3 rimTint = mix(vec3(1.12, 1.04, 0.88), vec3(1.24, 0.66, 0.42), golden);
  dayCloud += rimTint * silverLining * (1.0 - storm * 0.62) * 0.56;

  // 3) Nighttime moonlit clouds: deep atmospheric indigo silhouettes + luminous silver-blue moon rim
  float cosMoon = max(dot(rd, mDir), 0.0);
  float mDen = max(1.0 + 0.42 - 1.30 * cosMoon, 0.08);
  float moonMie = clamp(0.58 / (mDen * sqrt(mDen)) * 0.14, 0.0, 0.95);
  vec3 nightBase = mix(vec3(0.06, 0.09, 0.18), vec3(0.05, 0.07, 0.12), storm);
  vec3 nightTop = mix(vec3(0.22, 0.31, 0.52), vec3(0.14, 0.18, 0.28), storm);
  vec3 nightCloud = mix(nightBase, nightTop, smoothstep(0.16, 0.84, litFactor));
  nightCloud += vec3(0.52, 0.68, 0.94) * (moonMie * edgeThin * (1.0 - storm * 0.65) * 0.72);

  vec3 col = mix(dayCloud, nightCloud, uNight);

  // Subtle internal storm cloud lightning illumination when lightning flashes
  float flashPocket = smoothstep(0.32, 0.86, dens);
  col += vec3(0.68, 0.80, 1.04) * (uLightning * flashPocket * 0.68);

  // Atmospheric aerial perspective haze near distant horizon (blends clouds smoothly into sky!)
  float distHaze = 1.0 - smoothstep(0.02, 0.24, rd.y);
  vec3 hazeDay = mix(vec3(0.76, 0.88, 0.98), vec3(0.98, 0.74, 0.56), golden * 0.82);
  hazeDay = mix(hazeDay, vec3(0.42, 0.48, 0.56), storm * 0.82);
  vec3 hazeNight = mix(vec3(0.10, 0.15, 0.28), vec3(0.08, 0.10, 0.16), storm);
  vec3 hazeCol = mix(hazeDay, hazeNight, uNight);
  col = mix(col, hazeCol, distHaze * 0.48);

  // Keep sub-bloom crisp & realistic
  col = clamp(col, 0.0, 1.28);

  // Soft volumetric alpha: solid crisp billowing cumulus cores, feather-soft sunlit fringes
  float baseAlpha = smoothstep(0.0, 0.38, dens);
  float stormBoost = mix(0.92, 0.97, storm);
  float alpha = clamp(baseAlpha * stormBoost * horizonMask, 0.0, 0.97);
  if (alpha < 0.004) discard;

  gl_FragColor = vec4(col, alpha);
}
`;

export function createRealisticSky(opts = {}) {
  const T = (opts && opts.THREE) || THREE_DEFAULT;
  const scene = opts && opts.scene ? opts.scene : null;

  const group = new T.Group();
  group.name = 'realisticSky';

  const sharedSun = new T.Vector3(0.5, 0.6, 0.35).normalize();
  const sharedCamXZ = new T.Vector2(0, 0);

  const uTime = { value: 0 };
  const uDrift = { value: 0 };
  const uNight = { value: 0 };
  const uOvercast = { value: 0 };
  const uRain = { value: 0 };
  const uWind = { value: 0.25 };
  const uLightning = { value: 0 };
  const uSunDir = { value: sharedSun };
  const uCamXZ = { value: sharedCamXZ };

  // Layer 1: High-altitude delicate wispy cirrus veil (inside 450m sky dome, behind cumulus)
  const cirrusGeo = buildSkyDomeGeo(T, 434, 40, 18);
  const cirrusMat = new T.ShaderMaterial({
    side: T.BackSide,
    transparent: true,
    depthWrite: false,
    depthTest: true,
    fog: false,
    uniforms: {
      uTime,
      uDrift,
      uNight,
      uOvercast,
      uRain,
      uLightning,
      uSunDir,
      uCamXZ,
    },
    vertexShader: SKY_DOME_VERT,
    fragmentShader: CIRRUS_FRAG,
  });
  const cirrusMesh = new T.Mesh(cirrusGeo, cirrusMat);
  cirrusMesh.name = 'realisticSkyCirrus';
  cirrusMesh.frustumCulled = false;
  cirrusMesh.renderOrder = 11;
  group.add(cirrusMesh);

  // Layer 2: Mid-altitude volumetric billowing cumulus cloud banks (in front of cirrus)
  const cumulusGeo = buildSkyDomeGeo(T, 418, 44, 20);
  const cumulusMat = new T.ShaderMaterial({
    side: T.BackSide,
    transparent: true,
    depthWrite: false,
    depthTest: true,
    fog: false,
    uniforms: {
      uTime,
      uDrift,
      uNight,
      uOvercast,
      uRain,
      uWind,
      uLightning,
      uSunDir,
      uCamXZ,
    },
    vertexShader: SKY_DOME_VERT,
    fragmentShader: CUMULUS_FRAG,
  });
  const cumulusMesh = new T.Mesh(cumulusGeo, cumulusMat);
  cumulusMesh.name = 'realisticSkyCumulus';
  cumulusMesh.frustumCulled = false;
  cumulusMesh.renderOrder = 12;
  group.add(cumulusMesh);

  if (scene && typeof scene.add === 'function') {
    scene.add(group);
  }

  let driftAcc = 0;

  function update(dt, t, sunDir, night, weatherState, camPos) {
    const safeDt = clamp(safeNum(dt, 0), 0, 0.1);
    const safeT = safeNum(t, 0);

    const w = weatherState && typeof weatherState === 'object' ? weatherState : null;
    const overcast = clamp(safeNum(w && w.overcast, 0), 0, 1);
    const rain = clamp(safeNum(w && w.rain, 0), 0, 1);
    const wind = clamp(safeNum(w && w.wind, 0.25), 0, 2.5);
    const lightning = clamp(safeNum(w && w.lightning, 0), 0, 1);

    driftAcc += safeDt * (0.75 + wind * 1.15);
    if (!Number.isFinite(driftAcc) || driftAcc > 1e6) driftAcc = 0;

    uTime.value = safeT;
    uDrift.value = driftAcc;
    uNight.value = clamp(safeNum(night, 0), 0, 1);
    uOvercast.value = overcast;
    uRain.value = rain;
    uWind.value = wind;
    uLightning.value = lightning;

    if (sunDir && Number.isFinite(sunDir.x) && Number.isFinite(sunDir.y) && Number.isFinite(sunDir.z)) {
      sharedSun.set(sunDir.x, sunDir.y, sunDir.z);
      if (sharedSun.lengthSq() > 1e-6) sharedSun.normalize();
      else sharedSun.set(0.45, 0.65, 0.35).normalize();
    }

    if (camPos && Number.isFinite(camPos.x) && Number.isFinite(camPos.y) && Number.isFinite(camPos.z)) {
      group.position.set(camPos.x, camPos.y, camPos.z);
      sharedCamXZ.set(camPos.x, camPos.z);
    }
  }

  function dispose() {
    if (group.parent && typeof group.parent.remove === 'function') {
      group.parent.remove(group);
    } else if (scene && typeof scene.remove === 'function') {
      scene.remove(group);
    }
    cirrusGeo.dispose();
    cirrusMat.dispose();
    cumulusGeo.dispose();
    cumulusMat.dispose();
  }

  return {
    group,
    cirrusMesh,
    cumulusMesh,
    update,
    dispose,
  };
}
