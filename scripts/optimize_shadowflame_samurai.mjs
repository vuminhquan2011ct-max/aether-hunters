#!/usr/bin/env node
/**
 * Shadowflame Samurai (Kurogane boss) GLB optimizer.
 *
 * Source : models/shadowflame_samurai.glb          (170.67 MB, strictly READ-ONLY)
 * Output : models/bosses/shadowflame_samurai.glb   (target <= 5.0 MB)
 *          models/bosses/shadowflame_samurai_manifest.json
 * Helper : scripts/optimize_shadowflame_samurai_textures.py (py -3.11 + Pillow)
 *
 * Pipeline:
 *   1. Bake all 7 meshes (6 CC-skinned + the unskinned katana) into posed world
 *      meter space (resolves the 0.01 / 100x cm->m nested transforms), then
 *      shift so the soles sit flush at Y=0 centred on XZ=(0,0)
 *      (+Y up, +Z forward, +X anatomical left, -X anatomical right).
 *   2. Fold the 147-joint CC skin into a clean 26-bone identity-rest skeleton
 *      (walking up the CC parent chain so no weight is lost). Katana -> bone 19
 *      rigid, rear scabbard island -> bone 5 rigid.
 *   3. Split weapon_mat into weapon_solid_mat (OPAQUE) / weapon_fringe_mat
 *      (MASK 0.5) / weapon_orb_mat (BLEND + emissive) by island alpha/emissive.
 *   4. Strip TEXCOORD_1..3, UINT16 indices, UBYTE joints, normalized UBYTE
 *      weights (sum 255), KHR_mesh_quantization for NORMAL/TANGENT/TEXCOORD_0.
 *   5. Downsize/re-encode all 20 textures via Pillow.
 *   6. Structural + live CPU-skinning kinematics verification of the output.
 */

import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, "..");
const SRC_GLB = path.join(ROOT_DIR, "models", "shadowflame_samurai.glb");
const OUT_DIR = path.join(ROOT_DIR, "models", "bosses");
const OUT_GLB = path.join(OUT_DIR, "shadowflame_samurai.glb");
const OUT_MANIFEST = path.join(OUT_DIR, "shadowflame_samurai_manifest.json");
const PY_TEX_HELPER = path.join(__dirname, "optimize_shadowflame_samurai_textures.py");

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
// Clean 26-bone skeleton
// ---------------------------------------------------------------------------
const SKELETON = [
  { name: "root", parent: -1 },
  { name: "hip", parent: 0 },
  { name: "pelvis", parent: 1 },
  { name: "tasset_front", parent: 2 },
  { name: "tasset_back", parent: 2 },
  { name: "scabbard", parent: 1 },
  { name: "waist", parent: 1 },
  { name: "spine", parent: 6 },
  { name: "chest", parent: 7 },
  { name: "neck", parent: 8 },
  { name: "head", parent: 9 },
  { name: "clavicle_L", parent: 8 },
  { name: "upperarm_L", parent: 11 },
  { name: "forearm_L", parent: 12 },
  { name: "hand_L", parent: 13 },
  { name: "clavicle_R", parent: 8 },
  { name: "upperarm_R", parent: 15 },
  { name: "forearm_R", parent: 16 },
  { name: "hand_R", parent: 17 },
  { name: "katana", parent: 18 },
  { name: "thigh_L", parent: 2 },
  { name: "calf_L", parent: 20 },
  { name: "foot_L", parent: 21 },
  { name: "thigh_R", parent: 2 },
  { name: "calf_R", parent: 23 },
  { name: "foot_R", parent: 24 },
];
const J = Object.fromEntries(SKELETON.map((b, i) => [b.name, i]));

// CC joint (normalized name) -> clean bone. Unlisted joints walk up the parent chain.
const CC_TO_BONE = {
  "_rootJoint": "root",
  "RL_BoneRoot": "root",
  "Hip": "hip",
  "Pelvis": "pelvis",
  "Pelvis.001": "@tassetA", // resolved to tasset_front/back by weighted-vertex Z
  "Pelvis.002": "@tassetB",
  "Waist": "waist",
  "Spine01": "spine",
  "Spine02": "chest",
  "NeckTwist01": "neck",
  "NeckTwist02": "neck",
  "Head": "head",
  "L_Clavicle": "clavicle_L",
  "L_Upperarm": "upperarm_L",
  "L_Forearm": "forearm_L",
  "L_Hand": "hand_L",
  "R_Clavicle": "clavicle_R",
  "R_Upperarm": "upperarm_R",
  "R_Forearm": "forearm_R",
  "R_Hand": "hand_R",
  "L_Thigh": "thigh_L",
  "L_Calf": "calf_L",
  "L_Foot": "foot_L",
  "R_Thigh": "thigh_R",
  "R_Calf": "calf_R",
  "R_Foot": "foot_R",
};
// Rest-position source joint for each clean bone (root/scabbard/katana/tassets computed).
const BONE_POS_SRC = {
  hip: "Hip", pelvis: "Pelvis", waist: "Waist", spine: "Spine01", chest: "Spine02",
  neck: "NeckTwist01", head: "Head",
  clavicle_L: "L_Clavicle", upperarm_L: "L_Upperarm", forearm_L: "L_Forearm", hand_L: "L_Hand",
  clavicle_R: "R_Clavicle", upperarm_R: "R_Upperarm", forearm_R: "R_Forearm", hand_R: "R_Hand",
  thigh_L: "L_Thigh", calf_L: "L_Calf", foot_L: "L_Foot",
  thigh_R: "R_Thigh", calf_R: "R_Calf", foot_R: "R_Foot",
};

// ---------------------------------------------------------------------------
// Texture plan (per source material slot). Sized to land the GLB <= 5.0 MB.
// ---------------------------------------------------------------------------
const TEX_PLAN = {
  armor_mat:   { albedo: [1024, 80], mr: [512, 80], normal: [768, 80] },
  body_mat:    { albedo: [768, 80],  mr: [512, 80], normal: [512, 80] },
  top_mat:     { albedo: [1024, 80], mr: [512, 80], normal: [768, 80], emissive: [512, 82] },
  legs_mat:    { albedo: [768, 80],  mr: [512, 80], normal: [512, 80] },
  details_mat: { albedo: [768, 80],  mr: [512, 80], normal: [512, 80] },
  weapon_mat:  { albedo: [1024, 0],  mr: [512, 80], normal: [512, 80], emissive: [512, 82] },
};

const OUT_MESH_NAMES = ["Samurai_armor_mat_0", "Samurai_body_mat_0", "Samurai_top_mat_0",
  "Samurai_legs_mat_0", "Samurai_details_mat_0", "Samurai_weapon_mat_0", "katana_weapon_mat_0"];

// ---------------------------------------------------------------------------
// Small helpers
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

function normalizeCcName(name) {
  return name.replace(/^CC_Base_/, "").replace(/_\d+$/, "");
}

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
function mat4Identity() { const m = new Float64Array(16); m[0] = m[5] = m[10] = m[15] = 1; return m; }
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
  return [m[0] * x + m[4] * y + m[8] * z + m[12], m[1] * x + m[5] * y + m[9] * z + m[13], m[2] * x + m[6] * y + m[10] * z + m[14]];
}
function xformDir(m, x, y, z) {
  return [m[0] * x + m[4] * y + m[8] * z, m[1] * x + m[5] * y + m[9] * z, m[2] * x + m[6] * y + m[10] * z];
}
function mat3Det(m) {
  return m[0] * (m[5] * m[10] - m[9] * m[6]) - m[4] * (m[1] * m[10] - m[9] * m[2]) + m[8] * (m[1] * m[6] - m[5] * m[2]);
}
// inverse-transpose of the upper 3x3, returned as 9 floats row-major (n' = IT * n)
function mat3InvTranspose(m) {
  const a = m[0], b = m[4], c = m[8], d = m[1], e = m[5], f = m[9], g = m[2], h = m[6], i = m[10];
  const det = a * (e * i - f * h) - b * (d * i - f * g) + c * (d * h - e * g);
  const id = 1 / det;
  // cofactor matrix / det  (== inverse transpose)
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
  let det = m[0] * inv[0] + m[1] * inv[4] + m[2] * inv[8] + m[3] * inv[12];
  det = 1 / det;
  for (let i = 0; i < 16; i++) inv[i] *= det;
  return inv;
}
function quatAxisAngle(axis, deg) {
  const a = (deg * Math.PI) / 180 / 2;
  const s = Math.sin(a);
  const n = norm3(axis);
  return [n[0] * s, n[1] * s, n[2] * s, Math.cos(a)];
}

// ---------------------------------------------------------------------------
// GLB reader (generic, read-only)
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
// Bake a primitive to world meters
// ---------------------------------------------------------------------------
function bakePrimitive(src, prim, nodeWorld, skinMats, mode) {
  const a = prim.attributes;
  const pos = readAccessor(src, a.POSITION);
  const nrm = readAccessor(src, a.NORMAL);
  const tan = a.TANGENT !== undefined ? readAccessor(src, a.TANGENT) : null;
  const uv = readAccessor(src, a.TEXCOORD_0);
  const idx = readAccessor(src, prim.indices);
  const nV = pos.length / 3;
  const skinned = a.JOINTS_0 !== undefined && skinMats;
  const jnt = skinned ? readAccessor(src, a.JOINTS_0, { raw: true }) : null;
  const wts = skinned ? readAccessor(src, a.WEIGHTS_0) : null;

  const P = new Float64Array(nV * 3), N = new Float64Array(nV * 3), T = new Float64Array(nV * 4);
  let negDet = 0;
  for (let v = 0; v < nV; v++) {
    let M;
    if (skinned) {
      M = new Float64Array(16);
      let ws = 0;
      for (let k = 0; k < 4; k++) ws += wts[v * 4 + k];
      for (let k = 0; k < 4; k++) {
        const w = wts[v * 4 + k] / (ws || 1);
        if (w <= 0) continue;
        const S = skinMats[jnt[v * 4 + k]];
        for (let e = 0; e < 16; e++) M[e] += w * S[e];
      }
      if (mode === "three") M = mat4Mul(M, nodeWorld);
    } else {
      M = nodeWorld;
    }
    const p = xformPoint(M, pos[v * 3], pos[v * 3 + 1], pos[v * 3 + 2]);
    P.set(p, v * 3);
    const it = mat3InvTranspose(M);
    const nx = nrm[v * 3], ny = nrm[v * 3 + 1], nz = nrm[v * 3 + 2];
    let n = norm3([it[0] * nx + it[1] * ny + it[2] * nz, it[3] * nx + it[4] * ny + it[5] * nz, it[6] * nx + it[7] * ny + it[8] * nz]);
    N.set(n, v * 3);
    const det = mat3Det(M);
    if (det < 0) negDet++;
    if (tan) {
      let t = xformDir(M, tan[v * 4], tan[v * 4 + 1], tan[v * 4 + 2]);
      t = sub3(t, scale3(n, dot3(n, t)));
      if (len3(t) < 1e-8) {
        const ref = Math.abs(n[0]) < 0.9 ? [1, 0, 0] : [0, 1, 0];
        t = sub3(ref, scale3(n, dot3(n, ref)));
      }
      t = norm3(t);
      const w = (tan[v * 4 + 3] < 0 ? -1 : 1) * (det < 0 ? -1 : 1);
      T.set([t[0], t[1], t[2], w], v * 4);
    }
  }
  const I = new Uint32Array(idx.length);
  for (let i = 0; i < idx.length; i++) I[i] = idx[i];
  if (!skinned && mat3Det(nodeWorld) < 0) {
    for (let i = 0; i < I.length; i += 3) { const t = I[i + 1]; I[i + 1] = I[i + 2]; I[i + 2] = t; }
  }
  return { pos: P, nrm: N, tan: tan ? T : null, uv: Float64Array.from(uv), idx: I, jnt, wts, nV, negDet, skinned: Boolean(skinned) };
}

function boundsOf(P) {
  const mn = [Infinity, Infinity, Infinity], mx = [-Infinity, -Infinity, -Infinity];
  for (let i = 0; i < P.length; i += 3) for (let c = 0; c < 3; c++) { mn[c] = Math.min(mn[c], P[i + c]); mx[c] = Math.max(mx[c], P[i + c]); }
  return { min: mn, max: mx };
}

// ---------------------------------------------------------------------------
// Island decomposition (topology + position weld)
// ---------------------------------------------------------------------------
function extractIslands(pos, idx) {
  const nV = pos.length / 3;
  const par = new Int32Array(nV).map((_, i) => i);
  const find = (x) => { while (par[x] !== x) { par[x] = par[par[x]]; x = par[x]; } return x; };
  const uni = (a, b) => { a = find(a); b = find(b); if (a !== b) par[a] = b; };
  for (let t = 0; t < idx.length; t += 3) { uni(idx[t], idx[t + 1]); uni(idx[t], idx[t + 2]); }
  const key = new Map();
  for (let v = 0; v < nV; v++) {
    const k = `${Math.round(pos[v * 3] * 1e5)},${Math.round(pos[v * 3 + 1] * 1e5)},${Math.round(pos[v * 3 + 2] * 1e5)}`;
    if (key.has(k)) uni(v, key.get(k)); else key.set(k, v);
  }
  const rootToIsl = new Map();
  const triIsl = new Int32Array(idx.length / 3);
  const islands = [];
  for (let t = 0; t < idx.length / 3; t++) {
    const r = find(idx[t * 3]);
    if (!rootToIsl.has(r)) { rootToIsl.set(r, islands.length); islands.push({ tris: [] }); }
    const id = rootToIsl.get(r);
    triIsl[t] = id;
    islands[id].tris.push(t);
  }
  for (const isl of islands) {
    const vs = new Set();
    for (const t of isl.tris) for (let k = 0; k < 3; k++) vs.add(idx[t * 3 + k]);
    isl.verts = [...vs];
    const mn = [Infinity, Infinity, Infinity], mx = [-Infinity, -Infinity, -Infinity];
    let area = 0; const c = [0, 0, 0];
    for (const t of isl.tris) {
      const a = idx[t * 3] * 3, b = idx[t * 3 + 1] * 3, d = idx[t * 3 + 2] * 3;
      const pa = [pos[a], pos[a + 1], pos[a + 2]], pb = [pos[b], pos[b + 1], pos[b + 2]], pd = [pos[d], pos[d + 1], pos[d + 2]];
      const e1 = sub3(pb, pa), e2 = sub3(pd, pa);
      const cr = [e1[1] * e2[2] - e1[2] * e2[1], e1[2] * e2[0] - e1[0] * e2[2], e1[0] * e2[1] - e1[1] * e2[0]];
      const ar = len3(cr) / 2;
      area += ar;
      for (let k = 0; k < 3; k++) c[k] += ar * (pa[k] + pb[k] + pd[k]) / 3;
      for (const p of [pa, pb, pd]) for (let k = 0; k < 3; k++) { mn[k] = Math.min(mn[k], p[k]); mx[k] = Math.max(mx[k], p[k]); }
    }
    isl.area = area;
    isl.centroid = area > 0 ? scale3(c, 1 / area) : mn;
    isl.min = mn; isl.max = mx;
  }
  return { islands, triIsl };
}

// ---------------------------------------------------------------------------
// GLB writer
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
// MAIN
// ---------------------------------------------------------------------------
function main() {
  const t0 = Date.now();
  console.log(`[samurai] Loading source ${path.relative(ROOT_DIR, SRC_GLB)} (read-only)...`);
  const src = loadGlb(SRC_GLB);
  const g = src.gltf;
  console.log(`[samurai]   ${src.bytes} B, ${g.meshes.length} meshes, ${g.nodes.length} nodes, ${g.images.length} images, ${g.skins[0].joints.length} joints`);

  const { world: W, parent: nodeParent } = computeNodeWorlds(g);
  const skin = g.skins[0];
  const ibm = readAccessor(src, skin.inverseBindMatrices);
  const skinMats = skin.joints.map((nodeIdx, j) => mat4Mul(W[nodeIdx], ibm.subarray(j * 16, j * 16 + 16)));

  // Mesh node discovery
  const meshNodes = [];
  g.nodes.forEach((nd, i) => { if (nd.mesh !== undefined) meshNodes.push({ node: i, mesh: nd.mesh, skinned: nd.skin !== undefined }); });
  meshNodes.sort((a, b) => a.mesh - b.mesh);
  if (meshNodes.length !== 7) throw new Error(`Expected 7 mesh nodes, found ${meshNodes.length}`);

  // Choose bake convention (glTF spec ignores skinned-mesh node transform; verify plausibility)
  let mode = "spec";
  {
    const test = bakePrimitive(src, g.meshes[meshNodes[0].mesh].primitives[0], W[meshNodes[0].node], skinMats, "spec");
    const b = boundsOf(test.pos);
    console.log(`[samurai]   bake-mode spec: armor Y ${b.min[1].toFixed(3)}..${b.max[1].toFixed(3)}`);
    if (!(b.min[1] > 0.5 && b.max[1] < 2.5)) {
      const t2 = bakePrimitive(src, g.meshes[meshNodes[0].mesh].primitives[0], W[meshNodes[0].node], skinMats, "three");
      const b2 = boundsOf(t2.pos);
      console.log(`[samurai]   bake-mode three: armor Y ${b2.min[1].toFixed(3)}..${b2.max[1].toFixed(3)}`);
      mode = "three";
    }
  }

  const baked = meshNodes.map((mn) => {
    const mesh = g.meshes[mn.mesh];
    if (mesh.primitives.length !== 1) throw new Error(`Mesh ${mesh.name} has ${mesh.primitives.length} primitives`);
    const prim = mesh.primitives[0];
    const b = bakePrimitive(src, prim, W[mn.node], mn.skinned ? skinMats : null, mode);
    b.name = mesh.name; b.srcMaterial = prim.material; b.srcMatName = g.materials[prim.material].name;
    if (b.negDet) console.warn(`[samurai]   WARN ${mesh.name}: ${b.negDet} vertices with negative-determinant skin matrix`);
    return b;
  });

  // Raw bounds
  {
    const all = baked.map((b) => boundsOf(b.pos));
    const mn = [0, 1, 2].map((c) => Math.min(...all.map((a) => a.min[c])));
    const mx = [0, 1, 2].map((c) => Math.max(...all.map((a) => a.max[c])));
    console.log(`[samurai]   raw baked bounds min ${JSON.stringify(v3r(mn))} max ${JSON.stringify(v3r(mx))}`);
  }

  // ---- Pivot: soles flush at Y=0, XZ midpoint of left/right sole means ----
  let minY = Infinity;
  for (const b of baked) for (let i = 1; i < b.pos.length; i += 3) minY = Math.min(minY, b.pos[i]);
  const SOLE_BAND = 0.025;
  const sole = { L: [0, 0, 0, 0], R: [0, 0, 0, 0] };
  for (const b of baked) for (let i = 0; i < b.pos.length; i += 3) {
    if (b.pos[i + 1] > minY + SOLE_BAND) continue;
    const s = b.pos[i] > 0 ? sole.L : sole.R;
    s[0] += b.pos[i]; s[1] += b.pos[i + 1]; s[2] += b.pos[i + 2]; s[3]++;
  }
  const soleL = scale3(sole.L, 1 / sole.L[3]), soleR = scale3(sole.R, 1 / sole.R[3]);
  const pivot = [(soleL[0] + soleR[0]) / 2, minY, (soleL[2] + soleR[2]) / 2];
  const SHIFT = scale3(pivot, -1);
  console.log(`[samurai]   soles L ${JSON.stringify(v3r(soleL))} (${sole.L[3]}v) R ${JSON.stringify(v3r(soleR))} (${sole.R[3]}v) -> shift ${JSON.stringify(v3r(SHIFT))}`);
  for (const b of baked) for (let i = 0; i < b.pos.length; i += 3) { b.pos[i] += SHIFT[0]; b.pos[i + 1] += SHIFT[1]; b.pos[i + 2] += SHIFT[2]; }

  // ---- CC joint world positions (shifted) ----
  const ccPos = {};
  const ccNameOfJoint = skin.joints.map((n) => normalizeCcName(g.nodes[n].name));
  skin.joints.forEach((n, j) => {
    const w = W[n];
    let p = [w[12], w[13], w[14]];
    if (mode === "three") { /* joints themselves live in scene space in both modes */ }
    ccPos[ccNameOfJoint[j]] = add3(p, SHIFT);
  });
  if (!(ccPos["L_Hand"][0] > 0 && ccPos["R_Hand"][0] < 0)) throw new Error("Orientation check failed: L_Hand must be +X, R_Hand -X");

  // ---- Map every CC joint to a clean bone by walking up the parent chain ----
  const nodeToJoint = new Map(skin.joints.map((n, j) => [n, j]));
  const ccTarget = skin.joints.map((n) => {
    let cur = n;
    while (cur >= 0) {
      const nm = normalizeCcName(g.nodes[cur].name);
      if (CC_TO_BONE[nm]) return CC_TO_BONE[nm];
      cur = nodeParent[cur];
    }
    return "root";
  });
  void nodeToJoint;

  // Resolve tasset front/back by weighted-vertex Z centroid
  const tassetZ = { "@tassetA": [0, 0], "@tassetB": [0, 0] };
  for (const b of baked) {
    if (!b.skinned) continue;
    for (let v = 0; v < b.nV; v++) for (let k = 0; k < 4; k++) {
      const t = ccTarget[b.jnt[v * 4 + k]]; const w = b.wts[v * 4 + k];
      if (w > 0 && tassetZ[t]) { tassetZ[t][0] += w * b.pos[v * 3 + 2]; tassetZ[t][1] += w; }
    }
  }
  const zA = tassetZ["@tassetA"][0] / (tassetZ["@tassetA"][1] || 1), zB = tassetZ["@tassetB"][0] / (tassetZ["@tassetB"][1] || 1);
  const tassetMap = zA >= zB ? { "@tassetA": "tasset_front", "@tassetB": "tasset_back" } : { "@tassetA": "tasset_back", "@tassetB": "tasset_front" };
  console.log(`[samurai]   tassets: Pelvis.001 z=${zA.toFixed(3)} -> ${tassetMap["@tassetA"]}, Pelvis.002 z=${zB.toFixed(3)} -> ${tassetMap["@tassetB"]}`);
  const ccToClean = ccTarget.map((t) => J[tassetMap[t] || t]);

  // ---- Weapon (mesh 5) islands & role classification ----
  const weapon = baked[5], katana = baked[6], top = baked[2];
  const { islands: wIslands, triIsl: wTriIsl } = extractIslands(weapon.pos, weapon.idx);
  const imgRange = (imgIdx) => { const bv = g.bufferViews[g.images[imgIdx].bufferView]; return { glbPath: SRC_GLB, offset: src.binOffsetInFile + (bv.byteOffset || 0), length: bv.byteLength }; };
  const texIdxOf = (mat, slot) => {
    const m = g.materials[mat];
    const ti = slot === "albedo" ? m.pbrMetallicRoughness?.baseColorTexture?.index
      : slot === "mr" ? m.pbrMetallicRoughness?.metallicRoughnessTexture?.index
      : slot === "normal" ? m.normalTexture?.index : m.emissiveTexture?.index;
    return ti === undefined ? undefined : g.textures[ti].source;
  };
  const wMat = weapon.srcMaterial;
  // sample points: triangle centroids + 3 sub-centroids per triangle for coverage
  const wUVs = [];
  const nWT = weapon.idx.length / 3;
  const SUBS = [[1 / 3, 1 / 3, 1 / 3], [0.66, 0.17, 0.17], [0.17, 0.66, 0.17], [0.17, 0.17, 0.66]];
  for (let t = 0; t < nWT; t++) {
    const a = weapon.idx[t * 3], b = weapon.idx[t * 3 + 1], c = weapon.idx[t * 3 + 2];
    for (const [wa, wb, wc] of SUBS) {
      wUVs.push(wa * weapon.uv[a * 2] + wb * weapon.uv[b * 2] + wc * weapon.uv[c * 2], wa * weapon.uv[a * 2 + 1] + wb * weapon.uv[b * 2 + 1] + wc * weapon.uv[c * 2 + 1]);
    }
  }
  const topUVs = Array.from(top.uv);
  const kUVs = Array.from(katana.uv);
  const samples = runPythonHelper({ action: "sample", jobs: [
    { id: "wAlb", ...imgRange(texIdxOf(wMat, "albedo")), uvs: wUVs },
    { id: "wEmi", ...imgRange(texIdxOf(wMat, "emissive")), uvs: wUVs },
    { id: "tEmi", ...imgRange(texIdxOf(top.srcMaterial, "emissive")), uvs: topUVs },
    { id: "kEmi", ...imgRange(texIdxOf(wMat, "emissive")), uvs: kUVs },
    { id: "kAlb", ...imgRange(texIdxOf(wMat, "albedo")), uvs: kUVs },
  ] });
  const S = Object.fromEntries(samples.map((s) => [s.id, s.rgba]));
  const lum = (rgba, i) => 0.2126 * rgba[i * 4] + 0.7152 * rgba[i * 4 + 1] + 0.0722 * rgba[i * 4 + 2];

  for (const isl of wIslands) {
    let n = 0, cut = 0, mid = 0, lit = 0, aSum = 0;
    for (const t of isl.tris) for (let s = 0; s < SUBS.length; s++) {
      const si = t * SUBS.length + s;
      const a = S.wAlb[si * 4 + 3];
      n++; aSum += a;
      if (a < 128) cut++;
      if (a > 24 && a < 232) mid++;
      if (lum(S.wEmi, si) > 40) lit++;
    }
    isl.alphaMean = aSum / n; isl.fracCut = cut / n; isl.fracMid = mid / n; isl.fracLit = lit / n;
    if (isl.fracLit > 0.15 || isl.fracMid > 0.35) isl.role = "orb";
    else if (isl.fracCut > 0.04) isl.role = "fringe";
    else isl.role = "solid";
  }
  // Rear scabbard: largest solid island lying behind the body (centroid Z < -0.15)
  const scabCands = wIslands.filter((i) => i.role === "solid" && i.centroid[2] < -0.15).sort((a, b) => b.tris.length - a.tris.length);
  if (!scabCands.length) throw new Error("Could not locate rear scabbard island");
  const scabbardIsl = scabCands[0];
  scabbardIsl.isScabbard = true;
  wIslands.forEach((isl, i) => {
    console.log(`[samurai]   weapon island #${String(i).padStart(2, "0")} ${String(isl.tris.length).padStart(4)}t c=${JSON.stringify(v3r(isl.centroid, (v) => Math.round(v * 1000) / 1000))} aMean=${isl.alphaMean.toFixed(0)} cut=${isl.fracCut.toFixed(2)} mid=${isl.fracMid.toFixed(2)} lit=${isl.fracLit.toFixed(2)} -> ${isl.role}${isl.isScabbard ? " (SCABBARD)" : ""}`);
  });
  // katana emissive / alpha sanity
  let kLit = 0, kCut = 0;
  for (let v = 0; v < katana.nV; v++) { if (lum(S.kEmi, v) > 40) kLit++; if (S.kAlb[v * 4 + 3] < 128) kCut++; }
  console.log(`[samurai]   katana: ${(100 * kLit / katana.nV).toFixed(1)}% emissive-lit verts, ${(100 * kCut / katana.nV).toFixed(1)}% alpha<128 verts`);

  const fringeLit = wIslands.filter((i) => i.role === "fringe").reduce((s, i) => s + i.fracLit * i.tris.length, 0);
  const fringeTris = wIslands.filter((i) => i.role === "fringe").reduce((s, i) => s + i.tris.length, 0);
  const fringeEmissive = fringeTris > 0 && fringeLit / fringeTris > 0.01;

  // ---- Katana landmarks (PCA axis; tsuba = largest island; tip = far end) ----
  const kIsl = extractIslands(katana.pos, katana.idx).islands.sort((a, b) => b.tris.length - a.tris.length);
  const kc = [0, 0, 0];
  for (let v = 0; v < katana.nV; v++) for (let c = 0; c < 3; c++) kc[c] += katana.pos[v * 3 + c] / katana.nV;
  const cov = [[0, 0, 0], [0, 0, 0], [0, 0, 0]];
  for (let v = 0; v < katana.nV; v++) {
    const d = sub3([katana.pos[v * 3], katana.pos[v * 3 + 1], katana.pos[v * 3 + 2]], kc);
    for (let r = 0; r < 3; r++) for (let c = 0; c < 3; c++) cov[r][c] += d[r] * d[c];
  }
  let axis = [1, 1, 1];
  for (let it = 0; it < 100; it++) axis = norm3([dot3(cov[0], axis), dot3(cov[1], axis), dot3(cov[2], axis)]);
  const tsubaC = kIsl[0].centroid;
  let pMin = Infinity, pMax = -Infinity, vMin = -1, vMax = -1;
  for (let v = 0; v < katana.nV; v++) {
    const p = dot3([katana.pos[v * 3], katana.pos[v * 3 + 1], katana.pos[v * 3 + 2]], axis);
    if (p < pMin) { pMin = p; vMin = v; }
    if (p > pMax) { pMax = p; vMax = v; }
  }
  const pt = (b, v) => [b.pos[v * 3], b.pos[v * 3 + 1], b.pos[v * 3 + 2]];
  let tipV = vMax, pommelV = vMin;
  if (dist3(pt(katana, vMin), tsubaC) > dist3(pt(katana, vMax), tsubaC)) { tipV = vMin; pommelV = vMax; }
  const katanaTip = pt(katana, tipV), katanaPommel = pt(katana, pommelV);
  const bladeDir = norm3(sub3(katanaTip, katanaPommel));
  // tsuba point projected onto the blade axis line through the pommel
  const tsubaOnAxis = add3(katanaPommel, scale3(bladeDir, dot3(sub3(tsubaC, katanaPommel), bladeDir)));
  const katanaTsuba = tsubaOnAxis;
  const katanaGrip = scale3(add3(katanaPommel, katanaTsuba), 0.5);
  const katanaLength = dist3(katanaTip, katanaPommel);
  console.log(`[samurai]   katana: len ${katanaLength.toFixed(4)} pommel ${JSON.stringify(v3r(katanaPommel))} grip ${JSON.stringify(v3r(katanaGrip))} tsuba ${JSON.stringify(v3r(katanaTsuba))} tip ${JSON.stringify(v3r(katanaTip))} dir ${JSON.stringify(v3r(bladeDir))}`);

  // ---- Clean bone rest positions ----
  const bonePos = new Array(SKELETON.length).fill(null);
  bonePos[J.root] = [0, 0, 0];
  for (const [bn, cc] of Object.entries(BONE_POS_SRC)) {
    if (!ccPos[cc]) throw new Error(`Missing CC joint ${cc}`);
    bonePos[J[bn]] = ccPos[cc].slice();
  }
  const tassetSrc = { tasset_front: tassetMap["@tassetA"] === "tasset_front" ? "Pelvis.001" : "Pelvis.002" };
  tassetSrc.tasset_back = tassetSrc.tasset_front === "Pelvis.001" ? "Pelvis.002" : "Pelvis.001";
  bonePos[J.tasset_front] = ccPos[tassetSrc.tasset_front].slice();
  bonePos[J.tasset_back] = ccPos[tassetSrc.tasset_back].slice();
  // scabbard pivot: front (hip-side) end of the scabbard island
  {
    let zmax = -Infinity;
    for (const v of scabbardIsl.verts) zmax = Math.max(zmax, weapon.pos[v * 3 + 2]);
    const acc = [0, 0, 0, 0];
    for (const v of scabbardIsl.verts) if (weapon.pos[v * 3 + 2] > zmax - 0.06) { acc[0] += weapon.pos[v * 3]; acc[1] += weapon.pos[v * 3 + 1]; acc[2] += weapon.pos[v * 3 + 2]; acc[3]++; }
    bonePos[J.scabbard] = scale3(acc, 1 / acc[3]);
  }
  bonePos[J.katana] = katanaGrip.slice();
  bonePos.forEach((p, i) => { if (!p || p.some((x) => !Number.isFinite(x))) throw new Error(`Bad bone position ${SKELETON[i].name}`); });

  // ---- Fold weights ----
  let maxLost = 0, multiOver4 = 0, headBleedCleaned = 0, crossLegCleaned = 0;
  const scabSet = new Set(scabbardIsl.verts);
  const leftLegSet = new Set([J.thigh_L, J.calf_L, J.foot_L]);
  const rightLegSet = new Set([J.thigh_R, J.calf_R, J.foot_R]);
  for (let mi = 0; mi < baked.length; mi++) {
    const b = baked[mi];
    b.J8 = new Uint8Array(b.nV * 4);
    b.W8 = new Uint8Array(b.nV * 4);
    for (let v = 0; v < b.nV; v++) {
      let q;
      if (mi === 6) q = quantizeWeightsU8([[J.katana, 1]]);
      else if (mi === 5 && scabSet.has(v)) q = quantizeWeightsU8([[J.scabbard, 1]]);
      else {
        const pairs = [];
        const vx = b.pos[v * 3];
        for (let k = 0; k < 4; k++) {
          const w = b.wts[v * 4 + k];
          if (w <= 0) continue;
          let target = ccToClean[b.jnt[v * 4 + k]];
          // armor_mat (cuirass/shoulders) & body_mat (undershirt) never belong to head:
          // redirect CC heat-map head bleed onto neck so head turns never warp chest/shoulders.
          if ((mi === 0 || mi === 1) && target === J.head) {
            target = J.neck;
            headBleedCleaned++;
          }
          // Prune tiny (<8%) opposite-leg CC tail bleed outside the center crotch seam (|x| > 0.08)
          if (vx < -0.08 && leftLegSet.has(target) && w < 0.08) {
            crossLegCleaned++;
            continue;
          }
          if (vx > 0.08 && rightLegSet.has(target) && w < 0.08) {
            crossLegCleaned++;
            continue;
          }
          pairs.push([target, w]);
        }
        q = quantizeWeightsU8(pairs);
      }
      if (q.lost > 0) { multiOver4++; maxLost = Math.max(maxLost, q.lost); }
      b.J8.set(q.j, v * 4); b.W8.set(q.w, v * 4);
    }
  }
  console.log(`[samurai]   weights folded: ${multiOver4} verts >4 clean influences (max dropped ${(maxLost * 100).toFixed(3)}%), redirected ${headBleedCleaned} torso-head bleed, pruned ${crossLegCleaned} outer-leg cross-bleed`);

  // ---- Eyes (top_mat emissive-lit verts in the head, near the face front) ----
  let eyesCenter;
  {
    const headY = bonePos[J.head][1];
    const lit = [];
    for (let v = 0; v < top.nV; v++) {
      const p = pt(top, v);
      if (p[1] > headY && Math.abs(p[0]) < 0.12 && p[2] > bonePos[J.head][2] && lum(S.tEmi, v) > 60) lit.push(p);
    }
    if (lit.length >= 4) {
      eyesCenter = scale3(lit.reduce((a, p) => add3(a, p), [0, 0, 0]), 1 / lit.length);
      console.log(`[samurai]   eyes: ${lit.length} emissive-lit face verts -> ${JSON.stringify(v3r(eyesCenter))}`);
    } else {
      eyesCenter = add3([0.025, 1.675, 0.0975], SHIFT);
      console.warn(`[samurai]   WARN eyes: only ${lit.length} lit verts, using audited landmark`);
    }
  }
  const orbIsl = wIslands.filter((i) => i.role === "orb");
  const orbArea = orbIsl.reduce((s, i) => s + i.area, 0);
  const hipOrbPos = orbArea > 0 ? scale3(orbIsl.reduce((a, i) => add3(a, scale3(i.centroid, i.area)), [0, 0, 0]), 1 / orbArea) : null;
  let headCrownY = -Infinity;
  for (let v = 0; v < top.nV; v++) headCrownY = Math.max(headCrownY, top.pos[v * 3 + 1]);

  // ---- Textures ----
  console.log(`[samurai] Optimizing textures via Pillow...`);
  const texJobs = [];
  const SLOT_KIND = { albedo: "albedo", mr: "mr", normal: "normal", emissive: "emissive" };
  const imgPlan = new Map();
  for (let m = 0; m < g.materials.length; m++) {
    const plan = TEX_PLAN[g.materials[m].name];
    if (!plan) throw new Error(`No texture plan for ${g.materials[m].name}`);
    for (const slot of Object.keys(SLOT_KIND)) {
      const ii = texIdxOf(m, slot);
      if (ii === undefined) continue;
      if (!plan[slot]) throw new Error(`No plan for ${g.materials[m].name}.${slot}`);
      const [maxSize, quality] = plan[slot];
      const kind = g.materials[m].name === "weapon_mat" && slot === "albedo" ? "rgba_png" : SLOT_KIND[slot];
      const id = `${g.materials[m].name.replace(/_mat$/, "")}_${slot}`;
      imgPlan.set(ii, id);
      texJobs.push({ id, kind, maxSize, quality, ...imgRange(ii) });
    }
  }
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "samurai-tex-"));
  const texRes = runPythonHelper({ action: "optimize", outDir: tmpDir, jobs: texJobs });
  const texById = Object.fromEntries(texRes.map((r) => [r.id, r]));
  let texBytes = 0;
  for (const r of texRes) {
    texBytes += r.bytes;
    console.log(`[samurai]   ${r.id.padEnd(18)} ${r.origFormat}/${r.origMode} ${r.origWidth}px ${(r.origBytes / 1e6).toFixed(2)}MB -> ${r.mimeType} ${r.width}px ${(r.bytes / 1024).toFixed(1)}KB${r.alpha ? ` alphaCut ${r.alpha.srcCut.toFixed(3)}->${r.alpha.outCut.toFixed(3)} mid ${r.alpha.srcMid.toFixed(3)}->${r.alpha.outMid.toFixed(3)}` : ""}`);
  }
  console.log(`[samurai]   textures total ${(texBytes / 1e6).toFixed(3)} MB`);

  // ---- Build output glTF ----
  const bb = new BinBuilder();
  const out = {
    asset: { version: "2.0", generator: "optimize_shadowflame_samurai.mjs", copyright: "Shadowflame Samurai by dark_igorek (Sketchfab), CC-BY-4.0" },
    extensionsUsed: ["KHR_materials_emissive_strength", "KHR_mesh_quantization"],
    scene: 0, scenes: [{ name: "ShadowflameSamurai", nodes: [0] }],
    nodes: [], meshes: [], materials: [], textures: [], images: [], samplers: [{ magFilter: 9729, minFilter: 9987, wrapS: 10497, wrapT: 10497 }],
    skins: [], accessors: null, bufferViews: null, buffers: null,
  };

  // images & textures (shared by material slot id)
  const texIndexById = {};
  for (const job of texJobs) {
    const r = texById[job.id];
    const data = fs.readFileSync(r.outPath);
    const bv = bb.addView(data);
    out.images.push({ name: job.id, mimeType: r.mimeType, bufferView: bv });
    out.textures.push({ sampler: 0, source: out.images.length - 1, name: job.id });
    texIndexById[job.id] = out.textures.length - 1;
  }
  const texRef = (matName, slot) => texIndexById[`${matName.replace(/_mat$/, "")}_${slot}`];

  // materials
  const matIndex = {};
  const addMat = (m) => { out.materials.push(m); matIndex[m.name] = out.materials.length - 1; };
  for (const sm of g.materials) {
    if (sm.name === "weapon_mat") continue;
    const m = {
      name: sm.name, doubleSided: true, alphaMode: "OPAQUE",
      pbrMetallicRoughness: { baseColorTexture: { index: texRef(sm.name, "albedo") }, metallicRoughnessTexture: { index: texRef(sm.name, "mr") }, metallicFactor: 1.0, roughnessFactor: 1.0 },
      normalTexture: { index: texRef(sm.name, "normal") },
    };
    if (sm.emissiveTexture) {
      m.emissiveTexture = { index: texRef(sm.name, "emissive") };
      m.emissiveFactor = sm.emissiveFactor || [1, 1, 1];
      if (sm.extensions?.KHR_materials_emissive_strength) m.extensions = { KHR_materials_emissive_strength: { emissiveStrength: r6(sm.extensions.KHR_materials_emissive_strength.emissiveStrength) } };
    }
    addMat(m);
  }
  const wsm = g.materials[wMat];
  const wStrength = r6(wsm.extensions?.KHR_materials_emissive_strength?.emissiveStrength ?? 1);
  const wBase = () => ({ baseColorTexture: { index: texRef("weapon_mat", "albedo") }, metallicRoughnessTexture: { index: texRef("weapon_mat", "mr") }, metallicFactor: 1.0, roughnessFactor: 1.0 });
  const wEmissive = () => ({ emissiveTexture: { index: texRef("weapon_mat", "emissive") }, emissiveFactor: wsm.emissiveFactor || [1, 1, 1], extensions: { KHR_materials_emissive_strength: { emissiveStrength: wStrength } } });
  addMat({ name: "weapon_solid_mat", doubleSided: true, alphaMode: "OPAQUE", pbrMetallicRoughness: wBase(), normalTexture: { index: texRef("weapon_mat", "normal") } });
  addMat({ name: "weapon_fringe_mat", doubleSided: true, alphaMode: "MASK", alphaCutoff: 0.5, pbrMetallicRoughness: wBase(), normalTexture: { index: texRef("weapon_mat", "normal") }, ...(fringeEmissive ? wEmissive() : {}) });
  addMat({ name: "weapon_orb_mat", doubleSided: true, alphaMode: "BLEND", pbrMetallicRoughness: wBase(), normalTexture: { index: texRef("weapon_mat", "normal") }, ...wEmissive() });

  // primitive builder
  const stats = { tris: 0, verts: 0, prims: [] };
  function emitPrimitive(b, triList, matName, label) {
    const remap = new Int32Array(b.nV).fill(-1);
    const verts = [];
    for (const t of triList) for (let k = 0; k < 3; k++) {
      const v = b.idx[t * 3 + k];
      if (remap[v] < 0) { remap[v] = verts.length; verts.push(v); }
    }
    const n = verts.length;
    if (n > 65535) throw new Error(`${label}: ${n} verts exceed UINT16`);
    const pos = Buffer.alloc(n * 12), nrm = Buffer.alloc(n * 8), tan = Buffer.alloc(n * 4), j8 = Buffer.alloc(n * 4), w8 = Buffer.alloc(n * 4);
    let uvMin = Infinity, uvMax = -Infinity;
    for (const v of verts) { uvMin = Math.min(uvMin, b.uv[v * 2], b.uv[v * 2 + 1]); uvMax = Math.max(uvMax, b.uv[v * 2], b.uv[v * 2 + 1]); }
    const uvQuant = uvMin >= 0 && uvMax <= 1;
    const uvb = Buffer.alloc(n * (uvQuant ? 4 : 8));
    const pmin = [Infinity, Infinity, Infinity], pmax = [-Infinity, -Infinity, -Infinity];
    const qs = (x) => Math.max(-32767, Math.min(32767, Math.round(x * 32767)));
    const qb = (x) => Math.max(-127, Math.min(127, Math.round(x * 127)));
    verts.forEach((v, i) => {
      for (let c = 0; c < 3; c++) {
        const p = Math.fround(b.pos[v * 3 + c]);
        pos.writeFloatLE(p, i * 12 + c * 4);
        pmin[c] = Math.min(pmin[c], p); pmax[c] = Math.max(pmax[c], p);
        nrm.writeInt16LE(qs(b.nrm[v * 3 + c]), i * 8 + c * 2);
      }
      const tv = b.tan ? [b.tan[v * 4], b.tan[v * 4 + 1], b.tan[v * 4 + 2], b.tan[v * 4 + 3]] : [1, 0, 0, 1];
      for (let c = 0; c < 4; c++) tan.writeInt8(qb(tv[c]), i * 4 + c);
      if (uvQuant) { uvb.writeUInt16LE(Math.round(b.uv[v * 2] * 65535), i * 4); uvb.writeUInt16LE(Math.round(b.uv[v * 2 + 1] * 65535), i * 4 + 2); }
      else { uvb.writeFloatLE(b.uv[v * 2], i * 8); uvb.writeFloatLE(b.uv[v * 2 + 1], i * 8 + 4); }
      for (let c = 0; c < 4; c++) { j8[i * 4 + c] = b.J8[v * 4 + c]; w8[i * 4 + c] = b.W8[v * 4 + c]; }
    });
    const idx = Buffer.alloc(triList.length * 6);
    let o = 0;
    for (const t of triList) for (let k = 0; k < 3; k++) { idx.writeUInt16LE(remap[b.idx[t * 3 + k]], o); o += 2; }
    const A = (view, acc) => bb.addAccessor({ bufferView: view, byteOffset: 0, count: n, ...acc });
    const attributes = {
      POSITION: A(bb.addView(pos, { target: TARGET_ARRAY_BUFFER }), { componentType: COMP_FLOAT, type: "VEC3", min: pmin, max: pmax }),
      NORMAL: A(bb.addView(nrm, { target: TARGET_ARRAY_BUFFER, byteStride: 8 }), { componentType: COMP_SHORT, normalized: true, type: "VEC3" }),
      TANGENT: A(bb.addView(tan, { target: TARGET_ARRAY_BUFFER }), { componentType: COMP_BYTE, normalized: true, type: "VEC4" }),
      TEXCOORD_0: A(bb.addView(uvb, { target: TARGET_ARRAY_BUFFER }), uvQuant ? { componentType: COMP_USHORT, normalized: true, type: "VEC2" } : { componentType: COMP_FLOAT, type: "VEC2" }),
      JOINTS_0: A(bb.addView(j8, { target: TARGET_ARRAY_BUFFER }), { componentType: COMP_UBYTE, type: "VEC4" }),
      WEIGHTS_0: A(bb.addView(w8, { target: TARGET_ARRAY_BUFFER }), { componentType: COMP_UBYTE, normalized: true, type: "VEC4" }),
    };
    const indices = bb.addAccessor({ bufferView: bb.addView(idx, { target: TARGET_ELEMENT_ARRAY_BUFFER }), byteOffset: 0, count: triList.length * 3, componentType: COMP_USHORT, type: "SCALAR" });
    stats.tris += triList.length; stats.verts += n;
    stats.prims.push({ label, material: matName, verts: n, tris: triList.length, uvQuantized: uvQuant });
    return { attributes, indices, material: matIndex[matName] };
  }

  const allTris = (b) => Array.from({ length: b.idx.length / 3 }, (_, i) => i);
  const meshOut = [];
  for (let mi = 0; mi < 5; mi++) {
    const b = baked[mi];
    meshOut.push({ name: OUT_MESH_NAMES[mi], primitives: [emitPrimitive(b, allTris(b), b.srcMatName, OUT_MESH_NAMES[mi])] });
  }
  {
    const roleTris = { solid: [], fringe: [], orb: [] };
    for (let t = 0; t < nWT; t++) roleTris[wIslands[wTriIsl[t]].role].push(t);
    const prims = [];
    for (const [role, mat] of [["solid", "weapon_solid_mat"], ["fringe", "weapon_fringe_mat"], ["orb", "weapon_orb_mat"]]) {
      if (roleTris[role].length) prims.push(emitPrimitive(weapon, roleTris[role], mat, `Samurai_weapon_mat_0/${role}`));
    }
    meshOut.push({ name: OUT_MESH_NAMES[5], primitives: prims });
  }
  meshOut.push({ name: OUT_MESH_NAMES[6], primitives: [emitPrimitive(katana, allTris(katana), "weapon_solid_mat", OUT_MESH_NAMES[6])] });
  out.meshes = meshOut;

  // skeleton nodes: node 0 = scene root, nodes 1..26 = bones, then mesh nodes
  const boneNode = (i) => 1 + i;
  out.nodes.push({ name: "ShadowflameSamurai", children: [boneNode(0)] });
  SKELETON.forEach((bn, i) => {
    const pp = bn.parent < 0 ? [0, 0, 0] : bonePos[bn.parent];
    const node = { name: bn.name, translation: sub3(bonePos[i], pp).map((x) => Math.fround(x)), rotation: [0, 0, 0, 1] };
    const kids = SKELETON.map((c, ci) => (c.parent === i ? boneNode(ci) : -1)).filter((x) => x >= 0);
    if (kids.length) node.children = kids;
    out.nodes.push(node);
  });
  // IBMs computed from the float32 world positions the loader will reconstruct
  const restWorld = []; // accumulate float32 translations like a runtime would
  SKELETON.forEach((bn, i) => {
    const tr = out.nodes[boneNode(i)].translation;
    restWorld[i] = bn.parent < 0 ? tr.slice() : add3(restWorld[bn.parent], tr);
  });
  const ibmBuf = Buffer.alloc(SKELETON.length * 64);
  SKELETON.forEach((_, i) => {
    const m = mat4Translation(scale3(restWorld[i], -1));
    for (let e = 0; e < 16; e++) ibmBuf.writeFloatLE(m[e], i * 64 + e * 4);
  });
  const ibmAcc = bb.addAccessor({ bufferView: bb.addView(ibmBuf), byteOffset: 0, count: SKELETON.length, componentType: COMP_FLOAT, type: "MAT4" });
  out.skins.push({ name: "ShadowflameSamuraiSkin", joints: SKELETON.map((_, i) => boneNode(i)), inverseBindMatrices: ibmAcc, skeleton: boneNode(0) });
  meshOut.forEach((m, i) => {
    out.nodes.push({ name: m.name, mesh: i, skin: 0 });
    out.nodes[0].children.push(out.nodes.length - 1);
  });

  const bin = bb.concat();
  out.accessors = bb.accessors; out.bufferViews = bb.bufferViews; out.buffers = [{ byteLength: bin.length }];
  fs.mkdirSync(OUT_DIR, { recursive: true });
  const totalBytes = writeGlb(OUT_GLB, out, bin);
  fs.rmSync(tmpDir, { recursive: true, force: true });
  console.log(`[samurai] Wrote ${path.relative(ROOT_DIR, OUT_GLB)}: ${totalBytes} B (${(totalBytes / 1e6).toFixed(3)} MB; geometry+skin ${((bin.length - texBytes) / 1e6).toFixed(3)} MB, textures ${(texBytes / 1e6).toFixed(3)} MB)`);

  // ---- Verification ----
  const ver = verifyGeneratedGlb(OUT_GLB, { katanaPommel, katanaTip, katanaGrip, bonePos });

  // ---- Manifest ----
  const fb = ver.bounds;
  const manifest = {
    version: 1,
    generatedAt: new Date().toISOString(),
    file: "shadowflame_samurai.glb",
    source: "shadowflame_samurai.glb",
    credit: "Shadowflame Samurai by dark_igorek (Sketchfab), CC-BY-4.0",
    coordinateSystem: { up: "+Y", forward: "+Z", left: "+X", right: "-X", units: "meters", pivot: "feet_midpoint_ground", pivotShiftApplied: v3r(SHIFT) },
    bytes: totalBytes,
    tris: stats.tris,
    verts: stats.verts,
    meshes: meshOut.map((m) => {
      const ps = stats.prims.filter((x) => x.label === m.name || x.label.startsWith(m.name + "/"));
      return { name: m.name, primitives: ps.map((s) => ({ material: s.material, verts: s.verts, tris: s.tris })) };
    }),
    joints: SKELETON.length,
    bounds: { min: v3r(fb.min), max: v3r(fb.max) },
    height: r4(fb.max[1] - fb.min[1]),
    headCrownY: r4(headCrownY),
    eyesCenterPos: v3r(eyesCenter),
    hipOrbPos: hipOrbPos ? v3r(hipOrbPos) : null,
    katanaGripPos: v3r(katanaGrip),
    katanaTsubaPos: v3r(katanaTsuba),
    katanaTipPos: v3r(katanaTip),
    katanaPommelPos: v3r(katanaPommel),
    katanaBladeDir: v3r(bladeDir),
    katanaLength: r4(katanaLength),
    jointNames: SKELETON.map((b) => b.name),
    jointParents: SKELETON.map((b) => b.parent),
    bonePositions: Object.fromEntries(SKELETON.map((b, i) => [b.name, v3r(restWorld[i])])),
    emissiveMaterialNames: out.materials.filter((m) => m.emissiveTexture).map((m) => m.name),
    materialNames: out.materials.map((m) => m.name),
    materials: out.materials.map((m) => ({ name: m.name, alphaMode: m.alphaMode, alphaCutoff: m.alphaCutoff, doubleSided: m.doubleSided, emissiveStrength: m.extensions?.KHR_materials_emissive_strength?.emissiveStrength ?? null })),
    textures: texRes.map((r) => ({ name: r.id, mimeType: r.mimeType, width: r.width, height: r.height, bytes: r.bytes })),
    weaponIslands: wIslands.map((isl, i) => ({ id: i, tris: isl.tris.length, role: isl.role, scabbard: Boolean(isl.isScabbard), centroid: v3r(isl.centroid) })),
    recommendedScale: 2.5,
    recommendedHeightMeters: 4.75,
    verification: ver.summary,
  };
  fs.writeFileSync(OUT_MANIFEST, JSON.stringify(manifest, null, 2) + "\n");
  console.log(`[samurai] Wrote ${path.relative(ROOT_DIR, OUT_MANIFEST)}`);

  const fails = ver.failures;
  if (totalBytes > HARD_MAX_BYTES) fails.push(`size ${totalBytes} > hard max ${HARD_MAX_BYTES}`);
  if (totalBytes > TARGET_BYTES) console.warn(`[samurai] WARN size ${totalBytes} > target ${TARGET_BYTES}`);
  console.log(`[samurai] Done in ${((Date.now() - t0) / 1000).toFixed(1)}s`);
  if (fails.length) {
    console.error(`[samurai] VERIFICATION FAILED:\n  - ${fails.join("\n  - ")}`);
    process.exit(1);
  }
  console.log(`[samurai] ALL VERIFICATION CHECKS PASSED`);
}

// ---------------------------------------------------------------------------
// Verification: structural + live CPU skinning kinematics on the OUTPUT GLB
// ---------------------------------------------------------------------------
function verifyGeneratedGlb(glbPath, lm) {
  console.log(`[verify] Re-reading ${path.relative(ROOT_DIR, glbPath)}...`);
  const fails = [];
  const check = (ok, msg) => { if (!ok) fails.push(msg); return ok; };
  const src = loadGlb(glbPath);
  const g = src.gltf;
  const summary = {};

  // NaN/Inf scan on every non-image accessor
  let nanCount = 0;
  g.accessors.forEach((acc, i) => { const d = readAccessor(src, i); for (const x of d) if (!Number.isFinite(x)) nanCount++; });
  check(nanCount === 0, `NaN/Inf count ${nanCount}`);
  summary.nanInf = nanCount;

  // Skeleton
  const skin = g.skins[0];
  const nJ = skin.joints.length;
  check(nJ === 26, `joint count ${nJ}`);
  const jointNode = skin.joints;
  const nodeToBone = new Map(jointNode.map((n, i) => [n, i]));
  const boneParent = new Array(nJ).fill(-1);
  jointNode.forEach((n, i) => (g.nodes[n].children || []).forEach((c) => { if (nodeToBone.has(c)) boneParent[nodeToBone.get(c)] = i; }));
  const boneT = jointNode.map((n) => g.nodes[n].translation || [0, 0, 0]);
  jointNode.forEach((n) => { const r = g.nodes[n].rotation || [0, 0, 0, 1]; check(r[0] === 0 && r[1] === 0 && r[2] === 0 && r[3] === 1, `bone ${g.nodes[n].name} rest rotation not identity`); check(!g.nodes[n].scale, `bone ${g.nodes[n].name} has scale`); });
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

  // Gather primitives
  const prims = [];
  let u16 = 0, totalPrims = 0, jointOOR = 0, wSumBad = 0, nBad = 0, tBad = 0, tOrthoBad = 0, maxNErr = 0, maxTErr = 0, tris = 0, verts = 0;
  g.meshes.forEach((mesh) => mesh.primitives.forEach((p, pi) => {
    totalPrims++;
    const ia = g.accessors[p.indices];
    if (ia.componentType === COMP_USHORT) u16++;
    const pos = readAccessor(src, p.attributes.POSITION);
    const nrm = readAccessor(src, p.attributes.NORMAL);
    const tan = readAccessor(src, p.attributes.TANGENT);
    const jr = readAccessor(src, p.attributes.JOINTS_0, { raw: true });
    const wr = readAccessor(src, p.attributes.WEIGHTS_0, { raw: true });
    const idx = readAccessor(src, p.indices);
    const n = pos.length / 3;
    for (const x of idx) if (x >= n) fails.push(`${mesh.name}: index out of range`);
    check(!p.attributes.TEXCOORD_1 && !p.attributes.TEXCOORD_2 && !p.attributes.TEXCOORD_3, `${mesh.name}: extra TEXCOORD present`);
    check(g.accessors[p.attributes.JOINTS_0].componentType === COMP_UBYTE, `${mesh.name}: JOINTS_0 not UBYTE`);
    const wa = g.accessors[p.attributes.WEIGHTS_0];
    check(wa.componentType === COMP_UBYTE && wa.normalized, `${mesh.name}: WEIGHTS_0 not normalized UBYTE`);
    for (let v = 0; v < n; v++) {
      let s = 0;
      for (let k = 0; k < 4; k++) { if (jr[v * 4 + k] > 25) jointOOR++; s += wr[v * 4 + k]; }
      if (s !== 255) wSumBad++;
      const nl = Math.hypot(nrm[v * 3], nrm[v * 3 + 1], nrm[v * 3 + 2]);
      const tl = Math.hypot(tan[v * 4], tan[v * 4 + 1], tan[v * 4 + 2]);
      maxNErr = Math.max(maxNErr, Math.abs(nl - 1)); maxTErr = Math.max(maxTErr, Math.abs(tl - 1));
      if (Math.abs(nl - 1) > 2e-3) nBad++;
      if (Math.abs(tl - 1) > 2.5e-2 || Math.abs(Math.abs(tan[v * 4 + 3]) - 1) > 1e-6) tBad++;
      if (Math.abs((nrm[v * 3] * tan[v * 4] + nrm[v * 3 + 1] * tan[v * 4 + 1] + nrm[v * 3 + 2] * tan[v * 4 + 2]) / (nl * tl)) > 0.03) tOrthoBad++;
    }
    tris += idx.length / 3; verts += n;
    prims.push({ mesh: mesh.name, material: g.materials[p.material].name, pos, jr, wr, n });
  }));
  check(u16 === totalPrims, `UINT16 indices ${u16}/${totalPrims}`);
  check(jointOOR === 0, `JOINTS_0 out of range: ${jointOOR}`);
  check(wSumBad === 0, `WEIGHTS_0 byte sums != 255: ${wSumBad}`);
  check(nBad === 0, `non-unit normals: ${nBad}`);
  check(tBad === 0, `non-unit tangents: ${tBad}`);
  check(tOrthoBad === 0, `tangents not orthogonal to normals: ${tOrthoBad}`);
  Object.assign(summary, { primitives: totalPrims, uint16Primitives: u16, tris, verts, jointOutOfRange: jointOOR, weightSumNot255: wSumBad, maxNormalLenErr: r6(maxNErr), maxTangentLenErr: r6(maxTErr), tangentOrthoBad: tOrthoBad });
  console.log(`[verify] structure: ${totalPrims} prims, ${tris} tris, ${verts} verts, UINT16 ${u16}/${totalPrims}, NaN/Inf ${nanCount}, jointsOOR ${jointOOR}, wSum!=255 ${wSumBad}, |n|-1 max ${maxNErr.toExponential(2)}, |t|-1 max ${maxTErr.toExponential(2)}, t.n bad ${tOrthoBad}`);

  // Image decode
  const imgRep = runPythonHelper({ action: "verify", path: glbPath });
  const decoded = imgRep.filter((r) => r.width > 0 && r.height > 0).length;
  check(decoded === g.images.length, `image decode ${decoded}/${g.images.length}`);
  const rgba = imgRep.find((r) => r.mimeType === "image/png");
  summary.imagesDecoded = `${decoded}/${g.images.length}`;
  summary.weaponAlphaExtrema = rgba ? rgba.alphaExtrema : null;
  console.log(`[verify] Pillow decode ${decoded}/${g.images.length} PASS; weapon RGBA alpha extrema ${JSON.stringify(summary.weaponAlphaExtrema)}`);

  // CPU skinning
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

  // 1) bind pose
  const rest = skinAll({});
  let maxBindErr = 0, minY = Infinity, maxY = -Infinity;
  const bmin = [Infinity, Infinity, Infinity], bmax = [-Infinity, -Infinity, -Infinity];
  prims.forEach((p, pi) => { for (let i = 0; i < p.n * 3; i++) maxBindErr = Math.max(maxBindErr, Math.abs(rest[pi][i] - p.pos[i])); for (let v = 0; v < p.n; v++) for (let c = 0; c < 3; c++) { bmin[c] = Math.min(bmin[c], rest[pi][v * 3 + c]); bmax[c] = Math.max(bmax[c], rest[pi][v * 3 + c]); } });
  minY = bmin[1]; maxY = bmax[1];
  const height = maxY - minY;
  check(maxBindErr < 1e-5, `maxBindErr ${maxBindErr}`);
  check(Math.abs(minY) < 5e-5, `bind minY ${minY}`);
  check(height > 1.8 && height < 2.0, `height ${height}`);
  summary.bind = { maxBindErr: maxBindErr, minY: r6(minY), height: r4(height) };
  console.log(`[verify] bind: maxBindErr ${maxBindErr.toExponential(2)}, minY ${minY.toFixed(4)}, height ${height.toFixed(4)}m`);

  const katPrim = prims.findIndex((p) => p.mesh === "katana_weapon_mat_0");
  const nearestVert = (p, target, src = p.pos) => { let best = -1, bd = Infinity; for (let v = 0; v < p.n; v++) { const d = Math.hypot(src[v * 3] - target[0], src[v * 3 + 1] - target[1], src[v * 3 + 2] - target[2]); if (d < bd) { bd = d; best = v; } } return best; };
  const kp = prims[katPrim];
  const vTip = nearestVert(kp, lm.katanaTip), vPom = nearestVert(kp, lm.katanaPommel);
  const P = (arr, v) => [arr[v * 3], arr[v * 3 + 1], arr[v * 3 + 2]];
  const disp = (a, b, v) => Math.hypot(a[v * 3] - b[v * 3], a[v * 3 + 1] - b[v * 3 + 1], a[v * 3 + 2] - b[v * 3 + 2]);

  // 2) right-arm sword slash
  {
    const rot = { upperarm_R: quatAxisAngle([1, 0, 0], -75), forearm_R: quatAxisAngle([1, 0, 0], -35), katana: quatAxisAngle([1, 0, 0], -20) };
    const posed = skinAll(rot);
    const wm = poseWorlds(rot);
    const kpP = posed[katPrim];
    const restLen = dist3(P(kp.pos, vTip), P(kp.pos, vPom));
    const posedLen = dist3(P(kpP, vTip), P(kpP, vPom));
    // full rigidity: all katana vertex distances to the pommel vertex preserved
    let rigidErr = 0;
    for (let v = 0; v < kp.n; v++) rigidErr = Math.max(rigidErr, Math.abs(dist3(P(kp.pos, v), P(kp.pos, vPom)) - dist3(P(kpP, v), P(kpP, vPom))));
    const leftArm = new Set([B.clavicle_L, B.upperarm_L, B.forearm_L, B.hand_L]);
    let leftArmLeak = 0;
    prims.forEach((p, pi) => { for (let v = 0; v < p.n; v++) if (leftArm.has(dominant(p, v))) leftArmLeak = Math.max(leftArmLeak, disp(posed[pi], rest[pi], v)); });
    // grip in hand_R local frame, rest vs posed
    const gripRestLocal = sub3(lm.katanaGrip, lm.bonePos[B.hand_R]);
    const sk = skinMatrices(wm);
    const gripPosed = xformPoint(sk[B.katana], ...lm.katanaGrip);
    const gripLocalPosed = xformPoint(mat4Invert(wm[B.hand_R]), ...gripPosed);
    const gripDelta = dist3(gripLocalPosed, gripRestLocal);
    const tipMove = disp(kpP, kp.pos, vTip);
    check(Math.abs(posedLen - restLen) < 1e-6, `katanaLenErr ${posedLen - restLen}`);
    check(rigidErr < 1e-5, `katana rigidity err ${rigidErr}`);
    check(leftArmLeak < 1e-6, `leftArmLeak ${leftArmLeak}`);
    check(gripDelta < 0.001, `katanaGripHandDelta ${gripDelta}`);
    check(tipMove > 0.3, `katana tip barely moved ${tipMove}`);
    summary.swordSlash = { katanaLenErr: r6(Math.abs(posedLen - restLen)), katanaRigidMaxErr: rigidErr, leftArmLeak, katanaGripHandDelta: gripDelta, katanaTipTravel: r4(tipMove), katanaTipPosed: v3r(P(kpP, vTip)) };
    console.log(`[verify] sword slash: katanaLenErr ${Math.abs(posedLen - restLen).toFixed(6)}m, rigidMaxErr ${rigidErr.toExponential(2)}, leftArmLeak ${leftArmLeak.toExponential(2)}, gripHandDelta ${gripDelta.toExponential(2)}m, tip travel ${tipMove.toFixed(3)}m -> ${JSON.stringify(v3r(P(kpP, vTip)))}`);
  }

  // 3) left high-knee stride
  {
    const rot = { thigh_L: quatAxisAngle([1, 0, 0], -45), calf_L: quatAxisAngle([1, 0, 0], 60) };
    const posed = skinAll(rot);
    const rightLeg = new Set([B.thigh_R, B.calf_R, B.foot_R]);
    const rightLower = new Set([B.calf_R, B.foot_R]);
    let lMinRest = Infinity, lMinPosed = Infinity, rMinRest = Infinity, rMinPosed = Infinity;
    let rightLowerLeak = 0, rightOuterLeak = 0;
    prims.forEach((p, pi) => { for (let v = 0; v < p.n; v++) {
      const d = dominant(p, v);
      if (d === B.foot_L) { lMinRest = Math.min(lMinRest, rest[pi][v * 3 + 1]); lMinPosed = Math.min(lMinPosed, posed[pi][v * 3 + 1]); }
      if (d === B.foot_R) { rMinRest = Math.min(rMinRest, rest[pi][v * 3 + 1]); rMinPosed = Math.min(rMinPosed, posed[pi][v * 3 + 1]); }
      if (rightLower.has(d)) rightLowerLeak = Math.max(rightLowerLeak, disp(posed[pi], rest[pi], v));
      if (rightLeg.has(d) && rest[pi][v * 3] < -0.10) rightOuterLeak = Math.max(rightOuterLeak, disp(posed[pi], rest[pi], v));
    } });
    const lift = lMinPosed - lMinRest;
    const rSoleDelta = Math.abs(rMinPosed - rMinRest);
    check(lift > 0.10, `left sole lift ${lift}`);
    check(rSoleDelta === 0, `right sole moved ${rSoleDelta}`);
    check(rightLowerLeak === 0, `rightLowerLeak ${rightLowerLeak}`);
    check(rightOuterLeak === 0, `rightOuterLeak ${rightOuterLeak}`);
    summary.leftStride = { leftSoleLift: r4(lift), rightSoleRestY: r6(rMinRest), rightSolePosedY: r6(rMinPosed), rightSoleDelta: rSoleDelta, rightLegLeak: Math.max(rightLowerLeak, rightOuterLeak) };
    console.log(`[verify] left stride: left sole lift ${lift.toFixed(4)}m, right sole Y ${rMinRest.toFixed(4)}->${rMinPosed.toFixed(4)}m (delta ${rSoleDelta}), rightLegLeak ${Math.max(rightLowerLeak, rightOuterLeak)}`);
  }

  // 4) head turn
  {
    const rot = { head: quatAxisAngle([0, 1, 0], 40) };
    const posed = skinAll(rot);
    const R = mat4FromTRS([0, 0, 0], rot.head);
    const hp = lm.bonePos[B.head];
    let rigidErr = 0, nRigid = 0, armorTorsoLeak = 0, headMoved = 0;
    const headSet = new Set([B.head]);
    prims.forEach((p, pi) => {
      const isHeadMesh = p.mesh === "Samurai_top_mat_0";
      for (let v = 0; v < p.n; v++) {
        const hw = weightOn(p, v, headSet);
        if (hw === 255) {
          const e = add3(hp, xformDir(R, ...sub3(P(p.pos, v), hp)));
          rigidErr = Math.max(rigidErr, dist3(e, P(posed[pi], v))); nRigid++;
          headMoved = Math.max(headMoved, disp(posed[pi], rest[pi], v));
        }
        // Every non-helmet mesh (armor cuirass/shoulders, undershirt, legs, details, weapon, katana)
        // plus non-helmet parts of top_mat (pauldrons/bracers/arms at y < 1.48; kabuto horns extend to |x|>0.14 above 1.48)
        // must have 0 head-turn leak.
        if (!isHeadMesh || p.pos[v * 3 + 1] < 1.48) {
          armorTorsoLeak = Math.max(armorTorsoLeak, disp(posed[pi], rest[pi], v));
        }
      }
    });
    check(rigidErr < 1e-5, `head rigid err ${rigidErr}`);
    check(armorTorsoLeak === 0, `torso/shoulder leak ${armorTorsoLeak}`);
    summary.headTurn = { headRigidVerts: nRigid, headRigidMaxErr: rigidErr, headMaxTravel: r4(headMoved), torsoShoulderLeak: armorTorsoLeak };
    console.log(`[verify] head turn: ${nRigid} rigid head verts, rigid err ${rigidErr.toExponential(2)}, head travel ${headMoved.toFixed(3)}m, torso/shoulder leak ${armorTorsoLeak}`);
  }

  // 5) scabbard stability
  {
    const rot = { scabbard: quatAxisAngle([1, 0, 0], 20) };
    const posed = skinAll(rot);
    const scabSet = new Set([B.scabbard]);
    let scabMoved = 0, otherLeak = 0, nScab = 0;
    prims.forEach((p, pi) => { for (let v = 0; v < p.n; v++) {
      const d = disp(posed[pi], rest[pi], v);
      if (weightOn(p, v, scabSet) > 0) { scabMoved = Math.max(scabMoved, d); nScab++; } else otherLeak = Math.max(otherLeak, d);
    } });
    // hip yaw: scabbard follows hip rigidly, relative to hip frame
    const rot2 = { hip: quatAxisAngle([0, 1, 0], 30) };
    const posed2 = skinAll(rot2);
    const R2 = mat4FromTRS([0, 0, 0], rot2.hip);
    const hp = lm.bonePos[B.hip];
    let followErr = 0;
    prims.forEach((p, pi) => { for (let v = 0; v < p.n; v++) if (weightOn(p, v, scabSet) === 255) {
      const e = add3(hp, xformDir(R2, ...sub3(P(p.pos, v), hp)));
      followErr = Math.max(followErr, dist3(e, P(posed2[pi], v)));
    } });
    check(nScab > 0 && scabMoved > 0.05, `scabbard did not move (${scabMoved})`);
    check(otherLeak === 0, `scabbard pose leak ${otherLeak}`);
    check(followErr < 1e-5, `scabbard hip-follow err ${followErr}`);
    summary.scabbard = { scabbardVerts: nScab, scabbardTravel: r4(scabMoved), bladeArmLeak: otherLeak, hipFollowErr: followErr };
    console.log(`[verify] scabbard: ${nScab} verts, travel ${scabMoved.toFixed(3)}m, blade/arm/body leak ${otherLeak}, hip-follow err ${followErr.toExponential(2)}`);
  }

  return { failures: fails, summary, bounds: { min: bmin, max: bmax } };
}

main();
