/* ============================================================================
 * AETHER HUNTERS — Dynamic Real-World Weather & Living Wildlife Engine
 * Wave 45 Lifelike Realism Upgrade (Track 3)
 *
 * Exports:
 *   createWeatherWildlife({ THREE, scene, groundY, WATER_Y, PORT_CITY, METROPOLIS, S })
 *   -> { root, setWeather(mode), getState(), getStats(), update(dt, t, playerPos, camPos, sunDir, night, indoors), dispose() }
 *
 * Engineering Guarantees:
 *   - 0 raw power calls in JS or GLSL (100% ANGLE/D3D11 WebGL2 safe)
 *   - 0 NaN in positions, normals, matrices, uniforms, or state
 *   - 0 per-frame GC allocations inside update()
 *   - Weather visuals: 0 DC when dry or indoors (rain streaks & splashes hide cleanly)
 *   - Living Wildlife: 6 InstancedMeshes (<= 7 DC total), distance-culled around player
 *   - Complete dispose() removing root and freeing all geometries & materials
 * ============================================================================ */

const TAU = Math.PI * 2;

const WEATHER_PRESETS = {
  clear:       { wetness: 0.00, rain: 0.00, overcast: 0.00, fogBoost: 0.00, wind: 0.18 },
  golden_mist: { wetness: 0.14, rain: 0.00, overcast: 0.16, fogBoost: 0.58, wind: 0.12 },
  overcast:    { wetness: 0.28, rain: 0.00, overcast: 0.68, fogBoost: 0.34, wind: 0.38 },
  light_rain:  { wetness: 0.72, rain: 0.48, overcast: 0.74, fogBoost: 0.48, wind: 0.52 },
  rain_shower: { wetness: 1.00, rain: 1.00, overcast: 0.92, fogBoost: 0.72, wind: 0.85 },
};

const VALID_MODES = new Set(['auto', 'clear', 'golden_mist', 'overcast', 'light_rain', 'rain_shower']);

// Biased natural cycle: bright clear & golden mist dominate, with refreshing overcast & showers
const AUTO_SCHEDULE = [
  { mode: 'clear',       dur: 118 },
  { mode: 'golden_mist', dur: 102 },
  { mode: 'clear',       dur: 126 },
  { mode: 'overcast',    dur: 96  },
  { mode: 'light_rain',  dur: 105 },
  { mode: 'rain_shower', dur: 98  },
  { mode: 'golden_mist', dur: 114 },
  { mode: 'clear',       dur: 138 },
  { mode: 'overcast',    dur: 95  },
  { mode: 'light_rain',  dur: 100 },
];

const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const lerp = (a, b, t) => a + (b - a) * t;
const safeNum = (v, fb = 0) => (Number.isFinite(v) ? v : fb);

function smoothstep(e0, e1, x) {
  if (e0 === e1) return x < e0 ? 0 : 1;
  const t = clamp((x - e0) / (e1 - e0), 0, 1);
  return t * t * (3 - 2 * t);
}

function makeRng(seed) {
  let a = seed | 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function getQualityTier(S) {
  const p = S && Number.isFinite(S.preset) ? Math.round(S.preset) : 3;
  return clamp(p, 0, 4);
}

/* ============================================================================
 * 1. LIGHTWEIGHT SCULPTED WILDLIFE GEOMETRY ACCUMULATOR (WITH aPart CHANNEL)
 *    aPart codes:
 *      0 = core body   1 = left wing   2 = right wing   3 = tail
 *      4 = front legs  5 = hind legs   6 = head/neck/ears
 * ============================================================================ */

function createWildlifeGeoBuilder(T) {
  const parts = [];
  const _m = new T.Matrix4();
  const _p = new T.Vector3();
  const _q = new T.Quaternion();
  const _s = new T.Vector3();
  const _e = new T.Euler();
  const _c = new T.Color();

  function add(srcGeo, colorHex, partId, x, y, z, sx = 1, sy = 1, sz = 1, rx = 0, ry = 0, rz = 0) {
    _p.set(x, y, z);
    _e.set(rx, ry, rz);
    _q.setFromEuler(_e);
    _s.set(sx, sy, sz);
    _m.compose(_p, _q, _s);
    _c.setHex(colorHex);
    parts.push({ srcGeo, mat: _m.clone(), r: _c.r, g: _c.g, b: _c.b, partId });
  }

  function build() {
    let totalVerts = 0;
    const prepped = [];
    for (let i = 0; i < parts.length; i++) {
      const pt = parts[i];
      let g = pt.srcGeo;
      let temp = false;
      if (g.index) {
        g = g.toNonIndexed();
        temp = true;
      }
      const pos = g.attributes && g.attributes.position;
      if (!pos || pos.count === 0) {
        if (temp) g.dispose();
        continue;
      }
      if (!g.attributes.normal) {
        if (!temp) { g = g.clone(); temp = true; }
        g.computeVertexNormals();
      }
      totalVerts += pos.count;
      prepped.push({ pt, g, temp });
    }

    const posArr = new Float32Array(totalVerts * 3);
    const normArr = new Float32Array(totalVerts * 3);
    const colArr = new Float32Array(totalVerts * 3);
    const partArr = new Float32Array(totalVerts);

    const _v = new T.Vector3();
    const _n = new T.Vector3();
    const _nm = new T.Matrix3();
    let off = 0;

    for (let i = 0; i < prepped.length; i++) {
      const { pt, g, temp } = prepped[i];
      const pos = g.attributes.position;
      const norm = g.attributes.normal;
      const count = pos.count;
      _nm.getNormalMatrix(pt.mat);
      const flip = pt.mat.determinant() < 0;

      for (let k = 0; k < count; k += 3) {
        const tri = Math.min(3, count - k);
        for (let j = 0; j < tri; j++) {
          const si = flip && tri === 3 ? (j === 1 ? k + 2 : j === 2 ? k + 1 : k) : (k + j);
          const vi = off + k + j;
          const d3 = vi * 3;
          _v.fromBufferAttribute(pos, si).applyMatrix4(pt.mat);
          posArr[d3]     = Number.isFinite(_v.x) ? _v.x : 0;
          posArr[d3 + 1] = Number.isFinite(_v.y) ? _v.y : 0;
          posArr[d3 + 2] = Number.isFinite(_v.z) ? _v.z : 0;

          _n.fromBufferAttribute(norm, si).applyMatrix3(_nm);
          const nl = Math.hypot(_n.x, _n.y, _n.z);
          if (!Number.isFinite(nl) || nl < 1e-4) {
            normArr[d3] = 0; normArr[d3 + 1] = 1; normArr[d3 + 2] = 0;
          } else {
            normArr[d3] = _n.x / nl; normArr[d3 + 1] = _n.y / nl; normArr[d3 + 2] = _n.z / nl;
          }

          colArr[d3]     = pt.r;
          colArr[d3 + 1] = pt.g;
          colArr[d3 + 2] = pt.b;
          partArr[vi]    = pt.partId;
        }
      }
      off += count;
      if (temp) g.dispose();
    }

    const out = new T.BufferGeometry();
    out.setAttribute('position', new T.BufferAttribute(posArr, 3));
    out.setAttribute('normal', new T.BufferAttribute(normArr, 3));
    out.setAttribute('aColor', new T.BufferAttribute(colArr, 3));
    out.setAttribute('aPart', new T.BufferAttribute(partArr, 1));
    out.computeBoundingBox();
    out.computeBoundingSphere();
    return out;
  }

  return { add, build };
}

/* ============================================================================
 * 2. WEATHER SHADERS (3D SLANTED RAIN, GROUND/WATER SPLASHES, VALLEY MIST)
 *    Strictly 0 raw power calls, exact vertex/fragment varying match!
 * ============================================================================ */

const RAIN_VERT = `
attribute vec4 aRainSeed; // x=normX(-1..1), y=phase(0..1), z=normZ(-1..1), w=speedScale

uniform float uTime;
uniform float uRain;
uniform float uWind;
uniform vec2 uWindDir;
uniform vec3 uCamPos;

varying vec2 vUv;
varying float vCamDist;
varying float vHorizDist;
varying float vSparkle;

void main() {
  vUv = uv;

  // Rain wraps smoothly around camera within 82m x 82m (radius ~41m)
  float span = 82.0;
  float hSpan = 34.0;
  float spd = (18.5 + aRainSeed.w * 7.5) * (0.82 + uRain * 0.36);

  // Slanted rain wind vector (in meters lateral drift per meter vertical fall)
  vec2 windDrift = uWindDir * (0.12 + uWind * 0.44);
  float fallCycle = fract(aRainSeed.y + uTime * (spd / hSpan));
  float dropY = uCamPos.y + 23.0 - fallCycle * hSpan;

  // Advance XZ strictly along the slanted wind line so streaks glide without slipping
  float rawX = aRainSeed.x * (span * 0.5) + uTime * spd * windDrift.x;
  float rawZ = aRainSeed.z * (span * 0.5) + uTime * spd * windDrift.y;
  float wx = uCamPos.x + (fract((rawX - uCamPos.x) / span + 0.5) - 0.5) * span;
  float wz = uCamPos.z + (fract((rawZ - uCamPos.z) / span + 0.5) - 0.5) * span;

  vec3 center = vec3(wx, dropY, wz);

  // Upward tangent along slanted drop line
  vec3 rawAxis = vec3(-windDrift.x, 1.0, -windDrift.y);
  vec3 axis = rawAxis / max(length(rawAxis), 0.001);

  vec3 toCam = cameraPosition - center;
  float cDist = max(length(toCam), 0.001);
  vec3 viewDir = toCam / cDist;

  vec3 sideRaw = cross(viewDir, axis);
  float sideLen = length(sideRaw);
  vec3 side = sideLen > 0.001 ? (sideRaw / sideLen) : vec3(1.0, 0.0, 0.0);

  float streakW = 0.022 + 0.010 * uRain;
  float streakL = (1.05 + 0.72 * aRainSeed.w) * (0.68 + 0.55 * uRain);

  vec3 worldPos = center + side * (position.x * streakW) + axis * (position.y * streakL);

  vCamDist = cDist;
  vHorizDist = length(center.xz - uCamPos.xz);
  vSparkle = 0.5 + 0.5 * sin(aRainSeed.x * 31.4 + aRainSeed.z * 27.1 + uTime * 3.8);

  gl_Position = projectionMatrix * viewMatrix * vec4(worldPos, 1.0);
}
`;

const RAIN_FRAG = `
uniform float uRain;
uniform float uNight;
uniform float uLightning;
uniform vec3 uSunDir;

varying vec2 vUv;
varying float vCamDist;
varying float vHorizDist;
varying float vSparkle;

void main() {
  // Soft tapered teardrop-streak profile
  float vFade = sin(clamp(vUv.y, 0.0, 1.0) * 3.14159265);
  vFade = vFade * vFade;
  float hCore = 1.0 - abs(vUv.x * 2.0 - 1.0);
  hCore = hCore * hCore;

  float nearFade = smoothstep(1.8, 5.2, vCamDist);
  float farFade = 1.0 - smoothstep(24.0, 41.0, vHorizDist);

  float sunUp = smoothstep(-0.08, 0.30, uSunDir.y);
  vec3 dayCol = vec3(0.84, 0.90, 0.96);
  vec3 duskCol = vec3(0.92, 0.84, 0.78);
  vec3 nightCol = vec3(0.56, 0.66, 0.80);
  vec3 col = mix(nightCol, mix(duskCol, dayCol, sunUp), 1.0 - uNight * 0.82);

  // Subtle streetlamp/sunlight silver shimmer along raindrop shafts
  col += vec3(0.14, 0.14, 0.12) * vSparkle * (0.45 + 0.55 * uNight);
  col += vec3(0.28, 0.30, 0.36) * uLightning;
  col = min(col, vec3(0.96));

  float alpha = vFade * hCore * nearFade * farFade * (0.16 + 0.24 * uRain + 0.10 * uLightning);
  alpha = clamp(alpha, 0.0, 0.42);
  if (alpha < 0.004) discard;

  gl_FragColor = vec4(col, alpha);
}
`;

const SPLASH_VERT = `
attribute vec2 aSplashState; // x=progress(0..1), y=isWater(0 or 1)

varying vec2 vUv;
varying vec2 vState;
varying float vCamDist;

void main() {
  vUv = uv;
  vState = aSplashState;
  vec4 worldPos = modelMatrix * instanceMatrix * vec4(position, 1.0);
  vCamDist = length(cameraPosition - worldPos.xyz);
  gl_Position = projectionMatrix * viewMatrix * worldPos;
}
`;

const SPLASH_FRAG = `
uniform float uRain;
uniform float uNight;
uniform float uLightning;

varying vec2 vUv;
varying vec2 vState;
varying float vCamDist;

void main() {
  float prog = clamp(vState.x, 0.0, 1.0);
  float isWater = vState.y;

  vec2 p = vUv * 2.0 - 1.0;
  float r = length(p);
  if (r > 1.0) discard;

  // Expanding primary splash ring
  float r1 = mix(0.08, 0.92, prog);
  float w1 = mix(0.14, 0.06, prog);
  float d1 = abs(r - r1) / max(w1, 0.01);
  float ring1 = smoothstep(1.0, 0.0, d1);

  // Secondary concentric trailing ripple on water surfaces
  float prog2 = clamp((prog - 0.18) / 0.82, 0.0, 1.0);
  float r2 = mix(0.04, 0.68, prog2);
  float d2 = abs(r - r2) / 0.08;
  float ring2 = smoothstep(1.0, 0.0, d2) * isWater * (1.0 - prog2) * 0.72;

  // Tiny initial droplet impact dot right at t=0..0.24
  float dropPop = smoothstep(0.22, 0.0, r) * smoothstep(0.26, 0.0, prog) * 0.85;

  float lifeFade = smoothstep(0.0, 0.08, prog) * (1.0 - prog) * (1.0 - prog);
  float distFade = 1.0 - smoothstep(16.0, 27.0, vCamDist);

  float mask = clamp(ring1 + ring2 + dropPop, 0.0, 1.0);
  float alpha = mask * lifeFade * distFade * (0.28 + 0.34 * uRain) * mix(0.82, 1.05, isWater);
  alpha = clamp(alpha, 0.0, 0.56);
  if (alpha < 0.006) discard;

  vec3 groundTint = mix(vec3(0.82, 0.88, 0.92), vec3(0.56, 0.64, 0.74), uNight * 0.75);
  vec3 waterTint  = mix(vec3(0.86, 0.96, 1.00), vec3(0.60, 0.76, 0.88), uNight * 0.72);
  vec3 col = mix(groundTint, waterTint, isWater) + vec3(0.18, 0.20, 0.24) * uLightning;
  col = min(col, vec3(0.98));

  gl_FragColor = vec4(col, alpha);
}
`;

const MIST_VERT = `
attribute vec4 aMistSeed; // x=phase, y=speed, z=alphaMul, w=wispFreq

uniform float uTime;

varying vec2 vUv;
varying vec4 vSeed;
varying float vCamDist;

void main() {
  vUv = uv;
  vSeed = aMistSeed;
  vec3 pos = position;
  pos.y += sin(uTime * 0.38 + aMistSeed.x + uv.x * 3.14159) * 0.26;
  vec4 worldPos = modelMatrix * instanceMatrix * vec4(pos, 1.0);
  vCamDist = length(cameraPosition - worldPos.xyz);
  gl_Position = projectionMatrix * viewMatrix * worldPos;
}
`;

const MIST_FRAG = `
uniform float uTime;
uniform float uMistAmt;
uniform vec3 uMistCol;

varying vec2 vUv;
varying vec4 vSeed;
varying float vCamDist;

void main() {
  // Soft elliptical feathered edge so zero rectangular borders ever show
  vec2 d = vUv * 2.0 - 1.0;
  float r2 = dot(d, d);
  if (r2 >= 1.0) discard;
  float radial = 1.0 - r2;
  radial = radial * radial;

  // Flowing multi-band mist wisps drifting slowly across valleys & water
  float t = uTime * (0.14 + vSeed.y * 0.10) + vSeed.x;
  float w1 = sin(vUv.x * (5.2 + vSeed.w * 2.0) + t) * cos(vUv.y * 4.4 - t * 0.7);
  float w2 = sin((vUv.x + vUv.y) * 7.8 - t * 1.25 + vSeed.x * 2.1);
  float wisp = 0.56 + 0.28 * w1 + 0.16 * w2;

  float nearFade = smoothstep(5.5, 16.0, vCamDist);
  float farFade = 1.0 - smoothstep(115.0, 210.0, vCamDist);

  float alpha = radial * clamp(wisp, 0.0, 1.0) * nearFade * farFade * uMistAmt * vSeed.z * 0.22;
  alpha = clamp(alpha, 0.0, 0.22);
  if (alpha < 0.003) discard;

  gl_FragColor = vec4(uMistCol, alpha);
}
`;

/* ============================================================================
 * 3. UNIFIED ANIMATED WILDLIFE SHADER (0 raw pow, GPU Wing Flap / Swim / Stride)
 *    uKind: 0=butterfly, 1=koi/fish, 2=bird(seagull/sparrow), 3=quadruped(deer/rabbit)
 * ============================================================================ */

const WILDLIFE_VERT = `
attribute vec3 aColor;
attribute float aPart;
attribute vec3 aTint;
attribute vec4 aAnim; // x=phase, y=speed, z=amp(flap/stride), w=aux(graze/gliding)

uniform float uTime;
uniform float uKind;

varying vec3 vColor;
varying vec3 vWorldNormal;
varying vec3 vWorldPos;

void main() {
  vec3 pos = position;
  vec3 nrm = normal;

  float ph = aAnim.x;
  float spd = aAnim.y;
  float amp = aAnim.z;
  float aux = aAnim.w;

  if (uKind < 0.5) {
    // 0: Butterfly wing-flap around thorax hinge (x = 0)
    if (aPart > 0.5 && aPart < 2.5) {
      float side = aPart < 1.5 ? -1.0 : 1.0;
      float flap = sin(uTime * spd + ph) * (0.28 + 0.88 * amp) + 0.18;
      float ang = side * flap;
      float ca = cos(ang);
      float sa = sin(ang);
      float rx = pos.x * ca - pos.y * sa;
      float ry = pos.x * sa + pos.y * ca;
      pos.x = rx;
      pos.y = ry;
      float nx = nrm.x * ca - nrm.y * sa;
      float ny = nrm.x * sa + nrm.y * ca;
      nrm.x = nx;
      nrm.y = ny;
    }
  } else if (uKind < 1.5) {
    // 1: Koi & river fish lateral S-curve swimming undulation (stronger toward -Z tail)
    float tailMask = smoothstep(0.22, -0.42, pos.z);
    float wave = sin(uTime * spd + ph + pos.z * 6.8) * (0.045 + 0.085 * amp) * tailMask;
    pos.x += wave;
    // Extra tail-fin flutter
    if (aPart > 2.5 && aPart < 3.5) {
      pos.x += sin(uTime * spd + ph - 1.1) * 0.055 * amp;
    }
  } else if (uKind < 2.5) {
    // 2: Birds (Seagulls & Sparrows) wingbeats + subtle tail feather balance
    if (aPart > 0.5 && aPart < 2.5) {
      float side = aPart < 1.5 ? -1.0 : 1.0;
      float rawBeat = sin(uTime * spd + ph);
      // Slight downward power-stroke asymmetry + gentle soaring dihedral when gliding
      float ang = side * (rawBeat * 0.62 * amp + 0.10 * (1.0 - amp));
      float ca = cos(ang);
      float sa = sin(ang);
      float rx = pos.x * ca - pos.y * sa;
      float ry = pos.x * sa + pos.y * ca;
      pos.x = rx;
      pos.y = ry;
      float nx = nrm.x * ca - nrm.y * sa;
      float ny = nrm.x * sa + nrm.y * ca;
      nrm.x = nx;
      nrm.y = ny;
    } else if (aPart > 2.5 && aPart < 3.5) {
      pos.y += sin(uTime * spd * 0.5 + ph) * 0.025 * amp;
    }
  } else if (uKind < 3.5) {
    // 3: Woodland Deer: slender leg stride, head grazing bow, tail wag
    if (aPart > 3.5 && aPart < 5.5) {
      float isHind = aPart > 4.5 ? 1.0 : 0.0;
      float swing = sin(uTime * spd + ph + isHind * 2.4) * 0.42 * amp;
      float pivY = 0.62;
      float dy = pos.y - pivY;
      float cs = cos(swing);
      float sn = sin(swing);
      pos.y = pivY + dy * cs - pos.z * sn * 0.22;
      pos.z = pos.z + dy * sn;
    } else if (aPart > 5.5 && aPart < 6.5) {
      // Gentle grazing head bow (aux = graze 0..1) + subtle ear/head sway
      float bow = aux * 0.72 + sin(uTime * 1.4 + ph) * 0.04;
      float pivY = 0.96;
      float pivZ = 0.36;
      float dy = pos.y - pivY;
      float dz = pos.z - pivZ;
      float cb = cos(bow);
      float sb = sin(bow);
      pos.y = pivY + dy * cb - dz * sb;
      pos.z = pivZ + dy * sb + dz * cb;
    } else if (aPart > 2.5 && aPart < 3.5) {
      pos.x += sin(uTime * 3.6 + ph) * 0.035;
    }
  } else {
    // 4: Meadow Rabbits: compact paw tuck/kick, nibbling head bob, ear twitch
    if (aPart > 3.5 && aPart < 5.5) {
      float isHind = aPart > 4.5 ? 1.0 : 0.0;
      float kick = sin(uTime * spd + ph + isHind * 2.6) * 0.48 * amp;
      float pivY = 0.14;
      float dy = pos.y - pivY;
      pos.z += dy * sin(kick) * 0.85;
      pos.y = pivY + dy * cos(kick);
    } else if (aPart > 5.5 && aPart < 6.5) {
      float nibble = aux * 0.32 + sin(uTime * 3.2 + ph) * (0.04 + 0.06 * aux);
      float pivY = 0.22;
      float pivZ = 0.10;
      float dy = pos.y - pivY;
      float dz = pos.z - pivZ;
      float cb = cos(nibble);
      float sb = sin(nibble);
      pos.y = pivY + dy * cb - dz * sb;
      pos.z = pivZ + dy * sb + dz * cb;
    } else if (aPart > 2.5 && aPart < 3.5) {
      pos.y += sin(uTime * 5.0 + ph) * 0.015;
    }
  }

  vec4 wPos = modelMatrix * instanceMatrix * vec4(pos, 1.0);
  vWorldPos = wPos.xyz;

  mat3 iRot = mat3(instanceMatrix);
  vec3 wn = mat3(modelMatrix) * (iRot * nrm);
  float nLen = max(length(wn), 0.0001);
  vWorldNormal = wn / nLen;

  vColor = aColor * aTint;
  gl_Position = projectionMatrix * viewMatrix * wPos;
}
`;

const WILDLIFE_FRAG = `
uniform vec3 uSunDir;
uniform float uNight;
uniform float uOvercast;
uniform float uKind;

varying vec3 vColor;
varying vec3 vWorldNormal;
varying vec3 vWorldPos;

void main() {
  vec3 N = vWorldNormal / max(length(vWorldNormal), 0.0001);
  vec3 L = uSunDir / max(length(uSunDir), 0.0001);
  vec3 toCam = cameraPosition - vWorldPos;
  vec3 V = toCam / max(length(toCam), 0.0001);

  float sunUp = smoothstep(-0.08, 0.28, L.y);
  float ndl = dot(N, L);
  // Soft painterly anime ramp (smooth cel transition, no harsh black shadows)
  float diff = smoothstep(-0.22, 0.68, ndl);
  float hemi = 0.5 + 0.5 * N.y;

  vec3 skyCol = mix(vec3(0.56, 0.72, 0.90), vec3(0.46, 0.52, 0.60), uOvercast);
  vec3 grdCol = vec3(0.32, 0.36, 0.28);
  vec3 amb = mix(grdCol, skyCol, hemi) * mix(0.64, 0.36, uNight);

  vec3 sunCol = mix(vec3(1.00, 0.76, 0.52), vec3(1.00, 0.97, 0.90), smoothstep(0.08, 0.45, L.y));
  sunCol *= (1.0 - uOvercast * 0.55) * (1.0 - uNight * 0.85) * sunUp;

  // Gentle rim highlight (no pow call!)
  float fres = clamp(1.0 - max(dot(N, V), 0.0), 0.0, 1.0);
  float rim = fres * fres * 0.22 * (1.0 - uNight * 0.55);

  vec3 col = vColor * (amb + sunCol * (0.28 + 0.72 * diff)) + vec3(0.95, 0.97, 1.0) * rim;

  // Underwater turquoise optical tint for Koi / River Fish (uKind == 1)
  if (uKind > 0.5 && uKind < 1.5) {
    col = mix(col, vec3(0.18, 0.56, 0.66), 0.22);
    // Brighten koi pattern slightly so schools read clearly beneath clear water
    col *= 1.12;
  }

  col = clamp(col, vec3(0.0), vec3(1.05));
  gl_FragColor = vec4(col, 1.0);
}
`;

/* ============================================================================
 * 4. SCULPTED WILDLIFE PROTOTYPE GEOMETRIES (ONE-TIME BUILD, DISPOSED CLEANLY)
 * ============================================================================ */

function buildWildlifeGeometries(T) {
  const box = new T.BoxGeometry(1, 1, 1);
  const cyl6 = new T.CylinderGeometry(0.5, 0.5, 1, 6);
  const cyl8 = new T.CylinderGeometry(0.5, 0.5, 1, 8);
  const sph8 = new T.SphereGeometry(0.5, 8, 6);
  const cone4 = new T.ConeGeometry(0.5, 1, 4);
  const cone6 = new T.ConeGeometry(0.5, 1, 6);
  const octa = new T.OctahedronGeometry(0.5, 0);

  // 1) Sculpted Butterfly (forewings + scalloped hindwings + slender thorax + antennae)
  const butterflyGeo = (() => {
    const b = createWildlifeGeoBuilder(T);
    // Slender dark thorax & abdomen
    b.add(cyl6, 0x262024, 0, 0, 0, -0.02, 0.032, 0.22, 0.032, Math.PI * 0.5, 0, 0);
    b.add(sph8, 0x262024, 0, 0, 0.01, 0.10, 0.042, 0.042, 0.042);
    // Delicate twin antennae
    for (const s of [-1, 1]) {
      b.add(box, 0x262024, 0, s * 0.028, 0.045, 0.15, 0.008, 0.008, 0.09, -0.35, s * 0.35, 0);
      const part = s < 0 ? 1 : 2;
      // Upper forewing (bright white base so aTint renders monarch/azure/gold crisply!)
      b.add(box, 0xffffff, part, s * 0.145, 0.012, 0.05, 0.25, 0.008, 0.17, 0, s * -0.22, 0);
      // Dark outer margin accent strip on forewing
      b.add(box, 0x30262b, part, s * 0.255, 0.014, 0.07, 0.045, 0.010, 0.15, 0, s * -0.22, 0);
      // Lower hindwing
      b.add(box, 0xf2f0eb, part, s * 0.105, 0.008, -0.09, 0.18, 0.008, 0.14, 0, s * 0.25, 0);
      b.add(box, 0x30262b, part, s * 0.18, 0.010, -0.11, 0.035, 0.010, 0.12, 0, s * 0.25, 0);
    }
    return b.build();
  })();

  // 2) Sculpted Koi & Silver River Fish (+Z = head, -Z = tail)
  const fishGeo = (() => {
    const b = createWildlifeGeoBuilder(T);
    // Plump streamlined body + white/cream belly + patterned back
    b.add(sph8, 0xffffff, 0, 0, 0.01, 0.04, 0.18, 0.16, 0.56);
    b.add(sph8, 0xfdf9f0, 0, 0, -0.02, 0.06, 0.15, 0.11, 0.44);
    // Tapered caudal peduncle
    b.add(cone6, 0xf2eee6, 0, 0, 0, -0.28, 0.12, 0.28, 0.11, -Math.PI * 0.5, 0, 0);
    // Dorsal fin
    b.add(box, 0xf8f4ec, 0, 0, 0.095, -0.02, 0.016, 0.09, 0.22, -0.22, 0, 0);
    // Paired sweeping pectoral fins
    for (const s of [-1, 1]) {
      b.add(box, 0xfaf6ee, 0, s * 0.11, -0.02, 0.08, 0.13, 0.012, 0.09, 0, s * 0.48, s * -0.24);
    }
    // Sweeping forked caudal tail fin (aPart = 3)
    b.add(box, 0xffffff, 3, 0, 0.045, -0.44, 0.018, 0.11, 0.19, 0.46, 0, 0);
    b.add(box, 0xffffff, 3, 0, -0.045, -0.44, 0.018, 0.11, 0.19, -0.46, 0, 0);
    return b.build();
  })();

  // 3) Sculpted Coastal Seagull (white sleek torso, slate-grey inner wings, black tips, yellow beak)
  const seagullGeo = (() => {
    const b = createWildlifeGeoBuilder(T);
    // Torso, chest & neck (+Z forward)
    b.add(sph8, 0xfbfaf6, 0, 0, 0, 0.02, 0.28, 0.24, 0.68);
    b.add(sph8, 0xffffff, 0, 0, 0.08, 0.36, 0.17, 0.16, 0.20);
    // Yellow coastal beak
    b.add(cone4, 0xf2b830, 0, 0, 0.06, 0.52, 0.065, 0.19, 0.055, Math.PI * 0.5, 0, 0);
    // Fanned white tail (aPart = 3)
    b.add(box, 0xf5f5f2, 3, 0, 0.02, -0.44, 0.28, 0.024, 0.32, 0.08, 0, 0);
    // Swept cambered gull wings: slate-grey inner arm + dark charcoal wingtip (aPart = 1 / 2)
    for (const s of [-1, 1]) {
      const part = s < 0 ? 1 : 2;
      b.add(box, 0xa8b4c2, part, s * 0.42, 0.05, 0.04, 0.72, 0.036, 0.26, 0, s * -0.14, s * 0.10);
      b.add(box, 0x353c48, part, s * 0.96, 0.05, -0.06, 0.48, 0.026, 0.17, 0, s * -0.34, s * -0.08);
    }
    return b.build();
  })();

  // 4) Sculpted Village Tree Sparrow (plump warm-brown body, chestnut cap, cream cheek, neat wings)
  const sparrowGeo = (() => {
    const b = createWildlifeGeoBuilder(T);
    // Plump oval body & warm cream breast
    b.add(sph8, 0x9c6e4b, 0, 0, 0.10, 0, 0.14, 0.13, 0.20);
    b.add(sph8, 0xeadec8, 0, 0, 0.085, 0.025, 0.125, 0.11, 0.16);
    // Chestnut crown head + tiny dark beak
    b.add(sph8, 0x7c482e, 0, 0, 0.18, 0.095, 0.105, 0.098, 0.105);
    b.add(sph8, 0xf2eadc, 0, 0, 0.165, 0.10, 0.108, 0.055, 0.07);
    b.add(cone4, 0x3a2c24, 0, 0, 0.17, 0.165, 0.032, 0.065, 0.032, Math.PI * 0.5, 0, 0);
    // Tiny legs
    for (const s of [-1, 1]) {
      b.add(cyl6, 0x6b5240, 0, s * 0.032, 0.03, 0.0, 0.014, 0.065, 0.014);
    }
    // Upturned sparrow tail (aPart = 3)
    b.add(box, 0x6c4c36, 3, 0, 0.14, -0.14, 0.055, 0.016, 0.15, 0.34, 0, 0);
    // Flapping brown-speckled wings (aPart = 1 / 2)
    for (const s of [-1, 1]) {
      const part = s < 0 ? 1 : 2;
      b.add(box, 0x86593b, part, s * 0.145, 0.12, -0.01, 0.18, 0.020, 0.11, 0, s * -0.16, s * 0.06);
      b.add(box, 0x5c3e2b, part, s * 0.24, 0.12, -0.04, 0.08, 0.014, 0.08, 0, s * -0.25, 0);
    }
    return b.build();
  })();

  // 5) Sculpted Woodland Sika Deer (graceful tawny body, pale belly, spotted flanks, slender legs, head & antlers)
  const deerGeo = (() => {
    const b = createWildlifeGeoBuilder(T);
    // Torso (y centered ~0.92m, length ~1.18m along Z, +Z forward)
    b.add(sph8, 0xb87848, 0, 0, 0.92, -0.02, 0.44, 0.46, 1.18);
    b.add(sph8, 0xe8d8be, 0, 0, 0.80, -0.02, 0.36, 0.28, 0.94); // pale cream belly
    b.add(sph8, 0xf2e8d8, 0, 0, 0.94, -0.54, 0.30, 0.30, 0.24); // white sika rump patch
    // Delicate summer fawn spots on flanks
    for (const s of [-1, 1]) {
      b.add(sph8, 0xf4e4c8, 0, s * 0.21, 1.00, 0.10, 0.07, 0.06, 0.08);
      b.add(sph8, 0xf4e4c8, 0, s * 0.21, 0.98, -0.12, 0.07, 0.06, 0.08);
      b.add(sph8, 0xf4e4c8, 0, s * 0.19, 1.04, -0.28, 0.06, 0.05, 0.07);
    }
    // Short wagging white-edged tail (aPart = 3)
    b.add(box, 0xf6eee0, 3, 0, 0.96, -0.64, 0.09, 0.18, 0.08, -0.45, 0, 0);

    // Front legs (aPart = 4) & Hind legs (aPart = 5) reaching cleanly to y = 0
    for (const s of [-1, 1]) {
      // Front upper + lower + hoof
      b.add(cyl6, 0xa86b3e, 4, s * 0.15, 0.56, 0.34, 0.105, 0.44, 0.11);
      b.add(cyl6, 0x945d36, 4, s * 0.15, 0.20, 0.35, 0.072, 0.38, 0.075);
      b.add(box, 0x2c221d, 4, s * 0.15, 0.03, 0.37, 0.075, 0.06, 0.09);
      // Hind haunch + lower + hoof
      b.add(cyl6, 0xa86b3e, 5, s * 0.16, 0.58, -0.36, 0.135, 0.48, 0.15, 0.12, 0, 0);
      b.add(cyl6, 0x945d36, 5, s * 0.16, 0.20, -0.40, 0.075, 0.38, 0.08, -0.06, 0, 0);
      b.add(box, 0x2c221d, 5, s * 0.16, 0.03, -0.39, 0.075, 0.06, 0.09);
    }

    // Neck, graceful head, nose, alert ears & delicate forked antlers (aPart = 6)
    b.add(cyl8, 0xb47444, 6, 0, 1.24, 0.46, 0.22, 0.58, 0.24, 0.32, 0, 0);
    b.add(sph8, 0xbc7c4a, 6, 0, 1.54, 0.62, 0.22, 0.22, 0.34);
    b.add(box, 0xa2663a, 6, 0, 1.49, 0.78, 0.13, 0.12, 0.18, 0.14, 0, 0);
    b.add(box, 0x2b201c, 6, 0, 1.48, 0.87, 0.07, 0.06, 0.05); // dark muzzle tip
    for (const s of [-1, 1]) {
      // Alert ears
      b.add(box, 0xc48858, 6, s * 0.13, 1.67, 0.56, 0.07, 0.18, 0.05, -0.18, s * 0.32, s * -0.42);
      // Delicate forked antlers
      b.add(cyl6, 0xdfd0b4, 6, s * 0.10, 1.76, 0.58, 0.032, 0.36, 0.032, -0.22, 0, s * -0.34);
      b.add(cyl6, 0xdfd0b4, 6, s * 0.18, 1.92, 0.60, 0.022, 0.20, 0.022, 0.25, 0, s * -0.58);
      b.add(cyl6, 0xdfd0b4, 6, s * 0.14, 1.95, 0.52, 0.022, 0.18, 0.022, -0.38, 0, s * -0.18);
    }
    return b.build();
  })();

  // 6) Sculpted Meadow Rabbit (plump oval body, fluffy white cotton tail, tall ears, hopping paws)
  const rabbitGeo = (() => {
    const b = createWildlifeGeoBuilder(T);
    // Rounded body + cream belly
    b.add(sph8, 0xffffff, 0, 0, 0.18, -0.02, 0.24, 0.23, 0.36);
    b.add(sph8, 0xf6f0e4, 0, 0, 0.12, 0.00, 0.19, 0.14, 0.28);
    // Fluffy white cotton tail (aPart = 3)
    b.add(sph8, 0xfffaf2, 3, 0, 0.17, -0.21, 0.11, 0.11, 0.11);
    // Front paws (aPart = 4) & strong coiled hind haunches/feet (aPart = 5)
    for (const s of [-1, 1]) {
      b.add(cyl6, 0xeee4d6, 4, s * 0.07, 0.06, 0.13, 0.055, 0.12, 0.065);
      b.add(sph8, 0xf2e8da, 5, s * 0.10, 0.12, -0.10, 0.11, 0.14, 0.15);
      b.add(box, 0xeee4d6, 5, s * 0.09, 0.03, -0.05, 0.065, 0.05, 0.16);
    }
    // Cute head, pink-tinted nose, tall upright ears (aPart = 6)
    b.add(sph8, 0xffffff, 6, 0, 0.28, 0.16, 0.17, 0.16, 0.19);
    b.add(sph8, 0xf0a8aa, 6, 0, 0.27, 0.255, 0.04, 0.035, 0.03);
    for (const s of [-1, 1]) {
      b.add(box, 0xf5ece0, 6, s * 0.055, 0.44, 0.13, 0.042, 0.22, 0.032, -0.18, s * 0.15, s * -0.16);
      b.add(box, 0xe8b4b8, 6, s * 0.055, 0.44, 0.142, 0.022, 0.16, 0.014, -0.18, s * 0.15, s * -0.16);
    }
    return b.build();
  })();

  [box, cyl6, cyl8, sph8, cone4, cone6, octa].forEach((g) => g.dispose());
  return { butterflyGeo, fishGeo, seagullGeo, sparrowGeo, deerGeo, rabbitGeo };
}

/* ============================================================================
 * 5. MAIN FACTORY: createWeatherWildlife(ctx)
 * ============================================================================ */

export function createWeatherWildlife(ctx = {}) {
  const T = ctx.THREE;
  if (!T) throw new Error('createWeatherWildlife requires ctx.THREE');

  const scene = ctx.scene || null;
  const groundYFn = typeof ctx.groundY === 'function' ? ctx.groundY : () => 1.5;
  const WATER_Y = Number.isFinite(ctx.WATER_Y) ? ctx.WATER_Y : -1.2;
  const PORT_CITY = ctx.PORT_CITY || { x: 52, z: 290, r: 58, y: 1.2 };
  const S = ctx.S || { preset: 3 };

  const safeGroundY = (x, z) => {
    const y = groundYFn(safeNum(x, 0), safeNum(z, 0));
    return Number.isFinite(y) ? y : 1.5;
  };

  const root = new T.Group();
  root.name = 'weather_wildlife';

  const disposableGeos = [];
  const disposableMats = [];
  const trackGeo = (g) => { if (g) disposableGeos.push(g); return g; };
  const trackMat = (m) => { if (m) disposableMats.push(m); return m; };

  const rng = makeRng(45103);

  /* --------------------------------------------------------------------------
   * A. DYNAMIC WEATHER DIRECTOR STATE
   * -------------------------------------------------------------------------- */
  let userMode = 'auto';
  let autoIdx = 0;
  let autoTimer = 0;
  let activeMode = AUTO_SCHEDULE[0].mode;

  const cur = {
    wetness: 0.0,
    rain: 0.0,
    overcast: 0.0,
    fogBoost: 0.0,
    wind: 0.18,
    lightning: 0.0,
  };

  let lightningCooldown = 12.0;
  let lightningAge = 99.0;
  let lightningStrength = 0.0;

  // Cached public state object (zero allocation in getState())
  const publicState = {
    mode: userMode,
    activeMode,
    wetness: 0,
    rain: 0,
    overcast: 0,
    fogBoost: 0,
    wind: 0.18,
    lightning: 0,
  };

  function syncPublicState() {
    publicState.mode = userMode;
    publicState.activeMode = activeMode;
    publicState.wetness = cur.wetness;
    publicState.rain = cur.rain;
    publicState.overcast = cur.overcast;
    publicState.fogBoost = cur.fogBoost;
    publicState.wind = cur.wind;
    publicState.lightning = cur.lightning;
  }

  function setWeather(mode) {
    const m = typeof mode === 'string' ? mode.trim().toLowerCase() : 'auto';
    if (!VALID_MODES.has(m)) return publicState;
    userMode = m;
    if (m === 'auto') {
      activeMode = AUTO_SCHEDULE[autoIdx].mode;
    } else {
      activeMode = m;
    }
    syncPublicState();
    return publicState;
  }

  function getState() {
    return publicState;
  }

  /* --------------------------------------------------------------------------
   * B. WEATHER VISUAL MESHES (Rain Streaks, Splash Rings, Valley Mist)
   * -------------------------------------------------------------------------- */

  // B1. 3D Slanted Rain Streaks (1 InstancedMesh, 0 DC when dry or indoors)
  const RAIN_MAX = 1200;
  const rainGeo = trackGeo(new T.PlaneGeometry(1, 1, 1, 1));
  const rainSeeds = new Float32Array(RAIN_MAX * 4);
  for (let i = 0; i < RAIN_MAX; i++) {
    rainSeeds[i * 4]     = rng() * 2 - 1;       // x in [-1, 1]
    rainSeeds[i * 4 + 1] = rng();               // vertical phase [0, 1]
    rainSeeds[i * 4 + 2] = rng() * 2 - 1;       // z in [-1, 1]
    rainSeeds[i * 4 + 3] = 0.72 + rng() * 0.62; // speed & length variance
  }
  rainGeo.setAttribute('aRainSeed', new T.InstancedBufferAttribute(rainSeeds, 4));

  const rainMat = trackMat(new T.ShaderMaterial({
    vertexShader: RAIN_VERT,
    fragmentShader: RAIN_FRAG,
    uniforms: {
      uTime:      { value: 0 },
      uRain:      { value: 0 },
      uWind:      { value: 0.2 },
      uWindDir:   { value: new T.Vector2(0.82, 0.57) },
      uCamPos:    { value: new T.Vector3() },
      uSunDir:    { value: new T.Vector3(0.4, 0.8, 0.3) },
      uNight:     { value: 0 },
      uLightning: { value: 0 },
    },
    transparent: true,
    depthWrite: false,
    side: T.DoubleSide,
  }));

  const rainMesh = new T.InstancedMesh(rainGeo, rainMat, RAIN_MAX);
  rainMesh.name = 'weather_rain_streaks';
  rainMesh.frustumCulled = false;
  rainMesh.visible = false;
  const _idMat = new T.Matrix4();
  for (let i = 0; i < RAIN_MAX; i++) rainMesh.setMatrixAt(i, _idMat);
  rainMesh.instanceMatrix.needsUpdate = true;
  root.add(rainMesh);

  // B2. Expanding Ground & Water Rain Splash Rings (1 InstancedMesh, 0 DC when dry or indoors)
  const SPLASH_MAX = 160;
  const splashGeo = trackGeo(new T.PlaneGeometry(1, 1, 1, 1));
  splashGeo.rotateX(-Math.PI * 0.5);
  const splashStateArr = new Float32Array(SPLASH_MAX * 2);
  const splashStateAttr = new T.InstancedBufferAttribute(splashStateArr, 2);
  splashGeo.setAttribute('aSplashState', splashStateAttr);

  const splashMat = trackMat(new T.ShaderMaterial({
    vertexShader: SPLASH_VERT,
    fragmentShader: SPLASH_FRAG,
    uniforms: {
      uRain:      { value: 0 },
      uNight:     { value: 0 },
      uLightning: { value: 0 },
    },
    transparent: true,
    depthWrite: false,
    side: T.DoubleSide,
  }));

  const splashMesh = new T.InstancedMesh(splashGeo, splashMat, SPLASH_MAX);
  splashMesh.name = 'weather_rain_splashes';
  splashMesh.frustumCulled = false;
  splashMesh.visible = false;
  root.add(splashMesh);

  // Flat typed arrays for splash simulation (0 GC)
  const spX = new Float32Array(SPLASH_MAX);
  const spY = new Float32Array(SPLASH_MAX);
  const spZ = new Float32Array(SPLASH_MAX);
  const spAge = new Float32Array(SPLASH_MAX);
  const spLife = new Float32Array(SPLASH_MAX);
  const spWater = new Float32Array(SPLASH_MAX);
  const spScale = new Float32Array(SPLASH_MAX);
  for (let i = 0; i < SPLASH_MAX; i++) {
    spLife[i] = 0.42 + rng() * 0.34;
    spAge[i] = rng() * spLife[i];
    spScale[i] = 0.36;
  }

  // B3. Golden Morning / Valley Mist Ribbons (1 InstancedMesh, 0 DC in dry clear midday or indoors)
  const MIST_SPOTS = [
    // Starter Lake / Sakura Lake basin
    [-26, 76, 36, 24, 0.9, 0.95],
    [-12, 82, 32, 22, 1.3, 0.88],
    [-34, 62, 28, 20, 0.7, 0.85],
    [-8,  68, 26, 18, 1.0, 0.82],
    [-22, 92, 34, 24, 1.1, 0.85],
    // Village outskirts & Sakura Meadow low valleys
    [-38, 12, 32, 22, 1.6, 0.72],
    [36, -16, 34, 22, 1.7, 0.74],
    [30,  34, 30, 20, 1.5, 0.72],
    [-38, -32, 32, 24, 1.8, 0.70],
    [46,  22, 36, 24, 1.6, 0.75],
    // Shadow Forest misty glens
    [-24, -122, 42, 28, 2.2, 0.88],
    [20,  -146, 40, 26, 2.0, 0.84],
    [-46, -178, 44, 30, 2.3, 0.86],
    [-58, -228, 46, 32, 2.4, 0.88],
    // Starlight Port Lagoon shoreline
    [PORT_CITY.x - 20, PORT_CITY.z + 44, 38, 26, 1.0, 0.84],
    [PORT_CITY.x + 22, PORT_CITY.z + 48, 38, 26, 1.1, 0.84],
    [PORT_CITY.x,      PORT_CITY.z + 72, 46, 30, 1.2, 0.80],
    [PORT_CITY.x - 36, PORT_CITY.z + 24, 34, 24, 1.3, 0.76],
  ];
  const MIST_FOLLOW = 4; // 4 soft low valley wisps drifting gently around player
  const MIST_MAX = MIST_SPOTS.length + MIST_FOLLOW;

  const mistGeo = trackGeo(new T.PlaneGeometry(1, 1, 2, 2));
  mistGeo.rotateX(-Math.PI * 0.5);
  const mistSeeds = new Float32Array(MIST_MAX * 4);
  for (let i = 0; i < MIST_MAX; i++) {
    mistSeeds[i * 4]     = rng() * TAU;
    mistSeeds[i * 4 + 1] = 0.6 + rng() * 0.8;
    mistSeeds[i * 4 + 2] = i < MIST_SPOTS.length ? MIST_SPOTS[i][5] : 0.62;
    mistSeeds[i * 4 + 3] = 0.5 + rng() * 1.1;
  }
  mistGeo.setAttribute('aMistSeed', new T.InstancedBufferAttribute(mistSeeds, 4));

  const mistMat = trackMat(new T.ShaderMaterial({
    vertexShader: MIST_VERT,
    fragmentShader: MIST_FRAG,
    uniforms: {
      uTime:    { value: 0 },
      uMistAmt: { value: 0 },
      uMistCol: { value: new T.Color(0xfff0d4) },
    },
    transparent: true,
    depthWrite: false,
    side: T.DoubleSide,
  }));

  const mistMesh = new T.InstancedMesh(mistGeo, mistMat, MIST_MAX);
  mistMesh.name = 'weather_valley_mist';
  mistMesh.frustumCulled = false;
  mistMesh.visible = false;
  root.add(mistMesh);

  // Pre-build static transforms for the fixed valley/lake mist ribbons
  const _mTmp = new T.Matrix4();
  const _pTmp = new T.Vector3();
  const _qTmp = new T.Quaternion();
  const _eTmp = new T.Euler(0, 0, 0, 'YXZ');
  const _sTmp = new T.Vector3();
  const _zeroMat = new T.Matrix4().makeScale(0, 0, 0);

  for (let i = 0; i < MIST_SPOTS.length; i++) {
    const [mx, mz, mw, md, hOff] = MIST_SPOTS[i];
    const gy = safeGroundY(mx, mz);
    const my = Math.max(gy, WATER_Y) + hOff;
    _pTmp.set(mx, my, mz);
    _eTmp.set(0, rng() * Math.PI, 0);
    _qTmp.setFromEuler(_eTmp);
    _sTmp.set(mw, 1, md);
    _mTmp.compose(_pTmp, _qTmp, _sTmp);
    mistMesh.setMatrixAt(i, _mTmp);
  }
  mistMesh.instanceMatrix.needsUpdate = true;

  /* --------------------------------------------------------------------------
   * C. LIVING REAL-LIFE WILDLIFE (6 InstancedMeshes <= 7 DC total, 0 GC!)
   * -------------------------------------------------------------------------- */
  const wGeos = buildWildlifeGeometries(T);

  function makeWildlifeSystem(name, baseGeo, count, kindId, tintHexes) {
    trackGeo(baseGeo);
    const tintArr = new Float32Array(count * 3);
    const animArr = new Float32Array(count * 4);
    const c = new T.Color();
    for (let i = 0; i < count; i++) {
      c.setHex(tintHexes[i % tintHexes.length]);
      tintArr[i * 3]     = c.r;
      tintArr[i * 3 + 1] = c.g;
      tintArr[i * 3 + 2] = c.b;
      animArr[i * 4]     = rng() * TAU;
      animArr[i * 4 + 1] = 6.0;
      animArr[i * 4 + 2] = 0.5;
      animArr[i * 4 + 3] = 0.0;
    }
    baseGeo.setAttribute('aTint', new T.InstancedBufferAttribute(tintArr, 3));
    const animAttr = new T.InstancedBufferAttribute(animArr, 4);
    baseGeo.setAttribute('aAnim', animAttr);

    const mat = trackMat(new T.ShaderMaterial({
      vertexShader: WILDLIFE_VERT,
      fragmentShader: WILDLIFE_FRAG,
      uniforms: {
        uTime:     { value: 0 },
        uKind:     { value: kindId },
        uSunDir:   { value: new T.Vector3(0.4, 0.8, 0.3) },
        uNight:    { value: 0 },
        uOvercast: { value: 0 },
      },
      side: kindId === 0 ? T.DoubleSide : T.FrontSide,
    }));

    const im = new T.InstancedMesh(baseGeo, mat, count);
    im.name = name;
    im.castShadow = false;
    im.receiveShadow = false;
    im.frustumCulled = false;
    root.add(im);
    return { im, mat, animArr, animAttr, count };
  }

  // 1) Fluttering Butterflies (24 monarch / azure / gold / sakura butterflies over Meadow & Village flowers)
  const BFLY_N = 24;
  const bflySys = makeWildlifeSystem(
    'wildlife_butterflies',
    wGeos.butterflyGeo,
    BFLY_N,
    0.0,
    [0xff9428, 0x4cd8ff, 0xffe258, 0xffa6d2, 0xffae34, 0x70e8ff]
  );
  const BFLY_PATCHES = [
    [-8.6, 5.4], [14.0, 9.5], [4.5, -9.5], [-14.0, 14.0],
    [22.0, 8.0], [-24.0, 26.0], [18.0, -18.0], [-18.0, -8.0],
    [28.0, -4.0], [-30.0, 14.0], [8.0, 22.0], [-4.0, 32.0],
  ];
  const bfHomeX = new Float32Array(BFLY_N);
  const bfHomeZ = new Float32Array(BFLY_N);
  const bfRadX = new Float32Array(BFLY_N);
  const bfRadZ = new Float32Array(BFLY_N);
  const bfFreq = new Float32Array(BFLY_N);
  const bfPhase = new Float32Array(BFLY_N);
  const bfScale = new Float32Array(BFLY_N);
  for (let i = 0; i < BFLY_N; i++) {
    const patch = BFLY_PATCHES[i % BFLY_PATCHES.length];
    bfHomeX[i] = patch[0] + (rng() - 0.5) * 8.0;
    bfHomeZ[i] = patch[1] + (rng() - 0.5) * 8.0;
    bfRadX[i] = 2.4 + rng() * 4.2;
    bfRadZ[i] = 2.2 + rng() * 3.8;
    bfFreq[i] = 0.42 + rng() * 0.34;
    bfPhase[i] = rng() * TAU;
    bfScale[i] = 0.72 + rng() * 0.42;
    bflySys.animArr[i * 4 + 1] = 11.5 + rng() * 4.5; // crisp butterfly wingbeats
  }

  // 2) Swimming Koi & Silver River Fish (28 colorful koi & silver fish in Starter Lake & Starlight Port Lagoon)
  const FISH_N = 28;
  const fishSys = makeWildlifeSystem(
    'wildlife_koi_fish',
    wGeos.fishGeo,
    FISH_N,
    1.0,
    [0xff5a22, 0xffcf38, 0xfff6ea, 0xff7b3c, 0xc8e4f4, 0xff4418, 0xe8f4fa]
  );
  // Verified deep-water school centers (height < WATER_Y - 0.5m)
  const FISH_SCHOOLS = [
    // Starter Lake / Sakura Lake (14 fish across 3 schools)
    { cx: -32, cz: 66, rx: 6.5, rz: 5.5 },
    { cx: -15, cz: 76, rx: 8.0, rz: 6.5 },
    { cx: -24, cz: 88, rx: 9.5, rz: 7.5 },
    // Starlight Port Lagoon (14 fish across 2 coastal schools beside the pier & sailboats)
    { cx: PORT_CITY.x - 12, cz: PORT_CITY.z + 48, rx: 8.5, rz: 7.0 },
    { cx: PORT_CITY.x + 13, cz: PORT_CITY.z + 52, rx: 9.0, rz: 7.5 },
  ];
  const fiSchool = new Uint8Array(FISH_N);
  const fiPhase = new Float32Array(FISH_N);
  const fiSpeed = new Float32Array(FISH_N);
  const fiOffX = new Float32Array(FISH_N);
  const fiOffZ = new Float32Array(FISH_N);
  const fiDepth = new Float32Array(FISH_N);
  const fiScale = new Float32Array(FISH_N);
  for (let i = 0; i < FISH_N; i++) {
    const sc = i < 14 ? (i % 3) : (3 + (i % 2));
    fiSchool[i] = sc;
    fiPhase[i] = rng() * TAU;
    fiSpeed[i] = 0.24 + rng() * 0.16;
    fiOffX[i] = (rng() - 0.5) * 3.4;
    fiOffZ[i] = (rng() - 0.5) * 3.4;
    fiDepth[i] = 0.18 + rng() * 0.18; // WATER_Y - 0.18 .. -0.36m
    fiScale[i] = 0.85 + rng() * 0.45;
    fishSys.animArr[i * 4 + 1] = 6.5 + rng() * 3.2;
    fishSys.animArr[i * 4 + 2] = 0.72 + rng() * 0.35;
  }

  // 3) Soaring Coastal Seagulls (18 seagulls circling Starlight Port City harbor, piers & ocean shoreline)
  const GULL_N = 18;
  const gullSys = makeWildlifeSystem(
    'wildlife_coastal_seagulls',
    wGeos.seagullGeo,
    GULL_N,
    2.0,
    [0xffffff, 0xf8f9fc, 0xf4f6fa]
  );
  const guCx = new Float32Array(GULL_N);
  const guCz = new Float32Array(GULL_N);
  const guRad = new Float32Array(GULL_N);
  const guAlt = new Float32Array(GULL_N);
  const guSpd = new Float32Array(GULL_N);
  const guPh = new Float32Array(GULL_N);
  const guDir = new Float32Array(GULL_N);
  const guScale = new Float32Array(GULL_N);
  for (let i = 0; i < GULL_N; i++) {
    const overPier = i < 12;
    guCx[i] = PORT_CITY.x + (overPier ? (rng() - 0.5) * 38 : (rng() - 0.5) * 90);
    guCz[i] = PORT_CITY.z + (overPier ? (14 + rng() * 48) : (-10 + rng() * 88));
    guRad[i] = 16 + rng() * 32;
    guAlt[i] = 10.5 + rng() * 16.5;
    guSpd[i] = 0.18 + rng() * 0.14;
    guPh[i] = rng() * TAU;
    guDir[i] = i % 2 === 0 ? 1 : -1;
    guScale[i] = 0.86 + rng() * 0.32;
    gullSys.animArr[i * 4 + 1] = 5.4 + rng() * 1.4;
  }

  // 4) Village Sparrows (16 warm-brown sparrows hopping along village paths & flitting between Sakura eaves)
  const SPARROW_N = 16;
  const sparrowSys = makeWildlifeSystem(
    'wildlife_village_sparrows',
    wGeos.sparrowGeo,
    SPARROW_N,
    2.0,
    [0xffffff, 0xf6ece4, 0xeee4dc, 0xfaefe6]
  );
  const SPARROW_SPOTS = [
    [-6.5, -2.5, 0], [5.8, -1.8, 0], [-9.2, 6.8, 0], [8.8, 6.2, 0],
    [-2.5, -13.5, 0], [4.2, -14.2, 0], [-14.2, -10.5, 0], [12.5, -5.5, 0],
    // High Sakura eaves / roofline perches (extra Y offset > 0)
    [-16.2, -4.2, 3.6], [15.5, 4.0, 3.5], [-23.5, -12.0, 3.5], [22.5, -20.0, 3.6],
    [-19.5, 11.2, 4.2], [23.5, -7.2, 4.2], [-15.5, -19.5, 4.4], [11.5, -15.0, 3.8],
  ];
  const spPosX = new Float32Array(SPARROW_N);
  const spPosY = new Float32Array(SPARROW_N);
  const spPosZ = new Float32Array(SPARROW_N);
  const spFromX = new Float32Array(SPARROW_N);
  const spFromY = new Float32Array(SPARROW_N);
  const spFromZ = new Float32Array(SPARROW_N);
  const spToX = new Float32Array(SPARROW_N);
  const spToY = new Float32Array(SPARROW_N);
  const spToZ = new Float32Array(SPARROW_N);
  const spYaw = new Float32Array(SPARROW_N);
  const spState = new Uint8Array(SPARROW_N); // 0 = hopping/perching, 1 = flitting in flight
  const spTimer = new Float32Array(SPARROW_N);
  const spDur = new Float32Array(SPARROW_N);
  const spHopPh = new Float32Array(SPARROW_N);
  const sprScale = new Float32Array(SPARROW_N);

  for (let i = 0; i < SPARROW_N; i++) {
    const spot = SPARROW_SPOTS[i % SPARROW_SPOTS.length];
    const sx = spot[0] + (rng() - 0.5) * 2.2;
    const sz = spot[1] + (rng() - 0.5) * 2.2;
    const sy = safeGroundY(sx, sz) + spot[2];
    spPosX[i] = spFromX[i] = spToX[i] = sx;
    spPosY[i] = spFromY[i] = spToY[i] = sy;
    spPosZ[i] = spFromZ[i] = spToZ[i] = sz;
    spYaw[i] = rng() * TAU;
    spState[i] = 0;
    spTimer[i] = rng() * 5.0;
    spDur[i] = 4.2 + rng() * 5.2;
    spHopPh[i] = rng() * TAU;
    sprScale[i] = 0.92 + rng() * 0.24;
    sparrowSys.animArr[i * 4 + 1] = 15.0 + rng() * 4.0;
  }

  // 5) Woodland Deer (8 graceful deer grazing in Sakura Meadow & Shadow Forest clearings)
  const DEER_N = 8;
  const deerSys = makeWildlifeSystem(
    'wildlife_woodland_deer',
    wGeos.deerGeo,
    DEER_N,
    3.0,
    [0xffffff, 0xf2e4d6, 0xe8d6c4, 0xf8ece0]
  );
  const DEER_HOMES = [
    // Sakura Meadow clearings
    [46, -12], [54, 18], [-48, -28], [-54, 20],
    // Shadow Forest clearings
    [-26, -98], [28, -118], [-44, -172], [20, -182],
  ];
  const deHomeX = new Float32Array(DEER_N);
  const deHomeZ = new Float32Array(DEER_N);
  const deX = new Float32Array(DEER_N);
  const deZ = new Float32Array(DEER_N);
  const deTargetX = new Float32Array(DEER_N);
  const deTargetZ = new Float32Array(DEER_N);
  const deYaw = new Float32Array(DEER_N);
  const deTimer = new Float32Array(DEER_N);
  const deFlee = new Float32Array(DEER_N); // > 0 when gently trotting away from sprinting player
  const deGraze = new Float32Array(DEER_N);
  const deScale = new Float32Array(DEER_N);

  for (let i = 0; i < DEER_N; i++) {
    const hx = DEER_HOMES[i][0];
    const hz = DEER_HOMES[i][1];
    deHomeX[i] = deX[i] = deTargetX[i] = hx;
    deHomeZ[i] = deZ[i] = deTargetZ[i] = hz;
    deYaw[i] = rng() * TAU;
    deTimer[i] = 1.5 + rng() * 5.0;
    deGraze[i] = 0.6;
    deScale[i] = 0.88 + rng() * 0.24;
    deerSys.animArr[i * 4 + 1] = 6.5;
  }

  // 6) Meadow Rabbits (10 meadow rabbits grazing in Sakura Meadow & Shadow Forest edges)
  const RABBIT_N = 10;
  const rabbitSys = makeWildlifeSystem(
    'wildlife_meadow_rabbits',
    wGeos.rabbitGeo,
    RABBIT_N,
    4.0,
    [0xc8a482, 0xb88c66, 0xddd2c2, 0xa87c58, 0xd4be9e]
  );
  const RABBIT_HOMES = [
    [34, -8], [38, 12], [28, 32], [-36, -6], [-40, 24],
    [16, -48], [-18, -56], [-34, -92], [22, -104], [48, -32],
  ];
  const raHomeX = new Float32Array(RABBIT_N);
  const raHomeZ = new Float32Array(RABBIT_N);
  const raX = new Float32Array(RABBIT_N);
  const raZ = new Float32Array(RABBIT_N);
  const raTargetX = new Float32Array(RABBIT_N);
  const raTargetZ = new Float32Array(RABBIT_N);
  const raYaw = new Float32Array(RABBIT_N);
  const raTimer = new Float32Array(RABBIT_N);
  const raFlee = new Float32Array(RABBIT_N);
  const raHop = new Float32Array(RABBIT_N);
  const raScale = new Float32Array(RABBIT_N);

  for (let i = 0; i < RABBIT_N; i++) {
    const hx = RABBIT_HOMES[i][0];
    const hz = RABBIT_HOMES[i][1];
    raHomeX[i] = raX[i] = raTargetX[i] = hx;
    raHomeZ[i] = raZ[i] = raTargetZ[i] = hz;
    raYaw[i] = rng() * TAU;
    raTimer[i] = 0.8 + rng() * 3.2;
    raScale[i] = 0.88 + rng() * 0.24;
    rabbitSys.animArr[i * 4 + 1] = 10.5;
  }

  const wildlifeList = [bflySys, fishSys, gullSys, sparrowSys, deerSys, rabbitSys];

  if (scene && typeof scene.add === 'function') {
    scene.add(root);
  }

  /* --------------------------------------------------------------------------
   * D. PER-FRAME ZERO-GC UPDATE
   * -------------------------------------------------------------------------- */
  let prevPlayerX = 0;
  let prevPlayerZ = 0;
  let hasPrevPlayer = false;
  let rainSeedCtr = 19;

  const _sunVec = new T.Vector3(0.4, 0.8, 0.3);
  const _colGolden = new T.Color(0xffe7c2);
  const _colRainMist = new T.Color(0xc2d2e0);
  const _colNightMist = new T.Color(0x526488);
  const _colWork = new T.Color();

  function nextFastRand() {
    rainSeedCtr = (rainSeedCtr * 1664525 + 1013904223) >>> 0;
    return rainSeedCtr / 4294967296;
  }

  function stepAngle(curA, tgtA, maxDelta) {
    let diff = tgtA - curA;
    while (diff > Math.PI) diff -= TAU;
    while (diff < -Math.PI) diff += TAU;
    if (diff > maxDelta) diff = maxDelta;
    else if (diff < -maxDelta) diff = -maxDelta;
    return curA + diff;
  }

  function update(dt, t, playerPos, camPos, sunDir, night, indoors) {
    const safeDt = clamp(safeNum(dt, 0.016), 0, 0.1);
    const safeT = safeNum(t, 0);
    const nf = clamp(safeNum(night, 0), 0, 1);
    const isIndoors = !!indoors;

    const px = playerPos ? safeNum(playerPos.x, 0) : 0;
    const py = playerPos ? safeNum(playerPos.y, 1.5) : 1.5;
    const pz = playerPos ? safeNum(playerPos.z, 0) : 0;

    const cx = camPos ? safeNum(camPos.x, px) : px;
    const cy = camPos ? safeNum(camPos.y, py + 3.0) : (py + 3.0);
    const cz = camPos ? safeNum(camPos.z, pz + 6.0) : (pz + 6.0);

    // Estimate player ground speed (for deer/rabbit gentle flee trigger)
    let playerSpd = 0;
    if (hasPrevPlayer && safeDt > 1e-4) {
      playerSpd = Math.hypot(px - prevPlayerX, pz - prevPlayerZ) / safeDt;
    }
    prevPlayerX = px;
    prevPlayerZ = pz;
    hasPrevPlayer = true;

    // Normalize sun direction safely
    if (sunDir) {
      const sx = safeNum(sunDir.x, 0.4);
      const sy = safeNum(sunDir.y, 0.8);
      const sz = safeNum(sunDir.z, 0.3);
      const sl = Math.hypot(sx, sy, sz);
      if (sl > 1e-4) _sunVec.set(sx / sl, sy / sl, sz / sl);
      else _sunVec.set(0.4, 0.8, 0.3).normalize();
    } else {
      _sunVec.set(0.4, 0.8, 0.3).normalize();
    }

    const qTier = getQualityTier(S);

    /* ---- 1. Weather Director Interpolation ---- */
    if (userMode === 'auto') {
      autoTimer += safeDt;
      const sched = AUTO_SCHEDULE[autoIdx];
      if (autoTimer >= sched.dur) {
        autoTimer -= sched.dur;
        autoIdx = (autoIdx + 1) % AUTO_SCHEDULE.length;
      }
      activeMode = AUTO_SCHEDULE[autoIdx].mode;
    } else {
      activeMode = userMode;
    }

    const target = WEATHER_PRESETS[activeMode] || WEATHER_PRESETS.clear;
    const isManual = userMode !== 'auto';
    const rate = isManual ? 2.4 : 0.24;
    const blend = 1 - Math.exp(-safeDt * rate);

    const wetRate = target.wetness >= cur.wetness
      ? (isManual ? 2.4 : 0.28)
      : (isManual ? 2.2 : 0.09);
    const wetBlend = 1 - Math.exp(-safeDt * wetRate);

    cur.wetness  = clamp(lerp(cur.wetness,  target.wetness,  wetBlend), 0, 1);
    cur.rain     = clamp(lerp(cur.rain,     target.rain,     blend),    0, 1);
    cur.overcast = clamp(lerp(cur.overcast, target.overcast, blend),    0, 1);
    cur.fogBoost = clamp(lerp(cur.fogBoost, target.fogBoost, blend),    0, 1);

    // Organic wind gusts layered gently over target wind
    const gust = (Math.sin(safeT * 0.41) * 0.07 + Math.sin(safeT * 1.17) * 0.04) * (0.35 + target.wind);
    const tgtWind = clamp(target.wind + gust, 0, 1);
    cur.wind = clamp(lerp(cur.wind, tgtWind, blend), 0, 1);

    // Subtle realistic distant lightning pulse during rain showers
    if (cur.rain > 0.78) {
      lightningCooldown -= safeDt;
      if (lightningCooldown <= 0) {
        lightningAge = 0;
        lightningStrength = 0.65 + nextFastRand() * 0.35;
        lightningCooldown = 11.0 + nextFastRand() * 12.0;
      }
    }
    if (lightningAge < 1.2) {
      lightningAge += safeDt;
      const p1 = Math.exp(-lightningAge * 14.0);
      const p2 = lightningAge > 0.14 ? Math.exp(-(lightningAge - 0.14) * 16.0) * 0.75 : 0;
      cur.lightning = clamp((p1 + p2) * lightningStrength * smoothstep(0.65, 0.85, cur.rain), 0, 1);
    } else {
      cur.lightning = 0;
    }
    syncPublicState();

    /* ---- 2. Rain Streaks (0 DC when dry or indoors) ---- */
    const showRain = !isIndoors && cur.rain >= 0.04;
    rainMesh.visible = showRain;
    if (showRain) {
      const cap = qTier <= 1 ? 480 : (qTier === 2 ? 820 : RAIN_MAX);
      rainMesh.count = Math.max(48, Math.floor(cap * clamp(cur.rain * 1.25, 0.14, 1.0)));
      const u = rainMat.uniforms;
      u.uTime.value = safeT;
      u.uRain.value = cur.rain;
      u.uWind.value = cur.wind;
      u.uWindDir.value.set(Math.cos(0.62 + Math.sin(safeT * 0.12) * 0.25), Math.sin(0.62 + Math.sin(safeT * 0.12) * 0.25));
      u.uCamPos.value.set(cx, cy, cz);
      u.uSunDir.value.copy(_sunVec);
      u.uNight.value = nf;
      u.uLightning.value = cur.lightning;
    }

    /* ---- 3. Expanding Ground & Water Splash Rings (0 DC when dry or indoors) ---- */
    const showSplash = !isIndoors && cur.rain > 0.05;
    splashMesh.visible = showSplash;
    if (showSplash) {
      const sCap = qTier <= 1 ? 64 : (qTier === 2 ? 112 : SPLASH_MAX);
      const activeSplash = Math.max(16, Math.floor(sCap * clamp(cur.rain * 1.2, 0.18, 1.0)));
      splashMesh.count = activeSplash;
      const su = splashMat.uniforms;
      su.uRain.value = cur.rain;
      su.uNight.value = nf;
      su.uLightning.value = cur.lightning;

      for (let i = 0; i < activeSplash; i++) {
        spAge[i] += safeDt;
        const dxC = spX[i] - px;
        const dzC = spZ[i] - pz;
        const tooFar = (dxC * dxC + dzC * dzC) > 28 * 28;
        if (spAge[i] >= spLife[i] || tooFar) {
          spAge[i] = spAge[i] >= spLife[i] ? (spAge[i] - spLife[i]) : 0;
          spLife[i] = 0.38 + nextFastRand() * 0.34;
          const ang = nextFastRand() * TAU;
          const rad = 1.6 + Math.sqrt(nextFastRand()) * 24.0;
          const rx = px + Math.cos(ang) * rad;
          const rz = pz + Math.sin(ang) * rad;
          const gy = safeGroundY(rx, rz);
          const onWater = gy <= WATER_Y + 0.04;
          spX[i] = rx;
          spZ[i] = rz;
          spY[i] = onWater ? (WATER_Y + 0.038) : (gy + 0.036);
          spWater[i] = onWater ? 1.0 : 0.0;
          spScale[i] = onWater ? (0.58 + nextFastRand() * 0.42) : (0.26 + nextFastRand() * 0.22);

          _pTmp.set(spX[i], spY[i], spZ[i]);
          _qTmp.identity();
          _sTmp.set(spScale[i], 1, spScale[i]);
          _mTmp.compose(_pTmp, _qTmp, _sTmp);
          splashMesh.setMatrixAt(i, _mTmp);
        }
        splashStateArr[i * 2]     = clamp(spAge[i] / Math.max(spLife[i], 0.05), 0, 1);
        splashStateArr[i * 2 + 1] = spWater[i];
      }
      splashMesh.instanceMatrix.needsUpdate = true;
      splashStateAttr.needsUpdate = true;
    }

    /* ---- 4. Golden Morning / Valley Mist Ribbons ---- */
    const dawnGlow = smoothstep(-0.08, 0.14, _sunVec.y) * (1 - smoothstep(0.18, 0.46, _sunVec.y));
    const mistAmt = clamp(cur.fogBoost * 1.15 + dawnGlow * 0.48 + cur.rain * 0.32, 0, 1);
    const showMist = !isIndoors && mistAmt > 0.02;
    mistMesh.visible = showMist;
    if (showMist) {
      const mu = mistMat.uniforms;
      mu.uTime.value = safeT;
      mu.uMistAmt.value = mistAmt;
      _colWork.copy(_colGolden).lerp(_colRainMist, clamp(cur.overcast * 0.85 + cur.rain * 0.3, 0, 1));
      _colWork.lerp(_colNightMist, nf * 0.78);
      mu.uMistCol.value.copy(_colWork);

      // Update the 4 dynamic low-mist wisps drifting gently near player
      const baseIdx = MIST_SPOTS.length;
      for (let k = 0; k < MIST_FOLLOW; k++) {
        const a = k * (TAU / MIST_FOLLOW) + safeT * 0.04;
        const r = 20 + k * 7;
        const wx = px + Math.cos(a) * r;
        const wz = pz + Math.sin(a) * r;
        const gy = safeGroundY(wx, wz);
        const wy = Math.max(gy, WATER_Y) + 1.1 + (k % 2) * 0.65;
        _pTmp.set(wx, wy, wz);
        _eTmp.set(0, a * 0.5, 0);
        _qTmp.setFromEuler(_eTmp);
        _sTmp.set(24 + k * 4, 1, 18 + k * 3);
        _mTmp.compose(_pTmp, _qTmp, _sTmp);
        mistMesh.setMatrixAt(baseIdx + k, _mTmp);
      }
      mistMesh.instanceMatrix.needsUpdate = true;
    }

    /* ---- 5. Sync Shared Lighting Uniforms for All 6 Wildlife Species ---- */
    for (let i = 0; i < wildlifeList.length; i++) {
      const u = wildlifeList[i].mat.uniforms;
      u.uTime.value = safeT;
      u.uSunDir.value.copy(_sunVec);
      u.uNight.value = nf;
      u.uOvercast.value = cur.overcast;
    }

    /* ---- 6. Wildlife #1: Fluttering Butterflies (hide cleanly in rain/night/far) ---- */
    const bflyDistSq = px * px + pz * pz;
    const bflyActive = !isIndoors && cur.rain < 0.25 && nf < 0.65 && bflyDistSq < 110 * 110;
    bflySys.im.visible = bflyActive;
    if (bflyActive) {
      let anyVis = false;
      for (let i = 0; i < BFLY_N; i++) {
        const d2 = (bfHomeX[i] - px) * (bfHomeX[i] - px) + (bfHomeZ[i] - pz) * (bfHomeZ[i] - pz);
        if (d2 > 78 * 78) {
          bflySys.im.setMatrixAt(i, _zeroMat);
          continue;
        }
        anyVis = true;
        const ph = safeT * bfFreq[i] + bfPhase[i];
        const bx = bfHomeX[i] + Math.sin(ph) * bfRadX[i] + Math.cos(ph * 1.7) * 0.8;
        const bz = bfHomeZ[i] + Math.sin(ph * 1.45) * bfRadZ[i];
        const vx = Math.cos(ph) * bfRadX[i] * bfFreq[i] - Math.sin(ph * 1.7) * 0.8 * 1.7 * bfFreq[i];
        const vz = Math.cos(ph * 1.45) * bfRadZ[i] * 1.45 * bfFreq[i];
        const gy = safeGroundY(bx, bz);
        const by = Math.max(gy, WATER_Y + 0.4) + 0.68 + Math.sin(ph * 2.6) * 0.42 + Math.cos(ph * 1.1) * 0.22;
        const yaw = Math.atan2(vx, vz);
        const pitch = Math.sin(ph * 2.6) * 0.18;
        const sc = bfScale[i];

        _pTmp.set(bx, by, bz);
        _eTmp.set(pitch, yaw, Math.sin(ph * 1.9) * 0.16);
        _qTmp.setFromEuler(_eTmp);
        _sTmp.set(sc, sc, sc);
        _mTmp.compose(_pTmp, _qTmp, _sTmp);
        bflySys.im.setMatrixAt(i, _mTmp);

        // Occasional graceful brief glide pause between flutter bursts
        bflySys.animArr[i * 4 + 2] = 0.55 + 0.45 * Math.sin(safeT * 1.3 + bfPhase[i]);
      }
      bflySys.im.visible = anyVis;
      if (anyVis) {
        bflySys.im.instanceMatrix.needsUpdate = true;
        bflySys.animAttr.needsUpdate = true;
      }
    }

    /* ---- 7. Wildlife #2: Swimming Koi & Silver River Fish ---- */
    {
      let anyVis = false;
      const cullR2 = 96 * 96;
      for (let i = 0; i < FISH_N; i++) {
        const sc = FISH_SCHOOLS[fiSchool[i]];
        const d2 = (sc.cx - px) * (sc.cx - px) + (sc.cz - pz) * (sc.cz - pz);
        if (isIndoors || d2 > cullR2) {
          fishSys.im.setMatrixAt(i, _zeroMat);
          continue;
        }
        anyVis = true;
        const ph = safeT * fiSpeed[i] + fiPhase[i];
        // Smooth organic figure-8 schooling curve inside verified deep basin
        let fx = sc.cx + Math.sin(ph) * sc.rx + Math.cos(ph * 0.5) * fiOffX[i];
        let fz = sc.cz + Math.sin(ph * 1.5 + 0.6) * sc.rz + Math.sin(ph * 0.5) * fiOffZ[i];
        const vx = Math.cos(ph) * sc.rx * fiSpeed[i];
        const vz = Math.cos(ph * 1.5 + 0.6) * sc.rz * 1.5 * fiSpeed[i];

        // Safety clamp toward deep school center if water shallows near shoreline
        const bedH = safeGroundY(fx, fz);
        if (bedH > WATER_Y - 0.28) {
          fx = lerp(fx, sc.cx, 0.55);
          fz = lerp(fz, sc.cz, 0.55);
        }
        const fy = WATER_Y - fiDepth[i] + Math.sin(safeT * 1.6 + fiPhase[i]) * 0.03;
        const yaw = Math.atan2(vx, vz);
        const s = fiScale[i];

        _pTmp.set(fx, fy, fz);
        _eTmp.set(0, yaw, 0);
        _qTmp.setFromEuler(_eTmp);
        _sTmp.set(s, s, s);
        _mTmp.compose(_pTmp, _qTmp, _sTmp);
        fishSys.im.setMatrixAt(i, _mTmp);
      }
      fishSys.im.visible = anyVis;
      if (anyVis) {
        fishSys.im.instanceMatrix.needsUpdate = true;
      }
    }

    /* ---- 8. Wildlife #3: Soaring Coastal Seagulls (Starlight Port Harbor & Lagoon) ---- */
    const portDistSq = (px - PORT_CITY.x) * (px - PORT_CITY.x) + (pz - (PORT_CITY.z + 24)) * (pz - (PORT_CITY.z + 24));
    const gullsActive = !isIndoors && portDistSq < 250 * 250;
    gullSys.im.visible = gullsActive;
    if (gullsActive) {
      for (let i = 0; i < GULL_N; i++) {
        const ang = safeT * guSpd[i] * guDir[i] + guPh[i];
        const rMod = guRad[i] * (1.0 + 0.16 * Math.sin(ang * 2.0 + i));
        const gx = guCx[i] + Math.cos(ang) * rMod;
        const gz = guCz[i] + Math.sin(ang) * rMod;
        const gy = PORT_CITY.y + guAlt[i] + Math.sin(safeT * 0.55 + guPh[i]) * 2.2;

        // Tangent heading along circle
        const vx = -Math.sin(ang) * guDir[i];
        const vz =  Math.cos(ang) * guDir[i];
        const yaw = Math.atan2(vx, vz);
        const bank = -guDir[i] * (0.26 + 0.10 * cur.wind);
        const s = guScale[i];

        _pTmp.set(gx, gy, gz);
        _eTmp.set(Math.cos(safeT * 0.55 + guPh[i]) * 0.08, yaw, bank);
        _qTmp.setFromEuler(_eTmp);
        _sTmp.set(s, s, s);
        _mTmp.compose(_pTmp, _qTmp, _sTmp);
        gullSys.im.setMatrixAt(i, _mTmp);

        // Realistic coastal gull alternation: short flap bursts -> long soaring glides!
        const cyc = (safeT * 0.28 + guPh[i]) % 1.0;
        gullSys.animArr[i * 4 + 2] = cyc < 0.34 ? 0.92 : 0.06;
      }
      gullSys.im.instanceMatrix.needsUpdate = true;
      gullSys.animAttr.needsUpdate = true;
    }

    /* ---- 9. Wildlife #4: Village Sparrows (hopping paths & flitting between eaves) ---- */
    const vilDistSq = px * px + (pz + 4) * (pz + 4);
    const sparrowsActive = !isIndoors && cur.rain < 0.68 && nf < 0.72 && vilDistSq < 90 * 90;
    sparrowSys.im.visible = sparrowsActive;
    if (sparrowsActive) {
      for (let i = 0; i < SPARROW_N; i++) {
        spTimer[i] += safeDt;

        if (spState[i] === 0) {
          // Ground/perch hopping & pecking
          const distPl = Math.hypot(spPosX[i] - px, spPosZ[i] - pz);
          const startled = distPl < 4.4 && spPosY[i] < safeGroundY(spPosX[i], spPosZ[i]) + 1.2;

          if (spTimer[i] >= spDur[i] || startled) {
            // Take flight to another village perch/path spot
            spState[i] = 1;
            spTimer[i] = 0;
            spFromX[i] = spPosX[i];
            spFromY[i] = spPosY[i];
            spFromZ[i] = spPosZ[i];
            const nextIdx = Math.floor(nextFastRand() * SPARROW_SPOTS.length);
            const sp = SPARROW_SPOTS[nextIdx];
            spToX[i] = sp[0] + (nextFastRand() - 0.5) * 2.8;
            spToZ[i] = sp[1] + (nextFastRand() - 0.5) * 2.8;
            spToY[i] = safeGroundY(spToX[i], spToZ[i]) + sp[2];
            const fDist = Math.hypot(spToX[i] - spFromX[i], spToZ[i] - spFromZ[i]);
            spDur[i] = clamp(fDist / 7.2, 0.85, 2.8);
          } else {
            // Occasional tiny sparrow hop while foraging
            const hopCycle = (safeT * 1.8 + spHopPh[i]) % 2.4;
            const hopArc = hopCycle < 0.35 ? Math.sin((hopCycle / 0.35) * Math.PI) * 0.14 : 0;
            const peck = (hopCycle > 1.0 && hopCycle < 1.35) ? Math.sin(((hopCycle - 1.0) / 0.35) * Math.PI) * 0.38 : 0;
            const sc = sprScale[i];

            _pTmp.set(spPosX[i], spPosY[i] + hopArc, spPosZ[i]);
            _eTmp.set(peck, spYaw[i], 0);
            _qTmp.setFromEuler(_eTmp);
            _sTmp.set(sc, sc, sc);
            _mTmp.compose(_pTmp, _qTmp, _sTmp);
            sparrowSys.im.setMatrixAt(i, _mTmp);
            sparrowSys.animArr[i * 4 + 2] = hopArc > 0.02 ? 0.35 : 0.04;
          }
        }

        if (spState[i] === 1) {
          const u = clamp(spTimer[i] / Math.max(spDur[i], 0.2), 0, 1);
          const arcLift = Math.sin(u * Math.PI) * 2.4;
          spPosX[i] = lerp(spFromX[i], spToX[i], u);
          spPosY[i] = lerp(spFromY[i], spToY[i], u) + arcLift;
          spPosZ[i] = lerp(spFromZ[i], spToZ[i], u);
          spYaw[i] = Math.atan2(spToX[i] - spFromX[i], spToZ[i] - spFromZ[i]);

          const sc = sprScale[i];
          _pTmp.set(spPosX[i], spPosY[i], spPosZ[i]);
          _eTmp.set(-Math.cos(u * Math.PI) * 0.28, spYaw[i], 0);
          _qTmp.setFromEuler(_eTmp);
          _sTmp.set(sc, sc, sc);
          _mTmp.compose(_pTmp, _qTmp, _sTmp);
          sparrowSys.im.setMatrixAt(i, _mTmp);
          sparrowSys.animArr[i * 4 + 2] = 0.96;

          if (u >= 1.0) {
            spState[i] = 0;
            spTimer[i] = 0;
            spDur[i] = 3.8 + nextFastRand() * 5.6;
            spPosX[i] = spToX[i];
            spPosY[i] = spToY[i];
            spPosZ[i] = spToZ[i];
          }
        }
      }
      sparrowSys.im.instanceMatrix.needsUpdate = true;
      sparrowSys.animAttr.needsUpdate = true;
    }

    /* ---- 10. Wildlife #5: Woodland Deer (peaceful grazing + gentle trot away < 8m) ---- */
    {
      let anyVis = false;
      for (let i = 0; i < DEER_N; i++) {
        const dPlayerX = deX[i] - px;
        const dPlayerZ = deZ[i] - pz;
        const dPlayer = Math.hypot(dPlayerX, dPlayerZ);
        if (isIndoors || dPlayer > 135) {
          deerSys.im.setMatrixAt(i, _zeroMat);
          continue;
        }
        anyVis = true;

        // Gently alert & trot a few meters away if player sprints/approaches within 8m
        if (dPlayer < 8.2 && (playerSpd > 2.8 || dPlayer < 5.6) && deFlee[i] <= 0.1) {
          const inv = dPlayer > 0.05 ? (1 / dPlayer) : 1;
          const awayX = dPlayerX * inv;
          const awayZ = dPlayerZ * inv;
          const trotDist = 7.5 + nextFastRand() * 4.5;
          let tx = deX[i] + awayX * trotDist + (nextFastRand() - 0.5) * 3.0;
          let tz = deZ[i] + awayZ * trotDist + (nextFastRand() - 0.5) * 3.0;
          // Keep near home clearing and dry land
          const hd = Math.hypot(tx - deHomeX[i], tz - deHomeZ[i]);
          if (hd > 24) {
            tx = deHomeX[i] + ((tx - deHomeX[i]) / hd) * 20;
            tz = deHomeZ[i] + ((tz - deHomeZ[i]) / hd) * 20;
          }
          if (safeGroundY(tx, tz) > WATER_Y + 0.55) {
            deTargetX[i] = tx;
            deTargetZ[i] = tz;
            deFlee[i] = 2.6;
          }
        }

        if (deFlee[i] > 0) deFlee[i] = Math.max(0, deFlee[i] - safeDt);

        const toTX = deTargetX[i] - deX[i];
        const toTZ = deTargetZ[i] - deZ[i];
        const distT = Math.hypot(toTX, toTZ);
        let moveAmp = 0;
        let tgtGraze = 0.85;

        if (distT > 0.45) {
          const trotting = deFlee[i] > 0;
          const spd = trotting ? 4.8 : 1.15;
          const step = Math.min(distT, spd * safeDt);
          const nx = deX[i] + (toTX / distT) * step;
          const nz = deZ[i] + (toTZ / distT) * step;
          if (safeGroundY(nx, nz) > WATER_Y + 0.45) {
            deX[i] = nx;
            deZ[i] = nz;
          } else {
            deTargetX[i] = deHomeX[i];
            deTargetZ[i] = deHomeZ[i];
          }
          const wantYaw = Math.atan2(toTX, toTZ);
          deYaw[i] = stepAngle(deYaw[i], wantYaw, safeDt * (trotting ? 5.2 : 2.2));
          moveAmp = trotting ? 1.0 : 0.45;
          tgtGraze = 0.0;
          deerSys.animArr[i * 4 + 1] = trotting ? 10.5 : 5.2;
        } else {
          deTimer[i] -= safeDt;
          if (deTimer[i] <= 0) {
            deTimer[i] = 4.5 + nextFastRand() * 6.5;
            const ang = nextFastRand() * TAU;
            const rad = 2.5 + nextFastRand() * 10.5;
            const tx = deHomeX[i] + Math.cos(ang) * rad;
            const tz = deHomeZ[i] + Math.sin(ang) * rad;
            if (safeGroundY(tx, tz) > WATER_Y + 0.65) {
              deTargetX[i] = tx;
              deTargetZ[i] = tz;
            }
          }
          // Alternate gentle grazing bow & alert head-up look
          tgtGraze = (deTimer[i] > 1.8 && dPlayer > 11.0) ? 0.88 : 0.08;
        }

        deGraze[i] = lerp(deGraze[i], tgtGraze, clamp(safeDt * 2.5, 0, 1));
        const gy = safeGroundY(deX[i], deZ[i]);
        const trotBounce = moveAmp > 0.6 ? Math.abs(Math.sin(safeT * 10.5 + deerSys.animArr[i * 4])) * 0.09 : 0;
        const sc = deScale[i];

        _pTmp.set(deX[i], gy + trotBounce, deZ[i]);
        _eTmp.set(0, deYaw[i], 0);
        _qTmp.setFromEuler(_eTmp);
        _sTmp.set(sc, sc, sc);
        _mTmp.compose(_pTmp, _qTmp, _sTmp);
        deerSys.im.setMatrixAt(i, _mTmp);

        deerSys.animArr[i * 4 + 2] = moveAmp;
        deerSys.animArr[i * 4 + 3] = deGraze[i];
      }
      deerSys.im.visible = anyVis;
      if (anyVis) {
        deerSys.im.instanceMatrix.needsUpdate = true;
        deerSys.animAttr.needsUpdate = true;
      }
    }

    /* ---- 11. Wildlife #6: Meadow Rabbits (nibbling & bounding away < 8m) ---- */
    {
      let anyVis = false;
      for (let i = 0; i < RABBIT_N; i++) {
        const dPlayerX = raX[i] - px;
        const dPlayerZ = raZ[i] - pz;
        const dPlayer = Math.hypot(dPlayerX, dPlayerZ);
        if (isIndoors || dPlayer > 98) {
          rabbitSys.im.setMatrixAt(i, _zeroMat);
          continue;
        }
        anyVis = true;

        if (dPlayer < 8.0 && (playerSpd > 2.4 || dPlayer < 5.0) && raFlee[i] <= 0.1) {
          const inv = dPlayer > 0.05 ? (1 / dPlayer) : 1;
          const distB = 5.5 + nextFastRand() * 4.0;
          let tx = raX[i] + (dPlayerX * inv) * distB + (nextFastRand() - 0.5) * 2.5;
          let tz = raZ[i] + (dPlayerZ * inv) * distB + (nextFastRand() - 0.5) * 2.5;
          const hd = Math.hypot(tx - raHomeX[i], tz - raHomeZ[i]);
          if (hd > 18) {
            tx = raHomeX[i] + ((tx - raHomeX[i]) / hd) * 15;
            tz = raHomeZ[i] + ((tz - raHomeZ[i]) / hd) * 15;
          }
          if (safeGroundY(tx, tz) > WATER_Y + 0.45) {
            raTargetX[i] = tx;
            raTargetZ[i] = tz;
            raFlee[i] = 2.0;
          }
        }

        if (raFlee[i] > 0) raFlee[i] = Math.max(0, raFlee[i] - safeDt);

        const toTX = raTargetX[i] - raX[i];
        const toTZ = raTargetZ[i] - raZ[i];
        const distT = Math.hypot(toTX, toTZ);
        let hopLift = 0;
        let moveAmp = 0;
        let nibble = 0.25;

        if (distT > 0.30) {
          const fleeing = raFlee[i] > 0;
          const spd = fleeing ? 5.2 : 1.8;
          const step = Math.min(distT, spd * safeDt);
          const nx = raX[i] + (toTX / distT) * step;
          const nz = raZ[i] + (toTZ / distT) * step;
          if (safeGroundY(nx, nz) > WATER_Y + 0.4) {
            raX[i] = nx;
            raZ[i] = nz;
          } else {
            raTargetX[i] = raHomeX[i];
            raTargetZ[i] = raHomeZ[i];
          }
          raYaw[i] = stepAngle(raYaw[i], Math.atan2(toTX, toTZ), safeDt * 7.5);
          raHop[i] += safeDt * (fleeing ? 12.5 : 7.5);
          hopLift = Math.abs(Math.sin(raHop[i])) * (fleeing ? 0.32 : 0.16);
          moveAmp = fleeing ? 1.0 : 0.6;
          nibble = 0.0;
        } else {
          raTimer[i] -= safeDt;
          if (raTimer[i] <= 0) {
            raTimer[i] = 2.2 + nextFastRand() * 4.5;
            const ang = nextFastRand() * TAU;
            const rad = 1.6 + nextFastRand() * 6.5;
            const tx = raHomeX[i] + Math.cos(ang) * rad;
            const tz = raHomeZ[i] + Math.sin(ang) * rad;
            if (safeGroundY(tx, tz) > WATER_Y + 0.5) {
              raTargetX[i] = tx;
              raTargetZ[i] = tz;
            }
          }
          nibble = dPlayer > 9.5 ? 0.32 : 0.0;
        }

        const gy = safeGroundY(raX[i], raZ[i]);
        const sc = raScale[i];
        _pTmp.set(raX[i], gy + hopLift, raZ[i]);
        _eTmp.set(-hopLift * 0.9, raYaw[i], 0);
        _qTmp.setFromEuler(_eTmp);
        _sTmp.set(sc, sc, sc);
        _mTmp.compose(_pTmp, _qTmp, _sTmp);
        rabbitSys.im.setMatrixAt(i, _mTmp);

        rabbitSys.animArr[i * 4 + 2] = moveAmp;
        rabbitSys.animArr[i * 4 + 3] = nibble;
      }
      rabbitSys.im.visible = anyVis;
      if (anyVis) {
        rabbitSys.im.instanceMatrix.needsUpdate = true;
        rabbitSys.animAttr.needsUpdate = true;
      }
    }
  }

  function getStats() {
    let visibleMeshes = 0;
    let wildlifeVisible = 0;
    let weatherVisible = 0;
    root.traverse((o) => {
      if ((o.isInstancedMesh || o.isMesh) && o.visible) {
        visibleMeshes++;
        if (o.name && o.name.startsWith('wildlife_')) wildlifeVisible++;
        else weatherVisible++;
      }
    });
    return {
      drawCalls: visibleMeshes,
      visibleMeshes,
      weatherDC: weatherVisible,
      wildlifeDC: wildlifeVisible,
      wildlifeCounts: {
        butterflies: BFLY_N,
        koiFish: FISH_N,
        seagulls: GULL_N,
        sparrows: SPARROW_N,
        deer: DEER_N,
        rabbits: RABBIT_N,
      },
      weather: { ...publicState },
    };
  }

  let disposed = false;
  function dispose() {
    if (disposed) return;
    disposed = true;
    if (root.parent) root.parent.remove(root);
    for (let i = 0; i < disposableGeos.length; i++) {
      if (disposableGeos[i] && disposableGeos[i].dispose) disposableGeos[i].dispose();
    }
    for (let i = 0; i < disposableMats.length; i++) {
      if (disposableMats[i] && disposableMats[i].dispose) disposableMats[i].dispose();
    }
    disposableGeos.length = 0;
    disposableMats.length = 0;
  }

  // Initialize frame-0 transforms so bounding spheres and matrices are immediately valid
  update(0.016, 0, { x: 0, y: safeGroundY(0, 0), z: 0 }, { x: 0, y: 4, z: 8 }, { x: 0.4, y: 0.8, z: 0.3 }, 0, false);

  return {
    root,
    setWeather,
    getState,
    getStats,
    update,
    dispose,
  };
}
