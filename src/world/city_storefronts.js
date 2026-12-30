// Thành Phố Aether — Category-Specific 3D Storefront & Rooftop Architecture Kits (HD Edition)
// Builds unmistakable street-level & rooftop 3D signature architecture across all 20 venue
// categories (incl. Bakery, Jewelry & Karaoke) strictly within BATCH_COUNT === 10 InstancedMesh
// draw calls, strict front/back 4m x 3.35m doorway clearance, clean setDetailed() swap,
// zero-allocation animated update(dt, t, night) / update(t, night), and spotless dispose().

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

// Sculpted 4-lobe low-poly flower / emerald boxwood foliage cluster centered around origin (~1m, 32 tris)
function createFoliagePuffGeometry(T) {
  const lobeA = new T.OctahedronGeometry(0.44, 0);
  const lobeB = new T.OctahedronGeometry(0.35, 0);
  const lobeC = new T.OctahedronGeometry(0.34, 0);
  const lobeD = new T.OctahedronGeometry(0.31, 0);
  const merged = mergeStaticParts(T, [
    { geo: lobeA, pos: [0, 0.04, 0], scale: [1.10, 0.92, 1.10] },
    { geo: lobeB, pos: [-0.27, -0.02, 0.16], rot: [0.3, 0.7, 0.2] },
    { geo: lobeC, pos: [0.27, -0.01, 0.12], rot: [-0.2, 1.1, 0.4] },
    { geo: lobeD, pos: [0.02, 0.24, -0.18], rot: [0.4, -0.6, 0.1] },
  ], false);
  lobeA.dispose();
  lobeB.dispose();
  lobeC.dispose();
  lobeD.dispose();
  return merged;
}

// Rectangular-aligned 4-sided pitched hip roof (unit 1x1x1 bounds: y in [-0.5, +0.5], xz in [-0.5, +0.5])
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

// Batch indices (STRICTLY 10 DRAW CALLS MAXIMUM — NEVER EXCEED!)
const B_BOX = 0;       // matte architectural boxes (wood, stone, fabric awnings, noren, planters, chalkboards)
const B_CYL = 1;       // cylinders (fluted columns, bistro tables/chairs, bamboo, barrels, vinyl discs, helipads, spires)
const B_HIP = 2;       // 4-sided rectangular hip/gable roofs (Japanese hisashi roofs, pediments, diamonds, toro caps)
const B_CONE = 3;      // 8-sided cones (striped parasols, satellite dishes, flower baskets, mannequin skirts, finials)
const B_PUFF = 4;      // sculpted multi-lobe flower / emerald boxwood topiary clusters
const B_METAL = 5;     // brushed gold / obsidian titanium / wrought-iron brackets, pilasters & frames
const B_GLASS = 6;     // translucent conservatory / bell dome / vitrine / architectural fin / terrace glass
const B_ORB = 7;       // glowing orbs (chochin lanterns, marquee bulbs, gems, beacons, spotlights, microphones)
const B_BAR = 8;       // glowing bars (medical crosses, neon tubes, uplights, LED tickers, equalizer bars, music notes)
const B_RING = 9;      // glowing rings (helipad halos, vinyl grooves, diamond sparkles, energy crowns, clock bezels)
const BATCH_COUNT = 10;

// Zero-allocation animation kinds (applied only to non-hideable instances in update)
const ANIM_BOB_LANTERN = 1;   // gentle vertical bob + breeze sway (chochin lanterns)
const ANIM_FLOAT_BOB = 2;     // vertical levitation bob (holograms, vitrine gems, floating notes)
const ANIM_SPIN_Y = 3;        // gyroscopic Y-axis spin (energy rings, diamond crowns, holo halos)
const ANIM_SPIN_Z = 4;        // Z-face turntable spin (rooftop vinyl disc, groove ring, film reels)
const ANIM_ORBIT_Z = 5;       // circular XY orbit around disc center (vinyl specular pip)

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
  // perm = [0|1, ...] (1 = rooftop crown or Hero Plaza -> always drawn; 0 = streamable street prop culled >260m)
  const batches = [];
  for (let b = 0; b < BATCH_COUNT; b++) {
    batches.push({ data: [], cols: [], perm: [], tIdx: [], hide: [], anim: [], count: 0 });
  }

  // Hideable records per tower (center entrance canopies/noren cleanly swapped in setDetailed)
  const hideByTower = new Map();
  const hideByIndex = new Map();
  const detailedState = new WeakMap();

  // Animated instance registry (populated once at build time; zero per-frame allocations)
  const animList = [];
  const animBatchMask = new Uint8Array(BATCH_COUNT);

  let curTower = null;
  let curTowerIdx = -1;
  let curIsHero = false;
  let curIsRoof = false;
  let curTx = 0;
  let curTz = 0;
  let curPd = 28;
  let curHideList = null;
  const pavement = face => curTower?.pavement?.[face] ?? Infinity;

  // Core instance emitter with strict NaN guard & mathematical front/back 4m x 3.35m doorway clearance!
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

    if (curTower) {
      const bottomY = py - asy * 0.5;
      const dz = Math.abs(pz - curTz);
      if (dz >= curPd * 0.5 - 0.55 && dz <= curPd * 0.5 + 4.6) {
        // Compute conservative rotated X half-extent so rotated props can NEVER clip doorway clearance
        const halfX = Math.max(
          0.5 * (Math.abs(Math.cos(ary)) * asx + Math.abs(Math.sin(ary)) * asz),
          0.5 * Math.abs(Math.sin(arz)) * asy
        );
        const dxInner = Math.abs(px - curTx) - halfX;

        // 1. ABSOLUTE 4.0m x 3.35m doorway opening guard (applies even to hideable props!)
        if (bottomY < 3.36 && dxInner < 2.20) {
          return -1;
        }
        // 2. Wide approach walkway guard for permanent ground-level props (|dx| >= 3.18m below y=3.65m)
        if (!hideable && bottomY < 3.65 && dxInner < 3.18) {
          return -1;
        }
      }
    }

    const bucket = batches[batchIdx];
    const instIdx = bucket.count++;
    const isPerm = (curIsRoof || curIsHero) ? 1 : 0;
    bucket.data.push(px, py, pz, arx, ary, arz, asx, asy, asz);
    bucket.cols.push((Number.isFinite(hex) ? hex : 0xffffff) >>> 0);
    bucket.perm.push(isPerm);
    bucket.tIdx.push(curTowerIdx);
    bucket.hide.push(hideable ? 1 : 0);
    bucket.anim.push(-1);

    if (hideable && curHideList) {
      curHideList.push({ batchIdx, rawIdx: instIdx, instIdx, origY: py, isPerm });
    }
    return instIdx;
  }

  // Register a non-hideable instance for zero-allocation update() animation
  function emitAnim(batchIdx, x, y, z, rx, ry, rz, sx, sy, sz, hex, kind, speed, amp, phase, extra = 0) {
    const instIdx = emit(batchIdx, x, y, z, rx, ry, rz, sx, sy, sz, hex, false);
    if (instIdx < 0) return -1;
    const animIdx = animList.length;
    batches[batchIdx].anim[instIdx] = animIdx;
    animList.push({
      b: batchIdx,
      rawIdx: instIdx,
      baseSlot: instIdx,
      liveSlot: instIdx,
      isPerm: (curIsRoof || curIsHero) ? 1 : 0,
      k: kind,
      x: fin(x, 0),
      y: fin(y, 0),
      z: fin(z, 0),
      rx: fin(rx, 0),
      ry: fin(ry, 0),
      rz: fin(rz, 0),
      sx: Math.max(0.01, Math.abs(fin(sx, 1))),
      sy: Math.max(0.01, Math.abs(fin(sy, 1))),
      sz: Math.max(0.01, Math.abs(fin(sz, 1))),
      spd: fin(speed, 1),
      amp: fin(amp, 0.05),
      ph: fin(phase, 0),
      ex: fin(extra, 0),
    });
    animBatchMask[batchIdx] = 1;
    return instIdx;
  }

  // Place props symmetrically along a facade side:
  // face = 0 (+Z front), 1 (-Z back), 2 (+X east), 3 (-X west)
  // u = along facade right-handed, v = outward from wall, y = elevation
  function emitFace(batchIdx, face, tx, tz, pw, pd, u, y, v, rx, ry, rz, sx, sy, sz, hex, hideable = false) {
    if (face === 0) {
      return emit(batchIdx, tx + u, y, tz + pd * 0.5 + v, rx, ry, rz, sx, sy, sz, hex, hideable);
    } else if (face === 1) {
      return emit(batchIdx, tx - u, y, tz - pd * 0.5 - v, rx, ry + Math.PI, rz, sx, sy, sz, hex, hideable);
    } else if (face === 2) {
      return emit(batchIdx, tx + pw * 0.5 + v, y, tz - u, rx, ry + Math.PI * 0.5, rz, sx, sy, sz, hex, hideable);
    } else {
      return emit(batchIdx, tx - pw * 0.5 - v, y, tz + u, rx, ry - Math.PI * 0.5, rz, sx, sy, sz, hex, hideable);
    }
  }

  function emitFaceAnim(batchIdx, face, tx, tz, pw, pd, u, y, v, rx, ry, rz, sx, sy, sz, hex, kind, speed, amp, phase, extra = 0) {
    if (face === 0) {
      return emitAnim(batchIdx, tx + u, y, tz + pd * 0.5 + v, rx, ry, rz, sx, sy, sz, hex, kind, speed, amp, phase, extra);
    } else if (face === 1) {
      return emitAnim(batchIdx, tx - u, y, tz - pd * 0.5 - v, rx, ry + Math.PI, rz, sx, sy, sz, hex, kind, speed, amp, phase, extra);
    } else if (face === 2) {
      return emitAnim(batchIdx, tx + pw * 0.5 + v, y, tz - u, rx, ry + Math.PI * 0.5, rz, sx, sy, sz, hex, kind, speed, amp, phase, extra);
    } else {
      return emitAnim(batchIdx, tx - pw * 0.5 - v, y, tz + u, rx, ry - Math.PI * 0.5, rz, sx, sy, sz, hex, kind, speed, amp, phase, extra);
    }
  }

  // Reusable architectural sub-assembly: sculpted double-tier emerald boxwood topiary in marble planter
  function emitMarbleTopiary(face, tx, tz, pw, pd, u, v, marble, gold, blossomCol = 0, scale = 1.0) {
    const s = scale;
    v = Math.min(v,pavement(face)-.65*s);
    if (v < .65*s) return;
    // Stepped marble plinth + planter urn + brushed-gold crown collar
    emitFace(B_BOX, face, tx, tz, pw, pd, u, 0.14 * s, v, 0, 0, 0, 1.04 * s, 0.28 * s, 1.04 * s, marble, false);
    emitFace(B_BOX, face, tx, tz, pw, pd, u, 0.54 * s, v, 0, 0, 0, 0.86 * s, 0.56 * s, 0.86 * s, marble, false);
    emitFace(B_METAL, face, tx, tz, pw, pd, u, 0.85 * s, v, 0, 0, 0, 0.98 * s, 0.09 * s, 0.98 * s, gold, false);
    // Woody topiary trunk + sculpted lower & upper emerald boxwood spheres
    emitFace(B_CYL, face, tx, tz, pw, pd, u, 1.24 * s, v, 0, 0, 0, 0.14 * s, 0.82 * s, 0.14 * s, 0x5c3e28, false);
    emitFace(B_PUFF, face, tx, tz, pw, pd, u, 1.32 * s, v, 0, 0.4, 0, 0.96 * s, 0.84 * s, 0.96 * s, 0x2c8c4c, false);
    emitFace(B_PUFF, face, tx, tz, pw, pd, u, 1.92 * s, v, 0, 1.4, 0, 0.68 * s, 0.66 * s, 0.68 * s, 0x3ba85e, false);
    if (blossomCol) {
      emitFace(B_ORB, face, tx, tz, pw, pd, u, 2.28 * s, v, 0, 0, 0, 0.16 * s, 0.16 * s, 0.16 * s, blossomCol, false);
    }
  }

  // Reusable architectural sub-assembly: traditional stone tōrō garden lantern
  function emitStoneToro(face, tx, tz, pw, pd, u, v, granite = 0x8e918c, glowCol = 0xffaa36) {
    v = Math.min(v,pavement(face)-.69);
    if (v < .72) return;
    emitFace(B_BOX, face, tx, tz, pw, pd, u, 0.16, v, 0, 0, 0, 0.94, 0.32, 0.94, granite, false);
    emitFace(B_CYL, face, tx, tz, pw, pd, u, 0.72, v, 0, 0, 0, 0.40, 0.82, 0.40, granite, false);
    emitFace(B_BOX, face, tx, tz, pw, pd, u, 1.20, v, 0, 0, 0, 0.78, 0.16, 0.78, granite, false);
    emitFace(B_ORB, face, tx, tz, pw, pd, u, 1.52, v, 0, 0, 0, 0.40, 0.48, 0.40, glowCol, false);
    emitFace(B_HIP, face, tx, tz, pw, pd, u, 1.94, v, 0, 0, 0, 1.20, 0.46, 1.20, granite, false);
    emitFace(B_CONE, face, tx, tz, pw, pd, u, 2.24, v, 0, 0, 0, 0.24, 0.22, 0.24, granite, false);
  }

  // Reusable architectural sub-assembly: bamboo planter screen
  function emitBambooScreen(face, tx, tz, pw, pd, u, v, width, darkWood, seed) {
    v = Math.min(v,pavement(face)-.42);
    if (v < .5) return;
    const bw = Math.max(1.4, width);
    emitFace(B_BOX, face, tx, tz, pw, pd, u, 0.34, v, 0, 0, 0, bw, 0.68, 0.62, darkWood, false);
    emitFace(B_METAL, face, tx, tz, pw, pd, u, 0.66, v, 0, 0, 0, bw + 0.06, 0.06, 0.68, 0x3b2a1e, false);
    const nStalks = clamp(Math.round(bw * 2.2), 3, 5);
    for (let k = 0; k < nStalks; k++) {
      const frac = nStalks === 1 ? 0.5 : k / (nStalks - 1);
      const su = u - bw * 0.38 + frac * (bw * 0.76);
      const sh = 2.05 + ((seed + k * 7) % 5) * 0.22;
      const bCol = (k & 1) === 0 ? 0x4aa84d : 0x62bd58;
      emitFace(B_CYL, face, tx, tz, pw, pd, su, 0.62 + sh * 0.5, v, 0, 0, ((k & 1) ? 0.03 : -0.03), 0.11, sh, 0.11, bCol, false);
      if (k === 0 || k === nStalks - 1 || k === (nStalks >> 1)) {
        emitFace(B_PUFF, face, tx, tz, pw, pd, su, 0.62 + sh, v, 0, k * 1.1, 0, 0.62, 0.48, 0.56, 0x4db55c, false);
      }
    }
  }

  // Reusable architectural sub-assembly: VIP velvet-rope stanchion lane framing entrance (strictly outside |u| >= 4.05!)
  function emitVelvetStanchions(face, tx, tz, pw, pd, uSide, postCol, finialCol, velvetCol) {
    if (pavement(face) < 2.8) return;
    const u = uSide * 4.12;
    const vNear = 1.32;
    const vFar = 2.58;
    for (const v of [vNear, vFar]) {
      emitFace(B_CYL, face, tx, tz, pw, pd, u, 0.05, v, 0, 0, 0, 0.34, 0.08, 0.34, postCol, false);
      emitFace(B_CYL, face, tx, tz, pw, pd, u, 0.54, v, 0, 0, 0, 0.09, 0.96, 0.09, postCol, false);
      emitFace(B_ORB, face, tx, tz, pw, pd, u, 1.08, v, 0, 0, 0, 0.20, 0.20, 0.20, finialCol, false);
    }
    // Plush velvet rope connecting the front & rear stanchions cleanly parallel to walkway
    const vMid = (vNear + vFar) * 0.5;
    emitFace(B_CYL, face, tx, tz, pw, pd, u, 0.84, vMid, Math.PI * 0.5, 0, 0, 0.085, vFar - vNear - 0.12, 0.085, velvetCol, false);
  }

  // ==========================================================================
  // STREET-LEVEL KIT BUILDERS (ALL 20 VENUE CATEGORIES)
  // ==========================================================================

  // 1. Bakery (Tiệm Bánh Bơ Vàng), Patisserie & Café
  function buildCafeBakeryKit(tx, tz, pw, pd, base, cat, accent, trim, seed, isHero) {
    const is1F = base < 7.0;
    const cream = cat === 'patisserie' ? 0xfff0f6 : 0xfff6e5;
    const wood = cat === 'patisserie' ? 0xd9a8b8 : (cat === 'bakery' ? 0x7c4a26 : 0x613b24);
    const brass = 0xe6be68;
    const iron = 0x242832;
    const stripeA = accent;
    const stripeB = cream;
    const warmGlow = cat === 'patisserie' ? 0xffd2ec : 0xffdf96;
    const maxFlank = Math.max(4.5, pw * 0.44);
    const splitU = Math.min(5.2, Math.max(3.8, pw * 0.22));
    // On 1F shops keep center awning slightly lower so the 1F HD fascia sign at y=4.62 stays crystal-clear!
    const awnY = is1F ? 3.96 : 4.24;
    const valY = awnY - 0.34;

    for (let f = 0; f < 2; f++) {
      const richSide = f === 0 || isHero || isHighQ;

      // Center entrance multi-stripe scalloped awning + roller bar + metallic valence brackets (hideable)
      const cSpan = splitU * 2.0;
      const cStripes = Math.max(6, Math.round(cSpan / 0.92));
      const sw = cSpan / cStripes;
      emitFace(B_METAL, f, tx, tz, pw, pd, 0, awnY + 0.32, 0.14, 0, 0, 0, cSpan + 0.16, 0.12, 0.16, brass, true);
      for (let s = 0; s < cStripes; s++) {
        const u = -cSpan * 0.5 + sw * (s + 0.5);
        const col = (s & 1) === 0 ? stripeA : stripeB;
        emitFace(B_BOX, f, tx, tz, pw, pd, u, awnY, 0.94, 0.34, 0, 0, sw - 0.02, 0.13, 1.88, col, true);
        // Scalloped hanging valance tab + delicate gilded edge bead
        emitFace(B_BOX, f, tx, tz, pw, pd, u, valY, 1.82, 0, 0, 0, sw - 0.06, 0.24, 0.07, col, true);
        emitFace(B_METAL, f, tx, tz, pw, pd, u, valY - 0.12, 1.84, 0, 0, 0, sw - 0.14, 0.05, 0.08, brass, true);
      }
      // Diagonal metallic valence support arms at outer center edges
      for (const side of [-1, 1]) {
        emitFace(B_METAL, f, tx, tz, pw, pd, side * (cSpan * 0.48), valY + 0.12, 0.92, -0.44, 0, 0, 0.08, 0.09, 1.65, iron, true);
      }

      // Flanking scalloped striped window awnings + warm pastry showcase uplights + hanging floral baskets (ALWAYS visible!)
      const flankSpan = Math.min(6.8, Math.max(0, maxFlank - splitU - 0.12));
      if (flankSpan >= 1.6) {
        const uCenter = splitU + 0.12 + flankSpan * 0.5;
        const nStr = Math.max(4, Math.round(flankSpan / 0.85));
        const fw = flankSpan / nStr;
        for (const side of [-1, 1]) {
          emitFace(B_METAL, f, tx, tz, pw, pd, side * uCenter, awnY + 0.30, 0.14, 0, 0, 0, flankSpan + 0.14, 0.11, 0.15, brass, false);
          for (let s = 0; s < nStr; s++) {
            const u = side * (uCenter - flankSpan * 0.5 + fw * (s + 0.5));
            const col = (s & 1) === 0 ? stripeA : stripeB;
            emitFace(B_BOX, f, tx, tz, pw, pd, u, awnY - 0.02, 0.88, 0.34, 0, 0, fw - 0.02, 0.12, 1.74, col, false);
            emitFace(B_BOX, f, tx, tz, pw, pd, u, valY - 0.02, 1.68, 0, 0, 0, fw - 0.06, 0.22, 0.07, col, false);
            emitFace(B_METAL, f, tx, tz, pw, pd, u, valY - 0.13, 1.70, 0, 0, 0, fw - 0.14, 0.04, 0.07, brass, false);
          }
          // Metallic valence brackets anchoring flanking awning
          emitFace(B_METAL, f, tx, tz, pw, pd, side * (splitU + 0.24), valY + 0.08, 0.85, -0.45, 0, 0, 0.07, 0.08, 1.50, iron, false);
          emitFace(B_METAL, f, tx, tz, pw, pd, side * (splitU + flankSpan), valY + 0.08, 0.85, -0.45, 0, 0, 0.07, 0.08, 1.50, iron, false);

          // Glowing warm pastry showcase sill uplight & upper reveal strip
          emitFace(B_BAR, f, tx, tz, pw, pd, side * uCenter, 0.62, 0.22, 0, 0, 0, flankSpan - 0.25, 0.08, 0.08, warmGlow, false);
          emitFace(B_BAR, f, tx, tz, pw, pd, side * uCenter, awnY - 0.30, 0.34, 0, 0, 0, flankSpan - 0.30, 0.07, 0.07, warmGlow, false);

          // Hanging floral window baskets suspended from wrought-iron brackets!
          const hbU = side * uCenter;
          emitFace(B_METAL, f, tx, tz, pw, pd, hbU, 3.48, 0.42, 0, 0, 0, 0.08, 0.08, 0.78, iron, false);
          emitFace(B_CONE, f, tx, tz, pw, pd, hbU, 3.04, 0.72, Math.PI, 0, 0, 0.58, 0.38, 0.58, 0x9c623c, false);
          emitFace(B_PUFF, f, tx, tz, pw, pd, hbU, 3.24, 0.72, 0, side * 0.8, 0, 0.66, 0.46, 0.66, 0x45ab5a, false);
          const flCol = FLOWER_PALETTE[(seed + f + (side > 0 ? 1 : 3)) % FLOWER_PALETTE.length];
          emitFace(B_PUFF, f, tx, tz, pw, pd, hbU, 3.36, 0.78, 0, side * 1.6, 0, 0.48, 0.38, 0.48, flCol, false);
        }
      }

      // Wooden A-frame chalkboard menu boards flanking entrance (strictly clear at |u| = 4.05m!)
      const space = pavement(f);
      if (richSide && space > .88) {
        const boardSide = (seed & 1) === 0 ? 1 : -1;
        const sides = (f === 0 && (isHero || isHighQ)) ? [-1, 1] : [boardSide];
        for (const side of sides) {
          const bu = side * 4.05;
          const bv = Math.min(1.68, space-.4);
          // Front & rear angled wooden A-frame legs + slate chalkboard + warm chalk title bar
          emitFace(B_BOX, f, tx, tz, pw, pd, bu, 0.62, bv + 0.14, -0.18, 0, 0, 0.68, 1.18, 0.07, wood, false);
          emitFace(B_BOX, f, tx, tz, pw, pd, bu, 0.62, bv - 0.14, 0.18, 0, 0, 0.68, 1.18, 0.07, wood, false);
          emitFace(B_BOX, f, tx, tz, pw, pd, bu, 0.66, bv + 0.18, -0.18, 0, 0, 0.54, 0.86, 0.04, 0x1c2228, false);
          emitFace(B_BAR, f, tx, tz, pw, pd, bu, 0.92, bv + 0.21, -0.18, 0, 0, 0.40, 0.09, 0.03, warmGlow, false);
          emitFace(B_BOX, f, tx, tz, pw, pd, bu, 0.68, bv + 0.21, -0.18, 0, 0, 0.36, 0.05, 0.02, cream, false);
          emitFace(B_BOX, f, tx, tz, pw, pd, bu, 0.52, bv + 0.21, -0.18, 0, 0, 0.30, 0.05, 0.02, cream, false);
          emitFace(B_METAL, f, tx, tz, pw, pd, bu, 1.22, bv, 0, 0, 0, 0.72, 0.06, 0.10, brass, false);
        }
      }

      // Outdoor Parisian café tables with bistro chairs, two-tone striped parasols & miniature pastry trays / coffee cups!
      if (richSide && space >= 1.66) {
        const tableOffsets = [];
        if (maxFlank >= 5.2) tableOffsets.push(Math.max(5.55, Math.min(6.1, maxFlank - 0.9)));
        if ((isHighQ || isHero) && maxFlank >= 10.2) tableOffsets.push(Math.min(9.9, maxFlank - 0.9));
        for (const ox of tableOffsets) {
          for (const side of [-1, 1]) {
            const u = side * ox;
            const v = Math.min(2.02,space-.68);
            // Marble-cream tabletop + brushed brass rim + fluted iron pedestal & base
            emitFace(B_CYL, f, tx, tz, pw, pd, u, 0.78, v, 0, 0, 0, 1.08, 0.08, 1.08, cream, false);
            emitFace(B_RING, f, tx, tz, pw, pd, u, 0.78, v, Math.PI * 0.5, 0, 0, 1.06, 1.06, 0.09, brass, false);
            emitFace(B_CYL, f, tx, tz, pw, pd, u, 0.39, v, 0, 0, 0, 0.10, 0.76, 0.10, iron, false);
            emitFace(B_CYL, f, tx, tz, pw, pd, u, 0.04, v, 0, 0, 0, 0.50, 0.07, 0.50, iron, false);

            // Miniature pastry tray & steaming coffee cups right on the table!
            emitFace(B_CYL, f, tx, tz, pw, pd, u + 0.24, 0.84, v + 0.12, 0, 0, 0, 0.30, 0.03, 0.30, brass, false);
            emitFace(B_ORB, f, tx, tz, pw, pd, u + 0.24, 0.90, v + 0.12, 0, 0, 0, 0.18, 0.12, 0.14,
              cat === 'patisserie' ? 0xff82b8 : 0xe5983c, false);
            emitFace(B_CYL, f, tx, tz, pw, pd, u - 0.26, 0.87, v - 0.10, 0, 0, 0, 0.13, 0.12, 0.13, 0xffffff, false);
            emitFace(B_CYL, f, tx, tz, pw, pd, u - 0.26, 0.83, v - 0.10, 0, 0, 0, 0.20, 0.03, 0.20, cream, false);

            // Striped Parisian parasol (wooden mast + main accent cone + contrasting cream upper cap + golden finial!)
            emitFace(B_CYL, f, tx, tz, pw, pd, u, 1.66, v, 0, 0, 0, 0.07, 1.78, 0.07, wood, false);
            emitFace(B_CONE, f, tx, tz, pw, pd, u, 2.52, v, 0, 0, 0, 2.38, 0.56, 2.38, stripeA, false);
            emitFace(B_CONE, f, tx, tz, pw, pd, u, 2.66, v, 0, Math.PI * 0.125, 0, 1.48, 0.36, 1.48, stripeB, false);
            emitFace(B_ORB, f, tx, tz, pw, pd, u, 2.88, v, 0, 0, 0, 0.16, 0.16, 0.16, 0xffe4a0, false);

            // Twin Parisian bistro chairs with sculpted curved backrests facing the table!
            for (const st of [-0.76, 0.76]) {
              const cu = u + st;
              const backDir = st > 0 ? 1 : -1;
              emitFace(B_CYL, f, tx, tz, pw, pd, cu, 0.46, v, 0, 0, 0, 0.44, 0.08, 0.44, wood, false);
              emitFace(B_CYL, f, tx, tz, pw, pd, cu, 0.23, v, 0, 0, 0, 0.09, 0.44, 0.09, iron, false);
              // Backrest uprights + curved top rail
              emitFace(B_METAL, f, tx, tz, pw, pd, cu + backDir * 0.20, 0.72, v - 0.13, 0, 0, backDir * -0.10, 0.04, 0.52, 0.04, iron, false);
              emitFace(B_METAL, f, tx, tz, pw, pd, cu + backDir * 0.20, 0.72, v + 0.13, 0, 0, backDir * -0.10, 0.04, 0.52, 0.04, iron, false);
              emitFace(B_BOX, f, tx, tz, pw, pd, cu + backDir * 0.23, 0.92, v, 0, 0, 0, 0.06, 0.16, 0.38, stripeA, false);
            }
          }
        }
      }

      // Corner blooming wooden planter boxes + warm brass wall sconces (sconces hideable so metro_frontage entrance sconces take over cleanly!)
      if (maxFlank >= 6.4 && space > 1.56) {
        const pxU = maxFlank - 0.28;
        for (const side of [-1, 1]) {
          emitFace(B_BOX, f, tx, tz, pw, pd, side * pxU, 0.38, 1.12, 0, 0, 0, 1.38, 0.76, 0.68, wood, false);
          emitFace(B_METAL, f, tx, tz, pw, pd, side * pxU, 0.74, 1.12, 0, 0, 0, 1.44, 0.06, 0.74, brass, false);
          emitFace(B_PUFF, f, tx, tz, pw, pd, side * pxU, 0.94, 1.12, 0, side * 0.7, 0, 1.12, 0.80, 0.78, 0x45aa5a, false);
          const pCol = FLOWER_PALETTE[(seed + (side > 0 ? 0 : 2)) % FLOWER_PALETTE.length];
          emitFace(B_PUFF, f, tx, tz, pw, pd, side * pxU, 1.24, 1.12, 0, side * 1.4, 0, 0.72, 0.56, 0.62, pCol, false);
          // Warm brass facade wall sconce (placed outside entrance cheek at |u|=4.70m and hideable for detailed mode!)
          emitFace(B_METAL, f, tx, tz, pw, pd, side * 4.70, 2.75, 0.22, 0, 0, 0, 0.12, 0.28, 0.36, brass, true);
          emitFace(B_ORB, f, tx, tz, pw, pd, side * 4.70, 2.94, 0.36, 0, 0, 0, 0.22, 0.26, 0.22, warmGlow, true);
        }
      }

      // Bespoke glowing 3D cafe / bakery / patisserie emblem mounted cleanly on podium parapet (strictly clear of 2F Juliet balconies!)
      const emY = base + 0.62;
      const emU = is1F ? 0 : Math.min(6.2, maxFlank - 0.5);
      if (cat === 'cafe') {
        emitFace(B_CYL, f, tx, tz, pw, pd, emU, emY, 0.48, 0, 0, 0, 0.86, 0.90, 0.86, cream, false);
        emitFace(B_CYL, f, tx, tz, pw, pd, emU, emY - 0.48, 0.48, 0, 0, 0, 1.22, 0.12, 1.22, brass, false);
        emitFace(B_RING, f, tx, tz, pw, pd, emU + 0.48, emY, 0.48, 0, 0, 0, 0.54, 0.54, 0.54, 0xffd584, false);
        emitFace(B_BAR, f, tx, tz, pw, pd, emU - 0.16, emY + 0.74, 0.48, 0, 0, 0.16, 0.08, 0.48, 0.08, 0xffe8b8, false);
        emitFace(B_BAR, f, tx, tz, pw, pd, emU + 0.16, emY + 0.80, 0.48, 0, 0, -0.16, 0.08, 0.54, 0.08, 0xffe8b8, false);
      } else if (cat === 'bakery') {
        emitFace(B_RING, f, tx, tz, pw, pd, emU, emY, 0.42, 0, 0, 0, 1.48, 1.48, 0.42, 0xffd166, false);
        emitFace(B_CYL, f, tx, tz, pw, pd, emU, emY, 0.56, 0, 0, Math.PI * 0.5, 0.48, 0.78, 0.48, 0xe89a3c, false);
        emitFace(B_CONE, f, tx, tz, pw, pd, emU - 0.50, emY - 0.10, 0.56, 0, 0, 1.85, 0.40, 0.50, 0.40, 0xd8852b, false);
        emitFace(B_CONE, f, tx, tz, pw, pd, emU + 0.50, emY - 0.10, 0.56, 0, 0, -1.85, 0.40, 0.50, 0.40, 0xd8852b, false);
        emitFace(B_ORB, f, tx, tz, pw, pd, emU, emY + 0.56, 0.56, 0, 0, 0, 0.24, 0.24, 0.24, 0xfff0aa, false);
      } else {
        emitFace(B_RING, f, tx, tz, pw, pd, emU, emY, 0.42, 0, 0, 0, 1.45, 1.45, 0.42, 0xffa8d4, false);
        emitFace(B_CYL, f, tx, tz, pw, pd, emU, emY - 0.20, 0.52, 0, 0, 0, 0.92, 0.38, 0.92, 0xfff0f5, false);
        emitFace(B_CYL, f, tx, tz, pw, pd, emU, emY + 0.16, 0.52, 0, 0, 0, 0.62, 0.34, 0.62, accent, false);
        emitFace(B_ORB, f, tx, tz, pw, pd, emU, emY + 0.48, 0.52, 0, 0, 0, 0.26, 0.26, 0.26, 0xff4568, false);
      }
    }

    // Side facades (±X) scalloped awnings
    if (isHighQ || isHero) {
      const sideSpan = Math.min(6.4, pd * 0.28);
      for (let f = 2; f < 4; f++) {
        for (const side of [-1, 1]) {
          const u = side * (pd * 0.27);
          emitFace(B_BOX, f, tx, tz, pw, pd, u, awnY - 0.02, 0.78, 0.34, 0, 0, sideSpan, 0.13, 1.56, stripeA, false);
          emitFace(B_BOX, f, tx, tz, pw, pd, u, valY - 0.02, 1.52, 0, 0, 0, sideSpan, 0.20, 0.07, stripeB, false);
          emitFace(B_BAR, f, tx, tz, pw, pd, u, 0.62, 0.22, 0, 0, 0, sideSpan - 0.3, 0.07, 0.07, warmGlow, false);
        }
      }
    }
  }

  // 2. Ramen (Mì Ramen Hỏa Long) & Izakaya
  function buildRamenIzakayaKit(tx, tz, pw, pd, base, cat, accent, trim, seed, isHero) {
    const is1F = base < 7.0;
    const darkWood = 0x2a1c17;
    const warmCedar = 0x94613b;
    const tileRoof = 0x242c3a;
    const gold = 0xdfb256;
    const redLantern = 0xff3f24;
    const ivoryLantern = 0xfff0cc;
    const amberLantern = 0xff922e;
    const norenCol = cat === 'ramen' ? tintHex(accent, 0.90) : mixHex(accent, 0x1a2852, 0.58);
    const maxFlank = Math.max(4.5, pw * 0.44);
    const splitU = Math.min(5.2, Math.max(3.8, pw * 0.22));
    const eaveY = 3.92;

    for (let f = 0; f < 2; f++) {
      // Center layered pitched tiled Japanese hisashi eave (B_HIP + cedar soffit, hideable for metro_frontage)
      const cW = splitU * 2.0;
      emitFace(B_BOX, f, tx, tz, pw, pd, 0, eaveY - 0.14, 0.85, 0.22, 0, 0, cW, 0.14, 1.72, darkWood, true);
      emitFace(B_HIP, f, tx, tz, pw, pd, 0, eaveY + 0.30, 0.85, 0, 0, 0, cW + 0.26, 0.72, 1.88, tileRoof, true);
      emitFace(B_BOX, f, tx, tz, pw, pd, 0, eaveY - 0.16, 1.66, 0, 0, 0, cW + 0.16, 0.14, 0.16, warmCedar, true);

      // Wooden noren curtains framing upper doorway lintel (bottom y = 3.38m >= 3.36m, hideable!)
      emitFace(B_CYL, f, tx, tz, pw, pd, 0, 3.88, 0.38, 0, 0, Math.PI * 0.5, 0.08, 4.4, 0.08, warmCedar, true);
      for (let p = 0; p < 5; p++) {
        const u = -1.6 + p * 0.8;
        emitFace(B_BOX, f, tx, tz, pw, pd, u, 3.63, 0.38, 0, 0, 0, 0.70, 0.48, 0.05, norenCol, true);
        emitFace(B_BOX, f, tx, tz, pw, pd, u, 3.63, 0.42, 0, 0, 0, 0.28, 0.18, 0.02, 0xfff3de, true);
      }

      // Flanking layered pitched tiled hisashi eaves (ALWAYS visible!)
      const flankLen = Math.max(2.2, maxFlank - splitU);
      const flankU = splitU + flankLen * 0.5;
      for (const side of [-1, 1]) {
        emitFace(B_BOX, f, tx, tz, pw, pd, side * flankU, eaveY - 0.14, 0.85, 0.22, 0, 0, flankLen, 0.14, 1.72, darkWood, false);
        emitFace(B_HIP, f, tx, tz, pw, pd, side * flankU, eaveY + 0.28, 0.85, 0, 0, 0, flankLen + 0.22, 0.68, 1.86, tileRoof, false);
        emitFace(B_BOX, f, tx, tz, pw, pd, side * flankU, eaveY - 0.16, 1.66, 0, 0, 0, flankLen + 0.12, 0.14, 0.16, darkWood, false);
        // Timber diagonal knee brackets
        emitFace(B_BOX, f, tx, tz, pw, pd, side * (splitU + 0.26), eaveY - 0.44, 0.68, -0.46, 0, 0, 0.16, 0.16, 1.25, warmCedar, false);
        emitFace(B_BOX, f, tx, tz, pw, pd, side * (maxFlank - 0.30), eaveY - 0.44, 0.68, -0.46, 0, 0, 0.16, 0.16, 1.25, warmCedar, false);

        // Row of warm glowing red & ivory chochin lanterns — gently bobbing in update()!
        const nLanterns = (isHighQ || isHero) ? clamp(Math.floor(flankLen / 1.55), 2, 5) : 2;
        for (let k = 0; k < nLanterns; k++) {
          const frac = nLanterns === 1 ? 0.5 : k / (nLanterns - 1);
          const lu = side * (splitU + 0.38 + frac * Math.max(0.4, flankLen - 0.76));
          const lCol = (k % 3 === 0) ? redLantern : ((k % 3 === 1) ? ivoryLantern : amberLantern);
          const ph = (seed * 0.13) + k * 1.15 + (side > 0 ? 0.6 : 0) + f * 2.1;
          emitFace(B_CYL, f, tx, tz, pw, pd, lu, eaveY - 0.50, 1.38, 0, 0, 0, 0.04, 0.32, 0.04, darkWood, false);
          if (f === 0 || isHero) {
            emitFaceAnim(B_ORB, f, tx, tz, pw, pd, lu, eaveY - 0.92, 1.38, 0, 0, 0, 0.48, 0.66, 0.48, lCol, ANIM_BOB_LANTERN, 2.0, 0.045, ph);
            emitFaceAnim(B_CYL, f, tx, tz, pw, pd, lu, eaveY - 0.60, 1.38, 0, 0, 0, 0.28, 0.08, 0.28, darkWood, ANIM_BOB_LANTERN, 2.0, 0.045, ph);
            emitFaceAnim(B_CYL, f, tx, tz, pw, pd, lu, eaveY - 1.24, 1.38, 0, 0, 0, 0.26, 0.08, 0.26, darkWood, ANIM_BOB_LANTERN, 2.0, 0.045, ph);
          } else {
            emitFace(B_ORB, f, tx, tz, pw, pd, lu, eaveY - 0.92, 1.38, 0, 0, 0, 0.48, 0.66, 0.48, lCol, false);
            emitFace(B_CYL, f, tx, tz, pw, pd, lu, eaveY - 0.60, 1.38, 0, 0, 0, 0.28, 0.08, 0.28, darkWood, false);
            emitFace(B_CYL, f, tx, tz, pw, pd, lu, eaveY - 1.24, 1.38, 0, 0, 0, 0.26, 0.08, 0.26, darkWood, false);
          }
        }

        // Flanking stone toro garden lantern at entrance edge (|u| = 4.15m) + bamboo planter screen & sake barrels!
        if (f === 0 || isHero || isHighQ) {
          emitStoneToro(f, tx, tz, pw, pd, side * 4.15, 1.92, 0x8d908b, 0xffa634);
          if (maxFlank >= 6.4) {
            emitBambooScreen(f, tx, tz, pw, pd, side * Math.min(maxFlank - 0.75, 7.2), 1.18, 2.05, darkWood, seed + kHash(side, f));
          }
          if (cat === 'izakaya' && maxFlank >= 5.6 && pavement(f) > 1.86) {
            const propU = side * 5.25;
            emitFace(B_CYL, f, tx, tz, pw, pd, propU, 0.44, 1.35, 0, 0, 0, 0.78, 0.88, 0.78, 0xeadcc2, false);
            emitFace(B_CYL, f, tx, tz, pw, pd, propU, 0.44, 1.35, 0, 0, 0, 0.82, 0.14, 0.82, darkWood, false);
            emitFace(B_CYL, f, tx, tz, pw, pd, propU, 1.28, 1.35, 0, 0, 0, 0.74, 0.82, 0.74, 0xeadcc2, false);
          }
        }
      }

      // Glowing parapet crest lantern / steamed bowl accent
      const py = base + 0.45;
      emitFace(B_BOX, f, tx, tz, pw, pd, 0, base - 0.14, 0.34, 0, 0, 0, pw + 0.4, 0.28, 0.68, darkWood, false);
      emitFace(B_BAR, f, tx, tz, pw, pd, 0, base - 0.02, 0.68, 0, 0, 0, pw * 0.84, 0.08, 0.08, gold, false);
      emitFace(B_ORB, f, tx, tz, pw, pd, 0, py + 0.25, 0.44, 0, 0, 0, 0.84, 1.02, 0.84, redLantern, false);
      emitFace(B_RING, f, tx, tz, pw, pd, 0, py + 0.25, 0.44, 0, 0, 0, 1.35, 1.35, 0.16, gold, false);
    }

    // Side eaves on ±X
    if (isHighQ || isHero) {
      const sideLen = pd * 0.74;
      for (let f = 2; f < 4; f++) {
        emitFace(B_HIP, f, tx, tz, pw, pd, 0, eaveY + 0.22, 0.72, 0, 0, 0, sideLen, 0.62, 1.56, tileRoof, false);
        emitFace(B_BOX, f, tx, tz, pw, pd, 0, eaveY - 0.14, 1.42, 0, 0, 0, sideLen, 0.14, 0.14, darkWood, false);
      }
    }
  }

  function kHash(a, b) { return ((a * 31) ^ (b * 17)) & 255; }

  // 3. Florist (Vườn Hoa Lam Ngọc) — Glass conservatory flower trellises bursting with multi-hue flower clusters!
  function buildFloristKit(tx, tz, pw, pd, base, accent, trim, glass, seed, isHero) {
    const is1F = base < 7.0;
    const cedar = 0x8f6241;
    const iron = 0x223630;
    const gold = 0xdcb86a;
    const green = 0x3ea854;
    const maxFlank = Math.max(4.5, pw * 0.44);
    const splitU = Math.min(5.2, Math.max(3.8, pw * 0.22));
    const awnY = is1F ? 4.02 : 4.24;

    for (let f = 0; f < 2; f++) {
      // Center glass-and-iron conservatory gable hood (hideable for metro_frontage)
      const cW = splitU * 2.0;
      emitFace(B_GLASS, f, tx, tz, pw, pd, 0, awnY, 0.96, 0.18, 0, 0, cW, 0.11, 1.92, glass, true);
      emitFace(B_HIP, f, tx, tz, pw, pd, 0, awnY + 0.62, 0.96, 0, 0, 0, Math.min(5.4, cW * 0.68), 1.02, 1.88, mixHex(glass, 0xe8fff5, 0.42), true);
      emitFace(B_METAL, f, tx, tz, pw, pd, 0, awnY - 0.06, 1.92, 0, 0, 0, cW + 0.12, 0.11, 0.11, iron, true);
      for (const rib of [-2.8, -1.4, 0, 1.4, 2.8]) {
        emitFace(B_METAL, f, tx, tz, pw, pd, rib, awnY + 0.03, 0.96, 0.18, 0, 0, 0.07, 0.13, 1.94, iron, true);
      }

      // Flanking conservatory glass awnings + climbing glass-iron flower trellises + overflowing flower boxes!
      const flankSpan = Math.max(2.0, maxFlank - splitU);
      const flankU = splitU + flankSpan * 0.5;
      for (const side of [-1, 1]) {
        // Glass-and-iron conservatory overhang
        emitFace(B_GLASS, f, tx, tz, pw, pd, side * flankU, awnY - 0.06, 0.90, 0.22, 0, 0, flankSpan, 0.10, 1.78, glass, false);
        emitFace(B_METAL, f, tx, tz, pw, pd, side * flankU, awnY - 0.18, 1.78, 0, 0, 0, flankSpan + 0.08, 0.10, 0.10, iron, false);
        emitFace(B_ORB, f, tx, tz, pw, pd, side * flankU, awnY - 0.42, 1.48, 0, 0, 0, 0.26, 0.26, 0.26, 0xffe9a8, false);

        // Tall flanking wrought-iron & glass conservatory flower trellises (|u| = 4.25m & outer corner)
        const trellisUs = [4.25];
        if (maxFlank >= 7.2) trellisUs.push(maxFlank - 0.35);
        for (let ti = 0; ti < trellisUs.length; ti++) {
          const tu = side * trellisUs[ti];
          emitFace(B_METAL, f, tx, tz, pw, pd, tu - 0.28, 2.02, 0.54, 0, 0, 0, 0.08, 4.04, 0.08, iron, false);
          emitFace(B_METAL, f, tx, tz, pw, pd, tu + 0.28, 2.02, 0.54, 0, 0, 0, 0.08, 4.04, 0.08, iron, false);
          emitFace(B_GLASS, f, tx, tz, pw, pd, tu, 2.02, 0.50, 0, 0, 0, 0.52, 3.86, 0.06, glass, false);
          for (const cy of [1.2, 2.2, 3.2]) {
            emitFace(B_METAL, f, tx, tz, pw, pd, tu, cy, 0.56, 0, 0, 0, 0.62, 0.06, 0.06, iron, false);
            const flC = FLOWER_PALETTE[(seed + ti * 3 + Math.round(cy) + (side > 0 ? 1 : 0)) % FLOWER_PALETTE.length];
            emitFace(B_PUFF, f, tx, tz, pw, pd, tu + (side * 0.08), cy + 0.16, 0.64, 0, cy + ti, 0, 0.58, 0.46, 0.46, green, false);
            emitFace(B_PUFF, f, tx, tz, pw, pd, tu - (side * 0.06), cy + 0.26, 0.72, 0, cy * 1.3, 0, 0.44, 0.40, 0.42, flC, false);
          }
        }

        // Tiered cedar flower display boxes overflowing with multi-hue flower clusters!
        const planterSpan = Math.max(2.4, maxFlank - 4.5);
        const nBoxes = (isHighQ || isHero) ? clamp(Math.floor(planterSpan / 2.6), 1, 3) : 1;
        for (let b = 0; b < nBoxes; b++) {
          const frac = nBoxes === 1 ? 0.5 : b / (nBoxes - 1);
          const bu = side * (4.95 + frac * Math.max(0.4, planterSpan - 1.4));
          const bw = Math.min(2.35, planterSpan / nBoxes - 0.22);
          emitFace(B_BOX, f, tx, tz, pw, pd, bu, 0.36, 1.44, 0, 0, 0, bw, 0.72, 0.88, cedar, false);
          emitFace(B_METAL, f, tx, tz, pw, pd, bu, 0.70, 1.44, 0, 0, 0, bw + 0.06, 0.07, 0.94, gold, false);
          emitFace(B_PUFF, f, tx, tz, pw, pd, bu, 0.90, 1.44, 0, b * 0.9, 0, bw * 0.86, 0.58, 0.84, green, false);
          for (let fl = -1; fl <= 1; fl++) {
            const pCol = FLOWER_PALETTE[(seed + b * 3 + fl + 6 + (side > 0 ? 1 : 0)) % FLOWER_PALETTE.length];
            emitFace(B_PUFF, f, tx, tz, pw, pd, bu + fl * (bw * 0.30), 1.18 + (fl === 0 ? 0.20 : 0), 1.44 + fl * 0.08,
              0, fl * 1.1 + b, 0, 0.66, 0.62, 0.66, pCol, false);
          }
        }
      }

      // Parapet botanical arch halo + blooming flower crest
      emitFace(B_RING, f, tx, tz, pw, pd, 0, base + 0.58, 0.36, 0, 0, 0, 2.0, 2.0, 0.18, accent, false);
      emitFace(B_PUFF, f, tx, tz, pw, pd, 0, base + 0.58, 0.44, 0, 0.5, 0, 1.15, 0.92, 0.72, FLOWER_PALETTE[seed % FLOWER_PALETTE.length], false);
    }
  }

  // 4. Cinema & Arcade — Stacked 3D neon marquee crowns, bulb chains, glowing light-pillars & VIP stanchions!
  function buildCinemaArcadeKit(tx, tz, pw, pd, base, cat, accent, trim, seed, isHero) {
    const is1F = base < 7.0;
    const housing = cat === 'cinema' ? 0x1d1a30 : 0x14172e;
    const goldMetal = cat === 'cinema' ? 0xebd072 : 0x5ae2ff;
    const bulbCol = cat === 'cinema' ? 0xffe27a : 0xff52d8;
    const neonAlt = cat === 'cinema' ? 0xff4662 : 0x2ef2ff;
    const velvetCol = cat === 'cinema' ? 0xb51838 : 0xd636b8;
    const maxFlank = Math.max(4.4, pw * 0.44);
    const mqY = is1F ? 4.06 : 4.38;

    for (let f = 0; f < 2; f++) {
      // Stacked 2-tier 3D projecting illuminated neon marquee canopy (hideable for metro_frontage)
      const mW = Math.min(8.8, pw * 0.34);
      emitFace(B_BOX, f, tx, tz, pw, pd, 0, mqY, 1.28, 0, 0, 0, mW, 0.66, 2.52, housing, true);
      emitFace(B_BOX, f, tx, tz, pw, pd, 0, mqY + 0.52, 1.05, 0, 0, 0, mW * 0.74, 0.40, 1.98, housing, true);
      emitFace(B_METAL, f, tx, tz, pw, pd, 0, mqY + 0.74, 1.05, 0, 0, 0, mW * 0.78, 0.10, 2.08, goldMetal, true);
      emitFace(B_BAR, f, tx, tz, pw, pd, 0, mqY, 2.56, 0, 0, 0, mW - 0.24, 0.22, 0.08, accent, true);
      emitFace(B_BAR, f, tx, tz, pw, pd, 0, mqY + 0.52, 2.06, 0, 0, 0, mW * 0.70, 0.16, 0.08, neonAlt, true);

      // Festive double-row warm marquee bulb chains wrapping front of stacked marquee (hideable!)
      const nBulbs = (isHighQ || isHero) ? 11 : 7;
      for (let b = 0; b < nBulbs; b++) {
        const u = -mW * 0.46 + (mW * 0.92) * (b / (nBulbs - 1));
        const bCol = (b & 1) === 0 ? bulbCol : neonAlt;
        emitFace(B_ORB, f, tx, tz, pw, pd, u, mqY + 0.32, 2.60, 0, 0, 0, 0.18, 0.18, 0.18, bCol, true);
        emitFace(B_ORB, f, tx, tz, pw, pd, u, mqY - 0.32, 2.60, 0, 0, 0, 0.18, 0.18, 0.18, bulbCol, true);
      }

      // Glowing 1F entrance light-pillars (strictly capped to 1F y<=4.46m so 2F Juliet balconies stay 100% clear!), poster lightboxes & VIP stanchions!
      const tubeH = Math.min(3.90, Math.max(3.4, base - 1.15));
      for (const side of [-1, 1]) {
        // Entrance neon light-pillar at |u| = 4.38m
        emitFace(B_METAL, f, tx, tz, pw, pd, side * 4.38, 0.52 + tubeH * 0.5, 0.22, 0, 0, 0, 0.44, tubeH, 0.36, 0x2b2944, false);
        emitFace(B_BAR, f, tx, tz, pw, pd, side * 4.38, 0.54 + tubeH * 0.5, 0.42, 0, 0, 0, 0.20, tubeH - 0.2, 0.14, accent, false);
        emitFace(B_RING, f, tx, tz, pw, pd, side * 4.38, 1.45, 0.38, Math.PI * 0.5, 0, 0, 0.58, 0.58, 0.10, goldMetal, false);
        emitFace(B_RING, f, tx, tz, pw, pd, side * 4.38, 3.10, 0.38, Math.PI * 0.5, 0, 0, 0.58, 0.58, 0.10, goldMetal, false);

        // Outer vertical 1F neon tube
        emitFace(B_BAR, f, tx, tz, pw, pd, side * Math.min(maxFlank, 9.8), 0.52 + tubeH * 0.5, 0.26, 0, 0, 0, 0.18, tubeH, 0.18, neonAlt, false);

        // VIP velvet-rope stanchion lane framing entrance walkway
        if (f === 0 || isHero) {
          emitVelvetStanchions(f, tx, tz, pw, pd, side, goldMetal, bulbCol, velvetCol);
        }

        // Backlit movie / arcade poster lightbox with bulb header
        const lbU = side * Math.min(6.9, maxFlank - 0.85);
        if (Math.abs(lbU) >= 5.1) {
          emitFace(B_METAL, f, tx, tz, pw, pd, lbU, 2.18, 0.16, 0, 0, 0, 1.92, 2.60, 0.22, housing, false);
          emitFace(B_BAR, f, tx, tz, pw, pd, lbU, 2.18, 0.29, 0, 0, 0, 1.60, 2.26, 0.06, side > 0 ? accent : neonAlt, false);
          for (const bo of [-0.65, 0, 0.65]) {
            emitFace(B_ORB, f, tx, tz, pw, pd, lbU + bo, 3.56, 0.34, 0, 0, 0, 0.18, 0.18, 0.18, bulbCol, false);
          }
        }

        // Flanking upper neon fascia rail with marquee bulbs
        const flankW = Math.max(2.2, maxFlank - 4.7);
        const flankU = side * (4.7 + flankW * 0.5);
        emitFace(B_BOX, f, tx, tz, pw, pd, flankU, mqY - 0.08, 0.46, 0, 0, 0, flankW, 0.44, 0.88, housing, false);
        emitFace(B_BAR, f, tx, tz, pw, pd, flankU, mqY - 0.08, 0.92, 0, 0, 0, flankW - 0.18, 0.13, 0.08, neonAlt, false);
      }

      // Parapet sculptural neon emblem (film reels + glowing star for cinema, cyber joystick star for arcade)
      const emY = base + 0.65;
      if (cat === 'cinema') {
        emitFace(B_RING, f, tx, tz, pw, pd, -1.05, emY, 0.28, 0, 0, 0, 1.55, 1.55, 0.32, bulbCol, false);
        emitFace(B_RING, f, tx, tz, pw, pd, 1.05, emY, 0.28, 0, 0, 0, 1.55, 1.55, 0.32, accent, false);
        emitFace(B_BAR, f, tx, tz, pw, pd, 0, emY + 0.30, 0.38, 0, 0, 0, 0.16, 1.25, 0.12, 0xfff2a8, false);
        emitFace(B_BAR, f, tx, tz, pw, pd, 0, emY + 0.30, 0.38, 0, 0, Math.PI * 0.5, 0.16, 1.25, 0.12, 0xfff2a8, false);
        emitFace(B_ORB, f, tx, tz, pw, pd, 0, emY + 0.30, 0.42, 0, 0, 0, 0.44, 0.44, 0.44, bulbCol, false);
      } else {
        emitFace(B_RING, f, tx, tz, pw, pd, 0, emY, 0.28, 0, 0, 0, 2.2, 1.45, 0.34, neonAlt, false);
        emitFace(B_CYL, f, tx, tz, pw, pd, 0, emY - 0.22, 0.38, 0, 0, 0.20, 0.18, 0.95, 0.18, goldMetal, false);
        emitFace(B_ORB, f, tx, tz, pw, pd, -0.10, emY + 0.34, 0.42, 0, 0, 0, 0.54, 0.54, 0.54, accent, false);
        emitFace(B_BAR, f, tx, tz, pw, pd, -1.65, emY, 0.28, 0, 0, 0.45, 0.24, 1.25, 0.16, accent, false);
        emitFace(B_BAR, f, tx, tz, pw, pd, 1.65, emY, 0.28, 0, 0, -0.45, 0.24, 1.25, 0.16, accent, false);
      }
    }
  }

  // 5. Hotel (Khách Sạn Thiên Đỉnh Grand) & Bank — Grand porte-cochère, fluted stone/gold columns & emerald boxwood topiaries!
  function buildBankHotelKit(tx, tz, pw, pd, base, cat, accent, trim, seed, isHero) {
    const marble = cat === 'bank' ? 0xf2ead9 : 0xefe7dc;
    const gold = 0xf2cf78;
    const bronze = 0x4a3d34;
    const warmLight = 0xffe8b4;
    const maxFlank = Math.max(4.5, pw * 0.45);

    for (let f = 0; f < 2; f++) {
      // Grand cantilevered porte-cochère entrance canopy supported by twin fluted stone/gold columns!
      // Canopy (hideable for metro_frontage swap), lower column shafts stop cleanly at y=3.39m to also support metro_frontage canopy!
      emitFace(B_BOX, f, tx, tz, pw, pd, 0, 4.02, 1.48, 0, 0, 0, 9.4, 0.46, 2.95, bronze, true);
      emitFace(B_BOX, f, tx, tz, pw, pd, 0, 4.38, 1.42, 0, 0, 0, 8.8, 0.28, 2.65, marble, true);
      emitFace(B_METAL, f, tx, tz, pw, pd, 0, 4.04, 2.98, 0, 0, 0, 9.56, 0.18, 0.16, gold, true);
      emitFace(B_BAR, f, tx, tz, pw, pd, 0, 3.76, 1.50, 0, 0, 0, 7.6, 0.08, 0.34, warmLight, true);
      // Gilded porte-cochère crest medallion
      emitFace(B_RING, f, tx, tz, pw, pd, 0, 4.44, 2.86, 0, 0, 0, 1.15, 1.15, 0.16, gold, true);

      // Twin fluted stone/gold porte-cochère support columns strictly outside doorway clearance (|u| = 4.30m, v = 2.08m)!
      for (const side of [-1, 1]) {
        const cu = side * 4.30;
        const cv = 2.08;
        // Stepped marble plinth + cylindrical stone shaft + brushed-gold vertical fluting ribs + gilded capital
        emitFace(B_BOX, f, tx, tz, pw, pd, cu, 0.28, cv, 0, 0, 0, 0.92, 0.56, 0.92, marble, false);
        emitFace(B_CYL, f, tx, tz, pw, pd, cu, 1.88, cv, 0, 0, 0, 0.64, 2.66, 0.64, marble, false);
        emitFace(B_METAL, f, tx, tz, pw, pd, cu, 1.88, cv + 0.30, 0, 0, 0, 0.09, 2.54, 0.08, gold, false);
        emitFace(B_METAL, f, tx, tz, pw, pd, cu + side * 0.30, 1.88, cv, 0, 0, 0, 0.08, 2.54, 0.09, gold, false);
        emitFace(B_METAL, f, tx, tz, pw, pd, cu, 3.30, cv, 0, 0, 0, 0.94, 0.20, 0.94, gold, false);
        // Hideable upper shaft collar bridging up to distant porte-cochère canopy (y=3.40..3.80)
        emitFace(B_CYL, f, tx, tz, pw, pd, cu, 3.60, cv, 0, 0, 0, 0.62, 0.42, 0.62, marble, true);
        // Warm brass lantern globe mounted on column face
        emitFace(B_ORB, f, tx, tz, pw, pd, cu, 2.48, cv + 0.44, 0, 0, 0, 0.26, 0.34, 0.26, warmLight, false);
      }

      // Sculpted emerald boxwood topiaries in marble planters flanking the porte-cochère!
      if (f === 0 || isHero || isHighQ) {
        const topUs = [Math.min(5.65, maxFlank - 0.55)];
        if ((isHighQ || isHero) && maxFlank >= 9.6) topUs.push(maxFlank - 0.45);
        for (const tu of topUs) {
          for (const side of [-1, 1]) {
            emitMarbleTopiary(f, tx, tz, pw, pd, side * tu, 1.85, marble, gold, cat === 'hotel' ? 0xffe498 : 0, 1.05);
          }
        }
      }

      // Classical fluted facade colonnade piers flanking podium facade (offset cleanly to v=0.92 so 2F Juliet balconies stay 100% clear!)
      const step = (isHighQ || isHero) ? 3.5 : 5.2;
      const nCols = clamp(Math.floor((maxFlank - 4.4) / step) + 1, 1, 5);
      for (const side of [-1, 1]) {
        for (let k = 0; k < nCols; k++) {
          const u = side * (4.55 + k * step);
          if (Math.abs(u) > maxFlank + 0.2) break;
          emitFace(B_BOX, f, tx, tz, pw, pd, u, 0.38, 0.92, 0, 0, 0, 0.96, 0.76, 0.96, marble, false);
          emitFace(B_CYL, f, tx, tz, pw, pd, u, 0.76 + (base - 1.65) * 0.5, 0.92, 0, 0, 0, 0.74, Math.max(2.0, base - 1.65), 0.74, marble, false);
          emitFace(B_METAL, f, tx, tz, pw, pd, u, base - 0.76, 0.92, 0, 0, 0, 1.04, 0.34, 1.04, gold, false);
        }
      }

      // Ornate pediment & gilded crown molding wrapping podium top (ALWAYS visible!)
      emitFace(B_BOX, f, tx, tz, pw, pd, 0, base - 0.32, 0.56, 0, 0, 0, pw + 1.1, 0.56, 1.25, marble, false);
      emitFace(B_METAL, f, tx, tz, pw, pd, 0, base - 0.04, 0.92, 0, 0, 0, pw + 1.2, 0.14, 0.55, gold, false);
      emitFace(B_BAR, f, tx, tz, pw, pd, 0, base - 0.56, 0.96, 0, 0, 0, pw * 0.88, 0.08, 0.08, warmLight, false);

      // Classical central triangular pediment / crest at podium crown
      emitFace(B_HIP, f, tx, tz, pw, pd, 0, base + 0.68, 0.55, 0, 0, 0, 7.8, 1.42, 1.44, marble, false);
      emitFace(B_RING, f, tx, tz, pw, pd, 0, base + 0.48, 1.10, 0, 0, 0, 1.12, 1.12, 0.22, gold, false);
      emitFace(B_ORB, f, tx, tz, pw, pd, 0, base + 1.46, 0.55, 0, 0, 0, 0.34, 0.34, 0.34, gold, false);
    }

    // Side podium crown molding (±X)
    for (let f = 2; f < 4; f++) {
      emitFace(B_BOX, f, tx, tz, pw, pd, 0, base - 0.32, 0.46, 0, 0, 0, pd + 0.9, 0.56, 1.05, marble, false);
      emitFace(B_METAL, f, tx, tz, pw, pd, 0, base - 0.04, 0.78, 0, 0, 0, pd + 1.0, 0.14, 0.45, gold, false);
    }
  }

  // 6. Clinic (Bệnh Viện Quốc Tế Bạch Liên) — Cantilevered drop-off porte-cochère, fluted columns, boxwood topiaries & medical cross!
  function buildClinicKit(tx, tz, pw, pd, base, accent, trim, glass, seed, isHero) {
    const white = 0xf4f9fc;
    const chrome = 0xd6e4ee;
    const teal = 0x16c2ad;
    const crossCol = (seed & 1) === 0 ? 0x1ef29b : 0xff3b5c;
    const maxFlank = Math.max(4.4, pw * 0.44);

    for (let f = 0; f < 2; f++) {
      // Grand cantilevered white-and-teal medical porte-cochère canopy (hideable for metro_frontage)
      emitFace(B_BOX, f, tx, tz, pw, pd, 0, 4.02, 1.32, 0, 0, 0, 9.2, 0.38, 2.65, white, true);
      emitFace(B_GLASS, f, tx, tz, pw, pd, 0, 4.24, 1.32, 0, 0, 0, 7.2, 0.09, 1.92, glass, true);
      emitFace(B_BAR, f, tx, tz, pw, pd, 0, 4.02, 2.66, 0, 0, 0, 9.2, 0.14, 0.08, teal, true);
      emitFace(B_BAR, f, tx, tz, pw, pd, 0, 3.80, 1.32, 0, 0, 0, 6.8, 0.07, 0.24, 0xe8ffff, true);

      // Twin sleek fluted white/chrome porte-cochère support columns with glowing teal halo rings (|u| = 4.30m, v = 1.68m!)
      for (const side of [-1, 1]) {
        const cu = side * 4.30;
        const cv = 1.68;
        emitFace(B_BOX, f, tx, tz, pw, pd, cu, 0.24, cv, 0, 0, 0, 0.82, 0.48, 0.82, chrome, false);
        emitFace(B_CYL, f, tx, tz, pw, pd, cu, 1.84, cv, 0, 0, 0, 0.56, 2.74, 0.56, white, false);
        emitFace(B_RING, f, tx, tz, pw, pd, cu, 2.86, cv, Math.PI * 0.5, 0, 0, 0.68, 0.68, 0.10, teal, false);
        emitFace(B_METAL, f, tx, tz, pw, pd, cu, 3.28, cv, 0, 0, 0, 0.80, 0.18, 0.80, chrome, false);
        emitFace(B_CYL, f, tx, tz, pw, pd, cu, 3.60, cv, 0, 0, 0, 0.54, 0.46, 0.54, white, true);

        // Sculpted emerald boxwood topiaries in crisp white marble planters flanking drop-off & outer corners!
        if (f === 0 || isHero || isHighQ) {
          emitMarbleTopiary(f, tx, tz, pw, pd, side * Math.min(5.65, maxFlank - 0.55), 1.80, white, teal, 0x98ffe4, 0.96);
          if ((isHighQ || isHero) && maxFlank >= 10.0) {
            emitMarbleTopiary(f, tx, tz, pw, pd, side * (maxFlank - 0.45), 1.60, white, teal, 0x98ffe4, 0.88);
          }
        }

        // Flanking white/teal canopy wings + sleek architectural medical facade fins & warm sill glow
        const flankW = Math.max(2.4, maxFlank - 4.7);
        const fu = side * (4.7 + flankW * 0.5);
        emitFace(B_BOX, f, tx, tz, pw, pd, fu, 4.16, 0.72, 0, 0, 0, flankW, 0.24, 1.45, white, false);
        emitFace(B_GLASS, f, tx, tz, pw, pd, fu, 4.30, 0.72, 0, 0, 0, flankW - 0.3, 0.06, 1.12, glass, false);
        emitFace(B_BAR, f, tx, tz, pw, pd, fu, 4.16, 1.46, 0, 0, 0, flankW - 0.1, 0.09, 0.07, teal, false);
        // Clean vertical white/chrome architectural 1F piers framing clinic bays (strictly capped to 1F y<=4.45m!)
        const finH = Math.min(4.45, Math.max(3.6, base - 0.65));
        emitFace(B_METAL, f, tx, tz, pw, pd, side * Math.min(maxFlank - 0.15, 11.2), finH * 0.5, 0.36, 0, 0, 0, 0.28, finH, 0.68, chrome, false);
        emitFace(B_BAR, f, tx, tz, pw, pd, side * Math.min(maxFlank - 0.15, 11.2), finH * 0.5, 0.72, 0, 0, 0, 0.08, finH - 0.6, 0.08, teal, false);
        if (maxFlank >= 8.2) {
          emitFace(B_METAL, f, tx, tz, pw, pd, side * 7.2, finH * 0.5, 0.32, 0, 0, 0, 0.22, finH, 0.56, white, false);
          emitFace(B_BAR, f, tx, tz, pw, pd, side * 7.2, finH * 0.5, 0.62, 0, 0, 0, 0.07, finH - 0.6, 0.07, crossCol, false);
        }
      }

      // Prominent Illuminated 3D Medical Cross Emblem mounted on podium parapet (ALWAYS visible!)
      const cy = base + 0.62;
      emitFace(B_BOX, f, tx, tz, pw, pd, 0, cy, 0.22, 0, 0, 0, 2.48, 2.48, 0.28, white, false);
      emitFace(B_RING, f, tx, tz, pw, pd, 0, cy, 0.36, 0, 0, 0, 2.15, 2.15, 0.22, teal, false);
      emitFace(B_BAR, f, tx, tz, pw, pd, 0, cy, 0.44, 0, 0, 0, 1.46, 0.44, 0.18, crossCol, false);
      emitFace(B_BAR, f, tx, tz, pw, pd, 0, cy, 0.44, 0, 0, 0, 0.44, 1.46, 0.18, crossCol, false);
    }
  }

  // 7. Bookstore, Vinyl & Gallery — Outdoor wooden book carts, framed art display stands & vinyl crate stalls!
  function buildCultureKit(tx, tz, pw, pd, base, cat, accent, trim, seed, isHero) {
    const is1F = base < 7.0;
    const timber = cat === 'bookstore' ? 0x7d4f32 : cat === 'vinyl' ? 0x2a2224 : 0x222530;
    const brass = 0xe2ba66;
    const maxFlank = Math.max(4.4, pw * 0.44);
    const awnY = is1F ? 3.98 : 4.20;

    for (let f = 0; f < 2; f++) {
      // Sleek architectural fascia canopy (center hideable, flanks always visible)
      emitFace(B_BOX, f, tx, tz, pw, pd, 0, awnY, 0.88, 0, 0, 0, 7.0, 0.24, 1.76, timber, true);
      emitFace(B_METAL, f, tx, tz, pw, pd, 0, awnY, 1.78, 0, 0, 0, 7.1, 0.10, 0.08, brass, true);

      const flankW = Math.max(2.4, maxFlank - 4.2);
      for (const side of [-1, 1]) {
        const fu = side * (4.2 + flankW * 0.5);
        emitFace(B_BOX, f, tx, tz, pw, pd, fu, awnY - 0.04, 0.64, 0, 0, 0, flankW, 0.22, 1.28, timber, false);
        emitFace(B_METAL, f, tx, tz, pw, pd, fu, awnY - 0.04, 1.28, 0, 0, 0, flankW + 0.06, 0.08, 0.08, brass, false);

        // Warm recessed gallery spotlights along the fascia
        const nSpots = (isHighQ || isHero) ? 3 : 2;
        for (let s = 0; s < nSpots; s++) {
          const su = side * (4.5 + (s / Math.max(1, nSpots - 1)) * Math.max(0.4, flankW - 0.8));
          emitFace(B_CONE, f, tx, tz, pw, pd, su, awnY - 0.26, 0.98, 0.35, 0, 0, 0.24, 0.26, 0.24, 0x22242a, false);
          emitFace(B_ORB, f, tx, tz, pw, pd, su, awnY - 0.38, 1.04, 0, 0, 0, 0.16, 0.16, 0.16, 0xffe2a4, false);
        }

        // Flanking outdoor artisan furniture (rolling wooden book cart / framed art display stand / vinyl crate stall)
        if (f === 0 || isHero || isHighQ) {
          const du = side * Math.max(5.2, Math.min(5.9, maxFlank - 0.8));
          if (cat === 'bookstore') {
            // Rolling craftsman wooden outdoor book cart with wheels, tiered shelves, colorful books & mini awning!
            emitFace(B_BOX, f, tx, tz, pw, pd, du, 0.68, 1.62, 0, 0, 0, 2.25, 0.72, 0.86, timber, false);
            emitFace(B_BOX, f, tx, tz, pw, pd, du, 1.12, 1.62, 0.30, 0, 0, 2.16, 0.14, 0.84, 0x9e6c44, false);
            // Twin cart wheels + dark-iron axle & push handle
            for (const wx of [-0.78, 0.78]) {
              emitFace(B_CYL, f, tx, tz, pw, pd, du + wx, 0.24, 1.98, Math.PI * 0.5, 0, 0, 0.44, 0.10, 0.44, 0x422a1b, false);
              emitFace(B_CYL, f, tx, tz, pw, pd, du + wx, 0.24, 1.26, Math.PI * 0.5, 0, 0, 0.44, 0.10, 0.44, 0x422a1b, false);
            }
            // Tiered colorful book spines + mini canvas roof over the cart
            for (let bk = -3; bk <= 3; bk++) {
              const bCol = BOOK_PALETTE[(seed + bk + 10) % BOOK_PALETTE.length];
              emitFace(B_BOX, f, tx, tz, pw, pd, du + bk * 0.29, 1.32, 1.62, 0.30, 0, 0, 0.22, 0.34, 0.15, bCol, false);
            }
            emitFace(B_METAL, f, tx, tz, pw, pd, du - 1.02, 1.56, 1.62, 0, 0, 0, 0.06, 1.08, 0.06, brass, false);
            emitFace(B_METAL, f, tx, tz, pw, pd, du + 1.02, 1.56, 1.62, 0, 0, 0, 0.06, 1.08, 0.06, brass, false);
            emitFace(B_BOX, f, tx, tz, pw, pd, du, 2.12, 1.62, 0.12, 0, 0, 2.38, 0.12, 1.02, accent, false);
          } else if (cat === 'vinyl') {
            // Sidewalk vinyl record crate stall with glowing neon rail & angled album sleeves
            emitFace(B_BOX, f, tx, tz, pw, pd, du, 0.74, 1.58, 0, 0, 0, 2.15, 0.58, 0.82, timber, false);
            emitFace(B_BAR, f, tx, tz, pw, pd, du, 0.74, 2.02, 0, 0, 0, 1.98, 0.07, 0.06, accent, false);
            emitFace(B_METAL, f, tx, tz, pw, pd, du - 0.88, 0.28, 1.58, 0, 0, 0, 0.09, 0.56, 0.72, 0x1c1e24, false);
            emitFace(B_METAL, f, tx, tz, pw, pd, du + 0.88, 0.28, 1.58, 0, 0, 0, 0.09, 0.56, 0.72, 0x1c1e24, false);
            for (let sl = -2; sl <= 2; sl++) {
              const sCol = (sl & 1) === 0 ? accent : BOOK_PALETTE[(seed + sl + 5) % BOOK_PALETTE.length];
              emitFace(B_BOX, f, tx, tz, pw, pd, du + sl * 0.36, 1.18, 1.58, -0.24, 0, 0, 0.30, 0.44, 0.06, sCol, false);
            }
          } else {
            // Gallery outdoor gilded framed art display stand with layered canvas & overhead picture light!
            emitFace(B_METAL, f, tx, tz, pw, pd, du - 0.46, 0.96, 1.56, -0.16, 0, 0.10, 0.08, 1.92, 0.08, brass, false);
            emitFace(B_METAL, f, tx, tz, pw, pd, du + 0.46, 0.96, 1.56, -0.16, 0, -0.10, 0.08, 1.92, 0.08, brass, false);
            emitFace(B_METAL, f, tx, tz, pw, pd, du, 0.92, 1.24, 0.24, 0, 0, 0.08, 1.84, 0.08, brass, false);
            // Ornate gilded frame + layered vibrant anime artwork blocks + miniature top picture light bar
            emitFace(B_METAL, f, tx, tz, pw, pd, du, 1.34, 1.64, -0.16, 0, 0, 1.48, 1.16, 0.10, brass, false);
            emitFace(B_BOX, f, tx, tz, pw, pd, du, 1.34, 1.70, -0.16, 0, 0, 1.28, 0.96, 0.05, 0x1b2030, false);
            emitFace(B_BOX, f, tx, tz, pw, pd, du - 0.18, 1.44, 1.74, -0.16, 0, 0, 0.72, 0.56, 0.03, accent, false);
            emitFace(B_BOX, f, tx, tz, pw, pd, du + 0.26, 1.16, 1.74, -0.16, 0, 0, 0.52, 0.42, 0.03, 0xffd98a, false);
            emitFace(B_BAR, f, tx, tz, pw, pd, du, 1.98, 1.72, 0, 0, 0, 0.86, 0.07, 0.08, 0xffe6b0, false);
          }
        }
      }

      // Facade parapet sculptural emblem (vinyl turntable / interlocking gallery rings / glowing open book)
      const emY = base + 0.58;
      if (cat === 'vinyl') {
        emitFace(B_CYL, f, tx, tz, pw, pd, 0, emY, 0.32, Math.PI * 0.5, 0, 0, 2.35, 0.16, 2.35, 0x14151c, false);
        emitFace(B_RING, f, tx, tz, pw, pd, 0, emY, 0.42, 0, 0, 0, 1.92, 1.92, 0.16, accent, false);
        emitFace(B_ORB, f, tx, tz, pw, pd, 0, emY, 0.44, 0, 0, 0, 0.58, 0.58, 0.20, 0xffe082, false);
      } else if (cat === 'gallery') {
        emitFace(B_METAL, f, tx, tz, pw, pd, 0, emY, 0.25, 0, 0, 0, 2.6, 1.95, 0.18, brass, false);
        emitFace(B_RING, f, tx, tz, pw, pd, -0.38, emY, 0.42, 0, 0.3, 0, 1.32, 1.32, 0.24, accent, false);
        emitFace(B_RING, f, tx, tz, pw, pd, 0.38, emY, 0.42, 0, -0.3, 0, 1.32, 1.32, 0.24, 0xffdf8a, false);
      } else {
        emitFace(B_BOX, f, tx, tz, pw, pd, -0.64, emY, 0.36, 0, 0.28, 0, 1.26, 1.38, 0.12, 0xfff5e2, false);
        emitFace(B_BOX, f, tx, tz, pw, pd, 0.64, emY, 0.36, 0, -0.28, 0, 1.26, 1.38, 0.12, 0xfff5e2, false);
        emitFace(B_BAR, f, tx, tz, pw, pd, 0, emY, 0.48, 0, 0, 0, 0.14, 1.50, 0.14, accent, false);
      }
    }
  }

  // 8. Fashion — Boutique glass mannequin/pedestal vitrines, obsidian & brushed-gold portals!
  function buildFashionKit(tx, tz, pw, pd, base, accent, trim, glass, seed, isHero) {
    const obsidian = 0x151720;
    const gold = 0xebc674;
    const warmStrip = 0xffe9c8;
    const ivory = 0xfff2e2;
    const maxFlank = Math.max(4.5, pw * 0.44);

    for (let f = 0; f < 2; f++) {
      // Sleek cantilevered glass awning with brushed-gold fascia & obsidian ribs (hideable)
      emitFace(B_GLASS, f, tx, tz, pw, pd, 0, 4.22, 1.08, 0, 0, 0, 7.6, 0.08, 2.16, glass, true);
      emitFace(B_METAL, f, tx, tz, pw, pd, 0, 4.22, 2.16, 0, 0, 0, 7.72, 0.13, 0.10, gold, true);
      for (const rib of [-3.4, -1.7, 0, 1.7, 3.4]) {
        emitFace(B_METAL, f, tx, tz, pw, pd, rib, 4.26, 1.08, 0, 0, 0, 0.08, 0.14, 2.18, obsidian, true);
      }

      // High-fashion satin-slate & brushed-gold 1F showcase portal frames (strictly capped to 1F y<=4.45m, clear of 2F Juliet balconies!)
      const portalH = Math.min(4.45, Math.max(3.6, base - 0.65));
      const portals = [Math.min(6.0, maxFlank - 1.1)];
      if ((isHighQ || isHero) && maxFlank >= 10.6) portals.push(Math.min(10.2, maxFlank - 1.0));
      for (const px of portals) {
        for (const side of [-1, 1]) {
          const u = side * px;
          emitFace(B_METAL, f, tx, tz, pw, pd, u - 1.38, portalH * 0.5, 0.24, 0, 0, 0, 0.34, portalH, 0.44, 0x2a2d3d, false);
          emitFace(B_METAL, f, tx, tz, pw, pd, u + 1.38, portalH * 0.5, 0.24, 0, 0, 0, 0.34, portalH, 0.44, 0x2a2d3d, false);
          emitFace(B_METAL, f, tx, tz, pw, pd, u, portalH - 0.18, 0.24, 0, 0, 0, 3.10, 0.36, 0.48, 0x2a2d3d, false);
          emitFace(B_METAL, f, tx, tz, pw, pd, u - 1.16, portalH * 0.5, 0.42, 0, 0, 0, 0.09, portalH - 0.3, 0.10, gold, false);
          emitFace(B_METAL, f, tx, tz, pw, pd, u + 1.16, portalH * 0.5, 0.42, 0, 0, 0, 0.09, portalH - 0.3, 0.10, gold, false);
          emitFace(B_BAR, f, tx, tz, pw, pd, u - 1.06, portalH * 0.5, 0.28, 0, 0, 0, 0.06, portalH - 0.6, 0.06, warmStrip, false);
          emitFace(B_BAR, f, tx, tz, pw, pd, u + 1.06, portalH * 0.5, 0.28, 0, 0, 0, 0.06, portalH - 0.6, 0.06, warmStrip, false);
        }
      }

      // Boutique mannequin / pedestal showcase vitrines flanking entrance (strictly clear at |u| = 4.65m!)
      if (f === 0 || isHero || isHighQ) {
        const vu = Math.max(4.65, Math.min(5.2, maxFlank - 0.7));
        for (const side of [-1, 1]) {
          const u = side * vu;
          const v = 1.62;
          const dressCol = side > 0 ? accent : mixHex(accent, 0xfff0f8, 0.45);
          // Stepped obsidian & brushed-gold pedestal
          emitFace(B_METAL, f, tx, tz, pw, pd, u, 0.16, v, 0, 0, 0, 1.04, 0.32, 1.04, obsidian, false);
          emitFace(B_METAL, f, tx, tz, pw, pd, u, 0.35, v, 0, 0, 0, 1.08, 0.07, 1.08, gold, false);
          // Stylized anime haute-couture mannequin (flared gown cone + bodice + ivory head)
          emitFace(B_CONE, f, tx, tz, pw, pd, u, 0.90, v, 0, 0, 0, 0.64, 1.02, 0.64, dressCol, false);
          emitFace(B_CYL, f, tx, tz, pw, pd, u, 1.48, v, 0, 0, 0, 0.32, 0.44, 0.26, ivory, false);
          emitFace(B_ORB, f, tx, tz, pw, pd, u, 1.84, v, 0, 0, 0, 0.24, 0.28, 0.24, gold, false);
          // Glass showcase vitrine enclosure + gold top cap + warm top spotlight
          emitFace(B_GLASS, f, tx, tz, pw, pd, u, 1.32, v, 0, 0, 0, 0.92, 1.90, 0.92, glass, false);
          emitFace(B_METAL, f, tx, tz, pw, pd, u, 2.30, v, 0, 0, 0, 1.02, 0.10, 1.02, gold, false);
          emitFace(B_ORB, f, tx, tz, pw, pd, u, 2.18, v, 0, 0, 0, 0.18, 0.10, 0.18, warmStrip, false);
        }
      }

      // Minimalist obsidian designer topiary planters at outer corners
      if (maxFlank >= 6.8) {
        for (const side of [-1, 1]) {
          emitMarbleTopiary(f, tx, tz, pw, pd, side * (maxFlank - 0.32), 1.25, obsidian, gold, 0, 0.85);
        }
      }

      // Brushed-gold diamond/halo fashion emblem on parapet
      emitFace(B_RING, f, tx, tz, pw, pd, 0, base + 0.45, 0.30, 0, 0, 0, 1.72, 1.72, 0.22, gold, false);
      emitFace(B_BAR, f, tx, tz, pw, pd, 0, base + 0.45, 0.34, 0, 0, Math.PI * 0.25, 0.82, 0.82, 0.12, accent, false);
    }
  }

  // 9. Dojo — Layered pitched tiled hisashi eaves, bobbing lanterns, noren, bamboo screens, stone toro & kamon!
  function buildDojoKit(tx, tz, pw, pd, base, accent, trim, seed, isHero) {
    const darkTimber = 0x261a16;
    const warmCedar = 0x8a5836;
    const crimson = 0xa82822;
    const gold = 0xe4b85a;
    const tileRoof = 0x202734;
    const maxFlank = Math.max(4.5, pw * 0.44);
    const splitU = Math.min(5.2, Math.max(3.8, pw * 0.22));

    for (let f = 0; f < 2; f++) {
      // Center upturned temple entrance hisashi eave (hideable for metro_frontage)
      emitFace(B_BOX, f, tx, tz, pw, pd, 0, 4.04, 0.96, 0.24, 0, 0, splitU * 2.0, 0.20, 1.95, darkTimber, true);
      emitFace(B_HIP, f, tx, tz, pw, pd, 0, 4.58, 0.96, 0, 0, 0, splitU * 2.0 + 0.28, 0.88, 1.98, tileRoof, true);
      emitFace(B_METAL, f, tx, tz, pw, pd, 0, 5.02, 0.96, 0, 0, 0, 4.4, 0.14, 0.20, gold, true);

      // Traditional dojo wooden noren banner above lintel (bottom y >= 3.38m, hideable!)
      emitFace(B_CYL, f, tx, tz, pw, pd, 0, 3.88, 0.38, 0, 0, Math.PI * 0.5, 0.08, 4.2, 0.08, warmCedar, true);
      for (let p = 0; p < 3; p++) {
        const u = -1.2 + p * 1.2;
        emitFace(B_BOX, f, tx, tz, pw, pd, u, 3.63, 0.38, 0, 0, 0, 1.06, 0.48, 0.05, 0x1d2538, true);
        emitFace(B_BOX, f, tx, tz, pw, pd, u, 3.63, 0.42, 0, 0, 0, 0.36, 0.20, 0.02, gold, true);
      }

      // Flanking pitched tiled temple eaves with curved upturned corner horns + bobbing guardian lanterns + stone toro + bamboo!
      const flankW = Math.max(2.0, maxFlank - splitU);
      for (const side of [-1, 1]) {
        const fu = side * (splitU + flankW * 0.5);
        emitFace(B_HIP, f, tx, tz, pw, pd, fu, 4.16, 0.85, 0, 0, 0, flankW + 0.18, 0.68, 1.82, tileRoof, false);
        emitFace(B_BOX, f, tx, tz, pw, pd, fu, 3.78, 1.66, 0, 0, 0, flankW + 0.16, 0.16, 0.18, darkTimber, false);
        // Upturned corner horn wing + golden tip
        emitFace(B_BOX, f, tx, tz, pw, pd, side * (maxFlank + 0.22), 4.14, 1.56, 0.12, 0, side * 0.32, 0.98, 0.16, 0.45, darkTimber, false);
        emitFace(B_METAL, f, tx, tz, pw, pd, side * (maxFlank + 0.58), 4.30, 1.56, 0, 0, side * 0.32, 0.24, 0.24, 0.24, gold, false);

        // Bobbing warm ivory & vermilion dojo chochin guardian lantern under eave
        const lu = side * (splitU + 0.55);
        const ph = seed * 0.17 + (side > 0 ? 1.2 : 0) + f * 2.0;
        emitFace(B_CYL, f, tx, tz, pw, pd, lu, 3.56, 1.38, 0, 0, 0, 0.04, 0.30, 0.04, darkTimber, false);
        if (f === 0 || isHero) {
          emitFaceAnim(B_ORB, f, tx, tz, pw, pd, lu, 3.12, 1.38, 0, 0, 0, 0.52, 0.68, 0.52, 0xfff0cc, ANIM_BOB_LANTERN, 1.8, 0.04, ph);
        } else {
          emitFace(B_ORB, f, tx, tz, pw, pd, lu, 3.12, 1.38, 0, 0, 0, 0.52, 0.68, 0.52, 0xfff0cc, false);
        }

        // Twin sculpted stone tōrō garden lanterns flanking entrance walkway (|u| = 4.15m)
        emitStoneToro(f, tx, tz, pw, pd, side * 4.15, 1.95, 0x8e918c, 0xffaa36);

        // Bamboo privacy planter screens along dojo flanks
        if ((f === 0 || isHero || isHighQ) && maxFlank >= 6.4) {
          emitBambooScreen(f, tx, tz, pw, pd, side * Math.min(maxFlank - 0.8, 6.8), 1.18, 2.2, darkTimber, seed + side * 13);
        }
      }

      // Bold dark-timber & crimson kamon crest plaque mounted above podium cornice
      emitFace(B_BOX, f, tx, tz, pw, pd, 0, base + 0.34, 0.35, 0, 0, 0, 3.9, 1.50, 0.28, darkTimber, false);
      emitFace(B_METAL, f, tx, tz, pw, pd, 0, base + 0.34, 0.50, 0, 0, 0, 4.02, 1.60, 0.08, gold, false);
      emitFace(B_RING, f, tx, tz, pw, pd, 0, base + 0.34, 0.56, 0, 0, 0, 1.10, 1.10, 0.16, gold, false);
      emitFace(B_BAR, f, tx, tz, pw, pd, 0, base + 0.34, 0.58, 0, 0, 0, 0.18, 0.88, 0.10, crimson, false);
    }
  }

  // 10. Tech & Media (Tập Đoàn Aether Dynamics) — Cantilevered glass architectural fins & glowing cyan holographic totems!
  function buildTechMediaKit(tx, tz, pw, pd, base, cat, accent, trim, glass, seed, isHero) {
    const titanium = 0x3f4c64;
    const darkTech = 0x181f2e;
    const ledCol = cat === 'tech' ? mixHex(accent, 0x26f0ff, 0.52) : mixHex(accent, 0xd85bff, 0.52);
    const ledAlt = cat === 'tech' ? 0x58ffda : 0x3ef0ff;
    const maxFlank = Math.max(4.4, pw * 0.46);

    for (let f = 0; f < 2; f++) {
      // Sleek cantilevered glass-and-titanium architectural entrance canopy with diagonal tension rods (hideable)
      emitFace(B_METAL, f, tx, tz, pw, pd, 0, 4.34, 1.24, -0.05, 0, 0, 8.2, 0.20, 2.48, titanium, true);
      emitFace(B_GLASS, f, tx, tz, pw, pd, 0, 4.46, 1.24, -0.05, 0, 0, 7.6, 0.08, 2.18, glass, true);
      emitFace(B_BAR, f, tx, tz, pw, pd, 0, 4.32, 2.50, 0, 0, 0, 8.0, 0.13, 0.08, ledCol, true);
      for (const side of [-1, 1]) {
        emitFace(B_METAL, f, tx, tz, pw, pd, side * 3.2, 4.92, 1.24, 0.48, 0, 0, 0.07, 0.07, 2.45, 0xa8bbd4, true);
      }

      // Sweeping cantilevered glass & titanium architectural blade fins:
      // Outer corner fins rise full podium height strictly outboard of 2F balconies (v>=0.44m); inner bay fins cap cleanly at 1F (y<=4.45m)!
      const cornerFinH = Math.max(4.0, base + 0.65);
      const midFinH = Math.min(4.45, Math.max(3.6, base - 0.65));
      const finXs = [Math.min(5.2, maxFlank - 1.0), maxFlank];
      if ((isHighQ || isHero) && maxFlank >= 9.6) finXs.splice(1, 0, (finXs[0] + finXs[1]) * 0.5);
      for (let fi = 0; fi < finXs.length; fi++) {
        const fx = finXs[fi];
        const isOuter = fi === finXs.length - 1;
        const fh = isOuter ? cornerFinH : midFinH;
        const vBase = isOuter ? 0.88 : 0.56;
        for (const side of [-1, 1]) {
          emitFace(B_METAL, f, tx, tz, pw, pd, side * fx, fh * 0.5, vBase, 0, side * 0.22, 0, 0.22, fh, 0.88, 0x52627c, false);
          emitFace(B_GLASS, f, tx, tz, pw, pd, side * fx, fh * 0.52, vBase + 0.34, 0, side * 0.22, 0, 0.10, fh - 0.25, 1.36, glass, false);
          emitFace(B_BAR, f, tx, tz, pw, pd, side * fx, fh * 0.52, vBase + 1.02, 0, side * 0.22, 0, 0.08, fh - 0.45, 0.08, ledCol, false);
        }
      }
      // Flanking cantilevered horizontal glass/titanium architectural louver canopies
      const techFlankW = Math.max(2.0, maxFlank - 4.8);
      for (const side of [-1, 1]) {
        const tfU = side * (4.8 + techFlankW * 0.5);
        emitFace(B_GLASS, f, tx, tz, pw, pd, tfU, 4.26, 0.86, -0.06, 0, 0, techFlankW, 0.08, 1.68, glass, false);
        emitFace(B_METAL, f, tx, tz, pw, pd, tfU, 4.22, 1.70, 0, 0, 0, techFlankW + 0.08, 0.12, 0.10, titanium, false);
        emitFace(B_BAR, f, tx, tz, pw, pd, tfU, 4.22, 1.76, 0, 0, 0, techFlankW - 0.12, 0.07, 0.06, ledAlt, false);
      }

      // Flanking glowing cyan holographic entrance totems (strictly clear at |u| = 4.35m, v = 1.85m!)
      for (const side of [-1, 1]) {
        const tu = side * 4.35;
        const tv = 1.85;
        const ph = seed * 0.19 + (side > 0 ? 1.5 : 0);
        emitFace(B_METAL, f, tx, tz, pw, pd, tu, 0.22, tv, 0, 0, 0, 0.72, 0.44, 0.52, darkTech, false);
        emitFace(B_METAL, f, tx, tz, pw, pd, tu, 1.18, tv, 0, 0, 0, 0.50, 1.82, 0.22, titanium, false);
        emitFace(B_GLASS, f, tx, tz, pw, pd, tu, 1.38, tv, 0, 0, 0, 0.62, 1.78, 0.34, glass, false);
        emitFace(B_BAR, f, tx, tz, pw, pd, tu, 1.35, tv + 0.16, 0, 0, 0, 0.28, 1.58, 0.06, ledCol, false);
        // Floating holographic energy core & spinning halo ring above the totem!
        if (f === 0 || isHero) {
          emitFaceAnim(B_ORB, f, tx, tz, pw, pd, tu, 2.52, tv, 0, 0, 0, 0.32, 0.38, 0.32, ledAlt, ANIM_FLOAT_BOB, 2.4, 0.07, ph);
          emitFaceAnim(B_RING, f, tx, tz, pw, pd, tu, 2.52, tv, 0.55, side * 0.4, 0, 0.68, 0.68, 0.12, ledCol, ANIM_SPIN_Y, 1.4 * side, 0, ph);
        } else {
          emitFace(B_ORB, f, tx, tz, pw, pd, tu, 2.52, tv, 0, 0, 0, 0.32, 0.38, 0.32, ledAlt, false);
          emitFace(B_RING, f, tx, tz, pw, pd, tu, 2.52, tv, 0.55, side * 0.4, 0, 0.68, 0.68, 0.12, ledCol, false);
        }
      }

      // Glowing cyan/violet horizontal LED ticker band wrapping podium crown (+Z/-Z)
      emitFace(B_METAL, f, tx, tz, pw, pd, 0, base - 0.28, 0.28, 0, 0, 0, pw + 0.55, 0.56, 0.52, darkTech, false);
      emitFace(B_BAR, f, tx, tz, pw, pd, 0, base - 0.28, 0.56, 0, 0, 0, pw + 0.60, 0.22, 0.08, ledCol, false);
    }

    // Wrap LED ticker band around side podium crowns (±X)
    for (let f = 2; f < 4; f++) {
      emitFace(B_METAL, f, tx, tz, pw, pd, 0, base - 0.28, 0.28, 0, 0, 0, pd + 0.55, 0.56, 0.52, darkTech, false);
      emitFace(B_BAR, f, tx, tz, pw, pd, 0, base - 0.28, 0.56, 0, 0, 0, pd + 0.60, 0.22, 0.08, ledCol, false);
    }
  }

  // 11. Jewelry (Kim Hoàn Ngọc Bảo) — Gilded neoclassical pediment, glass bell dome diamond vitrines & brushed-gold pilasters!
  function buildJewelryKit(tx, tz, pw, pd, base, accent, trim, glass, seed, isHero) {
    const obsidian = 0x262a3e;
    const velvet = 0x2b1e42;
    const gold = 0xf5d67e;
    const diamondCyan = 0x7ef6ff;
    const gemAlt = (seed & 1) === 0 ? 0x46f0c4 : 0x76ccff;
    const warmGoldLight = 0xffebb8;
    const maxFlank = Math.max(4.5, pw * 0.44);

    for (let f = 0; f < 2; f++) {
      // Ornate gilded-gold neoclassical entrance pediment crowning satin-obsidian canopy (hideable for metro_frontage)
      emitFace(B_METAL, f, tx, tz, pw, pd, 0, 4.18, 1.15, 0, 0, 0, 8.2, 0.36, 2.30, obsidian, true);
      emitFace(B_METAL, f, tx, tz, pw, pd, 0, 4.38, 1.18, 0, 0, 0, 8.4, 0.12, 2.40, gold, true);
      emitFace(B_BAR, f, tx, tz, pw, pd, 0, 4.16, 2.34, 0, 0, 0, 7.8, 0.10, 0.07, warmGoldLight, true);
      // Sculpted neoclassical triangular pediment + gilded sunburst medallion!
      emitFace(B_HIP, f, tx, tz, pw, pd, 0, 4.98, 1.18, 0, 0, 0, 6.4, 1.12, 1.62, obsidian, true);
      emitFace(B_METAL, f, tx, tz, pw, pd, -1.62, 5.02, 2.02, 0, 0, 0.34, 3.38, 0.12, 0.14, gold, true);
      emitFace(B_METAL, f, tx, tz, pw, pd, 1.62, 5.02, 2.02, 0, 0, -0.34, 3.38, 0.12, 0.14, gold, true);
      emitFace(B_RING, f, tx, tz, pw, pd, 0, 4.86, 2.04, 0, 0, 0, 0.96, 0.96, 0.14, gold, true);
      emitFace(B_ORB, f, tx, tz, pw, pd, 0, 4.86, 2.08, 0, 0, 0, 0.34, 0.34, 0.34, diamondCyan, true);

      // Brushed-gold 1F showcase pilasters & warm uplights (strictly capped to 1F y<=4.45m so 2F Juliet balconies stay 100% clear!)
      const frameH = Math.min(4.45, Math.max(3.6, base - 0.65));
      const windowXs = [Math.min(6.3, maxFlank - 1.0)];
      if ((isHighQ || isHero) && maxFlank >= 10.6) windowXs.push(Math.min(10.2, maxFlank - 0.9));
      for (const wx of windowXs) {
        for (const side of [-1, 1]) {
          const u = side * wx;
          // Obsidian outer pilasters + brushed-gold vertical fluting + warm sill & pilaster uplights
          emitFace(B_METAL, f, tx, tz, pw, pd, u - 1.50, frameH * 0.5, 0.24, 0, 0, 0, 0.38, frameH, 0.46, obsidian, false);
          emitFace(B_METAL, f, tx, tz, pw, pd, u + 1.50, frameH * 0.5, 0.24, 0, 0, 0, 0.38, frameH, 0.46, obsidian, false);
          emitFace(B_METAL, f, tx, tz, pw, pd, u, frameH - 0.18, 0.26, 0, 0, 0, 3.38, 0.38, 0.50, obsidian, false);
          emitFace(B_BOX, f, tx, tz, pw, pd, u, 0.48, 0.24, 0, 0, 0, 2.74, 0.96, 0.38, velvet, false);
          // Brushed champagne-gold fluted pilaster inlays + gold capitals + crisp warm uplight bars
          emitFace(B_METAL, f, tx, tz, pw, pd, u - 1.50, frameH * 0.5, 0.48, 0, 0, 0, 0.12, frameH - 0.24, 0.08, gold, false);
          emitFace(B_METAL, f, tx, tz, pw, pd, u + 1.50, frameH * 0.5, 0.48, 0, 0, 0, 0.12, frameH - 0.24, 0.08, gold, false);
          emitFace(B_METAL, f, tx, tz, pw, pd, u - 1.50, frameH - 0.30, 0.34, 0, 0, 0, 0.52, 0.22, 0.56, gold, false);
          emitFace(B_METAL, f, tx, tz, pw, pd, u + 1.50, frameH - 0.30, 0.34, 0, 0, 0, 0.52, 0.22, 0.56, gold, false);
          emitFace(B_BAR, f, tx, tz, pw, pd, u - 1.18, frameH * 0.54, 0.34, 0, 0, 0, 0.07, frameH - 0.85, 0.07, warmGoldLight, false);
          emitFace(B_BAR, f, tx, tz, pw, pd, u + 1.18, frameH * 0.54, 0.34, 0, 0, 0, 0.07, frameH - 0.85, 0.07, warmGoldLight, false);
          emitFace(B_BAR, f, tx, tz, pw, pd, u, 0.98, 0.44, 0, 0, 0, 2.50, 0.07, 0.07, warmGoldLight, false);
          emitFace(B_BAR, f, tx, tz, pw, pd, u, frameH - 0.44, 0.34, 0, 0, 0, 2.32, 0.07, 0.07, diamondCyan, false);
        }
      }

      // Twin flanking display vitrines with glass bell domes & sparkling multi-ring faceted diamond sculptures!
      if (f === 0 || isHero || isHighQ) {
        const plinthXs = [Math.max(4.62, Math.min(5.15, maxFlank - 0.6))];
        if ((isHighQ || isHero) && maxFlank >= 9.6) plinthXs.push(Math.min(8.9, maxFlank - 0.7));
        for (let p = 0; p < plinthXs.length; p++) {
          const px = plinthXs[p];
          for (const side of [-1, 1]) {
            const u = side * px;
            const v = 1.66;
            const gemCol = (p + (side > 0 ? 1 : 0)) % 2 === 0 ? diamondCyan : gemAlt;
            const ph = seed * 0.15 + p * 1.4 + (side > 0 ? 0.9 : 0);
            // Stepped obsidian base + royal velvet pedestal + brushed-gold crown collar + warm uplight ring
            emitFace(B_METAL, f, tx, tz, pw, pd, u, 0.14, v, 0, 0, 0, 1.06, 0.28, 1.06, obsidian, false);
            emitFace(B_BOX, f, tx, tz, pw, pd, u, 0.64, v, 0, 0, 0, 0.84, 0.76, 0.84, velvet, false);
            emitFace(B_METAL, f, tx, tz, pw, pd, u, 1.06, v, 0, 0, 0, 1.00, 0.10, 1.00, gold, false);
            emitFace(B_RING, f, tx, tz, pw, pd, u, 1.12, v, Math.PI * 0.5, 0, 0, 0.74, 0.74, 0.08, warmGoldLight, false);
            // Crystal glass bell dome vitrine + gilded dome finial!
            emitFace(B_GLASS, f, tx, tz, pw, pd, u, 1.54, v, 0, 0, 0, 0.84, 0.86, 0.84, glass, false);
            emitFace(B_HIP, f, tx, tz, pw, pd, u, 2.12, v, 0, 0, 0, 0.86, 0.34, 0.86, mixHex(glass, 0xdcfaff, 0.55), false);
            emitFace(B_ORB, f, tx, tz, pw, pd, u, 2.34, v, 0, 0, 0, 0.16, 0.16, 0.16, gold, false);
            // Sparkling multi-ring faceted diamond sculpture inside the glass bell dome!
            if (f === 0 || isHero) {
              emitFaceAnim(B_HIP, f, tx, tz, pw, pd, u, 1.66, v, 0, 0, 0, 0.38, 0.26, 0.38, gemCol, ANIM_SPIN_Y, 1.2 * side, 0, ph);
              emitFaceAnim(B_HIP, f, tx, tz, pw, pd, u, 1.42, v, Math.PI, 0, 0, 0.38, 0.30, 0.38, gold, ANIM_SPIN_Y, 1.2 * side, 0, ph);
              emitFaceAnim(B_ORB, f, tx, tz, pw, pd, u, 1.56, v, 0, 0, 0, 0.24, 0.24, 0.24, 0xd8fcff, ANIM_FLOAT_BOB, 2.6, 0.03, ph);
              emitFaceAnim(B_RING, f, tx, tz, pw, pd, u, 1.56, v, 0.48, side * 0.4, 0, 0.62, 0.62, 0.10, gold, ANIM_SPIN_Y, 1.6, 0, ph);
              emitFaceAnim(B_RING, f, tx, tz, pw, pd, u, 1.56, v, -0.52, -side * 0.6, 0, 0.52, 0.52, 0.09, gemCol, ANIM_SPIN_Y, -1.9, 0, ph + 1.0);
            } else {
              emitFace(B_HIP, f, tx, tz, pw, pd, u, 1.66, v, 0, 0, 0, 0.38, 0.26, 0.38, gemCol, false);
              emitFace(B_HIP, f, tx, tz, pw, pd, u, 1.42, v, Math.PI, 0, 0, 0.38, 0.30, 0.38, gold, false);
              emitFace(B_RING, f, tx, tz, pw, pd, u, 1.56, v, 0.48, side * 0.4, 0, 0.62, 0.62, 0.10, gold, false);
            }
          }
        }
      }

      // Faceted 3D golden-cyan diamond emblem mounted prominently on podium parapet (ALWAYS visible!)
      const dy = base + 0.78;
      emitFace(B_METAL, f, tx, tz, pw, pd, 0, base - 0.18, 0.36, 0, 0, 0, pw + 0.6, 0.36, 0.76, obsidian, false);
      emitFace(B_BAR, f, tx, tz, pw, pd, 0, base - 0.02, 0.74, 0, 0, 0, pw * 0.92, 0.10, 0.08, gold, false);
      emitFace(B_HIP, f, tx, tz, pw, pd, 0, dy + 0.36, 0.44, 0, 0, 0, 1.72, 0.72, 1.18, diamondCyan, false);
      emitFace(B_HIP, f, tx, tz, pw, pd, 0, dy - 0.46, 0.44, Math.PI, 0, 0, 1.72, 0.98, 1.18, gold, false);
      emitFace(B_RING, f, tx, tz, pw, pd, 0, dy, 0.44, 0, 0, 0, 2.38, 2.38, 0.22, gold, false);
      emitFace(B_RING, f, tx, tz, pw, pd, 0, dy, 0.48, 0.4, 0.5, 0, 2.04, 2.04, 0.16, diamondCyan, false);
      emitFace(B_ORB, f, tx, tz, pw, pd, 0, dy + 0.02, 0.58, 0, 0, 0, 0.48, 0.48, 0.48, 0xd4fcff, false);
      emitFace(B_BAR, f, tx, tz, pw, pd, 0, dy + 1.04, 0.46, 0, 0, 0, 0.10, 0.56, 0.10, warmGoldLight, false);
      emitFace(B_BAR, f, tx, tz, pw, pd, 0, dy + 1.04, 0.46, 0, 0, Math.PI * 0.5, 0.10, 0.56, 0.10, diamondCyan, false);
    }

    // Wrap gold crown band along ±X sides
    for (let f = 2; f < 4; f++) {
      emitFace(B_METAL, f, tx, tz, pw, pd, 0, base - 0.18, 0.30, 0, 0, 0, pd + 0.5, 0.36, 0.64, obsidian, false);
      emitFace(B_BAR, f, tx, tz, pw, pd, 0, base - 0.02, 0.64, 0, 0, 0, pd * 0.92, 0.10, 0.08, gold, false);
    }
  }

  // 12. Karaoke (Karaoke Ngân Hà VIP) — Stacked 3D neon marquee, bulb chains, glowing light-pillars, VIP stanchions & 3D mic/notes!
  function buildKaraokeKit(tx, tz, pw, pd, base, accent, trim, seed, isHero) {
    const indigo = 0x151030;
    const magenta = 0xff3ed2;
    const cyan = 0x2cf2ff;
    const gold = 0xffd64c;
    const violet = 0xb55cff;
    const maxFlank = Math.max(4.5, pw * 0.44);

    for (let f = 0; f < 2; f++) {
      // Stacked 2-tier 3D glowing neon karaoke marquee crown (hideable for metro_frontage swap)
      const mW = Math.min(9.0, pw * 0.35);
      emitFace(B_BOX, f, tx, tz, pw, pd, 0, 4.34, 1.30, 0, 0, 0, mW, 0.72, 2.56, indigo, true);
      emitFace(B_BOX, f, tx, tz, pw, pd, 0, 4.90, 1.06, 0, 0, 0, mW * 0.72, 0.42, 2.02, indigo, true);
      emitFace(B_METAL, f, tx, tz, pw, pd, 0, 5.14, 1.06, 0, 0, 0, mW * 0.76, 0.10, 2.12, gold, true);
      emitFace(B_BAR, f, tx, tz, pw, pd, 0, 4.40, 2.60, 0, 0, 0, mW - 0.24, 0.24, 0.08, magenta, true);
      emitFace(B_BAR, f, tx, tz, pw, pd, 0, 4.14, 2.60, 0, 0, 0, mW - 0.24, 0.10, 0.08, cyan, true);
      emitFace(B_BAR, f, tx, tz, pw, pd, 0, 4.90, 2.10, 0, 0, 0, mW * 0.68, 0.16, 0.08, gold, true);

      // Festive double-row marquee bulb chains across front & upper tier (hideable!)
      const nBulbs = (isHighQ || isHero) ? 11 : 7;
      const bulbCols = [magenta, cyan, gold];
      for (let b = 0; b < nBulbs; b++) {
        const u = -mW * 0.46 + (mW * 0.92) * (b / (nBulbs - 1));
        emitFace(B_ORB, f, tx, tz, pw, pd, u, 4.68, 2.64, 0, 0, 0, 0.19, 0.19, 0.19, bulbCols[b % 3], true);
        emitFace(B_ORB, f, tx, tz, pw, pd, u, 3.98, 2.64, 0, 0, 0, 0.19, 0.19, 0.19, bulbCols[(b + 1) % 3], true);
      }

      // Twin glowing 1F entrance light-pillars (strictly capped to 1F y<=4.45m so 2F Juliet balconies stay 100% clear!) + VIP stanchions + lightboxes!
      const tubeH = Math.min(3.90, Math.max(3.4, base - 1.15));
      for (const side of [-1, 1]) {
        // Neon entrance light-pillars at |u| = 4.30 & 4.68m
        emitFace(B_METAL, f, tx, tz, pw, pd, side * 4.48, 0.52 + tubeH * 0.5, 0.20, 0, 0, 0, 0.66, tubeH, 0.30, 0x2b224a, false);
        emitFace(B_BAR, f, tx, tz, pw, pd, side * 4.30, 0.52 + tubeH * 0.5, 0.36, 0, 0, 0, 0.16, tubeH, 0.16, magenta, false);
        emitFace(B_BAR, f, tx, tz, pw, pd, side * 4.68, 0.52 + tubeH * 0.5, 0.36, 0, 0, 0, 0.16, tubeH, 0.16, cyan, false);
        emitFace(B_RING, f, tx, tz, pw, pd, side * 4.48, 2.0, 0.38, Math.PI * 0.5, 0, 0, 0.78, 0.44, 0.10, gold, false);

        // VIP velvet-rope stanchions framing the karaoke VIP red-carpet lane!
        if (f === 0 || isHero) {
          emitVelvetStanchions(f, tx, tz, pw, pd, side, gold, side > 0 ? magenta : cyan, 0xc81658);
        }

        // Outer corner twin 1F neon tubes
        const outerU = Math.min(maxFlank, 9.8);
        if (outerU >= 6.4) {
          emitFace(B_BAR, f, tx, tz, pw, pd, side * (outerU - 0.36), 0.52 + tubeH * 0.5, 0.26, 0, 0, 0, 0.15, tubeH, 0.15, gold, false);
          emitFace(B_BAR, f, tx, tz, pw, pd, side * outerU, 0.52 + tubeH * 0.5, 0.26, 0, 0, 0, 0.15, tubeH, 0.15, violet, false);
        }

        // Flanking stacked upper neon fascia rail
        const flankW = Math.max(2.2, maxFlank - 4.8);
        const flankU = side * (4.8 + flankW * 0.5);
        emitFace(B_BOX, f, tx, tz, pw, pd, flankU, 4.28, 0.48, 0, 0, 0, flankW, 0.44, 0.90, indigo, false);
        emitFace(B_BAR, f, tx, tz, pw, pd, flankU, 4.38, 0.95, 0, 0, 0, flankW - 0.15, 0.11, 0.08, cyan, false);
        emitFace(B_BAR, f, tx, tz, pw, pd, flankU, 4.16, 0.95, 0, 0, 0, flankW - 0.15, 0.11, 0.08, magenta, false);

        // Flanking VIP song-list poster lightbox
        const lbU = side * Math.min(7.1, maxFlank - 0.9);
        if (Math.abs(lbU) >= 5.4) {
          emitFace(B_METAL, f, tx, tz, pw, pd, lbU, 2.18, 0.16, 0, 0, 0, 1.92, 2.52, 0.22, indigo, false);
          emitFace(B_BAR, f, tx, tz, pw, pd, lbU, 2.18, 0.29, 0, 0, 0, 1.60, 2.20, 0.06, side > 0 ? magenta : cyan, false);
          emitFace(B_ORB, f, tx, tz, pw, pd, lbU, 3.56, 0.34, 0, 0, 0, 0.22, 0.22, 0.22, gold, false);
        }
      }

      // Facade parapet 3D Glowing Stage Microphone + Neon Equalizer Bars + Sculpted Music Notes!
      const ey = base + 0.74;
      emitFace(B_CYL, f, tx, tz, pw, pd, 0, ey - 0.36, 0.42, 0, 0, -0.26, 0.26, 1.25, 0.26, 0x26293d, false);
      emitFace(B_ORB, f, tx, tz, pw, pd, 0.20, ey + 0.36, 0.44, 0, 0, 0, 0.76, 0.76, 0.76, gold, false);
      emitFace(B_RING, f, tx, tz, pw, pd, 0.20, ey + 0.36, 0.44, 0.35, 0, 0, 1.22, 1.22, 0.18, magenta, false);

      const eqHeights = [0.78, 1.40, 1.90, 1.18];
      const eqCols = [cyan, magenta, gold, violet];
      for (let e = 0; e < eqHeights.length; e++) {
        const hBar = eqHeights[e];
        const col = eqCols[e % eqCols.length];
        const eu = 1.28 + e * 0.58;
        emitFace(B_BAR, f, tx, tz, pw, pd, -eu, base + hBar * 0.5 + 0.08, 0.36, 0, 0, 0, 0.32, hBar, 0.18, col, false);
        emitFace(B_BAR, f, tx, tz, pw, pd, eu, base + hBar * 0.5 + 0.08, 0.36, 0, 0, 0, 0.32, hBar, 0.18, col, false);
      }
      // Sculpted glowing music note emblems flanking the equalizer
      for (const s of [-1, 1]) {
        const nu = s * 3.85;
        emitFace(B_ORB, f, tx, tz, pw, pd, nu, base + 0.70, 0.40, 0, 0, 0, 0.42, 0.32, 0.24, s > 0 ? cyan : magenta, false);
        emitFace(B_BAR, f, tx, tz, pw, pd, nu + 0.18, base + 1.22, 0.40, 0, 0, 0, 0.11, 1.04, 0.11, gold, false);
        emitFace(B_BAR, f, tx, tz, pw, pd, nu + 0.42, base + 1.62, 0.40, 0, 0, -0.45, 0.52, 0.14, 0.11, gold, false);
      }
    }
  }

  // ==========================================================================
  // ROOFTOP SIGNATURE CROWN BUILDERS (y = t.h, SEATED FLUSH ON ACTUAL TOP TIER!)
  // ==========================================================================

  // Mirror city_metropolis.js getShaftTierFootprint(arch, 0.99, sx, sz) + rotIdx so EVERY
  // stepped / tapered / twin-core / chamfered skyscraper crown seats 100% flush with 0 overhang!
  function resolveTopTierFootprint(tx, tz, pw, pd, w, d, isLowRise, arch, rotIdx) {
    if (isLowRise) {
      return { cx: tx, cz: tz, rw: pw, rd: pd, edgeK: 0.92 };
    }
    const rIdx = (rotIdx | 0);
    const ry = rIdx * (Math.PI * 0.5);
    const cosR = Math.cos(ry);
    const sinR = Math.sin(ry);
    const odd = (rIdx & 1) === 1;
    const sx = odd ? d : w;
    const sz = odd ? w : d;

    let fw, fd, ox = 0, oz = 0, edgeK = 0.88;
    if (arch === 0) {
      // ArchA upper setback tier is 0.74 x 0.74 centered
      fw = sx * 0.74;
      fd = sz * 0.74;
    } else if (arch === 1) {
      // ArchB chamfered monolith tapers to 0.884 with chamfered corners -> safe inner span 0.68
      fw = sx * 0.84;
      fd = sz * 0.84;
      edgeK = 0.68;
    } else if (arch === 2) {
      // ArchC stepped Sky-Garden top tier shrinks to 0.54 x 0.54 offset (-0.09*sx, -0.09*sz)!
      fw = sx * 0.54;
      fd = sz * 0.54;
      ox = -0.09 * sx;
      oz = -0.09 * sz;
      edgeK = 0.84;
    } else {
      // ArchD twin-core facade bounds 0.92 x 0.84
      fw = sx * 0.88;
      fd = sz * 0.82;
      edgeK = 0.80;
    }
    return {
      cx: tx + cosR * ox + sinR * oz,
      cz: tz - sinR * ox + cosR * oz,
      rw: odd ? fd : fw,
      rd: odd ? fw : fd,
      edgeK,
    };
  }

  function buildRooftopFeature(tx, tz, rw, rd, th, floors, cat, roofFeature, accent, trim, glass, seed, isHero, edgeK = 0.88, isLowRise = false) {
    const minSide = Math.min(rw, rd);
    const feature = roofFeature || CATEGORY_ROOF_DEFAULT[cat] || 'sky_terrace';

    // 1. Tech / Media (>= 10F): Luminous Helipad Halo + Twin Comms Spires + Satellite Dishes + Animated Energy Crown Rings!
    if ((cat === 'tech' || cat === 'media' || feature === 'helipad_spire') && floors >= 10) {
      const padD = clamp(minSide * 0.62, 5.2, Math.min(16.5, minSide * 0.78));
      const ledCol = cat === 'tech' ? 0x2ae8ff : 0xd25eff;
      const ledAlt = cat === 'tech' ? 0x5effda : 0x4ae6ff;

      // Dark circular helipad deck + double luminous perimeter halos + glowing H marking
      emit(B_CYL, tx, th + 0.22, tz, 0, 0, 0, padD, 0.44, padD, 0x283244, false);
      emit(B_RING, tx, th + 0.48, tz, Math.PI * 0.5, 0, 0, padD * 0.86, padD * 0.86, 0.36, ledCol, false);
      emit(B_RING, tx, th + 0.52, tz, Math.PI * 0.5, 0, 0, padD * 0.72, padD * 0.72, 0.18, ledAlt, false);
      const hSz = padD * 0.34;
      emit(B_BAR, tx - hSz * 0.38, th + 0.48, tz, 0, 0, 0, hSz * 0.18, 0.12, hSz, 0xfff0a0, false);
      emit(B_BAR, tx + hSz * 0.38, th + 0.48, tz, 0, 0, 0, hSz * 0.18, 0.12, hSz, 0xfff0a0, false);
      emit(B_BAR, tx, th + 0.48, tz, 0, 0, 0, hSz * 0.82, 0.12, hSz * 0.18, 0xfff0a0, false);

      // Twin tapered communications spires on opposite corners + angled parabolic satellite dishes (strictly inside top tier!)
      const spH = clamp(7.2 + floors * 0.36, 8.8, 17.5);
      const offX = rw * 0.34;
      const offZ = rd * 0.34;
      for (const s of [-1, 1]) {
        const sx = tx + s * offX;
        const sz = tz + s * offZ;
        emit(B_METAL, sx, th + 1.1, sz, 0, 0, 0, 1.35, 2.2, 1.35, 0x425068, false);
        emit(B_CYL, sx, th + spH * 0.5, sz, 0, 0, 0, 0.38, spH, 0.38, 0xa8b8ce, false);
        emit(B_METAL, sx, th + spH * 0.58, sz, 0, 0, 0, 2.4, 0.18, 0.18, 0x8092ad, false);
        emit(B_METAL, sx, th + spH * 0.58, sz, 0, 0, 0, 0.18, 0.18, 2.4, 0x8092ad, false);
        emitAnim(B_RING, sx, th + spH * 0.78, sz, 0.38 * s, 0, 0.22, 2.0, 2.0, 0.24, ledCol, ANIM_SPIN_Y, 1.1 * s, 0, seed * 0.1 + s);
        emit(B_ORB, sx, th + spH + 0.38, sz, 0, 0, 0, 0.70, 0.70, 0.70, 0xff364c, false);

        const dx = tx + s * offX;
        const dz = tz - s * offZ;
        emit(B_METAL, dx, th + 0.9, dz, 0, 0, 0, 1.15, 1.8, 1.15, 0x44526a, false);
        emit(B_CYL, dx, th + 2.2, dz, 0, 0, 0, 0.32, 1.2, 0.32, 0x95a5bc, false);
        emit(B_CONE, dx, th + 3.05, dz, -0.72 * s, s * 0.5, 0, 2.4, 0.85, 2.4, 0xe4eef8, false);
        emit(B_CYL, dx, th + 3.60, dz + s * 0.42, 0.75 * s, 0, 0, 0.10, 1.15, 0.10, 0x7688a2, false);
        emit(B_ORB, dx, th + 3.98, dz + s * 0.66, 0, 0, 0, 0.32, 0.32, 0.32, ledCol, false);
      }

      const crownY = th + spH * 0.48;
      const crownR = clamp(minSide * 0.44, 4.4, Math.min(11.0, minSide * 0.68));
      emitAnim(B_RING, tx, crownY, tz, 0.28, 0, 0.14, crownR, crownR, 0.30, ledCol, ANIM_SPIN_Y, 0.65, 0, seed * 0.2);
      emitAnim(B_RING, tx, crownY + 0.6, tz, -0.34, 0.8, -0.18, crownR * 0.78, crownR * 0.78, 0.24, ledAlt, ANIM_SPIN_Y, -0.92, 0, seed * 0.2 + 1.5);
      return;
    }

    // 2. Bank / Hotel (>= 8F): Classical gilded crown parapet + illuminated gilded clock-tower crest (+ VIP helipad on >=16F hotels!)
    if ((cat === 'bank' || cat === 'hotel' || feature === 'clock_crest') && floors >= 8) {
      const marble = 0xf2e9d8;
      const gold = 0xf0cc72;
      const copperDome = 0x36606e;
      const pH = 1.68;
      const spanW = rw * edgeK;
      const spanD = rd * edgeK;
      const halfW = rw * 0.45;
      const halfD = rd * 0.45;
      // Illuminated 4-sided classical crown parapet seated strictly flush inside the top setback!
      emit(B_BOX, tx, th + pH * 0.5, tz + halfD, 0, 0, 0, spanW, pH, 0.50, marble, false);
      emit(B_BOX, tx, th + pH * 0.5, tz - halfD, 0, 0, 0, spanW, pH, 0.50, marble, false);
      emit(B_BOX, tx + halfW, th + pH * 0.5, tz, 0, 0, 0, 0.50, pH, spanD, marble, false);
      emit(B_BOX, tx - halfW, th + pH * 0.5, tz, 0, 0, 0, 0.50, pH, spanD, marble, false);
      emit(B_BAR, tx, th + pH + 0.12, tz + halfD, 0, 0, 0, spanW, 0.20, 0.20, gold, false);
      emit(B_BAR, tx, th + pH + 0.12, tz - halfD, 0, 0, 0, spanW, 0.20, 0.20, gold, false);
      emit(B_BAR, tx + halfW, th + pH + 0.12, tz, 0, 0, 0, 0.20, 0.20, spanD, gold, false);
      emit(B_BAR, tx - halfW, th + pH + 0.12, tz, 0, 0, 0, 0.20, 0.20, spanD, gold, false);
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
        const ox = sx * (spanW * 0.48);
        const oz = sz * (spanD * 0.48);
        emit(B_CONE, tx + ox, th + pH + 0.88, tz + oz, 0, 0, 0, 0.72, 1.44, 0.72, gold, false);
        emit(B_ORB, tx + ox, th + pH + 1.74, tz + oz, 0, 0, 0, 0.40, 0.40, 0.40, 0xfff0b2, false);
      }

      // Grand stepped classical clock-tower pavilion + copper mansard roof + gilded spire finial!
      const cD = clamp(minSide * 0.28, 3.0, 5.4);
      const hasVipHeli = cat === 'hotel' && floors >= 16 && minSide >= 16;
      const pavZ = hasVipHeli ? tz - rd * 0.17 : tz;
      emit(B_BOX, tx, th + cD * 0.60, pavZ, 0, 0, 0, rw * 0.46, cD * 1.2, rd * 0.40, marble, false);
      emit(B_METAL, tx, th + cD * 1.22, pavZ, 0, 0, 0, rw * 0.50, 0.24, rd * 0.44, gold, false);
      emit(B_HIP, tx, th + cD * 1.22 + 1.50, pavZ, 0, 0, 0, rw * 0.50, 2.8, rd * 0.44, copperDome, false);
      emit(B_CYL, tx, th + cD * 1.22 + 3.8, pavZ, 0, 0, 0, 0.26, 2.5, 0.26, gold, false);
      emit(B_ORB, tx, th + cD * 1.22 + 5.2, pavZ, 0, 0, 0, 0.60, 0.60, 0.60, 0xffe89e, false);

      // Illuminated gilded clock faces on front & back of clock-tower crest!
      for (const s of [-1, 1]) {
        const cz = pavZ + s * (rd * 0.20 + 0.24);
        const cy = th + cD * 0.68;
        emit(B_CYL, tx, cy, cz, Math.PI * 0.5, 0, 0, cD * 0.82, 0.24, cD * 0.82, 0xfff8e6, false);
        emit(B_RING, tx, cy, cz + s * 0.14, 0, 0, 0, cD * 0.88, cD * 0.88, 0.28, gold, false);
        emit(B_BAR, tx - cD * 0.12, cy + cD * 0.10, cz + s * 0.20, 0, 0, 0.65, 0.14, cD * 0.30, 0.10, 0x201d1a, false);
        emit(B_BAR, tx + cD * 0.14, cy + cD * 0.12, cz + s * 0.20, 0, 0, -0.55, 0.14, cD * 0.36, 0.10, 0x201d1a, false);
        emit(B_ORB, tx, cy, cz + s * 0.24, 0, 0, 0, 0.24, 0.24, 0.24, gold, false);
      }

      if (hasVipHeli) {
        const padD = clamp(minSide * 0.36, 5.2, 9.6);
        const hz = tz + rd * 0.21;
        emit(B_CYL, tx, th + 0.22, hz, 0, 0, 0, padD, 0.44, padD, 0x2a3244, false);
        emit(B_RING, tx, th + 0.48, hz, Math.PI * 0.5, 0, 0, padD * 0.86, padD * 0.86, 0.26, gold, false);
        const hSz = padD * 0.36;
        emit(B_BAR, tx - hSz * 0.38, th + 0.48, hz, 0, 0, 0, hSz * 0.18, 0.12, hSz, 0xfff0a6, false);
        emit(B_BAR, tx + hSz * 0.38, th + 0.48, hz, 0, 0, 0, hSz * 0.18, 0.12, hSz, 0xfff0a6, false);
        emit(B_BAR, tx, th + 0.48, hz, 0, 0, 0, hSz * 0.82, 0.12, hSz * 0.18, 0xfff0a6, false);
      }
      return;
    }

    // 3. Clinic: Glowing 360° Medical Cross Beacon + Medevac Rooftop Helipad Landing Halo (>= 6F)!
    if (cat === 'clinic' || feature === 'medical_cross') {
      const crossCol = (seed & 1) === 0 ? 0x1ef29b : 0xff3b5c;
      const teal = 0x16c8b2;
      const sz = clamp(minSide * 0.25, 3.0, 5.8);
      const hasHeli = floors >= 6 && minSide >= 14;
      const cz = hasHeli ? tz - rd * 0.20 : tz;

      emit(B_BOX, tx, th + 0.85, cz, 0, 0, 0, rw * 0.38, 1.7, rd * 0.34, 0xf2f8fb, false);
      emit(B_BAR, tx, th + 1.62, cz + rd * 0.17 + 0.05, 0, 0, 0, rw * 0.39, 0.18, 0.10, teal, false);
      emit(B_BAR, tx, th + 1.62, cz - rd * 0.17 - 0.05, 0, 0, 0, rw * 0.39, 0.18, 0.10, teal, false);

      const cy = th + 1.9 + sz * 0.52;
      emit(B_RING, tx, cy, cz, 0, 0, 0, sz * 1.22, sz * 1.22, 0.30, 0x80ffea, false);
      emitAnim(B_RING, tx, cy, cz, 0.4, 0, 0, sz * 1.38, sz * 1.38, 0.20, teal, ANIM_SPIN_Y, 0.75, 0, seed * 0.2);
      emit(B_BAR, tx, cy, cz, 0, 0, 0, sz, sz * 0.28, sz * 0.28, crossCol, false);
      emit(B_BAR, tx, cy, cz, 0, 0, 0, sz * 0.28, sz, sz * 0.28, crossCol, false);
      emit(B_BAR, tx, cy, cz, 0, 0, 0, sz * 0.28, sz * 0.28, sz, crossCol, false);
      emit(B_ORB, tx, cy + sz * 0.68, cz, 0, 0, 0, 0.64, 0.64, 0.64, crossCol, false);

      if (hasHeli) {
        const padD = clamp(minSide * 0.40, 5.4, 10.6);
        const hz = tz + rd * 0.20;
        emit(B_CYL, tx, th + 0.22, hz, 0, 0, 0, padD, 0.44, padD, 0x263642, false);
        emit(B_RING, tx, th + 0.48, hz, Math.PI * 0.5, 0, 0, padD * 0.86, padD * 0.86, 0.28, 0x26f5b0, false);
        const hSz = padD * 0.36;
        emit(B_BAR, tx - hSz * 0.38, th + 0.48, hz, 0, 0, 0, hSz * 0.18, 0.12, hSz, 0xffffff, false);
        emit(B_BAR, tx + hSz * 0.38, th + 0.48, hz, 0, 0, 0, hSz * 0.18, 0.12, hSz, 0xffffff, false);
        emit(B_BAR, tx, th + 0.48, hz, 0, 0, 0, hSz * 0.82, 0.12, hSz * 0.18, 0xffffff, false);
        for (const sx of [-1, 1]) for (const sz2 of [-1, 1]) {
          emit(B_ORB, tx + sx * padD * 0.40, th + 0.62, hz + sz2 * padD * 0.40, 0, 0, 0, 0.34, 0.34, 0.34, crossCol, false);
        }
      }
      return;
    }

    // 4. Ramen / Izakaya / Dojo (1F–5F): Layered Japanese Tiled Hip Roof + Curved Torii Rooftop Gable!
    if ((cat === 'ramen' || cat === 'izakaya' || cat === 'dojo' || feature === 'lantern_eaves' || feature === 'torii_roof') && floors <= 5) {
      const roofTile = cat === 'dojo' ? 0x263042 : 0x2c3648;
      const timber = 0x3a261e;
      const vermilion = 0xc82a20;
      const gold = 0xebc062;
      const eaveOver = isLowRise ? 2.6 : 1.1;
      const roofH = clamp(minSide * 0.18, 2.6, 5.0);

      emit(B_BOX, tx, th + 0.18, tz, 0, 0, 0, rw + eaveOver, 0.36, rd + eaveOver, timber, false);
      emit(B_HIP, tx, th + 0.32 + roofH * 0.48, tz, 0, 0, 0, rw + eaveOver + 0.2, roofH, rd + eaveOver + 0.2, roofTile, false);
      const ridgeLen = Math.max(3.6, rw * 0.56);
      const ridgeY = th + 0.32 + roofH;
      emit(B_BOX, tx, ridgeY, tz, 0, 0, 0, ridgeLen, 0.52, 0.58, timber, false);
      emit(B_METAL, tx, ridgeY + 0.30, tz, 0, 0, 0, ridgeLen + 0.35, 0.16, 0.26, gold, false);
      for (const s of [-1, 1]) {
        emit(B_METAL, tx + s * (ridgeLen * 0.52), ridgeY + 0.54, tz, 0, 0, s * 0.28, 0.46, 0.88, 0.36, gold, false);
      }

      if (cat === 'dojo' || feature === 'torii_roof') {
        const tSpan = clamp(rw * 0.40, 4.2, 8.0);
        const tH = 3.6;
        const tBaseY = ridgeY + 0.15;
        for (const s of [-1, 1]) {
          emit(B_CYL, tx + s * (tSpan * 0.34), tBaseY + tH * 0.46, tz, 0, 0, s * 0.06, 0.42, tH, 0.42, vermilion, false);
          emit(B_BOX, tx + s * (tSpan * 0.36), tBaseY + 0.26, tz, 0, 0, 0, 0.62, 0.52, 0.62, timber, false);
          emit(B_BOX, tx + s * (tSpan * 0.46), tBaseY + tH + 0.16, tz, 0, 0, s * 0.24, tSpan * 0.30, 0.32, 0.50, vermilion, false);
          emit(B_BOX, tx + s * (tSpan * 0.48), tBaseY + tH + 0.34, tz, 0, 0, s * 0.24, tSpan * 0.32, 0.16, 0.56, timber, false);
        }
        emit(B_BOX, tx, tBaseY + tH * 0.72, tz, 0, 0, 0, tSpan * 0.92, 0.26, 0.34, vermilion, false);
        emit(B_BOX, tx, tBaseY + tH, tz, 0, 0, 0, tSpan * 0.72, 0.34, 0.52, vermilion, false);
        emit(B_BOX, tx, tBaseY + tH + 0.20, tz, 0, 0, 0, tSpan * 0.74, 0.18, 0.58, timber, false);
        emit(B_METAL, tx, tBaseY + tH * 0.86, tz, 0, 0, 0, 0.70, 0.88, 0.42, gold, false);
      } else {
        emit(B_ORB, tx, ridgeY + 1.12, tz, 0, 0, 0, 1.32, 1.60, 1.32, 0xff4c24, false);
        emit(B_CYL, tx, ridgeY + 1.98, tz, 0, 0, 0, 0.72, 0.22, 0.72, timber, false);
        emit(B_RING, tx, ridgeY + 1.12, tz, 0, 0, 0, 2.0, 2.0, 0.20, gold, false);
      }
      emit(B_BAR, tx, th - 0.08, tz + rd * 0.5 + eaveOver * 0.38, 0, 0, 0, rw * 0.84, 0.11, 0.11, 0xffaa44, false);
      emit(B_BAR, tx, th - 0.08, tz - rd * 0.5 - eaveOver * 0.38, 0, 0, 0, rw * 0.84, 0.11, 0.11, 0xffaa44, false);
      return;
    }

    // 5. Florist / Bakery / Cafe / Patisserie (1F–4F): Botanical Glass Conservatory / Cozy Pergola Terrace + Signature Emblem!
    if ((cat === 'florist' || cat === 'cafe' || cat === 'bakery' || cat === 'patisserie'
        || feature === 'glass_pergola' || feature === 'awning_emblem') && floors <= 4) {
      const wood = 0x875838;
      const iron = 0x324640;
      const gold = 0xefc972;
      const pW = rw * 0.66;
      const pD = rd * 0.62;
      const railSpan = rw * edgeK;
      const railZ = rd * 0.45;

      emit(B_GLASS, tx, th + 0.55, tz + railZ, 0, 0, 0, railSpan, 1.0, 0.10, glass, false);
      emit(B_GLASS, tx, th + 0.55, tz - railZ, 0, 0, 0, railSpan, 1.0, 0.10, glass, false);
      emit(B_BOX, tx, th + 1.08, tz + railZ, 0, 0, 0, railSpan + 0.1, 0.14, 0.22, wood, false);
      emit(B_BOX, tx, th + 1.08, tz - railZ, 0, 0, 0, railSpan + 0.1, 0.14, 0.22, wood, false);

      if (cat === 'florist' || feature === 'glass_pergola') {
        const ghH = 3.3;
        emit(B_GLASS, tx, th + ghH * 0.5, tz, 0, 0, 0, pW, ghH, pD, glass, false);
        emit(B_HIP, tx, th + ghH + 1.20, tz, 0, 0, 0, pW + 0.5, 2.4, pD + 0.5, mixHex(glass, 0xdcffef, 0.48), false);
        for (const sx of [-0.5, 0.5]) for (const sz of [-0.5, 0.5]) {
          emit(B_METAL, tx + sx * pW, th + ghH * 0.5, tz + sz * pD, 0, 0, 0, 0.22, ghH, 0.22, iron, false);
          const fCol = FLOWER_PALETTE[(seed + (sx > 0 ? 1 : 0) + (sz > 0 ? 2 : 0)) % FLOWER_PALETTE.length];
          emit(B_PUFF, tx + sx * (rw * 0.36), th + 0.94, tz + sz * (rd * 0.36), 0, sx + sz, 0, 1.65, 1.32, 1.65, fCol, false);
        }
        emit(B_ORB, tx, th + ghH + 2.55, tz, 0, 0, 0, 0.50, 0.50, 0.50, 0xffe9a6, false);
      } else {
        const pgH = 3.0;
        // Tie all four rafters to a pair of beams, including at long range.
        for (const s of [-1,1]) {
          emit(B_BOX,tx,th+pgH-.15,tz+s*pD*.5,0,0,0,pW+.52,.31,.23,wood);
        }
        emit(B_BOX,tx,th+pgH,tz,0,0,0,pW,.18,.18,wood);
        emit(B_METAL,tx,th+pgH+.28,tz,0,0,0,.12,.56,.12,iron);
        for (const sx of [-0.5, 0.5]) for (const sz of [-0.5, 0.5]) {
          emit(B_BOX, tx + sx * pW, th + pgH * 0.5, tz + sz * pD, 0, 0, 0, 0.26, pgH, 0.26, wood, false);
          const flCol = FLOWER_PALETTE[(seed + (sx > 0 ? 2 : 0) + (sz > 0 ? 1 : 0)) % FLOWER_PALETTE.length];
          // Keep the planter under the flowers even beyond the furniture draw distance.
          const px = tx + sx * pW * .52, pz = tz + sz * pD * .76;
          const width = isLowRise ? 3.83 : 1.48;
          emit(B_BOX, px, th + .35, pz, 0, 0, 0, width, .7, .82, wood);
          emit(B_BOX, px, th + .69, pz, 0, 0, 0, width + .08, .095, .9, 0xb87a51);
          emit(B_PUFF, px, th + .99, pz, 0, .7, 0, 1.38, 1.12, 1.38, 0x49b05e);
          emit(B_PUFF, px, th + 1.42, pz, 0, 1.5, 0, .9, .74, .9, flCol);
        }
        const nBeams = 4;
        for (let k = 0; k < nBeams; k++) {
          const bx = tx - pW * 0.5 + (pW * k) / (nBeams - 1);
          emit(B_BOX, bx, th + pgH, tz, 0, 0, 0, 0.20, 0.22, pD + 0.6, wood, false);
          emit(B_ORB, bx, th + pgH - 0.24, tz + pD * 0.44, 0, 0, 0, 0.28, 0.28, 0.28, 0xffe296, false);
          emit(B_ORB, bx, th + pgH - 0.24, tz - pD * 0.44, 0, 0, 0, 0.28, 0.28, 0.28, 0xffe296, false);
        }
        for (const s of [-1, 1]) {
          const ux = tx + s * (pW * 0.26);
          emit(B_CYL, ux, th + 1.25, tz, 0, 0, 0, 0.08, 2.5, 0.08, wood, false);
          emit(B_CONE, ux, th + 2.45, tz, 0, 0, 0, 2.6, 0.64, 2.6, accent, false);
          emit(B_CONE, ux, th + 2.62, tz, 0, Math.PI * 0.125, 0, 1.55, 0.40, 1.55, 0xfff5e4, false);
        }
        emit(B_RING, tx, th + pgH + 1.30, tz, 0, 0, 0, 2.3, 2.3, 0.24, gold, false);
        emit(B_ORB, tx, th + pgH + 1.30, tz, 0, 0, 0, 0.82, 0.82, 0.82, accent, false);
      }
      return;
    }

    // 6. All Other Buildings (Jewelry, Karaoke, Vinyl, Cinema, Arcade, Bookstore, Fashion, Gallery, <10F Tech/Media):
    // Strictly seated inside the exact top setback tier (rw, rd, edgeK) — ZERO floating mid-air parapet rails!
    const crownW = rw * Math.min(0.76, edgeK);
    const crownD = rd * Math.min(0.76, edgeK);
    const frameH = clamp(2.6 + Math.min(floors, 16) * 0.14, 2.8, 5.0);
    const frameCol = 0x3b4458;
    const goldOrAccent = (cat === 'fashion' || cat === 'gallery' || cat === 'bank' || cat === 'hotel' || cat === 'jewelry') ? 0xf0cc74 : accent;
    const railW = rw * edgeK;
    const railZ = rd * 0.44;

    // Rooftop structural spotlight rail / parapet frame strictly flush on top tier!
    emit(B_METAL, tx, th + 0.52, tz + railZ, 0, 0, 0, railW, 1.04, 0.26, frameCol, false);
    emit(B_METAL, tx, th + 0.52, tz - railZ, 0, 0, 0, railW, 1.04, 0.26, frameCol, false);
    emit(B_BAR, tx, th + 1.10, tz + railZ, 0, 0, 0, railW * 0.96, 0.16, 0.16, goldOrAccent, false);
    emit(B_BAR, tx, th + 1.10, tz - railZ, 0, 0, 0, railW * 0.96, 0.16, 0.16, goldOrAccent, false);

    if (cat === 'jewelry' || feature === 'diamond_crown') {
      const gold = 0xf4d47c;
      const diamondCyan = 0x7ef6ff;
      const dW = clamp(minSide * 0.28, 3.2, 6.0);
      const baseH = 1.45;
      const railD = rd * edgeK;
      const railX = rw * 0.44;
      emit(B_BAR, tx + railX, th + 1.10, tz, 0, 0, 0, 0.16, 0.16, railD * 0.96, gold, false);
      emit(B_BAR, tx - railX, th + 1.10, tz, 0, 0, 0, 0.16, 0.16, railD * 0.96, gold, false);
      emit(B_METAL, tx, th + baseH * 0.5, tz, 0, 0, 0, dW * 0.88, baseH, dW * 0.88, 0x2d3246, false);
      emit(B_METAL, tx, th + baseH + 0.08, tz, 0, 0, 0, dW * 0.96, 0.16, dW * 0.96, gold, false);
      const midY = th + baseH + dW * 0.64;
      emitAnim(B_HIP, tx, midY - dW * 0.28, tz, Math.PI, 0, 0, dW, dW * 0.64, dW, gold, ANIM_SPIN_Y, 0.55, 0, seed * 0.1);
      emitAnim(B_HIP, tx, midY + dW * 0.22, tz, 0, 0, 0, dW, dW * 0.44, dW, diamondCyan, ANIM_SPIN_Y, 0.55, 0, seed * 0.1);
      emit(B_ORB, tx, midY + 0.05, tz, 0, 0, 0, dW * 0.36, dW * 0.36, dW * 0.36, 0xd8fcff, false);
      emitAnim(B_RING, tx, midY, tz, 0.42, 0.4, 0, dW * 1.26, dW * 1.26, 0.26, gold, ANIM_SPIN_Y, 0.85, 0, seed * 0.2);
      emitAnim(B_RING, tx, midY, tz, -0.46, -0.9, 0.2, dW * 1.10, dW * 1.10, 0.22, diamondCyan, ANIM_SPIN_Y, -1.05, 0, seed * 0.2 + 1.2);
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
        emit(B_ORB, tx + sx * (railW * 0.46), th + 1.44, tz + sz * (railD * 0.46), 0, 0, 0, 0.44, 0.44, 0.44, gold, false);
      }
      return;
    }

    if (cat === 'karaoke' || feature === 'karaoke_neon') {
      const magenta = 0xff3ed2;
      const cyan = 0x2cf2ff;
      const gold = 0xffd64c;
      const violet = 0xb55cff;
      const spanW = Math.min(crownW, 13.5);
      const micH = clamp(minSide * 0.30, 3.4, 6.4);
      emit(B_METAL, tx, th + 0.65, tz, 0, 0, 0, spanW * 0.92, 1.3, 1.6, 0x2c254a, false);
      emit(B_BAR, tx, th + 1.36, tz, 0, 0, 0, spanW * 0.96, 0.20, 1.68, magenta, false);
      emit(B_CYL, tx, th + 1.3 + micH * 0.42, tz, 0, 0, -0.22, 0.56, micH * 0.86, 0.56, 0x353952, false);
      emit(B_ORB, tx + micH * 0.14, th + 1.3 + micH * 0.94, tz, 0, 0, 0, 1.68, 1.68, 1.68, gold, false);
      emitAnim(B_RING, tx + micH * 0.14, th + 1.3 + micH * 0.94, tz, 0.42, 0, 0, 2.65, 2.65, 0.26, cyan, ANIM_SPIN_Y, 1.0, 0, seed * 0.2);

      const eqCols = [cyan, magenta, gold, violet];
      const eqFracs = [0.58, 0.94, 0.74, 0.44];
      const step = Math.min(1.40, (spanW * 0.40) / eqFracs.length);
      for (let e = 0; e < eqFracs.length; e++) {
        const bh = micH * eqFracs[e];
        const ex = Math.min(spanW * 0.44, 1.45 + e * step);
        const col = eqCols[e % eqCols.length];
        emit(B_BAR, tx - ex, th + 1.35 + bh * 0.5, tz, 0, 0, 0, 0.48, bh, 0.34, col, false);
        emit(B_BAR, tx + ex, th + 1.35 + bh * 0.5, tz, 0, 0, 0, 0.48, bh, 0.34, col, false);
        emit(B_ORB, tx - ex, th + 1.35 + bh + 0.32, tz, 0, 0, 0, 0.40, 0.40, 0.40, gold, false);
        emit(B_ORB, tx + ex, th + 1.35 + bh + 0.32, tz, 0, 0, 0, 0.40, 0.40, 0.40, gold, false);
      }
      for (const s of [-1, 1]) {
        const nx = tx + s * (spanW * 0.40);
        const ny = th + micH * 0.92 + 1.4;
        const ph = seed * 0.2 + (s > 0 ? 1.4 : 0);
        emitAnim(B_ORB, nx, ny, tz, 0, 0, 0, 0.90, 0.70, 0.52, s > 0 ? cyan : magenta, ANIM_FLOAT_BOB, 2.2, 0.18, ph);
        emitAnim(B_BAR, nx + 0.34, ny + 1.02, tz, 0, 0, 0, 0.20, 1.95, 0.20, gold, ANIM_FLOAT_BOB, 2.2, 0.18, ph);
        emitAnim(B_BAR, nx + 0.82, ny + 1.78, tz, 0, 0, -0.45, 0.98, 0.26, 0.20, gold, ANIM_FLOAT_BOB, 2.2, 0.18, ph);
      }
      return;
    }

    if (cat === 'vinyl' || feature === 'vinyl_sculpture') {
      const discD = clamp(minSide * 0.38, 4.0, 7.6);
      const discY = th + discD * 0.54 + 0.8;
      emit(B_METAL, tx, th + 0.72, tz, 0, 0, 0, discD * 0.72, 1.44, 1.35, frameCol, false);
      emit(B_BAR, tx, th + 1.46, tz, 0, 0, 0, discD * 0.76, 0.16, 1.42, accent, false);
      emitAnim(B_CYL, tx, discY, tz, Math.PI * 0.5, 0, 0, discD, 0.34, discD, 0x1e222e, ANIM_SPIN_Z, 0.95, 0, seed * 0.1);
      emitAnim(B_RING, tx, discY, tz + 0.20, 0, 0, 0, discD * 0.88, discD * 0.88, 0.32, accent, ANIM_SPIN_Z, 0.95, 0, seed * 0.1);
      emitAnim(B_RING, tx, discY, tz - 0.20, 0, 0, 0, discD * 0.88, discD * 0.88, 0.32, accent, ANIM_SPIN_Z, 0.95, 0, seed * 0.1);
      emit(B_ORB, tx, discY, tz, 0, 0, 0, discD * 0.26, discD * 0.26, 0.52, 0xffe280, false);
      emitAnim(B_BAR, tx, discY, tz + 0.24, 0, 0, 0, discD * 0.26, 0.16, 0.12, 0xffffff, ANIM_ORBIT_Z, 0.95, discD * 0.32, seed * 0.1);
      emit(B_CYL, tx + discD * 0.44, discY + discD * 0.28, tz + 0.34, 0, 0, 0.48, 0.24, discD * 0.62, 0.24, 0xdce6f4, false);
      emit(B_ORB, tx + discD * 0.32, discY - discD * 0.02, tz + 0.36, 0, 0, 0, 0.42, 0.42, 0.42, 0xff5a8a, false);
      return;
    }

    if (cat === 'cinema' || cat === 'arcade' || feature === 'marquee_crown') {
      const bbW = Math.min(crownW, 13.5);
      emit(B_METAL, tx - bbW * 0.42, th + frameH * 0.5, tz, 0, 0, 0, 0.38, frameH, 0.38, 0x566480, false);
      emit(B_METAL, tx + bbW * 0.42, th + frameH * 0.5, tz, 0, 0, 0, 0.38, frameH, 0.38, 0x566480, false);
      emit(B_BOX, tx, th + frameH * 0.72, tz, 0, 0, 0, bbW, frameH * 0.58, 0.52, 0x242942, false);
      emit(B_BAR, tx, th + frameH + 0.08, tz, 0, 0, 0, bbW + 0.30, 0.26, 0.58, accent, false);
      const nOrbs = (isHighQ || isHero) ? 7 : 5;
      for (let k = 0; k < nOrbs; k++) {
        const ox = tx - bbW * 0.45 + (bbW * 0.90) * (k / (nOrbs - 1));
        emit(B_ORB, ox, th + frameH + 0.42, tz, 0, 0, 0, 0.42, 0.42, 0.42, (k & 1) === 0 ? 0xffe27a : accent, false);
      }
      const topY = th + frameH + 1.80;
      if (cat === 'cinema') {
        const rOff = Math.min(2.2, bbW * 0.24);
        emitAnim(B_RING, tx - rOff, topY, tz, 0, 0, 0, 2.0, 2.0, 0.26, 0xffe27a, ANIM_SPIN_Z, 0.7, 0, seed * 0.1);
        emitAnim(B_RING, tx + rOff, topY, tz, 0, 0, 0, 2.0, 2.0, 0.26, accent, ANIM_SPIN_Z, -0.7, 0, seed * 0.1);
        emit(B_BAR, tx, topY + 0.3, tz, 0, 0, 0, 0.32, 2.4, 0.22, 0xfff0a0, false);
        emit(B_BAR, tx, topY + 0.3, tz, 0, 0, Math.PI * 0.5, 0.32, 2.4, 0.22, 0xfff0a0, false);
        emit(B_BAR, tx, topY + 0.3, tz, 0, 0, Math.PI * 0.25, 0.22, 1.9, 0.22, accent, false);
        emit(B_BAR, tx, topY + 0.3, tz, 0, 0, -Math.PI * 0.25, 0.22, 1.9, 0.22, accent, false);
        emit(B_ORB, tx, topY + 0.3, tz, 0, 0, 0, 0.88, 0.88, 0.88, 0xffe27a, false);
      } else {
        emit(B_CYL, tx, topY - 0.2, tz, 0, 0, 0.22, 0.36, 2.1, 0.36, 0x9abbe0, false);
        emit(B_ORB, tx - 0.24, topY + 1.0, tz, 0, 0, 0, 1.30, 1.30, 1.30, accent, false);
        emitAnim(B_RING, tx, topY + 0.35, tz, 0.42, 0, 0, 3.0, 3.0, 0.26, 0x2ef2ff, ANIM_SPIN_Y, 1.15, 0, seed * 0.2);
      }
      return;
    }

    if (cat === 'bookstore') {
      const skW = crownW * 0.64;
      const skD = crownD * 0.58;
      emit(B_GLASS, tx, th + 1.38, tz, 0, 0, 0, skW, 2.45, skD, glass, false);
      emit(B_HIP, tx, th + 3.32, tz, 0, 0, 0, skW + 0.5, 1.60, skD + 0.5, 0x6b462e, false);
      emit(B_BAR, tx, th + 1.22, tz, 0, 0, 0, skW * 0.74, 0.38, skD * 0.74, 0xffd996, false);
      emit(B_ORB, tx, th + 4.32, tz, 0, 0, 0, 0.52, 0.52, 0.52, 0xffe49e, false);
      return;
    }

    if (cat === 'tech' || cat === 'media') {
      const mH = 5.6;
      emit(B_METAL, tx, th + 0.85, tz, 0, 0, 0, crownW * 0.42, 1.7, crownD * 0.42, 0x425068, false);
      emit(B_CYL, tx, th + mH * 0.5, tz, 0, 0, 0, 0.34, mH, 0.34, 0xa2b2c8, false);
      emitAnim(B_RING, tx, th + mH * 0.74, tz, 0.36, 0, 0, 3.0, 3.0, 0.24, accent, ANIM_SPIN_Y, 1.1, 0, seed * 0.2);
      emit(B_CONE, tx + Math.min(1.8, crownW * 0.25), th + 2.4, tz, -0.65, 0.4, 0, 1.7, 0.62, 1.7, 0xe4eef8, false);
      emit(B_ORB, tx, th + mH + 0.38, tz, 0, 0, 0, 0.58, 0.58, 0.58, 0x38eeff, false);
      return;
    }

    // Fashion / Gallery / Mid-rise sculptural interlocking glowing crown rings + uplight spotlights
    const sc = clamp(minSide * 0.28, 3.0, 6.0);
    emit(B_METAL, tx, th + 0.88, tz, 0, 0, 0, sc * 0.84, 1.76, sc * 0.84, frameCol, false);
    emitAnim(B_RING, tx, th + 1.76 + sc * 0.48, tz, 0.28, 0.35, 0, sc, sc, 0.26, goldOrAccent, ANIM_SPIN_Y, 0.6, 0, seed * 0.2);
    emitAnim(B_RING, tx, th + 1.76 + sc * 0.48, tz, -0.32, -0.85, 0, sc * 0.82, sc * 0.82, 0.22, accent, ANIM_SPIN_Y, -0.8, 0, seed * 0.2 + 1.1);
    for (const s of [-1, 1]) {
      emit(B_ORB, tx + s * (railW * 0.44), th + 1.38, tz + railZ, 0, 0, 0, 0.42, 0.42, 0.42, 0xffe8b4, false);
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
    const topTier = resolveTopTierFootprint(tx, tz, pw, pd, w, d, isLowRise, t.arch | 0, t.rotIdx | 0);

    const brand = t.brand || {};
    const isHero = Boolean(brand.isHero);
    const cat = String(brand.category || brand.propKit || 'cafe').toLowerCase();
    const kit = String(brand.propKit || cat).toLowerCase();
    const roofFeature = brand.roofFeature || CATEGORY_ROOF_DEFAULT[cat] || 'sky_terrace';
    const accent = Number.isFinite(brand.accentHex) ? brand.accentHex : 0x4cc8ff;
    const trim = Number.isFinite(brand.trimHex) ? brand.trimHex : 0xefe4cf;
    const glass = Number.isFinite(brand.glassHex) ? brand.glassHex : 0x9ed8f5;
    const seed = (fin(t.signSeed, i * 37 + 13) | 0) ^ (i * 131);

    curTower = t;
    curTowerIdx = t.index != null ? t.index : i;
    curIsHero = isHero;
    curIsRoof = false;
    curTx = tx;
    curTz = tz;
    curPd = pd;
    curHideList = [];

    // Street-level bespoke architectural kit
    switch (kit) {
      case 'cafe':
      case 'bakery':
      case 'patisserie':
        buildCafeBakeryKit(tx, tz, pw, pd, base, kit, accent, trim, seed, isHero);
        break;
      case 'ramen':
      case 'izakaya':
        buildRamenIzakayaKit(tx, tz, pw, pd, base, kit, accent, trim, seed, isHero);
        break;
      case 'florist':
        buildFloristKit(tx, tz, pw, pd, base, accent, trim, glass, seed, isHero);
        break;
      case 'cinema':
      case 'arcade':
        buildCinemaArcadeKit(tx, tz, pw, pd, base, kit, accent, trim, seed, isHero);
        break;
      case 'bank':
      case 'hotel':
        buildBankHotelKit(tx, tz, pw, pd, base, kit, accent, trim, seed, isHero);
        break;
      case 'clinic':
        buildClinicKit(tx, tz, pw, pd, base, accent, trim, glass, seed, isHero);
        break;
      case 'bookstore':
      case 'vinyl':
      case 'gallery':
        buildCultureKit(tx, tz, pw, pd, base, kit, accent, trim, seed, isHero);
        break;
      case 'fashion':
        buildFashionKit(tx, tz, pw, pd, base, accent, trim, glass, seed, isHero);
        break;
      case 'dojo':
        buildDojoKit(tx, tz, pw, pd, base, accent, trim, seed, isHero);
        break;
      case 'tech':
      case 'media':
        buildTechMediaKit(tx, tz, pw, pd, base, kit, accent, trim, glass, seed, isHero);
        break;
      case 'jewelry':
        buildJewelryKit(tx, tz, pw, pd, base, accent, trim, glass, seed, isHero);
        break;
      case 'karaoke':
        buildKaraokeKit(tx, tz, pw, pd, base, accent, trim, seed, isHero);
        break;
      default:
        buildCafeBakeryKit(tx, tz, pw, pd, base, 'cafe', accent, trim, seed, isHero);
        break;
    }

    // Rooftop bespoke signature crown seated flush on actual top setback tier at exact y = h!
    curIsRoof = true;
    buildRooftopFeature(topTier.cx, topTier.cz, topTier.rw, topTier.rd, h, floors, cat, roofFeature, accent, trim, glass, seed, isHero, topTier.edgeK, isLowRise);
    curIsRoof = false;

    if (curHideList.length > 0) {
      hideByTower.set(t, curHideList);
      if (t.index != null) hideByIndex.set(t.index, curHideList);
    }
  }
  curTower = null;
  curHideList = null;

  // ==========================================================================
  // BUILD INSTANCED MESHES (STRICTLY BATCH_COUNT === 10 DRAW CALLS!)
  // ==========================================================================

  const group = new T.Group();
  group.name = 'city_storefronts_3d';

  const geos = [
    new T.BoxGeometry(1, 1, 1),                      // B_BOX (12 tris)
    new T.CylinderGeometry(0.5, 0.5, 1, 6),          // B_CYL (24 tris — optimized from 32)
    createHipRoofGeometry(T),                         // B_HIP (8 tris)
    new T.ConeGeometry(0.5, 1, 6),                   // B_CONE (12 tris — optimized from 16)
    createFoliagePuffGeometry(T),                     // B_PUFF (32 tris — optimized from 40)
    new T.BoxGeometry(1, 1, 1),                      // B_METAL (12 tris)
    new T.BoxGeometry(1, 1, 1),                      // B_GLASS (12 tris)
    new T.IcosahedronGeometry(0.5, 0),               // B_ORB (20 tris — optimized from 48)
    new T.BoxGeometry(1, 1, 1),                      // B_BAR (12 tris)
    new T.TorusGeometry(0.5, 0.10, 3, 9),            // B_RING (54 tris — optimized from 96)
  ];

  // Bright satin Phong materials (100% immune to no-IBL black-metal shading in shade, matching metro_finishes.js!)
  const metalMat = new T.MeshPhongMaterial({
    color: 0xffffff,
    specular: 0xfff0cc,
    shininess: 64,
  });
  const glassMat = new T.MeshPhongMaterial({
    color: 0xffffff,
    specular: 0xe8f9ff,
    shininess: 92,
    transparent: true,
    opacity: 0.42,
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
  const permCounts = new Int32Array(BATCH_COUNT);
  const totalCounts = new Int32Array(BATCH_COUNT);
  // Pre-baked flat typed arrays per batch for zero-GC 260m distance streaming of street-level props
  const srcMats = new Array(BATCH_COUNT).fill(null);
  const srcCols = new Array(BATCH_COUNT).fill(null);
  const srcXs = new Array(BATCH_COUNT).fill(null);
  const srcZs = new Array(BATCH_COUNT).fill(null);
  const srcTIdxs = new Array(BATCH_COUNT).fill(null);
  const srcHides = new Array(BATCH_COUNT).fill(null);
  const srcAnims = new Array(BATCH_COUNT).fill(null);
  const rawToNew = new Array(BATCH_COUNT).fill(null);

  const _m = new T.Matrix4();
  const _p = new T.Vector3();
  const _e = new T.Euler(0, 0, 0, 'YXZ');
  const _eXYZ = new T.Euler(0, 0, 0, 'XYZ');
  const _q = new T.Quaternion();
  const _s = new T.Vector3();
  const _c = new T.Color();

  let drawCalls = 0;
  let propCount = 0;

  for (let b = 0; b < BATCH_COUNT; b++) {
    const bucket = batches[b];
    const cnt = bucket.count;
    totalCounts[b] = cnt;
    if (cnt <= 0) continue;

    // Partition indices: [0..permCount-1] = permanent (rooftop crowns & Hero Plaza),
    // [permCount..cnt-1] = streamable street-level props culled beyond 260m!
    let pCnt = 0;
    for (let k = 0; k < cnt; k++) {
      if (bucket.perm[k]) pCnt++;
    }
    permCounts[b] = pCnt;

    const remap = new Int32Array(cnt);
    let wPerm = 0;
    let wStream = pCnt;
    for (let k = 0; k < cnt; k++) {
      remap[k] = bucket.perm[k] ? (wPerm++) : (wStream++);
    }
    rawToNew[b] = remap;

    const sMat = new Float32Array(cnt * 16);
    const sCol = new Float32Array(cnt * 3);
    const sX = new Float32Array(cnt);
    const sZ = new Float32Array(cnt);
    const sTIdx = new Int16Array(cnt);
    const sHide = new Uint8Array(cnt);
    const sAnim = new Int32Array(cnt);
    sAnim.fill(-1);

    const inst = new T.InstancedMesh(geos[b], mats[b], cnt);
    inst.name = batchNames[b];
    inst.frustumCulled = false;
    inst.castShadow = false;
    inst.receiveShadow = b < B_GLASS;

    const data = bucket.data;
    const cols = bucket.cols;
    for (let k = 0; k < cnt; k++) {
      const dst = remap[k];
      const o = k * 9;
      _p.set(data[o], data[o + 1], data[o + 2]);
      _e.set(data[o + 3], data[o + 4], data[o + 5]);
      _q.setFromEuler(_e);
      _s.set(data[o + 6], data[o + 7], data[o + 8]);
      _m.compose(_p, _q, _s);
      sMat.set(_m.elements, dst * 16);
      inst.setMatrixAt(dst, _m);

      _c.setHex(cols[k]);
      sCol[dst * 3] = _c.r;
      sCol[dst * 3 + 1] = _c.g;
      sCol[dst * 3 + 2] = _c.b;
      inst.setColorAt(dst, _c);

      sX[dst] = data[o];
      sZ[dst] = data[o + 2];
      sTIdx[dst] = bucket.tIdx[k];
      sHide[dst] = bucket.hide[k];
      const aIdx = bucket.anim[k];
      if (aIdx >= 0) {
        sAnim[dst] = aIdx;
        animList[aIdx].baseSlot = dst;
        animList[aIdx].liveSlot = dst;
      }
    }
    inst.instanceMatrix.needsUpdate = true;
    if (inst.instanceColor) inst.instanceColor.needsUpdate = true;

    srcMats[b] = sMat;
    srcCols[b] = sCol;
    srcXs[b] = sX;
    srcZs[b] = sZ;
    srcTIdxs[b] = sTIdx;
    srcHides[b] = sHide;
    srcAnims[b] = sAnim;

    // Release temporary JS build arrays
    bucket.data.length = 0;
    bucket.cols.length = 0;
    bucket.perm.length = 0;
    bucket.tIdx.length = 0;
    bucket.hide.length = 0;
    bucket.anim.length = 0;

    meshes[b] = inst;
    group.add(inst);
    drawCalls++;
    propCount += cnt;
  }

  // Remap hideable record indices to partitioned slots
  for (const recs of hideByTower.values()) {
    for (let i = 0; i < recs.length; i++) {
      const r = recs[i];
      const rm = rawToNew[r.batchIdx];
      if (rm) r.instIdx = rm[r.rawIdx];
    }
  }
  for (let b = 0; b < BATCH_COUNT; b++) rawToNew[b] = null;

  if (root && typeof root.add === 'function') {
    root.add(group);
  }

  // Per-tower detailed state & zero-GC distance culling (>260m non-hero street props)
  let maxTowerIdx = list.length;
  for (let i = 0; i < list.length; i++) {
    if (list[i] && list[i].index != null && list[i].index >= maxTowerIdx) {
      maxTowerIdx = list[i].index + 1;
    }
  }
  const towerDetailed = new Uint8Array(Math.max(1, maxTowerIdx));
  const touched = new Uint8Array(BATCH_COUNT);
  const STREET_CULL_R = 260;
  const STREET_CULL_R2 = STREET_CULL_R * STREET_CULL_R;
  let hasCulled = false;
  let lastCullX = 1e9;
  let lastCullZ = 1e9;

  function cullDistance(px, pz, force = false) {
    const fx = fin(px, 0);
    const fz = fin(pz, 40);
    if (!force && hasCulled) {
      const dx = fx - lastCullX;
      const dz = fz - lastCullZ;
      if (dx * dx + dz * dz < 18 * 18) return;
    }
    hasCulled = true;
    lastCullX = fx;
    lastCullZ = fz;

    for (let i = 0; i < animList.length; i++) {
      const it = animList[i];
      it.liveSlot = it.isPerm ? it.baseSlot : -1;
    }

    for (let b = 0; b < BATCH_COUNT; b++) {
      const mesh = meshes[b];
      if (!mesh) continue;
      const pCnt = permCounts[b];
      const tot = totalCounts[b];
      if (pCnt >= tot) continue;

      const sMat = srcMats[b];
      const sCol = srcCols[b];
      const sX = srcXs[b];
      const sZ = srcZs[b];
      const sTIdx = srcTIdxs[b];
      const sHide = srcHides[b];
      const sAnim = srcAnims[b];
      const dMat = mesh.instanceMatrix.array;
      const dCol = mesh.instanceColor ? mesh.instanceColor.array : null;

      let write = pCnt;
      for (let k = pCnt; k < tot; k++) {
        const dx = sX[k] - fx;
        const dz = sZ[k] - fz;
        if (dx * dx + dz * dz > STREET_CULL_R2) continue;
        if (sHide[k]) {
          const ti = sTIdx[k];
          if (ti >= 0 && towerDetailed[ti]) continue;
        }
        const srcO = k * 16;
        const dstO = write * 16;
        dMat[dstO] = sMat[srcO];
        dMat[dstO + 1] = sMat[srcO + 1];
        dMat[dstO + 2] = sMat[srcO + 2];
        dMat[dstO + 3] = sMat[srcO + 3];
        dMat[dstO + 4] = sMat[srcO + 4];
        dMat[dstO + 5] = sMat[srcO + 5];
        dMat[dstO + 6] = sMat[srcO + 6];
        dMat[dstO + 7] = sMat[srcO + 7];
        dMat[dstO + 8] = sMat[srcO + 8];
        dMat[dstO + 9] = sMat[srcO + 9];
        dMat[dstO + 10] = sMat[srcO + 10];
        dMat[dstO + 11] = sMat[srcO + 11];
        dMat[dstO + 12] = sMat[srcO + 12];
        dMat[dstO + 13] = sMat[srcO + 13];
        dMat[dstO + 14] = sMat[srcO + 14];
        dMat[dstO + 15] = sMat[srcO + 15];
        if (dCol) {
          const cSrc = k * 3;
          const cDst = write * 3;
          dCol[cDst] = sCol[cSrc];
          dCol[cDst + 1] = sCol[cSrc + 1];
          dCol[cDst + 2] = sCol[cSrc + 2];
        }
        const aIdx = sAnim[k];
        if (aIdx >= 0) animList[aIdx].liveSlot = write;
        write++;
      }
      mesh.count = write;
      mesh.instanceMatrix.needsUpdate = true;
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    }
  }

  function setDetailed(t, detailed) {
    if (!t) return;
    const want = !!detailed;
    if (detailedState.get(t) === want) return;
    detailedState.set(t, want);

    const ti = t.index;
    if (ti != null && ti >= 0 && ti < towerDetailed.length) {
      towerDetailed[ti] = want ? 1 : 0;
    }

    const recs = hideByTower.get(t) || (ti != null ? hideByIndex.get(ti) : null);
    if (!recs || recs.length === 0) return;

    let needsRecompact = false;
    touched.fill(0);
    for (let i = 0; i < recs.length; i++) {
      const r = recs[i];
      if (!r.isPerm && hasCulled) {
        needsRecompact = true;
        continue;
      }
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
    if (needsRecompact) {
      cullDistance(lastCullX, lastCullZ, true);
    }
  }

  // Zero-allocation update supporting update(time, night), update(dt, time, night),
  // AND update(time, night, playerLocalX, playerLocalZ) for 260m street-prop culling!
  function update(a, b, c, d) {
    let tSec, n;
    if (d !== undefined) {
      tSec = fin(a, 0);
      n = clamp(fin(b, 0), 0, 1);
      cullDistance(c, d, false);
    } else {
      tSec = c !== undefined ? fin(b, 0) : fin(a, 0);
      n = clamp(fin(c !== undefined ? c : b, 0), 0, 1);
    }

    const orbPulse = (0.84 + 0.50 * n) * (0.93 + 0.07 * Math.sin(tSec * 2.8));
    glowOrbMat.color.setRGB(orbPulse, orbPulse * 0.98, orbPulse * 0.94);

    const barPulse = (0.86 + 0.52 * n) * (0.95 + 0.05 * Math.sin(tSec * 3.9 + 1.1));
    glowBarMat.color.setRGB(barPulse, barPulse, barPulse);

    const ringPulse = (0.86 + 0.52 * n) * (0.94 + 0.06 * Math.sin(tSec * 2.2 + 2.4));
    glowRingMat.color.setRGB(ringPulse, ringPulse, ringPulse);

    glassMat.opacity = 0.40 + 0.12 * n;

    // Animate registered non-hideable props with zero heap allocations (skips distance-culled props!)
    const nAnim = animList.length;
    if (nAnim > 0) {
      for (let idx = 0; idx < nAnim; idx++) {
        const it = animList[idx];
        const slot = it.liveSlot;
        if (slot < 0) continue;
        const mesh = meshes[it.b];
        if (!mesh || slot >= mesh.count) continue;
        const arr = mesh.instanceMatrix.array;
        const o = slot * 16;

        if (it.k === ANIM_BOB_LANTERN) {
          const ang = tSec * it.spd + it.ph;
          arr[o + 12] = it.x + Math.sin(ang * 0.8) * (it.amp * 0.65);
          arr[o + 13] = it.y + Math.sin(ang) * it.amp;
        } else if (it.k === ANIM_FLOAT_BOB) {
          arr[o + 13] = it.y + Math.sin(tSec * it.spd + it.ph) * it.amp;
        } else if (it.k === ANIM_SPIN_Y) {
          _p.set(it.x, it.y, it.z);
          _e.set(it.rx, it.ry + tSec * it.spd + it.ph, it.rz);
          _q.setFromEuler(_e);
          _s.set(it.sx, it.sy, it.sz);
          _m.compose(_p, _q, _s);
          mesh.setMatrixAt(slot, _m);
        } else if (it.k === ANIM_SPIN_Z) {
          const spin = tSec * it.spd + it.ph;
          _p.set(it.x, it.y, it.z);
          if (it.b === B_CYL) {
            _eXYZ.set(it.rx, spin, 0);
            _q.setFromEuler(_eXYZ);
          } else {
            _e.set(it.rx, it.ry, it.rz + spin);
            _q.setFromEuler(_e);
          }
          _s.set(it.sx, it.sy, it.sz);
          _m.compose(_p, _q, _s);
          mesh.setMatrixAt(slot, _m);
        } else if (it.k === ANIM_ORBIT_Z) {
          const ang = tSec * it.spd + it.ph;
          _p.set(it.x + Math.cos(ang) * it.amp, it.y + Math.sin(ang) * it.amp, it.z);
          _e.set(0, 0, ang);
          _q.setFromEuler(_e);
          _s.set(it.sx, it.sy, it.sz);
          _m.compose(_p, _q, _s);
          mesh.setMatrixAt(slot, _m);
        }
      }
      for (let mb = 0; mb < BATCH_COUNT; mb++) {
        if (animBatchMask[mb] && meshes[mb]) {
          meshes[mb].instanceMatrix.needsUpdate = true;
        }
      }
    }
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
      if (meshes[b]) meshes[b].dispose();
      meshes[b] = null;
      srcMats[b] = srcCols[b] = srcXs[b] = srcZs[b] = srcTIdxs[b] = srcHides[b] = srcAnims[b] = null;
    }
    hideByTower.clear();
    hideByIndex.clear();
    animList.length = 0;
  }

  return {
    group,
    drawCalls,
    propCount,
    animatedCount: animList.length,
    cullDistance,
    setDetailed,
    update,
    dispose,
  };
}
