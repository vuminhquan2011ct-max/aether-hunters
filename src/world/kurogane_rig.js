// Shadowflame Samurai (Kurogane) 26-Bone SkinnedMesh Rig & Procedural Animator
// Owns: WeakMap-cached headless-safe dusk Shadow-Forest PMREM IBL envMap, 8-material PBR &
//       bloom-safe emissive calibration with quartic dF4 twilight moonlight-crimson Fresnel rim,
//       native boss.hurt hit-flash, real-time world-space Shadowflame BladeRibbon (28 samples, 0 idle DC),
//       critically-damped harmonic spring smoothing (springDamp) across all 26 bones,
//       bone-anchored katana shadowflame blade aura + hip soul-lantern halo, and full 26-bone
//       master anime swordsman choreography across all Kurogane combat states and 2.6s kneel-collapse death.

export const KUROGANE_URL = './models/bosses/shadowflame_samurai.glb';
export const KUROGANE_SCALE = 2.5;
export const KUROGANE_HEIGHT = 4.75;

const REQUIRED_BONES = [
  'root', 'hip', 'pelvis', 'tasset_front', 'tasset_back', 'scabbard',
  'waist', 'spine', 'chest', 'neck', 'head',
  'clavicle_L', 'upperarm_L', 'forearm_L', 'hand_L',
  'clavicle_R', 'upperarm_R', 'forearm_R', 'hand_R', 'katana',
  'thigh_L', 'calf_L', 'foot_L',
  'thigh_R', 'calf_R', 'foot_R',
];

// Verified raw meter landmarks from models/bosses/shadowflame_samurai_manifest.json
const HIP_ORB_RAW = [0.255, 0.9775, 0.0211];
const KATANA_TSUBA_RAW = [-0.5309, 0.8967, 0.0836];
const KATANA_TIP_RAW = [-0.8584, 0.7076, 0.8136];

// Per-material PBR calibration for all 8 Shadowflame Samurai materials
const MATERIAL_PROFILES = {
  armor_mat: {
    envMapIntensity: 1.25,
    roughnessScale: 0.95,
    colorLift: [1.08, 1.06, 1.10],
    lift: 0.095,
    rimScale: 1.05,
    ambientFloor: [0.024, 0.020, 0.036],
  },
  body_mat: {
    envMapIntensity: 1.25,
    roughnessScale: 0.94,
    colorLift: [1.32, 1.28, 1.38],
    lift: 0.130,
    rimScale: 0.95,
    ambientFloor: [0.038, 0.030, 0.056],
    baseEmissive: [0.055, 0.042, 0.078],
  },
  legs_mat: {
    envMapIntensity: 1.25,
    roughnessScale: 0.94,
    colorLift: [1.36, 1.30, 1.42],
    lift: 0.140,
    rimScale: 0.95,
    ambientFloor: [0.042, 0.032, 0.058],
    baseEmissive: [0.058, 0.044, 0.080],
  },
  details_mat: {
    envMapIntensity: 1.15,
    roughnessScale: 0.96,
    colorLift: [1.18, 1.15, 1.22],
    lift: 0.105,
    rimScale: 0.92,
    ambientFloor: [0.028, 0.024, 0.042],
  },
  weapon_solid_mat: {
    envMapIntensity: 1.50,
    roughnessScale: 0.92,
    colorLift: [1.12, 1.12, 1.18],
    lift: 0.100,
    rimScale: 1.22,
    ambientFloor: [0.030, 0.032, 0.046],
  },
  weapon_fringe_mat: {
    envMapIntensity: 0.95,
    roughnessScale: 1.0,
    colorLift: [1.14, 1.12, 1.18],
    lift: 0.090,
    rimScale: 0.72,
    ambientFloor: [0.024, 0.022, 0.036],
    isMask: true,
  },
  top_mat: {
    envMapIntensity: 1.22,
    roughnessScale: 0.95,
    colorLift: [1.10, 1.08, 1.14],
    lift: 0.090,
    rimScale: 1.05,
    ambientFloor: [0.024, 0.022, 0.038],
    isEmissive: true,
  },
  weapon_orb_mat: {
    envMapIntensity: 1.00,
    roughnessScale: 0.95,
    colorLift: [1.0, 1.0, 1.0],
    lift: 0.030,
    rimScale: 0.55,
    ambientFloor: [0.012, 0.024, 0.018],
    isEmissive: true,
    isBlend: true,
  },
};

const TEXTURE_SLOTS = [
  'map', 'normalMap', 'roughnessMap', 'metalnessMap',
  'aoMap', 'emissiveMap', 'alphaMap', 'bumpMap',
];

const SHADER_CACHE_PREFIX = 'kurogane_samurai_pbr_v2_';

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

// Exact analytical critically-damped harmonic spring: C1 continuous, zero overshoot, unconditionally stable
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

/* ===== PROCEDURAL DUSK SHADOW-FOREST PMREM ENVMAP (LAZY, WEAKMAP-CACHED, HEADLESS-SAFE) ===== */
function getKuroganeEnvMap(THREE, renderer) {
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
    const cZenith = new THREE.Color(0.34, 0.40, 0.76);
    const cHorizon = new THREE.Color(0.78, 0.70, 0.98);
    const cGround = new THREE.Color(0.24, 0.24, 0.38);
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

    const moonGeo = new THREE.SphereGeometry(2.5, 12, 8);
    const moonMat = new THREE.MeshBasicMaterial({
      color: new THREE.Color(2.75, 2.85, 3.45),
      toneMapped: false,
    });
    const moonMesh = new THREE.Mesh(moonGeo, moonMat);
    moonMesh.position.set(-0.48, 0.74, 0.50).normalize().multiplyScalar(11.0);
    tempGeos.push(moonGeo);
    tempMats.push(moonMat);
    envScene.add(moonMesh);

    const duskGeo = new THREE.SphereGeometry(3.8, 12, 8);
    const duskMat = new THREE.MeshBasicMaterial({
      color: new THREE.Color(0.96, 0.82, 1.48),
      toneMapped: false,
    });
    const duskMesh = new THREE.Mesh(duskGeo, duskMat);
    duskMesh.position.set(0.64, 0.42, 0.44).normalize().multiplyScalar(11.0);
    tempGeos.push(duskGeo);
    tempMats.push(duskMat);
    envScene.add(duskMesh);

    const crimsonGeo = new THREE.SphereGeometry(2.6, 10, 8);
    const crimsonMat = new THREE.MeshBasicMaterial({
      color: new THREE.Color(1.52, 0.42, 0.78),
      toneMapped: false,
    });
    const crimsonMesh = new THREE.Mesh(crimsonGeo, crimsonMat);
    crimsonMesh.position.set(-0.44, 0.30, -0.84).normalize().multiplyScalar(11.0);
    tempGeos.push(crimsonGeo);
    tempMats.push(crimsonMat);
    envScene.add(crimsonMesh);

    const emeraldGeo = new THREE.SphereGeometry(2.4, 10, 8);
    const emeraldMat = new THREE.MeshBasicMaterial({
      color: new THREE.Color(0.42, 1.12, 0.68),
      toneMapped: false,
    });
    const emeraldMesh = new THREE.Mesh(emeraldGeo, emeraldMat);
    emeraldMesh.position.set(0.72, 0.14, -0.58).normalize().multiplyScalar(11.0);
    tempGeos.push(emeraldGeo);
    tempMats.push(emeraldMat);
    envScene.add(emeraldMesh);

    const bounceGeo = new THREE.SphereGeometry(4.0, 10, 8);
    const bounceMat = new THREE.MeshBasicMaterial({
      color: new THREE.Color(0.46, 0.44, 0.68),
      toneMapped: false,
    });
    const bounceMesh = new THREE.Mesh(bounceGeo, bounceMat);
    bounceMesh.position.set(0, -9.2, 2.6);
    tempGeos.push(bounceGeo);
    tempMats.push(bounceMat);
    envScene.add(bounceMesh);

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

/* ===== PROCEDURAL BLADE EDGE AURA & SOUL-LANTERN TEXTURES (HEADLESS-SAFE) ===== */
function createBladeAuraTexture(THREE) {
  const w = 64;
  const h = 128;
  if (typeof document !== 'undefined' && document.createElement) {
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const g = canvas.getContext && canvas.getContext('2d');
    if (g) {
      const gradX = g.createLinearGradient(0, 0, w, 0);
      gradX.addColorStop(0.0, 'rgba(130, 42, 255, 0.0)');
      gradX.addColorStop(0.24, 'rgba(255, 42, 92, 0.42)');
      gradX.addColorStop(0.50, 'rgba(220, 255, 224, 1.0)');
      gradX.addColorStop(0.76, 'rgba(64, 245, 148, 0.56)');
      gradX.addColorStop(1.0, 'rgba(42, 180, 110, 0.0)');
      g.fillStyle = gradX;
      g.fillRect(0, 0, w, h);

      g.globalCompositeOperation = 'destination-in';
      const gradY = g.createLinearGradient(0, 0, 0, h);
      gradY.addColorStop(0.0, 'rgba(255, 255, 255, 0.0)');
      gradY.addColorStop(0.14, 'rgba(255, 255, 255, 0.92)');
      gradY.addColorStop(0.78, 'rgba(255, 255, 255, 1.0)');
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
    const yMask = smoothstep(0.0, 0.14, v) * (1 - smoothstep(0.80, 1.0, v));
    for (let x = 0; x < w; x++) {
      const u = ((x + 0.5) / w) * 2 - 1;
      const xCore = clamp(1 - Math.abs(u), 0, 1);
      const xMask = xCore * xCore;
      const a = xMask * yMask;
      const idx = (y * w + x) * 4;
      data[idx] = Math.round(lerp(255, 215, xCore));
      data[idx + 1] = Math.round(lerp(56, 255, xCore));
      data[idx + 2] = Math.round(lerp(132, 224, xCore));
      data[idx + 3] = Math.round(a * 255);
    }
  }
  const tex = new THREE.DataTexture(data, w, h, THREE.RGBAFormat);
  if (THREE.SRGBColorSpace) tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function createSpiritHaloTexture(THREE) {
  const size = 64;
  if (typeof document !== 'undefined' && document.createElement) {
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const g = canvas.getContext && canvas.getContext('2d');
    if (g) {
      const half = size * 0.5;
      const grad = g.createRadialGradient(half, half, 0, half, half, half);
      grad.addColorStop(0.0, 'rgba(225, 255, 214, 1.0)');
      grad.addColorStop(0.28, 'rgba(96, 248, 138, 0.86)');
      grad.addColorStop(0.62, 'rgba(34, 178, 108, 0.32)');
      grad.addColorStop(1.0, 'rgba(18, 92, 86, 0.0)');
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
      data[idx] = Math.round(lerp(28, 224, v * v));
      data[idx + 1] = Math.round(lerp(168, 255, v));
      data[idx + 2] = Math.round(lerp(104, 212, v));
      data[idx + 3] = Math.round(v * 255);
    }
  }
  const tex = new THREE.DataTexture(data, size, size, THREE.RGBAFormat);
  if (THREE.SRGBColorSpace) tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

/* ===== REAL-TIME WORLD-SPACE SHADOWFLAME BLADE RIBBON (28 SAMPLES, 0 IDLE DC, 0 pow) ===== */
function createShadowflameBladeRibbon(THREE, samples = 28) {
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
    uInkCol: { value: new THREE.Color(0.08, 0.01, 0.14) },
    uOuterCol: { value: new THREE.Color(0.64, 0.06, 1.08) },
    uMidCol: { value: new THREE.Color(1.24, 0.08, 0.40) },
    uCoreCol: { value: new THREE.Color(1.28, 0.44, 0.70) },
    uSpiritCol: { value: new THREE.Color(0.24, 1.02, 0.66) },
  };

  // Sub-bloom Shadowflame crimson-magenta-violet cel-ink shader (pure multiplication only)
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
      uniform vec3 uSpiritCol;
      varying vec2 vUv;
      varying float vAlpha;
      void main() {
        float u = clamp(vUv.x, 0.0, 1.0);
        float v = clamp(vUv.y, 0.0, 1.0);
        float head = smoothstep(0.0, 0.045, u);
        float tailInv = 1.0 - u;
        float tail = tailInv * (1.0 - 0.48 * u);

        // Sharp ufotable dry-brush sumi-e wisps along the katana sweep
        float w1 = 0.5 + 0.5 * sin(v * 28.0 + u * 22.0 - uTime * 26.0);
        float w2 = 0.5 + 0.5 * sin(v * 54.0 - u * 36.0 + uTime * 34.0);
        float brush = 0.78 + 0.22 * (w1 * 0.62 + w2 * 0.38);

        float innerCut = 0.04 + u * 0.32 + (w1 - 0.5) * 0.06 * u;
        float bladeMask = smoothstep(innerCut, innerCut + 0.20, v) * (1.0 - smoothstep(0.975, 1.0, v));

        // Crisp dark cel-ink outer contour framing saturated crimson-violet body
        float outerInk = smoothstep(0.925, 0.965, v) * (1.0 - smoothstep(0.985, 1.0, v));
        float innerInk = smoothstep(innerCut, innerCut + 0.07, v) * (1.0 - smoothstep(innerCut + 0.10, innerCut + 0.18, v));
        float inkMask = clamp(outerInk + innerInk * 0.55, 0.0, 1.0);

        float coreBand = smoothstep(0.56, 0.86, v) * (1.0 - smoothstep(0.92, 0.975, v));
        float spiritStreak = smoothstep(0.42, 0.50, v) * (1.0 - smoothstep(0.51, 0.60, v)) * (0.3 + 0.7 * w2);

        vec3 col = mix(uOuterCol, uMidCol, smoothstep(0.14, 0.66, v));
        col = mix(col, uCoreCol, coreBand * (0.76 + 0.24 * uEnergy));
        col = mix(col, uSpiritCol, spiritStreak * 0.22 * (1.0 - u));
        col = mix(col, uInkCol, inkMask * 0.78);

        float rawAlpha = head * tail * bladeMask * brush * clamp(vAlpha, 0.0, 1.0) * 1.42;
        if (rawAlpha < 0.015) discard;
        gl_FragColor = vec4(col, clamp(rawAlpha, 0.0, 0.96));
      }
    `,
  });

  const mesh = new THREE.Mesh(geo, mat);
  mesh.name = 'KuroganeBladeRibbon';
  mesh.frustumCulled = false;
  mesh.castShadow = false;
  mesh.receiveShadow = false;
  mesh.renderOrder = 5;
  mesh.visible = false;

  const basePts = new Float32Array(N * 3);
  const tipPts = new Float32Array(N * 3);
  const sampleLife = new Float32Array(N);
  const sampleAmp = new Float32Array(N);
  let initialized = false;
  const maxLife = 0.34;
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
      for (let i = 0; i < N; i++) {
        if (sampleLife[i] > 0) sampleLife[i] = Math.max(0, sampleLife[i] - dt);
      }

      prevBase.set(basePts[0], basePts[1], basePts[2]);
      prevTip.set(tipPts[0], tipPts[1], tipPts[2]);
      const tipJump = prevTip.distanceTo(tipWorld);

      // Cleanly break trail on shadow_blink teleport or respawn!
      if (tipJump > 3.8) {
        reset();
        return;
      }

      const subSteps = activeAmp > 0 && tipJump > 0.45 ? (tipJump > 1.25 ? 3 : 2) : 1;
      for (let s = 1; s <= subSteps; s++) {
        const f = s / subSteps;
        midBase.lerpVectors(prevBase, baseWorld, f);
        midTip.lerpVectors(prevTip, tipWorld, f);
        shiftIn(midBase.x, midBase.y, midBase.z, midTip.x, midTip.y, midTip.z, activeAmp);
      }
    }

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

/* ===== QUARTIC dF4 TWILIGHT MOONLIGHT-CRIMSON FRESNEL RIM PATCH (PURE MULTIPLICATION) ===== */
function patchKuroganeShader(THREE, mat, sharedUniforms, liftAmount, rimScale, ambientFloor, tag) {
  if (!mat) return;
  const uKuroLift = { value: liftAmount };
  const uKuroRimScale = { value: rimScale };
  const uKuroFloor = { value: new THREE.Vector3(ambientFloor[0], ambientFloor[1], ambientFloor[2]) };
  const cacheKey = SHADER_CACHE_PREFIX + tag;

  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uKuroRimCol = sharedUniforms.uRimCol;
    shader.uniforms.uKuroRimAmt = sharedUniforms.uRimAmt;
    shader.uniforms.uKuroRimScale = uKuroRimScale;
    shader.uniforms.uKuroLift = uKuroLift;
    shader.uniforms.uKuroFloor = uKuroFloor;

    if (
      shader.fragmentShader.includes('#include <common>') &&
      shader.fragmentShader.includes('#include <opaque_fragment>') &&
      !shader.fragmentShader.includes('uniform float uKuroRimAmt;')
    ) {
      shader.fragmentShader = shader.fragmentShader
        .replace(
          '#include <common>',
          `#include <common>
uniform vec3 uKuroRimCol;
uniform float uKuroRimAmt;
uniform float uKuroRimScale;
uniform float uKuroLift;
uniform vec3 uKuroFloor;`
        )
        .replace(
          '#include <opaque_fragment>',
          `{
  vec3 kN = normalize( normal + vec3( 0.0, 0.0, 0.0001 ) );
  vec3 kV = normalize( vViewPosition + vec3( 0.0, 0.0, 0.0001 ) );
  float f1 = 1.0 - clamp( dot( kV, kN ), 0.0, 1.0 );
  float f2 = f1 * f1;
  float dF4 = f2 * f2;
  #if NUM_DIR_LIGHTS > 0
    vec3 kL = normalize( directionalLights[ 0 ].direction );
  #else
    vec3 kL = normalize( vec3( -0.45, 0.72, 0.52 ) );
  #endif
  float kMoonGate = smoothstep( -0.30, 0.55, dot( kN, kL ) );
  vec3 kFloorLift = ( diffuseColor.rgb + uKuroFloor ) * uKuroLift;
  outgoingLight += kFloorLift;
  outgoingLight += uKuroRimCol * ( dF4 * uKuroRimAmt * uKuroRimScale * ( 0.36 + 0.64 * kMoonGate ) );
}
#include <opaque_fragment>`
        );
    }
  };
  mat.customProgramCacheKey = () => cacheKey;
  mat.needsUpdate = true;
}

/* ===== SAFE ASSET DISPOSAL (PRESERVES SHARED PMREM ENVMAP) ===== */
export function disposeKuroganeAsset(asset) {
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

/* ===== MAIN SHADOWFLAME SAMURAI (KUROGANE) RIG FACTORY ===== */
export function createKurogane(THREE, asset, boss, opts = {}) {
  if (!THREE) throw new Error('createKurogane requires THREE');
  if (!asset) throw new Error('createKurogane requires loaded GLTF asset');
  if (!boss || !boss.root) throw new Error('createKurogane requires boss with boss.root');

  const renderer = opts.renderer || null;
  const envMap = getKuroganeEnvMap(THREE, renderer);
  const maxAniso =
    renderer && renderer.capabilities && typeof renderer.capabilities.getMaxAnisotropy === 'function'
      ? Math.min(8, renderer.capabilities.getMaxAnisotropy())
      : 4;

  const model = new THREE.Group();
  model.name = 'ShadowflameSamurai';
  model.add(asset);

  asset.scale.setScalar(KUROGANE_SCALE);
  asset.position.set(0, 0, 0);
  asset.rotation.set(0, 0, 0);
  model.updateMatrixWorld(true);

  const bindBounds = new THREE.Box3().setFromObject(asset, true);
  if (Number.isFinite(bindBounds.min.y) && Math.abs(bindBounds.min.y) > 1e-4) {
    asset.position.y -= bindBounds.min.y;
    model.updateMatrixWorld(true);
  }

  const sharedUniforms = {
    uRimCol: { value: new THREE.Color(0xc48cff) },
    uRimAmt: { value: 0.46 },
  };

  // Traverse asset: bind all 26 bones, configure all 9 SkinnedMeshes, calibrate all 8 materials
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

    const mats = Array.isArray(o.material) ? o.material : [o.material];
    const primaryMat = mats[0] || null;
    const isTransparentMesh = !!(primaryMat && primaryMat.transparent);
    const isFringeMesh = !!(primaryMat && primaryMat.name === 'weapon_fringe_mat');
    o.castShadow = !!boss.shadowsOn && !isTransparentMesh && !isFringeMesh;
    o.receiveShadow = true;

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
        roughnessScale: 0.96,
        colorLift: [1.1, 1.1, 1.1],
        lift: 0.09,
        rimScale: 0.90,
        ambientFloor: [0.025, 0.024, 0.036],
      };

      if (envMap) m.envMap = envMap;
      m.envMapIntensity = prof.envMapIntensity;

      if (typeof m.roughness === 'number') {
        m.roughness = Math.max(0.28, m.roughness * prof.roughnessScale);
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
        m.alphaTest = 0.5;
        m.transparent = false;
        m.side = THREE.DoubleSide;
      }
      if (prof.isBlend) {
        m.transparent = true;
        m.depthWrite = false;
        m.side = THREE.DoubleSide;
      }

      if (m.emissive) {
        if (prof.isEmissive) {
          m.emissive.setRGB(1, 1, 1);
          m.emissiveIntensity = name === 'top_mat' ? 1.65 : 1.45;
        } else if (prof.baseEmissive) {
          m.emissive.setRGB(prof.baseEmissive[0], prof.baseEmissive[1], prof.baseEmissive[2]);
          m.emissiveIntensity = 1.0;
        } else {
          m.emissive.setHex(0x000000);
          m.emissiveIntensity = 0;
        }
      }

      patchKuroganeShader(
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
        isEmissive: !!prof.isEmissive,
        isBlend: !!prof.isBlend,
        baseEmissive: prof.baseEmissive ? new THREE.Color(prof.baseEmissive[0], prof.baseEmissive[1], prof.baseEmissive[2]) : null,
        emColor: new THREE.Color(prof.isEmissive ? 0xffffff : 0x000000),
        emIntensity: prof.isEmissive ? (name === 'top_mat' ? 1.65 : 1.45) : 0,
      };
      matRecords.push(rec);
      if (prof.isEmissive) emissiveRecs[name] = rec;
    }
  });

  // Strictly bind all 26 required bones + critically-damped 3-axis springs per bone
  const bones = {};
  const rigBones = {};
  for (let i = 0; i < REQUIRED_BONES.length; i++) {
    const key = REQUIRED_BONES[i];
    const bone = boneMap.get(key);
    if (!bone) {
      throw new Error(`Missing Shadowflame Samurai bone: ${key}`);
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

  const tmpV = new THREE.Vector3();
  const restFootY = Math.min(
    bones.foot_L.getWorldPosition(tmpV).y,
    bones.foot_R.getWorldPosition(tmpV).y
  );
  const restKneeY = Math.min(
    bones.calf_L.getWorldPosition(tmpV).y,
    bones.calf_R.getWorldPosition(tmpV).y
  );
  const kneeGroundClearance = Math.max(0.22, restKneeY * 0.22);

  /* ===== BONE-ANCHORED KATANA ANCHORS + LIVE SHADOWFLAME BLADE RIBBON + LANTERN FX ===== */
  const fxDisposables = [];

  const tsubaLocal = rawToBoneLocal(bones.katana, KATANA_TSUBA_RAW);
  const tipLocal = rawToBoneLocal(bones.katana, KATANA_TIP_RAW);
  const bladeVec = new THREE.Vector3().subVectors(tipLocal, tsubaLocal);
  const bladeLen = Math.max(0.1, bladeVec.length());
  const bladeMid = new THREE.Vector3().addVectors(tsubaLocal, tipLocal).multiplyScalar(0.5);
  const bladeAxis = bladeVec.clone().normalize();
  const UP_Y = new THREE.Vector3(0, 1, 0);

  const bladeBaseAnchor = new THREE.Object3D();
  bladeBaseAnchor.name = 'KuroganeBladeBaseAnchor';
  bladeBaseAnchor.position.copy(tsubaLocal);
  bones.katana.add(bladeBaseAnchor);

  const bladeTipAnchor = new THREE.Object3D();
  bladeTipAnchor.name = 'KuroganeBladeTipAnchor';
  bladeTipAnchor.position.copy(tipLocal);
  bones.katana.add(bladeTipAnchor);

  // Live GPU World-Space Shadowflame BladeRibbon (28 samples = 56 verts, 0 idle DC)
  const bladeRibbon = createShadowflameBladeRibbon(THREE, 28);

  const bladeAuraGroup = new THREE.Group();
  bladeAuraGroup.name = 'KuroganeBladeAuraFX';
  bladeAuraGroup.position.copy(bladeMid);
  bladeAuraGroup.quaternion.setFromUnitVectors(UP_Y, bladeAxis);
  bones.katana.add(bladeAuraGroup);

  const bladeAuraTex = createBladeAuraTexture(THREE);
  fxDisposables.push(bladeAuraTex);
  const bladePlaneGeo = new THREE.PlaneGeometry(0.115, bladeLen * 1.04);
  fxDisposables.push(bladePlaneGeo);

  const bladeCoreMat = new THREE.MeshBasicMaterial({
    map: bladeAuraTex,
    color: 0x7affb4,
    transparent: true,
    opacity: 0.28,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  const bladeFlameMat = new THREE.MeshBasicMaterial({
    map: bladeAuraTex,
    color: 0xff2a68,
    transparent: true,
    opacity: 0.22,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  fxDisposables.push(bladeCoreMat, bladeFlameMat);

  const bladePlaneA = new THREE.Mesh(bladePlaneGeo, bladeCoreMat);
  bladePlaneA.renderOrder = 4;
  const bladePlaneB = new THREE.Mesh(bladePlaneGeo, bladeFlameMat);
  bladePlaneB.rotation.y = Math.PI * 0.5;
  bladePlaneB.scale.set(1.38, 1.02, 1.0);
  bladePlaneB.renderOrder = 4;
  bladeAuraGroup.add(bladePlaneA, bladePlaneB);

  // Hip Soul-Lantern Spirit Halo
  const hipOrbLocal = rawToBoneLocal(bones.hip, HIP_ORB_RAW);
  const lanternFxGroup = new THREE.Group();
  lanternFxGroup.name = 'KuroganeLanternHaloFX';
  lanternFxGroup.position.copy(hipOrbLocal);
  bones.hip.add(lanternFxGroup);

  const spiritTex = createSpiritHaloTexture(THREE);
  fxDisposables.push(spiritTex);
  const haloGeo = new THREE.PlaneGeometry(0.28, 0.28);
  const haloMat = new THREE.MeshBasicMaterial({
    map: spiritTex,
    color: 0x58ff9a,
    transparent: true,
    opacity: 0.42,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  const spiritRingGeo = new THREE.RingGeometry(0.068, 0.088, 24);
  const spiritRingMat = new THREE.MeshBasicMaterial({
    color: 0x8effb8,
    transparent: true,
    opacity: 0.28,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  fxDisposables.push(haloGeo, haloMat, spiritRingGeo, spiritRingMat);

  const lanternHaloA = new THREE.Mesh(haloGeo, haloMat);
  lanternHaloA.renderOrder = 3;
  const lanternHaloB = new THREE.Mesh(haloGeo, haloMat);
  lanternHaloB.rotation.y = Math.PI * 0.5;
  lanternHaloB.renderOrder = 3;
  const lanternRing = new THREE.Mesh(spiritRingGeo, spiritRingMat);
  lanternRing.rotation.x = Math.PI * 0.5;
  lanternRing.renderOrder = 3;
  lanternFxGroup.add(lanternHaloA, lanternHaloB, lanternRing);

  // Attach model & world-space blade ribbon to boss.root
  boss.root.add(model, bladeRibbon.mesh);

  /* ===== ANIMATION SCRATCH & CRITICALLY-DAMPED STATE ===== */
  const euler = new THREE.Euler();
  const deltaQ = new THREE.Quaternion();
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
  const colFlash = new THREE.Color(1.0, 0.86, 0.88);
  const colRimP1 = new THREE.Color(0xa694ff);
  const colRimP2 = new THREE.Color(0xff3868);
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

  // Critically-damped springs for locomotion, posture, floor pin, secondary cloth lag & slash intensity
  const spTurnLead = makeSpring(0);
  const spStrafe = makeSpring(0);
  const spLunge = makeSpring(0);
  const spWalk = makeSpring(0);
  const spCrouch = makeSpring(0.05);
  const spPinnedY = makeSpring(0);
  const spClothTwist = makeSpring(0);
  const spSlashIntensity = makeSpring(0);

  let stridePhase = 0;
  let rage = 0;
  let clock = 0;
  let blinkWeight = 0;
  let comboWeight = 0;
  let judgeWeight = 0;
  let cycloneWeight = 0;
  let roarWeight = 0;
  let staggerWeight = 0;
  let hurtWeight = 0;
  let judgeDirS = 1;
  let psCoilS = 0;
  let psRoarS = 0;
  let deathP = 0;
  let bladeSurge = 0;
  let lanternSurge = 0;
  let slashFlash = 0;
  let soleMinY = 0;
  let liveSlashIntensity = 0;
  let disposed = false;

  let curDt = 0;
  let curInitial = true;
  function poseSpring(part, rx, ry = 0, rz = 0, omega = 18.0, order = 'XZY') {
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

  function getSwordTipWorldPos(outVec) {
    const target = outVec || new THREE.Vector3();
    boss.root.updateMatrixWorld(true);
    return bladeTipAnchor.getWorldPosition(target);
  }

  function getSwordBaseWorldPos(outVec) {
    const target = outVec || new THREE.Vector3();
    boss.root.updateMatrixWorld(true);
    return bladeBaseAnchor.getWorldPosition(target);
  }

  function getWorldBladeTip(out) {
    return getSwordTipWorldPos(out);
  }

  function getSlashIntensity() {
    return clamp(liveSlashIntensity, 0, 1);
  }

  function clearAttackFX() {
    bladeSurge = 0;
    lanternSurge = 0;
    slashFlash = 0;
    liveSlashIntensity = 0;
    snapSpring(spSlashIntensity, 0);
    bladeCoreMat.opacity = 0.24;
    bladeFlameMat.opacity = 0.14;
    bladeAuraGroup.scale.set(1, 1, 1);
    bladeRibbon.reset();
  }

  /* ===== SMOOTH 26-BONE MASTER ANIME SWORDSMAN CHOREOGRAPHY + SPRINGS + BLADE RIBBON ===== */
  function update(dt, t = 0, initial = false) {
    if (disposed) return;
    if (!initial && (!Number.isFinite(dt) || dt <= 0)) return;

    const safeDt = initial ? 0 : clamp(dt, 0, 0.1);
    curDt = safeDt;
    curInitial = initial;

    const kSlow = initial ? 1 : 1 - Math.exp(-safeDt * 8.0);
    const kFast = initial ? 1 : 1 - Math.exp(-safeDt * 17.5);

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
    const isBlink = !isDead && attackId === 'shadow_blink';
    const isCombo = !isDead && attackId === 'crescent_combo';
    const isJudge = !isDead && attackId === 'judgment_cut';
    const isCyclone = !isDead && attackId === 'crimson_cyclone';

    // Shared Smooth-Locomotion telemetry (with safe velocity fallback)
    const hasLoco = finite(boss.locoVersion, 0) >= 1;
    const refMaxSpd = Math.max(0.5, finite(boss.maxSpeed, 6.2));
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
      const isTeleport = dMove > 2.6;
      const rawSpd = isTeleport ? 0 : Math.min(dMove * invDt, 24);
      const fwdX = Math.sin(curYaw);
      const fwdZ = Math.cos(curYaw);
      const rightX = Math.cos(curYaw);
      const rightZ = -Math.sin(curYaw);
      const rawVFwd = isTeleport ? 0 : clamp((dx * fwdX + dz * fwdZ) * invDt, -24, 24);
      const rawVRight = isTeleport ? 0 : clamp((dx * rightX + dz * rightZ) * invDt, -24, 24);
      const rawYawV = clamp(dYaw * invDt, -16, 16);
      const kFb = 1 - Math.exp(-safeDt * 12.0);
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
          ? clamp(fbYawVel * 0.22, -1, 1)
          : clamp(finite(boss.turnLead, locoYawVel * 0.22), -1, 1);
        lungeFactor = clamp(finite(boss.lungeFactor, 0), 0, 1);
        castCharge = clamp(finite(boss.castCharge, 0), 0, 1);
      } else {
        moveSpeed = fbSpeed;
        speedNorm = clamp(fbSpeed / refMaxSpd, 0, 1.5);
        vFwd = fbVFwd;
        vRight = fbVRight;
        turnLead = clamp(fbYawVel * 0.22, -1, 1);
      }
    }

    const smoothStrafe = initial
      ? snapSpring(spStrafe, 0)
      : springDamp(spStrafe, isDead ? 0 : clamp(vRight / refMaxSpd, -1, 1), 13.0, safeDt);
    const smoothTurnLead = initial
      ? snapSpring(spTurnLead, 0)
      : springDamp(spTurnLead, isDead ? 0 : turnLead * (1 - cycloneWeight * 0.85), 13.5, safeDt);
    const smoothLunge = initial
      ? snapSpring(spLunge, 0)
      : springDamp(spLunge, isDead ? 0 : lungeFactor, 18.0, safeDt);

    rage += ((isP2 ? 1 : 0) - rage) * (initial ? 1 : 1 - Math.exp(-safeDt * 3.8));
    hurtWeight += ((isDead ? 0 : rawHurt) - hurtWeight) * kFast;

    blinkWeight += ((isBlink ? 1 : 0) - blinkWeight) * kFast;
    comboWeight += ((isCombo ? 1 : 0) - comboWeight) * kFast;
    judgeWeight += ((isJudge ? 1 : 0) - judgeWeight) * kSlow;
    cycloneWeight += ((isCyclone ? 1 : 0) - cycloneWeight) * kFast;
    roarWeight += ((isPhaseShift ? 1 : 0) - roarWeight) * kSlow;
    staggerWeight += ((isStaggered ? 1 : 0) - staggerWeight) * kSlow;

    const blinkSlideMask = isBlink && st >= 0.42 && st <= 0.68 ? 0.55 : 0;
    const rawWalkTarget = isDead
      ? 0
      : clamp(speedNorm + smoothLunge * 0.55 + blinkSlideMask * smoothLunge, 0, 1.35) *
        (1 - staggerWeight * 0.85);
    const walkWeight = initial
      ? snapSpring(spWalk, rawWalkTarget)
      : springDamp(spWalk, rawWalkTarget, 13.0, safeDt);

    if (!initial && !isDead) {
      if (speedNorm >= 0.08 || smoothLunge > 0.12) {
        const strideSpd = Math.max(moveSpeed, smoothLunge * 4.2);
        const dirSign = vFwd < -0.35 && Math.abs(vFwd) > Math.abs(vRight) * 0.7 ? -1 : 1;
        stridePhase += dirSign * (strideSpd * safeDt / 3.4) * (Math.PI * 2);
      } else {
        const neutralPhase = Math.round(stridePhase / Math.PI) * Math.PI;
        stridePhase += (neutralPhase - stridePhase) * (1 - Math.exp(-safeDt * 10.5));
      }
    }

    const targetDeathP = isDead ? (dying > 0 ? clamp(1 - dying / 2.6, 0, 1) : 1) : 0;
    if (initial) {
      deathP = targetDeathP;
    } else if (isDead) {
      deathP += (targetDeathP - deathP) * (1 - Math.exp(-safeDt * 14.0));
    } else {
      deathP = 0;
    }

    const aliveFactor = 1 - smoothstep(0.0, 0.25, deathP);
    clock += safeDt * (1.75 + rage * 0.55) * (0.25 + 0.75 * aliveFactor);
    const breath = Math.sin(clock) * aliveFactor;

    /* ============================================================================
     * MASTER ANIME KATANA CHOREOGRAPHY (HIP -> SPINE -> SHOULDER -> WRIST WHIP!)
     * ============================================================================ */
    let rawSlashInt = 0;

    // 1. SHADOW BLINK (1.15s): Ultra-low Iaido crouch -> lightning blink -> crisp draw-cut across waist + Zanshin!
    let blinkCoil = 0, blinkDrawWind = 0, blinkCut = 0, blinkZanshin = 0;
    if (isBlink) {
      blinkCoil = 1 - smoothstep(0.32, 0.44, st);
      blinkDrawWind = smoothstep(0.38, 0.50, st) * (1 - smoothstep(0.60, 0.69, st));
      blinkCut = smoothstep(0.62, 0.72, st) * (1 - smoothstep(0.92, 1.06, st));
      blinkZanshin = smoothstep(0.86, 0.98, st) * (1 - smoothstep(1.08, 1.15, st));
      rawSlashInt = Math.max(rawSlashInt, clamp(gaussian(st, 0.72, 0.13) * 1.15 + blinkDrawWind * 0.35, 0, 1));
    }

    // 2. CRESCENT COMBO: Fluid 4-Slash Flowing Sword Dance (0.42, 0.92, 1.42, 1.92s)
    //    Beat 0: Forehand Diagonal -> Beat 1: Reverse Rising Crescent
    //    Beat 2: Spinning Horizontal Waist Cut -> Beat 3: Overhead Shadowflame Execution Slam + Zanshin!
    let cbPelvisRy = 0, cbTwist = 0, cbPitch = 0, cbCrouch = 0;
    let cbUaRx = 0, cbUaRy = 0, cbUaRz = 0, cbFaRx = 0, cbHaRy = 0, cbKatRx = 0, cbKatRy = 0, cbKatRz = 0;
    let cbLUaRx = 0, cbLUaRz = 0, cbLFaRx = 0;
    let comboPulse = 0;
    if (isCombo) {
      // Beat 0 (0.42s): Forehand Diagonal Slash (High-Right -> Low-Left)
      const b0Pre = smoothstep(0.04, 0.28, st) * (1 - smoothstep(0.30, 0.43, st));
      const b0Hit = smoothstep(0.32, 0.44, st) * (1 - smoothstep(0.56, 0.72, st));
      // Beat 1 (0.92s): Reverse Rising Crescent (Low-Left -> Sky-High Right)
      const b1Pre = smoothstep(0.56, 0.78, st) * (1 - smoothstep(0.80, 0.93, st));
      const b1Hit = smoothstep(0.82, 0.94, st) * (1 - smoothstep(1.06, 1.22, st));
      // Beat 2 (1.42s): Spinning Horizontal Waist Cut (Deep Right Coil -> Wide Flat Sweeping Cleave)
      const b2Pre = smoothstep(1.06, 1.28, st) * (1 - smoothstep(1.30, 1.43, st));
      const b2Hit = smoothstep(1.32, 1.44, st) * (1 - smoothstep(1.56, 1.72, st));
      // Beat 3 (1.92s): Overhead Shadowflame Execution Slam + Zanshin finish
      const b3Pre = smoothstep(1.56, 1.78, st) * (1 - smoothstep(1.80, 1.93, st));
      const b3Hit = smoothstep(1.82, 1.94, st) * (1 - smoothstep(2.26, 2.52, st));

      cbPelvisRy = -0.32 * b0Pre + 0.36 * b0Hit + 0.38 * b1Pre - 0.38 * b1Hit - 0.44 * b2Pre + 0.50 * b2Hit - 0.14 * b3Pre + 0.22 * b3Hit;
      cbTwist    = -0.74 * b0Pre + 0.80 * b0Hit + 0.82 * b1Pre - 0.84 * b1Hit - 0.88 * b2Pre + 0.94 * b2Hit - 0.30 * b3Pre + 0.48 * b3Hit;
      cbPitch    = -0.14 * b0Pre + 0.34 * b0Hit + 0.32 * b1Pre - 0.22 * b1Hit + 0.30 * b2Pre + 0.22 * b2Hit - 0.28 * b3Pre + 0.50 * b3Hit;
      cbCrouch   =  0.14 * b0Pre + 0.24 * b0Hit + 0.30 * b1Pre + 0.10 * b1Hit + 0.36 * b2Pre + 0.28 * b2Hit + 0.06 * b3Pre + 0.40 * b3Hit;

      // Right arm & katana flowing seamlessly across all 4 cuts
      cbUaRx  = -1.58 * b0Pre - 0.32 * b0Hit - 0.26 * b1Pre - 1.76 * b1Hit - 0.72 * b2Pre - 0.86 * b2Hit - 2.34 * b3Pre + 0.36 * b3Hit;
      cbUaRy  = -0.44 * b0Pre + 0.86 * b0Hit + 0.80 * b1Pre - 0.76 * b1Hit - 0.68 * b2Pre + 0.96 * b2Hit - 0.18 * b3Pre + 0.46 * b3Hit;
      cbUaRz  = -0.74 * b0Pre + 0.60 * b0Hit + 0.56 * b1Pre - 0.88 * b1Hit - 0.98 * b2Pre + 0.66 * b2Hit - 0.26 * b3Pre + 0.38 * b3Hit;
      cbFaRx  = -0.58 * b0Pre - 0.16 * b0Hit - 0.48 * b1Pre - 0.14 * b1Hit - 0.62 * b2Pre - 0.12 * b2Hit - 0.44 * b3Pre - 0.14 * b3Hit;
      cbHaRy  = -0.26 * b0Pre + 0.46 * b0Hit + 0.38 * b1Pre - 0.44 * b1Hit - 0.36 * b2Pre + 0.54 * b2Hit - 0.12 * b3Pre + 0.34 * b3Hit;
      cbKatRx = -0.34 * b0Pre + 0.56 * b0Hit + 0.44 * b1Pre - 0.46 * b1Hit + 0.38 * b2Pre + 0.72 * b2Hit - 0.52 * b3Pre + 0.74 * b3Hit;
      cbKatRy = -0.30 * b0Pre + 0.64 * b0Hit + 0.52 * b1Pre - 0.62 * b1Hit - 0.44 * b2Pre + 0.88 * b2Hit - 0.18 * b3Pre + 0.48 * b3Hit;
      cbKatRz = -0.28 * b0Pre + 0.42 * b0Hit + 0.36 * b1Pre - 0.48 * b1Hit - 0.54 * b2Pre + 0.62 * b2Hit - 0.14 * b3Pre + 0.30 * b3Hit;

      // Left arm dynamic anime counter-balance & framing on Beat 3 overhead slam
      cbLUaRx = -0.62 * b0Pre + 0.48 * b0Hit + 0.42 * b1Pre - 0.52 * b1Hit + 0.44 * b2Pre - 0.40 * b2Hit - 1.72 * b3Pre + 0.58 * b3Hit;
      cbLUaRz =  0.34 * b0Pre + 0.64 * b0Hit + 0.52 * b1Pre + 0.44 * b1Hit + 0.56 * b2Pre + 0.82 * b2Hit - 0.18 * b3Pre + 0.74 * b3Hit;
      cbLFaRx = -0.58 * b0Pre - 0.24 * b0Hit - 0.48 * b1Pre - 0.26 * b1Hit - 0.52 * b2Pre - 0.22 * b2Hit - 0.48 * b3Pre - 0.24 * b3Hit;

      const p0 = gaussian(st, 0.42, 0.13);
      const p1 = gaussian(st, 0.92, 0.13);
      const p2 = gaussian(st, 1.42, 0.13);
      const p3 = gaussian(st, 1.92, 0.16) * 1.15;
      comboPulse = clamp(p0 + p1 + p2 + p3, 0, 1.25);
      rawSlashInt = Math.max(rawSlashInt, clamp(p0 * 1.05 + p1 * 1.05 + p2 * 1.10 + p3 * 1.15, 0, 1));
    }

    // 3. JUDGMENT CUT: Focused Iaido draw-twitch barrage (0.55 + i*0.24s) -> crisp final katana snap!
    let judgeFlick = 0;
    let judgeSnap = 0;
    let rawJudgeDir = judgeDirS;
    if (isJudge) {
      const count = isP2 ? 5 : 3;
      for (let i = 0; i < count; i++) {
        const hitT = 0.55 + i * 0.24;
        const f = gaussian(st, hitT, 0.072);
        if (f > judgeFlick) {
          judgeFlick = f;
          rawJudgeDir = i % 2 === 0 ? 1 : -1;
        }
      }
      const snapT = 0.55 + count * 0.24 + 0.16;
      judgeSnap = gaussian(st, snapT, 0.11);
      rawSlashInt = Math.max(rawSlashInt, clamp(judgeFlick * 1.15 + judgeSnap * 0.95, 0, 1));
    }
    judgeDirS += (rawJudgeDir - judgeDirS) * kFast;
    const judgeDir = judgeDirS;

    // 4. CRIMSON CYCLONE (P2, 2.1s): Deep coil -> extended horizontal katana spinning tempest + cushioned stop
    let cycCoil = 0, cycSpin = 0;
    if (isCyclone) {
      cycCoil = 1 - smoothstep(0.58, 0.74, st);
      cycSpin = smoothstep(0.66, 0.80, st) * (1 - smoothstep(1.90, 2.08, st));
      rawSlashInt = Math.max(rawSlashInt, clamp(cycCoil * 0.24 + cycSpin * 1.0, 0, 1));
    }

    // 5. PHASE SHIFT (0..1.25s): Coiled shadow draw -> dramatic katana-skyward roar
    let rawPsCoil = 0;
    let rawPsRoar = 0;
    if (isPhaseShift) {
      rawPsCoil = gaussian(st, 0.24, 0.18);
      rawPsRoar = smoothstep(0.34, 0.56, st) * (1 - smoothstep(1.02, 1.25, st));
      rawSlashInt = Math.max(rawSlashInt, rawPsRoar * 0.65);
    }
    psCoilS += (rawPsCoil - psCoilS) * kFast;
    psRoarS += (rawPsRoar - psRoarS) * kSlow;
    const psCoil = psCoilS;
    const psRoar = psRoarS;

    // Smooth slash intensity via critically-damped spring
    liveSlashIntensity = initial
      ? snapSpring(spSlashIntensity, isDead ? 0 : rawSlashInt)
      : clamp(springDamp(spSlashIntensity, isDead ? 0 : rawSlashInt, 24.0, safeDt), 0, 1);

    // Combat FX surge envelopes
    const targetSlashFlash = isDead
      ? 0
      : clamp(
          blinkCut * 1.30 +
          comboPulse * 1.20 +
          judgeFlick * 1.32 +
          judgeSnap * 1.05 +
          cycSpin * 1.18 +
          psRoar * 1.0 +
          castCharge * 0.35,
          0,
          1.35
        );
    slashFlash += (targetSlashFlash - slashFlash) * kFast;

    const targetBladeSurge = isDead
      ? 0
      : clamp(
          rage * 0.38 +
          blinkWeight * 0.78 +
          comboWeight * 0.88 +
          judgeWeight * 0.76 +
          cycloneWeight * 0.98 +
          roarWeight * 0.45 +
          psRoar * 0.65 +
          slashFlash * 0.52 +
          liveSlashIntensity * 0.45 +
          castCharge * 0.30,
          0,
          1.35
        );
    bladeSurge += (targetBladeSurge - bladeSurge) * kFast;

    const targetLanternSurge = isDead
      ? 0
      : clamp(
          rage * 0.45 +
          judgeWeight * 0.85 +
          judgeFlick * 0.55 +
          psRoar * 0.95 +
          cycSpin * 0.55 +
          blinkCoil * 0.50 +
          castCharge * 0.25,
          0,
          1.25
        );
    lanternSurge += (targetLanternSurge - lanternSurge) * kFast;

    // Crouch envelope (athletic samurai crouch-sprint & deep Iaido coils!)
    const walkVis = clamp(walkWeight, 0, 1.22);
    const targetCrouch = isDead
      ? 0
      : clamp(
          0.06 +
          0.18 * walkVis +
          0.48 * blinkCoil +
          0.32 * blinkDrawWind +
          0.22 * blinkCut +
          cbCrouch * comboWeight +
          0.40 * judgeWeight +
          0.46 * cycCoil +
          0.26 * cycSpin +
          0.44 * staggerWeight +
          0.38 * psCoil -
          0.06 * psRoar,
          0.02,
          0.56
        );
    const crouch = initial
      ? snapSpring(spCrouch, targetCrouch)
      : springDamp(spCrouch, targetCrouch, 16.0, safeDt);

    const dStage1 = smoothstep(0.0, 0.58, deathP);
    const dStage2 = smoothstep(0.28, 0.96, deathP);

    const stepSin = Math.sin(stridePhase) * walkVis;
    const liftL = Math.max(0, Math.cos(stridePhase)) * walkVis;
    const liftR = Math.max(0, -Math.cos(stridePhase)) * walkVis;
    const turnBank = smoothTurnLead;
    const strafeLean = smoothStrafe;

    // Dynamic spring frequencies: blistering katana whip speed + silky cloth/tasset drag!
    const attackAct = clamp(blinkWeight + comboWeight + judgeWeight + cycloneWeight, 0, 1);
    const omegaBody = 16.0 + 10.0 * attackAct;
    const omegaWeapon = 19.0 + 16.0 * attackAct;
    const omegaCloth = 9.5 + 3.0 * walkVis;
    const omegaLegs = 16.5 + 5.5 * walkVis;

    /* === 1. ROOT, HIP & PELVIS === */
    poseSpring(rigBones.root, 0, 0, 0, omegaBody, 'YXZ');
    poseSpring(rigBones.hip, 0, 0, 0, omegaBody, 'YXZ');

    const blinkTwist = -0.58 * blinkCoil - 0.78 * blinkDrawWind + 0.86 * blinkCut + 0.34 * blinkZanshin;
    const judgeTwist = (-0.42 + 0.72 * judgeFlick * judgeDir - 0.38 * judgeSnap) * judgeWeight;
    const cycTwist = -0.78 * cycCoil + 0.44 * cycSpin;
    const torsoTwistTotal = blinkTwist + cbTwist * comboWeight + judgeTwist + cycTwist;

    // Secondary cloth/scabbard lag spring captures delayed whipping inertia!
    const clothTwistLag = initial
      ? snapSpring(spClothTwist, torsoTwistTotal)
      : springDamp(spClothTwist, torsoTwistTotal, 8.5, safeDt);
    const twistWhipDelta = torsoTwistTotal - clothTwistLag;

    const pelvisRx = isDead
      ? 0.08 * dStage2
      : 0.08 * walkVis + 0.16 * smoothLunge + 0.20 * blinkCoil + 0.14 * blinkCut +
        0.16 * judgeWeight + 0.20 * cycCoil + 0.16 * staggerWeight + 0.14 * psCoil - 0.06 * psRoar;
    const pelvisRy = isDead
      ? 0.08 * dStage2
      : stepSin * 0.15 + torsoTwistTotal * 0.26 + cbPelvisRy * comboWeight * 0.35 + strafeLean * 0.15;
    const pelvisRz = isDead
      ? -0.05 * dStage2
      : -stepSin * 0.065 - turnBank * 0.095 - strafeLean * 0.09 + staggerWeight * 0.05 * Math.sin(clock * 2.3);
    poseSpring(rigBones.pelvis, pelvisRx, pelvisRy, pelvisRz, omegaBody, 'YXZ');

    /* === 2. WAIST, SPINE & CHEST (FULL KINETIC CHAIN WHIP) === */
    const forwardPitch =
      0.30 * walkVis +
      0.26 * smoothLunge +
      0.52 * blinkCoil + 0.28 * blinkDrawWind + 0.34 * blinkCut +
      cbPitch * comboWeight +
      0.36 * judgeWeight +
      0.44 * cycCoil + 0.30 * cycSpin +
      0.46 * staggerWeight +
      0.30 * psCoil - 0.26 * psRoar;

    const judgeQuiver = isJudge && st < 0.54 ? Math.sin(clock * 32) * 0.018 * smoothstep(0.15, 0.50, st) : 0;

    const waistRx = isDead ? 0.28 * dStage2 : 0.02 + 0.015 * breath + forwardPitch * 0.34;
    const waistRy = isDead ? 0.04 * dStage2 : -stepSin * 0.09 + torsoTwistTotal * 0.34 + turnBank * 0.09;
    const waistRz = isDead ? -0.04 * dStage2 : 0.05 * cycSpin - turnBank * 0.085 - strafeLean * 0.07 + staggerWeight * 0.05;
    poseSpring(rigBones.waist, waistRx, waistRy, waistRz, omegaBody, 'YXZ');

    const spineRx = isDead ? 0.36 * dStage2 : 0.02 + 0.020 * breath + forwardPitch * 0.34 + judgeQuiver;
    const spineRy = isDead ? 0.05 * dStage2 : -stepSin * 0.10 + torsoTwistTotal * 0.38 + turnBank * 0.11;
    const spineRz = isDead ? -0.04 * dStage2 : -0.08 * blinkCut - turnBank * 0.07 - strafeLean * 0.06 + staggerWeight * 0.05;
    poseSpring(rigBones.spine, spineRx, spineRy, spineRz, omegaBody, 'YXZ');

    const chestRx = isDead
      ? 0.42 * dStage2
      : -0.02 - 0.026 * breath + forwardPitch * 0.32 - 0.10 * hurtWeight + judgeQuiver;
    const chestRy = isDead ? -0.06 * dStage2 : -stepSin * 0.14 + torsoTwistTotal * 0.50 + turnBank * 0.24;
    const chestRz = isDead ? 0.04 * dStage2 : stepSin * 0.035 + 0.10 * cycSpin - turnBank * 0.09 - strafeLean * 0.055;
    poseSpring(rigBones.chest, chestRx, chestRy, chestRz, omegaBody, 'YXZ');

    /* === 3. NECK & KABUTO HEAD (DYNAMIC TARGET GAZE LOCK!) === */
    const busyMask = clamp(
      walkVis + blinkWeight + comboWeight + judgeWeight + cycloneWeight + staggerWeight + roarWeight,
      0,
      1
    );
    const idleScanY = (1 - busyMask) * 0.18 * Math.sin(clock * 0.52);

    const neckRx = isDead
      ? 0.34 * dStage2
      : -forwardPitch * 0.40 + 0.24 * staggerWeight - 0.18 * psRoar;
    const neckRy = isDead ? 0.06 * dStage2 : -torsoTwistTotal * 0.32 + turnBank * 0.14;
    poseSpring(rigBones.neck, neckRx, neckRy, -turnBank * 0.04, omegaBody, 'YXZ');

    const headRx = isDead
      ? 0.42 * dStage2
      : 0.02 + 0.018 * breath - forwardPitch * 0.34 + 0.30 * staggerWeight - 0.22 * psRoar - 0.08 * hurtWeight;
    const headRy = isDead
      ? 0.10 * dStage2
      : idleScanY - torsoTwistTotal * 0.46 + turnBank * 0.30 + staggerWeight * 0.12 * Math.sin(clock * 1.6);
    const headRz = isDead ? -0.14 * dStage2 : -turnBank * 0.05 + staggerWeight * 0.12;
    poseSpring(rigBones.head, headRx, headRy, headRz, omegaBody, 'YXZ');

    /* === 4. TASSETS & SCABBARD (SPRING-LAGGED SECONDARY INERTIA & FLARE!) === */
    const tassetFrontRx = isDead
      ? -0.62 * dStage1
      : -0.06 - 0.38 * walkVis - 0.24 * smoothLunge - 0.30 * Math.max(liftL, liftR) - 0.46 * crouch -
        0.34 * cycSpin - Math.abs(twistWhipDelta) * 0.22 + 0.04 * Math.sin(clock * 1.4);
    const tassetFrontRy = isDead
      ? 0
      : -stepSin * 0.14 - clothTwistLag * 0.24 - twistWhipDelta * 0.42 - turnBank * 0.22 - strafeLean * 0.18;
    const tassetFrontRz = isDead ? 0 : -turnBank * 0.10 - strafeLean * 0.14 - twistWhipDelta * 0.16;
    poseSpring(rigBones.tasset_front, tassetFrontRx, tassetFrontRy, tassetFrontRz, omegaCloth, 'XZY');

    const tassetBackRx = isDead
      ? 0.34 * dStage1
      : 0.06 + 0.44 * walkVis + 0.30 * smoothLunge + 0.28 * crouch + 0.46 * cycSpin +
        Math.abs(twistWhipDelta) * 0.26 + 0.04 * Math.cos(clock * 1.4);
    const tassetBackRy = isDead
      ? 0
      : stepSin * 0.12 - clothTwistLag * 0.20 - twistWhipDelta * 0.45 - turnBank * 0.26 - strafeLean * 0.22;
    const tassetBackRz = isDead ? 0 : -turnBank * 0.12 - strafeLean * 0.16 + twistWhipDelta * 0.18;
    poseSpring(rigBones.tasset_back, tassetBackRx, tassetBackRy, tassetBackRz, omegaCloth, 'XZY');

    const scabRx = isDead
      ? 0.24 * dStage2
      : 0.06 + 0.28 * walkVis + 0.24 * smoothLunge + 0.36 * cycSpin + 0.22 * blinkCut +
        0.14 * blinkCoil + 0.03 * breath;
    const scabRy = isDead
      ? -0.08 * dStage2
      : -stepSin * 0.18 - clothTwistLag * 0.28 - twistWhipDelta * 0.48 - turnBank * 0.32 - strafeLean * 0.24;
    const scabRz = isDead
      ? -0.08 * dStage2
      : -0.24 * cycSpin - 0.08 * walkVis - turnBank * 0.16 - strafeLean * 0.14;
    poseSpring(rigBones.scabbard, scabRx, scabRy, scabRz, omegaCloth, 'XZY');

    /* === 5. LEFT ARM (IAIDO SCABBARD GUARD, COUNTER-BALANCE, SPECTRAL FLARE) === */
    let clLRx = 0, clLRz = 0;
    let uaLRx = -0.14, uaLRy = 0.08, uaLRz = 0.14;
    let faLRx = -0.34, faLRy = 0.10, faLRz = -0.06;
    let haLRx = -0.08, haLRy = 0.08, haLRz = 0;

    if (isDead) {
      clLRx = 0.12 * dStage2;
      clLRz = -0.10 * dStage2;
      uaLRx = -0.78 * dStage2;
      uaLRy = 0.12 * dStage2;
      uaLRz = 0.22 + 0.28 * dStage2;
      faLRx = -0.56 - 0.24 * dStage2;
      faLRy = 0;
      faLRz = 0.04;
      haLRx = -0.22 * dStage2;
    } else {
      // Athletic samurai sprint counter-arm
      const walkArmL = -stepSin * 0.48;
      clLRz = 0.04 * breath + 0.10 * psRoar;
      uaLRx = lerp(-0.18, -0.36 + walkArmL, walkVis * 0.75) + 0.03 * breath;
      uaLRy = lerp(0.12, -0.08, walkVis * 0.75);
      uaLRz = 0.14 + 0.14 * walkVis + 0.02 * breath;
      faLRx = lerp(-0.44, -0.82 - Math.max(0, -walkArmL) * 0.28, walkVis * 0.75);
      faLRy = 0.14;
      faLRz = -0.08;
      haLRx = -0.10;

      // Shadow Blink: left hand grips left-hip scabbard in Iaido crouch -> whips back on waist draw-cut!
      if (blinkWeight > 0.001) {
        const bLUaRx = -0.46 * (blinkCoil + blinkDrawWind) + 0.56 * blinkCut + 0.22 * blinkZanshin;
        const bLUaRy = -0.32 * (blinkCoil + blinkDrawWind) + 0.24 * blinkCut;
        const bLUaRz =  0.08 * (blinkCoil + blinkDrawWind) + 0.68 * blinkCut + 0.36 * blinkZanshin;
        const bLFaRx = -0.96 * (blinkCoil + blinkDrawWind) - 0.22 * blinkCut - 0.34 * blinkZanshin;
        uaLRx = lerp(uaLRx, bLUaRx, blinkWeight);
        uaLRy = lerp(uaLRy, bLUaRy, blinkWeight);
        uaLRz = lerp(uaLRz, bLUaRz, blinkWeight);
        faLRx = lerp(faLRx, bLFaRx, blinkWeight);
      }

      // Crescent Combo: fluid martial counter-balance across all 4 cuts
      if (comboWeight > 0.001) {
        uaLRx = lerp(uaLRx, cbLUaRx, comboWeight);
        uaLRz = lerp(uaLRz, cbLUaRz, comboWeight);
        faLRx = lerp(faLRx, cbLFaRx, comboWeight);
      }

      // Judgment Cut: iconic Iaido left hand locked onto left-hip scabbard/soul-lantern!
      if (judgeWeight > 0.001) {
        uaLRx = lerp(uaLRx, -0.40 - 0.10 * judgeSnap, judgeWeight);
        uaLRy = lerp(uaLRy, -0.26, judgeWeight);
        uaLRz = lerp(uaLRz, 0.08 + 0.18 * judgeSnap, judgeWeight);
        faLRx = lerp(faLRx, -0.96, judgeWeight);
        faLRy = lerp(faLRy, -0.34, judgeWeight);
        haLRx = lerp(haLRx, -0.18, judgeWeight);
      }

      // Crimson Cyclone: coiled close -> flared wide for spinning tempest balance
      if (cycloneWeight > 0.001) {
        uaLRx = lerp(uaLRx, -0.45 * cycCoil - 0.20 * cycSpin, cycloneWeight);
        uaLRz = lerp(uaLRz, 0.12 * cycCoil + 1.14 * cycSpin, cycloneWeight);
        faLRx = lerp(faLRx, -0.78 * cycCoil - 0.16 * cycSpin, cycloneWeight);
      }

      // Phase Shift
      if (psCoil > 0.001 || psRoar > 0.001) {
        uaLRx += -0.55 * psCoil - 0.62 * psRoar;
        uaLRz += -0.08 * psCoil + 0.88 * psRoar;
        faLRx += -0.75 * psCoil - 0.35 * psRoar;
      }

      // Staggered
      if (staggerWeight > 0.001) {
        uaLRx = lerp(uaLRx, 0.22 + 0.04 * Math.sin(clock * 2.2), staggerWeight);
        uaLRz = lerp(uaLRz, 0.16, staggerWeight);
        faLRx = lerp(faLRx, -0.22, staggerWeight);
      }
    }
    poseSpring(rigBones.clavicle_L, clLRx, 0, clLRz, omegaWeapon, 'XZY');
    poseSpring(rigBones.upperarm_L, uaLRx, uaLRy, uaLRz, omegaWeapon, 'XZY');
    poseSpring(rigBones.forearm_L, faLRx, faLRy, faLRz, omegaWeapon, 'XZY');
    poseSpring(rigBones.hand_L, haLRx, haLRy, haLRz, omegaWeapon, 'XZY');

    /* === 6. RIGHT ARM & KATANA (SILKY ANIME SWORDMASTERY!) === */
    let clRRx = 0, clRRz = 0;
    let uaRRx = -0.24, uaRRy = -0.10, uaRRz = -0.18;
    let faRRx = -0.26, faRRy = -0.06, faRRz = 0.04;
    let haRRx = -0.06, haRRy = -0.06, haRRz = 0;
    let katRx = -0.08, katRy = -0.06, katRz = 0;

    if (isDead) {
      clRRx = 0.14 * dStage2;
      clRRz = 0.10 * dStage2;
      uaRRx = -0.52 * dStage2;
      uaRRy = -0.14 * dStage2;
      uaRRz = -0.24 - 0.26 * dStage2;
      faRRx = -0.34 - 0.16 * dStage2;
      faRRy = -0.08;
      haRRx = 0.18 * dStage2;
      katRx = 0.42 * dStage2;
      katRy = -0.18 * dStage2;
      katRz = -0.14 * dStage2;
    } else {
      // Poised samurai combat guard -> blade swept safely LOW-BEHIND right hip during athletic crouch-sprint!
      const sprintBlend = clamp(walkVis, 0, 1);
      const walkArmR = stepSin * 0.16;
      clRRz = -0.04 * breath - 0.12 * psRoar;
      uaRRx = lerp(-0.26, 0.44 + walkArmR, sprintBlend) + 0.025 * breath;
      uaRRy = lerp(-0.10, -0.32, sprintBlend);
      uaRRz = lerp(-0.16, -0.38, sprintBlend) - 0.02 * breath;
      faRRx = lerp(-0.30, -0.14, sprintBlend) - 0.02 * breath;
      faRRy = -0.08;
      faRRz = 0.04;
      haRRx = lerp(-0.06, 0.22, sprintBlend);
      katRx = lerp(-0.14, 0.34, sprintBlend) + 0.02 * Math.sin(clock * 1.1);
      katRy = lerp(0.08, -0.34, sprintBlend);
      katRz = lerp(0.04, -0.12, sprintBlend);

      // 1) Shadow Blink: ultra-low Iaido hip coil -> lightning blink -> razor horizontal-diagonal waist draw-cut + Zanshin!
      if (blinkWeight > 0.001) {
        clRRx += -0.10 * blinkDrawWind + 0.14 * blinkCut;
        clRRz +=  0.10 * blinkCoil - 0.18 * blinkCut;
        const bUaRx = -0.44 * blinkCoil - 0.56 * blinkDrawWind - 0.88 * blinkCut - 0.62 * blinkZanshin;
        const bUaRy =  0.62 * blinkCoil + 0.78 * blinkDrawWind - 0.88 * blinkCut - 0.64 * blinkZanshin;
        const bUaRz =  0.46 * blinkCoil + 0.58 * blinkDrawWind - 1.06 * blinkCut - 0.78 * blinkZanshin;
        const bFaRx = -0.86 * blinkCoil - 0.92 * blinkDrawWind - 0.16 * blinkCut - 0.24 * blinkZanshin;
        const bHaRy =  0.34 * blinkDrawWind - 0.48 * blinkCut - 0.32 * blinkZanshin;
        const bKatRx = 0.38 * blinkCoil + 0.44 * blinkDrawWind + 0.68 * blinkCut + 0.42 * blinkZanshin;
        const bKatRy = 0.48 * blinkCoil + 0.56 * blinkDrawWind - 0.82 * blinkCut - 0.58 * blinkZanshin;
        const bKatRz = 0.28 * blinkDrawWind - 0.44 * blinkCut - 0.24 * blinkZanshin;
        uaRRx = lerp(uaRRx, bUaRx, blinkWeight);
        uaRRy = lerp(uaRRy, bUaRy, blinkWeight);
        uaRRz = lerp(uaRRz, bUaRz, blinkWeight);
        faRRx = lerp(faRRx, bFaRx, blinkWeight);
        haRRy = lerp(haRRy, bHaRy, blinkWeight);
        katRx = lerp(katRx, bKatRx, blinkWeight);
        katRy = lerp(katRy, bKatRy, blinkWeight);
        katRz = lerp(katRz, bKatRz, blinkWeight);
      }

      // 2) Crescent Combo: Fluid 4-Slash Flowing Sword Dance (Forehand -> Rising -> Waist Cut -> Execution Slam!)
      if (comboWeight > 0.001) {
        clRRx += cbUaRx * 0.08 * comboWeight;
        clRRz += cbUaRz * 0.12 * comboWeight;
        uaRRx = lerp(uaRRx, cbUaRx, comboWeight);
        uaRRy = lerp(uaRRy, cbUaRy, comboWeight);
        uaRRz = lerp(uaRRz, cbUaRz, comboWeight);
        faRRx = lerp(faRRx, cbFaRx, comboWeight);
        haRRy = lerp(haRRy, cbHaRy, comboWeight);
        katRx = lerp(katRx, cbKatRx, comboWeight);
        katRy = lerp(katRy, cbKatRy, comboWeight);
        katRz = lerp(katRz, cbKatRz, comboWeight);
      }

      // 3) Judgment Cut: Focused Iaido draw-twitch barrage + crisp final katana snap!
      if (judgeWeight > 0.001) {
        const flickSign = judgeDir;
        clRRz += -0.12 * judgeFlick * judgeWeight;
        const jUaRx = -0.34 - 1.06 * judgeFlick - 0.36 * judgeSnap;
        const jUaRy =  0.44 + 0.88 * flickSign * judgeFlick - 0.62 * judgeSnap;
        const jUaRz =  0.22 - 0.84 * judgeFlick - 0.72 * judgeSnap;
        const jFaRx = -0.84 + 0.64 * judgeFlick - 0.18 * judgeSnap;
        const jHaRx = -0.14 - 0.32 * judgeFlick + 0.24 * judgeSnap;
        const jHaRy =  0.54 * flickSign * judgeFlick - 0.42 * judgeSnap;
        const jKatRx = 0.28 - 0.74 * judgeFlick + 0.56 * judgeSnap;
        const jKatRy = 0.22 + 1.06 * flickSign * judgeFlick - 0.72 * judgeSnap;
        const jKatRz = 0.36 * flickSign * judgeFlick - 0.32 * judgeSnap;
        uaRRx = lerp(uaRRx, jUaRx, judgeWeight);
        uaRRy = lerp(uaRRy, jUaRy, judgeWeight);
        uaRRz = lerp(uaRRz, jUaRz, judgeWeight);
        faRRx = lerp(faRRx, jFaRx, judgeWeight);
        haRRx = lerp(haRRx, jHaRx, judgeWeight);
        haRRy = lerp(haRRy, jHaRy, judgeWeight);
        katRx = lerp(katRx, jKatRx, judgeWeight);
        katRy = lerp(katRy, jKatRy, judgeWeight);
        katRz = lerp(katRz, jKatRz, judgeWeight);
      }

      // 4) Crimson Cyclone (P2): Deep coil -> Extended horizontal katana spinning tempest + cushioned stop
      if (cycloneWeight > 0.001) {
        const cUaRx = -0.32 * cycCoil - 0.24 * cycSpin;
        const cUaRy =  0.48 * cycCoil + 0.26 * cycSpin;
        const cUaRz =  0.34 * cycCoil - 1.16 * cycSpin;
        const cFaRx = -0.76 * cycCoil + 0.08 * cycSpin;
        const cFaRz =  0.04 * cycCoil - 0.12 * cycSpin;
        const cKatRx = 0.24 * cycCoil + 0.88 * cycSpin;
        const cKatRy = 0.26 * cycCoil + 0.56 * cycSpin;
        const cKatRz = 0.08 * cycCoil + 0.18 * cycSpin;
        clRRz += -0.14 * cycSpin;
        uaRRx = lerp(uaRRx, cUaRx, cycloneWeight);
        uaRRy = lerp(uaRRy, cUaRy, cycloneWeight);
        uaRRz = lerp(uaRRz, cUaRz, cycloneWeight);
        faRRx = lerp(faRRx, cFaRx, cycloneWeight);
        faRRz = lerp(faRRz, cFaRz, cycloneWeight);
        katRx = lerp(katRx, cKatRx, cycloneWeight);
        katRy = lerp(katRy, cKatRy, cycloneWeight);
        katRz = lerp(katRz, cKatRz, cycloneWeight);
      }

      // 5) Phase Shift: Dramatic diagonal katana raise across the twilight sky
      if (psCoil > 0.001 || psRoar > 0.001) {
        uaRRx += 0.28 * psCoil - 1.38 * psRoar;
        uaRRy += -0.20 * psCoil + 0.18 * psRoar;
        uaRRz += -0.18 * psCoil - 0.42 * psRoar;
        faRRx += -0.62 * psCoil - 0.14 * psRoar;
        katRx += 0.18 * psCoil - 0.18 * psRoar;
        katRy += -0.14 * psCoil + 0.14 * psRoar;
      }

      // 6) Staggered
      if (staggerWeight > 0.001) {
        uaRRx = lerp(uaRRx, 0.24 + 0.04 * Math.sin(clock * 2.3), staggerWeight);
        uaRRy = lerp(uaRRy, -0.14, staggerWeight);
        uaRRz = lerp(uaRRz, -0.20, staggerWeight);
        faRRx = lerp(faRRx, -0.16, staggerWeight);
        katRx = lerp(katRx, 0.36, staggerWeight);
        katRy = lerp(katRy, -0.16, staggerWeight);
      }
    }
    poseSpring(rigBones.clavicle_R, clRRx, 0, clRRz, omegaWeapon, 'XZY');
    poseSpring(rigBones.upperarm_R, uaRRx, uaRRy, uaRRz, omegaWeapon, 'XZY');
    poseSpring(rigBones.forearm_R, faRRx, faRRy, faRRz, omegaWeapon, 'XZY');
    poseSpring(rigBones.hand_R, haRRx, haRRy, haRRz, omegaWeapon, 'XZY');
    poseSpring(rigBones.katana, katRx, katRy, katRz, omegaWeapon, 'XZY');

    /* === 7. BIPEDAL SAMURAI LEGS (ATHLETIC CROUCH-SPRINT & LOW IAIDO FOOTWORK) === */
    const legPairs = [
      { s: 1, thigh: rigBones.thigh_L, calf: rigBones.calf_L, foot: rigBones.foot_L, swing: stepSin, lift: liftL },
      { s: -1, thigh: rigBones.thigh_R, calf: rigBones.calf_R, foot: rigBones.foot_R, swing: -stepSin, lift: liftR },
    ];
    for (let i = 0; i < 2; i++) {
      const l = legPairs[i];
      const s = l.s;
      let thighRx, thighRy, thighRz, calfRx, footRx, footRz;

      if (isDead) {
        if (s > 0) {
          thighRx = -1.46 * dStage1;
          thighRy = 0.10 * dStage1;
          thighRz = 0.06 * dStage1;
          calfRx = 1.52 * dStage1;
          footRx = -0.34 * dStage1;
          footRz = -0.05 * dStage1;
        } else {
          thighRx = 0.14 * dStage1;
          thighRy = -0.08 * dStage1;
          thighRz = -0.06 * dStage1;
          calfRx = 1.62 * dStage1;
          footRx = -0.44 * dStage1;
          footRz = 0.05 * dStage1;
        }
      } else {
        const stanceWide = 0.03 + 0.06 * judgeWeight + 0.07 * cycSpin + 0.05 * comboWeight +
                           0.04 * staggerWeight + Math.abs(strafeLean) * 0.055;
        const strafeRoll = strafeLean * 0.095;
        const iaidoSplit = (blinkCoil + judgeWeight * 0.7) * (s > 0 ? -0.18 : 0.14);
        thighRx = -0.46 * l.swing - 0.36 * l.lift - crouch - 0.16 * smoothLunge * (s > 0 ? 1 : -0.6) + iaidoSplit;
        thighRy = s * 0.04 + strafeLean * 0.06;
        thighRz = s * stanceWide + strafeRoll;
        calfRx = Math.max(0.02, 1.95 * crouch + 0.66 * l.lift + Math.max(0, -l.swing) * 0.26);
        footRx = -(thighRx + calfRx) * 0.84;
        footRz = -s * stanceWide * 0.80 - strafeRoll * 0.80;
      }

      poseSpring(l.thigh, thighRx, thighRy, thighRz, omegaLegs, 'XZY');
      poseSpring(l.calf, calfRx, 0, 0, omegaLegs, 'XZY');
      poseSpring(l.foot, footRx, 0, footRz, omegaLegs, 'XZY');
    }

    /* === 8. CRITICALLY-DAMPED FOOT / KNEE FLOOR-PINNING (ZERO VERTICAL POPS) === */
    model.position.y = 0;
    boss.root.updateMatrixWorld(true);

    const footLY = boss.root.worldToLocal(bones.foot_L.getWorldPosition(footTmp)).y;
    const footRY = boss.root.worldToLocal(bones.foot_R.getWorldPosition(footTmp)).y;
    const minFootY = Math.min(footLY, footRY);
    const standingOffsetY = restFootY - minFootY;

    let targetModelY = standingOffsetY;
    if (deathP > 0.001) {
      const kneeLY = boss.root.worldToLocal(bones.calf_L.getWorldPosition(footTmp)).y;
      const kneeRY = boss.root.worldToLocal(bones.calf_R.getWorldPosition(footTmp)).y;
      const minKneeY = Math.min(kneeLY, kneeRY);
      const kneeGroundOffsetY = kneeGroundClearance - minKneeY;
      const kneelBlend = smoothstep(0.08, 0.56, deathP);
      const safeGroundOffsetY = Math.max(standingOffsetY, kneeGroundOffsetY);
      targetModelY = lerp(standingOffsetY, safeGroundOffsetY, kneelBlend);
    }
    const safeTargetY = Number.isFinite(targetModelY) ? targetModelY : 0;
    const pinnedY = initial
      ? snapSpring(spPinnedY, safeTargetY)
      : springDamp(spPinnedY, safeTargetY, 26.0, safeDt);
    model.position.y = Number.isFinite(pinnedY) ? pinnedY : 0;
    soleMinY = (minFootY + model.position.y) - restFootY;
    model.updateMatrixWorld(true);

    /* === 9. UPDATE LIVE WORLD-SPACE SHADOWFLAME BLADE RIBBON (0 IDLE DC) === */
    if (isDead || deathP > 0.15) {
      bladeRibbon.reset();
    } else {
      boss.root.updateMatrixWorld(true);
      mInvRenderRoot.copy(boss.root.matrixWorld).invert();
      bladeBaseAnchor.getWorldPosition(vBaseWorld);
      bladeTipAnchor.getWorldPosition(vTipWorld);
      bladeRibbon.step(safeDt, clock, vBaseWorld, vTipWorld, liveSlashIntensity, mInvRenderRoot);
    }

    /* === 10. BLOOM-SAFE DYNAMIC EMISSIVES + NATIVE boss.hurt HIT-FLASH === */
    const alivePower = isDead ? 1 - smoothstep(0.05, 0.88, deathP) : 1;
    const stagFlicker = isStaggered
      ? 0.48 + 0.16 * Math.sin(clock * 18.0) * Math.cos(clock * 6.7)
      : 1.0;
    const powerScale = alivePower * lerp(1.0, stagFlicker, staggerWeight);
    const pulseWave = 0.5 + 0.5 * Math.sin(clock * 2.8);

    const rimHeat = clamp(rage * 0.55 + bladeSurge * 0.45 + psRoar * 0.55, 0, 1);
    sharedUniforms.uRimCol.value.copy(colRimP1).lerp(colRimP2, rimHeat);
    sharedUniforms.uRimAmt.value = lerp(
      0.08,
      clamp(0.46 + rage * 0.18 + bladeSurge * 0.24 - staggerWeight * 0.22, 0.18, 0.90),
      alivePower
    );

    const topRec = emissiveRecs.top_mat;
    if (topRec) {
      const topHeat = clamp(rage * 0.45 + bladeSurge * 0.45 + psRoar * 0.55, 0, 1);
      topRec.emColor.copy(colLow.setRGB(0.96, 1.0, 0.96)).lerp(colHigh.setRGB(1.06, 1.04, 0.92), topHeat);
      const baseTopI = 1.62 + 0.16 * pulseWave + rage * 0.44 + bladeSurge * 0.34 + psRoar * 0.36;
      topRec.emIntensity = clamp(baseTopI, 0, 2.65) * powerScale;
    }

    const orbRec = emissiveRecs.weapon_orb_mat;
    if (orbRec) {
      const orbHeat = clamp(rage * 0.40 + lanternSurge * 0.60, 0, 1);
      orbRec.emColor.copy(colLow.setRGB(0.94, 1.0, 0.96)).lerp(colHigh.setRGB(0.86, 1.08, 1.02), orbHeat);
      const baseOrbI = 1.44 + 0.18 * pulseWave + rage * 0.38 + lanternSurge * 0.48;
      orbRec.emIntensity = clamp(baseOrbI, 0, 2.45) * powerScale;
    }

    const activeHurt = !isDead && rawHurt > 0.02 ? rawHurt : 0;
    for (let i = 0; i < matRecords.length; i++) {
      const rec = matRecords[i];
      const mat = rec.mat;
      if (!mat || !mat.emissive) continue;

      if (rec.isEmissive) {
        if (activeHurt > 0 && !rec.isBlend) {
          mat.emissive.copy(rec.emColor).lerp(colFlash, activeHurt * 0.65);
          mat.emissiveIntensity = Math.min(2.75, rec.emIntensity + activeHurt * 0.42);
        } else {
          mat.emissive.copy(rec.emColor);
          mat.emissiveIntensity = rec.emIntensity;
        }
      } else {
        if (activeHurt > 0) {
          mat.emissive.setRGB(1.0 * activeHurt, 0.72 * activeHurt, 0.76 * activeHurt);
          mat.emissiveIntensity = 1.15;
        } else if (rec.baseEmissive) {
          const floorScale = 0.28 + 0.72 * alivePower;
          mat.emissive.copy(rec.baseEmissive).multiplyScalar(floorScale);
          mat.emissiveIntensity = 1.0;
        } else {
          mat.emissive.setHex(0x000000);
          mat.emissiveIntensity = 0;
        }
      }
    }

    /* === 11. BONE-ANCHORED SHADOWFLAME FX ANIMATION === */
    const bladeOpCore = clamp((0.20 + 0.08 * pulseWave + bladeSurge * 0.58 + slashFlash * 0.30) * powerScale, 0, 0.98);
    const bladeOpFlame = clamp((0.14 + 0.06 * pulseWave + rage * 0.18 + bladeSurge * 0.56 + slashFlash * 0.32) * powerScale, 0, 0.95);
    const showBladeAura = bladeOpCore > 0.015 || bladeOpFlame > 0.015;
    bladeAuraGroup.visible = showBladeAura;
    if (showBladeAura) {
      const wScale = 0.85 + bladeSurge * 0.84 + slashFlash * 0.62 + 0.08 * Math.sin(clock * 14.0);
      bladeAuraGroup.scale.set(wScale, 1.0 + bladeSurge * 0.08 + slashFlash * 0.06, wScale);
      bladeCoreMat.opacity = bladeOpCore;
      bladeFlameMat.opacity = bladeOpFlame;
      const bladeColorHeat = clamp(rage * 0.45 + bladeSurge * 0.55 + cycSpin * 0.45 + slashFlash * 0.30, 0, 1);
      bladeCoreMat.color.copy(colLow.setHex(0x64ffb4)).lerp(colHigh.setHex(0xff5288), bladeColorHeat * 0.65);
      bladeFlameMat.color.copy(colLow.setHex(0x9b38ff)).lerp(colHigh.setHex(0xff2454), clamp(bladeColorHeat + 0.2, 0, 1));
    }

    const lanternOp = clamp((0.34 + 0.10 * pulseWave + lanternSurge * 0.44) * powerScale, 0, 0.88);
    lanternFxGroup.visible = lanternOp > 0.015;
    if (lanternFxGroup.visible) {
      const lScale = (0.88 + 0.14 * pulseWave + lanternSurge * 0.48) * (0.25 + 0.75 * powerScale);
      lanternHaloA.scale.setScalar(lScale);
      lanternHaloB.scale.setScalar(lScale);
      haloMat.opacity = lanternOp;
      haloMat.color.copy(colLow.setHex(0x4eff96)).lerp(colHigh.setHex(0x98ffd4), clamp(lanternSurge * 0.75, 0, 1));

      const ringPulse = (clock * 0.85) % 1.0;
      const ringSc = 0.72 + ringPulse * (0.95 + lanternSurge * 0.75);
      lanternRing.scale.setScalar(ringSc);
      lanternRing.rotation.z = clock * 1.4;
      spiritRingMat.opacity = clamp(lanternOp * 0.65 * Math.sin(ringPulse * Math.PI), 0, 0.68);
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
    snapSpring(spCrouch, 0.05);
    snapSpring(spPinnedY, 0);
    snapSpring(spClothTwist, 0);
    snapSpring(spSlashIntensity, 0);
    stridePhase = 0;
    rage = finite(boss.phase, 1) >= 2 ? 1 : 0;
    clock = 0;
    blinkWeight = 0;
    comboWeight = 0;
    judgeWeight = 0;
    cycloneWeight = 0;
    roarWeight = 0;
    staggerWeight = 0;
    hurtWeight = 0;
    judgeDirS = 1;
    psCoilS = 0;
    psRoarS = 0;
    deathP = 0;
    bladeSurge = 0;
    lanternSurge = 0;
    slashFlash = 0;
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
      scale: KUROGANE_SCALE,
      height: KUROGANE_HEIGHT,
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
    bladeBaseAnchor.removeFromParent();
    bladeTipAnchor.removeFromParent();
    bladeAuraGroup.removeFromParent();
    lanternFxGroup.removeFromParent();
    model.removeFromParent();
    bladeRibbon.dispose();
    for (let i = 0; i < fxDisposables.length; i++) {
      const d = fxDisposables[i];
      if (d && typeof d.dispose === 'function') d.dispose();
    }
    fxDisposables.length = 0;
    disposeKuroganeAsset(model);
  }

  // Run initial pose snap before returning
  update(0, 0, true);

  return {
    model,
    materials,
    bones,
    bladeRibbon,
    update,
    resetPose,
    clearAttackFX,
    getWorldBladeTip,
    getSwordTipWorldPos,
    getSwordBaseWorldPos,
    getSlashIntensity,
    getStats,
    dispose,
  };
}
