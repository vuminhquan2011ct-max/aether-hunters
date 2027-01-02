// Aether Metropolis — Authentic 20-Category 3D Shop Interiors (1F + 2F) & Live Feature Screens.
// Every business category has unmistakable 3D merchandise, equipment, rooms, lighting,
// walkable clearances (central doorway corridor, west stairs, east lift), and interactive stations.

import {
  canPlaceRoom,
  buildBathroomSuite,
  buildPublicRestroom,
  buildHotelBedroomSuite,
  buildFittingRoomPair,
  buildPrepKitchen,
  buildHospitalWardRoom,
  buildLockerChangingRoom,
  buildOfficeOrBoardroom,
} from './metro_room_modules.js';

const SIDES = [-1, 1];
const BRASS = 0xd9a85c;
const GOLD = 0xf2c864;
const INK = 0x1d2333;
const MILK = 0xfff3de;
const CHROME = 0xcfd8e3;
const OAK = 0xb87a4b;
const WALNUT = 0x6b412c;

const VALID_STYLES = new Set([
  'matte', 'wood', 'stone', 'fabric', 'metal', 'glass', 'glow',
  'leaf', 'cushion', 'round', 'orb', 'ring',
]);

const FALLBACK_CATS = ['cafe', 'bookstore', 'hotel', 'gallery'];

function resolveCategory(brand, theme) {
  const raw = brand?.category || brand?.propKit;
  if (typeof raw === 'string' && raw.length > 0) return raw;
  return FALLBACK_CATS[((theme | 0) % 4 + 4) % 4];
}

function mixHex(a, b, t) {
  const ar = (a >> 16) & 255, ag = (a >> 8) & 255, ab = a & 255;
  const br = (b >> 16) & 255, bg = (b >> 8) & 255, bb = b & 255;
  return (Math.round(ar + (br - ar) * t) << 16) |
         (Math.round(ag + (bg - ag) * t) << 8) |
         Math.round(ab + (bb - ab) * t);
}

function hexCss(hex, fallback = '#ffd26a') {
  if (!Number.isFinite(hex)) return fallback;
  return '#' + ((hex >>> 0) & 0xffffff).toString(16).padStart(6, '0');
}

// Per-category interior finish palettes: [floor, grout, trim, fabric, carpet, light, isWoodFloor]
const CAT_PALETTES = {
  bakery:     [0xdcb88b, 0xb88f62, 0x7c4a28, 0xc46b3b, 0x9c4d34, 0xffdf9a, true],
  jewelry:    [0x1d202c, 0x353b50, 0x262938, 0x1a2b56, 0x54182b, 0xfff2d2, false],
  karaoke:    [0x161428, 0x2a2450, 0x231b3e, 0x4b1d6b, 0x28184c, 0xff62d8, false],
  patisserie: [0xf3e5eb, 0xd8c1cd, 0xbd8599, 0xe88cb2, 0xd48da8, 0xffeef4, false],
  cafe:       [0xd4b28c, 0xab8662, 0x5c3826, 0x387a6e, 0x7d3f30, 0xffd996, true],
  ramen:      [0x3c2d26, 0x2b1f1a, 0x6e261d, 0x963226, 0x4e251e, 0xffc87a, true],
  izakaya:    [0x362b26, 0x261e1a, 0x4f2a20, 0x7d3028, 0x3d2420, 0xffbd70, true],
  florist:    [0xe4ece2, 0xc0d1be, 0x476e54, 0x5aa372, 0x3c6b53, 0xf2ffe8, false],
  arcade:     [0x191832, 0x2b295c, 0x26224e, 0x6236a8, 0x251d52, 0x52f2ff, false],
  cinema:     [0x241928, 0x3a2540, 0x3d2338, 0x8f1e30, 0x7a1829, 0xffe092, false],
  bookstore:  [0xc89a70, 0xa2744f, 0x5e3826, 0x2d645c, 0x27464e, 0xffe4a8, true],
  vinyl:      [0x2a2536, 0x3d364f, 0x4a3428, 0x6e4296, 0x33274a, 0xffca82, true],
  fashion:    [0xede6df, 0xd2c7bc, 0x292630, 0xb8758e, 0x3c3444, 0xfff4e4, false],
  clinic:     [0xeaf4f4, 0xc8dede, 0x2e6f73, 0x3aa39a, 0x337c82, 0xe8ffff, false],
  bank:       [0xe0d9cc, 0xbdb5a6, 0x4c4338, 0x2b4b5c, 0x2a3b48, 0xfff0c4, false],
  hotel:      [0xe5ded2, 0xc4bab0, 0x453548, 0x325e78, 0x373156, 0xffebae, false],
  tech:       [0x242e3d, 0x35455c, 0x2e3f57, 0x2b6e8c, 0x1d3448, 0x74f4ff, false],
  dojo:       [0xcba675, 0xa68254, 0x4a3122, 0x7d2a24, 0x3a2e26, 0xffe5b0, true],
  gallery:    [0xe6e8ec, 0xc7ccd4, 0x383e4a, 0x4d5a7a, 0x3a4354, 0xf2f8ff, false],
  media:      [0x1e2536, 0x303c56, 0x2d374e, 0x3d4f82, 0x232d48, 0x9ceeff, false],
};

/* ---------- Core Room Builder with Strict Clearance Guards ---------- */

function createRoomHelper(ctx, isUpstairs) {
  const { w, d, h, theme = 0, accent = GOLD, brand, floors = 2, box, solid, poster } = ctx;
  const cat = resolveCategory(brand, theme);
  const pal = CAT_PALETTES[cat] || CAT_PALETTES.cafe;
  let [floor, grout, trim, fabric, carpet, light, woodFloor] = pal;

  if (brand) {
    if (Number.isFinite(brand.wallHex) && cat !== 'karaoke' && cat !== 'jewelry' && cat !== 'arcade' && cat !== 'cinema' && cat !== 'tech' && cat !== 'media') {
      floor = mixHex(floor, brand.wallHex, 0.16);
    }
    if (Number.isFinite(brand.trimHex)) trim = mixHex(trim, brand.trimHex, 0.28);
    if (Number.isFinite(brand.accentHex)) fabric = mixHex(fabric, brand.accentHex, 0.22);
  }

  const maxX = w / 2 - 0.8;
  const maxZ = d / 2 - 1.2;
  const hasCore = isUpstairs || floors >= 2;

  const screens = [];
  const stations = [];
  const discoLights = [];
  const _placed = [];

  function overlaps(ax0, ax1, az0, az1, bx0, bx1, bz0, bz1) {
    return ax0 < bx1 && ax1 > bx0 && az0 < bz1 && az1 > bz0;
  }

  function overlapsPlaced(x, z, sx, sz) {
    const x0 = x - sx / 2, x1 = x + sx / 2;
    const z0 = z - sz / 2, z1 = z + sz / 2;
    for (let i = 0; i < _placed.length; i++) {
      const p = _placed[i];
      if (p && overlaps(x0, x1, z0, z1, p.minX, p.maxX, p.minZ, p.maxZ)) return true;
    }
    return false;
  }

  function isSolidSafe(x, z, sx, sz) {
    if (!Number.isFinite(x) || !Number.isFinite(z) || !Number.isFinite(sx) || !Number.isFinite(sz)) return false;
    if (sx <= 0.02 || sz <= 0.02) return false;
    const x0 = x - sx / 2, x1 = x + sx / 2;
    const z0 = z - sz / 2, z1 = z + sz / 2;
    // Stay strictly inside storefront glass perimeter
    if (x0 < -maxX - 0.05 || x1 > maxX + 0.05 || z0 < -maxZ - 0.05 || z1 > maxZ + 0.05) return false;
    // Keep central doorway corridor |x| < 2.65m 100% open & walkable!
    if (overlaps(x0, x1, z0, z1, -2.65, 2.65, -d / 2, d / 2)) return false;
    // Keep west staircase and east lift zones completely clear when floors >= 2 or upstairs
    if (hasCore) {
      if (overlaps(x0, x1, z0, z1, -8.55, -4.15, -5.2, 5.2)) return false;
      if (overlaps(x0, x1, z0, z1, 3.85, 8.95, -2.55, 2.55)) return false;
    }
    return true;
  }

  function b(x, y, z, sx, sy, sz, hex, style = 'matte', yaw = 0, pitch = 0) {
    if (!Number.isFinite(x) || !Number.isFinite(y) || !Number.isFinite(z)) return;
    if (!Number.isFinite(sx) || !Number.isFinite(sy) || !Number.isFinite(sz)) return;
    if (sx <= 0.005 || sy <= 0.005 || sz <= 0.005) return;
    const safeStyle = VALID_STYLES.has(style) ? style : 'matte';
    box(x, y, z, sx, sy, sz, hex, safeStyle, yaw || 0, pitch || 0);
  }

  function s(x, z, sx, sz, top = 1.3) {
    if (!isSolidSafe(x, z, sx, sz)) return false;
    solid(x, z, sx, sz, top);
    return true;
  }

  function cyl(x, y, z, dia, height, hex) {
    b(x, y, z, dia, height, dia, hex, 'round');
  }

  function orb(x, y, z, sx, sy, sz, hex) {
    b(x, y, z, sx, sy, sz, hex, 'orb');
  }

  function glow(x, y, z, sx, sy, sz, hex = light, yaw = 0) {
    b(x, y, z, sx, sy, sz, hex, 'glow', yaw);
  }

  function ring(x, y, z, dia, thick, hex) {
    b(x, y, z, dia, thick, dia, hex, 'ring');
  }

  function addScreen(x, y, z, sw, sh, yaw, role, title) {
    screens.push({ x, y, z, w: sw, h: sh, yaw, role, title: title || brand?.shortName || cat.toUpperCase() });
  }

  function addStation(x, z, prompt, toast, opts = {}) {
    stations.push({
      x,
      z,
      y: 0,
      prompt,
      toast,
      ...(opts.rest ? { rest: opts.rest } : {}),
      ...(opts.heal ? { heal: opts.heal } : {}),
      ...(opts.screenRole ? { screenRole: opts.screenRole } : {}),
      ...(opts.discoBoost ? { discoBoost: true } : {}),
    });
  }

  function addDisco(x, y, z, color) {
    discoLights.push({ x, y, z, color });
  }

  // Axis-aligned quarter-turn local frame helper so props, solids, screens & stations stay synced
  function frame(cx, cz, turn = 0) {
    const yaw = turn * Math.PI / 2;
    const c = Math.round(Math.cos(yaw));
    const sn = Math.round(Math.sin(yaw));
    const wx = (x, z) => cx + c * x + sn * z;
    const wz = (x, z) => cz + c * z - sn * x;
    return {
      cx, cz, yaw, wx, wz,
      part(x, y, z, sx, sy, sz, hex, style = 'matte', tilt = 0, pitch = 0) {
        b(wx(x, z), y, wz(x, z), sx, sy, sz, hex, style, yaw + tilt, pitch);
      },
      block(x, z, sx, sz, top = 1.3) {
        return s(wx(x, z), wz(x, z), sn ? sz : sx, sn ? sx : sz, top);
      },
      cyl(x, y, z, dia, height, hex) {
        b(wx(x, z), y, wz(x, z), dia, height, dia, hex, 'round');
      },
      orb(x, y, z, sx, sy, sz, hex, tilt = 0) {
        b(wx(x, z), y, wz(x, z), sx, sy, sz, hex, 'orb', yaw + tilt);
      },
      glow(x, y, z, sx, sy, sz, hex = light, tilt = 0) {
        b(wx(x, z), y, wz(x, z), sx, sy, sz, hex, 'glow', yaw + tilt);
      },
      ring(x, y, z, dia, thick, hex) {
        b(wx(x, z), y, wz(x, z), dia, thick, dia, hex, 'ring');
      },
      screen(x, y, z, sw, sh, role, title, flip = false) {
        addScreen(wx(x, z), y, wz(x, z), sw, sh, yaw + (flip ? Math.PI : 0), role, title);
      },
      station(x, z, prompt, toast, opts) {
        addStation(wx(x, z), wz(x, z), prompt, toast, opts);
      },
      disco(x, y, z, color) {
        addDisco(wx(x, z), y, wz(x, z), color);
      },
    };
  }

  return {
    w, d, h, theme, accent, brand, floors, cat, isUpstairs, hasCore,
    X: maxX, Z: maxZ,
    _placed, overlapsPlaced,
    floor, grout, trim, fabric, carpet, light, woodFloor,
    b, s, solid: s, cyl, orb, glow, ring, poster,
    addScreen, addStation, addDisco, frame,
    result: () => ({ screens, stations, discoLights }),
  };
}

/* ---------- Room Module Placement Helpers & Shared Architectural Props ---------- */

function placeFirst(fn, R, candidates, opts = {}) {
  for (let i = 0; i < candidates.length; i++) {
    const [cx, cz, turn = 0] = candidates[i];
    if (canPlaceRoom(R, cx, cz, opts._rw || 0.2, opts._rd || 0.2, turn)) {
      // Let builder perform its own exact footprint validation & claim
    }
    if (fn(R, cx, cz, turn, opts)) return true;
  }
  return false;
}

function placeRestroom(R, opts = {}, preferred = null) {
  const { X, Z } = R;
  const wx = Math.min(X - 1.75, 11.45);
  const wz = Math.min(Z - 1.7, 10.9);
  const defaults = [
    [-wx, 3.3, 0],
    [-wx, -3.3, 2],
    [wx, 0, 0],
    [-wx, wz, 2],
    [-wx, -wz, 0],
  ];
  const candidates = preferred ? [...preferred, ...defaults] : defaults;
  return placeFirst(buildPublicRestroom, R, candidates, opts);
}

function placePrepKitchen(R, mode, opts = {}) {
  const { X, Z } = R;
  const nz = Math.min(Z - 1.55, 11.1);
  const ex = Math.min(X - 1.45, 11.65);
  const candidates = [
    [7.6, -nz, 0],
    [-7.4, -nz, 0],
    [ex, 0, 3],
  ];
  return placeFirst(buildPrepKitchen, R, candidates, { mode, ...opts });
}

function buildCashierCheckoutCounter(F, x, z, opts = {}) {
  const w = opts.len ?? 2.5;
  const baseHex = opts.baseHex ?? WALNUT;
  const topHex = opts.topHex ?? MILK;
  const accentHex = opts.accentHex ?? GOLD;
  F.block(x, z, w, 0.92, 1.45);
  F.part(x, 0.48, z, w - 0.06, 0.96, 0.84, baseHex, 'wood');
  F.part(x, 0.99, z, w, 0.07, 0.92, topHex, 'stone');
  F.glow(x, 0.14, z + 0.44, w - 0.22, 0.04, 0.03, accentHex);
  // POS touchscreen register + card reader
  F.part(x - 0.35, 1.24, z - 0.08, 0.46, 0.34, 0.08, INK, 'metal', 0, -0.18);
  F.glow(x - 0.35, 1.24, z - 0.03, 0.38, 0.26, 0.02, 0x52f2ff, 0, -0.18);
  F.part(x + 0.12, 1.07, z + 0.14, 0.16, 0.08, 0.22, INK, 'metal');
  // Packaging boxes / shopping bags / arcade prizes depending on style
  if (opts.style === 'arcade') {
    const pCols = [0xff52c8, 0x38f2ff, 0xffd24c];
    for (let i = 0; i < 3; i++) {
      F.orb(x + 0.48 + i * 0.24, 1.18, z - 0.04, 0.2, 0.24, 0.2, pCols[i]);
    }
  } else if (opts.style === 'bakery' || opts.style === 'patisserie') {
    const boxCol = opts.style === 'patisserie' ? 0xffbfd6 : 0xf4e3c8;
    F.part(x + 0.65, 1.14, z - 0.04, 0.42, 0.22, 0.38, boxCol, 'matte');
    F.part(x + 0.65, 1.32, z - 0.04, 0.36, 0.16, 0.32, boxCol, 'matte');
    F.part(x - 0.92, 1.15, z, 0.22, 0.26, 0.14, 0xc8965c, 'matte'); // kraft bag
  } else {
    F.part(x + 0.62, 1.16, z - 0.02, 0.28, 0.28, 0.14, accentHex, 'fabric');
    F.part(x + 0.92, 1.14, z + 0.04, 0.24, 0.24, 0.14, 0x38587a, 'fabric');
  }
}

function buildLuggageValetRack(F, x, z) {
  F.block(x, z, 2.7, 0.92, 2.15);
  F.part(x, 0.12, z, 2.6, 0.14, 0.84, WALNUT, 'wood');
  for (const sx of [-1.22, 0, 1.22]) {
    F.cyl(x + sx, 1.06, z - 0.34, 0.05, 1.98, GOLD);
    F.cyl(x + sx, 1.06, z + 0.34, 0.05, 1.98, GOLD);
  }
  F.part(x, 1.12, z, 2.58, 0.06, 0.8, OAK, 'wood');
  F.part(x, 2.02, z, 2.64, 0.06, 0.84, GOLD, 'metal');
  // Stacked luxury hardshell suitcases across two tiers
  const cases = [
    [-0.82, 0.48, 0.62, 0.56, 0.44, 0x8c3028],
    [-0.04, 0.52, 0.66, 0.64, 0.46, 0x26425e],
    [0.78, 0.46, 0.58, 0.52, 0.42, 0xc99c58],
    [-0.55, 1.44, 0.56, 0.52, 0.42, 0x453548],
    [0.42, 1.48, 0.64, 0.58, 0.44, 0x346458],
  ];
  for (const [cx, cy, sw, sh, sd, col] of cases) {
    F.part(x + cx, cy, z, sw, sh, sd, col, 'cushion');
    F.part(x + cx, cy + sh / 2 + 0.04, z, 0.18, 0.05, 0.06, GOLD, 'metal');
  }
}

function buildArmoredSafeAlcove(F, x, z) {
  F.block(x, z, 1.15, 0.95, 1.55);
  F.part(x, 0.72, z, 1.08, 1.44, 0.88, 0x2a313e, 'metal');
  F.part(x, 0.72, z + 0.44, 0.96, 1.32, 0.05, 0x3a4354, 'metal');
  F.ring(x, 0.78, z + 0.48, 0.38, 0.045, GOLD);
  F.glow(x + 0.32, 1.12, z + 0.48, 0.14, 0.18, 0.03, 0x48f2a8);
}

function buildGoldsmithBench(F, x, z) {
  F.block(x, z, 2.25, 1.05, 1.5);
  F.part(x, 0.44, z, 2.18, 0.88, 0.92, WALNUT, 'wood');
  F.part(x, 0.9, z, 2.24, 0.07, 0.98, OAK, 'wood');
  // Magnifying brass lamp + mini anvil + ring mandrel + velvet gem tray
  F.cyl(x - 0.75, 1.16, z - 0.24, 0.04, 0.48, GOLD);
  F.glow(x - 0.64, 1.38, z - 0.12, 0.24, 0.06, 0.18, 0xfff4d4);
  F.part(x - 0.12, 1.0, z, 0.28, 0.14, 0.14, 0x3b4250, 'metal'); // jeweler anvil
  F.part(x + 0.56, 0.96, z, 0.54, 0.04, 0.42, 0x17244d, 'fabric'); // velvet gem tray
  F.glow(x + 0.48, 1.01, z, 0.07, 0.07, 0.07, 0x9ef7ff);
  F.glow(x + 0.66, 1.01, z, 0.07, 0.07, 0.07, 0xff3b6b);
  // Jeweler's round stool
  F.cyl(x, 0.26, z + 0.8, 0.08, 0.48, GOLD);
  F.cyl(x, 0.52, z + 0.8, 0.44, 0.1, 0x5c1428);
}

function buildStudyDeskSet(F, x, z, opts = {}) {
  const mode = opts.mode || 'study';
  F.block(x, z, 2.65, 1.4, 1.35);
  F.part(x, 0.39, z, 2.58, 0.78, 0.84, mode === 'dev' ? 0x222c3e : WALNUT, 'wood');
  F.part(x, 0.8, z, 2.64, 0.06, 0.9, mode === 'dev' ? 0x314058 : OAK, mode === 'dev' ? 'metal' : 'wood');
  if (mode === 'dev') {
    for (const dx of [-0.65, 0.65]) {
      F.part(x + dx, 1.08, z - 0.16, 0.68, 0.4, 0.05, INK, 'metal');
      F.glow(x + dx, 1.08, z - 0.13, 0.6, 0.32, 0.02, 0x4af2ff);
      F.part(x + dx, 0.84, z + 0.14, 0.44, 0.03, 0.18, CHROME, 'metal');
    }
  } else {
    // Banker lamp + laptop + books
    F.cyl(x, 0.96, z - 0.2, 0.05, 0.28, GOLD);
    F.part(x, 1.12, z - 0.2, 0.32, 0.12, 0.18, 0x2c7858, 'glass');
    F.glow(x, 1.06, z - 0.2, 0.24, 0.04, 0.12, 0xffe4a0);
    F.part(x - 0.68, 0.85, z, 0.38, 0.03, 0.28, CHROME, 'metal');
    F.glow(x - 0.68, 0.97, z - 0.12, 0.34, 0.22, 0.02, 0x8ef2ff);
    F.part(x + 0.68, 0.89, z, 0.34, 0.12, 0.24, 0x9c3228, 'matte');
    F.cyl(x + 0.95, 0.89, z + 0.16, 0.1, 0.12, MILK);
  }
  for (const sx of [-0.65, 0.65]) {
    F.cyl(x + sx, 0.24, z + 0.72, 0.08, 0.44, INK);
    F.part(x + sx, 0.47, z + 0.72, 0.48, 0.1, 0.46, mode === 'dev' ? 0x2b6e8c : 0x387a6e, 'cushion');
    F.part(x + sx, 0.78, z + 0.92, 0.46, 0.56, 0.09, mode === 'dev' ? 0x2b6e8c : 0x387a6e, 'cushion');
  }
}

function buildTicketVendingMachine(F, x, z) {
  F.block(x, z, 1.05, 0.74, 1.95);
  F.part(x, 0.95, z, 0.98, 1.9, 0.66, 0xf2e4cc, 'metal');
  F.part(x, 1.72, z + 0.34, 0.9, 0.24, 0.04, 0x9c221b, 'matte');
  F.glow(x, 1.72, z + 0.37, 0.78, 0.12, 0.02, 0xffe096);
  // Illuminated ticket selection button grid
  F.part(x, 1.24, z + 0.34, 0.78, 0.56, 0.03, INK, 'matte');
  for (let r = 0; r < 3; r++) {
    for (let c = 0; c < 4; c++) {
      F.glow(x - 0.24 + c * 0.16, 1.4 - r * 0.15, z + 0.36, 0.11, 0.09, 0.02, (r + c) % 2 ? 0xffc864 : 0xfff5e0);
    }
  }
  F.part(x, 0.56, z + 0.34, 0.56, 0.24, 0.04, 0x222026, 'metal');
}

function buildVendingMachineBank(F, x, z) {
  F.block(x, z, 2.2, 0.82, 2.05);
  for (const [dx, bodyCol, glowCol] of [[-0.56, 0x22305c, 0x38f2ff], [0.56, 0x5c1c46, 0xff4fd8]]) {
    F.part(x + dx, 1.0, z, 0.98, 2.0, 0.74, bodyCol, 'metal');
    F.part(x + dx, 1.32, z + 0.36, 0.78, 0.88, 0.04, 0xd8f8ff, 'glass');
    F.glow(x + dx, 1.32, z + 0.38, 0.68, 0.76, 0.02, glowCol);
    F.part(x + dx, 0.44, z + 0.36, 0.72, 0.32, 0.04, INK, 'metal');
  }
}

function buildRacingSimCockpit(F, x, z, col = 0x38f2ff) {
  F.block(x, z, 1.35, 2.05, 1.55);
  F.part(x, 0.12, z, 1.28, 0.22, 1.98, 0x1a1738, 'metal');
  F.glow(x, 0.04, z, 1.32, 0.04, 2.0, col);
  // Bucket racing seat
  F.part(x, 0.42, z + 0.48, 0.64, 0.16, 0.62, 0x2a1e44, 'cushion');
  F.part(x, 0.86, z + 0.74, 0.62, 0.82, 0.16, col, 'cushion');
  // Steering column + glowing wheel
  F.part(x, 0.66, z - 0.12, 0.14, 0.52, 0.18, INK, 'metal', 0, -0.3);
  F.ring(x, 0.88, z - 0.02, 0.36, 0.05, col);
  // Triple curved racing monitors
  F.part(x, 1.08, z - 0.78, 1.18, 0.56, 0.08, INK, 'metal');
  F.glow(x, 1.08, z - 0.73, 1.08, 0.46, 0.025, col);
}

function buildTicketBoxOffice(F, x, z) {
  F.block(x, z, 2.4, 1.08, 2.45);
  F.part(x, 0.52, z, 2.34, 1.04, 1.0, 0x6b1828, 'wood');
  F.part(x, 1.06, z, 2.4, 0.07, 1.08, GOLD, 'metal');
  F.part(x, 1.66, z, 2.24, 1.14, 0.9, 0xd8f4ff, 'glass');
  F.part(x, 2.3, z, 2.44, 0.22, 1.08, 0x261a2c, 'metal');
  F.glow(x, 2.3, z + 0.55, 2.1, 0.1, 0.03, GOLD);
  // Twin brass queue stanchions
  for (const sx of [-0.9, 0.9]) {
    F.cyl(x + sx, 0.48, z + 0.96, 0.06, 0.92, GOLD);
    F.cyl(x + sx, 0.04, z + 0.96, 0.28, 0.06, GOLD);
  }
  F.part(x, 0.78, z + 0.96, 1.72, 0.05, 0.05, 0x9c1b2e, 'fabric');
}

function buildAtmKioskBank(F, x, z) {
  F.block(x, z, 3.1, 0.82, 2.15);
  F.part(x, 1.05, z, 3.04, 2.1, 0.74, 0x2c3646, 'metal');
  F.part(x, 2.08, z, 3.08, 0.12, 0.8, GOLD, 'metal');
  F.glow(x, 1.94, z + 0.39, 2.75, 0.08, 0.03, 0x58f2b0);
  for (const dx of [-0.95, 0, 0.95]) {
    F.part(x + dx, 1.32, z + 0.37, 0.68, 0.52, 0.04, INK, 'metal');
    F.glow(x + dx, 1.32, z + 0.4, 0.58, 0.42, 0.02, 0x4af2ff);
    F.part(x + dx, 0.94, z + 0.4, 0.64, 0.08, 0.18, CHROME, 'metal');
  }
}

function buildSecurityReceptionDesk(F, x, z) {
  F.block(x, z, 3.1, 1.02, 1.4);
  F.part(x, 0.5, z, 3.04, 1.0, 0.92, 0x1b2638, 'metal');
  F.part(x, 1.03, z, 3.1, 0.07, 1.0, 0x8ce8ff, 'glass');
  F.glow(x, 0.14, z + 0.48, 2.86, 0.05, 0.03, 0x4af2ff);
  F.glow(x, 0.92, z + 0.48, 2.86, 0.04, 0.03, 0x4effcc);
  for (const dx of [-0.7, 0.7]) {
    F.part(x + dx, 1.28, z - 0.1, 0.56, 0.36, 0.05, INK, 'metal');
    F.glow(x + dx, 1.28, z - 0.07, 0.48, 0.28, 0.02, 0x4af2ff);
  }
}

function buildListeningBooth(F, x, z) {
  F.block(x, z, 2.2, 1.55, 2.25);
  F.part(x, 1.1, z - 0.68, 2.15, 2.2, 0.14, 0x221b34, 'wood');
  F.glow(x, 2.02, z - 0.59, 1.85, 0.05, 0.03, 0xb378ff);
  // Turntable stand + hi-fi amp + velvet armchair
  F.part(x - 0.52, 0.44, z - 0.24, 0.86, 0.88, 0.64, WALNUT, 'wood');
  F.cyl(x - 0.52, 0.92, z - 0.24, 0.48, 0.04, 0x101014);
  F.cyl(x - 0.52, 0.95, z - 0.24, 0.14, 0.02, 0xff7852);
  F.part(x + 0.46, 0.36, z + 0.12, 0.82, 0.36, 0.78, 0x6e4296, 'cushion');
  F.part(x + 0.46, 0.74, z + 0.42, 0.82, 0.56, 0.18, 0x6e4296, 'cushion');
}

function buildCatwalkRunway(F, x, z) {
  // Walk-on illuminated runway platform (flat 0.07m height, zero blocking solid!)
  F.part(x, 0.035, z, 2.1, 0.07, 4.4, MILK, 'stone');
  for (const sx of [-1.04, 1.04]) {
    F.glow(x + sx, 0.08, z, 0.05, 0.02, 4.3, GOLD);
  }
  F.glow(x, 0.08, z + 2.16, 2.0, 0.02, 0.05, 0xff8cb4);
}

function buildGreenRoomVanity(F, x, z) {
  F.block(x, z, 2.2, 0.82, 1.95);
  F.part(x, 0.42, z, 2.15, 0.84, 0.68, 0x222c44, 'wood');
  F.part(x, 0.86, z, 2.2, 0.05, 0.74, MILK, 'stone');
  // Hollywood lit bulb vanity mirror
  F.part(x, 1.44, z - 0.26, 1.76, 0.96, 0.06, INK, 'metal');
  F.part(x, 1.44, z - 0.22, 1.56, 0.78, 0.02, 0xdff2fa, 'glass');
  for (let i = -3; i <= 3; i++) {
    F.glow(x + i * 0.24, 1.88, z - 0.2, 0.06, 0.06, 0.04, 0xfff2c4);
  }
  F.cyl(x, 0.26, z + 0.64, 0.08, 0.48, CHROME);
  F.cyl(x, 0.52, z + 0.64, 0.46, 0.1, 0xff4068);
}

function buildPodcastBooth(F, x, z) {
  F.block(x, z, 2.35, 1.85, 1.4);
  F.cyl(x, 0.4, z, 1.45, 0.78, 0x222c44);
  F.cyl(x, 0.81, z, 1.52, 0.06, OAK);
  F.glow(x, 0.92, z, 0.42, 0.12, 0.08, 0xff3858); // ON AIR tabletop sign
  for (const sx of [-0.46, 0.46]) {
    F.cyl(x + sx, 1.0, z, 0.04, 0.34, CHROME);
    F.orb(x + sx * 0.82, 1.18, z, 0.11, 0.11, 0.11, INK);
    F.part(x + sx * 1.9, 0.44, z, 0.48, 0.12, 0.48, 0x3d4f82, 'cushion');
    F.part(x + sx * 2.15, 0.76, z, 0.1, 0.58, 0.46, 0x3d4f82, 'cushion');
  }
}

function buildCocktailServiceBar(F, x, z) {
  F.block(x, z, 2.8, 0.95, 1.65);
  F.part(x, 0.5, z, 2.74, 1.0, 0.86, 0x1b1534, 'wood');
  F.part(x, 1.03, z, 2.8, 0.07, 0.94, 0x2a204a, 'stone');
  F.glow(x, 0.14, z + 0.45, 2.58, 0.05, 0.04, 0xff38c8);
  F.glow(x, 0.96, z + 0.45, 2.58, 0.04, 0.04, 0x2cf2ff);
  const bCols = [0xff4fd8, 0x2cf2ff, 0xffd24c, 0x52ff98, 0xb378ff];
  for (let i = 0; i < 5; i++) {
    F.cyl(x - 0.96 + i * 0.48, 1.24, z - 0.14, 0.11, 0.34, bCols[i]);
  }
}

function buildIkebanaWorkshopTable(F, x, z) {
  F.block(x, z, 2.85, 1.25, 1.35);
  F.part(x, 0.42, z, 2.75, 0.84, 1.1, OAK, 'wood');
  F.part(x, 0.86, z, 2.82, 0.06, 1.18, MILK, 'stone');
  for (const dx of [-0.85, 0, 0.85]) {
    F.cyl(x + dx, 1.0, z, 0.24, 0.24, 0x476e54);
    F.orb(x + dx, 1.22, z, 0.32, 0.26, 0.32, dx < 0 ? 0xff7eb8 : (dx > 0 ? 0xffd242 : 0xa86eff));
  }
}

function buildMeditationAlcove(F, x, z) {
  F.part(x, 0.035, z, 3.2, 0.06, 2.6, 0xbab472, 'fabric');
  F.block(x, z, 1.45, 0.95, 0.65);
  F.part(x, 0.22, z, 1.38, 0.36, 0.86, WALNUT, 'wood');
  F.part(x, 0.42, z, 1.44, 0.05, 0.92, OAK, 'wood');
  F.cyl(x - 0.24, 0.52, z, 0.2, 0.16, 0x2d4a3e); // teapot
  F.glow(x + 0.24, 0.56, z, 0.08, 0.16, 0.08, 0xffd27a); // incense candle
  for (const sz of [-0.82, 0.82]) {
    F.part(x, 0.11, z + sz, 0.64, 0.1, 0.64, 0x7d2a24, 'cushion');
  }
}

function buildNurseStation(F, x, z) {
  F.block(x, z, 3.0, 0.98, 1.45);
  F.part(x, 0.5, z, 2.94, 1.0, 0.88, 0xf2f9f9, 'stone');
  F.part(x, 1.03, z, 3.0, 0.07, 0.96, 0x3aa39a, 'stone');
  F.glow(x, 0.14, z + 0.46, 2.8, 0.05, 0.03, 0x38e4b8);
  for (const dx of [-0.7, 0.7]) {
    F.part(x + dx, 1.28, z - 0.08, 0.52, 0.34, 0.05, INK, 'metal');
    F.glow(x + dx, 1.28, z - 0.05, 0.44, 0.26, 0.02, 0x52f8d4);
  }
}

/* ---------- Shared Architectural Shell & Reusable High-Detail Props ---------- */

function buildFloorAndCeiling(R, opts = {}) {
  const { w, d, h, X, Z, floor, grout, trim, carpet, light, accent, woodFloor, isUpstairs, b, glow, ring } = R;
  const runnerColor = opts.runnerColor ?? carpet;
  const runnerTrim = opts.runnerTrim ?? BRASS;
  const neonStrips = !!opts.neonStrips;
  const neonA = opts.neonA ?? accent;
  const neonB = opts.neonB ?? light;

  if (!isUpstairs) {
    // Full finished ground-floor tile / timber surface
    b(0, -0.045, 0, w - 0.7, 0.09, d - 0.7, floor, woodFloor ? 'wood' : 'stone');
    for (const side of SIDES) {
      for (let x = 3.2; x < X; x += 3.2) b(side * x, 0.002, 0, 0.024, 0.008, Z * 2, grout);
      for (let z = 2.0; z < Z; z += 3.2) b(0, 0.002, side * z, X * 2, 0.008, 0.024, grout);
    }
  }

  // Central walkable runner (always flat y <= 0.035m, zero collision!)
  b(0, 0.012, 0, 3.85, 0.024, Z * 2 + 0.4, runnerColor, 'fabric');
  for (const side of SIDES) {
    b(side * 1.94, 0.018, 0, 0.06, 0.012, Z * 2 + 0.4, runnerTrim, neonStrips ? 'glow' : 'metal');
    // Ceiling cove beams strictly above y >= h - 0.3m
    b(side * 2.55, h - 0.13, 0, 0.32, 0.24, Z * 2, trim, 'wood');
    glow(side * 2.55, h - 0.27, 0, 0.09, 0.03, Z * 2, neonStrips ? (side < 0 ? neonA : neonB) : light);
  }

  // Overhead central corridor fixtures (kept strictly >= 3.45m!)
  const fixtureY = Math.max(3.55, h - 0.65);
  const zMarks = Z > 15 ? [-Z * 0.62, 0, Z * 0.62] : [-Z * 0.55, 0, Z * 0.55];
  for (const z of zMarks) {
    b(0, 0.022, z, 1.35, 0.01, 1.35, runnerTrim, 'matte', Math.PI / 4);
    b(0, 0.028, z, 1.12, 0.01, 1.12, runnerColor, 'fabric', Math.PI / 4);
    b(0, 0.033, z, 0.36, 0.01, 0.36, neonA, neonStrips ? 'glow' : 'matte', Math.PI / 4);

    if (opts.crystalRings) {
      b(0, (h + fixtureY) / 2, z, 0.04, h - fixtureY, 0.04, GOLD, 'metal');
      ring(0, fixtureY + 0.14, z, 2.0, 0.065, GOLD);
      ring(0, fixtureY - 0.04, z, 1.35, 0.06, light);
      b(0, fixtureY - 0.16, z, 0.36, 0.36, 0.36, light, 'orb');
    } else if (neonStrips) {
      b(0, fixtureY + 0.12, z, 2.3, 0.07, 0.14, neonA, 'glow', Math.PI / 4);
      b(0, fixtureY + 0.12, z, 2.3, 0.07, 0.14, neonB, 'glow', -Math.PI / 4);
      b(0, fixtureY - 0.04, z, 0.38, 0.38, 0.38, 0xe8f6ff, 'orb');
    } else {
      b(0, (h + fixtureY) / 2, z, 0.05, h - fixtureY, 0.05, INK, 'metal');
      b(0, fixtureY + 0.06, z, 1.65, 0.11, 1.65, trim, 'metal', Math.PI / 4);
      glow(0, fixtureY - 0.02, z, 1.32, 0.05, 1.32, light, Math.PI / 4);
    }
  }
}

function buildPlanter(R, x, z, potHex = MILK) {
  if (R.overlapsPlaced && R.overlapsPlaced(x, z, 0.9, 0.9)) return;
  if (!R.s(x, z, 0.78, 0.78, 2.1)) return;
  R.cyl(x, 0.32, z, 0.72, 0.64, potHex);
  R.cyl(x, 0.64, z, 0.78, 0.07, BRASS);
  R.cyl(x, 0.68, z, 0.64, 0.03, 0x3b2822);
  for (let i = 0; i < 6; i++) {
    const a = i * 1.05, r = 0.06 + (i % 3) * 0.08, lh = 0.9 + (i % 3) * 0.24;
    R.b(x + Math.cos(a) * r, 0.72 + lh * 0.65, z + Math.sin(a) * r,
      0.34, 0.62, 0.22, [0x4c945c, 0x2d7458, 0x73a854][i % 3], 'leaf', a, 0.25);
  }
}

function buildPendant(R, x, z, y = null, shadeHex = null) {
  const py = y ?? Math.max(3.15, R.h - 1.15);
  R.cyl(x, (R.h + py) / 2, z, 0.032, Math.max(0.2, R.h - py), INK);
  R.cyl(x, py, z, 0.44, 0.16, shadeHex ?? R.trim);
  R.cyl(x, py - 0.09, z, 0.48, 0.04, BRASS);
  R.orb(x, py - 0.16, z, 0.26, 0.22, 0.26, R.light);
}

function buildBistroTable(R, x, z, opts = {}) {
  const topHex = opts.topHex ?? OAK;
  const seatHex = opts.seatHex ?? R.fabric;
  if (!R.s(x, z, 2.55, 1.08, 1.0)) return;
  R.cyl(x, 0.05, z, 0.62, 0.1, INK);
  R.cyl(x, 0.42, z, 0.1, 0.72, BRASS);
  R.cyl(x, 0.79, z, 1.08, 0.08, topHex);
  for (const s of SIDES) {
    const cx = x + s * 0.94;
    R.cyl(cx, 0.23, z, 0.08, 0.44, R.trim);
    R.cyl(cx, 0.46, z, 0.56, 0.12, seatHex);
    R.b(cx + s * 0.24, 0.74, z, 0.08, 0.48, 0.46, R.trim, 'wood');
  }
  if (opts.cup !== false) {
    R.cyl(x - 0.22, 0.87, z + 0.12, 0.16, 0.11, MILK);
    R.cyl(x + 0.22, 0.87, z - 0.12, 0.16, 0.11, MILK);
  }
  if (opts.breadBasket) {
    R.cyl(x, 0.88, z, 0.36, 0.1, 0xb87e42);
    R.orb(x - 0.07, 0.95, z, 0.18, 0.12, 0.13, 0xe29f46);
    R.orb(x + 0.08, 0.96, z + 0.03, 0.19, 0.11, 0.12, 0xd48b38);
  }
  if (opts.flower) {
    R.cyl(x, 0.92, z, 0.14, 0.18, MILK);
    R.orb(x, 1.08, z, 0.22, 0.18, 0.22, opts.flower);
  }
  buildPendant(R, x, z);
}

function buildSofaSet(F, z, facing = 1, seatHex = null, trimHex = null) {
  const fHex = seatHex ?? 0x3b6378;
  const tHex = trimHex ?? WALNUT;
  F.block(0, z, 3.3, 1.0, 1.08);
  const seatZ = z + facing * 0.12;
  F.station(0, z + facing, '[E] Sit on sofa', 'Relaxing on the sofa', {
    rest: { kind: 'seat', x: F.wx(0, seatZ), z: F.wz(0, seatZ), height: 0.58, yaw: F.yaw + (facing < 0 ? Math.PI : 0) },
  });
  F.part(0, 0.24, z, 3.2, 0.26, 0.94, tHex, 'wood');
  F.part(0, 0.46, z, 3.04, 0.24, 0.88, fHex, 'fabric');
  F.part(0, 0.76, z - facing * 0.36, 3.12, 0.58, 0.22, fHex, 'fabric');
  for (const s of SIDES) {
    F.part(s * 1.5, 0.56, z, 0.22, 0.44, 0.96, fHex, 'fabric');
    F.part(s * 1.05, 0.78, z - facing * 0.05, 0.44, 0.42, 0.2, s > 0 ? MILK : GOLD, 'fabric', s * 0.22);
  }
}

function buildWallScreenFrame(F, x, y, z, sw, sh, role, title, frameHex = INK, flip = false) {
  const dir = flip ? -1 : 1;
  F.part(x, y, z - dir * 0.05, sw + 0.22, sh + 0.22, 0.1, frameHex, 'metal');
  F.glow(x, y + sh / 2 + 0.09, z, sw * 0.85, 0.04, 0.06, GOLD);
  F.screen(x, y, z + dir * 0.02, sw, sh, role, title, flip);
}

/* ============================================================================
 * 1. BAKERY — Artisan Bakery (Artisan Bread Counters, Baguettes, Croissants,
 *    Layer Cakes, Woven Bread Baskets & Glowing Brick Deck Baking Oven!)
 * ============================================================================ */

function buildBreadDisplayCounter(F, z, len = 5.4, includeCakes = false) {
  F.block(0, z, len, 1.15, 1.65);
  // Warm timber counter base with vertical slats & marble slab
  F.part(0, 0.48, z, len - 0.1, 0.96, 0.98, WALNUT, 'wood');
  const slats = Math.floor(len / 0.32);
  for (let i = -Math.floor(slats / 2); i <= Math.floor(slats / 2); i++) {
    F.part(i * 0.3, 0.48, z + 0.49, 0.12, 0.78, 0.06, OAK, 'wood');
  }
  F.glow(0, 0.1, z + 0.52, len - 0.3, 0.04, 0.04, 0xffd27a);
  F.part(0, 0.99, z, len + 0.06, 0.09, 1.12, MILK, 'stone');

  // Illuminated crystal-clear glass bakery display hood
  const caseLen = len - 0.35;
  F.part(0, 1.44, z, caseLen, 0.82, 0.92, 0xfff5e4, 'glass');
  for (const sx of SIDES) {
    for (const sz of SIDES) {
      F.part(sx * (caseLen / 2 - 0.02), 1.44, z + sz * 0.44, 0.04, 0.82, 0.04, BRASS, 'metal');
    }
  }
  F.part(0, 1.86, z, caseLen + 0.04, 0.05, 0.94, BRASS, 'metal');
  F.glow(0, 1.82, z + 0.32, caseLen - 0.16, 0.03, 0.05, 0xffe49c);

  // Two internal pastry shelves stocked with unmistakable 3D breads & pastries!
  const cols = Math.max(4, Math.floor(caseLen / 0.82));
  for (let tier = 0; tier < 2; tier++) {
    const sy = 1.07 + tier * 0.38;
    F.part(0, sy, z, caseLen - 0.08, 0.035, 0.84, OAK, 'wood');
    F.glow(0, sy - 0.02, z + 0.38, caseLen - 0.18, 0.02, 0.03, 0xffdf96);

    for (let j = 0; j < cols; j++) {
      const px = (j - (cols - 1) / 2) * (caseLen / cols) * 0.9;
      // White ceramic pastry tray
      F.part(px, sy + 0.035, z, 0.66, 0.026, 0.66, MILK, 'stone');
      const kind = (j + tier * 2) % 4;
      if (includeCakes && tier === 1 && j % 2 === 0) {
        // Frosted Round Celebration Layer Cake with bright strawberries!
        const choco = j % 4 === 0;
        F.cyl(px, sy + 0.13, z, 0.46, 0.16, choco ? 0x5c3320 : 0xfff0d4);
        F.cyl(px, sy + 0.22, z, 0.48, 0.045, choco ? 0xfff2dc : 0xffbfd0);
        F.cyl(px, sy + 0.28, z, 0.3, 0.1, choco ? 0x734128 : 0xfff5e4);
        for (let b = 0; b < 4; b++) {
          const a = b * Math.PI / 2;
          F.orb(px + Math.cos(a) * 0.12, sy + 0.35, z + Math.sin(a) * 0.12, 0.08, 0.08, 0.08, 0xe8324c);
        }
      } else if (kind === 0) {
        // Golden French Baguettes with flour score stripes
        for (const dz of [-0.15, 0.0, 0.15]) {
          F.part(px, sy + 0.1, z + dz, 0.56, 0.1, 0.12, 0xd6903e, 'cushion', 0.18);
          F.part(px - 0.12, sy + 0.15, z + dz, 0.06, 0.025, 0.1, 0xf7e3c0, 'matte', 0.55);
          F.part(px + 0.1, sy + 0.15, z + dz, 0.06, 0.025, 0.1, 0xf7e3c0, 'matte', 0.55);
        }
      } else if (kind === 1) {
        // Curved Golden Butter Croissants (cluster of 3 per tray!)
        for (const dx of [-0.17, 0.0, 0.17]) {
          F.orb(px + dx, sy + 0.11, z, 0.15, 0.12, 0.24, 0xeaa644);
          F.orb(px + dx - 0.05, sy + 0.09, z + 0.1, 0.1, 0.08, 0.12, 0xd48b32);
          F.orb(px + dx + 0.05, sy + 0.09, z - 0.1, 0.1, 0.08, 0.12, 0xd48b32);
        }
      } else if (kind === 2) {
        // Artisan Round Sourdough Boule dusted with ivory flour
        F.orb(px - 0.14, sy + 0.12, z, 0.3, 0.2, 0.28, 0xc77f36);
        F.orb(px - 0.14, sy + 0.21, z, 0.18, 0.04, 0.16, 0xf5ebd4);
        F.orb(px + 0.15, sy + 0.12, z + 0.04, 0.28, 0.19, 0.26, 0xd68e40);
        F.orb(px + 0.15, sy + 0.2, z + 0.04, 0.16, 0.04, 0.14, 0xf5ebd4);
      } else {
        // Braided Brioche & Cinnamon Rolls
        for (const dz of [-0.13, 0.13]) {
          for (const dx of [-0.15, 0.15]) {
            F.cyl(px + dx, sy + 0.1, z + dz, 0.2, 0.12, 0xc97b38);
            F.cyl(px + dx, sy + 0.165, z + dz, 0.15, 0.025, 0xfff4df);
          }
        }
      }
    }
  }
}

function buildBaguetteBasket(F, x, z) {
  F.block(x, z, 0.72, 0.72, 1.35);
  F.cyl(x, 0.34, z, 0.64, 0.68, 0xb87f42);
  F.cyl(x, 0.68, z, 0.68, 0.06, 0x8c5928);
  for (let i = 0; i < 6; i++) {
    const a = i * 1.05;
    F.part(x + Math.cos(a) * 0.14, 0.88, z + Math.sin(a) * 0.14,
      0.13, 0.82, 0.13, i % 2 ? 0xdc9844 : 0xc98234, 'cushion', a, 0.22);
  }
}

function buildBrickDeckOven(F, z) {
  F.block(0, z, 5.2, 1.25, 3.6);
  // Brick hearth mass
  F.part(0, 1.25, z, 5.1, 2.5, 1.15, 0x9b4b34, 'stone');
  F.part(0, 0.42, z + 0.04, 5.2, 0.84, 1.2, 0x733524, 'stone');
  F.part(0, 2.54, z, 5.25, 0.14, 1.24, 0x2a262c, 'metal');
  // Copper exhaust hood & chimney
  F.part(0, 3.05, z, 4.4, 0.88, 1.05, 0xb86d3b, 'metal');
  F.part(0, 3.8, z, 1.5, 0.85, 0.75, 0x8f502a, 'metal');
  // Twin glowing deck oven baking windows with brass handles & loaves baking inside!
  for (const deckY of [1.18, 1.92]) {
    for (const sx of [-1.25, 1.25]) {
      F.part(sx, deckY, z + 0.56, 2.08, 0.56, 0.09, INK, 'metal');
      F.glow(sx, deckY, z + 0.6, 1.82, 0.36, 0.04, deckY < 1.5 ? 0xff7b28 : 0xffaa38);
      F.part(sx, deckY - 0.26, z + 0.64, 1.3, 0.05, 0.08, GOLD, 'metal');
      // Silhouette of hot loaves baking inside the oven window
      for (const lx of [-0.5, 0, 0.5]) {
        F.orb(sx + lx, deckY - 0.08, z + 0.58, 0.28, 0.16, 0.16, 0x6b2f12);
      }
    }
  }
  // Baker's wooden bread peel leaning beside oven
  F.part(2.25, 1.1, z + 0.65, 0.06, 2.1, 0.06, OAK, 'wood', 0, 0.12);
  F.part(2.25, 0.35, z + 0.76, 0.42, 0.52, 0.05, OAK, 'wood', 0, 0.12);
}

function furnishBakeryLobby(R) {
  buildFloorAndCeiling(R, { runnerColor: 0x994a33, runnerTrim: GOLD });
  const { Z, X, floors, brand } = R;

  // Main East-South Bread & Cake Counter + Brick Deck Oven behind it!
  const se = R.frame(7.6, 7.8, 2); // faces -Z/center or let's face +Z? Turn 0 faces +Z!
  // Let's orient SE bay facing +Z (front entrance) with oven at rear (z = 5.0) and counter in front (z = 8.4)
  const bakeryMain = R.frame(7.6, 7.6, 0);
  buildBrickDeckOven(bakeryMain, -2.2);
  buildWallScreenFrame(bakeryMain, 0, 3.05, -1.55, 3.4, 1.55, 'bakery_menu', brand?.shortName, WALNUT);
  buildBreadDisplayCounter(bakeryMain, 0.85, 5.4, true);
  buildBaguetteBasket(bakeryMain, -3.15, 0.85);
  buildBaguetteBasket(bakeryMain, 3.15, 0.85);
  // Interactive station right in front of the warm bread counter!
  bakeryMain.station(0, 2.35,
    '[E] Buy Warm Butter Croissant (+30 HP)',
    `🥖 Savor freshly baked Croissants & Baguettes at ${brand?.name || 'the Bakery'}! (+30 HP)`,
    { heal: 30, screenRole: 'bakery_menu' });

  // North-East Baker's Prep Table & Second Pastry Counter
  const ne = R.frame(7.6, -7.8, 2);
  buildBreadDisplayCounter(ne, 0.5, 4.8, false);
  // Wooden baker's prep & flour table behind it
  ne.block(0, -1.8, 4.4, 1.0, 1.2);
  ne.part(0, 0.48, -1.8, 4.3, 0.9, 0.95, OAK, 'wood');
  ne.part(0, 0.96, -1.8, 4.4, 0.07, 1.02, MILK, 'stone');
  for (const fx of [-1.4, -0.6, 0.3, 1.2]) {
    ne.cyl(fx, 1.15, -1.9, 0.26, 0.32, 0xf8f1e0);
    ne.cyl(fx, 1.32, -1.9, 0.28, 0.05, WALNUT);
  }
  ne.cyl(0.6, 1.04, -1.55, 0.1, 0.52, OAK); // rolling pin

  // South-West & North-West Cozy Bakery Seating with bread baskets + Cashier/Packaging Counter
  buildBistroTable(R, -7.2, Math.min(Z - 2.4, 9.2), { breadBasket: true });
  buildCashierCheckoutCounter(R.frame(-7.2, Math.min(Z - 5.4, 6.4), 0), 0, 0, { style: 'bakery', baseHex: WALNUT, accentHex: GOLD });
  buildBistroTable(R, -7.2, -Math.min(Z - 2.4, 9.2), { breadBasket: true });

  // Back Prep Kitchen & Dishwashing Sink + Customer Restroom (WC)
  placePrepKitchen(R, 'bakery', {
    withStation: true,
    stationPrompt: '[E] Inspect the Dough Prep & Baking Trays',
    stationToast: 'Gleaming prep kitchen filled with the aroma of proofing French butter dough!',
  });
  placeRestroom(R, { withStation: true });

  // 1-Storey Flagship Expansion (e.g. Golden Butter Bakery 1F!): NO stairs/lift -> FULL Bakery Wonderland!
  if (floors === 1) {
    const westIsland = R.frame(-7.2, 0, 1); // faces +X toward central corridor!
    buildBreadDisplayCounter(westIsland, 0.6, 5.2, true);
    buildBaguetteBasket(westIsland, -3.1, 0.6);
    buildBaguetteBasket(westIsland, 3.1, 0.6);
    // Tall wooden bread wall shelving behind the west island
    westIsland.block(0, -2.1, 5.4, 0.72, 2.8);
    westIsland.part(0, 1.35, -2.1, 5.3, 2.7, 0.58, WALNUT, 'wood');
    for (let lv = 0; lv < 4; lv++) {
      const ly = 0.5 + lv * 0.58;
      westIsland.part(0, ly, -1.98, 5.1, 0.05, 0.52, OAK, 'wood');
      for (let k = -4; k <= 4; k++) {
        westIsland.orb(k * 0.52, ly + 0.14, -1.95, 0.36, 0.2, 0.28, (k + lv) % 2 ? 0xd9933f : 0xc77d32);
      }
    }
    westIsland.station(0, 2.2,
      '[E] Pick Braided Brioche & Cream Cake (+30 HP)',
      '🥐 Soft, buttery braided brioche fresh from the oven! (+30 HP)',
      { heal: 30, screenRole: 'bakery_menu' });

    // East central cafe seating where lift would have been
    buildBistroTable(R, 7.6, -0.4, { breadBasket: true, flower: 0xffc857 });
    buildBistroTable(R, 10.6, -0.4, { breadBasket: true });
  } else {
    // Wall bread baskets past west stairs (north clear side)
    const wStrip = R.frame(-Math.min(X - 1.2, 11.0), -1.4, 1);
    buildBaguetteBasket(wStrip, -1.8, 0);
    buildBaguetteBasket(wStrip, 0.6, 0);
  }

  // Corner planters & wide-plot bonus tables
  for (const sx of SIDES) for (const sz of SIDES) buildPlanter(R, sx * (X - 1.2), sz * (Z - 1.2));
  if (X > 15.5) {
    for (const sz of [-6.5, 6.5]) {
      buildBistroTable(R, X - 2.6, sz, { breadBasket: true });
      buildBistroTable(R, -X + 2.6, sz, { breadBasket: true });
    }
  }
}

function furnishBakeryUpstairs(R) {
  buildFloorAndCeiling(R, { runnerColor: 0x994a33, runnerTrim: GOLD });
  const { Z, X, brand } = R;
  // North-East Pastry Tasting Counter & Baking Demo Island
  const ne = R.frame(7.6, -Math.min(Z - 3.6, 8.2), 0);
  buildBreadDisplayCounter(ne, 0, 5.0, true);
  buildWallScreenFrame(ne, 0, 2.75, -1.8, 3.2, 1.45, 'bakery_menu', brand?.shortName, WALNUT);
  ne.station(0, 1.8,
    '[E] Enjoy Floor 2 Tea & Pastries (+25 HP)',
    '☕ Warm fresh-baked pastries paired with fragrant floral tea! (+25 HP)',
    { heal: 25, screenRole: 'bakery_menu' });

  // South-East Cozy Cafe Lounge
  buildBistroTable(R, 7.4, Math.min(Z - 3.2, 8.0), { breadBasket: true, flower: 0xffb84d });
  buildBistroTable(R, 10.6, Math.min(Z - 3.2, 8.0), { breadBasket: true });

  // West Wing Tasting Tables + 2F Customer Restroom (WC)
  buildBistroTable(R, -7.2, -Math.min(Z - 2.4, 8.8), { breadBasket: true });
  buildBistroTable(R, -7.2, Math.min(Z - 2.4, 8.8), { breadBasket: true });
  placeRestroom(R, { withStation: true });
  for (const sx of SIDES) for (const sz of SIDES) buildPlanter(R, sx * (X - 1.2), sz * (Z - 1.2));
}

/* ============================================================================
 * 2. JEWELRY — Fine Jewelry Boutique (Velvet-Lined Glass Vitrines, Sparkling Rings,
 *    Diamond/Ruby/Sapphire/Emerald Gems, Necklace Busts, Tiaras & Crowns!)
 * ============================================================================ */

const GEM_COLORS = [0x9ef7ff, 0xff3260, 0x4692ff, 0x38f294, 0xffe46b];

function buildJewelryVitrine(F, x, z, len = 4.6, velvetHex = 0x17244d) {
  F.block(x, z, len, 1.15, 1.65);
  // Obsidian & brushed-gold cabinet base
  F.part(x, 0.48, z, len, 0.96, 1.04, 0x181a24, 'stone');
  F.part(x, 0.06, z, len + 0.08, 0.12, 1.12, GOLD, 'metal');
  F.part(x, 0.96, z, len + 0.08, 0.07, 1.12, GOLD, 'metal');
  F.glow(x, 0.16, z + 0.54, len - 0.2, 0.03, 0.03, 0xfff0c4);

  // Velvet display tray inside glass showcase
  F.part(x, 1.02, z, len - 0.16, 0.07, 0.92, velvetHex, 'fabric');
  F.part(x, 1.38, z, len - 0.08, 0.68, 0.98, 0xdcf4ff, 'glass');
  for (const sx of SIDES) for (const sz of SIDES) {
    F.part(x + sx * (len / 2 - 0.05), 1.38, z + sz * 0.47, 0.035, 0.68, 0.035, GOLD, 'metal');
  }
  F.part(x, 1.72, z, len - 0.04, 0.035, 1.0, GOLD, 'metal');
  F.glow(x, 1.69, z + 0.42, len - 0.2, 0.025, 0.03, 0xffffff);

  // Rich 3D Luxury Jewelry inside the vitrine!
  const slots = Math.max(4, Math.floor(len / 0.85));
  for (let i = 0; i < slots; i++) {
    const jx = x + (i - (slots - 1) / 2) * (len / slots) * 0.86;
    const gem = GEM_COLORS[i % GEM_COLORS.length];
    if (i % 3 === 0) {
      // Velvet Necklace Bust with gleaming Gold Collar & Hanging Gemstone Pendant!
      F.cyl(jx, 1.18, z - 0.04, 0.24, 0.28, 0x131624);
      F.orb(jx, 1.35, z - 0.04, 0.24, 0.18, 0.18, 0x131624);
      F.ring(jx, 1.31, z + 0.03, 0.24, 0.032, GOLD);
      F.glow(jx, 1.24, z + 0.13, 0.09, 0.11, 0.06, gem);
      F.orb(jx, 1.24, z + 0.14, 0.07, 0.09, 0.07, gem);
    } else if (i % 3 === 1) {
      // Twin Diamond / Ruby Engagement Rings on angled velvet ring-cones!
      for (const dx of [-0.14, 0.14]) {
        const rgem = GEM_COLORS[(i + (dx > 0 ? 1 : 0)) % GEM_COLORS.length];
        F.part(jx + dx, 1.1, z + 0.04, 0.18, 0.1, 0.18, velvetHex === 0x17244d ? 0x5c1428 : 0x17244d, 'fabric');
        F.ring(jx + dx, 1.18, z + 0.04, 0.11, 0.026, GOLD);
        F.glow(jx + dx, 1.24, z + 0.04, 0.075, 0.075, 0.075, rgem);
      }
    } else {
      // Luxury Gold Watches & Gem Bracelets on velvet pillow
      F.part(jx, 1.09, z, 0.34, 0.07, 0.32, 0x261d2e, 'fabric', 0, 0.22);
      F.cyl(jx - 0.08, 1.14, z, 0.13, 0.04, GOLD);
      F.cyl(jx - 0.08, 1.165, z, 0.1, 0.015, 0x152238);
      F.ring(jx + 0.09, 1.15, z, 0.16, 0.03, GOLD);
      F.glow(jx + 0.09, 1.17, z + 0.07, 0.06, 0.06, 0.06, gem);
    }
  }
}

function buildDiamondCrownPedestal(F, x, z, gemHex = 0x9ef7ff) {
  F.block(x, z, 1.35, 1.35, 2.25);
  F.cyl(x, 0.54, z, 1.18, 1.08, 0x181a24);
  F.cyl(x, 0.08, z, 1.26, 0.12, GOLD);
  F.cyl(x, 1.08, z, 1.24, 0.07, GOLD);
  // Velvet royal cushion
  F.part(x, 1.18, z, 0.72, 0.14, 0.72, 0x5e1428, 'cushion');
  // Sparkling Gold Tiara / Royal Crown with glowing faceted diamond centerpiece!
  F.ring(x, 1.32, z, 0.52, 0.055, GOLD);
  for (let i = 0; i < 6; i++) {
    const a = i * Math.PI / 3;
    F.part(x + Math.cos(a) * 0.23, 1.42, z + Math.sin(a) * 0.23, 0.05, 0.18, 0.05, GOLD, 'metal', a);
    F.glow(x + Math.cos(a) * 0.23, 1.52, z + Math.sin(a) * 0.23, 0.065, 0.065, 0.065, i % 2 ? gemHex : 0xff4070);
  }
  F.glow(x, 1.58, z, 0.18, 0.24, 0.18, gemHex, Math.PI / 4);
  // Crystal glass bell cover + overhead gold frame
  F.part(x, 1.56, z, 1.04, 0.92, 1.04, 0xe8f9ff, 'glass');
  F.part(x, 2.04, z, 1.08, 0.05, 1.08, GOLD, 'metal');
  F.glow(x, 2.0, z, 0.65, 0.03, 0.65, 0xffffff);
}

function buildJewelryConsultationDesk(F, x, z) {
  F.block(x, z, 3.0, 1.5, 1.4);
  F.part(x, 0.44, z, 2.6, 0.88, 0.95, 0x1b1e2b, 'wood');
  F.part(x, 0.9, z, 2.75, 0.07, 1.08, MILK, 'stone');
  F.part(x, 0.95, z, 1.25, 0.03, 0.65, 0x17244d, 'fabric'); // velvet gem-inspection pad
  F.ring(x - 0.15, 0.99, z, 0.12, 0.025, GOLD);
  F.glow(x - 0.15, 1.03, z, 0.06, 0.06, 0.06, 0x9ef7ff);
  // Illuminated tabletop vanity mirror
  F.part(x + 0.85, 1.24, z - 0.18, 0.56, 0.62, 0.06, GOLD, 'metal');
  F.glow(x + 0.85, 1.24, z - 0.14, 0.46, 0.52, 0.02, 0xe8f4ff);
  // Twin velvet stools
  for (const sx of [-0.72, 0.72]) {
    F.cyl(x + sx, 0.24, z + 0.86, 0.1, 0.46, GOLD);
    F.cyl(x + sx, 0.49, z + 0.86, 0.54, 0.14, 0x5c1428);
  }
}

function furnishJewelryLobby(R) {
  buildFloorAndCeiling(R, { runnerColor: 0x521528, runnerTrim: GOLD, crystalRings: true });
  const { X, Z, floors, brand } = R;

  // Main South-East Luxury Diamond Gallery
  const se = R.frame(7.6, 7.6, 0);
  buildWallScreenFrame(se, 0, 2.75, -2.5, 3.6, 1.55, 'jewelry_showcase', brand?.shortName, 0x181a24);
  buildJewelryVitrine(se, 0, -0.6, 5.2, 0x17244d);
  buildDiamondCrownPedestal(se, -2.1, 1.8, 0x9ef7ff);
  buildDiamondCrownPedestal(se, 2.1, 1.8, 0xff3b6b);
  se.station(0, 1.15,
    '[E] Admire the Diamond & Fine Jewelry Collection',
    `💎 24K diamonds, rubies & royal crowns sparkle brilliantly at ${brand?.name || 'the Jewelry Boutique'}!`,
    { screenRole: 'jewelry_showcase' });

  // North-East Velvet Showcase, Consultation Salon & Armored Security Safe
  const ne = R.frame(7.6, -7.8, 2);
  buildJewelryVitrine(ne, 0, -0.4, 5.0, 0x5c1428);
  buildJewelryConsultationDesk(ne, 0, 2.1);
  buildArmoredSafeAlcove(R.frame(Math.min(X - 1.5, 11.4), -7.8, 3), 0, 0);

  // South-West Gem Pedestals + Velvet Vitrines
  const sw = R.frame(-7.4, Math.min(Z - 3.2, 8.8), 0);
  buildJewelryVitrine(sw, 0, 0, 4.6, 0x17244d);
  buildDiamondCrownPedestal(sw, -2.7, 0, 0x38f294);

  // North-West VIP Private Mirror & Bridal/Jewelry Styling Booth + Vitrine in front
  placeFirst(buildFittingRoomPair, R, [
    [-7.4, -Math.min(Z - 1.6, 11.1), 0],
    [Math.min(X - 1.45, 11.65), 0, 3],
  ], {
    curtainHex: 0x5c1428,
    wallHex: 0x262938,
    stationPrompt: '[E] Try On Bridal Jewelry & VIP Mirror',
    stationToast: '💎 Jewelers spotlight showcases dazzling brilliance in the VIP mirror!',
  });
  const nw = R.frame(-7.4, -7.2, 2);
  buildJewelryVitrine(nw, 0, 0, 4.2, 0x5c1428);
  buildDiamondCrownPedestal(nw, 2.7, 0, 0x4692ff);

  // Guest Restroom (WC)
  placeRestroom(R, { wallHex: 0xeae5dc, trimHex: GOLD, withStation: true });

  if (floors === 1) {
    const wc = R.frame(-7.2, 0, 1);
    buildDiamondCrownPedestal(wc, 0, 0, 0x9ef7ff);
    buildJewelryVitrine(wc, 0, -2.0, 4.8, 0x17244d);
    const ec = R.frame(7.6, 0, -1);
    buildJewelryConsultationDesk(ec, 0, 0);
  }
  for (const sx of SIDES) for (const sz of SIDES) buildPlanter(R, sx * (X - 1.2), sz * (Z - 1.2), 0x1d202c);
}

function furnishJewelryUpstairs(R) {
  buildFloorAndCeiling(R, { runnerColor: 0x521528, runnerTrim: GOLD, crystalRings: true });
  const { X, Z, brand } = R;
  // North-East VIP Bridal & Royal Crown Salon
  const ne = R.frame(7.6, -Math.min(Z - 3.6, 8.0), 0);
  buildWallScreenFrame(ne, 0, 2.7, -2.1, 3.4, 1.45, 'jewelry_showcase', brand?.shortName, 0x181a24);
  buildDiamondCrownPedestal(ne, 0, 0.2, 0x9ef7ff);
  buildJewelryVitrine(ne, -2.6, 0.2, 2.4, 0x5c1428);
  buildJewelryVitrine(ne, 2.6, 0.2, 2.4, 0x17244d);
  ne.station(0, 1.9,
    '[E] Admire the VIP Royal Crown Collection',
    '👑 One-of-a-kind handcrafted royal jewelry on Floor 2!',
    { screenRole: 'jewelry_showcase' });

  // South-East VIP Velvet Consultation & Vanity Lounge
  const se = R.frame(7.6, Math.min(Z - 3.6, 8.0), 2);
  buildJewelryConsultationDesk(se, 0, 0);
  buildSofaSet(se, -2.1, 1, 0x5c1428, 0x181a24);

  // North-West Master Goldsmith Workshop Bench & Armored Safe + South-West Ruby Crown
  const nw = R.frame(-7.4, -Math.min(Z - 3.0, 8.8), 0);
  buildGoldsmithBench(nw, -0.5, 0);
  buildArmoredSafeAlcove(nw, 1.65, -0.2);
  const sw = R.frame(-7.4, Math.min(Z - 3.0, 8.6), 0);
  buildDiamondCrownPedestal(sw, 0, 0, 0xff3b6b);

  // VIP En-Suite Bathroom Suite on 2F!
  const bwx = Math.min(X - 2.05, 11.15);
  placeFirst(buildBathroomSuite, R, [
    [-bwx, -3.0, 2],
    [-bwx, 3.0, 0],
    [bwx, 0, 0],
  ], {
    bathtub: false,
    trimHex: GOLD,
    wallHex: 0xf4efe8,
    stationPrompt: '[E] Wash Hands & Relax in the VIP Washroom (+10 HP)',
  });

  for (const sx of SIDES) for (const sz of SIDES) buildPlanter(R, sx * (X - 1.2), sz * (Z - 1.2), 0x1d202c);
}

/* ============================================================================
 * 3. KARAOKE — VIP Karaoke Lounge (Walk-In Private VIP Karaoke Rooms with U-Sofas,
 *    Giant Karaoke Lyrics TVs, Twin Standing Mics, Subwoofer Towers & Disco Balls!)
 * ============================================================================ */

function buildKaraokeVipRoom(F, roomLabel, accentA = 0xff38c8, accentB = 0x2cf2ff, roomW = 6.2, roomD = 5.4) {
  const hw = roomW / 2, hd = roomD / 2;
  const wallH = 3.25;

  // Plush dark-violet acoustic VIP room carpet with neon perimeter glow
  F.part(0, 0.018, 0, roomW - 0.1, 0.028, roomD - 0.1, 0x231444, 'fabric');
  F.glow(0, 0.036, -hd + 0.18, roomW - 0.4, 0.02, 0.06, accentA);
  F.glow(0, 0.036, hd - 0.18, roomW - 0.4, 0.02, 0.06, accentB);

  // Back media wall (z = -hd) — acoustic padded dark panels + neon trim
  F.block(0, -hd, roomW, 0.24, wallH);
  F.part(0, wallH / 2, -hd, roomW, wallH, 0.22, 0x1b1530, 'wood');
  for (let i = -3; i <= 3; i++) {
    F.part(i * (roomW / 7.5), 1.65, -hd + 0.13, 0.56, 2.4, 0.06, 0x2a1d4a, 'fabric', 0);
  }
  F.glow(0, wallH - 0.12, -hd + 0.16, roomW - 0.2, 0.06, 0.06, accentA);

  // Side soundproof acoustic-glass partition walls (x = ±hw), leaving the FRONT (+hd) wide open to walk in!
  for (const sx of SIDES) {
    F.block(sx * hw, 0, 0.22, roomD, wallH);
    F.part(sx * hw, 0.65, 0, 0.22, 1.3, roomD, 0x1b1530, 'wood');
    F.part(sx * hw, 2.05, 0, 0.08, 1.5, roomD - 0.3, 0x523482, 'glass');
    F.part(sx * hw, wallH - 0.15, 0, 0.24, 0.3, roomD, 0x1b1530, 'metal');
    F.glow(sx * (hw - 0.12), 1.32, 0, 0.04, 0.05, roomD - 0.2, sx < 0 ? accentA : accentB);
    // Front entry portal pillar cheeks (wide 3.4m open entrance in the center!)
    F.block(sx * (hw - 0.55), hd, 1.1, 0.22, wallH);
    F.part(sx * (hw - 0.55), wallH / 2, hd, 1.1, wallH, 0.22, 0x1d1636, 'wood');
    F.glow(sx * (hw - 1.05), 1.6, hd + 0.12, 0.06, 2.8, 0.06, sx < 0 ? accentB : accentA);
  }
  // Overhead glowing VIP room entrance lintel (high above head height!)
  F.part(0, wallH - 0.18, hd, roomW, 0.34, 0.26, 0x1b1530, 'metal');
  F.glow(0, wallH - 0.36, hd + 0.12, roomW - 0.4, 0.06, 0.06, accentA);

  // GIANT Wall-Mounted Glowing Karaoke Lyrics TV Screen on back media wall!
  const tvW = Math.min(3.45, roomW - 2.3);
  const tvH = 1.75;
  F.part(0, 1.92, -hd + 0.18, tvW + 0.2, tvH + 0.2, 0.1, 0x101018, 'metal');
  F.glow(0, 1.92 + tvH / 2 + 0.08, -hd + 0.22, tvW, 0.05, 0.05, accentB);
  F.screen(0, 1.92, -hd + 0.26, tvW, tvH, 'karaoke_tv', roomLabel);

  // Dual Tall Tower Subwoofer Speakers flanking the Karaoke TV with neon woofer rings!
  for (const sx of SIDES) {
    const spX = sx * (tvW / 2 + 0.55);
    F.block(spX, -hd + 0.52, 0.65, 0.65, 2.3);
    F.part(spX, 1.12, -hd + 0.52, 0.6, 2.24, 0.55, 0x151520, 'matte');
    for (const wy of [0.65, 1.25, 1.78]) {
      F.cyl(spX, wy, -hd + 0.81, wy > 1.5 ? 0.34 : 0.44, 0.04, 0x262636);
      F.glow(spX, wy, -hd + 0.83, wy > 1.5 ? 0.28 : 0.36, wy > 1.5 ? 0.28 : 0.36, 0.02, wy === 1.25 ? accentB : accentA);
    }
  }

  // Twin Standing Stage Microphones on Chrome Mic Stands right in front of the Karaoke TV!
  for (const mx of [-0.75, 0.75]) {
    const mz = -hd + 1.38;
    F.cyl(mx, 0.04, mz, 0.34, 0.07, INK);
    F.cyl(mx, 0.76, mz, 0.045, 1.42, CHROME);
    F.part(mx, 1.48, mz + 0.06, 0.08, 0.08, 0.24, INK, 'metal', 0, -0.35);
    F.orb(mx, 1.54, mz + 0.18, 0.13, 0.13, 0.13, mx < 0 ? 0xff7be5 : 0x62f6ff);
    F.glow(mx, 1.49, mz + 0.12, 0.06, 0.06, 0.06, GOLD);
  }

  // Plush U-Shaped Neon-Trimmed Leather Karaoke Sofa wrapping left, right & back-seating sides!
  const sofaHex = 0x451c66;
  const sideLen = roomD - 2.35;
  for (const sx of SIDES) {
    const ux = sx * (hw - 0.68);
    F.block(ux, 0.52, 0.92, sideLen, 1.05);
    F.part(ux, 0.25, 0.52, 0.88, 0.34, sideLen, 0x1c142e, 'wood');
    F.part(ux, 0.46, 0.52, 0.86, 0.22, sideLen - 0.08, sofaHex, 'fabric');
    F.part(ux + sx * 0.32, 0.76, 0.52, 0.22, 0.56, sideLen, sofaHex, 'fabric');
    F.glow(ux - sx * 0.43, 0.1, 0.52, 0.04, 0.05, sideLen - 0.2, sx < 0 ? accentA : accentB);
    // Colorful neon cushions
    F.part(ux + sx * 0.12, 0.78, 0.1, 0.22, 0.38, 0.38, accentA, 'fabric');
    F.part(ux + sx * 0.12, 0.78, 1.15, 0.22, 0.38, 0.38, accentB, 'fabric');
  }

  // Low Illuminated Glass Karaoke Cocktail Table in the middle of the room!
  const tz = 0.65;
  F.block(0, tz, 1.95, 1.15, 0.72);
  F.part(0, 0.26, tz, 1.7, 0.48, 0.92, 0x18142b, 'metal');
  F.glow(0, 0.08, tz, 1.76, 0.04, 0.98, accentB);
  F.part(0, 0.53, tz, 1.95, 0.06, 1.12, 0x8ce8ff, 'glass');
  // Song-selection touchscreen tablet + glowing drink cups + tambourines!
  F.part(0, 0.61, tz - 0.18, 0.48, 0.05, 0.34, INK, 'metal', 0, 0.35);
  F.glow(0, 0.64, tz - 0.16, 0.42, 0.02, 0.28, 0x52f2ff, 0);
  for (const dx of [-0.62, -0.35, 0.42, 0.68]) {
    F.cyl(dx, 0.65, tz + 0.18, 0.11, 0.17, dx < 0 ? 0xff6ec7 : 0x52f2ff);
  }
  F.ring(0.55, 0.59, tz - 0.22, 0.28, 0.045, GOLD); // tambourine

  // Overhead Sparkling Rainbow Disco Mirror Ball & Orbiting Neon Spotlights!
  const ballY = 3.15;
  F.cyl(0, (3.9 + ballY) / 2, 0.1, 0.04, 0.75, CHROME);
  F.orb(0, ballY, 0.1, 0.56, 0.56, 0.56, 0xe8f4ff);
  F.ring(0, ballY, 0.1, 0.82, 0.05, accentA);
  F.ring(0, ballY + 0.16, 0.1, 1.38, 0.045, accentB);
  const discoCols = [0xff38c8, 0x2cf2ff, 0xffd84a, 0x9c52ff];
  for (let i = 0; i < 4; i++) {
    const a = i * Math.PI / 2 + 0.4;
    F.glow(Math.cos(a) * 0.68, ballY + 0.14, 0.1 + Math.sin(a) * 0.68, 0.14, 0.14, 0.14, discoCols[i]);
  }
  F.disco(0, ballY, 0.1, accentA);
  F.disco(0, ballY - 0.25, 0.1, accentB);

  // Interactive Karaoke Singing Station right inside the room!
  F.station(0, -hd + 1.9,
    `[E] Sing Karaoke in ${roomLabel} · Next Song & Stage Lights`,
    `🎤 Switched to a new hit track & fired up the stage lights in ${roomLabel}! ♪`,
    { screenRole: 'karaoke_tv', discoBoost: true });
}

function buildKaraokeReceptionBar(F) {
  F.block(0, 0, 4.6, 1.1, 1.55);
  F.part(0, 0.5, 0, 4.5, 1.0, 0.96, 0x1b1534, 'wood');
  F.glow(0, 0.14, 0.5, 4.3, 0.06, 0.05, 0xff38c8);
  F.glow(0, 0.96, 0.5, 4.3, 0.05, 0.05, 0x2cf2ff);
  F.part(0, 1.03, 0, 4.6, 0.08, 1.08, 0x282048, 'stone');
  // Dual wireless mic charging docks + song-booking kiosk monitor
  F.part(0, 1.32, 0, 0.72, 0.44, 0.08, INK, 'metal');
  F.glow(0, 1.32, 0.05, 0.64, 0.36, 0.02, 0x2cf2ff);
  for (const mx of [-1.4, -1.1, 1.1, 1.4]) {
    F.cyl(mx, 1.16, 0.08, 0.08, 0.18, CHROME);
    F.orb(mx, 1.27, 0.08, 0.11, 0.11, 0.11, mx < 0 ? 0xff4ad8 : 0x48f4ff);
  }
}

function furnishKaraokeLobby(R) {
  buildFloorAndCeiling(R, {
    runnerColor: 0x211442,
    runnerTrim: 0xff38c8,
    neonStrips: true,
    neonA: 0xff38c8,
    neonB: 0x2cf2ff,
  });
  const { X, Z, floors } = R;

  // VIP Room 01 in South-East Wing (door opens toward -X central corridor!)
  const vip1 = R.frame(7.8, 7.6, -1); // local +Z faces -X (toward central corridor!)
  buildKaraokeVipRoom(vip1, 'VIP ROOM 01', 0xff38c8, 0x2cf2ff, 6.2, 5.4);

  // VIP Room 02 in North-East Wing (door opens toward -X central corridor!)
  const vip2 = R.frame(7.8, -7.6, -1);
  buildKaraokeVipRoom(vip2, 'VIP ROOM 02', 0x2cf2ff, 0xffd24c, 6.2, 5.4);

  // South-West Karaoke Reception & Song-Booking Bar (facing +X/front)
  const rec = R.frame(-7.4, Math.min(Z - 3.0, 8.9), 0);
  buildKaraokeReceptionBar(rec);

  // North-West VIP Lounge Waiting Sofa, Cocktail Bar & Neon Wall Equalizer
  const nw = R.frame(-7.4, -Math.min(Z - 3.0, 8.9), 0);
  buildSofaSet(nw, 0, 1, 0x4b1d6b, 0x1b1534);
  buildCocktailServiceBar(nw, 0, 2.2);
  for (let i = -4; i <= 4; i++) {
    const bh = 0.8 + ((i * 7 + 13) % 5) * 0.35;
    nw.glow(i * 0.45, 1.4 + bh / 2, -1.6, 0.24, bh, 0.08, i % 2 ? 0xff38c8 : 0x2cf2ff);
  }

  // Customer Restroom (WC)
  placeRestroom(R, { signGlow: 0xff38c8, withStation: true });

  // If 1F-only, add a THIRD VIP Room in the open West Center!
  if (floors === 1) {
    const vip3 = R.frame(-7.8, 0, 1); // local +Z faces +X toward corridor
    buildKaraokeVipRoom(vip3, 'VIP ROOM 03', 0xffd24c, 0xff38c8, 6.2, 5.4);
  }
  for (const sx of SIDES) for (const sz of SIDES) buildPlanter(R, sx * (X - 1.15), sz * (Z - 1.15), 0x1b1534);
}

function furnishKaraokeUpstairs(R) {
  buildFloorAndCeiling(R, {
    runnerColor: 0x211442,
    runnerTrim: 0x2cf2ff,
    neonStrips: true,
    neonA: 0x2cf2ff,
    neonB: 0xff38c8,
  });
  const { X, Z } = R;
  // 2F Private VIP Suites 201 & 202 in East Wings!
  const vip201 = R.frame(7.8, -Math.min(Z - 3.8, 7.8), -1);
  buildKaraokeVipRoom(vip201, 'VIP ROOM 201', 0xff38c8, 0xffd24c, 6.0, 5.2);

  const vip202 = R.frame(7.8, Math.min(Z - 3.8, 7.8), -1);
  buildKaraokeVipRoom(vip202, 'VIP ROOM 202', 0x2cf2ff, 0xa252ff, 6.0, 5.2);

  // 2F West Wing VIP Drink Service Bar & Lounge Sofa + 2F Restroom (WC)
  const sw = R.frame(-7.4, Math.min(Z - 3.0, 8.8), 2);
  buildSofaSet(sw, 0, 1, 0x4b1d6b, 0x1b1534);
  const nw = R.frame(-7.4, -Math.min(Z - 3.0, 8.8), 0);
  buildKaraokeReceptionBar(nw);
  buildCocktailServiceBar(nw, 0, 2.1);
  placeRestroom(R, { signGlow: 0x2cf2ff, withStation: true });
  for (const sx of SIDES) for (const sz of SIDES) buildPlanter(R, sx * (X - 1.15), sz * (Z - 1.15), 0x1b1534);
}

/* ============================================================================
 * 4. PATISSERIE — Patisserie & Tea Salon (Cake Vitrines, Macaron Pyramids, Gelato Bar)
 * ============================================================================ */

function buildPatisserieCounter(F, z, len = 5.2) {
  F.block(0, z, len, 1.15, 1.72);
  F.part(0, 0.48, z, len, 0.96, 1.0, 0xf7e6ee, 'wood');
  F.part(0, 0.98, z, len + 0.08, 0.08, 1.12, MILK, 'stone');
  F.part(0, 1.42, z, len - 0.16, 0.78, 0.96, 0xe8f9ff, 'glass');
  F.glow(0, 1.76, z + 0.36, len - 0.3, 0.03, 0.04, 0xfff0f6);
  const cakeCols = [0xffa6c9, 0x8be0b8, 0xffe082, 0xc7a0ff, 0x6b3a2c, 0xff8c94];
  for (let i = 0; i < 6; i++) {
    const cx = (i - 2.5) * (len / 6.6);
    const col = cakeCols[i];
    // Multi-tier pastel cake + macaron pyramid alternating
    if (i % 2 === 0) {
      F.cyl(cx, 1.06, z, 0.56, 0.04, MILK);
      F.cyl(cx, 1.18, z, 0.46, 0.18, col);
      F.cyl(cx, 1.32, z, 0.32, 0.14, MILK);
      F.orb(cx, 1.43, z, 0.12, 0.12, 0.12, 0xe83858);
    } else {
      // Macaron tower pyramid!
      for (let lv = 0; lv < 3; lv++) {
        const r = 0.2 - lv * 0.06;
        for (let k = 0; k < 5 - lv; k++) {
          const a = k * (Math.PI * 2 / (5 - lv));
          F.cyl(cx + Math.cos(a) * r, 1.09 + lv * 0.12, z + Math.sin(a) * r, 0.13, 0.08, cakeCols[(i + lv + k) % cakeCols.length]);
        }
      }
    }
  }
}

function furnishPatisserieLobby(R) {
  buildFloorAndCeiling(R, { runnerColor: 0xd48ca6, runnerTrim: GOLD });
  const { X, Z, floors, brand } = R;
  const se = R.frame(7.6, 7.6, 0);
  buildWallScreenFrame(se, 0, 2.75, -2.2, 3.4, 1.5, 'patisserie_menu', brand?.shortName, 0xb87e94);
  buildPatisserieCounter(se, 0.6, 5.2);
  se.station(0, 2.1,
    '[E] Savor Cream Cake & Macarons (+30 HP)',
    `🧁 Strawberry cream cake & melt-in-your-mouth macarons from ${brand?.name || 'the Patisserie'}! (+30 HP)`,
    { heal: 30, screenRole: 'patisserie_menu' });

  // Gelato & Boba Tea Bar in NE
  const ne = R.frame(7.6, -7.8, 2);
  ne.block(0, 0, 4.8, 1.1, 1.45);
  ne.part(0, 0.48, 0, 4.7, 0.96, 1.0, 0xeadce8, 'wood');
  ne.part(0, 1.15, 0, 4.5, 0.38, 0.9, 0xe0f8ff, 'glass');
  const gelato = [0xffa6c4, 0x98e8c0, 0xffe484, 0xc8a4ff, 0xff9e74, 0x74d8f2];
  for (let i = 0; i < 6; i++) {
    ne.orb((i - 2.5) * 0.68, 1.06, 0, 0.48, 0.24, 0.52, gelato[i]);
  }
  buildBistroTable(R, -7.2, Math.min(Z - 2.6, 9.0), { topHex: MILK, seatHex: 0xe88cb2, flower: 0xff8ec4 });
  buildCashierCheckoutCounter(R.frame(-7.2, Math.min(Z - 5.4, 6.4), 0), 0, 0, { style: 'patisserie', baseHex: 0xf0dce6, accentHex: 0xff8ec4 });
  buildBistroTable(R, -7.2, -Math.min(Z - 2.6, 9.0), { topHex: MILK, seatHex: 0x8ad8c4, flower: 0xffd078 });
  // Pastry Finishing Kitchen & Customer WC
  placePrepKitchen(R, 'patisserie', { withStation: true });
  placeRestroom(R, { withStation: true });
  if (floors === 1) {
    const wc = R.frame(-7.4, 0, 1);
    buildPatisserieCounter(wc, 0, 4.8);
    buildBistroTable(R, 7.6, 0, { topHex: MILK, seatHex: 0xe88cb2, flower: 0xff8ec4 });
  }
  for (const sx of SIDES) for (const sz of SIDES) buildPlanter(R, sx * (X - 1.2), sz * (Z - 1.2));
}

function furnishPatisserieUpstairs(R) {
  buildFloorAndCeiling(R, { runnerColor: 0xd48ca6, runnerTrim: GOLD });
  const { X, Z, brand } = R;
  const ne = R.frame(7.6, -Math.min(Z - 3.6, 8.0), 0);
  buildPatisserieCounter(ne, 0, 4.6);
  buildWallScreenFrame(ne, 0, 2.7, -1.8, 3.2, 1.4, 'patisserie_menu', brand?.shortName, 0xb87e94);
  ne.station(0, 1.8, '[E] Enjoy French Afternoon Tea (+25 HP)', '🫖 Jasmine tea & delicate afternoon pastries feel heavenly! (+25 HP)', { heal: 25, screenRole: 'patisserie_menu' });
  buildBistroTable(R, 7.6, Math.min(Z - 3.2, 8.0), { topHex: MILK, seatHex: 0xe88cb2, flower: 0xff8ec4 });
  buildBistroTable(R, -7.2, Math.min(Z - 2.6, 8.8), { topHex: MILK, seatHex: 0x8ad8c4, flower: 0xc69eff });
  buildBistroTable(R, -7.2, -Math.min(Z - 2.6, 8.8), { topHex: MILK, seatHex: 0xe88cb2, flower: 0xff8ec4 });
  placeRestroom(R, { withStation: true });
  for (const sx of SIDES) for (const sz of SIDES) buildPlanter(R, sx * (X - 1.2), sz * (Z - 1.2));
}

/* ============================================================================
 * 5. CAFE — Specialty Coffee (Chrome Espresso Machine, Grinder, Coffee Bean Sacks,
 *    Copper Roaster & Cozy Cafe Booths)
 * ============================================================================ */

function buildEspressoBar(F, z) {
  F.block(0, z, 5.4, 1.12, 1.75);
  F.part(0, 0.5, z, 5.3, 1.0, 0.98, WALNUT, 'wood');
  F.part(0, 1.03, z, 5.4, 0.09, 1.1, MILK, 'stone');
  F.glow(0, 0.14, z + 0.52, 5.1, 0.04, 0.04, 0xffd282);

  // Heavy Chrome Twin-Group Espresso Machine
  const mx = 0.85;
  F.part(mx, 1.38, z - 0.12, 1.42, 0.62, 0.54, CHROME, 'metal');
  F.part(mx, 1.66, z + 0.08, 1.46, 0.16, 0.64, 0x3b2a22, 'metal');
  for (const gx of [-0.34, 0.34]) {
    F.cyl(mx + gx, 1.48, z + 0.24, 0.16, 0.14, BRASS);
    F.cyl(mx + gx, 1.16, z + 0.24, 0.15, 0.14, MILK);
  }
  // Coffee Grinder with bean hopper
  F.part(mx + 1.12, 1.26, z, 0.32, 0.38, 0.32, INK, 'metal');
  F.cyl(mx + 1.12, 1.58, z, 0.28, 0.28, 0x422618);
  // Glass Pastry Cloche & Pour-over V60 drip station
  F.cyl(-1.45, 1.12, z, 0.56, 0.05, OAK);
  F.orb(-1.45, 1.26, z, 0.52, 0.42, 0.52, 0xeef8ff);
  F.orb(-1.45, 1.2, z, 0.34, 0.18, 0.34, 0xd48e3c);
  for (const dx of [-0.55, -0.15]) {
    F.cyl(dx, 1.18, z + 0.08, 0.16, 0.2, 0x5c321c);
    F.cyl(dx, 1.35, z + 0.08, 0.2, 0.12, MILK);
  }
}

function buildCoffeeBeanSacks(F, x, z) {
  F.block(x, z, 1.5, 1.0, 1.1);
  for (let i = 0; i < 3; i++) {
    const sx = x + (i - 1) * 0.46;
    F.orb(sx, 0.34 + (i === 1 ? 0.18 : 0), z, 0.54, 0.68, 0.52, 0xb89362);
    F.cyl(sx, 0.66 + (i === 1 ? 0.18 : 0), z, 0.32, 0.06, 0x422516);
  }
}

function furnishCafeLobby(R) {
  buildFloorAndCeiling(R, { runnerColor: 0x7d3f30, runnerTrim: BRASS });
  const { X, Z, floors, brand } = R;
  const se = R.frame(7.6, 7.6, 0);
  buildWallScreenFrame(se, 0, 2.75, -2.2, 3.4, 1.5, 'cafe_menu', brand?.shortName, WALNUT);
  buildEspressoBar(se, 0.6);
  buildCoffeeBeanSacks(se, -2.9, -1.2);
  se.station(0, 2.1,
    '[E] Order Craft-Roasted Espresso (+25 HP)',
    `☕ Rich artisan-roasted Espresso at ${brand?.name || 'the Coffee House'}! (+25 HP)`,
    { heal: 25, screenRole: 'cafe_menu' });

  // Coffee Roaster, Back Barista Wash & Cold Storage + Customer WC
  const ne = R.frame(7.6, -7.8, 2);
  buildSofaSet(ne, -1.4, 1, 0x387a6e, WALNUT);
  buildBistroTable(R, 7.6, -5.6, { cup: true });
  placePrepKitchen(R, 'cafe', {
    withStation: true,
    stationPrompt: '[E] Inspect the Brew Bar & Bean Vault',
    stationToast: 'Freshly roasted single-origin Arabica aroma wafts from the brew bar!',
  });
  buildBistroTable(R, -7.2, Math.min(Z - 2.6, 9.0), { cup: true, flower: 0xffb86c });
  buildBistroTable(R, -7.2, -Math.min(Z - 2.6, 9.0), { cup: true });
  placeRestroom(R, { withStation: true });
  if (floors === 1) {
    buildBistroTable(R, -7.2, -1.5, { cup: true });
    buildBistroTable(R, -7.2, 2.0, { cup: true });
    buildCoffeeBeanSacks(R.frame(7.6, 0, 0), 0, 0);
  }
  for (const sx of SIDES) for (const sz of SIDES) buildPlanter(R, sx * (X - 1.2), sz * (Z - 1.2));
}

function furnishCafeUpstairs(R) {
  buildFloorAndCeiling(R, { runnerColor: 0x7d3f30, runnerTrim: BRASS });
  const { X, Z, brand } = R;
  const ne = R.frame(7.6, -Math.min(Z - 3.6, 8.0), 0);
  buildEspressoBar(ne, 0);
  buildWallScreenFrame(ne, 0, 2.7, -1.8, 3.2, 1.4, 'cafe_menu', brand?.shortName, WALNUT);
  ne.station(0, 1.8, '[E] Savor Floor 2 Pour-Over Coffee (+25 HP)', '☕ Fragrant single-origin Pour-Over brewed on Floor 2! (+25 HP)', { heal: 25, screenRole: 'cafe_menu' });
  const se = R.frame(7.6, Math.min(Z - 3.6, 8.0), 2);
  buildSofaSet(se, 0, 1, 0x387a6e, WALNUT);
  buildBookcase(se, 0, -2.0, 2);
  // Co-working study desks (lamps + laptops) & bookshelves + 2F WC
  buildStudyDeskSet(R.frame(-7.4, Math.min(Z - 2.8, 8.8), 0), 0, 0, { mode: 'study' });
  const nw = R.frame(-7.4, -Math.min(Z - 2.8, 8.8), 0);
  buildStudyDeskSet(nw, 0, 0.5, { mode: 'study' });
  buildBookcase(nw, 0, -1.4, 5);
  placeRestroom(R, { withStation: true });
  for (const sx of SIDES) for (const sz of SIDES) buildPlanter(R, sx * (X - 1.2), sz * (Z - 1.2));
}

/* ============================================================================
 * 6. RAMEN — Ramen House (Open L-Shaped Ramen Bar, Steaming Broth Cauldron Pots,
 *    Ceramic Ramen Bowls with Broth & Chopsticks, Crimson Noren & Lanterns!)
 * ============================================================================ */

function buildRamenBowl(F, x, y, z) {
  F.cyl(x, y + 0.08, z, 0.34, 0.16, 0x9e251e);
  F.cyl(x, y + 0.155, z, 0.3, 0.02, 0xe8a846); // rich golden tonkotsu broth
  F.orb(x + 0.05, y + 0.17, z - 0.03, 0.1, 0.04, 0.1, 0xffe4b8); // egg / chashu
  F.orb(x - 0.06, y + 0.17, z + 0.04, 0.07, 0.03, 0.07, 0xff8fa3); // pink narutomaki
  F.part(x + 0.06, y + 0.19, z + 0.14, 0.32, 0.015, 0.018, OAK, 'wood', 0.28); // chopsticks
}

function buildRamenBar(F, z) {
  // Open ramen counter
  F.block(0, z, 5.4, 1.05, 1.35);
  F.part(0, 0.48, z, 5.3, 0.96, 0.88, 0x42241c, 'wood');
  F.part(0, 0.99, z, 5.4, 0.09, 1.04, OAK, 'wood');
  // Bowls lined up on counter + wooden round ramen stools!
  for (let i = -2; i <= 2; i++) {
    const bx = i * 1.0;
    buildRamenBowl(F, bx, 1.03, z + 0.12);
    F.block(bx, z + 0.95, 0.5, 0.5, 0.72);
    F.cyl(bx, 0.34, z + 0.95, 0.1, 0.62, 0x3b221a);
    F.cyl(bx, 0.66, z + 0.95, 0.44, 0.09, OAK);
  }
  // Open kitchen broth cauldrons behind the counter (z - 1.65)
  F.block(0, z - 1.65, 5.0, 0.95, 1.8);
  F.part(0, 0.46, z - 1.65, 4.9, 0.92, 0.9, 0x3c4048, 'metal');
  for (const cx of [-1.4, 0, 1.4]) {
    F.cyl(cx, 1.15, z - 1.65, 0.72, 0.54, CHROME);
    F.cyl(cx, 1.43, z - 1.65, 0.64, 0.03, 0xe8a038);
    // Warm rising steam orbs
    F.orb(cx, 1.72, z - 1.65, 0.38, 0.28, 0.38, 0xfff5e4);
  }
  // Hanging crimson Noren curtain panels & glowing red lanterns above counter (kept high so menu stays clear!)
  for (let i = -2; i <= 2; i++) {
    F.part(i * 0.98, 3.16, z, 0.86, 0.6, 0.05, 0x9c221b, 'fabric');
    F.glow(i * 0.98, 3.16, z + 0.04, 0.32, 0.3, 0.02, 0xfff0d2);
    if (i % 2 === 0) {
      F.orb(i * 1.65, 3.32, z + 0.55, 0.42, 0.52, 0.42, 0xff5a36);
      F.glow(i * 1.65, 3.32, z + 0.55, 0.26, 0.34, 0.26, 0xffd27a);
    }
  }
}

function furnishRamenLobby(R) {
  buildFloorAndCeiling(R, { runnerColor: 0x5c221c, runnerTrim: 0xff8838 });
  const { X, Z, floors, brand } = R;
  const se = R.frame(7.6, 7.6, 0);
  buildWallScreenFrame(se, 0, 2.85, -2.55, 3.4, 1.45, 'ramen_menu', brand?.shortName, 0x2a1814);
  buildRamenBar(se, 0.45);
  // Authentic Japanese Shokkenki Ticket Vending Machine near front aisle
  buildTicketVendingMachine(R.frame(4.2, Math.min(Z - 2.2, 10.2), 0), 0, 0);
  se.station(0, 2.25,
    '[E] Enjoy a Steaming Bowl of Ramen (+35 HP)',
    `🍜 Piping-hot 18-hour simmered Ramen at ${brand?.name || 'the Ramen House'}! (+35 HP)`,
    { heal: 35, screenRole: 'ramen_menu' });

  // Japanese Timber Dining Booths + Back Noodle Prep & Dishwash Kitchen + Customer WC
  for (const [bx, bz] of [[7.6, -7.8], [-7.2, Math.min(Z - 2.6, 9.0)], [-7.2, -Math.min(Z - 2.6, 9.0)]]) {
    const bt = R.frame(bx, bz, 0);
    bt.block(0, 0, 2.6, 1.6, 1.0);
    bt.part(0, 0.42, 0, 2.2, 0.78, 1.1, WALNUT, 'wood');
    bt.part(0, 0.82, 0, 2.3, 0.08, 1.18, OAK, 'wood');
    buildRamenBowl(bt, -0.55, 0.86, 0);
    buildRamenBowl(bt, 0.55, 0.86, 0);
    bt.orb(0, 3.25, 0, 0.45, 0.58, 0.45, 0xff6236);
  }
  placePrepKitchen(R, 'ramen', { withStation: true });
  placeRestroom(R, { withStation: true });
  if (floors === 1) {
    buildRamenBar(R.frame(-7.4, 0, 1), 0.3);
  }
  for (const sx of SIDES) for (const sz of SIDES) buildPlanter(R, sx * (X - 1.2), sz * (Z - 1.2), 0x3b241e);
}

function furnishRamenUpstairs(R) {
  buildFloorAndCeiling(R, { runnerColor: 0x5c221c, runnerTrim: 0xff8838 });
  const { X, Z, brand } = R;
  // Tatami low dining alcoves with zabuton cushions & steaming ramen bowls!
  for (const [bx, bz] of [[7.6, -Math.min(Z - 3.6, 8.0)], [7.6, Math.min(Z - 3.6, 8.0)], [-7.2, Math.min(Z - 2.8, 8.6)], [-7.2, -Math.min(Z - 2.8, 8.6)]]) {
    const tf = R.frame(bx, bz, 0);
    tf.part(0, 0.04, 0, 4.4, 0.08, 3.6, 0xb8b270, 'fabric'); // tatami mat
    tf.block(0, 0, 2.2, 1.2, 0.58);
    tf.part(0, 0.22, 0, 2.1, 0.36, 1.12, WALNUT, 'wood');
    tf.part(0, 0.42, 0, 2.2, 0.07, 1.2, OAK, 'wood');
    buildRamenBowl(tf, -0.5, 0.45, 0);
    buildRamenBowl(tf, 0.5, 0.45, 0);
    for (const sz of [-0.95, 0.95]) for (const sx of [-0.55, 0.55]) {
      tf.part(sx, 0.12, sz, 0.62, 0.1, 0.62, 0x9c2820, 'cushion');
    }
    tf.orb(0, 3.25, 0, 0.44, 0.56, 0.44, 0xff6236);
  }
  const ne = R.frame(7.6, -Math.min(Z - 3.6, 8.0), 0);
  buildWallScreenFrame(ne, 0, 2.65, -2.0, 3.2, 1.4, 'ramen_menu', brand?.shortName, 0x2a1814);
  ne.station(0, 1.5, '[E] Dine on Ramen in the Tatami Room (+35 HP)', '🍜 Lantern-lit Tatami seating makes every bowl extra cozy! (+35 HP)', { heal: 35, screenRole: 'ramen_menu' });
  placeRestroom(R, { withStation: true });
  for (const sx of SIDES) for (const sz of SIDES) buildPlanter(R, sx * (X - 1.2), sz * (Z - 1.2), 0x3b241e);
}

/* ============================================================================
 * 7. IZAKAYA — Izakaya & Sushi (Glowing Charcoal Yakitori Grill, Chilled Sushi Bar,
 *    Stacked Sake Barrels & Warm Timber Booths!)
 * ============================================================================ */

function buildYakitoriSushiBar(F, z) {
  F.block(0, z, 5.4, 1.15, 1.55);
  F.part(0, 0.48, z, 5.3, 0.96, 0.96, 0x38241d, 'wood');
  F.part(0, 0.99, z, 5.4, 0.09, 1.1, OAK, 'wood');
  // Left half: Chilled Glass Sushi Bar with 3D Nigiri & Maki pieces!
  F.part(-1.3, 1.26, z - 0.04, 2.35, 0.46, 0.68, 0xdff5ff, 'glass');
  const sushiCols = [0xff724c, 0xc82a34, 0xffd252, 0xff8c68, 0x285438];
  for (let i = 0; i < 6; i++) {
    const sx = -2.25 + i * 0.38;
    F.part(sx, 1.08, z - 0.04, 0.24, 0.08, 0.14, MILK, 'cushion');
    F.part(sx, 1.14, z - 0.04, 0.26, 0.04, 0.15, sushiCols[i % sushiCols.length], 'matte');
  }
  // Right half: Glowing Charcoal Yakitori Grill with skewered sticks!
  F.part(1.3, 1.1, z - 0.04, 2.25, 0.18, 0.68, INK, 'metal');
  F.glow(1.3, 1.19, z - 0.04, 2.0, 0.05, 0.5, 0xff4c1a);
  for (let i = 0; i < 6; i++) {
    const yx = 0.45 + i * 0.34;
    F.part(yx, 1.25, z - 0.04, 0.06, 0.06, 0.48, 0xa85226, 'wood');
  }
  // Stools
  for (const sx of [-2.0, -0.7, 0.7, 2.0]) {
    F.block(sx, z + 0.95, 0.48, 0.48, 0.72);
    F.cyl(sx, 0.34, z + 0.95, 0.1, 0.64, 0x2b1b16);
    F.cyl(sx, 0.68, z + 0.95, 0.45, 0.09, 0x8c2c22);
  }
}

function buildSakeBarrels(F, x, z) {
  F.block(x, z, 2.4, 0.85, 1.9);
  for (let row = 0; row < 2; row++) {
    const count = row === 0 ? 3 : 2;
    for (let i = 0; i < count; i++) {
      const bx = x + (i - (count - 1) / 2) * 0.76;
      const by = 0.42 + row * 0.78;
      F.cyl(bx, by, z, 0.68, 0.74, 0xe8dbc0);
      F.cyl(bx, by + 0.26, z, 0.7, 0.07, 0x9c241c);
      F.cyl(bx, by - 0.26, z, 0.7, 0.07, 0x9c241c);
      F.part(bx, by, z + 0.34, 0.34, 0.34, 0.03, 0x202028, 'matte');
    }
  }
}

function furnishIzakayaLobby(R) {
  buildFloorAndCeiling(R, { runnerColor: 0x4a2420, runnerTrim: 0xffaa3b });
  const { X, Z, floors, brand } = R;
  const se = R.frame(7.6, 7.6, 0);
  buildWallScreenFrame(se, 0, 2.75, -2.2, 3.4, 1.45, 'izakaya_menu', brand?.shortName, 0x241918);
  buildYakitoriSushiBar(se, 0.4);
  buildSakeBarrels(se, -2.5, -1.6);
  se.station(0, 2.2,
    '[E] Savor Fresh Sushi & Charcoal Yakitori (+35 HP)',
    `🍣 Fresh Sushi & smoky charcoal Yakitori at ${brand?.name || 'the Izakaya'}! (+35 HP)`,
    { heal: 35, screenRole: 'izakaya_menu' });

  const ne = R.frame(7.6, -7.8, 2);
  buildSakeBarrels(ne, 0, -1.6);
  buildBistroTable(R, 7.6, -6.4, { topHex: OAK, seatHex: 0x8a2c24 });
  buildBistroTable(R, -7.2, Math.min(Z - 2.6, 9.0), { topHex: OAK, seatHex: 0x8a2c24 });
  buildBistroTable(R, -7.2, -Math.min(Z - 2.6, 9.0), { topHex: OAK, seatHex: 0x8a2c24 });
  // Back Prep Kitchen & Customer WC
  placePrepKitchen(R, 'izakaya', { withStation: true });
  placeRestroom(R, { withStation: true });
  if (floors === 1) {
    buildYakitoriSushiBar(R.frame(-7.4, 0, 1), 0.2);
  }
  for (const sx of SIDES) for (const sz of SIDES) buildPlanter(R, sx * (X - 1.2), sz * (Z - 1.2), 0x2c1d18);
}

function furnishIzakayaUpstairs(R) {
  buildFloorAndCeiling(R, { runnerColor: 0x4a2420, runnerTrim: 0xffaa3b });
  const { X, Z, brand } = R;
  const ne = R.frame(7.6, -Math.min(Z - 3.6, 8.0), 0);
  buildYakitoriSushiBar(ne, 0);
  buildWallScreenFrame(ne, 0, 2.7, -1.9, 3.2, 1.4, 'izakaya_menu', brand?.shortName, 0x241918);
  ne.station(0, 1.9, '[E] Enjoy Floor 2 Omakase Course (+35 HP)', '🍶 Curated Omakase paired with warm artisan Sake! (+35 HP)', { heal: 35, screenRole: 'izakaya_menu' });
  const se = R.frame(7.6, Math.min(Z - 3.6, 8.0), 2);
  buildSakeBarrels(se, 0, -1.6);
  buildBistroTable(R, 7.6, Math.min(Z - 3.6, 8.0) - 0.2, { topHex: OAK, seatHex: 0x8a2c24 });
  buildBistroTable(R, -7.2, Math.min(Z - 2.6, 8.8), { topHex: OAK, seatHex: 0x8a2c24 });
  buildBistroTable(R, -7.2, -Math.min(Z - 2.6, 8.8), { topHex: OAK, seatHex: 0x8a2c24 });
  placeRestroom(R, { withStation: true });
  for (const sx of SIDES) for (const sz of SIDES) buildPlanter(R, sx * (X - 1.2), sz * (Z - 1.2), 0x2c1d18);
}

/* ============================================================================
 * 8. FLORIST — Florist & Glass Conservatory (Stepped Flower Market Racks bursting with
 *    Roses/Sunflowers/Sakura/Lavender, Glass Flower Cooler & Orchids!)
 * ============================================================================ */

const BLOOM_COLS = [0xe83254, 0xffd242, 0xff8ec8, 0xa86eff, 0xff7a48, 0xfff5e4];

function buildFlowerMarketRack(F, x, z, len = 4.6) {
  F.block(x, z, len, 1.35, 1.85);
  // 3 stepped wooden tiers
  for (let tier = 0; tier < 3; tier++) {
    const ty = 0.42 + tier * 0.44;
    const tz = z + (1 - tier) * 0.38;
    F.part(x, ty / 2, tz, len, ty, 0.36, OAK, 'wood');
    const pots = Math.max(4, Math.floor(len / 0.72));
    for (let i = 0; i < pots; i++) {
      const px = x + (i - (pots - 1) / 2) * (len / pots) * 0.88;
      F.cyl(px, ty + 0.14, tz, 0.28, 0.28, 0xc97352); // terracotta bucket
      F.part(px, ty + 0.34, tz, 0.34, 0.22, 0.34, 0x428a56, 'leaf');
      const bc = BLOOM_COLS[(i + tier * 2) % BLOOM_COLS.length];
      for (let b = 0; b < 3; b++) {
        const a = b * 2.1;
        F.orb(px + Math.cos(a) * 0.1, ty + 0.48 + (b % 2) * 0.06, tz + Math.sin(a) * 0.1, 0.19, 0.19, 0.19, bc);
      }
    }
  }
}

function buildFlowerCooler(F, z) {
  F.block(0, z, 4.4, 1.0, 2.75);
  F.part(0, 1.35, z - 0.4, 4.4, 2.7, 0.22, 0x3b634b, 'metal');
  F.part(0, 1.35, z + 0.06, 4.3, 2.55, 0.82, 0xd8f8ff, 'glass');
  F.glow(0, 2.55, z + 0.2, 4.0, 0.05, 0.05, 0xe8ffff);
  for (let lv = 0; lv < 3; lv++) {
    const y = 0.55 + lv * 0.72;
    F.part(0, y, z, 4.1, 0.04, 0.7, CHROME, 'metal');
    for (let i = -3; i <= 3; i++) {
      F.cyl(i * 0.54, y + 0.18, z, 0.2, 0.32, 0x98d4e8);
      F.orb(i * 0.54, y + 0.44, z, 0.3, 0.26, 0.3, BLOOM_COLS[(i + lv + 6) % BLOOM_COLS.length]);
    }
  }
}

function furnishFloristLobby(R) {
  buildFloorAndCeiling(R, { runnerColor: 0x3c6b53, runnerTrim: 0xffd05c });
  const { X, Z, floors, brand } = R;
  const se = R.frame(7.6, 7.6, 0);
  buildWallScreenFrame(se, 0, 2.8, -2.4, 3.4, 1.45, 'florist_board', brand?.shortName, 0x3c6b53);
  buildFlowerMarketRack(se, 0, 0.8, 5.0);
  se.station(0, 2.3,
    '[E] Pick a Fresh Artisan Bouquet',
    `🌸 Fragrant roses, sunflowers & cherry blossoms bloom at ${brand?.name || 'the Florist'}!`,
    { screenRole: 'florist_board' });

  const ne = R.frame(7.6, -7.8, 2);
  buildFlowerCooler(ne, -1.2);
  // Potting & Water Sink Bench + Guest WC
  placePrepKitchen(R, 'cafe', {
    withStation: true,
    stationPrompt: '[E] Inspect the Floral Arrangement Bench & Basin',
    stationToast: '🌸 Cool spring water keeps every bouquet vibrant all day!',
  });
  buildFlowerMarketRack(R.frame(-7.2, Math.min(Z - 3.0, 8.8), 0), 0, 0, 4.4);
  buildFlowerMarketRack(R.frame(-7.2, -Math.min(Z - 3.0, 8.8), 2), 0, 0, 4.4);
  placeRestroom(R, { withStation: true });
  if (floors === 1) {
    buildFlowerMarketRack(R.frame(-7.2, 0, 1), 0, 0, 4.8);
    buildBistroTable(R, 7.6, 0, { topHex: MILK, seatHex: 0x5aa372, flower: 0xff7eb8 });
  }
  for (const sx of SIDES) for (const sz of SIDES) buildPlanter(R, sx * (X - 1.2), sz * (Z - 1.2));
}

function furnishFloristUpstairs(R) {
  buildFloorAndCeiling(R, { runnerColor: 0x3c6b53, runnerTrim: 0xffd05c });
  const { X, Z, brand } = R;
  const ne = R.frame(7.6, -Math.min(Z - 3.6, 8.0), 0);
  buildFlowerCooler(ne, -1.6);
  buildFlowerMarketRack(ne, 0, 1.0, 4.4);
  buildWallScreenFrame(ne, 0, 2.85, -1.35, 3.0, 1.2, 'florist_board', brand?.shortName, 0x3c6b53);
  ne.station(0, 2.3, '[E] Tour the Orchid Conservatory & Ikebana Studio', '🌿 The glasshouse overflows with serene botanical fragrance!', { screenRole: 'florist_board' });
  buildFlowerMarketRack(R.frame(7.6, Math.min(Z - 3.6, 8.0), 2), 0, 0, 4.4);
  buildIkebanaWorkshopTable(R.frame(-7.2, Math.min(Z - 2.8, 8.8), 0), 0, 0);
  buildBistroTable(R, -7.2, -Math.min(Z - 2.6, 8.8), { topHex: MILK, seatHex: 0x5aa372, flower: 0xff7eb8 });
  placeRestroom(R, { withStation: true });
  for (const sx of SIDES) for (const sz of SIDES) buildPlanter(R, sx * (X - 1.2), sz * (Z - 1.2));
}

/* ============================================================================
 * 9. ARCADE — Arcade Center (Upright Illuminated Arcade Cabinets, Glass UFO
 *    Claw Crane Machines full of Plushies & Neon Rhythm-Dance Pad!)
 * ============================================================================ */

function buildArcadeCabinet(F, x, z, col = 0xff4fd8) {
  F.block(x, z, 0.92, 0.96, 2.15);
  F.part(x, 1.05, z, 0.86, 2.1, 0.88, 0x1a1738, 'wood');
  // Neon marquee header
  F.glow(x, 1.94, z + 0.45, 0.78, 0.24, 0.04, col);
  // Glowing retro CRT game screen flush in front of the 0.88-deep cabinet face (z + 0.44)
  const scrCol = col === 0xff4fd8 ? 0x38f2ff : (col === 0x38f2ff ? 0xff4fd8 : 0xffd24c);
  F.part(x, 1.44, z + 0.435, 0.76, 0.6, 0.03, 0x0d0b1a, 'matte');
  F.glow(x, 1.44, z + 0.455, 0.68, 0.52, 0.025, scrCol);
  // Retro game HUD / pixel-bar highlights on the glowing arcade screen
  F.glow(x, 1.61, z + 0.47, 0.56, 0.06, 0.015, 0xffffff);
  F.glow(x - 0.14, 1.38, z + 0.47, 0.18, 0.16, 0.015, col);
  F.glow(x + 0.14, 1.32, z + 0.47, 0.22, 0.08, 0.015, 0x52ff98);
  // Control deck with joystick + colorful arcade buttons!
  F.part(x, 0.98, z + 0.44, 0.86, 0.12, 0.38, col, 'matte');
  F.cyl(x - 0.22, 1.1, z + 0.48, 0.035, 0.14, CHROME);
  F.orb(x - 0.22, 1.19, z + 0.48, 0.09, 0.09, 0.09, 0xff3858);
  for (let i = 0; i < 3; i++) {
    F.cyl(x + 0.06 + i * 0.12, 1.06, z + 0.48, 0.07, 0.04, [0x38f2ff, 0xffd24c, 0x52ff98][i]);
  }
}

function buildClawMachine(F, x, z, col = 0x38f2ff) {
  F.block(x, z, 1.18, 1.18, 2.35);
  F.part(x, 0.48, z, 1.14, 0.96, 1.14, col, 'matte');
  F.part(x, 1.56, z, 1.08, 1.16, 1.08, 0xd8f8ff, 'glass');
  F.part(x, 2.22, z, 1.16, 0.2, 1.16, col, 'matte');
  F.glow(x, 2.16, z + 0.58, 0.96, 0.1, 0.04, 0xffffff);
  // Plushie orbs piled inside!
  const plushCols = [0xff7eb8, 0xffd24c, 0x62f2ff, 0x9c72ff, 0x72f29c];
  for (let i = 0; i < 8; i++) {
    const a = i * 0.85, r = 0.12 + (i % 3) * 0.12;
    F.orb(x + Math.cos(a) * r, 1.12 + (i % 2) * 0.16, z + Math.sin(a) * r, 0.24, 0.24, 0.24, plushCols[i % plushCols.length]);
  }
  // Overhead metal claw rail & hanging claw
  F.cyl(x + 0.1, 1.88, z, 0.04, 0.42, CHROME);
  F.orb(x + 0.1, 1.66, z, 0.18, 0.14, 0.18, GOLD);
}

function buildDancePad(F, x, z) {
  // Walk-on glowing rhythm dance platform (low flat pad, no blocking solid on pads!)
  F.part(x, 0.06, z, 2.4, 0.12, 1.8, 0x201c42, 'metal');
  const arrows = [[-0.6, 0, 0xff38c8], [0.6, 0, 0x38f2ff], [0, -0.5, 0xffd24c], [0, 0.5, 0x52ff98]];
  for (const [dx, dz, col] of arrows) {
    F.glow(x + dx, 0.13, z + dz, 0.48, 0.02, 0.48, col);
  }
  // Rear safety bar & screen pillar
  F.block(x, z - 1.15, 2.4, 0.42, 2.5);
  F.part(x, 1.25, z - 1.15, 2.35, 2.4, 0.36, 0x1a1738, 'metal');
  F.glow(x, 1.65, z - 0.95, 1.85, 0.95, 0.04, 0xff4fd8);
  F.disco(x, 2.9, z, 0xff4fd8);
  F.disco(x, 2.9, z, 0x38f2ff);
}

function furnishArcadeLobby(R) {
  buildFloorAndCeiling(R, { runnerColor: 0x221a4d, runnerTrim: 0x38f2ff, neonStrips: true, neonA: 0xff4fd8, neonB: 0x38f2ff });
  const { X, Z, floors, brand } = R;
  const se = R.frame(7.6, 7.6, 0);
  buildWallScreenFrame(se, 0, 2.9, -2.4, 3.6, 1.5, 'arcade_screen', brand?.shortName, 0x181430);
  const cabCols = [0xff4fd8, 0x38f2ff, 0xffb830, 0x9c6bff];
  for (let i = 0; i < 4; i++) buildArcadeCabinet(se, (i - 1.5) * 1.25, -1.0, cabCols[i]);
  for (let i = 0; i < 3; i++) buildClawMachine(se, (i - 1) * 1.65, 1.35, cabCols[(i + 1) % 4]);
  se.station(0, 2.6,
    '[E] Play Arcade Games & UFO Claw Crane',
    `🕹️ New HIGH SCORE set at ${brand?.name || 'the Arcade Center'}! Plushie prize won!`,
    { screenRole: 'arcade_screen', discoBoost: true });

  const ne = R.frame(7.6, -7.8, 0);
  buildDancePad(ne, 0, 0.8);
  // Token/Prize Redemption Counter behind dance pad
  buildCashierCheckoutCounter(R.frame(7.6, -Math.min(Z - 1.6, 11.2), 0), 0, 0, { style: 'arcade', baseHex: 0x1a1738, topHex: 0x2d2458, accentHex: 0xff4fd8 });

  const sw = R.frame(-7.4, Math.min(Z - 3.6, 8.2), 0);
  for (let i = 0; i < 4; i++) buildArcadeCabinet(sw, (i - 1.5) * 1.15, 0, cabCols[(i + 2) % 4]);
  buildVendingMachineBank(R.frame(-7.4, Math.min(Z - 1.4, 11.2), 2), 0, 0);
  const nw = R.frame(-7.4, -Math.min(Z - 3.0, 8.8), 2);
  for (let i = 0; i < 3; i++) buildClawMachine(nw, (i - 1) * 1.55, 0, cabCols[i]);
  placeRestroom(R, { signGlow: 0x38f2ff, withStation: true });
  if (floors === 1) {
    buildDancePad(R.frame(-7.4, 0, 1), 0, 0.2);
  }
  for (const sx of SIDES) for (const sz of SIDES) buildPlanter(R, sx * (X - 1.2), sz * (Z - 1.2), 0x1a1738);
}

function furnishArcadeUpstairs(R) {
  buildFloorAndCeiling(R, { runnerColor: 0x221a4d, runnerTrim: 0xff4fd8, neonStrips: true, neonA: 0x38f2ff, neonB: 0xff4fd8 });
  const { X, Z, brand } = R;
  const ne = R.frame(7.6, -Math.min(Z - 3.6, 8.0), 0);
  buildWallScreenFrame(ne, 0, 2.7, -2.0, 3.6, 1.5, 'esports_board', brand?.shortName, 0x181430);
  for (let i = 0; i < 4; i++) buildArcadeCabinet(ne, (i - 1.5) * 1.2, 0.2, [0x38f2ff, 0xff4fd8, 0xffb830, 0x9c6bff][i]);
  ne.station(0, 1.8, '[E] Enter Floor 2 Esports Arena', '🏆 Neon Esports tournament mode activated!', { screenRole: 'esports_board', discoBoost: true });
  buildDancePad(R.frame(7.6, Math.min(Z - 3.6, 8.0), 2), 0, 0);
  // Twin Racing / VR Simulator Cockpits in NW + Claw Machines in SW + 2F WC
  const nw = R.frame(-7.4, -Math.min(Z - 3.0, 8.8), 0);
  buildRacingSimCockpit(nw, -1.25, 0, 0x38f2ff);
  buildRacingSimCockpit(nw, 1.25, 0, 0xff4fd8);
  const sw = R.frame(-7.4, Math.min(Z - 3.0, 8.8), 0);
  for (let i = 0; i < 3; i++) buildClawMachine(sw, (i - 1) * 1.5, 0, [0xff4fd8, 0x38f2ff, 0xffb830][i]);
  placeRestroom(R, { signGlow: 0xff4fd8, withStation: true });
  for (const sx of SIDES) for (const sz of SIDES) buildPlanter(R, sx * (X - 1.2), sz * (Z - 1.2), 0x1a1738);
}

/* ============================================================================
 * 10. CINEMA — Cinema Theater (Popcorn Popper Concession, Velvet Stanchions &
 *     Walk-In Mini Screening Auditorium with Rows of Crimson Seats + IMAX Screen!)
 * ============================================================================ */

function buildPopcornConcession(F, z) {
  F.block(0, z, 5.0, 1.15, 2.05);
  F.part(0, 0.5, z, 4.9, 1.0, 1.0, 0x6b1828, 'wood');
  F.glow(0, 0.14, z + 0.52, 4.6, 0.05, 0.04, GOLD);
  F.part(0, 1.03, z, 5.0, 0.08, 1.12, 0x261a2c, 'stone');
  // Glowing Glass Popcorn Popper filled with golden popcorn!
  F.part(-1.35, 1.56, z, 1.15, 0.98, 0.84, 0xfff5d8, 'glass');
  F.part(-1.35, 2.06, z, 1.2, 0.14, 0.88, 0xb81e32, 'metal');
  F.glow(-1.35, 1.96, z, 0.96, 0.04, 0.65, 0xffe896);
  for (let i = 0; i < 9; i++) {
    F.orb(-1.68 + (i % 3) * 0.33, 1.2 + Math.floor(i / 3) * 0.14, z + ((i % 2) - 0.5) * 0.25, 0.26, 0.2, 0.24, 0xffe074);
  }
  // Soda fountain & ticket terminal
  F.part(1.25, 1.44, z - 0.05, 1.15, 0.72, 0.62, CHROME, 'metal');
  for (const sx of [0.95, 1.25, 1.55]) F.cyl(sx, 1.2, z + 0.3, 0.13, 0.2, 0xd4223a);
  F.part(0, 1.32, z, 0.72, 0.44, 0.08, INK, 'metal');
  F.glow(0, 1.32, z + 0.05, 0.64, 0.36, 0.02, GOLD);
}

function buildMiniTheater(F, brandName) {
  // Giant Cinema Screen Wall + 2 rows of crimson theater seats!
  F.block(0, -2.4, 5.4, 0.3, 3.4);
  F.part(0, 1.75, -2.4, 5.4, 3.3, 0.24, 0x161224, 'wood');
  F.screen(0, 2.0, -2.24, 4.6, 2.15, 'cinema_screen', brandName);
  for (let row = 0; row < 2; row++) {
    const rz = 0.15 + row * 1.55;
    F.block(0, rz, 4.4, 0.88, 1.05);
    for (let s = -2; s <= 2; s++) {
      const sx = s * 0.84;
      F.part(sx, 0.34, rz, 0.72, 0.24, 0.68, 0x9c1b2e, 'cushion');
      F.part(sx, 0.76, rz + 0.26, 0.72, 0.66, 0.2, 0x851626, 'cushion');
      F.part(sx + 0.38, 0.48, rz, 0.08, 0.22, 0.62, 0x201828, 'matte');
    }
  }
}

function furnishCinemaLobby(R) {
  buildFloorAndCeiling(R, { runnerColor: 0x82182a, runnerTrim: GOLD });
  const { X, Z, floors, brand } = R;
  const se = R.frame(7.6, 7.6, 0);
  buildPopcornConcession(se, 0.2);
  buildWallScreenFrame(se, 0, 2.8, -2.2, 3.6, 1.5, 'cinema_screen', brand?.shortName, 0x261a2c);
  se.station(0, 1.85,
    '[E] Buy Buttered Popcorn & Watch IMAX Screening (+20 HP)',
    `🍿 Crispy buttered popcorn ready! IMAX screening now playing at ${brand?.name || 'the Cinema'}! (+20 HP)`,
    { heal: 20, screenRole: 'cinema_screen' });

  // Walk-in Mini Screening Theater in North-East!
  const ne = R.frame(7.6, -7.8, 0);
  buildMiniTheater(ne, brand?.shortName);

  // Ticket Box-Office Booth & Velvet Lounge in SW/NW + Customer WC
  buildTicketBoxOffice(R.frame(-7.4, Math.min(Z - 3.0, 8.8), 0), 0, 0);
  buildSofaSet(R.frame(-7.4, -Math.min(Z - 3.0, 8.8), 2), 0, 1, 0x8f1e30, 0x241928);
  placeRestroom(R, { signGlow: GOLD, withStation: true });
  if (floors === 1) {
    buildMiniTheater(R.frame(-7.6, 0, 1), brand?.shortName);
  }
  for (const sx of SIDES) for (const sz of SIDES) buildPlanter(R, sx * (X - 1.2), sz * (Z - 1.2), 0x241928);
}

function furnishCinemaUpstairs(R) {
  buildFloorAndCeiling(R, { runnerColor: 0x82182a, runnerTrim: GOLD });
  const { X, Z, brand } = R;
  const ne = R.frame(7.6, -Math.min(Z - 3.8, 7.8), 0);
  buildMiniTheater(ne, brand?.shortName);
  ne.station(0, 2.2, '[E] Watch the Floor 2 IMAX Blockbuster', '🎬 Razor-sharp IMAX picture & thunderous surround sound!', { screenRole: 'cinema_screen' });
  buildPopcornConcession(R.frame(7.6, Math.min(Z - 3.6, 8.0), 2), 0);
  buildSofaSet(R.frame(-7.4, Math.min(Z - 3.0, 8.8), 0), 0, 1, 0x8f1e30, 0x241928);
  buildSofaSet(R.frame(-7.4, -Math.min(Z - 3.0, 8.8), 2), 0, 1, 0x8f1e30, 0x241928);
  placeRestroom(R, { signGlow: GOLD, withStation: true });
  for (const sx of SIDES) for (const sz of SIDES) buildPlanter(R, sx * (X - 1.2), sz * (Z - 1.2), 0x241928);
}

/* ============================================================================
 * 11. BOOKSTORE — Bookstore & Manga (Tall Packed Bookcases, Manga Display Tables
 *     & Green-Lamp Reading Desks!)
 * ============================================================================ */

const BOOK_SPINES = [0xc24c3c, 0x2d746c, 0xdba042, 0x5c3c6e, 0xfff0d4, 0x46799c, 0x8f344c, 0x588c54];

function buildBookcase(F, x, z, seed = 0) {
  F.block(x, z, 2.8, 0.56, 2.65);
  F.part(x, 1.32, z - 0.22, 2.76, 2.6, 0.1, WALNUT, 'wood');
  for (const sx of SIDES) F.part(x + sx * 1.34, 1.32, z, 0.1, 2.64, 0.54, WALNUT, 'wood');
  for (let lv = 0; lv < 5; lv++) {
    const y = 0.16 + lv * 0.58;
    F.part(x, y, z, 2.74, 0.06, 0.52, OAK, 'wood');
    if (lv === 4) break;
    for (let j = 0; j < 13; j++) {
      const k = (j * 3 + lv * 5 + seed) % BOOK_SPINES.length;
      const bh = 0.34 + (k % 4) * 0.04;
      F.part(x + (j - 6) * 0.195, y + 0.03 + bh / 2, z + 0.04, 0.175, bh, 0.36, BOOK_SPINES[k], 'matte');
    }
  }
  F.glow(x, 2.58, z + 0.22, 2.6, 0.03, 0.04, 0xffe4a8);
}

function buildMangaDisplayTable(F, x, z) {
  F.block(x, z, 3.0, 1.35, 1.15);
  F.part(x, 0.44, z, 2.9, 0.84, 1.25, WALNUT, 'wood');
  F.part(x, 0.88, z, 3.0, 0.07, 1.35, OAK, 'wood');
  for (let i = -3; i <= 3; i++) {
    for (const dz of [-0.32, 0.32]) {
      F.part(x + i * 0.38, 1.0, z + dz, 0.28, 0.18, 0.4, BOOK_SPINES[(i + 7 + (dz > 0 ? 2 : 0)) % BOOK_SPINES.length], 'matte', 0.08);
    }
  }
}

function furnishBookstoreLobby(R) {
  buildFloorAndCeiling(R, { runnerColor: 0x27464e, runnerTrim: BRASS });
  const { X, Z, floors, brand } = R;
  const se = R.frame(7.6, 7.6, 0);
  buildWallScreenFrame(se, 0, 2.9, -2.3, 3.4, 1.4, 'bookstore_board', brand?.shortName, WALNUT);
  buildBookcase(se, -1.6, -1.6, 1);
  buildBookcase(se, 1.6, -1.6, 4);
  buildMangaDisplayTable(se, 0, 1.1);
  se.station(0, 2.4,
    '[E] Browse New Manga & Book Releases',
    `📚 Thousands of titles & limited-edition Manga volumes at ${brand?.name || 'the Bookstore'}!`,
    { screenRole: 'bookstore_board' });

  const ne = R.frame(7.6, -7.8, 2);
  buildBookcase(ne, -1.6, -1.2, 2);
  buildBookcase(ne, 1.6, -1.2, 5);
  buildMangaDisplayTable(ne, 0, 1.3);

  buildBookcase(R.frame(-7.4, Math.min(Z - 3.0, 8.8), 0), 0, -0.8, 3);
  buildCashierCheckoutCounter(R.frame(-7.4, Math.min(Z - 1.4, 11.1), 2), 0, 0, { style: 'bookstore', baseHex: WALNUT, accentHex: BRASS });
  const nw = R.frame(-7.4, -Math.min(Z - 3.0, 8.8), 0);
  buildBookcase(nw, 0, -1.6, 6);
  buildStudyDeskSet(nw, 0, 0.4, { mode: 'study' });
  placeRestroom(R, { withStation: true });
  if (floors === 1) {
    buildBookcase(R.frame(-7.4, 0, 1), -1.5, -1.4, 7);
    buildBookcase(R.frame(-7.4, 0, 1), 1.5, -1.4, 2);
    buildMangaDisplayTable(R.frame(7.6, 0, 0), 0, 0);
  }
  for (const sx of SIDES) for (const sz of SIDES) buildPlanter(R, sx * (X - 1.2), sz * (Z - 1.2));
}

function furnishBookstoreUpstairs(R) {
  buildFloorAndCeiling(R, { runnerColor: 0x27464e, runnerTrim: BRASS });
  const { X, Z, brand } = R;
  const ne = R.frame(7.6, -Math.min(Z - 3.6, 8.0), 0);
  buildBookcase(ne, -1.6, -1.4, 1);
  buildBookcase(ne, 1.6, -1.4, 3);
  buildMangaDisplayTable(ne, 0, 1.0);
  buildWallScreenFrame(ne, 0, 3.1, -1.8, 3.0, 1.15, 'bookstore_board', brand?.shortName, WALNUT);
  ne.station(0, 2.3, '[E] Read in the Floor 2 Library Lounge', '📖 A quiet reading nook bathed in warm golden lamp light!', { screenRole: 'bookstore_board' });
  buildMangaDisplayTable(R.frame(7.6, Math.min(Z - 3.6, 8.0), 2), 0, 0);
  // Reading Study Desks + Bookcases + 2F Visitor WC
  const sw = R.frame(-7.4, Math.min(Z - 3.0, 8.8), 0);
  buildBookcase(sw, 0, -1.4, 5);
  buildStudyDeskSet(sw, 0, 0.6, { mode: 'study' });
  const nw = R.frame(-7.4, -Math.min(Z - 3.0, 8.8), 0);
  buildBookcase(nw, 0, -1.4, 7);
  buildStudyDeskSet(nw, 0, 0.6, { mode: 'study' });
  placeRestroom(R, { withStation: true });
  for (const sx of SIDES) for (const sz of SIDES) buildPlanter(R, sx * (X - 1.2), sz * (Z - 1.2));
}

/* ============================================================================
 * 12. VINYL — Vinyl & Music Shop (LP Flip-Bins, Dual-Deck DJ Turntable Counter,
 *     Wall Electric Guitars, Synth Keyboard & Studio Amps!)
 * ============================================================================ */

function buildVinylFlipBin(F, x, z) {
  F.block(x, z, 2.4, 0.95, 1.35);
  F.part(x, 0.52, z, 2.34, 0.96, 0.88, WALNUT, 'wood');
  F.part(x, 1.02, z, 2.38, 0.08, 0.92, OAK, 'wood');
  // Colorful upright LP vinyl record sleeves!
  const sleeveCols = [0xff725c, 0x48e0d8, 0xb378ff, 0xffca48, 0xff6890, 0x52a8ff];
  for (let i = -3; i <= 3; i++) {
    F.part(x + i * 0.3, 1.22, z - 0.14, 0.25, 0.38, 0.05, sleeveCols[(i + 6) % sleeveCols.length], 'matte', 0, -0.18);
    F.part(x + i * 0.3, 1.22, z + 0.18, 0.25, 0.38, 0.05, sleeveCols[(i + 9) % sleeveCols.length], 'matte', 0, -0.18);
  }
}

function buildDjTurntableCounter(F, z) {
  F.block(0, z, 4.4, 1.05, 1.45);
  F.part(0, 0.5, z, 4.3, 1.0, 0.96, 0x201c2c, 'wood');
  F.glow(0, 0.14, z + 0.5, 4.0, 0.05, 0.04, 0xb378ff);
  F.part(0, 1.03, z, 4.4, 0.07, 1.04, OAK, 'wood');
  // Dual vinyl turntable platters + central glowing mixer
  for (const sx of [-1.25, 1.25]) {
    F.part(sx, 1.1, z, 0.96, 0.09, 0.72, 0x151520, 'metal');
    F.cyl(sx - 0.06, 1.16, z, 0.62, 0.03, 0x101014);
    F.cyl(sx - 0.06, 1.18, z, 0.18, 0.015, sx < 0 ? 0xff7852 : 0x48e0d8);
    F.part(sx + 0.32, 1.19, z, 0.03, 0.03, 0.42, CHROME, 'metal', 0.22);
  }
  F.part(0, 1.1, z, 0.86, 0.08, 0.66, INK, 'metal');
  F.glow(0, 1.15, z, 0.72, 0.02, 0.5, 0xb378ff);
}

function buildGuitarWallRack(F, z) {
  F.block(0, z, 4.4, 0.45, 2.5);
  F.part(0, 1.35, z, 4.4, 2.5, 0.16, 0x261f34, 'wood');
  const gCols = [0xe8384c, 0xffc848, 0x38c8ff, 0xfff2dc];
  for (let i = 0; i < 4; i++) {
    const gx = (i - 1.5) * 1.02;
    F.orb(gx, 1.05, z + 0.16, 0.48, 0.64, 0.12, gCols[i]); // electric guitar body
    F.part(gx, 1.78, z + 0.16, 0.09, 0.95, 0.07, OAK, 'wood'); // guitar neck
    F.part(gx, 2.3, z + 0.16, 0.15, 0.22, 0.07, INK, 'wood'); // headstock
  }
}

function furnishVinylLobby(R) {
  buildFloorAndCeiling(R, { runnerColor: 0x33244a, runnerTrim: 0xb378ff, neonStrips: true, neonA: 0xb378ff, neonB: 0xff9a44 });
  const { X, Z, floors, brand } = R;
  const se = R.frame(7.6, 7.6, 0);
  buildWallScreenFrame(se, 0, 2.8, -2.3, 3.4, 1.45, 'vinyl_board', brand?.shortName, 0x201c2c);
  buildDjTurntableCounter(se, 0.5);
  se.station(0, 2.0,
    '[E] Spin Hi-Fi Vinyl Records & Switch Tracks',
    `🎵 City Pop & Jazz vinyl spins smoothly on Hi-Fi decks at ${brand?.name || 'the Vinyl Shop'}!`,
    { screenRole: 'vinyl_board' });

  const ne = R.frame(7.6, -7.8, 0);
  buildGuitarWallRack(ne, -1.8);
  buildVinylFlipBin(ne, -1.4, 0.8);
  buildVinylFlipBin(ne, 1.4, 0.8);

  buildVinylFlipBin(R.frame(-7.4, Math.min(Z - 3.4, 8.4), 0), 0, 0);
  buildCashierCheckoutCounter(R.frame(-7.4, Math.min(Z - 1.4, 11.0), 2), 0, 0, { style: 'vinyl', baseHex: 0x201c2c, topHex: OAK, accentHex: 0xb378ff });
  // Acoustic Listening Booth in NW + Visitor WC
  buildListeningBooth(R.frame(-7.4, -Math.min(Z - 3.0, 8.8), 0), 0, 0);
  placeRestroom(R, { signGlow: 0xb378ff, withStation: true });
  if (floors === 1) {
    buildVinylFlipBin(R.frame(-7.4, 0, 1), -1.3, 0);
    buildVinylFlipBin(R.frame(-7.4, 0, 1), 1.3, 0);
  }
  for (const sx of SIDES) for (const sz of SIDES) buildPlanter(R, sx * (X - 1.2), sz * (Z - 1.2), 0x201c2c);
}

function furnishVinylUpstairs(R) {
  buildFloorAndCeiling(R, { runnerColor: 0x33244a, runnerTrim: 0xff9a44, neonStrips: true, neonA: 0xff9a44, neonB: 0xb378ff });
  const { X, Z, brand } = R;
  const ne = R.frame(7.6, -Math.min(Z - 3.6, 8.0), 0);
  buildDjTurntableCounter(ne, 0);
  buildWallScreenFrame(ne, 0, 2.7, -1.9, 3.2, 1.4, 'vinyl_board', brand?.shortName, 0x201c2c);
  ne.station(0, 1.8, '[E] Relax in the Hi-Fi Listening Lounge', '🎧 Warm analog acoustics fill the entire second floor!', { screenRole: 'vinyl_board' });
  buildSofaSet(R.frame(7.6, Math.min(Z - 3.6, 8.0), 2), 0, 1, 0x6e4296, 0x241d34);
  buildListeningBooth(R.frame(-7.4, Math.min(Z - 3.0, 8.8), 2), 0, 0);
  buildGuitarWallRack(R.frame(-7.4, -Math.min(Z - 3.0, 8.8), 0), -1.0);
  placeRestroom(R, { signGlow: 0xff9a44, withStation: true });
  for (const sx of SIDES) for (const sz of SIDES) buildPlanter(R, sx * (X - 1.2), sz * (Z - 1.2), 0x201c2c);
}

/* ============================================================================
 * 13. FASHION — High Fashion Boutique (Gold Clothing Racks with Colorful Outfits,
 *     3D Sculpted Mannequins on Pedestals, Boutique Mirrors & Handbag Shelves!)
 * ============================================================================ */

function buildMannequinPedestal(F, x, z, dressHex = 0xe84a7a) {
  F.block(x, z, 1.15, 1.15, 2.35);
  F.cyl(x, 0.22, z, 1.08, 0.44, MILK);
  F.cyl(x, 0.45, z, 1.12, 0.04, GOLD);
  F.glow(x, 0.04, z, 1.14, 0.03, 1.14, 0xfff0d4);
  // Sculpted 3D fashion mannequin dressed in vibrant couture gown/coat!
  F.cyl(x, 0.85, z, 0.08, 0.78, GOLD); // stand pole
  F.cyl(x, 1.05, z, 0.56, 0.68, dressHex); // flared skirt
  F.part(x, 1.56, z, 0.42, 0.48, 0.24, dressHex, 'cushion'); // fitted bodice
  F.part(x, 1.62, z, 0.56, 0.14, 0.26, GOLD, 'fabric'); // shoulder shawl/trim
  F.cyl(x, 1.88, z, 0.11, 0.16, 0xf2dfd0); // neck
  F.orb(x, 2.04, z, 0.24, 0.28, 0.24, 0xf2dfd0); // sculpted mannequin head
}

function buildClothingRack(F, x, z, len = 3.2) {
  F.block(x, z, len, 0.82, 1.85);
  for (const sx of SIDES) {
    F.cyl(x + sx * (len / 2 - 0.08), 0.9, z, 0.055, 1.76, GOLD);
    F.part(x + sx * (len / 2 - 0.08), 0.04, z, 0.08, 0.06, 0.72, GOLD, 'metal');
  }
  F.part(x, 1.76, z, len, 0.055, 0.055, GOLD, 'metal');
  const outfits = [0xff8cb4, 0x3b4d7a, 0xfff0d6, 0xc94258, 0x62b8a8, 0x262430, 0xf0be62];
  const count = Math.max(5, Math.floor(len / 0.42));
  for (let i = 0; i < count; i++) {
    const hx = x + (i - (count - 1) / 2) * (len / count) * 0.84;
    F.part(hx, 1.24, z, 0.12, 0.96, 0.52, outfits[i % outfits.length], 'fabric');
  }
}

function furnishFashionLobby(R) {
  buildFloorAndCeiling(R, { runnerColor: 0x383042, runnerTrim: GOLD, crystalRings: true });
  const { X, Z, floors, brand } = R;
  const se = R.frame(7.6, 7.6, 0);
  buildWallScreenFrame(se, 0, 2.8, -2.3, 3.4, 1.45, 'fashion_board', brand?.shortName, 0x222028);
  buildMannequinPedestal(se, -1.8, 0.8, 0xe84a7a);
  buildMannequinPedestal(se, 0, 0.8, 0x28365c);
  buildMannequinPedestal(se, 1.8, 0.8, 0xf2c864);
  buildClothingRack(se, 0, -1.2, 4.4);
  se.station(0, 2.2,
    '[E] Admire the New Fashion Collection',
    `👗 The latest Haute Couture seasonal collection at ${brand?.name || 'the Fashion Boutique'}!`,
    { screenRole: 'fashion_board' });

  const ne = R.frame(7.6, -7.8, 2);
  buildClothingRack(ne, 0, -1.0, 4.4);
  buildCashierCheckoutCounter(ne, 0, 1.6, { style: 'fashion', baseHex: 0x292630, topHex: MILK, accentHex: GOLD });

  buildClothingRack(R.frame(-7.4, Math.min(Z - 3.0, 8.8), 0), 0, 0, 4.0);
  // Twin Walk-In Fitting / Changing Rooms in NW rear + Mannequins in front + Customer WC
  placeFirst(buildFittingRoomPair, R, [
    [-7.4, -Math.min(Z - 1.6, 11.1), 0],
    [Math.min(X - 1.45, 11.65), 0, 3],
  ], {
    curtainHex: 0xb8758e,
    stationPrompt: '[E] Try On Couture Outfits in the Fitting Room',
    stationToast: '👗 Bespoke couture fits flawlessly under the fitting room mirror lights!',
  });
  const nw = R.frame(-7.4, -7.2, 0);
  buildMannequinPedestal(nw, -1.3, 0, 0xa86eff);
  buildMannequinPedestal(nw, 1.3, 0, 0x52c8b0);
  placeRestroom(R, { withStation: true });
  if (floors === 1) {
    buildClothingRack(R.frame(-7.4, 0, 1), 0, 0, 4.4);
  }
  for (const sx of SIDES) for (const sz of SIDES) buildPlanter(R, sx * (X - 1.2), sz * (Z - 1.2));
}

function furnishFashionUpstairs(R) {
  buildFloorAndCeiling(R, { runnerColor: 0x383042, runnerTrim: GOLD, crystalRings: true });
  const { X, Z, brand } = R;
  const ne = R.frame(7.6, -Math.min(Z - 3.6, 8.0), 0);
  buildWallScreenFrame(ne, 0, 2.7, -2.0, 3.4, 1.45, 'fashion_board', brand?.shortName, 0x222028);
  buildCatwalkRunway(ne, 0, 0.2);
  buildMannequinPedestal(ne, -1.7, 0.2, 0xff6b88);
  buildMannequinPedestal(ne, 1.7, 0.2, 0x72b8ff);
  ne.station(0, 2.2, '[E] Explore the Runway & VIP Styling Lounge', '✨ The luxury fashion runway gleams beneath the spotlights!', { screenRole: 'fashion_board' });
  buildClothingRack(R.frame(7.6, Math.min(Z - 3.6, 8.0), 2), 0, 0, 4.2);
  // VIP Fitting Room in NW + Styling Sofa in SW + 2F WC
  placeFirst(buildFittingRoomPair, R, [
    [-7.4, -Math.min(Z - 2.0, 10.4), 0],
    [Math.min(X - 1.45, 11.65), 0, 3],
  ], {
    curtainHex: 0x383042,
    stationPrompt: '[E] Try On VIP Styling Outfits on Floor 2',
    stationToast: '✨ Dazzling runway ensembles ready to steal the spotlight!',
  });
  buildSofaSet(R.frame(-7.4, Math.min(Z - 3.0, 8.8), 0), 0, 1, 0xb8758e, 0x222028);
  placeRestroom(R, { withStation: true });
  for (const sx of SIDES) for (const sz of SIDES) buildPlanter(R, sx * (X - 1.2), sz * (Z - 1.2));
}

/* ============================================================================
 * 14. CLINIC — Medical Center & Clinic (Reception, Medical Exam Bed, Illuminated
 *     X-Ray Monitor, Pharmacy Medicine Shelves & Glowing Medical Cross!)
 * ============================================================================ */

function buildMedicalExamBed(F, x, z) {
  F.block(x, z, 2.25, 1.15, 1.45);
  for (const sx of SIDES) for (const sz of SIDES) {
    F.cyl(x + sx * 0.9, 0.3, z + sz * 0.42, 0.08, 0.6, CHROME);
  }
  F.part(x, 0.65, z, 2.15, 0.14, 1.05, CHROME, 'metal');
  F.part(x, 0.82, z, 2.08, 0.22, 0.98, 0xf4fbfc, 'cushion'); // crisp white mattress
  F.part(x + 0.45, 0.94, z, 1.05, 0.08, 1.0, 0x38b8a8, 'fabric'); // folded teal medical blanket
  F.part(x - 0.72, 0.98, z, 0.45, 0.14, 0.74, 0xffffff, 'cushion'); // pillow
  // Chrome IV drip stand beside bed
  F.cyl(x - 1.22, 1.05, z - 0.42, 0.045, 2.1, CHROME);
  F.part(x - 1.22, 1.88, z - 0.34, 0.14, 0.24, 0.08, 0x9cf4ff, 'glass');
}

function buildPharmacyCabinet(F, z) {
  F.block(0, z, 4.2, 0.65, 2.45);
  F.part(0, 1.2, z, 4.15, 2.4, 0.56, 0xeaf6f6, 'wood');
  const medCols = [0x38d8b0, 0x52c4ff, 0xff6b7a, 0xffd262, 0xffffff];
  for (let lv = 0; lv < 4; lv++) {
    const y = 0.42 + lv * 0.5;
    F.part(0, y, z + 0.04, 3.95, 0.04, 0.48, 0x2e6f73, 'metal');
    for (let j = -5; j <= 5; j++) {
      F.cyl(j * 0.34, y + 0.15, z + 0.1, 0.13, 0.24, medCols[(j + lv + 8) % medCols.length]);
    }
  }
  // Glowing emerald medical cross emblem on top!
  F.glow(0, 2.82, z + 0.22, 0.72, 0.22, 0.06, 0x2ee8a8);
  F.glow(0, 2.82, z + 0.22, 0.22, 0.72, 0.06, 0x2ee8a8);
}

function furnishClinicLobby(R) {
  buildFloorAndCeiling(R, { runnerColor: 0x337c82, runnerTrim: 0x38e4b8 });
  const { X, Z, floors, brand } = R;
  const se = R.frame(7.6, 7.6, 0);
  buildWallScreenFrame(se, 0, 2.65, -2.3, 3.5, 1.5, 'clinic_xray', brand?.shortName, 0x2e6f73);
  buildMedicalExamBed(se, 0, 0.4);
  se.station(0, 2.0,
    '[E] Medical Checkup & Recovery Care (+60 HP)',
    `🏥 Comprehensive medical care at ${brand?.name || 'the Medical Center'}! Stamina restored! (+60 HP)`,
    { heal: 60, screenRole: 'clinic_xray' });

  const ne = R.frame(7.6, -7.8, 0);
  buildPharmacyCabinet(ne, -1.6);
  // Crisp Reception Desk
  ne.block(0, 0.8, 4.2, 0.95, 1.3);
  ne.part(0, 0.5, 0.8, 4.1, 1.0, 0.88, 0xf2f9f9, 'stone');
  ne.glow(0, 0.14, 1.26, 3.9, 0.05, 0.04, 0x38e4b8);

  // Waiting Chairs in SW + Partitioned Patient Exam Room in NW + Public Patient WC
  buildSofaSet(R.frame(-7.4, Math.min(Z - 3.0, 8.8), 0), 0, 1, 0x3aa39a, 0xeaf4f4);
  placeFirst(buildHospitalWardRoom, R, [
    [-7.4, -Math.min(Z - 2.4, 9.8), 0],
    [-7.4, Math.min(Z - 2.4, 9.8), 2],
  ], {
    heal: 60,
    stationPrompt: '[E] Specialist Exam in Private Clinic Room (+60 HP)',
    stationToast: '🩺 Attentive physician checkup — vital signs 100% optimal! (+60 HP)',
  });
  placeRestroom(R, { signGlow: 0x38e4b8, withStation: true });
  if (floors === 1) {
    buildMedicalExamBed(R.frame(-7.4, 0, 1), 0, 0);
  }
  for (const sx of SIDES) for (const sz of SIDES) buildPlanter(R, sx * (X - 1.2), sz * (Z - 1.2));
}

function furnishClinicUpstairs(R) {
  buildFloorAndCeiling(R, { runnerColor: 0x337c82, runnerTrim: 0x38e4b8 });
  const { X, Z, brand } = R;
  const ne = R.frame(7.6, -Math.min(Z - 3.6, 8.0), 0);
  buildWallScreenFrame(ne, 0, 2.65, -2.0, 3.4, 1.45, 'clinic_xray', brand?.shortName, 0x2e6f73);
  buildNurseStation(ne, -1.45, 0.5);
  buildMedicalExamBed(ne, 1.55, 0.5);
  ne.station(0, 2.0, '[E] Recover Energy in the Treatment Suite (+60 HP)', '💚 Health and vitality fully restored! (+60 HP)', { heal: 60, screenRole: 'clinic_xray' });
  buildPharmacyCabinet(R.frame(7.6, Math.min(Z - 3.6, 8.0), 2), -1.2);
  // Partitioned Inpatient Hospital Ward Room (bed, IV drip, ECG monitor & en-suite WC) in NW + 2F WC
  placeFirst(buildHospitalWardRoom, R, [
    [-7.4, -Math.min(Z - 2.4, 9.8), 0],
    [7.6, Math.min(Z - 2.4, 9.8), 2],
  ], {
    heal: 60,
    stationPrompt: '[E] Rest in the Inpatient Recovery Ward (+60 HP)',
    stationToast: '🏥 Comfortable inpatient ward with ECG monitoring restores you completely! (+60 HP)',
  });
  buildSofaSet(R.frame(-7.4, Math.min(Z - 3.0, 8.8), 0), 0, 1, 0x3aa39a, 0xeaf4f4);
  placeRestroom(R, { signGlow: 0x38e4b8, withStation: true });
  for (const sx of SIDES) for (const sz of SIDES) buildPlanter(R, sx * (X - 1.2), sz * (Z - 1.2));
}

/* ============================================================================
 * 15. BANK — Bank & Finance (Marble Teller Counter with Security Glass,
 *     Massive Circular Steel Vault Door & Glass Bullion Case with Gold Bars!)
 * ============================================================================ */

function buildBankVaultDoor(F, z) {
  F.block(0, z, 3.8, 0.72, 3.4);
  F.part(0, 1.7, z, 3.7, 3.4, 0.56, 0x343a46, 'metal');
  // Massive circular steel vault door + brass spoke locking wheel!
  F.cyl(0, 1.65, z + 0.34, 2.55, 0.16, 0x5c6678);
  F.ring(0, 1.65, z + 0.44, 2.25, 0.08, GOLD);
  // Spoke locking wheel
  F.part(0, 1.65, z + 0.48, 1.15, 0.1, 0.08, GOLD, 'metal', 0);
  F.part(0, 1.65, z + 0.48, 0.1, 1.15, 0.08, GOLD, 'metal', 0);
  F.orb(0, 1.65, z + 0.52, 0.28, 0.28, 0.16, GOLD);
  F.glow(1.45, 2.25, z + 0.32, 0.32, 0.44, 0.06, 0x48f2a8); // digital security lock
}

function buildGoldBullionCase(F, x, z) {
  F.block(x, z, 2.2, 1.15, 1.65);
  F.part(x, 0.48, z, 2.15, 0.96, 1.05, 0x2b323e, 'stone');
  F.part(x, 0.98, z, 2.2, 0.07, 1.1, GOLD, 'metal');
  F.part(x, 1.36, z, 2.05, 0.68, 0.96, 0xe0f4ff, 'glass');
  F.glow(x, 1.66, z, 1.8, 0.03, 0.7, 0xfff0b2);
  // Pyramid of gleaming 3D Gold Bullion Bars!
  for (let row = 0; row < 3; row++) {
    const count = 4 - row;
    for (let i = 0; i < count; i++) {
      F.part(x + (i - (count - 1) / 2) * 0.42, 1.08 + row * 0.13, z, 0.36, 0.11, 0.62, GOLD, 'metal');
    }
  }
}

function buildTellerCounter(F, z) {
  F.block(0, z, 5.2, 1.1, 2.15);
  F.part(0, 0.5, z, 5.1, 1.0, 0.96, 0x3b3630, 'stone');
  F.part(0, 1.03, z, 5.2, 0.09, 1.1, MILK, 'stone');
  // Bulletproof glass security screen with brass deal trays
  F.part(0, 1.62, z + 0.16, 4.9, 1.08, 0.08, 0xc8e4f0, 'glass');
  for (const sx of [-2.4, -0.8, 0.8, 2.4]) {
    F.part(sx, 1.62, z + 0.16, 0.08, 1.12, 0.14, GOLD, 'metal');
  }
  for (const sx of [-1.6, 0, 1.6]) {
    F.part(sx, 1.09, z + 0.34, 0.52, 0.03, 0.32, GOLD, 'metal');
  }
}

function furnishBankLobby(R) {
  buildFloorAndCeiling(R, { runnerColor: 0x2a3b48, runnerTrim: GOLD });
  const { X, Z, floors, brand } = R;
  const se = R.frame(7.6, 7.6, 0);
  buildWallScreenFrame(se, 0, 2.85, -2.3, 3.6, 1.45, 'bank_rates', brand?.shortName, 0x343a46);
  buildTellerCounter(se, 0.35);
  se.station(0, 1.9,
    '[E] View Gold Exchange Rates & Bullion Reserve',
    `🏦 Aether 9999 Gold rates & credit certificates updated at ${brand?.name || 'the Bank'}!`,
    { screenRole: 'bank_rates' });

  const ne = R.frame(7.6, -7.8, 0);
  buildBankVaultDoor(ne, -1.8);
  buildGoldBullionCase(ne, 0, 1.1);

  // Waiting Lounge in SW + 3 Glowing ATM Kiosks & Bullion Case in NW + Customer WC
  buildSofaSet(R.frame(-7.4, Math.min(Z - 3.0, 8.8), 0), 0, 1, 0x2b4b5c, 0x4c4338);
  const nw = R.frame(-7.4, -Math.min(Z - 2.6, 9.6), 0);
  buildAtmKioskBank(nw, 0, -0.8);
  buildGoldBullionCase(nw, 0, 1.6);
  placeRestroom(R, { signGlow: GOLD, withStation: true });
  if (floors === 1) {
    buildGoldBullionCase(R.frame(-7.4, 0, 1), 0, 0);
  }
  for (const sx of SIDES) for (const sz of SIDES) buildPlanter(R, sx * (X - 1.2), sz * (Z - 1.2));
}

function furnishBankUpstairs(R) {
  buildFloorAndCeiling(R, { runnerColor: 0x2a3b48, runnerTrim: GOLD });
  const { X, Z, brand } = R;
  const ne = R.frame(7.6, -Math.min(Z - 3.6, 8.0), 0);
  buildBankVaultDoor(ne, -1.8);
  buildGoldBullionCase(ne, 0, 0.9);
  ne.station(0, 2.2, '[E] Inspect the VIP Gold Bullion Vault', '💰 Pure 24K gold reserve vault under maximum security!', { screenRole: 'bank_rates' });
  const se = R.frame(7.6, Math.min(Z - 3.6, 8.0), 2);
  buildWallScreenFrame(se, 0, 2.7, -1.8, 3.2, 1.4, 'bank_rates', brand?.shortName, 0x343a46);
  buildSofaSet(se, 0.4, 1, 0x2b4b5c, 0x4c4338);
  // Partitioned Executive Manager Office in NW + Waiting Sofa in SW + 2F WC
  placeFirst(buildOfficeOrBoardroom, R, [
    [-7.4, -Math.min(Z - 2.2, 10.2), 0],
    [-7.4, Math.min(Z - 2.2, 10.2), 2],
  ], {
    mode: 'executive',
    accentHex: GOLD,
    withStation: true,
    stationPrompt: '[E] Wealth Consultation in Director Office (+15 HP)',
    stationToast: '🏦 Premier investment portfolio approved over fine Espresso! (+15 HP)',
  });
  buildSofaSet(R.frame(-7.4, Math.min(Z - 3.0, 8.8), 0), 0, 1, 0x2b4b5c, 0x4c4338);
  placeRestroom(R, { signGlow: GOLD, withStation: true });
  for (const sx of SIDES) for (const sz of SIDES) buildPlanter(R, sx * (X - 1.2), sz * (Z - 1.2));
}

/* ============================================================================
 * 16. HOTEL — Luxury Hotel (Grand Concierge Desk, Golden Room-Key Pigeonhole Wall,
 *     Brass Bellhop Luggage Trolley & King Hotel Suites on 2F!)
 * ============================================================================ */

function buildLuggageTrolley(F, x, z) {
  F.block(x, z, 1.55, 0.85, 1.85);
  F.part(x, 0.22, z, 1.5, 0.1, 0.8, GOLD, 'metal');
  F.part(x, 0.29, z, 1.44, 0.05, 0.74, 0x7a1e2e, 'fabric');
  for (const sx of SIDES) for (const sz of SIDES) {
    F.cyl(x + sx * 0.68, 1.0, z + sz * 0.34, 0.05, 1.52, GOLD);
  }
  F.part(x, 1.76, z, 1.44, 0.06, 0.74, GOLD, 'metal');
  F.part(x - 0.3, 0.72, z, 0.56, 0.78, 0.44, 0x9c4836, 'fabric'); // leather suitcase 1
  F.part(x + 0.32, 0.64, z, 0.52, 0.62, 0.42, 0x2c4e6b, 'fabric'); // suitcase 2
}

function buildKingHotelSuite(F, z) {
  F.block(0, z, 3.6, 3.4, 1.35);
  F.part(0, 0.32, z, 3.5, 0.48, 3.3, WALNUT, 'wood');
  F.part(0, 0.66, z, 3.36, 0.34, 3.16, MILK, 'cushion'); // plush king mattress
  F.part(0, 0.86, z + 0.78, 3.42, 0.12, 1.35, 0x325e78, 'fabric'); // royal duvet runner
  F.part(0, 1.1, z - 1.55, 3.55, 1.65, 0.2, 0x453548, 'fabric'); // tufted headboard
  for (const sx of [-0.82, 0.82]) {
    F.part(sx, 0.96, z - 1.15, 1.25, 0.26, 0.64, 0xffffff, 'cushion');
    // Nightstands + glowing lamps
    F.block(sx * 2.8, z - 1.1, 0.88, 0.82, 1.5);
    F.part(sx * 2.8, 0.42, z - 1.1, 0.84, 0.82, 0.78, WALNUT, 'wood');
    F.cyl(sx * 2.8, 1.12, z - 1.1, 0.12, 0.56, GOLD);
    F.cyl(sx * 2.8, 1.46, z - 1.1, 0.5, 0.36, 0xffe8b0);
  }
}

function furnishHotelLobby(R) {
  buildFloorAndCeiling(R, { runnerColor: 0x373156, runnerTrim: GOLD, crystalRings: true });
  const { X, Z, floors, brand } = R;
  const se = R.frame(7.6, 7.6, 0);
  // Concierge Desk + Golden Room-Key Pigeonhole Wall behind it!
  se.block(0, -1.8, 5.2, 0.55, 2.8);
  se.part(0, 1.4, -1.8, 5.1, 2.8, 0.45, 0x453548, 'wood');
  for (let row = 0; row < 4; row++) {
    for (let col = -4; col <= 4; col++) {
      se.part(col * 0.5, 0.85 + row * 0.42, -1.56, 0.36, 0.28, 0.08, 0x1e1928, 'wood');
      se.part(col * 0.5, 0.85 + row * 0.42, -1.5, 0.12, 0.06, 0.04, GOLD, 'metal');
    }
  }
  buildWallScreenFrame(se, 0, 3.05, -1.5, 3.2, 1.1, 'hotel_board', brand?.shortName, 0x453548);
  se.block(0, 0.6, 5.2, 1.05, 1.35);
  se.part(0, 0.5, 0.6, 5.1, 1.0, 0.94, 0x453548, 'wood');
  se.part(0, 1.03, 0.6, 5.2, 0.09, 1.06, MILK, 'stone');
  se.orb(-1.4, 1.14, 0.8, 0.24, 0.18, 0.24, GOLD); // brass service bell!
  buildLuggageTrolley(se, 3.1, 1.6);
  se.station(0, 2.1,
    '[E] Rest in the 5-Star Grand Lobby (+40 HP)',
    `🛎️ 5-star hospitality at ${brand?.name || 'Grand Hotel'} restores your strength! (+40 HP)`,
    { heal: 40, screenRole: 'hotel_board' });

  // Check-In Waiting Lounge in NE + Luggage/Valet Storage Rack in SW + Waiting Lounge in NW + Lobby Restroom (WC)
  buildSofaSet(R.frame(7.6, -7.8, 0), 0, 1, 0x325e78, 0x453548);
  const sw = R.frame(-7.4, Math.min(Z - 3.0, 8.8), 0);
  buildLuggageValetRack(sw, 0, -1.1);
  buildSofaSet(sw, 1.0, -1, 0x325e78, 0x453548);
  buildSofaSet(R.frame(-7.4, -Math.min(Z - 3.0, 8.8), 2), 0, 1, 0x325e78, 0x453548);
  placeRestroom(R, {
    signGlow: GOLD,
    trimHex: GOLD,
    withStation: true,
    stationPrompt: '[E] Wash Hands in the Grand Lobby Restroom (+10 HP)',
  }, [[-Math.min(X - 1.75, 11.45), -3.3, 2]]);
  if (floors === 1) {
    buildKingHotelSuite(R.frame(-7.4, 0, 1), 0);
  }
  for (const sx of SIDES) for (const sz of SIDES) buildPlanter(R, sx * (X - 1.2), sz * (Z - 1.2));
}

function furnishHotelUpstairs(R) {
  buildFloorAndCeiling(R, { runnerColor: 0x373156, runnerTrim: GOLD, crystalRings: true });
  const { X, Z, brand } = R;
  // 2 REAL PARTITIONED HOTEL GUEST BEDROOM SUITES (ROOM 201 & ROOM 202)
  // Each with King Bed, 4 pillows, nightstands, lamps, wardrobe, flat-screen TV, study desk & Integrated En-Suite Bathroom!
  const suiteZ = Math.min(Z - 3.0, 9.2);
  placeFirst(buildHotelBedroomSuite, R, [
    [7.4, -suiteZ, 0],
    [7.2, -Math.min(Z - 2.8, 9.5), 0],
  ], {
    roomLabel: 'ROOM 201',
    bathtub: true,
    withTvScreen: true,
    heal: 50,
    accentHex: 0x325e78,
    stationPrompt: '[E] Rest in Room 201 Deluxe (+50 HP)',
    stationToast: `🛏️ Restful sleep in ROOM 201 (${brand?.shortName || 'Grand Hotel'}) with a relaxing soaking tub! (+50 HP)`,
  });

  placeFirst(buildHotelBedroomSuite, R, [
    [7.4, suiteZ, 2],
    [7.2, Math.min(Z - 2.8, 9.5), 2],
  ], {
    roomLabel: 'ROOM 202',
    bathtub: false,
    withTvScreen: true,
    heal: 50,
    accentHex: 0x5c2e4a,
    stationPrompt: '[E] Rest in Room 202 Executive (+50 HP)',
    stationToast: `🛏️ Wonderful rest in ROOM 202 (${brand?.shortName || 'Grand Hotel'})! (+50 HP)`,
  });

  // 2F West Guest Lounge, Hotel Info Screen & Housekeeping Trolley + 2F Corridor Restroom (WC)
  const nw = R.frame(-7.4, -Math.min(Z - 3.0, 8.8), 0);
  buildWallScreenFrame(nw, 0, 2.75, -1.8, 3.0, 1.25, 'hotel_board', brand?.shortName, 0x453548);
  buildSofaSet(nw, 0.2, 1, 0x325e78, 0x453548);
  const sw = R.frame(-7.4, Math.min(Z - 3.0, 8.8), 0);
  buildLuggageTrolley(sw, -1.2, 0);
  buildSofaSet(sw, 1.4, -1, 0x325e78, 0x453548);
  placeRestroom(R, { signGlow: GOLD, trimHex: GOLD, withStation: true });
  for (const sx of SIDES) for (const sz of SIDES) buildPlanter(R, sx * (X - 1.2), sz * (Z - 1.2));
}

/* ============================================================================
 * 17. TECH — Tech Corporation (Glowing Cyan Holographic Projection Table,
 *     Glass Robot/Mech Display Pod, Blinking Blue Server Racks & Dev Desks!)
 * ============================================================================ */

function buildHoloTable(F, x, z) {
  F.block(x, z, 2.4, 2.4, 2.3);
  F.cyl(x, 0.45, z, 2.2, 0.9, 0x202b3d);
  F.ring(x, 0.92, z, 2.24, 0.06, 0x4af2ff);
  // Floating glowing cyan holographic core + orbiting rings!
  F.glow(x, 1.62, z, 0.72, 0.72, 0.72, 0x4af2ff, Math.PI / 4);
  F.ring(x, 1.62, z, 1.48, 0.045, 0x4effcc);
  F.ring(x, 1.88, z, 1.05, 0.04, 0x7c8cff);
  F.disco(x, 2.4, z, 0x4af2ff);
}

function buildRobotDisplayPod(F, x, z) {
  F.block(x, z, 1.55, 1.55, 3.0);
  F.cyl(x, 0.2, z, 1.48, 0.4, 0x243044);
  F.ring(x, 0.42, z, 1.5, 0.05, 0x4af2ff);
  // Articulated 3D Robot / Mech Prototype inside glass cylinder!
  F.part(x - 0.2, 0.85, z, 0.22, 0.82, 0.26, 0x3a4d68, 'metal'); // left leg
  F.part(x + 0.2, 0.85, z, 0.22, 0.82, 0.26, 0x3a4d68, 'metal'); // right leg
  F.part(x, 1.55, z, 0.68, 0.68, 0.42, 0xcad8ea, 'metal'); // armored torso
  F.glow(x, 1.58, z + 0.22, 0.22, 0.22, 0.04, 0x4af2ff); // chest reactor core!
  for (const sx of SIDES) {
    F.part(x + sx * 0.48, 1.78, z, 0.26, 0.26, 0.34, 0x2b6e8c, 'metal'); // shoulder pauldrons
    F.part(x + sx * 0.5, 1.35, z, 0.18, 0.62, 0.2, 0x3a4d68, 'metal'); // arms
  }
  F.part(x, 2.08, z, 0.36, 0.34, 0.34, 0xcad8ea, 'metal'); // mech head
  F.glow(x, 2.1, z + 0.18, 0.28, 0.09, 0.04, 0x4effcc); // glowing visor
  // Transparent glass pod shell + glowing top cap
  F.cyl(x, 1.62, z, 1.38, 2.38, 0xb8f0ff);
  F.part(x, 1.62, z, 1.32, 2.36, 1.32, 0x8ce8ff, 'glass');
  F.cyl(x, 2.86, z, 1.48, 0.14, 0x243044);
}

function buildServerRack(F, x, z) {
  F.block(x, z, 1.05, 0.95, 2.5);
  F.part(x, 1.24, z, 0.96, 2.48, 0.88, 0x182030, 'metal');
  for (let i = 0; i < 6; i++) {
    F.glow(x, 0.42 + i * 0.34, z + 0.45, 0.72, 0.05, 0.03, i % 2 ? 0x4af2ff : 0x4effcc);
  }
}

function furnishTechLobby(R) {
  buildFloorAndCeiling(R, { runnerColor: 0x1d3448, runnerTrim: 0x4af2ff, neonStrips: true, neonA: 0x4af2ff, neonB: 0x7c8cff });
  const { X, Z, floors, brand } = R;
  const se = R.frame(7.6, 7.6, 0);
  buildWallScreenFrame(se, 0, 2.75, -2.3, 3.8, 1.6, 'tech_holo', brand?.shortName, 0x1d2a3d);
  buildHoloTable(se, 0, 0.4);
  buildRobotDisplayPod(se, 2.5, -0.8);
  se.station(0, 2.1,
    '[E] Activate Hologram AI Core Simulation',
    `🤖 Quantum AI system & Robotics prototype online at ${brand?.name || 'Aether Tech'}!`,
    { screenRole: 'tech_holo', discoBoost: true });

  const ne = R.frame(7.6, -7.8, 0);
  for (let i = -1; i <= 1; i++) buildServerRack(ne, i * 1.35, -1.5);
  buildRobotDisplayPod(ne, 0, 1.1);

  // Reception Security Desk & Server Racks in SW + Holo Table in NW + Visitor WC
  const sw = R.frame(-7.4, Math.min(Z - 3.0, 8.8), 0);
  buildSecurityReceptionDesk(sw, 0, 0.8);
  buildServerRack(sw, -1.3, -1.3);
  buildServerRack(sw, 1.3, -1.3);
  buildHoloTable(R.frame(-7.4, -Math.min(Z - 3.0, 8.8), 0), 0, 0);
  placeRestroom(R, { signGlow: 0x4af2ff, withStation: true });
  if (floors === 1) {
    buildRobotDisplayPod(R.frame(-7.4, 0, 1), 0, 0);
  }
  for (const sx of SIDES) for (const sz of SIDES) buildPlanter(R, sx * (X - 1.2), sz * (Z - 1.2), 0x202b3d);
}

function furnishTechUpstairs(R) {
  buildFloorAndCeiling(R, { runnerColor: 0x1d3448, runnerTrim: 0x4effcc, neonStrips: true, neonA: 0x4effcc, neonB: 0x4af2ff });
  const { X, Z, brand } = R;
  const ne = R.frame(7.6, -Math.min(Z - 3.6, 8.0), 0);
  buildWallScreenFrame(ne, 0, 2.7, -2.0, 3.6, 1.5, 'tech_holo', brand?.shortName, 0x1d2a3d);
  buildHoloTable(ne, 0, 0.3);
  ne.station(0, 2.0, '[E] Run Floor 2 Quantum Core Diagnostics', '⚡ Aether quantum telemetry synchronized 100%!', { screenRole: 'tech_holo', discoBoost: true });
  const se = R.frame(7.6, Math.min(Z - 3.6, 8.0), 2);
  buildRobotDisplayPod(se, -1.7, 0);
  buildStudyDeskSet(se, 1.0, 0, { mode: 'dev' });
  // Glass Conference Boardroom in NW + Dev Workstations & Server Racks in SW + 2F WC
  placeFirst(buildOfficeOrBoardroom, R, [
    [-7.4, -Math.min(Z - 2.2, 10.2), 0],
    [-7.4, Math.min(Z - 2.2, 10.2), 2],
  ], {
    mode: 'conference',
    accentHex: 0x4af2ff,
    withStation: true,
    stationPrompt: '[E] Tech Strategy Meeting in Glass Boardroom (+15 HP)',
    stationToast: '🤖 Next-gen AI blueprint finalized in the glass conference room! (+15 HP)',
  });
  const sw = R.frame(-7.4, Math.min(Z - 3.0, 8.8), 0);
  buildStudyDeskSet(sw, 0, 0.8, { mode: 'dev' });
  for (let i = -1; i <= 1; i++) buildServerRack(sw, i * 1.3, -1.2);
  placeRestroom(R, { signGlow: 0x4effcc, withStation: true });
  for (const sx of SIDES) for (const sz of SIDES) buildPlanter(R, sx * (X - 1.2), sz * (Z - 1.2), 0x202b3d);
}

/* ============================================================================
 * 18. DOJO — Martial Arts Dojo (Woven Tatami Mats, Wooden Katana Sword Racks,
 *     Kamidana Shrine Alcove + Calligraphy Scroll, Samurai Armor & Strike Posts!)
 * ============================================================================ */

function buildKatanaRack(F, x, z) {
  F.block(x, z, 2.2, 0.65, 1.65);
  F.part(x, 0.08, z, 2.1, 0.14, 0.55, 0x2a1c16, 'wood');
  for (const sx of [-0.68, 0.68]) F.part(x + sx, 0.78, z, 0.1, 1.38, 0.24, 0x2a1c16, 'wood');
  // 3 Gleaming Katanas & Wooden Bokken resting horizontally!
  for (let i = 0; i < 3; i++) {
    const sy = 0.48 + i * 0.36;
    F.part(x + 0.15, sy, z + 0.06, 1.55, 0.055, 0.05, i === 2 ? OAK : CHROME, 'metal'); // blade
    F.part(x - 0.72, sy, z + 0.06, 0.42, 0.07, 0.07, i === 0 ? 0x9c221c : 0x1c1c28, 'fabric'); // wrapped hilt
    F.cyl(x - 0.5, sy, z + 0.06, 0.16, 0.03, GOLD); // tsuba guard
  }
}

function buildSamuraiArmorStand(F, x, z) {
  F.block(x, z, 1.15, 1.15, 2.15);
  F.part(x, 0.26, z, 0.92, 0.52, 0.72, 0x281c18, 'wood'); // armor chest box
  F.part(x, 1.05, z, 0.64, 0.78, 0.42, 0x8f1e22, 'metal'); // crimson lacquered cuirass
  for (const sx of SIDES) F.part(x + sx * 0.44, 1.24, z, 0.24, 0.48, 0.36, 0x201c24, 'metal'); // shoulder sode
  F.orb(x, 1.68, z, 0.42, 0.34, 0.42, 0x201c24); // kabuto helmet
  F.part(x, 1.88, z + 0.16, 0.56, 0.12, 0.04, GOLD, 'metal', 0, 0.18); // golden crescent crest!
}

function furnishDojoLobby(R) {
  buildFloorAndCeiling(R, { runnerColor: 0x3b2a22, runnerTrim: 0xe84c3d });
  const { X, Z, floors, brand } = R;
  const se = R.frame(7.6, 7.6, 0);
  // Tatami practice mat zone
  se.part(0, 0.025, 0.4, 5.6, 0.05, 4.8, 0xbab472, 'fabric');
  // Kamidana shrine alcove + Calligraphy Scroll
  se.block(0, -2.1, 4.4, 0.72, 3.2);
  se.part(0, 0.55, -2.1, 4.2, 1.1, 0.66, 0x4a3122, 'wood');
  se.part(0, 1.25, -2.1, 1.6, 0.42, 0.44, OAK, 'wood');
  buildWallScreenFrame(se, 0, 2.55, -1.78, 1.85, 2.1, 'dojo_scroll', brand?.shortName, 0x2a1c16);
  buildKatanaRack(se, -2.0, -0.4);
  buildSamuraiArmorStand(se, 2.1, -0.4);
  se.station(0, 1.5,
    '[E] Meditate & Practice Swordsmanship (+30 HP)',
    `⚔️ Mind still as water, blade spirit razor-sharp at ${brand?.name || 'the Dojo'}! (+30 HP)`,
    { heal: 30, screenRole: 'dojo_scroll' });

  // North-East Sparring Tatami & Makiwara Strike Posts
  const ne = R.frame(7.6, -7.8, 0);
  ne.part(0, 0.025, 0, 5.2, 0.05, 4.4, 0xbab472, 'fabric');
  for (const sx of [-1.8, 1.8]) {
    ne.block(sx, -1.4, 0.5, 0.5, 1.65);
    ne.part(sx, 0.78, -1.4, 0.24, 1.56, 0.24, OAK, 'wood');
    ne.part(sx, 1.12, -1.26, 0.28, 0.42, 0.12, 0xd8c28e, 'fabric');
  }

  buildKatanaRack(R.frame(-7.4, Math.min(Z - 3.0, 8.8), 0), 0, 0);
  // Partitioned Locker/Changing Room in NW + Samurai Armor Stand + Traditional Washroom (WC)
  placeFirst(buildLockerChangingRoom, R, [
    [-7.4, -Math.min(Z - 2.0, 10.4), 0],
    [-7.4, Math.min(Z - 2.0, 10.4), 2],
  ], {
    stationPrompt: '[E] Change Into Gi & Purify Hands (+15 HP)',
  });
  buildSamuraiArmorStand(R.frame(-4.8, -7.2, 0), 0, 0);
  placeRestroom(R, { trimHex: WALNUT, signGlow: 0xffe4b0, withStation: true });
  if (floors === 1) {
    R.frame(-7.4, 0, 1).part(0, 0.025, 0, 5.0, 0.05, 5.0, 0xbab472, 'fabric');
  }
  for (const sx of SIDES) for (const sz of SIDES) buildPlanter(R, sx * (X - 1.2), sz * (Z - 1.2), 0x3b2a22);
}

function furnishDojoUpstairs(R) {
  buildFloorAndCeiling(R, { runnerColor: 0x3b2a22, runnerTrim: 0xe84c3d });
  const { X, Z, brand } = R;
  const ne = R.frame(7.6, -Math.min(Z - 3.6, 8.0), 0);
  ne.part(0, 0.025, 0, 5.2, 0.05, 4.6, 0xbab472, 'fabric');
  buildWallScreenFrame(ne, 0, 2.45, -1.9, 1.8, 2.0, 'dojo_scroll', brand?.shortName, 0x2a1c16);
  buildKatanaRack(ne, -1.8, -0.5);
  buildSamuraiArmorStand(ne, 1.8, -0.5);
  ne.station(0, 1.5, '[E] Quiet Meditation on Floor 2 (+30 HP)', '🎋 Steady breath, clear spirit! (+30 HP)', { heal: 30, screenRole: 'dojo_scroll' });
  R.frame(7.6, Math.min(Z - 3.6, 8.0), 2).part(0, 0.025, 0, 5.0, 0.05, 4.4, 0xbab472, 'fabric');
  // Meditation & Tea Alcove in NW + Katana Rack in SW + 2F WC
  buildMeditationAlcove(R.frame(-7.4, -Math.min(Z - 3.0, 8.8), 0), 0, 0);
  buildKatanaRack(R.frame(-7.4, Math.min(Z - 3.0, 8.8), 0), 0, 0);
  placeRestroom(R, { trimHex: WALNUT, signGlow: 0xffe4b0, withStation: true });
  for (const sx of SIDES) for (const sz of SIDES) buildPlanter(R, sx * (X - 1.2), sz * (Z - 1.2), 0x3b2a22);
}

/* ============================================================================
 * 19. GALLERY — Art Gallery (Spotlighted Art Walls, Marble
 *     Sculpture Pedestals & Sleek Museum Viewing Benches!)
 * ============================================================================ */

function buildSculpturePedestal(F, x, z, variant = 0) {
  F.block(x, z, 1.85, 1.85, 2.85);
  F.cyl(x, 0.45, z, 1.55, 0.9, MILK);
  F.cyl(x, 0.92, z, 1.62, 0.06, GOLD);
  if (variant === 0) {
    // Helical kinetic bronze & cobalt sculpture
    for (let i = 0; i < 12; i++) {
      F.part(x, 1.04 + i * 0.14, z, 1.05 - i * 0.03, 0.1, 0.36, i % 3 === 0 ? GOLD : 0x4d7cb8, 'metal', i * 0.34);
    }
  } else {
    // Floating golden sun orb inside concentric halo rings
    F.cyl(x, 1.4, z, 0.08, 0.9, INK);
    F.orb(x, 1.92, z, 0.72, 0.72, 0.72, variant === 1 ? GOLD : 0xe86252);
    F.ring(x, 1.92, z, 1.28, 0.05, 0x6ec4ff);
  }
}

function buildMuseumBench(F, x, z) {
  F.block(x, z, 2.9, 0.72, 0.56);
  for (const sx of [-1.05, 1.05]) F.part(x + sx, 0.24, z, 0.14, 0.48, 0.62, INK, 'metal');
  F.part(x, 0.5, z, 2.85, 0.1, 0.7, OAK, 'wood');
}

function furnishGalleryLobby(R) {
  buildFloorAndCeiling(R, { runnerColor: 0x3a4354, runnerTrim: 0x6ec4ff });
  const { X, Z, floors, brand } = R;
  const se = R.frame(7.6, 7.6, 0);
  buildWallScreenFrame(se, 0, 2.35, -2.2, 3.8, 1.75, 'gallery_board', brand?.shortName, INK);
  buildSculpturePedestal(se, -1.8, 0.6, 0);
  buildSculpturePedestal(se, 1.8, 0.6, 1);
  buildMuseumBench(se, 0, 2.35);
  se.station(0, 1.5,
    '[E] Admire the Contemporary Art Collection',
    `🖼️ Kinetic sculptures & luminous paintings shine at ${brand?.name || 'the Art Gallery'}!`,
    { screenRole: 'gallery_board' });

  const ne = R.frame(7.6, -7.8, 2);
  buildSculpturePedestal(ne, 0, -0.6, 2);
  buildMuseumBench(ne, 0, 1.45);

  // Museum Gift / Reception Counter in SW + Sculptures + Visitor WC
  const sw = R.frame(-7.4, Math.min(Z - 3.0, 8.8), 0);
  buildSculpturePedestal(sw, -1.6, 0, 1);
  buildCashierCheckoutCounter(sw, 1.2, 0, { style: 'gallery', baseHex: 0x383e4a, topHex: MILK, accentHex: 0x6ec4ff });
  buildSculpturePedestal(R.frame(-7.4, -Math.min(Z - 3.0, 8.8), 0), 0, 0, 0);
  placeRestroom(R, { withStation: true });
  if (floors === 1) {
    buildSculpturePedestal(R.frame(-7.4, 0, 1), 0, 0, 2);
  }
  for (const sx of SIDES) for (const sz of SIDES) buildPlanter(R, sx * (X - 1.2), sz * (Z - 1.2));
}

function furnishGalleryUpstairs(R) {
  buildFloorAndCeiling(R, { runnerColor: 0x3a4354, runnerTrim: 0x6ec4ff });
  const { X, Z, brand } = R;
  const ne = R.frame(7.6, -Math.min(Z - 3.6, 8.0), 0);
  buildWallScreenFrame(ne, 0, 2.45, -2.0, 3.6, 1.6, 'gallery_board', brand?.shortName, INK);
  buildSculpturePedestal(ne, 0, 0.4, 0);
  ne.station(0, 2.1, '[E] Tour the Floor 2 Sculpture Exhibition', '🎨 Inspiring contemporary art exhibition on Floor 2!', { screenRole: 'gallery_board' });
  buildSculpturePedestal(R.frame(7.6, Math.min(Z - 3.6, 8.0), 2), 0, 0, 1);
  buildMuseumBench(R.frame(-7.4, Math.min(Z - 3.4, 8.4), 0), 0, 0);
  buildStudyDeskSet(R.frame(-7.4, Math.min(Z - 1.5, 11.0), 2), 0, 0, { mode: 'study' });
  buildSculpturePedestal(R.frame(-7.4, -Math.min(Z - 3.0, 8.8), 0), 0, 0, 2);
  placeRestroom(R, { withStation: true });
  for (const sx of SIDES) for (const sz of SIDES) buildPlanter(R, sx * (X - 1.2), sz * (Z - 1.2));
}

/* ============================================================================
 * 20. MEDIA — Media & Broadcast Center (Curved Broadcast Anchor Studio Desk,
 *     TV Studio Cameras on Tripods with Red Tally Lights & ON AIR Wall!)
 * ============================================================================ */

function buildBroadcastCamera(F, x, z) {
  F.block(x, z, 0.85, 0.85, 1.85);
  for (let i = 0; i < 3; i++) {
    const a = i * (Math.PI * 2 / 3);
    F.part(x + Math.cos(a) * 0.2, 0.62, z + Math.sin(a) * 0.2, 0.05, 1.28, 0.05, CHROME, 'metal', a, 0.22);
  }
  F.part(x, 1.42, z, 0.36, 0.32, 0.62, INK, 'metal'); // broadcast camera body
  F.cyl(x, 1.42, z - 0.38, 0.22, 0.28, 0x262e42); // studio telephoto lens facing anchor
  F.glow(x, 1.62, z - 0.26, 0.14, 0.08, 0.06, 0xff2848); // glowing RED ON-AIR tally light!
}

function buildAnchorStudioDesk(F, z) {
  F.block(0, z, 4.6, 1.25, 1.35);
  F.part(0, 0.48, z, 4.5, 0.96, 1.12, 0x222c44, 'metal');
  F.glow(0, 0.52, z + 0.58, 4.2, 0.22, 0.04, 0x48e8ff); // glowing broadcast news ticker band!
  F.glow(0, 0.12, z + 0.58, 4.2, 0.05, 0.04, 0xff4068);
  F.part(0, 1.0, z, 4.6, 0.08, 1.22, 0x8ce8ff, 'glass');
  // Studio broadcast microphones & laptops
  for (const sx of [-1.1, 1.1]) {
    F.part(sx, 1.16, z, 0.48, 0.26, 0.05, CHROME, 'metal', 0, -0.22);
    F.cyl(sx * 0.45, 1.15, z + 0.22, 0.04, 0.24, INK);
    F.orb(sx * 0.45, 1.3, z + 0.22, 0.1, 0.1, 0.1, 0xff4068);
  }
  // Overhead studio lighting truss
  F.part(0, 3.4, z, 5.0, 0.16, 0.16, CHROME, 'metal');
  for (const sx of [-1.6, 0, 1.6]) {
    F.glow(sx, 3.24, z, 0.28, 0.14, 0.22, 0xfff4d8);
  }
}

function furnishMediaLobby(R) {
  buildFloorAndCeiling(R, { runnerColor: 0x232d48, runnerTrim: 0xff4068, neonStrips: true, neonA: 0x48e8ff, neonB: 0xff4068 });
  const { X, Z, floors, brand } = R;
  const se = R.frame(7.6, 7.6, 0);
  buildWallScreenFrame(se, 0, 2.45, -2.3, 4.2, 1.8, 'media_onair', brand?.shortName, 0x1a2236);
  buildAnchorStudioDesk(se, -0.2);
  buildBroadcastCamera(se, -1.6, 2.0);
  buildBroadcastCamera(se, 1.6, 2.0);
  se.station(0, 1.35,
    '[E] Experience the Live Broadcast Studio',
    `📺 Red ON AIR light glows! Live news broadcast underway from ${brand?.name || 'the Broadcast Center'}!`,
    { screenRole: 'media_onair', discoBoost: true });

  // Green-Room Makeup Vanity & Guest Sofa in NE + Broadcast Control/Editing Room in NW + Staff WC
  const ne = R.frame(7.6, -7.8, 0);
  buildGreenRoomVanity(ne, 0, -1.6);
  buildSofaSet(ne, 0.8, -1, 0x3d4f82, 0x222c44);
  buildBroadcastCamera(R.frame(-7.4, Math.min(Z - 3.0, 8.8), 0), 0, 0);
  placeFirst(buildOfficeOrBoardroom, R, [
    [-7.4, -Math.min(Z - 2.2, 10.2), 0],
    [-7.4, Math.min(Z - 2.2, 10.2), 2],
  ], {
    mode: 'conference',
    accentHex: 0xff4068,
    withStation: true,
    stationPrompt: '[E] Direct the Live Editing & Control Room (+15 HP)',
    stationToast: '📺 Live 4K broadcast control room running at peak signal! (+15 HP)',
  });
  placeRestroom(R, { signGlow: 0x48e8ff, withStation: true });
  if (floors === 1) {
    buildAnchorStudioDesk(R.frame(-7.4, 0, 1), 0);
  }
  for (const sx of SIDES) for (const sz of SIDES) buildPlanter(R, sx * (X - 1.2), sz * (Z - 1.2), 0x222c44);
}

function furnishMediaUpstairs(R) {
  buildFloorAndCeiling(R, { runnerColor: 0x232d48, runnerTrim: 0x48e8ff, neonStrips: true, neonA: 0xff4068, neonB: 0x48e8ff });
  const { X, Z, brand } = R;
  const ne = R.frame(7.6, -Math.min(Z - 3.6, 8.0), 0);
  buildWallScreenFrame(ne, 0, 2.45, -2.0, 4.0, 1.7, 'media_onair', brand?.shortName, 0x1a2236);
  buildAnchorStudioDesk(ne, 0.2);
  buildBroadcastCamera(ne, 0, 2.1);
  ne.station(0, 1.6, '[E] Broadcast Floor 2 Talk Show', '🎙️ Floor 2 Talk-Show studio ready to go live!', { screenRole: 'media_onair', discoBoost: true });
  buildSofaSet(R.frame(7.6, Math.min(Z - 3.6, 8.0), 2), 0, 1, 0x3d4f82, 0x222c44);
  // Podcast / Interview Booth in NW + Guest Lounge in SW + 2F WC
  buildPodcastBooth(R.frame(-7.4, -Math.min(Z - 3.0, 8.8), 0), 0, 0);
  buildSofaSet(R.frame(-7.4, Math.min(Z - 3.0, 8.8), 0), 0, 1, 0x3d4f82, 0x222c44);
  placeRestroom(R, { signGlow: 0xff4068, withStation: true });
  for (const sx of SIDES) for (const sz of SIDES) buildPlanter(R, sx * (X - 1.2), sz * (Z - 1.2), 0x222c44);
}

/* ---------- Dispatch Tables ---------- */

const LOBBY_HANDLERS = {
  bakery: furnishBakeryLobby,
  jewelry: furnishJewelryLobby,
  karaoke: furnishKaraokeLobby,
  patisserie: furnishPatisserieLobby,
  cafe: furnishCafeLobby,
  ramen: furnishRamenLobby,
  izakaya: furnishIzakayaLobby,
  florist: furnishFloristLobby,
  arcade: furnishArcadeLobby,
  cinema: furnishCinemaLobby,
  bookstore: furnishBookstoreLobby,
  vinyl: furnishVinylLobby,
  fashion: furnishFashionLobby,
  clinic: furnishClinicLobby,
  bank: furnishBankLobby,
  hotel: furnishHotelLobby,
  tech: furnishTechLobby,
  dojo: furnishDojoLobby,
  gallery: furnishGalleryLobby,
  media: furnishMediaLobby,
};

const UPSTAIRS_HANDLERS = {
  bakery: furnishBakeryUpstairs,
  jewelry: furnishJewelryUpstairs,
  karaoke: furnishKaraokeUpstairs,
  patisserie: furnishPatisserieUpstairs,
  cafe: furnishCafeUpstairs,
  ramen: furnishRamenUpstairs,
  izakaya: furnishIzakayaUpstairs,
  florist: furnishFloristUpstairs,
  arcade: furnishArcadeUpstairs,
  cinema: furnishCinemaUpstairs,
  bookstore: furnishBookstoreUpstairs,
  vinyl: furnishVinylUpstairs,
  fashion: furnishFashionUpstairs,
  clinic: furnishClinicUpstairs,
  bank: furnishBankUpstairs,
  hotel: furnishHotelUpstairs,
  tech: furnishTechUpstairs,
  dojo: furnishDojoUpstairs,
  gallery: furnishGalleryUpstairs,
  media: furnishMediaUpstairs,
};

/* ---------- Export 1 & 2: Ground-Floor & Upstairs Category Furnishers ---------- */

export function furnishCategoryLobby(ctx) {
  const R = createRoomHelper(ctx, false);
  const fn = LOBBY_HANDLERS[R.cat] || furnishCafeLobby;
  fn(R);
  return R.result();
}

export function furnishCategoryUpstairs(ctx) {
  const R = createRoomHelper(ctx, true);
  const fn = UPSTAIRS_HANDLERS[R.cat] || furnishCafeUpstairs;
  fn(R);
  return R.result();
}

/* ============================================================================
 * Export 3: paintShopFeatureCanvas(canvas, brand, role, variantIdx = 0)
 * Headless-safe 512x256 (auto-scaled) vibrant English in-shop display painter
 * ============================================================================ */

const KARAOKE_SONGS = [
  { title: 'AETHER CITY NIGHTS', lyric: '♪ Neon lights blaze bright beneath a starry sky ♪', score: 99 },
  { title: 'STARLIGHT ABOVE THE CLOUDS', lyric: '♪ Soaring past the skyline, reaching for our dreams ♪', score: 100 },
  { title: 'SAKURA BLOSSOM DREAM', lyric: '♪ Petals drift and shimmer down the twilight street ♪', score: 98 },
  { title: 'FLAME OF THE SKY DRAGON', lyric: '♪ Never stepping back, our hearts burn bold and true ♪', score: 100 },
  { title: 'MIDNIGHT AVENUE MELODY', lyric: '♪ Dancing to the rhythm of the city that never sleeps ♪', score: 99 },
];

export function paintShopFeatureCanvas(canvas, brand, role, variantIdx = 0) {
  if (!canvas || typeof canvas.getContext !== 'function') return;
  const g = canvas.getContext('2d');
  if (!g) return;

  const W = canvas.width || 512;
  const H = canvas.height || 256;
  const v = ((variantIdx | 0) % 5 + 5) % 5;
  const shortName = (brand?.shortName || brand?.name || 'AETHER').toUpperCase();
  const accentCss = hexCss(brand?.accentHex, '#ffd26a');

  g.save();
  g.scale(W / 512, H / 256);

  const bgGrad = (c0, c1) => {
    const gr = g.createLinearGradient(0, 0, 512, 256);
    gr.addColorStop(0, c0);
    gr.addColorStop(1, c1);
    g.fillStyle = gr;
    g.fillRect(0, 0, 512, 256);
  };

  const border = (col, lw = 5) => {
    g.strokeStyle = col;
    g.lineWidth = lw;
    g.strokeRect(8, 8, 496, 240);
  };

  if (role === 'karaoke_tv') {
    const song = KARAOKE_SONGS[v];
    bgGrad('#1b0738', '#4a0c68');
    // Spotlight glow arcs
    const rad = g.createRadialGradient(256, 118, 12, 256, 118, 220);
    rad.addColorStop(0, 'rgba(255, 64, 210, 0.36)');
    rad.addColorStop(0.55, 'rgba(44, 242, 255, 0.18)');
    rad.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = rad;
    g.fillRect(0, 0, 512, 256);
    border('#ff48d8', 6);

    // Top karaoke header bar
    g.fillStyle = 'rgba(12, 8, 32, 0.72)';
    g.fillRect(14, 14, 484, 38);
    g.textAlign = 'left';
    g.textBaseline = 'middle';
    g.fillStyle = '#4ef8ff';
    g.font = '900 18px "Segoe UI", sans-serif';
    g.fillText(`♪ KARAOKE VIP · ${shortName} ♪`, 24, 33, 330);

    // Score badge
    g.fillStyle = '#ffd84a';
    g.fillRect(366, 19, 124, 28);
    g.fillStyle = '#1b0738';
    g.textAlign = 'center';
    g.font = '900 16px "Segoe UI", sans-serif';
    g.fillText(`★ ${song.score} PTS ★`, 428, 33);

    // Song title
    g.fillStyle = '#fff5ff';
    g.font = '900 32px "Segoe UI", sans-serif';
    g.fillText(song.title, 256, 94, 468);

    // Highlighted karaoke lyrics line
    g.fillStyle = 'rgba(14, 6, 36, 0.68)';
    g.fillRect(22, 124, 468, 48);
    g.strokeStyle = '#4ef8ff';
    g.lineWidth = 2;
    g.strokeRect(22, 124, 468, 48);
    g.fillStyle = '#6cf8ff';
    g.font = 'bold 21px "Segoe UI", sans-serif';
    g.fillText(song.lyric, 256, 148, 452);

    // Vibrant animated-style neon equalizer bars along bottom
    const eqCols = ['#ff38c8', '#4ef8ff', '#ffd84a', '#9c52ff', '#52ff98'];
    for (let i = 0; i < 24; i++) {
      const hBar = 14 + (((i * 19 + v * 17) % 9) + 1) * 5.2;
      g.fillStyle = eqCols[(i + v) % eqCols.length];
      g.fillRect(24 + i * 19.5, 240 - hBar, 13, hBar);
    }
  } else if (role === 'bakery_menu') {
    bgGrad('#2a1d17', '#3d281e');
    border('#f2c063', 6);
    g.strokeStyle = 'rgba(255, 232, 180, 0.35)';
    g.lineWidth = 2;
    g.strokeRect(16, 16, 480, 224);

    // Croissant badge icon on left
    g.fillStyle = '#f2a842';
    g.beginPath(); g.arc(54, 48, 20, Math.PI * 0.9, Math.PI * 2.1); g.fill();
    g.fillStyle = '#ffd57a';
    g.beginPath(); g.arc(54, 46, 11, 0, Math.PI * 2); g.fill();

    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillStyle = '#ffd97d';
    g.font = '900 28px "Segoe UI", sans-serif';
    g.fillText('FRESH FROM THE OVEN', 274, 44, 390);
    g.fillStyle = '#f5e4c8';
    g.font = 'bold 14px "Segoe UI", sans-serif';
    g.fillText(`${shortName} · FRENCH BUTTER BAKED HOURLY`, 274, 68, 390);

    const menus = [
      ['French Croissant · 35G', 'Warm Baguette · 25G', 'Braided Brioche · 48G', 'Strawberry Cake · 180G'],
      ['Artisan Sourdough · 55G', 'Honey Brioche · 42G', 'Garlic Butter Loaf · 38G', 'Baked Egg Tart · 28G'],
    ][v % 2];
    g.textAlign = 'left';
    g.font = 'bold 20px "Segoe UI", sans-serif';
    menus.forEach((line, idx) => {
      const col = idx % 2, row = Math.floor(idx / 2);
      const x = 32 + col * 234, y = 122 + row * 56;
      g.fillStyle = 'rgba(255, 212, 128, 0.14)';
      g.fillRect(x - 6, y - 20, 222, 40);
      g.fillStyle = '#fff5e0';
      g.fillText('• ' + line, x + 2, y, 212);
    });
  } else if (role === 'jewelry_showcase') {
    bgGrad('#10131e', '#1c2036');
    border('#ecc464', 5);
    g.strokeStyle = 'rgba(236, 196, 100, 0.35)';
    g.lineWidth = 1.5;
    g.strokeRect(18, 18, 476, 220);

    // Sparkling diamond vector icon
    g.save();
    g.translate(64, 58);
    g.fillStyle = '#9ef7ff';
    g.beginPath();
    g.moveTo(-22, -6); g.lineTo(-12, -20); g.lineTo(12, -20); g.lineTo(22, -6); g.lineTo(0, 22);
    g.closePath(); g.fill();
    g.strokeStyle = '#ffffff'; g.lineWidth = 2; g.stroke();
    g.restore();

    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillStyle = '#f5d47a';
    g.font = '900 28px "Segoe UI", sans-serif';
    g.fillText('FINE JEWELRY COLLECTION', 274, 48, 380);
    g.fillStyle = '#a8f4ff';
    g.font = 'bold 15px "Segoe UI", sans-serif';
    g.fillText(`${shortName} · 24K ARTISAN CRAFT`, 274, 76, 380);

    const lines = [
      ['24K Diamond Solitaire Ring', 'Royal Ruby Pendant Necklace', 'Emerald Sovereign Crown'],
      ['Imperial Bridal Jewelry Set', 'Starlight Sapphire Earrings', 'Solid Gold Chronometer'],
    ][v % 2];
    lines.forEach((item, idx) => {
      const y = 124 + idx * 38;
      g.fillStyle = 'rgba(236, 196, 100, 0.14)';
      g.fillRect(46, y - 15, 420, 30);
      g.fillStyle = '#fff5df';
      g.font = 'bold 20px "Segoe UI", sans-serif';
      g.fillText(`✦  ${item}  ✦`, 256, y, 404);
    });
  } else if (role === 'cinema_screen') {
    bgGrad('#120c26', '#2c1238');
    border('#ffd24c', 6);
    const films = [
      'LEGEND OF AETHER',
      'GALAXY EXPRESS',
      'STARLIGHT CHRONICLES',
      'BLADE OF THE SKIES',
      'CITY OF SUMMER',
    ];
    // Dramatic skyline glow
    const sun = g.createRadialGradient(256, 148, 10, 256, 148, 120);
    sun.addColorStop(0, 'rgba(255, 210, 82, 0.72)');
    sun.addColorStop(0.5, 'rgba(255, 82, 168, 0.35)');
    sun.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = sun;
    g.fillRect(14, 14, 484, 228);

    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillStyle = '#ffd24c';
    g.font = '900 20px "Segoe UI", sans-serif';
    g.fillText(`★ NOW SHOWING IMAX · ${shortName} ★`, 256, 46, 460);
    g.fillStyle = '#ffffff';
    g.font = '900 36px "Segoe UI", sans-serif';
    g.fillText(films[v], 256, 128, 468);
    g.fillStyle = '#ff9ed2';
    g.font = 'bold 18px "Segoe UI", sans-serif';
    g.fillText('4K DOLBY ATMOS SCREENING · IMAX HALL 01', 256, 206, 460);
  } else if (role === 'arcade_screen') {
    bgGrad('#120a30', '#1c1854');
    border('#38f2ff', 6);
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillStyle = '#ff4fd8';
    g.font = '900 26px "Segoe UI", sans-serif';
    g.fillText(`🕹️ ${shortName} ARCADE`, 256, 46, 460);
    g.fillStyle = '#ffd84a';
    g.font = '900 34px "Segoe UI", sans-serif';
    g.fillText(`HIGH SCORE ${(999990 - v * 12340).toLocaleString()}`, 256, 118, 460);
    g.fillStyle = '#4ef8ff';
    g.font = '900 24px "Segoe UI", sans-serif';
    g.fillText('▶  PRESS START · PLAY NOW  ◀', 256, 194, 460);
  } else if (role === 'clinic_xray') {
    bgGrad('#081e2c', '#0e364a');
    border('#38e8bc', 5);
    g.textAlign = 'left';
    g.textBaseline = 'middle';
    g.fillStyle = '#52f8d4';
    g.font = '900 22px "Segoe UI", sans-serif';
    g.fillText(`✚ MEDICAL DIAGNOSTICS · ${shortName}`, 24, 38, 460);
    // ECG heartbeat waveform
    g.strokeStyle = '#38ffbe';
    g.lineWidth = 3.5;
    g.beginPath();
    for (let x = 24; x <= 488; x += 6) {
      const ph = ((x + v * 30) % 96) / 96;
      const dy = ph > 0.42 && ph < 0.48 ? -42 : (ph >= 0.48 && ph < 0.54 ? 26 : Math.sin(x * 0.08) * 4);
      if (x === 24) g.moveTo(x, 128 + dy); else g.lineTo(x, 128 + dy);
    }
    g.stroke();
    g.fillStyle = '#b8f8ff';
    g.font = 'bold 22px "Segoe UI", sans-serif';
    g.fillText(`HEART RATE: ${70 + v * 2} BPM  |  SPO2: 99%  |  STABLE`, 24, 212, 464);
  } else if (role === 'tech_holo') {
    bgGrad('#091628', '#102846');
    border('#4af2ff', 5);
    g.strokeStyle = 'rgba(74, 242, 255, 0.22)';
    g.lineWidth = 1;
    for (let x = 32; x < 512; x += 32) { g.beginPath(); g.moveTo(x, 16); g.lineTo(x, 240); g.stroke(); }
    for (let y = 32; y < 256; y += 32) { g.beginPath(); g.moveTo(16, y); g.lineTo(496, y); g.stroke(); }
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillStyle = '#4af2ff';
    g.font = '900 24px "Segoe UI", sans-serif';
    g.fillText(`AETHER AI CORE · ${shortName}`, 256, 46, 460);
    g.fillStyle = '#ffffff';
    g.font = '900 32px "Segoe UI", sans-serif';
    g.fillText(`QUANTUM NODE 0${v + 1} · ONLINE`, 256, 126, 460);
    g.fillStyle = '#4effcc';
    g.font = 'bold 20px "Segoe UI", sans-serif';
    g.fillText('EFFICIENCY: 99.8% · ROBOTICS ONLINE', 256, 198, 460);
  } else if (role === 'bank_rates') {
    bgGrad('#151e28', '#222f3e');
    border('#f0c75e', 5);
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillStyle = '#f5d26a';
    g.font = '900 24px "Segoe UI", sans-serif';
    g.fillText(`GOLD EXCHANGE RATES · ${shortName}`, 256, 44, 460);
    const rows = [
      `Aether 9999 Gold : ${84 + v},500G / Oz`,
      `Diamond Reserve : +${(2.4 + v * 0.3).toFixed(1)}% ▲`,
      `Savings Yield : 7.8% / Year`,
    ];
    g.textAlign = 'left';
    g.font = 'bold 21px "Segoe UI", sans-serif';
    rows.forEach((r, i) => {
      g.fillStyle = i === 1 ? '#58f2b0' : '#fff4da';
      g.fillText('◆  ' + r, 40, 108 + i * 44, 432);
    });
  } else if (role === 'media_onair') {
    bgGrad('#12182b', '#281434');
    border('#ff3858', 6);
    g.fillStyle = '#ff2848';
    g.fillRect(32, 26, 168, 42);
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillStyle = '#ffffff';
    g.font = '900 22px "Segoe UI", sans-serif';
    g.fillText('● ON AIR', 116, 47);
    g.fillStyle = '#4ef8ff';
    g.font = '900 24px "Segoe UI", sans-serif';
    g.fillText(`${shortName} LIVE`, 348, 47, 260);
    g.fillStyle = '#ffffff';
    g.font = '900 30px "Segoe UI", sans-serif';
    g.fillText('AETHER LIVE NEWS 24/7', 256, 134, 468);
    g.fillStyle = '#ffd24c';
    g.font = 'bold 19px "Segoe UI", sans-serif';
    g.fillText(`STUDIO 0${v + 1} · CITYWIDE LIVE BROADCAST`, 256, 202, 468);
  } else if (role === 'hotel_suite_tv') {
    bgGrad('#12162e', '#321c3c');
    border('#f2c864', 5);
    g.strokeStyle = 'rgba(242, 200, 100, 0.35)';
    g.lineWidth = 1.5;
    g.strokeRect(18, 18, 476, 220);

    // Warm golden ambient glow
    const glow = g.createRadialGradient(256, 120, 12, 256, 120, 210);
    glow.addColorStop(0, 'rgba(247, 212, 120, 0.22)');
    glow.addColorStop(1, 'rgba(0, 0, 0, 0)');
    g.fillStyle = glow;
    g.fillRect(14, 14, 484, 228);

    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillStyle = '#ffd86b';
    g.font = '900 18px "Segoe UI", sans-serif';
    g.fillText(`★★★★★  ${shortName}  ★★★★★`, 256, 44, 460);

    g.fillStyle = '#fff9ec';
    g.font = '900 34px "Segoe UI", sans-serif';
    g.fillText('WELCOME, DISTINGUISHED GUEST', 256, 102, 468);

    g.fillStyle = 'rgba(242, 200, 100, 0.16)';
    g.fillRect(34, 134, 444, 42);
    g.fillStyle = '#ffe599';
    g.font = 'bold 19px "Segoe UI", sans-serif';
    g.fillText('LUXURY SUITE · 22°C AETHER METROPOLIS', 256, 155, 432);

    g.fillStyle = '#b8e8ff';
    g.font = 'bold 15px "Segoe UI", sans-serif';
    g.fillText('10GBPS WI-FI  ·  24/7 ROOM SERVICE  ·  SKY LOUNGE', 256, 208, 456);
  } else if (role === 'esports_board') {
    bgGrad('#0f0a2b', '#260d48');
    border('#38f2ff', 6);
    g.strokeStyle = 'rgba(255, 79, 216, 0.45)';
    g.lineWidth = 2;
    g.strokeRect(16, 16, 480, 224);

    // Top LIVE pill + Tournament title
    g.fillStyle = '#ff2854';
    g.fillRect(26, 24, 90, 32);
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillStyle = '#ffffff';
    g.font = '900 17px "Segoe UI", sans-serif';
    g.fillText('● LIVE', 71, 40);

    g.fillStyle = '#4ef8ff';
    g.font = '900 22px "Segoe UI", sans-serif';
    g.fillText('AETHER ESPORTS FINALS', 306, 40, 340);

    // Center glowing scoreboard
    g.fillStyle = 'rgba(12, 8, 34, 0.78)';
    g.fillRect(24, 82, 464, 88);
    g.strokeStyle = '#ff4fd8';
    g.lineWidth = 2.5;
    g.strokeRect(24, 82, 464, 88);

    const scoreA = 2 + (v % 2);
    const scoreB = 1 + ((v + 1) % 2);
    g.fillStyle = '#4ef8ff';
    g.font = '900 24px "Segoe UI", sans-serif';
    g.fillText('TEAM AETHER', 120, 126, 165);
    g.fillStyle = '#ffd84a';
    g.font = '900 40px "Segoe UI", sans-serif';
    g.fillText(`${scoreA} - ${scoreB}`, 256, 126, 110);
    g.fillStyle = '#ff6ad8';
    g.font = '900 24px "Segoe UI", sans-serif';
    g.fillText('TEAM NOVA', 392, 126, 165);

    g.fillStyle = '#d4f6ff';
    g.font = 'bold 16px "Segoe UI", sans-serif';
    g.fillText(`ARENA ${shortName} · AETHER METROPOLIS FINALS`, 256, 208, 460);
  } else if (role === 'dojo_scroll') {
    bgGrad('#f4ebd4', '#e5d5b0');
    border('#6b2822', 8);
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillStyle = '#1e1816';
    g.font = '900 44px "Segoe UI", sans-serif';
    g.fillText('WAY OF THE SWORD', 256, 86, 440);
    g.fillStyle = '#5c221c';
    g.font = '900 34px "Segoe UI", sans-serif';
    g.fillText('STILL MIND · IRON WILL', 256, 152, 440);
    // Traditional red hanko seal stamp
    g.fillStyle = '#c82824';
    g.fillRect(398, 174, 58, 58);
    g.fillStyle = '#fff5e0';
    g.font = 'bold 22px "Segoe UI", sans-serif';
    g.fillText('道場', 427, 203);
    g.fillStyle = '#3b2a22';
    g.font = 'bold 16px "Segoe UI", sans-serif';
    g.fillText(shortName, 210, 212, 300);
  } else {
    // Rich tailored menus & boutique boards for ramen, cafe, patisserie, izakaya, florist, vinyl, bookstore, fashion, hotel, gallery
    const presets = {
      ramen_menu:      ['#2b1614', '#4a1d18', '#ff6236', 'RAMEN HOUSE MENU', ['Signature Tonkotsu · 75G', 'Spicy Fire Dragon Ramen · 82G', 'Pan-Seared Gyoza · 45G']],
      cafe_menu:       ['#261914', '#3d281f', '#ffb86c', 'CRAFT ROASTERY MENU', ['Artisan Espresso · 45G', 'Highland Pour-Over · 55G', 'Spiced Orange Cold Brew · 52G']],
      patisserie_menu: ['#382230', '#4f2c40', '#ff9ec8', 'PATISSERIE & TEA MENU', ['French Strawberry Cake · 85G', 'Assorted Macaron Box · 120G', 'Jasmine Cream Milk Tea · 55G']],
      izakaya_menu:    ['#21181a', '#3a2220', '#ff9a3c', 'IZAKAYA & FRESH SUSHI', ['Salmon Sashimi Platter · 165G', 'Charcoal Yakitori Skewers · 28G', 'Curated Warm Sake Selection']],
      florist_board:   ['#183024', '#264a36', '#72f0a8', 'ARTISAN FLORAL GARDEN', ['Velvet Roses · Sunflowers', 'Cherry Blossoms · Orchids', 'Bespoke Bouquet Arrangements']],
      vinyl_board:     ['#1b162c', '#2f224a', '#c288ff', 'HI-FI VINYL CATALOG', ['Tokyo City Pop 1984 · LP', 'Midnight Jazz Quartet · LP', 'Complimentary Analog Booth']],
      bookstore_board: ['#1b2a30', '#2b4048', '#f2be66', 'NEW BOOKS & MANGA', ['This Week Top Manga Picks', 'Exclusive Light Novels & Artbooks', 'Free Floor 2 Reading Lounge']],
      fashion_board:   ['#1e1b24', '#332c3c', '#f2cf7e', 'NEW SEASON COLLECTION', ['Spring · Summer Haute Couture', 'Bespoke Tailored Designs', 'Floor 2 Runway & VIP Styling']],
      hotel_board:     ['#1a1a2e', '#2a284a', '#f7d478', '5-STAR GRAND HOTEL', ['24/7 Check-In · VIP Concierge', 'Luxury Guest Suites on Floor 2', 'Rooftop Observatory Sky Lounge']],
      gallery_board:   ['#1b202b', '#2d3648', '#7ac8ff', 'ART EXHIBITION', ['Contemporary Light Sculptures', 'Aether Oil Paintings & Prints', 'Open Admission · 2 Floors']],
    };
    const [c0, c1, bCol, heading, items] = presets[role] || ['#182032', '#26344e', accentCss, shortName, ['Welcome, Guests', 'Aether Signature Experience', 'Open Daily for Visitors']];
    bgGrad(c0, c1);
    border(bCol, 5);
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillStyle = bCol;
    g.font = '900 25px "Segoe UI", sans-serif';
    g.fillText(heading, 256, 44, 468);
    g.fillStyle = 'rgba(255,255,255,0.78)';
    g.font = 'bold 14px "Segoe UI", sans-serif';
    g.fillText(`${shortName} · AETHER METROPOLIS`, 256, 72, 460);
    g.font = 'bold 20px "Segoe UI", sans-serif';
    items.forEach((line, i) => {
      const y = 122 + i * 42;
      g.fillStyle = 'rgba(255,255,255,0.1)';
      g.fillRect(36, y - 16, 440, 32);
      g.fillStyle = '#fff8eb';
      g.fillText('✦  ' + line, 256, y, 420);
    });
  }

  g.restore();
}
