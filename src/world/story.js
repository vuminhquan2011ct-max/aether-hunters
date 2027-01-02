/* ===== CINEMATIC ANIME MOVIE STORYLINE, CAMERA DIRECTOR & PORTRAIT DIALOGUE SYSTEM =====
 * "Chronicles of the Sakura Blossom & Covenant of the Celestial Dragon"
 * Self-contained ES module for Aether Hunters open-world anime RPG.
 *
 * Owns:
 *  - Widescreen 21:9 Cinema Letterbox Bars & Dramatic Episode / Chapter Title Cards
 *  - High-Res 512x600 Painterly Anime Movie Bust Portraits (6 expressions + blink/lip-sync)
 *  - Sleek Anime Film Dialogue Box with Typewriter, Interactive Choices (1/2/3), & [Tab] Skip Cutscene
 *  - Sora's Alchemy & Blessing Menu (Aether Potion, Blade Tempering +ATK, Sakura Vitality +MaxHP)
 *  - 3D Golden Aether Story Beacon & HUD "Main Story" Live Distance Tracker
 *  - Smooth Cutscene Camera Director with Seamless Handoff to Gameplay Camera
 *  - 5-Chapter Emotional Anime Storyline + Prologue + Grand Lantern Finale + Villager Lore
 */

import { MISSIONS, BELL, createSkyBell } from './story_journal.js';

const TAU = Math.PI * 2;
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const lerp = (a, b, t) => a + (b - a) * t;
const damp = (a, b, k, dt) => a + (b - a) * (1 - Math.exp(-k * dt));
const smooth01 = (x) => {
  const t = clamp(x, 0, 1);
  return t * t * (3 - 2 * t);
};
const smoother01 = (x) => {
  const t = clamp(x, 0, 1);
  return t * t * t * (t * (t * 6 - 15) + 10);
};
const angDiff = (a, b) => {
  let d = (b - a) % TAU;
  if (d > Math.PI) d -= TAU;
  if (d < -Math.PI) d += TAU;
  return d;
};

function sanitizeGeo(geo) {
  if (!geo || !geo.attributes || !geo.attributes.position) return geo;
  const p = geo.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
    if (!Number.isFinite(x) || !Number.isFinite(y) || !Number.isFinite(z)) {
      p.setXYZ(i, 0, 0, 0);
    }
  }
  p.needsUpdate = true;
  if (!geo.attributes.normal) geo.computeVertexNormals();
  const n = geo.attributes.normal;
  if (n) {
    for (let i = 0; i < n.count; i++) {
      const nx = n.getX(i), ny = n.getY(i), nz = n.getZ(i);
      const len = Math.hypot(nx, ny, nz);
      if (!Number.isFinite(len) || len < 1e-4) {
        n.setXYZ(i, 0, 1, 0);
      } else if (Math.abs(len - 1) > 1e-3) {
        n.setXYZ(i, nx / len, ny / len, nz / len);
      }
    }
    n.needsUpdate = true;
  }
  geo.computeBoundingBox();
  geo.computeBoundingSphere();
  return geo;
}

/* ===== CHAPTER METADATA ===== */
export const STORY_CHAPTERS = [
  ['PROLOGUE', 'The Second Bell', 'Sakura Village · Seven years after the falling star'],
  ['CHAPTER I', 'Embers Beneath the Ash', 'Follow the golden star to Ayaka · Press E to talk'],
  ['CHAPTER II', 'Words Etched in Steel', 'Bring timber to Master Renji’s forge'],
  ['CHAPTER III', 'A Warm Supper Waiting', 'Find Haku at the Shadow Woods outpost'],
  ['CHAPTER IV', 'Two Heartbeats', 'Return to the village and speak with Elder Genkei'],
  ['CHAPTER V', 'Answering the Sky', 'Shatter the Darkstar Shard to save Aether the Dragon'],
  ['EPILOGUE', 'The One Who Returned', 'Sakura Village · The first evening free of the curse']
].map(([code, title, sub], id) => ({ id, code, title, sub }));

/* ===== CHARACTER CAST & PORTRAIT PROFILES ===== */
export const PORTRAIT_CAST = {
  kaito: {
    id: 'kaito',
    name: 'KAITO',
    badge: 'Dragon-Marked Swordsman',
    gender: 'm',
    aura: ['#42d8ff', '#ff7aa8'],
    skin: '#ffe6d6',
    skinShade: '#f0bfa8',
    hair: '#1e1c2a',
    hairMid: '#302d46',
    hairHi: '#7b88c8',
    hairStyle: 'kaito',
    eyeDark: '#4a0818',
    eyeMain: '#d92348',
    eyeGlow: '#ff96b0',
    outfit: 'hunter',
    coat: '#1a1d2e',
    trim: '#ffd77a',
    accent: '#d62c4e'
  },
  ayaka: {
    id: 'ayaka',
    name: 'AYAKA',
    badge: 'Shrine Maiden of Sakura Shrine',
    gender: 'f',
    aura: ['#ff9ec7', '#ffd77a'],
    skin: '#ffece2',
    skinShade: '#f4c6bc',
    hair: '#171526',
    hairMid: '#2a2644',
    hairHi: '#8a82c8',
    hairStyle: 'hime',
    eyeDark: '#2c1258',
    eyeMain: '#8a4fff',
    eyeGlow: '#ffb4dc',
    outfit: 'miko',
    coat: '#ffffff',
    trim: '#ffd77a',
    accent: '#d92b48'
  },
  renji: {
    id: 'renji',
    name: 'RENJI',
    badge: 'Master Blacksmith',
    gender: 'b',
    aura: ['#ff8538', '#ffd76a'],
    skin: '#f2c8ad',
    skinShade: '#d49a78',
    hair: '#2c2934',
    hairMid: '#4c4858',
    hairHi: '#b8bcc8',
    hairStyle: 'smith',
    eyeDark: '#582204',
    eyeMain: '#e87c1e',
    eyeGlow: '#ffe28a',
    outfit: 'smith',
    coat: '#5c3424',
    trim: '#ffb85c',
    accent: '#c83428'
  },
  sora: {
    id: 'sora',
    name: 'SORA',
    badge: 'Village Apothecary',
    gender: 'f',
    aura: ['#52f2b8', '#ff9ec7'],
    skin: '#ffede0',
    skinShade: '#f3c5b4',
    hair: '#e8a838',
    hairMid: '#ffd068',
    hairHi: '#fff6c4',
    hairStyle: 'twintail',
    eyeDark: '#064834',
    eyeMain: '#18c688',
    eyeGlow: '#a4ffe0',
    outfit: 'alchemist',
    coat: '#1e5c4e',
    trim: '#ffd77a',
    accent: '#ff72a6'
  },
  haku: {
    id: 'haku',
    name: 'HAKU',
    badge: 'Silver Swordsman',
    gender: 'm',
    aura: ['#8e7cff', '#70eeff'],
    skin: '#fbe4d8',
    skinShade: '#e4b8a8',
    hair: '#ced8ee',
    hairMid: '#e8effc',
    hairHi: '#ffffff',
    hairStyle: 'wolftail',
    eyeDark: '#162868',
    eyeMain: '#3ca2ff',
    eyeGlow: '#b8f6ff',
    outfit: 'samurai',
    coat: '#1c2448',
    trim: '#dce6ff',
    accent: '#7c68ee'
  },
  elder: {
    id: 'elder',
    name: 'GENKEI',
    badge: 'Elder of Sakura Village',
    gender: 'e',
    aura: ['#ffd77a', '#7ce8ff'],
    skin: '#f5d8c4',
    skinShade: '#d8ad92',
    hair: '#dce2ee',
    hairMid: '#eff3fa',
    hairHi: '#ffffff',
    hairStyle: 'elder',
    eyeDark: '#48300c',
    eyeMain: '#c89228',
    eyeGlow: '#ffea9c',
    outfit: 'elder',
    coat: '#1b2644',
    trim: '#ffd77a',
    accent: '#8c2438'
  },
  takeshi: {
    id: 'takeshi',
    name: 'TAKESHI',
    badge: 'Patrol Captain',
    gender: 'm',
    aura: ['#ff7658', '#ffd77a'],
    skin: '#f6d2bc',
    skinShade: '#daaa8e',
    hair: '#3a2622',
    hairMid: '#583b34',
    hairHi: '#9e786e',
    hairStyle: 'guard',
    eyeDark: '#3c1e10',
    eyeMain: '#b86432',
    eyeGlow: '#ffd09c',
    outfit: 'guard',
    coat: '#7a222c',
    trim: '#ffd77a',
    accent: '#2c3550'
  },
  mei: {
    id: 'mei',
    name: 'MEI',
    badge: 'Teahouse Keeper',
    gender: 'f',
    aura: ['#ffa8cc', '#ffe298'],
    skin: '#ffece0',
    skinShade: '#f2c4b6',
    hair: '#44262e',
    hairMid: '#643844',
    hairHi: '#b87c8e',
    hairStyle: 'bun',
    eyeDark: '#4a1c28',
    eyeMain: '#c45874',
    eyeGlow: '#ffc2d4',
    outfit: 'teakeeper',
    coat: '#f28eb2',
    trim: '#fff4e4',
    accent: '#4e9668'
  },
  hana: {
    id: 'hana',
    name: 'HANA',
    badge: 'Village Florist',
    gender: 'f',
    aura: ['#ffb8dc', '#c8a8ff'],
    skin: '#ffeee4',
    skinShade: '#f4c8bc',
    hair: '#6e3f52',
    hairMid: '#945872',
    hairHi: '#e4acc4',
    hairStyle: 'braid',
    eyeDark: '#3d1a52',
    eyeMain: '#a65cd8',
    eyeGlow: '#f2c8ff',
    outfit: 'kimono',
    coat: '#e6a8d4',
    trim: '#fff6fa',
    accent: '#ff6e9c'
  },
  ken: {
    id: 'ken',
    name: 'KEN',
    badge: 'Lakeside Angler',
    gender: 'm',
    aura: ['#58d8ff', '#a6f4dc'],
    skin: '#f0caa8',
    skinShade: '#d29e7a',
    hair: '#243448',
    hairMid: '#38506c',
    hairHi: '#7ea4cc',
    hairStyle: 'fisher',
    eyeDark: '#0e3648',
    eyeMain: '#2498b8',
    eyeGlow: '#9ef2ff',
    outfit: 'fisher',
    coat: '#265c78',
    trim: '#e6dec8',
    accent: '#d89b48'
  },
  haru: {
    id: 'haru',
    name: 'HARU',
    badge: 'Village Boy',
    gender: 'c',
    aura: ['#ffe066', '#7ce8ff'],
    skin: '#ffe8d6',
    skinShade: '#f2c2a8',
    hair: '#683c28',
    hairMid: '#8c5438',
    hairHi: '#d49872',
    hairStyle: 'kid',
    eyeDark: '#3c2408',
    eyeMain: '#d48824',
    eyeGlow: '#ffec98',
    outfit: 'kid',
    coat: '#2e88c8',
    trim: '#ffe478',
    accent: '#ff6452'
  },
  daiki: {
    id: 'daiki',
    name: 'DAIKI',
    badge: 'Woodcutter',
    gender: 'b',
    aura: ['#84d86e', '#ffd278'],
    skin: '#eec2a2',
    skinShade: '#ce9672',
    hair: '#382a20',
    hairMid: '#564234',
    hairHi: '#987c64',
    hairStyle: 'woodcutter',
    eyeDark: '#263814',
    eyeMain: '#689e38',
    eyeGlow: '#c8f48e',
    outfit: 'woodcutter',
    coat: '#38623c',
    trim: '#ece4d4',
    accent: '#b86834'
  },
  guildmaster: {
    id: 'guildmaster',
    name: 'AUREL',
    badge: 'Merchant Guildmaster',
    gender: 'b',
    aura: ['#6fd8ff', '#f0c76a'],
    skin: '#f0ccb2',
    skinShade: '#d09c80',
    hair: '#b8904a',
    hairMid: '#d8b468',
    hairHi: '#ffe8b0',
    hairStyle: 'smith',
    eyeDark: '#2c1c06',
    eyeMain: '#d08c28',
    eyeGlow: '#ffe4a8',
    outfit: 'smith',
    coat: '#24304c',
    trim: '#f0c76a',
    accent: '#8a5a2c'
  },
  portmerchant: {
    id: 'portmerchant',
    name: 'LYRA',
    badge: 'Starlight Port Trader',
    gender: 'f',
    aura: ['#3fb4a8', '#f0c76a'],
    skin: '#ffeade',
    skinShade: '#f2c4b2',
    hair: '#422636',
    hairMid: '#66404f',
    hairHi: '#a8788e',
    hairStyle: 'bun',
    eyeDark: '#2c1018',
    eyeMain: '#3fb4a8',
    eyeGlow: '#b4fff2',
    outfit: 'alchemist',
    coat: '#2f8f9d',
    trim: '#f0c76a',
    accent: '#f4ecdc'
  }
};

const NPC_ID_ALIASES = {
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
  flowergirl: 'hana',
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

export function normalizeCastId(rawId) {
  if (!rawId) return 'ayaka';
  const s = String(rawId).trim();
  if (PORTRAIT_CAST[s]) return s;
  const low = s.toLowerCase();
  if (PORTRAIT_CAST[low]) return low;
  if (NPC_ID_ALIASES[s]) return NPC_ID_ALIASES[s];
  if (NPC_ID_ALIASES[low]) return NPC_ID_ALIASES[low];
  return 'ayaka';
}

/* ===== HIGH-RES 512x600 PAINTERLY ANIME MOVIE BUST PORTRAIT ILLUSTRATOR ===== */
function createPortraitArtist() {
  const W = 512;
  const H = 600;
  const hasDOM = typeof document !== 'undefined' && !!document.createElement;
  const baseCache = new Map();
  const MAX_BASE_CACHE = 24;
  let lastRenderedKey = '';

  let displayCanvas = null;
  let displayCtx = null;
  if (hasDOM) {
    displayCanvas = document.createElement('canvas');
    displayCanvas.width = W;
    displayCanvas.height = H;
    displayCanvas.className = 'aw-portrait-canvas';
    displayCtx = displayCanvas.getContext('2d');
  }

  function makeLayer() {
    if (!hasDOM) return null;
    const c = document.createElement('canvas');
    c.width = W;
    c.height = H;
    const g = c.getContext && c.getContext('2d');
    return { c, g };
  }

  function hexToRgb(hex) {
    if (!hex || typeof hex !== 'string') return [255, 255, 255];
    const h = hex.replace('#', '').trim();
    if (h.length === 3) {
      return [
        parseInt(h[0] + h[0], 16) || 0,
        parseInt(h[1] + h[1], 16) || 0,
        parseInt(h[2] + h[2], 16) || 0
      ];
    }
    return [
      parseInt(h.slice(0, 2), 16) || 0,
      parseInt(h.slice(2, 4), 16) || 0,
      parseInt(h.slice(4, 6), 16) || 0
    ];
  }

  function rgba(hex, a) {
    const [r, g, b] = hexToRgb(hex);
    return `rgba(${r},${g},${b},${clamp(a, 0, 1).toFixed(3)})`;
  }

  function mixHex(c1, c2, t) {
    const [r1, g1, b1] = hexToRgb(c1);
    const [r2, g2, b2] = hexToRgb(c2);
    const k = clamp(t, 0, 1);
    const toH = (v) => Math.round(clamp(v, 0, 255)).toString(16).padStart(2, '0');
    return `#${toH(lerp(r1, r2, k))}${toH(lerp(g1, g2, k))}${toH(lerp(b1, b2, k))}`;
  }

  function rrect(g, x, y, w, h, r) {
    if (typeof g.roundRect === 'function') {
      g.roundRect(x, y, w, h, r);
      return;
    }
    const cr = Math.min(r, w * 0.5, h * 0.5);
    g.moveTo(x + cr, y);
    g.lineTo(x + w - cr, y);
    g.quadraticCurveTo(x + w, y, x + w, y + cr);
    g.lineTo(x + w, y + h - cr);
    g.quadraticCurveTo(x + w, y + h, x + w - cr, y + h);
    g.lineTo(x + cr, y + h);
    g.quadraticCurveTo(x, y + h, x, y + h - cr);
    g.lineTo(x, y + cr);
    g.quadraticCurveTo(x, y, x + cr, y);
    g.closePath();
  }

  function ell(g, x, y, rx, ry, rot = 0, a0 = 0, a1 = TAU) {
    const safeRx = Math.max(0.2, rx);
    const safeRy = Math.max(0.2, ry);
    if (typeof g.ellipse === 'function') {
      g.ellipse(x, y, safeRx, safeRy, rot, a0, a1);
      return;
    }
    g.save();
    g.translate(x, y);
    if (rot) g.rotate(rot);
    g.scale(safeRx, safeRy);
    g.arc(0, 0, 1, a0, a1);
    g.restore();
  }

  function drawFourPointStar(g, x, y, r, color, alpha = 1) {
    g.save();
    g.translate(x, y);
    g.globalAlpha = clamp(alpha, 0, 1);
    g.fillStyle = color;
    const inner = r * 0.24;
    g.beginPath();
    g.moveTo(0, -r);
    g.quadraticCurveTo(inner * 0.6, -inner * 0.6, r, 0);
    g.quadraticCurveTo(inner * 0.6, inner * 0.6, 0, r);
    g.quadraticCurveTo(-inner * 0.6, inner * 0.6, -r, 0);
    g.quadraticCurveTo(-inner * 0.6, -inner * 0.6, 0, -r);
    g.closePath();
    g.fill();
    g.restore();
  }

  function drawSakuraPetal(g, x, y, size, rot, colLight = '#fff0f6', colBase = '#ff9ec7', alpha = 0.85) {
    g.save();
    g.translate(x, y);
    g.rotate(rot);
    g.globalAlpha = clamp(alpha, 0, 1);
    const pg = g.createLinearGradient(0, -size, 0, size);
    pg.addColorStop(0, colLight);
    pg.addColorStop(0.65, colBase);
    pg.addColorStop(1, mixHex(colBase, '#d45a8c', 0.35));
    g.fillStyle = pg;
    g.beginPath();
    g.moveTo(0, size);
    g.bezierCurveTo(size * 0.85, size * 0.35, size * 0.72, -size * 0.72, size * 0.16, -size * 0.96);
    g.lineTo(0, -size * 0.62);
    g.lineTo(-size * 0.16, -size * 0.96);
    g.bezierCurveTo(-size * 0.72, -size * 0.72, -size * 0.85, size * 0.35, 0, size);
    g.closePath();
    g.fill();
    g.restore();
  }

  function drawSoftBokeh(g, x, y, r, color, alpha = 0.24) {
    const grad = g.createRadialGradient(x, y, r * 0.08, x, y, r);
    grad.addColorStop(0, rgba('#ffffff', alpha * 0.85));
    grad.addColorStop(0.45, rgba(color, alpha));
    grad.addColorStop(0.82, rgba(color, alpha * 0.32));
    grad.addColorStop(1, rgba(color, 0));
    g.fillStyle = grad;
    g.beginPath();
    g.arc(x, y, r, 0, TAU);
    g.fill();
  }

  /* Volumetric Tapered Bezier Hair Lock with Internal Shade, Sheen & Root-Free Tonal Ink */
  function drawHairLock(g, p0, c1, c2, p1, w0, wMid, w1, opts = {}) {
    const N = 14;
    const leftPts = [];
    const rightPts = [];
    const midPts = [];
    for (let i = 0; i <= N; i++) {
      const t = i / N;
      const mt = 1 - t;
      const mt2 = mt * mt;
      const t2 = t * t;
      const x = mt2 * mt * p0[0] + 3 * mt2 * t * c1[0] + 3 * mt * t2 * c2[0] + t2 * t * p1[0];
      const y = mt2 * mt * p0[1] + 3 * mt2 * t * c1[1] + 3 * mt * t2 * c2[1] + t2 * t * p1[1];
      const dx = 3 * mt2 * (c1[0] - p0[0]) + 6 * mt * t * (c2[0] - c1[0]) + 3 * t2 * (p1[0] - c2[0]);
      const dy = 3 * mt2 * (c1[1] - p0[1]) + 6 * mt * t * (c2[1] - c1[1]) + 3 * t2 * (p1[1] - c2[1]);
      const len = Math.hypot(dx, dy) || 1;
      const nx = -dy / len;
      const ny = dx / len;
      const w = mt2 * w0 + 2 * mt * t * wMid + t2 * w1;
      const half = w * 0.5;
      midPts.push([x, y, nx, ny, half]);
      leftPts.push([x + nx * half, y + ny * half]);
      rightPts.push([x - nx * half, y - ny * half]);
    }

    g.save();
    if (opts.alpha != null) g.globalAlpha = opts.alpha;
    g.beginPath();
    g.moveTo(leftPts[0][0], leftPts[0][1]);
    for (let i = 1; i <= N; i++) g.lineTo(leftPts[i][0], leftPts[i][1]);
    for (let i = N - 1; i >= 0; i--) g.lineTo(rightPts[i][0], rightPts[i][1]);
    g.closePath();

    if (opts.fill) {
      g.fillStyle = opts.fill;
      g.fill();
    }

    // Internal cel-shadow strip hugging shaded side of the hair strand
    if (opts.shade) {
      g.save();
      g.clip();
      const side = opts.shadeSide || 1;
      g.beginPath();
      for (let i = 0; i <= N; i++) {
        const [mx, my, nx, ny, half] = midPts[i];
        const px = mx + nx * half * side * 1.1;
        const py = my + ny * half * side * 1.1;
        if (i === 0) g.moveTo(px, py);
        else g.lineTo(px, py);
      }
      for (let i = N; i >= 0; i--) {
        const [mx, my, nx, ny, half] = midPts[i];
        const px = mx + nx * half * side * 0.16;
        const py = my + ny * half * side * 0.16;
        g.lineTo(px, py);
      }
      g.closePath();
      g.fillStyle = opts.shade;
      g.fill();

      if (opts.hi) {
        g.strokeStyle = opts.hi;
        g.lineWidth = Math.max(1.2, wMid * 0.12);
        g.lineCap = 'round';
        g.beginPath();
        for (let i = 2; i <= N - 2; i++) {
          const [mx, my, nx, ny, half] = midPts[i];
          const px = mx - nx * half * side * 0.34;
          const py = my - ny * half * side * 0.34;
          if (i === 2) g.moveTo(px, py);
          else g.lineTo(px, py);
        }
        g.stroke();
      }
      g.restore();
    }

    // Refined root-free colored ink along outer strand edges (never blunt top bar!)
    if (opts.ink) {
      const startIdx = opts.strokeRoot ? 0 : 2;
      g.strokeStyle = opts.ink;
      g.lineWidth = opts.lw || 1.35;
      g.lineCap = 'round';
      g.lineJoin = 'round';
      g.beginPath();
      g.moveTo(leftPts[startIdx][0], leftPts[startIdx][1]);
      for (let i = startIdx + 1; i <= N; i++) g.lineTo(leftPts[i][0], leftPts[i][1]);
      for (let i = N - 1; i >= startIdx; i--) g.lineTo(rightPts[i][0], rightPts[i][1]);
      g.stroke();
    }
    g.restore();
  }

  /* Per-Character Studio 3/4 Pose & Genshin Color Harmony Profile */
  function getPoseProfile(cfg) {
    const id = cfg.id;
    const isFemale = cfg.gender === 'f';
    const isBroad = cfg.gender === 'b';
    const isElder = cfg.gender === 'e';
    const isKid = cfg.gender === 'c';

    const PRESETS = {
      ayaka:       { turn: 0.22, tilt: -0.028, jawW: 78, chinY: 334, eyeY: 244, eyeSpan: 36, eyeW: 28.0, eyeH: 21.8, neckW: 24, shW: 136, rimCol: '#ffd8ec', mood: 'sakura',  hairDeep: '#0f0c20', hairInk: '#21183b', skinInk: '#6a3444', lipCol: '#f27894', vision: { elem: 'sakura',  core: '#ff8cc8', hi: '#fff0f8', deep: '#a82264', x: 256, y: 516, scale: 1.04 } },
      kaito:       { turn: 0.26, tilt:  0.020, jawW: 80, chinY: 342, eyeY: 242, eyeSpan: 37, eyeW: 27.5, eyeH: 17.5, neckW: 30, shW: 158, rimCol: '#7ceeff', mood: 'aether',  hairDeep: '#121226', hairInk: '#242240', skinInk: '#5a2d36', lipCol: '#c67276', vision: { elem: 'aether',  core: '#3ce4ff', hi: '#e6fcff', deep: '#0e6699', x: 249, y: 458, scale: 1.06 } },
      sora:        { turn: 0.20, tilt: -0.044, jawW: 77, chinY: 330, eyeY: 245, eyeSpan: 36, eyeW: 28.5, eyeH: 22.8, neckW: 23, shW: 130, rimCol: '#a6ffdf', mood: 'alchemy', hairDeep: '#a6621c', hairInk: '#723e16', skinInk: '#6c3842', lipCol: '#f57d9a', vision: { elem: 'emerald', core: '#32eca6', hi: '#e2fff4', deep: '#0c6848', x: 255, y: 448, scale: 1.02 } },
      renji:       { turn: 0.24, tilt:  0.016, jawW: 88, chinY: 348, eyeY: 238, eyeSpan: 39, eyeW: 26.5, eyeH: 14.5, neckW: 39, shW: 184, rimCol: '#ffae52', mood: 'forge',   hairDeep: '#191620', hairInk: '#282230', skinInk: '#542c24', lipCol: '#a86454', vision: { elem: 'pyro',    core: '#ff8028', hi: '#fff2bc', deep: '#9c2808', x: 190, y: 492, scale: 1.08 } },
      haku:        { turn: 0.28, tilt: -0.016, jawW: 78, chinY: 342, eyeY: 242, eyeSpan: 37, eyeW: 27.5, eyeH: 16.5, neckW: 29, shW: 154, rimCol: '#bce4ff', mood: 'moon',    hairDeep: '#8494be', hairInk: '#4c5a86', skinInk: '#5c3242', lipCol: '#be7682', vision: { elem: 'indigo',  core: '#8678ff', hi: '#e6f2ff', deep: '#2f2b7a', x: 256, y: 528, scale: 1.05 } },
      elder:       { turn: 0.18, tilt:  0.008, jawW: 82, chinY: 344, eyeY: 238, eyeSpan: 37, eyeW: 25.5, eyeH: 13.8, neckW: 32, shW: 162, rimCol: '#ffe6a4', mood: 'temple',  hairDeep: '#9aa6c4', hairInk: '#525e80', skinInk: '#5c362c', lipCol: '#b67468', vision: { elem: 'geo',     core: '#ffd254', hi: '#fffbe0', deep: '#8a5210', x: 256, y: 552, scale: 1.06 } },
      takeshi:     { turn: 0.24, tilt:  0.014, jawW: 83, chinY: 344, eyeY: 240, eyeSpan: 37, eyeW: 26.5, eyeH: 15.8, neckW: 33, shW: 164, rimCol: '#ffb898', mood: 'forge',   hairDeep: '#221514', hairInk: '#36201c', skinInk: '#592f28', lipCol: '#ba7064' },
      mei:         { turn: 0.21, tilt: -0.032, jawW: 77, chinY: 332, eyeY: 244, eyeSpan: 36, eyeW: 27.5, eyeH: 20.8, neckW: 24, shW: 132, rimCol: '#ffd8ea', mood: 'sakura',  hairDeep: '#2b161e', hairInk: '#442230', skinInk: '#6b3642', lipCol: '#ee7c96' },
      hana:        { turn: 0.20, tilt: -0.038, jawW: 76, chinY: 330, eyeY: 245, eyeSpan: 36, eyeW: 28.0, eyeH: 21.8, neckW: 23, shW: 130, rimCol: '#f2c8ff', mood: 'sakura',  hairDeep: '#472336', hairInk: '#5c2e46', skinInk: '#6c3644', lipCol: '#f082a4' },
      ken:         { turn: 0.23, tilt:  0.012, jawW: 82, chinY: 344, eyeY: 240, eyeSpan: 37, eyeW: 26.0, eyeH: 15.5, neckW: 33, shW: 160, rimCol: '#98f0ff', mood: 'aether',  hairDeep: '#162030', hairInk: '#26364e', skinInk: '#573026', lipCol: '#b26e5e' },
      haru:        { turn: 0.20, tilt: -0.040, jawW: 77, chinY: 326, eyeY: 245, eyeSpan: 36, eyeW: 28.0, eyeH: 21.8, neckW: 23, shW: 120, rimCol: '#ffe896', mood: 'aether',  hairDeep: '#452418', hairInk: '#5e3220', skinInk: '#64342c', lipCol: '#de7c76' },
      daiki:       { turn: 0.23, tilt:  0.014, jawW: 86, chinY: 346, eyeY: 239, eyeSpan: 38, eyeW: 26.0, eyeH: 14.8, neckW: 36, shW: 176, rimCol: '#c8f6a6', mood: 'alchemy', hairDeep: '#221812', hairInk: '#36261c', skinInk: '#542e24', lipCol: '#ac6858' },
      guildmaster: { turn: 0.22, tilt:  0.012, jawW: 86, chinY: 346, eyeY: 239, eyeSpan: 38, eyeW: 26.2, eyeH: 15.0, neckW: 36, shW: 178, rimCol: '#ffe29c', mood: 'temple',  hairDeep: '#6e4e1c', hairInk: '#4e3614', skinInk: '#583026', lipCol: '#b26e5c' },
      portmerchant:{ turn: 0.21, tilt: -0.030, jawW: 77, chinY: 332, eyeY: 244, eyeSpan: 36, eyeW: 27.8, eyeH: 21.0, neckW: 24, shW: 132, rimCol: '#aef8ec', mood: 'alchemy', hairDeep: '#281422', hairInk: '#422036', skinInk: '#6a3642', lipCol: '#ee7c98' }
    };
    const p = PRESETS[id] || PRESETS.ayaka;
    const cx = 256;
    const fx = cx + p.turn * 22;
    const skinLight = mixHex(cfg.skin, '#ffffff', isBroad ? 0.30 : 0.50);
    const skinSSS = isBroad ? '#ef8868' : (isFemale || isKid ? '#ff9982' : '#f48e76');
    const skinShade = mixHex(cfg.skinShade, '#e89288', isFemale || isKid ? 0.32 : 0.18);
    const skinDeep = mixHex(skinShade, '#a64d56', isFemale ? 0.32 : 0.26);
    const hairTip = mixHex(cfg.hairMid, cfg.aura[0], 0.30);
    return {
      ...p,
      cx,
      fx,
      isFemale,
      isBroad,
      isElder,
      isKid,
      skinLight,
      skinMid: cfg.skin,
      skinSSS,
      skinShade,
      skinDeep,
      hairTip,
      pivotX: 256,
      pivotY: 342
    };
  }

  /* Helper: Dreamy Genshin Elemental Constellation & Teyvat Astrolabe Backdrop Motif */
  function drawGenshinConstellation(g, cfg, pose) {
    const [cA, cB] = cfg.aura;
    const mood = pose.mood;
    g.save();

    // Subtle Teyvat celestial astrolabe ring & compass ticks in antique gold
    g.save();
    g.translate(256, 232);
    g.strokeStyle = rgba('#e8d4a2', 0.20);
    g.lineWidth = 1.05;
    g.beginPath();
    g.arc(0, 0, 198, 0, TAU);
    g.stroke();

    g.strokeStyle = rgba(cA, 0.16);
    g.lineWidth = 0.9;
    g.beginPath();
    g.arc(0, 0, 212, -Math.PI * 0.88, Math.PI * 0.28);
    g.stroke();

    // Fine gold degree ticks around upper celestial ring
    g.strokeStyle = rgba('#f0dca8', 0.28);
    g.lineWidth = 1.0;
    for (let i = 0; i < 24; i++) {
      const a = (i * TAU) / 24;
      const r0 = i % 3 === 0 ? 190 : 194;
      const r1 = 202;
      g.beginPath();
      g.moveTo(Math.cos(a) * r0, Math.sin(a) * r0);
      g.lineTo(Math.cos(a) * r1, Math.sin(a) * r1);
      g.stroke();
    }
    g.restore();

    // Bespoke Genshin-style character constellation (luminous nodes + gossamer star-lines)
    const CONSTELLATIONS = {
      aether:  { pts: [[68, 128], [116, 84], [182, 66], [358, 72], [428, 114], [452, 198], [412, 278]], edges: [[0,1],[1,2],[2,3],[3,4],[4,5],[5,6],[1,4]] },
      sakura:  { pts: [[66, 152], [108, 92], [174, 70], [344, 74], [418, 108], [448, 182], [398, 256]], edges: [[0,1],[1,2],[3,4],[4,5],[5,6],[2,3]] },
      alchemy: { pts: [[74, 140], [124, 76], [198, 62], [326, 66], [404, 102], [446, 178], [416, 266]], edges: [[0,1],[1,2],[2,3],[3,4],[4,5],[5,6],[0,2],[3,5]] },
      moon:    { pts: [[82, 174], [134, 108], [202, 68], [336, 72], [416, 122], [444, 212]], edges: [[0,1],[1,2],[2,3],[3,4],[4,5],[1,3]] },
      forge:   { pts: [[66, 178], [112, 104], [184, 68], [342, 76], [424, 126], [450, 218]], edges: [[0,1],[1,2],[2,3],[3,4],[4,5],[0,2]] },
      temple:  { pts: [[72, 148], [122, 86], [192, 62], [322, 62], [398, 88], [444, 152], [428, 246]], edges: [[0,1],[1,2],[2,3],[3,4],[4,5],[5,6]] }
    };
    const con = CONSTELLATIONS[mood] || CONSTELLATIONS.aether;
    const pts = con.pts;

    // Gossamer glowing constellation edges
    g.strokeStyle = rgba('#f4e2b8', 0.24);
    g.lineWidth = 1.05;
    con.edges.forEach(([a, b]) => {
      g.beginPath();
      g.moveTo(pts[a][0], pts[a][1]);
      g.lineTo(pts[b][0], pts[b][1]);
      g.stroke();
    });

    // Radiant star nodes with soft elemental halo + crisp 4-point star
    pts.forEach(([px, py], i) => {
      const sr = i % 2 === 0 ? 7.2 : 5.0;
      drawSoftBokeh(g, px, py, sr * 3.1, i % 2 === 0 ? cA : cB, 0.30);
      drawFourPointStar(g, px, py, sr, i % 2 === 0 ? '#fff9e6' : pose.rimCol, 0.84);
    });

    // Scattered delicate Teyvat diamond star dust
    const microStars = [[46, 86, 3.2], [462, 74, 3.6], [54, 256, 2.8], [464, 308, 3.2], [156, 44, 2.6], [362, 42, 3.0]];
    microStars.forEach(([sx, sy, sr]) => drawFourPointStar(g, sx, sy, sr, '#fff6dc', 0.62));
    g.restore();
  }

  /* Helper: Gleaming Genshin Metallic Gold Highlight Stroke */
  function drawGoldSheen(g, x0, y0, x1, y1, lw = 2.0, alpha = 0.85) {
    g.save();
    const sg = g.createLinearGradient(x0, y0, x1, y1);
    sg.addColorStop(0, rgba('#ffd77a', 0));
    sg.addColorStop(0.28, rgba('#ffe8a0', alpha * 0.72));
    sg.addColorStop(0.50, rgba('#ffffff', alpha));
    sg.addColorStop(0.74, rgba('#f0c462', alpha * 0.76));
    sg.addColorStop(1, rgba('#b87a24', 0));
    g.strokeStyle = sg;
    g.lineWidth = lw;
    g.lineCap = 'round';
    g.beginPath();
    g.moveTo(x0, y0);
    g.lineTo(x1, y1);
    g.stroke();
    g.restore();
  }

  /* Helper: Ornate Glowing Genshin Elemental Vision Brooch for Main Cast */
  function drawElementalVisionBrooch(g, x, y, vision, expr = 'neutral') {
    if (!vision) return;
    const sc = vision.scale || 1;
    const boost = (expr === 'determined' || expr === 'surprised') ? 1.18 : 1.0;

    g.save();
    g.translate(x, y);
    g.scale(sc, sc);

    // 1. Soft radiant elemental Vision aura halo
    drawSoftBokeh(g, 0, 0, 32 * boost, vision.core, 0.44 * Math.min(1.15, boost));
    drawSoftBokeh(g, 0, 0, 18, vision.hi, 0.36);

    // 2. Sculpted Antique-Gold Filigree Wings & Scalloped Medallion Frame
    const goldG = g.createLinearGradient(-20, -18, 20, 18);
    goldG.addColorStop(0, '#fff7cc');
    goldG.addColorStop(0.32, '#edd082');
    goldG.addColorStop(0.68, '#c59238');
    goldG.addColorStop(1, '#7c5216');

    g.fillStyle = goldG;
    g.strokeStyle = '#563410';
    g.lineWidth = 1.25;

    // Twin delicate winged side finials (classic Inazuma/Mondstadt Vision frame!)
    [-1, 1].forEach((s) => {
      g.beginPath();
      g.moveTo(s * 12, -5);
      g.quadraticCurveTo(s * 24, -10, s * 27, -2);
      g.quadraticCurveTo(s * 22, 4, s * 24, 8);
      g.quadraticCurveTo(s * 17, 10, s * 11, 5);
      g.closePath();
      g.fill();
      g.stroke();
    });

    // Top & bottom diamond crest prongs
    g.beginPath();
    g.moveTo(0, -19.5);
    g.lineTo(5.2, -12.5);
    g.lineTo(0, -8.5);
    g.lineTo(-5.2, -12.5);
    g.closePath();
    g.moveTo(0, 19.5);
    g.lineTo(5.2, 12.5);
    g.lineTo(0, 8.5);
    g.lineTo(-5.2, 12.5);
    g.closePath();
    g.fill();
    g.stroke();

    // Circular gilded bezel ring
    g.beginPath();
    g.arc(0, 0, 14.5, 0, TAU);
    g.fill();
    g.stroke();

    // Crisp metallic white-gold specular glint along upper-left bezel rim
    g.strokeStyle = 'rgba(255, 253, 232, 0.88)';
    g.lineWidth = 1.6;
    g.beginPath();
    g.arc(0, 0, 13.0, Math.PI * 0.92, Math.PI * 1.62);
    g.stroke();

    // 3. Faceted Glowing Elemental Gem Core
    const gemG = g.createRadialGradient(-3.5, -3.5, 1.2, 0, 0, 11.2);
    gemG.addColorStop(0, '#ffffff');
    gemG.addColorStop(0.32, vision.hi);
    gemG.addColorStop(0.66, vision.core);
    gemG.addColorStop(1, vision.deep);
    g.fillStyle = gemG;
    g.strokeStyle = rgba(vision.hi, 0.85);
    g.lineWidth = 1.1;
    g.beginPath();
    g.arc(0, 0, 10.6, 0, TAU);
    g.fill();
    g.stroke();

    // 4. Inner Elemental Micro-Emblem Motif
    g.save();
    g.strokeStyle = 'rgba(255, 255, 255, 0.92)';
    g.fillStyle = 'rgba(255, 255, 255, 0.92)';
    g.lineWidth = 1.3;
    if (vision.elem === 'sakura') {
      for (let p = 0; p < 5; p++) {
        const a = (p * TAU) / 5 - Math.PI / 2;
        g.beginPath();
        ell(g, Math.cos(a) * 3.8, Math.sin(a) * 3.8, 2.3, 1.3, a);
        g.fill();
      }
    } else if (vision.elem === 'pyro') {
      g.beginPath();
      g.moveTo(0, -6.5);
      g.quadraticCurveTo(5.2, -0.5, 3.2, 4.8);
      g.quadraticCurveTo(0, 2.2, -3.2, 4.8);
      g.quadraticCurveTo(-5.2, -0.5, 0, -6.5);
      g.closePath();
      g.fill();
    } else if (vision.elem === 'indigo') {
      g.beginPath();
      g.arc(1.2, 0, 5.2, 0.65, Math.PI * 1.85);
      g.quadraticCurveTo(-1.2, 0, 1.2 + Math.cos(0.65) * 5.2, Math.sin(0.65) * 5.2);
      g.closePath();
      g.fill();
    } else if (vision.elem === 'geo') {
      g.beginPath();
      g.moveTo(0, -6.2);
      g.lineTo(5.2, 0);
      g.lineTo(0, 6.2);
      g.lineTo(-5.2, 0);
      g.closePath();
      g.stroke();
      g.beginPath();
      g.arc(0, 0, 2.0, 0, TAU);
      g.fill();
    } else {
      // Cyan-Aether & Emerald Alchemy: radiant 4-point star emblem
      drawFourPointStar(g, 0, 0, 6.6, '#ffffff', 0.96);
    }
    g.restore();

    // 5. Crisp Glass Dome Specular Crescent + Micro Star Sparkle
    g.fillStyle = 'rgba(255, 255, 255, 0.88)';
    g.beginPath();
    ell(g, -3.6, -4.0, 3.2, 1.8, -0.55);
    g.fill();
    drawFourPointStar(g, 5.2, -5.2, 3.4, '#ffffff', 0.90);

    g.restore();
  }

  function applyHeadTilt(g, pose) {
    g.translate(pose.pivotX, pose.pivotY);
    g.rotate(pose.tilt);
    g.translate(-pose.pivotX, -pose.pivotY);
  }

  /* LAYER 1: Character-Tailored Makoto Shinkai / ufotable Atmospheric Backdrop */
  function drawAtmosphericBackdrop(g, cfg, pose, expr) {
    const [cA, cB] = cfg.aura;
    const mood = pose.mood;

    // Deep atmospheric sky/sanctuary base gradient
    const bgG = g.createLinearGradient(0, 0, W * 0.85, H);
    if (mood === 'sakura') {
      bgG.addColorStop(0, '#191433');
      bgG.addColorStop(0.42, '#341e4c');
      bgG.addColorStop(0.78, '#5a2d58');
      bgG.addColorStop(1, '#1d1330');
    } else if (mood === 'forge') {
      bgG.addColorStop(0, '#1a1118');
      bgG.addColorStop(0.45, '#3b1918');
      bgG.addColorStop(0.82, '#692a1a');
      bgG.addColorStop(1, '#1e0e14');
    } else if (mood === 'alchemy') {
      bgG.addColorStop(0, '#0c222a');
      bgG.addColorStop(0.44, '#154046');
      bgG.addColorStop(0.80, '#275356');
      bgG.addColorStop(1, '#0e1e2c');
    } else if (mood === 'moon') {
      bgG.addColorStop(0, '#0b102c');
      bgG.addColorStop(0.45, '#192452');
      bgG.addColorStop(0.82, '#2d3b72');
      bgG.addColorStop(1, '#0e1330');
    } else if (mood === 'temple') {
      bgG.addColorStop(0, '#16162e');
      bgG.addColorStop(0.44, '#2c2444');
      bgG.addColorStop(0.80, '#503b48');
      bgG.addColorStop(1, '#18142b');
    } else {
      // Kaito azure-sakura sky light
      bgG.addColorStop(0, '#0e193b');
      bgG.addColorStop(0.42, '#1a3366');
      bgG.addColorStop(0.76, '#363b6d');
      bgG.addColorStop(1, '#131838');
    }
    g.fillStyle = bgG;
    g.fillRect(0, 0, W, H);

    // Radiant off-center atmospheric key glow behind head & shoulders
    const glowX = mood === 'forge' ? 345 : 238;
    const glowY = mood === 'forge' ? 320 : 215;
    const keyGlow = g.createRadialGradient(glowX, glowY, 18, glowX, glowY, 290);
    keyGlow.addColorStop(0, rgba(cB, expr === 'smile' ? 0.56 : 0.44));
    keyGlow.addColorStop(0.38, rgba(cA, expr === 'determined' ? 0.42 : 0.30));
    keyGlow.addColorStop(0.75, rgba(cA, 0.09));
    keyGlow.addColorStop(1, rgba(cA, 0));
    g.fillStyle = keyGlow;
    g.fillRect(0, 0, W, H);

    // Secondary rim atmosphere glow from upper-left Shinkai light source
    const rimSky = g.createRadialGradient(78, 68, 12, 78, 68, 250);
    rimSky.addColorStop(0, rgba(pose.rimCol, 0.34));
    rimSky.addColorStop(0.55, rgba(cA, 0.12));
    rimSky.addColorStop(1, rgba(cA, 0));
    g.fillStyle = rimSky;
    g.fillRect(0, 0, W, H);

    // Diagonal cinematic volumetric light beams
    g.save();
    for (let i = 0; i < 4; i++) {
      const rx = 50 + i * 112;
      const beamG = g.createLinearGradient(rx, 0, rx + 130, 440);
      beamG.addColorStop(0, rgba(pose.rimCol, 0.11 - i * 0.015));
      beamG.addColorStop(0.55, rgba(cB, 0.06));
      beamG.addColorStop(1, rgba(cB, 0));
      g.fillStyle = beamG;
      g.beginPath();
      g.moveTo(rx - 22, 0);
      g.lineTo(rx + 36, 0);
      g.lineTo(rx + 188, 480);
      g.lineTo(rx + 112, 480);
      g.closePath();
      g.fill();
    }
    g.restore();

    // Character-specific refined celestial / atmospheric motif
    g.save();
    if (mood === 'moon') {
      // Haku: True translucent glowing crescent moon upper-left + silver mist ribbons
      const mx = 98, my = 104;
      drawSoftBokeh(g, mx, my, 82, '#a6d6ff', 0.30);
      drawSoftBokeh(g, mx - 6, my + 4, 42, '#eef8ff', 0.24);
      const moonG = g.createLinearGradient(mx - 30, my - 30, mx + 24, my + 30);
      moonG.addColorStop(0, '#ffffff');
      moonG.addColorStop(0.65, '#d8ecff');
      moonG.addColorStop(1, '#98c4f8');
      g.fillStyle = moonG;
      g.beginPath();
      g.arc(mx, my, 32, 0.52, Math.PI * 1.62, false);
      g.bezierCurveTo(mx - 12, my - 10, mx - 8, my + 20, mx + Math.cos(0.52) * 32, my + Math.sin(0.52) * 32);
      g.closePath();
      g.fill();
      // Soft silver mist sweeps
      for (let m = 0; m < 3; m++) {
        const mg = g.createLinearGradient(0, 320 + m * 75, W, 280 + m * 75);
        mg.addColorStop(0, rgba('#9ec4ff', 0));
        mg.addColorStop(0.5, rgba('#cce6ff', 0.11));
        mg.addColorStop(1, rgba('#9ec4ff', 0));
        g.fillStyle = mg;
        g.beginPath();
        ell(g, 256, 355 + m * 76, 260, 28, -0.08);
        g.fill();
      }
    } else if (mood === 'alchemy') {
      // Sora: Hairline golden alchemical astrolabe rings & star vertices
      g.translate(256, 242);
      g.strokeStyle = rgba('#ffd77a', 0.24);
      g.lineWidth = 1.15;
      g.beginPath();
      g.arc(0, 0, 178, 0, TAU);
      g.stroke();
      g.strokeStyle = rgba('#7efce0', 0.22);
      g.beginPath();
      g.arc(0, 0, 154, 0, TAU);
      g.stroke();
      // Subtle geometric star polygon
      g.strokeStyle = rgba('#ffd77a', 0.16);
      g.beginPath();
      for (let i = 0; i < 6; i++) {
        const a = (i * TAU) / 6 - Math.PI / 6;
        const x = Math.cos(a) * 165, y = Math.sin(a) * 165;
        if (i === 0) g.moveTo(x, y);
        else g.lineTo(x, y);
      }
      g.closePath();
      g.stroke();
      for (let i = 0; i < 6; i++) {
        const a = (i * TAU) / 6;
        drawFourPointStar(g, Math.cos(a) * 178, Math.sin(a) * 178, 7, '#ffe89e', 0.55);
      }
    } else if (mood === 'forge') {
      // Renji: Rising warm ember streaks & hot hearth glow
      const hearth = g.createRadialGradient(380, 520, 16, 360, 490, 260);
      hearth.addColorStop(0, 'rgba(255,146,54,0.46)');
      hearth.addColorStop(0.5, 'rgba(255,86,32,0.18)');
      hearth.addColorStop(1, 'rgba(255,86,32,0)');
      g.fillStyle = hearth;
      g.fillRect(0, 0, W, H);
      const sparks = [
        [82, 460, 4.2], [116, 355, 2.8], [76, 232, 3.2], [430, 412, 4.5],
        [456, 290, 3.0], [398, 174, 2.6], [148, 128, 2.4], [362, 118, 3.4], [442, 510, 5.0]
      ];
      sparks.forEach(([sx, sy, sr]) => {
        drawSoftBokeh(g, sx, sy, sr * 5.2, '#ff9838', 0.34);
        g.fillStyle = '#fff2c2';
        g.beginPath();
        ell(g, sx, sy, sr * 0.7, sr * 1.4, 0.32);
        g.fill();
      });
    } else {
      // Hairline sacred temple / Aether filigree arcs (ultra-delicate, movie-grade)
      g.translate(256, 240);
      g.strokeStyle = rgba(cB, 0.24);
      g.lineWidth = 1.1;
      g.beginPath();
      g.arc(0, 0, 176, -Math.PI * 0.85, Math.PI * 0.35);
      g.stroke();
      g.strokeStyle = rgba(cA, 0.20);
      g.beginPath();
      g.arc(0, 0, 160, Math.PI * 0.15, Math.PI * 1.42);
      g.stroke();
      for (let i = 0; i < 8; i++) {
        const a = (i * TAU) / 8 + 0.22;
        if (i % 2 === 0) drawFourPointStar(g, Math.cos(a) * 176, Math.sin(a) * 176, 6.5, cB, 0.48);
      }
    }
    g.restore();

    // Dreamy Genshin Impact elemental constellation & celestial astrolabe behind bust
    drawGenshinConstellation(g, cfg, pose);

    // Dreamy layered out-of-focus anime bokeh orbs
    const bokehSeeds = [
      [74, 146, 38, cA, 0.24], [436, 122, 46, cB, 0.22], [448, 286, 32, cA, 0.22],
      [62, 336, 44, cB, 0.20], [134, 72, 26, '#ffffff', 0.18], [394, 412, 48, cA, 0.20],
      [96, 466, 34, cB, 0.20], [362, 74, 22, pose.rimCol, 0.24], [256, 98, 52, '#f4e4bc', 0.12]
    ];
    bokehSeeds.forEach(([bx, by, br, bc, ba]) => drawSoftBokeh(g, bx, by, br, bc, ba));

    // Soft distant background sakura petals for sakura/aether/temple themes
    if (mood === 'sakura' || mood === 'aether' || mood === 'temple') {
      const bgPetals = [
        [76, 118, 13, 0.65, 0.45], [428, 168, 11, -0.52, 0.42],
        [68, 282, 10, 1.15, 0.36], [442, 344, 14, -0.82, 0.40],
        [384, 92, 9, 0.34, 0.38]
      ];
      bgPetals.forEach(([px, py, ps, pr, pa]) => {
        drawSakuraPetal(
          g, px, py, ps, pr,
          mood === 'temple' ? '#fff4d4' : '#fff0f6',
          mood === 'temple' ? '#ffd288' : '#ffa6ce',
          pa
        );
      });
    }

    // Expression-reactive background mood accent
    if (expr === 'determined') {
      g.save();
      for (let i = 0; i < 8; i++) {
        const sx = 36 + i * 64;
        const sg = g.createLinearGradient(sx, 580, sx + 48, 220);
        sg.addColorStop(0, rgba(cA, 0.32));
        sg.addColorStop(0.6, rgba(cB, 0.16));
        sg.addColorStop(1, rgba(cB, 0));
        g.strokeStyle = sg;
        g.lineWidth = 2.4 - (i % 2) * 0.8;
        g.beginPath();
        g.moveTo(sx, 590);
        g.lineTo(sx + 44, 230 + (i % 3) * 48);
        g.stroke();
      }
      g.restore();
    } else if (expr === 'sad') {
      const sadVeil = g.createLinearGradient(0, 0, 0, H);
      sadVeil.addColorStop(0, 'rgba(18,28,68,0.34)');
      sadVeil.addColorStop(1, 'rgba(12,18,46,0.18)');
      g.fillStyle = sadVeil;
      g.fillRect(0, 0, W, H);
    } else if (expr === 'surprised') {
      g.save();
      g.translate(256, 240);
      for (let i = 0; i < 12; i++) {
        const a = (i * TAU) / 12 + 0.14;
        g.strokeStyle = rgba(pose.rimCol, 0.24);
        g.lineWidth = 1.6;
        g.beginPath();
        g.moveTo(Math.cos(a) * 145, Math.sin(a) * 145);
        g.lineTo(Math.cos(a) * 230, Math.sin(a) * 230);
        g.stroke();
      }
      g.restore();
    }
  }

  /* LAYER 2: Signature Rear Props & Volumetric Flowing Back Hair */
  function drawBackHairAndProps(g, cfg, pose, expr) {
    const hs = cfg.hairStyle;

    // 2A. Signature Rear Storytelling Props (soft tonal depth, behind shoulders & hair)
    if (cfg.outfit === 'samurai') {
      // Haku's gleaming moonlit Nodachi katana hilt & filigree silver tsuba
      g.save();
      g.translate(374, 344);
      g.rotate(0.42);
      const hiltG = g.createLinearGradient(-14, -185, 14, -30);
      hiltG.addColorStop(0, '#2a2e52');
      hiltG.addColorStop(0.5, '#191c36');
      hiltG.addColorStop(1, '#121428');
      g.fillStyle = hiltG;
      g.strokeStyle = '#9db4e8';
      g.lineWidth = 1.6;
      g.beginPath();
      rrect(g, -11, -188, 22, 152, 5);
      g.fill();
      g.stroke();
      // Woven violet-silver diamond tsuka-ito wrap
      for (let i = 0; i < 6; i++) {
        const dy = -168 + i * 22;
        g.fillStyle = i % 2 === 0 ? '#9082f8' : '#b8c8ff';
        g.beginPath();
        g.moveTo(0, dy - 7);
        g.lineTo(7, dy);
        g.lineTo(0, dy + 7);
        g.lineTo(-7, dy);
        g.closePath();
        g.fill();
      }
      // Sculpted metallic silver tsuba guard
      const tsubaG = g.createLinearGradient(-34, -34, 34, -22);
      tsubaG.addColorStop(0, '#ffffff');
      tsubaG.addColorStop(0.5, '#c6d6f6');
      tsubaG.addColorStop(1, '#586a9c');
      g.fillStyle = tsubaG;
      g.strokeStyle = '#3c4972';
      g.lineWidth = 1.6;
      g.beginPath();
      ell(g, 0, -32, 34, 9.5);
      g.fill();
      g.stroke();
      g.restore();
    } else if (cfg.outfit === 'smith') {
      // Renji's forge-lit war hammer resting across right shoulder
      g.save();
      g.translate(394, 318);
      g.rotate(0.34);
      const haftG = g.createLinearGradient(-10, 0, 10, 0);
      haftG.addColorStop(0, '#784830');
      haftG.addColorStop(0.5, '#522e1e');
      haftG.addColorStop(1, '#341c14');
      g.fillStyle = haftG;
      g.strokeStyle = '#241414';
      g.lineWidth = 1.6;
      g.beginPath();
      rrect(g, -9, -86, 18, 240, 4);
      g.fill();
      g.stroke();

      const headG = g.createLinearGradient(-56, -138, 56, -68);
      headG.addColorStop(0, '#6e758d');
      headG.addColorStop(0.45, '#3b3f52');
      headG.addColorStop(0.78, '#262432');
      headG.addColorStop(1, '#ff8e3c');
      g.fillStyle = headG;
      g.strokeStyle = '#281e28';
      g.lineWidth = 1.8;
      g.beginPath();
      rrect(g, -54, -134, 108, 64, 9);
      g.fill();
      g.stroke();
      // Chamfer steel sheen + glowing forge edge
      g.strokeStyle = 'rgba(255,212,138,0.65)';
      g.lineWidth = 2.0;
      g.beginPath();
      g.moveTo(46, -124);
      g.lineTo(46, -78);
      g.stroke();
      g.restore();
    } else if (cfg.outfit === 'miko') {
      // Ayaka's refined sacred Gohei purification wand & softly shaded shide streamers
      g.save();
      g.translate(402, 358);
      g.rotate(0.22);
      const stickG = g.createLinearGradient(-6, 0, 6, 0);
      stickG.addColorStop(0, '#d89b68');
      stickG.addColorStop(0.55, '#a86a42');
      stickG.addColorStop(1, '#6c3e2a');
      g.fillStyle = stickG;
      g.strokeStyle = '#4e282c';
      g.lineWidth = 1.4;
      g.beginPath();
      rrect(g, -5.5, -132, 11, 245, 3);
      g.fill();
      g.stroke();
      // Gold finial ornament
      const finG = g.createRadialGradient(-3, -138, 2, 0, -136, 12);
      finG.addColorStop(0, '#fff8d4');
      finG.addColorStop(0.6, '#ffd272');
      finG.addColorStop(1, '#b87a2e');
      g.fillStyle = finG;
      g.beginPath();
      g.arc(0, -136, 10.5, 0, TAU);
      g.fill();
      g.stroke();
      // Gracefully folded ivory-white shide paper with delicate lavender cel-shading
      [-1, 1].forEach((s) => {
        for (let k = 0; k < 3; k++) {
          const oy = -118 + k * 36;
          const ox = s * (16 + k * 8);
          const shG = g.createLinearGradient(0, oy, ox + s * 18, oy + 32);
          shG.addColorStop(0, '#ffffff');
          shG.addColorStop(0.68, '#f0effa');
          shG.addColorStop(1, '#cfd2ea');
          g.fillStyle = shG;
          g.strokeStyle = 'rgba(130, 88, 128, 0.52)';
          g.lineWidth = 1.2;
          g.beginPath();
          g.moveTo(s * 5, oy);
          g.lineTo(ox + s * 22, oy + 12);
          g.lineTo(ox + s * 8, oy + 34);
          g.lineTo(s * 5, oy + 24);
          g.closePath();
          g.fill();
          g.stroke();
        }
      });
      g.restore();
    } else if (cfg.outfit === 'elder') {
      // Elder Genkei's carved golden Dragon-Head Staff cradling glowing Aether jewel
      g.save();
      g.translate(402, 344);
      g.rotate(0.13);
      const stG = g.createLinearGradient(-8, 0, 8, 0);
      stG.addColorStop(0, '#8a5638');
      stG.addColorStop(1, '#4c2c1c');
      g.fillStyle = stG;
      g.strokeStyle = '#36201a';
      g.lineWidth = 1.5;
      g.beginPath();
      rrect(g, -7, -92, 14, 260, 4);
      g.fill();
      g.stroke();

      const crG = g.createLinearGradient(-26, -138, 26, -84);
      crG.addColorStop(0, '#fff2b6');
      crG.addColorStop(0.5, '#e8b44c');
      crG.addColorStop(1, '#9c6622');
      g.fillStyle = crG;
      g.strokeStyle = '#5c3c18';
      g.lineWidth = 1.5;
      g.beginPath();
      g.arc(0, -112, 28, 0.35, Math.PI * 1.85);
      g.lineTo(13, -104);
      g.arc(0, -112, 14, Math.PI * 1.8, 0.35, true);
      g.closePath();
      g.fill();
      g.stroke();

      drawSoftBokeh(g, 0, -112, 26, '#7ceeff', 0.45);
      const orbG = g.createRadialGradient(-3, -115, 1, 0, -112, 9.5);
      orbG.addColorStop(0, '#ffffff');
      orbG.addColorStop(0.5, '#72f0ff');
      orbG.addColorStop(1, '#2a88c8');
      g.fillStyle = orbG;
      g.beginPath();
      g.arc(0, -112, 9.5, 0, TAU);
      g.fill();
      g.restore();
    } else if (cfg.outfit === 'guard') {
      // Takeshi's lacquered crimson-tasseled Yari spear
      g.save();
      g.translate(402, 338);
      g.rotate(0.18);
      g.fillStyle = '#583226';
      g.strokeStyle = '#28161a';
      g.lineWidth = 1.5;
      g.fillRect(-6, -112, 12, 275);
      const blG = g.createLinearGradient(-12, -184, 12, -112);
      blG.addColorStop(0, '#ffffff');
      blG.addColorStop(0.5, '#d6e2f6');
      blG.addColorStop(1, '#7e8eb0');
      g.fillStyle = blG;
      g.beginPath();
      g.moveTo(0, -184);
      g.lineTo(12, -112);
      g.lineTo(-12, -112);
      g.closePath();
      g.fill();
      g.stroke();
      g.fillStyle = '#d42c44';
      g.beginPath();
      g.moveTo(-6, -108);
      g.bezierCurveTo(-38, -94, -36, -64, -22, -48);
      g.quadraticCurveTo(-8, -68, 6, -106);
      g.closePath();
      g.fill();
      g.restore();
    }

    // 2B. Flowing Volumetric Back Hair (tilted cleanly with head!)
    g.save();
    applyHeadTilt(g, pose);

    const hGrad = g.createLinearGradient(pose.cx - 40, 100, pose.cx + 40, 560);
    hGrad.addColorStop(0, cfg.hairMid);
    hGrad.addColorStop(0.38, cfg.hair);
    hGrad.addColorStop(0.84, pose.hairDeep);
    hGrad.addColorStop(1, pose.hairTip);

    if (hs === 'hime') {
      // Ayaka: Lush unified silky cascading midnight-indigo hair gently swept by breeze
      g.save();
      g.beginPath();
      g.moveTo(150, 186);
      g.bezierCurveTo(106, 294, 88, 434, 96, 604);
      g.lineTo(422, 604);
      g.bezierCurveTo(430, 452, 404, 298, 360, 184);
      g.bezierCurveTo(328, 94, 184, 94, 150, 186);
      g.closePath();
      g.fillStyle = hGrad;
      g.fill();

      // Internal silky combed hair depth ridges & violet-sakura rim clipped to back hair
      g.save();
      g.clip();
      for (let i = 0; i < 8; i++) {
        const sx = 118 + i * 42;
        g.strokeStyle = i % 2 === 0 ? rgba(cfg.hairHi, 0.14) : rgba('#070512', 0.34);
        g.lineWidth = i % 2 === 0 ? 8 : 18;
        g.beginPath();
        g.moveTo(sx, 140);
        g.bezierCurveTo(sx - 18, 320, sx + 14, 460, sx - 6, 606);
        g.stroke();
      }
      g.strokeStyle = rgba(pose.rimCol, 0.44);
      g.lineWidth = 6.5;
      g.beginPath();
      g.moveTo(154, 186);
      g.bezierCurveTo(112, 294, 94, 434, 102, 602);
      g.stroke();
      g.restore();

      g.strokeStyle = rgba(pose.hairInk, 0.78);
      g.lineWidth = 1.5;
      g.stroke();
      g.restore();
    } else if (hs === 'twintail') {
      // Sora: Fluffy, lush, wavy golden-honey twin-tails with graceful inward curled ends!
      const drawLushTwintail = (s) => {
        const rx = 256 + s * 90;
        const ry = 186;
        const tg = g.createLinearGradient(rx, 165, rx + s * 45, 515);
        tg.addColorStop(0, '#ffe696');
        tg.addColorStop(0.32, cfg.hairMid);
        tg.addColorStop(0.72, cfg.hair);
        tg.addColorStop(1, '#c87e24');

        g.save();
        g.beginPath();
        g.moveTo(rx, ry);
        g.bezierCurveTo(rx + s * 68, ry + 12, rx + s * 98, ry + 116, rx + s * 86, ry + 224);
        g.bezierCurveTo(rx + s * 76, ry + 286, rx + s * 44, ry + 324, rx + s * 22, ry + 340);
        g.bezierCurveTo(rx + s * 42, ry + 286, rx + s * 34, ry + 234, rx + s * 22, ry + 186);
        g.bezierCurveTo(rx + s * 10, ry + 132, rx + s * 6, ry + 66, rx - s * 12, ry + 28);
        g.closePath();
        g.fillStyle = tg;
        g.fill();

        // Soft internal curl shading & golden gloss ribbon
        g.save();
        g.clip();
        g.strokeStyle = rgba(pose.hairDeep, 0.32);
        g.lineWidth = 14;
        g.beginPath();
        g.moveTo(rx + s * 16, ry + 24);
        g.bezierCurveTo(rx + s * 46, ry + 110, rx + s * 56, ry + 218, rx + s * 36, ry + 312);
        g.stroke();
        g.strokeStyle = 'rgba(255, 250, 220, 0.45)';
        g.lineWidth = 6;
        g.beginPath();
        g.moveTo(rx + s * 34, ry + 36);
        g.bezierCurveTo(rx + s * 72, ry + 106, rx + s * 78, ry + 190, rx + s * 58, ry + 266);
        g.stroke();
        g.restore();

        g.strokeStyle = rgba(pose.hairInk, 0.72);
        g.lineWidth = 1.4;
        g.stroke();
        g.restore();

        // Delicate loose curl accent
        drawHairLock(g, [rx + s * 44, ry + 168], [rx + s * 88, ry + 232], [rx + s * 90, ry + 282], [rx + s * 64, ry + 324], 16, 12, 0, {
          fill: tg, shade: rgba(pose.hairDeep, 0.25), ink: rgba(pose.hairInk, 0.65), lw: 1.1
        });

        // Sculpted rose-pink silk ribbon tie
        g.save();
        g.translate(rx + s * 4, ry + 6);
        g.rotate(s * 0.42);
        const rbG = g.createLinearGradient(-24, -12, 24, 12);
        rbG.addColorStop(0, '#ffa4c8');
        rbG.addColorStop(0.55, '#e8528a');
        rbG.addColorStop(1, '#a62658');
        g.fillStyle = rbG;
        g.strokeStyle = '#681a3a';
        g.lineWidth = 1.3;
        g.beginPath();
        ell(g, -15, 0, 17, 10, -0.18);
        ell(g, 15, 0, 17, 10, 0.18);
        g.fill();
        g.stroke();
        g.fillStyle = '#ffe082';
        g.beginPath();
        g.arc(0, 0, 6, 0, TAU);
        g.fill();
        g.restore();
      };
      drawLushTwintail(-1);
      drawLushTwintail(1);
      // Soft rounded hair base hugging back of head behind neck
      g.fillStyle = hGrad;
      g.beginPath();
      ell(g, 256, 232, 92, 98);
      g.fill();
    } else if (hs === 'wolftail') {
      // Haku: Sleek silver bishounen back dome + refined nape layers + ONE graceful low samurai ponytail!
      const sg = g.createLinearGradient(160, 140, 390, 540);
      sg.addColorStop(0, '#ffffff');
      sg.addColorStop(0.45, cfg.hairMid);
      sg.addColorStop(0.84, '#9eaed4');
      sg.addColorStop(1, '#7a8ab8');

      // Cohesive rounded back hair base hugging skull & nape cleanly
      g.beginPath();
      g.moveTo(160, 206);
      g.bezierCurveTo(150, 276, 156, 336, 178, 374);
      g.quadraticCurveTo(212, 356, 256, 358);
      g.quadraticCurveTo(302, 356, 336, 374);
      g.bezierCurveTo(356, 336, 360, 276, 352, 206);
      g.bezierCurveTo(334, 118, 178, 118, 160, 206);
      g.closePath();
      g.fillStyle = sg;
      g.fill();
      g.strokeStyle = rgba(pose.hairInk, 0.68);
      g.lineWidth = 1.4;
      g.stroke();

      // Graceful low swept samurai wolf-tail trailing behind right shoulder!
      drawHairLock(g, [284, 294], [352, 368], [386, 444], [408, 536], 62, 54, 0, {
        fill: sg, shade: rgba('#6070a2', 0.36), hi: rgba('#ffffff', 0.65), ink: rgba(pose.hairInk, 0.72), lw: 1.35
      });
      drawHairLock(g, [294, 312], [362, 394], [402, 456], [428, 502], 24, 16, 0, {
        fill: sg, shade: rgba('#6070a2', 0.28), ink: rgba(pose.hairInk, 0.65), lw: 1.15
      });
    } else if (hs === 'elder') {
      // Elder Genkei: Flowing ceremonial silver mane + dignified high topknot
      const eg = g.createLinearGradient(256, 76, 256, 540);
      eg.addColorStop(0, '#ffffff');
      eg.addColorStop(0.5, cfg.hairMid);
      eg.addColorStop(1, '#9ca8c6');
      g.fillStyle = eg;
      g.strokeStyle = rgba(pose.hairInk, 0.72);
      g.lineWidth = 1.4;
      g.beginPath();
      ell(g, 254, 92, 30, 24, -0.06);
      g.fill();
      g.stroke();
      g.fillStyle = '#e8b64c';
      g.strokeStyle = '#6c4618';
      g.lineWidth = 1.3;
      g.beginPath();
      rrect(g, 228, 98, 52, 11, 4);
      g.fill();
      g.stroke();

      // Soft curved flowing silver mane draping smoothly behind shoulders
      g.beginPath();
      g.moveTo(158, 198);
      g.bezierCurveTo(132, 302, 132, 420, 146, 546);
      g.lineTo(368, 546);
      g.bezierCurveTo(382, 420, 380, 302, 354, 198);
      g.bezierCurveTo(324, 116, 188, 116, 158, 198);
      g.closePath();
      g.fillStyle = eg;
      g.fill();
      g.strokeStyle = rgba(pose.hairInk, 0.68);
      g.lineWidth = 1.4;
      g.stroke();
    } else if (hs === 'braid') {
      // Hana: Soft lavender-plum flowing back waves
      g.beginPath();
      g.moveTo(154, 196);
      g.bezierCurveTo(124, 306, 126, 434, 146, 558);
      g.lineTo(368, 558);
      g.bezierCurveTo(388, 434, 388, 306, 358, 196);
      g.bezierCurveTo(326, 112, 186, 112, 154, 196);
      g.closePath();
      g.fillStyle = hGrad;
      g.fill();
      g.strokeStyle = rgba(pose.hairInk, 0.74);
      g.lineWidth = 1.5;
      g.stroke();
    } else if (hs === 'bun') {
      // Mei: Soft rounded warm chestnut bob hugging nape cleanly
      g.beginPath();
      g.moveTo(158, 196);
      g.bezierCurveTo(140, 278, 146, 344, 180, 378);
      g.quadraticCurveTo(256, 392, 332, 378);
      g.bezierCurveTo(366, 344, 372, 278, 354, 196);
      g.bezierCurveTo(328, 112, 184, 112, 158, 196);
      g.closePath();
      g.fillStyle = hGrad;
      g.fill();
      g.strokeStyle = rgba(pose.hairInk, 0.74);
      g.lineWidth = 1.4;
      g.stroke();
    } else if (hs === 'smith') {
      // Renji: Fluttering crimson hachimaki ribbon tails + clean short rugged nape hair (NO tentacles!)
      const tailG = g.createLinearGradient(110, 176, 62, 326);
      tailG.addColorStop(0, '#c82b3a');
      tailG.addColorStop(1, '#781420');
      drawHairLock(g, [146, 178], [108, 224], [88, 272], [74, 328], 18, 20, 7, {
        fill: tailG, shade: 'rgba(64,10,18,0.35)', ink: '#52101a', lw: 1.25
      });
      drawHairLock(g, [152, 184], [124, 238], [114, 286], [110, 336], 15, 16, 5, {
        fill: tailG, shade: 'rgba(64,10,18,0.35)', ink: '#52101a', lw: 1.15
      });
      g.beginPath();
      g.moveTo(160, 198);
      g.bezierCurveTo(154, 266, 162, 324, 188, 360);
      g.lineTo(328, 360);
      g.bezierCurveTo(352, 324, 358, 266, 352, 198);
      g.closePath();
      g.fillStyle = hGrad;
      g.fill();
    } else {
      // Kaito & Short-Haired Cast: Sleek Cohesive Layered Shonen Nape Silhouette (hugging collar cleanly!)
      g.save();
      g.beginPath();
      g.moveTo(156, 196);
      g.bezierCurveTo(148, 262, 152, 314, 168, 352);
      g.lineTo(186, 342);
      g.lineTo(192, 364);
      g.quadraticCurveTo(256, 372, 320, 364);
      g.lineTo(326, 342);
      g.lineTo(344, 352);
      g.bezierCurveTo(360, 314, 364, 262, 356, 196);
      g.bezierCurveTo(334, 112, 178, 112, 156, 196);
      g.closePath();
      g.fillStyle = hGrad;
      g.fill();
      g.strokeStyle = rgba(pose.hairInk, 0.76);
      g.lineWidth = 1.4;
      g.stroke();
      g.restore();
    }
    g.restore();
  }

  /* LAYER 3: Sculpted 3/4 Neck, Collarbone, Chin Cast AO & Layered Cel-Shaded Outfits */
  function drawNeckShouldersAndOutfit(g, cfg, pose, expr) {
    const cx = pose.cx;
    const nw = pose.neckW;
    const shL = pose.shW * (1 + pose.turn * 0.14); // near (left) shoulder fuller
    const shR = pose.shW * (1 - pose.turn * 0.14); // far (right) shoulder gracefully receded
    const neckTop = 318;
    const neckBot = 398;
    const neckX = cx - pose.turn * 5;

    // 3A. Contoured Anatomical Anime Neck & Graceful Trapezius Slope
    const neckG = g.createLinearGradient(neckX - nw * 1.4, neckTop, neckX + nw * 1.6, neckBot);
    neckG.addColorStop(0, pose.skinLight);
    neckG.addColorStop(0.55, pose.skinMid);
    neckG.addColorStop(1, pose.skinShade);

    g.save();
    g.beginPath();
    g.moveTo(neckX - nw * 0.96, neckTop);
    g.bezierCurveTo(neckX - nw * 0.92, 352, neckX - nw * 1.32, 372, neckX - nw * 2.55, neckBot + 24);
    g.lineTo(neckX + nw * 2.45, neckBot + 24);
    g.bezierCurveTo(neckX + nw * 1.28, 372, neckX + nw * 0.90, 352, neckX + nw * 0.96, neckTop);
    g.closePath();
    g.fillStyle = neckG;
    g.fill();

    // Soft warm peach-coral Genshin subsurface shadow-edge tint under chin & along neck!
    g.save();
    g.clip();
    const chinSSS = g.createRadialGradient(pose.fx, 340, 14, pose.fx, 352, nw * 2.45);
    chinSSS.addColorStop(0, rgba(pose.skinSSS, 0.56));
    chinSSS.addColorStop(0.55, rgba(pose.skinSSS, 0.34));
    chinSSS.addColorStop(1, rgba(pose.skinSSS, 0));
    g.fillStyle = chinSSS;
    g.beginPath();
    ell(g, pose.fx - 2, 349, nw * 1.65, 42, 0.05);
    g.fill();

    const chinAO = g.createRadialGradient(pose.fx, 334, 10, pose.fx, 346, nw * 2.15);
    chinAO.addColorStop(0, rgba(pose.skinDeep, 0.72));
    chinAO.addColorStop(0.52, rgba(pose.skinSSS, 0.42));
    chinAO.addColorStop(0.78, rgba(pose.skinShade, 0.32));
    chinAO.addColorStop(1, rgba(pose.skinShade, 0));
    g.fillStyle = chinAO;
    g.beginPath();
    ell(g, pose.fx - 2, 342, nw * 1.45, 36, 0.05);
    g.fill();

    // Soft far-side neck shadow + warm peach-coral subsurface terminator band
    const sideShade = g.createLinearGradient(neckX - nw * 0.1, 334, neckX + nw * 1.3, 384);
    sideShade.addColorStop(0, rgba(pose.skinSSS, 0));
    sideShade.addColorStop(0.45, rgba(pose.skinSSS, 0.34));
    sideShade.addColorStop(1, rgba(pose.skinDeep, 0.34));
    g.fillStyle = sideShade;
    g.fillRect(neckX - nw * 2.6, neckTop, nw * 5.2, 110);

    // Subtle sternocleidomastoid tendon & delicate collarbone lines
    g.strokeStyle = rgba(pose.skinDeep, 0.36);
    g.lineWidth = 1.5;
    g.lineCap = 'round';
    g.beginPath();
    g.moveTo(neckX - nw * 0.52, 350);
    g.quadraticCurveTo(neckX - nw * 0.25, 368, neckX - 4, 382);
    g.moveTo(neckX + nw * 0.44, 352);
    g.quadraticCurveTo(neckX + nw * 0.22, 369, neckX + 5, 381);
    g.stroke();

    g.strokeStyle = rgba(pose.skinInk, 0.42);
    g.lineWidth = pose.isBroad ? 2.0 : 1.3;
    g.beginPath();
    g.moveTo(neckX - 9, 388);
    g.quadraticCurveTo(neckX - nw * 1.15, 382, neckX - nw * 1.9, 390);
    g.moveTo(neckX + 9, 388);
    g.quadraticCurveTo(neckX + nw * 1.05, 383, neckX + nw * 1.8, 391);
    g.stroke();
    g.restore();

    // Delicate colored ink along outer neck sides ONLY
    g.strokeStyle = rgba(pose.skinInk, 0.62);
    g.lineWidth = 1.45;
    g.lineCap = 'round';
    g.beginPath();
    g.moveTo(neckX - nw * 0.94, neckTop + 12);
    g.bezierCurveTo(neckX - nw * 0.90, 352, neckX - nw * 1.18, 368, neckX - nw * 1.85, 382);
    g.moveTo(neckX + nw * 0.94, neckTop + 12);
    g.bezierCurveTo(neckX + nw * 0.88, 352, neckX + nw * 1.12, 368, neckX + nw * 1.75, 382);
    g.stroke();
    g.restore();

    // Shift entire torso/outfits cleanly upward by -30px for ideal anime head-to-shoulder proportion!
    g.save();
    g.translate(0, -30);

    // 3B. Base 3/4 Sloped Shoulders Silhouette Path Builder (curved neckline -> ZERO horizontal bar across neck!)
    const traceTorso = () => {
      g.beginPath();
      g.moveTo(neckX - nw * 1.32, 396);
      g.bezierCurveTo(cx - shL * 0.50, 400, cx - shL * 0.92, 424, cx - shL, 474);
      g.bezierCurveTo(cx - shL - 18, 524, cx - shL - 22, 578, cx - shL - 28, H + 42);
      g.lineTo(cx + shR + 26, H + 42);
      g.bezierCurveTo(cx + shR + 20, 578, cx + shR + 14, 524, cx + shR, 472);
      g.bezierCurveTo(cx + shR * 0.90, 426, cx + shR * 0.48, 402, neckX + nw * 1.24, 398);
      g.quadraticCurveTo(neckX, 424, neckX - nw * 1.32, 396);
      g.closePath();
    };

    const clothInk = mixHex(cfg.coat, '#140c24', 0.62);

    // 3C. Tailored High-Detail Anime Costumes
    if (cfg.outfit === 'miko') {
      // AYAKA: Ivory Silk Kosode + Cool Lavender-Blue Cel Folds + Crimson Collar + Gold Obi + Pleated Hakama
      const kosodeG = g.createLinearGradient(cx - shL, 398, cx + shR, 600);
      kosodeG.addColorStop(0, '#fffcff');
      kosodeG.addColorStop(0.45, '#f6f4fc');
      kosodeG.addColorStop(0.82, '#dfe0f2');
      kosodeG.addColorStop(1, '#c4c7e4');

      traceTorso();
      g.fillStyle = kosodeG;
      g.fill();

      // Sculpted cool-lavender cel-shaded kimono drapery folds clipped inside kosode
      g.save();
      traceTorso();
      g.clip();
      g.fillStyle = 'rgba(176, 178, 224, 0.34)';
      g.beginPath();
      g.moveTo(cx - shL + 6, 442);
      g.quadraticCurveTo(cx - shL * 0.56, 488, cx - shL * 0.34, 540);
      g.lineTo(cx - shL - 16, 562);
      g.closePath();
      g.fill();
      g.beginPath();
      g.moveTo(cx + shR - 10, 440);
      g.quadraticCurveTo(cx + shR * 0.52, 492, cx + shR * 0.32, 542);
      g.lineTo(cx + shR + 18, 558);
      g.closePath();
      g.fill();

      // Delicate sakura-gold woven shoulder pattern accents
      g.strokeStyle = 'rgba(222, 166, 198, 0.32)';
      g.lineWidth = 1.4;
      [-1, 1].forEach((s) => {
        drawSakuraPetal(g, cx + s * 96, 488, 9, s * 0.5, '#ffd8ec', '#e690b8', 0.32);
        drawSakuraPetal(g, cx + s * 84, 502, 7, s * -0.4, '#fff2d0', '#e6b868', 0.28);
      });
      g.restore();

      traceTorso();
      g.strokeStyle = 'rgba(98, 94, 136, 0.72)';
      g.lineWidth = 1.8;
      g.stroke();

      // Exposed dainty collarbone V-neck skin
      g.save();
      g.beginPath();
      g.moveTo(neckX - 34, 396);
      g.quadraticCurveTo(neckX + 4, 464, neckX + 34, 398);
      g.closePath();
      g.fillStyle = neckG;
      g.fill();
      g.restore();

      // Layered Crimson Inner Kimono Collar (Juban Eri) + Gold Piping + Crisp White Outer Eri (left over right!)
      const drawCollarBand = (pts, grad, strokeC, lw = 1.5) => {
        g.beginPath();
        g.moveTo(pts[0][0], pts[0][1]);
        for (let i = 1; i < pts.length; i++) g.lineTo(pts[i][0], pts[i][1]);
        g.closePath();
        g.fillStyle = grad;
        g.fill();
        g.strokeStyle = strokeC;
        g.lineWidth = lw;
        g.stroke();
      };
      const crimG = g.createLinearGradient(cx - 40, 398, cx + 40, 515);
      crimG.addColorStop(0, '#ec3b5a');
      crimG.addColorStop(0.6, '#c41d3d');
      crimG.addColorStop(1, '#84102a');
      const whiteColG = g.createLinearGradient(cx - 50, 398, cx + 50, 526);
      whiteColG.addColorStop(0, '#ffffff');
      whiteColG.addColorStop(0.65, '#f2f1fa');
      whiteColG.addColorStop(1, '#cfd2ea');

      // Right side (underneath)
      drawCollarBand([[neckX + 32, 396], [neckX + 49, 403], [neckX - 10, 506], [neckX - 24, 494]], crimG, '#681226', 1.4);
      drawCollarBand([[neckX + 46, 402], [neckX + 68, 412], [neckX - 4, 524], [neckX - 18, 512]], whiteColG, '#7e80ab', 1.4);
      // Left side (overlapping on top — authentic kimono styling!)
      drawCollarBand([[neckX - 34, 395], [neckX - 51, 403], [neckX + 12, 508], [neckX + 24, 496]], crimG, '#681226', 1.4);
      drawCollarBand([[neckX - 48, 401], [neckX - 71, 412], [neckX + 6, 526], [neckX + 19, 514]], whiteColG, '#7e80ab', 1.4);

      // Subtle gold embroidered trim along inner crimson collar
      g.strokeStyle = 'rgba(255, 220, 134, 0.78)';
      g.lineWidth = 1.4;
      g.beginPath();
      g.moveTo(neckX - 37, 399);
      g.lineTo(neckX + 14, 498);
      g.moveTo(neckX + 35, 400);
      g.lineTo(neckX - 8, 488);
      g.stroke();

      // Rich Pleated Deep-Crimson Hakama & Gold Brocade Obi Waistband
      const hakG = g.createLinearGradient(cx - 100, 524, cx + 100, 640);
      hakG.addColorStop(0, '#da2849');
      hakG.addColorStop(0.55, '#ad1836');
      hakG.addColorStop(1, '#6c0d24');
      g.beginPath();
      g.moveTo(cx - 108, 534);
      g.quadraticCurveTo(cx, 524, cx + 106, 534);
      g.lineTo(cx + 128, H + 42);
      g.lineTo(cx - 130, H + 42);
      g.closePath();
      g.fillStyle = hakG;
      g.fill();

      // Sculpted vertical hakama pleats (cel light + deep shadow)
      g.save();
      g.clip();
      for (let i = -3; i <= 3; i++) {
        const px = cx + i * 32;
        g.fillStyle = 'rgba(72, 6, 22, 0.42)';
        g.beginPath();
        g.moveTo(px - 6, 530);
        g.lineTo(px + 2, 530);
        g.lineTo(px + 8 + i * 2, H + 4);
        g.lineTo(px - 4 + i * 2, H + 4);
        g.closePath();
        g.fill();
        g.strokeStyle = 'rgba(255, 140, 168, 0.25)';
        g.lineWidth = 1.5;
        g.beginPath();
        g.moveTo(px + 3, 532);
        g.lineTo(px + 9 + i * 2, H + 4);
        g.stroke();
      }
      g.restore();
      g.strokeStyle = '#5c0e22';
      g.lineWidth = 1.6;
      g.stroke();

      // Gold Brocade Obi Ribbon Band with subtle diamond weave
      const obiG = g.createLinearGradient(cx - 100, 520, cx + 100, 540);
      obiG.addColorStop(0, '#ffe69e');
      obiG.addColorStop(0.5, '#e8b44c');
      obiG.addColorStop(1, '#b87e28');
      g.fillStyle = obiG;
      g.strokeStyle = '#6c4218';
      g.lineWidth = 1.4;
      g.beginPath();
      rrect(g, cx - 102, 524, 204, 15, 4);
      g.fill();
      g.stroke();
      // Woven diamond filigree
      g.strokeStyle = 'rgba(255, 248, 214, 0.65)';
      g.lineWidth = 1.0;
      for (let i = -4; i <= 4; i++) {
        const dx = cx + i * 20;
        g.beginPath();
        g.moveTo(dx, 526);
        g.lineTo(dx + 6, 531.5);
        g.lineTo(dx, 537);
        g.lineTo(dx - 6, 531.5);
        g.closePath();
        g.stroke();
      }

      // Delicate Sculpted Crimson-Pink Sakura Cord Bow & Gold Tassels
      const bowY = 516;
      const bowG = g.createLinearGradient(cx - 34, bowY - 12, cx + 34, bowY + 14);
      bowG.addColorStop(0, '#ff6e92');
      bowG.addColorStop(0.55, '#dc2a50');
      bowG.addColorStop(1, '#8c1230');
      // Hanging silk cord tails
      g.strokeStyle = '#d4264c';
      g.lineWidth = 4.2;
      g.lineCap = 'round';
      g.beginPath();
      g.moveTo(cx - 4, bowY + 5);
      g.quadraticCurveTo(cx - 18, bowY + 34, cx - 22, bowY + 56);
      g.moveTo(cx + 4, bowY + 5);
      g.quadraticCurveTo(cx + 16, bowY + 34, cx + 22, bowY + 54);
      g.stroke();
      // Gold tassel tips
      g.fillStyle = '#ffd77a';
      g.beginPath();
      ell(g, cx - 22, bowY + 58, 3.6, 6.5, 0.14);
      ell(g, cx + 22, bowY + 56, 3.6, 6.5, -0.14);
      g.fill();
      // Bow loops
      g.fillStyle = bowG;
      g.strokeStyle = '#681028';
      g.lineWidth = 1.4;
      g.beginPath();
      ell(g, cx - 22, bowY, 21, 10.5, -0.26);
      ell(g, cx + 22, bowY, 21, 10.5, 0.26);
      g.fill();
      g.stroke();
      g.fillStyle = '#ffe28e';
      g.beginPath();
      g.arc(cx, bowY, 7.5, 0, TAU);
      g.fill();
      g.stroke();
    } else if (cfg.outfit === 'hunter') {
      // KAITO: Sleek Dark-Indigo High-Collar Hunter Jacket + Crimson Scarf + Gold Lapels + Aether Glow
      const coatG = g.createLinearGradient(cx - shL, 396, cx + shR, 600);
      coatG.addColorStop(0, '#2a3154');
      coatG.addColorStop(0.42, '#1b1f38');
      coatG.addColorStop(1, '#0e1022');
      traceTorso();
      g.fillStyle = coatG;
      g.fill();

      // Cel-shaded shoulder armor panels & cloth creases
      g.save();
      traceTorso();
      g.clip();
      g.fillStyle = 'rgba(84, 108, 178, 0.22)';
      g.beginPath();
      g.moveTo(cx - shL, 424);
      g.quadraticCurveTo(cx - shL * 0.55, 444, cx - 44, 490);
      g.lineTo(cx - shL - 10, 518);
      g.closePath();
      g.fill();
      g.fillStyle = 'rgba(8, 10, 24, 0.52)';
      g.beginPath();
      g.moveTo(cx + shR * 0.44, 412);
      g.quadraticCurveTo(cx + shR * 0.72, 488, cx + shR * 0.52, 602);
      g.lineTo(cx + shR + 24, 602);
      g.lineTo(cx + shR + 10, 440);
      g.closePath();
      g.fill();
      g.restore();

      traceTorso();
      g.strokeStyle = '#121328';
      g.lineWidth = 1.8;
      g.stroke();

      // Crisp ivory dress shirt & slender crimson hunter tie
      const shrtG = g.createLinearGradient(cx, 405, cx, 550);
      shrtG.addColorStop(0, '#f8faff');
      shrtG.addColorStop(1, '#cdd6ec');
      g.fillStyle = shrtG;
      g.strokeStyle = '#5c668a';
      g.lineWidth = 1.3;
      g.beginPath();
      g.moveTo(neckX - 38, 410);
      g.lineTo(neckX + 4, 548);
      g.lineTo(neckX + 38, 410);
      g.closePath();
      g.fill();
      g.stroke();

      g.fillStyle = '#c82448';
      g.beginPath();
      g.moveTo(neckX - 7, 444);
      g.lineTo(neckX + 9, 444);
      g.lineTo(neckX + 13, 536);
      g.lineTo(neckX + 2, 554);
      g.lineTo(neckX - 10, 536);
      g.closePath();
      g.fill();

      // High-collar upturned lapels with antique-gold embroidery & metallic clasps
      [-1, 1].forEach((s) => {
        const lapG = g.createLinearGradient(cx + s * 36, 402, cx + s * 86, 560);
        lapG.addColorStop(0, '#323a64');
        lapG.addColorStop(1, '#181c36');
        g.fillStyle = lapG;
        g.strokeStyle = '#14162c';
        g.lineWidth = 1.5;
        g.beginPath();
        g.moveTo(neckX + s * 34, 408);
        g.lineTo(neckX + s * 78, 468);
        g.lineTo(neckX + s * 52, 488);
        g.lineTo(neckX + s * 66, 502);
        g.lineTo(neckX + s * 22, 588);
        g.lineTo(neckX + s * 6, 576);
        g.lineTo(neckX + s * 30, 444);
        g.closePath();
        g.fill();
        g.stroke();

        // Crisp gold lapel piping
        g.strokeStyle = '#ffd77a';
        g.lineWidth = 2.2;
        g.beginPath();
        g.moveTo(neckX + s * 38, 416);
        g.lineTo(neckX + s * 73, 467);
        g.lineTo(neckX + s * 49, 486);
        g.lineTo(neckX + s * 62, 502);
        g.lineTo(neckX + s * 24, 584);
        g.stroke();

        // Shoulder strap epaulette & brass button
        g.fillStyle = '#252c4e';
        g.strokeStyle = '#ffd77a';
        g.lineWidth = 1.3;
        g.beginPath();
        rrect(g, cx + s * (s < 0 ? 114 : 68), 420, 46, 14, 5);
        g.fill();
        g.stroke();
        g.fillStyle = '#ffe394';
        g.beginPath();
        g.arc(cx + s * 76, 427, 3.8, 0, TAU);
        g.fill();
      });

      // Iconic Layered Sculpted Crimson Anime Scarf wrapping collar & flowing tail!
      const scG = g.createLinearGradient(cx - 90, 386, cx + 96, 486);
      scG.addColorStop(0, '#f24464');
      scG.addColorStop(0.45, '#ca2042');
      scG.addColorStop(1, '#7a1028');

      // Flowing windswept scarf tail over right chest
      g.fillStyle = scG;
      g.strokeStyle = '#580c20';
      g.lineWidth = 1.6;
      g.beginPath();
      g.moveTo(neckX + 20, 452);
      g.bezierCurveTo(neckX + 64, 504, neckX + 68, 566, neckX + 52, H + 42);
      g.lineTo(neckX + 104, H + 42);
      g.bezierCurveTo(neckX + 114, 556, neckX + 102, 492, neckX + 66, 440);
      g.closePath();
      g.fill();
      g.stroke();
      // Fold creases & gold hem stripe on scarf tail
      g.strokeStyle = 'rgba(92, 10, 28, 0.55)';
      g.lineWidth = 2.0;
      g.beginPath();
      g.moveTo(neckX + 46, 468);
      g.quadraticCurveTo(neckX + 74, 524, neckX + 68, 594);
      g.stroke();
      g.strokeStyle = '#ffd77a';
      g.lineWidth = 2.6;
      g.beginPath();
      g.moveTo(neckX + 54, 580);
      g.lineTo(neckX + 102, 578);
      g.stroke();

      // Main thick folded collar wrap (hugs collarbone snugly with zero gap!)
      g.fillStyle = scG;
      g.strokeStyle = '#580c20';
      g.lineWidth = 1.6;
      g.beginPath();
      g.moveTo(neckX - 80, 386);
      g.bezierCurveTo(neckX - 24, 422, neckX + 34, 422, neckX + 84, 386);
      g.bezierCurveTo(neckX + 98, 424, neckX + 86, 464, neckX + 56, 474);
      g.bezierCurveTo(neckX + 8, 490, neckX - 36, 486, neckX - 72, 466);
      g.bezierCurveTo(neckX - 96, 450, neckX - 94, 412, neckX - 80, 386);
      g.closePath();
      g.fill();
      g.stroke();

      // Soft cel fold creases & top sunlit highlight along scarf collar
      g.strokeStyle = 'rgba(255, 160, 178, 0.52)';
      g.lineWidth = 2.4;
      g.beginPath();
      g.moveTo(neckX - 66, 414);
      g.quadraticCurveTo(neckX, 444, neckX + 64, 414);
      g.stroke();
      g.strokeStyle = 'rgba(92, 10, 28, 0.52)';
      g.lineWidth = 2.2;
      g.beginPath();
      g.moveTo(neckX - 64, 448);
      g.quadraticCurveTo(neckX - 4, 470, neckX + 58, 446);
      g.stroke();

      // Luminous Azure-Gold Aether Dragon Seal shimmer!
      const gx = 132, gy = 516;
      const sealA = expr === 'determined' || expr === 'surprised' ? 0.92 : 0.42;
      drawSoftBokeh(g, gx, gy, 56, '#48dcff', sealA * 0.48);
      drawSoftBokeh(g, gx, gy, 24, '#fff6cc', sealA * 0.55);
      g.save();
      g.globalAlpha = sealA;
      g.strokeStyle = '#aef4ff';
      g.lineWidth = 2.0;
      g.beginPath();
      g.moveTo(gx, gy - 24);
      g.lineTo(gx + 16, gy);
      g.lineTo(gx, gy + 24);
      g.lineTo(gx - 16, gy);
      g.closePath();
      g.stroke();
      g.strokeStyle = '#ffd77a';
      g.lineWidth = 1.2;
      g.beginPath();
      g.arc(gx, gy, 28, 0, TAU);
      g.stroke();
      drawFourPointStar(g, gx, gy, 10, '#ffffff', 0.95);
      g.restore();
    } else if (cfg.outfit === 'alchemist') {
      // SORA: Cream Ruffled Blouse + Emerald Alchemist Capelet + Cozy Scarf/Bow + Glowing Crystal Flasks
      const capeG = g.createLinearGradient(cx - shL, 404, cx + shR, 600);
      capeG.addColorStop(0, '#2a7b66');
      capeG.addColorStop(0.5, '#1b584c');
      capeG.addColorStop(1, '#0e3230');
      traceTorso();
      g.fillStyle = capeG;
      g.fill();

      // Cream ruffled Victorian-anime blouse insert
      const blG = g.createLinearGradient(cx, 398, cx, 535);
      blG.addColorStop(0, '#fffaf0');
      blG.addColorStop(0.7, '#f6e8d4');
      blG.addColorStop(1, '#dcc4ac');
      g.fillStyle = blG;
      g.strokeStyle = '#7c5c4a';
      g.lineWidth = 1.4;
      g.beginPath();
      g.moveTo(neckX - 46, 404);
      g.bezierCurveTo(neckX - 38, 490, neckX + 38, 490, neckX + 46, 404);
      g.closePath();
      g.fill();
      g.stroke();

      // Sculpted emerald capelet scalloped drape over shoulders with gold rune trim
      const capDrapeG = g.createLinearGradient(cx - shL, 410, cx + shR, 540);
      capDrapeG.addColorStop(0, '#308a72');
      capDrapeG.addColorStop(0.58, '#1d5c4e');
      capDrapeG.addColorStop(1, '#123c36');
      g.beginPath();
      g.moveTo(neckX - 50, 404);
      g.bezierCurveTo(cx - shL * 0.72, 412, cx - shL, 446, cx - shL - 10, 514);
      g.bezierCurveTo(cx - shL * 0.45, 550, cx + shR * 0.45, 550, cx + shR + 8, 512);
      g.bezierCurveTo(cx + shR, 446, cx + shR * 0.72, 412, neckX + 48, 404);
      g.quadraticCurveTo(neckX, 460, neckX - 50, 404);
      g.closePath();
      g.fillStyle = capDrapeG;
      g.fill();
      g.strokeStyle = '#0e302c';
      g.lineWidth = 1.6;
      g.stroke();

      // Golden hem embroidery & tiny alchemical stars along capelet border
      g.strokeStyle = '#ffd97e';
      g.lineWidth = 2.6;
      g.beginPath();
      g.moveTo(cx - shL - 6, 506);
      g.bezierCurveTo(cx - shL * 0.44, 542, cx + shR * 0.44, 542, cx + shR + 4, 504);
      g.stroke();
      for (let i = -2; i <= 2; i++) {
        drawFourPointStar(g, cx + i * 44, 518 - Math.abs(i) * 5, 5.5, '#ffe89c', 0.85);
      }

      // Cozy woven rose-coral scarf collar + gold 8-point star brooch
      const scfG = g.createLinearGradient(cx - 56, 410, cx + 56, 466);
      scfG.addColorStop(0, '#ff98be');
      scfG.addColorStop(0.55, '#e85a8e');
      scfG.addColorStop(1, '#9e2656');
      g.fillStyle = scfG;
      g.strokeStyle = '#681a3c';
      g.lineWidth = 1.4;
      g.beginPath();
      g.moveTo(neckX - 48, 402);
      g.quadraticCurveTo(neckX, 434, neckX + 48, 402);
      g.quadraticCurveTo(neckX + 54, 424, neckX + 38, 440);
      g.quadraticCurveTo(neckX, 456, neckX - 38, 440);
      g.quadraticCurveTo(neckX - 54, 424, neckX - 48, 402);
      g.closePath();
      g.fill();
      g.stroke();

      // Bow loops + golden star brooch
      g.beginPath();
      ell(g, neckX - 24, 448, 22, 11, -0.30);
      ell(g, neckX + 24, 448, 22, 11, 0.30);
      g.fill();
      g.stroke();
      const brG = g.createRadialGradient(neckX - 3, 445, 2, neckX, 448, 12);
      brG.addColorStop(0, '#fff9d6');
      brG.addColorStop(0.6, '#ffd268');
      brG.addColorStop(1, '#b67a22');
      g.fillStyle = brG;
      g.beginPath();
      g.arc(neckX, 448, 11, 0, TAU);
      g.fill();
      g.stroke();
      drawFourPointStar(g, neckX, 448, 7.5, '#ffffff', 0.92);

      // Diagonal stitched leather bandolier + glowing emerald & sakura crystal flasks!
      g.strokeStyle = '#5c3322';
      g.lineWidth = 14;
      g.lineCap = 'round';
      g.beginPath();
      g.moveTo(cx - 94, 422);
      g.lineTo(cx + 82, 594);
      g.stroke();
      g.strokeStyle = '#c8925a';
      g.lineWidth = 1.4;
      if (typeof g.setLineDash === 'function') g.setLineDash([5, 5]);
      g.beginPath();
      g.moveTo(cx - 94, 422);
      g.lineTo(cx + 82, 594);
      g.stroke();
      if (typeof g.setLineDash === 'function') g.setLineDash([]);

      [
        [cx - 34, 492, '#4cf5be', '#b8ffea'],
        [cx + 6, 530, '#ff7ab2', '#ffd6ea']
      ].forEach(([vx, vy, vcol, vhi]) => {
        g.save();
        g.translate(vx, vy);
        g.rotate(-0.34);
        drawSoftBokeh(g, 0, 8, 26, vcol, 0.42);
        const flG = g.createRadialGradient(-4, 4, 2, 0, 8, 15);
        flG.addColorStop(0, vhi);
        flG.addColorStop(0.55, vcol);
        flG.addColorStop(1, mixHex(vcol, '#102828', 0.55));
        g.fillStyle = flG;
        g.strokeStyle = 'rgba(255,255,255,0.85)';
        g.lineWidth = 1.8;
        g.beginPath();
        g.arc(0, 8, 14, 0, TAU);
        g.fill();
        g.stroke();
        // Neck & cork stopper
        g.fillStyle = 'rgba(230,248,255,0.65)';
        g.fillRect(-4.5, -10, 9, 7);
        g.fillStyle = '#b87a46';
        g.fillRect(-5.5, -15, 11, 6);
        // Glass specular crescent
        g.fillStyle = 'rgba(255,255,255,0.86)';
        g.beginPath();
        ell(g, -5, 3, 3.2, 5.2, -0.4);
        g.fill();
        g.restore();
      });
    } else if (cfg.outfit === 'smith') {
      // RENJI: Broad Rugged Smith Tunic + Exposed Muscular Chest & Scar + Riveted Leather Apron + Forge Rim Light
      const tunG = g.createLinearGradient(cx - shL, 404, cx + shR, 600);
      tunG.addColorStop(0, '#3a3442');
      tunG.addColorStop(0.55, '#241e28');
      tunG.addColorStop(1, '#141018');
      traceTorso();
      g.fillStyle = tunG;
      g.fill();
      g.strokeStyle = '#18121c';
      g.lineWidth = 1.8;
      g.stroke();

      // Muscular V-neck chest opening with pectoral shading & honorable chest scar
      g.save();
      g.beginPath();
      g.moveTo(neckX - 50, 402);
      g.lineTo(neckX + 4, 502);
      g.lineTo(neckX + 48, 402);
      g.closePath();
      g.fillStyle = neckG;
      g.fill();
      g.strokeStyle = rgba(pose.skinInk, 0.55);
      g.lineWidth = 1.6;
      g.stroke();
      // Subtle pectoral contour & diagonal scar
      g.strokeStyle = rgba(pose.skinDeep, 0.55);
      g.lineWidth = 2.0;
      g.beginPath();
      g.moveTo(neckX - 24, 456);
      g.quadraticCurveTo(neckX - 6, 464, neckX + 2, 472);
      g.stroke();
      g.strokeStyle = 'rgba(182, 108, 92, 0.72)';
      g.lineWidth = 2.6;
      g.lineCap = 'round';
      g.beginPath();
      g.moveTo(neckX - 18, 434);
      g.lineTo(neckX + 20, 464);
      g.stroke();
      g.restore();

      // Heavy Weathered Riveted Leather Blacksmith Apron
      const apG = g.createLinearGradient(cx - 104, 464, cx + 106, 600);
      apG.addColorStop(0, '#8c4e30');
      apG.addColorStop(0.45, '#66341e');
      apG.addColorStop(0.85, '#422014');
      apG.addColorStop(1, '#2c140e');
      g.fillStyle = apG;
      g.strokeStyle = '#281410';
      g.lineWidth = 1.8;
      g.beginPath();
      rrect(g, cx - 98, 474, 196, 174, 12);
      g.fill();
      g.stroke();

      // Stitched seams & leather patina creases
      g.strokeStyle = 'rgba(244, 198, 136, 0.35)';
      g.lineWidth = 1.4;
      if (typeof g.setLineDash === 'function') g.setLineDash([6, 5]);
      g.beginPath();
      rrect(g, cx - 88, 484, 176, 152, 8);
      g.stroke();
      if (typeof g.setLineDash === 'function') g.setLineDash([]);

      // Heavy crossed leather shoulder straps + brass buckles & rivets
      [-1, 1].forEach((s) => {
        const sx = cx + s * 66;
        const strG = g.createLinearGradient(sx - 12, 404, sx + 12, 486);
        strG.addColorStop(0, '#784026');
        strG.addColorStop(1, '#4c2616');
        g.fillStyle = strG;
        g.strokeStyle = '#24120c';
        g.lineWidth = 1.6;
        g.beginPath();
        rrect(g, sx - 13, 406, 26, 82, 4);
        g.fill();
        g.stroke();
        // Brass buckle & gleaming stud rivet
        g.strokeStyle = '#ffd274';
        g.lineWidth = 2.6;
        g.strokeRect(sx - 11, 444, 22, 16);
        const rvG = g.createRadialGradient(sx - 2, 489, 1, sx, 492, 7.5);
        rvG.addColorStop(0, '#fff4cc');
        rvG.addColorStop(0.6, '#e8a844');
        rvG.addColorStop(1, '#7c4c18');
        g.fillStyle = rvG;
        g.beginPath();
        g.arc(sx, 492, 7, 0, TAU);
        g.fill();
      });

      // Warm Forge-Fire Orange Rim Light glowing along right shoulder!
      g.save();
      g.strokeStyle = 'rgba(255, 168, 76, 0.72)';
      g.lineWidth = 4.2;
      g.lineCap = 'round';
      g.beginPath();
      g.moveTo(neckX + nw * 1.32, 404);
      g.bezierCurveTo(cx + shR * 0.56, 412, cx + shR * 0.94, 434, cx + shR + 4, 492);
      g.stroke();
      g.restore();
    } else if (cfg.outfit === 'samurai') {
      // HAKU: Midnight-Indigo Haori with Silver Seigaiha Accents, Silver Piped Lapels & Flowing Wind Scarf!
      const haoriG = g.createLinearGradient(cx - shL, 398, cx + shR, 600);
      haoriG.addColorStop(0, '#273164');
      haoriG.addColorStop(0.5, '#192044');
      haoriG.addColorStop(1, '#0e132c');
      traceTorso();
      g.fillStyle = haoriG;
      g.fill();

      // Subtle silver seigaiha wave embroidery clipped to haori shoulders
      g.save();
      traceTorso();
      g.clip();
      g.strokeStyle = 'rgba(186, 206, 255, 0.16)';
      g.lineWidth = 1.3;
      [-1, 1].forEach((s) => {
        for (let r = 0; r < 3; r++) {
          for (let c = 0; c < 3; c++) {
            const wx = cx + s * (88 + c * 22);
            const wy = 472 + r * 24;
            g.beginPath();
            g.arc(wx, wy, 12, Math.PI, TAU);
            g.stroke();
            g.beginPath();
            g.arc(wx, wy, 6, Math.PI, TAU);
            g.stroke();
          }
        }
      });
      g.restore();

      traceTorso();
      g.strokeStyle = '#121632';
      g.lineWidth = 1.7;
      g.stroke();

      // Layered inner slate-indigo & crisp white kimono collar
      g.fillStyle = '#2d365c';
      g.beginPath();
      g.moveTo(neckX - 44, 402);
      g.lineTo(neckX + 4, 540);
      g.lineTo(neckX + 44, 402);
      g.closePath();
      g.fill();

      // Crisp silver-piped kimono collars crossing left-over-right
      [-1, 1].forEach((s) => {
        g.fillStyle = s < 0 ? '#eef4ff' : '#cfdcf6';
        g.strokeStyle = '#5c6b98';
        g.lineWidth = 1.3;
        g.beginPath();
        g.moveTo(neckX + s * 30, 400);
        g.lineTo(neckX + s * 46, 406);
        g.lineTo(neckX - s * 8, 526);
        g.lineTo(neckX - s * 20, 514);
        g.closePath();
        g.fill();
        g.stroke();

        // Sleek silver haori outer lapel piping
        g.strokeStyle = '#dce8ff';
        g.lineWidth = 3.2;
        g.beginPath();
        g.moveTo(neckX + s * 52, 406);
        g.lineTo(neckX + s * 10, 560);
        g.stroke();
      });

      // Flowing Moonlit Indigo-Silver Wind Scarf draped asymmetrically across shoulders!
      const hScfG = g.createLinearGradient(cx - 104, 402, cx + 96, 476);
      hScfG.addColorStop(0, '#505c96');
      hScfG.addColorStop(0.5, '#2b3362');
      hScfG.addColorStop(1, '#1a2042');
      g.fillStyle = hScfG;
      g.strokeStyle = '#8fa4dc';
      g.lineWidth = 1.5;
      g.beginPath();
      g.moveTo(neckX - 78, 404);
      g.bezierCurveTo(neckX - 18, 438, neckX + 34, 434, neckX + 78, 404);
      g.bezierCurveTo(neckX + 94, 428, neckX + 80, 456, neckX + 54, 464);
      g.bezierCurveTo(neckX + 6, 476, neckX - 36, 476, neckX - 72, 456);
      g.bezierCurveTo(neckX - 92, 442, neckX - 92, 418, neckX - 78, 404);
      g.closePath();
      g.fill();
      g.stroke();

      // Silver braided haori-himo chest cord & luminous pearl clasp
      g.strokeStyle = '#b4b8ff';
      g.lineWidth = 3.6;
      g.lineCap = 'round';
      g.beginPath();
      g.moveTo(cx - 56, 524);
      g.quadraticCurveTo(cx, 534, cx + 56, 524);
      g.stroke();
      const clG = g.createRadialGradient(cx - 2, 526, 1, cx, 528, 9);
      clG.addColorStop(0, '#ffffff');
      clG.addColorStop(0.6, '#c8d6ff');
      clG.addColorStop(1, '#6876b8');
      g.fillStyle = clG;
      g.beginPath();
      g.arc(cx, 528, 8.5, 0, TAU);
      g.fill();
    } else if (cfg.outfit === 'elder') {
      // ELDER GENKEI: Regal Deep-Navy & Antique-Gold Dragon-Embroidered Ceremonial Robe!
      const robG = g.createLinearGradient(cx - shL, 398, cx + shR, 600);
      robG.addColorStop(0, '#24345c');
      robG.addColorStop(0.5, '#192442');
      robG.addColorStop(1, '#0e152a');
      traceTorso();
      g.fillStyle = robG;
      g.fill();
      g.strokeStyle = '#121830';
      g.lineWidth = 1.8;
      g.stroke();

      // Crimson-brocade inner collar + wide antique-gold dragon-cloud lapels
      [-1, 1].forEach((s) => {
        g.fillStyle = '#922238';
        g.beginPath();
        g.moveTo(neckX + s * 28, 400);
        g.lineTo(neckX + s * 44, 406);
        g.lineTo(neckX - s * 6, 522);
        g.lineTo(neckX - s * 18, 510);
        g.closePath();
        g.fill();

        const goldLapG = g.createLinearGradient(cx + s * 40, 404, cx + s * 20, 560);
        goldLapG.addColorStop(0, '#ffe6a0');
        goldLapG.addColorStop(0.55, '#dfa844');
        goldLapG.addColorStop(1, '#986620');
        g.fillStyle = goldLapG;
        g.strokeStyle = '#5c3c16';
        g.lineWidth = 1.4;
        g.beginPath();
        g.moveTo(neckX + s * 42, 405);
        g.lineTo(neckX + s * 66, 415);
        g.lineTo(neckX + s * 10, 558);
        g.lineTo(neckX - s * 6, 544);
        g.closePath();
        g.fill();
        g.stroke();

        // Swirling golden dragon-cloud filigree motifs on ceremonial haori
        g.strokeStyle = 'rgba(255, 218, 126, 0.56)';
        g.lineWidth = 2.0;
        const mx = cx + s * 88, my = 508;
        g.beginPath();
        g.arc(mx, my, 18, 0, TAU);
        g.stroke();
        g.beginPath();
        g.arc(mx, my, 11, 0.3, Math.PI * 1.7);
        g.stroke();
        g.fillStyle = '#ffe08a';
        g.beginPath();
        g.arc(mx, my, 4.5, 0, TAU);
        g.fill();
      });

      // Gold silk ceremonial cord
      g.strokeStyle = '#ffd77a';
      g.lineWidth = 3.2;
      g.beginPath();
      g.moveTo(cx - 58, 546);
      g.quadraticCurveTo(cx, 558, cx + 58, 546);
      g.stroke();
    } else {
      // VILLAGERS (Takeshi, Mei, Hana, Ken, Haru, Daiki): Refined Layered Cel-Shaded Costumes
      const bodyG = g.createLinearGradient(cx - shL, 400, cx + shR, 600);
      bodyG.addColorStop(0, mixHex(cfg.coat, '#ffffff', 0.14));
      bodyG.addColorStop(0.55, cfg.coat);
      bodyG.addColorStop(1, mixHex(cfg.coat, '#0e1024', 0.52));
      traceTorso();
      g.fillStyle = bodyG;
      g.fill();
      g.strokeStyle = clothInk;
      g.lineWidth = 1.7;
      g.stroke();

      // Layered kimono / tunic collar
      [-1, 1].forEach((s) => {
        g.fillStyle = cfg.trim;
        g.strokeStyle = clothInk;
        g.lineWidth = 1.3;
        g.beginPath();
        g.moveTo(neckX + s * 32, 400);
        g.lineTo(neckX + s * 54, 410);
        g.lineTo(neckX - s * 4, 534);
        g.lineTo(neckX - s * 18, 520);
        g.closePath();
        g.fill();
        g.stroke();
      });

      if (cfg.outfit === 'guard') {
        // Takeshi's lacquered crimson-gold samurai shoulder & chest plates
        g.fillStyle = '#5c1420';
        g.strokeStyle = '#ffd77a';
        g.lineWidth = 2.0;
        g.beginPath();
        rrect(g, cx - 86, 488, 172, 92, 10);
        g.fill();
        g.stroke();
      } else if (cfg.outfit === 'teakeeper' || cfg.outfit === 'kimono') {
        // Mei / Hana soft sakura ribbon obi bow
        g.fillStyle = cfg.accent;
        g.strokeStyle = clothInk;
        g.lineWidth = 1.4;
        g.beginPath();
        ell(g, cx - 22, 514, 22, 11, -0.25);
        ell(g, cx + 22, 514, 22, 11, 0.25);
        g.fill();
        g.stroke();
      } else if (cfg.outfit === 'kid') {
        // Haru's cheerful crimson neckerchief
        g.fillStyle = '#e84840';
        g.beginPath();
        g.moveTo(neckX - 46, 408);
        g.quadraticCurveTo(neckX, 456, neckX + 46, 408);
        g.lineTo(neckX + 8, 488);
        g.closePath();
        g.fill();
      }
    }

    // 3D. Gleaming Metallic Gold Trim Highlights & Glowing Genshin Elemental Vision Brooch!
    if (cfg.outfit === 'miko') {
      drawGoldSheen(g, cx - 96, 526, cx + 96, 526, 2.2, 0.86);
      drawGoldSheen(g, neckX - 36, 400, neckX + 12, 496, 1.8, 0.80);
    } else if (cfg.outfit === 'hunter') {
      drawGoldSheen(g, neckX - 38, 416, neckX - 73, 467, 2.4, 0.92);
      drawGoldSheen(g, neckX + 38, 416, neckX + 73, 467, 2.2, 0.84);
      drawGoldSheen(g, neckX + 54, 580, neckX + 102, 578, 2.4, 0.88);
    } else if (cfg.outfit === 'alchemist') {
      drawGoldSheen(g, cx - shL + 6, 508, cx + shR - 6, 508, 2.2, 0.84);
    } else if (cfg.outfit === 'smith') {
      drawGoldSheen(g, cx - 78, 444, cx - 54, 444, 2.4, 0.90);
      drawGoldSheen(g, cx + 54, 444, cx + 78, 444, 2.4, 0.84);
    } else if (cfg.outfit === 'samurai') {
      drawGoldSheen(g, neckX - 52, 408, neckX - 10, 558, 2.4, 0.88);
      drawGoldSheen(g, neckX + 52, 408, neckX + 10, 558, 2.0, 0.78);
    } else if (cfg.outfit === 'elder') {
      drawGoldSheen(g, neckX - 44, 408, neckX - 8, 554, 2.6, 0.92);
      drawGoldSheen(g, neckX + 44, 408, neckX + 8, 554, 2.2, 0.84);
    }

    if (pose.vision) {
      drawElementalVisionBrooch(g, pose.vision.x, pose.vision.y, pose.vision, expr);
    }

    // 3E. Cinematic Backlight Rim Highlight along Upper-Left Shoulder Silhouette
    g.save();
    g.strokeStyle = rgba(pose.rimCol, 0.56);
    g.lineWidth = 3.2;
    g.lineCap = 'round';
    g.beginPath();
    g.moveTo(neckX - nw * 1.38, 398);
    g.bezierCurveTo(cx - shL * 0.54, 406, cx - shL * 0.94, 428, cx - shL - 4, 486);
    g.stroke();
    g.restore();

    g.restore(); // end -30px torso elevation
  }

  /* LAYER 4A (Cached): Sculpted Organic 3/4 Anime Face, Translucent Skin Shading, Cheek Blush & Nose */
  function drawFaceBase(g, cfg, pose, expr) {
    const cx = pose.cx;
    const fx = pose.fx;
    const jawW = pose.jawW;
    const chinY = pose.chinY;
    const chinX = fx + 1.5;
    const jL = jawW * (1 + pose.turn * 0.12);
    const jR = jawW * (1 - pose.turn * 0.16);
    const chinFlat = pose.isBroad ? 18 : pose.isFemale ? 7 : pose.isKid ? 9 : 11;

    g.save();
    applyHeadTilt(g, pose);

    // 4A.1 Natural Ears (near left ear softly detailed, far right ear subtly tucked)
    const ears = [
      { s: -1, ex: cx - jL - 4, ey: pose.eyeY + 18, rx: 11, ry: 22, rot: 0.16 },
      { s:  1, ex: cx + jR + 1, ey: pose.eyeY + 17, rx: 8.5, ry: 19, rot: -0.14 }
    ];
    ears.forEach((er) => {
      const earG = g.createRadialGradient(er.ex - er.s * 3, er.ey - 4, 2, er.ex, er.ey, 24);
      earG.addColorStop(0, pose.skinMid);
      earG.addColorStop(1, pose.skinShade);
      g.fillStyle = earG;
      g.strokeStyle = rgba(pose.skinInk, 0.58);
      g.lineWidth = 1.4;
      g.beginPath();
      ell(g, er.ex, er.ey, er.rx, er.ry, er.rot);
      g.fill();
      g.stroke();
      // Soft inner ear contour shadow
      g.strokeStyle = rgba(pose.skinDeep, 0.45);
      g.lineWidth = 1.3;
      g.beginPath();
      g.arc(er.ex - er.s * 1.5, er.ey + 1, er.rx * 0.55, er.s < 0 ? -0.9 : 2.1, er.s < 0 ? 1.1 : 4.2);
      g.stroke();
    });

    // 4A.2 Sculpted Soft Organic 3/4 Anime Face Contour Path (full graceful cheeks -> delicate anime chin!)
    const traceFace = () => {
      g.beginPath();
      g.moveTo(cx - jL, 196);
      g.bezierCurveTo(cx - jL - 5, 258, cx - jL * 0.92, chinY - 22, chinX - chinFlat - 4, chinY - 4);
      g.quadraticCurveTo(chinX, chinY + 5, chinX + chinFlat + 4, chinY - 4);
      g.bezierCurveTo(cx + jR * 0.86, chinY - 24, cx + jR + 4, 256, cx + jR, 196);
      g.bezierCurveTo(cx + jR * 0.88, 114, cx - jL * 0.88, 114, cx - jL, 196);
      g.closePath();
    };

    // Multi-layered translucent porcelain-peach base skin fill
    const skinG = g.createRadialGradient(fx - 26, 206, 18, fx - 4, 244, 152);
    skinG.addColorStop(0, pose.skinLight);
    skinG.addColorStop(0.56, pose.skinMid);
    skinG.addColorStop(0.88, pose.skinShade);
    skinG.addColorStop(1, mixHex(pose.skinShade, pose.skinDeep, 0.35));
    traceFace();
    g.fillStyle = skinG;
    g.fill();

    // Clipped Painterly Facial Shading (far cheek core shadow, bang cast shadow, bounce light & blush!)
    g.save();
    traceFace();
    g.clip();

    // Soft far-cheek & lower-jaw cel shadow with warm peach-coral Genshin subsurface shadow-edge tint!
    const cheekShG = g.createLinearGradient(fx + 14, 206, cx + jR + 12, chinY);
    cheekShG.addColorStop(0, rgba(pose.skinSSS, 0));
    cheekShG.addColorStop(0.32, rgba(pose.skinSSS, pose.isFemale || pose.isKid ? 0.34 : 0.24));
    cheekShG.addColorStop(0.66, rgba(pose.skinShade, 0.42));
    cheekShG.addColorStop(1, rgba(pose.skinDeep, 0.36));
    g.fillStyle = cheekShG;
    g.fillRect(cx - jL - 10, 120, jL + jR + 24, chinY - 100);

    // Warm coral-peach subsurface bounce hugging lower jawline & chin edge (signature HoYoverse skin warmth!)
    const jawSSS = g.createRadialGradient(chinX + 8, chinY - 6, 8, chinX + 4, chinY - 14, jL * 1.05);
    jawSSS.addColorStop(0, rgba(pose.skinSSS, 0.32));
    jawSSS.addColorStop(0.62, rgba(pose.skinSSS, 0.14));
    jawSSS.addColorStop(1, rgba(pose.skinSSS, 0));
    g.fillStyle = jawSSS;
    g.fillRect(cx - jL - 10, chinY - 76, jL + jR + 20, 88);

    // Subtle luminous Makoto Shinkai / Genshin atmosphere bounce-light along outer cheek rim
    g.strokeStyle = rgba(pose.rimCol, 0.44);
    g.lineWidth = 6;
    g.beginPath();
    g.moveTo(cx - jL + 2, 204);
    g.bezierCurveTo(cx - jL, 256, cx - jL * 0.80, chinY - 26, chinX - chinFlat, chinY - 4);
    g.stroke();

    // Soft forehead shadow cast beneath bangs with warm peach-coral terminator edge
    const bangAO = g.createLinearGradient(cx, 152, cx, 226);
    bangAO.addColorStop(0, rgba(pose.skinDeep, 0.34));
    bangAO.addColorStop(0.52, rgba(pose.skinShade, 0.24));
    bangAO.addColorStop(0.76, rgba(pose.skinSSS, 0.22));
    bangAO.addColorStop(1, rgba(pose.skinSSS, 0));
    g.fillStyle = bangAO;
    g.fillRect(cx - jL - 8, 122, jL + jR + 16, 110);

    // Translucent soft rose-peach anime cheek blush + tiny anime highlight dashes!
    const blushA = expr === 'smile' ? (pose.isFemale ? 0.38 : 0.24)
      : expr === 'surprised' ? (pose.isFemale ? 0.32 : 0.18)
      : pose.isFemale || pose.isKid ? 0.28 : 0.12;
    const blushCols = pose.isBroad ? '#e87862' : '#ff7a9c';
    const cheeks = [
      { bx: fx - pose.eyeSpan * 1.18, by: pose.eyeY + 34, rx: 32, ry: 18 },
      { bx: fx + pose.eyeSpan * 1.04, by: pose.eyeY + 33, rx: 26, ry: 16 }
    ];
    cheeks.forEach((ck) => {
      const bG = g.createRadialGradient(ck.bx, ck.by, 2, ck.bx, ck.by, ck.rx);
      bG.addColorStop(0, rgba(blushCols, blushA));
      bG.addColorStop(0.62, rgba(blushCols, blushA * 0.42));
      bG.addColorStop(1, rgba(blushCols, 0));
      g.fillStyle = bG;
      g.beginPath();
      ell(g, ck.bx, ck.by, ck.rx, ck.ry);
      g.fill();

      // Delicate anime blush specular shimmer flecks (females / kid / smile)
      if (pose.isFemale || pose.isKid || expr === 'smile') {
        g.strokeStyle = rgba('#ffffff', pose.isFemale ? 0.48 : 0.28);
        g.lineWidth = 1.4;
        g.lineCap = 'round';
        for (let k = -1; k <= 1; k++) {
          const sx = ck.bx + k * 7;
          const sy = ck.by + 1;
          g.beginPath();
          g.moveTo(sx - 2, sy + 2.5);
          g.lineTo(sx + 2, sy - 2.5);
          g.stroke();
        }
      }
    });

    // Soft warm glow on lower nose bridge & cheekbone highlights
    g.fillStyle = rgba('#ffffff', 0.26);
    g.beginPath();
    ell(g, fx - 38, pose.eyeY + 26, 12, 6, -0.2);
    g.fill();

    g.restore(); // end face clip

    // Delicate Variable-Weight Warm Rose-Sepia Jawline Ink (thinner on temples, crisp around chin!)
    g.strokeStyle = rgba(pose.skinInk, 0.72);
    g.lineWidth = 1.65;
    g.lineCap = 'round';
    g.lineJoin = 'round';
    g.beginPath();
    g.moveTo(cx - jL - 1, 214);
    g.bezierCurveTo(cx - jL - 5, 258, cx - jL * 0.92, chinY - 22, chinX - chinFlat - 4, chinY - 4);
    g.quadraticCurveTo(chinX, chinY + 5, chinX + chinFlat + 4, chinY - 4);
    g.bezierCurveTo(cx + jR * 0.86, chinY - 24, cx + jR + 3, 256, cx + jR, 214);
    g.stroke();

    // 4A.3 Delicate Studio Anime Nose (tiny graceful shadow stroke + sunlit bridge specular!)
    const nx = fx + pose.turn * 9;
    const ny = pose.eyeY + 34;
    if (pose.isFemale || pose.isKid) {
      // Ultra-delicate Shinkai tiny shadow curve + soft dot
      g.fillStyle = rgba(pose.skinDeep, 0.42);
      g.beginPath();
      g.moveTo(nx - 2, ny - 6);
      g.quadraticCurveTo(nx - 4.5, ny + 3, nx + 0.5, ny + 6);
      g.quadraticCurveTo(nx - 1.2, ny + 1, nx - 2, ny - 6);
      g.closePath();
      g.fill();
      g.strokeStyle = rgba(pose.skinInk, 0.52);
      g.lineWidth = 1.15;
      g.beginPath();
      g.moveTo(nx - 1.5, ny + 4.5);
      g.quadraticCurveTo(nx + 0.5, ny + 6.2, nx + 2.2, ny + 4.8);
      g.stroke();
    } else {
      // Sleek sharp sculpted anime male nose bridge & subtle shadow facet
      g.fillStyle = rgba(pose.skinDeep, 0.36);
      g.beginPath();
      g.moveTo(nx - 1, ny - 18);
      g.lineTo(nx - 5.5, ny + 6);
      g.lineTo(nx + 2.5, ny + 8.5);
      g.quadraticCurveTo(nx - 0.5, ny + 1, nx - 1, ny - 18);
      g.closePath();
      g.fill();
      g.strokeStyle = rgba(pose.skinInk, 0.55);
      g.lineWidth = 1.3;
      g.beginPath();
      g.moveTo(nx - 3.2, ny + 5.5);
      g.lineTo(nx + 2.5, ny + 7.5);
      g.stroke();
    }
    // Tiny sunlit specular dot on nose tip
    g.fillStyle = rgba('#ffffff', 0.65);
    g.beginPath();
    ell(g, nx + 1.4, ny + 1.5, 1.5, 4.2, 0.08);
    g.fill();

    // 4A.4 Signature Facial Character Marks
    if (cfg.id === 'renji') {
      // Honorable diagonal battle scar across left cheek/jaw + rugged fine chin stubble!
      g.strokeStyle = rgba('#9e5246', 0.68);
      g.lineWidth = 2.4;
      g.lineCap = 'round';
      g.beginPath();
      g.moveTo(fx - 54, pose.eyeY + 34);
      g.quadraticCurveTo(fx - 40, pose.eyeY + 52, fx - 26, pose.eyeY + 68);
      g.stroke();
      g.strokeStyle = rgba('#ffe4d0', 0.45);
      g.lineWidth = 1.1;
      g.beginPath();
      g.moveTo(fx - 52, pose.eyeY + 33);
      g.quadraticCurveTo(fx - 38, pose.eyeY + 51, fx - 24, pose.eyeY + 67);
      g.stroke();
      // Subtle rugged jaw stubble
      g.strokeStyle = rgba('#48383c', 0.36);
      g.lineWidth = 1.25;
      for (let i = -4; i <= 4; i++) {
        const sx = chinX + i * 5.2;
        const sy = chinY - 12 + Math.abs(i) * 0.4;
        g.beginPath();
        g.moveTo(sx, sy);
        g.lineTo(sx + 0.5, sy + 5.2);
        g.stroke();
      }
    } else if (cfg.id === 'haku') {
      // Sleek thin faded swordsman scar across far cheekbone
      g.strokeStyle = rgba('#a45a66', 0.52);
      g.lineWidth = 1.6;
      g.lineCap = 'round';
      g.beginPath();
      g.moveTo(fx + 44, pose.eyeY + 22);
      g.lineTo(fx + 56, pose.eyeY + 48);
      g.stroke();
    } else if (cfg.id === 'haru') {
      // Cute cheerful beige adhesive bandage across nose bridge
      g.save();
      g.translate(nx, ny - 4);
      g.rotate(-0.10);
      g.fillStyle = '#fae0c2';
      g.strokeStyle = '#b47c58';
      g.lineWidth = 1.2;
      g.beginPath();
      rrect(g, -15, -5.5, 30, 11, 4);
      g.fill();
      g.stroke();
      g.fillStyle = '#f2cca4';
      g.fillRect(-5, -4, 10, 8);
      g.restore();
    } else if (pose.isElder) {
      // Dignified gentle age wisdom lines near outer eye corners & nasolabial folds
      g.strokeStyle = rgba(pose.skinDeep, 0.48);
      g.lineWidth = 1.3;
      g.lineCap = 'round';
      g.beginPath();
      g.moveTo(fx - 64, pose.eyeY + 4);
      g.lineTo(fx - 71, pose.eyeY + 9);
      g.moveTo(fx + 57, pose.eyeY + 4);
      g.lineTo(fx + 63, pose.eyeY + 9);
      g.moveTo(fx - 30, pose.eyeY + 52);
      g.quadraticCurveTo(fx - 36, pose.eyeY + 66, fx - 32, pose.eyeY + 78);
      g.moveTo(fx + 32, pose.eyeY + 52);
      g.quadraticCurveTo(fx + 37, pose.eyeY + 65, fx + 34, pose.eyeY + 76);
      g.stroke();
    }

    g.restore();
  }

  /* LAYER 4B (Dynamic per Blink/Lip-Sync): Studio-Grade Jewel Anime Eyes, Expressive Brows & Lip-Sync Mouth */
  function drawDynamicFaceExpression(g, cfg, pose, expr, blink, talkOpen) {
    const fx = pose.fx;
    const isSurprised = expr === 'surprised';
    const isSerious = expr === 'serious';
    const isDetermined = expr === 'determined';
    const isSad = expr === 'sad';
    const isSmile = expr === 'smile';
    const openAmt = clamp(1 - blink, 0, 1);

    const baseEyeH = pose.eyeH * (isSurprised ? 1.15 : isSerious ? 0.84 : isDetermined ? 0.90 : 1.0);
    const lashInk = pose.isFemale ? mixHex(cfg.hair, '#1c1026', 0.65) : '#1a1326';

    g.save();
    applyHeadTilt(g, pose);

    // 4B.1 Studio-Grade Multi-Layered Jewel Anime Eyes (near left eye & far right eye!)
    const eyesSpec = [
      { s: -1, ex: fx - pose.eyeSpan * 1.04, ey: pose.eyeY, sx: 1.04 },
      { s:  1, ex: fx + pose.eyeSpan * 0.94, ey: pose.eyeY - 0.5, sx: 0.92 }
    ];

    eyesSpec.forEach(({ s, ex, ey, sx }) => {
      const ew = pose.eyeW * 0.84 * sx; // ~22px near, ~19.5px far
      const eh = Math.max(1.8, baseEyeH * openAmt);
      const outerTilt = isSerious || isDetermined ? -3.4 : isSad ? 3.8 : pose.isFemale ? -1.4 : -0.8;

      g.save();
      g.translate(ex, ey);

      // Soft upper-outer eyeshadow blush veil (females)
      if (pose.isFemale) {
        const shG = g.createRadialGradient(s * ew * 0.62, -eh * 0.45, 2, s * ew * 0.55, -eh * 0.35, 19);
        shG.addColorStop(0, rgba(cfg.aura[0], 0.24));
        shG.addColorStop(1, rgba(cfg.aura[0], 0));
        g.fillStyle = shG;
        g.beginPath();
        ell(g, s * ew * 0.55, -eh * 0.35, 18, 11);
        g.fill();
      }

      if (openAmt > 0.16 && !(isSmile && blink > 0.52)) {
        const topY = -eh * 1.04;
        const botY = eh * 0.78;
        const inX = -s * ew * 0.94;
        const outX = s * ew * 1.04;

        const traceEyeClip = () => {
          g.beginPath();
          g.moveTo(inX, 3.2);
          g.bezierCurveTo(inX * 0.42, topY - 2, outX * 0.45, topY - 1.5, outX, -1.5 + outerTilt);
          g.bezierCurveTo(outX * 0.88, botY * 0.82, outX * 0.35, botY + 1.5, 0, botY + 1.0);
          g.bezierCurveTo(inX * 0.48, botY + 0.6, inX * 0.86, 5.2, inX, 3.2);
          g.closePath();
        };

        g.save();
        traceEyeClip();
        g.clip();

        // 1) Sclera with delicate warm ivory tint + cool blue-lavender upper lid cast shadow!
        const scG = g.createLinearGradient(0, topY - 2, 0, botY + 4);
        scG.addColorStop(0, '#c2c4e6');
        scG.addColorStop(0.28, '#e3e4f6');
        scG.addColorStop(0.55, '#fbfaff');
        scG.addColorStop(1, '#fff8fa');
        g.fillStyle = scG;
        g.fillRect(-ew - 10, -eh - 10, ew * 2 + 20, eh * 2 + 20);

        // Soft warm pink tear-duct corner tint
        g.fillStyle = 'rgba(248, 166, 182, 0.35)';
        g.beginPath();
        g.arc(inX + s * 2, 2.5, 5.2, 0, TAU);
        g.fill();

        // 2) Multi-Layered Jewel-Gradient Anime Iris! (generous soulful movie-anime proportions!)
        const gazeX = 1.8; // subtle lively focus toward viewer/dialogue
        const gazeY = isSad ? 2.2 : isSurprised ? 0.4 : 1.0;
        const irRx = (pose.isFemale || pose.isKid ? 14.8 : 13.0) * sx * (isSurprised ? 0.86 : 1.0);
        const irRy = (pose.isFemale || pose.isKid ? 17.8 : 14.8) * (isSurprised ? 0.88 : 1.0);

        g.save();
        g.translate(gazeX, gazeY);

        // Clip inside iris ellipse for ultra-luminous Genshin gemstone facets & glowing crescent
        g.beginPath();
        ell(g, 0, 0, irRx, irRy);
        const irG = g.createLinearGradient(0, -irRy, 0, irRy);
        irG.addColorStop(0, mixHex(cfg.eyeDark, '#060312', 0.56));
        irG.addColorStop(0.30, cfg.eyeDark);
        irG.addColorStop(0.56, cfg.eyeMain);
        irG.addColorStop(0.82, cfg.eyeGlow);
        irG.addColorStop(1, mixHex(cfg.eyeGlow, '#ffffff', 0.52));
        g.fillStyle = irG;
        g.fill();

        g.save();
        g.clip();

        // Radial crystalline iris fibers (18 ultra-fine alternating luminous/dark gemstone spokes)
        for (let k = 0; k < 18; k++) {
          const a = (k * TAU) / 18;
          g.strokeStyle = k % 2 === 0 ? rgba(cfg.eyeGlow, 0.42) : rgba(cfg.eyeDark, 0.44);
          g.lineWidth = k % 2 === 0 ? 1.45 : 1.05;
          g.beginPath();
          g.moveTo(Math.cos(a) * irRx * 0.26, Math.sin(a) * irRy * 0.26);
          g.lineTo(Math.cos(a) * irRx * 0.96, Math.sin(a) * irRy * 0.96);
          g.stroke();
        }

        // Ultra-luminous Genshin glowing bottom crescent + inner pure-white core arc!
        const cresG = g.createRadialGradient(0, irRy * 0.56, 1, 0, irRy * 0.50, irRx * 0.95);
        cresG.addColorStop(0, rgba('#ffffff', isDetermined ? 0.94 : 0.84));
        cresG.addColorStop(0.38, rgba(cfg.eyeGlow, isDetermined ? 0.96 : 0.88));
        cresG.addColorStop(0.75, rgba(cfg.eyeMain, 0.34));
        cresG.addColorStop(1, rgba(cfg.eyeGlow, 0));
        g.fillStyle = cresG;
        g.beginPath();
        ell(g, 0, irRy * 0.50, irRx * 0.86, irRy * 0.48);
        g.fill();

        // Crisp luminous lower-rim crescent arc (iconic HoYoverse jewel-eye reflection!)
        g.strokeStyle = rgba('#ffffff', 0.72);
        g.lineWidth = 1.6;
        g.lineCap = 'round';
        g.beginPath();
        ell(g, 0, irRy * 0.16, irRx * 0.72, irRy * 0.68, 0, Math.PI * 0.22, Math.PI * 0.78);
        g.stroke();

        // Deep velvety upper eyelid cast shadow across top 38% of iris (dramatic Genshin jewel contrast!)
        const topSh = g.createLinearGradient(0, -irRy, 0, -irRy * 0.02);
        topSh.addColorStop(0, rgba('#080416', 0.82));
        topSh.addColorStop(0.62, rgba(cfg.eyeDark, 0.52));
        topSh.addColorStop(1, rgba(cfg.eyeDark, 0));
        g.fillStyle = topSh;
        g.fillRect(-irRx - 2, -irRy - 2, irRx * 2 + 4, irRy * 1.08);

        // Luminous thin inner gemstone halo ring around pupil
        g.strokeStyle = rgba(cfg.eyeGlow, 0.72);
        g.lineWidth = 1.3;
        g.beginPath();
        ell(g, 0, 0.5, irRx * 0.62, irRy * 0.62);
        g.stroke();

        // Sharp deep jewel-indigo pupil (NOT dead flat black!)
        const pupScale = isSurprised ? 0.32 : isDetermined ? 0.40 : 0.43;
        g.fillStyle = mixHex(cfg.eyeDark, '#090416', 0.78);
        g.beginPath();
        ell(g, 0, 0.4, irRx * pupScale, irRy * pupScale * 1.08);
        g.fill();

        // Subtle luminous inner diamond micro-glint inside pupil/lower iris
        g.fillStyle = rgba(cfg.eyeGlow, 0.52);
        g.beginPath();
        ell(g, 0, 2.2, irRx * pupScale * 0.48, irRy * pupScale * 0.36);
        g.fill();
        if (pose.vision) {
          drawFourPointStar(g, 0, irRy * 0.56, 3.2 * sx, '#ffffff', 0.78);
        }

        g.restore(); // end iris clip

        // Soft limbal outer iris ring (richer at top, gossamer at bottom)
        g.strokeStyle = rgba(cfg.eyeDark, 0.82);
        g.lineWidth = 1.65;
        g.beginPath();
        ell(g, 0, 0, irRx, irRy);
        g.stroke();

        // 3) Crisp Twin Asymmetric Genshin Catchlights + 4-Point Star / Diamond Micro-Glints!
        g.fillStyle = 'rgba(255, 255, 255, 0.98)';
        g.beginPath();
        ell(g, -irRx * 0.42, -irRy * 0.36, 4.7 * sx, 3.5, -0.35);
        g.fill();

        g.fillStyle = 'rgba(255, 255, 255, 0.94)';
        g.beginPath();
        g.arc(irRx * 0.44, irRy * 0.34, 2.3 * sx, 0, TAU);
        g.fill();

        // Crisp 4-point star glint + tiny diamond micro-sparkle
        drawFourPointStar(g, irRx * 0.48, -irRy * 0.25, 4.3 * sx, '#ffffff', isSmile || isDetermined ? 0.98 : 0.88);
        g.fillStyle = 'rgba(255, 252, 232, 0.92)';
        g.beginPath();
        g.moveTo(-irRx * 0.32, irRy * 0.42 - 2.2);
        g.lineTo(-irRx * 0.32 + 1.8 * sx, irRy * 0.42);
        g.lineTo(-irRx * 0.32, irRy * 0.42 + 2.2);
        g.lineTo(-irRx * 0.32 - 1.8 * sx, irRy * 0.42);
        g.closePath();
        g.fill();

        // Soft shimmering tear glint when sad
        if (isSad) {
          g.fillStyle = 'rgba(255, 255, 255, 0.85)';
          g.beginPath();
          ell(g, -irRx * 0.46, irRy * 0.64, 3.2 * sx, 1.8, 0.25);
          g.fill();
          g.fillStyle = 'rgba(220, 240, 255, 0.65)';
          g.beginPath();
          g.arc(irRx * 0.56, irRy * 0.62, 2.0, 0, TAU);
          g.fill();
        }

        g.restore(); // end iris translate
        g.restore(); // end eye clip

        // 4) Refined Double-Layered Calligraphic Genshin Eyelashes (primary dark ribbon + warm tinted fold & outer double-wing!)
        const thick = pose.isFemale ? 7.4 : pose.isKid ? 6.0 : 5.2;
        const wingX = outX + s * (pose.isFemale ? 8.4 : 4.2);
        const wingY = -2.6 + outerTilt - (pose.isFemale ? 4.2 : 1.2);

        // Layer 4a: Subtle secondary warm-tinted lash root aura hugging upper lid
        g.strokeStyle = rgba(mixHex(lashInk, cfg.eyeMain, 0.42), pose.isFemale ? 0.68 : 0.44);
        g.lineWidth = pose.isFemale ? 3.2 : 2.2;
        g.lineCap = 'round';
        g.beginPath();
        g.moveTo(inX * 0.72, topY - 1.2);
        g.bezierCurveTo(inX * 0.22, topY - thick - 2.6, outX * 0.56, topY - thick - 2.2, wingX + s * 1.4, wingY - 1.6);
        g.stroke();

        // Layer 4b: Primary sculpted variable-weight calligraphic lash ribbon
        g.fillStyle = lashInk;
        g.beginPath();
        g.moveTo(inX - s * 1.2, 3.6);
        g.bezierCurveTo(inX * 0.35, topY - thick - 1.2, outX * 0.48, topY - thick - 0.6, wingX, wingY);
        g.quadraticCurveTo(outX + s * 1.2, 0.2 + outerTilt, outX - s * 0.8, 0.2 + outerTilt);
        g.bezierCurveTo(outX * 0.45, topY - 0.4, inX * 0.42, topY - 0.6, inX - s * 1.2, 3.6);
        g.closePath();
        g.fill();

        // Colored luminous inner lash highlight streak tucked inside upper lash (signature HoYoverse detail!)
        g.strokeStyle = rgba(cfg.eyeGlow, pose.isFemale ? 0.68 : 0.40);
        g.lineWidth = 1.5;
        g.lineCap = 'round';
        g.beginPath();
        g.moveTo(-s * ew * 0.30, topY - thick * 0.42);
        g.quadraticCurveTo(s * ew * 0.16, topY - thick * 0.56, s * ew * 0.68, topY - thick * 0.22 + outerTilt * 0.4);
        g.stroke();

        // Delicate tapered double-layered outer lash wisps
        g.strokeStyle = lashInk;
        g.lineCap = 'round';
        if (pose.isFemale) {
          g.lineWidth = 1.95;
          g.beginPath();
          g.moveTo(outX - s * 1.5, -2.5 + outerTilt);
          g.quadraticCurveTo(outX + s * 4.8, -5.2 + outerTilt, outX + s * 9.0, -8.4 + outerTilt);
          g.stroke();
          g.lineWidth = 1.45;
          g.beginPath();
          g.moveTo(outX - s * 5.2, -5.8 + outerTilt * 0.7);
          g.quadraticCurveTo(outX + s * 0.8, -9.6 + outerTilt * 0.7, outX + s * 4.8, -13.0 + outerTilt * 0.7);
          g.stroke();
          // Fine second lower-outer feathered lash & subtle corner lash
          g.lineWidth = 1.15;
          g.strokeStyle = rgba(lashInk, 0.72);
          g.beginPath();
          g.moveTo(outX - s * 3.5, botY * 0.62);
          g.lineTo(outX + s * 1.8, botY * 0.84);
          g.moveTo(outX - s * 7.2, botY * 0.88);
          g.lineTo(outX - s * 5.2, botY * 1.16);
          g.stroke();
        } else {
          g.lineWidth = 1.6;
          g.beginPath();
          g.moveTo(outX - s * 1.0, -1.6 + outerTilt);
          g.lineTo(outX + s * 4.8, -3.8 + outerTilt);
          g.stroke();
          g.lineWidth = 1.1;
          g.strokeStyle = rgba(lashInk, 0.65);
          g.beginPath();
          g.moveTo(outX - s * 3.8, -4.8 + outerTilt * 0.7);
          g.lineTo(outX + s * 1.2, -7.2 + outerTilt * 0.7);
          g.stroke();
        }

        // 5) Delicate Tapered Lower Lid Accent (outer 62% only -> luminous open anime feel!)
        g.strokeStyle = rgba(pose.skinInk, 0.56);
        g.lineWidth = 1.35;
        g.beginPath();
        g.moveTo(-s * ew * 0.12, botY + 1.2);
        g.quadraticCurveTo(s * ew * 0.48, botY + 1.8, outX - s * 2.2, botY * 0.52);
        g.stroke();

        // Soft warm under-eye contour (aegyo-sal)
        g.strokeStyle = rgba(pose.skinShade, 0.52);
        g.lineWidth = 1.4;
        g.beginPath();
        g.moveTo(-s * ew * 0.45, botY + 5.8);
        g.quadraticCurveTo(0, botY + 7.6, s * ew * 0.55, botY + 5.2);
        g.stroke();

        // 6) Crisp Delicate Double-Eyelid Crease (Futae)
        g.strokeStyle = rgba(pose.skinInk, 0.55);
        g.lineWidth = 1.25;
        g.beginPath();
        g.moveTo(inX * 0.78, topY - thick - 4.2);
        g.quadraticCurveTo(0, topY - thick - 8.2, outX * 0.88, topY - thick - 3.6 + outerTilt * 0.45);
        g.stroke();
      } else {
        // Graceful Calligraphic Closed / Happy-Arch Blinking Eye
        const archY = isSmile ? -10.5 : 6.2;
        g.fillStyle = lashInk;
        g.beginPath();
        g.moveTo(-s * ew * 0.92, 2.5);
        g.quadraticCurveTo(0, archY - 4.2, s * ew * 1.04, 0.5);
        g.quadraticCurveTo(0, archY + 0.6, -s * ew * 0.92, 2.5);
        g.closePath();
        g.fill();
        if (pose.isFemale) {
          g.strokeStyle = lashInk;
          g.lineWidth = 1.6;
          g.beginPath();
          g.moveTo(s * ew * 0.96, 0.5);
          g.lineTo(s * ew * 1.22, isSmile ? -3.5 : -1.5);
          g.stroke();
        }
      }

      g.restore();
    });

    // 4B.3 Expressive Anime Mouth & Natural Lip-Sync (with glossy lower lip tint!)
    const mx = fx + pose.turn * 4;
    const my = pose.chinY - (pose.isFemale ? 33 : pose.isBroad ? 40 : 37);
    const lipInk = pose.isFemale ? '#843448' : '#6c343c';

    // Subtle soft lower-lip coral/rose tint shadow underneath mouth
    if (pose.isFemale && talkOpen <= 0.14) {
      const lg = g.createRadialGradient(mx, my + 5.2, 1, mx, my + 5.2, 11);
      lg.addColorStop(0, rgba(pose.lipCol, 0.45));
      lg.addColorStop(1, rgba(pose.lipCol, 0));
      g.fillStyle = lg;
      g.beginPath();
      ell(g, mx, my + 5.2, 10.5, 4.2);
      g.fill();
      // Tiny luminous lip-gloss highlight dot!
      g.fillStyle = 'rgba(255,255,255,0.62)';
      g.beginPath();
      ell(g, mx - 1.5, my + 4.8, 2.8, 1.1);
      g.fill();
    }

    g.strokeStyle = lipInk;
    g.lineCap = 'round';
    g.lineJoin = 'round';

    if (talkOpen > 0.12) {
      // Natural contoured anime speaking mouth (clipped interior + curved teeth + warm tongue!)
      const mw = (isSmile ? 14.5 : isSurprised ? 10.2 : isSad ? 10.8 : 13.0) * (pose.isBroad ? 1.12 : 1.0);
      const mh = 3.2 + talkOpen * (isSmile ? 10.5 : isSurprised ? 9.5 : 8.2);

      const traceMouth = () => {
        g.beginPath();
        if (isSmile) {
          g.moveTo(mx - mw, my - 1.5);
          g.quadraticCurveTo(mx, my + 2.2, mx + mw, my - 2.0);
          g.bezierCurveTo(mx + mw * 0.84, my + mh * 1.15, mx - mw * 0.84, my + mh * 1.15, mx - mw, my - 1.5);
        } else if (isSurprised) {
          ell(g, mx, my + mh * 0.25, mw * 0.68, mh * 0.86);
        } else {
          g.moveTo(mx - mw * 0.92, my);
          g.quadraticCurveTo(mx, my - 2.2, mx + mw * 0.92, my - 0.5);
          g.bezierCurveTo(mx + mw * 0.72, my + mh * 1.08, mx - mw * 0.72, my + mh * 1.08, mx - mw * 0.92, my);
        }
        g.closePath();
      };

      const mGrad = g.createLinearGradient(mx, my - 3, mx, my + mh + 3);
      mGrad.addColorStop(0, '#5a1828');
      mGrad.addColorStop(0.55, '#962f46');
      mGrad.addColorStop(1, '#c44d64');
      traceMouth();
      g.fillStyle = mGrad;
      g.fill();

      g.save();
      traceMouth();
      g.clip();
      // Soft coral curved tongue highlight
      g.fillStyle = '#f28aa0';
      g.beginPath();
      ell(g, mx, my + mh * 0.88, mw * 0.68, mh * 0.52);
      g.fill();
      // Subtle curved ivory upper teeth hint
      g.fillStyle = '#fff9f8';
      g.beginPath();
      g.moveTo(mx - mw * 0.75, my - 3);
      g.lineTo(mx + mw * 0.75, my - 3);
      g.quadraticCurveTo(mx, my + 4.0, mx - mw * 0.75, my - 3);
      g.closePath();
      g.fill();
      g.restore();

      traceMouth();
      g.lineWidth = 1.7;
      g.stroke();
    } else if (isSurprised) {
      const mG = g.createRadialGradient(mx, my + 2, 1, mx, my + 2, 8);
      mG.addColorStop(0, '#c85068');
      mG.addColorStop(1, '#7a2236');
      g.fillStyle = mG;
      g.lineWidth = 1.6;
      g.beginPath();
      ell(g, mx, my + 2.2, 6.2, 7.6);
      g.fill();
      g.stroke();
    } else if (isSmile) {
      g.lineWidth = pose.isFemale ? 2.0 : 2.2;
      g.beginPath();
      g.moveTo(mx - 14.5, my - 1.2);
      g.quadraticCurveTo(mx, my + (pose.isFemale ? 9.5 : 8.0), mx + 15.5, my - 2.2);
      g.stroke();
      // Subtle warm shadow under lower lip
      g.strokeStyle = rgba(pose.skinDeep, 0.42);
      g.lineWidth = 1.3;
      g.beginPath();
      g.moveTo(mx - 5, my + 9.2);
      g.quadraticCurveTo(mx, my + 10.6, mx + 5, my + 9.0);
      g.stroke();
    } else if (isSad) {
      g.lineWidth = 1.9;
      g.beginPath();
      g.moveTo(mx - 12.5, my + 4.8);
      g.quadraticCurveTo(mx, my - 2.2, mx + 12.0, my + 4.4);
      g.stroke();
    } else if (isDetermined) {
      g.lineWidth = 2.1;
      g.beginPath();
      g.moveTo(mx - 13.5, my + 2.4);
      g.quadraticCurveTo(mx - 1, my - 1.5, mx + 15.5, my - 3.6);
      g.stroke();
    } else if (isSerious) {
      g.lineWidth = 2.0;
      g.beginPath();
      g.moveTo(mx - 12.5, my + 1.8);
      g.quadraticCurveTo(mx, my + 0.4, mx + 12.5, my + 1.4);
      g.stroke();
    } else {
      // Serene graceful neutral anime mouth (tiny break/taper for delicacy!)
      g.lineWidth = pose.isFemale ? 1.85 : 2.0;
      g.beginPath();
      g.moveTo(mx - 12.0, my + 0.6);
      g.quadraticCurveTo(mx, my + (pose.isFemale ? 4.4 : 3.0), mx + 12.5, my - 0.2);
      g.stroke();
    }

    // 4B.4 Elder Genkei's Noble Sweeping Silver Mustache & Braided White Beard!
    if (pose.isElder) {
      const beardG = g.createLinearGradient(mx, my - 8, mx, my + 175);
      beardG.addColorStop(0, '#ffffff');
      beardG.addColorStop(0.55, '#e8eef9');
      beardG.addColorStop(1, '#b6c2dc');

      // Flowing sculpted braided white beard hanging from chin (below mouth!)
      g.fillStyle = beardG;
      g.strokeStyle = rgba(pose.hairInk, 0.68);
      g.lineWidth = 1.4;
      g.beginPath();
      g.moveTo(mx - 26, my + 24);
      g.bezierCurveTo(mx - 32, my + 95, mx - 18, my + 146, mx + 1, my + 186);
      g.bezierCurveTo(mx + 20, my + 146, mx + 32, my + 95, mx + 26, my + 24);
      g.quadraticCurveTo(mx, my + 34, mx - 26, my + 24);
      g.closePath();
      g.fill();
      g.stroke();

      // Subtle braided diagonal overlap lines inside beard
      g.strokeStyle = rgba('#7e8cb4', 0.42);
      g.lineWidth = 1.3;
      for (let b = 0; b < 4; b++) {
        const by = my + 58 + b * 24;
        g.beginPath();
        g.moveTo(mx - 15 + b * 1.5, by);
        g.quadraticCurveTo(mx, by + 12, mx + 15 - b * 1.5, by);
        g.stroke();
      }
      // Golden-crimson ceremonial beard clasp
      g.fillStyle = '#e8b64c';
      g.strokeStyle = '#684016';
      g.lineWidth = 1.3;
      g.beginPath();
      rrect(g, mx - 12, my + 132, 24, 10, 3);
      g.fill();
      g.stroke();

      // Sweeping dignified silver mustache framing upper lip cleanly
      [-1, 1].forEach((s) => {
        g.fillStyle = beardG;
        g.strokeStyle = rgba(pose.hairInk, 0.65);
        g.lineWidth = 1.3;
        g.beginPath();
        g.moveTo(mx, my - 9);
        g.bezierCurveTo(mx + s * 22, my - 13, mx + s * 42, my - 3, mx + s * 52, my + 12);
        g.bezierCurveTo(mx + s * 34, my + 14, mx + s * 16, my + 4, mx, my - 1);
        g.closePath();
        g.fill();
        g.stroke();
      });
    }

    g.restore();

    // Draw crisp full-opacity eyebrows beneath bangs
    drawEyebrows(g, cfg, pose, expr, 1.0);
  }

  /* Helper: Expressive Calligraphic Eyebrows (also drawn subtly over bangs for authentic anime emotion!) */
  function drawEyebrows(g, cfg, pose, expr, alpha = 1.0) {
    const fx = pose.fx;
    const isSurprised = expr === 'surprised';
    const isSerious = expr === 'serious';
    const isDetermined = expr === 'determined';
    const isSad = expr === 'sad';
    const isSmile = expr === 'smile';
    const baseEyeH = pose.eyeH * (isSurprised ? 1.15 : isSerious ? 0.84 : isDetermined ? 0.90 : 1.0);

    const eyesSpec = [
      { s: -1, ex: fx - pose.eyeSpan * 1.04, ey: pose.eyeY, sx: 1.04 },
      { s:  1, ex: fx + pose.eyeSpan * 0.94, ey: pose.eyeY - 0.5, sx: 0.92 }
    ];

    g.save();
    g.globalAlpha = clamp(alpha, 0, 1);
    applyHeadTilt(g, pose);

    eyesSpec.forEach(({ s, ex, ey, sx }) => {
      const ew = pose.eyeW * 0.84 * sx;
      g.save();
      g.translate(ex, ey);

      let bInY = -baseEyeH - 13.5;
      let bOutY = -baseEyeH - 16.0;
      if (isSerious)         { bInY += 8.2;  bOutY -= 2.8; }
      else if (isDetermined) { bInY += 9.5;  bOutY -= 4.8; }
      else if (isSurprised)  { bInY -= 8.0;  bOutY -= 6.5; }
      else if (isSad)        { bInY -= 6.5;  bOutY += 8.0; }
      else if (isSmile)      { bInY -= 3.2;  bOutY -= 1.8; }

      const browCol = pose.isElder ? '#f2f6ff' : mixHex(cfg.hair, pose.hairDeep, 0.42);
      const browThick = pose.isBroad ? 7.0 : pose.isElder ? 7.6 : pose.isFemale ? 2.8 : 4.3;
      const bInX = -s * ew * 0.94;
      const bOutX = s * ew * 1.18;
      const bPeakX = s * ew * 0.28;
      const bMidY = (bInY + bOutY) * 0.5 - (pose.isFemale ? 4.6 : 3.4);

      // Calligraphic Genshin tapered eyebrow (soft inner head -> graceful arch -> razor-fine outer tail!)
      const browG = g.createLinearGradient(bInX, bInY, bOutX, bOutY);
      browG.addColorStop(0, rgba(browCol, 0.82));
      browG.addColorStop(0.28, browCol);
      browG.addColorStop(1, rgba(browCol, 0.94));
      g.fillStyle = browG;
      g.beginPath();
      g.moveTo(bInX, bInY + browThick * 0.12);
      g.bezierCurveTo(bInX + s * 5, bMidY - browThick * 0.72, bPeakX, bMidY - browThick * 0.62, bOutX, bOutY + 0.5);
      g.bezierCurveTo(bPeakX, bMidY + browThick * 0.28, bInX + s * 6, bInY + browThick * 0.68, bInX + s * 1.2, bInY + browThick * 0.58);
      g.closePath();
      g.fill();

      // Delicate sunlit upper brow edge sheen (females / light hair)
      if (!pose.isBroad) {
        g.strokeStyle = rgba(cfg.hairHi, 0.26);
        g.lineWidth = 0.9;
        g.beginPath();
        g.moveTo(bInX + s * 3, bInY - 0.3);
        g.quadraticCurveTo(bPeakX, bMidY - browThick * 0.45, bOutX - s * 4, bOutY);
        g.stroke();
      }
      if (pose.isElder) {
        g.strokeStyle = rgba(pose.hairInk, 0.58);
        g.lineWidth = 1.1;
        g.stroke();
        g.fillStyle = '#ffffff';
        g.beginPath();
        g.moveTo(bOutX - s * 4, bOutY - 1);
        g.quadraticCurveTo(bOutX + s * 10, bOutY + 1, bOutX + s * 14, bOutY + 7);
        g.quadraticCurveTo(bOutX + s * 4, bOutY + 6, bOutX - s * 6, bOutY + 3);
        g.closePath();
        g.fill();
      }
      g.restore();
    });
    g.restore();
  }

  /* Helper: Crisp Double-Ribbon Genshin Impact Angel-Ring Specular Sheen (must be called inside hair clip!) */
  function drawAngelRing(g, cfg, pose, centerY = 156, radiusX = 82) {
    const cx = pose.cx;
    g.save();

    // 1. Soft translucent airbrush crown glow following head dome curvature
    const softG = g.createLinearGradient(cx - radiusX, centerY, cx + radiusX, centerY);
    softG.addColorStop(0, rgba(cfg.hairHi, 0));
    softG.addColorStop(0.22, rgba(cfg.hairHi, 0.32));
    softG.addColorStop(0.50, rgba('#ffffff', 0.38));
    softG.addColorStop(0.78, rgba(cfg.hairHi, 0.30));
    softG.addColorStop(1, rgba(cfg.hairHi, 0));
    g.strokeStyle = softG;
    g.lineWidth = 24;
    g.lineCap = 'round';
    g.beginPath();
    g.moveTo(cx - radiusX * 0.92, centerY + 18);
    g.quadraticCurveTo(cx, centerY - 22, cx + radiusX * 0.92, centerY + 16);
    g.stroke();

    // 2. Primary Crisp Genshin Scalloped Glossy Angel-Ring Ribbon (razor-clean M-wave peaks!)
    const ribbonG = g.createLinearGradient(cx - radiusX * 0.88, centerY, cx + radiusX * 0.88, centerY);
    ribbonG.addColorStop(0, rgba(cfg.hairHi, 0.04));
    ribbonG.addColorStop(0.22, rgba(cfg.hairHi, 0.68));
    ribbonG.addColorStop(0.46, rgba('#ffffff', 0.88));
    ribbonG.addColorStop(0.70, rgba(cfg.hairHi, 0.64));
    ribbonG.addColorStop(1, rgba(cfg.hairHi, 0.04));

    const drawScallopedBand = (yOff, scaleThick, phaseShift, fillStyle) => {
      const ptsTop = [];
      const ptsBot = [];
      const steps = 32;
      for (let i = 0; i <= steps; i++) {
        const u = i / steps;
        const t = u * 2 - 1;
        const x = cx + t * radiusX * 0.92;
        const domeY = centerY + yOff - (1 - t * t) * 18;
        const wave = Math.sin(u * Math.PI * 5.6 + phaseShift) * 3.8 + Math.cos(u * Math.PI * 11.2 + phaseShift) * 1.5;
        const edgeTaper = Math.sin(u * Math.PI);
        const thick = (2.8 + Math.max(0, Math.sin(u * Math.PI * 5.6 + 0.45 + phaseShift)) * 5.4) * edgeTaper * scaleThick;
        ptsTop.push([x, domeY + wave - thick]);
        ptsBot.push([x, domeY + wave + thick * 0.82]);
      }
      g.fillStyle = fillStyle;
      g.beginPath();
      g.moveTo(ptsTop[0][0], ptsTop[0][1]);
      for (let i = 1; i <= steps; i++) g.lineTo(ptsTop[i][0], ptsTop[i][1]);
      for (let i = steps; i >= 0; i--) g.lineTo(ptsBot[i][0], ptsBot[i][1]);
      g.closePath();
      g.fill();
    };

    drawScallopedBand(-2, 1.0, 0, ribbonG);

    // 3. Secondary Parallel Genshin Double-Ribbon Hair Halo (iconic HoYoverse twin sheen band!)
    const ribbon2G = g.createLinearGradient(cx - radiusX * 0.80, centerY + 12, cx + radiusX * 0.80, centerY + 12);
    ribbon2G.addColorStop(0, rgba(pose.rimCol, 0));
    ribbon2G.addColorStop(0.24, rgba(pose.rimCol, 0.42));
    ribbon2G.addColorStop(0.50, rgba('#ffffff', 0.56));
    ribbon2G.addColorStop(0.76, rgba(cfg.hairHi, 0.38));
    ribbon2G.addColorStop(1, rgba(cfg.hairHi, 0));
    drawScallopedBand(12.5, 0.48, 0.38, ribbon2G);

    // 4. Delicate vertical silky specular hair-comb fibers bridging the double ribbons
    g.strokeStyle = rgba('#ffffff', 0.36);
    g.lineWidth = 1.2;
    g.lineCap = 'round';
    for (let i = -6; i <= 6; i++) {
      const t = i / 7;
      const sx = cx + t * radiusX * 0.78;
      const sy = centerY - (1 - t * t) * 17;
      g.beginPath();
      g.moveTo(sx, sy - 11);
      g.quadraticCurveTo(sx + t * 4, sy + 2, sx + t * 8, sy + 18);
      g.stroke();
    }
    g.restore();
  }

  /* Helper: Paint Cohesive Front Hair Mass with Clipped Strand Depth Grooves, Bounce Tint & Angel-Ring! */
  function paintUnifiedHairMass(g, cfg, pose, tracePath, opts = {}) {
    const cx = pose.cx;
    const partX = opts.partX != null ? opts.partX : cx - 6;
    const partY = opts.partY != null ? opts.partY : 104;
    const hGrad = opts.grad || (() => {
      const gr = g.createLinearGradient(cx - 24, 92, cx + 28, 390);
      gr.addColorStop(0, mixHex(cfg.hairMid, cfg.hairHi, 0.22));
      gr.addColorStop(0.28, cfg.hairMid);
      gr.addColorStop(0.68, cfg.hair);
      gr.addColorStop(0.92, pose.hairDeep);
      gr.addColorStop(1, pose.hairTip);
      return gr;
    })();

    g.save();
    tracePath();
    g.fillStyle = hGrad;
    g.fill();

    // Clipped painterly internal sculpting (strand grooves, forehead skin-bounce tint, angel-ring, rim glow!)
    g.save();
    tracePath();
    g.clip();

    // Warm translucent forehead skin-bounce warmth near bang tips (classic Makoto Shinkai anime magic!)
    const tipGlow = g.createRadialGradient(pose.fx, pose.eyeY - 12, 12, pose.fx, pose.eyeY - 18, 108);
    tipGlow.addColorStop(0, rgba(pose.skinMid, opts.skinBounce != null ? opts.skinBounce : 0.24));
    tipGlow.addColorStop(0.55, rgba(pose.skinShade, 0.10));
    tipGlow.addColorStop(1, rgba(pose.skinShade, 0));
    g.fillStyle = tipGlow;
    g.fillRect(cx - 140, 140, 280, 140);

    // Sweeping organic internal strand shadow grooves radiating from hair part
    const grooveXs = opts.grooves || [-82, -56, -32, -8, 16, 40, 64, 86];
    grooveXs.forEach((gx, idx) => {
      const endX = cx + gx * 1.18;
      const endY = Math.abs(gx) > 66 ? 410 : 238;
      g.strokeStyle = idx % 2 === 0 ? rgba(pose.hairDeep, 0.36) : rgba(cfg.hairHi, 0.16);
      g.lineWidth = idx % 2 === 0 ? 4.2 : 2.2;
      g.lineCap = 'round';
      g.beginPath();
      g.moveTo(partX + gx * 0.28, partY + 8);
      g.bezierCurveTo(cx + gx * 0.85, 165, cx + gx * 1.08, (175 + endY) * 0.5, endX, endY);
      g.stroke();
    });

    // Subtle deeper cool core shadow along far right crown side
    const sideCore = g.createLinearGradient(cx + 26, 120, cx + 120, 320);
    sideCore.addColorStop(0, rgba(pose.hairDeep, 0));
    sideCore.addColorStop(1, rgba(pose.hairDeep, 0.42));
    g.fillStyle = sideCore;
    g.fillRect(cx, 80, 145, 380);

    // Sweeping glossy Anime Angel-Ring Specular Sheen (100% clipped cleanly inside hair!)
    if (!opts.noAngelRing) {
      drawAngelRing(g, cfg, pose, opts.ringY || 156, opts.ringRx || 82);
    }

    // Subtle feathered Makoto Shinkai crown rim light (delicate, never a thick solid stripe!)
    g.strokeStyle = rgba(pose.rimCol, 0.36);
    g.lineWidth = 2.6;
    g.lineCap = 'round';
    g.beginPath();
    g.moveTo(cx - 96, 212);
    g.bezierCurveTo(cx - 102, 132, cx - 50, 98, cx + 14, 98);
    g.stroke();

    g.restore(); // end hair clip

    // Crisp refined colored ink outline around outer hair silhouette (never harsh black!)
    tracePath();
    g.strokeStyle = rgba(pose.hairInk, 0.78);
    g.lineWidth = 1.45;
    g.lineJoin = 'round';
    g.stroke();
    g.restore();
  }

  /* LAYER 5 (Cached Foreground Overlay): Unified Lush Front Hair, Wispy Bangs, Angel-Ring, Headgear & Film Polish */
  function drawFrontHairAndForeground(g, cfg, pose, expr) {
    const hs = cfg.hairStyle;
    const cx = pose.cx;

    const hGrad = g.createLinearGradient(cx - 24, 92, cx + 28, 390);
    hGrad.addColorStop(0, mixHex(cfg.hairMid, cfg.hairHi, 0.24));
    hGrad.addColorStop(0.28, cfg.hairMid);
    hGrad.addColorStop(0.68, cfg.hair);
    hGrad.addColorStop(0.92, pose.hairDeep);
    hGrad.addColorStop(1, pose.hairTip);

    const wispOpt = (extra = {}) => ({
      fill: hGrad,
      shade: rgba(pose.hairDeep, 0.36),
      hi: rgba(cfg.hairHi, 0.35),
      ink: rgba(pose.hairInk, 0.72),
      lw: 1.1,
      ...extra
    });

    g.save();
    applyHeadTilt(g, pose);

    if (hs === 'hime') {
      // AYAKA: Unified Lush Raven Hime Hair + Curved Sweeping Bangs + Cheek Side-Locks + Golden Sakura Kanzashi!
      const traceAyakaFront = () => {
        g.beginPath();
        // Smooth high crown dome
        g.moveTo(154, 212);
        g.bezierCurveTo(148, 114, 206, 92, 258, 94);
        g.bezierCurveTo(312, 92, 364, 118, 358, 212);
        // Right (far) graceful hime cheek-framing side-lock draping past shoulder
        g.bezierCurveTo(368, 286, 360, 362, 342, 434);
        g.quadraticCurveTo(334, 412, 330, 386);
        g.bezierCurveTo(340, 326, 342, 268, 332, 218);
        // Razor-tapered delicate anime hime bangs (crisp pointed wisps + airy parting -> eyes & brows shine!)
        g.quadraticCurveTo(324, 228, 317, 224);
        g.lineTo(311, 200);
        g.quadraticCurveTo(306, 216, 299, 224);
        g.quadraticCurveTo(296, 210, 291, 198);
        g.quadraticCurveTo(284, 216, 276, 222);
        g.quadraticCurveTo(274, 206, 269, 196);
        // Delicate slender central nose-bridge wisp curving between eyes
        g.quadraticCurveTo(264, 224, 258, 232);
        g.quadraticCurveTo(254, 216, 249, 196);
        g.quadraticCurveTo(242, 212, 235, 222);
        g.quadraticCurveTo(232, 206, 226, 196);
        g.quadraticCurveTo(216, 216, 208, 224);
        g.quadraticCurveTo(205, 208, 199, 199);
        g.quadraticCurveTo(192, 218, 184, 224);
        // Left (near) lush hime cheek-framing side-lock curving down along collarbone
        g.bezierCurveTo(172, 268, 174, 330, 184, 396);
        g.quadraticCurveTo(178, 422, 168, 444);
        g.bezierCurveTo(148, 364, 144, 286, 154, 212);
        g.closePath();
      };
      paintUnifiedHairMass(g, cfg, pose, traceAyakaFront, { ringY: 158, ringRx: 86, skinBounce: 0.26 });

      // 3 Delicate airy micro-wisps framing cheeks & temples (natural hand-drawn finish!)
      drawHairLock(g, [182, 198], [174, 258], [182, 314], [198, 354], 10, 7, 0, wispOpt({ alpha: 0.88 }));
      drawHairLock(g, [332, 198], [338, 254], [330, 306], [316, 344], 9, 6, 0, wispOpt({ alpha: 0.86, shadeSide: -1 }));
      drawHairLock(g, [252, 152], [250, 186], [256, 216], [262, 236], 10, 6, 0, wispOpt({ alpha: 0.82 }));

      // Ornate Golden Sakura Kanzashi Hairpin + Crimson Silk Ribbon + Hanging Bira-Bira Pearl Tassels!
      g.save();
      g.translate(162, 152);
      g.rotate(-0.18);
      const rBowG = g.createLinearGradient(-28, -12, 28, 12);
      rBowG.addColorStop(0, '#f2486c');
      rBowG.addColorStop(0.55, '#c61e42');
      rBowG.addColorStop(1, '#7a0e28');
      g.fillStyle = rBowG;
      g.strokeStyle = '#5c0c20';
      g.lineWidth = 1.3;
      g.beginPath();
      ell(g, -19, 5, 20, 10.5, -0.42);
      ell(g, 19, -3, 20, 10.5, 0.36);
      g.fill();
      g.stroke();

      g.strokeStyle = '#ffe088';
      g.lineWidth = 1.6;
      g.beginPath();
      g.moveTo(-6, 14);
      g.quadraticCurveTo(-12, 42, -14, 70);
      g.moveTo(4, 14);
      g.quadraticCurveTo(2, 38, 0, 58);
      g.moveTo(13, 12);
      g.quadraticCurveTo(14, 30, 12, 46);
      g.stroke();
      [[-14, 72, 4.4], [0, 60, 3.8], [12, 48, 3.4]].forEach(([px, py, pr]) => {
        const pG = g.createRadialGradient(px - 1, py - 1, 0.5, px, py, pr);
        pG.addColorStop(0, '#ffffff');
        pG.addColorStop(0.65, '#ffe2ee');
        pG.addColorStop(1, '#d88aa8');
        g.fillStyle = pG;
        g.beginPath();
        g.arc(px, py, pr, 0, TAU);
        g.fill();
      });
      drawSakuraPetal(g, -12, 44, 6.8, 0.2, '#fff4f8', '#ff9ec7', 0.96);
      drawSakuraPetal(g, 2, 38, 5.8, -0.25, '#fff4f8', '#ffb2d6', 0.96);

      for (let p = 0; p < 5; p++) {
        const a = (p * TAU) / 5 - Math.PI / 2;
        drawSakuraPetal(g, Math.cos(a) * 14.5, Math.sin(a) * 14.5, 12.5, a + Math.PI / 2, '#fff8fb', '#ff9cc6', 0.98);
      }
      const stG = g.createRadialGradient(-2, -2, 1, 0, 0, 7.5);
      stG.addColorStop(0, '#fff9d4');
      stG.addColorStop(0.6, '#ffd268');
      stG.addColorStop(1, '#b87a20');
      g.fillStyle = stG;
      g.strokeStyle = '#7c4c18';
      g.lineWidth = 1.1;
      g.beginPath();
      g.arc(0, 0, 7, 0, TAU);
      g.fill();
      g.stroke();
      g.restore();
    } else if (hs === 'twintail') {
      // SORA: Fluffy Golden-Honey Unified Front Bangs + Bouncy Cheek Curls + Tilted Beret & Brass Goggles!
      const soraHairG = g.createLinearGradient(cx - 20, 100, cx + 20, 355);
      soraHairG.addColorStop(0, '#fff2ba');
      soraHairG.addColorStop(0.35, cfg.hairMid);
      soraHairG.addColorStop(0.75, cfg.hair);
      soraHairG.addColorStop(1, '#c87b22');

      const traceSoraFront = () => {
        g.beginPath();
        g.moveTo(154, 212);
        g.bezierCurveTo(150, 118, 206, 98, 256, 100);
        g.bezierCurveTo(308, 98, 360, 120, 356, 212);
        // Right curly cheek lock
        g.bezierCurveTo(364, 272, 352, 326, 326, 360);
        g.quadraticCurveTo(334, 324, 330, 294);
        g.bezierCurveTo(338, 260, 338, 232, 330, 212);
        // Lively tapered golden wispy bangs (sharp graceful anime tips!)
        g.quadraticCurveTo(320, 226, 312, 222);
        g.quadraticCurveTo(308, 206, 303, 198);
        g.quadraticCurveTo(296, 216, 286, 222);
        g.quadraticCurveTo(282, 206, 276, 196);
        g.quadraticCurveTo(268, 224, 258, 232);
        g.quadraticCurveTo(254, 212, 248, 196);
        g.quadraticCurveTo(238, 214, 228, 222);
        g.quadraticCurveTo(224, 206, 217, 198);
        g.quadraticCurveTo(206, 216, 196, 224);
        g.quadraticCurveTo(192, 210, 184, 216);
        // Left curly cheek lock
        g.bezierCurveTo(176, 242, 178, 274, 188, 304);
        g.quadraticCurveTo(182, 334, 188, 364);
        g.bezierCurveTo(158, 328, 148, 272, 154, 212);
        g.closePath();
      };
      paintUnifiedHairMass(g, cfg, pose, traceSoraFront, { grad: soraHairG, ringY: 162, ringRx: 78, skinBounce: 0.18 });

      // Jaunty Tilted Burgundy-Plum Alchemist Beret + Gleaming Brass Aviator Goggles!
      g.save();
      g.translate(264, 114);
      g.rotate(0.15);
      const berG = g.createLinearGradient(-96, -54, 92, 30);
      berG.addColorStop(0, '#c83e6e');
      berG.addColorStop(0.52, '#8e2046');
      berG.addColorStop(1, '#4c0f28');
      g.fillStyle = berG;
      g.strokeStyle = '#3a0c20';
      g.lineWidth = 1.6;
      g.beginPath();
      g.moveTo(-90, 22);
      g.bezierCurveTo(-118, -24, -44, -64, 26, -54);
      g.bezierCurveTo(98, -44, 118, -6, 86, 24);
      g.quadraticCurveTo(0, 34, -90, 22);
      g.closePath();
      g.fill();
      g.stroke();

      g.strokeStyle = 'rgba(255, 178, 212, 0.34)';
      g.lineWidth = 2.2;
      g.beginPath();
      g.moveTo(-68, -16);
      g.quadraticCurveTo(-8, -44, 58, -28);
      g.stroke();

      const bandG = g.createLinearGradient(-84, 14, 84, 28);
      bandG.addColorStop(0, '#ffe496');
      bandG.addColorStop(0.5, '#d89c3c');
      bandG.addColorStop(1, '#8c5a1c');
      g.fillStyle = bandG;
      g.strokeStyle = '#523212';
      g.lineWidth = 1.4;
      g.beginPath();
      rrect(g, -84, 12, 168, 12, 4);
      g.fill();
      g.stroke();

      g.strokeStyle = '#5a321e';
      g.lineWidth = 7;
      g.beginPath();
      g.moveTo(-84, 4);
      g.lineTo(84, 4);
      g.stroke();
      g.fillStyle = '#c88c34';
      g.fillRect(-10, -3, 20, 8);
      [-32, 32].forEach((gx) => {
        const brG = g.createLinearGradient(gx - 22, -22, gx + 22, 22);
        brG.addColorStop(0, '#fff0b2');
        brG.addColorStop(0.45, '#d89a38');
        brG.addColorStop(1, '#7a4a16');
        g.fillStyle = brG;
        g.strokeStyle = '#48280e';
        g.lineWidth = 1.6;
        g.beginPath();
        g.arc(gx, 0, 22, 0, TAU);
        g.fill();
        g.stroke();

        const lnG = g.createRadialGradient(gx - 6, -6, 2, gx, 0, 16);
        lnG.addColorStop(0, '#e8fffc');
        lnG.addColorStop(0.45, '#5ef0dc');
        lnG.addColorStop(0.85, '#18888a');
        lnG.addColorStop(1, '#0c444c');
        g.fillStyle = lnG;
        g.beginPath();
        g.arc(gx, 0, 15.5, 0, TAU);
        g.fill();

        g.fillStyle = 'rgba(255, 255, 255, 0.88)';
        g.beginPath();
        ell(g, gx - 5.5, -5.5, 5.2, 2.8, -0.58);
        g.fill();
        g.fillStyle = 'rgba(255, 255, 255, 0.55)';
        g.beginPath();
        g.arc(gx + 5.5, 6, 2.2, 0, TAU);
        g.fill();
      });
      g.restore();
    } else if (hs === 'smith') {
      // RENJI: Sweeping Curved Dynamic Flame-Spikes Charcoal Crown + Crimson Hachimaki + Silver Lock!
      const traceRenjiCrown = () => {
        g.beginPath();
        g.moveTo(154, 186);
        g.quadraticCurveTo(136, 152, 128, 130);
        g.quadraticCurveTo(150, 130, 166, 136);
        g.quadraticCurveTo(154, 98, 158, 72);
        g.quadraticCurveTo(182, 88, 202, 110);
        g.quadraticCurveTo(206, 72, 230, 48);
        g.quadraticCurveTo(246, 74, 256, 102);
        g.quadraticCurveTo(276, 68, 306, 52);
        g.quadraticCurveTo(312, 80, 314, 108);
        g.quadraticCurveTo(342, 84, 372, 74);
        g.quadraticCurveTo(366, 106, 354, 132);
        g.quadraticCurveTo(374, 128, 390, 128);
        g.quadraticCurveTo(374, 158, 356, 186);
        g.quadraticCurveTo(256, 168, 154, 186);
        g.closePath();
      };
      paintUnifiedHairMass(g, cfg, pose, traceRenjiCrown, { ringY: 132, ringRx: 78, skinBounce: 0.08 });

      // Tied Crimson Hachimaki Headband with realistic cloth creases
      const hbG = g.createLinearGradient(152, 156, 360, 184);
      hbG.addColorStop(0, '#e43c48');
      hbG.addColorStop(0.55, '#b61e2e');
      hbG.addColorStop(1, '#72101c');
      g.fillStyle = hbG;
      g.strokeStyle = '#4c0c16';
      g.lineWidth = 1.6;
      g.beginPath();
      g.moveTo(152, 174);
      g.quadraticCurveTo(256, 152, 358, 172);
      g.lineTo(356, 198);
      g.quadraticCurveTo(256, 178, 154, 200);
      g.closePath();
      g.fill();
      g.stroke();
      g.strokeStyle = 'rgba(255, 168, 164, 0.44)';
      g.lineWidth = 1.5;
      g.beginPath();
      g.moveTo(174, 180);
      g.quadraticCurveTo(256, 162, 340, 178);
      g.stroke();
      g.strokeStyle = 'rgba(72, 8, 18, 0.44)';
      g.beginPath();
      g.moveTo(176, 192);
      g.quadraticCurveTo(256, 174, 336, 190);
      g.stroke();

      // Sideburns + iconic rugged silver-streaked stray lock over forehead!
      drawHairLock(g, [164, 192], [154, 232], [160, 264], [170, 290], 18, 12, 0, wispOpt());
      drawHairLock(g, [346, 192], [352, 230], [346, 260], [338, 282], 16, 11, 0, wispOpt({ shadeSide: -1 }));
      const silvG = g.createLinearGradient(212, 172, 224, 232);
      silvG.addColorStop(0, '#f2f5fc');
      silvG.addColorStop(1, '#98a0b6');
      drawHairLock(g, [218, 172], [208, 198], [212, 214], [220, 230], 18, 12, 0, {
        fill: silvG, shade: 'rgba(84,90,114,0.32)', ink: '#3a3c4e', lw: 1.15
      });
      drawHairLock(g, [292, 170], [300, 194], [298, 212], [290, 224], 16, 10, 0, wispOpt({ shadeSide: -1 }));
    } else if (hs === 'wolftail') {
      // HAKU: Unified Sweeping Bishounen Silver-White Layered Hair + Midnight Forehead Cord!
      const sGrad = g.createLinearGradient(cx - 24, 94, cx + 28, 390);
      sGrad.addColorStop(0, '#ffffff');
      sGrad.addColorStop(0.36, '#edf2ff');
      sGrad.addColorStop(0.76, '#c6d2ec');
      sGrad.addColorStop(1, '#9aaad4');

      // Sleek dark-indigo forehead cord peeking softly between silver locks
      g.fillStyle = '#1b2244';
      g.strokeStyle = '#7084c4';
      g.lineWidth = 1.2;
      g.beginPath();
      g.moveTo(164, 184);
      g.quadraticCurveTo(256, 170, 346, 182);
      g.lineTo(344, 196);
      g.quadraticCurveTo(256, 184, 166, 198);
      g.closePath();
      g.fill();
      g.stroke();

      const traceHakuFront = () => {
        g.beginPath();
        g.moveTo(154, 212);
        g.bezierCurveTo(148, 114, 204, 94, 258, 96);
        g.bezierCurveTo(312, 94, 362, 118, 358, 212);
        // Right long bishounen cheek-framing lock
        g.bezierCurveTo(366, 276, 358, 336, 336, 386);
        g.quadraticCurveTo(338, 336, 332, 294);
        g.bezierCurveTo(342, 256, 342, 230, 334, 214);
        // Razor-sleek windswept samurai silver bangs (asymmetric pointed locks!)
        g.quadraticCurveTo(328, 236, 318, 232);
        g.quadraticCurveTo(316, 212, 310, 198);
        g.quadraticCurveTo(300, 224, 286, 228);
        g.quadraticCurveTo(284, 208, 276, 192);
        g.quadraticCurveTo(266, 234, 252, 248);
        g.quadraticCurveTo(248, 218, 240, 192);
        g.quadraticCurveTo(224, 220, 210, 226);
        g.quadraticCurveTo(208, 208, 200, 198);
        g.quadraticCurveTo(192, 224, 182, 234);
        // Left long bishounen cheek-framing lock
        g.bezierCurveTo(174, 256, 174, 304, 182, 342);
        g.quadraticCurveTo(176, 370, 174, 392);
        g.bezierCurveTo(150, 338, 146, 276, 154, 212);
        g.closePath();
      };
      paintUnifiedHairMass(g, cfg, pose, traceHakuFront, { grad: sGrad, partX: 240, ringY: 156, ringRx: 84, skinBounce: 0.16 });

      // Two crisp stray wind-swept silver wisps
      drawHairLock(g, [182, 204], [174, 260], [182, 312], [198, 346], 10, 6, 0, {
        fill: sGrad, shade: rgba('#7e90be', 0.3), ink: rgba(pose.hairInk, 0.65), lw: 1.05
      });
      drawHairLock(g, [332, 202], [342, 256], [336, 304], [322, 340], 10, 6, 0, {
        fill: sGrad, shade: rgba('#7e90be', 0.3), shadeSide: -1, ink: rgba(pose.hairInk, 0.65), lw: 1.05
      });
    } else if (hs === 'elder') {
      // ELDER GENKEI: Noble Swept-Back Silver Temple Hairline & Dignified Flowing Side Locks
      const eGrad = g.createLinearGradient(cx, 96, cx, 360);
      eGrad.addColorStop(0, '#ffffff');
      eGrad.addColorStop(0.55, '#eaf0fa');
      eGrad.addColorStop(1, '#b4c0dc');
      const traceElderFront = () => {
        g.beginPath();
        g.moveTo(156, 216);
        g.bezierCurveTo(150, 120, 206, 98, 256, 98);
        g.bezierCurveTo(306, 98, 360, 120, 354, 216);
        g.bezierCurveTo(362, 278, 356, 328, 342, 364);
        g.quadraticCurveTo(334, 312, 332, 250);
        g.bezierCurveTo(332, 186, 304, 154, 256, 152);
        g.bezierCurveTo(208, 154, 178, 186, 178, 250);
        g.quadraticCurveTo(176, 312, 168, 366);
        g.bezierCurveTo(152, 328, 148, 278, 156, 216);
        g.closePath();
      };
      paintUnifiedHairMass(g, cfg, pose, traceElderFront, { grad: eGrad, ringY: 136, ringRx: 74, skinBounce: 0.12 });
    } else if (hs === 'fisher') {
      // KEN: Clean swept bangs under finely woven traditional Bamboo Sugegasa Hat!
      const traceKenHair = () => {
        g.beginPath();
        g.moveTo(162, 212);
        g.bezierCurveTo(162, 146, 348, 146, 348, 212);
        g.quadraticCurveTo(338, 232, 328, 214);
        g.quadraticCurveTo(302, 224, 286, 204);
        g.quadraticCurveTo(260, 222, 240, 204);
        g.quadraticCurveTo(212, 224, 186, 212);
        g.quadraticCurveTo(174, 232, 162, 212);
        g.closePath();
      };
      paintUnifiedHairMass(g, cfg, pose, traceKenHair, { noAngelRing: true, skinBounce: 0.12 });

      g.save();
      g.translate(256, 150);
      const hatG = g.createLinearGradient(0, -68, 0, 42);
      hatG.addColorStop(0, '#f4dda8');
      hatG.addColorStop(0.55, '#cfa45e');
      hatG.addColorStop(1, '#8c622e');
      g.fillStyle = hatG;
      g.strokeStyle = '#4c3218';
      g.lineWidth = 1.8;
      g.beginPath();
      g.moveTo(0, -68);
      g.quadraticCurveTo(96, -12, 196, 36);
      g.quadraticCurveTo(0, 14, -196, 36);
      g.quadraticCurveTo(-96, -12, 0, -68);
      g.closePath();
      g.fill();
      g.stroke();
      g.strokeStyle = 'rgba(116, 76, 32, 0.36)';
      g.lineWidth = 1.15;
      for (let i = -5; i <= 5; i++) {
        g.beginPath();
        g.moveTo(0, -64);
        g.quadraticCurveTo(i * 18, -6, i * 35, 24 + Math.abs(i) * 1.5);
        g.stroke();
      }
      g.restore();
    } else {
      // KAITO & VILLAGERS: Distinct Male Spiky Shonen Hair vs Female Soft Cheek-Framing Hair!
      const isShortMale = hs === 'kaito' || hs === 'guard' || hs === 'woodcutter' || hs === 'kid';
      if (isShortMale) {
        // KAITO / TAKESHI / DAIKI / HARU: Sleek Dynamic Spiky Shonen Hero Hair (tapered jaw sideburns, NO bob!)
        const traceShonenFront = () => {
          g.beginPath();
          // Dynamic sleek layered shonen crown with downward-swept wind-feathered temple tufts!
          g.moveTo(154, 214);
          g.quadraticCurveTo(142, 198, 138, 192);
          g.quadraticCurveTo(146, 172, 152, 158);
          g.bezierCurveTo(156, 112, 206, 94, 256, 96);
          g.bezierCurveTo(308, 94, 356, 112, 360, 158);
          g.quadraticCurveTo(366, 174, 374, 194);
          g.quadraticCurveTo(364, 200, 356, 216);
          // Crisp tapered male sideburn stopping cleanly at mid-cheek/ear!
          g.quadraticCurveTo(356, 254, 340, 284);
          g.quadraticCurveTo(336, 258, 336, 232);
          g.quadraticCurveTo(336, 216, 330, 212);
          // Dynamic razor-pointed shonen forehead bangs!
          g.quadraticCurveTo(322, 230, 312, 226);
          g.quadraticCurveTo(308, 206, 302, 196);
          g.quadraticCurveTo(292, 220, 280, 224);
          g.quadraticCurveTo(278, 204, 272, 192);
          g.quadraticCurveTo(264, 230, 254, 238);
          g.quadraticCurveTo(248, 212, 240, 192);
          g.quadraticCurveTo(226, 218, 214, 224);
          g.quadraticCurveTo(210, 204, 203, 196);
          g.quadraticCurveTo(192, 222, 182, 228);
          // Left tapered male sideburn hugging ear & upper cheek cleanly
          g.quadraticCurveTo(176, 254, 174, 286);
          g.quadraticCurveTo(156, 258, 156, 216);
          g.closePath();
        };
        paintUnifiedHairMass(g, cfg, pose, traceShonenFront, { partX: 244, ringY: 152, ringRx: 80, skinBounce: 0.18 });
        // Crisp short dynamic outer ear/nape wisps
        drawHairLock(g, [166, 228], [154, 266], [160, 294], [174, 318], 13, 8, 0, wispOpt({ alpha: 0.9 }));
        drawHairLock(g, [344, 228], [354, 264], [348, 290], [336, 312], 12, 8, 0, wispOpt({ alpha: 0.88, shadeSide: -1 }));
      } else {
        // MEI & HANA: Soft Graceful Feminine Cheek-Framing Hair + Pointed Wispy Bangs!
        const lockBot = 374;
        const traceFemFront = () => {
          g.beginPath();
          g.moveTo(154, 212);
          g.bezierCurveTo(148, 114, 204, 92, 258, 94);
          g.bezierCurveTo(312, 92, 362, 116, 356, 212);
          g.bezierCurveTo(364, 266, 356, 312, 336, lockBot - 6);
          g.quadraticCurveTo(338, 306, 332, 274);
          g.bezierCurveTo(340, 246, 340, 224, 332, 212);
          g.quadraticCurveTo(322, 228, 314, 222);
          g.quadraticCurveTo(308, 206, 302, 198);
          g.quadraticCurveTo(294, 216, 284, 222);
          g.quadraticCurveTo(280, 204, 274, 196);
          g.quadraticCurveTo(266, 226, 256, 232);
          g.quadraticCurveTo(250, 210, 244, 196);
          g.quadraticCurveTo(234, 216, 224, 222);
          g.quadraticCurveTo(220, 206, 213, 198);
          g.quadraticCurveTo(202, 216, 192, 224);
          g.quadraticCurveTo(188, 210, 184, 214);
          g.bezierCurveTo(174, 248, 174, 288, 182, 314);
          g.quadraticCurveTo(178, 338, 178, lockBot);
          g.bezierCurveTo(154, 314, 146, 268, 154, 212);
          g.closePath();
        };
        paintUnifiedHairMass(g, cfg, pose, traceFemFront, { partX: 244, ringY: 158, ringRx: 84, skinBounce: 0.22 });
        drawHairLock(g, [182, 204], [174, 252], [182, 298], [194, 332], 10, 6, 0, wispOpt({ alpha: 0.86 }));
        drawHairLock(g, [332, 204], [338, 250], [330, 294], [318, 326], 9, 6, 0, wispOpt({ alpha: 0.84, shadeSide: -1 }));
      }

      if (hs === 'kaito' || hs === 'kid') {
        // Expressive anime ahoge cowlick catching backlight rim!
        drawHairLock(g, [252, 102], [274, 58], [306, 58], [326, 76], 18, 13, 0, wispOpt({
          hi: rgba(pose.rimCol, 0.72), lw: 1.25
        }));
      } else if (hs === 'bun') {
        // Mei's cute braided bun + tri-color hanami dango hairpin!
        g.fillStyle = hGrad;
        g.strokeStyle = rgba(pose.hairInk, 0.8);
        g.lineWidth = 1.5;
        g.beginPath();
        g.arc(256, 86, 34, 0, TAU);
        g.fill();
        g.stroke();
        g.strokeStyle = '#c89252';
        g.lineWidth = 3.2;
        g.beginPath();
        g.moveTo(212, 104);
        g.lineTo(318, 68);
        g.stroke();
        [[296, 76, '#98e28a'], [308, 72, '#fff8f2'], [320, 68, '#ff9ec7']].forEach(([dx, dy, dc]) => {
          g.fillStyle = dc;
          g.strokeStyle = '#5c3442';
          g.lineWidth = 1.2;
          g.beginPath();
          g.arc(dx, dy, 8, 0, TAU);
          g.fill();
          g.stroke();
        });
      } else if (hs === 'braid') {
        // Hana's sakura blossom hairpins + delicate woven side braid over left shoulder!
        g.save();
        g.translate(324, 154);
        for (let p = 0; p < 5; p++) {
          const a = (p * TAU) / 5;
          drawSakuraPetal(g, Math.cos(a) * 11, Math.sin(a) * 11, 9.5, a + Math.PI / 2, '#fff6fa', '#ff9cc8', 0.96);
        }
        g.fillStyle = '#ffe082';
        g.beginPath();
        g.arc(0, 0, 5.2, 0, TAU);
        g.fill();
        g.restore();
      }
    }

    // 5B. Luminous Genshin Stray Rim-Lit Hair Strands catching sky & elemental backlight!
    if (hs !== 'fisher') {
      g.save();
      g.lineCap = 'round';
      const rimStrands = pose.isFemale
        ? [
            [[152, 224], [134, 294], [142, 368], 2.0, 0.76],
            [[160, 146], [138, 186], [134, 242], 1.5, 0.66],
            [[358, 220], [372, 286], [360, 356], 1.6, 0.56],
            [[196, 102], [174, 86], [156, 94], 1.4, 0.62],
            [[316, 104], [336, 90], [352, 102], 1.3, 0.52]
          ]
        : [
            [[152, 206], [138, 256], [148, 304], 1.8, 0.72],
            [[162, 140], [140, 166], [132, 198], 1.4, 0.60],
            [[358, 202], [370, 248], [362, 294], 1.5, 0.52],
            [[212, 98], [190, 82], [172, 88], 1.35, 0.58]
          ];
      rimStrands.forEach(([p0, cp, p1, lw, al]) => {
        const sg = g.createLinearGradient(p0[0], p0[1], p1[0], p1[1]);
        sg.addColorStop(0, rgba(pose.rimCol, 0.08));
        sg.addColorStop(0.45, rgba('#ffffff', al));
        sg.addColorStop(0.80, rgba(pose.rimCol, al * 0.85));
        sg.addColorStop(1, rgba(pose.rimCol, 0));
        g.strokeStyle = sg;
        g.lineWidth = lw;
        g.beginPath();
        g.moveTo(p0[0], p0[1]);
        g.quadraticCurveTo(cp[0], cp[1], p1[0], p1[1]);
        g.stroke();
      });
      g.restore();
    }

    g.restore(); // end head tilt

    // 5C. Cinematic Foreground Parallax Motes, Petals & Subtle Film Polish (NEVER covering eyes!)
    const [cA, cB] = cfg.aura;
    if (pose.mood === 'sakura') {
      drawSakuraPetal(g, 66, 496, 16, 0.45, '#fff4f9', '#ffa8cf', 0.84);
      drawSakuraPetal(g, 444, 448, 12, -0.72, '#fff6fa', '#ff96c2', 0.76);
      drawSakuraPetal(g, 434, 96, 10, 0.95, '#fff6fa', '#ffb8d8', 0.68);
      drawFourPointStar(g, 84, 114, 7.5, '#ffe8a8', 0.72);
      drawFourPointStar(g, 424, 232, 6, '#ffd6ec', 0.65);
    } else if (pose.mood === 'forge') {
      [[72, 488, 5.5], [438, 466, 6.2], [446, 214, 4.2], [86, 156, 3.8]].forEach(([sx, sy, sr]) => {
        drawSoftBokeh(g, sx, sy, sr * 5, '#ff9234', 0.36);
        g.fillStyle = '#fff3c4';
        g.beginPath();
        ell(g, sx, sy, sr * 0.65, sr * 1.45, 0.35);
        g.fill();
      });
    } else if (pose.mood === 'alchemy') {
      drawFourPointStar(g, 76, 476, 11, '#98ffe2', 0.85);
      drawFourPointStar(g, 438, 434, 9, '#ffe89c', 0.82);
      drawFourPointStar(g, 428, 128, 8, '#ffb2d6', 0.76);
      drawSoftBokeh(g, 84, 198, 18, '#62f5cc', 0.34);
    } else if (pose.mood === 'moon') {
      drawFourPointStar(g, 74, 482, 9.5, '#d6eeff', 0.80);
      drawFourPointStar(g, 442, 444, 8, '#b4a8ff', 0.74);
      drawSoftBokeh(g, 432, 168, 22, '#92d8ff', 0.28);
    } else if (pose.mood === 'temple') {
      drawFourPointStar(g, 76, 488, 9.5, '#ffe89c', 0.82);
      drawFourPointStar(g, 438, 442, 8.5, '#9ef0ff', 0.72);
      drawSoftBokeh(g, 74, 146, 20, '#ffd984', 0.30);
    } else {
      // Kaito azure-sakura foreground depth motes
      drawFourPointStar(g, 74, 472, 10, '#88ecff', 0.84);
      drawSakuraPetal(g, 442, 456, 13, -0.58, '#fff2f8', '#ff9ec7', 0.78);
      drawFourPointStar(g, 426, 118, 7.5, '#ffe89c', 0.76);
      drawSoftBokeh(g, 82, 156, 20, cA, 0.28);
    }

    // Subtle top-left Shinkai warm atmospheric light-leak flare
    const leak = g.createRadialGradient(34, 34, 4, 34, 34, 165);
    leak.addColorStop(0, rgba(pose.rimCol, 0.22));
    leak.addColorStop(0.55, rgba(cB, 0.06));
    leak.addColorStop(1, rgba(cB, 0));
    g.fillStyle = leak;
    g.fillRect(0, 0, W, H);

    // Smooth bottom-edge cinematic fade into portrait card frame
    const botFade = g.createLinearGradient(0, H - 56, 0, H);
    botFade.addColorStop(0, 'rgba(10, 13, 34, 0)');
    botFade.addColorStop(1, 'rgba(10, 13, 34, 0.52)');
    g.fillStyle = botFade;
    g.fillRect(0, H - 56, W, 56);
  }

  /* Two-Tier LRU Cache: Base Bust (bg) + Foreground Hair/FX (fg) per (id, expr) */
  function getBaseLayers(id, safeExpr, cfg, pose) {
    const bKey = `${id}|${safeExpr}`;
    let entry = baseCache.get(bKey);
    if (!entry) {
      const bg = makeLayer();
      const fg = makeLayer();
      if (bg && bg.g) {
        bg.g.clearRect(0, 0, W, H);
        drawAtmosphericBackdrop(bg.g, cfg, pose, safeExpr);
        drawBackHairAndProps(bg.g, cfg, pose, safeExpr);
        drawNeckShouldersAndOutfit(bg.g, cfg, pose, safeExpr);
        drawFaceBase(bg.g, cfg, pose, safeExpr);
      }
      if (fg && fg.g) {
        fg.g.clearRect(0, 0, W, H);
        drawFrontHairAndForeground(fg.g, cfg, pose, safeExpr);
      }
      entry = { bg, fg };
      if (baseCache.size >= MAX_BASE_CACHE) {
        const oldest = baseCache.keys().next().value;
        baseCache.delete(oldest);
      }
      baseCache.set(bKey, entry);
    }
    return entry;
  }

  function renderFrame(rawId, expr = 'neutral', blink = 0, talkOpen = 0) {
    if (!hasDOM || !displayCtx) return displayCanvas;
    const id = normalizeCastId(rawId);
    const cfg = PORTRAIT_CAST[id] || PORTRAIT_CAST.ayaka;
    const safeExpr = ['neutral', 'smile', 'serious', 'surprised', 'sad', 'determined'].includes(expr)
      ? expr
      : 'neutral';
    const bStep = Math.round(clamp(blink, 0, 1) * 4);
    const tStep = Math.round(clamp(talkOpen, 0, 1) * 4);
    const key = `${id}|${safeExpr}|${bStep}|${tStep}`;

    // Zero-cost short-circuit when expression/blink/talk hasn't changed!
    if (key === lastRenderedKey) return displayCanvas;
    lastRenderedKey = key;

    const pose = getPoseProfile(cfg);
    displayCtx.clearRect(0, 0, W, H);

    if (typeof displayCtx.drawImage === 'function') {
      const { bg, fg } = getBaseLayers(id, safeExpr, cfg, pose);
      if (bg && bg.c) displayCtx.drawImage(bg.c, 0, 0);
      drawDynamicFaceExpression(displayCtx, cfg, pose, safeExpr, bStep / 4, tStep / 4);
      if (fg && fg.c) displayCtx.drawImage(fg.c, 0, 0);
      // Authentic anime translucent brow peek-through over wispy bangs so all 6 emotions shine!
      if (!pose.isElder && cfg.hairStyle !== 'smith' && cfg.hairStyle !== 'fisher') {
        drawEyebrows(displayCtx, cfg, pose, safeExpr, 0.42);
      }
    } else {
      // Fallback for minimal mock 2D contexts without drawImage
      drawAtmosphericBackdrop(displayCtx, cfg, pose, safeExpr);
      drawBackHairAndProps(displayCtx, cfg, pose, safeExpr);
      drawNeckShouldersAndOutfit(displayCtx, cfg, pose, safeExpr);
      drawFaceBase(displayCtx, cfg, pose, safeExpr);
      drawDynamicFaceExpression(displayCtx, cfg, pose, safeExpr, bStep / 4, tStep / 4);
      drawFrontHairAndForeground(displayCtx, cfg, pose, safeExpr);
      if (!pose.isElder && cfg.hairStyle !== 'smith' && cfg.hairStyle !== 'fisher') {
        drawEyebrows(displayCtx, cfg, pose, safeExpr, 0.42);
      }
    }

    return displayCanvas;
  }

  function dispose() {
    baseCache.clear();
    lastRenderedKey = '';
  }

  return {
    canvas: displayCanvas,
    width: W,
    height: H,
    renderFrame,
    dispose
  };
}

/* ===== SUBTLE ANIME CINEMA WEBAUDIO CHIMES (STRICTLY ON TRUSTED USER GESTURE) ===== */
function createCinemaAudio() {
  let ac = null;
  function unlock(ev) {
    if (ac) {
      if (ac.state === 'suspended') ac.resume().catch(() => {});
      return;
    }
    if (!ev || !ev.isTrusted) return;
    const Ctx = (typeof window !== 'undefined') && (window.AudioContext || window.webkitAudioContext);
    if (!Ctx) return;
    try {
      ac = new Ctx();
    } catch {
      ac = null;
    }
  }

  function tone(freq, dur = 0.18, type = 'sine', gain = 0.045, delay = 0) {
    if (!ac || ac.state !== 'running') return;
    try {
      const t0 = ac.currentTime + delay;
      const osc = ac.createOscillator();
      const g = ac.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freq, t0);
      g.gain.setValueAtTime(0.0001, t0);
      g.gain.exponentialRampToValueAtTime(gain, t0 + 0.018);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
      osc.connect(g);
      g.connect(ac.destination);
      osc.start(t0);
      osc.stop(t0 + dur + 0.02);
    } catch {}
  }

  return {
    unlock,
    chapterChime() {
      // Ethereal Japanese pentatonic koto/celesta arpeggio
      [523.25, 659.25, 783.99, 1046.5, 1318.5].forEach((f, i) => {
        tone(f, 0.55, 'triangle', 0.04, i * 0.085);
      });
    },
    blip(pitch = 660) {
      tone(pitch, 0.055, 'sine', 0.018, 0);
    },
    advance() {
      tone(587.33, 0.09, 'triangle', 0.03, 0);
      tone(880.0, 0.13, 'triangle', 0.028, 0.045);
    },
    anvil() {
      tone(1046.5, 0.35, 'triangle', 0.065, 0);
      tone(1567.98, 0.42, 'sine', 0.05, 0.01);
      tone(2093.0, 0.28, 'sine', 0.035, 0.02);
    },
    alchemy() {
      [659.25, 880, 1174.66, 1567.98].forEach((f, i) => tone(f, 0.28, 'sine', 0.038, i * 0.06));
    },
    victory() {
      [523.25, 659.25, 783.99, 1046.5, 1318.5, 1567.98].forEach((f, i) => {
        tone(f, 0.72, 'triangle', 0.045, i * 0.09);
      });
    },
    dispose() {
      if (ac) {
        try { ac.close(); } catch {}
        ac = null;
      }
    }
  };
}

/* ===== 3D GOLDEN AETHER STORY BEACON ===== */
function createStoryBeacon(THREE, scene, groundY) {
  const group = new THREE.Group();
  group.name = 'StoryObjectiveBeacon';
  group.visible = false;

  const geos = [];
  const mats = [];
  const trackGeo = (g) => { geos.push(sanitizeGeo(g)); return g; };
  const trackMat = (m) => { mats.push(m); return m; };

  // 1. Soft translucent Golden Aether Light Pillar (tapering skyward)
  const pillarGeo = trackGeo(new THREE.CylinderGeometry(0.42, 0.92, 13.5, 18, 1, true));
  pillarGeo.translate(0, 6.75, 0);
  sanitizeGeo(pillarGeo);
  const pillarMat = trackMat(new THREE.MeshBasicMaterial({
    color: 0xffdf7e,
    transparent: true,
    opacity: 0.22,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
    depthWrite: false
  }));
  const pillar = new THREE.Mesh(pillarGeo, pillarMat);
  pillar.castShadow = false;
  pillar.receiveShadow = false;
  group.add(pillar);

  // Inner slender bright core beam
  const coreGeo = trackGeo(new THREE.CylinderGeometry(0.12, 0.34, 11.0, 12, 1, true));
  coreGeo.translate(0, 5.5, 0);
  sanitizeGeo(coreGeo);
  const coreMat = trackMat(new THREE.MeshBasicMaterial({
    color: 0xfff8d6,
    transparent: true,
    opacity: 0.36,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
    depthWrite: false
  }));
  const coreBeam = new THREE.Mesh(coreGeo, coreMat);
  group.add(coreBeam);

  // 2. Ground Sacred Resonance Ring
  const groundRingGeo = trackGeo(new THREE.RingGeometry(0.92, 1.24, 32));
  groundRingGeo.rotateX(-Math.PI / 2);
  sanitizeGeo(groundRingGeo);
  const groundRingMat = trackMat(new THREE.MeshBasicMaterial({
    color: 0xffd77a,
    transparent: true,
    opacity: 0.65,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
    depthWrite: false
  }));
  const groundRing = new THREE.Mesh(groundRingGeo, groundRingMat);
  groundRing.position.y = 0.08;
  group.add(groundRing);

  const innerRingGeo = trackGeo(new THREE.RingGeometry(0.46, 0.58, 24));
  innerRingGeo.rotateX(-Math.PI / 2);
  sanitizeGeo(innerRingGeo);
  const innerRingMat = trackMat(new THREE.MeshBasicMaterial({
    color: 0x8ef2ff,
    transparent: true,
    opacity: 0.55,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
    depthWrite: false
  }));
  const innerRing = new THREE.Mesh(innerRingGeo, innerRingMat);
  innerRing.position.y = 0.09;
  group.add(innerRing);

  // 3. Floating 3D Golden Star Crest + Twin Counter-Rotating Halos
  const starWrap = new THREE.Group();
  starWrap.position.y = 3.25;
  group.add(starWrap);

  const starMat = trackMat(new THREE.MeshBasicMaterial({ color: 0xffe694 }));
  const starCoreGeo = trackGeo(new THREE.OctahedronGeometry(0.36, 0));
  const starA = new THREE.Mesh(starCoreGeo, starMat);
  starA.scale.set(0.68, 1.55, 0.68);
  const starB = new THREE.Mesh(starCoreGeo, starMat);
  starB.scale.set(1.45, 0.56, 0.56);
  const starC = new THREE.Mesh(starCoreGeo, starMat);
  starC.scale.set(0.56, 0.56, 1.45);
  starWrap.add(starA, starB, starC);

  const haloGeo1 = trackGeo(new THREE.TorusGeometry(0.66, 0.024, 8, 28));
  const haloMat1 = trackMat(new THREE.MeshBasicMaterial({
    color: 0xffd77a,
    transparent: true,
    opacity: 0.85
  }));
  const halo1 = new THREE.Mesh(haloGeo1, haloMat1);

  const haloGeo2 = trackGeo(new THREE.TorusGeometry(0.84, 0.018, 8, 28));
  const haloMat2 = trackMat(new THREE.MeshBasicMaterial({
    color: 0x8ef4ff,
    transparent: true,
    opacity: 0.72
  }));
  const halo2 = new THREE.Mesh(haloGeo2, haloMat2);
  halo2.rotation.x = Math.PI / 3;
  starWrap.add(halo1, halo2);

  // 4. Rising Golden-Sakura Aether Motes
  const moteGeo = trackGeo(new THREE.OctahedronGeometry(0.075, 0));
  const moteGoldMat = trackMat(new THREE.MeshBasicMaterial({
    color: 0xffe48a,
    transparent: true,
    opacity: 0.88,
    blending: THREE.AdditiveBlending,
    depthWrite: false
  }));
  const moteSakuraMat = trackMat(new THREE.MeshBasicMaterial({
    color: 0xffa8d2,
    transparent: true,
    opacity: 0.85,
    blending: THREE.AdditiveBlending,
    depthWrite: false
  }));
  const motes = [];
  for (let i = 0; i < 8; i++) {
    const m = new THREE.Mesh(moteGeo, i % 2 === 0 ? moteGoldMat : moteSakuraMat);
    const phase = (i / 8) * TAU;
    group.add(m);
    motes.push({ mesh: m, phase, rad: 0.42 + (i % 3) * 0.22, speed: 0.55 + (i % 4) * 0.14 });
  }

  if (scene && typeof scene.add === 'function') {
    scene.add(group);
  }

  let curX = 0, curY = 1.5, curZ = 0, initialized = false;

  function update(dt, t, target, playerPos, hide) {
    if (!target || hide) {
      group.visible = false;
      return;
    }
    group.visible = true;
    const gy = typeof groundY === 'function' ? groundY(target.x, target.z) : (target.y || 0);
    const ty = Number.isFinite(target.y) ? Math.max(gy, target.y) : gy;
    if (!initialized) {
      curX = target.x;
      curY = ty;
      curZ = target.z;
      initialized = true;
    } else {
      const k = clamp(dt * 8, 0, 1);
      curX = lerp(curX, target.x, k);
      curY = lerp(curY, ty, k);
      curZ = lerp(curZ, target.z, k);
    }
    group.position.set(curX, curY, curZ);

    // Distance-based soft opacity (gentle fade when player stands right inside the pillar)
    const dist = playerPos ? Math.hypot(playerPos.x - curX, playerPos.z - curZ) : 12;
    const nearFade = clamp((dist - 2.2) / 3.2, 0.24, 1.0);
    const pulse = 0.82 + 0.18 * Math.sin(t * 3.2);

    pillarMat.opacity = 0.20 * pulse * nearFade;
    coreMat.opacity = 0.34 * pulse * nearFade;
    groundRingMat.opacity = 0.62 * pulse * nearFade;
    innerRingMat.opacity = 0.52 * pulse * nearFade;

    const rScale = 0.92 + 0.14 * Math.sin(t * 2.6);
    groundRing.scale.setScalar(rScale);
    innerRing.scale.setScalar(1.16 - 0.12 * Math.sin(t * 2.6));

    starWrap.position.y = 3.25 + Math.sin(t * 2.4) * 0.24;
    starWrap.rotation.y = t * 1.35;
    halo1.rotation.x = t * 1.1;
    halo1.rotation.z = t * 0.7;
    halo2.rotation.y = -t * 1.4;
    halo2.rotation.z = -t * 0.65;

    for (let i = 0; i < motes.length; i++) {
      const mt = motes[i];
      const prog = (t * mt.speed + i * 0.125) % 1;
      const ang = t * 1.8 + mt.phase;
      const r = mt.rad * (1 - prog * 0.35);
      mt.mesh.position.set(Math.cos(ang) * r, 0.35 + prog * 7.5, Math.sin(ang) * r);
      const s = Math.sin(prog * Math.PI) * 1.15;
      mt.mesh.scale.setScalar(Math.max(0.05, s));
      mt.mesh.rotation.y = ang;
    }
  }

  function dispose() {
    if (group.parent) group.parent.remove(group);
    geos.forEach((g) => g.dispose());
    mats.forEach((m) => m.dispose());
  }

  return { group, update, dispose };
}

/* ===== CINEMATIC UI, LETTERBOX, TITLE CARDS, DIALOGUE & TRACKER DOM ===== */
function createCinemaDOM(portraitCanvas, handlers) {
  if (typeof document === 'undefined' || !document.body) {
    return {
      hasDOM: false,
      setAutoState() {},
      setLetterbox() {},
      showChapterCard() {},
      flashScreen() {},
      renderDialogue() {},
      hideDialogue() {},
      renderShop() {},
      updateTracker() {},
      dispose() {}
    };
  }

  const style = document.createElement('style');
  style.id = 'aw-story-cinema-styles';
  style.textContent = `
    body.aw-cinema-mode #hud { opacity: 0 !important; pointer-events: none !important; transition: opacity .35s ease; }
    body.aw-cinema-mode #gear,
    body.aw-cinema-mode #fpsBadge { opacity: 0 !important; pointer-events: none !important; }
    #hud { transition: opacity .35s ease; }

    #awCinemaRoot {
      position: fixed; inset: 0; pointer-events: none; z-index: 22;
      font-family: 'Segoe UI', 'Inter', system-ui, -apple-system, Tahoma, sans-serif;
      text-rendering: optimizeLegibility; -webkit-font-smoothing: antialiased;
      overflow: hidden;
    }

    /* Crisp Subtle Cinema Vignette during Cutscene Mode */
    .aw-cinema-vignette {
      position: absolute; inset: 0; pointer-events: none; z-index: 1;
      background: radial-gradient(ellipse at 50% 45%, rgba(12,16,28,0) 54%, rgba(12,16,28,.20) 80%, rgba(8,11,20,.44) 100%);
      opacity: 0; transition: opacity .55s ease;
    }
    #awCinemaRoot.lb-on .aw-cinema-vignette { opacity: 1; }

    /* Genshin Impact Iconic Translucent Gradient Floor Fade behind Cutscene Dialogue */
    .aw-dlg-floor {
      position: absolute; left: 0; right: 0; bottom: 0;
      height: clamp(230px, 37vh, 320px);
      background: linear-gradient(
        180deg,
        rgba(12,16,28,0) 0%,
        rgba(14,19,32,.36) 24%,
        rgba(14,18,30,.76) 62%,
        rgba(10,14,24,.94) 100%
      );
      opacity: 0; pointer-events: none; z-index: 3;
      transition: opacity .38s ease;
    }
    #awCinemaRoot.dlg-open .aw-dlg-floor { opacity: 1; }

    /* 21:9 Widescreen Cinema Letterbox Bars (Sleek Genshin Deep-Slate + Antique Gold Hairline) */
    .aw-lb-bar {
      position: absolute; left: 0; right: 0; height: clamp(42px, 6.8vh, 62px);
      background: linear-gradient(180deg, rgba(12,15,25,.94) 0%, rgba(18,23,36,.88) 100%);
      transition: transform .48s cubic-bezier(.22,.88,.24,1);
      z-index: 4;
    }
    .aw-lb-top {
      top: 0; transform: translateY(-104%);
      border-bottom: 1px solid rgba(211,188,142,.42);
      box-shadow: 0 6px 24px rgba(8,10,18,.56);
    }
    .aw-lb-bot {
      bottom: 0; height: clamp(18px, 2.8vh, 28px);
      transform: translateY(104%);
      background: linear-gradient(0deg, rgba(10,13,22,.96) 0%, rgba(14,18,30,.72) 100%);
      border-top: 1px solid rgba(211,188,142,.28);
    }
    #awCinemaRoot.lb-on .aw-lb-top,
    #awCinemaRoot.lb-on .aw-lb-bot { transform: translateY(0); }

    /* Top-Right Sleek Obsidian-Gold Auto & Skip Pills (Genshin Cutscene Bar Style) */
    .aw-top-controls {
      position: absolute; right: 24px; top: 50%; transform: translateY(-50%);
      display: flex; align-items: center; gap: 10px;
      pointer-events: auto;
    }
    .aw-cinema-pill {
      pointer-events: auto; cursor: pointer;
      padding: 6px 15px; border-radius: 999px;
      border: 1px solid rgba(211,188,142,.56);
      background: rgba(24,30,46,.82);
      color: #ece5d8;
      font: 700 11.5px/1 'Segoe UI', system-ui, sans-serif; letter-spacing: .12em;
      display: inline-flex; align-items: center; gap: 7px;
      box-shadow: 0 2px 12px rgba(6,9,18,.42), inset 0 1px 0 rgba(255,250,238,.12);
      backdrop-filter: blur(6px);
      transition: background .18s, border-color .18s, color .18s, transform .16s, box-shadow .18s;
    }
    .aw-cinema-pill:hover {
      background: rgba(42,50,72,.92);
      border-color: #f0d79e;
      color: #fffaf0;
      box-shadow: 0 0 14px rgba(211,188,142,.32);
      transform: translateY(-1px);
    }
    .aw-cinema-pill.active {
      background: linear-gradient(135deg, rgba(211,188,142,.28), rgba(44,52,74,.90));
      border-color: #f3cb6c;
      color: #ffe8a8;
      box-shadow: 0 0 16px rgba(243,203,108,.34);
    }
    .aw-cinema-pill kbd {
      padding: 2px 6px; border-radius: 4px;
      background: rgba(211,188,142,.18);
      border: 1px solid rgba(211,188,142,.62);
      color: #f0d699; font-size: 10px; font-weight: 800;
    }
    .aw-auto-btn { display: none; }
    #awCinemaRoot.dlg-open:not(.shop-open) .aw-auto-btn { display: inline-flex; }
    .aw-skip-btn { display: none; }
    #awCinemaRoot.can-skip .aw-skip-btn { display: inline-flex; }

    /* Cinema Film Header Label in Top-Left Letterbox */
    .aw-cinema-tag {
      position: absolute; left: 26px; top: 50%; transform: translateY(-50%);
      font-size: 11px; font-weight: 700; letter-spacing: .26em; color: #d3bc8e;
      text-transform: uppercase; display: flex; align-items: center; gap: 9px;
      text-shadow: 0 1px 4px rgba(8,10,18,.85);
    }
    .aw-cinema-tag::before { content: '✦'; color: #f3cb6c; font-size: 13px; }

    /* Genshin Impact Chapter Title Banner (Ornamental Gold Double-Lines & Diamond Crest) */
    .aw-chapter-card {
      position: absolute; left: 50%; top: clamp(56px, 10.2vh, 96px);
      transform: translateX(-50%) translateY(-10px) scale(.97);
      width: min(740px, 88vw); padding: 14px 36px 16px;
      text-align: center; pointer-events: none; z-index: 6;
      background: radial-gradient(ellipse at center, rgba(22,28,44,.82) 0%, rgba(22,28,44,.46) 62%, rgba(22,28,44,0) 100%);
      opacity: 0; transition: opacity .52s ease, transform .58s cubic-bezier(.2,.85,.25,1);
    }
    .aw-chapter-card.show { opacity: 1; transform: translateX(-50%) translateY(0) scale(1); }
    .aw-ch-code {
      font-size: 11.5px; font-weight: 800; letter-spacing: .42em; color: #d3bc8e;
      text-shadow: 0 1px 6px rgba(10,14,24,.95);
    }
    .aw-ch-ornament {
      position: relative; display: flex; align-items: center; justify-content: center; gap: 12px;
      width: min(460px, 72vw); margin: 7px auto;
    }
    .aw-ch-ornament::before,
    .aw-ch-ornament::after {
      content: ''; flex: 1; height: 3px;
      background:
        linear-gradient(90deg, transparent, rgba(211,188,142,.88)) top / 100% 1px no-repeat,
        linear-gradient(90deg, transparent, rgba(211,188,142,.34)) bottom / 100% 1px no-repeat;
    }
    .aw-ch-ornament::after {
      background:
        linear-gradient(270deg, transparent, rgba(211,188,142,.88)) top / 100% 1px no-repeat,
        linear-gradient(270deg, transparent, rgba(211,188,142,.34)) bottom / 100% 1px no-repeat;
    }
    .aw-ch-crest {
      color: #f3cb6c; font-size: 12px; line-height: 1;
      text-shadow: 0 0 10px rgba(243,203,108,.75);
    }
    .aw-ch-ornament-bot {
      width: min(320px, 54vw); height: 1px; margin: 7px auto 5px;
      background: linear-gradient(90deg, transparent 0%, rgba(211,188,142,.65) 50%, transparent 100%);
    }
    .aw-ch-title {
      font-size: clamp(20px, 2.5vw, 30px); font-weight: 800; letter-spacing: .14em;
      background: linear-gradient(180deg, #fffdf8 0%, #ece5d8 56%, #d3bc8e 100%);
      -webkit-background-clip: text; background-clip: text; color: transparent;
      filter: drop-shadow(0 2px 8px rgba(10,14,26,.94));
    }
    .aw-ch-sub {
      margin-top: 4px; font-size: 12.5px; letter-spacing: .14em; color: #ece5d8;
      opacity: .92; text-shadow: 0 1px 6px rgba(8,11,22,.96);
    }

    /* Dramatic Anime Screen Flash Veil */
    .aw-cinema-flash {
      position: absolute; inset: 0; pointer-events: none; z-index: 8;
      background: #fff8e6; opacity: 0; transition: opacity .45s ease-out;
    }

    /* Genshin Impact Portrait + Airy Cinematic Dialogue Stage */
    .aw-dialogue-wrap {
      --aw-aura: #ff9ec7;
      --aw-aura2: #d3bc8e;
      position: absolute; left: 50%; bottom: clamp(24px, 3.6vh, 38px);
      transform: translateX(-50%) translateY(24px);
      width: min(1080px, 94vw);
      display: grid; grid-template-columns: clamp(192px, 20.5vw, 254px) 1fr;
      align-items: end; gap: 22px;
      opacity: 0; pointer-events: none; z-index: 5;
      transition: opacity .30s ease, transform .34s cubic-bezier(.2,.86,.24,1);
    }
    .aw-dialogue-wrap.open { opacity: 1; transform: translateX(-50%) translateY(0); pointer-events: auto; }

    /* Speaker Entrance Transition Wrapper (cleanly separates entrance from idle breathing!) */
    .aw-portrait-stage {
      width: 100%;
      will-change: transform, opacity;
    }
    .aw-portrait-stage.entering {
      animation: awSpeakerSlideIn .30s cubic-bezier(.18,.88,.24,1) both;
    }
    @keyframes awSpeakerSlideIn {
      0% { opacity: .60; transform: translateX(-10px) translateY(8px) scale(.975); }
      100% { opacity: 1; transform: translateX(0) translateY(0) scale(1); }
    }

    /* Illustrated 512x600 Genshin Character Card with Antique-Gold Hairline Bezel */
    .aw-portrait-card {
      position: relative; width: 100%; aspect-ratio: 512 / 600;
      border-radius: 16px 16px 12px 12px;
      background: linear-gradient(165deg, rgba(28,34,51,.94) 0%, rgba(16,20,34,.96) 100%);
      border: 1.6px solid rgba(211,188,142,.82);
      box-shadow:
        0 12px 32px rgba(6,9,18,.78),
        0 0 24px color-mix(in srgb, var(--aw-aura) 26%, transparent),
        inset 0 1px 0 rgba(255,250,236,.34);
      overflow: hidden;
      transition: border-color .32s ease, box-shadow .35s ease;
      animation: awPortraitFloat 4.8s ease-in-out infinite;
    }
    @keyframes awPortraitFloat {
      0%, 100% { transform: translateY(0) scale(1); }
      50% { transform: translateY(-3.5px) scale(1.005); }
    }
    .aw-portrait-canvas { width: 100%; height: 100%; display: block; object-fit: cover; }
    .aw-portrait-corner {
      position: absolute; inset: 5px; border-radius: 12px 12px 8px 8px;
      border: 1px solid rgba(236,229,216,.28);
      box-shadow: inset 0 16px 26px -18px color-mix(in srgb, var(--aw-aura) 36%, transparent);
      pointer-events: none;
    }
    .aw-portrait-sheen {
      position: absolute; inset: 0; pointer-events: none;
      background: linear-gradient(135deg, rgba(255,252,240,.14) 0%, rgba(255,252,240,.03) 22%, rgba(255,255,255,0) 46%);
    }

    /* Airy Genshin Cinematic Dialogue Stage (clean floor fade, NOT a heavy opaque box!) */
    .aw-dlg-box {
      position: relative; min-height: 164px; padding: 12px 24px 10px;
      border-radius: 14px;
      background: transparent;
      border: none;
      box-shadow: none;
      display: flex; flex-direction: column; justify-content: space-between;
      cursor: pointer;
      transition: background .25s ease, border-color .25s ease, box-shadow .25s ease, padding .25s ease;
    }
    .aw-dlg-header {
      display: flex; flex-direction: column; align-items: center; text-align: center;
      gap: 3px; margin-bottom: 6px;
    }
    .aw-dlg-speaker {
      font-size: clamp(19px, 1.8vw, 23px); font-weight: 800; letter-spacing: .12em;
      color: #f4cc6c;
      text-shadow: 0 2px 8px rgba(6,8,18,.98), 0 0 18px rgba(244,204,108,.28);
    }
    .aw-dlg-badge {
      padding: 0 10px;
      color: #ece5d8; opacity: .88;
      font-size: 12px; font-weight: 600; letter-spacing: .10em;
      text-shadow: 0 1px 5px rgba(6,8,18,.96);
    }
    .aw-dlg-badge::before { content: '‹ '; color: rgba(211,188,142,.75); }
    .aw-dlg-badge::after  { content: ' ›'; color: rgba(211,188,142,.75); }

    /* Iconic Genshin Horizontal Gold Divider with Center 4-Point Star (──── ✦ ────) */
    .aw-dlg-divider {
      display: flex; align-items: center; justify-content: center; gap: 12px;
      width: min(560px, 92%); margin: 2px auto 11px;
      pointer-events: none;
    }
    .aw-dlg-divider::before,
    .aw-dlg-divider::after {
      content: ''; flex: 1; height: 1px;
      background: linear-gradient(90deg, transparent 0%, rgba(211,188,142,.82) 100%);
    }
    .aw-dlg-divider::after {
      background: linear-gradient(270deg, transparent 0%, rgba(211,188,142,.82) 100%);
    }
    .aw-dlg-star {
      color: #f4cc6c; font-size: 11px; line-height: 1;
      text-shadow: 0 0 8px rgba(244,204,108,.72);
    }

    .aw-dlg-text {
      font-size: clamp(15.5px, 1.38vw, 17.5px); line-height: 1.72;
      color: #f7f3ea; text-align: center;
      font-weight: 500; letter-spacing: .015em; min-height: 54px;
      max-width: 720px; margin: 0 auto;
      text-shadow: 0 1.5px 6px rgba(6,8,18,.98), 0 0 14px rgba(6,8,18,.78);
    }

    /* Bouncing Golden Diamond Continue Indicator */
    .aw-dlg-cursor {
      display: inline-block; margin-left: 9px;
      width: 9px; height: 9px;
      background: linear-gradient(135deg, #fff6cf 0%, #f3cb6c 60%, #c8963e 100%);
      border: 1px solid rgba(255,252,235,.85);
      box-shadow: 0 0 10px rgba(243,203,108,.85);
      vertical-align: middle;
      animation: awGenshinDiamond 1.05s ease-in-out infinite;
    }
    @keyframes awGenshinDiamond {
      0%, 100% { transform: rotate(45deg) translate(0, 0); opacity: 1; }
      50% { transform: rotate(45deg) translate(3px, 3px); opacity: .55; }
    }

    /* Sleek Translucent Obsidian-Gold Choice Pills */
    .aw-choices {
      display: flex; flex-direction: column; gap: 7px;
      margin: 12px auto 0; width: min(680px, 100%);
    }
    .aw-choice-btn {
      pointer-events: auto; cursor: pointer; text-align: left;
      padding: 9px 16px; border-radius: 999px;
      border: 1.2px solid rgba(211,188,142,.62);
      background: linear-gradient(90deg, rgba(24,30,46,.86) 0%, rgba(28,35,54,.78) 100%);
      color: #ece5d8; font: 600 13.5px/1.35 'Segoe UI', sans-serif;
      display: flex; align-items: center; justify-content: space-between; gap: 12px;
      box-shadow: 0 4px 14px rgba(6,9,18,.45), inset 0 1px 0 rgba(255,250,238,.10);
      backdrop-filter: blur(8px);
      transition: transform .15s, border-color .16s, background .16s, color .16s, box-shadow .16s;
    }
    .aw-choice-btn:hover:not(:disabled) {
      transform: translateX(6px);
      border-color: #f3cb6c;
      background: linear-gradient(90deg, rgba(46,52,74,.94) 0%, rgba(36,44,66,.90) 100%);
      color: #fffdf6;
      box-shadow: 0 0 16px rgba(211,188,142,.36), inset 0 1px 0 rgba(255,250,235,.22);
    }
    .aw-choice-btn:disabled { opacity: .45; cursor: not-allowed; }
    .aw-choice-left { display: flex; align-items: center; gap: 10px; }
    .aw-choice-key {
      display: inline-flex; align-items: center; justify-content: center;
      min-width: 22px; height: 22px; padding: 0 5px; border-radius: 50%;
      background: rgba(211,188,142,.18); border: 1px solid rgba(211,188,142,.82);
      color: #f3cb6c; font-size: 11px; font-weight: 800;
    }
    .aw-choice-cost {
      font-size: 11.5px; font-weight: 700; color: #d3bc8e; white-space: nowrap;
    }

    /* Sora's Alchemy Shop Modal — Genshin Parchment-Cream / Deep-Slate / Antique-Gold Fantasy Aesthetic! */
    .aw-dlg-box.aw-shop-mode {
      padding: 18px 24px 14px;
      border-radius: 16px;
      background: linear-gradient(162deg, rgba(28,34,51,.95) 0%, rgba(20,25,39,.97) 100%);
      border: 1.6px solid #d3bc8e;
      box-shadow:
        0 14px 40px rgba(6,9,18,.82),
        0 0 0 4px rgba(28,34,51,.55),
        inset 0 0 0 1px rgba(236,229,216,.18),
        inset 0 1px 0 rgba(255,250,235,.28);
      backdrop-filter: blur(12px);
    }
    .aw-dlg-box.aw-shop-mode .aw-dlg-header {
      margin-bottom: 4px;
    }
    .aw-dlg-box.aw-shop-mode .aw-dlg-text {
      font-size: 14.5px; line-height: 1.56; min-height: 40px;
      color: #ece5d8;
      padding: 8px 14px; border-radius: 10px;
      background: rgba(236,229,216,.07);
      border: 1px solid rgba(211,188,142,.24);
      text-shadow: 0 1px 3px rgba(8,10,20,.82);
    }
    .aw-dlg-box.aw-shop-mode .aw-choice-btn {
      border-radius: 11px;
      padding: 9px 15px;
      background: linear-gradient(90deg, #ece5d8 0%, #e4dac8 100%);
      border: 1.4px solid #c5ab78;
      color: #1c2233;
      box-shadow: 0 3px 10px rgba(8,11,22,.34), inset 0 1px 0 rgba(255,255,255,.78);
    }
    .aw-dlg-box.aw-shop-mode .aw-choice-btn:hover:not(:disabled) {
      background: linear-gradient(90deg, #fffaf0 0%, #f3e8d2 100%);
      border-color: #f3cb6c;
      color: #141928;
      box-shadow: 0 4px 16px rgba(211,188,142,.42), inset 0 1px 0 #ffffff;
    }
    .aw-dlg-box.aw-shop-mode .aw-choice-btn .aw-choice-key {
      background: #1c2233; border-color: #d3bc8e; color: #f3cb6c;
    }
    .aw-dlg-box.aw-shop-mode .aw-choice-btn .aw-choice-cost {
      padding: 3px 10px; border-radius: 999px;
      background: rgba(28,34,51,.12);
      border: 1px solid rgba(28,34,51,.22);
      color: #254844; font-weight: 800;
    }
    .aw-dlg-box.aw-shop-mode .aw-choice-btn:last-child {
      background: linear-gradient(90deg, rgba(28,34,51,.92), rgba(36,44,66,.88));
      border-color: rgba(211,188,142,.65);
      color: #ece5d8;
    }
    .aw-dlg-box.aw-shop-mode .aw-choice-btn:last-child:hover {
      background: linear-gradient(90deg, rgba(46,54,78,.96), rgba(34,42,64,.94));
      border-color: #f3cb6c; color: #fffaf0;
    }
    .aw-dlg-box.aw-shop-mode .aw-choice-btn:last-child .aw-choice-cost {
      background: rgba(211,188,142,.15); border-color: rgba(211,188,142,.42); color: #f3cb6c;
    }

    .aw-dlg-footer {
      display: flex; justify-content: space-between; align-items: center; gap: 12px;
      margin-top: 10px; padding-top: 7px;
      border-top: 1px solid rgba(211,188,142,.22);
      font-size: 11.5px; color: rgba(236,229,216,.80); letter-spacing: .06em;
    }
    .aw-dlg-footer kbd {
      padding: 1px 6px; border-radius: 4px;
      border: 1px solid rgba(211,188,142,.56);
      color: #f3cb6c; background: rgba(28,34,51,.72);
      font-size: 10.5px; margin: 0 2px;
    }

    /* HUD "Main Story" Objective Tracker (Compact Default Collapsible Glass Pill under Minimap) */
    #awStoryTracker {
      position: fixed; right: 14px; top: 144px; width: 214px; z-index: 15;
      padding: 8px 10px 8px 11px; border-radius: 8px;
      background: rgba(14,20,36,.78);
      border: 1px solid rgba(211,188,142,.44);
      border-left: 2.5px solid #e8d4a2;
      box-shadow: 0 4px 14px rgba(6,9,18,.38), inset 0 1px 0 rgba(255,250,236,.10);
      backdrop-filter: blur(8px);
      pointer-events: auto; cursor: pointer; display: none; text-align: left;
      transition: opacity .25s ease, background .18s ease, border-color .18s ease, padding .18s ease;
    }
    #awStoryTracker:hover {
      border-color: rgba(232,212,162,.74);
      background: rgba(18,26,46,.84);
    }
    #awStoryTracker.aw-st-compact {
      padding: 6px 10px;
      background: rgba(14,20,36,.56);
    }
    #awStoryTracker.aw-st-compact:hover {
      background: rgba(18,26,46,.78);
    }
    body.aw-cinema-mode #awStoryTracker { opacity: 0 !important; pointer-events: none !important; }
    body.aw-hud-zen #awStoryTracker { display: none !important; }
    .aw-st-head {
      display: flex; justify-content: space-between; align-items: center; gap: 6px;
      font-size: 9.5px; font-weight: 800; letter-spacing: .15em; color: #d3bc8e;
      margin-bottom: 3px;
    }
    .aw-st-head-r {
      display: inline-flex; align-items: center; gap: 5px;
    }
    .aw-st-ch {
      font-size: 11px; font-weight: 800; color: #f3cb6c; letter-spacing: .04em;
      margin-bottom: 3px; text-shadow: 0 1px 3px rgba(6,8,18,.9);
    }
    .aw-st-obj-row {
      display: flex; align-items: flex-start; justify-content: space-between; gap: 6px;
    }
    .aw-st-obj {
      font-size: 11px; line-height: 1.36; color: #ece5d8;
      text-shadow: 0 1px 2px rgba(6,8,18,.92);
      flex: 1; min-width: 0;
    }
    .aw-st-dist {
      display: inline-block; margin-left: 4px; color: #90e8ff; font-weight: 700;
    }
    .aw-st-toggle {
      display: none; align-items: center; justify-content: center;
      color: #e8d4a2; font-size: 10px; line-height: 1; opacity: .88;
      flex-shrink: 0; margin-top: 2px;
    }
    #awStoryTracker.aw-st-compact .aw-st-head,
    #awStoryTracker.aw-st-compact .aw-st-ch {
      display: none;
    }
    #awStoryTracker.aw-st-compact .aw-st-obj {
      display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical;
      overflow: hidden;
    }
    #awStoryTracker.aw-st-compact .aw-st-toggle {
      display: inline-flex;
    }
    .aw-st-log {
      margin-top: 5px; padding: 2px 0; color: #ffe3a6; font: 600 11px 'Segoe UI',sans-serif;
      cursor: pointer; border: none; background: none;
    }
    .aw-st-log:hover { text-decoration: underline; }
    #awStoryTracker.aw-st-compact .aw-st-log { display: none; }

    @media (max-width: 760px) {
      .aw-dialogue-wrap { grid-template-columns: 136px 1fr; gap: 10px; }
      #awStoryTracker { width: 196px; right: 12px; }
    }
  `;
  document.head.appendChild(style);

  const root = document.createElement('div');
  root.id = 'awCinemaRoot';
  root.innerHTML = `
    <div class="aw-cinema-vignette"></div>
    <div class="aw-dlg-floor"></div>
    <div class="aw-lb-bar aw-lb-top">
      <div class="aw-cinema-tag" id="awCinemaTag">THE SECOND BELL</div>
      <div class="aw-top-controls">
        <button type="button" class="aw-cinema-pill aw-auto-btn" id="awAutoBtn" title="Auto-advance dialogue">▶ AUTO</button>
        <button type="button" class="aw-cinema-pill aw-skip-btn" id="awSkipBtn"><kbd>Tab</kbd> SKIP ⏭</button>
      </div>
    </div>
    <div class="aw-lb-bar aw-lb-bot"></div>
    <div class="aw-chapter-card" id="awChapterCard">
      <div class="aw-ch-code" id="awChCode"></div>
      <div class="aw-ch-ornament"><span class="aw-ch-crest">✦</span></div>
      <div class="aw-ch-title" id="awChTitle"></div>
      <div class="aw-ch-ornament-bot"></div>
      <div class="aw-ch-sub" id="awChSub"></div>
    </div>
    <div class="aw-cinema-flash" id="awCinemaFlash"></div>
    <div class="aw-dialogue-wrap" id="awDlgWrap">
      <div class="aw-portrait-stage" id="awPortraitStage">
        <div class="aw-portrait-card" id="awPortraitCard">
          <div class="aw-portrait-sheen"></div>
          <div class="aw-portrait-corner"></div>
        </div>
      </div>
      <div class="aw-dlg-box" id="awDlgBox">
        <div>
          <div class="aw-dlg-header">
            <span class="aw-dlg-speaker" id="awDlgSpeaker"></span>
            <span class="aw-dlg-badge" id="awDlgBadge"></span>
          </div>
          <div class="aw-dlg-divider"><span class="aw-dlg-star">✦</span></div>
          <div class="aw-dlg-text"><span id="awDlgBody"></span><span class="aw-dlg-cursor" id="awDlgCursor"></span></div>
          <div class="aw-choices" id="awChoices"></div>
        </div>
        <div class="aw-dlg-footer" id="awDlgFooter">
          <span id="awDlgStats"></span>
          <span id="awDlgHint"><kbd>Space</kbd> / <kbd>E</kbd> · Continue</span>
        </div>
      </div>
    </div>
  `;
  document.body.appendChild(root);

  const tracker = document.createElement('div');
  tracker.id = 'awStoryTracker';
  tracker.className = 'aw-st-compact';
  tracker.title = 'Click to toggle quest details · Press N for Journal';
  tracker.innerHTML = `
    <div class="aw-st-head"><span>✦ QUEST</span><span class="aw-st-head-r"><span id="awStCode"></span><span aria-hidden="true">▴</span></span></div>
    <div class="aw-st-ch" id="awStTitle"></div>
    <div class="aw-st-obj-row"><div class="aw-st-obj" id="awStObj"></div><span class="aw-st-toggle" aria-hidden="true">▾</span></div>
    <button type="button" class="aw-st-log">Open Quest Journal ›</button>
  `;
  ['mousedown', 'mouseup', 'pointerdown', 'pointerup'].forEach((evName) => {
    tracker.addEventListener(evName, (e) => { e.stopPropagation(); });
  });
  tracker.querySelector('.aw-st-log').addEventListener('click', e => {
    e.stopPropagation();
    handlers.openStory?.();
  });
  tracker.addEventListener('click', (e) => {
    e.stopPropagation();
    tracker.classList.toggle('aw-st-compact');
  });
  document.body.appendChild(tracker);

  const portraitStage = root.querySelector('#awPortraitStage');
  const portraitCard = root.querySelector('#awPortraitCard');
  if (portraitCanvas && portraitCard) {
    portraitCard.insertBefore(portraitCanvas, portraitCard.firstChild);
  }

  const autoBtn = root.querySelector('#awAutoBtn');
  const skipBtn = root.querySelector('#awSkipBtn');
  const dlgBox = root.querySelector('#awDlgBox');
  const dlgWrap = root.querySelector('#awDlgWrap');
  const chCard = root.querySelector('#awChapterCard');
  const flashEl = root.querySelector('#awCinemaFlash');
  const choicesEl = root.querySelector('#awChoices');
  const speakerEl = root.querySelector('#awDlgSpeaker');
  const badgeEl = root.querySelector('#awDlgBadge');
  const bodyEl = root.querySelector('#awDlgBody');
  const cursorEl = root.querySelector('#awDlgCursor');
  const hintEl = root.querySelector('#awDlgHint');
  const statsEl = root.querySelector('#awDlgStats');
  const cinemaTagEl = root.querySelector('#awCinemaTag');

  // Stop canvas drag / sword attack propagation when clicking cinema UI
  const swallow = (e) => { e.stopPropagation(); };
  ['mousedown', 'mouseup', 'pointerdown', 'pointerup'].forEach((evName) => {
    dlgWrap.addEventListener(evName, swallow);
    skipBtn.addEventListener(evName, swallow);
    if (autoBtn) autoBtn.addEventListener(evName, swallow);
  });

  if (autoBtn) {
    autoBtn.addEventListener('click', (e) => {
      e.preventDefault();
      e.stopPropagation();
      if (handlers.onUserGesture) handlers.onUserGesture(e);
      if (handlers.onToggleAuto) handlers.onToggleAuto();
    });
  }

  skipBtn.addEventListener('click', (e) => {
    e.preventDefault();
    e.stopPropagation();
    if (handlers.onUserGesture) handlers.onUserGesture(e);
    if (handlers.onSkip) handlers.onSkip();
  });

  dlgBox.addEventListener('click', (e) => {
    if (e.target && e.target.closest && e.target.closest('.aw-choice-btn')) return;
    e.preventDefault();
    e.stopPropagation();
    if (handlers.onUserGesture) handlers.onUserGesture(e);
    if (handlers.onBoxClick) handlers.onBoxClick();
  });

  let chTimer = null;
  let flashTimer = null;
  let lastSpeakerId = '';
  let lastSpeakerMeta = '';
  let lastBodyText = null;
  let lastStatsHtml = null;
  let lastHintHtml = null;
  let lastChoicesSig = null;

  function setAutoState(on) {
    if (!autoBtn) return;
    autoBtn.classList.toggle('active', !!on);
    autoBtn.textContent = on ? '⏸ PAUSE' : '▶ AUTO';
  }

  function setLetterbox(active, canSkip, tagText) {
    root.classList.toggle('lb-on', !!active);
    root.classList.toggle('can-skip', !!(active && canSkip));
    document.body.classList.toggle('aw-cinema-mode', !!active);
    if (tagText && cinemaTagEl) cinemaTagEl.textContent = tagText;
  }

  function showChapterCard(code, title, sub, durationMs = 3800) {
    root.querySelector('#awChCode').textContent = code || '';
    root.querySelector('#awChTitle').textContent = title || '';
    root.querySelector('#awChSub').textContent = sub || '';
    chCard.classList.add('show');
    clearTimeout(chTimer);
    chTimer = setTimeout(() => {
      chCard.classList.remove('show');
    }, durationMs);
  }

  function flashScreen(color = '#fff6df', peakOpacity = 0.78, holdMs = 110) {
    flashEl.style.transition = 'none';
    flashEl.style.background = color;
    flashEl.style.opacity = String(peakOpacity);
    void flashEl.offsetWidth;
    clearTimeout(flashTimer);
    flashTimer = setTimeout(() => {
      flashEl.style.transition = 'opacity .55s ease-out';
      flashEl.style.opacity = '0';
    }, holdMs);
  }

  function renderDialogue({ speakerId, speaker, badge, auraColor, auraSecondary, visibleText, isDone, choices, footerStats, hintHtml, isShop }) {
    dlgWrap.classList.add('open');
    root.classList.add('dlg-open');
    root.classList.toggle('shop-open', !!isShop);
    dlgBox.classList.toggle('aw-shop-mode', !!isShop);

    const spIdKey = String(speakerId || speaker || '');
    const spMeta = `${spIdKey}|${speaker || ''}|${badge || ''}|${auraColor || ''}|${auraSecondary || ''}`;
    if (spMeta !== lastSpeakerMeta) {
      lastSpeakerMeta = spMeta;
      speakerEl.textContent = speaker || '';
      badgeEl.textContent = badge || '';
      badgeEl.style.display = badge ? 'inline-block' : 'none';
      if (auraColor) {
        dlgWrap.style.setProperty('--aw-aura', auraColor);
      }
      if (auraSecondary) {
        dlgWrap.style.setProperty('--aw-aura2', auraSecondary);
      }
    }
    if (spIdKey !== lastSpeakerId) {
      lastSpeakerId = spIdKey;
      if (portraitStage) {
        portraitStage.classList.remove('entering');
        void portraitStage.offsetWidth;
        portraitStage.classList.add('entering');
      }
    }

    const txt = visibleText || '';
    if (txt !== lastBodyText) {
      lastBodyText = txt;
      bodyEl.textContent = txt;
    }

    cursorEl.style.display = isDone && (!choices || !choices.length) ? 'inline-block' : 'none';

    const stHtml = footerStats || '';
    if (stHtml !== lastStatsHtml) {
      lastStatsHtml = stHtml;
      statsEl.innerHTML = stHtml;
    }

    const hHtml = hintHtml || (choices && choices.length
      ? 'Press a number key or click to choose'
      : '<kbd>Space</kbd> / <kbd>E</kbd> · Continue');
    if (hHtml !== lastHintHtml) {
      lastHintHtml = hHtml;
      hintEl.innerHTML = hHtml;
    }

    const choiceSig = (choices && choices.length)
      ? choices.map((c) => `${c.label}|${c.costText || ''}|${c.disabled ? 1 : 0}`).join(';;')
      : '';
    if (choiceSig !== lastChoicesSig) {
      lastChoicesSig = choiceSig;
      choicesEl.innerHTML = '';
      if (choices && choices.length) {
        choices.forEach((ch, idx) => {
          const btn = document.createElement('button');
          btn.type = 'button';
          btn.className = 'aw-choice-btn';
          btn.disabled = !!ch.disabled;
          const left = document.createElement('span');
          left.className = 'aw-choice-left';
          const k = document.createElement('span');
          k.className = 'aw-choice-key';
          k.textContent = String(idx + 1);
          const lbl = document.createElement('span');
          lbl.textContent = ch.label;
          left.appendChild(k);
          left.appendChild(lbl);
          btn.appendChild(left);
          if (ch.costText) {
            const right = document.createElement('span');
            right.className = 'aw-choice-cost';
            right.textContent = ch.costText;
            btn.appendChild(right);
          }
          btn.addEventListener('click', (e) => {
            e.preventDefault();
            e.stopPropagation();
            if (handlers.onUserGesture) handlers.onUserGesture(e);
            if (!ch.disabled && handlers.onChoice) handlers.onChoice(idx);
          });
          choicesEl.appendChild(btn);
        });
      }
    }
  }

  function hideDialogue() {
    dlgWrap.classList.remove('open');
    root.classList.remove('dlg-open', 'shop-open');
    dlgBox.classList.remove('aw-shop-mode');
    choicesEl.innerHTML = '';
    lastSpeakerId = '';
    lastSpeakerMeta = '';
    lastBodyText = null;
    lastStatsHtml = null;
    lastHintHtml = null;
    lastChoicesSig = null;
  }

  function updateTracker(visible, code, title, objHtml) {
    if (!visible) {
      tracker.style.display = 'none';
      return;
    }
    tracker.style.display = 'block';
    tracker.querySelector('#awStCode').textContent = code || '';
    tracker.querySelector('#awStTitle').textContent = title || '';
    tracker.querySelector('#awStObj').innerHTML = objHtml || '';
  }

  function dispose() {
    clearTimeout(chTimer);
    clearTimeout(flashTimer);
    document.body.classList.remove('aw-cinema-mode');
    if (root.parentNode) root.parentNode.removeChild(root);
    if (tracker.parentNode) tracker.parentNode.removeChild(tracker);
    if (style.parentNode) style.parentNode.removeChild(style);
  }

  return {
    hasDOM: true,
    setAutoState,
    setLetterbox,
    showChapterCard,
    flashScreen,
    renderDialogue,
    hideDialogue,
    updateTracker,
    dispose
  };
}

/* ===== RICH CHAPTER-REACTIVE VILLAGER & CAST CONVERSATIONS ===== */
function getSideDialogue(npcId, chapter, state) {
  const done = chapter >= 6 || state.dragonPurified;
  switch (npcId) {
    case 'takeshi':
      if (done) {
        return [
          { speaker: 'takeshi', expr: 'smile', text: `Last night, for the first time in seven years, the entire watch slept straight through till dawn.` },
          { speaker: 'kaito', expr: 'smile', text: `Thank you for keeping the village gates safe for everyone, Takeshi.` }
        ];
      }
      if (chapter >= 4) {
        return [
          { speaker: 'takeshi', expr: 'determined', text: `Elder Genkei ordered everyone to shelter at the shrine. Leave the village gate to me!` }
        ];
      }
      if (chapter === 3) {
        return [
          { speaker: 'takeshi', expr: 'serious', text: `Haku is still holding the outpost. Watch out for wolves along the trail.` }
        ];
      }
      return [
        { speaker: 'takeshi', expr: 'serious', text: `I’m Takeshi, captain of the patrol. The Slimes out in the meadows have turned awfully fierce lately.` },
        { speaker: 'takeshi', expr: 'smile', text: `If you can swing a blade, head up to the shrine and lend Ayaka a hand.` }
      ];

    case 'mei':
      if (done) {
        return [
          { speaker: 'mei', expr: 'smile', text: `Kaito, tea’s on the house today. Come sit and share a cup with us.` },
          { speaker: 'kaito', expr: 'smile', text: `This smells wonderful. Thank you, Mei!` }
        ];
      }
      if (chapter >= 3) {
        return [
          { speaker: 'mei', expr: 'sad', text: `Every time the dragon roars, the tea trembles in the pot. I’ve kept a hot cup steeping just for you.` }
        ];
      }
      return [
        { speaker: 'mei', expr: 'smile', text: `Come rest beneath the cherry blossoms. A warm cup of tea will bring your strength back.` },
        { speaker: 'mei', expr: 'neutral', text: `Sora set up her apothecary stall right on the veranda. Just ask her if you need supplies.` }
      ];

    case 'hana':
      if (done) {
        return [
          { speaker: 'hana', expr: 'smile', text: `Kaito, every single bare branch burst into bloom this morning!` },
          { speaker: 'hana', expr: 'smile', text: `My grandmother always said the cherry trees remember the name of everyone who ever stood beneath them.` }
        ];
      }
      if (chapter >= 4) {
        return [
          { speaker: 'hana', expr: 'sad', text: `The petals look so crimson tonight… I just hope everyone is still here come morning.` }
        ];
      }
      return [
        { speaker: 'hana', expr: 'smile', text: `I’m weaving blossom garlands with Ayaka. You’ll find her up at the shrine.` }
      ];

    case 'ken':
      if (done) {
        return [
          { speaker: 'ken', expr: 'smile', text: `The lake is smooth as glass today—and the fish are finally biting again!` }
        ];
      }
      if (chapter >= 3) {
        return [
          { speaker: 'ken', expr: 'serious', text: `The stream rushing down from Shadow Woods has turned ink-black. What on earth is happening up there?` }
        ];
      }
      return [
        { speaker: 'ken', expr: 'smile', text: `Easy there, friend. The koi in this pond spook at the slightest sound.` }
      ];

    case 'haru':
      if (done) {
        return [
          { speaker: 'haru', expr: 'surprised', text: `Big brother Kaito, are you really a Dragon Knight?!` },
          { speaker: 'haru', expr: 'determined', text: `When I grow up, I’m gonna ask Master Renji to forge me a sword too!` }
        ];
      }
      if (chapter >= 3 && state.companionUnlocked) {
        return [
          { speaker: 'haru', expr: 'surprised', text: `That silver-haired swordsman traveling with you looks so cool!` }
        ];
      }
      return [
        { speaker: 'haru', expr: 'smile', text: `Hey, Kaito! Can I borrow that scarf of yours someday?` }
      ];

    case 'daiki':
      if (done) {
        return [
          { speaker: 'daiki', expr: 'smile', text: `The dark mist has cleared from the forest. Tomorrow I’ll haul fresh timber to mend the village gate.` }
        ];
      }
      if (chapter === 1) {
        return [
          { speaker: 'daiki', expr: 'smile', text: `Need timber? Step up close to a tree trunk and press J or Left Click to chop it down.` }
        ];
      }
      return [
        { speaker: 'daiki', expr: 'neutral', text: `The trees around the village burn hot and clean. Master Renji swears by them for his furnace.` }
      ];

    case 'ayaka':
      if (done) {
        return [
          { speaker: 'ayaka', expr: 'smile', text: `Do you hear that? The shrine bell is singing in the breeze again.` },
          { speaker: 'ayaka', expr: 'smile', text: `No matter how far your road takes you, someone will always be waiting for you here.` }
        ];
      }
      if (chapter === 1) {
        return [
          { speaker: 'ayaka', expr: 'serious', text: `You’ve cleared ${Math.min(3,state.slimeKills)}/3 Slimes and gathered ${Math.min(2,state.woodGathered)}/2 Wood. Once you’re done, bring the timber to Master Renji’s forge.` }
        ];
      }
      if (chapter >= 4) {
        return [
          { speaker: 'ayaka', expr: 'sad', text: `You still put everyone else ahead of yourself. Please stay safe, Kaito.` }
        ];
      }
      return [
        { speaker: 'ayaka', expr: 'smile', text: `Every time you draw near, the crack along the shrine bell begins to glow.` }
      ];

    case 'renji':
      if (done) {
        return [
          { speaker: 'renji', expr: 'smile', text: `Skywing is still humming! Never in all my years have I heard steel sing like that!` }
        ];
      }
      if (state.bladeReforged) {
        return [
          { speaker: 'renji', expr: 'determined', text: `Take good care of that blade. Someone has waited a long, long time to hear its ring.` }
        ];
      }
      return [
        { speaker: 'renji', expr: 'serious', text: `My furnace is dying down to embers. Fetch me two logs of good timber, lad.` }
      ];

    case 'haku':
      if (done) {
        return [
          { speaker: 'haku', expr: 'smile', text: `Seven years of waiting—finally over. Next time you head out, you’d better invite me along.` }
        ];
      }
      if (state.companionUnlocked) {
        return [
          { speaker: 'haku', expr: 'determined', text: `Keep pushing forward. I’ve got your back!` }
        ];
      }
      return [
        { speaker: 'haku', expr: 'serious', text: `The forest wind smells of ash tonight. Stay close to the trail.` }
      ];

    case 'elder':
      if (done) {
        return [
          { speaker: 'elder', expr: 'smile', text: `Dragon Knight of Sakura Village, the road home will always stand open for you.` }
        ];
      }
      if (chapter === 5) {
        return [
          { speaker: 'elder', expr: 'determined', text: `Aether is waiting for you in the plaza. Listen closely to that heartbeat.` }
        ];
      }
      return [
        { speaker: 'elder', expr: 'neutral', text: `This village has weathered many storms. Sooner or later, someone always hears the bell.` }
      ];

    case 'guildmaster':
      return [
        { speaker: 'guildmaster', expr: 'smile', text: `Welcome to Starlight Port. I’m Aurel, Guildmaster of the Merchant Guild.` },
        { speaker: 'guildmaster', expr: 'determined', text: `Just keep your eyes on the crystal spire at the plaza center and you’ll find the docks.` }
      ];

    case 'portmerchant':
      return [
        { speaker: 'portmerchant', expr: 'smile', text: `Fresh cargo just rolled into the harbor this morning! Care to see some sea pearls?` },
        { speaker: 'portmerchant', expr: 'neutral', text: `Stick around until nightfall—the entire waterfront lights up like a river of stars.` }
      ];

    default:
      return [
        { speaker: npcId, expr: 'smile', text: `May the winds keep you safe on your journey.` }
      ];
  }
}

/* ===== MAIN STORY, CUTSCENE CAMERA DIRECTOR & PORTRAIT SYSTEM FACTORY ===== */
export function createStorySystem(ctx = {}) {
  const THREE = ctx.THREE;
  if (!THREE) throw new Error('createStorySystem requires ctx.THREE');

  const scene = ctx.scene || null;
  const camera = ctx.camera || null;
  const P = ctx.P || { pos: new THREE.Vector3(0, 1.5, 0), face: 0, faceT: 0, hp: 120, maxHp: 120, st: 100, lvl: 1, atkBonus: 0 };
  if (typeof P.atkBonus !== 'number' || !Number.isFinite(P.atkBonus)) P.atkBonus = 0;

  const G = ctx.G || { run: true, time: 0, wood: 0, crystals: 0, kills: 0, dragonKills: 0, shake: 0 };
  const CAM = ctx.CAM || { yaw: 0, pitch: 0.25, dist: 5, distT: 5, look: new THREE.Vector3(0, 2.7, 0) };
  const S = ctx.S || { fov: 50, time: 10, auto: false };
  const sun = ctx.sun || null;
  const SUN_OFF = ctx.SUN_OFF || null;
  const sky = ctx.sky || null;
  const WATER_Y = typeof ctx.WATER_Y === 'number' ? ctx.WATER_Y : -1.2;
  const groundY = typeof ctx.groundY === 'function'
    ? ctx.groundY
    : (typeof ctx.heightAt === 'function' ? (x, z) => Math.max(ctx.heightAt(x, z), WATER_Y - 0.4) : () => 1.5);

  const FALLBACK_SPOTS = {
    ayaka: { x: -5.4, z: -11.6 },
    renji: { x: -15.5, z: -5.1 },
    sora: { x: 12.0, z: 2.6 },
    elder: { x: -13.2, z: -16.2 },
    haku: { x: 0.0, z: -153.2 },
    takeshi: { x: -2.4, z: -33.4 },
    mei: { x: 12.2, z: 6.5 },
    hana: { x: -8.6, z: 5.4 },
    ken: { x: -21.2, z: 38.4 },
    haru: { x: -4.6, z: 7.2 },
    daiki: { x: 9.4, z: -30.5 }
  };

  function resolveNpcSys() {
    if (typeof ctx.getNpcSys === 'function') return ctx.getNpcSys();
    return ctx.npcSys || null;
  }

  function resolveSpots() {
    if (ctx.spots) return ctx.spots;
    if (ctx.villageSys && ctx.villageSys.spots) return ctx.villageSys.spots;
    return null;
  }

  function lookupRawNPC(id) {
    const sys = resolveNpcSys();
    if (!sys) return null;
    const candidates = [id];
    if (id === 'elder') candidates.push('genkei');
    if (id === 'takeshi') candidates.push('guard');
    if (id === 'mei') candidates.push('teaKeeper', 'teakeeper');
    if (typeof sys.getNPC === 'function') {
      for (const c of candidates) {
        const found = sys.getNPC(c);
        if (found) return found;
      }
    }
    if (Array.isArray(sys.npcs)) {
      for (const c of candidates) {
        const found = sys.npcs.find((n) => n && (n.id === c || normalizeCastId(n.id) === id));
        if (found) return found;
      }
    }
    return null;
  }

  function getNPCPos(rawId, outVec) {
    const id = normalizeCastId(rawId);
    const out = outVec || new THREE.Vector3();
    const npc = lookupRawNPC(id);
    if (npc) {
      const p = npc.pos || (npc.root && npc.root.position) || (npc.group && npc.group.position);
      if (p && Number.isFinite(p.x) && Number.isFinite(p.z)) {
        const py = Number.isFinite(p.y) ? p.y : groundY(p.x, p.z);
        return out.set(p.x, py, p.z);
      }
    }
    const spMap = resolveSpots();
    const altKey = id === 'takeshi' ? 'guard' : id === 'mei' ? 'teaKeeper' : id === 'elder' ? 'genkei' : id;
    const sp = (spMap && (spMap[id] || spMap[altKey])) || FALLBACK_SPOTS[id] || { x: 0, z: -8 };
    const spy = Number.isFinite(sp.y) ? sp.y : groundY(sp.x, sp.z);
    return out.set(sp.x, spy, sp.z);
  }

  function setTimeOfDay(hour) {
    if (typeof ctx.setTimeOfDay === 'function') {
      ctx.setTimeOfDay(hour);
    } else {
      if (S) S.time = hour;
      if (typeof ctx.applyTime === 'function') ctx.applyTime(hour, false);
    }
  }

  function spawnCelestialDragon() {
    if (typeof ctx.spawnDragonNearPlayer === 'function') {
      return ctx.spawnDragonNearPlayer('celestial');
    }
    if (ctx.creatureSys && typeof ctx.creatureSys.spawnDragonNearPlayer === 'function') {
      return ctx.creatureSys.spawnDragonNearPlayer('celestial');
    }
    return null;
  }

  function getCelestialDragonPos(outVec) {
    const out = outVec || new THREE.Vector3();
    const cel = getActiveCelestialDragon();
    if (cel && cel.pos) return out.copy(cel.pos);
    return out.set(16, groundY(16, 38) + 22, 38);
  }

  function getActiveCelestialDragon() {
    const list = (ctx.creatureSys && ctx.creatureSys.dragons) || ctx.dragons || [];
    return list.find((d) => d && (d.variant === 'celestial' || d.id === 'celestial') && d.active);
  }

  function emitBurst(x, y, z, n, hex, spd = 7, up = 2.6) {
    if (typeof ctx.burst === 'function') ctx.burst(x, y, z, n, hex, spd, up);
  }
  function notifyToast(msg) {
    if (typeof ctx.toast === 'function') ctx.toast(msg);
  }
  function notifyLog(msg) {
    if (typeof ctx.logMsg === 'function') ctx.logMsg(msg);
  }
  function shakeCam(v) {
    if (typeof ctx.addShake === 'function') ctx.addShake(v);
    else if (G) G.shake = Math.min(1.2, (G.shake || 0) + v);
  }
  function grantXp(v) {
    if (typeof ctx.addXp === 'function') ctx.addXp(v);
  }

  /* ===== STORY PROGRESSION STATE ===== */
  const state = {
    started: false,
    vow: 'home',
    bell: 'idle',
    followBell: false,
    chapter: 0,
    step: 'prologue', // prologue | meet_ayaka | purify_gather | meet_renji | meet_sora | meet_haku | hunt_corrupted | meet_elder | boss_fight | finale_playing | completed
    slimeKills: 0,
    woodGathered: 0,
    forestKills: 0,
    bladeReforged: false,
    soraUnlocked: false,
    companionUnlocked: false,
    elderBlessed: false,
    dragonPurified: false,
    titleUnlocked: false,
    shopUpgrades: { potions: 0, atk: 0, hp: 0 }
  };

  /* ===== AUDIO, PORTRAIT ARTIST, DOM, & 3D BEACON ===== */
  const audio = createCinemaAudio();
  const portraits = createPortraitArtist();
  const beacon = createStoryBeacon(THREE, scene, groundY);
  const celestia = ctx.realmPortals?.realms?.find(r => r.def.id === 'celestia');
  const bellPoint = celestia && { x: celestia.spawnPos.x, z: celestia.spawnPos.z - 14 };
  if (bellPoint) bellPoint.y = celestia.floorAt(bellPoint.x, bellPoint.z);
  let bellModel = null;
  const onIsland = () => !!celestia && ctx.realmPortals.getActiveRealm()?.id === 'celestia';
  const notices = [];
  let noticeDelay = 0;

  function completeMission(step) {
    const mission = step === 'bell' ? BELL : MISSIONS.find(m => m.step === step);
    if (mission.xp) grantXp(mission.xp);
    const message = '✓ Completed · ' + mission.title + ' · ' + mission.reward;
    notifyLog(message);
    notices.push(message);
  }

  // Active sequence / dialogue / camera director runtime
  const seq = {
    active: false,
    cinemaCamera: false,
    canSkip: false,
    shopMode: false,
    tagText: 'THE SECOND BELL',
    focusNpcId: null,
    beats: [],
    beatIdx: 0,
    onComplete: null,
    onSkipCallback: null,
    charReveal: 0,
    fullText: '',
    waitingChoice: false,
    activeChoices: null,
    openedAtMs: 0,
    blipCooldown: 0,
    blinkT: 2.2,
    blinkVal: 0,
    talkPh: 0,
    autoPlay: false,
    autoTimer: 0
  };

  // Camera Director interpolation vectors
  const camState = {
    active: false,
    shotElapsed: 0,
    shotDur: 4.5,
    ease: 'smooth',
    fromPos: new THREE.Vector3(),
    toPos: new THREE.Vector3(),
    fromLook: new THREE.Vector3(),
    toLook: new THREE.Vector3(),
    curPos: new THREE.Vector3(),
    curLook: new THREE.Vector3(),
    fovFrom: 48,
    fovTo: 45,
    blendInit: false
  };
  const _vA = new THREE.Vector3();
  const _vB = new THREE.Vector3();
  const _vObj = new THREE.Vector3();

  const dom = createCinemaDOM(portraits.canvas, {
    openStory: ctx.openStory,
    onUserGesture: (ev) => audio.unlock(ev),
    onToggleAuto: () => {
      seq.autoPlay = !seq.autoPlay;
      seq.autoTimer = 0;
      dom.setAutoState(seq.autoPlay);
    },
    onSkip: () => skipCutscene(),
    onBoxClick: () => advanceDialogue(),
    onChoice: (idx) => chooseOption(idx)
  });

  function nowMs() {
    return (typeof performance !== 'undefined' && performance.now) ? performance.now() : Date.now();
  }

  /* ===== NPC QUEST BADGE SYNCHRONIZATION ===== */
  function syncQuestMarkers() {
    const sys = resolveNpcSys();
    if (!sys || typeof sys.setQuestMarker !== 'function') return;
    const allMain = ['ayaka', 'renji', 'sora', 'haku', 'elder'];
    for (const id of allMain) sys.setQuestMarker(id, null);

    if (state.soraUnlocked) sys.setQuestMarker('sora', 'shop');

    if (state.chapter === 1) {
      sys.setQuestMarker('ayaka', state.step === 'meet_ayaka' ? '!' : '?');
    } else if (state.chapter === 2) {
      if (state.step === 'meet_renji') sys.setQuestMarker('renji', '!');
      else if (state.step === 'meet_sora') sys.setQuestMarker('sora', '!');
    } else if (state.chapter === 3) {
      if (state.step === 'meet_haku') sys.setQuestMarker('haku', '!');
      else if (state.step === 'hunt_corrupted') sys.setQuestMarker('haku', '?');
    } else if (state.chapter === 4) {
      sys.setQuestMarker('elder', '!');
    } else if (state.chapter === 5) {
      sys.setQuestMarker('ayaka', '?');
      sys.setQuestMarker('elder', '?');
    }
    if (state.bell === 'return') sys.setQuestMarker('ayaka', '!');
  }

  function setDialogueNpcFocus(npcId) {
    seq.focusNpcId = npcId || null;
    const sys = resolveNpcSys();
    if (sys && typeof sys.setDialogueFocus === 'function') {
      sys.setDialogueFocus(npcId || null);
    }
  }

  function facePlayerToward(tx, tz) {
    if (!P || !P.pos) return;
    const dx = tx - P.pos.x;
    const dz = tz - P.pos.z;
    if (Math.hypot(dx, dz) > 0.05) {
      P.face = Math.atan2(dx, dz);
      P.faceT = P.face;
      if (ctx.hero && ctx.hero.root) {
        ctx.hero.root.rotation.y = P.face;
      }
    }
  }

  function stagePlayerNearNPC(npcId, dist = 2.35) {
    const npcPos = getNPCPos(npcId, _vA);
    const dx = P.pos.x - npcPos.x;
    const dz = P.pos.z - npcPos.z;
    const curD = Math.hypot(dx, dz);
    let dirX = 0, dirZ = 1;
    if (curD > 0.25 && curD < 18) {
      dirX = dx / curD;
      dirZ = dz / curD;
    } else {
      const toCenter = Math.hypot(-npcPos.x, -npcPos.z) || 1;
      dirX = -npcPos.x / toCenter;
      dirZ = -npcPos.z / toCenter;
    }
    const px = npcPos.x + dirX * dist;
    const pz = npcPos.z + dirZ * dist;
    const py = groundY(px, pz);
    if (py > WATER_Y + 0.25) {
      P.pos.set(px, py, pz);
      if (P.vel) P.vel.set(0, 0, 0);
      if (ctx.hero && ctx.hero.root) ctx.hero.root.position.copy(P.pos);
    }
    facePlayerToward(npcPos.x, npcPos.z);
  }

  /* ===== CAMERA SHOT RESOLVER & CINEMATOGRAPHY FRAMING ===== */
  function clampCamPoint(v) {
    const minY = Math.max(groundY(v.x, v.z) + 0.72, WATER_Y + 0.62);
    if (v.y < minY) v.y = minY;
    return v;
  }

  function buildTwoShot(npcId, variant = 'ots') {
    const npcPos = getNPCPos(npcId, new THREE.Vector3());
    const pPos = P.pos ? P.pos.clone() : new THREE.Vector3(0, groundY(0, 0), 0);
    const midX = (npcPos.x * 0.58 + pPos.x * 0.42);
    const midZ = (npcPos.z * 0.58 + pPos.z * 0.42);
    const midY = Math.max(npcPos.y, pPos.y) + 1.38;

    let dx = npcPos.x - pPos.x;
    let dz = npcPos.z - pPos.z;
    const d = Math.hypot(dx, dz) || 1;
    dx /= d;
    dz /= d;
    // Perpendicular right vector so subjects sit cleanly in center-right of widescreen frame (clear of left 2D portrait!)
    const rx = -dz;
    const rz = dx;

    if (variant === 'closeup') {
      const fPos = clampCamPoint(new THREE.Vector3(
        npcPos.x - dx * 2.45 + rx * 1.15,
        npcPos.y + 1.56,
        npcPos.z - dz * 2.45 + rz * 1.15
      ));
      const tPos = clampCamPoint(new THREE.Vector3(
        npcPos.x - dx * 2.05 + rx * 0.92,
        npcPos.y + 1.52,
        npcPos.z - dz * 2.05 + rz * 0.92
      ));
      const lk = new THREE.Vector3(npcPos.x - rx * 0.22, npcPos.y + 1.44, npcPos.z - rz * 0.22);
      return { fromPos: fPos, toPos: tPos, fromLook: lk, toLook: lk.clone(), fovFrom: 43, fovTo: 41, dur: 5.2 };
    }

    if (variant === 'wide') {
      const fPos = clampCamPoint(new THREE.Vector3(
        midX + rx * 5.2 - dx * 2.6,
        midY + 1.35,
        midZ + rz * 5.2 - dz * 2.6
      ));
      const tPos = clampCamPoint(new THREE.Vector3(
        midX + rx * 4.4 - dx * 1.6,
        midY + 1.05,
        midZ + rz * 4.4 - dz * 1.6
      ));
      const lk = new THREE.Vector3(midX - rx * 0.35, midY - 0.06, midZ - rz * 0.35);
      return { fromPos: fPos, toPos: tPos, fromLook: lk, toLook: lk.clone(), fovFrom: 48, fovTo: 45, dur: 6.0 };
    }

    // Classic anime movie two-shot / over-shoulder
    const fPos = clampCamPoint(new THREE.Vector3(
      midX + rx * 3.35 - dx * 1.95,
      midY + 0.42,
      midZ + rz * 3.35 - dz * 1.95
    ));
    const tPos = clampCamPoint(new THREE.Vector3(
      midX + rx * 2.95 - dx * 1.35,
      midY + 0.32,
      midZ + rz * 2.95 - dz * 1.35
    ));
    const lk = new THREE.Vector3(midX - rx * 0.32, midY - 0.04, midZ - rz * 0.32);
    return { fromPos: fPos, toPos: tPos, fromLook: lk, toLook: lk.clone(), fovFrom: 45, fovTo: 43, dur: 5.5 };
  }

  function applyBeatShot(beat) {
    if (!seq.cinemaCamera || !camera) return;
    let spec = typeof beat.shot === 'function' ? beat.shot() : beat.shot;
    if (typeof spec === 'string') {
      const targetId = (beat.speaker && normalizeCastId(beat.speaker) !== 'kaito')
        ? normalizeCastId(beat.speaker)
        : (seq.focusNpcId || 'ayaka');
      spec = buildTwoShot(targetId, spec);
    } else if (!spec && seq.focusNpcId) {
      spec = buildTwoShot(seq.focusNpcId, 'ots');
    }
    if (!spec) return;

    const toVec = (v, fallback) => {
      if (!v) return fallback.clone();
      if (v.isVector3) return v.clone();
      if (Array.isArray(v)) return new THREE.Vector3(v[0], v[1], v[2]);
      return new THREE.Vector3(v.x || 0, v.y || 0, v.z || 0);
    };

    camState.active = true;
    camState.shotElapsed = 0;
    camState.shotDur = Math.max(0.5, spec.dur || 5.0);
    camState.ease = spec.ease || 'smooth';
    camState.fromPos.copy(clampCamPoint(toVec(spec.fromPos, camera.position)));
    camState.toPos.copy(clampCamPoint(toVec(spec.toPos, camState.fromPos)));
    camState.fromLook.copy(toVec(spec.fromLook, P.pos));
    camState.toLook.copy(toVec(spec.toLook, camState.fromLook));
    camState.fovFrom = spec.fovFrom || 46;
    camState.fovTo = spec.fovTo || camState.fovFrom;

    if (!camState.blendInit || spec.cut) {
      camState.curPos.copy(camState.fromPos);
      camState.curLook.copy(camState.fromLook);
      camState.blendInit = true;
    }
    camera.position.copy(camState.curPos);
    camera.lookAt(camState.curLook);
    camera.fov = camState.fovFrom;
    if (typeof camera.updateProjectionMatrix === 'function') camera.updateProjectionMatrix();
  }

  function releaseCameraToGameplay() {
    camState.active = false;
    camState.blendInit = false;
    if (P && P.pos && CAM && CAM.look) {
      CAM.look.set(P.pos.x, P.pos.y + 1.22, P.pos.z);
      CAM.yaw = (P.face || 0) + Math.PI;
    }
    if (camera) {
      const baseFov = (S && typeof S.fov === 'number') ? S.fov : 50;
      camera.fov = baseFov;
      if (typeof camera.updateProjectionMatrix === 'function') camera.updateProjectionMatrix();
    }
  }

  /* ===== SEQUENCE & DIALOGUE ENGINE ===== */
  function refreshDialogueUI() {
    if (!seq.active) return;
    if (seq.shopMode) {
      renderSoraShopUI();
      return;
    }
    const beat = seq.beats[seq.beatIdx];
    if (!beat) return;
    const spId = normalizeCastId(beat.speaker || 'ayaka');
    const cast = PORTRAIT_CAST[spId] || PORTRAIT_CAST.ayaka;
    const expr = beat.expr || 'neutral';
    const shownCount = Math.min(seq.fullText.length, Math.floor(seq.charReveal));
    const visibleText = seq.fullText.slice(0, shownCount);
    const isDone = shownCount >= seq.fullText.length;

    const talkOpen = (!isDone && seq.fullText.length > 0)
      ? (0.35 + 0.65 * Math.abs(Math.sin(seq.talkPh * 15)))
      : 0;
    portraits.renderFrame(spId, expr, seq.blinkVal, talkOpen);

    let choices = null;
    if (isDone && beat.choices && beat.choices.length) {
      seq.waitingChoice = true;
      seq.activeChoices = beat.choices;
      choices = beat.choices.map((c) => ({ label: c.label, costText: c.costText || '' }));
    } else {
      seq.waitingChoice = false;
      seq.activeChoices = null;
    }

    const chMeta = STORY_CHAPTERS[clamp(state.chapter, 0, STORY_CHAPTERS.length - 1)];
    dom.renderDialogue({
      speakerId: spId,
      speaker: beat.speakerName || cast.name,
      badge: beat.badge != null ? beat.badge : cast.badge,
      auraColor: cast.aura[0],
      auraSecondary: cast.aura[1],
      visibleText,
      isDone,
      choices,
      isShop: false,
      footerStats: `<span style="color:#d3bc8e">✦ ${chMeta.code}</span>`,
      hintHtml: choices
        ? 'Press <kbd>1</kbd> / <kbd>2</kbd> or click a response'
        : (seq.canSkip
          ? '<kbd>Space</kbd> / <kbd>E</kbd> Continue · <kbd>Tab</kbd> Skip'
          : '<kbd>Space</kbd> / <kbd>E</kbd> · Continue')
    });
  }

  function enterBeat(idx) {
    if (idx >= seq.beats.length) {
      finishSequence(false);
      return;
    }
    seq.beatIdx = idx;
    const beat = seq.beats[idx];
    seq.fullText = beat.text || '';
    seq.charReveal = 0;
    seq.autoTimer = 0;
    seq.waitingChoice = false;
    seq.activeChoices = null;

    if (typeof beat.onEnter === 'function') {
      beat.onEnter();
    }
    applyBeatShot(beat);
    refreshDialogueUI();
  }

  function startSequence({ beats, cinemaCamera = true, canSkip = true, focusNpcId = null, tagText, onComplete, onSkip }) {
    seq.active = true;
    seq.shopMode = false;
    seq.cinemaCamera = !!cinemaCamera;
    seq.canSkip = !!canSkip;
    seq.tagText = tagText || STORY_CHAPTERS[clamp(state.chapter, 0, STORY_CHAPTERS.length - 1)].title;
    seq.beats = beats || [];
    seq.beatIdx = 0;
    seq.onComplete = onComplete || null;
    seq.onSkipCallback = onSkip || null;
    seq.openedAtMs = nowMs();

    if (P && P.vel) P.vel.set(0, 0, 0);
    if (P) {
      P.atk = 0;
      P.spin = 0;
      P.wave = 0;
      P.inv = Math.max(P.inv || 0, 1.2);
    }
    setDialogueNpcFocus(focusNpcId);
    dom.setLetterbox(true, seq.canSkip, seq.tagText);
    enterBeat(0);
  }

  function finishSequence(wasSkipped) {
    const cb = seq.onComplete;
    const skipCb = seq.onSkipCallback;
    seq.active = false;
    seq.shopMode = false;
    seq.waitingChoice = false;
    seq.activeChoices = null;
    seq.beats = [];
    seq.onComplete = null;
    seq.onSkipCallback = null;

    const wasCam = seq.cinemaCamera;
    seq.cinemaCamera = false;
    setDialogueNpcFocus(null);
    dom.hideDialogue();
    dom.setLetterbox(false, false);
    if (wasCam) releaseCameraToGameplay();

    if (wasSkipped && typeof skipCb === 'function') {
      skipCb();
    } else if (typeof cb === 'function') {
      cb(wasSkipped);
    }
    syncQuestMarkers();
    updateHUDTracker();
  }

  function advanceDialogue() {
    if (!seq.active) return false;
    if (seq.shopMode) return true;

    const beat = seq.beats[seq.beatIdx];
    if (!beat) {
      finishSequence(false);
      return true;
    }

    // First click/key press instantly finishes typewriter reveal
    if (seq.charReveal < seq.fullText.length) {
      seq.charReveal = seq.fullText.length;
      audio.advance();
      refreshDialogueUI();
      return true;
    }

    // When choices are visible on screen, Space/Enter/Click selects choice 0 as default,
    // while keys 1/2/3 or clicking a specific choice button picks that exact choice!
    if (seq.waitingChoice && seq.activeChoices && seq.activeChoices.length) {
      return chooseOption(0);
    }

    audio.advance();
    enterBeat(seq.beatIdx + 1);
    return true;
  }

  function chooseOption(idx) {
    if (!seq.active) return false;
    if (seq.shopMode) {
      return handleShopChoice(idx);
    }
    const beat = seq.beats[seq.beatIdx];
    if (!beat || !beat.choices || !beat.choices[idx]) return false;

    // Ensure full text was revealed
    seq.charReveal = seq.fullText.length;
    const picked = beat.choices[idx];
    audio.advance();

    if (typeof picked.onPick === 'function') {
      picked.onPick();
    }
    if (picked.reply) {
      // Inject dynamic character reaction beat right after player's choice!
      const nextBeats = Array.isArray(picked.reply) ? picked.reply : [picked.reply];
      seq.beats.splice(seq.beatIdx + 1, 0, ...nextBeats);
    }
    enterBeat(seq.beatIdx + 1);
    return true;
  }

  function skipCutscene() {
    if (!seq.active) return false;
    if (seq.shopMode) {
      closeSoraShop();
      return true;
    }
    audio.advance();
    // Execute any mandatory reward/state callbacks via finishSequence(true) -> onComplete(true)
    finishSequence(true);
    return true;
  }

  /* ===== SORA'S ALCHEMY & BLESSING SHOP SYSTEM ===== */
  const SHOP_ITEMS = [
    {
      id: 'potion',
      title: `Elixir of Renewal`,
      desc: `Fully restores HP and Stamina`,
      crystals: 1,
      wood: 2,
      maxLv: 999
    },
    {
      id: 'atk',
      title: `Blade Tempering (+5 ATK)`,
      desc: `Permanently increases Attack Power`,
      crystals: 1,
      wood: 3,
      maxLv: 6
    },
    {
      id: 'hp',
      title: `Sakura Blessing (+25 HP)`,
      desc: `Increases Max HP and restores health`,
      crystals: 1,
      wood: 3,
      maxLv: 6
    }
  ];

  let shopStatusMsg = `Welcome, Kaito. I can trade wood or Aether Crystals for elixirs and blessings.`;
  let shopStatusExpr = 'smile';

  function canAffordItem(item) {
    const cr = G.crystals || 0;
    const wd = G.wood || 0;
    if (cr >= item.crystals) return 'crystals';
    if (wd >= item.wood) return 'wood';
    return null;
  }

  function buySoraUpgrade(itemId, opts = {}) {
    const item = SHOP_ITEMS.find((it) => it.id === itemId);
    if (!item) return { ok: false, reason: 'invalid_item' };

    const curLv = itemId === 'atk' ? state.shopUpgrades.atk : itemId === 'hp' ? state.shopUpgrades.hp : state.shopUpgrades.potions;
    if (curLv >= item.maxLv && !opts.free) {
      shopStatusExpr = 'surprised';
      shopStatusMsg = `This blessing has already reached its maximum rank.`;
      if (seq.shopMode) renderSoraShopUI();
      return { ok: false, reason: 'max_level' };
    }

    let payMode = opts.free ? 'free' : canAffordItem(item);
    if (!payMode) {
      shopStatusExpr = 'sad';
      shopStatusMsg = `You need ${item.crystals} Aether Crystal or ${item.wood} Wood. Hunt monsters or chop timber around the village.`;
      if (seq.shopMode) renderSoraShopUI();
      return { ok: false, reason: 'insufficient_resources' };
    }

    if (payMode === 'crystals') G.crystals = Math.max(0, (G.crystals || 0) - item.crystals);
    else if (payMode === 'wood') G.wood = Math.max(0, (G.wood || 0) - item.wood);

    audio.alchemy();
    if (itemId === 'potion') {
      state.shopUpgrades.potions++;
      P.hp = P.maxHp;
      P.st = 100;
      emitBurst(P.pos.x, P.pos.y + 1.1, P.pos.z, 42, 0x52f2c2, 7.5, 2.8);
      notifyToast('HP and Stamina fully restored!');
      notifyLog('Sora fully restored your HP (' + P.maxHp + ') and Stamina');
      shopStatusExpr = 'smile';
      shopStatusMsg = `Good as new—and full of strength!`;
    } else if (itemId === 'atk') {
      state.shopUpgrades.atk++;
      P.atkBonus = (P.atkBonus || 0) + 5;
      emitBurst(P.pos.x, P.pos.y + 1.2, P.pos.z, 48, 0x68e8ff, 8.5, 3.0);
      notifyToast('Blade Tempered · +5 ATK (Total +' + P.atkBonus + ')');
      notifyLog('Blade Tempered +5 ATK (Total +' + P.atkBonus + ' ATK)');
      shopStatusExpr = 'determined';
      shopStatusMsg = `The edge gleams sharper already. Your bonus Attack is now +${P.atkBonus}.`;
    } else if (itemId === 'hp') {
      state.shopUpgrades.hp++;
      P.maxHp += 25;
      P.hp = Math.min(P.maxHp, P.hp + 25);
      emitBurst(P.pos.x, P.pos.y + 1.2, P.pos.z, 48, 0xff9ec7, 8.5, 3.0);
      notifyToast('Sakura Blessing · +25 Max HP! (' + P.maxHp + ' HP)');
      notifyLog('Sakura Blessing · Max HP increased to ' + P.maxHp);
      shopStatusExpr = 'smile';
      shopStatusMsg = `Your Max HP has risen to ${P.maxHp}.`;
    }

    if (seq.shopMode) renderSoraShopUI();
    return { ok: true, itemId, atkBonus: P.atkBonus, maxHp: P.maxHp, hp: P.hp };
  }

  function renderSoraShopUI() {
    portraits.renderFrame('sora', shopStatusExpr, seq.blinkVal, 0);
    const cr = G.crystals || 0;
    const wd = G.wood || 0;

    const choices = SHOP_ITEMS.map((it) => {
      const lv = it.id === 'atk' ? state.shopUpgrades.atk : it.id === 'hp' ? state.shopUpgrades.hp : 0;
      const maxed = lv >= it.maxLv;
      const afford = canAffordItem(it);
      const lvTag = it.id === 'potion' ? '' : ` [ Lv. ${lv}/${it.maxLv} ]`;
      const costText = maxed
        ? 'Maxed'
        : `${it.crystals} Crystal or ${it.wood} Wood`;
      return {
        label: `${it.title}${lvTag}`,
        costText,
        disabled: maxed || !afford
      };
    });
    choices.push({
      label: 'Leave Apothecary',
      costText: 'Esc / 4',
      disabled: false
    });

    dom.renderDialogue({
      speakerId: 'sora',
      speaker: PORTRAIT_CAST.sora.name,
      badge: 'Elixirs & Blessings',
      auraColor: PORTRAIT_CAST.sora.aura[0],
      auraSecondary: PORTRAIT_CAST.sora.aura[1],
      visibleText: shopStatusMsg,
      isDone: true,
      choices,
      isShop: true,
      footerStats: `<span style="color:#90ecff">◆ Crystals <b>${cr}</b></span> &nbsp;·&nbsp; <span style="color:#f3cb6c">🪵 Wood <b>${wd}</b></span> &nbsp;·&nbsp; <span style="color:#ece5d8">⚔ +${P.atkBonus || 0} ATK · ♥ ${P.maxHp} HP</span>`,
      hintHtml: 'Choose <kbd>1</kbd><kbd>2</kbd><kbd>3</kbd> · Close <kbd>4</kbd>/<kbd>Esc</kbd>'
    });
  }

  function handleShopChoice(idx) {
    if (idx >= 0 && idx < SHOP_ITEMS.length) {
      buySoraUpgrade(SHOP_ITEMS[idx].id);
      return true;
    }
    closeSoraShop();
    return true;
  }

  function openSoraShop() {
    state.soraUnlocked = true;
    seq.active = true;
    seq.shopMode = true;
    seq.cinemaCamera = true;
    seq.canSkip = true;
    seq.openedAtMs = nowMs();
    shopStatusExpr = 'smile';
    shopStatusMsg = `Would you like to temper your blade, receive a blessing, or drink an elixir today?`;

    stagePlayerNearNPC('sora', 2.35);
    setDialogueNpcFocus('sora');
    dom.setLetterbox(true, false, 'SORA’S APOTHECARY');
    applyBeatShot({ speaker: 'sora', shot: 'ots' });
    renderSoraShopUI();
    syncQuestMarkers();
    return true;
  }

  function closeSoraShop() {
    seq.active = false;
    seq.shopMode = false;
    seq.cinemaCamera = false;
    setDialogueNpcFocus(null);
    dom.hideDialogue();
    dom.setLetterbox(false, false);
    releaseCameraToGameplay();
    syncQuestMarkers();
    updateHUDTracker();
  }

  /* ===== CHAPTER ANNOUNCEMENT HELPER ===== */
  function announceChapter(chIdx) {
    const meta = STORY_CHAPTERS[clamp(chIdx, 0, STORY_CHAPTERS.length - 1)];
    audio.chapterChime();
    dom.showChapterCard(meta.code, `« ${meta.title} »`, meta.sub, 4100);
    notifyLog(`✦ ${meta.code}: ${meta.title}`);
    syncQuestMarkers();
    updateHUDTracker();
  }

  /* ===== 5-CHAPTER CINEMATIC STORY SCRIPTS & TRANSITIONS ===== */

  // A journal replay shares the script but never restages the player,
  // advances a checkpoint or changes the promise in the original save.
  function startPrologue(force = false) {
    if (state.started && !force) return false;
    state.started = true;
    state.chapter = 0;
    state.step = 'prologue';
    state.vow = 'home';

    // Stage Kaito near the Sanctuary entrance looking toward Sacred Sakura & Torii Gate
    if (P && P.pos) {
      P.pos.set(0, groundY(0, 0), 0);
      if (P.vel) P.vel.set(0, 0, 0);
      if (ctx.hero && ctx.hero.root) ctx.hero.root.position.copy(P.pos);
    }
    const ayakaPos = getNPCPos('ayaka');
    facePlayerToward(ayakaPos.x, ayakaPos.z);

    announceChapter(0);
    return playOpening(false);
  }

  function playOpening(replay) {
    if (seq.active || P.dead) return false;
    startSequence({
      cinemaCamera: !replay,
      canSkip: true,
      focusNpcId: replay ? null : 'ayaka',
      tagText: replay ? 'MEMORY  ·  THE SECOND BELL' : 'PROLOGUE  ·  THE SECOND BELL',
      beats: [
        {
          speaker: 'ayaka',
          expr: 'serious',
          text: 'In Sakura Village, every traveler keeps a promise. When you reach the foot of the hill, ring the bell once—and if an answer rings back, you know someone is still waiting.',
          shot: () => ({
            cut: true,
            dur: 6.2,
            fromPos: [0.4, groundY(0, 8) + 4.4, 9.5],
            toPos: [1.6, groundY(0, -3) + 2.8, -3.2],
            fromLook: [-2.4, groundY(0, -10.5) + 3.2, -11.5],
            toLook: [-6.5, groundY(-9.8, -13.2) + 3.0, -13.0],
            fovFrom: 52,
            fovTo: 46
          })
        },
        {
          speaker: 'ayaka',
          expr: 'sad',
          text: 'Seven years ago, on the night the star fell, one last bell echoed down from the sky. I pulled the rope until my palms bled… but the village bell had cracked.',
          shot: () => {
            const dPos = getCelestialDragonPos(new THREE.Vector3());
            return {
              cut: true,
              dur: 6.0,
              fromPos: [-4.5, groundY(-4.5, -6) + 2.5, -6.0],
              toPos: [-2.0, groundY(-2, -9) + 3.6, -9.2],
              fromLook: [dPos.x * 0.5, dPos.y * 0.75, dPos.z * 0.5],
              toLook: [dPos.x, dPos.y, dPos.z],
              fovFrom: 50,
              fovTo: 44
            };
          }
        },
        {
          speaker: 'kaito',
          expr: 'surprised',
          onEnter: () => {
            if (!replay) emitBurst(P.pos.x, P.pos.y + 1.15, P.pos.z, 32, 0x68eeff, 5.5, 2.4);
          },
          text: 'Something is pulsing inside my palm… One beat. Then silence. Why do I feel like crying?',
          shot: () => ({
            cut: true,
            dur: 5.4,
            fromPos: [P.pos.x + 2.8, P.pos.y + 1.65, P.pos.z + 3.2],
            toPos: [P.pos.x + 1.75, P.pos.y + 1.42, P.pos.z + 2.05],
            fromLook: [P.pos.x - 0.35, P.pos.y + 1.32, P.pos.z - 0.25],
            toLook: [P.pos.x - 0.2, P.pos.y + 1.38, P.pos.z - 0.1],
            fovFrom: 45,
            fovTo: 41
          })
        },
        {
          speaker: 'ayaka',
          expr: 'smile',
          text: 'Kaito? You’re awake! Do you still remember me? That night, right before you collapsed, you made me promise something…',
          shot: () => buildTwoShot('ayaka', 'wide'),
          choices: [
            {
              label: '“Never leave anyone in the village behind.”',
              reply: {
                speaker: 'ayaka',
                expr: 'smile',
                text: 'You still remember the way home. Pass through the vermilion torii gate and meet me beneath the shrine’s cherry tree.',
                shot: 'closeup'
              }
            },
            {
              label: '“If you hear a call, answer it.”',
              onPick: () => { if (!replay) state.vow = 'answer'; },
              reply: {
                speaker: 'ayaka',
                expr: 'determined',
                text: 'That’s the exact voice you had that night. Come through the vermilion torii gate to Sakura Shrine—someone is still waiting for our answer.',
                shot: 'closeup'
              }
            }
          ]
        }
      ],
      onComplete: replay ? null : enterChapter1
    });
    return true;
  }

  // 1. CHAPTER I — THE SHRINE MAIDEN'S PLEA
  function enterChapter1() {
    state.chapter = 1;
    state.step = 'meet_ayaka';
    announceChapter(1);
  }

  function playChapter1AyakaScene() {
    stagePlayerNearNPC('ayaka', 2.4);
    startSequence({
      cinemaCamera: true,
      canSkip: true,
      focusNpcId: 'ayaka',
      tagText: 'CHAPTER I  ·  EMBERS BENEATH THE ASH',
      beats: [
        {
          speaker: 'ayaka',
          expr: 'sad',
          text: 'Look at the shrine roots, Kaito. Every time Aether cries out above, dark mist spills down into the valley. The Slimes out in the meadows have started attacking travelers.',
          shot: 'ots'
        },
        {
          speaker: 'ayaka',
          expr: 'serious',
          text: 'I’ll hold the barrier here. Help me clear the road, then carry timber to Master Renji’s forge. He says there is still a way to make the bell sing again.',
          shot: 'closeup'
        },
        {
          speaker: 'kaito',
          expr: 'determined',
          text: 'Three Slimes and two logs of timber. I’ll get the forge burning again before nightfall.',
          shot: 'wide',
          choices: [
            {
              label: 'Show me how to gather timber.',
              reply: {
                speaker: 'ayaka',
                expr: 'smile',
                text: 'Stand close to a tree trunk and press J or Left Click to chop it. Once you have two logs, follow the golden star to Master Renji.',
                shot: 'closeup'
              }
            },
            {
              label: 'What happened to the small bell I used to carry?',
              reply: {
                speaker: 'ayaka',
                expr: 'smile',
                text: 'It fell onto the floating isle of Celestia. I noted the path in your Story journal. Handle things in the village first, then go whenever you’re ready.',
                shot: 'closeup'
              }
            }
          ]
        }
      ],
      onComplete: startChapter1Objectives,
      onSkip: startChapter1Objectives
    });
  }

  function startChapter1Objectives() {
    if (state.step !== 'meet_ayaka') return;
    completeMission('meet_ayaka');
    state.chapter = 1;
    state.step = 'purify_gather';
    // Spawn a few Slimes outside the village perimeter so action feels immediate and lively
    if (typeof ctx.spawnMon === 'function') {
      for (let i = 0; i < 4; i++) ctx.spawnMon(true, 0);
    }
    notifyToast('New Quest · Defeat 3 Slimes & Gather 2 Wood');
    checkChapter1Completion();
    syncQuestMarkers();
    updateHUDTracker();
  }

  function checkChapter1Completion() {
    if (state.chapter !== 1 || state.step !== 'purify_gather') return false;
    if (state.slimeKills >= 3 && state.woodGathered >= 2) {
      completeMission('purify_gather');
      enterChapter2();
      return true;
    }
    return false;
  }

  // 2. CHAPTER II — FORGE FLAME & BLADE OF MEMORIES
  function enterChapter2() {
    state.chapter = 2;
    state.step = 'meet_renji';
    emitBurst(P.pos.x, P.pos.y + 1.2, P.pos.z, 45, 0xffd77a, 8, 3);
    announceChapter(2);
  }

  function grantRenjiReforgeReward() {
    if (state.bladeReforged) return;
    state.bladeReforged = true;
    if (G && typeof G.wood === 'number') G.wood = Math.max(0, G.wood - 2);
    P.atkBonus = (P.atkBonus || 0) + 8;
    P.maxHp += 20;
    P.hp = P.maxHp;
    P.joyT = 2.4;
    completeMission('meet_renji');
    const rPos = getNPCPos('renji', _vB);
    emitBurst(rPos.x, rPos.y + 1.15, rPos.z, 75, 0xff9436, 11, 3.4);
    emitBurst(P.pos.x, P.pos.y + 1.2, P.pos.z, 55, 0x68eeff, 9, 3.0);
    shakeCam(0.55);
    audio.anvil();
    dom.flashScreen('#fff2cc', 0.82, 130);
  }

  function playChapter2RenjiScene() {
    stagePlayerNearNPC('renji', 2.45);
    startSequence({
      cinemaCamera: true,
      canSkip: true,
      focusNpcId: 'renji',
      tagText: 'CHAPTER II  ·  WORDS ETCHED IN STEEL',
      beats: [
        {
          speaker: 'renji',
          expr: 'smile',
          text: 'Dry timber—just what I needed! Give the bellows a pump, lad. There she goes—the fire’s roaring!',
          shot: 'ots'
        },
        {
          speaker: 'renji',
          expr: 'surprised',
          text: 'Hold on… let me see the hilt of that sword. Those twin notches… When you were a boy, you insisted on carving your own mark into the steel.',
          shot: 'closeup'
        },
        {
          speaker: 'renji',
          expr: 'serious',
          text: 'Skywing. I forged this blade from the very same bronze as the village bell. On the night the star fell, you raised it against a piece of the sky itself.',
          shot: 'ots'
        },
        {
          speaker: 'kaito',
          expr: 'surprised',
          text: 'I remember that hammer rhythm… Two strikes in a row, then a pause. Someone used to tap back from the other side of the forge…',
          shot: 'wide'
        },
        {
          speaker: 'renji',
          expr: 'determined',
          onEnter: () => {
            grantRenjiReforgeReward();
          },
          text: 'Listen close! One… two! The flame has awakened Skywing! And beneath the rust, two crooked words you carved yourself still shine: “Come Home.”',
          shot: 'closeup'
        },
        {
          speaker: 'renji',
          expr: 'serious',
          text: 'Sora over at the teahouse has been keeping a letter for whoever carries this blade. She brings it with her every single morning.',
          shot: 'ots'
        }
      ],
      onComplete: () => {
        grantRenjiReforgeReward();
        state.step = 'meet_sora';
        syncQuestMarkers();
        updateHUDTracker();
      },
      onSkip: () => {
        grantRenjiReforgeReward();
        state.step = 'meet_sora';
        syncQuestMarkers();
        updateHUDTracker();
      }
    });
  }

  function unlockSoraAndEnterChapter3(openShopAfter = false) {
    if (!state.soraUnlocked) {
      state.soraUnlocked = true;
      // Welcome pouch of 2 Aether Crystals so Kaito can craft right away!
      G.crystals = (G.crystals || 0) + 2;
      completeMission('meet_sora');
    }
    state.chapter = 3;
    state.step = 'meet_haku';
    announceChapter(3);
    if (openShopAfter) {
      openSoraShop();
    }
  }

  function playChapter2SoraScene() {
    stagePlayerNearNPC('sora', 2.35);
    let wantShop = false;
    startSequence({
      cinemaCamera: true,
      canSkip: true,
      focusNpcId: 'sora',
      tagText: 'CHAPTER II  ·  THE UNSENT LETTER',
      beats: [
        {
          speaker: 'sora',
          expr: 'surprised',
          text: 'At last I can place this in your own hands. It’s from Haku, the swordsman guarding the Shadow Woods outpost. He’s left it waiting for seven blossom seasons.',
          shot: 'ots'
        },
        {
          speaker: 'sora',
          expr: 'smile',
          onEnter: () => {
            emitBurst(P.pos.x, P.pos.y + 1.2, P.pos.z, 30, 0x52f2c2, 6, 2.4);
          },
          text: '“The day you read this, come to the outpost. I’m still keeping your share of supper warm.” The last line is smudged with rain.',
          shot: 'closeup'
        },
        {
          speaker: 'sora',
          expr: 'serious',
          text: 'Take these two Aether Crystals with you. Word just came from the outpost that corrupted beasts are pouring down the trail—and Haku is still up there alone.',
          shot: 'ots',
          choices: [
            {
              label: 'I’m heading to the outpost right now.',
              onPick: () => { wantShop = false; },
              reply: {
                speaker: 'sora',
                expr: 'determined',
                text: 'Just follow the golden star. Oh—and Kaito? Tell him to wrap his next letter in oiled paper!',
                shot: 'closeup'
              }
            },
            {
              label: 'Let me prepare some potions first.',
              onPick: () => { wantShop = true; },
              reply: {
                speaker: 'sora',
                expr: 'smile',
                text: 'Of course. Bring me Aether Crystals or Wood, and I’ll get you ready for the woods.',
                shot: 'closeup'
              }
            }
          ]
        }
      ],
      onComplete: () => unlockSoraAndEnterChapter3(wantShop),
      onSkip: () => unlockSoraAndEnterChapter3(false)
    });
  }

  // 3. CHAPTER III — SWORN BROTHER OF THE SHADOW WOODS (Plot Twist & Haku Companion!)
  function activateHakuCompanion() {
    if (!state.companionUnlocked) {
      state.companionUnlocked = true;
      const sys = resolveNpcSys();
      if (sys && typeof sys.setCompanionActive === 'function') {
        sys.setCompanionActive(true);
      }
      const hPos = getNPCPos('haku', _vB);
      emitBurst(hPos.x, hPos.y + 1.2, hPos.z, 55, 0x9e8cff, 9, 3.0);
      completeMission('meet_haku');
    }
    state.chapter = 3;
    state.step = 'hunt_corrupted';
    if (typeof ctx.spawnMon === 'function') {
      ctx.spawnMon(true, 1);
      ctx.spawnMon(true, 1);
      ctx.spawnMon(true, 2);
    }
    checkChapter3Completion();
    syncQuestMarkers();
    updateHUDTracker();
  }

  function playChapter3HakuScene() {
    stagePlayerNearNPC('haku', 2.6);
    startSequence({
      cinemaCamera: true,
      canSkip: true,
      focusNpcId: 'haku',
      tagText: 'CHAPTER III  ·  A WARM SUPPER WAITING',
      beats: [
        {
          speaker: 'haku',
          expr: 'serious',
          onEnter: () => {
            const hPos = getNPCPos('haku', _vB);
            emitBurst((P.pos.x + hPos.x) * 0.5, P.pos.y + 1.3, (P.pos.z + hPos.z) * 0.5, 42, 0xb8a8ff, 9.5, 2.5);
            shakeCam(0.32);
            dom.flashScreen('#e6ebff', 0.65, 90);
          },
          text: 'Halt! Past that tree line belongs to the corrupted beasts.',
          shot: 'wide'
        },
        {
          speaker: 'haku',
          expr: 'surprised',
          text: '…Kaito? You’re seven years late. Supper went cold a long time ago.',
          shot: 'closeup'
        },
        {
          speaker: 'kaito',
          expr: 'surprised',
          text: 'Haku… My hand found the grip on its own. We used to fight back to back like this, didn’t we?',
          shot: 'ots'
        },
        {
          speaker: 'haku',
          expr: 'sad',
          text: 'Yeah. On the night of the falling star, we carved a path so the villagers could escape. Then a Darkstar Shard pierced straight into Aether’s chest.',
          shot: 'closeup'
        },
        {
          speaker: 'haku',
          expr: 'determined',
          text: 'The dragon climbed high into the clouds so the corruption wouldn’t rain down on the village. Every night, it cries out once and waits—just like a traveler at the foot of the hill.',
          shot: 'ots'
        },
        {
          speaker: 'kaito',
          expr: 'determined',
          text: 'So the call I’ve been hearing was Aether. Haku, help me bring our friend home.',
          shot: 'wide',
          choices: [
            {
              label: 'Watch my back, just like old times.',
              reply: {
                speaker: 'haku',
                expr: 'smile',
                text: 'Count on it. Let’s clear the three beasts blocking the road, then report to Elder Genkei.',
                shot: 'closeup'
              }
            },
            {
              label: 'This time, I’ll watch your back.',
              reply: {
                speaker: 'haku',
                expr: 'determined',
                text: 'Deal. Let’s clear three of these monsters first—Elder Genkei is waiting for us.',
                shot: 'closeup'
              }
            }
          ]
        }
      ],
      onComplete: activateHakuCompanion,
      onSkip: activateHakuCompanion
    });
  }

  function checkChapter3Completion() {
    if (state.chapter !== 3 || state.step !== 'hunt_corrupted') return false;
    if (state.forestKills >= 3) {
      completeMission('hunt_corrupted');
      enterChapter4();
      return true;
    }
    return false;
  }

  // 4. CHAPTER IV — SECRET OF THE DRAGON'S HEART (Golden Sunset & Emotional Revelation!)
  function enterChapter4() {
    state.chapter = 4;
    state.step = 'meet_elder';
    emitBurst(P.pos.x, P.pos.y + 1.2, P.pos.z, 48, 0x9ef2ff, 8.5, 2.8);
    announceChapter(4);
  }

  function grantElderBlessingAndStartFinale() {
    if (!state.elderBlessed) {
      state.elderBlessed = true;
      P.maxHp += 20;
      P.hp = P.maxHp;
      P.st = 100;
      completeMission('meet_elder');
    }
    enterChapter5BossClimax();
  }

  function playChapter4ElderScene() {
    // Set breathtaking Makoto Shinkai golden-amber twilight!
    setTimeOfDay(18.3);
    stagePlayerNearNPC('elder', 2.55);

    startSequence({
      cinemaCamera: true,
      canSkip: true,
      focusNpcId: 'elder',
      tagText: 'CHAPTER IV  ·  TWO HEARTBEATS',
      beats: [
        {
          speaker: 'elder',
          expr: 'sad',
          text: 'Kaito, place your hand upon this table. Do you recognize the scorch mark shaped like a dragon’s wing?',
          shot: 'wide'
        },
        {
          speaker: 'elder',
          expr: 'serious',
          text: 'That night, they laid you right here. I searched your wrist for a pulse for a full watch. There was not a single beat left.',
          shot: 'closeup'
        },
        {
          speaker: 'elder',
          expr: 'sad',
          onEnter: () => {
            emitBurst(P.pos.x, P.pos.y + 1.15, P.pos.z, 45, 0xffd77a, 6.5, 2.6);
            dom.flashScreen('#ffe8b8', 0.55, 110);
          },
          text: 'Then Aether descended from the storm. It divided its own heart in two and pressed half into your palm. The wood burst into flame—and you drew breath again.',
          shot: 'ots'
        },
        {
          speaker: 'kaito',
          expr: 'sad',
          text: 'All these seven years… every time my palm ached, was that Aether crying out in pain?',
          shot: () => ({
            cut: true,
            dur: 5.5,
            fromPos: [P.pos.x + 1.85, P.pos.y + 1.48, P.pos.z + 1.95],
            toPos: [P.pos.x + 1.45, P.pos.y + 1.42, P.pos.z + 1.55],
            fromLook: [P.pos.x - 0.18, P.pos.y + 1.36, P.pos.z - 0.12],
            toLook: [P.pos.x - 0.12, P.pos.y + 1.40, P.pos.z - 0.08],
            fovFrom: 43,
            fovTo: 40
          })
        },
        {
          speaker: 'elder',
          expr: 'determined',
          text: 'Yes. Skywing can hear that shared heartbeat. Use it to shatter the Darkstar Shard when Aether swoops low—and I will keep your two heartbeats from drifting apart.',
          shot: 'closeup',
          choices: [
            {
              label: 'I know how to answer now.',
              reply: {
                speaker: 'elder',
                expr: 'smile',
                text: 'Go to the plaza, Kaito. The whole village has thrown open its gates to welcome you both home.',
                shot: 'wide'
              }
            },
            {
              label: 'Haku, walk to the plaza with me.',
              reply: {
                speaker: 'haku',
                expr: 'determined',
                text: 'Right behind you. This time, all three of us come home together.',
                shot: 'ots'
              }
            }
          ]
        }
      ],
      onComplete: grantElderBlessingAndStartFinale,
      onSkip: grantElderBlessingAndStartFinale
    });
  }

  // 5. CHAPTER V (CINEMATIC CLIMAX) — WINGS ACROSS THE SAKURA SKY
  function enterChapter5BossClimax() {
    state.chapter = 5;
    state.step = 'boss_fight';
    if (!state.companionUnlocked) {
      state.companionUnlocked = true;
      const sys = resolveNpcSys();
      if (sys && typeof sys.setCompanionActive === 'function') sys.setCompanionActive(true);
    }

    // Move Kaito to the open Sanctuary Plaza clearing (0, 3) so the colossal dragon descent never clips village roofs
    const px = 0, pz = 3.2;
    if (P && P.pos) {
      P.pos.set(px, groundY(px, pz), pz);
      if (P.vel) P.vel.set(0, 0, 0);
      P.face = Math.PI;
      P.faceT = Math.PI;
      P.inv = 4.0;
      if (ctx.hero && ctx.hero.root) {
        ctx.hero.root.position.copy(P.pos);
        ctx.hero.root.rotation.y = P.face;
      }
      if (typeof ctx.updateTerrain === 'function') ctx.updateTerrain(px, pz, true);
    }

    const spawnedDragon = spawnCelestialDragon();
    announceChapter(5);

    startSequence({
      cinemaCamera: true,
      canSkip: true,
      focusNpcId: null,
      tagText: 'CHAPTER V  ·  ANSWERING THE SKY',
      beats: [
        {
          speaker: 'kaito',
          expr: 'determined',
          onEnter: () => {
            shakeCam(0.65);
            dom.flashScreen('#bef8ff', 0.72, 120);
            emitBurst(P.pos.x, P.pos.y + 1.5, P.pos.z, 65, 0x62f2ff, 11, 3.6);
          },
          text: 'Aether! I hear you now! This time, it’s my turn to answer!',
          shot: () => {
            const dPos = spawnedDragon && spawnedDragon.pos
              ? spawnedDragon.pos.clone()
              : getCelestialDragonPos(new THREE.Vector3());
            return {
              cut: true,
              dur: 5.2,
              fromPos: [P.pos.x + 5.2, P.pos.y + 1.6, P.pos.z + 6.5],
              toPos: [P.pos.x + 3.6, P.pos.y + 1.35, P.pos.z + 4.6],
              fromLook: [P.pos.x, P.pos.y + 2.5, P.pos.z - 6.0],
              toLook: [dPos.x, dPos.y, dPos.z],
              fovFrom: 54,
              fovTo: 47
            };
          }
        },
        {
          speaker: 'ayaka',
          expr: 'surprised',
          text: 'It’s diving down! The Darkstar Shard in its chest flares bright every time it draws breath!',
          shot: () => {
            const dPos = getCelestialDragonPos(new THREE.Vector3());
            return {
              cut: true,
              dur: 5.0,
              fromPos: [P.pos.x - 4.8, P.pos.y + 1.9, P.pos.z + 5.4],
              toPos: [P.pos.x - 3.2, P.pos.y + 2.2, P.pos.z + 3.8],
              fromLook: [dPos.x, dPos.y - 1.0, dPos.z],
              toLook: [dPos.x, dPos.y + 0.5, dPos.z],
              fovFrom: 52,
              fovTo: 46
            };
          }
        },
        {
          speaker: 'haku',
          expr: 'determined',
          text: 'Dodge the flame breath and strike when it swoops low! Aim straight for the curse—I’ve got you covered!',
          shot: () => ({
            cut: true,
            dur: 4.5,
            fromPos: [P.pos.x + 2.6, P.pos.y + 1.45, P.pos.z + 2.8],
            toPos: [P.pos.x + 2.1, P.pos.y + 1.38, P.pos.z + 2.2],
            fromLook: [P.pos.x - 0.25, P.pos.y + 1.35, P.pos.z - 1.5],
            toLook: [P.pos.x - 0.15, P.pos.y + 1.45, P.pos.z - 2.5],
            fovFrom: 46,
            fovTo: 44
          })
        }
      ],
      onComplete: () => {
        if (P) P.inv = 2.2;
        notifyToast('Final Battle · Rescue Aether the Dragon!');
        syncQuestMarkers();
        updateHUDTracker();
      },
      onSkip: () => {
        if (P) P.inv = 2.2;
        syncQuestMarkers();
        updateHUDTracker();
      }
    });
  }

  // 6. EPILOGUE — GRAND ANIME ENDING CUTSCENE & LEGENDARY TITLE REWARD!
  function grantFinaleTitleReward() {
    if (state.titleUnlocked) return;
    state.titleUnlocked = true;
    state.dragonPurified = true;
    P.maxHp += 50;
    P.hp = P.maxHp;
    P.st = 100;
    P.atkBonus = (P.atkBonus || 0) + 15;
    P.joyT = 4.5;
    completeMission('boss_fight');

    syncHeroTitle();

    audio.victory();
    emitBurst(P.pos.x, P.pos.y + 1.5, P.pos.z, 95, 0xffd77a, 13, 4.0);
    emitBurst(P.pos.x, P.pos.y + 1.8, P.pos.z, 85, 0xff9ec7, 11, 3.5);
  }

  function syncHeroTitle() {
    if (typeof document === 'undefined') return;
    const nameDiv = document.querySelector('#hud .panel .name');
    if (!nameDiv) return;
    const current = nameDiv.querySelector('.aw-hero-title');
    if (!state.titleUnlocked) {
      current?.remove();
    } else if (!current) {
      const span = document.createElement('span');
      span.className = 'aw-hero-title';
      span.style.cssText = 'font-size:11px;color:#ffb8d8;letter-spacing:.08em;font-weight:700';
      span.textContent = '· Dragon Knight';
      nameDiv.appendChild(span);
    }
  }

  function playGrandEndingCutscene() {
    state.chapter = 6;
    state.step = 'finale_playing';
    state.dragonPurified = true;

    // Clear radiant cherry-blossom twilight across the lantern-lit Sakura Village!
    setTimeOfDay(17.75);

    // Stage Kaito back at the heart of Sakura Village plaza overlooking the Torii & Sacred Sakura
    const px = 0, pz = -3.5;
    if (P && P.pos) {
      P.pos.set(px, groundY(px, pz), pz);
      if (P.vel) P.vel.set(0, 0, 0);
      P.face = Math.PI;
      P.faceT = Math.PI;
      if (ctx.hero && ctx.hero.root) {
        ctx.hero.root.position.copy(P.pos);
        ctx.hero.root.rotation.y = P.face;
      }
      if (typeof ctx.updateTerrain === 'function') ctx.updateTerrain(px, pz, true);
    }

    dom.flashScreen('#fff5f9', 0.9, 180);
    announceChapter(6);

    startSequence({
      cinemaCamera: true,
      canSkip: true,
      focusNpcId: 'ayaka',
      tagText: 'EPILOGUE  ·  THE ONE WHO RETURNED',
      beats: [
        {
          speaker: 'ayaka',
          expr: 'smile',
          onEnter: () => {
            emitBurst(0, groundY(0, -10.5) + 4.5, -10.5, 80, 0xffb2d6, 10, 3.2);
            emitBurst(-9.8, groundY(-9.8, -13.2) + 5.0, -13.2, 80, 0x72f4ff, 10, 3.2);
          },
          text: 'The Darkstar Shard shattered! Kaito, look… Aether is bowing before the village gate!',
          shot: () => ({
            cut: true,
            dur: 6.5,
            fromPos: [12.5, groundY(12, 6) + 7.5, 8.5],
            toPos: [-10.5, groundY(-10, 4) + 6.2, 6.5],
            fromLook: [0, groundY(0, -10.5) + 3.4, -10.5],
            toLook: [-6.5, groundY(-9.8, -13.2) + 3.6, -12.5],
            fovFrom: 52,
            fovTo: 46
          })
        },
        {
          speaker: 'elder',
          expr: 'smile',
          text: 'Do you hear it? A single chime ringing down from the clouds. Now it is our turn.',
          shot: () => buildTwoShot('elder', 'wide')
        },
        {
          speaker: 'renji',
          expr: 'smile',
          text: 'Kaito! Strike the bell’s rim with the spine of your blade! Right where the crack was—I welded it whole again!',
          shot: () => buildTwoShot('renji', 'ots')
        },
        {
          speaker: 'sora',
          expr: 'smile',
          text: 'It’s ringing! The whole village can hear it! Oh, if only I could bottle this sound inside a vial…',
          shot: () => buildTwoShot('sora', 'closeup')
        },
        {
          speaker: 'haku',
          expr: 'smile',
          text: 'Hey—this time I cooked enough supper for three. Though one serving had to go in the biggest cauldron in the village.',
          shot: () => buildTwoShot('haku', 'ots')
        },
        {
          speaker: 'kaito',
          expr: 'smile',
          onEnter: () => {
            grantFinaleTitleReward();
          },
          text: state.vow === 'answer' ? 'Can you hear me, Aether? No matter how far you soar from here, just call out once—and I will always answer.' : 'I once promised never to leave anyone behind. Today, at long last, the whole village is home.',
          shot: () => ({
            cut: true,
            dur: 6.8,
            fromPos: [2.6, P.pos.y + 1.55, P.pos.z + 3.4],
            toPos: [5.4, P.pos.y + 4.8, P.pos.z + 9.2],
            fromLook: [P.pos.x, P.pos.y + 1.4, P.pos.z - 2.0],
            toLook: [-3.5, groundY(0, -10.5) + 3.2, -11.0],
            fovFrom: 45,
            fovTo: 52
          })
        }
      ],
      onComplete: () => {
        grantFinaleTitleReward();
        state.step = 'completed';
        syncQuestMarkers();
        updateHUDTracker();
      },
      onSkip: () => {
        grantFinaleTitleReward();
        state.step = 'completed';
        syncQuestMarkers();
        updateHUDTracker();
      }
    });
  }

  /* ===== INTERACTION DISPATCHER (KeyE / Click Prompt) ===== */
  function findClosestNPC(maxDist = 3.8) {
    const sys = resolveNpcSys();
    if (sys && typeof sys.getNearestInteractable === 'function') {
      const hit = sys.getNearestInteractable(P.pos, maxDist);
      if (hit) {
        const raw = typeof hit === 'string' ? hit : (hit.id || (hit.npc && hit.npc.id));
        if (raw) return normalizeCastId(raw);
      }
    }
    // Resilient fallback distance scan over NPC list & known spots
    let bestId = null;
    let bestD = maxDist;
    const ids = ['ayaka', 'renji', 'sora', 'haku', 'elder', 'takeshi', 'mei', 'hana', 'ken', 'haru', 'daiki'];
    for (const id of ids) {
      // Only fallback to static spot if npcSys doesn't exist or NPC exists near that spot
      if (sys && Array.isArray(sys.npcs) && sys.npcs.length > 0 && !lookupRawNPC(id)) continue;
      const p = getNPCPos(id, _vA);
      const d = Math.hypot(P.pos.x - p.x, P.pos.z - p.z);
      if (d < bestD) {
        bestD = d;
        bestId = id;
      }
    }
    return bestId;
  }

  // The bell is a parallel errand. Changing the tracked destination never
  // rolls back the main quest or loses the item carried back from Celestia.
  function trackBell(follow) {
    if (!celestia || !state.started || seq.active || state.step === 'meet_ayaka' || state.bell === 'done') return false;
    if (follow && state.bell === 'idle') state.bell = 'search';
    state.followBell = !!follow;
    updateHUDTracker();
    return true;
  }

  function takeBell() {
    if (seq.active || P.dead || !P.grounded || !onIsland() || state.bell !== 'search' ||
        P.pos.distanceTo(bellPoint) > 3.4) return false;
    state.bell = 'return';
    state.followBell = true;
    bellModel?.dispose();
    bellModel = null;
    emitBurst(bellPoint.x, bellPoint.y + 1, bellPoint.z, 45, 0xffda87);
    syncQuestMarkers();
    startSequence({
      cinemaCamera: false, tagText: 'SIDE QUEST  ·  THE BELL ABOVE THE CLOUDS',
      beats: [
        { speaker: 'kaito', expr: 'surprised', text: 'The silk ribbon has faded… and that’s my clumsy knot. I tied it left-handed because my right hand was holding onto Aether’s claw.' },
        { speaker: 'kaito', expr: 'smile', text: 'It still rings clear. I’ll head back through the portal and bring it to Ayaka at Sakura Shrine.' }
      ]
    });
    return true;
  }

  function returnBell() {
    stagePlayerNearNPC('ayaka', 2.4);
    startSequence({
      focusNpcId: 'ayaka', tagText: 'SIDE QUEST  ·  A GIFT FOR THE VILLAGE',
      beats: [
        { speaker: 'ayaka', expr: 'surprised', shot: 'closeup', text: 'You really found it! When you were little, you’d stand on tiptoe and still never quite reach the shrine bell’s rope.' },
        { speaker: 'kaito', expr: 'smile', shot: 'ots', text: 'Then let’s hang this one on the lowest branch. Next time, even the smallest child in the village will be able to answer.' },
        { speaker: 'ayaka', expr: 'smile', shot: 'wide', text: 'Let me tie it on. And if the wind ever carries it off again, we’re both climbing up to Celestia together.' }
      ],
      onComplete: () => {
        if (state.bell !== 'return') return;
        state.bell = 'done';
        state.followBell = false;
        G.crystals = (G.crystals || 0) + 3;
        completeMission('bell');
        emitBurst(P.pos.x, P.pos.y + 1, P.pos.z, 56, 0xffc3cb);
      }
    });
  }

  function interactWithNPC(rawId) {
    if (seq.active || P.dead) return false;
    const id = normalizeCastId(rawId);

    // Story Chapter Trigger Priority
    if (state.chapter === 1 && state.step === 'meet_ayaka' && id === 'ayaka') {
      playChapter1AyakaScene();
      return true;
    }
    if (id === 'ayaka' && state.bell === 'return') {
      returnBell();
      return true;
    }
    if (state.chapter === 2 && state.step === 'meet_renji' && id === 'renji') {
      playChapter2RenjiScene();
      return true;
    }
    if (state.chapter === 2 && state.step === 'meet_sora' && id === 'sora') {
      playChapter2SoraScene();
      return true;
    }
    if (state.chapter === 3 && state.step === 'meet_haku' && id === 'haku') {
      playChapter3HakuScene();
      return true;
    }
    if (state.chapter === 4 && state.step === 'meet_elder' && id === 'elder') {
      playChapter4ElderScene();
      return true;
    }

    // Sora opens her Alchemy & Blessing Shop anytime once unlocked (or if visited directly!)
    if (id === 'sora') {
      if (state.soraUnlocked || state.chapter >= 3) {
        return openSoraShop();
      }
      // Friendly preview greeting if visited in Chapter 1 before Renji
      stagePlayerNearNPC('sora', 2.35);
      startSequence({
        cinemaCamera: true,
        canSkip: true,
        focusNpcId: 'sora',
        tagText: 'TEAHOUSE  ·  SORA’S APOTHECARY',
        beats: [
          {
            speaker: 'sora',
            expr: 'smile',
            text: 'Kaito, I’m brewing potions right now. Go see Ayaka at the shrine and visit Master Renji’s forge—once your blade awakens, I have something waiting for you.',
            shot: 'ots'
          }
        ]
      });
      return true;
    }

    // Mei treats Kaito to warm Sakura Tea (+15 HP gentle top-up) when chatting!
    if (id === 'mei' && P.hp < P.maxHp) {
      P.hp = Math.min(P.maxHp, P.hp + 15);
      emitBurst(P.pos.x, P.pos.y + 1.1, P.pos.z, 18, 0xff9ec7, 5, 2.0);
    }

    // Rich chapter-evolving side dialogues for all villagers & main cast
    stagePlayerNearNPC(id, 2.35);
    const lines = getSideDialogue(id, state.chapter, state).map((b, idx) => ({
      speaker: b.speaker,
      expr: b.expr || 'smile',
      text: b.text,
      shot: idx % 2 === 0 ? 'ots' : 'closeup'
    }));

    const cast = PORTRAIT_CAST[id] || PORTRAIT_CAST.ayaka;
    startSequence({
      cinemaCamera: true,
      canSkip: true,
      focusNpcId: id,
      tagText: `${cast.name} · ${cast.badge}`,
      beats: lines
    });
    return true;
  }

  function interactNearest() {
    if (seq.active) {
      return advanceDialogue();
    }
    const nearId = findClosestNPC(3.85);
    if (!nearId) return false;
    audio.advance();
    return interactWithNPC(nearId);
  }

  /* ===== WORLD & COMBAT EVENT HOOKS ===== */
  function onMonsterKill(kind, name) {
    const nm = String(name || '').toLowerCase();
    const isSlime = kind === 0 || nm.includes('slime');
    if (state.chapter === 1) {
      if (isSlime && state.slimeKills < 3) {
        state.slimeKills++;
        if (state.step === 'purify_gather') {
          notifyLog(`Slimes defeated ${Math.min(3, state.slimeKills)}/3`);
          checkChapter1Completion();
        }
      }
    } else if (state.chapter === 3 && state.step === 'hunt_corrupted') {
      state.forestKills++;
      notifyLog(`Monsters defeated with Haku ${Math.min(3, state.forestKills)}/3`);
      checkChapter3Completion();
    }
    updateHUDTracker();
  }

  function onWoodChopped(amount = 1, total) {
    const gain = Math.floor(Number(amount));
    if (!Number.isFinite(gain) || gain <= 0) return;
    if (state.chapter === 1) {
      state.woodGathered = Math.min(2, state.woodGathered + gain);
      if (state.step === 'purify_gather') {
        notifyLog(`Wood gathered ${Math.min(2, state.woodGathered)}/2`);
        checkChapter1Completion();
      }
    }
    updateHUDTracker();
  }

  function onDragonPurified(variant) {
    const v = (variant && typeof variant === 'object')
      ? (variant.variant || variant.id || 'celestial')
      : (variant === 0 || variant == null ? 'celestial' : String(variant));

    if (state.chapter === 5 && !state.dragonPurified && (v === 'celestial' || v === '0')) {
      playGrandEndingCutscene();
      return true;
    }
    return false;
  }

  /* ===== OBJECTIVE MARKER & LIVE HUD STORY TRACKER ===== */
  let treeTarget = null, treeRefresh = 0;
  function nearestTimber() {
    if (!treeTarget?.felled && !treeTarget?.chopped && treeRefresh > 0) return treeTarget;
    treeRefresh = 0.6;
    treeTarget = null;
    let nearest = Infinity;
    for (const chunk of ctx.chunks?.values() || []) {
      for (const tree of chunk.userData.treeList || []) {
        if (tree.felled || tree.chopped) continue;
        const d = (tree.wx - P.pos.x) ** 2 + (tree.wz - P.pos.z) ** 2;
        if (d < nearest) { nearest = d; treeTarget = tree; }
      }
    }
    return treeTarget;
  }

  function getObjectiveMarker() {
    if (celestia && (state.followBell || (onIsland() && ['search','return'].includes(state.bell)))) {
      const island = onIsland();
      const carrying = state.bell === 'return';
      const point = island ? (carrying ? celestia.returnPos : bellPoint)
        : carrying ? getNPCPos('ayaka', _vObj) : celestia.overworldPos;
      const label = island
        ? (carrying ? 'E · Open Gate to Village' : 'E · Pick Up Golden Bell')
        : (carrying ? 'E · Deliver Bell to Ayaka' : 'Celestia · Use Portal or Sky Parkour');
      return { x: point.x, y: point.y, z: point.z, label, active: true, side: true,
        npcId: !island && carrying ? 'ayaka' : null, chapter: state.chapter,
        chapterCode: 'SIDE QUEST', chapterTitle: BELL.title };
    }
    if (!state.started && state.chapter === 0) {
      const p = getNPCPos('ayaka', _vObj);
      return {
        x: p.x, y: p.y, z: p.z,
        npcId: 'ayaka',
        chapter: 1,
        chapterCode: STORY_CHAPTERS[1].code,
        chapterTitle: STORY_CHAPTERS[1].title,
        label: 'E · Meet Ayaka at Sakura Shrine',
        active: true
      };
    }

    if (state.chapter === 0) {
      const p = getNPCPos('ayaka', _vObj);
      return {
        x: p.x, y: p.y, z: p.z,
        npcId: 'ayaka',
        chapter: 0,
        chapterCode: STORY_CHAPTERS[0].code,
        chapterTitle: STORY_CHAPTERS[0].title,
        label: 'Watching Prologue…',
        active: true
      };
    }

    if (state.chapter === 1) {
      if (state.step === 'meet_ayaka') {
        const p = getNPCPos('ayaka', _vObj);
        return {
          x: p.x, y: p.y, z: p.z,
          npcId: 'ayaka',
          chapter: 1,
          chapterCode: STORY_CHAPTERS[1].code,
          chapterTitle: STORY_CHAPTERS[1].title,
          label: 'E · Meet Ayaka at Sakura Shrine',
          active: true
        };
      }
      // Use the same live entries the sword can hit. Once the last slime
      // is gone the guiding star should point at timber instead of a corpse.
      let tx = 0, tz = -28;
      const tree = state.slimeKills >= 3 && nearestTimber();
      if (tree) {
        tx = tree.wx;
        tz = tree.wz;
      } else if (Array.isArray(ctx.mons)) {
        let bd = Infinity;
        for (const m of ctx.mons) {
          if (m && m.active && m.dying <= 0 && m.k === 0) {
            const d = Math.hypot(m.pos.x - P.pos.x, m.pos.z - P.pos.z);
            if (d < bd) { bd = d; tx = m.pos.x; tz = m.pos.z; }
          }
        }
      }
      return {
        x: tx, y: groundY(tx, tz), z: tz,
        npcId: null,
        chapter: 1,
        chapterCode: STORY_CHAPTERS[1].code,
        chapterTitle: STORY_CHAPTERS[1].title,
        label: tree ? 'J · Chop Tree for Wood' : `Defeat Slimes (${Math.min(3, state.slimeKills)}/3) · Gather Wood (${Math.min(2, state.woodGathered)}/2)`,
        active: true
      };
    }

    if (state.chapter === 2) {
      const targetNpc = state.step === 'meet_sora' ? 'sora' : 'renji';
      const p = getNPCPos(targetNpc, _vObj);
      return {
        x: p.x, y: p.y, z: p.z,
        npcId: targetNpc,
        chapter: 2,
        chapterCode: STORY_CHAPTERS[2].code,
        chapterTitle: STORY_CHAPTERS[2].title,
        label: targetNpc === 'renji'
          ? 'E · Meet Renji at the Forge'
          : 'E · Meet Sora at the Teahouse',
        active: true
      };
    }

    if (state.chapter === 3) {
      if (state.step === 'meet_haku') {
        const p = getNPCPos('haku', _vObj);
        return {
          x: p.x, y: p.y, z: p.z,
          npcId: 'haku',
          chapter: 3,
          chapterCode: STORY_CHAPTERS[3].code,
          chapterTitle: STORY_CHAPTERS[3].title,
          label: 'E · Meet Haku at the Outpost',
          active: true
        };
      }
      let tx = P.pos.x, tz = P.pos.z - 18;
      if (Array.isArray(ctx.mons)) {
        let bd = Infinity;
        for (const m of ctx.mons) {
          if (m && m.active && m.dying <= 0) {
            const d = Math.hypot(m.pos.x - P.pos.x, m.pos.z - P.pos.z);
            if (d < bd) { bd = d; tx = m.pos.x; tz = m.pos.z; }
          }
        }
      }
      return {
        x: tx, y: groundY(tx, tz), z: tz,
        npcId: null,
        chapter: 3,
        chapterCode: STORY_CHAPTERS[3].code,
        chapterTitle: STORY_CHAPTERS[3].title,
        label: `Defeat Monsters with Haku (${Math.min(3, state.forestKills)}/3)`,
        active: true
      };
    }

    if (state.chapter === 4) {
      const p = getNPCPos('elder', _vObj);
      return {
        x: p.x, y: p.y, z: p.z,
        npcId: 'elder',
        chapter: 4,
        chapterCode: STORY_CHAPTERS[4].code,
        chapterTitle: STORY_CHAPTERS[4].title,
        label: 'E · Meet Elder Genkei',
        active: true
      };
    }

    if (state.chapter === 5) {
      const dPos = getCelestialDragonPos(_vObj);
      return {
        x: dPos.x, y: groundY(dPos.x, dPos.z), z: dPos.z,
        npcId: null,
        chapter: 5,
        chapterCode: STORY_CHAPTERS[5].code,
        chapterTitle: STORY_CHAPTERS[5].title,
        label: 'Shatter Aether’s Darkstar Shard',
        active: true
      };
    }

    return null;
  }

  function updateHUDTracker() {
    if (!G || !G.run) {
      dom.updateTracker(false);
      return;
    }
    const obj = getObjectiveMarker();
    if (!obj) {
      // Completed main story: sleek epilogue free-roam badge
      dom.updateTracker(
        true,
        'COMPLETE',
        'Dragon Knight',
        '✓ Aether Saved · 8/8<br><span style="color:#9ef2ff">Press N to open Journal</span>'
      );
      return;
    }
    const dist = Math.round(Math.hypot(obj.x - P.pos.x, obj.z - P.pos.z));
    let html = `★ ${obj.label} <span class="aw-st-dist">· ${dist}m</span>`;
    if (!obj.side && state.chapter === 1 && state.step === 'purify_gather') {
      const sDone = state.slimeKills >= 3 ? '✔' : '○';
      const wDone = state.woodGathered >= 2 ? '✔' : '○';
      html = `${sDone} Defeat Slimes <b>${Math.min(3, state.slimeKills)}/3</b><br>${wDone} Gather Wood <b>${Math.min(2, state.woodGathered)}/2</b> <span class="aw-st-dist">· ${dist}m</span>`;
    } else if (!obj.side && state.chapter === 3 && state.step === 'hunt_corrupted') {
      html = `⚔ Defeat Monsters with Haku <b>${Math.min(3, state.forestKills)}/3</b> <span class="aw-st-dist">· ${dist} m</span>`;
    }
    dom.updateTracker(true, obj.chapterCode, `« ${obj.chapterTitle} »`, html);
  }

  // Only gameplay steps are resumable. Cinematics can be between granting
  // a reward and advancing the quest, and their callbacks are not save data.
  const checkpointSteps = [
    [], ['meet_ayaka', 'purify_gather'], ['meet_renji', 'meet_sora'],
    ['meet_haku', 'hunt_corrupted'], ['meet_elder'], ['boss_fight'], ['completed']
  ];
  const counters = ['slimeKills', 'woodGathered', 'forestKills'];
  const flags = ['bladeReforged', 'soraUnlocked', 'companionUnlocked', 'elderBlessed', 'dragonPurified', 'titleUnlocked'];
  const isCount = n => Number.isSafeInteger(n) && n >= 0;

  function canRestore(data) {
    if (data?.vow !== undefined && !['home','answer'].includes(data.vow)) return false;
    if (data?.bell !== undefined && !['idle','search','return','done'].includes(data.bell)) return false;
    if (data?.followBell !== undefined && typeof data.followBell !== 'boolean') return false;
    if (data?.followBell && !['search','return'].includes(data.bell)) return false;
    if (data?.step === 'meet_ayaka' && data.bell && data.bell !== 'idle') return false;
    if (!data || data.started !== true || !Number.isInteger(data.chapter) ||
        !checkpointSteps[data.chapter]?.includes(data.step)) return false;
    if (!counters.every(k => isCount(data[k])) || !flags.every(k => typeof data[k] === 'boolean')) return false;
    const shop = data.shopUpgrades;
    if (!shop || !SHOP_ITEMS.every(item => {
      const level = shop[item.id === 'potion' ? 'potions' : item.id];
      return isCount(level) && level <= item.maxLv;
    })) return false;
    if (data.bossHp !== undefined && (data.step !== 'boss_fight' || !Number.isFinite(data.bossHp) || data.bossHp <= 0)) return false;
    if ((data.chapter >= 3 || data.step === 'meet_sora') && !data.bladeReforged) return false;
    if (data.chapter >= 3 && !data.soraUnlocked) return false;
    if ((data.chapter >= 4 || data.step === 'hunt_corrupted') && !data.companionUnlocked) return false;
    if (data.step === 'purify_gather' && data.slimeKills >= 3 && data.woodGathered >= 2) return false;
    if (data.step === 'hunt_corrupted' && data.forestKills >= 3) return false;
    return data.dragonPurified === (data.step === 'completed') && data.titleUnlocked === data.dragonPurified;
  }

  // Whitelist keys in both directions; never retain references to save data.
  function copyProgress(source) {
    const { started, chapter, step, shopUpgrades: { potions, atk, hp } } = source;
    const copy = { started, chapter, step, shopUpgrades: { potions, atk, hp },
      vow: source.vow ?? 'home', bell: source.bell ?? 'idle', followBell: source.followBell ?? false };
    for (const key of counters) copy[key] = source[key];
    for (const key of flags) copy[key] = source[key];
    return copy;
  }

  function snapshot() {
    // Purchases are synchronous and need no dialogue callback to finish.
    // Closing the tab at the shop must keep the item and its cost together.
    if ((seq.active && !seq.shopMode) || !canRestore(state)) return null;
    const data = copyProgress(state);
    if (state.step === 'boss_fight') {
      const dragon = getActiveCelestialDragon();
      if (dragon && Number.isFinite(dragon.hp) && dragon.hp > 0) data.bossHp = dragon.hp;
    }
    return data;
  }

  function restore(data) {
    if (seq.active || !canRestore(data)) return false;
    Object.assign(state, copyProgress(data));
    // Player stats, position and currencies have already been restored by
    // the game. Rebuild only world state, never replay reward callbacks.
    resolveNpcSys()?.setCompanionActive?.(state.companionUnlocked);
    if (state.step === 'boss_fight') {
      const dragon = spawnCelestialDragon();
      if (dragon && data.bossHp !== undefined && Number.isFinite(dragon.maxHp)) {
        dragon.hp = Math.min(data.bossHp, dragon.maxHp);
      }
    } else if (state.step === 'purify_gather' || state.step === 'hunt_corrupted') {
      const slimes = state.step === 'purify_gather';
      const killed = slimes ? state.slimeKills : state.forestKills;
      const alive = (ctx.mons || []).filter(m => m?.active && !m.dying && (!slimes || m.k === 0)).length;
      for (let i = killed + alive; i < 3; i++) ctx.spawnMon?.(true, slimes ? 0 : i === 2 ? 2 : 1);
    }
    syncHeroTitle();
    syncQuestMarkers();
    updateHUDTracker();
    return true;
  }

  /* ===== CHAPTER JUMP HELPER (FOR SANDBOX & QA TESTING) ===== */
  function jumpToChapter(ch) {
    if (seq.active) finishSequence(true);
    state.started = true;

    let target = ch;
    if (ch === 'next' || ch === undefined || ch === null) {
      target = (state.chapter + 1) % 7;
    } else if (ch === 'prologue') target = 0;
    else if (ch === 'finale' || ch === 'epilogue' || ch === 'ending') target = 6;
    else target = clamp(Number(ch) || 0, 0, 6);

    if (target === 0) {
      return startPrologue(true);
    }
    if (target === 1) {
      state.slimeKills = 0;
      state.woodGathered = 0;
      enterChapter1();
      stagePlayerNearNPC('ayaka', 3.0);
      return state.chapter;
    }
    if (target === 2) {
      state.slimeKills = Math.max(3, state.slimeKills);
      state.woodGathered = Math.max(2, state.woodGathered);
      G.wood = Math.max(2, G.wood || 0);
      enterChapter2();
      stagePlayerNearNPC('renji', 3.0);
      return state.chapter;
    }
    if (target === 3) {
      if (!state.bladeReforged) grantRenjiReforgeReward();
      state.soraUnlocked = true;
      G.crystals = Math.max(2, G.crystals || 0);
      state.forestKills = 0;
      state.chapter = 3;
      state.step = 'meet_haku';
      announceChapter(3);
      stagePlayerNearNPC('haku', 3.2);
      if (typeof ctx.updateTerrain === 'function') ctx.updateTerrain(P.pos.x, P.pos.z, true);
      return state.chapter;
    }
    if (target === 4) {
      if (!state.bladeReforged) grantRenjiReforgeReward();
      state.soraUnlocked = true;
      if (!state.companionUnlocked) {
        state.companionUnlocked = true;
        const sys = resolveNpcSys();
        if (sys && typeof sys.setCompanionActive === 'function') sys.setCompanionActive(true);
      }
      state.forestKills = Math.max(3, state.forestKills);
      enterChapter4();
      stagePlayerNearNPC('elder', 3.0);
      if (typeof ctx.updateTerrain === 'function') ctx.updateTerrain(P.pos.x, P.pos.z, true);
      return state.chapter;
    }
    if (target === 5) {
      if (!state.bladeReforged) grantRenjiReforgeReward();
      state.soraUnlocked = true;
      setTimeOfDay(18.3);
      enterChapter5BossClimax();
      return state.chapter;
    }
    if (target === 6) {
      if (!state.bladeReforged) grantRenjiReforgeReward();
      state.soraUnlocked = true;
      if (!state.companionUnlocked) {
        state.companionUnlocked = true;
        const sys = resolveNpcSys();
        if (sys && typeof sys.setCompanionActive === 'function') sys.setCompanionActive(true);
      }
      playGrandEndingCutscene();
      return state.chapter;
    }
    return state.chapter;
  }

  /* ===== FRAME UPDATE LOOP ===== */
  let trackerTimer = 0;

  let checkSpawnIn = 0;
  function update(dt = 1 / 60, real = 1 / 60, t = 0) {
    const rdt = clamp(Number.isFinite(real) ? real : (Number.isFinite(dt) ? dt : 1 / 60), 0.001, 0.1);
    const time = Number.isFinite(t) ? t : 0;

    // 1. Update 3D Golden Story Beacon
    treeRefresh -= rdt;
    if (G.run && !seq.active && !P.dead && dt > 0) {
      // The overworld mob pool is cleared on entering a realm. Replenish
      // missing slimes when returning to the village during the first hunt.
      checkSpawnIn -= dt;
      if (checkSpawnIn <= 0 && state.step === 'purify_gather' && state.slimeKills < 3 &&
          ctx.mons && Math.hypot(P.pos.x, P.pos.z) < 85 && !ctx.realmPortals?.isInRealm()) {
        checkSpawnIn = 3;
        const remaining = 3 - state.slimeKills;
        const live = ctx.mons.filter(m => m.active && !m.dying && m.k === 0).length;
        for (let i = live; i < remaining; i++) ctx.spawnMon?.(true, 0);
      }
      noticeDelay -= dt;
      if (notices.length && noticeDelay <= 0) {
        notifyToast(notices.shift());
        noticeDelay = 2.8;
      }
    }
    if (G.run && state.bell === 'search' && onIsland()) {
      bellModel ??= createSkyBell(THREE, scene, bellPoint);
      bellModel.update(time);
    } else if (bellModel) {
      bellModel.dispose();
      bellModel = null;
    }
    const obj = getObjectiveMarker();
    const hideBeacon = !G.run || !obj || seq.active || (onIsland() && !obj.side);
    beacon.update(rdt, time, obj, P.pos, hideBeacon);

    // 2. Periodic HUD Tracker refresh
    trackerTimer -= rdt;
    if (trackerTimer <= 0) {
      trackerTimer = 0.22;
      updateHUDTracker();
    }

    // 3. Active Dialogue Typewriter, Portrait Blink/Lip-Sync, & Cutscene Invulnerability
    if (seq.active) {
      if (P) P.inv = Math.max(P.inv || 0, 0.45);
      seq.talkPh += rdt;

      // Natural anime portrait eye blinking
      seq.blinkT -= rdt;
      if (seq.blinkT <= 0) {
        seq.blinkVal = Math.min(1, seq.blinkVal + rdt * 12);
        if (seq.blinkVal >= 0.98) {
          seq.blinkT = 2.6 + (Math.sin(time * 7.3) * 0.5 + 0.5) * 2.2;
        }
      } else if (seq.blinkVal > 0) {
        seq.blinkVal = Math.max(0, seq.blinkVal - rdt * 10);
      }

      if (!seq.shopMode) {
        const prevFloor = Math.floor(seq.charReveal);
        if (seq.charReveal < seq.fullText.length) {
          seq.charReveal = Math.min(seq.fullText.length, seq.charReveal + rdt * 44);
          seq.autoTimer = 0;
          seq.blipCooldown -= rdt;
          if (Math.floor(seq.charReveal) > prevFloor && seq.blipCooldown <= 0) {
            seq.blipCooldown = 0.055;
            const spId = normalizeCastId((seq.beats[seq.beatIdx] && seq.beats[seq.beatIdx].speaker) || 'ayaka');
            const pitch = PORTRAIT_CAST[spId] && PORTRAIT_CAST[spId].gender === 'f' ? 760 : 540;
            audio.blip(pitch);
          }
        } else if (seq.autoPlay && !seq.waitingChoice) {
          seq.autoTimer += rdt;
          if (seq.autoTimer >= 2.25) {
            seq.autoTimer = 0;
            advanceDialogue();
          }
        }
      }
      refreshDialogueUI();
    }

    // 4. Cutscene Camera Director
    if (seq.cinemaCamera && camState.active && camera) {
      camState.shotElapsed += rdt;
      const rawP = clamp(camState.shotElapsed / camState.shotDur, 0, 1);
      const u = camState.ease === 'linear' ? rawP : smoother01(rawP);

      _vA.lerpVectors(camState.fromPos, camState.toPos, u);
      // Gentle cinematic handheld breath float
      _vA.y += Math.sin(time * 1.45) * 0.045;
      clampCamPoint(_vA);

      _vB.lerpVectors(camState.fromLook, camState.toLook, u);

      camState.curPos.lerp(_vA, clamp(rdt * 9.5, 0, 1));
      camState.curLook.lerp(_vB, clamp(rdt * 9.5, 0, 1));

      camera.position.copy(camState.curPos);
      camera.lookAt(camState.curLook);

      const tgtFov = lerp(camState.fovFrom, camState.fovTo, u);
      if (Math.abs(camera.fov - tgtFov) > 0.02) {
        camera.fov = damp(camera.fov, tgtFov, 7, rdt);
        if (typeof camera.updateProjectionMatrix === 'function') camera.updateProjectionMatrix();
      }

      // Keep directional sun shadows & sky dome synced to active cinema focus
      if (sun && SUN_OFF && sun.position && sun.target) {
        sun.position.set(
          camState.curLook.x + SUN_OFF.x,
          camState.curLook.y + SUN_OFF.y,
          camState.curLook.z + SUN_OFF.z
        );
        sun.target.position.copy(camState.curLook);
      }
      if (sky && sky.position) {
        sky.position.copy(camera.position);
      }
    }
  }

  /* ===== CAPTURE-PHASE KEYBOARD CONTROLLER (ZERO SETTINGS/COMBAT COLLISION!) ===== */
  function onKeyDown(e) {
    audio.unlock(e);
    if (!seq.active) return;

    const code = e.code;
    // Tab skips active cutscene/dialogue cleanly WITHOUT toggling Settings!
    if (code === 'Tab') {
      e.preventDefault();
      e.stopImmediatePropagation();
      if (seq.canSkip || seq.shopMode) skipCutscene();
      return;
    }

    // Escape closes Sora's Shop or Side Dialogue cleanly WITHOUT toggling Settings!
    if (code === 'Escape') {
      e.preventDefault();
      e.stopImmediatePropagation();
      if (seq.shopMode) closeSoraShop();
      else if (seq.canSkip) skipCutscene();
      return;
    }

    // Number keys 1..4 select Dialogue Choices or Sora Shop upgrades
    if (code === 'Digit1' || code === 'Digit2' || code === 'Digit3' || code === 'Digit4') {
      e.preventDefault();
      e.stopImmediatePropagation();
      const idx = Number(code.slice(5)) - 1;
      if (seq.shopMode) {
        handleShopChoice(idx);
      } else if (seq.charReveal < seq.fullText.length) {
        seq.charReveal = seq.fullText.length;
        refreshDialogueUI();
      } else if (seq.waitingChoice) {
        chooseOption(idx);
      }
      return;
    }

    // Space / Enter / E advances typewriter or moves to next dialogue beat
    if (code === 'Space' || code === 'Enter' || code === 'KeyE') {
      e.preventDefault();
      e.stopImmediatePropagation();
      advanceDialogue();
    }
  }

  if (typeof window !== 'undefined' && window.addEventListener) {
    window.addEventListener('keydown', onKeyDown, { capture: true });
  }

  return {
    STORY_CHAPTERS,
    PORTRAIT_CAST,
    beaconGroup: beacon.group,
    startPrologue,
    replayOpening: () => playOpening(true),
    trackBell,
    isTrackingBell: () => state.followBell,
    takeBell,
    get checkpointStep() {
      return [state.step, state.bell, state.followBell, state.slimeKills, state.woodGathered, state.forestKills].join('/');
    },
    snapshot,
    canRestore,
    restore,
    interactNearest,
    interactWithNPC,
    isCutsceneActive: () => !!(seq.active && seq.cinemaCamera),
    isDialogueOpen: () => !!seq.active,
    onMonsterKill,
    onWoodChopped,
    onDragonPurified,
    update,
    getObjectiveMarker,
    jumpToChapter,
    openSoraShop,
    closeSoraShop,
    buySoraUpgrade,
    advanceDialogue,
    chooseOption,
    skipCutscene,
    renderPortrait: (id, expr, blink = 0, talk = 0) => portraits.renderFrame(id, expr, blink, talk),
    getPortraitCanvas: () => portraits.canvas,
    getState: () => copyProgress(state),
    dispose() {
      if (typeof window !== 'undefined' && window.removeEventListener) {
        window.removeEventListener('keydown', onKeyDown, { capture: true });
      }
      beacon.dispose();
      bellModel?.dispose();
      dom.dispose();
      portraits.dispose();
      audio.dispose();
    }
  };
}
