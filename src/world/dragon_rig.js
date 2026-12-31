// High-Definition SkinnedMesh GLB Dragon Rig & Procedural Animator for Three.js r170
// Owns: Async parallel GLB loading (Velkhana / Celestial & Red Dragon / Crimson),
//       PBR shader/material calibration with cubic Fresnel rim + hit-flash + dissolve,
//       exact bind-world-axis procedural skeletal animation (3D figure-8 aerodynamic wings,
//       solved 4-foot quadruped stand & lateral-sequence walking gait with footplant events,
//       calibrated closed-to-roar jaw, animated tongues, Red Dragon eyelids & lip snarl,
//       sinuous neck/roar/bite choreography, 10/14-segment whip tail, takeoff & land_flare),
//       world-space wingtip ribbon trails, 56 elemental aura particles, and dynamic PointLight.

export const DRAGON_GLB_CONFIGS = {
  celestial: {
    key: 'velkhana',
    file: 'velkhana.glb',
    modelScale: 9.0,
    targetWingspan: 29.6,
    targetLength: 27.7,
    hitRadius: 7.4,
    breathLen: 36,
    bodyOffsetY: -6.6,
    landedOffsetY: -2.62,
    strideM: 4.20,
    stanceFraction: 0.52,
    wheelbaseZ: 4.50,
    trackX: 1.00,
  },
  crimson: {
    key: 'red_dragon',
    file: 'red_dragon.glb',
    modelScale: 9.4,
    targetWingspan: 33.8,
    targetLength: 23.3,
    hitRadius: 8.0,
    breathLen: 40,
    bodyOffsetY: -1.8,
    landedOffsetY: 0.79,
    strideM: 3.60,
    // Leave enough swing time for the outer paw on tight turns.
    stanceFraction: 0.52,
    wheelbaseZ: 4.62,
    trackX: 1.50,
  },
};

// Embedded verified fallback matching models/dragons/manifest.json so bone binding succeeds
// even if manifest.json is unreachable or loaded offline.
const FALLBACK_MANIFEST = {
  version: 1,
  totalBytes: 10477596,
  dragons: {
    velkhana: {
      file: 'velkhana.glb',
      bytes: 7155580,
      tris: 146028,
      verts: 107977,
      meshes: 4,
      meshNames: ['velkhana_eye', 'velkhana_body', 'velkhana_ice', 'velkhana_crest'],
      joints: 216,
      wingspan: 3.2848,
      length: 3.074,
      height: 0.9408,
      rootY: 0.7444,
      keyBones: {
        root: 'Root_00',
        pelvis: 'BoneFunction.000_01',
        spine: ['BoneFunction.001_02', 'BoneFunction.002_03'],
        chest: 'BoneFunction.002_03',
        neck: [
          'BoneFunction.100_05',
          'BoneFunction.101_06',
          'BoneFunction.102_07',
          'BoneFunction.103_08',
        ],
        head: 'BoneFunction.003_09',
        jaw: 'BoneFunction.004_012',
        tongue: 'BoneFunction.120_013',
        tongueChain: ['BoneFunction.120_013'],
        eyelids: null,
        upperLips: [],
        leftWing: [
          'BoneFunction.021_081',
          'BoneFunction.022_082',
          'BoneFunction.023_083',
          'BoneFunction.024_084',
        ],
        rightWing: [
          'BoneFunction.025_045',
          'BoneFunction.026_046',
          'BoneFunction.027_047',
          'BoneFunction.028_048',
        ],
        leftWingFingers: [
          ['BoneFunction.151_085', 'BoneFunction.152_086', 'BoneFunction.153_087', 'BoneFunction.154_088'],
          ['BoneFunction.200_089', 'BoneFunction.201_090', 'BoneFunction.202_091', 'BoneFunction.203_092'],
          ['BoneFunction.155_093', 'BoneFunction.156_094', 'BoneFunction.157_095', 'BoneFunction.158_096'],
          ['BoneFunction.204_097', 'BoneFunction.205_098', 'BoneFunction.206_099', 'BoneFunction.207_0100'],
          ['BoneFunction.159_0101', 'BoneFunction.160_0102', 'BoneFunction.161_0103', 'BoneFunction.162_0104'],
        ],
        rightWingFingers: [
          ['BoneFunction.171_049', 'BoneFunction.172_050', 'BoneFunction.173_051', 'BoneFunction.174_052'],
          ['BoneFunction.220_053', 'BoneFunction.221_054', 'BoneFunction.222_055', 'BoneFunction.223_056'],
          ['BoneFunction.175_057', 'BoneFunction.176_058', 'BoneFunction.177_059', 'BoneFunction.178_060'],
          ['BoneFunction.224_061', 'BoneFunction.225_062', 'BoneFunction.226_063', 'BoneFunction.227_064'],
          ['BoneFunction.179_065', 'BoneFunction.180_066', 'BoneFunction.181_067', 'BoneFunction.182_068'],
        ],
        leftWingTip: 'BoneFunction.158_096',
        rightWingTip: 'BoneFunction.178_060',
        tail: [
          'BoneFunction.140_0143',
          'BoneFunction.141_0144',
          'BoneFunction.142_0145',
          'BoneFunction.143_0146',
          'BoneFunction.144_0147',
          'BoneFunction.145_0148',
          'BoneFunction.146_0149',
          'BoneFunction.147_0150',
          'BoneFunction.148_0151',
          'BoneFunction.149_0152',
        ],
        legs: {
          frontLeft: [
            'BoneFunction.005_017',
            'BoneFunction.006_018',
            'BoneFunction.007_019',
            'BoneFunction.008_020',
            'BoneFunction.040_021',
          ],
          frontRight: [
            'BoneFunction.009_031',
            'BoneFunction.010_032',
            'BoneFunction.011_033',
            'BoneFunction.012_034',
            'BoneFunction.060_035',
          ],
          hindLeft: [
            'BoneFunction.013_0131',
            'BoneFunction.014_0132',
            'BoneFunction.015_0133',
            'BoneFunction.016_0134',
            'BoneFunction.080_0135',
          ],
          hindRight: [
            'BoneFunction.017_0119',
            'BoneFunction.018_0120',
            'BoneFunction.019_0121',
            'BoneFunction.020_0122',
            'BoneFunction.090_0123',
          ],
        },
        footTips: {
          frontLeft: 'BoneFunction.044_023',
          frontRight: 'BoneFunction.064_041',
          hindLeft: 'BoneFunction.084_0137',
          hindRight: 'BoneFunction.094_0129',
        },
        pawToes: {
          frontLeft: [
            ['BoneFunction.041_026', 'BoneFunction.042_027'],
            ['BoneFunction.043_022', 'BoneFunction.044_023'],
            ['BoneFunction.045_024', 'BoneFunction.046_025'],
          ],
          frontRight: [
            ['BoneFunction.061_036', 'BoneFunction.062_037'],
            ['BoneFunction.063_040', 'BoneFunction.064_041'],
            ['BoneFunction.065_038', 'BoneFunction.066_039'],
          ],
          hindLeft: [
            ['BoneFunction.081_0138', 'BoneFunction.082_0118'],
            ['BoneFunction.083_0136', 'BoneFunction.084_0137'],
            ['BoneFunction.085_0140', 'BoneFunction.086_0141'],
          ],
          hindRight: [
            ['BoneFunction.091_0126', 'BoneFunction.092_0127'],
            ['BoneFunction.093_0128', 'BoneFunction.094_0129'],
            ['BoneFunction.095_0124', 'BoneFunction.096_0125'],
          ],
        },
      },
    },
    red_dragon: {
      file: 'red_dragon.glb',
      bytes: 3322016,
      tris: 59692,
      verts: 34525,
      meshes: 2,
      meshNames: ['red_dragon_body', 'red_dragon_eyes'],
      joints: 266,
      wingspan: 3.6019,
      length: 2.4755,
      height: 0.3773,
      rootY: 0,
      keyBones: {
        root: 'Origin_04',
        pelvis: 'pelvis_038',
        spine: ['spine4_039', 'spine3_040', 'spine2_041', 'spine1_042'],
        chest: 'chest_043',
        neck: ['neck1_044', 'neck2_045', 'neck3_046', 'neck4_047', 'neck5_048'],
        head: 'head_049',
        jaw: 'jaw_050',
        tongue: 'tongue1_055',
        tongueChain: [
          'tongue1_055',
          'tongue2_056',
          'tongue3_057',
          'tongue4_058',
          'tongue5_059',
          'tongue6_060',
          'tongue7_061',
        ],
        eyelids: {
          upperL: 'eyelidUpper.L_069',
          lowerL: 'eyelidLower.L_070',
          upperR: 'eyelidUpper.R_078',
          lowerR: 'eyelidLower.R_079',
        },
        upperLips: [
          'lipUpper1.L_066',
          'lipUpper2.L_067',
          'lipUpper1.R_075',
          'lipUpper2.R_076',
        ],
        leftWing: ['upperWing.L_084', 'lowerWing.L_085', 'wingHand.L_08'],
        rightWing: ['upperWing.R_090', 'lowerWing.R_091', 'wingHand.R_0147'],
        leftWingFingers: [
          ['wingPointer1.L_09', 'wingPointer2.L_010', 'wingPointer3.L_011', 'wingPointer4.L_012', 'wingPointer5.L_013'],
          ['wingThumb1.L_014', 'wingThumb2.L_015'],
          [
            'wingMiddle1.L_016',
            'wingMiddle2.L_017',
            'wingMiddle3.L_018',
            'wingMiddle4.L_019',
            'wingMiddle5.L_020',
            'wingMiddle6.L_021',
            'wingMiddle6.L.001_022',
            'wingMiddle7.L_023',
          ],
          [
            'wingRing1.L_024',
            'wingRing2.L_025',
            'wingRing3.L_026',
            'wingRing4.L_027',
            'wingRing5.L_028',
            'wingRing6.L_029',
            'wingRing7.L_030',
            'wingRing8.L_031',
          ],
          [
            'wingPinky1.L_032',
            'wingPinky2.L_033',
            'wingPinky3.L_034',
            'wingPinky4.L_035',
            'wingPinky5.L_036',
            'wingPinky6.L_037',
          ],
        ],
        rightWingFingers: [
          [
            'wingPointer1.R_0148',
            'wingPointer2.R_0149',
            'wingPointer3.R_0150',
            'wingPointer4.R_0151',
            'wingPointer5.R_0152',
          ],
          ['wingThumb1.R_0153', 'wingThumb2.R_0154'],
          [
            'wingMiddle1.R_0155',
            'wingMiddle2.R_0156',
            'wingMiddle3.R_0157',
            'wingMiddle4.R_0158',
            'wingMiddle5.R_0159',
            'wingMiddle6.R_0160',
            'wingMiddle6.R.001_0161',
            'wingMiddle7.R_0162',
          ],
          [
            'wingRing1.R_0163',
            'wingRing2.R_0164',
            'wingRing3.R_0165',
            'wingRing4.R_0166',
            'wingRing5.R_0167',
            'wingRing6.R_0168',
            'wingRing7.R_0169',
            'wingRing8.R_0170',
          ],
          [
            'wingPinky1.R_0171',
            'wingPinky2.R_0172',
            'wingPinky3.R_0173',
            'wingPinky4.R_0174',
            'wingPinky5.R_0175',
            'wingPinky6.R_0176',
          ],
        ],
        leftWingTip: 'wingMiddle7.L_end_0206',
        rightWingTip: 'wingMiddle7.R_end_0250',
        tail: [
          'tail1_099',
          'tail2_0100',
          'tail3_0101',
          'tail4_0102',
          'tail5_0103',
          'tail6_0104',
          'tail7_0105',
          'tail8_0106',
          'tail9_0107',
          'tail10_0108',
          'tail11_0109',
          'tail12_0110',
          'tail13_0111',
          'tail14_0112',
        ],
        legs: {
          frontLeft: ['shoulder.L_086', 'upperArm.L_087', 'elbow.L_088', 'forearm.L_089', 'hand.L_0122'],
          frontRight: ['shoulder.R_092', 'upperArm.R_093', 'elbow.R_094', 'forearm.R_095', 'hand.R_0177'],
          hindLeft: ['Hip.L_0113', 'thigh.L_0114', 'lowerLeg.L_0115', 'ankle.L_0116', 'foot.L_0133'],
          hindRight: ['Hip.R_0117', 'thigh.R_0118', 'lowerLeg.R_0119', 'ankle.R_0121', 'foot.R_0188'],
        },
        footTips: {
          frontLeft: 'middle2.L_0128',
          frontRight: 'middle2.R_0183',
          hindLeft: 'middleToe2.L_0139',
          hindRight: 'middleToe2.R_0194',
        },
      },
    },
  },
};

const TEXTURE_SLOTS = ['map', 'normalMap', 'roughnessMap', 'metalnessMap', 'aoMap', 'emissiveMap', 'alphaMap'];
const TRAIL_SEGMENTS = 28;
const TRAIL_POINTS = TRAIL_SEGMENTS + 1;
const AURA_PARTICLE_COUNT = 56;
const SHADER_CACHE_PREFIX = 'dragon_glb_pbr_v2_';

/* ===== LOCAL MATH HELPERS ===== */
const clamp = (v, lo, hi) => (v < lo ? lo : v > hi ? hi : v);
const lerp = (a, b, t) => a + (b - a) * t;
const damp = (a, b, k, dt) => lerp(a, b, 1 - Math.exp(-k * dt));
const smoothstep = (e0, e1, x) => {
  const t = clamp((x - e0) / (e1 - e0 || 1), 0, 1);
  return t * t * (3 - 2 * t);
};
const finite = (v, fb = 0) => (Number.isFinite(v) ? v : fb);
const RAD2DEG = 180 / Math.PI;
const TWO_PI = Math.PI * 2;

// Exact critically damped step for a mode weight. Carry angular momentum
// through interrupted transitions without overshoot or a one-frame kick.
function poseBlend(rate) {
  let value = 0, velocity = 0;
  return (target, dt, reset) => {
    if (reset) {
      velocity = 0;
      value = target;
      return value;
    }
    const error = value - target;
    const slope = velocity + rate * error;
    const decay = Math.exp(-rate * dt);
    velocity = (velocity - rate * slope * dt) * decay;
    value = target + (error + slope * dt) * decay;
    return value;
  };
}

/* ===== VERIFIED BIOMECHANICAL POSE CONSTANTS (WAVE 13 AUDIT) ===== */
const LEG_PHASE_OFFSETS = {
  frontLeft: 0.0,
  hindRight: 0.25,
  frontRight: 0.50,
  hindLeft: 0.75,
};
const LEG_KEYS = ['frontLeft', 'hindRight', 'frontRight', 'hindLeft'];

const GROUND_STAND_POSES = {
  celestial: {
    // Grounded flat-paw Elder Dragon stance verified against Capcom MHW Velkhana:
    // wrist/ankle, paw pad, and all 3 forward toes rest horizontally on y ≈ 0.
    pelvisRx: 0.52,
    spineRxTotal: -0.10,
    spineArch: 0.28,
    hipRise: 0.76,
    frontDrop: 0.19,
    frontForwardOffset: -0.84,
    hindForwardOffset: -0.06,
    chestRx: 0.0,
    tailRx: [-0.46, -0.16, -0.05],
    neckRx: [-0.50, -0.36, -0.14, 0.16],
    headRx: 0.10,
    frontRx: [0.0, -0.68, 0.42, -0.56, -1.62],
    hindRx: [-0.18, 0.22, -0.22, -0.59, -1.00],
    pawAlign: {
      frontLeft:  { drx:  0.02, ry:  0.22, rz:  0.40, proxRx: 0.00, distRx:  0.00, innerYaw: -0.10, outerYaw:  0.12, sideDown:  0.06, sideZ:  0.07 },
      frontRight: { drx:  0.08, ry: -0.26, rz: -0.42, proxRx: 0.00, distRx:  0.00, innerYaw:  0.10, outerYaw: -0.12, sideDown:  0.00, sideZ: -0.05 },
      hindLeft:   { drx:  0.00, ry:  0.00, rz:  0.00, proxRx: 0.00, distRx: -0.18, innerYaw: -0.08, outerYaw:  0.10, sideDown:  0.06, sideZ:  0.00 },
      hindRight:  { drx: -0.16, ry: -0.05, rz:  0.00, proxRx: 0.00, distRx: -0.18, innerYaw:  0.08, outerYaw: -0.10, sideDown:  0.06, sideZ:  0.00 },
    },
  },
  crimson: {
    pelvisRx: 0.04,
    spineRxTotal: 0.02,
    chestRx: -0.04,
    tailRx: [0.06, 0.05, 0.04, 0.02],
    neckRx: [-0.28, -0.24, -0.14, 0.10, 0.16],
    headRx: 0.18,
    frontRx: [0.0, 0.30, 0.06, 0.62, -0.78],
    hindRx: [0.0, -0.14, -0.62, 0.68, 0.08],
  },
};

// Fit the bite to the skinned lip lines, not the joint axes: Celestial's
// bind pose is nearly shut, whereas Crimson's mandible starts well below it.
const JAW_CALIBRATION = {
  celestial: { closedRx: -0.06, openRx: 0.79, lipY: -0.096, lipZ: 0.115 },
  // The opposing rows of teeth interlock before the outer lips meet.
  // Fit the actual lip rims (side and snout) rather than the tooth tips.
  crimson: { closedRx: -1.01, openRx: 0.54, lipY: -0.004, lipZ: 0.115 },
};
const CRIMSON_TONGUE_REST_RX = [0.62, 0.22, 0.07, -0.14, 0, 0, -0.06];

// Crimson exhales through the mouth, then rests with the lips together for
// half a breathing cycle. Keep this phase identical on the two render paths.
export function sampleDragonPant(neckPhase, variant) {
  return smoothstep(variant === 'crimson' ? 0 : -0.76, 1, Math.sin(neckPhase));
}

// The bite lasts 1.25s and makes contact halfway through. Sample the curve
// directly on both rigs so smoothing never shifts contact to a later frame.
export function sampleBiteJaw(progress, startOpen = 0.14, variant) {
  const open = lerp(startOpen, 0.96, smoothstep(0, 0.31, progress));
  const release = variant === 'crimson' ? 0 : 0.14 * smoothstep(0.61, 0.97, progress);
  return open * (1 - smoothstep(0.35, 0.50, progress)) + release;
}

const WING_GROUND_FOLD = {
  celestial: {
    shLift: 0.90,
    shSweep: 0.56,
    shTwist: 0.22,
    elLift: -0.20,
    elSweep: 0.44,
    wrLift: -0.14,
    wrSweep: 0.22,
  },
  crimson: {
    shLift: 0.86,
    shSweep: 0.54,
    shTwist: 0.34,
    elLift: -0.18,
    elSweep: 0.40,
    wrLift: -0.14,
    wrSweep: 0.20,
  },
};

function normalizeVariant(v) {
  if (v === 1 || v === 'crimson' || v === 'red_dragon') return 'crimson';
  return 'celestial';
}

/* ===== SOFT RADIAL GLOW SPRITE TEXTURE (CANVAS + HEADLESS FALLBACK) ===== */
function createElementalParticleTexture(THREE) {
  const size = 64;
  if (typeof document !== 'undefined' && document.createElement) {
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const g = canvas.getContext && canvas.getContext('2d');
    if (g) {
      const half = size * 0.5;
      const grad = g.createRadialGradient(half, half, 0, half, half, half);
      grad.addColorStop(0.0, 'rgba(255, 255, 255, 1.0)');
      grad.addColorStop(0.24, 'rgba(255, 255, 255, 0.92)');
      grad.addColorStop(0.55, 'rgba(255, 255, 255, 0.34)');
      grad.addColorStop(1.0, 'rgba(255, 255, 255, 0.0)');
      g.fillStyle = grad;
      g.fillRect(0, 0, size, size);

      // Subtle crisp 4-point star glint core
      g.save();
      g.translate(half, half);
      g.fillStyle = 'rgba(255, 255, 255, 0.85)';
      g.beginPath();
      g.moveTo(0, -half * 0.72);
      g.quadraticCurveTo(3, -3, half * 0.72, 0);
      g.quadraticCurveTo(3, 3, 0, half * 0.72);
      g.quadraticCurveTo(-3, 3, -half * 0.72, 0);
      g.quadraticCurveTo(-3, -3, 0, -half * 0.72);
      g.closePath();
      g.fill();
      g.restore();

      const tex = new THREE.CanvasTexture(canvas);
      if (THREE.SRGBColorSpace) tex.colorSpace = THREE.SRGBColorSpace;
      tex.needsUpdate = true;
      return tex;
    }
  }

  // Headless Node fallback DataTexture
  const data = new Uint8Array(size * size * 4);
  for (let y = 0; y < size; y++) {
    const dy = (y + 0.5) / size * 2 - 1;
    for (let x = 0; x < size; x++) {
      const dx = (x + 0.5) / size * 2 - 1;
      const r = Math.hypot(dx, dy);
      const a = clamp(1 - r, 0, 1);
      const v = a * a;
      const idx = (y * size + x) * 4;
      data[idx] = 255;
      data[idx + 1] = 255;
      data[idx + 2] = 255;
      data[idx + 3] = Math.round(v * 255);
    }
  }
  const tex = new THREE.DataTexture(data, size, size, THREE.RGBAFormat);
  if (THREE.SRGBColorSpace) tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

/* ===== PROCEDURAL SKY/GROUND PMREM ENVMAP (DRAGON-ONLY IBL, HEADLESS-SAFE) ===== */
function createDragonEnvMap(THREE, renderer) {
  const noop = { texture: null, dispose: () => {} };
  if (
    !THREE ||
    !renderer ||
    typeof THREE.PMREMGenerator !== 'function' ||
    typeof renderer.getContext !== 'function'
  ) {
    return noop;
  }

  let gl = null;
  try {
    gl = renderer.getContext();
  } catch (_err) {
    return noop;
  }
  if (!gl) return noop;

  let pmrem = null;
  let envScene = null;
  const tempGeos = [];
  const tempMats = [];
  try {
    envScene = new THREE.Scene();

    // Sculpted alpine sky -> crisp daylight horizon -> muted sage earth gradient dome
    const domeGeo = new THREE.SphereGeometry(14, 16, 12);
    const posAttr = domeGeo.attributes.position;
    const colArr = new Float32Array(posAttr.count * 3);
    const cZenith = new THREE.Color(0.28, 0.54, 0.92);
    const cHorizon = new THREE.Color(0.90, 0.94, 0.98);
    const cGround = new THREE.Color(0.18, 0.22, 0.18);
    const cTmp = new THREE.Color();
    for (let i = 0; i < posAttr.count; i++) {
      const ny = clamp(posAttr.getY(i) / 14, -1, 1);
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

    // Warm key sun lobe aligned with daytime directional light (0.45, 0.75, 0.48)
    const sunGeo = new THREE.SphereGeometry(2.1, 10, 8);
    const sunMat = new THREE.MeshBasicMaterial({
      color: new THREE.Color(2.35, 2.20, 1.92),
      toneMapped: false,
    });
    const sunMesh = new THREE.Mesh(sunGeo, sunMat);
    sunMesh.position.set(0.45, 0.75, 0.48).normalize().multiplyScalar(10.5);
    tempGeos.push(sunGeo);
    tempMats.push(sunMat);
    envScene.add(sunMesh);

    // Cool opposite sky bounce lobe for clean specular bevel separation on ice & scales
    const fillGeo = new THREE.SphereGeometry(3.2, 10, 8);
    const fillMat = new THREE.MeshBasicMaterial({
      color: new THREE.Color(0.55, 0.78, 1.12),
      toneMapped: false,
    });
    const fillMesh = new THREE.Mesh(fillGeo, fillMat);
    fillMesh.position.set(-0.60, 0.45, -0.50).normalize().multiplyScalar(10.5);
    tempGeos.push(fillGeo);
    tempMats.push(fillMat);
    envScene.add(fillMesh);

    pmrem = new THREE.PMREMGenerator(renderer);
    const renderTarget = pmrem.fromScene(envScene, 0.04);
    pmrem.dispose();
    pmrem = null;

    for (let i = 0; i < tempGeos.length; i++) tempGeos[i].dispose();
    for (let i = 0; i < tempMats.length; i++) tempMats[i].dispose();

    return {
      texture: renderTarget ? renderTarget.texture : null,
      dispose: () => {
        if (renderTarget && typeof renderTarget.dispose === 'function') {
          renderTarget.dispose();
        }
      },
    };
  } catch (_err) {
    if (pmrem && typeof pmrem.dispose === 'function') {
      try {
        pmrem.dispose();
      } catch (_e2) {}
    }
    for (let i = 0; i < tempGeos.length; i++) {
      try {
        tempGeos[i].dispose();
      } catch (_e2) {}
    }
    for (let i = 0; i < tempMats.length; i++) {
      try {
        tempMats[i].dispose();
      } catch (_e2) {}
    }
    return noop;
  }
}

/* ===== SHADER PATCHING (PURE MULTIPLICATIVE QUARTIC SUN-GATED FRESNEL IN GLSL) ===== */
function patchDragonMaterialShader(THREE, mat, sharedUniforms, opts) {
  if (!mat) return;
  const uRimCol = { value: new THREE.Color(opts.rimHex) };
  const uRimBase = { value: opts.rimBase };
  const uRimGain = { value: opts.rimGain ?? 0.38 };
  const uAmbientLift = { value: Math.min(0.02, opts.ambientLift ?? 0.02) };
  const uDissolveCol = { value: new THREE.Color(opts.dissolveHex) };
  const cacheKey = SHADER_CACHE_PREFIX + opts.tag;

  mat.userData.dragonUniforms = {
    uRimCol,
    uRimBase,
    uRimGain,
    uAmbientLift,
    uDissolveCol,
    uRimBoost: sharedUniforms.uRimBoost,
    uHitFlash: sharedUniforms.uHitFlash,
    uNight: sharedUniforms.uNight,
    uDissolve: sharedUniforms.uDissolve,
  };

  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uRimCol = uRimCol;
    shader.uniforms.uRimBase = uRimBase;
    shader.uniforms.uRimGain = uRimGain;
    shader.uniforms.uRimBoost = sharedUniforms.uRimBoost;
    shader.uniforms.uAmbientLift = uAmbientLift;
    shader.uniforms.uHitFlash = sharedUniforms.uHitFlash;
    shader.uniforms.uNight = sharedUniforms.uNight;
    shader.uniforms.uDissolve = sharedUniforms.uDissolve;
    shader.uniforms.uDissolveCol = uDissolveCol;

    if (
      shader.vertexShader.includes('#include <common>') &&
      shader.vertexShader.includes('#include <begin_vertex>') &&
      !shader.vertexShader.includes('varying vec3 vDragBindPos;')
    ) {
      shader.vertexShader = shader.vertexShader
        .replace(
          '#include <common>',
          '#include <common>\nvarying vec3 vDragBindPos;'
        )
        .replace(
          '#include <begin_vertex>',
          '#include <begin_vertex>\nvDragBindPos = position;'
        );
    }

    if (
      shader.fragmentShader.includes('#include <common>') &&
      shader.fragmentShader.includes('#include <opaque_fragment>') &&
      !shader.fragmentShader.includes('uniform float uRimBoost;')
    ) {
      shader.fragmentShader = shader.fragmentShader
        .replace(
          '#include <common>',
          `#include <common>
uniform vec3 uRimCol;
uniform float uRimBase;
uniform float uRimGain;
uniform float uRimBoost;
uniform float uAmbientLift;
uniform float uHitFlash;
uniform float uNight;
uniform float uDissolve;
uniform vec3 uDissolveCol;
varying vec3 vDragBindPos;`
        )
        .replace(
          '#include <opaque_fragment>',
          `{
  vec3 dN = normalize( normal + vec3( 0.0, 0.0, 0.0001 ) );
  vec3 dV = normalize( vViewPosition + vec3( 0.0, 0.0, 0.0001 ) );
  float dF = clamp( 1.0 - abs( dot( dN, dV ) ), 0.0, 1.0 );
  float dF2 = dF * dF;
  float dF4 = dF2 * dF2;
  #if NUM_DIR_LIGHTS > 0
    vec3 dL = normalize( directionalLights[ 0 ].direction );
  #else
    vec3 dL = normalize( vec3( 0.45, 0.75, 0.48 ) );
  #endif
  float dSide = smoothstep( -0.25, 0.45, dot( dN, dL ) );
  float dRimAmt = uRimBase + uRimBoost * uRimGain;
  vec3 dSkyLift = diffuseColor.rgb * ( uAmbientLift * ( 1.0 - uNight * 0.42 ) );
  outgoingLight += dSkyLift;
  outgoingLight += uRimCol * ( dF4 * dRimAmt * ( 0.28 + 0.72 * dSide ) * ( 1.0 + uNight * 0.25 ) );
  if ( uHitFlash > 0.001 ) {
    float dHf = clamp( uHitFlash, 0.0, 1.0 );
    outgoingLight = mix( outgoingLight, vec3( 1.35, 1.32, 1.38 ) + uRimCol * 0.45, dHf * 0.62 );
    outgoingLight += uRimCol * ( dF2 * dHf * 0.90 );
  }
  if ( uDissolve > 0.001 ) {
    float dP = clamp( uDissolve, 0.0, 1.0 );
    float dWave = sin( vDragBindPos.x * 11.0 + vDragBindPos.y * 17.0 ) * 0.35
                + cos( vDragBindPos.z * 13.0 - vDragBindPos.y * 9.0 ) * 0.35
                + sin( ( vDragBindPos.x + vDragBindPos.z ) * 23.0 ) * 0.30;
    float dNoise = dWave * 0.5 + 0.5;
    float dCut = dP * 1.12;
    if ( dNoise < dCut - 0.10 ) discard;
    float dEdge = 1.0 - smoothstep( 0.0, 0.14, dNoise - ( dCut - 0.10 ) );
    outgoingLight += uDissolveCol * ( dEdge * 3.2 );
  }
}
#include <opaque_fragment>`
        );
    }
  };

  mat.customProgramCacheKey = () => cacheKey;
  mat.needsUpdate = true;
}

function configureTextureAnisotropy(mat, maxAniso) {
  if (!mat) return;
  for (let i = 0; i < TEXTURE_SLOTS.length; i++) {
    const tex = mat[TEXTURE_SLOTS[i]];
    if (tex && tex.isTexture) {
      tex.anisotropy = maxAniso;
    }
  }
}

/* ===== CALIBRATE DRAGON MESHES & MATERIALS ===== */
function calibrateDragonVisuals(THREE, modelRoot, variant, maxAniso, sharedUniforms, envMap) {
  const isCel = variant === 'celestial';
  const meshes = [];
  const matRefs = {
    body: null,
    ice: null,
    crest: null,
    eye: null,
    all: [],
  };

  modelRoot.traverse((obj) => {
    if (!obj || !obj.isMesh) return;
    obj.frustumCulled = false;
    obj.castShadow = true;
    obj.receiveShadow = true;
    meshes.push(obj);

    const meshName = (obj.name || '').toLowerCase();
    const mats = Array.isArray(obj.material) ? obj.material : [obj.material];

    for (let i = 0; i < mats.length; i++) {
      const mat = mats[i];
      if (!mat) continue;
      if (matRefs.all.includes(mat)) continue;
      matRefs.all.push(mat);

      configureTextureAnisotropy(mat, maxAniso);
      if (envMap) mat.envMap = envMap;
      mat.transparent = false;
      mat.depthWrite = true;

      if (isCel) {
        if (meshName.includes('ice')) {
          mat.side = THREE.DoubleSide;
          mat.roughness = 0.18;
          mat.metalness = 0.18;
          mat.envMapIntensity = 0.88;
          if (mat.normalMap && mat.normalScale) mat.normalScale.set(1.25, 1.25);
          if (mat.color) mat.color.setHex(0xcbeeff);
          if (mat.emissive) mat.emissive.setHex(0x28b8f0);
          mat.emissiveIntensity = 0.08;
          patchDragonMaterialShader(THREE, mat, sharedUniforms, {
            tag: 'vel_ice',
            rimHex: 0x9ff6ff,
            rimBase: 0.32,
            rimGain: 0.48,
            ambientLift: 0.02,
            dissolveHex: 0xd8ffff,
          });
          matRefs.ice = mat;
        } else if (meshName.includes('crest')) {
          mat.side = THREE.DoubleSide;
          mat.roughness = 0.26;
          mat.metalness = 0.28;
          mat.envMapIntensity = 0.72;
          if (mat.normalMap && mat.normalScale) mat.normalScale.set(1.35, 1.35);
          if (mat.color) mat.color.setRGB(0.84, 0.92, 1.00);
          if (mat.emissive) mat.emissive.setHex(0x1e80c4);
          mat.emissiveIntensity = 0.05;
          patchDragonMaterialShader(THREE, mat, sharedUniforms, {
            tag: 'vel_crest',
            rimHex: 0x8cf2ff,
            rimBase: 0.26,
            rimGain: 0.40,
            ambientLift: 0.02,
            dissolveHex: 0x9cf6ff,
          });
          matRefs.crest = mat;
        } else if (meshName.includes('eye')) {
          mat.roughness = 0.18;
          mat.metalness = 0.10;
          mat.envMapIntensity = 0.65;
          if (mat.color) mat.color.setHex(0xe8f6ff);
          if (mat.emissive) mat.emissive.setHex(0x52d4ff);
          mat.emissiveIntensity = 0.45;
          patchDragonMaterialShader(THREE, mat, sharedUniforms, {
            tag: 'vel_eye',
            rimHex: 0xc8fbff,
            rimBase: 0.15,
            rimGain: 0.30,
            ambientLift: 0.02,
            dissolveHex: 0xe8ffff,
          });
          matRefs.eye = mat;
        } else {
          // velkhana_body (royal silver-frost scales & alpha-masked membranes)
          mat.alphaTest = 0.5;
          mat.transparent = false;
          mat.side = THREE.DoubleSide;
          if (mat.color) mat.color.setRGB(0.88, 0.93, 1.00);
          mat.roughness = 0.44;
          mat.metalness = 0.14;
          mat.envMapIntensity = 0.48;
          if (mat.normalMap && mat.normalScale) mat.normalScale.set(1.35, 1.35);
          patchDragonMaterialShader(THREE, mat, sharedUniforms, {
            tag: 'vel_body',
            rimHex: 0x7eeeff,
            rimBase: 0.20,
            rimGain: 0.38,
            ambientLift: 0.02,
            dissolveHex: 0xa8f8ff,
          });
          matRefs.body = mat;
        }
      } else {
        if (meshName.includes('eye')) {
          mat.side = THREE.DoubleSide;
          mat.roughness = 0.20;
          mat.metalness = 0.10;
          mat.envMapIntensity = 0.60;
          if (mat.emissive) mat.emissive.setHex(0xffc22e);
          mat.emissiveIntensity = 0.95;
          patchDragonMaterialShader(THREE, mat, sharedUniforms, {
            tag: 'red_eye',
            rimHex: 0xffe268,
            rimBase: 0.18,
            rimGain: 0.30,
            ambientLift: 0.02,
            dissolveHex: 0xffe478,
          });
          matRefs.eye = mat;
        } else {
          // red_dragon_body (rich volcanic crimson scales + restrained magma veins via native emissiveMap)
          mat.side = THREE.DoubleSide;
          if (mat.color) mat.color.setRGB(0.96, 0.72, 0.68);
          mat.roughness = 0.86;
          mat.metalness = 0.08;
          mat.envMapIntensity = 0.38;
          if (mat.normalMap && mat.normalScale) mat.normalScale.set(1.35, 1.35);
          if (mat.aoMap && typeof mat.aoMapIntensity === 'number') {
            mat.aoMapIntensity = 1.0;
          }
          if (mat.emissive) mat.emissive.setHex(0xff4c0e);
          mat.emissiveIntensity = 0.38;
          patchDragonMaterialShader(THREE, mat, sharedUniforms, {
            tag: 'red_body',
            rimHex: 0xff6e1c,
            rimBase: 0.18,
            rimGain: 0.32,
            ambientLift: 0.02,
            dissolveHex: 0xff7a24,
          });
          matRefs.body = mat;
        }
      }
    }
  });

  return { meshes, matRefs };
}

/* ===== EXACT BIND-WORLD-AXIS BONE BINDING ===== */
// Three.js r170 GLTFLoader runs THREE.PropertyBinding.sanitizeNodeName() on every
// node name, stripping '.', ':', '/', '[', ']' and replacing whitespace with '_'.
function sanitizeBoneName(THREE, name) {
  if (!name) return '';
  const str = String(name);
  if (THREE && THREE.PropertyBinding && typeof THREE.PropertyBinding.sanitizeNodeName === 'function') {
    return THREE.PropertyBinding.sanitizeNodeName(str);
  }
  return str.replace(/\s/g, '_').replace(/[\[\].:\/]/g, '');
}

function collectBoneMap(THREE, modelRoot) {
  const byName = new Map();
  modelRoot.traverse((obj) => {
    if (!obj || !obj.name) return;
    const raw = obj.name;
    if (!byName.has(raw) || obj.isBone) {
      byName.set(raw, obj);
    }
    const clean = sanitizeBoneName(THREE, raw);
    if (clean && (!byName.has(clean) || obj.isBone)) {
      byName.set(clean, obj);
    }
  });
  return byName;
}

function buildBoneBinding(THREE, modelRoot, keyBones, variant) {
  // Ensure bind-pose world matrices are freshly computed relative to modelRoot's upright frame
  modelRoot.updateMatrixWorld(true);
  const rootWorldQ = new THREE.Quaternion();
  if (typeof modelRoot.getWorldQuaternion === 'function') {
    modelRoot.getWorldQuaternion(rootWorldQ);
  }
  const invRootWorldQ = rootWorldQ.clone().invert();

  const byName = collectBoneMap(THREE, modelRoot);
  const boundEntries = new Map();
  const requestedNames = new Set();

  function bindOne(name) {
    if (!name) return null;
    requestedNames.add(name);
    if (boundEntries.has(name)) return boundEntries.get(name);
    const bone = byName.get(name) || byName.get(sanitizeBoneName(THREE, name));
    if (!bone) return null;

    const boneWorldQ = new THREE.Quaternion();
    bone.getWorldQuaternion(boneWorldQ);
    // Relative quaternion from upright dragon root space -> bone local space
    const relQ = invRootWorldQ.clone().multiply(boneWorldQ);
    const invRelQ = relQ.clone().invert();

    const entry = {
      name,
      bone,
      baseQuat: bone.quaternion.clone(),
      basePos: bone.position.clone(),
      axisX: new THREE.Vector3(1, 0, 0).applyQuaternion(invRelQ).normalize(),
      axisY: new THREE.Vector3(0, 1, 0).applyQuaternion(invRelQ).normalize(),
      axisZ: new THREE.Vector3(0, 0, 1).applyQuaternion(invRelQ).normalize(),
    };
    boundEntries.set(name, entry);
    return entry;
  }

  function bindList(names) {
    if (!Array.isArray(names)) return [];
    const out = [];
    for (let i = 0; i < names.length; i++) {
      const e = bindOne(names[i]);
      if (e) out.push(e);
    }
    return out;
  }

  function bindFingerGroups(groups) {
    if (!Array.isArray(groups)) return [];
    return groups.map((chain) => bindList(chain)).filter((c) => c.length > 0);
  }

  const root = bindOne(keyBones.root);
  const pelvis = bindOne(keyBones.pelvis);
  const spine = bindList(keyBones.spine);
  const chest = bindOne(keyBones.chest);
  const neck = bindList(keyBones.neck);
  const head = bindOne(keyBones.head);
  const jaw = bindOne(keyBones.jaw);
  const tongue = bindOne(keyBones.tongue);
  const tongueChain = bindList(keyBones.tongueChain);
  if (tongueChain.length === 0 && tongue) {
    tongueChain.push(tongue);
  }

  const eyelidsRaw = keyBones.eyelids || null;
  const eyelids = eyelidsRaw
    ? {
        upperL: bindOne(eyelidsRaw.upperL),
        lowerL: bindOne(eyelidsRaw.lowerL),
        upperR: bindOne(eyelidsRaw.upperR),
        lowerR: bindOne(eyelidsRaw.lowerR),
      }
    : null;

  const upperLipsRaw = Array.isArray(keyBones.upperLips) ? keyBones.upperLips : [];
  const upperLips = [];
  for (let i = 0; i < upperLipsRaw.length; i++) {
    const lipName = upperLipsRaw[i];
    const entry = bindOne(lipName);
    if (entry) {
      const sideSign = String(lipName).includes('.R') || String(lipName).includes('_R') ? -1 : 1;
      upperLips.push({ entry, sideSign });
    }
  }

  const leftWing = bindList(keyBones.leftWing);
  const rightWing = bindList(keyBones.rightWing);
  const leftWingFingers = bindFingerGroups(keyBones.leftWingFingers);
  const rightWingFingers = bindFingerGroups(keyBones.rightWingFingers);
  const leftWingTip = bindOne(keyBones.leftWingTip);
  const rightWingTip = bindOne(keyBones.rightWingTip);
  const tail = bindList(keyBones.tail);

  const legsRaw = keyBones.legs || {};
  const legs = {
    frontLeft: bindList(legsRaw.frontLeft),
    frontRight: bindList(legsRaw.frontRight),
    hindLeft: bindList(legsRaw.hindLeft),
    hindRight: bindList(legsRaw.hindRight),
  };

  const footTipsRaw = keyBones.footTips || {};
  const footTips = {
    frontLeft: bindOne(footTipsRaw.frontLeft) || legs.frontLeft[legs.frontLeft.length - 1] || null,
    frontRight: bindOne(footTipsRaw.frontRight) || legs.frontRight[legs.frontRight.length - 1] || null,
    hindLeft: bindOne(footTipsRaw.hindLeft) || legs.hindLeft[legs.hindLeft.length - 1] || null,
    hindRight: bindOne(footTipsRaw.hindRight) || legs.hindRight[legs.hindRight.length - 1] || null,
  };

  const pawToesRaw = keyBones.pawToes || {};
  const pawToes = {
    frontLeft: bindFingerGroups(pawToesRaw.frontLeft),
    frontRight: bindFingerGroups(pawToesRaw.frontRight),
    hindLeft: bindFingerGroups(pawToesRaw.hindLeft),
    hindRight: bindFingerGroups(pawToesRaw.hindRight),
  };

  // Compute exact mouth emission point in head bone's local coordinates (accounts for 0.00108 / 0.0758 bone scales!)
  // and jaw tip local offset so mouth center opens naturally downward as jaw opens.
  let mouthHeadLocal = null;
  let mouthJawLocal = null;
  const isCel = variant === 'celestial';
  const jawCal = JAW_CALIBRATION[variant];

  if (head && head.bone && head.bone.matrixWorld) {
    const invRootMat = modelRoot.matrixWorld.clone().invert();
    const headInModel = head.bone.matrixWorld.clone().premultiply(invRootMat);
    const headPosModel = new THREE.Vector3().setFromMatrixPosition(headInModel);
    const mouthPosModel = headPosModel.clone().add(new THREE.Vector3(0, jawCal.lipY, jawCal.lipZ));
    const invHeadInModel = headInModel.clone().invert();
    mouthHeadLocal = mouthPosModel.clone().applyMatrix4(invHeadInModel);

    if (jaw && jaw.bone && jaw.bone.matrixWorld) {
      const jawInModel = jaw.bone.matrixWorld.clone().premultiply(invRootMat);
      const invJawInModel = jawInModel.clone().invert();
      // Match upper/lower lip anchors in the closed pose, not the bind pose.
      mouthJawLocal = mouthPosModel.clone().applyMatrix4(invJawInModel)
        .applyAxisAngle(jaw.axisX, -jawCal.closedRx);
    }
  }

  // Compute bind-pose chest center in modelRoot local units for PointLight placement
  let chestBindPos = new THREE.Vector3(0, isCel ? 0.84 : 0.27, isCel ? 0.28 : 0.24);
  if (chest && chest.bone && chest.bone.matrixWorld) {
    const invRootMat = modelRoot.matrixWorld.clone().invert();
    const chestInModel = chest.bone.matrixWorld.clone().premultiply(invRootMat);
    chestBindPos.setFromMatrixPosition(chestInModel);
  }

  return {
    root,
    pelvis,
    spine,
    chest,
    neck,
    head,
    jaw,
    tongue: tongue || tongueChain[0] || null,
    tongueChain,
    eyelids,
    upperLips,
    leftWing,
    rightWing,
    leftWingFingers,
    rightWingFingers,
    leftWingTip,
    rightWingTip,
    tail,
    legs,
    footTips,
    pawToes,
    mouthHeadLocal,
    mouthJawLocal,
    chestBindPos,
    count: boundEntries.size,
    total: requestedNames.size,
  };
}

/* ===== WORLD-SPACE WINGTIP RIBBON TRAIL ===== */
function createWingtipRibbon(THREE, scene, variant) {
  const isCel = variant === 'celestial';
  const vertCount = TRAIL_POINTS * 2;
  const positions = new Float32Array(vertCount * 3);
  const colors = new Float32Array(vertCount * 3);
  const indices = new Uint16Array(TRAIL_SEGMENTS * 6);

  for (let i = 0; i < TRAIL_SEGMENTS; i++) {
    const a = i * 2;
    const b = a + 1;
    const c = a + 2;
    const d = a + 3;
    const k = i * 6;
    indices[k] = a;
    indices[k + 1] = b;
    indices[k + 2] = c;
    indices[k + 3] = b;
    indices[k + 4] = d;
    indices[k + 5] = c;
  }

  const colHead = new THREE.Color(isCel ? 0x68d8f0 : 0xffb448);
  const colTail = new THREE.Color(isCel ? 0x2688ff : 0xff3b08);
  const tmpCol = new THREE.Color();

  for (let i = 0; i < TRAIL_POINTS; i++) {
    const frac = i / TRAIL_SEGMENTS; // 0 = wingtip, 1 = tail
    const fade = (1 - frac) * (1 - frac);
    tmpCol.copy(colHead).lerp(colTail, frac);
    const r = tmpCol.r * fade;
    const g = tmpCol.g * fade;
    const b = tmpCol.b * fade;
    const v0 = i * 6;
    colors[v0] = r;
    colors[v0 + 1] = g;
    colors[v0 + 2] = b;
    colors[v0 + 3] = r;
    colors[v0 + 4] = g;
    colors[v0 + 5] = b;
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  geo.setIndex(new THREE.BufferAttribute(indices, 1));

  const mat = new THREE.MeshBasicMaterial({
    vertexColors: true,
    transparent: true,
    opacity: isCel ? 0.28 : 0.32,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
  });

  const mesh = new THREE.Mesh(geo, mat);
  mesh.frustumCulled = false;
  mesh.castShadow = false;
  mesh.receiveShadow = false;
  mesh.renderOrder = 5;
  mesh.name = isCel ? 'velkhana_wing_trail' : 'red_dragon_wing_trail';
  if (scene) scene.add(mesh);

  const spinePts = [];
  for (let i = 0; i < TRAIL_POINTS; i++) spinePts.push(new THREE.Vector3());

  const _tang = new THREE.Vector3();
  const _side = new THREE.Vector3();
  const _headSide = new THREE.Vector3(1, 0, 0);
  const _up = new THREE.Vector3(0, 1, 0);
  const _altUp = new THREE.Vector3(1, 0, 0);
  let initialized = false;

  function resetTo(pos) {
    _headSide.set(1, 0, 0);
    for (let i = 0; i < TRAIL_POINTS; i++) spinePts[i].copy(pos);
    for (let i = 0; i < vertCount; i++) {
      const k = i * 3;
      positions[k] = pos.x;
      positions[k + 1] = pos.y;
      positions[k + 2] = pos.z;
    }
    geo.attributes.position.needsUpdate = true;
    initialized = true;
  }

  function sample(tipPos, widthBase, intensity, dt) {
    if (!initialized || spinePts[0].distanceToSquared(tipPos) > 18 * 18) {
      resetTo(tipPos);
      return;
    }

    // Advect by fractional samples, including frames longer than one sample.
    const shift = dt * 34;
    if (shift <= Number.EPSILON * TRAIL_POINTS) return;
    for (let i = TRAIL_POINTS - 1; i >= 1; i--) {
      const from = i - shift;
      if (from <= 0) {
        spinePts[i].lerpVectors(spinePts[0], tipPos, -from / shift);
      } else {
        const j = Math.floor(from);
        spinePts[i].lerpVectors(spinePts[j], spinePts[j + 1], from - j);
      }
    }
    spinePts[0].copy(tipPos);

    const effWidth = Math.max(0.0, widthBase * clamp(intensity, 0, 1.5));
    _side.copy(_headSide);
    for (let i = 0; i < TRAIL_POINTS; i++) {
      const p = spinePts[i];
      if (i === 0) {
        _tang.subVectors(spinePts[0], spinePts[1]);
      } else if (i === TRAIL_POINTS - 1) {
        _tang.subVectors(spinePts[i - 1], spinePts[i]);
      } else {
        _tang.subVectors(spinePts[i - 1], spinePts[i + 1]);
      }
      const tLen = _tang.length();
      if (tLen > 1e-4) {
        _tang.multiplyScalar(1 / tLen);
      } else {
        _tang.set(0, 0, 1);
      }

      // Transport the previous width direction along the ribbon. Switching
      // reference axes mid-stroke used to flip the strip on steep climbs.
      _side.addScaledVector(_tang, -_side.dot(_tang));
      if (_side.lengthSq() < 1e-6) {
        _side.crossVectors(_tang, Math.abs(_tang.y) > 0.92 ? _altUp : _up);
      }
      _side.normalize();
      if (i === 0) _headSide.copy(_side);

      const frac = i / TRAIL_SEGMENTS;
      // Taper cleanly from wide luminous ribbon at wingtip down to sharp filament at tail
      const halfW = effWidth * (1 - frac * 0.92) * Math.min(1, tLen * 14 + 0.15);
      const k = i * 6;
      positions[k] = p.x + _side.x * halfW;
      positions[k + 1] = p.y + _side.y * halfW;
      positions[k + 2] = p.z + _side.z * halfW;
      positions[k + 3] = p.x - _side.x * halfW;
      positions[k + 4] = p.y - _side.y * halfW;
      positions[k + 5] = p.z - _side.z * halfW;
    }

    mat.opacity = (isCel ? 0.28 : 0.32) * clamp(intensity, 0, 1.15);
    geo.attributes.position.needsUpdate = true;
  }

  function dispose() {
    if (mesh.parent) mesh.parent.remove(mesh);
    geo.dispose();
    mat.dispose();
  }

  return { mesh, sample, resetTo, dispose };
}

/* ===== 56 WORLD-SPACE ELEMENTAL AURA SPARKLES ===== */
function createElementalAura(THREE, scene, variant, particleTex) {
  const isCel = variant === 'celestial';
  const count = AURA_PARTICLE_COUNT;
  const positions = new Float32Array(count * 3);
  const colors = new Float32Array(count * 3);

  const pal = isCel
    ? [new THREE.Color(0xe6feff), new THREE.Color(0x8ef4ff), new THREE.Color(0x3cb6ff)]
    : [new THREE.Color(0xfff29a), new THREE.Color(0xff9224), new THREE.Color(0xff3e0c)];

  const particles = [];
  for (let i = 0; i < count; i++) {
    const baseCol = pal[i % pal.length];
    particles.push({
      x: 0,
      y: 0,
      z: 0,
      vx: 0,
      vy: 0,
      vz: 0,
      age: (i / count) * 1.8,
      life: 0.9 + (i % 7) * 0.18,
      source: i % 4, // 0: left wingtip, 1: right wingtip, 2: chest orbit, 3: wing wake
      baseR: baseCol.r,
      baseG: baseCol.g,
      baseB: baseCol.b,
    });
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));

  const mat = new THREE.PointsMaterial({
    size: isCel ? 0.56 : 0.62,
    map: particleTex,
    vertexColors: true,
    transparent: true,
    opacity: 0.48,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    sizeAttenuation: true,
  });

  const points = new THREE.Points(geo, mat);
  points.frustumCulled = false;
  points.castShadow = false;
  points.receiveShadow = false;
  points.renderOrder = 6;
  points.name = isCel ? 'velkhana_frost_aura' : 'red_dragon_ember_aura';
  if (scene) scene.add(points);

  let initialized = false;
  const lastCenter = new THREE.Vector3();

  // Fast deterministic-feeling jitter without allocations
  let rng = isCel ? 133791 : 842107;
  function nextRand() {
    rng = (Math.imul(rng, 1664525) + 1013904223) >>> 0;
    return rng / 4294967296;
  }

  function spawnOne(p, center, leftTip, rightTip, mouthPos, boost) {
    p.age = 0;
    p.life = 0.75 + nextRand() * 1.15;
    const spread = 1.4 + boost * 1.6;

    if (p.source === 0) {
      p.x = leftTip.x + (nextRand() - 0.5) * spread;
      p.y = leftTip.y + (nextRand() - 0.5) * spread;
      p.z = leftTip.z + (nextRand() - 0.5) * spread;
    } else if (p.source === 1) {
      p.x = rightTip.x + (nextRand() - 0.5) * spread;
      p.y = rightTip.y + (nextRand() - 0.5) * spread;
      p.z = rightTip.z + (nextRand() - 0.5) * spread;
    } else if (p.source === 2 && boost > 0.25) {
      // Swirling around glowing jaws/chest during windup, breath, or dying
      p.x = mouthPos.x + (nextRand() - 0.5) * 3.8;
      p.y = mouthPos.y + (nextRand() - 0.5) * 3.0;
      p.z = mouthPos.z + (nextRand() - 0.5) * 3.8;
    } else {
      // Orbiting the colossal dragon body
      const ang = nextRand() * Math.PI * 2;
      const rad = 2.8 + nextRand() * 6.8;
      p.x = center.x + Math.cos(ang) * rad;
      p.y = center.y + (nextRand() - 0.45) * 5.2;
      p.z = center.z + Math.sin(ang) * rad;
    }

    if (isCel) {
      // Velkhana frost crystals drift gracefully outward & shimmer gently down (or rise skyward when purifying)
      p.vx = (nextRand() - 0.5) * (2.6 + boost * 2.2);
      p.vy = -0.8 + nextRand() * 1.9 + boost * 1.6;
      p.vz = (nextRand() - 0.5) * (2.6 + boost * 2.2);
    } else {
      // Hỏa Long scorching embers billow upward aggressively
      p.vx = (nextRand() - 0.5) * (3.0 + boost * 2.8);
      p.vy = 1.6 + nextRand() * (3.2 + boost * 3.4);
      p.vz = (nextRand() - 0.5) * (3.0 + boost * 2.8);
    }
  }

  function update(center, leftTip, rightTip, mouthPos, boost, dt, t) {
    if (!initialized || lastCenter.distanceToSquared(center) > 22 * 22) {
      for (let i = 0; i < count; i++) {
        spawnOne(particles[i], center, leftTip, rightTip, mouthPos, boost);
        particles[i].age = nextRand() * particles[i].life;
      }
      initialized = true;
    }
    lastCenter.copy(center);

    const drag = Math.exp(-1.15 * dt);
    const bright = 0.45 + boost * 0.42;

    for (let i = 0; i < count; i++) {
      const p = particles[i];
      p.age += dt;
      if (p.age >= p.life) {
        spawnOne(p, center, leftTip, rightTip, mouthPos, boost);
      }

      // Gentle elemental turbulence
      const swirl = Math.sin(t * 2.6 + i * 0.73) * 0.65;
      p.vx = (p.vx + swirl * dt) * drag;
      p.vz = (p.vz + Math.cos(t * 2.3 + i * 0.91) * 0.65 * dt) * drag;
      p.vy += (isCel ? (boost > 0.6 ? 1.4 : -0.45) : 1.35) * dt;

      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.z += p.vz * dt;

      const u = clamp(p.age / p.life, 0, 1);
      // Smooth fade-in then graceful fade-out
      const env = Math.sin(u * Math.PI);
      const twinkle = 0.78 + 0.22 * Math.sin(t * 9.5 + i * 2.1);
      const k = env * twinkle * bright;

      const idx = i * 3;
      positions[idx] = p.x;
      positions[idx + 1] = p.y;
      positions[idx + 2] = p.z;

      colors[idx] = p.baseR * k;
      colors[idx + 1] = p.baseG * k;
      colors[idx + 2] = p.baseB * k;
    }

    mat.size = (isCel ? 0.56 : 0.62) * (1.0 + boost * 0.35);
    geo.attributes.position.needsUpdate = true;
    geo.attributes.color.needsUpdate = true;
  }

  function dispose() {
    if (points.parent) points.parent.remove(points);
    geo.dispose();
    mat.dispose();
  }

  return { points, update, dispose };
}

/* ===== DISPOSE SCENE GRAPH GEOMETRIES, MATERIALS, TEXTURES ===== */
function disposeObjectGraph(root) {
  if (!root) return;
  const disposedGeos = new Set();
  const disposedMats = new Set();
  const disposedTexs = new Set();

  root.traverse((obj) => {
    if (obj.geometry && !disposedGeos.has(obj.geometry)) {
      disposedGeos.add(obj.geometry);
      if (typeof obj.geometry.dispose === 'function') obj.geometry.dispose();
    }
    if (obj.material) {
      const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
      for (let i = 0; i < mats.length; i++) {
        const mat = mats[i];
        if (!mat || disposedMats.has(mat)) continue;
        disposedMats.add(mat);
        for (let s = 0; s < TEXTURE_SLOTS.length; s++) {
          const tex = mat[TEXTURE_SLOTS[s]];
          if (tex && tex.isTexture && !disposedTexs.has(tex)) {
            disposedTexs.add(tex);
            if (typeof tex.dispose === 'function') tex.dispose();
          }
        }
        if (typeof mat.dispose === 'function') mat.dispose();
      }
    }
  });
}

// Skewed C2 swing lift curve (peaks early around s = 0.40 after toe-off,
// glides smoothly down into pre-touchdown reach).
function swingLiftCurve(s) {
  if (s <= 0 || s >= 1) return 0;
  const r = 1 - s;
  return (s * s * r * r * r) / 0.03456;
}

// Measure links in the sagittal plane before parenting the rig. Keep the
// long metatarsal of Celestial separate: it must pivot at the hock.
function bindWalkingLeg(key, chain, toes, front, side, isCel, cfg, standPose) {
  const base = (front ? standPose.frontRx : standPose.hindRx).slice();
  const align = (standPose.pawAlign && standPose.pawAlign[key]) || null;
  if (isCel && !front && side > 0) {
    base[0] += 0.05;
    base[2] += 0.14;
    base[3] -= 0.19;
  }
  if (align && align.drx) base[4] += align.drx;
  const standWristWorld =
    standPose.pelvisRx +
    (front ? standPose.spineRxTotal + standPose.chestRx : 0) +
    base[0] + base[1] + base[2] + base[3];
  const leg = {
    key, chain, toes: toes || [], align, front, side, base, standWristWorld,
    rx: base.slice(), air: base.slice(), prevU: null,
    scapRoll: 0, swingOutRoll: 0,
    proxCurl: 0, distCurl: 0, toeSpread: 1,
    airProxCurl: 0, airDistCurl: 0, airToeSpread: 1,
  };
  const hip = isCel && !front ? 0 : 1;
  const paw = isCel ? 3 : 4;
  if (chain.length <= paw) return leg;

  let angle = standPose.pelvisRx + (front ? standPose.spineRxTotal + standPose.chestRx : 0);
  let upperY = 0, upperZ = 0, lowerY = 0, lowerZ = 0, hockY = 0, hockZ = 0;
  for (let i = 0; i < paw; i++) {
    angle += base[i];
    if (i < hip) continue;
    const a = chain[i].bone.matrixWorld.elements;
    const b = chain[i + 1].bone.matrixWorld.elements;
    const dy = (b[13] - a[13]) * cfg.modelScale;
    const dz = (b[14] - a[14]) * cfg.modelScale;
    const y = dy * Math.cos(angle) - dz * Math.sin(angle);
    const z = dy * Math.sin(angle) + dz * Math.cos(angle);
    if (i === hip) {
      upperY = y;
      upperZ = z;
    } else if (isCel && !front && i === 2) {
      hockY = y;
      hockZ = z;
    } else {
      lowerY += y;
      lowerZ += z;
    }
  }
  const a = Math.hypot(upperY, upperZ);
  const b = Math.hypot(lowerY, lowerZ);
  if (a > 0.01 && b > 0.01) {
    const downExtra = (front ? standPose.frontDrop || 0 : standPose.hipRise || 0) + (align ? align.sideDown || 0 : 0);
    const fwdExtra = (front ? standPose.frontForwardOffset || 0 : standPose.hindForwardOffset || 0) + (align ? align.sideZ || 0 : 0);
    leg.ik = {
      hip, paw, a, b, c: Math.hypot(hockY, hockZ),
      down: -upperY - lowerY - hockY + downExtra,
      forward: upperZ + lowerZ + hockZ + fwdExtra,
      upper: Math.atan2(upperZ, -upperY), lower: Math.atan2(lowerZ, -lowerY),
      distal: Math.atan2(hockZ, -hockY),
    };
  }
  return leg;
}

/* ===== BUILD PER-DRAGON CONTROLLER ===== */
function buildDragonController(THREE, scene, variant, modelRoot, meta, parentScale, maxAniso, particleTex, envMap) {
  const cfg = DRAGON_GLB_CONFIGS[variant];
  const isCel = variant === 'celestial';
  const safeParentScale = Number.isFinite(parentScale) && parentScale > 0.05 ? parentScale : 1.0;

  // Shared per-instance shader uniforms (updated every frame in update())
  const sharedUniforms = {
    uRimBoost: { value: 0.0 },
    uHitFlash: { value: 0.0 },
    uNight: { value: 0.0 },
    uDissolve: { value: 0.0 },
  };

  // Calibrate PBR materials & inject sun-gated quartic Fresnel/ambient/hit/dissolve shader hooks
  const { meshes, matRefs } = calibrateDragonVisuals(THREE, modelRoot, variant, maxAniso, sharedUniforms, envMap);

  // Bind every key bone in clean upright bind pose BEFORE scaling or parenting to rotated d.root
  // Merge FALLBACK_MANIFEST facial/tongue/footTip entries so fetched manifest.json never drops new rigs.
  const fallbackKeyBones = FALLBACK_MANIFEST.dragons[cfg.key].keyBones;
  const metaKeyBones = (meta && meta.keyBones) || {};
  const keyBones = {
    ...fallbackKeyBones,
    ...metaKeyBones,
    tongueChain: metaKeyBones.tongueChain || fallbackKeyBones.tongueChain,
    eyelids: metaKeyBones.eyelids || fallbackKeyBones.eyelids,
    upperLips: metaKeyBones.upperLips || fallbackKeyBones.upperLips,
    legs: metaKeyBones.legs || fallbackKeyBones.legs,
    footTips: metaKeyBones.footTips || fallbackKeyBones.footTips,
    pawToes: metaKeyBones.pawToes || fallbackKeyBones.pawToes,
  };
  const bones = buildBoneBinding(THREE, modelRoot, keyBones, variant);

  const standPose = GROUND_STAND_POSES[variant];
  const walkingLegs = LEG_KEYS.map(k => bindWalkingLeg(
    k, bones.legs[k], bones.pawToes && bones.pawToes[k], k.startsWith('front'), k.endsWith('Left') ? 1 : -1, isCel, cfg, standPose
  ));
  const jawCal = JAW_CALIBRATION[variant];
  const wingFold = WING_GROUND_FOLD[variant];

  // Build wrapper hierarchy:
  // group (attached to d.root) -> modelWrapper (scaled & vertically offset) -> modelRoot (GLB scene)
  const group = new THREE.Group();
  group.name = `glb_dragon_${variant}`;

  const modelWrapper = new THREE.Group();
  modelWrapper.name = `glb_dragon_${variant}_wrapper`;
  const effectiveScale = cfg.modelScale / safeParentScale;
  modelWrapper.scale.setScalar(effectiveScale);
  modelWrapper.position.set(0, cfg.bodyOffsetY / safeParentScale, 0);
  modelWrapper.add(modelRoot);
  group.add(modelWrapper);

  // Dynamic elemental PointLight near chest/throat casting icy cyan / volcanic orange light on world & Kaito
  const pointLight = new THREE.PointLight(isCel ? 0x6cecff : 0xff721c, 0.35, 28, 2.0);
  pointLight.name = `glb_dragon_${variant}_light`;
  const baseLightPos = new THREE.Vector3(
    bones.chestBindPos.x * effectiveScale,
    (bones.chestBindPos.y * cfg.modelScale + cfg.bodyOffsetY) / safeParentScale,
    (bones.chestBindPos.z + (isCel ? 0.35 : 0.25)) * effectiveScale
  );
  pointLight.position.copy(baseLightPos);
  group.add(pointLight);

  // World-space wingtip ribbon trails & 56 elemental aura particles
  const leftTrail = createWingtipRibbon(THREE, scene, variant);
  const rightTrail = createWingtipRibbon(THREE, scene, variant);
  const aura = createElementalAura(THREE, scene, variant, particleTex);

  // Pre-allocated scratch math objects (ZERO per-frame allocations)
  const _qTmp = new THREE.Quaternion();
  const _qWorld = new THREE.Quaternion();
  const _vLeftTip = new THREE.Vector3();
  const _vRightTip = new THREE.Vector3();
  const _vMouth = new THREE.Vector3();
  const _vJawMouth = new THREE.Vector3();
  const _vDir = new THREE.Vector3();
  const _vCenter = new THREE.Vector3();
  const _vLocalLight = new THREE.Vector3();
  const _vFootFL = new THREE.Vector3();
  const _vFootFR = new THREE.Vector3();
  const _vFootHL = new THREE.Vector3();
  const _vFootHR = new THREE.Vector3();
  const _footOutCache = {
    frontLeft: _vFootFL,
    frontRight: _vFootFR,
    hindLeft: _vFootHL,
    hindRight: _vFootHR,
  };
  const _wingSideParams = {
    shLift: 0,
    shSweep: 0,
    shTwist: 0,
    elLift: 0,
    elSweep: 0,
    elTwist: 0,
    wrLift: 0,
    wrSweep: 0,
    wrTwist: 0,
    fingerWave: 0,
    activeBillow: 1,
    foldSweep: 0,
  };
  const _atkRx = [0, 0, 0, 0, 0];

  // Persistent smoothly damped internal pose state (guarantees zero pops across mode transitions!)
  let visible = true;
  let disposed = false;
  let curOffsetY = cfg.bodyOffsetY;
  let wGround = 0;
  let wingFoldWeight = 0;
  let lowFlight = 0;
  let pulsePhase = 0;
  let needsPose = true;
  const blendBite = poseBlend(20);
  const blendSwipe = poseBlend(16);
  const blendSweep = poseBlend(14);
  const blendTakeoff = poseBlend(11);
  const blendFlare = poseBlend(11);
  const blendSwoop = poseBlend(8);
  const blendHover = poseBlend(8);
  const blendWindup = poseBlend(14);
  const blendBreath = poseBlend(16);
  let wGlide = 0;
  let wDead = 0;
  let smoothWalkBlend = 0;
  let smoothRoar = 0;
  let smoothSnarl = 0;
  let smoothSlopePitch = 0;
  let smoothSlopeRoll = 0;
  let smoothAimYaw = 0;
  let smoothAimPitch = 0;
  let smoothTurnRate = 0;
  let turnTap1 = 0;
  let turnTap2 = 0;
  let activeSwipeSide = 1;
  let activeSweepSide = 1;
  let smoothJaw = 0.08;
  let jawAtBiteStart = smoothJaw;
  let tonguePhase = 0;
  let internalFlapPh = 0;
  let internalTailPh = 0;
  let internalNeckPh = 0;
  let internalWalkPh = 0;
  let previousWalkPhase = null;
  let walkRate = 0;
  let lastMode = 'soar';
  let lastWingTipDeltaY = 0;
  let lastGroundFeetDeltaY = 0;
  let lastMouthOpenDeg = 0;
  let trailWasHidden = false;

  // Natural living eyelid blink state (3.8-5.8s interval, ~0.14s smooth close/open)
  let blinkClock = 0;
  let eyeRng = isCel ? 24681 : 97531;
  function nextEyeRand() {
    eyeRng = (Math.imul(eyeRng, 1664525) + 1013904223) >>> 0;
    return eyeRng / 4294967296;
  }
  let nextBlinkAt = 2.6 + nextEyeRand() * 2.2;
  let blinkStartAt = -10;

  // Synchronized quadruped footplant detector state
  const pendingFootsteps = [];
  const triggeredFeetThisFrame = [];

  // Bind-pose wing dihedral compensation (Velkhana bind wings angle slightly down; Red Dragon is flat horizontal)
  const wingBaseBias = isCel ? 0.16 : 0.08;

  // Apply intrinsic YXZ world-axis rotation delta relative to bone's upright bind pose:
  // RotY(ry) * RotX(rx) * RotZ(rz)
  function applyBoneRot(entry, rx, ry, rz) {
    if (!entry) return;
    const q = entry.bone.quaternion;
    q.copy(entry.baseQuat);
    if (ry) {
      _qTmp.setFromAxisAngle(entry.axisY, ry);
      q.multiply(_qTmp);
    }
    if (rx) {
      _qTmp.setFromAxisAngle(entry.axisX, rx);
      q.multiply(_qTmp);
    }
    if (rz) {
      _qTmp.setFromAxisAngle(entry.axisZ, rz);
      q.multiply(_qTmp);
    }
  }

  function updateAncestorChain(bone) {
    if (!bone) return;
    if (typeof bone.updateWorldMatrix === 'function') {
      bone.updateWorldMatrix(true, false);
    } else if (group.parent) {
      group.parent.updateMatrixWorld(true);
    } else {
      group.updateMatrixWorld(true);
    }
  }

  function getMouthWorldPos(out) {
    const target = out || new THREE.Vector3();
    if (bones.head && bones.mouthHeadLocal) {
      updateAncestorChain(bones.head.bone);
      target.copy(bones.mouthHeadLocal).applyMatrix4(bones.head.bone.matrixWorld);
      if (bones.jaw && bones.mouthJawLocal) {
        updateAncestorChain(bones.jaw.bone);
        _vJawMouth.copy(bones.mouthJawLocal).applyMatrix4(bones.jaw.bone.matrixWorld);
        target.lerp(_vJawMouth, 0.34);
      }
      return target;
    }
    updateAncestorChain(group);
    return target.set(0, 0, cfg.targetLength * 0.35 / safeParentScale).applyMatrix4(group.matrixWorld);
  }

  function getMouthWorldDir(out) {
    const target = out || new THREE.Vector3();
    if (bones.head) {
      updateAncestorChain(bones.head.bone);
      bones.head.bone.getWorldQuaternion(_qWorld);
      target.copy(bones.head.axisZ).applyQuaternion(_qWorld).normalize();
      return target;
    }
    updateAncestorChain(group);
    group.getWorldQuaternion(_qWorld);
    return target.set(0, 0, 1).applyQuaternion(_qWorld).normalize();
  }

  function getWingTipWorldPositions(leftOut, rightOut) {
    const lTarget = leftOut || new THREE.Vector3();
    const rTarget = rightOut || new THREE.Vector3();
    if (bones.leftWingTip) {
      updateAncestorChain(bones.leftWingTip.bone);
      lTarget.setFromMatrixPosition(bones.leftWingTip.bone.matrixWorld);
    } else {
      updateAncestorChain(group);
      lTarget.set(cfg.targetWingspan * 0.5 / safeParentScale, 0, 0).applyMatrix4(group.matrixWorld);
    }
    if (bones.rightWingTip) {
      updateAncestorChain(bones.rightWingTip.bone);
      rTarget.setFromMatrixPosition(bones.rightWingTip.bone.matrixWorld);
    } else {
      updateAncestorChain(group);
      rTarget.set(-cfg.targetWingspan * 0.5 / safeParentScale, 0, 0).applyMatrix4(group.matrixWorld);
    }
    return { left: lTarget, right: rTarget };
  }

  function getFootWorldPositions(out) {
    const res = out || {
      frontLeft: new THREE.Vector3(),
      frontRight: new THREE.Vector3(),
      hindLeft: new THREE.Vector3(),
      hindRight: new THREE.Vector3(),
    };
    const keys = ['frontLeft', 'frontRight', 'hindLeft', 'hindRight'];
    const halfTrack = (cfg.trackX * 0.5) / safeParentScale;
    const halfBase = (cfg.wheelbaseZ * 0.5) / safeParentScale;
    for (let i = 0; i < keys.length; i++) {
      const k = keys[i];
      if (!res[k]) res[k] = new THREE.Vector3();
      const tip = bones.footTips && bones.footTips[k];
      if (tip && tip.bone) {
        updateAncestorChain(tip.bone);
        res[k].setFromMatrixPosition(tip.bone.matrixWorld);
      } else {
        updateAncestorChain(group);
        const sx = k.includes('Left') ? halfTrack : -halfTrack;
        const sz = k.includes('front') ? halfBase : -halfBase;
        res[k].set(sx, 0, sz).applyMatrix4(group.matrixWorld);
      }
    }
    return res;
  }

  function consumeFootsteps() {
    if (pendingFootsteps.length === 0) return [];
    return pendingFootsteps.splice(0, pendingFootsteps.length);
  }

  function animateWingSide(wingBones, fingerGroups, sideSign, params) {
    // wingBones: Velkhana has 4 (scapula, humerus/shoulder, elbow, wrist);
    //            Red Dragon has 3 (upperWing/shoulder, lowerWing/elbow, wingHand/wrist).
    const hasScapula = wingBones.length >= 4;
    const scapula = hasScapula ? wingBones[0] : null;
    const shoulder = hasScapula ? wingBones[1] : wingBones[0] || null;
    const elbow = hasScapula ? wingBones[2] : wingBones[1] || null;
    const wrist = hasScapula ? wingBones[3] : wingBones[2] || null;

    // Right-hand rule verified in upright dragon space (+X Left, +Y Up, +Z Forward):
    //   Lift UP (+Y):         sideSign * liftAngle   around axisZ
    //   Sweep BACK (-Z):      sideSign * sweepAngle  around axisY
    //   Leading-edge pitch:   twistAngle             around axisX (symmetric left/right!)
    if (scapula) {
      applyBoneRot(
        scapula,
        params.shTwist * 0.22,
        sideSign * params.shSweep * 0.24,
        sideSign * params.shLift * 0.22
      );
    }
    const shShare = hasScapula ? 0.78 : 1.0;
    if (shoulder) {
      applyBoneRot(
        shoulder,
        params.shTwist * shShare,
        sideSign * params.shSweep * (hasScapula ? 0.76 : 1.0),
        sideSign * params.shLift * shShare
      );
    }
    if (elbow) {
      applyBoneRot(
        elbow,
        params.elTwist,
        sideSign * params.elSweep,
        sideSign * params.elLift
      );
    }
    if (wrist) {
      applyBoneRot(
        wrist,
        params.wrTwist,
        sideSign * params.wrSweep,
        sideSign * params.wrLift
      );
    }

    // Progressive organic membrane camber flex along first 3 phalanges of each wing finger
    const activeBillow = params.activeBillow;
    const foldSweep = params.foldSweep;
    for (let ci = 0; ci < fingerGroups.length; ci++) {
      const chain = fingerGroups[ci];
      const isThumb = chain.length <= 2;
      const fingerWeight = isThumb ? 0.25 : 0.78 + ci * 0.14;
      const maxPhalanges = Math.min(3, chain.length);

      for (let pi = 0; pi < maxPhalanges; pi++) {
        const phFrac = 0.42 + pi * 0.30;
        const camberLift =
          (0.12 + ci * 0.025) * fingerWeight * phFrac * params.fingerWave * activeBillow;
        const camberPitch =
          (ci >= 2 ? 0.055 : 0.02) * fingerWeight * phFrac * params.fingerWave * activeBillow;
        const fingerSweep = isThumb ? 0 : foldSweep * (0.45 + pi * 0.25);

        applyBoneRot(
          chain[pi],
          camberPitch,
          sideSign * fingerSweep,
          sideSign * camberLift
        );
      }
    }
  }

  function solveWalkingLeg(leg, u, walk, forward, turn, extraDown = 0) {
    const { base, rx, ik, front, side } = leg;
    for (let i = 0; i < base.length; i++) rx[i] = base[i];
    leg.scapRoll = 0;
    leg.swingOutRoll = 0;
    leg.proxCurl = 0;
    leg.distCurl = 0;
    leg.toeSpread = 1;
    if (!ik) return 0;

    // Subtract the exact distance travelled during stance. A quintic return
    // preserves velocity AND acceleration through toe-off and touchdown.
    const s = clamp((u - cfg.stanceFraction) / (1 - cfg.stanceFraction), 0, 1);
    const reach = cfg.stanceFraction * 0.5 - u + s * s * s * (10 + s * (6 * s - 15));
    const { hip, paw, a, b, c, upper, lower, distal } = ik;
    const travel = cfg.strideM * reach * walk;
    const heave = clamp(curOffsetY - cfg.landedOffsetY, -0.55, 0.20);

    if (isCel) {
      const lift = swingLiftCurve(s) * walk;
      // 1. Touchdown weight-absorption wrist/ankle cushion (pad stays flat on y=0)
      const loadT = clamp(u / 0.28, 0, 1);
      const weightCushion = u < 0.28 ? Math.sin(loadT * Math.PI) ** 2 * walk : 0;
      const cushionAngle = (front ? 0.14 : 0.11) * weightCushion;
      const cushionDropM = (front ? 0.052 : 0.036) * weightCushion;

      // 2. Late-stance heel-lift / toe-off breakover with toe-tip Z pinning
      const breakUp = smoothstep(0.36, 0.52, u) * (1 - smoothstep(0.52, 0.66, u)) * walk;
      const breakAngle = (front ? 0.34 : 0.26) * breakUp;
      const breakLiftM = (front ? 0.15 : 0.11) * breakUp;
      const breakPinZ = (front ? 0.09 : 0.06) * breakUp;

      // 3. Relaxed feline mid-swing paw droop & toe curl, fully unfurling before touchdown
      const swingCurl = swingLiftCurve(clamp(s * 1.10, 0, 1)) * walk;
      const preLand = smoothstep(0.76, 0.90, s) * (1 - smoothstep(0.92, 1.0, s)) * walk;

      // 4. Active front scapula glide (compensated at humerus so wrist IK stays exact)
      const scapRx = front ? (-0.13 * reach * 2.0 + 0.04 * lift) * walk : 0;
      rx[0] += scapRx;
      leg.scapRoll = front ? side * 0.04 * lift : 0;

      const z = ik.forward + 0.02 * walk + breakPinZ + travel * (forward - side * turn * cfg.trackX / cfg.wheelbaseZ);
      const down = Math.max(
        0.30,
        ik.down + heave + extraDown + cushionDropM - breakLiftM - (front ? 0.68 : 0.72) * lift
      );

      const trail = c
        ? (0.24 * Math.sin(TWO_PI * (u - 0.10)) - 0.08 * weightCushion) * walk - 0.34 * lift
        : 0;
      const pairY = c ? a + c * Math.cos(trail) : a, pairZ = c ? c * Math.sin(trail) : 0;
      const span = c ? Math.hypot(pairY, pairZ) : a;

      let cosine = (down * down + z * z - span * span - b * b) / (2 * span * b);
      if (cosine > 0.94) cosine = 0.94 + 0.055 * (1 - Math.exp((0.94 - cosine) / 0.055));
      const bend = Math.sign(upper - lower) * Math.acos(clamp(cosine, -1, 1));
      const angle = Math.atan2(z, down) + Math.atan2(b * Math.sin(bend), span + b * Math.cos(bend));
      const thigh = c ? angle - Math.atan2(pairZ, pairY) : angle;
      const shin = angle - bend;
      rx[hip] += upper - thigh - (front ? scapRx : 0);
      rx[hip + 1] += thigh - shin - (upper - lower);
      if (c) rx[hip + 2] += shin - (thigh + trail) - (lower - distal);

      const levelCounter = c ? thigh + trail - distal : shin - lower;
      rx[paw] += levelCounter - cushionAngle + breakAngle + (front ? 0.26 : 0.20) * swingCurl - 0.03 * preLand;
      rx[4] += cushionAngle - breakAngle * 0.88 + (front ? 0.44 : 0.34) * swingCurl - 0.02 * preLand;
      leg.proxCurl = (front ? 0.14 : 0.12) * swingCurl - 0.015 * preLand;
      leg.distCurl = (front ? 0.38 : 0.32) * swingCurl - 0.02 * preLand + 0.05 * breakUp;
      leg.toeSpread = 1.0 + 0.28 * weightCushion - 0.45 * swingCurl + 0.15 * preLand;
      leg.swingOutRoll = side * (front ? 0.055 : 0.045) * lift;
      return clamp(travel * turn * (front ? 1 : -1) / ik.down, -0.22, 0.22);
    }

    const lift = (4 * s * (1 - s)) ** 3 * walk;
    // Shift weight forward slightly in a prowl, leaving elbow room at full reach.
    const bias = front ? 0.21 : 0.61;
    // In a turn the inner paw travels less; fore and hind paws step
    // sideways in opposite directions instead of marching on the spot.
    const z = ik.forward + bias * walk + travel * (forward - side * turn * cfg.trackX / cfg.wheelbaseZ);
    const down = Math.max(
      0.25,
      ik.down + heave + extraDown - (front ? 0.53 : 0.44) * lift
    );

    // Planar two-link IK. Keep the original elbow/knee bend direction and
    // soften the reach limit so the joint never snaps through a straight leg.
    let cosine = (down * down + z * z - a * a - b * b) / (2 * a * b);
    if (cosine > 0.94) cosine = 0.94 + 0.055 * (1 - Math.exp((0.94 - cosine) / 0.055));
    const bend = Math.sign(upper - lower) * Math.acos(clamp(cosine, -1, 1));
    const angle = Math.atan2(z, down) + Math.atan2(b * Math.sin(bend), a + b * Math.cos(bend));
    const thigh = angle;
    const shin = angle - bend;
    rx[hip] += upper - thigh;
    rx[hip + 1] += thigh - shin - (upper - lower);
    // Counter-rotate the paw to keep the sole level. Toes uncurl before landing.
    rx[paw] += (shin - lower) + (0.23 - 0.46 * s) * lift;
    return clamp(travel * turn * (front ? 1 : -1) / ik.down, -0.22, 0.22);
  }

  // Celestial has a long, reversed hock. Pose each link in torso space so
  // extending for flight, hover, swoop, windup, breath, landing, and takeoff
  // stays streamlined and fluid without zigzag crouching.
  function poseCelestialAirLeg(leg, tuck, glide, flare, swoop, launch, push, windup, breath, phase) {
    const { base, air, ik, front, side } = leg;
    const lag = phase - (front ? 0.3 : 1.25) + side * 0.18;
    const pumpScale = lerp(1.0, 0.30, glide * tuck);
    const drift = Math.sin(lag) * (front ? 0.13 : 0.15) * pumpScale;
    const flex = Math.sin(lag - 0.62) * (front ? 0.15 : 0.17) * pumpScale;
    const toeWave = Math.sin(lag - 1.15) * 0.14 * pumpScale;
    const kick = launch * push;
    const curl =
      0.22 +
      0.55 * tuck +
      0.12 * glide * tuck -
      0.36 * flare -
      0.28 * swoop +
      0.42 * kick +
      0.14 * windup +
      toeWave;
    const airWristComp = (front ? 0.38 : 0.40) - leg.standWristWorld;
    if (front) {
      const arm =
        -0.34 -
        0.68 * tuck -
        0.10 * glide * tuck +
        0.56 * flare +
        0.44 * swoop -
        0.44 * launch -
        0.24 * kick -
        0.38 * windup +
        0.18 * breath +
        drift;
      const forearm =
        0.24 -
        0.78 * tuck -
        0.14 * glide * tuck +
        0.54 * flare +
        0.44 * swoop -
        0.58 * launch -
        0.28 * kick -
        0.42 * windup +
        0.24 * breath +
        flex;
      air[0] = drift * 0.45;
      air[1] = base[1] + standPose.pelvisRx + standPose.spineRxTotal + ik.upper - arm - air[0];
      air[2] = base[2] + arm - forearm - (ik.upper - ik.lower);
      air[3] = base[3] + forearm - ik.lower + airWristComp + curl;
    } else {
      const thigh =
        0.14 -
        0.86 * tuck -
        0.12 * glide * tuck +
        0.24 * flare +
        0.08 * swoop -
        0.70 * launch -
        0.28 * kick +
        0.10 * windup +
        drift;
      const shin =
        -1.00 -
        0.48 * tuck -
        0.08 * glide * tuck +
        0.40 * flare +
        0.22 * swoop -
        0.48 * launch +
        0.10 * kick -
        0.06 * windup +
        flex;
      const metatarsal =
        0.06 -
        1.04 * tuck -
        0.16 * glide * tuck +
        0.24 * flare +
        0.08 * swoop -
        0.88 * launch -
        0.34 * kick +
        0.08 * windup +
        flex * 0.9;
      air[0] = base[0] + standPose.pelvisRx + ik.upper - thigh;
      air[1] = base[1] + thigh - shin - (ik.upper - ik.lower);
      air[2] = base[2] + shin - metatarsal - (ik.lower - ik.distal);
      air[3] = base[3] + metatarsal - ik.distal + airWristComp + curl;
    }
    air[4] = (front ? -0.16 : 0.02) + curl * 0.48 - (front ? 0.50 : 0.35) * flare;
    leg.airProxCurl = 0.10 * tuck - 0.08 * flare - 0.06 * swoop;
    leg.airDistCurl = 0.24 * tuck - 0.22 * flare - 0.16 * swoop;
    leg.airToeSpread = 1.0 - 0.45 * tuck + 0.55 * flare + 0.35 * swoop;
  }

  function poseCrimsonAirLeg(
    leg,
    flightTuck,
    hoverCoil,
    glideW,
    swoopW,
    landFlareW,
    takeoffW,
    takeoffPush,
    takeoffCrouch,
    windupW,
    flapPh
  ) {
    const { front: isFront, side, air } = leg;

    // 1. Aerial leg pose (extended soar/glide / rhythmic hover / grasping swoop / land_flare / takeoff)
    const lag = flapPh + (isFront ? 0.2 : 1.3) + side * 0.18;
    const pumpScale = lerp(1.0, 0.30, glideW * flightTuck);
    const flightDrift = Math.sin(lag) * 0.06 * flightTuck * pumpScale;
    const flightKnee = Math.sin(lag - 0.62) * 0.06 * flightTuck * pumpScale;
    const hoverSway = Math.sin(lag) * 0.16 * hoverCoil;
    const hoverKnee = Math.sin(lag - 0.62) * 0.16 * hoverCoil;
    const hoverToe = Math.sin(lag - 1.15) * 0.10 * hoverCoil;

    // Verified Wave 15 Crimson aerial pose targets
    const soar0 = (isFront ? 0.24 : 0.22) + (isFront ? 0.02 : 0.02) * glideW * flightTuck;
    const soar1 = (isFront ? 0.72 : 0.66) + (isFront ? 0.06 : 0.06) * glideW * flightTuck + flightDrift;
    const soar2 = (isFront ? -0.10 : -0.78) + flightKnee;
    const soar3 = (isFront ? 0.42 : 0.54) + 0.04 * glideW * flightTuck;
    const soar4 = 0.48 + 0.04 * glideW * flightTuck;

    const hover0 = (isFront ? -0.04 : 0.08) + hoverSway * 0.25;
    const hover1 = (isFront ? -0.12 : 0.24) + hoverSway * 0.75;
    const hover2 = (isFront ? 0.14 : -0.58) + hoverKnee;
    const hover3 = (isFront ? 0.08 : 0.38) + hoverToe * 0.6;
    const hover4 = 0.18 + hoverToe;

    let air0 = lerp(soar0, hover0, hoverCoil) + (isFront ? -0.04 : 0.02) * windupW;
    let air1 = lerp(soar1, hover1, hoverCoil) + (isFront ? -0.14 : 0.08) * windupW;
    let air2 = lerp(soar2, hover2, hoverCoil) + (isFront ? -0.12 : -0.06) * windupW;
    let air3 = lerp(soar3, hover3, hoverCoil) + (isFront ? -0.08 : 0.06) * windupW;
    let air4 = lerp(soar4, hover4, hoverCoil) + 0.08 * windupW;

    // High-speed swoop dive: talons reach forward to strike
    if (swoopW > 0.001) {
      const sw0 = isFront ? -0.08 : -0.04;
      const sw1 = isFront ? -0.28 : -0.14;
      const sw2 = isFront ? -0.02 : -0.52;
      const sw3 = isFront ? -0.12 : 0.34;
      const sw4 = -0.12;
      air0 = lerp(air0, sw0, swoopW);
      air1 = lerp(air1, sw1, swoopW);
      air2 = lerp(air2, sw2, swoopW);
      air3 = lerp(air3, sw3, swoopW);
      air4 = lerp(air4, sw4, swoopW);
    }

    // Landing brake-flare: talons reach wide forward ready to grip terrain
    if (landFlareW > 0.001) {
      const flare0 = isFront ? -0.12 : -0.08;
      const flare1 = isFront ? -0.38 : -0.28;
      const flare2 = isFront ? -0.06 : -0.56;
      const flare3 = isFront ? -0.18 : 0.38;
      const flare4 = -0.18;
      air0 = lerp(air0, flare0, landFlareW);
      air1 = lerp(air1, flare1, landFlareW);
      air2 = lerp(air2, flare2, landFlareW);
      air3 = lerp(air3, flare3, landFlareW);
      air4 = lerp(air4, flare4, landFlareW);
    }

    // Takeoff: early crouch -> hind leg launch push-off (+rx backward thrust)
    if (takeoffW > 0.001) {
      const baseArr = isFront ? standPose.frontRx : standPose.hindRx;
      const crouch0 = baseArr[0] + (isFront ? 0 : -0.10) * takeoffCrouch;
      const crouch1 = baseArr[1] + (isFront ? -0.14 : 0.22) * takeoffCrouch + (isFront ? 0.32 : 0.46) * takeoffPush;
      const crouch2 = baseArr[2] + (isFront ? -0.24 : -0.28) * takeoffCrouch + (isFront ? 0.18 : -0.32) * takeoffPush;
      const crouch3 = baseArr[3] + (isFront ? 0.18 : 0.24) * takeoffCrouch + (isFront ? 0.20 : 0.44) * takeoffPush;
      const crouch4 = baseArr[4] + 0.32 * takeoffPush;
      air0 = lerp(air0, crouch0, takeoffW);
      air1 = lerp(air1, crouch1, takeoffW);
      air2 = lerp(air2, crouch2, takeoffW);
      air3 = lerp(air3, crouch3, takeoffW);
      air4 = lerp(air4, crouch4, takeoffW);
    }

    air[0] = air0;
    air[1] = air1;
    air[2] = air2;
    air[3] = air3;
    air[4] = air4;
  }

  function update(state = {}, dt = 0.016, t = 0) {
    if (disposed) return;

    const safeDt = clamp(finite(dt, 0.016), 0, 0.1);
    const time = finite(t, 0);
    const mode = state.mode || 'soar';
    const reset = needsPose || state.resetPose;
    needsPose = false;
    if (reset) {
      trailWasHidden = true;
      previousWalkPhase = null;
      walkRate = 0;
      for (const leg of walkingLegs) leg.prevU = null;
    }
    if (lastMode === 'dead' && mode !== 'dead') {
      wDead = 0;
      sharedUniforms.uDissolve.value = 0;
    }
    if (mode === 'bite' && lastMode !== 'bite') jawAtBiteStart = smoothJaw;
    lastMode = mode;

    const isGroundMode =
      mode === 'land' ||
      mode === 'prowl' ||
      mode === 'roar' ||
      mode === 'bite' ||
      mode === 'claw_swipe' ||
      mode === 'tail_sweep';
    const stateT = Math.max(0, finite(state.stateT, 0));

    // Integrate internal fallback phases smoothly so partial state calls stay silky
    const fallbackFlapFreq =
      mode === 'takeoff'
        ? 5.4
        : mode === 'hover' || mode === 'windup' || mode === 'breath'
          ? 5.0
          : mode === 'land_flare'
            ? 3.8
            : isGroundMode
              ? 1.4
              : 3.2;
    internalFlapPh += safeDt * fallbackFlapFreq;
    internalTailPh += safeDt * (isGroundMode ? 2.4 : 4.2);
    internalNeckPh += safeDt * 2.1;

    const rawWalkBlend = Number.isFinite(state.walkBlend)
      ? clamp(state.walkBlend, 0, 1)
      : mode === 'prowl'
        ? 1.0
        : 0.0;
    if (mode === 'prowl' || rawWalkBlend > 0.01) {
      const fallbackWalkSpeed = finite(state.speed, isCel ? 4.2 : 4.1);
      internalWalkPh += safeDt * (fallbackWalkSpeed / cfg.strideM) * TWO_PI * rawWalkBlend;
    }

    const flapPh = finite(state.flapPh, internalFlapPh);
    const tailPh = finite(state.tailPh, internalTailPh);
    const neckPh = finite(state.neckPh, internalNeckPh);
    // Integrate a short velocity tail when AI stops advancing the stride
    // mid-swing. At constant speed this shifts timing, not foot velocity.
    const rawPhase = finite(state.walkPhase, internalWalkPh);
    const phaseStep = rawPhase - (previousWalkPhase ?? rawPhase);
    previousWalkPhase = rawPhase;
    if (Math.abs(phaseStep) > Math.PI) walkRate = 0;
    else if (safeDt > 0) walkRate = damp(walkRate, phaseStep / safeDt, 28, safeDt);
    const walkPhase = rawPhase - walkRate / 28;
    const flapAmp = clamp(finite(state.flapAmp, 1.0), 0.1, 1.6);

    // The two bind poses have very different pelvis heights. Blend them by
    // actual clearance, not the instant the AI changes modes. Wings can now
    // spread before liftoff and stay open while the legs reach for the floor.
    const landing = mode === 'land_flare';
    const launching = mode === 'takeoff';
    const landP = finite(state.landProgress, stateT / 1.15);
    const clearance = finite(state.clearance, landing ? 9 * (1 - smoothstep(0, 1, landP))
      : launching ? 10 * smoothstep(0.35, 1.5, stateT) : isGroundMode ? 0 : 18);
    // The extended hind legs need more clearance during the braking pitch.
    const nearFloor = 1 - smoothstep(0, isCel && landing ? 10.8 : 6.8, clearance);
    const tgtGround = isGroundMode ? 1 : landing || launching || mode === 'windup' ? nearFloor : 0;
    const tgtFold = isGroundMode ? 1 : landing ? smoothstep(0.64, 1, landP)
      : launching ? 1 - smoothstep(0, 0.36, stateT) : 0;
    const tgtBite = mode === 'bite' ? 1 : 0;
    const tgtSwipe = mode === 'claw_swipe' ? 1 : 0;
    const tgtSweep = mode === 'tail_sweep' ? 1 : 0;
    const tgtTakeoff = mode === 'takeoff' ? 1 : 0;
    const tgtLandFlare = mode === 'land_flare' ? 1 : 0;
    const tgtSwoop = mode === 'swoop' ? 1 : 0;
    const tgtHover = mode === 'hover' || mode === 'windup' || mode === 'breath' ? 1 : 0;
    const tgtWindup = mode === 'windup' ? clamp(finite(state.windupProgress, 0.5), 0, 1) : 0;
    const tgtBreath = mode === 'breath' ? clamp(finite(state.breathIntensity, 1.0), 0, 1) : 0;
    const tgtGlide = mode === 'soar' || mode === 'swoop' ? clamp(finite(state.glideWeight, 0), 0, 1) : 0;
    const tgtDead = mode === 'dead' ? clamp(finite(state.dyingProgress, 0.5), 0, 1) : 0;

    const lowTarget = 1 - smoothstep(3, isCel ? 16 : 18, clearance);
    wGround = reset ? tgtGround : damp(wGround, tgtGround, mode === 'dead' ? 5.2 : 18, safeDt);
    wingFoldWeight = reset ? tgtFold : damp(wingFoldWeight, tgtFold, landing || launching ? 14 : 7, safeDt);
    lowFlight = reset ? lowTarget : damp(lowFlight, lowTarget, 10, safeDt);
    const biteWeight = blendBite(tgtBite, safeDt, reset);
    const wSwipe = blendSwipe(tgtSwipe, safeDt, reset);
    const wSweep = blendSweep(tgtSweep, safeDt, reset);
    const wTakeoff = blendTakeoff(tgtTakeoff, safeDt, reset);
    const wLandFlare = blendFlare(tgtLandFlare, safeDt, reset);
    const wSwoop = blendSwoop(tgtSwoop, safeDt, reset);
    const wHover = blendHover(tgtHover, safeDt, reset);
    const wWindup = blendWindup(tgtWindup, safeDt, reset);
    const wBreath = blendBreath(tgtBreath, safeDt, reset);
    wGlide = reset ? tgtGlide : damp(wGlide, tgtGlide, 3.0, safeDt);
    wDead = damp(wDead, tgtDead, 3.6, safeDt);

    const rawRoarIntensity = Number.isFinite(state.roarIntensity)
      ? clamp(state.roarIntensity, 0, 1)
      : mode === 'roar'
        ? 1.0
        : 0.0;
    const rawSnarlIntensity = Number.isFinite(state.snarlIntensity)
      ? clamp(state.snarlIntensity, 0, 1)
      : mode === 'roar' || mode === 'bite'
        ? 1.0
        : mode === 'claw_swipe' || mode === 'tail_sweep'
          ? 0.85
          : mode === 'prowl'
            ? 0.35
            : 0.0;
    const rawSlopePitch = clamp(finite(state.slopePitch, 0), -0.45, 0.45);
    const rawSlopeRoll = clamp(finite(state.slopeRoll, 0), -0.35, 0.35);

    smoothWalkBlend = damp(smoothWalkBlend, rawWalkBlend, 7.5, safeDt);
    smoothRoar = damp(smoothRoar, rawRoarIntensity, 8.5, safeDt);
    smoothSnarl = damp(smoothSnarl, rawSnarlIntensity, 8.0, safeDt);
    smoothSlopePitch = damp(smoothSlopePitch, rawSlopePitch, 6.0, safeDt);
    smoothSlopeRoll = damp(smoothSlopeRoll, rawSlopeRoll, 6.0, safeDt);

    const biteP = Number.isFinite(state.biteProgress)
      ? clamp(state.biteProgress, 0, 1)
      : mode === 'bite'
        ? clamp(stateT / 1.25, 0, 1)
        : 0.0;
    const biteActive = mode === 'bite';

    if (mode === 'claw_swipe') {
      activeSwipeSide = finite(state.swipeSide, activeSwipeSide) >= 0 ? 1 : -1;
    }
    if (mode === 'tail_sweep') {
      activeSweepSide = finite(state.sweepSide, activeSweepSide) >= 0 ? 1 : -1;
    }
    const swipeP = Number.isFinite(state.swipeProgress)
      ? clamp(state.swipeProgress, 0, 1)
      : mode === 'claw_swipe'
        ? clamp(stateT / 1.15, 0, 1)
        : 0.0;
    const sweepP = Number.isFinite(state.sweepProgress)
      ? clamp(state.sweepProgress, 0, 1)
      : mode === 'tail_sweep'
        ? clamp(stateT / 1.35, 0, 1)
        : 0.0;

    // Grounded claw_swipe & tail_sweep smooth envelopes (0 at start and end for zero-pop exit)
    const swipeWindup = smoothstep(0.0, 0.34, swipeP) * (1 - smoothstep(0.35, 0.50, swipeP));
    const swipeSlash = smoothstep(0.34, 0.46, swipeP) * (1 - smoothstep(0.56, 0.80, swipeP));
    const swipeLift = smoothstep(0.03, 0.26, swipeP) * (1 - smoothstep(0.56, 0.96, swipeP));
    const sweepBrace = smoothstep(0.0, 0.24, sweepP) * (1 - smoothstep(0.66, 0.98, sweepP));
    const sweepBodyCoil = smoothstep(0.0, 0.32, sweepP) * (1 - smoothstep(0.34, 0.46, sweepP));
    const sweepBodyWhip = smoothstep(0.34, 0.52, sweepP) * (1 - smoothstep(0.60, 0.96, sweepP));

    const effWalk = clamp(wGround * smoothWalkBlend, 0, 1);

    const rawAimYaw = clamp(finite(state.aimYawOffset, 0), -0.95, 0.95);
    const rawAimPitch = clamp(finite(state.aimPitchOffset, 0), -0.75, 0.45);
    const rawTurnRate = clamp(finite(state.turnRate, 0), -2.5, 2.5);
    smoothAimYaw = damp(smoothAimYaw, rawAimYaw, 8.5, safeDt);
    smoothAimPitch = damp(smoothAimPitch, rawAimPitch, 8.5, safeDt);
    smoothTurnRate = reset ? rawTurnRate : damp(smoothTurnRate, rawTurnRate, 6.0, safeDt);
    turnTap1 = reset ? smoothTurnRate : damp(turnTap1, smoothTurnRate, 5.2, safeDt);
    turnTap2 = reset ? smoothTurnRate : damp(turnTap2, turnTap1, 4.0, safeDt);

    // -----------------------------------------------------------------------
    // 0. Calibrated Jaw Target (Living Pant + Breath + Roar + Bite Snap!)
    // -----------------------------------------------------------------------
    if (biteActive) {
      smoothJaw = sampleBiteJaw(biteP, jawAtBiteStart, variant);
    } else {
      // Use the same breathing phase while changing modes. Avoid threshold
      // switches when falling back to internally generated pose weights.
      const pant = sampleDragonPant(neckPh, variant) * lerp(0.16, 0.26, wGround);
      const defaultJaw = Math.max(
        pant,
        wSwoop * 0.42,
        wWindup * 0.97,
        wBreath * 0.95,
        wSwipe * swipeLift * 0.48,
        wSweep * sweepBrace * 0.42
      );
      const target = Math.max(clamp(finite(state.jawOpen, defaultJaw), 0, 1), smoothRoar);
      smoothJaw = damp(smoothJaw, target, 14, safeDt);
    }

    // -----------------------------------------------------------------------
    // 1. True 3D Figure-8 Aerodynamic Wings, Takeoff, Land-Flare & Prowl Fold
    // -----------------------------------------------------------------------
    // Quicker power stroke, slower recovery. Smooth bending at both reversals
    // prevents a sharp kink travelling down a 15 m wing.
    const asymFlap = Math.sin(flapPh) - 0.115 * Math.sin(2 * flapPh);
    const strokeVel = Math.cos(flapPh) - 0.23 * Math.cos(2 * flapPh);
    const upFold = 0.78 * smoothstep(-0.5, 1.15, strokeVel);
    const downPower = 0.75 * smoothstep(-0.5, 1.25, -strokeVel);

    const elbowPh = flapPh - 0.68;
    const elbowWave = Math.sin(elbowPh) - 0.09 * Math.sin(2 * elbowPh);

    const wristPh = flapPh - 1.18;
    const wristWave = Math.sin(wristPh) - 0.06 * Math.sin(2 * wristPh);

    const fingerWave = Math.sin(flapPh - 1.55);

    // 3D Figure-8 Cruise / Soar Power-Scoop + Feathered Upstroke
    const soarShLift = wingBaseBias + 0.10 + asymFlap * 0.52 * flapAmp;
    const soarShSweep = 0.06 + upFold * 0.26 - downPower * 0.24;
    const soarShTwist = -0.18 * downPower + 0.24 * upFold;
    const soarElLift = elbowWave * 0.38 * flapAmp - upFold * 0.22 + downPower * 0.08;
    const soarElSweep = 0.04 + upFold * 0.36 - downPower * 0.08;
    const soarWrLift = wristWave * 0.30 * flapAmp - upFold * 0.24;
    const soarWrSweep = soarElSweep * 0.45;

    // Blend soar -> majestic V-dihedral thermal glide
    let shLift = lerp(soarShLift, wingBaseBias + 0.18 + Math.sin(time * 1.15) * 0.035, wGlide);
    let shSweep = lerp(soarShSweep, 0.10, wGlide);
    let shTwist = lerp(soarShTwist, -0.04, wGlide);
    let elLift = lerp(soarElLift, 0.05 + Math.sin(time * 1.15 - 0.45) * 0.02, wGlide);
    let elSweep = lerp(soarElSweep, 0.04, wGlide);
    let wrLift = lerp(soarWrLift, 0.04, wGlide);
    let wrSweep = lerp(soarWrSweep, 0.02, wGlide);

    // Blend into high-speed falcon swoop dive
    shLift = lerp(shLift, wingBaseBias + 0.24 + asymFlap * 0.16, wSwoop);
    shSweep = lerp(shSweep, 0.54, wSwoop);
    shTwist = lerp(shTwist, -0.14, wSwoop);
    elLift = lerp(elLift, -0.12 + elbowWave * 0.10, wSwoop);
    elSweep = lerp(elSweep, 0.34, wSwoop);
    wrLift = lerp(wrLift, -0.08, wSwoop);
    wrSweep = lerp(wrSweep, 0.16, wSwoop);

    // Blend into churning combat hover / windup / breath (enhanced 3D figure-8 scoop)
    const hoverShLift = wingBaseBias + 0.16 + asymFlap * 0.54 * flapAmp + wWindup * 0.10;
    const hoverShSweep = 0.08 + upFold * 0.28 - downPower * 0.30 - wWindup * 0.10;
    const hoverShTwist = -0.26 * downPower + 0.26 * upFold;
    const hoverElLift = elbowWave * 0.40 * flapAmp - upFold * 0.24 + downPower * 0.08;
    const hoverElSweep = 0.06 + upFold * 0.38 - downPower * 0.10;
    const hoverWrLift = wristWave * 0.32 * flapAmp - upFold * 0.26;
    const hoverWrSweep = hoverElSweep * 0.45;

    shLift = lerp(shLift, hoverShLift, wHover);
    shSweep = lerp(shSweep, hoverShSweep, wHover);
    shTwist = lerp(shTwist, hoverShTwist, wHover);
    elLift = lerp(elLift, hoverElLift, wHover);
    elSweep = lerp(elSweep, hoverElSweep, wHover);
    wrLift = lerp(wrLift, hoverWrLift, wHover);
    wrSweep = lerp(wrSweep, hoverWrSweep, wHover);

    // Drive the leading edge forward on the launch stroke.
    if (wTakeoff > 0.001) {
      const toAmp = flapAmp * 1.06;
      const toShLift = wingBaseBias + 0.16 + asymFlap * 0.52 * toAmp;
      const toShSweep = 0.06 + upFold * 0.26 - downPower * 0.24 - 0.14;
      const toShTwist = -0.24 * downPower + 0.26 * upFold;
      const toElLift = elbowWave * 0.38 * toAmp - upFold * 0.24 + downPower * 0.10;
      const toElSweep = 0.02 + upFold * 0.34 - downPower * 0.12;
      const toWrLift = wristWave * 0.30 * toAmp - upFold * 0.26;
      const toWrSweep = toElSweep * 0.45;

      shLift = lerp(shLift, toShLift, wTakeoff);
      shSweep = lerp(shSweep, toShSweep, wTakeoff);
      shTwist = lerp(shTwist, toShTwist, wTakeoff);
      elLift = lerp(elLift, toElLift, wTakeoff);
      elSweep = lerp(elSweep, toElSweep, wTakeoff);
      wrLift = lerp(wrLift, toWrLift, wTakeoff);
      wrSweep = lerp(wrSweep, toWrSweep, wTakeoff);
    }

    // Blend into Landing Brake-Flare (vertical airbrake wings thrown forward!)
    if (wLandFlare > 0.001) {
      shLift = lerp(shLift, wingBaseBias + 0.32 + asymFlap * 0.10, wLandFlare);
      shSweep = lerp(shSweep, -0.28, wLandFlare);
      shTwist = lerp(shTwist, -0.52, wLandFlare);
      elLift = lerp(elLift, 0.12 + elbowWave * 0.06, wLandFlare);
      elSweep = lerp(elSweep, -0.10, wLandFlare);
      wrLift = lerp(wrLift, 0.06, wLandFlare);
      wrSweep = lerp(wrSweep, -0.04, wLandFlare);
    }

    // Blend into Grounded Zero-Midline-Clip Fold + Roar/Attack Wing Spread
    const groundBreath = Math.sin(neckPh * 0.85) * 0.025 * (1 - smoothRoar * 0.5);
    const biteWingOpen = biteActive ? smoothstep(0.0, 0.38, biteP) * (1 - smoothstep(0.42, 0.62, biteP)) * 0.10 : 0;
    const meleeWingOpen = swipeLift * wSwipe * 0.14 + sweepBrace * wSweep * 0.12;
    const gShLift = wingFold.shLift + groundBreath + smoothRoar * 0.14 + biteWingOpen * 0.5 + meleeWingOpen * 0.65;
    const gShSweep = wingFold.shSweep - smoothRoar * 0.25 - biteWingOpen - meleeWingOpen;
    const gShTwist = wingFold.shTwist - smoothRoar * 0.18 - meleeWingOpen * 0.4;
    const gElLift = wingFold.elLift + smoothRoar * 0.12 + meleeWingOpen * 0.4;
    const gElSweep = wingFold.elSweep - smoothRoar * 0.20 - biteWingOpen * 0.6 - meleeWingOpen * 0.6;
    const gWrLift = wingFold.wrLift + smoothRoar * 0.08 + meleeWingOpen * 0.25;
    const gWrSweep = wingFold.wrSweep - smoothRoar * 0.10 - meleeWingOpen * 0.3;

    // Cup the wings near terrain instead of clipping the bottom of the
    // downstroke. Leave the wrists trailing, even as the shoulder rises.
    shLift = lerp(shLift, 0.52 + shLift * 0.47, lowFlight);
    elLift = lerp(elLift, 0.07 + elLift * 0.58, lowFlight);
    wrLift *= 1 - 0.35 * lowFlight;
    shLift = lerp(shLift, gShLift, wingFoldWeight);
    shSweep = lerp(shSweep, gShSweep, wingFoldWeight);
    shTwist = lerp(shTwist, gShTwist, wingFoldWeight);
    elLift = lerp(elLift, gElLift, wingFoldWeight);
    elSweep = lerp(elSweep, gElSweep, wingFoldWeight);
    wrLift = lerp(wrLift, gWrLift, wingFoldWeight);
    wrSweep = lerp(wrSweep, gWrSweep, wingFoldWeight);

    // Blend into dramatic dying collapse/fold (clamped so wings stay outside midline)
    if (wDead > 0.001) {
      shLift = lerp(shLift, -0.18, wDead);
      shSweep = lerp(shSweep, 0.58, wDead);
      elLift = lerp(elLift, -0.35, wDead);
      elSweep = lerp(elSweep, 0.44, wDead);
      wrLift = lerp(wrLift, -0.30, wDead);
      wrSweep = lerp(wrSweep, 0.20, wDead);
    }

    // Apply per-side Banking Wing-Tip Cup (flight) + Rhythmic Walk Shoulder Sway (prowl)
    const airWingWeight = clamp(1 - wGround - wDead, 0, 1);
    const bankTerm = clamp(smoothTurnRate, -1.5, 1.5) * airWingWeight;
    const activeBillow = clamp((1 - wGround * (1 - smoothRoar * 0.45) * 0.88) * (1 - wGlide * 0.75) * (1 - wDead * 0.7), 0, 1);
    const baseFoldSweep = wGround * (1 - smoothRoar) * 0.04 + wSwoop * 0.08 + wDead * 0.10;

    for (let sideIdx = 0; sideIdx < 2; sideIdx++) {
      const sideSign = sideIdx === 0 ? +1 : -1;
      const isInner = bankTerm * sideSign;
      const walkSwayLift = Math.sin(walkPhase) * 0.05 * effWalk * sideSign;
      const walkSwaySweep = Math.cos(walkPhase) * 0.03 * effWalk * sideSign;

      const sideShLift = shLift - 0.12 * bankTerm * sideSign + walkSwayLift;
      const sideShSweep = shSweep - 0.06 * (0.5 * (-isInner + Math.hypot(-isInner, 0.25))) + walkSwaySweep;
      const sideWrLift = wrLift + 0.08 * (0.5 * (isInner + Math.hypot(isInner, 0.25)));

      _wingSideParams.shLift = sideShLift;
      _wingSideParams.shSweep = sideShSweep;
      _wingSideParams.shTwist = shTwist;
      _wingSideParams.elLift = elLift;
      _wingSideParams.elSweep = elSweep;
      _wingSideParams.elTwist = shTwist * 0.35;
      _wingSideParams.wrLift = sideWrLift;
      _wingSideParams.wrSweep = wrSweep;
      _wingSideParams.wrTwist = shTwist * 0.25;
      _wingSideParams.fingerWave = fingerWave;
      _wingSideParams.activeBillow = activeBillow;
      _wingSideParams.foldSweep = baseFoldSweep;

      if (sideIdx === 0) {
        animateWingSide(bones.leftWing, bones.leftWingFingers, +1, _wingSideParams);
      } else {
        animateWingSide(bones.rightWing, bones.rightWingFingers, -1, _wingSideParams);
      }
    }

    // -----------------------------------------------------------------------
    // 2. Pelvis, Spine & Chest (Solved 4-Foot Stand + Walk Kinematics + Flare/Takeoff)
    // -----------------------------------------------------------------------
    const flightWeight = clamp(1 - wGround - wDead * 0.6, 0, 1);
    const walkLatYaw = Math.sin(walkPhase) * (isCel ? 0.065 : 0.055) * effWalk;
    const walkCounterRoll = Math.cos(walkPhase) * (isCel ? 0.045 : 0.035) * effWalk;

    // Takeoff crouch->rear & land_flare airbrake body rear-pitch
    const takeoffRear = -0.24 * wTakeoff;
    const flareRear = -0.28 * wLandFlare;
    const airBodyRear = (takeoffRear + flareRear) * (1 - wGround);

    // Pelvis: level-stand pitch plus walk undulation, roll, and tail_sweep hip torque.
    const sweepPelvisYaw = (0.18 * sweepBodyCoil - 0.24 * sweepBodyWhip) * activeSweepSide * wSweep * wGround;
    const swipePelvisYaw = (-0.08 * swipeWindup + 0.10 * swipeSlash) * activeSwipeSide * wSwipe * wGround;
    if (bones.pelvis) {
      const pelvisRx = standPose.pelvisRx * wGround + airBodyRear * 0.5;
      const pelvisRy = walkLatYaw * 0.55 + sweepPelvisYaw + swipePelvisYaw;
      const pelvisRz = walkCounterRoll;
      applyBoneRot(bones.pelvis, pelvisRx, pelvisRy, pelvisRz);
    }

    // Spine: distribute the standing pitch and compensate the raised pelvis.
    const airChestRear = -wWindup * 0.22 + wDead * 0.18 + airBodyRear * 0.5;
    const roarChestSwell = -smoothRoar * 0.04 * wGround;
    const swipeChestRear = -0.22 * (swipeWindup * 0.95 + swipeSlash * 0.55) * wSwipe * wGround;
    const swipeChestYaw = (-0.26 * swipeWindup + 0.30 * swipeSlash) * activeSwipeSide * wSwipe * wGround;
    const sweepSpineCounterYaw = -sweepPelvisYaw * 0.55;
    const spineBreathPitch =
      Math.sin(neckPh * 0.9) * (0.032 * flightWeight + 0.008 * wGround) +
      asymFlap * 0.04 * flightWeight * (1 - wGlide * 0.7);
    const spineBankYaw = -smoothTurnRate * 0.08 * flightWeight;

    const spineN = bones.spine.length;
    for (let i = 0; i < spineN; i++) {
      const share = spineN > 0 ? 1 / spineN : 1;
      const u = spineN > 1 ? i / (spineN - 1) : 1;
      const arch = (standPose.spineArch || 0) * (1 - 2 * u);
      const segStandRx = (standPose.spineRxTotal * share + arch) * wGround;
      const segWalkYaw = -walkLatYaw * (0.35 + 0.65 * u) * share * 1.4;
      const segWalkRoll = -walkCounterRoll * (0.3 + 0.7 * u) * share;
      const segRx = segStandRx + (airChestRear + roarChestSwell + swipeChestRear + spineBreathPitch) * share;
      const segRy = (spineBankYaw + swipeChestYaw + sweepSpineCounterYaw) * share + segWalkYaw;
      applyBoneRot(bones.spine[i], segRx, segRy, segWalkRoll);
    }

    // If chest is separate from spine (Red Dragon), apply exact solved chestRx (-0.04) + shoulder counter-roll
    if (bones.chest && !bones.spine.includes(bones.chest)) {
      const chestRx =
        standPose.chestRx * wGround +
        (airChestRear * 0.42 + roarChestSwell + spineBreathPitch * 0.35) * (1 - wGround * 0.55) +
        swipeChestRear * 0.45;
      const chestRy = spineBankYaw * 0.3 - walkLatYaw * 0.45 + swipeChestYaw * 0.35 + sweepSpineCounterYaw * 0.3;
      const chestRz = -walkCounterRoll;
      applyBoneRot(bones.chest, chestRx, chestRy, chestRz);
    }

    // -----------------------------------------------------------------------
    // 3. Sinuous Neck, Head Aim, Roar Bellow, Bite Lunge & Calibrated Facial Rig
    // -----------------------------------------------------------------------
    // Right-hand rule: +Y yaw turns snout LEFT (+X); -X pitch tilts snout UP (+Y)!
    const neckN = bones.neck.length;
    const activeAim = clamp(wHover + wBreath + wWindup + wSwoop * 0.65 + wGround * 0.78, 0, 1);
    const totalNeckYaw = clamp(
      smoothAimYaw * 0.68 * activeAim + smoothTurnRate * 0.24 * (1 - activeAim * 0.5),
      -0.82,
      0.82
    );
    const totalNeckPitch = clamp(-smoothAimPitch * 0.62 * activeAim, -0.58, 0.58);

    // Uncoil with the closing jaw, then settle the neck before walking again.
    const strike = biteActive ? smoothstep(0.35, 0.50, biteP) : 0;
    const biteCoil = biteActive ? smoothstep(0, 0.34, biteP) * (1 - strike) : 0;
    const biteLunge = strike * (1 - smoothstep(0.56, 0.98, biteP));

    for (let i = 0; i < neckN; i++) {
      const frac = neckN > 1 ? i / (neckN - 1) : 0.5;
      const standNeckRx = (standPose.neckRx[i] !== undefined ? standPose.neckRx[i] : 0) * wGround;

      // Smooth S-curve windup recoil
      const windSCurve = lerp(-0.22, 0.14, frac) * wWindup;

      // Proud skyward Roar rearing + fierce shudder
      // Crimson already stands with the snout tilted up. Share one arch
      // over the chain so its extra vertebra doesn't pitch the head backward.
      const roarRear = -(isCel ? 0.56 : 0.30) * (1.3 - 0.6 * frac) * smoothRoar / neckN;
      const roarShudder =
        Math.sin(time * 16.0 - i * 0.9) * 0.014 * smoothRoar +
        Math.sin(time * 13.0 - i * 1.1) * 0.010 * wBreath;

      // Bite coil back -> snapping forward lunge (smooth C1 along neck chain)
      const biteNeckRx =
        (lerp(-0.22, 0.16, frac) * biteCoil + lerp(0.20, -0.10, frac) * biteLunge) * biteWeight;

      // Subtle living sinusoidal breathing / stalking sway
      const swayAtten = 1 - clamp(wBreath * 0.65 + smoothRoar * 0.55 + biteWeight * 0.6 + wSwipe * 0.5, 0, 0.85);
      const swayPitch = Math.sin(neckPh - i * 0.62) * (0.042 * flightWeight + 0.022 * wGround) * swayAtten;
      const swayYaw = Math.sin(neckPh * 0.82 - i * 0.58) * (0.052 * flightWeight + 0.028 * wGround) * swayAtten;

      // Subtle head-stabilization counter-yaw during quadruped walk
      const walkStabYaw = lerp(0.015, -0.025, frac) * Math.sin(walkPhase) * effWalk;
      const roarShakeYaw = Math.sin(time * 9.0 - i * 0.5) * 0.022 * smoothRoar;

      const segPitch =
        standNeckRx +
        totalNeckPitch / Math.max(1, neckN) +
        windSCurve +
        roarRear +
        biteNeckRx +
        swayPitch +
        roarShudder;
      const segYaw = totalNeckYaw / Math.max(1, neckN) + swayYaw + walkStabYaw + roarShakeYaw;
      applyBoneRot(bones.neck[i], segPitch, segYaw, 0);
    }

    if (bones.head) {
      const standHeadRx = standPose.headRx * wGround;
      const roarHeadPitch = -0.22 * smoothRoar;
      const roarHeadYaw = Math.sin(time * 9.0 - 2.5) * 0.065 * smoothRoar;
      const roarHeadRoll = Math.cos(time * 7.5) * 0.045 * smoothRoar;
      const biteHeadPitch = (-0.12 * biteCoil + 0.14 * biteLunge) * biteWeight;
      const biteSnapJolt = biteLunge * 0.04 * smoothstep(0.46, 0.51, biteP) * (1 - smoothstep(0.51, 0.61, biteP));

      // Subtle walk head stabilization & terrain slope head leveling
      const walkHeadYaw = -0.04 * Math.sin(walkPhase) * effWalk;
      const walkHeadRoll = 0.025 * Math.cos(walkPhase) * effWalk;
      const slopeHeadPitch = smoothSlopePitch * 0.24 * wGround;
      const slopeHeadRoll = -smoothSlopeRoll * 0.24 * wGround;

      const headPitch =
        standHeadRx +
        clamp(-smoothAimPitch * 0.38 * activeAim, -0.45, 0.42) -
        wWindup * 0.20 +
        roarHeadPitch +
        biteHeadPitch +
        biteSnapJolt +
        slopeHeadPitch +
        Math.sin(neckPh * 0.95) * (0.032 * flightWeight + 0.016 * wGround);
      const headYaw =
        clamp(
          smoothAimYaw * 0.32 * activeAim + smoothTurnRate * 0.10 * (1 - activeAim * 0.5),
          -0.48,
          0.48
        ) +
        roarHeadYaw +
        walkHeadYaw;
      const headRoll = -smoothTurnRate * 0.08 * flightWeight + roarHeadRoll + walkHeadRoll + slopeHeadRoll;
      applyBoneRot(bones.head, headPitch, headYaw, headRoll);
    }

    // Calibrated Jaw Rotation (closes completely shut at 0, wide roaring gape at 1!)
    // Ease the last fraction of a degree into contact; exponential damping
    // alone approaches zero asymptotically and can leave a hairline gap.
    const effJaw = isCel ? smoothJaw : smoothJaw * smoothstep(0.002, 0.012, smoothJaw);
    const tremorAct = clamp(wBreath + wWindup * 0.55 + smoothRoar * 0.85, 0, 1);
    const jawTremor = (Math.sin(time * 12.0) - 1) * 0.012 * tremorAct * effJaw * (1 - biteWeight);
    const jawRx = lerp(jawCal.closedRx, jawCal.openRx, effJaw) + jawTremor;
    lastMouthOpenDeg = (jawRx - jawCal.closedRx) * RAD2DEG;

    if (bones.jaw) {
      applyBoneRot(bones.jaw, jawRx, 0, 0);
    }

    // Animated Tongue (Velkhana single bone / Red Dragon 7-segment serpentine whip!)
    if (isCel) {
      if (bones.tongue) {
        const tRx = -0.24 * effJaw + Math.sin(time * 9.5) * 0.14 * effJaw;
        const tRy = Math.sin(time * 6.2) * 0.16 * effJaw;
        applyBoneRot(bones.tongue, tRx, tRy, 0);
      }
    } else if (bones.tongueChain && bones.tongueChain.length > 0) {
      const tLen = bones.tongueChain.length;
      const tongueOpen = smoothstep(0.04, 0.22, effJaw) * effJaw;
      // Integrate speed instead of time * changing speed (pops late in a session).
      tonguePhase += safeDt * (6.2 + (smoothRoar + wBreath) * 4.0);
      const retract = 1 - smoothstep(0.08, 0.92, effJaw);
      const lashGain = clamp(tongueOpen * (0.65 + smoothRoar * 0.5 + wBreath * 0.5 + smoothSnarl * 0.25), 0, 1.25);
      for (let i = 0; i < tLen; i++) {
        const u = tLen > 1 ? i / (tLen - 1) : 0;
        const segRx = (-0.05 * (1 - u) + Math.sin(tonguePhase - i * 0.72) * (0.06 + 0.05 * u)) * tongueOpen;
        const segRy = Math.sin(tonguePhase * 0.82 - i * 0.85) * (0.08 + 0.10 * u) * lashGain;
        const entry = bones.tongueChain[i];
        // The bind tongue points up through the snout when the jaw shuts.
        // Curl and shorten the chain from bind offsets as the teeth meet.
        if (i > 0) entry.bone.position.copy(entry.basePos).multiplyScalar(1 - 0.30 * retract);
        applyBoneRot(entry, (CRIMSON_TONGUE_REST_RX[i] || 0) * retract + segRx, segRy, 0);
      }
    }

    // Red Dragon Facial Rig: Upper Lip Snarl & Eyelid Natural Blink + Predatory Squint
    // An alert stare or bite must not pull the upper lip away after contact.
    const snarlLevel = clamp(Math.max(smoothSnarl, smoothRoar, wBreath, wWindup * 0.7, biteWeight * 0.9), 0, 1)
      * smoothstep(0, 0.18, effJaw);
    if (bones.upperLips && bones.upperLips.length > 0) {
      const lipQuiver = Math.sin(time * 24.0) * 0.022 * snarlLevel;
      const lipRx = -0.24 * snarlLevel + lipQuiver;
      for (let i = 0; i < bones.upperLips.length; i++) {
        const item = bones.upperLips[i];
        applyBoneRot(item.entry, lipRx, item.sideSign * 0.12 * snarlLevel, 0);
      }
    }

    if (bones.eyelids) {
      blinkClock += safeDt;
      if (blinkClock >= nextBlinkAt && wDead < 0.5) {
        blinkStartAt = blinkClock;
        nextBlinkAt = blinkClock + 3.8 + nextEyeRand() * 2.0;
      }
      const blinkElapsed = blinkClock - blinkStartAt;
      const blinkAmt =
        blinkElapsed >= 0 && blinkElapsed < 0.14 ? Math.sin((blinkElapsed / 0.14) * Math.PI) : 0;
      const squintAmt = clamp(Math.max(smoothSnarl * 0.75, smoothRoar, wBreath, wWindup * 0.65, biteWeight), 0, 1);
      // Verified on red_dragon.glb: eyelid bones extend -Z, so -rx closes upper DOWN & +rx closes lower UP
      const upperRx = -(squintAmt * 0.22 + blinkAmt * 0.62 * (1 - squintAmt * 0.35) + wDead * 0.55);
      const lowerRx = +(squintAmt * 0.18 + blinkAmt * 0.42 * (1 - squintAmt * 0.35) + wDead * 0.35);
      if (bones.eyelids.upperL) applyBoneRot(bones.eyelids.upperL, upperRx, 0, 0);
      if (bones.eyelids.lowerL) applyBoneRot(bones.eyelids.lowerL, lowerRx, 0, 0);
      if (bones.eyelids.upperR) applyBoneRot(bones.eyelids.upperR, upperRx, 0, 0);
      if (bones.eyelids.lowerR) applyBoneRot(bones.eyelids.lowerR, lowerRx, 0, 0);
    }

    // -----------------------------------------------------------------------
    // 4. 10/14-Segment Whip Tail (Solved Ground Clearance + Delayed Rudder + Tail Sweep)
    // -----------------------------------------------------------------------
    const tailN = bones.tail.length;
    const tailAmpScale = lerp(1.0, 0.58 + effWalk * 0.18, wGround) * lerp(1.0, 0.72, wGlide);
    const tailSegScale = 10 / Math.max(8, tailN);
    const tailSweepActive = wSweep * wGround;

    for (let i = 0; i < tailN; i++) {
      const u = tailN > 1 ? i / (tailN - 1) : 0;
      const yawAmp = lerp(0.032, 0.105, u) * tailAmpScale * (1 - tailSweepActive * 0.7);
      const pitchAmp = lerp(0.016, 0.050, u) * tailAmpScale;

      // 2-tap delayed turnRate rudder wave for fluid whip turns
      const delayedTurn = u < 0.5
        ? lerp(smoothTurnRate, turnTap1, u * 2)
        : lerp(turnTap1, turnTap2, (u - 0.5) * 2);
      const rudderPerSeg = clamp(delayedTurn * 0.58, -0.78, 0.78) / Math.max(1, tailN * 0.55);

      // Progressive traveling coil (+0.18*s/seg) -> whip across -s -> smooth recoil during tail_sweep
      let sweepTailYaw = 0;
      let sweepTailPitch = 0;
      if (tailSweepActive > 0.001) {
        const segP = clamp(sweepP - u * 0.08, 0, 1);
        const segCoil = smoothstep(0.0, 0.30, segP) * (1 - smoothstep(0.32, 0.44, segP));
        const segWhip = smoothstep(0.33, 0.52, segP) * (1 - smoothstep(0.60, 0.96, segP));
        sweepTailYaw =
          (0.18 * segCoil - 0.24 * segWhip * (0.75 + 0.50 * u)) * activeSweepSide * tailSegScale * tailSweepActive;
        sweepTailPitch = -0.025 * segWhip * (1 - u * 0.5) * tailSweepActive;
      }

      // Subtle tail counterbalance sway synced to quadruped walk
      const walkTailYaw = -Math.sin(walkPhase - i * 0.35) * lerp(0.03, 0.075, u) * effWalk;
      const tYaw =
        Math.sin(tailPh - i * 0.42) * yawAmp +
        rudderPerSeg * (0.4 + u * 0.9) +
        walkTailYaw +
        sweepTailYaw;

      // Counter the standing pelvis tilt to keep the tail above ground.
      const standTailRx = (standPose.tailRx[i] ?? 0) * wGround;
      const tPitch = Math.cos(tailPh * 0.84 - i * 0.38) * pitchAmp + standTailRx + sweepTailPitch;
      applyBoneRot(bones.tail[i], tPitch, tYaw, 0);
    }

    // -----------------------------------------------------------------------
    // 5. Damped Body Vertical Offset, 4-Leg Solved Stand/Walk & Footplant Events
    // -----------------------------------------------------------------------
    const counterHeave =
      -asymFlap * 0.50 * (1 - wGround) * (1 - wGlide * 0.78) * (1 - wDead);
    // Lower into the stride for reach; cosine avoids a cusp at each footfall.
    const strideBob = ((isCel ? -0.06 : -0.16) - (isCel ? 0.045 : 0.04) * Math.cos(2 * walkPhase)) * effWalk;
    const roarProgress = mode === 'roar' ? clamp(stateT / 1.6, 0, 1) : 0;
    const roarHeave = smoothRoar * wGround * lerp(-0.18, 0.10, smoothstep(0.08, 0.55, roarProgress));
    const sweepHeave = -0.18 * sweepBrace * wSweep * wGround;
    const swipeHeave = (-0.12 * swipeWindup - 0.16 * swipeSlash) * wSwipe * wGround;
    const takeoffCrouch = launching ? smoothstep(0, 0.31, stateT) * (1 - smoothstep(0.31, 0.54, stateT)) : 0;
    const takeoffPush = launching ? smoothstep(0.30, 0.65, stateT) * (1 - smoothstep(0.76, 1.34, stateT)) : 0;
    const targetOffsetY =
      lerp(cfg.bodyOffsetY + counterHeave, cfg.landedOffsetY + strideBob + roarHeave + sweepHeave + swipeHeave, wGround) -
      takeoffCrouch * 0.38;
    curOffsetY = reset ? targetOffsetY : damp(curOffsetY, targetOffsetY, landing || launching ? 22 : 8, safeDt);
    modelWrapper.position.x = (isCel ? Math.sin(walkPhase) * 0.075 * effWalk : 0) / safeParentScale;
    modelWrapper.position.y = curOffsetY / safeParentScale;

    const flightLegTuck = clamp(
      (1 - wGround) * (1 - wHover) * (1 - wLandFlare) * (1 - wTakeoff) * (1 - wSwoop),
      0,
      1
    );
    const hoverLegCoil = clamp(wHover * (1 - wGround), 0, 1);

    // Compensate front-leg IK depth for spine swell/rear during roar & claw_swipe so grounded soles stay at y=0
    const frontSwellExtraDown =
      (isCel ? 2.15 : 1.15) * Math.max(0, -(roarChestSwell + swipeChestRear));

    // Compute per-leg normalized gait phase u in [0, 1) & detect touchdown wraps!
    triggeredFeetThisFrame.length = 0;
    const turn = clamp(finite(state.turnStride), -1, 1);
    const forward = Math.sqrt(1 - turn * turn);
    for (let i = 0; i < LEG_KEYS.length; i++) {
      const k = LEG_KEYS[i];
      const leg = walkingLegs[i];
      const rawCycle = walkPhase / TWO_PI + LEG_PHASE_OFFSETS[k];
      const u = rawCycle - Math.floor(rawCycle);
      if (effWalk > 0.25 && leg.prevU !== null && leg.prevU > cfg.stanceFraction && u <= cfg.stanceFraction) {
        triggeredFeetThisFrame.push(k);
      }
      leg.prevU = effWalk > 0.05 ? u : null;
      if (!leg.chain.length) continue;
      if (isCel && leg.ik) {
        poseCelestialAirLeg(
          leg,
          flightLegTuck,
          wGlide,
          wLandFlare,
          wSwoop,
          wTakeoff,
          takeoffPush,
          wWindup,
          wBreath,
          flapPh
        );
      } else {
        poseCrimsonAirLeg(
          leg,
          flightLegTuck,
          hoverLegCoil,
          wGlide,
          wSwoop,
          wLandFlare,
          wTakeoff,
          takeoffPush,
          takeoffCrouch,
          wWindup,
          flapPh
        );
      }
      const extraDown = leg.front ? frontSwellExtraDown : 0;
      const stepRoll = solveWalkingLeg(leg, u, effWalk, forward, turn, extraDown) * wGround;
      const groundBraceSplay =
        Math.max(smoothRoar, biteWeight) * 0.07 +
        sweepBrace * wSweep * 0.09 +
        swipeLift * wSwipe * 0.06;
      const splay = leg.side * (hoverLegCoil * 0.06 * (1 - wGround) + groundBraceSplay * wGround);

      // Attacking foreleg override for grounded claw_swipe (coil -> explosive ~160deg diagonal slash -> replant)
      const atkBlend = leg.front && leg.side === activeSwipeSide ? swipeLift * wSwipe * wGround : 0;
      let atkYaw = 0;
      let atkRoll = 0;
      if (atkBlend > 0.001) {
        const phaseSlash = smoothstep(0.34, 0.48, swipeP);
        if (isCel && leg.ik) {
          const arm = lerp(1.38, 1.24, phaseSlash);
          const forearm = lerp(-0.20, 1.08, phaseSlash);
          const curl = lerp(0.45, -0.35, phaseSlash);
          _atkRx[0] = -0.24 * swipeWindup + 0.06 * swipeSlash;
          _atkRx[1] = leg.base[1] + standPose.pelvisRx + standPose.spineRxTotal + leg.ik.upper - arm - _atkRx[0];
          _atkRx[2] = leg.base[2] + arm - forearm - (leg.ik.upper - leg.ik.lower);
          _atkRx[3] = leg.base[3] + forearm - leg.ik.lower + (0.38 - leg.standWristWorld) + curl;
          _atkRx[4] = -0.55 + curl * 0.65;
        } else {
          _atkRx[0] = lerp(-0.22, -0.16, phaseSlash);
          _atkRx[1] = lerp(-1.12, -1.24, phaseSlash);
          _atkRx[2] = lerp(0.92, -0.08, phaseSlash);
          _atkRx[3] = lerp(0.35, -0.12, phaseSlash);
          _atkRx[4] = lerp(0.25, -0.25, phaseSlash);
        }
        atkYaw = (-0.28 * swipeWindup + 0.55 * swipeSlash) * activeSwipeSide * atkBlend;
        atkRoll = (0.34 * swipeWindup - 0.22 * swipeSlash) * activeSwipeSide * atkBlend;
      }

      const al = leg.align;
      const flatW = wGround * (1 - atkBlend);
      for (let j = 0; j < leg.chain.length; j++) {
        const groundRx = atkBlend > 0.001 ? lerp(leg.rx[j], _atkRx[j] ?? leg.rx[j], atkBlend) : leg.rx[j];
        const swOut = isCel ? leg.swingOutRoll * wGround : 0;
        const roll = j === leg.ik?.hip ? stepRoll + swOut : j === leg.ik?.paw ? -(stepRoll + swOut * 0.7) : 0;
        const jYaw = (j === 0 ? atkYaw * 0.35 : j === 1 ? atkYaw * 0.65 : 0) + (j === 4 && al ? al.ry * flatW : 0);
        const jRoll =
          roll +
          (j === 0 && isCel ? leg.scapRoll * wGround : 0) +
          (j < 2 ? splay / (j + 1) : 0) +
          (j === 1 ? atkRoll : 0) +
          (j === 4 && al ? al.rz * flatW : 0);
        applyBoneRot(leg.chain[j], lerp(leg.air[j], groundRx, wGround), jYaw, jRoll);
      }

      // Velkhana distal paw toes (3 toes x 2 phalanges): flat horizontal stance + supple swing curl!
      if (isCel && leg.toes && leg.toes.length > 0 && al) {
        const gProx = al.proxRx + leg.proxCurl;
        const gDist = al.distRx + leg.distCurl;
        const proxRx = lerp(leg.airProxCurl, lerp(gProx, -0.08, atkBlend), wGround);
        const distRx = lerp(leg.airDistCurl, lerp(gDist, -0.25, atkBlend), wGround);
        const spread = lerp(leg.airToeSpread, lerp(leg.toeSpread, 1.40, atkBlend), wGround);
        for (let ti = 0; ti < leg.toes.length; ti++) {
          const pair = leg.toes[ti];
          const toeYaw = ti === 0 ? al.innerYaw * spread : ti === 2 ? al.outerYaw * spread : 0;
          if (pair[0]) applyBoneRot(pair[0], proxRx, toeYaw, 0);
          if (pair[1]) applyBoneRot(pair[1], distRx, 0, 0);
        }
      }
    }

    // -----------------------------------------------------------------------
    // 6. Shader Uniforms & Emissive Energy Choreography
    // -----------------------------------------------------------------------
    const combatEnergy = clamp(
      wWindup * 0.95 +
        wBreath * 1.15 +
        smoothRoar * 0.80 +
        biteWeight * 0.45 +
        wSwipe * 0.50 +
        wSweep * 0.50 +
        wTakeoff * 0.40 +
        wHover * 0.25 +
        wSwoop * 0.20,
      0,
      1.25
    );
    pulsePhase += safeDt * (3.2 + combatEnergy * 5.0);
    const pulse = 0.5 + 0.5 * Math.sin(pulsePhase);

    sharedUniforms.uRimBoost.value = combatEnergy * 0.55 + wDead * 0.45;
    sharedUniforms.uHitFlash.value = clamp(finite(state.hitFlash, 0), 0, 1);
    sharedUniforms.uNight.value = clamp(finite(state.night, 0), 0, 1);
    sharedUniforms.uDissolve.value = wDead;

    if (isCel) {
      if (matRefs.ice) {
        matRefs.ice.emissiveIntensity = lerp(0.08, 0.58, clamp(combatEnergy * 0.85 + pulse * 0.14, 0, 1)) + wDead * 0.45;
      }
      if (matRefs.crest) {
        matRefs.crest.emissiveIntensity = lerp(0.05, 0.34, clamp(combatEnergy * 0.8 + pulse * 0.12, 0, 1));
      }
      if (matRefs.eye) {
        matRefs.eye.emissiveIntensity = lerp(0.45, 1.15, clamp(combatEnergy, 0, 1));
      }
    } else {
      if (matRefs.body) {
        matRefs.body.emissiveIntensity = lerp(0.38, 1.35, clamp(combatEnergy * 0.88 + pulse * 0.12, 0, 1)) + wDead * 0.65;
      }
      if (matRefs.eye) {
        matRefs.eye.emissiveIntensity = lerp(0.95, 2.10, clamp(combatEnergy * 0.9 + pulse * 0.10, 0, 1));
      }
    }

    // -----------------------------------------------------------------------
    // 7. World-Space Bone Matrices -> Footplants, Wingtip Ribbons, Aura & Light
    // -----------------------------------------------------------------------
    // Only refresh the active skeleton, not its hidden procedural sibling.
    group.parent?.updateWorldMatrix(true, false);
    // SkinnedMesh updates bindMatrixInverse in updateMatrixWorld, not updateWorldMatrix.
    group.updateMatrixWorld(true);

    getWingTipWorldPositions(_vLeftTip, _vRightTip);
    getMouthWorldPos(_vMouth);
    getFootWorldPositions(_footOutCache);

    if (state.pos && typeof state.pos.x === 'number') {
      _vCenter.set(state.pos.x, state.pos.y, state.pos.z);
    } else {
      _vCenter.setFromMatrixPosition(group.matrixWorld);
    }

    // Emit live world-space footstep events now that matrices are 100% fresh!
    if (triggeredFeetThisFrame.length > 0) {
      for (let i = 0; i < triggeredFeetThisFrame.length; i++) {
        const footKey = triggeredFeetThisFrame[i];
        const livePos = _footOutCache[footKey];
        if (!livePos) continue;
        const posCopy = livePos.clone();
        pendingFootsteps.push({ foot: footKey, pos: posCopy });
        if (pendingFootsteps.length > 16) pendingFootsteps.shift();
        if (typeof state.onFootstep === 'function') {
          state.onFootstep(footKey, posCopy);
        }
      }
    }

    // Track live wingtip & foot vertical displacement relative to dragon center for telemetry
    lastWingTipDeltaY = (_vLeftTip.y + _vRightTip.y) * 0.5 - _vCenter.y;
    lastGroundFeetDeltaY = (_vFootFL.y + _vFootFR.y + _vFootHL.y + _vFootHR.y) * 0.25 - _vCenter.y;

    // Wingtip ribbon trails: fade cleanly to 0 opacity when grounded (wGround >= 0.5),
    // and bloom back brightly on takeoff / dive / hover!
    const speed = finite(state.speed, 12);
    const speedFactor = clamp(speed / 9.0, 0.25, 1.25);
    const ribbonGroundFade = smoothstep(0.5, 0.0, wGround);
    const trailIntensity = visible
      ? clamp(
          ribbonGroundFade *
            (1 - wDead) *
            (0.45 * speedFactor + combatEnergy * 0.55 + wSwoop * 0.45 + wTakeoff * 0.65 + wLandFlare * 0.40),
          0,
          1.25
        )
      : 0;
    const trailWidth = (isCel ? 0.30 : 0.34) * (1.0 + combatEnergy * 0.45 + wSwoop * 0.35 + wTakeoff * 0.30);

    if (visible) {
      if (trailIntensity <= 0.001) {
        leftTrail.mesh.material.opacity = 0;
        rightTrail.mesh.material.opacity = 0;
        trailWasHidden = true;
      } else {
        if (trailWasHidden) {
          leftTrail.resetTo(_vLeftTip);
          rightTrail.resetTo(_vRightTip);
          trailWasHidden = false;
        }
        leftTrail.sample(_vLeftTip, trailWidth, trailIntensity, safeDt);
        rightTrail.sample(_vRightTip, trailWidth, trailIntensity, safeDt);
      }
      aura.update(_vCenter, _vLeftTip, _vRightTip, _vMouth, clamp(combatEnergy + wDead * 1.1, 0, 1.5), safeDt, time);
    }

    // Dynamic elemental PointLight shifts subtly forward toward glowing mouth during windup/breath/roar
    if (visible && wDead < 0.95) {
      const targetIntensity = lerp(0.35, 1.9, clamp(combatEnergy * 0.92, 0, 1)) * (1 - wDead * 0.85);
      pointLight.intensity = targetIntensity + Math.sin(time * 16.0) * 0.14 * Math.max(wBreath, smoothRoar * 0.7);

      if (wWindup + wBreath + smoothRoar > 0.05) {
        _vLocalLight.copy(_vMouth);
        if (typeof group.worldToLocal === 'function') {
          group.worldToLocal(_vLocalLight);
          pointLight.position.lerp(_vLocalLight, clamp(safeDt * 8.0, 0, 1));
        }
      } else {
        pointLight.position.lerp(baseLightPos, clamp(safeDt * 5.0, 0, 1));
      }
    } else {
      pointLight.intensity = 0;
    }
  }

  function setVisible(v) {
    const next = Boolean(v) && !disposed;
    if (next && !visible) needsPose = true;
    visible = next;
    group.visible = next;
    leftTrail.mesh.visible = next;
    rightTrail.mesh.visible = next;
    aura.points.visible = next;
    pointLight.visible = next;
    if (!next) pointLight.intensity = 0;
  }

  function getStats() {
    const fallbackMeta = FALLBACK_MANIFEST.dragons[cfg.key];
    const m = meta || fallbackMeta;
    return {
      variant,
      key: cfg.key,
      file: cfg.file,
      ready: !disposed,
      meshes: meshes.length,
      joints: m.joints || 0,
      tris: m.tris || 0,
      verts: m.verts || 0,
      bytes: m.bytes || 0,
      wingspanM: Number(((m.wingspan || 0) * cfg.modelScale).toFixed(2)),
      lengthM: Number(((m.length || 0) * cfg.modelScale).toFixed(2)),
      modelScale: cfg.modelScale,
      hitRadius: cfg.hitRadius,
      strideM: cfg.strideM,
      wheelbaseZ: cfg.wheelbaseZ,
      trackX: cfg.trackX,
      bonesBound: bones.count,
      bonesTotal: bones.total,
      wingTipDeltaY: Number(lastWingTipDeltaY.toFixed(3)),
      groundFeetDeltaY: Number(lastGroundFeetDeltaY.toFixed(3)),
      jawOpen: Number(smoothJaw.toFixed(3)),
      mouthOpenDeg: Number(lastMouthOpenDeg.toFixed(1)),
      walkBlend: Number(smoothWalkBlend.toFixed(3)),
      activeMode: lastMode,
      mode: lastMode,
      footPositions: {
        frontLeft: { x: Number(_vFootFL.x.toFixed(3)), y: Number(_vFootFL.y.toFixed(3)), z: Number(_vFootFL.z.toFixed(3)) },
        frontRight: { x: Number(_vFootFR.x.toFixed(3)), y: Number(_vFootFR.y.toFixed(3)), z: Number(_vFootFR.z.toFixed(3)) },
        hindLeft: { x: Number(_vFootHL.x.toFixed(3)), y: Number(_vFootHL.y.toFixed(3)), z: Number(_vFootHL.z.toFixed(3)) },
        hindRight: { x: Number(_vFootHR.x.toFixed(3)), y: Number(_vFootHR.y.toFixed(3)), z: Number(_vFootHR.z.toFixed(3)) },
      },
      visible,
    };
  }

  function dispose() {
    if (disposed) return;
    disposed = true;
    visible = false;
    pendingFootsteps.length = 0;
    leftTrail.dispose();
    rightTrail.dispose();
    aura.dispose();
    if (group.parent) group.parent.remove(group);
    disposeObjectGraph(modelRoot);
  }

  return {
    variant,
    group,
    meshes,
    update,
    getMouthWorldPos,
    getMouthWorldDir,
    getWingTipWorldPositions,
    getFootWorldPositions,
    consumeFootsteps,
    setVisible,
    getStats,
    dispose,
  };
}

/* ===== MAIN PUBLIC MANAGER FACTORY ===== */
export function createGLBDragonManager(ctx = {}) {
  const {
    THREE,
    GLTFLoader,
    renderer = null,
    scene = null,
    basePath = './models/dragons',
    autoLoad = true,
  } = ctx;

  const cleanBase = String(basePath || './models/dragons').replace(/\/+$/, '');
  const maxAniso = Math.min(8, renderer?.capabilities?.getMaxAnisotropy?.() || 4);

  let disposed = false;
  let manifest = FALLBACK_MANIFEST;
  let sharedParticleTex = null;
  let sharedEnvMap = null;

  const loadedFlags = { celestial: false, crimson: false };
  const primaryCache = { celestial: null, crimson: null };
  const primaryClaimed = { celestial: false, crimson: false };
  const pendingAttachments = [];
  const activeControllers = new Set();

  // Graceful no-op fallback if THREE or GLTFLoader is omitted
  if (!THREE || !GLTFLoader) {
    return {
      ready: Promise.resolve({ celestial: false, crimson: false }),
      ensureLoaded: () => Promise.resolve({ celestial: false, crimson: false }),
      isReady: () => false,
      attachToDragon: () => null,
      getStats: () => ({
        ready: false,
        loaded: { celestial: false, crimson: false },
        totalBytes: 0,
        activeControllers: 0,
      }),
      dispose: () => {},
    };
  }

  sharedParticleTex = createElementalParticleTexture(THREE);
  sharedEnvMap = createDragonEnvMap(THREE, renderer);
  const loader = new GLTFLoader();

  function loadUrl(url) {
    if (typeof loader.loadAsync === 'function') {
      return loader.loadAsync(url);
    }
    return new Promise((resolve, reject) => {
      loader.load(url, resolve, undefined, reject);
    });
  }

  async function fetchManifest() {
    if (typeof fetch !== 'function') return FALLBACK_MANIFEST;
    try {
      const res = await fetch(`${cleanBase}/manifest.json`);
      if (res && res.ok) {
        const json = await res.json();
        if (json && json.dragons) return json;
      }
    } catch (_err) {
      // Fallback manifest embedded above keeps offline/mock environments functional
    }
    return FALLBACK_MANIFEST;
  }

  async function loadVariantScene(variant) {
    const cfg = DRAGON_GLB_CONFIGS[variant];
    const url = `${cleanBase}/${cfg.file}`;
    const gltf = await loadUrl(url);
    if (!gltf || !gltf.scene) {
      throw new Error(`Loaded GLB missing scene: ${url}`);
    }
    return gltf.scene;
  }

  function finishAttach(d, variant, modelRoot, opts = {}) {
    if (disposed || !d || !d.root) {
      disposeObjectGraph(modelRoot);
      return null;
    }
    if (d.glbRig) {
      disposeObjectGraph(modelRoot);
      opts.onAttached?.(d.glbRig);
      return d.glbRig;
    }

    const cfg = DRAGON_GLB_CONFIGS[variant];
    const meta = (manifest && manifest.dragons && manifest.dragons[cfg.key]) || FALLBACK_MANIFEST.dragons[cfg.key];
    const parentScale = Number.isFinite(d.scale) && d.scale > 0.05 ? d.scale : 1.0;

    const controller = buildDragonController(
      THREE,
      scene,
      variant,
      modelRoot,
      meta,
      parentScale,
      maxAniso,
      sharedParticleTex,
      sharedEnvMap ? sharedEnvMap.texture : null
    );
    activeControllers.add(controller);

    const origDispose = controller.dispose;
    controller.dispose = () => {
      activeControllers.delete(controller);
      origDispose();
    };

    if (ctx.prepareModel) {
      controller.setVisible(false);
      ctx.prepareModel(modelRoot).then(() => {
        if (disposed || !activeControllers.has(controller)) return;
        if (d.glbRig) { controller.dispose(); return; }
        mountController(d, controller, cfg, opts);
      });
      return null;
    }
    return mountController(d, controller, cfg, opts);
  }

  function mountController(d, controller, cfg, opts) {
    // Hide legacy procedural body while leaving d.root & breath hooks intact
    if (d.rig && d.rig.body) {
      d.rig.body.visible = false;
    }

    d.root.add(controller.group);
    d.glbRig = controller;
    d.hitRadius = cfg.hitRadius;

    // Invalidate shadow/outline mesh cache so cullDragonsAndShadows picks up our SkinnedMeshes
    d._shMeshes = null;
    d._shOn = null;
    d._outOn = null;

    controller.setVisible(d.root.visible !== false && d.active !== false);
    opts.onAttached?.(controller);
    return controller;
  }

  function performAttach(d, opts = {}) {
    if (disposed || !d || !d.root) return null;
    if (d.glbRig) {
      opts.onAttached?.(d.glbRig);
      return d.glbRig;
    }

    const variant = normalizeVariant(opts.variant || d.variant || d.id);
    if (!loadedFlags[variant]) return null;

    // Primary world dragon directly takes ownership of the preloaded gltf.scene (100% intact SkinnedMesh skeleton)
    if (primaryCache[variant] && !primaryClaimed[variant]) {
      const modelRoot = primaryCache[variant];
      primaryCache[variant] = null;
      primaryClaimed[variant] = true;
      return finishAttach(d, variant, modelRoot, opts);
    }

    // Secondary instance (if ever requested): load fresh independent SkinnedMesh copy via browser-cached GLTFLoader
    loadVariantScene(variant)
      .then((freshScene) => {
        finishAttach(d, variant, freshScene, opts);
      })
      .catch((err) => {
        console.warn(`[dragon_rig] Secondary GLB load failed for ${variant}:`, err);
      });
    return null;
  }

  let manifestPromise = null;
  const variantPromises = { celestial: null, crimson: null };
  let resolveReady;
  const ready = new Promise((res) => { resolveReady = res; });
  let readyDone = false;

  function flushPendingForVariant(variant) {
    for (let i = pendingAttachments.length - 1; i >= 0; i--) {
      const req = pendingAttachments[i];
      const v = normalizeVariant(req.opts?.variant || req.d?.variant || req.d?.id);
      if (v === variant) {
        pendingAttachments.splice(i, 1);
        performAttach(req.d, req.opts);
      }
    }
  }

  function maybeResolveReady() {
    if (!readyDone && loadedFlags.celestial && loadedFlags.crimson) {
      readyDone = true;
      resolveReady({ celestial: true, crimson: true });
    }
  }

  function ensureManifest() {
    if (manifestPromise) return manifestPromise;
    manifestPromise = fetchManifest().then((m) => {
      if (!disposed) manifest = m;
      return manifest;
    });
    return manifestPromise;
  }

  function ensureVariantLoaded(variant) {
    const v = normalizeVariant(variant);
    if (disposed) return Promise.resolve(false);
    if (loadedFlags[v]) return Promise.resolve(true);
    if (variantPromises[v]) return variantPromises[v];
    ensureManifest();
    const p = loadVariantScene(v)
      .then((sc) => {
        if (disposed) {
          disposeObjectGraph(sc);
          return false;
        }
        primaryCache[v] = sc;
        loadedFlags[v] = true;
        flushPendingForVariant(v);
        maybeResolveReady();
        return true;
      })
      .catch((err) => {
        if (variantPromises[v] === p) variantPromises[v] = null;
        console.warn(`[dragon_rig] Failed to load ${DRAGON_GLB_CONFIGS[v].file}:`, err);
        return false;
      });
    variantPromises[v] = p;
    return p;
  }

  function ensureLoaded(variant = null) {
    if (disposed) return Promise.resolve({ celestial: false, crimson: false });
    if (variant != null) {
      return ensureVariantLoaded(variant).then(() => ({
        celestial: loadedFlags.celestial,
        crimson: loadedFlags.crimson,
      }));
    }
    return Promise.all([
      ensureManifest(),
      ensureVariantLoaded('celestial'),
      ensureVariantLoaded('crimson'),
    ]).then(() => {
      const res = { celestial: loadedFlags.celestial, crimson: loadedFlags.crimson };
      if (!readyDone) { readyDone = true; resolveReady(res); }
      return res;
    });
  }

  if (autoLoad) {
    ensureLoaded();
  }

  function isReady(variant) {
    if (variant == null) return loadedFlags.celestial && loadedFlags.crimson;
    return loadedFlags[normalizeVariant(variant)];
  }

  function attachToDragon(d, opts = {}) {
    if (disposed || !d || !d.root) return null;
    if (d.glbRig) {
      opts.onAttached?.(d.glbRig);
      return d.glbRig;
    }
    const variant = normalizeVariant(opts.variant || d.variant || d.id);
    if (loadedFlags[variant]) {
      return performAttach(d, opts);
    }
    // Avoid duplicate queueing for the same dragon
    if (!pendingAttachments.some((item) => item.d === d)) {
      pendingAttachments.push({ d, opts });
    }
    if (!opts.deferLoad) {
      ensureVariantLoaded(variant);
    }
    return null;
  }

  function getStats() {
    const velMeta = (manifest && manifest.dragons && manifest.dragons.velkhana) || FALLBACK_MANIFEST.dragons.velkhana;
    const redMeta = (manifest && manifest.dragons && manifest.dragons.red_dragon) || FALLBACK_MANIFEST.dragons.red_dragon;
    let totalBytes = 0;
    if (loadedFlags.celestial) totalBytes += velMeta.bytes || 0;
    if (loadedFlags.crimson) totalBytes += redMeta.bytes || 0;
    return {
      ready: loadedFlags.celestial && loadedFlags.crimson,
      loaded: {
        celestial: loadedFlags.celestial,
        crimson: loadedFlags.crimson,
      },
      totalBytes,
      activeControllers: activeControllers.size,
      models: {
        celestial: {
          file: DRAGON_GLB_CONFIGS.celestial.file,
          loaded: loadedFlags.celestial,
          bytes: velMeta.bytes || 0,
          tris: velMeta.tris || 0,
          joints: velMeta.joints || 0,
          wingspanM: Number(((velMeta.wingspan || 0) * DRAGON_GLB_CONFIGS.celestial.modelScale).toFixed(2)),
          lengthM: Number(((velMeta.length || 0) * DRAGON_GLB_CONFIGS.celestial.modelScale).toFixed(2)),
        },
        crimson: {
          file: DRAGON_GLB_CONFIGS.crimson.file,
          loaded: loadedFlags.crimson,
          bytes: redMeta.bytes || 0,
          tris: redMeta.tris || 0,
          joints: redMeta.joints || 0,
          wingspanM: Number(((redMeta.wingspan || 0) * DRAGON_GLB_CONFIGS.crimson.modelScale).toFixed(2)),
          lengthM: Number(((redMeta.length || 0) * DRAGON_GLB_CONFIGS.crimson.modelScale).toFixed(2)),
        },
      },
    };
  }

  function dispose() {
    if (disposed) return;
    disposed = true;
    pendingAttachments.length = 0;

    for (const ctrl of Array.from(activeControllers)) {
      ctrl.dispose();
    }
    activeControllers.clear();

    if (primaryCache.celestial) {
      disposeObjectGraph(primaryCache.celestial);
      primaryCache.celestial = null;
    }
    if (primaryCache.crimson) {
      disposeObjectGraph(primaryCache.crimson);
      primaryCache.crimson = null;
    }
    if (sharedParticleTex && typeof sharedParticleTex.dispose === 'function') {
      sharedParticleTex.dispose();
      sharedParticleTex = null;
    }
    if (sharedEnvMap && typeof sharedEnvMap.dispose === 'function') {
      sharedEnvMap.dispose();
      sharedEnvMap = null;
    }
  }

  return {
    ready,
    ensureLoaded,
    isReady,
    attachToDragon,
    getStats,
    dispose,
  };
}
