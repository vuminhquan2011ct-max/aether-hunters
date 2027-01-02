import * as THREE from 'three';
import { createVillageCraft, roofHeight } from './village_craft.js';
import { buildVillageDetailPack } from './village_detail_pack.js';

/* ============================================================================
 * AETHER HUNTERS — Sakura Village & Shadow Woods Outpost
 * Studio Ghibli / Makoto Shinkai 3D Traditional Japanese-Anime Village
 * ============================================================================ */

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const lerp = (a, b, t) => a + (b - a) * t;

function makeRng(seed) {
  let a = seed | 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function makeCanvas(w, h) {
  if (typeof document !== 'undefined' && typeof document.createElement === 'function') {
    const c = document.createElement('canvas');
    c.width = w;
    c.height = h;
    return c;
  }
  if (typeof OffscreenCanvas !== 'undefined') {
    return new OffscreenCanvas(w, h);
  }
  return { width: w, height: h, getContext() { return null; } };
}

function get2d(canvas) {
  if (!canvas || typeof canvas.getContext !== 'function') return null;
  try {
    const g = canvas.getContext('2d');
    if (g && typeof g.fillRect === 'function') return g;
  } catch (_) {
    // Headless environment fallback
  }
  return null;
}

/* ============================================================================
 * 1. VILLAGE SPOTS (Exact Anchor Coordinates for NPCs & Story Cutscenes)
 * ============================================================================ */

export const VILLAGE_SPOTS = {
  // Core Story Cast
  ayaka: { x: -5.4, z: -11.6, rotY: 0.58, label: 'Shrine Maiden Ayaka (Sakura Shrine)' },
  renji: { x: -15.5, z: -5.1, rotY: 0.52, label: 'Master Blacksmith Renji (Forge)' },
  sora: { x: 12.0, z: 2.6, rotY: -1.45, label: 'Alchemist Sora (Alchemy Counter)' },
  elder: { x: -13.2, z: -16.2, rotY: 0.785, label: 'Village Elder Genkei (Elder\'s Hall)' },
  haku: { x: 0.0, z: -153.2, rotY: 0.0, label: 'Companion Haku (Shadow Woods Outpost)' },

  // Aliases & Townsfolk Villagers
  genkei: { x: -13.2, z: -16.2, rotY: 0.785, label: 'Village Elder Genkei' },
  guard: { x: -2.4, z: -33.4, rotY: 0.14, label: 'Captain Takeshi (North Watchtower)' },
  takeshi: { x: -2.4, z: -33.4, rotY: 0.14, label: 'Captain Takeshi' },
  teaKeeper: { x: 12.2, z: 6.5, rotY: -1.75, label: 'Tea Master Mei (Sakura Teahouse)' },
  mei: { x: 12.2, z: 6.5, rotY: -1.75, label: 'Tea Master Mei' },
  hana: { x: -8.6, z: 5.4, rotY: 1.12, label: 'Flower Girl Hana' },
  flowerGirl: { x: -8.6, z: 5.4, rotY: 1.12, label: 'Flower Girl Hana' },
  fisher: { x: -21.2, z: 38.4, rotY: -2.28, label: 'Fisherman Ken (Sakura Lake Pier)' },
  ken: { x: -21.2, z: 38.4, rotY: -2.28, label: 'Fisherman Ken' },
  kid: { x: -4.6, z: 7.2, rotY: 0.88, label: 'Young Haru' },
  haru: { x: -4.6, z: 7.2, rotY: 0.88, label: 'Young Haru' },
  woodcutter: { x: 9.4, z: -30.5, rotY: -0.42, label: 'Woodcutter Daiki' },
  daiki: { x: 9.4, z: -30.5, rotY: -0.42, label: 'Woodcutter Daiki' },

  // Cutscene Props & Focal Anchors
  kaitoStart: { x: 0.0, z: 0.0, rotY: Math.PI },
  anvil: { x: -16.25, z: -4.3, rotY: Math.PI * 0.5 },
  alchemyCounter: { x: 15.55, z: 2.65, rotY: -Math.PI * 0.5 },
  teaParasol: { x: 13.8, z: 7.8, rotY: -1.8 },
  well: { x: -10.5, z: 9.5, rotY: 0.65 },
  watchtower: { x: -5.6, z: -35.5, rotY: 0.18 },
  pier: { x: -30.0, z: 47.0, rotY: -2.28 },
  outpostCenter: { x: 0.0, z: -155.5, rotY: 0.0 },

  // Strolling Villager Waypoint Loops (guaranteed dry cobblestone lanes, clear of stairs/props)
  villagerPath: [
    { x: -9.2, z: -2.8 },
    { x: -13.4, z: -4.2 },
    { x: -14.2, z: -13.5 },
    { x: -4.5, z: -17.5 },
    { x: 5.8, z: -14.8 },
    { x: 5.4, z: -8.2 },
    { x: 4.8, z: -2.2 },
    { x: 9.8, z: 0.4 },
    { x: 10.6, z: 4.4 },
    { x: 8.8, z: 9.8 },
    { x: 2.6, z: 7.4 },
    { x: -6.8, z: 7.4 },
  ],
  kidPath: [
    { x: -5.5, z: 6.5 },
    { x: 1.8, z: 7.4 },
    { x: 2.8, z: 2.2 },
    { x: 9.4, z: 1.4 },
    { x: 4.2, z: -4.6 },
    { x: -5.8, z: -2.4 },
    { x: -9.8, z: 2.2 },
  ],
};

/* ============================================================================
 * 2. VILLAGE FOOTPRINT ZONES & COBBLESTONE LANE DEFINITIONS
 * ============================================================================ */

const VILLAGE_ZONES = [
  // Central Plaza & Sanctuary heart
  { x: 0.0, z: -3.0, r: 21.5, kind: 'plaza', name: 'Sakura Plaza' },
  // Functional Story Landmarks
  { x: -18.5, z: -4.0, r: 7.8, kind: 'forge', name: 'Renji\'s Forge' },
  { x: 17.5, z: 4.0, r: 8.2, kind: 'teahouse', name: 'Sora\'s Teahouse & Alchemy' },
  { x: -19.5, z: -22.5, r: 9.2, kind: 'hall', name: 'Village Elder\'s Hall' },
  { x: -10.5, z: 9.5, r: 5.2, kind: 'well', name: 'Ancient Stone Well' },
  { x: -5.6, z: -35.5, r: 6.8, kind: 'watchtower', name: 'Timber Watchtower' },
  { x: 0.0, z: -35.5, r: 5.2, kind: 'gate', name: 'North Road Gate' },
  // 5 Traditional Minka / Machiya Houses
  { x: -26.5, z: -12.5, r: 7.4, kind: 'house', name: 'Northwest Minka House' },
  { x: -22.5, z: 11.5, r: 7.4, kind: 'house', name: 'Southwest Machiya House' },
  { x: 22.5, z: -22.5, r: 7.4, kind: 'house', name: 'Northeast Minka House' },
  { x: 26.5, z: -7.5, r: 7.4, kind: 'house', name: 'East Machiya House' },
  { x: 20.5, z: 18.5, r: 7.4, kind: 'house', name: 'Southeast Minka House' },
  // Lakeside Pier Shore & Shadow Forest Outpost
  { x: -22.2, z: 39.5, r: 5.8, kind: 'pier', name: 'Sakura Lake Pier' },
  { x: -31.5, z: 48.2, r: 6.2, kind: 'pierWater', name: 'Pier Waters' },
  { x: 0.0, z: -155.0, r: 8.5, kind: 'outpost', name: 'Shadow Woods Outpost' },
];

const COBBLESTONE_LANES = [
  // West Forge -> NW Minka -> Elder Hall -> Torii Crossroads
  [[-4.2, -2.5], [-10.5, -3.2], [-15.2, -4.2], [-21.0, -9.8], [-15.2, -17.8], [-6.5, -17.5], [0.0, -16.8]],
  // North Avenue: Torii -> Crossroads -> Timber Watchtower
  [[0.0, -15.8], [0.0, -23.5], [-0.4, -30.5], [-0.8, -38.5]],
  // East Tea & Artisan Lane: Plaza -> Tea/Alchemy -> East Machiya -> NE Minka -> Shrine Crossroads
  [[4.2, -1.8], [10.5, 1.2], [14.0, 3.2], [21.2, -4.5], [18.8, -17.8], [7.2, -16.5], [0.0, -16.8]],
  // Southwest Well & Garden Lane
  [[-2.5, 3.8], [-8.2, 7.6], [-13.8, 9.8], [-18.2, 10.6]],
  // Southeast Orchard & Tea Garden Path
  [[2.5, 5.2], [10.8, 8.8], [16.5, 14.8]],
  // South Lagoon Pier Trail
  [[-11.5, 10.8], [-15.8, 21.0], [-18.8, 30.5], [-21.5, 38.6]],
];

function distToSegmentSq(px, pz, ax, az, bx, bz) {
  const vx = bx - ax;
  const vz = bz - az;
  const wx = px - ax;
  const wz = pz - az;
  const len2 = vx * vx + vz * vz;
  if (len2 < 1e-6) return wx * wx + wz * wz;
  const t = clamp((wx * vx + wz * vz) / len2, 0, 1);
  const dx = px - (ax + vx * t);
  const dz = pz - (az + vz * t);
  return dx * dx + dz * dz;
}

/**
 * Returns true if world coordinate (wx, wz) lies inside Sakura Village plazas,
 * building footprints, cobblestone lanes, lakeside pier, or Haku's outpost camp.
 */
export function isInsideVillage(wx, wz) {
  if (!Number.isFinite(wx) || !Number.isFinite(wz)) return false;
  for (let i = 0; i < VILLAGE_ZONES.length; i++) {
    const z = VILLAGE_ZONES[i];
    const dx = wx - z.x;
    const dz = wz - z.z;
    if (dx * dx + dz * dz <= z.r * z.r) return true;
  }
  const laneHalfW2 = 3.35 * 3.35;
  for (let i = 0; i < COBBLESTONE_LANES.length; i++) {
    const pts = COBBLESTONE_LANES[i];
    for (let j = 0; j < pts.length - 1; j++) {
      if (distToSegmentSq(wx, wz, pts[j][0], pts[j][1], pts[j + 1][0], pts[j + 1][1]) <= laneHalfW2) {
        return true;
      }
    }
  }
  return false;
}

/* ============================================================================
 * 3. PROCEDURAL ARCHITECTURAL TEXTURES (Plaster, Shōji, Noren, Chōchin)
 * ============================================================================ */

function createVillageTextures(T, aniso = 8) {
  const created = [];
  function wrapTex(canvas, repeat = false, srgb = true) {
    const tex = new T.CanvasTexture(canvas);
    tex.wrapS = repeat ? T.RepeatWrapping : T.ClampToEdgeWrapping;
    tex.wrapT = repeat ? T.RepeatWrapping : T.ClampToEdgeWrapping;
    if ('colorSpace' in tex) {
      tex.colorSpace = srgb ? T.SRGBColorSpace : T.NoColorSpace;
    }
    tex.anisotropy = aniso;
    tex.needsUpdate = true;
    created.push(tex);
    return tex;
  }

  // 3A. Warm Japanese Shikkui White Plaster Texture (256x256)
  const plC = makeCanvas(256, 256);
  const plG = get2d(plC);
  if (plG) {
    const r = makeRng(4021);
    plG.fillStyle = '#faf6ee';
    plG.fillRect(0, 0, 256, 256);
    for (let i = 0; i < 140; i++) {
      const x = r() * 256, y = r() * 256, rad = 10 + r() * 28;
      plG.fillStyle = r() > 0.5 ? 'rgba(238,230,216,0.22)' : 'rgba(255,253,248,0.28)';
      plG.beginPath();
      plG.arc(x, y, rad, 0, Math.PI * 2);
      plG.fill();
    }
    // Subtle lower baseboard wainscot shadow
    plG.fillStyle = 'rgba(210,198,182,0.34)';
    plG.fillRect(0, 224, 256, 32);
  }
  const plasterMap = wrapTex(plC, true, true);
  plasterMap.repeat.set(2, 1);

  // 3B. Shōji Sliding Rice-Paper Lattice Window Texture (256x256)
  const shC = makeCanvas(256, 256);
  const shG = get2d(shC);
  if (shG) {
    if (typeof shG.createLinearGradient === 'function') {
      const gr = shG.createLinearGradient(0, 0, 0, 256);
      gr.addColorStop(0.0, '#fff9eb');
      gr.addColorStop(0.55, '#fff2d2');
      gr.addColorStop(1.0, '#fce0a8');
      shG.fillStyle = gr;
    } else {
      shG.fillStyle = '#fff3d6';
    }
    shG.fillRect(0, 0, 256, 256);
    // Warm inner silhouette glow
    if (typeof shG.createRadialGradient === 'function') {
      const rg = shG.createRadialGradient(128, 138, 12, 128, 138, 120);
      rg.addColorStop(0.0, 'rgba(255,225,152,0.55)');
      rg.addColorStop(1.0, 'rgba(255,190,110,0.0)');
      shG.fillStyle = rg;
      shG.fillRect(0, 0, 256, 256);
    }
    // Cedar kumiko lattice bars
    shG.fillStyle = '#4a2e2b';
    shG.fillRect(0, 0, 256, 10);
    shG.fillRect(0, 246, 256, 10);
    shG.fillRect(0, 0, 10, 256);
    shG.fillRect(246, 0, 10, 256);
    shG.fillRect(124, 0, 8, 256);
    for (let x = 42; x < 256; x += 42) {
      shG.fillRect(x - 2, 8, 4, 240);
    }
    for (let y = 36; y < 248; y += 36) {
      shG.fillRect(8, y - 2, 240, 4);
    }
  }
  const shojiMap = wrapTex(shC, false, true);

  // 3C. Ribbed Chōchin Paper Lantern Texture (128x256)
  const chC = makeCanvas(128, 256);
  const chG = get2d(chC);
  if (chG) {
    if (typeof chG.createLinearGradient === 'function') {
      const gr = chG.createLinearGradient(0, 0, 0, 256);
      gr.addColorStop(0.0, '#d83842');
      gr.addColorStop(0.16, '#ff9868');
      gr.addColorStop(0.50, '#fff2bc');
      gr.addColorStop(0.84, '#ff9868');
      gr.addColorStop(1.0, '#d83842');
      chG.fillStyle = gr;
    } else {
      chG.fillStyle = '#ffe6a4';
    }
    chG.fillRect(0, 0, 128, 256);
    chG.strokeStyle = 'rgba(130,45,30,0.38)';
    chG.lineWidth = 2;
    for (let y = 18; y < 240; y += 18) {
      chG.beginPath();
      chG.moveTo(0, y);
      chG.lineTo(128, y);
      chG.stroke();
    }
    // Delicate sakura blossom emblem on lantern belly
    chG.fillStyle = 'rgba(216,52,78,0.65)';
    for (let p = 0; p < 5; p++) {
      const a = (p * Math.PI * 2) / 5 - Math.PI * 0.5;
      chG.beginPath();
      chG.arc(64 + Math.cos(a) * 14, 128 + Math.sin(a) * 14, 8, 0, Math.PI * 2);
      chG.fill();
    }
  }
  const chochinMap = wrapTex(chC, false, true);

  // 3D. Packed Noren Curtain & Ceremonial Banner Texture Atlas (512x320, 4x2 grid of 128x160 tiles)
  const norenSpecs = [
    ['norenForge', '#252d4a', '#ff7440', 'forge'],
    ['norenSakura', '#d94b6a', '#ffd984', 'sakura'],
    ['norenAlchemy', '#2d6e6e', '#7cf5e6', 'alchemy'],
    ['norenIndigo', '#2b3f70', '#a8d8ff', 'clan'],
    ['norenMatcha', '#3f6e4a', '#d8f0a8', 'sakura'],
    ['norenAmber', '#9c4d2d', '#ffd77a', 'clan'],
    ['norenElder', '#231e42', '#ffd77a', 'alchemy'],
  ];
  const norenTiles = {};
  const atlasC = makeCanvas(512, 320);
  const atlasG = get2d(atlasC);
  for (let idx = 0; idx < norenSpecs.length; idx++) {
    const [key, bgHex, accentHex, crestType] = norenSpecs[idx];
    const col = idx % 4;
    const row = Math.floor(idx / 4);
    norenTiles[key] = { col, row };
    if (atlasG) {
      atlasG.save();
      atlasG.translate(col * 128, row * 160);
      atlasG.beginPath();
      atlasG.rect(0, 0, 128, 160);
      atlasG.clip();
      atlasG.fillStyle = bgHex;
      atlasG.fillRect(0, 0, 128, 160);
      // Subtle woven linen texture lines
      atlasG.fillStyle = 'rgba(255,255,255,0.07)';
      for (let y = 0; y < 160; y += 6) atlasG.fillRect(0, y, 128, 2);
      // Bottom decorative border wave / stripe
      atlasG.fillStyle = accentHex;
      atlasG.fillRect(0, 138, 128, 8);
      atlasG.fillRect(0, 150, 128, 4);
      // Center Kamon circle ring
      atlasG.strokeStyle = '#fff9ee';
      atlasG.lineWidth = 5;
      atlasG.beginPath();
      atlasG.arc(64, 72, 30, 0, Math.PI * 2);
      atlasG.stroke();

      atlasG.fillStyle = '#fff9ee';
      if (crestType === 'sakura') {
        for (let p = 0; p < 5; p++) {
          const a = (p * Math.PI * 2) / 5 - Math.PI * 0.5;
          atlasG.beginPath();
          atlasG.arc(64 + Math.cos(a) * 12, 72 + Math.sin(a) * 12, 8.5, 0, Math.PI * 2);
          atlasG.fill();
        }
      } else if (crestType === 'forge') {
        // Anvil & crossed hammer flame emblem
        atlasG.fillRect(46, 76, 36, 10);
        atlasG.fillRect(54, 64, 20, 12);
        atlasG.beginPath();
        atlasG.moveTo(64, 48);
        atlasG.lineTo(74, 64);
        atlasG.lineTo(54, 64);
        atlasG.closePath();
        atlasG.fill();
      } else if (crestType === 'alchemy') {
        // Starlight diamond & crescent
        atlasG.beginPath();
        atlasG.moveTo(64, 48);
        atlasG.lineTo(76, 72);
        atlasG.lineTo(64, 96);
        atlasG.lineTo(52, 72);
        atlasG.closePath();
        atlasG.fill();
        atlasG.beginPath();
        atlasG.arc(64, 72, 16, 0, Math.PI * 2);
        atlasG.lineWidth = 2.5;
        atlasG.stroke();
      } else {
        // Three-diamond Takeda/clan kamon
        for (const [dx, dy] of [[0, -10], [-10, 6], [10, 6]]) {
          atlasG.beginPath();
          atlasG.moveTo(64 + dx, 72 + dy - 8);
          atlasG.lineTo(64 + dx + 8, 72 + dy);
          atlasG.lineTo(64 + dx, 72 + dy + 8);
          atlasG.lineTo(64 + dx - 8, 72 + dy);
          atlasG.closePath();
          atlasG.fill();
        }
      }
      atlasG.restore();
    }
  }
  const norenAtlas = wrapTex(atlasC, false, true);

  // 3E. Woven Japanese Tatami Mat Texture with Brocade Heri Borders (256x256, repeating)
  const tatC = makeCanvas(256, 256);
  const tatG = get2d(tatC);
  if (tatG) {
    tatG.fillStyle = '#c5cc8c';
    tatG.fillRect(0, 0, 256, 256);
    // Fine woven igusa rush straw horizontal & vertical grain
    for (let y = 0; y < 256; y += 3) {
      tatG.fillStyle = (y % 6 === 0) ? 'rgba(155,168,94,0.34)' : 'rgba(235,238,188,0.22)';
      tatG.fillRect(0, y, 256, 2);
    }
    for (let x = 0; x < 256; x += 8) {
      tatG.fillStyle = 'rgba(140,152,82,0.12)';
      tatG.fillRect(x, 0, 2, 256);
    }
    // Traditional dark-forest brocade heri borders dividing a 2-mat tile
    const drawHeriH = (y, h) => {
      tatG.fillStyle = '#253934';
      tatG.fillRect(0, y, 256, h);
      tatG.fillStyle = '#9aa86e';
      for (let x = 4; x < 256; x += 12) {
        tatG.fillRect(x, y + Math.floor(h * 0.5) - 1, 4, 2);
      }
    };
    const drawHeriV = (x, w) => {
      tatG.fillStyle = '#253934';
      tatG.fillRect(x, 0, w, 256);
      tatG.fillStyle = '#9aa86e';
      for (let y = 4; y < 256; y += 12) {
        tatG.fillRect(x + Math.floor(w * 0.5) - 1, y, 2, 4);
      }
    };
    drawHeriH(0, 10);
    drawHeriH(124, 8);
    drawHeriH(246, 10);
    drawHeriV(0, 10);
    drawHeriV(246, 10);
  }
  const tatamiMap = wrapTex(tatC, true, true);
  tatamiMap.repeat.set(2, 2);

  // 3F. Interior Art Atlas (256x256): Left half = Kakejiku Hanging Scroll, Right half = Fusuma/Byobu Gold Cloud & Pine Screen
  const artC = makeCanvas(256, 256);
  const artG = get2d(artC);
  if (artG) {
    // --- Left Half [0..128]: Kakejiku Hanging Scroll ---
    artG.fillStyle = '#33445a';
    artG.fillRect(0, 0, 128, 256);
    artG.fillStyle = '#d6b46c';
    artG.fillRect(10, 26, 108, 204);
    artG.fillStyle = '#fbf4e2';
    artG.fillRect(16, 32, 96, 192);
    // Pale crimson sun behind sumi-e mountains
    artG.fillStyle = '#e05a5c';
    artG.beginPath();
    artG.arc(76, 84, 18, 0, Math.PI * 2);
    artG.fill();
    // Distant misty mountain
    artG.fillStyle = 'rgba(72,82,102,0.45)';
    artG.beginPath();
    artG.moveTo(16, 178);
    artG.lineTo(54, 118);
    artG.lineTo(86, 148);
    artG.lineTo(112, 124);
    artG.lineTo(112, 178);
    artG.closePath();
    artG.fill();
    // Foreground ink ridge
    artG.fillStyle = '#2d3546';
    artG.beginPath();
    artG.moveTo(16, 202);
    artG.lineTo(44, 156);
    artG.lineTo(74, 178);
    artG.lineTo(100, 152);
    artG.lineTo(112, 172);
    artG.lineTo(112, 202);
    artG.closePath();
    artG.fill();
    // Sakura branch & blossom dots + red hanko stamp
    artG.strokeStyle = '#3e2926';
    artG.lineWidth = 3;
    artG.beginPath();
    artG.moveTo(16, 72);
    artG.quadraticCurveTo(48, 68, 66, 92);
    artG.stroke();
    artG.fillStyle = '#f285a2';
    for (const [bx, by] of [[34, 68], [46, 74], [58, 82], [65, 92], [52, 66]]) {
      artG.beginPath();
      artG.arc(bx, by, 5, 0, Math.PI * 2);
      artG.fill();
    }
    artG.fillStyle = '#c92e36';
    artG.fillRect(92, 198, 12, 14);

    // --- Right Half [128..256]: Golden Cloud & Pine Fusuma / Byobu Panel ---
    if (typeof artG.createLinearGradient === 'function') {
      const gr = artG.createLinearGradient(128, 0, 128, 256);
      gr.addColorStop(0.0, '#f7e4b4');
      gr.addColorStop(0.55, '#f2d38a');
      gr.addColorStop(1.0, '#e3be72');
      artG.fillStyle = gr;
    } else {
      artG.fillStyle = '#f2d38a';
    }
    artG.fillRect(128, 0, 128, 256);
    // Soft warm cream-gold clouds
    artG.fillStyle = 'rgba(255,248,224,0.68)';
    artG.fillRect(136, 38, 72, 22);
    artG.fillRect(166, 54, 82, 20);
    artG.fillRect(138, 176, 88, 24);
    // Stylized Japanese pine & misty hills
    artG.fillStyle = '#476b50';
    artG.beginPath();
    artG.arc(172, 146, 26, 0, Math.PI * 2);
    artG.arc(204, 134, 22, 0, Math.PI * 2);
    artG.arc(224, 152, 18, 0, Math.PI * 2);
    artG.fill();
    artG.strokeStyle = '#5c3c28';
    artG.lineWidth = 6;
    artG.beginPath();
    artG.moveTo(156, 238);
    artG.quadraticCurveTo(176, 184, 196, 146);
    artG.stroke();
    // Cedar frame border & dark recessed hikite finger-pull
    artG.strokeStyle = '#4a2e2b';
    artG.lineWidth = 8;
    artG.strokeRect(132, 4, 120, 248);
    artG.fillStyle = '#2d2426';
    artG.beginPath();
    artG.arc(148, 136, 7, 0, Math.PI * 2);
    artG.fill();
  }
  const interiorArtMap = wrapTex(artC, false, true);

  return {
    plasterMap,
    shojiMap,
    chochinMap,
    norenAtlas,
    norenTiles,
    tatamiMap,
    interiorArtMap,
    dispose() {
      for (const t of created) t.dispose();
    },
  };
}

/* ============================================================================
 * 4. GEOMETRY SANITIZATION & CURVED JAPANESE ARCHITECTURAL BUILDERS
 * ============================================================================ */

function sanitizeAndBound(g) {
  if (!g || !g.attributes || !g.attributes.position) return g;
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
    if (!Number.isFinite(x) || !Number.isFinite(y) || !Number.isFinite(z)) {
      p.setXYZ(i, 0, 0, 0);
    }
  }
  if (!g.attributes.normal) g.computeVertexNormals();
  const n = g.attributes.normal;
  for (let i = 0; i < n.count; i++) {
    const nx = n.getX(i), ny = n.getY(i), nz = n.getZ(i);
    const l = Math.hypot(nx, ny, nz);
    if (!Number.isFinite(l) || l < 1e-4) {
      n.setXYZ(i, 0, 1, 0);
    } else if (Math.abs(l - 1) > 1e-3) {
      n.setXYZ(i, nx / l, ny / l, nz / l);
    }
  }
  p.needsUpdate = true;
  n.needsUpdate = true;
  g.computeBoundingBox();
  g.computeBoundingSphere();
  return g;
}

/**
 * Builds a traditional sculpted curved Japanese Kawara gable/hipped roof
 * with graceful upturned eaves (terimukuri) and clean Planar/Triplanar UVs.
 */
function buildCurvedKawaraRoofGeo(T, width, depth, rise, curveLift = 0.28) {
  const segX = 12;
  const segZ = 10;
  const g = new T.BoxGeometry(width, 0.16, depth, segX, 1, segZ);
  const p = g.attributes.position;
  const uv = g.attributes.uv;
  const hw = width * 0.5;
  const hd = depth * 0.5;

  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i);
    const y = p.getY(i);
    const z = p.getZ(i);
    p.setY(i, y + roofHeight(x, z, width, depth, rise, curveLift));
    if (uv) {
      uv.setXY(i, (x + hw) * 0.42, (z + hd) * 0.42);
    }
  }
  p.needsUpdate = true;
  if (uv) uv.needsUpdate = true;
  g.computeVertexNormals();
  return sanitizeAndBound(g);
}

/**
 * Builds a triangular gable wall infill matching buildCurvedKawaraRoofGeo's profile.
 */
function buildGableTriangleGeo(T, depth, rise, thickness = 0.18) {
  const hd = depth * 0.5;
  const ht = thickness * 0.5;
  const pos = new Float32Array([
    // +X face
    ht, 0, -hd,   ht, 0, hd,   ht, rise + 0.06, 0,
    // -X face
    -ht, 0, hd,  -ht, 0, -hd, -ht, rise + 0.06, 0,
  ]);
  const uv = new Float32Array([
    0, 0, 1, 0, 0.5, 1,
    0, 0, 1, 0, 0.5, 1,
  ]);
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.BufferAttribute(pos, 3));
  g.setAttribute('uv', new T.BufferAttribute(uv, 2));
  g.computeVertexNormals();
  return sanitizeAndBound(g);
}

/**
 * Builds a graceful Japanese Wooden Skiff (Wasen) hull with raised prow & benches.
 */
function buildWasenBoatGeo(T) {
  const segs = 12;
  const len = 4.4;
  const halfW = 0.72;
  const depth = 0.46;
  const positions = [];

  function hullPoint(u, side, top) {
    // u in [0..1] from stern (0) to pointed upturned prow (1)
    const z = (u - 0.5) * len;
    const widthProfile = Math.sin(Math.pow(u, 0.72) * Math.PI) * (1 - 0.15 * u);
    const rocker = Math.pow(Math.abs(u - 0.45) * 1.9, 2.1) * 0.18 + (u > 0.7 ? Math.pow((u - 0.7) / 0.3, 2) * 0.28 : 0);
    const w = halfW * Math.max(0.06, widthProfile) * (top ? 1.0 : 0.62);
    const y = rocker + (top ? depth : 0);
    return [side * w, y, z];
  }

  function pushQuad(a, b, c, d) {
    positions.push(
      a[0], a[1], a[2], b[0], b[1], b[2], c[0], c[1], c[2],
      a[0], a[1], a[2], c[0], c[1], c[2], d[0], d[1], d[2]
    );
  }

  for (let i = 0; i < segs; i++) {
    const u0 = i / segs;
    const u1 = (i + 1) / segs;
    const lt0 = hullPoint(u0, -1, true), lt1 = hullPoint(u1, -1, true);
    const lb0 = hullPoint(u0, -1, false), lb1 = hullPoint(u1, -1, false);
    const rt0 = hullPoint(u0, 1, true), rt1 = hullPoint(u1, 1, true);
    const rb0 = hullPoint(u0, 1, false), rb1 = hullPoint(u1, 1, false);

    // Outer & inner sides + flat bottom floor
    pushQuad(lb0, lb1, lt1, lt0);
    pushQuad(lt0, lt1, lb1, lb0);
    pushQuad(rt0, rt1, rb1, rb0);
    pushQuad(rb0, rb1, rt1, rt0);
    pushQuad(lb0, rb0, rb1, lb1);
    pushQuad(lb1, rb1, rb0, lb0);
  }
  // Stern transom
  const slt = hullPoint(0, -1, true), srt = hullPoint(0, 1, true);
  const slb = hullPoint(0, -1, false), srb = hullPoint(0, 1, false);
  pushQuad(slb, srb, srt, slt);
  pushQuad(slt, srt, srb, slb);

  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(positions, 3));
  const uvs = new Float32Array((positions.length / 3) * 2);
  for (let i = 0; i < positions.length; i += 3) {
    const k = (i / 3) * 2;
    uvs[k] = positions[i + 2] * 0.4 + 0.5;
    uvs[k + 1] = positions[i + 1] * 1.2 + positions[i] * 0.4;
  }
  g.setAttribute('uv', new T.BufferAttribute(uvs, 2));
  g.computeVertexNormals();
  return sanitizeAndBound(g);
}

/* ============================================================================
 * 5. MAIN BUILDER: buildAnimeVillage(ctx)
 * ============================================================================ */

export function buildAnimeVillage(ctx = {}) {
  const T = ctx.THREE || THREE;
  const scene = ctx.scene || null;
  const heightAt = ctx.heightAt || (() => 1.5);
  const groundY = ctx.groundY || ((x, z) => heightAt(x, z));
  const WATER_Y = ctx.WATER_Y != null ? ctx.WATER_Y : -1.2;
  const toonGrad = ctx.toonGrad || null;
  const tex = ctx.tex || ctx.worldTex || null;
  const OUT_THIN = ctx.OUT_THIN || null;
  const OUT_FINE = ctx.OUT_FINE || null;
  const STATIC_COLS = ctx.STATIC_COLS || null;

  const group = new T.Group();
  group.name = 'sakuraAnimeVillage';
  const villageGroup = new T.Group();
  villageGroup.name = 'sakuraVillageCore';
  const outpostGroup = new T.Group();
  outpostGroup.name = 'shadowForestOutpost';
  group.add(villageGroup);
  group.add(outpostGroup);

  const disposableGeos = [];
  const disposableMats = [];
  const buildings = [];
  const buildingsMeta = [];

  function trackGeo(g) {
    sanitizeAndBound(g);
    if (g && !disposableGeos.includes(g)) disposableGeos.push(g);
    return g;
  }
  function trackMat(m) {
    if (m && !disposableMats.includes(m)) disposableMats.push(m);
    return m;
  }
  function makeToon(color, extra) {
    if (typeof ctx.toon === 'function' && !(extra && (extra.transparent || extra.map || extra.vertexColors))) {
      return trackMat(ctx.toon(color, extra));
    }
    const opts = Object.assign({ color, gradientMap: toonGrad }, extra || {});
    return trackMat(new T.MeshToonMaterial(opts));
  }
  function addMesh(geo, mat, x, y, z, parent, outline, castShadow = true) {
    const m = new T.Mesh(geo, mat);
    m.position.set(x, y, z);
    m.castShadow = castShadow;
    m.receiveShadow = true;
    if (outline) {
      const o = new T.Mesh(geo, outline);
      o.castShadow = false;
      o.receiveShadow = false;
      m.add(o);
    }
    (parent || villageGroup).add(m);
    return m;
  }
  function addCol(wx, wz, r) {
    if (STATIC_COLS && Number.isFinite(wx) && Number.isFinite(wz) && Number.isFinite(r)) {
      STATIC_COLS.push(wx, wz, r);
    }
  }
  function localToWorldXZ(cx, cz, rotY, lx, lz) {
    const c = Math.cos(rotY), s = Math.sin(rotY);
    return [cx + lx * c + lz * s, cz - lx * s + lz * c];
  }

  /**
   * Samples terrain across a building footprint so the raised floor sits cleanly above
   * uphill slopes while the stone plinth extends deep (-1.8m+) below downhill slopes.
   */
  function sampleFootprint(cx, cz, rotY, halfW, halfD, frontLz) {
    const baseY = groundY(cx, cz);
    let minG = baseY;
    let maxG = baseY;
    for (const sx of [-halfW, 0, halfW]) {
      for (const sz of [-halfD, 0, halfD]) {
        const [wx, wz] = localToWorldXZ(cx, cz, rotY, sx, sz);
        const h = groundY(wx, wz);
        if (h < minG) minG = h;
        if (h > maxG) maxG = h;
      }
    }
    const [fx, fz] = localToWorldXZ(cx, cz, rotY, 0, frontLz);
    const frontG = groundY(fx, fz);
    return {
      baseY,
      minRel: minG - baseY,
      maxRel: maxG - baseY,
      frontRel: frontG - baseY,
    };
  }

  // Procedural village textures & shared materials
  const vTex = createVillageTextures(T, 8);

  const M = {
    plaster: makeToon(0xfbf6ec, { map: vTex.plasterMap }),
    cedarDark: makeToon(0x684049, {
      map: tex && tex.plankMap ? tex.plankMap : null,
      bumpMap: tex && tex.plankBump ? tex.plankBump : null,
      bumpScale: 0.12,
    }),
    cedarWarm: makeToon(0xba7954, {
      map: tex && tex.plankMap ? tex.plankMap : null,
      bumpMap: tex && tex.plankBump ? tex.plankBump : null,
      bumpScale: 0.12,
    }),
    bamboo: makeToon(0x88a85c),
    straw: makeToon(0xe2c47e),
    stone: makeToon(0xc4c9d8, {
      map: tex && tex.stoneMap ? tex.stoneMap : null,
      bumpMap: tex && tex.stoneBump ? tex.stoneBump : null,
      bumpScale: 0.15,
    }),
    darkStone: makeToon(0x6d7288, {
      map: tex && tex.stoneMap ? tex.stoneMap : null,
      bumpMap: tex && tex.stoneBump ? tex.stoneBump : null,
      bumpScale: 0.16,
    }),
    mossStone: makeToon(0x849e80, {
      map: tex && tex.stoneMap ? tex.stoneMap : null,
      bumpMap: tex && tex.stoneBump ? tex.stoneBump : null,
      bumpScale: 0.16,
    }),
    cobbleWarm: makeToon(0xd4cfc8, {
      map: tex && tex.stoneMap ? tex.stoneMap : null,
      bumpMap: tex && tex.stoneBump ? tex.stoneBump : null,
      bumpScale: 0.10,
    }),
    celadon: makeToon(0x63889f),
    clay: makeToon(0xba6160),
    garden: trackMat(new T.MeshToonMaterial({vertexColors:true, side:T.DoubleSide, gradientMap:toonGrad})),
    roofSlate: makeToon(0x465e81, {
      map: tex && tex.roofTileMap ? tex.roofTileMap : null,
      bumpMap: tex && tex.roofTileBump ? tex.roofTileBump : null,
      bumpScale: 0.14,
    }),
    roofCrimson: makeToon(0x963d53, {
      map: tex && tex.roofTileMap ? tex.roofTileMap : null,
      bumpMap: tex && tex.roofTileBump ? tex.roofTileBump : null,
      bumpScale: 0.14,
    }),
    vermilion: makeToon(0xd93642),
    crimsonCloth: makeToon(0xc9283b, { side: T.DoubleSide }),
    whiteRib: makeToon(0xfef8ec),
    iron: makeToon(0x3e4354, { emissive: 0x10131c, emissiveIntensity: 0.15 }),
    steelBlade: makeToon(0xe8f2ff, { emissive: 0x3b5878, emissiveIntensity: 0.25 }),
    gold: makeToon(0xffd778, { emissive: 0x6b480a, emissiveIntensity: 0.30 }),
    copper: makeToon(0xc87344),
    waterWell: trackMat(new T.MeshBasicMaterial({ color: 0x4cc9f0, transparent: true, opacity: 0.85 })),
    forgeCoal: trackMat(new T.MeshBasicMaterial({ color: 0xff4d14 })),
    forgeHotMetal: trackMat(new T.MeshBasicMaterial({ color: 0xff9a28 })),
    flameOuter: trackMat(new T.MeshBasicMaterial({ color: 0xd93b14, transparent: true, opacity: 0.90, depthWrite: false })),
    flameCore: trackMat(new T.MeshBasicMaterial({ color: 0xffc648, transparent: true, opacity: 0.95, depthWrite: false })),
    shojiWindow: trackMat(new T.MeshToonMaterial({
      color: 0xffffff,
      map: vTex.shojiMap,
      emissive: new T.Color(0xffb852),
      emissiveMap: vTex.shojiMap,
      emissiveIntensity: 0.16,
      gradientMap: toonGrad,
    })),
    chochinBulb: trackMat(new T.MeshBasicMaterial({
      color: 0xffe4a8,
      map: vTex.chochinMap,
    })),
    wardBulb: trackMat(new T.MeshBasicMaterial({ color: 0xc28cff })),
    potionEmerald: makeToon(0x52ffad, { emissive: 0x18c978, emissiveIntensity: 0.85 }),
    potionSakura: makeToon(0xff85c0, { emissive: 0xe63e8c, emissiveIntensity: 0.85 }),
    potionStar: makeToon(0xffe066, { emissive: 0xd99b16, emissiveIntensity: 0.85 }),
    potionAzure: makeToon(0x66e8ff, { emissive: 0x1ea8e8, emissiveIntensity: 0.85 }),
    glassJar: trackMat(new T.MeshBasicMaterial({ color: 0xdff8ff, transparent: true, opacity: 0.46 })),
    dangoPink: makeToon(0xffa6c9),
    dangoWhite: makeToon(0xfffaf0),
    dangoGreen: makeToon(0x88cf76),
    leafGreen: makeToon(0x56ad5e),
    flowerCoral: makeToon(0xff7aa8),
    flowerGold: makeToon(0xffe066),
    flowerHydrangea: makeToon(0x8eb8ff),
    norenAtlas: makeToon(0xffffff, { map: vTex.norenAtlas, side: T.DoubleSide }),
    norenForge: 'norenForge',
    norenSakura: 'norenSakura',
    norenAlchemy: 'norenAlchemy',
    norenIndigo: 'norenIndigo',
    norenMatcha: 'norenMatcha',
    norenAmber: 'norenAmber',
    norenElder: 'norenElder',
    // Interior Ghibli-Anime Palette
    tatami: makeToon(0xffffff, { map: vTex.tatamiMap }),
    interiorArt: makeToon(0xffffff, { map: vTex.interiorArtMap, side: T.DoubleSide }),
    tatamiBorder: makeToon(0x273b34),
    lacquerWood: makeToon(0x633928, {
      map: tex && tex.plankMap ? tex.plankMap : null,
      bumpMap: tex && tex.plankBump ? tex.plankBump : null,
      bumpScale: 0.10,
    }),
    lacquerRed: makeToon(0xa82830),
    zabutonCrimson: makeToon(0xc43d4f),
    zabutonIndigo: makeToon(0x3a5482),
    zabutonMatcha: makeToon(0x5b8255),
    futonCream: makeToon(0xf7f1e1),
    futonQuilt: makeToon(0xd45a6e),
    futonIndigo: makeToon(0x4a6696),
    ceramicBlue: makeToon(0x4c78a6),
    ceramicCream: makeToon(0xf0e7d4),
    ashGray: makeToon(0x948f88),
    bathWater: makeToon(0x52c8e8),
    lampGlow: trackMat(new T.MeshBasicMaterial({ color: 0xffd98a })),
  };

  // Shared Vertex-Colored Batched Materials (collapse identical-shader materials to 1 draw call!)
  const B_MAT = {
    plank: trackMat(new T.MeshToonMaterial({
      color: 0xffffff,
      vertexColors: true,
      gradientMap: toonGrad,
      map: tex && tex.plankMap ? tex.plankMap : null,
      bumpMap: tex && tex.plankBump ? tex.plankBump : null,
      bumpScale: 0.12,
    })),
    stone: trackMat(new T.MeshToonMaterial({
      color: 0xffffff,
      vertexColors: true,
      gradientMap: toonGrad,
      map: tex && tex.stoneMap ? tex.stoneMap : null,
      bumpMap: tex && tex.stoneBump ? tex.stoneBump : null,
      bumpScale: 0.15,
    })),
    roof: trackMat(new T.MeshToonMaterial({
      color: 0xffffff,
      vertexColors: true,
      gradientMap: toonGrad,
      map: tex && tex.roofTileMap ? tex.roofTileMap : null,
      bumpMap: tex && tex.roofTileBump ? tex.roofTileBump : null,
      bumpScale: 0.14,
    })),
    solidToon: trackMat(new T.MeshToonMaterial({
      color: 0xffffff,
      vertexColors: true,
      gradientMap: toonGrad,
    })),
    solidToonDS: trackMat(new T.MeshToonMaterial({
      color: 0xffffff,
      vertexColors: true,
      gradientMap: toonGrad,
      side: T.DoubleSide,
    })),
    glowBasic: trackMat(new T.MeshBasicMaterial({
      color: 0xffffff,
      vertexColors: true,
    })),
  };

  // Map individual palette materials into shared vertex-colored batch materials
  const BATCH_REMAP = new Map([
    [M.celadon, {mat:B_MAT.solidToon, color:M.celadon.color}],
    [M.clay, {mat:B_MAT.solidToon, color:M.clay.color}],
    [M.garden, {mat:B_MAT.solidToonDS}],
    [M.cedarDark, { mat: B_MAT.plank, color: M.cedarDark.color }],
    [M.cedarWarm, { mat: B_MAT.plank, color: M.cedarWarm.color }],
    [M.stone, { mat: B_MAT.stone, color: M.stone.color }],
    [M.darkStone, { mat: B_MAT.stone, color: M.darkStone.color }],
    [M.mossStone, { mat: B_MAT.stone, color: M.mossStone.color }],
    [M.roofSlate, { mat: B_MAT.roof, color: M.roofSlate.color }],
    [M.roofCrimson, { mat: B_MAT.roof, color: M.roofCrimson.color }],
    [M.bamboo, { mat: B_MAT.solidToon, color: M.bamboo.color }],
    [M.straw, { mat: B_MAT.solidToon, color: M.straw.color }],
    [M.vermilion, { mat: B_MAT.solidToon, color: M.vermilion.color }],
    [M.whiteRib, { mat: B_MAT.solidToon, color: M.whiteRib.color }],
    [M.iron, { mat: B_MAT.solidToon, color: M.iron.color }],
    [M.steelBlade, { mat: B_MAT.solidToon, color: M.steelBlade.color }],
    [M.copper, { mat: B_MAT.solidToon, color: M.copper.color }],
    [M.dangoPink, { mat: B_MAT.solidToon, color: M.dangoPink.color }],
    [M.dangoWhite, { mat: B_MAT.solidToon, color: M.dangoWhite.color }],
    [M.dangoGreen, { mat: B_MAT.solidToon, color: M.dangoGreen.color }],
    [M.leafGreen, { mat: B_MAT.solidToon, color: M.leafGreen.color }],
    [M.flowerCoral, { mat: B_MAT.solidToon, color: M.flowerCoral.color }],
    [M.flowerGold, { mat: B_MAT.solidToon, color: M.flowerGold.color }],
    [M.flowerHydrangea, { mat: B_MAT.solidToon, color: M.flowerHydrangea.color }],
    [M.crimsonCloth, { mat: B_MAT.solidToonDS, color: M.crimsonCloth.color }],
    [M.forgeCoal, { mat: B_MAT.glowBasic, color: M.forgeCoal.color }],
    [M.forgeHotMetal, { mat: B_MAT.glowBasic, color: M.forgeHotMetal.color }],
    [M.wardBulb, { mat: B_MAT.glowBasic, color: M.wardBulb.color }],
    [M.potionEmerald, { mat: B_MAT.glowBasic, color: new T.Color(0x52ffad) }],
    [M.potionSakura, { mat: B_MAT.glowBasic, color: new T.Color(0xff85c0) }],
    [M.potionStar, { mat: B_MAT.glowBasic, color: new T.Color(0xffe066) }],
    [M.potionAzure, { mat: B_MAT.glowBasic, color: new T.Color(0x66e8ff) }],
    [M.lampGlow, { mat: B_MAT.glowBasic, color: new T.Color(0xffd98a) }],
    [M.lacquerWood, { mat: B_MAT.plank, color: M.lacquerWood.color }],
    [M.tatamiBorder, { mat: B_MAT.solidToon, color: M.tatamiBorder.color }],
    [M.lacquerRed, { mat: B_MAT.solidToon, color: M.lacquerRed.color }],
    [M.zabutonCrimson, { mat: B_MAT.solidToon, color: M.zabutonCrimson.color }],
    [M.zabutonIndigo, { mat: B_MAT.solidToon, color: M.zabutonIndigo.color }],
    [M.zabutonMatcha, { mat: B_MAT.solidToon, color: M.zabutonMatcha.color }],
    [M.futonCream, { mat: B_MAT.solidToon, color: M.futonCream.color }],
    [M.futonQuilt, { mat: B_MAT.solidToon, color: M.futonQuilt.color }],
    [M.futonIndigo, { mat: B_MAT.solidToon, color: M.futonIndigo.color }],
    [M.ceramicBlue, { mat: B_MAT.solidToon, color: M.ceramicBlue.color }],
    [M.ceramicCream, { mat: B_MAT.solidToon, color: M.ceramicCream.color }],
    [M.ashGray, { mat: B_MAT.solidToon, color: M.ashGray.color }],
    [M.bathWater, { mat: B_MAT.solidToon, color: M.bathWater.color }],
  ]);

  // Animated state registries (collected during build, compiled into instanced/batched renderables)
  const norenEntries = [];
  const lanternEntries = [];
  const garlandEntries = [];
  const forgeFlames = [];
  const outpostFlames = [];
  const glowHalos = [];
  const duskLights = [];
  const enterableHouses = [];
  const slidingDoors = [];
  const hingedDoors = [];
  const interiorStations = [];
  const dynamicBatchGroups = [];
  let rowboatGroup = null;
  let wellBucketGroup = null;
  let forgeFlameGroup = null;
  let watchtowerBellPivot = null;
  let watchtowerBellSwing = 0;

  function registerInteriorStation(houseIdx, cx, cz, baseY, rotY, lx, ly, lz, opts) {
    const [wx, wz] = localToWorldXZ(cx, cz, rotY, lx, lz);
    interiorStations.push({
      houseIdx,
      x: wx,
      y: baseY + ly,
      z: wz,
      radius: Number.isFinite(opts.radius) ? opts.radius : 1.85,
      prompt: opts.prompt,
      toast: opts.toast,
      heal: opts.heal || 0,
      onUse: opts.onUse || null,
    });
  }

  function addSoftHalo(parent, x, y, z, colorHex, baseScale, alwaysOn = false, isOutpost = false) {
    if (!tex || !tex.softGlowSprite) return;
    const sm = trackMat(new T.SpriteMaterial({
      map: tex.softGlowSprite,
      color: colorHex,
      transparent: true,
      opacity: 0.08,
      blending: T.NormalBlending,
      depthWrite: false,
    }));
    const sp = new T.Sprite(sm);
    sp.position.set(x, y, z);
    sp.scale.setScalar(baseScale);
    sp.userData.dynamic = true;
    parent.add(sp);
    glowHalos.push({ sprite: sp, mat: sm, baseScale, ph: glowHalos.length * 1.23, alwaysOn, isOutpost });
  }

  // Shared Reusable Detail Geometries
  const G = {
    unitBox: trackGeo(new T.BoxGeometry(1, 1, 1)),
    postCyl: trackGeo(new T.CylinderGeometry(0.11, 0.125, 1, 8)),
    barrelBody: (() => {
      const g = new T.CylinderGeometry(0.32, 0.30, 0.78, 10, 3);
      const p = g.attributes.position;
      for (let i = 0; i < p.count; i++) {
        const y = p.getY(i);
        const bulge = 1 + (1 - Math.pow(y / 0.39, 2)) * 0.14;
        p.setX(i, p.getX(i) * bulge);
        p.setZ(i, p.getZ(i) * bulge);
      }
      g.computeVertexNormals();
      return trackGeo(g);
    })(),
    barrelHoop: trackGeo(new T.TorusGeometry(0.345, 0.02, 6, 14)),
    riceBale: trackGeo(new T.CylinderGeometry(0.28, 0.28, 0.68, 10)),
    chochinOrb: (() => {
      const g = new T.SphereGeometry(0.22, 10, 8);
      g.scale(0.88, 1.24, 0.88);
      g.computeVertexNormals();
      return trackGeo(g);
    })(),
    chochinCap: trackGeo(new T.CylinderGeometry(0.11, 0.11, 0.06, 8)),
    norenPanel: (() => {
      const g = new T.PlaneGeometry(0.46, 0.72, 1, 3);
      g.translate(0, -0.36, 0);
      return trackGeo(g);
    })(),
    bannerPanel: (() => {
      const g = new T.PlaneGeometry(0.68, 2.35, 2, 6);
      g.translate(0, -1.175, 0);
      return trackGeo(g);
    })(),
    flaskSphere: trackGeo(new T.SphereGeometry(0.12, 9, 7)),
    flaskNeck: trackGeo(new T.CylinderGeometry(0.042, 0.05, 0.11, 7)),
    dangoBall: trackGeo(new T.SphereGeometry(0.042, 7, 6)),
    flowerPuff: trackGeo(new T.DodecahedronGeometry(0.13, 0)),
    cobbleDisc: (() => {
      const g = new T.CylinderGeometry(0.52, 0.58, 0.09, 7);
      return trackGeo(g);
    })(),
    wheelTorus: trackGeo(new T.TorusGeometry(0.46, 0.055, 7, 14)),
    scrollPlane: (() => {
      const g = new T.PlaneGeometry(1, 1);
      const uv = g.attributes.uv;
      for (let i = 0; i < uv.count; i++) uv.setX(i, 0.015 + uv.getX(i) * 0.47);
      return trackGeo(g);
    })(),
    fusumaPlane: (() => {
      const g = new T.PlaneGeometry(1, 1);
      const uv = g.attributes.uv;
      for (let i = 0; i < uv.count; i++) uv.setX(i, 0.515 + uv.getX(i) * 0.47);
      return trackGeo(g);
    })(),
    kettleBody: trackGeo(new T.SphereGeometry(0.18, 9, 7)),
    vaseCyl: trackGeo(new T.CylinderGeometry(0.06, 0.10, 0.28, 8)),
    cupCyl: trackGeo(new T.CylinderGeometry(0.042, 0.034, 0.075, 7)),
  };
  G.barrelHoop.rotateX(Math.PI * 0.5);
  G.riceBale.rotateZ(Math.PI * 0.5);

  /* --------------------------------------------------------------------------
   * REUSABLE SUB-PROP HELPERS (Barrels, Planters, Noren, Hanging Chōchin, Stairs)
   * -------------------------------------------------------------------------- */

  function addBarrel(parent, x, y, z, withWater = false) {
    const bg = new T.Group();
    bg.position.set(x, y, z);
    addMesh(G.barrelBody, M.cedarWarm, 0, 0.39, 0, bg, OUT_FINE, false);
    for (const h of [0.2,0.58]) addMesh(G.barrelHoop, M.iron, 0, h, 0, bg, null, false).rotation.x = Math.PI/2;
    if (withWater) {
      const wm = addMesh(trackGeo(new T.CylinderGeometry(0.28, 0.28, 0.04, 10)), M.waterWell, 0, 0.73, 0, bg, null, false);
      wm.receiveShadow = false;
    }
    parent.add(bg);
    return bg;
  }

  function addFlowerPlanter(parent, x, y, z, rotY, flowerMat) {
    const pg = new T.Group();
    pg.position.set(x, y, z);
    pg.rotation.y = rotY;
    const box = addMesh(G.unitBox, M.cedarWarm, 0, 0.18, 0, pg, OUT_FINE, false);
    box.scale.set(1.15, 0.34, 0.42);
    addIntBox(pg,M.cedarDark,0,0.33,0,1.2,0.07,0.46);
    for (const x of [-0.46,0.46]) addIntBox(pg,M.copper,x,0.18,0,0.065,0.36,0.44);
    craft.garden(pg,0,0,1.04,0.3,()=>0.35,flowerMat.color.getHex(),30);
    parent.add(pg);
  }

  function registerSwayingCloth(parent, x, y, z, geo, tileKey, ph, amp, isOutpost = false) {
    const piv = new T.Group();
    piv.position.set(x, y, z);
    piv.userData.dynamic = true;
    parent.add(piv);
    norenEntries.push({
      pivot: piv,
      geo,
      tileKey: typeof tileKey === 'string' ? tileKey : 'norenSakura',
      ph,
      amp,
      isOutpost,
    });
    return piv;
  }

  function addNorenCurtain(parent, x, y, z, panels, norenKey) {
    const rodLen = panels * 0.50 + 0.16;
    const rod = addMesh(G.unitBox, M.bamboo, x, y, z, parent, null, false);
    rod.scale.set(rodLen, 0.045, 0.045);
    for (let i = 0; i < panels; i++) {
      const px = x + (i - (panels - 1) * 0.5) * 0.50;
      registerSwayingCloth(parent, px, y - 0.02, z, G.norenPanel, norenKey, swaySeed(px, z, i), 0.11, false);
    }
  }

  function swaySeed(a, b, c) {
    return (a * 0.73 + b * 1.19 + c * 0.91) % (Math.PI * 2);
  }

  function addHangingChochin(parent, x, y, z, withHalo = true, dynamicParentInfo = null) {
    const piv = new T.Group();
    piv.position.set(x, y, z);
    piv.userData.dynamic = true;
    parent.add(piv);
    if (withHalo) addSoftHalo(parent, x, y - 0.54, z, 0xffc86b, 1.05, false, false);
    lanternEntries.push({
      pivot: piv,
      parent,
      lx: x,
      ly: y,
      lz: z,
      ph: swaySeed(x, y, z),
      dynamicParentInfo,
    });
    return piv;
  }

  function addGroundedStairs(parent, x, topY, startZ, stepW, frontRelY, stepMat) {
    const drop = Math.max(0.24, topY - frontRelY);
    const nSteps = clamp(Math.ceil(drop / 0.20), 2, 8);
    const tread = 0.36;
    for (let i = 0; i < nSteps; i++) {
      const stepTop = topY - ((i + 0.5) / nSteps) * drop;
      const bottomY = Math.min(frontRelY - 1.25, stepTop - 0.6);
      const h = stepTop - bottomY;
      const st = addMesh(G.unitBox, stepMat, x, bottomY + h * 0.5, startZ + i * tread, parent, OUT_FINE);
      st.scale.set(stepW, h, tread + 0.06);
    }
    return {
      startZ,
      endZ: startZ + (nSteps - 1) * tread + tread * 0.5 + 0.03,
      nSteps,
      topY,
      frontRelY,
    };
  }

  /* --------------------------------------------------------------------------
   * REUSABLE ANIME-GHIBLI INTERIOR FURNITURE BUILDERS (Zero extra shaders!)
   * -------------------------------------------------------------------------- */
  function addIntBox(parent, mat, x, y, z, sx, sy, sz, rotY = 0) {
    const m = addMesh(G.unitBox, mat, x, y, z, parent, null, false);
    m.scale.set(sx, sy, sz);
    if (rotY) m.rotation.y = rotY;
    return m;
  }

  function addTatamiFloor(parent, x0, x1, z0, z1, y) {
    const tw = Math.max(0.2, x1 - x0);
    const td = Math.max(0.2, z1 - z0);
    const cx = (x0 + x1) * 0.5;
    const cz = (z0 + z1) * 0.5;
    // Woven tatami slab
    addIntBox(parent, M.tatami, cx, y + 0.02, cz, tw, 0.04, td);
    // Crisp dark forest brocade heri perimeter trim
    const b = 0.06;
    addIntBox(parent, M.tatamiBorder, cx, y + 0.024, z0 + b * 0.5, tw, 0.042, b);
    addIntBox(parent, M.tatamiBorder, cx, y + 0.024, z1 - b * 0.5, tw, 0.042, b);
    addIntBox(parent, M.tatamiBorder, x0 + b * 0.5, y + 0.024, cz, b, 0.042, td);
    addIntBox(parent, M.tatamiBorder, x1 - b * 0.5, y + 0.024, cz, b, 0.042, td);
  }

  function addZabuton(parent, x, y, z, mat, rotY = 0) {
    const g = new T.Group();
    g.position.set(x, y, z);
    g.rotation.y = rotY;
    addIntBox(g, mat, 0, 0.042, 0, 0.54, 0.084, 0.54);
    addIntBox(g, M.futonCream, 0, 0.086, 0, 0.14, 0.015, 0.14);
    parent.add(g);
  }

  function addChabudaiSet(parent, x, y, z, cushionMat, rotY = 0) {
    const g = new T.Group();
    g.position.set(x, y, z);
    g.rotation.y = rotY;
    // Low lacquered table top & 4 slender legs
    addIntBox(g, M.lacquerWood, 0, 0.34, 0, 1.12, 0.055, 0.76);
    for (const lx of [-0.46, 0.46]) {
      for (const lz of [-0.28, 0.28]) {
        addIntBox(g, M.cedarDark, lx, 0.16, lz, 0.065, 0.32, 0.065);
      }
    }
    // Lacquer tea tray, teapot, 2 teacups & sweet dango plate
    addIntBox(g, M.lacquerRed, 0.14, 0.382, 0, 0.48, 0.024, 0.34);
    const pot = addMesh(G.kettleBody, M.ceramicBlue, 0.04, 0.46, -0.04, g, null, false);
    pot.scale.set(0.55, 0.45, 0.55);
    addMesh(G.cupCyl, M.ceramicCream, 0.22, 0.43, -0.06, g, null, false);
    addMesh(G.cupCyl, M.ceramicCream, 0.26, 0.43, 0.08, g, null, false);
    // Plate with colorful wagashi/dango
    addIntBox(g, M.ceramicCream, -0.28, 0.382, 0.06, 0.26, 0.022, 0.22);
    addMesh(G.dangoBall, M.dangoPink, -0.34, 0.42, 0.06, g, null, false);
    addMesh(G.dangoBall, M.dangoWhite, -0.28, 0.42, 0.06, g, null, false);
    addMesh(G.dangoBall, M.dangoGreen, -0.22, 0.42, 0.06, g, null, false);
    // 3 plump zabuton cushions around the chabudai
    addZabuton(g, 0, 0, 0.68, cushionMat, 0.06);
    addZabuton(g, -0.82, 0, 0, cushionMat, 0.12);
    addZabuton(g, 0, 0, -0.68, cushionMat, -0.08);
    parent.add(g);
  }

  function addIroriHearth(parent, x, y, z) {
    const g = new T.Group();
    g.position.set(x, y, z);
    // Dark cedar sunken hearth border frame
    const fr = 1.06, th = 0.12, bh = 0.09;
    addIntBox(g, M.cedarDark, 0, bh * 0.5, fr * 0.5, fr + th, bh, th);
    addIntBox(g, M.cedarDark, 0, bh * 0.5, -fr * 0.5, fr + th, bh, th);
    addIntBox(g, M.cedarDark, fr * 0.5, bh * 0.5, 0, th, bh, fr);
    addIntBox(g, M.cedarDark, -fr * 0.5, bh * 0.5, 0, th, bh, fr);
    // Grey ash bed + glowing charcoal embers + crossed wood logs
    addIntBox(g, M.ashGray, 0, 0.032, 0, fr - 0.08, 0.05, fr - 0.08);
    addIntBox(g, M.forgeCoal, 0, 0.072, 0, 0.34, 0.045, 0.34, 0.45);
    addIntBox(g, M.forgeHotMetal, 0, 0.092, 0, 0.20, 0.038, 0.20, 0.2);
    addIntBox(g, M.cedarDark, 0, 0.09, 0, 0.46, 0.055, 0.06, 0.55);
    addIntBox(g, M.cedarDark, 0, 0.095, 0, 0.46, 0.055, 0.06, -0.62);
    // Arched iron hearth rack + suspended cast-iron tetsubin kettle (clean in roof cutaway!)
    addIntBox(g, M.iron, -0.36, 0.54, 0, 0.04, 0.98, 0.04);
    addIntBox(g, M.iron, 0.36, 0.54, 0, 0.04, 0.98, 0.04);
    addIntBox(g, M.iron, 0, 1.02, 0, 0.78, 0.045, 0.045);
    addIntBox(g, M.bamboo, 0, 0.72, 0, 0.042, 0.60, 0.042);
    // Little wooden fish counterbalance (yokogi) on jizaikagi rod
    addIntBox(g, M.cedarWarm, 0.07, 0.78, 0, 0.16, 0.065, 0.035, 0.18);
    const kettle = addMesh(G.kettleBody, M.iron, 0, 0.34, 0, g, null, false);
    kettle.scale.set(1.05, 0.85, 1.05);
    // Subtle hearth glow halo (parented directly to interiorGroup so it distance-culls cleanly!)
    addSoftHalo(parent, x, y + 0.26, z, 0xff9a44, 0.92, true, false);
    parent.add(g);
  }

  function addTokonomaAlcove(parent, x, y, z, rotY = 0) {
    const g = new T.Group();
    g.position.set(x, y, z);
    g.rotation.y = rotY;
    // Raised lacquered dais + warm tokobashira pillar
    addIntBox(g, M.lacquerWood, 0, 0.055, 0, 1.56, 0.11, 0.56);
    addIntBox(g, M.cedarDark, -0.76, 1.24, 0.22, 0.10, 2.46, 0.10);
    addIntBox(g, M.cedarDark, 0.76, 1.24, 0.22, 0.10, 2.46, 0.10);
    // Hanging Kakejiku scroll with wooden roller rods
    const scr = addMesh(G.scrollPlane, M.interiorArt, -0.14, 1.48, -0.22, g, null, false);
    scr.scale.set(0.68, 1.32, 1);
    addIntBox(g, M.cedarDark, -0.14, 2.15, -0.21, 0.74, 0.04, 0.04);
    addIntBox(g, M.cedarDark, -0.14, 0.81, -0.21, 0.76, 0.045, 0.045);
    // Ikebana ceramic flower vase with sakura blossoms
    addMesh(G.vaseCyl, M.ceramicBlue, 0.44, 0.25, 0.02, g, null, false);
    addIntBox(g, M.cedarDark, 0.46, 0.52, 0.02, 0.032, 0.36, 0.032, 0.22);
    addMesh(G.flowerPuff, M.flowerCoral, 0.50, 0.66, 0.04, g, null, false);
    addMesh(G.flowerPuff, M.flowerCoral, 0.38, 0.58, -0.02, g, null, false);
    addMesh(G.flowerPuff, M.leafGreen, 0.44, 0.48, 0.05, g, null, false);
    // Small bronze incense censer
    addIntBox(g, M.copper, -0.46, 0.17, 0.08, 0.14, 0.11, 0.14);
    parent.add(g);
  }

  function addAndonLamp(parent, x, y, z) {
    const g = new T.Group();
    g.position.set(x, y, z);
    // Dark cedar base tray & 4 corner posts
    addIntBox(g, M.cedarDark, 0, 0.03, 0, 0.34, 0.06, 0.34);
    for (const lx of [-0.14, 0.14]) {
      for (const lz of [-0.14, 0.14]) {
        addIntBox(g, M.cedarDark, lx, 0.36, lz, 0.032, 0.66, 0.032);
      }
    }
    addIntBox(g, M.cedarDark, 0, 0.69, 0, 0.34, 0.035, 0.34);
    // Glowing shoji rice-paper shade (brightens warmly at dusk/night via M.shojiWindow!)
    addIntBox(g, M.shojiWindow, 0, 0.38, 0, 0.25, 0.52, 0.25);
    // Warm candle glow core
    addIntBox(g, M.lampGlow, 0, 0.36, 0, 0.10, 0.16, 0.10);
    parent.add(g);
  }

  function addTansuChest(parent, x, y, z, rotY = 0) {
    const g = new T.Group();
    g.position.set(x, y, z);
    g.rotation.y = rotY;
    addIntBox(g, M.lacquerWood, 0, 0.52, 0, 1.08, 1.02, 0.46);
    // Drawer seam lines & iron drawer pulls
    for (const dy of [0.22, 0.52, 0.82]) {
      addIntBox(g, M.cedarDark, 0, dy + 0.13, 0.235, 1.04, 0.025, 0.015);
      addIntBox(g, M.iron, -0.26, dy, 0.24, 0.10, 0.035, 0.025);
      addIntBox(g, M.iron, 0.26, dy, 0.24, 0.10, 0.035, 0.025);
    }
    // Folded kimono cloth & ceramic jar on top
    addIntBox(g, M.zabutonIndigo, -0.24, 1.07, 0, 0.42, 0.08, 0.32);
    addIntBox(g, M.futonCream, -0.24, 1.13, 0, 0.36, 0.05, 0.28);
    addMesh(G.vaseCyl, M.ceramicCream, 0.30, 1.16, 0, g, null, false);
    parent.add(g);
  }

  function addFutonSet(parent, x, y, z, rotY = 0, quiltMat = M.futonQuilt) {
    const g = new T.Group();
    g.position.set(x, y, z);
    g.rotation.y = rotY;
    // Soft mattress pad (shikibuton)
    addIntBox(g, M.futonCream, 0, 0.04, 0, 0.92, 0.08, 1.72);
    // Plump quilt blanket (kakebuton) with turned-back cream collar
    addIntBox(g, quiltMat, 0, 0.105, 0.18, 0.96, 0.10, 1.24);
    addIntBox(g, M.futonCream, 0, 0.135, -0.34, 0.94, 0.06, 0.22);
    // Buckwheat pillow (makura)
    addIntBox(g, M.ceramicCream, 0, 0.11, -0.66, 0.36, 0.10, 0.20);
    parent.add(g);
  }

  function addPotteryShelf(parent, x, y, z, rotY = 0) {
    const g = new T.Group();
    g.position.set(x, y, z);
    g.rotation.y = rotY;
    // Open 3-tier dark cedar shelving unit
    addIntBox(g, M.cedarDark, -0.52, 0.72, 0, 0.05, 1.44, 0.36);
    addIntBox(g, M.cedarDark, 0.52, 0.72, 0, 0.05, 1.44, 0.36);
    for (const sy of [0.10, 0.55, 1.00, 1.42]) {
      addIntBox(g, M.cedarWarm, 0, sy, 0, 1.06, 0.045, 0.36);
    }
    // Ceramic vases, tea caddies & parchment scrolls
    addMesh(G.vaseCyl, M.ceramicBlue, -0.30, 0.71, 0, g, null, false);
    addMesh(G.vaseCyl, M.ceramicCream, 0.02, 0.71, 0.02, g, null, false);
    addIntBox(g, M.lacquerRed, 0.30, 0.66, 0, 0.16, 0.18, 0.16);
    addMesh(G.vaseCyl, M.dangoGreen, -0.24, 1.16, 0, g, null, false);
    addIntBox(g, M.futonCream, 0.18, 1.07, 0.04, 0.36, 0.06, 0.08);
    addIntBox(g, M.futonCream, 0.18, 1.07, -0.06, 0.36, 0.06, 0.08);
    addIntBox(g, M.ceramicBlue, -0.18, 0.22, 0, 0.24, 0.20, 0.24);
    addIntBox(g, M.lacquerWood, 0.22, 0.22, 0, 0.30, 0.20, 0.24);
    parent.add(g);
  }

  function addFusumaDivider(parent, x, y, z, width, height, rotY = 0) {
    const g = new T.Group();
    g.position.set(x, y, z);
    g.rotation.y = rotY;
    // Cedar outer frame + painted golden cloud & pine fusuma panel
    addIntBox(g, M.cedarDark, 0, height * 0.5, 0, width + 0.06, height + 0.04, 0.055);
    const p1 = addMesh(G.fusumaPlane, M.interiorArt, 0, height * 0.5, 0.032, g, null, false);
    p1.scale.set(width - 0.04, height - 0.06, 1);
    const p2 = addMesh(G.fusumaPlane, M.interiorArt, 0, height * 0.5, -0.032, g, null, false);
    p2.scale.set(width - 0.04, height - 0.06, 1);
    parent.add(g);
  }

  function addHakoKaidanStairs(parent, x0, x1, zCenter, stairW, y1F, y2F) {
    const nSteps = 11;
    const run = x1 - x0;
    const rise = y2F - y1F;
    const stepD = run / nSteps;
    const stepH = rise / nSteps;
    for (let i = 0; i < nSteps; i++) {
      const sx = x0 + (i + 0.5) * stepD;
      const topY = y1F + (i + 1) * stepH;
      const h = topY - y1F;
      // Solid cedar step-cabinet block (hako-kaidan)
      addIntBox(parent, M.cedarDark, sx, y1F + h * 0.5, zCenter, stepD + 0.02, h, stairW);
      // Warm cedar tread cap on top of each step
      addIntBox(parent, M.cedarWarm, sx, topY - 0.02, zCenter, stepD + 0.04, 0.045, stairW + 0.03);
      // Cabinet drawer fronts & iron pulls on the room-facing (+Z) side of taller steps
      if (i >= 3 && i % 2 === 1) {
        addIntBox(parent, M.lacquerWood, sx, y1F + h * 0.42, zCenter + stairW * 0.5 + 0.015, stepD * 1.4, Math.min(0.42, h * 0.45), 0.03);
        addIntBox(parent, M.iron, sx, y1F + h * 0.42, zCenter + stairW * 0.5 + 0.035, 0.08, 0.03, 0.02);
      }
    }
    // Sloped cedar handrail along room-facing (+Z) edge
    const rz = zCenter + stairW * 0.5 - 0.04;
    for (const u of [0.05, 0.5, 0.96]) {
      const px = x0 + run * u;
      const py = y1F + rise * u;
      addIntBox(parent, M.cedarDark, px, py + 0.44, rz, 0.07, 0.88, 0.07);
    }
    const railLen = Math.hypot(run, rise);
    const railAng = Math.atan2(rise, run);
    const rail = addMesh(G.unitBox, M.cedarWarm, (x0 + x1) * 0.5, (y1F + y2F) * 0.5 + 0.84, rz, parent, null, false);
    rail.scale.set(railLen + 0.12, 0.065, 0.07);
    rail.rotation.z = railAng;
  }

  function addByobuScreen(parent, x, y, z, rotY = 0) {
    const g = new T.Group();
    g.position.set(x, y, z);
    g.rotation.y = rotY;
    // 3-panel hinged golden folding screen (Byōbu)
    const panels = [
      { px: -0.92, pz: 0.18, ry: 0.34 },
      { px: 0.0, pz: 0.0, ry: 0.0 },
      { px: 0.92, pz: 0.18, ry: -0.34 },
    ];
    for (const p of panels) {
      addFusumaDivider(g, p.px, 0, p.pz, 0.96, 1.72, p.ry);
    }
    parent.add(g);
  }

  function addKatanaDisplay(parent, x, y, z, rotY = 0) {
    const g = new T.Group();
    g.position.set(x, y, z);
    g.rotation.y = rotY;
    // Lacquered katana-kake stand
    addIntBox(g, M.cedarDark, 0, 0.03, 0, 0.62, 0.06, 0.20);
    addIntBox(g, M.cedarDark, -0.22, 0.24, 0, 0.05, 0.40, 0.08);
    addIntBox(g, M.cedarDark, 0.22, 0.24, 0, 0.05, 0.40, 0.08);
    // Gleaming katana & scabbard
    addIntBox(g, M.steelBlade, 0.06, 0.42, 0, 0.92, 0.035, 0.018, 0.0);
    addIntBox(g, M.gold, -0.26, 0.42, 0, 0.03, 0.09, 0.09);
    addIntBox(g, M.lacquerRed, -0.40, 0.42, 0, 0.26, 0.042, 0.036);
    addIntBox(g, M.lacquerRed, 0.0, 0.26, 0, 0.96, 0.045, 0.042);
    parent.add(g);
  }

  /* --------------------------------------------------------------------------
   * REUSABLE TRADITIONAL JAPANESE HOME-LIVING HELPERS (0 Extra Draw Calls!)
   * -------------------------------------------------------------------------- */

  /**
   * 1. Compact Hinoki Ofuro Bath & Porcelain Washroom Corner (~1.52 x 1.24m)
   *    Local X in [-0.76, +0.76], Local Z in [-0.62, +0.62], walk-in entry at front-left.
   */
  function addJapaneseBathCorner(parent, x, y, z, rotY = 0) {
    const g = new T.Group();
    g.position.set(x, y, z);
    g.rotation.y = rotY;

    // Slatted hinoki wooden duckboard bath mat (sunoko)
    addIntBox(g, M.cedarDark, 0, 0.014, -0.02, 1.46, 0.028, 1.16);
    for (let s = 0; s < 7; s++) {
      addIntBox(g, M.cedarWarm, 0, 0.032, -0.50 + s * 0.16, 1.42, 0.016, 0.11);
    }

    // Compact shoji/cedar privacy half-screens (front-right & left-rear, leaving walk-in entry at front-left!)
    // Front screen covering lx in [-0.14, +0.74]
    addIntBox(g, M.cedarDark, 0.30, 0.78, 0.59, 0.90, 1.56, 0.045);
    addIntBox(g, M.cedarWarm, 0.30, 0.34, 0.59, 0.82, 0.62, 0.052);
    addIntBox(g, M.shojiWindow, 0.30, 1.09, 0.59, 0.80, 0.78, 0.032);
    // Left side privacy screen covering lz in [-0.58, +0.12]
    addIntBox(g, M.cedarDark, -0.73, 0.78, -0.23, 0.045, 1.56, 0.74);
    addIntBox(g, M.cedarWarm, -0.73, 0.34, -0.23, 0.052, 0.62, 0.66);
    addIntBox(g, M.shojiWindow, -0.73, 1.09, -0.23, 0.032, 0.78, 0.64);

    // Hinoki wooden soaking tub (ofuro) in back-right (lx in [-0.12, +0.72], lz in [-0.58, +0.10])
    const tx = 0.30, tz = -0.24;
    addIntBox(g, M.cedarWarm, tx, 0.06, tz, 0.84, 0.08, 0.68);
    addIntBox(g, M.cedarWarm, tx, 0.31, tz - 0.31, 0.84, 0.50, 0.06);
    addIntBox(g, M.cedarWarm, tx, 0.31, tz + 0.31, 0.84, 0.50, 0.06);
    addIntBox(g, M.cedarWarm, tx - 0.39, 0.31, tz, 0.06, 0.50, 0.58);
    addIntBox(g, M.cedarWarm, tx + 0.39, 0.31, tz, 0.06, 0.50, 0.58);
    // Beveled hinoki rim & decorative copper bands
    addIntBox(g, M.cedarDark, tx, 0.22, tz + 0.345, 0.85, 0.028, 0.014);
    addIntBox(g, M.copper, tx, 0.42, tz + 0.345, 0.85, 0.025, 0.014);
    addIntBox(g, M.copper, tx - 0.425, 0.42, tz, 0.014, 0.025, 0.68);
    // Glowing aqua bathwater surface inside ofuro
    addIntBox(g, M.bathWater, tx, 0.46, tz, 0.72, 0.03, 0.56);
    // Folded white bath towel draped neatly on front rim of tub
    addIntBox(g, M.futonCream, tx + 0.16, 0.58, tz + 0.31, 0.26, 0.055, 0.14);
    addIntBox(g, M.ceramicBlue, tx + 0.16, 0.61, tz + 0.31, 0.26, 0.014, 0.035);

    // Small cedar bath stool & wooden bath bucket (oke) beside tub
    addIntBox(g, M.cedarWarm, -0.02, 0.22, 0.24, 0.26, 0.045, 0.18);
    addIntBox(g, M.cedarDark, -0.11, 0.11, 0.24, 0.04, 0.20, 0.16);
    addIntBox(g, M.cedarDark, 0.07, 0.11, 0.24, 0.04, 0.20, 0.16);
    const oke = addMesh(G.vaseCyl, M.cedarWarm, -0.02, 0.31, 0.24, g, null, false);
    oke.scale.set(1.35, 0.52, 1.35);
    addIntBox(g, M.bathWater, -0.02, 0.37, 0.24, 0.14, 0.02, 0.14);

    // Ceramic washbasin (senmendai) on cedar stand with bamboo spout & reflective mirror (front-right)
    const sx = 0.48, sz = 0.35;
    addIntBox(g, M.cedarDark, sx, 0.34, sz, 0.42, 0.64, 0.28);
    addIntBox(g, M.cedarWarm, sx, 0.67, sz, 0.46, 0.04, 0.32);
    // Porcelain basin + water + curved bamboo spout
    addIntBox(g, M.ceramicCream, sx, 0.74, sz, 0.30, 0.12, 0.22);
    addIntBox(g, M.bathWater, sx, 0.79, sz, 0.22, 0.025, 0.15);
    addIntBox(g, M.bamboo, sx + 0.15, 0.84, sz, 0.035, 0.24, 0.035);
    addIntBox(g, M.bamboo, sx + 0.09, 0.94, sz, 0.13, 0.032, 0.032);
    // Reflective framed mirror above washbasin (against right wall face)
    addIntBox(g, M.cedarDark, 0.71, 1.24, sz, 0.04, 0.48, 0.36);
    addIntBox(g, M.steelBlade, 0.685, 1.24, sz, 0.018, 0.40, 0.28);

    // Tucked porcelain washroom fixture (toilet) in back-left behind compact cedar half-divider
    addIntBox(g, M.cedarDark, -0.20, 0.54, -0.34, 0.04, 1.04, 0.46);
    addIntBox(g, M.ceramicCream, -0.47, 0.16, -0.36, 0.24, 0.28, 0.30);
    addIntBox(g, M.ceramicCream, -0.47, 0.33, -0.34, 0.30, 0.08, 0.34);
    addIntBox(g, M.futonCream, -0.47, 0.385, -0.34, 0.27, 0.03, 0.30);
    addIntBox(g, M.ceramicCream, -0.47, 0.56, -0.51, 0.30, 0.42, 0.14);
    addIntBox(g, M.copper, -0.31, 0.68, -0.51, 0.05, 0.025, 0.03);
    // Mini paper roll on divider
    addIntBox(g, M.futonCream, -0.25, 0.52, -0.24, 0.07, 0.08, 0.09);

    parent.add(g);
  }

  /**
   * 2. Traditional Kamado Clay Hearth Stove & Cedar Prep Kitchenette (~1.62 x 0.70m)
   *    Local X in [-0.81, +0.81], Local Z in [-0.35, +0.35], back at -Z, front faces +Z.
   */
  function addJapaneseKitchenette(parent, x, y, z, rotY = 0) {
    const g = new T.Group();
    g.position.set(x, y, z);
    g.rotation.y = rotY;

    // Left half: Clay/plaster kamado hearth stove (lx in [-0.79, -0.02])
    const kx = -0.40;
    addIntBox(g, M.ceramicCream, kx, 0.33, -0.02, 0.76, 0.66, 0.58);
    addIntBox(g, M.ashGray, kx, 0.68, -0.02, 0.78, 0.06, 0.60);
    addIntBox(g, M.ashGray, kx, 0.90, -0.24, 0.76, 0.40, 0.14);
    // Twin firebox openings with glowing orange ember beds
    for (const fx of [-0.58, -0.22]) {
      addIntBox(g, M.iron, fx, 0.22, 0.275, 0.22, 0.26, 0.04);
      addIntBox(g, M.forgeCoal, fx, 0.16, 0.26, 0.16, 0.10, 0.12);
      addIntBox(g, M.forgeHotMetal, fx, 0.18, 0.28, 0.10, 0.06, 0.06);
      // Iron hagama rice pot recessed into stove top + beveled wooden lid (kibuta)
      const pot = addMesh(G.kettleBody, M.iron, fx, 0.74, 0.02, g, null, false);
      pot.scale.set(0.86, 0.62, 0.86);
      addIntBox(g, M.cedarWarm, fx, 0.86, 0.02, 0.24, 0.032, 0.24);
      addIntBox(g, M.cedarDark, fx, 0.89, 0.02, 0.16, 0.032, 0.04);
    }

    // Right half: Cedar prep counter (lx in [+0.02, +0.80])
    const cx = 0.41;
    addIntBox(g, M.cedarDark, cx, 0.36, -0.02, 0.76, 0.70, 0.54);
    addIntBox(g, M.cedarWarm, cx, 0.73, -0.02, 0.79, 0.05, 0.58);
    // Lower cabinet drawer/slat accents
    addIntBox(g, M.cedarWarm, cx - 0.18, 0.48, 0.255, 0.32, 0.18, 0.02);
    addIntBox(g, M.cedarWarm, cx + 0.18, 0.48, 0.255, 0.32, 0.18, 0.02);
    addIntBox(g, M.iron, cx - 0.18, 0.48, 0.27, 0.08, 0.025, 0.02);
    addIntBox(g, M.iron, cx + 0.18, 0.48, 0.27, 0.08, 0.025, 0.02);
    // Wooden chopping block (manaita) & steel kitchen knife
    addIntBox(g, M.straw, cx - 0.14, 0.775, 0.04, 0.32, 0.035, 0.22);
    addIntBox(g, M.steelBlade, cx - 0.08, 0.80, 0.05, 0.16, 0.015, 0.045, 0.35);
    addIntBox(g, M.cedarDark, cx - 0.19, 0.80, 0.02, 0.09, 0.02, 0.028, 0.35);
    // Stacked ceramic bowls
    for (let b = 0; b < 3; b++) {
      addMesh(G.cupCyl, b === 1 ? M.ceramicBlue : M.ceramicCream, cx + 0.14, 0.79 + b * 0.045, 0.10, g, null, false);
    }
    // Blue ceramic water jar (mizugame) with wooden lid
    const jar = addMesh(G.vaseCyl, M.ceramicBlue, cx + 0.24, 0.90, -0.12, g, null, false);
    jar.scale.set(1.45, 1.05, 1.45);
    addIntBox(g, M.cedarWarm, cx + 0.24, 1.06, -0.12, 0.18, 0.028, 0.18);

    // Overhead spice & utensil shelf
    addIntBox(g, M.cedarWarm, 0.02, 1.44, -0.21, 1.48, 0.045, 0.22);
    for (const bx of [-0.58, 0.02, 0.62]) {
      addIntBox(g, M.cedarDark, bx, 1.35, -0.25, 0.045, 0.16, 0.14);
    }
    // Spice jars, lacquer tea caddy & hanging utensils
    addMesh(G.cupCyl, M.ceramicCream, -0.42, 1.50, -0.20, g, null, false);
    addMesh(G.cupCyl, M.lacquerRed, -0.24, 1.50, -0.20, g, null, false);
    addMesh(G.cupCyl, M.ceramicBlue, -0.06, 1.50, -0.20, g, null, false);
    addIntBox(g, M.lacquerWood, 0.24, 1.54, -0.20, 0.24, 0.15, 0.16);
    addMesh(G.cupCyl, M.dangoGreen, 0.52, 1.50, -0.20, g, null, false);
    for (const ux of [0.16, 0.32, 0.48]) {
      addIntBox(g, M.iron, ux, 1.30, -0.14, 0.022, 0.22, 0.022);
    }

    parent.add(g);
  }

  /**
   * 3. Cozy Bedroom Nook: Plump Layered Futon / Low Cedar Platform Bed + Bolster Pillows +
   *    Nightstand with Mini Andon Lamp + Woven Bedside Rug + Kimono Stand (Ikō).
   *    Single footprint: 1.70 x 1.70m | Double footprint: 1.88 x 1.88m.
   */
  function addBedroomNook(parent, x, y, z, rotY = 0, quiltMat = M.futonQuilt, isDouble = false) {
    const g = new T.Group();
    g.position.set(x, y, z);
    g.rotation.y = rotY;

    const rugW = isDouble ? 1.84 : 1.66;
    const rugD = isDouble ? 1.82 : 1.66;
    const bedW = isDouble ? 1.32 : 1.00;
    const bedL = isDouble ? 1.72 : 1.62;
    const bedX = isDouble ? -0.24 : -0.26;
    const sideX = isDouble ? 0.72 : 0.58;

    // Woven bedside rug with brocade border
    addIntBox(g, M.tatamiBorder, 0, 0.008, 0, rugW, 0.016, rugD);
    addIntBox(g, M.straw, 0, 0.012, 0, rugW - 0.10, 0.016, rugD - 0.10);

    // Low cedar platform bedframe + slatted headboard
    addIntBox(g, M.cedarDark, bedX, 0.075, 0, bedW + 0.06, 0.13, bedL + 0.04);
    addIntBox(g, M.cedarWarm, bedX, 0.38, -bedL * 0.5 - 0.02, bedW + 0.08, 0.56, 0.06);
    addIntBox(g, M.cedarDark, bedX, 0.66, -bedL * 0.5 - 0.02, bedW + 0.12, 0.05, 0.08);

    // Plump layered cream mattress (shikibuton)
    addIntBox(g, M.futonCream, bedX, 0.20, 0.01, bedW - 0.02, 0.13, bedL - 0.06);
    // Rich folded quilt blanket (kakebuton) with turned-back cream sheet collar & foot throw
    addIntBox(g, quiltMat, bedX, 0.29, 0.18, bedW + 0.03, 0.11, bedL * 0.66);
    addIntBox(g, M.futonCream, bedX, 0.325, -bedL * 0.16, bedW + 0.01, 0.065, 0.20);
    addIntBox(g, M.lacquerWood, bedX, 0.355, bedL * 0.34, bedW + 0.04, 0.035, 0.26);

    // Plump bolster pillow(s)
    if (isDouble) {
      for (const px of [-0.30, 0.30]) {
        addIntBox(g, M.ceramicCream, bedX + px, 0.32, -bedL * 0.36, 0.44, 0.12, 0.24);
        addIntBox(g, quiltMat, bedX + px, 0.325, -bedL * 0.36, 0.10, 0.125, 0.245);
      }
    } else {
      addIntBox(g, M.ceramicCream, bedX, 0.32, -bedL * 0.36, 0.56, 0.12, 0.24);
      addIntBox(g, quiltMat, bedX, 0.325, -bedL * 0.36, 0.12, 0.125, 0.245);
    }

    // Bedside wooden nightstand + mini warm andon lamp
    const nz = isDouble ? -0.64 : -0.56;
    addIntBox(g, M.lacquerWood, sideX, 0.19, nz, 0.32, 0.36, 0.32);
    addIntBox(g, M.cedarDark, sideX, 0.38, nz, 0.35, 0.03, 0.35);
    addIntBox(g, M.iron, sideX, 0.24, nz + 0.165, 0.08, 0.025, 0.02);
    // Mini bedside andon lamp on nightstand
    addIntBox(g, M.cedarDark, sideX, 0.41, nz, 0.18, 0.03, 0.18);
    addIntBox(g, M.shojiWindow, sideX, 0.55, nz, 0.13, 0.24, 0.13);
    addIntBox(g, M.lampGlow, sideX, 0.54, nz, 0.06, 0.09, 0.06);
    addIntBox(g, M.cedarDark, sideX, 0.68, nz, 0.18, 0.025, 0.18);

    // Traditional wooden Kimono / Clothing Stand (Ikō) draped with colorful garment
    const kx = isDouble ? 0.76 : 0.62;
    const kz = 0.26;
    const kimonoMat = quiltMat === M.futonIndigo ? M.zabutonCrimson : M.zabutonIndigo;
    // Stand feet, twin uprights & crossbar aligned along Z
    for (const dz of [-0.36, 0.36]) {
      addIntBox(g, M.cedarDark, kx, 0.03, kz + dz, 0.24, 0.05, 0.06);
      addIntBox(g, M.cedarDark, kx, 0.64, kz + dz, 0.045, 1.22, 0.045);
    }
    addIntBox(g, M.cedarDark, kx, 1.24, kz, 0.045, 0.045, 0.84);
    addIntBox(g, M.flowerGold, kx, 1.24, kz - 0.43, 0.055, 0.055, 0.04);
    addIntBox(g, M.flowerGold, kx, 1.24, kz + 0.43, 0.055, 0.055, 0.04);
    // Draped kimono sleeves, body & golden obi sash
    addIntBox(g, kimonoMat, kx, 0.84, kz, 0.09, 0.78, 0.42);
    addIntBox(g, kimonoMat, kx, 1.02, kz - 0.28, 0.08, 0.40, 0.18);
    addIntBox(g, kimonoMat, kx, 1.02, kz + 0.28, 0.08, 0.40, 0.18);
    addIntBox(g, M.futonCream, kx, 1.18, kz, 0.10, 0.12, 0.16);
    addIntBox(g, M.flowerGold, kx, 0.82, kz, 0.105, 0.14, 0.43);

    parent.add(g);
  }

  /**
   * 4. Low Lacquered Fuzukue Writing / Study Desk (~0.94 x 0.96m)
   *    Local X in [-0.47, +0.47], Local Z in [-0.46, +0.49], writer sits at +Z facing -Z.
   */
  function addStudyDesk(parent, x, y, z, rotY = 0, cushionMat = M.zabutonIndigo) {
    const g = new T.Group();
    g.position.set(x, y, z);
    g.rotation.y = rotY;

    // Low lacquered writing desk
    const dz = -0.20;
    addIntBox(g, M.lacquerWood, 0, 0.35, dz, 0.92, 0.048, 0.46);
    addIntBox(g, M.cedarDark, -0.45, 0.38, dz, 0.045, 0.05, 0.47);
    addIntBox(g, M.cedarDark, 0.45, 0.38, dz, 0.045, 0.05, 0.47);
    for (const lx of [-0.38, 0.38]) {
      addIntBox(g, M.cedarDark, lx, 0.17, dz, 0.055, 0.34, 0.42);
    }
    // Under-desk drawer
    addIntBox(g, M.lacquerWood, 0, 0.27, dz, 0.66, 0.10, 0.36);
    addIntBox(g, M.iron, 0, 0.27, dz + 0.185, 0.08, 0.025, 0.02);

    // Open calligraphy scroll with wooden rollers & dark ink calligraphy lines
    addIntBox(g, M.futonCream, -0.02, 0.382, dz + 0.02, 0.40, 0.014, 0.26);
    addIntBox(g, M.cedarDark, -0.22, 0.39, dz + 0.02, 0.026, 0.026, 0.29);
    addIntBox(g, M.cedarDark, 0.18, 0.39, dz + 0.02, 0.026, 0.026, 0.29);
    for (const sx of [-0.12, -0.04, 0.05]) {
      addIntBox(g, M.iron, sx, 0.391, dz + 0.02, 0.018, 0.006, 0.18);
    }

    // Black inkstone (suzuri) & miniature wooden brush rack (fudekake)
    addIntBox(g, M.iron, 0.30, 0.39, dz + 0.06, 0.11, 0.032, 0.16);
    addIntBox(g, M.cedarDark, 0.30, 0.49, dz - 0.12, 0.18, 0.022, 0.022);
    addIntBox(g, M.cedarDark, 0.22, 0.43, dz - 0.12, 0.022, 0.12, 0.022);
    addIntBox(g, M.cedarDark, 0.38, 0.43, dz - 0.12, 0.022, 0.12, 0.022);
    for (const bx of [0.27, 0.33]) {
      addIntBox(g, M.bamboo, bx, 0.44, dz - 0.12, 0.016, 0.10, 0.016);
    }

    // Stacked bound Japanese books (wahon)
    addIntBox(g, M.zabutonIndigo, -0.34, 0.39, dz - 0.06, 0.16, 0.032, 0.22);
    addIntBox(g, M.lacquerRed, -0.34, 0.422, dz - 0.05, 0.15, 0.03, 0.21, 0.08);
    addIntBox(g, M.zabutonMatcha, -0.34, 0.452, dz - 0.06, 0.14, 0.028, 0.20, -0.06);

    // Floor zabuton cushion in front of desk
    addZabuton(g, 0, 0, 0.22, cushionMat, 0.04);

    parent.add(g);
  }

  /**
   * 5. Compact Genkan Entryway Shoe Cabinet (Getabako, ~0.96 x 0.36m)
   *    Local X in [-0.48, +0.48], Local Z in [-0.18, +0.18], front faces +Z.
   */
  function addGetabako(parent, x, y, z, rotY = 0) {
    const g = new T.Group();
    g.position.set(x, y, z);
    g.rotation.y = rotY;

    // Outer cedar cabinet body with open lower shoe cubby
    addIntBox(g, M.cedarDark, -0.44, 0.42, 0, 0.05, 0.84, 0.34);
    addIntBox(g, M.cedarDark, 0.44, 0.42, 0, 0.05, 0.84, 0.34);
    addIntBox(g, M.cedarWarm, 0, 0.42, -0.15, 0.88, 0.82, 0.04);
    addIntBox(g, M.cedarWarm, 0, 0.05, 0, 0.88, 0.05, 0.34);
    addIntBox(g, M.cedarWarm, 0, 0.34, 0, 0.88, 0.04, 0.32);
    addIntBox(g, M.lacquerWood, 0, 0.84, 0, 0.94, 0.05, 0.36);
    // Upper sliding wooden slatted doors
    addIntBox(g, M.cedarWarm, -0.21, 0.59, 0.13, 0.40, 0.46, 0.03);
    addIntBox(g, M.cedarWarm, 0.21, 0.59, 0.10, 0.40, 0.46, 0.03);
    addIntBox(g, M.cedarDark, -0.05, 0.59, 0.15, 0.03, 0.10, 0.015);
    addIntBox(g, M.cedarDark, 0.05, 0.59, 0.12, 0.03, 0.10, 0.015);

    // 2 neat pairs of traditional wooden geta sandals on the lower shelf
    const sandalPairs = [
      { cx: -0.22, strap: M.vermilion },
      { cx: 0.20, strap: M.zabutonIndigo },
    ];
    for (const pair of sandalPairs) {
      for (const ox of [-0.065, 0.065]) {
        const sx = pair.cx + ox;
        addIntBox(g, M.cedarWarm, sx, 0.125, 0.02, 0.095, 0.025, 0.22);
        addIntBox(g, M.cedarDark, sx, 0.095, -0.04, 0.09, 0.035, 0.025);
        addIntBox(g, M.cedarDark, sx, 0.095, 0.07, 0.09, 0.035, 0.025);
        addIntBox(g, pair.strap, sx, 0.15, 0.05, 0.075, 0.025, 0.06);
      }
    }

    // Small ceramic flower vase & lacquer key tray on top
    addMesh(G.vaseCyl, M.ceramicBlue, -0.26, 1.00, -0.02, g, null, false);
    addMesh(G.flowerPuff, M.flowerCoral, -0.26, 1.18, -0.02, g, null, false);
    addMesh(G.flowerPuff, M.leafGreen, -0.20, 1.12, 0.02, g, null, false);
    addIntBox(g, M.lacquerRed, 0.22, 0.88, 0.02, 0.28, 0.03, 0.18);

    parent.add(g);
  }

  /**
   * Compact 2-person Tea Nook (for Machiya 2F & Sora's Tea Tasting Nook)
   * Local X in [-0.52, +0.52], Local Z in [-0.88, +0.88].
   */
  function addCompactTeaNook(parent, x, y, z, cushionMatA, cushionMatB, rotY = 0) {
    const g = new T.Group();
    g.position.set(x, y, z);
    g.rotation.y = rotY;
    addIntBox(g, M.lacquerWood, 0, 0.34, 0, 0.92, 0.05, 0.62);
    for (const lx of [-0.38, 0.38]) {
      for (const lz of [-0.23, 0.23]) {
        addIntBox(g, M.cedarDark, lx, 0.16, lz, 0.06, 0.32, 0.06);
      }
    }
    addIntBox(g, M.lacquerRed, 0.14, 0.38, 0, 0.42, 0.022, 0.30);
    const pot = addMesh(G.kettleBody, M.ceramicBlue, 0.06, 0.45, -0.03, g, null, false);
    pot.scale.set(0.52, 0.44, 0.52);
    addMesh(G.cupCyl, M.ceramicCream, 0.22, 0.425, -0.06, g, null, false);
    addMesh(G.cupCyl, M.ceramicCream, 0.26, 0.425, 0.07, g, null, false);
    addIntBox(g, M.ceramicCream, -0.24, 0.38, 0.04, 0.24, 0.02, 0.20);
    addMesh(G.dangoBall, M.dangoPink, -0.30, 0.415, 0.04, g, null, false);
    addMesh(G.dangoBall, M.dangoWhite, -0.24, 0.415, 0.04, g, null, false);
    addMesh(G.dangoBall, M.dangoGreen, -0.18, 0.415, 0.04, g, null, false);
    addZabuton(g, 0, 0, -0.60, cushionMatA, 0.05);
    addZabuton(g, 0, 0, 0.60, cushionMatB || cushionMatA, -0.06);
    parent.add(g);
  }

  /**
   * Unique artisan craft corners differentiating the 3 1-story Minkas (~1.06 x 0.48m)
   * craftIdx: 0 = Weaver's Loom, 1 = Herbalist's Drying Rack, 2 = Woodcarver's Bench
   */
  function addMinkaCraftCorner(parent, x, y, z, rotY, craftIdx) {
    const g = new T.Group();
    g.position.set(x, y, z);
    g.rotation.y = rotY;
    if (craftIdx === 0) {
      // House 0 (Weaver): Traditional wooden weaving loom + colorful fabric bolts
      for (const lx of [-0.42, 0.14]) {
        addIntBox(g, M.cedarDark, lx, 0.56, 0, 0.055, 1.12, 0.055);
        addIntBox(g, M.cedarDark, lx, 0.04, 0, 0.06, 0.07, 0.44);
      }
      addIntBox(g, M.cedarWarm, -0.14, 1.08, 0, 0.62, 0.055, 0.055);
      addIntBox(g, M.cedarWarm, -0.14, 0.54, 0.06, 0.62, 0.05, 0.36);
      // Woven sakura-crimson cloth on loom & shuttle
      addIntBox(g, M.futonQuilt, -0.14, 0.80, 0.02, 0.44, 0.48, 0.025);
      addIntBox(g, M.flowerGold, -0.14, 0.72, 0.04, 0.44, 0.06, 0.028);
      addIntBox(g, M.cedarDark, -0.14, 0.58, 0.14, 0.24, 0.03, 0.04);
      // Stacked colorful fabric bolts beside loom
      addIntBox(g, M.zabutonIndigo, 0.36, 0.11, 0, 0.22, 0.18, 0.38);
      addIntBox(g, M.zabutonCrimson, 0.36, 0.28, -0.02, 0.20, 0.16, 0.34, 0.08);
      addIntBox(g, M.flowerGold, 0.36, 0.43, 0.02, 0.18, 0.14, 0.30, -0.10);
    } else if (craftIdx === 1) {
      // House 1 (Herbalist): Hanging herb drying rack + colorful potion & tea jars
      for (const lx of [-0.44, 0.44]) {
        addIntBox(g, M.cedarDark, lx, 0.72, -0.08, 0.05, 1.44, 0.05);
        addIntBox(g, M.cedarDark, lx, 0.04, 0, 0.06, 0.06, 0.42);
      }
      addIntBox(g, M.bamboo, 0, 1.38, -0.08, 0.94, 0.04, 0.04);
      addIntBox(g, M.cedarWarm, 0, 0.56, 0, 0.94, 0.05, 0.38);
      addIntBox(g, M.cedarWarm, 0, 0.18, 0, 0.90, 0.04, 0.34);
      // Hanging herb bundles
      for (const hx of [-0.30, -0.10, 0.10, 0.30]) {
        addIntBox(g, M.straw, hx, 1.24, -0.08, 0.02, 0.24, 0.02);
        addMesh(G.flowerPuff, hx < 0 ? M.leafGreen : M.flowerCoral, hx, 1.06, -0.08, g, null, false);
      }
      // Glowing elixir/herbal jars & ceramic mortar on shelf
      addMesh(G.flaskSphere, M.potionEmerald, -0.26, 0.68, 0.04, g, null, false);
      addMesh(G.flaskSphere, M.potionStar, -0.04, 0.68, 0.04, g, null, false);
      addMesh(G.flaskSphere, M.potionSakura, 0.18, 0.68, 0.04, g, null, false);
      addMesh(G.vaseCyl, M.ceramicCream, 0.34, 0.72, -0.02, g, null, false);
      addMesh(G.vaseCyl, M.ceramicBlue, -0.22, 0.32, 0.02, g, null, false);
      addMesh(G.vaseCyl, M.dangoGreen, 0.16, 0.32, 0.02, g, null, false);
    } else {
      // House 2 (Woodcarver): Low carving workbench + tools + carved wooden statues
      addIntBox(g, M.cedarWarm, 0, 0.44, 0, 0.98, 0.07, 0.42);
      for (const lx of [-0.42, 0.42]) {
        addIntBox(g, M.cedarDark, lx, 0.22, 0, 0.07, 0.44, 0.38);
      }
      addIntBox(g, M.cedarDark, 0, 0.14, 0, 0.84, 0.04, 0.32);
      // Carved wooden figurines (kokeshi/fox/daruma statues) on bench
      const st1 = addMesh(G.vaseCyl, M.cedarWarm, -0.28, 0.62, -0.04, g, null, false);
      st1.scale.set(0.85, 1.05, 0.85);
      addMesh(G.flowerPuff, M.cedarWarm, -0.28, 0.80, -0.04, g, null, false);
      const st2 = addMesh(G.kettleBody, M.lacquerRed, 0.02, 0.59, -0.02, g, null, false);
      st2.scale.set(0.72, 0.88, 0.72);
      addIntBox(g, M.flowerGold, 0.02, 0.64, 0.08, 0.09, 0.05, 0.03);
      // Unfinished timber block + carving chisels + wood shavings
      addIntBox(g, M.cedarWarm, 0.30, 0.58, -0.02, 0.18, 0.22, 0.16, 0.22);
      addIntBox(g, M.steelBlade, 0.18, 0.49, 0.12, 0.16, 0.018, 0.03, -0.3);
      addIntBox(g, M.straw, 0.32, 0.485, 0.13, 0.22, 0.02, 0.10);
      addIntBox(g, M.cedarWarm, -0.18, 0.22, 0, 0.36, 0.12, 0.22);
    }
    parent.add(g);
  }

  /**
   * 2F Machiya study/art accents differentiating Southwest Machiya (Scholar) vs East Machiya (Painter)
   */
  function addMachiyaStudyAccent(parent, x, y, z, rotY, isPainter) {
    const g = new T.Group();
    g.position.set(x, y, z);
    g.rotation.y = rotY;
    if (!isPainter) {
      // Scholar's miniature bonsai + stacked scroll chest
      addIntBox(g, M.lacquerWood, 0, 0.18, 0, 0.42, 0.36, 0.34);
      addIntBox(g, M.ceramicBlue, 0, 0.41, 0, 0.26, 0.10, 0.20);
      addIntBox(g, M.cedarDark, -0.02, 0.56, 0, 0.045, 0.24, 0.045, 0.25);
      addMesh(G.flowerPuff, M.leafGreen, 0.04, 0.70, 0, g, null, false);
      addMesh(G.flowerPuff, M.leafGreen, -0.08, 0.64, 0.03, g, null, false);
    } else {
      // Sakura painter's wooden easel + miniature painted canvas + pigment jars
      addIntBox(g, M.cedarDark, -0.14, 0.56, 0, 0.04, 1.12, 0.04);
      addIntBox(g, M.cedarDark, 0.14, 0.56, 0, 0.04, 1.12, 0.04);
      addIntBox(g, M.cedarWarm, 0, 0.44, 0.04, 0.42, 0.04, 0.08);
      addIntBox(g, M.futonCream, 0, 0.72, 0.04, 0.38, 0.50, 0.03);
      addIntBox(g, M.flowerCoral, 0, 0.78, 0.06, 0.22, 0.16, 0.015);
      addIntBox(g, M.flowerGold, -0.08, 0.62, 0.06, 0.18, 0.12, 0.015);
      addMesh(G.cupCyl, M.flowerCoral, 0.24, 0.04, 0.08, g, null, false);
      addMesh(G.cupCyl, M.ceramicBlue, 0.24, 0.04, -0.06, g, null, false);
    }
    parent.add(g);
  }

  /* Helper to register an enterable building's physics & cutaway metadata */
  function createHouseRecord(opts) {
    const idx = enterableHouses.length;
    const cosR = Math.cos(opts.rotY);
    const sinR = Math.sin(opts.rotY);
    const rec = {
      idx,
      name: opts.name,
      kind: opts.kind || 'house',
      cx: opts.cx,
      cz: opts.cz,
      baseY: opts.baseY,
      rotY: opts.rotY,
      cosR,
      sinR,
      w: opts.w,
      d: opts.d,
      twoStory: !!opts.twoStory,
      boundR: opts.boundR,
      boundRSq: opts.boundR * opts.boundR,
      floor1Y: opts.floor1Y,
      floor2Y: opts.floor2Y != null ? opts.floor2Y : null,
      ceilingTopY: opts.ceilingTopY,
      insideBounds: opts.insideBounds, // { minX, maxX, minZ, maxZ }
      insideBounds2F: opts.insideBounds2F || null,
      surfaces: opts.surfaces || [],
      colliders: opts.colliders || [],
      extClosedGroup: opts.extClosedGroup || null,
      cutawayGroup: opts.cutawayGroup || null,
      cutWalls: opts.cutWalls || null,       // { F, B, L, R }
      cutWalls2F: opts.cutWalls2F || null,   // { F, B, L, R }
      interior1F: opts.interior1F || null,
      interior2F: opts.interior2F || null,
      doorRef: opts.doorRef || null,
      lastCutMode: -1,
    };
    enterableHouses.push(rec);
    return rec;
  }

  /* --------------------------------------------------------------------------
   * 5A. CHARMING CURVED COBBLESTONE LANES (Slope-Hugging InstancedMesh)
   * -------------------------------------------------------------------------- */
  {
    const cobbleSpecs = [];
    const cobbleRng = makeRng(2026);
    // Central Sanctuary-to-Plaza cobblestone ring stones
    for (let i = 0; i < 34; i++) {
      const a = (i / 34) * Math.PI * 2;
      const rad = 8.4 + Math.sin(a * 3) * 0.45;
      const wx = Math.cos(a) * rad;
      const wz = -2.2 + Math.sin(a) * rad;
      // Leave clean opening around stepping stones & campfire
      if (Math.hypot(wx - 6.5, wz - 4.5) < 3.4) continue;
      cobbleSpecs.push([wx, wz, 0.95 + cobbleRng() * 0.35, cobbleRng() * Math.PI]);
    }
    for (const lane of COBBLESTONE_LANES) {
      for (let i = 0; i < lane.length - 1; i++) {
        const [x0, z0] = lane[i];
        const [x1, z1] = lane[i + 1];
        const segLen = Math.hypot(x1 - x0, z1 - z0);
        const steps = Math.max(2, Math.floor(segLen / 1.35));
        const nx = -(z1 - z0) / (segLen || 1);
        const nz = (x1 - x0) / (segLen || 1);
        for (let s = 0; s < steps; s++) {
          const u = (s + 0.35) / steps;
          const cx = lerp(x0, x1, u);
          const cz = lerp(z0, z1, u);
          for (const side of [-0.52, 0.52]) {
            const jx = cx + nx * side + (cobbleRng() - 0.5) * 0.22;
            const jz = cz + nz * side + (cobbleRng() - 0.5) * 0.22;
            if (heightAt(jx, jz) < WATER_Y + 0.35) continue;
            if (Math.hypot(jx - 6.5, jz - 4.5) < 3.0) continue;
            cobbleSpecs.push([jx, jz, 0.72 + cobbleRng() * 0.38, cobbleRng() * Math.PI * 2]);
          }
        }
      }
    }

    const cobbleIM = new T.InstancedMesh(G.cobbleDisc, M.cobbleWarm, cobbleSpecs.length);
    cobbleIM.receiveShadow = true;
    cobbleIM.castShadow = false;
    const _cm = new T.Matrix4();
    const _cp = new T.Vector3();
    const _cq = new T.Quaternion();
    const _cs = new T.Vector3();
    const _cu = new T.Vector3(0, 1, 0);
    const _cn = new T.Vector3();
    const _cc = new T.Color();
    const _rotY = new T.Quaternion();

    for (let i = 0; i < cobbleSpecs.length; i++) {
      const [wx, wz, sc, ry] = cobbleSpecs[i];
      const wy = groundY(wx, wz) + 0.015;
      const dhx = (groundY(wx + 0.5, wz) - groundY(wx - 0.5, wz));
      const dhz = (groundY(wx, wz + 0.5) - groundY(wx, wz - 0.5));
      _cn.set(-dhx, 1.0, -dhz).normalize();
      _cq.setFromUnitVectors(_cu, _cn);
      _rotY.setFromAxisAngle(_cu, ry);
      _cq.multiply(_rotY);
      _cp.set(wx, wy, wz);
      _cs.set(sc * 1.15, 0.85, sc * 0.92);
      _cm.compose(_cp, _cq, _cs);
      cobbleIM.setMatrixAt(i, _cm);
      _cc.setHex([0xdcd8d0, 0xcac6be, 0xe4dfd6, 0xc5cad8][i % 4]);
      cobbleIM.setColorAt(i, _cc);
    }
    cobbleIM.instanceMatrix.needsUpdate = true;
    if (cobbleIM.instanceColor) cobbleIM.instanceColor.needsUpdate = true;
    cobbleIM.userData.dynamic = true;
    villageGroup.add(cobbleIM);
  }

  /* --------------------------------------------------------------------------
   * 5B. 5 TRADITIONAL JAPANESE-ANIME HOUSES (Enterable Minka & 2-Story Machiya)
   * -------------------------------------------------------------------------- */
  const craft = createVillageCraft({T, M, G, trackGeo, addMesh, box:addIntBox, groundY, rng:makeRng});
  const porchLights = [];
  const dusk = {value:0};
  craft.plaza(villageGroup);
  function buildMinkaHouse(cfg, houseVariantIdx = 0) {
    const { x, z, rotY, w, d, twoStory, roofMat, norenMat, flowerMat, name } = cfg;
    const verandaD = 1.18;
    const fp = sampleFootprint(x, z, rotY, w * 0.5 + 0.3, d * 0.5 + verandaD * 0.6, d * 0.5 + verandaD + 0.35);
    const deckY = Math.max(0.56, fp.maxRel + 0.20);
    const plinthBottom = Math.min(-1.85, fp.minRel - 1.65);
    const plinthH = deckY - plinthBottom;

    const hg = new T.Group();
    hg.position.set(x, fp.baseY, z);
    hg.rotation.y = rotY;

    // 1. Deep Stone Ishigaki Foundation Plinth (never floats on slopes! Static-batched globally)
    const plinth = addMesh(G.unitBox, M.darkStone, 0, plinthBottom + plinthH * 0.5, verandaD * 0.35, hg, OUT_THIN);
    plinth.scale.set(w + 0.45, plinthH, d + verandaD + 0.35);

    // 2. Wooden Engawa Veranda Deck & Grounded Stone Entry Stairs (Static-batched globally)
    const engawa = addMesh(G.unitBox, M.cedarWarm, 0, deckY + 0.07, verandaD * 0.42, hg, OUT_FINE);
    engawa.scale.set(w + 0.32, 0.14, d + verandaD + 0.18);

    const stairW = 1.95;
    const stairInfo = addGroundedStairs(hg, 0, deckY + 0.10, d * 0.5 + verandaD + 0.22, stairW, fp.frontRel, M.stone);

    const wallH1 = 2.85;
    const wallY1 = deckY + 0.14 + wallH1 * 0.5;
    const wallT = 0.18;
    const floor1LocalY = deckY + 0.14;
    const [lampX,lampZ] = localToWorldXZ(x,z,rotY,w*0.34,d*0.5+verandaD-0.06);
    porchLights.push(new T.Vector3(lampX,fp.baseY+deckY+2.14,lampZ));
    const tatami1LocalY = floor1LocalY + 0.04;
    const doorHalfW = 1.00; // 2.00m wide doorway opening
    const doorH = 2.12;
    const doorTopY = floor1LocalY + doorH;

    // Corner cedar posts & veranda front posts (always visible, diorama framing!)
    for (const px of [-w * 0.5, w * 0.5]) {
      for (const pz of [-d * 0.5, d * 0.5]) {
        const post = addMesh(G.unitBox, M.cedarDark, px, wallY1, pz, hg);
        post.scale.set(0.18, wallH1 + 0.06, 0.18);
      }
    }
    for (const px of [-w * 0.48, -w * 0.21, w * 0.21, w * 0.48]) {
      const vp = addMesh(G.postCyl, M.cedarDark, px, wallY1, d * 0.5 + verandaD - 0.12, hg, OUT_FINE);
      vp.scale.set(1, wallH1, 1);
    }

    // Dynamic per-house container groups: closed exterior shell (5 DC outside), cutaway rig (0 DC outside), interiors
    const extClosedGroup = new T.Group();
    extClosedGroup.userData.dynamic = true;
    hg.add(extClosedGroup);

    const cutawayGroup = new T.Group();
    cutawayGroup.userData.dynamic = true;
    cutawayGroup.visible = false;
    hg.add(cutawayGroup);

    const cutWalls = {};
    for (const k of ['F', 'B', 'L', 'R']) {
      const wg = new T.Group();
      wg.userData.dynamic = true;
      cutawayGroup.add(wg);
      cutWalls[k] = wg;
    }

    const cutWalls2F = twoStory ? {} : null;
    if (twoStory) {
      for (const k of ['F', 'B', 'L', 'R']) {
        const wg = new T.Group();
        wg.userData.dynamic = true;
        cutawayGroup.add(wg);
        cutWalls2F[k] = wg;
      }
    }

    const interior1F = new T.Group();
    interior1F.userData.dynamic = true;
    hg.add(interior1F);

    const interior2F = twoStory ? new T.Group() : null;
    if (interior2F) {
      interior2F.userData.dynamic = true;
      interior2F.visible = false;
      hg.add(interior2F);
    }

    // Helper: adds a wall segment into BOTH the outside merged shell AND its individual cutaway wall group
    function addWallDual(sideKey, is2F, fn) {
      fn(extClosedGroup, true);
      const target = is2F ? cutWalls2F[sideKey] : cutWalls[sideKey];
      if (target) fn(target, false);
    }

    // 3. Hollow 1F Walls (4 slabs with doorway cutout on Front wall) + Timber Beams & Shoji Windows
    const sideSegW = w * 0.5 - doorHalfW;
    const frontZ = d * 0.5 - wallT * 0.5;
    const backZ = -d * 0.5 + wallT * 0.5;
    const leftX = -w * 0.5 + wallT * 0.5;
    const rightX = w * 0.5 - wallT * 0.5;

    // Front wall (+Z): left wing, right wing, lintel above door, jambs, split beams, flanking windows
    addWallDual('F', false, (p, isExt) => {
      const out = isExt ? OUT_THIN : null;
      const cs = isExt;
      for (const sx of [-1, 1]) {
        const cxWall = sx * (doorHalfW + sideSegW * 0.5);
        const seg = addMesh(G.unitBox, M.plaster, cxWall, wallY1, frontZ, p, out, cs);
        seg.scale.set(sideSegW, wallH1, wallT);
        // Door jamb post
        const jb = addMesh(G.unitBox, M.cedarDark, sx * (doorHalfW + 0.05), floor1LocalY + doorH * 0.5, frontZ + 0.02, p, null, cs);
        jb.scale.set(0.11, doorH, wallT + 0.05);
        // Split lower & mid horizontal nuki beams flanking doorway
        for (const by of [deckY + 0.22, deckY + 0.84]) {
          const bm = addMesh(G.unitBox, M.cedarDark, cxWall, by, d * 0.5 + 0.02, p, null, cs);
          bm.scale.set(sideSegW + 0.08, 0.11, 0.10);
        }
        // Front flanking shoji windows
        if (w >= 6.0) {
          const fw = addMesh(G.unitBox, M.shojiWindow, sx * (w * 0.34), deckY + 1.48, d * 0.5 + 0.02, p, null, false);
          fw.scale.set(0.95, 1.12, 0.06);
        }
      }
      // Transom lintel plaster above doorway
      const lintelH = Math.max(0.2, wallH1 - doorH);
      const lintel = addMesh(G.unitBox, M.plaster, 0, doorTopY + lintelH * 0.5, frontZ, p, out, cs);
      lintel.scale.set(doorHalfW * 2 + 0.04, lintelH, wallT);
      // Door header beam (kamoi) + top fascia beam + wooden door threshold track (shikii)
      const kamoi = addMesh(G.unitBox, M.cedarDark, 0, doorTopY + 0.04, frontZ + 0.02, p, null, cs);
      kamoi.scale.set(doorHalfW * 2 + 0.22, 0.11, wallT + 0.06);
      const topBm = addMesh(G.unitBox, M.cedarDark, 0, deckY + wallH1 + 0.08, d * 0.5 + 0.02, p, null, cs);
      topBm.scale.set(w + 0.18, 0.12, 0.12);
    });
    // Door threshold runner on floor (stays in global static batch so always grounded)
    const shikii = addMesh(G.unitBox, M.cedarDark, 0, floor1LocalY + 0.015, frontZ + 0.01, hg, null, false);
    shikii.scale.set(doorHalfW * 2 + 0.12, 0.03, wallT + 0.02);

    // Back wall (-Z)
    addWallDual('B', false, (p, isExt) => {
      const out = isExt ? OUT_THIN : null;
      const cs = isExt;
      const bw = addMesh(G.unitBox, M.plaster, 0, wallY1, backZ, p, out, cs);
      bw.scale.set(w, wallH1, wallT);
      const midPost = addMesh(G.unitBox, M.cedarDark, 0, wallY1, -d * 0.5, p, null, cs);
      midPost.scale.set(0.17, wallH1 + 0.06, 0.17);
      for (const by of [deckY + 0.22, deckY + 1.55, deckY + wallH1 + 0.08]) {
        const bmB = addMesh(G.unitBox, M.cedarDark, 0, by, -d * 0.5 - 0.02, p, null, cs);
        bmB.scale.set(w + 0.18, 0.12, 0.12);
      }
    });

    // Left wall (-X) & Right wall (+X) with glowing side shoji lattice windows
    for (const [key, sx, wxPos] of [['L', -1, leftX], ['R', 1, rightX]]) {
      addWallDual(key, false, (p, isExt) => {
        const out = isExt ? OUT_THIN : null;
        const cs = isExt;
        const sideSlab = addMesh(G.unitBox, M.plaster, wxPos, wallY1, 0, p, out, cs);
        sideSlab.scale.set(wallT, wallH1, d - wallT * 2 + 0.04);
        const topBm = addMesh(G.unitBox, M.cedarDark, sx * (w * 0.5 + 0.02), deckY + wallH1 + 0.08, 0, p, null, cs);
        topBm.scale.set(0.12, 0.12, d + 0.12);
        const baseBm = addMesh(G.unitBox, M.cedarDark, sx * (w * 0.5 + 0.02), deckY + 0.22, 0, p, null, cs);
        baseBm.scale.set(0.11, 0.11, d + 0.08);
        const sw = addMesh(G.unitBox, M.shojiWindow, sx * (w * 0.5 + 0.02), deckY + 1.52, 0, p, null, false);
        sw.scale.set(0.06, 1.15, 1.35);
      });
    }

    // 4. Register Animated Sliding Shōji Entrance Doors (InstancedMesh compiled after build!)
    const houseIdx = enterableHouses.length;
    const doorCenterLocalZ = frontZ + 0.01;
    const [doorWX, doorWZ] = localToWorldXZ(x, z, rotY, 0, doorCenterLocalZ);
    const doorObj = {
      houseIdx,
      houseName: name,
      cx: x,
      cz: z,
      baseY: fp.baseY,
      rotY,
      cosR: Math.cos(rotY),
      sinR: Math.sin(rotY),
      worldX: doorWX,
      worldY: fp.baseY + floor1LocalY,
      worldZ: doorWZ,
      isOpen: false,
      targetOpen: 0,
      openT: 0,
      hiddenByCutaway: false,
      leaves: [
        {
          baseLx: -doorHalfW * 0.5,
          ly: floor1LocalY + doorH * 0.5,
          lz: doorCenterLocalZ + 0.025,
          w: doorHalfW + 0.04,
          h: doorH - 0.04,
          d: 0.055,
          slideDir: -1,
          slideDist: doorHalfW * 0.90,
        },
        {
          baseLx: doorHalfW * 0.5,
          ly: floor1LocalY + doorH * 0.5,
          lz: doorCenterLocalZ - 0.025,
          w: doorHalfW + 0.04,
          h: doorH - 0.04,
          d: 0.055,
          slideDir: 1,
          slideDist: doorHalfW * 0.90,
        },
      ],
    };
    slidingDoors.push(doorObj);

    // Colorful swaying Noren curtain over veranda entrance + eave lantern (global animated batches)
    addNorenCurtain(hg, 0, deckY + 2.48, d * 0.5 + verandaD - 0.12, 3, norenMat);
    addHangingChochin(hg, w * 0.34, deckY + 2.68, d * 0.5 + verandaD - 0.06, true);

    // 5. Roof(s) & 2-Story Machiya Upper Chamber (exterior shell + 2F cutaway walls)
    let topRoofBaseY = deckY + wallH1 + 0.14;
    let topW = w + 1.45;
    let topD = d + verandaD + 1.35;
    let topZOff = verandaD * 0.38;
    let floor2LocalY = null;
    let tatami2LocalY = null;
    let w2 = 0, d2 = 0, z2Off = -0.10, wallH2 = 2.15;

    if (twoStory) {
      // Lower skirt eave roof (hisashi) over veranda -> inside extClosedGroup so hides cleanly when inside!
      const skirtGeo = trackGeo(buildCurvedKawaraRoofGeo(T, w + 1.25, verandaD + 1.15, 0.42, 0.16));
      addMesh(skirtGeo, roofMat, 0, deckY + wallH1 + 0.05, d * 0.5 + verandaD * 0.45, extClosedGroup, OUT_THIN);
      craft.trimRoof(extClosedGroup,deckY+wallH1+0.05,d*0.5+verandaD*0.45,w+1.25,verandaD+1.15,0.42,0.16);

      w2 = w * 0.84;
      d2 = d * 0.82;
      z2Off = -0.10;
      floor2LocalY = deckY + wallH1 + 0.14;
      tatami2LocalY = floor2LocalY + 0.04;
      const y2 = floor2LocalY + wallH2 * 0.5;
      const t2 = 0.16;

      // Hollow 2nd-story Machiya upper chamber (4 cutaway walls!)
      addWallDual('F', true, (p, isExt) => {
        const out = isExt ? OUT_THIN : null;
        const cs = isExt;
        const f2 = addMesh(G.unitBox, M.plaster, 0, y2, z2Off + d2 * 0.5 - t2 * 0.5, p, out, cs);
        f2.scale.set(w2, wallH2, t2);
        for (const sx of [-w2 * 0.5, 0, w2 * 0.5]) {
          const p2 = addMesh(G.unitBox, M.cedarDark, sx, y2, z2Off + d2 * 0.5, p, null, cs);
          p2.scale.set(0.14, wallH2, 0.14);
        }
        for (const wx2 of [-w2 * 0.25, w2 * 0.25]) {
          const uw = addMesh(G.unitBox, M.shojiWindow, wx2, y2 + 0.05, z2Off + d2 * 0.5 + 0.03, p, null, false);
          uw.scale.set(0.96, 1.05, 0.06);
        }
        const balcony = addMesh(G.unitBox, M.cedarWarm, 0, y2 - 0.72, z2Off + d2 * 0.5 + 0.29, p, null, cs);
        balcony.scale.set(w2 + 0.28, 0.14, 0.68);
      });
      addWallDual('B', true, (p, isExt) => {
        const b2 = addMesh(G.unitBox, M.plaster, 0, y2, z2Off - d2 * 0.5 + t2 * 0.5, p, isExt ? OUT_THIN : null, isExt);
        b2.scale.set(w2, wallH2, t2);
      });
      for (const [key, sx] of [['L', -1], ['R', 1]]) {
        addWallDual(key, true, (p, isExt) => {
          const s2 = addMesh(G.unitBox, M.plaster, sx * (w2 * 0.5 - t2 * 0.5), y2, z2Off, p, isExt ? OUT_THIN : null, isExt);
          s2.scale.set(t2, wallH2, d2 - t2 * 2 + 0.04);
          const sw2 = addMesh(G.unitBox, M.shojiWindow, sx * (w2 * 0.5 + 0.02), y2 + 0.05, z2Off, p, null, false);
          sw2.scale.set(0.06, 0.95, 1.12);
        });
      }

      topRoofBaseY = floor2LocalY + wallH2;
      topW = w2 + 1.55;
      topD = d2 + 1.45;
      topZOff = z2Off;
    } else {
      // Interior ceiling deck & exposed cedar rafters for 1-story Minka (inside extClosedGroup -> hides on entry!)
      const ceil = addMesh(G.unitBox, M.cedarWarm, 0, floor1LocalY + wallH1 - 0.04, 0, extClosedGroup, null, true);
      ceil.scale.set(w - 0.16, 0.08, d - 0.16);
      for (const rz of [-d * 0.28, 0, d * 0.28]) {
        const rafter = addMesh(G.unitBox, M.cedarDark, 0, floor1LocalY + wallH1 - 0.12, rz, extClosedGroup, null, true);
        rafter.scale.set(w - 0.20, 0.12, 0.12);
      }
    }

    // Main curved kawara roof + gables + ridge + gold finials (inside extClosedGroup so hides on entry!)
    const roofRise = twoStory ? 1.38 : 1.62;
    const roofGeo = trackGeo(buildCurvedKawaraRoofGeo(T, topW, topD, roofRise, 0.30));
    addMesh(roofGeo, roofMat, 0, topRoofBaseY, topZOff, extClosedGroup, OUT_THIN);
    craft.trimRoof(extClosedGroup,topRoofBaseY,topZOff,topW,topD,roofRise,0.30,roofMat===M.roofCrimson);
    craft.facade({
      parent:hg, shell:extClosedGroup, w,d, floor:floor1LocalY, porch:verandaD,
      top:floor1LocalY+wallH1, variant:houseVariantIdx, stairEnd:stairInfo.endZ,
      upper:twoStory ? {w:w2,d:d2,z:z2Off} : null,
      ground:(lx,lz)=>groundY(...localToWorldXZ(x,z,rotY,lx,lz))-fp.baseY-0.035
    });

    const gableGeo = trackGeo(buildGableTriangleGeo(T, topD * 0.76, roofRise * 0.92, 0.18));
    for (const sx of [-1, 1]) {
      addMesh(gableGeo, M.plaster, sx * (topW * 0.42), topRoofBaseY, topZOff, extClosedGroup, OUT_THIN);
      const oni = addMesh(G.unitBox, M.flowerGold, sx * (topW * 0.50), topRoofBaseY + roofRise + 0.24, topZOff, extClosedGroup, null, true);
      oni.scale.set(0.22, 0.42, 0.32);
    }
    const ridge = addMesh(G.unitBox, M.roofSlate, 0, topRoofBaseY + roofRise + 0.12, topZOff, extClosedGroup, OUT_THIN);
    ridge.scale.set(topW + 0.16, 0.24, 0.30);

    // 6. RICH ANIME-GHIBLI INTERIORS (1F Tatami Room + Machiya Hako-Kaidan Staircase & 2F Loft)
    const cushionPalette = [M.zabutonCrimson, M.zabutonIndigo, M.zabutonMatcha][houseVariantIdx % 3];
    const quiltPalette = [M.futonQuilt, M.futonIndigo, M.zabutonMatcha][houseVariantIdx % 3];
    const inHalfW = w * 0.5 - wallT - 0.02;
    const inHalfD = d * 0.5 - wallT - 0.02;

    // 1F Tatami floor + wood entry genkan apron right inside doorway
    addTatamiFloor(interior1F, -inHalfW, inHalfW, -inHalfD, inHalfD - 0.55, floor1LocalY);
    addIntBox(interior1F, M.lacquerWood, 0, floor1LocalY + 0.015, inHalfD - 0.27, inHalfW * 2, 0.03, 0.56);

    const surfaces = [];
    const colliders = [];

    // Exterior stone stairs walkable ramp (seamless from real terrain to engawa top!)
    const [stBotWX, stBotWZ] = localToWorldXZ(x, z, rotY, 0, stairInfo.endZ + 0.18);
    const stairBottomWorldY = groundY(stBotWX, stBotWZ) - 0.05;
    surfaces.push({
      kind: 'rampZ',
      minX: -stairW * 0.5 - 0.16,
      maxX: stairW * 0.5 + 0.16,
      z0: d * 0.5 + verandaD - 0.12,
      z1: stairInfo.endZ + 0.18,
      y0: fp.baseY + floor1LocalY,
      y1: stairBottomWorldY,
    });
    // Engawa veranda + 1F interior continuous flat floor
    surfaces.push({
      kind: 'flat',
      minX: -w * 0.5 - 0.18,
      maxX: w * 0.5 + 0.18,
      minZ: -d * 0.5 - 0.06,
      maxZ: d * 0.5 + verandaD + 0.12,
      y: fp.baseY + floor1LocalY,
    });
    // Slightly raised tatami surface inside 1F (0.04m — silky smooth)
    surfaces.push({
      kind: 'flat',
      minX: -inHalfW,
      maxX: inHalfW,
      minZ: -inHalfD,
      maxZ: inHalfD - 0.52,
      y: fp.baseY + tatami1LocalY,
    });

    if (twoStory) {
      // --- 2-STORY MACHIYA 1F INTERIOR (Living + Kitchen + Bath + Stairs 100% Clear!) ---
      const stX0 = -1.68;
      const stX1 = 1.48;
      const stZMin = -2.02;
      const stZMax = -0.90;
      const stZMid = (stZMin + stZMax) * 0.5;
      const stWidth = stZMax - stZMin;
      addHakoKaidanStairs(interior1F, stX0, stX1, stZMid, stWidth, tatami1LocalY, tatami2LocalY);

      // Right-rear: Hinoki Ofuro Bath & Washroom Corner (x in [+1.54, +3.06], z in [-2.14, -0.90])
      addJapaneseBathCorner(interior1F, 2.30, tatami1LocalY, -1.52, 0);
      // Right-front: Kamado Kitchenette along right wall (x in [+2.35, +3.05], z in [-0.19, +1.43])
      addJapaneseKitchenette(interior1F, 2.70, tatami1LocalY, 0.62, -Math.PI * 0.5);
      // Center-left: Chabudai Dining + Irori Hearth (clear of stairs zMax=-0.90 & doorway zMin=+1.35!)
      addChabudaiSet(interior1F, -0.62, tatami1LocalY, 0.25, cushionPalette, 0.04);
      addIroriHearth(interior1F, 0.98, tatami1LocalY, 0.25);
      // Left-front: Tansu Chest + Genkan Getabako Shoe Rack (stair approach x in [-2.45,-1.60], z in [-2.05,-0.80] 100% clear!)
      addTansuChest(interior1F, -2.82, tatami1LocalY, 0.52, Math.PI * 0.5);
      addGetabako(interior1F, -2.28, floor1LocalY + 0.03, 1.96, Math.PI);
      addPotteryShelf(interior1F, 1.98, floor1LocalY + 0.03, 1.96, Math.PI);
      addAndonLamp(interior1F, -2.88, tatami1LocalY, -1.85);
      addAndonLamp(interior1F, 2.78, floor1LocalY + 0.03, 1.88);
      // Warm wall-mounted shoji lantern sconce & blossom vase accent
      addIntBox(interior1F, M.cedarDark, -3.14, floor1LocalY + 1.88, -0.45, 0.08, 0.36, 0.24);
      addIntBox(interior1F, M.shojiWindow, -3.10, floor1LocalY + 1.88, -0.45, 0.05, 0.26, 0.16);
      addMesh(G.vaseCyl, M.ceramicBlue, -2.82, tatami1LocalY + 1.16, 0.80, interior1F, null, false);
      addMesh(G.flowerPuff, M.flowerCoral, -2.82, tatami1LocalY + 1.32, 0.80, interior1F, null, false);

      // Walkable interior hako-kaidan stair ramp (smooth step-up <= 0.20m per sample!)
      surfaces.push({
        kind: 'rampX',
        minZ: stZMin - 0.05,
        maxZ: stZMax + 0.05,
        x0: stX0 - 0.08,
        x1: stX1 + 0.08,
        y0: fp.baseY + tatami1LocalY,
        y1: fp.baseY + tatami2LocalY,
      });

      // --- 2-STORY MACHIYA 2F WALKABLE TATAMI LOFT (Master Bedroom + Study + Tea Nook) ---
      const in2HalfW = w2 * 0.5 - 0.18;
      const in2ZMin = z2Off - d2 * 0.5 + 0.18;
      const in2ZMax = z2Off + d2 * 0.5 - 0.18;
      const slabT = 0.14;
      const slabY = floor2LocalY - slabT * 0.5;
      // 3 floor slabs surrounding the stairwell opening (x in [stX0, stX1], z in [in2ZMin, stZMax])
      // Slab A: Front main 2F floor
      const fLenZ = in2ZMax - stZMax;
      addIntBox(interior2F, M.cedarDark, 0, slabY, (stZMax + in2ZMax) * 0.5, w2 - 0.12, slabT, fLenZ);
      addTatamiFloor(interior2F, -in2HalfW, in2HalfW, stZMax + 0.04, in2ZMax, floor2LocalY);
      // Slab B: Right top-of-stairs landing
      const rLenX = (w2 * 0.5 - 0.06) - stX1;
      const bLenZ = stZMax - (z2Off - d2 * 0.5 + 0.06);
      if (rLenX > 0.1) {
        addIntBox(interior2F, M.cedarDark, stX1 + rLenX * 0.5, slabY, stZMax - bLenZ * 0.5, rLenX, slabT, bLenZ);
        addTatamiFloor(interior2F, stX1 + 0.02, in2HalfW, in2ZMin, stZMax + 0.04, floor2LocalY);
      }
      // Slab C: Left back nook beside stairwell
      const lLenX = stX0 - (-w2 * 0.5 + 0.06);
      if (lLenX > 0.1) {
        addIntBox(interior2F, M.cedarDark, (-w2 * 0.5 + 0.06) + lLenX * 0.5, slabY, stZMax - bLenZ * 0.5, lLenX, slabT, bLenZ);
        addTatamiFloor(interior2F, -in2HalfW, stX0 - 0.02, in2ZMin, stZMax + 0.04, floor2LocalY);
      }
      // Stairwell safety balustrade on 2F along z = stZMax (leaves x > stX1 open to descend!)
      addIntBox(interior2F, M.cedarDark, (stX0 + stX1) * 0.5, tatami2LocalY + 0.62, stZMax + 0.03, stX1 - stX0 + 0.08, 0.07, 0.07);
      for (const px of [stX0, (stX0 + stX1) * 0.5, stX1]) {
        addIntBox(interior2F, M.cedarDark, px, tatami2LocalY + 0.32, stZMax + 0.03, 0.07, 0.64, 0.07);
      }

      // Differentiate Machiya 2F personalities (Southwest = Scholar/Indigo, East = Sakura Painter/Crimson)
      const isEastMachiya = houseVariantIdx >= 3;
      const masterQuilt = isEastMachiya ? M.futonQuilt : M.futonIndigo;
      const masterCushion = isEastMachiya ? M.zabutonCrimson : M.zabutonIndigo;
      // Left: Master Bedroom (double bed + twin pillows + nightstand lamp + kimono rack + rug)
      addBedroomNook(interior2F, -1.58, tatami2LocalY, 0.52, Math.PI * 0.5, masterQuilt, true);
      // Center-front: Study Desk (fuzukue) facing front window + Bookshelf backing stairwell rail + art/study accent
      addStudyDesk(interior2F, 0.18, tatami2LocalY, 1.15, Math.PI, masterCushion);
      addPotteryShelf(interior2F, 0.18, tatami2LocalY, -0.64, 0);
      addMachiyaStudyAccent(interior2F, -0.44, tatami2LocalY, -0.64, 0.22, isEastMachiya);
      // Right-front: Compact Tea Nook + Tokonoma (stair landing x in [+1.40,+2.35], z in [-2.05,-0.80] 100% CLEAR!)
      addCompactTeaNook(interior2F, 1.32, tatami2LocalY, 0.58, masterCushion, M.zabutonMatcha, 0);
      addTokonomaAlcove(interior2F, 2.26, tatami2LocalY, 0.58, -Math.PI * 0.5);
      addAndonLamp(interior2F, -2.22, tatami2LocalY, -1.48);
      // Warm 2F wall scroll & blossom vase accent
      const scr2F = addMesh(G.scrollPlane, M.interiorArt, -2.62, tatami2LocalY + 1.18, -0.30, interior2F, null, false);
      scr2F.rotation.y = Math.PI * 0.5;
      scr2F.scale.set(0.56, 1.04, 1);

      // Walkable 2F flat surface with exact stairwell cutout!
      surfaces.push({
        kind: 'flat',
        minX: -in2HalfW - 0.06,
        maxX: in2HalfW + 0.06,
        minZ: in2ZMin - 0.06,
        maxZ: in2ZMax + 0.06,
        y: fp.baseY + tatami2LocalY,
        cutMinX: stX0 - 0.04,
        cutMaxX: stX1 - 0.02,
        cutMinZ: in2ZMin - 0.12,
        cutMaxZ: stZMax,
      });

      // 1F solid hako-kaidan cabinet underside collider (only under upper half of stairs so climbing is 100% unobstructed!)
      const y1Min = fp.baseY + floor1LocalY - 0.5;
      const y1CabMax = fp.baseY + floor1LocalY + 0.92;
      const y1FurnMin = fp.baseY + tatami1LocalY;
      colliders.push({
        cx: (0.20 + stX1) * 0.5,
        cz: stZMid,
        hx: (stX1 - 0.20) * 0.5,
        hz: stWidth * 0.5 - 0.04,
        minY: y1Min,
        maxY: y1CabMax,
      });
      // Thin 1F stair side handrail panel so player enters stairs from bottom (-X) instead of clipping through side
      colliders.push({
        cx: (-0.65 + stX1) * 0.5,
        cz: stZMax + 0.05,
        hx: (stX1 - (-0.65)) * 0.5,
        hz: 0.08,
        minY: y1Min,
        maxY: fp.baseY + floor2LocalY - 0.30,
      });
      // 1F Machiya interior furniture & partition colliders (flush to backing walls, leaving >= 1.1m walkable aisles!)
      colliders.push(
        { cx: 2.65, cz: -1.72, hx: 0.67, hz: 0.70, minY: y1FurnMin, maxY: y1FurnMin + 1.55 }, // Hinoki bath & washroom
        { cx: 2.60, cz: -0.93, hx: 0.44, hz: 0.07, minY: y1FurnMin, maxY: y1FurnMin + 1.60 }, // Bath front shoji screen
        { cx: 1.58, cz: -1.78, hx: 0.07, hz: 0.34, minY: y1FurnMin, maxY: y1FurnMin + 1.60 }, // Bath side shoji screen
        { cx: 2.86, cz: 0.62, hx: 0.46, hz: 0.78, minY: y1FurnMin, maxY: y1FurnMin + 1.60 },  // Kamado kitchenette
        { cx: -0.62, cz: 0.25, hx: 0.50, hz: 0.34, minY: y1FurnMin, maxY: y1FurnMin + 0.55 }, // Chabudai low table
        { cx: 0.98, cz: 0.25, hx: 0.30, hz: 0.30, minY: y1FurnMin, maxY: y1FurnMin + 0.55 },  // Irori hearth core
        { cx: -2.96, cz: 0.52, hx: 0.35, hz: 0.52, minY: y1FurnMin, maxY: y1FurnMin + 1.25 }, // Tansu chest
        { cx: -2.28, cz: 2.12, hx: 0.46, hz: 0.30, minY: y1FurnMin, maxY: y1FurnMin + 1.05 }, // Getabako cabinet
        { cx: 2.38, cz: 2.12, hx: 0.93, hz: 0.30, minY: y1FurnMin, maxY: y1FurnMin + 1.50 },  // Pottery shelf
      );

      // 2F exterior walls (widened 0.34m + overlapping corners + side-preserving wall flag) & 2F furniture colliders!
      const y2Min = fp.baseY + floor2LocalY - 0.06;
      const y2Max = fp.baseY + floor2LocalY + wallH2 + 1.65;
      const y2FurnMin = fp.baseY + tatami2LocalY;
      colliders.push(
        // 2F Loft interior furniture colliders (resolved before perimeter walls!)
        { cx: -1.82, cz: 1.05, hx: 1.04, hz: 0.91, minY: y2FurnMin, maxY: y2FurnMin + 0.85 }, // Master futon bed
        { cx: 0.18, cz: 1.54, hx: 0.44, hz: 0.41, minY: y2FurnMin, maxY: y2FurnMin + 0.65 },  // Study desk
        { cx: 0.18, cz: -0.64, hx: 0.50, hz: 0.17, minY: y2FurnMin, maxY: y2FurnMin + 1.50 }, // Pottery shelf
        { cx: 1.32, cz: 0.58, hx: 0.42, hz: 0.28, minY: y2FurnMin, maxY: y2FurnMin + 0.55 },  // Compact tea table
        { cx: 2.49, cz: 0.58, hx: 0.37, hz: 0.72, minY: y2FurnMin, maxY: y2FurnMin + 1.80 },  // Tokonoma alcove
        // 2F exterior perimeter walls & stairwell guard rail
        { cx: 0, cz: z2Off + d2 * 0.5, hx: w2 * 0.5 + 0.16, hz: 0.17, minY: y2Min, maxY: y2Max, wall: true },
        { cx: 0, cz: z2Off - d2 * 0.5, hx: w2 * 0.5 + 0.16, hz: 0.17, minY: y2Min, maxY: y2Max, wall: true },
        { cx: -w2 * 0.5, cz: z2Off, hx: 0.17, hz: d2 * 0.5 + 0.16, minY: y2Min, maxY: y2Max, wall: true },
        { cx: w2 * 0.5, cz: z2Off, hx: 0.17, hz: d2 * 0.5 + 0.16, minY: y2Min, maxY: y2Max, wall: true },
        // Stairwell guard rail on 2F (leaves x > stX1 - 0.12 completely open for landing & descent!)
        { cx: (stX0 + (stX1 - 0.18)) * 0.5, cz: stZMax + 0.06, hx: ((stX1 - 0.18) - stX0) * 0.5, hz: 0.08, minY: y2Min, maxY: y2Max },
      );

      // Interactive [E] interior stations for 2-story Machiya
      registerInteriorStation(houseIdx, x, z, fp.baseY, rotY, 1.55, tatami1LocalY, -1.05, {
        prompt: '[E] Soak in Hinoki Bath (+25 HP)',
        toast: 'Soaked in the fragrant hinoki bath (+25 HP)',
        heal: 25,
      });
      registerInteriorStation(houseIdx, x, z, fp.baseY, rotY, -0.62, tatami1LocalY, 0.75, {
        prompt: '[E] Brew Matcha Tea (+15 HP)',
        toast: 'Brewed freshly whisked matcha tea (+15 HP)',
        heal: 15,
      });
      registerInteriorStation(houseIdx, x, z, fp.baseY, rotY, -0.62, tatami2LocalY, 0.52, {
        prompt: '[E] Rest on Futon (+30 HP)',
        toast: 'Rested on the warm loft futon (+30 HP)',
        heal: 30,
      });
      registerInteriorStation(houseIdx, x, z, fp.baseY, rotY, 1.32, tatami2LocalY, 0.05, {
        prompt: '[E] Brew Matcha Tea (+15 HP)',
        toast: 'Shared warm matcha tea in the loft nook (+15 HP)',
        heal: 15,
      });
    } else {
      // --- 1-STORY MINKA FULL HOME-LIVING INTERIOR (Bedroom + Bath + Kitchen + Dining + Study + Craft!) ---
      const minkaCraftIdx = houseVariantIdx === 0 ? 0 : (houseVariantIdx === 2 ? 1 : 2);
      const minkaQuilt = [M.futonQuilt, M.zabutonMatcha, M.futonIndigo][minkaCraftIdx];
      // Rear-left: Cozy Bedroom Nook (x in [-2.81, -1.11], z in [-2.01, -0.31])
      addBedroomNook(interior1F, -1.96, tatami1LocalY, -1.16, 0, minkaQuilt, false);
      // Rear-center: Tokonoma Alcove + Andon Lamp
      addTokonomaAlcove(interior1F, -0.10, tatami1LocalY, -1.78, 0);
      addAndonLamp(interior1F, 1.02, tatami1LocalY, -1.82);
      // Rear-right: Hinoki Ofuro Bath & Washroom Corner (x in [+1.34, +2.86], z in [-2.06, -0.82])
      addJapaneseBathCorner(interior1F, 2.10, tatami1LocalY, -1.44, 0);
      // Right-front: Kamado Kitchenette along right wall (x in [+2.15, +2.85], z in [-0.19, +1.43])
      addJapaneseKitchenette(interior1F, 2.50, tatami1LocalY, 0.62, -Math.PI * 0.5);
      // Center: Chabudai Dining Table + Irori Hearth (clear of doorway apron z in [1.25, 2.20]!)
      addChabudaiSet(interior1F, -0.05, tatami1LocalY, 0.18, cushionPalette, 0.04);
      addIroriHearth(interior1F, 1.25, tatami1LocalY, 0.15);
      // Left-front: Study Desk (fuzukue) + Genkan Shoe Rack (getabako) clear of doorway!
      addStudyDesk(interior1F, -2.40, tatami1LocalY, 0.56, Math.PI * 0.5, cushionPalette);
      addGetabako(interior1F, -2.18, floor1LocalY + 0.03, 1.86, Math.PI);
      // Right-front genkan wing: Unique Craft Corner (0=Weaver, 1=Herbalist, 2=Woodcarver)
      addMinkaCraftCorner(interior1F, 2.02, floor1LocalY + 0.03, 1.76, Math.PI, minkaCraftIdx);
      // Warm wall-mounted shoji lantern sconce & ceramic blossom vase on left wall
      addIntBox(interior1F, M.cedarDark, -2.96, floor1LocalY + 1.88, -0.18, 0.08, 0.36, 0.24);
      addIntBox(interior1F, M.shojiWindow, -2.92, floor1LocalY + 1.88, -0.18, 0.05, 0.26, 0.16);
      const sideScr = addMesh(G.scrollPlane, M.interiorArt, -2.95, floor1LocalY + 1.56, 1.26, interior1F, null, false);
      sideScr.rotation.y = Math.PI * 0.5;
      sideScr.scale.set(0.54, 1.02, 1);

      // 1F Minka interior furniture & partition colliders (flush to backing walls, leaving >= 1.1m walkable aisles!)
      const y1FurnMin = fp.baseY + tatami1LocalY;
      colliders.push(
        { cx: -2.40, cz: -1.35, hx: 0.72, hz: 0.96, minY: y1FurnMin, maxY: y1FurnMin + 0.85 }, // Bed / futon nook
        { cx: -0.10, cz: -1.96, hx: 0.72, hz: 0.35, minY: y1FurnMin, maxY: y1FurnMin + 1.80 }, // Tokonoma alcove
        { cx: 2.46, cz: -1.62, hx: 0.66, hz: 0.70, minY: y1FurnMin, maxY: y1FurnMin + 1.55 },  // Hinoki ofuro tub
        { cx: 2.40, cz: -0.85, hx: 0.44, hz: 0.07, minY: y1FurnMin, maxY: y1FurnMin + 1.60 },  // Bath front screen
        { cx: 1.38, cz: -1.70, hx: 0.07, hz: 0.34, minY: y1FurnMin, maxY: y1FurnMin + 1.60 },  // Bath left screen
        { cx: 2.66, cz: 0.62, hx: 0.46, hz: 0.78, minY: y1FurnMin, maxY: y1FurnMin + 1.60 },   // Kamado kitchenette
        { cx: -0.05, cz: 0.18, hx: 0.52, hz: 0.35, minY: y1FurnMin, maxY: y1FurnMin + 0.55 },  // Chabudai low table
        { cx: 1.25, cz: 0.15, hx: 0.32, hz: 0.32, minY: y1FurnMin, maxY: y1FurnMin + 0.55 },   // Irori hearth core
        { cx: -2.75, cz: 0.56, hx: 0.37, hz: 0.44, minY: y1FurnMin, maxY: y1FurnMin + 0.65 },  // Study desk
        { cx: -2.18, cz: 2.02, hx: 0.46, hz: 0.30, minY: y1FurnMin, maxY: y1FurnMin + 1.05 },  // Getabako cabinet
        { cx: 2.32, cz: 1.98, hx: 0.79, hz: 0.34, minY: y1FurnMin, maxY: y1FurnMin + 1.35 },   // Artisan craft corner
      );

      // Interactive [E] interior stations for 1-story Minka
      registerInteriorStation(houseIdx, x, z, fp.baseY, rotY, -1.35, tatami1LocalY, -1.05, {
        prompt: '[E] Rest on Futon (+30 HP)',
        toast: 'Rested on the cozy futon (+30 HP)',
        heal: 30,
      });
      registerInteriorStation(houseIdx, x, z, fp.baseY, rotY, 1.45, tatami1LocalY, -0.95, {
        prompt: '[E] Soak in Hinoki Bath (+25 HP)',
        toast: 'Soaked in the fragrant hinoki bath (+25 HP)',
        heal: 25,
      });
      registerInteriorStation(houseIdx, x, z, fp.baseY, rotY, -0.05, tatami1LocalY, 0.78, {
        prompt: '[E] Brew Matcha Tea (+15 HP)',
        toast: 'Brewed freshly whisked matcha tea (+15 HP)',
        heal: 15,
      });
    }

    // 7. Cozy Exterior Props: Flower Planters & Oak Barrels (Static-batched globally)
    addFlowerPlanter(hg, -w * 0.35, deckY + 0.14, d * 0.5 + verandaD - 0.22, 0, flowerMat);
    addBarrel(hg, w * 0.5 + 0.48, groundY(...localToWorldXZ(x, z, rotY, w * 0.5 + 0.48, d * 0.22)) - fp.baseY, d * 0.22, false);

    villageGroup.add(hg);

    // 8. Oriented-Box Wall Colliders (widened 0.34m walls + overlapping corners + 0.34m closed-door blocker + low plinth sides!)
    const y1FloorMin = fp.baseY + plinthBottom;
    const y1WallMax = twoStory ? (fp.baseY + floor2LocalY - 0.14) : (fp.baseY + floor1LocalY + wallH1 + 1.5);
    const wallColHalf = 0.17; // 0.34m effective anti-clip wall thickness
    // Back, Left, Right exterior walls (overlapping corners + side-preserving wall flag eliminate corner leaks!)
    colliders.push(
      { cx: 0, cz: backZ, hx: w * 0.5 + 0.12, hz: wallColHalf, minY: y1FloorMin, maxY: y1WallMax, wall: true },
      { cx: leftX, cz: 0, hx: wallColHalf, hz: d * 0.5 + 0.12, minY: y1FloorMin, maxY: y1WallMax, wall: true },
      { cx: rightX, cz: 0, hx: wallColHalf, hz: d * 0.5 + 0.12, minY: y1FloorMin, maxY: y1WallMax, wall: true },
    );
    // Front wall left & right of doorway gap
    colliders.push(
      { cx: -(doorHalfW + sideSegW * 0.5), cz: frontZ, hx: sideSegW * 0.5 + 0.04, hz: wallColHalf, minY: y1FloorMin, maxY: y1WallMax, wall: true },
      { cx: (doorHalfW + sideSegW * 0.5), cz: frontZ, hx: sideSegW * 0.5 + 0.04, hz: wallColHalf, minY: y1FloorMin, maxY: y1WallMax, wall: true },
    );
    // Sliding door gap collider (0.34m thick, blocks ONLY when door is closed!)
    colliders.push({
      cx: 0,
      cz: frontZ,
      hx: doorHalfW + 0.08,
      hz: wallColHalf,
      minY: y1FloorMin,
      maxY: y1WallMax,
      doorRef: doorObj,
      wall: true,
    });
    // Low stone plinth front-veranda skirts flanking stairs (so player climbs stairs instead of clipping under plinth!)
    const plinthBlockMaxY = fp.baseY + floor1LocalY - 0.38;
    const skirtHalfW = Math.max(0.2, (w * 0.5 + 0.20) - (stairW * 0.5 + 0.05));
    const skirtCenterX = (stairW * 0.5 + 0.05) + skirtHalfW * 0.5;
    colliders.push(
      { cx: -skirtCenterX, cz: d * 0.5 + verandaD * 0.52, hx: skirtHalfW * 0.5, hz: verandaD * 0.55, minY: y1FloorMin, maxY: plinthBlockMaxY },
      { cx: skirtCenterX, cz: d * 0.5 + verandaD * 0.52, hx: skirtHalfW * 0.5, hz: verandaD * 0.55, minY: y1FloorMin, maxY: plinthBlockMaxY },
    );

    // Register dynamic groups for per-group static batching
    dynamicBatchGroups.push(extClosedGroup, interior1F, cutWalls.F, cutWalls.B, cutWalls.L, cutWalls.R);
    if (twoStory) {
      dynamicBatchGroups.push(interior2F, cutWalls2F.F, cutWalls2F.B, cutWalls2F.L, cutWalls2F.R);
    }

    createHouseRecord({
      name,
      kind: 'house',
      cx: x,
      cz: z,
      baseY: fp.baseY,
      rotY,
      w,
      d,
      twoStory,
      boundR: Math.hypot(w * 0.5 + 1.2, d * 0.5 + verandaD + 3.2),
      floor1Y: fp.baseY + floor1LocalY,
      floor2Y: twoStory ? fp.baseY + tatami2LocalY : null,
      ceilingTopY: fp.baseY + topRoofBaseY + roofRise + 0.5,
      insideBounds: {
        minX: -w * 0.5 + 0.06,
        maxX: w * 0.5 - 0.06,
        minZ: -d * 0.5 + 0.06,
        maxZ: d * 0.5 - 0.08,
      },
      insideBounds2F: twoStory ? {
        minX: -w2 * 0.5 + 0.06,
        maxX: w2 * 0.5 - 0.06,
        minZ: z2Off - d2 * 0.5 + 0.06,
        maxZ: z2Off + d2 * 0.5 - 0.06,
      } : null,
      surfaces,
      colliders,
      extClosedGroup,
      cutawayGroup,
      cutWalls,
      cutWalls2F,
      interior1F,
      interior2F,
      doorRef: doorObj,
    });

    buildingsMeta.push({
      name, kind: 'house', x, z, baseY: fp.baseY, rotY, w, d, verandaD,
      twoStory: !!twoStory, variant: houseVariantIdx,
      deckY, floor1LocalY, wallH1,
      topRoofBaseY, topW, topD, topZOff, roofRise, curveLift: 0.30,
      extClosedGroup, interior1F,
    });
    buildings.push({ name, kind: 'house', x, z, r: Math.max(w, d) * 0.55 });
  }

  const houseConfigs = [
    {
      name: 'Northwest Minka House',
      x: -26.5, z: -12.5, rotY: 1.25, w: 6.4, d: 4.8, twoStory: false,
      roofMat: M.roofSlate, norenMat: M.norenSakura, flowerMat: M.flowerCoral,
    },
    {
      name: 'Southwest Machiya House',
      x: -22.5, z: 11.5, rotY: 2.22, w: 6.8, d: 5.0, twoStory: true,
      roofMat: M.roofSlate, norenMat: M.norenIndigo, flowerMat: M.flowerHydrangea,
    },
    {
      name: 'Northeast Minka House',
      x: 22.5, z: -22.5, rotY: -0.85, w: 6.4, d: 4.8, twoStory: false,
      roofMat: M.roofCrimson, norenMat: M.norenMatcha, flowerMat: M.flowerGold,
    },
    {
      name: 'East Machiya House',
      x: 26.5, z: -7.5, rotY: -1.35, w: 6.8, d: 5.0, twoStory: true,
      roofMat: M.roofSlate, norenMat: M.norenAmber, flowerMat: M.flowerCoral,
    },
    {
      name: 'Southeast Minka House',
      x: 20.5, z: 18.5, rotY: -2.38, w: 6.4, d: 4.8, twoStory: false,
      roofMat: M.roofSlate, norenMat: M.norenSakura, flowerMat: M.flowerHydrangea,
    },
  ];
  for (let hi = 0; hi < houseConfigs.length; hi++) buildMinkaHouse(houseConfigs[hi], hi);

  // Local warm pools cost no additional shadow maps or scene-wide lights.
  for (const material of [M.plaster,B_MAT.plank,B_MAT.stone,B_MAT.roof,B_MAT.solidToon,B_MAT.solidToonDS]) {
    material.onBeforeCompile = shader => {
      shader.uniforms.porchLights = {value:porchLights};
      shader.uniforms.dusk = dusk;
      shader.vertexShader = 'varying vec3 vVillagePos;\n' + shader.vertexShader.replace(
        '#include <project_vertex>', '#include <project_vertex>\nvVillagePos=(modelMatrix*vec4(transformed,1.)).xyz;');
      shader.fragmentShader = `varying vec3 vVillagePos;
        uniform vec3 porchLights[${porchLights.length}];
        uniform float dusk;
      ` + shader.fragmentShader.replace('#include <opaque_fragment>', `
        vec3 bounce = mix(vec3(.16,.17,.235),vec3(.046,.053,.116),dusk);
        outgoingLight += diffuseColor.rgb * bounce;
        if (dusk > .001) {
          float spill = 0.;
          for(int i=0; i<${porchLights.length}; i++){
            vec3 delta = vVillagePos-porchLights[i];
            spill += max(0., 1.-dot(delta,delta)*.073);
          }
          outgoingLight += vec3(1.,.42,.12)*dusk*spill*spill*(diffuseColor.rgb*1.75+.035);
        }
        #include <opaque_fragment>`);
    };
    material.customProgramCacheKey = () => 'porch-light-' + porchLights.length;
  }

  /* --------------------------------------------------------------------------
   * 5C. RENJI'S FORGE (Blacksmith Forge Workshop at (-18.5, -4.0))
   * -------------------------------------------------------------------------- */
  let forgeChimneyTopWorld = new T.Vector3(-20.2, 8.2, -5.2);
  let forgeAnvilWorld = new T.Vector3(-16.25, 2.8, -4.3);
  {
    const fx = -18.5, fz = -4.0, fRot = Math.PI * 0.5; // Opens East (+X) toward Plaza!
    const w = 7.2, d = 5.6;
    const fp = sampleFootprint(fx, fz, fRot, w * 0.5, d * 0.5, d * 0.5 + 0.35);
    const deckY = Math.max(0.36, fp.maxRel + 0.14);
    const plinthBottom = Math.min(-1.85, fp.minRel - 1.65);
    const plinthH = deckY - plinthBottom;

    const fg = new T.Group();
    fg.position.set(fx, fp.baseY, fz);
    fg.rotation.y = fRot;

    // Stone smithy floor plinth + wide front stone work apron
    const plinth = addMesh(G.unitBox, M.darkStone, 0, plinthBottom + plinthH * 0.5, 0.25, fg, OUT_THIN);
    plinth.scale.set(w + 0.4, plinthH, d + 0.9);
    const forgeStairW = 3.6;
    const forgeStairs = addGroundedStairs(fg, 0.3, deckY, d * 0.5 + 0.72, forgeStairW, fp.frontRel, M.stone);

    // Back wall, sturdy stone-and-plaster side workshop walls & heavy timber columns
    const postH = 3.25;
    for (const [px, pz] of [[-w * 0.46, -d * 0.44], [w * 0.46, -d * 0.44], [-w * 0.46, d * 0.44], [w * 0.46, d * 0.44], [0, -d * 0.44], [-w * 0.46, 0.55], [w * 0.46, 0.55]]) {
      const p = addMesh(G.unitBox, M.cedarDark, px, deckY + postH * 0.5, pz, fg, OUT_FINE);
      p.scale.set(0.24, postH, 0.24);
    }
    const backWall = addMesh(G.unitBox, M.plaster, 0, deckY + 1.45, -d * 0.44, fg, OUT_THIN);
    backWall.scale.set(w - 0.16, 2.85, 0.22);
    // Side stone-and-plaster half-enclosure walls (left & right rear 65% of smithy, keeping front bay open!)
    for (const sx of [-1, 1]) {
      const sideBase = addMesh(G.unitBox, M.stone, sx * (w * 0.46), deckY + 0.65, -0.58, fg, OUT_FINE);
      sideBase.scale.set(0.22, 1.30, 3.65);
      const sideUpper = addMesh(G.unitBox, M.plaster, sx * (w * 0.46), deckY + 2.08, -0.58, fg, OUT_THIN);
      sideUpper.scale.set(0.20, 1.56, 3.65);
      const sideBeam = addMesh(G.unitBox, M.cedarDark, sx * (w * 0.46), deckY + 1.32, -0.58, fg, null, false);
      sideBeam.scale.set(0.25, 0.12, 3.74);
    }
    // Back wall hanging tongs, hammers & tempered ingot rack (lush workshop interior details!)
    addIntBox(fg, M.cedarDark, 1.12, deckY + 1.92, -d * 0.40, 2.05, 0.08, 0.08);
    for (let ti = 0; ti < 5; ti++) {
      const txOff = 0.34 + ti * 0.38;
      addIntBox(fg, M.iron, txOff, deckY + 1.62, -d * 0.39, 0.045, 0.56, 0.035);
      if (ti % 2 === 0) {
        addIntBox(fg, M.iron, txOff, deckY + 1.34, -d * 0.39, 0.18, 0.08, 0.08);
      } else {
        addIntBox(fg, M.steelBlade, txOff, deckY + 1.32, -d * 0.39, 0.06, 0.22, 0.025);
      }
    }
    // Right-wall timber smithy workbench with whetstone, tamahagane steel billets & hot tongs
    addIntBox(fg, M.cedarDark, 2.75, deckY + 0.42, -1.55, 0.72, 0.80, 1.48);
    addIntBox(fg, M.cedarWarm, 2.75, deckY + 0.84, -1.55, 0.78, 0.06, 1.56);
    addIntBox(fg, M.stone, 2.72, deckY + 0.92, -1.85, 0.26, 0.10, 0.44);
    addIntBox(fg, M.steelBlade, 2.74, deckY + 0.91, -1.25, 0.14, 0.06, 0.36);
    addIntBox(fg, M.forgeHotMetal, 2.76, deckY + 0.90, -0.96, 0.18, 0.04, 0.22);

    // Open timber smithy roof + exposed timber rafters + smoke-vent monitor (in cutaway group so roof lifts on entry!)
    const forgeRoofGroup = new T.Group();
    forgeRoofGroup.userData.dynamic = true;
    for (const rz of [-1.45, 0.0, 1.45]) {
      const raft = addMesh(G.unitBox, M.cedarDark, 0, deckY + postH - 0.10, rz, forgeRoofGroup, null, true);
      raft.scale.set(w - 0.2, 0.16, 0.16);
    }
    const smithRoof = trackGeo(buildCurvedKawaraRoofGeo(T, w + 1.5, d + 1.7, 1.55, 0.28));
    addMesh(smithRoof, M.roofSlate, 0, deckY + postH, 0.15, forgeRoofGroup, OUT_THIN);
    craft.trimRoof(forgeRoofGroup,deckY+postH,0.15,w+1.5,d+1.7,1.55,0.28);
    const ventRoof = trackGeo(buildCurvedKawaraRoofGeo(T, 2.8, 2.2, 0.65, 0.14));
    addMesh(ventRoof, M.roofSlate, 0.6, deckY + postH + 1.42, 0.15, forgeRoofGroup, OUT_FINE);
    fg.add(forgeRoofGroup);
    dynamicBatchGroups.push(forgeRoofGroup);

    // Forge Noren sign curtain & warm lantern
    addNorenCurtain(fg, 0.35, deckY + postH - 0.18, d * 0.44, 4, M.norenForge);
    addHangingChochin(fg, w * 0.42, deckY + postH - 0.12, d * 0.48, true);

    // Stone Chimney Furnace with Glowing Red-Hot Coal Bed & Animated Flames
    const furX = -1.65, furZ = -1.25;
    const furBase = addMesh(G.unitBox, M.stone, furX, deckY + 0.85, furZ, fg, OUT_THIN);
    furBase.scale.set(2.35, 1.70, 1.85);
    const hood = addMesh(trackGeo(new T.ConeGeometry(1.35, 1.35, 4)), M.darkStone, furX, deckY + 2.35, furZ, fg, OUT_THIN);
    hood.rotation.y = Math.PI * 0.25;
    const stack = addMesh(G.unitBox, M.stone, furX, deckY + 4.35, furZ - 0.15, fg, OUT_THIN);
    stack.scale.set(0.95, 3.2, 0.95);
    const stackCap = addMesh(G.unitBox, M.darkStone, furX, deckY + 6.02, furZ - 0.15, fg, OUT_FINE);
    stackCap.scale.set(1.18, 0.18, 1.18);

    // Glowing coal bed inside hearth
    const coalBed = addMesh(trackGeo(new T.CylinderGeometry(0.68, 0.78, 0.22, 10)), M.forgeCoal, furX, deckY + 0.98, furZ + 0.32, fg, null, false);
    coalBed.receiveShadow = false;
    addSoftHalo(fg, furX, deckY + 1.28, furZ + 0.45, 0xff6a24, 1.55, true, false);

    const flameConeGeo = trackGeo(new T.ConeGeometry(0.24, 0.75, 7));
    flameConeGeo.translate(0, 0.35, 0);
    forgeFlameGroup = new T.Group();
    forgeFlameGroup.position.set(fx, fp.baseY, fz);
    forgeFlameGroup.rotation.y = fRot;
    forgeFlameGroup.userData.dynamic = true;
    const flameOuterIM = new T.InstancedMesh(flameConeGeo, M.flameOuter, 2);
    flameOuterIM.castShadow = false;
    flameOuterIM.receiveShadow = false;
    flameOuterIM.userData.dynamic = true;
    const flameCoreIM = new T.InstancedMesh(flameConeGeo, M.flameCore, 2);
    flameCoreIM.castShadow = false;
    flameCoreIM.receiveShadow = false;
    flameCoreIM.userData.dynamic = true;
    forgeFlameGroup.add(flameOuterIM);
    forgeFlameGroup.add(flameCoreIM);
    villageGroup.add(forgeFlameGroup);
    for (let i = 0; i < 4; i++) {
      forgeFlames.push({
        im: i % 2 === 0 ? flameOuterIM : flameCoreIM,
        idx: Math.floor(i / 2),
        ph: i * 1.45,
        bx: furX + (i - 1.5) * 0.18,
        by: deckY + 1.02,
        bz: furZ + 0.36,
      });
    }

    const forgeLight = new T.PointLight(0xff6b24, 0.55, 11.0, 1.8);
    forgeLight.position.set(furX, deckY + 1.45, furZ + 0.85);
    forgeLight.userData.dynamic = true;
    fg.add(forgeLight);
    duskLights.push({ light: forgeLight, dayI: 0.45, nightI: 2.35, ph: 0.7, isOutpost: false });

    // Wooden-and-Leather Double Bellows (Fuigo) beside Furnace
    const bellows = addMesh(G.unitBox, M.cedarWarm, furX + 1.58, deckY + 0.58, furZ, fg, OUT_FINE, false);
    bellows.scale.set(0.75, 0.68, 1.15);
    const bHandle = addMesh(G.unitBox, M.cedarDark, furX + 1.58, deckY + 0.74, furZ + 0.72, fg, null, false);
    bHandle.scale.set(0.10, 0.10, 0.62);

    // Heavy Forged Iron Horn Anvil on Iron-Banded Oak Stump (Front Work Area)
    const anvX = 0.30, anvZ = 2.25;
    const stump = addMesh(trackGeo(new T.CylinderGeometry(0.36, 0.42, 0.62, 10)), M.cedarWarm, anvX, deckY + 0.31, anvZ, fg, OUT_FINE, true);
    const anvBase = addMesh(G.unitBox, M.iron, anvX, deckY + 0.69, anvZ, fg, OUT_FINE, false);
    anvBase.scale.set(0.52, 0.16, 0.34);
    const anvBody = addMesh(G.unitBox, M.iron, anvX, deckY + 0.88, anvZ, fg, OUT_FINE, false);
    anvBody.scale.set(0.78, 0.24, 0.30);
    const anvHorn = addMesh(trackGeo(new T.ConeGeometry(0.13, 0.44, 8)), M.iron, anvX + 0.54, deckY + 0.90, anvZ, fg, OUT_FINE, false);
    anvHorn.rotation.z = -Math.PI * 0.5;
    // Glowing forged sword blank resting on anvil
    const hotBlank = addMesh(G.unitBox, M.forgeHotMetal, anvX - 0.05, deckY + 1.02, anvZ, fg, null, false);
    hotBlank.receiveShadow = false;
    hotBlank.scale.set(0.56, 0.03, 0.07);
    hotBlank.rotation.y = 0.24;

    // Water-Quenching Barrel & Grindstone
    addBarrel(fg, 1.85, deckY, 1.35, true);
    const grindWheel = addMesh(trackGeo(new T.CylinderGeometry(0.36, 0.36, 0.14, 14)), M.stone, 2.25, deckY + 0.66, -0.35, fg, OUT_FINE, false);
    grindWheel.rotation.x = Math.PI * 0.5;
    const grindFrame = addMesh(G.unitBox, M.cedarDark, 2.25, deckY + 0.34, -0.35, fg, OUT_FINE, false);
    grindFrame.scale.set(0.92, 0.56, 0.42);

    // Weapon Rack holding 3D Katanas & Red-Tasseled Yari Spears
    const rack = new T.Group();
    rack.position.set(-2.25, deckY, 1.35);
    rack.rotation.y = 0.28;
    for (const rx of [-0.62, 0.62]) {
      const rp = addMesh(G.unitBox, M.cedarDark, rx, 0.72, 0, rack, OUT_FINE, false);
      rp.scale.set(0.10, 1.44, 0.12);
      const rf = addMesh(G.unitBox, M.cedarDark, rx, 0.05, 0, rack, null, false);
      rf.scale.set(0.14, 0.10, 0.54);
    }
    // 3 Horizontal 3D Katanas on pegs
    for (let k = 0; k < 3; k++) {
      const ky = 0.42 + k * 0.34;
      const blade = addMesh(G.unitBox, M.steelBlade, 0.12, ky, 0.06, rack, OUT_FINE, false);
      blade.scale.set(1.02, 0.045, 0.02);
      blade.rotation.z = 0.04;
      const tsuba = addMesh(trackGeo(new T.CylinderGeometry(0.065, 0.065, 0.02, 8)), M.gold, -0.38, ky - 0.02, 0.06, rack, null, false);
      tsuba.rotation.z = Math.PI * 0.5;
      const hilt = addMesh(G.unitBox, M.vermilion, -0.54, ky - 0.03, 0.06, rack, OUT_FINE, false);
      hilt.scale.set(0.30, 0.045, 0.035);
    }
    // 2 Standing 3D Yari Spears
    for (const sx of [-0.82, 0.82]) {
      const shaft = addMesh(trackGeo(new T.CylinderGeometry(0.024, 0.028, 2.25, 6)), M.cedarDark, sx, 1.12, -0.08, rack, OUT_FINE, false);
      shaft.rotation.z = sx * -0.06;
      addMesh(trackGeo(new T.ConeGeometry(0.055, 0.38, 4)), M.steelBlade, sx * 0.94, 2.38, -0.08, rack, OUT_FINE, false);
      addMesh(trackGeo(new T.ConeGeometry(0.065, 0.18, 7)), M.vermilion, sx * 0.95, 2.16, -0.08, rack, null, false);
    }
    fg.add(rack);

    villageGroup.add(fg);

    const [chimWX, chimWZ] = localToWorldXZ(fx, fz, fRot, furX, furZ - 0.15);
    forgeChimneyTopWorld.set(chimWX, fp.baseY + deckY + 6.1, chimWZ);
    const [anvWX, anvWZ] = localToWorldXZ(fx, fz, fRot, anvX, anvZ);
    forgeAnvilWorld.set(anvWX, fp.baseY + deckY + 1.0, anvWZ);

    // Stamp exact Forge stone floor top height so Renji stands cleanly ON TOP of the plinth
    VILLAGE_SPOTS.renji.y = fp.baseY + deckY;

    // Walkable Renji's Forge deck & front stairs + solid OBB colliders (replaces old loose circles!)
    const forgeHouseIdx = enterableHouses.length;
    const [fBotWX, fBotWZ] = localToWorldXZ(fx, fz, fRot, 0.3, forgeStairs.endZ + 0.18);
    const forgeBotWorldY = groundY(fBotWX, fBotWZ) - 0.05;
    const forgeYMin = fp.baseY + plinthBottom;
    const forgeYMax = fp.baseY + deckY + postH + 1.4;
    const forgePlinthMaxY = fp.baseY + deckY - 0.30;

    createHouseRecord({
      name: 'Renji\'s Forge',
      kind: 'forge',
      cx: fx,
      cz: fz,
      baseY: fp.baseY,
      rotY: fRot,
      w,
      d,
      twoStory: false,
      boundR: Math.hypot(w * 0.5 + 1.2, d * 0.5 + 3.2),
      floor1Y: fp.baseY + deckY,
      floor2Y: null,
      ceilingTopY: fp.baseY + deckY + postH + 2.2,
      insideBounds: {
        minX: -w * 0.48,
        maxX: w * 0.48,
        minZ: -d * 0.44,
        maxZ: d * 0.52,
      },
      surfaces: [
        {
          kind: 'rampZ',
          minX: 0.3 - forgeStairW * 0.5 - 0.16,
          maxX: 0.3 + forgeStairW * 0.5 + 0.16,
          z0: d * 0.5 + 0.45,
          z1: forgeStairs.endZ + 0.18,
          y0: fp.baseY + deckY,
          y1: forgeBotWorldY,
        },
        {
          kind: 'flat',
          minX: -w * 0.5 - 0.16,
          maxX: w * 0.5 + 0.16,
          minZ: -d * 0.5 - 0.16,
          maxZ: d * 0.5 + 0.72,
          y: fp.baseY + deckY,
        },
      ],
      colliders: [
        // Furnace hearth, bellows, anvil, weapon racks & workbenches (resolved before perimeter walls!)
        { cx: furX, cz: furZ, hx: 1.20, hz: 0.96, minY: forgeYMin, maxY: forgeYMax },
        { cx: furX + 1.58, cz: furZ, hx: 0.40, hz: 0.60, minY: fp.baseY + deckY, maxY: fp.baseY + deckY + 1.15 },
        // Heavy Horn Anvil on Oak Stump
        { cx: anvX, cz: anvZ, hx: 0.46, hz: 0.34, minY: fp.baseY + deckY, maxY: fp.baseY + deckY + 1.20 },
        // Weapon Rack, Right Workbench, Grindstone, Water-Quench Barrel & Cooled Katana Rack
        { cx: -2.25, cz: 1.35, hx: 0.85, hz: 0.32, minY: fp.baseY + deckY, maxY: fp.baseY + deckY + 1.65 },
        { cx: 2.86, cz: -1.55, hx: 0.48, hz: 0.78, minY: fp.baseY + deckY, maxY: fp.baseY + deckY + 1.25 },
        { cx: 2.25, cz: -0.35, hx: 0.48, hz: 0.32, minY: fp.baseY + deckY, maxY: fp.baseY + deckY + 1.10 },
        { cx: 1.85, cz: 1.35, hx: 0.36, hz: 0.36, minY: fp.baseY + deckY, maxY: fp.baseY + deckY + 1.05 },
        { cx: 2.68, cz: 1.55, hx: 0.48, hz: 0.30, minY: fp.baseY + deckY, maxY: fp.baseY + deckY + 1.30 },
        // Solid Back Wall (0.36m thick) & Reinforced Left/Right Side Walls (0.36m thick, side-preserving)
        { cx: 0, cz: -d * 0.44, hx: w * 0.5 + 0.12, hz: 0.18, minY: forgeYMin, maxY: forgeYMax, wall: true },
        { cx: -w * 0.46, cz: -0.58, hx: 0.18, hz: 1.92, minY: forgeYMin, maxY: forgeYMax, wall: true },
        { cx: w * 0.46, cz: -0.58, hx: 0.18, hz: 1.92, minY: forgeYMin, maxY: forgeYMax, wall: true },
        // Front heavy timber corner columns
        { cx: -w * 0.46, cz: d * 0.44, hx: 0.18, hz: 0.18, minY: forgeYMin, maxY: forgeYMax },
        { cx: w * 0.46, cz: d * 0.44, hx: 0.18, hz: 0.18, minY: forgeYMin, maxY: forgeYMax },
        // Low stone plinth front skirts flanking stairs (forces stepping up stairs cleanly!)
        { cx: -2.68, cz: d * 0.5 + 0.35, hx: 1.06, hz: 0.42, minY: forgeYMin, maxY: forgePlinthMaxY },
        { cx: 3.00, cz: d * 0.5 + 0.35, hx: 0.76, hz: 0.42, minY: forgeYMin, maxY: forgePlinthMaxY },
      ],
      extClosedGroup: forgeRoofGroup,
      cutawayGroup: null,
      cutWalls: null,
      interior1F: null,
      interior2F: null,
      doorRef: null,
    });

    registerInteriorStation(forgeHouseIdx, fx, fz, fp.baseY, fRot, 0.35, deckY, 1.25, {
      radius: 2.2,
      prompt: '[E] Inspect Renji\'s Master Forge',
      toast: 'Inspected Renji\'s Master Forge — white-hot tamahagane steel rings true!',
      heal: 10,
    });

    buildingsMeta.push({
      name: 'Renji\'s Forge', kind: 'forge', x: fx, z: fz, baseY: fp.baseY, rotY: fRot,
      w, d, verandaD: 0, deckY, floor1LocalY: deckY, wallH1: postH,
      topRoofBaseY: deckY + postH, topW: w + 1.5, topD: d + 1.7, topZOff: 0.15,
      roofRise: 1.55, curveLift: 0.28, extClosedGroup: forgeRoofGroup, interior1F: null,
    });
    buildings.push({ name: 'Renji\'s Forge', kind: 'forge', x: fx, z: fz, r: 4.2 });
  }

  /* --------------------------------------------------------------------------
   * 5D. SAKURA TEAHOUSE & SORA'S ALCHEMY COUNTER (at (17.5, 4.0))
   * -------------------------------------------------------------------------- */
  {
    const tx = 17.5, tz = 4.0, tRot = -Math.PI * 0.5; // Opens West (-X) toward Plaza!
    const w = 6.8, d = 5.0;
    const fp = sampleFootprint(tx, tz, tRot, w * 0.5, d * 0.5, d * 0.5 + 0.4);
    const deckY = Math.max(0.45, fp.maxRel + 0.16);
    const plinthBottom = Math.min(-1.85, fp.minRel - 1.65);
    const plinthH = deckY - plinthBottom;

    const tg = new T.Group();
    tg.position.set(tx, fp.baseY, tz);
    tg.rotation.y = tRot;

    const plinth = addMesh(G.unitBox, M.stone, 0, plinthBottom + plinthH * 0.5, 0.2, tg, OUT_THIN);
    plinth.scale.set(w + 0.4, plinthH, d + 0.8);
    const teaStairW = 4.2;
    const teaStairs = addGroundedStairs(tg, 0, deckY + 0.08, d * 0.5 + 0.65, teaStairW, fp.frontRel, M.stone);

    const deck = addMesh(G.unitBox, M.cedarWarm, 0, deckY + 0.07, 0.2, tg, OUT_FINE);
    deck.scale.set(w + 0.2, 0.14, d + 0.6);

    const wallH = 2.95;
    const floorTeaY = deckY + 0.14;
    const backWall = addMesh(G.unitBox, M.plaster, 0, deckY + wallH * 0.5, -d * 0.42, tg, OUT_THIN);
    backWall.scale.set(w - 0.2, wallH, 0.22);
    // Warm glowing circular marumado round lattice window in back wall
    const maru = addMesh(trackGeo(new T.CylinderGeometry(0.68, 0.68, 0.26, 16)), M.shojiWindow, 1.35, deckY + 1.65, -d * 0.42, tg, OUT_FINE, false);
    maru.rotation.x = Math.PI * 0.5;

    // Vermilion pillars flanking wide central walk-in aisle (no blocking center pillar!)
    for (const [px, pz] of [[-w * 0.46, -d * 0.42], [w * 0.46, -d * 0.42], [-w * 0.46, d * 0.46], [w * 0.46, d * 0.46], [-0.82, d * 0.46], [0.82, d * 0.46]]) {
      const p = addMesh(G.postCyl, M.vermilion, px, deckY + wallH * 0.5, pz, tg, OUT_FINE);
      p.scale.set(1.1, wallH, 1.1);
    }
    // Cedar-and-shoji side walls enclosing left & right flanks while keeping front veranda 100% open!
    for (const sx of [-1, 1]) {
      const sideX = sx * (w * 0.46);
      const lowPanel = addMesh(G.unitBox, M.cedarWarm, sideX, floorTeaY + 0.52, -0.02, tg, OUT_FINE);
      lowPanel.scale.set(0.16, 1.04, d * 0.84);
      const sideLattice = addMesh(G.unitBox, M.shojiWindow, sideX, floorTeaY + 1.76, -0.02, tg, null, false);
      sideLattice.scale.set(0.08, 1.38, d * 0.72);
      const sideTop = addMesh(G.unitBox, M.cedarDark, sideX, floorTeaY + 2.52, -0.02, tg, null, false);
      sideTop.scale.set(0.18, 0.14, d * 0.88);
    }
    // Back wall ikebana calligraphy scroll accent
    const teaScroll = addMesh(G.scrollPlane, M.interiorArt, -0.10, floorTeaY + 1.65, -d * 0.39, tg, null, false);
    teaScroll.scale.set(0.62, 1.18, 1);

    // Tea House Roof inside dynamic cutaway group (hides smoothly when Kaito steps onto deck!)
    const teaRoofGroup = new T.Group();
    teaRoofGroup.userData.dynamic = true;
    const teaRoof = trackGeo(buildCurvedKawaraRoofGeo(T, w + 1.55, d + 1.75, 1.52, 0.32));
    addMesh(teaRoof, M.roofCrimson, 0, deckY + wallH, 0.15, teaRoofGroup, OUT_THIN);
    craft.trimRoof(teaRoofGroup,deckY+wallH,0.15,w+1.55,d+1.75,1.52,0.32,true);
    tg.add(teaRoofGroup);
    dynamicBatchGroups.push(teaRoofGroup);

    // Dual Noren: Alchemy crest on Sora's side (-X local), Sakura crest on Tea side (+X local)
    addNorenCurtain(tg, -w * 0.29, deckY + wallH - 0.16, d * 0.46, 3, M.norenAlchemy);
    addNorenCurtain(tg, w * 0.29, deckY + wallH - 0.16, d * 0.46, 3, M.norenSakura);
    addHangingChochin(tg, -w * 0.44, deckY + wallH - 0.12, d * 0.52, true);
    addHangingChochin(tg, w * 0.44, deckY + wallH - 0.12, d * 0.52, true);

    // SORA'S WOODEN ALCHEMY COUNTER (widened central aisle so Kaito walks up & inside freely!)
    const acX = -1.72, acZ = 1.55;
    const counter = addMesh(G.unitBox, M.cedarWarm, acX, deckY + 0.52, acZ, tg, OUT_FINE);
    counter.scale.set(2.15, 0.92, 0.74);
    const counterTop = addMesh(G.unitBox, M.cedarDark, acX, deckY + 1.00, acZ, tg, OUT_FINE);
    counterTop.scale.set(2.26, 0.08, 0.84);

    // Back potion apothecary shelving rack
    const shelf = addMesh(G.unitBox, M.cedarDark, acX, deckY + 1.38, -d * 0.26, tg, OUT_FINE);
    shelf.scale.set(2.25, 2.15, 0.38);

    const potionMats = [M.potionEmerald, M.potionSakura, M.potionStar, M.potionAzure];
    for (let i = 0; i < 4; i++) {
      const fx = acX - 0.72 + i * 0.42;
      const fy = deckY + 1.16;
      const pf = addMesh(G.flaskSphere, potionMats[i], fx, fy, acZ - 0.06, tg, OUT_FINE, false);
      pf.receiveShadow = false;
      const pn = addMesh(G.flaskNeck, M.glassJar, fx, fy + 0.14, acZ - 0.06, tg, null, false);
      pn.receiveShadow = false;
      // Apothecary shelf bottles
      const sb = addMesh(G.flaskSphere, potionMats[(i + 2) % 4], fx, deckY + 1.55, -d * 0.14, tg, null, false);
      sb.receiveShadow = false;
    }
    addSoftHalo(tg, acX - 0.2, deckY + 1.25, acZ, 0x8ef5ff, 0.95, true, false);

    // Crystal jar & tied parchment scrolls on Sora's counter
    const crystalGem = addMesh(trackGeo(new T.OctahedronGeometry(0.14, 0)), M.potionAzure, acX + 0.76, deckY + 1.20, acZ + 0.08, tg, OUT_FINE, false);
    crystalGem.receiveShadow = false;
    const jarGlass = addMesh(trackGeo(new T.CylinderGeometry(0.18, 0.18, 0.34, 10)), M.glassJar, acX + 0.76, deckY + 1.21, acZ + 0.08, tg, null, false);
    jarGlass.castShadow = false;
    jarGlass.receiveShadow = false;
    for (let s = 0; s < 3; s++) {
      const scr = addMesh(trackGeo(new T.CylinderGeometry(0.045, 0.045, 0.38, 8)), M.whiteRib, acX + 0.72 + (s % 2) * 0.09, deckY + 1.09 + Math.floor(s / 2) * 0.08, acZ - 0.22, tg, OUT_FINE, false);
      scr.rotation.z = Math.PI * 0.5;
    }

    // Tea House Counter on +X local side + cozy tatami seating mat behind tea counter
    const tcX = 1.76, tcZ = 1.45;
    const tc = addMesh(G.unitBox, M.cedarWarm, tcX, deckY + 0.50, tcZ, tg, OUT_FINE);
    tc.scale.set(1.92, 0.88, 0.70);
    // Cast-iron tetsubin kettle on brazier
    addMesh(trackGeo(new T.SphereGeometry(0.18, 10, 8)), M.iron, tcX, deckY + 1.12, tcZ, tg, OUT_FINE, false);
    // Cozy back tea nook mat & furnished Tea Tasting Table + 2 Zabutons + Tea Kettle Shelf!
    addTatamiFloor(tg, 0.45, 2.95, -1.72, 0.65, floorTeaY);
    addCompactTeaNook(tg, 1.68, floorTeaY + 0.04, -0.45, M.zabutonMatcha, M.zabutonCrimson, 0);
    // Low cedar Tea Kettle Shelf under the round marumado window (height 0.86m, clear of window!)
    {
      const ksG = new T.Group();
      ksG.position.set(1.35, floorTeaY + 0.04, -1.78);
      addIntBox(ksG, M.cedarDark, -0.48, 0.42, 0, 0.05, 0.84, 0.32);
      addIntBox(ksG, M.cedarDark, 0.48, 0.42, 0, 0.05, 0.84, 0.32);
      addIntBox(ksG, M.cedarWarm, 0, 0.12, 0, 1.00, 0.04, 0.32);
      addIntBox(ksG, M.cedarWarm, 0, 0.48, 0, 1.00, 0.04, 0.32);
      addIntBox(ksG, M.cedarWarm, 0, 0.82, 0, 1.04, 0.045, 0.34);
      // Cast-iron tetsubin kettle, tea caddies & matcha bowls
      const tk = addMesh(G.kettleBody, M.iron, -0.24, 0.94, 0, ksG, null, false);
      tk.scale.set(0.76, 0.62, 0.76);
      addMesh(G.vaseCyl, M.ceramicBlue, 0.08, 0.96, 0, ksG, null, false);
      addMesh(G.cupCyl, M.dangoGreen, 0.30, 0.88, -0.05, ksG, null, false);
      addMesh(G.cupCyl, M.ceramicCream, 0.34, 0.88, 0.07, ksG, null, false);
      addIntBox(ksG, M.lacquerRed, -0.20, 0.57, 0, 0.24, 0.14, 0.20);
      addMesh(G.vaseCyl, M.ceramicCream, 0.22, 0.62, 0, ksG, null, false);
      tg.add(ksG);
    }
    addAndonLamp(tg, 2.68, floorTeaY + 0.04, -1.42);

    // Washbasin Sink & Herb Preparation Rack behind Sora's Alchemy Counter (clear of aisle & shelf!)
    {
      // Ceramic Washbasin Sink on cedar stand at (-2.82, +0.42) facing +X
      const wbG = new T.Group();
      wbG.position.set(-2.82, floorTeaY, 0.42);
      wbG.rotation.y = Math.PI * 0.5;
      addIntBox(wbG, M.cedarDark, 0, 0.36, 0, 0.62, 0.70, 0.42);
      addIntBox(wbG, M.cedarWarm, 0, 0.73, 0, 0.66, 0.045, 0.46);
      addIntBox(wbG, M.ceramicCream, -0.06, 0.80, 0, 0.36, 0.13, 0.28);
      addIntBox(wbG, M.bathWater, -0.06, 0.85, 0, 0.28, 0.025, 0.20);
      addIntBox(wbG, M.bamboo, -0.06, 0.95, -0.17, 0.04, 0.32, 0.04);
      addIntBox(wbG, M.bamboo, -0.06, 1.09, -0.09, 0.036, 0.036, 0.18);
      addIntBox(wbG, M.futonCream, 0.22, 0.78, 0.04, 0.16, 0.045, 0.22);
      tg.add(wbG);

      // Herb Preparation & Drying Rack at (-2.82, -0.46) facing +X
      addMinkaCraftCorner(tg, -2.82, floorTeaY, -0.46, Math.PI * 0.5, 1);
    }

    villageGroup.add(tg);

    // Walkable Tea House stairs & deck + exact OBB colliders (solid walls, corner/aisle pillars, counters & furnishings!)
    const teaHouseIdx = enterableHouses.length;
    const [tBotWX, tBotWZ] = localToWorldXZ(tx, tz, tRot, 0, teaStairs.endZ + 0.18);
    const teaBotWorldY = groundY(tBotWX, tBotWZ) - 0.05;
    const teaYMin = fp.baseY + plinthBottom;
    const teaYMax = fp.baseY + floorTeaY + wallH + 1.0;
    const teaPlinthMaxY = fp.baseY + floorTeaY - 0.34;
    createHouseRecord({
      name: 'Sora\'s Teahouse & Alchemy',
      kind: 'teahouse',
      cx: tx,
      cz: tz,
      baseY: fp.baseY,
      rotY: tRot,
      w,
      d,
      twoStory: false,
      boundR: Math.hypot(w * 0.5 + 1.0, d * 0.5 + 2.8),
      floor1Y: fp.baseY + floorTeaY,
      floor2Y: null,
      ceilingTopY: fp.baseY + floorTeaY + wallH + 1.6,
      insideBounds: {
        minX: -w * 0.48,
        maxX: w * 0.48,
        minZ: -d * 0.42,
        maxZ: d * 0.45,
      },
      surfaces: [
        {
          kind: 'rampZ',
          minX: -teaStairW * 0.5 - 0.16,
          maxX: teaStairW * 0.5 + 0.16,
          z0: d * 0.5 + 0.35,
          z1: teaStairs.endZ + 0.18,
          y0: fp.baseY + floorTeaY,
          y1: teaBotWorldY,
        },
        {
          kind: 'flat',
          minX: -w * 0.5 - 0.10,
          maxX: w * 0.5 + 0.10,
          minZ: -d * 0.5 - 0.10,
          maxZ: d * 0.5 + 0.52,
          y: fp.baseY + floorTeaY,
        },
      ],
      colliders: [
        // Back apothecary shelf, Alchemy counter, Tea counter & interior furnishings (resolved before perimeter walls!)
        { cx: acX, cz: -d * 0.34, hx: 1.15, hz: 0.36, minY: teaYMin, maxY: teaYMax },
        { cx: acX, cz: acZ, hx: 1.12, hz: 0.42, minY: teaYMin, maxY: teaYMax },
        { cx: tcX, cz: tcZ, hx: 0.98, hz: 0.38, minY: teaYMin, maxY: teaYMax },
        { cx: 1.68, cz: -0.45, hx: 0.42, hz: 0.28, minY: fp.baseY + floorTeaY, maxY: fp.baseY + floorTeaY + 0.55 },
        { cx: 1.35, cz: -1.92, hx: 0.50, hz: 0.32, minY: fp.baseY + floorTeaY, maxY: fp.baseY + floorTeaY + 1.05 },
        { cx: -2.92, cz: -0.02, hx: 0.34, hz: 0.86, minY: fp.baseY + floorTeaY, maxY: fp.baseY + floorTeaY + 1.40 },
        // Solid Back Wall (0.36m thick) + Left & Right Side Walls (0.34m thick, overlapping corners, side-preserving)
        { cx: 0, cz: -d * 0.42, hx: w * 0.5 + 0.10, hz: 0.18, minY: teaYMin, maxY: teaYMax, wall: true },
        { cx: -w * 0.46, cz: 0.02, hx: 0.17, hz: d * 0.47, minY: teaYMin, maxY: teaYMax, wall: true },
        { cx: w * 0.46, cz: 0.02, hx: 0.17, hz: d * 0.47, minY: teaYMin, maxY: teaYMax, wall: true },
        // Front Corner Pillars & Central Entrance Aisle Pillars (1.36m clear central walkway!)
        { cx: -w * 0.46, cz: d * 0.46, hx: 0.18, hz: 0.18, minY: teaYMin, maxY: teaYMax },
        { cx: w * 0.46, cz: d * 0.46, hx: 0.18, hz: 0.18, minY: teaYMin, maxY: teaYMax },
        { cx: -0.82, cz: d * 0.46, hx: 0.14, hz: 0.14, minY: teaYMin, maxY: teaYMax },
        { cx: 0.82, cz: d * 0.46, hx: 0.14, hz: 0.14, minY: teaYMin, maxY: teaYMax },
        // Low plinth front skirts flanking stairs
        { cx: -2.85, cz: d * 0.5 + 0.30, hx: 0.72, hz: 0.36, minY: teaYMin, maxY: teaPlinthMaxY },
        { cx: 2.85, cz: d * 0.5 + 0.30, hx: 0.72, hz: 0.36, minY: teaYMin, maxY: teaPlinthMaxY },
      ],
      extClosedGroup: teaRoofGroup,
      cutawayGroup: null,
      cutWalls: null,
      interior1F: null,
      interior2F: null,
      doorRef: null,
    });

    registerInteriorStation(teaHouseIdx, tx, tz, fp.baseY, tRot, 1.68, floorTeaY + 0.04, 0.22, {
      radius: 1.9,
      prompt: '[E] Brew Matcha Tea (+15 HP)',
      toast: 'Enjoyed freshly brewed Sakura Matcha Tea (+15 HP)',
      heal: 15,
    });
    buildingsMeta.push({
      name: 'Sora\'s Teahouse & Alchemy', kind: 'teahouse', x: tx, z: tz, baseY: fp.baseY, rotY: tRot,
      w, d, verandaD: 0, deckY, floor1LocalY: floorTeaY, wallH1: wallH,
      topRoofBaseY: deckY + wallH, topW: w + 1.55, topD: d + 1.75, topZOff: 0.15,
      roofRise: 1.52, curveLift: 0.32, extClosedGroup: teaRoofGroup, interior1F: null,
    });
    buildings.push({ name: 'Sora\'s Teahouse & Alchemy', kind: 'teahouse', x: tx, z: tz, r: 4.1 });

    // OUTDOOR NODATE-GASA CRIMSON PARASOL & RED TEA BENCHES (with 3D Teapot & Hanami Dango!)
    const px = 13.8, pz = 7.8;
    const py = groundY(px, pz);
    const parasolG = new T.Group();
    parasolG.position.set(px, py, pz);

    // Bamboo center pole & stone base
    addMesh(trackGeo(new T.CylinderGeometry(0.28, 0.34, 0.22, 10)), M.stone, 0, 0.11, 0, parasolG, OUT_FINE, false);
    addMesh(trackGeo(new T.CylinderGeometry(0.055, 0.065, 3.35, 8)), M.cedarDark, 0, 1.68, 0, parasolG, OUT_FINE);
    // Crimson nodate-gasa canopy + radial white bamboo ribs
    const umbGeo = trackGeo(new T.ConeGeometry(2.35, 0.68, 16));
    addMesh(umbGeo, M.crimsonCloth, 0, 3.22, 0, parasolG, OUT_THIN);
    const umbInnerGeo = new T.ConeGeometry(2.18, 0.58, 16, 1, true);
    // Flip winding & normals so cream canopy underside batches as FrontSide in B_MAT.solidToon (0 extra draw calls!)
    const uIdx = umbInnerGeo.index;
    if (uIdx) {
      for (let ii = 0; ii < uIdx.count; ii += 3) {
        const b = uIdx.getX(ii + 1);
        uIdx.setX(ii + 1, uIdx.getX(ii + 2));
        uIdx.setX(ii + 2, b);
      }
      uIdx.needsUpdate = true;
    }
    const uNorm = umbInnerGeo.attributes.normal;
    if (uNorm) {
      for (let ii = 0; ii < uNorm.count; ii++) {
        uNorm.setXYZ(ii, -uNorm.getX(ii), -uNorm.getY(ii), -uNorm.getZ(ii));
      }
      uNorm.needsUpdate = true;
    }
    addMesh(trackGeo(umbInnerGeo), M.whiteRib, 0, 3.16, 0, parasolG, null, false);
    addMesh(trackGeo(new T.SphereGeometry(0.09, 8, 6)), M.gold, 0, 3.60, 0, parasolG, OUT_FINE, false);

    // 2 Red-Draped Shōgi Benches with 3D Tea Tray, Teapot, Cups & Tri-Color Hanami Dango Skewers!
    function addTeaBench(bx, bz, brot) {
      const bY = groundY(px + bx, pz + bz) - py;
      const bg = new T.Group();
      bg.position.set(bx, bY, bz);
      bg.rotation.y = brot;
      // Wooden legs extending -0.6m into slope
      for (const lx of [-0.82, 0.82]) {
        for (const lz of [-0.28, 0.28]) {
          const leg = addMesh(G.unitBox, M.cedarDark, lx, 0.02, lz, bg, null, false);
          leg.scale.set(0.09, 0.88, 0.09);
        }
      }
      // Red mōsen cloth-draped bench top & side drapes
      const top = addMesh(G.unitBox, M.crimsonCloth, 0, 0.48, 0, bg, OUT_FINE);
      top.scale.set(1.92, 0.10, 0.74);
      const skirtF = addMesh(G.unitBox, M.crimsonCloth, 0, 0.34, 0.36, bg);
      skirtF.scale.set(1.92, 0.24, 0.03);
      const skirtB = addMesh(G.unitBox, M.crimsonCloth, 0, 0.34, -0.36, bg);
      skirtB.scale.set(1.92, 0.24, 0.03);

      // Lacquered Tea Tray
      const tray = addMesh(G.unitBox, M.cedarDark, 0.12, 0.55, 0, bg, OUT_FINE, false);
      tray.scale.set(0.64, 0.04, 0.44);
      // Kyūsu Teapot & 2 Matcha Cups
      addMesh(trackGeo(new T.SphereGeometry(0.085, 8, 7)), M.iron, -0.04, 0.63, -0.05, bg, OUT_FINE, false);
      addMesh(trackGeo(new T.CylinderGeometry(0.042, 0.034, 0.075, 8)), M.whiteRib, 0.16, 0.61, -0.08, bg, OUT_FINE, false);
      addMesh(trackGeo(new T.CylinderGeometry(0.042, 0.034, 0.075, 8)), M.whiteRib, 0.26, 0.61, 0.06, bg, OUT_FINE, false);

      // Plate of Tri-Color Hanami Dango Skewers (Pink Sakura, White Rice, Green Matcha!)
      const plate = addMesh(trackGeo(new T.CylinderGeometry(0.15, 0.12, 0.025, 10)), M.whiteRib, -0.46, 0.55, 0.04, bg, OUT_FINE, false);
      plate.castShadow = false;
      for (const sz of [-0.04, 0.04]) {
        const stick = addMesh(G.unitBox, M.bamboo, -0.46, 0.58, 0.04 + sz, bg, null, false);
        stick.scale.set(0.28, 0.012, 0.012);
        addMesh(G.dangoBall, M.dangoPink, -0.53, 0.60, 0.04 + sz, bg, OUT_FINE, false);
        addMesh(G.dangoBall, M.dangoWhite, -0.45, 0.60, 0.04 + sz, bg, OUT_FINE, false);
        addMesh(G.dangoBall, M.dangoGreen, -0.37, 0.60, 0.04 + sz, bg, OUT_FINE, false);
      }
      parasolG.add(bg);
    }
    addTeaBench(-1.35, -0.45, 0.42);
    addTeaBench(0.45, 1.45, -1.15);

    villageGroup.add(parasolG);
    addCol(px, pz, 0.55);
  }

  /* --------------------------------------------------------------------------
   * 5E. VILLAGE ELDER'S HALL (Grand 2-Tier Village Elder Hall at (-19.5, -22.5))
   * -------------------------------------------------------------------------- */
  {
    const ex = -19.5, ez = -22.5, eRot = Math.PI * 0.25; // Faces SE toward Sacred Sakura & Torii!
    const w = 9.4, d = 7.4;
    const verandaD = 1.45;
    const fp = sampleFootprint(ex, ez, eRot, w * 0.5, d * 0.5 + verandaD * 0.5, d * 0.5 + verandaD + 1.2);
    const deckY = Math.max(0.95, fp.maxRel + 0.22);
    const plinthBottom = Math.min(-2.2, fp.minRel - 1.8);
    const plinthH = deckY - plinthBottom;

    const eg = new T.Group();
    eg.position.set(ex, fp.baseY, ez);
    eg.rotation.y = eRot;

    // Stately battered Ishigaki castle-stone terrace + grand ceremonial stairs
    const plinth = addMesh(G.unitBox, M.stone, 0, plinthBottom + plinthH * 0.5, verandaD * 0.3, eg, OUT_THIN);
    plinth.scale.set(w + 1.1, plinthH, d + verandaD + 0.8);
    const plinthTrim = addMesh(G.unitBox, M.darkStone, 0, deckY - 0.06, verandaD * 0.3, eg, OUT_FINE);
    plinthTrim.scale.set(w + 1.25, 0.16, d + verandaD + 0.95);

    const elderStairW = 3.3;
    const elderStairs = addGroundedStairs(eg, 0, deckY + 0.12, d * 0.5 + verandaD + 0.28, elderStairW, fp.frontRel, M.stone);

    // Stone cheek-walls & golden giboshi caps flanking grand stairs
    for (const sx of [-1.85, 1.85]) {
      const cw = addMesh(G.unitBox, M.darkStone, sx, deckY * 0.45, d * 0.5 + verandaD + 0.95, eg, OUT_FINE);
      cw.scale.set(0.36, deckY + 0.85, 1.85);
      addMesh(trackGeo(new T.SphereGeometry(0.15, 9, 7)), M.gold, sx, deckY + 0.98, d * 0.5 + verandaD + 1.65, eg, OUT_FINE, false);
    }

    // Wrap-around Veranda (Engawa) + Vermilion Railings
    const eng = addMesh(G.unitBox, M.cedarWarm, 0, deckY + 0.08, verandaD * 0.3, eg, OUT_FINE);
    eng.scale.set(w + 0.85, 0.16, d + verandaD + 0.55);
    for (const sx of [-1, 1]) {
      const rFront = addMesh(G.unitBox, M.vermilion, sx * (w * 0.34), deckY + 0.58, d * 0.5 + verandaD - 0.06, eg, OUT_FINE);
      rFront.scale.set(w * 0.30, 0.10, 0.10);
      const rSide = addMesh(G.unitBox, M.vermilion, sx * (w * 0.5 + 0.35), deckY + 0.58, verandaD * 0.3, eg, OUT_FINE);
      rSide.scale.set(0.10, 0.10, d + verandaD + 0.4);
    }

    // 1st Tier Enterable Grand Hall (Hollow 4-Wall Shell + Cutaway Rig + Sliding Double Doors!)
    const h1 = 3.25;
    const floorE1 = deckY + 0.16;
    const tatamiE1 = floorE1 + 0.04;
    const y1 = floorE1 + h1 * 0.5;
    const wallTE = 0.22;
    const doorHalfWE = 1.12; // Grand 2.24m wide double sliding entrance!
    const doorHE = 2.34;
    const doorTopYE = floorE1 + doorHE;
    const frontZE = d * 0.5 - wallTE * 0.5;
    const backZE = -d * 0.5 + wallTE * 0.5;
    const leftXE = -w * 0.5 + wallTE * 0.5;
    const rightXE = w * 0.5 - wallTE * 0.5;
    const sideSegWE = w * 0.5 - doorHalfWE;

    // Veranda vermilion pillars & corner posts (always visible!)
    for (const px of [-w * 0.48, -w * 0.20, w * 0.20, w * 0.48]) {
      const pF = addMesh(G.postCyl, M.vermilion, px, y1, d * 0.5 + verandaD - 0.08, eg, OUT_FINE);
      pF.scale.set(1.25, h1, 1.25);
    }
    for (const px of [-w * 0.5, w * 0.5]) {
      for (const pz of [-d * 0.5, d * 0.5]) {
        const cp = addMesh(G.unitBox, M.cedarDark, px, y1, pz, eg);
        cp.scale.set(0.22, h1 + 0.06, 0.22);
      }
    }
    // Door threshold runner
    const eShikii = addMesh(G.unitBox, M.cedarDark, 0, floorE1 + 0.015, frontZE + 0.01, eg, null, false);
    eShikii.scale.set(doorHalfWE * 2 + 0.16, 0.03, wallTE + 0.04);

    const eExtClosed = new T.Group();
    eExtClosed.userData.dynamic = true;
    eg.add(eExtClosed);

    const eCutaway = new T.Group();
    eCutaway.userData.dynamic = true;
    eCutaway.visible = false;
    eg.add(eCutaway);

    const eCutWalls = {};
    for (const k of ['F', 'B', 'L', 'R']) {
      const wg = new T.Group();
      wg.userData.dynamic = true;
      eCutaway.add(wg);
      eCutWalls[k] = wg;
    }

    const eInterior = new T.Group();
    eInterior.userData.dynamic = true;
    eg.add(eInterior);

    function addElderWall(sideKey, fn) {
      fn(eExtClosed, true);
      fn(eCutWalls[sideKey], false);
    }

    // Front wall (+Z) with grand doorway cutout + flanking golden shoji screens
    addElderWall('F', (p, isExt) => {
      const out = isExt ? OUT_THIN : null;
      const cs = isExt;
      for (const sx of [-1, 1]) {
        const cxW = sx * (doorHalfWE + sideSegWE * 0.5);
        const seg = addMesh(G.unitBox, M.plaster, cxW, y1, frontZE, p, out, cs);
        seg.scale.set(sideSegWE, h1, wallTE);
        const jb = addMesh(G.unitBox, M.cedarDark, sx * (doorHalfWE + 0.06), floorE1 + doorHE * 0.5, frontZE + 0.02, p, null, cs);
        jb.scale.set(0.13, doorHE, wallTE + 0.06);
        const pW = addMesh(G.unitBox, M.cedarDark, sx * (w * 0.20), y1, d * 0.5 + 0.02, p, null, cs);
        pW.scale.set(0.20, h1, 0.20);
        // Fixed outer flanking shoji screens
        const sideDr = addMesh(G.unitBox, M.shojiWindow, sx * 1.72, floorE1 + 1.22, d * 0.5 + 0.04, p, null, false);
        sideDr.scale.set(0.88, 2.24, 0.06);
        const outerWin = addMesh(G.unitBox, M.shojiWindow, sx * 3.35, floorE1 + 1.56, d * 0.5 + 0.04, p, null, false);
        outerWin.scale.set(1.20, 1.24, 0.06);
      }
      const linH = Math.max(0.25, h1 - doorHE);
      const lin = addMesh(G.unitBox, M.plaster, 0, doorTopYE + linH * 0.5, frontZE, p, out, cs);
      lin.scale.set(doorHalfWE * 2 + 0.06, linH, wallTE);
      const kamoi = addMesh(G.unitBox, M.cedarDark, 0, doorTopYE + 0.05, frontZE + 0.02, p, null, cs);
      kamoi.scale.set(doorHalfWE * 2 + 0.28, 0.13, wallTE + 0.08);
      const topBm = addMesh(G.unitBox, M.cedarDark, 0, floorE1 + h1 - 0.04, d * 0.5 + 0.02, p, null, cs);
      topBm.scale.set(w + 0.24, 0.15, 0.15);
    });

    // Back wall (-Z)
    addElderWall('B', (p, isExt) => {
      const bw = addMesh(G.unitBox, M.plaster, 0, y1, backZE, p, isExt ? OUT_THIN : null, isExt);
      bw.scale.set(w, h1, wallTE);
      const topBm = addMesh(G.unitBox, M.cedarDark, 0, floorE1 + h1 - 0.04, -d * 0.5 - 0.02, p, null, isExt);
      topBm.scale.set(w + 0.24, 0.15, 0.15);
    });

    // Left & Right walls with grand lattice shoji windows
    for (const [key, sx, wxP] of [['L', -1, leftXE], ['R', 1, rightXE]]) {
      addElderWall(key, (p, isExt) => {
        const sw = addMesh(G.unitBox, M.plaster, wxP, y1, 0, p, isExt ? OUT_THIN : null, isExt);
        sw.scale.set(wallTE, h1, d - wallTE * 2 + 0.04);
        for (const wz of [-1.45, 1.45]) {
          const win = addMesh(G.unitBox, M.shojiWindow, sx * (w * 0.5 + 0.03), floorE1 + 1.62, wz, p, null, false);
          win.scale.set(0.06, 1.28, 1.55);
        }
      });
    }

    // Animated Grand Sliding Double Shōji Entrance Doors for Elder Hall
    const elderHouseIdx = enterableHouses.length;
    const eDoorLocalZ = frontZE + 0.02;
    const [eDoorWX, eDoorWZ] = localToWorldXZ(ex, ez, eRot, 0, eDoorLocalZ);
    const elderDoor = {
      houseIdx: elderHouseIdx,
      houseName: 'Village Elder\'s Hall',
      cx: ex,
      cz: ez,
      baseY: fp.baseY,
      rotY: eRot,
      cosR: Math.cos(eRot),
      sinR: Math.sin(eRot),
      worldX: eDoorWX,
      worldY: fp.baseY + floorE1,
      worldZ: eDoorWZ,
      isOpen: false,
      targetOpen: 0,
      openT: 0,
      hiddenByCutaway: false,
      leaves: [
        {
          baseLx: -doorHalfWE * 0.5,
          ly: floorE1 + doorHE * 0.5,
          lz: eDoorLocalZ + 0.025,
          w: doorHalfWE + 0.05,
          h: doorHE - 0.04,
          d: 0.06,
          slideDir: -1,
          slideDist: doorHalfWE * 0.92,
        },
        {
          baseLx: doorHalfWE * 0.5,
          ly: floorE1 + doorHE * 0.5,
          lz: eDoorLocalZ - 0.025,
          w: doorHalfWE + 0.05,
          h: doorHE - 0.04,
          d: 0.06,
          slideDir: 1,
          slideDist: doorHalfWE * 0.92,
        },
      ],
    };
    slidingDoors.push(elderDoor);

    // Lower Tier Curved Kawara Roof + 2nd Tier Noble Chamber & Grand Upper Roof (all inside eExtClosed -> lifts away on entry!)
    const roof1 = trackGeo(buildCurvedKawaraRoofGeo(T, w + 2.2, d + verandaD + 1.9, 1.45, 0.34));
    addMesh(roof1, M.roofSlate, 0, floorE1 + h1, verandaD * 0.3, eExtClosed, OUT_THIN);
    craft.trimRoof(eExtClosed,floorE1+h1,verandaD*0.3,w+2.2,d+verandaD+1.9,1.45,0.34);

    const w2 = w * 0.72, d2 = d * 0.68, h2 = 2.15;
    const base2 = floorE1 + h1 + 0.85;
    const hall2 = addMesh(G.unitBox, M.plaster, 0, base2 + h2 * 0.5, 0, eExtClosed, OUT_THIN);
    hall2.scale.set(w2, h2, d2);
    for (const wx2 of [-1.6, 0, 1.6]) {
      const uw = addMesh(G.unitBox, M.shojiWindow, wx2, base2 + h2 * 0.52, d2 * 0.5 + 0.04, eExtClosed, null, false);
      uw.scale.set(1.02, 1.18, 0.06);
    }
    const roof2 = trackGeo(buildCurvedKawaraRoofGeo(T, w2 + 2.1, d2 + 2.0, 1.68, 0.38));
    addMesh(roof2, M.roofSlate, 0, base2 + h2, 0, eExtClosed, OUT_THIN);
    craft.trimRoof(eExtClosed,base2+h2,0,w2+2.1,d2+2.0,1.68,0.38);

    const ridge2 = addMesh(G.unitBox, M.gold, 0, base2 + h2 + 1.78, 0, eExtClosed, null, false);
    ridge2.scale.set(w2 + 1.6, 0.26, 0.32);
    for (const sx of [-1, 1]) {
      const shachi = addMesh(trackGeo(new T.ConeGeometry(0.24, 0.75, 6)), M.gold, sx * (w2 * 0.5 + 0.82), base2 + h2 + 2.18, 0, eExtClosed, null, false);
      shachi.rotation.z = sx * -0.28;
    }

    // GRAND ELDER HALL CEREMONIAL INTERIOR (Tatami Audience Hall, Elder Dais, Byōbu Screen, Katana Rack!)
    const eInW = w * 0.5 - wallTE - 0.04;
    const eInD = d * 0.5 - wallTE - 0.04;
    addTatamiFloor(eInterior, -eInW, eInW, -eInD, eInD - 0.58, floorE1);
    addIntBox(eInterior, M.lacquerWood, 0, floorE1 + 0.015, eInD - 0.29, eInW * 2, 0.03, 0.58);
    // Ceremonial crimson runner carpet leading from doors to Elder's Dais
    addIntBox(eInterior, M.lacquerRed, 0, tatamiE1 + 0.012, 0.55, 1.65, 0.022, 4.10);
    addIntBox(eInterior, M.gold, -0.78, tatamiE1 + 0.014, 0.55, 0.06, 0.024, 4.10);
    addIntBox(eInterior, M.gold, 0.78, tatamiE1 + 0.014, 0.55, 0.06, 0.024, 4.10);

    // Raised Elder Audience Dais (Jōdan-no-ma, walkable +0.22m step!)
    const daisH = 0.22;
    const daisTopY = tatamiE1 + daisH;
    addIntBox(eInterior, M.cedarDark, 0, tatamiE1 + daisH * 0.5, -2.35, 4.50, daisH, 1.85);
    addTatamiFloor(eInterior, -2.15, 2.15, -3.20, -1.50, daisTopY - 0.04);
    // Grand 3-panel golden Byōbu folding screen + Elder crimson zabuton + red lacquer desk + Katana display
    addByobuScreen(eInterior, 0, daisTopY, -2.92, 0);
    addZabuton(eInterior, 0, daisTopY, -2.35, M.zabutonCrimson, 0);
    addIntBox(eInterior, M.lacquerRed, 0, daisTopY + 0.22, -1.82, 1.38, 0.055, 0.62);
    for (const lx of [-0.58, 0.58]) {
      for (const lz of [-0.24, 0.24]) {
        addIntBox(eInterior, M.cedarDark, lx, daisTopY + 0.10, -1.82 + lz, 0.06, 0.20, 0.06);
      }
    }
    addIntBox(eInterior, M.futonCream, -0.22, daisTopY + 0.27, -1.82, 0.42, 0.03, 0.28);
    addMesh(G.cupCyl, M.ceramicCream, 0.36, daisTopY + 0.29, -1.82, eInterior, null, false);
    addKatanaDisplay(eInterior, -1.48, daisTopY, -2.25, 0.24);
    addKatanaDisplay(eInterior, 1.48, daisTopY, -2.25, -0.24);
    // Twin ceremonial bronze braziers framing front corners of raised dais (clear of rear alcoves!)
    for (const sx of [-2.38, 2.38]) {
      addIntBox(eInterior, M.copper, sx, tatamiE1 + 0.24, -1.45, 0.42, 0.48, 0.42);
      addIntBox(eInterior, M.forgeCoal, sx, tatamiE1 + 0.49, -1.45, 0.24, 0.06, 0.24);
      addSoftHalo(eInterior, sx, tatamiE1 + 0.62, -1.45, 0xffaa44, 0.88, true, false);
    }

    // Rear-Left & Rear-Right Private Fusuma Partitions (leaving central crimson aisle x in [-1.3,+1.3] & dais 100% open!)
    addFusumaDivider(eInterior, -3.54, tatamiE1, 0.04, 1.40, 2.02, 0);
    addFusumaDivider(eInterior, 3.54, tatamiE1, 0.04, 1.40, 2.02, 0);

    // Behind Left Rear Fusuma: Elder's Private Bedroom & Calligraphy Study Alcove
    addBedroomNook(eInterior, -3.44, tatamiE1, -2.42, 0, M.futonQuilt, false);
    addStudyDesk(eInterior, -3.76, tatamiE1, -0.78, Math.PI * 0.5, M.zabutonCrimson);

    // Behind Right Rear Fusuma: Elder's Hinoki Ofuro Bath, Washroom & Tea Kitchenette
    addJapaneseBathCorner(eInterior, 3.50, tatamiE1, -2.62, 0);
    addJapaneseKitchenette(eInterior, 3.90, tatamiE1, -0.91, -Math.PI * 0.5);

    // Council seating wings (zabuton cushions + low wooden tables + pottery shelves + andon lamps)
    for (const sx of [-1, 1]) {
      for (const cz of [-0.45, 0.55, 1.55]) {
        addZabuton(eInterior, sx * 2.15, tatamiE1, cz, sx < 0 ? M.zabutonIndigo : M.zabutonCrimson, 0);
      }
      addIntBox(eInterior, M.lacquerWood, sx * 1.48, tatamiE1 + 0.26, 0.55, 0.46, 0.045, 2.65);
      addIntBox(eInterior, M.cedarDark, sx * 1.48, tatamiE1 + 0.12, -0.60, 0.42, 0.24, 0.07);
      addIntBox(eInterior, M.cedarDark, sx * 1.48, tatamiE1 + 0.12, 1.70, 0.42, 0.24, 0.07);
      addPotteryShelf(eInterior, sx * 3.95, tatamiE1, 1.35, sx < 0 ? Math.PI * 0.5 : -Math.PI * 0.5);
      addAndonLamp(eInterior, sx * 3.75, floorE1 + 0.03, 2.85);
      addAndonLamp(eInterior, sx * 2.85, tatamiE1, 0.45);
      // Twin Getabako Shoe Cabinets flanking front entrance (strictly outside |x| > 1.35!)
      addGetabako(eInterior, sx * 2.25, floorE1 + 0.03, 3.08, Math.PI);
    }

    // Twin Ceremonial Nobori Banners & Swaying Lanterns flanking Elder Hall Stairs
    for (const sx of [-2.65, 2.65]) {
      const bz = d * 0.5 + verandaD + 0.95;
      const bGround = groundY(...localToWorldXZ(ex, ez, eRot, sx, bz)) - fp.baseY;
      addMesh(trackGeo(new T.CylinderGeometry(0.055, 0.07, 4.4, 8)), M.cedarDark, sx, bGround + 2.2, bz, eg, OUT_FINE);
      addMesh(trackGeo(new T.SphereGeometry(0.11, 8, 6)), M.gold, sx, bGround + 4.46, bz, eg, OUT_FINE, false);
      const topArm = addMesh(G.unitBox, M.cedarDark, sx + (sx > 0 ? 0.36 : -0.36), bGround + 4.28, bz, eg, null, false);
      topArm.scale.set(0.74, 0.05, 0.05);
      registerSwayingCloth(eg, sx + (sx > 0 ? 0.36 : -0.36), bGround + 4.25, bz, G.bannerPanel, M.norenElder, swaySeed(sx, bz, 3), 0.09, false);

      addHangingChochin(eg, sx * 0.88, deckY + h1 - 0.05, d * 0.5 + verandaD + 0.05, true);
    }

    villageGroup.add(eg);

    // Elder Hall Walkable Surfaces & Exact Oriented-Box Colliders (widened 0.36m walls + full furniture & partition colliders!)
    const [eStBotWX, eStBotWZ] = localToWorldXZ(ex, ez, eRot, 0, elderStairs.endZ + 0.18);
    const eStBotWorldY = groundY(eStBotWX, eStBotWZ) - 0.05;
    const eYMin = fp.baseY + plinthBottom;
    const eYMax = fp.baseY + floorE1 + h1 + 0.8;
    const ePlinthMaxY = fp.baseY + floorE1 - 0.38;
    const eFurnY = fp.baseY + tatamiE1;
    const eDaisY = fp.baseY + daisTopY;
    const eWallHalf = 0.18; // 0.36m anti-clip exterior wall thickness

    dynamicBatchGroups.push(eExtClosed, eInterior, eCutWalls.F, eCutWalls.B, eCutWalls.L, eCutWalls.R);

    createHouseRecord({
      name: 'Village Elder\'s Hall',
      kind: 'hall',
      cx: ex,
      cz: ez,
      baseY: fp.baseY,
      rotY: eRot,
      w,
      d,
      twoStory: false,
      boundR: Math.hypot(w * 0.5 + 1.6, d * 0.5 + verandaD + 3.6),
      floor1Y: fp.baseY + floorE1,
      floor2Y: null,
      ceilingTopY: fp.baseY + base2 + h2 + 2.2,
      insideBounds: {
        minX: -w * 0.5 + 0.08,
        maxX: w * 0.5 - 0.08,
        minZ: -d * 0.5 + 0.08,
        maxZ: d * 0.5 - 0.08,
      },
      surfaces: [
        // Grand ceremonial stone stairs ramp
        {
          kind: 'rampZ',
          minX: -elderStairW * 0.5 - 0.12,
          maxX: elderStairW * 0.5 + 0.12,
          z0: d * 0.5 + verandaD - 0.12,
          z1: elderStairs.endZ + 0.18,
          y0: fp.baseY + floorE1,
          y1: eStBotWorldY,
        },
        // Wrap-around engawa deck & 1F hall floor
        {
          kind: 'flat',
          minX: -w * 0.5 - 0.42,
          maxX: w * 0.5 + 0.42,
          minZ: -d * 0.5 - 0.32,
          maxZ: d * 0.5 + verandaD + 0.25,
          y: fp.baseY + floorE1,
        },
        // Tatami hall floor
        {
          kind: 'flat',
          minX: -eInW,
          maxX: eInW,
          minZ: -eInD,
          maxZ: eInD - 0.54,
          y: fp.baseY + tatamiE1,
        },
        // Walkable elevated Elder Audience Dais (+0.22m step!)
        {
          kind: 'flat',
          minX: -2.25,
          maxX: 2.25,
          minZ: -3.28,
          maxZ: -1.42,
          y: fp.baseY + daisTopY,
        },
      ],
      colliders: [
        // Interior furniture & partition colliders (resolved before perimeter walls, flush to backing walls!)
        { cx: 0, cz: -3.18, hx: 1.32, hz: 0.42, minY: eDaisY, maxY: eDaisY + 1.80 },           // Golden Byobu screen
        { cx: 0, cz: -1.82, hx: 0.66, hz: 0.28, minY: eDaisY, maxY: eDaisY + 0.65 },           // Elder dais desk
        { cx: -2.38, cz: -1.45, hx: 0.22, hz: 0.22, minY: eFurnY, maxY: eFurnY + 0.75 },       // Left bronze brazier
        { cx: 2.38, cz: -1.45, hx: 0.22, hz: 0.22, minY: eFurnY, maxY: eFurnY + 0.75 },        // Right bronze brazier
        { cx: -3.54, cz: 0.04, hx: 0.70, hz: 0.12, minY: eFurnY, maxY: eFurnY + 2.10 },        // Left fusuma partition
        { cx: 3.54, cz: 0.04, hx: 0.70, hz: 0.12, minY: eFurnY, maxY: eFurnY + 2.10 },         // Right fusuma partition
        { cx: -3.89, cz: -2.61, hx: 0.71, hz: 0.99, minY: eFurnY, maxY: eFurnY + 0.85 },       // Elder private futon bed
        { cx: -4.16, cz: -0.78, hx: 0.44, hz: 0.44, minY: eFurnY, maxY: eFurnY + 0.65 },       // Elder study desk
        { cx: 3.89, cz: -2.86, hx: 0.71, hz: 0.74, minY: eFurnY, maxY: eFurnY + 1.55 },        // Elder hinoki bath
        { cx: 3.80, cz: -2.03, hx: 0.44, hz: 0.07, minY: eFurnY, maxY: eFurnY + 1.60 },        // Bath privacy screen
        { cx: 4.10, cz: -0.91, hx: 0.50, hz: 0.76, minY: eFurnY, maxY: eFurnY + 1.60 },        // Elder kitchenette
        { cx: -1.48, cz: 0.55, hx: 0.22, hz: 1.28, minY: eFurnY, maxY: eFurnY + 0.55 },        // Left council table
        { cx: 1.48, cz: 0.55, hx: 0.22, hz: 1.28, minY: eFurnY, maxY: eFurnY + 0.55 },         // Right council table
        { cx: -4.19, cz: 1.35, hx: 0.41, hz: 0.52, minY: eFurnY, maxY: eFurnY + 1.50 },        // Left pottery shelf
        { cx: 4.19, cz: 1.35, hx: 0.41, hz: 0.52, minY: eFurnY, maxY: eFurnY + 1.50 },         // Right pottery shelf
        { cx: -2.25, cz: 3.27, hx: 0.46, hz: 0.33, minY: eFurnY, maxY: eFurnY + 1.05 },        // Left getabako
        { cx: 2.25, cz: 3.27, hx: 0.46, hz: 0.33, minY: eFurnY, maxY: eFurnY + 1.05 },         // Right getabako
        // Back, Left, Right hall walls (0.36m thick + overlapping corners + side-preserving wall flag)
        { cx: 0, cz: backZE, hx: w * 0.5 + 0.12, hz: eWallHalf, minY: eYMin, maxY: eYMax, wall: true },
        { cx: leftXE, cz: 0, hx: eWallHalf, hz: d * 0.5 + 0.12, minY: eYMin, maxY: eYMax, wall: true },
        { cx: rightXE, cz: 0, hx: eWallHalf, hz: d * 0.5 + 0.12, minY: eYMin, maxY: eYMax, wall: true },
        // Front wall left & right of grand doorway
        { cx: -(doorHalfWE + sideSegWE * 0.5), cz: frontZE, hx: sideSegWE * 0.5 + 0.04, hz: eWallHalf, minY: eYMin, maxY: eYMax, wall: true },
        { cx: (doorHalfWE + sideSegWE * 0.5), cz: frontZE, hx: sideSegWE * 0.5 + 0.04, hz: eWallHalf, minY: eYMin, maxY: eYMax, wall: true },
        // Sliding double doors collider (0.36m thick, blocks ONLY when closed!)
        { cx: 0, cz: frontZE, hx: doorHalfWE + 0.08, hz: eWallHalf, minY: eYMin, maxY: eYMax, doorRef: elderDoor, wall: true },
        // 2nd-tier noble upper chamber solid exterior block (prevents flight clipping through upper tier!)
        { cx: 0, cz: 0, hx: w2 * 0.5 + 0.10, hz: d2 * 0.5 + 0.10, minY: fp.baseY + floorE1 + h1 + 0.2, maxY: fp.baseY + base2 + h2 + 1.6 },
        // Stair stone cheek-walls flanking grand stairs
        { cx: -1.85, cz: d * 0.5 + verandaD + 0.95, hx: 0.22, hz: 0.95, minY: eYMin, maxY: eYMax },
        { cx: 1.85, cz: d * 0.5 + verandaD + 0.95, hx: 0.22, hz: 0.95, minY: eYMin, maxY: eYMax },
        // Front & side vermilion veranda railings + low plinth sides
        { cx: -w * 0.34, cz: d * 0.5 + verandaD - 0.06, hx: w * 0.16, hz: 0.14, minY: eYMin, maxY: eYMax },
        { cx: w * 0.34, cz: d * 0.5 + verandaD - 0.06, hx: w * 0.16, hz: 0.14, minY: eYMin, maxY: eYMax },
        { cx: -(w * 0.5 + 0.36), cz: verandaD * 0.3, hx: 0.14, hz: (d + verandaD) * 0.5 + 0.2, minY: eYMin, maxY: eYMax },
        { cx: (w * 0.5 + 0.36), cz: verandaD * 0.3, hx: 0.14, hz: (d + verandaD) * 0.5 + 0.2, minY: eYMin, maxY: eYMax },
        // Low plinth front skirts flanking stairs
        { cx: -3.55, cz: d * 0.5 + verandaD * 0.55, hx: 1.75, hz: verandaD * 0.55, minY: eYMin, maxY: ePlinthMaxY },
        { cx: 3.55, cz: d * 0.5 + verandaD * 0.55, hx: 1.75, hz: verandaD * 0.55, minY: eYMin, maxY: ePlinthMaxY },
      ],
      extClosedGroup: eExtClosed,
      cutawayGroup: eCutaway,
      cutWalls: eCutWalls,
      interior1F: eInterior,
      interior2F: null,
      doorRef: elderDoor,
    });

    // Interactive [E] stations inside Elder's Hall
    registerInteriorStation(elderHouseIdx, ex, ez, fp.baseY, eRot, -2.78, tatamiE1, -2.35, {
      prompt: '[E] Rest on Futon (+30 HP)',
      toast: 'Rested in the Elder\'s quiet chamber (+30 HP)',
      heal: 30,
    });
    registerInteriorStation(elderHouseIdx, ex, ez, fp.baseY, eRot, 2.78, tatamiE1, -2.15, {
      prompt: '[E] Soak in Hinoki Bath (+25 HP)',
      toast: 'Soaked in the Elder\'s fragrant hinoki bath (+25 HP)',
      heal: 25,
    });
    registerInteriorStation(elderHouseIdx, ex, ez, fp.baseY, eRot, 0.0, tatamiE1, 0.55, {
      prompt: '[E] Brew Matcha Tea (+15 HP)',
      toast: 'Shared ceremonial matcha tea in the Elder\'s Hall (+15 HP)',
      heal: 15,
    });
    buildingsMeta.push({
      name: 'Village Elder\'s Hall', kind: 'hall', x: ex, z: ez, baseY: fp.baseY, rotY: eRot,
      w, d, verandaD, deckY, floor1LocalY: floorE1, wallH1: h1,
      lowerRoofY: floorE1 + h1,
      topRoofBaseY: base2 + h2, topW: w2 + 2.1, topD: d2 + 2.0, topZOff: 0,
      roofRise: 1.68, curveLift: 0.38, extClosedGroup: eExtClosed, interior1F: eInterior,
    });
    buildings.push({ name: 'Village Elder\'s Hall', kind: 'hall', x: ex, z: ez, r: 5.4 });
  }

  /* --------------------------------------------------------------------------
   * 5F. ANCIENT STONE WELL (Roofed Stone Village Well at (-10.5, 9.5))
   * -------------------------------------------------------------------------- */
  {
    const wx = -10.5, wz = 9.5;
    const wy = groundY(wx, wz);
    const wg = new T.Group();
    wg.position.set(wx, wy, wz);
    wg.rotation.y = 0.48;

    // Grounded octagonal stone step & mortared well curb
    addMesh(trackGeo(new T.CylinderGeometry(1.45, 1.62, 1.4, 8)), M.darkStone, 0, -0.52, 0, wg, OUT_THIN);
    addMesh(trackGeo(new T.CylinderGeometry(0.95, 1.02, 0.92, 8)), M.stone, 0, 0.58, 0, wg, OUT_THIN);
    addMesh(trackGeo(new T.TorusGeometry(0.92, 0.11, 7, 8)), M.darkStone, 0, 1.04, 0, wg, OUT_FINE).rotation.x = Math.PI * 0.5;
    const wellWater = addMesh(trackGeo(new T.CylinderGeometry(0.78, 0.78, 0.05, 10)), M.waterWell, 0, 0.72, 0, wg, null, false);
    wellWater.receiveShadow = false;

    // Twin cedar pillars, windlass roller, crank & swaying oak bucket
    for (const sx of [-0.96, 0.96]) {
      const p = addMesh(G.postCyl, M.cedarDark, sx, 1.62, 0, wg, OUT_FINE);
      p.scale.set(1.1, 2.85, 1.1);
    }
    const axle = addMesh(trackGeo(new T.CylinderGeometry(0.09, 0.09, 2.05, 8)), M.cedarWarm, 0, 2.22, 0, wg, OUT_FINE, false);
    axle.rotation.z = Math.PI * 0.5;
    const ropeCoil = addMesh(trackGeo(new T.CylinderGeometry(0.14, 0.14, 0.42, 10)), M.straw, 0, 2.22, 0, wg, OUT_FINE, false);
    ropeCoil.rotation.z = Math.PI * 0.5;

    const wellBucketHolder = new T.Group();
    wellBucketHolder.position.set(wx, wy + 2.22, wz);
    wellBucketHolder.rotation.y = 0.48;
    wellBucketHolder.userData.dynamic = true;
    wellBucketGroup = new T.Group();
    wellBucketGroup.userData.dynamic = true;
    const rope = addMesh(G.unitBox, M.straw, 0, -0.45, 0, wellBucketGroup, null, false);
    rope.scale.set(0.03, 0.90, 0.03);
    addMesh(trackGeo(new T.CylinderGeometry(0.17, 0.14, 0.28, 8)), M.cedarWarm, 0, -0.95, 0, wellBucketGroup, OUT_FINE, false);
    wellBucketHolder.add(wellBucketGroup);
    villageGroup.add(wellBucketHolder);

    const wellRoof = trackGeo(buildCurvedKawaraRoofGeo(T, 2.75, 2.35, 0.88, 0.22));
    addMesh(wellRoof, M.roofSlate, 0, 2.95, 0, wg, OUT_THIN);
    craft.trimRoof(wg,2.95,0,2.75,2.35,0.88,0.22);

    villageGroup.add(wg);
    addCol(wx, wz, 1.35);
    buildings.push({ name: 'Ancient Stone Well', kind: 'well', x: wx, z: wz, r: 1.6 });
  }

  /* --------------------------------------------------------------------------
   * 5G. TIMBER WATCHTOWER (Enterable Guardhouse + Climbable Interior Stairs at (-5.6, -35.5))
   * -------------------------------------------------------------------------- */
  {
    const tx = -5.6, tz = -35.5, tRot = 0.18;
    const wtW = 3.8, wtD = 3.8;
    const fp = sampleFootprint(tx, tz, tRot, wtW * 0.5 + 0.2, wtD * 0.5 + 0.2, wtD * 0.5 + 0.5);
    const deckY = Math.max(0.36, fp.maxRel + 0.14);
    const plinthBottom = Math.min(-1.85, fp.minRel - 1.65);
    const plinthH = deckY - plinthBottom;
    const floor1LocalY = deckY + 0.10;
    const deckH = 4.45;
    const roofH = 7.25;
    const guardH = deckH - floor1LocalY;
    const wallT = 0.18;
    const doorHalfW = 0.70; // 1.40m wide guardhouse doorway
    const doorH = 2.15;
    const frontZ = wtD * 0.5 - wallT * 0.5;
    const backZ = -wtD * 0.5 + wallT * 0.5;
    const leftX = -wtW * 0.5 + wallT * 0.5;
    const rightX = wtW * 0.5 - wallT * 0.5;
    const sideSegW = wtW * 0.5 - doorHalfW;

    const tg = new T.Group();
    tg.position.set(tx, fp.baseY, tz);
    tg.rotation.y = tRot;

    // 1. Stone Foundation Plinth + Timber Ground Floor Deck + Grounded Front Entry Steps
    const plinth = addMesh(G.unitBox, M.darkStone, 0, plinthBottom + plinthH * 0.5, 0, tg, OUT_THIN);
    plinth.scale.set(wtW + 0.36, plinthH, wtD + 0.36);
    const baseDeck = addMesh(G.unitBox, M.cedarWarm, 0, deckY + 0.05, 0, tg, OUT_FINE);
    baseDeck.scale.set(wtW + 0.12, 0.10, wtD + 0.12);
    const wtStairW = 1.56;
    const wtEntryStairs = addGroundedStairs(tg, 0, floor1LocalY, wtD * 0.5 + 0.22, wtStairW, fp.frontRel, M.stone);

    // Corner heavy timber framing posts (full height from ground plinth up to lookout roof!)
    for (const sx of [-1, 1]) {
      for (const sz of [-1, 1]) {
        const post1 = addMesh(G.unitBox, M.cedarDark, sx * (wtW * 0.5 - 0.04), floor1LocalY + guardH * 0.5, sz * (wtD * 0.5 - 0.04), tg, OUT_THIN);
        post1.scale.set(0.24, guardH + 0.08, 0.24);
        const uPost = addMesh(G.postCyl, M.cedarDark, sx * 1.58, (deckH + roofH) * 0.5, sz * 1.58, tg, OUT_FINE);
        uPost.scale.set(1.08, roofH - deckH, 1.08);
      }
    }

    // Cutaway & Interior Dynamic Groups for Watchtower
    const wtExtClosed = new T.Group();
    wtExtClosed.userData.dynamic = true;
    tg.add(wtExtClosed);

    const wtCutaway = new T.Group();
    wtCutaway.userData.dynamic = true;
    wtCutaway.visible = false;
    tg.add(wtCutaway);

    const wtCutWalls = {};
    for (const k of ['F', 'B', 'L', 'R']) {
      const wg = new T.Group();
      wg.userData.dynamic = true;
      wtCutaway.add(wg);
      wtCutWalls[k] = wg;
    }

    const wtInterior1F = new T.Group();
    wtInterior1F.userData.dynamic = true;
    tg.add(wtInterior1F);

    const wtInterior2F = new T.Group();
    wtInterior2F.userData.dynamic = true;
    wtInterior2F.visible = false;
    tg.add(wtInterior2F);

    function addWtWall(sideKey, fn) {
      fn(wtExtClosed, true);
      fn(wtCutWalls[sideKey], false);
    }

    const guardMidY = floor1LocalY + guardH * 0.5;
    // Front guardhouse wall (+Z) with doorway opening & lintel
    addWtWall('F', (p, isExt) => {
      const out = isExt ? OUT_THIN : null;
      const cs = isExt;
      for (const sx of [-1, 1]) {
        const cxW = sx * (doorHalfW + sideSegW * 0.5);
        const seg = addMesh(G.unitBox, M.cedarWarm, cxW, guardMidY, frontZ, p, out, cs);
        seg.scale.set(sideSegW, guardH, wallT);
        const jb = addMesh(G.unitBox, M.cedarDark, sx * (doorHalfW + 0.05), floor1LocalY + doorH * 0.5, frontZ + 0.02, p, null, cs);
        jb.scale.set(0.11, doorH, wallT + 0.06);
        // Upper cross-bracing beam accent
        const br = addMesh(G.unitBox, M.cedarDark, cxW, floor1LocalY + guardH - 0.14, wtD * 0.5 + 0.02, p, null, cs);
        br.scale.set(sideSegW + 0.08, 0.14, 0.10);
      }
      const linH = Math.max(0.25, guardH - doorH);
      const lin = addMesh(G.unitBox, M.cedarWarm, 0, floor1LocalY + doorH + linH * 0.5, frontZ, p, out, cs);
      lin.scale.set(doorHalfW * 2 + 0.04, linH, wallT);
      const headBm = addMesh(G.unitBox, M.cedarDark, 0, floor1LocalY + doorH + 0.05, frontZ + 0.02, p, null, cs);
      headBm.scale.set(doorHalfW * 2 + 0.24, 0.12, wallT + 0.06);
      const winTop = addMesh(G.unitBox, M.shojiWindow, 0, floor1LocalY + doorH + linH * 0.55, wtD * 0.5 + 0.02, p, null, false);
      winTop.scale.set(1.10, 0.72, 0.06);
    });

    // Back wall (-Z) & Left/Right side walls with guardhouse windows & exterior X-bracing
    addWtWall('B', (p, isExt) => {
      const bw = addMesh(G.unitBox, M.cedarWarm, 0, guardMidY, backZ, p, isExt ? OUT_THIN : null, isExt);
      bw.scale.set(wtW, guardH, wallT);
      for (const s of [-1, 1]) {
        const xb = addMesh(G.unitBox, M.cedarDark, 0, guardMidY, -wtD * 0.5 - 0.03, p, null, isExt);
        xb.scale.set(2.95, 0.12, 0.09);
        xb.rotation.z = s * 0.76;
      }
    });
    for (const [key, sx, wxP] of [['L', -1, leftX], ['R', 1, rightX]]) {
      addWtWall(key, (p, isExt) => {
        const sw = addMesh(G.unitBox, M.cedarWarm, wxP, guardMidY, 0, p, isExt ? OUT_THIN : null, isExt);
        sw.scale.set(wallT, guardH, wtD - wallT * 2 + 0.04);
        const gw = addMesh(G.unitBox, M.shojiWindow, sx * (wtW * 0.5 + 0.02), floor1LocalY + 1.55, 0.25, p, null, false);
        gw.scale.set(0.06, 0.86, 0.96);
        for (const s of [-1, 1]) {
          const xb = addMesh(G.unitBox, M.cedarDark, sx * (wtW * 0.5 + 0.03), guardMidY, 0, p, null, isExt);
          xb.scale.set(0.09, 0.12, 2.95);
          xb.rotation.x = s * 0.76;
        }
      });
    }

    // Animated Hinged Banded Cedar Timber Door (pivots cleanly outward around left jamb!)
    const wtHouseIdx = enterableHouses.length;
    const wtDoorPivot = new T.Group();
    wtDoorPivot.position.set(-doorHalfW + 0.04, floor1LocalY, frontZ + 0.02);
    wtDoorPivot.userData.dynamic = true;
    const doorLeafW = doorHalfW * 2 - 0.06;
    const leafCx = doorLeafW * 0.5;
    addIntBox(wtDoorPivot, M.cedarDark, leafCx, doorH * 0.5, 0, doorLeafW, doorH - 0.04, 0.075);
    addIntBox(wtDoorPivot, M.cedarWarm, leafCx, doorH * 0.5, 0, doorLeafW - 0.16, doorH - 0.22, 0.088);
    // Horizontal iron strap hinges & brass pull ring
    for (const hy of [0.42, doorH - 0.42]) {
      addIntBox(wtDoorPivot, M.iron, leafCx - 0.14, hy, 0.048, doorLeafW * 0.65, 0.09, 0.025);
      addIntBox(wtDoorPivot, M.iron, leafCx - 0.14, hy, -0.048, doorLeafW * 0.65, 0.09, 0.025);
    }
    addIntBox(wtDoorPivot, M.gold, doorLeafW - 0.18, 1.02, 0.065, 0.09, 0.14, 0.05);
    addIntBox(wtDoorPivot, M.gold, doorLeafW - 0.18, 1.02, -0.065, 0.09, 0.14, 0.05);
    tg.add(wtDoorPivot);
    dynamicBatchGroups.push(wtDoorPivot);

    const [wtDoorWX, wtDoorWZ] = localToWorldXZ(tx, tz, tRot, 0, frontZ + 0.02);
    const wtDoorObj = {
      houseIdx: wtHouseIdx,
      houseName: 'Timber Watchtower',
      cx: tx,
      cz: tz,
      baseY: fp.baseY,
      rotY: tRot,
      cosR: Math.cos(tRot),
      sinR: Math.sin(tRot),
      worldX: wtDoorWX,
      worldY: fp.baseY + floor1LocalY,
      worldZ: wtDoorWZ,
      isOpen: false,
      targetOpen: 0,
      openT: 0,
      hiddenByCutaway: false,
      hinged: true,
      hingePivot: wtDoorPivot,
      openAngle: -Math.PI * 0.56, // Swings cleanly outward (+Z)
      leaves: [],
    };
    slidingDoors.push(wtDoorObj);
    hingedDoors.push(wtDoorObj);

    // 2. Cozy 1F Guardroom Interior + L-Shaped Walkable Interior Wooden Staircase to Upper Lookout Deck!
    const midY = (floor1LocalY + deckH) * 0.5;
    // Woven straw patrol mat in center of guardroom
    addIntBox(wtInterior1F, M.straw, -0.10, floor1LocalY + 0.014, 0.25, 1.95, 0.024, 1.85);
    // Guard Table with Valley Patrol Map Scroll, Inkstone & Brass Lantern (left-front)
    addIntBox(wtInterior1F, M.cedarDark, -1.08, floor1LocalY + 0.36, 0.65, 0.72, 0.70, 0.58);
    addIntBox(wtInterior1F, M.cedarWarm, -1.08, floor1LocalY + 0.73, 0.65, 0.78, 0.05, 0.64);
    addIntBox(wtInterior1F, M.futonCream, -1.06, floor1LocalY + 0.77, 0.65, 0.46, 0.018, 0.36, 0.08);
    addIntBox(wtInterior1F, M.vermilion, -1.16, floor1LocalY + 0.785, 0.58, 0.07, 0.015, 0.07);
    addIntBox(wtInterior1F, M.iron, -0.84, floor1LocalY + 0.78, 0.78, 0.10, 0.03, 0.12);
    addIntBox(wtInterior1F, M.shojiWindow, -1.28, floor1LocalY + 0.90, 0.48, 0.14, 0.24, 0.14);
    addIntBox(wtInterior1F, M.lampGlow, -1.28, floor1LocalY + 0.89, 0.48, 0.07, 0.10, 0.07);
    // Guard Weapon Rack with Yari Spears & Patrol Katana (right-front)
    addIntBox(wtInterior1F, M.cedarDark, 1.38, floor1LocalY + 0.66, 1.05, 0.28, 1.30, 0.78);
    for (const sz of [0.80, 1.05, 1.30]) {
      addIntBox(wtInterior1F, M.cedarWarm, 1.36, floor1LocalY + 0.96, sz, 0.04, 1.85, 0.04);
      addIntBox(wtInterior1F, M.steelBlade, 1.36, floor1LocalY + 1.96, sz, 0.045, 0.32, 0.03);
    }
    addAndonLamp(wtInterior1F, -1.32, floor1LocalY, -1.32);

    // Interior L-Shaped Wooden Staircase:
    // Flight 1 (along Back wall -Z: x from -1.25 -> +0.78, z in [-1.68, -0.80], rising floor1LocalY -> midY)
    {
      const n1 = 8;
      const run1 = 0.78 - (-1.25);
      const rise1 = midY - floor1LocalY;
      for (let i = 0; i < n1; i++) {
        const sx = -1.25 + (i + 0.5) * (run1 / n1);
        const topY = floor1LocalY + (i + 1) * (rise1 / n1);
        const stepH = topY - floor1LocalY;
        addIntBox(wtInterior1F, M.cedarDark, sx, floor1LocalY + stepH * 0.5, -1.24, run1 / n1 + 0.02, stepH, 0.86);
        addIntBox(wtInterior1F, M.cedarWarm, sx, topY - 0.02, -1.24, run1 / n1 + 0.04, 0.045, 0.90);
      }
      // Mid-Landing platform in Back-Right corner (x in [0.76, 1.70], z in [-1.68, -0.78], height midY)
      addIntBox(wtInterior1F, M.cedarDark, 1.23, (floor1LocalY + midY) * 0.5, -1.23, 0.94, midY - floor1LocalY, 0.90);
      addIntBox(wtInterior1F, M.cedarWarm, 1.23, midY - 0.03, -1.23, 0.96, 0.06, 0.92);
      // Flight 2 (along Right wall +X: z from -0.78 -> +1.22, x in [+0.78, +1.68], rising midY -> deckH)
      const n2 = 8;
      const run2 = 1.22 - (-0.78);
      const rise2 = deckH - midY;
      for (let i = 0; i < n2; i++) {
        const sz = -0.78 + (i + 0.5) * (run2 / n2);
        const topY = midY + (i + 1) * (rise2 / n2);
        addIntBox(wtInterior1F, M.cedarDark, 1.23, topY - 0.14, sz, 0.88, 0.24, run2 / n2 + 0.02);
        addIntBox(wtInterior1F, M.cedarWarm, 1.23, topY - 0.02, sz, 0.92, 0.045, run2 / n2 + 0.04);
      }
      // Inner wooden handrail posts along Flight 2
      for (const u of [0.1, 0.5, 0.9]) {
        addIntBox(wtInterior1F, M.cedarDark, 0.78, midY + rise2 * u + 0.45, -0.78 + run2 * u, 0.06, 0.90, 0.06);
      }
    }

    // 3. Upper Lookout Deck (with exact Flight 2 stairwell cutout!), Parapet Railings, Woven Shields & Curved Roof
    function addLookoutDeckShell(parent, isExt) {
      const out = isExt ? OUT_THIN : null;
      const outF = isExt ? OUT_FINE : null;
      // Split lookout deck slabs around Flight 2 opening (x in [0.74, 1.74], z in [-1.70, 1.18])
      // Main left & center slab (x in [-1.85, +0.74], z in [-1.85, +1.85])
      const mainD = addMesh(G.unitBox, M.cedarWarm, -0.555, deckH - 0.09, 0, parent, out, isExt);
      mainD.scale.set(2.59, 0.18, 3.70);
      // Front landing slab at top of Flight 2 (x in [0.74, +1.85], z in [1.18, +1.85])
      const frontD = addMesh(G.unitBox, M.cedarWarm, 1.295, deckH - 0.09, 1.515, parent, outF, isExt);
      frontD.scale.set(1.11, 0.18, 0.67);
      // Interior stairwell safety balustrade on lookout deck (along x = 0.72, z in [-1.62, +1.12])
      addIntBox(parent, M.cedarDark, 0.72, deckH + 0.86, -0.25, 0.08, 0.08, 2.76);
      for (const pz of [-1.58, -0.25, 1.08]) {
        addIntBox(parent, M.cedarDark, 0.72, deckH + 0.44, pz, 0.08, 0.88, 0.08);
      }
      // 4 Defensive Parapet Railings & Woven Shields around perimeter
      for (let side = 0; side < 4; side++) {
        const rg = new T.Group();
        rg.rotation.y = side * Math.PI * 0.5;
        const topR = addMesh(G.unitBox, M.cedarDark, 0, deckH + 0.96, 1.74, rg, outF, isExt);
        topR.scale.set(3.64, 0.12, 0.12);
        const shield = addMesh(G.unitBox, M.straw, 0, deckH + 0.48, 1.74, rg, outF, isExt);
        shield.scale.set(3.42, 0.72, 0.08);
        parent.add(rg);
      }
      // Lookout stool & glowing guard lantern on lookout deck
      addIntBox(parent, M.cedarDark, -1.15, deckH + 0.24, -1.10, 0.46, 0.46, 0.46);
      addAndonLamp(parent, -1.18, deckH, 1.18);
    }
    addLookoutDeckShell(wtExtClosed, true);
    addLookoutDeckShell(wtInterior2F, false);

    // Watchtower Curved Roof (in wtExtClosed so cutaway lifts roof cleanly; eaves & banners stay iconic!)
    const wtRoof = trackGeo(buildCurvedKawaraRoofGeo(T, 4.7, 4.7, 1.48, 0.32));
    addMesh(wtRoof, M.roofSlate, 0, roofH, 0, wtExtClosed, OUT_THIN);
    craft.trimRoof(wtExtClosed, roofH, 0, 4.7, 4.7, 1.48, 0.32);

    // Suspended Ringable Bronze Alarm Bell (stays visible on lookout deck & swings when rung!)
    addIntBox(tg, M.cedarDark, 0, roofH - 0.10, 0, 3.25, 0.14, 0.14);
    watchtowerBellPivot = new T.Group();
    watchtowerBellPivot.position.set(0, roofH - 0.12, 0);
    watchtowerBellPivot.userData.dynamic = true;
    addIntBox(watchtowerBellPivot, M.iron, 0, -0.14, 0, 0.05, 0.26, 0.05);
    addMesh(trackGeo(new T.ConeGeometry(0.32, 0.48, 10)), M.copper, 0, -0.44, 0, watchtowerBellPivot, OUT_FINE, false);
    addMesh(trackGeo(new T.SphereGeometry(0.08, 8, 6)), M.gold, 0, -0.68, 0, watchtowerBellPivot, null, false);
    tg.add(watchtowerBellPivot);

    addHangingChochin(tg, -1.62, roofH - 0.05, 1.62, true);
    addHangingChochin(tg, 1.62, roofH - 0.05, 1.62, true);

    // Tall Banner Mast on Watchtower
    addMesh(trackGeo(new T.CylinderGeometry(0.05, 0.06, 3.2, 7)), M.cedarDark, 1.62, deckH + 1.8, -1.62, tg, OUT_FINE);
    registerSwayingCloth(tg, 1.62, deckH + 3.25, -1.62, G.bannerPanel, M.norenSakura, 1.9, 0.12, false);

    villageGroup.add(tg);

    dynamicBatchGroups.push(wtExtClosed, wtInterior1F, wtInterior2F, wtCutWalls.F, wtCutWalls.B, wtCutWalls.L, wtCutWalls.R);

    // 4. Register Timber Watchtower as Fully Enterable 2-Level Structure (replaces old sealed r=2.05 circle!)
    const [wtStBotWX, wtStBotWZ] = localToWorldXZ(tx, tz, tRot, 0, wtEntryStairs.endZ + 0.18);
    const wtStBotWorldY = groundY(wtStBotWX, wtStBotWZ) - 0.05;
    const wtYMin = fp.baseY + plinthBottom;
    const wt1MaxY = fp.baseY + deckH - 0.16;
    const wt2MinY = fp.baseY + deckH - 0.10;
    const wt2MaxY = fp.baseY + deckH + 1.55;
    const wtWallHalf = 0.17; // 0.34m solid anti-clip walls & railings

    createHouseRecord({
      name: 'Timber Watchtower',
      kind: 'watchtower',
      cx: tx,
      cz: tz,
      baseY: fp.baseY,
      rotY: tRot,
      w: wtW,
      d: wtD,
      twoStory: true,
      boundR: Math.hypot(wtW * 0.5 + 1.0, wtD * 0.5 + 2.6),
      floor1Y: fp.baseY + floor1LocalY,
      floor2Y: fp.baseY + deckH,
      ceilingTopY: fp.baseY + roofH + 1.6,
      insideBounds: {
        minX: -wtW * 0.5 + 0.06,
        maxX: wtW * 0.5 - 0.06,
        minZ: -wtD * 0.5 + 0.06,
        maxZ: wtD * 0.5 - 0.06,
      },
      insideBounds2F: {
        minX: -wtW * 0.5 + 0.04,
        maxX: wtW * 0.5 - 0.04,
        minZ: -wtD * 0.5 + 0.04,
        maxZ: wtD * 0.5 - 0.04,
      },
      surfaces: [
        // Exterior front entry stone steps ramp
        {
          kind: 'rampZ',
          minX: -wtStairW * 0.5 - 0.14,
          maxX: wtStairW * 0.5 + 0.14,
          z0: wtD * 0.5 - 0.05,
          z1: wtEntryStairs.endZ + 0.18,
          y0: fp.baseY + floor1LocalY,
          y1: wtStBotWorldY,
        },
        // 1F Guardroom floor
        {
          kind: 'flat',
          minX: -wtW * 0.5,
          maxX: wtW * 0.5,
          minZ: -wtD * 0.5,
          maxZ: wtD * 0.5 + 0.12,
          y: fp.baseY + floor1LocalY,
        },
        // Interior Stair Flight 1 (along Back wall -Z, climbing Left -> Right)
        {
          kind: 'rampX',
          minZ: -1.72,
          maxZ: -0.76,
          x0: -1.28,
          x1: 0.80,
          y0: fp.baseY + floor1LocalY,
          y1: fp.baseY + midY,
        },
        // Interior Mid-Landing (Back-Right corner)
        {
          kind: 'flat',
          minX: 0.72,
          maxX: 1.74,
          minZ: -1.74,
          maxZ: -0.74,
          y: fp.baseY + midY,
        },
        // Interior Stair Flight 2 (along Right wall +X, climbing Back -> Front to Lookout Deck!)
        {
          kind: 'rampZ',
          minX: 0.74,
          maxX: 1.74,
          z0: -0.82,
          z1: 1.24,
          y0: fp.baseY + midY,
          y1: fp.baseY + deckH,
        },
        // Upper Lookout Deck (with exact Flight 2 stairwell cutout!)
        {
          kind: 'flat',
          minX: -1.82,
          maxX: 1.82,
          minZ: -1.82,
          maxZ: 1.82,
          y: fp.baseY + deckH,
          cutMinX: 0.74,
          cutMaxX: 1.74,
          cutMinZ: -1.70,
          cutMaxZ: 1.18,
        },
      ],
      colliders: [
        // 1F Guardroom interior furniture colliders (flush to walls, keeping stairs & doorway wide open!)
        { cx: -1.26, cz: 0.65, hx: 0.56, hz: 0.32, minY: fp.baseY + floor1LocalY, maxY: fp.baseY + floor1LocalY + 0.95 },
        { cx: 1.49, cz: 1.21, hx: 0.33, hz: 0.60, minY: fp.baseY + floor1LocalY, maxY: fp.baseY + floor1LocalY + 1.55 },
        // 1F Guardhouse 4 solid walls (0.34m thick + overlapping corners + side-preserving wall flag)
        { cx: 0, cz: backZ, hx: wtW * 0.5 + 0.12, hz: wtWallHalf, minY: wtYMin, maxY: wt1MaxY, wall: true },
        { cx: leftX, cz: 0, hx: wtWallHalf, hz: wtD * 0.5 + 0.12, minY: wtYMin, maxY: wt1MaxY, wall: true },
        { cx: rightX, cz: 0, hx: wtWallHalf, hz: wtD * 0.5 + 0.12, minY: wtYMin, maxY: wt1MaxY, wall: true },
        { cx: -(doorHalfW + sideSegW * 0.5), cz: frontZ, hx: sideSegW * 0.5 + 0.04, hz: wtWallHalf, minY: wtYMin, maxY: wt1MaxY, wall: true },
        { cx: (doorHalfW + sideSegW * 0.5), cz: frontZ, hx: sideSegW * 0.5 + 0.04, hz: wtWallHalf, minY: wtYMin, maxY: wt1MaxY, wall: true },
        // Hinged Watchtower Door collider (0.34m thick, blocks ONLY when closed!)
        { cx: 0, cz: frontZ, hx: doorHalfW + 0.06, hz: wtWallHalf, minY: wtYMin, maxY: wt1MaxY, doorRef: wtDoorObj, wall: true },
        // Upper Lookout Deck 4 solid parapet railing colliders + interior stairwell safety rail
        { cx: 0, cz: 1.80, hx: 1.96, hz: wtWallHalf, minY: wt2MinY, maxY: wt2MaxY, wall: true },
        { cx: 0, cz: -1.80, hx: 1.96, hz: wtWallHalf, minY: wt2MinY, maxY: wt2MaxY, wall: true },
        { cx: -1.80, cz: 0, hx: wtWallHalf, hz: 1.96, minY: wt2MinY, maxY: wt2MaxY, wall: true },
        { cx: 1.80, cz: 0, hx: wtWallHalf, hz: 1.96, minY: wt2MinY, maxY: wt2MaxY, wall: true },
        { cx: 0.72, cz: -0.25, hx: 0.08, hz: 1.36, minY: wt2MinY, maxY: wt2MaxY },
      ],
      extClosedGroup: wtExtClosed,
      cutawayGroup: wtCutaway,
      cutWalls: wtCutWalls,
      interior1F: wtInterior1F,
      interior2F: wtInterior2F,
      doorRef: wtDoorObj,
    });

    // Interactive [E] Watchtower Alarm Bell on Upper Lookout Deck
    registerInteriorStation(wtHouseIdx, tx, tz, fp.baseY, tRot, 0, deckH, 0.25, {
      radius: 2.3,
      prompt: '[E] Ring Watchtower Bell',
      toast: 'Rang the Sakura Watchtower alarm bell — clear skies over the valley!',
      heal: 0,
      onUse: () => { watchtowerBellSwing = 1.0; },
    });

    buildingsMeta.push({
      name: 'Timber Watchtower', kind: 'watchtower', x: tx, z: tz, baseY: fp.baseY, rotY: tRot,
      w: wtW, d: wtD, verandaD: 0, deckY: deckH, floor1LocalY: floor1LocalY, wallH1: roofH - deckH,
      topRoofBaseY: roofH, topW: 4.7, topD: 4.7, topZOff: 0,
      roofRise: 1.48, curveLift: 0.32, extClosedGroup: wtExtClosed, interior1F: wtInterior1F,
    });
    buildings.push({ name: 'Timber Watchtower', kind: 'watchtower', x: tx, z: tz, r: 2.7 });

    // Flanking North Road Wooden Gate-Posts & Palisade Logs
    for (const gx of [-2.8, 2.8]) {
      const wx = gx, wz = -36.5;
      const gy = groundY(wx, wz);
      const pg = new T.Group();
      pg.position.set(wx, gy, wz);
      addMesh(trackGeo(new T.CylinderGeometry(0.18, 0.22, 3.6, 8)), M.cedarDark, 0, 1.2, 0, pg, OUT_FINE);
      addHangingChochin(pg, gx < 0 ? 0.38 : -0.38, 2.75, 0, true);
      villageGroup.add(pg);
      addCol(wx, wz, 0.45);
    }
  }

  /* --------------------------------------------------------------------------
   * 5H. FESTOONED OVERHEAD PAPER LANTERN GARLANDS (Strung Along Village Lanes)
   * -------------------------------------------------------------------------- */
  const garlandSpans = [
    [-11.8, -1.2, -12.2, -6.8],  // West Forge Entrance Archway
    [-6.2, -4.5, -12.8, -11.5],  // West Cobblestone Lane
    [11.6, 0.8, 10.4, 7.8],      // East Tea & Alchemy Entrance Archway (clear of Mei & red benches)
    [6.5, -4.0, 13.5, -10.5],    // East Artisan Lane
    [-3.6, -18.5, 3.6, -18.5],   // North Torii-to-Watchtower Avenue 1
    [-3.4, -27.2, 3.4, -27.2],   // North Torii-to-Watchtower Avenue 2
    [-4.8, 8.8, 2.2, 9.6],       // South Well Plaza Span
  ];

  {
    const polePostsPlaced = [];
    function ensureLanternPole(wx, wz) {
      for (const [px, pz] of polePostsPlaced) {
        if (Math.hypot(px - wx, pz - wz) < 0.8) return groundY(px, pz) + 4.15;
      }
      polePostsPlaced.push([wx, wz]);
      const gy = groundY(wx, wz);
      const pg = new T.Group();
      pg.position.set(wx, gy, wz);
      addMesh(trackGeo(new T.CylinderGeometry(0.24, 0.30, 1.2, 7)), M.darkStone, 0, -0.35, 0, pg, OUT_FINE);
      addMesh(trackGeo(new T.CylinderGeometry(0.095, 0.12, 4.45, 8)), M.cedarDark, 0, 2.10, 0, pg, OUT_FINE);
      addMesh(trackGeo(new T.SphereGeometry(0.11, 8, 6)), M.gold, 0, 4.38, 0, pg, OUT_FINE, false);
      villageGroup.add(pg);
      addCol(wx, wz, 0.32);
      return gy + 4.15;
    }

    for (let sIdx = 0; sIdx < garlandSpans.length; sIdx++) {
      const [x1, z1, x2, z2] = garlandSpans[sIdx];
      const y1 = ensureLanternPole(x1, z1);
      const y2 = ensureLanternPole(x2, z2);
      const midX = (x1 + x2) * 0.5;
      const midZ = (z1 + z2) * 0.5;
      const midY = (y1 + y2) * 0.5;
      const spanLen = Math.hypot(x2 - x1, z2 - z1);
      const sag = Math.min(0.85, spanLen * 0.09);

      const garlandPivot = new T.Group();
      garlandPivot.position.set(midX, midY, midZ);
      garlandPivot.rotation.y = Math.atan2(x2 - x1, z2 - z1);
      garlandPivot.userData.dynamic = true;

      // Catenary rope segments in local Z [-spanLen/2 .. +spanLen/2] (instanced into garlandRopeIM!)
      const dy = y2 - y1;
      const ropeSegs = 10;
      const ropeLocalMats = [];
      const _rm = new T.Matrix4();
      const _rp = new T.Vector3();
      const _rq = new T.Quaternion();
      const _rs = new T.Vector3();
      const _re = new T.Euler();
      for (let r = 0; r < ropeSegs; r++) {
        const u0 = r / ropeSegs, u1 = (r + 1) / ropeSegs;
        const zA = (u0 - 0.5) * spanLen, zB = (u1 - 0.5) * spanLen;
        const yA = (u0 - 0.5) * dy - Math.sin(u0 * Math.PI) * sag;
        const yB = (u1 - 0.5) * dy - Math.sin(u1 * Math.PI) * sag;
        const sl = Math.hypot(zB - zA, yB - yA);
        _rp.set(0, (yA + yB) * 0.5, (zA + zB) * 0.5);
        _re.set(-Math.atan2(yB - yA, zB - zA), 0, 0);
        _rq.setFromEuler(_re);
        _rs.set(0.03, 0.03, sl + 0.02);
        ropeLocalMats.push(_rm.compose(_rp, _rq, _rs).clone());
      }

      // 5 Colorful Chōchin Paper Lanterns suspended along each garland
      const nLan = 5;
      for (let k = 0; k < nLan; k++) {
        const u = (k + 0.8) / (nLan + 0.6);
        const lz = (u - 0.5) * spanLen;
        const ly = (u - 0.5) * dy - Math.sin(u * Math.PI) * sag;
        addHangingChochin(garlandPivot, 0, ly, lz, k === 2, { kind: 'garland', idx: sIdx });
      }
      villageGroup.add(garlandPivot);
      garlandEntries.push({ group: garlandPivot, ph: sIdx * 1.15, ropeLocalMats });
    }
  }

  /* --------------------------------------------------------------------------
   * 5I. WOODEN HANDCARTS, STACKED CRATES, RICE SACKS & DIRECTIONAL SIGNPOST
   * -------------------------------------------------------------------------- */
  function buildHandcart(wx, wz, rotY) {
    const gy = groundY(wx, wz);
    const cg = new T.Group();
    cg.position.set(wx, gy, wz);
    cg.rotation.y = rotY;

    // Tilted wooden cart bed + side slats + front resting handles
    const bed = new T.Group();
    bed.position.set(0, 0.48, 0);
    bed.rotation.x = 0.14;
    const floor = addMesh(G.unitBox, M.cedarWarm, 0, 0, 0, bed, OUT_FINE);
    floor.scale.set(1.22, 0.09, 1.95);
    for (const sx of [-0.58, 0.58]) {
      const rail = addMesh(G.unitBox, M.cedarDark, sx, 0.24, 0, bed, OUT_FINE);
      rail.scale.set(0.07, 0.36, 1.92);
      const shaft = addMesh(G.unitBox, M.cedarDark, sx * 0.78, -0.02, 1.42, bed, OUT_FINE);
      shaft.scale.set(0.07, 0.07, 1.05);
    }
    // Cargo: Wooden crate + 2 woven straw rice bales (tawara) + ceramic jar
    const crate = addMesh(G.unitBox, M.cedarWarm, -0.22, 0.32, -0.35, bed, OUT_FINE, false);
    crate.scale.set(0.56, 0.52, 0.56);
    addMesh(G.riceBale, M.straw, 0.26, 0.28, 0.25, bed, OUT_FINE, false).rotation.y = 0.25;
    addMesh(G.riceBale, M.straw, 0.18, 0.72, 0.22, bed, OUT_FINE, false).rotation.y = -0.18;

    cg.add(bed);

    // Spoked Wooden Wheels
    for (const sx of [-0.68, 0.68]) {
      const wg = new T.Group();
      wg.position.set(sx, 0.48, -0.12);
      wg.rotation.y = Math.PI * 0.5;
      addMesh(G.wheelTorus, M.cedarDark, 0, 0, 0, wg, OUT_FINE, false);
      for (let sp = 0; sp < 4; sp++) {
        const spoke = addMesh(G.unitBox, M.cedarWarm, 0, 0, 0, wg, null, false);
        spoke.scale.set(0.88, 0.045, 0.045);
        spoke.rotation.z = (sp * Math.PI) / 4;
      }
      cg.add(wg);
    }

    villageGroup.add(cg);
    addCol(wx, wz, 1.05);
  }
  buildHandcart(-12.6, 2.8, 0.62);
  buildHandcart(11.6, -3.4, -0.78);

  // Stacked Crates & Rice Sacks Clutter Clusters
  for (const [cx, cz, ry] of [[-15.8, 1.4, 0.3], [16.2, -1.8, -0.4], [-3.8, -32.2, 0.2]]) {
    const cy = groundY(cx, cz);
    const sg = new T.Group();
    sg.position.set(cx, cy, cz);
    sg.rotation.y = ry;
    const c1 = addMesh(G.unitBox, M.cedarWarm, -0.32, 0.28, 0, sg, OUT_FINE, false);
    c1.scale.set(0.62, 0.62, 0.62);
    const c2 = addMesh(G.unitBox, M.cedarDark, 0.34, 0.24, 0.12, sg, OUT_FINE, false);
    c2.scale.set(0.52, 0.52, 0.52);
    addMesh(G.riceBale, M.straw, -0.05, 0.78, 0.04, sg, OUT_FINE, false);
    villageGroup.add(sg);
    addCol(cx, cz, 0.75);
  }

  // Crossroads Wooden Directional Signpost at (-3.2, -19.5)
  {
    const sx = -3.2, sz = -19.5, sy = groundY(sx, sz);
    const sg = new T.Group();
    sg.position.set(sx, sy, sz);
    addMesh(trackGeo(new T.CylinderGeometry(0.09, 0.11, 2.55, 7)), M.cedarDark, 0, 1.15, 0, sg, OUT_FINE);
    const arms = [[1.65, 0.2], [1.95, -1.35], [2.25, 1.75]];
    for (const [ay, rot] of arms) {
      const ag = new T.Group();
      ag.position.set(0, ay, 0);
      ag.rotation.y = rot;
      const plank = addMesh(G.unitBox, M.cedarWarm, 0.42, 0, 0, ag, OUT_FINE, false);
      plank.scale.set(0.88, 0.19, 0.05);
      sg.add(ag);
    }
    villageGroup.add(sg);
    addCol(sx, sz, 0.35);
  }

  /* --------------------------------------------------------------------------
   * 5J. LAKESIDE WOODEN PIER & MOORED BOBBING ROWBOAT (SW Lagoon (-21.8,39.2)->(-35.5,51.5))
   * -------------------------------------------------------------------------- */
  {
    const x0 = -21.8, z0 = 39.2; // Dry shore (h = -0.39 > WATER_Y + 0.8)
    const x1 = -35.5, z1 = 51.5; // Calm deep lagoon water (h = -1.42)
    const pierLen = Math.hypot(x1 - x0, z1 - z0);
    const pierY = WATER_Y + 0.58;
    const midX = (x0 + x1) * 0.5;
    const midZ = (z0 + z1) * 0.5;
    const pierRot = Math.atan2(x1 - x0, z1 - z0);

    const pg = new T.Group();
    pg.position.set(midX, pierY, midZ);
    pg.rotation.y = pierRot;

    // Shore stone abutment ramp
    const shoreDrop = groundY(x0, z0) - pierY;
    const ramp = addMesh(G.unitBox, M.stone, 0, shoreDrop * 0.5 - 0.35, -pierLen * 0.5 - 0.85, pg, OUT_THIN);
    ramp.scale.set(2.55, 1.25, 2.1);

    // Timber stringers, cross-planks, lakebed pilings & mooring bollards
    for (const sx of [-0.95, 0.95]) {
      const str = addMesh(G.unitBox, M.cedarDark, sx, -0.12, 0, pg, OUT_FINE);
      str.scale.set(0.16, 0.22, pierLen + 0.4);
    }
    const nPlanks = 26;
    for (let i = 0; i < nPlanks; i++) {
      const pz = ((i + 0.5) / nPlanks - 0.5) * pierLen;
      const pl = addMesh(G.unitBox, M.cedarWarm, 0, 0.04, pz, pg, OUT_FINE);
      pl.scale.set(2.35, 0.09, pierLen / nPlanks - 0.08);
    }
    for (let p = 0; p <= 5; p++) {
      const pz = (p / 5 - 0.5) * (pierLen - 1.2);
      for (const sx of [-1.02, 1.02]) {
        const pile = addMesh(G.postCyl, M.cedarDark, sx, -0.95, pz, pg, OUT_FINE);
        pile.scale.set(1.25, 2.75, 1.25);
        if (p === 5 && sx > 0) {
          // Pier lantern post at outer tip!
          const lPost = addMesh(G.postCyl, M.cedarDark, sx, 1.25, pz, pg, OUT_FINE);
          lPost.scale.set(0.95, 2.35, 0.95);
          const arm = addMesh(G.unitBox, M.cedarDark, sx - 0.22, 2.38, pz, pg);
          arm.scale.set(0.52, 0.07, 0.07);
          addHangingChochin(pg, sx - 0.42, 2.35, pz, true);
        }
      }
    }
    villageGroup.add(pg);

    // Moored Wooden Japanese Rowboat (Wasen) floating & bobbing gently beside Pier tip
    const boatX = -37.2, boatZ = 49.6;
    rowboatGroup = new T.Group();
    rowboatGroup.position.set(boatX, WATER_Y - 0.06, boatZ);
    rowboatGroup.rotation.y = pierRot + 0.26;
    rowboatGroup.userData.dynamic = true;

    const hullGeo = trackGeo(buildWasenBoatGeo(T));
    addMesh(hullGeo, M.cedarWarm, 0, 0, 0, rowboatGroup, OUT_THIN);
    for (const bz of [-0.75, 0.45]) {
      const seat = addMesh(G.unitBox, M.cedarDark, 0, 0.34, bz, rowboatGroup, OUT_FINE, false);
      seat.scale.set(1.12, 0.07, 0.32);
    }
    // Resting wooden oar & bow lantern
    const oar = addMesh(G.unitBox, M.cedarDark, 0.22, 0.42, -0.15, rowboatGroup, OUT_FINE, false);
    oar.scale.set(0.06, 0.05, 2.45);
    oar.rotation.y = 0.18;
    addHangingChochin(rowboatGroup, 0, 0.92, 1.85, false, { kind: 'rowboat' });
    const prowPost = addMesh(G.unitBox, M.cedarDark, 0, 0.62, 1.85, rowboatGroup, null, false);
    prowPost.scale.set(0.06, 0.65, 0.06);

    villageGroup.add(rowboatGroup);
    buildings.push({ name: 'Sakura Lake Pier', kind: 'pier', x: midX, z: midZ, r: 4.5 });
  }

  /* --------------------------------------------------------------------------
   * 5K. SHADOW FOREST OUTPOST RUIN / CAMP (at (0.0, -155.5) for Swordsman Haku)
   * -------------------------------------------------------------------------- */
  const OUTPOST_X = 0.0;
  const OUTPOST_Z = -155.5;
  {
    const ox = OUTPOST_X, oz = OUTPOST_Z;
    const oy = groundY(ox, oz);
    const og = new T.Group();
    og.position.set(ox, oy, oz);

    // Ancient mossy flagstone platform (-1.6m deep stone base)
    addMesh(trackGeo(new T.CylinderGeometry(4.2, 4.8, 1.8, 10)), M.darkStone, 0, -0.78, 0, og, OUT_THIN);
    addMesh(trackGeo(new T.CylinderGeometry(3.4, 3.8, 0.22, 10)), M.mossStone, 0, 0.16, 0, og, OUT_FINE);

    // Stamp exact top surface of mossy flagstone platform so Haku stands cleanly ON TOP of it
    VILLAGE_SPOTS.haku.y = oy + 0.27;

    // Broken Ancient Stone Watch-Pillars framing Haku's Dramatic Stance
    for (const sx of [-3.1, 3.1]) {
      const h = sx < 0 ? 3.85 : 2.65;
      const pil = addMesh(G.unitBox, M.mossStone, sx, h * 0.5 - 0.2, -1.6, og, OUT_THIN);
      pil.scale.set(0.88, h + 0.6, 0.88);
      pil.rotation.z = sx * 0.03;
      addCol(ox + sx, oz - 1.6, 0.68);
    }
    // Glowing Violet-Silver Aether Ward Stone Lantern
    const wl = new T.Group();
    wl.position.set(-2.35, 0.22, 0.85);
    addMesh(trackGeo(new T.CylinderGeometry(0.18, 0.26, 1.15, 6)), M.stone, 0, 0.58, 0, wl, OUT_FINE);
    const wardCrystal = addMesh(trackGeo(new T.OctahedronGeometry(0.24, 0)), M.wardBulb, 0, 1.38, 0, wl, OUT_FINE, false);
    wardCrystal.receiveShadow = false;
    addMesh(trackGeo(new T.ConeGeometry(0.52, 0.38, 6)), M.darkStone, 0, 1.78, 0, wl, OUT_FINE);
    addSoftHalo(wl, 0, 1.38, 0, 0xb884ff, 1.35, true, true);
    og.add(wl);
    addCol(ox - 2.35, oz + 0.85, 0.45);

    // Midnight-Indigo Hunter Spear-Banner & Scout Campfire with Log Seat
    addMesh(trackGeo(new T.CylinderGeometry(0.045, 0.055, 3.6, 7)), M.cedarDark, 2.45, 1.8, -0.65, og, OUT_FINE);
    registerSwayingCloth(og, 2.45, 3.45, -0.65, G.bannerPanel, M.norenIndigo, 2.7, 0.10, true);

    // Small glowing scout brazier beside Haku (offset so Haku at (0, -153.2) stands heroically clear!)
    const fzOff = 0.65, fxOff = 1.95;
    addMesh(trackGeo(new T.CylinderGeometry(0.55, 0.65, 0.26, 9)), M.darkStone, fxOff, 0.32, fzOff, og, OUT_FINE);
    const oCoal = addMesh(trackGeo(new T.CylinderGeometry(0.42, 0.46, 0.12, 9)), M.forgeCoal, fxOff, 0.46, fzOff, og, null, false);
    oCoal.receiveShadow = false;
    const ofFlame = addMesh(trackGeo(new T.ConeGeometry(0.22, 0.68, 7)), M.flameCore, ox + fxOff, oy + 0.52, oz + fzOff, outpostGroup, null, false);
    ofFlame.receiveShadow = false;
    ofFlame.userData.dynamic = true;
    outpostFlames.push({ mesh: ofFlame, ph: 3.1, bx: ox + fxOff });
    addSoftHalo(og, fxOff, 0.72, fzOff, 0xff9442, 1.15, true, true);
    addCol(ox + fxOff, oz + fzOff, 0.65);

    outpostGroup.add(og);
    buildings.push({ name: 'Shadow Woods Outpost', kind: 'outpost', x: ox, z: oz, r: 4.2 });
  }

  /* --------------------------------------------------------------------------
   * 5L. FORGE SPARKS & CHIMNEY SMOKE WISP PARTICLES (Zero-Allocation Update!)
   * -------------------------------------------------------------------------- */
  const SMOKE_N = 26;
  const smokePos = new Float32Array(SMOKE_N * 3);
  const smokeCol = new Float32Array(SMOKE_N * 3);
  const smokeData = [];
  const pRng = makeRng(7788);
  for (let i = 0; i < SMOKE_N; i++) {
    const isSpark = i < 12;
    smokeData.push({
      isSpark,
      age: pRng() * 2.5,
      maxAge: isSpark ? (0.9 + pRng() * 0.9) : (2.2 + pRng() * 1.6),
      ang: pRng() * Math.PI * 2,
      rad: isSpark ? (0.08 + pRng() * 0.25) : (0.12 + pRng() * 0.35),
      spd: isSpark ? (1.4 + pRng() * 1.1) : (0.85 + pRng() * 0.55),
    });
  }
  const smokeGeo = new T.BufferGeometry();
  smokeGeo.setAttribute('position', new T.BufferAttribute(smokePos, 3));
  smokeGeo.setAttribute('color', new T.BufferAttribute(smokeCol, 3));
  trackGeo(smokeGeo);
  const smokeMat = trackMat(new T.PointsMaterial({
    size: 0.38,
    map: tex && tex.sparkSprite ? tex.sparkSprite : null,
    vertexColors: true,
    transparent: true,
    opacity: 0.78,
    depthWrite: false,
  }));
  const smokePoints = new T.Points(smokeGeo, smokeMat);
  smokePoints.frustumCulled = false;
  smokePoints.userData.dynamic = true;
  villageGroup.add(smokePoints);

  // Shared Village Plaza Dusk PointLight (warm golden evening ambiance, gentle performance footprint)
  const villageWarmLight = new T.PointLight(0xffb454, 0.12, 28, 1.6);
  villageWarmLight.position.set(0, groundY(0, -4) + 4.5, -4);
  villageWarmLight.userData.dynamic = true;
  villageGroup.add(villageWarmLight);
  duskLights.push({ light: villageWarmLight, dayI: 0.08, nightI: 1.65, ph: 2.1, isOutpost: false });

  /* --------------------------------------------------------------------------
   * 5M. STATIC GEOMETRY BATCHING & DYNAMIC INSTANCING PASS (~1,447 -> <= 40 MESHES!)
   * -------------------------------------------------------------------------- */
  function batchStaticMeshes(targetGroup, skipRootDynamic = false) {
    targetGroup.updateMatrixWorld(true);
    const invTarget = new T.Matrix4().copy(targetGroup.matrixWorld).invert();
    const collected = [];

    function walk(node) {
      if (node !== targetGroup || !skipRootDynamic) {
        if (node !== targetGroup && node.userData && node.userData.dynamic) return;
      }
      if (node.isMesh && !node.isInstancedMesh && !node.isSkinnedMesh && node.geometry && node.material) {
        collected.push(node);
      }
      const ch = node.children;
      for (let i = 0; i < ch.length; i++) walk(ch[i]);
    }
    walk(targetGroup);
    if (collected.length === 0) return;

    const matIds = new Map();
    let nextMatId = 1;
    function getMatId(mat) {
      let id = matIds.get(mat);
      if (!id) { id = nextMatId++; matIds.set(mat, id); }
      return id;
    }

    const buckets = new Map();
    for (let i = 0; i < collected.length; i++) {
      const m = collected[i];
      const remap = BATCH_REMAP.get(m.material);
      const batchMat = remap ? remap.mat : m.material;
      const tintColor = remap ? remap.color : null;
      const key = `${getMatId(batchMat)}|${m.castShadow ? 1 : 0}|${m.receiveShadow ? 1 : 0}`;
      let b = buckets.get(key);
      if (!b) {
        b = {
          mat: batchMat,
          castShadow: !!m.castShadow,
          receiveShadow: !!m.receiveShadow,
          items: [],
          needUV: !!(batchMat.map || batchMat.bumpMap || batchMat.emissiveMap),
          needColor: !!batchMat.vertexColors,
        };
        buckets.set(key, b);
      }
      if (m.geometry.attributes && m.geometry.attributes.uv) b.needUV = true;
      if (m.geometry.attributes && m.geometry.attributes.color) b.needColor = true;
      b.items.push({ mesh: m, tintColor });
    }

    const _relMat = new T.Matrix4();
    const _normMat = new T.Matrix3();
    const _v = new T.Vector3();
    const _n = new T.Vector3();

    for (const b of buckets.values()) {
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
        prepared.push({ mesh: it.mesh, tintColor: it.tintColor, g, tempGeo });
      }
      if (totalVerts === 0) continue;

      const posArr = new Float32Array(totalVerts * 3);
      const normArr = new Float32Array(totalVerts * 3);
      const uvArr = b.needUV ? new Float32Array(totalVerts * 2) : null;
      const colArr = b.needColor ? new Float32Array(totalVerts * 3) : null;

      let vOffset = 0;
      for (let i = 0; i < prepared.length; i++) {
        const { mesh, tintColor, g, tempGeo } = prepared[i];
        const pos = g.attributes.position;
        const norm = g.attributes.normal;
        const uv = g.attributes.uv || null;
        const col = g.attributes.color || null;
        const count = pos.count;

        _relMat.multiplyMatrices(invTarget, mesh.matrixWorld);
        _normMat.getNormalMatrix(_relMat);
        const flip = _relMat.determinant() < 0;
        const tr = tintColor ? tintColor.r : 1;
        const tg = tintColor ? tintColor.g : 1;
        const tb = tintColor ? tintColor.b : 1;

        for (let k = 0; k < count; k += 3) {
          const triLen = Math.min(3, count - k);
          for (let j = 0; j < triLen; j++) {
            const srcIdx = flip && triLen === 3 ? (j === 1 ? k + 2 : j === 2 ? k + 1 : k) : (k + j);
            const dst = vOffset + k + j;
            const d3 = dst * 3;

            _v.fromBufferAttribute(pos, srcIdx).applyMatrix4(_relMat);
            posArr[d3] = Number.isFinite(_v.x) ? _v.x : 0;
            posArr[d3 + 1] = Number.isFinite(_v.y) ? _v.y : 0;
            posArr[d3 + 2] = Number.isFinite(_v.z) ? _v.z : 0;

            _n.fromBufferAttribute(norm, srcIdx).applyMatrix3(_normMat);
            const nl = Math.hypot(_n.x, _n.y, _n.z);
            if (!Number.isFinite(nl) || nl < 1e-4) {
              normArr[d3] = 0;
              normArr[d3 + 1] = 1;
              normArr[d3 + 2] = 0;
            } else {
              normArr[d3] = _n.x / nl;
              normArr[d3 + 1] = _n.y / nl;
              normArr[d3 + 2] = _n.z / nl;
            }

            if (uvArr) {
              const d2 = dst * 2;
              if (uv) {
                const u = uv.getX(srcIdx), v = uv.getY(srcIdx);
                uvArr[d2] = Number.isFinite(u) ? u : 0.5;
                uvArr[d2 + 1] = Number.isFinite(v) ? v : 0.5;
              } else {
                uvArr[d2] = 0;
                uvArr[d2 + 1] = 0;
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
      }

      const mergedGeo = new T.BufferGeometry();
      mergedGeo.setAttribute('position', new T.BufferAttribute(posArr, 3));
      mergedGeo.setAttribute('normal', new T.BufferAttribute(normArr, 3));
      if (uvArr) mergedGeo.setAttribute('uv', new T.BufferAttribute(uvArr, 2));
      if (colArr) mergedGeo.setAttribute('color', new T.BufferAttribute(colArr, 3));
      mergedGeo.computeBoundingBox();
      mergedGeo.computeBoundingSphere();
      disposableGeos.push(mergedGeo);

      const mergedMesh = new T.Mesh(mergedGeo, b.mat);
      mergedMesh.castShadow = b.castShadow;
      mergedMesh.receiveShadow = b.receiveShadow;
      targetGroup.add(mergedMesh);
    }

    // Remove all original merged meshes
    for (let i = 0; i < collected.length; i++) {
      const m = collected[i];
      if (m.parent) m.parent.remove(m);
    }

    // Prune empty static container groups bottom-up
    function pruneEmpty(node) {
      for (let i = node.children.length - 1; i >= 0; i--) {
        const c = node.children[i];
        if (c.userData && c.userData.dynamic) continue;
        pruneEmpty(c);
        if (
          c.children.length === 0 &&
          !c.isMesh && !c.isLight && !c.isSprite && !c.isPoints && !c.isLine
        ) {
          node.remove(c);
        }
      }
    }
    pruneEmpty(targetGroup);
  }

  // Compile all swaying Noren curtains & banners into 1 dynamic vertex-animated mesh per zone
  function buildBatchedSwayingCloth(entries, parentGroup) {
    if (!entries.length) return null;
    const panels = [];
    let totalVerts = 0;
    const _v = new T.Vector3();
    const _p = new T.Vector3();
    const _ax = new T.Vector3();
    const _ay = new T.Vector3();
    const _az = new T.Vector3();

    for (let i = 0; i < entries.length; i++) {
      const ent = entries[i];
      const src = ent.geo.index ? ent.geo.toNonIndexed() : ent.geo.clone();
      const pos = src.attributes.position;
      const uv = src.attributes.uv;
      const count = pos.count;
      const localXY = new Float32Array(count * 2);
      for (let k = 0; k < count; k++) {
        localXY[k * 2] = pos.getX(k);
        localXY[k * 2 + 1] = pos.getY(k);
      }
      const tile = vTex.norenTiles[ent.tileKey] || { col: 0, row: 0 };
      const uBase = tile.col * 0.25;
      const vBase = (1 - tile.row) * 0.5;
      const uvs = new Float32Array(count * 2);
      for (let k = 0; k < count; k++) {
        const ou = uv ? uv.getX(k) : 0.5;
        const ov = uv ? uv.getY(k) : 0.5;
        uvs[k * 2] = uBase + (0.008 + ou * 0.984) * 0.25;
        uvs[k * 2 + 1] = vBase + (0.008 + ov * 0.984) * 0.5;
      }
      ent.pivot.matrixWorld.decompose(_p, new T.Quaternion(), _v);
      ent.pivot.matrixWorld.extractBasis(_ax, _ay, _az);
      _ax.normalize();
      _ay.normalize();
      _az.normalize();

      panels.push({
        start: totalVerts,
        count,
        localXY,
        uvs,
        px: _p.x, py: _p.y, pz: _p.z,
        m00: _ax.x, m01: _ay.x, m02: _az.x,
        m10: _ax.y, m11: _ay.y, m12: _az.y,
        m20: _ax.z, m21: _ay.z, m22: _az.z,
        ph: ent.ph,
        amp: ent.amp,
      });
      totalVerts += count;
      src.dispose();
      if (ent.pivot.parent) ent.pivot.parent.remove(ent.pivot);
    }

    const posArr = new Float32Array(totalVerts * 3);
    const normArr = new Float32Array(totalVerts * 3);
    const uvArr = new Float32Array(totalVerts * 2);
    for (let i = 0; i < panels.length; i++) {
      uvArr.set(panels[i].uvs, panels[i].start * 2);
      panels[i].uvs = null;
    }

    const geo = new T.BufferGeometry();
    geo.setAttribute('position', new T.BufferAttribute(posArr, 3));
    geo.setAttribute('normal', new T.BufferAttribute(normArr, 3));
    geo.setAttribute('uv', new T.BufferAttribute(uvArr, 2));
    disposableGeos.push(geo);

    const mesh = new T.Mesh(geo, M.norenAtlas);
    mesh.castShadow = false;
    mesh.receiveShadow = true;
    mesh.frustumCulled = false;
    mesh.userData.dynamic = true;
    parentGroup.add(mesh);
    return { mesh, geo, posArr, normArr, panels };
  }

  function updateBatchedCloth(batch, safeT) {
    if (!batch) return;
    const { posArr, normArr, panels, geo } = batch;
    for (let i = 0; i < panels.length; i++) {
      const p = panels[i];
      const breeze = Math.sin(safeT * 2.3 + p.ph) * 0.65 + Math.sin(safeT * 4.1 + p.ph * 1.7) * 0.35;
      const rx = 0.05 + breeze * p.amp;
      const rz = Math.cos(safeT * 1.8 + p.ph) * (p.amp * 0.45);
      const cx = Math.cos(rx), sx = Math.sin(rx);
      const cz = Math.cos(rz), sz = Math.sin(rz);

      // Rotate rest normal (0, 0, 1) by Euler XYZ (rx, 0, rz) -> (0, -sx, cx) then by basis
      const nx = p.m01 * (-sx) + p.m02 * cx;
      const ny = p.m11 * (-sx) + p.m12 * cx;
      const nz = p.m21 * (-sx) + p.m22 * cx;
      const nl = Math.hypot(nx, ny, nz) || 1;
      const unx = nx / nl, uny = ny / nl, unz = nz / nl;

      const xy = p.localXY;
      const start = p.start;
      const count = p.count;
      for (let k = 0; k < count; k++) {
        const lx = xy[k * 2];
        const ly = xy[k * 2 + 1];
        const x1 = lx * cz - ly * sz;
        const y1 = lx * sz + ly * cz;
        const y2 = y1 * cx;
        const z2 = y1 * sx;
        const o = (start + k) * 3;
        posArr[o] = p.px + p.m00 * x1 + p.m01 * y2 + p.m02 * z2;
        posArr[o + 1] = p.py + p.m10 * x1 + p.m11 * y2 + p.m12 * z2;
        posArr[o + 2] = p.pz + p.m20 * x1 + p.m21 * y2 + p.m22 * z2;
        normArr[o] = unx;
        normArr[o + 1] = uny;
        normArr[o + 2] = unz;
      }
    }
    geo.attributes.position.needsUpdate = true;
    geo.attributes.normal.needsUpdate = true;
  }

  // Run final matrix update, reparent lights/halos, compile dynamic batches, and static-batch!
  group.updateMatrixWorld(true);

  const _tmpWorldP = new T.Vector3();
  for (let i = 0; i < duskLights.length; i++) {
    const dl = duskLights[i];
    const targetP = dl.isOutpost ? outpostGroup : villageGroup;
    if (dl.light.parent !== targetP) {
      dl.light.getWorldPosition(_tmpWorldP);
      if (dl.light.parent) dl.light.parent.remove(dl.light);
      dl.light.position.copy(_tmpWorldP);
      targetP.add(dl.light);
    }
  }
  for (let i = 0; i < glowHalos.length; i++) {
    const h = glowHalos[i];
    const targetP = h.isOutpost ? outpostGroup : villageGroup;
    if (h.sprite.parent && h.sprite.parent !== targetP && !(h.sprite.parent.userData && h.sprite.parent.userData.dynamic)) {
      h.sprite.getWorldPosition(_tmpWorldP);
      h.sprite.parent.remove(h.sprite);
      h.sprite.position.copy(_tmpWorldP);
      targetP.add(h.sprite);
    }
  }

  // 1. Batched Swaying Noren & Banners (29 panels -> 1 village mesh + 1 outpost mesh!)
  const villageNorenBatch = buildBatchedSwayingCloth(norenEntries.filter((e) => !e.isOutpost), villageGroup);
  const outpostNorenBatch = buildBatchedSwayingCloth(norenEntries.filter((e) => e.isOutpost), outpostGroup);

  // 2. Instanced Hanging Chōchin Lanterns (51 lanterns = 255 meshes -> 3 InstancedMeshes!)
  const lanternFrameGeo = (() => {
    const tmpG = new T.Group();
    const cord = new T.Mesh(G.unitBox, M.cedarDark);
    cord.position.set(0, -0.14, 0);
    cord.scale.set(0.025, 0.28, 0.025);
    const capT = new T.Mesh(G.chochinCap, M.cedarDark);
    capT.position.set(0, -0.28, 0);
    const capB = new T.Mesh(G.chochinCap, M.cedarDark);
    capB.position.set(0, -0.80, 0);
    tmpG.add(cord, capT, capB);
    batchStaticMeshes(tmpG);
    const merged = tmpG.children[0].geometry;
    return merged;
  })();
  const chochinOrbLocalGeo = G.chochinOrb.clone();
  chochinOrbLocalGeo.translate(0, -0.54, 0);
  trackGeo(chochinOrbLocalGeo);

  const lanternCount = lanternEntries.length;
  const lanternFrameIM = new T.InstancedMesh(lanternFrameGeo, B_MAT.plank, lanternCount);
  lanternFrameIM.castShadow = false;
  lanternFrameIM.receiveShadow = true;
  lanternFrameIM.frustumCulled = false;
  lanternFrameIM.userData.dynamic = true;
  const lanternOrbIM = new T.InstancedMesh(chochinOrbLocalGeo, M.chochinBulb, lanternCount);
  lanternOrbIM.castShadow = false;
  lanternOrbIM.receiveShadow = false;
  lanternOrbIM.frustumCulled = false;
  lanternOrbIM.instanceMatrix = lanternFrameIM.instanceMatrix;
  lanternOrbIM.userData.dynamic = true;
  villageGroup.add(lanternFrameIM, lanternOrbIM);
  let lanternOutIM = null;
  if (OUT_FINE) {
    lanternOutIM = new T.InstancedMesh(chochinOrbLocalGeo, OUT_FINE, lanternCount);
    lanternOutIM.castShadow = false;
    lanternOutIM.receiveShadow = false;
    lanternOutIM.frustumCulled = false;
    lanternOutIM.instanceMatrix = lanternFrameIM.instanceMatrix;
    lanternOutIM.userData.dynamic = true;
    villageGroup.add(lanternOutIM);
  }

  const compiledLanterns = [];
  for (let i = 0; i < lanternCount; i++) {
    const ent = lanternEntries[i];
    const dyn = ent.dynamicParentInfo;
    compiledLanterns.push({
      baseMat: dyn ? null : ent.pivot.matrixWorld.clone(),
      dynKind: dyn ? dyn.kind : null,
      garlandIdx: dyn && dyn.kind === 'garland' ? dyn.idx : -1,
      lx: ent.lx,
      ly: ent.ly,
      lz: ent.lz,
      ph: ent.ph,
    });
    if (ent.pivot.parent) ent.pivot.parent.remove(ent.pivot);
  }

  // 3. Instanced Garland Catenary Ropes (70 segments -> 1 InstancedMesh!)
  let totalRopeSegs = 0;
  for (let i = 0; i < garlandEntries.length; i++) totalRopeSegs += garlandEntries[i].ropeLocalMats.length;
  const garlandRopeIM = totalRopeSegs > 0
    ? new T.InstancedMesh(G.unitBox, M.cedarDark, totalRopeSegs)
    : null;
  if (garlandRopeIM) {
    garlandRopeIM.castShadow = false;
    garlandRopeIM.receiveShadow = false;
    garlandRopeIM.frustumCulled = false;
    garlandRopeIM.userData.dynamic = true;
    villageGroup.add(garlandRopeIM);
  }

  // 3B. Instanced Sliding Shōji Doors (all 12+ door panels across all enterable houses -> 1-2 draw calls total!)
  let totalDoorLeaves = 0;
  for (let i = 0; i < slidingDoors.length; i++) totalDoorLeaves += slidingDoors[i].leaves.length;
  const doorIM = totalDoorLeaves > 0
    ? new T.InstancedMesh(G.unitBox, M.shojiWindow, totalDoorLeaves)
    : null;
  let doorOutIM = null;
  if (doorIM) {
    doorIM.castShadow = false;
    doorIM.receiveShadow = true;
    doorIM.frustumCulled = false;
    doorIM.userData.dynamic = true;
    villageGroup.add(doorIM);
    if (OUT_FINE) {
      doorOutIM = new T.InstancedMesh(G.unitBox, OUT_FINE, totalDoorLeaves);
      doorOutIM.castShadow = false;
      doorOutIM.receiveShadow = false;
      doorOutIM.frustumCulled = false;
      doorOutIM.instanceMatrix = doorIM.instanceMatrix;
      doorOutIM.userData.dynamic = true;
      villageGroup.add(doorOutIM);
    }
  }

  // 4. Static-Batch per-house dynamic cutaway/interior sub-groups, rigid sub-groups, and full village + outpost!
  for (let i = 0; i < dynamicBatchGroups.length; i++) {
    batchStaticMeshes(dynamicBatchGroups[i], true);
  }
  if (rowboatGroup) batchStaticMeshes(rowboatGroup, true);
  if (wellBucketGroup) batchStaticMeshes(wellBucketGroup, true);
  batchStaticMeshes(villageGroup);
  batchStaticMeshes(outpostGroup);

  // Mount high-craftsmanship Inazuma/Ghibli village detail pack & Statue of the Seven
  const detailPack = buildVillageDetailPack({
    THREE: T,
    parentGroup: villageGroup,
    groundY,
    toonGrad,
    buildingsMeta,
    STATIC_COLS,
  });

  // Dispose unreferenced intermediate geometries to keep GPU geometry count tight
  const liveGeos = new Set();
  group.traverse((o) => { if (o.geometry) liveGeos.add(o.geometry); });
  for (let i = disposableGeos.length - 1; i >= 0; i--) {
    const g = disposableGeos[i];
    if (!liveGeos.has(g)) {
      g.dispose();
      disposableGeos.splice(i, 1);
    }
  }

  if (scene && typeof scene.add === 'function') {
    scene.add(group);
  }

  /* --------------------------------------------------------------------------
   * 5N. ENTERABLE HOUSES PHYSICS, DOORS & INTERIOR INTERACTION API (Zero GC!)
   * -------------------------------------------------------------------------- */
  const STEP_UP_MAX = 0.62;
  const DOOR_INTERACT_DIST = 2.2;
  const DOOR_ANIM_SPEED = 1 / 0.35; // Smooth ~0.35s sliding ease
  const INTERIOR_CULL_DIST_SQ = 40 * 40;
  const _upAxis = new T.Vector3(0, 1, 0);
  const _doorQ = new T.Quaternion();
  let doorsDirty = true;

  /**
   * Returns the highest walkable building surface (exterior stone stairs, engawa deck,
   * interior tatami floor, Machiya interior hako-kaidan staircase, 2nd floor loft, Elder dais)
   * at world (x, z) whose height <= refY + 0.62, or null if none.
   */
  function floorHeightAt(x, z, refY) {
    if (!Number.isFinite(x) || !Number.isFinite(z)) return null;
    const maxY = Number.isFinite(refY) ? (refY + STEP_UP_MAX) : Infinity;
    let bestY = -Infinity;

    for (let i = 0; i < enterableHouses.length; i++) {
      const h = enterableHouses[i];
      const dx = x - h.cx;
      const dz = z - h.cz;
      if (dx * dx + dz * dz > h.boundRSq) continue;

      const lx = dx * h.cosR - dz * h.sinR;
      const lz = dx * h.sinR + dz * h.cosR;
      const surfs = h.surfaces;
      for (let j = 0; j < surfs.length; j++) {
        const s = surfs[j];
        let y = NaN;
        if (s.kind === 'flat') {
          if (lx < s.minX || lx > s.maxX || lz < s.minZ || lz > s.maxZ) continue;
          if (s.cutMinX !== undefined && lx >= s.cutMinX && lx <= s.cutMaxX && lz >= s.cutMinZ && lz <= s.cutMaxZ) continue;
          y = s.y;
        } else if (s.kind === 'rampZ') {
          if (lx < s.minX || lx > s.maxX) continue;
          const zMin = s.z0 < s.z1 ? s.z0 : s.z1;
          const zMax = s.z0 < s.z1 ? s.z1 : s.z0;
          if (lz < zMin || lz > zMax) continue;
          const denom = s.z1 - s.z0;
          const u = Math.abs(denom) > 1e-5 ? clamp((lz - s.z0) / denom, 0, 1) : 0;
          y = s.y0 + (s.y1 - s.y0) * u;
        } else if (s.kind === 'rampX') {
          if (lz < s.minZ || lz > s.maxZ) continue;
          const xMin = s.x0 < s.x1 ? s.x0 : s.x1;
          const xMax = s.x0 < s.x1 ? s.x1 : s.x0;
          if (lx < xMin || lx > xMax) continue;
          const denom = s.x1 - s.x0;
          const u = Math.abs(denom) > 1e-5 ? clamp((lx - s.x0) / denom, 0, 1) : 0;
          y = s.y0 + (s.y1 - s.y0) * u;
        }
        if (Number.isFinite(y) && y <= maxY && y > bestY) {
          bestY = y;
        }
      }
    }
    return bestY > -1e8 ? bestY : null;
  }

  /**
   * Resolves circle vs oriented-box wall/railing/counter/furniture/closed-door collisions in place,
   * mutating pos.x and pos.z using full player capsule [py, py + 1.8] vertical overlap and 2 passes.
   */
  const PLAYER_CAPSULE_H = 1.8;
  function collideWalls(pos, rad = 0.45) {
    if (!pos || !Number.isFinite(pos.x) || !Number.isFinite(pos.z)) return;
    const r = (Number.isFinite(rad) && rad > 0) ? rad : 0.45;
    const r2 = r * r;
    const py = Number.isFinite(pos.y) ? pos.y : null;

    for (let pass = 0; pass < 2; pass++) {
      let moved = false;
      for (let i = 0; i < enterableHouses.length; i++) {
        const h = enterableHouses[i];
        const dx = pos.x - h.cx;
        const dz = pos.z - h.cz;
        const br = h.boundR + r;
        if (dx * dx + dz * dz > br * br) continue;

        let lx = dx * h.cosR - dz * h.sinR;
        let lz = dx * h.sinR + dz * h.cosR;
        const origLx = lx;
        const origLz = lz;
        let localMoved = false;
        const cols = h.colliders;

        for (let j = 0; j < cols.length; j++) {
          const c = cols[j];
          if (c.doorRef && c.doorRef.openT >= 0.55) continue;
          if (py !== null && (py >= c.maxY || py + PLAYER_CAPSULE_H <= c.minY)) continue;

          const minX = c.cx - c.hx;
          const maxX = c.cx + c.hx;
          const minZ = c.cz - c.hz;
          const maxZ = c.cz + c.hz;

          // Side-preserving clamp for exterior structural walls: furniture or corner slides can never eject player across a wall!
          if (c.wall) {
            if (c.hx > c.hz) {
              if (origLx >= minX - r * 0.5 && origLx <= maxX + r * 0.5 && lx >= minX - r && lx <= maxX + r) {
                if (origLz < c.cz && lz > minZ - r) {
                  lz = minZ - r;
                  localMoved = true;
                  continue;
                }
                if (origLz > c.cz && lz < maxZ + r) {
                  lz = maxZ + r;
                  localMoved = true;
                  continue;
                }
              }
            } else if (c.hz > c.hx) {
              if (origLz >= minZ - r * 0.5 && origLz <= maxZ + r * 0.5 && lz >= minZ - r && lz <= maxZ + r) {
                if (origLx < c.cx && lx > minX - r) {
                  lx = minX - r;
                  localMoved = true;
                  continue;
                }
                if (origLx > c.cx && lx < maxX + r) {
                  lx = maxX + r;
                  localMoved = true;
                  continue;
                }
              }
            }
          }

          const qx = lx < minX ? minX : (lx > maxX ? maxX : lx);
          const qz = lz < minZ ? minZ : (lz > maxZ ? maxZ : lz);
          const ox = lx - qx;
          const oz = lz - qz;
          const d2 = ox * ox + oz * oz;

          if (d2 < r2) {
            if (d2 > 1e-10) {
              const dist = Math.sqrt(d2);
              const push = r - dist;
              lx += (ox / dist) * push;
              lz += (oz / dist) * push;
            } else {
              // Inside box center fallback: push out along shallowest axis
              const penX = c.hx - Math.abs(lx - c.cx);
              const penZ = c.hz - Math.abs(lz - c.cz);
              if (penX < penZ) {
                lx += (lx >= c.cx ? 1 : -1) * (penX + r);
              } else {
                lz += (lz >= c.cz ? 1 : -1) * (penZ + r);
              }
            }
            localMoved = true;
          }
        }

        if (localMoved) {
          pos.x = h.cx + lx * h.cosR + lz * h.sinR;
          pos.z = h.cz - lx * h.sinR + lz * h.cosR;
          moved = true;
        }
      }
      if (!moved) break;
    }
  }

  /**
   * Returns the nearest interactable sliding or hinged door within 2.2m (preferring the door in front of face).
   */
  function findNearestDoor(pos, face) {
    if (!pos || !Number.isFinite(pos.x) || !Number.isFinite(pos.z)) return null;
    const hasFace = Number.isFinite(face);
    const fx = hasFace ? Math.sin(face) : 0;
    const fz = hasFace ? Math.cos(face) : 0;
    const py = Number.isFinite(pos.y) ? pos.y : null;

    let bestDoor = null;
    let bestScore = Infinity;

    for (let i = 0; i < slidingDoors.length; i++) {
      const d = slidingDoors[i];
      const dx = d.worldX - pos.x;
      const dz = d.worldZ - pos.z;
      const dist = Math.hypot(dx, dz);
      if (dist > DOOR_INTERACT_DIST) continue;
      if (py !== null && Math.abs(py - d.worldY) > 2.4) continue;

      let score = dist;
      if (hasFace && dist > 1e-4) {
        const dot = (dx * fx + dz * fz) / dist;
        score -= dot * 0.65;
      }
      if (score < bestScore) {
        bestScore = score;
        bestDoor = d;
      }
    }
    return bestDoor;
  }

  /**
   * Returns the nearest interactive interior station (Futon, Hinoki Bath, Tea Nook, Forge, Watchtower Bell).
   */
  function findNearestStation(pos) {
    if (!pos || !Number.isFinite(pos.x) || !Number.isFinite(pos.z)) return null;
    const py = Number.isFinite(pos.y) ? pos.y : null;
    let best = null;
    let bestDist = Infinity;
    for (let i = 0; i < interiorStations.length; i++) {
      const st = interiorStations[i];
      if (py !== null && Math.abs(py - st.y) > 1.65) continue;
      const dist = Math.hypot(st.x - pos.x, st.z - pos.z);
      if (dist <= st.radius && dist < bestDist) {
        bestDist = dist;
        best = st;
      }
    }
    return best;
  }

  /**
   * Toggles the nearest door (returns strict true) or activates a nearby interior station
   * (Rest on Futon, Soak in Hinoki Bath, Brew Matcha Tea, Inspect Forge, Ring Watchtower Bell).
   */
  function interact(pos, face, player) {
    const door = findNearestDoor(pos, face);
    if (door) {
      door.isOpen = !door.isOpen;
      door.targetOpen = door.isOpen ? 1 : 0;
      doorsDirty = true;
      return true;
    }
    const st = findNearestStation(pos);
    if (!st) return false;
    const targetPlayer = (player && typeof player === 'object')
      ? player
      : (face && typeof face === 'object' ? face : null);
    let applied = false;
    if (st.heal > 0 && targetPlayer && Number.isFinite(targetPlayer.hp) && Number.isFinite(targetPlayer.maxHp)) {
      targetPlayer.hp = Math.min(targetPlayer.maxHp, targetPlayer.hp + st.heal);
      applied = true;
    }
    if (typeof st.onUse === 'function') st.onUse();
    return {
      handled: true,
      applied,
      message: st.toast || '',
      hpDelta: st.heal || 0,
    };
  }

  /**
   * Returns localized English prompt string for the nearest door or interior station, or null.
   */
  function getInteractPrompt(pos, face) {
    const door = findNearestDoor(pos, face);
    if (door) {
      return door.isOpen
        ? `[E] Close Door — ${door.houseName}`
        : `[E] Open Door — ${door.houseName}`;
    }
    const st = findNearestStation(pos);
    return st ? st.prompt : null;
  }

  /**
   * Returns the enterable building index (0..N-1) if (x, z, y) is inside a building interior, else -1.
   */
  function houseAt(x, z, y) {
    if (!Number.isFinite(x) || !Number.isFinite(z)) return -1;
    const hasY = Number.isFinite(y);
    for (let i = 0; i < enterableHouses.length; i++) {
      const h = enterableHouses[i];
      const dx = x - h.cx;
      const dz = z - h.cz;
      if (dx * dx + dz * dz > h.boundRSq) continue;
      if (hasY && (y < h.floor1Y - 0.55 || y > h.ceilingTopY)) continue;

      const lx = dx * h.cosR - dz * h.sinR;
      const lz = dx * h.sinR + dz * h.cosR;
      const ib = h.insideBounds;
      if (lx >= ib.minX && lx <= ib.maxX && lz >= ib.minZ && lz <= ib.maxZ) {
        return i;
      }
      if (h.insideBounds2F && hasY && h.floor2Y !== null && y >= h.floor2Y - 0.6) {
        const ib2 = h.insideBounds2F;
        if (lx >= ib2.minX && lx <= ib2.maxX && lz >= ib2.minZ && lz <= ib2.maxZ) {
          return i;
        }
      }
    }
    return -1;
  }

  const cameraRay = new T.Ray();
  const cameraBox = new T.Box3(), cameraHit = new T.Vector3();
  let boomLimit = Infinity;
  function constrainCamera(eye, focus, dt, player) {
    const length = eye.distanceTo(focus);
    if (length < 0.1 || Math.abs(focus.x) > 90 || Math.abs(focus.z) > 90) {
      boomLimit = Infinity;
      return;
    }
    const active = houseAt(player.x, player.z, player.y);
    const vx = (eye.x - focus.x) / length, vz = (eye.z - focus.z) / length;
    let limit = length;
    for (const h of enterableHouses) {
      // The active building already cuts away walls facing the camera.
      if (h.idx === active) continue;
      const dx = focus.x - h.cx, dz = focus.z - h.cz;
      if (dx * dx + dz * dz > (length + h.boundR) ** 2) continue;
      cameraRay.origin.set(dx*h.cosR - dz*h.sinR, focus.y, dx*h.sinR + dz*h.cosR);
      cameraRay.direction.set(vx*h.cosR - vz*h.sinR, (eye.y-focus.y)/length, vx*h.sinR + vz*h.cosR);
      for (const b of h.colliders) {
        if (b.doorRef?.openT > 0.7) continue;
        cameraBox.min.set(b.cx-b.hx-0.12, b.minY, b.cz-b.hz-0.12);
        cameraBox.max.set(b.cx+b.hx+0.12, b.maxY+0.12, b.cz+b.hz+0.12);
        if (cameraRay.intersectBox(cameraBox, cameraHit)) {
          limit = Math.min(limit, Math.max(0.22, cameraHit.distanceTo(cameraRay.origin) - 0.09));
        }
      }
    }
    // Retract on contact and ease out after clearing a corner.
    if (limit < length) boomLimit = Math.min(boomLimit, limit);
    if (boomLimit < limit) boomLimit = lerp(boomLimit, limit, 1 - Math.exp(-12 * dt));
    if (boomLimit >= length - 0.005) boomLimit = Infinity;
    else eye.lerp(focus, 1 - boomLimit / length);
  }

  function updateDoorInstances() {
    if (!doorIM) return;
    let cursor = 0;
    for (let i = 0; i < slidingDoors.length; i++) {
      const d = slidingDoors[i];
      const t = d.openT;
      const ease = t * t * (3 - 2 * t);
      _doorQ.setFromAxisAngle(_upAxis, d.rotY);
      const leaves = d.leaves;
      for (let j = 0; j < leaves.length; j++) {
        const lf = leaves[j];
        if (d.hiddenByCutaway) {
          _swayP.set(d.worldX, d.worldY - 10, d.worldZ);
          _swayS.set(0, 0, 0);
        } else {
          const lx = lf.baseLx + lf.slideDir * lf.slideDist * ease;
          const lz = lf.lz;
          _swayP.set(
            d.cx + lx * d.cosR + lz * d.sinR,
            d.baseY + lf.ly,
            d.cz - lx * d.sinR + lz * d.cosR
          );
          _swayS.set(lf.w, lf.h, lf.d);
        }
        _instM.compose(_swayP, _doorQ, _swayS);
        doorIM.setMatrixAt(cursor++, _instM);
      }
    }
    doorIM.instanceMatrix.needsUpdate = true;
    doorsDirty = false;
  }

  /* --------------------------------------------------------------------------
   * 6. PER-FRAME ANIMATION UPDATE, CUTAWAY & DISTANCE CULLING
   *    update(dt, t, nightFactor, playerPos, camPos)
   * -------------------------------------------------------------------------- */
  const _lanternDay = new T.Color(0xfff0c8);
  const _lanternNight = new T.Color(0xffb24a);
  const _swayM = new T.Matrix4();
  const _instM = new T.Matrix4();
  const _swayP = new T.Vector3();
  const _swayQ = new T.Quaternion();
  const _swayS = new T.Vector3(1, 1, 1);
  const _swayE = new T.Euler();
  const CULL_DIST_SQ = 180 * 180;

  function update(dt, t, nightFactor, playerPos, camPos) {
    const safeDt = clamp(Number.isFinite(dt) ? dt : 0.016, 0, 0.05);
    const safeT = Number.isFinite(t) ? t : 0;
    const nf = clamp(Number.isFinite(nightFactor) ? nightFactor : 0, 0, 1);

    // Distance Culling: hide far Sakura Village (>180m from origin) and Outpost (>180m from Haku's camp) independently!
    let villageVis = true;
    let outpostVis = true;
    const hasPlayer = !!(playerPos && Number.isFinite(playerPos.x) && Number.isFinite(playerPos.z));
    if (hasPlayer) {
      const dv2 = playerPos.x * playerPos.x + playerPos.z * playerPos.z;
      villageVis = dv2 <= CULL_DIST_SQ;
      const dox = playerPos.x - OUTPOST_X;
      const doz = playerPos.z - OUTPOST_Z;
      outpostVis = (dox * dox + doz * doz) <= CULL_DIST_SQ;
    }
    villageGroup.visible = villageVis;
    outpostGroup.visible = outpostVis;

    if (!villageVis && !outpostVis) return;

    // 0. Enterable Houses: Door Slide Animation, Interior 40m Distance Culling & Sims-Style Cutaway
    if (villageVis) {
      for (let i = 0; i < slidingDoors.length; i++) {
        const d = slidingDoors[i];
        if (d.openT !== d.targetOpen) {
          const step = safeDt * DOOR_ANIM_SPEED;
          if (d.openT < d.targetOpen) {
            d.openT = Math.min(d.targetOpen, d.openT + step);
          } else {
            d.openT = Math.max(d.targetOpen, d.openT - step);
          }
          doorsDirty = true;
        }
      }

      const activeIdx = hasPlayer ? houseAt(playerPos.x, playerPos.z, playerPos.y) : -1;
      const hasCam = !!(camPos && Number.isFinite(camPos.x) && Number.isFinite(camPos.z));

      for (let i = 0; i < enterableHouses.length; i++) {
        const h = enterableHouses[i];
        const isActive = (i === activeIdx);

        // Distance-cull interiors beyond 40m AND occlusion-cull closed-door interiors when outside!
        let intNear = true;
        if (hasPlayer) {
          const dx = playerPos.x - h.cx;
          const dz = playerPos.z - h.cz;
          intNear = (dx * dx + dz * dz) <= INTERIOR_CULL_DIST_SQ;
        }
        if (h.interior1F) {
          const doorPeeking = !h.doorRef || h.doorRef.openT > 0.01;
          const vis1 = isActive || (intNear && doorPeeking);
          if (h.interior1F.visible !== vis1) h.interior1F.visible = vis1;
        }

        if (isActive) {
          // Player is INSIDE this building: lift roof & swap to Sims-style camera-aware cutaway walls!
          if (h.extClosedGroup && h.extClosedGroup.visible) h.extClosedGroup.visible = false;
          if (h.cutawayGroup && !h.cutawayGroup.visible) h.cutawayGroup.visible = true;

          // Determine which walls face the camera in building-local space
          let hideF = true, hideB = false, hideL = false, hideR = false;
          if (hasCam) {
            const pDx = playerPos.x - h.cx;
            const pDz = playerPos.z - h.cz;
            const plyLX = pDx * h.cosR - pDz * h.sinR;
            const plyLZ = pDx * h.sinR + pDz * h.cosR;
            const cDx = camPos.x - h.cx;
            const cDz = camPos.z - h.cz;
            const camLX = cDx * h.cosR - cDz * h.sinR;
            const camLZ = cDx * h.sinR + cDz * h.cosR;
            const vx = camLX - plyLX;
            const vz = camLZ - plyLZ;
            hideF = (vz > 0.15) || (camLZ > h.d * 0.5 - 0.35);
            hideB = (vz < -0.15) || (camLZ < -h.d * 0.5 + 0.35);
            hideL = (vx < -0.15) || (camLX < -h.w * 0.5 + 0.35);
            hideR = (vx > 0.15) || (camLX > h.w * 0.5 - 0.35);
          }

          if (h.cutWalls) {
            h.cutWalls.F.visible = !hideF;
            h.cutWalls.B.visible = !hideB;
            h.cutWalls.L.visible = !hideL;
            h.cutWalls.R.visible = !hideR;
          }
          if (h.doorRef && h.doorRef.hiddenByCutaway !== hideF) {
            h.doorRef.hiddenByCutaway = hideF;
            doorsDirty = true;
          }

          // For 2-story Machiya: hide 2nd floor while on 1F; reveal 2F floor & cutaway walls when climbing/on 2F!
          if (h.twoStory) {
            const show2F = Number.isFinite(playerPos.y) && (playerPos.y >= h.floor1Y + 1.10);
            if (h.interior2F && h.interior2F.visible !== show2F) h.interior2F.visible = show2F;
            if (h.cutWalls2F) {
              h.cutWalls2F.F.visible = show2F && !hideF;
              h.cutWalls2F.B.visible = show2F && !hideB;
              h.cutWalls2F.L.visible = show2F && !hideL;
              h.cutWalls2F.R.visible = show2F && !hideR;
            }
          }
        } else {
          // Player is OUTSIDE this building: restore full exterior shell & hide cutaway rig!
          if (h.extClosedGroup && !h.extClosedGroup.visible) h.extClosedGroup.visible = true;
          if (h.cutawayGroup && h.cutawayGroup.visible) h.cutawayGroup.visible = false;
          if (h.interior2F && h.interior2F.visible) h.interior2F.visible = false;
          if (h.doorRef && h.doorRef.hiddenByCutaway) {
            h.doorRef.hiddenByCutaway = false;
            doorsDirty = true;
          }
        }
      }

      if (doorsDirty) {
        updateDoorInstances();
        for (let i = 0; i < hingedDoors.length; i++) {
          const hd = hingedDoors[i];
          if (!hd.hingePivot) continue;
          const ht = hd.openT;
          const ease = ht * ht * (3 - 2 * ht);
          hd.hingePivot.rotation.y = ease * (hd.openAngle || -Math.PI * 0.56);
          hd.hingePivot.visible = !hd.hiddenByCutaway;
        }
      }
      if (watchtowerBellPivot && watchtowerBellSwing > 0) {
        watchtowerBellSwing = Math.max(0, watchtowerBellSwing - safeDt * 0.36);
        watchtowerBellPivot.rotation.z = Math.sin(safeT * 14.0) * 0.38 * watchtowerBellSwing;
        watchtowerBellPivot.rotation.x = Math.cos(safeT * 9.5) * 0.10 * watchtowerBellSwing;
        if (watchtowerBellSwing <= 0.001) {
          watchtowerBellPivot.rotation.set(0, 0, 0);
        }
      }
    }

    // 1. Warm Golden Shōji Window & Chōchin Lantern Dusk/Night Glow
    if (villageVis) {
      dusk.value = nf;
      M.shojiWindow.emissiveIntensity = lerp(0.18, 1.45, nf);
      M.chochinBulb.color.copy(_lanternDay).lerp(_lanternNight, nf * 0.65);
    }

    const showNightHalos = nf > 0.08;
    for (let i = 0; i < glowHalos.length; i++) {
      const h = glowHalos[i];
      if (h.isOutpost ? !outpostVis : !villageVis) continue;
      const vis = h.alwaysOn || showNightHalos;
      if (h.sprite.visible !== vis) h.sprite.visible = vis;
      if (!vis) continue;
      const pulse = 0.92 + 0.08 * Math.sin(safeT * 3.6 + h.ph);
      h.mat.opacity = lerp(0.05, 0.38, nf) * pulse;
      h.sprite.scale.setScalar(h.baseScale * (0.85 + nf * 0.35) * pulse);
    }

    if (villageVis) {
      for (let i = 0; i < duskLights.length; i++) {
        const dl = duskLights[i];
        const flick = 0.92 + 0.08 * Math.sin(safeT * 7.5 + dl.ph);
        dl.light.intensity = lerp(dl.dayI, dl.nightI, nf) * flick;
      }

      // 2. Batched Swaying Noren Curtains & Banners (1 draw call!)
      updateBatchedCloth(villageNorenBatch, safeT);

      // 3. Moored Lakeside Rowboat Gentle Wave Bobbing (updated before lanterns so bow lantern rides cleanly!)
      if (rowboatGroup) {
        rowboatGroup.position.y = WATER_Y - 0.06 + Math.sin(safeT * 1.8) * 0.055;
        rowboatGroup.rotation.z = Math.sin(safeT * 1.4 + 0.6) * 0.045;
        rowboatGroup.rotation.x = Math.cos(safeT * 1.1) * 0.032;
        rowboatGroup.updateMatrix();
      }

      // 4. Swaying Garland Pivots & Instanced Catenary Ropes
      let ropeCursor = 0;
      for (let i = 0; i < garlandEntries.length; i++) {
        const g = garlandEntries[i];
        g.group.rotation.z = Math.sin(safeT * 1.35 + g.ph) * 0.035;
        g.group.updateMatrix();
        if (garlandRopeIM) {
          const mats = g.ropeLocalMats;
          for (let r = 0; r < mats.length; r++) {
            _instM.multiplyMatrices(g.group.matrix, mats[r]);
            garlandRopeIM.setMatrixAt(ropeCursor++, _instM);
          }
        }
      }
      if (garlandRopeIM) garlandRopeIM.instanceMatrix.needsUpdate = true;

      // 5. Instanced Swaying Chōchin Lanterns (51 lanterns -> shared instanceMatrix!)
      _swayS.set(1, 1, 1);
      for (let i = 0; i < compiledLanterns.length; i++) {
        const l = compiledLanterns[i];
        _swayE.set(Math.cos(safeT * 1.7 + l.ph) * 0.06, 0, Math.sin(safeT * 2.1 + l.ph) * 0.08);
        _swayQ.setFromEuler(_swayE);
        if (l.baseMat) {
          _swayP.set(0, 0, 0);
          _swayM.compose(_swayP, _swayQ, _swayS);
          _instM.multiplyMatrices(l.baseMat, _swayM);
        } else if (l.dynKind === 'garland') {
          _swayP.set(l.lx, l.ly, l.lz);
          _swayM.compose(_swayP, _swayQ, _swayS);
          _instM.multiplyMatrices(garlandEntries[l.garlandIdx].group.matrix, _swayM);
        } else if (l.dynKind === 'rowboat' && rowboatGroup) {
          _swayP.set(l.lx, l.ly, l.lz);
          _swayM.compose(_swayP, _swayQ, _swayS);
          _instM.multiplyMatrices(rowboatGroup.matrix, _swayM);
        }
        lanternFrameIM.setMatrixAt(i, _instM);
      }
      lanternFrameIM.instanceMatrix.needsUpdate = true;

      if (wellBucketGroup) {
        wellBucketGroup.rotation.z = Math.sin(safeT * 1.6) * 0.06;
        wellBucketGroup.rotation.x = Math.cos(safeT * 1.3) * 0.04;
      }

      // 6. Instanced Blacksmith Forge Flames, Flying Forge Embers & Rising Chimney Smoke Wisps
      _swayQ.identity();
      for (let i = 0; i < forgeFlames.length; i++) {
        const f = forgeFlames[i];
        const s1 = Math.sin(safeT * 10.5 + f.ph);
        const s2 = Math.cos(safeT * 7.8 - f.ph);
        _swayP.set(f.bx + s1 * 0.03, f.by, f.bz);
        _swayS.set(0.86 + s2 * 0.16, 0.82 + Math.abs(s1) * 0.42, 0.86 - s2 * 0.14);
        _instM.compose(_swayP, _swayQ, _swayS);
        f.im.setMatrixAt(f.idx, _instM);
      }
      if (forgeFlames.length > 0) {
        forgeFlames[0].im.instanceMatrix.needsUpdate = true;
        if (forgeFlames.length > 1) forgeFlames[1].im.instanceMatrix.needsUpdate = true;
      }

      for (let i = 0; i < SMOKE_N; i++) {
        const p = smokeData[i];
        p.age += safeDt;
        if (p.age >= p.maxAge) {
          p.age = 0;
          p.ang = (i * 1.618 + safeT * 2.3) % (Math.PI * 2);
        }
        const u = p.age / p.maxAge;
        const k = i * 3;
        if (p.isSpark) {
          const swirl = p.ang + u * 3.8;
          smokePos[k] = forgeAnvilWorld.x - 1.2 + Math.cos(swirl) * p.rad * (1 + u);
          smokePos[k + 1] = forgeAnvilWorld.y + u * p.spd * 1.6;
          smokePos[k + 2] = forgeAnvilWorld.z + 0.3 + Math.sin(swirl) * p.rad * (1 + u);
          const fade = Math.sin(u * Math.PI);
          smokeCol[k] = 1.0 * fade;
          smokeCol[k + 1] = lerp(0.65, 0.25, u) * fade;
          smokeCol[k + 2] = 0.12 * fade;
        } else {
          const drift = u * 1.45;
          smokePos[k] = forgeChimneyTopWorld.x + Math.cos(p.ang + u * 1.8) * (p.rad + u * 0.65) + drift * 0.45;
          smokePos[k + 1] = forgeChimneyTopWorld.y + u * p.spd * 3.4;
          smokePos[k + 2] = forgeChimneyTopWorld.z + Math.sin(p.ang + u * 1.5) * (p.rad + u * 0.55) - drift * 0.2;
          const fade = Math.sin(u * Math.PI) * lerp(0.82, 0.42, nf);
          smokeCol[k] = 0.88 * fade;
          smokeCol[k + 1] = 0.88 * fade;
          smokeCol[k + 2] = 0.94 * fade;
        }
      }
      smokeGeo.attributes.position.needsUpdate = true;
      smokeGeo.attributes.color.needsUpdate = true;

      if (detailPack) detailPack.update(safeDt, safeT, nf);
    }

    // 7. Outpost Banner & Scout Brazier Flame (only when within 180m of Outpost!)
    if (outpostVis) {
      updateBatchedCloth(outpostNorenBatch, safeT);
      for (let i = 0; i < outpostFlames.length; i++) {
        const f = outpostFlames[i];
        const s1 = Math.sin(safeT * 10.5 + f.ph);
        const s2 = Math.cos(safeT * 7.8 - f.ph);
        f.mesh.scale.set(0.86 + s2 * 0.16, 0.82 + Math.abs(s1) * 0.42, 0.86 - s2 * 0.14);
        f.mesh.position.x = f.bx + s1 * 0.03;
      }
    }
  }

  function dispose() {
    if (detailPack && typeof detailPack.dispose === 'function') detailPack.dispose();
    if (group.parent) group.parent.remove(group);
    vTex.dispose();
    for (const g of disposableGeos) g.dispose();
    for (const m of disposableMats) m.dispose();
  }

  // Initialize frame-0 state & bounds
  update(0.016, 0, 0);
  if (villageNorenBatch) {
    villageNorenBatch.geo.computeBoundingBox();
    villageNorenBatch.geo.computeBoundingSphere();
  }
  if (outpostNorenBatch) {
    outpostNorenBatch.geo.computeBoundingBox();
    outpostNorenBatch.geo.computeBoundingSphere();
  }
  smokeGeo.computeBoundingBox();
  smokeGeo.computeBoundingSphere();

  const enterableMeta = enterableHouses.map((h) => ({
    idx: h.idx,
    name: h.name,
    kind: h.kind,
    x: h.cx,
    z: h.cz,
    rotY: h.rotY,
    twoStory: h.twoStory,
    floor1Y: h.floor1Y,
    floor2Y: h.floor2Y,
    doorPos: h.doorRef ? { x: h.doorRef.worldX, y: h.doorRef.worldY, z: h.doorRef.worldZ } : null,
  }));

  return {
    group,
    root: group,
    villageGroup,
    outpostGroup,
    statuePos: detailPack ? detailPack.statuePos : { x: 4.4, y: groundY(4.4, -5.6), z: -5.6 },
    detailPack,
    spots: VILLAGE_SPOTS,
    buildings,
    enterableHouses: enterableMeta,
    isInsideVillage,
    floorHeightAt,
    constrainCamera,
    collideWalls,
    interact,
    getInteractPrompt,
    houseAt,
    update,
    dispose,
  };
}
