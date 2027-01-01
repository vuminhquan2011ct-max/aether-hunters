/* ============================================================================
 * AETHER HUNTERS — Genshin Impact Peak Gameplay & Open-World Exploration
 *   1. Elemental Reaction Engine (Hỏa / Băng / Lôi / Tinh Tú):
 *      - Melt (Tan Chảy), Overloaded (Quá Tải), Superconduct (Siêu Dẫn),
 *        Swirl (Khuếch Tán), & 3rd-Reaction Celestial Resonance
 *   2. Stylish Combat Combo Rank Meter (D -> C -> B -> A -> S -> SS -> SSS)
 *      with floating reaction callouts (hidden cleanly when idle -> 0 overlap)
 *   3. Open-World Exploration Loop (<= 10 DC peak, 0 unguarded pow, 0 NaN):
 *      - 12 Detailed 3D Treasure Chests (Common / Exquisite / Precious, hinged lid)
 *      - 10 Floating Rotating Aetherculus (Tinh Hạch Aether)
 *      - 3 Guiding Seelies (Tinh Linh Dẫn Đường) & Carved Seelie Courts
 *      - 6 Updraft Wind Currents (Luồng Gió Xoáy) lifting into Wind Gliding
 *      - Statue of the Seven (Tượng Thần Tinh Tú) passive healing & Lv 1..5 offerings
 * ============================================================================ */

export const ELEMENTS = {
  pyro:    { id: 'pyro',    label: 'Pyro',    icon: '🔥', color: 0xff6838, css: '#ff7a4a' },
  cryo:    { id: 'cryo',    label: 'Cryo',    icon: '❄️', color: 0x7ce8ff, css: '#8ceeff' },
  electro: { id: 'electro', label: 'Electro', icon: '⚡', color: 0xb878ff, css: '#c892ff' },
  aether:  { id: 'aether',  label: 'Aether',  icon: '✦',  color: 0xffe07a, css: '#ffe48a' },
};

const TAU = Math.PI * 2;
const AURA_DURATION = 6.5;
const SHRED_DURATION = 7.0;
const SHRED_MULT = 1.35;
const COMBO_DECAY_SEC = 4.8;
const UPDRAFT_RADIUS = 2.6;
const UPDRAFT_HEIGHT = 16.0;
const CHEST_INTERACT_R = 3.6;
const STATUE_HEAL_R = 4.5;
const STATUE_INTERACT_R = 4.8;
const OCULUS_COLLECT_R = 2.6;
const SEELIE_NUDGE_R = 7.0;
const MAX_STATUE_LVL = 5;
const OCULI_PER_STATUE_LVL = 2;

const MAX_RINGS = 16;
const MAX_PILLARS = 8;

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const lerp = (a, b, t) => a + (b - a) * t;
const smoothstep = (e0, e1, x) => {
  const t = clamp((x - e0) / (e1 - e0 || 1), 0, 1);
  return t * t * (3 - 2 * t);
};

/* ============================================================================
 * ANGLE/D3D11-SAFE CUSTOM SHADERS (ZERO EXPONENT CALLS, ZERO NaN!)
 * ============================================================================ */

const UPDRAFT_VERT = /* glsl */ `
  varying vec2 vUv;
  varying float vSeed;
  attribute float aSeed;
  void main() {
    vUv = uv;
    vSeed = aSeed;
    vec4 mvPos = modelViewMatrix * instanceMatrix * vec4(position, 1.0);
    gl_Position = projectionMatrix * mvPos;
  }
`;

const UPDRAFT_FRAG = /* glsl */ `
  uniform float uTime;
  varying vec2 vUv;
  varying float vSeed;
  void main() {
    float h = vUv.y;
    float edgeFade = smoothstep(0.0, 0.14, h) * (1.0 - smoothstep(0.76, 1.0, h));
    float angle = vUv.x * 6.2831853;
    float spiral1 = sin(angle * 3.0 - h * 14.0 + uTime * 5.2 + vSeed);
    float spiral2 = sin(angle * 5.0 - h * 22.0 + uTime * 7.6 - vSeed * 1.7);
    float ribbon1 = smoothstep(0.56, 0.96, spiral1);
    float ribbon2 = smoothstep(0.68, 0.98, spiral2) * 0.65;
    float gust = smoothstep(0.15, 0.85, sin((h * 3.5 - uTime * 2.1) * 6.2831853 + vSeed));
    float alpha = (0.055 + ribbon1 * 0.24 + ribbon2 * 0.16) * (0.68 + 0.32 * gust) * edgeFade;
    vec3 col = mix(vec3(0.46, 0.94, 1.0), vec3(0.92, 1.0, 0.98), ribbon1 * 0.72 + ribbon2 * 0.28);
    if (alpha < 0.008) discard;
    gl_FragColor = vec4(col, alpha * 0.82);
  }
`;

const RING_VERT = /* glsl */ `
  attribute vec4 aRingColor;
  attribute vec4 aRingParam;
  varying vec2 vLocal;
  varying vec4 vColor;
  varying vec4 vParam;
  void main() {
    vLocal = position.xz;
    vColor = aRingColor;
    vParam = aRingParam;
    vec4 mvPos = modelViewMatrix * instanceMatrix * vec4(position, 1.0);
    gl_Position = projectionMatrix * mvPos;
  }
`;

const RING_FRAG = /* glsl */ `
  varying vec2 vLocal;
  varying vec4 vColor;
  varying vec4 vParam;
  void main() {
    float r = length(vLocal);
    if (r > 1.0) discard;
    float prog = clamp(vParam.x, 0.0, 1.0);
    float inner = vParam.y;
    float outer = vParam.z;
    float band = smoothstep(inner, inner + 0.10, r) * (1.0 - smoothstep(outer - 0.12, outer, r));
    float coreEdge = smoothstep(outer - 0.18, outer - 0.06, r) * (1.0 - smoothstep(outer - 0.05, outer, r));
    float invP = 1.0 - prog;
    float fade = invP * invP;
    float alpha = (band * 0.68 + coreEdge * 0.55) * fade * vColor.a;
    vec3 col = mix(vColor.rgb, vec3(1.0, 0.98, 0.92), coreEdge * 0.62);
    if (alpha < 0.01) discard;
    gl_FragColor = vec4(col, alpha);
  }
`;

const PILLAR_VERT = /* glsl */ `
  attribute vec4 aPilColor;
  attribute float aPilProg;
  varying vec2 vUv;
  varying vec4 vColor;
  varying float vProg;
  void main() {
    vUv = uv;
    vColor = aPilColor;
    vProg = aPilProg;
    vec4 mvPos = modelViewMatrix * instanceMatrix * vec4(position, 1.0);
    gl_Position = projectionMatrix * mvPos;
  }
`;

const PILLAR_FRAG = /* glsl */ `
  varying vec2 vUv;
  varying vec4 vColor;
  varying float vProg;
  void main() {
    float h = vUv.y;
    float vFade = smoothstep(0.0, 0.10, h) * (1.0 - smoothstep(0.35, 1.0, h));
    float streak = 0.65 + 0.35 * sin(vUv.x * 25.13274 + h * 8.0);
    float invP = 1.0 - clamp(vProg, 0.0, 1.0);
    float alpha = vFade * streak * invP * invP * vColor.a;
    vec3 col = mix(vColor.rgb, vec3(1.0, 0.97, 0.88), (1.0 - h) * 0.45);
    if (alpha < 0.01) discard;
    gl_FragColor = vec4(col, alpha);
  }
`;

/* ============================================================================
 * MERGED SCULPTED GEOMETRY BUILDERS (VERTEX-COLORED, ZERO EXTERNAL DEPS)
 * ============================================================================ */

function mergeColoredParts(T, parts) {
  let totalVerts = 0;
  const prepped = [];
  const tmpV = new T.Vector3();
  const tmpN = new T.Vector3();
  const tmpQ = new T.Quaternion();
  const tmpS = new T.Vector3();
  const tmpE = new T.Euler();
  const mat4 = new T.Matrix4();
  const nMat = new T.Matrix3();
  const tmpC = new T.Color();

  for (let p = 0; p < parts.length; p++) {
    const part = parts[p];
    const g = part.geo.index ? part.geo.toNonIndexed() : part.geo;
    if (!g.attributes.normal) g.computeVertexNormals();
    const gp = g.attributes.position;
    if (!gp || gp.count <= 0) continue;
    totalVerts += gp.count;
    prepped.push({ part, g, owned: g !== part.geo });
  }

  const pos = new Float32Array(totalVerts * 3);
  const nor = new Float32Array(totalVerts * 3);
  const col = new Float32Array(totalVerts * 3);
  let off = 0;

  for (let p = 0; p < prepped.length; p++) {
    const { part, g, owned } = prepped[p];
    const gp = g.attributes.position;
    const gn = g.attributes.normal;
    const px = part.pos ? part.pos[0] : 0;
    const py = part.pos ? part.pos[1] : 0;
    const pz = part.pos ? part.pos[2] : 0;
    const rx = part.rot ? part.rot[0] : 0;
    const ry = part.rot ? part.rot[1] : 0;
    const rz = part.rot ? part.rot[2] : 0;
    const sx = part.scale ? part.scale[0] : 1;
    const sy = part.scale ? part.scale[1] : 1;
    const sz = part.scale ? part.scale[2] : 1;
    tmpV.set(px, py, pz);
    tmpE.set(rx, ry, rz);
    tmpQ.setFromEuler(tmpE);
    tmpS.set(sx, sy, sz);
    mat4.compose(tmpV, tmpQ, tmpS);
    nMat.getNormalMatrix(mat4);
    tmpC.setHex(part.hex != null ? part.hex : 0xffffff);

    for (let i = 0; i < gp.count; i++) {
      tmpV.fromBufferAttribute(gp, i).applyMatrix4(mat4);
      tmpN.fromBufferAttribute(gn, i).applyMatrix3(nMat);
      const nl = tmpN.length();
      if (nl > 1e-4) tmpN.divideScalar(nl);
      else tmpN.set(0, 1, 0);
      const o = (off + i) * 3;
      pos[o] = tmpV.x; pos[o + 1] = tmpV.y; pos[o + 2] = tmpV.z;
      nor[o] = tmpN.x; nor[o + 1] = tmpN.y; nor[o + 2] = tmpN.z;
      col[o] = tmpC.r; col[o + 1] = tmpC.g; col[o + 2] = tmpC.b;
    }
    off += gp.count;
    if (owned) g.dispose();
    part.geo.dispose();
  }

  const out = new T.BufferGeometry();
  out.setAttribute('position', new T.BufferAttribute(pos, 3));
  out.setAttribute('normal', new T.BufferAttribute(nor, 3));
  out.setAttribute('color', new T.BufferAttribute(col, 3));
  out.computeBoundingBox();
  out.computeBoundingSphere();
  return out;
}

function buildChestBaseGeometry(T) {
  const parts = [
    // Main chest body
    { geo: new T.BoxGeometry(0.96, 0.50, 0.64), pos: [0, 0.25, 0], hex: 0xc29872 },
    // Dark recessed interior rim
    { geo: new T.BoxGeometry(0.84, 0.08, 0.52), pos: [0, 0.48, 0], hex: 0x3b2c26 },
    // Sculpted gilded corner straps (4 vertical corner trims)
    { geo: new T.BoxGeometry(0.10, 0.52, 0.68), pos: [-0.45, 0.26, 0], hex: 0xf4d482 },
    { geo: new T.BoxGeometry(0.10, 0.52, 0.68), pos: [0.45, 0.26, 0], hex: 0xf4d482 },
    // Lower pedestal skirt trim
    { geo: new T.BoxGeometry(1.04, 0.09, 0.72), pos: [0, 0.045, 0], hex: 0x62504b },
    // Ornate front lockplate & diamond gem clasp
    { geo: new T.BoxGeometry(0.20, 0.24, 0.07), pos: [0, 0.36, 0.335], hex: 0xffe08a },
    { geo: new T.OctahedronGeometry(0.068, 0), pos: [0, 0.38, 0.385], scale: [1.0, 1.3, 0.6], hex: 0xffffff },
  ];
  return mergeColoredParts(T, parts);
}

function buildChestLidGeometry(T) {
  // Pivot lies cleanly at rear top hinge (0, 0, 0), lid extends forward along +Z (0..+0.64)!
  const archGeo = new T.CylinderGeometry(0.32, 0.32, 0.96, 10, 1, false, 0, Math.PI);
  archGeo.rotateZ(Math.PI / 2);
  archGeo.rotateX(-Math.PI / 2);
  const bandL = new T.CylinderGeometry(0.338, 0.338, 0.11, 10, 1, false, 0, Math.PI);
  bandL.rotateZ(Math.PI / 2);
  bandL.rotateX(-Math.PI / 2);
  const bandR = new T.CylinderGeometry(0.338, 0.338, 0.11, 10, 1, false, 0, Math.PI);
  bandR.rotateZ(Math.PI / 2);
  bandR.rotateX(-Math.PI / 2);
  const bandC = new T.CylinderGeometry(0.342, 0.342, 0.13, 10, 1, false, 0, Math.PI);
  bandC.rotateZ(Math.PI / 2);
  bandC.rotateX(-Math.PI / 2);

  const parts = [
    { geo: archGeo, pos: [0, 0.0, 0.32], hex: 0xcfa47c },
    { geo: bandL, pos: [-0.42, 0.0, 0.32], hex: 0xf6d888 },
    { geo: bandR, pos: [0.42, 0.0, 0.32], hex: 0xf6d888 },
    { geo: bandC, pos: [0, 0.0, 0.32], hex: 0xffe49c },
    // Front lip trim
    { geo: new T.BoxGeometry(1.00, 0.075, 0.08), pos: [0, 0.03, 0.635], hex: 0xf6d888 },
  ];
  return mergeColoredParts(T, parts);
}

function buildChestBeaconGeometry(T) {
  const parts = [
    // Slender vertical light beam
    { geo: new T.CylinderGeometry(0.06, 0.26, 2.35, 8, 1, true), pos: [0, 1.30, 0], hex: 0xffffff },
    // Floating rarity diamond star above chest
    { geo: new T.OctahedronGeometry(0.18, 0), pos: [0, 1.38, 0], scale: [0.75, 1.35, 0.75], hex: 0xffffff },
  ];
  return mergeColoredParts(T, parts);
}

function buildOculusStarGeometry(T) {
  const parts = [
    // Elongated faceted Aether crystal core
    { geo: new T.OctahedronGeometry(0.46, 0), pos: [0, 0, 0], scale: [0.78, 1.32, 0.78], hex: 0x7ef6ff },
    // Intersecting golden 4-point star shards
    { geo: new T.OctahedronGeometry(0.38, 0), pos: [0, 0, 0], rot: [0, Math.PI / 4, 0], scale: [1.28, 0.42, 1.28], hex: 0xffe68a },
    { geo: new T.OctahedronGeometry(0.24, 0), pos: [0, 0, 0], scale: [0.85, 0.85, 0.85], hex: 0xffffff },
  ];
  return mergeColoredParts(T, parts);
}

function buildSeelieSpiritGeometry(T) {
  const parts = [
    // Soft glowing teardrop spirit body
    { geo: new T.SphereGeometry(0.32, 12, 10), pos: [0, 0, 0], scale: [0.95, 1.12, 0.95], hex: 0x6ef8ff },
    // Cute wispy tail cone trailing underneath
    { geo: new T.ConeGeometry(0.24, 0.56, 10), pos: [0, -0.36, 0], rot: [Math.PI, 0, 0], hex: 0x48d8ff },
    // Luminous inner heart core
    { geo: new T.OctahedronGeometry(0.16, 0), pos: [0, 0.04, 0], hex: 0xeaffff },
    // Tiny floating spirit ears / wing wisps
    { geo: new T.ConeGeometry(0.10, 0.28, 6), pos: [-0.26, 0.14, -0.06], rot: [0, 0, 0.65], hex: 0xaefcff },
    { geo: new T.ConeGeometry(0.10, 0.28, 6), pos: [0.26, 0.14, -0.06], rot: [0, 0, -0.65], hex: 0xaefcff },
  ];
  return mergeColoredParts(T, parts);
}

function buildSeelieCourtGeometry(T) {
  const parts = [
    // Stepped stone lotus base
    { geo: new T.CylinderGeometry(0.68, 0.84, 0.26, 8), pos: [0, 0.13, 0], hex: 0x9aa6ba },
    // Fluted lantern pillar
    { geo: new T.CylinderGeometry(0.24, 0.34, 1.28, 8), pos: [0, 0.88, 0], hex: 0xc2ccd8 },
    // Carved stone lotus cradle petals
    { geo: new T.CylinderGeometry(0.54, 0.28, 0.30, 8), pos: [0, 1.62, 0], hex: 0xd6deea },
    // Golden trim collar
    { geo: new T.TorusGeometry(0.36, 0.045, 6, 16), pos: [0, 1.50, 0], rot: [Math.PI / 2, 0, 0], hex: 0xf2cf78 },
  ];
  return mergeColoredParts(T, parts);
}

/* ============================================================================
 * STATIC WORLD PLACEMENT TABLES (SCENIC, CLEAR OF BUILDINGS & DEEP WATER)
 * ============================================================================ */

const RARITY_CFG = {
  common: {
    label: 'Common Chest',
    tint: 0xd8a878,
    beacon: 0xffb84d,
    xp: 45,
    crystals: 2,
    atk: 0,
  },
  exquisite: {
    label: 'Exquisite Chest',
    tint: 0x76d4ee,
    beacon: 0x5eeeff,
    xp: 80,
    crystals: 4,
    atk: 0,
  },
  precious: {
    label: 'Precious Chest',
    tint: 0xf27868,
    beacon: 0xff6850,
    xp: 135,
    crystals: 7,
    atk: 2,
  },
};

const CHEST_SPECS = [
  // 5 Near-Village Scenic Chests (r = 18m..34m — immediately spotted!)
  { id: 'chest_plaza_se',    x: 13.8,  z: 12.2,  yaw: -2.4, rarity: 'common',    seelieIdx: -1 },
  { id: 'chest_well_sw',     x: -14.2, z: 13.8,  yaw: 2.3,  rarity: 'common',    seelieIdx: -1 },
  { id: 'chest_shrine_e',    x: 16.2,  z: -13.0, yaw: -0.9, rarity: 'exquisite', seelieIdx: -1 },
  { id: 'chest_ridge_nw',    x: -12.5, z: -28.0, yaw: 0.45, rarity: 'common',    seelieIdx: -1 },
  { id: 'chest_shrine_hill', x: 11.5,  z: -31.5, yaw: -0.4, rarity: 'exquisite', seelieIdx: -1 },
  // 4 Mid & Outer Overworld Scenic Chests (r = 42m..114m)
  { id: 'chest_lake_shore',  x: 6.5,   z: 42.0,  yaw: 3.1,  rarity: 'precious',  seelieIdx: -1 },
  { id: 'chest_east_knoll',  x: 68.0,  z: -42.0, yaw: -1.1, rarity: 'exquisite', seelieIdx: -1 },
  { id: 'chest_west_grove',  x: -76.0, z: -48.0, yaw: 0.85, rarity: 'exquisite', seelieIdx: -1 },
  { id: 'chest_meadow_peak', x: 96.0,  z: 62.0,  yaw: -2.2, rarity: 'precious',  seelieIdx: -1 },
  // 3 Seelie Court Precious Reward Chests (unlock when their paired Guiding Seelie arrives!)
  { id: 'chest_seelie_1',    x: -25.4, z: 33.0,  yaw: 2.4,  rarity: 'precious',  seelieIdx: 0 },
  { id: 'chest_seelie_2',    x: 37.5,  z: -33.2, yaw: -0.8, rarity: 'precious',  seelieIdx: 1 },
  { id: 'chest_seelie_3',    x: 57.6,  z: 27.0,  yaw: -2.0, rarity: 'precious',  seelieIdx: 2 },
];

const OCULUS_SPECS = [
  { id: 'oculus_torii',      x: 0.0,   z: -10.5, alt: 7.2 },
  { id: 'oculus_teahouse',   x: 17.5,  z: 4.0,   alt: 7.6 },
  { id: 'oculus_forge',      x: -18.5, z: -4.0,  alt: 6.8 },
  { id: 'oculus_pavilion',   x: 11.8,  z: -16.8, alt: 7.4 },
  { id: 'oculus_watchtower', x: -5.6,  z: -35.5, alt: 8.4 },
  { id: 'oculus_well',       x: -10.5, z: 9.5,   alt: 3.1 },
  { id: 'oculus_meadow_e',   x: 28.0,  z: 12.0,  alt: 4.8 },
  { id: 'oculus_pier_bluff', x: -28.0, z: 26.0,  alt: 4.2 },
  { id: 'oculus_hill_ne',    x: 44.0,  z: -24.0, alt: 6.4 },
  { id: 'oculus_grove_w',    x: -42.0, z: -18.0, alt: 5.4 },
];

const SEELIE_SPECS = [
  {
    id: 'seelie_1',
    waypoints: [
      { x: -14.0, z: 18.0 },
      { x: -18.0, z: 23.5 },
      { x: -21.2, z: 28.0 },
      { x: -24.0, z: 32.0 },
    ],
  },
  {
    id: 'seelie_2',
    waypoints: [
      { x: 22.0, z: -16.0 },
      { x: 27.0, z: -21.2 },
      { x: 31.8, z: -26.8 },
      { x: 36.0, z: -32.0 },
    ],
  },
  {
    id: 'seelie_3',
    waypoints: [
      { x: 34.0, z: 14.0 },
      { x: 41.5, z: 18.0 },
      { x: 49.0, z: 22.2 },
      { x: 56.0, z: 26.0 },
    ],
  },
];

const UPDRAFT_SPECS = [
  { id: 'updraft_torii',     x: 4.5,   z: -11.5 },
  { id: 'updraft_teahouse',  x: 13.2,  z: 6.2 },
  { id: 'updraft_tower',     x: -9.0,  z: -33.5 },
  { id: 'updraft_meadow_e',  x: 26.5,  z: 10.5 },
  { id: 'updraft_lakeside',  x: -25.5, z: 24.0 },
  { id: 'updraft_cliff_ne',  x: 42.0,  z: -22.5 },
];

const RANK_TIERS = [
  { rank: 'SSS', minHits: 28, minScore: 420, title: 'MYTHIC',      col: '#ffdf76', glow: 'rgba(255,142,68,.75)' },
  { rank: 'SS',  minHits: 20, minScore: 290, title: 'PEERLESS',    col: '#ffe48a', glow: 'rgba(255,198,82,.70)' },
  { rank: 'S',   minHits: 14, minScore: 195, title: 'SUPREME',     col: '#ffbe66', glow: 'rgba(255,172,72,.62)' },
  { rank: 'A',   minHits: 9,  minScore: 120, title: 'MASTER',      col: '#d29aff', glow: 'rgba(184,120,255,.60)' },
  { rank: 'B',   minHits: 5,  minScore: 65,  title: 'BLADEDANCER', col: '#7ceeff', glow: 'rgba(104,232,255,.55)' },
  { rank: 'C',   minHits: 2,  minScore: 24,  title: 'HUNTER',      col: '#8cf4a8', glow: 'rgba(122,238,158,.48)' },
  { rank: 'D',   minHits: 1,  minScore: 1,   title: 'INITIATE',    col: '#f2ead8', glow: 'rgba(232,212,162,.40)' },
];

const REACTION_META = {
  melt: {
    id: 'melt',
    label: '🔥 MELT',
    short: 'MELT x2.0',
    ringHex: 0xff6238,
    sparkHex: 0xffc864,
    css: '#ff8a54',
    scale: 4.8,
  },
  overloaded: {
    id: 'overloaded',
    label: '💥 OVERLOADED',
    short: 'OVERLOADED!',
    ringHex: 0xff5a2a,
    sparkHex: 0xc878ff,
    css: '#ff7068',
    scale: 6.0,
  },
  superconduct: {
    id: 'superconduct',
    label: '⚡ SUPERCONDUCT',
    short: 'SUPERCONDUCT (-35% DEF)',
    ringHex: 0x8ae8ff,
    sparkHex: 0xc488ff,
    css: '#9ceeff',
    scale: 5.4,
  },
  swirl: {
    id: 'swirl',
    label: '🌀 SWIRL',
    short: 'SWIRL!',
    ringHex: 0x5ef8d8,
    sparkHex: 0x9cf8ff,
    css: '#72ffe0',
    scale: 6.6,
  },
};

function computeComboTier(hits, score) {
  if (hits <= 0) return null;
  for (let i = 0; i < RANK_TIERS.length; i++) {
    const t = RANK_TIERS[i];
    if (hits >= t.minHits || score >= t.minScore) return t;
  }
  return RANK_TIERS[RANK_TIERS.length - 1];
}

/* ============================================================================
 * MAIN SYSTEM FACTORY
 * ============================================================================ */

export function createGenshinGameplay(ctx) {
  const {
    THREE: T,
    scene,
    P,
    G,
    groundY,
    WATER_Y = -1.2,
    statuePos: rawStatuePos,
    burst,
    addShake,
    addHitStop,
    toast,
    logMsg,
    addXp,
    spawnDmg,
    onAoEDamage,
    onExplorationChange,
  } = ctx || {};

  let disposed = false;
  let simTime = 0;
  let inReactionAoE = false;

  // Helpers with strict finiteness guarantees
  function safeGroundY(x, z) {
    if (typeof groundY === 'function') {
      const y = groundY(x, z);
      if (Number.isFinite(y)) return y;
    }
    return 0;
  }

  function safeBurst(x, y, z, n, hex, spd, up) {
    if (typeof burst !== 'function') return;
    const bx = Number.isFinite(x) ? x : 0;
    const by = Number.isFinite(y) ? y : 0;
    const bz = Number.isFinite(z) ? z : 0;
    const bn = Math.max(1, Math.round(Number.isFinite(n) ? n : 8));
    const bhex = Number.isFinite(hex) ? (hex >>> 0) : 0xffe07a;
    const bspd = Number.isFinite(spd) ? Math.max(0.1, spd) : 4.0;
    const bup = Number.isFinite(up) ? up : 1.5;
    burst(bx, by, bz, bn, bhex, bspd, bup);
  }

  function resolveDrySpot(x, z) {
    let gx = x;
    let gz = z;
    let gy = safeGroundY(gx, gz);
    if (gy <= WATER_Y + 0.35) {
      // Gently scan along nearby dry angles so no chest/court/updraft ever spawns underwater
      const baseDist = Math.hypot(x, z) || 20;
      const baseAng = Math.atan2(z, x);
      for (let step = 1; step <= 8; step++) {
        const rad = Math.max(14, baseDist - step * 3.5);
        for (let sgn = -1; sgn <= 1; sgn += 2) {
          const ang = baseAng + sgn * step * 0.22;
          const cx = Math.cos(ang) * rad;
          const cz = Math.sin(ang) * rad;
          const cy = safeGroundY(cx, cz);
          if (cy > WATER_Y + 0.35) {
            return { x: cx, y: cy, z: cz };
          }
        }
      }
      gy = Math.max(gy, WATER_Y + 0.45);
    }
    return { x: gx, y: gy, z: gz };
  }

  const statueAnchor = (() => {
    const sx = rawStatuePos && Number.isFinite(rawStatuePos.x) ? rawStatuePos.x : 4.4;
    const sz = rawStatuePos && Number.isFinite(rawStatuePos.z) ? rawStatuePos.z : -6.4;
    const sy = rawStatuePos && Number.isFinite(rawStatuePos.y) ? rawStatuePos.y : safeGroundY(sx, sz);
    return { x: sx, y: sy, z: sz };
  })();

  // Pre-allocated scratch math objects (ZERO per-frame GC allocations!)
  const _mat4 = new T.Matrix4();
  const _pos = new T.Vector3();
  const _quat = new T.Quaternion();
  const _scale = new T.Vector3();
  const _euler = new T.Euler();
  const _col = new T.Color();
  const _hitVec = new T.Vector3();

  // Root group in scene
  const root = new T.Group();
  root.name = 'genshinGameplayWorld';
  if (scene) scene.add(root);

  const ownedGeos = [];
  const ownedMats = [];
  function trackGeo(g) { ownedGeos.push(g); return g; }
  function trackMat(m) { ownedMats.push(m); return m; }

  /* --------------------------------------------------------------------------
   * A. ELEMENTAL REACTION ENGINE & COMBO RANK METER STATE
   * -------------------------------------------------------------------------- */
  const targetAuras = new WeakMap(); // targetObj -> { aura, auraUntil, shredUntil }
  let reactionsCount = 0;
  let comboHits = 0;
  let comboScore = 0;
  let comboDmg = 0;
  let comboDecayT = 0;
  let comboRank = '';
  let comboLastReaction = '';
  let reactionBannerT = 0;
  let lastComboRenderKey = '';

  /* --------------------------------------------------------------------------
   * B. OPEN-WORLD ENTITIES (12 Chests, 10 Aetherculus, 3 Seelies, 6 Updrafts)
   * -------------------------------------------------------------------------- */
  const chests = CHEST_SPECS.map((spec, idx) => {
    const spot = resolveDrySpot(spec.x, spec.z);
    return {
      idx,
      id: spec.id,
      x: spot.x,
      y: spot.y,
      z: spot.z,
      yaw: spec.yaw,
      rarity: spec.rarity,
      seelieIdx: spec.seelieIdx,
      locked: spec.seelieIdx >= 0,
      opened: false,
      openP: 0,
    };
  });

  const oculi = OCULUS_SPECS.map((spec, idx) => {
    const gy = Math.max(safeGroundY(spec.x, spec.z), WATER_Y + 0.5);
    return {
      idx,
      id: spec.id,
      x: spec.x,
      y: gy + spec.alt,
      baseY: gy + spec.alt,
      z: spec.z,
      collected: false,
      phase: idx * 0.72,
    };
  });

  const seelies = SEELIE_SPECS.map((spec, idx) => {
    const wps = spec.waypoints.map((wp) => resolveDrySpot(wp.x, wp.z));
    const court = wps[wps.length - 1];
    // Snap paired Seelie chest cleanly beside the court on dry ground
    const pairedChest = chests.find((c) => c.seelieIdx === idx);
    if (pairedChest) {
      const cSpot = resolveDrySpot(court.x + 1.55, court.z + 1.15);
      pairedChest.x = cSpot.x;
      pairedChest.y = cSpot.y;
      pairedChest.z = cSpot.z;
    }
    return {
      idx,
      id: spec.id,
      waypoints: wps,
      court,
      x: wps[0].x,
      y: wps[0].y + 1.45,
      z: wps[0].z,
      wpIdx: 0,
      moving: false,
      home: false,
      sparkT: 0.25 * idx,
      phase: idx * 2.1,
    };
  });

  const updrafts = UPDRAFT_SPECS.map((spec, idx) => {
    const spot = resolveDrySpot(spec.x, spec.z);
    return {
      idx,
      id: spec.id,
      x: spot.x,
      y: spot.y,
      z: spot.z,
      seed: idx * 1.93 + 0.5,
    };
  });

  let chestsOpened = 0;
  let oculiFound = 0;
  let oculiOffered = 0;
  let seeliesHome = 0;
  let statueLvl = 1;
  let statueHealMoteT = 0;

  /* --------------------------------------------------------------------------
   * C. INSTANCED 3D MESHES (TOTAL <= 10 DRAW CALLS PEAK!)
   * -------------------------------------------------------------------------- */
  // 1-3. Treasure Chests (Base, Hinged Lid, Rarity Beacon -> 3 DC)
  const chestMat = trackMat(new T.MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.52,
    metalness: 0.28,
  }));
  const chestBaseGeo = trackGeo(buildChestBaseGeometry(T));
  const chestBaseInst = new T.InstancedMesh(chestBaseGeo, chestMat, chests.length);
  chestBaseInst.name = 'genshinChestBases';
  chestBaseInst.frustumCulled = false;

  const chestLidGeo = trackGeo(buildChestLidGeometry(T));
  const chestLidInst = new T.InstancedMesh(chestLidGeo, chestMat, chests.length);
  chestLidInst.name = 'genshinChestLids';
  chestLidInst.frustumCulled = false;

  const chestBeaconGeo = trackGeo(buildChestBeaconGeometry(T));
  const chestBeaconMat = trackMat(new T.MeshBasicMaterial({
    color: 0xffffff,
    transparent: true,
    opacity: 0.52,
    blending: T.AdditiveBlending,
    depthWrite: false,
    side: T.DoubleSide,
  }));
  const chestBeaconInst = new T.InstancedMesh(chestBeaconGeo, chestBeaconMat, chests.length);
  chestBeaconInst.name = 'genshinChestBeacons';
  chestBeaconInst.frustumCulled = false;
  chestBeaconInst.renderOrder = 14;

  // Static chest base transforms & rarity colors (only lid/beacon animate!)
  for (let i = 0; i < chests.length; i++) {
    const c = chests[i];
    const rCfg = RARITY_CFG[c.rarity] || RARITY_CFG.common;
    _pos.set(c.x, c.y, c.z);
    _euler.set(0, c.yaw, 0);
    _quat.setFromEuler(_euler);
    _scale.set(1, 1, 1);
    _mat4.compose(_pos, _quat, _scale);
    chestBaseInst.setMatrixAt(i, _mat4);
    _col.setHex(rCfg.tint);
    chestBaseInst.setColorAt(i, _col);
    chestLidInst.setColorAt(i, _col);
    _col.setHex(c.locked ? 0x6ce8ff : rCfg.beacon);
    chestBeaconInst.setColorAt(i, _col);
  }
  chestBaseInst.instanceMatrix.needsUpdate = true;
  if (chestBaseInst.instanceColor) chestBaseInst.instanceColor.needsUpdate = true;
  if (chestLidInst.instanceColor) chestLidInst.instanceColor.needsUpdate = true;
  if (chestBeaconInst.instanceColor) chestBeaconInst.instanceColor.needsUpdate = true;
  root.add(chestBaseInst, chestLidInst, chestBeaconInst);

  // 4-5. 10 Floating Aetherculus (Star Core + Orbiting Ring -> 2 DC)
  const oculusCoreGeo = trackGeo(buildOculusStarGeometry(T));
  const oculusCoreMat = trackMat(new T.MeshBasicMaterial({
    vertexColors: true,
    transparent: true,
    opacity: 0.94,
  }));
  const oculusCoreInst = new T.InstancedMesh(oculusCoreGeo, oculusCoreMat, oculi.length);
  oculusCoreInst.name = 'genshinOculiCores';
  oculusCoreInst.frustumCulled = false;

  const oculusRingGeo = trackGeo(new T.TorusGeometry(0.68, 0.032, 6, 22));
  const oculusRingMat = trackMat(new T.MeshBasicMaterial({
    color: 0xffe88c,
    transparent: true,
    opacity: 0.85,
    blending: T.AdditiveBlending,
    depthWrite: false,
  }));
  const oculusRingInst = new T.InstancedMesh(oculusRingGeo, oculusRingMat, oculi.length);
  oculusRingInst.name = 'genshinOculiRings';
  oculusRingInst.frustumCulled = false;
  oculusRingInst.renderOrder = 15;
  root.add(oculusCoreInst, oculusRingInst);

  // 6-7. 3 Guiding Seelies & Carved Seelie Courts (2 DC)
  const seelieSpiritGeo = trackGeo(buildSeelieSpiritGeometry(T));
  const seelieSpiritMat = trackMat(new T.MeshBasicMaterial({
    vertexColors: true,
    transparent: true,
    opacity: 0.92,
    blending: T.AdditiveBlending,
    depthWrite: false,
  }));
  const seelieSpiritInst = new T.InstancedMesh(seelieSpiritGeo, seelieSpiritMat, seelies.length);
  seelieSpiritInst.name = 'genshinSeelies';
  seelieSpiritInst.frustumCulled = false;
  seelieSpiritInst.renderOrder = 15;

  const seelieCourtGeo = trackGeo(buildSeelieCourtGeometry(T));
  const seelieCourtMat = trackMat(new T.MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.65,
    metalness: 0.15,
  }));
  const seelieCourtInst = new T.InstancedMesh(seelieCourtGeo, seelieCourtMat, seelies.length);
  seelieCourtInst.name = 'genshinSeelieCourts';
  seelieCourtInst.frustumCulled = false;
  for (let i = 0; i < seelies.length; i++) {
    const ct = seelies[i].court;
    _pos.set(ct.x, ct.y, ct.z);
    _quat.identity();
    _scale.set(1, 1, 1);
    _mat4.compose(_pos, _quat, _scale);
    seelieCourtInst.setMatrixAt(i, _mat4);
    _col.setHex(0xb8c4d8);
    seelieCourtInst.setColorAt(i, _col);
  }
  seelieCourtInst.instanceMatrix.needsUpdate = true;
  if (seelieCourtInst.instanceColor) seelieCourtInst.instanceColor.needsUpdate = true;
  root.add(seelieSpiritInst, seelieCourtInst);

  // 8. 6 Updraft Wind Currents (1 DC custom ANGLE-safe swirling wind shader!)
  const updraftGeo = trackGeo(new T.CylinderGeometry(2.35, 1.55, UPDRAFT_HEIGHT, 20, 1, true));
  updraftGeo.translate(0, UPDRAFT_HEIGHT * 0.5, 0);
  const updraftSeeds = new Float32Array(updrafts.length);
  for (let i = 0; i < updrafts.length; i++) updraftSeeds[i] = updrafts[i].seed;
  updraftGeo.setAttribute('aSeed', new T.InstancedBufferAttribute(updraftSeeds, 1));
  const updraftMat = trackMat(new T.ShaderMaterial({
    uniforms: { uTime: { value: 0 } },
    vertexShader: UPDRAFT_VERT,
    fragmentShader: UPDRAFT_FRAG,
    transparent: true,
    blending: T.AdditiveBlending,
    depthWrite: false,
    side: T.DoubleSide,
  }));
  const updraftInst = new T.InstancedMesh(updraftGeo, updraftMat, updrafts.length);
  updraftInst.name = 'genshinUpdrafts';
  updraftInst.frustumCulled = false;
  updraftInst.renderOrder = 13;
  for (let i = 0; i < updrafts.length; i++) {
    const u = updrafts[i];
    _pos.set(u.x, u.y, u.z);
    _quat.identity();
    _scale.set(1, 1, 1);
    _mat4.compose(_pos, _quat, _scale);
    updraftInst.setMatrixAt(i, _mat4);
  }
  updraftInst.instanceMatrix.needsUpdate = true;
  root.add(updraftInst);

  // 9. Pooled Shockwave Rings (0 DC idle, 1 DC active!)
  const ringGeo = trackGeo(new T.PlaneGeometry(2, 2, 1, 1));
  ringGeo.rotateX(-Math.PI / 2); // Baked flat on XZ plane!
  const ringColorArr = new Float32Array(MAX_RINGS * 4);
  const ringParamArr = new Float32Array(MAX_RINGS * 4);
  const ringColorAttr = new T.InstancedBufferAttribute(ringColorArr, 4);
  const ringParamAttr = new T.InstancedBufferAttribute(ringParamArr, 4);
  ringGeo.setAttribute('aRingColor', ringColorAttr);
  ringGeo.setAttribute('aRingParam', ringParamAttr);
  const ringMat = trackMat(new T.ShaderMaterial({
    vertexShader: RING_VERT,
    fragmentShader: RING_FRAG,
    transparent: true,
    blending: T.AdditiveBlending,
    depthWrite: false,
    side: T.DoubleSide,
  }));
  const ringInst = new T.InstancedMesh(ringGeo, ringMat, MAX_RINGS);
  ringInst.name = 'genshinReactionRings';
  ringInst.frustumCulled = false;
  ringInst.visible = false;
  ringInst.count = 0;
  ringInst.renderOrder = 22;
  root.add(ringInst);

  const ringPool = [];
  for (let i = 0; i < MAX_RINGS; i++) {
    ringPool.push({
      active: false,
      x: 0, y: 0, z: 0,
      life: 0, maxLife: 0.6,
      s0: 0.6, s1: 5.5,
      r: 1, g: 1, b: 1, a: 0.9,
      inner: 0.45, outer: 0.98,
    });
  }
  let ringHead = 0;

  function spawnRing(x, y, z, hex, s0, s1, dur, inner = 0.48, alpha = 0.92) {
    if (disposed) return;
    const slot = ringPool[ringHead];
    ringHead = (ringHead + 1) % MAX_RINGS;
    _col.setHex(Number.isFinite(hex) ? hex : 0xffe07a);
    slot.active = true;
    slot.x = Number.isFinite(x) ? x : 0;
    slot.y = Number.isFinite(y) ? y : 0;
    slot.z = Number.isFinite(z) ? z : 0;
    slot.life = Math.max(0.08, dur || 0.55);
    slot.maxLife = slot.life;
    slot.s0 = Number.isFinite(s0) ? s0 : 0.6;
    slot.s1 = Number.isFinite(s1) ? s1 : 5.5;
    slot.r = _col.r; slot.g = _col.g; slot.b = _col.b; slot.a = alpha;
    slot.inner = inner;
    slot.outer = 0.98;
  }

  // 10. Pooled Vertical Flare Pillars (0 DC idle, 1 DC active!)
  const pillarGeo = trackGeo(new T.CylinderGeometry(0.95, 1.15, 1.0, 14, 1, true));
  pillarGeo.translate(0, 0.5, 0);
  const pilColorArr = new Float32Array(MAX_PILLARS * 4);
  const pilProgArr = new Float32Array(MAX_PILLARS);
  const pilColorAttr = new T.InstancedBufferAttribute(pilColorArr, 4);
  const pilProgAttr = new T.InstancedBufferAttribute(pilProgArr, 1);
  pillarGeo.setAttribute('aPilColor', pilColorAttr);
  pillarGeo.setAttribute('aPilProg', pilProgAttr);
  const pillarMat = trackMat(new T.ShaderMaterial({
    vertexShader: PILLAR_VERT,
    fragmentShader: PILLAR_FRAG,
    transparent: true,
    blending: T.AdditiveBlending,
    depthWrite: false,
    side: T.DoubleSide,
  }));
  const pillarInst = new T.InstancedMesh(pillarGeo, pillarMat, MAX_PILLARS);
  pillarInst.name = 'genshinImpactPillars';
  pillarInst.frustumCulled = false;
  pillarInst.visible = false;
  pillarInst.count = 0;
  pillarInst.renderOrder = 21;
  root.add(pillarInst);

  const pillarPool = [];
  for (let i = 0; i < MAX_PILLARS; i++) {
    pillarPool.push({
      active: false,
      x: 0, y: 0, z: 0,
      life: 0, maxLife: 0.45,
      rad0: 0.6, rad1: 2.2, height: 6.0,
      r: 1, g: 1, b: 1, a: 0.85,
    });
  }
  let pillarHead = 0;

  function spawnPillar(x, y, z, hex, rad0, rad1, height, dur, alpha = 0.78) {
    if (disposed) return;
    const slot = pillarPool[pillarHead];
    pillarHead = (pillarHead + 1) % MAX_PILLARS;
    _col.setHex(Number.isFinite(hex) ? hex : 0x7ce8ff);
    slot.active = true;
    slot.x = Number.isFinite(x) ? x : 0;
    slot.y = Number.isFinite(y) ? y : 0;
    slot.z = Number.isFinite(z) ? z : 0;
    slot.life = Math.max(0.08, dur || 0.42);
    slot.maxLife = slot.life;
    slot.rad0 = rad0;
    slot.rad1 = rad1;
    slot.height = height;
    slot.r = _col.r; slot.g = _col.g; slot.b = _col.b; slot.a = alpha;
  }

  /* --------------------------------------------------------------------------
   * D. SLEEK COMBAT COMBO RANK HUD & REACTION CALLOUT BANNER (HEADLESS-SAFE)
   * -------------------------------------------------------------------------- */
  let styleEl = null;
  let comboHudEl = null;
  let comboRankEl = null;
  let comboHitsEl = null;
  let comboTitleEl = null;
  let comboBarEl = null;
  let reactToastEl = null;

  function ensureCombatHudDOM() {
    if (typeof document === 'undefined' || !document.body) return false;
    if (comboHudEl) return true;

    styleEl = document.createElement('style');
    styleEl.id = 'genshinGameplayStyle';
    styleEl.textContent = `
      #genshinComboHud{
        position:fixed;right:18px;top:44%;transform:translateY(-50%) scale(.92);
        z-index:16;pointer-events:none;user-select:none;
        display:none;flex-direction:column;align-items:flex-end;gap:2px;
        padding:8px 14px 9px 18px;border-radius:10px;
        background:linear-gradient(120deg,rgba(14,20,38,.12) 0%,rgba(16,24,46,.76) 45%,rgba(18,26,50,.88) 100%);
        border-right:3px solid #ffe48a;
        backdrop-filter:blur(6px);
        box-shadow:0 4px 18px rgba(4,8,22,.46);
        opacity:0;transition:opacity .18s ease,transform .16s ease;
      }
      #genshinComboHud.show{display:flex;opacity:1;transform:translateY(-50%) scale(1)}
      #genshinComboHud.pop{transform:translateY(-50%) scale(1.07)}
      #genshinComboHud .gc-top{display:flex;align-items:baseline;gap:8px}
      #genshinComboHud .gc-rank{
        font-size:32px;font-weight:900;font-style:italic;line-height:1;letter-spacing:.04em;
        color:#ffe48a;text-shadow:0 2px 10px rgba(255,190,70,.68),0 1px 3px rgba(0,0,0,.95);
      }
      #genshinComboHud .gc-hits{
        font-size:13px;font-weight:800;letter-spacing:.10em;color:#f7f1e1;
        text-shadow:0 1px 3px rgba(0,0,0,.92);
      }
      #genshinComboHud .gc-sub{
        font-size:9.5px;font-weight:700;letter-spacing:.18em;color:#e8d4a2;
        text-shadow:0 1px 2px rgba(0,0,0,.92);
      }
      #genshinComboHud .gc-track{
        width:118px;height:3.5px;margin-top:3px;border-radius:3px;
        background:rgba(255,255,255,.16);overflow:hidden;
      }
      #genshinComboHud .gc-fill{
        height:100%;width:100%;border-radius:3px;
        background:linear-gradient(90deg,#70f0ff,#ffe48a);
        transition:width .06s linear;
      }
      #genshinReactionToast{
        position:fixed;right:18px;top:34%;transform:translateY(-50%) translateX(12px);
        z-index:17;pointer-events:none;user-select:none;
        display:none;align-items:center;gap:6px;
        padding:5px 14px;border-radius:999px;
        background:linear-gradient(90deg,rgba(14,22,42,.86),rgba(22,32,58,.90));
        border:1px solid rgba(255,224,136,.68);
        font-size:13px;font-weight:800;letter-spacing:.12em;color:#fff4d2;
        text-shadow:0 1px 4px rgba(0,0,0,.94);
        box-shadow:0 4px 16px rgba(4,8,24,.50),0 0 14px rgba(255,212,110,.28);
        opacity:0;transition:opacity .16s ease,transform .18s ease;
        white-space:nowrap;
      }
      #genshinReactionToast.show{display:inline-flex;opacity:1;transform:translateY(-50%) translateX(0)}
      body.at-title #genshinComboHud,body.at-title #genshinReactionToast,
      body.aw-cinema-mode #genshinComboHud,body.aw-cinema-mode #genshinReactionToast,
      body.aw-skill-cinema #genshinComboHud,body.aw-skill-cinema #genshinReactionToast{
        opacity:0!important;display:none!important;pointer-events:none!important;
      }
    `;
    document.head.appendChild(styleEl);

    comboHudEl = document.createElement('div');
    comboHudEl.id = 'genshinComboHud';
    comboHudEl.innerHTML =
      '<div class="gc-top"><span class="gc-rank">D</span><span class="gc-hits">1 HIT</span></div>' +
      '<div class="gc-sub">✦ INITIATE</div>' +
      '<div class="gc-track"><div class="gc-fill"></div></div>';
    document.body.appendChild(comboHudEl);
    comboRankEl = comboHudEl.querySelector('.gc-rank');
    comboHitsEl = comboHudEl.querySelector('.gc-hits');
    comboTitleEl = comboHudEl.querySelector('.gc-sub');
    comboBarEl = comboHudEl.querySelector('.gc-fill');

    reactToastEl = document.createElement('div');
    reactToastEl.id = 'genshinReactionToast';
    document.body.appendChild(reactToastEl);
    return true;
  }

  function showReactionBanner(text, accentCss) {
    reactionBannerT = 1.65;
    if (!ensureCombatHudDOM() || !reactToastEl) return;
    reactToastEl.textContent = text;
    reactToastEl.style.borderColor = accentCss || '#ffe48a';
    reactToastEl.style.color = accentCss || '#fff4d2';
    reactToastEl.classList.add('show');
  }

  function syncComboHudDOM(pulse = false) {
    if (!ensureCombatHudDOM() || !comboHudEl) return;
    const active = comboHits > 0 && comboDecayT > 0;
    if (!active) {
      if (lastComboRenderKey !== 'idle') {
        lastComboRenderKey = 'idle';
        comboHudEl.classList.remove('show', 'pop');
      }
      return;
    }
    const tier = computeComboTier(comboHits, comboScore) || RANK_TIERS[RANK_TIERS.length - 1];
    const key = tier.rank + '|' + comboHits + '|' + comboLastReaction;
    if (key !== lastComboRenderKey) {
      lastComboRenderKey = key;
      if (comboRankEl) {
        comboRankEl.textContent = tier.rank;
        comboRankEl.style.color = tier.col;
        comboRankEl.style.textShadow = '0 2px 12px ' + tier.glow + ', 0 1px 3px rgba(0,0,0,.95)';
      }
      if (comboHitsEl) comboHitsEl.textContent = comboHits + (comboHits === 1 ? ' HIT' : ' HITS');
      if (comboTitleEl) {
        comboTitleEl.textContent = comboLastReaction
          ? (comboLastReaction + ' · ' + tier.title)
          : ('✦ ' + tier.title);
      }
      comboHudEl.style.borderRightColor = tier.col;
    }
    if (comboBarEl) {
      const pct = clamp((comboDecayT / COMBO_DECAY_SEC) * 100, 0, 100).toFixed(1) + '%';
      comboBarEl.style.width = pct;
    }
    comboHudEl.classList.add('show');
    if (pulse) {
      comboHudEl.classList.add('pop');
      setTimeout(() => {
        if (comboHudEl && !disposed) comboHudEl.classList.remove('pop');
      }, 95);
    }
  }

  /* --------------------------------------------------------------------------
   * E. ELEMENTAL REACTION & COMBO API
   * -------------------------------------------------------------------------- */
  function getTargetShredMult(target) {
    if (!target || (typeof target !== 'object' && typeof target !== 'function')) return 1.0;
    const rec = targetAuras.get(target);
    return (rec && rec.shredUntil > simTime) ? SHRED_MULT : 1.0;
  }

  function applyElement(target, element, baseDmg, hitPos) {
    const elKey = ELEMENTS[element] ? element : 'aether';
    const dmg = Number.isFinite(baseDmg) ? Math.max(0, baseDmg) : 0;
    if (!target || (typeof target !== 'object' && typeof target !== 'function')) {
      return { bonusDmg: 0, reaction: null, mult: 1.0, shredMult: 1.0 };
    }

    let rec = targetAuras.get(target);
    if (!rec) {
      rec = { aura: null, auraUntil: 0, shredUntil: 0 };
      targetAuras.set(target, rec);
    }
    if (rec.aura && rec.auraUntil <= simTime) {
      rec.aura = null;
      rec.auraUntil = 0;
    }

    const posSrc = hitPos || target.pos || (P && P.pos);
    const hx = posSrc && Number.isFinite(posSrc.x) ? posSrc.x : 0;
    const hy = posSrc && Number.isFinite(posSrc.y) ? posSrc.y : 0;
    const hz = posSrc && Number.isFinite(posSrc.z) ? posSrc.z : 0;
    const prev = rec.aura;
    const pLvl = (P && Number.isFinite(P.lvl)) ? P.lvl : 1;

    let reaction = null;
    let bonusDmg = 0;
    let mult = 1.0;

    if (prev && prev !== elKey) {
      if ((prev === 'pyro' && elKey === 'cryo') || (prev === 'cryo' && elKey === 'pyro')) {
        reaction = 'melt';
        mult = 2.0;
        bonusDmg = dmg > 0 ? Math.max(1, Math.round(dmg * (mult - 1.0))) : 0;
      } else if ((prev === 'pyro' && elKey === 'electro') || (prev === 'electro' && elKey === 'pyro')) {
        reaction = 'overloaded';
        bonusDmg = Math.round(28 + pLvl * 4);
      } else if ((prev === 'cryo' && elKey === 'electro') || (prev === 'electro' && elKey === 'cryo')) {
        reaction = 'superconduct';
        bonusDmg = Math.round(22 + pLvl * 3);
        rec.shredUntil = simTime + SHRED_DURATION;
      } else if (elKey === 'aether' && (prev === 'pyro' || prev === 'cryo' || prev === 'electro')) {
        reaction = 'swirl';
        bonusDmg = Math.round(18 + pLvl * 2.5);
      }
    }

    if (!reaction) {
      // Prime elemental aura (pyro/cryo/electro stick for 6.5s)
      if (elKey !== 'aether') {
        rec.aura = elKey;
        rec.auraUntil = simTime + AURA_DURATION;
        safeBurst(hx, hy + 1.05, hz, 6, ELEMENTS[elKey].color, 3.2, 1.4);
      }
      return { bonusDmg: 0, reaction: null, mult: 1.0, shredMult: getTargetShredMult(target) };
    }

    // Consume primed aura on reaction detonation
    const swirledEl = prev;
    rec.aura = null;
    rec.auraUntil = 0;
    reactionsCount++;

    const meta = REACTION_META[reaction];
    const shredMult = getTargetShredMult(target);

    // 3D Shockwave VFX + 7-arg numeric particle bursts!
    spawnRing(hx, hy + 0.22, hz, meta.ringHex, 0.7, meta.scale, 0.56, 0.42, 0.96);
    if (reaction === 'melt' || reaction === 'overloaded') {
      spawnPillar(hx, hy, hz, meta.ringHex, 0.45, 1.85, 5.2, 0.36, 0.75);
    }
    safeBurst(hx, hy + 1.1, hz, 20, meta.ringHex, 7.5, 2.4);
    safeBurst(hx, hy + 1.2, hz, 12, meta.sparkHex, 6.0, 2.0);

    if (reaction === 'overloaded') {
      if (typeof addShake === 'function') addShake(0.32);
      if (!inReactionAoE && typeof onAoEDamage === 'function') {
        inReactionAoE = true;
        try {
          _hitVec.set(hx, hy, hz);
          onAoEDamage(_hitVec, 5.5, bonusDmg, 'overloaded');
        } finally {
          inReactionAoE = false;
        }
      }
    } else if (reaction === 'swirl') {
      const swirlColor = ELEMENTS[swirledEl] ? ELEMENTS[swirledEl].color : meta.ringHex;
      spawnRing(hx, hy + 0.55, hz, swirlColor, 1.0, 7.2, 0.62, 0.58, 0.88);
      if (!inReactionAoE && typeof onAoEDamage === 'function') {
        inReactionAoE = true;
        try {
          _hitVec.set(hx, hy, hz);
          onAoEDamage(_hitVec, 7.5, bonusDmg, 'swirl');
        } finally {
          inReactionAoE = false;
        }
      }
    } else if (reaction === 'melt') {
      if (typeof addHitStop === 'function') addHitStop(32);
    }

    if (typeof spawnDmg === 'function') {
      spawnDmg(hx, hy + 2.35, hz, bonusDmg, true, meta.short);
    }
    showReactionBanner(meta.label + (bonusDmg > 0 ? (' +' + bonusDmg) : ''), meta.css);
    comboLastReaction = meta.label;

    // Every 3rd reaction -> ✦ CỘNG HƯỞNG TINH TÚ (+22 Stamina & -1.5s active skill CDs!)
    if (reactionsCount % 3 === 0 && P) {
      const curSt = Number.isFinite(P.st) ? P.st : 0;
      P.st = Math.min(100, curSt + 22);
      if (Array.isArray(P.cd)) {
        for (let i = 2; i < P.cd.length; i++) {
          if (P.cd[i] > 0) P.cd[i] = Math.max(0, P.cd[i] - 1.5);
        }
      }
      if (P.pos) {
        spawnRing(P.pos.x, P.pos.y + 0.16, P.pos.z, 0xffe07a, 0.8, 5.0, 0.60, 0.55, 0.92);
        safeBurst(P.pos.x, P.pos.y + 1.15, P.pos.z, 24, 0xffe07a, 7.2, 2.2);
      }
      if (typeof toast === 'function') {
        toast('✦ ASTRAL RESONANCE! (+22 Stamina · -1.5s Cooldowns)');
      }
      if (typeof logMsg === 'function') {
        logMsg('✦ Astral Resonance: +22 Stamina & -1.5s skill cooldowns');
      }
    }

    return { bonusDmg, reaction, mult, shredMult };
  }

  function registerCombatHit(dmg, reactionName) {
    const safeDmg = Number.isFinite(dmg) ? Math.max(0, dmg) : 0;
    comboHits++;
    comboDmg += Math.round(safeDmg);
    comboScore += 10 + (reactionName ? 18 : 0) + Math.min(22, safeDmg * 0.12);
    comboDecayT = COMBO_DECAY_SEC;
    if (reactionName) {
      const rm = REACTION_META[reactionName];
      comboLastReaction = rm ? rm.label : String(reactionName);
    }
    const tier = computeComboTier(comboHits, comboScore);
    comboRank = tier ? tier.rank : 'D';
    syncComboHudDOM(true);
    return { comboHits, comboRank, comboDmg };
  }

  /* --------------------------------------------------------------------------
   * F. EXPLORATION INTERACTIONS (CHESTS, STATUE OF THE SEVEN, UPDRAFTS, PLUNGE)
   * -------------------------------------------------------------------------- */
  function findInteractableChest() {
    if (!P || !P.pos) return null;
    let best = null;
    let bestD = CHEST_INTERACT_R;
    for (let i = 0; i < chests.length; i++) {
      const c = chests[i];
      if (c.opened) continue;
      const d = Math.hypot(c.x - P.pos.x, c.z - P.pos.z);
      if (d < bestD && Math.abs(c.y - P.pos.y) < 3.2) {
        bestD = d;
        best = c;
      }
    }
    return best;
  }

  function isNearStatue(maxR) {
    if (!P || !P.pos) return false;
    const d = Math.hypot(statueAnchor.x - P.pos.x, statueAnchor.z - P.pos.z);
    return d <= maxR && Math.abs(statueAnchor.y - P.pos.y) < 4.5;
  }

  function openChest(c) {
    if (!c || c.opened) return false;
    if (c.locked) {
      if (typeof toast === 'function') {
        toast('✦ Guide the nearby Seelie back to its Court to unlock the Precious Chest!');
      }
      return true;
    }
    c.opened = true;
    chestsOpened++;
    const cfg = RARITY_CFG[c.rarity] || RARITY_CFG.common;

    if (G) G.crystals = (G.crystals || 0) + cfg.crystals;
    if (typeof addXp === 'function') addXp(cfg.xp);
    if (P) {
      const mhp = Number.isFinite(P.maxHp) ? P.maxHp : (Number.isFinite(P.mhp) ? P.mhp : 120);
      P.hp = Math.min(mhp, (Number.isFinite(P.hp) ? P.hp : 0) + 25);
      if (cfg.atk > 0) {
        P.atkBonus = (P.atkBonus || 0) + cfg.atk;
      }
      P.joyT = Math.max(P.joyT || 0, 1.4);
    }

    spawnRing(c.x, c.y + 0.18, c.z, cfg.beacon, 0.5, 4.4, 0.65, 0.45, 0.95);
    spawnPillar(c.x, c.y, c.z, cfg.beacon, 0.35, 1.25, 4.2, 0.45, 0.72);
    safeBurst(c.x, c.y + 0.85, c.z, 28, 0xffe07a, 6.8, 2.8);
    safeBurst(c.x, c.y + 0.95, c.z, 16, cfg.beacon, 5.4, 2.4);

    const atkTxt = cfg.atk > 0 ? (' · +' + cfg.atk + ' ATK') : '';
    const msg = '🎁 ' + cfg.label + '! +' + cfg.crystals + ' Aether · +' + cfg.xp + ' XP · +25 HP' + atkTxt;
    if (typeof toast === 'function') toast(msg);
    if (typeof logMsg === 'function') logMsg(msg + ' (' + chestsOpened + '/' + chests.length + ')');
    return true;
  }

  function interactStatue() {
    const availOculi = oculiFound - oculiOffered;
    if (statueLvl < MAX_STATUE_LVL && availOculi >= OCULI_PER_STATUE_LVL) {
      oculiOffered += OCULI_PER_STATUE_LVL;
      statueLvl++;
      if (P) {
        if (Number.isFinite(P.maxHp)) P.maxHp += 18;
        else if (Number.isFinite(P.mhp)) P.mhp += 18;
        const mhp = Number.isFinite(P.maxHp) ? P.maxHp : (Number.isFinite(P.mhp) ? P.mhp : 120);
        P.hp = mhp;
        P.st = 100;
        P.atkBonus = (P.atkBonus || 0) + 3;
        P.joyT = Math.max(P.joyT || 0, 2.4);
      }
      spawnRing(statueAnchor.x, statueAnchor.y + 0.22, statueAnchor.z, 0x7ce8ff, 1.0, 8.2, 0.85, 0.48, 0.98);
      spawnPillar(statueAnchor.x, statueAnchor.y, statueAnchor.z, 0xffe07a, 0.8, 2.8, 12.0, 0.72, 0.82);
      safeBurst(statueAnchor.x, statueAnchor.y + 1.8, statueAnchor.z, 36, 0xffe07a, 8.5, 3.0);
      safeBurst(statueAnchor.x, statueAnchor.y + 1.8, statueAnchor.z, 26, 0x7ce8ff, 7.2, 2.6);
      if (typeof addShake === 'function') addShake(0.28);
      const lvlMsg = '✦ STATUE OF THE SEVEN LV ' + statueLvl + '! (+18 Max HP · +3 ATK · Full Restore)';
      if (typeof toast === 'function') toast(lvlMsg);
      if (typeof logMsg === 'function') logMsg(lvlMsg);
      return true;
    }

    // Standard Statue Blessing (Full HP + Stamina restore)
    if (P) {
      const mhp = Number.isFinite(P.maxHp) ? P.maxHp : (Number.isFinite(P.mhp) ? P.mhp : 120);
      P.hp = mhp;
      P.st = 100;
    }
    spawnRing(statueAnchor.x, statueAnchor.y + 0.2, statueAnchor.z, 0x7cf8d8, 0.8, 5.2, 0.65, 0.55, 0.90);
    safeBurst(statueAnchor.x, statueAnchor.y + 1.4, statueAnchor.z, 20, 0x8ef8dc, 5.2, 2.2);
    const need = Math.max(0, OCULI_PER_STATUE_LVL - availOculi);
    const healMsg = statueLvl >= MAX_STATUE_LVL
      ? '✦ Statue Blessing (Max Lv 5) · HP & Stamina fully restored!'
      : ('✦ Statue Blessing · HP & Stamina fully restored! (' + need + ' more Aetherculus needed for Lv ' + (statueLvl + 1) + ')');
    if (typeof toast === 'function') toast(healMsg);
    if (typeof logMsg === 'function') logMsg(healMsg);
    return true;
  }

  function tryInteract() {
    if (disposed || !P || P.dead) return false;
    const nearChest = findInteractableChest();
    if (nearChest) return openChest(nearChest);
    if (isNearStatue(STATUE_INTERACT_R)) return interactStatue();
    return false;
  }

  function getNearbyPrompt() {
    if (disposed || !P || P.dead) return null;
    const nearChest = findInteractableChest();
    if (nearChest) {
      if (nearChest.locked) {
        return { text: 'Seelie Court · Guide the Seelie home to unlock Precious Chest', kind: 'chest' };
      }
      const cfg = RARITY_CFG[nearChest.rarity] || RARITY_CFG.common;
      return { text: 'Open ' + cfg.label, kind: 'chest' };
    }
    if (isNearStatue(STATUE_INTERACT_R)) {
      const avail = oculiFound - oculiOffered;
      if (statueLvl < MAX_STATUE_LVL && avail >= OCULI_PER_STATUE_LVL) {
        return { text: 'Offer 2 Aetherculi · Upgrade Statue to Lv ' + (statueLvl + 1), kind: 'statue' };
      }
      return { text: 'Statue of the Seven · Heal & Offer (Lv ' + statueLvl + ')', kind: 'statue' };
    }
    return null;
  }

  function getUpdraftForce(pos) {
    if (disposed || !pos || !Number.isFinite(pos.x) || !Number.isFinite(pos.z)) return 0;
    const py = Number.isFinite(pos.y) ? pos.y : 0;
    const r2 = UPDRAFT_RADIUS * UPDRAFT_RADIUS;
    for (let i = 0; i < updrafts.length; i++) {
      const u = updrafts[i];
      const dx = pos.x - u.x;
      const dz = pos.z - u.z;
      if (dx * dx + dz * dz > r2) continue;
      const relH = py - u.y;
      if (relH >= -0.6 && relH <= UPDRAFT_HEIGHT) {
        // Strong lift at low/mid altitude, smoothly tapering near top ceiling for silky hover!
        const hFrac = clamp(relH / UPDRAFT_HEIGHT, 0, 1);
        return lerp(11.5, 3.2, hFrac * hFrac);
      }
    }
    return 0;
  }

  function triggerPlungeImpact(pos) {
    if (disposed) return;
    const src = pos || (P && P.pos);
    const px = src && Number.isFinite(src.x) ? src.x : 0;
    const pz = src && Number.isFinite(src.z) ? src.z : 0;
    const py = src && Number.isFinite(src.y) ? src.y : safeGroundY(px, pz);

    // Blazing Genshin double-ring AoE shockwave + golden-cyan impact pillar + sparks!
    spawnRing(px, py + 0.16, pz, 0xffe07a, 0.9, 8.6, 0.68, 0.42, 0.98);
    spawnRing(px, py + 0.24, pz, 0x6ef4ff, 0.6, 6.4, 0.54, 0.55, 0.92);
    spawnPillar(px, py, pz, 0x7ce8ff, 0.85, 2.8, 7.5, 0.44, 0.82);
    safeBurst(px, py + 0.45, pz, 36, 0xffe07a, 11.2, 3.2);
    safeBurst(px, py + 0.55, pz, 26, 0x7ce8ff, 9.4, 2.6);
  }

  /* --------------------------------------------------------------------------
   * G. PROGRESS & QA HELPERS
   * -------------------------------------------------------------------------- */
  // Player HP, ATK, crystals and XP are already part of the adventure save.
  // Restore object states directly so loading never grants a second reward.
  function snapshot() {
    return {
      chests: chests.filter(c => c.opened).map(c => c.id),
      oculi: oculi.filter(o => o.collected).map(o => o.id),
      spirits: Object.fromEntries(seelies.map(s => [s.id,s.wpIdx - (s.moving ? 1 : 0)])),
      statueLvl,
    };
  }

  function validate(data) {
    const known = (ids, items) => Array.isArray(ids) && ids.length <= items.length &&
      new Set(ids).size === ids.length && ids.every(id => items.some(item => item.id === id));
    if (!known(data?.chests,chests) || !known(data?.oculi,oculi)) return false;
    if (!Number.isInteger(data.statueLvl) || data.statueLvl < 1 || data.statueLvl > MAX_STATUE_LVL ||
        (data.statueLvl-1)*OCULI_PER_STATUE_LVL > data.oculi.length) return false;
    return seelies.every(s => {
      const step = data.spirits?.[s.id];
      if (!Number.isInteger(step) || step < 0 || step >= s.waypoints.length) return false;
      return step === s.waypoints.length-1 ||
        !chests.some(c => c.seelieIdx === s.idx && data.chests.includes(c.id));
    });
  }

  function restore(data) {
    if (disposed || !validate(data)) return false;
    chestsOpened = data.chests.length;
    oculiFound = data.oculi.length;
    statueLvl = data.statueLvl;
    oculiOffered = (statueLvl-1)*OCULI_PER_STATUE_LVL;
    seeliesHome = 0;
    for (const s of seelies) {
      s.wpIdx = data.spirits[s.id];
      s.moving = false;
      s.home = s.wpIdx === s.waypoints.length-1;
      if (s.home) seeliesHome++;
      const wp = s.waypoints[s.wpIdx];
      s.x = wp.x; s.z = wp.z; s.y = wp.y + (s.home ? 1.82 : s.wpIdx ? 1.55 : 1.45);
      seelieCourtInst.setColorAt(s.idx, _col.setHex(s.home ? 0x88f8ff : 0xb8c4d8));
    }
    seelieCourtInst.instanceColor.needsUpdate = true;
    for (const chest of chests) {
      chest.opened = data.chests.includes(chest.id);
      chest.openP = chest.opened ? 1 : 0;
      chest.locked = chest.seelieIdx >= 0 && !seelies[chest.seelieIdx].home;
    }
    for (const o of oculi) o.collected = data.oculi.includes(o.id);
    update(0,simTime);
    return true;
  }

  function getProgress() {
    return {
      chestsOpened,
      chestsTotal: chests.length,
      oculiFound,
      oculiTotal: oculi.length,
      seeliesHome,
      seeliesTotal: seelies.length,
      statueLvl,
      comboHits,
      comboRank,
      reactionsCount,
    };
  }

  function getNearestChest() {
    const px = P && P.pos && Number.isFinite(P.pos.x) ? P.pos.x : 0;
    const pz = P && P.pos && Number.isFinite(P.pos.z) ? P.pos.z : 0;
    let bestUnlocked = null;
    let bestUnlockedD = Infinity;
    let bestAny = null;
    let bestAnyD = Infinity;
    for (let i = 0; i < chests.length; i++) {
      const c = chests[i];
      if (c.opened) continue;
      const d = Math.hypot(c.x - px, c.z - pz);
      if (d < bestAnyD) { bestAnyD = d; bestAny = c; }
      if (!c.locked && d < bestUnlockedD) { bestUnlockedD = d; bestUnlocked = c; }
    }
    const pick = bestUnlocked || bestAny;
    if (!pick) return null;
    const dist = pick === bestUnlocked ? bestUnlockedD : bestAnyD;
    return {
      id: pick.id,
      x: pick.x,
      y: pick.y,
      z: pick.z,
      dist,
      rarity: pick.rarity,
      locked: pick.locked,
      opened: pick.opened,
    };
  }

  function getNearestOculus() {
    const px = P && P.pos && Number.isFinite(P.pos.x) ? P.pos.x : 0;
    const pz = P && P.pos && Number.isFinite(P.pos.z) ? P.pos.z : 0;
    let best = null;
    let bestD = Infinity;
    for (let i = 0; i < oculi.length; i++) {
      const o = oculi[i];
      if (o.collected) continue;
      const d = Math.hypot(o.x - px, o.z - pz);
      if (d < bestD) { bestD = d; best = o; }
    }
    if (!best) return null;
    return { id: best.id, x: best.x, y: best.y, z: best.z, dist: bestD };
  }

  function getStats() {
    let visibleMeshes = 0;
    let drawCalls = 0;
    let naNCount = 0;
    root.traverse((obj) => {
      if (obj.isInstancedMesh && obj.visible && obj.count > 0) {
        visibleMeshes++;
        drawCalls++;
        const arr = obj.instanceMatrix.array;
        const lim = Math.min(arr.length, obj.count * 16);
        for (let i = 0; i < lim; i++) {
          if (!Number.isFinite(arr[i])) naNCount++;
        }
      }
    });
    return { visibleMeshes, drawCalls, naNCount };
  }

  /* --------------------------------------------------------------------------
   * H. PER-FRAME UPDATE (ZERO GC ALLOCATIONS!)
   * -------------------------------------------------------------------------- */
  function update(rawDt, tArg) {
    if (disposed) return;
    const dt = Number.isFinite(rawDt) && rawDt > 0 ? clamp(rawDt, 0.0001, 0.05) : 0;
    simTime += dt;
    const t = Number.isFinite(tArg) ? tArg : simTime;

    // 1. Update combo decay timer & reaction banner fade
    if (comboDecayT > 0 && dt > 0) {
      comboDecayT = Math.max(0, comboDecayT - dt);
      if (comboDecayT <= 0) {
        comboHits = 0;
        comboScore = 0;
        comboDmg = 0;
        comboRank = '';
        comboLastReaction = '';
      }
      syncComboHudDOM(false);
    }
    if (reactionBannerT > 0 && dt > 0) {
      reactionBannerT = Math.max(0, reactionBannerT - dt);
      if (reactionBannerT <= 0 && reactToastEl) {
        reactToastEl.classList.remove('show');
      }
    }

    // 2. Animate 12 Treasure Chests (hinged lid flip + bobbing rarity beacon)
    let beaconCount = 0;
    for (let i = 0; i < chests.length; i++) {
      const c = chests[i];
      if (c.opened && c.openP < 1) {
        c.openP = Math.min(1, c.openP + dt * 3.8);
      }
      const openEase = smoothstep(0, 1, c.openP);
      const lidPitch = -1.85 * openEase;
      // Rear hinge offset in chest local space is (0, 0.50, -0.32) rotated by c.yaw
      const sinY = Math.sin(c.yaw);
      const cosY = Math.cos(c.yaw);
      const hingeX = c.x - sinY * 0.32;
      const hingeY = c.y + 0.50;
      const hingeZ = c.z - cosY * 0.32;
      _pos.set(hingeX, hingeY, hingeZ);
      _euler.set(lidPitch, c.yaw, 0, 'YXZ');
      _quat.setFromEuler(_euler);
      _scale.set(1, 1, 1);
      _mat4.compose(_pos, _quat, _scale);
      chestLidInst.setMatrixAt(i, _mat4);

      if (!c.opened) {
        const bob = Math.sin(t * 2.6 + i * 0.9) * 0.14;
        const pulse = 0.88 + 0.16 * Math.sin(t * 3.4 + i);
        _pos.set(c.x, c.y + 0.45 + bob, c.z);
        _euler.set(0, t * 1.4 + i, 0);
        _quat.setFromEuler(_euler);
        _scale.set(pulse, 1.0 + bob * 0.15, pulse);
        _mat4.compose(_pos, _quat, _scale);
        chestBeaconInst.setMatrixAt(beaconCount, _mat4);
        const rCfg = RARITY_CFG[c.rarity] || RARITY_CFG.common;
        _col.setHex(c.locked ? 0x62e8ff : rCfg.beacon);
        chestBeaconInst.setColorAt(beaconCount, _col);
        beaconCount++;
      }
    }
    chestLidInst.instanceMatrix.needsUpdate = true;
    chestBeaconInst.count = beaconCount;
    chestBeaconInst.visible = beaconCount > 0;
    if (beaconCount > 0) {
      chestBeaconInst.instanceMatrix.needsUpdate = true;
      if (chestBeaconInst.instanceColor) chestBeaconInst.instanceColor.needsUpdate = true;
    }

    // 3. Animate & Auto-Collect 10 Floating Aetherculus
    let oculusActive = 0;
    const hasPlayer = dt > 0 && !!(P && P.pos && !P.dead);
    const px = hasPlayer ? P.pos.x : 0;
    const py = hasPlayer ? P.pos.y + 1.0 : 0;
    const pz = hasPlayer ? P.pos.z : 0;

    for (let i = 0; i < oculi.length; i++) {
      const o = oculi[i];
      if (o.collected) continue;
      o.y = o.baseY + Math.sin(t * 2.2 + o.phase) * 0.28;

      if (hasPlayer) {
        const dx = o.x - px;
        const dy = o.y - py;
        const dz = o.z - pz;
        if (dx * dx + dy * dy + dz * dz <= OCULUS_COLLECT_R * OCULUS_COLLECT_R) {
          o.collected = true;
          oculiFound++;
          if (P) {
            if (Number.isFinite(P.maxHp)) P.maxHp += 10;
            else if (Number.isFinite(P.mhp)) P.mhp += 10;
            const mhp = Number.isFinite(P.maxHp) ? P.maxHp : (Number.isFinite(P.mhp) ? P.mhp : 120);
            P.hp = Math.min(mhp, (Number.isFinite(P.hp) ? P.hp : 0) + 10);
            P.joyT = Math.max(P.joyT || 0, 1.6);
          }
          if (G) G.crystals = (G.crystals || 0) + 2;
          if (typeof addXp === 'function') addXp(55);
          spawnRing(o.x, o.y, o.z, 0x7ce8ff, 0.5, 4.6, 0.58, 0.48, 0.96);
          safeBurst(o.x, o.y, o.z, 26, 0x7ce8ff, 6.8, 2.2);
          safeBurst(o.x, o.y, o.z, 16, 0xffe07a, 5.4, 2.0);
          const msg = '✦ COLLECTED AETHERCULUS (' + oculiFound + '/' + oculi.length + ') · +10 Max HP · +55 XP!';
          onExplorationChange?.();
          if (typeof toast === 'function') toast(msg);
          if (typeof logMsg === 'function') logMsg(msg);
          continue;
        }
      }

      _pos.set(o.x, o.y, o.z);
      _euler.set(Math.sin(t * 1.4 + o.phase) * 0.16, t * 1.85 + o.phase, 0);
      _quat.setFromEuler(_euler);
      const sc = 0.95 + 0.08 * Math.sin(t * 3.1 + o.phase);
      _scale.set(sc, sc, sc);
      _mat4.compose(_pos, _quat, _scale);
      oculusCoreInst.setMatrixAt(oculusActive, _mat4);

      _euler.set(0.62 + Math.sin(t * 1.2 + o.phase) * 0.25, -t * 2.4 + o.phase, 0.45);
      _quat.setFromEuler(_euler);
      _scale.set(1, 1, 1);
      _mat4.compose(_pos, _quat, _scale);
      oculusRingInst.setMatrixAt(oculusActive, _mat4);
      oculusActive++;
    }
    oculusCoreInst.count = oculusActive;
    oculusRingInst.count = oculusActive;
    oculusCoreInst.visible = oculusActive > 0;
    oculusRingInst.visible = oculusActive > 0;
    if (oculusActive > 0) {
      oculusCoreInst.instanceMatrix.needsUpdate = true;
      oculusRingInst.instanceMatrix.needsUpdate = true;
    }

    // 4. Animate & Advance 3 Guiding Seelies toward their Stone Seelie Courts
    let courtColorsDirty = false;
    for (let i = 0; i < seelies.length; i++) {
      const s = seelies[i];
      if (!s.home) {
        if (!s.moving && hasPlayer) {
          const dP = Math.hypot(s.x - P.pos.x, s.z - P.pos.z);
          if (dP <= SEELIE_NUDGE_R) {
            if (s.wpIdx < s.waypoints.length - 1) {
              s.wpIdx++;
              s.moving = true;
              safeBurst(s.x, s.y, s.z, 12, 0x6ef8ff, 4.2, 1.8);
              if (s.wpIdx === 1 && typeof toast === 'function') {
                toast('✦ Guiding Seelie is leading the way to its Court!');
              }
            }
          }
        }
        if (s.moving && dt > 0) {
          const targetWp = s.waypoints[s.wpIdx];
          const isFinal = s.wpIdx === s.waypoints.length - 1;
          const tx = targetWp.x;
          const tz = targetWp.z;
          const ty = isFinal ? (targetWp.y + 1.82) : (targetWp.y + 1.55);
          const dx = tx - s.x;
          const dy = ty - s.y;
          const dz = tz - s.z;
          const dist = Math.hypot(dx, dy, dz);
          const step = 7.4 * dt;
          if (dist <= step + 0.08) {
            s.x = tx; s.y = ty; s.z = tz;
            s.moving = false;
            if (isFinal) {
              s.home = true;
              seeliesHome++;
              _col.setHex(0x88f8ff);
              seelieCourtInst.setColorAt(i, _col);
              courtColorsDirty = true;
              // Unlock paired Precious Chest!
              const rewardChest = chests.find((c) => c.seelieIdx === i);
              if (rewardChest) {
                rewardChest.locked = false;
                spawnRing(rewardChest.x, rewardChest.y + 0.2, rewardChest.z, 0xff6850, 0.5, 4.2, 0.72, 0.45, 0.96);
              }
              if (typeof addXp === 'function') addXp(45);
              spawnRing(s.x, s.y - 0.6, s.z, 0x6ef8ff, 0.6, 5.4, 0.72, 0.45, 0.96);
              safeBurst(s.x, s.y + 0.2, s.z, 26, 0x6ef8ff, 6.2, 2.4);
              safeBurst(s.x, s.y + 0.2, s.z, 18, 0xffe07a, 5.2, 2.2);
              const sMsg = '✦ SEELIE RETURNED TO COURT (' + seeliesHome + '/' + seelies.length + ') · PRECIOUS CHEST UNLOCKED!';
              if (typeof toast === 'function') toast(sMsg);
              if (typeof logMsg === 'function') logMsg(sMsg);
            }
            onExplorationChange?.();
          } else {
            s.x += (dx / dist) * step;
            s.y += (dy / dist) * step;
            s.z += (dz / dist) * step;
          }
          s.sparkT -= dt;
          if (s.sparkT <= 0) {
            s.sparkT = 0.16;
            safeBurst(s.x, s.y, s.z, 3, 0x7ef8ff, 1.8, 0.8);
          }
        }
      }

      const bob = s.home
        ? Math.sin(t * 2.8 + s.phase) * 0.08
        : Math.sin(t * 3.4 + s.phase) * 0.22;
      const swirlX = s.home ? 0 : Math.cos(t * 2.1 + s.phase) * 0.18;
      const swirlZ = s.home ? 0 : Math.sin(t * 2.1 + s.phase) * 0.18;
      _pos.set(s.x + swirlX, s.y + bob, s.z + swirlZ);
      _euler.set(0, t * 2.2 + s.phase, Math.sin(t * 3.0 + s.phase) * 0.12);
      _quat.setFromEuler(_euler);
      const sc = s.home ? 0.78 : (0.95 + 0.08 * Math.sin(t * 4.2 + s.phase));
      _scale.set(sc, sc, sc);
      _mat4.compose(_pos, _quat, _scale);
      seelieSpiritInst.setMatrixAt(i, _mat4);
    }
    seelieSpiritInst.instanceMatrix.needsUpdate = true;
    if (courtColorsDirty && seelieCourtInst.instanceColor) {
      seelieCourtInst.instanceColor.needsUpdate = true;
    }

    // 5. Update 6 Updraft Wind Currents shader time
    updraftMat.uniforms.uTime.value = t;

    // 6. Passive Statue of the Seven Healing Aura (within 4.5m!)
    if (hasPlayer && isNearStatue(STATUE_HEAL_R) && dt > 0) {
      const mhp = Number.isFinite(P.maxHp) ? P.maxHp : (Number.isFinite(P.mhp) ? P.mhp : 120);
      const needsHeal = (P.hp < mhp - 0.1) || (P.st < 99.5);
      if (P.hp < mhp) P.hp = Math.min(mhp, P.hp + 16.0 * dt);
      if (P.st < 100) P.st = Math.min(100, P.st + 24.0 * dt);
      statueHealMoteT -= dt;
      if (statueHealMoteT <= 0) {
        statueHealMoteT = needsHeal ? 0.36 : 0.75;
        safeBurst(P.pos.x, P.pos.y + 0.85, P.pos.z, needsHeal ? 5 : 2, 0x7ef8cc, 2.2, 1.9);
      }
    }

    // 7. Step Pooled Shockwave Rings (0 DC when idle!)
    let activeRings = 0;
    for (let i = 0; i < MAX_RINGS; i++) {
      const r = ringPool[i];
      if (!r.active) continue;
      r.life -= dt;
      if (r.life <= 0) { r.active = false; continue; }
      const prog = clamp(1 - r.life / r.maxLife, 0, 1);
      const ease = 1 - (1 - prog) * (1 - prog) * (1 - prog);
      const sc = lerp(r.s0, r.s1, ease);
      _pos.set(r.x, r.y, r.z);
      _quat.identity();
      _scale.set(sc, 1, sc);
      _mat4.compose(_pos, _quat, _scale);
      ringInst.setMatrixAt(activeRings, _mat4);
      const o4 = activeRings * 4;
      ringColorArr[o4] = r.r; ringColorArr[o4 + 1] = r.g; ringColorArr[o4 + 2] = r.b; ringColorArr[o4 + 3] = r.a;
      ringParamArr[o4] = prog; ringParamArr[o4 + 1] = r.inner; ringParamArr[o4 + 2] = r.outer; ringParamArr[o4 + 3] = 0;
      activeRings++;
    }
    ringInst.count = activeRings;
    ringInst.visible = activeRings > 0;
    if (activeRings > 0) {
      ringInst.instanceMatrix.needsUpdate = true;
      ringColorAttr.needsUpdate = true;
      ringParamAttr.needsUpdate = true;
    }

    // 8. Step Pooled Impact Pillars (0 DC when idle!)
    let activePillars = 0;
    for (let i = 0; i < MAX_PILLARS; i++) {
      const pl = pillarPool[i];
      if (!pl.active) continue;
      pl.life -= dt;
      if (pl.life <= 0) { pl.active = false; continue; }
      const prog = clamp(1 - pl.life / pl.maxLife, 0, 1);
      const ease = 1 - (1 - prog) * (1 - prog);
      const rad = lerp(pl.rad0, pl.rad1, ease);
      _pos.set(pl.x, pl.y, pl.z);
      _quat.identity();
      _scale.set(rad, pl.height, rad);
      _mat4.compose(_pos, _quat, _scale);
      pillarInst.setMatrixAt(activePillars, _mat4);
      const o4 = activePillars * 4;
      pilColorArr[o4] = pl.r; pilColorArr[o4 + 1] = pl.g; pilColorArr[o4 + 2] = pl.b; pilColorArr[o4 + 3] = pl.a;
      pilProgArr[activePillars] = prog;
      activePillars++;
    }
    pillarInst.count = activePillars;
    pillarInst.visible = activePillars > 0;
    if (activePillars > 0) {
      pillarInst.instanceMatrix.needsUpdate = true;
      pilColorAttr.needsUpdate = true;
      pilProgAttr.needsUpdate = true;
    }
  }

  // Run one initial zero-dt matrix placement so all chests/oculi/seelies are ready on frame 0
  update(0, 0);

  /* --------------------------------------------------------------------------
   * I. CLEAN DISPOSE (ZERO SCENE CHILDREN OR DOM NODES LEFT BEHIND!)
   * -------------------------------------------------------------------------- */
  function dispose() {
    if (disposed) return;
    disposed = true;
    if (root.parent) root.parent.remove(root);
    for (let i = 0; i < ownedGeos.length; i++) {
      try { ownedGeos[i].dispose(); } catch (_) {}
    }
    for (let i = 0; i < ownedMats.length; i++) {
      try { ownedMats[i].dispose(); } catch (_) {}
    }
    ownedGeos.length = 0;
    ownedMats.length = 0;
    if (comboHudEl && comboHudEl.parentNode) comboHudEl.parentNode.removeChild(comboHudEl);
    if (reactToastEl && reactToastEl.parentNode) reactToastEl.parentNode.removeChild(reactToastEl);
    if (styleEl && styleEl.parentNode) styleEl.parentNode.removeChild(styleEl);
    comboHudEl = comboRankEl = comboHitsEl = comboTitleEl = comboBarEl = reactToastEl = styleEl = null;
  }

  return {
    applyElement,
    getTargetShredMult,
    registerCombatHit,
    tryInteract,
    getNearbyPrompt,
    getUpdraftForce,
    triggerPlungeImpact,
    getProgress,
    snapshot, validate, restore,
    getNearestChest,
    getNearestOculus,
    getStats,
    update,
    dispose,
  };
}
