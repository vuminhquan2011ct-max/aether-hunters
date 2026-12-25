// Battle-Armour Sonar Titan (Solaris Titan) 20-Bone SkinnedMesh Rig & Procedural Animator
// Owns: WeakMap-cached headless-safe PMREM IBL envMap, 17-material PBR & Wave-15 bloom-safe
//       emissive calibration with sun-gated quartic dF4 Fresnel rim, native boss.hurt hit-flash,
//       sculpted Colossal Solar-Plasma Greatsword (SonarGreatsword) mounted to wrist_R,
//       real-time world-space Solar-Gold BladeRibbon (26 samples, 0 idle DC),
//       critically-damped harmonic spring smoothing (springDamp) across all 20 bones,
//       bone-anchored chest reactor/sonar-ring/cannon-muzzle/beam-conduit FX, and full 20-bone
//       greatsword-slash choreography across all Solaris Titan combat states and 2.6s kneel-collapse death.

export const SONAR_TITAN_URL = './models/bosses/sonar_titan.glb';
export const SONAR_TITAN_SCALE = 6.0;
export const SONAR_TITAN_HEIGHT = 11.45;
export const SONAR_TITAN_CORE_Y = 7.59;

const REQUIRED_BONES = [
  'root', 'pelvis', 'spine', 'chest', 'neck', 'head',
  'shoulder_L', 'elbow_L', 'wrist_L',
  'shoulder_R', 'elbow_R', 'wrist_R',
  'cannons_L', 'cannons_R',
  'hip_L', 'knee_L', 'ankle_L',
  'hip_R', 'knee_R', 'ankle_R',
];

// Verified raw model landmarks from models/bosses/manifest.json & cannon muzzle ring centroids
const CHEST_CORE_RAW = [0.0022, 1.2648, 0.1324];
const CANNON_MUZZLES_L_RAW = [
  [0.198, 1.692, -0.162], // Inner-upper left sonar cannon muzzle
  [0.388, 1.602, -0.232], // Outer-lower left sonar cannon muzzle
];
const CANNON_MUZZLES_R_RAW = [
  [-0.224, 1.688, -0.170], // Inner-upper right sonar cannon muzzle
  [-0.452, 1.604, -0.180], // Outer-lower right sonar cannon muzzle
];

// Calibrated PBR parameters for all 12 metalMaterialNames + non-metal + 5 emissiveMaterialNames
const METAL_PBR_PROFILES = {
  titan_cannon_metal:          { metalness: 0.60, roughness: 0.36, envMapIntensity: 1.15, lift: 0.085 },
  titan_dark_trim_metal:       { metalness: 0.52, roughness: 0.44, envMapIntensity: 1.15, lift: 0.090 },
  titan_shoulder_fin_metal:    { metalness: 0.62, roughness: 0.34, envMapIntensity: 1.15, lift: 0.085 },
  titan_carbon_armor_emissive: { metalness: 0.56, roughness: 0.36, envMapIntensity: 1.15, lift: 0.075 },
  titan_jetpack_metal:         { metalness: 0.58, roughness: 0.38, envMapIntensity: 1.15, lift: 0.085 },
  titan_head_visor_metal:      { metalness: 0.66, roughness: 0.28, envMapIntensity: 1.15, lift: 0.080 },
  titan_core_frame_metal:      { metalness: 0.64, roughness: 0.32, envMapIntensity: 1.15, lift: 0.080 },
  titan_limb_plates_metal:     { metalness: 0.60, roughness: 0.34, envMapIntensity: 1.15, lift: 0.085 },
  titan_blade_steel_metal:     { metalness: 0.68, roughness: 0.28, envMapIntensity: 1.15, lift: 0.090 },
  titan_speaker_grille_metal:  { metalness: 0.50, roughness: 0.46, envMapIntensity: 1.15, lift: 0.090 },
  titan_shoulder_rail_metal:   { metalness: 0.60, roughness: 0.35, envMapIntensity: 1.15, lift: 0.085 },
  titan_cannon_ring_metal:     { metalness: 0.65, roughness: 0.30, envMapIntensity: 1.15, lift: 0.085 },
};

const EMISSIVE_MAT_SET = new Set([
  'titan_carbon_armor_emissive',
  'titan_chest_core_emissive',
  'titan_speaker_core_emissive',
  'titan_blade_plasma_emissive',
  'titan_cannon_vents_emissive',
]);

const TEXTURE_SLOTS = [
  'map', 'normalMap', 'roughnessMap', 'metalnessMap',
  'aoMap', 'emissiveMap', 'alphaMap', 'bumpMap',
];

const SHADER_CACHE_PREFIX = 'sonar_titan_pbr_v2_';

// Module-level shared PMREM envMap cache keyed per WebGLRenderer; NEVER disposed by asset disposal.
const ENV_MAP_CACHE = new WeakMap();
const SHARED_ENV_TEXTURES = new WeakSet();

/* ===== LOCAL MATH & CRITICALLY-DAMPED SPRING HELPERS (PURE MULTIPLICATION ONLY) ===== */
const clamp = (v, lo, hi) => (v < lo ? lo : v > hi ? hi : v);
const lerp = (a, b, t) => a + (b - a) * t;
const finite = (v, fb = 0) => (Number.isFinite(v) ? v : fb);
const smoothstep = (e0, e1, x) => {
  const d = e1 - e0;
  const t = clamp(d !== 0 ? (x - e0) / d : 0, 0, 1);
  return t * t * (3 - 2 * t);
};
const gaussian = (x, center, width) => {
  const z = (x - center) / (width || 1);
  return Math.exp(-(z * z));
};
const angDiff = (a, b) => {
  let d = (a - b) % (Math.PI * 2);
  if (d > Math.PI) d -= Math.PI * 2;
  else if (d < -Math.PI) d += Math.PI * 2;
  return d;
};

// Exact analytical critically-damped harmonic spring: C1 angular continuity, 0 overshoot, unconditionally stable at 30/60/120fps
function makeSpring(initialVal = 0) {
  return { v: initialVal, vel: 0 };
}
function snapSpring(s, val) {
  const sv = Number.isFinite(val) ? val : 0;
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

/* ===== PROCEDURAL STARSTONE PEAKS PMREM ENVMAP (LAZY, WEAKMAP-CACHED, HEADLESS-SAFE) ===== */
function getSonarTitanEnvMap(THREE, renderer) {
  if (
    !THREE ||
    !renderer ||
    !renderer.isWebGLRenderer ||
    typeof THREE.PMREMGenerator !== 'function'
  ) {
    return null;
  }

  if (ENV_MAP_CACHE.has(renderer)) {
    return ENV_MAP_CACHE.get(renderer);
  }

  let gl = null;
  try {
    gl = typeof renderer.getContext === 'function' ? renderer.getContext() : null;
  } catch (_err) {
    ENV_MAP_CACHE.set(renderer, null);
    return null;
  }
  if (!gl) {
    ENV_MAP_CACHE.set(renderer, null);
    return null;
  }

  let pmrem = null;
  const tempGeos = [];
  const tempMats = [];
  try {
    const envScene = new THREE.Scene();

    const domeGeo = new THREE.SphereGeometry(16, 18, 12);
    const posAttr = domeGeo.attributes.position;
    const colArr = new Float32Array(posAttr.count * 3);
    const cZenith = new THREE.Color(0.36, 0.62, 0.98);
    const cHorizon = new THREE.Color(0.98, 0.96, 0.90);
    const cGround = new THREE.Color(0.28, 0.36, 0.48);
    const cTmp = new THREE.Color();
    for (let i = 0; i < posAttr.count; i++) {
      const ny = clamp(posAttr.getY(i) / 16, -1, 1);
      if (ny >= 0) {
        cTmp.copy(cHorizon).lerp(cZenith, Math.sqrt(ny));
      } else {
        cTmp.copy(cHorizon).lerp(cGround, Math.sqrt(-ny));
      }
      colArr[i * 3] = cTmp.r;
      colArr[i * 3 + 1] = cTmp.g;
      colArr[i * 3 + 2] = cTmp.b;
    }
    domeGeo.setAttribute('color', new THREE.BufferAttribute(colArr, 3));
    const domeMat = new THREE.MeshBasicMaterial({
      vertexColors: true,
      side: THREE.BackSide,
      toneMapped: false,
    });
    tempGeos.push(domeGeo);
    tempMats.push(domeMat);
    envScene.add(new THREE.Mesh(domeGeo, domeMat));

    const sunGeo = new THREE.SphereGeometry(2.6, 12, 8);
    const sunMat = new THREE.MeshBasicMaterial({
      color: new THREE.Color(3.10, 2.55, 1.65),
      toneMapped: false,
    });
    const sunMesh = new THREE.Mesh(sunGeo, sunMat);
    sunMesh.position.set(0.45, 0.75, 0.48).normalize().multiplyScalar(11.0);
    tempGeos.push(sunGeo);
    tempMats.push(sunMat);
    envScene.add(sunMesh);

    const coolGeo = new THREE.SphereGeometry(3.8, 12, 8);
    const coolMat = new THREE.MeshBasicMaterial({
      color: new THREE.Color(0.74, 0.94, 1.32),
      toneMapped: false,
    });
    const coolMesh = new THREE.Mesh(coolGeo, coolMat);
    coolMesh.position.set(-0.62, 0.46, -0.46).normalize().multiplyScalar(11.0);
    tempGeos.push(coolGeo);
    tempMats.push(coolMat);
    envScene.add(coolMesh);

    const rimGeo = new THREE.SphereGeometry(2.2, 10, 8);
    const rimMat = new THREE.MeshBasicMaterial({
      color: new THREE.Color(1.48, 1.08, 0.56),
      toneMapped: false,
    });
    const rimMesh = new THREE.Mesh(rimGeo, rimMat);
    rimMesh.position.set(0.55, 0.25, -0.78).normalize().multiplyScalar(11.0);
    tempGeos.push(rimGeo);
    tempMats.push(rimMat);
    envScene.add(rimMesh);

    const bounceGeo = new THREE.SphereGeometry(3.6, 10, 8);
    const bounceMat = new THREE.MeshBasicMaterial({
      color: new THREE.Color(0.48, 0.56, 0.72),
      toneMapped: false,
    });
    const bounceMesh = new THREE.Mesh(bounceGeo, bounceMat);
    bounceMesh.position.set(0, -9.5, 2.5);
    tempGeos.push(bounceGeo);
    tempMats.push(bounceMat);
    envScene.add(bounceMesh);

    pmrem = new THREE.PMREMGenerator(renderer);
    const rt = pmrem.fromScene(envScene, 0.035);
    pmrem.dispose();
    pmrem = null;

    for (let i = 0; i < tempGeos.length; i++) tempGeos[i].dispose();
    for (let i = 0; i < tempMats.length; i++) tempMats[i].dispose();

    const tex = rt ? rt.texture : null;
    if (tex) SHARED_ENV_TEXTURES.add(tex);
    ENV_MAP_CACHE.set(renderer, tex);
    return tex;
  } catch (_err) {
    if (pmrem && typeof pmrem.dispose === 'function') {
      try { pmrem.dispose(); } catch (_e2) {}
    }
    for (let i = 0; i < tempGeos.length; i++) {
      try { tempGeos[i].dispose(); } catch (_e2) {}
    }
    for (let i = 0; i < tempMats.length; i++) {
      try { tempMats[i].dispose(); } catch (_e2) {}
    }
    ENV_MAP_CACHE.set(renderer, null);
    return null;
  }
}

/* ===== SOFT RADIAL GLOW TEXTURE FOR CHEST CORE HALO (CANVAS + HEADLESS FALLBACK) ===== */
function createSolarHaloTexture(THREE) {
  const size = 64;
  if (typeof document !== 'undefined' && document.createElement) {
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const g = canvas.getContext && canvas.getContext('2d');
    if (g) {
      const half = size * 0.5;
      const grad = g.createRadialGradient(half, half, 0, half, half, half);
      grad.addColorStop(0.0, 'rgba(255, 250, 215, 1.0)');
      grad.addColorStop(0.26, 'rgba(255, 206, 86, 0.88)');
      grad.addColorStop(0.58, 'rgba(255, 146, 28, 0.34)');
      grad.addColorStop(1.0, 'rgba(255, 110, 12, 0.0)');
      g.fillStyle = grad;
      g.fillRect(0, 0, size, size);
      const tex = new THREE.CanvasTexture(canvas);
      if (THREE.SRGBColorSpace) tex.colorSpace = THREE.SRGBColorSpace;
      tex.needsUpdate = true;
      return tex;
    }
  }

  const data = new Uint8Array(size * size * 4);
  for (let y = 0; y < size; y++) {
    const dy = ((y + 0.5) / size) * 2 - 1;
    for (let x = 0; x < size; x++) {
      const dx = ((x + 0.5) / size) * 2 - 1;
      const r = Math.hypot(dx, dy);
      const a = clamp(1 - r, 0, 1);
      const v = a * a;
      const idx = (y * size + x) * 4;
      data[idx] = 255;
      data[idx + 1] = Math.round(lerp(148, 248, v));
      data[idx + 2] = Math.round(lerp(24, 205, v * v));
      data[idx + 3] = Math.round(v * 255);
    }
  }
  const tex = new THREE.DataTexture(data, size, size, THREE.RGBAFormat);
  if (THREE.SRGBColorSpace) tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

/* ===== SUN-GATED QUARTIC dF4 SOLAR-GOLD FRESNEL RIM PATCH (PURE MULTIPLICATION) ===== */
function patchSonarTitanShader(THREE, mat, sharedUniforms, liftAmount, rimScale, tag) {
  if (!mat) return;
  const uTitanLift = { value: liftAmount };
  const uTitanRimScale = { value: rimScale };
  const cacheKey = SHADER_CACHE_PREFIX + tag;

  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uTitanRimCol = sharedUniforms.uRimCol;
    shader.uniforms.uTitanRimAmt = sharedUniforms.uRimAmt;
    shader.uniforms.uTitanRimScale = uTitanRimScale;
    shader.uniforms.uTitanLift = uTitanLift;

    if (
      shader.fragmentShader.includes('#include <common>') &&
      shader.fragmentShader.includes('#include <opaque_fragment>') &&
      !shader.fragmentShader.includes('uniform float uTitanRimAmt;')
    ) {
      shader.fragmentShader = shader.fragmentShader
        .replace(
          '#include <common>',
          `#include <common>
uniform vec3 uTitanRimCol;
uniform float uTitanRimAmt;
uniform float uTitanRimScale;
uniform float uTitanLift;`
        )
        .replace(
          '#include <opaque_fragment>',
          `{
  vec3 tN = normalize( normal + vec3( 0.0, 0.0, 0.0001 ) );
  vec3 tV = normalize( vViewPosition + vec3( 0.0, 0.0, 0.0001 ) );
  float f1 = 1.0 - clamp( dot( tV, tN ), 0.0, 1.0 );
  float f2 = f1 * f1;
  float dF4 = f2 * f2;
  #if NUM_DIR_LIGHTS > 0
    vec3 tL = normalize( directionalLights[ 0 ].direction );
  #else
    vec3 tL = normalize( vec3( 0.45, 0.75, 0.48 ) );
  #endif
  float tSunGate = smoothstep( -0.22, 0.48, dot( tN, tL ) );
  vec3 tFloorLift = ( diffuseColor.rgb + vec3( 0.028, 0.032, 0.042 ) ) * uTitanLift;
  outgoingLight += tFloorLift;
  outgoingLight += uTitanRimCol * ( dF4 * uTitanRimAmt * uTitanRimScale * ( 0.30 + 0.70 * tSunGate ) );
}
#include <opaque_fragment>`
        );
    }
  };
  mat.customProgramCacheKey = () => cacheKey;
  mat.needsUpdate = true;
}

/* ===== SCULPTED COLOSSAL SOLAR-PLASMA GREATSWORD (~6.4m BLADE IN WORLD METERS) ===== */
function buildBeveledBladeGeo(THREE, stations) {
  // stations: array of [y, halfEdgeZ, halfMidZ, halfThickX]
  // 6-point beveled hexagonal broadsword cross-section -> razor edges at +-Z, bevel flats along +-X
  const ringCount = stations.length;
  const ringVerts = 6;
  const positions = [];
  const uvs = [];
  const indices = [];

  for (let r = 0; r < ringCount; r++) {
    const [y, hz, mz, tx] = stations[r];
    const v = r / Math.max(1, ringCount - 1);
    // 0: +Z cutting edge, 1: +X/+Z bevel, 2: +X/-Z bevel, 3: -Z back edge, 4: -X/-Z bevel, 5: -X/+Z bevel
    positions.push(
      0,   y,  hz,
      tx,  y,  mz,
      tx,  y, -mz,
      0,   y, -hz,
      -tx, y, -mz,
      -tx, y,  mz
    );
    uvs.push(
      0.0, v,
      0.2, v,
      0.4, v,
      0.5, v,
      0.7, v,
      0.9, v
    );
  }
  const tipIndex = ringCount * ringVerts;
  const lastY = stations[ringCount - 1][0] + 0.62;
  positions.push(0, lastY, 0);
  uvs.push(0.5, 1.0);

  for (let r = 0; r < ringCount - 1; r++) {
    const a = r * ringVerts;
    const b = (r + 1) * ringVerts;
    for (let s = 0; s < ringVerts; s++) {
      const s2 = (s + 1) % ringVerts;
      indices.push(a + s, a + s2, b + s2, a + s, b + s2, b + s);
    }
  }
  const topRing = (ringCount - 1) * ringVerts;
  for (let s = 0; s < ringVerts; s++) {
    const s2 = (s + 1) % ringVerts;
    indices.push(topRing + s, topRing + s2, tipIndex);
  }
  // Cap bottom ricasso
  for (let s = 1; s < ringVerts - 1; s++) {
    indices.push(0, s + 1, s);
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

function buildSolarGreatsword(THREE, envMap, sharedUniforms, castShadow, disposables) {
  const group = new THREE.Group();
  group.name = 'SonarGreatsword';

  const gunmetalMat = new THREE.MeshStandardMaterial({
    color: 0x262c38,
    metalness: 0.72,
    roughness: 0.34,
    envMap: envMap || null,
    envMapIntensity: 1.25,
  });
  const goldTrimMat = new THREE.MeshStandardMaterial({
    color: 0xdca438,
    metalness: 0.78,
    roughness: 0.28,
    envMap: envMap || null,
    envMapIntensity: 1.35,
  });
  const steelBladeMat = new THREE.MeshStandardMaterial({
    color: 0x627084,
    metalness: 0.80,
    roughness: 0.24,
    envMap: envMap || null,
    envMapIntensity: 1.45,
  });
  const fullerDarkMat = new THREE.MeshStandardMaterial({
    color: 0x1a1e28,
    metalness: 0.62,
    roughness: 0.42,
    envMap: envMap || null,
    envMapIntensity: 1.05,
  });
  const plasmaEdgeMat = new THREE.MeshStandardMaterial({
    color: 0xffb22c,
    emissive: new THREE.Color(0xff9a18),
    emissiveIntensity: 1.45,
    metalness: 0.20,
    roughness: 0.25,
    envMap: envMap || null,
    envMapIntensity: 0.8,
  });
  const plasmaCyanMat = new THREE.MeshStandardMaterial({
    color: 0x4ae8ff,
    emissive: new THREE.Color(0x2cd2ff),
    emissiveIntensity: 1.35,
    metalness: 0.15,
    roughness: 0.22,
  });
  const runeGoldMat = new THREE.MeshStandardMaterial({
    color: 0xffd256,
    emissive: new THREE.Color(0xffaa24),
    emissiveIntensity: 1.35,
    metalness: 0.55,
    roughness: 0.24,
  });

  patchSonarTitanShader(THREE, gunmetalMat, sharedUniforms, 0.085, 0.95, 'sw_gunmetal');
  patchSonarTitanShader(THREE, goldTrimMat, sharedUniforms, 0.085, 1.10, 'sw_gold');
  patchSonarTitanShader(THREE, steelBladeMat, sharedUniforms, 0.095, 1.25, 'sw_steel');
  patchSonarTitanShader(THREE, fullerDarkMat, sharedUniforms, 0.070, 0.85, 'sw_fuller');
  patchSonarTitanShader(THREE, plasmaEdgeMat, sharedUniforms, 0.03, 0.65, 'sw_plasma');
  disposables.push(gunmetalMat, goldTrimMat, steelBladeMat, fullerDarkMat, plasmaEdgeMat, plasmaCyanMat, runeGoldMat);

  const track = (geo, mat, px, py, pz, rx = 0, ry = 0, rz = 0, shadow = castShadow) => {
    disposables.push(geo);
    const m = new THREE.Mesh(geo, mat);
    m.position.set(px, py, pz);
    m.rotation.set(rx, ry, rz);
    m.castShadow = shadow;
    m.receiveShadow = true;
    m.frustumCulled = false;
    group.add(m);
    return m;
  };

  // 1. Armored Grip + Gilded Collar Rings + Glowing Solar Pommel Core
  track(new THREE.CylinderGeometry(0.15, 0.165, 1.65, 10), gunmetalMat, 0, -0.14, 0);
  for (const cy of [-0.68, -0.18, 0.34, 0.60]) {
    track(new THREE.TorusGeometry(0.168, 0.036, 6, 12), goldTrimMat, 0, cy, 0, Math.PI * 0.5, 0, 0, false);
  }
  // Pommel armor cradle + glowing reactor jewel
  track(new THREE.CylinderGeometry(0.24, 0.16, 0.36, 8), gunmetalMat, 0, -1.04, 0);
  track(new THREE.BoxGeometry(0.28, 0.34, 0.52), goldTrimMat, 0, -1.16, 0, 0, 0, 0, false);
  const pommelCore = track(new THREE.OctahedronGeometry(0.20, 0), plasmaEdgeMat, 0, -1.32, 0, 0, 0, 0, false);
  pommelCore.scale.set(0.85, 1.25, 0.85);

  // 2. Sculpted Winged Dark Gunmetal-Gold Crossguard (y = +0.72m)
  track(new THREE.BoxGeometry(0.46, 0.42, 1.46), gunmetalMat, 0, 0.76, 0);
  track(new THREE.BoxGeometry(0.50, 0.12, 1.56), goldTrimMat, 0, 0.94, 0);
  track(new THREE.BoxGeometry(0.50, 0.10, 1.38), goldTrimMat, 0, 0.56, 0);
  // Swept Winged Guard Vanes (+Z and -Z)
  for (const s of [-1, 1]) {
    track(new THREE.BoxGeometry(0.24, 0.78, 0.44), gunmetalMat, 0, 1.12, s * 0.76, s * 0.46, 0, 0);
    track(new THREE.BoxGeometry(0.28, 0.68, 0.16), goldTrimMat, 0, 1.22, s * 0.92, s * 0.56, 0, 0, false);
    // Guard solar energy vent
    track(new THREE.BoxGeometry(0.32, 0.24, 0.22), plasmaCyanMat, 0, 0.86, s * 0.68, s * 0.30, 0, 0, false);
  }
  // Central guard reactor emblem (both faces)
  for (const fx of [-1, 1]) {
    const gem = track(new THREE.OctahedronGeometry(0.18, 0), plasmaEdgeMat, fx * 0.24, 0.76, 0, 0, 0, 0, false);
    gem.scale.set(0.45, 1.25, 1.15);
  }

  // 3. Beveled Twin-Fuller Steel Broadsword Blade (crossguard y=0.72 -> tip y=7.12 = 6.40m blade!)
  const bladeGeo = buildBeveledBladeGeo(THREE, [
    [0.92, 0.48, 0.34, 0.125],
    [1.65, 0.44, 0.30, 0.115],
    [3.35, 0.50, 0.35, 0.112],
    [5.20, 0.47, 0.32, 0.098],
    [6.15, 0.36, 0.24, 0.078],
    [6.50, 0.24, 0.16, 0.055],
  ]);
  track(bladeGeo, steelBladeMat, 0, 0, 0);

  // Twin Dark Fuller Channels & Recessed Cyan-Gold Plasma Vein
  for (const fx of [-1, 1]) {
    track(new THREE.BoxGeometry(0.036, 4.75, 0.28), fullerDarkMat, fx * 0.112, 3.48, 0, 0, 0, 0, false);
    track(new THREE.BoxGeometry(0.028, 4.45, 0.09), plasmaCyanMat, fx * 0.122, 3.55, 0, 0, 0, 0, false);
  }

  // 4. Blazing Solar-Amber Plasma Edge Conduits (twin razor plasma strips along both edges)
  const plasmaEdgeGeo = buildBeveledBladeGeo(THREE, [
    [1.00, 0.535, 0.46, 0.042],
    [1.65, 0.495, 0.42, 0.040],
    [3.35, 0.560, 0.48, 0.040],
    [5.20, 0.525, 0.44, 0.036],
    [6.15, 0.405, 0.33, 0.032],
    [6.54, 0.275, 0.22, 0.025],
  ]);
  track(plasmaEdgeGeo, plasmaEdgeMat, 0, 0, 0, 0, 0, 0, false);

  // 5. Golden Solar Resonance Runes inlaid along the broadsword spine (6 chevron nodes)
  const runeMeshes = [];
  for (let i = 0; i < 6; i++) {
    const ry = 1.65 + i * 0.78;
    const sc = 1.0 - i * 0.06;
    for (const fx of [-1, 1]) {
      const rune = track(new THREE.OctahedronGeometry(0.11 * sc, 0), runeGoldMat, fx * 0.128, ry, 0, 0, 0, 0, false);
      rune.scale.set(0.35, 1.65, 1.10);
      runeMeshes.push(rune);
    }
  }

  // World-tracking Anchors (base at crossguard, mid at channeling core, tip at spear point)
  const baseAnchor = new THREE.Object3D();
  baseAnchor.name = 'SonarSwordBaseAnchor';
  baseAnchor.position.set(0, 0.72, 0);
  group.add(baseAnchor);

  const midAnchor = new THREE.Object3D();
  midAnchor.name = 'SonarSwordMidAnchor';
  midAnchor.position.set(0, 3.75, 0);
  group.add(midAnchor);

  const tipAnchor = new THREE.Object3D();
  tipAnchor.name = 'SonarSwordTipAnchor';
  tipAnchor.position.set(0, 7.14, 0);
  group.add(tipAnchor);

  return {
    group,
    baseAnchor,
    midAnchor,
    tipAnchor,
    pommelCore,
    runeMeshes,
    plasmaEdgeMat,
    plasmaCyanMat,
    runeGoldMat,
    swordMetalMats: [gunmetalMat, goldTrimMat, steelBladeMat, fullerDarkMat],
  };
}

/* ===== REAL-TIME WORLD-SPACE SOLAR-GOLD BLADE RIBBON (26 SAMPLES, 0 IDLE DC, 0 pow) ===== */
function createSolarBladeRibbon(THREE, samples = 26) {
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

  const geo = new THREE.BufferGeometry();
  const posAttr = new THREE.BufferAttribute(positions, 3);
  posAttr.setUsage(THREE.DynamicDrawUsage);
  const alphaAttr = new THREE.BufferAttribute(alphas, 1);
  alphaAttr.setUsage(THREE.DynamicDrawUsage);
  geo.setAttribute('position', posAttr);
  geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  geo.setAttribute('aAlpha', alphaAttr);
  geo.setIndex(new THREE.BufferAttribute(indices, 1));

  const uniforms = {
    uTime: { value: 0 },
    uEnergy: { value: 0 },
    uInkCol: { value: new THREE.Color(0.24, 0.08, 0.01) },
    uOuterCol: { value: new THREE.Color(1.08, 0.38, 0.02) },
    uMidCol: { value: new THREE.Color(1.24, 0.74, 0.06) },
    uCoreCol: { value: new THREE.Color(1.28, 1.06, 0.24) },
    uAccentCol: { value: new THREE.Color(0.28, 0.94, 1.18) },
  };

  // Sub-bloom cel-ink shader (pure multiplication only)
  const mat = new THREE.ShaderMaterial({
    uniforms,
    transparent: true,
    depthWrite: false,
    blending: THREE.NormalBlending,
    side: THREE.DoubleSide,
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
      uniform vec3 uInkCol;
      uniform vec3 uOuterCol;
      uniform vec3 uMidCol;
      uniform vec3 uCoreCol;
      uniform vec3 uAccentCol;
      varying vec2 vUv;
      varying float vAlpha;
      void main() {
        float u = clamp(vUv.x, 0.0, 1.0);
        float v = clamp(vUv.y, 0.0, 1.0);
        float head = smoothstep(0.0, 0.045, u);
        float tailInv = 1.0 - u;
        float tail = tailInv * (1.0 - 0.50 * u);

        // Painted anime dry-brush speed lines (pure trig + mult)
        float s1 = 0.5 + 0.5 * sin(v * 24.0 + u * 18.0 - uTime * 22.0);
        float s2 = 0.5 + 0.5 * sin(v * 48.0 - u * 31.0 + uTime * 30.0);
        float brush = 0.80 + 0.20 * (s1 * 0.65 + s2 * 0.35);

        // Bold blade wake from hilt (v=0) toward razor tip (v=1), vivid against bright daylight sky
        float innerCut = 0.04 + u * 0.30;
        float bladeMask = smoothstep(innerCut, innerCut + 0.20, v) * (1.0 - smoothstep(0.975, 1.0, v));
        float outerInk = smoothstep(0.925, 0.965, v) * (1.0 - smoothstep(0.985, 1.0, v));
        float innerInk = smoothstep(innerCut, innerCut + 0.06, v) * (1.0 - smoothstep(innerCut + 0.09, innerCut + 0.16, v));
        float inkMask = clamp(outerInk + innerInk * 0.45, 0.0, 1.0);

        float coreBand = smoothstep(0.56, 0.86, v) * (1.0 - smoothstep(0.92, 0.975, v));
        float cyanVein = smoothstep(0.46, 0.54, v) * (1.0 - smoothstep(0.55, 0.63, v)) * (0.35 + 0.65 * s2);

        vec3 col = mix(uOuterCol, uMidCol, smoothstep(0.14, 0.68, v));
        col = mix(col, uCoreCol, coreBand * (0.78 + 0.22 * uEnergy));
        col = mix(col, uAccentCol, cyanVein * 0.28 * uEnergy);
        col = mix(col, uInkCol, inkMask * 0.72);

        float rawAlpha = head * tail * bladeMask * brush * clamp(vAlpha, 0.0, 1.0) * 1.38;
        if (rawAlpha < 0.015) discard;
        gl_FragColor = vec4(col, clamp(rawAlpha, 0.0, 0.96));
      }
    `,
  });

  const mesh = new THREE.Mesh(geo, mat);
  mesh.name = 'SonarBladeRibbon';
  mesh.frustumCulled = false;
  mesh.castShadow = false;
  mesh.receiveShadow = false;
  mesh.renderOrder = 5;
  mesh.visible = false;

  // World-space trail history (index 0 = newest head, N-1 = oldest tail)
  const basePts = new Float32Array(N * 3);
  const tipPts = new Float32Array(N * 3);
  const sampleLife = new Float32Array(N);
  const sampleAmp = new Float32Array(N);
  let initialized = false;
  const maxLife = 0.36;
  const vTmp = new THREE.Vector3();
  const prevTip = new THREE.Vector3();
  const prevBase = new THREE.Vector3();
  const midTip = new THREE.Vector3();
  const midBase = new THREE.Vector3();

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

    const activeAmp = intensity > 0.04 ? clamp(intensity, 0, 1) : 0;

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
      // Age existing samples
      for (let i = 0; i < N; i++) {
        if (sampleLife[i] > 0) sampleLife[i] = Math.max(0, sampleLife[i] - dt);
      }

      prevBase.set(basePts[0], basePts[1], basePts[2]);
      prevTip.set(tipPts[0], tipPts[1], tipPts[2]);
      const tipJump = prevTip.distanceTo(tipWorld);

      if (tipJump > 18.0) {
        // Guard against respawn/teleport stretching
        reset();
        return;
      }

      // Sub-step smooth circular arc when blade whips fast at 30 FPS
      const subSteps = activeAmp > 0 && tipJump > 0.85 ? (tipJump > 2.2 ? 3 : 2) : 1;
      for (let s = 1; s <= subSteps; s++) {
        const f = s / subSteps;
        midBase.lerpVectors(prevBase, baseWorld, f);
        midTip.lerpVectors(prevTip, tipWorld, f);
        shiftIn(midBase.x, midBase.y, midBase.z, midTip.x, midTip.y, midTip.z, activeAmp);
      }
    }

    // Check if any sample is visible
    let maxVis = 0;
    for (let i = 0; i < N; i++) {
      const lifeNorm = clamp(sampleLife[i] / maxLife, 0, 1);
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

    // Transform world-space trail points into boss.root local space for zero-lag rendering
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

/* ===== SAFE ASSET DISPOSAL (PRESERVES SHARED PMREM ENVMAP) ===== */
export function disposeSonarTitanAsset(asset) {
  if (!asset) return;
  const resources = new Set();
  asset.traverse((o) => {
    if (!o.isMesh) return;
    if (o.geometry) resources.add(o.geometry);
    if (o.skeleton) resources.add(o.skeleton);
    const mats = Array.isArray(o.material) ? o.material : [o.material];
    for (let i = 0; i < mats.length; i++) {
      const mat = mats[i];
      if (!mat) continue;
      if (mat.envMap && SHARED_ENV_TEXTURES.has(mat.envMap)) {
        mat.envMap = null;
      }
      resources.add(mat);
      for (const value of Object.values(mat)) {
        if (value && value.isTexture && !SHARED_ENV_TEXTURES.has(value)) {
          resources.add(value);
        }
      }
    }
  });
  for (const r of resources) {
    if (r && typeof r.dispose === 'function') r.dispose();
  }
}

/* ===== MAIN SONAR TITAN RIG FACTORY ===== */
export function createSonarTitan(THREE, asset, boss, opts = {}) {
  if (!THREE) throw new Error('createSonarTitan requires THREE');
  if (!asset) throw new Error('createSonarTitan requires loaded GLTF asset');
  if (!boss || !boss.root) throw new Error('createSonarTitan requires boss with boss.root');

  const renderer = opts.renderer || null;
  const envMap = getSonarTitanEnvMap(THREE, renderer);
  const maxAniso =
    renderer && renderer.capabilities && typeof renderer.capabilities.getMaxAnisotropy === 'function'
      ? Math.min(8, renderer.capabilities.getMaxAnisotropy())
      : 4;

  // Build wrapper Group detached from boss.root first so bind measurements happen at world origin.
  const model = new THREE.Group();
  model.name = 'SonarTitan';
  model.add(asset);

  asset.scale.setScalar(SONAR_TITAN_SCALE);
  asset.position.set(0, 0, 0);
  asset.rotation.set(0, 0, 0);
  model.updateMatrixWorld(true);

  // Align soles strictly flush at y = 0 using actual geometry bounds if source minY drifted.
  const bindBounds = new THREE.Box3().setFromObject(asset, true);
  if (Number.isFinite(bindBounds.min.y) && Math.abs(bindBounds.min.y) > 1e-4) {
    asset.position.y -= bindBounds.min.y;
    model.updateMatrixWorld(true);
  }

  const sharedUniforms = {
    uRimCol: { value: new THREE.Color(0xffbe48) },
    uRimAmt: { value: 0.42 },
  };

  // Traverse asset: bind all 20 bones, configure all 17 SkinnedMeshes, calibrate all 17 materials
  const boneMap = new Map();
  const seenMats = new Set();
  const materials = [];
  const matRecords = [];
  const emissiveRecs = {};
  let meshCount = 0;

  asset.traverse((o) => {
    if (o.isBone && !boneMap.has(o.name)) {
      boneMap.set(o.name, o);
    }
    if (!o.isMesh) return;
    meshCount++;
    o.frustumCulled = false;
    o.castShadow = !!boss.shadowsOn;
    o.receiveShadow = true;

    const mats = Array.isArray(o.material) ? o.material : [o.material];
    for (let i = 0; i < mats.length; i++) {
      const m = mats[i];
      if (!m || seenMats.has(m)) continue;
      seenMats.add(m);
      materials.push(m);

      for (let s = 0; s < TEXTURE_SLOTS.length; s++) {
        const tex = m[TEXTURE_SLOTS[s]];
        if (tex && tex.isTexture) tex.anisotropy = maxAniso;
      }

      const name = m.name || '';
      const isEmissive = EMISSIVE_MAT_SET.has(name);
      const metalProfile = METAL_PBR_PROFILES[name] || null;

      if (envMap) m.envMap = envMap;

      if (metalProfile) {
        m.metalness = metalProfile.metalness;
        m.roughness = metalProfile.roughness;
        m.envMapIntensity = metalProfile.envMapIntensity;
        if (m.normalMap && m.normalScale) m.normalScale.set(1.1, 1.1);
        if (!m.map && m.color) {
          m.color.setRGB(
            Math.max(m.color.r, 0.16),
            Math.max(m.color.g, 0.17),
            Math.max(m.color.b, 0.20)
          );
        }
        patchSonarTitanShader(
          THREE,
          m,
          sharedUniforms,
          metalProfile.lift,
          name === 'titan_carbon_armor_emissive' ? 0.90 : 1.0,
          'metal_' + name
        );
      } else if (isEmissive) {
        m.metalness = 0.18;
        m.roughness = 0.34;
        m.envMapIntensity = 0.70;
        if (name === 'titan_chest_core_emissive' && m.color) m.color.setHex(0xffbe3a);
        else if (name === 'titan_speaker_core_emissive' && m.color) m.color.setHex(0xff9e24);
        else if (name === 'titan_cannon_vents_emissive' && m.color) m.color.setHex(0xff8a1c);
        patchSonarTitanShader(THREE, m, sharedUniforms, 0.03, 0.55, 'em_' + name);
      } else {
        m.metalness = 0.18;
        m.roughness = 0.70;
        m.envMapIntensity = 0.65;
        patchSonarTitanShader(THREE, m, sharedUniforms, 0.055, 0.72, 'cloth_' + (name || 'trim'));
      }

      if (m.emissive && !isEmissive) {
        m.emissive.setHex(0x000000);
        m.emissiveIntensity = 0;
      }

      const rec = {
        mat: m,
        name,
        isEmissive,
        isMetal: !!metalProfile,
        emColor: new THREE.Color(0x000000),
        emIntensity: 0,
      };
      matRecords.push(rec);
      if (isEmissive) emissiveRecs[name] = rec;
    }
  });

  // Strictly bind all 20 required bones from manifest.json + critically-damped 3-axis springs per bone
  const bones = {};
  const rigBones = {};
  for (let i = 0; i < REQUIRED_BONES.length; i++) {
    const key = REQUIRED_BONES[i];
    const bone = boneMap.get(key);
    if (!bone) {
      throw new Error(`Missing Sonar Titan bone: ${key}`);
    }
    bones[key] = bone;
    rigBones[key] = {
      bone,
      rest: bone.quaternion.clone(),
      restPos: bone.position.clone(),
      sx: makeSpring(0),
      sy: makeSpring(0),
      sz: makeSpring(0),
    };
  }
  const bonesBound = REQUIRED_BONES.length;

  const rawToBoneLocal = (bone, rawArr) => {
    const worldPt = new THREE.Vector3(rawArr[0], rawArr[1], rawArr[2]).applyMatrix4(asset.matrixWorld);
    return bone.worldToLocal(worldPt);
  };

  // Capture bind-pose ankle & knee heights in model space (y = 0 at soles)
  const tmpV = new THREE.Vector3();
  const restAnkleY = Math.min(
    bones.ankle_L.getWorldPosition(tmpV).y,
    bones.ankle_R.getWorldPosition(tmpV).y
  );
  const restKneeY = Math.min(
    bones.knee_L.getWorldPosition(tmpV).y,
    bones.knee_R.getWorldPosition(tmpV).y
  );
  const kneeGroundClearance = Math.max(0.58, restKneeY * 0.24);

  /* ===== COLOSSAL SOLAR-PLASMA GREATSWORD + LIVE BLADE RIBBON + SOLAR FX ===== */
  const fxDisposables = [];

  // 0. Equip Colossal Solar-Plasma Greatsword on wrist_R (inverse-scaled to 1/SONAR_TITAN_SCALE -> world meters)
  const swordMount = new THREE.Group();
  swordMount.name = 'SonarGreatswordMount';
  swordMount.scale.setScalar(1 / SONAR_TITAN_SCALE);
  swordMount.position.set(-0.02, -0.04, 0.03);
  swordMount.rotation.set(1.26, 0.0, -0.06, 'XYZ');
  bones.wrist_R.add(swordMount);

  const greatsword = buildSolarGreatsword(THREE, envMap, sharedUniforms, !!boss.shadowsOn, fxDisposables);
  swordMount.add(greatsword.group);

  // Register sword non-emissive metals for native boss.hurt warm-white flash
  for (let i = 0; i < greatsword.swordMetalMats.length; i++) {
    const sm = greatsword.swordMetalMats[i];
    matRecords.push({
      mat: sm,
      name: 'sonar_sword_metal_' + i,
      isEmissive: false,
      isMetal: true,
      emColor: new THREE.Color(0x000000),
      emIntensity: 0,
    });
  }

  // Live GPU World-Space Solar-Gold BladeRibbon (26 samples = 52 verts, 0 idle DC)
  const bladeRibbon = createSolarBladeRibbon(THREE, 26);

  // 1. Chest Core Anchor + Halo + Twin Expanding Sonar Pulse Rings (anchored to `chest`)
  const chestCoreLocal = rawToBoneLocal(bones.chest, CHEST_CORE_RAW);
  const coreFxGroup = new THREE.Group();
  coreFxGroup.name = 'SonarTitanCoreFX';
  coreFxGroup.position.copy(chestCoreLocal);
  bones.chest.add(coreFxGroup);

  const coreAnchor = new THREE.Object3D();
  coreAnchor.name = 'SonarTitanCoreAnchor';
  coreFxGroup.add(coreAnchor);

  const haloTex = createSolarHaloTexture(THREE);
  fxDisposables.push(haloTex);
  const haloGeo = new THREE.PlaneGeometry(0.24, 0.24);
  const haloMat = new THREE.MeshBasicMaterial({
    map: haloTex,
    color: 0xffd258,
    transparent: true,
    opacity: 0.68,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  fxDisposables.push(haloGeo, haloMat);
  const coreHalo = new THREE.Mesh(haloGeo, haloMat);
  coreHalo.position.set(0, 0, 0.026);
  coreHalo.renderOrder = 3;
  coreFxGroup.add(coreHalo);

  const ringGeo = new THREE.RingGeometry(0.068, 0.088, 28);
  fxDisposables.push(ringGeo);
  const sonarRings = [0, 1].map((idx) => {
    const rMat = new THREE.MeshBasicMaterial({
      color: idx === 0 ? 0xffbe3c : 0xffe07a,
      transparent: true,
      opacity: 0.45,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    fxDisposables.push(rMat);
    const mesh = new THREE.Mesh(ringGeo, rMat);
    mesh.position.set(0, 0, 0.032 + idx * 0.008);
    mesh.renderOrder = 3;
    coreFxGroup.add(mesh);
    return { mesh, mat: rMat, phaseOffset: idx * 0.5 };
  });

  // 2. 4 Shoulder Cannon Muzzle Glow Orbs (2 on cannons_L, 2 on cannons_R)
  const muzzleGeo = new THREE.SphereGeometry(0.048, 10, 8);
  const muzzleMat = new THREE.MeshBasicMaterial({
    color: 0xffb838,
    transparent: true,
    opacity: 0.30,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  fxDisposables.push(muzzleGeo, muzzleMat);

  const cannonFxGroupL = new THREE.Group();
  cannonFxGroupL.name = 'SonarTitanCannonFX_L';
  bones.cannons_L.add(cannonFxGroupL);

  const cannonFxGroupR = new THREE.Group();
  cannonFxGroupR.name = 'SonarTitanCannonFX_R';
  bones.cannons_R.add(cannonFxGroupR);

  const muzzleOrbs = [];
  for (let i = 0; i < CANNON_MUZZLES_L_RAW.length; i++) {
    const orb = new THREE.Mesh(muzzleGeo, muzzleMat);
    orb.position.copy(rawToBoneLocal(bones.cannons_L, CANNON_MUZZLES_L_RAW[i]));
    orb.renderOrder = 3;
    cannonFxGroupL.add(orb);
    muzzleOrbs.push(orb);
  }
  for (let i = 0; i < CANNON_MUZZLES_R_RAW.length; i++) {
    const orb = new THREE.Mesh(muzzleGeo, muzzleMat);
    orb.position.copy(rawToBoneLocal(bones.cannons_R, CANNON_MUZZLES_R_RAW[i]));
    orb.renderOrder = 3;
    cannonFxGroupR.add(orb);
    muzzleOrbs.push(orb);
  }

  // 3. Chest-Core -> Sword Energy Beam Conduit (in boss.root space)
  const beamConduit = new THREE.Group();
  beamConduit.name = 'SonarTitanBeamConduit';
  const conduitMats = [];
  for (const [rTop, rBot, color, opacity] of [
    [0.24, 0.36, 0xfff3b8, 0.92],
    [0.56, 0.86, 0xffaa24, 0.42],
  ]) {
    const cGeo = new THREE.CylinderGeometry(rTop, rBot, 1, 16, 1, true);
    const cMat = new THREE.MeshBasicMaterial({
      color,
      transparent: true,
      opacity,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    const cMesh = new THREE.Mesh(cGeo, cMat);
    cMesh.renderOrder = 4;
    beamConduit.add(cMesh);
    conduitMats.push({ mat: cMat, baseOpacity: opacity });
  }
  beamConduit.visible = false;

  // Attach model, beam conduit & live blade ribbon directly to boss.root
  boss.root.add(model, beamConduit, bladeRibbon.mesh);

  /* ===== ANIMATION SCRATCH & CRITICALLY-DAMPED STATE ===== */
  const euler = new THREE.Euler();
  const deltaQ = new THREE.Quaternion();
  const UP = new THREE.Vector3(0, 1, 0);
  const vStart = new THREE.Vector3();
  const vEnd = new THREE.Vector3();
  const vDir = new THREE.Vector3();
  const footTmp = new THREE.Vector3();
  const vBaseLocal = new THREE.Vector3();
  const vTipLocal = new THREE.Vector3();
  const vBaseWorld = new THREE.Vector3();
  const vTipWorld = new THREE.Vector3();
  const mRenderRoot = new THREE.Matrix4();
  const mInvRenderRoot = new THREE.Matrix4();
  const qRenderRoot = new THREE.Quaternion();
  const vRenderPos = new THREE.Vector3();
  const vRenderScale = new THREE.Vector3(1, 1, 1);
  const colLow = new THREE.Color();
  const colHigh = new THREE.Color();
  const colFlash = new THREE.Color(1.0, 0.96, 0.88);
  const lastPos = new THREE.Vector3(
    boss.pos ? finite(boss.pos.x, 0) : 0,
    boss.pos ? finite(boss.pos.y, 0) : 0,
    boss.pos ? finite(boss.pos.z, 0) : 0
  );
  let lastYaw = finite(boss.yaw, boss.root ? finite(boss.root.rotation.y, 0) : 0);

  let fbSpeed = 0;
  let fbVFwd = 0;
  let fbVRight = 0;
  let fbYawVel = 0;

  // Critically-damped springs for locomotion, state weights & floor pinning
  const spTurnLead = makeSpring(0);
  const spStrafe = makeSpring(0);
  const spLunge = makeSpring(0);
  const spWalk = makeSpring(0);
  const spCrouch = makeSpring(0.06);
  const spPinnedY = makeSpring(0);
  const spSlashIntensity = makeSpring(0);
  const spCannonRecoil = makeSpring(0);

  let stridePhase = 0;
  let rage = 0;
  let clock = 0;
  let ringClock = 0;
  let slamWeight = 0;
  let beamWeight = 0;
  let crossWeight = 0;
  let barrageWeight = 0;
  let roarWeight = 0;
  let staggerWeight = 0;
  let hurtWeight = 0;
  let psCoilS = 0;
  let psRoarS = 0;
  let deathP = 0;
  let cannonFlare = 0;
  let slamFlash = 0;
  let soleMinY = 0;
  let liveSlashIntensity = 0;
  let disposed = false;

  let curDt = 0;
  let curInitial = true;
  function poseSpring(part, rx, ry = 0, rz = 0, omega = 16.0, order = 'XZY') {
    let x, y, z;
    if (curInitial) {
      x = snapSpring(part.sx, rx);
      y = snapSpring(part.sy, ry);
      z = snapSpring(part.sz, rz);
    } else {
      x = springDamp(part.sx, rx, omega, curDt);
      y = springDamp(part.sy, ry, omega, curDt);
      z = springDamp(part.sz, rz, omega, curDt);
    }
    deltaQ.setFromEuler(euler.set(x, y, z, order));
    part.bone.quaternion.copy(part.rest).multiply(deltaQ);
  }

  function getWorldCorePos(out) {
    const target = out || new THREE.Vector3();
    boss.root.updateMatrixWorld(true);
    return coreAnchor.getWorldPosition(target);
  }

  function getSwordTipWorldPos(outVec) {
    const target = outVec || new THREE.Vector3();
    boss.root.updateMatrixWorld(true);
    return greatsword.tipAnchor.getWorldPosition(target);
  }

  function getSwordBaseWorldPos(outVec) {
    const target = outVec || new THREE.Vector3();
    boss.root.updateMatrixWorld(true);
    return greatsword.baseAnchor.getWorldPosition(target);
  }

  function getSlashIntensity() {
    return clamp(liveSlashIntensity, 0, 1);
  }

  function clearAttackFX() {
    beamConduit.visible = false;
    cannonFlare = 0;
    slamFlash = 0;
    liveSlashIntensity = 0;
    snapSpring(spSlashIntensity, 0);
    bladeRibbon.reset();
  }

  /* ===== SMOOTH 20-BONE GREATSWORD CHOREOGRAPHY + SPRING SMOOTHING + FLOOR-PINNING ===== */
  function update(dt, t = 0, initial = false) {
    if (disposed) return;
    if (!initial && (!Number.isFinite(dt) || dt <= 0)) return;

    const safeDt = initial ? 0 : clamp(dt, 0, 0.1);
    curDt = safeDt;
    curInitial = initial;

    const kSlow = initial ? 1 : 1 - Math.exp(-safeDt * 7.5);
    const kFast = initial ? 1 : 1 - Math.exp(-safeDt * 16.0);

    const bx = boss.pos ? finite(boss.pos.x, 0) : 0;
    const by = boss.pos ? finite(boss.pos.y, 0) : 0;
    const bz = boss.pos ? finite(boss.pos.z, 0) : 0;
    const dx = initial ? 0 : bx - lastPos.x;
    const dz = initial ? 0 : bz - lastPos.z;
    const dMove = initial ? 0 : Math.hypot(dx, dz);
    lastPos.set(bx, by, bz);

    const curYaw = finite(boss.yaw, boss.root ? finite(boss.root.rotation.y, 0) : 0);
    const dYaw = initial ? 0 : angDiff(curYaw, lastYaw);
    lastYaw = curYaw;

    const phase = finite(boss.phase, 1);
    const isP2 = phase >= 2;
    const state = boss.state || 'idle';
    const attackId = state === 'attack' ? (boss.attackId || '') : '';
    const st = finite(boss.stateT, 0);
    const stagT = finite(boss.staggeredT, 0);
    const dying = finite(boss.dying, 0);
    const rawHurt = clamp(finite(boss.hurt, 0), 0, 1);

    const isDead = dying > 0 || state === 'dead' || !!boss.dead;
    const isStaggered = !isDead && (stagT > 0 || state === 'staggered');
    const isPhaseShift = !isDead && state === 'phase_shift';
    const isSlam = !isDead && attackId === 'triple_slam';
    const isBeam = !isDead && attackId === 'solar_beam';
    const isBarrage = !isDead && attackId === 'boulder_barrage';
    const isCross = !isDead && attackId === 'solar_cross';

    // Shared Smooth-Locomotion Contract (with smooth fallback for unit tests)
    const hasLoco = finite(boss.locoVersion, 0) >= 1;
    const refMaxSpd = Math.max(0.5, finite(boss.maxSpeed, 4.4));
    let moveSpeed = 0;
    let speedNorm = 0;
    let vFwd = 0;
    let vRight = 0;
    let turnLead = 0;
    let lungeFactor = 0;
    let castCharge = 0;

    if (initial || isDead) {
      fbSpeed = 0;
      fbVFwd = 0;
      fbVRight = 0;
      fbYawVel = 0;
    } else {
      const invDt = 1 / Math.max(safeDt, 1e-4);
      const isJump = dMove > 2.6;
      const rawSpd = isJump ? 0 : Math.min(dMove * invDt, 20);
      const fwdX = Math.sin(curYaw);
      const fwdZ = Math.cos(curYaw);
      const rightX = Math.cos(curYaw);
      const rightZ = -Math.sin(curYaw);
      const rawVFwd = isJump ? 0 : clamp((dx * fwdX + dz * fwdZ) * invDt, -20, 20);
      const rawVRight = isJump ? 0 : clamp((dx * rightX + dz * rightZ) * invDt, -20, 20);
      const rawYawV = clamp(dYaw * invDt, -12, 12);
      const kFb = 1 - Math.exp(-safeDt * 11.0);
      fbSpeed += (rawSpd - fbSpeed) * kFb;
      fbVFwd += (rawVFwd - fbVFwd) * kFb;
      fbVRight += (rawVRight - fbVRight) * kFb;
      fbYawVel += (rawYawV - fbYawVel) * kFb;

      if (hasLoco) {
        const locoSpd = Math.max(0, finite(boss.moveSpeed, 0));
        const usePosFallback = locoSpd < 0.02 && fbSpeed > 0.15;
        moveSpeed = usePosFallback ? fbSpeed : locoSpd;
        speedNorm = usePosFallback
          ? clamp(fbSpeed / refMaxSpd, 0, 1.5)
          : clamp(finite(boss.speedNorm, locoSpd / refMaxSpd), 0, 1.5);
        vFwd = usePosFallback ? fbVFwd : finite(boss.vFwd, 0);
        vRight = usePosFallback ? fbVRight : finite(boss.vRight, 0);
        const locoYawVel = finite(boss.yawVel, 0);
        const useYawFallback = Math.abs(locoYawVel) < 1e-4 && Math.abs(fbYawVel) > 0.08;
        turnLead = useYawFallback
          ? clamp(fbYawVel * 0.24, -1, 1)
          : clamp(finite(boss.turnLead, locoYawVel * 0.24), -1, 1);
        lungeFactor = clamp(finite(boss.lungeFactor, 0), 0, 1);
        castCharge = clamp(finite(boss.castCharge, 0), 0, 1);
      } else {
        moveSpeed = fbSpeed;
        speedNorm = clamp(fbSpeed / refMaxSpd, 0, 1.5);
        vFwd = fbVFwd;
        vRight = fbVRight;
        turnLead = clamp(fbYawVel * 0.24, -1, 1);
      }
    }

    const smoothStrafe = initial
      ? snapSpring(spStrafe, 0)
      : springDamp(spStrafe, isDead ? 0 : clamp(vRight / refMaxSpd, -1, 1), 11.0, safeDt);
    const smoothTurnLead = initial
      ? snapSpring(spTurnLead, 0)
      : springDamp(spTurnLead, isDead ? 0 : turnLead * (1 - crossWeight * 0.75), 11.5, safeDt);
    const smoothLunge = initial
      ? snapSpring(spLunge, 0)
      : springDamp(spLunge, isDead ? 0 : lungeFactor, 16.0, safeDt);

    rage += ((isP2 ? 1 : 0) - rage) * (initial ? 1 : 1 - Math.exp(-safeDt * 3.5));
    hurtWeight += ((isDead ? 0 : rawHurt) - hurtWeight) * kFast;

    slamWeight += ((isSlam ? 1 : 0) - slamWeight) * kFast;
    beamWeight += ((isBeam ? 1 : 0) - beamWeight) * kFast;
    crossWeight += ((isCross ? 1 : 0) - crossWeight) * kFast;
    barrageWeight += ((isBarrage ? 1 : 0) - barrageWeight) * kFast;
    roarWeight += ((isPhaseShift ? 1 : 0) - roarWeight) * kSlow;
    staggerWeight += ((isStaggered ? 1 : 0) - staggerWeight) * kSlow;

    const targetWalk = isDead
      ? 0
      : clamp(speedNorm + smoothLunge * 0.45, 0, 1.35) * (1 - staggerWeight * 0.85);
    const walkWeight = initial
      ? snapSpring(spWalk, targetWalk)
      : springDamp(spWalk, targetWalk, 11.0, safeDt);

    if (!initial && !isDead) {
      if (speedNorm >= 0.08 || smoothLunge > 0.12) {
        const strideSpd = Math.max(moveSpeed, smoothLunge * 3.2);
        const dirSign = vFwd < -0.30 && Math.abs(vFwd) > Math.abs(vRight) * 0.7 ? -1 : 1;
        stridePhase += dirSign * (strideSpd * safeDt / 7.4) * (Math.PI * 2);
      } else {
        const neutralPhase = Math.round(stridePhase / Math.PI) * Math.PI;
        stridePhase += (neutralPhase - stridePhase) * (1 - Math.exp(-safeDt * 9.0));
      }
    }

    // 2.6s kneel-collapse death progress
    const targetDeathP = isDead ? (dying > 0 ? clamp(1 - dying / 2.6, 0, 1) : 1) : 0;
    if (initial) {
      deathP = targetDeathP;
    } else if (isDead) {
      deathP += (targetDeathP - deathP) * (1 - Math.exp(-safeDt * 14.0));
    } else {
      deathP = 0;
    }

    const aliveFactor = 1 - smoothstep(0.0, 0.25, deathP);
    clock += safeDt * (1.55 + rage * 0.55) * (0.25 + 0.75 * aliveFactor);
    const breath = Math.sin(clock) * aliveFactor;

    /* ============================================================================
     * MOVIE-GRADE GREATSWORD ATTACK CHOREOGRAPHY SIGNALS (SYNCED TO bosses.js)
     * ============================================================================ */
    let rawSlashInt = 0;
    let rawCannonKick = 0;

    // --- 1) TRIPLE SLAM (3-Hit Colossal Greatsword Cleave Combo: 0.65, +stepDur, +2*stepDur) ---
    let tsChestRy = 0, tsChestRx = 0, tsPelvisRy = 0, tsCrouch = 0;
    let tsRShRx = 0, tsRShRy = 0, tsRShRz = 0, tsRElRx = 0, tsRWrRx = 0, tsRWrRy = 0, tsRWrRz = 0;
    let tsLShRx = 0, tsLShRy = 0, tsLShRz = 0, tsLElRx = 0;
    let slamImpactGlow = 0;

    if (isSlam) {
      const stepDur = isP2 ? 0.68 : 0.78;
      const t0 = 0.65;
      const t1 = t0 + stepDur;
      const t2 = t0 + 2 * stepDur;

      // Beat 0 (t0 = 0.65): Deep torso-coiled Right Forehand Diagonal Greatsword Slash
      const b0Wind = smoothstep(0.04, 0.42, st) * (1 - smoothstep(t0 - 0.16, t0 + 0.02, st));
      const b0Cut = smoothstep(t0 - 0.18, t0 + 0.04, st) * (1 - smoothstep(t0 + 0.22, t1 - 0.24, st));

      // Beat 1 (t1): Sweeping Reverse Backhand Horizontal Greatsword Cleave (flows out of Beat 0!)
      const b1Coil = smoothstep(t0 + 0.16, t1 - 0.22, st) * (1 - smoothstep(t1 - 0.14, t1 + 0.02, st));
      const b1Cut = smoothstep(t1 - 0.16, t1 + 0.06, st) * (1 - smoothstep(t1 + 0.24, t2 - 0.26, st));

      // Beat 2 (t2): Heroic Two-Handed Sky-High Overhead Execution Slam
      const b2Hoist = smoothstep(t1 + 0.18, t2 - 0.20, st) * (1 - smoothstep(t2 - 0.14, t2 + 0.02, st));
      const b2Slam = smoothstep(t2 - 0.15, t2 + 0.05, st) * (1 - smoothstep(t2 + 0.44, t2 + 0.72, st));

      // Torso kinetic chain lead (hips & chest coil deep then snap)
      tsPelvisRy = -0.30 * b0Wind + 0.34 * b0Cut + 0.36 * b1Coil - 0.40 * b1Cut - 0.10 * b2Hoist + 0.12 * b2Slam;
      tsChestRy  = -0.72 * b0Wind + 0.66 * b0Cut + 0.78 * b1Coil - 0.80 * b1Cut - 0.14 * b2Hoist + 0.16 * b2Slam;
      tsChestRx  = -0.18 * b0Wind + 0.26 * b0Cut + 0.18 * b1Coil + 0.12 * b1Cut - 0.34 * b2Hoist + 0.46 * b2Slam;
      tsCrouch   = 0.12 * b0Wind + 0.28 * b0Cut + 0.24 * b1Coil + 0.24 * b1Cut + 0.04 * b2Hoist + 0.44 * b2Slam;

      // Right greatsword arm (forehand diagonal -> reverse horizontal backhand -> sky-high execution smash)
      tsRShRx = -1.78 * b0Wind - 0.34 * b0Cut - 0.54 * b1Coil - 0.42 * b1Cut - 2.42 * b2Hoist - 0.14 * b2Slam;
      tsRShRy = -0.46 * b0Wind + 0.74 * b0Cut + 0.76 * b1Coil - 0.76 * b1Cut - 0.10 * b2Hoist + 0.14 * b2Slam;
      tsRShRz = -0.96 * b0Wind + 0.48 * b0Cut + 0.52 * b1Coil - 1.24 * b1Cut - 0.20 * b2Hoist + 0.14 * b2Slam;
      tsRElRx = -0.58 * b0Wind - 0.22 * b0Cut - 0.44 * b1Coil - 0.18 * b1Cut - 0.34 * b2Hoist - 0.18 * b2Slam;
      tsRWrRx = -0.26 * b0Wind + 0.62 * b0Cut + 0.68 * b1Coil + 0.72 * b1Cut - 0.38 * b2Hoist + 0.42 * b2Slam;
      tsRWrRy = -0.18 * b0Wind + 0.36 * b0Cut + 0.34 * b1Coil - 0.48 * b1Cut;
      tsRWrRz = -0.34 * b0Wind + 0.44 * b0Cut + 1.04 * b1Coil - 0.88 * b1Cut;

      // Left arm counter-balance on Beats 0-1, then rises to join overhead Two-Handed Execution Slam on Beat 2!
      tsLShRx = -0.78 * b0Wind + 0.44 * b0Cut + 0.32 * b1Coil - 0.76 * b1Cut - 2.24 * b2Hoist + 0.10 * b2Slam;
      tsLShRy = -0.28 * b0Wind + 0.34 * b0Cut + 0.26 * b1Coil - 0.36 * b1Cut - 0.56 * b2Hoist - 0.46 * b2Slam;
      tsLShRz =  0.46 * b0Wind + 0.74 * b0Cut + 0.52 * b1Coil + 0.88 * b1Cut - 0.42 * b2Hoist - 0.38 * b2Slam;
      tsLElRx = -0.56 * b0Wind - 0.30 * b0Cut - 0.46 * b1Coil - 0.28 * b1Cut - 0.44 * b2Hoist - 0.26 * b2Slam;

      const s0 = gaussian(st, t0 - 0.04, 0.15);
      const s1 = gaussian(st, t1 - 0.04, 0.15);
      const s2 = gaussian(st, t2 - 0.03, 0.17) * 1.15;
      slamImpactGlow = clamp(s0 + s1 + s2, 0, 1.25);
      rawSlashInt = Math.max(rawSlashInt, clamp(s0 * 1.05 + s1 * 1.08 + s2 * 1.15, 0, 1));
      rawCannonKick = Math.max(rawCannonKick, clamp(s0 * 0.7 + s1 * 0.75 + s2 * 1.0, 0, 1));
    }
    slamFlash += (slamImpactGlow - slamFlash) * kFast;

    // --- 2) SOLAR BEAM (0..0.95s Sword Channeling -> 0.95..3.25s 140° Horizontal Sword Arc Sweep!) ---
    let sbCharge = 0, sbSweep = 0, sbSweepArc = 0;
    if (isBeam) {
      sbCharge = smoothstep(0.0, 0.22, st) * (1 - smoothstep(0.86, 1.04, st));
      sbSweep = smoothstep(0.88, 1.04, st) * (1 - smoothstep(3.16, 3.40, st));
      // Smooth 140° continuous horizontal sweep (-1 -> +1)
      sbSweepArc = lerp(-1, 1, smoothstep(0.95, 3.18, st));
      rawSlashInt = Math.max(rawSlashInt, clamp(sbCharge * 0.42 + sbSweep * 0.92, 0, 1));
      rawCannonKick = Math.max(rawCannonKick, sbSweep * 0.55);
    }

    // --- 3) BOULDER BARRAGE (0.45 + k*0.30s: Alternating Sky-Cleaving Sword Wave Barrage!) ---
    let bbTwist = 0, bbRShRx = 0, bbRShRy = 0, bbRShRz = 0, bbRElRx = 0, bbRWrRx = 0, bbRWrRz = 0;
    let bbPulse = 0;
    if (isBarrage) {
      const count = isP2 ? 8 : 5;
      for (let k = 0; k < count; k++) {
        const hitT = 0.45 + k * 0.30;
        const pre = gaussian(st, hitT - 0.12, 0.09);
        const cut = gaussian(st, hitT + 0.02, 0.09);
        bbPulse += cut;
        if (k % 2 === 0) {
          // Rising Right-to-Left Sky-Cleaving Arc
          bbTwist += -0.42 * pre + 0.58 * cut;
          bbRShRx += -0.68 * pre - 1.98 * cut;
          bbRShRy += -0.35 * pre + 0.56 * cut;
          bbRShRz += -0.78 * pre + 0.32 * cut;
          bbRElRx += -0.52 * pre - 0.16 * cut;
          bbRWrRx +=  0.22 * pre - 0.38 * cut;
          bbRWrRz += -0.42 * pre + 0.46 * cut;
        } else {
          // Sweeping Diagonal Left-to-Right Starstone Slash
          bbTwist +=  0.48 * pre - 0.56 * cut;
          bbRShRx += -1.85 * pre - 0.72 * cut;
          bbRShRy +=  0.48 * pre - 0.56 * cut;
          bbRShRz +=  0.34 * pre - 1.04 * cut;
          bbRElRx += -0.44 * pre - 0.14 * cut;
          bbRWrRx += -0.24 * pre + 0.38 * cut;
          bbRWrRz +=  0.54 * pre - 0.62 * cut;
        }
      }
      bbTwist = clamp(bbTwist, -0.72, 0.72);
      bbRShRx = clamp(bbRShRx, -2.18, 0.45);
      bbRShRy = clamp(bbRShRy, -0.75, 0.75);
      bbRShRz = clamp(bbRShRz, -1.16, 0.56);
      bbRElRx = clamp(bbRElRx, -0.72, 0.15);
      bbRWrRx = clamp(bbRWrRx, -0.52, 0.58);
      bbRWrRz = clamp(bbRWrRz, -0.82, 0.78);
      bbPulse = clamp(bbPulse, 0, 1.15);
      rawSlashInt = Math.max(rawSlashInt, clamp(0.28 + bbPulse * 0.85, 0, 1));
      rawCannonKick = Math.max(rawCannonKick, clamp(bbPulse * 0.85, 0, 1));
    }

    // --- 4) SOLAR CROSS (0..1.05s Dramatic X-Cleave Charge -> 1.05..4.55s Extended Solar Sword Whirlwind!) ---
    let scX1 = 0, scX2 = 0, scSpin = 0;
    if (isCross) {
      // Stroke 1: high diagonal slash during 0.12..0.52s
      scX1 = gaussian(st, 0.36, 0.15);
      // Stroke 2: sweeping horizontal cross-cleave during 0.55..1.00s
      scX2 = gaussian(st, 0.80, 0.16);
      // Cyclone spin hold during 1.02..4.60s
      scSpin = smoothstep(0.95, 1.16, st) * (1 - smoothstep(4.52, 4.90, st));
      rawSlashInt = Math.max(rawSlashInt, clamp(scX1 * 1.05 + scX2 * 1.10 + scSpin * 0.96, 0, 1));
      rawCannonKick = Math.max(rawCannonKick, clamp(scX2 * 0.7 + scSpin * 0.65, 0, 1));
    }

    // --- 5) PHASE SHIFT (0..1.25s deep coil -> heroic greatsword skyward overdrive roar) ---
    let rawPsCoil = 0;
    let rawPsRoar = 0;
    if (isPhaseShift) {
      rawPsCoil = gaussian(st, 0.24, 0.18);
      rawPsRoar = smoothstep(0.32, 0.58, st) * (1 - smoothstep(0.98, 1.25, st));
      rawSlashInt = Math.max(rawSlashInt, rawPsRoar * 0.62);
    }
    psCoilS += (rawPsCoil - psCoilS) * kFast;
    psRoarS += (rawPsRoar - psRoarS) * kSlow;
    const psCoil = psCoilS;
    const psRoar = psRoarS;

    // Smooth slash intensity & cannon recoil via critically-damped springs
    liveSlashIntensity = initial
      ? snapSpring(spSlashIntensity, isDead ? 0 : rawSlashInt)
      : clamp(springDamp(spSlashIntensity, isDead ? 0 : rawSlashInt, 20.0, safeDt), 0, 1);
    const cannonRecoil = initial
      ? snapSpring(spCannonRecoil, 0)
      : springDamp(spCannonRecoil, isDead ? 0 : rawCannonKick, 18.0, safeDt);

    // Combined overdrive energy & beam tremor
    const beamActive = isBeam && st >= 0.88 && st <= 3.25;
    const crossActive = isCross && st >= 0.98 && st <= 4.75;
    const anyBeamFire = beamActive || crossActive;
    const overdrive = clamp(
      beamWeight * 0.9 + crossWeight * 1.15 + psRoar * 1.05 + barrageWeight * 0.65 + liveSlashIntensity * 0.45 + castCharge * 0.25,
      0,
      1.25
    );
    const tremor = anyBeamFire ? Math.sin((Number.isFinite(t) ? t : clock) * 26) * 0.020 : 0;

    // Stride & Weight-Transfer signals
    const walkVis = clamp(walkWeight, 0, 1.22);
    const stepSin = Math.sin(stridePhase) * walkVis;
    const liftL = Math.max(0, Math.cos(stridePhase)) * walkVis;
    const liftR = Math.max(0, -Math.cos(stridePhase)) * walkVis;
    const footStrikeBounce = Math.abs(Math.cos(stridePhase)) * walkVis;
    const heavyBob = Math.abs(stepSin) * 0.036 * walkVis;
    const turnBank = smoothTurnLead;
    const strafeLean = smoothStrafe;

    // Crouch envelope (critically-damped!)
    const targetCrouch = isDead
      ? 0
      : clamp(
          0.06 +
          0.09 * walkVis +
          heavyBob +
          0.18 * beamWeight +
          0.16 * crossWeight +
          0.14 * barrageWeight +
          0.42 * staggerWeight +
          0.44 * psCoil -
          0.05 * psRoar +
          tsCrouch,
          0.02,
          0.56
        );
    const crouch = initial
      ? snapSpring(spCrouch, targetCrouch)
      : springDamp(spCrouch, targetCrouch, 14.0, safeDt);

    const dStage1 = smoothstep(0.0, 0.55, deathP);
    const dStage2 = smoothstep(0.30, 0.96, deathP);

    // Dynamic spring omega: snappier during active sword slashes, weighty & silky during idle/stride
    const attackAct = clamp(slamWeight + beamWeight + crossWeight + barrageWeight, 0, 1);
    const omegaBody = 13.5 + 8.5 * attackAct;
    const omegaWeapon = 15.0 + 13.0 * attackAct;
    const omegaLegs = 14.5 + 4.0 * walkVis;

    /* === 1. ROOT & PELVIS === */
    poseSpring(rigBones.root, 0, 0, 0, omegaBody, 'YXZ');

    const beamPelvisRy = beamWeight * (-0.18 * sbCharge + 0.08 * sbSweep);
    const crossPelvisRy = crossWeight * (-0.28 * scX1 + 0.36 * scX2 + 0.14 * scSpin);
    const barragePelvisRy = barrageWeight * (bbTwist * 0.38);

    const pelvisRx = isDead
      ? 0.08 * dStage2
      : 0.05 * walkVis + 0.09 * smoothLunge + 0.14 * staggerWeight + 0.16 * psCoil +
        tsCrouch * 0.28 - 0.05 * overdrive;
    const pelvisRy = isDead
      ? 0.10 * dStage2
      : stepSin * 0.13 + strafeLean * 0.12 + tsPelvisRy + beamPelvisRy + crossPelvisRy + barragePelvisRy;
    const pelvisRz = isDead
      ? -0.06 * dStage2
      : -stepSin * 0.085 - turnBank * 0.075 - strafeLean * 0.08 + staggerWeight * 0.06 * Math.sin(clock * 2.1);
    poseSpring(rigBones.pelvis, pelvisRx, pelvisRy, pelvisRz, omegaBody, 'YXZ');

    /* === 2. SPINE & CHEST === */
    const beamChestRy = beamWeight * (-0.30 * sbCharge + 0.04 * sbSweep);
    const crossChestRy = crossWeight * (-0.54 * scX1 + 0.66 * scX2 + 0.24 * scSpin);
    const barrageChestRy = barrageWeight * bbTwist;

    const spineRx = isDead
      ? 0.56 * dStage2
      : 0.02 + 0.018 * breath + 0.07 * walkVis + 0.26 * staggerWeight + 0.24 * psCoil -
        0.14 * psRoar - 0.06 * beamWeight - 0.08 * crossWeight - 0.04 * barrageWeight + tsChestRx * 0.42;
    const spineRy = isDead
      ? 0.06 * dStage2
      : -stepSin * 0.08 + turnBank * 0.10 + (tsChestRy + beamChestRy + crossChestRy + barrageChestRy) * 0.38;
    const spineRz = isDead
      ? -0.06 * dStage2
      : stepSin * 0.05 - turnBank * 0.075 - strafeLean * 0.065 + staggerWeight * 0.08 + 0.08 * scSpin;
    poseSpring(rigBones.spine, spineRx, spineRy, spineRz, omegaBody, 'YXZ');

    const chestRx = isDead
      ? 0.64 * dStage2
      : -0.02 - 0.024 * breath + 0.05 * walkVis + 0.34 * staggerWeight + 0.28 * psCoil -
        0.24 * psRoar - 0.10 * beamWeight - 0.12 * crossWeight - 0.06 * barrageWeight +
        tsChestRx * 0.64 + 0.14 * scX1 - 0.10 * hurtWeight + tremor;
    const chestRy = isDead
      ? -0.06 * dStage2
      : -0.14 * (1 - attackAct) - stepSin * 0.16 + turnBank * 0.16 +
        (tsChestRy + beamChestRy + crossChestRy + barrageChestRy) * 0.66;
    const chestRz = isDead
      ? 0.04 * dStage2
      : stepSin * 0.06 - turnBank * 0.08 - strafeLean * 0.05 + 0.09 * scSpin;
    poseSpring(rigBones.chest, chestRx, chestRy, chestRz, omegaBody, 'YXZ');

    /* === 3. NECK & HEAD (ACTIVE TARGET GAZE LOCK DURING TORSO COILS!) === */
    const totalUpperYaw = (tsChestRy + beamChestRy + crossChestRy + barrageChestRy);
    const neckRx = isDead
      ? 0.36 * dStage2
      : 0.03 + 0.24 * staggerWeight + 0.16 * psCoil - 0.18 * psRoar - 0.06 * beamWeight - 0.08 * crossWeight;
    const neckRy = isDead ? 0 : turnBank * 0.12 - totalUpperYaw * 0.28;
    poseSpring(rigBones.neck, neckRx, neckRy, -turnBank * 0.03, omegaBody, 'YXZ');

    const idleScanY = (1 - clamp(walkVis + overdrive + staggerWeight + slamWeight + roarWeight, 0, 1)) * 0.14 * Math.sin(clock * 0.48);
    const headRx = isDead
      ? 0.42 * dStage2
      : 0.04 + 0.02 * breath + 0.28 * staggerWeight + 0.16 * psCoil - 0.22 * psRoar -
        0.06 * beamWeight - 0.10 * crossWeight - 0.08 * hurtWeight - tsChestRx * 0.28;
    const headRy = isDead
      ? 0.12 * dStage2
      : idleScanY - totalUpperYaw * 0.52 + turnBank * 0.28 + staggerWeight * 0.12 * Math.sin(clock * 1.4);
    const headRz = isDead ? -0.14 * dStage2 : -turnBank * 0.05 + staggerWeight * 0.12;
    poseSpring(rigBones.head, headRx, headRy, headRz, omegaBody, 'YXZ');

    /* === 4. RIGHT SWORD ARM (WIELDS 6.4m COLOSSAL SOLAR-PLASMA GREATSWORD!) === */
    let rShRx, rShRy, rShRz, rElRx, rElRy, rElRz, rWrRx, rWrRy, rWrRz;
    if (isDead) {
      // Greatsword planted heavily forward-right as Titan collapses to one knee
      rShRx = -0.64 * dStage2;
      rShRy = -0.18 * dStage2;
      rShRz = -0.26 - 0.32 * dStage2;
      rElRx = -0.44 - 0.24 * dStage2;
      rElRy = 0;
      rElRz = -0.06 * dStage2;
      rWrRx = 0.48 * dStage2;
      rWrRy = -0.12;
      rWrRz = 0;
    } else {
      // Heroic Colossal Greatsword Guard (blade elevated diagonally forward-up ~55deg, NEVER clips floor!)
      // During stride, sweeps smoothly to armored battle-carry on right flank
      const strideSwingR = -stepSin * 0.20;
      rShRx = lerp(-0.34, -0.12 + strideSwingR, walkVis * 0.65) + 0.025 * breath;
      rShRy = lerp(-0.14, -0.24, walkVis * 0.65);
      rShRz = lerp(-0.24, -0.34, walkVis * 0.65) - 0.02 * breath;
      rElRx = lerp(-0.46, -0.36, walkVis * 0.65) - 0.025 * breath;
      rElRy = 0;
      rElRz = -0.04;
      rWrRx = lerp(-0.12, 0.06, walkVis * 0.65) + 0.02 * Math.sin(clock * 1.1);
      rWrRy = -0.06;
      rWrRz = -0.08;

      // 1) Triple Slam: 3-Hit Greatsword Cleave Combo
      if (slamWeight > 0.001) {
        rShRx = lerp(rShRx, tsRShRx, slamWeight);
        rShRy = lerp(rShRy, tsRShRy, slamWeight);
        rShRz = lerp(rShRz, tsRShRz, slamWeight);
        rElRx = lerp(rElRx, tsRElRx, slamWeight);
        rWrRx = lerp(rWrRx, tsRWrRx, slamWeight);
        rWrRy = lerp(rWrRy, tsRWrRy, slamWeight);
        rWrRz = lerp(rWrRz, tsRWrRz, slamWeight);
      }

      // 2) Solar Beam: 0..0.95s horizontal channel -> 0.95..3.25s forward-leveled greatsword laser projection!
      //    Blade points DEAD FORWARD (+Z) horizontally at y ~ 6.2-6.5m so the sweeping solar beam blasts straight from the sword tip!
      if (beamWeight > 0.001) {
        const bShRx = (-0.72 * sbCharge) + (-0.68 + tremor * 0.6) * sbSweep;
        const bShRy = (-0.16 * sbCharge) + (0.14) * sbSweep;
        const bShRz = (-0.22 * sbCharge) + (0.24) * sbSweep;
        const bElRx = (-0.40 * sbCharge) + (-0.26) * sbSweep;
        const bWrRx = (1.32 * sbCharge) + (1.60) * sbSweep;
        const bWrRy = (-0.22 * sbCharge) + (-0.42) * sbSweep;
        const bWrRz = (-0.36 * sbCharge) + (-0.12) * sbSweep;
        rShRx = lerp(rShRx, bShRx, beamWeight);
        rShRy = lerp(rShRy, bShRy, beamWeight);
        rShRz = lerp(rShRz, bShRz, beamWeight);
        rElRx = lerp(rElRx, bElRx, beamWeight);
        rWrRx = lerp(rWrRx, bWrRx, beamWeight);
        rWrRy = lerp(rWrRy, bWrRy, beamWeight);
        rWrRz = lerp(rWrRz, bWrRz, beamWeight);
      }

      // 3) Boulder Barrage: Alternating Sky-Cleaving Sword Wave Barrage
      if (barrageWeight > 0.001) {
        rShRx = lerp(rShRx, -1.25 + bbRShRx * 0.65, barrageWeight);
        rShRy = lerp(rShRy, bbRShRy, barrageWeight);
        rShRz = lerp(rShRz, -0.45 + bbRShRz * 0.72, barrageWeight);
        rElRx = lerp(rElRx, -0.30 + bbRElRx * 0.55, barrageWeight);
        rWrRx = lerp(rWrRx, bbRWrRx, barrageWeight);
        rWrRz = lerp(rWrRz, bbRWrRz, barrageWeight);
      }

      // 4) Solar Cross: X-Cleave during charge -> Extended Horizontal Solar Sword Whirlwind (~6.2-7.5m cyclone plane)!
      if (crossWeight > 0.001) {
        const xBlend = clamp(scX1 + scX2, 0, 1);
        const cIdle = 1 - clamp(xBlend + scSpin, 0, 1);
        const cShRx = -1.62 * scX1 - 0.42 * scX2 + (-0.12 + tremor * 1.2) * scSpin + (-0.42) * cIdle;
        const cShRy =  0.64 * scX1 - 0.68 * scX2 + (-0.16) * scSpin;
        const cShRz =  0.42 * scX1 - 1.24 * scX2 + (-1.40) * scSpin - 0.40 * cIdle;
        const cElRx = -0.26 * scX1 - 0.18 * scX2 + (-0.10) * scSpin;
        const cWrRx =  0.54 * scX1 + 0.78 * scX2 + (0.76) * scSpin;
        const cWrRz =  0.52 * scX1 - 1.02 * scX2 + (-1.12) * scSpin;
        rShRx = lerp(rShRx, cShRx, crossWeight);
        rShRy = lerp(rShRy, cShRy, crossWeight);
        rShRz = lerp(rShRz, cShRz, crossWeight);
        rElRx = lerp(rElRx, cElRx, crossWeight);
        rWrRx = lerp(rWrRx, cWrRx, crossWeight);
        rWrRz = lerp(rWrRz, cWrRz, crossWeight);
      }

      // 5) Phase Shift: coil blade low -> skyward greatsword overdrive salute!
      if (psCoil > 0.001 || psRoar > 0.001) {
        rShRx += -0.42 * psCoil - 1.56 * psRoar;
        rShRz +=  0.14 * psCoil - 0.58 * psRoar;
        rElRx += -0.68 * psCoil + 0.14 * psRoar;
        rWrRx +=  0.18 * psCoil - 0.24 * psRoar;
      }

      // 6) Staggered: greatsword arm drooping heavily in recoil
      if (staggerWeight > 0.001) {
        rShRx = lerp(rShRx, 0.16 + 0.04 * Math.sin(clock * 2.4), staggerWeight);
        rShRz = lerp(rShRz, -0.22, staggerWeight);
        rElRx = lerp(rElRx, -0.22, staggerWeight);
        rWrRx = lerp(rWrRx, 0.36, staggerWeight);
      }
    }
    poseSpring(rigBones.shoulder_R, rShRx, rShRy, rShRz, omegaWeapon, 'XZY');
    poseSpring(rigBones.elbow_R, rElRx, rElRy, rElRz, omegaWeapon, 'XZY');
    poseSpring(rigBones.wrist_R, rWrRx, rWrRy, rWrRz, omegaWeapon, 'XZY');

    /* === 5. LEFT ARM (CHANNELING PALM, TWO-HANDED EXECUTION SUPPORT, COUNTER-BALANCE) === */
    let lShRx, lShRy, lShRz, lElRx, lElRy, lElRz, lWrRx, lWrRy, lWrRz;
    if (isDead) {
      lShRx = -0.92 * dStage2;
      lShRy = 0.18 * dStage2;
      lShRz = 0.28 + 0.38 * dStage2;
      lElRx = -0.62 - 0.30 * dStage2;
      lElRy = 0;
      lElRz = 0.06 * dStage2;
      lWrRx = -0.28 * dStage2;
      lWrRy = 0.12;
      lWrRz = 0;
    } else {
      const walkArmL = stepSin * 0.38;
      lShRx = -0.18 + walkArmL + 0.03 * breath;
      lShRy = 0.10;
      lShRz = 0.20 + 0.07 * walkVis + 0.02 * breath;
      lElRx = -0.32 - Math.max(0, -walkArmL) * 0.32 - 0.03 * breath;
      lElRy = 0;
      lElRz = 0.04;
      lWrRx = -0.08;
      lWrRy = 0.08;
      lWrRz = 0;

      // 1) Triple Slam: dynamic counter-balance on Beats 0-1, TWO-HANDED grip support on Beat 2!
      if (slamWeight > 0.001) {
        lShRx = lerp(lShRx, tsLShRx, slamWeight);
        lShRy = lerp(lShRy, tsLShRy, slamWeight);
        lShRz = lerp(lShRz, tsLShRz, slamWeight);
        lElRx = lerp(lElRx, tsLElRx, slamWeight);
      }

      // 2) Solar Beam: left arm channels solar plasma into the forward greatsword crossguard during charge & sweep!
      if (beamWeight > 0.001) {
        const lbShRx = (-0.88 * sbCharge) + (-0.86 + tremor * 0.6) * sbSweep;
        const lbShRy = (-0.42 * sbCharge) + (-0.48) * sbSweep;
        const lbShRz = (-0.28 * sbCharge) + (-0.32) * sbSweep;
        const lbElRx = (-0.54 * sbCharge) + (-0.42) * sbSweep;
        lShRx = lerp(lShRx, lbShRx, beamWeight);
        lShRy = lerp(lShRy, lbShRy, beamWeight);
        lShRz = lerp(lShRz, lbShRz, beamWeight);
        lElRx = lerp(lElRx, lbElRx, beamWeight);
      }

      // 3) Boulder Barrage: dramatic sky-channeling left arm counter-balance
      if (barrageWeight > 0.001) {
        lShRx = lerp(lShRx, -1.35 + bbTwist * 0.45, barrageWeight);
        lShRz = lerp(lShRz, 0.72 + bbPulse * 0.18, barrageWeight);
        lElRx = lerp(lElRx, -0.34, barrageWeight);
      }

      // 4) Solar Cross: flares wide opposite the extended horizontal greatsword for cyclone poise!
      if (crossWeight > 0.001) {
        lShRx = lerp(lShRx, -0.18 + tremor * 1.4, crossWeight);
        lShRz = lerp(lShRz, 1.22, crossWeight);
        lShRy = lerp(lShRy, 0.26, crossWeight);
        lElRx = lerp(lElRx, -0.16, crossWeight);
      }

      // 5) Phase Shift
      if (psCoil > 0.001 || psRoar > 0.001) {
        lShRx += -0.68 * psCoil + 0.40 * psRoar;
        lShRz += -0.08 * psCoil + 0.96 * psRoar;
        lElRx += -0.82 * psCoil + 0.10 * psRoar;
      }

      // 6) Staggered
      if (staggerWeight > 0.001) {
        lShRx = lerp(lShRx, 0.26 + 0.04 * Math.sin(clock * 2.4 + 1), staggerWeight);
        lShRz = lerp(lShRz, 0.14, staggerWeight);
        lElRx = lerp(lElRx, -0.24, staggerWeight);
      }
    }
    poseSpring(rigBones.shoulder_L, lShRx, lShRy, lShRz, omegaWeapon, 'XZY');
    poseSpring(rigBones.elbow_L, lElRx, lElRy, lElRz, omegaWeapon, 'XZY');
    poseSpring(rigBones.wrist_L, lWrRx, lWrRy, lWrRz, omegaWeapon, 'XZY');

    /* === 6. 4 SHOULDER CANNONS (DYNAMIC RECOIL ON FOOTSTEPS & SWORD SLASHES!) === */
    const cannonPairs = [
      { s: 1, rec: rigBones.cannons_L },
      { s: -1, rec: rigBones.cannons_R },
    ];
    for (let i = 0; i < 2; i++) {
      const c = cannonPairs[i];
      const s = c.s;
      let cRx, cRy, cRz;
      if (isDead) {
        cRx = 0.22 * dStage2;
        cRy = 0;
        cRz = -s * 0.12 * dStage2;
      } else {
        const hover = Math.sin(clock * 1.15 + i * 0.9);
        const stepBounce = -0.055 * footStrikeBounce;
        const slashKick = -0.24 * cannonRecoil;
        cRx = 0.05 + 0.035 * hover + stepBounce + slashKick + 0.40 * beamWeight + 0.36 * crossWeight +
              0.24 * barrageWeight + 0.26 * staggerWeight - 0.18 * psCoil + 0.28 * psRoar + tsCrouch * 0.22;
        cRy = s * (0.06 * beamWeight - 0.12 * crossWeight) + turnBank * 0.24;
        cRz = -s * (0.05 + 0.03 * hover + 0.24 * beamWeight + 0.42 * crossWeight +
                    0.34 * barrageWeight + 0.42 * psRoar + 0.18 * cannonRecoil - 0.06 * psCoil) - turnBank * 0.07;
      }
      poseSpring(c.rec, cRx, cRy, cRz, omegaBody, 'XZY');
    }

    /* === 7. BIPEDAL COLOSSUS LEGS (WEIGHTY KNEE DRIVE & GROUNDED ANKLE COMPENSATION) === */
    const legPairs = [
      { s: 1, hip: rigBones.hip_L, knee: rigBones.knee_L, ankle: rigBones.ankle_L, swing: stepSin, lift: liftL },
      { s: -1, hip: rigBones.hip_R, knee: rigBones.knee_R, ankle: rigBones.ankle_R, swing: -stepSin, lift: liftR },
    ];
    for (let i = 0; i < 2; i++) {
      const l = legPairs[i];
      const s = l.s;
      let hipRx, hipRy, hipRz, kneeRx, ankleRx, ankleRz;

      if (isDead) {
        if (s > 0) {
          hipRx = -1.52 * dStage1;
          hipRy = 0.12 * dStage1;
          hipRz = 0.14 * dStage1;
          kneeRx = 1.56 * dStage1;
          ankleRx = -0.42 * dStage1;
          ankleRz = -0.08 * dStage1;
        } else {
          hipRx = 0.16 * dStage1;
          hipRy = -0.08 * dStage1;
          hipRz = -0.10 * dStage1;
          kneeRx = 1.64 * dStage1;
          ankleRx = -0.50 * dStage1;
          ankleRz = 0.06 * dStage1;
        }
      } else {
        const stanceWide = 0.05 + 0.08 * beamWeight + 0.09 * crossWeight + 0.06 * slamWeight +
                           0.05 * staggerWeight + Math.abs(strafeLean) * 0.05;
        const strafeRoll = strafeLean * 0.07;
        const lungeBrace = smoothLunge * (s > 0 ? -0.16 : 0.10);
        hipRx = -0.38 * l.swing - 0.30 * l.lift - crouch + lungeBrace;
        hipRy = s * 0.05 + strafeLean * 0.05;
        hipRz = s * stanceWide + strafeRoll;
        // Strictly >= 0.02 so knees NEVER hyperextend forward!
        kneeRx = Math.max(0.02, 2.0 * crouch + 0.58 * l.lift + Math.max(0, -l.swing) * 0.22);
        ankleRx = -(hipRx + kneeRx) * 0.84;
        ankleRz = -s * stanceWide * 0.85 - strafeRoll * 0.85;
      }

      poseSpring(l.hip, hipRx, hipRy, hipRz, omegaLegs, 'XZY');
      poseSpring(l.knee, kneeRx, 0, 0, omegaLegs, 'XZY');
      poseSpring(l.ankle, ankleRx, 0, ankleRz, omegaLegs, 'XZY');
    }

    /* === 8. CRITICALLY-DAMPED ANKLE / KNEE FLOOR-PINNING (ZERO VERTICAL POPS) === */
    model.position.y = 0;
    boss.root.updateMatrixWorld(true);

    const ankleLY = boss.root.worldToLocal(bones.ankle_L.getWorldPosition(footTmp)).y;
    const ankleRY = boss.root.worldToLocal(bones.ankle_R.getWorldPosition(footTmp)).y;
    const minAnkleY = Math.min(ankleLY, ankleRY);
    const standingOffsetY = restAnkleY - minAnkleY;

    let targetModelY = standingOffsetY;
    if (deathP > 0.001) {
      const kneeLY = boss.root.worldToLocal(bones.knee_L.getWorldPosition(footTmp)).y;
      const kneeRY = boss.root.worldToLocal(bones.knee_R.getWorldPosition(footTmp)).y;
      const minKneeY = Math.min(kneeLY, kneeRY);
      const kneeGroundOffsetY = kneeGroundClearance - minKneeY;
      const kneelBlend = smoothstep(0.08, 0.55, deathP);
      const safeGroundOffsetY = Math.max(standingOffsetY, kneeGroundOffsetY);
      targetModelY = lerp(standingOffsetY, safeGroundOffsetY, kneelBlend);
    }
    const safeTargetY = Number.isFinite(targetModelY) ? targetModelY : 0;
    const pinnedY = initial
      ? snapSpring(spPinnedY, safeTargetY)
      : springDamp(spPinnedY, safeTargetY, 26.0, safeDt);
    model.position.y = Number.isFinite(pinnedY) ? pinnedY : 0;
    soleMinY = (minAnkleY + model.position.y) - restAnkleY;
    model.updateMatrixWorld(true);

    /* === 9. UPDATE LIVE WORLD-SPACE SOLAR-GOLD BLADE RIBBON (0 IDLE DC) === */
    if (isDead || deathP > 0.15) {
      bladeRibbon.reset();
    } else {
      boss.root.updateMatrixWorld(true);
      mInvRenderRoot.copy(boss.root.matrixWorld).invert();
      greatsword.baseAnchor.getWorldPosition(vBaseWorld);
      greatsword.tipAnchor.getWorldPosition(vTipWorld);
      bladeRibbon.step(safeDt, clock, vBaseWorld, vTipWorld, liveSlashIntensity, mInvRenderRoot);
    }

    /* === 10. DYNAMIC EMISSIVE CALIBRATION (WAVE 15 BLOOM-SAFE) + GREATSWORD PLASMA PULSE === */
    const alivePower = isDead ? 1 - smoothstep(0.05, 0.88, deathP) : 1;
    const stagFlicker = isStaggered
      ? 0.38 + 0.14 * Math.sin(clock * 19.0) * Math.cos(clock * 7.3)
      : 1.0;
    const powerScale = alivePower * lerp(1.0, stagFlicker, staggerWeight);
    const pulseWave = 0.5 + 0.5 * Math.sin(clock * 2.6);

    const targetCannonFlare = isDead
      ? 0
      : clamp(
          beamWeight * 1.0 + crossWeight * 1.1 + barrageWeight * 0.88 + psRoar * 0.95 + cannonRecoil * 0.65,
          0,
          1.15
        );
    cannonFlare += (targetCannonFlare - cannonFlare) * kFast;

    // Pulse Colossal Solar-Plasma Greatsword conduits hotter during slashes & overdrive!
    const swordHeat = clamp(rage * 0.35 + liveSlashIntensity * 0.85 + overdrive * 0.45 + slamFlash * 0.5, 0, 1);
    greatsword.plasmaEdgeMat.emissive.copy(colLow.setHex(0xff8c18)).lerp(colHigh.setHex(0xffe068), swordHeat);
    greatsword.plasmaEdgeMat.emissiveIntensity = clamp(1.15 + 0.12 * pulseWave + swordHeat * 1.45, 0, 2.65) * powerScale;
    greatsword.plasmaCyanMat.emissive.copy(colLow.setHex(0x22c8ff)).lerp(colHigh.setHex(0x96f8ff), swordHeat);
    greatsword.plasmaCyanMat.emissiveIntensity = clamp(1.05 + 0.10 * pulseWave + swordHeat * 1.25, 0, 2.40) * powerScale;
    greatsword.runeGoldMat.emissive.copy(colLow.setHex(0xff9a18)).lerp(colHigh.setHex(0xffe478), swordHeat);
    greatsword.runeGoldMat.emissiveIntensity = clamp(0.95 + 0.14 * pulseWave + swordHeat * 1.35, 0, 2.45) * powerScale;

    sharedUniforms.uRimAmt.value = lerp(
      0.06,
      clamp(0.42 + rage * 0.18 + overdrive * 0.28 - staggerWeight * 0.24, 0.16, 0.88),
      alivePower
    );

    const chestRec = emissiveRecs.titan_chest_core_emissive;
    if (chestRec) {
      const heat = clamp(rage * 0.45 + overdrive * 0.65 + (anyBeamFire ? 0.35 : 0), 0, 1);
      chestRec.emColor.copy(colLow.setHex(0xffae2a)).lerp(colHigh.setHex(0xffd868), heat);
      const baseI = 1.15 + 0.08 * pulseWave + rage * 0.55 + beamWeight * 0.82 + crossWeight * 1.02 + psRoar * 0.72 + (anyBeamFire ? 0.18 : 0);
      chestRec.emIntensity = clamp(baseI, 0, 2.75) * powerScale;
    }

    const speakerRec = emissiveRecs.titan_speaker_core_emissive;
    if (speakerRec) {
      const heat = clamp(rage * 0.45 + overdrive * 0.55, 0, 1);
      speakerRec.emColor.copy(colLow.setHex(0xff961c)).lerp(colHigh.setHex(0xffce54), heat);
      const baseI = 0.95 + 0.07 * pulseWave + rage * 0.50 + beamWeight * 0.68 + crossWeight * 0.86 + psRoar * 0.62;
      speakerRec.emIntensity = clamp(baseI, 0, 2.35) * powerScale;
    }

    const bladeRec = emissiveRecs.titan_blade_plasma_emissive;
    if (bladeRec) {
      const heat = clamp(rage * 0.35 + slamFlash * 0.75 + liveSlashIntensity * 0.65 + barrageWeight * 0.45 + psRoar * 0.55, 0, 1);
      bladeRec.emColor.copy(colLow.setHex(0xff8218)).lerp(colHigh.setHex(0xffcf4c), heat);
      const baseI = 1.05 + 0.06 * pulseWave + rage * 0.48 + slamFlash * 1.18 + liveSlashIntensity * 0.65 + barrageWeight * 0.55 + psRoar * 0.65;
      bladeRec.emIntensity = clamp(baseI, 0, 2.38) * powerScale;
    }

    const ventsRec = emissiveRecs.titan_cannon_vents_emissive;
    if (ventsRec) {
      const heat = clamp(rage * 0.35 + cannonFlare * 0.75, 0, 1);
      ventsRec.emColor.copy(colLow.setHex(0xff8418)).lerp(colHigh.setHex(0xffd252), heat);
      const baseI = 0.85 + 0.05 * pulseWave + rage * 0.42 + cannonFlare * 1.25;
      ventsRec.emIntensity = clamp(baseI, 0, 2.50) * powerScale;
    }

    const carbonRec = emissiveRecs.titan_carbon_armor_emissive;
    if (carbonRec) {
      const heat = clamp(rage * 0.5 + psRoar * 0.65 + crossWeight * 0.5, 0, 1);
      carbonRec.emColor.copy(colLow.setHex(0xff881c)).lerp(colHigh.setHex(0xffc646), heat);
      const baseI = 0.65 + 0.05 * pulseWave + rage * 0.58 + psRoar * 0.82 + crossWeight * 0.48 + beamWeight * 0.32;
      carbonRec.emIntensity = clamp(baseI, 0, 1.98) * powerScale;
    }

    const activeHurt = !isDead && rawHurt > 0.02 ? rawHurt : 0;
    for (let i = 0; i < matRecords.length; i++) {
      const rec = matRecords[i];
      const mat = rec.mat;
      if (!mat || !mat.emissive) continue;

      if (rec.isEmissive) {
        if (activeHurt > 0) {
          mat.emissive.copy(rec.emColor).lerp(colFlash, activeHurt * 0.65);
          mat.emissiveIntensity = Math.min(2.85, rec.emIntensity + activeHurt * 0.45);
        } else {
          mat.emissive.copy(rec.emColor);
          mat.emissiveIntensity = rec.emIntensity;
        }
      } else {
        if (activeHurt > 0) {
          mat.emissive.setRGB(0.96 * activeHurt, 0.90 * activeHurt, 0.78 * activeHurt);
          mat.emissiveIntensity = 1.15;
        } else {
          mat.emissive.setHex(0x000000);
          mat.emissiveIntensity = 0;
        }
      }
    }

    /* === 11. ATTACHED SOLAR / SONAR FX ANIMATION === */
    const haloScale = (0.95 + 0.14 * pulseWave + rage * 0.25 + overdrive * 0.55) * (0.25 + 0.75 * powerScale);
    const haloOpacity = clamp((0.52 + rage * 0.18 + overdrive * 0.28) * powerScale, 0, 0.92);
    coreHalo.visible = haloOpacity > 0.015;
    if (coreHalo.visible) {
      coreHalo.scale.setScalar(haloScale);
      haloMat.opacity = haloOpacity;
      haloMat.color.copy(colLow.setHex(0xffbe3a)).lerp(colHigh.setHex(0xfff0a8), clamp(overdrive * 0.8 + rage * 0.3, 0, 1));
    }

    const ringRate = 0.55 + rage * 0.32 + overdrive * 0.85;
    ringClock = (ringClock + safeDt * ringRate) % 1.0;
    const ringAlphaBase = (0.34 + rage * 0.16 + overdrive * 0.42) * powerScale;
    for (let i = 0; i < sonarRings.length; i++) {
      const sr = sonarRings[i];
      const p = (ringClock + sr.phaseOffset) % 1.0;
      const env = Math.sin(p * Math.PI);
      const op = ringAlphaBase * env * (1 - p * 0.35);
      sr.mesh.visible = op > 0.015;
      if (sr.mesh.visible) {
        const sc = 0.75 + p * (1.55 + overdrive * 1.35);
        sr.mesh.scale.setScalar(sc);
        sr.mesh.position.z = 0.032 + p * (0.055 + overdrive * 0.06);
        sr.mat.opacity = clamp(op, 0, 0.85);
      }
    }

    const muzzleOp = clamp((0.24 + rage * 0.18 + cannonFlare * 0.62) * powerScale, 0, 0.95);
    const muzzleSc = 0.46 + rage * 0.18 + cannonFlare * (0.78 + 0.16 * Math.sin(clock * 20));
    muzzleMat.opacity = muzzleOp;
    muzzleMat.color.copy(colLow.setHex(0xff9c24)).lerp(colHigh.setHex(0xffe88c), clamp(cannonFlare * 0.85, 0, 1));
    const showMuzzles = muzzleOp > 0.015;
    for (let i = 0; i < muzzleOrbs.length; i++) {
      muzzleOrbs[i].visible = showMuzzles;
      if (showMuzzles) muzzleOrbs[i].scale.setScalar(muzzleSc);
    }

    // Chest-Core -> Greatsword Solar Conduit (bridges reactor directly into forward greatsword guard during solar_beam!)
    beamConduit.visible = anyBeamFire && alivePower > 0.2;
    if (beamConduit.visible) {
      coreAnchor.getWorldPosition(vStart);
      boss.root.worldToLocal(vStart);
      if (isBeam) {
        greatsword.baseAnchor.getWorldPosition(vEnd);
        boss.root.worldToLocal(vEnd);
      } else {
        vEnd.set(0, 5.4, 2.6);
      }
      beamConduit.position.lerpVectors(vStart, vEnd, 0.5);
      vDir.subVectors(vEnd, vStart);
      const len = vDir.length();
      if (len > 1e-4) {
        const w = (isCross ? 1.15 : 0.92) * (1 + 0.10 * Math.sin((Number.isFinite(t) ? t : clock) * 28));
        beamConduit.scale.set(w, len, w);
        beamConduit.quaternion.setFromUnitVectors(UP, vDir.multiplyScalar(1 / len));
      }
      const fadeIn = smoothstep(isCross ? 0.95 : 0.85, isCross ? 1.12 : 1.02, st);
      const fadeOut = 1 - smoothstep(isCross ? 4.55 : 3.08, isCross ? 4.75 : 3.25, st);
      const beamFade = clamp(fadeIn * fadeOut, 0.15, 1);
      for (let i = 0; i < conduitMats.length; i++) {
        conduitMats[i].mat.opacity = conduitMats[i].baseOpacity * beamFade;
      }
    }
  }

  function resetPose() {
    if (disposed) return;
    fbSpeed = 0;
    fbVFwd = 0;
    fbVRight = 0;
    fbYawVel = 0;
    snapSpring(spTurnLead, 0);
    snapSpring(spStrafe, 0);
    snapSpring(spLunge, 0);
    snapSpring(spWalk, 0);
    snapSpring(spCrouch, 0.06);
    snapSpring(spPinnedY, 0);
    snapSpring(spSlashIntensity, 0);
    snapSpring(spCannonRecoil, 0);
    stridePhase = 0;
    rage = finite(boss.phase, 1) >= 2 ? 1 : 0;
    clock = 0;
    ringClock = 0;
    slamWeight = 0;
    beamWeight = 0;
    crossWeight = 0;
    barrageWeight = 0;
    roarWeight = 0;
    staggerWeight = 0;
    hurtWeight = 0;
    psCoilS = 0;
    psRoarS = 0;
    deathP = 0;
    cannonFlare = 0;
    slamFlash = 0;
    liveSlashIntensity = 0;
    if (boss.pos) {
      lastPos.set(finite(boss.pos.x, 0), finite(boss.pos.y, 0), finite(boss.pos.z, 0));
    }
    lastYaw = finite(boss.yaw, boss.root ? finite(boss.root.rotation.y, 0) : 0);
    clearAttackFX();
    for (let i = 0; i < REQUIRED_BONES.length; i++) {
      const rb = rigBones[REQUIRED_BONES[i]];
      rb.bone.quaternion.copy(rb.rest);
      rb.bone.position.copy(rb.restPos);
      snapSpring(rb.sx, 0);
      snapSpring(rb.sy, 0);
      snapSpring(rb.sz, 0);
    }
    model.position.set(0, 0, 0);
    update(0, 0, true);
  }

  function getStats() {
    return {
      bonesBound,
      meshCount,
      matCount: materials.length,
      scale: SONAR_TITAN_SCALE,
      height: SONAR_TITAN_HEIGHT,
      phase: finite(boss.phase, 1),
      state: boss.state || 'idle',
      attackId: boss.attackId || '',
      deathP,
      soleMinY,
      slashIntensity: liveSlashIntensity,
      ribbonVisible: bladeRibbon.mesh.visible,
    };
  }

  function dispose() {
    if (disposed) return;
    disposed = true;
    clearAttackFX();
    swordMount.removeFromParent();
    coreFxGroup.removeFromParent();
    cannonFxGroupL.removeFromParent();
    cannonFxGroupR.removeFromParent();
    model.removeFromParent();
    beamConduit.removeFromParent();
    bladeRibbon.dispose();
    for (let i = 0; i < fxDisposables.length; i++) {
      const d = fxDisposables[i];
      if (d && d.envMap && SHARED_ENV_TEXTURES.has(d.envMap)) d.envMap = null;
      if (d && typeof d.dispose === 'function') d.dispose();
    }
    fxDisposables.length = 0;
    disposeSonarTitanAsset(model);
    disposeSonarTitanAsset(beamConduit);
  }

  // Run initial pose snap before returning
  update(0, 0, true);

  return {
    model,
    materials,
    bones,
    greatsword,
    bladeRibbon,
    update,
    resetPose,
    clearAttackFX,
    getWorldCorePos,
    getSwordTipWorldPos,
    getSwordBaseWorldPos,
    getSlashIntensity,
    getStats,
    dispose,
  };
}
