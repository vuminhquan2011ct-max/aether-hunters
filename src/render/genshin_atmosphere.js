/* ===== GENSHIN IMPACT / MAKOTO SHINKAI OPEN-WORLD ATMOSPHERE ENGINE =====
 * Dreamy volumetric sun god-rays, painterly sweeping wind ribbons, and sunlit
 * floating aether/dandelion motes transitioning into luminescent twilight/night fireflies.
 *
 * Locked Export Contract:
 *   export function createGenshinAtmosphere(ctx)
 *   ctx = { THREE, scene, S }
 *   returns {
 *     update(dt, t, playerPos, camera, sunDir, night, isIndoor),
 *     getStats(), // { visibleMeshes, drawCalls, godRayAlpha, ribbonCount, moteCount }
 *     dispose()
 *   }
 *
 * Engineering Guarantees:
 *   - Peak <= 3 draw calls outdoors (strictly <= 4), 0 draw calls when indoors.
 *   - ZERO per-frame GC allocations inside update().
 *   - 100% Windows ANGLE/D3D11 WebGL2 safe: zero raw power calls, sub-bloom RGB/alpha, 0 NaN.
 *   - Clean dispose() removing all scene children & freeing all geometries/materials.
 */

const GODRAY_MAX = 8;
const RIBBON_MAX = 10;
const MOTE_MAX = 96;
const TAU = Math.PI * 2;
const GODRAY_WRAP = 72;
const GODRAY_HALF = GODRAY_WRAP * 0.5;

const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const lerp = (a, b, t) => a + (b - a) * t;
const smoothstep = (e0, e1, x) => {
  if (e0 === e1) return x < e0 ? 0 : 1;
  const t = clamp((x - e0) / (e1 - e0), 0, 1);
  return t * t * (3 - 2 * t);
};
const safeNum = (v, fb = 0) => (Number.isFinite(v) ? v : fb);

function wrapCentered(val, center, size, half) {
  let d = val - center;
  d = ((d + half) % size + size) % size - half;
  return center + d;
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
  if (p <= 0) return 0;
  if (p === 1) return 1;
  if (p === 2) return 2;
  if (p === 4) return 4;
  return 3; // preset 3 (High) or 5 (Custom)
}

/* ============================================================================
 * 1. GEOMETRY BUILDERS (ONE-TIME INIT, ZERO RUNTIME ALLOCATION)
 * ============================================================================ */

// Crossed double-quad tapered light-shaft geometry (2 fins at 90 deg, 6 height segments)
function createGodRayGeometry(THREE) {
  const segY = 6;
  const fins = 2;
  const vertsPerFin = (segY + 1) * 2;
  const positions = new Float32Array(fins * vertsPerFin * 3);
  const normals = new Float32Array(fins * vertsPerFin * 3);
  const uvs = new Float32Array(fins * vertsPerFin * 2);
  const indices = [];

  let vi = 0;
  for (let f = 0; f < fins; f++) {
    const ang = f * (Math.PI * 0.5);
    const ca = Math.cos(ang);
    const sa = Math.sin(ang);
    // Plane normal perpendicular to the fin width vector (ca, 0, sa)
    const nx = -sa;
    const nz = ca;
    const baseVert = vi;

    for (let iy = 0; iy <= segY; iy++) {
      const v = iy / segY; // 0 = bottom near ground, 1 = top toward sky
      const y = v - 0.5;
      // Gently flare wider toward the meadow ground like real crepuscular rays
      const halfW = lerp(0.68, 0.34, v);
      for (let ix = 0; ix < 2; ix++) {
        const u = ix;
        const side = ix === 0 ? -halfW : halfW;
        positions[vi * 3] = ca * side;
        positions[vi * 3 + 1] = y;
        positions[vi * 3 + 2] = sa * side;
        normals[vi * 3] = nx;
        normals[vi * 3 + 1] = 0;
        normals[vi * 3 + 2] = nz;
        uvs[vi * 2] = u;
        uvs[vi * 2 + 1] = v;
        vi++;
      }
    }

    for (let iy = 0; iy < segY; iy++) {
      const r0 = baseVert + iy * 2;
      const r1 = r0 + 2;
      indices.push(r0, r0 + 1, r1, r0 + 1, r1 + 1, r1);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geo.setAttribute('normal', new THREE.BufferAttribute(normals, 3));
  geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  return geo;
}

// Graceful curved anime wind ribbon strip along local +Z with slight helical twist
function createWindRibbonGeometry(THREE) {
  const segs = 28;
  const vertCount = (segs + 1) * 2;
  const positions = new Float32Array(vertCount * 3);
  const uvs = new Float32Array(vertCount * 2);
  const indices = [];

  for (let i = 0; i <= segs; i++) {
    const u = i / segs; // 0 = tail, 1 = leading head
    const z = (u - 0.5) * 1.0;
    // Tapered width: fine wispy tail -> graceful body -> pointed anime tip
    const taper = Math.sin(u * Math.PI);
    const widthProfile = (0.28 + 0.72 * taper) * smoothstep(0.0, 0.08, u) * smoothstep(1.0, 0.88, u);
    const halfW = 0.5 * widthProfile;
    // Subtle helical bank so ribbon stays legible from any view angle
    const bank = (u - 0.5) * 0.92 + Math.sin(u * Math.PI * 2.0) * 0.28;
    const cb = Math.cos(bank);
    const sb = Math.sin(bank);

    for (let s = 0; s < 2; s++) {
      const idx = i * 2 + s;
      const side = s === 0 ? -halfW : halfW;
      positions[idx * 3] = side * cb;
      positions[idx * 3 + 1] = side * sb;
      positions[idx * 3 + 2] = z;
      uvs[idx * 2] = u;
      uvs[idx * 2 + 1] = s;
    }
  }

  for (let i = 0; i < segs; i++) {
    const a = i * 2;
    const b = a + 1;
    const c = a + 2;
    const d = a + 3;
    indices.push(a, b, c, b, d, c);
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  return geo;
}

// Camera-facing billboard quad for sunlit pollen/dandelion motes & fireflies
function createMoteQuadGeometry(THREE) {
  const positions = new Float32Array([
    -0.5, -0.5, 0,
     0.5, -0.5, 0,
    -0.5,  0.5, 0,
     0.5,  0.5, 0
  ]);
  const uvs = new Float32Array([
    0, 0,
    1, 0,
    0, 1,
    1, 1
  ]);
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  geo.setIndex([0, 1, 2, 1, 3, 2]);
  return geo;
}

/* ============================================================================
 * 2. ANGLE/D3D11-SAFE ANIME ATMOSPHERE GLSL SHADERS (ZERO RAW POWER CALLS)
 * ============================================================================ */

const GODRAY_VERT = `
attribute vec4 aRaySeed; // x=phase, y=speed, z=alphaMul, w=wispFreq

uniform float uTime;

varying vec2 vUv;
varying vec3 vWorldPos;
varying vec3 vWorldNormal;
varying vec4 vSeed;

void main() {
  vUv = uv;
  vSeed = aRaySeed;

  // Gentle breeze sway along beam length
  vec3 pos = position;
  float sway = sin(uTime * (0.28 + aRaySeed.y * 0.22) + aRaySeed.x + uv.y * 2.4) * 0.045 * (1.0 - uv.y);
  pos.x += sway;

  vec4 instPos = instanceMatrix * vec4(pos, 1.0);
  vec4 worldPos = modelMatrix * instPos;
  vWorldPos = worldPos.xyz;

  mat3 instRot = mat3(instanceMatrix);
  vec3 wn = mat3(modelMatrix) * (instRot * normal);
  float nLen = max(length(wn), 1e-4);
  vWorldNormal = wn / nLen;

  gl_Position = projectionMatrix * viewMatrix * worldPos;
}
`;

const GODRAY_FRAG = `
uniform float uTime;
uniform float uAlpha;
uniform float uGolden;
uniform vec3 uPlayerPos;
uniform vec3 uColTop;
uniform vec3 uColBot;

varying vec2 vUv;
varying vec3 vWorldPos;
varying vec3 vWorldNormal;
varying vec4 vSeed;

void main() {
  // Soft vertical gradient: dissolves smoothly into sky above and meadow air below
  float vFade = smoothstep(0.0, 0.30, vUv.y) * smoothstep(1.0, 0.36, vUv.y);

  // Soft horizontal shaft profile (zero sharp quad edges)
  float hSin = sin(clamp(vUv.x, 0.0, 1.0) * 3.14159265);
  float hFade = hSin * hSin;

  // Grazing-angle fade prevents knife-edge plane artifacts as camera orbits
  vec3 toCam = cameraPosition - vWorldPos;
  float camDist = max(length(toCam), 1e-4);
  vec3 viewDir = toCam / camDist;
  float nLen = max(length(vWorldNormal), 1e-4);
  float grazing = smoothstep(0.10, 0.68, abs(dot(vWorldNormal / nLen, viewDir)));

  // Soft near-camera fade & outer radial fade around player
  float nearFade = smoothstep(4.8, 14.0, camDist);
  float radialDist = length(vWorldPos.xz - uPlayerPos.xz);
  float outerFade = 1.0 - smoothstep(23.0, 36.0, radialDist);

  // Crepuscular shaft striations + subtle shimmering sunlit dust wisps
  float w1 = sin(vUv.x * (9.5 + vSeed.w * 4.0) + vSeed.x + uTime * 0.22) * 0.5 + 0.5;
  float w2 = sin(vUv.x * 19.0 - vUv.y * 4.5 + uTime * 0.42 + vSeed.x * 1.7) * 0.5 + 0.5;
  float dust = sin(vUv.y * 14.0 - uTime * (0.55 + vSeed.y * 0.35) + vUv.x * 5.0 + vSeed.x * 3.1) * 0.5 + 0.5;
  float shimmer = 0.68 + 0.22 * w1 + 0.14 * w2 * dust;
  float breath = 0.84 + 0.16 * sin(uTime * (0.45 + vSeed.y * 0.3) + vSeed.x);

  float alpha = uAlpha * vSeed.z * vFade * hFade * grazing * nearFade * outerFade * shimmer * breath;
  // Strictly cap sub-bloom dreamy translucency (<= 0.16) so it never turns milky
  alpha = clamp(alpha, 0.0, 0.16);
  if (alpha < 0.001) discard;

  vec3 col = mix(uColBot, uColTop, smoothstep(0.08, 0.88, vUv.y));
  col += vec3(0.08, 0.05, 0.01) * uGolden * w1;
  col = min(col, vec3(0.92));

  gl_FragColor = vec4(col, alpha);
}
`;

const RIBBON_VERT = `
attribute vec4 aRibbonState; // x=progress(0..1), y=curlAmt, z=seed, w=alphaMul
attribute vec2 aRibbonDims;  // x=width(m), y=length(m)

uniform float uTime;

varying vec2 vUv;
varying vec4 vState;
varying vec3 vWorldPos;

void main() {
  vUv = uv;
  vState = aRibbonState;

  float u = uv.x; // 0 = tail, 1 = head
  float prog = aRibbonState.x;
  float curl = aRibbonState.y;
  float seed = aRibbonState.z;

  // Convert unit strip into true world-meter dimensions before curving
  vec3 pos = vec3(
    position.x * aRibbonDims.x,
    position.y * aRibbonDims.x,
    position.z * aRibbonDims.y
  );

  // Sweeping painterly Genshin S-curve meander + airy vertical wave in world meters
  float phase = u * 6.2831853 + seed * 12.0 - uTime * 1.85;
  float meanderX = sin(u * 4.6 + seed * 6.28318 + prog * 2.3) * 1.15;
  float meanderY = sin(u * 3.1 + seed * 4.5 + uTime * 0.90) * 0.52;

  // Graceful anime breeze-spiral curl along the sweeping tip
  float curlZone = smoothstep(0.58, 1.0, u) * curl;
  float curlAng = curlZone * 4.2;
  float curlSign = sin(seed * 23.1) >= 0.0 ? 1.0 : -1.0;
  pos.x += meanderX + (1.0 - cos(curlAng)) * 0.68 * curlSign;
  pos.y += meanderY + sin(curlAng) * 0.62 + sin(phase) * 0.06;

  vec4 worldPos = modelMatrix * (instanceMatrix * vec4(pos, 1.0));
  vWorldPos = worldPos.xyz;
  gl_Position = projectionMatrix * viewMatrix * worldPos;
}
`;

const RIBBON_FRAG = `
uniform float uTime;
uniform float uNight;
uniform float uGolden;
uniform vec3 uPlayerPos;
uniform vec3 uCoreCol;
uniform vec3 uTrailCol;

varying vec2 vUv;
varying vec4 vState;
varying vec3 vWorldPos;

void main() {
  float u = vUv.x;
  float v = vUv.y;
  float prog = vState.x;
  float seed = vState.z;

  // Flowing streak pulse slides gracefully from tail (0) to head (1) over lifecycle
  float headPos = mix(-0.12, 1.28, prog);
  float tailPos = headPos - 0.68;
  float streak = smoothstep(tailPos, tailPos + 0.24, u) * (1.0 - smoothstep(headPos - 0.12, headPos + 0.04, u));

  // Lifecycle fade-in & fade-out (invisible at spawn/despawn -> zero popping)
  float lifeFade = smoothstep(0.0, 0.16, prog) * (1.0 - smoothstep(0.76, 1.0, prog));

  // Cross-section: crisp painterly inner filament + airy breeze aura
  float distCenter = abs(v - 0.5) * 2.0;
  float coreLine = 1.0 - smoothstep(0.0, 0.36, distCenter);
  float softAura = 1.0 - smoothstep(0.08, 1.0, distCenter);
  float crossMask = coreLine * 0.72 + softAura * 0.42;

  // Soft shimmer along the ribbon stream
  float ripple = 0.82 + 0.18 * sin(u * 14.0 - uTime * 3.4 + seed * 9.0);

  // Near-camera & outer radial fades
  float camDist = length(cameraPosition - vWorldPos);
  float nearFade = smoothstep(2.6, 7.2, camDist);
  float outerFade = 1.0 - smoothstep(26.0, 42.0, length(vWorldPos.xz - uPlayerPos.xz));

  float nightScale = mix(1.0, 0.56, uNight);
  float alpha = streak * lifeFade * crossMask * ripple * nearFade * outerFade * vState.w * nightScale * 0.38;
  alpha = clamp(alpha, 0.0, 0.38);
  if (alpha < 0.002) discard;

  vec3 col = mix(uTrailCol, uCoreCol, coreLine * 0.82 + smoothstep(0.45, 0.95, u) * 0.18);
  col += vec3(0.06, 0.03, -0.02) * uGolden * (1.0 - uNight);
  col = min(col, vec3(0.95));

  gl_FragColor = vec4(col, alpha);
}
`;

const MOTE_VERT = `
attribute vec3 aBasePos;  // deterministic base position inside wrap box
attribute vec4 aMoteSeed; // x=size, y=speed, z=phase, w=variant(0..1)

uniform float uTime;
uniform float uNight;
uniform vec3 uPlayerPos;
uniform vec3 uBoxSize;
uniform vec3 uBoxHalf;

varying vec2 vUv;
varying vec4 vSeed;
varying float vFade;
varying float vPulse;

void main() {
  vUv = uv;
  vSeed = aMoteSeed;

  float speed = 0.35 + aMoteSeed.y * 0.55;
  float phase = aMoteSeed.z * 6.2831853;

  // Seamless world-space wrapping around playerPos (0 CPU particle updates, 0 edge popping)
  vec3 drift = vec3(
    uTime * (0.42 + aMoteSeed.y * 0.48),
    uTime * (0.08 + aMoteSeed.w * 0.16),
    uTime * (0.24 + aMoteSeed.x * 0.32)
  );
  vec3 anchor = uPlayerPos + vec3(0.0, 4.0, 0.0);
  vec3 rel = mod(aBasePos + drift - anchor + uBoxHalf, uBoxSize) - uBoxHalf;

  // Organic breeze bobbing (day dandelion/pollen) + gentle figure-8 hover (night fireflies)
  float bobFreq = 0.75 + aMoteSeed.y * 0.95;
  float hoverAmp = mix(0.48, 0.85, uNight);
  vec3 flutter = vec3(
    sin(uTime * bobFreq + phase) * hoverAmp,
    sin(uTime * (bobFreq * 1.35) + phase * 1.7) * (0.45 + 0.35 * uNight),
    cos(uTime * (bobFreq * 0.85) + phase * 0.9) * hoverAmp
  );
  vec3 worldCenter = anchor + rel + flutter;

  // Radial, vertical, and near-camera soft fades
  float radialFade = 1.0 - smoothstep(uBoxHalf.x * 0.58, uBoxHalf.x * 0.95, length(rel.xz));
  float vertFade = smoothstep(-uBoxHalf.y, -uBoxHalf.y + 2.2, rel.y)
                 * (1.0 - smoothstep(uBoxHalf.y - 2.4, uBoxHalf.y, rel.y));
  float camDist = length(worldCenter - cameraPosition);
  float nearFade = smoothstep(1.3, 4.0, camDist);
  vFade = radialFade * vertFade * nearFade;

  // Daytime sunlit shimmer -> twilight/night bioluminescent firefly breathing
  float dayTwinkle = 0.62 + 0.38 * sin(uTime * (1.8 + aMoteSeed.y * 2.4) + phase);
  float fireflyWave = sin(uTime * (1.1 + aMoteSeed.y * 1.9) + phase * 2.1);
  float nightPulse = 0.22 + 0.78 * smoothstep(-0.25, 0.85, fireflyWave);
  vPulse = mix(dayTwinkle, nightPulse, uNight);

  // Camera-facing billboard quad scaled cleanly in world meters
  vec3 camRight = vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]);
  vec3 camUp = vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1]);
  float baseSize = mix(0.11, 0.26, aMoteSeed.x) * mix(1.0, 1.32, uNight) * (0.78 + 0.28 * vPulse);
  vec3 worldPos = worldCenter + (camRight * position.x + camUp * position.y) * baseSize;

  gl_Position = projectionMatrix * viewMatrix * vec4(worldPos, 1.0);
}
`;

const MOTE_FRAG = `
uniform float uNight;
uniform float uGolden;

varying vec2 vUv;
varying vec4 vSeed;
varying float vFade;
varying float vPulse;

void main() {
  vec2 p = vUv * 2.0 - 1.0;
  float r2 = dot(p, p);
  if (r2 > 1.0) discard;

  // Soft glowing core + dreamy circular halo (pure exponential, zero power ops)
  float core = exp(-r2 * 10.5);
  float halo = exp(-r2 * 3.1) * 0.58;

  // Subtle 4-ray dandelion fluff / star-mote sparkle on ~30% of particles
  float isDandelion = step(0.70, vSeed.w);
  float crossRay = exp(-abs(p.x) * 8.0) * exp(-abs(p.y) * 2.6)
                 + exp(-abs(p.y) * 8.0) * exp(-abs(p.x) * 2.6);
  float shape = core + halo + crossRay * 0.22 * isDandelion * (1.0 - uNight * 0.55);

  // Daytime: warm golden pollen & ivory-mint dandelion fluff
  vec3 pollenCol = mix(vec3(0.96, 0.84, 0.44), vec3(0.98, 0.94, 0.72), core);
  vec3 dandelionCol = mix(vec3(0.84, 0.96, 0.88), vec3(0.98, 0.99, 0.95), core);
  vec3 dayCol = mix(pollenCol, dandelionCol, isDandelion);
  dayCol += vec3(0.06, 0.01, -0.04) * uGolden;

  // Twilight & Night: luminescent turquoise-violet fireflies
  float ffMix = smoothstep(0.18, 0.82, vSeed.w);
  vec3 fireflyTurq = mix(vec3(0.24, 0.88, 0.92), vec3(0.78, 0.98, 0.98), core);
  vec3 fireflyViolet = mix(vec3(0.64, 0.44, 0.96), vec3(0.90, 0.82, 0.98), core);
  vec3 nightCol = mix(fireflyTurq, fireflyViolet, ffMix);

  vec3 col = mix(dayCol, nightCol, smoothstep(0.15, 0.78, uNight));
  col = min(col, vec3(0.95));

  float intensity = mix(0.52, 0.74, uNight);
  float alpha = clamp(shape * vFade * vPulse * intensity, 0.0, 0.84);
  if (alpha < 0.002) discard;

  gl_FragColor = vec4(col, alpha);
}
`;

/* ============================================================================
 * 3. PUBLIC FACTORY: createGenshinAtmosphere(ctx)
 * ============================================================================ */

export function createGenshinAtmosphere(ctx = {}) {
  const { THREE, scene, S } = ctx;
  if (!THREE || !scene) {
    throw new Error('createGenshinAtmosphere requires { THREE, scene }');
  }

  const rng = makeRng(20260521);
  const group = new THREE.Group();
  group.name = 'genshin_atmosphere';
  scene.add(group);

  // Pre-allocated scratch math objects (ZERO per-frame GC allocations!)
  const _UP = new THREE.Vector3(0, 1, 0);
  const _playerPos = new THREE.Vector3();
  const _camPos = new THREE.Vector3();
  const _sunDir = new THREE.Vector3(0.45, 0.75, 0.35).normalize();
  const _beamDir = new THREE.Vector3(0.45, 0.75, 0.35).normalize();
  const _vPos = new THREE.Vector3();
  const _vScale = new THREE.Vector3();
  const _qBeam = new THREE.Quaternion();
  const _qSpin = new THREE.Quaternion();
  const _qRot = new THREE.Quaternion();
  const _m4 = new THREE.Matrix4();
  const _cDayTop = new THREE.Color(0xfff5d4);
  const _cDayBot = new THREE.Color(0xdcf4ff);
  const _cGoldTop = new THREE.Color(0xffe09e);
  const _cGoldBot = new THREE.Color(0xffb484);
  const _cRibDayCore = new THREE.Color(0xf4feff);
  const _cRibDayTrail = new THREE.Color(0x9ceeff);
  const _cRibNightCore = new THREE.Color(0xbce8ff);
  const _cRibNightTrail = new THREE.Color(0x6d96e8);

  // --- A. Volumetric Sun God-Rays (1 InstancedMesh, 8 shafts) ---
  const godRayGeo = createGodRayGeometry(THREE);
  const raySeeds = new Float32Array(GODRAY_MAX * 4);
  const rayLayout = [];
  for (let i = 0; i < GODRAY_MAX; i++) {
    // Golden-angle spiral placement for balanced panoramic framing around the player
    const angle = i * 2.3999632 + rng() * 0.45;
    const radius = 11.5 + (i / GODRAY_MAX) * 21.0 + (rng() - 0.5) * 4.5;
    rayLayout.push({
      baseX: Math.cos(angle) * radius,
      baseZ: Math.sin(angle) * radius,
      yOff: 10.0 + rng() * 5.0,
      width: 3.6 + rng() * 2.8,
      height: 28.0 + rng() * 11.0,
      spin: rng() * TAU
    });
    raySeeds[i * 4] = rng() * TAU;
    raySeeds[i * 4 + 1] = 0.5 + rng() * 0.9;
    raySeeds[i * 4 + 2] = 0.76 + rng() * 0.24;
    raySeeds[i * 4 + 3] = rng();
  }
  godRayGeo.setAttribute('aRaySeed', new THREE.InstancedBufferAttribute(raySeeds, 4));

  const godRayMat = new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uAlpha: { value: 0.12 },
      uGolden: { value: 0 },
      uPlayerPos: { value: new THREE.Vector3() },
      uColTop: { value: new THREE.Color(0xfff5d4) },
      uColBot: { value: new THREE.Color(0xdcf4ff) }
    },
    vertexShader: GODRAY_VERT,
    fragmentShader: GODRAY_FRAG,
    transparent: true,
    depthWrite: false,
    depthTest: true,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide
  });

  const godRayMesh = new THREE.InstancedMesh(godRayGeo, godRayMat, GODRAY_MAX);
  godRayMesh.name = 'genshin_god_rays';
  godRayMesh.frustumCulled = false;
  godRayMesh.renderOrder = 4;
  group.add(godRayMesh);

  // --- B. Painterly Sweeping Genshin Wind Ribbons (1 InstancedMesh, 10 ribbons) ---
  const ribbonGeo = createWindRibbonGeometry(THREE);
  const ribbonStateArr = new Float32Array(RIBBON_MAX * 4);
  const ribbonStateAttr = new THREE.InstancedBufferAttribute(ribbonStateArr, 4);
  ribbonStateAttr.setUsage(THREE.DynamicDrawUsage);
  ribbonGeo.setAttribute('aRibbonState', ribbonStateAttr);

  const ribbonDimsArr = new Float32Array(RIBBON_MAX * 2);
  const ribbonDimsAttr = new THREE.InstancedBufferAttribute(ribbonDimsArr, 2);
  ribbonDimsAttr.setUsage(THREE.DynamicDrawUsage);
  ribbonGeo.setAttribute('aRibbonDims', ribbonDimsAttr);

  const ribbonMat = new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uNight: { value: 0 },
      uGolden: { value: 0 },
      uPlayerPos: { value: new THREE.Vector3() },
      uCoreCol: { value: new THREE.Color(0xf4feff) },
      uTrailCol: { value: new THREE.Color(0x9ceeff) }
    },
    vertexShader: RIBBON_VERT,
    fragmentShader: RIBBON_FRAG,
    transparent: true,
    depthWrite: false,
    depthTest: true,
    blending: THREE.NormalBlending,
    side: THREE.DoubleSide
  });

  const ribbonMesh = new THREE.InstancedMesh(ribbonGeo, ribbonMat, RIBBON_MAX);
  ribbonMesh.name = 'genshin_wind_ribbons';
  ribbonMesh.frustumCulled = false;
  ribbonMesh.renderOrder = 5;
  group.add(ribbonMesh);

  // Pre-allocated state objects for the 10 ribbons (zero per-frame allocations)
  const ribbons = [];
  const spawnRibbon = (rb, anchor, initialPhase) => {
    const a = rng() * TAU;
    const dist = 7.0 + rng() * 25.0;
    rb.x = anchor.x + Math.cos(a) * dist;
    rb.y = anchor.y + 1.6 + rng() * 8.2;
    rb.z = anchor.z + Math.sin(a) * dist;
    // Gentle prevailing breeze with natural variation
    rb.yaw = 0.55 + (rng() - 0.5) * 0.72;
    rb.pitch = (rng() - 0.45) * 0.16;
    rb.roll = (rng() - 0.5) * 0.55;
    rb.length = 9.5 + rng() * 7.0;
    rb.width = 0.18 + rng() * 0.14;
    rb.speed = 3.2 + rng() * 2.8;
    rb.dur = 4.6 + rng() * 3.4;
    rb.age = initialPhase != null ? initialPhase * rb.dur : 0;
    rb.curl = 0.45 + rng() * 0.75;
    rb.alphaMul = 0.72 + rng() * 0.28;
    rb.seed = rng();
  };

  for (let i = 0; i < RIBBON_MAX; i++) {
    const rb = {
      x: 0, y: 2, z: 0,
      yaw: 0.5, pitch: 0, roll: 0,
      length: 12, width: 0.24, speed: 4,
      dur: 6, age: 0, curl: 0.7, alphaMul: 0.85, seed: rng()
    };
    spawnRibbon(rb, _playerPos, i / RIBBON_MAX);
    ribbons.push(rb);
  }

  // --- C. Sunlit Floating Aether & Dandelion Motes (1 InstancedMesh, 96 particles) ---
  const moteGeo = createMoteQuadGeometry(THREE);
  const moteBasePos = new Float32Array(MOTE_MAX * 3);
  const moteSeeds = new Float32Array(MOTE_MAX * 4);
  const boxW = 44.0;
  const boxH = 14.0;
  for (let i = 0; i < MOTE_MAX; i++) {
    moteBasePos[i * 3] = (rng() - 0.5) * boxW;
    moteBasePos[i * 3 + 1] = (rng() - 0.5) * boxH;
    moteBasePos[i * 3 + 2] = (rng() - 0.5) * boxW;
    moteSeeds[i * 4] = rng();       // size
    moteSeeds[i * 4 + 1] = rng();   // speed
    moteSeeds[i * 4 + 2] = rng();   // phase
    moteSeeds[i * 4 + 3] = rng();   // variant (pollen vs dandelion / turq vs violet firefly)
  }
  moteGeo.setAttribute('aBasePos', new THREE.InstancedBufferAttribute(moteBasePos, 3));
  moteGeo.setAttribute('aMoteSeed', new THREE.InstancedBufferAttribute(moteSeeds, 4));

  const moteMat = new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uNight: { value: 0 },
      uGolden: { value: 0 },
      uPlayerPos: { value: new THREE.Vector3() },
      uBoxSize: { value: new THREE.Vector3(boxW, boxH, boxW) },
      uBoxHalf: { value: new THREE.Vector3(boxW * 0.5, boxH * 0.5, boxW * 0.5) }
    },
    vertexShader: MOTE_VERT,
    fragmentShader: MOTE_FRAG,
    transparent: true,
    depthWrite: false,
    depthTest: true,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide
  });

  const moteMesh = new THREE.InstancedMesh(moteGeo, moteMat, MOTE_MAX);
  moteMesh.name = 'genshin_aether_motes';
  moteMesh.frustumCulled = false;
  moteMesh.renderOrder = 6;
  _m4.identity();
  for (let i = 0; i < MOTE_MAX; i++) {
    moteMesh.setMatrixAt(i, _m4);
  }
  moteMesh.instanceMatrix.needsUpdate = true;
  group.add(moteMesh);

  // Initialize god-ray and ribbon matrices cleanly so frame 0 has zero uninitialized matrices
  const _euler = new THREE.Euler(0, 0, 0, 'YXZ');
  for (let i = 0; i < GODRAY_MAX; i++) {
    const r = rayLayout[i];
    _vPos.set(r.baseX, r.yOff, r.baseZ);
    _vScale.set(r.width, r.height, r.width);
    _qRot.identity();
    _m4.compose(_vPos, _qRot, _vScale);
    godRayMesh.setMatrixAt(i, _m4);
  }
  godRayMesh.instanceMatrix.needsUpdate = true;

  for (let i = 0; i < RIBBON_MAX; i++) {
    const rb = ribbons[i];
    _vPos.set(rb.x, rb.y, rb.z);
    _euler.set(rb.pitch, rb.yaw, rb.roll);
    _qRot.setFromEuler(_euler);
    _vScale.set(1, 1, 1);
    _m4.compose(_vPos, _qRot, _vScale);
    ribbonMesh.setMatrixAt(i, _m4);
    ribbonDimsArr[i * 2] = rb.width;
    ribbonDimsArr[i * 2 + 1] = rb.length;
  }
  ribbonMesh.instanceMatrix.needsUpdate = true;
  ribbonDimsAttr.needsUpdate = true;

  // Quality count tables indexed by tier 0..4
  const RAY_COUNTS = [4, 5, 6, 8, 8];
  const RIBBON_COUNTS = [4, 6, 8, 10, 10];
  const MOTE_COUNTS = [40, 56, 76, 96, 96];

  let disposed = false;
  let internalT = 0;
  let initializedPos = false;
  let statVisibleMeshes = 3;
  let statDrawCalls = 3;
  let statGodRayAlpha = 0.12;
  let statRibbonCount = RIBBON_MAX;
  let statMoteCount = MOTE_MAX;

  function update(dt, t, playerPos, camera, sunDir, night, isIndoor) {
    if (disposed) return;

    const safeDt = clamp(safeNum(dt, 0.016), 0, 0.1);
    internalT += safeDt;
    const safeT = Number.isFinite(t) ? t : internalT;
    const safeNight = clamp(safeNum(night, 0), 0, 1);
    const indoor = Boolean(isIndoor);

    // Immediate 0-draw-call shutdown indoors
    if (indoor) {
      group.visible = false;
      godRayMesh.visible = false;
      ribbonMesh.visible = false;
      moteMesh.visible = false;
      statVisibleMeshes = 0;
      statDrawCalls = 0;
      statGodRayAlpha = 0;
      statRibbonCount = 0;
      statMoteCount = 0;
      return;
    }

    group.visible = true;

    // Safely ingest playerPos
    if (playerPos) {
      _playerPos.set(
        safeNum(playerPos.x, 0),
        safeNum(playerPos.y, 0),
        safeNum(playerPos.z, 0)
      );
    }

    // Recenter initial ribbon spawn around first valid playerPos
    if (!initializedPos && playerPos) {
      initializedPos = true;
      for (let i = 0; i < RIBBON_MAX; i++) {
        spawnRibbon(ribbons[i], _playerPos, i / RIBBON_MAX);
      }
    }

    // Safely ingest camera position (for future alignment / guard)
    if (camera && camera.position) {
      _camPos.set(
        safeNum(camera.position.x, _playerPos.x),
        safeNum(camera.position.y, _playerPos.y + 3),
        safeNum(camera.position.z, _playerPos.z + 6)
      );
    } else {
      _camPos.set(_playerPos.x, _playerPos.y + 3, _playerPos.z + 6);
    }

    // Safely ingest sunDir (points toward sun)
    if (sunDir) {
      const sx = safeNum(sunDir.x, 0.45);
      const sy = safeNum(sunDir.y, 0.75);
      const sz = safeNum(sunDir.z, 0.35);
      const lenSq = sx * sx + sy * sy + sz * sz;
      if (lenSq > 1e-6) {
        const inv = 1 / Math.sqrt(lenSq);
        _sunDir.set(sx * inv, sy * inv, sz * inv);
      } else {
        _sunDir.set(0.45, 0.75, 0.35).normalize();
      }
    }

    // Compute quality counts from S.preset
    const tier = getQualityTier(S);
    const activeRays = RAY_COUNTS[tier];
    const activeRibbons = RIBBON_COUNTS[tier];
    const activeMotes = MOTE_COUNTS[tier];

    // Golden hour peaks gracefully at sunrise & sunset (low sun elevation, non-night)
    const lowSun = clamp(1.0 - Math.abs(_sunDir.y - 0.14) / 0.36, 0, 1);
    const golden = lowSun * lowSun * (3.0 - 2.0 * lowSun) * (1.0 - smoothstep(0.18, 0.68, safeNight));

    // --- A. Update Volumetric Sun God-Rays ---
    // Smoothly dim when night > 0.65 (and when sun drops below horizon)
    const nightFade = 1.0 - smoothstep(0.42, 0.74, safeNight);
    const elevFade = smoothstep(-0.18, 0.10, _sunDir.y);
    const baseRayAlpha = lerp(0.115, 0.152, golden);
    const godRayAlpha = clamp(baseRayAlpha * nightFade * elevFade, 0, 0.16);

    if (godRayAlpha > 0.0015) {
      godRayMesh.visible = true;
      godRayMesh.count = activeRays;

      // Slant beam axis smoothly along sunDir (clamped elevation keeps beams diagonal & majestic)
      const beamY = clamp(Math.max(_sunDir.y, 0.30), 0.30, 0.94);
      const horizLen = Math.hypot(_sunDir.x, _sunDir.z);
      const targetHoriz = Math.sqrt(Math.max(1e-4, 1.0 - beamY * beamY));
      if (horizLen > 1e-4) {
        _beamDir.set((_sunDir.x / horizLen) * targetHoriz, beamY, (_sunDir.z / horizLen) * targetHoriz).normalize();
      } else {
        _beamDir.set(0.38, 0.88, 0.28).normalize();
      }
      _qBeam.setFromUnitVectors(_UP, _beamDir);

      for (let i = 0; i < activeRays; i++) {
        const r = rayLayout[i];
        const wx = wrapCentered(r.baseX + safeT * 0.16, _playerPos.x, GODRAY_WRAP, GODRAY_HALF);
        const wz = wrapCentered(r.baseZ + safeT * 0.09, _playerPos.z, GODRAY_WRAP, GODRAY_HALF);
        _vPos.set(wx, _playerPos.y + r.yOff, wz);
        _qSpin.setFromAxisAngle(_UP, r.spin);
        _qRot.copy(_qBeam).multiply(_qSpin);
        _vScale.set(r.width, r.height, r.width);
        _m4.compose(_vPos, _qRot, _vScale);
        godRayMesh.setMatrixAt(i, _m4);
      }
      godRayMesh.instanceMatrix.needsUpdate = true;

      godRayMat.uniforms.uTime.value = safeT;
      godRayMat.uniforms.uAlpha.value = godRayAlpha;
      godRayMat.uniforms.uGolden.value = golden;
      godRayMat.uniforms.uPlayerPos.value.copy(_playerPos);
      godRayMat.uniforms.uColTop.value.copy(_cDayTop).lerp(_cGoldTop, golden);
      godRayMat.uniforms.uColBot.value.copy(_cDayBot).lerp(_cGoldBot, golden);
    } else {
      godRayMesh.visible = false;
    }

    // --- B. Update Painterly Sweeping Wind Ribbons ---
    ribbonMesh.visible = true;
    ribbonMesh.count = activeRibbons;

    for (let i = 0; i < activeRibbons; i++) {
      const rb = ribbons[i];
      rb.age += safeDt;
      const dx = rb.x - _playerPos.x;
      const dz = rb.z - _playerPos.z;
      const tooFar = dx * dx + dz * dz > 46 * 46;
      if (rb.age >= rb.dur || tooFar) {
        spawnRibbon(rb, _playerPos, 0);
      }
      // Glide forward smoothly along the wind heading
      const sinY = Math.sin(rb.yaw);
      const cosY = Math.cos(rb.yaw);
      rb.x += sinY * rb.speed * safeDt;
      rb.z += cosY * rb.speed * safeDt;
      rb.y += Math.sin(safeT * 0.8 + rb.seed * TAU) * 0.25 * safeDt;

      const prog = clamp(rb.age / Math.max(rb.dur, 0.1), 0, 1);
      _vPos.set(rb.x, rb.y, rb.z);
      _euler.set(rb.pitch, rb.yaw, rb.roll);
      _qRot.setFromEuler(_euler);
      _vScale.set(1, 1, 1);
      _m4.compose(_vPos, _qRot, _vScale);
      ribbonMesh.setMatrixAt(i, _m4);

      const o = i * 4;
      ribbonStateArr[o] = prog;
      ribbonStateArr[o + 1] = rb.curl;
      ribbonStateArr[o + 2] = rb.seed;
      ribbonStateArr[o + 3] = rb.alphaMul;
      ribbonDimsArr[i * 2] = rb.width;
      ribbonDimsArr[i * 2 + 1] = rb.length;
    }
    ribbonMesh.instanceMatrix.needsUpdate = true;
    ribbonStateAttr.needsUpdate = true;
    ribbonDimsAttr.needsUpdate = true;

    ribbonMat.uniforms.uTime.value = safeT;
    ribbonMat.uniforms.uNight.value = safeNight;
    ribbonMat.uniforms.uGolden.value = golden;
    ribbonMat.uniforms.uPlayerPos.value.copy(_playerPos);
    ribbonMat.uniforms.uCoreCol.value.copy(_cRibDayCore).lerp(_cRibNightCore, safeNight);
    ribbonMat.uniforms.uTrailCol.value.copy(_cRibDayTrail).lerp(_cRibNightTrail, safeNight);

    // --- C. Update Sunlit Floating Aether & Dandelion Motes ---
    moteMesh.visible = true;
    moteMesh.count = activeMotes;
    moteMat.uniforms.uTime.value = safeT;
    moteMat.uniforms.uNight.value = safeNight;
    moteMat.uniforms.uGolden.value = golden;
    moteMat.uniforms.uPlayerPos.value.copy(_playerPos);

    // Track honest draw-call & visibility stats
    const vis = (godRayMesh.visible ? 1 : 0) + (ribbonMesh.visible ? 1 : 0) + (moteMesh.visible ? 1 : 0);
    statVisibleMeshes = vis;
    statDrawCalls = vis;
    statGodRayAlpha = godRayMesh.visible ? godRayAlpha : 0;
    statRibbonCount = ribbonMesh.visible ? activeRibbons : 0;
    statMoteCount = moteMesh.visible ? activeMotes : 0;
  }

  function getStats() {
    return {
      visibleMeshes: statVisibleMeshes,
      drawCalls: statDrawCalls,
      godRayAlpha: statGodRayAlpha,
      ribbonCount: statRibbonCount,
      moteCount: statMoteCount
    };
  }

  function dispose() {
    if (disposed) return;
    disposed = true;
    godRayMesh.visible = false;
    ribbonMesh.visible = false;
    moteMesh.visible = false;
    group.visible = false;
    if (group.parent) {
      group.parent.remove(group);
    }
    group.clear();
    godRayGeo.dispose();
    godRayMat.dispose();
    ribbonGeo.dispose();
    ribbonMat.dispose();
    moteGeo.dispose();
    moteMat.dispose();
    statVisibleMeshes = 0;
    statDrawCalls = 0;
    statGodRayAlpha = 0;
    statRibbonCount = 0;
    statMoteCount = 0;
  }

  return {
    update,
    getStats,
    dispose
  };
}
