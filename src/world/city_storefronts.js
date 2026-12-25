// Thành Phố Aether — Category-Specific 3D Storefront & Rooftop Architecture Kits
// Builds unmistakable street-level & rooftop 3D signature architecture across all 20 venue
// categories (incl. Bakery, Jewelry & Karaoke) using <= 10 InstancedMesh draw calls, strict
// front/back doorway clearance, clean setDetailed() swap, zero-allocation update(), and dispose().

import { mergeStaticParts } from './world_map.js';

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const fin = (v, fb = 0) => (Number.isFinite(v) ? v : fb);

function tintHex(hex, mul) {
  const h = (Number.isFinite(hex) ? hex : 0xffffff) >>> 0;
  const r = clamp(Math.round(((h >> 16) & 255) * mul), 0, 255);
  const g = clamp(Math.round(((h >> 8) & 255) * mul), 0, 255);
  const b = clamp(Math.round((h & 255) * mul), 0, 255);
  return (r << 16) | (g << 8) | b;
}

function mixHex(a, b, f) {
  const ha = (Number.isFinite(a) ? a : 0xffffff) >>> 0;
  const hb = (Number.isFinite(b) ? b : 0xffffff) >>> 0;
  const k = clamp(f, 0, 1);
  const r = Math.round(((ha >> 16) & 255) * (1 - k) + ((hb >> 16) & 255) * k);
  const g = Math.round(((ha >> 8) & 255) * (1 - k) + ((hb >> 8) & 255) * k);
  const bl = Math.round((ha & 255) * (1 - k) + (hb & 255) * k);
  return (r << 16) | (g << 8) | bl;
}

// Deterministic per-tower hash in [0, 1)
function towerHash(seed, salt) {
  let h = Math.imul((seed | 0) ^ (salt | 0), 2654435761);
  h = Math.imul(h ^ (h >>> 15), 2246822519);
  return ((h ^ (h >>> 13)) >>> 0) / 4294967296;
}

// Build a sculpted 4-lobe low-poly flower/foliage cluster centered around origin (~1m diameter)
function createFoliagePuffGeometry(T) {
  const lobeA = new T.OctahedronGeometry(0.44, 0);
  const lobeB = new T.OctahedronGeometry(0.35, 0);
  const lobeC = new T.OctahedronGeometry(0.33, 0);
  const lobeD = new T.OctahedronGeometry(0.31, 0);
  const merged = mergeStaticParts(T, [
    { geo: lobeA, pos: [0, 0.08, 0], scale: [1.1, 0.92, 1.1] },
    { geo: lobeB, pos: [-0.28, -0.02, 0.16], rot: [0.3, 0.7, 0.2] },
    { geo: lobeC, pos: [0.29, 0.0, 0.12], rot: [-0.2, 1.1, 0.4] },
    { geo: lobeD, pos: [0.02, 0.04, -0.26], rot: [0.4, -0.6, 0.1] },
  ], false);
  lobeA.dispose();
  lobeB.dispose();
  lobeC.dispose();
  lobeD.dispose();
  return merged;
}

// Build a rectangular-aligned 4-sided pitched hip roof (unit 1x1x1 bounds: y in [-0.5, +0.5], xz in [-0.5, +0.5])
function createHipRoofGeometry(T) {
  const g = new T.ConeGeometry(Math.SQRT1_2, 1, 4, 1);
  g.rotateY(Math.PI * 0.25);
  g.computeVertexNormals();
  return g;
}

// Default rooftop feature per category when brand.roofFeature is omitted
const CATEGORY_ROOF_DEFAULT = {
  tech: 'helipad_spire',
  media: 'helipad_spire',
  bank: 'clock_crest',
  hotel: 'clock_crest',
  clinic: 'medical_cross',
  ramen: 'lantern_eaves',
  izakaya: 'lantern_eaves',
  dojo: 'torii_roof',
  florist: 'glass_pergola',
  cafe: 'awning_emblem',
  bakery: 'awning_emblem',
  patisserie: 'awning_emblem',
  cinema: 'marquee_crown',
  arcade: 'marquee_crown',
  vinyl: 'vinyl_sculpture',
  fashion: 'sky_terrace',
  gallery: 'sky_terrace',
  bookstore: 'sky_terrace',
  jewelry: 'diamond_crown',
  karaoke: 'karaoke_neon',
};

const FLOWER_PALETTE = [
  0xff88c2, // sakura pink
  0xc092ff, // soft lavender
  0xffd858, // buttercup gold
  0xff6d7e, // coral rose
  0x76caff, // hydrangea blue
  0xfff2c6, // cream blossom
];

const BOOK_PALETTE = [
  0xd95b43, 0x3b8ea5, 0xe6b84c, 0x7b5ea7, 0x4f9d69, 0xe88b5a,
];

// Batch indices (strictly 10 draw calls maximum!)
const B_BOX = 0;       // matte architectural boxes (wood, stone, fabric awnings, noren, planters)
const B_CYL = 1;       // cylinders (pillars, bistro tables/stools, barrels, vinyl discs, helipads, spires)
const B_HIP = 2;       // 4-sided rectangular hip/gable roofs (Japanese roofs, conservatory gables, toro caps)
const B_CONE = 3;      // 8-sided cones (bistro parasols, lantern caps, spotlights, finials)
const B_PUFF = 4;      // sculpted multi-lobe flower/foliage puffs
const B_METAL = 5;     // brushed gold / obsidian titanium / wrought-iron trim
const B_GLASS = 6;     // translucent conservatory / awning / fin / terrace glass
const B_ORB = 7;       // glowing orbs (chochin lanterns, marquee bulbs, beacons, spotlights, toro cores)
const B_BAR = 8;       // glowing bars (medical crosses, neon tubes, LED ticker bands, lightboxes, H-mark)
const B_RING = 9;      // glowing rings (helipad halo, vinyl grooves, coffee handle/halo, clock bezel, crests)
const BATCH_COUNT = 10;

export function buildCityStorefronts(T, root, towers, ctx = {}) {
  const quality = ctx.quality != null ? ctx.quality : 2;
  const isHighQ = quality > 1;
  const toonFn = typeof ctx.toon === 'function' ? ctx.toon : null;

  const makeMatteMat = () => {
    if (toonFn) return toonFn(0xffffff);
    return new T.MeshLambertMaterial({ color: 0xffffff });
  };

  // Per-batch flat numeric collectors:
  // data = [x, y, z, rx, ry, rz, sx, sy, sz, ...] (9 floats per instance)
  // cols = [hex, ...] (1 int per instance)
  const batches = [];
  for (let b = 0; b < BATCH_COUNT; b++) {
    batches.push({ data: [], cols: [], count: 0 });
  }

  // Hideable records per tower (overlapping center entrance canopies/noren swapped in setDetailed)
  const hideByTower = new Map();
  const hideByIndex = new Map();
  const detailedState = new WeakMap();

  let curTower = null;
  let curTowerIdx = -1;
  let curTx = 0;
  let curTz = 0;
  let curPd = 28;
  let curHideList = null;

  // Core instance emitter with strict NaN guard & ground-level doorway clearance enforcement
  function emit(batchIdx, x, y, z, rx, ry, rz, sx, sy, sz, hex, hideable = false) {
    const px = fin(x, 0);
    const py = fin(y, 0);
    const pz = fin(z, 0);
    const arx = fin(rx, 0);
    const ary = fin(ry, 0);
    const arz = fin(rz, 0);
    const asx = Math.max(0.01, Math.abs(fin(sx, 1)));
    const asy = Math.max(0.01, Math.abs(fin(sy, 1)));
    const asz = Math.max(0.01, Math.abs(fin(sz, 1)));

    // CRITICAL doorway clearance guard on front/back (±pd/2) facades:
    // Never place non-hideable ground-level props inside |dx| < 3.2m of doorway center (y < 3.6m)!
    if (!hideable && curTower) {
      const bottomY = py - asy * 0.5;
      if (bottomY < 3.65) {
        const dz = Math.abs(pz - curTz);
        if (dz >= curPd * 0.5 - 0.55 && dz <= curPd * 0.5 + 4.4) {
          const dxInner = Math.abs(px - curTx) - asx * 0.5;
          if (dxInner < 3.18) {
            return; // Strictly preserve clear doorway approach!
          }
        }
      }
    }

    const bucket = batches[batchIdx];
    const instIdx = bucket.count++;
    bucket.data.push(px, py, pz, arx, ary, arz, asx, asy, asz);
    bucket.cols.push((Number.isFinite(hex) ? hex : 0xffffff) >>> 0);

    if (hideable && curHideList) {
      curHideList.push({ batchIdx, instIdx, origY: py });
    }
  }

  // Helper to place props symmetrically along a facade side:
  // face = 0 (+Z front), 1 (-Z back), 2 (+X east), 3 (-X west)
  // u = along facade right-handed, v = outward from facade wall, y = elevation
  function emitFace(batchIdx, face, tx, tz, pw, pd, u, y, v, rx, ry, rz, sx, sy, sz, hex, hideable = false) {
    if (face === 0) {
      emit(batchIdx, tx + u, y, tz + pd * 0.5 + v, rx, ry, rz, sx, sy, sz, hex, hideable);
    } else if (face === 1) {
      emit(batchIdx, tx - u, y, tz - pd * 0.5 - v, rx, ry + Math.PI, rz, sx, sy, sz, hex, hideable);
    } else if (face === 2) {
      emit(batchIdx, tx + pw * 0.5 + v, y, tz - u, rx, ry + Math.PI * 0.5, rz, sx, sy, sz, hex, hideable);
    } else {
      emit(batchIdx, tx - pw * 0.5 - v, y, tz + u, rx, ry - Math.PI * 0.5, rz, sx, sy, sz, hex, hideable);
    }
  }

  // ==========================================================================
  // STREET-LEVEL KIT BUILDERS (ALL 18 CATEGORIES)
  // ==========================================================================

  // 1. Cafe / Bakery / Patisserie
  function buildCafeBakeryKit(tx, tz, pw, pd, base, cat, accent, trim, seed) {
    const cream = cat === 'patisserie' ? 0xfff0f5 : 0xfff6e5;
    const wood = cat === 'patisserie' ? 0xd9b39c : 0x6b442b;
    const iron = 0x262932;
    const stripeA = accent;
    const stripeB = cream;
    const maxFlank = Math.max(4.4, pw * 0.43);
    const splitU = Math.min(5.4, Math.max(3.8, pw * 0.22));

    // Front (+Z) and Back (-Z) facades
    for (let f = 0; f < 2; f++) {
      // Center entrance sloped striped awning (y >= 4.05m, hideable for metro_frontage swap)
      const cSpan = splitU * 2.0;
      const cStripes = Math.max(5, Math.round(cSpan / 1.05));
      const sw = cSpan / cStripes;
      for (let s = 0; s < cStripes; s++) {
        const u = -cSpan * 0.5 + sw * (s + 0.5);
        const col = (s & 1) === 0 ? stripeA : stripeB;
        emitFace(B_BOX, f, tx, tz, pw, pd, u, 4.22, 0.92, 0.34, 0, 0, sw - 0.03, 0.14, 1.85, col, true);
        emitFace(B_BOX, f, tx, tz, pw, pd, u, 3.88, 1.78, 0, 0, 0, sw - 0.03, 0.24, 0.08, col, true);
      }

      // Flanking sloped striped awning hoods over display windows (ALWAYS visible!)
      const flankSpan = Math.min(6.4, Math.max(0, maxFlank - splitU - 0.15));
      if (flankSpan >= 1.8) {
        const uCenter = splitU + 0.15 + flankSpan * 0.5;
        const nStr = Math.max(3, Math.round(flankSpan / 0.95));
        const fw = flankSpan / nStr;
        for (const side of [-1, 1]) {
          for (let s = 0; s < nStr; s++) {
            const u = side * (uCenter - flankSpan * 0.5 + fw * (s + 0.5));
            const col = (s & 1) === 0 ? stripeA : stripeB;
            emitFace(B_BOX, f, tx, tz, pw, pd, u, 4.18, 0.85, 0.34, 0, 0, fw - 0.03, 0.13, 1.7, col, false);
            emitFace(B_BOX, f, tx, tz, pw, pd, u, 3.86, 1.64, 0, 0, 0, fw - 0.03, 0.22, 0.07, col, false);
          }
        }
      }

      // Sidewalk bistro cafe sets flanking both sides of the entrance (front always, back on highQ)
      if (f === 0 || isHighQ) {
        const tableOffsets = [];
        if (maxFlank >= 5.0) tableOffsets.push(Math.min(5.6, maxFlank - 0.8));
        if (isHighQ && maxFlank >= 10.4) tableOffsets.push(Math.min(10.0, maxFlank - 0.9));
        for (const ox of tableOffsets) {
          for (const side of [-1, 1]) {
            const u = side * ox;
            const v = 1.85;
            // Round tabletop + dark-iron pedestal + base
            emitFace(B_CYL, f, tx, tz, pw, pd, u, 0.78, v, 0, 0, 0, 1.05, 0.08, 1.05, cream, false);
            emitFace(B_CYL, f, tx, tz, pw, pd, u, 0.39, v, 0, 0, 0, 0.10, 0.76, 0.10, iron, false);
            emitFace(B_CYL, f, tx, tz, pw, pd, u, 0.04, v, 0, 0, 0, 0.48, 0.07, 0.48, iron, false);
            // Parasol umbrella pole + scalloped 8-sided umbrella canopy
            emitFace(B_CYL, f, tx, tz, pw, pd, u, 1.62, v, 0, 0, 0, 0.07, 1.75, 0.07, wood, false);
            emitFace(B_CONE, f, tx, tz, pw, pd, u, 2.52, v, 0, 0, 0, 2.35, 0.58, 2.35, accent, false);
            emitFace(B_ORB, f, tx, tz, pw, pd, u, 2.84, v, 0, 0, 0, 0.14, 0.14, 0.14, 0xffe4a8, false);
            // Twin stools flanking the table
            for (const st of [-0.72, 0.72]) {
              emitFace(B_CYL, f, tx, tz, pw, pd, u + st, 0.46, v, 0, 0, 0, 0.40, 0.08, 0.40, wood, false);
              emitFace(B_CYL, f, tx, tz, pw, pd, u + st, 0.22, v, 0, 0, 0, 0.08, 0.44, 0.08, iron, false);
            }
          }
        }
      }

      // Cozy corner planter boxes with greenery/blossoms
      if (maxFlank >= 6.8) {
        const pxU = maxFlank - 0.3;
        for (const side of [-1, 1]) {
          emitFace(B_BOX, f, tx, tz, pw, pd, side * pxU, 0.36, 1.15, 0, 0, 0, 1.35, 0.72, 0.65, wood, false);
          emitFace(B_PUFF, f, tx, tz, pw, pd, side * pxU, 0.92, 1.15, 0, side * 0.7, 0, 1.05, 0.85, 0.75,
            cat === 'patisserie' ? 0xffa8d2 : 0x52b862, false);
        }
      }

      // Facade glowing 3D coffee-cup / croissant / pastry emblem mounted beside marquee (above y=4.7 or parapet)
      const emY = Math.min(base - 0.55, 5.05);
      const emU = Math.min(6.0, maxFlank - 0.5);
      if (cat === 'cafe') {
        // 3D Coffee Cup + glowing handle ring + warm rising steam bars
        emitFace(B_CYL, f, tx, tz, pw, pd, emU, emY, 0.48, 0, 0, 0, 0.82, 0.88, 0.82, cream, false);
        emitFace(B_CYL, f, tx, tz, pw, pd, emU, emY - 0.46, 0.48, 0, 0, 0, 1.16, 0.12, 1.16, trim, false);
        emitFace(B_RING, f, tx, tz, pw, pd, emU + 0.46, emY, 0.48, 0, 0, 0, 0.52, 0.52, 0.52, 0xffd584, false);
        emitFace(B_BAR, f, tx, tz, pw, pd, emU - 0.15, emY + 0.72, 0.48, 0, 0, 0.14, 0.08, 0.46, 0.08, 0xffe6b2, false);
        emitFace(B_BAR, f, tx, tz, pw, pd, emU + 0.15, emY + 0.78, 0.48, 0, 0, -0.14, 0.08, 0.52, 0.08, 0xffe6b2, false);
      } else if (cat === 'bakery') {
        // 3D Golden Croissant crescent + glowing halo ring
        emitFace(B_RING, f, tx, tz, pw, pd, emU, emY, 0.42, 0, 0, 0, 1.35, 1.35, 0.45, 0xffd166, false);
        emitFace(B_CYL, f, tx, tz, pw, pd, emU, emY, 0.54, 0, 0, Math.PI * 0.5, 0.44, 0.72, 0.44, 0xe89a3c, false);
        emitFace(B_CONE, f, tx, tz, pw, pd, emU - 0.46, emY - 0.08, 0.54, 0, 0, 1.85, 0.38, 0.46, 0.38, 0xd8852b, false);
        emitFace(B_CONE, f, tx, tz, pw, pd, emU + 0.46, emY - 0.08, 0.54, 0, 0, -1.85, 0.38, 0.46, 0.38, 0xd8852b, false);
      } else {
        // Patisserie tiered cake + glowing cherry & pastel ring
        emitFace(B_RING, f, tx, tz, pw, pd, emU, emY, 0.42, 0, 0, 0, 1.35, 1.35, 0.45, 0xffa8d4, false);
        emitFace(B_CYL, f, tx, tz, pw, pd, emU, emY - 0.18, 0.52, 0, 0, 0, 0.88, 0.38, 0.88, 0xfff0f5, false);
        emitFace(B_CYL, f, tx, tz, pw, pd, emU, emY + 0.16, 0.52, 0, 0, 0, 0.58, 0.32, 0.58, accent, false);
        emitFace(B_ORB, f, tx, tz, pw, pd, emU, emY + 0.44, 0.52, 0, 0, 0, 0.24, 0.24, 0.24, 0xff4568, false);
      }
    }

    // Side facades (±X) sloped awnings
    if (isHighQ) {
      const sideSpan = Math.min(6.4, pd * 0.26);
      for (let f = 2; f < 4; f++) {
        for (const side of [-1, 1]) {
          const u = side * (pd * 0.27);
          emitFace(B_BOX, f, tx, tz, pw, pd, u, 4.15, 0.78, 0.34, 0, 0, sideSpan, 0.13, 1.55, stripeA, false);
          emitFace(B_BOX, f, tx, tz, pw, pd, u, 3.85, 1.52, 0, 0, 0, sideSpan, 0.20, 0.07, stripeB, false);
        }
      }
    }
  }

  // 2. Ramen / Izakaya
  function buildRamenIzakayaKit(tx, tz, pw, pd, base, cat, accent, trim, seed) {
    const darkWood = 0x2b1d18;
    const warmCedar = 0x8f5d38;
    const tileRoof = 0x262c38;
    const lanternCol = cat === 'ramen' ? 0xff4a24 : 0xff8c28;
    const norenCol = cat === 'ramen' ? tintHex(accent, 0.92) : mixHex(accent, 0x1e2c54, 0.55);
    const maxFlank = Math.max(4.4, pw * 0.44);
    const splitU = Math.min(5.4, Math.max(3.8, pw * 0.22));

    for (let f = 0; f < 2; f++) {
      // Center hisashi overhanging eave above doorway (y = 4.05m, hideable for metro_frontage)
      emitFace(B_BOX, f, tx, tz, pw, pd, 0, 4.05, 0.78, 0.26, 0, 0, splitU * 2.0, 0.16, 1.65, tileRoof, true);
      emitFace(B_BOX, f, tx, tz, pw, pd, 0, 3.88, 1.54, 0, 0, 0, splitU * 2.0 + 0.1, 0.16, 0.16, darkWood, true);

      // Decorative split noren fabric banner panels framing upper lintel (bottom y >= 3.35m, hideable!)
      emitFace(B_CYL, f, tx, tz, pw, pd, 0, 3.88, 0.36, 0, 0, Math.PI * 0.5, 0.08, 4.2, 0.08, warmCedar, true);
      for (let p = 0; p < 4; p++) {
        const u = -1.5 + p * 1.0;
        emitFace(B_BOX, f, tx, tz, pw, pd, u, 3.60, 0.36, 0, 0, 0, 0.86, 0.50, 0.06, norenCol, true);
        // Subtle cream kanji/crest bar across noren flap
        emitFace(B_BOX, f, tx, tz, pw, pd, u, 3.60, 0.40, 0, 0, 0, 0.36, 0.18, 0.02, 0xfff2dc, true);
      }

      // Flanking dark-timber hisashi eaves (ALWAYS visible!)
      const flankLen = Math.max(2.0, maxFlank - splitU);
      const flankU = splitU + flankLen * 0.5;
      for (const side of [-1, 1]) {
        emitFace(B_BOX, f, tx, tz, pw, pd, side * flankU, 4.02, 0.78, 0.26, 0, 0, flankLen, 0.16, 1.65, tileRoof, false);
        emitFace(B_BOX, f, tx, tz, pw, pd, side * flankU, 3.85, 1.54, 0, 0, 0, flankLen + 0.08, 0.16, 0.16, darkWood, false);
        // Timber support brackets
        emitFace(B_BOX, f, tx, tz, pw, pd, side * (splitU + 0.25), 3.62, 0.65, -0.45, 0, 0, 0.18, 0.18, 1.25, darkWood, false);
        emitFace(B_BOX, f, tx, tz, pw, pd, side * (maxFlank - 0.3), 3.62, 0.65, -0.45, 0, 0, 0.18, 0.18, 1.25, darkWood, false);

        // Row of warm glowing chochin hanging paper lanterns suspended beneath flanking eaves (y = 3.15m!)
        const nLanterns = isHighQ ? clamp(Math.floor(flankLen / 1.85), 2, 5) : 2;
        for (let k = 0; k < nLanterns; k++) {
          const frac = nLanterns === 1 ? 0.5 : k / (nLanterns - 1);
          const lu = side * (splitU + 0.35 + frac * Math.max(0.4, flankLen - 0.7));
          const lCol = (k & 1) === 0 ? lanternCol : 0xffb347;
          // Hanging cord + caps + glowing red/amber chochin orb
          emitFace(B_CYL, f, tx, tz, pw, pd, lu, 3.55, 1.28, 0, 0, 0, 0.04, 0.32, 0.04, darkWood, false);
          emitFace(B_ORB, f, tx, tz, pw, pd, lu, 3.14, 1.28, 0, 0, 0, 0.46, 0.64, 0.46, lCol, false);
          emitFace(B_CYL, f, tx, tz, pw, pd, lu, 3.45, 1.28, 0, 0, 0, 0.28, 0.09, 0.28, darkWood, false);
          emitFace(B_CYL, f, tx, tz, pw, pd, lu, 2.83, 1.28, 0, 0, 0, 0.26, 0.09, 0.26, darkWood, false);
        }

        // Flanking ground-level sake barrels (izakaya) or wooden floor lantern stands (ramen)
        const propU = side * 4.45;
        if (cat === 'izakaya') {
          // Stacked kazaridaru sake barrels
          emitFace(B_CYL, f, tx, tz, pw, pd, propU, 0.44, 1.15, 0, 0, 0, 0.78, 0.88, 0.78, 0xeadcc2, false);
          emitFace(B_CYL, f, tx, tz, pw, pd, propU, 0.44, 1.15, 0, 0, 0, 0.82, 0.14, 0.82, darkWood, false);
          emitFace(B_CYL, f, tx, tz, pw, pd, propU + side * 0.86, 0.44, 1.15, 0, 0, 0, 0.78, 0.88, 0.78, 0xeadcc2, false);
          emitFace(B_CYL, f, tx, tz, pw, pd, propU + side * 0.43, 1.30, 1.15, 0, 0, 0, 0.76, 0.84, 0.76, 0xeadcc2, false);
        } else {
          // Warm wooden floor lantern stand (andon)
          emitFace(B_BOX, f, tx, tz, pw, pd, propU, 0.25, 1.18, 0, 0, 0, 0.68, 0.50, 0.68, darkWood, false);
          emitFace(B_ORB, f, tx, tz, pw, pd, propU, 0.92, 1.18, 0, 0, 0, 0.46, 0.68, 0.46, 0xffaa44, false);
          emitFace(B_HIP, f, tx, tz, pw, pd, propU, 1.42, 1.18, 0, 0, 0, 0.82, 0.34, 0.82, darkWood, false);
        }
      }
    }

    // Side eaves on ±X
    if (isHighQ) {
      const sideLen = pd * 0.74;
      for (let f = 2; f < 4; f++) {
        emitFace(B_BOX, f, tx, tz, pw, pd, 0, 4.02, 0.70, 0.26, 0, 0, sideLen, 0.15, 1.45, tileRoof, false);
        emitFace(B_BOX, f, tx, tz, pw, pd, 0, 3.86, 1.38, 0, 0, 0, sideLen, 0.15, 0.15, darkWood, false);
      }
    }
  }

  // 3. Florist
  function buildFloristKit(tx, tz, pw, pd, base, accent, trim, glass, seed) {
    const cedar = 0x8f6241;
    const iron = 0x253230;
    const green = 0x45a858;
    const maxFlank = Math.max(4.4, pw * 0.43);
    const splitU = Math.min(5.4, Math.max(3.8, pw * 0.22));

    for (let f = 0; f < 2; f++) {
      // Center glass-and-iron conservatory gable framing (y >= 4.0m, hideable for metro_frontage)
      const cW = splitU * 2.0;
      emitFace(B_GLASS, f, tx, tz, pw, pd, 0, 4.25, 0.95, 0.18, 0, 0, cW, 0.12, 1.9, glass, true);
      emitFace(B_HIP, f, tx, tz, pw, pd, 0, 4.88, 0.95, 0, 0, 0, Math.min(5.4, cW * 0.68), 1.05, 1.85, mixHex(glass, 0xffffff, 0.35), true);
      emitFace(B_METAL, f, tx, tz, pw, pd, 0, 4.20, 1.90, 0, 0, 0, cW + 0.1, 0.12, 0.12, iron, true);
      for (const rib of [-2.8, -1.4, 0, 1.4, 2.8]) {
        emitFace(B_METAL, f, tx, tz, pw, pd, rib, 4.28, 0.95, 0.18, 0, 0, 0.08, 0.14, 1.92, iron, true);
      }

      // Flanking conservatory glass awnings + lush wooden flower planter boxes!
      const flankSpan = Math.max(2.0, maxFlank - splitU);
      const flankU = splitU + flankSpan * 0.5;
      for (const side of [-1, 1]) {
        // Flanking glass-and-iron conservatory awning (ALWAYS visible!)
        emitFace(B_GLASS, f, tx, tz, pw, pd, side * flankU, 4.16, 0.88, 0.22, 0, 0, flankSpan, 0.10, 1.75, glass, false);
        emitFace(B_METAL, f, tx, tz, pw, pd, side * flankU, 4.04, 1.74, 0, 0, 0, flankSpan, 0.10, 0.10, iron, false);
        emitFace(B_ORB, f, tx, tz, pw, pd, side * flankU, 3.84, 1.45, 0, 0, 0, 0.26, 0.26, 0.26, 0xffe9a8, false);

        // Lush wooden planter boxes bursting with sculpted colorful flower puffs (y = 0..1.4m)
        const planterSpan = Math.max(2.4, maxFlank - 4.1);
        const nBoxes = isHighQ ? clamp(Math.floor(planterSpan / 2.7), 1, 3) : 1;
        for (let b = 0; b < nBoxes; b++) {
          const frac = nBoxes === 1 ? 0.45 : b / (nBoxes - 1);
          const bu = side * (4.65 + frac * Math.max(0.4, planterSpan - 1.5));
          const bw = Math.min(2.35, planterSpan / nBoxes - 0.25);
          // Wooden box + dark-iron trim band
          emitFace(B_BOX, f, tx, tz, pw, pd, bu, 0.36, 1.32, 0, 0, 0, bw, 0.72, 0.86, cedar, false);
          emitFace(B_METAL, f, tx, tz, pw, pd, bu, 0.68, 1.32, 0, 0, 0, bw + 0.06, 0.08, 0.92, iron, false);
          // Lush emerald leaf base + 3 colorful sculpted flower puffs per planter
          emitFace(B_PUFF, f, tx, tz, pw, pd, bu, 0.88, 1.32, 0, b * 0.9, 0, bw * 0.82, 0.56, 0.82, green, false);
          for (let fl = -1; fl <= 1; fl++) {
            const pCol = FLOWER_PALETTE[(seed + b * 3 + fl + 6 + (side > 0 ? 1 : 0)) % FLOWER_PALETTE.length];
            emitFace(B_PUFF, f, tx, tz, pw, pd, bu + fl * (bw * 0.30), 1.12 + (fl === 0 ? 0.18 : 0), 1.32 + fl * 0.08,
              0, fl * 1.1 + b, 0, 0.62, 0.58, 0.62, pCol, false);
          }
        }
      }
    }
  }

  // 4. Cinema / Arcade
  function buildCinemaArcadeKit(tx, tz, pw, pd, base, cat, accent, trim, seed) {
    const housing = cat === 'cinema' ? 0x1d1c2e : 0x16192c;
    const goldMetal = cat === 'cinema' ? 0xe5be64 : 0x62d9ff;
    const bulbCol = cat === 'cinema' ? 0xffe27a : 0xff52d8;
    const neonAlt = cat === 'cinema' ? 0xff4c65 : 0x2ef2ff;
    const maxFlank = Math.max(4.0, pw * 0.44);

    for (let f = 0; f < 2; f++) {
      // Dramatic projecting illuminated marquee canopy (y = 4.35m, hideable for metro_frontage)
      const mW = Math.min(8.6, pw * 0.32);
      emitFace(B_BOX, f, tx, tz, pw, pd, 0, 4.35, 1.25, 0, 0, 0, mW, 0.68, 2.45, housing, true);
      emitFace(B_METAL, f, tx, tz, pw, pd, 0, 4.72, 1.25, 0, 0, 0, mW + 0.16, 0.12, 2.58, goldMetal, true);
      emitFace(B_BAR, f, tx, tz, pw, pd, 0, 4.35, 2.50, 0, 0, 0, mW - 0.3, 0.24, 0.08, accent, true);

      // Ring of glowing neon marquee light bulbs along marquee front edge (hideable with marquee!)
      const nBulbs = isHighQ ? 9 : 5;
      for (let b = 0; b < nBulbs; b++) {
        const u = -mW * 0.46 + (mW * 0.92) * (b / (nBulbs - 1));
        const bCol = (b & 1) === 0 ? bulbCol : neonAlt;
        emitFace(B_ORB, f, tx, tz, pw, pd, u, 4.66, 2.54, 0, 0, 0, 0.18, 0.18, 0.18, bCol, true);
        emitFace(B_ORB, f, tx, tz, pw, pd, u, 4.02, 2.54, 0, 0, 0, 0.18, 0.18, 0.18, bulbCol, true);
      }

      // Flanking vertical neon light tubes + backlit movie/arcade poster lightboxes (ALWAYS visible!)
      for (const side of [-1, 1]) {
        const tubeH = Math.max(3.6, base - 1.1);
        emitFace(B_BAR, f, tx, tz, pw, pd, side * 4.35, 0.6 + tubeH * 0.5, 0.24, 0, 0, 0, 0.18, tubeH, 0.18, accent, false);
        emitFace(B_BAR, f, tx, tz, pw, pd, side * Math.min(maxFlank, 9.6), 0.6 + tubeH * 0.5, 0.24, 0, 0, 0, 0.18, tubeH, 0.18, neonAlt, false);

        // Backlit poster lightbox on facade pier
        const lbU = side * Math.min(6.7, maxFlank - 0.8);
        if (Math.abs(lbU) >= 4.9) {
          emitFace(B_METAL, f, tx, tz, pw, pd, lbU, 2.15, 0.16, 0, 0, 0, 1.85, 2.55, 0.22, housing, false);
          emitFace(B_BAR, f, tx, tz, pw, pd, lbU, 2.15, 0.29, 0, 0, 0, 1.56, 2.22, 0.06,
            (side > 0 ? accent : neonAlt), false);
          emitFace(B_ORB, f, tx, tz, pw, pd, lbU, 3.55, 0.34, 0, 0, 0, 0.20, 0.20, 0.20, bulbCol, false);
        }

        // Flanking upper neon fascia rail with glowing bulbs (ALWAYS visible!)
        const flankW = Math.max(2.2, maxFlank - 4.5);
        const flankU = side * (4.5 + flankW * 0.5);
        emitFace(B_BOX, f, tx, tz, pw, pd, flankU, 4.25, 0.45, 0, 0, 0, flankW, 0.42, 0.85, housing, false);
        emitFace(B_BAR, f, tx, tz, pw, pd, flankU, 4.25, 0.90, 0, 0, 0, flankW - 0.2, 0.12, 0.08, neonAlt, false);
      }

      // Parapet sculptural neon emblem (film reel rings for cinema, neon halo crown for arcade)
      const emY = base + 0.55;
      if (cat === 'cinema') {
        emitFace(B_RING, f, tx, tz, pw, pd, -0.95, emY, 0.25, 0, 0, 0, 1.45, 1.45, 0.35, bulbCol, false);
        emitFace(B_RING, f, tx, tz, pw, pd, 0.95, emY, 0.25, 0, 0, 0, 1.45, 1.45, 0.35, accent, false);
        emitFace(B_ORB, f, tx, tz, pw, pd, 0, emY + 0.25, 0.35, 0, 0, 0, 0.45, 0.45, 0.45, 0xfff0a8, false);
      } else {
        emitFace(B_RING, f, tx, tz, pw, pd, 0, emY, 0.25, 0, 0, 0, 2.1, 1.4, 0.38, neonAlt, false);
        emitFace(B_BAR, f, tx, tz, pw, pd, -1.6, emY, 0.25, 0, 0, 0.45, 0.24, 1.2, 0.16, accent, false);
        emitFace(B_BAR, f, tx, tz, pw, pd, 1.6, emY, 0.25, 0, 0, -0.45, 0.24, 1.2, 0.16, accent, false);
      }
    }
  }

  // 5. Bank / Hotel
  function buildBankHotelKit(tx, tz, pw, pd, base, cat, accent, trim, seed) {
    const marble = cat === 'bank' ? 0xf0e8d8 : 0xebe4da;
    const gold = 0xe2bc6b;
    const bronze = 0x2e2a26;
    const maxFlank = Math.max(4.2, pw * 0.45);

    for (let f = 0; f < 2; f++) {
      // Grand classical fluted-style colonnade pillars flanking podium facade (y = 0..base, ALWAYS visible!)
      const step = isHighQ ? 3.5 : 5.2;
      const nCols = clamp(Math.floor((maxFlank - 4.2) / step) + 1, 1, 5);
      for (const side of [-1, 1]) {
        for (let k = 0; k < nCols; k++) {
          const u = side * (4.35 + k * step);
          if (Math.abs(u) > maxFlank + 0.2) break;
          // Square plinth + cylindrical column shaft + gold capital
          emitFace(B_BOX, f, tx, tz, pw, pd, u, 0.38, 0.72, 0, 0, 0, 1.05, 0.76, 1.05, marble, false);
          emitFace(B_CYL, f, tx, tz, pw, pd, u, 0.76 + (base - 1.65) * 0.5, 0.72, 0, 0, 0, 0.78, Math.max(2.0, base - 1.65), 0.78, marble, false);
          emitFace(B_METAL, f, tx, tz, pw, pd, u, base - 0.76, 0.72, 0, 0, 0, 1.12, 0.34, 1.12, gold, false);
        }
      }

      // Ornate pediment & crown molding wrapping podium top (ALWAYS visible!)
      emitFace(B_BOX, f, tx, tz, pw, pd, 0, base - 0.32, 0.56, 0, 0, 0, pw + 1.1, 0.56, 1.25, marble, false);
      emitFace(B_METAL, f, tx, tz, pw, pd, 0, base - 0.04, 0.92, 0, 0, 0, pw + 1.2, 0.14, 0.55, gold, false);
      emitFace(B_BAR, f, tx, tz, pw, pd, 0, base - 0.56, 0.96, 0, 0, 0, pw * 0.88, 0.08, 0.08, 0xffe4a6, false);

      // Classical central triangular pediment / crest at podium crown (hotel/bank)
      emitFace(B_HIP, f, tx, tz, pw, pd, 0, base + 0.65, 0.55, 0, 0, 0, 7.6, 1.35, 1.4, marble, false);
      emitFace(B_RING, f, tx, tz, pw, pd, 0, base + 0.45, 1.08, 0, 0, 0, 1.05, 1.05, 0.25, gold, false);

      // Grand projecting porte-cochere / valet canopy (y = 4.35m, hideable for metro_frontage)
      emitFace(B_BOX, f, tx, tz, pw, pd, 0, 4.35, 1.42, 0, 0, 0, 7.8, 0.42, 2.85, bronze, true);
      emitFace(B_METAL, f, tx, tz, pw, pd, 0, 4.38, 2.86, 0, 0, 0, 7.95, 0.18, 0.14, gold, true);
      emitFace(B_BAR, f, tx, tz, pw, pd, 0, 4.12, 1.42, 0, 0, 0, 6.2, 0.08, 0.28, 0xffe8b6, true);

      // Flanking warm valet bollard lanterns (outside doorway clearance at |dx| = 4.1m!)
      for (const side of [-1, 1]) {
        emitFace(B_CYL, f, tx, tz, pw, pd, side * 4.1, 0.58, 2.15, 0, 0, 0, 0.34, 1.16, 0.34, bronze, false);
        emitFace(B_ORB, f, tx, tz, pw, pd, side * 4.1, 1.32, 2.15, 0, 0, 0, 0.34, 0.38, 0.34, 0xffe09a, false);
      }
    }

    // Side podium crown molding (±X)
    for (let f = 2; f < 4; f++) {
      emitFace(B_BOX, f, tx, tz, pw, pd, 0, base - 0.32, 0.46, 0, 0, 0, pd + 0.9, 0.56, 1.05, marble, false);
      emitFace(B_METAL, f, tx, tz, pw, pd, 0, base - 0.04, 0.78, 0, 0, 0, pd + 1.0, 0.14, 0.45, gold, false);
    }
  }

  // 6. Clinic
  function buildClinicKit(tx, tz, pw, pd, base, accent, trim, glass, seed) {
    const white = 0xf4f8fb;
    const teal = 0x16b8a6;
    const crossCol = (seed & 1) === 0 ? 0x1ef29b : 0xff3b5c;
    const maxFlank = Math.max(4.0, pw * 0.43);

    for (let f = 0; f < 2; f++) {
      // Clean streamlined teal-white center canopy (y = 4.2m, hideable for metro_frontage)
      emitFace(B_BOX, f, tx, tz, pw, pd, 0, 4.22, 1.15, 0, 0, 0, 7.6, 0.32, 2.3, white, true);
      emitFace(B_GLASS, f, tx, tz, pw, pd, 0, 4.40, 1.15, 0, 0, 0, 6.4, 0.08, 1.7, glass, true);
      emitFace(B_BAR, f, tx, tz, pw, pd, 0, 4.22, 2.32, 0, 0, 0, 7.6, 0.12, 0.08, teal, true);

      // Flanking crisp white/teal architectural canopy wings + safety bollards (ALWAYS visible!)
      const flankW = Math.max(2.4, maxFlank - 4.3);
      for (const side of [-1, 1]) {
        const fu = side * (4.3 + flankW * 0.5);
        emitFace(B_BOX, f, tx, tz, pw, pd, fu, 4.18, 0.72, 0, 0, 0, flankW, 0.24, 1.45, white, false);
        emitFace(B_BAR, f, tx, tz, pw, pd, fu, 4.18, 1.46, 0, 0, 0, flankW - 0.1, 0.09, 0.07, teal, false);
        // Clean cylindrical entry bollard
        emitFace(B_CYL, f, tx, tz, pw, pd, side * 4.25, 0.50, 1.85, 0, 0, 0, 0.28, 1.0, 0.28, white, false);
        emitFace(B_ORB, f, tx, tz, pw, pd, side * 4.25, 1.05, 1.85, 0, 0, 0, 0.24, 0.16, 0.24, crossCol, false);
      }

      // Prominent Illuminated 3D Medical Cross Emblem mounted on podium parapet (ALWAYS visible!)
      const cy = base + 0.55;
      emitFace(B_BOX, f, tx, tz, pw, pd, 0, cy, 0.22, 0, 0, 0, 2.35, 2.35, 0.28, white, false);
      emitFace(B_RING, f, tx, tz, pw, pd, 0, cy, 0.36, 0, 0, 0, 2.05, 2.05, 0.22, teal, false);
      emitFace(B_BAR, f, tx, tz, pw, pd, 0, cy, 0.44, 0, 0, 0, 1.38, 0.42, 0.18, crossCol, false);
      emitFace(B_BAR, f, tx, tz, pw, pd, 0, cy, 0.44, 0, 0, 0, 0.42, 1.38, 0.18, crossCol, false);
    }
  }

  // 7. Bookstore / Vinyl / Gallery
  function buildCultureKit(tx, tz, pw, pd, base, cat, accent, trim, seed) {
    const timber = cat === 'bookstore' ? 0x7d4f32 : cat === 'vinyl' ? 0x2c2420 : 0x24262e;
    const brass = 0xd9b262;
    const maxFlank = Math.max(4.0, pw * 0.43);

    for (let f = 0; f < 2; f++) {
      // Sleek architectural fascia canopy (center hideable, flanks always visible)
      emitFace(B_BOX, f, tx, tz, pw, pd, 0, 4.18, 0.85, 0, 0, 0, 6.8, 0.24, 1.7, timber, true);
      emitFace(B_METAL, f, tx, tz, pw, pd, 0, 4.18, 1.72, 0, 0, 0, 6.9, 0.10, 0.08, brass, true);

      const flankW = Math.max(2.4, maxFlank - 4.2);
      for (const side of [-1, 1]) {
        const fu = side * (4.2 + flankW * 0.5);
        emitFace(B_BOX, f, tx, tz, pw, pd, fu, 4.14, 0.62, 0, 0, 0, flankW, 0.22, 1.25, timber, false);

        // Warm recessed gallery spotlights along the fascia
        const nSpots = isHighQ ? 3 : 2;
        for (let s = 0; s < nSpots; s++) {
          const su = side * (4.5 + (s / Math.max(1, nSpots - 1)) * Math.max(0.4, flankW - 0.8));
          emitFace(B_CONE, f, tx, tz, pw, pd, su, 3.92, 0.96, 0.35, 0, 0, 0.24, 0.26, 0.24, 0x22242a, false);
          emitFace(B_ORB, f, tx, tz, pw, pd, su, 3.79, 1.02, 0, 0, 0, 0.15, 0.15, 0.15, 0xffe2a4, false);
        }

        // Flanking outdoor display furniture (book kiosk / vinyl rack / art easel)
        const du = side * Math.min(5.6, maxFlank - 0.8);
        if (cat === 'bookstore') {
          // Outdoor timber book stall with angled colorful book display
          emitFace(B_BOX, f, tx, tz, pw, pd, du, 0.55, 1.48, 0, 0, 0, 2.2, 1.10, 0.85, timber, false);
          emitFace(B_BOX, f, tx, tz, pw, pd, du, 1.22, 1.48, 0.36, 0, 0, 2.1, 0.14, 0.82, 0x9c6b44, false);
          for (let bk = -2; bk <= 2; bk++) {
            const bCol = BOOK_PALETTE[(seed + bk + 8) % BOOK_PALETTE.length];
            emitFace(B_BOX, f, tx, tz, pw, pd, du + bk * 0.36, 1.38, 1.48, 0.36, 0, 0, 0.26, 0.34, 0.14, bCol, false);
          }
        } else if (cat === 'vinyl') {
          // Sidewalk vinyl record crate rack with angled sleeves
          emitFace(B_BOX, f, tx, tz, pw, pd, du, 0.72, 1.48, 0, 0, 0, 2.0, 0.55, 0.78, timber, false);
          emitFace(B_METAL, f, tx, tz, pw, pd, du - 0.82, 0.28, 1.48, 0, 0, 0, 0.08, 0.56, 0.68, 0x1c1e24, false);
          emitFace(B_METAL, f, tx, tz, pw, pd, du + 0.82, 0.28, 1.48, 0, 0, 0, 0.08, 0.56, 0.68, 0x1c1e24, false);
          for (let sl = -2; sl <= 2; sl++) {
            const sCol = (sl & 1) === 0 ? accent : BOOK_PALETTE[(seed + sl + 5) % BOOK_PALETTE.length];
            emitFace(B_BOX, f, tx, tz, pw, pd, du + sl * 0.34, 1.12, 1.48, -0.24, 0, 0, 0.28, 0.42, 0.06, sCol, false);
          }
        } else {
          // Gallery outdoor sculptural art easel + framed artwork
          emitFace(B_METAL, f, tx, tz, pw, pd, du - 0.42, 0.92, 1.48, -0.18, 0, 0.10, 0.08, 1.85, 0.08, brass, false);
          emitFace(B_METAL, f, tx, tz, pw, pd, du + 0.42, 0.92, 1.48, -0.18, 0, -0.10, 0.08, 1.85, 0.08, brass, false);
          emitFace(B_BOX, f, tx, tz, pw, pd, du, 1.28, 1.56, -0.18, 0, 0, 1.32, 1.05, 0.10, 0x1d1f26, false);
          emitFace(B_BOX, f, tx, tz, pw, pd, du, 1.28, 1.62, -0.18, 0, 0, 1.12, 0.84, 0.04, accent, false);
        }
      }

      // Facade parapet sculptural emblem (vinyl disc / geometric gallery ring / open book)
      const emY = base + 0.55;
      if (cat === 'vinyl') {
        emitFace(B_CYL, f, tx, tz, pw, pd, 0, emY, 0.32, Math.PI * 0.5, 0, 0, 2.25, 0.16, 2.25, 0x14151c, false);
        emitFace(B_RING, f, tx, tz, pw, pd, 0, emY, 0.42, 0, 0, 0, 1.85, 1.85, 0.16, accent, false);
        emitFace(B_ORB, f, tx, tz, pw, pd, 0, emY, 0.44, 0, 0, 0, 0.55, 0.55, 0.20, 0xffe082, false);
      } else if (cat === 'gallery') {
        emitFace(B_METAL, f, tx, tz, pw, pd, 0, emY, 0.25, 0, 0, 0, 2.5, 1.9, 0.18, brass, false);
        emitFace(B_RING, f, tx, tz, pw, pd, -0.35, emY, 0.42, 0, 0.3, 0, 1.25, 1.25, 0.25, accent, false);
        emitFace(B_RING, f, tx, tz, pw, pd, 0.35, emY, 0.42, 0, -0.3, 0, 1.25, 1.25, 0.25, 0xffdf8a, false);
      } else {
        // Open book emblem
        emitFace(B_BOX, f, tx, tz, pw, pd, -0.62, emY, 0.36, 0, 0.28, 0, 1.22, 1.35, 0.12, 0xfff5e2, false);
        emitFace(B_BOX, f, tx, tz, pw, pd, 0.62, emY, 0.36, 0, -0.28, 0, 1.22, 1.35, 0.12, 0xfff5e2, false);
        emitFace(B_BAR, f, tx, tz, pw, pd, 0, emY, 0.46, 0, 0, 0, 0.14, 1.48, 0.14, accent, false);
      }
    }
  }

  // 8. Fashion
  function buildFashionKit(tx, tz, pw, pd, base, accent, trim, glass, seed) {
    const obsidian = 0x15171f;
    const gold = 0xe8c474;
    const warmStrip = 0xffe8c6;
    const maxFlank = Math.max(4.0, pw * 0.44);

    for (let f = 0; f < 2; f++) {
      // Sleek cantilevered glass awning with brushed-gold I-beams (y = 4.2m, hideable)
      emitFace(B_GLASS, f, tx, tz, pw, pd, 0, 4.22, 1.05, 0, 0, 0, 7.4, 0.08, 2.1, glass, true);
      emitFace(B_METAL, f, tx, tz, pw, pd, 0, 4.22, 2.10, 0, 0, 0, 7.5, 0.12, 0.10, gold, true);
      for (const rib of [-3.4, -1.7, 1.7, 3.4]) {
        emitFace(B_METAL, f, tx, tz, pw, pd, rib, 4.26, 1.05, 0, 0, 0, 0.09, 0.14, 2.12, obsidian, true);
      }

      // High-fashion obsidian & brushed-gold vertical showcase portal frames flanking entrance (ALWAYS visible!)
      const portalH = Math.max(3.8, base - 0.7);
      const portals = [Math.min(5.8, maxFlank - 1.2)];
      if (isHighQ && maxFlank >= 10.6) portals.push(Math.min(10.2, maxFlank - 1.0));
      for (const px of portals) {
        for (const side of [-1, 1]) {
          const u = side * px;
          // Left & right obsidian portal jambs + top lintel + brushed-gold inner reveal + warm display light strip
          emitFace(B_METAL, f, tx, tz, pw, pd, u - 1.35, portalH * 0.5, 0.24, 0, 0, 0, 0.34, portalH, 0.44, obsidian, false);
          emitFace(B_METAL, f, tx, tz, pw, pd, u + 1.35, portalH * 0.5, 0.24, 0, 0, 0, 0.34, portalH, 0.44, obsidian, false);
          emitFace(B_METAL, f, tx, tz, pw, pd, u, portalH - 0.18, 0.24, 0, 0, 0, 3.04, 0.36, 0.48, obsidian, false);
          // Brushed gold vertical accents & warm interior vertical display strips
          emitFace(B_METAL, f, tx, tz, pw, pd, u - 1.15, portalH * 0.5, 0.42, 0, 0, 0, 0.08, portalH - 0.3, 0.10, gold, false);
          emitFace(B_METAL, f, tx, tz, pw, pd, u + 1.15, portalH * 0.5, 0.42, 0, 0, 0, 0.08, portalH - 0.3, 0.10, gold, false);
          emitFace(B_BAR, f, tx, tz, pw, pd, u - 1.06, portalH * 0.5, 0.28, 0, 0, 0, 0.06, portalH - 0.6, 0.06, warmStrip, false);
          emitFace(B_BAR, f, tx, tz, pw, pd, u + 1.06, portalH * 0.5, 0.28, 0, 0, 0, 0.06, portalH - 0.6, 0.06, warmStrip, false);
        }
      }

      // Minimalist designer obsidian planters at outer corners
      if (maxFlank >= 6.5) {
        for (const side of [-1, 1]) {
          const cu = side * (maxFlank - 0.3);
          emitFace(B_BOX, f, tx, tz, pw, pd, cu, 0.42, 1.25, 0, 0, 0, 0.86, 0.84, 0.86, obsidian, false);
          emitFace(B_METAL, f, tx, tz, pw, pd, cu, 0.84, 1.25, 0, 0, 0, 0.90, 0.06, 0.90, gold, false);
          emitFace(B_PUFF, f, tx, tz, pw, pd, cu, 1.18, 1.25, 0, 0.4, 0, 0.72, 0.72, 0.72, 0x3b7a57, false);
        }
      }

      // Brushed-gold diamond/halo fashion emblem on parapet
      emitFace(B_RING, f, tx, tz, pw, pd, 0, base + 0.42, 0.30, 0, 0, 0, 1.65, 1.65, 0.22, gold, false);
      emitFace(B_BAR, f, tx, tz, pw, pd, 0, base + 0.42, 0.34, 0, 0, Math.PI * 0.25, 0.78, 0.78, 0.12, accent, false);
    }
  }

  // 9. Dojo
  function buildDojoKit(tx, tz, pw, pd, base, accent, trim, seed) {
    const darkTimber = 0x261a16;
    const crimson = 0x9c2824;
    const gold = 0xdfb256;
    const granite = 0x8e918c;
    const maxFlank = Math.max(4.4, pw * 0.44);
    const splitU = Math.min(5.4, Math.max(3.8, pw * 0.22));

    for (let f = 0; f < 2; f++) {
      // Center upturned temple entrance eaves (y = 4.1m, hideable for metro_frontage)
      emitFace(B_BOX, f, tx, tz, pw, pd, 0, 4.10, 0.95, 0.24, 0, 0, splitU * 2.0, 0.22, 1.95, darkTimber, true);
      emitFace(B_HIP, f, tx, tz, pw, pd, 0, 4.62, 0.95, 0, 0, 0, splitU * 2.0 + 0.2, 0.86, 1.95, 0x232a36, true);
      emitFace(B_METAL, f, tx, tz, pw, pd, 0, 5.05, 0.95, 0, 0, 0, 4.2, 0.14, 0.20, gold, true);

      // Flanking upturned temple eaves with curved wing tips (ALWAYS visible!)
      const flankW = Math.max(2.0, maxFlank - splitU);
      for (const side of [-1, 1]) {
        const fu = side * (splitU + flankW * 0.5);
        emitFace(B_BOX, f, tx, tz, pw, pd, fu, 4.04, 0.85, 0.26, 0, 0, flankW, 0.20, 1.75, 0x232a36, false);
        emitFace(B_BOX, f, tx, tz, pw, pd, fu, 3.86, 1.66, 0, 0, 0, flankW + 0.15, 0.18, 0.18, darkTimber, false);
        // Upturned corner horn wing
        emitFace(B_BOX, f, tx, tz, pw, pd, side * (maxFlank + 0.2), 4.12, 1.56, 0.12, 0, side * 0.32, 0.95, 0.16, 0.45, darkTimber, false);
        emitFace(B_BOX, f, tx, tz, pw, pd, side * (maxFlank + 0.55), 4.28, 1.56, 0, 0, side * 0.32, 0.22, 0.22, 0.22, gold, false);

        // Twin traditional stone toro lanterns with warm amber core flanking entrance walkway!
        const lu = side * 4.15;
        const lv = 1.95;
        emitFace(B_BOX, f, tx, tz, pw, pd, lu, 0.16, lv, 0, 0, 0, 0.92, 0.32, 0.92, granite, false);
        emitFace(B_CYL, f, tx, tz, pw, pd, lu, 0.72, lv, 0, 0, 0, 0.42, 0.82, 0.42, granite, false);
        emitFace(B_BOX, f, tx, tz, pw, pd, lu, 1.22, lv, 0, 0, 0, 0.76, 0.18, 0.76, granite, false);
        // Glowing warm amber core inside toro firebox
        emitFace(B_ORB, f, tx, tz, pw, pd, lu, 1.54, lv, 0, 0, 0, 0.42, 0.48, 0.42, 0xffaa36, false);
        // Pyramidal stone cap + finial
        emitFace(B_HIP, f, tx, tz, pw, pd, lu, 1.96, lv, 0, 0, 0, 1.18, 0.46, 1.18, granite, false);
        emitFace(B_CONE, f, tx, tz, pw, pd, lu, 2.26, lv, 0, 0, 0, 0.26, 0.22, 0.26, granite, false);
      }

      // Bold dark-timber crest plaque (kamon) mounted above podium cornice (ALWAYS visible!)
      emitFace(B_BOX, f, tx, tz, pw, pd, 0, base + 0.32, 0.35, 0, 0, 0, 3.8, 1.45, 0.28, darkTimber, false);
      emitFace(B_METAL, f, tx, tz, pw, pd, 0, base + 0.32, 0.50, 0, 0, 0, 3.92, 1.56, 0.08, gold, false);
      emitFace(B_RING, f, tx, tz, pw, pd, 0, base + 0.32, 0.56, 0, 0, 0, 1.05, 1.05, 0.16, gold, false);
      emitFace(B_BAR, f, tx, tz, pw, pd, 0, base + 0.32, 0.58, 0, 0, 0, 0.18, 0.85, 0.10, crimson, false);
    }
  }

  // 10. Tech / Media
  function buildTechMediaKit(tx, tz, pw, pd, base, cat, accent, trim, glass, seed) {
    const titanium = 0x3b4558;
    const darkTech = 0x1b2130;
    const ledCol = cat === 'tech' ? mixHex(accent, 0x26e8ff, 0.45) : mixHex(accent, 0xd15bff, 0.45);
    const maxFlank = Math.max(4.2, pw * 0.46);

    for (let f = 0; f < 2; f++) {
      // Sleek cantilevered tech canopy (y = 4.35m, hideable for metro_frontage)
      emitFace(B_METAL, f, tx, tz, pw, pd, 0, 4.35, 1.18, -0.06, 0, 0, 7.8, 0.22, 2.35, titanium, true);
      emitFace(B_BAR, f, tx, tz, pw, pd, 0, 4.32, 2.36, 0, 0, 0, 7.6, 0.12, 0.08, ledCol, true);

      // Sleek angled architectural glass/titanium fin blades along podium flanks & corners (ALWAYS visible!)
      const finH = Math.max(3.8, base + 0.4);
      const finXs = [Math.min(5.2, maxFlank - 1.0), maxFlank];
      for (const fx of finXs) {
        for (const side of [-1, 1]) {
          emitFace(B_METAL, f, tx, tz, pw, pd, side * fx, finH * 0.5, 0.52, 0, side * 0.22, 0, 0.22, finH, 1.15, titanium, false);
          emitFace(B_GLASS, f, tx, tz, pw, pd, side * fx, finH * 0.5, 0.72, 0, side * 0.22, 0, 0.10, finH - 0.3, 1.45, glass, false);
          emitFace(B_BAR, f, tx, tz, pw, pd, side * fx, finH * 0.5, 1.38, 0, side * 0.22, 0, 0.08, finH - 0.5, 0.08, ledCol, false);
        }
      }

      // Flanking futuristic holographic info monoliths (outside doorway clearance at |dx| = 4.35m)
      for (const side of [-1, 1]) {
        emitFace(B_METAL, f, tx, tz, pw, pd, side * 4.35, 1.05, 1.75, 0, 0, 0, 0.48, 2.1, 0.22, darkTech, false);
        emitFace(B_BAR, f, tx, tz, pw, pd, side * 4.35, 1.12, 1.88, 0, 0, 0, 0.30, 1.55, 0.06, ledCol, false);
      }

      // Glowing cyan/violet horizontal LED ticker band wrapping podium crown (+Z/-Z)
      emitFace(B_METAL, f, tx, tz, pw, pd, 0, base - 0.28, 0.26, 0, 0, 0, pw + 0.5, 0.56, 0.48, darkTech, false);
      emitFace(B_BAR, f, tx, tz, pw, pd, 0, base - 0.28, 0.52, 0, 0, 0, pw + 0.55, 0.22, 0.08, ledCol, false);
    }

    // Wrap LED ticker band around side podium crowns (±X)
    for (let f = 2; f < 4; f++) {
      emitFace(B_METAL, f, tx, tz, pw, pd, 0, base - 0.28, 0.26, 0, 0, 0, pd + 0.5, 0.56, 0.48, darkTech, false);
      emitFace(B_BAR, f, tx, tz, pw, pd, 0, base - 0.28, 0.52, 0, 0, 0, pd + 0.55, 0.22, 0.08, ledCol, false);
    }
  }

  // 11. Jewelry — Luxury obsidian & brushed champagne-gold boutique frames, sidewalk gem plinths & 3D diamond emblem
  function buildJewelryKit(tx, tz, pw, pd, base, accent, trim, glass, seed) {
    const obsidian = 0x141622;
    const velvet = 0x241a32;
    const gold = 0xebd07a;
    const diamondCyan = 0x7cf4ff;
    const gemAlt = (seed & 1) === 0 ? 0x46f0c4 : 0x70c8ff;
    const warmGoldLight = 0xffebb8;
    const maxFlank = Math.max(4.4, pw * 0.44);

    for (let f = 0; f < 2; f++) {
      // Luxury obsidian & brushed-gold cantilevered entrance canopy (y = 4.28m, hideable for metro_frontage)
      emitFace(B_METAL, f, tx, tz, pw, pd, 0, 4.28, 1.12, 0, 0, 0, 7.6, 0.34, 2.24, obsidian, true);
      emitFace(B_METAL, f, tx, tz, pw, pd, 0, 4.46, 1.14, 0, 0, 0, 7.76, 0.10, 2.34, gold, true);
      emitFace(B_BAR, f, tx, tz, pw, pd, 0, 4.26, 2.28, 0, 0, 0, 7.2, 0.09, 0.07, warmGoldLight, true);

      // Luxury obsidian-and-brushed-gold illuminated boutique window frames flanking the entrance (ALWAYS visible!)
      const frameH = Math.max(3.8, base - 0.65);
      const windowXs = [Math.min(6.2, maxFlank - 1.0)];
      if (isHighQ && maxFlank >= 10.6) windowXs.push(Math.min(10.2, maxFlank - 0.9));
      for (const wx of windowXs) {
        for (const side of [-1, 1]) {
          const u = side * wx;
          // Obsidian outer boutique frame jambs + cornice lintel + velvet sill
          emitFace(B_METAL, f, tx, tz, pw, pd, u - 1.48, frameH * 0.5, 0.24, 0, 0, 0, 0.36, frameH, 0.44, obsidian, false);
          emitFace(B_METAL, f, tx, tz, pw, pd, u + 1.48, frameH * 0.5, 0.24, 0, 0, 0, 0.36, frameH, 0.44, obsidian, false);
          emitFace(B_METAL, f, tx, tz, pw, pd, u, frameH - 0.18, 0.26, 0, 0, 0, 3.32, 0.36, 0.48, obsidian, false);
          emitFace(B_BOX, f, tx, tz, pw, pd, u, 0.48, 0.24, 0, 0, 0, 2.72, 0.96, 0.38, velvet, false);
          // Brushed champagne-gold inner reveal + vertical & header illumination strips
          emitFace(B_METAL, f, tx, tz, pw, pd, u - 1.24, frameH * 0.5, 0.44, 0, 0, 0, 0.10, frameH - 0.24, 0.10, gold, false);
          emitFace(B_METAL, f, tx, tz, pw, pd, u + 1.24, frameH * 0.5, 0.44, 0, 0, 0, 0.10, frameH - 0.24, 0.10, gold, false);
          emitFace(B_METAL, f, tx, tz, pw, pd, u, frameH - 0.36, 0.44, 0, 0, 0, 2.58, 0.10, 0.10, gold, false);
          emitFace(B_BAR, f, tx, tz, pw, pd, u - 1.14, frameH * 0.54, 0.32, 0, 0, 0, 0.07, frameH - 0.85, 0.07, warmGoldLight, false);
          emitFace(B_BAR, f, tx, tz, pw, pd, u + 1.14, frameH * 0.54, 0.32, 0, 0, 0, 0.07, frameH - 0.85, 0.07, warmGoldLight, false);
          emitFace(B_BAR, f, tx, tz, pw, pd, u, frameH - 0.46, 0.32, 0, 0, 0, 2.25, 0.07, 0.07, diamondCyan, false);
        }
      }

      // Velvet-gold sidewalk showcase plinths (|dx| >= 4.2m strictly clear of doorway!) displaying glowing floating gem orbs
      if (f === 0 || isHighQ) {
        const plinthXs = [Math.max(4.78, Math.min(5.2, maxFlank - 0.6))];
        if (isHighQ && maxFlank >= 9.6) plinthXs.push(Math.min(8.9, maxFlank - 0.7));
        for (let p = 0; p < plinthXs.length; p++) {
          const px = plinthXs[p];
          for (const side of [-1, 1]) {
            const u = side * px;
            const v = 1.62;
            const gemCol = (p + (side > 0 ? 1 : 0)) % 2 === 0 ? diamondCyan : gemAlt;
            // Obsidian plinth base + velvet pedestal body + brushed-gold trim bands
            emitFace(B_METAL, f, tx, tz, pw, pd, u, 0.12, v, 0, 0, 0, 1.02, 0.24, 1.02, obsidian, false);
            emitFace(B_BOX, f, tx, tz, pw, pd, u, 0.64, v, 0, 0, 0, 0.82, 0.82, 0.82, velvet, false);
            emitFace(B_METAL, f, tx, tz, pw, pd, u, 1.08, v, 0, 0, 0, 0.96, 0.10, 0.96, gold, false);
            // Glass vitrine cube + glowing floating gem orb + golden halo ring inside!
            emitFace(B_GLASS, f, tx, tz, pw, pd, u, 1.56, v, 0, 0, 0, 0.78, 0.84, 0.78, glass, false);
            emitFace(B_METAL, f, tx, tz, pw, pd, u, 2.00, v, 0, 0, 0, 0.86, 0.08, 0.86, gold, false);
            emitFace(B_ORB, f, tx, tz, pw, pd, u, 1.56, v, 0, 0, 0, 0.38, 0.44, 0.38, gemCol, false);
            emitFace(B_RING, f, tx, tz, pw, pd, u, 1.56, v, 0.42, side * 0.5, 0, 0.56, 0.56, 0.14, gold, false);
          }
        }
      }

      // Faceted 3D golden-cyan diamond emblem mounted prominently on podium parapet (ALWAYS visible!)
      const dy = base + 0.72;
      emitFace(B_METAL, f, tx, tz, pw, pd, 0, base - 0.18, 0.36, 0, 0, 0, pw + 0.6, 0.36, 0.76, obsidian, false);
      emitFace(B_BAR, f, tx, tz, pw, pd, 0, base - 0.02, 0.74, 0, 0, 0, pw * 0.92, 0.10, 0.08, gold, false);
      // Faceted diamond crown (upright 4-sided pyramid) + pavilion (inverted 4-sided pyramid)
      emitFace(B_HIP, f, tx, tz, pw, pd, 0, dy + 0.34, 0.44, 0, 0, 0, 1.65, 0.68, 1.15, diamondCyan, false);
      emitFace(B_HIP, f, tx, tz, pw, pd, 0, dy - 0.46, 0.44, Math.PI, 0, 0, 1.65, 0.96, 1.15, gold, false);
      emitFace(B_RING, f, tx, tz, pw, pd, 0, dy, 0.44, 0, 0, 0, 2.25, 2.25, 0.24, gold, false);
      emitFace(B_ORB, f, tx, tz, pw, pd, 0, dy + 0.02, 0.58, 0, 0, 0, 0.46, 0.46, 0.46, 0xc8fbff, false);
      emitFace(B_BAR, f, tx, tz, pw, pd, 0, dy + 0.98, 0.46, 0, 0, 0, 0.10, 0.52, 0.10, warmGoldLight, false);
      emitFace(B_BAR, f, tx, tz, pw, pd, 0, dy + 0.98, 0.46, 0, 0, Math.PI * 0.5, 0.10, 0.52, 0.10, diamondCyan, false);
    }

    // Wrap gold crown band along ±X sides
    for (let f = 2; f < 4; f++) {
      emitFace(B_METAL, f, tx, tz, pw, pd, 0, base - 0.18, 0.30, 0, 0, 0, pd + 0.5, 0.36, 0.64, obsidian, false);
      emitFace(B_BAR, f, tx, tz, pw, pd, 0, base - 0.02, 0.64, 0, 0, 0, pd * 0.92, 0.10, 0.08, gold, false);
    }
  }

  // 12. Karaoke — Vibrant neon marquee canopy + rainbow framing tubes + 3D mic & neon equalizer sculpture
  function buildKaraokeKit(tx, tz, pw, pd, base, accent, trim, seed) {
    const indigo = 0x161130;
    const magenta = 0xff3ed2;
    const cyan = 0x2cf2ff;
    const gold = 0xffd64c;
    const violet = 0xb55cff;
    const maxFlank = Math.max(4.4, pw * 0.44);

    for (let f = 0; f < 2; f++) {
      // Vibrant projecting karaoke neon marquee canopy (y = 4.38m, hideable for metro_frontage swap)
      const mW = Math.min(8.8, pw * 0.34);
      emitFace(B_BOX, f, tx, tz, pw, pd, 0, 4.38, 1.28, 0, 0, 0, mW, 0.72, 2.52, indigo, true);
      emitFace(B_METAL, f, tx, tz, pw, pd, 0, 4.76, 1.28, 0, 0, 0, mW + 0.18, 0.12, 2.64, gold, true);
      emitFace(B_BAR, f, tx, tz, pw, pd, 0, 4.38, 2.56, 0, 0, 0, mW - 0.25, 0.24, 0.08, magenta, true);
      emitFace(B_BAR, f, tx, tz, pw, pd, 0, 4.14, 2.56, 0, 0, 0, mW - 0.25, 0.10, 0.08, cyan, true);

      // Ringed with pulsing magenta/cyan/gold karaoke marquee bulbs (hideable with canopy!)
      const nBulbs = isHighQ ? 11 : 7;
      const bulbCols = [magenta, cyan, gold];
      for (let b = 0; b < nBulbs; b++) {
        const u = -mW * 0.46 + (mW * 0.92) * (b / (nBulbs - 1));
        const topCol = bulbCols[b % 3];
        const botCol = bulbCols[(b + 1) % 3];
        emitFace(B_ORB, f, tx, tz, pw, pd, u, 4.72, 2.60, 0, 0, 0, 0.19, 0.19, 0.19, topCol, true);
        emitFace(B_ORB, f, tx, tz, pw, pd, u, 4.02, 2.60, 0, 0, 0, 0.19, 0.19, 0.19, botCol, true);
      }

      // Twin vertical rainbow neon framing tubes flanking entrance + VIP room lightboxes (ALWAYS visible!)
      const tubeH = Math.max(3.8, base - 0.95);
      for (const side of [-1, 1]) {
        // Inner twin vertical rainbow neon tubes right outside doorway clearance (|u| = 4.30 & 4.68)
        emitFace(B_BAR, f, tx, tz, pw, pd, side * 4.30, 0.55 + tubeH * 0.5, 0.26, 0, 0, 0, 0.16, tubeH, 0.16, magenta, false);
        emitFace(B_BAR, f, tx, tz, pw, pd, side * 4.68, 0.55 + tubeH * 0.5, 0.26, 0, 0, 0, 0.16, tubeH, 0.16, cyan, false);

        // Outer corner twin vertical neon tubes (gold & violet)
        const outerU = Math.min(maxFlank, 9.8);
        if (outerU >= 6.4) {
          emitFace(B_BAR, f, tx, tz, pw, pd, side * (outerU - 0.36), 0.55 + tubeH * 0.5, 0.26, 0, 0, 0, 0.15, tubeH, 0.15, gold, false);
          emitFace(B_BAR, f, tx, tz, pw, pd, side * outerU, 0.55 + tubeH * 0.5, 0.26, 0, 0, 0, 0.15, tubeH, 0.15, violet, false);
        }

        // Flanking upper neon fascia rail with karaoke bulbs
        const flankW = Math.max(2.2, maxFlank - 4.7);
        const flankU = side * (4.7 + flankW * 0.5);
        emitFace(B_BOX, f, tx, tz, pw, pd, flankU, 4.28, 0.48, 0, 0, 0, flankW, 0.44, 0.90, indigo, false);
        emitFace(B_BAR, f, tx, tz, pw, pd, flankU, 4.38, 0.95, 0, 0, 0, flankW - 0.15, 0.11, 0.08, cyan, false);
        emitFace(B_BAR, f, tx, tz, pw, pd, flankU, 4.16, 0.95, 0, 0, 0, flankW - 0.15, 0.11, 0.08, magenta, false);

        // Flanking VIP song-list / karaoke club poster lightbox
        const lbU = side * Math.min(7.1, maxFlank - 0.9);
        if (Math.abs(lbU) >= 5.4) {
          emitFace(B_METAL, f, tx, tz, pw, pd, lbU, 2.15, 0.16, 0, 0, 0, 1.9, 2.5, 0.22, indigo, false);
          emitFace(B_BAR, f, tx, tz, pw, pd, lbU, 2.15, 0.29, 0, 0, 0, 1.58, 2.18, 0.06, side > 0 ? magenta : cyan, false);
          emitFace(B_ORB, f, tx, tz, pw, pd, lbU, 3.55, 0.34, 0, 0, 0, 0.22, 0.22, 0.22, gold, false);
        }

        // Sidewalk VIP entrance neon stanchion post (|dx| = 4.25m, strictly outside doorway!)
        emitFace(B_CYL, f, tx, tz, pw, pd, side * 4.25, 0.55, 1.95, 0, 0, 0, 0.26, 1.10, 0.26, indigo, false);
        emitFace(B_ORB, f, tx, tz, pw, pd, side * 4.25, 1.22, 1.95, 0, 0, 0, 0.32, 0.32, 0.32, side > 0 ? magenta : cyan, false);
      }

      // Facade parapet 3D Glowing Stage Microphone + Neon Equalizer Bar Sculpture (ALWAYS visible!)
      const ey = base + 0.72;
      // Glowing stage microphone centerpiece
      emitFace(B_CYL, f, tx, tz, pw, pd, 0, ey - 0.36, 0.42, 0, 0, -0.26, 0.26, 1.25, 0.26, 0x26293d, false);
      emitFace(B_ORB, f, tx, tz, pw, pd, 0.20, ey + 0.36, 0.44, 0, 0, 0, 0.74, 0.74, 0.74, gold, false);
      emitFace(B_RING, f, tx, tz, pw, pd, 0.20, ey + 0.36, 0.44, 0.35, 0, 0, 1.18, 1.18, 0.18, magenta, false);

      // Symmetrical glowing neon equalizer bars flanking the microphone
      const eqHeights = [0.75, 1.35, 1.85, 1.15];
      const eqCols = [cyan, magenta, gold, violet];
      for (let e = 0; e < eqHeights.length; e++) {
        const hBar = eqHeights[e];
        const col = eqCols[e % eqCols.length];
        const eu = 1.28 + e * 0.58;
        emitFace(B_BAR, f, tx, tz, pw, pd, -eu, base + hBar * 0.5 + 0.08, 0.36, 0, 0, 0, 0.32, hBar, 0.18, col, false);
        emitFace(B_BAR, f, tx, tz, pw, pd, eu, base + hBar * 0.5 + 0.08, 0.36, 0, 0, 0, 0.32, hBar, 0.18, col, false);
      }
    }
  }

  // ==========================================================================
  // ROOFTOP SILHOUETTE BUILDERS (y = t.h, MATCHING TRUE FLOOR HEIGHT!)
  // ==========================================================================

  function buildRooftopFeature(tx, tz, rw, rd, th, floors, cat, roofFeature, accent, trim, glass, seed) {
    const minSide = Math.min(rw, rd);
    const feature = roofFeature || CATEGORY_ROOF_DEFAULT[cat] || 'sky_terrace';

    // 1. Tech / Media (>= 10F): Rooftop Helipad disc + twin glowing communications spires!
    if ((cat === 'tech' || cat === 'media' || feature === 'helipad_spire') && floors >= 10) {
      const padD = clamp(minSide * 0.66, 7.5, 18.0);
      const ledCol = cat === 'tech' ? 0x2ae8ff : 0xd25eff;
      // Dark circular helipad deck + luminous perimeter ring + glowing H marking
      emit(B_CYL, tx, th + 0.22, tz, 0, 0, 0, padD, 0.44, padD, 0x222a38, false);
      emit(B_RING, tx, th + 0.48, tz, Math.PI * 0.5, 0, 0, padD * 0.84, padD * 0.84, 0.38, ledCol, false);
      const hSz = padD * 0.34;
      emit(B_BAR, tx - hSz * 0.38, th + 0.48, tz, 0, 0, 0, hSz * 0.18, 0.12, hSz, 0xfff0a0, false);
      emit(B_BAR, tx + hSz * 0.38, th + 0.48, tz, 0, 0, 0, hSz * 0.18, 0.12, hSz, 0xfff0a0, false);
      emit(B_BAR, tx, th + 0.48, tz, 0, 0, 0, hSz * 0.82, 0.12, hSz * 0.18, 0xfff0a0, false);

      // Twin glowing communications spires on opposite corners
      const spH = clamp(6.5 + floors * 0.35, 8.0, 16.5);
      const offX = rw * 0.38;
      const offZ = rd * 0.38;
      for (const s of [-1, 1]) {
        const sx = tx + s * offX;
        const sz = tz + s * offZ;
        emit(B_METAL, sx, th + 1.0, sz, 0, 0, 0, 1.35, 2.0, 1.35, 0x2c3648, false);
        emit(B_CYL, sx, th + spH * 0.5, sz, 0, 0, 0, 0.38, spH, 0.38, 0x9aa8be, false);
        emit(B_METAL, sx, th + spH * 0.62, sz, 0, 0, 0, 2.2, 0.16, 0.16, 0x6f7f99, false);
        emit(B_RING, sx, th + spH * 0.78, sz, Math.PI * 0.5, 0, 0, 1.4, 1.4, 0.20, ledCol, false);
        emit(B_ORB, sx, th + spH + 0.35, sz, 0, 0, 0, 0.68, 0.68, 0.68, 0xff364c, false);
      }
      return;
    }

    // 2. Bank / Hotel (>= 8F): Classical illuminated crown parapet + golden rooftop clock/crest medallion!
    if ((cat === 'bank' || cat === 'hotel' || feature === 'clock_crest') && floors >= 8) {
      const marble = 0xf0e7d6;
      const gold = 0xe8c36b;
      const pH = 1.65;
      // Illuminated 4-sided classical crown parapet
      emit(B_BOX, tx, th + pH * 0.5, tz + rd * 0.48, 0, 0, 0, rw + 0.6, pH, 0.55, marble, false);
      emit(B_BOX, tx, th + pH * 0.5, tz - rd * 0.48, 0, 0, 0, rw + 0.6, pH, 0.55, marble, false);
      emit(B_BOX, tx + rw * 0.48, th + pH * 0.5, tz, 0, 0, 0, 0.55, pH, rd + 0.6, marble, false);
      emit(B_BOX, tx - rw * 0.48, th + pH * 0.5, tz, 0, 0, 0, 0.55, pH, rd + 0.6, marble, false);
      // Golden illuminated parapet ribbon
      emit(B_BAR, tx, th + pH + 0.12, tz + rd * 0.49, 0, 0, 0, rw + 0.7, 0.22, 0.22, gold, false);
      emit(B_BAR, tx, th + pH + 0.12, tz - rd * 0.49, 0, 0, 0, rw + 0.7, 0.22, 0.22, gold, false);
      emit(B_BAR, tx + rw * 0.49, th + pH + 0.12, tz, 0, 0, 0, 0.22, 0.22, rd + 0.7, gold, false);
      emit(B_BAR, tx - rw * 0.49, th + pH + 0.12, tz, 0, 0, 0, 0.22, 0.22, rd + 0.7, gold, false);

      // Stepped classical penthouse + golden rooftop clock/crest medallion on front & back
      const cD = clamp(minSide * 0.24, 3.2, 5.4);
      emit(B_BOX, tx, th + cD * 0.55, tz, 0, 0, 0, rw * 0.52, cD * 1.1, rd * 0.52, marble, false);
      emit(B_HIP, tx, th + cD * 1.1 + 1.1, tz, 0, 0, 0, rw * 0.56, 2.2, rd * 0.56, 0x3b4e5a, false);
      for (const s of [-1, 1]) {
        const cz = tz + s * (rd * 0.26 + 0.28);
        const cy = th + cD * 0.62;
        emit(B_CYL, tx, cy, cz, Math.PI * 0.5, 0, 0, cD * 0.82, 0.24, cD * 0.82, 0xfff7e4, false);
        emit(B_RING, tx, cy, cz + s * 0.14, 0, 0, 0, cD * 0.88, cD * 0.88, 0.30, gold, false);
        emit(B_BAR, tx - cD * 0.12, cy + cD * 0.10, cz + s * 0.20, 0, 0, 0.65, 0.14, cD * 0.32, 0.10, 0x201d1a, false);
        emit(B_BAR, tx + cD * 0.14, cy + cD * 0.12, cz + s * 0.20, 0, 0, -0.55, 0.14, cD * 0.38, 0.10, 0x201d1a, false);
      }
      return;
    }

    // 3. Clinic: Illuminated rooftop medical cross beacon!
    if (cat === 'clinic' || feature === 'medical_cross') {
      const crossCol = (seed & 1) === 0 ? 0x1ef29b : 0xff3b5c;
      const sz = clamp(minSide * 0.24, 3.2, 6.2);
      // Clean white medical penthouse pedestal + glowing teal trim
      emit(B_BOX, tx, th + 0.8, tz, 0, 0, 0, rw * 0.42, 1.6, rd * 0.42, 0xf2f7fa, false);
      emit(B_BAR, tx, th + 1.55, tz + rd * 0.21 + 0.05, 0, 0, 0, rw * 0.43, 0.18, 0.10, 0x16b8a6, false);
      emit(B_BAR, tx, th + 1.55, tz - rd * 0.21 - 0.05, 0, 0, 0, rw * 0.43, 0.18, 0.10, 0x16b8a6, false);
      // Tall luminous 3D Medical Cross Beacon (both X and Z axes so readable from 360°!)
      const cy = th + 1.8 + sz * 0.52;
      emit(B_RING, tx, cy, tz, 0, 0, 0, sz * 1.18, sz * 1.18, 0.32, 0x80ffea, false);
      emit(B_BAR, tx, cy, tz, 0, 0, 0, sz, sz * 0.28, sz * 0.28, crossCol, false);
      emit(B_BAR, tx, cy, tz, 0, 0, 0, sz * 0.28, sz, sz * 0.28, crossCol, false);
      emit(B_BAR, tx, cy, tz, 0, 0, 0, sz * 0.28, sz * 0.28, sz, crossCol, false);
      emit(B_ORB, tx, cy + sz * 0.65, tz, 0, 0, 0, 0.62, 0.62, 0.62, crossCol, false);
      return;
    }

    // 4. Ramen / Izakaya / Dojo (1F–5F): Authentic Pitched Japanese Tiled Hip/Gable Roof!
    if ((cat === 'ramen' || cat === 'izakaya' || cat === 'dojo' || feature === 'lantern_eaves' || feature === 'torii_roof') && floors <= 5) {
      const roofTile = cat === 'dojo' ? 0x1e2532 : 0x283140;
      const timber = 0x2e1e18;
      const gold = 0xdfb256;
      const roofH = clamp(minSide * 0.16, 2.8, 5.2);
      // Wide overhanging Japanese tiled hipped roof capping the building flush at y = t.h!
      emit(B_BOX, tx, th + 0.18, tz, 0, 0, 0, rw + 2.6, 0.36, rd + 2.6, timber, false);
      emit(B_HIP, tx, th + 0.32 + roofH * 0.5, tz, 0, 0, 0, rw + 2.8, roofH, rd + 2.8, roofTile, false);
      // Prominent traditional roof ridge beam + upturned golden gable finials (shachihoko)
      const ridgeLen = Math.max(4.0, rw * 0.55);
      const ridgeY = th + 0.32 + roofH;
      emit(B_BOX, tx, ridgeY, tz, 0, 0, 0, ridgeLen, 0.52, 0.58, timber, false);
      emit(B_METAL, tx, ridgeY + 0.30, tz, 0, 0, 0, ridgeLen + 0.4, 0.16, 0.24, gold, false);
      for (const s of [-1, 1]) {
        emit(B_METAL, tx + s * (ridgeLen * 0.52), ridgeY + 0.52, tz, 0, 0, s * 0.28, 0.45, 0.85, 0.36, gold, false);
      }
      // Subtle warm under-eave lantern glow along front & back eaves
      emit(B_BAR, tx, th - 0.08, tz + rd * 0.5 + 0.95, 0, 0, 0, rw * 0.85, 0.10, 0.10, 0xffaa44, false);
      emit(B_BAR, tx, th - 0.08, tz - rd * 0.5 - 0.95, 0, 0, 0, rw * 0.85, 0.10, 0.10, 0xffaa44, false);
      return;
    }

    // 5. Florist / Bakery / Cafe / Patisserie (1F–4F): Rooftop Glass Pergola / Cozy Cafe Terrace!
    if ((cat === 'florist' || cat === 'cafe' || cat === 'bakery' || cat === 'patisserie'
        || feature === 'glass_pergola' || feature === 'awning_emblem') && floors <= 4) {
      const wood = 0x875838;
      const iron = 0x263230;
      const pW = rw * 0.68;
      const pD = rd * 0.64;

      // Perimeter terrace balustrade (translucent glass + warm wood coping rail)
      emit(B_GLASS, tx, th + 0.55, tz + rd * 0.47, 0, 0, 0, rw * 0.94, 1.0, 0.10, glass, false);
      emit(B_GLASS, tx, th + 0.55, tz - rd * 0.47, 0, 0, 0, rw * 0.94, 1.0, 0.10, glass, false);
      emit(B_BOX, tx, th + 1.08, tz + rd * 0.47, 0, 0, 0, rw * 0.96, 0.14, 0.22, wood, false);
      emit(B_BOX, tx, th + 1.08, tz - rd * 0.47, 0, 0, 0, rw * 0.96, 0.14, 0.22, wood, false);

      if (cat === 'florist' || feature === 'glass_pergola') {
        // Botanical rooftop glass greenhouse conservatory + colorful flower puffs!
        const ghH = 3.2;
        emit(B_GLASS, tx, th + ghH * 0.5, tz, 0, 0, 0, pW, ghH, pD, glass, false);
        emit(B_HIP, tx, th + ghH + 1.15, tz, 0, 0, 0, pW + 0.6, 2.3, pD + 0.6, mixHex(glass, 0xd8fff0, 0.45), false);
        // Dark-iron corner & ridge conservatory ribs
        for (const sx of [-0.5, 0.5]) for (const sz of [-0.5, 0.5]) {
          emit(B_METAL, tx + sx * pW, th + ghH * 0.5, tz + sz * pD, 0, 0, 0, 0.22, ghH, 0.22, iron, false);
          // Lush corner rooftop flower puffs
          const fCol = FLOWER_PALETTE[(seed + (sx > 0 ? 1 : 0) + (sz > 0 ? 2 : 0)) % FLOWER_PALETTE.length];
          emit(B_PUFF, tx + sx * (rw * 0.40), th + 0.95, tz + sz * (rd * 0.40), 0, sx + sz, 0, 1.75, 1.35, 1.75, fCol, false);
        }
        emit(B_ORB, tx, th + ghH + 2.45, tz, 0, 0, 0, 0.45, 0.45, 0.45, 0xffe9a6, false);
      } else {
        // Cozy rooftop cafe/bakery pergola trellis + rooftop bistro parasols + fairy lights!
        const pgH = 3.0;
        for (const sx of [-0.5, 0.5]) for (const sz of [-0.5, 0.5]) {
          emit(B_BOX, tx + sx * pW, th + pgH * 0.5, tz + sz * pD, 0, 0, 0, 0.26, pgH, 0.26, wood, false);
          emit(B_PUFF, tx + sx * (rw * 0.41), th + 0.82, tz + sz * (rd * 0.41), 0, 0.7, 0, 1.45, 1.15, 1.45, 0x4fb360, false);
        }
        // Overhead pergola beams & warm string-light orbs
        const nBeams = 4;
        for (let k = 0; k < nBeams; k++) {
          const bx = tx - pW * 0.5 + (pW * k) / (nBeams - 1);
          emit(B_BOX, bx, th + pgH, tz, 0, 0, 0, 0.20, 0.22, pD + 0.8, wood, false);
          emit(B_ORB, bx, th + pgH - 0.24, tz + pD * 0.45, 0, 0, 0, 0.28, 0.28, 0.28, 0xffe296, false);
        }
        // Twin rooftop bistro parasols
        for (const s of [-1, 1]) {
          const ux = tx + s * (pW * 0.26);
          emit(B_CYL, ux, th + 1.25, tz, 0, 0, 0, 0.08, 2.5, 0.08, wood, false);
          emit(B_CONE, ux, th + 2.45, tz, 0, 0, 0, 2.8, 0.68, 2.8, accent, false);
        }
      }
      return;
    }

    // 6. All Other Buildings (Cinema, Arcade, Vinyl, Fashion, Gallery, Bookstore, plus mid/tall retail & <10F tech):
    //    Bold neon rooftop sculptural crown / billboard truss / spotlight rail!
    const crownW = rw * 0.76;
    const crownD = rd * 0.76;
    const frameH = clamp(2.4 + Math.min(floors, 16) * 0.14, 2.6, 4.8);
    const frameCol = 0x1c2230;
    const goldOrAccent = (cat === 'fashion' || cat === 'gallery' || cat === 'bank' || cat === 'hotel' || cat === 'jewelry') ? 0xe6c26e : accent;

    // Rooftop structural spotlight rail / parapet frame
    emit(B_METAL, tx, th + 0.55, tz + rd * 0.46, 0, 0, 0, rw * 0.92, 1.1, 0.28, frameCol, false);
    emit(B_METAL, tx, th + 0.55, tz - rd * 0.46, 0, 0, 0, rw * 0.92, 1.1, 0.28, frameCol, false);
    emit(B_BAR, tx, th + 1.16, tz + rd * 0.46, 0, 0, 0, rw * 0.90, 0.18, 0.16, goldOrAccent, false);
    emit(B_BAR, tx, th + 1.16, tz - rd * 0.46, 0, 0, 0, rw * 0.90, 0.18, 0.16, goldOrAccent, false);

    if (cat === 'jewelry' || feature === 'diamond_crown') {
      // Luxury faceted 3D golden-cyan rooftop diamond crown sculpture!
      const gold = 0xebd07a;
      const diamondCyan = 0x76f4ff;
      const dW = clamp(minSide * 0.26, 3.4, 6.2);
      const baseH = 1.45;
      emit(B_BAR, tx + rw * 0.46, th + 1.16, tz, 0, 0, 0, 0.16, 0.18, rd * 0.90, gold, false);
      emit(B_BAR, tx - rw * 0.46, th + 1.16, tz, 0, 0, 0, 0.16, 0.18, rd * 0.90, gold, false);
      emit(B_METAL, tx, th + baseH * 0.5, tz, 0, 0, 0, dW * 0.85, baseH, dW * 0.85, 0x151722, false);
      emit(B_METAL, tx, th + baseH + 0.08, tz, 0, 0, 0, dW * 0.94, 0.16, dW * 0.94, gold, false);
      const midY = th + baseH + dW * 0.62;
      emit(B_HIP, tx, midY - dW * 0.28, tz, Math.PI, 0, 0, dW, dW * 0.62, dW, gold, false);
      emit(B_HIP, tx, midY + dW * 0.20, tz, 0, 0, 0, dW, dW * 0.42, dW, diamondCyan, false);
      emit(B_ORB, tx, midY + 0.05, tz, 0, 0, 0, dW * 0.34, dW * 0.34, dW * 0.34, 0xd8fcff, false);
      emit(B_RING, tx, midY, tz, 0, 0.4, 0, dW * 1.24, dW * 1.24, 0.26, gold, false);
      emit(B_RING, tx, midY, tz, 0, -0.9, 0, dW * 1.10, dW * 1.10, 0.22, diamondCyan, false);
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
        emit(B_ORB, tx + sx * (rw * 0.42), th + 1.45, tz + sz * (rd * 0.42), 0, 0, 0, 0.44, 0.44, 0.44, gold, false);
      }
      return;
    }

    if (cat === 'karaoke' || feature === 'karaoke_neon') {
      // Giant rooftop 3D glowing stage microphone + rainbow neon equalizer bar sculpture!
      const magenta = 0xff3ed2;
      const cyan = 0x2cf2ff;
      const gold = 0xffd64c;
      const violet = 0xb55cff;
      const spanW = Math.min(crownW, 13.5);
      const micH = clamp(minSide * 0.28, 3.6, 6.4);
      emit(B_METAL, tx, th + 0.65, tz, 0, 0, 0, spanW * 0.92, 1.3, 1.6, 0x181332, false);
      emit(B_BAR, tx, th + 1.34, tz, 0, 0, 0, spanW * 0.96, 0.20, 1.68, magenta, false);
      emit(B_CYL, tx, th + 1.3 + micH * 0.42, tz, 0, 0, -0.22, 0.56, micH * 0.85, 0.56, 0x25283d, false);
      emit(B_ORB, tx + micH * 0.14, th + 1.3 + micH * 0.92, tz, 0, 0, 0, 1.65, 1.65, 1.65, gold, false);
      emit(B_RING, tx + micH * 0.14, th + 1.3 + micH * 0.92, tz, 0.35, 0, 0, 2.55, 2.55, 0.28, cyan, false);
      const eqCols = [cyan, magenta, gold, violet];
      const eqFracs = [0.55, 0.92, 0.72, 0.42];
      const step = Math.min(1.45, (spanW * 0.42) / eqFracs.length);
      for (let e = 0; e < eqFracs.length; e++) {
        const bh = micH * eqFracs[e];
        const ex = 1.65 + e * step;
        const col = eqCols[e % eqCols.length];
        emit(B_BAR, tx - ex, th + 1.35 + bh * 0.5, tz, 0, 0, 0, 0.52, bh, 0.36, col, false);
        emit(B_BAR, tx + ex, th + 1.35 + bh * 0.5, tz, 0, 0, 0, 0.52, bh, 0.36, col, false);
        emit(B_ORB, tx - ex, th + 1.35 + bh + 0.32, tz, 0, 0, 0, 0.42, 0.42, 0.42, gold, false);
        emit(B_ORB, tx + ex, th + 1.35 + bh + 0.32, tz, 0, 0, 0, 0.42, 0.42, 0.42, gold, false);
      }
      return;
    }

    if (cat === 'vinyl' || feature === 'vinyl_sculpture') {
      // Giant rooftop glowing vinyl disc sculpture!
      const discD = clamp(minSide * 0.36, 4.2, 7.6);
      emit(B_METAL, tx, th + 0.7, tz, 0, 0, 0, discD * 0.6, 1.4, 1.2, frameCol, false);
      emit(B_CYL, tx, th + discD * 0.55 + 0.6, tz, Math.PI * 0.5, 0, 0, discD, 0.32, discD, 0x14161e, false);
      emit(B_RING, tx, th + discD * 0.55 + 0.6, tz, 0, 0, 0, discD * 0.88, discD * 0.88, 0.35, accent, false);
      emit(B_ORB, tx, th + discD * 0.55 + 0.6, tz, 0, 0, 0, discD * 0.24, discD * 0.24, 0.48, 0xffe280, false);
    } else if (cat === 'cinema' || cat === 'arcade' || feature === 'marquee_crown') {
      // Bold neon rooftop billboard truss + glowing marquee bulb crown
      const bbW = Math.min(crownW, 13.5);
      emit(B_METAL, tx - bbW * 0.42, th + frameH * 0.5, tz, 0, 0, 0, 0.36, frameH, 0.36, 0x424d66, false);
      emit(B_METAL, tx + bbW * 0.42, th + frameH * 0.5, tz, 0, 0, 0, 0.36, frameH, 0.36, 0x424d66, false);
      emit(B_BOX, tx, th + frameH * 0.72, tz, 0, 0, 0, bbW, frameH * 0.55, 0.48, 0x181c2e, false);
      emit(B_BAR, tx, th + frameH + 0.08, tz, 0, 0, 0, bbW + 0.3, 0.26, 0.56, accent, false);
      const nOrbs = isHighQ ? 5 : 3;
      for (let k = 0; k < nOrbs; k++) {
        const ox = tx - bbW * 0.44 + (bbW * 0.88) * (k / (nOrbs - 1));
        emit(B_ORB, ox, th + frameH + 0.38, tz, 0, 0, 0, 0.42, 0.42, 0.42, (k & 1) === 0 ? 0xffe27a : accent, false);
      }
    } else if (cat === 'bookstore') {
      // Warm rooftop reading glass lantern skylight
      const skW = crownW * 0.62;
      const skD = crownD * 0.56;
      emit(B_GLASS, tx, th + 1.35, tz, 0, 0, 0, skW, 2.4, skD, glass, false);
      emit(B_HIP, tx, th + 3.25, tz, 0, 0, 0, skW + 0.5, 1.6, skD + 0.5, 0x5c3c28, false);
      emit(B_BAR, tx, th + 1.2, tz, 0, 0, 0, skW * 0.72, 0.35, skD * 0.72, 0xffd996, false);
    } else if (cat === 'tech' || cat === 'media') {
      // Compact <10F tech/media rooftop data mast + glowing halo
      const mH = 5.2;
      emit(B_METAL, tx, th + 0.8, tz, 0, 0, 0, crownW * 0.4, 1.6, crownD * 0.4, 0x2a3345, false);
      emit(B_CYL, tx, th + mH * 0.5, tz, 0, 0, 0, 0.32, mH, 0.32, 0x9aa8be, false);
      emit(B_RING, tx, th + mH * 0.75, tz, Math.PI * 0.5, 0, 0, 2.6, 2.6, 0.24, accent, false);
      emit(B_ORB, tx, th + mH + 0.35, tz, 0, 0, 0, 0.56, 0.56, 0.56, 0x38eeff, false);
    } else {
      // Fashion / Gallery / Mid-rise sculptural interlocking glowing crown rings + spotlights
      const sc = clamp(minSide * 0.26, 3.0, 6.2);
      emit(B_METAL, tx, th + 0.85, tz, 0, 0, 0, sc * 0.85, 1.7, sc * 0.85, frameCol, false);
      emit(B_RING, tx, th + 1.7 + sc * 0.48, tz, 0, 0.35, 0, sc, sc, 0.28, goldOrAccent, false);
      emit(B_RING, tx, th + 1.7 + sc * 0.48, tz, 0, -0.85, 0, sc * 0.82, sc * 0.82, 0.24, accent, false);
      for (const s of [-1, 1]) {
        emit(B_ORB, tx + s * (rw * 0.42), th + 1.4, tz + rd * 0.42, 0, 0, 0, 0.42, 0.42, 0.42, 0xffe8b4, false);
      }
    }
  }

  // ==========================================================================
  // ITERATE EVERY BUILDING IN `towers`
  // ==========================================================================

  const list = Array.isArray(towers) ? towers : [];
  for (let i = 0; i < list.length; i++) {
    const t = list[i];
    if (!t) continue;

    const tx = fin(t.x, 0);
    const tz = fin(t.z, 0);
    const pw = Math.max(8, fin(t.pw, fin(t.w, 28)));
    const pd = Math.max(8, fin(t.pd, fin(t.d, 28)));
    const w = Math.max(6, fin(t.w, pw * 0.84));
    const d = Math.max(6, fin(t.d, pd * 0.84));
    const floors = Math.max(1, Math.round(fin(t.floors,
      (Number.isFinite(t.h) && t.h <= 7.0) ? 1
        : (Number.isFinite(t.h) && t.h <= 13.0) ? 2
          : Math.max(2, Math.round((fin(t.h, 19) - 11.0) / 4.0) + 2))));
    const base = fin(t.base, floors === 1 ? 5.6 : 11.0);
    const h = fin(t.h, floors === 1 ? 5.6 : (floors === 2 ? 11.0 : 11.0 + (floors - 2) * 4.0));
    const isLowRise = floors <= 2 || (t.upperFloors != null && t.upperFloors <= 0);
    const roofW = isLowRise ? pw : w;
    const roofD = isLowRise ? pd : d;

    const brand = t.brand || {};
    const cat = String(brand.category || brand.propKit || 'cafe').toLowerCase();
    const kit = String(brand.propKit || cat).toLowerCase();
    const roofFeature = brand.roofFeature || CATEGORY_ROOF_DEFAULT[cat] || 'sky_terrace';
    const accent = Number.isFinite(brand.accentHex) ? brand.accentHex : 0x4cc8ff;
    const trim = Number.isFinite(brand.trimHex) ? brand.trimHex : 0xefe4cf;
    const glass = Number.isFinite(brand.glassHex) ? brand.glassHex : 0x9ed8f5;
    const seed = (fin(t.signSeed, i * 37 + 13) | 0) ^ (i * 131);

    curTower = t;
    curTowerIdx = t.index != null ? t.index : i;
    curTx = tx;
    curTz = tz;
    curPd = pd;
    curHideList = [];

    // Street-level bespoke architectural kit
    switch (kit) {
      case 'cafe':
      case 'bakery':
      case 'patisserie':
        buildCafeBakeryKit(tx, tz, pw, pd, base, kit, accent, trim, seed);
        break;
      case 'ramen':
      case 'izakaya':
        buildRamenIzakayaKit(tx, tz, pw, pd, base, kit, accent, trim, seed);
        break;
      case 'florist':
        buildFloristKit(tx, tz, pw, pd, base, accent, trim, glass, seed);
        break;
      case 'cinema':
      case 'arcade':
        buildCinemaArcadeKit(tx, tz, pw, pd, base, kit, accent, trim, seed);
        break;
      case 'bank':
      case 'hotel':
        buildBankHotelKit(tx, tz, pw, pd, base, kit, accent, trim, seed);
        break;
      case 'clinic':
        buildClinicKit(tx, tz, pw, pd, base, accent, trim, glass, seed);
        break;
      case 'bookstore':
      case 'vinyl':
      case 'gallery':
        buildCultureKit(tx, tz, pw, pd, base, kit, accent, trim, seed);
        break;
      case 'fashion':
        buildFashionKit(tx, tz, pw, pd, base, accent, trim, glass, seed);
        break;
      case 'dojo':
        buildDojoKit(tx, tz, pw, pd, base, accent, trim, seed);
        break;
      case 'tech':
      case 'media':
        buildTechMediaKit(tx, tz, pw, pd, base, kit, accent, trim, glass, seed);
        break;
      case 'jewelry':
        buildJewelryKit(tx, tz, pw, pd, base, accent, trim, glass, seed);
        break;
      case 'karaoke':
        buildKaraokeKit(tx, tz, pw, pd, base, accent, trim, seed);
        break;
      default:
        buildCafeBakeryKit(tx, tz, pw, pd, base, 'cafe', accent, trim, seed);
        break;
    }

    // Rooftop bespoke signature silhouette at exact y = h
    buildRooftopFeature(tx, tz, roofW, roofD, h, floors, cat, roofFeature, accent, trim, glass, seed);

    if (curHideList.length > 0) {
      hideByTower.set(t, curHideList);
      if (t.index != null) hideByIndex.set(t.index, curHideList);
    }
  }
  curTower = null;
  curHideList = null;

  // ==========================================================================
  // BUILD INSTANCED MESHES (<= 10 DRAW CALLS TOTAL!)
  // ==========================================================================

  const group = new T.Group();
  group.name = 'city_storefronts_3d';

  const geos = [
    new T.BoxGeometry(1, 1, 1),                      // B_BOX
    new T.CylinderGeometry(0.5, 0.5, 1, 6),          // B_CYL
    createHipRoofGeometry(T),                         // B_HIP
    new T.ConeGeometry(0.5, 1, 8),                   // B_CONE
    createFoliagePuffGeometry(T),                     // B_PUFF
    new T.BoxGeometry(1, 1, 1),                      // B_METAL
    new T.BoxGeometry(1, 1, 1),                      // B_GLASS
    new T.SphereGeometry(0.5, 6, 4),                 // B_ORB
    new T.BoxGeometry(1, 1, 1),                      // B_BAR
    new T.TorusGeometry(0.5, 0.11, 4, 12),           // B_RING
  ];

  const metalMat = new T.MeshStandardMaterial({
    color: 0xffffff,
    metalness: 0.68,
    roughness: 0.26,
  });
  const glassMat = new T.MeshStandardMaterial({
    color: 0xffffff,
    metalness: 0.15,
    roughness: 0.12,
    transparent: true,
    opacity: 0.44,
    depthWrite: false,
  });
  const glowOrbMat = new T.MeshBasicMaterial({ color: 0xffffff });
  const glowBarMat = new T.MeshBasicMaterial({ color: 0xffffff });
  const glowRingMat = new T.MeshBasicMaterial({ color: 0xffffff });

  const mats = [
    makeMatteMat(),  // B_BOX
    makeMatteMat(),  // B_CYL
    makeMatteMat(),  // B_HIP
    makeMatteMat(),  // B_CONE
    makeMatteMat(),  // B_PUFF
    metalMat,        // B_METAL
    glassMat,        // B_GLASS
    glowOrbMat,      // B_ORB
    glowBarMat,      // B_BAR
    glowRingMat,     // B_RING
  ];

  const batchNames = [
    'sf_box_matte',
    'sf_cyl_column',
    'sf_hip_roof',
    'sf_parasol_cone',
    'sf_foliage_puff',
    'sf_metal_trim',
    'sf_glass_canopy',
    'sf_glow_orb',
    'sf_glow_bar',
    'sf_glow_ring',
  ];

  const meshes = new Array(BATCH_COUNT).fill(null);
  const _m = new T.Matrix4();
  const _p = new T.Vector3();
  const _e = new T.Euler(0, 0, 0, 'YXZ');
  const _q = new T.Quaternion();
  const _s = new T.Vector3();
  const _c = new T.Color();

  let drawCalls = 0;
  let propCount = 0;

  for (let b = 0; b < BATCH_COUNT; b++) {
    const bucket = batches[b];
    const cnt = bucket.count;
    if (cnt <= 0) continue;

    const inst = new T.InstancedMesh(geos[b], mats[b], cnt);
    inst.name = batchNames[b];
    inst.frustumCulled = false;
    inst.castShadow = false;
    inst.receiveShadow = b < B_GLASS;

    const data = bucket.data;
    const cols = bucket.cols;
    for (let k = 0; k < cnt; k++) {
      const o = k * 9;
      _p.set(data[o], data[o + 1], data[o + 2]);
      _e.set(data[o + 3], data[o + 4], data[o + 5]);
      _q.setFromEuler(_e);
      _s.set(data[o + 6], data[o + 7], data[o + 8]);
      _m.compose(_p, _q, _s);
      inst.setMatrixAt(k, _m);
      _c.setHex(cols[k]);
      inst.setColorAt(k, _c);
    }
    inst.instanceMatrix.needsUpdate = true;
    if (inst.instanceColor) inst.instanceColor.needsUpdate = true;

    meshes[b] = inst;
    group.add(inst);
    drawCalls++;
    propCount += cnt;
  }

  if (root && typeof root.add === 'function') {
    root.add(group);
  }

  // Dirty flags array reused inside setDetailed (zero allocations)
  const touched = new Uint8Array(BATCH_COUNT);

  function setDetailed(t, detailed) {
    if (!t) return;
    const want = !!detailed;
    if (detailedState.get(t) === want) return;
    detailedState.set(t, want);

    const recs = hideByTower.get(t) || (t.index != null ? hideByIndex.get(t.index) : null);
    if (!recs || recs.length === 0) return;

    touched.fill(0);
    for (let i = 0; i < recs.length; i++) {
      const r = recs[i];
      const mesh = meshes[r.batchIdx];
      if (!mesh) continue;
      mesh.instanceMatrix.array[r.instIdx * 16 + 13] = want ? -5000 : r.origY;
      touched[r.batchIdx] = 1;
    }
    for (let b = 0; b < BATCH_COUNT; b++) {
      if (touched[b] && meshes[b]) {
        meshes[b].instanceMatrix.needsUpdate = true;
      }
    }
  }

  // Zero-allocation subtle emissive pulse on lanterns, marquee bulbs, neon bars, and rooftop rings
  function update(time, night) {
    const tSec = fin(time, 0);
    const n = clamp(fin(night, 0), 0, 1);

    const orbPulse = (0.82 + 0.48 * n) * (0.93 + 0.07 * Math.sin(tSec * 2.8));
    glowOrbMat.color.setRGB(orbPulse, orbPulse * 0.98, orbPulse * 0.94);

    const barPulse = (0.84 + 0.50 * n) * (0.95 + 0.05 * Math.sin(tSec * 3.9 + 1.1));
    glowBarMat.color.setRGB(barPulse, barPulse, barPulse);

    const ringPulse = (0.84 + 0.50 * n) * (0.94 + 0.06 * Math.sin(tSec * 2.2 + 2.4));
    glowRingMat.color.setRGB(ringPulse, ringPulse, ringPulse);

    glassMat.opacity = 0.42 + 0.10 * n;
  }

  let disposed = false;
  function dispose() {
    if (disposed) return;
    disposed = true;
    if (group.parent) {
      group.parent.remove(group);
    }
    for (let b = 0; b < BATCH_COUNT; b++) {
      if (geos[b]) geos[b].dispose();
      if (mats[b]) mats[b].dispose();
      meshes[b] = null;
    }
    hideByTower.clear();
    hideByIndex.clear();
  }

  return {
    group,
    drawCalls,
    propCount,
    setDetailed,
    update,
    dispose,
  };
}
