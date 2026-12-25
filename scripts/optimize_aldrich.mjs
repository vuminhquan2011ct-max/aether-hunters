#!/usr/bin/env node
/**
 * Aldrich, Devourer of Gods (Aetherion boss) GLB optimizer.
 *
 * Source : models/aldrich_devourer_of_gods.glb       (126.24 MB, strictly READ-ONLY)
 * Output : models/bosses/aldrich_aetherion.glb       (target <= 5.0 MB, hard max <= 5.5 MB)
 *          models/bosses/aldrich_aetherion_manifest.json
 * Helper : scripts/optimize_aldrich_textures.py      (py -3.11 + Pillow + numpy)
 *
 * Pipeline:
 *   1. Evaluate skinned rest pose (nodeWorld[j] * IBM[j]) on all 13 meshes to get
 *      the true upright pose (raw unskinned POSITION is rotated 90 deg).
 *   2. Apply 180 deg Y rotation (x'=-x, y'=y, z'=-z) so Aldrich faces +Z FORWARD,
 *      +Y UP, anatomical LEFT = +X, anatomical RIGHT = -X, tail trails -Z.
 *   3. Shift every vertex & bone by [0, -solidMinY, 0] (~+0.6644m) so the solid
 *      sludge base rests flush at Y = 0.0000 with XZ origin (0,0) beneath torso.
 *   4. Trim subterranean Fur 1..6 mist cards (drop tris with all 3 verts Y < -0.05;
 *      clamp remaining stray mist verts up to Y >= 0.02).
 *   5. Strip duplicate TEXCOORD_1 & TEXCOORD_2; merge Mesh[0]+Mesh[1] and split
 *      into 5 clean meshes/materials (gwyndolin_body_mat OPAQUE, gwyndolin_cloth_mat
 *      MASK 0.45, gwyndolin_mist_mat BLEND, aldrich_sludge_mat OPAQUE,
 *      aldrich_weapon_mat OPAQUE).
 *   6. Remap all 166 DS3 joints onto clean 26-bone identity-rest skeleton (fixing
 *      mirrored L/R labels, parenting glaive 100% rigid under hand_R, folding
 *      fingers & Bone_0108), weld duplicate verts, emit 100% UINT16 indices,
 *      UBYTE JOINTS_0, normalized UBYTE WEIGHTS_0 (sum === 255).
 *   7. Convert KHR_materials_pbrSpecularGlossiness -> standard pbrMetallicRoughness
 *      via Pillow+numpy, completely removing the extension (no extensionsRequired!).
 *   8. Structural + Pillow decode + vendored Three.js r170 GLTFLoader native parse
 *      + live CPU-skinning kinematics verification.
 */

import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { registerHooks } from "node:module";
import { fileURLToPath, pathToFileURL } from "node:url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, "..");
const SRC_GLB = path.join(ROOT_DIR, "models", "aldrich_devourer_of_gods.glb");
const OUT_DIR = path.join(ROOT_DIR, "models", "bosses");
const OUT_GLB = path.join(OUT_DIR, "aldrich_aetherion.glb");
const OUT_MANIFEST = path.join(OUT_DIR, "aldrich_aetherion_manifest.json");
const PY_TEX_HELPER = path.join(__dirname, "optimize_aldrich_textures.py");

const TARGET_BYTES = 5_000_000;
const HARD_MAX_BYTES = 5_500_000;

// ---------------------------------------------------------------------------
// glTF constants
// ---------------------------------------------------------------------------
const GLB_MAGIC = 0x46546c67;
const CHUNK_JSON = 0x4e4f534a;
const CHUNK_BIN = 0x004e4942;
const COMP_BYTE = 5120;
const COMP_UBYTE = 5121;
const COMP_SHORT = 5122;
const COMP_USHORT = 5123;
const COMP_UINT = 5125;
const COMP_FLOAT = 5126;
const TARGET_ARRAY_BUFFER = 34962;
const TARGET_ELEMENT_ARRAY_BUFFER = 34963;
const TYPE_NUM_COMPS = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4, MAT2: 4, MAT3: 9, MAT4: 16 };
const COMP_BYTE_SIZE = { [COMP_BYTE]: 1, [COMP_UBYTE]: 1, [COMP_SHORT]: 2, [COMP_USHORT]: 2, [COMP_UINT]: 4, [COMP_FLOAT]: 4 };

// ---------------------------------------------------------------------------
// Clean 26-bone identity-rest skeleton (0..25)
// After 180 deg Y rotation: raw DS3 R_Arm* -> anatomical L (+X),
// raw DS3 L_Arm* -> anatomical R (-X) holding glaive (R_Wepon1_031).
// ---------------------------------------------------------------------------
const SKELETON = [
  { name: "root",         parent: -1 }, // 0
  { name: "pelvis",       parent: 0 },  // 1
  { name: "underspine_1", parent: 1 },  // 2
  { name: "underspine_2", parent: 2 },  // 3
  { name: "underspine_3", parent: 3 },  // 4
  { name: "underspine_4", parent: 4 },  // 5
  { name: "spine",        parent: 5 },  // 6
  { name: "chest",        parent: 6 },  // 7
  { name: "neck",         parent: 7 },  // 8
  { name: "head",         parent: 8 },  // 9
  { name: "clavicle_L",   parent: 7 },  // 10
  { name: "upperarm_L",   parent: 10 }, // 11
  { name: "forearm_L",    parent: 11 }, // 12
  { name: "hand_L",       parent: 12 }, // 13
  { name: "clavicle_R",   parent: 7 },  // 14
  { name: "upperarm_R",   parent: 14 }, // 15
  { name: "forearm_R",    parent: 15 }, // 16
  { name: "hand_R",       parent: 16 }, // 17
  { name: "glaive",       parent: 17 }, // 18
  { name: "tail_1",       parent: 1 },  // 19
  { name: "tail_2",       parent: 19 }, // 20
  { name: "tail_3",       parent: 20 }, // 21
  { name: "tail_4",       parent: 21 }, // 22
  { name: "tail_5",       parent: 22 }, // 23
  { name: "tail_6",       parent: 23 }, // 24
  { name: "tail_7",       parent: 24 }, // 25
];
const J = Object.fromEntries(SKELETON.map((b, i) => [b.name, i]));

// Exact DS3 node name -> clean bone (unlisted sub-bones walk up the DS3 parent chain!)
const DS3_TO_BONE = {
  "_rootJoint": "root",
  "Master_02": "root",
  "Pelvis_03": "pelvis",
  "UnderSpine01_04": "pelvis",
  "UnderSpine02_05": "underspine_1",
  "UnderSpine03_06": "underspine_2",
  "UnderSpine04_07": "underspine_3",
  "UnderSpine05_08": "underspine_4",
  "Spine01_09": "spine",
  "Spine02_010": "spine",
  "Spine03_011": "chest",
  "Neck1_051": "neck",
  "Neck2_052": "neck",
  "Head_053": "head",
  // Mirrored L/R fix after 180 deg Y rotation:
  "R_ArmCollarbone_012": "clavicle_L",
  "R_Arm1_013": "upperarm_L",
  "R_Arm2_014": "forearm_L",
  "R_Arm_Hand_015": "hand_L",
  "L_ArmCollarbone_032": "clavicle_R",
  "L_Arm1_033": "upperarm_R",
  "L_Arm2_034": "forearm_R",
  "L_Arm_Hand_035": "hand_R",
  "R_Wepon1_031": "glaive",
  "tail1_054": "tail_1",
  "tail2_055": "tail_2",
  "tail3_056": "tail_3",
  "tail4_057": "tail_4",
  "tail5_058": "tail_5",
  "tail6_059": "tail_6",
  "tail7_060": "tail_7",
  "tail8_061": "tail_7",
  // Special stray sleeve bone -> resolved by vertex X sign to forearm_L / forearm_R
  "Bone_0108": "@sleeve",
};

// Source DS3 node providing exact world rest position for each clean bone
const BONE_POS_SRC = {
  pelvis: "Pelvis_03",
  underspine_1: "UnderSpine02_05",
  underspine_2: "UnderSpine03_06",
  underspine_3: "UnderSpine04_07",
  underspine_4: "UnderSpine05_08",
  spine: "Spine01_09",
  chest: "Spine03_011",
  neck: "Neck1_051",
  head: "Head_053",
  clavicle_L: "R_ArmCollarbone_012",
  upperarm_L: "R_Arm1_013",
  forearm_L: "R_Arm2_014",
  hand_L: "R_Arm_Hand_015",
  clavicle_R: "L_ArmCollarbone_032",
  upperarm_R: "L_Arm1_033",
  forearm_R: "L_Arm2_034",
  hand_R: "L_Arm_Hand_035",
  glaive: "R_Wepon1_031",
  tail_1: "tail1_054",
  tail_2: "tail2_055",
  tail_3: "tail3_056",
  tail_4: "tail4_057",
  tail_5: "tail5_058",
  tail_6: "tail6_059",
  tail_7: "tail7_060",
};

// ---------------------------------------------------------------------------
// Math & Utility Helpers
// ---------------------------------------------------------------------------
const r4 = (v) => Math.round(v * 10000) / 10000;
const r6 = (v) => Math.round(v * 1e6) / 1e6;
const v3r = (v, f = r4) => [f(v[0]), f(v[1]), f(v[2])];
const sub3 = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const add3 = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const scale3 = (a, s) => [a[0] * s, a[1] * s, a[2] * s];
const dot3 = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const len3 = (a) => Math.hypot(a[0], a[1], a[2]);
const norm3 = (a) => { const l = len3(a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
const dist3 = (a, b) => len3(sub3(a, b));

function quantizeWeightsU8(pairs) {
  const merged = new Map();
  for (const [ji, w] of pairs) {
    if (!Number.isFinite(w) || w <= 1e-9) continue;
    merged.set(ji, (merged.get(ji) || 0) + w);
  }
  const all = [...merged.entries()].sort((a, b) => b[1] - a[1]);
  const totalAll = all.reduce((s, e) => s + e[1], 0);
  const sorted = all.slice(0, 4);
  if (sorted.length === 0) return { j: [0, 0, 0, 0], w: [255, 0, 0, 0], lost: 0 };
  const sum = sorted.reduce((s, e) => s + e[1], 0);
  const lost = totalAll > 0 ? (totalAll - sum) / totalAll : 0;
  const scaled = [0, 0, 0, 0];
  const joints = [0, 0, 0, 0];
  for (let i = 0; i < sorted.length; i++) {
    joints[i] = sorted[i][0];
    scaled[i] = (sorted[i][1] / sum) * 255;
  }
  const floors = scaled.map((v) => Math.floor(v));
  const rem = 255 - (floors[0] + floors[1] + floors[2] + floors[3]);
  if (rem > 0) {
    const order = [0, 1, 2, 3].sort((a, b) => (scaled[b] - floors[b]) - (scaled[a] - floors[a]));
    for (let k = 0; k < rem; k++) floors[order[k]] += 1;
  }
  for (let i = 0; i < 4; i++) if (floors[i] === 0) joints[i] = 0;
  return { j: joints, w: floors, lost };
}

function runPythonHelper(payload) {
  const candidates = process.platform === "win32"
    ? [["py", ["-3.11", PY_TEX_HELPER]], ["python", [PY_TEX_HELPER]]]
    : [["python3", [PY_TEX_HELPER]], ["python", [PY_TEX_HELPER]]];
  let lastErr = null;
  for (const [cmd, args] of candidates) {
    const res = spawnSync(cmd, args, { input: JSON.stringify(payload), encoding: "utf8", maxBuffer: 256 * 1024 * 1024 });
    if (!res.error && res.status === 0) return JSON.parse(res.stdout);
    lastErr = res.error ? res.error.message : `exit=${res.status}: ${res.stderr}`;
  }
  throw new Error(`Python Pillow helper failed: ${lastErr}`);
}

// ---------------------------------------------------------------------------
// 4x4 column-major matrix math (Float64)
// ---------------------------------------------------------------------------
function mat4Mul(a, b) {
  const o = new Float64Array(16);
  for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) {
    let s = 0;
    for (let k = 0; k < 4; k++) s += a[k * 4 + r] * b[c * 4 + k];
    o[c * 4 + r] = s;
  }
  return o;
}
function mat4FromTRS(t = [0, 0, 0], q = [0, 0, 0, 1], s = [1, 1, 1]) {
  const [x, y, z, w] = q;
  const xx = x * x, yy = y * y, zz = z * z, xy = x * y, xz = x * z, yz = y * z, wx = w * x, wy = w * y, wz = w * z;
  const m = new Float64Array(16);
  m[0] = (1 - 2 * (yy + zz)) * s[0]; m[1] = 2 * (xy + wz) * s[0]; m[2] = 2 * (xz - wy) * s[0];
  m[4] = 2 * (xy - wz) * s[1]; m[5] = (1 - 2 * (xx + zz)) * s[1]; m[6] = 2 * (yz + wx) * s[1];
  m[8] = 2 * (xz + wy) * s[2]; m[9] = 2 * (yz - wx) * s[2]; m[10] = (1 - 2 * (xx + yy)) * s[2];
  m[12] = t[0]; m[13] = t[1]; m[14] = t[2]; m[15] = 1;
  return m;
}
function mat4Translation(t) { return mat4FromTRS(t); }
function xformPoint(m, x, y, z) {
  return [
    m[0] * x + m[4] * y + m[8] * z + m[12],
    m[1] * x + m[5] * y + m[9] * z + m[13],
    m[2] * x + m[6] * y + m[10] * z + m[14],
  ];
}
function xformDir(m, x, y, z) {
  return [
    m[0] * x + m[4] * y + m[8] * z,
    m[1] * x + m[5] * y + m[9] * z,
    m[2] * x + m[6] * y + m[10] * z,
  ];
}
function mat3InvTranspose(m) {
  const a = m[0], b = m[4], c = m[8], d = m[1], e = m[5], f = m[9], g = m[2], h = m[6], i = m[10];
  const det = a * (e * i - f * h) - b * (d * i - f * g) + c * (d * h - e * g);
  const id = Math.abs(det) > 1e-12 ? 1 / det : 1;
  return [
    (e * i - f * h) * id, -(d * i - f * g) * id, (d * h - e * g) * id,
    -(b * i - c * h) * id, (a * i - c * g) * id, -(a * h - b * g) * id,
    (b * f - c * e) * id, -(a * f - c * d) * id, (a * e - b * d) * id,
  ];
}
function mat4Invert(m) {
  const inv = new Float64Array(16);
  inv[0] = m[5] * m[10] * m[15] - m[5] * m[11] * m[14] - m[9] * m[6] * m[15] + m[9] * m[7] * m[14] + m[13] * m[6] * m[11] - m[13] * m[7] * m[10];
  inv[4] = -m[4] * m[10] * m[15] + m[4] * m[11] * m[14] + m[8] * m[6] * m[15] - m[8] * m[7] * m[14] - m[12] * m[6] * m[11] + m[12] * m[7] * m[10];
  inv[8] = m[4] * m[9] * m[15] - m[4] * m[11] * m[13] - m[8] * m[5] * m[15] + m[8] * m[7] * m[13] + m[12] * m[5] * m[11] - m[12] * m[7] * m[9];
  inv[12] = -m[4] * m[9] * m[14] + m[4] * m[10] * m[13] + m[8] * m[5] * m[14] - m[8] * m[6] * m[13] - m[12] * m[5] * m[10] + m[12] * m[6] * m[9];
  inv[1] = -m[1] * m[10] * m[15] + m[1] * m[11] * m[14] + m[9] * m[2] * m[15] - m[9] * m[3] * m[14] - m[13] * m[2] * m[11] + m[13] * m[3] * m[10];
  inv[5] = m[0] * m[10] * m[15] - m[0] * m[11] * m[14] - m[8] * m[2] * m[15] + m[8] * m[3] * m[14] + m[12] * m[2] * m[11] - m[12] * m[3] * m[10];
  inv[9] = -m[0] * m[9] * m[15] + m[0] * m[11] * m[13] + m[8] * m[1] * m[15] - m[8] * m[3] * m[13] - m[12] * m[1] * m[11] + m[12] * m[3] * m[9];
  inv[13] = m[0] * m[9] * m[14] - m[0] * m[10] * m[13] - m[8] * m[1] * m[14] + m[8] * m[2] * m[13] + m[12] * m[1] * m[10] - m[12] * m[2] * m[9];
  inv[2] = m[1] * m[6] * m[15] - m[1] * m[7] * m[14] - m[5] * m[2] * m[15] + m[5] * m[3] * m[14] + m[13] * m[2] * m[7] - m[13] * m[3] * m[6];
  inv[6] = -m[0] * m[6] * m[15] + m[0] * m[7] * m[14] + m[4] * m[2] * m[15] - m[4] * m[3] * m[14] - m[12] * m[2] * m[7] + m[12] * m[3] * m[6];
  inv[10] = m[0] * m[5] * m[15] - m[0] * m[7] * m[13] - m[4] * m[1] * m[15] + m[4] * m[3] * m[13] + m[12] * m[1] * m[7] - m[12] * m[3] * m[5];
  inv[14] = -m[0] * m[5] * m[14] + m[0] * m[6] * m[13] + m[4] * m[1] * m[14] - m[4] * m[2] * m[13] - m[12] * m[1] * m[6] + m[12] * m[2] * m[5];
  inv[3] = -m[1] * m[6] * m[11] + m[1] * m[7] * m[10] + m[5] * m[2] * m[11] - m[5] * m[3] * m[10] - m[9] * m[2] * m[7] + m[9] * m[3] * m[6];
  inv[7] = m[0] * m[6] * m[11] - m[0] * m[7] * m[10] - m[4] * m[2] * m[11] + m[4] * m[3] * m[10] + m[8] * m[2] * m[7] - m[8] * m[3] * m[6];
  inv[11] = -m[0] * m[5] * m[11] + m[0] * m[7] * m[9] + m[4] * m[1] * m[11] - m[4] * m[3] * m[9] - m[8] * m[1] * m[7] + m[8] * m[3] * m[5];
  inv[15] = m[0] * m[5] * m[10] - m[0] * m[6] * m[9] - m[4] * m[1] * m[10] + m[4] * m[2] * m[9] + m[8] * m[1] * m[6] - m[8] * m[2] * m[5];
  const det = m[0] * inv[0] + m[1] * inv[4] + m[2] * inv[8] + m[3] * inv[12];
  const id = 1 / det;
  for (let i = 0; i < 16; i++) inv[i] *= id;
  return inv;
}
function quatAxisAngle(axis, deg) {
  const a = (deg * Math.PI) / 180 / 2;
  const s = Math.sin(a);
  const n = norm3(axis);
  return [n[0] * s, n[1] * s, n[2] * s, Math.cos(a)];
}

// ---------------------------------------------------------------------------
// GLB reader (strictly read-only)
// ---------------------------------------------------------------------------
function loadGlb(fullPath) {
  const buf = fs.readFileSync(fullPath);
  if (buf.readUInt32LE(0) !== GLB_MAGIC || buf.readUInt32LE(4) !== 2) throw new Error(`Invalid GLB header: ${fullPath}`);
  if (buf.readUInt32LE(8) !== buf.length) throw new Error(`GLB length mismatch: ${fullPath}`);
  const jsonLen = buf.readUInt32LE(12);
  if (buf.readUInt32LE(16) !== CHUNK_JSON) throw new Error(`Missing JSON chunk: ${fullPath}`);
  const gltf = JSON.parse(buf.subarray(20, 20 + jsonLen).toString("utf8"));
  const binHdr = 20 + jsonLen;
  const binLen = buf.readUInt32LE(binHdr);
  if (buf.readUInt32LE(binHdr + 4) !== CHUNK_BIN) throw new Error(`Missing BIN chunk: ${fullPath}`);
  const binOffsetInFile = binHdr + 8;
  return { fullPath, bytes: buf.length, gltf, bin: buf.subarray(binOffsetInFile, binOffsetInFile + binLen), binOffsetInFile, jsonLen };
}

function readScalar(bin, off, ct, normalized) {
  let v;
  switch (ct) {
    case COMP_FLOAT: return bin.readFloatLE(off);
    case COMP_UINT: v = bin.readUInt32LE(off); return normalized ? v / 4294967295 : v;
    case COMP_USHORT: v = bin.readUInt16LE(off); return normalized ? v / 65535 : v;
    case COMP_SHORT: v = bin.readInt16LE(off); return normalized ? Math.max(v / 32767, -1) : v;
    case COMP_UBYTE: v = bin.readUInt8(off); return normalized ? v / 255 : v;
    case COMP_BYTE: v = bin.readInt8(off); return normalized ? Math.max(v / 127, -1) : v;
    default: throw new Error(`Unsupported componentType ${ct}`);
  }
}

function readAccessor(src, accIdx, { raw = false } = {}) {
  const acc = src.gltf.accessors[accIdx];
  if (acc.sparse) throw new Error(`Sparse accessor ${accIdx} unsupported`);
  const nc = TYPE_NUM_COMPS[acc.type];
  const csz = COMP_BYTE_SIZE[acc.componentType];
  const bv = src.gltf.bufferViews[acc.bufferView];
  const base = (bv.byteOffset || 0) + (acc.byteOffset || 0);
  const stride = bv.byteStride || nc * csz;
  const norm = !raw && Boolean(acc.normalized);
  const out = new Float64Array(acc.count * nc);
  for (let i = 0; i < acc.count; i++) {
    const eo = base + i * stride;
    for (let c = 0; c < nc; c++) out[i * nc + c] = readScalar(src.bin, eo + c * csz, acc.componentType, norm);
  }
  return out;
}

function computeNodeWorlds(gltf) {
  const n = gltf.nodes.length;
  const local = gltf.nodes.map((nd) => (nd.matrix ? Float64Array.from(nd.matrix) : mat4FromTRS(nd.translation, nd.rotation, nd.scale)));
  const parent = new Array(n).fill(-1);
  gltf.nodes.forEach((nd, i) => (nd.children || []).forEach((c) => { parent[c] = i; }));
  const world = new Array(n).fill(null);
  const get = (i) => {
    if (world[i]) return world[i];
    world[i] = parent[i] < 0 ? local[i] : mat4Mul(get(parent[i]), local[i]);
    return world[i];
  };
  for (let i = 0; i < n; i++) get(i);
  return { world, parent, local };
}

// ---------------------------------------------------------------------------
// Bake skinned rest pose + 180 deg Y rotation (+Z forward, +Y up)
// ---------------------------------------------------------------------------
function bakeSkinnedMesh(src, prim, skinMats) {
  const a = prim.attributes;
  const pos = readAccessor(src, a.POSITION);
  const nrm = readAccessor(src, a.NORMAL);
  const uv = readAccessor(src, a.TEXCOORD_0);
  const idx = readAccessor(src, prim.indices);
  const jnt = readAccessor(src, a.JOINTS_0, { raw: true });
  const wts = readAccessor(src, a.WEIGHTS_0);
  const nV = pos.length / 3;

  const P = new Float64Array(nV * 3);
  const N = new Float64Array(nV * 3);
  const M = new Float64Array(16);

  for (let v = 0; v < nV; v++) {
    M.fill(0);
    let ws = 0;
    for (let k = 0; k < 4; k++) ws += wts[v * 4 + k];
    const invWs = ws > 1e-9 ? 1 / ws : 1;
    for (let k = 0; k < 4; k++) {
      const w = wts[v * 4 + k] * invWs;
      if (w <= 0) continue;
      const S = skinMats[jnt[v * 4 + k]];
      for (let e = 0; e < 16; e++) M[e] += w * S[e];
    }
    const p = xformPoint(M, pos[v * 3], pos[v * 3 + 1], pos[v * 3 + 2]);
    // 180 deg Y rotation: x' = -x, y' = y, z' = -z (det = +1)
    P[v * 3] = -p[0];
    P[v * 3 + 1] = p[1];
    P[v * 3 + 2] = -p[2];

    const it = mat3InvTranspose(M);
    const nx = nrm[v * 3], ny = nrm[v * 3 + 1], nz = nrm[v * 3 + 2];
    const rn = norm3([
      it[0] * nx + it[1] * ny + it[2] * nz,
      it[3] * nx + it[4] * ny + it[5] * nz,
      it[6] * nx + it[7] * ny + it[8] * nz,
    ]);
    N[v * 3] = -rn[0];
    N[v * 3 + 1] = rn[1];
    N[v * 3 + 2] = -rn[2];
  }

  const I = new Uint32Array(idx.length);
  for (let i = 0; i < idx.length; i++) I[i] = idx[i];
  return { pos: P, nrm: N, uv: Float64Array.from(uv), idx: I, jnt, wts, nV };
}

// ---------------------------------------------------------------------------
// GLB binary builder & writer
// ---------------------------------------------------------------------------
class BinBuilder {
  constructor() { this.chunks = []; this.length = 0; this.bufferViews = []; this.accessors = []; }
  align(n = 4) { const pad = (n - (this.length % n)) % n; if (pad) { this.chunks.push(Buffer.alloc(pad)); this.length += pad; } }
  addView(buf, extra = {}) {
    this.align(4);
    const bv = { buffer: 0, byteOffset: this.length, byteLength: buf.length, ...extra };
    this.chunks.push(buf); this.length += buf.length;
    this.bufferViews.push(bv);
    return this.bufferViews.length - 1;
  }
  addAccessor(acc) { this.accessors.push(acc); return this.accessors.length - 1; }
  concat() { this.align(4); return Buffer.concat(this.chunks, this.length); }
}

function writeGlb(outPath, gltf, bin) {
  let json = Buffer.from(JSON.stringify(gltf), "utf8");
  const jpad = (4 - (json.length % 4)) % 4;
  if (jpad) json = Buffer.concat([json, Buffer.alloc(jpad, 0x20)]);
  const bpad = (4 - (bin.length % 4)) % 4;
  if (bpad) bin = Buffer.concat([bin, Buffer.alloc(bpad)]);
  const total = 12 + 8 + json.length + 8 + bin.length;
  const hdr = Buffer.alloc(12);
  hdr.writeUInt32LE(GLB_MAGIC, 0); hdr.writeUInt32LE(2, 4); hdr.writeUInt32LE(total, 8);
  const jh = Buffer.alloc(8); jh.writeUInt32LE(json.length, 0); jh.writeUInt32LE(CHUNK_JSON, 4);
  const bh = Buffer.alloc(8); bh.writeUInt32LE(bin.length, 0); bh.writeUInt32LE(CHUNK_BIN, 4);
  fs.writeFileSync(outPath, Buffer.concat([hdr, jh, json, bh, bin]));
  return total;
}

// ---------------------------------------------------------------------------
// Vertex welding + primitive accumulator for a target material bucket
// ---------------------------------------------------------------------------
class WeldedMeshBuilder {
  constructor(name, materialName, creaseCos = 0.866) {
    this.name = name;
    this.materialName = materialName;
    this.creaseCos = creaseCos; // cos(30 deg): weld smooth normal jitter, keep sharp creases >30 deg!
    this.bucketToIndices = new Map();
    this.pos = [];
    this.nrmSum = [];
    this.nrmUnit = [];
    this.uv = [];
    this.j8 = [];
    this.w8 = [];
    this.indices = [];
    this.droppedDegen = 0;
    this.inputVerts = 0;
    this.finalized = false;
  }

  addVertex(px, py, pz, nx, ny, nz, u, v, j0, j1, j2, j3, w0, w1, w2, w3) {
    const bucketKey = [
      Math.round(px * 1e4), Math.round(py * 1e4), Math.round(pz * 1e4),
      Math.round(u * 1e4), Math.round(v * 1e4),
      j0, j1, j2, j3, w0, w1, w2, w3,
    ].join(",");
    let list = this.bucketToIndices.get(bucketKey);
    if (list) {
      for (let i = 0; i < list.length; i++) {
        const idx = list[i];
        const ux = this.nrmUnit[idx * 3], uy = this.nrmUnit[idx * 3 + 1], uz = this.nrmUnit[idx * 3 + 2];
        if (ux * nx + uy * ny + uz * nz >= this.creaseCos) {
          this.nrmSum[idx * 3] += nx;
          this.nrmSum[idx * 3 + 1] += ny;
          this.nrmSum[idx * 3 + 2] += nz;
          const sx = this.nrmSum[idx * 3], sy = this.nrmSum[idx * 3 + 1], sz = this.nrmSum[idx * 3 + 2];
          const sl = Math.hypot(sx, sy, sz) || 1;
          this.nrmUnit[idx * 3] = sx / sl;
          this.nrmUnit[idx * 3 + 1] = sy / sl;
          this.nrmUnit[idx * 3 + 2] = sz / sl;
          return idx;
        }
      }
    } else {
      list = [];
      this.bucketToIndices.set(bucketKey, list);
    }
    const idx = this.pos.length / 3;
    list.push(idx);
    this.pos.push(px, py, pz);
    this.nrmSum.push(nx, ny, nz);
    this.nrmUnit.push(nx, ny, nz);
    this.uv.push(u, v);
    this.j8.push(j0, j1, j2, j3);
    this.w8.push(w0, w1, w2, w3);
    return idx;
  }

  get nrm() { return this.nrmUnit; }

  addTriangleFromBaked(b, v0, v1, v2, clampYMin = null) {
    this.inputVerts += 3;
    const vs = [v0, v1, v2];
    const outIdx = [0, 0, 0];
    for (let k = 0; k < 3; k++) {
      const vi = vs[k];
      const px = b.pos[vi * 3];
      const py = clampYMin !== null ? Math.max(b.pos[vi * 3 + 1], clampYMin) : b.pos[vi * 3 + 1];
      const pz = b.pos[vi * 3 + 2];
      outIdx[k] = this.addVertex(
        px, py, pz,
        b.nrm[vi * 3], b.nrm[vi * 3 + 1], b.nrm[vi * 3 + 2],
        b.uv[vi * 2], b.uv[vi * 2 + 1],
        b.J8[vi * 4], b.J8[vi * 4 + 1], b.J8[vi * 4 + 2], b.J8[vi * 4 + 3],
        b.W8[vi * 4], b.W8[vi * 4 + 1], b.W8[vi * 4 + 2], b.W8[vi * 4 + 3]
      );
    }
    if (outIdx[0] === outIdx[1] || outIdx[1] === outIdx[2] || outIdx[0] === outIdx[2]) {
      this.droppedDegen++;
      return;
    }
    this.indices.push(outIdx[0], outIdx[1], outIdx[2]);
  }

  get vertCount() { return this.pos.length / 3; }
  get triCount() { return this.indices.length / 3; }
}

// ---------------------------------------------------------------------------
// MAIN
// ---------------------------------------------------------------------------
async function main() {
  const t0 = Date.now();
  console.log(`[aldrich] Loading source ${path.relative(ROOT_DIR, SRC_GLB)} (read-only)...`);
  const src = loadGlb(SRC_GLB);
  const g = src.gltf;
  console.log(`[aldrich]   ${(src.bytes / 1e6).toFixed(2)} MB, ${g.meshes.length} meshes, ${g.nodes.length} nodes, ${g.images.length} images, ${g.skins[0].joints.length} joints`);

  const { world: W, parent: nodeParent } = computeNodeWorlds(g);
  const skin = g.skins[0];
  const ibm = readAccessor(src, skin.inverseBindMatrices);
  const skinMats = skin.joints.map((ni, j) => mat4Mul(W[ni], ibm.subarray(j * 16, j * 16 + 16)));

  // 1) Bake all 13 meshes in skinned rest pose + 180 deg Y rotation
  const baked = g.meshes.map((mesh, mi) => {
    if (mesh.primitives.length !== 1) throw new Error(`Mesh[${mi}] ${mesh.name} has ${mesh.primitives.length} primitives`);
    const b = bakeSkinnedMesh(src, mesh.primitives[0], skinMats);
    b.meshIdx = mi;
    b.name = mesh.name;
    b.srcMaterial = mesh.primitives[0].material;
    return b;
  });

  // 2) Compute exact solidMinY across Body_Gwyndolin (0,1), Blob_Aldrich (11), Weapon (12) (EXCLUDING Fur 1..6!)
  const SOLID_MESHES = [0, 1, 11, 12];
  let solidMinY = Infinity;
  for (const mi of SOLID_MESHES) {
    const b = baked[mi];
    for (let i = 1; i < b.pos.length; i += 3) solidMinY = Math.min(solidMinY, b.pos[i]);
  }
  const SHIFT = [0, -solidMinY, 0];
  console.log(`[aldrich]   solidMinY = ${solidMinY.toFixed(6)}m -> applying pivot shift ${JSON.stringify(v3r(SHIFT))}`);
  for (const b of baked) {
    for (let i = 1; i < b.pos.length; i += 3) b.pos[i] += SHIFT[1];
  }

  // 3) Compute rotated + shifted DS3 joint world positions & map all 166 joints to clean 26 bones
  const ds3PosByName = {};
  skin.joints.forEach((ni) => {
    const w = W[ni];
    // 180 deg Y rotation + Y ground shift
    ds3PosByName[g.nodes[ni].name] = [-w[12], w[13] + SHIFT[1], -w[14]];
  });

  const bonePos = new Array(SKELETON.length).fill(null);
  bonePos[J.root] = [0, 0, 0];
  for (const [bn, dsName] of Object.entries(BONE_POS_SRC)) {
    if (!ds3PosByName[dsName]) throw new Error(`Missing DS3 joint ${dsName} for bone ${bn}`);
    bonePos[J[bn]] = ds3PosByName[dsName].slice();
  }
  // Orientation sanity checks
  if (!(bonePos[J.hand_L][0] > 0.3 && bonePos[J.hand_R][0] < -0.3)) {
    throw new Error(`L/R orientation mismatch: hand_L=${JSON.stringify(bonePos[J.hand_L])}, hand_R=${JSON.stringify(bonePos[J.hand_R])}`);
  }
  if (!(bonePos[J.glaive][0] < 0 && bonePos[J.tail_5][2] < -5)) {
    throw new Error(`Glaive/Tail orientation mismatch: glaive=${JSON.stringify(bonePos[J.glaive])}, tail_5=${JSON.stringify(bonePos[J.tail_5])}`);
  }
  console.log(`[aldrich]   orientation verified: hand_L=${JSON.stringify(v3r(bonePos[J.hand_L]))}, hand_R=${JSON.stringify(v3r(bonePos[J.hand_R]))}, glaive=${JSON.stringify(v3r(bonePos[J.glaive]))}, tail_6=${JSON.stringify(v3r(bonePos[J.tail_6]))}`);

  const ds3JointTarget = skin.joints.map((ni) => {
    let cur = ni;
    while (cur >= 0) {
      const nm = g.nodes[cur].name;
      if (DS3_TO_BONE[nm]) return DS3_TO_BONE[nm];
      cur = nodeParent[cur];
    }
    return "root";
  });

  // Fold weights per mesh
  let maxLost = 0, over4Count = 0, sleeveFoldedL = 0, sleeveFoldedR = 0;
  for (const b of baked) {
    b.J8 = new Uint8Array(b.nV * 4);
    b.W8 = new Uint8Array(b.nV * 4);
    const isWeapon = b.meshIdx === 12;
    for (let v = 0; v < b.nV; v++) {
      let q;
      if (isWeapon) {
        // 100% rigid on glaive (bone 18, child of hand_R) -> ZERO glaive bending!
        q = quantizeWeightsU8([[J.glaive, 1]]);
      } else {
        const pairs = [];
        const vx = b.pos[v * 3];
        for (let k = 0; k < 4; k++) {
          const w = b.wts[v * 4 + k];
          if (w <= 0) continue;
          const t = ds3JointTarget[b.jnt[v * 4 + k]];
          let targetIdx;
          if (t === "@sleeve") {
            if (vx >= 0) { targetIdx = J.forearm_L; sleeveFoldedL++; }
            else { targetIdx = J.forearm_R; sleeveFoldedR++; }
          } else {
            targetIdx = J[t];
          }
          pairs.push([targetIdx, w]);
        }
        q = quantizeWeightsU8(pairs);
      }
      if (q.lost > 0) { over4Count++; maxLost = Math.max(maxLost, q.lost); }
      b.J8.set(q.j, v * 4);
      b.W8.set(q.w, v * 4);
    }
  }
  console.log(`[aldrich]   weights remapped to 26 bones: >4 infl=${over4Count} (maxDropped=${(maxLost * 100).toFixed(3)}%), Bone_0108 folded (L:${sleeveFoldedL}, R:${sleeveFoldedR})`);

  // 4) Sample img[0] alpha on Body_Gwyndolin_0 (Mesh 0 & 1) to split any cutout fringe tris (<0.5 alpha) into gwyndolin_cloth_mat
  const imgRange = (imgIdx) => {
    const bv = g.bufferViews[g.images[imgIdx].bufferView];
    return { offset: src.binOffsetInFile + (bv.byteOffset || 0), length: bv.byteLength };
  };
  const bodySampleJobs = [0, 1].map((mi) => {
    const b = baked[mi];
    const nT = b.idx.length / 3;
    const uvs = new Array(nT * 4 * 2);
    let o = 0;
    for (let t = 0; t < nT; t++) {
      const v0 = b.idx[t * 3], v1 = b.idx[t * 3 + 1], v2 = b.idx[t * 3 + 2];
      const u0 = b.uv[v0 * 2], w0 = b.uv[v0 * 2 + 1];
      const u1 = b.uv[v1 * 2], w1 = b.uv[v1 * 2 + 1];
      const u2 = b.uv[v2 * 2], w2 = b.uv[v2 * 2 + 1];
      uvs[o++] = u0; uvs[o++] = w0;
      uvs[o++] = u1; uvs[o++] = w1;
      uvs[o++] = u2; uvs[o++] = w2;
      uvs[o++] = (u0 + u1 + u2) / 3; uvs[o++] = (w0 + w1 + w2) / 3;
    }
    return { id: `body_${mi}`, glbPath: SRC_GLB, ...imgRange(0), uvs, alphaOnly: true };
  });
  const bodyAlphaRes = runPythonHelper({ action: "sample", jobs: bodySampleJobs });
  const bodyAlphaById = Object.fromEntries(bodyAlphaRes.map((r) => [r.id, r.alpha]));

  // 5) Route triangles into 5 clean welded meshes
  const M_BODY = new WeldedMeshBuilder("Gwyndolin_Body", "gwyndolin_body_mat");
  const M_CLOTH = new WeldedMeshBuilder("Gwyndolin_Cloth", "gwyndolin_cloth_mat");
  const M_MIST = new WeldedMeshBuilder("Gwyndolin_Mist", "gwyndolin_mist_mat");
  const M_SLUDGE = new WeldedMeshBuilder("Aldrich_Sludge", "aldrich_sludge_mat");
  const M_WEAPON = new WeldedMeshBuilder("Aldrich_Weapon", "aldrich_weapon_mat");

  let bodyOpaqueTris = 0, bodyFringeTris = 0;
  for (const mi of [0, 1]) {
    const b = baked[mi];
    const alphas = bodyAlphaById[`body_${mi}`];
    const nT = b.idx.length / 3;
    for (let t = 0; t < nT; t++) {
      const a0 = alphas[t * 4], a1 = alphas[t * 4 + 1], a2 = alphas[t * 4 + 2], ac = alphas[t * 4 + 3];
      const minA = Math.min(a0, a1, a2, ac);
      const v0 = b.idx[t * 3], v1 = b.idx[t * 3 + 1], v2 = b.idx[t * 3 + 2];
      if (minA < 128) {
        M_CLOTH.addTriangleFromBaked(b, v0, v1, v2);
        bodyFringeTris++;
      } else {
        M_BODY.addTriangleFromBaked(b, v0, v1, v2);
        bodyOpaqueTris++;
      }
    }
  }
  console.log(`[aldrich]   Body_Gwyndolin split: ${bodyOpaqueTris} opaque tris -> gwyndolin_body_mat, ${bodyFringeTris} cutout fringe tris -> gwyndolin_cloth_mat`);

  // Cloth (2), Hair (3), Cloth 2 (10) -> gwyndolin_cloth_mat
  for (const mi of [2, 3, 10]) {
    const b = baked[mi];
    for (let t = 0; t < b.idx.length; t += 3) {
      M_CLOTH.addTriangleFromBaked(b, b.idx[t], b.idx[t + 1], b.idx[t + 2]);
    }
  }

  // Fur 1..6 (4..9) -> gwyndolin_mist_mat with subterranean trimming & floor clamp
  let mistDroppedSub = 0, mistClampedVerts = 0, mistKeptTris = 0;
  for (let mi = 4; mi <= 9; mi++) {
    const b = baked[mi];
    for (let t = 0; t < b.idx.length; t += 3) {
      const v0 = b.idx[t], v1 = b.idx[t + 1], v2 = b.idx[t + 2];
      const y0 = b.pos[v0 * 3 + 1], y1 = b.pos[v1 * 3 + 1], y2 = b.pos[v2 * 3 + 1];
      if (y0 < -0.05 && y1 < -0.05 && y2 < -0.05) {
        mistDroppedSub++;
        continue;
      }
      if (y0 < 0.02) mistClampedVerts++;
      if (y1 < 0.02) mistClampedVerts++;
      if (y2 < 0.02) mistClampedVerts++;
      M_MIST.addTriangleFromBaked(b, v0, v1, v2, 0.02);
      mistKeptTris++;
    }
  }
  console.log(`[aldrich]   Fur 1..6 mist trim: kept ${mistKeptTris} tris, dropped ${mistDroppedSub} subterranean tris (all 3 verts Y<-0.05), clamped ${mistClampedVerts} stray corner refs up to Y>=0.02`);

  // Blob_Aldrich_0 (11) -> aldrich_sludge_mat
  {
    const b = baked[11];
    for (let t = 0; t < b.idx.length; t += 3) {
      M_SLUDGE.addTriangleFromBaked(b, b.idx[t], b.idx[t + 1], b.idx[t + 2]);
    }
  }
  // Weapon_Weapon_0 (12) -> aldrich_weapon_mat
  {
    const b = baked[12];
    for (let t = 0; t < b.idx.length; t += 3) {
      M_WEAPON.addTriangleFromBaked(b, b.idx[t], b.idx[t + 1], b.idx[t + 2]);
    }
  }

  const MESH_BUILDERS = [M_BODY, M_CLOTH, M_MIST, M_SLUDGE, M_WEAPON];
  for (const mb of MESH_BUILDERS) {
    if (mb.vertCount > 65535) throw new Error(`${mb.name}: ${mb.vertCount} welded verts exceed UINT16 limit 65535`);
    console.log(`[aldrich]   mesh ${mb.name.padEnd(18)} (${mb.materialName.padEnd(20)}): ${String(mb.vertCount).padStart(6)} verts, ${String(mb.triCount).padStart(6)} tris (droppedDegen=${mb.droppedDegen})`);
  }

  // 6) Compute Glaive & Body landmarks
  let crownTopY = -Infinity;
  for (let i = 1; i < M_BODY.pos.length; i += 3) crownTopY = Math.max(crownTopY, M_BODY.pos[i]);

  let glaivePommel, glaiveTip, glaiveDir, glaiveLength;
  {
    const wp = M_WEAPON.pos;
    const nV = M_WEAPON.vertCount;
    const centroid = [0, 0, 0];
    for (let v = 0; v < nV; v++) for (let c = 0; c < 3; c++) centroid[c] += wp[v * 3 + c] / nV;
    const cov = [[0, 0, 0], [0, 0, 0], [0, 0, 0]];
    for (let v = 0; v < nV; v++) {
      const d = sub3([wp[v * 3], wp[v * 3 + 1], wp[v * 3 + 2]], centroid);
      for (let r = 0; r < 3; r++) for (let c = 0; c < 3; c++) cov[r][c] += d[r] * d[c];
    }
    let axis = [-1, 1, 0];
    for (let it = 0; it < 100; it++) axis = norm3([dot3(cov[0], axis), dot3(cov[1], axis), dot3(cov[2], axis)]);
    if (axis[1] < 0) axis = scale3(axis, -1); // ensure axis points upward toward blade tip
    let pMin = Infinity, pMax = -Infinity, vMin = -1, vMax = -1;
    for (let v = 0; v < nV; v++) {
      const proj = dot3([wp[v * 3], wp[v * 3 + 1], wp[v * 3 + 2]], axis);
      if (proj < pMin) { pMin = proj; vMin = v; }
      if (proj > pMax) { pMax = proj; vMax = v; }
    }
    glaivePommel = [wp[vMin * 3], wp[vMin * 3 + 1], wp[vMin * 3 + 2]];
    glaiveTip = [wp[vMax * 3], wp[vMax * 3 + 1], wp[vMax * 3 + 2]];
    glaiveDir = norm3(sub3(glaiveTip, glaivePommel));
    glaiveLength = dist3(glaiveTip, glaivePommel);
  }
  const glaiveGrip = bonePos[J.glaive].slice();
  console.log(`[aldrich]   landmarks: crownTopY=${crownTopY.toFixed(4)}m, glaiveLen=${glaiveLength.toFixed(4)}m, pommel=${JSON.stringify(v3r(glaivePommel))}, grip=${JSON.stringify(v3r(glaiveGrip))}, tip=${JSON.stringify(v3r(glaiveTip))}`);

  // 7) Convert all 3 SpecGloss texture pairs -> 7 standard MetalRough textures via Python Pillow+numpy
  console.log(`[aldrich] Converting SpecGloss -> MetalRough textures via py -3.11 + Pillow/numpy...`);
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "aldrich-tex-"));
  const matSG = (idx) => g.materials[idx].extensions.KHR_materials_pbrSpecularGlossiness;
  const texRes = runPythonHelper({
    action: "convert_aldrich",
    glbPath: SRC_GLB,
    outDir: tmpDir,
    images: [0, 1, 2, 3, 4, 5].map(imgRange),
    materials: {
      gwyndolin: { specularFactor: matSG(0).specularFactor, glossinessFactor: matSG(0).glossinessFactor },
      aldrich:   { specularFactor: matSG(1).specularFactor, glossinessFactor: matSG(1).glossinessFactor },
      weapon:    { specularFactor: matSG(2).specularFactor, glossinessFactor: matSG(2).glossinessFactor },
    },
    options: {
      gwyndolinBaseSize: [1024, 1024],
      gwyndolinMrSize: [512, 512],
      gwyndolinRgbaMode: "auto",
      aldrichBaseSize: [1024, 1024],
      aldrichMrSize: [512, 512],
      weaponBaseSize: [512, 2048],
      weaponMrSize: [256, 1024],
    },
  });
  const texById = Object.fromEntries(texRes.map((r) => [r.id, r]));
  let texBytes = 0;
  for (const r of texRes) {
    texBytes += r.bytes;
    console.log(`[aldrich]   tex ${r.id.padEnd(22)} ${r.mimeType.padEnd(10)} ${String(r.width + "x" + r.height).padEnd(9)} ${(r.bytes / 1024).toFixed(1).padStart(7)} KB${r.stats ? " " + JSON.stringify(r.stats) : ""}`);
  }
  console.log(`[aldrich]   textures total: ${(texBytes / 1e6).toFixed(3)} MB (down from 113.470 MB!)`);

  // 8) Build clean glTF 2.0 Core output (NO extensionsUsed / NO extensionsRequired!)
  const bb = new BinBuilder();
  const out = {
    asset: {
      version: "2.0",
      generator: "optimize_aldrich.mjs",
      copyright: "Aldrich, Devourer of Gods by 9S (Sketchfab), CC-BY-4.0",
    },
    scene: 0,
    scenes: [{ name: "AldrichAetherion", nodes: [0] }],
    nodes: [],
    meshes: [],
    materials: [],
    textures: [],
    images: [],
    samplers: [{ magFilter: 9729, minFilter: 9987, wrapS: 10497, wrapT: 10497 }],
    skins: [],
    accessors: null,
    bufferViews: null,
    buffers: null,
  };

  // Embed all 7 textures
  const texIndexById = {};
  for (const r of texRes) {
    const data = fs.readFileSync(r.outPath);
    const bv = bb.addView(data);
    out.images.push({ name: r.id, mimeType: r.mimeType, bufferView: bv });
    out.textures.push({ sampler: 0, source: out.images.length - 1, name: r.id });
    texIndexById[r.id] = out.textures.length - 1;
  }

  // 5 Standard pbrMetallicRoughness Materials
  const matIndex = {};
  const addMat = (m) => { out.materials.push(m); matIndex[m.name] = out.materials.length - 1; };
  addMat({
    name: "gwyndolin_body_mat",
    alphaMode: "OPAQUE",
    doubleSided: true,
    pbrMetallicRoughness: {
      baseColorTexture: { index: texIndexById.gwyndolin_base_opaque },
      metallicRoughnessTexture: { index: texIndexById.gwyndolin_mr },
      metallicFactor: 1.0,
      roughnessFactor: 1.0,
    },
  });
  addMat({
    name: "gwyndolin_cloth_mat",
    alphaMode: "MASK",
    alphaCutoff: 0.45,
    doubleSided: true,
    pbrMetallicRoughness: {
      baseColorTexture: { index: texIndexById.gwyndolin_base_rgba },
      metallicRoughnessTexture: { index: texIndexById.gwyndolin_mr },
      metallicFactor: 0.15,
      roughnessFactor: 0.88,
    },
  });
  addMat({
    name: "gwyndolin_mist_mat",
    alphaMode: "BLEND",
    doubleSided: true,
    pbrMetallicRoughness: {
      baseColorTexture: { index: texIndexById.gwyndolin_base_rgba },
      metallicFactor: 0.0,
      roughnessFactor: 0.95,
    },
  });
  addMat({
    name: "aldrich_sludge_mat",
    alphaMode: "OPAQUE",
    doubleSided: true,
    pbrMetallicRoughness: {
      baseColorTexture: { index: texIndexById.aldrich_base },
      metallicRoughnessTexture: { index: texIndexById.aldrich_mr },
      metallicFactor: 0.15,
      roughnessFactor: 0.30,
    },
  });
  addMat({
    name: "aldrich_weapon_mat",
    alphaMode: "OPAQUE",
    doubleSided: true,
    pbrMetallicRoughness: {
      baseColorTexture: { index: texIndexById.weapon_base },
      metallicRoughnessTexture: { index: texIndexById.weapon_mr },
      metallicFactor: 0.65,
      roughnessFactor: 0.45,
    },
  });

  // Emit 5 meshes (100% UINT16 indices, UBYTE JOINTS_0, normalized UBYTE WEIGHTS_0, FLOAT pos/nrm/uv)
  let totalVerts = 0, totalTris = 0;
  for (const mb of MESH_BUILDERS) {
    const n = mb.vertCount;
    const nI = mb.indices.length;
    const posBuf = Buffer.alloc(n * 12);
    const nrmBuf = Buffer.alloc(n * 12);
    const uvBuf = Buffer.alloc(n * 8);
    const jBuf = Buffer.alloc(n * 4);
    const wBuf = Buffer.alloc(n * 4);
    const idxBuf = Buffer.alloc(nI * 2);

    const pmin = [Infinity, Infinity, Infinity];
    const pmax = [-Infinity, -Infinity, -Infinity];
    for (let i = 0; i < n; i++) {
      for (let c = 0; c < 3; c++) {
        const p = Math.fround(mb.pos[i * 3 + c]);
        posBuf.writeFloatLE(p, i * 12 + c * 4);
        pmin[c] = Math.min(pmin[c], p);
        pmax[c] = Math.max(pmax[c], p);
        nrmBuf.writeFloatLE(Math.fround(mb.nrm[i * 3 + c]), i * 12 + c * 4);
      }
      uvBuf.writeFloatLE(Math.fround(mb.uv[i * 2]), i * 8);
      uvBuf.writeFloatLE(Math.fround(mb.uv[i * 2 + 1]), i * 8 + 4);
      for (let c = 0; c < 4; c++) {
        jBuf[i * 4 + c] = mb.j8[i * 4 + c];
        wBuf[i * 4 + c] = mb.w8[i * 4 + c];
      }
    }
    for (let i = 0; i < nI; i++) idxBuf.writeUInt16LE(mb.indices[i], i * 2);

    const A = (view, acc) => bb.addAccessor({ bufferView: view, byteOffset: 0, count: n, ...acc });
    const prim = {
      attributes: {
        POSITION: A(bb.addView(posBuf, { target: TARGET_ARRAY_BUFFER }), { componentType: COMP_FLOAT, type: "VEC3", min: pmin, max: pmax }),
        NORMAL: A(bb.addView(nrmBuf, { target: TARGET_ARRAY_BUFFER }), { componentType: COMP_FLOAT, type: "VEC3" }),
        TEXCOORD_0: A(bb.addView(uvBuf, { target: TARGET_ARRAY_BUFFER }), { componentType: COMP_FLOAT, type: "VEC2" }),
        JOINTS_0: A(bb.addView(jBuf, { target: TARGET_ARRAY_BUFFER }), { componentType: COMP_UBYTE, type: "VEC4" }),
        WEIGHTS_0: A(bb.addView(wBuf, { target: TARGET_ARRAY_BUFFER }), { componentType: COMP_UBYTE, normalized: true, type: "VEC4" }),
      },
      indices: bb.addAccessor({
        bufferView: bb.addView(idxBuf, { target: TARGET_ELEMENT_ARRAY_BUFFER }),
        byteOffset: 0,
        count: nI,
        componentType: COMP_USHORT,
        type: "SCALAR",
      }),
      material: matIndex[mb.materialName],
    };
    out.meshes.push({ name: mb.name, primitives: [prim] });
    totalVerts += n;
    totalTris += mb.triCount;
  }

  // Skeleton nodes: node 0 = scene root, nodes 1..26 = bones, nodes 27..31 = 5 skinned meshes
  const boneNode = (i) => 1 + i;
  out.nodes.push({ name: "AldrichAetherion", children: [boneNode(0)] });
  SKELETON.forEach((bn, i) => {
    const pp = bn.parent < 0 ? [0, 0, 0] : bonePos[bn.parent];
    const node = {
      name: bn.name,
      translation: sub3(bonePos[i], pp).map((x) => Math.fround(x)),
      rotation: [0, 0, 0, 1],
    };
    const kids = SKELETON.map((c, ci) => (c.parent === i ? boneNode(ci) : -1)).filter((x) => x >= 0);
    if (kids.length) node.children = kids;
    out.nodes.push(node);
  });

  // Compute exact float32-accumulated rest world positions & IBMs (-restWorld translation)
  const restWorld = [];
  SKELETON.forEach((bn, i) => {
    const tr = out.nodes[boneNode(i)].translation;
    restWorld[i] = bn.parent < 0 ? tr.slice() : add3(restWorld[bn.parent], tr);
  });
  const ibmBuf = Buffer.alloc(SKELETON.length * 64);
  SKELETON.forEach((_, i) => {
    const m = mat4Translation(scale3(restWorld[i], -1));
    for (let e = 0; e < 16; e++) ibmBuf.writeFloatLE(m[e], i * 64 + e * 4);
  });
  const ibmAcc = bb.addAccessor({
    bufferView: bb.addView(ibmBuf),
    byteOffset: 0,
    count: SKELETON.length,
    componentType: COMP_FLOAT,
    type: "MAT4",
  });
  out.skins.push({
    name: "AldrichAetherionSkin",
    joints: SKELETON.map((_, i) => boneNode(i)),
    inverseBindMatrices: ibmAcc,
    skeleton: boneNode(0),
  });
  out.meshes.forEach((m, i) => {
    out.nodes.push({ name: m.name, mesh: i, skin: 0 });
    out.nodes[0].children.push(out.nodes.length - 1);
  });

  const bin = bb.concat();
  out.accessors = bb.accessors;
  out.bufferViews = bb.bufferViews;
  out.buffers = [{ byteLength: bin.length }];

  fs.mkdirSync(OUT_DIR, { recursive: true });
  const totalBytes = writeGlb(OUT_GLB, out, bin);
  fs.rmSync(tmpDir, { recursive: true, force: true });
  console.log(`[aldrich] Wrote ${path.relative(ROOT_DIR, OUT_GLB)}: ${totalBytes} B (${(totalBytes / 1e6).toFixed(3)} MB; geo+skin=${((bin.length - texBytes) / 1e6).toFixed(3)} MB, tex=${(texBytes / 1e6).toFixed(3)} MB)`);

  // 9) Run Full Structural + Pillow + Three.js r170 GLTFLoader + Live CPU-Skinning Verification
  const ver = await verifyGeneratedGlb(OUT_GLB, {
    glaivePommel,
    glaiveTip,
    glaiveGrip,
    bonePos: restWorld,
  });

  // 10) Write Manifest
  const manifest = {
    version: 1,
    generatedAt: new Date().toISOString(),
    file: "aldrich_aetherion.glb",
    source: "aldrich_devourer_of_gods.glb",
    credit: "Aldrich, Devourer of Gods by 9S (Sketchfab), CC-BY-4.0",
    coordinateSystem: {
      up: "+Y",
      forward: "+Z",
      left: "+X",
      right: "-X",
      units: "meters",
      pivot: "solid_sludge_ground",
      pivotShiftApplied: v3r(SHIFT),
    },
    bytes: totalBytes,
    tris: totalTris,
    verts: totalVerts,
    meshes: MESH_BUILDERS.map((mb) => ({
      name: mb.name,
      material: mb.materialName,
      verts: mb.vertCount,
      tris: mb.triCount,
    })),
    joints: SKELETON.length,
    bounds: {
      solid: { min: v3r(ver.solidBounds.min), max: v3r(ver.solidBounds.max) },
      full:  { min: v3r(ver.fullBounds.min),  max: v3r(ver.fullBounds.max) },
    },
    solidHeight: r4(ver.solidBounds.max[1] - ver.solidBounds.min[1]),
    crownTopY: r4(crownTopY),
    chestPos: v3r(restWorld[J.chest]),
    headPos: v3r(restWorld[J.head]),
    glaivePommelPos: v3r(glaivePommel),
    glaiveGripPos: v3r(glaiveGrip),
    glaiveTipPos: v3r(glaiveTip),
    glaiveDir: v3r(glaiveDir),
    glaiveLength: r4(glaiveLength),
    jointNames: SKELETON.map((b) => b.name),
    jointParents: SKELETON.map((b) => b.parent),
    bonePositions: Object.fromEntries(SKELETON.map((b, i) => [b.name, v3r(restWorld[i])])),
    materialNames: out.materials.map((m) => m.name),
    materials: out.materials.map((m) => ({
      name: m.name,
      alphaMode: m.alphaMode,
      alphaCutoff: m.alphaCutoff ?? null,
      doubleSided: m.doubleSided,
      metallicFactor: m.pbrMetallicRoughness.metallicFactor,
      roughnessFactor: m.pbrMetallicRoughness.roughnessFactor,
    })),
    textures: texRes.map((r) => ({
      name: r.id,
      mimeType: r.mimeType,
      width: r.width,
      height: r.height,
      bytes: r.bytes,
    })),
    recommendedScale: 1.4,
    recommendedHeightMeters: 9.75,
    verification: ver.summary,
  };
  fs.writeFileSync(OUT_MANIFEST, JSON.stringify(manifest, null, 2) + "\n");
  console.log(`[aldrich] Wrote ${path.relative(ROOT_DIR, OUT_MANIFEST)}`);

  const fails = ver.failures;
  if (totalBytes > HARD_MAX_BYTES) fails.push(`size ${totalBytes} > hard max ${HARD_MAX_BYTES}`);
  if (totalBytes > TARGET_BYTES) console.warn(`[aldrich] WARN size ${(totalBytes / 1e6).toFixed(3)} MB > target 5.0 MB`);
  console.log(`[aldrich] Done in ${((Date.now() - t0) / 1000).toFixed(1)}s`);
  if (fails.length) {
    console.error(`[aldrich] VERIFICATION FAILED:\n  - ${fails.join("\n  - ")}`);
    process.exit(1);
  }
  console.log(`[aldrich] ALL VERIFICATION CHECKS PASSED`);
}

// ---------------------------------------------------------------------------
// Verification: Structural + Pillow + Three.js r170 GLTFLoader + CPU Skinning
// ---------------------------------------------------------------------------
async function verifyThreeR170Parse(glbPath) {
  // Minimal browser-API stubs so Three.js r170 GLTFLoader.parse runs natively in Node
  if (typeof globalThis.self === "undefined") globalThis.self = globalThis;
  const origCreateImageBitmap = globalThis.createImageBitmap;
  globalThis.createImageBitmap = async (blob) => ({ width: 1, height: 1, close() {}, _size: blob?.size ?? 0 });
  const threeUrl = pathToFileURL(path.join(ROOT_DIR, "src", "vendor", "three", "build", "three.module.min.js")).href;
  const loaderUrl = pathToFileURL(path.join(ROOT_DIR, "src", "vendor", "three", "examples", "jsm", "loaders", "GLTFLoader.js")).href;
  const hooks = registerHooks({
    resolve(specifier, ctx, next) {
      return specifier === "three" ? { url: threeUrl, shortCircuit: true } : next(specifier, ctx);
    },
  });
  try {
    const THREE = await import(threeUrl);
    const { GLTFLoader } = await import(loaderUrl);
    const buf = fs.readFileSync(glbPath);
    const ab = buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength);
    const loader = new GLTFLoader();
    const gltf = await new Promise((resolve, reject) => loader.parse(ab, "", resolve, reject));
    let skinnedMeshes = 0, stdMats = 0, bones = 0;
    const matNames = new Set();
    gltf.scene.traverse((obj) => {
      if (obj.isSkinnedMesh) {
        skinnedMeshes++;
        if (obj.material?.isMeshStandardMaterial) {
          stdMats++;
          matNames.add(obj.material.name);
        }
      }
      if (obj.isBone) bones++;
    });
    return {
      ok: skinnedMeshes === 5 && stdMats === 5 && bones === 26,
      threeRevision: THREE.REVISION,
      skinnedMeshes,
      standardMaterials: stdMats,
      materialNames: [...matNames],
      bones,
    };
  } finally {
    hooks.deregister();
    if (origCreateImageBitmap === undefined) delete globalThis.createImageBitmap;
    else globalThis.createImageBitmap = origCreateImageBitmap;
  }
}

async function verifyGeneratedGlb(glbPath, lm) {
  console.log(`[verify] Re-reading ${path.relative(ROOT_DIR, glbPath)}...`);
  const fails = [];
  const check = (ok, msg) => { if (!ok) fails.push(msg); return ok; };
  const src = loadGlb(glbPath);
  const g = src.gltf;
  const summary = {};

  // Extension hygiene (CRITICAL Three.js r170 check)
  const extUsed = g.extensionsUsed || [];
  const extReq = g.extensionsRequired;
  check(extReq === undefined, `extensionsRequired must be omitted (got ${JSON.stringify(extReq)})`);
  check(!extUsed.includes("KHR_materials_pbrSpecularGlossiness"), `KHR_materials_pbrSpecularGlossiness in extensionsUsed`);
  const rawJsonStr = JSON.stringify(g);
  check(!rawJsonStr.includes("KHR_materials_pbrSpecularGlossiness"), `KHR_materials_pbrSpecularGlossiness found in glTF JSON`);
  summary.extensionsRequiredPresent = extReq !== undefined;
  summary.specGlossPresent = rawJsonStr.includes("KHR_materials_pbrSpecularGlossiness");

  // NaN / Inf scan on all accessors
  let nanCount = 0;
  g.accessors.forEach((_, i) => {
    const d = readAccessor(src, i);
    for (const x of d) if (!Number.isFinite(x)) nanCount++;
  });
  check(nanCount === 0, `NaN/Inf count ${nanCount}`);
  summary.nanInf = nanCount;

  // Skeleton checks
  const skin = g.skins[0];
  const nJ = skin.joints.length;
  check(nJ === 26, `joint count ${nJ} != 26`);
  const jointNode = skin.joints;
  const nodeToBone = new Map(jointNode.map((n, i) => [n, i]));
  const boneParent = new Array(nJ).fill(-1);
  jointNode.forEach((n, i) => (g.nodes[n].children || []).forEach((c) => {
    if (nodeToBone.has(c)) boneParent[nodeToBone.get(c)] = i;
  }));
  const boneT = jointNode.map((n) => g.nodes[n].translation || [0, 0, 0]);
  jointNode.forEach((n) => {
    const r = g.nodes[n].rotation || [0, 0, 0, 1];
    check(r[0] === 0 && r[1] === 0 && r[2] === 0 && r[3] === 1, `bone ${g.nodes[n].name} rotation not identity`);
    check(!g.nodes[n].scale, `bone ${g.nodes[n].name} has scale`);
  });
  const ibm = readAccessor(src, skin.inverseBindMatrices);
  const boneName = jointNode.map((n) => g.nodes[n].name);
  const B = Object.fromEntries(boneName.map((n, i) => [n, i]));

  function poseWorlds(rot = {}) {
    const wm = new Array(nJ);
    const order = []; const seen = new Set();
    const visit = (i) => { if (seen.has(i)) return; if (boneParent[i] >= 0) visit(boneParent[i]); seen.add(i); order.push(i); };
    for (let i = 0; i < nJ; i++) visit(i);
    for (const i of order) {
      const q = rot[boneName[i]] || [0, 0, 0, 1];
      const local = mat4FromTRS(boneT[i], q);
      wm[i] = boneParent[i] < 0 ? local : mat4Mul(wm[boneParent[i]], local);
    }
    return wm;
  }
  function skinMatrices(wm) { return wm.map((m, i) => mat4Mul(m, ibm.subarray(i * 16, i * 16 + 16))); }

  // Primitive attribute checks
  const prims = [];
  let u16 = 0, totalPrims = 0, jointOOR = 0, wSumBad = 0, nBad = 0, maxNErr = 0, tris = 0, verts = 0;
  g.meshes.forEach((mesh) => mesh.primitives.forEach((p) => {
    totalPrims++;
    const ia = g.accessors[p.indices];
    if (ia.componentType === COMP_USHORT) u16++;
    const pos = readAccessor(src, p.attributes.POSITION);
    const nrm = readAccessor(src, p.attributes.NORMAL);
    const jr = readAccessor(src, p.attributes.JOINTS_0, { raw: true });
    const wr = readAccessor(src, p.attributes.WEIGHTS_0, { raw: true });
    const idx = readAccessor(src, p.indices);
    const n = pos.length / 3;
    for (const x of idx) if (x >= n) fails.push(`${mesh.name}: index ${x} >= ${n}`);
    check(!p.attributes.TEXCOORD_1 && !p.attributes.TEXCOORD_2, `${mesh.name}: extra TEXCOORD present`);
    check(g.accessors[p.attributes.JOINTS_0].componentType === COMP_UBYTE, `${mesh.name}: JOINTS_0 not UBYTE`);
    const wa = g.accessors[p.attributes.WEIGHTS_0];
    check(wa.componentType === COMP_UBYTE && wa.normalized, `${mesh.name}: WEIGHTS_0 not normalized UBYTE`);
    for (let v = 0; v < n; v++) {
      let s = 0;
      for (let k = 0; k < 4; k++) {
        if (jr[v * 4 + k] > 25) jointOOR++;
        s += wr[v * 4 + k];
      }
      if (s !== 255) wSumBad++;
      const nl = Math.hypot(nrm[v * 3], nrm[v * 3 + 1], nrm[v * 3 + 2]);
      maxNErr = Math.max(maxNErr, Math.abs(nl - 1));
      if (Math.abs(nl - 1) > 1e-3) nBad++;
    }
    tris += idx.length / 3;
    verts += n;
    prims.push({ mesh: mesh.name, material: g.materials[p.material].name, pos, idx, jr, wr, n });
  }));
  check(u16 === totalPrims, `UINT16 indices ${u16}/${totalPrims}`);
  check(jointOOR === 0, `JOINTS_0 out of range: ${jointOOR}`);
  check(wSumBad === 0, `WEIGHTS_0 byte sums != 255: ${wSumBad}`);
  check(nBad === 0, `non-unit normals: ${nBad}`);
  Object.assign(summary, {
    primitives: totalPrims,
    uint16Primitives: u16,
    tris,
    verts,
    jointOutOfRange: jointOOR,
    weightSumNot255: wSumBad,
    maxNormalLenErr: r6(maxNErr),
  });
  console.log(`[verify] structure: ${totalPrims} prims, ${tris} tris, ${verts} verts, UINT16 ${u16}/${totalPrims}, NaN/Inf ${nanCount}, jointsOOR ${jointOOR}, wSum!=255 ${wSumBad}, |n|-1 max ${maxNErr.toExponential(2)}`);

  // Pillow image decode check
  const imgRep = runPythonHelper({ action: "verify", path: glbPath });
  const decoded = imgRep.filter((r) => r.width > 0 && r.height > 0).length;
  check(decoded === g.images.length, `Pillow image decode ${decoded}/${g.images.length}`);
  const rgbaImg = imgRep.find((r) => r.mimeType === "image/png");
  summary.imagesDecoded = `${decoded}/${g.images.length}`;
  summary.gwyndolinRgbaAlphaExtrema = rgbaImg ? rgbaImg.alphaExtrema : null;
  console.log(`[verify] Pillow decode ${decoded}/${g.images.length} PASS; gwyndolin_base_rgba alphaExtrema=${JSON.stringify(summary.gwyndolinRgbaAlphaExtrema)}`);

  // Vendored Three.js r170 GLTFLoader native parse check
  const threeRep = await verifyThreeR170Parse(glbPath);
  check(threeRep.ok, `Three.js r${threeRep.threeRevision} GLTFLoader parse check failed: ${JSON.stringify(threeRep)}`);
  summary.threeR170Parse = threeRep;
  console.log(`[verify] Three.js r${threeRep.threeRevision} GLTFLoader native parse PASS: ${threeRep.skinnedMeshes} SkinnedMeshes, ${threeRep.standardMaterials} MeshStandardMaterials, ${threeRep.bones} Bones`);

  // CPU skinning helper
  function skinAll(rot) {
    const sm = skinMatrices(poseWorlds(rot));
    return prims.map((p) => {
      const outP = new Float64Array(p.n * 3);
      for (let v = 0; v < p.n; v++) {
        const x = p.pos[v * 3], y = p.pos[v * 3 + 1], z = p.pos[v * 3 + 2];
        let ax = 0, ay = 0, az = 0;
        for (let k = 0; k < 4; k++) {
          const w = p.wr[v * 4 + k] / 255;
          if (!w) continue;
          const q = xformPoint(sm[p.jr[v * 4 + k]], x, y, z);
          ax += w * q[0]; ay += w * q[1]; az += w * q[2];
        }
        outP[v * 3] = ax; outP[v * 3 + 1] = ay; outP[v * 3 + 2] = az;
      }
      return outP;
    });
  }
  const dominant = (p, v) => { let best = 0, bw = -1; for (let k = 0; k < 4; k++) if (p.wr[v * 4 + k] > bw) { bw = p.wr[v * 4 + k]; best = p.jr[v * 4 + k]; } return best; };
  const weightOn = (p, v, set) => { let s = 0; for (let k = 0; k < 4; k++) if (set.has(p.jr[v * 4 + k])) s += p.wr[v * 4 + k]; return s; };
  const P = (arr, v) => [arr[v * 3], arr[v * 3 + 1], arr[v * 3 + 2]];
  const disp = (a, b, v) => Math.hypot(a[v * 3] - b[v * 3], a[v * 3 + 1] - b[v * 3 + 1], a[v * 3 + 2] - b[v * 3 + 2]);

  // 1) Bind pose verification
  const rest = skinAll({});
  let maxBindErr = 0, mistMinY = Infinity, mistBelowNeg002 = 0, crownTopY = -Infinity;
  const solidMin = [Infinity, Infinity, Infinity], solidMax = [-Infinity, -Infinity, -Infinity];
  const fullMin = [Infinity, Infinity, Infinity], fullMax = [-Infinity, -Infinity, -Infinity];
  prims.forEach((p, pi) => {
    const isSolid = p.mesh !== "Gwyndolin_Mist";
    const isMist = p.mesh === "Gwyndolin_Mist";
    const isBody = p.mesh === "Gwyndolin_Body";
    for (let i = 0; i < p.n * 3; i++) maxBindErr = Math.max(maxBindErr, Math.abs(rest[pi][i] - p.pos[i]));
    for (let v = 0; v < p.n; v++) {
      const y = rest[pi][v * 3 + 1];
      if (isMist) { mistMinY = Math.min(mistMinY, y); if (y < -0.02) mistBelowNeg002++; }
      if (isBody) crownTopY = Math.max(crownTopY, y);
      for (let c = 0; c < 3; c++) {
        const val = rest[pi][v * 3 + c];
        fullMin[c] = Math.min(fullMin[c], val); fullMax[c] = Math.max(fullMax[c], val);
        if (isSolid) { solidMin[c] = Math.min(solidMin[c], val); solidMax[c] = Math.max(solidMax[c], val); }
      }
    }
  });
  check(maxBindErr < 1e-5, `maxBindErr ${maxBindErr}`);
  check(Math.abs(solidMin[1]) < 1e-4, `solid minY ${solidMin[1]} != 0`);
  check(crownTopY > 6.85 && crownTopY < 7.10, `crownTopY ${crownTopY} out of expected ~6.97m`);
  check(mistBelowNeg002 === 0, `mist verts below Y=-0.02: ${mistBelowNeg002}`);
  summary.bind = {
    maxBindErr,
    solidMinY: r6(solidMin[1]),
    solidMaxY: r4(solidMax[1]),
    crownTopY: r4(crownTopY),
    mistMinY: r4(mistMinY),
    mistBelowNeg002,
  };
  console.log(`[verify] bind: maxBindErr ${maxBindErr.toExponential(2)}, solidMinY ${solidMin[1].toFixed(4)}m, crownTopY ${crownTopY.toFixed(4)}m, mistMinY ${mistMinY.toFixed(4)}m (below -0.02: ${mistBelowNeg002})`);

  // 2) Right-arm glaive sweep (upperarm_R -50 deg X, forearm_R -25 deg X, glaive -20 deg X)
  {
    const wpIdx = prims.findIndex((p) => p.mesh === "Aldrich_Weapon");
    const wp = prims[wpIdx];
    const nearestVert = (p, target) => {
      let best = -1, bd = Infinity;
      for (let v = 0; v < p.n; v++) {
        const d = Math.hypot(p.pos[v * 3] - target[0], p.pos[v * 3 + 1] - target[1], p.pos[v * 3 + 2] - target[2]);
        if (d < bd) { bd = d; best = v; }
      }
      return best;
    };
    const vTip = nearestVert(wp, lm.glaiveTip);
    const vPom = nearestVert(wp, lm.glaivePommel);
    const rot = {
      upperarm_R: quatAxisAngle([1, 0, 0], -50),
      forearm_R: quatAxisAngle([1, 0, 0], -25),
      glaive: quatAxisAngle([1, 0, 0], -20),
    };
    const posed = skinAll(rot);
    const wm = poseWorlds(rot);
    const wpP = posed[wpIdx];
    const restLen = dist3(P(wp.pos, vTip), P(wp.pos, vPom));
    const posedLen = dist3(P(wpP, vTip), P(wpP, vPom));
    const glaiveLenErr = Math.abs(posedLen - restLen);
    let rigidErr = 0;
    for (let v = 0; v < wp.n; v++) {
      rigidErr = Math.max(rigidErr, Math.abs(dist3(P(wp.pos, v), P(wp.pos, vPom)) - dist3(P(wpP, v), P(wpP, vPom))));
    }
    const leftArm = new Set([B.clavicle_L, B.upperarm_L, B.forearm_L, B.hand_L]);
    let leftArmLeak = 0;
    prims.forEach((p, pi) => {
      for (let v = 0; v < p.n; v++) {
        if (leftArm.has(dominant(p, v))) leftArmLeak = Math.max(leftArmLeak, disp(posed[pi], rest[pi], v));
      }
    });
    const gripRestLocal = sub3(lm.glaiveGrip, lm.bonePos[B.hand_R]);
    const sk = skinMatrices(wm);
    const gripPosed = xformPoint(sk[B.glaive], ...lm.glaiveGrip);
    const gripLocalPosed = xformPoint(mat4Invert(wm[B.hand_R]), ...gripPosed);
    const gripDelta = dist3(gripLocalPosed, gripRestLocal);
    const tipTravel = disp(wpP, wp.pos, vTip);
    check(glaiveLenErr < 1e-6, `glaiveLenErr ${glaiveLenErr}`);
    check(rigidErr < 1e-5, `glaiveRigidMaxErr ${rigidErr}`);
    check(leftArmLeak === 0, `leftArmLeak ${leftArmLeak}`);
    check(gripDelta < 1e-5, `glaiveGripHandDelta ${gripDelta}`);
    check(tipTravel > 1.0, `glaive tip travel too small ${tipTravel}`);
    summary.glaiveSweep = {
      glaiveLenErr: r6(glaiveLenErr),
      glaiveRigidMaxErr: rigidErr,
      leftArmLeak,
      glaiveGripHandDelta: gripDelta,
      glaiveTipTravel: r4(tipTravel),
      glaiveTipPosed: v3r(P(wpP, vTip)),
    };
    console.log(`[verify] glaive sweep: glaiveLenErr ${glaiveLenErr.toFixed(6)}m, rigidMaxErr ${rigidErr.toExponential(2)}, leftArmLeak ${leftArmLeak}, gripHandDelta ${gripDelta.toExponential(2)}m, tipTravel ${tipTravel.toFixed(3)}m`);
  }

  // 3) Serpentine tail slither (tail_1..tail_7 alternating +-20 deg Y S-wave)
  {
    const rot = {
      tail_1: quatAxisAngle([0, 1, 0],  20),
      tail_2: quatAxisAngle([0, 1, 0], -20),
      tail_3: quatAxisAngle([0, 1, 0],  20),
      tail_4: quatAxisAngle([0, 1, 0], -20),
      tail_5: quatAxisAngle([0, 1, 0],  20),
      tail_6: quatAxisAngle([0, 1, 0], -20),
      tail_7: quatAxisAngle([0, 1, 0],  20),
    };
    const posed = skinAll(rot);
    const upperTorso = new Set([
      B.underspine_1, B.underspine_2, B.underspine_3, B.underspine_4,
      B.spine, B.chest, B.neck, B.head,
      B.clavicle_L, B.upperarm_L, B.forearm_L, B.hand_L,
      B.clavicle_R, B.upperarm_R, B.forearm_R, B.hand_R, B.glaive,
    ]);
    const tailSet = new Set([B.tail_1, B.tail_2, B.tail_3, B.tail_4, B.tail_5, B.tail_6, B.tail_7]);
    let upperTorsoLeak = 0, tailMaxSwing = 0;
    prims.forEach((p, pi) => {
      for (let v = 0; v < p.n; v++) {
        const d = disp(posed[pi], rest[pi], v);
        if (weightOn(p, v, tailSet) === 0 && upperTorso.has(dominant(p, v))) {
          upperTorsoLeak = Math.max(upperTorsoLeak, d);
        }
        if (tailSet.has(dominant(p, v))) tailMaxSwing = Math.max(tailMaxSwing, d);
      }
    });
    // Sludge edge continuity check (verify no exploded triangles / seam tear)
    const slIdx = prims.findIndex((p) => p.mesh === "Aldrich_Sludge");
    const sl = prims[slIdx];
    const slP = posed[slIdx];
    let maxEdgeStretch = 0;
    for (let t = 0; t < sl.idx.length; t += 3) {
      const vs = [sl.idx[t], sl.idx[t + 1], sl.idx[t + 2]];
      for (let e = 0; e < 3; e++) {
        const a = vs[e], b = vs[(e + 1) % 3];
        const l0 = dist3(P(sl.pos, a), P(sl.pos, b));
        if (l0 < 1e-4) continue;
        const l1 = dist3(P(slP, a), P(slP, b));
        maxEdgeStretch = Math.max(maxEdgeStretch, l1 / l0);
      }
    }
    check(upperTorsoLeak === 0, `upperTorsoLeak ${upperTorsoLeak}`);
    check(tailMaxSwing > 0.5, `tail barely swung ${tailMaxSwing}`);
    check(maxEdgeStretch < 2.5, `sludge edge tear maxEdgeStretch=${maxEdgeStretch}`);
    summary.tailSlither = {
      tailMaxSwing: r4(tailMaxSwing),
      upperTorsoLeak,
      sludgeMaxEdgeStretchRatio: r4(maxEdgeStretch),
    };
    console.log(`[verify] tail slither: tailMaxSwing ${tailMaxSwing.toFixed(3)}m, upperTorsoLeak ${upperTorsoLeak}, sludgeMaxEdgeStretch ${maxEdgeStretch.toFixed(3)}x`);
  }

  // 4) Torso rear-up (underspine_1..4 pitch back -12 deg each) & Head crown turn (head +35 deg Y)
  {
    const rotRear = {
      underspine_1: quatAxisAngle([1, 0, 0], -12),
      underspine_2: quatAxisAngle([1, 0, 0], -12),
      underspine_3: quatAxisAngle([1, 0, 0], -12),
      underspine_4: quatAxisAngle([1, 0, 0], -12),
    };
    const posedRear = skinAll(rotRear);
    const tailSet = new Set([B.tail_1, B.tail_2, B.tail_3, B.tail_4, B.tail_5, B.tail_6, B.tail_7]);
    const spineSet = new Set([B.underspine_1, B.underspine_2, B.underspine_3, B.underspine_4, B.spine, B.chest, B.neck, B.head]);
    let rearTailLeak = 0, rearCrownTravel = 0;
    prims.forEach((p, pi) => {
      for (let v = 0; v < p.n; v++) {
        const d = disp(posedRear[pi], rest[pi], v);
        if (weightOn(p, v, spineSet) === 0 && tailSet.has(dominant(p, v))) rearTailLeak = Math.max(rearTailLeak, d);
        if (dominant(p, v) === B.head) rearCrownTravel = Math.max(rearCrownTravel, d);
      }
    });

    const rotHead = { head: quatAxisAngle([0, 1, 0], 35) };
    const posedHead = skinAll(rotHead);
    const Rhead = mat4FromTRS([0, 0, 0], rotHead.head);
    const hp = lm.bonePos[B.head];
    const headSet = new Set([B.head]);
    let headRigidErr = 0, headRigidVerts = 0, headTravel = 0, headTailLeak = 0;
    prims.forEach((p, pi) => {
      for (let v = 0; v < p.n; v++) {
        const d = disp(posedHead[pi], rest[pi], v);
        if (weightOn(p, v, headSet) === 255) {
          const expected = add3(hp, xformDir(Rhead, ...sub3(P(p.pos, v), hp)));
          headRigidErr = Math.max(headRigidErr, dist3(expected, P(posedHead[pi], v)));
          headTravel = Math.max(headTravel, d);
          headRigidVerts++;
        }
        if (tailSet.has(dominant(p, v))) headTailLeak = Math.max(headTailLeak, d);
      }
    });
    const tailLeak = Math.max(rearTailLeak, headTailLeak);
    check(tailLeak === 0, `torsoRear/headTurn tailLeak ${tailLeak}`);
    check(rearCrownTravel > 0.5, `torsoRear crown travel too small ${rearCrownTravel}`);
    check(headRigidErr < 1e-5, `headRigidErr ${headRigidErr}`);
    check(headRigidVerts > 500 && headTravel > 0.15, `head turn failed (verts=${headRigidVerts}, travel=${headTravel})`);
    summary.torsoRearAndHeadTurn = {
      torsoRearCrownTravel: r4(rearCrownTravel),
      headRigidVerts,
      headRigidMaxErr: headRigidErr,
      headMaxTravel: r4(headTravel),
      tailLeak,
    };
    console.log(`[verify] torso rear & head turn: rearCrownTravel ${rearCrownTravel.toFixed(3)}m, headRigidVerts ${headRigidVerts}, headRigidErr ${headRigidErr.toExponential(2)}, headTravel ${headTravel.toFixed(3)}m, tailLeak ${tailLeak}`);
  }

  return {
    failures: fails,
    summary,
    solidBounds: { min: solidMin, max: solidMax },
    fullBounds: { min: fullMin, max: fullMax },
  };
}

main().catch((err) => {
  console.error("[aldrich] FATAL:", err);
  process.exit(1);
});
