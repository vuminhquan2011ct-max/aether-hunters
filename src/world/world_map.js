import * as THREE from 'three';
import { WORLD_GLB_NPC_ROSTER } from './world_glb_npcs.js';

/* ============================================================================
 * AETHER HUNTERS — Expanded 6-Biome Open World (1,200m+ Realm),
 * 5 Monumental Carved Boss Colosseum Arenas, 8 Fast-Travel Aether Waypoints,
 * Distance-Culled Static-Batched Biome Landmarks & Interactive World Map (M)
 * + Aether Metropolis: walled island glass district in the
 *   Azure Lagoon, fast-travel shrine, causeway to Starlight Port City.
 * ============================================================================ */

export const WATER_Y = -1.2;
const WORLD_SEED = 1337;
const MAP_WORLD_HALF = 720; // Covers [-720..+720] = 1,440m x 1,440m realm

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const lerp = (a, b, t) => a + (b - a) * t;
const smooth = (t) => t * t * (3 - 2 * t);
const smoothstep = (e0, e1, x) => {
  const t = clamp((x - e0) / (e1 - e0 || 1), 0, 1);
  return t * t * (3 - 2 * t);
};

/* ============================================================================
 * 1. DETERMINISTIC NOISE & ORIGINAL VILLAGE TERRAIN (100% COMPATIBLE r <= 160m)
 * ============================================================================ */

function hash2(ix, iz) {
  let h = Math.imul(ix, 374761393) ^ Math.imul(iz, 668265263) ^ WORLD_SEED;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

function vnoise(x, z) {
  const ix = Math.floor(x);
  const iz = Math.floor(z);
  const fx = smooth(x - ix);
  const fz = smooth(z - iz);
  return lerp(
    lerp(hash2(ix, iz), hash2(ix + 1, iz), fx),
    lerp(hash2(ix, iz + 1), hash2(ix + 1, iz + 1), fx),
    fz
  );
}

function fbm(x, z, octaves) {
  let s = 0;
  let a = 0.5;
  let f = 1;
  for (let i = 0; i < octaves; i++) {
    s += vnoise(x * f, z * f) * a;
    f *= 2;
    a *= 0.5;
  }
  return s;
}

function ridgedFbm(x, z, octaves) {
  let s = 0;
  let a = 0.5;
  let f = 1;
  let w = 1;
  for (let i = 0; i < octaves; i++) {
    let n = 1 - Math.abs(vnoise(x * f, z * f) * 2 - 1);
    n = n * n * w;
    w = clamp(n * 1.4, 0.25, 1.0);
    s += n * a;
    f *= 2.05;
    a *= 0.5;
  }
  return s;
}

function originalHeightAt(x, z) {
  const hills = (fbm(x * 0.006, z * 0.006, 4) - 0.46) * 38;
  const m = Math.max(0, fbm(x * 0.0028 + 40, z * 0.0028 - 17, 3) - 0.5) * 2;
  const h = hills + m * m * 110;
  const flat = smooth(clamp(Math.hypot(x, z) / 50, 0, 1));
  return lerp(1.5, h, flat);
}

/* ============================================================================
 * 2. BIOMES, BOSS_ARENAS & WAYPOINTS DEFINITIONS
 * ============================================================================ */

export const BIOMES = [
  {
    id: 0,
    key: 'sakura',
    name: 'SAKURA BLOSSOM VALE',
    shortName: 'Sakura Vale',
    subtitle: 'Starting Village & Blossom Meadows',
    color: '#ffa4cc',
    hex: 0xffa4cc,
    mapColor: '#6fb85e',
    mapAccent: '#f8bdd6',
    fogHex: 0xd6eeff,
    skyTintHex: 0x8cd2ff,
    ambientHex: 0xfff3e8,
    fogBlend: 0.0,
    danger: 1,
    stars: '★☆☆☆☆',
    recommendedLvl: 'Lv 1–5',
    desc: 'Peaceful sakura meadows surrounding Sakura Village and the Starting Sanctuary.',
  },
  {
    id: 1,
    key: 'shadow_forest',
    name: 'ANCIENT SHADOW WOODS',
    shortName: 'Shadow Woods',
    subtitle: 'Twilight Ancient Trees & Darkblade Kurogane',
    color: '#b48cff',
    hex: 0xb48cff,
    mapColor: '#2d5e66',
    mapAccent: '#9872e8',
    fogHex: 0x52528e,
    skyTintHex: 0x625da8,
    ambientHex: 0xa494e2,
    fogBlend: 0.30,
    danger: 2,
    stars: '★★★☆☆',
    recommendedLvl: 'Lv 6–12',
    desc: 'Mystic twilight woods where Darkblade Kurogane dwells in seclusion.',
  },
  {
    id: 2,
    key: 'azure_lagoon',
    name: 'AZURE LAGOON & CORAL ISLES',
    shortName: 'Azure Lagoon',
    subtitle: 'Coral Bay & Abyssal Sovereign Sea King',
    color: '#52efff',
    hex: 0x52efff,
    mapColor: '#2aaec8',
    mapAccent: '#f6e4b4',
    fogHex: 0xb6effa,
    skyTintHex: 0x6ad6ff,
    ambientHex: 0xc4f4ff,
    fogBlend: 0.22,
    danger: 3,
    stars: '★★★☆☆',
    recommendedLvl: 'Lv 8–14',
    desc: 'Coral archipelagos, white sand beaches, and sparkling turquoise lagoons for swimming.',
  },
  {
    id: 3,
    key: 'starstone_peaks',
    name: 'STARSTONE PEAKS',
    shortName: 'Starstone Peaks',
    subtitle: 'Snowy Highlands & Ancient Colossus Solaris Titan',
    color: '#ffd97d',
    hex: 0xffd97d,
    mapColor: '#8ea2c2',
    mapAccent: '#f4f8ff',
    fogHex: 0xd8e8fc,
    skyTintHex: 0x9cc6ff,
    ambientHex: 0xfff2d6,
    fogBlend: 0.26,
    danger: 4,
    stars: '★★★★☆',
    recommendedLvl: 'Lv 12–18',
    desc: 'Soaring snow-capped peaks crowned with primeval golden starstone monoliths.',
  },
  {
    id: 4,
    key: 'obsidian_caldera',
    name: 'OBSIDIAN VOLCANIC CALDERA',
    shortName: 'Volcanic Caldera',
    subtitle: 'Volcanic Crater & Dragon Nemesis',
    color: '#ff7043',
    hex: 0xff7043,
    mapColor: '#482832',
    mapAccent: '#ff6e30',
    fogHex: 0x6c3534,
    skyTintHex: 0x8e3f32,
    ambientHex: 0xff925e,
    fogBlend: 0.36,
    danger: 5,
    stars: '★★★★★',
    recommendedLvl: 'Lv 16–22',
    desc: 'Blazing obsidian caldera crisscrossed by glowing crimson magma veins.',
  },
  {
    id: 5,
    key: 'abyssal_citadel',
    name: 'ABYSSAL CELESTIAL CITADEL',
    shortName: 'Abyssal Citadel',
    subtitle: 'Abyssal Stronghold & Elder Dragon Aetherion',
    color: '#da7cff',
    hex: 0xda7cff,
    mapColor: '#2e2256',
    mapAccent: '#c872ff',
    fogHex: 0x3a2a68,
    skyTintHex: 0x4d348c,
    ambientHex: 0xc28cff,
    fogBlend: 0.38,
    danger: 6,
    stars: '★★★★★★★',
    recommendedLvl: 'Lv 20+',
    desc: 'Floating runic abyssal plateau ruled by the Abyssal Devourer Aetherion.',
  },
];

export const BOSS_ARENAS = [
  {
    id: 'kurogane',
    bossId: 'kurogane',
    name: 'Shadow Woods Arena',
    bossName: 'Darkblade · Kurogane',
    biome: 1,
    x: -60,
    z: -290,
    radius: 22,
    floorY: 8.5,
    color: 0xa864ff,
    hexStr: '#a864ff',
    stars: '★★★★★',
    waypointId: 'wp_shadow',
  },
  {
    id: 'leviathan',
    bossId: 'leviathan',
    name: 'Azure Lagoon Sanctum',
    bossName: 'Abyssal Sovereign · Sea King',
    biome: 2,
    x: 245,
    z: 185,
    radius: 22,
    floorY: -0.85,
    color: 0x3ce8ff,
    hexStr: '#3ce8ff',
    stars: '★★★★★',
    waypointId: 'wp_lagoon',
  },
  {
    id: 'titan',
    bossId: 'titan',
    name: 'Starstone Peaks Arena',
    bossName: 'Ancient Colossus · Solaris Titan',
    biome: 3,
    x: 360,
    z: -340,
    radius: 22,
    floorY: 28.0,
    color: 0xffd76a,
    hexStr: '#ffd76a',
    stars: '★★★★★+',
    waypointId: 'wp_peaks',
  },
  {
    id: 'ignis',
    bossId: 'ignis',
    name: 'Obsidian Caldera Arena',
    bossName: 'Infernal Wyrm · Dragon Nemesis',
    biome: 4,
    x: -360,
    z: 320,
    radius: 22,
    floorY: 14.0,
    color: 0xff5a28,
    hexStr: '#ff5a28',
    stars: '★★★★★★',
    waypointId: 'wp_volcano',
  },
  {
    id: 'aetherion',
    bossId: 'aetherion',
    name: 'Abyssal Citadel Keep',
    bossName: 'Abyssal Devourer · Aetherion',
    biome: 5,
    x: -480,
    z: -540,
    radius: 22,
    floorY: 36.0,
    color: 0xd868ff,
    hexStr: '#d868ff',
    stars: '★★★★★★★',
    waypointId: 'wp_citadel',
  },
];

// Starlight Port City: raised coastal plateau in the Azure Lagoon
export const PORT_CITY = { x: 52, z: 290, r: 58, y: 1.2, roadFrom: [30, 150], roadTo: [50, 234] };

// Aether Metropolis: walled island district in the Azure Lagoon,
// linked to the Starlight Port west quay by a raised causeway. Stays inside biome 2
// (Azure Lagoon) so no biome-weight / zone-index rebalancing is needed.
export const METROPOLIS = {
  id: 'aether_metro',
  name: 'AETHER METROPOLIS',
  x: -1098,
  z: 290,
  r: 1000,
  y: 2.0,
  gate: { x: -98, z: 290 },
  roadFrom: [-8, 296],
  roadTo: [-98, 290],
  roadStartY: 1.2,
  plazaR: 90,
  aveHalfW: 12,
  blvdHalfW: 12,
};

export const WAYPOINTS = [
  {
    id: 'wp_village',
    name: 'Sakura Blossom Village',
    shortName: 'Sakura Village',
    biome: 0,
    x: 8.6,
    z: -8.2,
    spawnX: 5.2,
    spawnZ: -6.2,
    padY: null,
    color: 0xff9ec7,
    hexStr: '#ff9ec7',
    bossId: null,
  },
  {
    id: 'wp_shadow',
    name: 'Shadow Woods Gate',
    shortName: 'Shadow Woods',
    biome: 1,
    x: -60,
    z: -246,
    spawnX: -60,
    spawnZ: -249.6,
    padY: 7.4,
    color: 0xa864ff,
    hexStr: '#a864ff',
    bossId: 'kurogane',
  },
  {
    id: 'wp_lagoon',
    name: 'Azure Lagoon Shore',
    shortName: 'Azure Lagoon',
    biome: 2,
    x: 208,
    z: 157,
    // Stand just off the gate's centreline so its crystal doesn't obscure
    // the player when the camera pulls back to frame the giant.
    spawnX: 215,
    spawnZ: 161,
    padY: 1.25,
    color: 0x3ce8ff,
    hexStr: '#3ce8ff',
    bossId: 'leviathan',
  },
  {
    id: 'wp_peaks',
    name: 'Starstone Peaks Outpost',
    shortName: 'Starstone Peaks',
    biome: 3,
    x: 328,
    z: -308,
    spawnX: 330.6,
    spawnZ: -310.6,
    padY: 25.5,
    color: 0xffd76a,
    hexStr: '#ffd76a',
    bossId: 'titan',
  },
  {
    id: 'wp_volcano',
    name: 'Obsidian Caldera Overlook',
    shortName: 'Volcanic Caldera',
    biome: 4,
    x: -328,
    z: 288,
    // The wide boss camera should look through the gate, not its crystal.
    spawnX: -338,
    spawnZ: 298,
    padY: 16.5,
    color: 0xff5a28,
    hexStr: '#ff5a28',
    bossId: 'ignis',
  },
  {
    id: 'wp_port',
    name: 'Starlight Port City',
    shortName: 'Starlight Port',
    biome: 2,
    x: 52,
    z: 278,
    spawnX: 52,
    spawnZ: 272,
    padY: 1.2,
    color: 0x6fd8ff,
    hexStr: '#6fd8ff',
    bossId: null,
  },
  {
    id: 'wp_metro',
    name: 'Aether Metropolis Gate',
    shortName: 'Aether Metro',
    biome: 2,
    x: -106,
    z: 290,
    spawnX: -103,
    spawnZ: 290,
    padY: 2.0,
    color: 0x86f7ff,
    hexStr: '#86f7ff',
    bossId: null,
  },
  {
    id: 'wp_citadel',
    name: 'Abyssal Citadel Steps',
    shortName: 'Abyssal Citadel',
    biome: 5,
    x: -450,
    z: -506,
    spawnX: -452.4,
    spawnZ: -508.8,
    padY: 31.5,
    color: 0xd868ff,
    hexStr: '#d868ff',
    bossId: 'aetherion',
  },
];

/* ============================================================================
 * 3. SMOOTH 6-BIOME WEIGHTS, ZONE CLASSIFICATION, HEIGHT & VERTEX COLORS
 * ============================================================================ */

const _wBuf = new Float32Array(6);

function computeBiomeWeights(x, z, out) {
  const r = Math.hypot(x, z);
  if (r <= 162) {
    out[0] = 1;
    out[1] = out[2] = out[3] = out[4] = out[5] = 0;
    return r;
  }

  const invR = 1 / r;
  const ux = x * invR;
  const uz = z * invR;

  const wob = (vnoise(x * 0.0042 + 11.3, z * 0.0042 - 7.1) - 0.5) * 28; // in [-14, +14]
  const rw = r + wob;

  // Inner Sakura Meadow stays 100% pure for all r <= 162m (since rw <= 176), then C1-blends smoothly!
  const w0 = 1 - smoothstep(176, 226, rw);
  const wOut = 1 - w0;

  // Ring transitions: Mid-ring (180..430m), Far-ring (430..680m), Outer Abyssal Rim (>= 680m)
  const tFar = smoothstep(392, 468, rw);
  const tRim = smoothstep(648, 712, rw);

  const wMid = wOut * (1 - tFar) * (1 - tRim);
  const wFar = wOut * tFar * (1 - tRim);

  // Mid-ring sector split: North/NW Shadow Forest (1) vs East/South Azure Lagoon (2)
  const midNoise = (vnoise(x * 0.004 - 3.1, z * 0.004 + 5.7) - 0.5) * 0.24;
  const proj12 = ux * 0.58 + uz * 0.81 + midNoise;
  const tLagoon = smoothstep(-0.2, 0.2, proj12);
  const w1 = wMid * (1 - tLagoon);
  const w2 = wMid * tLagoon;

  // Far-ring 3-way sector split (C-infinity smooth, zero atan2 seam at +-PI)
  const farNoise = (vnoise(x * 0.0036 + 7.2, z * 0.0036 - 4.4) - 0.5) * 0.16;
  // NE Starstone Peaks (Titan at +0.73, -0.69)
  const d3 = ux * 0.8 + uz * -0.6 + farNoise;
  // West & South Volcanic Caldera (Ignis at -0.75, +0.66)
  const d4 = ux * -0.58 + uz * 0.81 + 0.06 - farNoise * 0.6;
  // NW Abyssal Celestial Citadel (Aetherion at -0.66, -0.75)
  const d5 = ux * -0.66 + uz * -0.75 - farNoise * 0.4;

  const k = 5.4;
  const e3 = Math.exp(k * d3);
  const e4 = Math.exp(k * d4);
  const e5 = Math.exp(k * d5);
  const eSum = e3 + e4 + e5 || 1;

  const w3 = wFar * (e3 / eSum);
  const w4 = wFar * (e4 / eSum);
  const w5 = wFar * (e5 / eSum) + wOut * tRim;

  out[0] = w0;
  out[1] = w1;
  out[2] = w2;
  out[3] = w3;
  out[4] = w4;
  out[5] = w5;
  return r;
}

/** Returns the biome index (0..5) for world coordinates (x, z). */
export function expandedZoneAt(x, z) {
  if (!Number.isFinite(x) || !Number.isFinite(z)) return 0;

  // Guarantee exact biome classification around every Boss Arena and outer Waypoint
  for (let i = 0; i < BOSS_ARENAS.length; i++) {
    const a = BOSS_ARENAS[i];
    const dx = x - a.x;
    const dz = z - a.z;
    if (dx * dx + dz * dz <= 58 * 58) return a.biome;
  }

  computeBiomeWeights(x, z, _wBuf);
  let best = 0;
  let bestW = _wBuf[0];
  for (let i = 1; i < 6; i++) {
    if (_wBuf[i] > bestW) {
      bestW = _wBuf[i];
      best = i;
    }
  }
  return best;
}

/** Distance from point (px, pz) to line segment (ax, az)-(bx, bz). */
function distToSegment(px, pz, ax, az, bx, bz) {
  const vx = bx - ax;
  const vz = bz - az;
  const wx = px - ax;
  const wz = pz - az;
  const len2 = vx * vx + vz * vz;
  const t = len2 > 1e-6 ? clamp((wx * vx + wz * vz) / len2, 0, 1) : 0;
  return Math.hypot(px - (ax + vx * t), pz - (az + vz * t));
}

/**
 * Returns true if (wx, wz) lies inside any of the 5 Boss Arena battle floors
 * (including curb margin) or outer Waypoint Shrine pads so trees/rocks never
 * obstruct arena combat or fast-travel landing zones.
 */
export function isInsideArena(wx, wz) {
  if (!Number.isFinite(wx) || !Number.isFinite(wz)) return false;
  for (let i = 0; i < BOSS_ARENAS.length; i++) {
    const a = BOSS_ARENAS[i];
    const dx = wx - a.x;
    const dz = wz - a.z;
    const rr = a.radius + 6.0;
    if (dx * dx + dz * dz <= rr * rr) return true;
    // Reserve the walk from the volcanic waypoint to the gate. Otherwise
    // seeded obsidian boulders can block the spawn and the approach.
    if (a.id === 'ignis' && dx > 0 && dx < 38 && dz < 0 && dz > -38 &&
        distToSegment(wx, wz, a.x, a.z, volcanoGate.x, volcanoGate.z) < 4.6) return true;
  }
  for (let i = 1; i < WAYPOINTS.length; i++) {
    const wp = WAYPOINTS[i];
    const dx = wx - wp.x;
    const dz = wz - wp.z;
    if (dx * dx + dz * dz <= 7.0 * 7.0) return true;
  }
  return false;
}
const volcanoGate = WAYPOINTS.find(wp => wp.id === 'wp_volcano');

/**
 * Returns true inside the walled Aether Metropolis district (plus a 4m margin)
 * so vegetation, rocks and wandering monsters never spawn through the paving.
 */
export function isInsideMetropolis(wx, wz) {
  if (!Number.isFinite(wx) || !Number.isFinite(wz)) return false;
  const dx = wx - METROPOLIS.x;
  const dz = wz - METROPOLIS.z;
  const rr = METROPOLIS.r + 4;
  if (dx * dx + dz * dz > rr * rr) return false;
  // village outskirts and the Ignis caldera stay natural terrain (not paved city)
  if (wx * wx + wz * wz < 205 * 205) return false;
  for (let i = 0; i < BOSS_ARENAS.length; i++) {
    const a = BOSS_ARENAS[i];
    if (Math.hypot(wx - a.x, wz - a.z) < (a.id === 'ignis' ? 120 : 70)) return false;
  }
  return true;
}

/**
 * Expanded 6-biome continuous terrain height.
 * Guarantees 100% exact equality with original heightAt for r <= 160m
 * (Sakura Village, Sanctuary, Pier, Footbridge, Ruins, Arch & Haku's Outpost)
 * and crisp flat Boss Arena fighting floors with smooth 18m ramps!
 */
export function expandedHeightAt(x, z) {
  if (!Number.isFinite(x) || !Number.isFinite(z)) return 1.5;

  const r2 = x * x + z * z;
  // Exact original terrain inside r <= 162m (0.0000m diff across Sakura Village, Bridge, Ruins & Outpost!)
  if (r2 <= 162 * 162) {
    return originalHeightAt(x, z);
  }

  const hOrig = originalHeightAt(x, z);
  computeBiomeWeights(x, z, _wBuf);
  const w0 = _wBuf[0];
  const w1 = _wBuf[1];
  const w2 = _wBuf[2];
  const w3 = _wBuf[3];
  const w4 = _wBuf[4];
  const w5 = _wBuf[5];

  let h = w0 * hOrig;

  // Biome 1: Shadow Forest — lush twilight hills, misty mossy glens (4m..22m)
  if (w1 > 0.001) {
    const f1 = fbm(x * 0.0055 + 3.2, z * 0.0055 - 4.8, 4);
    const r1 = ridgedFbm(x * 0.0042 - 9.1, z * 0.0042 + 2.4, 3);
    const h1 = 5.0 + (f1 - 0.42) * 26.0 + r1 * 8.0;
    h += w1 * h1;
  }

  // Biome 2: Azure Lagoon & Coral Islands — deep turquoise swimmable basins (-4.2m..-1.8m) + coral sand isles
  if (w2 > 0.001) {
    const isleN = fbm(x * 0.0075 + 17.4, z * 0.0075 - 12.6, 4);
    const shoal = smoothstep(0.56, 0.78, isleN);
    const dune = fbm(x * 0.018 - 5.1, z * 0.018 + 8.3, 2);
    const h2 = -4.2 + shoal * (7.8 + dune * 3.4) + (isleN - 0.45) * 2.2;
    h += w2 * h2;
  }

  // Biome 3: Starstone Peaks — soaring alpine granite ridges & snowy plateaus (16m..58m)
  if (w3 > 0.001) {
    const ridge3 = ridgedFbm(x * 0.0038 + 22.1, z * 0.0038 - 14.3, 4);
    const f3 = fbm(x * 0.0062 - 6.7, z * 0.0062 + 19.2, 3);
    const h3 = 14.0 + ridge3 * 44.0 + (f3 - 0.44) * 22.0;
    h += w3 * h3;
  }

  // Biome 4: Obsidian Volcanic Caldera — jagged obsidian ridges + low glowing magma rift valleys (6m..36m)
  if (w4 > 0.001) {
    const crag4 = ridgedFbm(x * 0.0052 - 31.4, z * 0.0052 + 27.8, 4);
    const f4 = fbm(x * 0.007 + 14.5, z * 0.007 - 9.2, 3);
    const rift = smoothstep(0.0, 0.14, Math.abs(vnoise(x * 0.011 + 4.0, z * 0.011 - 6.0) - 0.5));
    const h4 = 7.5 + crag4 * 26.0 * rift + (f4 - 0.45) * 14.0;
    h += w4 * h4;
  }

  // Biome 5: Abyssal Celestial Citadel — monumental stepped twilight highland plateaus (20m..46m)
  if (w5 > 0.001) {
    const f5 = fbm(x * 0.0046 + 41.2, z * 0.0046 + 33.7, 4);
    const raw5 = 20.0 + f5 * 26.0;
    // Soft architectural highland terracing
    const stepH = 6.0;
    const fl = Math.floor(raw5 / stepH) * stepH;
    const fr = (raw5 - fl) / stepH;
    const terraced = fl + smoothstep(0.22, 0.78, fr) * stepH;
    const h5 = lerp(raw5, terraced, 0.55);
    h += w5 * h5;
  }

  // Special scenic geography around Leviathan's Azure Lagoon Sanctum:
  // Deep turquoise swimmable lagoon moat around dais + shallow sandy coral causeway from Waypoint
  {
    const lev = BOSS_ARENAS[1];
    const dl = Math.hypot(x - lev.x, z - lev.z);
    if (dl < 76) {
      const moatW = (1 - smoothstep(46, 76, dl)) * smoothstep(23.5, 31.5, dl);
      h = lerp(h, -3.55, moatW * 0.88);
      // Gentle coral sandbar causeway connecting wp_lagoon (208, 157) to Sanctum edge
      const cDist = distToSegment(x, z, 208, 157, 226, 171);
      if (cDist < 9.5) {
        const cBlend = 1 - smoothstep(3.2, 9.5, cDist);
        const segT = clamp(((x - 208) * 18 + (z - 157) * 14) / (18 * 18 + 14 * 14), 0, 1);
        const causewayY = lerp(1.15, -0.78, smooth(segT));
        h = lerp(h, causewayY, cBlend * 0.92);
      }
    }
  }

  // Dragon Nemesis's Obsidian Caldera (open on NE waypoint entrance)
  {
    const ign = BOSS_ARENAS[3];
    const dx = x - ign.x;
    const dz = z - ign.z;
    const di = Math.hypot(dx, dz);
    if (di > 26 && di < 68) {
      const rimBell = Math.sin(clamp((di - 26) / 42, 0, 1) * Math.PI);
      const entDot = (dx * 0.707 + dz * -0.707) / (di || 1);
      const openGate = 1 - smoothstep(0.62, 0.92, entDot);
      h += rimBell * rimBell * 11.5 * openGate;
    }
  }

  // Starlight Port City plateau (south edge left open as harbor water) + stone causeway from the village
  {
    const pc = PORT_CITY;
    const pdx = x - pc.x;
    const pdz = z - pc.z;
    const pd = Math.hypot(pdx * 0.9, pdz);
    if (pd < pc.r + 26) {
      const w = 1 - smoothstep(pc.r, pc.r + 26, pd);
      const harbor = smoothstep(pc.r * 0.55, pc.r * 0.85, pdz);
      h = lerp(h, pc.y, w * (1 - harbor));
    }
    const rd = distToSegment(x, z, pc.roadFrom[0], pc.roadFrom[1], pc.roadTo[0], pc.roadTo[1]);
    if (rd < 7) {
      const rb = 1 - smoothstep(2.2, 7, rd);
      h = Math.max(h, lerp(h, 0.9, rb));
    }
  }

  // Aether Metropolis plateau + causeway from the west quay of Starlight Port.
  // Circular and flat to r + 2. Village core (r <= 162) and the Ignis caldera keep their own terrain.
  {
    const mc = METROPOLIS;
    const d = Math.hypot(x - mc.x, z - mc.z);
    if (d < mc.r + 18) {
      const ign = BOSS_ARENAS[3];
      const w = (1 - smoothstep(mc.r + 2, mc.r + 18, d))
        * smoothstep(162, 200, Math.hypot(x, z))
        * smoothstep(60, 110, Math.hypot(x - ign.x, z - ign.z));
      h = lerp(h, mc.y, w);
    }
    const rd = distToSegment(x, z, mc.roadFrom[0], mc.roadFrom[1], mc.roadTo[0], mc.roadTo[1]);
    if (rd < 7) {
      const vx = mc.roadTo[0] - mc.roadFrom[0];
      const vz = mc.roadTo[1] - mc.roadFrom[1];
      const t = clamp(((x - mc.roadFrom[0]) * vx + (z - mc.roadFrom[1]) * vz) / (vx * vx + vz * vz), 0, 1);
      const ramp = lerp(mc.roadStartY, mc.y, smoothstep(0.62, 0.95, t));
      const rb = 1 - smoothstep(2.2, 7, rd);
      h = Math.max(h, lerp(h, ramp, rb));
    }
  }

  // Smooth Waypoint Shrine pads (applied BEFORE arena flattening so arenas remain 100.0% dead-flat)
  for (let i = 1; i < WAYPOINTS.length; i++) {
    const wp = WAYPOINTS[i];
    if (wp.padY == null) continue;
    const dx = x - wp.x;
    const dz = z - wp.z;
    const d2 = dx * dx + dz * dz;
    if (d2 < 15.0 * 15.0) {
      const d = Math.sqrt(d2);
      const f = 1 - smoothstep(5.5, 14.5, d);
      h = lerp(h, wp.padY, f);
    }
  }

  // Smooth Boss Colosseum Arena flattening (0.000m variance inside radius + 2.5m, smooth 18m ramp!)
  for (let i = 0; i < BOSS_ARENAS.length; i++) {
    const a = BOSS_ARENAS[i];
    const dx = x - a.x;
    const dz = z - a.z;
    const d2 = dx * dx + dz * dz;
    const outerR = a.radius + 2.5 + 18.0; // 42.5m
    if (d2 < outerR * outerR) {
      const d = Math.sqrt(d2);
      const flatR = a.radius + 2.5; // 24.5m -> entire 22m radius is strictly flat!
      if (d <= flatR) {
        return a.floorY;
      }
      const f = 1 - smoothstep(flatR, outerR, d);
      h = lerp(h, a.floorY, f);
    }
  }

  return h;
}

export function expandedGroundY(x, z) {
  return Math.max(expandedHeightAt(x, z), WATER_Y - 0.4);
}

/* ============================================================================
 * 4. RICH 6-BIOME VERTEX COLORING (ZERO PER-CALL ALLOCATIONS)
 * ============================================================================ */

const _tc0 = new THREE.Color();
const _tc1 = new THREE.Color();
const _tc2 = new THREE.Color();
const _tc3 = new THREE.Color();
const _tcTmp = new THREE.Color();
const _tcAcc = new THREE.Color();

// Painted Genshin Mondstadt / Narukami footpaths radiating organically from Sakura Village
const MEADOW_FOOTPATHS = [
  // North Shrine Avenue -> Watchtower -> Shadow Forest Outpost
  [0, 2, 0, -15, 1.55],
  [0, -15, -0.6, -38, 3.0],
  [-0.6, -38, -2.5, -96, 2.7],
  [-2.5, -96, 0.0, -152, 2.5],
  // West Forge -> Elder Hall -> NW Overlook Arch
  [-6, -3, -16, -5, 2.6],
  [-16, -5, -16, -18, 2.5],
  [-16, -18, -34, -50, 2.3],
  // East Tea/Alchemy Lane -> Ancient Hill Ruins
  [5, -1, 15, 4, 2.6],
  [15, 4, 34, 11, 2.3],
  [34, 11, 49, 16, 2.4],
  // Southwest Well -> Lakeside Pier -> Curved Taiko-bashi Footbridge
  [-3, 4, -12, 11, 2.5],
  [-12, 11, -21, 38, 2.4],
  [-17, 29, -11, 56, 2.2],
  // Southeast Orchard & Meadow Overlook trail
  [3, 5, 16, 15, 2.2],
  [16, 15, 42, 42, 2.1],
];

export function sampleMeadowPathWeight(x, z) {
  const r2 = x * x + z * z;
  if (r2 > 165 * 165) return 0;

  // Soft sunlit worn-earth plaza shoulder right around village center
  let best = 0;
  const wobble = (vnoise(x * 0.085 + 3.1, z * 0.085 - 4.7) - 0.5) * 1.45;
  const px = x + wobble;
  const pz = z - wobble * 0.7;

  if (r2 < 18 * 18) {
    const plazaD = Math.hypot(x, z + 3.0);
    const ring = 1 - smoothstep(4.5, 13.5, plazaD);
    best = Math.max(best, ring * 0.19);
  }

  for (let i = 0; i < MEADOW_FOOTPATHS.length; i++) {
    const seg = MEADOW_FOOTPATHS[i];
    const d = distToSegment(px, pz, seg[0], seg[1], seg[2], seg[3]);
    const w = seg[4];
    if (d < w + 2.4) {
      const t = 1 - smoothstep(w * 0.45, w + 2.1, d);
      if (t > best) best = t;
    }
  }
  return best;
}

function sampleSakuraColor(x, z, h, ny, target) {
  // Multi-scale painterly noise fields for Mondstadt / Narukami rolling meadow brushwork
  const broadN = fbm(x * 0.017 + 3.7, z * 0.017 - 5.2, 3);
  const patchN = vnoise(x * 0.052 - 8.4, z * 0.052 + 4.1);
  const microN = vnoise(x * 0.135 + 1.3, z * 0.135 - 2.9);

  // 1. Rich emerald-sage midtone base (#5da85c <-> #72b85f)
  target.setHex(0x5da85c);
  _tcTmp.setHex(0x72b85f);
  target.lerp(_tcTmp, clamp(patchN * 0.85 + microN * 0.25, 0, 1));

  // 2. Lush sunlit olive-chartreuse ridges (#99c85e -> #b4d46c) on bright sweeps & hill crests
  const ridgeLift = clamp(
    smoothstep(0.46, 0.78, broadN) * 0.72 +
    smoothstep(2.4, 16.5, h) * 0.36 +
    smoothstep(0.62, 0.90, patchN) * 0.24,
    0,
    1
  );
  if (ridgeLift > 0.01) {
    _tcTmp.setHex(0x99c85e);
    _tc3.setHex(0xb4d46c);
    _tcTmp.lerp(_tc3, smoothstep(0.45, 0.95, ridgeLift));
    target.lerp(_tcTmp, ridgeLift * 0.76);
  }

  // 3. Cool teal-moss shaded hollows (#3f8260) in lower basins & dappled shadow sweeps
  const hollowShade = clamp(
    smoothstep(0.48, 0.18, broadN) * 0.65 +
    smoothstep(5.5, 0.2, h) * 0.30 * (1 - patchN * 0.5),
    0,
    0.85
  );
  if (hollowShade > 0.01) {
    _tcTmp.setHex(0x3f8260);
    target.lerp(_tcTmp, hollowShade * 0.68);
  }

  // 4. Delicate fallen sakura petal drifts (warm rose-cream dustings, never loud magenta)
  const petalN = vnoise(x * 0.048 + 14.2, z * 0.048 - 9.6);
  if (petalN > 0.60 && h > WATER_Y + 1.1 && h < 26) {
    const pW = smoothstep(0.60, 0.86, petalN) * 0.32;
    _tcTmp.setHex(0xf4c2d8);
    target.lerp(_tcTmp, pW);
  }

  // 5. Warm sunlit cream-ochre Mondstadt footpaths (#dcc9a0 -> #cbb488) winding through village & meadows
  if (h > WATER_Y + 0.55 && ny > 0.76) {
    const pathW = sampleMeadowPathWeight(x, z);
    if (pathW > 0.01) {
      _tcTmp.setHex(0xc69f79);
      _tc3.setHex(0xe1c395);
      _tcTmp.lerp(_tc3, clamp(0.35 + microN * 0.55 + pathW * 0.25, 0, 1));
      target.lerp(_tcTmp, clamp(pathW * 0.86, 0, 0.88));
    }
  }

  // 6. Smooth sandy shoreline & shallow lakebed near WATER_Y = -1.2
  if (h < WATER_Y + 1.55) {
    const shoreT = 1 - smoothstep(WATER_Y + 0.25, WATER_Y + 1.55, h);
    if (h < WATER_Y - 0.15) {
      // Submerged sunlit turquoise-tinted sand
      _tcTmp.setHex(0xb8b28e);
      _tc3.setHex(0x6da4a6);
      _tcTmp.lerp(_tc3, clamp((WATER_Y - 0.15 - h) / 2.6, 0, 0.65));
    } else {
      // Warm golden-cream sandy beach
      _tcTmp.setHex(0xe8d7a9);
      _tc3.setHex(0xd6c08f);
      _tcTmp.lerp(_tc3, clamp((WATER_Y + 0.75 - h) / 1.1, 0, 0.5));
    }
    target.lerp(_tcTmp, shoreT);
  }

  // 7. Stratified warm limestone / cool slate-blue cliffs (#8e96aa <-> #5e6984) with grassy moss tops!
  const cliffSlope = smoothstep(0.84, 0.60, ny);
  const highRock = smoothstep(28.0, 38.0, h) * 0.78;
  const rockW = clamp(Math.max(cliffSlope, highRock), 0, 1);
  if (rockW > 0.01) {
    const strata = 0.5 + 0.5 * Math.sin(h * 1.12 + vnoise(x * 0.042 + 2.1, z * 0.042 - 1.7) * 3.1);
    _tcTmp.setHex(0x5e6984); // Cool slate-blue strata crevices
    _tc3.setHex(0x8e96aa);   // Warm sunlit limestone face
    _tcTmp.lerp(_tc3, clamp(strata * 0.75 + microN * 0.25, 0, 1));
    // Subtle warm sunlit ochre-limestone highlight on exposed cliff crests
    if (strata > 0.68) {
      _tc3.setHex(0xa8a9b6);
      _tcTmp.lerp(_tc3, (strata - 0.68) * 1.1);
    }
    // Grassy moss lip along upward-facing cliff shoulders
    const mossLip = smoothstep(0.64, 0.84, ny) * (1 - smoothstep(26.0, 35.0, h)) * smoothstep(WATER_Y + 0.8, WATER_Y + 2.2, h);
    if (mossLip > 0.02) {
      _tc3.setHex(0x6aa85c);
      _tcTmp.lerp(_tc3, mossLip * 0.52);
    }
    target.lerp(_tcTmp, rockW);
  }

  // 8. Luminous sunlit alpine snow caps above 40m
  if (h > 39.0) {
    const snowT = smoothstep(39.0, 47.0, h) * smoothstep(0.55, 0.82, ny);
    _tcTmp.setHex(0xf4f8ff);
    _tc3.setHex(0xd6e4fa);
    _tcTmp.lerp(_tc3, clamp((47.0 - h) / 10.0, 0, 0.35));
    target.lerp(_tcTmp, snowT);
  }
}

export function expandedTerrainColor(x, z, h, ny, out) {
  const target = out || _tc0;
  const r2 = x * x + z * z;

  // Inner Sakura Meadow & Village (r <= 162m): painterly Genshin Mondstadt / Narukami meadow
  if (r2 <= 162 * 162) {
    sampleSakuraColor(x, z, h, ny, target);
    const j = (hash2(Math.floor(x * 0.5), Math.floor(z * 0.5)) - 0.5) * 0.036;
    target.offsetHSL(0, 0, j);
    return target;
  }

  computeBiomeWeights(x, z, _wBuf);
  const w0 = _wBuf[0];
  const w1 = _wBuf[1];
  const w2 = _wBuf[2];
  const w3 = _wBuf[3];
  const w4 = _wBuf[4];
  const w5 = _wBuf[5];

  _tcAcc.setRGB(0, 0, 0);

  // Biome 0: Sakura Meadow (Mondstadt / Narukami painted grass, footpaths & limestone cliffs)
  if (w0 > 0.001) {
    sampleSakuraColor(x, z, h, ny, _tc1);
    _tcAcc.r += _tc1.r * w0;
    _tcAcc.g += _tc1.g * w0;
    _tcAcc.b += _tc1.b * w0;
  }

  // Biome 1: Shadow Forest — Inazuma Chinju Forest luminous teal-jade moss, slate cliffs & twilight lavender glades
  if (w1 > 0.001) {
    const mossN = vnoise(x * 0.044 + 7.1, z * 0.044 - 3.3);
    const gladeN = fbm(x * 0.020 - 4.2, z * 0.020 + 6.8, 2);
    _tc1.setHex(0x367d6e);
    _tc2.setHex(0x4ea282);
    _tc1.lerp(_tc2, clamp(gladeN * 0.9, 0, 1));
    _tc2.setHex(0x2a546d);
    _tc1.lerp(_tc2, clamp((h - 6) / 18, 0, 0.72));
    if (mossN > 0.54) {
      _tc2.setHex(0x8876d8);
      _tc1.lerp(_tc2, smoothstep(0.54, 0.86, mossN) * 0.56);
    }
    if (h < WATER_Y + 0.9) {
      _tc2.setHex(0x5c7c90);
      _tc1.lerp(_tc2, 1 - smoothstep(WATER_Y - 0.1, WATER_Y + 0.9, h));
    }
    const cliff1 = smoothstep(0.83, 0.62, ny);
    if (cliff1 > 0.01) {
      const st1 = 0.5 + 0.5 * Math.sin(h * 1.15 + mossN * 2.5);
      _tc2.setHex(0x434872);
      _tc3.setHex(0x636b96);
      _tc2.lerp(_tc3, st1);
      _tc1.lerp(_tc2, cliff1);
    }
    _tcAcc.r += _tc1.r * w1;
    _tcAcc.g += _tc1.g * w1;
    _tcAcc.b += _tc1.b * w1;
  }

  // Biome 2: Azure Lagoon & Coral Islands — crystal aquamarine shoals, pearl-gold sand & sunlit tropical turf
  if (w2 > 0.001) {
    const coralN = vnoise(x * 0.075, z * 0.075);
    const turfN = fbm(x * 0.024 + 5.3, z * 0.024 - 2.9, 2);
    if (h < WATER_Y - 0.25) {
      _tc1.setHex(0x58d2e2);
      _tc2.setHex(0x2682b2);
      _tc1.lerp(_tc2, clamp((WATER_Y - 0.25 - h) / 3.4, 0, 1));
    } else {
      // Tropical emerald-chartreuse island turf
      _tc1.setHex(0x52b678);
      _tc2.setHex(0x8cd06a);
      _tc1.lerp(_tc2, smoothstep(0.42, 0.78, turfN) * 0.68);
      _tc2.setHex(0x3a9472);
      _tc1.lerp(_tc2, smoothstep(0.48, 0.20, turfN) * 0.48);

      // Smooth warm pearl-gold coral beach transition
      const beachT = 1 - smoothstep(WATER_Y + 1.05, WATER_Y + 2.35, h);
      if (beachT > 0.01) {
        _tc2.setHex(0xf5e5bc);
        if (coralN > 0.64) {
          _tc3.setHex(0xf8b6aa);
          _tc2.lerp(_tc3, smoothstep(0.64, 0.90, coralN) * 0.34);
        }
        _tc1.lerp(_tc2, beachT);
      }

      // Sunlit coastal limestone sea-cliffs
      const cliff2 = smoothstep(0.83, 0.62, ny);
      if (cliff2 > 0.01) {
        _tc2.setHex(0x889cb0);
        _tc3.setHex(0xb8c4cc);
        _tc2.lerp(_tc3, 0.5 + 0.5 * Math.sin(h * 1.2 + coralN * 2.2));
        _tc1.lerp(_tc2, cliff2);
      }
    }
    _tcAcc.r += _tc1.r * w2;
    _tcAcc.g += _tc1.g * w2;
    _tcAcc.b += _tc1.b * w2;
  }

  // Biome 3: Starstone Peaks — Dragonspine / Jueyun Karst snow, slate granite & warm golden starstone highlands
  if (w3 > 0.001) {
    const starN = vnoise(x * 0.046 - 11.2, z * 0.046 + 8.6);
    // Warm sunlit golden-sage highland turf
    _tc1.setHex(0x86ae78);
    _tc2.setHex(0xe4ca7c);
    _tc1.lerp(_tc2, smoothstep(0.32, 0.78, starN) * 0.68);

    // Stratified alpine slate-granite cliff faces
    const cliff3 = smoothstep(0.84, 0.60, ny);
    if (cliff3 > 0.01) {
      const st3 = 0.5 + 0.5 * Math.sin(h * 1.08 + starN * 3.0);
      _tc2.setHex(0x5c6786);
      _tc3.setHex(0x8d98b4);
      _tc2.lerp(_tc3, st3);
      _tc1.lerp(_tc2, cliff3);
    }

    // Crisp sunlit snow blankets with periwinkle snow shadows
    const snow3 = clamp(
      Math.max(smoothstep(31.0, 38.0, h), smoothstep(23.0, 30.0, h) * smoothstep(0.76, 0.88, ny)),
      0,
      1
    );
    if (snow3 > 0.01) {
      _tc2.setHex(0xf3f7ff);
      _tc3.setHex(0xcfe0fa);
      _tc2.lerp(_tc3, clamp((44 - h) / 18, 0, 0.42));
      _tc1.lerp(_tc2, snow3);
    }
    _tcAcc.r += _tc1.r * w3;
    _tcAcc.g += _tc1.g * w3;
    _tcAcc.b += _tc1.b * w3;
  }

  // Biome 4: Obsidian Volcanic Caldera — warm plum-basalt strata + luminous amber-vermilion lava rifts
  if (w4 > 0.001) {
    const veinN = Math.abs(vnoise(x * 0.032 + 4.1, z * 0.032 - 8.7) - 0.5);
    const veinN2 = Math.abs(vnoise(x * 0.068 - 9.2, z * 0.068 + 5.3) - 0.5);
    const lavaGlow = Math.max(
      1 - smoothstep(0.015, 0.075, veinN),
      (1 - smoothstep(0.012, 0.055, veinN2)) * 0.85
    );
    _tc1.setHex(0x3a2b38);
    _tc2.setHex(0x643d40);
    _tc1.lerp(_tc2, clamp((h - 9) / 24, 0, 0.74));
    const cliff4 = smoothstep(0.82, 0.62, ny);
    if (cliff4 > 0.01) {
      _tc2.setHex(0x2a2130);
      _tc1.lerp(_tc2, cliff4 * 0.56);
    }
    if (lavaGlow > 0.02) {
      _tc2.setHex(lavaGlow > 0.55 ? 0xffb838 : 0xff5620);
      _tc1.lerp(_tc2, clamp(lavaGlow * 1.02, 0, 0.95));
    }
    _tcAcc.r += _tc1.r * w4;
    _tcAcc.g += _tc1.g * w4;
    _tcAcc.b += _tc1.b * w4;
  }

  // Biome 5: Abyssal Celestial Citadel — Enkanomiya twilight amethyst stone, moonstone terraces & ley-line runes
  if (w5 > 0.001) {
    const rVein = 1 - smoothstep(0.012, 0.062, Math.abs(vnoise(x * 0.036 + 15.2, z * 0.036 - 11.4) - 0.5));
    _tc1.setHex(0x3f326b);
    _tc2.setHex(0x6c54a8);
    _tc1.lerp(_tc2, clamp((h - 20) / 22, 0, 0.76));
    const terraceT = smoothstep(35.0, 41.0, h) * smoothstep(0.76, 0.88, ny);
    if (terraceT > 0.01) {
      _tc2.setHex(0xc0b0ef);
      _tc1.lerp(_tc2, terraceT * 0.46);
    }
    if (rVein > 0.02) {
      _tc2.setHex(rVein > 0.6 ? 0x7ceeff : 0xc06cff);
      _tc1.lerp(_tc2, clamp(rVein * 0.85, 0, 0.88));
    }
    _tcAcc.r += _tc1.r * w5;
    _tcAcc.g += _tc1.g * w5;
    _tcAcc.b += _tc1.b * w5;
  }

  target.copy(_tcAcc);

  // Subtle carved colosseum floor tint inside each Boss Arena
  for (let i = 0; i < BOSS_ARENAS.length; i++) {
    const a = BOSS_ARENAS[i];
    const dx = x - a.x;
    const dz = z - a.z;
    const d2 = dx * dx + dz * dz;
    if (d2 < 26 * 26) {
      const d = Math.sqrt(d2);
      const blend = (1 - smoothstep(19.5, 25.5, d)) * 0.65;
      const floorHex =
        i === 0 ? 0x4c4870 :
        i === 1 ? 0xdce8f0 :
        i === 2 ? 0xd8cba8 :
        i === 3 ? 0x3c2932 :
        0x463474;
      _tcTmp.setHex(floorHex);
      target.lerp(_tcTmp, blend);
      break;
    }
  }

  const j = (hash2(Math.floor(x * 0.5), Math.floor(z * 0.5)) - 0.5) * 0.036;
  target.offsetHSL(0, 0, j);
  return target;
}

/* ============================================================================
 * 5. STATIC GEOMETRY MERGER (ZERO NaNs, SANITIZED NORMALS, CLEAN UVs)
 * ============================================================================ */

export function mergeStaticParts(T, parts, withColor = true) {
  const _m = new T.Matrix4();
  const _q = new T.Quaternion();
  const _s = new T.Vector3();
  const _p = new T.Vector3();
  const _e = new T.Euler();
  const _nm = new T.Matrix3();
  const _tv = new T.Vector3();
  const _tn = new T.Vector3();
  const _c = new T.Color();
  const _c2 = new T.Color();

  let total = 0;
  const prep = [];
  for (let idx = 0; idx < parts.length; idx++) {
    const it = parts[idx];
    if (!it || !it.geo) continue;
    const g = it.geo.index ? it.geo.toNonIndexed() : it.geo.clone();
    if (!g.attributes.normal) g.computeVertexNormals();
    const cnt = g.attributes.position.count;
    if (cnt <= 0) {
      g.dispose();
      continue;
    }
    total += cnt;
    prep.push({ g, pos: it.pos, rot: it.rot, scale: it.scale, color: it.color, grad: it.grad, uvScale: it.uvScale || 0.32, uvMul: it.uvMul || null });
  }

  const pos = new Float32Array(total * 3);
  const nor = new Float32Array(total * 3);
  const uv = new Float32Array(total * 2);
  const col = withColor ? new Float32Array(total * 3) : null;

  let off = 0;
  for (let pIdx = 0; pIdx < prep.length; pIdx++) {
    const it = prep[pIdx];
    _p.set(it.pos ? it.pos[0] : 0, it.pos ? it.pos[1] : 0, it.pos ? it.pos[2] : 0);
    _e.set(it.rot ? it.rot[0] : 0, it.rot ? it.rot[1] : 0, it.rot ? it.rot[2] : 0);
    _q.setFromEuler(_e);
    _s.set(it.scale ? it.scale[0] : 1, it.scale ? it.scale[1] : 1, it.scale ? it.scale[2] : 1);
    _m.compose(_p, _q, _s);
    _nm.getNormalMatrix(_m);

    const gp = it.g.attributes.position;
    const gn = it.g.attributes.normal;
    const gu = it.g.attributes.uv;
    const gc = it.g.attributes.color;
    const scUv = it.uvScale;
    const uvMul = it.uvMul;

    if (it.color != null) _c.setHex(it.color);
    else _c.setHex(0xffffff);

    for (let i = 0; i < gp.count; i++) {
      _tv.fromBufferAttribute(gp, i).applyMatrix4(_m);
      if (!Number.isFinite(_tv.x) || !Number.isFinite(_tv.y) || !Number.isFinite(_tv.z)) {
        _tv.set(0, 0, 0);
      }

      if (gn) {
        _tn.fromBufferAttribute(gn, i).applyMatrix3(_nm);
      } else {
        _tn.set(0, 1, 0);
      }
      const nLenSq = _tn.lengthSq();
      if (Number.isFinite(nLenSq) && nLenSq > 1e-8) {
        _tn.divideScalar(Math.sqrt(nLenSq));
      } else {
        _tn.set(0, 1, 0);
      }

      const o = (off + i) * 3;
      pos[o] = _tv.x;
      pos[o + 1] = _tv.y;
      pos[o + 2] = _tv.z;
      nor[o] = _tn.x;
      nor[o + 1] = _tn.y;
      nor[o + 2] = _tn.z;

      const uo = (off + i) * 2;
      if (gu && Number.isFinite(gu.getX(i)) && Number.isFinite(gu.getY(i))) {
        uv[uo] = gu.getX(i) * (uvMul ? uvMul[0] : 1);
        uv[uo + 1] = gu.getY(i) * (uvMul ? uvMul[1] : 1);
      } else {
        const ax = Math.abs(_tn.x);
        const ay = Math.abs(_tn.y);
        const az = Math.abs(_tn.z);
        if (ay >= ax && ay >= az) {
          uv[uo] = _tv.x * scUv;
          uv[uo + 1] = _tv.z * scUv;
        } else if (ax >= az) {
          uv[uo] = _tv.z * scUv;
          uv[uo + 1] = _tv.y * scUv;
        } else {
          uv[uo] = _tv.x * scUv;
          uv[uo + 1] = _tv.y * scUv;
        }
      }

      if (col) {
        if (it.grad) {
          const span = Math.max(1e-4, it.grad[1] - it.grad[0]);
          const f = clamp((_tv.y - it.grad[0]) / span, 0, 1);
          _c.setHex(it.grad[2]).lerp(_c2.setHex(it.grad[3]), f);
          col[o] = _c.r;
          col[o + 1] = _c.g;
          col[o + 2] = _c.b;
        } else if (gc && it.color == null) {
          col[o] = gc.getX(i);
          col[o + 1] = gc.getY(i);
          col[o + 2] = gc.getZ(i);
        } else {
          col[o] = _c.r;
          col[o + 1] = _c.g;
          col[o + 2] = _c.b;
        }
      }
    }
    off += gp.count;
    it.g.dispose();
  }

  const out = new T.BufferGeometry();
  out.setAttribute('position', new T.BufferAttribute(pos, 3));
  out.setAttribute('normal', new T.BufferAttribute(nor, 3));
  out.setAttribute('uv', new T.BufferAttribute(uv, 2));
  if (col) out.setAttribute('color', new T.BufferAttribute(col, 3));
  out.computeBoundingBox();
  out.computeBoundingSphere();
  return out;
}

/* ============================================================================
 * 6. MONUMENTAL 5 BOSS COLOSSEUMS, 5 WAYPOINT SHRINES & BIOME LANDMARKS
 *    (Static-merged to 1-2 draw calls per landmark + Distance-Culled > 260m!)
 * ============================================================================ */

export function buildExpandedLandmarks(ctx) {
  const T = (ctx && ctx.THREE) || THREE;
  const scene = ctx && ctx.scene;
  const heightAt = (ctx && ctx.heightAt) || expandedHeightAt;
  const groundY = (ctx && ctx.groundY) || expandedGroundY;
  const toonGrad = (ctx && ctx.toonGrad) || null;
  const tex = (ctx && ctx.tex) || null;
  const STATIC_COLS = (ctx && ctx.STATIC_COLS) || null;

  const root = new T.Group();
  root.name = 'expandedBiomeLandmarks';

  const disposableGeos = [];
  const disposableMats = [];
  const culledGroups = []; // { group, x, z, maxDistSq }
  const animatedBits = []; // { group, parentCull, baseY, speed, phase, kind }

  const trackGeo = (g) => {
    if (g) disposableGeos.push(g);
    return g;
  };
  const trackMat = (m) => {
    if (m) disposableMats.push(m);
    return m;
  };

  // Shared high-efficiency vertex-colored materials across ALL 5 arenas & landmarks
  const stoneMat = trackMat(new T.MeshToonMaterial({
    color: 0xffffff,
    vertexColors: true,
    gradientMap: toonGrad,
    map: tex && tex.stoneMap ? tex.stoneMap : null,
    bumpMap: tex && tex.stoneBump ? tex.stoneBump : null,
    bumpScale: 0.16,
  }));

  const glowMat = trackMat(new T.MeshBasicMaterial({
    color: 0xffffff,
    vertexColors: true,
    side: T.DoubleSide,
    transparent: true,
    opacity: 0.88,
  }));

  const crystalMat = trackMat(new T.MeshToonMaterial({
    color: 0xffffff,
    vertexColors: true,
    gradientMap: toonGrad,
    emissive: 0x3b88ff,
    emissiveIntensity: 0.95,
  }));

  // Reusable primitive prototypes (cloned/merged into static buffers, disposed after build!)
  const proto = {
    box1: new T.BoxGeometry(1, 1, 1),
    cyl8: new T.CylinderGeometry(0.85, 1.0, 1, 8),
    cyl6: new T.CylinderGeometry(0.88, 1.0, 1, 6),
    spire: new T.CylinderGeometry(0.06, 0.72, 1, 6),
    octa: new T.OctahedronGeometry(0.65, 0),
    torus: new T.TorusGeometry(1.0, 0.045, 6, 24),
    ringThin: new T.RingGeometry(0.92, 1.0, 40),
    ringBold: new T.RingGeometry(0.86, 1.0, 40),
    brazierBowl: new T.CylinderGeometry(0.72, 0.36, 0.55, 8),
    flameCone: new T.ConeGeometry(0.46, 1.35, 6),
  };

  /* --------------------------------------------------------------------------
   * 6A. 5 MONUMENTAL BOSS COLOSSEUM ARENAS (2 static draw calls each!)
   * -------------------------------------------------------------------------- */
  const arenas = [];
  const arenaPalettes = [
    // 0: Kurogane (Shadow Forest)
    { stoneA: 0x4b466a, stoneB: 0x6f6894, trim: 0x312c46, accent: 0xb66aff, glow2: 0xff4a88, pillarH: 9.2, style: 'shadow' },
    // 1: Leviathan (Azure Lagoon)
    { stoneA: 0xc8dce8, stoneB: 0xeaf4fa, trim: 0x6ba8c4, accent: 0x4ef4ff, glow2: 0xa6ffff, pillarH: 8.4, style: 'lagoon' },
    // 2: Solaris Titan (Starstone Peaks)
    { stoneA: 0xc2b8a4, stoneB: 0xeae2ce, trim: 0x8a7d68, accent: 0xffd764, glow2: 0xfff0a8, pillarH: 10.8, style: 'solar' },
    // 3: Dragon Nemesis (Obsidian Caldera)
    { stoneA: 0x2c222a, stoneB: 0x4b3238, trim: 0x1b141a, accent: 0xff5a22, glow2: 0xffb830, pillarH: 10.4, style: 'volcano' },
    // 4: Aetherion (Abyssal Celestial Citadel)
    { stoneA: 0x3b2c62, stoneB: 0x6c52a8, trim: 0x241942, accent: 0xd868ff, glow2: 0x6ce8ff, pillarH: 12.6, style: 'abyssal' },
  ];

  // Waypoint direction angles so each Colosseum leaves a grand open entrance gate facing its Waypoint!
  const wpById = new Map(WAYPOINTS.map((w) => [w.id, w]));

  for (let i = 0; i < BOSS_ARENAS.length; i++) {
    const a = BOSS_ARENAS[i];
    const pal = arenaPalettes[i];
    const wp = wpById.get(a.waypointId);
    const gateAng = wp ? Math.atan2(wp.z - a.z, wp.x - a.x) : Math.PI * 0.5;

    const grp = new T.Group();
    grp.name = `arena_${a.id}`;
    grp.position.set(a.x, a.floorY, a.z);

    const stoneParts = [];
    const glowParts = [];
    const ringR = a.radius + 0.8; // 22.8m perimeter stonework

    // 1. Stepped octagonal/16-segment outer colosseum curb ring (leaving 46 deg grand entrance gap!)
    const segs = 16;
    const segLen = (2 * Math.PI * ringR) / segs + 0.35;
    for (let s = 0; s < segs; s++) {
      const ang = (s / segs) * Math.PI * 2;
      let diff = Math.abs(((ang - gateAng + Math.PI * 3) % (Math.PI * 2)) - Math.PI);
      if (diff < 0.42) continue; // Open grand entrance toward Waypoint!

      const sx = Math.cos(ang) * ringR;
      const sz = Math.sin(ang) * ringR;
      stoneParts.push({
        geo: proto.box1,
        pos: [sx, 0.42, sz],
        rot: [0, -ang + Math.PI * 0.5, 0],
        scale: [segLen, 0.92, 1.85],
        color: s % 2 === 0 ? pal.stoneA : pal.stoneB,
      });
      // Outer stepped bastion plinth
      stoneParts.push({
        geo: proto.box1,
        pos: [Math.cos(ang) * (ringR + 1.1), 0.16, Math.sin(ang) * (ringR + 1.1)],
        rot: [0, -ang + Math.PI * 0.5, 0],
        scale: [segLen * 1.04, 0.44, 1.35],
        color: pal.trim,
      });
    }

    // 2. Monumental Ruined Outer Pillars + Grand Entrance Gate Pillars + Braziers
    const pilCount = 12;
    for (let p = 0; p < pilCount; p++) {
      const ang = gateAng + ((p + 0.5) / pilCount) * Math.PI * 2;
      const isGate = p === 0 || p === pilCount - 1;
      const isBroken = !isGate && p % 3 === 1;
      const px = Math.cos(ang) * (ringR + 0.25);
      const pz = Math.sin(ang) * (ringR + 0.25);
      const h = isGate ? pal.pillarH * 1.18 : isBroken ? pal.pillarH * 0.48 : pal.pillarH * (0.88 + (p % 2) * 0.14);

      // Pedestal base
      stoneParts.push({
        geo: proto.box1,
        pos: [px, 0.65, pz],
        rot: [0, -ang, 0],
        scale: [2.15, 1.35, 2.15],
        color: pal.trim,
      });

      // Biome-themed pillar shaft silhouette
      if (pal.style === 'volcano') {
        // Jagged obsidian fang spire leaning dramatically inward
        stoneParts.push({
          geo: proto.spire,
          pos: [px, 1.1 + h * 0.5, pz],
          rot: [-Math.sin(ang) * 0.14, -ang, Math.cos(ang) * 0.14],
          scale: [1.35, h, 1.35],
          grad: [0.5, h + 1.0, pal.trim, pal.stoneB],
        });
      } else if (pal.style === 'abyssal') {
        // Twin-tiered gothic amethyst monolith column
        stoneParts.push({
          geo: proto.cyl6,
          pos: [px, 1.1 + h * 0.5, pz],
          rot: [0, -ang, 0],
          scale: [0.95, h, 0.95],
          grad: [0.8, h + 1.2, pal.trim, pal.stoneB],
        });
        if (!isBroken) {
          stoneParts.push({
            geo: proto.octa,
            pos: [px, 1.55 + h, pz],
            rot: [0, ang, 0],
            scale: [0.85, 1.9, 0.85],
            color: pal.stoneB,
          });
        }
      } else {
        // Fluted stone colosseum column
        stoneParts.push({
          geo: proto.cyl8,
          pos: [px, 1.1 + h * 0.5, pz],
          rot: [isBroken ? 0.05 : 0, -ang, isBroken ? -0.04 : 0],
          scale: [0.92, h, 0.92],
          grad: [0.8, h + 1.0, pal.stoneA, pal.stoneB],
        });
        if (!isBroken) {
          stoneParts.push({
            geo: proto.box1,
            pos: [px, 1.25 + h, pz],
            rot: [0, -ang, 0],
            scale: [2.05, 0.55, 2.05],
            color: pal.stoneB,
          });
        }
      }

      // Fallen stone column drum resting outside broken pillars
      if (isBroken) {
        const fx = Math.cos(ang) * (ringR + 3.4);
        const fz = Math.sin(ang) * (ringR + 3.4);
        stoneParts.push({
          geo: proto.cyl8,
          pos: [fx, 0.65, fz],
          rot: [Math.PI * 0.48, ang + 0.6, 0.12],
          scale: [0.78, 2.8, 0.78],
          color: pal.stoneA,
        });
      }

      // Glowing Faction Brazier pedestal on inner edge of every 2nd pillar & gate pillars
      if (isGate || p % 2 === 0) {
        const bx = Math.cos(ang) * (ringR - 1.55);
        const bz = Math.sin(ang) * (ringR - 1.55);
        stoneParts.push({
          geo: proto.cyl6,
          pos: [bx, 0.85, bz],
          scale: [0.55, 1.7, 0.55],
          color: pal.trim,
        });
        stoneParts.push({
          geo: proto.brazierBowl,
          pos: [bx, 1.85, bz],
          scale: [1.0, 1.0, 1.0],
          color: pal.stoneA,
        });
        // Glowing flame / crystal core inside brazier
        glowParts.push({
          geo: proto.flameCone,
          pos: [bx, 2.48, bz],
          scale: [0.95, 1.15, 0.95],
          grad: [1.9, 3.15, pal.accent, pal.glow2],
        });
      }

      // Register outer pillar collider cleanly in STATIC_COLS
      if (STATIC_COLS) {
        STATIC_COLS.push(a.x + px, a.z + pz, 1.12);
      }
    }

    // 3. Broken Arch Lintels spanning adjacent tall pillars on the far side of the arena
    for (let p = 2; p < pilCount - 2; p += 3) {
      const a1 = gateAng + ((p + 0.5) / pilCount) * Math.PI * 2;
      const a2 = gateAng + ((p + 1.5) / pilCount) * Math.PI * 2;
      const x1 = Math.cos(a1) * (ringR + 0.25);
      const z1 = Math.sin(a1) * (ringR + 0.25);
      const x2 = Math.cos(a2) * (ringR + 0.25);
      const z2 = Math.sin(a2) * (ringR + 0.25);
      const span = Math.hypot(x2 - x1, z2 - z1) + 1.4;
      const lintelY = 1.55 + pal.pillarH * 0.92;
      stoneParts.push({
        geo: proto.box1,
        pos: [(x1 + x2) * 0.5, lintelY, (z1 + z2) * 0.5],
        rot: [0, -Math.atan2(z2 - z1, x2 - x1), 0],
        scale: [span, 0.85, 1.45],
        color: pal.stoneB,
      });
    }

    // 4. Grand Ancient Runic Floor Sigils (crisp, flat y = +0.06, zero z-fighting!)
    glowParts.push({
      geo: proto.ringThin,
      pos: [0, 0.06, 0],
      rot: [-Math.PI * 0.5, 0, 0],
      scale: [a.radius - 1.2, a.radius - 1.2, 1],
      color: pal.accent,
    });
    glowParts.push({
      geo: proto.ringBold,
      pos: [0, 0.065, 0],
      rot: [-Math.PI * 0.5, 0, 0],
      scale: [10.5, 10.5, 1],
      color: pal.glow2,
    });
    glowParts.push({
      geo: proto.ringThin,
      pos: [0, 0.07, 0],
      rot: [-Math.PI * 0.5, 0, 0],
      scale: [4.2, 4.2, 1],
      color: pal.accent,
    });
    // 8-ray compass star rune lines across the colosseum floor
    for (let r = 0; r < 8; r++) {
      const ra = (r / 8) * Math.PI * 2;
      const len = r % 2 === 0 ? 15.0 : 8.5;
      const midR = 4.2 + len * 0.5;
      glowParts.push({
        geo: proto.box1,
        pos: [Math.cos(ra) * midR, 0.055, Math.sin(ra) * midR],
        rot: [0, -ra, 0],
        scale: [len, 0.03, r % 2 === 0 ? 0.28 : 0.16],
        color: r % 2 === 0 ? pal.accent : pal.glow2,
      });
    }

    // Merge into ONLY 2 static draw calls per Boss Colosseum Arena!
    const stoneGeo = trackGeo(mergeStaticParts(T, stoneParts, true));
    const stoneMesh = new T.Mesh(stoneGeo, stoneMat);
    stoneMesh.castShadow = true;
    stoneMesh.receiveShadow = true;
    grp.add(stoneMesh);

    const glowGeo = trackGeo(mergeStaticParts(T, glowParts, true));
    const glowMesh = new T.Mesh(glowGeo, glowMat);
    glowMesh.castShadow = false;
    glowMesh.receiveShadow = false;
    grp.add(glowMesh);

    root.add(grp);
    culledGroups.push({ group: grp, x: a.x, z: a.z, maxDistSq: 260 * 260 });
    arenas.push({ id: a.id, group: grp, data: a });
  }

  /* --------------------------------------------------------------------------
   * 6B. 5 OUTER FAST-TRAVEL WAYPOINT SHRINES (Floating Crystal Obelisks!)
   * -------------------------------------------------------------------------- */
  const waypoints = [];
  for (let i = 1; i < WAYPOINTS.length; i++) {
    const wp = WAYPOINTS[i];
    const wy = groundY(wp.x, wp.z);
    const grp = new T.Group();
    grp.name = `waypoint_${wp.id}`;
    grp.position.set(wp.x, wy, wp.z);

    // Static merged stepped stone dais + 4 angled rune brackets (1 draw call)
    const wpStoneParts = [
      { geo: proto.cyl8, pos: [0, 0.18, 0], scale: [2.15, 0.36, 2.15], color: 0x565c78 },
      { geo: proto.cyl8, pos: [0, 0.44, 0], scale: [1.55, 0.24, 1.55], color: 0xb6bdd4 },
    ];
    for (let k = 0; k < 4; k++) {
      const a = k * Math.PI * 0.5 + Math.PI * 0.25;
      wpStoneParts.push({
        geo: proto.box1,
        pos: [Math.cos(a) * 1.4, 1.25, Math.sin(a) * 1.4],
        rot: [0, -a, 0.18],
        scale: [0.34, 2.2, 0.34],
        color: 0x626886,
      });
    }
    const baseGeo = trackGeo(mergeStaticParts(T, wpStoneParts, true));
    const baseMesh = new T.Mesh(baseGeo, stoneMat);
    baseMesh.castShadow = true;
    baseMesh.receiveShadow = true;
    grp.add(baseMesh);

    // Floating animated Aether Crystal Obelisk + Halo Ring (1 small merged mesh!)
    const floatGrp = new T.Group();
    floatGrp.position.set(0, 2.85, 0);
    const crysParts = [
      { geo: proto.octa, pos: [0, 0, 0], scale: [0.78, 2.15, 0.78], grad: [-1.4, 1.4, wp.color, 0xe8fbff] },
      { geo: proto.torus, pos: [0, 0, 0], rot: [Math.PI * 0.35, 0, 0], scale: [1.18, 1.18, 1.18], color: 0xffe484 },
      { geo: proto.torus, pos: [0, 0, 0], rot: [-Math.PI * 0.28, Math.PI * 0.5, 0], scale: [1.46, 1.46, 1.46], color: wp.color },
    ];
    const crysGeo = trackGeo(mergeStaticParts(T, crysParts, true));
    const crysMesh = new T.Mesh(crysGeo, crystalMat);
    crysMesh.castShadow = false;
    floatGrp.add(crysMesh);
    grp.add(floatGrp);

    // Base glow rune ring
    const wpGlowGeo = trackGeo(mergeStaticParts(T, [
      { geo: proto.ringThin, pos: [0, 0.58, 0], rot: [-Math.PI * 0.5, 0, 0], scale: [1.35, 1.35, 1], color: wp.color },
    ], true));
    const wpGlow = new T.Mesh(wpGlowGeo, glowMat);
    wpGlow.castShadow = false;
    grp.add(wpGlow);

    root.add(grp);
    if (STATIC_COLS) STATIC_COLS.push(wp.x, wp.z, 1.6);
    const cullEntry = { group: grp, x: wp.x, z: wp.z, maxDistSq: 260 * 260, waypoint: true };
    culledGroups.push(cullEntry);
    animatedBits.push({ group: floatGrp, parentCull: cullEntry, baseY: 2.85, speed: 1.85, phase: i * 1.3, kind: 'crystal' });
    waypoints.push({ id: wp.id, group: grp, data: wp });
  }

  /* --------------------------------------------------------------------------
   * 6C. SIGNATURE BIOME LANDMARKS (Sunken Lagoon Arches, Magma Pools,
   *     Floating Abyssal Monoliths, Starstone Arches & Shadow Shrine Gate)
   * -------------------------------------------------------------------------- */
  const landmarks = [];

  // 1. Sunken Lagoon Stone Arches (Biome 2 — dramatic sea arches to swim under!)
  const seaArchSpecs = [
    { x: 192, z: 228, rotY: 0.45, span: 12.5, h: 10.5 },
    { x: 288, z: 122, rotY: -0.72, span: 14.0, h: 11.8 },
    { x: 142, z: 268, rotY: 1.12, span: 11.5, h: 9.6 },
  ];
  for (let i = 0; i < seaArchSpecs.length; i++) {
    const sp = seaArchSpecs[i];
    const grp = new T.Group();
    grp.name = `lagoon_arch_${i}`;
    grp.position.set(sp.x, WATER_Y - 3.2, sp.z);
    grp.rotation.y = sp.rotY;

    const parts = [];
    const halfSpan = sp.span * 0.5;
    // Left & right coral-encrusted submerged stone piers
    parts.push({ geo: proto.box1, pos: [-halfSpan, sp.h * 0.45, 0], scale: [2.6, sp.h * 0.9, 2.8], grad: [0, sp.h, 0x4e7c8a, 0xd4e2e6] });
    parts.push({ geo: proto.box1, pos: [halfSpan, sp.h * 0.45, 0], scale: [2.6, sp.h * 0.9, 2.8], grad: [0, sp.h, 0x4e7c8a, 0xd4e2e6] });
    // Sculpted keystone sea-arch segments
    for (let k = 0; k <= 8; k++) {
      const a = (k / 8) * Math.PI;
      const ax = -Math.cos(a) * halfSpan;
      const ay = sp.h * 0.85 + Math.sin(a) * (halfSpan * 0.76);
      parts.push({
        geo: proto.box1,
        pos: [ax, ay, 0],
        rot: [0, 0, a - Math.PI * 0.5],
        scale: [2.3, 1.55, 2.6],
        color: k % 2 === 0 ? 0xc2d8d8 : 0x7cb09e,
      });
    }
    const geo = trackGeo(mergeStaticParts(T, parts, true));
    const m = new T.Mesh(geo, stoneMat);
    m.castShadow = true;
    m.receiveShadow = true;
    grp.add(m);
    root.add(grp);
    culledGroups.push({ group: grp, x: sp.x, z: sp.z, maxDistSq: 260 * 260 });
    landmarks.push({ kind: 'lagoon_arch', group: grp, x: sp.x, z: sp.z });
  }

  // 2. Volcanic Magma Pools & Jagged Obsidian Spires (Biome 4)
  const magmaPoolSpecs = [
    { x: -285, z: 242, rad: 9.5 },
    { x: -425, z: 262, rad: 11.2 },
    { x: -308, z: 418, rad: 10.4 },
  ];
  for (let i = 0; i < magmaPoolSpecs.length; i++) {
    const mp = magmaPoolSpecs[i];
    const py = heightAt(mp.x, mp.z);
    const grp = new T.Group();
    grp.name = `magma_pool_${i}`;
    grp.position.set(mp.x, py, mp.z);

    const rockParts = [];
    const lavaParts = [
      { geo: proto.cyl8, pos: [0, 0.14, 0], scale: [mp.rad * 0.86, 0.18, mp.rad * 0.86], color: 0xff5a18 },
      { geo: proto.ringBold, pos: [0, 0.25, 0], rot: [-Math.PI * 0.5, 0, 0], scale: [mp.rad * 0.72, mp.rad * 0.72, 1], color: 0xffc638 },
    ];
    for (let k = 0; k < 10; k++) {
      const a = (k / 10) * Math.PI * 2 + i * 0.4;
      const r = mp.rad * (0.92 + (k % 2) * 0.14);
      const h = 2.8 + (k % 3) * 2.6;
      rockParts.push({
        geo: proto.spire,
        pos: [Math.cos(a) * r, h * 0.42, Math.sin(a) * r],
        rot: [Math.sin(a) * 0.22, a, -Math.cos(a) * 0.22],
        scale: [1.6, h, 1.6],
        grad: [0, h, 0x1e161d, 0x4b2b30],
      });
    }
    const rMesh = new T.Mesh(trackGeo(mergeStaticParts(T, rockParts, true)), stoneMat);
    rMesh.castShadow = true;
    rMesh.receiveShadow = true;
    const lMesh = new T.Mesh(trackGeo(mergeStaticParts(T, lavaParts, true)), glowMat);
    lMesh.castShadow = false;
    grp.add(rMesh, lMesh);
    root.add(grp);
    culledGroups.push({ group: grp, x: mp.x, z: mp.z, maxDistSq: 260 * 260 });
    landmarks.push({ kind: 'magma_pool', group: grp, x: mp.x, z: mp.z });
  }

  // 3. Floating Abyssal Rune Monoliths (Biome 5 — hovering twilight obelisks!)
  const abyssalMonoSpecs = [
    { x: -412, z: -456, h: 14.5, lift: 7.5 },
    { x: -545, z: -470, h: 16.0, lift: 9.2 },
    { x: -435, z: -608, h: 15.2, lift: 8.4 },
    { x: -560, z: -592, h: 17.5, lift: 10.5 },
  ];
  for (let i = 0; i < abyssalMonoSpecs.length; i++) {
    const am = abyssalMonoSpecs[i];
    const baseY = heightAt(am.x, am.z);
    const grp = new T.Group();
    grp.name = `abyssal_monolith_${i}`;
    grp.position.set(am.x, baseY, am.z);

    // Grounded fractured socket base
    const sockParts = [
      { geo: proto.cyl6, pos: [0, 0.55, 0], scale: [3.2, 1.1, 3.2], color: 0x2a1e4a },
      { geo: proto.ringThin, pos: [0, 1.14, 0], rot: [-Math.PI * 0.5, 0, 0], scale: [2.8, 2.8, 1], color: 0xc864ff },
    ];
    const sockMesh = new T.Mesh(trackGeo(mergeStaticParts(T, [sockParts[0]], true)), stoneMat);
    sockMesh.receiveShadow = true;
    const sockGlow = new T.Mesh(trackGeo(mergeStaticParts(T, [sockParts[1]], true)), glowMat);
    grp.add(sockMesh, sockGlow);

    // Levitating monolith + arcane crystal core + tilted rune ring
    const floatGrp = new T.Group();
    floatGrp.position.set(0, am.lift, 0);
    const mParts = [
      { geo: proto.octa, pos: [0, 0, 0], scale: [2.2, am.h * 0.52, 2.2], grad: [-am.h * 0.4, am.h * 0.4, 0x261844, 0x7252b8] },
      { geo: proto.box1, pos: [2.9, -1.8, 0.6], rot: [0.2, 0.5, 0.15], scale: [0.95, 3.6, 0.95], color: 0x4c3682 },
      { geo: proto.box1, pos: [-2.6, 2.1, -0.8], rot: [-0.15, -0.4, -0.2], scale: [0.85, 3.1, 0.85], color: 0x5c4296 },
    ];
    const mMesh = new T.Mesh(trackGeo(mergeStaticParts(T, mParts, true)), stoneMat);
    mMesh.castShadow = true;
    const rMesh = new T.Mesh(trackGeo(mergeStaticParts(T, [
      { geo: proto.torus, pos: [0, 0, 0], rot: [Math.PI * 0.38, 0.4, 0], scale: [3.8, 3.8, 3.8], color: 0xd868ff },
      { geo: proto.torus, pos: [0, 0.6, 0], rot: [-Math.PI * 0.32, -0.6, 0], scale: [4.6, 4.6, 4.6], color: 0x6ce8ff },
    ], true)), glowMat);
    floatGrp.add(mMesh, rMesh);
    grp.add(floatGrp);

    root.add(grp);
    const cullEntry = { group: grp, x: am.x, z: am.z, maxDistSq: 260 * 260 };
    culledGroups.push(cullEntry);
    animatedBits.push({ group: floatGrp, parentCull: cullEntry, baseY: am.lift, speed: 0.9, phase: i * 1.7, kind: 'monolith' });
    landmarks.push({ kind: 'abyssal_monolith', group: grp, x: am.x, z: am.z });
  }

  // 4. Golden Starstone Peak Monolith Arches (Biome 3)
  const starSpecs = [
    { x: 290, z: -265, rotY: 0.72 },
    { x: 432, z: -272, rotY: -0.58 },
  ];
  for (let i = 0; i < starSpecs.length; i++) {
    const st = starSpecs[i];
    const sy = heightAt(st.x, st.z);
    const grp = new T.Group();
    grp.name = `starstone_monolith_${i}`;
    grp.position.set(st.x, sy, st.z);
    grp.rotation.y = st.rotY;

    const sParts = [
      { geo: proto.box1, pos: [-3.8, 4.6, 0], rot: [0, 0, -0.14], scale: [1.65, 9.5, 1.65], grad: [0, 9.5, 0x8a8e9c, 0xf0e8d0] },
      { geo: proto.box1, pos: [3.8, 4.6, 0], rot: [0, 0, 0.14], scale: [1.65, 9.5, 1.65], grad: [0, 9.5, 0x8a8e9c, 0xf0e8d0] },
      { geo: proto.box1, pos: [0, 9.4, 0], scale: [9.8, 1.1, 1.9], color: 0xe6dcc0 },
    ];
    const gParts = [
      { geo: proto.octa, pos: [0, 6.2, 0], scale: [1.1, 2.4, 1.1], grad: [4.0, 8.2, 0xffbe38, 0xfff6c2] },
      { geo: proto.torus, pos: [0, 6.2, 0], rot: [Math.PI * 0.5, 0, 0], scale: [2.4, 2.4, 2.4], color: 0xffd76a },
    ];
    const sm = new T.Mesh(trackGeo(mergeStaticParts(T, sParts, true)), stoneMat);
    sm.castShadow = true;
    sm.receiveShadow = true;
    const gm = new T.Mesh(trackGeo(mergeStaticParts(T, gParts, true)), glowMat);
    grp.add(sm, gm);
    root.add(grp);
    culledGroups.push({ group: grp, x: st.x, z: st.z, maxDistSq: 260 * 260 });
    landmarks.push({ kind: 'starstone_arch', group: grp, x: st.x, z: st.z });
  }

  // 5. Ancient Shadow Torii Ruin along forest road to Kurogane (Biome 1)
  {
    const tx = -42;
    const tz = -215;
    const ty = heightAt(tx, tz);
    const grp = new T.Group();
    grp.name = 'shadow_forest_torii';
    grp.position.set(tx, ty, tz);
    grp.rotation.y = 0.24;
    const tParts = [
      { geo: proto.cyl8, pos: [-3.2, 3.6, 0], scale: [0.46, 7.2, 0.46], color: 0x3b3452 },
      { geo: proto.cyl8, pos: [3.2, 3.6, 0], scale: [0.46, 7.2, 0.46], color: 0x3b3452 },
      { geo: proto.box1, pos: [0, 6.0, 0], scale: [8.4, 0.55, 0.55], color: 0x4d4368 },
      { geo: proto.box1, pos: [0, 7.35, 0], scale: [9.8, 0.68, 0.92], color: 0x2c263e },
    ];
    const gParts = [
      { geo: proto.box1, pos: [0, 6.65, 0.2], scale: [0.85, 1.05, 0.16], color: 0xb068ff },
    ];
    const tm = new T.Mesh(trackGeo(mergeStaticParts(T, tParts, true)), stoneMat);
    tm.castShadow = true;
    tm.receiveShadow = true;
    const gm = new T.Mesh(trackGeo(mergeStaticParts(T, gParts, true)), glowMat);
    grp.add(tm, gm);
    root.add(grp);
    if (STATIC_COLS) {
      STATIC_COLS.push(tx - 3.1, tz, 0.65, tx + 3.1, tz, 0.65);
    }
    culledGroups.push({ group: grp, x: tx, z: tz, maxDistSq: 260 * 260 });
    landmarks.push({ kind: 'shadow_torii', group: grp, x: tx, z: tz });
  }

  // Dispose temporary prototype geometries
  for (const k in proto) proto[k].dispose();

  if (scene) scene.add(root);

  function update(dt, t, playerPos, eye) {
    const px = playerPos && Number.isFinite(playerPos.x) ? playerPos.x : 0;
    const pz = playerPos && Number.isFinite(playerPos.z) ? playerPos.z : 0;
    const safeT = Number.isFinite(t) ? t : 0;

    // Distance-cull every landmark group > 260m from playerPos (0 FPS cost when far!)
    for (let i = 0; i < culledGroups.length; i++) {
      const c = culledGroups[i];
      const dx = px - c.x;
      const dz = pz - c.z;
      c.group.visible = dx * dx + dz * dz <= c.maxDistSq;
      // A wide attack camera can back through the crystal. Hide just the
      // intervening waypoint for this frame; don't change its collision.
      if (eye && c.waypoint && c.group.visible) {
        const vx = px-eye.x, vz = pz-eye.z;
        const along = clamp(((c.x-eye.x)*vx+(c.z-eye.z)*vz)/(vx*vx+vz*vz||1),0,1);
        const ax = eye.x+vx*along-c.x, az = eye.z+vz*along-c.z;
        const y = eye.y+(playerPos.y+1.2-eye.y)*along-c.group.position.y;
        if (along < 0.95 && ax*ax+az*az < 2.5*2.5 && y > -1 && y < 5.8) c.group.visible = false;
      }
    }

    // Animate only visible floating crystals & abyssal monoliths (zero allocations!)
    for (let i = 0; i < animatedBits.length; i++) {
      const a = animatedBits[i];
      if (!a.parentCull.group.visible) continue;
      if (a.kind === 'crystal') {
        a.group.position.y = a.baseY + Math.sin(safeT * a.speed + a.phase) * 0.28;
        a.group.rotation.y = safeT * 0.85 + a.phase;
      } else {
        a.group.position.y = a.baseY + Math.sin(safeT * a.speed + a.phase) * 0.85;
        a.group.rotation.y = safeT * 0.22 + a.phase;
      }
    }
  }

  function dispose() {
    if (scene) scene.remove(root);
    for (let i = 0; i < disposableGeos.length; i++) disposableGeos[i].dispose();
    for (let i = 0; i < disposableMats.length; i++) disposableMats[i].dispose();
  }

  // Initialize visibility at spawn
  update(0, 0, { x: 0, z: 0 });

  return { root, arenas, waypoints, landmarks, update, dispose };
}

/* ============================================================================
 * 7. INTERACTIVE FULL-SCREEN WORLD MAP UI (640x640 Canvas2D, Key M + Fast Travel)
 * ============================================================================ */

function worldToMapPx(wx, wz, size = 640) {
  const u = (wx + MAP_WORLD_HALF) / (MAP_WORLD_HALF * 2);
  const v = (wz + MAP_WORLD_HALF) / (MAP_WORLD_HALF * 2);
  return [clamp(u, 0, 1) * size, clamp(v, 0, 1) * size];
}

function drawStar(g, x, y, rOut, rIn) {
  g.beginPath();
  for (let i = 0; i < 10; i++) {
    const a = -Math.PI * 0.5 + (i * Math.PI) / 5;
    const r = i % 2 === 0 ? rOut : rIn;
    if (i === 0) g.moveTo(x + Math.cos(a) * r, y + Math.sin(a) * r);
    else g.lineTo(x + Math.cos(a) * r, y + Math.sin(a) * r);
  }
  g.closePath();
}

// A four-ray compass seal, distinct from the story's five-pointed star.
function drawRelicSeal(g, x, y, relic, hovered, pulse) {
  const claimed = relic.claimed;
  const gold = hovered ? '#fff9d2' : '#ffda79';
  g.save();
  g.translate(x, y);
  g.lineJoin = g.lineCap = 'round';
  if (relic.tracked && !claimed) {
    const r = 16 + 2 * pulse;
    g.beginPath();
    g.moveTo(0, -r); g.lineTo(r, 0); g.lineTo(0, r); g.lineTo(-r, 0);
    g.closePath();
    g.strokeStyle = '#271c31'; g.lineWidth = 4; g.stroke();
    g.strokeStyle = gold; g.lineWidth = 2; g.stroke();
  }
  g.beginPath();
  g.arc(0, 0, hovered ? 11 : claimed ? 7 : 9, 0, Math.PI * 2);
  g.fillStyle = claimed ? '#18363c' : '#221937';
  g.fill();
  g.strokeStyle = claimed ? '#91efc5' : gold;
  g.lineWidth = 1.6;
  g.stroke();
  if (claimed) {
    g.beginPath();
    g.moveTo(-3.5, 0); g.lineTo(-1, 2.6); g.lineTo(3.8, -2.8);
    g.lineWidth = 2.1;
    g.stroke();
  } else if (relic.locked) {
    g.strokeStyle = g.fillStyle = gold;
    g.lineWidth = 1.7;
    g.beginPath();
    g.arc(0, -1.2, 3, Math.PI, Math.PI * 2);
    g.stroke();
    g.fillRect(-4, -1.5, 8, 6);
  } else {
    const r = hovered ? 9 : 7.5;
    g.beginPath();
    g.moveTo(0, -r); g.lineTo(2.4, -2.4); g.lineTo(r, 0); g.lineTo(2.4, 2.4);
    g.lineTo(0, r); g.lineTo(-2.4, 2.4); g.lineTo(-r, 0); g.lineTo(-2.4, -2.4);
    g.closePath();
    g.fillStyle = gold;
    g.fill();
    g.fillStyle = '#' + relic.color.toString(16).padStart(6, '0');
    g.beginPath(); g.arc(0, 0, 1.8, 0, Math.PI * 2); g.fill();
  }
  g.restore();
}

export function createWorldMapUI(ctx = {}) {
  // Headless-safe fallback when running in Node without DOM
  if (typeof document === 'undefined' || !document.body) {
    let openState = false;
    return {
      toggle(force) {
        openState = force === undefined ? !openState : !!force;
        return openState;
      },
      isOpen: () => openState,
      render() {},
      fastTravelTo() {},
      dispose() {},
    };
  }

  const SIZE = 640;
  let isMapOpen = false;
  let hoveredItem = null; // { kind: 'wp'|'boss'|'relic'|'realm'|'wnpc', data, mx, my }
  const getRelics = () => ctx.getRelics?.() ?? [];
  const getRealmPortals = () => ctx.getRealmPortals?.() ?? [];
  // Overworld featured hero NPCs only, mapped neatly into the 640x640 world canvas
  const FEATURED_WORLD_NPCS = (Array.isArray(WORLD_GLB_NPC_ROSTER) ? WORLD_GLB_NPC_ROSTER : [])
    .filter((n) => n && n.zone === 'overworld' && !String(n.id || '').startsWith('pack_'))
    .map((n) => {
      const wx = Number.isFinite(n.x) ? n.x : 0;
      const wz = Number.isFinite(n.z) ? n.z : 0;
      let mapX = wx;
      let mapZ = wz;
      let region = 'Sakura Village';
      let waypointId = 'wp_village';
      if (wx < -720 && wz > 0) {
        // Place Aether Metropolis featured NPCs cleanly around the AETHER map crest
        mapX = clamp(-520 + (wx - METROPOLIS.x) * 0.42, -670, -450);
        mapZ = clamp(METROPOLIS.z + (wz - METROPOLIS.z) * 0.42, 220, 360);
        region = 'Aether Metropolis';
        waypointId = 'wp_metro';
      } else if (wx < -720) {
        // Place Cyberpunk District featured NPC neatly near the western Neon Sector edge
        mapX = -652;
        mapZ = clamp(wz, -640, 640);
        region = 'Cyberpunk District';
        waypointId = 'wp_metro';
      } else if (Math.hypot(wx - PORT_CITY.x, wz - PORT_CITY.z) < 90) {
        region = 'Starlight Port';
        waypointId = 'wp_port';
      }
      return {
        id: n.id,
        name: n.name,
        title: n.title || '',
        x: wx,
        z: wz,
        mapX,
        mapZ,
        region,
        waypointId,
      };
    });
  const REALM_SHORT_LABELS = {
    snow: 'SNOW',
    egypt: 'EGYPT',
    ocean: 'OCEAN',
    forest: 'FOREST',
    rice: 'RICE',
    meadow: 'MEADOW',
    celestia: 'CELESTIA',
    pirate: 'PIRATE',
  };
  const REALM_LABEL_OFFSETS = {
    snow:     { dx: 4,   dy: -19, align: 'center' },
    forest:   { dx: -4,  dy: -19, align: 'center' },
    rice:     { dx: 16,  dy: 0,   align: 'left' },
    meadow:   { dx: -16, dy: 0,   align: 'right' },
    egypt:    { dx: 0,   dy: 20,  align: 'center' },
    ocean:    { dx: 0,   dy: 20,  align: 'center' },
    celestia: { dx: 4,   dy: 21,  align: 'center' },
    pirate:   { dx: -16, dy: 0,   align: 'right' },
  };
  let baseCanvas = null;
  let lastRenderTime = 0;
  let cachedBossList = [];

  // Inject self-contained anime RPG World Map styles once
  const STYLE_ID = 'aw-world-map-styles';
  if (!document.getElementById(STYLE_ID)) {
    const st = document.createElement('style');
    st.id = STYLE_ID;
    st.textContent = `
#worldMapModal{position:fixed;inset:0;z-index:45;display:none;align-items:center;justify-content:center;background:radial-gradient(circle at 50% 45%,rgba(16,22,54,.86),rgba(6,8,22,.94));backdrop-filter:blur(8px);pointer-events:auto;color:#fff;font-family:'Segoe UI',Tahoma,sans-serif}
#worldMapModal.open{display:flex}
.wm-shell{display:flex;gap:18px;max-width:min(1040px,96vw);max-height:94vh;padding:16px 20px;border:2px solid rgba(255,215,122,.72);border-radius:18px;background:linear-gradient(160deg,rgba(18,22,52,.95),rgba(10,12,32,.98));box-shadow:0 18px 50px rgba(0,0,0,.65),0 0 28px rgba(126,214,255,.18)}
.wm-left{position:relative;display:flex;flex-direction:column;align-items:center;width:min(640px,62vh,58vw);min-width:0}
.wm-canvas-wrap{position:relative;width:100%;aspect-ratio:1;flex:none;box-sizing:border-box;border:2px solid rgba(255,255,255,.55);border-radius:14px;overflow:hidden;box-shadow:inset 0 0 24px rgba(0,0,0,.5),0 6px 20px rgba(0,0,0,.45);background:#0c1328}
#worldMapCanvas{width:100%;height:100%;display:block;cursor:crosshair}
#worldMapTooltip{position:absolute;pointer-events:none;display:none;z-index:5;box-sizing:border-box;width:max-content;max-width:min(250px,100% - 16px);padding:9px 12px;border-radius:10px;border:1.5px solid rgba(255,215,122,.85);background:rgba(12,15,38,.94);box-shadow:0 8px 22px rgba(0,0,0,.6);font-size:12px;line-height:1.45}
.wm-side{width:300px;display:flex;flex-direction:column;gap:7px;overflow-y:auto;padding-right:4px}
.wm-head{display:flex;justify-content:space-between;align-items:center;border-bottom:1.5px solid rgba(255,215,122,.38);padding-bottom:6px}
.wm-title{font-size:15px;font-weight:800;letter-spacing:.18em;color:#ffd77a;text-shadow:0 2px 0 #10142a}
.wm-close{width:28px;height:28px;border-radius:50%;border:2px solid #fff;background:rgba(255,255,255,.1);color:#fff;font-weight:700;cursor:pointer;transition:background .15s}
.wm-close:hover{background:#ff6f9c}
.wm-loc{font-size:11.5px;color:#cfe3ff;padding:6px 10px;border-radius:10px;background:rgba(255,255,255,.06);border:1px solid rgba(255,255,255,.14)}
.wm-sec{font-size:10.5px;font-weight:700;letter-spacing:.2em;color:#8cf2ff;margin-top:2px}
.wm-wp-grid{display:grid;grid-template-columns:1fr 1fr;gap:5px}
.wm-wp-btn{display:flex;align-items:center;gap:6px;padding:5.5px 8px;border-radius:9px;border:1.5px solid rgba(130,236,255,.45);background:rgba(22,38,76,.72);color:#eef8ff;font-size:11px;font-weight:600;text-align:left;cursor:pointer;transition:transform .12s,border-color .15s,background .15s}
.wm-wp-btn:hover{transform:translateY(-1px);border-color:#ffd77a;background:rgba(48,86,148,.88)}
.wm-wp-dot{width:9px;height:9px;border-radius:2px;transform:rotate(45deg);flex:0 0 auto;border:1px solid #fff}
.wm-realm-grid{display:grid;grid-template-columns:repeat(3,1fr);gap:5px}
.wm-realm-btn{display:flex;flex-direction:column;align-items:center;justify-content:center;gap:2px;padding:4.5px 4px;border-radius:9px;border:1.5px solid rgba(130,236,255,.55);background:linear-gradient(155deg,rgba(24,38,76,.85),rgba(14,22,48,.92));color:#f4fcff;font-size:10px;font-weight:700;line-height:1.15;text-align:center;cursor:pointer;transition:transform .12s,border-color .15s,background .15s,box-shadow .15s}
.wm-realm-btn.wm-realm-wide{grid-column:1 / -1;flex-direction:row;gap:6px;padding:5px 10px;font-size:10.5px}
.wm-realm-btn:hover{transform:translateY(-1px);border-color:#ffd77a;background:linear-gradient(155deg,rgba(44,72,134,.92),rgba(24,42,84,.96))}
.wm-realm-icon{font-size:12px;line-height:1}
.wm-realm-sub{font-size:9.5px;font-weight:600;color:#cfeaff;opacity:.88}
.wm-boss-list{display:flex;flex-direction:column;gap:5px}
.wm-boss-card{padding:5px 9px;border-radius:9px;border:1px solid rgba(255,255,255,.16);background:rgba(20,20,44,.75);cursor:pointer;transition:border-color .15s,background .15s}
.wm-boss-card:hover{border-color:#ffd77a;background:rgba(42,32,76,.88)}
.wm-boss-row{display:flex;justify-content:space-between;align-items:center;font-size:12px;font-weight:700}
.wm-boss-sub{font-size:10.5px;color:#b8c8ec;margin-top:2px;display:flex;justify-content:space-between}
.wm-foot{font-size:11px;color:#bbcaea;text-align:center;margin-top:8px;display:flex;flex-wrap:wrap;justify-content:center;gap:3px 12px}
.wm-foot b{color:#ffda79}
.wm-sea-foot,body.on-sea .wm-foot:not(.wm-sea-foot){display:none}
body.on-sea .wm-sea-foot{display:flex}
@media (max-width:720px) and (orientation:portrait){
  .wm-shell{flex-direction:column;padding:12px;gap:12px;box-sizing:border-box}
  .wm-left{width:min(86vw,53vh)}
  .wm-side{width:100%;min-height:0;box-sizing:border-box}
}
@media (max-height:420px) and (orientation:landscape){
  .wm-shell{padding:8px;gap:10px;box-sizing:border-box}
  .wm-left{width:min(48vw,65vh)}
  .wm-foot{font-size:10px;gap:2px 6px}
}
`;
    document.head.appendChild(st);
  }

  // Build modal DOM
  const initRealms = ctx.getRealmPortals ? getRealmPortals() : [];
  const modal = document.createElement('div');
  modal.id = 'worldMapModal';
  modal.innerHTML = `
    <div class="wm-shell">
      <div class="wm-left">
        <div class="wm-canvas-wrap">
          <canvas id="worldMapCanvas" width="${SIZE}" height="${SIZE}"></canvas>
          <div id="worldMapTooltip"></div>
        </div>
        <div class="wm-foot">
          <span>◆ Waypoint / ☠ Boss: fast travel</span>
          ${ctx.getRealmPortals ? '<span><b>⛩ Realms</b>: fast travel</span>' : ''}
          ${ctx.getRelics ? '<span><b>✦ Star Seals</b>: track</span>' : ''}
          ${FEATURED_WORLD_NPCS.length ? '<span><b style="color:#7ef8e8">● NPCs</b>: notable characters</span>' : ''}
          <span>M / Esc: close</span>
        </div>
        <div class="wm-foot wm-sea-foot"><b>Select an island to chart course</b><span>Click again to clear</span><span>M / Esc to close</span></div>
      </div>
      <div class="wm-side">
        <div class="wm-head">
          <span class="wm-title">WORLD MAP</span>
          <button class="wm-close" id="wmCloseBtn" title="Close World Map (M)">✕</button>
        </div>
        <div class="wm-loc" id="wmLocInfo">Location: SAKURA BLOSSOM VALE (0, 0)</div>
        ${ctx.setPin ? '<div id="wmRoute"><span></span><button type="button" hidden>Clear Pin</button></div>' : ''}
        ${ctx.getRealmPortals ? `<div class="wm-sec">⛩ ${initRealms.length} DIMENSIONAL REALM PORTALS</div><div class="wm-realm-grid" id="wmRealmGrid"></div>` : ''}
        <div class="wm-sec">⚡ FAST TRAVEL (${WAYPOINTS.length} WAYPOINTS)</div>
        <div class="wm-wp-grid" id="wmWpGrid"></div>
        <div class="wm-sec">☠ 5 WORLD BOSSES</div>
        <div class="wm-boss-list" id="wmBossList"></div>
      </div>
    </div>
  `;
  document.body.appendChild(modal);

  const canvas = modal.querySelector('#worldMapCanvas');
  const g = canvas.getContext('2d');
  const tooltip = modal.querySelector('#worldMapTooltip');
  const locInfo = modal.querySelector('#wmLocInfo');
  const wpGrid = modal.querySelector('#wmWpGrid');
  const realmGrid = modal.querySelector('#wmRealmGrid');
  const bossListEl = modal.querySelector('#wmBossList');
  const closeBtn = modal.querySelector('#wmCloseBtn');
  const routeBox = modal.querySelector('#wmRoute');
  if (routeBox) routeBox.lastElementChild.onclick = () => ctx.setPin(null);

  // Pre-build quick fast-travel buttons for all realm portals.
  if (realmGrid) {
    const hasFeaturedTail = initRealms.length % 3 === 1;
    for (let i = 0; i < initRealms.length; i++) {
      const rp = initRealms[i];
      const lbl = rp.mapLabel || REALM_SHORT_LABELS[rp.id] || (rp.shortName || rp.id).toUpperCase();
      const accent = rp.hexCss || '#62e8ff';
      const isDoor = rp.id === 'celestia' || !!rp.requiresDoorOpen;
      const isWide = hasFeaturedTail && i === initRealms.length - 1;
      const icon = isDoor ? '🚪' : rp.id === 'pirate' ? '⚓' : '⛩';
      const btn = document.createElement('button');
      btn.className = isWide ? 'wm-realm-btn wm-realm-wide' : 'wm-realm-btn';
      btn.dataset.realmId = rp.id;
      btn.style.borderColor = accent;
      btn.style.boxShadow = `inset 0 0 12px ${accent}26, 0 2px 8px rgba(0,0,0,0.35)`;
      btn.innerHTML = isWide && isDoor
        ? `<span class="wm-realm-icon" style="color:${accent};text-shadow:0 0 8px ${accent}88">${icon}</span><span style="color:${rp.secCss || '#f4fcff'}">${lbl}</span><span class="wm-realm-sub">· Door [E]</span>`
        : `<span class="wm-realm-icon" style="color:${accent};text-shadow:0 0 8px ${accent}88">${icon}</span><span style="color:${rp.secCss || '#f4fcff'}">${lbl}</span>`;
      btn.title = rp.id === 'celestia'
        ? 'Celestia · Open the door [E] or climb the parkour course to its right [Space]'
        : isDoor
        ? `Teleport to ${rp.portalTitle || rp.shortName} (${rp.name}) — Press [E] to open the door!`
        : `Teleport to ${rp.portalTitle || rp.shortName} (${rp.name})`;
      btn.addEventListener('click', () => {
        if (typeof ctx.onFastTravelRealmPortal === 'function') ctx.onFastTravelRealmPortal(rp.id);
        toggle(false);
      });
      realmGrid.appendChild(btn);
    }
  }

  // Pre-build fast-travel buttons for every Aether Waypoint
  for (let i = 0; i < WAYPOINTS.length; i++) {
    const wp = WAYPOINTS[i];
    const btn = document.createElement('button');
    btn.className = 'wm-wp-btn';
    btn.innerHTML = `<span class="wm-wp-dot" style="background:${wp.hexStr}"></span><span>${wp.shortName}</span>`;
    btn.title = `Fast travel to ${wp.name}`;
    btn.addEventListener('click', () => fastTravelTo(wp));
    wpGrid.appendChild(btn);
  }

  // Pre-build 5 Boss tracker cards (updated cleanly only when text changes)
  const bossCardEls = [];
  for (let i = 0; i < BOSS_ARENAS.length; i++) {
    const ar = BOSS_ARENAS[i];
    const card = document.createElement('div');
    card.className = 'wm-boss-card';
    card.style.borderLeft = `3px solid ${ar.hexStr}`;
    card.innerHTML = `
      <div class="wm-boss-row">
        <span class="wm-bname" style="color:${ar.hexStr}">${ar.bossName.split('·')[1] ? ar.bossName.split('·')[1].trim() : ar.bossName}</span>
        <span class="wm-bstat" style="color:#ffd77a">☠ Awaiting</span>
      </div>
      <div class="wm-boss-sub">
        <span>${BIOMES[ar.biome].shortName}</span>
        <span style="color:#ffd77a">${ar.stars}</span>
      </div>
    `;
    card.title = `Teleport to nearest Aether Waypoint to ${ar.bossName}`;
    card.addEventListener('click', () => {
      const wp = WAYPOINTS.find((w) => w.id === ar.waypointId);
      if (wp) fastTravelTo(wp);
    });
    bossListEl.appendChild(card);
    bossCardEls.push({
      id: ar.id,
      card,
      statEl: card.querySelector('.wm-bstat'),
      lastText: '',
    });
  }

  /* --------------------------------------------------------------------------
   * Pre-render High-Res 640x640 Topographic Biome Contour Base Canvas (ONCE!)
   * -------------------------------------------------------------------------- */
  function buildBaseTerrainCanvas() {
    if (baseCanvas) return baseCanvas;
    const c = document.createElement('canvas');
    c.width = SIZE;
    c.height = SIZE;
    const cg = c.getContext('2d');

    // Sample terrain on a fast 320x320 grid (2x2 px cells) -> < 18ms once!
    const N = 320;
    const img = cg.createImageData(N, N);
    const data = img.data;
    const tmpCol = new THREE.Color();
    const hBuf = new Float32Array(N * N);
    const zBuf = new Uint8Array(N * N);
    const step = (MAP_WORLD_HALF * 2) / N;

    for (let py = 0; py < N; py++) {
      const wz = -MAP_WORLD_HALF + (py + 0.5) * step;
      for (let px = 0; px < N; px++) {
        const wx = -MAP_WORLD_HALF + (px + 0.5) * step;
        const idx = py * N + px;
        const h = expandedHeightAt(wx, wz);
        hBuf[idx] = h;
        zBuf[idx] = expandedZoneAt(wx, wz);
      }
    }

    for (let py = 0; py < N; py++) {
      const wz = -MAP_WORLD_HALF + (py + 0.5) * step;
      for (let px = 0; px < N; px++) {
        const wx = -MAP_WORLD_HALF + (px + 0.5) * step;
        const idx = py * N + px;
        const h = hBuf[idx];
        const o = idx * 4;

        // Topographic slope shading from neighboring cells
        const hL = hBuf[py * N + Math.max(0, px - 1)];
        const hR = hBuf[py * N + Math.min(N - 1, px + 1)];
        const hU = hBuf[Math.max(0, py - 1) * N + px];
        const hD = hBuf[Math.min(N - 1, py + 1) * N + px];
        const dx = (hR - hL) / (step * 2);
        const dz = (hD - hU) / (step * 2);
        const ny = 1 / Math.hypot(dx, 1, dz);
        const shade = clamp(0.88 - dx * 0.42 - dz * 0.36, 0.55, 1.22);

        if (h < WATER_Y) {
          // Crystal Genshin turquoise-to-cobalt water depth shading on World Map
          const depth = clamp((WATER_Y - h) / 4.2, 0, 1);
          const foam = h > WATER_Y - 0.38 ? 0.28 : 0;
          data[o] = clamp(Math.round(lerp(92, 24, depth) + foam * 155), 0, 255);
          data[o + 1] = clamp(Math.round(lerp(228, 118, depth) + foam * 48), 0, 255);
          data[o + 2] = clamp(Math.round(lerp(236, 198, depth) + foam * 30), 0, 255);
          data[o + 3] = 255;
        } else {
          expandedTerrainColor(wx, wz, h, ny, tmpCol);
          // Crisp topographic elevation contour lines every 8m
          const cont = Math.abs((((h % 8) + 8) % 8) - 4);
          const contourK = cont > 3.72 ? 0.84 : 1.0;
          // Subtle biome border highlight
          const zSelf = zBuf[idx];
          const isBorder =
            (px > 0 && zBuf[idx - 1] !== zSelf) ||
            (py > 0 && zBuf[idx - N] !== zSelf);
          const bMul = isBorder ? 1.18 : 1.0;

          data[o] = clamp(Math.round(tmpCol.r * 255 * shade * contourK * bMul), 0, 255);
          data[o + 1] = clamp(Math.round(tmpCol.g * 255 * shade * contourK * bMul), 0, 255);
          data[o + 2] = clamp(Math.round(tmpCol.b * 255 * shade * contourK * bMul), 0, 255);
          data[o + 3] = 255;
        }
      }
    }

    // Scale 320x320 smoothly onto 640x640
    const tmpC = document.createElement('canvas');
    tmpC.width = N;
    tmpC.height = N;
    tmpC.getContext('2d').putImageData(img, 0, 0);
    cg.imageSmoothingEnabled = true;
    cg.drawImage(tmpC, 0, 0, SIZE, SIZE);

    // Subtle cartographic grid + distance rings (180m & 440m)
    const [cx, cy] = worldToMapPx(0, 0, SIZE);
    cg.save();
    cg.strokeStyle = 'rgba(255,255,255,0.10)';
    cg.lineWidth = 1;
    for (let m = -600; m <= 600; m += 200) {
      const [gx] = worldToMapPx(m, 0, SIZE);
      const [, gy] = worldToMapPx(0, m, SIZE);
      cg.beginPath(); cg.moveTo(gx, 0); cg.lineTo(gx, SIZE); cg.stroke();
      cg.beginPath(); cg.moveTo(0, gy); cg.lineTo(SIZE, gy); cg.stroke();
    }
    cg.setLineDash([5, 6]);
    cg.strokeStyle = 'rgba(255,244,210,0.22)';
    const pxPerM = SIZE / (MAP_WORLD_HALF * 2);
    cg.beginPath(); cg.arc(cx, cy, 180 * pxPerM, 0, Math.PI * 2); cg.stroke();
    cg.beginPath(); cg.arc(cx, cy, 440 * pxPerM, 0, Math.PI * 2); cg.stroke();
    cg.setLineDash([]);

    // Dashed adventurer trails linking Sakura Village -> outer Waypoints -> Boss Arenas
    cg.strokeStyle = 'rgba(255,246,214,0.34)';
    cg.lineWidth = 1.6;
    cg.setLineDash([4, 5]);
    for (let i = 1; i < WAYPOINTS.length; i++) {
      const wp = WAYPOINTS[i];
      const [wx, wy] = worldToMapPx(wp.x, wp.z, SIZE);
      cg.beginPath();
      cg.moveTo(cx, cy);
      cg.lineTo(wx, wy);
      cg.stroke();
      const ar = BOSS_ARENAS.find((b) => b.waypointId === wp.id);
      if (ar) {
        const [ax, ay] = worldToMapPx(ar.x, ar.z, SIZE);
        cg.beginPath();
        cg.moveTo(wx, wy);
        cg.lineTo(ax, ay);
        cg.stroke();
      }
    }
    cg.setLineDash([]);

    // Elegant glowing Biome Territory Labels
    const labelSpecs = [
      { biome: 0, x: 0, z: 58 },
      { biome: 1, x: -175, z: -210 },
      { biome: 2, x: 180, z: 255 },
      { biome: 3, x: 430, z: -210 },
      { biome: 4, x: -345, z: 465 },
      { biome: 5, x: -495, z: -380 },
    ];
    cg.textAlign = 'center';
    cg.textBaseline = 'middle';
    cg.font = '700 12px "Segoe UI", Tahoma, sans-serif';
    for (let i = 0; i < labelSpecs.length; i++) {
      const ls = labelSpecs[i];
      const b = BIOMES[ls.biome];
      const [lx, ly] = worldToMapPx(ls.x, ls.z, SIZE);
      cg.lineWidth = 3.5;
      cg.strokeStyle = 'rgba(10,12,28,0.88)';
      cg.strokeText(b.shortName.toUpperCase(), lx, ly);
      cg.fillStyle = b.color;
      cg.fillText(b.shortName.toUpperCase(), lx, ly);
    }

    // Crisp Compass Rose (N / E / S / W) in top-left corner
    const rx = 38;
    const ry = 38;
    cg.fillStyle = 'rgba(10,14,34,0.72)';
    cg.strokeStyle = 'rgba(255,215,122,0.75)';
    cg.lineWidth = 1.5;
    cg.beginPath(); cg.arc(rx, ry, 22, 0, Math.PI * 2); cg.fill(); cg.stroke();
    cg.fillStyle = '#ffd77a';
    cg.font = '800 11px "Segoe UI", sans-serif';
    cg.fillText('N', rx, ry - 11);
    cg.fillStyle = '#cfe0ff';
    cg.font = '700 9px "Segoe UI", sans-serif';
    cg.fillText('S', rx, ry + 13);
    cg.fillText('E', rx + 13, ry + 1);
    cg.fillText('W', rx - 13, ry + 1);
    cg.restore();

    baseCanvas = c;
    return c;
  }

  /* --------------------------------------------------------------------------
   * Fast Travel Execution (calls ctx.onFastTravel OR built-in safe teleport!)
   * -------------------------------------------------------------------------- */
  function fastTravelTo(wpOrId) {
    const wp = typeof wpOrId === 'string'
      ? WAYPOINTS.find((w) => w.id === wpOrId || w.bossId === wpOrId)
      : wpOrId;
    if (!wp) return false;

    // Leaving a challenge restores its return position, so do it before placing the player.
    ctx.beforeFastTravel?.();
    const tx = wp.spawnX != null ? wp.spawnX : wp.x;
    const tz = wp.spawnZ != null ? wp.spawnZ : wp.z;
    const ty = ctx.groundY ? ctx.groundY(tx, tz) : expandedGroundY(tx, tz);

    if (typeof ctx.onFastTravel === 'function') {
      ctx.onFastTravel(wp, { x: tx, y: ty, z: tz });
    } else if (ctx.P && ctx.P.pos) {
      const P = ctx.P;
      P.pos.set(tx, ty + 0.05, tz);
      if (P.vel) P.vel.set(0, 0, 0);
      P.vy = 0;
      P.swimming = false;
      P.wading = false;
      P.dash = 0;
      P.atk = 0;
      // Face toward paired boss arena if applicable
      const ar = wp.bossId ? BOSS_ARENAS.find((b) => b.id === wp.bossId) : null;
      if (ar) {
        P.face = Math.atan2(ar.x - tx, ar.z - tz);
        P.faceT = P.face;
      }
      if (typeof ctx.updateTerrain === 'function') ctx.updateTerrain(tx, tz, true);
      if (ctx.CAM && ctx.CAM.look) {
        ctx.CAM.look.set(tx, ty + 1.22, tz);
        if (ar) ctx.CAM.yaw = P.face + Math.PI;
      }
      if (ctx.loco && typeof ctx.loco.reset === 'function') ctx.loco.reset();
      if (typeof ctx.burst === 'function') {
        ctx.burst(tx, ty + 1.2, tz, 65, 0x5ef4ff, 9.5, 3.2);
        ctx.burst(tx, ty + 0.6, tz, 35, 0xffd77a, 6.5, 2.4);
      }
      if (typeof ctx.toast === 'function') ctx.toast('⚡ FAST TRAVEL: ' + wp.name.toUpperCase());
      if (typeof ctx.logMsg === 'function') ctx.logMsg('Fast traveled to ' + wp.name);
    }

    toggle(false);
    return true;
  }

  /* --------------------------------------------------------------------------
   * Hit-Testing Hover & Click on 640x640 World Map Canvas
   * -------------------------------------------------------------------------- */
  function canvasCoordsFromEvent(e) {
    const rect = canvas.getBoundingClientRect();
    if (!rect.width || !rect.height) return [0, 0];
    return [
      ((e.clientX - rect.left) / rect.width) * SIZE,
      ((e.clientY - rect.top) / rect.height) * SIZE,
    ];
  }

  function pickInteractiveAt(mx, my) {
    // Resolve overlapping hit areas by proximity, not by the order markers were drawn.
    let hit = null;
    let nearest = Infinity;
    function consider(kind, data, radius) {
      const [x, y] = worldToMapPx(data.x, data.z, SIZE);
      const distance = Math.hypot(mx - x, my - y);
      if (distance <= radius && distance < nearest) {
        hit = { kind, data, mx: x, my: y };
        nearest = distance;
      }
    }
    for (const wp of WAYPOINTS) consider('wp', wp, 18);
    for (const rp of getRealmPortals()) consider('realm', rp, 22);
    for (const arena of BOSS_ARENAS) consider('boss', arena, 21);
    for (const relic of getRelics()) consider('relic', relic, 18);
    for (const npc of FEATURED_WORLD_NPCS) {
      const [nx, ny] = worldToMapPx(npc.mapX, npc.mapZ, SIZE);
      const distance = Math.hypot(mx - nx, my - ny);
      if (distance <= 11 && distance < nearest) {
        hit = { kind: 'wnpc', data: npc, mx: nx, my: ny };
        nearest = distance;
      }
    }
    return hit;
  }

  function findBossState(id) {
    if (!cachedBossList || !cachedBossList.length) return null;
    for (let i = 0; i < cachedBossList.length; i++) {
      const b = cachedBossList[i];
      if (b && (b.id === id || b.bossId === id)) return b;
    }
    return null;
  }

  function updateTooltip() {
    if (!hoveredItem || !isMapOpen) {
      tooltip.style.display = 'none';
      return;
    }
    const rect = canvas.getBoundingClientRect();
    const scaleX = rect.width / SIZE;
    const scaleY = rect.height / SIZE;
    tooltip.style.display = 'block';

    if (hoveredItem.kind === 'relic') {
      const relic = hoveredItem.data;
      const pos = ctx.P?.pos;
      const distance = pos ? ' · ' + Math.round(Math.hypot(pos.x - relic.x, pos.z - relic.z)) + ' m' : '';
      const action = relic.claimed ? '✓ Collected'
        : relic.trialActive ? (relic.tracked ? 'Trial in progress' : 'Cancel active trial in Journal (N) to switch target')
        : relic.tracked ? 'Tracking · Click to untrack' : 'Click to track';
      const gateDistance = wp => Math.hypot(wp.spawnX - relic.x, wp.spawnZ - relic.z);
      const gate = WAYPOINTS.reduce((a,b) => gateDistance(a) < gateDistance(b) ? a : b);
      tooltip.innerHTML = `
        <div style="font-weight:800;color:#ffda79"></div>
        <div style="color:#d1defa;font-size:11px"></div>
        ${relic.locked ? '<div style="color:#ffbf92">Requires the other 5 seals</div>' : ''}
        ${!relic.claimed && !relic.trialActive ? `<div style="color:#8cf2ff">◆ ${gate.shortName} · ${Math.round(gateDistance(gate))} m from seal</div>` : ''}
        <div style="color:${relic.claimed ? '#91efc5' : '#ffda79'};margin-top:3px">${action}</div>
      `;
      tooltip.children[0].textContent = '✦ ' + relic.name;
      tooltip.children[1].textContent = relic.region + distance;
    } else if (hoveredItem.kind === 'realm') {
      const rp = hoveredItem.data;
      const isDoor = rp.id === 'celestia' || !!rp.requiresDoorOpen;
      const ico = isDoor ? '🚪' : '⛩';
      const cta = rp.id === 'celestia'
        ? '⚡ Travel to Celestia · Door [E] or parkour [Space] →'
        : isDoor
        ? '⚡ Click to Teleport to the Door (Press [E] to open)!'
        : '⚡ Click to Teleport to the Realm Portal!';
      tooltip.innerHTML = `
        <div style="font-weight:800;color:${rp.hexCss || '#62e8ff'}">${ico} ${rp.portalTitle || rp.shortName}</div>
        <div style="color:${rp.secCss || '#e2f8ff'};font-size:11px;font-weight:700">${rp.name || ''}</div>
        ${rp.subtitle ? `<div style="color:#c8d8f5;font-size:10.5px;margin-top:2px">${rp.subtitle}</div>` : ''}
        <div style="color:#ffd77a;margin-top:4px;font-weight:700">${cta}</div>
      `;
    } else if (hoveredItem.kind === 'wnpc') {
      const npc = hoveredItem.data;
      tooltip.innerHTML = `
        <div style="font-weight:800;color:#7ef8e8"></div>
        <div style="color:#ffd77a;font-size:11px;font-weight:600"></div>
        <div style="color:#c8d8f5;font-size:10.5px;margin-top:2px"></div>
        <div style="color:#9eeeff;font-size:10.5px;margin-top:3px">⚡ Click to fast travel nearby</div>
      `;
      tooltip.children[0].textContent = '● ' + npc.name;
      tooltip.children[1].textContent = npc.title;
      tooltip.children[2].textContent = `${npc.region} · (${Math.round(npc.x)}m, ${Math.round(npc.z)}m)`;
    } else if (hoveredItem.kind === 'wp') {
      const wp = hoveredItem.data;
      const b = BIOMES[wp.biome];
      tooltip.innerHTML = `
        <div style="font-weight:800;color:#6ef4ff">◆ ${wp.name}</div>
        <div style="color:${b.color};font-size:11px">${b.name} (${b.recommendedLvl})</div>
        <div style="color:#ffd77a;margin-top:4px;font-weight:700">⚡ Click to Fast Travel!</div>
      `;
    } else {
      const ar = hoveredItem.data;
      const bs = findBossState(ar.id);
      const defeated = !!(bs && (bs.dead || bs.defeated || bs.hp <= 0));
      const hpLine = bs && bs.maxHp
        ? (defeated
            ? `<span style="color:#7affb2">♛ DEFEATED</span>`
            : `<span style="color:#ff8080">HP: ${Math.ceil(bs.hp)} / ${bs.maxHp}</span>`)
        : `<span style="color:#ffd77a">☠ Awaiting challenger</span>`;
      tooltip.innerHTML = `
        <div style="font-weight:800;color:${ar.hexStr}">${ar.bossName}</div>
        <div style="color:#ffd77a;font-size:11px">Difficulty: ${ar.stars} · ${ar.name}</div>
        <div style="margin-top:3px">${hpLine}</div>
        <div style="color:#9eeeff;font-size:11px;margin-top:3px">⚡ Click to teleport to nearest Waypoint</div>
      `;
    }
    // Keep the hovered marker visible when the tooltip would overrun the right edge.
    const x = hoveredItem.mx * scaleX, y = hoveredItem.my * scaleY;
    const w = tooltip.offsetWidth, h = tooltip.offsetHeight;
    const left = x + 16 + w <= rect.width - 8 ? x + 16 : x - w - 16;
    const top = left < 8 ? (y > h + 20 ? y - h - 14 : y + 14) : y - 12;
    tooltip.style.left = Math.round(clamp(left, 8, Math.max(8, rect.width - w - 8))) + 'px';
    tooltip.style.top = Math.round(clamp(top, 8, Math.max(8, rect.height - h - 8))) + 'px';
  }

  function onMouseMove(e) {
    if (!isMapOpen) return;
    const [mx, my] = canvasCoordsFromEvent(e);
    if (ctx.sea?.active) {
      canvas.style.cursor = ctx.sea.pickIsland(mx,my,SIZE) >= 0 ? 'pointer' : 'crosshair';
      return;
    }
    hoveredItem = pickInteractiveAt(mx, my);
    canvas.style.cursor = hoveredItem && !hoveredItem.data.claimed && !hoveredItem.data.trialActive ? 'pointer' : 'crosshair';
    updateTooltip();
  }

  function onMouseLeave() {
    hoveredItem = null;
    tooltip.style.display = 'none';
  }

  function onCanvasClick(e) {
    if (!isMapOpen) return;
    const [mx, my] = canvasCoordsFromEvent(e);
    if (ctx.sea?.active) {
      const i = ctx.sea.pickIsland(mx,my,SIZE);
      if (i >= 0) { ctx.sea.setCourse(i); toggle(false); }
      return;
    }
    const hit = pickInteractiveAt(mx, my);
    if (ctx.setPin && (!hit || e.shiftKey)) {
      const coord = n => Math.round((n / SIZE * 2 - 1) * MAP_WORLD_HALF);
      ctx.setPin({x:coord(mx),z:coord(my)});
      return;
    }
    if (!hit) return;
    if (hit.kind === 'relic') {
      if (!hit.data.claimed && !hit.data.trialActive) ctx.trackRelic?.(hit.data.id);
      onMouseMove(e); // Refresh the action label immediately, including for touch taps.
    } else if (hit.kind === 'realm') {
      if (typeof ctx.onFastTravelRealmPortal === 'function') ctx.onFastTravelRealmPortal(hit.data.id);
      toggle(false);
    } else if (hit.kind === 'wnpc') {
      if (typeof ctx.onFastTravelWorldNpc === 'function') {
        ctx.onFastTravelWorldNpc(hit.data.id);
        toggle(false);
      } else {
        const wp = WAYPOINTS.find((w) => w.id === hit.data.waypointId);
        if (wp) fastTravelTo(wp);
      }
    } else if (hit.kind === 'wp') {
      fastTravelTo(hit.data);
    } else if (hit.kind === 'boss') {
      const wp = WAYPOINTS.find((w) => w.id === hit.data.waypointId);
      if (wp) fastTravelTo(wp);
    }
  }

  function onModalBackdropClick(e) {
    if (e.target === modal) toggle(false);
  }

  canvas.addEventListener('mousemove', onMouseMove);
  canvas.addEventListener('mouseleave', onMouseLeave);
  canvas.addEventListener('click', onCanvasClick);
  modal.addEventListener('click', onModalBackdropClick);
  closeBtn.addEventListener('click', () => toggle(false));

  function toggle(force) {
    const next = force === undefined ? !isMapOpen : !!force;
    if (next === isMapOpen) return isMapOpen;
    isMapOpen = next;
    if (isMapOpen) {
      if (!ctx.sea?.active) buildBaseTerrainCanvas();
      modal.classList.add('open');
    } else {
      modal.classList.remove('open');
      hoveredItem = null;
      tooltip.style.display = 'none';
    }
    if (typeof ctx.onToggle === 'function') ctx.onToggle(isMapOpen);
    return isMapOpen;
  }

  /* --------------------------------------------------------------------------
   * Live 640x640 World Map Render (only draws when open — 0 FPS cost when closed!)
   * -------------------------------------------------------------------------- */
  function render(playerPos, playerFace = 0, bosses = [], dragons = [], storyObj = null) {
    if (!isMapOpen) return;
    const now = typeof performance !== 'undefined' ? performance.now() * 0.001 : (lastRenderTime + 0.016);
    lastRenderTime = now;
    cachedBossList = Array.isArray(bosses) ? bosses : [];
    if (ctx.sea?.active) {
      ctx.sea.drawChart(g,SIZE);
      const label = '⚓ Sea Chart · Sea of a Thousand Sails';
      if (locInfo.textContent !== label) locInfo.textContent = label;
      return;
    }

    const base = buildBaseTerrainCanvas();
    g.clearRect(0, 0, SIZE, SIZE);
    g.drawImage(base, 0, 0);

    const pulse = 0.72 + 0.28 * Math.sin(now * 4.8);

    // Draw underneath all markers; a player outside the map is clamped to its edge.
    const relics = getRelics();
    const tracked = relics.find(r => r.tracked && !r.claimed && !r.trialActive);
    if (playerPos && tracked) {
      const [px, py] = worldToMapPx(playerPos.x, playerPos.z, SIZE);
      const [tx, ty] = worldToMapPx(tracked.x, tracked.z, SIZE);
      g.save();
      g.beginPath(); g.moveTo(px, py); g.lineTo(tx, ty);
      g.setLineDash([6, 5]); g.lineDashOffset = -now * 16;
      g.strokeStyle = '#221937'; g.lineWidth = 4; g.stroke();
      g.strokeStyle = '#ffda79'; g.lineWidth = 2; g.stroke();
      g.restore();
    }

    // 1. Sakura Village Crest at (0, 0)
    const [vx, vy] = worldToMapPx(0, 0, SIZE);
    g.save();
    g.fillStyle = 'rgba(255,158,199,0.28)';
    g.beginPath(); g.arc(vx, vy, 15, 0, Math.PI * 2); g.fill();
    g.strokeStyle = '#ff9ec7';
    g.lineWidth = 2;
    g.beginPath(); g.arc(vx, vy, 10, 0, Math.PI * 2); g.stroke();
    // Tiny Torii glyph
    g.strokeStyle = '#fff0f6';
    g.lineWidth = 2;
    g.beginPath();
    g.moveTo(vx - 6, vy - 3); g.lineTo(vx + 6, vy - 3);
    g.moveTo(vx - 4, vy - 3); g.lineTo(vx - 4, vy + 5);
    g.moveTo(vx + 4, vy - 3); g.lineTo(vx + 4, vy + 5);
    g.stroke();
    g.restore();

    // 1B. Aether Metropolis Crest — walled glass-district island in the Azure Lagoon
    {
      const mc = METROPOLIS;
      const [mx, my] = worldToMapPx(Math.max(mc.x, -520), mc.z, SIZE);
      g.save();
      g.fillStyle = 'rgba(110,236,255,0.16)';
      g.beginPath(); g.arc(mx, my, 16, 0, Math.PI * 2); g.fill();
      g.strokeStyle = 'rgba(120,244,255,0.85)';
      g.lineWidth = 1.8;
      g.beginPath(); g.arc(mx, my, 11.5, 0, Math.PI * 2); g.stroke();
      // Skyline glyph: three glass tower bars
      g.fillStyle = '#8ff4ff';
      g.strokeStyle = '#0d1530';
      g.lineWidth = 1.2;
      const bars = [[-4.6, 5, 2.2], [0.2, 8, 2.6], [4.6, 6, 2.2]];
      for (let b = 0; b < bars.length; b++) {
        const bx = bars[b][0], bh = bars[b][1], bw = bars[b][2];
        g.fillRect(mx + bx - bw / 2, my + 3 - bh, bw, bh);
        g.strokeRect(mx + bx - bw / 2, my + 3 - bh, bw, bh);
      }
      g.font = '700 9px "Segoe UI", Tahoma, sans-serif';
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      g.lineWidth = 3;
      g.strokeStyle = 'rgba(8,10,24,0.92)';
      g.strokeText('AETHER', mx, my + 15);
      g.fillStyle = '#bff8ff';
      g.fillText('AETHER', mx, my + 15);
      g.restore();
    }

    // 2. All Fast-Travel Aether Waypoints (clickable cyan-diamond shrines!)
    for (let i = 0; i < WAYPOINTS.length; i++) {
      const wp = WAYPOINTS[i];
      const [wx, wy] = worldToMapPx(wp.x, wp.z, SIZE);
      const isHov = hoveredItem && hoveredItem.kind === 'wp' && hoveredItem.data.id === wp.id;

      g.save();
      g.translate(wx, wy);
      // Pulsing cyan aura
      g.strokeStyle = isHov ? '#ffd77a' : `rgba(110,244,255,${(0.42 + 0.38 * pulse).toFixed(2)})`;
      g.lineWidth = isHov ? 2.6 : 1.6;
      g.beginPath();
      g.arc(0, 0, isHov ? 13 : 9.5 + pulse * 1.8, 0, Math.PI * 2);
      g.stroke();

      // 4-point Aether diamond
      const rad = isHov ? 8.5 : 6.8;
      g.fillStyle = isHov ? '#fff4b8' : '#74f4ff';
      g.strokeStyle = '#0d1530';
      g.lineWidth = 1.6;
      g.beginPath();
      g.moveTo(0, -rad);
      g.lineTo(rad * 0.78, 0);
      g.lineTo(0, rad);
      g.lineTo(-rad * 0.78, 0);
      g.closePath();
      g.fill();
      g.stroke();
      g.restore();
    }

    // 2B. All 7 Colossal Dimensional Realm Portals (Snow / Egypt / Ocean / Forest / Rice / Meadow + Celestia Grand Double Door!)
    const realmPortals = getRealmPortals();
    for (let i = 0; i < realmPortals.length; i++) {
      const rp = realmPortals[i];
      const [rx, ry] = worldToMapPx(rp.x, rp.z, SIZE);
      const isHov = hoveredItem && hoveredItem.kind === 'realm' && hoveredItem.data.id === rp.id;
      const isDoor = rp.id === 'celestia' || !!rp.requiresDoorOpen;
      const col = rp.hexCss || '#62e8ff';
      const sec = rp.secCss || '#ffffff';
      const lbl = rp.mapLabel || REALM_SHORT_LABELS[rp.id] || (rp.shortName || rp.id).toUpperCase();
      const lo = REALM_LABEL_OFFSETS[rp.id] || { dx: 0, dy: 20, align: 'center' };

      g.save();
      g.translate(rx, ry);
      // Outer luminous portal pulse halo
      g.fillStyle = 'rgba(10,16,38,0.84)';
      g.strokeStyle = isHov ? '#ffffff' : col;
      g.lineWidth = isHov ? 2.8 : 2.1;
      g.beginPath();
      g.arc(0, 0, isHov ? 14.0 : 11.6, 0, Math.PI * 2);
      g.fill();
      g.stroke();

      g.strokeStyle = sec;
      g.globalAlpha = 0.36 + 0.44 * pulse;
      g.lineWidth = 1.5;
      g.beginPath();
      g.arc(0, 0, 13.6 + pulse * 3.4, 0, Math.PI * 2);
      g.stroke();
      g.globalAlpha = 1;

      // Glowing vortex core inside portal archway
      g.fillStyle = col;
      g.globalAlpha = 0.74 + 0.24 * pulse;
      g.beginPath();
      g.ellipse(0, 0.5, 3.8, 5.4, 0, 0, Math.PI * 2);
      g.fill();
      g.globalAlpha = 1;

      // Sculpted monumental archway silhouette (twin pillars + curved arch)
      g.strokeStyle = '#ffffff';
      g.lineWidth = 2.0;
      g.beginPath();
      g.moveTo(-5.4, 5.4);
      g.lineTo(-5.4, -1.0);
      g.arc(0, -1.0, 5.4, Math.PI, 0, false);
      g.lineTo(5.4, 5.4);
      g.stroke();

      // Double-door split seam + golden door handles for Celestia Grand Dimensional Door
      if (isDoor) {
        g.strokeStyle = sec;
        g.lineWidth = 1.3;
        g.beginPath();
        g.moveTo(0, -4.6);
        g.lineTo(0, 5.4);
        g.stroke();
        g.fillStyle = sec;
        g.beginPath();
        g.arc(-1.8, 1.4, 1.0, 0, Math.PI * 2);
        g.arc(1.8, 1.4, 1.0, 0, Math.PI * 2);
        g.fill();
      }

      // Crown gem at top of arch
      g.fillStyle = sec;
      g.beginPath();
      g.arc(0, -7.2, 1.9, 0, Math.PI * 2);
      g.fill();

      // Non-overlapping short label with crisp dark outline
      g.font = '800 10px "Segoe UI", Tahoma, sans-serif';
      g.textAlign = lo.align;
      g.textBaseline = 'middle';
      g.lineWidth = 3.4;
      g.strokeStyle = 'rgba(8,10,24,0.96)';
      g.strokeText(lbl, lo.dx, lo.dy);
      g.fillStyle = sec;
      g.fillText(lbl, lo.dx, lo.dy);
      g.restore();
    }

    // 3. All 5 World Boss Lairs (live Alive Skull vs Defeated Crown badges!)
    for (let i = 0; i < BOSS_ARENAS.length; i++) {
      const ar = BOSS_ARENAS[i];
      const [ax, ay] = worldToMapPx(ar.x, ar.z, SIZE);
      const bs = findBossState(ar.id);
      const defeated = !!(bs && (bs.dead || bs.defeated || bs.hp <= 0));
      const isHov = hoveredItem && hoveredItem.kind === 'boss' && hoveredItem.data.id === ar.id;

      // Update sidebar tracker status cleanly without DOM thrash
      const cardRef = bossCardEls[i];
      if (cardRef) {
        const statusTxt = defeated
          ? '♛ Defeated'
          : bs && bs.engaged && bs.maxHp
            ? `⚔ ${Math.round((bs.hp / bs.maxHp) * 100)}% HP`
            : '☠ Awaiting';
        if (cardRef.lastText !== statusTxt) {
          cardRef.lastText = statusTxt;
          cardRef.statEl.textContent = statusTxt;
          cardRef.statEl.style.color = defeated ? '#7affb2' : '#ffd77a';
        }
      }

      g.save();
      g.translate(ax, ay);
      // Outer boss territory pulse ring
      g.fillStyle = defeated ? 'rgba(84,235,160,0.22)' : 'rgba(20,10,36,0.72)';
      g.strokeStyle = defeated ? '#7affb2' : isHov ? '#ffffff' : ar.hexStr;
      g.lineWidth = isHov ? 3.2 : 2.3;
      g.beginPath();
      g.arc(0, 0, isHov ? 15.5 : 13.0, 0, Math.PI * 2);
      g.fill();
      g.stroke();

      if (!defeated) {
        g.strokeStyle = `rgba(255,98,98,${(0.32 + 0.45 * pulse).toFixed(2)})`;
        g.lineWidth = 1.6;
        g.beginPath();
        g.arc(0, 0, 15.5 + pulse * 3.5, 0, Math.PI * 2);
        g.stroke();
      }

      // Badge glyph: Skull (alive) or Crown (defeated)
      g.font = '700 14px "Segoe UI Emoji", "Segoe UI Symbol", sans-serif';
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      g.fillStyle = defeated ? '#9effc8' : '#ffe8a8';
      g.fillText(defeated ? '♛' : '☠', 0, 1);

      // Boss short label & difficulty stars underneath
      const shortBoss = ar.bossName.includes('·') ? ar.bossName.split('·')[1].trim() : ar.bossName;
      g.font = '700 10.5px "Segoe UI", Tahoma, sans-serif';
      g.lineWidth = 3;
      g.strokeStyle = 'rgba(8,10,24,0.92)';
      g.strokeText(shortBoss, 0, 22);
      g.fillStyle = '#ffffff';
      g.fillText(shortBoss, 0, 22);
      g.restore();
    }

    // 4. Roaming Dragons
    if (Array.isArray(dragons)) {
      for (let i = 0; i < dragons.length; i++) {
        const dr = dragons[i];
        if (!dr || !dr.active || dr.dying > 0 || !dr.pos) continue;
        const [dx, dy] = worldToMapPx(dr.pos.x, dr.pos.z, SIZE);
        g.save();
        g.translate(dx, dy);
        g.fillStyle = dr.variant === 'crimson' ? '#ff6438' : '#66f0ff';
        g.strokeStyle = '#ffd77a';
        g.lineWidth = 1.6;
        g.beginPath();
        g.moveTo(0, -6); g.lineTo(5.5, 0); g.lineTo(0, 6); g.lineTo(-5.5, 0);
        g.closePath();
        g.fill();
        g.stroke();
        g.restore();
      }
    }

    // 5. Active Story Objective Star (★)
    if (storyObj && storyObj.active && Number.isFinite(storyObj.x) && Number.isFinite(storyObj.z)) {
      const [sx, sy] = worldToMapPx(storyObj.x, storyObj.z, SIZE);
      g.save();
      drawStar(g, sx, sy, 9.5 * (0.9 + 0.14 * pulse), 4.2);
      g.fillStyle = '#ffe478';
      g.strokeStyle = '#14102a';
      g.lineWidth = 1.5;
      g.fill();
      g.stroke();
      g.restore();
    }

    for (const relic of relics) {
      const [x, y] = worldToMapPx(relic.x, relic.z, SIZE);
      const hovered = hoveredItem?.kind === 'relic' && hoveredItem.data.id === relic.id;
      drawRelicSeal(g, x, y, relic, hovered, pulse);
    }

    // 5B. Featured Overworld Hero NPC Pins (subtle teal-gold dots)
    for (let i = 0; i < FEATURED_WORLD_NPCS.length; i++) {
      const npc = FEATURED_WORLD_NPCS[i];
      const [nx, ny] = worldToMapPx(npc.mapX, npc.mapZ, SIZE);
      const isHov = hoveredItem && hoveredItem.kind === 'wnpc' && hoveredItem.data.id === npc.id;
      g.save();
      g.translate(nx, ny);
      if (isHov) {
        g.strokeStyle = 'rgba(255,226,138,0.88)';
        g.lineWidth = 1.8;
        g.beginPath();
        g.arc(0, 0, 8.2, 0, Math.PI * 2);
        g.stroke();
      }
      g.fillStyle = isHov ? '#fff2b8' : '#6af2df';
      g.strokeStyle = isHov ? '#ffd77a' : 'rgba(255,215,122,0.92)';
      g.lineWidth = isHov ? 2.0 : 1.5;
      g.beginPath();
      g.arc(0, 0, isHov ? 5.2 : 4.0, 0, Math.PI * 2);
      g.fill();
      g.stroke();
      g.fillStyle = '#0d1530';
      g.beginPath();
      g.arc(0, 0, isHov ? 1.6 : 1.2, 0, Math.PI * 2);
      g.fill();
      g.restore();
    }

    if (routeBox) {
      const route = ctx.getRoute?.();
      let label = 'Click open ground to place a pin. Hold Shift + Click to pin on a marker.';
      if (route) {
        const outside = Math.max(Math.abs(route.x),Math.abs(route.z)) > MAP_WORLD_HALF;
        const dist = playerPos && !route.away ? Math.round(Math.hypot(route.x-playerPos.x,route.z-playerPos.z))+' m' : 'Mainland';
        label = route.name+' · '+(route.ready?'Claim reward with F2':dist);
        if (outside && !route.ready) label += ' · Outside map bounds, pick Aether Metro';
        if (!route.ready) {
          const [rx,ry] = worldToMapPx(route.x,route.z,SIZE);
          const x=clamp(rx,15,SIZE-15),y=clamp(ry,15,SIZE-15);
          g.save();
          if(playerPos&&!route.away) {
            const [sx,sy] = worldToMapPx(playerPos.x,playerPos.z,SIZE);
            g.beginPath();g.moveTo(sx,sy);g.lineTo(x,y);
            g.lineWidth=5;g.strokeStyle='#06203a99';g.stroke();
            g.setLineDash([8,6]);g.lineDashOffset=-now*16;
            g.lineWidth=2.5;g.strokeStyle='#89ffef';g.stroke();g.setLineDash([]);
          }
          g.translate(x,y);
          g.beginPath();g.arc(0,0,12+pulse*4,0,Math.PI*2);
          g.lineWidth=2;g.strokeStyle='#75ffea';g.stroke();
          g.rotate(Math.PI/4);g.fillStyle='#0b2144';g.fillRect(-8,-8,16,16);
          g.strokeRect(-8,-8,16,16);g.fillStyle='#93fff4';g.fillRect(-4,-4,8,8);
          g.restore();
        }
      }
      if(routeBox.firstElementChild.textContent!==label)routeBox.firstElementChild.textContent=label;
      routeBox.lastElementChild.hidden=!route;
    }

    // 6. Live Position Arrow + Radar Pulse
    if (playerPos && Number.isFinite(playerPos.x) && Number.isFinite(playerPos.z)) {
      const [px, py] = worldToMapPx(playerPos.x, playerPos.z, SIZE);
      const activeRealm = typeof ctx.getActiveRealm === 'function' ? ctx.getActiveRealm() : null;
      const zIdx = expandedZoneAt(playerPos.x, playerPos.z);
      const b = BIOMES[zIdx] || BIOMES[0];
      const nextLoc = activeRealm
        ? `Location: ${(activeRealm.shortName || activeRealm.id).toUpperCase()} · ${activeRealm.name}`
        : `Location: ${b.name} (${Math.round(playerPos.x)}m, ${Math.round(playerPos.z)}m)`;
      if (locInfo.textContent !== nextLoc) locInfo.textContent = nextLoc;

      // In Three.js: face=0 faces +Z (South/Down on map), face=PI faces -Z (North/Up on map),
      // face=+PI/2 faces +X (East/Right). Canvas arrow pointing Up (-Y) rotated by (PI - playerFace)!
      const arrowRot = Math.PI - (Number.isFinite(playerFace) ? playerFace : 0);
      g.save();
      g.translate(px, py);
      g.strokeStyle = `rgba(255,215,122,${(0.45 + 0.45 * pulse).toFixed(2)})`;
      g.lineWidth = 2;
      g.beginPath();
      g.arc(0, 0, 11 + pulse * 4, 0, Math.PI * 2);
      g.stroke();

      g.rotate(arrowRot);
      g.fillStyle = '#ffd77a';
      g.strokeStyle = '#ffffff';
      g.lineWidth = 2;
      g.beginPath();
      g.moveTo(0, -10.5);
      g.lineTo(-7, 7.5);
      g.lineTo(0, 4.2);
      g.lineTo(7, 7.5);
      g.closePath();
      g.fill();
      g.stroke();
      g.restore();
    }
  }

  function dispose() {
    canvas.removeEventListener('mousemove', onMouseMove);
    canvas.removeEventListener('mouseleave', onMouseLeave);
    canvas.removeEventListener('click', onCanvasClick);
    modal.removeEventListener('click', onModalBackdropClick);
    if (modal.parentNode) modal.parentNode.removeChild(modal);
  }

  return {
    toggle,
    isOpen: () => isMapOpen,
    render,
    fastTravelTo,
    dispose,
  };
}
