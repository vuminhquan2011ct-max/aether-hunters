#!/usr/bin/env node
/**
 * Offline Sonar Titan GLB Optimization & 20-Bone Rigging Pipeline
 * (Three.js r170 native SkinnedMesh PBR, <= 5.0 MB)
 *
 * Strictly read-only on raw source GLB:
 *   - d:\Game xin\models\battle-armour_sonar_titan__virlance.glb
 *
 * Generates:
 *   - d:\Game xin\models\bosses\sonar_titan.glb
 *   - d:\Game xin\models\bosses\manifest.json
 *
 * Usage:
 *   node scripts/optimize_sonar_titan.mjs
 */

import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, "..");
const SRC_GLB = path.join(ROOT_DIR, "models", "battle-armour_sonar_titan__virlance.glb");
const OUT_DIR = path.join(ROOT_DIR, "models", "bosses");
const OUT_GLB = path.join(OUT_DIR, "sonar_titan.glb");
const OUT_MANIFEST = path.join(OUT_DIR, "manifest.json");
const PY_TEX_HELPER = path.join(__dirname, "optimize_sonar_titan_textures.py");

// glTF 2.0 constants
const GLB_MAGIC = 0x46546c67; // "glTF"
const GLB_VERSION = 2;
const CHUNK_JSON = 0x4e4f534a; // "JSON"
const CHUNK_BIN = 0x004e4942; // "BIN\0"

const COMP_BYTE = 5120;
const COMP_UBYTE = 5121;
const COMP_SHORT = 5122;
const COMP_USHORT = 5123;
const COMP_UINT = 5125;
const COMP_FLOAT = 5126;

const TARGET_ARRAY_BUFFER = 34962;
const TARGET_ELEMENT_ARRAY_BUFFER = 34963;

const TYPE_NUM_COMPS = {
  SCALAR: 1,
  VEC2: 2,
  VEC3: 3,
  VEC4: 4,
  MAT2: 4,
  MAT3: 9,
  MAT4: 16,
};

const COMP_BYTE_SIZE = {
  [COMP_BYTE]: 1,
  [COMP_UBYTE]: 1,
  [COMP_SHORT]: 2,
  [COMP_USHORT]: 2,
  [COMP_UINT]: 4,
  [COMP_FLOAT]: 4,
};

// Feet-midpoint centering offsets (verified against raw soles after n[0] bake;
// dy is computed dynamically as -rawMinY so minY === 0.000000 exact)
const PIVOT_DX = -0.0103;
const PIVOT_DZ = -0.0487;

// Microscopic bloat meshes to prune completely:
// - m[27..35]: 139,036 tris inside a 2.8cm collar dot + 13 sub-mm origin cubes
// - m[40]: 5,136 tris microscopic chin spec
const PRUNE_MESHES = new Set([27, 28, 29, 30, 31, 32, 33, 34, 35, 40]);

// Over-dense speaker grilles, face speaker disc, and sub-cm back-jetpack/vent micro-detail
// Grid cell sizes are in upright meters (calibrated to preserve exact silhouettes & UVs)
const DECIMATE_CONFIG = {
  0:  { cellSize: 0.0060, normalBuckets: false, label: "face_speaker_disc" },   // 22,644 -> ~2.0k tris
  43: { cellSize: 0.0094, normalBuckets: false, label: "abdomen_speaker" },     // 16,978 -> ~1.6k tris
  44: { cellSize: 0.0172, normalBuckets: false, label: "chest_speaker_main" },  // 16,978 -> ~1.6k tris
  45: { cellSize: 0.0070, normalBuckets: false, label: "knee_R_speaker" },      // 16,978 -> ~1.6k tris
  46: { cellSize: 0.0070, normalBuckets: false, label: "knee_L_speaker" },      // 16,978 -> ~1.6k tris
  47: { cellSize: 0.0126, normalBuckets: false, label: "chest_speaker_upper" }, // 16,978 -> ~1.6k tris
  20: { cellSize: 0.0068, normalBuckets: false, label: "jetpack_micro_clean" }, // 26,862 -> ~20k tris, ~8k verts
  50: { cellSize: 0.0045, normalBuckets: false, label: "cannon_vent_rings" },   //  3,600 -> ~1.2k tris
};

// Exact 20-bone skeleton hierarchy (matching #259 / #260)
const SKELETON_JOINTS = [
  { name: "root",       parent: -1, pos: [ 0.00, 0.00,  0.00] }, // 0
  { name: "pelvis",     parent:  0, pos: [ 0.00, 0.86, -0.02] }, // 1
  { name: "spine",      parent:  1, pos: [ 0.00, 1.04, -0.02] }, // 2
  { name: "chest",      parent:  2, pos: [ 0.00, 1.26, -0.02] }, // 3
  { name: "neck",       parent:  3, pos: [ 0.00, 1.42,  0.00] }, // 4
  { name: "head",       parent:  4, pos: [ 0.00, 1.54,  0.01] }, // 5
  { name: "shoulder_L", parent:  3, pos: [ 0.31, 1.32, -0.02] }, // 6
  { name: "elbow_L",    parent:  6, pos: [ 0.40, 1.03,  0.00] }, // 7
  { name: "wrist_L",    parent:  7, pos: [ 0.44, 0.76,  0.10] }, // 8
  { name: "shoulder_R", parent:  3, pos: [-0.31, 1.32, -0.02] }, // 9
  { name: "elbow_R",    parent:  9, pos: [-0.40, 1.03,  0.00] }, // 10
  { name: "wrist_R",    parent: 10, pos: [-0.44, 0.76,  0.10] }, // 11
  { name: "cannons_L",  parent:  3, pos: [ 0.34, 1.44, -0.18] }, // 12
  { name: "cannons_R",  parent:  3, pos: [-0.34, 1.44, -0.18] }, // 13
  { name: "hip_L",      parent:  1, pos: [ 0.19, 0.78, -0.02] }, // 14
  { name: "knee_L",     parent: 14, pos: [ 0.21, 0.44, -0.01] }, // 15
  { name: "ankle_L",    parent: 15, pos: [ 0.21, 0.09,  0.00] }, // 16
  { name: "hip_R",      parent:  1, pos: [-0.19, 0.78, -0.02] }, // 17
  { name: "knee_R",     parent: 17, pos: [-0.21, 0.44, -0.01] }, // 18
  { name: "ankle_R",    parent: 18, pos: [-0.21, 0.09,  0.00] }, // 19
];

const J = Object.fromEntries(SKELETON_JOINTS.map((j, i) => [j.name, i]));

// Texture re-encoding settings (all 15 source images are 100% opaque RGB)
const IMAGE_OPT_CONFIG = {
  0:  { maxSize: 512,  quality: 82, subsampling: 2, name: "armor_plates_albedo" },
  1:  { maxSize: 512,  quality: 82, subsampling: 2, name: "cannon_metal_albedo" },
  2:  { maxSize: 512,  quality: 82, subsampling: 2, name: "shoulder_fins_albedo" },
  3:  { maxSize: 512,  quality: 82, subsampling: 2, name: "speaker_grille_albedo" },
  4:  { maxSize: 512,  quality: 82, subsampling: 2, name: "dark_trim_albedo" },
  5:  { maxSize: 512,  quality: 82, subsampling: 2, name: "blade_metal_albedo" },
  6:  { maxSize: 512,  quality: 82, subsampling: 2, name: "head_shell_albedo" },
  7:  { maxSize: 512,  quality: 82, subsampling: 2, name: "neck_metal_albedo" },
  8:  { maxSize: 512,  quality: 82, subsampling: 2, name: "shoulder_rail_albedo" },
  9:  { maxSize: 512,  quality: 82, subsampling: 2, name: "jetpack_albedo" },
  10: { maxSize: 512,  quality: 86, subsampling: 0, name: "blade_plasma_albedo" },
  11: { maxSize: 1024, quality: 82, subsampling: 2, name: "carbon_armor_albedo" },
  12: { maxSize: 1024, quality: 86, subsampling: 0, name: "carbon_armor_emissive" },
  13: { maxSize: 1024, quality: 82, subsampling: 0, name: "carbon_armor_normal" },
  14: { maxSize: 512,  quality: 82, subsampling: 2, name: "core_frame_albedo" },
};

// Semantic names for deduplicated materials keyed by representative source material index
const SEMANTIC_MAT_BY_SRC = {
  2:  { name: "titan_cannon_metal",          isMetal: true,  isEmissive: false },
  3:  { name: "titan_cannon_metal",          isMetal: true,  isEmissive: false },
  5:  { name: "titan_cannon_metal",          isMetal: true,  isEmissive: false },
  6:  { name: "titan_cannon_metal",          isMetal: true,  isEmissive: false },
  30: { name: "titan_cannon_metal",          isMetal: true,  isEmissive: false },
  17: { name: "titan_dark_trim_metal",       isMetal: true,  isEmissive: false },
  18: { name: "titan_dark_trim_metal",       isMetal: true,  isEmissive: false },
  19: { name: "titan_dark_trim_metal",       isMetal: true,  isEmissive: false },
  8:  { name: "titan_shoulder_fin_metal",    isMetal: true,  isEmissive: false },
  9:  { name: "titan_shoulder_fin_metal",    isMetal: true,  isEmissive: false },
  10: { name: "titan_shoulder_fin_metal",    isMetal: true,  isEmissive: false },
  31: { name: "titan_neck_collar",           isMetal: false, isEmissive: false },
  35: { name: "titan_carbon_armor_emissive", isMetal: true,  isEmissive: true  },
  36: { name: "titan_chest_core_emissive",   isMetal: false, isEmissive: true  },
  33: { name: "titan_jetpack_metal",         isMetal: true,  isEmissive: false },
  29: { name: "titan_head_visor_metal",      isMetal: true,  isEmissive: false },
  37: { name: "titan_core_frame_metal",      isMetal: true,  isEmissive: false },
  38: { name: "titan_core_frame_metal",      isMetal: true,  isEmissive: false },
  1:  { name: "titan_limb_plates_metal",     isMetal: true,  isEmissive: false },
  4:  { name: "titan_speaker_core_emissive", isMetal: false, isEmissive: true  },
  23: { name: "titan_blade_steel_metal",     isMetal: true,  isEmissive: false },
  12: { name: "titan_speaker_grille_metal",  isMetal: true,  isEmissive: false },
  34: { name: "titan_blade_plasma_emissive", isMetal: false, isEmissive: true  },
  39: { name: "titan_cannon_vents_emissive", isMetal: false, isEmissive: true  },
  32: { name: "titan_shoulder_rail_metal",   isMetal: true,  isEmissive: false },
  40: { name: "titan_cannon_ring_metal",     isMetal: true,  isEmissive: false },
};

// ---------------------------------------------------------------------------
// Math & Utility Helpers
// ---------------------------------------------------------------------------

function clamp(v, lo, hi) {
  return v < lo ? lo : v > hi ? hi : v;
}

function smoothstep(edge0, edge1, x) {
  if (Math.abs(edge1 - edge0) < 1e-9) return x >= edge1 ? 1 : 0;
  const t = clamp((x - edge0) / (edge1 - edge0), 0, 1);
  return t * t * (3 - 2 * t);
}

function quantizeWeightsU8(pairs) {
  // pairs: Array of [jointIndex, weight] (can be any length; top 4 kept)
  const merged = new Map();
  for (const [ji, w] of pairs) {
    if (!Number.isFinite(w) || w <= 1e-7) continue;
    merged.set(ji, (merged.get(ji) || 0) + w);
  }
  const sorted = [...merged.entries()].sort((a, b) => b[1] - a[1]).slice(0, 4);
  if (sorted.length === 0) return { j: [0, 0, 0, 0], w: [255, 0, 0, 0] };

  const sum = sorted.reduce((s, e) => s + e[1], 0);
  const scaled = [0, 0, 0, 0];
  const joints = [0, 0, 0, 0];
  for (let i = 0; i < sorted.length; i++) {
    joints[i] = sorted[i][0];
    scaled[i] = (sorted[i][1] / sum) * 255;
  }
  const floors = scaled.map((v) => Math.floor(v));
  let rem = 255 - (floors[0] + floors[1] + floors[2] + floors[3]);
  if (rem > 0) {
    const order = [0, 1, 2, 3].sort((a, b) => (scaled[b] - floors[b]) - (scaled[a] - floors[a]));
    for (let k = 0; k < rem; k++) floors[order[k]] += 1;
  }
  // Zero out unused joint indices where quantized weight became 0
  for (let i = 0; i < 4; i++) {
    if (floors[i] === 0) joints[i] = 0;
  }
  return { j: joints, w: floors };
}

function runPythonHelper(payload) {
  const candidates = process.platform === "win32"
    ? [["py", ["-3.11", PY_TEX_HELPER]], ["python", [PY_TEX_HELPER]]]
    : [["python3", [PY_TEX_HELPER]], ["python", [PY_TEX_HELPER]]];

  let lastErr = null;
  for (const [cmd, args] of candidates) {
    const res = spawnSync(cmd, args, {
      input: JSON.stringify(payload),
      encoding: "utf8",
      maxBuffer: 64 * 1024 * 1024,
    });
    if (!res.error && res.status === 0) {
      return JSON.parse(res.stdout);
    }
    lastErr = res.error ? res.error.message : `exit=${res.status}: ${res.stderr}`;
  }
  throw new Error(`Python Pillow helper failed: ${lastErr}`);
}

// ---------------------------------------------------------------------------
// GLB Reader (strictly read-only)
// ---------------------------------------------------------------------------

function loadGlb(fullPath) {
  const buf = fs.readFileSync(fullPath);
  if (buf.length < 20) throw new Error(`Invalid GLB (too short): ${fullPath}`);
  const magic = buf.readUInt32LE(0);
  const version = buf.readUInt32LE(4);
  const declaredLen = buf.readUInt32LE(8);
  if (magic !== GLB_MAGIC || version !== GLB_VERSION) {
    throw new Error(`Invalid GLB header in ${fullPath}`);
  }
  if (declaredLen !== buf.length) {
    throw new Error(`GLB length mismatch: header=${declaredLen} actual=${buf.length}`);
  }

  const jsonLen = buf.readUInt32LE(12);
  const jsonType = buf.readUInt32LE(16);
  if (jsonType !== CHUNK_JSON) throw new Error(`Missing JSON chunk in ${fullPath}`);
  const gltf = JSON.parse(buf.subarray(20, 20 + jsonLen).toString("utf8"));

  const binHdrOff = 20 + jsonLen;
  const binLen = buf.readUInt32LE(binHdrOff);
  const binType = buf.readUInt32LE(binHdrOff + 4);
  if (binType !== CHUNK_BIN) throw new Error(`Missing BIN chunk in ${fullPath}`);
  const binOffsetInFile = binHdrOff + 8;
  const bin = buf.subarray(binOffsetInFile, binOffsetInFile + binLen);

  return { fullPath, bytes: buf.length, gltf, bin, binOffsetInFile };
}

function readScalarComp(bin, offset, compType, normalized) {
  let v;
  switch (compType) {
    case COMP_FLOAT:  return bin.readFloatLE(offset);
    case COMP_UINT:   v = bin.readUInt32LE(offset); return normalized ? v / 4294967295 : v;
    case COMP_USHORT: v = bin.readUInt16LE(offset); return normalized ? v / 65535 : v;
    case COMP_SHORT:  v = bin.readInt16LE(offset);  return normalized ? Math.max(v / 32767, -1) : v;
    case COMP_UBYTE:  v = bin.readUInt8(offset);    return normalized ? v / 255 : v;
    case COMP_BYTE:   v = bin.readInt8(offset);     return normalized ? Math.max(v / 127, -1) : v;
    default: throw new Error(`Unsupported componentType ${compType}`);
  }
}

function readAccessorFloat32(src, accIdx) {
  const acc = src.gltf.accessors[accIdx];
  if (acc.sparse) throw new Error(`Sparse accessor ${accIdx} not supported`);
  const nc = TYPE_NUM_COMPS[acc.type];
  const csz = COMP_BYTE_SIZE[acc.componentType];
  const bv = src.gltf.bufferViews[acc.bufferView];
  const baseOff = (bv.byteOffset || 0) + (acc.byteOffset || 0);
  const stride = bv.byteStride || nc * csz;
  const norm = Boolean(acc.normalized);
  const out = new Float32Array(acc.count * nc);
  if (acc.componentType === COMP_FLOAT && stride === nc * 4) {
    for (let i = 0; i < acc.count * nc; i++) out[i] = src.bin.readFloatLE(baseOff + i * 4);
    return out;
  }
  for (let i = 0; i < acc.count; i++) {
    const eo = baseOff + i * stride;
    for (let c = 0; c < nc; c++) {
      out[i * nc + c] = readScalarComp(src.bin, eo + c * csz, acc.componentType, norm);
    }
  }
  return out;
}

function readAccessorUint32(src, accIdx) {
  const acc = src.gltf.accessors[accIdx];
  const nc = TYPE_NUM_COMPS[acc.type];
  const csz = COMP_BYTE_SIZE[acc.componentType];
  const bv = src.gltf.bufferViews[acc.bufferView];
  const baseOff = (bv.byteOffset || 0) + (acc.byteOffset || 0);
  const stride = bv.byteStride || nc * csz;
  const out = new Uint32Array(acc.count * nc);
  for (let i = 0; i < acc.count; i++) {
    const eo = baseOff + i * stride;
    for (let c = 0; c < nc; c++) {
      out[i * nc + c] = readScalarComp(src.bin, eo + c * csz, acc.componentType, false);
    }
  }
  return out;
}

// ---------------------------------------------------------------------------
// Connected Component (Island) Decomposition & Anatomical Classifier
// ---------------------------------------------------------------------------

function extractIslands(pos, idx) {
  const nV = pos.length / 3;
  const nT = idx.length / 3;
  const posMap = new Map();
  const vToRep = new Int32Array(nV);
  let nRep = 0;
  for (let i = 0; i < nV; i++) {
    const k = `${Math.round(pos[i * 3] * 2000)},${Math.round(pos[i * 3 + 1] * 2000)},${Math.round(pos[i * 3 + 2] * 2000)}`;
    let r = posMap.get(k);
    if (r === undefined) { r = nRep++; posMap.set(k, r); }
    vToRep[i] = r;
  }

  const parent = new Int32Array(nRep);
  for (let i = 0; i < nRep; i++) parent[i] = i;
  const find = (a) => { while (parent[a] !== a) { parent[a] = parent[parent[a]]; a = parent[a]; } return a; };
  const union = (a, b) => { a = find(a); b = find(b); if (a !== b) parent[a] = b; };

  for (let t = 0; t < nT; t++) {
    const a = vToRep[idx[t * 3]];
    const b = vToRep[idx[t * 3 + 1]];
    const c = vToRep[idx[t * 3 + 2]];
    union(a, b);
    union(b, c);
  }

  const islands = new Map();
  const triIsland = new Int32Array(nT);
  const rootToId = new Map();
  let nextId = 0;

  for (let t = 0; t < nT; t++) {
    const i0 = idx[t * 3], i1 = idx[t * 3 + 1], i2 = idx[t * 3 + 2];
    const root = find(vToRep[i0]);
    let id = rootToId.get(root);
    if (id === undefined) {
      id = nextId++;
      rootToId.set(root, id);
      islands.set(id, {
        id,
        tris: 0,
        area: 0,
        minX: 1e9, maxX: -1e9,
        minY: 1e9, maxY: -1e9,
        minZ: 1e9, maxZ: -1e9,
        sx: 0, sy: 0, sz: 0,
        cx: 0, cy: 0, cz: 0,
      });
    }
    triIsland[t] = id;
    const isl = islands.get(id);
    isl.tris++;
    const x0 = pos[i0 * 3], y0 = pos[i0 * 3 + 1], z0 = pos[i0 * 3 + 2];
    const x1 = pos[i1 * 3], y1 = pos[i1 * 3 + 1], z1 = pos[i1 * 3 + 2];
    const x2 = pos[i2 * 3], y2 = pos[i2 * 3 + 1], z2 = pos[i2 * 3 + 2];
    const ux = x1 - x0, uy = y1 - y0, uz = z1 - z0;
    const vx = x2 - x0, vy = y2 - y0, vz = z2 - z0;
    isl.area += 0.5 * Math.hypot(uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx);
    for (const [x, y, z] of [[x0, y0, z0], [x1, y1, z1], [x2, y2, z2]]) {
      if (x < isl.minX) isl.minX = x;
      if (x > isl.maxX) isl.maxX = x;
      if (y < isl.minY) isl.minY = y;
      if (y > isl.maxY) isl.maxY = y;
      if (z < isl.minZ) isl.minZ = z;
      if (z > isl.maxZ) isl.maxZ = z;
    }
    isl.sx += (x0 + x1 + x2) / 3;
    isl.sy += (y0 + y1 + y2) / 3;
    isl.sz += (z0 + z1 + z2) / 3;
  }

  for (const isl of islands.values()) {
    isl.cx = isl.sx / isl.tris;
    isl.cy = isl.sy / isl.tris;
    isl.cz = isl.sz / isl.tris;
  }

  // Assign each vertex the island of its incident triangles
  const vertIsland = new Int32Array(nV);
  vertIsland.fill(-1);
  for (let t = 0; t < nT; t++) {
    const id = triIsland[t];
    vertIsland[idx[t * 3]] = id;
    vertIsland[idx[t * 3 + 1]] = id;
    vertIsland[idx[t * 3 + 2]] = id;
  }

  return { islands, vertIsland, triIsland };
}

/**
 * Classifies each anatomical island BEFORE per-vertex smooth blending.
 * Ensures zero cross-limb bleeding, 100% rigid forearm blades, isolated head,
 * clean shoulder cannons, and tear-free trenchcoat/skirt deformation.
 */
function classifyIsland(mi, isl) {
  const { cx, cy, cz, minX, maxX, minY, maxY, minZ, maxZ } = isl;
  const sideL = cx >= 0;

  // 1. Head / Face / Neck meshes
  if (mi === 0 || mi === 19 || mi === 22) return "head";
  if (mi === 12) return "neck";

  // 2. Chest core & chest/abdomen speaker grilles
  if (mi === 18 || mi === 26 || mi === 52) return "chest_rigid";
  if (mi === 44 || mi === 47) return "chest_torso";
  if (mi === 43) return "abdomen_torso";
  if (mi === 45) return "knee_speaker_R";
  if (mi === 46) return "knee_speaker_L";

  // 3. Speaker-core emissives (m[41]: face eye, abdomen core, 2 knee cores)
  if (mi === 41) {
    if (cy > 1.35) return "head";
    if (cy > 0.85) return "abdomen_torso";
    return sideL ? "knee_speaker_L" : "knee_speaker_R";
  }

  // 4. Twin curved forearm blades vs crossed back blade-wings (m[42, 49])
  if (mi === 42 || mi === 49) {
    if (cy < 0.90 && maxZ > 0.15) {
      return sideL ? "blade_L" : "blade_R";
    }
    // Crossed red/orange back fins behind jetpack (z ≈ -0.33): bind to chest (zero center tear)
    return "chest_rigid";
  }

  // 5. Jetpack + wings (m[20]), horizontal shoulder rails (m[51]),
  //    shoulder-collar heat-sink fins (m[2,8,10,11,13,14,15,17,21,24]), center back fins (m[5,25])
  if (mi === 20) return "jetpack";
  if (mi === 51) return "chest_rigid";
  if (mi === 2 || mi === 8 || mi === 10 || mi === 11 || mi === 13 ||
      mi === 14 || mi === 15 || mi === 17 || mi === 21 || mi === 24 ||
      mi === 5 || mi === 25) {
    return "chest_rigid";
  }

  // 6. Outer shoulder-cannon fins (m[3,4,6,7,9,23])
  if (mi === 4 || mi === 9 || mi === 23) return "cannon_fin_L";
  if (mi === 3 || mi === 6 || mi === 7) return "cannon_fin_R";

  // 7. Four shoulder sonar cannons + 2 chest pistons + 2 shin pistons (m[1,37,38,39,50,53])
  if (mi === 1) return "cannon_L";
  if (mi === 39) return "cannon_R";
  if (mi === 37 || mi === 38 || mi === 50 || mi === 53) {
    if (cy < 0.55) return sideL ? "leg_L" : "leg_R";
    if (cz < -0.10 && cy > 1.05) return sideL ? "cannon_L" : "cannon_R";
    return "chest_torso";
  }

  // 8. Arm & Leg armored wrap-plates (m[36, 48])
  if (mi === 36 || mi === 48) {
    if (cy > 0.68 && Math.abs(cx) > 0.22) {
      return sideL ? "arm_L" : "arm_R";
    }
    // Rigid lower-leg shin armor plates (cy < 0.45, minY < 0.28): keep crisp on knee->ankle so long plates don't fold across knee
    if (cy < 0.45 && minY < 0.28) {
      return sideL ? "shin_plate_L" : "shin_plate_R";
    }
    return sideL ? "leg_L" : "leg_R";
  }

  // 9. Hero main carbon-armor body mesh (m[16]: 39 crisp anatomical islands!)
  if (mi === 16) {
    // Central torso + upper thighs continuous shell (island [0])
    if (minY < 0.50 && maxY > 1.40) return "body_core_m16";

    // Full left/right arm shells (islands [1], [2])
    if (minY < 0.75 && maxY > 1.30 && Math.abs(cx) > 0.25) {
      return sideL ? "arm_L" : "arm_R";
    }

    // Back trenchcoat (island [3]: crosses x=0 at rear z<-0.13)
    if (minX < -0.10 && maxX > 0.10 && maxY < 1.15 && cz < -0.10) {
      return "coat_back";
    }

    // Front center loincloth/tabard (island [4]: crosses x=0 at front z>0)
    if (minX < -0.05 && maxX > 0.04 && maxY < 1.15 && cz > 0.0) {
      return "coat_front";
    }

    // Side waist/hip armor skirts (islands [5, 6]: y=0.68..1.12, |cx|<0.18)
    if (minY > 0.62 && maxY < 1.16 && Math.abs(cx) < 0.18) {
      return sideL ? "hip_skirt_L" : "hip_skirt_R";
    }

    // Side trenchcoat tails (islands [11, 14]: y=0.25..1.04, |cx|>0.15)
    if (minY < 0.35 && maxY > 0.95 && Math.abs(cx) > 0.15) {
      return sideL ? "coat_side_L" : "coat_side_R";
    }

    // Shoulder pauldrons (islands [9, 10]) & upper shoulder caps (islands [17, 18])
    if (minY > 1.18 && maxY < 1.50 && Math.abs(cx) > 0.22) {
      return sideL ? "pauldron_L" : "pauldron_R";
    }
    if (minY > 1.30 && maxY > 1.50 && Math.abs(cx) > 0.22) {
      return sideL ? "shoulder_cap_L" : "shoulder_cap_R";
    }

    // Upper back neck-collar armor behind head (islands [21,26,27,36,37,38])
    if (minY > 1.20 && cz < -0.10) {
      return "chest_rigid";
    }

    // Forearm/elbow/wrist armor pieces (islands [12,13,19,20,32,33,34,35])
    if (minY > 0.62 && maxY < 1.25 && Math.abs(cx) > 0.26) {
      return sideL ? "arm_L" : "arm_R";
    }

    // Boots/feet, shins, knee guards (islands [7,8,15,16,22,23,24,25,28,29,30,31])
    if (maxY < 0.68) {
      return sideL ? "leg_L" : "leg_R";
    }

    return "chest_torso";
  }

  return "chest_torso";
}

/**
 * Computes smooth, normalized skinning weights for a vertex (x, y, z) given its
 * island anatomical region. Returns `{ j: [u8,u8,u8,u8], w: [u8,u8,u8,u8] }` with sum(w) === 255.
 */
function computeVertexWeights(region, x, y, z) {
  // Helper: smooth torso spine chain (pelvis 0.86 -> spine 1.04 -> chest 1.26)
  const torsoChain = (vy) => {
    const tSpine = smoothstep(0.86, 1.04, vy);
    const tChest = smoothstep(1.06, 1.24, vy);
    const wPelvis = 1 - tSpine;
    const wSpine = tSpine * (1 - tChest);
    const wChest = tSpine * tChest;
    return [[J.pelvis, wPelvis], [J.spine, wSpine], [J.chest, wChest]];
  };

  // Helper: smooth arm chain (chest -> shoulder -> elbow -> wrist)
  const armChain = (isL, vx, vy) => {
    const jSh = isL ? J.shoulder_L : J.shoulder_R;
    const jEl = isL ? J.elbow_L : J.elbow_R;
    const jWr = isL ? J.wrist_L : J.wrist_R;
    const ax = Math.abs(vx);

    // Shoulder-to-chest blend right at the inner shoulder socket
    const wChestSocket = (1 - smoothstep(0.14, 0.27, ax)) * smoothstep(1.16, 1.32, vy);
    const wArm = 1 - wChestSocket;

    // Upper arm (shoulder) -> forearm (elbow) across y=[1.11..0.95] (elbow at 1.03)
    const tElbow = smoothstep(1.11, 0.95, vy);
    // Forearm (elbow) -> hand/wrist across y=[0.83..0.72] (wrist at 0.76)
    const tWrist = smoothstep(0.83, 0.72, vy);

    const wSh = wArm * (1 - tElbow);
    const wEl = wArm * tElbow * (1 - tWrist);
    const wWr = wArm * tElbow * tWrist;
    return [[J.chest, wChestSocket], [jSh, wSh], [jEl, wEl], [jWr, wWr]];
  };

  // Helper: smooth leg chain (hip -> knee -> ankle)
  const legChain = (isL, vy) => {
    const jHip = isL ? J.hip_L : J.hip_R;
    const jKnee = isL ? J.knee_L : J.knee_R;
    const jAnk = isL ? J.ankle_L : J.ankle_R;

    const tKnee = smoothstep(0.51, 0.37, vy);
    const tAnk = smoothstep(0.14, 0.075, vy);

    const wHip = 1 - tKnee;
    const wKnee = tKnee * (1 - tAnk);
    const wAnk = tKnee * tAnk;
    return [[jHip, wHip], [jKnee, wKnee], [jAnk, wAnk]];
  };

  switch (region) {
    case "head":
      // Keep entire rigid speaker-visor head 100% solid on `head` (separate `m[12]` neck column blends chest->neck->head)
      return quantizeWeightsU8([[J.head, 1]]);

    case "neck": {
      const tNeck = smoothstep(1.30, 1.38, y);
      const tHead = smoothstep(1.41, 1.47, y);
      return quantizeWeightsU8([
        [J.chest, 1 - tNeck],
        [J.neck, tNeck * (1 - tHead)],
        [J.head, tNeck * tHead],
      ]);
    }

    case "blade_L":
      return quantizeWeightsU8([[J.wrist_L, 1]]);
    case "blade_R":
      return quantizeWeightsU8([[J.wrist_R, 1]]);

    case "cannon_L": {
      // Rigid cylindrical cannon barrel on cannons_L (tiny chest blend only at lowest base < 1.20)
      const tCan = smoothstep(1.13, 1.22, y);
      return quantizeWeightsU8([[J.cannons_L, tCan], [J.chest, 1 - tCan]]);
    }
    case "cannon_R": {
      const tCan = smoothstep(1.13, 1.22, y);
      return quantizeWeightsU8([[J.cannons_R, tCan], [J.chest, 1 - tCan]]);
    }

    case "cannon_fin_L": {
      const tCan = smoothstep(1.18, 1.32, y);
      return quantizeWeightsU8([[J.cannons_L, tCan], [J.chest, 1 - tCan]]);
    }
    case "cannon_fin_R": {
      const tCan = smoothstep(1.18, 1.32, y);
      return quantizeWeightsU8([[J.cannons_R, tCan], [J.chest, 1 - tCan]]);
    }

    case "chest_rigid":
      return quantizeWeightsU8([[J.chest, 1]]);

    case "jetpack": {
      // Keep jetpack & sweeping back wings solid on chest (tiny spine blend only on central lower back mount)
      const isLowerCenter = (1 - smoothstep(0.18, 0.30, Math.abs(x))) * (1 - smoothstep(0.95, 1.12, y));
      const wSpine = 0.45 * isLowerCenter;
      return quantizeWeightsU8([[J.chest, 1 - wSpine], [J.spine, wSpine]]);
    }

    case "chest_torso":
      return quantizeWeightsU8(torsoChain(y));

    case "abdomen_torso":
      return quantizeWeightsU8(torsoChain(y));

    case "arm_L":
      return quantizeWeightsU8(armChain(true, x, y));
    case "arm_R":
      return quantizeWeightsU8(armChain(false, x, y));

    case "pauldron_L":
    case "pauldron_R": {
      const isL = region === "pauldron_L";
      const jSh = isL ? J.shoulder_L : J.shoulder_R;
      const tSh = smoothstep(0.20, 0.34, Math.abs(x)) * smoothstep(1.46, 1.28, y);
      return quantizeWeightsU8([[jSh, tSh], [J.chest, 1 - tSh]]);
    }

    case "shoulder_cap_L":
    case "shoulder_cap_R": {
      const isL = region === "shoulder_cap_L";
      const jSh = isL ? J.shoulder_L : J.shoulder_R;
      // Upper shoulder cap sits right above shoulder pivot; stays mostly anchored to chest with subtle shoulder follow
      const tSh = 0.35 * smoothstep(0.22, 0.35, Math.abs(x)) * smoothstep(1.52, 1.36, y);
      return quantizeWeightsU8([[jSh, tSh], [J.chest, 1 - tSh]]);
    }

    case "leg_L":
      return quantizeWeightsU8(legChain(true, y));
    case "leg_R":
      return quantizeWeightsU8(legChain(false, y));

    case "shin_plate_L":
    case "shin_plate_R": {
      const isL = region === "shin_plate_L";
      const jKnee = isL ? J.knee_L : J.knee_R;
      const jAnk = isL ? J.ankle_L : J.ankle_R;
      const tAnk = smoothstep(0.14, 0.075, y);
      return quantizeWeightsU8([[jKnee, 1 - tAnk], [jAnk, tAnk]]);
    }

    case "knee_speaker_L":
      return quantizeWeightsU8([[J.knee_L, 1]]);
    case "knee_speaker_R":
      return quantizeWeightsU8([[J.knee_R, 1]]);

    case "coat_front": {
      // Front center tabard: hangs cleanly from pelvis/spine with zero left-right split
      const tSp = smoothstep(0.86, 1.00, y);
      return quantizeWeightsU8([[J.pelvis, 1 - tSp], [J.spine, tSp]]);
    }

    case "coat_back": {
      // Continuous back trenchcoat: center stays on pelvis, outer lower edges flow softly (<=32%) with hip_L/R
      if (y >= 0.86) return quantizeWeightsU8(torsoChain(y));
      const tLow = smoothstep(0.84, 0.50, y);
      const tOut = smoothstep(0.05, 0.22, Math.abs(x));
      const wHip = 0.32 * tLow * tOut;
      const jHip = x >= 0 ? J.hip_L : J.hip_R;
      return quantizeWeightsU8([[J.pelvis, 1 - wHip], [jHip, wHip]]);
    }

    case "hip_skirt_L":
    case "hip_skirt_R": {
      const isL = region === "hip_skirt_L";
      const jHip = isL ? J.hip_L : J.hip_R;
      if (y >= 0.86) return quantizeWeightsU8(torsoChain(y));
      const wHip = 0.35 * smoothstep(0.84, 0.68, y);
      return quantizeWeightsU8([[J.pelvis, 1 - wHip], [jHip, wHip]]);
    }

    case "coat_side_L":
    case "coat_side_R": {
      const isL = region === "coat_side_L";
      const jHip = isL ? J.hip_L : J.hip_R;
      const jKnee = isL ? J.knee_L : J.knee_R;
      if (y >= 0.86) return quantizeWeightsU8(torsoChain(y));
      const tHip = 0.70 * smoothstep(0.86, 0.64, y);
      const tKn = 0.25 * smoothstep(0.52, 0.30, y);
      const wPelvis = 1 - tHip;
      const wHip = tHip * (1 - tKn);
      const wKnee = tHip * tKn;
      return quantizeWeightsU8([[J.pelvis, wPelvis], [jHip, wHip], [jKnee, wKnee]]);
    }

    case "body_core_m16": {
      // Main torso + upper thighs shell:
      // Above y=0.86 -> smooth pelvis/spine/chest (high collar at y=1.40..1.55 stays 100% chest!)
      // Below y=0.86 -> left/right thighs (remember mid(|x|<=0.02) === 0 below y=0.80!)
      if (y >= 0.86) return quantizeWeightsU8(torsoChain(y));
      const isL = x >= 0;
      const tLegY = smoothstep(0.86, 0.74, y);
      const tSide = y <= 0.76 ? 1.0 : smoothstep(0.015, 0.065, Math.abs(x));
      const wLeg = tLegY * tSide;
      const wPelvis = 1 - wLeg;
      const legPairs = legChain(isL, y).map(([ji, w]) => [ji, w * wLeg]);
      return quantizeWeightsU8([[J.pelvis, wPelvis], ...legPairs]);
    }

    default:
      return quantizeWeightsU8(torsoChain(y));
  }
}

// ---------------------------------------------------------------------------
// Clean Watertight Normal-Preserving Grid Decimation (for m[0] & m[43..47])
// ---------------------------------------------------------------------------

/**
 * Watertight 3D vertex-grid clustering with shared cell positions and
 * 6-face normal buckets so hard edges stay crisp while degenerate micro-details
 * collapse cleanly with zero cracks.
 */
function decimateGridMesh(meshData, cellSize, useNormalBuckets = true) {
  const { pos, norm, uv, idx } = meshData;
  const nV = pos.length / 3;
  const nT = idx.length / 3;

  // Compute per-vertex incident triangle area weights so large silhouette faces dominate cell reps
  const vArea = new Float64Array(nV);
  for (let t = 0; t < nT; t++) {
    const i0 = idx[t * 3], i1 = idx[t * 3 + 1], i2 = idx[t * 3 + 2];
    const x0 = pos[i0 * 3], y0 = pos[i0 * 3 + 1], z0 = pos[i0 * 3 + 2];
    const x1 = pos[i1 * 3], y1 = pos[i1 * 3 + 1], z1 = pos[i1 * 3 + 2];
    const x2 = pos[i2 * 3], y2 = pos[i2 * 3 + 1], z2 = pos[i2 * 3 + 2];
    const ux = x1 - x0, uy = y1 - y0, uz = z1 - z0;
    const vx = x2 - x0, vy = y2 - y0, vz = z2 - z0;
    const a = 0.5 * Math.hypot(uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx) + 1e-10;
    vArea[i0] += a;
    vArea[i1] += a;
    vArea[i2] += a;
  }

  const invCell = 1 / cellSize;

  // 1) Shared cell representative position (100% watertight across normal seams)
  const posCells = new Map();
  const vPosCellKey = new Array(nV);
  for (let i = 0; i < nV; i++) {
    const px = pos[i * 3], py = pos[i * 3 + 1], pz = pos[i * 3 + 2];
    const gx = Math.floor(px * invCell);
    const gy = Math.floor(py * invCell);
    const gz = Math.floor(pz * invCell);
    const pk = `${gx},${gy},${gz}`;
    vPosCellKey[i] = pk;
    let c = posCells.get(pk);
    if (!c) { c = { sx: 0, sy: 0, sz: 0, sw: 0 }; posCells.set(pk, c); }
    const w = vArea[i];
    c.sx += px * w; c.sy += py * w; c.sz += pz * w; c.sw += w;
  }
  const cellPos = new Map();
  for (const [pk, c] of posCells.entries()) {
    cellPos.set(pk, [c.sx / c.sw, c.sy / c.sw, c.sz / c.sw]);
  }

  // 2) Optional 6-face normal bucket inside each cell so hard mecha bevels remain sharp
  const normalBucket = (nx, ny, nz) => {
    if (!useNormalBuckets) return 0;
    const ax = Math.abs(nx), ay = Math.abs(ny), az = Math.abs(nz);
    if (ax >= ay && ax >= az) return nx >= 0 ? 0 : 1;
    if (ay >= ax && ay >= az) return ny >= 0 ? 2 : 3;
    return nz >= 0 ? 4 : 5;
  };

  const fullCells = new Map();
  const vToCell = new Int32Array(nV);
  const cellList = [];

  for (let i = 0; i < nV; i++) {
    const pk = vPosCellKey[i];
    const nx = norm[i * 3], ny = norm[i * 3 + 1], nz = norm[i * 3 + 2];
    const nb = normalBucket(nx, ny, nz);
    const fk = `${pk}|${nb}`;
    let cid = fullCells.get(fk);
    if (cid === undefined) {
      cid = cellList.length;
      fullCells.set(fk, cid);
      cellList.push({
        pk,
        snx: 0, sny: 0, snz: 0,
        su: 0, sv: 0,
        sw: 0,
      });
    }
    const fc = cellList[cid];
    const w = vArea[i];
    fc.snx += nx * w; fc.sny += ny * w; fc.snz += nz * w;
    fc.su += uv[i * 2] * w; fc.sv += uv[i * 2 + 1] * w;
    fc.sw += w;
    vToCell[i] = cid;
  }

  // 3) Rebuild non-degenerate, deduplicated triangles
  const triSet = new Set();
  const usedCellRemap = new Int32Array(cellList.length);
  usedCellRemap.fill(-1);
  const outPos = [];
  const outNorm = [];
  const outUv = [];
  const outIdx = [];

  const getNewVert = (cid) => {
    let nv = usedCellRemap[cid];
    if (nv !== -1) return nv;
    nv = outPos.length / 3;
    usedCellRemap[cid] = nv;
    const fc = cellList[cid];
    const p = cellPos.get(fc.pk);
    outPos.push(p[0], p[1], p[2]);
    let nx = fc.snx, ny = fc.sny, nz = fc.snz;
    const nl = Math.hypot(nx, ny, nz);
    if (nl > 1e-8) { nx /= nl; ny /= nl; nz /= nl; } else { nx = 0; ny = 1; nz = 0; }
    outNorm.push(nx, ny, nz);
    outUv.push(fc.su / fc.sw, fc.sv / fc.sw);
    return nv;
  };

  for (let t = 0; t < nT; t++) {
    const a = vToCell[idx[t * 3]];
    const b = vToCell[idx[t * 3 + 1]];
    const c = vToCell[idx[t * 3 + 2]];
    // Drop triangles collapsed in position space (not just normal space!)
    const pa = cellList[a].pk, pb = cellList[b].pk, pc = cellList[c].pk;
    if (pa === pb || pb === pc || pc === pa) continue;
    // Canonical unordered-rotation key to drop exact duplicate triangles
    const k = a < b && a < c ? `${a},${b},${c}` : b < c ? `${b},${c},${a}` : `${c},${a},${b}`;
    if (triSet.has(k)) continue;
    triSet.add(k);
    outIdx.push(getNewVert(a), getNewVert(b), getNewVert(c));
  }

  return {
    pos: new Float32Array(outPos),
    norm: new Float32Array(outNorm),
    uv: new Float32Array(outUv),
    tan: null,
    idx: new Uint32Array(outIdx),
  };
}

// ---------------------------------------------------------------------------
// Crease-Preserving Vertex Welding & Merged Primitive Builder
// ---------------------------------------------------------------------------

/**
 * Welds duplicate vertices across merged source meshes of one material group:
 * - Same quantized position (0.1mm)
 * - Same quantized UV (1/2048) if material uses textures
 * - Same quantized skinning weights & joints (so skinning stays 100% exact!)
 * - Same tangent handedness (if TANGENT present)
 * - Normal angle within creaseDeg (default 60°: merges curved seam dupes, keeps 90° bevels razor-sharp!)
 * Averages merged normals (and re-orthogonalizes tangents).
 * Automatically splits into multiple <=65,535-vertex UINT16 primitives if needed.
 */
function buildMergedPrimitives(meshEntries, { hasTextures, keepTangent, creaseDeg = 60, groupName }) {
  const cosThr = Math.cos((creaseDeg * Math.PI) / 180);

  // Check UV bounds across all entries in this group (with optional integer-shift normalization for REPEAT wrap)
  let minU = 1e9, maxU = -1e9, minV = 1e9, maxV = -1e9;
  if (hasTextures) {
    for (const e of meshEntries) {
      for (let i = 0; i < e.uv.length; i += 2) {
        const u = e.uv[i], v = e.uv[i + 1];
        if (u < minU) minU = u; if (u > maxU) maxU = u;
        if (v < minV) minV = v; if (v > maxV) maxV = v;
      }
    }
  }
  const shiftU = hasTextures && (maxU - minU <= 1.005)
    ? (minU >= -0.005 && maxU <= 1.005 ? 0 : Math.floor(minU + 0.005))
    : 0;
  const shiftV = hasTextures && (maxV - minV <= 1.005)
    ? (minV >= -0.005 && maxV <= 1.005 ? 0 : Math.floor(minV + 0.005))
    : 0;
  const useU16Uv = hasTextures &&
    (minU - shiftU >= -0.005) && (maxU - shiftU <= 1.005) &&
    (minV - shiftV >= -0.005) && (maxV - shiftV <= 1.005);

  // Cluster vertices by (pos, uv, joints, weights, tanW) + normal crease threshold
  const buckets = new Map();
  const verts = []; // { px, py, pz, snx, sny, snz, u, v, stx, sty, stz, tw, j, w, count }
  const tris = [];  // [a, b, c]

  for (const e of meshEntries) {
    const nV = e.pos.length / 3;
    const remap = new Int32Array(nV);
    remap.fill(-1);

    for (let t = 0; t < e.idx.length; t += 3) {
      const i0 = e.idx[t], i1 = e.idx[t + 1], i2 = e.idx[t + 2];
      const mapped = [0, 0, 0];
      const srcIdx = [i0, i1, i2];

      for (let k = 0; k < 3; k++) {
        const vi = srcIdx[k];
        let mv = remap[vi];
        if (mv === -1) {
          const px = e.pos[vi * 3], py = e.pos[vi * 3 + 1], pz = e.pos[vi * 3 + 2];
          let nx = e.norm[vi * 3], ny = e.norm[vi * 3 + 1], nz = e.norm[vi * 3 + 2];
          const nl = Math.hypot(nx, ny, nz);
          if (nl > 1e-8) { nx /= nl; ny /= nl; nz /= nl; } else { nx = 0; ny = 1; nz = 0; }

          const u = hasTextures ? (e.uv[vi * 2] - shiftU) : 0;
          const v = hasTextures ? (e.uv[vi * 2 + 1] - shiftV) : 0;
          const j0 = e.joints[vi * 4], j1 = e.joints[vi * 4 + 1], j2 = e.joints[vi * 4 + 2], j3 = e.joints[vi * 4 + 3];
          const w0 = e.weights[vi * 4], w1 = e.weights[vi * 4 + 1], w2 = e.weights[vi * 4 + 2], w3 = e.weights[vi * 4 + 3];
          const tw = keepTangent && e.tan ? (e.tan[vi * 4 + 3] >= 0 ? 1 : -1) : 1;
          const tx = keepTangent && e.tan ? e.tan[vi * 4] : 1;
          const ty = keepTangent && e.tan ? e.tan[vi * 4 + 1] : 0;
          const tz = keepTangent && e.tan ? e.tan[vi * 4 + 2] : 0;

          const pk = `${Math.round(px * 5000)},${Math.round(py * 5000)},${Math.round(pz * 5000)}`;
          const uk = hasTextures ? `${Math.round(u * 2048)},${Math.round(v * 2048)}` : "0";
          const sk = `${j0},${j1},${j2},${j3}|${w0},${w1},${w2},${w3}|${tw}`;
          const bKey = `${pk}|${uk}|${sk}`;

          let list = buckets.get(bKey);
          if (!list) { list = []; buckets.set(bKey, list); }

          let found = -1;
          for (const cand of list) {
            const cv = verts[cand];
            const cnl = Math.hypot(cv.snx, cv.sny, cv.snz) || 1;
            const dot = (cv.snx * nx + cv.sny * ny + cv.snz * nz) / cnl;
            if (dot >= cosThr) {
              if (!keepTangent || (cv.stx * tx + cv.sty * ty + cv.stz * tz) >= 0.35 * (Math.hypot(cv.stx, cv.sty, cv.stz) || 1)) {
                found = cand;
                break;
              }
            }
          }

          if (found !== -1) {
            const cv = verts[found];
            cv.snx += nx; cv.sny += ny; cv.snz += nz;
            if (keepTangent) { cv.stx += tx; cv.sty += ty; cv.stz += tz; }
            cv.count++;
            mv = found;
          } else {
            mv = verts.length;
            verts.push({
              px, py, pz,
              snx: nx, sny: ny, snz: nz,
              u, v,
              stx: tx, sty: ty, stz: tz, tw,
              j0, j1, j2, j3,
              w0, w1, w2, w3,
              count: 1,
            });
            list.push(mv);
          }
          remap[vi] = mv;
        }
        mapped[k] = mv;
      }

      if (mapped[0] !== mapped[1] && mapped[1] !== mapped[2] && mapped[2] !== mapped[0]) {
        tris.push(mapped[0], mapped[1], mapped[2]);
      }
    }
  }

  // Finalize normalized normals & orthogonalized tangents
  for (const v of verts) {
    const nl = Math.hypot(v.snx, v.sny, v.snz);
    if (nl > 1e-8) { v.snx /= nl; v.sny /= nl; v.snz /= nl; } else { v.snx = 0; v.sny = 1; v.snz = 0; }
    if (keepTangent) {
      // Gram-Schmidt orthogonalize tangent against normal
      const dot = v.stx * v.snx + v.sty * v.sny + v.stz * v.snz;
      let tx = v.stx - dot * v.snx;
      let ty = v.sty - dot * v.sny;
      let tz = v.stz - dot * v.snz;
      const tl = Math.hypot(tx, ty, tz);
      if (tl > 1e-8) {
        v.stx = tx / tl; v.sty = ty / tl; v.stz = tz / tl;
      } else {
        // Fallback orthogonal tangent
        const ax = Math.abs(v.snx) < 0.9 ? 1 : 0;
        const ay = Math.abs(v.snx) < 0.9 ? 0 : 1;
        tx = ay * v.snz; ty = -ax * v.snz; tz = ax * v.sny - ay * v.snx;
        const tl2 = Math.hypot(tx, ty, tz) || 1;
        v.stx = tx / tl2; v.sty = ty / tl2; v.stz = tz / tl2;
      }
    }
  }

  // Pack into one or more UINT16 primitives (<= 65,535 verts per primitive)
  const MAX_U16 = 65535;
  const prims = [];
  let curRemap = new Map();
  let curVerts = [];
  let curIdx = [];

  const flushPrim = () => {
    if (curIdx.length === 0) return;
    const vc = curVerts.length;
    const posArr = new Float32Array(vc * 3);
    const normArr = new Float32Array(vc * 3);
    const uvArr = hasTextures ? (useU16Uv ? new Uint16Array(vc * 2) : new Float32Array(vc * 2)) : null;
    const tanArr = keepTangent ? new Float32Array(vc * 4) : null;
    const jArr = new Uint8Array(vc * 4);
    const wArr = new Uint8Array(vc * 4);
    const idxArr = new Uint16Array(curIdx);

    for (let i = 0; i < vc; i++) {
      const v = curVerts[i];
      posArr[i * 3] = v.px; posArr[i * 3 + 1] = v.py; posArr[i * 3 + 2] = v.pz;
      normArr[i * 3] = v.snx; normArr[i * 3 + 1] = v.sny; normArr[i * 3 + 2] = v.snz;
      if (uvArr) {
        if (useU16Uv) {
          uvArr[i * 2] = Math.round(clamp(v.u, 0, 1) * 65535);
          uvArr[i * 2 + 1] = Math.round(clamp(v.v, 0, 1) * 65535);
        } else {
          uvArr[i * 2] = v.u;
          uvArr[i * 2 + 1] = v.v;
        }
      }
      if (tanArr) {
        tanArr[i * 4] = v.stx; tanArr[i * 4 + 1] = v.sty; tanArr[i * 4 + 2] = v.stz; tanArr[i * 4 + 3] = v.tw;
      }
      jArr[i * 4] = v.j0; jArr[i * 4 + 1] = v.j1; jArr[i * 4 + 2] = v.j2; jArr[i * 4 + 3] = v.j3;
      wArr[i * 4] = v.w0; wArr[i * 4 + 1] = v.w1; wArr[i * 4 + 2] = v.w2; wArr[i * 4 + 3] = v.w3;
    }

    prims.push({
      name: prims.length === 0 ? groupName : `${groupName}_part${prims.length + 1}`,
      vertCount: vc,
      triCount: idxArr.length / 3,
      pos: posArr,
      norm: normArr,
      uv: uvArr,
      useU16Uv,
      tan: tanArr,
      joints: jArr,
      weights: wArr,
      indices: idxArr,
    });
    curRemap = new Map();
    curVerts = [];
    curIdx = [];
  };

  for (let t = 0; t < tris.length; t += 3) {
    const a = tris[t], b = tris[t + 1], c = tris[t + 2];
    const needed = (curRemap.has(a) ? 0 : 1) + (curRemap.has(b) ? 0 : 1) + (curRemap.has(c) ? 0 : 1);
    if (curVerts.length + needed > MAX_U16) {
      flushPrim();
    }
    for (const oldV of [a, b, c]) {
      let nv = curRemap.get(oldV);
      if (nv === undefined) {
        nv = curVerts.length;
        curRemap.set(oldV, nv);
        curVerts.push(verts[oldV]);
      }
      curIdx.push(nv);
    }
  }
  flushPrim();

  return prims;
}

// ---------------------------------------------------------------------------
// GLB Writer (strict 4-byte alignment, glTF 2.0 core + KHR_materials_emissive_strength)
// ---------------------------------------------------------------------------

class BinBuilder {
  constructor() {
    this.chunks = [];
    this.length = 0;
  }
  align4() {
    const pad = (4 - (this.length % 4)) % 4;
    if (pad > 0) {
      this.chunks.push(Buffer.alloc(pad));
      this.length += pad;
    }
  }
  append(buf) {
    this.align4();
    const offset = this.length;
    const b = Buffer.isBuffer(buf)
      ? buf
      : Buffer.from(buf.buffer, buf.byteOffset, buf.byteLength);
    this.chunks.push(b);
    this.length += b.length;
    return { byteOffset: offset, byteLength: b.length };
  }
  finish() {
    this.align4();
    return Buffer.concat(this.chunks, this.length);
  }
}

function computeMinMax(arr, nc) {
  const min = new Array(nc).fill(Infinity);
  const max = new Array(nc).fill(-Infinity);
  for (let i = 0; i < arr.length; i += nc) {
    for (let c = 0; c < nc; c++) {
      const v = arr[i + c];
      if (v < min[c]) min[c] = v;
      if (v > max[c]) max[c] = v;
    }
  }
  return { min, max };
}

function writeGlb(outPath, gltfObj, binBuf) {
  let jsonBuf = Buffer.from(JSON.stringify(gltfObj), "utf8");
  const jsonPad = (4 - (jsonBuf.length % 4)) % 4;
  if (jsonPad > 0) {
    jsonBuf = Buffer.concat([jsonBuf, Buffer.alloc(jsonPad, 0x20)]);
  }
  const binPad = (4 - (binBuf.length % 4)) % 4;
  const finalBin = binPad > 0 ? Buffer.concat([binBuf, Buffer.alloc(binPad, 0x00)]) : binBuf;

  const totalLen = 12 + 8 + jsonBuf.length + 8 + finalBin.length;
  const header = Buffer.alloc(12);
  header.writeUInt32LE(GLB_MAGIC, 0);
  header.writeUInt32LE(GLB_VERSION, 4);
  header.writeUInt32LE(totalLen, 8);

  const jsonHdr = Buffer.alloc(8);
  jsonHdr.writeUInt32LE(jsonBuf.length, 0);
  jsonHdr.writeUInt32LE(CHUNK_JSON, 4);

  const binHdr = Buffer.alloc(8);
  binHdr.writeUInt32LE(finalBin.length, 0);
  binHdr.writeUInt32LE(CHUNK_BIN, 4);

  fs.mkdirSync(path.dirname(outPath), { recursive: true });
  fs.writeFileSync(outPath, Buffer.concat([header, jsonHdr, jsonBuf, binHdr, finalBin]));
  return totalLen;
}

// ---------------------------------------------------------------------------
// Post-Export Verification & CPU-Skinning Live Articulation Kinematics Check
// ---------------------------------------------------------------------------

function mat4Mul(a, b) {
  const out = new Float64Array(16);
  for (let c = 0; c < 4; c++) {
    const b0 = b[c * 4], b1 = b[c * 4 + 1], b2 = b[c * 4 + 2], b3 = b[c * 4 + 3];
    for (let r = 0; r < 4; r++) {
      out[c * 4 + r] = a[r] * b0 + a[4 + r] * b1 + a[8 + r] * b2 + a[12 + r] * b3;
    }
  }
  return out;
}

function mat4FromTR(tx, ty, tz, rx, ry, rz) {
  // XYZ Euler rotation + translation (column-major)
  const cx = Math.cos(rx), sx = Math.sin(rx);
  const cy = Math.cos(ry), sy = Math.sin(ry);
  const cz = Math.cos(rz), sz = Math.sin(rz);
  // R = Rz * Ry * Rx
  const m00 = cy * cz;
  const m10 = cy * sz;
  const m20 = -sy;
  const m01 = sx * sy * cz - cx * sz;
  const m11 = sx * sy * sz + cx * cz;
  const m21 = sx * cy;
  const m02 = cx * sy * cz + sx * sz;
  const m12 = cx * sy * sz - sx * cz;
  const m22 = cx * cy;
  return Float64Array.from([
    m00, m10, m20, 0,
    m01, m11, m21, 0,
    m02, m12, m22, 0,
    tx,  ty,  tz,  1,
  ]);
}

function verifyGeneratedGlb(glbPath, expectedLandmarks) {
  const glb = loadGlb(glbPath);
  const { gltf, bytes } = glb;

  // 1. Header, size, extensions checks
  if (bytes > 5_000_000) {
    throw new Error(`GLB exceeds 5.0 MB limit: ${bytes} bytes (${(bytes / 1e6).toFixed(3)} MB)`);
  }
  if (gltf.extensionsRequired !== undefined) {
    throw new Error(`extensionsRequired MUST be omitted, found: ${JSON.stringify(gltf.extensionsRequired)}`);
  }
  if (!gltf.extensionsUsed || !gltf.extensionsUsed.includes("KHR_materials_emissive_strength")) {
    throw new Error(`extensionsUsed must include KHR_materials_emissive_strength`);
  }
  if (gltf.meshes.length > 17) {
    throw new Error(`Expected <= 17 meshes/primitives, got ${gltf.meshes.length}`);
  }
  if (!gltf.skins || gltf.skins.length !== 1 || gltf.skins[0].joints.length !== 20) {
    throw new Error(`Expected 1 skin with 20 joints, got ${gltf.skins?.length} / ${gltf.skins?.[0]?.joints?.length}`);
  }

  // 2. BufferView 4-byte alignment check
  for (let i = 0; i < gltf.bufferViews.length; i++) {
    const bv = gltf.bufferViews[i];
    if ((bv.byteOffset || 0) % 4 !== 0) {
      throw new Error(`bufferView[${i}] byteOffset=${bv.byteOffset} not 4-byte aligned`);
    }
  }

  // 3. Accessor integrity check (0 NaN/Inf, UINT16 indices, UBYTE4 JOINTS/WEIGHTS sum===255)
  const skin = gltf.skins[0];
  const ibmRaw = readAccessorFloat32(glb, skin.inverseBindMatrices);
  if (ibmRaw.length !== 20 * 16) throw new Error(`IBM length mismatch: ${ibmRaw.length}`);
  for (let i = 0; i < ibmRaw.length; i++) {
    if (!Number.isFinite(ibmRaw[i])) throw new Error(`NaN/Inf in IBM[${i}]`);
  }

  let totalVerts = 0, totalTris = 0;
  let minX = 1e9, minY = 1e9, minZ = 1e9, maxX = -1e9, maxY = -1e9, maxZ = -1e9;
  const loadedPrims = [];

  for (let mi = 0; mi < gltf.meshes.length; mi++) {
    const mesh = gltf.meshes[mi];
    for (const prim of mesh.primitives) {
      const idxAcc = gltf.accessors[prim.indices];
      if (idxAcc.componentType !== COMP_USHORT) {
        throw new Error(`mesh[${mi}] indices not UINT16 (got ${idxAcc.componentType})`);
      }
      const pos = readAccessorFloat32(glb, prim.attributes.POSITION);
      const norm = readAccessorFloat32(glb, prim.attributes.NORMAL);
      const jointsAcc = gltf.accessors[prim.attributes.JOINTS_0];
      const weightsAcc = gltf.accessors[prim.attributes.WEIGHTS_0];
      if (jointsAcc.componentType !== COMP_UBYTE || weightsAcc.componentType !== COMP_UBYTE || !weightsAcc.normalized) {
        throw new Error(`mesh[${mi}] JOINTS_0/WEIGHTS_0 must be UBYTE4 / normalized UBYTE4`);
      }
      const joints = readAccessorUint32(glb, prim.attributes.JOINTS_0);
      const weightsRaw = readAccessorUint32(glb, prim.attributes.WEIGHTS_0); // unnormalized raw bytes 0..255
      const indices = readAccessorUint32(glb, prim.indices);
      const nV = pos.length / 3;
      if (nV > 65535) throw new Error(`mesh[${mi}] verts ${nV} > 65535`);

      // Check NaN/Inf & bounds
      for (let i = 0; i < nV; i++) {
        const px = pos[i * 3], py = pos[i * 3 + 1], pz = pos[i * 3 + 2];
        const nx = norm[i * 3], ny = norm[i * 3 + 1], nz = norm[i * 3 + 2];
        if (!Number.isFinite(px) || !Number.isFinite(py) || !Number.isFinite(pz)) {
          throw new Error(`NaN/Inf POSITION on mesh[${mi}] v=${i}`);
        }
        const nl = Math.hypot(nx, ny, nz);
        if (!Number.isFinite(nl) || nl < 0.95 || nl > 1.05) {
          throw new Error(`Invalid NORMAL length ${nl} on mesh[${mi}] v=${i}`);
        }
        if (px < minX) minX = px; if (px > maxX) maxX = px;
        if (py < minY) minY = py; if (py > maxY) maxY = py;
        if (pz < minZ) minZ = pz; if (pz > maxZ) maxZ = pz;

        const wSum = weightsRaw[i * 4] + weightsRaw[i * 4 + 1] + weightsRaw[i * 4 + 2] + weightsRaw[i * 4 + 3];
        if (wSum !== 255) {
          throw new Error(`WEIGHTS_0 sum=${wSum} !== 255 on mesh[${mi}] v=${i}`);
        }
        for (let k = 0; k < 4; k++) {
          if (joints[i * 4 + k] >= 20) {
            throw new Error(`JOINTS_0 out of range (${joints[i * 4 + k]}) on mesh[${mi}] v=${i}`);
          }
        }
      }

      if (prim.attributes.TEXCOORD_0 !== undefined) {
        const uv = readAccessorFloat32(glb, prim.attributes.TEXCOORD_0);
        for (let i = 0; i < uv.length; i++) {
          if (!Number.isFinite(uv[i])) throw new Error(`NaN/Inf TEXCOORD_0 on mesh[${mi}]`);
        }
      }
      if (prim.attributes.TANGENT !== undefined) {
        const tan = readAccessorFloat32(glb, prim.attributes.TANGENT);
        for (let i = 0; i < tan.length; i++) {
          if (!Number.isFinite(tan[i])) throw new Error(`NaN/Inf TANGENT on mesh[${mi}]`);
        }
      }
      for (let i = 0; i < indices.length; i++) {
        if (indices[i] >= nV) throw new Error(`Index ${indices[i]} >= vertCount ${nV} on mesh[${mi}]`);
      }

      totalVerts += nV;
      totalTris += indices.length / 3;
      loadedPrims.push({ name: mesh.name, pos, joints, weightsRaw, indices, nV });
    }
  }

  if (Math.abs(minY) > 0.001) throw new Error(`Bind pose minY=${minY} not at 0.000`);
  if (Math.abs(maxY - 1.908) > 0.01) throw new Error(`Bind pose maxY=${maxY} unexpected`);

  // 4. Pillow decode verification on ALL embedded images
  const imgReports = runPythonHelper({ action: "verify", path: glbPath });
  if (imgReports.length !== gltf.images.length) {
    throw new Error(`Pillow verified ${imgReports.length} images != ${gltf.images.length}`);
  }

  // 5. Live Articulation Kinematics Verification (CPU skinning from actual GLB hierarchy & IBMs!)
  const jointNodeIndices = skin.joints;
  const nodeParent = new Map();
  for (let ni = 0; ni < gltf.nodes.length; ni++) {
    for (const ch of gltf.nodes[ni].children || []) nodeParent.set(ch, ni);
  }

  const computeSkinMats = (poseRotations = {}) => {
    const worldMats = new Map();
    const getWorld = (ni) => {
      if (worldMats.has(ni)) return worldMats.get(ni);
      const node = gltf.nodes[ni];
      const t = node.translation || [0, 0, 0];
      const r = poseRotations[node.name] || [0, 0, 0];
      const local = mat4FromTR(t[0], t[1], t[2], r[0], r[1], r[2]);
      const p = nodeParent.get(ni);
      const w = p !== undefined ? mat4Mul(getWorld(p), local) : local;
      worldMats.set(ni, w);
      return w;
    };
    const skinMats = [];
    for (let ji = 0; ji < 20; ji++) {
      const wm = getWorld(jointNodeIndices[ji]);
      const ibm = Float64Array.from(ibmRaw.subarray(ji * 16, ji * 16 + 16));
      skinMats.push(mat4Mul(wm, ibm));
    }
    return skinMats;
  };

  const skinAll = (poseRotations) => {
    const sMats = computeSkinMats(poseRotations);
    return loadedPrims.map((pr) => {
      const out = new Float32Array(pr.nV * 3);
      for (let i = 0; i < pr.nV; i++) {
        const px = pr.pos[i * 3], py = pr.pos[i * 3 + 1], pz = pr.pos[i * 3 + 2];
        let ox = 0, oy = 0, oz = 0;
        for (let k = 0; k < 4; k++) {
          const w = pr.weightsRaw[i * 4 + k] / 255;
          if (w === 0) continue;
          const m = sMats[pr.joints[i * 4 + k]];
          ox += w * (m[0] * px + m[4] * py + m[8] * pz + m[12]);
          oy += w * (m[1] * px + m[5] * py + m[9] * pz + m[13]);
          oz += w * (m[2] * px + m[6] * py + m[10] * pz + m[14]);
        }
        out[i * 3] = ox; out[i * 3 + 1] = oy; out[i * 3 + 2] = oz;
      }
      return out;
    });
  };

  // Helper: check max triangle edge stretch across ALL triangles (catches any detached/bridging polygon!)
  const maxEdgeStretch = (skinnedPrims) => {
    let worstRatio = 1.0, worstMesh = "", worstEdge = 0;
    for (let pi = 0; pi < loadedPrims.length; pi++) {
      const pr = loadedPrims[pi];
      const sp = skinnedPrims[pi];
      for (let t = 0; t < pr.indices.length; t += 3) {
        const tri = [pr.indices[t], pr.indices[t + 1], pr.indices[t + 2]];
        for (let e = 0; e < 3; e++) {
          const a = tri[e], b = tri[(e + 1) % 3];
          const d0 = Math.hypot(
            pr.pos[b * 3] - pr.pos[a * 3],
            pr.pos[b * 3 + 1] - pr.pos[a * 3 + 1],
            pr.pos[b * 3 + 2] - pr.pos[a * 3 + 2]
          );
          if (d0 < 0.008) continue; // ignore sub-8mm micro-edges
          const d1 = Math.hypot(
            sp[b * 3] - sp[a * 3],
            sp[b * 3 + 1] - sp[a * 3 + 1],
            sp[b * 3 + 2] - sp[a * 3 + 2]
          );
          const ratio = Math.max(d1 / d0, d0 / Math.max(d1, 1e-6));
          if (ratio > worstRatio) {
            worstRatio = ratio;
            worstMesh = pr.name;
            worstEdge = d1 - d0;
          }
        }
      }
    }
    return { worstRatio, worstMesh, worstEdge };
  };

  // Test A: Bind pose identity check
  const bindSkinned = skinAll({});
  let maxBindErr = 0;
  for (let pi = 0; pi < loadedPrims.length; pi++) {
    const pr = loadedPrims[pi], sp = bindSkinned[pi];
    for (let i = 0; i < pr.pos.length; i++) {
      const d = Math.abs(sp[i] - pr.pos[i]);
      if (d > maxBindErr) maxBindErr = d;
    }
  }
  if (maxBindErr > 1e-4) throw new Error(`Bind pose skinning error ${maxBindErr}`);

  // Test B: Left arm swing (shoulder_L -60° X, elbow_L -45° X) -> rigid blade + zero cross-body leak
  const armPose = skinAll({
    shoulder_L: [-Math.PI / 3, 0, 0],
    elbow_L: [-Math.PI / 4, 0, 0],
  });
  let bladeLDispMax = 0, bladeLMinLenErr = 0, rightBodyMaxLeak = 0;
  let bladeTipIdx = -1, bladeHiltIdx = -1, bladePrimIdx = -1;
  let bestTipD = -1, bestHiltZ = 1e9;
  for (let pi = 0; pi < loadedPrims.length; pi++) {
    const pr = loadedPrims[pi];
    if (pr.name === "titan_blade_plasma_emissive") {
      bladePrimIdx = pi;
      for (let i = 0; i < pr.nV; i++) {
        const x = pr.pos[i * 3], y = pr.pos[i * 3 + 1], z = pr.pos[i * 3 + 2];
        if (x > 0.45 && y < 0.85 && z > 0.05) {
          const d = Math.hypot(x, z);
          if (d > bestTipD) { bestTipD = d; bladeTipIdx = i; }
          if (z < bestHiltZ) { bestHiltZ = z; bladeHiltIdx = i; }
        }
      }
    }
    const sp = armPose[pi];
    for (let i = 0; i < pr.nV; i++) {
      const x = pr.pos[i * 3], y = pr.pos[i * 3 + 1], z = pr.pos[i * 3 + 2];
      const disp = Math.hypot(sp[i * 3] - x, sp[i * 3 + 1] - y, sp[i * 3 + 2] - z);
      if (x > 0.50 && y < 0.85 && z > 0.05) {
        if (disp > bladeLDispMax) bladeLDispMax = disp;
      }
      // Anything on Right side (x < -0.05) or legs (y < 0.50) or head (y > 1.45 && |x| < 0.14 && z > -0.10) must NOT move
      if (x < -0.05 || y < 0.50 || (y > 1.45 && Math.abs(x) < 0.14 && z > -0.10)) {
        if (disp > rightBodyMaxLeak) rightBodyMaxLeak = disp;
      }
    }
  }
  if (bladePrimIdx >= 0 && bladeTipIdx >= 0 && bladeHiltIdx >= 0) {
    const pr = loadedPrims[bladePrimIdx], sp = armPose[bladePrimIdx];
    const len0 = Math.hypot(
      pr.pos[bladeTipIdx * 3] - pr.pos[bladeHiltIdx * 3],
      pr.pos[bladeTipIdx * 3 + 1] - pr.pos[bladeHiltIdx * 3 + 1],
      pr.pos[bladeTipIdx * 3 + 2] - pr.pos[bladeHiltIdx * 3 + 2]
    );
    const len1 = Math.hypot(
      sp[bladeTipIdx * 3] - sp[bladeHiltIdx * 3],
      sp[bladeTipIdx * 3 + 1] - sp[bladeHiltIdx * 3 + 1],
      sp[bladeTipIdx * 3 + 2] - sp[bladeHiltIdx * 3 + 2]
    );
    bladeLMinLenErr = Math.abs(len1 - len0);
  }
  const armStretch = maxEdgeStretch(armPose);
  if (bladeLDispMax < 0.65) throw new Error(`Left blade barely moved on arm swing: ${bladeLDispMax}`);
  if (bladeLMinLenErr > 0.0005) throw new Error(`Left blade bent/deformed during elbow flex: lenErr=${bladeLMinLenErr}`);
  if (rightBodyMaxLeak > 1e-4) throw new Error(`Arm swing leaked to right side/legs/head: ${rightBodyMaxLeak}`);

  // Test C: Left leg high-knee stride (hip_L -50° X, knee_L +65° X) -> left sole lifts cleanly, zero right-leg pull
  const legPose = skinAll({
    hip_L: [(-50 * Math.PI) / 180, 0, 0],
    knee_L: [(65 * Math.PI) / 180, 0, 0],
  });
  let leftSoleMinY = 1e9, rightSoleMinY = 1e9, rightLegMaxLeak = 0;
  for (let pi = 0; pi < loadedPrims.length; pi++) {
    const pr = loadedPrims[pi], sp = legPose[pi];
    for (let i = 0; i < pr.nV; i++) {
      const x = pr.pos[i * 3], y = pr.pos[i * 3 + 1], z = pr.pos[i * 3 + 2];
      const disp = Math.hypot(sp[i * 3] - x, sp[i * 3 + 1] - y, sp[i * 3 + 2] - z);
      if (x > 0.08 && y < 0.03) {
        if (sp[i * 3 + 1] < leftSoleMinY) leftSoleMinY = sp[i * 3 + 1];
      }
      if (x < -0.08 && y < 0.03) {
        if (sp[i * 3 + 1] < rightSoleMinY) rightSoleMinY = sp[i * 3 + 1];
      }
      if (x < -0.04 && y < 0.78) {
        if (disp > rightLegMaxLeak) rightLegMaxLeak = disp;
      }
    }
  }
  const legStretch = maxEdgeStretch(legPose);
  if (leftSoleMinY < 0.10) throw new Error(`Left foot did not lift cleanly on stride: soleMinY=${leftSoleMinY}`);
  if (Math.abs(rightSoleMinY) > 0.002) throw new Error(`Right sole moved during left stride: ${rightSoleMinY}`);
  if (rightLegMaxLeak > 1e-4) throw new Error(`Left leg stride pulled right leg: ${rightLegMaxLeak}`);

  // Test D: Head yaw turn (+45° Y) -> ONLY head moves!
  const headPose = skinAll({ head: [0, Math.PI / 4, 0] });
  let headMoved = 0, nonHeadLeak = 0;
  for (let pi = 0; pi < loadedPrims.length; pi++) {
    const pr = loadedPrims[pi], sp = headPose[pi];
    for (let i = 0; i < pr.nV; i++) {
      const x = pr.pos[i * 3], y = pr.pos[i * 3 + 1], z = pr.pos[i * 3 + 2];
      const disp = Math.hypot(sp[i * 3] - x, sp[i * 3 + 1] - y, sp[i * 3 + 2] - z);
      const isHeadZone = y >= 1.38 && Math.abs(x) <= 0.15 && z >= -0.25 && pr.name !== "titan_carbon_armor_emissive" && pr.name !== "titan_shoulder_fin_metal" && pr.name !== "titan_dark_trim_metal";
      if (isHeadZone) {
        if (disp > headMoved) headMoved = disp;
      } else if (disp > nonHeadLeak) {
        nonHeadLeak = disp;
      }
    }
  }
  const headStretch = maxEdgeStretch(headPose);
  if (headMoved < 0.08) throw new Error(`Head did not rotate on head yaw: ${headMoved}`);
  if (nonHeadLeak > 1e-4) throw new Error(`Head turn leaked onto non-head geometry: ${nonHeadLeak}`);

  // Test E: Shoulder cannons flare (cannons_L -20° Z, cannons_R +20° Z)
  const cannonPose = skinAll({
    cannons_L: [0, 0, (-20 * Math.PI) / 180],
    cannons_R: [0, 0, (20 * Math.PI) / 180],
  });
  let cannonMoved = 0, cannonLeakArmsLegs = 0;
  for (let pi = 0; pi < loadedPrims.length; pi++) {
    const pr = loadedPrims[pi], sp = cannonPose[pi];
    for (let i = 0; i < pr.nV; i++) {
      const x = pr.pos[i * 3], y = pr.pos[i * 3 + 1], z = pr.pos[i * 3 + 2];
      const disp = Math.hypot(sp[i * 3] - x, sp[i * 3 + 1] - y, sp[i * 3 + 2] - z);
      if (y > 1.50 && z < -0.12 && Math.abs(x) > 0.14) {
        if (disp > cannonMoved) cannonMoved = disp;
      }
      if (y < 0.90) {
        if (disp > cannonLeakArmsLegs) cannonLeakArmsLegs = disp;
      }
    }
  }
  if (cannonMoved < 0.07) throw new Error(`Cannons did not flare: ${cannonMoved}`);
  if (cannonLeakArmsLegs > 1e-4) throw new Error(`Cannon flare leaked to arms/legs: ${cannonLeakArmsLegs}`);

  return {
    bytes,
    totalVerts,
    totalTris,
    meshCount: gltf.meshes.length,
    bounds: {
      min: [+minX.toFixed(4), +minY.toFixed(4), +minZ.toFixed(4)],
      max: [+maxX.toFixed(4), +maxY.toFixed(4), +maxZ.toFixed(4)],
      size: [+(maxX - minX).toFixed(4), +(maxY - minY).toFixed(4), +(maxZ - minZ).toFixed(4)],
    },
    imgReports,
    kinematics: {
      maxBindErr: +maxBindErr.toFixed(7),
      bladeLDispMax: +bladeLDispMax.toFixed(4),
      bladeLMinLenErr: +bladeLMinLenErr.toFixed(7),
      armRightLeak: +rightBodyMaxLeak.toFixed(7),
      armWorstStretch: { ratio: +armStretch.worstRatio.toFixed(3), mesh: armStretch.worstMesh },
      legLeftSoleMinY: +leftSoleMinY.toFixed(4),
      legRightLeak: +rightLegMaxLeak.toFixed(7),
      legWorstStretch: { ratio: +legStretch.worstRatio.toFixed(3), mesh: legStretch.worstMesh },
      headMaxDisp: +headMoved.toFixed(4),
      headNonHeadLeak: +nonHeadLeak.toFixed(7),
      headWorstStretch: { ratio: +headStretch.worstRatio.toFixed(3), mesh: headStretch.worstMesh },
      cannonMaxDisp: +cannonMoved.toFixed(4),
      cannonLowerLeak: +cannonLeakArmsLegs.toFixed(7),
    },
    expectedLandmarks,
  };
}

// ---------------------------------------------------------------------------
// Main Pipeline
// ---------------------------------------------------------------------------

function main() {
  console.log("=== Sonar Titan Offline Optimization & 20-Bone Rigging Pipeline ===");
  console.log(`Source (read-only): ${SRC_GLB}`);

  const src = loadGlb(SRC_GLB);
  const srcGltf = src.gltf;
  const m0 = srcGltf.nodes[0].matrix || [1,0,0,0, 0,1,0,0, 0,0,1,0, 0,0,0,1];

  // Linear 3x3 orthogonal rotation part of n[0] for normals & tangents
  const xformPosRaw = (x, y, z) => [
    m0[0] * x + m0[4] * y + m0[8]  * z + m0[12],
    m0[1] * x + m0[5] * y + m0[9]  * z + m0[13],
    m0[2] * x + m0[6] * y + m0[10] * z + m0[14],
  ];
  const xformDir = (x, y, z) => {
    const nx = m0[0] * x + m0[4] * y + m0[8]  * z;
    const ny = m0[1] * x + m0[5] * y + m0[9]  * z;
    const nz = m0[2] * x + m0[6] * y + m0[10] * z;
    const l = Math.hypot(nx, ny, nz);
    return l > 1e-8 ? [nx / l, ny / l, nz / l] : [0, 1, 0];
  };

  // Pass 1: Find exact rawMinY across all kept meshes so soles rest at exact Y = 0.000000
  let rawMinY = Infinity;
  for (let mi = 0; mi < srcGltf.meshes.length; mi++) {
    if (PRUNE_MESHES.has(mi)) continue;
    const prim = srcGltf.meshes[mi].primitives[0];
    const pos = readAccessorFloat32(src, prim.attributes.POSITION);
    for (let i = 0; i < pos.length; i += 3) {
      const [, wy] = xformPosRaw(pos[i], pos[i + 1], pos[i + 2]);
      if (wy < rawMinY) rawMinY = wy;
    }
  }
  const PIVOT_DY = -rawMinY;
  console.log(`Pivot centering: dx=${PIVOT_DX}, dy=+${PIVOT_DY.toFixed(6)} (exact soles Y=0), dz=${PIVOT_DZ}`);

  // Pass 2: Extract, bake, decimate (m[0], m[43..47]), island-classify, and skin every kept mesh
  const regionStats = new Map();
  const matGroups = new Map(); // canonicalMatKey -> { srcMatIndices, matObj, sampleSrcMat, entries: [] }
  const landmarks = {
    headCrownY: -Infinity,
    chestCoreSum: [0, 0, 0, 0],
    bladeTipL: null, bladeTipLD: -1,
    bladeTipR: null, bladeTipRD: -1,
    cannonSumL: [0, 0, 0, 0],
    cannonSumR: [0, 0, 0, 0],
  };

  let keptRawTris = 0;
  let decimatedAfterTris = 0;

  for (let mi = 0; mi < srcGltf.meshes.length; mi++) {
    if (PRUNE_MESHES.has(mi)) continue;
    const prim = srcGltf.meshes[mi].primitives[0];
    const srcMatIdx = prim.material;
    const posIn = readAccessorFloat32(src, prim.attributes.POSITION);
    const normIn = readAccessorFloat32(src, prim.attributes.NORMAL);
    const uvIn = readAccessorFloat32(src, prim.attributes.TEXCOORD_0);
    const tanIn = prim.attributes.TANGENT !== undefined ? readAccessorFloat32(src, prim.attributes.TANGENT) : null;
    const idxIn = readAccessorUint32(src, prim.indices);
    keptRawTris += idxIn.length / 3;

    const nV = posIn.length / 3;
    const bakedPos = new Float32Array(nV * 3);
    const bakedNorm = new Float32Array(nV * 3);
    const bakedTan = tanIn ? new Float32Array(nV * 4) : null;

    for (let i = 0; i < nV; i++) {
      const [wx, wy, wz] = xformPosRaw(posIn[i * 3], posIn[i * 3 + 1], posIn[i * 3 + 2]);
      bakedPos[i * 3] = wx + PIVOT_DX;
      bakedPos[i * 3 + 1] = wy + PIVOT_DY;
      bakedPos[i * 3 + 2] = wz + PIVOT_DZ;

      const [nx, ny, nz] = xformDir(normIn[i * 3], normIn[i * 3 + 1], normIn[i * 3 + 2]);
      bakedNorm[i * 3] = nx;
      bakedNorm[i * 3 + 1] = ny;
      bakedNorm[i * 3 + 2] = nz;

      if (bakedTan) {
        const [tx, ty, tz] = xformDir(tanIn[i * 4], tanIn[i * 4 + 1], tanIn[i * 4 + 2]);
        bakedTan[i * 4] = tx;
        bakedTan[i * 4 + 1] = ty;
        bakedTan[i * 4 + 2] = tz;
        bakedTan[i * 4 + 3] = tanIn[i * 4 + 3] >= 0 ? 1 : -1;
      }
    }

    let meshData = { pos: bakedPos, norm: bakedNorm, uv: uvIn, tan: bakedTan, idx: idxIn };

    // Cleanly decimate over-dense speaker grilles (m[43..47]), face disc (m[0]), and micro-bevels
    if (DECIMATE_CONFIG[mi]) {
      const cfg = DECIMATE_CONFIG[mi];
      const beforeT = meshData.idx.length / 3;
      meshData = decimateGridMesh(meshData, cfg.cellSize, cfg.normalBuckets);
      const afterT = meshData.idx.length / 3;
      if (mi === 0 || (mi >= 43 && mi <= 47)) decimatedAfterTris += afterT;
      console.log(`  Decimated m[${mi}] (${cfg.label}): ${beforeT} -> ${afterT} tris (${meshData.pos.length / 3} verts)`);
    }

    // Connected-component island analysis & anatomical skinning
    const { islands, vertIsland } = extractIslands(meshData.pos, meshData.idx);
    const islandRegion = new Map();
    for (const [id, isl] of islands.entries()) {
      const reg = classifyIsland(mi, isl);
      islandRegion.set(id, reg);
      regionStats.set(reg, (regionStats.get(reg) || 0) + isl.tris);
    }

    const vCount = meshData.pos.length / 3;
    const joints = new Uint8Array(vCount * 4);
    const weights = new Uint8Array(vCount * 4);
    for (let i = 0; i < vCount; i++) {
      const px = meshData.pos[i * 3], py = meshData.pos[i * 3 + 1], pz = meshData.pos[i * 3 + 2];
      const islId = vertIsland[i];
      const reg = islId >= 0 ? islandRegion.get(islId) : "chest_torso";
      const { j, w } = computeVertexWeights(reg, px, py, pz);
      joints[i * 4] = j[0]; joints[i * 4 + 1] = j[1]; joints[i * 4 + 2] = j[2]; joints[i * 4 + 3] = j[3];
      weights[i * 4] = w[0]; weights[i * 4 + 1] = w[1]; weights[i * 4 + 2] = w[2]; weights[i * 4 + 3] = w[3];

      // Measure exact landmarks for manifest.json
      if (reg === "head" && py > landmarks.headCrownY) landmarks.headCrownY = py;
      if (mi === 18) {
        landmarks.chestCoreSum[0] += px;
        landmarks.chestCoreSum[1] += py;
        landmarks.chestCoreSum[2] += pz;
        landmarks.chestCoreSum[3] += 1;
      }
      if (mi === 49 && reg === "blade_L") {
        const d = Math.hypot(px, pz);
        if (d > landmarks.bladeTipLD) { landmarks.bladeTipLD = d; landmarks.bladeTipL = [px, py, pz]; }
      }
      if (mi === 49 && reg === "blade_R") {
        const d = Math.hypot(px, pz);
        if (d > landmarks.bladeTipRD) { landmarks.bladeTipRD = d; landmarks.bladeTipR = [px, py, pz]; }
      }
      if ((mi === 1 || mi === 37) && reg === "cannon_L") {
        landmarks.cannonSumL[0] += px; landmarks.cannonSumL[1] += py; landmarks.cannonSumL[2] += pz; landmarks.cannonSumL[3] += 1;
      }
      if (mi === 37 && reg === "cannon_R") {
        landmarks.cannonSumR[0] += px; landmarks.cannonSumR[1] += py; landmarks.cannonSumR[2] += pz; landmarks.cannonSumR[3] += 1;
      }
    }

    // Group by deduplicated canonical material JSON (ignoring material name)
    const matClone = JSON.parse(JSON.stringify(srcGltf.materials[srcMatIdx]));
    delete matClone.name;
    const matKey = JSON.stringify(matClone);
    let grp = matGroups.get(matKey);
    if (!grp) {
      const meta = SEMANTIC_MAT_BY_SRC[srcMatIdx] || { name: `titan_mat_${srcMatIdx}`, isMetal: true, isEmissive: false };
      grp = {
        key: matKey,
        name: meta.name,
        isMetal: meta.isMetal,
        isEmissive: meta.isEmissive,
        matObj: matClone,
        srcMatIndices: new Set(),
        entries: [],
      };
      matGroups.set(matKey, grp);
    }
    grp.srcMatIndices.add(srcMatIdx);
    grp.entries.push({
      mi,
      pos: meshData.pos,
      norm: meshData.norm,
      uv: meshData.uv,
      tan: meshData.tan,
      idx: meshData.idx,
      joints,
      weights,
    });
  }

  console.log(`\nDeduplicated materials: ${srcGltf.materials.length} -> ${matGroups.size} unique groups`);
  console.log(`Total decimated grilles + face disc: ${decimatedAfterTris} tris`);
  console.log("Anatomical region triangle counts:");
  for (const [reg, tc] of [...regionStats.entries()].sort((a, b) => b[1] - a[1])) {
    console.log(`  ${reg.padEnd(18)}: ${tc} tris`);
  }

  // Pass 3: Optimize all embedded images referenced by kept materials via Pillow helper
  const usedTexIndices = new Set();
  const collectTexIdx = (obj) => {
    if (!obj || typeof obj !== "object") return;
    if (obj.baseColorTexture) usedTexIndices.add(obj.baseColorTexture.index);
    if (obj.normalTexture) usedTexIndices.add(obj.normalTexture.index);
    if (obj.emissiveTexture) usedTexIndices.add(obj.emissiveTexture.index);
    if (obj.metallicRoughnessTexture) usedTexIndices.add(obj.metallicRoughnessTexture.index);
    if (obj.occlusionTexture) usedTexIndices.add(obj.occlusionTexture.index);
    if (obj.pbrMetallicRoughness) collectTexIdx(obj.pbrMetallicRoughness);
  };
  for (const grp of matGroups.values()) collectTexIdx(grp.matObj);

  const usedImageIndices = new Set();
  for (const ti of usedTexIndices) {
    usedImageIndices.add(srcGltf.textures[ti].source);
  }
  const sortedImgIndices = [...usedImageIndices].sort((a, b) => a - b);

  const tmpTexDir = fs.mkdtempSync(path.join(os.tmpdir(), "sonar-titan-tex-"));
  const texJobs = sortedImgIndices.map((imgIdx) => {
    const im = srcGltf.images[imgIdx];
    const bv = srcGltf.bufferViews[im.bufferView];
    const cfg = IMAGE_OPT_CONFIG[imgIdx] || { maxSize: 512, quality: 82, subsampling: 2, name: `tex_${imgIdx}` };
    return {
      id: `img_${imgIdx}`,
      imgIdx,
      name: cfg.name,
      glbPath: SRC_GLB,
      offset: src.binOffsetInFile + (bv.byteOffset || 0),
      length: bv.byteLength,
      maxSize: cfg.maxSize,
      quality: cfg.quality,
      subsampling: cfg.subsampling,
    };
  });

  let texResults;
  let texBufs;
  try {
    texResults = runPythonHelper({ action: "optimize", outDir: tmpTexDir, jobs: texJobs });
    texBufs = texResults.map((r) => fs.readFileSync(r.outPath));
  } finally {
    fs.rmSync(tmpTexDir, { recursive: true, force: true });
  }

  let totalRawImgB = 0, totalOptImgB = 0;
  console.log("\nOptimized embedded textures:");
  for (let i = 0; i < texResults.length; i++) {
    const r = texResults[i];
    totalRawImgB += r.origBytes;
    totalOptImgB += r.bytes;
    console.log(
      `  img[${String(texJobs[i].imgIdx).padStart(2)}] ${texJobs[i].name.padEnd(22)} ` +
      `${r.origWidth}x${r.origHeight} (${r.origFormat}) -> ${r.width}x${r.height} (JPEG) ` +
      `${(r.origBytes / 1024).toFixed(1)}KB -> ${(r.bytes / 1024).toFixed(1)}KB`
    );
  }
  console.log(`  Total images: ${(totalRawImgB / 1048576).toFixed(2)} MiB -> ${(totalOptImgB / 1048576).toFixed(3)} MiB`);

  // Pass 4: Merge & weld each material group into SkinnedMesh primitive(s)
  // Using creaseDeg=70° cleanly welds smooth curved seams while preserving 90° armor bevels crisp!
  const bin = new BinBuilder();
  const bufferViews = [];
  const accessors = [];
  const images = [];
  const textures = [];
  const samplers = [{ magFilter: 9729, minFilter: 9987, wrapS: 10497, wrapT: 10497 }];
  const materials = [];
  const meshes = [];

  const oldImgToNewImg = new Map();
  for (let i = 0; i < sortedImgIndices.length; i++) {
    const oldImgIdx = sortedImgIndices[i];
    const { byteOffset, byteLength } = bin.append(texBufs[i]);
    const bvIdx = bufferViews.length;
    bufferViews.push({ buffer: 0, byteOffset, byteLength });
    const newImgIdx = images.length;
    images.push({
      name: texJobs[i].name,
      mimeType: "image/jpeg",
      bufferView: bvIdx,
    });
    oldImgToNewImg.set(oldImgIdx, newImgIdx);
  }

  const oldTexToNewTex = new Map();
  for (const oldTexIdx of [...usedTexIndices].sort((a, b) => a - b)) {
    const newImgIdx = oldImgToNewImg.get(srcGltf.textures[oldTexIdx].source);
    const newTexIdx = textures.length;
    textures.push({ sampler: 0, source: newImgIdx });
    oldTexToNewTex.set(oldTexIdx, newTexIdx);
  }

  const remapMatTextures = (matObj) => {
    const m = JSON.parse(JSON.stringify(matObj));
    const fixRef = (ref) => {
      if (ref && typeof ref.index === "number") {
        ref.index = oldTexToNewTex.get(ref.index);
      }
    };
    if (m.pbrMetallicRoughness) {
      fixRef(m.pbrMetallicRoughness.baseColorTexture);
      fixRef(m.pbrMetallicRoughness.metallicRoughnessTexture);
    }
    fixRef(m.normalTexture);
    fixRef(m.emissiveTexture);
    fixRef(m.occlusionTexture);
    return m;
  };

  const addAccessor = (typedArr, componentType, type, target, normalized = false, withMinMax = false) => {
    const { byteOffset, byteLength } = bin.append(typedArr);
    const bvIdx = bufferViews.length;
    const bv = { buffer: 0, byteOffset, byteLength };
    if (target) bv.target = target;
    bufferViews.push(bv);

    const nc = TYPE_NUM_COMPS[type];
    const acc = {
      bufferView: bvIdx,
      componentType,
      count: typedArr.length / nc,
      type,
    };
    if (normalized) acc.normalized = true;
    if (withMinMax) {
      const { min, max } = computeMinMax(typedArr, nc);
      acc.min = min;
      acc.max = max;
    }
    const accIdx = accessors.length;
    accessors.push(acc);
    return accIdx;
  };

  const emissiveMaterialNames = [];
  const metalMaterialNames = [];

  console.log("\nMerged SkinnedMesh primitives:");
  let totalOutVerts = 0, totalOutTris = 0;

  for (const grp of matGroups.values()) {
    const matClean = remapMatTextures(grp.matObj);
    matClean.name = grp.name;
    const matIdx = materials.length;
    materials.push(matClean);
    if (grp.isEmissive) emissiveMaterialNames.push(grp.name);
    if (grp.isMetal) metalMaterialNames.push(grp.name);

    const hasTextures = Boolean(
      matClean.pbrMetallicRoughness?.baseColorTexture ||
      matClean.normalTexture ||
      matClean.emissiveTexture
    );
    const keepTangent = Boolean(matClean.normalTexture) && grp.entries.every((e) => e.tan !== null);
    // Crease angle: normal-mapped carbon armor & cylindrical cannons weld smoothly across curved seams
    // while hard-faceted trim/blades preserve crisp 90° edges!
    const creaseDeg =
      grp.name === "titan_carbon_armor_emissive" || grp.name === "titan_cannon_metal" ? 95
      : grp.name === "titan_jetpack_metal" ? 90
      : 82;

    const prims = buildMergedPrimitives(grp.entries, {
      hasTextures,
      keepTangent,
      creaseDeg,
      groupName: grp.name,
    });

    for (const pr of prims) {
      const attrs = {};
      attrs.POSITION = addAccessor(pr.pos, COMP_FLOAT, "VEC3", TARGET_ARRAY_BUFFER, false, true);
      attrs.NORMAL = addAccessor(pr.norm, COMP_FLOAT, "VEC3", TARGET_ARRAY_BUFFER, false, false);
      if (pr.uv) {
        attrs.TEXCOORD_0 = addAccessor(
          pr.uv,
          pr.useU16Uv ? COMP_USHORT : COMP_FLOAT,
          "VEC2",
          TARGET_ARRAY_BUFFER,
          pr.useU16Uv,
          false
        );
      }
      if (pr.tan) {
        attrs.TANGENT = addAccessor(pr.tan, COMP_FLOAT, "VEC4", TARGET_ARRAY_BUFFER, false, false);
      }
      attrs.JOINTS_0 = addAccessor(pr.joints, COMP_UBYTE, "VEC4", TARGET_ARRAY_BUFFER, false, false);
      attrs.WEIGHTS_0 = addAccessor(pr.weights, COMP_UBYTE, "VEC4", TARGET_ARRAY_BUFFER, true, false);
      const indicesAcc = addAccessor(pr.indices, COMP_USHORT, "SCALAR", TARGET_ELEMENT_ARRAY_BUFFER, false, false);

      meshes.push({
        name: pr.name,
        primitives: [{
          attributes: attrs,
          indices: indicesAcc,
          material: matIdx,
          mode: 4,
        }],
      });

      totalOutVerts += pr.vertCount;
      totalOutTris += pr.triCount;
      console.log(
        `  [${String(meshes.length - 1).padStart(2)}] ${pr.name.padEnd(28)} ` +
        `v=${String(pr.vertCount).padStart(5)} t=${String(pr.triCount).padStart(5)} ` +
        `uv=${pr.uv ? (pr.useU16Uv ? "U16" : "F32") : "none"} tan=${pr.tan ? "yes" : "no"}`
      );
    }
  }

  // Pass 5: Build exact 20-bone node hierarchy & inverseBindMatrices
  const ibmData = new Float32Array(SKELETON_JOINTS.length * 16);
  for (let i = 0; i < SKELETON_JOINTS.length; i++) {
    const [px, py, pz] = SKELETON_JOINTS[i].pos;
    const o = i * 16;
    ibmData[o + 0] = 1;  ibmData[o + 1] = 0;  ibmData[o + 2] = 0;  ibmData[o + 3] = 0;
    ibmData[o + 4] = 0;  ibmData[o + 5] = 1;  ibmData[o + 6] = 0;  ibmData[o + 7] = 0;
    ibmData[o + 8] = 0;  ibmData[o + 9] = 0;  ibmData[o + 10] = 1; ibmData[o + 11] = 0;
    ibmData[o + 12] = -px; ibmData[o + 13] = -py; ibmData[o + 14] = -pz; ibmData[o + 15] = 1;
  }
  const ibmAccIdx = addAccessor(ibmData, COMP_FLOAT, "MAT4", null, false, false);

  // Node 0: sonar_titan_root
  // Nodes 1..20: joints 0..19 (nodeIdx = jointIdx + 1)
  // Nodes 21..: SkinnedMesh nodes (siblings of root joint!)
  const nodes = [];
  const rootChildren = [1];
  nodes.push({ name: "sonar_titan_root", children: rootChildren });

  const jointChildren = Array.from({ length: SKELETON_JOINTS.length }, () => []);
  for (let ji = 0; ji < SKELETON_JOINTS.length; ji++) {
    const p = SKELETON_JOINTS[ji].parent;
    if (p >= 0) jointChildren[p].push(ji + 1);
  }

  const skinJointNodeIndices = [];
  for (let ji = 0; ji < SKELETON_JOINTS.length; ji++) {
    const spec = SKELETON_JOINTS[ji];
    const pPos = spec.parent >= 0 ? SKELETON_JOINTS[spec.parent].pos : [0, 0, 0];
    const localT = [
      +(spec.pos[0] - pPos[0]).toFixed(6),
      +(spec.pos[1] - pPos[1]).toFixed(6),
      +(spec.pos[2] - pPos[2]).toFixed(6),
    ];
    const node = { name: spec.name };
    if (localT[0] !== 0 || localT[1] !== 0 || localT[2] !== 0) {
      node.translation = localT;
    }
    if (jointChildren[ji].length > 0) {
      node.children = jointChildren[ji];
    }
    skinJointNodeIndices.push(nodes.length);
    nodes.push(node);
  }

  for (let mi = 0; mi < meshes.length; mi++) {
    const meshNodeIdx = nodes.length;
    nodes.push({
      name: meshes[mi].name,
      mesh: mi,
      skin: 0,
    });
    rootChildren.push(meshNodeIdx);
  }

  const binBuf = bin.finish();

  const outGltf = {
    asset: {
      version: "2.0",
      generator: "optimize_sonar_titan.mjs (Three.js r170 native SkinnedMesh)",
      extras: srcGltf.asset?.extras,
    },
    extensionsUsed: ["KHR_materials_emissive_strength"],
    scene: 0,
    scenes: [{ name: "SonarTitanScene", nodes: [0] }],
    nodes,
    skins: [{
      name: "sonar_titan_skeleton",
      inverseBindMatrices: ibmAccIdx,
      skeleton: skinJointNodeIndices[0],
      joints: skinJointNodeIndices,
    }],
    meshes,
    materials,
    textures,
    images,
    samplers,
    accessors,
    bufferViews,
    buffers: [{ byteLength: binBuf.length }],
  };

  const outBytes = writeGlb(OUT_GLB, outGltf, binBuf);
  console.log(`\nWrote ${OUT_GLB}: ${outBytes.toLocaleString()} B (${(outBytes / 1048576).toFixed(3)} MiB / ${(outBytes / 1e6).toFixed(3)} MB)`);
  console.log(`Total output geometry: ${totalOutTris.toLocaleString()} tris, ${totalOutVerts.toLocaleString()} verts, ${meshes.length} SkinnedMeshes, ${SKELETON_JOINTS.length} joints`);

  // Pass 6: Run MANDATORY verification & live CPU-skinning articulation check
  console.log("\n=== Running Mandatory GLB, Pillow & Articulation Kinematics Verification ===");
  const chestCorePos = [
    +(landmarks.chestCoreSum[0] / landmarks.chestCoreSum[3]).toFixed(4),
    +(landmarks.chestCoreSum[1] / landmarks.chestCoreSum[3]).toFixed(4),
    +(landmarks.chestCoreSum[2] / landmarks.chestCoreSum[3]).toFixed(4),
  ];
  const cannonPosL = [
    +(landmarks.cannonSumL[0] / landmarks.cannonSumL[3]).toFixed(4),
    +(landmarks.cannonSumL[1] / landmarks.cannonSumL[3]).toFixed(4),
    +(landmarks.cannonSumL[2] / landmarks.cannonSumL[3]).toFixed(4),
  ];
  const cannonPosR = [
    +(landmarks.cannonSumR[0] / landmarks.cannonSumR[3]).toFixed(4),
    +(landmarks.cannonSumR[1] / landmarks.cannonSumR[3]).toFixed(4),
    +(landmarks.cannonSumR[2] / landmarks.cannonSumR[3]).toFixed(4),
  ];
  const bladeTipL = landmarks.bladeTipL.map((v) => +v.toFixed(4));
  const bladeTipR = landmarks.bladeTipR.map((v) => +v.toFixed(4));

  const report = verifyGeneratedGlb(OUT_GLB, {
    headCrownY: +landmarks.headCrownY.toFixed(4),
    chestCorePos,
    bladeTipL,
    bladeTipR,
    cannonPosL,
    cannonPosR,
  });

  console.log("GLB structural + accessor + UINT16 + UBYTE4 weight checks: PASS");
  console.log(`Pillow image decode verification: PASS (${report.imgReports.length}/${images.length} images decoded cleanly)`);
  console.log("Live CPU-skinning articulation kinematics:", JSON.stringify(report.kinematics, null, 2));

  // Pass 7: Write models/bosses/manifest.json
  const manifest = {
    version: 1,
    generatedAt: new Date().toISOString(),
    coordinateSystem: {
      up: "+Y",
      forward: "+Z",
      anatomicalLeft: "+X",
      anatomicalRight: "-X",
      pivot: "feet_midpoint_ground",
    },
    file: "sonar_titan.glb",
    source: "battle-armour_sonar_titan__virlance.glb",
    bytes: report.bytes,
    tris: report.totalTris,
    verts: report.totalVerts,
    meshes: report.meshCount,
    joints: SKELETON_JOINTS.length,
    bounds: report.bounds,
    height: report.bounds.size[1],
    headCrownY: +landmarks.headCrownY.toFixed(4),
    chestCorePos,
    bladeTipL,
    bladeTipR,
    cannonPosL,
    cannonPosR,
    keyBones: {
      root: "root",
      pelvis: "pelvis",
      spine: "spine",
      chest: "chest",
      neck: "neck",
      head: "head",
      leftArm: ["shoulder_L", "elbow_L", "wrist_L"],
      rightArm: ["shoulder_R", "elbow_R", "wrist_R"],
      shoulder_L: "shoulder_L",
      elbow_L: "elbow_L",
      wrist_L: "wrist_L",
      shoulder_R: "shoulder_R",
      elbow_R: "elbow_R",
      wrist_R: "wrist_R",
      cannons_L: "cannons_L",
      cannons_R: "cannons_R",
      leftLeg: ["hip_L", "knee_L", "ankle_L"],
      rightLeg: ["hip_R", "knee_R", "ankle_R"],
      hip_L: "hip_L",
      knee_L: "knee_L",
      ankle_L: "ankle_L",
      hip_R: "hip_R",
      knee_R: "knee_R",
      ankle_R: "ankle_R",
    },
    jointNames: SKELETON_JOINTS.map((j) => j.name),
    emissiveMaterialNames,
    metalMaterialNames,
    recommendedScale: 6.0,
    recommendedHeightMeters: +(report.bounds.size[1] * 6.0).toFixed(2),
  };

  fs.mkdirSync(OUT_DIR, { recursive: true });
  fs.writeFileSync(OUT_MANIFEST, JSON.stringify(manifest, null, 2) + "\n", "utf8");
  console.log(`\nWrote ${OUT_MANIFEST}`);
  console.log("=== ALL CHECKS PASSED ===");
}

main();
