#!/usr/bin/env node
/**
 * Forest Monsters Batch B GLB Optimizer (Rachnera + Miia).
 *
 * Sources (STRICTLY READ-ONLY):
 *   - models/rachnera__monster_musume.glb  (5.32 MiB -> models/monsters/rachnera.glb <= 2.2 MB)
 *   - models/miia__monster_musume.glb      (11.25 MiB -> models/monsters/miia.glb <= 2.4 MB)
 *
 * Outputs:
 *   - models/monsters/rachnera.glb
 *   - models/monsters/miia.glb
 *   - models/monsters/manifest_b.json
 *
 * Dependencies:
 *   - sharp (texture resize & mozjpeg/png compression)
 *   - meshoptimizer (MeshoptSimplifier for Miia decimation preserving UV seams & borders)
 *   - vendored Three.js r170 + GLTFLoader (native load + SkeletonUtils-equivalent clone verification)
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
const OUT_DIR = path.join(ROOT_DIR, "models", "monsters");
const OUT_MANIFEST = path.join(OUT_DIR, "manifest_b.json");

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
// Math & Vector Helpers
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
  const a = (deg * Math.PI) / 180 / 2;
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
  for (let i = 0; i < 4; i++) {
    if (floors[i] === 0) joints[i] = 0;
  }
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
  if (buf.readUInt32LE(16) !== CHUNK_JSON) {
    throw new Error(`Missing JSON chunk: ${fullPath}`);
  }
  const gltf = JSON.parse(buf.subarray(20, 20 + jsonLen).toString("utf8"));
  const binHdr = 20 + jsonLen;
  const binLen = buf.readUInt32LE(binHdr);
  if (buf.readUInt32LE(binHdr + 4) !== CHUNK_BIN) {
    throw new Error(`Missing BIN chunk: ${fullPath}`);
  }
  const binOffsetInFile = binHdr + 8;
  return {
    fullPath,
    bytes: buf.length,
    gltf,
    bin: buf.subarray(binOffsetInFile, binOffsetInFile + binLen),
    binOffsetInFile,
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
    for (let c = 0; c < nc; c++) {
      out[i * nc + c] = readScalar(src.bin, eo + c * csz, acc.componentType, norm);
    }
  }
  return out;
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
// Shared Skinned Rest-Pose Baker
// ---------------------------------------------------------------------------
function bakeSkinnedPrimitive(src, prim, skinMats) {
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
    P[v * 3] = p[0];
    P[v * 3 + 1] = p[1];
    P[v * 3 + 2] = p[2];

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
  }

  const I = new Uint32Array(idx.length);
  for (let i = 0; i < idx.length; i++) I[i] = idx[i];
  return { pos: P, nrm: N, uv: Float64Array.from(uv), idx: I, jnt, wts, nV };
}

function getImageBuffer(src, imgIdx) {
  const bv = src.gltf.bufferViews[src.gltf.images[imgIdx].bufferView];
  return src.bin.subarray(bv.byteOffset || 0, (bv.byteOffset || 0) + bv.byteLength);
}

async function compressTexture(buf, { size = 1024, quality = 86, forcePng = false } = {}) {
  const meta = await sharp(buf).metadata();
  const hasAlpha = forcePng || Boolean(meta.hasAlpha);
  let pipeline = sharp(buf).resize(size, size, { fit: "inside", withoutEnlargement: true });
  let outBuf, mimeType;
  if (hasAlpha) {
    outBuf = await pipeline.png({ compressionLevel: 9, adaptiveFiltering: true }).toBuffer();
    mimeType = "image/png";
  } else {
    outBuf = await pipeline.flatten({ background: { r: 0, g: 0, b: 0 } }).jpeg({ quality, mozjpeg: true }).toBuffer();
    mimeType = "image/jpeg";
  }
  const outMeta = await sharp(outBuf).metadata();
  return {
    data: outBuf,
    mimeType,
    width: outMeta.width,
    height: outMeta.height,
    bytes: outBuf.length,
    origBytes: buf.length,
    origWidth: meta.width,
    origHeight: meta.height,
  };
}

// ---------------------------------------------------------------------------
// Meshoptimizer Decimation Helper (preserves UV seams, normals, borders & skinning)
// ---------------------------------------------------------------------------
function simplifyBakedMesh(mesh, targetRatio, { targetError = 0.02, lockBorder = true } = {}) {
  const srcTris = mesh.idx.length / 3;
  if (targetRatio >= 0.999) {
    return { ...mesh, simplified: false, error: 0 };
  }
  const nV = mesh.nV;
  const posF32 = new Float32Array(nV * 3);
  const attF32 = new Float32Array(nV * 5); // nx, ny, nz, u, v
  for (let v = 0; v < nV; v++) {
    posF32[v * 3] = mesh.pos[v * 3];
    posF32[v * 3 + 1] = mesh.pos[v * 3 + 1];
    posF32[v * 3 + 2] = mesh.pos[v * 3 + 2];
    attF32[v * 5] = mesh.nrm[v * 3];
    attF32[v * 5 + 1] = mesh.nrm[v * 3 + 1];
    attF32[v * 5 + 2] = mesh.nrm[v * 3 + 2];
    attF32[v * 5 + 3] = mesh.uv[v * 2];
    attF32[v * 5 + 4] = mesh.uv[v * 2 + 1];
  }
  const targetIndices = Math.max(12, Math.floor((srcTris * targetRatio)) * 3);
  const flags = lockBorder ? ["LockBorder"] : [];
  // Weight normals (0.5) & UVs (2.0) to protect UV seams and facial features cleanly
  const attrWeights = [0.5, 0.5, 0.5, 2.0, 2.0];
  let [newIdx, err] = MeshoptSimplifier.simplifyWithAttributes(
    mesh.idx,
    posF32,
    3,
    attF32,
    5,
    attrWeights,
    null,
    targetIndices,
    targetError,
    flags
  );

  // If LockBorder was slightly too strict to get near target, allow slightly higher error with LockBorder
  if (newIdx.length > targetIndices * 1.25 && targetError < 0.06) {
    const [retryIdx, retryErr] = MeshoptSimplifier.simplifyWithAttributes(
      mesh.idx,
      posF32,
      3,
      attF32,
      5,
      attrWeights,
      null,
      targetIndices,
      0.06,
      flags
    );
    if (retryIdx.length < newIdx.length) {
      newIdx = retryIdx;
      err = retryErr;
    }
  }

  // Drop any degenerate triangles just in case
  const cleanIdxList = [];
  for (let i = 0; i < newIdx.length; i += 3) {
    const a = newIdx[i], b = newIdx[i + 1], c = newIdx[i + 2];
    if (a === b || b === c || a === c) continue;
    cleanIdxList.push(a, b, c);
  }
  const cleanIdx = new Uint32Array(cleanIdxList);

  // Compact referenced vertices so we only store surviving verts with exact original attributes
  const [remap, uniqueCount] = MeshoptSimplifier.compactMesh(cleanIdx);
  const P = new Float64Array(uniqueCount * 3);
  const N = new Float64Array(uniqueCount * 3);
  const UV = new Float64Array(uniqueCount * 2);
  const J8 = new Uint8Array(uniqueCount * 4);
  const W8 = new Uint8Array(uniqueCount * 4);

  const missing = 0xffffffff;
  for (let oldV = 0; oldV < nV; oldV++) {
    const nv = remap[oldV];
    if (nv === missing) continue;
    P[nv * 3] = mesh.pos[oldV * 3];
    P[nv * 3 + 1] = mesh.pos[oldV * 3 + 1];
    P[nv * 3 + 2] = mesh.pos[oldV * 3 + 2];
    N[nv * 3] = mesh.nrm[oldV * 3];
    N[nv * 3 + 1] = mesh.nrm[oldV * 3 + 1];
    N[nv * 3 + 2] = mesh.nrm[oldV * 3 + 2];
    UV[nv * 2] = mesh.uv[oldV * 2];
    UV[nv * 2 + 1] = mesh.uv[oldV * 2 + 1];
    for (let k = 0; k < 4; k++) {
      J8[nv * 4 + k] = mesh.J8[oldV * 4 + k];
      W8[nv * 4 + k] = mesh.W8[oldV * 4 + k];
    }
  }

  return {
    ...mesh,
    pos: P,
    nrm: N,
    uv: UV,
    J8,
    W8,
    idx: cleanIdx,
    nV: uniqueCount,
    simplified: true,
    error: err,
  };
}

// ---------------------------------------------------------------------------
// Compact unused vertices (even when not simplified) & emit clean GLB
// ---------------------------------------------------------------------------
function compactMeshVertices(mesh) {
  const cleanIdxList = [];
  for (let i = 0; i < mesh.idx.length; i += 3) {
    const a = mesh.idx[i], b = mesh.idx[i + 1], c = mesh.idx[i + 2];
    if (a === b || b === c || a === c) continue;
    cleanIdxList.push(a, b, c);
  }
  const cleanIdx = new Uint32Array(cleanIdxList);
  const [remap, uniqueCount] = MeshoptSimplifier.compactMesh(cleanIdx);
  const P = new Float64Array(uniqueCount * 3);
  const N = new Float64Array(uniqueCount * 3);
  const UV = new Float64Array(uniqueCount * 2);
  const J8 = new Uint8Array(uniqueCount * 4);
  const W8 = new Uint8Array(uniqueCount * 4);
  const missing = 0xffffffff;
  for (let oldV = 0; oldV < mesh.nV; oldV++) {
    const nv = remap[oldV];
    if (nv === missing) continue;
    P[nv * 3] = mesh.pos[oldV * 3];
    P[nv * 3 + 1] = mesh.pos[oldV * 3 + 1];
    P[nv * 3 + 2] = mesh.pos[oldV * 3 + 2];
    N[nv * 3] = mesh.nrm[oldV * 3];
    N[nv * 3 + 1] = mesh.nrm[oldV * 3 + 1];
    N[nv * 3 + 2] = mesh.nrm[oldV * 3 + 2];
    UV[nv * 2] = mesh.uv[oldV * 2];
    UV[nv * 2 + 1] = mesh.uv[oldV * 2 + 1];
    for (let k = 0; k < 4; k++) {
      J8[nv * 4 + k] = mesh.J8[oldV * 4 + k];
      W8[nv * 4 + k] = mesh.W8[oldV * 4 + k];
    }
  }
  return { ...mesh, pos: P, nrm: N, uv: UV, J8, W8, idx: cleanIdx, nV: uniqueCount };
}

function buildIdentityRestGlb({
  sceneName,
  copyright,
  skeleton,
  bonePos,
  meshes,
  materials,
  textures,
  outPath,
}) {
  const bb = new BinBuilder();
  const out = {
    asset: {
      version: "2.0",
      generator: "optimize_forest_monsters_b.mjs",
      copyright,
    },
    scene: 0,
    scenes: [{ name: sceneName, nodes: [0] }],
    nodes: [],
    meshes: [],
    materials,
    textures: [],
    images: [],
    samplers: [{ magFilter: 9729, minFilter: 9987, wrapS: 10497, wrapT: 10497 }],
    skins: [],
    accessors: null,
    bufferViews: null,
    buffers: null,
  };

  let texBytes = 0;
  for (const t of textures) {
    const bv = bb.addView(t.data);
    out.images.push({ name: t.name, mimeType: t.mimeType, bufferView: bv });
    out.textures.push({ sampler: 0, source: out.images.length - 1, name: t.name });
    texBytes += t.data.length;
  }

  let totalVerts = 0;
  let totalTris = 0;
  for (const m of meshes) {
    const n = m.nV;
    const nI = m.idx.length;
    if (n > 65535) {
      throw new Error(`${sceneName} mesh ${m.name}: ${n} verts exceed UINT16 limit 65535`);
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
        const p = Math.fround(m.pos[i * 3 + c]);
        posBuf.writeFloatLE(p, i * 12 + c * 4);
        pmin[c] = Math.min(pmin[c], p);
        pmax[c] = Math.max(pmax[c], p);
        nrmBuf.writeFloatLE(Math.fround(m.nrm[i * 3 + c]), i * 12 + c * 4);
      }
      uvBuf.writeFloatLE(Math.fround(m.uv[i * 2]), i * 8);
      uvBuf.writeFloatLE(Math.fround(m.uv[i * 2 + 1]), i * 8 + 4);
      for (let c = 0; c < 4; c++) {
        jBuf[i * 4 + c] = m.J8[i * 4 + c];
        wBuf[i * 4 + c] = m.W8[i * 4 + c];
      }
    }
    for (let i = 0; i < nI; i++) idxBuf.writeUInt16LE(m.idx[i], i * 2);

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
      material: m.materialIndex,
    };

    out.meshes.push({ name: m.name, primitives: [prim] });
    totalVerts += n;
    totalTris += nI / 3;
  }

  // Node 0 = root container, nodes 1..N = identity-rest skeleton bones, nodes N+1.. = skinned meshes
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

  // Compute exact float32-accumulated rest world positions & exact IBMs (-restWorld translation)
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
  return { totalBytes, totalVerts, totalTris, texBytes, restWorld, gltf: out };
}

// ===========================================================================
// MODEL 1: RACHNERA (rachnera__monster_musume.glb -> models/monsters/rachnera.glb)
// ===========================================================================
const RACHNERA_SKELETON = [
  { name: "root", parent: -1 },        // 0
  { name: "hips", parent: 0 },         // 1 (spider thorax)
  { name: "abdomen", parent: 1 },      // 2
  { name: "spine", parent: 1 },        // 3
  { name: "chest", parent: 3 },        // 4
  { name: "neck", parent: 4 },         // 5
  { name: "head", parent: 5 },         // 6
  { name: "arm_L", parent: 4 },        // 7
  { name: "forearm_L", parent: 7 },    // 8
  { name: "arm_R", parent: 4 },        // 9
  { name: "forearm_R", parent: 9 },    // 10
  { name: "spleg_1_L", parent: 1 },    // 11
  { name: "spknee_1_L", parent: 11 },  // 12
  { name: "spleg_2_L", parent: 1 },    // 13
  { name: "spknee_2_L", parent: 13 },  // 14
  { name: "spleg_3_L", parent: 1 },    // 15
  { name: "spknee_3_L", parent: 15 },  // 16
  { name: "spleg_4_L", parent: 1 },    // 17
  { name: "spknee_4_L", parent: 17 },  // 18
  { name: "spleg_1_R", parent: 1 },    // 19
  { name: "spknee_1_R", parent: 19 },  // 20
  { name: "spleg_2_R", parent: 1 },    // 21
  { name: "spknee_2_R", parent: 21 },  // 22
  { name: "spleg_3_R", parent: 1 },    // 23
  { name: "spknee_3_R", parent: 23 },  // 24
  { name: "spleg_4_R", parent: 1 },    // 25
  { name: "spknee_4_R", parent: 25 },  // 26
];
const RACHNERA_J = Object.fromEntries(RACHNERA_SKELETON.map((b, i) => [b.name, i]));

const RACHNERA_BONE_SRC = {
  hips: "ROOT_01",
  abdomen: "Thorax_02",
  spine: "Spine_ROOT_04",
  chest: "Spine_03_06",
  neck: "Neck_07",
  head: "Head_08",
  arm_L: "Shoulder_L_015",
  forearm_L: "Elbow_L_016",
  arm_R: "Shoulder_R_040",
  forearm_R: "Elbow_R_041",
  spleg_1_L: "SP_Leg_1_L_rp_0109",
  spknee_1_L: "SP_Knee_1_L_rp_0110",
  spleg_2_L: "SP_Leg_2_L_rp_0117",
  spknee_2_L: "SP_Knee_2_L_rp_0118",
  spleg_3_L: "SP_Leg_3_L_rp_0125",
  spknee_3_L: "SP_Knee_3_L_rp_0126",
  spleg_4_L: "SP_Leg_4_L_rp_0133",
  spknee_4_L: "SP_Knee_4_L_rp_0134",
  spleg_1_R: "SP_Leg_1_R_rp_078",
  spknee_1_R: "SP_Knee_1_R_rp_079",
  spleg_2_R: "SP_Leg_2_R_rp_086",
  spknee_2_R: "SP_Knee_2_R_rp_087",
  spleg_3_R: "SP_Leg_3_R_rp_094",
  spknee_3_R: "SP_Knee_3_R_rp_095",
  spleg_4_R: "SP_Leg_4_R_rp_0102",
  spknee_4_R: "SP_Knee_4_R_rp_0103",
};

function mapRachneraJoint(name) {
  if (name === "_rootJoint") return "root";
  if (name === "ROOT_01") return "hips";
  if (name.startsWith("Thorax_")) return "abdomen";
  if (name === "Spine_ROOT_04" || name === "Spine_02_05") return "spine";
  if (name === "Spine_03_06" || name.startsWith("Boob_") || name.startsWith("Clavicle_")) return "chest";
  if (name === "Neck_07") return "neck";
  if (name.startsWith("Head_")) return "head";
  if (name === "Shoulder_L_015") return "arm_L";
  if (name === "Elbow_L_016" || name === "Forearm_L_017" || name.startsWith("Hand_L") ||
      name.includes("_L_02") || name.includes("_L_03") || name.includes("_L_END_0")) {
    if (!name.startsWith("SP_") && !name.startsWith("Foot_")) return "forearm_L";
  }
  if (name === "Shoulder_R_040") return "arm_R";
  if (name === "Elbow_R_041" || name === "Forearm_R_042" || name.startsWith("Hand_R") ||
      name.includes("_R_04") || name.includes("_R_05") || name.includes("_R_06") || name.includes("_R_END_0")) {
    if (!name.startsWith("SP_") && !name.startsWith("Foot_")) return "forearm_R";
  }
  // Seated human pelvis/legs ride on the spider thorax (hips)
  if (name.startsWith("Pelvis_") || name.startsWith("Leg_") || name.startsWith("Knee_") ||
      name.startsWith("Shin_") || name.startsWith("Foot_")) {
    return "hips";
  }
  // 8 spider legs (both _rp_ and _spring_ chains)
  const spLeg = name.match(/^SP_Leg_([1-4])_([LR])_/);
  if (spLeg) return `spleg_${spLeg[1]}_${spLeg[2]}`;
  const spKneeOrFoot = name.match(/^SP_(?:Knee|Foot)_([1-4])_([LR])_/);
  if (spKneeOrFoot) return `spknee_${spKneeOrFoot[1]}_${spKneeOrFoot[2]}`;
  const spEnd = name.match(/^SP_([1-4])_([LR])_END_/);
  if (spEnd) return `spknee_${spEnd[1]}_${spEnd[2]}`;
  return null;
}

async function optimizeRachnera() {
  const SRC_GLB = path.join(ROOT_DIR, "models", "rachnera__monster_musume.glb");
  const OUT_GLB = path.join(OUT_DIR, "rachnera.glb");
  const TARGET_HEIGHT = 2.60;
  const MAX_BYTES = 2_200_000;

  console.log(`\n[rachnera] Loading ${path.relative(ROOT_DIR, SRC_GLB)}...`);
  const src = loadGlb(SRC_GLB);
  const g = src.gltf;
  const { world: W, parent: nodeParent } = computeNodeWorlds(g);
  const skin = g.skins[0];
  const ibm = readAccessor(src, skin.inverseBindMatrices);
  const skinMats = skin.joints.map((ni, j) => mat4Mul(W[ni], ibm.subarray(j * 16, j * 16 + 16)));

  // Bake all 9 meshes in skinned rest pose
  const baked = g.meshes.map((mesh, mi) => {
    const prim = mesh.primitives[0];
    const b = bakeSkinnedPrimitive(src, prim, skinMats);
    b.name = mesh.name;
    b.materialIndex = prim.material;
    return b;
  });

  // Compute raw skinned rest bounds
  const mn = [Infinity, Infinity, Infinity];
  const mx = [-Infinity, -Infinity, -Infinity];
  for (const b of baked) {
    for (let i = 0; i < b.pos.length; i += 3) {
      for (let c = 0; c < 3; c++) {
        mn[c] = Math.min(mn[c], b.pos[i + c]);
        mx[c] = Math.max(mx[c], b.pos[i + c]);
      }
    }
  }
  const rawH = mx[1] - mn[1];
  const scale = TARGET_HEIGHT / rawH;
  const centerX = (mn[0] + mx[0]) * 0.5;
  const centerZ = (mn[2] + mx[2]) * 0.5;
  const minY = mn[1];
  console.log(
    `[rachnera]   raw bounds min=${JSON.stringify(v3r(mn))} max=${JSON.stringify(v3r(mx))} H=${rawH.toFixed(4)} -> scale=${scale.toFixed(6)} to ${TARGET_HEIGHT}m`
  );

  // Transform point helper: center XZ, ground minY=0, scale uniformly to 2.60m
  const xform = (x, y, z) => [(x - centerX) * scale, (y - minY) * scale, (z - centerZ) * scale];
  for (const b of baked) {
    for (let i = 0; i < b.pos.length; i += 3) {
      const p = xform(b.pos[i], b.pos[i + 1], b.pos[i + 2]);
      b.pos[i] = p[0];
      b.pos[i + 1] = p[1];
      b.pos[i + 2] = p[2];
    }
  }

  // Compute normalized joint world positions & map all 138 joints to 27 semantic bones
  const srcPosByName = {};
  skin.joints.forEach((ni) => {
    const w = W[ni];
    srcPosByName[g.nodes[ni].name] = xform(w[12], w[13], w[14]);
  });

  const bonePos = new Array(RACHNERA_SKELETON.length).fill(null);
  bonePos[RACHNERA_J.root] = [0, 0, 0];
  for (const [bn, srcName] of Object.entries(RACHNERA_BONE_SRC)) {
    if (!srcPosByName[srcName]) throw new Error(`[rachnera] Missing source joint ${srcName} for ${bn}`);
    bonePos[RACHNERA_J[bn]] = srcPosByName[srcName].slice();
  }

  // Orientation checks (+Z forward, +Y up, +X left, -X right)
  if (!(bonePos[RACHNERA_J.arm_L][0] > 0 && bonePos[RACHNERA_J.arm_R][0] < 0)) {
    throw new Error(`[rachnera] L/R orientation check failed`);
  }
  if (!(bonePos[RACHNERA_J.head][2] > bonePos[RACHNERA_J.abdomen][2])) {
    throw new Error(`[rachnera] +Z facing check failed: head Z=${bonePos[RACHNERA_J.head][2]} <= abdomen Z=${bonePos[RACHNERA_J.abdomen][2]}`);
  }

  const jointToClean = skin.joints.map((ni) => {
    let cur = ni;
    while (cur >= 0) {
      const m = mapRachneraJoint(g.nodes[cur].name);
      if (m) return RACHNERA_J[m];
      cur = nodeParent[cur];
    }
    return RACHNERA_J.hips;
  });

  // Fold weights & compact vertices
  let over4 = 0, maxLost = 0;
  const finalMeshes = baked.map((b) => {
    b.J8 = new Uint8Array(b.nV * 4);
    b.W8 = new Uint8Array(b.nV * 4);
    for (let v = 0; v < b.nV; v++) {
      const pairs = [];
      for (let k = 0; k < 4; k++) {
        const w = b.wts[v * 4 + k];
        if (w <= 0) continue;
        pairs.push([jointToClean[b.jnt[v * 4 + k]], w]);
      }
      const q = quantizeWeightsU8(pairs);
      if (q.lost > 0) {
        over4++;
        maxLost = Math.max(maxLost, q.lost);
      }
      b.J8.set(q.j, v * 4);
      b.W8.set(q.w, v * 4);
    }
    return compactMeshVertices(b);
  });
  console.log(`[rachnera]   weights folded to ${RACHNERA_SKELETON.length} bones: >4 infl=${over4} (maxDropped=${(maxLost * 100).toFixed(3)}%)`);

  // Compress 3x 2048^2 PNGs -> 1024^2 (JPEG q86 for opaque img[0], img[1]; PNG for RGBA img[2])
  const texNames = ["rachnera_mat02_base", "rachnera_mat01_base", "rachnera_mat03_alpha"];
  const textures = [];
  for (let i = 0; i < g.images.length; i++) {
    const rawBuf = getImageBuffer(src, i);
    const res = await compressTexture(rawBuf, { size: 1024, quality: 86, forcePng: i === 2 });
    textures.push({ name: texNames[i], ...res });
    console.log(
      `[rachnera]   tex[${i}] ${texNames[i]} ${res.origWidth}x${res.origHeight} (${(res.origBytes / 1024).toFixed(0)} KB) -> ${res.width}x${res.height} ${res.mimeType} (${(res.bytes / 1024).toFixed(1)} KB)`
    );
  }

  // Strip KHR_materials_unlit -> clean standard lit PBR materials
  const materials = [
    {
      name: "MAT_02",
      doubleSided: true,
      alphaMode: "OPAQUE",
      pbrMetallicRoughness: {
        baseColorTexture: { index: 0 },
        roughnessFactor: 0.72,
        metallicFactor: 0.06,
      },
    },
    {
      name: "MAT_EYES",
      doubleSided: true,
      alphaMode: "OPAQUE",
      emissiveTexture: { index: 0 },
      emissiveFactor: [0.28, 0.28, 0.28],
      pbrMetallicRoughness: {
        baseColorTexture: { index: 0 },
        roughnessFactor: 0.72,
        metallicFactor: 0.06,
      },
    },
    {
      name: "MAT_01",
      doubleSided: true,
      alphaMode: "OPAQUE",
      pbrMetallicRoughness: {
        baseColorTexture: { index: 1 },
        roughnessFactor: 0.72,
        metallicFactor: 0.06,
      },
    },
    {
      name: "MAT_03",
      doubleSided: true,
      alphaMode: "BLEND",
      pbrMetallicRoughness: {
        baseColorTexture: { index: 2 },
        roughnessFactor: 0.72,
        metallicFactor: 0.06,
      },
    },
  ];

  const built = buildIdentityRestGlb({
    sceneName: "Rachnera",
    copyright: "Rachnera ~ Monster Musume by bucchm (Sketchfab), CC-BY-4.0",
    skeleton: RACHNERA_SKELETON,
    bonePos,
    meshes: finalMeshes,
    materials,
    textures,
    outPath: OUT_GLB,
  });

  console.log(
    `[rachnera] Wrote ${path.relative(ROOT_DIR, OUT_GLB)}: ${(built.totalBytes / 1e6).toFixed(3)} MB (${built.totalBytes} B), ${built.totalVerts} verts, ${built.totalTris} tris, ${RACHNERA_SKELETON.length} bones`
  );

  return {
    id: "rachnera",
    file: "rachnera.glb",
    source: "rachnera__monster_musume.glb",
    outPath: OUT_GLB,
    targetHeight: TARGET_HEIGHT,
    maxBytes: MAX_BYTES,
    skeleton: RACHNERA_SKELETON,
    built,
    meshes: finalMeshes,
    textures,
    materials,
  };
}

// ===========================================================================
// MODEL 2: MIIA (miia__monster_musume.glb -> models/monsters/miia.glb)
// ===========================================================================
const MIIA_SKELETON = [
  { name: "root", parent: -1 },      // 0
  { name: "hips", parent: 0 },       // 1
  { name: "spine", parent: 1 },      // 2
  { name: "chest", parent: 2 },      // 3
  { name: "neck", parent: 3 },       // 4
  { name: "head", parent: 4 },       // 5
  { name: "arm_L", parent: 3 },      // 6
  { name: "forearm_L", parent: 6 },  // 7
  { name: "arm_R", parent: 3 },      // 8
  { name: "forearm_R", parent: 8 },  // 9
  { name: "tail_1", parent: 1 },     // 10
  { name: "tail_2", parent: 10 },    // 11
  { name: "tail_3", parent: 11 },    // 12
  { name: "tail_4", parent: 12 },    // 13
  { name: "tail_5", parent: 13 },    // 14
  { name: "tail_6", parent: 14 },    // 15
  { name: "tail_7", parent: 15 },    // 16
  { name: "tail_8", parent: 16 },    // 17
  { name: "tail_9", parent: 17 },    // 18
  { name: "tail_10", parent: 18 },   // 19
];
const MIIA_J = Object.fromEntries(MIIA_SKELETON.map((b, i) => [b.name, i]));

const MIIA_BONE_SRC = {
  hips: "ROOT_00",
  spine: "Torso1_01",
  chest: "Torso2_02",
  neck: "Neck_03",
  head: "Head_04",
  arm_L: "Shoulder_L_070",
  forearm_L: "Elbow_L_071",
  arm_R: "Shoulder_R_0100",
  forearm_R: "Elbow_R_0101",
  tail_1: "Tail_ROOT_0155",
  tail_2: "Tail3_0158",
  tail_3: "Tail6_0161",
  tail_4: "Tail9_0164",
  tail_5: "Tail13_0168",
  tail_6: "Tail17_0172",
  tail_7: "Tail21_0176",
  tail_8: "Tail24_0179",
  tail_9: "Tail27_0182",
  tail_10: "Tail31_0186",
};

function mapMiiaJoint(name) {
  if (name === "_rootJoint") return "root";
  if (name === "ROOT_00" || name.startsWith("Skirt")) return "hips";
  if (name === "Torso1_01") return "spine";
  if (name === "Torso2_02" || name.startsWith("Boob_") || name.startsWith("ShirtKnot_") || name.startsWith("Clavicle_")) {
    return "chest";
  }
  if (name === "Neck_03") return "neck";
  if (name.startsWith("Head_") || name.startsWith("Ear_") || name.startsWith("Hair") || name.startsWith("Clip_")) {
    return "head";
  }
  if (name === "Shoulder_L_070") return "arm_L";
  if (name === "Elbow_L_071" || name === "Forearm_L_072" || name.startsWith("Hand_L") ||
      /^(Pinky|Ring|Middle|Index|Thumb).*_L_/.test(name)) {
    return "forearm_L";
  }
  if (name === "Shoulder_R_0100") return "arm_R";
  if (name === "Elbow_R_0101" || name === "Forearm_R_0102" || name.startsWith("Hand_R") ||
      /^(Pinky|Ring|Middle|Index|Thumb).*_R_/.test(name)) {
    return "forearm_R";
  }
  if (name === "Tail_ROOT_0155") return "tail_1";
  const tm = name.match(/^Tail(\d+)_/);
  if (tm) {
    const idx = Number(tm[1]);
    if (idx <= 2) return "tail_1";
    if (idx <= 5) return "tail_2";
    if (idx <= 8) return "tail_3";
    if (idx <= 12) return "tail_4";
    if (idx <= 16) return "tail_5";
    if (idx <= 20) return "tail_6";
    if (idx <= 23) return "tail_7";
    if (idx <= 26) return "tail_8";
    if (idx <= 30) return "tail_9";
    return "tail_10";
  }
  return null;
}

// Per-mesh decimation ratios for Miia (71,492 -> ~34,000 tris: crisp face/tail, clean hair/clothes/body)
const MIIA_DECIMATE_RATIOS = {
  0: 0.72, // "0" (face/head): 7,508 -> ~5,400 tris
  1: 0.70, // "Ears_SNKBody_AiSMAT_0": 1,696 -> ~1,180 tris
  2: 0.42, // "Hair_SNKHair_AiSMAT_0": 21,676 -> ~9,100 tris
  3: 0.48, // "Clothes_SNKClothes_AiSMAT_0": 13,304 -> ~6,380 tris
  4: 0.40, // "Body_SNKBody_AiSMAT_0": 24,188 -> ~9,670 tris
  5: 0.82, // "Body_SNKTail_AiSMAT_0": 3,120 -> ~2,550 tris
};

async function optimizeMiia() {
  const SRC_GLB = path.join(ROOT_DIR, "models", "miia__monster_musume.glb");
  const OUT_GLB = path.join(OUT_DIR, "miia.glb");
  const TARGET_HEIGHT = 2.15;
  const MAX_BYTES = 2_400_000;

  console.log(`\n[miia] Loading ${path.relative(ROOT_DIR, SRC_GLB)}...`);
  const src = loadGlb(SRC_GLB);
  const g = src.gltf;
  const { world: W, parent: nodeParent } = computeNodeWorlds(g);
  const skin = g.skins[0];
  const ibm = readAccessor(src, skin.inverseBindMatrices);
  const skinMats = skin.joints.map((ni, j) => mat4Mul(W[ni], ibm.subarray(j * 16, j * 16 + 16)));

  // Bake all 6 meshes in skinned rest pose (DROPPING all 18 morph targets!)
  const baked = g.meshes.map((mesh, mi) => {
    const prim = mesh.primitives[0];
    const b = bakeSkinnedPrimitive(src, prim, skinMats);
    b.name = mesh.name;
    b.meshIdx = mi;
    b.materialIndex = prim.material;
    return b;
  });

  // Compute raw skinned rest bounds & torso XZ center (ROOT_00)
  const mn = [Infinity, Infinity, Infinity];
  const mx = [-Infinity, -Infinity, -Infinity];
  for (const b of baked) {
    for (let i = 0; i < b.pos.length; i += 3) {
      for (let c = 0; c < 3; c++) {
        mn[c] = Math.min(mn[c], b.pos[i + c]);
        mx[c] = Math.max(mx[c], b.pos[i + c]);
      }
    }
  }
  const rootJointNode = skin.joints.find((ni) => g.nodes[ni].name === "ROOT_00");
  if (rootJointNode === undefined) throw new Error("[miia] Missing ROOT_00 joint");
  const rootW = W[rootJointNode];
  const torsoCenterX = rootW[12];
  const torsoCenterZ = rootW[14];
  const minY = mn[1];
  const rawH = mx[1] - mn[1];
  const scale = TARGET_HEIGHT / rawH;
  console.log(
    `[miia]   raw bounds min=${JSON.stringify(v3r(mn))} max=${JSON.stringify(v3r(mx))} H=${rawH.toFixed(4)} -> scale=${scale.toFixed(6)} to ${TARGET_HEIGHT}m (torso XZ anchor=[${torsoCenterX.toFixed(4)}, ${torsoCenterZ.toFixed(4)}])`
  );

  // Transform point helper: torso anchored at XZ=(0,0), minY=0, uniform scale to 2.15m
  const xform = (x, y, z) => [(x - torsoCenterX) * scale, (y - minY) * scale, (z - torsoCenterZ) * scale];
  for (const b of baked) {
    for (let i = 0; i < b.pos.length; i += 3) {
      const p = xform(b.pos[i], b.pos[i + 1], b.pos[i + 2]);
      b.pos[i] = p[0];
      b.pos[i + 1] = p[1];
      b.pos[i + 2] = p[2];
    }
  }

  // Compute normalized joint world positions & map all 191 joints to 20 semantic bones
  const srcPosByName = {};
  skin.joints.forEach((ni) => {
    const w = W[ni];
    srcPosByName[g.nodes[ni].name] = xform(w[12], w[13], w[14]);
  });

  const bonePos = new Array(MIIA_SKELETON.length).fill(null);
  bonePos[MIIA_J.root] = [0, 0, 0];
  for (const [bn, srcName] of Object.entries(MIIA_BONE_SRC)) {
    if (!srcPosByName[srcName]) throw new Error(`[miia] Missing source joint ${srcName} for ${bn}`);
    bonePos[MIIA_J[bn]] = srcPosByName[srcName].slice();
  }

  // Orientation checks (+Z forward, +Y up, +X left, -X right, tail trails -Z)
  if (!(bonePos[MIIA_J.arm_L][0] > 0 && bonePos[MIIA_J.arm_R][0] < 0)) {
    throw new Error(`[miia] L/R orientation check failed: arm_L=${JSON.stringify(bonePos[MIIA_J.arm_L])} arm_R=${JSON.stringify(bonePos[MIIA_J.arm_R])}`);
  }
  if (!(bonePos[MIIA_J.tail_6][2] < -2.0 && bonePos[MIIA_J.head][2] > bonePos[MIIA_J.tail_6][2])) {
    throw new Error(`[miia] +Z facing check failed: head Z=${bonePos[MIIA_J.head][2]} tail_6 Z=${bonePos[MIIA_J.tail_6][2]}`);
  }

  const jointToClean = skin.joints.map((ni) => {
    let cur = ni;
    while (cur >= 0) {
      const m = mapMiiaJoint(g.nodes[cur].name);
      if (m) return MIIA_J[m];
      cur = nodeParent[cur];
    }
    return MIIA_J.hips;
  });

  // Fold weights first, then decimate per primitive with MeshoptSimplifier!
  let over4 = 0, maxLost = 0;
  const finalMeshes = [];
  for (const b of baked) {
    b.J8 = new Uint8Array(b.nV * 4);
    b.W8 = new Uint8Array(b.nV * 4);
    for (let v = 0; v < b.nV; v++) {
      const pairs = [];
      for (let k = 0; k < 4; k++) {
        const w = b.wts[v * 4 + k];
        if (w <= 0) continue;
        pairs.push([jointToClean[b.jnt[v * 4 + k]], w]);
      }
      const q = quantizeWeightsU8(pairs);
      if (q.lost > 0) {
        over4++;
        maxLost = Math.max(maxLost, q.lost);
      }
      b.J8.set(q.j, v * 4);
      b.W8.set(q.w, v * 4);
    }

    const srcTris = b.idx.length / 3;
    const ratio = MIIA_DECIMATE_RATIOS[b.meshIdx] ?? 0.5;
    const sim = simplifyBakedMesh(b, ratio, { targetError: 0.025, lockBorder: true });
    console.log(
      `[miia]   mesh[${b.meshIdx}] ${b.name.padEnd(28)}: ${String(b.nV).padStart(5)}v/${String(srcTris).padStart(5)}t -> ${String(sim.nV).padStart(5)}v/${String(sim.idx.length / 3).padStart(5)}t (err=${sim.error.toExponential(2)})`
    );
    finalMeshes.push(sim);
  }
  console.log(`[miia]   weights folded to ${MIIA_SKELETON.length} bones: >4 infl=${over4} (maxDropped=${(maxLost * 100).toFixed(3)}%)`);

  // Compress 5x 2048^2 RGB PNGs -> 1024^2 JPEG q86 (all 5 verified opaque RGB, no alpha)
  const texSpecs = [
    { name: "miia_body_base", size: 1024, quality: 86 },
    { name: "miia_body_emissive", size: 512, quality: 86 },
    { name: "miia_hair_base", size: 1024, quality: 86 },
    { name: "miia_clothes_base", size: 1024, quality: 86 },
    { name: "miia_tail_base", size: 1024, quality: 86 },
  ];
  const textures = [];
  for (let i = 0; i < g.images.length; i++) {
    const rawBuf = getImageBuffer(src, i);
    const res = await compressTexture(rawBuf, texSpecs[i]);
    textures.push({ name: texSpecs[i].name, ...res });
    console.log(
      `[miia]   tex[${i}] ${texSpecs[i].name.padEnd(18)} ${res.origWidth}x${res.origHeight} (${(res.origBytes / 1024).toFixed(0)} KB) -> ${res.width}x${res.height} ${res.mimeType} (${(res.bytes / 1024).toFixed(1)} KB)`
    );
  }

  // Strip KHR_materials_unlit & KHR_materials_emissive_strength -> clean lit standard PBR
  const materials = [
    {
      name: "SNKBody_AiSMAT",
      doubleSided: true,
      alphaMode: "OPAQUE",
      emissiveTexture: { index: 1 },
      emissiveFactor: [0.35, 0.35, 0.35],
      pbrMetallicRoughness: {
        baseColorTexture: { index: 0 },
        roughnessFactor: 0.70,
        metallicFactor: 0.05,
      },
    },
    {
      name: "SNKHair_AiSMAT",
      doubleSided: true,
      alphaMode: "OPAQUE",
      pbrMetallicRoughness: {
        baseColorTexture: { index: 2 },
        roughnessFactor: 0.70,
        metallicFactor: 0.05,
      },
    },
    {
      name: "SNKClothes_AiSMAT",
      doubleSided: true,
      alphaMode: "OPAQUE",
      pbrMetallicRoughness: {
        baseColorTexture: { index: 3 },
        roughnessFactor: 0.70,
        metallicFactor: 0.05,
      },
    },
    {
      name: "SNKTail_AiSMAT",
      doubleSided: true,
      alphaMode: "OPAQUE",
      pbrMetallicRoughness: {
        baseColorTexture: { index: 4 },
        roughnessFactor: 0.70,
        metallicFactor: 0.05,
      },
    },
  ];

  const built = buildIdentityRestGlb({
    sceneName: "Miia",
    copyright: "Miia ~ Monster Musume by bucchm (Sketchfab), CC-BY-4.0",
    skeleton: MIIA_SKELETON,
    bonePos,
    meshes: finalMeshes,
    materials,
    textures,
    outPath: OUT_GLB,
  });

  console.log(
    `[miia] Wrote ${path.relative(ROOT_DIR, OUT_GLB)}: ${(built.totalBytes / 1e6).toFixed(3)} MB (${built.totalBytes} B), ${built.totalVerts} verts, ${built.totalTris} tris, ${MIIA_SKELETON.length} bones`
  );

  return {
    id: "miia",
    file: "miia.glb",
    source: "miia__monster_musume.glb",
    outPath: OUT_GLB,
    targetHeight: TARGET_HEIGHT,
    maxBytes: MAX_BYTES,
    skeleton: MIIA_SKELETON,
    built,
    meshes: finalMeshes,
    textures,
    materials,
  };
}

// ===========================================================================
// VERIFICATION: Structural + Sharp Decode + Vendored Three.js r170 + Clone + Kinematics
// ===========================================================================
async function verifyWithThreeR170(glbPath, expectedMeshes, expectedBones) {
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

    let skinnedMeshes = 0;
    let stdMats = 0;
    const foundBoneNames = [];
    let ibmNan = 0;
    gltf.scene.updateMatrixWorld(true);

    gltf.scene.traverse((obj) => {
      if (obj.isBone) foundBoneNames.push(obj.name);
      if (obj.isSkinnedMesh) {
        skinnedMeshes++;
        if (obj.material?.isMeshStandardMaterial) stdMats++;
        if (obj.skeleton?.boneInverses) {
          for (const inv of obj.skeleton.boneInverses) {
            for (const el of inv.elements) {
              if (!Number.isFinite(el)) ibmNan++;
            }
          }
        }
      }
    });

    // SkeletonUtils.clone equivalent verification (exact Three.js SkeletonUtils algorithm)
    const sourceLookup = new Map();
    const cloneLookup = new Map();
    const clone = gltf.scene.clone(true);

    const parallelTraverse = (a, b, cb) => {
      cb(a, b);
      for (let i = 0; i < a.children.length; i++) {
        parallelTraverse(a.children[i], b.children[i], cb);
      }
    };
    parallelTraverse(gltf.scene, clone, (srcNode, clnNode) => {
      sourceLookup.set(clnNode, srcNode);
      cloneLookup.set(srcNode, clnNode);
    });

    let clonedSkinnedCount = 0;
    let cloneBoneMatrixNan = 0;
    clone.traverse((node) => {
      if (!node.isSkinnedMesh) return;
      const srcMesh = sourceLookup.get(node);
      const srcBones = srcMesh.skeleton.bones;
      const clnBones = srcBones.map((b) => cloneLookup.get(b));
      const clnInverses = srcMesh.skeleton.boneInverses.map((m) => m.clone());
      node.bind(new THREE.Skeleton(clnBones, clnInverses), srcMesh.bindMatrix.clone());
      clonedSkinnedCount++;
    });

    clone.updateMatrixWorld(true);
    // Rotate a cloned bone (head) and confirm source bone is untouched & boneMatrices stay finite
    const srcHead = gltf.scene.getObjectByName("head");
    const clnHead = clone.getObjectByName("head");
    if (clnHead) clnHead.rotation.y = 0.4;
    clone.updateMatrixWorld(true);
    let cloneIndependent = Boolean(srcHead && clnHead && srcHead !== clnHead && Math.abs(srcHead.rotation.y) < 1e-6);

    clone.traverse((node) => {
      if (!node.isSkinnedMesh) return;
      node.skeleton.update();
      for (let i = 0; i < node.skeleton.boneMatrices.length; i++) {
        if (!Number.isFinite(node.skeleton.boneMatrices[i])) cloneBoneMatrixNan++;
      }
    });

    const bonesMatch =
      foundBoneNames.length === expectedBones.length &&
      expectedBones.every((name, idx) => foundBoneNames[idx] === name);

    return {
      ok:
        skinnedMeshes === expectedMeshes &&
        stdMats === expectedMeshes &&
        bonesMatch &&
        ibmNan === 0 &&
        clonedSkinnedCount === expectedMeshes &&
        cloneBoneMatrixNan === 0 &&
        cloneIndependent,
      threeRevision: THREE.REVISION,
      skinnedMeshes,
      standardMaterials: stdMats,
      bones: foundBoneNames.length,
      bonesMatch,
      ibmNan,
      clonedSkinnedCount,
      cloneBoneMatrixNan,
      cloneIndependent,
    };
  } finally {
    hooks.deregister();
    if (origCreateImageBitmap === undefined) delete globalThis.createImageBitmap;
    else globalThis.createImageBitmap = origCreateImageBitmap;
  }
}

async function verifyOutput(entry) {
  const { id, outPath, targetHeight, maxBytes, skeleton } = entry;
  console.log(`\n[verify:${id}] Verifying ${path.relative(ROOT_DIR, outPath)}...`);
  const fails = [];
  const check = (ok, msg) => {
    if (!ok) fails.push(`[${id}] ${msg}`);
    return ok;
  };

  const src = loadGlb(outPath);
  const g = src.gltf;

  // 1) File size & extension hygiene
  check(src.bytes <= maxBytes, `size ${src.bytes} B exceeds max ${maxBytes} B`);
  check(g.extensionsUsed === undefined, `extensionsUsed must be omitted, got ${JSON.stringify(g.extensionsUsed)}`);
  check(g.extensionsRequired === undefined, `extensionsRequired must be omitted, got ${JSON.stringify(g.extensionsRequired)}`);
  const rawJson = JSON.stringify(g);
  check(!rawJson.includes("KHR_materials_unlit"), `KHR_materials_unlit still present`);

  // 2) Zero NaN / Infinity across all accessors
  let nanCount = 0;
  g.accessors.forEach((_, i) => {
    const d = readAccessor(src, i);
    for (const x of d) {
      if (!Number.isFinite(x)) nanCount++;
    }
  });
  check(nanCount === 0, `NaN/Inf found in accessors: ${nanCount}`);

  // 3) Skeleton & identity-rest check
  const skin = g.skins[0];
  const nJ = skin.joints.length;
  check(nJ === skeleton.length, `joint count ${nJ} != ${skeleton.length}`);
  const jointNode = skin.joints;
  const nodeToBone = new Map(jointNode.map((n, i) => [n, i]));
  const boneParent = new Array(nJ).fill(-1);
  jointNode.forEach((n, i) =>
    (g.nodes[n].children || []).forEach((c) => {
      if (nodeToBone.has(c)) boneParent[nodeToBone.get(c)] = i;
    })
  );
  const boneT = jointNode.map((n) => g.nodes[n].translation || [0, 0, 0]);
  const boneName = jointNode.map((n) => g.nodes[n].name);
  const B = Object.fromEntries(boneName.map((n, i) => [n, i]));

  jointNode.forEach((n, i) => {
    const r = g.nodes[n].rotation || [0, 0, 0, 1];
    check(r[0] === 0 && r[1] === 0 && r[2] === 0 && r[3] === 1, `bone ${boneName[i]} non-identity rest rotation`);
    check(!g.nodes[n].scale, `bone ${boneName[i]} has scale`);
    check(boneName[i] === skeleton[i].name, `bone[${i}] name ${boneName[i]} != ${skeleton[i].name}`);
  });

  const ibm = readAccessor(src, skin.inverseBindMatrices);
  function poseWorlds(rot = {}) {
    const wm = new Array(nJ);
    const order = [];
    const seen = new Set();
    const visit = (i) => {
      if (seen.has(i)) return;
      if (boneParent[i] >= 0) visit(boneParent[i]);
      seen.add(i);
      order.push(i);
    };
    for (let i = 0; i < nJ; i++) visit(i);
    for (const i of order) {
      const q = rot[boneName[i]] || [0, 0, 0, 1];
      const local = mat4FromTRS(boneT[i], q);
      wm[i] = boneParent[i] < 0 ? local : mat4Mul(wm[boneParent[i]], local);
    }
    return wm;
  }
  function skinMatrices(wm) {
    return wm.map((m, i) => mat4Mul(m, ibm.subarray(i * 16, i * 16 + 16)));
  }

  // 4) Primitives, weights, normals, morphs, TEXCOORD check
  const prims = [];
  let totalVerts = 0, totalTris = 0, jointOOR = 0, wSumBad = 0, nBad = 0, maxNErr = 0;
  g.meshes.forEach((mesh) => {
    mesh.primitives.forEach((p) => {
      check(!p.targets || p.targets.length === 0, `${mesh.name}: morph targets still present`);
      check(!p.attributes.TEXCOORD_1 && !p.attributes.TEXCOORD_2, `${mesh.name}: extra TEXCOORD still present`);
      check(g.accessors[p.indices].componentType === COMP_USHORT, `${mesh.name}: indices not UINT16`);
      check(g.accessors[p.attributes.JOINTS_0].componentType === COMP_UBYTE, `${mesh.name}: JOINTS_0 not UBYTE`);
      const wa = g.accessors[p.attributes.WEIGHTS_0];
      check(wa.componentType === COMP_UBYTE && wa.normalized, `${mesh.name}: WEIGHTS_0 not normalized UBYTE`);

      const pos = readAccessor(src, p.attributes.POSITION);
      const nrm = readAccessor(src, p.attributes.NORMAL);
      const jr = readAccessor(src, p.attributes.JOINTS_0, { raw: true });
      const wr = readAccessor(src, p.attributes.WEIGHTS_0, { raw: true });
      const idx = readAccessor(src, p.indices);
      const n = pos.length / 3;
      for (const x of idx) {
        if (x >= n) fails.push(`[${id}] ${mesh.name}: index ${x} >= ${n}`);
      }
      for (let v = 0; v < n; v++) {
        let s = 0;
        for (let k = 0; k < 4; k++) {
          if (jr[v * 4 + k] >= nJ) jointOOR++;
          s += wr[v * 4 + k];
        }
        if (s !== 255) wSumBad++;
        const nl = Math.hypot(nrm[v * 3], nrm[v * 3 + 1], nrm[v * 3 + 2]);
        maxNErr = Math.max(maxNErr, Math.abs(nl - 1));
        if (Math.abs(nl - 1) > 1e-3) nBad++;
      }
      totalVerts += n;
      totalTris += idx.length / 3;
      prims.push({ mesh: mesh.name, pos, idx, jr, wr, n });
    });
  });
  check(jointOOR === 0, `JOINTS_0 out of range: ${jointOOR}`);
  check(wSumBad === 0, `WEIGHTS_0 sums != 255: ${wSumBad}`);
  check(nBad === 0, `non-unit normals: ${nBad}`);

  // 5) Sharp decode verification of all embedded images
  let imagesDecoded = 0;
  for (let i = 0; i < g.images.length; i++) {
    const imgBuf = getImageBuffer(src, i);
    const meta = await sharp(imgBuf).metadata();
    if (meta.width > 0 && meta.height > 0) imagesDecoded++;
  }
  check(imagesDecoded === g.images.length, `image decode ${imagesDecoded}/${g.images.length}`);

  // 6) Bind-pose CPU skinning & bounds check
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
    for (let i = 0; i < p.n * 3; i++) {
      maxBindErr = Math.max(maxBindErr, Math.abs(rest[pi][i] - p.pos[i]));
    }
    for (let v = 0; v < p.n; v++) {
      for (let c = 0; c < 3; c++) {
        const val = rest[pi][v * 3 + c];
        bMin[c] = Math.min(bMin[c], val);
        bMax[c] = Math.max(bMax[c], val);
      }
    }
  });
  const actualHeight = bMax[1] - bMin[1];
  check(maxBindErr < 1e-4, `maxBindErr ${maxBindErr}`);
  check(bMin[1] >= -0.08 && bMin[1] <= 0.08, `minY ${bMin[1]} outside [-0.08, +0.08]`);
  check(Math.abs(actualHeight - targetHeight) < 0.02, `height ${actualHeight.toFixed(4)} != target ${targetHeight}`);

  // 7) Live kinematic articulation check
  const disp = (a, b, v) => Math.hypot(a[v * 3] - b[v * 3], a[v * 3 + 1] - b[v * 3 + 1], a[v * 3 + 2] - b[v * 3 + 2]);
  const weightOn = (p, v, set) => {
    let s = 0;
    for (let k = 0; k < 4; k++) if (set.has(p.jr[v * 4 + k])) s += p.wr[v * 4 + k];
    return s;
  };
  let kinematicSummary = {};
  if (id === "rachnera") {
    const posed = skinAll({
      spleg_1_L: quatAxisAngle([0, 0, 1], 25),
      spknee_1_L: quatAxisAngle([0, 0, 1], -20),
      abdomen: quatAxisAngle([1, 0, 0], -15),
    });
    const movedSet = new Set([B.spleg_1_L, B.spknee_1_L, B.abdomen]);
    const headSet = new Set([B.head]);
    let legSwing = 0, headLeak = 0;
    prims.forEach((p, pi) => {
      for (let v = 0; v < p.n; v++) {
        const d = disp(posed[pi], rest[pi], v);
        if (weightOn(p, v, movedSet) > 128) legSwing = Math.max(legSwing, d);
        if (weightOn(p, v, headSet) === 255) headLeak = Math.max(headLeak, d);
      }
    });
    check(legSwing > 0.25, `spider leg swing too small: ${legSwing}`);
    check(headLeak === 0, `head leak during spider leg pose: ${headLeak}`);
    kinematicSummary = { spiderLeg1SwingM: r4(legSwing), headLeak };
  } else {
    // Miia tail slither
    const rot = {};
    for (let t = 1; t <= 10; t++) {
      rot[`tail_${t}`] = quatAxisAngle([0, 1, 0], t % 2 === 1 ? 15 : -15);
    }
    const posed = skinAll(rot);
    const tailSet = new Set([
      B.tail_1, B.tail_2, B.tail_3, B.tail_4, B.tail_5,
      B.tail_6, B.tail_7, B.tail_8, B.tail_9, B.tail_10,
    ]);
    const headSet = new Set([B.head]);
    let tailSwing = 0, headLeak = 0;
    prims.forEach((p, pi) => {
      for (let v = 0; v < p.n; v++) {
        const d = disp(posed[pi], rest[pi], v);
        if (weightOn(p, v, tailSet) > 128) tailSwing = Math.max(tailSwing, d);
        if (weightOn(p, v, headSet) === 255) headLeak = Math.max(headLeak, d);
      }
    });
    check(tailSwing > 0.3, `tail swing too small: ${tailSwing}`);
    check(headLeak === 0, `head leak during tail slither: ${headLeak}`);
    kinematicSummary = { tailMaxSwingM: r4(tailSwing), headLeak };
  }

  // 8) Three.js r170 GLTFLoader + SkeletonUtils-clone verification
  const threeRep = await verifyWithThreeR170(outPath, g.meshes.length, skeleton.map((b) => b.name));
  check(threeRep.ok, `Three.js r${threeRep.threeRevision} verification failed: ${JSON.stringify(threeRep)}`);

  console.log(
    `[verify:${id}] size=${(src.bytes / 1e6).toFixed(3)} MB (max ${(maxBytes / 1e6).toFixed(1)} MB), ${totalVerts}v/${totalTris}t, minY=${bMin[1].toFixed(4)}m, H=${actualHeight.toFixed(4)}m, NaN=${nanCount}, bindErr=${maxBindErr.toExponential(2)}, threeR${threeRep.threeRevision}=${threeRep.ok ? "PASS" : "FAIL"}, clone=${threeRep.cloneIndependent ? "PASS" : "FAIL"}`
  );

  return {
    failures: fails,
    bounds: { min: v3r(bMin), max: v3r(bMax), size: v3r([bMax[0] - bMin[0], bMax[1] - bMin[1], bMax[2] - bMin[2]]) },
    summary: {
      bytes: src.bytes,
      verts: totalVerts,
      tris: totalTris,
      nanInf: nanCount,
      maxBindErr,
      maxNormalLenErr: r6(maxNErr),
      imagesDecoded: `${imagesDecoded}/${g.images.length}`,
      kinematics: kinematicSummary,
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

  const rachnera = await optimizeRachnera();
  const miia = await optimizeMiia();

  // Check Miia tri count target (28,000 - 38,000)
  const extraFails = [];
  if (miia.built.totalTris < 28000 || miia.built.totalTris > 38000) {
    extraFails.push(`[miia] totalTris ${miia.built.totalTris} outside target [28000, 38000]`);
  }

  const verR = await verifyOutput(rachnera);
  const verM = await verifyOutput(miia);
  const allFails = [...extraFails, ...verR.failures, ...verM.failures];

  const makeManifestEntry = (entry, ver) => ({
    id: entry.id,
    file: entry.file,
    source: entry.source,
    bytes: entry.built.totalBytes,
    sizeMB: r4(entry.built.totalBytes / 1e6),
    targetHeightMeters: entry.targetHeight,
    actualHeightMeters: r4(ver.bounds.size[1]),
    coordinateSystem: { up: "+Y", forward: "+Z", left: "+X", right: "-X", units: "meters" },
    bounds: ver.bounds,
    verts: entry.built.totalVerts,
    tris: entry.built.totalTris,
    meshCount: entry.meshes.length,
    meshes: entry.meshes.map((m) => ({
      name: m.name,
      material: entry.materials[m.materialIndex].name,
      verts: m.nV,
      tris: m.idx.length / 3,
    })),
    boneCount: entry.skeleton.length,
    boneNames: entry.skeleton.map((b) => b.name),
    boneParents: entry.skeleton.map((b) => b.parent),
    bonePositions: Object.fromEntries(entry.skeleton.map((b, i) => [b.name, v3r(entry.built.restWorld[i])])),
    materials: entry.materials.map((m) => ({
      name: m.name,
      alphaMode: m.alphaMode,
      doubleSided: Boolean(m.doubleSided),
      roughnessFactor: m.pbrMetallicRoughness.roughnessFactor,
      metallicFactor: m.pbrMetallicRoughness.metallicFactor,
      hasEmissive: Boolean(m.emissiveTexture),
    })),
    textures: entry.textures.map((t) => ({
      name: t.name,
      mimeType: t.mimeType,
      width: t.width,
      height: t.height,
      bytes: t.bytes,
    })),
    verification: ver.summary,
  });

  const manifest = {
    version: 1,
    batch: "forest_monsters_b",
    generatedAt: new Date().toISOString(),
    generator: "scripts/optimize_forest_monsters_b.mjs",
    monsters: {
      rachnera: makeManifestEntry(rachnera, verR),
      miia: makeManifestEntry(miia, verM),
    },
  };

  fs.writeFileSync(OUT_MANIFEST, JSON.stringify(manifest, null, 2) + "\n");
  console.log(`\n[batch-b] Wrote ${path.relative(ROOT_DIR, OUT_MANIFEST)} in ${((Date.now() - t0) / 1000).toFixed(1)}s`);

  if (allFails.length) {
    console.error(`[batch-b] VERIFICATION FAILED:\n  - ${allFails.join("\n  - ")}`);
    process.exit(1);
  }
  console.log(`[batch-b] ALL VERIFICATION CHECKS PASSED!`);
}

main().catch((err) => {
  console.error("[batch-b] FATAL:", err);
  process.exit(1);
});
