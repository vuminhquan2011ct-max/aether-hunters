/* ===== HIGH-DETAIL 3D ANIME HUMAN CAST, COMPANION AI & FLOATING UI SYSTEM =====
 * Self-contained ES module for Aether Hunters open-world anime RPG (`src/world/npcs.js`).
 *
 * Owns:
 *  - High-Detail 3D Anime Human Character Builder (6 distinct body archetypes:
 *    Female, Young Girl, Athletic Swordsman, Muscular Blacksmith, Wise Elder, Energetic Kid)
 *  - Per-character 512x512 Procedural Anime Face CanvasTextures (SRGBColorSpace,
 *    receiveShadow = false, multi-hue jewel irises, double/star specular highlights,
 *    winged eyelashes, rosy blush, scars/band-aid/wisdom lines, live blinking & lip-sync)
 *  - Sculpted Multi-Layered 3D Anime Hairstyles (curved diamond-ribbon locks with
 *    angel-ring specular highlights — zero primitive cones!)
 *  - 11 Tailored Anime Characters with Signature 3D Outfits & Props:
 *      1. ayaka   — Shrine Maiden Ayaka (Shrine Maiden + sacred Gohei wand)
 *      2. renji   — Master Blacksmith Renji (Master Blacksmith + glowing War-Hammer & hot billet)
 *      3. sora    — Alchemist Sora (Alchemist Girl + beret/goggles, potion belt & elixir flask)
 *      4. haku    — Companion Haku (Silver-Moonlight Swordsman + active AI Companion!)
 *      5. elder   — Village Elder Genkei (Village Elder + braided beard & Dragon-Head Staff)
 *      6. takeshi — Captain Takeshi (Armored Guard + red-tasseled Yari spear)
 *      7. mei     — Tea Master Mei (Tea House Keeper + tea tray, pot & hanami dango)
 *      8. hana    — Flower Girl Hana (Strolling Flower Girl + woven blossom basket)
 *      9. ken     — Fisherman Ken (Straw-hat Fisherman + bamboo rod, line & bobber)
 *     10. haru    — Young Haru (Energetic Village Kid running happily along the plaza)
 *     11. daiki   — Woodcutter Daiki (Forester + strapped firewood bundle & felling axe)
 *  - World-Space Projected Floating Nameplates (<18m), Quest/Shop Badges (`!`, `?`, `shop`),
 *    and Interactive `[E] Talk to <Name>` Prompt (<3.2m).
 */

const TAU = Math.PI * 2;
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const lerp = (a, b, t) => a + (b - a) * t;
const damp = (a, b, k, dt) => a + (b - a) * (1 - Math.exp(-k * dt));
const smoothstep = (e0, e1, x) => {
  const span = e1 - e0;
  const t = Math.abs(span) < 1e-6 ? (x >= e1 ? 1 : 0) : clamp((x - e0) / span, 0, 1);
  return t * t * (3 - 2 * t);
};
const smoothstep5 = (x) => {
  const t = clamp(x, 0, 1);
  return t * t * t * (t * (t * 6 - 15) + 10);
};
const dashEnvelopeC2 = (u) => {
  const c = clamp(u, 0, 1);
  return smoothstep5(c / 0.24) * (1 - smoothstep5((c - 0.56) / 0.44));
};
const angDiff = (a, b) => {
  let d = (b - a) % TAU;
  if (d > Math.PI) d -= TAU;
  if (d < -Math.PI) d += TAU;
  return d;
};

function swingCurve(p) {
  const c = clamp(p, 0, 1);
  if (c < 0.24) {
    const k = c / 0.24;
    return -k * k * (3 - 2 * k);
  }
  if (c < 0.54) {
    const k = (c - 0.24) / 0.30;
    return -1 + 2.2 * (1 - Math.pow(1 - k, 3));
  }
  const k = (c - 0.54) / 0.46;
  return 1.2 * (1 - k) * (1 - k);
}

/* ===== STRICT GEOMETRY HYGIENE (0 NaNs, 0 Zero/Bad Normals, Valid Bounds) ===== */
function sanitizeGeo(geo) {
  if (!geo || !geo.attributes || !geo.attributes.position) return geo;
  const p = geo.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i);
    const y = p.getY(i);
    const z = p.getZ(i);
    if (!Number.isFinite(x) || !Number.isFinite(y) || !Number.isFinite(z)) {
      p.setXYZ(i, 0, 0, 0);
    }
  }
  p.needsUpdate = true;
  if (!geo.attributes.normal) {
    geo.computeVertexNormals();
  }
  const n = geo.attributes.normal;
  if (n) {
    for (let i = 0; i < n.count; i++) {
      const nx = n.getX(i);
      const ny = n.getY(i);
      const nz = n.getZ(i);
      const len = Math.hypot(nx, ny, nz);
      if (!Number.isFinite(len) || len < 1e-4) {
        const py = p.getY(i);
        n.setXYZ(i, 0, py < 0 ? -1 : 1, 0);
      } else if (Math.abs(len - 1) > 1e-3) {
        n.setXYZ(i, nx / len, ny / len, nz / len);
      }
    }
    n.needsUpdate = true;
  }
  const uv = geo.attributes.uv;
  if (uv) {
    for (let i = 0; i < uv.count; i++) {
      const u = uv.getX(i);
      const v = uv.getY(i);
      if (!Number.isFinite(u) || !Number.isFinite(v)) {
        uv.setXY(i, 0.5, 0.5);
      }
    }
    uv.needsUpdate = true;
  }
  geo.computeBoundingBox();
  geo.computeBoundingSphere();
  return geo;
}

/* ===== NPC ID ALIASES & CAST DEFINITIONS ===== */
import { ease, updateCompanionPose } from './human_motion.js';
import { createLimbIK } from './limb_ik.js';
import { createWaterGlass, poseDrink } from './drink_motion.js';

export const NPC_ID_ALIASES = {
  genkei: 'elder',
  village_elder: 'elder',
  elder_genkei: 'elder',
  guard: 'takeshi',
  watchman: 'takeshi',
  teakeeper: 'mei',
  tea_keeper: 'mei',
  teaKeeper: 'mei',
  flower_girl: 'hana',
  flowerGirl: 'hana',
  fisherman: 'ken',
  fisher: 'ken',
  boy: 'haru',
  kid: 'haru',
  lumberjack: 'daiki',
  woodcutter: 'daiki',
  smith: 'renji',
  blacksmith: 'renji',
  alchemist: 'sora',
  shrine_maiden: 'ayaka',
  miko: 'ayaka'
};

export function normalizeNPCId(rawId) {
  if (!rawId) return '';
  if (typeof rawId === 'object' && rawId.id) return String(rawId.id);
  const s = String(rawId).trim();
  if (NPC_ID_ALIASES[s]) return NPC_ID_ALIASES[s];
  const low = s.toLowerCase();
  if (NPC_ID_ALIASES[low]) return NPC_ID_ALIASES[low];
  return low;
}

export const NPC_CAST_DEFS = [
  {
    id: 'ayaka',
    name: 'Shrine Maiden Ayaka',
    shortName: 'Ayaka',
    title: 'Shrine Maiden of Sakura Shrine',
    role: 'story',
    isMainCast: true,
    bodyType: 'female',
    height: 1.65,
    minimapColor: '#ff9ec7',
    defaultSpot: { x: 4.8, z: -12.6, rotY: -0.35 },
    skinHex: 0xf4dad0,
    skinCss: '#f5dcd2',
    skinShadeCss: '#e5a29b',
    blushAlpha: 0.34,
    lipTint: 'rgba(232,96,126,0.58)',
    hairHex: 0x1a172e,
    hairSubHex: 0x332d58,
    hairEmissive: 0x0b081c,
    hairStyle: 'hime',
    eyeDark: '#230d4e',
    eyeMain: '#8446ff',
    eyeGlow: '#ffb2df',
    starEye: true,
    defaultExpr: 'smile',
    outfit: {
      primary: 0xede8f0,
      secondary: 0xcc2440,
      accent: 0xeec466,
      dark: 0x261526,
      shoe: 0xc9243f,
      sock: 0xeeeaf0
    }
  },
  {
    id: 'renji',
    name: 'Master Blacksmith Renji',
    shortName: 'Renji',
    title: 'Legendary Blacksmith',
    role: 'story',
    isMainCast: true,
    bodyType: 'muscular',
    height: 1.82,
    minimapColor: '#ff9648',
    defaultSpot: { x: -16.8, z: -4.2, rotY: 1.35 },
    skinHex: 0xe4b89c,
    skinCss: '#e5ba9e',
    skinShadeCss: '#c68468',
    blushAlpha: 0.14,
    hairHex: 0x282634,
    hairSubHex: 0xbac2d4,
    hairEmissive: 0x0e0c18,
    hairStyle: 'smith',
    eyeDark: '#4a1b04',
    eyeMain: '#e07418',
    eyeGlow: '#ffe082',
    mark: 'stubble',
    defaultExpr: 'determined',
    outfit: {
      primary: 0x24283a,
      secondary: 0x6a3822,
      accent: 0xe8a852,
      dark: 0x1b1a24,
      shoe: 0x2a1f1a,
      sock: 0xe2d9cc
    }
  },
  {
    id: 'sora',
    name: 'Alchemist Sora',
    shortName: 'Sora',
    title: 'Alchemist & Merchant',
    role: 'shop',
    isMainCast: true,
    isShop: true,
    bodyType: 'girl',
    height: 1.60,
    minimapColor: '#52f2b8',
    defaultSpot: { x: 15.8, z: 3.8, rotY: -1.45 },
    skinHex: 0xf5dcd0,
    skinCss: '#f6ddd1',
    skinShadeCss: '#e5a29b',
    blushAlpha: 0.36,
    lipTint: 'rgba(238,108,136,0.54)',
    hairHex: 0xe0a434,
    hairSubHex: 0xf8d474,
    hairEmissive: 0x301b04,
    hairStyle: 'twintail',
    eyeDark: '#053e2c',
    eyeMain: '#12be82',
    eyeGlow: '#9effde',
    starEye: true,
    defaultExpr: 'smile',
    outfit: {
      primary: 0x1b5c4d,
      secondary: 0x862142,
      accent: 0xeec466,
      dark: 0x261f32,
      shoe: 0x4c2b22,
      sock: 0x221e30
    }
  },
  {
    id: 'haku',
    name: 'Swordsman Haku',
    shortName: 'Haku',
    title: 'Silver Swordsman · Shadow Hunter',
    role: 'companion',
    isMainCast: true,
    bodyType: 'swordsman',
    height: 1.79,
    minimapColor: '#8e84ff',
    defaultSpot: { x: 0.0, z: -152.0, rotY: 0.0 },
    skinHex: 0xf0d6ca,
    skinCss: '#f1d7cb',
    skinShadeCss: '#d9a49c',
    blushAlpha: 0.12,
    hairHex: 0xc8d4ea,
    hairSubHex: 0xe4ecfa,
    hairEmissive: 0x1a2444,
    hairStyle: 'wolftail',
    eyeDark: '#12225e',
    eyeMain: '#3098ff',
    eyeGlow: '#b2f4ff',
    starEye: true,
    mark: 'scar',
    defaultExpr: 'serious',
    outfit: {
      primary: 0x1b2348,
      secondary: 0xd0dcf5,
      accent: 0x705ce4,
      dark: 0x1b1e32,
      shoe: 0x16192a,
      sock: 0xd2dcf0
    }
  },
  {
    id: 'elder',
    name: 'Village Elder Genkei',
    shortName: 'Genkei',
    title: 'Elder of Sakura Village',
    role: 'story',
    isMainCast: true,
    bodyType: 'elder',
    height: 1.68,
    minimapColor: '#ffd77a',
    defaultSpot: { x: -18.5, z: -20.5, rotY: 0.58 },
    skinHex: 0xe8cab6,
    skinCss: '#e9cbb7',
    skinShadeCss: '#cb9882',
    blushAlpha: 0.12,
    hairHex: 0xd8e0ee,
    hairSubHex: 0xedf2fa,
    hairEmissive: 0x1c2234,
    hairStyle: 'elder',
    eyeDark: '#422a0a',
    eyeMain: '#c28a22',
    eyeGlow: '#ffe694',
    mark: 'elder',
    defaultExpr: 'neutral',
    outfit: {
      primary: 0x1b2646,
      secondary: 0x862134,
      accent: 0xeac264,
      dark: 0x181e32,
      shoe: 0x261e22,
      sock: 0xeae5dc
    }
  },
  {
    id: 'takeshi',
    name: 'Captain Takeshi',
    shortName: 'Takeshi',
    title: 'Patrol Captain',
    role: 'villager',
    isMainCast: false,
    bodyType: 'swordsman',
    height: 1.78,
    minimapColor: '#7ce8a0',
    defaultSpot: { x: -5.6, z: -28.5, rotY: 3.1 },
    skinHex: 0xe8c4ae,
    skinCss: '#e9c5af',
    skinShadeCss: '#cc967e',
    blushAlpha: 0.14,
    hairHex: 0x362220,
    hairSubHex: 0x583a34,
    hairEmissive: 0x120908,
    hairStyle: 'guard',
    eyeDark: '#361a0e',
    eyeMain: '#b25e2c',
    eyeGlow: '#ffca92',
    defaultExpr: 'determined',
    outfit: {
      primary: 0x84202c,
      secondary: 0x24304c,
      accent: 0xeac264,
      dark: 0x1c2134,
      shoe: 0x221b1e,
      sock: 0xd2cabd
    }
  },
  {
    id: 'mei',
    name: 'Tea Master Mei',
    shortName: 'Mei',
    title: 'Sakura Teahouse',
    role: 'villager',
    isMainCast: false,
    bodyType: 'female',
    height: 1.64,
    minimapColor: '#7ce8a0',
    defaultSpot: { x: 18.2, z: 6.4, rotY: -1.9 },
    skinHex: 0xf4dad0,
    skinCss: '#f5dbd1',
    skinShadeCss: '#e5a29b',
    blushAlpha: 0.30,
    lipTint: 'rgba(226,96,126,0.54)',
    hairHex: 0x42232d,
    hairSubHex: 0x6a3b49,
    hairEmissive: 0x16090e,
    hairStyle: 'bun',
    eyeDark: '#441824',
    eyeMain: '#be506e',
    eyeGlow: '#ffbad0',
    defaultExpr: 'smile',
    outfit: {
      primary: 0xe684a8,
      secondary: 0xeee9e2,
      accent: 0x488e62,
      dark: 0x662540,
      shoe: 0x862e44,
      sock: 0xeeeae8
    }
  },
  {
    id: 'hana',
    name: 'Flower Girl Hana',
    shortName: 'Hana',
    title: 'Village Florist',
    role: 'villager',
    isMainCast: false,
    bodyType: 'female',
    height: 1.63,
    minimapColor: '#7ce8a0',
    defaultSpot: { x: 9.5, z: 8.5, rotY: -0.8 },
    patrolSpeed: 1.52,
    skinHex: 0xf5ddd3,
    skinCss: '#f6ded4',
    skinShadeCss: '#e5a29b',
    blushAlpha: 0.32,
    lipTint: 'rgba(238,104,148,0.52)',
    hairHex: 0x683a4d,
    hairSubHex: 0x965872,
    hairEmissive: 0x1c0c16,
    hairStyle: 'braid',
    eyeDark: '#36164c',
    eyeMain: '#9e54d2',
    eyeGlow: '#f0c0ff',
    starEye: true,
    defaultExpr: 'smile',
    outfit: {
      primary: 0xdca0cc,
      secondary: 0xae6cc0,
      accent: 0xf26492,
      dark: 0x562a52,
      shoe: 0xbe4e7c,
      sock: 0xeeeaf0
    }
  },
  {
    id: 'ken',
    name: 'Fisherman Ken',
    shortName: 'Ken',
    title: 'Lakeside Keeper',
    role: 'villager',
    isMainCast: false,
    bodyType: 'swordsman',
    height: 1.75,
    minimapColor: '#7ce8a0',
    defaultSpot: { x: 11.2, z: 46.5, rotY: 0.25 },
    skinHex: 0xe2bc9c,
    skinCss: '#e3bd9d',
    skinShadeCss: '#c28d6c',
    blushAlpha: 0.16,
    hairHex: 0x223246,
    hairSubHex: 0x3a5472,
    hairEmissive: 0x0a1220,
    hairStyle: 'fisher',
    eyeDark: '#0c3042',
    eyeMain: '#2092b4',
    eyeGlow: '#96eeff',
    defaultExpr: 'smile',
    outfit: {
      primary: 0x245874,
      secondary: 0xdcd3bc,
      accent: 0xd29442,
      dark: 0x1b3042,
      shoe: 0x9e7d4c,
      sock: 0xded6c2
    }
  },
  {
    id: 'haru',
    vrmPath: 'models/npcs/haru.vrm',
    vrmScale: 1.18,
    name: 'Young Haru',
    shortName: 'Haru',
    title: 'Sakura Village Kid',
    role: 'villager',
    isMainCast: false,
    bodyType: 'kid',
    height: 1.36,
    minimapColor: '#7ce8a0',
    defaultSpot: { x: -4.5, z: 6.2, rotY: 0.9 },
    patrolSpeed: 2.85,
    skinHex: 0xf3d7c6,
    skinCss: '#f4d8c7',
    skinShadeCss: '#e2a392',
    blushAlpha: 0.34,
    hairHex: 0x623724,
    hairSubHex: 0x885136,
    hairEmissive: 0x180c06,
    hairStyle: 'kid',
    eyeDark: '#362006',
    eyeMain: '#ce801e',
    eyeGlow: '#ffe88e',
    mark: 'bandaid',
    defaultExpr: 'smile',
    outfit: {
      primary: 0x287ec0,
      secondary: 0xf2d66e,
      accent: 0xef5446,
      dark: 0x1f3554,
      shoe: 0xcf4638,
      sock: 0xeeeaf0
    }
  },
  {
    id: 'daiki',
    name: 'Woodcutter Daiki',
    shortName: 'Daiki',
    title: 'Forest Woodsman',
    role: 'villager',
    isMainCast: false,
    bodyType: 'muscular',
    height: 1.80,
    minimapColor: '#7ce8a0',
    defaultSpot: { x: -25.5, z: 14.5, rotY: 2.15 },
    skinHex: 0xe0b494,
    skinCss: '#e1b595',
    skinShadeCss: '#c08666',
    blushAlpha: 0.16,
    hairHex: 0x34261c,
    hairSubHex: 0x544032,
    hairEmissive: 0x120a06,
    hairStyle: 'woodcutter',
    eyeDark: '#203210',
    eyeMain: '#5e9632',
    eyeGlow: '#c0f084',
    defaultExpr: 'smile',
    outfit: {
      primary: 0x345c38,
      secondary: 0x74482a,
      accent: 0xcf9844,
      dark: 0x242c22,
      shoe: 0x382416,
      sock: 0xd6ccb8
    }
  },
  {
    id: 'guildmaster',
    name: 'Guildmaster Aurel',
    shortName: 'Aurel',
    title: 'Starlight Merchant Guildmaster',
    role: 'villager',
    isMainCast: false,
    bodyType: 'swordsman',
    height: 1.86,
    minimapColor: '#7ce8a0',
    defaultSpot: { x: 46, z: 280, rotY: 0.98 },
    skinHex: 0xecc8ae,
    skinCss: '#edc9af',
    skinShadeCss: '#cf9a7e',
    blushAlpha: 0.12,
    hairHex: 0xc8a05a,
    hairSubHex: 0xe8c07c,
    hairEmissive: 0x2a1c08,
    hairStyle: 'smith',
    eyeDark: '#2a1c06',
    eyeMain: '#d08c28',
    eyeGlow: '#ffe0a0',
    defaultExpr: 'determined',
    outfit: {
      primary: 0x24304c,
      secondary: 0x8a5a2c,
      accent: 0xf0c76a,
      dark: 0x18202f,
      shoe: 0x2a2018,
      sock: 0xd8d0c0
    }
  },
  {
    id: 'portmerchant',
    name: 'Merchant Lyra',
    shortName: 'Lyra',
    title: 'Starlight Port Trader',
    role: 'villager',
    isMainCast: false,
    bodyType: 'female',
    height: 1.63,
    minimapColor: '#7ce8a0',
    defaultSpot: { x: 58, z: 286, rotY: -1.89 },
    skinHex: 0xf6dccc,
    skinCss: '#f7ddd0',
    skinShadeCss: '#e6a898',
    blushAlpha: 0.30,
    lipTint: 'rgba(232,110,128,0.5)',
    hairHex: 0x4a2c3a,
    hairSubHex: 0x744a5c,
    hairEmissive: 0x160a10,
    hairStyle: 'bun',
    eyeDark: '#3a1420',
    eyeMain: '#3fb4a8',
    eyeGlow: '#b4fff2',
    defaultExpr: 'smile',
    outfit: {
      primary: 0x2f8f9d,
      secondary: 0xf4ecdc,
      accent: 0xf0c76a,
      dark: 0x1e3c44,
      shoe: 0x3c2a20,
      sock: 0xf0e8dc
    }
  }
];

/* ===== BODY ARCHETYPE DIMENSIONS (EXACT GROUNDED SOLE AT Y = 0) ===== */
const BODY_SPECS = {
  female: {
    headVariant: 'female',
    headScale: 0.98,
    thighLen: 0.41,
    shinLen: 0.40,
    soleH: 0.062,
    legOffY: -0.032,
    hipSep: 0.082,
    pelvisRTop: 0.125,
    pelvisRBot: 0.142,
    waistR: 0.097,
    spineH: 0.165,
    chestRTop: 0.146,
    chestRBot: 0.108,
    chestH: 0.255,
    bust: true,
    shX: 0.168,
    shY: 0.215,
    upArmLen: 0.245,
    foreArmLen: 0.23,
    armR: 0.038,
    thighR: 0.062,
    calfR: 0.046
  },
  girl: {
    headVariant: 'girl',
    headScale: 1.03,
    thighLen: 0.385,
    shinLen: 0.375,
    soleH: 0.062,
    legOffY: -0.030,
    hipSep: 0.078,
    pelvisRTop: 0.118,
    pelvisRBot: 0.134,
    waistR: 0.092,
    spineH: 0.155,
    chestRTop: 0.138,
    chestRBot: 0.102,
    chestH: 0.24,
    bust: true,
    shX: 0.158,
    shY: 0.205,
    upArmLen: 0.23,
    foreArmLen: 0.215,
    armR: 0.036,
    thighR: 0.058,
    calfR: 0.044
  },
  swordsman: {
    headVariant: 'male',
    headScale: 1.0,
    thighLen: 0.455,
    shinLen: 0.445,
    soleH: 0.068,
    legOffY: -0.038,
    hipSep: 0.092,
    pelvisRTop: 0.134,
    pelvisRBot: 0.142,
    waistR: 0.126,
    spineH: 0.185,
    chestRTop: 0.184,
    chestRBot: 0.138,
    chestH: 0.285,
    bust: false,
    shX: 0.210,
    shY: 0.242,
    upArmLen: 0.275,
    foreArmLen: 0.255,
    armR: 0.046,
    thighR: 0.068,
    calfR: 0.050
  },
  muscular: {
    headVariant: 'broad',
    headScale: 1.02,
    thighLen: 0.44,
    shinLen: 0.43,
    soleH: 0.072,
    legOffY: -0.040,
    hipSep: 0.104,
    pelvisRTop: 0.156,
    pelvisRBot: 0.162,
    waistR: 0.152,
    spineH: 0.19,
    chestRTop: 0.224,
    chestRBot: 0.165,
    chestH: 0.305,
    bust: false,
    shX: 0.248,
    shY: 0.258,
    upArmLen: 0.28,
    foreArmLen: 0.265,
    armR: 0.060,
    thighR: 0.080,
    calfR: 0.058
  },
  elder: {
    headVariant: 'elder',
    headScale: 1.01,
    thighLen: 0.40,
    shinLen: 0.39,
    soleH: 0.064,
    legOffY: -0.034,
    hipSep: 0.088,
    pelvisRTop: 0.136,
    pelvisRBot: 0.148,
    waistR: 0.128,
    spineH: 0.17,
    chestRTop: 0.172,
    chestRBot: 0.136,
    chestH: 0.265,
    bust: false,
    shX: 0.192,
    shY: 0.225,
    upArmLen: 0.255,
    foreArmLen: 0.24,
    armR: 0.043,
    thighR: 0.065,
    calfR: 0.048
  },
  kid: {
    headVariant: 'kid',
    headScale: 0.96,
    thighLen: 0.30,
    shinLen: 0.29,
    soleH: 0.056,
    legOffY: -0.028,
    hipSep: 0.070,
    pelvisRTop: 0.106,
    pelvisRBot: 0.114,
    waistR: 0.102,
    spineH: 0.135,
    chestRTop: 0.128,
    chestRBot: 0.108,
    chestH: 0.20,
    bust: false,
    shX: 0.142,
    shY: 0.172,
    upArmLen: 0.195,
    foreArmLen: 0.185,
    armR: 0.035,
    thighR: 0.052,
    calfR: 0.040
  }
};

/* ===== CINEMA ANIME CHARACTER SHADER, OUTLINES & 512x512 OUTFIT FABRIC ATLAS ===== */
const OUTFIT_UV_REGIONS = {
  primary:   [0.015, 0.515, 0.470, 0.470],
  secondary: [0.515, 0.515, 0.470, 0.470],
  obi:       [0.015, 0.015, 0.470, 0.470],
  obiTop:    [0.015, 0.265, 0.470, 0.220],
  obiBot:    [0.015, 0.015, 0.470, 0.220],
  solid:     [0.525, 0.275, 0.450, 0.205],
  skin:      [0.525, 0.020, 0.450, 0.210]
};

function makeCinemaOutline(THREE, OUTK, thickness, colorHex) {
  const m = new THREE.MeshBasicMaterial({ color: colorHex, side: THREE.BackSide });
  m.onBeforeCompile = (s) => {
    s.uniforms.oK = OUTK;
    s.vertexShader = s.vertexShader
      .replace('#include <common>', '#include <common>\nuniform float oK;')
      .replace(
        '#include <begin_vertex>',
        `vec3 nOut=length(normal)>1e-4?normalize(normal):vec3(0.0,1.0,0.0);\nvec4 oMvPos=modelViewMatrix*vec4(position,1.0);\nfloat oDist=max(0.5,-oMvPos.z);\nfloat oAtten=clamp(0.66+oDist*0.088,0.66,1.04)*(1.0-0.56*smoothstep(7.5,21.5,oDist));\nvec3 transformed=position+nOut*${thickness.toFixed(4)}*oK*oAtten;`
      );
  };
  m.customProgramCacheKey = () => `genshin_out_${thickness.toFixed(4)}_${colorHex}`;
  return m;
}

function makeCinemaCharMat(THREE, mode, opts, shared) {
  const { toonGrad, RIMK, RIMCOL } = shared;
  const matOpts = Object.assign({ color: 0xffffff, gradientMap: toonGrad }, opts || {});
  const m = new THREE.MeshToonMaterial(matOpts);

  m.onBeforeCompile = (s) => {
    s.uniforms.rimK = RIMK;
    s.uniforms.rimCol = RIMCOL;

    let bodyCode = '';
    if (mode === 'face') {
      // Authentic Genshin Impact SDF-Style Ultra-Clean Anime Face Shader:
      // Flattens harsh local cheek/nose normal creases so ugly polygon shadows NEVER bisect the face,
      // paired with HoYoverse's signature 3-zone skin cel-ramp (luminous peach-ivory -> warm coral-peach
      // subsurface scattering band right at the shadow terminator -> soft rosy-warm shadow, NEVER grey!).
      bodyCode = `
        vec3 vn = length(normal) > 1e-4 ? normalize(normal) : vec3(0.0, 1.0, 0.0);
        vec3 vv = length(vViewPosition) > 1e-4 ? normalize(vViewPosition) : vec3(0.0, 0.0, 1.0);
        float maxAlb = max(0.001, max(diffuseColor.r, max(diffuseColor.g, diffuseColor.b)));
        float dFac = max(reflectedLight.directDiffuse.r, max(reflectedLight.directDiffuse.g, reflectedLight.directDiffuse.b)) / maxAlb;
        float iFac = max(reflectedLight.indirectDiffuse.r, max(reflectedLight.indirectDiffuse.g, reflectedLight.indirectDiffuse.b)) / maxAlb;
        float rawLit = dFac / max(0.08, dFac + iFac * 0.85);
        vec3 sdfPlane = normalize(vec3(vn.x * 0.40, 0.24, max(0.48, vn.z)));
        vec3 sdfN = normalize(mix(vn, sdfPlane, 0.68));
        #if NUM_DIR_LIGHTS > 0
          float ndlFace = dot(sdfN, directionalLights[0].direction) * 0.5 + 0.5;
          float lit = smoothstep(0.30, 0.56, mix(rawLit, ndlFace, 0.62));
        #else
          float lit = smoothstep(0.24, 0.58, rawLit);
        #endif
        float dayScale = clamp(0.42 + 0.56 * smoothstep(0.40, 2.05, dFac + iFac), 0.42, 0.98);
        float sssBand = 4.0 * lit * (1.0 - lit);
        vec3 celTint = mix(vec3(0.92, 0.72, 0.72), vec3(1.03, 0.99, 0.96), lit);
        vec3 sssTint = vec3(0.145, 0.048, 0.034) * sssBand;
        outgoingLight = diffuseColor.rgb * (celTint + sssTint) * dayScale;
        float fresF = max(1.0 - saturate(dot(vn, vv)), 0.0001);
        float fF2 = fresF * fresF;
        float rv = fF2 * fF2;
        outgoingLight += rimCol * rv * rimK * 0.085;
        outgoingLight = clamp(outgoingLight, vec3(0.0), vec3(0.95));
      `;
    } else if (mode === 'hair') {
      // Authentic Genshin Impact Hair Shader:
      // 3-zone rich jewel-tone shadow ramp (cool indigo-plum shadows + mid-band saturation) +
      // crisp Genshin double-band Angel-Ring specular crown halo + subtle sky-tinted Fresnel rim!
      bodyCode = `
        vec3 vn = length(normal) > 1e-4 ? normalize(normal) : vec3(0.0, 1.0, 0.0);
        vec3 vv = length(vViewPosition) > 1e-4 ? normalize(vViewPosition) : vec3(0.0, 0.0, 1.0);
        float maxAlb = max(0.001, max(diffuseColor.r, max(diffuseColor.g, diffuseColor.b)));
        float dFac = max(reflectedLight.directDiffuse.r, max(reflectedLight.directDiffuse.g, reflectedLight.directDiffuse.b)) / maxAlb;
        float iFac = max(reflectedLight.indirectDiffuse.r, max(reflectedLight.indirectDiffuse.g, reflectedLight.indirectDiffuse.b)) / maxAlb;
        float rawLit = dFac / max(0.08, dFac + iFac * 0.85);
        #if NUM_DIR_LIGHTS > 0
          float ndlH = dot(vn, directionalLights[0].direction) * 0.5 + 0.5;
          float lit = smoothstep(0.28, 0.56, mix(rawLit, ndlH, 0.42));
        #else
          float lit = smoothstep(0.26, 0.58, rawLit);
        #endif
        float dayScale = clamp(0.42 + 0.60 * smoothstep(0.38, 2.15, dFac + iFac), 0.42, 1.02);
        float termH = 4.0 * lit * (1.0 - lit);
        vec3 hairCel = mix(vec3(0.56, 0.57, 0.84), vec3(1.06, 1.03, 1.01), lit) + vec3(0.06, 0.03, 0.09) * termH;
        outgoingLight = diffuseColor.rgb * hairCel * dayScale + totalEmissiveRadiance * 0.65 + vec3(0.020, 0.018, 0.052) * (1.0 - lit);
        vec3 vh1 = normalize(vv + vec3(0.08, 0.72, 0.54));
        vec3 vh2 = normalize(vv + vec3(-0.10, 0.42, 0.72));
        float ndh1 = dot(vn, vh1);
        float ndh2 = dot(vn, vh2);
        float crownMask1 = smoothstep(-0.04, 0.24, vn.y) * smoothstep(0.92, 0.44, vn.y);
        float crownMask2 = smoothstep(-0.24, 0.14, vn.y) * smoothstep(0.72, 0.28, vn.y);
        float angelUpper = (smoothstep(0.84, 0.895, ndh1) * 0.34 + smoothstep(0.915, 0.952, ndh1) * 0.48) * crownMask1;
        float angelLower = smoothstep(0.905, 0.954, ndh2) * 0.28 * crownMask2;
        vec3 haloTint = mix(diffuseColor.rgb * 1.52 + vec3(0.18, 0.21, 0.32), vec3(0.98, 0.97, 1.0), 0.50);
        outgoingLight += haloTint * (angelUpper + angelLower) * (0.46 + 0.54 * lit) * dayScale;
        float fresH = max(1.0 - saturate(dot(vn, vv)), 0.0001);
        float rv = fresH * fresH * fresH;
        vec3 skyRim = mix(rimCol, vec3(0.76, 0.90, 1.0), 0.30);
        outgoingLight += skyRim * rv * rimK * 0.36;
        outgoingLight = clamp(outgoingLight, vec3(0.0), vec3(0.96));
      `;
    } else if (mode === 'outfit') {
      // Genshin Impact Dual Skin + Cloth + Metallic Gold Trim Atlas Shader:
      // - Region D-bottom (u >= 0.5 && v <= 0.25): matching 3-zone peach-coral SSS skin cel-ramp!
      // - Cloth regions: 3-zone saturated cool indigo-plum shadow cel-ramp + silk sheen + backlit rim!
      // - Gold accents/embroidery/ornaments: warm gilded metallic specular sheen!
      bodyCode = `
        vec3 vn = length(normal) > 1e-4 ? normalize(normal) : vec3(0.0, 1.0, 0.0);
        vec3 vv = length(vViewPosition) > 1e-4 ? normalize(vViewPosition) : vec3(0.0, 0.0, 1.0);
        float maxAlb = max(0.001, max(diffuseColor.r, max(diffuseColor.g, diffuseColor.b)));
        float dFac = max(reflectedLight.directDiffuse.r, max(reflectedLight.directDiffuse.g, reflectedLight.directDiffuse.b)) / maxAlb;
        float iFac = max(reflectedLight.indirectDiffuse.r, max(reflectedLight.indirectDiffuse.g, reflectedLight.indirectDiffuse.b)) / maxAlb;
        float rawLit = dFac / max(0.08, dFac + iFac * 0.85);
        #if NUM_DIR_LIGHTS > 0
          float ndlO = dot(vn, directionalLights[0].direction) * 0.5 + 0.5;
          float lit = smoothstep(0.28, 0.58, mix(rawLit, ndlO, 0.36));
        #else
          float lit = smoothstep(0.28, 0.60, rawLit);
        #endif
        float dayScale = clamp(0.40 + 0.62 * smoothstep(0.38, 2.15, dFac + iFac), 0.42, 1.02);
        float isSkin = 0.0;
        #ifdef USE_MAP
          isSkin = step(0.50, vMapUv.x) * step(vMapUv.y, 0.25);
        #endif
        float termO = 4.0 * lit * (1.0 - lit);
        float fresO = max(1.0 - saturate(dot(vn, vv)), 0.0001);
        vec3 clothCel = mix(vec3(0.51, 0.53, 0.78), vec3(1.05, 1.02, 0.99), lit) + vec3(0.055, 0.025, 0.065) * termO;
        vec3 clothLit = diffuseColor.rgb * clothCel * dayScale + vec3(0.018, 0.016, 0.048) * (1.0 - lit);
        float fO2 = fresO * fresO;
        float clothSheen = fO2 * sqrt(fresO) * (0.45 + 0.55 * lit);
        clothLit += diffuseColor.rgb * clothSheen * 0.11 * dayScale;
        float goldMask = smoothstep(0.55, 0.76, diffuseColor.r) * smoothstep(0.20, 0.36, diffuseColor.r - diffuseColor.b) * smoothstep(0.12, 0.26, diffuseColor.g - diffuseColor.b) * (1.0 - isSkin);
        vec3 vGoldH = normalize(vv + vec3(0.24, 0.62, 0.56));
        float gSpecDot = max(dot(vn, vGoldH), 0.0001);
        float g2 = gSpecDot * gSpecDot;
        float g4 = g2 * g2;
        float g8 = g4 * g4;
        float g16 = g8 * g8;
        float gSpec = g16 * g4 * g2 * 0.68 + smoothstep(0.87, 0.945, gSpecDot) * 0.38;
        clothLit += vec3(1.0, 0.91, 0.62) * gSpec * goldMask * (0.38 + 0.62 * lit) * dayScale;
        vec3 skinCel = mix(vec3(0.91, 0.71, 0.71), vec3(1.03, 0.99, 0.96), lit) + vec3(0.14, 0.046, 0.032) * termO;
        vec3 skinLit = diffuseColor.rgb * skinCel * min(dayScale, 0.98);
        outgoingLight = mix(clothLit, skinLit, isSkin);
        float fO3 = fO2 * fresO;
        float fO4 = fO2 * fO2;
        float rv = mix(fO3, fO4, isSkin);
        outgoingLight += rimCol * rv * rimK * mix(0.35, 0.13, isSkin);
        outgoingLight = clamp(outgoingLight, vec3(0.0), vec3(0.96));
      `;
    } else if (mode === 'metal') {
      // Dedicated Gilded Genshin Gold Metal Shader (Vision Bezels & Ornaments)
      bodyCode = `
        vec3 vn = length(normal) > 1e-4 ? normalize(normal) : vec3(0.0, 1.0, 0.0);
        vec3 vv = length(vViewPosition) > 1e-4 ? normalize(vViewPosition) : vec3(0.0, 0.0, 1.0);
        float maxAlb = max(0.001, max(diffuseColor.r, max(diffuseColor.g, diffuseColor.b)));
        float dFac = max(reflectedLight.directDiffuse.r, max(reflectedLight.directDiffuse.g, reflectedLight.directDiffuse.b)) / maxAlb;
        float iFac = max(reflectedLight.indirectDiffuse.r, max(reflectedLight.indirectDiffuse.g, reflectedLight.indirectDiffuse.b)) / maxAlb;
        float lit = smoothstep(0.24, 0.56, dFac / max(0.08, dFac + iFac * 0.85));
        float dayScale = clamp(0.48 + 0.56 * smoothstep(0.38, 2.10, dFac + iFac), 0.48, 1.04);
        vec3 goldCel = mix(vec3(0.58, 0.44, 0.36), vec3(1.12, 1.04, 0.88), lit);
        vec3 vhM = normalize(vv + vec3(0.22, 0.64, 0.58));
        float mDot = max(dot(vn, vhM), 0.0001);
        float m2 = mDot * mDot;
        float m4 = m2 * m2;
        float m8 = m4 * m4;
        float m16 = m8 * m8;
        float mSpec = m16 * m8 * m2 * 0.85 + smoothstep(0.88, 0.96, mDot) * 0.45;
        float fresM = max(1.0 - saturate(dot(vn, vv)), 0.0001);
        float fM2 = fresM * fresM;
        float rv = fM2 * sqrt(fresM);
        outgoingLight = diffuseColor.rgb * goldCel * dayScale + vec3(1.0, 0.93, 0.66) * mSpec * dayScale + rimCol * rv * rimK * 0.30 + totalEmissiveRadiance;
        outgoingLight = clamp(outgoingLight, vec3(0.0), vec3(1.05));
      `;
    } else {
      // Standalone cloth/weapon/emissive accent fallback (3-zone hue-shifted shadows + ANGLE-safe rim + clamp)
      bodyCode = `
        vec3 vn = length(normal) > 1e-4 ? normalize(normal) : vec3(0.0, 1.0, 0.0);
        vec3 vv = length(vViewPosition) > 1e-4 ? normalize(vViewPosition) : vec3(0.0, 0.0, 1.0);
        float maxAlb = max(0.001, max(diffuseColor.r, max(diffuseColor.g, diffuseColor.b)));
        float dFac = max(reflectedLight.directDiffuse.r, max(reflectedLight.directDiffuse.g, reflectedLight.directDiffuse.b)) / maxAlb;
        float iFac = max(reflectedLight.indirectDiffuse.r, max(reflectedLight.indirectDiffuse.g, reflectedLight.indirectDiffuse.b)) / maxAlb;
        float lit = smoothstep(0.28, 0.60, dFac / max(0.08, dFac + iFac * 0.85));
        float dayScale = clamp(0.42 + 0.60 * smoothstep(0.38, 2.15, dFac + iFac), 0.42, 1.02);
        vec3 clothCel = mix(vec3(0.52, 0.54, 0.80), vec3(1.05, 1.02, 1.00), lit);
        outgoingLight = diffuseColor.rgb * clothCel * dayScale + totalEmissiveRadiance + vec3(0.018, 0.016, 0.048) * (1.0 - lit);
        float fresC = max(1.0 - saturate(dot(vn, vv)), 0.0001);
        float rv = fresC * fresC * fresC;
        outgoingLight += rimCol * rv * rimK * 0.34;
        outgoingLight = clamp(outgoingLight, vec3(0.0), vec3(1.48));
      `;
    }

    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform float rimK;\nuniform vec3 rimCol;')
      .replace('#include <opaque_fragment>', `${bodyCode}\n#include <opaque_fragment>`);
  };
  m.customProgramCacheKey = () => `genshinchar_${mode}_${matOpts.map ? 'm' : 'n'}_${matOpts.bumpMap ? 'b' : '0'}_${matOpts.vertexColors ? 'v' : '0'}`;
  return m;
}

function hexToCss(hex) {
  return '#' + (hex & 0xffffff).toString(16).padStart(6, '0');
}

function shiftHexCss(hex, mulR, mulG = mulR, mulB = mulR) {
  const r = clamp(Math.round(((hex >> 16) & 255) * mulR), 0, 255);
  const g = clamp(Math.round(((hex >> 8) & 255) * mulG), 0, 255);
  const b = clamp(Math.round((hex & 255) * mulB), 0, 255);
  return `rgb(${r},${g},${b})`;
}

/* ===== HAND-PAINTED 512x512 ANIME FABRIC & BUMP ATLAS GENERATOR (ALL 11 NPCS) ===== */
function createCharacterOutfitAtlas(THREE, def, maxAniso = 8) {
  const hasCanvas = typeof document !== 'undefined' && typeof document.createElement === 'function';
  if (!hasCanvas) {
    const sz = 16;
    const cData = new Uint8Array(sz * sz * 4).fill(238);
    const bData = new Uint8Array(sz * sz * 4).fill(128);
    for (let i = 0; i < sz * sz; i++) {
      cData[i * 4 + 3] = 255;
      bData[i * 4 + 3] = 255;
    }
    const map = new THREE.DataTexture(cData, sz, sz, THREE.RGBAFormat);
    if (THREE.SRGBColorSpace) map.colorSpace = THREE.SRGBColorSpace;
    map.anisotropy = maxAniso;
    map.needsUpdate = true;
    const bumpMap = new THREE.DataTexture(bData, sz, sz, THREE.RGBAFormat);
    bumpMap.anisotropy = maxAniso;
    bumpMap.needsUpdate = true;
    return { map, bumpMap };
  }

  const SZ = 512;
  const Q = 256;
  const cCol = document.createElement('canvas');
  cCol.width = SZ;
  cCol.height = SZ;
  const g = cCol.getContext('2d');

  const cBmp = document.createElement('canvas');
  cBmp.width = SZ;
  cBmp.height = SZ;
  const bg = cBmp.getContext('2d');

  bg.fillStyle = 'rgb(128,128,128)';
  bg.fillRect(0, 0, SZ, SZ);
  g.fillStyle = '#e8e4ec';
  g.fillRect(0, 0, SZ, SZ);

  // Subtle fabric weave grain + crease helpers
  const paintWeave = (ox, oy, w, h, step = 4, alpha = 0.08, bmpAmp = 12) => {
    g.save();
    bg.save();
    g.beginPath(); g.rect(ox, oy, w, h); g.clip();
    bg.beginPath(); bg.rect(ox, oy, w, h); bg.clip();
    for (let y = oy; y < oy + h; y += step) {
      g.fillStyle = (y % (step * 2) === 0) ? `rgba(255,255,255,${alpha})` : `rgba(22,16,38,${alpha * 1.15})`;
      g.fillRect(ox, y, w, 1);
      bg.fillStyle = (y % (step * 2) === 0) ? `rgb(${128 + bmpAmp},${128 + bmpAmp},${128 + bmpAmp})` : `rgb(${128 - bmpAmp},${128 - bmpAmp},${128 - bmpAmp})`;
      bg.fillRect(ox, y, w, 1);
    }
    for (let x = ox; x < ox + w; x += step) {
      g.fillStyle = (x % (step * 2) === 0) ? `rgba(255,255,255,${alpha * 0.7})` : `rgba(22,16,38,${alpha * 0.85})`;
      g.fillRect(x, oy, 1, h);
      bg.fillStyle = (x % (step * 2) === 0) ? `rgb(${128 + Math.round(bmpAmp * 0.7)},${128 + Math.round(bmpAmp * 0.7)},${128 + Math.round(bmpAmp * 0.7)})` : `rgb(${128 - Math.round(bmpAmp * 0.7)},${128 - Math.round(bmpAmp * 0.7)},${128 - Math.round(bmpAmp * 0.7)})`;
      bg.fillRect(x, oy, 1, h);
    }
    g.restore();
    bg.restore();
  };

  const paintPleats = (ox, oy, w, h, folds = 16, darkA = 0.34, hiA = 0.14) => {
    g.save();
    bg.save();
    g.beginPath(); g.rect(ox, oy, w, h); g.clip();
    bg.beginPath(); bg.rect(ox, oy, w, h); bg.clip();
    const fw = w / folds;
    for (let i = 0; i < folds; i++) {
      const fx = ox + i * fw;
      const gr = g.createLinearGradient(fx, oy, fx + fw, oy);
      gr.addColorStop(0.0, `rgba(18,12,34,${darkA})`);
      gr.addColorStop(0.26, `rgba(255,255,255,${hiA})`);
      gr.addColorStop(0.55, 'rgba(255,255,255,0)');
      gr.addColorStop(0.84, `rgba(18,12,34,${darkA * 0.85})`);
      gr.addColorStop(1.0, `rgba(18,12,34,${darkA})`);
      g.fillStyle = gr;
      g.fillRect(fx, oy, fw + 0.5, h);

      const br = bg.createLinearGradient(fx, oy, fx + fw, oy);
      br.addColorStop(0.0, 'rgb(88,88,88)');
      br.addColorStop(0.28, 'rgb(172,172,172)');
      br.addColorStop(0.70, 'rgb(122,122,122)');
      br.addColorStop(1.0, 'rgb(88,88,88)');
      bg.fillStyle = br;
      bg.fillRect(fx, oy, fw + 0.5, h);
    }
    g.restore();
    bg.restore();
  };

  const paintSakura = (cx, cy, r, petalCol, centerCol = '#f4cf6a', outlineCol = 'rgba(184,56,98,0.45)') => {
    for (let k = 0; k < 5; k++) {
      const a = (k * TAU) / 5 - Math.PI / 2;
      g.save();
      g.translate(cx + Math.cos(a) * r * 0.54, cy + Math.sin(a) * r * 0.54);
      g.rotate(a + Math.PI / 2);
      g.fillStyle = petalCol;
      g.beginPath();
      g.moveTo(0, r * 0.48);
      g.bezierCurveTo(-r * 0.44, r * 0.14, -r * 0.36, -r * 0.42, -r * 0.06, -r * 0.52);
      g.lineTo(0, -r * 0.36);
      g.lineTo(r * 0.06, -r * 0.52);
      g.bezierCurveTo(r * 0.36, -r * 0.42, r * 0.44, r * 0.14, 0, r * 0.48);
      g.closePath();
      g.fill();
      if (outlineCol) {
        g.strokeStyle = outlineCol;
        g.lineWidth = Math.max(0.8, r * 0.08);
        g.stroke();
      }
      g.restore();

      bg.fillStyle = 'rgb(166,166,166)';
      bg.beginPath();
      bg.arc(cx + Math.cos(a) * r * 0.48, cy + Math.sin(a) * r * 0.48, r * 0.32, 0, TAU);
      bg.fill();
    }
    g.fillStyle = centerCol;
    g.beginPath();
    g.arc(cx, cy, r * 0.22, 0, TAU);
    g.fill();
  };

  const paintSeigaiha = (ox, oy, w, h, radius, lineCol, bgCol, alpha = 0.55) => {
    g.save();
    bg.save();
    g.beginPath(); g.rect(ox, oy, w, h); g.clip();
    bg.beginPath(); bg.rect(ox, oy, w, h); bg.clip();
    const rowH = radius * 0.52;
    const cols = Math.ceil(w / (radius * 2)) + 2;
    const rows = Math.ceil(h / rowH) + 2;
    for (let r = 0; r < rows; r++) {
      const cy = oy + r * rowH;
      const shiftX = (r % 2) * radius;
      for (let c = -1; c < cols; c++) {
        const cx = ox + c * radius * 2 + shiftX;
        g.fillStyle = bgCol;
        g.beginPath(); g.arc(cx, cy, radius, Math.PI, TAU); g.fill();
        g.globalAlpha = alpha;
        g.strokeStyle = lineCol;
        g.lineWidth = 1.6;
        for (let ring = 1; ring <= 3; ring++) {
          const rr = (radius * ring) / 3;
          g.beginPath(); g.arc(cx, cy, rr, Math.PI, TAU); g.stroke();
          bg.strokeStyle = 'rgb(154,154,154)';
          bg.lineWidth = 1.4;
          bg.beginPath(); bg.arc(cx, cy, rr, Math.PI, TAU); bg.stroke();
        }
        g.globalAlpha = 1;
      }
    }
    g.restore();
    bg.restore();
  };

  const paintCloud = (cx, cy, s, fillCol, strokeCol) => {
    g.save();
    g.fillStyle = fillCol;
    g.strokeStyle = strokeCol;
    g.lineWidth = 1.8;
    g.beginPath();
    g.moveTo(cx - 28 * s, cy + 5 * s);
    g.quadraticCurveTo(cx - 32 * s, cy - 10 * s, cx - 14 * s, cy - 9 * s);
    g.quadraticCurveTo(cx - 4 * s, cy - 22 * s, cx + 12 * s, cy - 12 * s);
    g.quadraticCurveTo(cx + 28 * s, cy - 14 * s, cx + 26 * s, cy + 4 * s);
    g.quadraticCurveTo(cx + 8 * s, cy + 12 * s, cx - 28 * s, cy + 5 * s);
    g.closePath();
    g.fill();
    if (strokeCol) g.stroke();
    g.restore();
    bg.fillStyle = 'rgb(162,162,162)';
    bg.beginPath();
    bg.ellipse(cx, cy - 2 * s, 22 * s, 9 * s, 0, 0, TAU);
    bg.fill();
  };

  const paintStar = (cx, cy, rOut, rIn, col) => {
    g.fillStyle = col;
    g.beginPath();
    for (let i = 0; i < 8; i++) {
      const a = (i * Math.PI) / 4;
      const r = i % 2 === 0 ? rOut : rIn;
      if (i === 0) g.moveTo(cx + Math.cos(a) * r, cy + Math.sin(a) * r);
      else g.lineTo(cx + Math.cos(a) * r, cy + Math.sin(a) * r);
    }
    g.closePath();
    g.fill();
    bg.fillStyle = 'rgb(174,174,174)';
    bg.beginPath();
    bg.arc(cx, cy, rOut * 0.55, 0, TAU);
    bg.fill();
  };

  const paintHemBand = (ox, oy, w, h, yOff, bandH, col, stripeCol) => {
    g.fillStyle = col;
    g.fillRect(ox, oy + h - yOff, w, bandH);
    if (stripeCol) {
      g.fillStyle = stripeCol;
      g.fillRect(ox, oy + h - yOff - 3, w, 2.5);
      g.fillRect(ox, oy + h - yOff + bandH + 1, w, 2.0);
    }
    bg.fillStyle = 'rgb(162,162,162)';
    bg.fillRect(ox, oy + h - yOff, w, bandH);
  };

  const paintAsanoha = (ox, oy, w, h, cell, col) => {
    g.save();
    g.beginPath(); g.rect(ox, oy, w, h); g.clip();
    g.strokeStyle = col;
    g.lineWidth = 1.25;
    for (let y = oy - cell; y < oy + h + cell; y += cell) {
      for (let x = ox - cell; x < ox + w + cell; x += cell) {
        const cx = x + cell * 0.5;
        const cy = y + cell * 0.5;
        g.beginPath();
        g.moveTo(x, cy); g.lineTo(cx, y); g.lineTo(x + cell, cy); g.lineTo(cx, y + cell); g.closePath();
        g.moveTo(x, cy); g.lineTo(x + cell, cy);
        g.moveTo(cx, y); g.lineTo(cx, y + cell);
        g.moveTo(x + cell * 0.25, y + cell * 0.25); g.lineTo(x + cell * 0.75, y + cell * 0.75);
        g.moveTo(x + cell * 0.75, y + cell * 0.25); g.lineTo(x + cell * 0.25, y + cell * 0.75);
        g.stroke();
      }
    }
    g.restore();
  };

  const id = def.id;
  const o = def.outfit;

  // --- REGION D-TOP (256..512, 256..384): Neutral Smooth Woven Cloth (tinted via vertexColor) ---
  g.fillStyle = '#f2eff6';
  g.fillRect(Q, Q, Q, Q * 0.5);
  paintWeave(Q, Q, Q, Q * 0.5, 4, 0.055, 8);

  // --- REGION D-BOTTOM (256..512, 384..512): Smooth Silky Porcelain Skin (tinted via vertexColor, flat bump) ---
  g.fillStyle = '#ffffff';
  g.fillRect(Q, Q + Q * 0.5, Q, Q * 0.5);
  bg.fillStyle = 'rgb(128,128,128)';
  bg.fillRect(Q, Q + Q * 0.5, Q, Q * 0.5);

  // --- CHARACTER-SPECIFIC HAND-PAINTED REGIONS A (0,0), B (256,0), C (0,256) ---
  if (id === 'ayaka') {
    // A: Ivory Woven Silk Kosode + Delicate Pink-Gold Sakura Border Embroidery
    const ag = g.createLinearGradient(0, 0, 0, Q);
    ag.addColorStop(0, '#efebf2');
    ag.addColorStop(0.75, '#e8e2ec');
    ag.addColorStop(1, '#ded3e2');
    g.fillStyle = ag;
    g.fillRect(0, 0, Q, Q);
    paintWeave(0, 0, Q, Q, 3, 0.05, 8);
    // Subtle silk drape folds
    for (let x = 18; x < Q; x += 36) {
      g.strokeStyle = 'rgba(130,112,148,0.14)';
      g.lineWidth = 3;
      g.beginPath(); g.moveTo(x, 12); g.quadraticCurveTo(x + 8, Q * 0.5, x - 4, Q - 12); g.stroke();
    }
    // Delicate crimson & gold embroidery along lower sleeve/kosode border
    paintHemBand(0, 0, Q, Q, 26, 10, '#cf2945', '#e8c064');
    // Swirling golden filigree vine + pink sakura blossoms near bottom border
    g.strokeStyle = '#d9ae52';
    g.lineWidth = 2.0;
    g.beginPath();
    for (let x = 0; x <= Q; x += 4) {
      const yy = Q - 48 + Math.sin(x * 0.065) * 12;
      if (x === 0) g.moveTo(x, yy); else g.lineTo(x, yy);
    }
    g.stroke();
    for (let i = 0; i < 6; i++) {
      const sx = 22 + i * 42;
      const sy = Q - 52 + (i % 2 === 0 ? -12 : 8);
      paintSakura(sx, sy, 12, '#ffb6d4', '#f2ca68', 'rgba(196,64,104,0.55)');
      paintSakura(sx + 20, sy - 34, 7.5, '#ffd4e6', '#f2ca68', 'rgba(196,64,104,0.35)');
    }

    // B: Deeply Shaded Crimson Pleated Hakama + Gold-Sakura Embroidered Hem
    const bgG = g.createLinearGradient(Q, 0, Q, Q);
    bgG.addColorStop(0, '#d22a46');
    bgG.addColorStop(0.58, '#b61c38');
    bgG.addColorStop(1, '#7e1028');
    g.fillStyle = bgG;
    g.fillRect(Q, 0, Q, Q);
    paintWeave(Q, 0, Q, Q, 4, 0.06, 9);
    paintPleats(Q, 0, Q, Q, 16, 0.42, 0.16);
    paintHemBand(Q, 0, Q, Q, 22, 6, '#e8c064', '#ff9ec7');
    for (let i = 0; i < 8; i++) {
      paintSakura(Q + 16 + i * 32, Q - 34, 8.5, '#ffbdd8', '#ffe082', 'rgba(130,18,46,0.6)');
    }

    // C: Ornate Gold-Brocade Obi Sash + Crimson Obijime Cord
    const cg = g.createLinearGradient(0, Q, 0, SZ);
    cg.addColorStop(0, '#ebc86c');
    cg.addColorStop(0.5, '#d8aa4c');
    cg.addColorStop(1, '#b88630');
    g.fillStyle = cg;
    g.fillRect(0, Q, Q, Q);
    paintAsanoha(0, Q, Q, Q, 24, 'rgba(255,244,200,0.45)');
    paintWeave(0, Q, Q, Q, 3, 0.08, 12);
    for (let i = 0; i < 5; i++) {
      paintSakura(26 + i * 51, Q + 68, 14, '#fff2cc', '#c92442', '#9c681c');
      paintSakura(26 + i * 51, Q + 188, 14, '#fff2cc', '#c92442', '#9c681c');
    }
    // Braided crimson obijime center cord with gold clasp
    g.fillStyle = '#bd1e3b';
    g.fillRect(0, Q + 116, Q, 24);
    g.fillStyle = '#ffe28e';
    g.fillRect(0, Q + 114, Q, 3);
    g.fillRect(0, Q + 140, Q, 3);
    bg.fillStyle = 'rgb(186,186,186)';
    bg.fillRect(0, Q + 116, Q, 24);

  } else if (id === 'sora') {
    // A: Emerald Alchemist Capelet & Tunic + Golden Star/Rune Border Trim
    const ag = g.createLinearGradient(0, 0, 0, Q);
    ag.addColorStop(0, '#1f6858');
    ag.addColorStop(0.7, '#164d40');
    ag.addColorStop(1, '#0e362e');
    g.fillStyle = ag;
    g.fillRect(0, 0, Q, Q);
    paintWeave(0, 0, Q, Q, 4, 0.07, 10);
    paintPleats(0, 0, Q, Q, 10, 0.22, 0.10);
    paintHemBand(0, 0, Q, Q, 30, 14, '#d9ad4c', '#fff0b0');
    // Alchemy runes & golden 4-point constellations along capelet hem
    g.strokeStyle = '#ffdf86';
    g.lineWidth = 1.6;
    for (let i = 0; i < 6; i++) {
      const cx = 22 + i * 42;
      paintStar(cx, Q - 52, 10, 3.5, '#ffe48a');
      g.beginPath(); g.arc(cx + 21, Q - 48, 8, 0, TAU); g.stroke();
      g.beginPath(); g.arc(cx + 21, Q - 48, 3.5, 0, TAU); g.stroke();
    }

    // B: Pleated Burgundy-Gold Adventurer Skirt
    const bgG = g.createLinearGradient(Q, 0, Q, Q);
    bgG.addColorStop(0, '#96264a');
    bgG.addColorStop(0.65, '#781b3a');
    bgG.addColorStop(1, '#4f1027');
    g.fillStyle = bgG;
    g.fillRect(Q, 0, Q, Q);
    paintWeave(Q, 0, Q, Q, 4, 0.07, 10);
    paintPleats(Q, 0, Q, Q, 16, 0.44, 0.16);
    paintHemBand(Q, 0, Q, Q, 26, 7, '#e6bd5c', '#ffe8a4');
    paintHemBand(Q, 0, Q, Q, 40, 3, '#e6bd5c', null);
    for (let i = 0; i < 8; i++) {
      paintStar(Q + 16 + i * 32, Q - 56, 6.5, 2.2, '#ffe48e');
    }

    // C: Stitched Saddle-Brown Leather Satchel/Belt (top half) + Striped Thigh-High Socks (bottom half)
    // Wait: both satchel & socks map into C cleanly — make cohesive dark-indigo/cream alchemist leather-trim & stripes!
    const cg = g.createLinearGradient(0, Q, 0, SZ);
    cg.addColorStop(0, '#5a3224');
    cg.addColorStop(0.48, '#442318');
    cg.addColorStop(0.52, '#242038');
    cg.addColorStop(1, '#1a172a');
    g.fillStyle = cg;
    g.fillRect(0, Q, Q, Q);
    // Top half: leather grain + gold saddle stitching + brass studs
    paintWeave(0, Q, Q, Q * 0.5, 5, 0.09, 12);
    g.strokeStyle = '#e8c068';
    g.setLineDash([7, 5]);
    g.lineWidth = 2.4;
    g.strokeRect(10, Q + 10, Q - 20, Q * 0.5 - 20);
    g.setLineDash([]);
    for (let i = 0; i < 4; i++) {
      g.fillStyle = '#f2cc6c';
      g.beginPath(); g.arc(32 + i * 64, Q + 64, 7, 0, TAU); g.fill();
      g.strokeStyle = '#5c3c12'; g.lineWidth = 1.6; g.stroke();
    }
    // Bottom half: crisp alchemist striped thigh-high socks!
    for (let y = Q + 136; y < SZ; y += 22) {
      g.fillStyle = (Math.floor((y - Q) / 22) % 2 === 0) ? '#eae4f2' : '#d6aa48';
      g.fillRect(0, y, Q, 7);
      bg.fillStyle = 'rgb(152,152,152)';
      bg.fillRect(0, y, Q, 7);
    }

  } else if (id === 'haku') {
    // A: Midnight-Indigo Seigaiha Wave & Moonlit Cloud Samurai Haori
    const ag = g.createLinearGradient(0, 0, 0, Q);
    ag.addColorStop(0, '#212b58');
    ag.addColorStop(0.65, '#171f42');
    ag.addColorStop(1, '#101632');
    g.fillStyle = ag;
    g.fillRect(0, 0, Q, Q);
    paintSeigaiha(0, 0, Q, Q, 22, '#7d98dc', '#182148', 0.42);
    paintWeave(0, 0, Q, Q, 4, 0.055, 9);
    // Drifting silver-violet moonlit clouds near lower haori hem
    paintCloud(54, Q - 58, 0.95, 'rgba(182,196,240,0.28)', 'rgba(218,228,255,0.65)');
    paintCloud(182, Q - 46, 1.05, 'rgba(156,144,238,0.28)', 'rgba(210,222,255,0.65)');
    paintHemBand(0, 0, Q, Q, 20, 7, '#c4d2f4', '#7e6cee');

    // B: Deeply Shaded Charcoal-Indigo Pleated Samurai Hakama (smooth continuous hem, zero harsh cutoff stripe!)
    const bgG = g.createLinearGradient(Q, 0, Q, Q);
    bgG.addColorStop(0, '#2b314d');
    bgG.addColorStop(0.65, '#1f243d');
    bgG.addColorStop(1, '#161a2e');
    g.fillStyle = bgG;
    g.fillRect(Q, 0, Q, Q);
    paintWeave(Q, 0, Q, Q, 4, 0.06, 9);
    paintPleats(Q, 0, Q, Q, 16, 0.48, 0.18);

    // C: Woven Violet-Silver Diamond Obi Brocade & Silver Lapel Trim
    const cg = g.createLinearGradient(0, Q, 0, SZ);
    cg.addColorStop(0, '#7864e6');
    cg.addColorStop(0.5, '#5b48c2');
    cg.addColorStop(1, '#3f3094');
    g.fillStyle = cg;
    g.fillRect(0, Q, Q, Q);
    paintAsanoha(0, Q, Q, Q, 28, 'rgba(222,232,255,0.52)');
    paintWeave(0, Q, Q, Q, 3, 0.08, 12);
    g.fillStyle = '#dce4fa';
    g.fillRect(0, Q + 118, Q, 16);
    g.fillStyle = '#2e2468';
    g.fillRect(0, Q + 123, Q, 6);
    bg.fillStyle = 'rgb(180,180,180)';
    bg.fillRect(0, Q + 118, Q, 16);

  } else if (id === 'renji') {
    // A: Dark Workshop Indigo-Hemp Tunic & Work Trousers
    const ag = g.createLinearGradient(0, 0, 0, Q);
    ag.addColorStop(0, '#2d3246');
    ag.addColorStop(0.7, '#222638');
    ag.addColorStop(1, '#191c2a');
    g.fillStyle = ag;
    g.fillRect(0, 0, Q, Q);
    paintWeave(0, 0, Q, Q, 4, 0.10, 14);
    paintPleats(0, 0, Q, Q, 10, 0.30, 0.10);
    // Reinforced cuff/hem seam stitch
    g.strokeStyle = '#9a846e';
    g.setLineDash([6, 4]);
    g.lineWidth = 2;
    g.beginPath(); g.moveTo(0, Q - 18); g.lineTo(Q, Q - 18); g.stroke();
    g.setLineDash([]);

    // B: Weathered Riveted Leather Smith Apron + Stitched Seams & Soot Patina!
    const bgG = g.createLinearGradient(Q, 0, Q, Q);
    bgG.addColorStop(0, '#7c442a');
    bgG.addColorStop(0.55, '#62321e');
    bgG.addColorStop(0.88, '#3f1e14');
    bgG.addColorStop(1, '#26140e');
    g.fillStyle = bgG;
    g.fillRect(Q, 0, Q, Q);
    paintWeave(Q, 0, Q, Q, 5, 0.085, 13);
    // Forge soot patina & weathered scuffs
    for (let i = 0; i < 16; i++) {
      const sx = Q + ((i * 53) % (Q - 20)) + 10;
      const sy = 50 + ((i * 71) % (Q - 70));
      const sg = g.createRadialGradient(sx, sy, 2, sx, sy, 28);
      sg.addColorStop(0, i % 3 === 0 ? 'rgba(20,12,10,0.34)' : 'rgba(168,104,64,0.16)');
      sg.addColorStop(1, 'rgba(20,12,10,0)');
      g.fillStyle = sg;
      g.beginPath(); g.arc(sx, sy, 28, 0, TAU); g.fill();
    }
    // Stitched leather borders + front smith tool pocket + gleaming brass rivets
    g.strokeStyle = '#d8aa64';
    g.setLineDash([7, 5]);
    g.lineWidth = 2.6;
    g.strokeRect(Q + 12, 12, Q - 24, Q - 24);
    g.strokeRect(Q + 56, 118, Q - 112, 74);
    g.setLineDash([]);
    bg.strokeStyle = 'rgb(184,184,184)';
    bg.lineWidth = 3;
    bg.strokeRect(Q + 12, 12, Q - 24, Q - 24);
    bg.strokeRect(Q + 56, 118, Q - 112, 74);
    [
      [Q + 22, 22], [Q + Q - 22, 22], [Q + 22, Q - 22], [Q + Q - 22, Q - 22],
      [Q + 62, 124], [Q + Q - 62, 124]
    ].forEach(([rx, ry]) => {
      g.fillStyle = '#e8b658';
      g.beginPath(); g.arc(rx, ry, 6.5, 0, TAU); g.fill();
      g.strokeStyle = '#3c2010'; g.lineWidth = 1.6; g.stroke();
      bg.fillStyle = 'rgb(210,210,210)';
      bg.beginPath(); bg.arc(rx, ry, 6.5, 0, TAU); bg.fill();
    });

    // C: Wrapped Sarashi Cotton Forearm & Shin Bandages
    g.fillStyle = '#e2d8c9';
    g.fillRect(0, Q, Q, Q);
    paintWeave(0, Q, Q, Q, 3, 0.06, 9);
    for (let y = Q - 24; y < SZ + 24; y += 26) {
      g.strokeStyle = 'rgba(116,96,78,0.52)';
      g.lineWidth = 3.5;
      g.beginPath(); g.moveTo(0, y); g.lineTo(Q, y + 18); g.stroke();
      g.strokeStyle = 'rgba(255,252,246,0.55)';
      g.lineWidth = 2.0;
      g.beginPath(); g.moveTo(0, y + 4); g.lineTo(Q, y + 22); g.stroke();
      bg.strokeStyle = 'rgb(88,88,88)';
      bg.lineWidth = 4;
      bg.beginPath(); bg.moveTo(0, y); bg.lineTo(Q, y + 18); bg.stroke();
    }

  } else if (id === 'elder') {
    // A: Navy-and-Gold Embroidered Dragon-Cloud Ceremonial Robe
    const ag = g.createLinearGradient(0, 0, 0, Q);
    ag.addColorStop(0, '#223058');
    ag.addColorStop(0.7, '#192344');
    ag.addColorStop(1, '#111830');
    g.fillStyle = ag;
    g.fillRect(0, 0, Q, Q);
    paintWeave(0, 0, Q, Q, 4, 0.06, 10);
    // Gold-embroidered clouds & ceremonial dragon wave trim
    paintCloud(58, 72, 1.0, 'rgba(232,192,98,0.25)', '#ebc264');
    paintCloud(186, 118, 0.9, 'rgba(232,192,98,0.22)', '#ebc264');
    paintCloud(92, 174, 1.1, 'rgba(232,192,98,0.28)', '#f2cf78');
    paintHemBand(0, 0, Q, Q, 28, 12, '#d9ae4c', '#fff0b8');
    paintSeigaiha(0, Q - 62, Q, 32, 14, '#e8bf60', '#182242', 0.65);

    // B: Pleated Ceremonial Navy-Gold Hakama
    const bgG = g.createLinearGradient(Q, 0, Q, Q);
    bgG.addColorStop(0, '#202b4f');
    bgG.addColorStop(0.65, '#17203d');
    bgG.addColorStop(1, '#10162c');
    g.fillStyle = bgG;
    g.fillRect(Q, 0, Q, Q);
    paintWeave(Q, 0, Q, Q, 4, 0.06, 9);
    paintPleats(Q, 0, Q, Q, 14, 0.44, 0.16);
    paintHemBand(Q, 0, Q, Q, 24, 9, '#d9ad4c', '#9c243a');

    // C: Gold-and-Crimson Brocade Sash & Haori Lapel
    const cg = g.createLinearGradient(0, Q, 0, SZ);
    cg.addColorStop(0, '#e8c062');
    cg.addColorStop(0.5, '#c99838');
    cg.addColorStop(1, '#a67622');
    g.fillStyle = cg;
    g.fillRect(0, Q, Q, Q);
    paintAsanoha(0, Q, Q, Q, 24, 'rgba(138,32,52,0.52)');
    paintWeave(0, Q, Q, Q, 3, 0.08, 12);

  } else if (id === 'takeshi') {
    // A: Lacquered Crimson & Gold Samurai Chest Armor Plates (Kozane)
    g.fillStyle = '#861e2c';
    g.fillRect(0, 0, Q, Q);
    const rows = 8;
    const rh = Q / rows;
    for (let r = 0; r < rows; r++) {
      const y = r * rh;
      const rg = g.createLinearGradient(0, y, 0, y + rh);
      rg.addColorStop(0, '#a82a3b');
      rg.addColorStop(0.55, '#7e1a28');
      rg.addColorStop(1, '#440c16');
      g.fillStyle = rg;
      g.fillRect(0, y, Q, rh - 2);
      g.fillStyle = '#e8be5e';
      g.fillRect(0, y + rh - 3.5, Q, 2.5);
      bg.fillStyle = 'rgb(174,174,174)';
      bg.fillRect(0, y + 2, Q, rh - 6);
      bg.fillStyle = 'rgb(76,76,76)';
      bg.fillRect(0, y + rh - 4, Q, 4);
      // Vertical silk odoshi lacing cords + rivets
      for (let x = 16; x < Q; x += 32) {
        g.fillStyle = '#243050';
        g.fillRect(x - 3, y + 2, 6, rh - 4);
        g.fillStyle = '#f0cc72';
        g.beginPath(); g.arc(x + 16, y + rh * 0.45, 3, 0, TAU); g.fill();
      }
    }

    // B: Indigo Quilted Samurai Under-Armor & Kusazuri Tassets
    g.fillStyle = '#25314d';
    g.fillRect(Q, 0, Q, Q);
    paintAsanoha(Q, 0, Q, Q, 28, 'rgba(130,152,208,0.26)');
    paintWeave(Q, 0, Q, Q, 4, 0.08, 12);
    paintHemBand(Q, 0, Q, Q, 24, 9, '#8c2232', '#e8be5e');

    // C: Gold-Edged Waist Sash & Armor Straps
    g.fillStyle = '#20263c';
    g.fillRect(0, Q, Q, Q);
    paintWeave(0, Q, Q, Q, 4, 0.08, 10);
    g.fillStyle = '#e2b658';
    g.fillRect(0, Q + 20, Q, 10);
    g.fillRect(0, SZ - 30, Q, 10);
    g.fillStyle = '#9c2234';
    g.fillRect(0, Q + 114, Q, 28);

  } else if (id === 'mei') {
    // A: Sakura Tea-House Rose Kimono
    const ag = g.createLinearGradient(0, 0, 0, Q);
    ag.addColorStop(0, '#ec8eb0');
    ag.addColorStop(0.7, '#d87298');
    ag.addColorStop(1, '#b8547a');
    g.fillStyle = ag;
    g.fillRect(0, 0, Q, Q);
    paintWeave(0, 0, Q, Q, 3, 0.055, 8);
    paintPleats(0, 0, Q, Q, 12, 0.24, 0.10);
    for (let i = 0; i < 9; i++) {
      paintSakura(24 + (i * 59) % (Q - 32), 28 + (i * 73) % (Q - 56), 11, '#fff2f6', '#f2ca68', 'rgba(168,48,88,0.45)');
    }
    paintHemBand(0, 0, Q, Q, 18, 6, '#f6eef0', '#4d9266');

    // B: Crisp Tea-House Checkered Apron (Warm Ivory + Matcha Gingham Border)
    g.fillStyle = '#eee9e2';
    g.fillRect(Q, 0, Q, Q);
    paintWeave(Q, 0, Q, Q, 4, 0.05, 8);
    const cell = 16;
    for (let y = Q - 96; y < Q; y += cell) {
      for (let x = Q; x < SZ; x += cell) {
        const chk = ((Math.floor((x - Q) / cell) + Math.floor(y / cell)) % 2) === 0;
        g.fillStyle = chk ? 'rgba(78,150,104,0.34)' : 'rgba(226,120,156,0.18)';
        g.fillRect(x, y, cell, cell);
      }
    }
    g.strokeStyle = '#488c62';
    g.lineWidth = 3;
    g.beginPath(); g.moveTo(Q, Q - 96); g.lineTo(SZ, Q - 96); g.stroke();

    // C: Woven Matcha-Green Obi
    g.fillStyle = '#488e62';
    g.fillRect(0, Q, Q, Q);
    paintWeave(0, Q, Q, Q, 3, 0.08, 10);
    g.fillStyle = '#f2ece4';
    g.fillRect(0, Q + 118, Q, 20);
    g.fillStyle = '#e888aa';
    g.fillRect(0, Q + 124, Q, 8);

  } else if (id === 'hana') {
    // A: Patterned Pastel Sakura Yukata
    const ag = g.createLinearGradient(0, 0, 0, Q);
    ag.addColorStop(0, '#e2a6d2');
    ag.addColorStop(0.65, '#cb86bc');
    ag.addColorStop(1, '#a862a4');
    g.fillStyle = ag;
    g.fillRect(0, 0, Q, Q);
    paintWeave(0, 0, Q, Q, 3, 0.055, 8);
    paintPleats(0, 0, Q, Q, 12, 0.26, 0.12);
    for (let i = 0; i < 10; i++) {
      paintSakura(22 + (i * 53) % (Q - 30), 26 + (i * 67) % (Q - 48), 11.5, '#ffe4f2', '#f4ce6a', 'rgba(176,66,122,0.45)');
    }
    paintHemBand(0, 0, Q, Q, 20, 6, '#f26a96', '#ffe6f2');

    // B: Layered Wisteria-Rose Lower Yukata
    const bgG = g.createLinearGradient(Q, 0, Q, Q);
    bgG.addColorStop(0, '#ba76ca');
    bgG.addColorStop(0.65, '#9954b2');
    bgG.addColorStop(1, '#75348f');
    g.fillStyle = bgG;
    g.fillRect(Q, 0, Q, Q);
    paintWeave(Q, 0, Q, Q, 4, 0.06, 9);
    paintPleats(Q, 0, Q, Q, 14, 0.36, 0.14);
    for (let i = 0; i < 7; i++) {
      paintSakura(Q + 20 + i * 36, Q - 38 - (i % 2) * 20, 10, '#ffd4ea', '#ffe284', 'rgba(130,36,88,0.45)');
    }

    // C: Coral-Pink Woven Yukata Obi
    g.fillStyle = '#ed6490';
    g.fillRect(0, Q, Q, Q);
    paintAsanoha(0, Q, Q, Q, 22, 'rgba(255,236,246,0.42)');
    paintWeave(0, Q, Q, Q, 3, 0.07, 10);

  } else if (id === 'ken') {
    // A: Indigo Hemp Weave Fisherman Happi + Wave Motifs
    const ag = g.createLinearGradient(0, 0, 0, Q);
    ag.addColorStop(0, '#2a6482');
    ag.addColorStop(0.7, '#1f4d66');
    ag.addColorStop(1, '#16384c');
    g.fillStyle = ag;
    g.fillRect(0, 0, Q, Q);
    paintWeave(0, 0, Q, Q, 4, 0.11, 14);
    paintSeigaiha(0, Q - 88, Q, 88, 20, '#e4edf4', '#1a4258', 0.62);
    paintHemBand(0, 0, Q, Q, 18, 6, '#dcd2bc', null);

    // B: Woven Coastal Sand-Beige Hemp Trousers
    g.fillStyle = '#dcd2bc';
    g.fillRect(Q, 0, Q, Q);
    paintWeave(Q, 0, Q, Q, 4, 0.09, 13);
    paintPleats(Q, 0, Q, Q, 10, 0.24, 0.08);

    // C: Golden Woven Bamboo-Straw & Braided Rope Trim
    g.fillStyle = '#d4a652';
    g.fillRect(0, Q, Q, Q);
    paintWeave(0, Q, Q, Q, 5, 0.14, 16);

  } else if (id === 'haru') {
    // A: Vibrant Festival Happi Coat with Golden Asanoha Stars
    const ag = g.createLinearGradient(0, 0, 0, Q);
    ag.addColorStop(0, '#328ad0');
    ag.addColorStop(0.7, '#226ca8');
    ag.addColorStop(1, '#185082');
    g.fillStyle = ag;
    g.fillRect(0, 0, Q, Q);
    paintAsanoha(0, 0, Q, Q, 32, 'rgba(255,244,200,0.34)');
    paintWeave(0, 0, Q, Q, 4, 0.07, 10);
    paintHemBand(0, 0, Q, Q, 28, 12, '#f05648', '#ffe074');

    // B: Festival Indigo Shorts & Gold Border
    g.fillStyle = '#20385a';
    g.fillRect(Q, 0, Q, Q);
    paintWeave(Q, 0, Q, Q, 4, 0.08, 10);
    paintHemBand(Q, 0, Q, Q, 22, 8, '#f0d266', '#ef5446');

    // C: Vibrant Coral-Gold Festival Obi
    g.fillStyle = '#ef5648';
    g.fillRect(0, Q, Q, Q);
    paintAsanoha(0, Q, Q, Q, 22, 'rgba(255,232,126,0.52)');
    paintWeave(0, Q, Q, Q, 4, 0.07, 10);

  } else {
    // DAIKI: Forest-Green Indigo-Hemp Weave Tunic + Weathered Leather Forester Gear
    const ag = g.createLinearGradient(0, 0, 0, Q);
    ag.addColorStop(0, '#3b6840');
    ag.addColorStop(0.7, '#2d5232');
    ag.addColorStop(1, '#203c24');
    g.fillStyle = ag;
    g.fillRect(0, 0, Q, Q);
    paintWeave(0, 0, Q, Q, 4, 0.12, 15);
    paintHemBand(0, 0, Q, Q, 22, 8, '#c89242', '#203622');

    // B: Rugged Leather-Trimmed Forester Trousers & Vest
    g.fillStyle = '#74482a';
    g.fillRect(Q, 0, Q, Q);
    paintWeave(Q, 0, Q, Q, 5, 0.10, 14);
    g.strokeStyle = '#d4a65a';
    g.setLineDash([6, 5]);
    g.lineWidth = 2.2;
    g.strokeRect(Q + 14, 14, Q - 28, Q - 28);
    g.setLineDash([]);

    // C: Braided Hemp Rope & Ochre Leather Wraps
    g.fillStyle = '#c89444';
    g.fillRect(0, Q, Q, Q);
    paintWeave(0, Q, Q, Q, 5, 0.12, 15);
  }

  // Soft 3px quadrant edge safety borders to keep mipmaps bleed-free
  void o;
  const map = new THREE.CanvasTexture(cCol);
  if (THREE.SRGBColorSpace) map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = maxAniso;
  map.minFilter = THREE.LinearMipmapLinearFilter;
  map.magFilter = THREE.LinearFilter;
  map.generateMipmaps = true;
  map.needsUpdate = true;

  const bumpMap = new THREE.CanvasTexture(cBmp);
  bumpMap.anisotropy = maxAniso;
  bumpMap.minFilter = THREE.LinearMipmapLinearFilter;
  bumpMap.magFilter = THREE.LinearFilter;
  bumpMap.generateMipmaps = true;
  bumpMap.needsUpdate = true;

  return { map, bumpMap };
}

/* ===== SCULPTED 3D ANIME GEOMETRY GENERATORS (ORGANIC LATHE ANATOMY & PLEATED CLOTH) ===== */
function makeLatheProfileGeo(THREE, profilePts, radialSegs = 14, zScale = 1.0, capEnds = true) {
  const pts = [];
  if (capEnds && profilePts.length > 0) {
    const first = profilePts[0];
    if (first[0] > 0.003) pts.push(new THREE.Vector2(0.0022, first[1]));
  }
  for (let i = 0; i < profilePts.length; i++) {
    pts.push(new THREE.Vector2(Math.max(0.0022, profilePts[i][0]), profilePts[i][1]));
  }
  if (capEnds && profilePts.length > 0) {
    const last = profilePts[profilePts.length - 1];
    if (last[0] > 0.003) pts.push(new THREE.Vector2(0.0022, last[1]));
  }
  const g = new THREE.LatheGeometry(pts, radialSegs);
  if (zScale !== 1.0) {
    const p = g.attributes.position;
    for (let i = 0; i < p.count; i++) {
      p.setZ(i, p.getZ(i) * zScale);
    }
    p.needsUpdate = true;
  }
  g.computeVertexNormals();
  return sanitizeGeo(g);
}

function makeSculptedTorsoGeo(THREE, spec, bodyType) {
  const h = spec.chestH;
  const rBot = spec.chestRBot;
  const rTop = spec.chestRTop;
  const isFem = bodyType === 'female' || bodyType === 'girl';
  const isMusc = bodyType === 'muscular';
  let profile;
  if (isFem) {
    profile = [
      [rBot * 0.94, 0.0],
      [rBot * 1.02, h * 0.16],
      [rBot * 1.14, h * 0.36],
      [rTop * 0.97, h * 0.58],
      [rTop * 1.03, h * 0.78],
      [rTop * 0.96, h * 0.92],
      [rTop * 0.62, h * 1.00]
    ];
  } else if (isMusc) {
    profile = [
      [rBot * 0.94, 0.0],
      [rBot * 1.04, h * 0.20],
      [lerp(rBot, rTop, 0.56), h * 0.48],
      [rTop * 1.03, h * 0.74],
      [rTop * 1.01, h * 0.90],
      [rTop * 0.68, h * 1.00]
    ];
  } else {
    profile = [
      [rBot * 0.95, 0.0],
      [lerp(rBot, rTop, 0.25), h * 0.24],
      [lerp(rBot, rTop, 0.65), h * 0.56],
      [rTop * 1.02, h * 0.80],
      [rTop * 0.97, h * 0.93],
      [rTop * 0.60, h * 1.00]
    ];
  }
  const g = makeLatheProfileGeo(THREE, profile, 16, isFem ? 0.68 : isMusc ? 0.72 : 0.69, true);
  // Subtle sculpted anime chest/back anatomical contour (gentle bust / pectoral curve + spine hollow)
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    let x = p.getX(i);
    let y = p.getY(i);
    let z = p.getZ(i);
    const ty = clamp(y / h, 0, 1);
    if (isFem && z > 0.01 && ty > 0.30 && ty < 0.86) {
      const bustY = Math.exp(-Math.pow((ty - 0.58) / 0.18, 2));
      const bustX = Math.exp(-Math.pow((Math.abs(x) - rTop * 0.34) / (rTop * 0.36), 2));
      z += rTop * 0.24 * bustY * bustX;
      y -= rTop * 0.04 * bustY * bustX;
    } else if (!isFem && bodyType !== 'kid' && z > 0.01 && ty > 0.45 && ty < 0.88) {
      const pecY = Math.exp(-Math.pow((ty - 0.68) / 0.18, 2));
      const pecX = 1 - Math.pow(clamp(Math.abs(x) / rTop, 0, 1), 2) * 0.45;
      z += rTop * (isMusc ? 0.14 : 0.08) * pecY * pecX;
    }
    p.setXYZ(i, x, y, z);
  }
  p.needsUpdate = true;
  g.computeVertexNormals();
  return sanitizeGeo(g);
}

function makeSculptedWaistGeo(THREE, spec, bodyType) {
  const h = spec.spineH;
  const isFem = bodyType === 'female' || bodyType === 'girl';
  const profile = [
    [spec.pelvisRTop * 0.98, 0.0],
    [spec.waistR * (isFem ? 0.93 : 0.97), h * 0.45],
    [spec.chestRBot * 0.97, h * 1.0]
  ];
  return makeLatheProfileGeo(THREE, profile, 14, isFem ? 0.70 : 0.72, true);
}

function makeSculptedPelvisGeo(THREE, spec) {
  const profile = [
    [spec.pelvisRBot * 0.92, -0.072],
    [spec.pelvisRBot * 1.03, -0.025],
    [spec.pelvisRTop * 1.01, 0.042],
    [spec.pelvisRTop * 0.92, 0.074]
  ];
  return makeLatheProfileGeo(THREE, profile, 14, 0.75, true);
}

function makeSculptedArmGeo(THREE, rTop, rMid, rBot, len, isForearm = false) {
  const profile = isForearm
    ? [
        [rBot * 0.94, -len],
        [rBot * 1.02, -len * 0.78],
        [rMid * 1.06, -len * 0.34],
        [rTop * 1.02, -len * 0.10],
        [rTop * 0.92, 0.0]
      ]
    : [
        [rBot * 0.96, -len],
        [rMid * 0.98, -len * 0.56],
        [rMid * 1.08, -len * 0.28],
        [rTop * 1.06, -len * 0.08],
        [rTop * 0.85, 0.015]
      ];
  return makeLatheProfileGeo(THREE, profile, 11, 0.94, true);
}

function makeSculptedHandGeo(THREE, r) {
  const profile = [
    [r * 0.40, -r * 1.55],
    [r * 0.76, -r * 1.05],
    [r * 0.90, -r * 0.48],
    [r * 0.74, -r * 0.08],
    [r * 0.62, 0.0]
  ];
  return makeLatheProfileGeo(THREE, profile, 9, 0.62, true);
}

function makeSculptedThighGeo(THREE, rTop, rKnee, len) {
  const profile = [
    [rKnee * 0.96, -len],
    [lerp(rKnee, rTop, 0.34), -len * 0.68],
    [rTop * 0.99, -len * 0.30],
    [rTop * 1.04, -len * 0.08],
    [rTop * 0.88, 0.015]
  ];
  return makeLatheProfileGeo(THREE, profile, 12, 0.94, true);
}

function makeSculptedShinPartGeo(THREE, rTop, rMid, rBot, yTop, yBot) {
  const len = yTop - yBot;
  const profile = [
    [rBot, yBot],
    [lerp(rBot, rMid, 0.45), yBot + len * 0.32],
    [rMid, yBot + len * 0.68],
    [rTop, yTop]
  ];
  return makeLatheProfileGeo(THREE, profile, 12, 0.95, true);
}

function makeSculptedFootGeo(THREE, width, height, length) {
  // Smooth rounded anime boot / tabi foot with curved toe box & grounded flat sole at y = -height!
  const g = new THREE.BoxGeometry(width, height, length, 3, 2, 4);
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    let x = p.getX(i);
    let y = p.getY(i);
    let z = p.getZ(i);
    const ty = clamp(y / height + 0.5, 0, 1); // 0 sole, 1 top of foot
    const tz = clamp(z / length + 0.5, 0, 1); // 0 heel, 1 toe tip
    // Taper toe & heel organically
    const toeTaper = tz > 0.55 ? 1 - Math.pow((tz - 0.55) / 0.45, 1.5) * 0.28 : 1 - (1 - tz) * 0.14;
    x *= toeTaper * (1 - ty * 0.14);
    // Slope top of vamp smoothly down toward toe
    if (ty > 0.35 && tz > 0.32) {
      y -= (tz - 0.32) * height * 0.42 * ty;
    }
    // Slight heel curve at rear
    if (tz < 0.22 && ty > 0.25) {
      z += 0.008 * ty;
    }
    p.setXYZ(i, x, y - height * 0.5, z + length * 0.18);
  }
  p.needsUpdate = true;
  g.computeVertexNormals();
  return sanitizeGeo(g);
}

function makeAnimeHeadGeo(THREE, variant = 'male') {
  const g = new THREE.SphereGeometry(0.128, 30, 24);
  const p = g.attributes.position;
  const uv = g.attributes.uv;
  const isFem = variant === 'female' || variant === 'girl';
  const isKid = variant === 'kid';
  const isBroad = variant === 'broad';
  const isElder = variant === 'elder';

  const widthMul = isBroad ? 0.94 : isKid ? 0.92 : isFem ? 0.86 : 0.88;
  const heightMul = isKid ? 0.98 : isBroad ? 1.05 : 1.03;
  const jawTaper = isFem ? 0.54 : isKid ? 0.44 : isBroad ? 0.36 : isElder ? 0.48 : 0.48;
  const chinPoint = isFem ? 0.019 : isKid ? 0.009 : isBroad ? 0.011 : 0.016;
  const noseBump = isFem ? 0.010 : isKid ? 0.0085 : isBroad ? 0.014 : 0.012;

  for (let i = 0; i < p.count; i++) {
    let x = p.getX(i) * widthMul;
    let y = p.getY(i) * heightMul;
    let z = p.getZ(i) * 0.94;

    if (y < 0) {
      const t = clamp(-y / 0.133, 0, 1);
      x *= 1 - jawTaper * Math.pow(t, isFem ? 1.24 : 1.36);
      if (z > 0) {
        const zf = clamp(z / 0.12, 0, 1);
        y -= chinPoint * Math.pow(t, 1.7) * zf;
        z *= 1 - (isFem ? 0.19 : 0.15) * t * t;
      }
    }

    // Smooth flat anime facial plane around eyes so cel shading & jewel eyes look film-clean
    if (z > 0.05 && y > -0.062 && y < 0.062) {
      z = lerp(z, 0.095, isFem ? 0.20 : 0.16);
    }

    // Soft anime cheek curve for female/girl/kid
    if ((isFem || isKid) && z > 0.04 && y > -0.068 && y < -0.006) {
      const cf = (1 - Math.abs(y + 0.036) / 0.033) * clamp(Math.abs(x) / 0.075, 0, 1);
      if (cf > 0) z += 0.0045 * cf;
    }

    // Delicate sculpted anime nose bridge & tip
    const nx = Math.abs(x) / (isBroad ? 0.024 : 0.019);
    const ny = (y + 0.028) / 0.034;
    if (z > 0.075 && nx < 1 && Math.abs(ny) < 1) {
      const nb = (1 - nx * nx) * (1 - ny * ny);
      z += noseBump * nb * (ny < 0 ? 1.15 : 0.65);
    }

    p.setXYZ(i, x, y, z);

    if (z > -0.015) {
      const az = Math.atan2(x, Math.max(0.018, z));
      uv.setXY(
        i,
        clamp(0.5 + az / (Math.PI * 0.82), 0.06, 0.94),
        clamp(0.51 + y / 0.275, 0.06, 0.94)
      );
    } else {
      uv.setXY(i, 0.04, 0.94);
    }
  }
  return sanitizeGeo(g);
}

function makeHairLockGeo(THREE, len, w, th, bendZ, swayX = 0, curlEnd = 0) {
  const segs = 10;
  const pos = [];
  const uv = [];
  const col = [];
  const idx = [];
  for (let i = 0; i <= segs; i++) {
    const t = i / segs;
    const cy = -len * t;
    const cz = Math.sin(t * Math.PI * 0.88) * bendZ + t * t * bendZ * 0.22 + Math.pow(t, 2.5) * curlEnd;
    const cx = t * t * swayX;
    // Silky diamond-ribbon taper with safe non-zero tips so normals stay razor-crisp
    // Sharper anime tip: extra taper over the last ~35% of the lock
    const tipTaper = 1 - 0.55 * Math.pow(clamp((t - 0.65) / 0.35, 0, 1), 1.6);
    const ww = Math.max(0.0012, w * Math.sin(Math.pow(t, 0.54) * Math.PI * 0.95 + 0.05) * (1 - t * 0.16) * tipTaper);
    const tt = Math.max(0.0010, th * (1 - t * 0.86) * (0.48 + 0.52 * Math.sin(t * Math.PI)) * (0.7 + 0.3 * tipTaper));
    const b = i * 4;
    // Root-to-tip anime hair shading gradient (richer root -> bright silky mid-shaft -> delicate soft tip)
    const shade = 0.86 + 0.18 * Math.sin(t * Math.PI * 0.82) + 0.04 * (1 - t);
    pos.push(
      cx, cy, cz + tt,
      cx + ww, cy, cz - tt * 0.22,
      cx, cy, cz - tt * 0.88,
      cx - ww, cy, cz - tt * 0.22
    );
    uv.push(0.5, 1 - t, 1.0, 1 - t, 0.5, 1 - t, 0.0, 1 - t);
    for (let k = 0; k < 4; k++) {
      // Brighter front ridge, darker back and side edges so each lock reads separately
      const sideDim = (k === 2) ? 0.82 : (k === 0 ? 1.07 : 0.93);
      col.push(
        clamp(shade * sideDim, 0.7, 1.15),
        clamp(shade * sideDim, 0.7, 1.15),
        clamp(shade * sideDim * 1.03, 0.7, 1.18)
      );
    }
    if (i < segs) {
      const n = (i + 1) * 4;
      for (let k = 0; k < 4; k++) {
        const k2 = (k + 1) % 4;
        idx.push(b + k, n + k2, b + k2, b + k, n + k, n + k2);
      }
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  return sanitizeGeo(g);
}

function makeClothPanelGeo(THREE, w0, w1, len, curveZ = 0.022) {
  const g = new THREE.BoxGeometry(1, len, 0.016, 4, 6, 1);
  const p = g.attributes.position;
  const uv = g.attributes.uv;
  for (let i = 0; i < p.count; i++) {
    const xRaw = p.getX(i);
    const y = p.getY(i);
    const t = clamp(0.5 - y / len, 0, 1);
    const w = lerp(w0, w1, Math.pow(t, 0.92));
    const x = xRaw * w;
    // Gentle vertical fabric ripple + organic drape flare
    const ripple = Math.sin(xRaw * Math.PI * 3.0) * 0.0045 * t;
    const arch = Math.sin(t * Math.PI) * curveZ + t * t * curveZ * 0.72 - x * x * 0.85 + ripple;
    p.setXYZ(i, x, y - len * 0.5, p.getZ(i) + arch);
    if (uv) {
      uv.setXY(i, clamp(xRaw + 0.5, 0, 1), clamp(1 - t, 0, 1));
    }
  }
  p.needsUpdate = true;
  if (uv) uv.needsUpdate = true;
  g.computeVertexNormals();
  return sanitizeGeo(g);
}

function makePleatedSkirtGeo(THREE, rTop, rBot, height, pleats = 16, pleatAmp = 0.017, zSquash = 0.80) {
  // Sculpted Lathe-inspired multi-pleat cloth skirt / hakama with knife-pleat folds,
  // gently flared wavy hem, seamless cylindrical UVs, and baked pleat-valley AO vertex colors!
  const radialSegs = pleats * 3;
  const rings = 6;
  const pos = [];
  const uv = [];
  const col = [];
  const idx = [];
  const stride = radialSegs + 1;

  for (let r = 0; r <= rings; r++) {
    const t = r / rings; // 0 waist -> 1 hem
    const yBase = -t * height;
    const baseRad = lerp(rTop, rBot, Math.pow(t, 0.90)) * (1 + t * t * 0.075);
    for (let s = 0; s <= radialSegs; s++) {
      const u = s / radialSegs;
      const ang = u * TAU;
      // Sculpted asymmetric knife-pleat fold profile
      const pWave = Math.cos(ang * pleats) + 0.24 * Math.sin(ang * pleats * 2);
      const fold = pWave * pleatAmp * (0.20 + 0.80 * t);
      const rad = Math.max(0.015, baseRad + fold);
      const hemWave = Math.cos(ang * pleats) * 0.0045 * t * t;
      pos.push(Math.cos(ang) * rad, yBase + hemWave, Math.sin(ang) * rad * zSquash);
      uv.push(u, 1 - t);
      // Baked pleat-valley ambient occlusion (valleys richly shaded, peaks crisp!)
      const peakF = clamp((pWave + 1.15) / 2.30, 0, 1);
      const ao = (0.76 + 0.24 * peakF) * (1 - 0.06 * t);
      col.push(ao * 0.985, ao * 0.975, Math.min(1.0, ao * 1.03));
    }
  }

  for (let r = 0; r < rings; r++) {
    for (let s = 0; s < radialSegs; s++) {
      const a = r * stride + s;
      const b = a + 1;
      const c = a + stride;
      const d = c + 1;
      // Outward winding (+Y up, outward normal around cylinder)
      idx.push(a, b, c, b, d, c);
    }
  }

  // Subtle recessed inner hem rim so low camera angles never see hollow underside
  const innerRimStart = pos.length / 3;
  const innerY = -height + Math.min(0.035, height * 0.14);
  for (let s = 0; s <= radialSegs; s++) {
    const u = s / radialSegs;
    const ang = u * TAU;
    const rad = Math.max(0.012, rBot * 0.62);
    pos.push(Math.cos(ang) * rad, innerY, Math.sin(ang) * rad * zSquash);
    uv.push(u, 0.02);
    col.push(0.58, 0.56, 0.68);
  }
  const hemStart = rings * stride;
  for (let s = 0; s < radialSegs; s++) {
    const a = hemStart + s;
    const b = a + 1;
    const c = innerRimStart + s;
    const d = c + 1;
    idx.push(a, b, c, b, d, c);
  }

  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  return sanitizeGeo(g);
}

function makeKimonoSleeveGeo(THREE, armLen = 0.24, dropH = 0.30, thick = 0.088) {
  // Sculpted flaring draped Japanese furisode/tamoto sleeve with organic curve, soft bell flare & fabric ripples!
  const g = new THREE.BoxGeometry(thick, dropH, armLen, 4, 5, 5);
  const p = g.attributes.position;
  const uv = g.attributes.uv;
  for (let i = 0; i < p.count; i++) {
    let x = p.getX(i);
    let y = p.getY(i);
    let z = p.getZ(i);
    const ty = clamp(0.5 - y / dropH, 0, 1); // 0 top shoulder/arm, 1 bottom hanging drape
    const tz = clamp(z / armLen + 0.5, 0, 1); // 0 wrist, 1 torso-side
    const tx = clamp(x / thick + 0.5, 0, 1);

    // Sculpted flared bell cross-section (slim near arm, gently billowing & rounding at hanging hem)
    const flare = 0.86 + 0.36 * Math.sin(ty * Math.PI * 0.82) + 0.14 * ty;
    const pinch = 1 - Math.pow(Math.abs(tz - 0.5) * 1.85, 2.2) * 0.24 * ty;
    const foldWave = Math.sin(tz * Math.PI * 3.0) * 0.006 * ty;
    x = x * flare * pinch + (x >= 0 ? foldWave : -foldWave);

    // Traditional rounded furisode bottom curve (tamoto)
    if (ty > 0.42) {
      const cEdge = Math.pow(Math.abs(tz - 0.5) * 2.0, 2.1);
      const tBot = (ty - 0.42) / 0.58;
      y += cEdge * tBot * dropH * 0.22;
    }
    // Slight forward-trailing silk sway
    z += Math.sin(ty * Math.PI) * 0.012 - ty * ty * 0.016;

    p.setXYZ(i, x, y - dropH * 0.34, z);
    if (uv) {
      uv.setXY(i, clamp((tz + tx * 0.35) % 1, 0, 1), clamp(1 - ty, 0, 1));
    }
  }
  p.needsUpdate = true;
  if (uv) uv.needsUpdate = true;
  g.computeVertexNormals();
  return sanitizeGeo(g);
}

function makeKatanaBladeGeo(THREE, length = 1.12, width = 0.034, curve = 0.052) {
  const pos = [];
  const idx = [];
  const steps = 7;
  for (let i = 0; i <= steps; i++) {
    const u = i / steps;
    const y = 0.09 + u * length;
    const taper = u < 0.78 ? 1.0 - u * 0.12 : Math.max(0.06, 1.0 - 0.094 - Math.pow((u - 0.78) / 0.22, 1.45) * 0.90);
    const w = width * taper;
    const th = Math.max(0.0018, 0.010 * taper);
    const cz = u * u * curve;
    const b = i * 4;
    pos.push(
      0, y, cz + w * 0.60,
      th, y, cz,
      0, y, cz - w * 0.40,
      -th, y, cz
    );
    if (i < steps) {
      const n = (i + 1) * 4;
      for (let k = 0; k < 4; k++) {
        const k2 = (k + 1) % 4;
        idx.push(b + k, n + k2, n + k, b + k, b + k2, n + k2);
      }
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  return sanitizeGeo(g);
}

function makeConicalHatGeo(THREE, radius = 0.30, height = 0.145) {
  const segs = 22;
  const rings = 6;
  const pos = [];
  const uv = [];
  const idx = [];
  for (let r = 0; r <= rings; r++) {
    const t = r / rings;
    const rad = Math.max(0.004, t * radius);
    const y = height * (1 - Math.pow(t, 0.86)) - t * t * 0.022;
    for (let s = 0; s <= segs; s++) {
      const u = s / segs;
      const a = u * TAU;
      pos.push(Math.cos(a) * rad, y, Math.sin(a) * rad);
      uv.push(u, 1 - t);
    }
  }
  const stride = segs + 1;
  for (let r = 0; r < rings; r++) {
    for (let s = 0; s < segs; s++) {
      const a = r * stride + s;
      const b = a + 1;
      const c = a + stride;
      const d = c + 1;
      idx.push(a, b, c, b, d, c);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  return sanitizeGeo(g);
}

function makeSlashCrescentGeo(THREE, radius = 1.65, width = 0.56, arc = 2.25) {
  const segs = 18;
  const pos = [];
  const col = [];
  const idx = [];
  for (let i = 0; i <= segs; i++) {
    const u = i / segs;
    const ang = (u - 0.5) * arc;
    const env = Math.sin(u * Math.PI);
    const rOut = radius + env * 0.14;
    const rIn = Math.max(0.2, rOut - width * (0.22 + 0.78 * env));
    const sx = Math.sin(ang);
    const cz = Math.cos(ang);
    pos.push(sx * rIn, 0, cz * rIn, sx * rOut, 0, cz * rOut);
    const bright = Math.pow(env, 0.75);
    col.push(
      0.48 * bright, 0.38 * bright, 0.98 * bright,
      0.92 * bright, 0.96 * bright, 1.0 * bright
    );
    if (i < segs) {
      const b = i * 2;
      idx.push(b, b + 1, b + 3, b, b + 3, b + 2);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  return sanitizeGeo(g);
}

/* ===== SIGNATURE GENSHIN ELEMENTAL VISION CHARM GEOMETRIES (SHARED ACROSS 5 MAIN CAST) ===== */
const MAIN_CAST_VISIONS = {
  ayaka: { bone: 'spine', pos: [-0.122, 0.068, 0.058], rot: [0.08, -0.95, 0.08], scale: 1.00, color: 0xff9ad0, emissive: 0xff4fa8 }, // Sakura-Pink Cryo/Blossom
  sora:  { bone: 'hips',  pos: [ 0.118, 0.062, 0.078], rot: [0.06,  0.88, -0.06], scale: 0.94, color: 0x58ffae, emissive: 0x16e880 }, // Emerald Dendro
  haku:  { bone: 'hips',  pos: [-0.136, 0.074, 0.078], rot: [0.05, -0.92, 0.06], scale: 1.04, color: 0x8e86ff, emissive: 0x52c6ff }, // Violet-Cyan Electro/Anemo
  renji: { bone: 'hips',  pos: [ 0.158, 0.076, 0.096], rot: [0.06,  0.86, -0.06], scale: 1.12, color: 0xffb24c, emissive: 0xff5a14 }, // Amber Pyro
  elder: { bone: 'spine', pos: [ 0.132, 0.072, 0.082], rot: [0.05,  0.88, -0.05], scale: 1.04, color: 0xffe472, emissive: 0xf4a618 }  // Golden Geo
};

function makeVisionFrameGeo(THREE) {
  // Single merged sculpted BufferGeometry: ornate gilded bezel ring + 4 cardinal Genshin diamond wings + solid back medallion!
  const parts = [];
  const pushPart = (g) => {
    const ng = g.index ? g.toNonIndexed() : g;
    if (!ng.attributes.normal) ng.computeVertexNormals();
    parts.push(ng);
  };

  // 1. Sculpted circular gilded bezel ring
  const ring = new THREE.TorusGeometry(0.036, 0.0085, 8, 18);
  ring.scale(1.0, 1.08, 0.85);
  pushPart(ring);

  // 2. Solid recessed gold back medallion so Vision looks finished from every camera angle
  const back = new THREE.CylinderGeometry(0.035, 0.031, 0.009, 14);
  back.rotateX(Math.PI / 2);
  back.translate(0, 0, -0.006);
  pushPart(back);

  // 3. Top & bottom ornamental Genshin diamond crest finials
  const vWing = new THREE.OctahedronGeometry(0.015, 0);
  vWing.scale(0.68, 1.38, 0.45);
  const topW = vWing.clone();
  topW.translate(0, 0.049, 0.0);
  pushPart(topW);
  const botW = vWing.clone();
  botW.translate(0, -0.049, 0.0);
  pushPart(botW);
  vWing.dispose();

  // 4. Twin sleek lateral Inazuma/Mondstadt gilded wings
  [-1, 1].forEach((s) => {
    const wing = new THREE.OctahedronGeometry(0.016, 0);
    wing.scale(1.52, 0.62, 0.42);
    wing.rotateZ(s * 0.14);
    wing.translate(s * 0.049, 0.002, 0.0);
    pushPart(wing);
  });

  // Merge into a single compact BufferGeometry (0 extra draw calls!)
  let totalVerts = 0;
  for (let i = 0; i < parts.length; i++) totalVerts += parts[i].attributes.position.count;
  const posArr = new Float32Array(totalVerts * 3);
  const normArr = new Float32Array(totalVerts * 3);
  let off = 0;
  for (let i = 0; i < parts.length; i++) {
    const p = parts[i].attributes.position;
    const n = parts[i].attributes.normal;
    for (let k = 0; k < p.count; k++) {
      const o = (off + k) * 3;
      posArr[o] = p.getX(k); posArr[o + 1] = p.getY(k); posArr[o + 2] = p.getZ(k);
      normArr[o] = n.getX(k); normArr[o + 1] = n.getY(k); normArr[o + 2] = n.getZ(k);
    }
    off += p.count;
    parts[i].dispose();
  }
  ring.dispose();
  back.dispose();

  const merged = new THREE.BufferGeometry();
  merged.setAttribute('position', new THREE.BufferAttribute(posArr, 3));
  merged.setAttribute('normal', new THREE.BufferAttribute(normArr, 3));
  return sanitizeGeo(merged);
}

function makeVisionGemGeo(THREE) {
  // Crisp faceted Genshin Elemental Vision cabochon crystal (nested cleanly inside gilded bezel!)
  const g = new THREE.OctahedronGeometry(0.0295, 1);
  g.scale(0.96, 1.06, 0.56);
  g.translate(0, 0, 0.005);
  return sanitizeGeo(g);
}

/* ===== ULTRA-SHARP 1024x1024 GENSHIN IMPACT ANIME FACE PAINTER (PER CHARACTER) ===== */
function parseHexRGB(hex) {
  return [(hex >> 16) & 255, (hex >> 8) & 255, hex & 255];
}

function createHeadlessFaceTexture(THREE, def, maxAniso = 8) {
  const size = 64;
  const data = new Uint8Array(size * size * 4);
  const [sr, sg, sb] = parseHexRGB(def.skinHex || 0xf4dad0);
  for (let i = 0; i < size * size; i++) {
    const o = i * 4;
    data[o] = sr;
    data[o + 1] = sg;
    data[o + 2] = sb;
    data[o + 3] = 255;
  }
  const tex = new THREE.DataTexture(data, size, size, THREE.RGBAFormat);
  if (THREE.SRGBColorSpace) tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAniso;
  tex.needsUpdate = true;
  return tex;
}

function createCharacterFaceController(THREE, def, maxAniso = 8) {
  const hasCanvas = typeof document !== 'undefined' && typeof document.createElement === 'function';
  const FS = 1024;
  let canvas = null;
  let g = null;
  let tex = null;

  if (hasCanvas) {
    canvas = document.createElement('canvas');
    canvas.width = FS;
    canvas.height = FS;
    g = canvas.getContext && canvas.getContext('2d');
  }

  if (g) {
    tex = new THREE.CanvasTexture(canvas);
    if (THREE.SRGBColorSpace) tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = maxAniso;
    tex.minFilter = THREE.LinearMipmapLinearFilter;
    tex.magFilter = THREE.LinearFilter;
    tex.generateMipmaps = true;
  } else {
    tex = createHeadlessFaceTexture(THREE, def, maxAniso);
  }

  const state = {
    canvas,
    g,
    tex,
    key: '',
    lastBk: -1,
    lastEx: '',
    lastTk: -1,
    blink: 0,
    expr: def.defaultExpr || 'neutral',
    talk: 0
  };

  function draw(blink, expr, talk) {
    const bk = Math.round(clamp(blink, 0, 1) * 5);
    const tk = Math.round(clamp(talk, 0, 1) * 4);
    const ex = expr || def.defaultExpr || 'neutral';
    if (state.lastBk === bk && state.lastEx === ex && state.lastTk === tk) return;
    state.lastBk = bk;
    state.lastEx = ex;
    state.lastTk = tk;
    state.blink = blink;
    state.expr = ex;
    state.talk = talk;

    if (!g) return;

    const isFem = def.bodyType === 'female' || def.bodyType === 'girl';
    const isKid = def.bodyType === 'kid';
    const isBroad = def.bodyType === 'muscular';
    const isElder = def.bodyType === 'elder';

    // 1. Rich Warm Porcelain Skin Base + Soft Subsurface Volume Shading (zero noon whiteout!)
    g.fillStyle = def.skinCss || '#f5dcd2';
    g.fillRect(0, 0, FS, FS);

    if (typeof g.createRadialGradient === 'function') {
      // Soft illuminated T-zone & forehead glow transitioning into warm peach-rose cheeks & jawline
      const bg = g.createRadialGradient(512, 476, 60, 512, 540, 490);
      bg.addColorStop(0.0, 'rgba(255,248,242,0.34)');
      bg.addColorStop(0.55, 'rgba(246,210,198,0.06)');
      bg.addColorStop(1.0, 'rgba(224,150,142,0.28)');
      g.fillStyle = bg;
      g.fillRect(0, 0, FS, FS);

      // Delicate upper hairline ambient shade (anchors bangs onto forehead cleanly)
      const fg = g.createLinearGradient(0, 120, 0, 390);
      fg.addColorStop(0, 'rgba(196,124,122,0.24)');
      fg.addColorStop(1, 'rgba(196,124,122,0)');
      g.fillStyle = fg;
      g.fillRect(0, 120, FS, 270);

      // Soft lower-chin & under-cheek contour
      const cg = g.createLinearGradient(0, 740, 0, 960);
      cg.addColorStop(0, 'rgba(208,132,126,0)');
      cg.addColorStop(1, 'rgba(208,132,126,0.24)');
      g.fillStyle = cg;
      g.fillRect(0, 740, FS, 220);

      // 2. Translucent Genshin Coral-Peach Under-Eye & Cheek Blush + Delicate Highlight Specks
      const blushA = def.blushAlpha != null ? def.blushAlpha : 0.24;
      [-1, 1].forEach((s) => {
        const bx = 512 + s * 176;
        const by = 594;
        g.save();
        g.translate(bx, by);
        g.scale(1.38, 0.72);
        const ch = g.createRadialGradient(0, 0, 8, 0, 0, 86);
        ch.addColorStop(0, `rgba(248,122,134,${blushA * 1.06})`);
        ch.addColorStop(0.52, `rgba(246,142,146,${blushA * 0.50})`);
        ch.addColorStop(1, 'rgba(246,142,146,0)');
        g.fillStyle = ch;
        g.beginPath();
        g.arc(0, 0, 86, 0, TAU);
        g.fill();
        g.restore();

        // Delicate under-eye warm coral-peach bloom right beneath lower lashes
        if (isFem || isKid) {
          g.save();
          g.translate(512 + s * 136, 566);
          g.scale(1.45, 0.52);
          const ueb = g.createRadialGradient(0, 0, 4, 0, 0, 52);
          ueb.addColorStop(0, `rgba(248,128,136,${blushA * 0.58})`);
          ueb.addColorStop(1, 'rgba(248,128,136,0)');
          g.fillStyle = ueb;
          g.beginPath();
          g.arc(0, 0, 52, 0, TAU);
          g.fill();
          g.restore();

          g.fillStyle = 'rgba(255,252,250,0.62)';
          g.beginPath();
          g.ellipse(bx + s * 16, by - 8, 7.0, 3.8, s * -0.25, 0, TAU);
          g.fill();
          g.beginPath();
          g.arc(bx + s * 31, by - 1, 3.0, 0, TAU);
          g.fill();
        }
      });
    }

    // Subtle diagonal anime blush hash-strokes on Sora, Haru & Hana
    if (def.id === 'sora' || def.id === 'haru' || def.id === 'hana') {
      g.strokeStyle = 'rgba(242,102,130,0.34)';
      g.lineWidth = 4.2;
      g.lineCap = 'round';
      [-1, 1].forEach((s) => {
        for (let k = -1; k <= 1; k++) {
          g.beginPath();
          g.moveTo(512 + s * 176 + k * 18 - 6, 610);
          g.lineTo(512 + s * 176 + k * 18 + 6, 592);
          g.stroke();
        }
      });
    }

    // 3. Character Signature Facial Marks
    if (def.mark === 'scar') {
      // Haku's crisp diagonal hunter cheek scar with delicate highlight edge
      g.strokeStyle = 'rgba(164,82,98,0.68)';
      g.lineWidth = 5.4;
      g.lineCap = 'round';
      g.beginPath();
      g.moveTo(626, 554);
      g.lineTo(660, 624);
      g.stroke();
      g.strokeStyle = 'rgba(255,236,232,0.42)';
      g.lineWidth = 2.4;
      g.beginPath();
      g.moveTo(630, 552);
      g.lineTo(664, 622);
      g.stroke();
    } else if (def.mark === 'bandaid') {
      // Haru's crisp nose-bridge band-aid with woven dots
      g.save();
      g.translate(512, 578);
      g.rotate(-0.07);
      g.fillStyle = '#f5d8b8';
      g.strokeStyle = '#9e6848';
      g.lineWidth = 3.8;
      g.beginPath();
      g.roundRect ? g.roundRect(-40, -16, 80, 32, 8) : g.rect(-40, -16, 80, 32);
      g.fill();
      g.stroke();
      g.fillStyle = 'rgba(168,112,76,0.32)';
      g.fillRect(-14, -12, 28, 24);
      g.fillStyle = 'rgba(136,86,58,0.45)';
      [-28, -20, 20, 28].forEach((dx) => {
        g.beginPath(); g.arc(dx, -5, 2.2, 0, TAU); g.arc(dx, 5, 2.2, 0, TAU); g.fill();
      });
      g.restore();
    } else if (def.mark === 'stubble') {
      // Renji's crisp brow scar + rugged anime jawline stubble
      g.strokeStyle = 'rgba(148,74,66,0.64)';
      g.lineWidth = 5.2;
      g.lineCap = 'round';
      g.beginPath();
      g.moveTo(350, 412);
      g.lineTo(368, 456);
      g.stroke();

      g.strokeStyle = 'rgba(56,44,48,0.52)';
      g.lineWidth = 4.0;
      for (let i = -4; i <= 4; i++) {
        g.beginPath();
        g.moveTo(512 + i * 14, 740);
        g.lineTo(512 + i * 14, 756);
        g.stroke();
      }
    } else if (def.mark === 'elder') {
      // Elder Genkei's gentle dignified wisdom lines
      g.strokeStyle = 'rgba(146,96,78,0.48)';
      g.lineWidth = 4.0;
      g.lineCap = 'round';
      [-1, 1].forEach((s) => {
        g.beginPath();
        g.moveTo(512 + s * 204, 502);
        g.lineTo(512 + s * 224, 514);
        g.moveTo(512 + s * 86, 636);
        g.quadraticCurveTo(512 + s * 106, 668, 512 + s * 94, 696);
        g.stroke();
      });
    }

    // 4. Luminous Jewel-Gradient ufotable / Makoto Shinkai Anime Eyes (1024x1024 crispness!)
    const open = clamp(1 - blink, 0, 1);
    const isSmile = ex === 'smile' || ex === 'happy';
    const isSerious = ex === 'serious' || ex === 'angry';
    const isDetermined = ex === 'determined';
    const isSad = ex === 'sad' || ex === 'concerned';
    const isSurprised = ex === 'surprised';

    const eyeSpan = isFem ? 136 : isKid ? 134 : isBroad ? 140 : 136;
    const eyeY = isFem ? 514 : isKid ? 520 : 506;
    const eyeHalfW = isFem ? 89 : isKid ? 85 : isBroad ? 80 : isElder ? 76 : 85;
    const baseEyeH = (isFem ? 60 : isKid ? 62 : isBroad ? 43 : isElder ? 39 : 50) *
      (isSurprised ? 1.14 : isSerious ? 0.88 : 1.0);

    [-1, 1].forEach((s) => {
      const cx = 512 + s * eyeSpan;
      const cy = eyeY;
      const eh = Math.max(4, baseEyeH * open);
      const outerTilt = (isSerious || isDetermined) ? -7.5 : isSad ? 8.0 : isFem ? -2.0 : 0;

      g.save();
      g.translate(cx, cy);

      if (open > 0.14 && !(isSmile && blink > 0.62)) {
        // Almond Sclera Clip Shape
        g.beginPath();
        g.moveTo(-s * (eyeHalfW - 4), 8);
        g.bezierCurveTo(-s * eyeHalfW * 0.45, -eh * 1.18, s * eyeHalfW * 0.48, -eh * 1.24 + outerTilt * 0.5, s * (eyeHalfW + 2), -4 + outerTilt);
        g.bezierCurveTo(s * eyeHalfW * 0.62, eh * 0.96, s * eyeHalfW * 0.14, eh * 0.94, 0, eh * 0.90);
        g.bezierCurveTo(-s * eyeHalfW * 0.45, eh * 0.88, -s * eyeHalfW * 0.78, eh * 0.45, -s * (eyeHalfW - 4), 8);
        g.closePath();

        g.save();
        g.clip();

        // Soft porcelain sclera (never harsh glowing white) + cool upper-eyelid cast shadow
        g.fillStyle = '#f6f3fa';
        g.fillRect(-115, -102, 230, 204);

        const scShadow = g.createLinearGradient(0, -eh * 1.2, 0, eh * 0.15);
        scShadow.addColorStop(0, 'rgba(62,48,104,0.46)');
        scShadow.addColorStop(0.55, 'rgba(84,68,128,0.20)');
        scShadow.addColorStop(1, 'rgba(84,68,128,0)');
        g.fillStyle = scShadow;
        g.fillRect(-115, -102, 230, 128);

        // Deep Multi-Layer Genshin Impact Luminous Jewel Iris
        const irR = isFem ? 50.5 : isKid ? 51.0 : isBroad ? 41.0 : isElder ? 38.5 : 44.5;
        const irY = 3.0;
        const irW = irR * 0.94;
        const irH = irR * 1.09;

        const ig = g.createLinearGradient(0, irY - irH, 0, irY + irH);
        ig.addColorStop(0.0, '#0c051a');
        ig.addColorStop(0.28, def.eyeDark);
        ig.addColorStop(0.56, def.eyeMain);
        ig.addColorStop(0.84, def.eyeGlow);
        ig.addColorStop(1.0, def.eyeMain);
        g.fillStyle = ig;
        g.beginPath();
        g.ellipse(0, irY, irW, irH, 0, 0, TAU);
        g.fill();

        // Radial jewel prism facets + luminous Genshin concave lower-iris crescent reflection
        g.save();
        g.beginPath();
        g.ellipse(0, irY, irW - 2.5, irH - 2.5, 0, 0, TAU);
        g.clip();
        g.strokeStyle = def.eyeGlow;
        g.globalAlpha = 0.26;
        g.lineWidth = 2.0;
        for (let k = 0; k < 18; k++) {
          const a = (k * TAU) / 18;
          g.beginPath();
          g.moveTo(Math.cos(a) * irR * 0.34, irY + Math.sin(a) * irR * 0.38);
          g.lineTo(Math.cos(a) * irR * 0.94, irY + Math.sin(a) * irR * 1.04);
          g.stroke();
        }
        g.globalAlpha = 1;

        // Luminous lower-iris glowing crescent reflection (bright pastel core + soft outer bloom!)
        const cgGlow = g.createRadialGradient(0, irY + irH * 0.52, 2, 0, irY + irH * 0.48, irR * 0.78);
        cgGlow.addColorStop(0, '#fffcff');
        cgGlow.addColorStop(0.32, def.eyeGlow);
        cgGlow.addColorStop(0.72, def.eyeMain);
        cgGlow.addColorStop(1, 'rgba(255,255,255,0)');
        g.fillStyle = cgGlow;
        g.globalAlpha = 0.92;
        g.beginPath();
        g.ellipse(0, irY + irH * 0.46, irW * 0.78, irH * 0.38, 0, 0, TAU);
        g.fill();
        // Crisp bright U-crescent rim hugging bottom arc of iris (signature HoYoverse jewel sparkle!)
        g.strokeStyle = 'rgba(255,255,255,0.78)';
        g.lineWidth = 4.6;
        g.lineCap = 'round';
        g.beginPath();
        g.arc(0, irY + irH * 0.08, irW * 0.68, Math.PI * 0.20, Math.PI * 0.80);
        g.stroke();
        g.globalAlpha = 1;

        // Upper-iris deep velvety saturated shadow veil
        const uSh = g.createLinearGradient(0, irY - irH, 0, irY + 5);
        uSh.addColorStop(0, 'rgba(14,7,36,0.74)');
        uSh.addColorStop(0.62, 'rgba(28,16,62,0.32)');
        uSh.addColorStop(1, 'rgba(28,16,62,0)');
        g.fillStyle = uSh;
        g.fillRect(-irW - 6, irY - irH - 8, (irW + 6) * 2, irH + 14);

        // Luminous inner pupil ring + deep velvet-tinted Genshin pupil
        g.strokeStyle = def.eyeGlow;
        g.globalAlpha = 0.56;
        g.lineWidth = 3.2;
        g.beginPath();
        g.ellipse(0, irY + 1, irW * 0.49, irH * 0.53, 0, 0, TAU);
        g.stroke();
        g.globalAlpha = 1;

        g.fillStyle = '#120822';
        g.beginPath();
        g.ellipse(0, irY + 1, irW * 0.36, irH * 0.43, 0, 0, TAU);
        g.fill();
        g.fillStyle = def.eyeDark;
        g.globalAlpha = 0.55;
        g.beginPath();
        g.ellipse(0, irY + 2, irW * 0.26, irH * 0.30, 0, 0, TAU);
        g.fill();
        g.globalAlpha = 1;
        g.restore();

        // Crisp Outer Dark Iris Rim
        g.strokeStyle = def.eyeDark;
        g.lineWidth = 5.0;
        g.beginPath();
        g.ellipse(0, irY, irW, irH, 0, 0, TAU);
        g.stroke();

        // Crisp Twin Asymmetric White Catchlights + Delicate 4-Point Genshin Star Sparkle (Main Cast!)
        g.fillStyle = '#ffffff';
        // 1) Primary glossy teardrop catchlight (upper-left)
        g.beginPath();
        g.ellipse(-16.5, irY - 15.0, 14.0, 10.6, -0.34, 0, TAU);
        g.fill();
        // 2) Secondary crisp asymmetric pinpoint catchlight (lower-right)
        g.beginPath();
        g.arc(17.5, irY + 15.5, 6.6, 0, TAU);
        g.fill();
        // 3) Subtle opposing micro-glint
        g.globalAlpha = 0.78;
        g.beginPath();
        g.arc(-11.0, irY + 18.0, 3.2, 0, TAU);
        g.fill();
        g.globalAlpha = 1;

        if (def.isMainCast || def.starEye) {
          // Signature Genshin 5-star 4-point luminous diamond star sparkle inside iris
          g.save();
          g.translate(15.5, irY - 13.5);
          const sg = g.createRadialGradient(0, 0, 1, 0, 0, 14);
          sg.addColorStop(0, 'rgba(255,255,255,0.82)');
          sg.addColorStop(1, 'rgba(255,255,255,0)');
          g.fillStyle = sg;
          g.beginPath();
          g.arc(0, 0, 14, 0, TAU);
          g.fill();
          g.fillStyle = '#ffffff';
          g.beginPath();
          for (let p = 0; p < 8; p++) {
            const rr = p % 2 === 0 ? 12.2 : 2.8;
            const a = (p * Math.PI) / 4;
            if (p === 0) g.moveTo(Math.cos(a) * rr, Math.sin(a) * rr);
            else g.lineTo(Math.cos(a) * rr, Math.sin(a) * rr);
          }
          g.closePath();
          g.fill();
          g.restore();
        }

        g.restore(); // end sclera clip

        // Clean Genshin Double-Wing Gradient Eyelashes (espresso inner arch -> warm tinted outer wing!)
        const lashThick = isFem ? 21.0 : isKid ? 18.0 : 16.0;
        const lashGrad = g.createLinearGradient(-s * eyeHalfW, -eh, s * (eyeHalfW + 24), 0);
        lashGrad.addColorStop(0.0, '#160b1e');
        lashGrad.addColorStop(0.68, '#20102a');
        lashGrad.addColorStop(1.0, '#3a1a32');
        g.fillStyle = lashGrad;
        g.beginPath();
        g.moveTo(-s * (eyeHalfW + 4), 9);
        g.bezierCurveTo(
          -s * eyeHalfW * 0.48, -eh * 1.32 - lashThick * 0.64,
          s * eyeHalfW * 0.56, -eh * 1.36 - lashThick * 0.74 + outerTilt * 0.6,
          s * (eyeHalfW + (isFem ? 22 : 12)), -12 + outerTilt
        );
        g.quadraticCurveTo(
          s * (eyeHalfW + (isFem ? 10 : 4)), -1 + outerTilt,
          s * (eyeHalfW + 1), 1 + outerTilt
        );
        g.bezierCurveTo(
          s * eyeHalfW * 0.50, -eh * 1.10 + outerTilt * 0.4,
          -s * eyeHalfW * 0.42, -eh * 1.06,
          -s * (eyeHalfW - 3), 10
        );
        g.closePath();
        g.fill();

        // Delicate Genshin colored lash-gradient highlight ribbon along upper arch
        g.strokeStyle = def.eyeMain;
        g.globalAlpha = isFem ? 0.62 : 0.42;
        g.lineWidth = 4.4;
        g.lineCap = 'round';
        g.beginPath();
        g.moveTo(-s * eyeHalfW * 0.35, -eh * 1.05);
        g.quadraticCurveTo(s * eyeHalfW * 0.22, -eh * 1.18 + outerTilt * 0.3, s * (eyeHalfW + 1), -6 + outerTilt);
        g.stroke();
        g.globalAlpha = 1;

        // Clean Double-Wing Outer Lash Feathers (signature HoYoverse character eye framing!)
        if (isFem) {
          g.strokeStyle = '#221028';
          g.lineWidth = 5.6;
          g.lineCap = 'round';
          g.beginPath();
          g.moveTo(s * (eyeHalfW + 2), -8 + outerTilt);
          g.quadraticCurveTo(s * (eyeHalfW + 16), -18 + outerTilt, s * (eyeHalfW + 27), -28 + outerTilt);
          g.moveTo(s * (eyeHalfW - 10), -18 + outerTilt * 0.6);
          g.quadraticCurveTo(s * (eyeHalfW + 4), -29 + outerTilt * 0.6, s * (eyeHalfW + 14), -38 + outerTilt * 0.6);
          g.stroke();
          // Lower outer wing flick
          g.strokeStyle = 'rgba(54,26,42,0.72)';
          g.lineWidth = 3.8;
          g.beginPath();
          g.moveTo(s * (eyeHalfW - 4), eh * 0.36 + outerTilt * 0.4);
          g.quadraticCurveTo(s * (eyeHalfW + 8), eh * 0.22 + outerTilt * 0.4, s * (eyeHalfW + 16), eh * 0.06 + outerTilt * 0.4);
          g.stroke();
        } else {
          // Crisp sleek outer corner wing taper for male/athletic cast
          g.strokeStyle = '#1c0f24';
          g.lineWidth = 4.4;
          g.lineCap = 'round';
          g.beginPath();
          g.moveTo(s * (eyeHalfW - 2), -5 + outerTilt);
          g.quadraticCurveTo(s * (eyeHalfW + 8), -11 + outerTilt, s * (eyeHalfW + 15), -16 + outerTilt);
          g.stroke();
        }

        // Subtle broken lower lash accent + luminous Genshin lower-lid waterline highlight
        g.strokeStyle = 'rgba(255,246,244,0.58)';
        g.lineWidth = 4.5;
        g.lineCap = 'round';
        g.beginPath();
        g.moveTo(-s * (eyeHalfW - 28), eh * 1.04);
        g.quadraticCurveTo(0, eh * 1.12, s * (eyeHalfW - 24), eh * 0.96);
        g.stroke();

        g.strokeStyle = 'rgba(58,28,44,0.72)';
        g.lineWidth = 3.8;
        g.lineCap = 'round';
        g.beginPath();
        g.moveTo(s * 12, eh * 0.94);
        g.quadraticCurveTo(s * 42, eh * 0.86, s * (eyeHalfW - 14), eh * 0.56);
        g.stroke();
        g.beginPath();
        g.moveTo(-s * (eyeHalfW - 22), eh * 0.72);
        g.quadraticCurveTo(-s * 24, eh * 0.90, -s * 8, eh * 0.94);
        g.stroke();

        // Crisp double-eyelid crease arc
        g.strokeStyle = 'rgba(128,68,64,0.52)';
        g.lineWidth = 3.4;
        g.beginPath();
        g.moveTo(-s * (eyeHalfW - 18), -eh - 15);
        g.quadraticCurveTo(0, -eh - 30, s * (eyeHalfW - 10), -eh - 19 + outerTilt * 0.45);
        g.stroke();
      } else {
        // Graceful curved closed/smiling anime eyelash arc
        g.strokeStyle = '#190f24';
        g.lineCap = 'round';
        g.lineWidth = isFem ? 11.5 : 9.8;
        g.beginPath();
        g.moveTo(-s * (eyeHalfW - 4), 8);
        g.quadraticCurveTo(0, isSmile ? -20 : 14, s * (eyeHalfW + 6), 2);
        g.stroke();
        if (isFem) {
          g.lineWidth = 5.0;
          g.beginPath();
          g.moveTo(s * (eyeHalfW + 2), 2);
          g.lineTo(s * (eyeHalfW + 16), -8);
          g.stroke();
        }
      }

      // Expressive Tapered Anime Eyebrows
      let bIn = -baseEyeH - 28;
      let bOut = -baseEyeH - 35;
      if (isSerious) { bIn += 18; bOut -= 8; }
      else if (isDetermined) { bIn += 20; bOut -= 10; }
      else if (isSad) { bIn -= 14; bOut += 18; }
      else if (isSurprised) { bIn -= 18; bOut -= 14; }
      else if (isSmile) { bIn -= 6; bOut -= 3; }

      // Keep silver/white-haired characters' brows clearly legible in cool slate-charcoal
      const browHex = isElder ? 0x7e889e : (def.id === 'haku' ? 0x4c5a7a : def.hairHex);
      const [hr, hg, hb] = parseHexRGB(browHex);
      g.fillStyle = `rgb(${Math.max(18, hr - 18)},${Math.max(14, hg - 18)},${Math.max(22, hb - 14)})`;
      const bw = isBroad || isElder ? 15.0 : isFem ? 9.8 : 11.8;
      g.beginPath();
      g.moveTo(-s * (eyeHalfW - 2), bIn - bw * 0.45);
      g.quadraticCurveTo(0, (bIn + bOut) * 0.5 - 10 - bw * 0.55, s * (eyeHalfW + 8), bOut);
      g.quadraticCurveTo(0, (bIn + bOut) * 0.5 - 6 + bw * 0.35, -s * (eyeHalfW - 2), bIn + bw * 0.55);
      g.closePath();
      g.fill();

      g.restore();
    });

    // 5. Delicate Genshin Nose Bridge Sheen + Warm Coral Accent + Pearl Nose-Dot Highlight
    if (def.mark !== 'bandaid') {
      const nbg = g.createLinearGradient(512, 548, 512, 608);
      nbg.addColorStop(0, 'rgba(255,253,250,0.0)');
      nbg.addColorStop(0.5, 'rgba(255,253,250,0.56)');
      nbg.addColorStop(1, 'rgba(255,253,250,0.0)');
      g.fillStyle = nbg;
      g.beginPath();
      g.ellipse(514, 578, 3.8, 22, 0.04, 0, TAU);
      g.fill();

      // Subtle warm coral-sepia nose tip shadow stroke (never muddy!)
      g.fillStyle = 'rgba(182,102,94,0.46)';
      g.beginPath();
      g.moveTo(508, 596);
      g.lineTo(503, 609);
      g.lineTo(511, 613);
      g.closePath();
      g.fill();

      // Iconic Genshin pearl-white nose dot highlight!
      g.fillStyle = 'rgba(255,254,252,0.84)';
      g.beginPath();
      g.ellipse(515, 603, 4.4, 3.2, -0.18, 0, TAU);
      g.fill();
    }

    // 6. Soft Translucent Coral-Peach Gradient Anime Lips & Clean Animated Talking Mouth
    const my = 694;
    if ((def.lipTint || isFem || isKid) && talk <= 0.16) {
      const lipCol = def.lipTint || 'rgba(238,118,130,0.44)';
      const lg = g.createRadialGradient(512, my + 7, 3, 512, my + 8, 36);
      lg.addColorStop(0, lipCol);
      lg.addColorStop(0.58, 'rgba(244,132,140,0.24)');
      lg.addColorStop(1, 'rgba(244,132,140,0)');
      g.fillStyle = lg;
      g.beginPath();
      g.ellipse(512, my + 8, 36, 15, 0, 0, TAU);
      g.fill();

      // Translucent coral-peach upper cupid's-bow tint
      g.fillStyle = 'rgba(236,112,126,0.22)';
      g.beginPath();
      g.ellipse(512, my - 1, 26, 6.5, 0, 0, TAU);
      g.fill();

      // Glossy lower-lip anime highlight speck
      g.fillStyle = 'rgba(255,252,253,0.78)';
      g.beginPath();
      g.ellipse(517, my + 12, 9.0, 3.2, -0.1, 0, TAU);
      g.fill();
    } else if (!isFem && talk <= 0.16) {
      // Subtle warm lower-lip contour shadow for male/elder characters
      g.fillStyle = 'rgba(176,102,94,0.30)';
      g.beginPath();
      g.ellipse(512, my + 14, 18, 4.5, 0, 0, TAU);
      g.fill();
    }

    g.strokeStyle = '#602a34';
    g.lineWidth = isFem ? 5.6 : 6.4;
    g.lineCap = 'round';

    if (talk > 0.16) {
      const mw = isSmile ? 36 : 31;
      const mh = 11 + talk * 23;
      g.fillStyle = '#8e283e';
      g.beginPath();
      g.ellipse(512, my + 4, mw, mh, 0, 0, TAU);
      g.fill();
      g.stroke();

      g.fillStyle = '#f68ca6';
      g.beginPath();
      g.ellipse(512, my + 4 + mh * 0.42, mw * 0.64, mh * 0.42, 0, 0, Math.PI);
      g.fill();

      g.fillStyle = '#f8f6fc';
      g.fillRect(512 - mw * 0.60, my + 4 - mh + 4, mw * 1.20, 7.5);
    } else if (isSmile) {
      g.beginPath();
      g.moveTo(468, my - 4);
      g.quadraticCurveTo(512, my + 22, 556, my - 6);
      g.stroke();
    } else if (isSad) {
      g.beginPath();
      g.moveTo(476, my + 10);
      g.quadraticCurveTo(512, my - 6, 548, my + 10);
      g.stroke();
    } else if (isSerious || isDetermined) {
      g.beginPath();
      g.moveTo(472, my + 4);
      g.quadraticCurveTo(512, my - 4, 554, my + 1);
      g.stroke();
    } else {
      g.beginPath();
      g.moveTo(474, my);
      g.quadraticCurveTo(512, my + 10, 550, my - 2);
      g.stroke();
    }

    tex.needsUpdate = true;
  }

  draw(0, def.defaultExpr || 'neutral', 0);
  return { state, tex, draw };
}

/* ===== SCULPTED MULTI-LAYERED 3D ANIME HAIRSTYLES & HEADGEAR ===== */
function makeHairCapGeo(THREE) {
  // Lush anime cranial hair dome: fuller silky volume over crown, temples & nape,
  // while arching cleanly ABOVE the forehead (y >= +0.078m) so all 22/22 eyes & brows are 100% unobstructed!
  const g = new THREE.SphereGeometry(0.141, 28, 20, 0, TAU, 0, Math.PI * 0.74);
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    let x = p.getX(i) * 0.96;
    let y = p.getY(i) * 1.07 + 0.018;
    let z = p.getZ(i) * 1.03 - 0.011;

    // Subtle longitudinal hair-part contour over crown so angel-ring specular curves organically
    const partDip = Math.exp(-Math.pow(x / 0.024, 2)) * clamp((y - 0.11) / 0.06, 0, 1);
    y -= partDip * 0.0045;

    // Carve clean anime forehead hairline arch on the front (+Z) face
    if (z > -0.005) {
      const fz = clamp((z + 0.005) / 0.095, 0, 1);
      const ax = clamp(Math.abs(x) / 0.108, 0, 1);
      // High center hairline (+0.080m) curving gracefully down toward temples (+0.036m at ears)
      const hairlineY = 0.080 - 0.044 * ax * ax;
      if (y < hairlineY) {
        y = lerp(y, hairlineY, fz);
        z = lerp(z, Math.min(z, 0.106), fz * (1 - ax * 0.65));
      }
    }
    p.setXYZ(i, x, y, z);
  }
  p.needsUpdate = true;
  g.computeVertexNormals();
  return sanitizeGeo(g);
}

function buildAnimeHairstyle(B, def, head, mats, swayJoints) {
  const { THREE, addMesh, addJoint, OUT_HAIR_CINEMA, OUT_CLOTH } = B;
  const OUT_H = OUT_HAIR_CINEMA || B.OUT_HAIR;
  const OUT_C = OUT_CLOTH || B.OUT_FINE;
  const hs = def.hairStyle;

  // Sculpted lush cranial hair cap with open forehead arch (never covers eyes or brows!)
  const crownGeo = makeHairCapGeo(THREE);
  const crown = addMesh(crownGeo, mats.hair, 0, 0, 0, head, OUT_H);
  crown.receiveShadow = false;

  // Anime flyaway strands: thin temple wisps (outside eye span, no outline) + crown wisps
  if (def.bodyType !== 'elder') {
    const fly = (len, w, th, bend, sway, x, y, z, rx, ry, rz, outline) => {
      const m = addMesh(makeHairLockGeo(THREE, len, w, th, bend, sway, 0.006), mats.hairSub || mats.hair, x, y, z, head, outline);
      m.rotation.set(rx, ry, rz);
      m.receiveShadow = false;
      m.castShadow = false;
      return m;
    };
    [-1, 1].forEach((s) => {
      fly(0.150, 0.010, 0.006, 0.012, -s * 0.018, s * 0.112, 0.070, 0.050, 0.05, s * 0.78, -s * 0.10, null);
      fly(0.060, 0.008, 0.005, 0.010, s * 0.020, s * 0.030, 0.138, 0.040, -2.30, s * 0.35, s * 0.25, OUT_H);
    });
  }

  // Hair lock helper:
  // - Front bangs pass `outline = null` so NO dark BackSide shell ever draws muddy stripes over the anime eyes!
  // - Sideburns, crown volume, ponytails & cascading back hair use sleek plum-navy `OUT_H`.
  const lock = (parent, len, w, th, bendZ, swayX, x, y, z, rx, ry, rz, matUse, curlEnd = 0, outline = OUT_H) => {
    const g = makeHairLockGeo(THREE, len, w, th, bendZ, swayX, curlEnd);
    const m = addMesh(g, matUse || mats.hair, x, y, z, parent, outline);
    m.rotation.set(rx, ry, rz);
    m.receiveShadow = false;
    return m;
  };
  const bang = (parent, len, w, th, bendZ, swayX, x, y, z, rx, ry, rz, matUse, curlEnd = 0) =>
    lock(parent, len, w, th, bendZ, swayX, x, y, z, rx, ry, rz, matUse, curlEnd, null);

  if (hs === 'hime') {
    // AYAKA: Silky Raven-Indigo Hime-Cut — fuller layered wispy fringe ending cleanly ABOVE eyebrows (y >= +0.044m),
    // lush cheek-framing hime sidelocks, and silky 11-strand cascading waist-length back hair!
    [
      [0.00, 0.122, 0.099, 0.072, 0.024, 0.012, 0.014, 0.00, -0.05, 0.00, 0.00, false],
      [-0.022, 0.122, 0.097, 0.074, 0.025, 0.012, 0.014, -0.004, -0.05, -0.08, 0.03, true],
      [0.022, 0.122, 0.097, 0.074, 0.025, 0.012, 0.014, 0.004, -0.05, 0.08, -0.03, false],
      [-0.046, 0.120, 0.092, 0.076, 0.026, 0.012, 0.014, -0.008, -0.05, -0.20, 0.05, false],
      [0.046, 0.120, 0.092, 0.076, 0.026, 0.012, 0.014, 0.008, -0.05, 0.20, -0.05, true],
      [-0.068, 0.115, 0.082, 0.084, 0.025, 0.012, 0.014, -0.012, -0.04, -0.34, 0.08, false],
      [0.068, 0.115, 0.082, 0.084, 0.025, 0.012, 0.014, 0.012, -0.04, 0.34, -0.08, false]
    ].forEach((b) => bang(head, b[3], b[4], b[5], b[6], b[7], b[0], b[1], b[2], b[8], b[9], b[10], b[11] ? mats.hairSub : mats.hair));

    // Twin sculpted hime cheek sidelocks + delicate wispy inner strands (cleanly outside eye span at x = ±0.104)
    [-1, 1].forEach((s) => {
      const sj = addJoint(head, s * 0.105, 0.076, 0.042);
      lock(sj, 0.275, 0.034, 0.017, 0.016, -s * 0.012, 0, 0, 0, 0.04, s * 0.70, -s * 0.04, mats.hair, 0.014, OUT_H);
      lock(sj, 0.230, 0.026, 0.014, 0.014, -s * 0.010, -s * 0.009, 0.010, 0.015, 0.02, s * 0.56, -s * 0.03, mats.hairSub, 0.010, null);
      lock(sj, 0.195, 0.018, 0.011, 0.012, -s * 0.014, -s * 0.014, 0.004, 0.022, 0.01, s * 0.44, -s * 0.05, mats.hair, 0.016, null);
      swayJoints.sideLocks.push({ j: sj, side: s, baseZ: 0 });

      // Crimson Miko side hair-ribbon bow (uses OUT_H so it batches seamlessly into head's outline!)
      const rib = addJoint(head, s * 0.118, 0.092, -0.010);
      const loopGeo = sanitizeGeo(new THREE.BoxGeometry(0.024, 0.044, 0.072));
      const lp = addMesh(loopGeo, mats.crimson, 0, 0, 0, rib, OUT_H);
      lp.rotation.set(0.25, s * 0.2, s * 0.32);
      const tailG = makeClothPanelGeo(THREE, 0.030, 0.018, 0.17, 0.018);
      const rt = addMesh(tailG, mats.crimson, s * 0.008, -0.01, -0.01, rib, OUT_H);
      rt.rotation.z = s * 0.18;
      swayJoints.ribbons.push(rib);
    });

    // Silky 11-strand waist-length cascading back hair curtain (two layered depth tiers!)
    const backJ = addJoint(head, 0, 0.048, -0.106);
    for (let i = -5; i <= 5; i++) {
      const fx = i * 0.024;
      const len = 0.60 - Math.abs(i) * 0.020;
      const useSub = Math.abs(i) % 2 === 1;
      lock(backJ, len, 0.040, 0.021, 0.034, fx * 0.24, fx, 0.012, -Math.abs(i) * 0.0045, 0.14, Math.PI + i * 0.07, 0, useSub ? mats.hairSub : mats.hair, 0.024);
    }
    swayJoints.backHair = backJ;

    // Ornate Golden Sakura Kanzashi hairpin + dangling pearl tassels on right temple (-X)
    const kz = addJoint(head, -0.118, 0.098, 0.038);
    const pGeo = sanitizeGeo(new THREE.SphereGeometry(0.016, 8, 6));
    for (let k = 0; k < 5; k++) {
      const a = (k * TAU) / 5;
      const pm = addMesh(pGeo, mats.sakura, -0.006, Math.sin(a) * 0.022, Math.cos(a) * 0.022, kz, OUT_H);
      pm.scale.set(0.45, 0.85, 1.15);
    }
    const coreG = sanitizeGeo(new THREE.SphereGeometry(0.010, 8, 6));
    addMesh(coreG, mats.gold, -0.012, 0, 0, kz);
    const tasJ = addJoint(kz, -0.012, -0.018, 0.005);
    const chG = sanitizeGeo(new THREE.CylinderGeometry(0.0025, 0.0025, 0.095, 5));
    addMesh(chG, mats.gold, 0, -0.048, -0.006, tasJ);
    addMesh(chG, mats.gold, 0, -0.038, 0.010, tasJ);
    addMesh(coreG, mats.white, 0, -0.098, -0.006, tasJ);
    addMesh(coreG, mats.sakura, 0, -0.082, 0.010, tasJ);
    swayJoints.ribbons.push(tasJ);

  } else if (hs === 'twintail') {
    // SORA: Lush Golden-Blonde Twin-Tails + Feathery Parted Airy Bangs Above Brows + Tilted Beret & Brass Goggles!
    [
      [0.00, 0.122, 0.098, 0.070, 0.022, 0.012, 0.015, 0.008, -0.06, 0.02, 0.06, true],
      [-0.028, 0.121, 0.095, 0.075, 0.024, 0.012, 0.015, -0.014, -0.06, -0.16, 0.16, false],
      [0.028, 0.121, 0.095, 0.075, 0.024, 0.012, 0.015, 0.014, -0.06, 0.16, -0.16, false],
      [-0.056, 0.116, 0.086, 0.084, 0.025, 0.012, 0.015, -0.020, -0.05, -0.32, 0.24, true],
      [0.056, 0.116, 0.086, 0.084, 0.025, 0.012, 0.015, 0.020, -0.05, 0.32, -0.24, true]
    ].forEach((b) => bang(head, b[3], b[4], b[5], b[6], b[7], b[0], b[1], b[2], b[8], b[9], b[10], b[11] ? mats.hairSub : mats.hair));

    // Delicate cheek-framing temple locks cleanly outside eyes
    [-1, 1].forEach((s) => {
      lock(head, 0.220, 0.028, 0.015, 0.018, -s * 0.015, s * 0.100, 0.080, 0.044, 0.04, s * 0.84, -s * 0.08, mats.hair, 0.018, OUT_H);
      lock(head, 0.175, 0.019, 0.012, 0.014, -s * 0.012, s * 0.090, 0.076, 0.054, 0.02, s * 0.62, -s * 0.06, mats.hairSub, 0.014, null);
    });

    // Lush 4-strand High Bouncy Ribbon-Tied S-Curved Twin-Tails!
    [-1, 1].forEach((s) => {
      const tj = addJoint(head, s * 0.124, 0.092, -0.036);
      const tieG = sanitizeGeo(new THREE.TorusGeometry(0.028, 0.010, 7, 14));
      const tie = addMesh(tieG, mats.fabricPrimary, 0, 0, 0, tj, OUT_H);
      tie.rotation.y = Math.PI / 2;
      // Cute emerald ribbon bow tails on each twin-tail!
      const ribBow = sanitizeGeo(new THREE.BoxGeometry(0.016, 0.038, 0.056));
      addMesh(ribBow, mats.accent, s * 0.010, 0.010, -0.014, tj, OUT_H).rotation.z = s * 0.35;

      lock(tj, 0.45, 0.044, 0.026, 0.052, s * 0.060, s * 0.015, 0.012, 0, 0.18, s * 1.65, -s * 0.35, mats.hair, 0.040);
      lock(tj, 0.42, 0.038, 0.022, 0.046, s * 0.044, s * 0.012, -0.010, -0.020, 0.26, s * 1.95, -s * 0.28, mats.hairSub, 0.034);
      lock(tj, 0.39, 0.036, 0.020, 0.040, s * 0.038, s * 0.014, 0.010, 0.020, 0.12, s * 1.35, -s * 0.30, mats.hair, 0.032);
      lock(tj, 0.34, 0.028, 0.017, 0.032, s * 0.028, s * 0.008, -0.018, 0.006, 0.22, s * 1.50, -s * 0.22, mats.hairSub, 0.026, null);
      if (s < 0) swayJoints.twinR = tj;
      else swayJoints.twinL = tj;
    });

    // Sculpted Tilted Burgundy Alchemist Beret with Gold Trim + Brass Cyan-Lens Goggles!
    const beret = addJoint(head, 0.022, 0.136, -0.014);
    beret.rotation.set(-0.16, 0.08, -0.20);
    const bandG = sanitizeGeo(new THREE.CylinderGeometry(0.126, 0.122, 0.028, 20));
    addMesh(bandG, mats.dark, 0, -0.006, 0, beret, OUT_H);
    const bTrim = sanitizeGeo(new THREE.TorusGeometry(0.124, 0.0055, 6, 20));
    const bt = addMesh(bTrim, mats.gold, 0, 0.006, 0, beret);
    bt.rotation.x = Math.PI / 2;
    const puffG = sanitizeGeo(new THREE.SphereGeometry(0.166, 20, 14));
    const puff = addMesh(puffG, mats.fabricSecondary, 0.012, 0.030, -0.010, beret, OUT_H);
    puff.scale.set(1.06, 0.44, 1.04);
    const stemG = sanitizeGeo(new THREE.CylinderGeometry(0.008, 0.010, 0.036, 6));
    addMesh(stemG, mats.gold, 0.015, 0.074, -0.010, beret);

    const gog = addJoint(head, 0, 0.126, 0.102);
    gog.rotation.x = -0.38;
    const strapG = sanitizeGeo(new THREE.TorusGeometry(0.126, 0.008, 6, 20));
    const st = addMesh(strapG, mats.dark, 0, -0.01, -0.095, gog);
    st.rotation.x = Math.PI / 2;
    const rimG = sanitizeGeo(new THREE.CylinderGeometry(0.031, 0.031, 0.022, 14));
    const lensG = sanitizeGeo(new THREE.CylinderGeometry(0.025, 0.025, 0.025, 12));
    [-1, 1].forEach((s) => {
      const rg = addMesh(rimG, mats.gold, s * 0.042, 0, 0.01, gog, OUT_H);
      rg.rotation.x = Math.PI / 2;
      const lg = addMesh(lensG, mats.glowCyan, s * 0.042, 0, 0.012, gog);
      lg.rotation.x = Math.PI / 2;
      lg.castShadow = false;
    });
    const bridgeG = sanitizeGeo(new THREE.BoxGeometry(0.024, 0.009, 0.014));
    addMesh(bridgeG, mats.gold, 0, 0.002, 0.016, gog);

  } else if (hs === 'wolftail') {
    // HAKU: Sleek Windswept Silver Samurai Wolf-Tail — refined outline-free parted silver bangs clear of eyes,
    // silky sculpted cheek locks (zero jagged black blobs!), high midnight-indigo forehead band & dynamic 7-strand ponytail!
    const bandG = sanitizeGeo(new THREE.TorusGeometry(0.123, 0.0095, 7, 22));
    const hb = addMesh(bandG, mats.fabricPrimary, 0, 0.092, -0.004, head, OUT_H);
    hb.rotation.x = Math.PI / 2 + 0.06;
    hb.scale.set(0.95, 1.02, 1.0);
    const plateG = sanitizeGeo(new THREE.BoxGeometry(0.048, 0.015, 0.010));
    addMesh(plateG, mats.secondary, 0, 0.095, 0.118, head, OUT_H);

    // Silky outline-free parted silver bangs swept gracefully above brows (100% open blue-moonlight eyes!)
    [
      [0.00, 0.123, 0.099, 0.072, 0.022, 0.012, 0.016, 0.014, -0.06, 0.04, -0.14, true],
      [-0.030, 0.122, 0.096, 0.075, 0.024, 0.012, 0.016, -0.018, -0.06, -0.18, 0.22, false],
      [0.032, 0.122, 0.096, 0.075, 0.024, 0.012, 0.016, 0.018, -0.06, 0.20, -0.22, true],
      [-0.062, 0.117, 0.086, 0.086, 0.026, 0.013, 0.016, -0.022, -0.05, -0.38, 0.28, false],
      [0.064, 0.117, 0.086, 0.088, 0.026, 0.013, 0.016, 0.024, -0.05, 0.40, -0.30, false]
    ].forEach((b) => bang(head, b[3], b[4], b[5], b[6], b[7], b[0], b[1], b[2], b[8], b[9], b[10], b[11] ? mats.hairSub : mats.hair));

    // Sleek sculpted wolf-cut cheek locks & swept crown volume (subtle clean edges)
    [
      [-0.104, 0.084, 0.044, 0.235, 0.030, 0.016, 0.016, -0.016, 0.05, -0.92, 0.10, false, OUT_H],
      [0.104, 0.084, 0.044, 0.235, 0.030, 0.016, 0.016, 0.016, 0.05, 0.92, -0.10, false, OUT_H],
      [-0.096, 0.076, 0.052, 0.185, 0.020, 0.012, 0.014, -0.014, 0.03, -0.72, 0.08, true, null],
      [0.096, 0.076, 0.052, 0.185, 0.020, 0.012, 0.014, 0.014, 0.03, 0.72, -0.08, true, null],
      [-0.114, 0.074, 0.002, 0.225, 0.034, 0.018, 0.018, -0.016, 0.10, -1.42, 0.12, false, OUT_H],
      [0.114, 0.074, 0.002, 0.225, 0.034, 0.018, 0.018, 0.016, 0.10, 1.42, -0.12, false, OUT_H],
      [-0.056, 0.142, -0.024, 0.165, 0.038, 0.020, 0.036, -0.024, -0.22, -1.25, 0.44, true, OUT_H],
      [0.056, 0.142, -0.024, 0.165, 0.038, 0.020, 0.036, 0.024, -0.22, 1.25, -0.44, true, OUT_H],
      [0.00, 0.150, -0.040, 0.165, 0.040, 0.021, 0.042, 0.012, 0.34, Math.PI, 0.05, false, OUT_H]
    ].forEach((b) => lock(head, b[3], b[4], b[5], b[6], b[7], b[0], b[1], b[2], b[8], b[9], b[10], b[11] ? mats.hairSub : mats.hair, 0.012, b[12]));

    // Dynamic 7-Strand High Samurai Wolf-Tail (streams dramatically when Haku dashes & slashes!)
    const pony = addJoint(head, 0, 0.080, -0.120);
    const claspG = sanitizeGeo(new THREE.CylinderGeometry(0.022, 0.025, 0.038, 10));
    const cl = addMesh(claspG, mats.fabricObi, 0, 0.01, -0.01, pony, OUT_H);
    cl.rotation.x = 1.2;
    [
      [0, 0.42, 0, 0.044],
      [-0.036, 0.37, -0.24, 0.038],
      [0.036, 0.37, 0.24, 0.038],
      [-0.020, 0.33, -0.11, 0.034],
      [0.020, 0.33, 0.11, 0.034],
      [-0.046, 0.28, -0.34, 0.028],
      [0.046, 0.28, 0.34, 0.028]
    ].forEach((p, idx) => {
      lock(pony, p[1], p[3], 0.022, 0.044, p[2] * 0.08, p[0], 0.02 - idx * 0.003, -0.015, 0.30 + (idx > 4 ? 0.14 : 0), Math.PI + p[2], 0, idx % 2 === 0 ? mats.hair : mats.hairSub, 0.026);
    });
    swayJoints.pony = pony;

  } else if (hs === 'smith') {
    // RENJI: Bold Fuller Swept-Back Charcoal-Silver Craftsman Hair + Crimson Hachimaki Headband!
    const hachiG = sanitizeGeo(new THREE.TorusGeometry(0.124, 0.012, 8, 22));
    const hc = addMesh(hachiG, mats.crimson, 0, 0.092, -0.004, head, OUT_H);
    hc.rotation.x = Math.PI / 2 + 0.08;
    hc.scale.set(0.95, 1.03, 1.0);
    const knotJ = addJoint(head, 0.035, 0.078, -0.135);
    addMesh(sanitizeGeo(new THREE.SphereGeometry(0.023, 8, 6)), mats.crimson, 0, 0, 0, knotJ, OUT_H);
    const kt1 = addMesh(makeClothPanelGeo(THREE, 0.028, 0.016, 0.18, 0.02), mats.crimson, -0.015, -0.01, -0.01, knotJ, OUT_H);
    kt1.rotation.z = -0.28;
    const kt2 = addMesh(makeClothPanelGeo(THREE, 0.026, 0.015, 0.15, 0.02), mats.crimson, 0.018, -0.01, -0.01, knotJ, OUT_H);
    kt2.rotation.z = 0.32;
    swayJoints.ribbons.push(knotJ);

    // Lush swept-back spiky smith locks above headband (100% open brow & fierce amber eyes!)
    [
      [0.00, 0.130, 0.072, 0.150, 0.044, 0.022, 0.044, 0.008, -2.02, 0.0, 0.04, true],
      [-0.046, 0.128, 0.064, 0.148, 0.042, 0.021, 0.040, -0.020, -1.96, -0.34, 0.22, false],
      [0.046, 0.128, 0.064, 0.148, 0.042, 0.021, 0.040, 0.020, -1.96, 0.34, -0.22, true],
      [-0.088, 0.118, 0.040, 0.152, 0.042, 0.021, 0.034, -0.022, -1.78, -0.82, 0.36, false],
      [0.088, 0.118, 0.040, 0.152, 0.042, 0.021, 0.034, 0.022, -1.78, 0.82, -0.36, false],
      [-0.108, 0.078, 0.032, 0.155, 0.028, 0.015, 0.016, -0.012, 0.06, -1.04, 0.10, true],
      [0.108, 0.078, 0.032, 0.155, 0.028, 0.015, 0.016, 0.012, 0.06, 1.04, -0.10, true],
      [0.00, 0.152, -0.028, 0.175, 0.048, 0.024, 0.048, 0.0, 0.42, Math.PI, 0.0, false],
      [-0.058, 0.142, -0.046, 0.168, 0.044, 0.022, 0.042, -0.02, 0.38, Math.PI - 0.45, 0.18, false],
      [0.058, 0.142, -0.046, 0.168, 0.044, 0.022, 0.042, 0.02, 0.38, Math.PI + 0.45, -0.18, false]
    ].forEach((b) => lock(head, b[3], b[4], b[5], b[6], b[7], b[0], b[1], b[2], b[8], b[9], b[10], b[11] ? mats.hairSub : mats.hair));

    const lowTail = addJoint(head, 0, 0.01, -0.128);
    lock(lowTail, 0.20, 0.046, 0.026, 0.030, 0, 0, 0.01, 0, 0.28, Math.PI, 0);
    swayJoints.pony = lowTail;

  } else if (hs === 'elder') {
    // ELDER GENKEI: Ceremonial White Topknot + Swept-Back Temples + Sculpted Mustache Wings & Braided Beard!
    const bunJ = addJoint(head, 0, 0.154, -0.035);
    const bunG = sanitizeGeo(new THREE.SphereGeometry(0.054, 14, 12));
    const bun = addMesh(bunG, mats.hair, 0, 0.018, 0, bunJ, OUT_H);
    bun.scale.set(0.86, 1.16, 1.06);
    const ringG = sanitizeGeo(new THREE.CylinderGeometry(0.030, 0.034, 0.026, 12));
    addMesh(ringG, mats.gold, 0, -0.012, 0, bunJ, OUT_H);
    const pinG = sanitizeGeo(new THREE.CylinderGeometry(0.005, 0.005, 0.155, 6));
    const pin = addMesh(pinG, mats.gold, 0, 0.005, 0, bunJ);
    pin.rotation.z = Math.PI / 2;

    [-1, 1].forEach((s) => {
      lock(head, 0.21, 0.030, 0.016, 0.016, -s * 0.012, s * 0.106, 0.080, 0.034, 0.08, s * 1.02, -s * 0.10, mats.hair, 0, OUT_H);
      lock(head, 0.36, 0.038, 0.021, 0.026, 0, s * 0.054, 0.038, -0.106, 0.16, Math.PI + s * 0.18, 0);
    });
    lock(head, 0.38, 0.044, 0.023, 0.028, 0, 0, 0.040, -0.114, 0.16, Math.PI, 0);

    // 3D Sculpted White Mustache Wings + Articulated Flowing Braided Beard (no heavy outline over mouth!)
    [-1, 1].forEach((s) => {
      const mLock = bang(head, 0.076, 0.018, 0.010, 0.013, s * 0.016, s * 0.014, -0.048, 0.104, -0.15, s * 0.35, s * 1.12, mats.hairSub);
      mLock.castShadow = false;
    });

    const beardJ = addJoint(head, 0, -0.084, 0.086);
    lock(beardJ, 0.28, 0.040, 0.024, 0.022, 0, 0, 0, 0, -0.06, 0, 0, mats.hair, 0, OUT_H);
    lock(beardJ, 0.23, 0.030, 0.018, 0.018, -0.01, -0.018, 0.01, -0.005, -0.05, -0.12, 0.05, mats.hairSub, 0, null);
    lock(beardJ, 0.23, 0.030, 0.018, 0.018, 0.01, 0.018, 0.01, -0.005, -0.05, 0.12, -0.05, mats.hairSub, 0, null);
    const bClasp = sanitizeGeo(new THREE.CylinderGeometry(0.018, 0.016, 0.022, 10));
    addMesh(bClasp, mats.gold, 0, -0.200, 0.016, beardJ, OUT_H);
    swayJoints.beard = beardJ;

  } else if (hs === 'guard') {
    // TAKESHI: Short Parted Bangs + Raised Tilted Lacquered Jingasa Guard Hat (clear of eyes!)
    [
      [0.00, 0.120, 0.098, 0.068, 0.023, 0.012, 0.015, 0.008, -0.06, 0.0, 0.06],
      [-0.042, 0.118, 0.090, 0.072, 0.024, 0.012, 0.015, -0.014, -0.06, -0.26, 0.16],
      [0.042, 0.118, 0.090, 0.072, 0.024, 0.012, 0.015, 0.014, -0.06, 0.26, -0.16]
    ].forEach((b) => bang(head, b[3], b[4], b[5], b[6], b[7], b[0], b[1], b[2], b[8], b[9], b[10]));
    [-1, 1].forEach((s) => {
      lock(head, 0.150, 0.028, 0.015, 0.013, -s * 0.010, s * 0.104, 0.078, 0.038, 0.06, s * 0.96, -s * 0.08, mats.hair, 0, OUT_H);
    });

    const helm = addJoint(head, 0, 0.128, -0.012);
    helm.rotation.x = -0.18;
    const hatGeo = makeConicalHatGeo(THREE, 0.250, 0.115);
    addMesh(hatGeo, mats.dark, 0, 0, 0, helm, OUT_H);
    const rimTorus = sanitizeGeo(new THREE.TorusGeometry(0.246, 0.008, 6, 22));
    const rt = addMesh(rimTorus, mats.gold, 0, -0.020, 0, helm);
    rt.rotation.x = Math.PI / 2;
    const crestG = sanitizeGeo(new THREE.TorusGeometry(0.036, 0.007, 6, 14, Math.PI * 1.35));
    const cr = addMesh(crestG, mats.gold, 0, 0.056, 0.140, helm, OUT_H);
    cr.rotation.set(-0.35, 0, Math.PI * 0.82);

  } else if (hs === 'bun') {
    // MEI: Parted Soft Curtain Bangs Above Brows + Lush High Odango Bun & Kanzashi!
    [
      [-0.026, 0.122, 0.096, 0.072, 0.025, 0.012, 0.015, -0.014, -0.05, -0.15, 0.18],
      [0.026, 0.122, 0.096, 0.072, 0.025, 0.012, 0.015, 0.014, -0.05, 0.15, -0.18],
      [-0.058, 0.116, 0.086, 0.082, 0.026, 0.012, 0.015, -0.018, -0.05, -0.34, 0.22],
      [0.058, 0.116, 0.086, 0.082, 0.026, 0.012, 0.015, 0.018, -0.05, 0.34, -0.22]
    ].forEach((b) => bang(head, b[3], b[4], b[5], b[6], b[7], b[0], b[1], b[2], b[8], b[9], b[10]));
    [-1, 1].forEach((s) => {
      lock(head, 0.210, 0.027, 0.015, 0.015, -s * 0.012, s * 0.102, 0.078, 0.042, 0.04, s * 0.84, -s * 0.08, mats.hair, 0.018, OUT_H);
      lock(head, 0.165, 0.018, 0.011, 0.012, -s * 0.010, s * 0.092, 0.074, 0.052, 0.02, s * 0.62, -s * 0.05, mats.hairSub, 0.014, null);
    });

    const bunG = sanitizeGeo(new THREE.SphereGeometry(0.066, 16, 12));
    const wrapG = sanitizeGeo(new THREE.TorusGeometry(0.054, 0.011, 7, 16));
    const bCenter = addMesh(bunG, mats.hair, 0, 0.142, -0.066, head, OUT_H);
    const wr = addMesh(wrapG, mats.fabricObi, 0, 0.122, -0.052, head, OUT_H);
    wr.rotation.x = 1.15;
    bCenter.receiveShadow = false;
    const stickG = sanitizeGeo(new THREE.CylinderGeometry(0.004, 0.004, 0.21, 6));
    const st1 = addMesh(stickG, mats.gold, 0, 0.142, -0.066, head);
    st1.rotation.set(0.2, 0.25, 1.15);
    const beadG = sanitizeGeo(new THREE.SphereGeometry(0.014, 8, 6));
    addMesh(beadG, mats.sakura, 0.094, 0.182, -0.046, head, OUT_H);

  } else if (hs === 'braid') {
    // HANA: Delicate Airy Bangs Above Brows + Lush Floral Over-Shoulder Side Braid!
    [
      [0.00, 0.122, 0.098, 0.070, 0.023, 0.012, 0.015, 0.006, -0.05, 0.04, 0.04],
      [-0.034, 0.120, 0.092, 0.076, 0.024, 0.012, 0.015, -0.014, -0.05, -0.20, 0.16],
      [0.036, 0.120, 0.092, 0.076, 0.024, 0.012, 0.015, 0.014, -0.05, 0.20, -0.16],
      [-0.064, 0.114, 0.084, 0.082, 0.024, 0.012, 0.014, -0.018, -0.04, -0.34, 0.20],
      [0.064, 0.114, 0.084, 0.082, 0.024, 0.012, 0.014, 0.018, -0.04, 0.34, -0.20]
    ].forEach((b) => bang(head, b[3], b[4], b[5], b[6], b[7], b[0], b[1], b[2], b[8], b[9], b[10]));
    lock(head, 0.200, 0.028, 0.015, 0.015, -0.012, -0.102, 0.080, 0.042, 0.04, -0.86, 0.08, mats.hair, 0.014, OUT_H);

    const braidJ = addJoint(head, 0.098, 0.026, 0.016);
    const puffG = sanitizeGeo(new THREE.SphereGeometry(0.034, 12, 8));
    const flwG = sanitizeGeo(new THREE.SphereGeometry(0.014, 7, 6));
    for (let i = 0; i < 6; i++) {
      const y = -i * 0.047;
      const z = i * 0.018;
      const x = i * 0.006;
      const seg = addMesh(puffG, i % 2 === 0 ? mats.hair : mats.hairSub, x, y, z, braidJ, OUT_H);
      seg.scale.set(0.96, 0.86, 0.86);
      seg.receiveShadow = false;
      if (i === 1 || i === 3) {
        addMesh(flwG, i === 1 ? mats.sakura : mats.gold, x + 0.025, y, z + 0.019, braidJ, OUT_H);
      }
    }
    lock(braidJ, 0.12, 0.028, 0.016, 0.018, 0.01, 0.032, -0.26, 0.105, -0.25, 0.2, 0, mats.hair);
    swayJoints.sideLocks.push({ j: braidJ, side: 1, baseZ: 0 });

    const flClip = addJoint(head, -0.106, 0.098, 0.042);
    for (let k = 0; k < 5; k++) {
      const a = (k * TAU) / 5;
      const pm = addMesh(flwG, mats.sakura, -0.005, Math.sin(a) * 0.019, Math.cos(a) * 0.019, flClip, OUT_H);
      pm.scale.set(0.5, 0.9, 1.1);
    }
    addMesh(flwG, mats.gold, -0.010, 0, 0, flClip);

  } else if (hs === 'fisher') {
    // KEN: Short Tousled Bangs + Tilted-Back Woven Bamboo Sugegasa Hat (clear face!)
    [
      [-0.014, 0.120, 0.098, 0.072, 0.025, 0.012, 0.015, 0.012, -0.06, 0.06, -0.12],
      [0.038, 0.118, 0.092, 0.074, 0.024, 0.012, 0.015, 0.016, -0.06, 0.24, -0.18],
      [-0.048, 0.116, 0.088, 0.074, 0.024, 0.012, 0.015, -0.016, -0.06, -0.28, 0.18]
    ].forEach((b) => bang(head, b[3], b[4], b[5], b[6], b[7], b[0], b[1], b[2], b[8], b[9], b[10]));
    [-1, 1].forEach((s) => {
      lock(head, 0.150, 0.028, 0.015, 0.013, -s * 0.010, s * 0.104, 0.076, 0.036, 0.05, s * 0.96, -s * 0.08, mats.hair, 0, OUT_H);
    });

    const hatJ = addJoint(head, 0, 0.132, -0.016);
    hatJ.rotation.x = -0.20;
    const hatGeo = makeConicalHatGeo(THREE, 0.300, 0.142);
    addMesh(hatGeo, mats.fabricObi, 0, 0, 0, hatJ, OUT_H);
    const bandT = sanitizeGeo(new THREE.TorusGeometry(0.120, 0.010, 6, 18));
    const bt = addMesh(bandT, mats.fabricPrimary, 0, 0.063, 0, hatJ);
    bt.rotation.x = Math.PI / 2;

  } else if (hs === 'kid') {
    // HARU: High Sunny Headband (y=0.092) + Tousled Spiky Boy Bangs Above Brows + Bouncy Ahoge!
    const bandG = sanitizeGeo(new THREE.TorusGeometry(0.121, 0.011, 7, 18));
    const hb = addMesh(bandG, mats.secondary, 0, 0.092, -0.004, head, OUT_H);
    hb.rotation.x = Math.PI / 2 + 0.06;
    hb.scale.set(0.95, 1.02, 1.0);

    [
      [0.00, 0.124, 0.096, 0.070, 0.025, 0.013, 0.018, 0.010, -0.10, 0.0, 0.10],
      [-0.040, 0.120, 0.088, 0.074, 0.025, 0.013, 0.016, -0.018, -0.08, -0.30, 0.22],
      [0.040, 0.120, 0.088, 0.074, 0.025, 0.013, 0.016, 0.018, -0.08, 0.30, -0.22]
    ].forEach((b) => bang(head, b[3], b[4], b[5], b[6], b[7], b[0], b[1], b[2], b[8], b[9], b[10]));
    [
      [-0.098, 0.086, 0.036, 0.140, 0.030, 0.016, 0.016, -0.018, 0.05, -1.00, 0.20],
      [0.098, 0.086, 0.036, 0.140, 0.030, 0.016, 0.016, 0.018, 0.05, 1.00, -0.20],
      [-0.055, 0.142, -0.020, 0.145, 0.036, 0.019, 0.036, -0.025, -0.32, -1.25, 0.52],
      [0.055, 0.142, -0.020, 0.145, 0.036, 0.019, 0.036, 0.025, -0.32, 1.25, -0.52]
    ].forEach((b) => lock(head, b[3], b[4], b[5], b[6], b[7], b[0], b[1], b[2], b[8], b[9], b[10]));

    const ahoge = addJoint(head, 0.012, 0.150, 0.015);
    lock(ahoge, 0.102, 0.019, 0.011, 0.048, 0.028, 0, 0, 0, -2.42, 0.28, 0.22, mats.hairSub, 0, OUT_H);
    swayJoints.ahoge = ahoge;

  } else {
    // DAIKI (woodcutter): Raised Sweat-Bandana (y=0.094) + Swept-Back Forester Hair!
    const bandG = sanitizeGeo(new THREE.TorusGeometry(0.123, 0.012, 7, 20));
    const hb = addMesh(bandG, mats.sock, 0, 0.094, -0.004, head, OUT_H);
    hb.rotation.x = Math.PI / 2 + 0.06;
    hb.scale.set(0.95, 1.02, 1.0);
    [
      [-0.012, 0.130, 0.076, 0.138, 0.036, 0.019, 0.032, 0.016, -2.02, 0.08, -0.12],
      [0.046, 0.126, 0.070, 0.135, 0.034, 0.018, 0.030, 0.018, -1.96, 0.34, -0.22],
      [-0.054, 0.126, 0.068, 0.135, 0.034, 0.018, 0.030, -0.018, -1.96, -0.34, 0.22],
      [-0.106, 0.082, 0.034, 0.150, 0.030, 0.016, 0.015, -0.012, 0.08, -1.02, 0.12],
      [0.106, 0.082, 0.034, 0.150, 0.030, 0.016, 0.015, 0.012, 0.08, 1.02, -0.12],
      [0.00, 0.146, -0.035, 0.160, 0.042, 0.021, 0.038, 0.01, 0.36, Math.PI, 0.0]
    ].forEach((b) => lock(head, b[3], b[4], b[5], b[6], b[7], b[0], b[1], b[2], b[8], b[9], b[10]));
  }
  void OUT_C;
}

/* ===== SIGNATURE 3D PROPS & LAYERED PLEATED OUTFIT BUILDER ===== */
function attachCharacterOutfitAndProps(B, def, spec, rig, mats) {
  const { THREE, addMesh, addJoint, OUT_CLOTH, OUT_SKIN } = B;
  const OUT_C = OUT_CLOTH || B.OUT_FINE;
  const OUT_S = OUT_SKIN || OUT_C;
  const id = def.id;

  if (id === 'ayaka') {
    // 1. 16-Pleat Deeply Shaded Crimson Miko Hakama + Ornate Gold-Brocade Obi Sash & Layered Back Bow!
    const hakamaG = makePleatedSkirtGeo(THREE, 0.124, 0.275, 0.68, 16, 0.019, 0.80);
    addMesh(hakamaG, mats.fabricSecondary, 0, 0.058, 0, rig.hips, OUT_C);

    // Ornate Gold-Brocade Obi Waist Sash (sculpted cinched hourglass lathe)
    const obiG = makeLatheProfileGeo(THREE, [
      [0.134, -0.058], [0.122, 0.0], [0.118, 0.058]
    ], 18, 0.75, true);
    addMesh(obiG, mats.fabricObi, 0, 0.072, 0, rig.spine, OUT_C);

    // Layered Traditional Miko Back Obi Bow (bunko-musubi) + draped ribbons
    const bow = addJoint(rig.spine, 0, 0.088, -0.104);
    addMesh(sanitizeGeo(new THREE.BoxGeometry(0.044, 0.058, 0.042)), mats.fabricObi, 0, 0.008, 0.004, bow, OUT_C);
    [-1, 1].forEach((s) => {
      const wG = makeClothPanelGeo(THREE, 0.058, 0.076, 0.118, 0.016);
      const wm = addMesh(wG, mats.fabricSecondary, s * 0.022, 0.024, 0, bow, OUT_C);
      wm.rotation.z = s * 1.24;
      const str = addMesh(makeClothPanelGeo(THREE, 0.052, 0.036, 0.26, -0.020), mats.fabricSecondary, s * 0.036, -0.015, -0.012, bow, OUT_C);
      str.rotation.z = s * 0.13;
    });

    // Flush Curved Miko Kimono Neckline Collar (crimson juban inner rim + ivory silk collar wrap strictly ABOVE bust, zero clipping!)
    const mikoCollarIn = makeLatheProfileGeo(THREE, [[0.098, 0.232], [0.064, 0.264]], 16, 0.76, true);
    addMesh(mikoCollarIn, mats.crimson, 0, 0, 0.005, rig.chest);
    const mikoCollarOut = makeLatheProfileGeo(THREE, [[0.130, 0.212], [0.118, 0.238], [0.096, 0.256]], 16, 0.74, true);
    addMesh(mikoCollarOut, mats.fabricPrimary, 0, 0, 0.004, rig.chest, OUT_C);
    // Delicate crimson silk chest-tie bow (eri-himo) resting flush on upper sternum
    const mikoKnot = addJoint(rig.chest, 0, 0.222, 0.104);
    addMesh(sanitizeGeo(new THREE.SphereGeometry(0.011, 8, 6)), mats.crimson, 0, 0, 0, mikoKnot);
    addMesh(sanitizeGeo(new THREE.BoxGeometry(0.044, 0.014, 0.010)), mats.crimson, 0, 0, -0.002, mikoKnot);

    // Graceful Flared Draping Furisode Miko Kimono Sleeves with Crimson Inner Cuff Lining!
    [0, 1].forEach((ai) => {
      const slvG = makeKimonoSleeveGeo(THREE, 0.20, 0.30, 0.078);
      const slv = addMesh(slvG, mats.fabricPrimary, 0, -0.105, -0.016, rig.arm[ai].up, OUT_C);
      slv.rotation.x = Math.PI / 2;
      const hemG = sanitizeGeo(new THREE.BoxGeometry(0.082, 0.26, 0.018));
      addMesh(hemG, mats.crimson, 0, -0.135, -0.114, rig.arm[ai].up);
    });

    // Sacred Gohei Purification Wand with Fluttering Paper Shide Streamers in Right Hand!
    const wand = addJoint(rig.arm[0].hand, 0, -0.038, 0.022);
    wand.rotation.set(Math.PI / 2 - 0.35, 0, -0.10);
    addMesh(sanitizeGeo(new THREE.CylinderGeometry(0.012, 0.014, 0.68, 8)), mats.wood, 0, 0.22, 0, wand, OUT_C);
    addMesh(sanitizeGeo(new THREE.CylinderGeometry(0.017, 0.017, 0.036, 8)), mats.gold, 0, 0.54, 0, wand, OUT_C);
    addMesh(sanitizeGeo(new THREE.OctahedronGeometry(0.024, 0)), mats.gold, 0, 0.58, 0, wand, OUT_C);

    rig.shideStreamers = [];
    [-1, 1].forEach((s) => {
      const shJ = addJoint(wand, s * 0.022, 0.53, 0);
      for (let seg = 0; seg < 4; seg++) {
        const zig = sanitizeGeo(new THREE.BoxGeometry(0.052, 0.078, 0.008));
        const zm = addMesh(zig, seg === 3 ? mats.gold : mats.white, s * (0.028 + seg * 0.018), -0.035 - seg * 0.062, 0, shJ, OUT_C);
        zm.rotation.z = s * (seg % 2 === 0 ? 0.36 : -0.32);
        zm.receiveShadow = false;
      }
      rig.shideStreamers.push({ j: shJ, side: s });
    });
    rig.prop = wand;

  } else if (id === 'renji') {
    // 2. Sculpted Trapezius + Contoured Weathered Riveted Leather Smith Apron + Wrapped Sarashi Bandages + War-Hammer!
    [-1, 1].forEach((s) => {
      const trap = addMesh(sanitizeGeo(new THREE.SphereGeometry(0.068, 12, 8)), mats.fabricPrimary, s * 0.165, 0.258, -0.004, rig.chest, OUT_C);
      trap.scale.set(1.24, 0.72, 0.96);
      const strap = addMesh(sanitizeGeo(new THREE.BoxGeometry(0.044, 0.175, 0.020)), mats.fabricSecondary, s * 0.090, 0.232, 0.088, rig.chest, OUT_C);
      strap.rotation.set(-0.46, -s * 0.14, s * 0.08);
    });

    // Contoured curved riveted leather smith chest bib hugging muscular chest
    const bibArc = sanitizeGeo(new THREE.CylinderGeometry(0.214, 0.168, 0.245, 16, 2, false, -0.70, 1.40));
    const bib = addMesh(bibArc, mats.fabricSecondary, 0, 0.132, 0.006, rig.chest, OUT_C);
    bib.scale.z = 0.72;
    [-0.082, 0.082].forEach((rx) => {
      addMesh(sanitizeGeo(new THREE.SphereGeometry(0.011, 7, 6)), mats.gold, rx, 0.218, 0.132, rig.chest);
    });

    // Contoured weathered riveted leather smith lower apron wrapped in a joint Group so batchRig remaps its leather UV atlas!
    const apJ = addJoint(rig.hips, 0, 0.056, 0.118);
    const apronSkirt = makeClothPanelGeo(THREE, 0.29, 0.35, 0.42, 0.020);
    addMesh(apronSkirt, mats.fabricSecondary, 0, 0, 0, apJ, OUT_C);
    rig.coatPanels.push(apJ);

    const beltG = makeLatheProfileGeo(THREE, [[0.172, -0.028], [0.174, 0.028]], 16, 0.78, true);
    addMesh(beltG, mats.dark, 0, 0.075, 0, rig.hips, OUT_C);
    addMesh(sanitizeGeo(new THREE.BoxGeometry(0.070, 0.058, 0.026)), mats.gold, 0, 0.075, 0.136, rig.hips, OUT_C);

    // Fuller pleated hemp blacksmith trousers (nikkapokka) + wrapped sarashi shin bindings!
    [0, 1].forEach((li) => {
      const bagPant = makePleatedSkirtGeo(THREE, 0.086, 0.124, 0.44, 10, 0.010, 0.94);
      addMesh(bagPant, mats.fabricPrimary, 0, 0.01, 0, rig.leg[li].hip, OUT_C);
      const wrapShin = makeSculptedShinPartGeo(THREE, 0.064, 0.062, 0.050, -0.05, -0.26);
      addMesh(wrapShin, mats.fabricObi, 0, 0, 0, rig.leg[li].knee, OUT_C);
    });

    // Rolled workshop cuffs + wrapped white sarashi forearm bandages + iron smith bracers
    [0, 1].forEach((ai) => {
      const cuffRoll = makeLatheProfileGeo(THREE, [[spec.armR * 1.12, -0.075], [spec.armR * 1.18, -0.025]], 12, 0.95, true);
      addMesh(cuffRoll, mats.fabricPrimary, 0, 0, 0, rig.arm[ai].up, OUT_C);
      const wrapFore = makeSculptedArmGeo(THREE, spec.armR * 0.96, spec.armR * 0.92, spec.armR * 0.80, 0.155, true);
      addMesh(wrapFore, mats.fabricObi, 0, -0.075, 0, rig.arm[ai].el, OUT_C);
      const bracer = makeLatheProfileGeo(THREE, [[spec.armR * 0.88, -0.228], [spec.armR * 0.96, -0.172]], 10, 0.94, true);
      addMesh(bracer, mats.dark, 0, 0, 0, rig.arm[ai].el, OUT_C);
    });

    // Right Hand: Glowing Molten-Rune Forged War-Hammer!
    const ham = addJoint(rig.arm[0].hand, 0, -0.042, 0.020);
    ham.rotation.set(Math.PI / 2 + 0.15, 0, 0);
    addMesh(sanitizeGeo(new THREE.CylinderGeometry(0.018, 0.020, 0.52, 8)), mats.wood, 0, 0.14, 0, ham, OUT_C);
    addMesh(sanitizeGeo(new THREE.CylinderGeometry(0.025, 0.025, 0.045, 8)), mats.gold, 0, 0.34, 0, ham, OUT_C);
    const headB = sanitizeGeo(new THREE.BoxGeometry(0.15, 0.115, 0.24));
    addMesh(headB, mats.dark, 0, 0.40, 0, ham, OUT_C);
    const faceG = sanitizeGeo(new THREE.BoxGeometry(0.132, 0.096, 0.028));
    addMesh(faceG, mats.glowOrange, 0, 0.40, 0.122, ham).castShadow = false;
    addMesh(faceG, mats.glowOrange, 0, 0.40, -0.122, ham).castShadow = false;
    const strikeTip = addJoint(ham, 0, 0.40, 0.135);
    rig.hammerTip = strikeTip;
    rig.prop = ham;

    // Left Hand: Iron Tongs gripping a Glowing Red-Hot Forged Katana Billet!
    const tongs = addJoint(rig.arm[1].hand, 0, -0.04, 0.02);
    tongs.rotation.set(Math.PI / 2, 0, 0);
    addMesh(sanitizeGeo(new THREE.BoxGeometry(0.024, 0.28, 0.018)), mats.dark, 0, 0.10, 0, tongs, OUT_C);
    const hotBlade = sanitizeGeo(new THREE.BoxGeometry(0.014, 0.44, 0.042));
    const hb = addMesh(hotBlade, mats.glowOrange, 0, 0.42, 0, tongs, OUT_C);
    hb.castShadow = false;
    rig.anvilTarget = addJoint(tongs, 0, 0.38, 0);

  } else if (id === 'sora') {
    // 3. 16-Pleat Burgundy-Gold Skirt + Flared Emerald Alchemist Capelet (Star/Rune Trim!) + Stitched Leather Satchel + Elixir Flask!
    const skirtG = makePleatedSkirtGeo(THREE, 0.104, 0.228, 0.28, 16, 0.018, 0.82);
    addMesh(skirtG, mats.fabricSecondary, 0, 0.056, 0, rig.hips, OUT_C);

    // Sculpted Flared Emerald Alchemist Capelet with Golden Star/Rune Border + Pink Ribbon Collar Bow
    const capeG = makePleatedSkirtGeo(THREE, 0.108, 0.225, 0.165, 12, 0.011, 0.78);
    addMesh(capeG, mats.fabricPrimary, 0, 0.258, -0.004, rig.chest, OUT_C);
    const collarBow = addJoint(rig.chest, 0, 0.224, 0.098);
    addMesh(sanitizeGeo(new THREE.BoxGeometry(0.076, 0.032, 0.018)), mats.sakura, 0, 0, 0, collarBow, OUT_C);
    addMesh(sanitizeGeo(new THREE.SphereGeometry(0.014, 7, 6)), mats.gold, 0, 0, 0.01, collarBow);

    // Stitched Leather Belt, Diagonal Bandolier & Hip Satchel with Brass Buckles + 3 Glowing Potion Vials!
    const beltG = makeLatheProfileGeo(THREE, [[0.118, -0.020], [0.115, 0.020]], 16, 0.78, true);
    addMesh(beltG, mats.fabricObiTop, 0, 0.068, 0, rig.hips, OUT_C);
    addMesh(sanitizeGeo(new THREE.BoxGeometry(0.036, 0.034, 0.018)), mats.gold, 0, 0.068, 0.095, rig.hips);

    const strap = addMesh(sanitizeGeo(new THREE.BoxGeometry(0.030, 0.32, 0.155)), mats.fabricObiTop, 0, 0.13, 0.01, rig.chest, OUT_C);
    strap.rotation.z = 0.56;
    const bag = addMesh(sanitizeGeo(new THREE.BoxGeometry(0.088, 0.138, 0.148)), mats.fabricObiTop, 0.148, 0.018, -0.01, rig.hips, OUT_C);
    bag.rotation.z = -0.14;
    addMesh(sanitizeGeo(new THREE.BoxGeometry(0.026, 0.038, 0.038)), mats.gold, 0.194, 0.030, -0.01, rig.hips);

    const vialCols = [mats.crimson, mats.glowCyan, mats.gold];
    const vialG = sanitizeGeo(new THREE.CylinderGeometry(0.014, 0.016, 0.052, 8));
    for (let v = 0; v < 3; v++) {
      const vm = addMesh(vialG, vialCols[v], -0.125 + v * 0.036, 0.068, 0.106 - v * 0.012, rig.hips, OUT_C);
      vm.rotation.z = 0.18;
      vm.castShadow = false;
    }

    // Glowing Swirling Emerald-Sakura Alchemy Elixir Flask in Right Hand!
    const flask = addJoint(rig.arm[0].hand, 0, -0.045, 0.038);
    const bulbOuter = sanitizeGeo(new THREE.SphereGeometry(0.068, 14, 12));
    const coreLiq = sanitizeGeo(new THREE.SphereGeometry(0.054, 12, 10));
    const sakuraBubble = sanitizeGeo(new THREE.OctahedronGeometry(0.024, 0));
    const liq = addMesh(coreLiq, mats.glowEmerald, 0, -0.02, 0, flask, OUT_C);
    liq.castShadow = false;
    const bub = addMesh(sakuraBubble, mats.sakura, 0, -0.015, 0, flask);
    bub.castShadow = false;
    const glassMat = new THREE.MeshBasicMaterial({ color: 0xdffcff, transparent: true, opacity: 0.30 });
    B.trackMat(glassMat);
    addMesh(bulbOuter, glassMat, 0, -0.02, 0, flask).castShadow = false;
    addMesh(sanitizeGeo(new THREE.CylinderGeometry(0.020, 0.024, 0.055, 10)), mats.white, 0, 0.052, 0, flask, OUT_C);
    addMesh(sanitizeGeo(new THREE.TorusGeometry(0.024, 0.006, 6, 12)), mats.gold, 0, 0.045, 0, flask).rotation.x = Math.PI / 2;
    addMesh(sanitizeGeo(new THREE.CylinderGeometry(0.017, 0.014, 0.028, 8)), mats.wood, 0, 0.084, 0, flask, OUT_C);
    rig.elixirCore = bub;
    rig.prop = flask;

  } else if (id === 'haku') {
    // 4. Sleek Midnight-Indigo Seigaiha Haori + Woven Violet-Silver Obi + Seamless Full-Length 16-Pleat Charcoal Samurai Hakama + Nodachi!
    const obiSash = makeLatheProfileGeo(THREE, [[0.144, -0.054], [0.136, 0.0], [0.138, 0.054]], 18, 0.77, true);
    addMesh(obiSash, mats.fabricObi, 0, 0.075, 0, rig.hips, OUT_C);
    // Single seamless full-length 16-pleat charcoal samurai hakama (eliminates mid-thigh horizontal cutoff seam!)
    const fullHakama = makePleatedSkirtGeo(THREE, 0.138, 0.252, 0.62, 16, 0.017, 0.80);
    addMesh(fullHakama, mats.fabricSecondary, 0, 0.048, 0, rig.hips, OUT_C);

    // Sleek Indigo-Silver Wrapped Shin Greaves (Suneate) below hakama hem!
    [0, 1].forEach((li) => {
      const greave = makeSculptedShinPartGeo(THREE, 0.056, 0.054, 0.042, -0.14, -0.36);
      addMesh(greave, mats.fabricPrimary, 0, 0, 0, rig.leg[li].knee, OUT_C);
      const shinBand = makeLatheProfileGeo(THREE, [[0.055, -0.185], [0.055, -0.165]], 12, 0.96, true);
      addMesh(shinBand, mats.fabricObi, 0, 0, 0, rig.leg[li].knee);
    });

    // Paired Flowing Midnight-Indigo Seigaiha Haori Coat-Tails (2 crisp articulated left/right sway groups!)
    [-1, 1].forEach((s) => {
      const tg = addJoint(rig.hips, s * 0.115, 0.062, -0.048);
      tg.rotation.y = s * 0.16;
      const sideTail = addMesh(makeClothPanelGeo(THREE, 0.175, 0.215, 0.44, 0.020), mats.fabricPrimary, s * 0.020, 0, 0.025, tg, OUT_C);
      sideTail.rotation.y = s * 0.22;
      const backTail = addMesh(makeClothPanelGeo(THREE, 0.165, 0.200, 0.44, -0.018), mats.fabricPrimary, -s * 0.048, 0, -0.068, tg, OUT_C);
      backTail.rotation.y = -s * 0.08;
      rig.coatPanels.push(tg);
    });

    // Flush Contoured Layered Samurai Collar + Curved Chest-Hugging Brocade Haori Lapels & Haori-Himo Clasp (zero protruding chest blocks!)
    const cordG = sanitizeGeo(new THREE.CylinderGeometry(0.0055, 0.0055, 0.084, 8));
    const cord = addMesh(cordG, mats.secondary, 0, 0.168, 0.136, rig.chest);
    cord.rotation.z = Math.PI / 2;
    addMesh(sanitizeGeo(new THREE.OctahedronGeometry(0.013, 0)), mats.accent, 0, 0.168, 0.141, rig.chest);

    // Curved concentric throat/collar layers hugging Haku's upper chest seamlessly
    const hakuColIn = makeLatheProfileGeo(THREE, [[0.116, 0.242], [0.082, 0.278]], 16, 0.72, true);
    addMesh(hakuColIn, mats.sock, 0, 0, 0.004, rig.chest);
    // Flush contoured brocade haori lapel arcs hugging chest curvature (open front center V, zero chest clipping!)
    [-1, 1].forEach((s) => {
      const thetaStart = s > 0 ? 0.18 : -0.44;
      const lapArc = sanitizeGeo(new THREE.CylinderGeometry(spec.chestRTop * 1.03, spec.chestRBot * 1.03, spec.chestH * 0.86, 8, 2, true, thetaStart, 0.26));
      const lapM = addMesh(lapArc, mats.fabricObi, 0, spec.chestH * 0.45, 0.003, rig.chest);
      lapM.scale.z = 0.785;

      // Tucked Seamless Seigaiha Haori shoulder drape + flared samurai haori sleeves
      const ai = s < 0 ? 0 : 1;
      const shCap = addMesh(sanitizeGeo(new THREE.SphereGeometry(0.064, 12, 8)), mats.fabricPrimary, -s * 0.028, 0.002, 0, rig.arm[ai].sh, OUT_C);
      shCap.scale.set(1.12, 0.90, 0.98);
      const slv = addMesh(makeKimonoSleeveGeo(THREE, 0.20, 0.23, 0.082), mats.fabricPrimary, 0, -0.095, -0.010, rig.arm[ai].up, OUT_C);
      slv.rotation.x = Math.PI / 2;
    });

    // Flowing Indigo-Violet Samurai Scarf
    const scMount = addJoint(rig.chest, 0, 0.278, -0.006);
    const scRing = addMesh(sanitizeGeo(new THREE.TorusGeometry(0.094, 0.026, 9, 18)), mats.fabricObi, 0, 0.01, 0.01, scMount, OUT_C);
    scRing.rotation.x = Math.PI / 2 + 0.12;
    const scTailGroup = addJoint(scMount, 0, -0.015, -0.088);
    addMesh(makeClothPanelGeo(THREE, 0.095, 0.056, 0.45, -0.026), mats.fabricObi, -0.034, 0, 0, scTailGroup, OUT_C);
    addMesh(makeClothPanelGeo(THREE, 0.085, 0.050, 0.36, -0.022), mats.fabricObi, 0.036, 0, 0.006, scTailGroup, OUT_C);
    rig.scarfTails.push(scTailGroup);

    // Left Hip Lacquered Katana Scabbard (Saya)
    const saya = addJoint(rig.hips, 0.148, 0.03, -0.04);
    saya.rotation.set(0.62, 0.08, -0.12);
    const sayaG = sanitizeGeo(new THREE.CylinderGeometry(0.018, 0.015, 0.96, 8));
    addMesh(sayaG, mats.dark, 0, -0.32, 0, saya, OUT_C).scale.z = 1.45;
    addMesh(sanitizeGeo(new THREE.CylinderGeometry(0.022, 0.022, 0.045, 8)), mats.fabricObi, 0, 0.04, 0, saya, OUT_C);

    // Right Hand: Gleaming Silver-Violet Nodachi ("Moonshadow Blade")!
    const nodachi = addJoint(rig.arm[0].hand, 0, -0.042, 0.018);
    nodachi.rotation.set(Math.PI / 2 + 0.42, 0, -0.14);
    const hiltG = sanitizeGeo(new THREE.CylinderGeometry(0.015, 0.017, 0.26, 8));
    addMesh(hiltG, mats.dark, 0, -0.04, 0, nodachi, OUT_C).scale.z = 1.28;
    const tsubaG = sanitizeGeo(new THREE.CylinderGeometry(0.052, 0.052, 0.012, 12));
    addMesh(tsubaG, mats.secondary, 0, 0.092, 0, nodachi, OUT_C);
    addMesh(sanitizeGeo(new THREE.OctahedronGeometry(0.020, 0)), mats.glowViolet, 0, 0.098, 0, nodachi).castShadow = false;
    const bladeG = makeKatanaBladeGeo(THREE, 1.14, 0.036, 0.056);
    const bladeM = addMesh(bladeG, mats.bladeViolet, 0, 0, 0, nodachi, OUT_C);
    bladeM.receiveShadow = false;
    rig.bladeTip = addJoint(nodachi, 0, 1.22, 0.056);
    rig.prop = nodachi;

  } else if (id === 'elder') {
    // 5. Navy-and-Gold Embroidered Dragon-Cloud Ceremonial Robe + 14-Pleat Hakama + Brocade Sash + Dragon-Head Staff!
    const hakamaG = makePleatedSkirtGeo(THREE, 0.140, 0.282, 0.68, 14, 0.018, 0.82);
    addMesh(hakamaG, mats.fabricSecondary, 0, 0.056, 0, rig.hips, OUT_C);

    const obiG = makeLatheProfileGeo(THREE, [[0.148, -0.048], [0.142, 0.048]], 16, 0.78, true);
    addMesh(obiG, mats.fabricObi, 0, 0.072, 0, rig.spine, OUT_C);

    // Flush Curved Gold-Brocade Haori Lapels & Wide Flowing Ceremonial Sleeves
    [-1, 1].forEach((s) => {
      const thetaStart = s > 0 ? 0.18 : -0.46;
      const lapArc = sanitizeGeo(new THREE.CylinderGeometry(spec.chestRTop * 1.03, spec.chestRBot * 1.03, spec.chestH * 0.88, 8, 2, true, thetaStart, 0.28));
      const lapM = addMesh(lapArc, mats.fabricObi, 0, spec.chestH * 0.46, 0.003, rig.chest);
      lapM.scale.z = 0.785;
      const ai = s < 0 ? 0 : 1;
      const slv = addMesh(makeKimonoSleeveGeo(THREE, 0.21, 0.29, 0.084), mats.fabricPrimary, 0, -0.10, -0.015, rig.arm[ai].up, OUT_C);
      slv.rotation.x = Math.PI / 2;
      addMesh(sanitizeGeo(new THREE.BoxGeometry(0.086, 0.25, 0.020)), mats.fabricObi, 0, -0.14, -0.116, rig.arm[ai].up);
    });

    // Ornate Carved Dragon-Head Spirit Staff in Right Hand!
    const staff = addJoint(rig.arm[0].hand, 0, -0.035, 0.03);
    staff.rotation.set(0.52, 0, 0.08);
    addMesh(sanitizeGeo(new THREE.CylinderGeometry(0.022, 0.018, 1.62, 8)), mats.wood, 0, 0.05, 0, staff, OUT_C);
    addMesh(sanitizeGeo(new THREE.TorusGeometry(0.078, 0.022, 8, 16, Math.PI * 1.45)), mats.gold, 0, 0.92, 0.01, staff, OUT_C);
    addMesh(sanitizeGeo(new THREE.BoxGeometry(0.048, 0.052, 0.11)), mats.gold, 0, 0.99, 0.035, staff, OUT_C);
    [-1, 1].forEach((s) => {
      const horn = addMesh(makeHairLockGeo(THREE, 0.095, 0.014, 0.010, 0.022, s * 0.015), mats.gold, s * 0.022, 1.01, 0.01, staff, OUT_C);
      horn.rotation.set(2.35, 0, s * 0.28);
    });
    const orb = addMesh(sanitizeGeo(new THREE.OctahedronGeometry(0.038, 1)), mats.glowEmerald, 0, 0.92, 0.01, staff);
    orb.castShadow = false;
    rig.staffOrb = orb;
    rig.prop = staff;

  } else if (id === 'takeshi') {
    // 6.1 Lacquered Samurai Chest Armor Plates (Kozane) + Kusazuri Tassets + Shoulder Sode + Red-Tasseled Yari!
    const cuirass = makeSculptedTorsoGeo(THREE, { chestH: 0.28, chestRTop: 0.194, chestRBot: 0.154 }, 'swordsman');
    addMesh(cuirass, mats.fabricPrimary, 0, 0.0, 0, rig.chest, OUT_C);
    const waistArmor = makeLatheProfileGeo(THREE, [[0.160, -0.022], [0.162, 0.022]], 16, 0.74, true);
    addMesh(waistArmor, mats.fabricObi, 0, 0.02, 0, rig.chest);

    [-1, 1].forEach((s) => {
      const tas = addMesh(makeClothPanelGeo(THREE, 0.125, 0.145, 0.21, 0.016), mats.fabricSecondary, s * 0.11, 0.06, 0.078, rig.hips, OUT_C);
      tas.rotation.set(-0.14, s * 0.35, -s * 0.15);
      const ai = s < 0 ? 0 : 1;
      const sode = addMesh(makeClothPanelGeo(THREE, 0.135, 0.145, 0.17, 0.018), mats.fabricPrimary, s * 0.062, 0.02, 0, rig.arm[ai].sh, OUT_C);
      sode.rotation.set(0, s * Math.PI * 0.5, -s * 0.24);
    });

    const spear = addJoint(rig.arm[0].hand, 0, -0.03, 0.03);
    spear.rotation.set(0.45, 0, 0.06);
    addMesh(sanitizeGeo(new THREE.CylinderGeometry(0.017, 0.017, 1.85, 8)), mats.wood, 0, 0.25, 0, spear, OUT_C);
    addMesh(sanitizeGeo(new THREE.CylinderGeometry(0.024, 0.022, 0.08, 8)), mats.gold, 0, 1.18, 0, spear, OUT_C);
    const tassel = addMesh(makePleatedSkirtGeo(THREE, 0.022, 0.058, 0.12, 10, 0.008, 1.0), mats.crimson, 0, 1.15, 0, spear, OUT_C);
    tassel.castShadow = false;
    const tipG = makeKatanaBladeGeo(THREE, 0.34, 0.042, 0.0);
    addMesh(tipG, mats.bladeSilver, 0, 1.12, 0, spear, OUT_C);
    rig.prop = spear;

  } else if (id === 'mei') {
    // 6.2 Sakura Tea House Keeper: Patterned Floral Kimono + Crisp Checkered Apron + Matcha Obi + Tea Tray & Dango!
    const kimonoG = makePleatedSkirtGeo(THREE, 0.126, 0.232, 0.66, 14, 0.012, 0.80);
    addMesh(kimonoG, mats.fabricPrimary, 0, 0.052, 0, rig.hips, OUT_C);
    const apronG = makeClothPanelGeo(THREE, 0.23, 0.27, 0.45, 0.024);
    addMesh(apronG, mats.fabricSecondary, 0, 0.052, 0.106, rig.hips, OUT_C);
    const obi = makeLatheProfileGeo(THREE, [[0.130, -0.052], [0.118, 0.052]], 16, 0.78, true);
    addMesh(obi, mats.fabricObi, 0, 0.075, 0, rig.spine, OUT_C);

    const tray = addJoint(rig.arm[0].hand, 0.11, -0.02, 0.08);
    tray.rotation.set(0.25, 0.15, 0.12);
    addMesh(sanitizeGeo(new THREE.BoxGeometry(0.32, 0.024, 0.24)), mats.dark, 0, 0, 0, tray, OUT_C);
    addMesh(sanitizeGeo(new THREE.BoxGeometry(0.29, 0.028, 0.21)), mats.crimson, 0, 0.005, 0, tray);
    const pot = addMesh(sanitizeGeo(new THREE.SphereGeometry(0.052, 12, 10)), mats.accent, -0.055, 0.052, -0.01, tray, OUT_C);
    pot.scale.y = 0.82;
    addMesh(sanitizeGeo(new THREE.SphereGeometry(0.018, 8, 6)), mats.gold, -0.055, 0.095, -0.01, tray);
    const cupG = sanitizeGeo(new THREE.CylinderGeometry(0.024, 0.018, 0.042, 10));
    addMesh(cupG, mats.white, 0.058, 0.036, -0.04, tray, OUT_C);
    addMesh(cupG, mats.white, 0.072, 0.036, 0.038, tray, OUT_C);
    const dangoCols = [mats.sakura, mats.white, mats.accent];
    const dBall = sanitizeGeo(new THREE.SphereGeometry(0.016, 8, 6));
    for (let d = 0; d < 3; d++) {
      addMesh(dBall, dangoCols[d], 0.005 + d * 0.028, 0.028, 0.062, tray, OUT_C);
    }
    rig.prop = tray;

  } else if (id === 'hana') {
    // 6.3 Patterned Sakura Yukata Flower Girl + Flared Furisode Sleeves + Woven Blossom Basket!
    const kimonoG = makePleatedSkirtGeo(THREE, 0.124, 0.236, 0.65, 14, 0.014, 0.80);
    addMesh(kimonoG, mats.fabricSecondary, 0, 0.052, 0, rig.hips, OUT_C);
    const obi = makeLatheProfileGeo(THREE, [[0.128, -0.054], [0.116, 0.054]], 16, 0.78, true);
    addMesh(obi, mats.fabricObi, 0, 0.075, 0, rig.spine, OUT_C);
    [0, 1].forEach((ai) => {
      const slv = addMesh(makeKimonoSleeveGeo(THREE, 0.19, 0.27, 0.072), mats.fabricPrimary, 0, -0.095, -0.012, rig.arm[ai].up, OUT_C);
      slv.rotation.x = Math.PI / 2;
    });

    const basket = addJoint(rig.arm[0].hand, 0, -0.04, 0.04);
    const rattanMat = B.toon(0xc89658);
    addMesh(sanitizeGeo(new THREE.CylinderGeometry(0.115, 0.082, 0.135, 12)), rattanMat, 0, -0.08, 0, basket, OUT_C);
    const handleG = sanitizeGeo(new THREE.TorusGeometry(0.108, 0.011, 7, 16, Math.PI));
    addMesh(handleG, rattanMat, 0, -0.015, 0, basket, OUT_C);
    const flCols = [mats.sakura, mats.gold, mats.white, mats.secondary, mats.accent];
    const flG = sanitizeGeo(new THREE.SphereGeometry(0.032, 8, 6));
    [
      [0, -0.005, 0], [-0.052, -0.012, 0.032], [0.052, -0.012, 0.028],
      [-0.042, -0.014, -0.042], [0.045, -0.010, -0.038], [0, 0.012, 0.048]
    ].forEach((p, idx) => {
      const fm = addMesh(flG, flCols[idx % flCols.length], p[0], p[1], p[2], basket, OUT_C);
      fm.scale.set(1.1, 0.72, 1.1);
    });
    rig.prop = basket;

  } else if (id === 'ken') {
    // 6.4 Indigo Hemp Weave Fisherman Happi + Woven Creel + Curved Bamboo Rod, Line & Bobber!
    const happi = makeClothPanelGeo(THREE, 0.28, 0.34, 0.33, 0.020);
    addMesh(happi, mats.fabricPrimary, 0, 0.04, -0.10, rig.hips, OUT_C);
    addMesh(sanitizeGeo(new THREE.CylinderGeometry(0.065, 0.078, 0.16, 10)), mats.fabricObi, 0.155, -0.02, -0.02, rig.hips, OUT_C);

    const rod = addJoint(rig.arm[0].hand, 0, -0.03, 0.03);
    rod.rotation.set(Math.PI / 2 - 0.55, 0, 0);
    const bambooMat = B.toon(0xd4b45c);
    addMesh(sanitizeGeo(new THREE.CylinderGeometry(0.010, 0.018, 1.15, 7)), bambooMat, 0, 0.52, 0, rod, OUT_C);
    const upperRod = addJoint(rod, 0, 1.08, 0);
    upperRod.rotation.x = 0.22;
    addMesh(sanitizeGeo(new THREE.CylinderGeometry(0.004, 0.010, 0.98, 6)), bambooMat, 0, 0.48, 0, upperRod, OUT_C);

    const lineJ = addJoint(upperRod, 0, 0.96, 0);
    lineJ.rotation.x = -1.22;
    addMesh(sanitizeGeo(new THREE.CylinderGeometry(0.002, 0.002, 1.15, 4)), mats.white, 0, -0.57, 0, lineJ).castShadow = false;
    const bobber = addMesh(sanitizeGeo(new THREE.SphereGeometry(0.028, 8, 6)), mats.crimson, 0, -1.14, 0, lineJ, OUT_C);
    addMesh(sanitizeGeo(new THREE.SphereGeometry(0.024, 8, 6)), mats.white, 0, -1.16, 0, lineJ);
    rig.fishLine = lineJ;
    rig.fishBobber = bobber;
    rig.prop = rod;

  } else if (id === 'haru') {
    // 6.5 Energetic Village Kid: Vibrant Festival Happi Coat + Coral Festival Obi/Neckerchief + Spinning Pinwheel!
    const scarf = addMesh(sanitizeGeo(new THREE.TorusGeometry(0.072, 0.020, 8, 16)), mats.fabricObi, 0, 0.185, 0.01, rig.chest, OUT_C);
    scarf.rotation.x = Math.PI / 2 + 0.15;
    const obi = makeLatheProfileGeo(THREE, [[0.112, -0.026], [0.106, 0.026]], 14, 0.76, true);
    addMesh(obi, mats.fabricObi, 0, 0.048, 0, rig.spine, OUT_C);

    const stick = addJoint(rig.arm[0].hand, 0, -0.025, 0.02);
    stick.rotation.set(Math.PI / 2 - 0.35, 0, 0);
    addMesh(sanitizeGeo(new THREE.CylinderGeometry(0.007, 0.008, 0.36, 6)), mats.wood, 0, 0.15, 0, stick, OUT_C);
    const wheel = addJoint(stick, 0, 0.33, 0.016);
    const bladeCols = [mats.accent, mats.secondary, mats.primary, mats.sakura];
    const vaneG = sanitizeGeo(new THREE.BoxGeometry(0.036, 0.092, 0.008));
    for (let k = 0; k < 4; k++) {
      const a = (k * Math.PI) / 2;
      const vn = addMesh(vaneG, bladeCols[k], Math.cos(a) * 0.044, Math.sin(a) * 0.044, 0, wheel, OUT_C);
      vn.rotation.z = a + 0.35;
      vn.castShadow = false;
    }
    addMesh(sanitizeGeo(new THREE.SphereGeometry(0.014, 7, 6)), mats.gold, 0, 0, 0.008, wheel);
    rig.pinwheel = wheel;
    rig.prop = stick;

  } else if (id === 'daiki') {
    // 6.6 Indigo-Hemp Weave Forester: Back-Strapped Bundle of 5 Chopped Logs + Steel Felling Axe!
    const vestPanel = makeClothPanelGeo(THREE, 0.28, 0.32, 0.24, 0.016);
    addMesh(vestPanel, mats.fabricSecondary, 0, 0.06, 0.105, rig.hips, OUT_C);

    const pack = addJoint(rig.chest, 0, 0.15, -0.145);
    const logBark = B.toon(0x6e4632);
    const logCut = B.toon(0xe8c896);
    const logG = sanitizeGeo(new THREE.CylinderGeometry(0.052, 0.055, 0.52, 8));
    const endG = sanitizeGeo(new THREE.CylinderGeometry(0.048, 0.048, 0.526, 8));
    [
      [-0.06, 0.04, 0], [0.06, 0.04, 0],
      [-0.10, -0.05, -0.04], [0.0, -0.05, -0.05], [0.10, -0.05, -0.04]
    ].forEach((lp) => {
      const lm = addMesh(logG, logBark, lp[0], lp[1], lp[2], pack, OUT_C);
      lm.rotation.z = Math.PI / 2;
      const em = addMesh(endG, logCut, lp[0], lp[1], lp[2], pack);
      em.rotation.z = Math.PI / 2;
    });
    [-0.11, 0.11].forEach((rx) => {
      const rp = addMesh(sanitizeGeo(new THREE.TorusGeometry(0.115, 0.012, 6, 16)), mats.fabricObi, rx, -0.01, -0.02, pack, OUT_C);
      rp.rotation.y = Math.PI / 2;
    });

    const axe = addJoint(rig.arm[0].hand, 0, -0.04, 0.02);
    axe.rotation.set(Math.PI / 2 + 0.12, 0, 0);
    addMesh(sanitizeGeo(new THREE.CylinderGeometry(0.016, 0.019, 0.68, 8)), mats.wood, 0, 0.22, 0, axe, OUT_C);
    const axeHead = sanitizeGeo(new THREE.BoxGeometry(0.028, 0.14, 0.16));
    addMesh(axeHead, mats.dark, 0, 0.49, 0.045, axe, OUT_C);
    const axeEdge = sanitizeGeo(new THREE.BoxGeometry(0.016, 0.16, 0.045));
    addMesh(axeEdge, mats.bladeSilver, 0, 0.49, 0.128, axe, OUT_C);
    rig.prop = axe;
  }
  void OUT_S;
}

/* ===== ROLE-BASED GENSHIN ACCESSORIES (sashes, pouches, charms, hairpins, beads) ===== */
function addRoleAccessories(B, def, spec, J, mats, swayJoints) {
  const { THREE, addMesh, addJoint } = B;
  const OUT_C = B.OUT_CLOTH || B.OUT_FINE;
  const id = def.id;
  const noSh = (m) => { m.castShadow = false; m.receiveShadow = false; return m; };
  const isFem = def.bodyType === 'female' || def.bodyType === 'girl';
  const backZ = -(spec.pelvisRTop + 0.012);

  // 1) Trailing waist-sash bow + twin ribbon tails at the back (female cast)
  if (isFem) {
    const bow = addJoint(J.hips, 0, 0.055, backZ);
    const knotG = sanitizeGeo(new THREE.BoxGeometry(0.07, 0.05, 0.03));
    noSh(addMesh(knotG, mats.secondary, 0, 0, 0, bow, OUT_C));
    [-1, 1].forEach((s) => {
      const loop = noSh(addMesh(sanitizeGeo(new THREE.BoxGeometry(0.06, 0.04, 0.02)), mats.secondary, s * 0.05, 0.008, -0.004, bow, OUT_C));
      loop.rotation.z = s * 0.35;
      const tail = addJoint(bow, s * 0.018, -0.02, -0.01);
      const tg = makeClothPanelGeo(THREE, 0.036, 0.020, 0.30, 0.012);
      noSh(addMesh(tg, mats.accent, 0, 0, 0, tail, OUT_C)).rotation.z = s * 0.10;
      swayJoints.ribbons.push(tail);
    });
  }

  // 2) Leather belt pouch on the right hip (workers, merchants, fighters)
  if (['sora', 'takeshi', 'ken', 'daiki', 'haku', 'renji', 'haru'].includes(id)) {
    const pj = addJoint(J.hips, -(spec.pelvisRBot + 0.008), -0.01, 0.02);
    const pouch = noSh(addMesh(sanitizeGeo(new THREE.BoxGeometry(0.05, 0.065, 0.04)), mats.wood, 0, 0, 0, pj, OUT_C));
    pouch.rotation.y = -0.25;
    noSh(addMesh(sanitizeGeo(new THREE.BoxGeometry(0.054, 0.022, 0.044)), mats.dark, 0, 0.026, 0.002, pj));
    noSh(addMesh(sanitizeGeo(new THREE.SphereGeometry(0.007, 6, 5)), mats.gold, 0, 0.018, 0.024, pj));
  }

  // 3) Vision-style charm: gold bezel + glowing gem + tassel on the left hip (main cast)
  if (def.isMainCast) {
    const cj = addJoint(J.hips, spec.pelvisRBot + 0.006, 0.0, 0.05);
    const bez = noSh(addMesh(sanitizeGeo(new THREE.TorusGeometry(0.026, 0.006, 6, 14)), mats.gold, 0, 0, 0, cj, OUT_C));
    bez.rotation.y = Math.PI / 2;
    const gemMat = id === 'renji' ? mats.glowOrange : id === 'sora' ? mats.glowEmerald : mats.glowViolet;
    noSh(addMesh(sanitizeGeo(new THREE.OctahedronGeometry(0.018, 0)), gemMat || mats.gold, 0, 0, 0, cj));
    const tas = addJoint(cj, 0, -0.03, 0);
    noSh(addMesh(sanitizeGeo(new THREE.CylinderGeometry(0.004, 0.010, 0.07, 6)), mats.crimson, 0, -0.035, 0, tas));
    swayJoints.ribbons.push(tas);
  }

  // 4) Flower hairpin for female villagers (Ayaka already has her kanzashi)
  if (isFem && id !== 'ayaka') {
    const hp = addJoint(J.head, 0.112, 0.090, 0.030);
    const pg = sanitizeGeo(new THREE.SphereGeometry(0.013, 7, 5));
    for (let k = 0; k < 5; k++) {
      const a = (k * TAU) / 5;
      noSh(addMesh(pg, mats.sakura, 0.004, Math.sin(a) * 0.017, Math.cos(a) * 0.017, hp)).scale.set(0.45, 0.85, 1.1);
    }
    noSh(addMesh(sanitizeGeo(new THREE.SphereGeometry(0.008, 6, 5)), mats.gold, 0.008, 0, 0, hp));
  }

  // 5) Elder: prayer-bead necklace across the chest
  if (id === 'elder') {
    const bg = sanitizeGeo(new THREE.SphereGeometry(0.011, 6, 5));
    for (let k = 0; k < 13; k++) {
      const a = -1.15 + (k / 12) * 2.3;
      noSh(addMesh(bg, k === 6 ? mats.gold : mats.wood, Math.sin(a) * 0.105, spec.chestH - 0.03 - Math.cos(a) * 0.075, 0.085 + Math.cos(a) * 0.03, J.chest));
    }
  }

  // 6) Layered under-sleeve cuff peeking out (non-bare-armed cast)
  if (!['renji', 'haru', 'ken', 'daiki'].includes(id)) {
    [0, 1].forEach((ai) => {
      const cg = makeLatheProfileGeo(THREE, [[spec.armR * 0.70, -spec.foreArmLen - 0.004], [spec.armR * 0.80, -spec.foreArmLen + 0.016]], 10, 0.94, true);
      noSh(addMesh(cg, mats.white, 0, 0, 0, J.arm[ai].el));
    });
  }
}

/* ===== COMPLETE ARTICULATED 3D ANIME HUMAN RIG BUILDER ===== */
function buildAnimeHumanRig(B, def) {
  const { THREE, toon, addMesh, addJoint, OUT_SKIN, OUT_CLOTH, maxAniso } = B;
  const OUT_S = OUT_SKIN || B.OUT_FINE;
  const OUT_C = OUT_CLOTH || B.OUT_FINE;
  const spec = BODY_SPECS[def.bodyType] || BODY_SPECS.swordsman;

  // 1. Ultra-Sharp 1024x1024 Anime Movie Face CanvasTexture + Custom Anti-Overexposure Face Shader
  const faceCtrl = createCharacterFaceController(THREE, def, maxAniso);
  const faceMat = B.trackMat(makeCinemaCharMat(THREE, 'face', {
    color: 0xffffff,
    map: faceCtrl.tex
  }, B));

  // 2. Hand-Painted 512x512 Character Outfit Fabric & Bump Atlas + Custom Dual Cloth/Skin Cel Shader
  const outfitAtlas = createCharacterOutfitAtlas(THREE, def, maxAniso);
  const outfitMat = B.trackMat(makeCinemaCharMat(THREE, 'outfit', {
    color: 0xffffff,
    map: outfitAtlas.map,
    bumpMap: outfitAtlas.bumpMap,
    bumpScale: 0.015,
    vertexColors: true
  }, B));

  // Tag helper so batchRig routes every cloth/skin/solid mesh into the character's single unified outfitMat
  // with exact quadrant UV mapping and vertex color tint!
  const tagMat = (m, uvRegion, whiteTint = false) => {
    m._uvRegion = uvRegion;
    m._useAtlas = true;
    m._whiteTint = whiteTint;
    return m;
  };

  const mats = {
    outfitMat,
    skin: tagMat(toon(def.skinHex), 'skin', false),
    face: faceMat,
    hair: toon(def.hairHex, { emissive: def.hairEmissive || 0x0a0814, emissiveIntensity: 0.24, _hairHl: true }),
    hairSub: toon(def.hairSubHex || def.hairHex, { emissive: def.hairEmissive || 0x0a0814, emissiveIntensity: 0.22, _hairHl: true }),
    fabricPrimary: tagMat(toon(0xffffff), 'primary', true),
    fabricSecondary: tagMat(toon(0xffffff), 'secondary', true),
    fabricObi: tagMat(toon(0xffffff), 'obi', true),
    fabricObiTop: tagMat(toon(0xffffff), 'obiTop', true),
    fabricObiBot: tagMat(toon(0xffffff), 'obiBot', true),
    primary: tagMat(toon(def.outfit.primary), 'solid', false),
    secondary: tagMat(toon(def.outfit.secondary), 'solid', false),
    accent: tagMat(toon(def.outfit.accent), 'solid', false),
    dark: tagMat(toon(def.outfit.dark), 'solid', false),
    shoe: tagMat(toon(def.outfit.shoe), 'solid', false),
    sock: tagMat(toon(def.outfit.sock), 'solid', false),
    white: tagMat(toon(0xeeeaf0), 'solid', false),
    crimson: tagMat(toon(0xcf2642), 'solid', false),
    sakura: tagMat(toon(0xffa6cc), 'solid', false),
    wood: tagMat(toon(0x7c4e32), 'solid', false),
    gold: tagMat(toon(0xeec466), 'solid', false),
    bladeSilver: toon(0xeaf4ff, { emissive: 0x4e88cc, emissiveIntensity: 0.55 }),
    bladeViolet: toon(0xeef2ff, { emissive: 0x7c68ff, emissiveIntensity: 0.95 }),
    glowCyan: B.trackMat(new THREE.MeshBasicMaterial({ color: 0x74f2ff })),
    glowEmerald: toon(0x4ef8b8, { emissive: 0x18c688, emissiveIntensity: 0.95 }),
    glowOrange: toon(0xffb448, { emissive: 0xff5412, emissiveIntensity: 1.15 }),
    glowViolet: B.trackMat(new THREE.MeshBasicMaterial({ color: 0xa68cff }))
  };

  const root = new THREE.Group();
  root.name = `npc_${def.id}`;

  // Exact grounded hip height so soles sit cleanly on terrain (y = 0.000)
  const hipBaseY = spec.thighLen + spec.shinLen + spec.soleH - spec.legOffY;
  const hips = addJoint(root, 0, hipBaseY, 0);

  // Sculpted Organic Pelvis
  const pelG = makeSculptedPelvisGeo(THREE, spec);
  const pelMat = (def.id === 'ayaka' || def.id === 'mei' || def.id === 'hana') ? mats.fabricSecondary : mats.fabricSecondary;
  addMesh(pelG, pelMat, 0, 0.01, 0, hips, OUT_C);

  // Spine & Sculpted Tapered Waist
  const spine = addJoint(hips, 0, 0.075, 0);
  const waistG = makeSculptedWaistGeo(THREE, spec, def.bodyType);
  addMesh(waistG, mats.fabricPrimary, 0, 0, 0, spine, OUT_C);

  // Chest & Sculpted Organic Torso (hourglass bodice for female/girl, V-taper for male/muscular!)
  const chest = addJoint(spine, 0, spec.spineH, 0);
  const torsoG = makeSculptedTorsoGeo(THREE, spec, def.bodyType);
  addMesh(torsoG, mats.fabricPrimary, 0, 0, 0, chest, OUT_C);

  // Inner Shirt / Collar Detail
  const collarG = makeLatheProfileGeo(THREE, [[0.086, -0.036], [0.068, 0.036]], 14, 0.74, true);
  const collarMat = def.id === 'renji' ? mats.skin : (def.id === 'haku' ? mats.sock : mats.secondary);
  addMesh(collarG, collarMat, 0, spec.chestH - 0.012, 0.012, chest, def.id === 'renji' ? OUT_S : OUT_C);

  // Sculpted Slender Neck & Anime Head
  const neck = addJoint(chest, 0, spec.chestH + 0.005, 0);
  const neckR = def.bodyType === 'muscular' ? 0.056 : (def.bodyType === 'female' || def.bodyType === 'girl') ? 0.037 : 0.044;
  const neckG = makeLatheProfileGeo(THREE, [[neckR * 1.04, 0.0], [neckR * 0.90, 0.048], [neckR * 0.94, 0.095]], 12, 0.92, true);
  addMesh(neckG, mats.skin, 0, 0, 0, neck, OUT_C);

  const head = addJoint(neck, 0, 0.168, 0.006);
  head.scale.setScalar(spec.headScale);

  const headGeo = makeAnimeHeadGeo(THREE, spec.headVariant);
  // Warm sepia-rose outline (0x5c2c34, 0.0055) on face/head so faces NEVER have muddy black edges!
  const headMesh = addMesh(headGeo, mats.face, 0, 0, 0, head, OUT_S);
  headMesh.castShadow = false;
  headMesh.receiveShadow = false;

  // Delicate Anime Ears (matching warm sepia-rose skin outline)
  const earG = sanitizeGeo(new THREE.SphereGeometry(0.022, 8, 6));
  [-1, 1].forEach((s) => {
    const ear = addMesh(earG, mats.skin, s * 0.102, -0.015, -0.012, head, OUT_S);
    ear.scale.set(0.44, 1.20, 0.70);
    ear.castShadow = false;
    ear.receiveShadow = false;
  });

  // Lush Multi-Layered Flowing Anime Hairstyle
  const swayJoints = {
    sideLocks: [],
    ribbons: [],
    backHair: null,
    twinL: null,
    twinR: null,
    pony: null,
    beard: null,
    ahoge: null
  };
  buildAnimeHairstyle(B, def, head, mats, swayJoints);

  // Articulated Sculpted Arms: arm[0] = RIGHT (-X), arm[1] = LEFT (+X)
  const bareUpperArm = def.id === 'renji' || def.id === 'haru';
  const bareForeArm = def.id === 'ken' || def.id === 'haru' || def.id === 'daiki';
  const arm = [null, null];

  [-1, 1].forEach((s, idx) => {
    const sh = addJoint(chest, s * spec.shX, spec.shY, 0);
    const padG = sanitizeGeo(new THREE.SphereGeometry(spec.armR * (bareUpperArm ? 1.28 : 1.18), 12, 10));
    const padM = addMesh(padG, bareUpperArm ? mats.skin : mats.fabricPrimary, -s * (bareUpperArm ? 0.015 : 0.006), -0.010, 0, sh, OUT_C);
    padM.scale.set(bareUpperArm ? 1.10 : 1.02, bareUpperArm ? 1.16 : 0.94, 0.95);

    const up = addJoint(sh, 0, 0, 0);
    const upG = makeSculptedArmGeo(THREE, spec.armR * 1.06, spec.armR * (bareUpperArm ? 1.08 : 0.98), spec.armR * 0.86, spec.upArmLen, false);
    addMesh(upG, bareUpperArm ? mats.skin : mats.fabricPrimary, 0, 0, 0, up, OUT_C);

    const el = addJoint(up, 0, -spec.upArmLen, 0);
    const foG = makeSculptedArmGeo(THREE, spec.armR * 0.88, spec.armR * 0.85, spec.armR * 0.66, spec.foreArmLen, true);
    const foMat = (bareForeArm || def.id === 'renji') ? mats.skin : mats.fabricPrimary;
    addMesh(foG, foMat, 0, 0, 0, el, OUT_C);

    // Tailored Cuff Trim
    if (!bareForeArm && def.id !== 'renji') {
      const cuffG = makeLatheProfileGeo(THREE, [[spec.armR * 0.78, -spec.foreArmLen + 0.006], [spec.armR * 0.86, -spec.foreArmLen + 0.044]], 10, 0.94, true);
      addMesh(cuffG, mats.fabricObi, 0, 0, 0, el, OUT_C);
    }

    // Delicate Sculpted Anime Hand
    const hand = addJoint(el, 0, -spec.foreArmLen - 0.004, 0);
    const handG = makeSculptedHandGeo(THREE, spec.armR * 0.86);
    const hm = addMesh(handG, def.id === 'haku' ? mats.dark : mats.skin, 0, 0, 0.004, hand, OUT_C);
    hm.rotation.x = -0.06;

    arm[idx] = { sh, up, el, hand };
  });

  // Articulated Sculpted Legs (Graceful Tapered Calves/Ankles & Fitted Footwear!): leg[0] = RIGHT (-X), leg[1] = LEFT (+X)
  const bareThigh = def.id === 'sora' || def.id === 'haru';
  const leg = [null, null];

  [-1, 1].forEach((s, idx) => {
    const hip = addJoint(hips, s * spec.hipSep, spec.legOffY, 0);
    const thG = makeSculptedThighGeo(THREE, spec.thighR, spec.thighR * 0.78, spec.thighLen);
    const thMat = def.id === 'haru' ? mats.fabricSecondary : bareThigh ? mats.skin : (def.id === 'ken' ? mats.fabricSecondary : mats.dark);
    addMesh(thG, thMat, 0, 0, 0, hip, OUT_C);

    const knee = addJoint(hip, 0, -spec.thighLen, 0);
    // Upper shin / tapered calf / Sora's striped thigh-high socks!
    const uShinG = makeSculptedShinPartGeo(THREE, spec.calfR * 1.02, spec.calfR * 1.08, spec.calfR * 0.84, 0.0, -spec.shinLen * 0.50);
    const uShinMat = def.id === 'haru' ? mats.skin : def.id === 'sora' ? mats.fabricObiBot : (def.id === 'ken' ? mats.fabricSecondary : mats.dark);
    addMesh(uShinG, uShinMat, 0, 0, 0, knee, OUT_C);

    // Lower shin / tapered ankle / laced boot shaft / white tabi sock
    const lShinG = makeSculptedShinPartGeo(THREE, spec.calfR * 0.86, spec.calfR * 0.76, spec.calfR * 0.66, -spec.shinLen * 0.48, -spec.shinLen);
    const isSandals = def.id === 'ayaka' || def.id === 'mei' || def.id === 'hana' || def.id === 'ken' || def.id === 'elder';
    const lShinMat = isSandals ? mats.sock : (def.id === 'sora' ? mats.fabricObiTop : mats.shoe);
    addMesh(lShinG, lShinMat, 0, 0, 0, knee, OUT_C);

    // Boot collar cuff for booted characters (Sora, Haku, Renji, Takeshi, Daiki, Haru)
    if (!isSandals) {
      const bCuff = makeLatheProfileGeo(THREE, [[spec.calfR * 0.90, -spec.shinLen * 0.52], [spec.calfR * 0.96, -spec.shinLen * 0.44]], 10, 0.95, true);
      addMesh(bCuff, def.id === 'sora' ? mats.gold : mats.accent, 0, 0, 0, knee);
    }

    // Grounded Sculpted Anime Boot / Tabi & Zori Sandal (bottom strictly at y = -spec.soleH => world Y = 0.000!)
    const ankle = addJoint(knee, 0, -spec.shinLen, 0);
    const footG = makeSculptedFootGeo(THREE, spec.calfR * 1.56, spec.soleH, 0.192);
    addMesh(footG, isSandals ? mats.sock : mats.shoe, 0, 0, 0, ankle, OUT_C);
    const soleG = makeSculptedFootGeo(THREE, spec.calfR * 1.66, 0.019, 0.200);
    addMesh(soleG, isSandals ? mats.shoe : mats.accent, 0, -spec.soleH + 0.019, 0, ankle);

    leg[idx] = { hip, knee, ankle };
  });

  try {
    addRoleAccessories(B, def, spec, { hips, chest, head, arm }, mats, swayJoints);
  } catch (e) {
    if (typeof console !== 'undefined') console.warn('[npcs] accessories skipped for', def.id, e);
  }

  const rig = {
    root,
    hips,
    hipBaseY,
    spine,
    chest,
    neck,
    head,
    headMesh,
    arm,
    leg,
    mats,
    faceCtrl,
    outfitTex: outfitAtlas.map,
    outfitBump: outfitAtlas.bumpMap,
    swayJoints,
    coatPanels: [],
    scarfTails: [],
    shideStreamers: [],
    prop: null,
    eyeHeight: hipBaseY + 0.075 + spec.spineH + spec.chestH + 0.17
  };

  attachCharacterOutfitAndProps(B, def, spec, rig, mats);
  if (typeof B.batchRig === 'function') {
    B.batchRig(rig, def);
  }
  return rig;
}

/* ===== WORLD-SPACE FLOATING NAMEPLATES, QUEST BADGES & [E] INTERACT PROMPT ===== */
function normalizeMarkerType(type) {
  if (!type || type === 'none') return null;
  const s = String(type).trim().toLowerCase();
  if (s === '!' || s === 'quest' || s === 'new' || s === 'story' || s === 'main') return '!';
  if (s === '?' || s === 'turnin' || s === 'complete' || s === 'ready' || s === 'talk' || s === 'active') return '?';
  if (s === 'shop' || s === 'alchemy' || s === 'merchant') return 'shop';
  return null;
}

function createNPCFloatingUI(npcs, onPromptClick) {
  if (typeof document === 'undefined' || !document.body) {
    return {
      hasDOM: false,
      promptEl: null,
      update() {},
      dispose() {}
    };
  }

  const style = document.createElement('style');
  style.id = 'aw-npc-ui-styles';
  style.textContent = `
    #awNpcUiRoot {
      position: fixed; inset: 0; pointer-events: none; z-index: 14;
      font-family: 'Segoe UI', Tahoma, sans-serif; overflow: hidden;
      transition: opacity .25s ease;
    }
    body.aw-cinema-mode #awNpcUiRoot {
      opacity: 0 !important; pointer-events: none !important;
    }
    .aw-npc-tag {
      position: absolute; left: 0; top: 0;
      transform: translate(-50%, -100%);
      display: none; flex-direction: column; align-items: center;
      pointer-events: none; will-change: transform, opacity;
      white-space: nowrap;
    }
    .aw-npc-badge {
      display: none; align-items: center; justify-content: center;
      min-width: 30px; height: 30px; padding: 0 8px;
      margin-bottom: 5px; border-radius: 50%;
      font-weight: 900; font-size: 18px; line-height: 1;
      border: 2px solid #fff;
      box-shadow: 0 3px 8px rgba(8,10,28,.75);
      will-change: transform;
    }
    .aw-npc-badge.q-new {
      display: inline-flex;
      background: linear-gradient(180deg, #fff6b8 0%, #ffb428 100%);
      color: #261404; border-color: #fffbe0;
      box-shadow: 0 3px 0 #5c3406, 0 0 16px rgba(255,204,72,.92);
    }
    .aw-npc-badge.q-turnin {
      display: inline-flex;
      background: linear-gradient(180deg, #effdff 0%, #48dcff 100%);
      color: #08243a; border-color: #ffffff;
      box-shadow: 0 3px 0 #0d3b5e, 0 0 16px rgba(96,232,255,.88);
    }
    .aw-npc-badge.q-shop {
      display: inline-flex; border-radius: 15px; font-size: 14px; gap: 4px;
      background: linear-gradient(180deg, #b8ffe4 0%, #18c284 100%);
      color: #062b1e; border-color: #fff6c8;
      box-shadow: 0 3px 0 #083b28, 0 0 14px rgba(64,242,176,.8);
    }
    .aw-npc-plate {
      display: flex; flex-direction: column; align-items: center;
      padding: 3px 11px 4px; border-radius: 12px;
      background: rgba(12, 16, 40, 0.68);
      border: 1.2px solid rgba(255, 255, 255, 0.34);
      box-shadow: 0 2px 8px rgba(4, 6, 18, 0.65);
      transition: opacity .15s;
    }
    .aw-npc-plate.main-cast {
      border-color: rgba(255, 215, 122, 0.68);
      background: rgba(14, 18, 46, 0.78);
    }
    .aw-npc-name {
      font-size: 12.5px; font-weight: 800; letter-spacing: .06em; color: #ffffff;
      text-shadow: 0 1.5px 0 #0a0e24, 0 0 8px rgba(255,158,199,.45);
    }
    .aw-npc-sub {
      font-size: 10px; font-weight: 700; letter-spacing: .08em; color: #ffd77a;
      text-shadow: 0 1px 2px #000;
    }
    .aw-npc-sub.villager { color: #b8e8ff; }
    .aw-npc-sub.companion { color: #a89eff; }

    /* Sleek [E] Interact Prompt */
    #awNpcPrompt {
      position: fixed; left: 50%; bottom: 112px;
      transform: translateX(-50%) translateY(8px);
      display: none; align-items: center; gap: 10px;
      padding: 8px 20px; border-radius: 24px;
      background: linear-gradient(155deg, rgba(16,22,56,.90), rgba(10,14,36,.94));
      border: 2px solid #ffd77a;
      color: #f4f8ff; font-size: 13.5px; font-weight: 700; letter-spacing: .06em;
      box-shadow: 0 4px 0 #0a0e24, 0 0 20px rgba(255,215,122,.42);
      pointer-events: auto; cursor: pointer; z-index: 16;
      opacity: 0; transition: opacity .18s ease, transform .18s ease, border-color .15s;
      white-space: nowrap;
    }
    #awNpcPrompt.show {
      display: inline-flex; opacity: 1; transform: translateX(-50%) translateY(0);
    }
    #awNpcPrompt:hover {
      border-color: #ffffff;
      background: linear-gradient(155deg, rgba(44,32,82,.94), rgba(18,26,64,.94));
    }
    body.aw-cinema-mode #awNpcPrompt {
      display: none !important; opacity: 0 !important; pointer-events: none !important;
    }
    #awNpcPrompt kbd {
      display: inline-flex; align-items: center; justify-content: center;
      min-width: 24px; height: 24px; padding: 0 7px;
      border-radius: 7px; border: 1.8px solid #fff;
      background: linear-gradient(180deg, #ffe99c, #ffb838);
      color: #1a1206; font-weight: 900; font-size: 12.5px;
      box-shadow: 0 2px 0 #4a2e06;
    }
    #awNpcPrompt b { color: #ffd77a; font-weight: 800; }
  `;
  document.head.appendChild(style);

  const root = document.createElement('div');
  root.id = 'awNpcUiRoot';
  document.body.appendChild(root);

  const promptEl = document.createElement('div');
  promptEl.id = 'awNpcPrompt';
  promptEl.innerHTML = '<kbd>E</kbd><span id="awNpcPromptTxt">Talk</span>';
  const promptTxt = promptEl.querySelector('#awNpcPromptTxt');
  document.body.appendChild(promptEl);

  const stopProp = (e) => { e.stopPropagation(); };
  ['mousedown', 'mouseup', 'pointerdown', 'pointerup'].forEach((ev) => {
    promptEl.addEventListener(ev, stopProp);
  });
  promptEl.addEventListener('click', (e) => {
    e.preventDefault();
    e.stopPropagation();
    if (onPromptClick) onPromptClick();
  });

  let vw = (typeof window !== 'undefined' && window.innerWidth) ? window.innerWidth : 1280;
  let vh = (typeof window !== 'undefined' && window.innerHeight) ? window.innerHeight : 720;
  const onResize = () => {
    if (typeof window !== 'undefined') {
      vw = window.innerWidth || 1280;
      vh = window.innerHeight || 720;
    }
  };
  if (typeof window !== 'undefined' && typeof window.addEventListener === 'function') {
    window.addEventListener('resize', onResize);
  }

  let lastRootVis = false;
  root.style.display = 'none';
  let lastPromptVis = false;
  let lastPromptKey = '';

  const entries = npcs.map((npc) => {
    const tag = document.createElement('div');
    tag.className = 'aw-npc-tag';

    const badge = document.createElement('div');
    badge.className = 'aw-npc-badge';

    const plate = document.createElement('div');
    plate.className = npc.isMainCast ? 'aw-npc-plate main-cast' : 'aw-npc-plate';

    const nameEl = document.createElement('div');
    nameEl.className = 'aw-npc-name';
    nameEl.textContent = npc.name;

    const subEl = document.createElement('div');
    subEl.className = npc.isMainCast ? 'aw-npc-sub' : 'aw-npc-sub villager';
    subEl.textContent = npc.title;

    plate.appendChild(nameEl);
    plate.appendChild(subEl);
    tag.appendChild(badge);
    tag.appendChild(plate);
    root.appendChild(tag);

    return {
      npc,
      tag,
      badge,
      plate,
      subEl,
      lastVis: false,
      lastX: NaN,
      lastY: NaN,
      lastPlateVis: true,
      lastAlphaQ: -1,
      lastBadgeBobQ: NaN,
      lastBadgePulseQ: NaN,
      lastMarker: null,
      lastCompanion: false
    };
  });

  function hideEntry(ent) {
    if (ent.lastVis) {
      ent.lastVis = false;
      ent.tag.style.display = 'none';
    }
  }

  function update(t, camera, playerPos, nearestNpc, hideAll, vProj) {
    if (hideAll || !camera || !playerPos) {
      if (lastRootVis) {
        lastRootVis = false;
        root.style.display = 'none';
      }
      if (lastPromptVis) {
        lastPromptVis = false;
        promptEl.classList.remove('show');
      }
      return;
    }
    if (!lastRootVis) {
      lastRootVis = true;
      root.style.display = 'block';
    }

    for (let i = 0; i < entries.length; i++) {
      const ent = entries[i];
      const npc = ent.npc;
      if (!npc.visible || !npc.root.visible) {
        hideEntry(ent);
        continue;
      }

      const dx = npc.pos.x - playerPos.x;
      const dz = npc.pos.z - playerPos.z;
      const distSq = dx * dx + dz * dz;
      const marker = npc.questMarker;
      const maxBadgeDist = (marker === '!' || marker === '?') ? 46 : marker === 'shop' ? 24 : 18;

      if (distSq > maxBadgeDist * maxBadgeDist) {
        hideEntry(ent);
        continue;
      }

      vProj.set(npc.pos.x, npc.pos.y + npc.height + 0.28, npc.pos.z).project(camera);
      if (vProj.z < -1 || vProj.z > 1) {
        hideEntry(ent);
        continue;
      }

      const sx = (vProj.x * 0.5 + 0.5) * vw;
      const sy = (-vProj.y * 0.5 + 0.5) * vh;
      if (sx < -80 || sx > vw + 80 || sy < -60 || sy > vh + 60) {
        hideEntry(ent);
        continue;
      }

      if (!ent.lastVis) {
        ent.lastVis = true;
        ent.tag.style.display = 'flex';
      }
      const rx = Math.round(sx);
      const ry = Math.round(sy);
      if (rx !== ent.lastX || ry !== ent.lastY) {
        ent.lastX = rx;
        ent.lastY = ry;
        ent.tag.style.transform = `translate3d(${rx}px, ${ry}px, 0) translate(-50%, -100%)`;
      }

      // Update companion subtitle dynamically for Haku
      const isComp = !!(npc.id === 'haku' && npc.companionActive);
      if (isComp !== ent.lastCompanion) {
        ent.lastCompanion = isComp;
        ent.subEl.textContent = isComp ? '⚔ Companion Swordsman' : npc.title;
        ent.subEl.className = isComp ? 'aw-npc-sub companion' : 'aw-npc-sub';
      }

      // Quest / Shop floating badge with gentle bobbing (cached quantized updates)
      if (marker !== ent.lastMarker) {
        ent.lastMarker = marker;
        ent.lastBadgeBobQ = NaN;
        ent.lastBadgePulseQ = NaN;
        if (marker === '!') {
          ent.badge.className = 'aw-npc-badge q-new';
          ent.badge.textContent = '!';
        } else if (marker === '?') {
          ent.badge.className = 'aw-npc-badge q-turnin';
          ent.badge.textContent = '?';
        } else if (marker === 'shop') {
          ent.badge.className = 'aw-npc-badge q-shop';
          ent.badge.textContent = '⚗ Alchemy';
        } else {
          ent.badge.className = 'aw-npc-badge';
          ent.badge.textContent = '';
        }
      }
      if (marker) {
        const bob = Math.sin(t * 3.6 + i * 0.9) * 5.0;
        const pulse = marker === '!' ? (1 + 0.06 * Math.sin(t * 5.2 + i)) : 1;
        const bobQ = Math.round(bob * 2);
        const pulseQ = Math.round(pulse * 100);
        if (bobQ !== ent.lastBadgeBobQ || pulseQ !== ent.lastBadgePulseQ) {
          ent.lastBadgeBobQ = bobQ;
          ent.lastBadgePulseQ = pulseQ;
          ent.badge.style.transform = `translateY(${(bobQ * 0.5).toFixed(1)}px) scale(${(pulseQ * 0.01).toFixed(2)})`;
        }
      }

      // Nameplate strictly within < 18m (smoothly fades out 14m..18m, cached DOM writes)
      if (distSq < 324.0) {
        const dist = Math.sqrt(distSq);
        const alphaQ = Math.round(clamp((18.0 - dist) / 4.0, 0, 1) * 50);
        if (!ent.lastPlateVis) {
          ent.lastPlateVis = true;
          ent.plate.style.display = 'flex';
        }
        if (alphaQ !== ent.lastAlphaQ) {
          ent.lastAlphaQ = alphaQ;
          ent.plate.style.opacity = (alphaQ * 0.02).toFixed(2);
        }
      } else if (ent.lastPlateVis) {
        ent.lastPlateVis = false;
        ent.plate.style.display = 'none';
      }
    }

    // Interactive [E] Prompt when player is within 3.2m (cached innerHTML & class toggle!)
    if (nearestNpc) {
      const isShop = nearestNpc.id === 'sora' && nearestNpc.questMarker === 'shop';
      const pKey = isShop ? (nearestNpc.id + ':s') : nearestNpc.id;
      if (pKey !== lastPromptKey) {
        lastPromptKey = pKey;
        const verb = isShop ? 'Apothecary Stall of' : 'Talk to';
        promptTxt.innerHTML = `${verb} <b>${nearestNpc.name}</b>`;
      }
      if (!lastPromptVis) {
        lastPromptVis = true;
        promptEl.classList.add('show');
      }
    } else if (lastPromptVis) {
      lastPromptVis = false;
      promptEl.classList.remove('show');
    }
  }

  function dispose() {
    if (typeof window !== 'undefined' && typeof window.removeEventListener === 'function') {
      window.removeEventListener('resize', onResize);
    }
    if (root.parentNode) root.parentNode.removeChild(root);
    if (promptEl.parentNode) promptEl.parentNode.removeChild(promptEl);
    if (style.parentNode) style.parentNode.removeChild(style);
  }

  return { hasDOM: true, promptEl, update, dispose };
}

/* ===== MAIN NPC SYSTEM FACTORY (`createNPCSystem`) ===== */
export function createNPCSystem(ctx = {}) {
  const THREE = ctx.THREE;
  if (!THREE) throw new Error('createNPCSystem requires ctx.THREE');

  const scene = ctx.scene || null;
  const camera = ctx.camera || null;
  const WATER_Y = typeof ctx.WATER_Y === 'number' ? ctx.WATER_Y : -1.2;
  const heightAt = typeof ctx.heightAt === 'function' ? ctx.heightAt : () => 1.5;
  const groundY = typeof ctx.groundY === 'function'
    ? ctx.groundY
    : (x, z) => Math.max(heightAt(x, z), WATER_Y - 0.4);

  const RIMK = ctx.RIMK || { value: 1 };
  const RIMCOL = ctx.RIMCOL || { value: new THREE.Color(0xbce4ff) };
  const OUTK = ctx.OUTK || { value: 1 };

  const trackedGeos = new Set();
  const trackedMats = new Set();
  const trackedTexs = new Set();

  const trackGeo = (g) => { if (g) trackedGeos.add(g); return g; };
  const trackMat = (m) => { if (m) trackedMats.add(m); return m; };
  const trackTex = (tx) => { if (tx) trackedTexs.add(tx); return tx; };

  // Fallback toon gradient & materials for standalone / headless verification
  const toonGrad = ctx.toonGrad || (() => {
    const data = new Uint8Array([
      90, 95, 138, 255,
      154, 160, 207, 255,
      224, 228, 255, 255,
      255, 255, 255, 255
    ]);
    const tx = trackTex(new THREE.DataTexture(data, 4, 1, THREE.RGBAFormat));
    tx.minFilter = THREE.NearestFilter;
    tx.magFilter = THREE.NearestFilter;
    tx.generateMipmaps = false;
    tx.needsUpdate = true;
    return tx;
  })();

  const maxAniso = (ctx.renderer && ctx.renderer.capabilities && typeof ctx.renderer.capabilities.getMaxAnisotropy === 'function')
    ? Math.min(8, ctx.renderer.capabilities.getMaxAnisotropy())
    : 8;

  // Colored Cinema Ink Outlines (synced to Settings OUTK uniform!)
  // - Warm sepia-rose (0x5c2c34, 0.0055) on faces/skin so faces NEVER get muddy black edges
  // - Crisp deep plum-navy (0x1b132e) on garments & hair
  const OUT_SKIN = trackMat(makeCinemaOutline(THREE, OUTK, 0.0055, 0x5c2c34));
  const OUT_CLOTH = trackMat(makeCinemaOutline(THREE, OUTK, 0.0062, 0x1b132e));
  const OUT_HAIR_CINEMA = trackMat(makeCinemaOutline(THREE, OUTK, 0.0074, 0x1b132e));
  const OUT_FINE = ctx.OUT_FINE || OUT_CLOTH;
  const OUT_HAIR = ctx.OUT_HAIR || OUT_HAIR_CINEMA;

  const isOutlineMat = (m) => (
    m === OUT_SKIN || m === OUT_CLOTH || m === OUT_HAIR_CINEMA || m === OUT_FINE || m === OUT_HAIR
  );

  const toon = (col, extra) => {
    const opts = Object.assign({ color: col, gradientMap: toonGrad }, extra || {});
    const isHairHl = !!opts._hairHl;
    delete opts._hairHl;
    if (!opts.emissive && !opts.transparent) {
      return trackMat(new THREE.MeshToonMaterial(opts));
    }
    return trackMat(makeCinemaCharMat(THREE, isHairHl ? 'hair' : 'cloth', opts, { toonGrad, RIMK, RIMCOL }));
  };

  const addMesh = (geo, mat, x, y, z, parent, outline) => {
    trackGeo(geo);
    const m = new THREE.Mesh(geo, mat);
    m.position.set(x, y, z);
    m.castShadow = true;
    m.receiveShadow = true;
    if (outline) {
      const o = new THREE.Mesh(geo, outline);
      o.castShadow = false;
      o.receiveShadow = false;
      m.add(o);
    }
    if (parent) parent.add(m);
    return m;
  };

  const addJoint = (parent, x, y, z) => {
    const g = new THREE.Group();
    g.position.set(x, y, z);
    if (parent) parent.add(g);
    return g;
  };

  // Rigid-Bone Static Batcher: collapses rigid child meshes per animated bone (<= 260 meshes total!)
  const _bInv = new THREE.Matrix4();
  const _bRel = new THREE.Matrix4();
  const _bNorm = new THREE.Matrix3();
  const _bV = new THREE.Vector3();
  const _bN = new THREE.Vector3();
  const _whiteTintCol = new THREE.Color(0xffffff);

  function batchRig(rig, def) {
    const outfitMat = rig.mats.outfitMat;

    // Per-character vertex-colored cinema hair material (merges hair + hairSub + Angel-Ring specular halo!)
    const hairVertexToon = trackMat(makeCinemaCharMat(THREE, 'hair', {
      color: 0xffffff,
      vertexColors: true,
      emissive: def.hairEmissive || 0x0a0814,
      emissiveIntensity: 0.24
    }, { toonGrad, RIMK, RIMCOL }));

    // Collect every animated bone/joint/mesh boundary so animation stays 100% intact
    const boundaries = new Set();
    const batchRoots = [];
    const keepNodes = new Set();

    function markBoundary(node, shouldBatchInside = true) {
      if (!node) return;
      boundaries.add(node);
      keepNodes.add(node);
      if (shouldBatchInside && !node.isMesh && !batchRoots.includes(node)) {
        batchRoots.push(node);
      }
    }

    // Core animated skeleton bones:
    // Keep ALL articulated joints (hips, spine, chest, head, shoulders, elbows, thighs, knees)
    // as live boundaries for EVERY NPC so walk/run/dash/wave/role actions articulate smoothly!
    // Sub-joints (neck/up/hand/ankle) remain rigid to their parent animated bone and batch cleanly.
    markBoundary(rig.hips, true);
    markBoundary(rig.spine, true);
    markBoundary(rig.chest, true);
    markBoundary(rig.head, true);
    for (let i = 0; i < 2; i++) {
      markBoundary(rig.arm[i].sh, true);
      markBoundary(rig.arm[i].el, true);
      markBoundary(rig.leg[i].hip, true);
      markBoundary(rig.leg[i].knee, true);
      keepNodes.add(rig.arm[i].up);
      keepNodes.add(rig.arm[i].hand);
      keepNodes.add(rig.leg[i].ankle);
    }
    keepNodes.add(rig.neck);

    // Secondary sway joints & animated prop parts
    const sj = rig.swayJoints;
    markBoundary(sj.pony, true);
    markBoundary(sj.backHair, true);
    markBoundary(sj.twinL, true);
    markBoundary(sj.twinR, true);
    markBoundary(sj.beard, true);
    markBoundary(sj.ahoge, true);
    for (let i = 0; i < sj.sideLocks.length; i++) markBoundary(sj.sideLocks[i].j, true);
    for (let i = 0; i < sj.ribbons.length; i++) keepNodes.add(sj.ribbons[i]);
    for (let i = 0; i < rig.coatPanels.length; i++) markBoundary(rig.coatPanels[i], !rig.coatPanels[i].isMesh);
    for (let i = 0; i < rig.scarfTails.length; i++) markBoundary(rig.scarfTails[i], true);
    for (let i = 0; i < rig.shideStreamers.length; i++) markBoundary(rig.shideStreamers[i].j, true);

    if (rig.elixirCore) markBoundary(rig.elixirCore, false);
    if (rig.staffOrb) markBoundary(rig.staffOrb, false);
    if (rig.fishBobber) markBoundary(rig.fishBobber, false);
    if (rig.pinwheel) markBoundary(rig.pinwheel, true);
    if (rig.fishLine) keepNodes.add(rig.fishLine);
    if (rig.bladeTip) markBoundary(rig.prop);
    else if (rig.prop) keepNodes.add(rig.prop);
    if (rig.hammerTip) keepNodes.add(rig.hammerTip);
    if (rig.anvilTarget) keepNodes.add(rig.anvilTarget);
    if (rig.bladeTip) keepNodes.add(rig.bladeTip);

    rig.root.updateMatrixWorld(true);

    const matIds = new Map();
    let nextMatId = 1;
    const getMatId = (m) => {
      let id = matIds.get(m);
      if (!id) { id = nextMatId++; matIds.set(m, id); }
      return id;
    };

    function resolveBatchMat(origMat) {
      if (origMat === rig.mats.face) return { mat: origMat, color: null, forceRecv: null, uvRegion: null };
      if (origMat === OUT_FINE) return { mat: OUT_CLOTH, color: null, forceRecv: false, uvRegion: null };
      if (origMat === OUT_HAIR) return { mat: OUT_HAIR_CINEMA, color: null, forceRecv: false, uvRegion: null };
      if (origMat === rig.mats.hair || origMat === rig.mats.hairSub) {
        return { mat: hairVertexToon, color: origMat.color, forceRecv: false, uvRegion: null };
      }
      if (origMat && origMat._useAtlas) {
        return {
          mat: outfitMat,
          color: origMat._whiteTint ? _whiteTintCol : origMat.color,
          forceRecv: null,
          uvRegion: origMat._uvRegion || 'solid'
        };
      }
      if (
        origMat &&
        origMat.isMeshToonMaterial &&
        !origMat.map &&
        !origMat.transparent &&
        (!origMat.emissive || origMat.emissive.getHex() === 0)
      ) {
        return { mat: outfitMat, color: origMat.color, forceRecv: null, uvRegion: 'solid' };
      }
      return { mat: origMat, color: null, forceRecv: null, uvRegion: null };
    }

    // Only body/torso bones cast shadows (hips+spine+chest), cutting ~40 NPC shadow casters down to ~8-12!
    const shadowBones = new Set([rig.hips, rig.spine, rig.chest]);

    for (let bi = 0; bi < batchRoots.length; bi++) {
      const bone = batchRoots[bi];
      const collected = [];

      const walkBone = (node) => {
        if (node !== bone && boundaries.has(node)) return;
        const isHeadFace = node === rig.headMesh;
        if (!isHeadFace && node.isMesh && !node.isInstancedMesh && !node.isSkinnedMesh && node.geometry && node.material) {
          collected.push(node);
        }
        const ch = node.children;
        for (let k = 0; k < ch.length; k++) walkBone(ch[k]);
      };
      walkBone(bone);
      if (collected.length === 0) continue;

      _bInv.copy(bone.matrixWorld).invert();
      const buckets = new Map();
      const boneAllowsShadow = shadowBones.has(bone);

      for (let i = 0; i < collected.length; i++) {
        const m = collected[i];
        const isOutline = isOutlineMat(m.material);
        const { mat: batchMat, color: tintColor, forceRecv, uvRegion } = resolveBatchMat(m.material);
        // Merge ears/headband/beret on head cleanly by unifying head outfitMat castShadow/receiveShadow
        const effCast = boneAllowsShadow && !isOutline && m.castShadow && !(bone === rig.head && batchMat === outfitMat);
        const effRecv = isOutline ? false : (forceRecv !== null ? forceRecv : (bone === rig.head ? false : !!m.receiveShadow));
        const key = `${getMatId(batchMat)}|${effCast ? 1 : 0}|${effRecv ? 1 : 0}`;
        let b = buckets.get(key);
        if (!b) {
          b = {
            mat: batchMat,
            castShadow: effCast,
            receiveShadow: effRecv,
            items: [],
            needUV: !!(batchMat.map || batchMat.bumpMap || batchMat.emissiveMap),
            needColor: !!batchMat.vertexColors
          };
          buckets.set(key, b);
        }
        b.items.push({ mesh: m, tintColor, uvRegion });
      }

      // Apply shadow culling on unmerged single meshes too, and merge buckets with >=2 meshes or remapped material/UVs
      const mergedAway = [];
      for (const b of buckets.values()) {
        if (b.items.length === 1 && !b.items[0].tintColor && !b.items[0].uvRegion && b.items[0].mesh.material === b.mat) {
          b.items[0].mesh.castShadow = b.castShadow;
          b.items[0].mesh.receiveShadow = b.receiveShadow;
          continue;
        }

        const prepared = [];
        let totalVerts = 0;
        for (let i = 0; i < b.items.length; i++) {
          const it = b.items[i];
          const srcGeo = it.mesh.geometry;
          let g = srcGeo;
          let tempGeo = false;
          if (srcGeo.index) {
            g = srcGeo.toNonIndexed();
            tempGeo = true;
          }
          const pos = g.attributes && g.attributes.position;
          if (!pos || pos.count === 0) {
            if (tempGeo) g.dispose();
            continue;
          }
          if (!g.attributes.normal) {
            if (!tempGeo) { g = srcGeo.clone(); tempGeo = true; }
            g.computeVertexNormals();
          }
          totalVerts += pos.count;
          prepared.push({ mesh: it.mesh, tintColor: it.tintColor, uvRegion: it.uvRegion, g, tempGeo });
        }
        if (totalVerts === 0) continue;

        const posArr = new Float32Array(totalVerts * 3);
        const normArr = new Float32Array(totalVerts * 3);
        const uvArr = b.needUV ? new Float32Array(totalVerts * 2) : null;
        const colArr = b.needColor ? new Float32Array(totalVerts * 3) : null;

        let vOffset = 0;
        for (let i = 0; i < prepared.length; i++) {
          const { mesh, tintColor, uvRegion, g, tempGeo } = prepared[i];
          const pos = g.attributes.position;
          const norm = g.attributes.normal;
          const uv = g.attributes.uv || null;
          const col = g.attributes.color || null;
          const count = pos.count;
          const reg = uvRegion ? (OUTFIT_UV_REGIONS[uvRegion] || OUTFIT_UV_REGIONS.solid) : null;

          _bRel.multiplyMatrices(_bInv, mesh.matrixWorld);
          _bNorm.getNormalMatrix(_bRel);
          const flip = _bRel.determinant() < 0;
          const tr = tintColor ? tintColor.r : 1;
          const tg = tintColor ? tintColor.g : 1;
          const tb = tintColor ? tintColor.b : 1;

          for (let k = 0; k < count; k += 3) {
            const triLen = Math.min(3, count - k);
            for (let j = 0; j < triLen; j++) {
              const srcIdx = flip && triLen === 3 ? (j === 1 ? k + 2 : j === 2 ? k + 1 : k) : (k + j);
              const dst = vOffset + k + j;
              const d3 = dst * 3;

              _bV.fromBufferAttribute(pos, srcIdx).applyMatrix4(_bRel);
              posArr[d3] = Number.isFinite(_bV.x) ? _bV.x : 0;
              posArr[d3 + 1] = Number.isFinite(_bV.y) ? _bV.y : 0;
              posArr[d3 + 2] = Number.isFinite(_bV.z) ? _bV.z : 0;

              _bN.fromBufferAttribute(norm, srcIdx).applyMatrix3(_bNorm);
              const nl = Math.hypot(_bN.x, _bN.y, _bN.z);
              if (!Number.isFinite(nl) || nl < 1e-4) {
                normArr[d3] = 0;
                normArr[d3 + 1] = 1;
                normArr[d3 + 2] = 0;
              } else {
                normArr[d3] = _bN.x / nl;
                normArr[d3 + 1] = _bN.y / nl;
                normArr[d3 + 2] = _bN.z / nl;
              }

              if (uvArr) {
                const d2 = dst * 2;
                const rawU = uv ? uv.getX(srcIdx) : 0.5;
                const rawV = uv ? uv.getY(srcIdx) : 0.5;
                const cu = Number.isFinite(rawU) ? clamp(rawU, 0, 1) : 0.5;
                const cv = Number.isFinite(rawV) ? clamp(rawV, 0, 1) : 0.5;
                if (reg) {
                  uvArr[d2] = reg[0] + cu * reg[2];
                  uvArr[d2 + 1] = reg[1] + cv * reg[3];
                } else {
                  uvArr[d2] = cu;
                  uvArr[d2 + 1] = cv;
                }
              }

              if (colArr) {
                if (col) {
                  const cr = col.getX(srcIdx), cg = col.getY(srcIdx), cb = col.getZ(srcIdx);
                  colArr[d3] = (Number.isFinite(cr) ? cr : 1) * tr;
                  colArr[d3 + 1] = (Number.isFinite(cg) ? cg : 1) * tg;
                  colArr[d3 + 2] = (Number.isFinite(cb) ? cb : 1) * tb;
                } else {
                  colArr[d3] = tr;
                  colArr[d3 + 1] = tg;
                  colArr[d3 + 2] = tb;
                }
              }
            }
          }
          vOffset += count;
          if (tempGeo) g.dispose();
          mergedAway.push(mesh);
        }

        const mergedGeo = new THREE.BufferGeometry();
        mergedGeo.setAttribute('position', new THREE.BufferAttribute(posArr, 3));
        mergedGeo.setAttribute('normal', new THREE.BufferAttribute(normArr, 3));
        if (uvArr) mergedGeo.setAttribute('uv', new THREE.BufferAttribute(uvArr, 2));
        if (colArr) mergedGeo.setAttribute('color', new THREE.BufferAttribute(colArr, 3));
        mergedGeo.computeBoundingBox();
        mergedGeo.computeBoundingSphere();
        trackGeo(mergedGeo);

        const mergedMesh = new THREE.Mesh(mergedGeo, b.mat);
        mergedMesh.castShadow = b.castShadow;
        mergedMesh.receiveShadow = b.receiveShadow;
        bone.add(mergedMesh);
      }

      for (let i = 0; i < mergedAway.length; i++) {
        const m = mergedAway[i];
        if (m.parent) m.parent.remove(m);
      }
    }

    // Prune anonymous empty helper groups (never touching referenced rig joints/markers!)
    function pruneHelperGroups(node) {
      for (let i = node.children.length - 1; i >= 0; i--) {
        const c = node.children[i];
        pruneHelperGroups(c);
        if (!c.isMesh && !keepNodes.has(c) && c.children.length === 0) {
          node.remove(c);
        }
      }
    }
    pruneHelperGroups(rig.root);

    // Tiny sway accessories (ribbons, cheek locks, ahoge, paper shide, pinwheel) & head face skip shadow casting
    if (rig.headMesh) rig.headMesh.castShadow = false;
    const microDetailNodes = [];
    if (sj.ahoge) microDetailNodes.push(sj.ahoge);
    for (let i = 0; i < sj.sideLocks.length; i++) if (sj.sideLocks[i]?.j) microDetailNodes.push(sj.sideLocks[i].j);
    for (let i = 0; i < sj.ribbons.length; i++) if (sj.ribbons[i]) microDetailNodes.push(sj.ribbons[i]);

    const noShadowRoots = [rig.pinwheel, ...microDetailNodes];
    for (let i = 0; i < rig.shideStreamers.length; i++) noShadowRoots.push(rig.shideStreamers[i].j);
    for (let i = 0; i < noShadowRoots.length; i++) {
      const r = noShadowRoots[i];
      if (!r) continue;
      r.traverse((o) => { if (o.isMesh) o.castShadow = false; });
    }

    // Collect shadow-eligible torso meshes (<= 18m shadow LOD) & outline meshes (<= 22m main / <= 12m detail outline LOD)
    const primaryOutlineParents = new Set([rig.hips, rig.spine, rig.chest, rig.head]);
    const shadowCasters = [];
    const outlineMeshes = [];
    const detailOutlineMeshes = [];
    rig.root.traverse((o) => {
      if (!o.isMesh) return;
      if (o.castShadow) shadowCasters.push(o);
      if (isOutlineMat(o.material)) {
        outlineMeshes.push(o);
        if (!primaryOutlineParents.has(o.parent)) detailOutlineMeshes.push(o);
      }
    });
    rig.shadowCasters = shadowCasters;
    rig.outlineMeshes = outlineMeshes;
    rig.detailOutlineMeshes = detailOutlineMeshes;
    rig.microDetailNodes = microDetailNodes;
  }

  const builderCtx = {
    THREE,
    toon,
    toonGrad,
    RIMK,
    RIMCOL,
    OUT_FINE,
    OUT_HAIR,
    OUT_SKIN,
    OUT_CLOTH,
    OUT_HAIR_CINEMA,
    maxAniso,
    addMesh,
    addJoint,
    trackGeo,
    trackMat,
    batchRig
  };

  const group = new THREE.Group();
  group.name = 'sakura_village_npcs';
  if (scene && typeof scene.add === 'function') {
    scene.add(group);
  }

  /* ===== HAKU SILVER-VIOLET CRESCENT SLASH FX POOL ===== */
  const SLASH_POOL_N = 5;
  const slashCrescentGeo = trackGeo(makeSlashCrescentGeo(THREE, 1.75, 0.62, 2.35));
  const slashWaves = [];
  for (let i = 0; i < SLASH_POOL_N; i++) {
    const sm = trackMat(new THREE.MeshBasicMaterial({
      vertexColors: true,
      transparent: true,
      opacity: 0.92,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
      depthWrite: false
    }));
    const meshWave = new THREE.Mesh(slashCrescentGeo, sm);
    meshWave.visible = false;
    meshWave.frustumCulled = false;
    group.add(meshWave);
    slashWaves.push({ mesh: meshWave, mat: sm, life: 0, maxLife: 0.28, vx: 0, vz: 0 });
  }
  let slashHead = 0;

  function spawnHakuSlashWave(x, y, z, yaw, tiltZ) {
    const sw = slashWaves[slashHead];
    slashHead = (slashHead + 1) % SLASH_POOL_N;
    sw.life = sw.maxLife = 0.28;
    sw.vx = Math.sin(yaw) * 6.5;
    sw.vz = Math.cos(yaw) * 6.5;
    sw.mesh.position.set(x + Math.sin(yaw) * 0.45, y + 1.05, z + Math.cos(yaw) * 0.45);
    sw.mesh.rotation.set(0, yaw, tiltZ);
    sw.mesh.scale.setScalar(0.72);
    sw.mat.opacity = 0.95;
    sw.mesh.visible = true;
  }

  function updateSlashWaves(dt) {
    for (let i = 0; i < SLASH_POOL_N; i++) {
      const sw = slashWaves[i];
      if (sw.life <= 0) continue;
      sw.life -= dt;
      if (sw.life <= 0) {
        sw.mesh.visible = false;
        continue;
      }
      const p = 1 - sw.life / sw.maxLife;
      sw.mesh.position.x += sw.vx * dt;
      sw.mesh.position.z += sw.vz * dt;
      sw.mesh.scale.setScalar(0.72 + p * 0.72);
      sw.mat.opacity = Math.pow(1 - p, 1.35) * 0.92;
    }
  }

  /* ===== INSTANTIATE ALL 11 DETAILED ANIME HUMAN CHARACTERS ===== */
  // Default VILLAGE_SPOTS-aligned coordinates (guaranteed dry & clear of Sanctuary & plinth stairs)
  const INITIAL_SPOTS = {
    ayaka: { x: -5.4, z: -11.6, rotY: 0.58 },
    renji: { x: -15.5, z: -5.1, rotY: 0.52 },
    sora: { x: 12.0, z: 2.6, rotY: -1.45 },
    haku: { x: 0.0, z: -153.2, rotY: 0.0 },
    elder: { x: -13.2, z: -16.2, rotY: 0.785 },
    takeshi: { x: -2.4, z: -33.4, rotY: 0.14 },
    mei: { x: 12.2, z: 6.5, rotY: -1.75 },
    hana: { x: -8.6, z: 5.4, rotY: 1.12 },
    ken: { x: -21.2, z: 38.4, rotY: -2.28 },
    haru: { x: -4.6, z: 7.2, rotY: 0.88 },
    daiki: { x: 9.4, z: -30.5, rotY: -0.42 }
  };

  const DEFAULT_HANA_PATH = [
    { x: -8.6, z: 5.4 },
    { x: -3.2, z: 8.8 },
    { x: 4.2, z: 9.2 },
    { x: 10.6, z: 5.8 },
    { x: 9.8, z: -2.4 },
    { x: 3.6, z: -5.2 },
    { x: -3.8, z: -3.8 }
  ];

  const DEFAULT_HARU_PATH = [
    { x: -4.6, z: 7.2 },
    { x: 2.8, z: 8.4 },
    { x: 5.2, z: 1.8 },
    { x: 1.8, z: -3.4 },
    { x: -4.4, z: -1.8 }
  ];

  // Canonical role action kinds (100% synced with src/world/npc_vrm.js!)
  const NPC_ACTION_KINDS = {
    ayaka: 'pray',
    renji: 'forge',
    sora: 'alchemy',
    elder: 'sage',
    mei: 'tea',
    hana: 'flower',
    haru: 'play_hop',
    takeshi: 'guard_salute',
    daiki: 'chop',
    ken: 'fish',
    haku: 'katana_ready',
    guildmaster: 'sage',
    portmerchant: 'tea'
  };

  // Shadow Forest Outpost dais deck anchor (synced from spots.outpostCenter in placeAtSpots)
  // Exact 10-sided decagon apothems: inner moss top 3.4*cos(18°)=3.23m, outer stone rim 4.2*cos(18°)=3.99m
  let outpostX = 0.0;
  let outpostZ = -155.5;
  function npcSurfaceY(x, z) {
    const base = groundY(x, z);
    const d = Math.hypot(x - outpostX, z - outpostZ);
    if (d < 3.92) {
      const oy = groundY(outpostX, outpostZ);
      const innerY = Math.max(base, oy + 0.27);
      const outerY = Math.max(base, oy + 0.12);
      if (d <= 3.18) return innerY;
      if (d <= 3.32) return lerp(innerY, outerY, smoothstep(3.18, 3.32, d));
      if (d <= 3.88) return outerY;
      return lerp(outerY, base, smoothstep(3.88, 3.92, d));
    }
    return base;
  }

  // Relative patrol / station micro-step offsets anchored to each NPC's homePos
  const LOCAL_PATROL_OFFSETS = {
    // Smooth open grassy courtyard in front of Shadow Forest Outpost dais (all d >= 6.8m from dais center!)
    haku: [
      { dx: 0.0, dz: 4.6 },
      { dx: 4.8, dz: 6.6 },
      { dx: 0.0, dz: 9.6 },
      { dx: -4.8, dz: 6.6 }
    ],
    takeshi: [
      { dx: 0.0, dz: 0.0 },
      { dx: 4.6, dz: 1.4 },
      { dx: 2.0, dz: 5.2 },
      { dx: -2.2, dz: 3.4 }
    ],
    daiki: [
      { dx: 0.0, dz: 0.0 },
      { dx: 2.2, dz: -1.6 },
      { dx: 3.4, dz: 1.4 },
      { dx: 0.6, dz: 2.0 }
    ],
    mei: [
      { dx: 0.0, dz: 0.0 },
      { dx: -1.8, dz: 1.4 },
      { dx: -1.5, dz: -1.6 },
      { dx: 0.4, dz: 1.1 }
    ],
    // Subtle station micro-steps for artisans & story cast so they feel naturally alive
    ayaka: [
      { dx: 0.0, dz: 0.0 },
      { dx: 0.95, dz: 0.55 },
      { dx: -0.85, dz: 0.72 }
    ],
    renji: [
      { dx: 0.0, dz: 0.0 },
      { dx: 0.48, dz: -0.42 },
      { dx: -0.32, dz: -0.52 }
    ],
    sora: [
      { dx: 0.0, dz: 0.0 },
      { dx: -0.95, dz: 0.85 },
      { dx: -0.75, dz: -0.95 }
    ],
    elder: [
      { dx: 0.0, dz: 0.0 },
      { dx: 0.92, dz: 0.88 },
      { dx: -0.68, dz: 1.05 }
    ],
    ken: [
      { dx: 0.0, dz: 0.0 },
      { dx: 0.42, dz: -0.35 }
    ],
    guildmaster: [
      { dx: 0.0, dz: 0.0 },
      { dx: 1.1, dz: 0.75 },
      { dx: -0.75, dz: 1.0 }
    ],
    portmerchant: [
      { dx: 0.0, dz: 0.0 },
      { dx: -0.9, dz: 0.8 },
      { dx: 0.7, dz: 0.95 }
    ]
  };

  function buildLocalPatrol(id, homePos, baseYOffset) {
    const offs = LOCAL_PATROL_OFFSETS[id];
    if (!offs || offs.length < 2) return null;
    const baseY = homePos.y;
    const pts = [];
    for (let i = 0; i < offs.length; i++) {
      const px = homePos.x + offs[i].dx;
      const pz = homePos.z + offs[i].dz;
      const h = heightAt(px, pz);
      if (h <= WATER_Y + 0.42) continue;
      // Artisans with raised plinths (e.g. Renji's forge deck) stay cleanly on level ground
      const gy = (id === 'haku' ? npcSurfaceY(px, pz) : groundY(px, pz)) + (id === 'haku' ? 0 : (baseYOffset || 0));
      if (i > 0 && id !== 'haku' && Math.abs(gy - baseY) > 0.65) continue;
      pts.push({ x: px, z: pz });
    }
    return pts.length >= 2 ? pts : null;
  }

  function createInitialPoseState() {
    return {
      hipY: 0, hipRx: 0, hipRy: 0, hipRz: 0,
      spRx: 0, spRy: 0, spRz: 0,
      chRx: 0, chRy: 0, chRz: 0,
      rShRx: -0.10, rShRy: 0, rShRz: -0.14, rElRx: -0.24,
      lShRx: -0.10, lShRy: 0, lShRz: 0.14, lElRx: -0.24,
      rLegRx: 0, rLegRz: -0.04, rKneeRx: 0,
      lLegRx: 0, lLegRz: 0.04, lKneeRx: 0,
      headPitch: 0, headYaw: 0, headRoll: 0
    };
  }

  const npcs = [];
  const npcMap = new Map();

  NPC_CAST_DEFS.forEach((def, index) => {
    const rig = buildAnimeHumanRig(builderCtx, def);
    if (typeof ctx.genshinFaceHook === 'function' && rig.mats && rig.mats.face) {
      try { rig.headAxes = ctx.genshinFaceHook(rig.mats.face); } catch (e) { rig.headAxes = null; }
    }
    trackTex(rig.faceCtrl.tex);
    trackTex(rig.outfitTex);
    trackTex(rig.outfitBump);
    group.add(rig.root);

    const sp = INITIAL_SPOTS[def.id] || def.defaultSpot;
    const gy = def.id === 'haku' ? npcSurfaceY(sp.x, sp.z) : groundY(sp.x, sp.z);
    const initYOff = (typeof sp.y === 'number' && Number.isFinite(sp.y)) ? Math.max(0, sp.y - gy) : 0;
    const pos = new THREE.Vector3(sp.x, gy + initYOff, sp.z);
    const homePos = pos.clone();

    rig.root.position.copy(pos);
    rig.root.rotation.y = sp.rotY || 0;

    const isArtisan = def.id === 'ayaka' || def.id === 'renji' || def.id === 'sora' ||
      def.id === 'elder' || def.id === 'ken' || def.id === 'guildmaster' || def.id === 'portmerchant';
    const initialPath = def.id === 'hana'
      ? DEFAULT_HANA_PATH.slice()
      : def.id === 'haru'
        ? DEFAULT_HARU_PATH.slice()
        : buildLocalPatrol(def.id, homePos, initYOff);

    const npc = {
      id: def.id,
      name: def.name,
      shortName: def.shortName,
      title: def.title,
      role: def.role,
      isMainCast: !!def.isMainCast,
      isShop: !!def.isShop,
      isArtisan,
      bodyType: def.bodyType,
      height: def.height,
      eyeHeight: rig.eyeHeight,
      minimapColor: def.minimapColor,
      interactRadius: 3.2,
      visible: true,
      root: rig.root,
      group: rig.root,
      rig,
      pos,
      homePos,
      baseYOffset: initYOff,
      rotY: sp.rotY || 0,
      baseRotY: sp.rotY || 0,
      questMarker: def.id === 'ayaka' ? '!' : null,
      companionActive: false,
      // Shared Motion Telemetry Contract (100% synced with npc_vrm.js!)
      speed: 0,
      gaitMode: 'idle',
      walkW: 0,
      runW: 0,
      dashW: 0,
      actionKind: NPC_ACTION_KINDS[def.id] || 'sage',
      actionW: isArtisan ? 0.85 : 0,
      actionPh: index * 1.15,
      waveW: 0,
      atkW: 0,
      atkPh: 0,
      turnLean: 0,
      walkPh: index * 1.3,
      idlePh: index * 1.97,
      blinkTimer: 1.8 + (index % 5) * 0.65,
      blinkVal: 0,
      expr: def.defaultExpr || 'neutral',
      baseExpr: def.defaultExpr || 'neutral',
      talkPh: 0,
      headYaw: 0,
      headPitch: 0,
      // Patrol & pace rhythm state
      patrolPath: initialPath,
      patrolSpeed: def.patrolSpeed || (def.id === 'takeshi' ? 1.65 : def.id === 'daiki' ? 1.55 : def.id === 'mei' ? 1.50 : def.id === 'haku' ? 2.0 : 1.15),
      wpIdx: 0,
      wpPause: isArtisan ? (3.5 + (index % 4) * 1.2) : (0.6 + (index % 3) * 0.6),
      wpLegMode: 'walk',
      wpDashDone: false,
      // Renji hammering & ember spark state
      hammerPh: 0,
      lastSparkCycle: -1,
      // Haku companion combat & wind-dash state
      atkT: 0,
      atkDur: 0.42,
      atkCd: 0,
      combo: 0,
      hitDealt: false,
      dashT: 0,
      dashDur: 0.42,
      dashCd: 0,
      dashSparkT: 0,
      swimming: false,
      // Smoothed procedural pose & debug/test state
      pose: createInitialPoseState(),
      _poseInit: false,
      _prevRotY: sp.rotY || 0,
      _forcedMode: null,
      _forcedAtkPh: 0,
      // Distance LOD, shadow culling, outline LOD & animation throttle state
      shadowCasters: rig.shadowCasters || [],
      vrmShadowCasters: null,
      shadowsEnabled: true,
      outlineMeshes: rig.outlineMeshes || [],
      detailOutlineMeshes: rig.detailOutlineMeshes || [],
      microDetailNodes: rig.microDetailNodes || [],
      outlinesEnabled: true,
      detailOutlinesEnabled: true,
      microDetailsEnabled: true,
      lodDt: 0,
      wasCulled: true,
      setExpression(e) {
        npc.expr = e || npc.baseExpr;
      },
      teleport(x, z, rotY, explicitY) {
        const g = npc.id === 'haku' ? npcSurfaceY(x, z) : groundY(x, z);
        let yOff = 0;
        if (typeof explicitY === 'number' && Number.isFinite(explicitY)) {
          yOff = Math.max(0, explicitY - g);
          npc.baseYOffset = yOff;
        } else if (npc.id !== 'haku' && Math.hypot(x - npc.homePos.x, z - npc.homePos.z) < 1.2) {
          yOff = npc.baseYOffset || 0;
        }
        npc.pos.set(x, g + yOff, z);
        if (typeof rotY === 'number' && Number.isFinite(rotY)) {
          npc.rotY = rotY;
          npc._prevRotY = rotY;
        }
        npc.root.position.copy(npc.pos);
        npc.root.rotation.y = npc.rotY;
      }
    };

    npcs.push(npc);
    npcMap.set(def.id, npc);
  });

  // Dispose intermediate unreferenced geometries & template materials after rigid-bone static batching
  {
    const liveGeos = new Set();
    const liveMats = new Set();
    group.traverse((o) => {
      if (o.geometry) liveGeos.add(o.geometry);
      if (o.material) liveMats.add(o.material);
    });
    for (const g of Array.from(trackedGeos)) {
      if (!liveGeos.has(g)) {
        if (typeof g.dispose === 'function') g.dispose();
        trackedGeos.delete(g);
      }
    }
    for (const m of Array.from(trackedMats)) {
      if (!liveMats.has(m)) {
        if (typeof m.dispose === 'function') m.dispose();
        trackedMats.delete(m);
      }
    }
  }

  /* ===== HELPER LOOKUPS & PUBLIC API METHODS ===== */
  function getNPC(rawId) {
    if (!rawId) return null;
    if (typeof rawId === 'object' && rawId.id) return npcMap.get(rawId.id) || null;
    const norm = normalizeNPCId(rawId);
    if (npcMap.has(norm)) return npcMap.get(norm);
    return npcs.find((n) => n.name.toLowerCase().includes(norm) || n.shortName.toLowerCase() === norm) || null;
  }

  function setQuestMarker(id, type) {
    const npc = getNPC(id);
    if (!npc) return false;
    npc.questMarker = normalizeMarkerType(type);
    return true;
  }

  let dialogueFocusId = null;
  function setDialogueFocus(id) {
    if (!id) {
      if (dialogueFocusId) {
        const prev = getNPC(dialogueFocusId);
        if (prev) prev.expr = prev.baseExpr;
      }
      dialogueFocusId = null;
      return;
    }
    const npc = getNPC(id);
    dialogueFocusId = npc ? npc.id : null;
  }

  function setCompanionActive(active) {
    const haku = npcMap.get('haku');
    if (!haku) return false;
    const next = !!active;
    const wasActive = haku.companionActive;
    haku.companionActive = next;
    haku.visible = true;
    haku.wasCulled = false;
    haku.root.visible = true;

    if (next && !wasActive) {
      const pPos = ctx.P && ctx.P.pos;
      if (pPos) {
        const dist = Math.hypot(haku.pos.x - pPos.x, haku.pos.z - pPos.z);
        if (dist > 26) {
          const pFace = (ctx.P && typeof ctx.P.face === 'number') ? ctx.P.face : 0;
          const backAng = pFace + Math.PI - 0.55;
          const sx = pPos.x + Math.sin(backAng) * 2.8;
          const sz = pPos.z + Math.cos(backAng) * 2.8;
          const sy = groundY(sx, sz);
          haku.pos.set(sx, sy, sz);
          haku.rotY = pFace;
          haku.root.position.copy(haku.pos);
          haku.root.rotation.y = haku.rotY;
          if (typeof ctx.burst === 'function') {
            ctx.burst(sx, sy + 1.0, sz, 28, 0x9c88ff, 6.5, 2.6);
          }
        }
      }
    } else if (!next && wasActive) {
      haku.speed = 0;
      haku.atkT = 0;
      haku.dashT = 0;
    }
    return haku.companionActive;
  }

  function isCompanionActive() {
    const haku = npcMap.get('haku');
    return !!(haku && haku.companionActive);
  }

  function sanitizeWaypoints(rawList) {
    if (!Array.isArray(rawList) || rawList.length < 2) return null;
    const clean = [];
    for (let i = 0; i < rawList.length; i++) {
      const pt = rawList[i];
      if (!pt) continue;
      const x = Array.isArray(pt) ? pt[0] : pt.x;
      const z = Array.isArray(pt) ? pt[1] : pt.z;
      if (!Number.isFinite(x) || !Number.isFinite(z)) continue;
      if (heightAt(x, z) > WATER_Y + 0.45) {
        clean.push({ x, z });
      }
    }
    return clean.length >= 2 ? clean : null;
  }

  function placeAtSpots(spots) {
    if (!spots || typeof spots !== 'object') return;
    const spotAliases = {
      ayaka: ['ayaka', 'shrine_maiden', 'miko'],
      renji: ['renji', 'smith', 'blacksmith'],
      sora: ['sora', 'alchemist'],
      haku: ['haku', 'outpost'],
      elder: ['elder', 'genkei', 'elderHall'],
      takeshi: ['takeshi', 'guard', 'watchman'],
      mei: ['mei', 'teaKeeper', 'teakeeper', 'tea_keeper'],
      hana: ['hana', 'flowerGirl', 'flower_girl'],
      ken: ['ken', 'fisher', 'fisherman'],
      haru: ['haru', 'kid', 'boy'],
      daiki: ['daiki', 'woodcutter', 'lumberjack']
    };

    if (spots.outpostCenter && Number.isFinite(spots.outpostCenter.x) && Number.isFinite(spots.outpostCenter.z)) {
      outpostX = spots.outpostCenter.x;
      outpostZ = spots.outpostCenter.z;
    }

    for (const npc of npcs) {
      const keys = spotAliases[npc.id] || [npc.id];
      let found = null;
      for (let i = 0; i < keys.length; i++) {
        if (spots[keys[i]] && Number.isFinite(spots[keys[i]].x) && Number.isFinite(spots[keys[i]].z)) {
          found = spots[keys[i]];
          break;
        }
      }
      if (found) {
        const gy = npc.id === 'haku' ? npcSurfaceY(found.x, found.z) : groundY(found.x, found.z);
        npc.baseYOffset = (typeof found.y === 'number' && Number.isFinite(found.y))
          ? Math.max(0, found.y - gy)
          : 0;
        npc.homePos.set(found.x, gy + npc.baseYOffset, found.z);
        if (typeof found.rotY === 'number' && Number.isFinite(found.rotY)) {
          npc.baseRotY = found.rotY;
        }
        if (!(npc.id === 'haku' && npc.companionActive)) {
          npc.pos.copy(npc.homePos);
          npc.rotY = npc.baseRotY;
          npc._prevRotY = npc.rotY;
          npc.root.position.copy(npc.pos);
          npc.root.rotation.y = npc.rotY;
        }
        if (npc.id !== 'hana' && npc.id !== 'haru') {
          npc.patrolPath = buildLocalPatrol(npc.id, npc.homePos, npc.baseYOffset);
          npc.wpIdx = 0;
        }
      }
    }

    // Orient Renji cleanly toward the Forge Anvil if anvil anchor is provided
    if (spots.anvil && Number.isFinite(spots.anvil.x) && Number.isFinite(spots.anvil.z)) {
      const renji = npcMap.get('renji');
      if (renji) {
        const dx = spots.anvil.x - renji.homePos.x;
        const dz = spots.anvil.z - renji.homePos.z;
        if (Math.hypot(dx, dz) > 0.15) {
          renji.baseRotY = Math.atan2(dx, dz);
          renji.rotY = renji.baseRotY;
          renji.root.rotation.y = renji.rotY;
        }
      }
    }

    // Apply cobblestone villagerPath & plaza kidPath loops if provided by village.js
    const hana = npcMap.get('hana');
    const vPath = sanitizeWaypoints(spots.hanaPath || spots.villagerPath);
    if (hana && vPath) {
      hana.patrolPath = vPath;
      hana.wpIdx = 0;
    }

    const haru = npcMap.get('haru');
    const kPath = sanitizeWaypoints(spots.haruPath || spots.kidPath);
    if (haru && kPath) {
      haru.patrolPath = kPath;
      haru.wpIdx = 0;
    }
  }

  function getNearestInteractable(pos, maxDist) {
    const p = pos || (ctx.P && ctx.P.pos);
    if (!p) return null;

    const searchMax = (typeof maxDist === 'number' && Number.isFinite(maxDist)) ? maxDist : 3.2;
    let bestPriority = -1;
    let bestDist = searchMax;
    let bestNpc = null;

    for (let i = 0; i < npcs.length; i++) {
      const npc = npcs[i];
      const isShown = npc.root.visible || !!(npc.vrmState && npc.vrmState.ok && npc.vrmState.wrap && npc.vrmState.wrap.visible);
      if (!npc.visible || !isShown) continue;
      const dx = npc.pos.x - p.x;
      const dz = npc.pos.z - p.z;
      const dy = Math.abs((npc.pos.y || 0) - (p.y || 0));
      if (dy > 4.2) continue;
      const d = Math.hypot(dx, dz);
      if (d > searchMax) continue;

      // Skip companion Haku if he is actively mid-attack/dash so he never blocks combat
      const isActiveComp = npc.id === 'haku' && npc.companionActive;
      if (isActiveComp && (npc.atkT > 0 || npc.dashT > 0)) continue;

      // Priority ensures stationary & quest-marked NPCs ALWAYS win over following companion Haku!
      const prio = (npc.questMarker === '!' || npc.questMarker === '?') ? 3
        : !isActiveComp ? 2
        : 1;

      if (prio > bestPriority || (prio === bestPriority && d < bestDist)) {
        bestPriority = prio;
        bestDist = d;
        bestNpc = npc;
      }
    }
    return bestNpc;
  }

  let interactHandler = typeof ctx.onInteract === 'function' ? ctx.onInteract : null;
  function setInteractHandler(fn) {
    interactHandler = typeof fn === 'function' ? fn : null;
  }

  function interactNearest(pos, maxDist) {
    const target = getNearestInteractable(pos, maxDist);
    if (interactHandler && target) {
      interactHandler(target);
    }
    return target;
  }

  function getMotionSnapshot() {
    const out = [];
    for (let i = 0; i < npcs.length; i++) {
      const n = npcs[i];
      out.push({
        id: n.id,
        speed: Number.isFinite(n.speed) ? n.speed : 0,
        gaitMode: n.gaitMode || 'idle',
        walkW: Number.isFinite(n.walkW) ? n.walkW : 0,
        runW: Number.isFinite(n.runW) ? n.runW : 0,
        dashW: Number.isFinite(n.dashW) ? n.dashW : 0,
        actionKind: n.actionKind || 'sage',
        actionW: Number.isFinite(n.actionW) ? n.actionW : 0,
        waveW: Number.isFinite(n.waveW) ? n.waveW : 0,
        hasVRM: !!(n.vrmState && n.vrmState.ok)
      });
    }
    return out;
  }

  const VALID_TEST_MODES = new Set(['idle', 'walk', 'run', 'dash', 'action', 'combat']);
  function forceTestState(id, mode) {
    const cleanMode = (mode === null || mode === undefined || mode === '' || mode === 'auto' || mode === 'clear')
      ? null
      : String(mode).trim().toLowerCase();
    if (cleanMode !== null && !VALID_TEST_MODES.has(cleanMode)) return false;

    const applyTo = (npc) => {
      npc._forcedMode = cleanMode;
      if (cleanMode === 'dash') {
        npc.dashDur = 0.42;
        npc.dashT = 0.24;
      } else if (cleanMode !== null) {
        npc.dashT = 0;
      }
      if (cleanMode === 'combat') {
        npc._forcedAtkPh = 0;
        npc.combo = (npc.combo + 1) % 3;
      }
    };

    if (id === 'all' || id === '*') {
      for (let i = 0; i < npcs.length; i++) applyTo(npcs[i]);
      return true;
    }
    const npc = getNPC(id);
    if (!npc) return false;
    applyTo(npc);
    return true;
  }

  const _projV = new THREE.Vector3();
  const _strikeW = new THREE.Vector3();

  const ui = createNPCFloatingUI(npcs, () => {
    const pPos = ctx.P && ctx.P.pos;
    const target = getNearestInteractable(pPos, 3.2);
    if (interactHandler) {
      interactHandler(target);
    } else if (typeof window !== 'undefined' && typeof KeyboardEvent !== 'undefined') {
      window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyE', key: 'e', bubbles: true }));
    }
  });

  if (ctx.spots) {
    placeAtSpots(ctx.spots);
  }

  /* ===== HAKU ACTIVE COMPANION AI & MONSTER ASSIST COMBAT ===== */
  function updateCompanionHaku(haku, dt, t, playerPos, mons, damageMonFn) {
    if (haku.atkCd > 0) haku.atkCd = Math.max(0, haku.atkCd - dt);
    if (haku.dashCd > 0) haku.dashCd = Math.max(0, haku.dashCd - dt);
    if (haku.dashT > 0) haku.dashT = Math.max(0, haku.dashT - dt);
    if (haku.dashSparkT > 0) haku.dashSparkT = Math.max(0, haku.dashSparkT - dt);

    const distToPlayer = Math.hypot(haku.pos.x - playerPos.x, haku.pos.z - playerPos.z);

    // Seamless warp catch-up if player swam/teleported > 38m away
    if (distToPlayer > 38) {
      const pFace = (ctx.P && typeof ctx.P.face === 'number') ? ctx.P.face : 0;
      const ang = pFace + Math.PI - 0.55;
      const tx = playerPos.x + Math.sin(ang) * 2.8;
      const tz = playerPos.z + Math.cos(ang) * 2.8;
      const ty = groundY(tx, tz);
      haku.pos.set(tx, ty, tz);
      haku.speed = 0;
      haku.atkT = 0;
      haku.dashT = 0;
      if (typeof ctx.burst === 'function') {
        ctx.burst(tx, ty + 1.0, tz, 20, 0x8e7cff, 5.5, 2.2);
      }
      return;
    }

    // 1. Scan for nearby hostile monsters or low-flying/landed dragons within 18.5m of Kaito
    let bestTarget = null;
    let bestScore = 1e9;
    let targetIsDragon = false;

    if (Array.isArray(mons) && distToPlayer < 26) {
      for (let i = 0; i < mons.length; i++) {
        const m = mons[i];
        if (!m || !m.active || m.dying > 0 || m.hp <= 0 || !m.pos) continue;
        const dp = Math.hypot(m.pos.x - playerPos.x, m.pos.z - playerPos.z);
        if (dp > 18.5) continue;
        const dh = Math.hypot(m.pos.x - haku.pos.x, m.pos.z - haku.pos.z);
        const score = dh + dp * 0.35;
        if (score < bestScore) {
          bestScore = score;
          bestTarget = m;
          targetIsDragon = false;
        }
      }
    }

    const dragons = (ctx.creatureSys && ctx.creatureSys.dragons) || ctx.dragons;
    if (!bestTarget && Array.isArray(dragons) && distToPlayer < 28) {
      for (let i = 0; i < dragons.length; i++) {
        const dr = dragons[i];
        if (!dr || !dr.active || dr.dying > 0 || dr.hp <= 0 || !dr.pos) continue;
        if (dr.pos.y - playerPos.y > 9.0) continue;
        const dp = Math.hypot(dr.pos.x - playerPos.x, dr.pos.z - playerPos.z);
        if (dp <= 22) {
          bestTarget = dr;
          targetIsDragon = true;
          break;
        }
      }
    }

    // 2. Progress ongoing sword slash & trigger real assist damage + crescent wave at apex!
    if (haku.atkT > 0) {
      haku.atkT = Math.max(0, haku.atkT - dt);
      if (!haku.hitDealt && haku.atkT <= haku.atkDur * 0.60) {
        haku.hitDealt = true;
        const tilt = haku.combo === 0 ? -0.38 : haku.combo === 1 ? 0.40 : 0.06;
        spawnHakuSlashWave(haku.pos.x, haku.pos.y, haku.pos.z, haku.rotY, tilt);

        if (typeof ctx.burst === 'function') {
          ctx.burst(
            haku.pos.x + Math.sin(haku.rotY) * 1.4,
            haku.pos.y + 1.05,
            haku.pos.z + Math.cos(haku.rotY) * 1.4,
            18,
            haku.combo === 2 ? 0x74f2ff : 0x9c84ff,
            7.2,
            2.4
          );
        }

        const pLvl = (ctx.P && ctx.P.lvl) || 1;
        const baseDmg = Math.round((16 + pLvl * 2.5) * (haku.combo === 2 ? 1.28 : 1.0));
        const fx = Math.sin(haku.rotY);
        const fz = Math.cos(haku.rotY);

        if (Array.isArray(mons)) {
          let hits = 0;
          for (let i = 0; i < mons.length; i++) {
            const m = mons[i];
            if (!m || !m.active || m.dying > 0 || m.hp <= 0 || !m.pos) continue;
            const dx = m.pos.x - haku.pos.x;
            const dz = m.pos.z - haku.pos.z;
            const d = Math.hypot(dx, dz);
            const reach = 3.35 + (m.sc || 1) * 0.5;
            if (d > reach) continue;
            if (d > 0.6 && (dx * fx + dz * fz) / d < -0.15) continue;

            const crit = haku.combo === 2 || Math.random() < 0.20;
            const dmg = crit ? Math.round(baseDmg * 1.45) : baseDmg;
            const nx = d > 1e-4 ? dx / d : fx;
            const nz = d > 1e-4 ? dz / d : fz;
            if (typeof damageMonFn === 'function') {
              damageMonFn(m, dmg, crit, nx, nz, crit ? 9 : 6);
            } else {
              m.hp = Math.max(0, m.hp - dmg);
            }
            hits++;
            if (hits >= 3) break;
          }
        }

        if (targetIsDragon && ctx.creatureSys && typeof ctx.creatureSys.damageDragonsInSlash === 'function') {
          ctx.creatureSys.damageDragonsInSlash(haku.pos, haku.rotY, 5.4, 1.4, baseDmg, 7, true);
        }
      }
    }

    // 3. Pursue & Slash Target OR Smoothly Match Kaito's Pace (Walk / Sprint / C2 Wind-Dash!)
    let moveVx = 0;
    let moveVz = 0;

    if (bestTarget && bestTarget.pos) {
      const dx = bestTarget.pos.x - haku.pos.x;
      const dz = bestTarget.pos.z - haku.pos.z;
      const dist = Math.hypot(dx, dz) || 0.001;
      const atkReach = targetIsDragon ? 4.4 : 2.35 + (bestTarget.sc || 1) * 0.42;
      const desiredYaw = Math.atan2(dx, dz);
      haku.rotY += angDiff(haku.rotY, desiredYaw) * (1 - Math.exp(-13 * dt));

      if (dist > atkReach) {
        if (dist > 5.0 && dist < 16.0 && haku.dashCd <= 0 && haku.atkT <= 0) {
          haku.dashDur = 0.42;
          haku.dashT = 0.42;
          haku.dashCd = 3.0;
          haku.dashSparkT = 0;
          if (typeof ctx.burst === 'function') {
            ctx.burst(haku.pos.x, haku.pos.y + 0.95, haku.pos.z, 14, 0x7ef2ff, 6.0, 1.7);
          }
        }
        let spd = 6.8;
        if (haku.dashT > 0) {
          const env = dashEnvelopeC2(1 - haku.dashT / Math.max(0.05, haku.dashDur));
          spd = lerp(6.6, 13.5, env);
        }
        moveVx = (dx / dist) * spd;
        moveVz = (dz / dist) * spd;
      } else if (haku.atkCd <= 0 && haku.atkT <= 0) {
        haku.combo = (haku.combo + 1) % 3;
        haku.atkDur = haku.combo === 2 ? 0.46 : 0.40;
        haku.atkT = haku.atkDur;
        haku.atkCd = 0.86;
        haku.hitDealt = false;
      }
    } else {
      // Natural flanking companion formation ~2.85m behind-right of Kaito
      const pFace = (ctx.P && typeof ctx.P.face === 'number') ? ctx.P.face : 0;
      const pSpd = (ctx.P && Number.isFinite(ctx.P.speed)) ? ctx.P.speed : 0;
      const formAng = pFace + Math.PI - 0.56;
      const goalX = playerPos.x + Math.sin(formAng) * 2.85;
      const goalZ = playerPos.z + Math.cos(formAng) * 2.85;
      const dx = goalX - haku.pos.x;
      const dz = goalZ - haku.pos.z;
      const goalDist = Math.hypot(dx, dz);

      if (distToPlayer < 1.25 && distToPlayer > 0.05) {
        // Step gently aside so Haku never overlaps Kaito
        const pushX = (haku.pos.x - playerPos.x) / distToPlayer;
        const pushZ = (haku.pos.z - playerPos.z) / distToPlayer;
        moveVx = pushX * 2.2;
        moveVz = pushZ * 2.2;
      } else if (goalDist > 1.35) {
        // Sleek Anime Wind-Dash / Glide when catching up (> 12.5m)!
        if (distToPlayer > 12.5 && haku.dashCd <= 0 && haku.atkT <= 0) {
          haku.dashDur = 0.42;
          haku.dashT = 0.42;
          haku.dashCd = 2.8;
          haku.dashSparkT = 0;
          if (typeof ctx.burst === 'function') {
            ctx.burst(haku.pos.x, haku.pos.y + 0.92, haku.pos.z, 14, 0x7ef2ff, 5.8, 1.6);
          }
        }

        let targetSpd;
        if (haku.dashT > 0) {
          const env = dashEnvelopeC2(1 - haku.dashT / Math.max(0.05, haku.dashDur));
          targetSpd = lerp(6.4, 13.5, env);
        } else if (goalDist > 6.0 || (goalDist > 3.0 && pSpd > 3.6)) {
          // Fluid anime sprint (~6.4 m/s, scaling smoothly up to 7.8 m/s on long catch-up)
          targetSpd = clamp(6.0 + (goalDist - 6.0) * 0.25 + Math.max(0, pSpd - 4.0) * 0.35, 5.4, 7.8);
        } else {
          // Calm walk (~2.2 m/s) when closing short range (2.5..6m) or when Kaito walks
          targetSpd = clamp(1.9 + (goalDist - 1.35) * 0.35 + Math.min(pSpd, 2.8) * 0.25, 1.75, 2.85);
        }

        moveVx = (dx / goalDist) * targetSpd;
        moveVz = (dz / goalDist) * targetSpd;
        const moveYaw = Math.atan2(moveVx, moveVz);
        haku.rotY += angDiff(haku.rotY, moveYaw) * (1 - Math.exp(-9.5 * dt));
      } else if (distToPlayer < 6.0) {
        haku.rotY += angDiff(haku.rotY, pFace) * (1 - Math.exp(-3.5 * dt));
      }
    }

    // Subtle cyan wind-spark trail during Anime Wind-Dash!
    if (haku.dashT > 0 && haku.dashSparkT <= 0 && typeof ctx.burst === 'function') {
      haku.dashSparkT = 0.11;
      ctx.burst(
        haku.pos.x - Math.sin(haku.rotY) * 0.35,
        haku.pos.y + 0.78,
        haku.pos.z - Math.cos(haku.rotY) * 0.35,
        6,
        0x7ef4ff,
        3.4,
        1.2
      );
    }

    const rawSpd = Math.hypot(moveVx, moveVz);
    haku.speed = damp(haku.speed, rawSpd, 10, dt);
    if (rawSpd > 0.05) {
      const nx = haku.pos.x + moveVx * dt;
      const nz = haku.pos.z + moveVz * dt;
      haku.pos.x = nx;
      haku.pos.z = nz;
    }
    const depth = WATER_Y - heightAt(haku.pos.x, haku.pos.z);
    haku.swimming = depth > (haku.swimming ? 0.70 : 0.92);
    const shoreY = npcSurfaceY(haku.pos.x, haku.pos.z);
    const targetY = haku.swimming ? WATER_Y - 1.08 : shoreY;
    haku.pos.y = depth > 0.48 ? damp(haku.pos.y, targetY, 11, dt) : targetY;
  }

  /* ===== MULTI-SPEED PATROL & STATION CHOREOGRAPHY (ALL VILLAGE & OUTPOST NPCS) ===== */
  function chooseLegPace(npc) {
    const id = npc.id;
    const idx = npc.wpIdx;
    npc.wpDashDone = false;
    if (id === 'haru') {
      const m = idx % 3;
      npc.wpLegMode = m === 0 ? 'walk' : m === 1 ? 'run' : 'dash_run';
    } else if (id === 'takeshi') {
      npc.wpLegMode = (idx % 3 === 2) ? 'jog' : 'walk';
    } else if (id === 'haku') {
      npc.wpLegMode = (idx % 2 === 1) ? 'outpost_dash' : 'walk';
    } else {
      npc.wpLegMode = 'walk';
    }
  }

  function updatePatrollingVillager(npc, dt, t, distToPlayer, isTalking) {
    if (npc.dashCd > 0) npc.dashCd = Math.max(0, npc.dashCd - dt);
    if (npc.dashT > 0) npc.dashT = Math.max(0, npc.dashT - dt);
    if (npc.dashSparkT > 0) npc.dashSparkT = Math.max(0, npc.dashSparkT - dt);

    const path = npc.patrolPath;
    if (!path || path.length < 2) {
      npc.speed = damp(npc.speed, 0, 9, dt);
      return;
    }

    // Politely slow & greet Kaito when he steps close or speaks with them!
    const greetStopDist = npc.isArtisan ? 4.4 : 3.6;
    if (isTalking || distToPlayer < greetStopDist) {
      npc.speed = damp(npc.speed, 0, 9, dt);
      npc.dashT = Math.max(0, npc.dashT - dt * 3);
      return;
    }

    if (npc.wpPause > 0) {
      npc.wpPause -= dt;
      npc.speed = damp(npc.speed, 0, 8.5, dt);
      // Artisans gently orient toward their iconic station facing during pauses (anvil/shrine/lake)
      if (npc.isArtisan) {
        npc.rotY += angDiff(npc.rotY, npc.baseRotY) * (1 - Math.exp(-3.2 * dt));
      }
      if (npc.wpPause <= 0) {
        chooseLegPace(npc);
      }
      return;
    }

    const target = path[npc.wpIdx % path.length];
    const dx = target.x - npc.pos.x;
    const dz = target.z - npc.pos.z;
    const d = Math.hypot(dx, dz);

    if (d < 0.42) {
      npc.wpIdx = (npc.wpIdx + 1) % path.length;
      const jitter = 0.5 + 0.5 * Math.sin(t * 1.7 + npc.idlePh + npc.wpIdx * 2.1);
      if (npc.id === 'haru') {
        npc.wpPause = 1.9 + jitter * 1.1; // Playful hop & wave pause
      } else if (npc.id === 'hana') {
        npc.wpPause = 2.8 + jitter * 1.4; // Tend & admire sakura blooms
      } else if (npc.id === 'takeshi') {
        npc.wpPause = 3.2 + jitter * 1.4; // Crisp guard salute & scan
      } else if (npc.id === 'daiki') {
        npc.wpPause = 3.8 + jitter * 1.6; // Wood-chopping swings
      } else if (npc.id === 'mei') {
        npc.wpPause = 3.2 + jitter * 1.4; // Serve tea & greet patrons
      } else if (npc.id === 'haku') {
        npc.wpPause = 3.6 + jitter * 1.5; // Katana practice flourish
      } else if (npc.id === 'ken') {
        npc.wpPause = 7.5 + jitter * 3.0; // Patient lakeside fishing
      } else if (npc.id === 'renji') {
        npc.wpPause = 6.2 + jitter * 2.4; // Rhythmic anvil forging
      } else {
        npc.wpPause = 5.2 + jitter * 2.2; // Serene artisan role action
      }
      npc.speed = damp(npc.speed, 0, 9, dt);
      return;
    }

    // Dynamic pace rhythms per NPC role
    let desiredSpd = npc.patrolSpeed || 1.45;
    const waveMod = 0.94 + 0.08 * Math.sin(t * 0.9 + npc.idlePh);
    if (npc.id === 'haru') {
      if (npc.wpLegMode === 'walk') {
        desiredSpd = 1.70 * waveMod;
      } else if (npc.wpLegMode === 'run') {
        desiredSpd = 4.40 * waveMod;
      } else {
        // Playful anime slide-glide / skip burst on open plaza segments!
        if (!npc.wpDashDone && d > 2.6 && d < 6.8 && npc.dashCd <= 0) {
          npc.wpDashDone = true;
          npc.dashDur = 0.36;
          npc.dashT = 0.36;
          npc.dashCd = 4.2;
          npc.dashSparkT = 0;
          if (typeof ctx.burst === 'function' && distToPlayer < 36) {
            ctx.burst(npc.pos.x, npc.pos.y + 0.65, npc.pos.z, 8, 0xb8f6ff, 3.6, 1.1);
          }
        }
        if (npc.dashT > 0) {
          const env = dashEnvelopeC2(1 - npc.dashT / Math.max(0.05, npc.dashDur));
          desiredSpd = lerp(4.2, 6.8, env);
        } else {
          desiredSpd = 4.20 * waveMod;
        }
      }
    } else if (npc.id === 'hana') {
      desiredSpd = 1.45 * waveMod;
    } else if (npc.id === 'takeshi') {
      desiredSpd = (npc.wpLegMode === 'jog' ? 3.60 : 1.65) * waveMod;
    } else if (npc.id === 'daiki') {
      desiredSpd = 1.55 * waveMod;
    } else if (npc.id === 'mei') {
      desiredSpd = 1.50 * waveMod;
    } else if (npc.id === 'haku') {
      // Shadow Forest Outpost guard patrol + wind-step courtyard dash (strictly on open courtyard past dais rim!)
      const dOutpost = Math.hypot(npc.pos.x - outpostX, npc.pos.z - outpostZ);
      if (npc.wpLegMode === 'outpost_dash' && !npc.wpDashDone && d > 2.4 && dOutpost > 5.4 && npc.dashCd <= 0) {
        npc.wpDashDone = true;
        npc.dashDur = 0.42;
        npc.dashT = 0.42;
        npc.dashCd = 4.5;
        npc.dashSparkT = 0;
        if (typeof ctx.burst === 'function' && distToPlayer < 42) {
          ctx.burst(npc.pos.x, npc.pos.y + 0.90, npc.pos.z, 12, 0x7ef2ff, 5.2, 1.4);
        }
      }
      if (npc.dashT > 0) {
        const env = dashEnvelopeC2(1 - npc.dashT / Math.max(0.05, npc.dashDur));
        desiredSpd = lerp(4.8, 10.5, env);
        if (npc.dashSparkT <= 0 && typeof ctx.burst === 'function' && distToPlayer < 42) {
          npc.dashSparkT = 0.12;
          ctx.burst(npc.pos.x, npc.pos.y + 0.78, npc.pos.z, 5, 0x7ef4ff, 3.0, 1.0);
        }
      } else {
        desiredSpd = 2.05 * waveMod;
      }
    } else if (npc.isArtisan) {
      desiredSpd = 1.15 * waveMod;
    }

    // Smooth deceleration on final 1.2m approach to waypoint so stops feel natural!
    if (d < 1.25 && npc.dashT <= 0) {
      desiredSpd *= clamp(0.45 + (d / 1.25) * 0.55, 0.45, 1.0);
    }

    const vx = (dx / d) * desiredSpd;
    const vz = (dz / d) * desiredSpd;
    const nx = npc.pos.x + vx * dt;
    const nz = npc.pos.z + vz * dt;
    const nextH = heightAt(nx, nz);

    if (nextH > WATER_Y + 0.40) {
      const nextY = (npc.id === 'haku' ? npcSurfaceY(nx, nz) : groundY(nx, nz)) + (npc.isArtisan ? (npc.baseYOffset || 0) : 0);
      if (npc.isArtisan && Math.abs(nextY - npc.homePos.y) > 0.75) {
        npc.wpIdx = (npc.wpIdx + 1) % path.length;
        return;
      }
      npc.pos.x = nx;
      npc.pos.z = nz;
      npc.pos.y = nextY;
      npc.speed = damp(npc.speed, desiredSpd, 8.5, dt);
      const yaw = Math.atan2(vx, vz);
      const turnRate = desiredSpd > 3.2 ? 9.0 : 6.8;
      npc.rotY += angDiff(npc.rotY, yaw) * (1 - Math.exp(-turnRate * dt));
    } else {
      npc.wpIdx = (npc.wpIdx + 1) % path.length;
    }
  }

  /* ===== SHARED MOTION TELEMETRY PUBLISHER (100% SYNCED WITH npc_vrm.js!) ===== */
  function updateMotionTelemetry(npc, dt, t, distP, isTalking) {
    const effDt = clamp(Number.isFinite(dt) ? dt : 1 / 60, 0, 0.05);
    const forced = npc._forcedMode;

    // 1. Target speeds & blend weights (with deterministic override when forceTestState is active)
    let tgtWalkW = 0;
    let tgtRunW = 0;
    let tgtDashW = 0;
    let tgtActionW = 0;
    let tgtAtkW = 0;
    let tgtWaveW = 0;

    if (forced) {
      if (forced === 'idle') {
        npc.speed = damp(npc.speed, 0, 9, effDt);
      } else if (forced === 'walk') {
        npc.speed = damp(npc.speed, 1.85, 9, effDt);
        tgtWalkW = 1;
      } else if (forced === 'run') {
        npc.speed = damp(npc.speed, 5.6, 9, effDt);
        tgtWalkW = 0.15;
        tgtRunW = 1;
      } else if (forced === 'dash') {
        npc.speed = damp(npc.speed, 12.2, 10, effDt);
        tgtRunW = 0.25;
        tgtDashW = 1;
      } else if (forced === 'action') {
        npc.speed = damp(npc.speed, 0, 9, effDt);
        tgtActionW = 1;
      } else if (forced === 'combat') {
        npc.speed = damp(npc.speed, 0, 9, effDt);
        tgtAtkW = 1;
        npc._forcedAtkPh = (npc._forcedAtkPh + effDt * 2.2) % 1;
        npc.atkPh = npc._forcedAtkPh;
      }
      if (forced !== 'combat') {
        npc.atkPh = 0;
      }
    } else {
      const spd = Math.max(0, Number.isFinite(npc.speed) ? npc.speed : 0);
      const rawDash = (npc.dashT > 0 && npc.dashDur > 0)
        ? dashEnvelopeC2(1 - npc.dashT / Math.max(0.05, npc.dashDur))
        : 0;
      tgtDashW = clamp(rawDash, 0, 1);
      tgtRunW = clamp(smoothstep(2.45, 4.35, spd) * (1 - tgtDashW * 0.90), 0, 1);
      tgtWalkW = clamp(smoothstep(0.18, 1.05, spd) * (1 - smoothstep(2.65, 4.45, spd)) * (1 - tgtDashW), 0, 1);

      if (npc.atkT > 0 && npc.atkDur > 0) {
        tgtAtkW = 1;
        npc.atkPh = clamp(1 - npc.atkT / Math.max(0.05, npc.atkDur), 0, 1);
      } else {
        tgtAtkW = 0;
        npc.atkPh = damp(npc.atkPh, 0, 10, effDt);
      }

      const moveSum = clamp(tgtWalkW + tgtRunW + tgtDashW + tgtAtkW, 0, 1);
      if (!isTalking && moveSum < 0.85) {
        tgtActionW = clamp((1 - moveSum * 1.18), 0, 1);
      }
    }

    // Friendly proximity greeting wave/bow when Kaito approaches within 5.5m (and not dashing/fighting!)
    if (
      distP > 0 && distP < 5.5 &&
      tgtDashW < 0.25 && tgtAtkW < 0.15 &&
      forced !== 'dash' && forced !== 'run' && forced !== 'combat' && forced !== 'action'
    ) {
      const prox = 1 - smoothstep(2.6, 5.5, distP);
      tgtWaveW = clamp(prox * (1 - tgtRunW * 0.75), 0, 1);
    }

    // Role action gracefully yields a little to friendly greeting wave so waving reads clearly!
    if (forced !== 'action' && tgtWaveW > 0.05) {
      tgtActionW *= (1 - tgtWaveW * 0.55);
    }

    // 2. Exponentially damp all telemetry weights (zero snapping at 30/60/120 FPS!)
    npc.walkW = clamp(damp(npc.walkW, tgtWalkW, 10.5, effDt), 0, 1);
    npc.runW = clamp(damp(npc.runW, tgtRunW, 10.5, effDt), 0, 1);
    npc.dashW = clamp(damp(npc.dashW, tgtDashW, 13.5, effDt), 0, 1);
    npc.atkW = clamp(damp(npc.atkW, tgtAtkW, tgtAtkW > npc.atkW ? 16 : 10, effDt), 0, 1);
    npc.waveW = clamp(damp(npc.waveW, tgtWaveW, 8.5, effDt), 0, 1);
    const actDamp = tgtDashW > 0.25 ? 16.0 : 7.5;
    npc.actionW = clamp(damp(npc.actionW, tgtActionW, actDamp, effDt), 0, 1);

    // 3. Advance walkPh smoothly proportional to real speed (seamless walk -> sprint cadence!)
    const activeSpd = Math.max(0, Number.isFinite(npc.speed) ? npc.speed : 0);
    if (activeSpd > 0.08 || npc.walkW > 0.05 || npc.runW > 0.05) {
      const cadence = Math.min(15.5, 2.5 + activeSpd * 1.58);
      npc.walkPh += effDt * cadence;
      if (!Number.isFinite(npc.walkPh)) npc.walkPh = 0;
    }

    // 4. Advance monotonic actionPh in radians
    const kind = npc.actionKind || 'sage';
    const actRate = kind === 'forge' ? 4.4
      : kind === 'play_hop' ? 4.2
      : kind === 'chop' ? 3.5
      : kind === 'alchemy' ? 3.0
      : kind === 'guard_salute' ? 2.4
      : 2.1;
    if (npc.actionW > 0.02 || forced === 'action') {
      npc.actionPh += effDt * actRate;
      if (!Number.isFinite(npc.actionPh)) npc.actionPh = 0;
    }

    // 5. Lateral turn banking (`turnLean` in -0.35..+0.35 rad)
    let tgtLean = 0;
    if (effDt > 1e-4) {
      const yawRate = angDiff(npc._prevRotY, npc.rotY) / effDt;
      npc._prevRotY = npc.rotY;
      tgtLean = clamp(-yawRate * 0.085 * clamp(activeSpd / 3.6, 0, 1.45), -0.35, 0.35);
    }
    if (forced === 'run' || forced === 'dash') {
      tgtLean = clamp(Math.sin(t * 1.55 + npc.idlePh) * (forced === 'dash' ? 0.18 : 0.12), -0.35, 0.35);
    }
    npc.turnLean = clamp(damp(npc.turnLean, tgtLean, 9.5, effDt), -0.35, 0.35);

    // 6. Canonical gaitMode string
    if (forced) {
      npc.gaitMode = forced;
    } else if (npc.atkW > 0.25) {
      npc.gaitMode = 'combat';
    } else if (npc.dashW > 0.25) {
      npc.gaitMode = 'dash';
    } else if (npc.runW > 0.38) {
      npc.gaitMode = 'run';
    } else if (npc.walkW > 0.22) {
      npc.gaitMode = 'walk';
    } else if (npc.actionW > 0.28) {
      npc.gaitMode = 'action';
    } else {
      npc.gaitMode = 'idle';
    }
  }

  /* ===== SILKY PROCEDURAL BONE BLENDER, ROLE ACTIONS & FACIAL ANIMATOR ===== */
  function animateNPCRig(npc, dt, t, playerPos, isTalking) {
    const rig = npc.rig;
    const id = npc.id;
    const effDt = clamp(Number.isFinite(dt) ? dt : 1 / 60, 0, 0.05);

    const dxP = playerPos ? playerPos.x - npc.pos.x : 0;
    const dzP = playerPos ? playerPos.z - npc.pos.z : 1;
    const distP = Math.hypot(dxP, dzP);

    // Turn body gently toward Kaito when actively talking or warmly greeting at close range
    if ((isTalking || (npc.waveW > 0.45 && npc.speed < 0.25)) && distP > 0.25 && !npc._forcedMode) {
      const faceKaito = Math.atan2(dxP, dzP);
      npc.rotY += angDiff(npc.rotY, faceKaito) * (1 - Math.exp(-(isTalking ? 7.5 : 3.2) * effDt));
    }

    rig.root.position.copy(npc.pos);
    rig.root.rotation.y = npc.rotY;

    // Smooth Head/Eye LookAt toward Kaito (clamped strictly to [-0.65, +0.65] yaw & [-0.25, +0.25] pitch!)
    let tgtHeadYaw = 0;
    let tgtHeadPitch = 0;
    if ((isTalking || distP < 7.8) && distP > 0.2 && npc.atkW < 0.2 && npc.dashW < 0.4) {
      const toPlayerYaw = Math.atan2(dxP, dzP);
      const relYaw = angDiff(npc.rotY, toPlayerYaw);
      if (Math.abs(relYaw) < 1.45) {
        tgtHeadYaw = clamp(relYaw * 0.72, -0.65, 0.65);
        const kaitoEyeY = (playerPos ? playerPos.y : npc.pos.y) + 1.55;
        const myEyeY = npc.pos.y + npc.eyeHeight;
        tgtHeadPitch = clamp(-Math.atan2(kaitoEyeY - myEyeY, Math.max(1.2, distP)) * 0.55, -0.25, 0.25);
      }
    } else if (npc.actionKind === 'guard_salute' && npc.actionW > 0.3) {
      tgtHeadYaw = Math.sin(npc.actionPh * 0.55) * 0.48;
      tgtHeadPitch = -0.04;
    } else if (npc.dashW > 0.2) {
      // Lift head slightly during crouched aero wind-glide to track travel path!
      tgtHeadYaw = clamp(-npc.turnLean * 0.6, -0.45, 0.45);
      tgtHeadPitch = -0.18 * npc.dashW;
    } else if (npc.speed < 0.35) {
      const gl = Math.sin(t * 0.31 + npc.idlePh) + 0.55 * Math.sin(t * 0.73 + npc.idlePh * 2.3);
      const hold = clamp((Math.abs(gl) - 0.55) / 0.6, 0, 1);
      tgtHeadYaw = Math.sign(gl) * hold * 0.38;
      tgtHeadPitch = Math.sin(t * 0.47 + npc.idlePh * 1.7) * 0.05 - hold * 0.02;
    }

    if (isTalking) {
      tgtHeadPitch += Math.sin(t * 5.2) * 0.04;
      tgtHeadYaw += Math.cos(t * 3.0) * 0.035;
      const nodPh = (t * 0.43 + npc.idlePh) % 1;
      tgtHeadPitch += nodPh < 0.18 ? Math.sin((nodPh / 0.18) * Math.PI) * 0.10 : 0;
    }

    tgtHeadYaw = clamp(tgtHeadYaw, -0.65, 0.65);
    tgtHeadPitch = clamp(tgtHeadPitch, -0.25, 0.25);
    npc.headYaw = clamp(damp(npc.headYaw, tgtHeadYaw, 8.5, effDt), -0.65, 0.65);
    npc.headPitch = clamp(damp(npc.headPitch, tgtHeadPitch, 8.5, effDt), -0.25, 0.25);

    const wWalk = npc.walkW;
    const wRun = npc.runW;
    const wDash = npc.dashW;
    const wAct = npc.actionW;
    const wWave = npc.waveW;
    const wAtk = npc.atkW;
    const lean = npc.turnLean;
    const br = Math.sin(t * 2.15 + npc.idlePh);
    const wSin = Math.sin(npc.walkPh);
    const wCos = Math.cos(npc.walkPh);
    const wBob = wSin * wSin;
    // The heel folds behind the thigh on the forward swing and opens
    // for contact. Keep the support knee soft while it carries weight.
    const rSwing = ease(-0.22, 1, wCos - 0.26 * wSin);
    const lSwing = ease(-0.22, 1, -wCos + 0.26 * wSin);
    const aPh = npc.actionPh;

    // Normalize locomotion weights cleanly so idle/walk/run/dash blend with zero double-counting
    const locoSum = wWalk + wRun + wDash;
    const wIdle = clamp(1 - locoSum, 0, 1);

    // --- LAYER 1: IDLE BASELINE ---
    let hipY = br * 0.009 * wIdle;
    let hipRx = 0;
    let hipRy = 0;
    let hipRz = Math.sin(t * 0.95 + npc.idlePh) * 0.016 * wIdle;
    let spRx = 0;
    let spRy = 0;
    let spRz = 0;
    let chRx = br * 0.022 * wIdle;
    let chRy = 0;
    let chRz = 0;

    let rShRx = -0.08 * wIdle;
    let rShRy = 0;
    let rShRz = -0.14;
    let rElRx = -0.24 * wIdle;

    let lShRx = -0.08 * wIdle;
    let lShRy = 0;
    let lShRz = 0.14;
    let lElRx = -0.24 * wIdle;

    let rLegRx = 0;
    let rLegRz = -0.04;
    let rKneeRx = 0.03 * wIdle;
    let lLegRx = 0;
    let lLegRz = 0.04;
    let lKneeRx = 0.03 * wIdle;
    let headRoll = 0;

    // --- LAYER 2: WALK (gentle hip sway ±0.035, upright posture, soft ~18° bent elbows, ±0.48 rad stride) ---
    if (wWalk > 0.001) {
      hipY += (-wBob * 0.026) * wWalk;
      hipRy += (-wSin * 0.07) * wWalk;
      hipRz += (wSin * 0.035 + lean * 0.28) * wWalk;
      spRx += 0.035 * wWalk;
      spRz += lean * 0.25 * wWalk;
      chRx += (0.04 + br * 0.014) * wWalk;
      chRy += (wSin * 0.085) * wWalk;

      rShRx += (wSin * 0.42) * wWalk;
      rElRx += (-0.31 - Math.max(0, -wSin) * 0.18) * wWalk;
      lShRx += (-wSin * 0.42) * wWalk;
      lElRx += (-0.31 - Math.max(0, wSin) * 0.18) * wWalk;

      rLegRx += (-wSin * 0.48) * wWalk;
      lLegRx += (wSin * 0.48) * wWalk;
      rKneeRx += (rSwing * 0.62 + 0.08) * wWalk;
      lKneeRx += (lSwing * 0.62 + 0.08) * wWalk;
    }

    // --- LAYER 3: RUN / SPRINT (bold forward lean +0.26, deep ±0.86 stride, 1.15 knee kickback, ~85° pumping elbows) ---
    if (wRun > 0.001) {
      hipY += (-0.036 - wBob * 0.054) * wRun;
      hipRy += (-wSin * 0.15) * wRun;
      hipRz += (wSin * 0.045 + lean * 0.48) * wRun;
      spRx += 0.13 * wRun;
      spRy += (-wSin * 0.08) * wRun;
      spRz += lean * 0.55 * wRun;
      chRx += 0.14 * wRun;
      chRy += (wSin * 0.20) * wRun;
      chRz += lean * 0.35 * wRun;

      rShRx += (wSin * 0.94) * wRun;
      rShRz = lerp(rShRz, -0.18, wRun);
      rElRx += (-1.45 - Math.max(0, -wSin) * 0.14) * wRun;
      lShRx += (-wSin * 0.94) * wRun;
      lShRz = lerp(lShRz, 0.18, wRun);
      lElRx += (-1.45 - Math.max(0, wSin) * 0.14) * wRun;

      rLegRx += (-wSin * 0.86 - 0.08) * wRun;
      lLegRx += (wSin * 0.86 - 0.08) * wRun;
      rKneeRx += (rSwing * 1.15 + 0.14) * wRun;
      lKneeRx += (lSwing * 1.15 + 0.14) * wRun;
    }

    // --- LAYER 4: DASH / WIND-GLIDE (grounded aero crouch scaled to rig height, +0.44 rad lean, lunge legs, swept arms) ---
    if (wDash > 0.001) {
      const dw = clamp(wDash * 1.15, 0, 1);
      const flutter = Math.sin(t * 16 + npc.idlePh) * 0.03;
      const dashDrop = -0.064 * clamp((rig.hipBaseY || 0.92) / 0.98, 0.52, 1.05);
      hipY = lerp(hipY, dashDrop + flutter * 0.14, dw);
      hipRy = lerp(hipRy, -0.18, dw);
      hipRz = lerp(hipRz, lean * 0.65, dw);
      spRx = lerp(spRx, 0.22, dw);
      spRz = lerp(spRz, lean * 0.60, dw);
      chRx = lerp(chRx, 0.22 + flutter, dw);
      chRy = lerp(chRy, 0.24, dw);
      chRz = lerp(chRz, lean * 0.40, dw);

      // Sleek blade-trailing / aerodynamic back-swept arms (Nodachi sweeps cleanly BACK & low behind hip!)
      if (id === 'haku') {
        rShRx = lerp(rShRx, 0.54 + flutter, dw);
        rShRy = lerp(rShRy, -2.35, dw);
        rShRz = lerp(rShRz, -0.32, dw);
        rElRx = lerp(rElRx, -0.35, dw);
        lShRx = lerp(lShRx, 0.68 - flutter, dw);
        lShRy = lerp(lShRy, 0.16, dw);
        lShRz = lerp(lShRz, 0.36, dw);
        lElRx = lerp(lElRx, -0.44, dw);
      } else {
        rShRx = lerp(rShRx, 0.58 + flutter, dw);
        rShRy = lerp(rShRy, -0.12, dw);
        rShRz = lerp(rShRz, -0.34, dw);
        rElRx = lerp(rElRx, -0.38, dw);
        lShRx = lerp(lShRx, 0.58 - flutter, dw);
        lShRy = lerp(lShRy, 0.12, dw);
        lShRz = lerp(lShRz, 0.34, dw);
        lElRx = lerp(lElRx, -0.38, dw);
      }

      // Grounded lead lunge (boots strictly y >= 0) + swept lifted trailing leg!
      rLegRx = lerp(rLegRx, -0.64, dw);
      rKneeRx = lerp(rKneeRx, 0.78, dw);
      lLegRx = lerp(lLegRx, 0.62, dw);
      lKneeRx = lerp(lKneeRx, 0.52, dw);
    }

    // --- LAYER 5: PROP CARRY OVERLAY DURING WALKING (keeps basket/tray/spear/pinwheel natural while moving!) ---
    const carryW = clamp(wWalk * 0.9 + wRun * 0.35, 0, 1) * (1 - wDash);
    if (carryW > 0.01) {
      if (id === 'hana') {
        rShRx = lerp(rShRx, -0.38 + wSin * 0.10, carryW);
        rShRy = lerp(rShRy, 0.16, carryW);
        rShRz = lerp(rShRz, -0.14, carryW);
        rElRx = lerp(rElRx, -0.88, carryW);
      } else if (id === 'haru') {
        rShRx = lerp(rShRx, -0.68 + wSin * 0.22, carryW);
        rShRz = lerp(rShRz, -0.20, carryW);
        rElRx = lerp(rElRx, -0.62, carryW);
      } else if (id === 'mei') {
        rShRx = lerp(rShRx, -0.54 + wSin * 0.05, carryW);
        rShRy = lerp(rShRy, 0.22, carryW);
        rShRz = lerp(rShRz, -0.12, carryW);
        rElRx = lerp(rElRx, -0.90, carryW);
        lShRx = lerp(lShRx, -0.52 - wSin * 0.05, carryW);
        lShRy = lerp(lShRy, -0.22, carryW);
        lShRz = lerp(lShRz, 0.12, carryW);
        lElRx = lerp(lElRx, -0.88, carryW);
      } else if (id === 'takeshi') {
        rShRx = lerp(rShRx, -0.44 + wSin * 0.08, carryW);
        rShRz = lerp(rShRz, -0.15, carryW);
        rElRx = lerp(rElRx, -0.48, carryW);
      } else if (id === 'daiki') {
        rShRx = lerp(rShRx, -0.34 + wSin * 0.10, carryW);
        rShRz = lerp(rShRz, -0.20, carryW);
        rElRx = lerp(rElRx, -0.56, carryW);
      } else if (id === 'elder') {
        rShRx = lerp(rShRx, -0.48 + wSin * 0.14, carryW);
        rShRy = lerp(rShRy, 0.08, carryW);
        rElRx = lerp(rElRx, -0.44, carryW);
      }
    }

    // --- LAYER 6: RICH CONTEXTUAL ROLE ACTIONS (`actionW` + `actionKind`) ---
    const kind = npc.actionKind || 'sage';
    if (wAct > 0.001) {
      const aSin = Math.sin(aPh);
      const aCos = Math.cos(aPh);

      if (kind === 'pray') {
        // Ayaka: serene shrine prayer clasp, graceful Gohei sleeve sway & periodic ritual bow
        const bow = Math.max(0, Math.sin(aPh * 0.45)) * 0.11;
        spRx = lerp(spRx, 0.04 + bow, wAct);
        chRx = lerp(chRx, 0.03 + bow * 0.7, wAct);
        chRy = lerp(chRy, aSin * 0.06, wAct);
        rShRx = lerp(rShRx, -0.54 + aSin * 0.09, wAct);
        rShRy = lerp(rShRy, 0.22, wAct);
        rShRz = lerp(rShRz, -0.20, wAct);
        rElRx = lerp(rElRx, -0.92 + aSin * 0.08, wAct);
        lShRx = lerp(lShRx, -0.50 - aSin * 0.06, wAct);
        lShRy = lerp(lShRy, -0.24, wAct);
        lShRz = lerp(lShRz, 0.18, wAct);
        lElRx = lerp(lElRx, -0.88, wAct);
        headRoll = lerp(headRoll, aSin * 0.045, wAct);

      } else if (kind === 'forge') {
        // Renji: rhythmic blacksmith hammer swings onto anvil + warm forge sparks + steel inspection!
        const cyc = (aPh / TAU) % 1;
        const inspectPhase = Math.floor(aPh / TAU) % 4 === 3;
        if (inspectPhase) {
          // Inspects glowing forged steel thoughtfully
          chRx = lerp(chRx, 0.08, wAct);
          chRy = lerp(chRy, 0.12 + aSin * 0.08, wAct);
          lShRx = lerp(lShRx, -0.82 + aSin * 0.08, wAct);
          lShRy = lerp(lShRy, -0.28, wAct);
          lShRz = lerp(lShRz, 0.16, wAct);
          lElRx = lerp(lElRx, -0.95, wAct);
          rShRx = lerp(rShRx, -0.34, wAct);
          rShRy = lerp(rShRy, 0.10, wAct);
          rShRz = lerp(rShRz, -0.18, wAct);
          rElRx = lerp(rElRx, -0.58, wAct);
        } else {
          let strike = 0;
          if (cyc < 0.58) {
            const u = cyc / 0.58;
            strike = -u * u * (3 - 2 * u); // smooth high raise
          } else if (cyc < 0.74) {
            const u = (cyc - 0.58) / 0.16;
            strike = -1 + 1.85 * u * u; // crisp downward anvil strike!
          } else {
            const u = (cyc - 0.74) / 0.26;
            strike = 0.85 * (1 - u * 0.75); // natural rebound
          }
          lShRx = lerp(lShRx, -0.62, wAct);
          lShRy = lerp(lShRy, -0.26, wAct);
          lShRz = lerp(lShRz, 0.18, wAct);
          lElRx = lerp(lElRx, -0.68, wAct);
          rShRx = lerp(rShRx, -0.88 + strike * 0.62, wAct);
          rShRy = lerp(rShRy, 0.16, wAct);
          rShRz = lerp(rShRz, -0.22, wAct);
          rElRx = lerp(rElRx, -0.82 + strike * 0.34, wAct);
          spRx = lerp(spRx, 0.06 + strike * 0.08, wAct);
          chRx = lerp(chRx, 0.05 + strike * 0.10, wAct);
          rKneeRx = lerp(rKneeRx, 0.12 + Math.max(0, strike) * 0.08, wAct);
          lKneeRx = lerp(lKneeRx, 0.10 + Math.max(0, strike) * 0.08, wAct);

          const curInt = Math.floor(aPh / TAU);
          if (cyc >= 0.72 && npc.lastSparkCycle !== curInt && wAct > 0.55) {
            npc.lastSparkCycle = curInt;
            if (typeof ctx.burst === 'function' && rig.hammerTip && distP < 48) {
              rig.root.updateMatrixWorld(true);
              rig.hammerTip.getWorldPosition(_strikeW);
              ctx.burst(_strikeW.x, _strikeW.y, _strikeW.z, 14, 0xffb84a, 4.8, 2.4);
            }
          }
        }

      } else if (kind === 'alchemy') {
        // Sora: swirling glowing alchemy flask + examining arcane notes with playful head tilt!
        rShRx = lerp(rShRx, -0.64 + aSin * 0.10, wAct);
        rShRy = lerp(rShRy, 0.20 + aCos * 0.12, wAct);
        rShRz = lerp(rShRz, -0.20, wAct);
        rElRx = lerp(rElRx, -0.94 + aCos * 0.08, wAct);
        lShRx = lerp(lShRx, -0.48 + aCos * 0.07, wAct);
        lShRy = lerp(lShRy, -0.22, wAct);
        lShRz = lerp(lShRz, 0.18, wAct);
        lElRx = lerp(lElRx, -0.80, wAct);
        chRx = lerp(chRx, 0.06 + aSin * 0.03, wAct);
        chRy = lerp(chRy, aCos * 0.07, wAct);
        headRoll = lerp(headRoll, aSin * 0.08, wAct);

      } else if (kind === 'sage') {
        // Genkei (Elder) / Guildmaster: stately staff poise, scroll-reading / beard-stroke & wise nod
        const stroke = 0.5 + 0.5 * Math.sin(aPh * 0.75);
        rShRx = lerp(rShRx, -0.52, wAct);
        rShRy = lerp(rShRy, 0.08, wAct);
        rShRz = lerp(rShRz, -0.12, wAct);
        rElRx = lerp(rElRx, -0.44, wAct);
        lShRx = lerp(lShRx, lerp(0.14, -0.76 + aSin * 0.08, stroke), wAct);
        lShRy = lerp(lShRy, lerp(0.28, -0.24, stroke), wAct);
        lShRz = lerp(lShRz, 0.14, wAct);
        lElRx = lerp(lElRx, lerp(-0.75, -1.24, stroke), wAct);
        chRx = lerp(chRx, 0.03 + Math.sin(aPh * 1.1) * 0.03, wAct);
        chRy = lerp(chRy, aCos * 0.05, wAct);

      } else if (kind === 'tea') {
        // Mei / Lyra: serving tea tray / gentle wipe & warm welcoming sway
        rShRx = lerp(rShRx, -0.56 + aSin * 0.06, wAct);
        rShRy = lerp(rShRy, 0.24 + aCos * 0.05, wAct);
        rShRz = lerp(rShRz, -0.12, wAct);
        rElRx = lerp(rElRx, -0.92 + aSin * 0.05, wAct);
        lShRx = lerp(lShRx, -0.52 - aSin * 0.06, wAct);
        lShRy = lerp(lShRy, -0.24 + aCos * 0.05, wAct);
        lShRz = lerp(lShRz, 0.12, wAct);
        lElRx = lerp(lElRx, -0.88 - aSin * 0.05, wAct);
        chRy = lerp(chRy, aSin * 0.09, wAct);
        hipRz = lerp(hipRz, aSin * 0.028, wAct);
        headRoll = lerp(headRoll, aSin * 0.055, wAct);

      } else if (kind === 'flower') {
        // Hana: graceful blossom-tending reach, gentle sway & soft curtsy
        const tend = 0.5 + 0.5 * aSin;
        rShRx = lerp(rShRx, -0.40, wAct);
        rShRy = lerp(rShRy, 0.16, wAct);
        rShRz = lerp(rShRz, -0.14, wAct);
        rElRx = lerp(rElRx, -0.88, wAct);
        lShRx = lerp(lShRx, -0.52 - tend * 0.34, wAct);
        lShRy = lerp(lShRy, -0.12 + aCos * 0.16, wAct);
        lShRz = lerp(lShRz, 0.22 + tend * 0.10, wAct);
        lElRx = lerp(lElRx, -0.62 - tend * 0.24, wAct);
        spRx = lerp(spRx, 0.04 + tend * 0.05, wAct);
        chRy = lerp(chRy, aCos * 0.08, wAct);
        hipRz = lerp(hipRz, aSin * 0.032, wAct);
        headRoll = lerp(headRoll, aSin * 0.07, wAct);

      } else if (kind === 'play_hop') {
        // Haru: joyful bouncy jump-hop + waving pinwheel & happy arms!
        const hopRaw = Math.max(0, Math.sin(aPh * 1.45));
        const hop = hopRaw * hopRaw;
        const load = ease(0.32, 1, Math.cos(aPh * 2.9 + 0.52));
        hipY = lerp(hipY, -0.085 * load + hop * 0.15, wAct);
        spRx += load * 0.15 * wAct;
        rKneeRx = lerp(rKneeRx, 0.12 + load * 0.55 + hop * 0.45, wAct);
        lKneeRx = lerp(lKneeRx, 0.12 + load * 0.55 + hop * 0.28, wAct);
        rLegRx = lerp(rLegRx, -0.12 * (1 - hop) - hop * 0.20, wAct);
        lLegRx = lerp(lLegRx, -0.12 * (1 - hop) + hop * 0.14, wAct);
        rShRx = lerp(rShRx, -0.95 - hop * 0.48, wAct);
        rShRz = lerp(rShRz, -0.26 - hop * 0.16, wAct);
        rElRx = lerp(rElRx, -0.52, wAct);
        lShRx = lerp(lShRx, -0.68 - hop * 0.62, wAct);
        lShRz = lerp(lShRz, 0.32 + Math.sin(aPh * 2.9) * 0.24, wAct);
        lElRx = lerp(lElRx, -0.58, wAct);
        chRy = lerp(chRy, Math.sin(aPh * 0.9) * 0.12, wAct);

      } else if (kind === 'guard_salute') {
        // Takeshi: noble upright guard stance, crisp periodic salute & vigilant scan
        const sal = smoothstep(0.15, 0.85, 0.5 + 0.5 * Math.sin(aPh * 0.65));
        spRx = lerp(spRx, -0.02, wAct);
        chRx = lerp(chRx, -0.04, wAct);
        rShRx = lerp(rShRx, -0.46, wAct);
        rShRz = lerp(rShRz, -0.15, wAct);
        rElRx = lerp(rElRx, -0.48, wAct);
        lShRx = lerp(lShRx, lerp(-0.14, -1.18, sal), wAct);
        lShRy = lerp(lShRy, lerp(0.0, -0.52, sal), wAct);
        lShRz = lerp(lShRz, lerp(0.18, 0.14, sal), wAct);
        lElRx = lerp(lElRx, lerp(-0.42, -1.55, sal), wAct);

      } else if (kind === 'chop') {
        // Daiki: purposeful two-handed woodcutter axe-chopping cycle!
        const cyc = (aPh / TAU) % 1;
        let swing = 0;
        if (cyc < 0.52) {
          const u = cyc / 0.52;
          swing = -u * u * (3 - 2 * u); // high overhead wind-up
        } else if (cyc < 0.70) {
          const u = (cyc - 0.52) / 0.18;
          swing = -1 + 2.0 * u * u; // powerful downward chop!
        } else {
          const u = (cyc - 0.70) / 0.30;
          swing = 1.0 * (1 - u * 0.85); // follow-through recovery
        }
        spRx = lerp(spRx, 0.08 + swing * 0.16, wAct);
        chRx = lerp(chRx, 0.06 + swing * 0.16, wAct);
        chRy = lerp(chRy, -0.22 + swing * 0.32, wAct);
        rShRx = lerp(rShRx, -1.12 + swing * 0.92, wAct);
        rShRy = lerp(rShRy, 0.16, wAct);
        rShRz = lerp(rShRz, -0.20, wAct);
        rElRx = lerp(rElRx, -0.78 + swing * 0.34, wAct);
        lShRx = lerp(lShRx, -0.96 + swing * 0.82, wAct);
        lShRy = lerp(lShRy, -0.28, wAct);
        lShRz = lerp(lShRz, 0.16, wAct);
        lElRx = lerp(lElRx, -0.82 + swing * 0.32, wAct);
        rKneeRx = lerp(rKneeRx, 0.16 + Math.max(0, swing) * 0.14, wAct);
        lKneeRx = lerp(lKneeRx, 0.14 + Math.max(0, swing) * 0.12, wAct);

      } else if (kind === 'fish') {
        // Ken: lakeside cast, calm line bob & periodic excited reel-in tug!
        const tugRaw = Math.max(0, Math.sin(aPh * 0.72));
        const tug = tugRaw * tugRaw * tugRaw * tugRaw * 0.28;
        const bob = Math.sin(aPh * 1.4) * 0.05;
        rShRx = lerp(rShRx, -0.62 - tug + bob, wAct);
        rShRy = lerp(rShRy, 0.10, wAct);
        rShRz = lerp(rShRz, -0.12, wAct);
        rElRx = lerp(rElRx, -0.58 - tug * 0.65, wAct);
        lShRx = lerp(lShRx, -0.54 - tug * 0.85 - bob, wAct);
        lShRy = lerp(lShRy, -0.22, wAct);
        lShRz = lerp(lShRz, 0.14, wAct);
        lElRx = lerp(lElRx, -0.64 - tug * 0.45, wAct);
        spRx = lerp(spRx, 0.04 - tug * 0.22, wAct);
        chRx = lerp(chRx, 0.03 - tug * 0.18, wAct);
        if (rig.fishBobber) {
          rig.fishBobber.position.y = -1.14 + Math.sin(t * 3.8) * 0.035 - tug * 0.24;
        }

      } else if (kind === 'katana_ready') {
        // Haku: cool anime swordsman ready stance with periodic slow blade flourish
        const fl = smoothstep(0.60, 0.92, 0.5 + 0.5 * Math.sin(aPh * 0.55));
        rShRx = lerp(rShRx, -0.30 - fl * 0.38, wAct);
        rShRy = lerp(rShRy, -0.10 + fl * 0.32, wAct);
        rShRz = lerp(rShRz, -0.18 - fl * 0.10, wAct);
        rElRx = lerp(rElRx, -0.56 + fl * 0.16, wAct);
        lShRx = lerp(lShRx, -0.32 - fl * 0.14, wAct);
        lShRy = lerp(lShRy, -0.24 - fl * 0.16, wAct);
        lShRz = lerp(lShRz, 0.16, wAct);
        lElRx = lerp(lElRx, -0.72 - fl * 0.25, wAct);
        chRy = lerp(chRy, -0.06 + fl * 0.18, wAct);
      }
    }

    // --- LAYER 7: WARM FRIENDLY PROXIMITY GREETING WAVE / BOW (`waveW`) ---
    if (wWave > 0.01 && wAtk < 0.2 && wDash < 0.25) {
      const waveOsc = Math.sin(t * 6.4 + npc.idlePh);
      if (id === 'ayaka' || id === 'elder') {
        // Graceful welcoming shrine / elder bow
        const bowW = wWave * (0.65 + 0.35 * Math.sin(t * 1.8 + npc.idlePh));
        spRx += 0.14 * bowW;
        chRx += 0.10 * bowW;
        lShRx = lerp(lShRx, -0.58, wWave * 0.65);
        lElRx = lerp(lElRx, -0.82, wWave * 0.65);
      } else if (id === 'mei') {
        // Warm cheerful tray-curtsy & friendly nod
        spRx += 0.09 * wWave;
        chRy += Math.sin(t * 2.6 + npc.idlePh) * 0.08 * wWave;
        headRoll += Math.sin(t * 2.6 + npc.idlePh) * 0.06 * wWave;
      } else {
        // Warm friendly raised left-hand wave (leaves right-hand signature prop cleanly held!)
        lShRx = lerp(lShRx, -1.58, wWave * 0.85);
        lShRy = lerp(lShRy, -0.12, wWave * 0.85);
        lShRz = lerp(lShRz, 0.42 + waveOsc * 0.24, wWave * 0.85);
        lElRx = lerp(lElRx, -0.66 + waveOsc * 0.12, wWave * 0.85);
        headRoll += waveOsc * 0.045 * wWave;
      }
    }

    // --- LAYER 8: EXPRESSIVE TALKING GESTURES DURING DIALOGUE ---
    if (isTalking) {
      const gWave = Math.sin(t * 4.4);
      const gWave2 = Math.cos(t * 3.2);
      chRx += gWave * 0.032;
      chRy += gWave2 * 0.048;
      if (id !== 'mei' && id !== 'ken') {
        lShRx = lerp(lShRx, -0.58 + gWave * 0.18, 0.72);
        lShRy = lerp(lShRy, -0.16 + gWave2 * 0.14, 0.72);
        lShRz = lerp(lShRz, 0.24, 0.72);
        lElRx = lerp(lElRx, -0.82 + gWave * 0.16, 0.72);
      }
    }

    // --- LAYER 9: HAKU 3-HIT ANIME NODACHI COMBAT SLASH (`atkW`, `atkPh`) ---
    if (wAtk > 0.01) {
      const w = swingCurve(npc.atkPh);
      let aChRy = 0, aChRx = 0, aRShRx = -1.1, aRShRy = 0, aRShRz = -0.32, aRElRx = -0.38;
      if (npc.combo === 0) {
        aChRy = 0.45 - w * 0.92;
        aChRx = 0.12 + w * 0.14;
        aRShRx = -1.15 - w * 0.35;
        aRShRy = 0.65 - w * 1.25;
        aRShRz = -0.35;
        aRElRx = -0.38;
      } else if (npc.combo === 1) {
        aChRy = -0.48 + w * 0.96;
        aChRx = 0.10 - w * 0.10;
        aRShRx = -0.92 - w * 0.55;
        aRShRy = -0.68 + w * 1.25;
        aRShRz = -0.28;
        aRElRx = -0.45;
      } else {
        aChRy = 0.35 - w * 0.80;
        aChRx = -0.18 + w * 0.42;
        aRShRx = -2.15 + w * 1.45;
        aRShRy = 0.15 - w * 0.30;
        aRShRz = -0.22;
        aRElRx = -0.32;
      }
      chRy = lerp(chRy, aChRy, wAtk);
      chRx = lerp(chRx, aChRx, wAtk);
      rShRx = lerp(rShRx, aRShRx, wAtk);
      rShRy = lerp(rShRy, aRShRy, wAtk);
      rShRz = lerp(rShRz, aRShRz, wAtk);
      rElRx = lerp(rElRx, aRElRx, wAtk);
      lShRx = lerp(lShRx, 0.32, wAtk);
      lShRz = lerp(lShRz, 0.35, wAtk);
      lElRx = lerp(lElRx, -0.58, wAtk);
    }

    let headPitch = npc.headPitch, headYaw = npc.headYaw;
    const motion = npc.companionPose;
    if (motion?.weight > 0.001) {
      const w = motion.weight;
      hipY = lerp(hipY, motion.hipY, w);
      hipRx = lerp(hipRx, motion.hipFwd, w);
      hipRy = lerp(hipRy, motion.hipYaw, w);
      spRx = lerp(spRx, motion.spFwd, w);
      chRx = lerp(chRx, motion.chFwd, w);
      chRy = lerp(chRy, motion.chYaw, w);
      headPitch = lerp(headPitch, motion.hdPitch, w);
      headYaw = lerp(headYaw, motion.hdYaw, w);
      rShRx = lerp(rShRx, -motion.rArmFwd, w);
      lShRx = lerp(lShRx, -motion.lArmFwd, w);
      rShRz = lerp(rShRz, -(1.57 - motion.rArmDrop), w);
      lShRz = lerp(lShRz, (1.57 - motion.lArmDrop), w);
      rElRx = lerp(rElRx, -motion.rElbow, w);
      lElRx = lerp(lElRx, -motion.lElbow, w);
      rLegRx = lerp(rLegRx, -motion.rLegFwd, w);
      lLegRx = lerp(lLegRx, -motion.lLegFwd, w);
      rKneeRx = lerp(rKneeRx, motion.rKnee, w);
      lKneeRx = lerp(lKneeRx, motion.lKnee, w);
    }

    // --- SILKY EXPONENTIAL JOINT DAMPING (ZERO SNAPPING ACROSS 30/60/120 FPS!) ---
    const p = npc.pose;
    const jRate = (wAtk > 0.25 || wDash > 0.25) ? 15.0 : 11.5;
    const safeVal = (v) => (Number.isFinite(v) ? v : 0);

    if (!npc._poseInit) {
      npc._poseInit = true;
      p.hipY = safeVal(hipY); p.hipRx = safeVal(hipRx); p.hipRy = safeVal(hipRy); p.hipRz = safeVal(hipRz);
      p.spRx = safeVal(spRx); p.spRy = safeVal(spRy); p.spRz = safeVal(spRz);
      p.chRx = safeVal(chRx); p.chRy = safeVal(chRy); p.chRz = safeVal(chRz);
      p.rShRx = safeVal(rShRx); p.rShRy = safeVal(rShRy); p.rShRz = safeVal(rShRz); p.rElRx = safeVal(rElRx);
      p.lShRx = safeVal(lShRx); p.lShRy = safeVal(lShRy); p.lShRz = safeVal(lShRz); p.lElRx = safeVal(lElRx);
      p.rLegRx = safeVal(rLegRx); p.rLegRz = safeVal(rLegRz); p.rKneeRx = safeVal(rKneeRx);
      p.lLegRx = safeVal(lLegRx); p.lLegRz = safeVal(lLegRz); p.lKneeRx = safeVal(lKneeRx);
      p.headPitch = safeVal(headPitch); p.headYaw = safeVal(headYaw); p.headRoll = safeVal(headRoll);
    } else {
      p.hipY = damp(p.hipY, safeVal(hipY), jRate, effDt);
      p.hipRx = damp(p.hipRx, safeVal(hipRx), jRate, effDt);
      p.hipRy = damp(p.hipRy, safeVal(hipRy), jRate, effDt);
      p.hipRz = damp(p.hipRz, safeVal(hipRz), jRate, effDt);

      p.spRx = damp(p.spRx, safeVal(spRx), jRate, effDt);
      p.spRy = damp(p.spRy, safeVal(spRy), jRate, effDt);
      p.spRz = damp(p.spRz, safeVal(spRz), jRate, effDt);

      p.chRx = damp(p.chRx, safeVal(chRx), jRate, effDt);
      p.chRy = damp(p.chRy, safeVal(chRy), jRate, effDt);
      p.chRz = damp(p.chRz, safeVal(chRz), jRate, effDt);

      p.rShRx = damp(p.rShRx, safeVal(rShRx), jRate, effDt);
      p.rShRy = damp(p.rShRy, safeVal(rShRy), jRate, effDt);
      p.rShRz = damp(p.rShRz, safeVal(rShRz), jRate, effDt);
      p.rElRx = damp(p.rElRx, safeVal(rElRx), jRate, effDt);

      p.lShRx = damp(p.lShRx, safeVal(lShRx), jRate, effDt);
      p.lShRy = damp(p.lShRy, safeVal(lShRy), jRate, effDt);
      p.lShRz = damp(p.lShRz, safeVal(lShRz), jRate, effDt);
      p.lElRx = damp(p.lElRx, safeVal(lElRx), jRate, effDt);

      p.rLegRx = damp(p.rLegRx, safeVal(rLegRx), jRate, effDt);
      p.rLegRz = damp(p.rLegRz, safeVal(rLegRz), jRate, effDt);
      p.rKneeRx = damp(p.rKneeRx, safeVal(rKneeRx), jRate, effDt);

      p.lLegRx = damp(p.lLegRx, safeVal(lLegRx), jRate, effDt);
      p.lLegRz = damp(p.lLegRz, safeVal(lLegRz), jRate, effDt);
      p.lKneeRx = damp(p.lKneeRx, safeVal(lKneeRx), jRate, effDt);

      p.headPitch = damp(p.headPitch, safeVal(headPitch), 10.5, effDt);
      p.headYaw = damp(p.headYaw, safeVal(headYaw), 10.5, effDt);
      p.headRoll = damp(p.headRoll, safeVal(headRoll), 8.5, effDt);
    }

    // Apply Smoothed Joint Rotations to Procedural Rig
    rig.hips.position.y = rig.hipBaseY + p.hipY;
    rig.hips.rotation.set(p.hipRx, p.hipRy, p.hipRz);
    rig.spine.rotation.set(p.spRx, p.spRy, p.spRz);
    rig.chest.rotation.set(p.chRx, p.chRy, p.chRz);
    rig.head.rotation.set(p.headPitch, p.headYaw, p.headRoll);

    rig.arm[0].sh.rotation.set(p.rShRx, p.rShRy, p.rShRz);
    rig.arm[0].el.rotation.set(p.rElRx, 0, 0);
    rig.arm[1].sh.rotation.set(p.lShRx, p.lShRy, p.lShRz);
    rig.arm[1].el.rotation.set(p.lElRx, 0, 0);

    rig.leg[0].hip.rotation.set(p.rLegRx, 0, p.rLegRz);
    rig.leg[0].knee.rotation.set(p.rKneeRx, 0, 0);
    rig.leg[1].hip.rotation.set(p.lLegRx, 0, p.lLegRz);
    rig.leg[1].knee.rotation.set(p.lKneeRx, 0, 0);

    // Live Animated Props (Gohei Shide, Alchemy Core, Staff Orb, Haru's Pinwheel!)
    if (rig.shideStreamers && rig.shideStreamers.length) {
      const shAmp = 0.14 + (wWalk + wRun) * 0.12 + wDash * 0.24;
      for (let i = 0; i < rig.shideStreamers.length; i++) {
        const sh = rig.shideStreamers[i];
        sh.j.rotation.z = Math.sin(t * 3.4 + i) * shAmp;
        sh.j.rotation.x = Math.cos(t * 2.6 + i) * shAmp * 0.65;
      }
    }
    if (rig.elixirCore) {
      rig.elixirCore.rotation.y = t * 2.8;
      rig.elixirCore.position.y = -0.015 + Math.sin(t * 3.6) * 0.008;
    }
    if (rig.staffOrb) {
      rig.staffOrb.rotation.y = t * 1.9;
      rig.staffOrb.position.y = 0.92 + Math.sin(t * 2.6) * 0.014;
    }
    if (rig.pinwheel) {
      rig.pinwheel.rotation.z += effDt * (3.5 + npc.speed * 3.4 + wDash * 9.0);
    }

    // Secondary Hair, Twin-Tails, Wolf-Tail, Beard, Scarf & Haori Breeze / Dash Sway!
    const sj = rig.swayJoints;
    const spdNorm = clamp(npc.speed / 5.5, 0, 1.8);
    const wind = Math.sin(t * 2.4 + npc.idlePh);
    if (sj.pony) {
      sj.pony.rotation.x = 0.12 + spdNorm * 0.42 + wDash * 0.52 + wind * 0.06;
    }
    if (sj.backHair) {
      sj.backHair.rotation.x = 0.06 + spdNorm * 0.24 + wDash * 0.34 + wind * 0.045;
    }
    if (sj.twinL && sj.twinR) {
      const bounce = Math.sin(t * 3.4 + npc.walkPh) * (0.06 + spdNorm * 0.14);
      sj.twinL.rotation.z = 0.08 + bounce + wDash * 0.18;
      sj.twinR.rotation.z = -0.08 - bounce - wDash * 0.18;
    }
    if (sj.beard) {
      sj.beard.rotation.x = -0.04 + Math.sin(t * 2.0 + npc.idlePh) * 0.04;
      sj.beard.rotation.z = wind * 0.03;
    }
    if (sj.ahoge) {
      sj.ahoge.rotation.z = Math.sin(t * 4.8 + npc.idlePh) * 0.14;
    }
    if (npc.hairYawLag == null) npc.hairYawLag = npc.headYaw || 0;
    npc.hairYawLag = damp(npc.hairYawLag, npc.headYaw || 0, 3.2, effDt);
    const hairLag = clamp((npc.hairYawLag - (npc.headYaw || 0)) * 0.9, -0.22, 0.22);
    for (let i = 0; i < sj.sideLocks.length; i++) {
      const sl = sj.sideLocks[i];
      sl.j.rotation.z = sl.side * (0.03 + Math.sin(t * 2.6 + i) * 0.035) + hairLag;
    }
    for (let i = 0; i < sj.ribbons.length; i++) {
      sj.ribbons[i].rotation.z = Math.sin(t * 3.2 + i * 1.1) * 0.09 + hairLag * 1.3;
    }
    for (let i = 0; i < rig.coatPanels.length; i++) {
      const cp = rig.coatPanels[i];
      if (cp && cp.rotation) {
        cp.rotation.x = 0.06 + spdNorm * 0.38 + wDash * 0.48 + Math.sin(t * 3.6 + i) * 0.045;
      }
    }
    for (let i = 0; i < rig.scarfTails.length; i++) {
      const st = rig.scarfTails[i];
      st.rotation.x = 0.16 + spdNorm * 0.48 + wDash * 0.56 + Math.sin(t * 4.2 + i) * 0.07;
    }

    // Live 512x512 Procedural Anime Face Blinking & Talking Lip-Sync (only repaints when near camera!)
    if (distP < 26 || isTalking) {
      npc.blinkTimer -= effDt;
      if (npc.blinkTimer <= 0) {
        npc.blinkVal = Math.min(1, npc.blinkVal + effDt * 14);
        if (npc.blinkVal >= 0.98) {
          npc.blinkTimer = 2.6 + ((Math.sin(t * 5.7 + npc.idlePh) + 1) * 0.5) * 2.6;
        }
      } else if (npc.blinkVal > 0) {
        npc.blinkVal = Math.max(0, npc.blinkVal - effDt * 12);
      }

      let talkOpen = 0;
      if (isTalking) {
        npc.talkPh += effDt;
        const gate = Math.sin(npc.talkPh * 3.2) > -0.35 ? 1 : 0;
        talkOpen = gate * (0.30 + 0.65 * Math.abs(Math.sin(npc.talkPh * 13.5)));
      }
      let faceExpr = npc.expr;
      if ((isTalking || wWave > 0.5) && (npc.expr === npc.baseExpr) && (npc.expr === 'neutral' || npc.expr === 'determined' || npc.expr === 'serious')) {
        const warm = Math.sin(t * 0.9 + npc.idlePh) > -0.3;
        if (warm && talkOpen < 0.2) faceExpr = 'smile';
      }
      rig.faceCtrl.draw(Math.max(npc.blinkVal, motion?.blink || 0), faceExpr, talkOpen);
      if (rig.headAxes && typeof ctx.genshinHeadUpdate === 'function') ctx.genshinHeadUpdate(rig.headAxes, rig.head || null);
    }
  }

  /* ===== MAIN FRAME UPDATE (DISTANCE CULLING <=65m, OUTLINE LOD <=22m/12m, SHADOW LOD <=18m, 15HZ THROTTLE >45m, ZERO ALLOC!) ===== */
  const SHADOW_DIST_SQ = 18 * 18;
  const DETAIL_OUTLINE_DIST_SQ = 12 * 12;
  const OUTLINE_DIST_SQ = 22 * 22;
  const MICRO_DETAIL_DIST_SQ = 24 * 24;
  const FULL_ANIM_DIST_SQ = 45 * 45;
  const CULL_DIST_SQ = 65 * 65;
  const VRM_TEX_KEYS = ['map', 'shadeMultiplyTexture', 'normalMap', 'emissiveMap', 'bumpMap', 'roughnessMap', 'metalnessMap', 'matcapTexture'];

  function prepareNPCVRMPerf(npc) {
    const s = npc.vrmState;
    if (!s || !s.ok || s._perfPrepped || !s.wrap) return;
    s._perfPrepped = true;
    const vrmCasters = [];
    const seenTex = new Set();
    s.wrap.traverse((o) => {
      if (!o.isMesh || !o.material) return;
      const mats = Array.isArray(o.material) ? o.material : [o.material];
      let hasOutlineOnly = mats.length > 0;
      for (let mIdx = 0; mIdx < mats.length; mIdx++) {
        const m = mats[mIdx];
        if (!m) continue;
        if (!m.isOutline) hasOutlineOnly = false;
        for (let tIdx = 0; tIdx < VRM_TEX_KEYS.length; tIdx++) {
          const tex = m[VRM_TEX_KEYS[tIdx]];
          if (!tex || !tex.isTexture || seenTex.has(tex)) continue;
          seenTex.add(tex);
          tex.anisotropy = maxAniso;
          tex.magFilter = THREE.LinearFilter;
          if (!tex.isCompressedTexture && tex.generateMipmaps !== false) {
            tex.minFilter = THREE.LinearMipmapLinearFilter;
          }
          tex.needsUpdate = true;
        }
      }
      const nm = (o.name || '').toLowerCase();
      const skipSh = hasOutlineOnly || nm.includes('hair') || nm.includes('eye') || nm.includes('face') || nm.includes('ribbon') || nm.includes('accessory');
      if (skipSh) {
        o.castShadow = false;
      } else if (o.castShadow) {
        vrmCasters.push(o);
      }
    });
    npc.vrmShadowCasters = vrmCasters;
    for (let k = 0; k < vrmCasters.length; k++) {
      vrmCasters[k].castShadow = npc.shadowsEnabled;
    }
  }

  function setNPCShadows(npc, enabled) {
    if (npc.shadowsEnabled === enabled) return;
    npc.shadowsEnabled = enabled;
    const sc = npc.shadowCasters;
    for (let k = 0; k < sc.length; k++) {
      sc[k].castShadow = enabled;
    }
    const vsc = npc.vrmShadowCasters;
    if (vsc) {
      for (let k = 0; k < vsc.length; k++) {
        vsc[k].castShadow = enabled;
      }
    }
  }

  function setNPCMicroDetails(npc, enabled) {
    if (npc.microDetailsEnabled === enabled) return;
    npc.microDetailsEnabled = enabled;
    const md = npc.microDetailNodes;
    for (let k = 0; k < md.length; k++) {
      md[k].visible = enabled;
    }
  }

  function setNPCOutlines(npc, mainOn, detailOn) {
    if (npc.outlinesEnabled !== mainOn) {
      npc.outlinesEnabled = mainOn;
      npc.detailOutlinesEnabled = mainOn && detailOn;
      const om = npc.outlineMeshes;
      for (let k = 0; k < om.length; k++) {
        om[k].visible = mainOn;
      }
      if (mainOn && !detailOn) {
        const dm = npc.detailOutlineMeshes;
        for (let k = 0; k < dm.length; k++) dm[k].visible = false;
      }
      return;
    }
    const wantDetail = mainOn && detailOn;
    if (npc.detailOutlinesEnabled !== wantDetail) {
      npc.detailOutlinesEnabled = wantDetail;
      const dm = npc.detailOutlineMeshes;
      for (let k = 0; k < dm.length; k++) dm[k].visible = wantDetail;
    }
  }

  // Haku joins a water break with a short delay. Use the free hand,
  // sampling the visible rig only after its animated joints are current.
  let companionGlass = null;
  function updateWaterBreak(npc) {
    const p = npc.companionPose;
    if (!p || p.drinkW < 0.002) return;
    const v = npc.vrmState?.wrap?.visible ? npc.vrmState : null;
    const arm = npc.rig.arm[1];
    const head = v ? v.head : npc.rig.head;
    const upper = v ? v.lUA : arm.sh, lower = v ? v.lLA : arm.el;
    const hand = v ? v.lHand : arm.hand;
    if (!head || !upper || !lower || !hand) return;
    if (!companionGlass) {
      companionGlass = createWaterGlass(THREE, trackGeo, trackMat);
      companionGlass.group.name = 'HakuWater';
      companionGlass.ik = createLimbIK(THREE);
      group.add(companionGlass.group);
    }
    const glass = companionGlass.group;
    const sn = Math.sin(npc.rotY), cs = Math.cos(npc.rotY);
    const tilt = ease(0.6, 1, p.sip);
    poseDrink(companionGlass.ik, head, upper, lower, hand, sn, cs, p.sip, tilt, p.drinkW, !!v, false, -1);
    v?.vrm?.humanoid?.update?.();
    hand.getWorldPosition(glass.position);
    group.worldToLocal(glass.position);
    glass.rotation.set(-0.6 * tilt, npc.rotY, 0, 'YXZ');
    companionGlass.levelWater(-0.6 * tilt);
    glass.scale.setScalar(ease(0, 0.7, p.drinkW));
    glass.visible = true;
  }

  function update(dt = 1 / 60, t = 0, playerPosArg, monsArg, damageMonFnArg) {
    if (companionGlass) companionGlass.group.visible = false;
    const fast = ctx.S?.preset <= 1;
    const safeDt = clamp(Number.isFinite(dt) ? dt : 1 / 60, 0, 0.1);
    const time = Number.isFinite(t) ? t : 0;
    const pPos = playerPosArg || (ctx.P && ctx.P.pos) || null;
    const mons = monsArg || ctx.mons || null;
    const damageMonFn = damageMonFnArg || ctx.damageMon || null;

    if (safeDt > 0) {
      updateSlashWaves(safeDt);
    }

    for (let i = 0; i < npcs.length; i++) {
      const npc = npcs[i];
      if (!npc.visible) {
        if (npc.root.visible) npc.root.visible = false;
        if (npc.vrmState && npc.vrmState.wrap) npc.vrmState.wrap.visible = false;
        continue;
      }

      const isTalking = dialogueFocusId === npc.id;
      const isActiveComp = npc.id === 'haku' && npc.companionActive;
      const isForced = npc._forcedMode !== null;
      let distSq = 0;
      let distP = 0;
      if (pPos) {
        const dx = npc.pos.x - pPos.x;
        const dz = npc.pos.z - pPos.z;
        distSq = dx * dx + dz * dz;
        distP = Math.sqrt(distSq);
      }

      // 1. Distance Culling (>65m hidden, except active Companion Haku, active dialogue, or forced QA test!)
      const farCulled = !!(pPos && distSq > CULL_DIST_SQ && !isActiveComp && !isTalking && !isForced);
      if (farCulled) {
        if (npc.root.visible) npc.root.visible = false;
        if (npc.vrmState && npc.vrmState.wrap) npc.vrmState.wrap.visible = false;
        setNPCShadows(npc, false);
        setNPCOutlines(npc, false, false);
        setNPCMicroDetails(npc, false);
        npc.wasCulled = true;
        npc.lodDt = 0;
        continue;
      }
      if (!npc.root.visible && !(npc.vrmState && npc.vrmState.ok && npc.vrmState.wrap && npc.vrmState.wrap.visible)) {
        npc.root.visible = true;
      }

      // 1b. Optional VRM model attach trigger when first in range
      if (ctx.npcVRM) {
        if (npc._vrmPath === undefined) {
          const vd = NPC_CAST_DEFS.find((d) => d.id === npc.id);
          npc._vrmPath = (vd && vd.vrmPath) || null;
        }
        if (npc._vrmPath && !npc.vrmState && (!pPos || distSq < 58 * 58)) {
          const vdef = NPC_CAST_DEFS.find((d) => d.id === npc.id) || {};
          ctx.npcVRM.attach(npc, npc._vrmPath, scene, (vdef.height || 1.68) * (vdef.vrmScale || 1));
        }
        if (npc.vrmState && npc.vrmState.ok && !npc.vrmState._perfPrepped) {
          prepareNPCVRMPerf(npc);
        }
      }

      // 2. Shadow Culling (torso-only shadows within 18m!)
      setNPCShadows(npc, !pPos || distSq <= SHADOW_DIST_SQ || isTalking);

      // 3. Outline & tiny hair/ribbon LOD (hide detail outlines >12m, all outlines >22m, tiny wisps/ribbons >24m)
      setNPCOutlines(
        npc,
        !pPos || distSq <= (fast ? 10 * 10 : OUTLINE_DIST_SQ) || isTalking,
        !pPos || distSq <= (fast ? 6 * 6 : DETAIL_OUTLINE_DIST_SQ) || isTalking
      );
      setNPCMicroDetails(npc, !pPos || distSq <= (fast ? 12 * 12 : MICRO_DETAIL_DIST_SQ) || isTalking);

      // Quest markers and interaction distances use the live NPC position.
      // Advance patrols every tick even when the distant rig skips a pose.
      const patrolling = npc.patrolPath && !isForced && !(isActiveComp && pPos && !isTalking);
      if (patrolling && safeDt > 0) {
        updatePatrollingVillager(npc, safeDt, time, distP, isTalking);
        npc.root.position.copy(npc.pos);
        npc.root.rotation.y = npc.rotY;
      }
      // 4. Throttle distant NPC bone animation (>45m at 15Hz).
      const farThrottle = !!(pPos && distSq > FULL_ANIM_DIST_SQ && !isTalking && !isActiveComp && !isForced && !npc.wasCulled);
      const midIdleThrottle = !farThrottle && !!(pPos && fast && distSq > 14 * 14 && !npc.patrolPath && npc.speed <= 0.01 && !isTalking && !isActiveComp && !isForced && !npc.wasCulled);
      const animDt = safeDt + npc.lodDt;
      if ((farThrottle && animDt < 1 / 15) || (midIdleThrottle && animDt < 1 / 30)) {
        npc.lodDt = animDt;
        if (ctx.npcVRM && npc.vrmState && npc.vrmState.ok && !farThrottle) {
          ctx.npcVRM.update(npc, safeDt, time, distSq, npc.root);
        }
        continue;
      }
      npc.lodDt = 0;
      npc.wasCulled = false;

      if (animDt > 0 && !isForced) {
        if (isActiveComp && pPos && !isTalking) {
          updateCompanionHaku(npc, animDt, time, pPos, mons, damageMonFn);
        } else if (!patrolling) {
          npc.speed = damp(npc.speed, 0, 10, animDt);
          const hdx = npc.pos.x - npc.homePos.x;
          const hdz = npc.pos.z - npc.homePos.z;
          if (hdx * hdx + hdz * hdz < 1.44) {
            npc.pos.y = groundY(npc.pos.x, npc.pos.z) + (npc.baseYOffset || 0);
          }
        }
      }

      updateMotionTelemetry(npc, animDt, time, distP, isTalking);
      if (npc.id === 'haku') {
        const peaceful = isActiveComp && !isTalking && !isForced && distP < 5 && !ctx.P?.dead &&
          !npc.atkT && !npc.dashT && npc.atkW < 0.05 && npc.dashW < 0.05;
        const p = updateCompanionPose(npc, animDt, ctx.P?.posture, peaceful);
        const hold = ctx.P?.holdPose;
        const drinking = peaceful && !npc.swimming && npc.speed < 0.35 && p.recline < 0.05 &&
          hold?.active && hold.propId === 'water';
        p.drinkW = damp(p.drinkW, drinking ? (hold.blend ?? 1) : 0, 8, animDt);
        p.sip = damp(p.sip, drinking ? (hold.useT ?? 0) : 0, 9, animDt);
        if (npc.rig.prop) npc.rig.prop.visible = Math.max(p.weight, p.drinkW) < 0.25;
      }
      animateNPCRig(npc, animDt, time, pPos, isTalking);

      // Sync optional VRM AFTER locomotion + motion telemetry + procedural animator (0-frame lag!)
      if (ctx.npcVRM && npc.vrmState && npc.vrmState.ok) {
        ctx.npcVRM.update(npc, animDt, time, pPos ? distSq : 0, npc.root);
      }
      if (npc.id === 'haku') updateWaterBreak(npc);
    }

    const hideUI = !!(
      (ctx.G && ctx.G.run === false) ||
      dialogueFocusId != null ||
      (ctx.P && ctx.P.dead)
    );
    const nearest = (!hideUI && pPos) ? getNearestInteractable(pPos, 3.2) : null;
    ui.update(time, camera || ctx.camera, pPos, nearest, hideUI, _projV);
  }

  // Zero-allocation minimap marker buffer (keeps distant logically-visible NPCs visible on map!)
  const minimapCache = npcs.map((n) => ({
    id: n.id,
    name: n.name,
    shortName: n.shortName,
    x: n.pos.x,
    z: n.pos.z,
    color: n.minimapColor,
    role: n.role,
    isMainCast: n.isMainCast,
    isCompanion: false,
    questMarker: n.questMarker
  }));
  const minimapOut = [];

  function getMinimapMarkers() {
    let count = 0;
    for (let i = 0; i < npcs.length; i++) {
      const n = npcs[i];
      if (!n.visible) continue;
      const rec = minimapCache[i];
      const isComp = !!(n.id === 'haku' && n.companionActive);
      rec.x = n.pos.x;
      rec.z = n.pos.z;
      rec.color = isComp ? '#a698ff' : n.minimapColor;
      rec.isCompanion = isComp;
      rec.questMarker = n.questMarker;
      minimapOut[count++] = rec;
    }
    minimapOut.length = count;
    return minimapOut;
  }

  function dispose() {
    ui.dispose();
    if (group.parent) group.parent.remove(group);
    trackedGeos.forEach((g) => { if (g && typeof g.dispose === 'function') g.dispose(); });
    trackedMats.forEach((m) => { if (m && typeof m.dispose === 'function') m.dispose(); });
    trackedTexs.forEach((tx) => { if (tx && typeof tx.dispose === 'function') tx.dispose(); });
    trackedGeos.clear();
    trackedMats.clear();
    trackedTexs.clear();
  }

  return {
    group,
    npcs,
    promptEl: ui.promptEl,
    getNPC,
    setQuestMarker,
    setDialogueFocus,
    setCompanionActive,
    isCompanionActive,
    getNearestInteractable,
    interactNearest,
    placeAtSpots,
    setInteractHandler,
    getMotionSnapshot,
    forceTestState,
    update,
    getMinimapMarkers,
    dispose
  };
}
