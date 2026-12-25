#!/usr/bin/env node
/**
 * Forest Monster GLB Optimizer (Batch A)
 *
 * Sources (strictly READ-ONLY):
 *   1. models/black_dragon_with_idle_animation.glb (64.55 MB) -> models/monsters/black_dragon.glb  (<= 3.8 MB)
 *   2. models/the_monster.glb                      (64.84 MB) -> models/monsters/the_monster.glb   (<= 3.5 MB)
 *   3. models/monster.glb                          (20.78 MB) -> models/monsters/forest_mutant.glb (<= 2.2 MB)
 *
 * Manifest:
 *   models/monsters/manifest_a.json
 *
 * Pipeline per model:
 *   - Bake skinned rest pose (world[j] * IBM[j]) into clean meter space (+Y up, +Z forward, +X left, -X right).
 *   - Normalize stance pivot (minY = 0, XZ centered on body/stance) and uniform scale to target height.
 *   - Fold bloated source rigs (232 / 201 / 38 joints) into clean identity-rest semantic skeletons
 *     with standardized bone names, UBYTE JOINTS_0, normalized UBYTE WEIGHTS_0 (sum === 255).
 *   - Strip unused TEXCOORD_1..n, helper ground planes, bloated animations, and non-core material extensions.
 *   - Decimate high-poly the_monster meshes cleanly via meshoptimizer (MeshoptSimplifier.simplifyWithAttributes).
 *   - Resize & compress textures natively via sharp (JPEG q84-85 for opaque maps, 4:4:4 for normals, PNG for alpha).
 *   - Verify every output GLB: structural + sharp decode + CPU skinning kinematics + vendored Three.js r170
 *     GLTFLoader parse + SkeletonUtils-style deep clone & skeleton rebind check.
 */

import fs from "node:fs";
import path from "node:path";
import { registerHooks } from "node:module";
import { fileURLToPath, pathToFileURL } from "node:url";
import sharp from "sharp";
import { MeshoptSimplifier } from "meshoptimizer";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, "..");
const SRC_DIR = path.join(ROOT_DIR, "models");
const OUT_DIR = path.join(ROOT_DIR, "models", "monsters");
const OUT_MANIFEST = path.join(OUT_DIR, "manifest_a.json");

// ---------------------------------------------------------------------------
// glTF 2.0 Binary Constants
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
const COMP_BYTE_SIZE = {
  [COMP_BYTE]: 1,
  [COMP_UBYTE]: 1,
  [COMP_SHORT]: 2,
  [COMP_USHORT]: 2,
  [COMP_UINT]: 4,
  [COMP_FLOAT]: 4,
};

// ---------------------------------------------------------------------------
// Math & Utility Helpers (Float64)
// ---------------------------------------------------------------------------
const r4 = (v) => Math.round(v * 10000) / 10000;
const r6 = (v) => Math.round(v * 1e6) / 1e6;
const v3r = (v, f = r4) => [f(v[0]), f(v[1]), f(v[2])];
const sub3 = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const add3 = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const scale3 = (a, s) => [a[0] * s, a[1] * s, a[2] * s];
const len3 = (a) => Math.hypot(a[0], a[1], a[2]);
const norm3 = (a) => {
  const l = len3(a);
  return l > 1e-12 ? [a[0] / l, a[1] / l, a[2] / l] : [0, 1, 0];
};
const dist3 = (a, b) => len3(sub3(a, b));

function mat4Mul(a, b) {
  const o = new Float64Array(16);
  for (let c = 0; c < 4; c++) {
    for (let r = 0; r < 4; r++) {
      let s = 0;
      for (let k = 0; k < 4; k++) s += a[k * 4 + r] * b[c * 4 + k];
      o[c * 4 + r] = s;
    }
  }
  return o;
}

function mat4FromTRS(t = [0, 0, 0], q = [0, 0, 0, 1], s = [1, 1, 1]) {
  const [x, y, z, w] = q;
  const xx = x * x, yy = y * y, zz = z * z;
  const xy = x * y, xz = x * z, yz = y * z;
  const wx = w * x, wy = w * y, wz = w * z;
  const m = new Float64Array(16);
  m[0] = (1 - 2 * (yy + zz)) * s[0];
  m[1] = 2 * (xy + wz) * s[0];
  m[2] = 2 * (xz - wy) * s[0];
  m[4] = 2 * (xy - wz) * s[1];
  m[5] = (1 - 2 * (xx + zz)) * s[1];
  m[6] = 2 * (yz + wx) * s[1];
  m[8] = 2 * (xz + wy) * s[2];
  m[9] = 2 * (yz - wx) * s[2];
  m[10] = (1 - 2 * (xx + yy)) * s[2];
  m[12] = t[0];
  m[13] = t[1];
  m[14] = t[2];
  m[15] = 1;
  return m;
}

function mat4Translation(t) {
  return mat4FromTRS(t);
}

function xformPoint(m, x, y, z) {
  return [
    m[0] * x + m[4] * y + m[8] * z + m[12],
    m[1] * x + m[5] * y + m[9] * z + m[13],
    m[2] * x + m[6] * y + m[10] * z + m[14],
  ];
}

function mat3InvTranspose(m) {
  const a = m[0], b = m[4], c = m[8];
  const d = m[1], e = m[5], f = m[9];
  const g = m[2], h = m[6], i = m[10];
  const det = a * (e * i - f * h) - b * (d * i - f * g) + c * (d * h - e * g);
  const id = Math.abs(det) > 1e-12 ? 1 / det : 1;
  return [
    (e * i - f * h) * id, -(d * i - f * g) * id, (d * h - e * g) * id,
    -(b * i - c * h) * id, (a * i - c * g) * id, -(a * h - b * g) * id,
    (b * f - c * e) * id, -(a * f - c * d) * id, (a * e - b * d) * id,
  ];
}

function quatAxisAngle(axis, deg) {
  const a = ((deg * Math.PI) / 180) * 0.5;
  const s = Math.sin(a);
  const n = norm3(axis);
  return [n[0] * s, n[1] * s, n[2] * s, Math.cos(a)];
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

// ---------------------------------------------------------------------------
// GLB Reader & Writer
// ---------------------------------------------------------------------------
function loadGlb(fullPath) {
  const buf = fs.readFileSync(fullPath);
  if (buf.readUInt32LE(0) !== GLB_MAGIC || buf.readUInt32LE(4) !== 2) {
    throw new Error(`Invalid GLB header: ${fullPath}`);
  }
  if (buf.readUInt32LE(8) !== buf.length) {
    throw new Error(`GLB length mismatch: ${fullPath}`);
  }
  const jsonLen = buf.readUInt32LE(12);
  if (buf.readUInt32LE(16) !== CHUNK_JSON) throw new Error(`Missing JSON chunk: ${fullPath}`);
  const gltf = JSON.parse(buf.subarray(20, 20 + jsonLen).toString("utf8"));
  const binHdr = 20 + jsonLen;
  const binLen = buf.readUInt32LE(binHdr);
  if (buf.readUInt32LE(binHdr + 4) !== CHUNK_BIN) throw new Error(`Missing BIN chunk: ${fullPath}`);
  const binOffsetInFile = binHdr + 8;
  return {
    fullPath,
    bytes: buf.length,
    gltf,
    bin: buf.subarray(binOffsetInFile, binOffsetInFile + binLen),
    binOffsetInFile,
    jsonLen,
  };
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

function getImageBuffer(src, imgIdx) {
  const img = src.gltf.images[imgIdx];
  const bv = src.gltf.bufferViews[img.bufferView];
  const off = bv.byteOffset || 0;
  return src.bin.subarray(off, off + bv.byteLength);
}

function computeNodeWorlds(gltf) {
  const n = gltf.nodes.length;
  const local = gltf.nodes.map((nd) =>
    nd.matrix ? Float64Array.from(nd.matrix) : mat4FromTRS(nd.translation, nd.rotation, nd.scale)
  );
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

class BinBuilder {
  constructor() {
    this.chunks = [];
    this.length = 0;
    this.bufferViews = [];
    this.accessors = [];
  }
  align(n = 4) {
    const pad = (n - (this.length % n)) % n;
    if (pad) {
      this.chunks.push(Buffer.alloc(pad));
      this.length += pad;
    }
  }
  addView(buf, extra = {}) {
    this.align(4);
    const bv = { buffer: 0, byteOffset: this.length, byteLength: buf.length, ...extra };
    this.chunks.push(buf);
    this.length += buf.length;
    this.bufferViews.push(bv);
    return this.bufferViews.length - 1;
  }
  addAccessor(acc) {
    this.accessors.push(acc);
    return this.accessors.length - 1;
  }
  concat() {
    this.align(4);
    return Buffer.concat(this.chunks, this.length);
  }
}

function writeGlb(outPath, gltf, bin) {
  let json = Buffer.from(JSON.stringify(gltf), "utf8");
  const jpad = (4 - (json.length % 4)) % 4;
  if (jpad) json = Buffer.concat([json, Buffer.alloc(jpad, 0x20)]);
  const bpad = (4 - (bin.length % 4)) % 4;
  if (bpad) bin = Buffer.concat([bin, Buffer.alloc(bpad)]);
  const total = 12 + 8 + json.length + 8 + bin.length;
  const hdr = Buffer.alloc(12);
  hdr.writeUInt32LE(GLB_MAGIC, 0);
  hdr.writeUInt32LE(2, 4);
  hdr.writeUInt32LE(total, 8);
  const jh = Buffer.alloc(8);
  jh.writeUInt32LE(json.length, 0);
  jh.writeUInt32LE(CHUNK_JSON, 4);
  const bh = Buffer.alloc(8);
  bh.writeUInt32LE(bin.length, 0);
  bh.writeUInt32LE(CHUNK_BIN, 4);
  fs.writeFileSync(outPath, Buffer.concat([hdr, jh, json, bh, bin]));
  return total;
}

// ---------------------------------------------------------------------------
// Bake skinned rest pose (world[j] * IBM[j])
// ---------------------------------------------------------------------------
function bakeSkinnedPrimitive(src, prim, skinMats) {
  const a = prim.attributes;
  const pos = readAccessor(src, a.POSITION);
  const nrm = a.NORMAL !== undefined ? readAccessor(src, a.NORMAL) : null;
  const uv = a.TEXCOORD_0 !== undefined ? readAccessor(src, a.TEXCOORD_0) : null;
  const idx = readAccessor(src, prim.indices);
  const jnt = readAccessor(src, a.JOINTS_0, { raw: true });
  const wts = readAccessor(src, a.WEIGHTS_0);
  const nV = pos.length / 3;

  const P = new Float64Array(nV * 3);
  const N = new Float64Array(nV * 3);
  const UV = new Float64Array(nV * 2);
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
    P[v * 3] = p[0];
    P[v * 3 + 1] = p[1];
    P[v * 3 + 2] = p[2];

    if (nrm) {
      const it = mat3InvTranspose(M);
      const nx = nrm[v * 3], ny = nrm[v * 3 + 1], nz = nrm[v * 3 + 2];
      const rn = norm3([
        it[0] * nx + it[1] * ny + it[2] * nz,
        it[3] * nx + it[4] * ny + it[5] * nz,
        it[6] * nx + it[7] * ny + it[8] * nz,
      ]);
      N[v * 3] = rn[0];
      N[v * 3 + 1] = rn[1];
      N[v * 3 + 2] = rn[2];
    } else {
      N[v * 3 + 1] = 1;
    }

    if (uv) {
      UV[v * 2] = Number.isFinite(uv[v * 2]) ? uv[v * 2] : 0;
      UV[v * 2 + 1] = Number.isFinite(uv[v * 2 + 1]) ? uv[v * 2 + 1] : 0;
    }
  }

  const I = new Uint32Array(idx.length);
  for (let i = 0; i < idx.length; i++) I[i] = idx[i];
  return { pos: P, nrm: N, uv: UV, idx: I, jnt, wts, nV };
}

function computeBounds(bakedList) {
  const mn = [Infinity, Infinity, Infinity];
  const mx = [-Infinity, -Infinity, -Infinity];
  for (const b of bakedList) {
    for (let i = 0; i < b.pos.length; i += 3) {
      for (let c = 0; c < 3; c++) {
        const val = b.pos[i + c];
        if (val < mn[c]) mn[c] = val;
        if (val > mx[c]) mx[c] = val;
      }
    }
  }
  return { min: mn, max: mx, size: [mx[0] - mn[0], mx[1] - mn[1], mx[2] - mn[2]] };
}

// ---------------------------------------------------------------------------
// Vertex Welding & Meshoptimizer Decimation
// ---------------------------------------------------------------------------
function weldPrimitive(b, creaseCos = 0.866) {
  const bucketToIndices = new Map();
  const pos = [];
  const nrmSum = [];
  const nrmUnit = [];
  const uv = [];
  const j8 = [];
  const w8 = [];
  const remap = new Uint32Array(b.nV);

  for (let v = 0; v < b.nV; v++) {
    const px = b.pos[v * 3], py = b.pos[v * 3 + 1], pz = b.pos[v * 3 + 2];
    const nx = b.nrm[v * 3], ny = b.nrm[v * 3 + 1], nz = b.nrm[v * 3 + 2];
    const u = b.uv[v * 2], tv = b.uv[v * 2 + 1];
    const j0 = b.J8[v * 4], j1 = b.J8[v * 4 + 1], j2 = b.J8[v * 4 + 2], j3 = b.J8[v * 4 + 3];
    const w0 = b.W8[v * 4], w1 = b.W8[v * 4 + 1], w2 = b.W8[v * 4 + 2], w3 = b.W8[v * 4 + 3];

    const key = `${Math.round(px * 1e4)},${Math.round(py * 1e4)},${Math.round(pz * 1e4)},${Math.round(u * 1e4)},${Math.round(tv * 1e4)},${j0},${j1},${j2},${j3},${w0},${w1},${w2},${w3}`;
    let list = bucketToIndices.get(key);
    let found = -1;
    if (list) {
      for (let i = 0; i < list.length; i++) {
        const idx = list[i];
        const dot = nrmUnit[idx * 3] * nx + nrmUnit[idx * 3 + 1] * ny + nrmUnit[idx * 3 + 2] * nz;
        if (dot >= creaseCos) {
          nrmSum[idx * 3] += nx;
          nrmSum[idx * 3 + 1] += ny;
          nrmSum[idx * 3 + 2] += nz;
          const sl = Math.hypot(nrmSum[idx * 3], nrmSum[idx * 3 + 1], nrmSum[idx * 3 + 2]) || 1;
          nrmUnit[idx * 3] = nrmSum[idx * 3] / sl;
          nrmUnit[idx * 3 + 1] = nrmSum[idx * 3 + 1] / sl;
          nrmUnit[idx * 3 + 2] = nrmSum[idx * 3 + 2] / sl;
          found = idx;
          break;
        }
      }
    } else {
      list = [];
      bucketToIndices.set(key, list);
    }
    if (found < 0) {
      found = pos.length / 3;
      list.push(found);
      pos.push(px, py, pz);
      nrmSum.push(nx, ny, nz);
      nrmUnit.push(nx, ny, nz);
      uv.push(u, tv);
      j8.push(j0, j1, j2, j3);
      w8.push(w0, w1, w2, w3);
    }
    remap[v] = found;
  }

  const indices = [];
  for (let t = 0; t < b.idx.length; t += 3) {
    const a = remap[b.idx[t]];
    const c = remap[b.idx[t + 1]];
    const d = remap[b.idx[t + 2]];
    if (a === c || c === d || a === d) continue;
    indices.push(a, c, d);
  }

  return compactPrimitive({
    name: b.name,
    materialName: b.materialName,
    pos: Float64Array.from(pos),
    nrm: Float64Array.from(nrmUnit),
    uv: Float64Array.from(uv),
    j8: Uint8Array.from(j8),
    w8: Uint8Array.from(w8),
    indices: Uint32Array.from(indices),
  });
}

function compactPrimitive(m) {
  const nV = m.pos.length / 3;
  const remap = new Int32Array(nV).fill(-1);
  let next = 0;
  const newIdx = new Uint32Array(m.indices.length);
  for (let i = 0; i < m.indices.length; i++) {
    const oldV = m.indices[i];
    let nv = remap[oldV];
    if (nv < 0) {
      nv = next++;
      remap[oldV] = nv;
    }
    newIdx[i] = nv;
  }
  const pos = new Float64Array(next * 3);
  const nrm = new Float64Array(next * 3);
  const uv = new Float64Array(next * 2);
  const j8 = new Uint8Array(next * 4);
  const w8 = new Uint8Array(next * 4);
  for (let oldV = 0; oldV < nV; oldV++) {
    const nv = remap[oldV];
    if (nv < 0) continue;
    pos[nv * 3] = m.pos[oldV * 3];
    pos[nv * 3 + 1] = m.pos[oldV * 3 + 1];
    pos[nv * 3 + 2] = m.pos[oldV * 3 + 2];
    nrm[nv * 3] = m.nrm[oldV * 3];
    nrm[nv * 3 + 1] = m.nrm[oldV * 3 + 1];
    nrm[nv * 3 + 2] = m.nrm[oldV * 3 + 2];
    uv[nv * 2] = m.uv[oldV * 2];
    uv[nv * 2 + 1] = m.uv[oldV * 2 + 1];
    for (let k = 0; k < 4; k++) {
      j8[nv * 4 + k] = m.j8[oldV * 4 + k];
      w8[nv * 4 + k] = m.w8[oldV * 4 + k];
    }
  }
  return {
    name: m.name,
    materialName: m.materialName,
    pos,
    nrm,
    uv,
    j8,
    w8,
    indices: newIdx,
    vertCount: next,
    triCount: newIdx.length / 3,
  };
}

function simplifyPrimitive(mesh, targetTris, { lockBorder = true, maxError = 0.08 } = {}) {
  const srcTris = mesh.triCount;
  if (srcTris <= targetTris) return { mesh, error: 0 };

  const nV = mesh.vertCount;
  const fPos = new Float32Array(nV * 3);
  for (let i = 0; i < nV * 3; i++) fPos[i] = mesh.pos[i];

  // Attribute buffer: [nx, ny, nz, u, v] (5 floats = 20 bytes stride)
  const fAttr = new Float32Array(nV * 5);
  for (let v = 0; v < nV; v++) {
    fAttr[v * 5] = mesh.nrm[v * 3];
    fAttr[v * 5 + 1] = mesh.nrm[v * 3 + 1];
    fAttr[v * 5 + 2] = mesh.nrm[v * 3 + 2];
    fAttr[v * 5 + 3] = mesh.uv[v * 2];
    fAttr[v * 5 + 4] = mesh.uv[v * 2 + 1];
  }
  const attrWeights = [0.45, 0.45, 0.45, 0.85, 0.85];
  const targetIdxCount = Math.max(12, Math.floor(targetTris) * 3);
  const flags = lockBorder ? ["LockBorder"] : [];

  let [newIndices, err] = MeshoptSimplifier.simplifyWithAttributes(
    mesh.indices,
    fPos,
    3,
    fAttr,
    5,
    attrWeights,
    null,
    targetIdxCount,
    maxError,
    flags
  );

  // If LockBorder prevented reaching target (e.g. heavily split UV islands), relax slightly without LockBorder
  if (newIndices.length / 3 > targetTris * 1.25) {
    const [relaxedIdx, relaxedErr] = MeshoptSimplifier.simplifyWithAttributes(
      mesh.indices,
      fPos,
      3,
      fAttr,
      5,
      attrWeights,
      null,
      targetIdxCount,
      Math.max(maxError, 0.14),
      []
    );
    newIndices = relaxedIdx;
    err = relaxedErr;
  }

  const out = compactPrimitive({ ...mesh, indices: newIndices });
  return { mesh: out, error: err };
}

// ---------------------------------------------------------------------------
// Texture Optimization via sharp
// ---------------------------------------------------------------------------
async function processTexture(rawBuf, { id, size, format, quality = 84, isNormal = false, toneLift = null }) {
  let pipe = sharp(rawBuf).resize(size, size, {
    fit: "fill",
    kernel: isNormal ? sharp.kernel.lanczos2 : sharp.kernel.lanczos3,
  });

  if (toneLift) {
    // Clean, deterministic, hue-preserving dark-chitin lift:
    // Lift luminance via smooth power curve while preserving color ratios and avoiding washed-out highlights.
    const { gamma = 0.52, gain = 1.15, bias = 10, sat = 1.12 } = toneLift;
    const { data, info } = await pipe
      .flatten({ background: { r: 0, g: 0, b: 0 } })
      .removeAlpha()
      .raw()
      .toBuffer({ resolveWithObject: true });

    const lut = new Uint8Array(256);
    for (let i = 0; i < 256; i++) {
      const v = Math.pow(i / 255, gamma) * 255 * gain + bias;
      lut[i] = Math.max(0, Math.min(255, Math.round(v)));
    }
    const out = Buffer.allocUnsafe(data.length);
    for (let i = 0; i < data.length; i += 3) {
      let r = lut[data[i]];
      let g = lut[data[i + 1]];
      let b = lut[data[i + 2]];
      if (sat !== 1.0) {
        const l = 0.2126 * r + 0.7152 * g + 0.0722 * b;
        r = Math.max(0, Math.min(255, Math.round(l + (r - l) * sat)));
        g = Math.max(0, Math.min(255, Math.round(l + (g - l) * sat)));
        b = Math.max(0, Math.min(255, Math.round(l + (b - l) * sat)));
      }
      out[i] = r;
      out[i + 1] = g;
      out[i + 2] = b;
    }
    pipe = sharp(out, { raw: { width: info.width, height: info.height, channels: 3 } });
  }

  let outBuf, mimeType;
  if (format === "png") {
    outBuf = await pipe.png({ compressionLevel: 9, palette: false }).toBuffer();
    mimeType = "image/png";
  } else {
    outBuf = await pipe
      .flatten({ background: { r: 0, g: 0, b: 0 } })
      .jpeg({
        quality,
        mozjpeg: true,
        chromaSubsampling: isNormal ? "4:4:4" : "4:2:0",
      })
      .toBuffer();
    mimeType = "image/jpeg";
  }
  const meta = await sharp(outBuf).metadata();
  const stats = await sharp(outBuf).stats();
  const meanLuma =
    stats.channels.length >= 3
      ? 0.2126 * stats.channels[0].mean + 0.7152 * stats.channels[1].mean + 0.0722 * stats.channels[2].mean
      : stats.channels[0].mean;
  return {
    id,
    data: outBuf,
    mimeType,
    width: meta.width,
    height: meta.height,
    bytes: outBuf.length,
    hasAlpha: Boolean(meta.hasAlpha),
    meanLuma: Math.round(meanLuma * 10) / 10,
  };
}

// ---------------------------------------------------------------------------
// Generic Clean Identity-Rest GLB Assembler
// ---------------------------------------------------------------------------
function buildCleanSkinnedGlb({
  sceneName,
  copyright,
  outPath,
  skeleton,
  bonePos,
  meshes,
  textures,
  materials,
}) {
  const bb = new BinBuilder();
  const out = {
    asset: {
      version: "2.0",
      generator: "optimize_forest_monsters_a.mjs",
      copyright,
    },
    scene: 0,
    scenes: [{ name: sceneName, nodes: [0] }],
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

  // Embed textures
  const texIdxById = {};
  let texBytes = 0;
  for (const t of textures) {
    const bv = bb.addView(t.data);
    out.images.push({ name: t.id, mimeType: t.mimeType, bufferView: bv });
    out.textures.push({ sampler: 0, source: out.images.length - 1, name: t.id });
    texIdxById[t.id] = out.textures.length - 1;
    texBytes += t.data.length;
  }

  // Materials (pure core glTF 2.0)
  const matIdxByName = {};
  for (const mSpec of materials) {
    const m = mSpec.build(texIdxById);
    out.materials.push(m);
    matIdxByName[m.name] = out.materials.length - 1;
  }

  // Meshes (UINT16 indices, UBYTE JOINTS_0, normalized UBYTE WEIGHTS_0, FLOAT32 POS/NRM/UV)
  let totalVerts = 0;
  let totalTris = 0;
  for (const mb of meshes) {
    const n = mb.vertCount;
    const nI = mb.indices.length;
    if (n > 65535) {
      throw new Error(`${sceneName}/${mb.name}: ${n} verts exceed UINT16 limit 65535`);
    }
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
        if (p < pmin[c]) pmin[c] = p;
        if (p > pmax[c]) pmax[c] = p;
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
        POSITION: A(bb.addView(posBuf, { target: TARGET_ARRAY_BUFFER }), {
          componentType: COMP_FLOAT,
          type: "VEC3",
          min: pmin,
          max: pmax,
        }),
        NORMAL: A(bb.addView(nrmBuf, { target: TARGET_ARRAY_BUFFER }), {
          componentType: COMP_FLOAT,
          type: "VEC3",
        }),
        TEXCOORD_0: A(bb.addView(uvBuf, { target: TARGET_ARRAY_BUFFER }), {
          componentType: COMP_FLOAT,
          type: "VEC2",
        }),
        JOINTS_0: A(bb.addView(jBuf, { target: TARGET_ARRAY_BUFFER }), {
          componentType: COMP_UBYTE,
          type: "VEC4",
        }),
        WEIGHTS_0: A(bb.addView(wBuf, { target: TARGET_ARRAY_BUFFER }), {
          componentType: COMP_UBYTE,
          normalized: true,
          type: "VEC4",
        }),
      },
      indices: bb.addAccessor({
        bufferView: bb.addView(idxBuf, { target: TARGET_ELEMENT_ARRAY_BUFFER }),
        byteOffset: 0,
        count: nI,
        componentType: COMP_USHORT,
        type: "SCALAR",
      }),
      material: matIdxByName[mb.materialName],
    };
    out.meshes.push({ name: mb.name, primitives: [prim] });
    totalVerts += n;
    totalTris += mb.triCount;
  }

  // Identity-rest skeleton hierarchy: node 0 = root container, 1..nJ = bones, nJ+1.. = skinned meshes
  const boneNode = (i) => 1 + i;
  out.nodes.push({ name: sceneName, children: [boneNode(0)] });
  skeleton.forEach((bn, i) => {
    const pp = bn.parent < 0 ? [0, 0, 0] : bonePos[bn.parent];
    const node = {
      name: bn.name,
      translation: sub3(bonePos[i], pp).map((x) => Math.fround(x)),
      rotation: [0, 0, 0, 1],
    };
    const kids = skeleton
      .map((c, ci) => (c.parent === i ? boneNode(ci) : -1))
      .filter((x) => x >= 0);
    if (kids.length) node.children = kids;
    out.nodes.push(node);
  });

  // Exact Float32-accumulated rest world positions & IBMs
  const restWorld = [];
  skeleton.forEach((bn, i) => {
    const tr = out.nodes[boneNode(i)].translation;
    restWorld[i] = bn.parent < 0 ? tr.slice() : add3(restWorld[bn.parent], tr);
  });
  const ibmBuf = Buffer.alloc(skeleton.length * 64);
  skeleton.forEach((_, i) => {
    const m = mat4Translation(scale3(restWorld[i], -1));
    for (let e = 0; e < 16; e++) ibmBuf.writeFloatLE(m[e], i * 64 + e * 4);
  });
  const ibmAcc = bb.addAccessor({
    bufferView: bb.addView(ibmBuf),
    byteOffset: 0,
    count: skeleton.length,
    componentType: COMP_FLOAT,
    type: "MAT4",
  });
  out.skins.push({
    name: `${sceneName}Skin`,
    joints: skeleton.map((_, i) => boneNode(i)),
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

  fs.mkdirSync(path.dirname(outPath), { recursive: true });
  const totalBytes = writeGlb(outPath, out, bin);

  return {
    totalBytes,
    texBytes,
    geoBytes: bin.length - texBytes,
    totalVerts,
    totalTris,
    restWorld,
    gltf: out,
  };
}

// ===========================================================================
// 1) BLACK DRAGON (models/black_dragon_with_idle_animation.glb -> black_dragon.glb)
// ===========================================================================
async function buildBlackDragon() {
  const srcPath = path.join(SRC_DIR, "black_dragon_with_idle_animation.glb");
  const outPath = path.join(OUT_DIR, "black_dragon.glb");
  console.log(`\n[black_dragon] Loading ${path.relative(ROOT_DIR, srcPath)}...`);
  const src = loadGlb(srcPath);
  const g = src.gltf;
  const { world: W, parent: nodeParent } = computeNodeWorlds(g);
  const skin = g.skins[0];
  const ibm = readAccessor(src, skin.inverseBindMatrices);
  const skinMats = skin.joints.map((ni, j) => mat4Mul(W[ni], ibm.subarray(j * 16, j * 16 + 16)));

  // Prune Plane_Material_0 (mesh 0), keep dragon meshes 1, 2, 3
  const keepMeshes = [
    { idx: 1, name: "Dragon_Eyes", materialName: "dragon_eyes_mat" },
    { idx: 2, name: "Dragon_Membrane", materialName: "dragon_membrane_mat" },
    { idx: 3, name: "Dragon_Body", materialName: "dragon_body_mat" },
  ];
  const baked = keepMeshes.map((km) => {
    const b = bakeSkinnedPrimitive(src, g.meshes[km.idx].primitives[0], skinMats);
    b.name = km.name;
    b.materialName = km.materialName;
    return b;
  });

  // Raw bounds & stance-centered normalization -> height = 4.20m, minY = 0, XZ centered on body/stance
  const rawBounds = computeBounds(baked);
  const jointWorldByName = {};
  skin.joints.forEach((ni) => {
    const w = W[ni];
    jointWorldByName[g.nodes[ni].name] = [w[12], w[13], w[14]];
  });

  // Body stance center: average of forehands + hindfeet XZ so rotation pivot sits right inside hitRadius
  const stancePts = [
    jointWorldByName["Hand_L_0133"],
    jointWorldByName["Hand_R_099"],
    jointWorldByName["back_food_L_082"],
    jointWorldByName["back_food_R_0116"],
  ];
  const centerX = stancePts.reduce((s, p) => s + p[0], 0) / stancePts.length;
  const centerZ = stancePts.reduce((s, p) => s + p[2], 0) / stancePts.length;
  const targetHeight = 4.2;
  const scale = targetHeight / rawBounds.size[1];
  const xform = (p) => [
    (p[0] - centerX) * scale,
    (p[1] - rawBounds.min[1]) * scale,
    (p[2] - centerZ) * scale,
  ];
  for (const b of baked) {
    for (let v = 0; v < b.nV; v++) {
      const p = xform([b.pos[v * 3], b.pos[v * 3 + 1], b.pos[v * 3 + 2]]);
      b.pos[v * 3] = p[0];
      b.pos[v * 3 + 1] = p[1];
      b.pos[v * 3 + 2] = p[2];
    }
  }
  console.log(
    `[black_dragon]   raw height=${rawBounds.size[1].toFixed(3)}m -> scale=${scale.toFixed(4)} -> target=${targetHeight}m, stanceCenter=[${centerX.toFixed(3)}, ${centerZ.toFixed(3)}]`
  );

  // Clean 29-bone semantic skeleton (includes all 22 required names + tail_4, wing_L/R_3, hand_L/R, foot_L/R)
  const SKELETON = [
    { name: "root",      parent: -1 }, // 0
    { name: "hips",      parent: 0 },  // 1
    { name: "spine",     parent: 1 },  // 2
    { name: "chest",     parent: 2 },  // 3
    { name: "neck",      parent: 3 },  // 4
    { name: "head",      parent: 4 },  // 5
    { name: "jaw",       parent: 5 },  // 6
    { name: "tail_1",    parent: 1 },  // 7
    { name: "tail_2",    parent: 7 },  // 8
    { name: "tail_3",    parent: 8 },  // 9
    { name: "tail_4",    parent: 9 },  // 10
    { name: "wing_L_1",  parent: 3 },  // 11
    { name: "wing_L_2",  parent: 11 }, // 12
    { name: "wing_L_3",  parent: 12 }, // 13
    { name: "wing_R_1",  parent: 3 },  // 14
    { name: "wing_R_2",  parent: 14 }, // 15
    { name: "wing_R_3",  parent: 15 }, // 16
    { name: "arm_L",     parent: 3 },  // 17
    { name: "forearm_L", parent: 17 }, // 18
    { name: "hand_L",    parent: 18 }, // 19
    { name: "arm_R",     parent: 3 },  // 20
    { name: "forearm_R", parent: 20 }, // 21
    { name: "hand_R",    parent: 21 }, // 22
    { name: "leg_L",     parent: 1 },  // 23
    { name: "shin_L",    parent: 23 }, // 24
    { name: "foot_L",    parent: 24 }, // 25
    { name: "leg_R",     parent: 1 },  // 26
    { name: "shin_R",    parent: 26 }, // 27
    { name: "foot_R",    parent: 27 }, // 28
  ];
  const J = Object.fromEntries(SKELETON.map((b, i) => [b.name, i]));

  const POS_SRC = {
    hips: "pelvic_2_03",
    spine: "paunch_017",
    chest: "breast_018",
    neck: "ACT_neck_4_01",
    head: "head_022",
    jaw: "Bone_024",
    tail_1: "tail_1_04",
    tail_2: "tail_2_05",
    tail_3: "tail_3_06",
    tail_4: "ik_ACT_tail_5_07",
    wing_L_1: "w1_L_058",
    wing_L_2: "w2_L_059",
    wing_L_3: "w3_L_060",
    wing_R_1: "w1_R_070",
    wing_R_2: "w2_R_071",
    wing_R_3: "w3_R_072",
    arm_L: "upper_arm_L_052",
    forearm_L: "ik_underarm_L_053",
    hand_L: "Hand_L_0133",
    arm_R: "upper_arm_R_054",
    forearm_R: "ik_underarm_R_055",
    hand_R: "Hand_R_099",
    leg_L: "Oberschenkel_L_08",
    shin_L: "lowerleg_L_09",
    foot_L: "back_food_L_082",
    leg_R: "Oberschenkel_R_012",
    shin_R: "lowerleg_R_013",
    foot_R: "back_food_R_0116",
  };

  const bonePos = new Array(SKELETON.length).fill(null);
  bonePos[J.root] = [0, 0, 0];
  for (const [bn, srcNm] of Object.entries(POS_SRC)) {
    if (!jointWorldByName[srcNm]) throw new Error(`black_dragon missing joint ${srcNm}`);
    bonePos[J[bn]] = xform(jointWorldByName[srcNm]);
  }

  // Explicit source joint -> semantic bone resolver (handles IK hands/feet parented directly under __0_02!)
  function mapDragonJoint(ni) {
    let cur = ni;
    while (cur >= 0) {
      const nm = g.nodes[cur].name || "";
      if (nm === "Bone_024" || nm.startsWith("lower_lip") || nm.startsWith("tongue") || nm.startsWith("ik_tongue") || nm.startsWith("Cont_tongue")) return "jaw";
      if (nm === "ACT_neck_skin_040") return "neck";
      if (nm.startsWith("head_022") || nm.startsWith("IK_head")) return "head";
      if (nm.startsWith("ACT_neck")) return "neck";
      if (nm.startsWith("w3_L") || nm.startsWith("w6_L") || nm.startsWith("w9_L")) return "wing_L_3";
      if (nm.startsWith("w2_L") || nm.startsWith("w5_L") || nm.startsWith("w8_L")) return "wing_L_2";
      if (nm.startsWith("w1_L") || nm.startsWith("w4_L") || nm.startsWith("w7_L") || nm.startsWith("w_C_L")) return "wing_L_1";
      if (nm.startsWith("w3_R") || nm.startsWith("w6_R") || nm.startsWith("w9_R")) return "wing_R_3";
      if (nm.startsWith("w2_R") || nm.startsWith("w5_R") || nm.startsWith("w8_R")) return "wing_R_2";
      if (nm.startsWith("w1_R") || nm.startsWith("w4_R") || nm.startsWith("w7_R") || nm.startsWith("w_C_R")) return "wing_R_1";
      if (nm.startsWith("Hand_L") || /^front_.*_L/.test(nm)) return "hand_L";
      if (nm.startsWith("Hand_R") || /^front_.*_R/.test(nm)) return "hand_R";
      if (nm.startsWith("ik_underarm_L")) return "forearm_L";
      if (nm.startsWith("ik_underarm_R")) return "forearm_R";
      if (nm.startsWith("upper_arm_L")) return "arm_L";
      if (nm.startsWith("upper_arm_R")) return "arm_R";
      if (nm.startsWith("back_food_L") || /^back_.*_L/.test(nm)) return "foot_L";
      if (nm.startsWith("back_food_R") || /^back_.*_R/.test(nm)) return "foot_R";
      if (nm.startsWith("lowerleg_L") || nm.startsWith("kneecap_Act_L")) return "shin_L";
      if (nm.startsWith("lowerleg_R") || nm.startsWith("kneecap_Act_R")) return "shin_R";
      if (nm.startsWith("Oberschenkel_L")) return "leg_L";
      if (nm.startsWith("Oberschenkel_R")) return "leg_R";
      if (nm.startsWith("ik_ACT_tail_5")) return "tail_4";
      if (nm.startsWith("tail_3")) return "tail_3";
      if (nm.startsWith("tail_2")) return "tail_2";
      if (nm.startsWith("tail_1")) return "tail_1";
      if (nm.startsWith("breast_") || nm.startsWith("paunch.002")) return "chest";
      if (nm.startsWith("paunch_")) return "spine";
      if (nm.startsWith("pelvic_")) return "hips";
      cur = nodeParent[cur];
    }
    return "root";
  }

  const jointToClean = skin.joints.map((ni) => J[mapDragonJoint(ni)]);
  let fallbackRoot = 0;
  for (const b of baked) {
    b.J8 = new Uint8Array(b.nV * 4);
    b.W8 = new Uint8Array(b.nV * 4);
    for (let v = 0; v < b.nV; v++) {
      const pairs = [];
      for (let k = 0; k < 4; k++) {
        const w = b.wts[v * 4 + k];
        if (w <= 0) continue;
        const ci = jointToClean[b.jnt[v * 4 + k]];
        if (ci === 0) fallbackRoot++;
        pairs.push([ci, w]);
      }
      const q = quantizeWeightsU8(pairs);
      b.J8.set(q.j, v * 4);
      b.W8.set(q.w, v * 4);
    }
  }
  console.log(`[black_dragon]   weights folded onto ${SKELETON.length} bones (rootFallbacks=${fallbackRoot})`);

  const welded = baked.map((b) => weldPrimitive(b));
  for (const m of welded) {
    console.log(`[black_dragon]   mesh ${m.name.padEnd(16)}: ${String(m.vertCount).padStart(6)}v / ${String(m.triCount).padStart(6)}t`);
  }

  // Textures: drop img_0..2 (Plane) & img_7 (clearcoat). Compress 4096² dragon textures to 1024² JPEG q84 (4:4:4 for normal)
  const textures = await Promise.all([
    processTexture(getImageBuffer(src, 3), { id: "dragon_base", size: 1024, format: "jpeg", quality: 84 }),
    processTexture(getImageBuffer(src, 6), { id: "dragon_normal", size: 1024, format: "jpeg", quality: 85, isNormal: true }),
    processTexture(getImageBuffer(src, 8), { id: "dragon_mr_body", size: 1024, format: "jpeg", quality: 84 }),
    processTexture(getImageBuffer(src, 5), { id: "dragon_mr_membrane", size: 512, format: "jpeg", quality: 84 }),
    processTexture(getImageBuffer(src, 4), { id: "dragon_mr_eyes", size: 512, format: "jpeg", quality: 84 }),
  ]);
  for (const t of textures) {
    console.log(`[black_dragon]   tex ${t.id.padEnd(20)} ${t.mimeType.padEnd(10)} ${t.width}x${t.height} ${(t.bytes / 1024).toFixed(1).padStart(6)} KB luma=${t.meanLuma}`);
  }

  const materials = [
    {
      build: (T) => ({
        name: "dragon_eyes_mat",
        alphaMode: "BLEND",
        doubleSided: true,
        pbrMetallicRoughness: {
          baseColorFactor: [1, 0.92, 0.72, 0.96],
          baseColorTexture: { index: T.dragon_base },
          metallicFactor: 0,
          roughnessFactor: 0.35,
          metallicRoughnessTexture: { index: T.dragon_mr_eyes },
        },
        emissiveTexture: { index: T.dragon_base },
        emissiveFactor: [1.0, 0.56, 0.08],
      }),
    },
    {
      build: (T) => ({
        name: "dragon_membrane_mat",
        alphaMode: "BLEND",
        doubleSided: true,
        pbrMetallicRoughness: {
          baseColorFactor: [0.75, 0.68, 0.66, 0.92],
          baseColorTexture: { index: T.dragon_base },
          metallicFactor: 0.05,
          roughnessFactor: 0.52,
          metallicRoughnessTexture: { index: T.dragon_mr_membrane },
        },
        normalTexture: { index: T.dragon_normal },
        occlusionTexture: { index: T.dragon_mr_membrane, strength: 0.22 },
      }),
    },
    {
      build: (T) => ({
        name: "dragon_body_mat",
        alphaMode: "OPAQUE",
        doubleSided: true,
        pbrMetallicRoughness: {
          baseColorFactor: [0.84, 0.86, 0.92, 1.0],
          baseColorTexture: { index: T.dragon_base },
          metallicFactor: 0.1,
          roughnessFactor: 0.48,
          metallicRoughnessTexture: { index: T.dragon_mr_body },
        },
        normalTexture: { index: T.dragon_normal },
        occlusionTexture: { index: T.dragon_mr_body, strength: 0.22 },
      }),
    },
  ];

  const built = buildCleanSkinnedGlb({
    sceneName: "BlackDragon",
    copyright: "Black Dragon with Idle Animation by 3DHaupt (Sketchfab)",
    outPath,
    skeleton: SKELETON,
    bonePos,
    meshes: welded,
    textures,
    materials,
  });

  console.log(
    `[black_dragon] Wrote ${path.relative(ROOT_DIR, outPath)}: ${(built.totalBytes / 1e6).toFixed(3)} MB (geo=${(built.geoBytes / 1e6).toFixed(3)} MB, tex=${(built.texBytes / 1e6).toFixed(3)} MB)`
  );

  return {
    id: "black_dragon",
    file: "black_dragon.glb",
    source: "black_dragon_with_idle_animation.glb",
    sourceBytes: src.bytes,
    maxBytes: 3_800_000,
    targetHeight,
    outPath,
    skeleton: SKELETON,
    built,
    meshes: welded,
    textures,
    kinematicsTests: [
      {
        label: "wing_flap",
        rot: {
          wing_L_1: quatAxisAngle([0, 0, 1], 32),
          wing_L_2: quatAxisAngle([0, 0, 1], 22),
          wing_R_1: quatAxisAngle([0, 0, 1], -32),
          wing_R_2: quatAxisAngle([0, 0, 1], -22),
        },
        activeBones: ["wing_L_1", "wing_L_2", "wing_L_3", "wing_R_1", "wing_R_2", "wing_R_3"],
        staticBones: ["leg_L", "shin_L", "leg_R", "shin_R", "tail_2", "tail_3"],
        minTravel: 0.5,
      },
      {
        label: "jaw_snap",
        rot: { jaw: quatAxisAngle([1, 0, 0], 28) },
        activeBones: ["jaw"],
        staticBones: ["hips", "tail_1", "leg_L", "leg_R"],
        minTravel: 0.05,
      },
    ],
  };
}

// ===========================================================================
// 2) THE MONSTER (models/the_monster.glb -> models/monsters/the_monster.glb)
// ===========================================================================
async function buildTheMonster() {
  const srcPath = path.join(SRC_DIR, "the_monster.glb");
  const outPath = path.join(OUT_DIR, "the_monster.glb");
  console.log(`\n[the_monster] Loading ${path.relative(ROOT_DIR, srcPath)}...`);
  const src = loadGlb(srcPath);
  const g = src.gltf;
  const { world: W, parent: nodeParent } = computeNodeWorlds(g);
  const skin = g.skins[0];
  const ibm = readAccessor(src, skin.inverseBindMatrices);
  const skinMats = skin.joints.map((ni, j) => mat4Mul(W[ni], ibm.subarray(j * 16, j * 16 + 16)));

  const meshPlan = [
    { idx: 0, name: "Monster_Head",   materialName: "head_mat",   targetTris: 8800 },
    { idx: 1, name: "Monster_Meat",   materialName: "meat_mat",   targetTris: 1200 },
    { idx: 2, name: "Monster_Tail",   materialName: "tail_mat",   targetTris: 7400 },
    { idx: 3, name: "Monster_ArmLeg", materialName: "armleg_mat", targetTris: 8600 },
    { idx: 4, name: "Monster_Body",   materialName: "body_mat",   targetTris: 5400 },
    { idx: 5, name: "Monster_Hair",   materialName: "hair_mat",   targetTris: 2600 },
    { idx: 6, name: "Monster_EyeAO",  materialName: "eyeao_mat",  targetTris: 192  },
    { idx: 7, name: "Monster_Eye",    materialName: "eye_mat",    targetTris: 800  },
  ];

  const baked = meshPlan.map((mp) => {
    const b = bakeSkinnedPrimitive(src, g.meshes[mp.idx].primitives[0], skinMats);
    b.name = mp.name;
    b.materialName = mp.materialName;
    b.targetTris = mp.targetTris;
    return b;
  });

  // Fix critical -3.43m Z-shift: center XZ on Hip_03 / root_02 stance, minY = 0, scale to 2.85m tall
  const rawBounds = computeBounds(baked);
  const jointWorldByName = {};
  skin.joints.forEach((ni) => {
    const w = W[ni];
    jointWorldByName[g.nodes[ni].name] = [w[12], w[13], w[14]];
  });

  const hipPos = jointWorldByName["Hip_03"];
  const centerX = hipPos[0];
  const centerZ = hipPos[2];
  const targetHeight = 2.85;
  const scale = targetHeight / rawBounds.size[1];
  const xform = (p) => [
    (p[0] - centerX) * scale,
    (p[1] - rawBounds.min[1]) * scale,
    (p[2] - centerZ) * scale,
  ];
  for (const b of baked) {
    for (let v = 0; v < b.nV; v++) {
      const p = xform([b.pos[v * 3], b.pos[v * 3 + 1], b.pos[v * 3 + 2]]);
      b.pos[v * 3] = p[0];
      b.pos[v * 3 + 1] = p[1];
      b.pos[v * 3 + 2] = p[2];
    }
  }
  console.log(
    `[the_monster]   raw height=${rawBounds.size[1].toFixed(3)}m, raw Z=[${rawBounds.min[2].toFixed(2)}, ${rawBounds.max[2].toFixed(2)}] -> hipShift=[${(-centerX).toFixed(3)}, ${(-rawBounds.min[1]).toFixed(3)}, ${(-centerZ).toFixed(3)}], scale=${scale.toFixed(4)} -> target=${targetHeight}m`
  );

  // Clean 24-bone semantic skeleton (all 22 required names + hand_L, hand_R)
  const SKELETON = [
    { name: "root",       parent: -1 }, // 0
    { name: "hips",       parent: 0 },  // 1
    { name: "spine",      parent: 1 },  // 2
    { name: "chest",      parent: 2 },  // 3
    { name: "neck",       parent: 3 },  // 4
    { name: "head",       parent: 4 },  // 5
    { name: "mandible_L", parent: 5 },  // 6
    { name: "mandible_R", parent: 5 },  // 7
    { name: "arm_L",      parent: 3 },  // 8
    { name: "forearm_L",  parent: 8 },  // 9
    { name: "hand_L",     parent: 9 },  // 10
    { name: "arm_R",      parent: 3 },  // 11
    { name: "forearm_R",  parent: 11 }, // 12
    { name: "hand_R",     parent: 12 }, // 13
    { name: "leg_L",      parent: 1 },  // 14
    { name: "shin_L",     parent: 14 }, // 15
    { name: "foot_L",     parent: 15 }, // 16
    { name: "leg_R",      parent: 1 },  // 17
    { name: "shin_R",     parent: 17 }, // 18
    { name: "foot_R",     parent: 18 }, // 19
    { name: "tail_1",     parent: 1 },  // 20
    { name: "tail_2",     parent: 20 }, // 21
    { name: "tail_3",     parent: 21 }, // 22
    { name: "stinger",    parent: 22 }, // 23
  ];
  const J = Object.fromEntries(SKELETON.map((b, i) => [b.name, i]));

  const POS_SRC = {
    hips: "Hip_03",
    spine: "Spine_1_072",
    chest: "Spine_2_073",
    neck: "Neck_0_074",
    head: "Head_076",
    mandible_L: "L_FirstMaxilla_078",
    mandible_R: "R_FirstMaxilla_077",
    arm_L: "L_UpperArm_0140",
    forearm_L: "L_Forearm_0141",
    hand_L: "L_Hand_0142",
    arm_R: "R_UpperArm_0163",
    forearm_R: "R_Forearm_0164",
    hand_R: "R_Hand_0165",
    leg_L: "L_Thigh_04",
    shin_L: "L_Shin_05",
    foot_L: "L_Foot_06",
    leg_R: "R_Thigh_027",
    shin_R: "R_Shin_028",
    foot_R: "R_Foot_029",
    tail_1: "Tail_00_050",
    tail_2: "Tail_Chain_05_01",
    tail_3: "Tail_Chain_10_060",
    stinger: "Needle_067",
  };

  const bonePos = new Array(SKELETON.length).fill(null);
  bonePos[J.root] = [0, 0, 0];
  for (const [bn, srcNm] of Object.entries(POS_SRC)) {
    if (!jointWorldByName[srcNm]) throw new Error(`the_monster missing joint ${srcNm}`);
    bonePos[J[bn]] = xform(jointWorldByName[srcNm]);
  }

  function mapMonsterJoint(ni) {
    let cur = ni;
    while (cur >= 0) {
      const nm = g.nodes[cur].name || "";
      if (nm.startsWith("Needle_")) return "stinger";
      if (/^Tail_Chain_(1[0-5]|end)/.test(nm)) return "tail_3";
      if (/^Tail_Chain_0[5-9]/.test(nm)) return "tail_2";
      if (nm.startsWith("Tail_") || nm.startsWith("Cover_")) return "tail_1";
      if (/^L_(FirstMaxilla|SecondMaxilla|MaxillaryPalp|Labrum|Labium)/.test(nm)) return "mandible_L";
      if (/^R_(FirstMaxilla|SecondMaxilla|MaxillaryPalp|Labrum|Labium)/.test(nm)) return "mandible_R";
      if (nm.startsWith("Head_") || nm.startsWith("SecondMaxilla_base") || nm.startsWith("Labrum_base") || nm.startsWith("Labium_base")) return "head";
      if (nm.startsWith("Spine_2_s")) return "chest";
      if (nm.startsWith("Neck_") || nm.startsWith("L_Neck_") || nm.startsWith("R_Neck_") || nm.startsWith("L_Wing_") || nm.startsWith("R_Wing_") || nm.startsWith("L_Claw_") || nm.startsWith("R_Claw_")) return "neck";
      if (nm.startsWith("L_Hand") && !nm.startsWith("L_Hand_s")) return "hand_L";
      if (nm.startsWith("R_Hand") && !nm.startsWith("R_Hand_s")) return "hand_R";
      if (nm.startsWith("L_Forearm") || nm.startsWith("L_Hand_s")) return "forearm_L";
      if (nm.startsWith("R_Forearm") || nm.startsWith("R_Hand_s")) return "forearm_R";
      if (nm.startsWith("L_UpperArm") || nm.startsWith("L_Shoulder")) return "arm_L";
      if (nm.startsWith("R_UpperArm") || nm.startsWith("R_Shoulder")) return "arm_R";
      if (nm.startsWith("L_Foot") || nm.startsWith("L_Toe") || nm.startsWith("L_Heel")) return "foot_L";
      if (nm.startsWith("R_Foot") || nm.startsWith("R_Toe") || nm.startsWith("R_Heel")) return "foot_R";
      if (nm.startsWith("L_Shin")) return "shin_L";
      if (nm.startsWith("R_Shin")) return "shin_R";
      if (nm.startsWith("L_Thigh")) return "leg_L";
      if (nm.startsWith("R_Thigh")) return "leg_R";
      if (nm.startsWith("Spine_2")) return "chest";
      if (nm.startsWith("Spine_1") || nm.startsWith("L_Spine_1") || nm.startsWith("R_Spine_1") || nm.startsWith("Spine_0_071") || nm.startsWith("Spine_0_s") || nm.startsWith("L_Spine_0") || nm.startsWith("R_Spine_0")) return "spine";
      if (nm.startsWith("Hip_") || nm.startsWith("L_Hip_") || nm.startsWith("R_Hip_")) return "hips";
      cur = nodeParent[cur];
    }
    return "root";
  }

  const jointToClean = skin.joints.map((ni) => J[mapMonsterJoint(ni)]);
  let fallbackRoot = 0;
  for (const b of baked) {
    b.J8 = new Uint8Array(b.nV * 4);
    b.W8 = new Uint8Array(b.nV * 4);
    for (let v = 0; v < b.nV; v++) {
      const pairs = [];
      for (let k = 0; k < 4; k++) {
        const w = b.wts[v * 4 + k];
        if (w <= 0) continue;
        const ci = jointToClean[b.jnt[v * 4 + k]];
        if (ci === 0) fallbackRoot++;
        pairs.push([ci, w]);
      }
      const q = quantizeWeightsU8(pairs);
      b.J8.set(q.j, v * 4);
      b.W8.set(q.w, v * 4);
    }
  }
  console.log(`[the_monster]   weights folded onto ${SKELETON.length} bones (rootFallbacks=${fallbackRoot})`);

  // Weld & decimate via meshoptimizer!
  const decimated = [];
  let srcTrisTotal = 0;
  let outTrisTotal = 0;
  for (const b of baked) {
    const w = weldPrimitive(b);
    srcTrisTotal += w.triCount;
    const { mesh: simp, error } = simplifyPrimitive(w, b.targetTris, { lockBorder: true, maxError: 0.08 });
    outTrisTotal += simp.triCount;
    console.log(
      `[the_monster]   mesh ${simp.name.padEnd(16)}: ${String(w.triCount).padStart(6)}t -> ${String(simp.triCount).padStart(6)}t (${String(simp.vertCount).padStart(5)}v, err=${error.toFixed(4)})`
    );
    decimated.push(simp);
  }
  console.log(`[the_monster]   decimation total: ${srcTrisTotal} -> ${outTrisTotal} tris`);

  // Textures: 2048² JPEGs -> 1024² JPEG q84 with dark-chitin tone lift (target meanLuma ~75-115 / 255), Hair_mat PNG preserved with alpha!
  const textures = await Promise.all([
    processTexture(getImageBuffer(src, 0), { id: "monster_head",   size: 1024, format: "jpeg", quality: 84, toneLift: { gamma: 0.50, gain: 1.08, bias: 10, sat: 1.12 } }),
    processTexture(getImageBuffer(src, 1), { id: "monster_meat",   size: 512,  format: "jpeg", quality: 84, toneLift: { gamma: 0.45, gain: 1.18, bias: 14, sat: 1.18 } }),
    processTexture(getImageBuffer(src, 2), { id: "monster_tail",   size: 1024, format: "jpeg", quality: 84, toneLift: { gamma: 0.48, gain: 1.12, bias: 12, sat: 1.12 } }),
    processTexture(getImageBuffer(src, 3), { id: "monster_armleg", size: 1024, format: "jpeg", quality: 84, toneLift: { gamma: 0.45, gain: 1.18, bias: 14, sat: 1.12 } }),
    processTexture(getImageBuffer(src, 4), { id: "monster_body",   size: 1024, format: "jpeg", quality: 84, toneLift: { gamma: 0.47, gain: 1.14, bias: 12, sat: 1.12 } }),
    processTexture(getImageBuffer(src, 5), { id: "monster_hair",   size: 512,  format: "png" }),
    processTexture(getImageBuffer(src, 6), { id: "monster_eyeao",  size: 512,  format: "jpeg", quality: 84 }),
    processTexture(getImageBuffer(src, 7), { id: "monster_eye",    size: 512,  format: "jpeg", quality: 84, toneLift: { gamma: 0.48, gain: 1.25, bias: 18, sat: 1.25 } }),
  ]);
  for (const t of textures) {
    console.log(`[the_monster]   tex ${t.id.padEnd(20)} ${t.mimeType.padEnd(10)} ${t.width}x${t.height} ${(t.bytes / 1024).toFixed(1).padStart(6)} KB alpha=${t.hasAlpha} luma=${t.meanLuma}`);
  }

  const materials = [
    { build: (T) => ({ name: "head_mat",   alphaMode: "OPAQUE", doubleSided: true, pbrMetallicRoughness: { baseColorTexture: { index: T.monster_head },   metallicFactor: 0.06, roughnessFactor: 0.50 } }) },
    { build: (T) => ({ name: "meat_mat",   alphaMode: "OPAQUE", doubleSided: true, pbrMetallicRoughness: { baseColorTexture: { index: T.monster_meat },   metallicFactor: 0.05, roughnessFactor: 0.48 } }) },
    { build: (T) => ({ name: "tail_mat",   alphaMode: "OPAQUE", doubleSided: true, pbrMetallicRoughness: { baseColorTexture: { index: T.monster_tail },   metallicFactor: 0.08, roughnessFactor: 0.50 } }) },
    { build: (T) => ({ name: "armleg_mat", alphaMode: "OPAQUE", doubleSided: true, pbrMetallicRoughness: { baseColorTexture: { index: T.monster_armleg }, metallicFactor: 0.07, roughnessFactor: 0.50 } }) },
    { build: (T) => ({ name: "body_mat",   alphaMode: "OPAQUE", doubleSided: true, pbrMetallicRoughness: { baseColorTexture: { index: T.monster_body },   metallicFactor: 0.06, roughnessFactor: 0.50 } }) },
    { build: (T) => ({ name: "hair_mat",   alphaMode: "BLEND",  doubleSided: true, pbrMetallicRoughness: { baseColorTexture: { index: T.monster_hair },   metallicFactor: 0.0,  roughnessFactor: 0.78 } }) },
    { build: (T) => ({ name: "eyeao_mat",  alphaMode: "OPAQUE", doubleSided: true, pbrMetallicRoughness: { baseColorTexture: { index: T.monster_eyeao },  metallicFactor: 0.0,  roughnessFactor: 0.60 }, emissiveTexture: { index: T.monster_eyeao }, emissiveFactor: [0.95, 0.36, 0.10] }) },
    { build: (T) => ({ name: "eye_mat",    alphaMode: "OPAQUE", doubleSided: true, pbrMetallicRoughness: { baseColorTexture: { index: T.monster_eye },    metallicFactor: 0.05, roughnessFactor: 0.32 }, emissiveFactor: [0.95, 0.28, 0.08] }) },
  ];

  const built = buildCleanSkinnedGlb({
    sceneName: "TheMonster",
    copyright: "The Monster by Veterock (Sketchfab)",
    outPath,
    skeleton: SKELETON,
    bonePos,
    meshes: decimated,
    textures,
    materials,
  });

  console.log(
    `[the_monster] Wrote ${path.relative(ROOT_DIR, outPath)}: ${(built.totalBytes / 1e6).toFixed(3)} MB (geo=${(built.geoBytes / 1e6).toFixed(3)} MB, tex=${(built.texBytes / 1e6).toFixed(3)} MB)`
  );

  return {
    id: "the_monster",
    file: "the_monster.glb",
    source: "the_monster.glb",
    sourceBytes: src.bytes,
    maxBytes: 3_500_000,
    targetHeight,
    outPath,
    skeleton: SKELETON,
    built,
    meshes: decimated,
    textures,
    kinematicsTests: [
      {
        label: "stinger_lash",
        rot: {
          tail_1: quatAxisAngle([1, 0, 0], 25),
          tail_2: quatAxisAngle([1, 0, 0], 30),
          tail_3: quatAxisAngle([1, 0, 0], 35),
          stinger: quatAxisAngle([1, 0, 0], 25),
        },
        activeBones: ["tail_1", "tail_2", "tail_3", "stinger"],
        staticBones: ["head", "mandible_L", "mandible_R", "arm_L", "arm_R"],
        minTravel: 0.5,
      },
      {
        label: "mandible_snap",
        rot: {
          mandible_L: quatAxisAngle([0, 1, 0], -28),
          mandible_R: quatAxisAngle([0, 1, 0], 28),
        },
        activeBones: ["mandible_L", "mandible_R"],
        staticBones: ["leg_L", "leg_R", "tail_2", "stinger"],
        minTravel: 0.03,
      },
    ],
  };
}

// ===========================================================================
// 3) FOREST MUTANT (models/monster.glb -> models/monsters/forest_mutant.glb)
// ===========================================================================
async function buildForestMutant() {
  const srcPath = path.join(SRC_DIR, "monster.glb");
  const outPath = path.join(OUT_DIR, "forest_mutant.glb");
  console.log(`\n[forest_mutant] Loading ${path.relative(ROOT_DIR, srcPath)}...`);
  const src = loadGlb(srcPath);
  const g = src.gltf;
  const { world: W, parent: nodeParent } = computeNodeWorlds(g);
  const skin = g.skins[0];
  const ibm = readAccessor(src, skin.inverseBindMatrices);
  const skinMats = skin.joints.map((ni, j) => mat4Mul(W[ni], ibm.subarray(j * 16, j * 16 + 16)));

  const baked = [bakeSkinnedPrimitive(src, g.meshes[0].primitives[0], skinMats)];
  baked[0].name = "ForestMutant_Body";
  baked[0].materialName = "mutant_mat";

  const rawBounds = computeBounds(baked);
  const jointWorldByName = {};
  skin.joints.forEach((ni) => {
    const w = W[ni];
    jointWorldByName[g.nodes[ni].name] = [w[12], w[13], w[14]];
  });

  // Center XZ on hips/stance midpoint, minY = 0, scale to 3.35m tall
  const hipPos = jointWorldByName["Mutant:Hips_01"];
  const centerX = hipPos[0];
  const centerZ = hipPos[2];
  const targetHeight = 3.35;
  const scale = targetHeight / rawBounds.size[1];
  const xform = (p) => [
    (p[0] - centerX) * scale,
    (p[1] - rawBounds.min[1]) * scale,
    (p[2] - centerZ) * scale,
  ];
  for (const b of baked) {
    for (let v = 0; v < b.nV; v++) {
      const p = xform([b.pos[v * 3], b.pos[v * 3 + 1], b.pos[v * 3 + 2]]);
      b.pos[v * 3] = p[0];
      b.pos[v * 3 + 1] = p[1];
      b.pos[v * 3 + 2] = p[2];
    }
  }
  console.log(
    `[forest_mutant]   raw height=${rawBounds.size[1].toFixed(3)}m -> scale=${scale.toFixed(4)} -> target=${targetHeight}m`
  );

  // Clean 20-bone semantic skeleton (all 18 required names + shoulder_L/R)
  const SKELETON = [
    { name: "root",       parent: -1 }, // 0
    { name: "hips",       parent: 0 },  // 1
    { name: "spine",      parent: 1 },  // 2
    { name: "chest",      parent: 2 },  // 3
    { name: "neck",       parent: 3 },  // 4
    { name: "head",       parent: 4 },  // 5
    { name: "shoulder_L", parent: 3 },  // 6
    { name: "arm_L",      parent: 6 },  // 7
    { name: "forearm_L",  parent: 7 },  // 8
    { name: "hand_L",     parent: 8 },  // 9
    { name: "shoulder_R", parent: 3 },  // 10
    { name: "arm_R",      parent: 10 }, // 11
    { name: "forearm_R",  parent: 11 }, // 12
    { name: "hand_R",     parent: 12 }, // 13
    { name: "leg_L",      parent: 1 },  // 14
    { name: "shin_L",     parent: 14 }, // 15
    { name: "foot_L",     parent: 15 }, // 16
    { name: "leg_R",      parent: 1 },  // 17
    { name: "shin_R",     parent: 17 }, // 18
    { name: "foot_R",     parent: 18 }, // 19
  ];
  const J = Object.fromEntries(SKELETON.map((b, i) => [b.name, i]));

  const POS_SRC = {
    hips: "Mutant:Hips_01",
    spine: "Mutant:Spine_02",
    chest: "Mutant:Spine2_04",
    neck: "Mutant:Neck_05",
    head: "Mutant:Head_06",
    shoulder_L: "Mutant:LeftShoulder_08",
    arm_L: "Mutant:LeftArm_09",
    forearm_L: "Mutant:LeftForeArm_010",
    hand_L: "Mutant:LeftHand_011",
    shoulder_R: "Mutant:RightShoulder_012",
    arm_R: "Mutant:RightArm_013",
    forearm_R: "Mutant:RightForeArm_014",
    hand_R: "Mutant:RightHand_015",
    leg_L: "Mutant:LeftUpLeg_027",
    shin_L: "Mutant:LeftLeg_028",
    foot_L: "Mutant:LeftFoot_029",
    leg_R: "Mutant:RightUpLeg_032",
    shin_R: "Mutant:RightLeg_033",
    foot_R: "Mutant:RightFoot_034",
  };

  const bonePos = new Array(SKELETON.length).fill(null);
  bonePos[J.root] = [0, 0, 0];
  for (const [bn, srcNm] of Object.entries(POS_SRC)) {
    if (!jointWorldByName[srcNm]) throw new Error(`forest_mutant missing joint ${srcNm}`);
    bonePos[J[bn]] = xform(jointWorldByName[srcNm]);
  }

  function mapMutantJoint(ni) {
    let cur = ni;
    while (cur >= 0) {
      const nm = g.nodes[cur].name || "";
      if (nm.includes("Head")) return "head";
      if (nm.includes("Neck")) return "neck";
      if (nm.includes("LeftHand")) return "hand_L";
      if (nm.includes("LeftForeArm")) return "forearm_L";
      if (nm.includes("LeftArm")) return "arm_L";
      if (nm.includes("LeftShoulder")) return "shoulder_L";
      if (nm.includes("RightHand")) return "hand_R";
      if (nm.includes("RightForeArm")) return "forearm_R";
      if (nm.includes("RightArm")) return "arm_R";
      if (nm.includes("RightShoulder")) return "shoulder_R";
      if (nm.includes("LeftFoot") || nm.includes("LeftToe")) return "foot_L";
      if (nm.includes("LeftLeg")) return "shin_L";
      if (nm.includes("LeftUpLeg")) return "leg_L";
      if (nm.includes("RightFoot") || nm.includes("RightToe")) return "foot_R";
      if (nm.includes("RightLeg")) return "shin_R";
      if (nm.includes("RightUpLeg")) return "leg_R";
      if (nm.includes("Spine2")) return "chest";
      if (nm.includes("Spine")) return "spine";
      if (nm.includes("Hips")) return "hips";
      cur = nodeParent[cur];
    }
    return "root";
  }

  const jointToClean = skin.joints.map((ni) => J[mapMutantJoint(ni)]);
  let fallbackRoot = 0;
  for (const b of baked) {
    b.J8 = new Uint8Array(b.nV * 4);
    b.W8 = new Uint8Array(b.nV * 4);
    for (let v = 0; v < b.nV; v++) {
      const pairs = [];
      for (let k = 0; k < 4; k++) {
        const w = b.wts[v * 4 + k];
        if (w <= 0) continue;
        const ci = jointToClean[b.jnt[v * 4 + k]];
        if (ci === 0) fallbackRoot++;
        pairs.push([ci, w]);
      }
      const q = quantizeWeightsU8(pairs);
      b.J8.set(q.j, v * 4);
      b.W8.set(q.w, v * 4);
    }
  }
  console.log(`[forest_mutant]   weights folded onto ${SKELETON.length} bones (rootFallbacks=${fallbackRoot})`);

  const welded = baked.map((b) => weldPrimitive(b));
  for (const m of welded) {
    console.log(`[forest_mutant]   mesh ${m.name.padEnd(18)}: ${String(m.vertCount).padStart(6)}v / ${String(m.triCount).padStart(6)}t`);
  }

  // Compress 2048² PNGs -> 1024² JPEG q85 (drop unused img_3 clearcoat map)
  const textures = await Promise.all([
    processTexture(getImageBuffer(src, 0), { id: "mutant_base",   size: 1024, format: "jpeg", quality: 85 }),
    processTexture(getImageBuffer(src, 1), { id: "mutant_mr",     size: 1024, format: "jpeg", quality: 85 }),
    processTexture(getImageBuffer(src, 2), { id: "mutant_normal", size: 1024, format: "jpeg", quality: 85, isNormal: true }),
  ]);
  for (const t of textures) {
    console.log(`[forest_mutant]   tex ${t.id.padEnd(20)} ${t.mimeType.padEnd(10)} ${t.width}x${t.height} ${(t.bytes / 1024).toFixed(1).padStart(6)} KB`);
  }

  const materials = [
    {
      build: (T) => ({
        name: "mutant_mat",
        alphaMode: "OPAQUE",
        doubleSided: true,
        pbrMetallicRoughness: {
          baseColorTexture: { index: T.mutant_base },
          metallicRoughnessTexture: { index: T.mutant_mr },
          metallicFactor: 0.25,
          roughnessFactor: 0.85,
        },
        normalTexture: { index: T.mutant_normal, scale: 0.45 },
        emissiveTexture: { index: T.mutant_base },
        emissiveFactor: [0.16, 0.16, 0.16],
      }),
    },
  ];

  const built = buildCleanSkinnedGlb({
    sceneName: "ForestMutant",
    copyright: "Monster by itszyx123456789 (Sketchfab)",
    outPath,
    skeleton: SKELETON,
    bonePos,
    meshes: welded,
    textures,
    materials,
  });

  console.log(
    `[forest_mutant] Wrote ${path.relative(ROOT_DIR, outPath)}: ${(built.totalBytes / 1e6).toFixed(3)} MB (geo=${(built.geoBytes / 1e6).toFixed(3)} MB, tex=${(built.texBytes / 1e6).toFixed(3)} MB)`
  );

  return {
    id: "forest_mutant",
    file: "forest_mutant.glb",
    source: "monster.glb",
    sourceBytes: src.bytes,
    maxBytes: 2_200_000,
    targetHeight,
    outPath,
    skeleton: SKELETON,
    built,
    meshes: welded,
    textures,
    kinematicsTests: [
      {
        label: "fist_slam",
        rot: {
          arm_L: quatAxisAngle([1, 0, 0], -60),
          forearm_L: quatAxisAngle([1, 0, 0], -25),
          arm_R: quatAxisAngle([1, 0, 0], -60),
          forearm_R: quatAxisAngle([1, 0, 0], -25),
        },
        activeBones: ["arm_L", "forearm_L", "arm_R", "forearm_R", "hand_R"],
        staticBones: ["leg_L", "shin_L", "foot_L", "leg_R", "shin_R", "foot_R"],
        minTravel: 0.5,
      },
    ],
  };
}

// ===========================================================================
// Comprehensive Verification Suite (Structural + sharp + Three.js r170 + Clone + CPU Skinning)
// ===========================================================================
function cloneSkinnedHierarchy(THREE, source) {
  // Exact SkeletonUtils.clone algorithm using vendored Three.js r170
  const sourceLookup = new Map();
  const cloneLookup = new Map();
  const clone = source.clone(true);

  const parallelTraverse = (a, b) => {
    sourceLookup.set(b, a);
    cloneLookup.set(a, b);
    for (let i = 0; i < a.children.length; i++) {
      parallelTraverse(a.children[i], b.children[i]);
    }
  };
  parallelTraverse(source, clone);

  clone.traverse((node) => {
    if (!node.isSkinnedMesh) return;
    const srcMesh = sourceLookup.get(node);
    const srcBones = srcMesh.skeleton.bones;
    const clonedBones = srcBones.map((b) => cloneLookup.get(b));
    const clonedInverses = srcMesh.skeleton.boneInverses.map((m) => m.clone());
    node.bind(new THREE.Skeleton(clonedBones, clonedInverses), node.bindMatrix.clone());
  });
  return clone;
}

async function verifyAllWithThreeR170(items) {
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

  const results = {};
  try {
    const THREE = await import(threeUrl);
    const { GLTFLoader } = await import(loaderUrl);
    const loader = new GLTFLoader();

    for (const item of items) {
      const buf = fs.readFileSync(item.outPath);
      const ab = buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength);
      const gltf = await new Promise((resolve, reject) => loader.parse(ab, "", resolve, reject));

      let skinnedMeshes = 0;
      let stdMats = 0;
      const boneNames = [];
      gltf.scene.traverse((obj) => {
        if (obj.isSkinnedMesh) {
          skinnedMeshes++;
          if (obj.material?.isMeshStandardMaterial) stdMats++;
        }
        if (obj.isBone) boneNames.push(obj.name);
      });

      // SkeletonUtils-style clone + independent bone rotation check
      const cloned = cloneSkinnedHierarchy(THREE, gltf.scene);
      cloned.updateMatrixWorld(true);
      let clonedSkinned = 0;
      let clonedValidBind = true;
      let clonedBones = 0;
      let clonedUniqueSkeleton = true;
      const srcSkeletons = new Set();
      gltf.scene.traverse((o) => { if (o.isSkinnedMesh) srcSkeletons.add(o.skeleton); });
      cloned.traverse((o) => {
        if (o.isBone) {
          clonedBones++;
          if (o.name === "head" || o.name === "wing_L_1" || o.name === "tail_1") {
            o.rotation.y += 0.35;
          }
        }
        if (o.isSkinnedMesh) {
          clonedSkinned++;
          if (srcSkeletons.has(o.skeleton)) clonedUniqueSkeleton = false;
          o.skeleton.update();
          for (let i = 0; i < o.skeleton.boneMatrices.length; i++) {
            if (!Number.isFinite(o.skeleton.boneMatrices[i])) clonedValidBind = false;
          }
        }
      });
      cloned.updateMatrixWorld(true);

      const expectedBones = item.skeleton.map((b) => b.name);
      const bonesMatch =
        boneNames.length === expectedBones.length &&
        expectedBones.every((bn) => boneNames.includes(bn));

      results[item.id] = {
        ok:
          skinnedMeshes === item.meshes.length &&
          stdMats === item.meshes.length &&
          bonesMatch &&
          clonedSkinned === skinnedMeshes &&
          clonedBones === expectedBones.length &&
          clonedUniqueSkeleton &&
          clonedValidBind,
        threeRevision: THREE.REVISION,
        skinnedMeshes,
        standardMaterials: stdMats,
        bones: boneNames.length,
        bonesMatch,
        cloneOk: clonedSkinned === skinnedMeshes && clonedUniqueSkeleton && clonedValidBind,
      };
    }
  } finally {
    hooks.deregister();
    if (origCreateImageBitmap === undefined) delete globalThis.createImageBitmap;
    else globalThis.createImageBitmap = origCreateImageBitmap;
  }
  return results;
}

async function verifyItem(item, threeRep) {
  const fails = [];
  const check = (ok, msg) => { if (!ok) fails.push(`${item.id}: ${msg}`); return ok; };

  const src = loadGlb(item.outPath);
  const g = src.gltf;

  check(src.bytes <= item.maxBytes, `size ${(src.bytes / 1e6).toFixed(3)} MB > limit ${(item.maxBytes / 1e6).toFixed(2)} MB`);
  check(g.extensionsRequired === undefined, `extensionsRequired must be omitted`);
  check(!g.animations || g.animations.length === 0, `unexpected animations present`);

  // NaN/Inf scan on all accessors
  let nanCount = 0;
  g.accessors.forEach((_, i) => {
    const d = readAccessor(src, i);
    for (const x of d) if (!Number.isFinite(x)) nanCount++;
  });
  check(nanCount === 0, `NaN/Inf in accessors: ${nanCount}`);

  // sharp decode check on every embedded image
  let decodedImgs = 0;
  for (let i = 0; i < g.images.length; i++) {
    const meta = await sharp(getImageBuffer(src, i)).metadata();
    if (meta.width > 0 && meta.height > 0) decodedImgs++;
  }
  check(decodedImgs === g.images.length, `image decode ${decodedImgs}/${g.images.length}`);

  // Skeleton & IBM checks
  const skin = g.skins[0];
  const nJ = skin.joints.length;
  check(nJ === item.skeleton.length, `joint count ${nJ} != ${item.skeleton.length}`);
  const jointNode = skin.joints;
  const nodeToBone = new Map(jointNode.map((n, i) => [n, i]));
  const boneParent = new Array(nJ).fill(-1);
  jointNode.forEach((n, i) => (g.nodes[n].children || []).forEach((c) => {
    if (nodeToBone.has(c)) boneParent[nodeToBone.get(c)] = i;
  }));
  const boneT = jointNode.map((n) => g.nodes[n].translation || [0, 0, 0]);
  const boneName = jointNode.map((n) => g.nodes[n].name);
  const B = Object.fromEntries(boneName.map((n, i) => [n, i]));
  const ibm = readAccessor(src, skin.inverseBindMatrices);

  // Facing +Z check: head Z > hips Z (for all 3 models!)
  const restW = [];
  for (let i = 0; i < nJ; i++) {
    restW[i] = boneParent[i] < 0 ? boneT[i].slice() : add3(restW[boneParent[i]], boneT[i]);
  }
  const headZ = restW[B.head][2];
  const hipsZ = restW[B.hips][2];
  check(headZ > hipsZ, `facing +Z failed: headZ=${headZ.toFixed(3)} <= hipsZ=${hipsZ.toFixed(3)}`);
  if (B.arm_L !== undefined && B.arm_R !== undefined) {
    check(restW[B.arm_L][0] > 0 && restW[B.arm_R][0] < 0, `L/R X orientation failed: arm_L.x=${restW[B.arm_L][0].toFixed(3)}, arm_R.x=${restW[B.arm_R][0].toFixed(3)}`);
  }

  // Primitive attribute checks
  const prims = [];
  let u16 = 0, totalPrims = 0, jointOOR = 0, wSumBad = 0, nBad = 0, tris = 0, verts = 0;
  g.meshes.forEach((mesh) =>
    mesh.primitives.forEach((p) => {
      totalPrims++;
      if (g.accessors[p.indices].componentType === COMP_USHORT) u16++;
      check(!p.attributes.TEXCOORD_1 && !p.attributes.TEXCOORD_2, `${mesh.name}: extra TEXCOORD present`);
      const pos = readAccessor(src, p.attributes.POSITION);
      const nrm = readAccessor(src, p.attributes.NORMAL);
      const jr = readAccessor(src, p.attributes.JOINTS_0, { raw: true });
      const wr = readAccessor(src, p.attributes.WEIGHTS_0, { raw: true });
      const idx = readAccessor(src, p.indices);
      const n = pos.length / 3;
      for (const x of idx) if (x >= n) fails.push(`${item.id}/${mesh.name}: index ${x} >= ${n}`);
      for (let v = 0; v < n; v++) {
        let s = 0;
        for (let k = 0; k < 4; k++) {
          if (jr[v * 4 + k] >= nJ) jointOOR++;
          s += wr[v * 4 + k];
        }
        if (s !== 255) wSumBad++;
        const nl = Math.hypot(nrm[v * 3], nrm[v * 3 + 1], nrm[v * 3 + 2]);
        if (Math.abs(nl - 1) > 2e-3) nBad++;
      }
      tris += idx.length / 3;
      verts += n;
      prims.push({ mesh: mesh.name, pos, idx, jr, wr, n });
    })
  );
  check(u16 === totalPrims, `UINT16 indices ${u16}/${totalPrims}`);
  check(jointOOR === 0, `JOINTS_0 out of range: ${jointOOR}`);
  check(wSumBad === 0, `WEIGHTS_0 byte sum != 255: ${wSumBad}`);
  check(nBad === 0, `non-unit normals: ${nBad}`);

  // CPU skinning helper
  function poseWorlds(rot = {}) {
    const wm = new Array(nJ);
    for (let i = 0; i < nJ; i++) {
      const q = rot[boneName[i]] || [0, 0, 0, 1];
      const local = mat4FromTRS(boneT[i], q);
      wm[i] = boneParent[i] < 0 ? local : mat4Mul(wm[boneParent[i]], local);
    }
    return wm;
  }
  function skinAll(rot) {
    const sm = poseWorlds(rot).map((m, i) => mat4Mul(m, ibm.subarray(i * 16, i * 16 + 16)));
    return prims.map((p) => {
      const outP = new Float64Array(p.n * 3);
      for (let v = 0; v < p.n; v++) {
        const x = p.pos[v * 3], y = p.pos[v * 3 + 1], z = p.pos[v * 3 + 2];
        let ax = 0, ay = 0, az = 0;
        for (let k = 0; k < 4; k++) {
          const w = p.wr[v * 4 + k] / 255;
          if (!w) continue;
          const q = xformPoint(sm[p.jr[v * 4 + k]], x, y, z);
          ax += w * q[0];
          ay += w * q[1];
          az += w * q[2];
        }
        outP[v * 3] = ax;
        outP[v * 3 + 1] = ay;
        outP[v * 3 + 2] = az;
      }
      return outP;
    });
  }

  // Rest pose bind check & bounding box
  const rest = skinAll({});
  let maxBindErr = 0;
  const bMin = [Infinity, Infinity, Infinity];
  const bMax = [-Infinity, -Infinity, -Infinity];
  prims.forEach((p, pi) => {
    for (let i = 0; i < p.n * 3; i++) {
      maxBindErr = Math.max(maxBindErr, Math.abs(rest[pi][i] - p.pos[i]));
    }
    for (let v = 0; v < p.n; v++) {
      for (let c = 0; c < 3; c++) {
        const val = rest[pi][v * 3 + c];
        if (val < bMin[c]) bMin[c] = val;
        if (val > bMax[c]) bMax[c] = val;
      }
    }
  });
  check(maxBindErr < 1e-4, `maxBindErr ${maxBindErr}`);
  check(bMin[1] >= -0.08 && bMin[1] <= 0.08, `minY ${bMin[1].toFixed(4)} outside [-0.08, +0.08]`);
  const outHeight = bMax[1] - bMin[1];
  check(Math.abs(outHeight - item.targetHeight) < 0.05, `height ${outHeight.toFixed(3)}m != target ${item.targetHeight}m`);

  // Live kinematics checks
  const dominant = (p, v) => {
    let best = 0, bw = -1;
    for (let k = 0; k < 4; k++) if (p.wr[v * 4 + k] > bw) { bw = p.wr[v * 4 + k]; best = p.jr[v * 4 + k]; }
    return best;
  };
  const weightOn = (p, v, set) => {
    let s = 0;
    for (let k = 0; k < 4; k++) if (set.has(p.jr[v * 4 + k])) s += p.wr[v * 4 + k];
    return s;
  };
  const kinSummary = {};
  for (const kt of item.kinematicsTests) {
    const posed = skinAll(kt.rot);
    const actSet = new Set(kt.activeBones.map((bn) => B[bn]));
    const staSet = new Set(kt.staticBones.map((bn) => B[bn]));
    let maxTravel = 0, maxLeak = 0;
    prims.forEach((p, pi) => {
      for (let v = 0; v < p.n; v++) {
        const d = Math.hypot(
          posed[pi][v * 3] - rest[pi][v * 3],
          posed[pi][v * 3 + 1] - rest[pi][v * 3 + 1],
          posed[pi][v * 3 + 2] - rest[pi][v * 3 + 2]
        );
        if (actSet.has(dominant(p, v))) maxTravel = Math.max(maxTravel, d);
        if (weightOn(p, v, actSet) === 0 && staSet.has(dominant(p, v))) maxLeak = Math.max(maxLeak, d);
      }
    });
    check(maxTravel >= kt.minTravel, `${kt.label} travel ${maxTravel.toFixed(3)}m < ${kt.minTravel}m`);
    check(maxLeak < 1e-6, `${kt.label} static leak ${maxLeak}`);
    kinSummary[kt.label] = { maxTravel: r4(maxTravel), staticLeak: r6(maxLeak) };
  }

  // Three.js r170 parse + clone check
  check(threeRep.ok, `Three.js r${threeRep.threeRevision} parse/clone check failed: ${JSON.stringify(threeRep)}`);

  console.log(
    `[verify] ${item.id.padEnd(14)} ${(src.bytes / 1e6).toFixed(3)} MB | ${tris} tris, ${verts} verts | bbox min=${JSON.stringify(v3r(bMin))} max=${JSON.stringify(v3r(bMax))} (H=${outHeight.toFixed(2)}m) | NaN=${nanCount} | Three r${threeRep.threeRevision} & clone=${threeRep.cloneOk} | ${fails.length ? "FAIL" : "PASS"}`
  );

  return {
    fails,
    bounds: {
      min: v3r(bMin),
      max: v3r(bMax),
      size: v3r([bMax[0] - bMin[0], bMax[1] - bMin[1], bMax[2] - bMin[2]]),
    },
    verification: {
      nanInf: nanCount,
      imagesDecoded: `${decodedImgs}/${g.images.length}`,
      uint16Primitives: `${u16}/${totalPrims}`,
      weightSumNot255: wSumBad,
      jointOutOfRange: jointOOR,
      maxBindErr: r6(maxBindErr),
      facingPlusZ: headZ > hipsZ,
      kinematics: kinSummary,
      threeR170: threeRep,
    },
  };
}

// ===========================================================================
// MAIN
// ===========================================================================
async function main() {
  const t0 = Date.now();
  await MeshoptSimplifier.ready;
  fs.mkdirSync(OUT_DIR, { recursive: true });

  const items = [
    await buildBlackDragon(),
    await buildTheMonster(),
    await buildForestMutant(),
  ];

  console.log(`\n[verify] Running structural + sharp + Three.js r170 GLTFLoader + SkeletonUtils clone + CPU skinning checks...`);
  const threeReps = await verifyAllWithThreeR170(items);

  const allFails = [];
  const manifestModels = {};
  for (const item of items) {
    const rep = await verifyItem(item, threeReps[item.id]);
    allFails.push(...rep.fails);

    manifestModels[item.id] = {
      file: `models/monsters/${item.file}`,
      source: `models/${item.source}`,
      sourceBytes: item.sourceBytes,
      bytes: item.built.totalBytes,
      megabytes: r4(item.built.totalBytes / 1e6),
      targetHeight: item.targetHeight,
      verts: item.built.totalVerts,
      tris: item.built.totalTris,
      meshes: item.meshes.map((m) => ({
        name: m.name,
        material: m.materialName,
        verts: m.vertCount,
        tris: m.triCount,
      })),
      textures: item.textures.map((t) => ({
        name: t.id,
        mimeType: t.mimeType,
        width: t.width,
        height: t.height,
        bytes: t.bytes,
        meanLuma: t.meanLuma,
      })),
      bounds: rep.bounds,
      boneCount: item.skeleton.length,
      bones: item.skeleton.map((b) => b.name),
      boneParents: item.skeleton.map((b) => b.parent),
      bonePositions: Object.fromEntries(item.skeleton.map((b, i) => [b.name, v3r(item.built.restWorld[i])])),
      coordinateSystem: { up: "+Y", forward: "+Z", left: "+X", right: "-X", units: "meters" },
      verification: rep.verification,
    };
  }

  const manifest = {
    version: 1,
    batch: "a",
    generatedAt: new Date().toISOString(),
    models: manifestModels,
  };
  fs.writeFileSync(OUT_MANIFEST, JSON.stringify(manifest, null, 2) + "\n");
  console.log(`\n[done] Wrote ${path.relative(ROOT_DIR, OUT_MANIFEST)} in ${((Date.now() - t0) / 1000).toFixed(1)}s`);

  if (allFails.length) {
    console.error(`\n[FAILED] Verification errors:\n  - ${allFails.join("\n  - ")}`);
    process.exit(1);
  }
  console.log(`[PASS] ALL 3 FOREST MONSTER GLBs PASSED ALL VERIFICATION CHECKS!`);
}

main().catch((err) => {
  console.error("[FATAL]", err);
  process.exit(1);
});
