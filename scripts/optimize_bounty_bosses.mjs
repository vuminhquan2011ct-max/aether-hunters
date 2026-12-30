#!/usr/bin/env node
/**
 * Offline Wave 47 Bounty & Shadow Gauntlet Boss GLB Optimization & Rigging Pipeline
 * (Three.js r170 native SkinnedMesh PBR, pure core glTF 2.0)
 *
 * Strictly READ-ONLY on raw source GLBs:
 *   1. models/phù thủy.glb        (14.22 MiB) -> models/monsters/crimson_witch.glb    (< 3.5 MB, ~28-45k tris)
 *   2. models/quái vật đầu bò.glb (49.71 MiB) -> models/monsters/abyssal_minotaur.glb (< 4.5 MB, ~28-36k tris)
 *
 * Usage:
 *   node scripts/optimize_bounty_bosses.mjs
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

const WITCH_SRC = path.join(SRC_DIR, "phù thủy.glb");
const MINOTAUR_SRC = path.join(SRC_DIR, "quái vật đầu bò.glb");
const WITCH_OUT = path.join(OUT_DIR, "crimson_witch.glb");
const MINOTAUR_OUT = path.join(OUT_DIR, "abyssal_minotaur.glb");

// glTF 2.0 constants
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
// Math & Utility Helpers
// ---------------------------------------------------------------------------
const clamp = (v, lo, hi) => (v < lo ? lo : v > hi ? hi : v);
const smoothstep = (e0, e1, x) => {
  if (Math.abs(e1 - e0) < 1e-9) return x >= e1 ? 1 : 0;
  const t = clamp((x - e0) / (e1 - e0), 0, 1);
  return t * t * (3 - 2 * t);
};
const r4 = (v) => Math.round(v * 10000) / 10000;
const v3r = (v) => [r4(v[0]), r4(v[1]), r4(v[2])];
const sub3 = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const add3 = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const scale3 = (a, s) => [a[0] * s, a[1] * s, a[2] * s];
const norm3 = (a) => {
  const l = Math.hypot(a[0], a[1], a[2]);
  return l > 1e-12 ? [a[0] / l, a[1] / l, a[2] / l] : [0, 1, 0];
};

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
  const rem = 255 - (floors[0] + floors[1] + floors[2] + floors[3]);
  if (rem > 0) {
    const order = [0, 1, 2, 3].sort((a, b) => (scaled[b] - floors[b]) - (scaled[a] - floors[a]));
    for (let k = 0; k < rem; k++) floors[order[k]] += 1;
  }
  for (let i = 0; i < 4; i++) if (floors[i] === 0) joints[i] = 0;
  return { j: joints, w: floors };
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
// Welding, Compaction, Merging & MeshoptSimplifier Decimation
// ---------------------------------------------------------------------------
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

function weldPrimitive(b, creaseCos = 0.866) {
  const bucketToIndices = new Map();
  const pos = [];
  const nrmSum = [];
  const nrmUnit = [];
  const uv = [];
  const j8 = [];
  const w8 = [];
  const nV = b.pos.length / 3;
  const remap = new Uint32Array(nV);

  for (let v = 0; v < nV; v++) {
    const px = b.pos[v * 3], py = b.pos[v * 3 + 1], pz = b.pos[v * 3 + 2];
    const nx = b.nrm[v * 3], ny = b.nrm[v * 3 + 1], nz = b.nrm[v * 3 + 2];
    const u = b.uv[v * 2], tv = b.uv[v * 2 + 1];
    const j0 = b.j8[v * 4], j1 = b.j8[v * 4 + 1], j2 = b.j8[v * 4 + 2], j3 = b.j8[v * 4 + 3];
    const w0 = b.w8[v * 4], w1 = b.w8[v * 4 + 1], w2 = b.w8[v * 4 + 2], w3 = b.w8[v * 4 + 3];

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
  for (let t = 0; t < b.indices.length; t += 3) {
    const a = remap[b.indices[t]];
    const c = remap[b.indices[t + 1]];
    const d = remap[b.indices[t + 2]];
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

function mergePrimitives(list, name, materialName) {
  let totalV = 0;
  let totalI = 0;
  for (const m of list) {
    totalV += m.vertCount;
    totalI += m.indices.length;
  }
  const pos = new Float64Array(totalV * 3);
  const nrm = new Float64Array(totalV * 3);
  const uv = new Float64Array(totalV * 2);
  const j8 = new Uint8Array(totalV * 4);
  const w8 = new Uint8Array(totalV * 4);
  const indices = new Uint32Array(totalI);
  let vOff = 0;
  let iOff = 0;
  for (const m of list) {
    pos.set(m.pos, vOff * 3);
    nrm.set(m.nrm, vOff * 3);
    uv.set(m.uv, vOff * 2);
    j8.set(m.j8, vOff * 4);
    w8.set(m.w8, vOff * 4);
    for (let k = 0; k < m.indices.length; k++) {
      indices[iOff + k] = m.indices[k] + vOff;
    }
    vOff += m.vertCount;
    iOff += m.indices.length;
  }
  return {
    name,
    materialName,
    pos,
    nrm,
    uv,
    j8,
    w8,
    indices,
    vertCount: totalV,
    triCount: totalI / 3,
  };
}

function simplifyPrimitive(mesh, targetTris, { lockBorder = true, maxError = 0.08 } = {}) {
  const srcTris = mesh.triCount;
  if (srcTris <= targetTris) return { mesh, error: 0 };

  const nV = mesh.vertCount;
  const fPos = new Float32Array(nV * 3);
  for (let i = 0; i < nV * 3; i++) fPos[i] = mesh.pos[i];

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
      Math.max(maxError, 0.16),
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
async function processTexture(rawBuf, { id, size, quality = 84, isNormal = false, isLinear = false }) {
  const outBuf = await sharp(rawBuf)
    .resize(size, size, {
      fit: "fill",
      kernel: isNormal ? sharp.kernel.lanczos2 : sharp.kernel.lanczos3,
    })
    .flatten({ background: { r: 0, g: 0, b: 0 } })
    .jpeg({
      quality,
      mozjpeg: true,
      chromaSubsampling: isNormal || isLinear ? "4:4:4" : "4:2:0",
    })
    .toBuffer();

  const meta = await sharp(outBuf).metadata();
  const stats = await sharp(outBuf).stats();
  const meanLuma =
    stats.channels.length >= 3
      ? 0.2126 * stats.channels[0].mean + 0.7152 * stats.channels[1].mean + 0.0722 * stats.channels[2].mean
      : stats.channels[0].mean;

  return {
    id,
    data: outBuf,
    mimeType: "image/jpeg",
    width: meta.width,
    height: meta.height,
    bytes: outBuf.length,
    meanLuma: Math.round(meanLuma * 10) / 10,
  };
}

// ---------------------------------------------------------------------------
// Generic Identity-Rest Clean Skinned GLB Assembler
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
      generator: "optimize_bounty_bosses.mjs",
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

  const texIdxById = {};
  let texBytes = 0;
  for (const t of textures) {
    const bv = bb.addView(t.data);
    out.images.push({ name: t.id, mimeType: t.mimeType, bufferView: bv });
    out.textures.push({ sampler: 0, source: out.images.length - 1, name: t.id });
    texIdxById[t.id] = out.textures.length - 1;
    texBytes += t.data.length;
  }

  const matIdxByName = {};
  for (const mSpec of materials) {
    const m = mSpec.build(texIdxById);
    out.materials.push(m);
    matIdxByName[m.name] = out.materials.length - 1;
  }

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

  // Identity-rest skeleton hierarchy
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
    name: `${sceneName}_skin`,
    inverseBindMatrices: ibmAcc,
    skeleton: boneNode(0),
    joints: skeleton.map((_, i) => boneNode(i)),
  });

  meshes.forEach((mb, mi) => {
    const nodeIdx = out.nodes.length;
    out.nodes.push({ name: mb.name, mesh: mi, skin: 0 });
    out.nodes[0].children.push(nodeIdx);
  });

  const bin = bb.concat();
  out.accessors = bb.accessors;
  out.bufferViews = bb.bufferViews;
  out.buffers = [{ byteLength: bin.length }];

  const totalBytes = writeGlb(outPath, out, bin);
  return { totalBytes, totalVerts, totalTris, texBytes, restWorld };
}

// ===========================================================================
// BOSS #1: CRIMSON WITCH (models/phù thủy.glb -> models/monsters/crimson_witch.glb)
// ===========================================================================
const WITCH_SKELETON = [
  { name: "root",       parent: -1 }, // 0
  { name: "hips",       parent:  0 }, // 1
  { name: "spine",      parent:  1 }, // 2
  { name: "chest",      parent:  2 }, // 3
  { name: "neck",       parent:  3 }, // 4
  { name: "head",       parent:  4 }, // 5
  { name: "hat",        parent:  5 }, // 6
  { name: "hair_back",  parent:  5 }, // 7
  { name: "shoulderL",  parent:  3 }, // 8
  { name: "upperArmL",  parent:  8 }, // 9
  { name: "lowerArmL",  parent:  9 }, // 10
  { name: "handL",      parent: 10 }, // 11
  { name: "shoulderR",  parent:  3 }, // 12
  { name: "upperArmR",  parent: 12 }, // 13
  { name: "lowerArmR",  parent: 13 }, // 14
  { name: "handR",      parent: 14 }, // 15
  { name: "thighL",     parent:  1 }, // 16
  { name: "shinL",      parent: 16 }, // 17
  { name: "footL",      parent: 17 }, // 18
  { name: "thighR",     parent:  1 }, // 19
  { name: "shinR",      parent: 19 }, // 20
  { name: "footR",      parent: 20 }, // 21
  { name: "coat_L",     parent:  1 }, // 22
  { name: "coat_R",     parent:  1 }, // 23
  { name: "coat_back",  parent:  1 }, // 24
  { name: "skirt",      parent:  1 }, // 25
];
const WJ = Object.fromEntries(WITCH_SKELETON.map((b, i) => [b.name, i]));

function mapWitchSourceJointName(nm) {
  if (/^Hips/i.test(nm)) return WJ.hips;
  if (/^Spine/i.test(nm)) return WJ.spine;
  if (/^Chest|^Breast/i.test(nm)) return WJ.chest;
  if (/^Neck/i.test(nm)) return WJ.neck;
  if (/^Head|Eye/i.test(nm)) return WJ.head;
  if (/^Hat_/i.test(nm)) return WJ.hat;
  if (/^HairBack/i.test(nm)) return WJ.hair_back;
  if (/^Hair/i.test(nm)) return WJ.head;
  if (/^Shoulder_L/i.test(nm)) return WJ.shoulderL;
  if (/^Upper_Arm_L/i.test(nm)) return WJ.upperArmL;
  if (/^Lower_Arm_L|^Sleeve_L/i.test(nm)) return WJ.lowerArmL;
  if (/^Wrist_L|_(L)_[0-9]/i.test(nm) && /Thumb|Index|Middle|Ring|Little|Wrist/i.test(nm)) return WJ.handL;
  if (/^Shoulder_R/i.test(nm)) return WJ.shoulderR;
  if (/^Upper_Arm_R/i.test(nm)) return WJ.upperArmR;
  if (/^Lower_Arm_R|^Sleeve_R/i.test(nm)) return WJ.lowerArmR;
  if (/^Wrist_R|_(R)_[0-9]/i.test(nm) && /Thumb|Index|Middle|Ring|Little|Wrist/i.test(nm)) return WJ.handR;
  if (/^Upper_Leg_L/i.test(nm)) return WJ.thighL;
  if (/^Lower_Leg_L/i.test(nm)) return WJ.shinL;
  if (/^Foot_L|^Toe_L/i.test(nm)) return WJ.footL;
  if (/^Upper_Leg_R/i.test(nm)) return WJ.thighR;
  if (/^Lower_Leg_R/i.test(nm)) return WJ.shinR;
  if (/^Foot_R|^Toe_R/i.test(nm)) return WJ.footR;
  if (/^Coat_[LR]_Back/i.test(nm)) return WJ.coat_back;
  if (/^Coat_L_/i.test(nm)) return WJ.coat_L;
  if (/^Coat_R_/i.test(nm)) return WJ.coat_R;
  if (/^Root_Coat/i.test(nm)) return WJ.hips;
  if (/^Skirt_/i.test(nm)) return WJ.skirt;
  return -1;
}

async function buildCrimsonWitch() {
  console.log("\n[1/2] Optimizing Boss #1: Crimson Witch (phù thủy.glb -> crimson_witch.glb)");
  const src = loadGlb(WITCH_SRC);
  const g = src.gltf;
  const { world, parent } = computeNodeWorlds(g);
  const skin = g.skins[0];
  const ibms = readAccessor(src, skin.inverseBindMatrices);
  const skinMats = skin.joints.map((ni, ji) => mat4Mul(world[ni], ibms.subarray(ji * 16, ji * 16 + 16)));

  // Build source joint index -> folded semantic joint index table
  const nodeToJoint = new Map(skin.joints.map((ni, ji) => [ni, ji]));
  const srcJointToFolded = new Int32Array(skin.joints.length).fill(-1);
  for (let ji = 0; ji < skin.joints.length; ji++) {
    let cur = skin.joints[ji];
    let mapped = -1;
    while (cur >= 0 && mapped < 0) {
      mapped = mapWitchSourceJointName(g.nodes[cur].name || "");
      if (mapped >= 0) break;
      cur = parent[cur];
    }
    srcJointToFolded[ji] = mapped >= 0 ? mapped : WJ.hips;
  }

  // Extract all non-outline meshes, fixing the corrupted inverted -63.5x Coat_Coat_0 & Coat_Brooch_0 meshes!
  const COAT_FIX_SCALE = -1 / 63.5;
  const rawParts = [];
  let droppedOutlineTris = 0;

  for (let ni = 0; ni < g.nodes.length; ni++) {
    const nd = g.nodes[ni];
    if (nd.mesh === undefined) continue;
    const mesh = g.meshes[nd.mesh];
    const p = mesh.primitives[0];
    const matName = g.materials[p.material]?.name || `mat_${p.material}`;
    const triCnt = (p.indices !== undefined ? g.accessors[p.indices].count : g.accessors[p.attributes.POSITION].count) / 3;

    if (mesh.name.includes("Outline") || matName.includes("Outline")) {
      droppedOutlineTris += triCnt;
      continue;
    }

    const pos = readAccessor(src, p.attributes.POSITION);
    const nrm = p.attributes.NORMAL !== undefined ? readAccessor(src, p.attributes.NORMAL) : null;
    const uv = p.attributes.TEXCOORD_0 !== undefined ? readAccessor(src, p.attributes.TEXCOORD_0) : null;
    const idxRaw = readAccessor(src, p.indices);
    const nV = pos.length / 3;
    const isSkinned = nd.skin !== undefined;
    const isInvertedCoat = mesh.name === "Coat_Coat_0" || mesh.name === "Coat_Brooch_0";

    const P = new Float64Array(nV * 3);
    const N = new Float64Array(nV * 3);
    const UV = new Float64Array(nV * 2);
    const J8 = new Uint8Array(nV * 4);
    const W8 = new Uint8Array(nV * 4);

    if (isSkinned) {
      const jnt = readAccessor(src, p.attributes.JOINTS_0, { raw: true });
      const wts = readAccessor(src, p.attributes.WEIGHTS_0);
      const M = new Float64Array(16);

      for (let v = 0; v < nV; v++) {
        // Fold weights into semantic skeleton
        const pairs = [];
        let ws = 0;
        for (let k = 0; k < 4; k++) ws += wts[v * 4 + k];
        const invWs = ws > 1e-9 ? 1 / ws : 1;

        M.fill(0);
        for (let k = 0; k < 4; k++) {
          const w = wts[v * 4 + k] * invWs;
          if (w <= 1e-8) continue;
          const sj = jnt[v * 4 + k];
          pairs.push([srcJointToFolded[sj], w]);
          const S = skinMats[sj];
          for (let e = 0; e < 16; e++) M[e] += w * S[e];
        }
        const qw = quantizeWeightsU8(pairs);
        for (let k = 0; k < 4; k++) {
          J8[v * 4 + k] = qw.j[k];
          W8[v * 4 + k] = qw.w[k];
        }

        const vx = pos[v * 3], vy = pos[v * 3 + 1], vz = pos[v * 3 + 2];
        let pt;
        if (isInvertedCoat) {
          // Coat & Brooch had an inverted unapplied -63.5x transform in raw export
          pt = [vx * COAT_FIX_SCALE, vy * COAT_FIX_SCALE, vz * COAT_FIX_SCALE];
        } else {
          pt = xformPoint(M, vx, vy, vz);
        }
        P[v * 3] = pt[0];
        P[v * 3 + 1] = pt[1];
        P[v * 3 + 2] = pt[2];

        if (nrm) {
          let rn;
          if (isInvertedCoat) {
            rn = norm3([-nrm[v * 3], -nrm[v * 3 + 1], -nrm[v * 3 + 2]]);
          } else {
            const it = mat3InvTranspose(M);
            const nx = nrm[v * 3], ny = nrm[v * 3 + 1], nz = nrm[v * 3 + 2];
            rn = norm3([
              it[0] * nx + it[1] * ny + it[2] * nz,
              it[3] * nx + it[4] * ny + it[5] * nz,
              it[6] * nx + it[7] * ny + it[8] * nz,
            ]);
          }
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
    } else {
      // Unskinned prop: Wand_broom_0 -> handR, ribbon_Dress_0 -> chest
      const bindJoint = mesh.name.startsWith("Wand") ? WJ.handR : WJ.chest;
      const W = world[ni];
      const it = mat3InvTranspose(W);
      for (let v = 0; v < nV; v++) {
        const pt = xformPoint(W, pos[v * 3], pos[v * 3 + 1], pos[v * 3 + 2]);
        P[v * 3] = pt[0];
        P[v * 3 + 1] = pt[1];
        P[v * 3 + 2] = pt[2];
        if (nrm) {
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
        J8[v * 4] = bindJoint;
        W8[v * 4] = 255;
      }
    }

    const indices = new Uint32Array(idxRaw.length);
    if (isInvertedCoat) {
      // Flip triangle winding because negative uniform scale inverted orientation
      for (let t = 0; t < idxRaw.length; t += 3) {
        indices[t] = idxRaw[t];
        indices[t + 1] = idxRaw[t + 2];
        indices[t + 2] = idxRaw[t + 1];
      }
    } else {
      for (let t = 0; t < idxRaw.length; t++) indices[t] = idxRaw[t];
    }

    rawParts.push({
      name: mesh.name,
      materialName: `witch_${matName.toLowerCase()}`,
      pos: P,
      nrm: N,
      uv: UV,
      j8: J8,
      w8: W8,
      indices,
      vertCount: nV,
      triCount: indices.length / 3,
      isProp: !isSkinned,
    });
  }

  console.log(`  Dropped ${droppedOutlineTris} baked Outline duplicate tris; kept ${rawParts.length} clean meshes.`);

  // Compute upright normalization (target height = 2.15m, minY = 0.000, XZ centered on Hips)
  let minY = Infinity, maxY = -Infinity;
  for (const part of rawParts) {
    for (let i = 1; i < part.pos.length; i += 3) {
      if (part.pos[i] < minY) minY = part.pos[i];
      if (part.pos[i] > maxY) maxY = part.pos[i];
    }
  }
  const hipsNode = skin.joints.find((ni) => /^Hips/i.test(g.nodes[ni].name || ""));
  const cx = world[hipsNode][12];
  const cz = world[hipsNode][14];
  const targetHeight = 2.15;
  const scale = targetHeight / (maxY - minY);

  for (const part of rawParts) {
    for (let i = 0; i < part.pos.length; i += 3) {
      part.pos[i] = (part.pos[i] - cx) * scale;
      part.pos[i + 1] = (part.pos[i + 1] - minY) * scale;
      part.pos[i + 2] = (part.pos[i + 2] - cz) * scale;
    }
  }

  // Extract normalized semantic joint world positions from raw skeleton
  const jointByRegex = (re) => {
    const ni = skin.joints.find((idx) => re.test(g.nodes[idx].name || ""));
    if (ni === undefined) return null;
    return [
      (world[ni][12] - cx) * scale,
      (world[ni][13] - minY) * scale,
      (world[ni][14] - cz) * scale,
    ];
  };
  const hipsP = jointByRegex(/^Hips_02$/);
  const coatBackL = jointByRegex(/^Coat_L_Back_01/);
  const coatBackR = jointByRegex(/^Coat_R_Back_01/);
  const witchBonePos = [
    [0, 0, 0], // root
    hipsP,
    jointByRegex(/^Spine_017$/),
    jointByRegex(/^Chest_018$/),
    jointByRegex(/^Neck_019$/),
    jointByRegex(/^Head_020$/),
    jointByRegex(/^Hat_01_021$/),
    jointByRegex(/^HairBack_01_027$/),
    jointByRegex(/^Shoulder_L_068$/),
    jointByRegex(/^Upper_Arm_L_069$/),
    jointByRegex(/^Lower_Arm_L_070$/),
    jointByRegex(/^Wrist_L_071$/),
    jointByRegex(/^Shoulder_R_048$/),
    jointByRegex(/^Upper_Arm_R_049$/),
    jointByRegex(/^Lower_Arm_R_050$/),
    jointByRegex(/^Wrist_R_051$/),
    jointByRegex(/^Upper_Leg_L_03$/),
    jointByRegex(/^Lower_Leg_L_04$/),
    jointByRegex(/^Foot_L_05$/),
    jointByRegex(/^Upper_Leg_R_010$/),
    jointByRegex(/^Lower_Leg_R_011$/),
    jointByRegex(/^Foot_R_012$/),
    jointByRegex(/^Coat_L_Side_01/),
    jointByRegex(/^Coat_R_Side_01/),
    scale3(add3(coatBackL, coatBackR), 0.5),
    [hipsP[0], hipsP[1] - 0.14, hipsP[2]],
  ];

  // Merge by material (7 clean draw calls) -> weld -> simplify cleanly to ~36k tris
  const byMat = new Map();
  for (const part of rawParts) {
    if (!byMat.has(part.materialName)) byMat.set(part.materialName, []);
    byMat.get(part.materialName).push(part);
  }

  const WITCH_TRI_BUDGET = {
    witch_body: 4600,
    witch_coat: 9200,
    witch_dress: 9200,
    witch_brooch: 1500,
    witch_hair: 9500,
    witch_face: 3800,
    witch_broom: 496,
  };

  const finalMeshes = [];
  for (const [matName, list] of byMat.entries()) {
    const merged = mergePrimitives(list, matName, matName);
    const welded = weldPrimitive(merged, 0.85);
    const target = WITCH_TRI_BUDGET[matName] || welded.triCount;
    const { mesh: simp } = simplifyPrimitive(welded, target, { lockBorder: true, maxError: 0.06 });
    console.log(`  mesh ${matName.padEnd(14)}: ${String(merged.triCount).padStart(6)} -> ${String(simp.triCount).padStart(5)} tris (${simp.vertCount} verts)`);
    finalMeshes.push(simp);
  }

  // Compress all 7 opaque textures (originally 4K/2K PNGs in emissiveTexture!) -> crisp 1024/512 mozjpeg
  const texConfigs = [
    { imgIdx: 0, id: "witch_body_albedo",   size: 1024, quality: 88 },
    { imgIdx: 1, id: "witch_coat_albedo",   size: 1024, quality: 88 },
    { imgIdx: 2, id: "witch_dress_albedo",  size: 1024, quality: 88 },
    { imgIdx: 3, id: "witch_brooch_albedo", size: 1024, quality: 88 },
    { imgIdx: 4, id: "witch_hair_albedo",   size: 1024, quality: 88 },
    { imgIdx: 5, id: "witch_face_albedo",   size: 1024, quality: 90 },
    { imgIdx: 6, id: "witch_broom_albedo",  size: 512,  quality: 88 },
  ];
  const textures = [];
  for (const cfg of texConfigs) {
    const t = await processTexture(getImageBuffer(src, cfg.imgIdx), cfg);
    textures.push(t);
    console.log(`  tex  ${t.id.padEnd(20)}: ${t.width}x${t.height} ${(t.bytes / 1024).toFixed(1)} KB (luma=${t.meanLuma})`);
  }

  // CRITICAL FIX: Move emissiveTexture -> baseColorTexture, set baseColorFactor=[1,1,1,1], clear black emissive!
  const materials = [
    {
      build: (T) => ({
        name: "witch_body",
        doubleSided: true,
        pbrMetallicRoughness: {
          baseColorFactor: [1, 1, 1, 1],
          baseColorTexture: { index: T.witch_body_albedo },
          metallicFactor: 0.0,
          roughnessFactor: 0.78,
        },
      }),
    },
    {
      build: (T) => ({
        name: "witch_coat",
        doubleSided: true,
        pbrMetallicRoughness: {
          baseColorFactor: [1, 1, 1, 1],
          baseColorTexture: { index: T.witch_coat_albedo },
          metallicFactor: 0.05,
          roughnessFactor: 0.72,
        },
      }),
    },
    {
      build: (T) => ({
        name: "witch_dress",
        doubleSided: true,
        pbrMetallicRoughness: {
          baseColorFactor: [1, 1, 1, 1],
          baseColorTexture: { index: T.witch_dress_albedo },
          metallicFactor: 0.02,
          roughnessFactor: 0.74,
        },
      }),
    },
    {
      build: (T) => ({
        name: "witch_brooch",
        doubleSided: true,
        pbrMetallicRoughness: {
          baseColorFactor: [1, 1, 1, 1],
          baseColorTexture: { index: T.witch_brooch_albedo },
          metallicFactor: 0.35,
          roughnessFactor: 0.38,
        },
        emissiveFactor: [0.18, 0.04, 0.08],
      }),
    },
    {
      build: (T) => ({
        name: "witch_hair",
        doubleSided: true,
        pbrMetallicRoughness: {
          baseColorFactor: [1, 1, 1, 1],
          baseColorTexture: { index: T.witch_hair_albedo },
          metallicFactor: 0.04,
          roughnessFactor: 0.56,
        },
      }),
    },
    {
      build: (T) => ({
        name: "witch_face",
        doubleSided: true,
        pbrMetallicRoughness: {
          baseColorFactor: [1, 1, 1, 1],
          baseColorTexture: { index: T.witch_face_albedo },
          metallicFactor: 0.0,
          roughnessFactor: 0.76,
        },
      }),
    },
    {
      build: (T) => ({
        name: "witch_broom",
        doubleSided: true,
        pbrMetallicRoughness: {
          baseColorFactor: [1, 1, 1, 1],
          baseColorTexture: { index: T.witch_broom_albedo },
          metallicFactor: 0.12,
          roughnessFactor: 0.52,
        },
        emissiveFactor: [0.14, 0.03, 0.09],
      }),
    },
  ];

  const built = buildCleanSkinnedGlb({
    sceneName: "crimson_witch",
    copyright: "Optimized from phù thủy.glb for Aether Hunters Shadow Gauntlet",
    outPath: WITCH_OUT,
    skeleton: WITCH_SKELETON,
    bonePos: witchBonePos,
    meshes: finalMeshes,
    textures,
    materials,
  });

  console.log(
    `  => crimson_witch.glb: ${(built.totalBytes / 1e6).toFixed(3)} MB (tex ${(built.texBytes / 1024).toFixed(0)} KB), ${built.totalTris} tris, ${built.totalVerts} verts, ${WITCH_SKELETON.length} bones`
  );

  return {
    id: "crimson_witch",
    outPath: WITCH_OUT,
    maxBytes: 3.5 * 1e6,
    targetHeight,
    skeleton: WITCH_SKELETON,
    meshes: finalMeshes,
    built,
    kinematicsTests: [
      {
        label: "right_wand_cast",
        rot: { upperArmR: quatAxisAngle([1, 0, 0], -45), lowerArmR: quatAxisAngle([1, 0, 0], -30) },
        activeBones: ["upperArmR", "lowerArmR", "handR"],
        staticBones: ["thighL", "shinL", "footL"],
        minTravel: 0.18,
      },
      {
        label: "hat_and_head_nod",
        rot: { head: quatAxisAngle([0, 1, 0], 35) },
        activeBones: ["head", "hat", "hair_back"],
        staticBones: ["hips", "footR"],
        minTravel: 0.15,
      },
      {
        label: "coat_flutter",
        rot: { coat_L: quatAxisAngle([0, 0, 1], 25), coat_back: quatAxisAngle([1, 0, 0], 28) },
        activeBones: ["coat_L", "coat_back"],
        staticBones: ["head", "handL"],
        minTravel: 0.10,
      },
    ],
  };
}

// ===========================================================================
// BOSS #2: ABYSSAL MINOTAUR (models/quái vật đầu bò.glb -> models/monsters/abyssal_minotaur.glb)
// ===========================================================================
// Exact 20-bone procedural humanoid-Minotaur skeleton (normalized to 3.45m upright height, minY=0)
const MINOTAUR_SKELETON = [
  { name: "root",       parent: -1, pos: [ 0.00, 0.00,  0.00] }, // 0
  { name: "hips",       parent:  0, pos: [ 0.00, 1.56,  0.14] }, // 1
  { name: "spine",      parent:  1, pos: [ 0.00, 1.98,  0.12] }, // 2
  { name: "chest",      parent:  2, pos: [ 0.00, 2.42,  0.10] }, // 3
  { name: "neck",       parent:  3, pos: [ 0.00, 2.78,  0.14] }, // 4
  { name: "head",       parent:  4, pos: [ 0.00, 3.00,  0.19] }, // 5
  { name: "shoulderL",  parent:  3, pos: [ 0.36, 2.58,  0.04] }, // 6
  { name: "upperArmL",  parent:  6, pos: [ 0.54, 2.52, -0.01] }, // 7
  { name: "lowerArmL",  parent:  7, pos: [ 0.76, 2.26, -0.01] }, // 8
  { name: "handL",      parent:  8, pos: [ 0.98, 1.94,  0.06] }, // 9
  { name: "shoulderR",  parent:  3, pos: [-0.36, 2.58,  0.04] }, // 10
  { name: "upperArmR",  parent: 10, pos: [-0.54, 2.52, -0.01] }, // 11
  { name: "lowerArmR",  parent: 11, pos: [-0.76, 2.26, -0.01] }, // 12
  { name: "handR",      parent: 12, pos: [-0.98, 1.94,  0.06] }, // 13
  { name: "thighL",     parent:  1, pos: [ 0.28, 1.50,  0.14] }, // 14
  { name: "shinL",      parent: 14, pos: [ 0.33, 0.88,  0.01] }, // 15
  { name: "footL",      parent: 15, pos: [ 0.39, 0.24, -0.03] }, // 16
  { name: "thighR",     parent:  1, pos: [-0.28, 1.50,  0.14] }, // 17
  { name: "shinR",      parent: 17, pos: [-0.33, 0.88,  0.01] }, // 18
  { name: "footR",      parent: 18, pos: [-0.39, 0.24, -0.03] }, // 19
];
const MJ = Object.fromEntries(MINOTAUR_SKELETON.map((b, i) => [b.name, i]));

function computeMinotaurVertexWeights(meshTag, x, y, z) {
  const isL = x >= 0;
  const ax = Math.abs(x);

  const torsoChain = (vy) => {
    const tSpine = smoothstep(1.62, 1.98, vy);
    const tChest = smoothstep(2.04, 2.38, vy);
    return [
      [MJ.hips, 1 - tSpine],
      [MJ.spine, tSpine * (1 - tChest)],
      [MJ.chest, tSpine * tChest],
    ];
  };

  const armChain = (left, vx, vy) => {
    const jSh = left ? MJ.shoulderL : MJ.shoulderR;
    const jUp = left ? MJ.upperArmL : MJ.upperArmR;
    const jLo = left ? MJ.lowerArmL : MJ.lowerArmR;
    const jHa = left ? MJ.handL : MJ.handR;
    const absX = Math.abs(vx);

    // Along Minotaur's downward-angled A-pose arm:
    // shoulderL (0.36, 2.58) -> upperArmL (0.54, 2.52) -> lowerArmL (0.76, 2.26) -> handL (0.98, 1.94)
    const wChest = 1 - smoothstep(0.32, 0.48, absX);
    const wSh = (1 - wChest) * (1 - smoothstep(0.46, 0.58, absX));
    const tElbow = smoothstep(0.68, 0.82, absX);
    const tHand = smoothstep(0.88, 0.99, absX) * (1 - smoothstep(2.08, 2.24, vy));
    const wArm = 1 - wChest - wSh;
    return [
      [MJ.chest, wChest],
      [jSh, wSh],
      [jUp, wArm * (1 - tElbow)],
      [jLo, wArm * tElbow * (1 - tHand)],
      [jHa, wArm * tElbow * tHand],
    ];
  };

  const legChain = (left, vy) => {
    const jTh = left ? MJ.thighL : MJ.thighR;
    const jSh = left ? MJ.shinL : MJ.shinR;
    const jFt = left ? MJ.footL : MJ.footR;
    const tKnee = smoothstep(1.02, 0.76, vy);
    const tAnkle = smoothstep(0.38, 0.18, vy);
    return [
      [jTh, 1 - tKnee],
      [jSh, tKnee * (1 - tAnkle)],
      [jFt, tKnee * tAnkle],
    ];
  };

  switch (meshTag) {
    case "armorhead":
    case "furhead":
      return quantizeWeightsU8([[MJ.head, 1]]);

    case "hair": {
      // Flowing bull mane along neck & shoulders
      const tNeck = smoothstep(2.68, 2.86, y);
      const tHead = smoothstep(2.90, 3.08, y);
      return quantizeWeightsU8([
        [MJ.chest, 1 - tNeck],
        [MJ.neck, tNeck * (1 - tHead)],
        [MJ.head, tNeck * tHead],
      ]);
    }

    case "chest_armor": {
      if (ax > 0.38 && y > 2.35) {
        const jSh = isL ? MJ.shoulderL : MJ.shoulderR;
        const tSh = 0.55 * smoothstep(0.38, 0.50, ax);
        return quantizeWeightsU8([[MJ.chest, 1 - tSh], [jSh, tSh]]);
      }
      return quantizeWeightsU8(torsoChain(y));
    }

    case "armorarm1":
    case "armorarn2":
      return quantizeWeightsU8(armChain(isL, x, y));

    case "pelvis":
    case "fabic11": {
      if (y >= 1.54) return quantizeWeightsU8(torsoChain(y));
      // Lower loincloth / hip belt: mostly hips with gentle thigh follow on outer lower edges (zero center split!)
      const tLow = smoothstep(1.54, 1.18, y);
      const tOut = smoothstep(0.10, 0.34, ax);
      const wTh = 0.28 * tLow * tOut;
      const jTh = isL ? MJ.thighL : MJ.thighR;
      return quantizeWeightsU8([[MJ.hips, 1 - wTh], [jTh, wTh]]);
    }

    case "furleg1":
    case "armorleg1": {
      if (y > 1.54) {
        const tHip = smoothstep(1.54, 1.72, y);
        const legP = legChain(isL, y).map(([j, w]) => [j, w * (1 - tHip)]);
        return quantizeWeightsU8([[MJ.hips, tHip], ...legP]);
      }
      return quantizeWeightsU8(legChain(isL, y));
    }

    case "armorleg2": {
      const jSh = isL ? MJ.shinL : MJ.shinR;
      const jFt = isL ? MJ.footL : MJ.footR;
      const tAnkle = smoothstep(0.38, 0.18, y);
      return quantizeWeightsU8([[jSh, 1 - tAnkle], [jFt, tAnkle]]);
    }

    case "body":
    default: {
      // Head & horns region
      if (y > 2.74 && ax < 0.38) {
        const tNeck = smoothstep(2.72, 2.86, y);
        const tHead = smoothstep(2.88, 3.04, y);
        return quantizeWeightsU8([
          [MJ.chest, 1 - tNeck],
          [MJ.neck, tNeck * (1 - tHead)],
          [MJ.head, tNeck * tHead],
        ]);
      }
      // Arms region (|x| > 0.44 and y > 1.55)
      if (y > 1.52 && ax > 0.42) {
        const tArm = smoothstep(0.42, 0.52, ax);
        const armP = armChain(isL, x, y).map(([j, w]) => [j, w * tArm]);
        const torP = torsoChain(y).map(([j, w]) => [j, w * (1 - tArm)]);
        return quantizeWeightsU8([...torP, ...armP]);
      }
      // Torso core
      if (y >= 1.54) {
        return quantizeWeightsU8(torsoChain(y));
      }
      // Legs below y=1.54 (mid(|x|<0.08) === 0 below y=1.00)
      const tLegY = smoothstep(1.56, 1.38, y);
      const tSide = y <= 1.12 ? 1.0 : smoothstep(0.03, 0.12, ax);
      const wLeg = tLegY * tSide;
      const legP = legChain(isL, y).map(([j, w]) => [j, w * wLeg]);
      return quantizeWeightsU8([[MJ.hips, 1 - wLeg], ...legP]);
    }
  }
}

async function buildAbyssalMinotaur() {
  console.log("\n[2/2] Optimizing Boss #2: Abyssal Minotaur (quái vật đầu bò.glb -> abyssal_minotaur.glb)");
  const src = loadGlb(MINOTAUR_SRC);
  const g = src.gltf;
  const { world } = computeNodeWorlds(g);

  // Extract all 12 static meshes in world space
  const rawParts = [];
  const gMin = [Infinity, Infinity, Infinity];
  const gMax = [-Infinity, -Infinity, -Infinity];

  for (let ni = 0; ni < g.nodes.length; ni++) {
    const nd = g.nodes[ni];
    if (nd.mesh === undefined) continue;
    const mesh = g.meshes[nd.mesh];
    const p = mesh.primitives[0];
    const mat = g.materials[p.material];
    const matName = mat.name;

    const pos = readAccessor(src, p.attributes.POSITION);
    const nrm = p.attributes.NORMAL !== undefined ? readAccessor(src, p.attributes.NORMAL) : null;
    const uv = p.attributes.TEXCOORD_0 !== undefined ? readAccessor(src, p.attributes.TEXCOORD_0) : null;
    const idxRaw = readAccessor(src, p.indices);
    const nV = pos.length / 3;

    const W = world[ni];
    const it = mat3InvTranspose(W);
    const P = new Float64Array(nV * 3);
    const N = new Float64Array(nV * 3);
    const UV = new Float64Array(nV * 2);

    for (let v = 0; v < nV; v++) {
      const pt = xformPoint(W, pos[v * 3], pos[v * 3 + 1], pos[v * 3 + 2]);
      P[v * 3] = pt[0];
      P[v * 3 + 1] = pt[1];
      P[v * 3 + 2] = pt[2];
      for (let c = 0; c < 3; c++) {
        if (pt[c] < gMin[c]) gMin[c] = pt[c];
        if (pt[c] > gMax[c]) gMax[c] = pt[c];
      }
      if (nrm) {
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

    const indices = new Uint32Array(idxRaw.length);
    for (let k = 0; k < idxRaw.length; k++) indices[k] = idxRaw[k];

    rawParts.push({
      matIdx: p.material,
      matTag: matName,
      name: `mino_${matName}`,
      materialName: `mino_${matName}`,
      pos: P,
      nrm: N,
      uv: UV,
      indices,
      vertCount: nV,
      triCount: indices.length / 3,
    });
  }

  // Normalize upright to 3.45m height, minY = 0.000, XZ centered
  const targetHeight = 3.45;
  const rawH = gMax[1] - gMin[1];
  const scale = targetHeight / rawH;
  const cx = (gMin[0] + gMax[0]) * 0.5;
  const cz = (gMin[2] + gMax[2]) * 0.5;

  // Per-part triangle budget totaling ~32,500 tris (from 319,996 raw tris!)
  const MINO_TRI_BUDGET = {
    body: 6800,
    armorarn2: 2000,
    fabic11: 2200,
    chest_armor: 4200,
    hair: 3400,
    armorhead: 2400,
    pelvis: 2800,
    furleg1: 3200,
    armorleg1: 2200,
    armorleg2: 1800,
    armorarm1: 2200,
    furhead: 400,
  };

  const finalMeshes = [];
  for (const part of rawParts) {
    const nV = part.vertCount;
    const J8 = new Uint8Array(nV * 4);
    const W8 = new Uint8Array(nV * 4);
    for (let v = 0; v < nV; v++) {
      const x = (part.pos[v * 3] - cx) * scale;
      const y = (part.pos[v * 3 + 1] - gMin[1]) * scale;
      const z = (part.pos[v * 3 + 2] - cz) * scale;
      part.pos[v * 3] = x;
      part.pos[v * 3 + 1] = y;
      part.pos[v * 3 + 2] = z;

      const qw = computeMinotaurVertexWeights(part.matTag, x, y, z);
      for (let k = 0; k < 4; k++) {
        J8[v * 4 + k] = qw.j[k];
        W8[v * 4 + k] = qw.w[k];
      }
    }

    const welded = weldPrimitive({ ...part, j8: J8, w8: W8 }, 0.85);
    const budget = MINO_TRI_BUDGET[part.matTag] || 2000;
    const { mesh: simp } = simplifyPrimitive(welded, budget, { lockBorder: true, maxError: 0.12 });
    console.log(
      `  mesh ${part.name.padEnd(18)}: ${String(part.triCount).padStart(6)} -> ${String(simp.triCount).padStart(5)} tris (${simp.vertCount} verts)`
    );
    finalMeshes.push(simp);
  }

  // Compress all 36 textures cleanly via sharp (38.2 MB -> ~1.5 MB total!)
  // Material layout in raw GLB: mat[i] uses bct=3*i, mrt=3*i+1, nt=3*i+2
  const TEX_TIERS = {
    body:        { bc: 1024, mr: 512, nm: 1024, qBc: 85, qMr: 78, qNm: 82 },
    chest_armor: { bc: 1024, mr: 256, nm: 512,  qBc: 84, qMr: 76, qNm: 80 },
    pelvis:      { bc: 512,  mr: 256, nm: 512,  qBc: 84, qMr: 76, qNm: 80 },
    furleg1:     { bc: 512,  mr: 256, nm: 512,  qBc: 84, qMr: 76, qNm: 80 },
    armorleg1:   { bc: 512,  mr: 256, nm: 512,  qBc: 84, qMr: 76, qNm: 80 },
    armorleg2:   { bc: 512,  mr: 256, nm: 512,  qBc: 84, qMr: 76, qNm: 80 },
    armorarm1:   { bc: 512,  mr: 256, nm: 512,  qBc: 84, qMr: 76, qNm: 80 },
    armorarn2:   { bc: 512,  mr: 256, nm: 512,  qBc: 84, qMr: 76, qNm: 80 },
    fabic11:     { bc: 512,  mr: 256, nm: 512,  qBc: 84, qMr: 76, qNm: 80 },
    hair:        { bc: 512,  mr: 256, nm: 512,  qBc: 84, qMr: 76, qNm: 80 },
    armorhead:   { bc: 512,  mr: 256, nm: 512,  qBc: 85, qMr: 76, qNm: 82 },
    furhead:     { bc: 256,  mr: 128, nm: 256,  qBc: 84, qMr: 76, qNm: 80 },
  };
  const METAL_MATS = new Set(["armorarn2", "chest_armor", "armorhead", "pelvis", "armorleg1", "armorleg2", "armorarm1"]);

  const textures = [];
  const materials = [];
  let minoTexKB = 0;

  for (let i = 0; i < g.materials.length; i++) {
    const rawMat = g.materials[i];
    const tag = rawMat.name;
    const tier = TEX_TIERS[tag] || { bc: 512, mr: 256, nm: 256, qBc: 78, qMr: 72, qNm: 75 };
    const pbr = rawMat.pbrMetallicRoughness || {};
    const bcImgIdx = pbr.baseColorTexture?.index;
    const mrImgIdx = pbr.metallicRoughnessTexture?.index;
    const nmImgIdx = rawMat.normalTexture?.index;

    const bcId = `mino_${tag}_bc`;
    const mrId = `mino_${tag}_mr`;
    const nmId = `mino_${tag}_nm`;

    if (bcImgIdx !== undefined) {
      const t = await processTexture(getImageBuffer(src, bcImgIdx), { id: bcId, size: tier.bc, quality: tier.qBc });
      textures.push(t);
      minoTexKB += t.bytes / 1024;
    }
    if (mrImgIdx !== undefined) {
      const t = await processTexture(getImageBuffer(src, mrImgIdx), { id: mrId, size: tier.mr, quality: tier.qMr, isLinear: true });
      textures.push(t);
      minoTexKB += t.bytes / 1024;
    }
    if (nmImgIdx !== undefined) {
      const t = await processTexture(getImageBuffer(src, nmImgIdx), { id: nmId, size: tier.nm, quality: tier.qNm, isNormal: true });
      textures.push(t);
      minoTexKB += t.bytes / 1024;
    }

    const isMetal = METAL_MATS.has(tag);
    materials.push({
      build: (T) => {
        const m = {
          name: `mino_${tag}`,
          pbrMetallicRoughness: {
            baseColorFactor: [1, 1, 1, 1],
            metallicFactor: isMetal ? 0.42 : 0.06,
            roughnessFactor: isMetal ? 0.58 : 0.82,
          },
        };
        if (T[bcId] !== undefined) m.pbrMetallicRoughness.baseColorTexture = { index: T[bcId] };
        if (T[mrId] !== undefined) m.pbrMetallicRoughness.metallicRoughnessTexture = { index: T[mrId] };
        if (T[nmId] !== undefined) m.normalTexture = { index: T[nmId], scale: 1.0 };
        return m;
      },
    });
  }
  console.log(`  Compressed ${textures.length} textures: 38180 KB -> ${minoTexKB.toFixed(0)} KB`);

  const built = buildCleanSkinnedGlb({
    sceneName: "abyssal_minotaur",
    copyright: "Optimized & rigged from quái vật đầu bò.glb for Aether Hunters Shadow Gauntlet",
    outPath: MINOTAUR_OUT,
    skeleton: MINOTAUR_SKELETON,
    bonePos: MINOTAUR_SKELETON.map((b) => b.pos),
    meshes: finalMeshes,
    textures,
    materials,
  });

  console.log(
    `  => abyssal_minotaur.glb: ${(built.totalBytes / 1e6).toFixed(3)} MB (tex ${(built.texBytes / 1024).toFixed(0)} KB), ${built.totalTris} tris, ${built.totalVerts} verts, ${MINOTAUR_SKELETON.length} bones`
  );

  return {
    id: "abyssal_minotaur",
    outPath: MINOTAUR_OUT,
    maxBytes: 4.5 * 1e6,
    targetHeight,
    skeleton: MINOTAUR_SKELETON,
    meshes: finalMeshes,
    built,
    kinematicsTests: [
      {
        label: "arm_overhead_slam",
        rot: { upperArmL: quatAxisAngle([0, 0, 1], 55), lowerArmL: quatAxisAngle([0, 1, 0], -35) },
        activeBones: ["upperArmL", "lowerArmL", "handL"],
        staticBones: ["thighR", "shinR", "footR"],
        minTravel: 0.40,
      },
      {
        label: "bull_charge_stride",
        rot: { thighL: quatAxisAngle([1, 0, 0], -32), shinL: quatAxisAngle([1, 0, 0], 26) },
        activeBones: ["thighL", "shinL", "footL"],
        staticBones: ["head", "handR"],
        minTravel: 0.35,
      },
      {
        label: "minotaur_head_roar",
        rot: { neck: quatAxisAngle([1, 0, 0], -18), head: quatAxisAngle([1, 0, 0], -22) },
        activeBones: ["neck", "head"],
        staticBones: ["hips", "footL"],
        minTravel: 0.14,
      },
    ],
  };
}

// ===========================================================================
// VERIFICATION SUITE (Structural + Sharp + CPU Skinning + Three.js r170 GLTFLoader)
// ===========================================================================
function cloneSkinnedHierarchy(THREE, source) {
  const sourceLookup = new Map();
  const cloneLookup = new Map();
  const clone = source.clone(true);

  const srcList = [];
  const clnList = [];
  source.traverse((o) => srcList.push(o));
  clone.traverse((o) => clnList.push(o));
  for (let i = 0; i < srcList.length; i++) {
    sourceLookup.set(clnList[i], srcList[i]);
    cloneLookup.set(srcList[i], clnList[i]);
  }
  clone.traverse((node) => {
    if (!node.isSkinnedMesh) return;
    const srcMesh = sourceLookup.get(node);
    const newBones = srcMesh.skeleton.bones.map((b) => cloneLookup.get(b));
    const newInverses = srcMesh.skeleton.boneInverses.map((m) => m.clone());
    node.bind(new THREE.Skeleton(newBones, newInverses), srcMesh.bindMatrix.clone());
  });
  return clone;
}

async function verifyAllWithThreeR170(items) {
  const threeUrl = pathToFileURL(path.join(ROOT_DIR, "src", "vendor", "three", "build", "three.module.min.js")).href;
  const loaderUrl = pathToFileURL(path.join(ROOT_DIR, "src", "vendor", "three", "examples", "jsm", "loaders", "GLTFLoader.js")).href;

  const hooks = registerHooks({
    resolve(specifier, ctx, next) {
      if (specifier === "three") return { url: threeUrl, shortCircuit: true };
      return next(specifier, ctx);
    },
  });

  const origCreateImageBitmap = globalThis.createImageBitmap;
  const origSelf = globalThis.self;
  globalThis.createImageBitmap = async () => ({ width: 4, height: 4, close() {} });
  if (globalThis.self === undefined) globalThis.self = globalThis;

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

      const cloned = cloneSkinnedHierarchy(THREE, gltf.scene);
      cloned.updateMatrixWorld(true);
      let clonedSkinned = 0;
      let clonedValidBind = true;
      let clonedUniqueSkeleton = true;
      const srcSkeletons = new Set();
      gltf.scene.traverse((o) => { if (o.isSkinnedMesh) srcSkeletons.add(o.skeleton); });
      cloned.traverse((o) => {
        if (o.isBone && (o.name === "head" || o.name === "upperArmR")) {
          o.rotation.y += 0.3;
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
          clonedUniqueSkeleton &&
          clonedValidBind,
        threeRevision: THREE.REVISION,
        skinnedMeshes,
        bones: boneNames.length,
        bonesMatch,
        cloneOk: clonedSkinned === skinnedMeshes && clonedUniqueSkeleton && clonedValidBind,
      };
    }
  } finally {
    hooks.deregister();
    if (origCreateImageBitmap === undefined) delete globalThis.createImageBitmap;
    else globalThis.createImageBitmap = origCreateImageBitmap;
    if (origSelf === undefined) delete globalThis.self;
    else globalThis.self = origSelf;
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

  // Verify zero black baseColorFactor=[0,0,0,1] trap!
  for (const m of g.materials || []) {
    const bcf = m.pbrMetallicRoughness?.baseColorFactor;
    if (Array.isArray(bcf)) {
      const isBlack = bcf[0] === 0 && bcf[1] === 0 && bcf[2] === 0;
      check(!isBlack, `material ${m.name} has black baseColorFactor=[0,0,0,1]`);
    }
    check(m.emissiveTexture === undefined, `material ${m.name} still has emissiveTexture`);
  }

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

  const prims = [];
  let u16 = 0, totalPrims = 0, jointOOR = 0, wSumBad = 0, nBad = 0, tris = 0, verts = 0;
  g.meshes.forEach((mesh) =>
    mesh.primitives.forEach((p) => {
      totalPrims++;
      if (g.accessors[p.indices].componentType === COMP_USHORT) u16++;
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

  const rest = skinAll({});
  let maxBindErr = 0;
  const bMin = [Infinity, Infinity, Infinity];
  const bMax = [-Infinity, -Infinity, -Infinity];
  prims.forEach((p, pi) => {
    for (let i = 0; i < p.n * 3; i++) maxBindErr = Math.max(maxBindErr, Math.abs(rest[pi][i] - p.pos[i]));
    for (let v = 0; v < p.n; v++) {
      for (let c = 0; c < 3; c++) {
        const val = rest[pi][v * 3 + c];
        if (val < bMin[c]) bMin[c] = val;
        if (val > bMax[c]) bMax[c] = val;
      }
    }
  });
  check(maxBindErr < 1e-4, `maxBindErr ${maxBindErr}`);
  check(bMin[1] >= -0.05 && bMin[1] <= 0.05, `minY ${bMin[1].toFixed(4)} outside [-0.05, +0.05]`);
  const outHeight = bMax[1] - bMin[1];
  check(Math.abs(outHeight - item.targetHeight) < 0.06, `height ${outHeight.toFixed(3)}m != target ${item.targetHeight}m`);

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
  }

  check(threeRep.ok, `Three.js r${threeRep.threeRevision} parse/clone check failed: ${JSON.stringify(threeRep)}`);

  console.log(
    `[verify] ${item.id.padEnd(16)} ${(src.bytes / 1e6).toFixed(3)} MB | ${tris} tris, ${verts} verts | bbox min=${JSON.stringify(v3r(bMin))} max=${JSON.stringify(v3r(bMax))} (H=${outHeight.toFixed(2)}m) | NaN=${nanCount} | Three r${threeRep.threeRevision} & clone=${threeRep.cloneOk} | ${fails.length ? "FAIL" : "PASS"}`
  );
  return fails;
}

async function main() {
  const t0 = Date.now();
  await MeshoptSimplifier.ready;
  fs.mkdirSync(OUT_DIR, { recursive: true });

  const items = [
    await buildCrimsonWitch(),
    await buildAbyssalMinotaur(),
  ];

  console.log("\n[verify] Running structural + sharp + CPU skinning + Three.js r170 GLTFLoader checks...");
  const threeReps = await verifyAllWithThreeR170(items);

  const allFails = [];
  for (const item of items) {
    allFails.push(...(await verifyItem(item, threeReps[item.id])));
  }

  console.log(`\n[done] Completed in ${((Date.now() - t0) / 1000).toFixed(1)}s`);
  if (allFails.length) {
    console.error(`\n[FAILED] Verification errors:\n  - ${allFails.join("\n  - ")}`);
    process.exit(1);
  }
  console.log("[PASS] BOTH BOUNTY BOSS GLBs PASSED 100% OF VERIFICATION CHECKS!");
}

main().catch((err) => {
  console.error("[FATAL]", err);
  process.exit(1);
});
