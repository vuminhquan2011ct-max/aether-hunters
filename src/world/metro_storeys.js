import { buildFrontage, upperWindows, foliageGeometry, furnishTerraces } from './metro_frontage.js';
import { furnishLobby } from './metro_lobby.js';
import { furnishUpstairs } from './metro_upstairs.js';
import { paintShopFeatureCanvas } from './metro_shop_interiors.js';
import { buildCategorySkyFloor, buildMiddleFloor } from './metro_room_modules.js';
import { buildStairs, stairFloor } from './metro_stairs.js';
import { buildLift, RISE } from './metro_lift.js';
import { createFinishes, createPrints, cushionGeometry } from './metro_finishes.js';
import { shopGlass } from './metro_glazing.js';
import {
  paintStorefrontSignCanvas,
  paintFloorDirectoryCanvas,
  buildFloorDirectory,
  floorElevation,
  PODIUM_1F_H,
  PODIUM_2F_H,
  UPPER_FLOOR_H,
} from './city_brands.js';

const FLOOR = 0.085;
const CEILING_1F = 4.55;
const CEILING_2F = RISE + 4.35; // 9.15m
const SKY_CEILING_H = 3.55;

const FALLBACK_BRANDS = [
  { name: 'Daybreak Coffee', shortName: 'DAYBREAK', category: 'cafe', categoryLabel: 'SPECIALTY COFFEE', jpTag: '珈琲', accentHex: 0xffbe76, wallHex: 0xc58c60, trimHex: 0x493237, glassHex: 0xffe4c2, facadeStyle: 0 },
  { name: 'Timber Bookstore', shortName: 'TIMBER', category: 'bookstore', categoryLabel: 'BOOKSTORE & MANGA', jpTag: '書店', accentHex: 0x7fffd2, wallHex: 0x54766c, trimHex: 0x1a333c, glassHex: 0xc2ebde, facadeStyle: 3 },
  { name: 'Celestial Grand Hotel', shortName: 'CELESTIAL', category: 'hotel', categoryLabel: 'LUXURY HOTEL', jpTag: '酒店', accentHex: 0xffdb86, wallHex: 0xe7d6b8, trimHex: 0x292a40, glassHex: 0xc8e6f4, facadeStyle: 2 },
  { name: 'Azure Art Gallery', shortName: 'AZURE', category: 'gallery', categoryLabel: 'ART GALLERY', jpTag: '画廊', accentHex: 0x92cdff, wallHex: 0xe6e9f1, trimHex: 0x293250, glassHex: 0xc5d9ff, facadeStyle: 1 },
];

function hexCss(hex) {
  return '#' + ((hex >>> 0) & 0xffffff).toString(16).padStart(6, '0');
}

function mixHex(a, b, t) {
  const ar = (a >> 16) & 255, ag = (a >> 8) & 255, ab = a & 255;
  const br = (b >> 16) & 255, bg = (b >> 8) & 255, bb = b & 255;
  return (Math.round(ar + (br - ar) * t) << 16) |
         (Math.round(ag + (bg - ag) * t) << 8) |
         Math.round(ab + (bb - ab) * t);
}

function resolveTowerSpec(t, index) {
  const rawFloors = Number.isFinite(t.floors)
    ? Math.round(t.floors)
    : (Number.isFinite(t.brand?.floors) ? Math.round(t.brand.floors)
      : (Number.isFinite(t.base) && t.base <= 6.5 ? 1 : 2));
  const floors = Math.max(1, rawFloors);
  const base = Number.isFinite(t.base) ? t.base : (floors === 1 ? PODIUM_1F_H : PODIUM_2F_H);
  const upperFloors = Math.max(0, floors - 2);
  const h = Number.isFinite(t.h)
    ? t.h
    : (floors === 1 ? PODIUM_1F_H : (floors === 2 ? PODIUM_2F_H : PODIUM_2F_H + upperFloors * UPPER_FLOOR_H));

  const seed = Number.isFinite(t.signSeed) ? t.signSeed : index;
  const fb = FALLBACK_BRANDS[((seed % FALLBACK_BRANDS.length) + FALLBACK_BRANDS.length) % FALLBACK_BRANDS.length];
  const src = t.brand;
  const brand = src ? {
    id: src.id || ('brand_' + index),
    index: src.index ?? index,
    name: src.name || fb.name,
    shortName: src.shortName || src.name || fb.shortName,
    sub: src.sub || '',
    jpTag: src.jpTag || fb.jpTag,
    category: src.category || fb.category,
    categoryLabel: src.categoryLabel || fb.categoryLabel,
    interiorTheme: ((src.interiorTheme ?? (seed % 4)) % 4 + 4) % 4,
    floors,
    accentHex: Number.isFinite(src.accentHex) ? src.accentHex : fb.accentHex,
    wallHex: Number.isFinite(src.wallHex) ? src.wallHex : fb.wallHex,
    trimHex: Number.isFinite(src.trimHex) ? src.trimHex : fb.trimHex,
    glassHex: Number.isFinite(src.glassHex) ? src.glassHex : fb.glassHex,
    facadeStyle: Number.isFinite(src.facadeStyle) ? src.facadeStyle : fb.facadeStyle,
    propKit: src.propKit || src.category || fb.category,
    roofFeature: src.roofFeature || 'sky_terrace',
    floorDirectory: Array.isArray(src.floorDirectory) ? src.floorDirectory : null,
  } : {
    id: 'fallback_' + index,
    index,
    ...fb,
    sub: 'Aether Metropolis',
    interiorTheme: ((seed % 4) + 4) % 4,
    floors,
    propKit: fb.category,
    roofFeature: 'sky_terrace',
  };
  if (brand.floorDirectory?.length !== floors) {
    brand.floorDirectory = buildFloorDirectory(brand.category, floors);
  }
  const levels = brand.floorDirectory.map(({ floor }) => floor < 3 ? null : computeUpperFootprint(t, floor, floors));
  const sky = levels[floors - 1];
  return { floors, base, upperFloors, h, skyY: sky?.y, sky, levels, brand, theme: brand.interiorTheme, accent: brand.accentHex };
}

function computeUpperFootprint(t, floor, floors) {
  // Fit to the narrowest part up to this floor's ceiling, including rotated setbacks.
  const frac = (floor - 2) / (floors - 2);
  const w = t.w || t.pw, d = t.d || t.pd;
  let half = 0.35, shift = 0;
  if (t.arch === 0) half = frac > t.setbacks[0] ? 0.37 : 0.45;
  if (t.arch === 1) half = 0.38 - 0.03 * frac;
  if (t.arch === 2) {
    half = frac > t.setbacks[1] ? 0.27 : frac > t.setbacks[0] ? 0.38 : 0.46;
    shift = frac > t.setbacks[1] ? 0.09 : frac > t.setbacks[0] ? 0.05 : 0;
  }
  const rot = t.rotIdx || 0;
  const xShift = rot < 2 ? -shift : shift;
  const zShift = rot === 0 || rot === 3 ? -shift : shift;
  const east = w * (half + xShift) - 0.44;
  const wrapLift = east >= 10.6;
  const y = floorElevation(floor);
  return {
    floor, y, ceiling: y + SKY_CEILING_H,
    xMin: w * (xShift - half) + 0.44,
    xMax: wrapLift ? east : 4.4,
    zMin: d * (zShift - half) + 0.44,
    zMax: d * (zShift + half) - 0.44,
    wrapLift,
  };
}

function upperLevel(spec, y) {
  if (y < PODIUM_2F_H - 0.65) return null;
  const index = 2 + Math.floor((y - PODIUM_2F_H + 0.65) / UPPER_FLOOR_H);
  return spec.levels[index] || null;
}

function createSignMaterial(T, brand, quality) {
  if (typeof document === 'undefined') {
    return new T.MeshBasicMaterial({ color: brand.accentHex });
  }
  const c = document.createElement('canvas');
  c.width = 1024;
  c.height = 200;
  paintStorefrontSignCanvas(c, brand);
  const map = new T.CanvasTexture(c);
  map.colorSpace = T.SRGBColorSpace;
  map.anisotropy = quality > 1 ? 4 : 2;
  return new T.MeshBasicMaterial({ map, toneMapped: false });
}

function createDirectoryMaterial(T, brand, quality) {
  if (typeof document === 'undefined') {
    return new T.MeshBasicMaterial({ color: brand.trimHex });
  }
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 640;
  paintFloorDirectoryCanvas(c, brand);
  const map = new T.CanvasTexture(c);
  map.colorSpace = T.SRGBColorSpace;
  map.anisotropy = quality > 1 ? 4 : 2;
  return new T.MeshBasicMaterial({ map, toneMapped: false });
}

function createFloorPlaqueMaterial(T, brand, floorNum, totalFloors, quality) {
  if (typeof document === 'undefined') {
    return new T.MeshBasicMaterial({ color: brand.accentHex });
  }
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 160;
  const g = c.getContext('2d');
  if (g) {
    const accent = hexCss(brand.accentHex);
    const isTopSky = totalFloors >= 3 && floorNum === totalFloors;
    const grad = g.createLinearGradient(0, 0, 512, 160);
    grad.addColorStop(0, isTopSky ? '#0c162b' : '#151e30');
    grad.addColorStop(1, isTopSky ? '#18294a' : '#1f283e');
    g.fillStyle = grad;
    g.fillRect(0, 0, 512, 160);
    g.strokeStyle = accent;
    g.lineWidth = 5;
    g.strokeRect(8, 8, 496, 144);
    g.strokeStyle = 'rgba(245, 214, 144, 0.42)';
    g.lineWidth = 1.8;
    g.strokeRect(16, 16, 480, 128);
    g.fillStyle = accent;
    for (const [cx, cy] of [[18, 18], [494, 18], [18, 142], [494, 142]]) {
      g.beginPath();
      g.moveTo(cx, cy - 5); g.lineTo(cx + 5, cy); g.lineTo(cx, cy + 5); g.lineTo(cx - 5, cy);
      g.closePath(); g.fill();
    }

    const dirEntry = brand.floorDirectory?.find(e => e && e.floor === floorNum);
    const floorSub = dirEntry?.label || (floorNum === 1 ? 'Main Lobby' : (floorNum === 2 ? 'Mezzanine' : 'Panoramic Sky Deck'));

    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.font = '900 50px "Segoe UI", sans-serif';
    g.fillStyle = 'rgba(4, 8, 18, 0.65)';
    g.fillText(`FLOOR ${floorNum} / ${totalFloors}`, 258, 58, 460);
    g.fillStyle = accent;
    g.fillText(`FLOOR ${floorNum} / ${totalFloors}`, 256, 56, 460);

    g.fillStyle = '#fff5df';
    g.font = 'bold 24px "Segoe UI", sans-serif';
    g.fillText(floorSub.toUpperCase(), 256, 106, 456);

    g.fillStyle = 'rgba(220, 232, 248, 0.78)';
    g.font = '600 16px "Segoe UI", sans-serif';
    g.fillText(brand.name, 256, 134, 456);
  }
  const map = new T.CanvasTexture(c);
  map.colorSpace = T.SRGBColorSpace;
  map.anisotropy = quality > 1 ? 4 : 2;
  return new T.MeshBasicMaterial({ map, toneMapped: false });
}

// Shared soft-edged contact shadows. No extra shadow-casting lights per building.
function contactMaterial(T) {
  const size = 64, pixels = new Uint8Array(size * size * 4);
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const u = Math.max(0, Math.abs((x + 0.5) / 32 - 1) - 0.48);
    const v = Math.max(0, Math.abs((y + 0.5) / 32 - 1) - 0.48);
    const k = Math.max(0, 1 - Math.hypot(u, v) / 0.52);
    pixels.set([255, 255, 255, 165 * k * k * (3 - 2 * k)], (y * size + x) * 4);
  }
  const map = new T.DataTexture(pixels, size, size);
  map.minFilter = map.magFilter = T.LinearFilter;
  map.needsUpdate = true;
  return new T.MeshBasicMaterial({ map, color: 0x26162c, transparent: true, depthWrite: false });
}

// The same local bounds drive wall sliding and third-person camera obstruction.
function pushOut(p, r, { min, max }) {
  const dx = p.x - Math.max(min.x, Math.min(max.x, p.x));
  const dz = p.z - Math.max(min.z, Math.min(max.z, p.z));
  const d2 = dx * dx + dz * dz;
  if (d2 >= r * r) return;
  if (d2 > 1e-9) {
    const k = r / Math.sqrt(d2) - 1;
    p.x += dx * k;
    p.z += dz * k;
  } else {
    const edge = Math.min(p.x - min.x, max.x - p.x, p.z - min.z, max.z - p.z);
    if (edge === p.x - min.x) p.x = min.x - r;
    else if (edge === max.x - p.x) p.x = max.x + r;
    else if (edge === p.z - min.z) p.z = min.z - r;
    else p.z = max.z + r;
  }
}

function buildUpperFloor({ sky, spec, box, solid, overhead, bounds, skyPlaqueList }) {
  const { y: sy, ceiling, xMin, xMax, zMin, zMax, wrapLift } = sky;
  const { brand, accent, h: totalH } = spec;
  const H = SKY_CEILING_H;
  const wallT = 0.24;
  const slabT = 0.28;
  const isTop = sky.floor === spec.floors;
  const roofH = isTop ? totalH - FLOOR - ceiling : UPPER_FLOOR_H - H - slabT;
  const frameHex = brand.trimHex;
  const glassHex = brand.glassHex;
  const stoneHex = mixHex(brand.wallHex, isTop ? 0xbdb6aa : 0x8e9295, 0.74);
  const BRASS = 0xd9ad62;

  const sBox = (x, y, z, sx, syH, sz, hex, style = 'matte', yaw = 0, pitch = 0) =>
    box(x, sy + y, z, sx, syH, sz, hex, style, yaw, pitch);
  const sSolid = (x, z, sx, sz, top = H, bottom = 0) =>
    solid(x, z, sx, sz, sy + top, sy + bottom);

  // Floor slabs (cut cleanly around lift core when wrapped 360°)
  function floorSlab(x0, x1, z0, z1) {
    if (x1 - x0 <= 0.05 || z1 - z0 <= 0.05) return;
    const cx = (x0 + x1) / 2, cz = (z0 + z1) / 2, sx = x1 - x0, sz = z1 - z0;
    sBox(cx, -slabT / 2, cz, sx, slabT, sz, stoneHex, 'stone');
    overhead.push(bounds(cx, cz, sx, sz, sy, sy - slabT));
  }
  if (wrapLift) {
    floorSlab(xMin, 4.4, zMin, zMax);
    floorSlab(4.4, 8.8, zMin, -2.12);
    floorSlab(4.4, 8.8, 2.12, zMax);
    floorSlab(8.8, xMax, zMin, zMax);
  } else {
    floorSlab(xMin, xMax, zMin, zMax);
  }

  // Cut the ceiling around the shaft, just like the floor slab.
  const spanW = xMax - xMin, spanD = zMax - zMin;
  function soffit(x0, x1, z0, z1) {
    const cx = (x0 + x1) / 2, cz = (z0 + z1) / 2;
    sBox(cx, H + roofH / 2, cz, x1 - x0, roofH, z1 - z0, isTop ? 0x283447 : 0xe9e5dc, 'matte');
    overhead.push(bounds(cx, cz, x1 - x0, z1 - z0, ceiling + roofH, ceiling));
  }
  soffit(xMin, 4.4, zMin, zMax);
  if (wrapLift) {
    soffit(4.4, xMax, zMin, -2.12);
    soffit(4.4, xMax, 2.12, zMax);
    soffit(8.8, xMax, -2.12, 2.12);
  }

  // Helper to build a panoramic floor-to-ceiling tinted glass wall segment
  function glassWall(x0, z0, x1, z1, outX, outZ) {
    const len = Math.hypot(x1 - x0, z1 - z0);
    if (len < 0.35) return;
    const cx = (x0 + x1) / 2 + outX * (wallT / 2);
    const cz = (z0 + z1) / 2 + outZ * (wallT / 2);
    const yaw = Math.atan2(x1 - x0, z1 - z0) + Math.PI / 2;
    const isZ = Math.abs(x1 - x0) < 0.01;
    // Collision box sits flush on the outer edge of the floor slab
    sSolid(cx, cz, isZ ? wallT : len, isZ ? len : wallT, H);
    // Low architectural sill, brushed-brass rail & recessed base cove glow
    sBox(cx, 0.2, cz, len, 0.4, wallT, frameHex, 'metal', yaw);
    sBox(cx, 0.42, cz, len, 0.05, wallT + 0.08, BRASS, 'metal', yaw);
    sBox(cx - outX * 0.14, 0.06, cz - outZ * 0.14, Math.max(0.2, len - 0.3), 0.04, 0.045, accent, 'glow', yaw);
    // Floor-to-ceiling panoramic glass pane
    sBox(cx, 1.88, cz, len - 0.12, H - 0.68, 0.05, glassHex, 'glass', yaw);
    // Ceiling header & glowing cove strip
    sBox(cx, H - 0.14, cz, len, 0.28, wallT, frameHex, 'metal', yaw);
    sBox(cx, H - 0.31, cz, len - 0.2, 0.05, 0.08, accent, 'glow', yaw);
    // Sleek vertical mullions every ~2.6m with brushed-brass interior accent caps
    const bays = Math.max(2, Math.ceil(len / 2.6));
    for (let i = 0; i <= bays; i++) {
      const f = i / bays;
      const mx = x0 + (x1 - x0) * f + outX * (wallT / 2);
      const mz = z0 + (z1 - z0) * f + outZ * (wallT / 2);
      const end = i === 0 || i === bays;
      sBox(mx, H / 2, mz, end ? 0.26 : 0.09, H, end ? 0.26 : 0.16, frameHex, 'metal', yaw);
      if (end) {
        sBox(mx - outX * 0.14, H / 2, mz - outZ * 0.14, 0.06, H - 0.4, 0.05, BRASS, 'metal', yaw);
      }
    }
  }

  // Panoramic 360° glass perimeter
  glassWall(xMin, zMin, xMin, zMax, -1, 0); // West skyline wall
  glassWall(xMin, zMin, xMax, zMin, 0, -1); // North skyline wall
  glassWall(xMin, zMax, xMax, zMax, 0, 1);  // South skyline wall
  if (wrapLift) {
    glassWall(xMax, zMin, xMax, zMax, 1, 0); // Full east wall behind lift core
  } else {
    // East wall flanking the lift landing opening (z in [-2.12, 2.12])
    glassWall(xMax, zMin, xMax, -2.12, 1, 0);
    glassWall(xMax, 2.12, xMax, zMax, 1, 0);
  }

  // Category-authentic Top Sky Floor architecture (20 categories via metro_room_modules.js)
  const screens = [], stations = [], discoLights = [];
  const skyR = {
    w: spanW,
    d: spanD,
    h: SKY_CEILING_H,
    X: spanW / 2,
    Z: spanD / 2,
    floors: spec.floors,
    floorNum: sky.floor,
    hasCore: false,
    brand: spec.brand,
    accent: spec.accent,
    theme: spec.theme,
    skyBounds: { xMin, xMax, zMin, zMax, wrapLift },
    _placed: [],
    b: sBox,
    solid: sSolid,
    s: sSolid,
    addScreen: (sc) => { if (sc) screens.push(sc); },
    addStation: (st) => { if (st) stations.push(st); },
    addDisco: (dl) => { if (dl) discoLights.push(dl); },
  };
  if (isTop) buildCategorySkyFloor(skyR);
  else buildMiddleFloor(skyR);

  // Matching plaques over the lift doors and at the opposite end of the aisle.
  skyPlaqueList.push({ x: 4.16, y: sy + 3.24, z: 0, sx: 2.52, sy: 0.56, sz: 1, yaw: -Math.PI / 2 });
  const pX = xMin + 0.42;
  sBox(pX, 2.75, 0, 0.14, 0.96, 2.78, BRASS, 'metal');
  sBox(pX + 0.08, 3.27, 0, 0.06, 0.05, 2.7, accent, 'glow');
  skyPlaqueList.push({ x: pX + 0.09, y: sy + 2.75, z: 0, sx: 2.62, sy: 0.82, sz: 1, yaw: Math.PI / 2 });

  return { screens, stations, discoLights };
}

// A gathered curtain with actual folds. Both faces are visible through
// the window, so use a closed pleated mesh for all colours and widths.
function curtainGeometry(T) {
  const geo = new T.BoxGeometry(1,1,1,24,1,1);
  const p = geo.attributes.position;
  for (let i=0; i<p.count; i++) {
    const x = p.getX(i);
    const fold = Math.sin(x * Math.PI * 12);
    p.setZ(i, p.getZ(i)*.13 + fold*.43);
    if (p.getY(i) < 0) p.setY(i, -.49 + fold*.008);
  }
  geo.computeVertexNormals();
  return geo;
}

export function createStoreys(T, root, city, towers, setDetailed, pitch, quality, onArrival, blocks) {
  const cube = new T.BoxGeometry(), panel = new T.PlaneGeometry();
  const discoBeamGeo = new T.CylinderGeometry(0.08, 0.92, 1, 10, 1, true);
  const shapes = {
    leaf: new T.IcosahedronGeometry(0.5, 1),
    cushion: cushionGeometry(T),
    drape: curtainGeometry(T),
    sprig: foliageGeometry(T),
    round: new T.CylinderGeometry(0.5, 0.5, 1, 16),
    orb: new T.SphereGeometry(0.5, 12, 8),
    ring: new T.TorusGeometry(0.5, 0.014, 6, 36).rotateX(Math.PI / 2).scale(1, 35.7, 1),
  };
  const shadePlane = new T.PlaneGeometry().rotateX(-Math.PI / 2);
  const shade = contactMaterial(T);
  const { materials, noise } = createFinishes(T);
  const planting = new T.MeshLambertMaterial({ side: T.DoubleSide });
  materials.window = shopGlass(T, blocks);
  const prints = createPrints(T);
  const floorY = city.y + FLOOR;
  const active = new Set(), lots = new Map(), entrances = [];
  const key = (x, z) => Math.floor(x / pitch) * 128 + Math.floor(z / pitch);

  for (const [index, t] of towers.entries()) {
    t.index = index;
    const spec = resolveTowerSpec(t, index);
    t._spec = spec;
    t.theme = spec.theme;
    lots.set(key(t.x, t.z), t);
    t.doors = [-1, 1].map(side => {
      const door = {
        x: city.x + t.x,
        z: city.z + t.z + side * (t.pd / 2 - 0.26),
        side,
        name: spec.brand.name,
        floors: spec.floors,
        open: false,
        progress: 0,
      };
      entrances.push(door);
      return door;
    });
  }

  const matrix = new T.Matrix4(), scale = new T.Vector3(), color = new T.Color(), euler = new T.Euler();
  const discoColor = new T.Color();

  function createFeatureScreen(sc, baseY, brand) {
    const canvas = typeof document !== 'undefined'
      ? document.createElement('canvas')
      : { width: 512, height: 256, getContext: () => null };
    canvas.width = 512;
    canvas.height = 256;
    paintShopFeatureCanvas(canvas, brand, sc.role, 0);
    const tex = new T.CanvasTexture(canvas);
    tex.colorSpace = T.SRGBColorSpace;
    tex.anisotropy = quality > 1 ? 4 : 2;
    const mat = new T.MeshBasicMaterial({ map: tex, toneMapped: false });
    const mesh = new T.Mesh(panel, mat);
    const sy = baseY + (Number.isFinite(sc.y) ? sc.y : 2.1);
    mesh.position.set(
      Number.isFinite(sc.x) ? sc.x : 0,
      sy,
      Number.isFinite(sc.z) ? sc.z : 0
    );
    mesh.rotation.set(0, Number.isFinite(sc.yaw) ? sc.yaw : 0, 0);
    mesh.scale.set(
      Number.isFinite(sc.w) && sc.w > 0 ? sc.w : 2.4,
      Number.isFinite(sc.h) && sc.h > 0 ? sc.h : 1.2,
      1
    );
    return {
      mesh,
      canvas,
      tex,
      mat,
      role: sc.role || 'feature',
      title: sc.title || brand.name,
      y: sy,
      variant: 0,
    };
  }

  const LOBBY_ART_BY_CAT = {
    cafe: ['cafe', 'art3'],
    bakery: ['cafe', 'art3'],
    patisserie: ['cafe', 'books'],
    florist: ['books', 'art1'],
    bookstore: ['books', 'art3'],
    ramen: ['art1', 'cafe'],
    izakaya: ['art1', 'hotel'],
    dojo: ['art1', 'gallery'],
    hotel: ['hotel', 'gallery'],
    bank: ['hotel', 'gallery'],
    jewelry: ['gallery', 'art2'],
    clinic: ['books', 'gallery'],
    fashion: ['art3', 'hotel'],
    gallery: ['gallery', 'art2'],
    tech: ['art2', 'hotel'],
    media: ['hotel', 'art2'],
    karaoke: ['art2', 'hotel'],
    arcade: ['art2', 'art3'],
    cinema: ['hotel', 'art1'],
    vinyl: ['art3', 'art2'],
  };

  const bounds = (x, z, sx, sz, top, bottom = 0) => new T.Box3(
    new T.Vector3(x - sx / 2, bottom, z - sz / 2), new T.Vector3(x + sx / 2, top, z + sz / 2));

  const recordBox = (parts, x, y, z, sx, sy, sz, hex, style = 'matte', yaw = 0, pitchAngle = 0) => {
    if (!Number.isFinite(x) || !Number.isFinite(y) || !Number.isFinite(z)) return 0;
    if (!Number.isFinite(sx) || !Number.isFinite(sy) || !Number.isFinite(sz)) return 0;
    if (sx <= 0.002 || sy <= 0.002 || sz <= 0.002) return 0;
    let sKey = style;
    if (sKey === 'fabric' && Math.min(sx, sy, sz) > 0.12) sKey = 'cushion';
    if (!parts[sKey]) sKey = 'matte';
    return parts[sKey].push({
      x, y, z, sx, sy, sz, hex,
      yaw: Number.isFinite(yaw) ? yaw : 0,
      pitch: Number.isFinite(pitchAngle) ? pitchAngle : 0,
    });
  };

  function batchInto(group, geometry, material, list) {
    if (!list.length) return null;
    const mesh = new T.InstancedMesh(geometry, material, list.length);
    list.forEach(({ x, y, z, sx, sy, sz, hex, yaw, pitch = 0, tile }, i) => {
      matrix.makeRotationFromEuler(euler.set(pitch, yaw, 0, 'YXZ')).scale(scale.set(sx, sy, sz)).setPosition(x, y, z);
      mesh.setMatrixAt(i, matrix);
      if (hex != null) mesh.setColorAt(i, color.setHex(hex));
      if (tile != null) mesh.setColorAt(i, color.setRGB(tile, 1, 1));
    });
    group.add(mesh);
    return mesh;
  }

  function batchParts(group, parts) {
    const batch = (...args) => batchInto(group, ...args);
    const meshes = {};
    for (const style in materials) meshes[style] = batch(cube, materials[style], parts[style]);
    for (const style in shapes) {
      const material = style === 'sprig' ? planting : style === 'ring' ? materials.glow :
        (style === 'cushion' || style === 'drape') ? materials.fabric : materials.matte;
      if (parts[style].length) batch(shapes[style], material, parts[style]);
    }
    return meshes;
  }

  // The exterior and every lift landing stay in place. Only the occupied
  // intermediate floor needs furniture, signs, screens and collision boxes.
  function streamMiddle(t, level) {
    const room = t.room;
    if (level === room.sky) level = null;
    const old = room.middle;
    if (old?.level === level || (!old && !level)) return;
    if (old) {
      room.group.remove(old.group);
      for (const mesh of old.group.children) mesh.dispose?.();
      for (const screen of room.featureScreens.splice(old.screens)) {
        screen.tex.dispose();
        screen.mat.dispose();
      }
      old.plaque.map?.dispose();
      old.plaque.dispose();
      room.walls.length = old.walls;
      room.overhead.length = old.overhead;
      room.stations.length = old.stations;
      room.middle = null;
    }
    if (!level) return;
    const { walls, overhead, stations, brand, floors } = room;
    const group = new T.Group();
    group.name = `Floor ${level.floor} · ${brand.floorDirectory[level.floor - 1].label}`;
    const plaque = createFloorPlaqueMaterial(T, brand, level.floor, floors, quality);
    room.middle = { level, group, plaque, walls: walls.length, overhead: overhead.length,
      stations: stations.length, screens: room.featureScreens.length };
    const parts = {}, plaques = [];
    for (const style of [...Object.keys(materials), ...Object.keys(shapes)]) parts[style] = [];
    const meta = buildUpperFloor({
      sky: level, spec: t._spec, overhead, bounds, skyPlaqueList: plaques,
      box: (...args) => recordBox(parts, ...args),
      solid: (...args) => walls.push(bounds(...args)),
    });
    batchParts(group, parts);
    batchInto(group, panel, plaque, plaques);
    const shadows = walls.slice(room.middle.walls).filter(b => b.max.y < level.ceiling)
      .map(({ min, max }) => ({
        x: (min.x + max.x) / 2, y: level.y + 0.042, z: (min.z + max.z) / 2,
        sx: max.x - min.x + 0.8, sy: 1, sz: max.z - min.z + 0.8, yaw: 0,
      }));
    batchInto(group, shadePlane, shade, shadows);
    for (const st of meta.stations) stations.push({ ...st, y: level.y + (st.y || 0), floor: level.floor });
    for (const sc of meta.screens) {
      const screen = createFeatureScreen(sc, level.y, brand);
      group.add(screen.mesh);
      room.featureScreens.push(screen);
    }
    room.group.add(group);
  }

  function build(t) {
    if (t.room) return;
    const spec = t._spec || resolveTowerSpec(t, t.index || 0);
    const { floors, base, sky, brand, theme, accent } = spec;
    const w = t.pw, d = t.pd;
    const h1 = floors === 1 ? CEILING_1F : (RISE - 0.3);
    const X = w / 2, Z = d / 2;
    const group = new T.Group();
    group.name = brand.name;
    group.position.set(t.x, FLOOR, t.z);

    const parts = {}, labels = [], directories = [], plaque2F = [], plaqueSky = [], plaque1F = [];
    const artwork = [], walls = [], overhead = [], dynamicMats = [];
    const rawScreens = [], stations = [], discoLights = [];
    for (const style of [...Object.keys(materials), ...Object.keys(shapes)]) parts[style] = [];

    function collectFloorMeta(meta, baseY) {
      if (!meta || typeof meta !== 'object') return;
      if (Array.isArray(meta.screens)) {
        for (let i = 0; i < meta.screens.length; i++) {
          const sc = meta.screens[i];
          if (sc) rawScreens.push({ sc, baseY });
        }
      }
      if (Array.isArray(meta.stations)) {
        for (let i = 0; i < meta.stations.length; i++) {
          const st = meta.stations[i];
          if (!st) continue;
          stations.push({
            ...st,
            x: Number.isFinite(st.x) ? st.x : 0,
            y: baseY + (Number.isFinite(st.y) ? st.y : 0),
            z: Number.isFinite(st.z) ? st.z : 0,
            floor: baseY >= RISE + 2 ? spec.floors : (baseY > 0 ? 2 : 1),
          });
        }
      }
      if (Array.isArray(meta.discoLights)) {
        for (let i = 0; i < meta.discoLights.length; i++) {
          const dl = meta.discoLights[i];
          if (!dl) continue;
          discoLights.push({
            x: Number.isFinite(dl.x) ? dl.x : 0,
            y: baseY + (Number.isFinite(dl.y) ? dl.y : 3.2),
            z: Number.isFinite(dl.z) ? dl.z : 0,
            color: Number.isFinite(dl.color) ? dl.color : accent,
          });
        }
      }
    }

    const box = (...args) => recordBox(parts, ...args);
    const label = (x, y, z, sx, sy, yaw) => labels.push({ x, y, z, sx, sy, sz: 1, yaw });
    const poster = (x, y, z, sx, sy, yaw, id) =>
      artwork.push({ x, y, z, sx, sy, sz: 1, yaw, tile: prints.tile(id) });
    const solid = (x, z, sx, sz, top = 1.3, bottom = 0) => walls.push(bounds(x, z, sx, sz, top, bottom));

    // 1. Bespoke street-level frontage matched to brand palette & true floor count
    buildFrontage({
      w, d, h: h1, theme, accent, brand, floors,
      roofTop: base - FLOOR,
      box, label, poster,
    });

    // 2. Ground floor lobby (1F) — category-authentic shop interior
    const lobbyMeta = furnishLobby({ w, d, h: h1, theme, accent, brand, floors, box, solid, poster });
    collectFloorMeta(lobbyMeta, 0);

    // 3. Crisp Lobby Floor Directory Board (512x640) & matching gold-framed gallery artwork
    // mounted symmetrically on the front & back entrance interior cheeks (0 colliders, 0 extra DCs)
    const dirW = 1.48, dirH = 1.85;
    const artW = 1.64, artH = 1.23; // exact 4:3 print atlas ratio
    const artPair = LOBBY_ART_BY_CAT[brand.category] || ['cafe', 'hotel'];
    for (const side of [-1, 1]) {
      const dx = side * 3.25;
      const dz = side * (Z - 0.58);
      const yaw = side > 0 ? Math.PI : 0;
      const nz = side > 0 ? -1 : 1;
      box(dx, 2.0, dz, dirW + 0.16, dirH + 0.16, 0.08, 0xd5ac69, 'metal', yaw);
      box(dx, 2.0 + dirH / 2 + 0.12, dz + nz * 0.06, dirW * 0.72, 0.04, 0.14, 0xffe4b2, 'glow', yaw);
      directories.push({ x: dx, y: 2.0, z: dz + nz * 0.052, sx: dirW, sy: dirH, sz: 1, yaw });

      // Mirror entrance cheek: luxury framed Makoto Shinkai / Genshin artwork with gallery picture light
      const ax = -dx;
      const artId = artPair[side > 0 ? 0 : 1];
      box(ax, 2.12, dz, artW + 0.22, artH + 0.22, 0.075, brand.trimHex, 'wood', yaw);
      box(ax, 2.12, dz + nz * 0.015, artW + 0.11, artH + 0.11, 0.07, 0xdeb66e, 'metal', yaw);
      box(ax, 2.12 + artH / 2 + 0.15, dz + nz * 0.07, artW * 0.62, 0.042, 0.14, 0xffe6b6, 'glow', yaw);
      box(ax, 2.12 + artH / 2 + 0.18, dz + nz * 0.05, artW * 0.66, 0.032, 0.11, 0xd5ac69, 'metal', yaw);
      poster(ax, 2.12, dz + nz * 0.056, artW, artH, yaw, artId);
    }

    // Helper for 2F/Sky slabs
    const slabColor = mixHex([0xe8c798, 0xb78561, 0xede3d8, 0xcfcac4][theme], brand.wallHex, 0.25);
    let stairStart = walls.length, stairEnd = walls.length;
    let lift = null, liftGate = null, carRoof = null;

    if (floors === 1) {
      // CASE A: 1-Storey Shop ONLY — solid ceiling at y = 4.55m, roof slab to 5.6m, NO stairs, NO lift!
      const roof = Math.max(0.25, base - FLOOR - CEILING_1F);
      box(0, CEILING_1F + roof / 2, 0, w, roof, d, mixHex(0xefe3d4, brand.wallHex, 0.35), 'stone');
      box(0, CEILING_1F - 0.04, 0, w - 0.6, 0.08, d - 0.6, mixHex(0xf3ebde, brand.wallHex, 0.18), 'matte');
      overhead.push(bounds(0, 0, w, d, base + 0.4, CEILING_1F));

      // Crisp 1F/1 interior plaque above rear wall
      box(0, 3.55, -Z + 0.58, 3.2, 1.04, 0.12, 0xc99c5e, 'metal');
      plaque1F.push({ x: 0, y: 3.55, z: -Z + 0.66, sx: 3.06, sy: 0.94, sz: 1, yaw: 0 });
    } else {
      // CASE B (2F) & CASE C (>= 3F): 1F + 2F Mezzanine + Stairs + Lift
      const upper = {
        w, d, h: CEILING_2F - RISE, theme, accent, brand, floors,
        box: (x, y, z, ...rest) => box(x, RISE + y, z, ...rest),
        solid: (x, z, sx, sz, top = 1.3, bottom = 0) => solid(x, z, sx, sz, RISE + top, RISE + bottom),
        poster: (x, y, z, ...rest) => poster(x, RISE + y, z, ...rest),
      };
      upperWindows(upper);
      const upstairsMeta = furnishUpstairs(upper);
      collectFloorMeta(upstairsMeta, RISE);

      function slab(x0, x1, z0, z1) {
        const x = (x0 + x1) / 2, z = (z0 + z1) / 2, sx = x1 - x0, sz = z1 - z0;
        box(x, RISE - 0.15, z, sx, 0.3, sz, slabColor, theme === 1 ? 'wood' : 'stone');
        overhead.push(bounds(x, z, sx, sz, RISE, h1));
      }
      slab(-X, -8.4, -Z, Z);
      slab(-8.4, -4.4, -Z, -5);
      slab(-8.4, -4.4, 5, Z);
      slab(-4.4, 4.4, -Z, Z);
      slab(4.4, 8.8, -Z, -2.12);
      slab(4.4, 8.8, 2.12, Z);
      slab(8.8, X, -Z, Z);

      stairStart = walls.length;
      buildStairs({ box, solid, accent, poster });
      stairEnd = walls.length;

      lift = buildLift({
        box, solid, poster, accent,
        floors,
        floorDirectory: brand.floorDirectory,
      });
      liftGate = bounds(4.4, 0, 0.36, 2.54, lift.shaftTop);
      carRoof = bounds(6.64, 0, 4.24, 4, 3.18, 2.95);
      overhead.push(carRoof);

      // Podium roof at y = 11.0m (cut cleanly around lift shaft if >= 3F so cabin passes through!)
      const roof = Math.max(0.25, base - FLOOR - CEILING_2F);
      const podiumRoofHex = mixHex(0xefe3d4, brand.wallHex, 0.3);
      if (floors >= 3) {
        // Split podium roof around the lift shaft (x in [4.4, 8.8], z in [-2.12, 2.12])
        const pRoof = (x0, x1, z0, z1) => {
          const sx = x1 - x0, sz = z1 - z0;
          if (sx <= 0.05 || sz <= 0.05) return;
          const cx = (x0 + x1) / 2, cz = (z0 + z1) / 2;
          box(cx, CEILING_2F + roof / 2, cz, sx, roof, sz, podiumRoofHex, 'stone');
          overhead.push(bounds(cx, cz, sx, sz, base, CEILING_2F));
        };
        pRoof(-X, 4.4, -Z, Z);
        pRoof(4.4, 8.8, -Z, -2.12);
        pRoof(4.4, 8.8, 2.12, Z);
        pRoof(8.8, X, -Z, Z);
      } else {
        box(0, CEILING_2F + roof / 2, 0, w, roof, d, podiumRoofHex, 'stone');
        overhead.push(bounds(0, 0, w, d, base + 0.4, CEILING_2F));
      }
      for (const side of [-1, 1]) {
        // Clad the exposed edge of the roof slab down to the 2F cornice.
        const brick = brand.facadeStyle === 0;
        const cladding = brick ? 'brick' : brand.facadeStyle === 3 ? 'wood' : 'stone';
        const field = brick ? mixHex(0x984b34,brand.trimHex,.24) : brand.wallHex;
        box(0,CEILING_2F+roof*.42,side*Z,w,roof*.76,.12,field,cladding);
        box(side*X,CEILING_2F+roof*.42,0,.12,roof*.76,d,field,cladding);
        box(0,CEILING_2F+roof*.64,side*Z,w+.29,.083,.28,0x7e7974,'metal');
        box(side*X,CEILING_2F+roof*.64,0,.28,.083,d,0x7e7974,'metal');
        box(0, CEILING_2F + roof * 0.72, side * Z, w + 0.38, 0.17, 0.38, brand.trimHex);
        box(side * X, CEILING_2F + roof * 0.72, 0, 0.38, 0.17, d, brand.trimHex);
      }

      // Dynamic 2F floor plaque (`FLOOR 2 / N`)
      upper.box(0, 3.49, -Z + 0.56, 3.7, 1.24, 0.15, 0xb48958, 'metal');
      plaque2F.push({ x: 0, y: RISE + 3.49, z: -Z + 0.65, sx: 3.55, sy: 1.12, sz: 1, yaw: 0 });

      // CASE C: Express Panoramic Top Sky Floor (`Floor N`)
      if (sky) {
        const skyMeta = buildUpperFloor({ sky, spec, box, solid, overhead, bounds, skyPlaqueList: plaqueSky });
        collectFloorMeta(skyMeta, sky.y);
      }
    }

    // Contact shadows under ground & 2F furnishings
    const shadows = walls
      .filter(b => b.min.y === 0 || (floors >= 2 && b.min.y === RISE))
      .map(({ min, max }) => ({
        x: (min.x + max.x) / 2, y: min.y + 0.032, z: (min.z + max.z) / 2,
        sx: max.x - min.x + 1.55, sy: 1, sz: max.z - min.z + 1.55, yaw: 0,
      }));
    furnishTerraces(t, FLOOR, box, quality, shadows);

    // Perimeter collision walls (height matches exact podium storeys: CEILING_1F vs CEILING_2F)
    const perimTop = floors === 1 ? CEILING_1F : CEILING_2F;
    for (const s of [-1, 1]) {
      shadows.push({ x: s * (X - 0.8), y: 0.022, z: 0, sx: 1.6, sy: 1, sz: d - 0.2, yaw: 0 });
      solid(s * (X - 0.275), 0, 0.55, d, perimTop);
      if (floors >= 2) solid(0, s * (Z - 0.275), w, 0.55, CEILING_2F, RISE);
      for (const u of [-1, 1]) {
        solid(u * (X + 2) / 2, s * (Z - 0.275), X - 2, 0.55, h1);
        solid(u * (X - 0.575), s * (Z - 0.575), 1.15, 1.15, h1);
      }
    }

    // Sliding entrance doors (front +Z and back -Z)
    for (const door of t.doors) {
      const z = door.side * (Z - 0.26);
      const matZ = z-door.side*1.03;
      box(0,.018,matZ,3.78,.035,1.39,0x292b32);
      for (let rib=-8;rib<=8;rib++)
        box(0,.036,matZ+rib*.077,3.68,.011,.037,0x4e4c4d,'fabric');
      box(0, -0.04, z, 4, 0.09, 0.96, 0xb39469);
      overhead.push(bounds(0, z, 4, 0.55, h1, 3.35));
      solid(0, z, 4, 0.55, h1, 3.35);
      door.track = bounds(0, z, 4, 0.36, 3.35);
      door.moving = [];
      for (const s of [-1, 1]) {
        const leaf = (x, y, sx, sy, sz, hex, style = 'matte') => {
          const i = box(s * x, y, z, sx, sy, sz, hex, style) - 1;
          door.moving.push({ style, i, s, x });
        };
        leaf(1, 1.67, 1.91, 3.19, 0.05, brand.glassHex, 'window');
        for (const x of [0.05, 1.95]) leaf(x, 1.67, 0.1, 3.34, 0.15, brand.trimHex, 'metal');
        for (const y of [0.09, 3.26]) leaf(1, y, 1.82, 0.16, 0.14, 0xd5ad6a, 'metal');
        // Safety markings and pull handles move with the glass into the pockets.
        for (const y of [1.04,1.14]) leaf(1,y,1.82,.026,.062,0xe3e9e5,'matte');
        for (let i = 0; i < 9; i++) leaf(.32 + i * .177,1.09,.078,.037,.062,0xf3f3ed);
        for (const y of [1.21,1.86]) leaf(.22,y,.10,.10,.23,brand.trimHex,'metal');
        leaf(.22,1.535,.054,.81,.224,0xd5ad6a,'metal');
        leaf(0.06, 2.38, 0.04, 1.41, 0.16, accent, 'glow');
      }
    }

    // One batch per finish, including both doors. Only sliding leaves & lift change at runtime.
    const batch = (...args) => batchInto(group, ...args);
    const meshes = batchParts(group, parts);
    batch(panel, prints.material, artwork);

    // Dynamic per-building textures (cleanly tracked & disposed in unload(t))
    const signMat = createSignMaterial(T, brand, quality);
    dynamicMats.push(signMat);
    batch(panel, signMat, labels);

    const dirMat = createDirectoryMaterial(T, brand, quality);
    dynamicMats.push(dirMat);
    batch(panel, dirMat, directories);

    if (plaque1F.length) {
      const p1Mat = createFloorPlaqueMaterial(T, brand, 1, floors, quality);
      dynamicMats.push(p1Mat);
      batch(panel, p1Mat, plaque1F);
    }
    if (plaque2F.length) {
      const p2Mat = createFloorPlaqueMaterial(T, brand, 2, floors, quality);
      dynamicMats.push(p2Mat);
      batch(panel, p2Mat, plaque2F);
    }
    if (plaqueSky.length) {
      const pSkyMat = createFloorPlaqueMaterial(T, brand, floors, floors, quality);
      dynamicMats.push(pSkyMat);
      batch(panel, pSkyMat, plaqueSky);
    }

    const shadeMesh = batch(shadePlane, shade, shadows);
    if (shadeMesh) shadeMesh.renderOrder = -1;

    // Dynamic category feature screens (Karaoke lyrics, Bakery menu, Jewelry showcase, etc.)
    const featureScreens = [];
    for (let i = 0; i < rawScreens.length; i++) {
      const entry = createFeatureScreen(rawScreens[i].sc, rawScreens[i].baseY, brand);
      group.add(entry.mesh);
      featureScreens.push(entry);
    }

    // Live pulsing disco orbs + additive stage beams (Karaoke / Arcade / Party rooms)
    let disco = null;
    if (discoLights.length) {
      const orbMat = new T.MeshBasicMaterial({ color: 0xffffff, toneMapped: false });
      const beamMat = new T.MeshBasicMaterial({
        color: 0xffffff,
        transparent: true,
        opacity: 0.10,
        blending: T.AdditiveBlending,
        depthWrite: false,
        side: T.DoubleSide,
        toneMapped: false,
      });
      dynamicMats.push(orbMat, beamMat);
      const orbs = new T.InstancedMesh(shapes.orb, orbMat, discoLights.length);
      const beams = new T.InstancedMesh(discoBeamGeo, beamMat, discoLights.length);
      for (let i = 0; i < discoLights.length; i++) {
        const dl = discoLights[i];
        matrix.makeScale(0.36, 0.36, 0.36).setPosition(dl.x, dl.y, dl.z);
        orbs.setMatrixAt(i, matrix);
        orbs.setColorAt(i, color.setHex(dl.color));

        const tiltX = ((i % 2) ? 0.22 : -0.22);
        const tiltZ = ((i % 3) - 1) * 0.18;
        matrix
          .makeRotationFromEuler(euler.set(tiltX, i * 0.9, tiltZ, 'YXZ'))
          .scale(scale.set(0.95, 2.4, 0.95))
          .setPosition(dl.x, dl.y - 1.25, dl.z);
        beams.setMatrixAt(i, matrix);
        beams.setColorAt(i, color.setHex(dl.color));
      }
      orbs.instanceMatrix.needsUpdate = true;
      beams.instanceMatrix.needsUpdate = true;
      if (orbs.instanceColor) orbs.instanceColor.needsUpdate = true;
      if (beams.instanceColor) beams.instanceColor.needsUpdate = true;
      group.add(orbs);
      group.add(beams);
      disco = { lights: discoLights, orbs, beams, orbMat, beamMat, phase: 0 };
    }

    const origin = new T.Vector3(city.x + t.x, floorY, city.z + t.z);
    t.room = {
      group, meshes, walls, overhead, dynamicMats,
      featureScreens, stations, discoLights, disco, partyBoostT: 0,
      lift, liftGate, carRoof, origin,
      stairStart, stairEnd,
      floors, sky, brand,
    };
    for (const door of t.doors) syncDoor(t, door);
    root.add(group);
    active.add(t);
    setDetailed(t, true);
  }

  function syncDoor(t, door) {
    const p = door.progress;
    door.gap = 2.04 * p * p * (3 - 2 * p);
    for (const { style, i, s, x } of door.moving) {
      const mesh = t.room.meshes[style];
      if (mesh) mesh.instanceMatrix.array[16 * i + 12] = s * (x + door.gap);
    }
    for (const k of ['matte', 'metal', 'window', 'glow']) {
      if (t.room.meshes[k]) t.room.meshes[k].instanceMatrix.needsUpdate = true;
    }
  }

  function unload(t) {
    if (!t.room) return;
    streamMiddle(t, null);
    root.remove(t.room.group);
    for (const mesh of t.room.group.children) mesh.dispose?.();
    t.room.group.clear();
    if (t.room.featureScreens) {
      for (const sc of t.room.featureScreens) {
        sc.tex?.dispose?.();
        sc.mat?.dispose?.();
      }
      t.room.featureScreens.length = 0;
    }
    for (const mat of t.room.dynamicMats) {
      mat.map?.dispose?.();
      mat.dispose?.();
    }
    t.room.dynamicMats.length = 0;
    t.room.disco = null;
    for (const door of t.doors) {
      door.moving = door.track = null;
      door.progress = Number(door.open);
    }
    t.room = null;
    active.delete(t);
    setDetailed(t, false);
  }

  // Exactly one building per 64 m block. A small hysteresis band avoids thrashing
  // when the player stops near the edge of the high-detail radius.
  const radius = quality > 1 ? 82 : 68;
  let lastX = Infinity, lastZ = Infinity;

  function update(dt, x, z, night, playerPos) {
    materials.glow.color.setScalar(1.15 + night * 0.8);
    if (Math.abs(lastX - x) + Math.abs(lastZ - z) > 5) {
      lastX = x;
      lastZ = z;
      for (const t of [...active]) if (Math.hypot(t.x - x, t.z - z) > radius + 16) unload(t);
      if (Math.hypot(x, z) < city.r + radius) {
        for (const t of towers) {
          if (!t.room && Math.hypot(t.x - x, t.z - z) < radius) build(t);
        }
      }
    }
    for (const t of active) {
      const room = t.room;
      const { lift, meshes, origin, carRoof, disco } = room;
      if (room.partyBoostT > 0) {
        room.partyBoostT = Math.max(0, room.partyBoostT - dt);
      }
      if (disco && disco.lights.length) {
        const boosted = room.partyBoostT > 0;
        const speed = boosted ? 4.4 : 1.2;
        disco.phase += dt * speed;
        const pulse = 0.72 + 0.28 * Math.sin(disco.phase * 2.6);
        disco.beamMat.opacity = (boosted ? 0.17 : 0.10) * pulse;
        disco.orbMat.color.setScalar(boosted ? (1.35 + 0.35 * pulse) : (0.95 + 0.2 * pulse));
        const list = disco.lights;
        for (let i = 0; i < list.length; i++) {
          const dl = list[i];
          const hue = ((disco.phase * (boosted ? 0.18 : 0.08) + i * 0.21) % 1 + 1) % 1;
          discoColor.setHSL(hue, boosted ? 0.96 : 0.78, boosted ? 0.62 : 0.54);
          disco.orbs.setColorAt(i, discoColor);
          disco.beams.setColorAt(i, discoColor);
          const swayX = Math.sin(disco.phase * 1.3 + i * 1.7) * (boosted ? 0.38 : 0.2);
          const swayZ = Math.cos(disco.phase * 1.1 + i * 2.1) * (boosted ? 0.38 : 0.2);
          matrix
            .makeRotationFromEuler(euler.set(swayX, disco.phase * 0.7 + i, swayZ, 'YXZ'))
            .scale(scale.set(boosted ? 1.18 : 0.95, 2.45, boosted ? 1.18 : 0.95))
            .setPosition(dl.x, dl.y - 1.25, dl.z);
          disco.beams.setMatrixAt(i, matrix);
        }
        if (disco.orbs.instanceColor) disco.orbs.instanceColor.needsUpdate = true;
        if (disco.beams.instanceColor) disco.beams.instanceColor.needsUpdate = true;
        disco.beams.instanceMatrix.needsUpdate = true;
      }
      if (lift && lift.busy && playerPos) {
        const passenger = lift.riding;
        lift.update(dt, meshes, playerPos, origin);
        if (carRoof) {
          carRoof.min.y = lift.y + 2.95;
          carRoof.max.y = lift.y + 3.18;
        }
        if (!lift.busy && Math.hypot(playerPos.x - origin.x - 5, playerPos.z - origin.z) < 6) {
          onArrival?.(lift.destination, passenger);
        }
      }
      if (room.floors > 3 && playerPos) {
        const dx = x - t.x, dz = z - t.z;
        const inCabin = lift.contains(dx, dz) && Math.abs(playerPos.y - floorY - lift.y) < 0.65;
        const riding = lift.riding && inCabin;
        const level = riding ? t._spec.levels[lift.destination - 1] : upperLevel(t._spec, playerPos.y - floorY);
        streamMiddle(t, inCabin || inSkyBounds(level, dx, dz) ? level : null);
      }
    }
    for (const t of active) for (const door of t.doors) {
      if (door.progress === Number(door.open)) continue;
      if (!door.open && occupied(door, city.x + x, city.z + z)) door.open = true;
      door.progress = Math.max(0, Math.min(1, door.progress + (door.open ? 1 : -1) * dt / 0.48));
      syncDoor(t, door);
    }
  }

  function lotAt(x, z) {
    return lots.get(key(x - city.x, z - city.z));
  }

  function inSkyBounds(sky, dx, dz) {
    return !!sky && dx >= sky.xMin && dx <= sky.xMax && dz >= sky.zMin && dz <= sky.zMax;
  }

  function floorAt(x, z, feet = floorY) {
    const t = lotAt(x, z);
    if (!t) return;
    const dx = x - city.x - t.x, dz = z - city.z - t.z;
    if (Math.abs(dx) > t.pw / 2 || Math.abs(dz) > t.pd / 2) return;
    const spec = t._spec;
    const lift = t.room?.lift;
    if (lift?.contains(dx, dz)) return floorY + lift.y;
    if (spec.floors === 1) return floorY;
    const relFeet = feet - floorY;
    const level = upperLevel(spec, relFeet);
    if (inSkyBounds(level, dx, dz)) return floorY + level.y;
    const stairs = stairFloor(dx, dz);
    if (stairs != null && relFeet < CEILING_2F) return floorY + stairs;
    return floorY + (relFeet >= RISE - 0.65 ? RISE : 0);
  }

  function isIndoor(pos) {
    if (!pos) return false;
    const t = lotAt(pos.x, pos.z);
    if (!t) return false;
    const dx = pos.x - city.x - t.x, dz = pos.z - city.z - t.z;
    if (Math.abs(dx) > t.pw / 2 || Math.abs(dz) > t.pd / 2) return false;
    const spec = t._spec;
    const relY = pos.y - floorY;
    if (relY < -0.5) return false;
    if (spec.floors === 1) return relY < CEILING_1F;
    if (relY < CEILING_2F) return true;
    const lift = t.room?.lift;
    if (lift && relY <= lift.shaftTop + 0.15 && lift.contains(dx, dz)) return true;
    const level = upperLevel(spec, relY);
    return inSkyBounds(level, dx, dz) && relY < level.ceiling + 0.15;
  }

  function shopAt(posOrX, wz, wy) {
    const pos = typeof posOrX === 'number'
      ? { x: posOrX, y: wy ?? floorY, z: wz }
      : posOrX;
    if (!pos || !isIndoor(pos)) return null;
    const t = lotAt(pos.x, pos.z);
    if (!t) return null;
    const spec = t._spec;
    const { brand, floors } = spec;
    const { lift, origin } = t.room || {};
    if (lift && origin && lift.contains(pos.x - origin.x, pos.z - origin.z)) {
      if (lift.busy && lift.passingFloor !== lift.destination) {
        const arrow = lift.passingFloor < lift.destination ? '↑' : '↓';
        return `Elevator · ${lift.passingFloor} ${arrow} ${lift.destination}/${floors} · ${brand.name}`;
      }
      if (lift.busy) return `Elevator · Floor ${lift.destination}/${floors} · ${brand.name}`;
      return `Elevator · Floor ${lift.currentFloor}/${floors} · ${brand.name}`;
    }
    const relY = pos.y - floorY;
    const curFloor = upperLevel(spec, relY)?.floor ?? (floors >= 2 && relY >= RISE - 0.65 ? 2 : 1);
    return `Floor ${curFloor}/${floors} · ${brand.name}`;
  }

  function inLift(pos) {
    if (!pos) return false;
    const room = lotAt(pos.x, pos.z)?.room;
    if (!room?.lift) return false;
    const relY = pos.y - floorY;
    return relY >= -0.5 && relY < room.lift.shaftTop + 0.15 &&
      room.lift.contains(pos.x - room.origin.x, pos.z - room.origin.z);
  }

  function roomOrigin(pos) {
    if (!isIndoor(pos)) return;
    const t = lotAt(pos.x, pos.z);
    if (!t || t._spec.floors < 2) return;
    return t.room?.origin;
  }

  // A checkpoint never depends on a particular cabin position or a saved animation.
  function checkpoint(pos) {
    if (!isIndoor(pos)) return;
    const t = lotAt(pos.x, pos.z);
    const spec = t._spec;
    const relY = pos.y - floorY;
    if (inLift(pos)) {
      const { origin, lift } = t.room;
      return { x: origin.x + 2.7, z: origin.z, storey: lift.destination };
    }
    const storey = upperLevel(spec, relY)?.floor ?? (spec.floors >= 2 && relY >= RISE / 2 ? 2 : 1);
    return { x: pos.x, z: pos.z, storey };
  }

  function restoreFloor(x, z, storey) {
    const t = lotAt(x, z);
    if (!t) return;
    const dx = x - city.x - t.x, dz = z - city.z - t.z;
    if (Math.abs(dx) > t.pw / 2 || Math.abs(dz) > t.pd / 2) return;
    if (!t.room) {
      build(t);
      lastX = lastZ = Infinity;
    }
    const spec = t._spec;
    const floor = Number.isInteger(storey) ? Math.max(1, Math.min(spec.floors, storey)) : 1;
    const level = spec.levels[floor - 1];
    streamMiddle(t, level);
    const { lift, meshes, carRoof } = t.room;
    if (lift && (floor >= 3 || lift.contains(dx, dz) || lift.busy)) {
      lift.snapToFloor(floor, meshes);
      carRoof.min.y = lift.y + 2.95;
      carRoof.max.y = lift.y + 3.18;
    }
    return floorAt(x, z, floorY + floorElevation(floor));
  }

  function occupied(door, x, z) {
    return Math.abs(x - door.x) < 2.45 && Math.abs(z - door.z) < 0.55;
  }

  function nearby(pos) {
    if (Math.abs(pos.y - floorY) > 0.7) return;
    const t = lotAt(pos.x, pos.z);
    if (!t?.room) return;
    for (const door of t.doors) {
      const dx = Math.max(0, Math.abs(pos.x - door.x) - 1.7);
      if (dx < 1.15 && Math.hypot(dx, pos.z - door.z) <= 3.1 &&
          !(door.open && occupied(door, pos.x, pos.z))) return door;
    }
  }

  function nearbyStation(pos, maxDist) {
    if (!pos || !isIndoor(pos)) return null;
    const room = lotAt(pos.x, pos.z)?.room;
    if (!room?.stations?.length) return null;
    const lx = pos.x - room.origin.x;
    const ly = pos.y - floorY;
    const lz = pos.z - room.origin.z;
    let best = null, bestD = maxDist;
    for (let i = 0; i < room.stations.length; i++) {
      const st = room.stations[i];
      if (Math.abs(ly - st.y) > 1.8) continue;
      const dist = Math.hypot(lx - st.x, lz - st.z);
      // Require a close approach so a sofa cannot steal a nearby shop prompt.
      if (st.rest && dist > (st.rest.kind === 'seat' ? 1.45 : 1.85)) continue;
      if (dist <= bestD) {
        bestD = dist;
        best = { room, st };
      }
    }
    return best;
  }

  function liftPanelAt(pos) {
    const room = lotAt(pos.x, pos.z)?.room;
    if (!room?.lift?.open || room.floors < 3 || !inLift(pos) ||
        pos.x - room.origin.x < 5 || Math.abs(pos.y - floorY - room.lift.y) > 0.65) return null;
    return { name: room.brand.name, current: room.lift.currentFloor, stops: room.lift.stops };
  }

  function interact(pos, player, destination, onRest) {
    const room = lotAt(pos.x, pos.z)?.room;
    if (room?.lift?.interact(pos.x - room.origin.x, pos.y - floorY, pos.z - room.origin.z, destination)) return true;
    if (destination != null) return false;
    const door = nearby(pos);
    if (door) {
      door.open = !door.open;
      return true;
    }
    const hit = nearbyStation(pos, 2.8);
    if (!hit) return false;
    const { room: stRoom, st } = hit;
    if (st.rest && onRest) {
      const target = st.rest;
      const accepted = onRest({
        kind: target.kind, yaw: target.yaw,
        x: stRoom.origin.x + target.x, y: floorY + st.y + target.height,
        z: stRoom.origin.z + target.z,
      });
      if (!accepted) return true;
    }
    if (st.heal > 0 && player && Number.isFinite(player.hp) && Number.isFinite(player.maxHp)) {
      player.hp = Math.min(player.maxHp, player.hp + st.heal);
    }
    if (st.screenRole && stRoom.featureScreens?.length) {
      for (let i = 0; i < stRoom.featureScreens.length; i++) {
        const sc = stRoom.featureScreens[i];
        if (sc.role !== st.screenRole || Math.abs(sc.y - st.y) > 3.55) continue;
        sc.variant = (sc.variant + 1) % 5;
        paintShopFeatureCanvas(sc.canvas, stRoom.brand, sc.role, sc.variant);
        if (sc.tex) sc.tex.needsUpdate = true;
      }
    }
    if (st.discoBoost) {
      stRoom.partyBoostT = 10.0;
    }
    return st.toast || true;
  }

  function getInteractPrompt(pos) {
    const room = lotAt(pos.x, pos.z)?.room;
    const ride = room?.lift?.prompt(pos.x - room.origin.x, pos.y - floorY, pos.z - room.origin.z);
    if (ride) return ride;
    const door = nearby(pos);
    if (door) {
      const floorTag = door.floors > 1 ? ` (${door.floors} floors)` : ' (1 floor)';
      return (door.open ? 'Close Door' : 'Open Door') + ' · ' + door.name + floorTag;
    }
    const hit = nearbyStation(pos, 2.6);
    return hit ? (hit.st.prompt || null) : null;
  }

  const local = new T.Vector3();
  const PLAYER_CAP_H = 1.8;
  function collide(pos, rad = 0.45) {
    if (!pos || !Number.isFinite(pos.x) || !Number.isFinite(pos.z)) return;
    const r = Number.isFinite(rad) && rad > 0 ? rad : 0.45;
    const py = Number.isFinite(pos.y) ? pos.y : floorY;
    const relY = py - floorY;

    for (let pass = 0; pass < 2; pass++) {
      let moved = false;
      const bx = Math.floor((pos.x - city.x) / pitch);
      const bz = Math.floor((pos.z - city.z) / pitch);
      for (let di = -1; di <= 1; di++) {
        for (let dj = -1; dj <= 1; dj++) {
          const t = lots.get((bx + di) * 128 + (bz + dj));
          if (!t?.room) continue;
          // Preserve rooftop flight clearance strictly above tower roof
          if (relY > t._spec.h - FLOOR + 0.05) continue;
          const lx0 = pos.x - city.x - t.x;
          const lz0 = pos.z - city.z - t.z;
          if (Math.abs(lx0) > t.pw / 2 + r + 1.2 || Math.abs(lz0) > t.pd / 2 + r + 1.2) continue;

          local.set(lx0, relY, lz0);
          const { walls, lift, liftGate, stairStart, stairEnd } = t.room;
          const level = upperLevel(t._spec, local.y);
          const insideLevel = inSkyBounds(level, local.x, local.z);
          const rawUnderfoot = floorAt(pos.x, pos.z, py);
          const underfoot = rawUnderfoot != null ? rawUnderfoot - floorY : local.y;

          for (let i = 0; i < walls.length; i++) {
            const wall = walls[i];
            // Treat railings as continuous guards even when jumping near the stairwell.
            const feet = i >= stairStart && i < stairEnd ? Math.min(local.y, underfoot) : local.y;
            if (local.y + PLAYER_CAP_H > wall.min.y && feet < wall.max.y) pushOut(local, r, wall);
          }
          if (lift && liftGate && local.y + PLAYER_CAP_H > liftGate.min.y && local.y < liftGate.max.y) {
            if (lift.riding || Math.abs(local.y - lift.y) > 0.55 || Math.abs(local.z) + r > lift.gap) {
              pushOut(local, r, liftGate);
            }
          }
          // A planter or cabinet close to a window can push the player back through
          // the glass after the wall pass. Keep the landing opening clear.
          if (insideLevel && local.y < level.ceiling + 0.15) {
            local.z = Math.max(level.zMin + r, Math.min(level.zMax - r, local.z));
            local.x = Math.max(level.xMin + r, local.x);
            if (level.wrapLift || Math.abs(local.z) + r > 1.25) local.x = Math.min(level.xMax - r, local.x);
          }
          for (const door of t.doors) {
            if (door.track && local.y + PLAYER_CAP_H > door.track.min.y && local.y < door.track.max.y) {
              if (Math.abs(local.x) + r > door.gap) {
                pushOut(local, r, door.track);
              }
            }
          }
          if (Math.abs(local.x - lx0) > 1e-6 || Math.abs(local.z - lz0) > 1e-6) {
            pos.x = local.x + t.x + city.x;
            pos.z = local.z + t.z + city.z;
            moved = true;
          }
        }
      }
      if (!moved) break;
    }
  }

  const ray = new T.Ray(), hit = new T.Vector3();
  let arm = Infinity;
  function constrainCamera(eye, focus, dt) {
    if (!active.size) { arm = Infinity; return; }
    const length = eye.distanceTo(focus);
    if (length < 0.01) return;
    ray.direction.subVectors(eye, focus).normalize();
    let limit = length;
    for (const t of active) {
      ray.origin.set(focus.x - city.x - t.x, focus.y - floorY, focus.z - city.z - t.z);
      if (Math.abs(ray.origin.x) > t.pw / 2 + limit || Math.abs(ray.origin.z) > t.pd / 2 + limit) continue;
      for (const wall of t.room.walls) {
        if (ray.intersectBox(wall, hit)) limit = Math.min(limit, hit.distanceTo(ray.origin) - 0.22);
      }
      for (const slab of t.room.overhead) {
        if (ray.intersectBox(slab, hit)) limit = Math.min(limit, hit.distanceTo(ray.origin) - 0.22);
      }
      const { lift, liftGate } = t.room;
      if (lift && liftGate && ray.intersectBox(liftGate, hit) &&
          (hit.y < lift.y || hit.y > lift.y + 2.92 || Math.abs(hit.z) + 0.16 > lift.gap)) {
        limit = Math.min(limit, hit.distanceTo(ray.origin) - 0.22);
      }
      for (const door of t.doors) {
        if (door.track && ray.intersectBox(door.track, hit) && Math.abs(hit.x) + 0.16 > door.gap) {
          limit = Math.min(limit, hit.distanceTo(ray.origin) - 0.22);
        }
      }
    }
    arm = Math.max(0.18, Math.min(limit, arm + 14 * dt));
    if (arm < length) eye.copy(focus).addScaledVector(ray.direction, arm);
  }

  function dispose() {
    for (const t of [...active]) unload(t);
    cube.dispose();
    discoBeamGeo.dispose();
    for (const g of Object.values(shapes)) g.dispose();
    noise.dispose();
    planting.dispose();
    panel.dispose();
    shadePlane.dispose();
    for (const m of [...Object.values(materials), shade, prints.material]) {
      m.map?.dispose?.();
      m.dispose?.();
    }
  }

  return {
    update, dispose, entrances, floorAt, isIndoor, shopAt, inLift, roomOrigin, lotAt,
    checkpoint, restoreFloor, interact, liftPanelAt, getInteractPrompt, collide, constrainCamera,
  };
}
