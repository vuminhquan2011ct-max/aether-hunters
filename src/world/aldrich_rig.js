// Aldrich, Devourer of Gods (Aetherion) 26-Bone SkinnedMesh Rig & Procedural Animator
// Owns: WeakMap-cached headless-safe Cam Dia Thien Dinh cosmic-abyssal PMREM IBL envMap,
//       5-material PBR & bloom-safe emissive calibration with quartic dF4 astral violet-gold
//       Fresnel rim, native boss.hurt hit-flash, bone-anchored Gravelord Glaive Darkmoon/Cinder
//       aura + Gwyndolin Sunburst Crown Astral Halo + Astral Breath beam conduit, and full
//       26-bone 3-phase serpentine deity choreography across all 5 Aetherion attacks,
//       phase shifts, stagger, and 2.6s serpentine collapse death.

export const ALDRICH_URL = './models/bosses/aldrich_aetherion.glb';
export const ALDRICH_SCALE = 1.40;
export const ALDRICH_HEIGHT = 9.75;

const REQUIRED_BONES = [
  'root', 'pelvis',
  'underspine_1', 'underspine_2', 'underspine_3', 'underspine_4',
  'spine', 'chest', 'neck', 'head',
  'clavicle_L', 'upperarm_L', 'forearm_L', 'hand_L',
  'clavicle_R', 'upperarm_R', 'forearm_R', 'hand_R', 'glaive',
  'tail_1', 'tail_2', 'tail_3', 'tail_4', 'tail_5', 'tail_6', 'tail_7',
];

// Verified raw meter landmarks from models/bosses/aldrich_aetherion_manifest.json
const HEAD_POS_RAW = [0.0392, 6.2766, 0.4473];
const CROWN_TOP_Y_RAW = 6.9658;
const GLAIVE_GRIP_RAW = [-0.4333, 5.5834, 0.8387];
const GLAIVE_TIP_RAW = [-2.1352, 7.2430, 1.0918];

// Per-material PBR calibration for all 5 Aldrich / Aetherion materials
const MATERIAL_PROFILES = {
  gwyndolin_body_mat: {
    envMapIntensity: 1.30,
    colorLift: [1.12, 1.12, 1.12],
    roughnessScale: 0.96,
    lift: 0.088,
    rimScale: 1.08,
    ambientFloor: [0.030, 0.025, 0.044],
  },
  gwyndolin_cloth_mat: {
    envMapIntensity: 0.95,
    colorLift: [1.40, 1.35, 1.52],
    roughnessScale: 0.98,
    lift: 0.125,
    rimScale: 0.94,
    ambientFloor: [0.042, 0.024, 0.068],
    isMask: true,
    alphaCutoff: 0.45,
    baseEmissiveHex: 0x1a0c2c,
    baseEmissiveIntensity: 0.18,
  },
  gwyndolin_mist_mat: {
    envMapIntensity: 0.72,
    colorLift: [1.18, 1.08, 1.34],
    roughnessScale: 1.0,
    lift: 0.048,
    rimScale: 0.65,
    ambientFloor: [0.030, 0.014, 0.056],
    isBlend: true,
    baseOpacity: 0.62,
    baseEmissiveHex: 0x3a1468,
  },
  aldrich_sludge_mat: {
    envMapIntensity: 1.50,
    colorLift: [1.18, 1.18, 1.18],
    roughnessOverride: 0.26,
    lift: 0.095,
    rimScale: 1.18,
    ambientFloor: [0.036, 0.018, 0.046],
    isSludge: true,
  },
  aldrich_weapon_mat: {
    envMapIntensity: 1.50,
    colorLift: [1.48, 1.38, 1.24],
    roughnessScale: 0.92,
    lift: 0.115,
    rimScale: 1.28,
    ambientFloor: [0.038, 0.030, 0.042],
    isWeapon: true,
  },
};

const TEXTURE_SLOTS = [
  'map', 'normalMap', 'roughnessMap', 'metalnessMap',
  'aoMap', 'emissiveMap', 'alphaMap', 'bumpMap',
];

const SHADER_CACHE_PREFIX = 'aldrich_aetherion_pbr_v1_';

// Module-level shared PMREM envMap cache keyed per WebGLRenderer; NEVER disposed by asset disposal.
const ENV_MAP_CACHE = new WeakMap();
const SHARED_ENV_TEXTURES = new WeakSet();

/* ===== LOCAL MATH HELPERS (PURE MULTIPLICATION ONLY, ZERO GC) ===== */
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

// Critically-damped harmonic spring smoother (unconditionally stable, zero overshoot, C1 smooth velocity)
function springDamp(current, target, velStore, key, smoothTime, dt) {
  if (!Number.isFinite(current)) current = Number.isFinite(target) ? target : 0;
  if (!Number.isFinite(target)) target = current;
  if (!Number.isFinite(dt) || dt <= 0) return current;
  const st = smoothTime > 0.0001 ? smoothTime : 0.0001;
  const omega = 2.0 / st;
  const x = omega * dt;
  const exp = 1.0 / (1.0 + x + 0.48 * x * x + 0.235 * x * x * x);
  const change = current - target;
  const v = Number.isFinite(velStore[key]) ? velStore[key] : 0;
  const temp = (v + omega * change) * dt;
  const nextVel = (v - omega * temp) * exp;
  velStore[key] = Number.isFinite(nextVel) ? nextVel : 0;
  const out = target + (change + temp) * exp;
  return Number.isFinite(out) ? out : target;
}

const UNDER_WEIGHTS = [0.22, 0.26, 0.28, 0.24];
const DEAD_UNDER_1 = [0.13, 0.16, 0.19, 0.21];
const DEAD_UNDER_2 = [0.03, 0.04, 0.05, 0.06];
const UNDER_SMOOTH_T = [0.138, 0.126, 0.114, 0.104];
const TAIL_SMOOTH_T = [0.105, 0.120, 0.135, 0.150, 0.166, 0.182, 0.198];

/* ===== PROCEDURAL CAM DIA THIEN DINH COSMIC-ABYSSAL PMREM ENVMAP (LAZY, WEAKMAP-CACHED, HEADLESS-SAFE) ===== */
function getAldrichEnvMap(THREE, renderer) {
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

    // Cam Dia Thien Dinh cosmic dome: deep cosmic violet-indigo zenith -> luminous astral-gold horizon -> dark obsidian floor bounce
    const domeGeo = new THREE.SphereGeometry(16, 18, 12);
    const posAttr = domeGeo.attributes.position;
    const colArr = new Float32Array(posAttr.count * 3);
    const cZenith = new THREE.Color(0.24, 0.16, 0.52);
    const cHorizon = new THREE.Color(0.96, 0.80, 0.58);
    const cMidSky = new THREE.Color(0.54, 0.34, 0.78);
    const cGround = new THREE.Color(0.22, 0.16, 0.32);
    const cTmp = new THREE.Color();
    for (let i = 0; i < posAttr.count; i++) {
      const ny = clamp(posAttr.getY(i) / 16, -1, 1);
      if (ny >= 0) {
        const s = Math.sqrt(ny);
        if (s < 0.42) {
          cTmp.copy(cHorizon).lerp(cMidSky, s / 0.42);
        } else {
          cTmp.copy(cMidSky).lerp(cZenith, (s - 0.42) / 0.58);
        }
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

    // Pale moonlight specular disk for ivory skin, sunburst crown & glossy crimson sludge highlights
    const moonGeo = new THREE.SphereGeometry(2.5, 12, 8);
    const moonMat = new THREE.MeshBasicMaterial({
      color: new THREE.Color(2.90, 2.82, 3.35),
      toneMapped: false,
    });
    const moonMesh = new THREE.Mesh(moonGeo, moonMat);
    moonMesh.position.set(-0.44, 0.76, 0.48).normalize().multiplyScalar(11.0);
    tempGeos.push(moonGeo);
    tempMats.push(moonMat);
    envScene.add(moonMesh);

    // Luminous astral-gold horizon sun/nebula key lobe for gilded crown & bronze-gold Gravelord Glaive
    const astralGeo = new THREE.SphereGeometry(3.2, 12, 8);
    const astralMat = new THREE.MeshBasicMaterial({
      color: new THREE.Color(2.35, 1.82, 1.02),
      toneMapped: false,
    });
    const astralMesh = new THREE.Mesh(astralGeo, astralMat);
    astralMesh.position.set(0.64, 0.30, 0.54).normalize().multiplyScalar(11.0);
    tempGeos.push(astralGeo);
    tempMats.push(astralMat);
    envScene.add(astralMesh);

    // Abyssal royal-violet back-rim lobe for crisp robe & serpentine silhouette separation
    const abyssGeo = new THREE.SphereGeometry(3.0, 10, 8);
    const abyssMat = new THREE.MeshBasicMaterial({
      color: new THREE.Color(1.42, 0.62, 2.25),
      toneMapped: false,
    });
    const abyssMesh = new THREE.Mesh(abyssGeo, abyssMat);
    abyssMesh.position.set(-0.36, 0.36, -0.84).normalize().multiplyScalar(11.0);
    tempGeos.push(abyssGeo);
    tempMats.push(abyssMat);
    envScene.add(abyssMesh);

    // Crimson-plum cinder side accent for wet serpentine sludge sheen
    const plumGeo = new THREE.SphereGeometry(2.5, 10, 8);
    const plumMat = new THREE.MeshBasicMaterial({
      color: new THREE.Color(1.48, 0.46, 0.88),
      toneMapped: false,
    });
    const plumMesh = new THREE.Mesh(plumGeo, plumMat);
    plumMesh.position.set(0.70, 0.16, -0.60).normalize().multiplyScalar(11.0);
    tempGeos.push(plumGeo);
    tempMats.push(plumMat);
    envScene.add(plumMesh);

    // Dark obsidian astral floor bounce disk below so tattered robes & under-sludge stay legible
    const floorGeo = new THREE.SphereGeometry(4.2, 10, 8);
    const floorMat = new THREE.MeshBasicMaterial({
      color: new THREE.Color(0.42, 0.32, 0.58),
      toneMapped: false,
    });
    const floorMesh = new THREE.Mesh(floorGeo, floorMat);
    floorMesh.position.set(0, -9.2, 2.4);
    tempGeos.push(floorGeo);
    tempMats.push(floorMat);
    envScene.add(floorMesh);

    pmrem = new THREE.PMREMGenerator(renderer);
    const rt = pmrem.fromScene(envScene, 0.032);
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

/* ===== PROCEDURAL GLAIVE AURA & SUNBURST CROWN HALO TEXTURES (HEADLESS-SAFE) ===== */
function createGlaiveAuraTexture(THREE) {
  const w = 64;
  const h = 128;
  if (typeof document !== 'undefined' && document.createElement) {
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const g = canvas.getContext && canvas.getContext('2d');
    if (g) {
      // Violet-to-molten-gold flame ribbon along halberd blade span
      const gradX = g.createLinearGradient(0, 0, w, 0);
      gradX.addColorStop(0.0, 'rgba(116, 40, 232, 0.0)');
      gradX.addColorStop(0.22, 'rgba(176, 66, 255, 0.48)');
      gradX.addColorStop(0.50, 'rgba(255, 238, 198, 1.0)');
      gradX.addColorStop(0.78, 'rgba(255, 168, 66, 0.56)');
      gradX.addColorStop(1.0, 'rgba(220, 74, 128, 0.0)');
      g.fillStyle = gradX;
      g.fillRect(0, 0, w, h);

      g.globalCompositeOperation = 'destination-in';
      const gradY = g.createLinearGradient(0, 0, 0, h);
      gradY.addColorStop(0.0, 'rgba(255, 255, 255, 0.0)');
      gradY.addColorStop(0.16, 'rgba(255, 255, 255, 0.88)');
      gradY.addColorStop(0.80, 'rgba(255, 255, 255, 1.0)');
      gradY.addColorStop(1.0, 'rgba(255, 255, 255, 0.0)');
      g.fillStyle = gradY;
      g.fillRect(0, 0, w, h);

      const tex = new THREE.CanvasTexture(canvas);
      if (THREE.SRGBColorSpace) tex.colorSpace = THREE.SRGBColorSpace;
      tex.needsUpdate = true;
      return tex;
    }
  }

  const data = new Uint8Array(w * h * 4);
  for (let y = 0; y < h; y++) {
    const v = (y + 0.5) / h;
    const yMask = smoothstep(0.0, 0.16, v) * (1 - smoothstep(0.80, 1.0, v));
    for (let x = 0; x < w; x++) {
      const u = ((x + 0.5) / w) * 2 - 1;
      const xCore = clamp(1 - Math.abs(u), 0, 1);
      const xMask = xCore * xCore;
      const a = xMask * yMask;
      const idx = (y * w + x) * 4;
      data[idx] = Math.round(lerp(182, 255, xCore));
      data[idx + 1] = Math.round(lerp(82, 236, xCore));
      data[idx + 2] = Math.round(lerp(255, 198, xCore));
      data[idx + 3] = Math.round(a * 255);
    }
  }
  const tex = new THREE.DataTexture(data, w, h, THREE.RGBAFormat);
  if (THREE.SRGBColorSpace) tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function createAstralHaloTexture(THREE) {
  const size = 64;
  if (typeof document !== 'undefined' && document.createElement) {
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const g = canvas.getContext && canvas.getContext('2d');
    if (g) {
      const half = size * 0.5;
      const grad = g.createRadialGradient(half, half, 0, half, half, half);
      grad.addColorStop(0.0, 'rgba(255, 242, 206, 0.95)');
      grad.addColorStop(0.32, 'rgba(232, 174, 255, 0.72)');
      grad.addColorStop(0.68, 'rgba(148, 66, 240, 0.28)');
      grad.addColorStop(1.0, 'rgba(72, 22, 148, 0.0)');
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
      data[idx] = Math.round(lerp(138, 255, v));
      data[idx + 1] = Math.round(lerp(62, 238, v * v));
      data[idx + 2] = Math.round(lerp(236, 210, v));
      data[idx + 3] = Math.round(v * 255);
    }
  }
  const tex = new THREE.DataTexture(data, size, size, THREE.RGBAFormat);
  if (THREE.SRGBColorSpace) tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

/* ===== QUARTIC dF4 ASTRAL VIOLET-GOLD FRESNEL RIM PATCH (PURE MULTIPLICATION ONLY) ===== */
function patchAldrichShader(THREE, mat, sharedUniforms, liftAmount, rimScale, ambientFloor, tag) {
  if (!mat) return;
  const uAldrichLift = { value: liftAmount };
  const uAldrichRimScale = { value: rimScale };
  const uAldrichFloor = { value: new THREE.Vector3(ambientFloor[0], ambientFloor[1], ambientFloor[2]) };
  const cacheKey = SHADER_CACHE_PREFIX + tag;

  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uAldrichRimCol = sharedUniforms.uRimCol;
    shader.uniforms.uAldrichRimAmt = sharedUniforms.uRimAmt;
    shader.uniforms.uAldrichRimScale = uAldrichRimScale;
    shader.uniforms.uAldrichLift = uAldrichLift;
    shader.uniforms.uAldrichFloor = uAldrichFloor;

    if (
      shader.fragmentShader.includes('#include <common>') &&
      shader.fragmentShader.includes('#include <opaque_fragment>') &&
      !shader.fragmentShader.includes('uniform float uAldrichRimAmt;')
    ) {
      shader.fragmentShader = shader.fragmentShader
        .replace(
          '#include <common>',
          `#include <common>
uniform vec3 uAldrichRimCol;
uniform float uAldrichRimAmt;
uniform float uAldrichRimScale;
uniform float uAldrichLift;
uniform vec3 uAldrichFloor;`
        )
        .replace(
          '#include <opaque_fragment>',
          `{
  vec3 aN = normalize( normal + vec3( 0.0, 0.0, 0.0001 ) );
  vec3 aV = normalize( vViewPosition + vec3( 0.0, 0.0, 0.0001 ) );
  float f1 = 1.0 - clamp( dot( aV, aN ), 0.0, 1.0 );
  float f2 = f1 * f1;
  float dF4 = f2 * f2;
  #if NUM_DIR_LIGHTS > 0
    vec3 aL = normalize( directionalLights[ 0 ].direction );
  #else
    vec3 aL = normalize( vec3( -0.44, 0.76, 0.48 ) );
  #endif
  float aStarGate = smoothstep( -0.32, 0.54, dot( aN, aL ) );
  vec3 aFloorLift = ( diffuseColor.rgb + uAldrichFloor ) * uAldrichLift;
  outgoingLight += aFloorLift;
  outgoingLight += uAldrichRimCol * ( dF4 * uAldrichRimAmt * uAldrichRimScale * ( 0.38 + 0.62 * aStarGate ) );
}
#include <opaque_fragment>`
        );
    }
  };
  mat.customProgramCacheKey = () => cacheKey;
  mat.needsUpdate = true;
}

/* ===== SAFE ASSET DISPOSAL (PRESERVES SHARED PMREM ENVMAP) ===== */
export function disposeAldrichAsset(asset) {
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

/* ===== MAIN ALDRICH (AETHERION) RIG FACTORY ===== */
export function createAldrich(THREE, asset, boss, opts = {}) {
  if (!THREE) throw new Error('createAldrich requires THREE');
  if (!asset) throw new Error('createAldrich requires loaded GLTF asset');
  if (!boss || !boss.root) throw new Error('createAldrich requires boss with boss.root');

  const renderer = opts.renderer || null;
  const envMap = getAldrichEnvMap(THREE, renderer);
  const maxAniso =
    renderer && renderer.capabilities && typeof renderer.capabilities.getMaxAnisotropy === 'function'
      ? Math.min(8, renderer.capabilities.getMaxAnisotropy())
      : 4;

  // Build wrapper Group detached from boss.root first so bind measurements happen at world origin.
  const model = new THREE.Group();
  model.name = 'AldrichAetherion';
  model.add(asset);

  asset.scale.setScalar(ALDRICH_SCALE);
  asset.position.set(0, 0, 0);
  asset.rotation.set(0, 0, 0);
  model.updateMatrixWorld(true);

  // Align solid sludge strictly flush at y = 0 using actual opaque/mask geometry bounds if source minY drifted.
  const solidBindBounds = new THREE.Box3();
  const meshBox = new THREE.Box3();
  asset.traverse((o) => {
    if (!o.isMesh) return;
    const pm = Array.isArray(o.material) ? o.material[0] : o.material;
    if (pm && (pm.transparent || pm.name === 'gwyndolin_mist_mat')) return;
    meshBox.setFromObject(o, true);
    if (!meshBox.isEmpty()) solidBindBounds.union(meshBox);
  });
  if (Number.isFinite(solidBindBounds.min.y) && Math.abs(solidBindBounds.min.y) > 1e-4) {
    asset.position.y -= solidBindBounds.min.y;
    model.updateMatrixWorld(true);
  }

  // Shared shader uniforms for quartic dF4 astral violet-gold Fresnel rim
  const sharedUniforms = {
    uRimCol: { value: new THREE.Color(0xa864ff) },
    uRimAmt: { value: 0.46 },
  };

  // Traverse asset: bind all 26 bones, configure all 5 SkinnedMeshes, calibrate all 5 materials
  const boneMap = new Map();
  const seenMats = new Set();
  const materials = [];
  const matRecords = [];
  const namedRecs = {};
  let meshCount = 0;

  asset.traverse((o) => {
    if (o.isBone && !boneMap.has(o.name)) {
      boneMap.set(o.name, o);
    }
    if (!o.isMesh) return;
    meshCount++;
    o.frustumCulled = false;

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
      const prof = MATERIAL_PROFILES[name] || {
        envMapIntensity: 1.15,
        colorLift: [1.1, 1.1, 1.1],
        roughnessScale: 0.96,
        lift: 0.085,
        rimScale: 0.95,
        ambientFloor: [0.028, 0.022, 0.040],
      };

      if (envMap) m.envMap = envMap;
      m.envMapIntensity = prof.envMapIntensity;

      if (typeof prof.roughnessOverride === 'number') {
        m.roughness = prof.roughnessOverride;
      } else if (typeof m.roughness === 'number' && prof.roughnessScale) {
        m.roughness = Math.max(0.24, m.roughness * prof.roughnessScale);
      }

      if (m.color && prof.colorLift) {
        m.color.setRGB(
          m.color.r * prof.colorLift[0],
          m.color.g * prof.colorLift[1],
          m.color.b * prof.colorLift[2]
        );
      }
      if (m.normalMap && m.normalScale) {
        m.normalScale.set(1.05, 1.05);
      }

      if (prof.isMask) {
        m.alphaTest = prof.alphaCutoff || 0.45;
        m.transparent = false;
        m.depthWrite = true;
        m.side = THREE.DoubleSide;
      }
      if (prof.isBlend) {
        m.transparent = true;
        m.depthWrite = false;
        m.opacity = prof.baseOpacity || 0.62;
        m.side = THREE.DoubleSide;
      }

      if (m.emissive) {
        if (prof.baseEmissiveHex !== undefined) {
          m.emissive.setHex(prof.baseEmissiveHex);
          m.emissiveIntensity = prof.baseEmissiveIntensity !== undefined ? prof.baseEmissiveIntensity : 0.35;
        } else {
          m.emissive.setHex(0x000000);
          m.emissiveIntensity = 0;
        }
      }

      patchAldrichShader(
        THREE,
        m,
        sharedUniforms,
        prof.lift,
        prof.rimScale,
        prof.ambientFloor,
        name || 'mat'
      );

      const rec = {
        mat: m,
        name,
        isMask: !!prof.isMask,
        isBlend: !!prof.isBlend,
        isSludge: !!prof.isSludge,
        isWeapon: !!prof.isWeapon,
        baseOpacity: prof.baseOpacity || 1.0,
        emColor: new THREE.Color(prof.baseEmissiveHex !== undefined ? prof.baseEmissiveHex : 0x000000),
        emIntensity: prof.baseEmissiveIntensity !== undefined ? prof.baseEmissiveIntensity : 0,
      };
      matRecords.push(rec);
      if (name) namedRecs[name] = rec;
    }

    const primaryMat = mats[0] || null;
    const isTransparentMesh = !!(primaryMat && primaryMat.transparent);
    o.castShadow = !!boss.shadowsOn && !isTransparentMesh;
    o.receiveShadow = true;
  });

  // Strictly bind all 26 required bones from aldrich_aetherion_manifest.json
  const bones = {};
  const rigBones = {};
  for (let i = 0; i < REQUIRED_BONES.length; i++) {
    const key = REQUIRED_BONES[i];
    const bone = boneMap.get(key);
    if (!bone) {
      throw new Error(`Missing Aldrich Aetherion bone: ${key}`);
    }
    bones[key] = bone;
    rigBones[key] = {
      bone,
      rest: bone.quaternion.clone(),
      restPos: bone.position.clone(),
      cx: 0, cy: 0, cz: 0,
      vx: 0, vy: 0, vz: 0,
    };
  }
  const bonesBound = REQUIRED_BONES.length;
  const tailBones = [
    rigBones.tail_1, rigBones.tail_2, rigBones.tail_3,
    rigBones.tail_4, rigBones.tail_5, rigBones.tail_6, rigBones.tail_7,
  ];
  const underSpineBones = [
    rigBones.underspine_1, rigBones.underspine_2,
    rigBones.underspine_3, rigBones.underspine_4,
  ];

  // Convert raw GLB landmark coordinates into a target bone's local coordinate space at bind pose
  const rawToBoneLocal = (bone, rawArr) => {
    const worldPt = new THREE.Vector3(rawArr[0], rawArr[1], rawArr[2]).applyMatrix4(asset.matrixWorld);
    return bone.worldToLocal(worldPt);
  };

  /* ===== LIGHTWEIGHT BONE-ANCHORED DARKMOON / CINDER / ABYSSAL FX (ZERO DRAW-CALL BLOAT) ===== */
  const fxDisposables = [];
  const UP_Y = new THREE.Vector3(0, 1, 0);

  // 1. Gravelord Glaive Darkmoon/Cinder Aura + World Glaive Tip Anchor (anchored to `glaive` bone)
  const gripLocal = rawToBoneLocal(bones.glaive, GLAIVE_GRIP_RAW);
  const tipLocal = rawToBoneLocal(bones.glaive, GLAIVE_TIP_RAW);
  const bladeVec = new THREE.Vector3().subVectors(tipLocal, gripLocal);
  const bladeLen = Math.max(0.2, bladeVec.length());
  const bladeAxis = bladeVec.clone().normalize();
  // Focus flame ribbon along upper shaft & Gravelord halberd head (from 12% grip -> 104% tip)
  const bladeStart = new THREE.Vector3().lerpVectors(gripLocal, tipLocal, 0.12);
  const bladeEnd = new THREE.Vector3().lerpVectors(gripLocal, tipLocal, 1.04);
  const bladeSpanLen = Math.max(0.2, bladeStart.distanceTo(bladeEnd));
  const bladeMid = new THREE.Vector3().addVectors(bladeStart, bladeEnd).multiplyScalar(0.5);

  const glaiveTipAnchor = new THREE.Object3D();
  glaiveTipAnchor.name = 'AldrichGlaiveTipAnchor';
  glaiveTipAnchor.position.copy(tipLocal);
  bones.glaive.add(glaiveTipAnchor);

  const glaiveAuraGroup = new THREE.Group();
  glaiveAuraGroup.name = 'AldrichGlaiveAuraFX';
  glaiveAuraGroup.position.copy(bladeMid);
  glaiveAuraGroup.quaternion.setFromUnitVectors(UP_Y, bladeAxis);
  bones.glaive.add(glaiveAuraGroup);

  const glaiveAuraTex = createGlaiveAuraTexture(THREE);
  fxDisposables.push(glaiveAuraTex);
  const glaivePlaneGeo = new THREE.PlaneGeometry(0.42, bladeSpanLen);
  fxDisposables.push(glaivePlaneGeo);

  const glaiveCoreMat = new THREE.MeshBasicMaterial({
    map: glaiveAuraTex,
    color: 0xc27cff,
    transparent: true,
    opacity: 0.24,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  const glaiveFlameMat = new THREE.MeshBasicMaterial({
    map: glaiveAuraTex,
    color: 0xffa842,
    transparent: true,
    opacity: 0.16,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  fxDisposables.push(glaiveCoreMat, glaiveFlameMat);

  const glaivePlaneA = new THREE.Mesh(glaivePlaneGeo, glaiveCoreMat);
  glaivePlaneA.renderOrder = 4;
  const glaivePlaneB = new THREE.Mesh(glaivePlaneGeo, glaiveFlameMat);
  glaivePlaneB.rotation.y = Math.PI * 0.5;
  glaivePlaneB.scale.set(1.32, 1.02, 1.0);
  glaivePlaneB.renderOrder = 4;
  glaiveAuraGroup.add(glaivePlaneA, glaivePlaneB);

  // 2. Gwyndolin Sunburst Crown Astral Halo (anchored to `head` at [0, crownTopY - headPos.y, -0.08])
  const crownHaloGroup = new THREE.Group();
  crownHaloGroup.name = 'AldrichSunburstCrownHaloFX';
  crownHaloGroup.position.set(0, CROWN_TOP_Y_RAW - HEAD_POS_RAW[1], -0.08);
  bones.head.add(crownHaloGroup);

  const haloTex = createAstralHaloTexture(THREE);
  const crownOuterGeo = new THREE.RingGeometry(0.56, 0.68, 32);
  const crownInnerGeo = new THREE.RingGeometry(0.38, 0.43, 28);
  const crownGlowGeo = new THREE.PlaneGeometry(1.18, 1.18);
  const crownOuterMat = new THREE.MeshBasicMaterial({
    color: 0xd9a8ff,
    transparent: true,
    opacity: 0.42,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  const crownInnerMat = new THREE.MeshBasicMaterial({
    color: 0xffd268,
    transparent: true,
    opacity: 0.34,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  const crownGlowMat = new THREE.MeshBasicMaterial({
    map: haloTex,
    color: 0xc278ff,
    transparent: true,
    opacity: 0.26,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  fxDisposables.push(
    haloTex, crownOuterGeo, crownInnerGeo, crownGlowGeo,
    crownOuterMat, crownInnerMat, crownGlowMat
  );

  const crownOuterRing = new THREE.Mesh(crownOuterGeo, crownOuterMat);
  crownOuterRing.renderOrder = 3;
  const crownInnerRing = new THREE.Mesh(crownInnerGeo, crownInnerMat);
  crownInnerRing.position.z = -0.015;
  crownInnerRing.renderOrder = 3;
  const crownGlowDisc = new THREE.Mesh(crownGlowGeo, crownGlowMat);
  crownGlowDisc.position.z = -0.03;
  crownGlowDisc.renderOrder = 3;
  crownHaloGroup.add(crownOuterRing, crownInnerRing, crownGlowDisc);

  // 3. Astral Breath Beam Conduit (in boss.root space, hidden except during astral_breath active fire [0.85, 3.20])
  const beamConduit = new THREE.Group();
  beamConduit.name = 'AldrichAstralBeamConduit';
  const conduitMats = [];
  for (const [rTop, rBot, color, opacity] of [
    [0.20, 0.32, 0xf2d4ff, 0.90],
    [0.48, 0.76, 0xb84aff, 0.42],
  ]) {
    const cGeo = new THREE.CylinderGeometry(rTop, rBot, 1, 14, 1, true);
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
    fxDisposables.push(cGeo, cMat);
  }
  beamConduit.visible = false;

  // Attach model & beam conduit directly into boss.root
  boss.root.add(model, beamConduit);

  /* ===== ANIMATION SCRATCH & CRITICALLY-DAMPED SPRING STATE (ZERO PER-FRAME GC) ===== */
  const euler = new THREE.Euler();
  const deltaQ = new THREE.Quaternion();
  const vStart = new THREE.Vector3();
  const vEnd = new THREE.Vector3();
  const vDir = new THREE.Vector3();
  const colLow = new THREE.Color();
  const colMid = new THREE.Color();
  const colHigh = new THREE.Color();
  const colFlash = new THREE.Color(0.94, 0.86, 1.0);
  const colRimP1 = new THREE.Color(0xa664ff);
  const colRimP2 = new THREE.Color(0xd876d4);
  const colRimP3 = new THREE.Color(0xffb852);
  const underTurnSig = new Float32Array(4);
  const tailTurnSig = new Float32Array(7);
  const crownHaloBaseY = CROWN_TOP_Y_RAW - HEAD_POS_RAW[1];
  const lastPos = new THREE.Vector3(
    boss.pos ? finite(boss.pos.x, 0) : 0,
    boss.pos ? finite(boss.pos.y, 0) : 0,
    boss.pos ? finite(boss.pos.z, 0) : 0
  );
  let lastYaw = finite(boss.yaw, 0);

  // Pre-allocated flat spring velocity store for all state/envelope/turn channels
  const sv = {
    p2: 0, p3: 0,
    pursue: 0, slitherSpd: 0,
    starfall: 0, breath: 0, supernova: 0, dive: 0, cataclysm: 0, phaseShift: 0, stagger: 0,
    roar: 0, psCoil: 0,
    breathCharge: 0, breathFire: 0,
    novaPull: 0, novaBurst: 0,
    cataSpin: 0, cataPulse: 0, starPulse: 0,
    diveCoil: 0, diveAscent: 0, divePlunge: 0, diveSlam: 0, diveSweep: 0,
    airborne: 0, leapProg: 0, strafe: 0, fwd: 0, charge: 0,
    turnHead: 0, turnMid: 0, turnBase: 0, turnTail1: 0, turnTail2: 0, turnTail3: 0,
    fbSpeed: 0, fbVFwd: 0, fbVRight: 0, fbYawVel: 0,
    deathP: 0, glaiveSurge: 0, crownSurge: 0, castPulse: 0, hurtRecoil: 0, hoverY: 0,
  };
  const svKeys = Object.keys(sv);

  function zeroSpringVelocities() {
    for (let i = 0; i < svKeys.length; i++) sv[svKeys[i]] = 0;
  }

  let pursueWeight = 0;
  let slitherSpeed = 0;
  let slitherPhase = 0;
  let clock = 0;
  let phase2Mix = finite(boss.phase, 1) >= 2 ? 1 : 0;
  let phase3Mix = finite(boss.phase, 1) >= 3 ? 1 : 0;
  let starfallWeight = 0;
  let breathWeight = 0;
  let supernovaWeight = 0;
  let diveWeight = 0;
  let cataclysmWeight = 0;
  let phaseShiftWeight = 0;
  let staggerWeight = 0;
  let roarWeight = 0;
  let psCoilWeight = 0;
  let breathChargeW = 0;
  let breathFireW = 0;
  let novaPullW = 0;
  let novaBurstW = 0;
  let cataSpinW = 0;
  let cataPulseW = 0;
  let starPulseW = 0;
  let diveCoilW = 0;
  let diveAscentW = 0;
  let divePlungeW = 0;
  let diveSlamW = 0;
  let diveSweepW = 0;
  let airborneS = 0;
  let leapProgS = 0;
  let strafeS = 0;
  let fwdS = 0;
  let chargeS = 0;
  // Cascaded spring-damped turn-lead delay chain for living serpentine S-curve bending down underspine_1..4 & tail_1..7
  let turnHead = 0;
  let turnMid = 0;
  let turnBase = 0;
  let turnTail1 = 0;
  let turnTail2 = 0;
  let turnTail3 = 0;
  // Fallback locomotion estimators (used when !boss.locoVersion in unit tests)
  let fbSpeed = 0;
  let fbVFwd = 0;
  let fbVRight = 0;
  let fbYawVel = 0;
  let deathP = 0;
  let glaiveSurge = 0;
  let crownSurge = 0;
  let castPulse = 0;
  let hurtRecoil = 0;
  let hoverY = 0;
  let soleMinY = 0;
  let disposed = false;

  let curDt = 0;
  let snapPose = true;
  function pose(part, rx, ry = 0, rz = 0, order = 'XZY', smoothTime = 0.095) {
    const tx = finite(rx, 0);
    const ty = finite(ry, 0);
    const tz = finite(rz, 0);
    if (snapPose || curDt <= 0) {
      part.cx = tx;
      part.cy = ty;
      part.cz = tz;
      part.vx = 0;
      part.vy = 0;
      part.vz = 0;
    } else {
      const st = smoothTime > 0.0001 ? smoothTime : 0.0001;
      const omega = 2.0 / st;
      const x = omega * curDt;
      const exp = 1.0 / (1.0 + x + 0.48 * x * x + 0.235 * x * x * x);

      const dx = part.cx - tx;
      const vx = Number.isFinite(part.vx) ? part.vx : 0;
      const tmpX = (vx + omega * dx) * curDt;
      const nvx = (vx - omega * tmpX) * exp;
      const ncx = tx + (dx + tmpX) * exp;
      part.vx = Number.isFinite(nvx) ? nvx : 0;
      part.cx = Number.isFinite(ncx) ? ncx : tx;

      const dy = part.cy - ty;
      const vy = Number.isFinite(part.vy) ? part.vy : 0;
      const tmpY = (vy + omega * dy) * curDt;
      const nvy = (vy - omega * tmpY) * exp;
      const ncy = ty + (dy + tmpY) * exp;
      part.vy = Number.isFinite(nvy) ? nvy : 0;
      part.cy = Number.isFinite(ncy) ? ncy : ty;

      const dz = part.cz - tz;
      const vz = Number.isFinite(part.vz) ? part.vz : 0;
      const tmpZ = (vz + omega * dz) * curDt;
      const nvz = (vz - omega * tmpZ) * exp;
      const ncz = tz + (dz + tmpZ) * exp;
      part.vz = Number.isFinite(nvz) ? nvz : 0;
      part.cz = Number.isFinite(ncz) ? ncz : tz;
    }
    deltaQ.setFromEuler(euler.set(part.cx, part.cy, part.cz, order));
    part.bone.quaternion.copy(part.rest).multiply(deltaQ);
  }

  function getWorldGlaiveTip(out) {
    const target = out || new THREE.Vector3();
    boss.root.updateMatrixWorld(true);
    return glaiveTipAnchor.getWorldPosition(target);
  }

  function clearAttackFX() {
    beamConduit.visible = false;
    glaiveSurge = 0;
    crownSurge = 0;
    castPulse = 0;
    sv.glaiveSurge = 0;
    sv.crownSurge = 0;
    sv.castPulse = 0;
    glaiveCoreMat.opacity = 0.22;
    glaiveFlameMat.opacity = 0.14;
    glaiveAuraGroup.scale.set(1, 1, 1);
  }

  /* ===== SILKY CRITICALLY-DAMPED 26-BONE 3-PHASE SERPENTINE DEITY CHOREOGRAPHY ===== */
  function update(dt, t = 0, initial = false) {
    if (disposed) return;
    if (!initial && (!Number.isFinite(dt) || dt <= 0)) return;

    const safeDt = initial ? 0 : clamp(dt, 0, 0.1);
    curDt = safeDt;
    snapPose = !!initial;
    const dampW = (cur, tgt, key, smoothT) => {
      if (initial) {
        sv[key] = 0;
        return finite(tgt, 0);
      }
      return springDamp(cur, tgt, sv, key, smoothT, safeDt);
    };

    const bx = boss.pos ? finite(boss.pos.x, 0) : 0;
    const by = boss.pos ? finite(boss.pos.y, 0) : 0;
    const bz = boss.pos ? finite(boss.pos.z, 0) : 0;
    const curYaw = finite(boss.visYaw, finite(boss.yaw, 0));
    const dx = bx - lastPos.x;
    const dz = bz - lastPos.z;
    const rawMove = initial ? 0 : Math.hypot(dx, dz);
    const dMove = rawMove < 4.5 ? rawMove : 0;
    const dYaw = initial ? 0 : Math.atan2(Math.sin(curYaw - lastYaw), Math.cos(curYaw - lastYaw));
    lastPos.set(bx, by, bz);
    lastYaw = curYaw;

    const phase = finite(boss.phase, 1);
    const isP2 = phase >= 2;
    const isP3 = phase >= 3;
    const state = boss.state || 'idle';
    const attackId = state === 'attack' ? (boss.attackId || '') : '';
    const st = finite(boss.stateT, 0);
    const stagT = finite(boss.staggeredT, 0);
    const dying = finite(boss.dying, 0);
    const hurt = clamp(finite(boss.hurt, 0), 0, 1);

    const isDead = dying > 0 || state === 'dead' || !!boss.dead;
    const isStaggered = !isDead && (stagT > 0 || state === 'staggered');
    const isPhaseShift = !isDead && state === 'phase_shift';
    const isStarfall = !isDead && attackId === 'void_starfall';
    const isBreath = !isDead && attackId === 'astral_breath';
    const isSupernova = !isDead && attackId === 'gravity_supernova';
    const isDive = !isDead && attackId === 'dive_bomb';
    const isCataclysm = !isDead && attackId === 'void_cataclysm';

    // Shared Smooth-Locomotion Contract (boss.locoVersion >= 1) with clean fallback for unit tests
    const hasLoco = finite(boss.locoVersion, 0) >= 1;
    const maxSpd = Math.max(1.0, finite(boss.maxSpeed, 5.0));
    let speedNorm = 0;
    let vFwd = 0;
    let vRight = 0;
    let turnLead = 0;
    let lungeFactor = 0;
    let airborne = 0;
    let leapProgress = 0;
    let castCharge = 0;

    if (hasLoco) {
      const mSpd = Math.max(0, finite(boss.moveSpeed, 0));
      speedNorm = clamp(finite(boss.speedNorm, mSpd / maxSpd), 0, 1.5);
      vFwd = finite(boss.vFwd, 0);
      vRight = finite(boss.vRight, 0);
      const yVel = finite(boss.turnRate, finite(boss.yawVel, 0));
      turnLead = clamp(finite(boss.turnLead, clamp(yVel / 3.2, -1, 1)), -1, 1);
      lungeFactor = clamp(finite(boss.lungeFactor, 0), 0, 1);
      airborne = clamp(finite(boss.airborne, 0), 0, 1);
      leapProgress = clamp(finite(boss.leapProgress, 0), 0, 1);
      castCharge = clamp(finite(boss.castCharge, 0), 0, 1);
    } else {
      const validStep = !initial && safeDt > 1e-4 && rawMove < 4.5;
      const rawSpd = validStep ? dMove / safeDt : 0;
      const sinY = Math.sin(curYaw);
      const cosY = Math.cos(curYaw);
      const rawFwd = validStep ? (dx * sinY + dz * cosY) / safeDt : 0;
      const rawRight = validStep ? (dx * cosY - dz * sinY) / safeDt : 0;
      const rawYawV = !initial && safeDt > 1e-4 && Math.abs(dYaw) < 2.5 ? dYaw / safeDt : 0;
      fbSpeed = dampW(fbSpeed, rawSpd, 'fbSpeed', 0.11);
      fbVFwd = dampW(fbVFwd, rawFwd, 'fbVFwd', 0.11);
      fbVRight = dampW(fbVRight, rawRight, 'fbVRight', 0.11);
      fbYawVel = dampW(fbYawVel, rawYawV, 'fbYawVel', 0.13);
      speedNorm = clamp(fbSpeed / maxSpd, 0, 1.5);
      vFwd = fbVFwd;
      vRight = fbVRight;
      turnLead = clamp(fbYawVel / 3.2, -1, 1);
      if (isDive && st <= 1.06) {
        leapProgress = clamp(st / 1.05, 0, 1);
        airborne = Math.sin(Math.PI * leapProgress);
      }
      if (isSupernova && (!!boss.vortexActive || st < 1.62)) {
        castCharge = smoothstep(0.0, 1.55, st);
      } else if (isBreath && st < 0.94) {
        castCharge = smoothstep(0.0, 0.88, st);
      }
    }

    if (isDead) {
      speedNorm = 0;
      vFwd = 0;
      vRight = 0;
      turnLead = 0;
      lungeFactor = 0;
      airborne = 0;
      castCharge = 0;
    }

    // Critically-damped 3-phase & combat state envelopes (zero snap, zero overshoot, C1 velocity across 30/60/120 FPS!)
    phase2Mix = dampW(phase2Mix, isP2 ? 1 : 0, 'p2', 0.28);
    phase3Mix = dampW(phase3Mix, isP3 ? 1 : 0, 'p3', 0.28);
    const phaseHeat = clamp(phase2Mix * 0.55 + phase3Mix * 0.45, 0, 1);

    starfallWeight = dampW(starfallWeight, isStarfall ? 1 : 0, 'starfall', 0.15);
    breathWeight = dampW(breathWeight, isBreath ? 1 : 0, 'breath', 0.12);
    supernovaWeight = dampW(supernovaWeight, isSupernova ? 1 : 0, 'supernova', 0.13);
    diveWeight = dampW(diveWeight, isDive ? 1 : 0, 'dive', 0.09);
    cataclysmWeight = dampW(cataclysmWeight, isCataclysm ? 1 : 0, 'cataclysm', 0.13);
    phaseShiftWeight = dampW(phaseShiftWeight, isPhaseShift ? 1 : 0, 'phaseShift', 0.15);
    staggerWeight = dampW(staggerWeight, isStaggered ? 1 : 0, 'stagger', 0.16);
    hurtRecoil = dampW(hurtRecoil, isDead ? 0 : hurt, 'hurtRecoil', 0.065);

    // Velocity-driven continuous pursueWeight & slitherSpeed (zero step jump; active in pursue, circling & cataclysm!)
    const targetSlitherSpd = isDead
      ? 0
      : clamp(speedNorm + cataclysmWeight * 0.72 + lungeFactor * 0.55, 0, 1.5);
    slitherSpeed = dampW(slitherSpeed, targetSlitherSpd, 'slitherSpd', 0.14);

    const targetPursueW = isDead
      ? 0
      : clamp(speedNorm * 0.92 + cataclysmWeight * 0.32 + lungeFactor * 0.42, 0, 1.1);
    pursueWeight = dampW(pursueWeight, targetPursueW, 'pursue', 0.14);

    // Smooth aerial, lateral strafe & cascaded critically-damped serpentine turn-banking chain
    airborneS = dampW(airborneS, airborne, 'airborne', 0.085);
    if (isDive) {
      const targetLp = hasLoco && leapProgress > 0 ? leapProgress : clamp(st / 1.05, 0, 1);
      leapProgS = dampW(leapProgS, targetLp, 'leapProg', 0.075);
    } else {
      leapProgS = dampW(leapProgS, 0, 'leapProg', 0.16);
    }
    strafeS = dampW(strafeS, clamp(vRight / maxSpd, -1.2, 1.2), 'strafe', 0.13);
    fwdS = dampW(fwdS, clamp(vFwd / maxSpd, -1.2, 1.5), 'fwd', 0.13);
    chargeS = dampW(chargeS, castCharge, 'charge', 0.12);

    // Cascaded spring-damped phase-delayed turn-banking chain down underspine_1..4 & tail_1..7
    turnHead = dampW(turnHead, turnLead, 'turnHead', 0.085);
    turnMid = dampW(turnMid, turnHead, 'turnMid', 0.130);
    turnBase = dampW(turnBase, turnMid, 'turnBase', 0.185);
    turnTail1 = dampW(turnTail1, turnBase, 'turnTail1', 0.235);
    turnTail2 = dampW(turnTail2, turnTail1, 'turnTail2', 0.290);
    turnTail3 = dampW(turnTail3, turnTail2, 'turnTail3', 0.350);

    // 2.6s Serpentine Deity Collapse death progress
    const targetDeathP = isDead ? (dying > 0 ? clamp(1 - dying / 2.6, 0, 1) : 1) : 0;
    if (initial || !isDead) {
      deathP = targetDeathP;
      sv.deathP = 0;
    } else {
      deathP = springDamp(deathP, targetDeathP, sv, 'deathP', 0.095, safeDt);
    }

    const aliveFactor = 1 - smoothstep(0.0, 0.25, deathP);
    clock += safeDt * (1.55 + phase2Mix * 0.35 + phase3Mix * 0.45) * (0.20 + 0.80 * aliveFactor);
    const breathWave = Math.sin(clock) * aliveFactor;
    // Dual-harmonic ethereal hover-glide bobbing for Gwyndolin's upper deity torso & sunburst halo
    const rawHover = (Math.sin(clock * 0.92) * 0.68 + Math.sin(clock * 1.84 + 0.75) * 0.32)
      * (0.65 + 0.35 * pursueWeight) * aliveFactor * (1 - staggerWeight * 0.65);
    hoverY = dampW(hoverY, rawHover, 'hoverY', 0.14);

    // Velocity-driven continuous living serpentine tail phase (smooth slitherSpeed, zero hard jumps)
    const baseSlitherRate =
      (1.55 + phase2Mix * 0.65 + phase3Mix * 0.95 + slitherSpeed * 3.85 + cataclysmWeight * 1.45 - staggerWeight * 0.85) *
      aliveFactor;
    slitherPhase += safeDt * Math.max(0.25 * aliveFactor, baseSlitherRate);

    /* --- ATTACK CHOREOGRAPHY ENVELOPES (ALL CRITICALLY-DAMPED — ZERO SNAP!) --- */
    // 1. Void Starfall: rear tall & channel rhythmic meteor volleys (0.42 + k * spacing)
    let rawStarPulse = 0;
    if (isStarfall) {
      const spacing = isP3 ? 0.20 : 0.27;
      const count = isP3 ? 12 : isP2 ? 9 : 6;
      const volleyWindow = smoothstep(0.22, 0.42, st) * (1 - smoothstep(0.42 + count * spacing + 0.3, 0.42 + count * spacing + 0.9, st));
      rawStarPulse = volleyWindow * (0.5 + 0.5 * Math.sin(Math.max(0, st - 0.35) * (Math.PI * 2 / spacing)));
    }
    starPulseW = dampW(starPulseW, rawStarPulse, 'starPulse', 0.075);
    const starPulse = starPulseW;

    // 2. Astral Breath: coil back charge (0..0.92s) -> forward glaive sweep (0.92..3.17s)
    let rawBreathCharge = 0;
    let rawBreathFire = 0;
    const breathConduitActive = isBreath && st >= 0.85 && st <= 3.20;
    if (isBreath) {
      rawBreathCharge = smoothstep(0.0, 0.18, st) * (1 - smoothstep(0.76, 0.94, st));
      rawBreathFire = smoothstep(0.84, 0.98, st) * (1 - smoothstep(3.06, 3.28, st));
    }
    breathChargeW = dampW(breathChargeW, rawBreathCharge, 'breathCharge', 0.085);
    breathFireW = dampW(breathFireW, rawBreathFire, 'breathFire', 0.080);
    const breathCharge = breathChargeW;
    const breathFire = breathFireW;

    // 3. Gravity Supernova: vortex coil pull (0..1.65s or b.vortexActive) -> explosive outward detonation!
    let rawNovaPull = 0;
    let rawNovaBurst = 0;
    if (isSupernova) {
      const pulling = !!boss.vortexActive || st < 1.62;
      rawNovaPull = pulling ? smoothstep(0.0, 0.26, st) * (1 - smoothstep(1.56, 1.68, st)) : 0;
      rawNovaBurst = smoothstep(1.58, 1.72, st) * (1 - smoothstep(2.05, 2.28, st));
    }
    novaPullW = dampW(novaPullW, rawNovaPull, 'novaPull', 0.085);
    novaBurstW = dampW(novaBurstW, rawNovaBurst, 'novaBurst', 0.075);
    const novaPull = novaPullW;
    const novaBurst = novaBurstW;

    // 4. Dive Bomb: 4-beat smooth dramatic sequence (Launch Coil -> Apex Aerial Tuck -> Spear Plunge -> Slam & Sweeping Unfurl!)
    let rawDiveCoil = 0;
    let rawDiveAscent = 0;
    let rawDivePlunge = 0;
    let rawDiveSlam = 0;
    let rawDiveSweep = 0;
    const diveActive = Math.max(diveWeight, airborneS);
    if (diveActive > 0.001) {
      const lp = isDive ? leapProgS : clamp(st / 1.05, 0, 1);
      const airMask = Math.max(diveWeight, airborneS);
      rawDiveCoil = isDive ? smoothstep(0.0, 0.06, lp) * (1 - smoothstep(0.10, 0.20, lp)) * diveWeight : 0;
      rawDiveAscent = smoothstep(0.06, 0.20, lp) * (1 - smoothstep(0.42, 0.58, lp)) * airMask;
      rawDivePlunge = smoothstep(0.44, 0.62, lp) * (1 - smoothstep(0.95, 1.0, lp)) * airMask;
      rawDiveSlam = isDive ? smoothstep(0.98, 1.07, st) * (1 - smoothstep(1.30, 1.54, st)) * diveWeight : 0;
      rawDiveSweep = isDive ? smoothstep(1.22, 1.40, st) * (1 - smoothstep(1.62, 1.82, st)) * diveWeight : 0;
    }
    diveCoilW = dampW(diveCoilW, rawDiveCoil, 'diveCoil', 0.065);
    diveAscentW = dampW(diveAscentW, rawDiveAscent, 'diveAscent', 0.085);
    divePlungeW = dampW(divePlungeW, rawDivePlunge, 'divePlunge', 0.075);
    diveSlamW = dampW(diveSlamW, rawDiveSlam, 'diveSlam', 0.070);
    diveSweepW = dampW(diveSweepW, rawDiveSweep, 'diveSweep', 0.105);
    const diveCoil = diveCoilW;
    const diveAscent = diveAscentW;
    const divePlunge = divePlungeW;
    const diveSlam = diveSlamW;
    const diveSweep = diveSweepW;

    // 5. Void Cataclysm (P3 Ultimate, 4 bursts @ 0.45 + k*0.58s, bosses.js spins b.yaw += 1.4*dt)
    let rawCataPulse = 0;
    let rawCataSpin = 0;
    if (isCataclysm) {
      rawCataSpin = smoothstep(0.18, 0.36, st) * (1 - smoothstep(2.82, 3.05, st));
      for (let k = 0; k < 4; k++) {
        rawCataPulse = Math.max(rawCataPulse, gaussian(st, 0.45 + k * 0.58, 0.14));
      }
    }
    cataSpinW = dampW(cataSpinW, rawCataSpin, 'cataSpin', 0.12);
    cataPulseW = dampW(cataPulseW, rawCataPulse, 'cataPulse', 0.075);
    const cataSpin = cataSpinW;
    const cataPulse = cataPulseW;

    // 6. Phase Shift (0..1.25s): coil -> towering serpentine rear-up roar!
    const rawPsCoil = isPhaseShift ? gaussian(st, 0.22, 0.16) : 0;
    const rawPsRoar = isPhaseShift ? smoothstep(0.30, 0.54, st) * (1 - smoothstep(1.00, 1.25, st)) : 0;
    psCoilWeight = dampW(psCoilWeight, rawPsCoil, 'psCoil', 0.085);
    roarWeight = dampW(roarWeight, rawPsRoar, 'roar', 0.115);
    const psCoil = psCoilWeight;
    const psRoar = roarWeight;

    const tremor = (breathFire > 0.2 || novaPull > 0.35 || cataSpin > 0.35)
      ? Math.sin((Number.isFinite(t) ? t : clock) * 28.0) * 0.022
      : 0;

    // Combat FX surge envelopes (keep attack-only glaive surge separate from idle phase glow)
    const targetCastPulse = isDead
      ? 0
      : clamp(
          starPulse * 0.95 +
          breathFire * 1.10 +
          novaBurst * 1.25 +
          diveSlam * 1.15 +
          diveSweep * 0.55 +
          cataPulse * 1.15 +
          psRoar * 1.10,
          0,
          1.25
        );
    castPulse = dampW(castPulse, targetCastPulse, 'castPulse', 0.08);

    const targetGlaiveSurge = isDead
      ? 0
      : clamp(
          starfallWeight * 0.80 +
          breathWeight * 0.95 +
          supernovaWeight * 0.90 +
          diveWeight * 0.88 +
          cataclysmWeight * 1.08 +
          psRoar * 1.08 +
          castPulse * 0.35,
          0,
          1.25
        );
    glaiveSurge = dampW(glaiveSurge, targetGlaiveSurge, 'glaiveSurge', 0.09);

    const targetCrownSurge = isDead
      ? 0
      : clamp(
          phase2Mix * 0.38 +
          phase3Mix * 0.42 +
          starfallWeight * 0.72 +
          breathFire * 0.76 +
          novaPull * 0.92 +
          novaBurst * 1.15 +
          cataclysmWeight * 0.96 +
          psRoar * 1.15 +
          chargeS * 0.32,
          0,
          1.25
        );
    crownSurge = dampW(crownSurge, targetCrownSurge, 'crownSurge', 0.10);

    // Death serpentine collapse stages
    const dStage1 = smoothstep(0.0, 0.56, deathP);
    const dStage2 = smoothstep(0.24, 0.98, deathP);

    /* === 1. ROOT & PELVIS (KEEP SOLID SLUDGE BASE FLUSH AT y = 0!) === */
    pose(rigBones.root, 0, 0, 0, 'YXZ', 0.06);
    // Preserve #299 astral_breath horizontal glaive-to-beam alignment by dampening turn-bend during breath
    const breathLock = 1 - breathWeight * 0.90;
    const strafeBank = strafeS * aliveFactor * breathLock;
    const turnBank = turnHead * aliveFactor * breathLock;
    // Pelvis sits inside the solid sludge mass; keep translations grounded and only subtle slither yaw/roll
    const slitherSway = Math.sin(slitherPhase) * (0.045 + 0.055 * pursueWeight + 0.035 * phaseHeat);
    const pelvisRx = isDead
      ? 0.08 * dStage1
      : 0.04 * pursueWeight + 0.08 * diveCoil - 0.11 * diveAscent + 0.15 * divePlunge - 0.06 * diveSweep + 0.06 * novaPull - 0.05 * psRoar;
    const pelvisRy = isDead ? 0.05 * dStage2 : slitherSway * 1.25 + turnBase * 0.12 * aliveFactor * breathLock;
    const pelvisRz = isDead ? -0.04 * dStage2 : -slitherSway * 0.45 - strafeBank * 0.06 - turnBase * 0.055 * aliveFactor * breathLock;
    pose(rigBones.pelvis, pelvisRx, pelvisRy, pelvisRz, 'YXZ', 0.11);

    // Keep pelvis rest position clean (no underground sink!)
    rigBones.pelvis.bone.position.copy(rigBones.pelvis.restPos);
    if (deathP > 0.001) {
      // Gentle settle within sludge thickness while keeping solid base flush near y = 0
      rigBones.pelvis.bone.position.y = rigBones.pelvis.restPos.y - 0.05 * dStage2;
    }

    /* === 2. SERPENTINE UNDERSPINE_1..4, SPINE & CHEST === */
    // Coordinate check: rx > 0 pitches torso FORWARD/DOWN (+Y -> +Z); rx < 0 rears torso TALL/BACKWARD!
    // 4-beat aerial dive_bomb torso pitch: launch coil -> regal skyward arch -> razor spear plunge -> impact slam -> sweeping rise-out!
    const aerialDivePitch = 0.22 * diveCoil - 0.36 * diveAscent + 0.50 * divePlunge + 0.14 * airborneS * (divePlunge - diveAscent) - 0.18 * diveSweep;
    const totalTorsoPitch = isDead
      ? 0
      : 0.22 * pursueWeight + 0.08 * fwdS * aliveFactor * breathLock - 0.032 * hoverY -
        0.34 * starfallWeight - 0.08 * starPulse -
        0.24 * breathCharge + 0.46 * breathFire +
        0.36 * novaPull - 0.30 * novaBurst +
        aerialDivePitch + 0.42 * diveSlam +
        0.10 * cataSpin +
        0.24 * psCoil - 0.42 * psRoar +
        0.48 * staggerWeight;

    const totalTorsoYaw = isDead
      ? 0
      : -slitherSway * 1.15 -
        0.36 * breathCharge + 0.08 * breathFire -
        0.28 * diveAscent + 0.36 * diveSlam - 0.32 * diveSweep +
        0.24 * cataSpin + 0.18 * cataPulse;

    // Gentle ethereal hover-glide lift on underspine_1 only (keeps solid sludge minY strictly flush at floor!)
    rigBones.underspine_1.bone.position.copy(rigBones.underspine_1.restPos);
    if (!isDead) {
      rigBones.underspine_1.bone.position.y = rigBones.underspine_1.restPos.y + hoverY * 0.032;
    }

    // Phase-delayed turn-bend signals down the serpentine stalk (underspine_1 = base -> underspine_4 = upper)
    underTurnSig[0] = turnBase * 0.72;
    underTurnSig[1] = turnBase * 0.45 + turnMid * 0.55;
    underTurnSig[2] = turnMid;
    underTurnSig[3] = turnMid * 0.35 + turnHead * 0.65;

    for (let i = 0; i < 4; i++) {
      const w = UNDER_WEIGHTS[i];
      const wavePhase = clock * 1.05 - i * 0.55;
      const slitherLat = Math.sin(slitherPhase - (3 - i) * 0.38) * (0.025 + 0.068 * pursueWeight + 0.025 * phaseHeat);
      const turnBend = underTurnSig[i] * aliveFactor * breathLock;
      let uRx, uRy, uRz;
      if (isDead) {
        // Dramatic serpentine collapse forward & downward onto the dark sludge mass (head stays cleanly above y = 0!)
        uRx = DEAD_UNDER_1[i] * dStage1 + DEAD_UNDER_2[i] * dStage2;
        uRy = (i % 2 === 0 ? 0.04 : -0.03) * dStage2;
        uRz = -0.04 * dStage2;
      } else {
        uRx = totalTorsoPitch * w + Math.sin(wavePhase) * 0.020 * aliveFactor + tremor * 0.35;
        uRy = totalTorsoYaw * w + slitherLat * 0.88 + turnBend * (0.105 + 0.028 * i);
        uRz = -slitherLat * 0.46 - turnBend * (0.056 + 0.010 * i) - strafeBank * 0.048 +
          Math.sin(clock * 0.85 - i * 0.4) * 0.018 * aliveFactor + staggerWeight * 0.04 * Math.sin(clock * 2.1);
      }
      pose(underSpineBones[i], uRx, uRy, uRz, 'YXZ', UNDER_SMOOTH_T[i]);
    }

    const spineRx = isDead
      ? 0.20 * dStage2
      : 0.015 + 0.024 * breathWave + totalTorsoPitch * 0.30 + 0.14 * staggerWeight;
    const spineRy = isDead
      ? 0.05 * dStage2
      : totalTorsoYaw * 0.32 - slitherSway * 0.45 + turnBank * 0.14;
    const spineRz = isDead
      ? -0.05 * dStage2
      : -slitherSway * 0.24 - turnBank * 0.072 - strafeBank * 0.058 + 0.04 * cataSpin - 0.08 * diveSweep + staggerWeight * 0.05;
    pose(rigBones.spine, spineRx, spineRy, spineRz, 'YXZ', 0.105);

    const chestRx = isDead
      ? 0.24 * dStage2
      : -0.015 - 0.024 * breathWave - 0.018 * hoverY + totalTorsoPitch * 0.28 + 0.16 * staggerWeight - 0.11 * hurtRecoil + tremor;
    const chestRy = isDead
      ? -0.05 * dStage2
      : totalTorsoYaw * 0.42 + 0.14 * starPulse + turnBank * 0.16;
    const chestRz = isDead
      ? 0.04 * dStage2
      : 0.05 * cataSpin - 0.06 * diveSlam + 0.10 * diveSweep - turnBank * 0.062 - strafeBank * 0.048;
    pose(rigBones.chest, chestRx, chestRy, chestRz, 'YXZ', 0.095);

    /* === 3. NECK & GWYNDOLIN SUNBURST CROWNED HEAD === */
    const busyMask = clamp(
      pursueWeight + starfallWeight + breathWeight + supernovaWeight + diveWeight + cataclysmWeight + staggerWeight + phaseShiftWeight,
      0,
      1
    );
    const idleHeadScan = (1 - busyMask) * 0.18 * Math.sin(clock * 0.48);
    const idleHeadTilt = (1 - busyMask) * 0.06 * Math.sin(clock * 0.36);

    const neckRx = isDead
      ? 0.20 * dStage2
      : -totalTorsoPitch * 0.42 + 0.22 * staggerWeight - 0.18 * starfallWeight - 0.22 * psRoar + 0.14 * divePlunge - 0.08 * diveSweep;
    const neckRy = isDead ? 0.04 * dStage2 : -totalTorsoYaw * 0.28 + turnBank * 0.14;
    pose(rigBones.neck, neckRx, neckRy, -turnBank * 0.035, 'YXZ', 0.085);

    const headRx = isDead
      ? 0.28 * dStage2
      : 0.015 + 0.018 * breathWave + 0.014 * hoverY - totalTorsoPitch * 0.34 + 0.28 * staggerWeight -
        0.16 * starfallWeight - 0.24 * psRoar + 0.12 * divePlunge - 0.09 * hurtRecoil;
    const headRy = isDead
      ? 0.12 * dStage2
      : idleHeadScan - totalTorsoYaw * 0.34 + turnBank * 0.24 + staggerWeight * 0.14 * Math.sin(clock * 1.5);
    const headRz = isDead
      ? -0.18 * dStage2
      : idleHeadTilt - turnBank * 0.072 - strafeBank * 0.032 + staggerWeight * 0.14;
    pose(rigBones.head, headRx, headRy, headRz, 'YXZ', 0.075);

    /* === 4. LEFT ARM (DARKMOON BLESSING / SUMMONING HAND + WING-LIKE GLIDE BANKING) === */
    // Downward arm (-Y) on +X side: rx < 0 swings forward/skyward; rz > 0 abducts outward (+X)
    let clLRx = 0, clLRz = 0;
    let uaLRx = -0.26, uaLRy = 0.12, uaLRz = 0.18;
    let faLRx = -0.46, faLRy = 0.16, faLRz = -0.06;
    let haLRx = -0.14, haLRy = 0.10, haLRz = 0.06;

    if (isDead) {
      clLRx = 0.16 * dStage2;
      clLRz = -0.12 * dStage2;
      uaLRx = -0.28 * dStage1 + 0.22 * dStage2;
      uaLRy = 0.10 * dStage2;
      uaLRz = 0.24 + 0.34 * dStage2;
      faLRx = -0.24 - 0.18 * dStage2;
      faLRy = 0;
      faLRz = 0.06;
      haLRx = 0.18 * dStage2;
    } else {
      // Idle: poised Darkmoon blessing hover; Pursue: fluid sweeping glide with subtle turn-bank lift
      const armHover = 0.036 * hoverY;
      const bankLiftL = clamp(-turnBank * 0.14 - strafeBank * 0.09, -0.18, 0.24);
      clLRz = 0.045 * breathWave + 0.03 * hoverY + bankLiftL * 0.35 + 0.12 * starfallWeight + 0.14 * psRoar;
      uaLRx = lerp(-0.34, 0.18, pursueWeight) + 0.04 * breathWave - armHover;
      uaLRy = 0.14 + turnBank * 0.08;
      uaLRz = lerp(0.22, 0.40, pursueWeight) + 0.035 * breathWave + bankLiftL;
      faLRx = lerp(-0.56, -0.34, pursueWeight) - 0.045 * breathWave - armHover * 0.6;
      faLRy = 0.18;
      faLRz = -0.06 + bankLiftL * 0.25;
      haLRx = -0.16 + 0.05 * Math.sin(clock * 1.4);
      haLRz = 0.08;

      // Void Starfall: left summoning hand raised skyward with rhythmic volley pulses!
      if (starfallWeight > 0.001) {
        uaLRx = lerp(uaLRx, -2.05 - 0.22 * starPulse, starfallWeight);
        uaLRy = lerp(uaLRy, 0.18, starfallWeight);
        uaLRz = lerp(uaLRz, 0.56 + 0.14 * starPulse, starfallWeight);
        faLRx = lerp(faLRx, -0.36 - 0.18 * (1 - starPulse), starfallWeight);
        haLRx = lerp(haLRx, -0.32 - 0.15 * starPulse, starfallWeight);
      }

      // Astral Breath: draws back during charge -> opens wide channeling astral sweep
      if (breathWeight > 0.001) {
        uaLRx = lerp(uaLRx, 0.24 * breathCharge - 0.72 * breathFire + tremor, breathWeight);
        uaLRz = lerp(uaLRz, 0.34 * breathCharge + 0.78 * breathFire, breathWeight);
        faLRx = lerp(faLRx, -0.76 * breathCharge - 0.28 * breathFire, breathWeight);
      }

      // Gravity Supernova: hunches inward drawing gravity -> flings wide open on detonation!
      if (supernovaWeight > 0.001) {
        uaLRx = lerp(uaLRx, -0.82 * novaPull - 0.32 * novaBurst, supernovaWeight);
        uaLRy = lerp(uaLRy, -0.46 * novaPull + 0.24 * novaBurst, supernovaWeight);
        uaLRz = lerp(uaLRz, -0.10 * novaPull + 1.24 * novaBurst, supernovaWeight);
        faLRx = lerp(faLRx, -1.12 * novaPull - 0.16 * novaBurst, supernovaWeight);
      }

      // Dive Bomb: launch coil -> streamlined aerial tuck -> plunging balance -> wide sweeping flourish out!
      if (diveWeight > 0.001) {
        const dUaLRx = -0.58 * diveCoil - 1.32 * diveAscent + 0.48 * divePlunge + 0.54 * diveSlam - 0.42 * diveSweep;
        const dUaLRz = -0.08 * diveCoil + 0.76 * diveAscent + 0.46 * divePlunge + 0.88 * diveSlam + 1.06 * diveSweep;
        const dFaLRx = -0.82 * diveCoil - 0.42 * diveAscent - 0.24 * divePlunge - 0.18 * diveSlam - 0.28 * diveSweep;
        uaLRx = lerp(uaLRx, dUaLRx, diveWeight);
        uaLRz = lerp(uaLRz, dUaLRz, diveWeight);
        faLRx = lerp(faLRx, dFaLRx, diveWeight);
      }

      // Void Cataclysm (P3): wide open summoning palm sweeping eldritch waves
      if (cataclysmWeight > 0.001) {
        uaLRx = lerp(uaLRx, -0.42 - 0.26 * cataPulse, cataclysmWeight);
        uaLRz = lerp(uaLRz, 1.12 + 0.18 * cataPulse, cataclysmWeight);
        faLRx = lerp(faLRx, -0.24 - 0.14 * cataPulse, cataclysmWeight);
        haLRx = lerp(haLRx, -0.28, cataclysmWeight);
      }

      // Phase Shift: coil inward -> throw arm skyward in Cinder/Abyss roar!
      if (psCoil > 0.001 || psRoar > 0.001) {
        uaLRx += -0.62 * psCoil - 1.62 * psRoar;
        uaLRz += -0.14 * psCoil + 0.86 * psRoar;
        faLRx += -0.84 * psCoil - 0.22 * psRoar;
      }

      // Staggered droop
      if (staggerWeight > 0.001) {
        uaLRx = lerp(uaLRx, 0.24 + 0.05 * Math.sin(clock * 2.2), staggerWeight);
        uaLRz = lerp(uaLRz, 0.16, staggerWeight);
        faLRx = lerp(faLRx, -0.18, staggerWeight);
      }
    }
    pose(rigBones.clavicle_L, clLRx, 0, clLRz, 'XZY', 0.100);
    pose(rigBones.upperarm_L, uaLRx, uaLRy, uaLRz, 'XZY', 0.092);
    pose(rigBones.forearm_L, faLRx, faLRy, faLRz, 'XZY', 0.086);
    pose(rigBones.hand_L, haLRx, haLRy, haLRz, 'XZY', 0.080);

    /* === 5. RIGHT ARM & GRAVELORD NITO GLAIVE === */
    // Downward arm (-Y) on -X side: rx < 0 swings forward/overhead; rz < 0 abducts outward (-X)
    // Glaive bind dir [-0.706, +0.697, +0.124]: rx > 0 pitches tip forward (+Z), rz < 0 stands blade upright (+Y), rz > 0 sweeps horizontal (-X)
    let clRRx = 0, clRRz = 0;
    let uaRRx = -0.14, uaRRy = -0.06, uaRRz = -0.14;
    let faRRx = -0.18, faRRy = -0.04, faRRz = 0.04;
    let haRRx = -0.04, haRRy = -0.04, haRRz = 0;
    let glRx = 0.06, glRy = 0.02, glRz = -0.08;

    if (isDead) {
      // Gravelord Glaive crashes forward-downward beside the collapsing deity
      clRRx = 0.18 * dStage2;
      clRRz = 0.12 * dStage2;
      uaRRx = -0.22 * dStage1 + 0.28 * dStage2;
      uaRRy = -0.12 * dStage2;
      uaRRz = -0.22 - 0.30 * dStage2;
      faRRx = -0.14 + 0.12 * dStage2;
      haRRx = 0.22 * dStage2;
      glRx = 0.62 * dStage2;
      glRy = -0.16 * dStage2;
      glRz = 0.44 * dStage2;
    } else {
      // Idle: regal Darkmoon glaive poise (crown ~9.75m, glaive tip ~10.05m); Pursue: swept back ready to cleave!
      const bankLiftR = clamp(turnBank * 0.12 + strafeBank * 0.08, -0.16, 0.22);
      clRRz = -0.045 * breathWave - 0.025 * hoverY - bankLiftR * 0.30 - 0.12 * starfallWeight - 0.14 * psRoar;
      uaRRx = lerp(0.02, 0.34, pursueWeight) + 0.025 * breathWave;
      uaRRy = lerp(-0.04, -0.22, pursueWeight) + turnBank * 0.06;
      uaRRz = lerp(-0.04, -0.34, pursueWeight) - 0.025 * breathWave - bankLiftR;
      faRRx = lerp(-0.02, -0.08, pursueWeight) - 0.02 * breathWave;
      faRRy = -0.04;
      faRRz = 0.03;
      haRRx = lerp(0.0, 0.10, pursueWeight);
      glRx = lerp(0.06, -0.28, pursueWeight) + 0.022 * Math.sin(clock * 1.15);
      glRy = lerp(0.03, -0.14, pursueWeight);
      glRz = lerp(0.08, 0.14, pursueWeight) - bankLiftR * 0.25;

      // 1) Void Starfall: raises Gravelord Glaive high skyward channeling cosmic starfall!
      if (starfallWeight > 0.001) {
        uaRRx = lerp(uaRRx, -1.78 - 0.24 * starPulse, starfallWeight);
        uaRRy = lerp(uaRRy, -0.16, starfallWeight);
        uaRRz = lerp(uaRRz, -0.44 - 0.12 * starPulse, starfallWeight);
        faRRx = lerp(faRRx, -0.34 - 0.16 * (1 - starPulse), starfallWeight);
        glRx = lerp(glRx, -0.22 - 0.14 * starPulse, starfallWeight);
        glRz = lerp(glRz, -0.52, starfallWeight);
      }

      // 2) Astral Breath: coils glaive back (0..0.92s) -> thrusts glaive horizontally forward along +Z inline with y=3.8m beam!
      if (breathWeight > 0.001) {
        const bUaRx = 0.38 * breathCharge - 0.06 * breathFire + tremor;
        const bUaRy = -0.32 * breathCharge + 0.08 * breathFire;
        const bUaRz = -0.44 * breathCharge - 0.14 * breathFire;
        const bFaRx = -0.48 * breathCharge + 0.34 * breathFire;
        const bHaRx = 0.18 * breathFire;
        const bGlRx = -0.34 * breathCharge + 0.76 * breathFire;
        const bGlRy = -0.18 * breathCharge - 0.20 * breathFire;
        const bGlRz = 0.12 * breathCharge - 0.58 * breathFire;
        uaRRx = lerp(uaRRx, bUaRx, breathWeight);
        uaRRy = lerp(uaRRy, bUaRy, breathWeight);
        uaRRz = lerp(uaRRz, bUaRz, breathWeight);
        faRRx = lerp(faRRx, bFaRx, breathWeight);
        haRRx = lerp(haRRx, bHaRx, breathWeight);
        glRx = lerp(glRx, bGlRx, breathWeight);
        glRy = lerp(glRy, bGlRy, breathWeight);
        glRz = lerp(glRz, bGlRz, breathWeight);
      }

      // 3) Gravity Supernova: draws glaive tightly inward -> flings glaive wide outward on detonation!
      if (supernovaWeight > 0.001) {
        uaRRx = lerp(uaRRx, -0.78 * novaPull - 0.26 * novaBurst, supernovaWeight);
        uaRRy = lerp(uaRRy, 0.42 * novaPull - 0.26 * novaBurst, supernovaWeight);
        uaRRz = lerp(uaRRz, 0.08 * novaPull - 1.12 * novaBurst, supernovaWeight);
        faRRx = lerp(faRRx, -0.92 * novaPull - 0.12 * novaBurst, supernovaWeight);
        glRx = lerp(glRx, -0.18 * novaPull + 0.32 * novaBurst, supernovaWeight);
        glRz = lerp(glRz, -0.42 * novaPull + 0.46 * novaBurst, supernovaWeight);
      }

      // 4) Dive Bomb: coiled launch -> overhead arch -> spear plunge -> impact slam -> sweeping backhand unfurl!
      if (diveWeight > 0.001) {
        const dUaRx = 0.24 * diveCoil - 2.02 * diveAscent - 1.26 * divePlunge + 0.38 * diveSlam - 0.46 * diveSweep;
        const dUaRy = -0.22 * diveCoil - 0.18 * diveAscent + 0.08 * divePlunge + 0.24 * diveSlam - 0.48 * diveSweep;
        const dUaRz = -0.18 * diveCoil - 0.40 * diveAscent - 0.24 * divePlunge - 0.28 * diveSlam - 0.84 * diveSweep;
        const dFaRx = -0.52 * diveCoil - 0.44 * diveAscent - 0.12 * divePlunge - 0.06 * diveSlam - 0.22 * diveSweep;
        const dGlRx = -0.28 * diveCoil - 0.40 * diveAscent + 0.60 * divePlunge + 0.94 * diveSlam - 0.16 * diveSweep;
        const dGlRy = -0.24 * diveSweep;
        const dGlRz = 0.18 * diveCoil - 0.50 * diveAscent - 0.36 * divePlunge - 0.18 * diveSlam + 0.52 * diveSweep;
        uaRRx = lerp(uaRRx, dUaRx, diveWeight);
        uaRRy = lerp(uaRRy, dUaRy, diveWeight);
        uaRRz = lerp(uaRRz, dUaRz, diveWeight);
        faRRx = lerp(faRRx, dFaRx, diveWeight);
        glRx = lerp(glRx, dGlRx, diveWeight);
        glRy = lerp(glRy, dGlRy, diveWeight);
        glRz = lerp(glRz, dGlRz, diveWeight);
      }

      // 5) Void Cataclysm (P3 Ultimate): wide outstretched horizontal glaive sweep!
      //    (bosses.js already spins b.yaw += 1.4*dt — NEVER double-spin model.rotation.y!)
      if (cataclysmWeight > 0.001) {
        uaRRx = lerp(uaRRx, -0.24 - 0.18 * cataPulse, cataclysmWeight);
        uaRRy = lerp(uaRRy, 0.22 + 0.14 * cataPulse, cataclysmWeight);
        uaRRz = lerp(uaRRz, -1.04 - 0.14 * cataPulse, cataclysmWeight);
        faRRx = lerp(faRRx, -0.10, cataclysmWeight);
        glRx = lerp(glRx, 0.28 + 0.22 * cataPulse, cataclysmWeight);
        glRy = lerp(glRy, 0.26, cataclysmWeight);
        glRz = lerp(glRz, 0.62 + 0.14 * cataPulse, cataclysmWeight);
      }

      // 6) Phase Shift: coil inward -> thrust Gravelord Glaive skyward in roaring ascension!
      if (psCoil > 0.001 || psRoar > 0.001) {
        uaRRx += -0.42 * psCoil - 1.72 * psRoar;
        uaRRz += 0.10 * psCoil - 0.56 * psRoar;
        faRRx += -0.68 * psCoil - 0.20 * psRoar;
        glRx += -0.14 * psCoil - 0.28 * psRoar;
        glRz += -0.12 * psCoil - 0.52 * psRoar;
      }

      // 7) Staggered: glaive drooping low
      if (staggerWeight > 0.001) {
        uaRRx = lerp(uaRRx, 0.26 + 0.04 * Math.sin(clock * 2.3), staggerWeight);
        uaRRy = lerp(uaRRy, -0.12, staggerWeight);
        uaRRz = lerp(uaRRz, -0.18, staggerWeight);
        faRRx = lerp(faRRx, -0.06, staggerWeight);
        glRx = lerp(glRx, 0.42, staggerWeight);
        glRz = lerp(glRz, 0.24, staggerWeight);
      }
    }
    pose(rigBones.clavicle_R, clRRx, 0, clRRz, 'XZY', 0.095);
    pose(rigBones.upperarm_R, uaRRx, uaRRy, uaRRz, 'XZY', 0.072);
    pose(rigBones.forearm_R, faRRx, faRRy, faRRz, 'XZY', 0.068);
    pose(rigBones.hand_R, haRRx, haRRy, haRRz, 'XZY', 0.064);
    pose(rigBones.glaive, glRx, glRy, glRz, 'XZY', 0.060);

    /* === 6. CONTINUOUS LIVING SERPENTINE TAIL (tail_1..tail_7) === */
    // Travelling S-wave along -Z tail chain + cascaded spring-damped S-curve turn-banking whip!
    const baseTailAmp =
      (0.14 + 0.14 * pursueWeight + 0.06 * phase2Mix + 0.08 * phase3Mix +
       0.18 * cataSpin + 0.10 * diveSlam + 0.08 * diveSweep - 0.09 * staggerWeight) *
      aliveFactor;
    const supernovaCoil = supernovaWeight * novaPull * 0.22;
    const diveTailPitch = diveActive * (0.04 * diveCoil - 0.06 * diveAscent + 0.16 * divePlunge - 0.04 * diveSweep);

    tailTurnSig[0] = turnBase * 0.65 + turnTail1 * 0.35;
    tailTurnSig[1] = turnTail1;
    tailTurnSig[2] = turnTail1 * 0.50 + turnTail2 * 0.50;
    tailTurnSig[3] = turnTail2;
    tailTurnSig[4] = turnTail2 * 0.45 + turnTail3 * 0.55;
    tailTurnSig[5] = turnTail3;
    tailTurnSig[6] = turnTail3 * 1.12;

    for (let i = 0; i < tailBones.length; i++) {
      const segFactor = 0.65 + (i / 6) * 0.70;
      let tRx, tRy, tRz;
      if (isDead) {
        // Tail relaxes flat & motionless onto obsidian arena floor
        tRx = 0.015 * dStage2;
        tRy = (0.04 - i * 0.012) * dStage2;
        tRz = 0;
      } else {
        const wave = Math.sin(slitherPhase - i * 0.62);
        const waveCos = Math.cos(slitherPhase - i * 0.62);
        // Trailing S-curve bend: tail sweeps naturally opposite the turn with cascading spring phase delay
        const turnSweep = -tailTurnSig[i] * (0.15 + i * 0.028) * aliveFactor;
        const strafeSweep = -strafeS * (0.065 + i * 0.015) * aliveFactor;
        tRy = wave * baseTailAmp * segFactor + turnSweep + strafeSweep + supernovaCoil * (0.7 + i * 0.12);
        // Keep tail flush along y = 0 in idle/pursue; stream aerodynamically during dive leap, cataclysm lash & phase roar!
        const rippleUp = Math.max(0, waveCos) * (0.04 * cataSpin + 0.025 * psRoar + 0.035 * airborneS);
        tRx = rippleUp + diveTailPitch * (0.75 + i * 0.08);
        tRz = waveCos * (0.018 * pursueWeight + 0.045 * cataSpin) * segFactor + turnSweep * 0.14;
      }
      pose(tailBones[i], tRx, tRy, tRz, 'YXZ', TAIL_SMOOTH_T[i]);
    }

    // Solid sludge base stays flush at y = 0 (NO spin-shrink!)
    model.position.y = 0;
    soleMinY = 0;
    boss.root.updateMatrixWorld(true);

    /* === 7. BLOOM-SAFE 5-MATERIAL DYNAMIC EMISSIVES, MIST OPACITY & NATIVE boss.hurt HIT-FLASH === */
    const alivePower = isDead ? 1 - smoothstep(0.05, 0.88, deathP) : 1;
    const stagFlicker = isStaggered
      ? 0.45 + 0.16 * Math.sin(clock * 18.0) * Math.cos(clock * 6.9)
      : 1.0;
    const powerScale = alivePower * lerp(1.0, stagFlicker, staggerWeight);
    const pulseWave = 0.5 + 0.5 * Math.sin(clock * 2.6);

    // Quartic dF4 Fresnel rim: P1 Darkmoon violet -> P2 violet-gold -> P3 Lord-of-Cinder gold-violet
    if (phase3Mix > 0.01) {
      colLow.copy(colRimP1).lerp(colRimP2, phase2Mix);
      sharedUniforms.uRimCol.value.copy(colLow).lerp(colRimP3, clamp(phase3Mix + castPulse * 0.25, 0, 1));
    } else {
      sharedUniforms.uRimCol.value.copy(colRimP1).lerp(colRimP2, clamp(phase2Mix + castPulse * 0.30, 0, 1));
    }
    sharedUniforms.uRimAmt.value = lerp(
      0.06,
      clamp(0.44 + phase2Mix * 0.16 + phase3Mix * 0.20 + castPulse * 0.18 - staggerWeight * 0.20, 0.16, 0.94),
      alivePower
    );

    // gwyndolin_cloth_mat: faint deep-violet ambient floor (0x1a0c2c, ~0.18) so robes read dark royal indigo
    const clothRec = namedRecs.gwyndolin_cloth_mat;
    if (clothRec) {
      clothRec.emColor.setHex(0x1a0c2c);
      clothRec.emIntensity = (0.18 + phase2Mix * 0.05 + phase3Mix * 0.06) * alivePower;
    }

    // gwyndolin_mist_mat: swirling dark-violet abyssal mist shells (opacity ~0.62, subtle purple glow 0x3a1468 -> 0 on death)
    const mistRec = namedRecs.gwyndolin_mist_mat;
    if (mistRec) {
      mistRec.emColor.copy(colLow.setHex(0x3a1468)).lerp(colHigh.setHex(0x6e2498), clamp(phase3Mix * 0.65 + castPulse * 0.35, 0, 1));
      mistRec.emIntensity = clamp((0.36 + 0.08 * pulseWave + phase2Mix * 0.20 + phase3Mix * 0.26 + castPulse * 0.24) * powerScale, 0, 1.15);
      mistRec.mat.opacity = clamp((mistRec.baseOpacity + phase2Mix * 0.05 + phase3Mix * 0.07 + castPulse * 0.06) * alivePower, 0, 0.80);
    }

    // aldrich_sludge_mat: wet glossy dark-crimson/plum serpentine sludge + pulsing crimson-violet abyssal sheen in P2/P3
    const sludgeRec = namedRecs.aldrich_sludge_mat;
    if (sludgeRec) {
      sludgeRec.emColor.copy(colLow.setHex(0x340c3e)).lerp(colHigh.setHex(0x8a1e52), clamp(phase2Mix * 0.45 + phase3Mix * 0.55 + castPulse * 0.25, 0, 1));
      sludgeRec.emIntensity = clamp(
        (0.06 + 0.04 * pulseWave + phase2Mix * (0.18 + 0.08 * pulseWave) + phase3Mix * (0.22 + 0.10 * pulseWave) + castPulse * 0.16) * powerScale,
        0,
        0.85
      );
    }

    // aldrich_weapon_mat: Gravelord Glaive golden-violet edge glow (<= 0.95 idle, <= 1.75 peak cast — strictly bloom-safe!)
    const weaponRec = namedRecs.aldrich_weapon_mat;
    if (weaponRec) {
      colLow.setHex(0x8854e8);
      colMid.setHex(0xc878c0);
      colHigh.setHex(0xffb448);
      const wHeat = clamp(phase2Mix * 0.45 + phase3Mix * 0.45 + castPulse * 0.40, 0, 1);
      if (wHeat < 0.5) {
        weaponRec.emColor.copy(colLow).lerp(colMid, wHeat * 2);
      } else {
        weaponRec.emColor.copy(colMid).lerp(colHigh, (wHeat - 0.5) * 2);
      }
      const idleWeaponI = clamp(0.28 + 0.06 * pulseWave + phase2Mix * 0.26 + phase3Mix * 0.28, 0, 0.94);
      const castBonus = clamp(glaiveSurge * 0.44 + castPulse * 0.42, 0, 0.80);
      weaponRec.emIntensity = clamp(idleWeaponI + castBonus, 0, 1.74) * powerScale;
    }

    // Apply calibrated emissives + native boss.hurt radiant violet-white hit-flash across opaque materials
    const activeHurt = !isDead && hurt > 0.02 ? hurt : 0;
    for (let i = 0; i < matRecords.length; i++) {
      const rec = matRecords[i];
      const mat = rec.mat;
      if (!mat || !mat.emissive) continue;

      if (rec.isBlend) {
        mat.emissive.copy(rec.emColor);
        mat.emissiveIntensity = rec.emIntensity;
      } else if (activeHurt > 0) {
        if (rec.emIntensity > 0.01) {
          mat.emissive.copy(rec.emColor).lerp(colFlash, activeHurt * 0.72);
          mat.emissiveIntensity = Math.min(1.75, rec.emIntensity + activeHurt * 0.65);
        } else {
          mat.emissive.setRGB(0.92 * activeHurt, 0.82 * activeHurt, 1.0 * activeHurt);
          mat.emissiveIntensity = 1.15;
        }
      } else {
        mat.emissive.copy(rec.emColor);
        mat.emissiveIntensity = rec.emIntensity;
      }
    }

    /* === 8. LIGHTWEIGHT BONE-ANCHORED DARKMOON / CINDER / ABYSSAL FX === */
    // 1) Gravelord Glaive Darkmoon/Cinder Aura
    const auraHeat = clamp(glaiveSurge + phase2Mix * 0.28 + phase3Mix * 0.30, 0, 1.25);
    const glaiveOpCore = clamp((0.18 + 0.06 * pulseWave + auraHeat * 0.52 + castPulse * 0.20) * powerScale, 0, 0.92);
    const glaiveOpFlame = clamp((0.12 + 0.05 * pulseWave + phaseHeat * 0.20 + auraHeat * 0.48 + castPulse * 0.22) * powerScale, 0, 0.88);
    const showGlaiveAura = glaiveOpCore > 0.015 || glaiveOpFlame > 0.015;
    glaiveAuraGroup.visible = showGlaiveAura;
    if (showGlaiveAura) {
      const wScale = 0.88 + auraHeat * 0.68 + castPulse * 0.42 + 0.08 * Math.sin(clock * 13.0);
      glaiveAuraGroup.scale.set(wScale, 1.0 + auraHeat * 0.05, wScale);
      glaiveCoreMat.opacity = glaiveOpCore;
      glaiveFlameMat.opacity = glaiveOpFlame;
      const flameHeat = clamp(phase2Mix * 0.40 + phase3Mix * 0.45 + castPulse * 0.45, 0, 1);
      glaiveCoreMat.color.copy(colLow.setHex(0xb874ff)).lerp(colHigh.setHex(0xffe092), flameHeat * 0.82);
      glaiveFlameMat.color.copy(colLow.setHex(0x8e38ff)).lerp(colHigh.setHex(0xff7236), clamp(flameHeat + 0.15, 0, 1));
    }

    // 2) Gwyndolin Sunburst Crown Astral Halo (with graceful hover-glide float & turn-bank sway)
    const haloBaseOp = clamp((0.36 + 0.08 * pulseWave + phase2Mix * 0.16 + phase3Mix * 0.22 + crownSurge * 0.24) * powerScale, 0, 0.92);
    crownHaloGroup.visible = haloBaseOp > 0.015;
    if (crownHaloGroup.visible) {
      const haloSpd = 0.75 + phase2Mix * 0.65 + phase3Mix * 1.10 + crownSurge * 1.20;
      crownOuterRing.rotation.z += safeDt * haloSpd;
      crownInnerRing.rotation.z -= safeDt * haloSpd * 1.35;
      crownHaloGroup.position.y = crownHaloBaseY + hoverY * 0.028;
      crownHaloGroup.rotation.set(0.05 * hoverY, -turnHead * 0.14 * aliveFactor, 0);
      const haloSc = (0.94 + 0.08 * pulseWave + phase3Mix * 0.14 + crownSurge * 0.28) * (0.30 + 0.70 * alivePower);
      crownHaloGroup.scale.setScalar(haloSc);
      const haloHeat = clamp(phase2Mix * 0.42 + phase3Mix * 0.48 + crownSurge * 0.35, 0, 1);
      crownOuterMat.color.copy(colLow.setHex(0xc888ff)).lerp(colHigh.setHex(0xffd264), haloHeat);
      crownInnerMat.color.copy(colLow.setHex(0xffd26a)).lerp(colHigh.setHex(0xff7852), phase3Mix * 0.65);
      crownGlowMat.color.copy(colLow.setHex(0xb258ff)).lerp(colHigh.setHex(0xffb852), haloHeat * 0.75);
      crownOuterMat.opacity = haloBaseOp;
      crownInnerMat.opacity = clamp(haloBaseOp * 0.82, 0, 0.86);
      crownGlowMat.opacity = clamp(haloBaseOp * 0.64, 0, 0.72);
    }

    // 3) Astral Breath Beam Conduit (active ONLY during astral_breath stateT in [0.85, 3.20])
    //    Erupts cleanly forward along +Z from the horizontally thrust Gravelord Glaive tip into the y=3.8m beam!
    beamConduit.visible = breathConduitActive && alivePower > 0.2;
    if (beamConduit.visible) {
      glaiveTipAnchor.getWorldPosition(vStart);
      boss.root.worldToLocal(vStart);
      vEnd.set(0, 3.8, Math.max(vStart.z + 2.4, 7.2));
      beamConduit.position.lerpVectors(vStart, vEnd, 0.5);
      vDir.subVectors(vEnd, vStart);
      const len = vDir.length();
      if (len > 1e-4) {
        const w = (1.0 + phase3Mix * 0.20) * (1 + 0.12 * Math.sin((Number.isFinite(t) ? t : clock) * 26));
        beamConduit.scale.set(w, len, w);
        beamConduit.quaternion.setFromUnitVectors(UP_Y, vDir.multiplyScalar(1 / len));
      }
      const fadeIn = smoothstep(0.85, 1.00, st);
      const fadeOut = 1 - smoothstep(3.04, 3.20, st);
      const beamFade = clamp(fadeIn * fadeOut, 0.15, 1);
      for (let i = 0; i < conduitMats.length; i++) {
        conduitMats[i].mat.opacity = conduitMats[i].baseOpacity * beamFade;
      }
    }
  }

  function resetPose() {
    if (disposed) return;
    zeroSpringVelocities();
    pursueWeight = 0;
    slitherSpeed = 0;
    slitherPhase = 0;
    clock = 0;
    phase2Mix = finite(boss.phase, 1) >= 2 ? 1 : 0;
    phase3Mix = finite(boss.phase, 1) >= 3 ? 1 : 0;
    starfallWeight = 0;
    breathWeight = 0;
    supernovaWeight = 0;
    diveWeight = 0;
    cataclysmWeight = 0;
    phaseShiftWeight = 0;
    staggerWeight = 0;
    roarWeight = 0;
    psCoilWeight = 0;
    breathChargeW = 0;
    breathFireW = 0;
    novaPullW = 0;
    novaBurstW = 0;
    cataSpinW = 0;
    cataPulseW = 0;
    starPulseW = 0;
    diveCoilW = 0;
    diveAscentW = 0;
    divePlungeW = 0;
    diveSlamW = 0;
    diveSweepW = 0;
    airborneS = 0;
    leapProgS = 0;
    strafeS = 0;
    fwdS = 0;
    chargeS = 0;
    turnHead = 0;
    turnMid = 0;
    turnBase = 0;
    turnTail1 = 0;
    turnTail2 = 0;
    turnTail3 = 0;
    fbSpeed = 0;
    fbVFwd = 0;
    fbVRight = 0;
    fbYawVel = 0;
    deathP = 0;
    glaiveSurge = 0;
    crownSurge = 0;
    castPulse = 0;
    hurtRecoil = 0;
    hoverY = 0;
    if (boss.pos) {
      lastPos.set(finite(boss.pos.x, 0), finite(boss.pos.y, 0), finite(boss.pos.z, 0));
    }
    lastYaw = finite(boss.yaw, 0);
    clearAttackFX();
    for (let i = 0; i < REQUIRED_BONES.length; i++) {
      const rb = rigBones[REQUIRED_BONES[i]];
      rb.cx = 0; rb.cy = 0; rb.cz = 0;
      rb.vx = 0; rb.vy = 0; rb.vz = 0;
      rb.bone.quaternion.copy(rb.rest);
      rb.bone.position.copy(rb.restPos);
    }
    crownHaloGroup.position.set(0, crownHaloBaseY, -0.08);
    crownHaloGroup.rotation.set(0, 0, 0);
    model.position.set(0, 0, 0);
    update(0, 0, true);
  }

  function getStats() {
    return {
      bonesBound,
      meshCount,
      matCount: materials.length,
      scale: ALDRICH_SCALE,
      height: ALDRICH_HEIGHT,
      phase: finite(boss.phase, 1),
      state: boss.state || 'idle',
      attackId: boss.attackId || '',
      deathP,
      soleMinY,
    };
  }

  function dispose() {
    if (disposed) return;
    disposed = true;
    clearAttackFX();
    glaiveTipAnchor.removeFromParent();
    glaiveAuraGroup.removeFromParent();
    crownHaloGroup.removeFromParent();
    model.removeFromParent();
    beamConduit.removeFromParent();
    for (let i = 0; i < fxDisposables.length; i++) {
      const d = fxDisposables[i];
      if (d && typeof d.dispose === 'function') d.dispose();
    }
    fxDisposables.length = 0;
    disposeAldrichAsset(model);
  }

  // Run initial pose snap before returning
  update(0, 0, true);

  return {
    model,
    materials,
    bones,
    update,
    resetPose,
    clearAttackFX,
    getWorldGlaiveTip,
    getStats,
    dispose,
  };
}
