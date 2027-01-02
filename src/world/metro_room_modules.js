// Aether Metropolis — Reusable Partitioned 3D Room Modules & 20-Category Top Sky Floors
// Shared by metro_shop_interiors.js (1F / 2F) and metro_storeys.js (Top Sky Floor N).
// Every room module validates bounds, corridor/stair/lift clearances, and inter-room
// collisions via canPlaceRoom() BEFORE emitting any geometry or solid() collision boxes.

const PORCELAIN = 0xf7fafc;
const PORCELAIN_TRIM = 0xe3ecf2;
const CERAMIC_TILE = 0xecf4f7;
const CERAMIC_GROUT = 0xc7dbe3;
const MARBLE = 0xf4f0e8;
const MARBLE_DARK = 0xd7cfc2;
const AQUA = 0x5be9f5;
const GLASS_SHOWER = 0xa8e7f4;
const CHROME = 0xd6e0ea;
const STAINLESS = 0xc5cfd9;
const STEEL = 0x7b8998;
const BRASS = 0xd9a85c;
const GOLD = 0xf2c864;
const WALNUT = 0x5d3926;
const OAK = 0xb57b4a;
const MAHOGANY = 0x4b241b;
const INK = 0x1b2232;
const LINEN = 0xfbf6ec;
const WARM_LIGHT = 0xffe4b0;
const CYAN_GLOW = 0x52f2ff;
const NEON_PINK = 0xff52c8;
const TEAL_MED = 0x2f8f8d;
const MINT_MED = 0x56efc4;

const VALID_STYLES = new Set([
  'matte', 'wood', 'stone', 'fabric', 'metal', 'glass', 'glow',
  'leaf', 'cushion', 'round', 'orb', 'ring',
]);

/* ============================================================================
 * 1. Core Spatial Guards, Adapters & Quarter-Turn Local Frame
 * ============================================================================ */

function normTurn(turn) {
  return (((turn | 0) % 4) + 4) % 4;
}

function overlaps2D(ax0, ax1, az0, az1, bx0, bx1, bz0, bz1) {
  return ax0 < bx1 && ax1 > bx0 && az0 < bz1 && az1 > bz0;
}

function resolveCat(R) {
  const raw = R?.cat || R?.brand?.category || R?.brand?.propKit;
  if (typeof raw === 'string' && raw.length > 0) return raw.toLowerCase();
  const fallbacks = ['cafe', 'bookstore', 'hotel', 'gallery'];
  const t = Number.isFinite(R?.theme) ? (R.theme | 0) : 0;
  return fallbacks[((t % 4) + 4) % 4];
}

function getFloorExtents(R) {
  const X = Number.isFinite(R?.X) ? R.X : (Number.isFinite(R?.w) ? R.w / 2 - 0.8 : 12);
  const Z = Number.isFinite(R?.Z) ? R.Z : (Number.isFinite(R?.d) ? R.d / 2 - 1.2 : 12);
  return { X, Z };
}

function isBoxInBoundsAndClear(R, minX, maxX, minZ, maxZ, checkPlaced = true) {
  if (!R || !Number.isFinite(minX) || !Number.isFinite(maxX) || !Number.isFinite(minZ) || !Number.isFinite(maxZ)) {
    return false;
  }
  if (maxX <= minX || maxZ <= minZ) return false;

  if (R.skyBounds) {
    const { xMin, xMax, zMin, zMax, wrapLift } = R.skyBounds;
    if (!Number.isFinite(xMin) || !Number.isFinite(xMax) || !Number.isFinite(zMin) || !Number.isFinite(zMax)) {
      return false;
    }
    if (minX < xMin + 0.35 || maxX > xMax - 0.35 || minZ < zMin + 0.35 || maxZ > zMax - 0.35) {
      return false;
    }
    // Keep Sky Floor lift landing approach 100% open & walkable
    if (overlaps2D(minX, maxX, minZ, maxZ, 1.9, 4.6, -2.35, 2.35)) return false;
    // Keep lift core 100% clear when Sky Floor wraps around lift
    if (wrapLift && overlaps2D(minX, maxX, minZ, maxZ, 4.15, 9.05, -2.35, 2.35)) return false;
  } else {
    const { X, Z } = getFloorExtents(R);
    if (minX < -X + 0.15 || maxX > X - 0.15 || minZ < -Z + 0.15 || maxZ > Z - 0.15) {
      return false;
    }
    // Central doorway corridor [-2.75, +2.75] must stay 100% open
    if (minX < 2.75 && maxX > -2.75) return false;
    // Staircase and lift cores when hasCore is active
    if (R.hasCore) {
      if (overlaps2D(minX, maxX, minZ, maxZ, -8.65, -4.05, -5.3, 5.3)) return false;
      if (overlaps2D(minX, maxX, minZ, maxZ, 3.75, 9.05, -2.65, 2.65)) return false;
    }
  }

  if (checkPlaced && Array.isArray(R._placed)) {
    for (let i = 0; i < R._placed.length; i++) {
      const p = R._placed[i];
      if (p && overlaps2D(minX, maxX, minZ, maxZ, p.minX, p.maxX, p.minZ, p.maxZ)) {
        return false;
      }
    }
  }
  return true;
}

export function canPlaceRoom(R, cx, cz, rw, rd, turn = 0) {
  if (!R || !Number.isFinite(cx) || !Number.isFinite(cz) || !Number.isFinite(rw) || !Number.isFinite(rd)) {
    return false;
  }
  if (rw <= 0.1 || rd <= 0.1) return false;
  const t = normTurn(turn);
  const hx = (t % 2 ? rd : rw) / 2;
  const hz = (t % 2 ? rw : rd) / 2;
  return isBoxInBoundsAndClear(R, cx - hx, cx + hx, cz - hz, cz + hz, true);
}

function claimRoom(R, cx, cz, rw, rd, turn = 0) {
  if (!canPlaceRoom(R, cx, cz, rw, rd, turn)) return false;
  const t = normTurn(turn);
  const hx = (t % 2 ? rd : rw) / 2;
  const hz = (t % 2 ? rw : rd) / 2;
  if (!Array.isArray(R._placed)) R._placed = [];
  R._placed.push({ minX: cx - hx, maxX: cx + hx, minZ: cz - hz, maxZ: cz + hz });
  return true;
}

function emitBox(R, x, y, z, sx, sy, sz, color, style = 'matte', yaw = 0, pitch = 0) {
  if (!R || typeof R.b !== 'function') return;
  if (!Number.isFinite(x) || !Number.isFinite(y) || !Number.isFinite(z)) return;
  if (!Number.isFinite(sx) || !Number.isFinite(sy) || !Number.isFinite(sz)) return;
  if (sx <= 0.005 || sy <= 0.005 || sz <= 0.005) return;
  const safeStyle = VALID_STYLES.has(style) ? style : 'matte';
  R.b(x, y, z, sx, sy, sz, color, safeStyle, Number.isFinite(yaw) ? yaw : 0, Number.isFinite(pitch) ? pitch : 0);
}

function emitSolid(R, x, z, sx, sz, top = 3.2) {
  if (!R) return false;
  const fn = typeof R.solid === 'function' ? R.solid : (typeof R.s === 'function' ? R.s : null);
  if (!fn) return false;
  if (!Number.isFinite(x) || !Number.isFinite(z) || !Number.isFinite(sx) || !Number.isFinite(sz)) return false;
  if (sx <= 0.02 || sz <= 0.02) return false;
  const minX = x - sx / 2, maxX = x + sx / 2;
  const minZ = z - sz / 2, maxZ = z + sz / 2;
  // Always guard protected zones so no solid() can ever block corridors/stairs/lifts
  if (!isBoxInBoundsAndClear(R, minX, maxX, minZ, maxZ, false)) return false;
  fn(x, z, sx, sz, Number.isFinite(top) ? top : 3.2);
  return true;
}

function emitScreen(R, spec) {
  if (!R || typeof R.addScreen !== 'function' || !spec) return;
  const { x, y, z, w, h, yaw = 0, role = 'hotel_board', title } = spec;
  if (!Number.isFinite(x) || !Number.isFinite(y) || !Number.isFinite(z) || !Number.isFinite(w) || !Number.isFinite(h)) return;
  const safeTitle = title || R.brand?.shortName || resolveCat(R).toUpperCase();
  if (R.addScreen.length <= 1) {
    R.addScreen({ x, y, z, w, h, yaw, role, title: safeTitle });
  } else {
    R.addScreen(x, y, z, w, h, yaw, role, safeTitle);
  }
}

function emitStation(R, spec) {
  if (!R || typeof R.addStation !== 'function' || !spec) return;
  const { x, z, y = 0, prompt, toast, heal, screenRole, discoBoost } = spec;
  if (!Number.isFinite(x) || !Number.isFinite(z) || !prompt) return;
  const payload = {
    x,
    z,
    y: Number.isFinite(y) ? y : 0,
    prompt,
    toast: toast || prompt,
    ...(spec.rest ? { rest: spec.rest } : {}),
    ...(heal ? { heal } : {}),
    ...(screenRole ? { screenRole } : {}),
    ...(discoBoost ? { discoBoost: true } : {}),
  };
  if (R.addStation.length <= 1) {
    R.addStation(payload);
  } else {
    R.addStation(x, z, prompt, payload.toast, {
      ...(spec.rest ? { rest: spec.rest } : {}),
      ...(heal ? { heal } : {}),
      ...(screenRole ? { screenRole } : {}),
      ...(discoBoost ? { discoBoost: true } : {}),
    });
  }
}

function emitDisco(R, spec) {
  if (!R || typeof R.addDisco !== 'function' || !spec) return;
  const { x, y, z, color } = spec;
  if (!Number.isFinite(x) || !Number.isFinite(y) || !Number.isFinite(z)) return;
  const hex = Number.isFinite(color) ? color : (R.accent || CYAN_GLOW);
  if (R.addDisco.length <= 1) {
    R.addDisco({ x, y, z, color: hex });
  } else {
    R.addDisco(x, y, z, hex);
  }
}

function roomWallHeight(R, desired = 3.02) {
  const ceil = Number.isFinite(R?.h) ? R.h : 3.55;
  return Math.max(2.65, Math.min(desired, ceil - 0.32));
}

function localRoom(R, cx, cz, turn = 0) {
  const t = normTurn(turn);
  const yaw = t * Math.PI / 2;
  const c = Math.round(Math.cos(yaw));
  const sn = Math.round(Math.sin(yaw));
  const wx = (x, z) => cx + c * x + sn * z;
  const wz = (x, z) => cz + c * z - sn * x;

  const L = {
    cx, cz, turn: t, yaw, wx, wz,
    b(x, y, z, sx, sy, sz, color, style = 'matte', tilt = 0, pitch = 0) {
      emitBox(R, wx(x, z), y, wz(x, z), sx, sy, sz, color, style, yaw + tilt, pitch);
    },
    cyl(x, y, z, dia, height, color) {
      emitBox(R, wx(x, z), y, wz(x, z), dia, height, dia, color, 'round', yaw, 0);
    },
    orb(x, y, z, sx, sy, sz, color, tilt = 0) {
      emitBox(R, wx(x, z), y, wz(x, z), sx, sy, sz, color, 'orb', yaw + tilt, 0);
    },
    glow(x, y, z, sx, sy, sz, color = WARM_LIGHT, tilt = 0) {
      emitBox(R, wx(x, z), y, wz(x, z), sx, sy, sz, color, 'glow', yaw + tilt, 0);
    },
    ring(x, y, z, dia, thick, color) {
      emitBox(R, wx(x, z), y, wz(x, z), dia, thick, dia, color, 'ring', yaw, 0);
    },
    solid(x, z, sx, sz, top = 3.2) {
      return emitSolid(R, wx(x, z), wz(x, z), sn ? sz : sx, sn ? sx : sz, top);
    },
    screen(x, y, z, w, h, role, title, localYaw = 0) {
      emitScreen(R, { x: wx(x, z), y, z: wz(x, z), w, h, yaw: yaw + localYaw, role, title });
    },
    station(x, z, spec) {
      emitStation(R, { ...spec, x: wx(x, z), z: wz(x, z) });
    },
    disco(x, y, z, color) {
      emitDisco(R, { x: wx(x, z), y, z: wz(x, z), color });
    },
    // Architectural partition wall with baseboard, top rail, and synchronized solid()
    wall(x, z, sx, sz, wallH, wallCol, trimCol, opts = {}) {
      const style = opts.style || 'matte';
      L.b(x, wallH / 2, z, sx, wallH, sz, wallCol, style);
      if (opts.tiledBottom) {
        const th = Math.min(1.25, wallH * 0.45);
        L.b(x, th / 2, z, sx + 0.014, th, sz + 0.014, opts.tiledBottom, 'stone');
        L.b(x, th + 0.025, z, sx + 0.024, 0.04, sz + 0.024, trimCol, 'metal');
      } else {
        L.b(x, 0.07, z, sx + 0.02, 0.14, sz + 0.02, trimCol, 'wood');
      }
      L.b(x, wallH - 0.04, z, sx + 0.03, 0.08, sz + 0.03, trimCol, 'metal');
      if (opts.withSolid !== false) {
        L.solid(x, z, sx, sz, wallH);
      }
    },
    // Front (+z) partition wall with open walk-in doorway, overhead lintel & glowing sign bar
    frontPortal(rw, rd, doorW, wallH, wallCol, trimCol, opts = {}) {
      const wallT = opts.wallT || 0.14;
      const zF = rd / 2 - wallT / 2;
      const doorX = Number.isFinite(opts.doorX) ? opts.doorX : 0;
      const doorH = Math.min(2.42, wallH - 0.34);
      const xMin = -rw / 2, xMax = rw / 2;
      const dLeft = Math.max(xMin + 0.16, doorX - doorW / 2);
      const dRight = Math.min(xMax - 0.16, doorX + doorW / 2);
      const leftLen = dLeft - xMin;
      const rightLen = xMax - dRight;

      if (leftLen > 0.12) {
        L.wall(xMin + leftLen / 2, zF, leftLen, wallT, wallH, wallCol, trimCol, { tiledBottom: opts.tiledBottom });
      }
      if (rightLen > 0.12) {
        L.wall(dRight + rightLen / 2, zF, rightLen, wallT, wallH, wallCol, trimCol, { tiledBottom: opts.tiledBottom });
      }
      // Door jambs
      L.b(dLeft, doorH / 2, zF, 0.08, doorH, wallT + 0.05, trimCol, 'metal');
      L.b(dRight, doorH / 2, zF, 0.08, doorH, wallT + 0.05, trimCol, 'metal');
      // Overhead transom lintel (walk-through headroom >= 2.35m, no solid!)
      const transomH = Math.max(0.24, wallH - doorH);
      const actualDoorW = dRight - dLeft;
      L.b((dLeft + dRight) / 2, doorH + transomH / 2, zF, actualDoorW + 0.12, transomH, wallT, wallCol, 'matte');
      L.b((dLeft + dRight) / 2, doorH + 0.03, zF, actualDoorW + 0.14, 0.06, wallT + 0.05, trimCol, 'metal');
      L.b((dLeft + dRight) / 2, wallH - 0.04, zF, actualDoorW + 0.14, 0.08, wallT + 0.04, trimCol, 'metal');

      // Glowing sign bar on outer face of lintel
      if (opts.signGlow) {
        const signW = Math.min(actualDoorW * 0.72, opts.signW || 0.92);
        const signY = doorH + transomH * 0.54;
        const signZ = zF + wallT / 2 + 0.03;
        L.b((dLeft + dRight) / 2, signY, signZ, signW + 0.12, 0.22, 0.04, INK, 'metal');
        L.glow((dLeft + dRight) / 2, signY, signZ + 0.025, signW, 0.08, 0.025, opts.signGlow);
        // Subtle glowing accent pips flanking the sign bar
        L.glow((dLeft + dRight) / 2 - signW / 2 - 0.03, signY, signZ + 0.025, 0.035, 0.14, 0.025, GOLD);
        L.glow((dLeft + dRight) / 2 + signW / 2 + 0.03, signY, signZ + 0.025, 0.035, 0.14, 0.025, GOLD);
      }
    },
  };
  return L;
}

/* ============================================================================
 * 2. Shared High-Detail 3D Architectural Sub-Fixtures (0 extra draw calls)
 * ============================================================================ */

function drawTiledFloor(L, rw, rd, tileHex = CERAMIC_TILE, groutHex = CERAMIC_GROUT, cx = 0, cz = 0) {
  L.b(cx, 0.012, cz, rw - 0.16, 0.024, rd - 0.16, tileHex, 'stone');
  const step = 0.55;
  for (let x = -rw / 2 + 0.45; x < rw / 2 - 0.3; x += step) {
    L.b(cx + x, 0.025, cz, 0.016, 0.005, rd - 0.22, groutHex, 'matte');
  }
  for (let z = -rd / 2 + 0.45; z < rd / 2 - 0.3; z += step) {
    L.b(cx, 0.025, cz + z, rw - 0.22, 0.005, 0.016, groutHex, 'matte');
  }
}

// Sculpted White Porcelain Toilet (local facing +z; yawOffset rotates fixture inside room)
function drawToilet(L, x, z, faceTurn = 0, withSolid = true) {
  const f = localRoomFromLocal(L, x, z, faceTurn);
  // Pedestal foot & column
  f.cyl(0, 0.05, 0.04, 0.34, 0.1, PORCELAIN_TRIM);
  f.cyl(0, 0.22, 0.04, 0.26, 0.28, PORCELAIN);
  // Sculpted rounded oval bowl + rimmed seat + lid lip
  f.orb(0, 0.38, 0.08, 0.42, 0.22, 0.52, PORCELAIN);
  f.b(0, 0.47, 0.08, 0.4, 0.04, 0.48, PORCELAIN_TRIM, 'round');
  f.b(0, 0.495, -0.02, 0.38, 0.03, 0.42, PORCELAIN, 'round');
  // Rear cistern tank + tank lid + chrome dual-flush button
  f.b(0, 0.68, -0.22, 0.44, 0.44, 0.2, PORCELAIN, 'stone');
  f.b(0, 0.91, -0.22, 0.46, 0.04, 0.22, PORCELAIN_TRIM, 'stone');
  f.cyl(-0.02, 0.94, -0.22, 0.06, 0.03, CHROME);
  f.cyl(0.04, 0.94, -0.22, 0.05, 0.03, CHROME);
  // Side toilet paper holder & white paper roll
  f.b(-0.34, 0.62, 0.02, 0.1, 0.03, 0.04, CHROME, 'metal');
  f.b(-0.34, 0.56, 0.02, 0.12, 0.11, 0.11, LINEN, 'round');
  if (withSolid) f.solid(0, -0.02, 0.58, 0.72, 1.0);
}

// Marble Vanity Sink + Gooseneck Chrome Faucet + Liquid Soap + Backlit Mirror (facing +z)
function drawVanitySink(L, x, z, width = 1.04, faceTurn = 0, cabinetCol = WALNUT, withSolid = true) {
  const f = localRoomFromLocal(L, x, z, faceTurn);
  const depth = 0.52;
  // Wood/dark vanity cabinet + recessed toe-kick + brass drawer pulls
  f.b(0, 0.06, -0.02, width - 0.08, 0.12, depth - 0.08, INK, 'matte');
  f.b(0, 0.44, 0, width, 0.68, depth, cabinetCol, 'wood');
  f.b(0, 0.58, depth / 2 + 0.015, width * 0.45, 0.035, 0.03, BRASS, 'metal');
  f.b(0, 0.34, depth / 2 + 0.015, width * 0.45, 0.035, 0.03, BRASS, 'metal');
  // Marble countertop + backsplash
  f.b(0, 0.81, 0.01, width + 0.04, 0.07, depth + 0.04, MARBLE, 'stone');
  f.b(0, 0.91, -depth / 2 + 0.02, width + 0.04, 0.14, 0.04, MARBLE_DARK, 'stone');
  // Recessed oval porcelain basin & chrome drain
  f.orb(0, 0.85, 0.03, Math.min(0.56, width * 0.54), 0.1, 0.36, PORCELAIN);
  f.cyl(0, 0.86, 0.03, 0.07, 0.03, CHROME);
  // Gooseneck chrome faucet + handles
  f.cyl(0, 0.96, -0.14, 0.04, 0.22, CHROME);
  f.b(0, 1.06, -0.07, 0.035, 0.035, 0.16, CHROME, 'metal');
  f.cyl(0, 1.01, 0.0, 0.03, 0.08, CHROME);
  f.cyl(-0.1, 0.89, -0.14, 0.035, 0.06, CHROME);
  f.cyl(0.1, 0.89, -0.14, 0.035, 0.06, CHROME);
  // Liquid soap bottle & tumbler
  const soapX = Math.min(0.36, width * 0.34);
  f.cyl(soapX, 0.92, -0.08, 0.075, 0.14, AQUA);
  f.cyl(soapX, 1.01, -0.08, 0.025, 0.05, CHROME);
  f.cyl(-soapX, 0.9, -0.08, 0.07, 0.1, PORCELAIN);
  // Gleaming backlit rectangular mirror: warm LED glow bezel + bright silver-cyan mirror plane + 4 thin brass border bars
  const mw = Math.max(0.68, width - 0.08);
  const mh = 0.88;
  const mz = -depth / 2 + 0.035;
  const bt = 0.035;
  f.glow(0, 1.56, mz - 0.015, mw + 0.09, mh + 0.09, 0.018, WARM_LIGHT);
  // Bright gleaming silver-cyan reflective mirror face (opaque glow/metal backing + glossy glass sheen)
  f.b(0, 1.56, mz + 0.005, mw - bt, mh - bt, 0.016, 0xe4f5ff, 'metal');
  f.glow(0, 1.56, mz + 0.014, mw - bt - 0.03, mh - bt - 0.03, 0.008, 0xe4f5ff);
  // 4 thin brass perimeter frame bars (no solid brass slab behind mirror!)
  f.b(0, 1.56 + mh / 2, mz + 0.012, mw + bt, bt, 0.028, BRASS, 'metal');
  f.b(0, 1.56 - mh / 2, mz + 0.012, mw + bt, bt, 0.028, BRASS, 'metal');
  f.b(-mw / 2, 1.56, mz + 0.012, bt, mh, 0.028, BRASS, 'metal');
  f.b(mw / 2, 1.56, mz + 0.012, bt, mh, 0.028, BRASS, 'metal');
  if (withSolid) f.solid(0, 0, width + 0.04, depth + 0.04, 1.0);
}

// Freestanding Soaking Bathtub with Hollow Rim Walls & Visible Glowing Aqua Bathwater
function drawSoakingBathtub(L, x, z, len = 1.78, wid = 0.84, faceTurn = 0, withSolid = true) {
  const f = localRoomFromLocal(L, x, z, faceTurn);
  const rimT = 0.09;
  const innerW = Math.max(0.42, wid - rimT * 2);
  const innerL = Math.max(0.96, len - rimT * 2);
  // Sculpted lower porcelain tub basin base (y = 0..0.50m, below water surface!)
  f.b(0, 0.25, 0, wid, 0.5, len - 0.34, PORCELAIN, 'stone');
  f.cyl(0, 0.25, -(len - wid) / 2, wid, 0.5, PORCELAIN);
  f.cyl(0, 0.25, (len - wid) / 2, wid, 0.5, PORCELAIN);
  // 4 hollow porcelain upper side & end rim walls (y = 0.50..0.68m) framing the recessed water basin
  f.b(-wid / 2 + rimT / 2, 0.59, 0, rimT, 0.18, len - rimT, PORCELAIN, 'stone');
  f.b(wid / 2 - rimT / 2, 0.59, 0, rimT, 0.18, len - rimT, PORCELAIN, 'stone');
  f.b(0, 0.59, -len / 2 + rimT / 2, wid, 0.18, rimT, PORCELAIN, 'stone');
  f.b(0, 0.59, len / 2 - rimT / 2, wid, 0.18, rimT, PORCELAIN, 'stone');
  // Smooth porcelain rim lip cap around all 4 edges (y = 0.66..0.695m)
  f.b(-wid / 2 + rimT / 2, 0.68, 0, rimT + 0.03, 0.035, len, PORCELAIN_TRIM, 'stone');
  f.b(wid / 2 - rimT / 2, 0.68, 0, rimT + 0.03, 0.035, len, PORCELAIN_TRIM, 'stone');
  f.b(0, 0.68, -len / 2 + rimT / 2, wid + 0.03, 0.035, rimT + 0.03, PORCELAIN_TRIM, 'stone');
  f.b(0, 0.68, len / 2 - rimT / 2, wid + 0.03, 0.035, rimT + 0.03, PORCELAIN_TRIM, 'stone');
  // Crisp, unobstructed glowing translucent aqua bathwater sitting cleanly at y = 0.615m inside the hollow rim!
  f.b(0, 0.555, 0, innerW, 0.11, innerL, 0x3adcf0, 'stone');
  f.glow(0, 0.615, 0, innerW - 0.02, 0.024, innerL - 0.02, AQUA);
  f.b(0, 0.632, 0, innerW - 0.01, 0.014, innerL - 0.01, GLASS_SHOWER, 'glass');
  // Brass tub filler column & spout at head end
  f.cyl(wid / 2 - 0.08, 0.48, -len / 2 + 0.24, 0.045, 0.94, BRASS);
  f.b(wid / 2 - 0.17, 0.92, -len / 2 + 0.24, 0.22, 0.035, 0.04, BRASS, 'metal');
  // Chrome rain showerhead pipe & disc on back wall side
  f.cyl(wid / 2 + 0.02, 1.38, -len / 2 + 0.18, 0.035, 1.56, CHROME);
  f.b(wid / 2 - 0.14, 2.15, -len / 2 + 0.18, 0.34, 0.03, 0.03, CHROME, 'metal');
  f.cyl(wid / 2 - 0.28, 2.11, -len / 2 + 0.18, 0.24, 0.04, CHROME);
  // Partial glass splash divider panel at front edge
  f.b(0, 1.35, len / 2 - 0.04, wid, 1.34, 0.04, GLASS_SHOWER, 'glass');
  f.b(0, 2.02, len / 2 - 0.04, wid + 0.02, 0.04, 0.05, CHROME, 'metal');
  if (withSolid) f.solid(0, 0, wid + 0.04, len + 0.04, 0.72);
}

// Glass Walk-In Rain Shower Enclosure
function drawWalkInShower(L, x, z, wid = 0.92, dep = 1.15, faceTurn = 0, withSolid = true) {
  const f = localRoomFromLocal(L, x, z, faceTurn);
  // Ceramic shower tray + floor drain
  f.b(0, 0.045, 0, wid, 0.09, dep, PORCELAIN, 'stone');
  f.cyl(0, 0.095, 0, 0.12, 0.015, CHROME);
  // Clear glass divider panel on -x side (open walk-in on +z!)
  f.b(-wid / 2 + 0.02, 1.12, -0.06, 0.04, 2.08, dep - 0.14, GLASS_SHOWER, 'glass');
  f.b(-wid / 2 + 0.02, 2.16, -0.06, 0.06, 0.05, dep - 0.1, CHROME, 'metal');
  // Chrome rain shower pipe, mixer valve, overhead rain disc & soap niche
  f.cyl(0, 1.48, -dep / 2 + 0.08, 0.035, 1.35, CHROME);
  f.b(0, 1.05, -dep / 2 + 0.1, 0.22, 0.07, 0.06, CHROME, 'metal');
  f.b(0, 2.14, -dep / 2 + 0.24, 0.035, 0.035, 0.34, CHROME, 'metal');
  f.cyl(0, 2.1, -dep / 2 + 0.38, 0.26, 0.04, CHROME);
  // Soap bottles in niche
  f.b(wid / 2 - 0.07, 1.25, -0.1, 0.1, 0.03, 0.34, MARBLE, 'stone');
  f.cyl(wid / 2 - 0.07, 1.34, -0.18, 0.06, 0.15, AQUA);
  f.cyl(wid / 2 - 0.07, 1.33, -0.03, 0.06, 0.13, GOLD);
  if (withSolid) f.solid(0, -0.06, wid, dep - 0.1, 2.15);
}

// Chrome Towel Rack with Folded White Towels (mounted on wall behind -z local)
function drawTowelRack(L, x, z, faceTurn = 0) {
  const f = localRoomFromLocal(L, x, z, faceTurn);
  f.b(0, 1.32, 0, 0.68, 0.03, 0.08, CHROME, 'metal');
  f.b(0, 1.04, 0, 0.68, 0.03, 0.08, CHROME, 'metal');
  f.b(-0.32, 1.18, -0.02, 0.04, 0.34, 0.05, CHROME, 'metal');
  f.b(0.32, 1.18, -0.02, 0.04, 0.34, 0.05, CHROME, 'metal');
  // Folded plump white towels
  f.b(-0.14, 1.22, 0.03, 0.24, 0.28, 0.09, LINEN, 'cushion');
  f.b(0.15, 1.22, 0.03, 0.24, 0.28, 0.09, PORCELAIN, 'cushion');
  f.b(0, 0.94, 0.03, 0.46, 0.22, 0.08, LINEN, 'cushion');
}

// Nested local frame helper inside an already-oriented room L
function localRoomFromLocal(L, lx, lz, localTurn = 0) {
  const t = normTurn(localTurn);
  const a = t * Math.PI / 2;
  const c = Math.round(Math.cos(a));
  const sn = Math.round(Math.sin(a));
  const mx = (x, z) => lx + c * x + sn * z;
  const mz = (x, z) => lz + c * z - sn * x;
  return {
    b(x, y, z, sx, sy, sz, color, style = 'matte', tilt = 0, pitch = 0) {
      L.b(mx(x, z), y, mz(x, z), sx, sy, sz, color, style, a + tilt, pitch);
    },
    cyl(x, y, z, dia, height, color) {
      L.cyl(mx(x, z), y, mz(x, z), dia, height, color);
    },
    orb(x, y, z, sx, sy, sz, color, tilt = 0) {
      L.orb(mx(x, z), y, mz(x, z), sx, sy, sz, color, a + tilt);
    },
    glow(x, y, z, sx, sy, sz, color, tilt = 0) {
      L.glow(mx(x, z), y, mz(x, z), sx, sy, sz, color, a + tilt);
    },
    ring(x, y, z, dia, thick, color) {
      L.ring(mx(x, z), y, mz(x, z), dia, thick, color);
    },
    solid(x, z, sx, sz, top = 1.6) {
      return L.solid(mx(x, z), mz(x, z), sn ? sz : sx, sn ? sx : sz, top);
    },
  };
}

// Luxury King Bed with Tufted Headboard, 4 Plump Pillows, Duvet, Accent Throw & Twin Nightstands
function drawKingBed(L, x, z, accentCol = 0x3a6484, faceTurn = 0, withNightstands = true) {
  const f = localRoomFromLocal(L, x, z, faceTurn);
  // Walnut bed base frame
  f.b(0, 0.16, 0.04, 2.22, 0.32, 2.12, WALNUT, 'wood');
  // Thick cream mattress
  f.b(0, 0.42, 0.04, 2.08, 0.24, 2.0, LINEN, 'cushion');
  // Folded fluffy duvet & colorful accent throw runner
  f.b(0, 0.56, 0.3, 2.12, 0.14, 1.42, PORCELAIN, 'cushion');
  f.b(0, 0.64, 0.72, 2.16, 0.06, 0.54, accentCol, 'fabric');
  // Tufted upholstered headboard + brass frame
  f.b(0, 0.84, -1.04, 2.38, 1.24, 0.14, accentCol, 'cushion');
  f.b(0, 1.47, -1.04, 2.42, 0.05, 0.16, BRASS, 'metal');
  f.b(-1.19, 0.84, -1.04, 0.05, 1.24, 0.16, BRASS, 'metal');
  f.b(1.19, 0.84, -1.04, 0.05, 1.24, 0.16, BRASS, 'metal');
  // 4 plump pillows (2 king rear + 2 front accent)
  for (const sx of [-0.52, 0.52]) {
    f.b(sx, 0.64, -0.74, 0.76, 0.22, 0.38, LINEN, 'cushion');
    f.b(sx * 0.92, 0.62, -0.44, 0.52, 0.19, 0.28, accentCol, 'cushion');
  }
  f.solid(0, 0, 2.26, 2.22, 0.85);

  if (withNightstands) {
    for (const sx of [-1.42, 1.42]) {
      f.b(sx, 0.28, -0.78, 0.48, 0.56, 0.46, WALNUT, 'wood');
      f.b(sx, 0.57, -0.78, 0.5, 0.04, 0.48, MARBLE, 'stone');
      f.b(sx, 0.42, -0.54, 0.24, 0.03, 0.03, BRASS, 'metal');
      // Glowing warm bedside table lamp
      f.cyl(sx, 0.72, -0.78, 0.06, 0.26, BRASS);
      f.cyl(sx, 0.92, -0.78, 0.26, 0.22, WARM_LIGHT);
      f.glow(sx, 0.92, -0.78, 0.16, 0.14, 0.16, WARM_LIGHT);
      f.solid(sx, -0.78, 0.5, 0.48, 0.75);
    }
  }
}

/* ============================================================================
 * 3. Exported Reusable Partitioned Room Modules (1–8)
 * ============================================================================ */

// 1. Luxury Walk-In Bathroom Suite (~3.4 x 2.8m, open 1.32m doorway on +z local)
export function buildBathroomSuite(R, cx, cz, turn = 0, opts = {}) {
  const rw = 3.4, rd = 2.8;
  if (!claimRoom(R, cx, cz, rw, rd, turn)) return false;

  const L = localRoom(R, cx, cz, turn);
  const wallH = roomWallHeight(R, opts.wallH || 3.0);
  const wallCol = opts.wallHex ?? 0xf3f6f7;
  const trimCol = opts.trimHex ?? BRASS;
  const signCol = opts.signGlow ?? CYAN_GLOW;
  const wallT = 0.14;

  // Ceramic wet tile floor
  drawTiledFloor(L, rw, rd, CERAMIC_TILE, CERAMIC_GROUT);

  // Back, West, East half-tiled moisture walls + front open portal
  L.wall(0, -rd / 2 + wallT / 2, rw, wallT, wallH, wallCol, trimCol, { tiledBottom: CERAMIC_TILE });
  L.wall(-rw / 2 + wallT / 2, 0, wallT, rd - wallT * 2, wallH, wallCol, trimCol, { tiledBottom: CERAMIC_TILE });
  L.wall(rw / 2 - wallT / 2, 0, wallT, rd - wallT * 2, wallH, wallCol, trimCol, { tiledBottom: CERAMIC_TILE });
  L.frontPortal(rw, rd, 1.32, wallH, wallCol, trimCol, {
    wallT,
    tiledBottom: CERAMIC_TILE,
    signGlow: signCol,
    signW: 0.76,
  });

  // White Porcelain Toilet in NW corner (facing +z)
  drawToilet(L, -0.96, -0.92, 0, true);

  // Marble Vanity Sink & Backlit Mirror along West wall (facing +x -> turn 1)
  drawVanitySink(L, -1.26, 0.34, 1.06, 1, opts.cabinetHex ?? WALNUT, true);

  // East Zone: Freestanding Soaking Bathtub (Hotel/Penthouse) OR Glass Walk-In Rain Shower
  if (opts.bathtub) {
    drawSoakingBathtub(L, 1.06, -0.18, 1.82, 0.84, 0, true);
    drawTowelRack(L, 1.50, 0.96, 3); // Mounted on East wall facing -x
  } else {
    drawWalkInShower(L, 1.04, -0.62, 0.92, 1.2, 0, true);
    drawTowelRack(L, 1.50, 0.56, 3); // Mounted on East wall facing -x
  }

  // Overhead warm waterproof ceiling light disc
  L.cyl(0, wallH - 0.08, -0.1, 0.56, 0.06, CHROME);
  L.glow(0, wallH - 0.12, -0.1, 0.44, 0.03, 0.44, WARM_LIGHT);

  if (opts.withStation !== false) {
    L.station(0, 0.52, {
      prompt: opts.stationPrompt || '[E] Wash Face & Relax (+10 HP)',
      toast: opts.stationToast || 'Warm water and calming essential oils refresh you instantly! (+10 HP)',
      heal: opts.heal ?? 10,
    });
  }
  return true;
}

// 2. Compact Walk-In Public Restroom WC (2.8 x 2.4m, open 1.25m doorway on +z local)
export function buildPublicRestroom(R, cx, cz, turn = 0, opts = {}) {
  const rw = 2.8, rd = 2.4;
  if (!claimRoom(R, cx, cz, rw, rd, turn)) return false;

  const L = localRoom(R, cx, cz, turn);
  const wallH = roomWallHeight(R, opts.wallH || 2.95);
  const wallCol = opts.wallHex ?? 0xf0f4f5;
  const trimCol = opts.trimHex ?? BRASS;
  const wallT = 0.14;

  drawTiledFloor(L, rw, rd, CERAMIC_TILE, CERAMIC_GROUT);
  L.wall(0, -rd / 2 + wallT / 2, rw, wallT, wallH, wallCol, trimCol, { tiledBottom: CERAMIC_TILE });
  L.wall(-rw / 2 + wallT / 2, 0, wallT, rd - wallT * 2, wallH, wallCol, trimCol, { tiledBottom: CERAMIC_TILE });
  L.wall(rw / 2 - wallT / 2, 0, wallT, rd - wallT * 2, wallH, wallCol, trimCol, { tiledBottom: CERAMIC_TILE });
  L.frontPortal(rw, rd, 1.25, wallH, wallCol, trimCol, {
    wallT,
    tiledBottom: CERAMIC_TILE,
    signGlow: opts.signGlow ?? CYAN_GLOW,
    signW: 0.68,
  });

  // White Porcelain Toilet + tank + TP in NW corner
  drawToilet(L, -0.76, -0.72, 0, true);

  // Compact Corner Marble Vanity Sink + Faucet + Backlit Mirror on North-East wall
  drawVanitySink(L, 0.72, -0.78, 0.92, 0, opts.cabinetHex ?? INK, true);

  // Wall-mounted Chrome Hand-Dryer + Stainless Trash Bin on East wall
  L.b(1.18, 1.24, 0.28, 0.18, 0.34, 0.24, CHROME, 'metal');
  L.glow(1.08, 1.12, 0.28, 0.025, 0.05, 0.12, CYAN_GLOW);
  L.cyl(1.08, 0.22, 0.28, 0.28, 0.44, STAINLESS);
  L.solid(1.08, 0.28, 0.34, 0.34, 0.5);

  // Overhead warm LED light
  L.cyl(0, wallH - 0.08, -0.1, 0.44, 0.05, CHROME);
  L.glow(0, wallH - 0.11, -0.1, 0.34, 0.025, 0.34, WARM_LIGHT);

  if (opts.withStation) {
    L.station(0, 0.42, {
      prompt: opts.stationPrompt || '[E] Wash Hands (+5 HP)',
      toast: opts.stationToast || 'Clean and refreshed! (+5 HP)',
      heal: opts.heal ?? 5,
    });
  }
  return true;
}

// 3. Full Walk-In Hotel Bedroom Suite with Integrated En-Suite Bathroom (6.2 x 5.2m)
export function buildHotelBedroomSuite(R, cx, cz, turn = 0, opts = {}) {
  const rw = 6.2, rd = 5.2;
  if (!claimRoom(R, cx, cz, rw, rd, turn)) return false;

  const L = localRoom(R, cx, cz, turn);
  const wallH = roomWallHeight(R, opts.wallH || 3.12);
  const wallCol = opts.wallHex ?? 0xede5d8;
  const trimCol = opts.trimHex ?? BRASS;
  const accentCol = opts.accentHex ?? (R.accent || 0x355c7d);
  const wallT = 0.16;

  // Warm timber floor + plush bedroom area rug
  L.b(0, 0.01, 0, rw - 0.16, 0.02, rd - 0.16, OAK, 'wood');
  L.b(-1.18, 0.024, -0.58, 3.3, 0.016, 3.2, accentCol, 'fabric');
  L.b(-1.18, 0.034, -0.58, 3.1, 0.008, 3.0, BRASS, 'metal');
  L.b(-1.18, 0.038, -0.58, 3.0, 0.008, 2.9, accentCol, 'fabric');

  // Outer perimeter partition walls + wide 1.8m entrance portal on +z local (offset right of TV)
  L.wall(0, -rd / 2 + wallT / 2, rw, wallT, wallH, wallCol, trimCol);
  L.wall(-rw / 2 + wallT / 2, 0, wallT, rd - wallT * 2, wallH, wallCol, trimCol);
  L.wall(rw / 2 - wallT / 2, 0, wallT, rd - wallT * 2, wallH, wallCol, trimCol);
  L.frontPortal(rw, rd, 1.8, wallH, wallCol, trimCol, {
    wallT,
    doorX: 0.72,
    signGlow: GOLD,
    signW: 1.05,
  });
  // Brass room-number plaque accents flanking entrance
  L.b(-0.34, 1.68, rd / 2 + 0.02, 0.24, 0.34, 0.03, INK, 'metal');
  L.glow(-0.34, 1.72, rd / 2 + 0.04, 0.16, 0.14, 0.02, GOLD);

  // --- BEDROOM ZONE (West & Center-West) ---
  // King Bed + 4 Pillows + Tufted Headboard + Twin Nightstands & Lamps
  drawKingBed(L, -1.24, -1.24, accentCol, 0, true);

  // Wardrobe Closet (West wall with visible hanging clothes rail!)
  L.b(-2.68, 1.12, 0.42, 0.56, 2.24, 1.44, WALNUT, 'wood');
  L.b(-2.39, 1.12, 0.76, 0.04, 2.1, 0.68, 0x7a4e36, 'wood'); // half-open sliding door
  L.b(-2.41, 1.78, 0.1, 0.03, 0.03, 0.66, CHROME, 'metal'); // hanging rail
  const shirtCols = [0xe8ecf2, 0x3b6894, 0xb84658, 0xd8a852];
  for (let i = 0; i < 4; i++) {
    L.b(-2.54, 1.42, -0.14 + i * 0.16, 0.28, 0.62, 0.07, shirtCols[i], 'fabric');
  }
  L.solid(-2.68, 0.42, 0.58, 1.46, 2.25);

  // Luggage Bench + Hardshell Suitcase (South-West wall)
  L.b(-2.64, 0.26, 1.74, 0.54, 0.52, 0.94, WALNUT, 'wood');
  L.b(-2.64, 0.53, 1.74, 0.52, 0.04, 0.9, BRASS, 'metal');
  L.b(-2.64, 0.74, 1.72, 0.42, 0.38, 0.64, 0x7c3128, 'cushion');
  L.b(-2.64, 0.95, 1.72, 0.06, 0.06, 0.22, BRASS, 'metal');
  L.solid(-2.64, 1.74, 0.56, 0.96, 1.0);

  // Wall-Mounted Flat-Screen TV Console opposite bed (South-West wall facing -z)
  L.b(-1.24, 0.32, 2.16, 1.88, 0.64, 0.46, WALNUT, 'wood');
  L.b(-1.24, 0.65, 2.16, 1.92, 0.04, 0.5, MARBLE, 'stone');
  L.glow(-1.24, 0.69, 2.34, 1.7, 0.03, 0.03, WARM_LIGHT);
  // Flat-screen TV bezel & glowing panel
  L.b(-1.24, 1.48, 2.36, 1.54, 0.88, 0.07, INK, 'metal');
  L.glow(-1.24, 1.48, 2.31, 1.44, 0.78, 0.02, 0x3b6ca8);
  if (opts.withTvScreen) {
    L.screen(-1.24, 1.48, 2.29, 1.42, 0.76, 'hotel_suite_tv', opts.roomLabel || 'SUITE ROOM', Math.PI);
  }
  L.solid(-1.24, 2.16, 1.92, 0.5, 1.1);

  // Executive Study Desk & Chair (South-East wall)
  L.b(2.56, 0.39, 1.06, 0.64, 0.78, 1.48, WALNUT, 'wood');
  L.b(2.56, 0.79, 1.06, 0.68, 0.04, 1.52, MARBLE_DARK, 'stone');
  // Sleek laptop + glowing screen + brass desk lamp
  L.b(2.54, 0.83, 0.98, 0.34, 0.025, 0.44, CHROME, 'metal');
  L.b(2.69, 0.95, 0.98, 0.03, 0.24, 0.42, INK, 'metal', 0, 0);
  L.glow(2.67, 0.95, 0.98, 0.015, 0.2, 0.38, CYAN_GLOW);
  L.cyl(2.62, 0.96, 1.52, 0.04, 0.32, BRASS);
  L.glow(2.56, 1.12, 1.52, 0.16, 0.08, 0.16, WARM_LIGHT);
  // Leather study chair
  L.cyl(1.94, 0.22, 1.06, 0.1, 0.42, CHROME);
  L.b(1.94, 0.45, 1.06, 0.48, 0.1, 0.48, accentCol, 'cushion');
  L.b(1.74, 0.78, 1.06, 0.1, 0.58, 0.46, accentCol, 'cushion');
  L.solid(2.56, 1.06, 0.7, 1.54, 0.9);
  L.solid(1.94, 1.06, 0.52, 0.52, 0.9);

  // --- INTEGRATED EN-SUITE BATHROOM (Rear-East Corner: x in [+0.65..+2.96], z in [-2.46..-0.36]) ---
  drawTiledFloor(L, 2.34, 2.14, CERAMIC_TILE, CERAMIC_GROUT, 1.8, -1.42);
  // En-suite West divider wall + South partial divider wall leaving wide 0.96m walk-in portal
  L.wall(0.65, -1.42, 0.12, 2.12, wallH, 0xf2f6f7, trimCol, { tiledBottom: CERAMIC_TILE });
  L.wall(2.44, -0.36, 1.08, 0.12, wallH, 0xf2f6f7, trimCol, { tiledBottom: CERAMIC_TILE });
  // Overhead glowing WC header above en-suite doorway (x in [0.71..1.90])
  const doorH = Math.min(2.38, wallH - 0.34);
  L.b(1.3, doorH + (wallH - doorH) / 2, -0.36, 1.18, Math.max(0.24, wallH - doorH), 0.12, 0xf2f6f7, 'matte');
  L.b(1.3, doorH + 0.16, -0.28, 0.64, 0.16, 0.03, INK, 'metal');
  L.glow(1.3, doorH + 0.16, -0.26, 0.52, 0.06, 0.02, CYAN_GLOW);

  // En-Suite Fixtures: Toilet, Marble Vanity Sink + Mirror, Shower/Bathtub, Towel Rack
  drawToilet(L, 1.15, -2.02, 0, true);
  drawVanitySink(L, 0.98, -1.04, 0.84, 1, WALNUT, true);
  if (opts.bathtub) {
    drawSoakingBathtub(L, 2.46, -1.44, 1.74, 0.8, 0, true);
  } else {
    drawWalkInShower(L, 2.44, -1.78, 0.84, 1.16, 0, true);
  }
  drawTowelRack(L, 2.46, -0.46, 2); // mounted on South interior wall of bathroom facing -z

  // Overhead Warm Suite Chandelier
  L.ring(-0.95, wallH - 0.28, -0.22, 1.25, 0.05, BRASS);
  L.cyl(-0.95, wallH - 0.14, -0.22, 0.04, 0.28, BRASS);
  L.orb(-0.95, wallH - 0.34, -0.22, 0.32, 0.26, 0.32, WARM_LIGHT);
  L.glow(-0.95, wallH - 0.34, -0.22, 0.24, 0.2, 0.24, WARM_LIGHT);

  // Interactive [E] Rest Station beside the bed (open floor!)
  L.station(0.22, 0.28, {
    rest: { kind: 'bed', x: L.wx(-0.78, -1.2), z: L.wz(-0.78, -1.2), yaw: L.yaw, height: 0.64 },
    prompt: opts.stationPrompt || '[E] Rest in Hotel Suite (+50 HP)',
    toast: opts.stationToast || `Restful sleep in ${opts.roomLabel || '5-Star Suite'}! (+50 HP)`,
    heal: opts.heal ?? 50,
  });
  return true;
}

// 4. Twin Walk-In Fitting Room Pair (3.6 x 2.2m, fashion & jewelry styling)
export function buildFittingRoomPair(R, cx, cz, turn = 0, opts = {}) {
  const rw = 3.6, rd = 2.2;
  if (!claimRoom(R, cx, cz, rw, rd, turn)) return false;

  const L = localRoom(R, cx, cz, turn);
  const wallH = roomWallHeight(R, opts.wallH || 2.85);
  const wallCol = opts.wallHex ?? 0xf4eee8;
  const trimCol = opts.trimHex ?? BRASS;
  const curtainCol = opts.curtainHex ?? (R.accent || 0x9c4868);
  const wallT = 0.12;

  // Plush boutique carpet
  L.b(0, 0.015, 0, rw - 0.12, 0.03, rd - 0.12, 0xe2d6ce, 'fabric');

  // Back wall, outer side walls, and central booth divider
  L.wall(0, -rd / 2 + wallT / 2, rw, wallT, wallH, wallCol, trimCol);
  L.wall(-rw / 2 + wallT / 2, 0, wallT, rd - wallT, wallH, wallCol, trimCol);
  L.wall(rw / 2 - wallT / 2, 0, wallT, rd - wallT, wallH, wallCol, trimCol);
  L.wall(0, -0.05, wallT, rd - 0.22, wallH, wallCol, trimCol);

  // Overhead brass header fascia & glowing FITTING ROOM accent strip
  const doorH = Math.min(2.38, wallH - 0.28);
  L.b(0, doorH + (wallH - doorH) / 2, rd / 2 - 0.06, rw, Math.max(0.22, wallH - doorH), 0.12, wallCol, 'matte');
  L.b(0, doorH, rd / 2 - 0.06, rw, 0.05, 0.14, trimCol, 'metal');
  L.b(0, doorH + 0.16, rd / 2 + 0.02, 1.48, 0.18, 0.03, INK, 'metal');
  L.glow(0, doorH + 0.16, rd / 2 + 0.04, 1.32, 0.06, 0.02, WARM_LIGHT);

  // Twin Booths (left x = -0.88, right x = +0.88)
  for (const bx of [-0.88, 0.88]) {
    // Brass curtain rod + half-drawn velvet curtains leaving wide walk-in center!
    L.b(bx, doorH - 0.06, rd / 2 - 0.06, 1.62, 0.03, 0.03, BRASS, 'metal');
    L.b(bx - 0.62, doorH / 2 - 0.04, rd / 2 - 0.06, 0.34, doorH - 0.1, 0.12, curtainCol, 'fabric');
    L.b(bx + 0.62, doorH / 2 - 0.04, rd / 2 - 0.06, 0.34, doorH - 0.1, 0.12, curtainCol, 'fabric');

    // Full-length gleaming silver-cyan illuminated vanity mirror on back wall (framed by 4 thin brass border bars)
    const mz = -rd / 2 + 0.15;
    const fmw = 0.86, fmh = 1.88, bt = 0.04;
    L.b(bx, 1.12, mz, fmw - bt, fmh - bt, 0.018, 0xe4f5ff, 'metal');
    L.glow(bx, 1.12, mz + 0.012, fmw - bt - 0.04, fmh - bt - 0.04, 0.008, 0xe4f5ff);
    L.b(bx, 1.12 + fmh / 2, mz + 0.01, fmw + bt, bt, 0.032, BRASS, 'metal');
    L.b(bx, 1.12 - fmh / 2, mz + 0.01, fmw + bt, bt, 0.032, BRASS, 'metal');
    L.b(bx - fmw / 2, 1.12, mz + 0.01, bt, fmh, 0.032, BRASS, 'metal');
    L.b(bx + fmw / 2, 1.12, mz + 0.01, bt, fmh, 0.032, BRASS, 'metal');
    L.glow(bx - fmw / 2 - 0.04, 1.12, mz + 0.015, 0.028, fmh - 0.06, 0.02, WARM_LIGHT);
    L.glow(bx + fmw / 2 + 0.04, 1.12, mz + 0.015, 0.028, fmh - 0.06, 0.02, WARM_LIGHT);

    // Velvet bench along inner/outer side wall + brass coat hooks
    const benchSide = bx < 0 ? -1 : 1;
    const benchX = bx + benchSide * 0.56;
    L.b(benchX, 0.24, -0.15, 0.38, 0.46, 0.72, curtainCol, 'cushion');
    L.b(benchX, 0.05, -0.15, 0.34, 0.08, 0.68, BRASS, 'metal');
    L.solid(benchX, -0.15, 0.42, 0.76, 0.55);

    // Brass coat hooks with hanging garment
    const hookX = bx - benchSide * 0.72;
    L.b(hookX, 1.68, -0.25, 0.05, 0.06, 0.46, BRASS, 'metal');
    L.b(hookX + benchSide * 0.08, 1.32, -0.25, 0.08, 0.62, 0.34, bx < 0 ? 0xf2d4c8 : 0x45608a, 'fabric');

    // Overhead booth spotlight
    L.glow(bx, wallH - 0.12, -0.1, 0.28, 0.03, 0.28, WARM_LIGHT);
  }

  if (opts.withStation !== false) {
    L.station(0, 0.72, {
      prompt: opts.stationPrompt || '[E] Try On New Outfits in the Mirror',
      toast: opts.stationToast || 'Tailored attire looks immaculate under the fitting room lights!',
    });
  }
  return true;
}

// 5. Commercial Back Prep Kitchen & Dishwash Zone (4.0 x 2.2m)
export function buildPrepKitchen(R, cx, cz, turn = 0, opts = {}) {
  const rw = 4.0, rd = 2.2;
  if (!claimRoom(R, cx, cz, rw, rd, turn)) return false;

  const L = localRoom(R, cx, cz, turn);
  const wallH = roomWallHeight(R, opts.wallH || 2.95);
  const wallCol = opts.wallHex ?? 0xedf2f4;
  const trimCol = STAINLESS;
  const wallT = 0.14;
  const mode = opts.mode || resolveCat(R);

  // Quarry kitchen tile floor
  drawTiledFloor(L, rw, rd, 0xe0e6e8, 0xb8c3c8);

  // Back & side sanitary walls (front +z left open for staff/player walk-in)
  L.wall(0, -rd / 2 + wallT / 2, rw, wallT, wallH, wallCol, trimCol, { tiledBottom: 0xe6eff2 });
  L.wall(-rw / 2 + wallT / 2, -0.1, wallT, rd - 0.35, wallH, wallCol, trimCol, { tiledBottom: 0xe6eff2 });
  L.wall(rw / 2 - wallT / 2, -0.1, wallT, rd - 0.35, wallH, wallCol, trimCol, { tiledBottom: 0xe6eff2 });

  // 1) Tall Commercial Stainless Fridge / Freezer (West back corner)
  L.b(-1.42, 1.08, -0.56, 0.86, 2.16, 0.76, STAINLESS, 'metal');
  L.b(-1.42, 1.98, -0.17, 0.76, 0.22, 0.03, STEEL, 'metal'); // compressor louvers
  L.glow(-1.14, 1.98, -0.15, 0.1, 0.04, 0.02, MINT_MED); // temp display LED
  L.b(-1.42, 1.0, -0.17, 0.03, 1.65, 0.03, INK, 'matte'); // center door seam
  L.b(-1.52, 1.18, -0.14, 0.035, 0.56, 0.05, CHROME, 'metal');
  L.b(-1.32, 1.18, -0.14, 0.035, 0.56, 0.05, CHROME, 'metal');
  L.solid(-1.42, -0.56, 0.9, 0.8, 2.2);

  // 2) Stainless Steel Double Dishwashing Sink + Gooseneck Faucet + Dish Drying Rack (Center)
  L.b(-0.14, 0.44, -0.62, 1.48, 0.88, 0.68, STAINLESS, 'metal');
  L.b(-0.14, 0.89, -0.62, 1.52, 0.05, 0.72, CHROME, 'metal');
  // Twin recessed wash basins
  L.b(-0.46, 0.91, -0.62, 0.48, 0.03, 0.46, STEEL, 'metal');
  L.b(0.14, 0.91, -0.62, 0.48, 0.03, 0.46, STEEL, 'metal');
  // Tall gooseneck pre-rinse faucet
  L.cyl(-0.16, 1.14, -0.88, 0.04, 0.48, CHROME);
  L.b(-0.16, 1.36, -0.74, 0.035, 0.035, 0.3, CHROME, 'metal');
  L.cyl(-0.16, 1.28, -0.6, 0.05, 0.12, CHROME);
  // Dish drying rack with stacked white plates
  L.b(0.5, 0.98, -0.62, 0.34, 0.12, 0.46, STEEL, 'metal');
  for (let i = 0; i < 4; i++) {
    L.b(0.4 + i * 0.065, 1.06, -0.62, 0.025, 0.24, 0.24, PORCELAIN, 'round');
  }
  L.solid(-0.14, -0.62, 1.52, 0.72, 1.0);

  // 3) Stainless Prep Counter (East) — tailored to bakery vs ramen/izakaya vs cafe
  L.b(1.24, 0.44, -0.62, 1.24, 0.88, 0.68, STAINLESS, 'metal');
  L.b(1.24, 0.89, -0.62, 1.28, 0.05, 0.72, CHROME, 'metal');
  if (mode === 'bakery' || mode === 'patisserie') {
    // Wooden pastry board + commercial red stand dough mixer + flour bowl
    L.b(0.96, 0.93, -0.58, 0.46, 0.03, 0.38, OAK, 'wood');
    L.orb(0.96, 0.99, -0.58, 0.24, 0.1, 0.18, 0xf7e6c4); // risen dough
    L.b(1.48, 1.12, -0.64, 0.26, 0.42, 0.34, 0xc83a34, 'metal');
    L.cyl(1.42, 1.02, -0.58, 0.24, 0.2, CHROME); // stainless mixing bowl
  } else if (mode === 'ramen' || mode === 'izakaya') {
    // Sizzling iron gyoza griddle + broth stockpot + chopping board
    L.b(1.0, 0.96, -0.62, 0.56, 0.1, 0.48, INK, 'metal');
    L.glow(1.0, 0.92, -0.62, 0.44, 0.03, 0.36, 0xff6a28); // burner glow
    L.cyl(1.52, 1.12, -0.64, 0.34, 0.38, STAINLESS); // deep broth stockpot
    L.cyl(1.52, 1.32, -0.64, 0.36, 0.04, CHROME);
  } else {
    // Cafe/general prep: cutting board, commercial blender & milk pitchers
    L.b(0.98, 0.93, -0.58, 0.44, 0.03, 0.36, OAK, 'wood');
    L.b(1.46, 1.02, -0.66, 0.2, 0.22, 0.2, INK, 'metal');
    L.cyl(1.46, 1.24, -0.66, 0.16, 0.26, GLASS_SHOWER);
    L.cyl(1.68, 1.0, -0.54, 0.11, 0.16, CHROME);
  }
  L.solid(1.24, -0.62, 1.28, 0.72, 1.0);

  // 4) Overhead Stainless Vent Hood & Utensil Shelf
  L.b(0.55, 2.24, -0.64, 2.65, 0.42, 0.76, STAINLESS, 'metal');
  L.glow(0.55, 2.02, -0.64, 2.38, 0.03, 0.14, WARM_LIGHT);
  L.b(0.55, 1.66, -0.84, 2.45, 0.04, 0.24, CHROME, 'metal');
  for (let i = 0; i < 4; i++) {
    L.cyl(-0.35 + i * 0.56, 1.78, -0.84, 0.18, 0.18, i % 2 ? CHROME : BRASS);
  }

  if (opts.withStation) {
    L.station(0.2, 0.35, {
      prompt: opts.stationPrompt || '[E] Inspect the Commercial Prep Kitchen',
      toast: opts.stationToast || 'Spotless stainless kitchen meeting top culinary standards!',
      ...(opts.heal ? { heal: opts.heal } : {}),
    });
  }
  return true;
}

// 6. Partitioned Hospital Inpatient Ward Room (5.2 x 4.2m, clinic)
export function buildHospitalWardRoom(R, cx, cz, turn = 0, opts = {}) {
  const rw = 5.2, rd = 4.2;
  if (!claimRoom(R, cx, cz, rw, rd, turn)) return false;

  const L = localRoom(R, cx, cz, turn);
  const wallH = roomWallHeight(R, opts.wallH || 3.05);
  const wallCol = opts.wallHex ?? 0xf2f9f9;
  const trimCol = TEAL_MED;
  const wallT = 0.14;

  // Sterile mint-white clinical tile floor
  drawTiledFloor(L, rw, rd, 0xe8f5f5, 0xc4dfdf);

  // Perimeter walls + wide 1.55m open doorway on +z local
  L.wall(0, -rd / 2 + wallT / 2, rw, wallT, wallH, wallCol, trimCol, { tiledBottom: 0xdff1f1 });
  L.wall(-rw / 2 + wallT / 2, 0, wallT, rd - wallT * 2, wallH, wallCol, trimCol, { tiledBottom: 0xdff1f1 });
  L.wall(rw / 2 - wallT / 2, 0, wallT, rd - wallT * 2, wallH, wallCol, trimCol, { tiledBottom: 0xdff1f1 });
  L.frontPortal(rw, rd, 1.55, wallH, wallCol, trimCol, {
    wallT,
    doorX: -0.25,
    tiledBottom: 0xdff1f1,
    signGlow: MINT_MED,
    signW: 0.9,
  });

  // Medical Hospital Bed (North-West zone, facing +z)
  L.b(-1.18, 0.34, -0.82, 1.18, 0.16, 2.08, CHROME, 'metal');
  L.b(-1.18, 0.54, -0.82, 1.08, 0.22, 1.98, PORCELAIN, 'cushion');
  L.b(-1.18, 0.66, -0.34, 1.12, 0.1, 1.06, TEAL_MED, 'fabric'); // folded teal blanket
  L.b(-1.18, 0.72, -1.52, 0.72, 0.18, 0.38, LINEN, 'cushion'); // raised pillow
  // Headboard, footboard & chrome side safety rails
  L.b(-1.18, 0.72, -1.88, 1.2, 0.88, 0.08, 0xd8ecec, 'metal');
  L.b(-1.18, 0.56, 0.24, 1.2, 0.56, 0.08, 0xd8ecec, 'metal');
  for (const sx of [-0.62, 0.62]) {
    L.b(-1.18 + sx, 0.74, -0.88, 0.04, 0.26, 1.22, CHROME, 'metal');
  }
  L.solid(-1.18, -0.82, 1.26, 2.18, 0.9);

  // Rolling IV Drip Stand
  L.cyl(-2.06, 0.06, -1.42, 0.42, 0.08, CHROME);
  L.cyl(-2.06, 0.96, -1.42, 0.035, 1.82, CHROME);
  L.b(-2.06, 1.82, -1.42, 0.28, 0.03, 0.03, CHROME, 'metal');
  L.b(-1.96, 1.62, -1.42, 0.1, 0.24, 0.06, AQUA, 'glass'); // saline IV bag
  L.glow(-1.96, 1.62, -1.42, 0.06, 0.16, 0.04, AQUA);
  L.solid(-2.06, -1.42, 0.42, 0.42, 1.8);

  // Glowing Cyan ECG Vital-Signs Monitor on medical cart
  L.b(-0.22, 0.54, -1.48, 0.52, 1.04, 0.46, PORCELAIN, 'metal');
  L.b(-0.22, 1.28, -1.52, 0.54, 0.4, 0.14, INK, 'metal');
  L.glow(-0.22, 1.28, -1.44, 0.46, 0.3, 0.02, MINT_MED);
  L.solid(-0.22, -1.48, 0.56, 0.5, 1.45);

  // Bedside Cabinet
  L.b(-2.1, 0.38, -0.58, 0.48, 0.76, 0.48, PORCELAIN, 'wood');
  L.b(-2.1, 0.78, -0.58, 0.5, 0.04, 0.5, TEAL_MED, 'stone');
  L.solid(-2.1, -0.58, 0.5, 0.5, 0.85);

  // Doctor Desk & Chair (South-West corner)
  L.b(-1.96, 0.39, 1.18, 0.64, 0.78, 1.26, PORCELAIN, 'wood');
  L.b(-1.96, 0.79, 1.18, 0.68, 0.04, 1.3, 0xd4ecec, 'stone');
  L.b(-2.04, 1.04, 1.18, 0.06, 0.38, 0.54, INK, 'metal');
  L.glow(-2.0, 1.04, 1.18, 0.02, 0.32, 0.48, CYAN_GLOW);
  L.cyl(-1.32, 0.25, 1.18, 0.1, 0.46, CHROME);
  L.cyl(-1.32, 0.5, 1.18, 0.42, 0.1, TEAL_MED);
  L.solid(-1.96, 1.18, 0.7, 1.3, 0.9);
  L.solid(-1.32, 1.18, 0.46, 0.46, 0.6);

  // Compact En-Suite Patient WC Corner (East wing: x in [+0.86..+2.46], z in [-1.96..+0.26])
  L.wall(0.86, -0.92, 0.12, 2.08, wallH, wallCol, trimCol, { tiledBottom: CERAMIC_TILE });
  L.b(1.66, wallH - 0.24, 0.12, 1.54, 0.28, 0.12, wallCol, 'matte');
  L.b(1.66, wallH - 0.24, 0.2, 0.62, 0.16, 0.03, INK, 'metal');
  L.glow(1.66, wallH - 0.24, 0.22, 0.5, 0.06, 0.02, CYAN_GLOW);
  drawToilet(L, 1.44, -1.52, 0, true);
  drawVanitySink(L, 2.16, -0.56, 0.84, 3, PORCELAIN, true);

  // Overhead clean clinical panel light
  L.glow(-0.6, wallH - 0.08, -0.35, 1.45, 0.04, 0.56, 0xe8ffff);

  if (opts.withStation !== false) {
    L.station(-0.18, 0.48, {
      prompt: opts.stationPrompt || '[E] Rest & Health Checkup (+60 HP)',
      toast: opts.stationToast || 'Vitals 99% steady — stamina strongly restored! (+60 HP)',
      heal: opts.heal ?? 60,
    });
  }
  return true;
}

// 7. Locker & Changing Room with Temizuya Cleansing Basin (3.8 x 2.6m, dojo & staff)
export function buildLockerChangingRoom(R, cx, cz, turn = 0, opts = {}) {
  const rw = 3.8, rd = 2.6;
  if (!claimRoom(R, cx, cz, rw, rd, turn)) return false;

  const L = localRoom(R, cx, cz, turn);
  const wallH = roomWallHeight(R, opts.wallH || 2.95);
  const wallCol = opts.wallHex ?? 0xeadbc4;
  const trimCol = opts.trimHex ?? WALNUT;
  const lockerCol = opts.lockerHex ?? 0x6c4a32;
  const wallT = 0.14;

  // Warm cedar timber floor
  L.b(0, 0.012, 0, rw - 0.16, 0.024, rd - 0.16, OAK, 'wood');

  // Partition walls + 1.35m open front doorway on +z local
  L.wall(0, -rd / 2 + wallT / 2, rw, wallT, wallH, wallCol, trimCol);
  L.wall(-rw / 2 + wallT / 2, 0, wallT, rd - wallT * 2, wallH, wallCol, trimCol);
  L.wall(rw / 2 - wallT / 2, 0, wallT, rd - wallT * 2, wallH, wallCol, trimCol);
  L.frontPortal(rw, rd, 1.35, wallH, wallCol, trimCol, {
    wallT,
    signGlow: WARM_LIGHT,
    signW: 0.84,
  });

  // Row of 5 Slotted Wooden/Steel Lockers along North wall
  for (let i = 0; i < 5; i++) {
    const lx = -1.46 + i * 0.48;
    L.b(lx, 1.02, -0.92, 0.44, 2.04, 0.48, lockerCol, 'wood');
    L.b(lx, 1.72, -0.67, 0.3, 0.12, 0.02, BRASS, 'metal'); // brass air vent slots
    L.b(lx + 0.14, 1.12, -0.67, 0.04, 0.14, 0.04, BRASS, 'metal'); // locker handle
  }
  L.solid(-0.5, -0.92, 2.42, 0.52, 2.06);

  // Central Wooden Changing Bench with folded gi / towels
  L.b(-0.46, 0.24, 0.22, 1.78, 0.08, 0.46, OAK, 'wood');
  for (const bx of [-1.18, 0.26]) {
    L.b(bx, 0.11, 0.22, 0.1, 0.22, 0.4, WALNUT, 'wood');
  }
  L.b(-0.96, 0.34, 0.22, 0.42, 0.14, 0.34, LINEN, 'cushion'); // folded white dojo gi
  L.b(-0.96, 0.42, 0.22, 0.44, 0.04, 0.08, INK, 'fabric'); // black belt obi
  L.b(-0.22, 0.33, 0.22, 0.32, 0.12, 0.28, 0xe8dfd0, 'cushion'); // folded towel
  L.solid(-0.46, 0.22, 1.82, 0.5, 0.5);

  // Corner Stone Cleansing Basin (Temizuya) + Backlit Mirror + Towel Rack (East corner)
  L.b(1.32, 0.42, -0.78, 0.72, 0.84, 0.62, 0x5c6268, 'stone');
  L.b(1.32, 0.86, -0.78, 0.58, 0.06, 0.46, AQUA, 'glass');
  L.glow(1.32, 0.84, -0.78, 0.46, 0.02, 0.34, AQUA);
  L.b(1.32, 1.02, -1.02, 0.06, 0.06, 0.28, OAK, 'wood'); // bamboo water spout
  L.solid(1.32, -0.78, 0.76, 0.66, 0.9);
  // Tall gleaming mirror above basin (bright silver-cyan plane + 4 walnut/brass frame bars)
  L.b(1.32, 1.62, -1.07, 0.56, 0.8, 0.016, 0xe4f5ff, 'metal');
  L.glow(1.32, 1.62, -1.06, 0.52, 0.76, 0.008, 0xe4f5ff);
  L.b(1.32, 2.04, -1.06, 0.64, 0.04, 0.03, WALNUT, 'wood');
  L.b(1.32, 1.2, -1.06, 0.64, 0.04, 0.03, WALNUT, 'wood');
  L.b(1.02, 1.62, -1.06, 0.04, 0.84, 0.03, WALNUT, 'wood');
  L.b(1.62, 1.62, -1.06, 0.04, 0.84, 0.03, WALNUT, 'wood');
  // Towel rack on East wall
  drawTowelRack(L, 1.72, 0.24, 3);

  // Warm paper lantern ceiling light
  L.orb(0, wallH - 0.32, -0.1, 0.42, 0.36, 0.42, WARM_LIGHT);
  L.glow(0, wallH - 0.32, -0.1, 0.32, 0.26, 0.32, WARM_LIGHT);

  if (opts.withStation !== false) {
    L.station(0.45, 0.65, {
      prompt: opts.stationPrompt || '[E] Change Into Gi & Purify Hands (+15 HP)',
      toast: opts.stationToast || 'Focused mind and renewed spirit, ready to train! (+15 HP)',
      heal: opts.heal ?? 15,
    });
  }
  return true;
}

// 8. Glass-and-Timber Executive Office / Conference Boardroom (4.6 x 3.4m, bank/tech/media)
export function buildOfficeOrBoardroom(R, cx, cz, turn = 0, opts = {}) {
  const rw = 4.6, rd = 3.4;
  if (!claimRoom(R, cx, cz, rw, rd, turn)) return false;

  const L = localRoom(R, cx, cz, turn);
  const wallH = roomWallHeight(R, opts.wallH || 3.05);
  const trimCol = opts.trimHex ?? WALNUT;
  const accentCol = opts.accentHex ?? (R.accent || BRASS);
  const wallT = 0.14;
  const mode = opts.mode || 'conference';

  // Executive woven carpet floor
  L.b(0, 0.012, 0, rw - 0.14, 0.024, rd - 0.14, 0x2c3648, 'fabric');

  // Glass-and-timber perimeter walls (solid timber base + panoramic glass upper)
  function glassTimberWall(x, z, sx, sz) {
    L.b(x, 0.45, z, sx, 0.9, sz, trimCol, 'wood');
    L.b(x, 0.92, z, sx + 0.02, 0.05, sz + 0.02, BRASS, 'metal');
    L.b(x, 0.95 + (wallH - 1.15) / 2, z, sx > sz ? sx - 0.08 : 0.05, wallH - 1.15, sz > sx ? sz - 0.08 : 0.05, GLASS_SHOWER, 'glass');
    L.b(x, wallH - 0.1, z, sx, 0.2, sz, trimCol, 'wood');
    L.solid(x, z, sx, sz, wallH);
  }
  glassTimberWall(0, -rd / 2 + wallT / 2, rw, wallT);
  glassTimberWall(-rw / 2 + wallT / 2, 0, wallT, rd - wallT * 2);
  glassTimberWall(rw / 2 - wallT / 2, 0, wallT, rd - wallT * 2);
  L.frontPortal(rw, rd, 1.5, wallH, trimCol, BRASS, {
    wallT,
    signGlow: accentCol,
    signW: 0.96,
  });

  // Conference Table OR Executive Mahogany Desk
  if (mode === 'executive') {
    L.b(-0.42, 0.39, -0.35, 1.92, 0.78, 0.86, MAHOGANY, 'wood');
    L.b(-0.42, 0.79, -0.35, 1.98, 0.04, 0.92, BRASS, 'metal');
    // Dual glowing widescreen monitors
    for (const mx of [-0.72, -0.18]) {
      L.b(mx, 1.04, -0.45, 0.48, 0.3, 0.04, INK, 'metal', mx < -0.4 ? 0.16 : -0.16);
      L.glow(mx, 1.04, -0.42, 0.42, 0.24, 0.02, CYAN_GLOW, mx < -0.4 ? 0.16 : -0.16);
    }
    // High-back executive leather chair
    L.b(-0.42, 0.44, -1.04, 0.56, 0.12, 0.54, INK, 'cushion');
    L.b(-0.42, 0.88, -1.26, 0.54, 0.82, 0.12, INK, 'cushion');
    L.solid(-0.42, -0.35, 2.0, 0.94, 1.1);
    L.solid(-0.42, -1.08, 0.62, 0.62, 1.2);
  } else {
    // Long polished mahogany conference table
    L.b(-0.32, 0.39, -0.12, 2.15, 0.78, 1.02, MAHOGANY, 'wood');
    L.b(-0.32, 0.79, -0.12, 2.2, 0.04, 1.06, BRASS, 'metal');
    // Twin laptops + glowing holo/brass centerpiece
    for (const lx of [-0.85, 0.25]) {
      L.b(lx, 0.83, -0.12, 0.36, 0.025, 0.28, CHROME, 'metal');
      L.glow(lx, 0.95, -0.24, 0.32, 0.2, 0.02, CYAN_GLOW);
    }
    L.cyl(-0.32, 0.88, -0.12, 0.24, 0.14, BRASS);
    L.glow(-0.32, 0.96, -0.12, 0.18, 0.04, 0.18, accentCol);
    // 4 leather executive chairs flanking table
    for (const cxOff of [-0.88, 0.22]) {
      for (const side of [-1, 1]) {
        const czOff = -0.12 + side * 0.78;
        L.b(cxOff, 0.44, czOff, 0.48, 0.1, 0.46, INK, 'cushion');
        L.b(cxOff, 0.76, czOff + side * 0.2, 0.46, 0.56, 0.1, INK, 'cushion');
      }
    }
    L.solid(-0.32, -0.12, 2.24, 1.92, 1.05);
  }

  // Bookcase & Armored Steel Safe (West wall)
  L.b(-1.92, 1.08, -0.68, 0.44, 2.16, 1.26, WALNUT, 'wood');
  for (let row = 0; row < 4; row++) {
    L.b(-1.82, 0.42 + row * 0.44, -0.68, 0.26, 0.28, 1.08, [0x7c2a28, 0x264868, 0x2d6448, 0xb8863c][row], 'matte');
  }
  // Armored Steel Safe (South-West corner)
  L.b(-1.86, 0.44, 0.62, 0.56, 0.88, 0.56, STEEL, 'metal');
  L.ring(-1.56, 0.48, 0.62, 0.24, 0.04, BRASS);
  L.solid(-1.88, -0.12, 0.62, 2.42, 2.18);

  // Compact Coffee Kitchenette (East wall)
  L.b(1.88, 0.44, -0.42, 0.54, 0.88, 1.44, WALNUT, 'wood');
  L.b(1.88, 0.9, -0.42, 0.58, 0.04, 1.48, MARBLE, 'stone');
  // Espresso coffee machine & mugs
  L.b(1.88, 1.12, -0.72, 0.34, 0.4, 0.38, INK, 'metal');
  L.b(1.72, 1.12, -0.72, 0.05, 0.24, 0.26, CHROME, 'metal');
  L.glow(1.7, 1.26, -0.72, 0.02, 0.05, 0.1, MINT_MED);
  L.cyl(1.84, 0.98, -0.22, 0.09, 0.12, PORCELAIN);
  L.cyl(1.84, 0.98, -0.04, 0.09, 0.12, PORCELAIN);
  L.solid(1.88, -0.42, 0.62, 1.5, 1.2);

  // Overhead linear architectural LED bar
  L.b(-0.25, wallH - 0.22, -0.12, 2.1, 0.06, 0.14, BRASS, 'metal');
  L.glow(-0.25, wallH - 0.26, -0.12, 1.98, 0.03, 0.08, WARM_LIGHT);

  if (opts.withStation) {
    L.station(0.55, 0.95, {
      prompt: opts.stationPrompt || '[E] Executive Briefing & Espresso (+15 HP)',
      toast: opts.stationToast || 'Strategic briefing complete over a rich cup of Espresso! (+15 HP)',
      heal: opts.heal ?? 15,
    });
  }
  return true;
}

/* ============================================================================
 * 4. Exported 20-Category Top Sky Floor Builder (buildCategorySkyFloor)
 * ============================================================================ */

function canPlaceSkyProp(R, x, z, sx, sz) {
  return isBoxInBoundsAndClear(R, x - sx / 2, x + sx / 2, z - sz / 2, z + sz / 2, true);
}

function skyPropSolid(R, x, z, sx, sz, top = 1.4) {
  if (!canPlaceSkyProp(R, x, z, sx, sz)) return false;
  return emitSolid(R, x, z, sx, sz, top);
}

function drawSkyPlanter(R, x, z) {
  if (!skyPropSolid(R, x, z, 0.74, 0.74, 1.85)) return;
  emitBox(R, x, 0.32, z, 0.66, 0.64, 0.66, LINEN, 'round');
  emitBox(R, x, 0.65, z, 0.7, 0.06, 0.7, BRASS, 'round');
  const leafCols = [0x4c9665, 0x2d745c, 0x76a852];
  for (let k = 0; k < 5; k++) {
    const a = k * 2.4, r = 0.08 + k * 0.04;
    emitBox(R, x + Math.cos(a) * r, 1.04 + k * 0.14, z + Math.sin(a) * r,
      0.34, 0.56, 0.24, leafCols[k % 3], 'leaf', a, 0.22);
  }
}

function drawSkySofa(R, x, z, faceZ = 1, fabricHex = 0x355874, accentHex = GOLD) {
  if (!skyPropSolid(R, x, z, 2.5, 0.96, 1.05)) return;
  emitStation(R, {
    x, z: z + faceZ, prompt: '[E] Sit on sofa', toast: 'Relaxing on the sofa',
    rest: { kind: 'seat', x, z: z + faceZ * 0.11, height: 0.53, yaw: faceZ > 0 ? 0 : Math.PI },
  });
  emitBox(R, x, 0.2, z, 2.44, 0.26, 0.9, WALNUT, 'wood');
  emitBox(R, x, 0.42, z, 2.32, 0.22, 0.84, fabricHex, 'cushion');
  emitBox(R, x, 0.72, z - faceZ * 0.34, 2.38, 0.54, 0.22, fabricHex, 'cushion');
  emitBox(R, x - 0.82, 0.72, z, 0.36, 0.36, 0.2, accentHex, 'cushion', faceZ * 0.25);
  emitBox(R, x + 0.82, 0.72, z, 0.36, 0.36, 0.2, LINEN, 'cushion', -faceZ * 0.25);
}

function drawSkyBar(R, x, z, len, accentHex, woodHex = WALNUT) {
  const safeLen = Math.max(1.8, Math.min(len, 4.2));
  if (!skyPropSolid(R, x, z, 0.86, safeLen, 1.15)) return false;
  emitBox(R, x, 0.5, z, 0.62, 1.0, safeLen, woodHex, 'wood');
  emitBox(R, x, 1.04, z, 0.76, 0.08, safeLen + 0.1, MARBLE, 'stone');
  emitBox(R, x + 0.34, 0.16, z, 0.04, 0.05, safeLen - 0.2, accentHex, 'glow');
  // Bottles & glasses along bar top
  const count = Math.min(5, Math.max(3, Math.floor(safeLen / 0.72)));
  for (let i = 0; i < count; i++) {
    const bz = z + (i - (count - 1) / 2) * 0.62;
    emitBox(R, x - 0.14, 1.22, bz, 0.09, 0.3, 0.09, [GOLD, AQUA, 0xd4466a, 0x52cc8a][i % 4], 'round');
    emitBox(R, x + 0.14, 1.15, bz, 0.08, 0.14, 0.08, GLASS_SHOWER, 'round');
  }
  return true;
}

function drawSkyTableSet(R, x, z, accentHex, woodHex = OAK) {
  if (!skyPropSolid(R, x, z, 1.65, 1.65, 0.9)) return false;
  emitBox(R, x, 0.04, z, 0.52, 0.08, 0.52, INK, 'round');
  emitBox(R, x, 0.4, z, 0.09, 0.7, 0.09, BRASS, 'round');
  emitBox(R, x, 0.77, z, 0.96, 0.06, 0.96, MARBLE, 'round');
  emitBox(R, x, 0.9, z, 0.16, 0.2, 0.16, WARM_LIGHT, 'orb');
  for (const sx of [-0.66, 0.66]) {
    emitBox(R, x + sx, 0.24, z, 0.08, 0.44, 0.08, BRASS, 'round');
    emitBox(R, x + sx, 0.47, z, 0.44, 0.08, 0.44, accentHex, 'round');
    emitBox(R, x + sx + (sx > 0 ? 0.18 : -0.18), 0.72, z, 0.08, 0.44, 0.4, woodHex, 'wood');
  }
  return true;
}

function tryPlaceSkyWC(R, preferBathtub = false) {
  const { xMin, xMax, zMin, zMax, wrapLift } = R.skyBounds;
  // Candidate positions tucked cleanly in corners away from lift approach [1.9, 4.6] x [-2.35, 2.35]
  const candidates = [
    { x: xMin + 1.95, z: zMin + 1.75, turn: 0 }, // NW corner facing +z
    { x: xMin + 1.95, z: zMax - 1.75, turn: 2 }, // SW corner facing -z
    { x: xMax - 1.95, z: zMin + 1.75, turn: 0 }, // NE corner (if wrapLift / large)
    { x: xMax - 1.95, z: zMax - 1.75, turn: 2 }, // SE corner
  ];
  if (preferBathtub) {
    for (const c of candidates) {
      if (canPlaceRoom(R, c.x, c.z, 3.4, 2.8, c.turn)) {
        return buildBathroomSuite(R, c.x, c.z, c.turn, { bathtub: true, withStation: false });
      }
    }
  }
  for (const c of candidates) {
    if (canPlaceRoom(R, c.x, c.z, 2.8, 2.4, c.turn)) {
      return buildPublicRestroom(R, c.x, c.z, c.turn, { withStation: false });
    }
  }
  // If wrapLift is true, also check behind-lift far-east wing
  if (wrapLift && xMax >= 11.8) {
    const eastX = xMax - 1.7;
    if (canPlaceRoom(R, eastX, 0, 2.8, 2.4, 3)) {
      return buildPublicRestroom(R, eastX, 0, 3, { withStation: false });
    }
  }
  return false;
}

function pickSafeSkyStationPos(R, prefX, prefZ) {
  const { xMin, zMin, zMax } = R.skyBounds;
  const tries = [
    [prefX, prefZ],
    [1.15, 0],
    [0.6, 0],
    [Math.max(xMin + 1.4, 0.2), 0],
    [1.25, Math.max(zMin + 1.2, -2.2)],
    [1.25, Math.min(zMax - 1.2, 2.2)],
    [1.4, 0],
  ];
  for (const [x, z] of tries) {
    if (isBoxInBoundsAndClear(R, x - 0.35, x + 0.35, z - 0.35, z + 0.35, true)) {
      return { x, z };
    }
  }
  return { x: Math.min(1.45, Math.max(xMin + 1.0, 0)), z: 0 };
}

const FLOOR_DISPLAYS = {
  tech: 'tech_holo', bank: 'bank_rates', clinic: 'clinic_xray', hotel: 'hotel_suite_tv',
  arcade: 'arcade_screen', cinema: 'cinema_screen', karaoke: 'karaoke_tv', media: 'media_onair',
  jewelry: 'jewelry_showcase', dojo: 'dojo_scroll', cafe: 'cafe_menu', bakery: 'bakery_menu',
  ramen: 'ramen_menu', izakaya: 'izakaya_menu', patisserie: 'patisserie_menu',
};

// Two wings face a common gallery. All doors open toward the clear path to the lift.
export function buildMiddleFloor(R) {
  const { xMin, xMax, zMin, zMax } = R.skyBounds;
  const { floorNum, brand, accent, h } = R;
  const cat = brand.category;
  const { department, label } = brand.floorDirectory[floorNum - 1];
  const seed = floorNum + brand.index;
  const fabric = [0x346568, 0x794a49, 0x395779, 0x675579][seed % 4];
  const b = R.b;
  const width = 4.1 - xMin;
  const cx = (xMin + 4.1) / 2;
  const clinical = cat === 'clinic';
  const dining = ['cafe', 'bakery', 'patisserie', 'izakaya', 'ramen'].includes(cat);
  const studio = ['cinema', 'arcade', 'karaoke', 'vinyl'].includes(cat);
  const office = ['tech', 'bank', 'media'].includes(cat);
  const light = clinical || cat === 'tech' ? PORCELAIN : WARM_LIGHT;

  // Inlaid runner, illuminated skirting, downlights and return air grilles.
  b(cx, 0.012, 0, width - 0.4, 0.022, 2.28, clinical ? TEAL_MED : fabric, 'fabric');
  for (const sign of [-1, 1]) {
    b(cx, 0.025, sign * 1.05, width - 0.56, 0.008, 0.035, BRASS, 'metal');
    b(cx, h - 0.08, sign * 1.41, width, 0.16, 0.22, brand.trimHex, 'wood');
    b(cx, h - 0.17, sign * 1.41, width - 0.2, 0.025, 0.075, light, 'glow');
    drawSkyPlanter(R, xMin + 0.86, sign * 1.62);
  }
  for (let x = xMin + 2; x < 4; x += 3.1) {
    b(x, h - 0.04, 0, 0.38, 0.07, 0.38, CHROME, 'round');
    b(x, h - 0.08, 0, 0.28, 0.03, 0.28, light, 'glow');
    for (let i = 0; i < 5; i++) b(x + 0.92, h - 0.01, i * 0.06 - 0.12, 0.64, 0.024, 0.03, STEEL, 'metal');
  }
  const role = FLOOR_DISPLAYS[cat] || cat + '_board';
  b(xMin + 0.45, 1.44, 0, 0.2, 1.44, 2.55, INK, 'metal');
  b(xMin + 0.46, 0.45, 0, 0.36, 0.9, 2.55, WALNUT, 'wood');
  // Close the unusable gap behind the information cabinet against the window.
  R.solid(xMin + 0.32, 0, 0.64, 2.55, 2.2);
  emitScreen(R, { x: xMin + 0.565, y: 1.44, z: 0, w: 2.42, h: 1.29, yaw: Math.PI / 2, role, title: label });
  emitStation(R, { x: xMin + 1.65, z: 0, prompt: '[E] View Floor Info Display',
    toast: `Floor ${floorNum} · ${label}`, screenRole: role });

  function displayBay(x, z, turn) {
    const L = localRoom(R, x, z, turn);
    if (!claimRoom(R, x, z, 2.8, 1.1, turn)) return;
    L.solid(0, 0, 2.8, 0.78, 1.85);
    L.b(0, 0.36, 0, 2.76, 0.72, 0.72, WALNUT, 'wood');
    L.b(0, 0.74, 0, 2.8, 0.06, 0.76, MARBLE, 'stone');
    for (const dx of [-1.34, 1.34]) L.b(dx, 1.3, 0, 0.04, 1.1, 0.6, BRASS, 'metal');
    L.glow(0, 1.85, 0, 2.74, 0.045, 0.56, light);
    if (cat === 'bookstore' || cat === 'vinyl') {
      for (let i = 0; i < 20; i++) {
        const ht = 0.34 + ((i * 7 + seed) % 5) * 0.052;
        L.b(-1.15 + i * 0.12, 0.77 + ht / 2, 0, 0.105, ht, 0.35,
          [0x924948, fabric, LINEN, 0x41817c, OAK][i % 5]);
      }
    } else {
      for (const dx of [-0.84, 0, 0.84]) {
        L.cyl(dx, 0.85, 0, 0.46, 0.16, brand.trimHex);
        L.b(dx, 1.2, 0, 0.36, 0.56, 0.36, cat === 'florist' ? 0x488955 : accent, 'leaf', dx, 0.22);
      }
    }
  }

  function workstation(x, z, turn) {
    if (!claimRoom(R, x, z, 3.1, 2.25, turn)) return;
    const L = localRoom(R, x, z, turn);
    L.solid(0, -.51, 3.04, 1.04, 1.42);
    L.b(0, .76, -.51, 3, .085, .92, OAK, 'wood');
    L.b(0, 1.03, -.97, 3, .73, .065, fabric, 'fabric');
    for (const side of [-1, 1]) {
      const x = side * .74;
      L.b(side * 1.4, .36, -.5, .09, .73, .84, STEEL, 'metal');
      L.b(x, .96, -.68, .067, .31, .06, STEEL, 'metal');
      L.b(x, 1.21, -.68, .87, .48, .065, INK, 'metal');
      L.glow(x, 1.22, -.644, .82, .42, .012, 0x163153);
      for (let k = 0; k < 6; k++) {
        const len = .12 + ((seed + k * 7) % 9) * .055;
        L.glow(x - .35 + len / 2, 1.36 - k * .055, -.633, len, .018, .012, k % 2 ? accent : CHROME);
      }
      L.b(x, .82, -.24, .49, .04, .18, INK, 'metal');
      L.cyl(x - .56, .89, -.46, .13, .17, PORCELAIN);
      L.solid(x, .54, .62, .64, 1.1);
      L.cyl(x, .09, .54, .51, .08, INK);
      L.cyl(x, .28, .54, .1, .34, CHROME);
      L.b(x, .46, .54, .56, .12, .53, fabric, 'cushion');
      L.b(x, .84, .8, .56, .73, .1, INK, 'cushion', 0, .07);
    }
  }

  for (const sign of [-1, 1]) {
    const turn = sign < 0 ? 0 : 2;
    const edge = sign < 0 ? zMin + 0.55 : zMax - 0.55;
    const inward = depth => edge - sign * depth;
    const depth = Math.abs(edge) - 2.15;
    const start = xMin + 0.55;
    const primary = sign === (seed % 2 ? 1 : -1);
    let used = 0;
    const opts = { accentHex: accent, withStation: true, mode: primary ? 'conference' : 'executive' };
    if (clinical && depth > 4.2) {
      if (buildHospitalWardRoom(R, start + 2.6, inward(2.1), turn, opts)) used = 5.2;
    } else if (cat === 'hotel' && department === 1 && depth > 2.8) {
      if (buildBathroomSuite(R, start + 1.7, inward(1.4), turn, { bathtub: true })) used = 3.4;
    } else if (cat === 'hotel' && department !== 2 && depth > 5.2) {
      if (buildHotelBedroomSuite(R, start + 3.1, inward(2.6), turn, opts)) used = 6.2;
    } else if (dining && primary && depth > 2.2) {
      if (buildPrepKitchen(R, start + 2, inward(1.1), turn, opts)) used = 4;
    } else if (cat === 'fashion' && depth > 2.2) {
      if (buildFittingRoomPair(R, start + 1.8, inward(1.1), turn, opts)) used = 3.6;
    } else if (cat === 'dojo' && depth > 2.6) {
      if (buildLockerChangingRoom(R, start + 1.9, inward(1.3), turn, opts)) used = 3.8;
    } else if ((office || cat === 'hotel') && depth > 3.4) {
      if (buildOfficeOrBoardroom(R, start + 2.3, inward(1.7), turn, opts)) used = 4.6;
    }
    const display = ['bookstore', 'vinyl', 'gallery', 'florist', 'jewelry', 'fashion'].includes(cat);
    for (let x = start + used + 2.1; x < xMax - 1.9; x += 3.8) {
      if (office && depth > 2.5) workstation(x, inward(1.2), turn);
      else if (depth > 1.1 && display) displayBay(x, inward(0.6), turn);
      else if (depth > 1.1 && (studio || clinical || primary)) drawSkySofa(R, x, inward(0.65), -sign, fabric, accent);
      else if (depth > 1.75) drawSkyTableSet(R, x, inward(0.92), accent);
      if (office && depth > 6.2) workstation(x, inward(5), turn);
      else if (!office && depth > 4.8) drawSkyTableSet(R, x, inward(3.75), accent);
      if (depth > 8.7) drawSkySofa(R, x, inward(7.9), sign, fabric, accent);
      b(x, h - 0.12, inward(1), 1.55, 0.08, 0.26, brand.trimHex, 'metal');
      b(x, h - 0.17, inward(1), 1.45, 0.03, 0.18, studio ? accent : light, 'glow');
    }
  }
}

export function buildCategorySkyFloor(R) {
  if (!R || !R.skyBounds) return false;
  const { xMin, xMax, zMin, zMax, wrapLift } = R.skyBounds;
  const H = Number.isFinite(R.h) ? R.h : 3.55;
  const cat = resolveCat(R);
  const accent = Number.isFinite(R.accent) ? R.accent : GOLD;
  const trimHex = R.brand?.trimHex ?? WALNUT;
  const brandName = R.brand?.shortName || R.brand?.name || cat.toUpperCase();

  const spanD = zMax - zMin;
  const westRight = Math.min(1.65, xMax - 0.5);
  const westW = Math.max(2.6, westRight - (xMin + 0.45));
  const midX = (xMin + 0.45 + westRight) / 2;

  // Helper: emit shared panoramic inlay rug & sculpted ceiling halo ONLY in clear open zones (0 wall clipping!)
  const rugCol = {
    hotel: 0x393158, tech: 0x18304a, karaoke: 0x2a144e, clinic: 0x2f7c80,
    cinema: 0x76182b, bank: 0x263948, arcade: 0x231b52, florist: 0x33634a,
    fashion: 0x383042, jewelry: 0x4e1628, media: 0x222c4a, bakery: 0x8e4c32,
    patisserie: 0xc8809e, cafe: 0x6c3d2e, ramen: 0x5c241d, izakaya: 0x45241e,
    bookstore: 0x26444a, vinyl: 0x32254c, dojo: 0xc29e68, gallery: 0x364052,
  }[cat] || 0x303854;

  function emitCenterRugAndHalo() {
    // Check if any placed partitioned room overlaps the rug or overhead halo center
    let rx0 = midX - Math.max(2.8, Math.min(5.8, westW - 0.8)) / 2;
    let rx1 = midX + Math.max(2.8, Math.min(5.8, westW - 0.8)) / 2;
    let rz0 = -Math.max(3.6, Math.min(7.4, spanD - 2.2)) / 2;
    let rz1 = Math.max(3.6, Math.min(7.4, spanD - 2.2)) / 2;
    let haloClear = true;
    const placed = Array.isArray(R._placed) ? R._placed : [];
    for (let i = 0; i < placed.length; i++) {
      const p = placed[i];
      if (!p) continue;
      if (overlaps2D(midX - 1.15, midX + 1.15, -1.15, 1.15, p.minX - 0.15, p.maxX + 0.15, p.minZ - 0.15, p.maxZ + 0.15)) {
        haloClear = false;
      }
      // Shrink rug cleanly away from any overlapping room partition wall
      if (overlaps2D(rx0, rx1, rz0, rz1, p.minX - 0.15, p.maxX + 0.15, p.minZ - 0.15, p.maxZ + 0.15)) {
        const pCx = (p.minX + p.maxX) / 2;
        const pCz = (p.minZ + p.maxZ) / 2;
        if (Math.abs(pCz) >= Math.abs(pCx - midX)) {
          if (pCz < 0) rz0 = Math.max(rz0, p.maxZ + 0.25);
          else rz1 = Math.min(rz1, p.minZ - 0.25);
        } else {
          if (pCx < midX) rx0 = Math.max(rx0, p.maxX + 0.25);
          else rx1 = Math.min(rx1, p.minX - 0.25);
        }
      }
    }
    const finalRugW = rx1 - rx0;
    const finalRugD = rz1 - rz0;
    const rugCx = (rx0 + rx1) / 2;
    const rugCz = (rz0 + rz1) / 2;
    if (finalRugW >= 1.6 && finalRugD >= 1.8) {
      emitBox(R, rugCx, 0.012, rugCz, finalRugW, 0.024, finalRugD, rugCol, 'fabric');
      emitBox(R, rugCx, 0.026, rugCz, finalRugW - 0.26, 0.008, finalRugD - 0.26, BRASS, 'metal');
      emitBox(R, rugCx, 0.031, rugCz, finalRugW - 0.38, 0.008, finalRugD - 0.38, rugCol, 'fabric');
    }
    if (haloClear) {
      emitBox(R, midX, H - 0.44, 0, 2.0, 0.06, 2.0, BRASS, 'ring');
      emitBox(R, midX, H - 0.56, 0, 1.32, 0.05, 1.32, accent, 'ring');
      emitBox(R, midX, H - 0.3, 0, 0.05, 0.6, 0.05, BRASS, 'metal');
      emitBox(R, midX, H - 0.64, 0, 0.34, 0.34, 0.34, WARM_LIGHT, 'orb');
    }
  }

  /* -------- Category-Specific Flagship Sky Floor Architecture (All 20!) -------- */

  if (cat === 'hotel') {
    // OPEN-CONCEPT 360° PANORAMIC PRESIDENTIAL PENTHOUSE SKY SUITE
    // Zero opaque 4-wall box blocking panoramic windows or West FLOOR 20/20 plaque!
    // 1) Corner Luxury Marble Spa Bathroom tucked cleanly in NW or SW corner (out of plaque & skyline center!)
    const placedSpa = tryPlaceSkyWC(R, true);

    // 2) Panoramic Presidential King Master Bed facing the 360° glass skyline (headboard at +x facing West panoramic glass!)
    const bedX = Math.max(xMin + 3.25, Math.min(midX + 0.65, 0.15));
    const bedZ = 0;
    const hasBed = canPlaceSkyProp(R, bedX, bedZ, 2.8, 3.6);
    if (hasBed) {
      const Lbed = localRoom(R, bedX, bedZ, 3); // local +z faces -x (West panoramic glass & FLOOR 20/20 plaque!)
      drawKingBed(Lbed, 0, 0, 0x355c7d, 0, true);
    }

    // 3) Low Walnut Wardrobe Credenza + Penthouse Flat-Screen TV Console off to South-West (clear of West plaque at z=0!)
    const tvZ = Math.min(zMax - 2.0, 2.65);
    const tvX = Math.max(xMin + 1.45, midX - 1.15);
    if (skyPropSolid(R, tvX, tvZ, 0.65, 2.0, 1.1)) {
      emitBox(R, tvX, 0.32, tvZ, 0.52, 0.64, 1.92, WALNUT, 'wood');
      emitBox(R, tvX, 0.66, tvZ, 0.56, 0.04, 1.96, MARBLE, 'stone');
      emitBox(R, tvX - 0.14, 1.36, tvZ, 0.07, 0.92, 1.62, INK, 'metal');
      emitBox(R, tvX - 0.09, 1.36, tvZ, 0.02, 0.82, 1.52, 0x3b6ca8, 'glow');
      emitScreen(R, { x: tvX - 0.07, y: 1.36, z: tvZ, w: 1.52, h: 0.82, yaw: Math.PI / 2, role: 'hotel_suite_tv', title: 'PENTHOUSE' });
    } else {
      emitScreen(R, { x: xMin + 0.56, y: 1.68, z: Math.min(zMax - 1.7, 2.3), w: 1.75, h: 0.92, yaw: Math.PI / 2, role: 'hotel_suite_tv', title: 'PENTHOUSE' });
    }

    // 4) Open Wardrobe Closet + Luggage Bench along North-Center wing (if clear of corner Spa Bathroom)
    const wardX = Math.max(xMin + 4.4, Math.min(0.4, midX + 0.6));
    const wardZ = zMin + 1.05;
    if (skyPropSolid(R, wardX, wardZ, 1.65, 0.62, 2.2)) {
      emitBox(R, wardX, 1.08, wardZ, 1.56, 2.16, 0.54, WALNUT, 'wood');
      emitBox(R, wardX - 0.36, 1.08, wardZ + 0.28, 0.72, 2.02, 0.04, 0x7a4e36, 'wood');
      emitBox(R, wardX + 0.34, 1.72, wardZ + 0.24, 0.68, 0.03, 0.03, CHROME, 'metal');
      const shirtCols = [0xe8ecf2, 0x3b6894, 0xb84658, 0xd8a852];
      for (let i = 0; i < 4; i++) {
        emitBox(R, wardX + 0.08 + i * 0.16, 1.38, wardZ + 0.1, 0.07, 0.62, 0.28, shirtCols[i], 'fabric');
      }
    }

    // 5) Freestanding Panoramic Marble Spa Soaking Bathtub with Visible Glowing Aqua Water!
    // Placed on a raised marble spa plinth near South-West glass (or North-West if available)
    const tubSpots = [
      { x: xMin + 1.55, z: zMax - 1.65, turn: 1 },
      { x: xMin + 1.55, z: zMin + 1.65, turn: 1 },
      { x: midX, z: zMax - 1.55, turn: 1 },
    ];
    for (const ts of tubSpots) {
      if (canPlaceSkyProp(R, ts.x, ts.z, 1.95, 1.15)) {
        emitBox(R, ts.x, 0.03, ts.z, 2.08, 0.06, 1.24, MARBLE, 'stone');
        emitBox(R, ts.x, 0.064, ts.z, 2.12, 0.015, 1.28, BRASS, 'metal');
        drawSoakingBathtub(localRoom(R, ts.x, ts.z, ts.turn), 0, 0, 1.76, 0.84, 0, true);
        break;
      }
    }

    // 6) Champagne Sky Bar in South-East or South flank (never overlapping bathtub or lift!)
    const barSpots = [
      { x: Math.min(1.05, xMax - 1.2), z: zMax - 2.0, len: 2.6 },
      { x: Math.min(1.05, xMax - 1.2), z: zMin + 2.0, len: 2.6 },
      { x: xMax - 1.25, z: 0, len: 3.0 },
    ];
    for (const bs of barSpots) {
      if (drawSkyBar(R, bs.x, bs.z, bs.len, GOLD, WALNUT)) break;
    }

    // 7) Interactive [E] Penthouse Rest Station (+60 HP)
    const st = pickSafeSkyStationPos(R, bedX - 1.65, 0.95);
    emitStation(R, {
      ...st,
      rest: hasBed ? { kind: 'bed', x: bedX - 0.04, z: bedZ + 0.46, yaw: -Math.PI / 2, height: 0.64 } : null,
      prompt: '[E] Rest in the Presidential Penthouse (+60 HP)',
      toast: placedSpa
        ? 'Enjoyed the 360° Penthouse & rooftop marble spa bath! (+60 HP)'
        : 'Cloud-high slumber overlooking the entire city skyline! (+60 HP)',
      heal: 60,
    });
  } else if (cat === 'tech') {
    // EXECUTIVE AI COMMAND & QUANTUM BOARDROOM
    tryPlaceSkyWC(R, false);
    // Glowing Holographic Quantum Core Table in center
    if (skyPropSolid(R, midX, 0, 2.2, 1.6, 1.2)) {
      emitBox(R, midX, 0.42, 0, 2.05, 0.84, 1.38, INK, 'metal');
      emitBox(R, midX, 0.86, 0, 2.12, 0.05, 1.44, CYAN_GLOW, 'glow');
      emitBox(R, midX, 1.34, 0, 0.96, 0.05, 0.96, CYAN_GLOW, 'ring');
      emitBox(R, midX, 1.54, 0, 0.62, 0.04, 0.62, GOLD, 'ring');
      emitBox(R, midX, 1.44, 0, 0.32, 0.32, 0.32, CYAN_GLOW, 'orb');
    }
    // Glass Robot Prototype Pod
    const podX = xMin + 1.25, podZ = 0;
    if (skyPropSolid(R, podX, podZ, 1.25, 1.25, 2.55)) {
      emitBox(R, podX, 0.14, podZ, 1.18, 0.28, 1.18, INK, 'round');
      emitBox(R, podX, 0.3, podZ, 1.06, 0.05, 1.06, CYAN_GLOW, 'glow');
      emitBox(R, podX, 1.38, podZ, 1.08, 2.08, 1.08, GLASS_SHOWER, 'glass');
      emitBox(R, podX, 2.45, podZ, 1.18, 0.14, 1.18, CHROME, 'round');
      // Robot humanoid silhouette inside pod
      emitBox(R, podX, 0.72, podZ, 0.34, 0.62, 0.22, CHROME, 'metal');
      emitBox(R, podX, 1.32, podZ, 0.44, 0.56, 0.26, PORCELAIN, 'metal');
      emitBox(R, podX, 1.76, podZ, 0.26, 0.26, 0.26, PORCELAIN, 'orb');
      emitBox(R, podX + 0.11, 1.78, podZ, 0.06, 0.08, 0.22, CYAN_GLOW, 'glow');
    }
    emitScreen(R, { x: xMin + 0.52, y: 1.85, z: Math.min(zMax - 1.8, 2.1), w: 2.0, h: 1.05, yaw: Math.PI / 2, role: 'tech_holo', title: brandName });
    drawSkyBar(R, midX, zMax - 1.35, 2.4, CYAN_GLOW, INK);
    const st = pickSafeSkyStationPos(R, midX + 1.35, 0);
    emitStation(R, {
      ...st,
      prompt: '[E] Activate Aether AI Quantum Core',
      toast: 'Quantum AI Core synchronized at 99.9% citywide!',
      screenRole: 'tech_holo',
    });
  } else if (cat === 'karaoke') {
    // VIP PENTHOUSE KARAOKE PARTY SUITE
    tryPlaceSkyWC(R, false);
    // Giant karaoke_tv lyrics screen on West skyline wall + neon stage + twin standing mics
    const stageX = xMin + 1.05;
    emitScreen(R, { x: xMin + 0.52, y: 1.82, z: 0, w: 2.6, h: 1.35, yaw: Math.PI / 2, role: 'karaoke_tv', title: brandName });
    emitBox(R, stageX, 0.08, 0, 1.15, 0.16, 3.2, 0x25144a, 'metal');
    emitBox(R, stageX + 0.58, 0.12, 0, 0.05, 0.06, 3.2, NEON_PINK, 'glow');
    for (const mz of [-0.72, 0.72]) {
      emitBox(R, stageX + 0.2, 0.06, mz, 0.28, 0.06, 0.28, INK, 'round');
      emitBox(R, stageX + 0.2, 0.72, mz, 0.035, 1.28, 0.035, CHROME, 'round');
      emitBox(R, stageX + 0.2, 1.38, mz, 0.09, 0.14, 0.09, GOLD, 'orb');
    }
    // U-shaped neon velvet sofas + glowing cocktail table
    drawSkySofa(R, midX + 0.4, -2.05, 1, 0x521d74, NEON_PINK);
    drawSkySofa(R, midX + 0.4, 2.05, -1, 0x521d74, CYAN_GLOW);
    if (skyPropSolid(R, midX + 0.3, 0, 1.15, 1.65, 0.65)) {
      emitBox(R, midX + 0.3, 0.28, 0, 1.08, 0.48, 1.56, INK, 'metal');
      emitBox(R, midX + 0.3, 0.54, 0, 1.12, 0.05, 1.6, GLASS_SHOWER, 'glass');
      emitBox(R, midX + 0.3, 0.51, 0, 1.0, 0.03, 1.48, NEON_PINK, 'glow');
    }
    // Spinning disco mirror ball + colorful disco lights!
    emitBox(R, midX, H - 0.72, 0, 0.52, 0.52, 0.52, CHROME, 'orb');
    emitDisco(R, { x: midX - 0.8, y: H - 0.4, z: -1.4, color: NEON_PINK });
    emitDisco(R, { x: midX + 0.6, y: H - 0.4, z: 0, color: CYAN_GLOW });
    emitDisco(R, { x: midX - 0.8, y: H - 0.4, z: 1.4, color: GOLD });
    const st = pickSafeSkyStationPos(R, midX + 1.1, 0);
    emitStation(R, {
      ...st,
      prompt: '[E] Sing at the Rooftop VIP Karaoke Penthouse',
      toast: 'Dazzling disco lights — a perfect 100 score above the clouds!',
      screenRole: 'karaoke_tv',
      discoBoost: true,
    });
  } else if (cat === 'clinic') {
    // SKY RECOVERY GARDEN & VIP WELLNESS SUITE
    let placedWard = false;
    if (canPlaceRoom(R, xMin + 3.05, 0, 5.2, 4.2, 1)) {
      placedWard = buildHospitalWardRoom(R, xMin + 3.05, 0, 1, {
        stationPrompt: '[E] Rooftop Wellness Recovery Therapy (+80 HP)',
        stationToast: 'Crisp sky-deck air and advanced medical care restore you! (+80 HP)',
        heal: 80,
      });
    }
    if (!placedWard) {
      tryPlaceSkyWC(R, false);
      // Panoramic VIP recovery bed + glowing ECG display
      if (skyPropSolid(R, midX - 0.4, 0, 1.3, 2.15, 0.9)) {
        emitBox(R, midX - 0.4, 0.35, 0, 1.18, 0.24, 2.04, CHROME, 'metal');
        emitBox(R, midX - 0.4, 0.55, 0, 1.08, 0.2, 1.94, PORCELAIN, 'cushion');
        emitBox(R, midX - 0.4, 0.67, 0.35, 1.1, 0.1, 1.0, TEAL_MED, 'fabric');
        emitBox(R, midX - 0.4, 0.72, -0.68, 0.7, 0.18, 0.36, LINEN, 'cushion');
      }
      const st = pickSafeSkyStationPos(R, midX + 0.9, 0);
      emitStation(R, {
        ...st,
        prompt: '[E] Rooftop Wellness Recovery Therapy (+80 HP)',
        toast: 'Full vitality restored in the cloud-top healing garden! (+80 HP)',
        heal: 80,
        screenRole: 'clinic_xray',
      });
    }
    emitScreen(R, { x: xMin + 0.52, y: 1.8, z: zMax - 1.9, w: 1.7, h: 0.92, yaw: Math.PI / 2, role: 'clinic_xray', title: brandName });
    drawSkyPlanter(R, xMin + 0.95, zMin + 0.95);
    drawSkyPlanter(R, xMin + 0.95, zMax - 0.95);
  } else if (cat === 'cinema') {
    // STARLIGHT VIP PRIVATE SCREENING THEATER
    tryPlaceSkyWC(R, false);
    emitScreen(R, { x: xMin + 0.52, y: 1.85, z: 0, w: 2.8, h: 1.42, yaw: Math.PI / 2, role: 'cinema_screen', title: brandName });
    // Twin velvet VIP recliner rows facing the giant screen
    for (const rx of [midX - 0.15, Math.min(1.15, midX + 1.35)]) {
      if (skyPropSolid(R, rx, 0, 0.96, 2.65, 1.05)) {
        emitBox(R, rx, 0.24, 0, 0.92, 0.34, 2.58, 0x7c1828, 'cushion');
        emitBox(R, rx + 0.36, 0.68, 0, 0.22, 0.68, 2.58, 0x8f1e30, 'cushion');
        for (const az of [-1.22, 0, 1.22]) {
          emitBox(R, rx, 0.5, az, 0.88, 0.2, 0.16, WALNUT, 'wood');
          emitBox(R, rx - 0.24, 0.62, az, 0.1, 0.04, 0.1, BRASS, 'round');
        }
      }
    }
    // Champagne & Popcorn Sky Bar
    drawSkyBar(R, midX, zMax - 1.3, 2.2, GOLD, 0x421a28);
    const st = pickSafeSkyStationPos(R, midX + 0.7, 1.8);
    emitStation(R, {
      ...st,
      prompt: '[E] Watch the Starlight VIP Screening',
      toast: 'Immersive Dolby Atmos sound beneath the starlit sky!',
      screenRole: 'cinema_screen',
    });
  } else if (cat === 'bank') {
    // EXECUTIVE BOARDROOM & GOLD RESERVE SKY VAULT
    let placedOffice = false;
    if (canPlaceRoom(R, xMin + 2.75, zMin + 2.15, 4.6, 3.4, 0)) {
      placedOffice = buildOfficeOrBoardroom(R, xMin + 2.75, zMin + 2.15, 0, { mode: 'conference', accentHex: GOLD });
    }
    tryPlaceSkyWC(R, false);
    // Illuminated 24K Gold Bullion Reserve Vitrine + Steel Vault Door Ring
    const vx = midX, vz = placedOffice ? Math.min(zMax - 1.8, 1.9) : 0;
    if (skyPropSolid(R, vx, vz, 1.4, 1.4, 1.95)) {
      emitBox(R, vx, 0.45, vz, 1.28, 0.9, 1.28, INK, 'stone');
      emitBox(R, vx, 0.92, vz, 1.32, 0.05, 1.32, GOLD, 'metal');
      emitBox(R, vx, 1.42, vz, 1.18, 0.95, 1.18, GLASS_SHOWER, 'glass');
      // Stacked 24K gold bullion pyramid
      for (let row = 0; row < 3; row++) {
        for (let k = 0; k < 3 - row; k++) {
          emitBox(R, vx + (k - (2 - row) / 2) * 0.24, 1.02 + row * 0.12, vz, 0.2, 0.1, 0.44, GOLD, 'metal');
        }
      }
      emitBox(R, vx, 1.36, vz, 0.56, 0.04, 0.56, GOLD, 'glow');
    }
    // Massive vault wheel decorative emblem on west glass frame column
    emitBox(R, xMin + 0.56, 1.55, 0, 0.12, 1.3, 1.3, STEEL, 'metal');
    emitBox(R, xMin + 0.65, 1.55, 0, 0.95, 0.08, 0.95, BRASS, 'ring', 0, Math.PI / 2);
    emitScreen(R, { x: xMin + 0.54, y: 1.85, z: Math.min(zMax - 1.7, 2.0), w: 1.75, h: 0.92, yaw: Math.PI / 2, role: 'bank_rates', title: brandName });
    const st = pickSafeSkyStationPos(R, vx + 1.1, vz);
    emitStation(R, {
      ...st,
      prompt: '[E] Inspect the Rooftop 24K Gold Reserve Vault',
      toast: 'Aether 9999 Gold Reserve secured under 24/7 vault protection!',
      screenRole: 'bank_rates',
    });
  } else if (cat === 'arcade') {
    // NEON ESPORTS FINALS SKY ARENA
    tryPlaceSkyWC(R, false);
    emitScreen(R, { x: xMin + 0.52, y: 1.88, z: 0, w: 2.5, h: 1.3, yaw: Math.PI / 2, role: 'arcade_screen', title: brandName });
    // Facing twin 3-PC Esports Battle Desks + RGB monitors + gaming chairs
    for (const side of [-1, 1]) {
      const bz = side * 1.42;
      if (skyPropSolid(R, midX, bz, 2.45, 0.92, 1.25)) {
        emitBox(R, midX, 0.39, bz, 2.38, 0.78, 0.72, INK, 'metal');
        emitBox(R, midX, 0.79, bz, 2.42, 0.04, 0.76, side < 0 ? CYAN_GLOW : NEON_PINK, 'glow');
        for (const px of [-0.75, 0, 0.75]) {
          emitBox(R, midX + px, 1.04, bz - side * 0.14, 0.52, 0.34, 0.05, INK, 'metal');
          emitBox(R, midX + px, 1.04, bz - side * 0.1, 0.46, 0.28, 0.02, side < 0 ? CYAN_GLOW : NEON_PINK, 'glow');
          // Neon gaming chair
          emitBox(R, midX + px, 0.44, bz + side * 0.56, 0.44, 0.12, 0.44, side < 0 ? 0x26489c : 0x8e2268, 'cushion');
          emitBox(R, midX + px, 0.86, bz + side * 0.74, 0.42, 0.74, 0.1, side < 0 ? 0x26489c : 0x8e2268, 'cushion');
        }
      }
    }
    // Golden Championship Trophy pedestal
    if (skyPropSolid(R, midX + 1.65, 0, 0.75, 0.75, 1.5)) {
      emitBox(R, midX + 1.65, 0.45, 0, 0.64, 0.9, 0.64, INK, 'metal');
      emitBox(R, midX + 1.65, 1.12, 0, 0.32, 0.36, 0.32, GOLD, 'orb');
      emitBox(R, midX + 1.65, 1.35, 0, 0.42, 0.06, 0.42, GOLD, 'ring');
    }
    emitDisco(R, { x: midX, y: H - 0.4, z: -1.4, color: CYAN_GLOW });
    emitDisco(R, { x: midX, y: H - 0.4, z: 1.4, color: NEON_PINK });
    const st = pickSafeSkyStationPos(R, midX, 0);
    emitStation(R, {
      ...st,
      prompt: '[E] Compete in the Sky Esports Finals',
      toast: 'Decisive victory — the Aether Esports Championship trophy is yours!',
      screenRole: 'arcade_screen',
      discoBoost: true,
    });
  } else if (cat === 'florist') {
    // GLASS SKY BOTANICAL CONSERVATORY
    // Tiered Orchid, Cherry Blossom & Bonsai Garden Centerpiece
    if (skyPropSolid(R, midX - 0.3, 0, 2.2, 2.2, 2.3)) {
      emitBox(R, midX - 0.3, 0.26, 0, 2.1, 0.52, 2.1, MARBLE, 'round');
      emitBox(R, midX - 0.3, 0.58, 0, 1.5, 0.24, 1.5, 0x4c3626, 'round');
      // Sculpted bonsai / cherry blossom trunk & blooming canopy
      emitBox(R, midX - 0.3, 1.25, 0, 0.24, 1.2, 0.24, WALNUT, 'round');
      const blooms = [0xff9ec8, 0xffc6e0, 0x52b878, 0xffd670, 0x8ef0a8];
      for (let k = 0; k < 7; k++) {
        const a = k * 0.9, r = 0.25 + (k % 3) * 0.24;
        emitBox(R, midX - 0.3 + Math.cos(a) * r, 1.75 + (k % 2) * 0.26, Math.sin(a) * r,
          0.54, 0.38, 0.54, blooms[k % blooms.length], 'leaf', a);
      }
    }
    // Marble potting sink & floral tea lounge
    drawSkyBar(R, xMin + 0.95, 0, 2.8, 0x72f0a8, 0x456e54);
    drawSkyTableSet(R, midX + 0.4, zMax - 1.6, 0x5aa372, OAK);
    drawSkyPlanter(R, xMin + 0.95, zMin + 0.95);
    drawSkyPlanter(R, xMin + 0.95, zMax - 0.95);
    emitScreen(R, { x: xMin + 0.52, y: 1.8, z: zMin + 1.85, w: 1.65, h: 0.88, yaw: Math.PI / 2, role: 'florist_board', title: brandName });
    const st = pickSafeSkyStationPos(R, midX + 1.15, 0);
    emitStation(R, {
      ...st,
      prompt: '[E] Sip Floral Tea in the Glass Sky Conservatory (+35 HP)',
      toast: 'Fragrant orchids and cherry blossoms bring total serenity! (+35 HP)',
      heal: 35,
    });
  } else if (cat === 'fashion') {
    // SKY RUNWAY & VIP STYLING ATELIER
    // Illuminated central catwalk runway (flat walkable platform y <= 0.08m, 0 collision!)
    const catLen = Math.max(3.6, Math.min(7.2, spanD - 2.4));
    emitBox(R, midX, 0.04, 0, 1.55, 0.08, catLen, PORCELAIN, 'stone');
    emitBox(R, midX - 0.78, 0.06, 0, 0.05, 0.05, catLen, GOLD, 'glow');
    emitBox(R, midX + 0.78, 0.06, 0, 0.05, 0.05, catLen, GOLD, 'glow');
    // Dressed couture mannequins on glowing plinths along West skyline
    for (const mz of [-1.4, 0, 1.4]) {
      const mx = xMin + 1.05;
      if (skyPropSolid(R, mx, mz, 0.75, 0.75, 1.9)) {
        emitBox(R, mx, 0.16, mz, 0.68, 0.32, 0.68, MARBLE, 'round');
        emitBox(R, mx, 0.34, mz, 0.62, 0.04, 0.62, GOLD, 'glow');
        emitBox(R, mx, 0.72, mz, 0.14, 0.72, 0.14, BRASS, 'round');
        emitBox(R, mx, 1.24, mz, 0.42, 0.68, 0.28, [0xc83e68, 0x2c4a82, 0xe2b45a][Math.abs(Math.round(mz))], 'cushion');
        emitBox(R, mx, 1.68, mz, 0.22, 0.24, 0.22, PORCELAIN, 'orb');
      }
    }
    // Try placing real walk-in Fitting Room Pair in North/South wing
    if (!buildFittingRoomPair(R, midX, zMin + 1.55, 0, { withStation: false })) {
      drawSkySofa(R, midX, zMin + 1.35, 1, 0x8e4c6a, GOLD);
    }
    drawSkySofa(R, midX, zMax - 1.35, -1, 0x8e4c6a, GOLD);
    emitScreen(R, { x: xMin + 0.52, y: 1.9, z: zMax - 1.8, w: 1.75, h: 0.92, yaw: Math.PI / 2, role: 'fashion_board', title: brandName });
    const st = pickSafeSkyStationPos(R, midX, 0);
    emitStation(R, {
      ...st,
      prompt: '[E] Walk the Rooftop Couture Runway',
      toast: 'Camera flashes dazzle — a show-stopping Haute Couture runway walk!',
      screenRole: 'fashion_board',
    });
  } else if (cat === 'jewelry') {
    // ROYAL COLLECTOR'S DIAMOND VAULT & CHAMPAGNE SALON
    tryPlaceSkyWC(R, false);
    // Central Royal Diamond Crown Vitrine + flanking gem vitrines
    const vitrines = [
      { x: midX, z: 0, gemCol: CYAN_GLOW, crown: true },
      { x: midX, z: -1.85, gemCol: 0xff426a, crown: false },
      { x: midX, z: 1.85, gemCol: 0x48f29c, crown: false },
    ];
    for (const v of vitrines) {
      if (skyPropSolid(R, v.x, v.z, 1.15, 1.15, 1.95)) {
        emitBox(R, v.x, 0.48, v.z, 1.02, 0.96, 1.02, 0x1e2030, 'stone');
        emitBox(R, v.x, 0.98, v.z, 1.06, 0.05, 1.06, GOLD, 'metal');
        emitBox(R, v.x, 1.48, v.z, 0.94, 0.94, 0.94, GLASS_SHOWER, 'glass');
        emitBox(R, v.x, 1.12, v.z, 0.44, 0.24, 0.44, 0x521628, 'cushion');
        if (v.crown) {
          emitBox(R, v.x, 1.32, v.z, 0.34, 0.14, 0.34, GOLD, 'ring');
          emitBox(R, v.x, 1.46, v.z, 0.2, 0.22, 0.2, CYAN_GLOW, 'orb');
          emitBox(R, v.x, 1.46, v.z, 0.14, 0.14, 0.14, CYAN_GLOW, 'glow');
        } else {
          emitBox(R, v.x, 1.34, v.z, 0.22, 0.22, 0.22, v.gemCol, 'orb');
          emitBox(R, v.x, 1.34, v.z, 0.14, 0.14, 0.14, v.gemCol, 'glow');
        }
      }
    }
    drawSkyBar(R, xMin + 0.95, 0, 2.8, GOLD, 0x1e2030);
    emitScreen(R, { x: xMin + 0.52, y: 1.88, z: zMax - 1.8, w: 1.75, h: 0.92, yaw: Math.PI / 2, role: 'jewelry_showcase', title: brandName });
    const st = pickSafeSkyStationPos(R, midX + 1.05, 0);
    emitStation(R, {
      ...st,
      prompt: '[E] Admire the Royal Diamond Crown',
      toast: 'The 24K royal diamond gleams brilliantly beneath the skyline!',
      screenRole: 'jewelry_showcase',
    });
  } else if (cat === 'media') {
    // SKYLINE PENTHOUSE BROADCAST STUDIO
    tryPlaceSkyWC(R, false);
    emitScreen(R, { x: xMin + 0.52, y: 1.88, z: 0, w: 2.4, h: 1.25, yaw: Math.PI / 2, role: 'media_onair', title: brandName });
    // Curved News Anchor Broadcast Desk facing panoramic view
    if (skyPropSolid(R, midX - 0.2, 0, 1.05, 2.65, 1.05)) {
      emitBox(R, midX - 0.2, 0.44, 0, 0.92, 0.88, 2.58, 0x1d253c, 'metal');
      emitBox(R, midX - 0.2, 0.9, 0, 1.0, 0.06, 2.64, GLASS_SHOWER, 'glass');
      emitBox(R, midX + 0.28, 0.22, 0, 0.04, 0.06, 2.42, 0xff3656, 'glow');
      emitBox(R, midX + 0.28, 0.72, 0, 0.04, 0.05, 2.42, CYAN_GLOW, 'glow');
      // Studio laptops & anchor microphones
      for (const az of [-0.65, 0.65]) {
        emitBox(R, midX - 0.25, 0.98, az, 0.26, 0.04, 0.34, CHROME, 'metal');
        emitBox(R, midX - 0.05, 1.06, az, 0.04, 0.22, 0.04, INK, 'round');
      }
    }
    // Twin Rolling Studio Cameras with glowing red ON-AIR tally LEDs
    for (const cz of [-1.25, 1.25]) {
      const camX = Math.min(1.15, midX + 1.35);
      if (skyPropSolid(R, camX, cz, 0.65, 0.65, 1.6)) {
        emitBox(R, camX, 0.65, cz, 0.12, 1.25, 0.12, INK, 'round');
        emitBox(R, camX, 1.36, cz, 0.46, 0.28, 0.26, INK, 'metal');
        emitBox(R, camX - 0.28, 1.36, cz, 0.18, 0.18, 0.18, CHROME, 'round');
        emitBox(R, camX, 1.54, cz, 0.08, 0.06, 0.08, 0xff2444, 'glow');
      }
    }
    const st = pickSafeSkyStationPos(R, midX + 0.8, 0);
    emitStation(R, {
      ...st,
      prompt: '[E] Go Live from the Skyline Broadcast Studio',
      toast: '● ON AIR — Live panoramic broadcast across Aether Metropolis!',
      screenRole: 'media_onair',
    });
  } else if (cat === 'bakery' || cat === 'patisserie' || cat === 'cafe' || cat === 'ramen' || cat === 'izakaya') {
    // PANORAMIC SKY BISTRO / PATISSERIE / ROASTERY / LANTERN RAMEN / IZAKAYA GRILL
    tryPlaceSkyWC(R, false);
    const cfg = {
      bakery:     { screen: 'bakery_menu', barCol: 0x7c4a28, glowCol: GOLD, prompt: '[E] Savor Rooftop French Butter Croissant (+40 HP)', toast: 'Warm flaky croissant rich with French butter! (+40 HP)' },
      patisserie: { screen: 'patisserie_menu', barCol: 0xb87692, glowCol: 0xffa8cc, prompt: '[E] Enjoy Sky Afternoon Tea & Macarons (+40 HP)', toast: 'Delicate floral tea and French pastries above the clouds! (+40 HP)' },
      cafe:       { screen: 'cafe_menu', barCol: 0x5c3826, glowCol: WARM_LIGHT, prompt: '[E] Savor Rooftop Pour-Over Coffee (+40 HP)', toast: 'Aromatic artisan roast savored high above the skyline! (+40 HP)' },
      ramen:      { screen: 'ramen_menu', barCol: 0x6e261d, glowCol: 0xff7a38, prompt: '[E] Enjoy Steaming Rooftop Ramen (+40 HP)', toast: 'Rich Tonkotsu broth warms your soul in the sky breeze! (+40 HP)' },
      izakaya:    { screen: 'izakaya_menu', barCol: 0x4f2a20, glowCol: 0xffa642, prompt: '[E] Savor Rooftop Yakitori & Warm Sake (+40 HP)', toast: 'Charcoal-grilled skewers paired with smooth warm sake! (+40 HP)' },
    }[cat];

    // Signature display counter / ramen & grill bar along West skyline
    drawSkyBar(R, xMin + 0.98, 0, Math.min(3.8, spanD - 3.0), cfg.glowCol, cfg.barCol);
    // Glass dome pastry vitrine OR glowing ramen/izakaya paper lanterns
    if (cat === 'ramen' || cat === 'izakaya') {
      for (let i = -1; i <= 1; i++) {
        emitBox(R, xMin + 1.1, H - 0.85, i * 1.15, 0.36, 0.44, 0.36, 0xff4632, 'orb');
        emitBox(R, xMin + 1.1, H - 0.85, i * 1.15, 0.24, 0.32, 0.24, WARM_LIGHT, 'glow');
      }
    } else {
      emitBox(R, xMin + 0.98, 1.32, 0, 0.56, 0.48, 1.35, GLASS_SHOWER, 'glass');
      for (let i = -1; i <= 1; i++) {
        emitBox(R, xMin + 0.98, 1.2, i * 0.38, 0.24, 0.16, 0.24, cat === 'patisserie' ? 0xff9ec8 : 0xe5a44c, 'orb');
      }
    }
    emitScreen(R, { x: xMin + 0.52, y: 1.9, z: zMax - 1.8, w: 1.75, h: 0.92, yaw: Math.PI / 2, role: cfg.screen, title: brandName });
    drawSkyTableSet(R, midX + 0.45, -1.65, cfg.barCol, OAK);
    drawSkyTableSet(R, midX + 0.45, 1.65, cfg.barCol, OAK);
    const st = pickSafeSkyStationPos(R, midX + 0.45, 0);
    emitStation(R, { ...st, prompt: cfg.prompt, toast: cfg.toast, heal: 40 });
  } else if (cat === 'bookstore') {
    // SKY GLASS LIBRARY & READING CONSERVATORY
    tryPlaceSkyWC(R, false);
    // Tall walnut bookcases along North & South flanks
    for (const side of [-1, 1]) {
      const bz = side * Math.min(zMax - 1.25, 2.55);
      if (skyPropSolid(R, midX, bz, 2.6, 0.56, 2.25)) {
        emitBox(R, midX, 1.1, bz, 2.52, 2.2, 0.48, WALNUT, 'wood');
        for (let r = 0; r < 4; r++) {
          emitBox(R, midX, 0.4 + r * 0.46, bz - side * 0.08, 2.34, 0.3, 0.32, [0x823028, 0x2a546e, 0x356b4c, 0xc29042][r], 'matte');
        }
      }
    }
    // Central reading table with glowing green banker's lamps
    if (skyPropSolid(R, midX, 0, 1.95, 1.15, 1.0)) {
      emitBox(R, midX, 0.39, 0, 1.88, 0.78, 1.04, WALNUT, 'wood');
      for (const lx of [-0.55, 0.55]) {
        emitBox(R, midX + lx, 0.96, 0, 0.05, 0.32, 0.05, BRASS, 'round');
        emitBox(R, midX + lx, 1.12, 0, 0.28, 0.12, 0.16, 0x38d878, 'glow');
      }
    }
    emitScreen(R, { x: xMin + 0.52, y: 1.85, z: 0, w: 1.75, h: 0.92, yaw: Math.PI / 2, role: 'bookstore_board', title: brandName });
    const st = pickSafeSkyStationPos(R, midX + 1.3, 0);
    emitStation(R, {
      ...st,
      prompt: '[E] Read in the Cloud-Top Glass Library (+25 HP)',
      toast: 'A captivating book in serene sky-high quiet refreshes your mind! (+25 HP)',
      heal: 25,
    });
  } else if (cat === 'vinyl') {
    // SKY HI-FI VINYL LISTENING BAR
    tryPlaceSkyWC(R, false);
    // Audiophile Hi-Fi Console + Twin Brass Turntables + Monumental Horn Speakers
    const cxH = xMin + 1.08;
    if (skyPropSolid(R, cxH, 0, 0.92, 3.2, 1.4)) {
      emitBox(R, cxH, 0.44, 0, 0.78, 0.88, 2.2, WALNUT, 'wood');
      for (const tz of [-0.56, 0.56]) {
        emitBox(R, cxH, 0.92, tz, 0.48, 0.08, 0.48, INK, 'metal');
        emitBox(R, cxH, 0.98, tz, 0.36, 0.03, 0.36, GOLD, 'round');
      }
      // Glowing vacuum tube amp in center
      emitBox(R, cxH, 0.96, 0, 0.32, 0.16, 0.32, BRASS, 'metal');
      emitBox(R, cxH, 1.1, 0, 0.2, 0.12, 0.2, 0xff9a38, 'glow');
      // Twin monumental wooden horn speakers
      for (const sz of [-1.38, 1.38]) {
        emitBox(R, cxH, 0.68, sz, 0.64, 1.36, 0.58, WALNUT, 'wood');
        emitBox(R, cxH + 0.3, 0.94, sz, 0.08, 0.42, 0.42, GOLD, 'ring', 0, Math.PI / 2);
      }
    }
    drawSkySofa(R, midX + 0.65, 0, 1, 0x5c3688, GOLD);
    emitScreen(R, { x: xMin + 0.52, y: 1.88, z: zMax - 1.8, w: 1.75, h: 0.92, yaw: Math.PI / 2, role: 'vinyl_board', title: brandName });
    emitDisco(R, { x: midX, y: H - 0.4, z: 0, color: 0xc288ff });
    const st = pickSafeSkyStationPos(R, midX + 0.1, 1.2);
    emitStation(R, {
      ...st,
      prompt: '[E] Listen to Rooftop Hi-Fi Vinyl (+25 HP)',
      toast: 'Warm analog sound resonates softly above the clouds! (+25 HP)',
      heal: 25,
    });
  } else if (cat === 'dojo') {
    // OPEN-AIR SKY DOJO MEDITATION PAVILION
    // Raised golden tatami arena (flat walkable y <= 0.06m)
    emitBox(R, midX, 0.03, 0, Math.min(4.2, westW - 0.6), 0.06, Math.min(5.0, spanD - 2.4), 0xd2b478, 'fabric');
    // Ornate Katana Display Stand & Calligraphy Scroll on West wall
    const kx = xMin + 0.92;
    if (skyPropSolid(R, kx, 0, 0.72, 1.65, 1.45)) {
      emitBox(R, kx, 0.36, 0, 0.52, 0.72, 1.48, WALNUT, 'wood');
      emitBox(R, kx, 0.92, 0, 0.08, 0.06, 1.32, CHROME, 'metal');
      emitBox(R, kx, 1.12, 0, 0.08, 0.06, 1.18, GOLD, 'metal');
    }
    emitScreen(R, { x: xMin + 0.52, y: 2.02, z: 0, w: 1.55, h: 1.05, yaw: Math.PI / 2, role: 'dojo_scroll', title: brandName });
    // Meditation zabuton cushions
    for (const zz of [-1.1, 0, 1.1]) {
      emitBox(R, midX + 0.35, 0.09, zz, 0.66, 0.1, 0.66, 0x822824, 'cushion');
    }
    // Stone cleansing basin (temizuya) in North-West corner
    const tx = xMin + 1.1, tz = zMin + 1.2;
    if (skyPropSolid(R, tx, tz, 0.8, 0.8, 0.95)) {
      emitBox(R, tx, 0.42, tz, 0.72, 0.84, 0.72, 0x5c6268, 'stone');
      emitBox(R, tx, 0.86, tz, 0.56, 0.05, 0.56, AQUA, 'glass');
    }
    const st = pickSafeSkyStationPos(R, midX + 0.4, 0);
    emitStation(R, {
      ...st,
      prompt: '[E] Meditate & Practice Swordsmanship in the Clouds (+35 HP)',
      toast: 'Still mind like water, overflowing inner focus atop the tower! (+35 HP)',
      heal: 35,
    });
  } else {
    // GALLERY (and fallback): SKY SCULPTURE & LIGHT ART CONSERVATORY
    tryPlaceSkyWC(R, false);
    // 3 illuminated museum sculpture pedestals
    const scPos = [
      { x: midX - 0.4, z: 0, col: CYAN_GLOW, shape: 'ring' },
      { x: midX - 0.4, z: -2.0, col: GOLD, shape: 'orb' },
      { x: midX - 0.4, z: 2.0, col: NEON_PINK, shape: 'orb' },
    ];
    for (const sp of scPos) {
      if (skyPropSolid(R, sp.x, sp.z, 1.0, 1.0, 2.0)) {
        emitBox(R, sp.x, 0.48, sp.z, 0.88, 0.96, 0.88, PORCELAIN, 'stone');
        emitBox(R, sp.x, 0.98, sp.z, 0.92, 0.04, 0.92, BRASS, 'metal');
        if (sp.shape === 'ring') {
          emitBox(R, sp.x, 1.48, sp.z, 0.72, 0.08, 0.72, GOLD, 'ring', 0, Math.PI / 3);
          emitBox(R, sp.x, 1.48, sp.z, 0.34, 0.34, 0.34, sp.col, 'orb');
        } else {
          emitBox(R, sp.x, 1.46, sp.z, 0.46, 0.62, 0.46, sp.col, 'orb');
        }
        emitBox(R, sp.x, 1.02, sp.z, 0.52, 0.03, 0.52, sp.col, 'glow');
      }
    }
    // Velvet museum viewing bench
    if (skyPropSolid(R, midX + 1.0, 0, 0.72, 2.2, 0.6)) {
      emitBox(R, midX + 1.0, 0.24, 0, 0.64, 0.32, 2.12, 0x3b4868, 'cushion');
      emitBox(R, midX + 1.0, 0.06, 0, 0.56, 0.12, 1.98, BRASS, 'metal');
    }
    emitScreen(R, { x: xMin + 0.52, y: 1.88, z: 0, w: 1.85, h: 0.96, yaw: Math.PI / 2, role: 'gallery_board', title: brandName });
    const st = pickSafeSkyStationPos(R, midX + 0.45, 0);
    emitStation(R, {
      ...st,
      prompt: '[E] Admire the Sky Light-Sculpture Collection',
      toast: 'Contemporary light sculptures illuminate the Aether skyline!',
      screenRole: 'gallery_board',
    });
  }

  // Emit shared panoramic rug & sculpted ceiling halo AFTER room placement so 0 partition walls ever clip!
  emitCenterRugAndHalo();

  // Far-East panoramic viewing planters when Sky Floor wraps 360° around the lift
  if (wrapLift && xMax >= 10.6) {
    drawSkyPlanter(R, xMax - 0.95, zMin + 0.95);
    drawSkyPlanter(R, xMax - 0.95, zMax - 0.95);
  }

  return true;
}
