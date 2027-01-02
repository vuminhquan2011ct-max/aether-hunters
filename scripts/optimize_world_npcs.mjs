#!/usr/bin/env node
/**
 * Wave 57 — Offline World NPC GLB Optimizer & 20-Character Pack Splitter
 *
 * Strictly READ-ONLY on raw source GLBs under `models/`.
 * Produces 30 runtime-optimized, pure core glTF 2.0 / Three.js r170 GLBs:
 *   - 10 hero NPCs:     models/npcs/*.glb
 *   - 20 pack citizens: models/npcs/pack/npc_01.glb .. npc_20.glb
 *
 * Usage:
 *   node scripts/optimize_world_npcs.mjs
 */

import fs from "node:fs";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { registerHooks } from "node:module";
import { fileURLToPath, pathToFileURL } from "node:url";
import sharp from "sharp";
import { MeshoptSimplifier } from "meshoptimizer";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, "..");
const SRC_DIR = path.join(ROOT_DIR, "models");
const OUT_DIR = path.join(ROOT_DIR, "models", "npcs");
const PACK_OUT_DIR = path.join(OUT_DIR, "pack");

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
// Math Helpers
// ---------------------------------------------------------------------------
const clamp = (v, lo, hi) => (v < lo ? lo : v > hi ? hi : v);
const smoothstep = (e0, e1, x) => {
  if (Math.abs(e1 - e0) < 1e-9) return x >= e1 ? 1 : 0;
  const t = clamp((x - e0) / (e1 - e0), 0, 1);
  return t * t * (3 - 2 * t);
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

function xformNormal(nmat, x, y, z) {
  const nx = nmat[0] * x + nmat[3] * y + nmat[6] * z;
  const ny = nmat[1] * x + nmat[4] * y + nmat[7] * z;
  const nz = nmat[2] * x + nmat[5] * y + nmat[8] * z;
  const l = Math.hypot(nx, ny, nz);
  return l > 1e-12 ? [nx / l, ny / l, nz / l] : [0, 1, 0];
}

function quantizeWeights4U8(w0, w1, w2, w3, j0, j1, j2, j3) {
  const ws = [
    Number.isFinite(w0) && w0 > 0 ? w0 : 0,
    Number.isFinite(w1) && w1 > 0 ? w1 : 0,
    Number.isFinite(w2) && w2 > 0 ? w2 : 0,
    Number.isFinite(w3) && w3 > 0 ? w3 : 0,
  ];
  const js = [j0, j1, j2, j3];
  const sum = ws[0] + ws[1] + ws[2] + ws[3];
  if (sum <= 1e-9) return { j: [js[0] || 0, 0, 0, 0], w: [255, 0, 0, 0] };
  const scaled = ws.map((w) => (w / sum) * 255);
  const floors = scaled.map((v) => Math.floor(v));
  const rem = 255 - (floors[0] + floors[1] + floors[2] + floors[3]);
  if (rem > 0) {
    const order = [0, 1, 2, 3].sort((a, b) => (scaled[b] - floors[b]) - (scaled[a] - floors[a]));
    for (let k = 0; k < rem; k++) floors[order[k]] += 1;
  }
  for (let i = 0; i < 4; i++) if (floors[i] === 0) js[i] = 0;
  return { j: js, w: floors };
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
  return {
    fullPath,
    bytes: buf.length,
    gltf,
    bin: buf.subarray(binHdr + 8, binHdr + 8 + binLen),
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
  fs.mkdirSync(path.dirname(outPath), { recursive: true });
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
// Texture Optimization via sharp (Pure Core glTF 2.0: JPEG opaque / PNG alpha)
// ---------------------------------------------------------------------------
async function optimizeTexture(rawBuf, { maxDim = 1024, quality = 84, needsAlpha = false, isNormal = false, isLinear = false } = {}) {
  const srcImg = sharp(rawBuf);
  const meta = await srcImg.metadata();
  let useAlpha = false;
  if (needsAlpha && meta.hasAlpha) {
    const stats = await sharp(rawBuf).stats();
    const aChan = stats.channels[stats.channels.length - 1];
    useAlpha = Boolean(aChan && aChan.min < 254);
  }

  let pipeline = sharp(rawBuf);
  if (Math.max(meta.width || 0, meta.height || 0) > maxDim) {
    pipeline = pipeline.resize(maxDim, maxDim, {
      fit: "inside",
      withoutEnlargement: true,
      kernel: isNormal ? sharp.kernel.lanczos2 : sharp.kernel.lanczos3,
    });
  }

  if (useAlpha) {
    // Keep alpha cleanly as compressed PNG (use palette for large alpha maps > 512px to stay tiny)
    const targetMax = Math.min(Math.max(meta.width || 0, meta.height || 0), maxDim);
    const pngOpts = targetMax >= 512
      ? { compressionLevel: 9, palette: true, quality: 90, effort: 8 }
      : { compressionLevel: 9, effort: 8 };
    const data = await pipeline.png(pngOpts).toBuffer();
    return { data, mimeType: "image/png" };
  }

  // Constant/tiny images (e.g. 209-byte flat metallicRoughness PNG) stay tiny as 64px JPEG/PNG
  const data = await pipeline
    .flatten({ background: { r: 0, g: 0, b: 0 } })
    .jpeg({
      quality,
      mozjpeg: true,
      chromaSubsampling: isNormal || isLinear ? "4:4:4" : "4:2:0",
    })
    .toBuffer();
  return { data, mimeType: "image/jpeg" };
}

// ---------------------------------------------------------------------------
// Primitive Geometry Packing, Welding & Simplification
// ---------------------------------------------------------------------------
function compactPrim(m) {
  const nV = m.pos.length / 3;
  const remap = new Int32Array(nV).fill(-1);
  let next = 0;
  const newIdx = new Uint32Array(m.indices.length);
  for (let i = 0; i < m.indices.length; i++) {
    const ov = m.indices[i];
    let nv = remap[ov];
    if (nv < 0) {
      nv = next++;
      remap[ov] = nv;
    }
    newIdx[i] = nv;
  }
  const pos = new Float64Array(next * 3);
  const nrm = m.nrm ? new Float64Array(next * 3) : null;
  const uv = m.uv ? new Float64Array(next * 2) : null;
  const joints = m.joints ? new Uint16Array(next * 4) : null;
  const weights = m.weights ? new Uint8Array(next * 4) : null;
  const color = m.color ? new Uint8Array(next * 4) : null;

  for (let ov = 0; ov < nV; ov++) {
    const nv = remap[ov];
    if (nv < 0) continue;
    pos[nv * 3] = m.pos[ov * 3];
    pos[nv * 3 + 1] = m.pos[ov * 3 + 1];
    pos[nv * 3 + 2] = m.pos[ov * 3 + 2];
    if (nrm) {
      nrm[nv * 3] = m.nrm[ov * 3];
      nrm[nv * 3 + 1] = m.nrm[ov * 3 + 1];
      nrm[nv * 3 + 2] = m.nrm[ov * 3 + 2];
    }
    if (uv) {
      uv[nv * 2] = m.uv[ov * 2];
      uv[nv * 2 + 1] = m.uv[ov * 2 + 1];
    }
    if (joints && weights) {
      for (let k = 0; k < 4; k++) {
        joints[nv * 4 + k] = m.joints[ov * 4 + k];
        weights[nv * 4 + k] = m.weights[ov * 4 + k];
      }
    }
    if (color) {
      for (let k = 0; k < 4; k++) color[nv * 4 + k] = m.color[ov * 4 + k];
    }
  }
  return {
    ...m,
    pos,
    nrm,
    uv,
    joints,
    weights,
    color,
    indices: newIdx,
    vertCount: next,
    triCount: newIdx.length / 3,
  };
}

function weldPrim(m, { creaseCos = 0.90, posQuant = 1e4, uvQuant = 1e4 } = {}) {
  const nV = m.pos.length / 3;
  const buckets = new Map();
  const pos = [];
  const nrmSum = m.nrm ? [] : null;
  const nrmUnit = m.nrm ? [] : null;
  const uv = m.uv ? [] : null;
  const joints = m.joints ? [] : null;
  const weights = m.weights ? [] : null;
  const color = m.color ? [] : null;
  const remap = new Uint32Array(nV);

  for (let v = 0; v < nV; v++) {
    const px = m.pos[v * 3], py = m.pos[v * 3 + 1], pz = m.pos[v * 3 + 2];
    let key = `${Math.round(px * posQuant)},${Math.round(py * posQuant)},${Math.round(pz * posQuant)}`;
    if (m.uv) key += `,${Math.round(m.uv[v * 2] * uvQuant)},${Math.round(m.uv[v * 2 + 1] * uvQuant)}`;
    if (m.joints && m.weights) {
      key += `,${m.joints[v * 4]}:${m.weights[v * 4]},${m.joints[v * 4 + 1]}:${m.weights[v * 4 + 1]},${m.joints[v * 4 + 2]}:${m.weights[v * 4 + 2]},${m.joints[v * 4 + 3]}:${m.weights[v * 4 + 3]}`;
    }
    if (m.color) {
      key += `,c${m.color[v * 4]},${m.color[v * 4 + 1]},${m.color[v * 4 + 2]},${m.color[v * 4 + 3]}`;
    }
    let list = buckets.get(key);
    let found = -1;
    if (list) {
      if (m.nrm) {
        const nx = m.nrm[v * 3], ny = m.nrm[v * 3 + 1], nz = m.nrm[v * 3 + 2];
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
        found = list[0];
      }
    } else {
      list = [];
      buckets.set(key, list);
    }
    if (found < 0) {
      found = pos.length / 3;
      list.push(found);
      pos.push(px, py, pz);
      if (m.nrm) {
        const nx = m.nrm[v * 3], ny = m.nrm[v * 3 + 1], nz = m.nrm[v * 3 + 2];
        const l = Math.hypot(nx, ny, nz) || 1;
        nrmSum.push(nx / l, ny / l, nz / l);
        nrmUnit.push(nx / l, ny / l, nz / l);
      }
      if (m.uv) uv.push(m.uv[v * 2], m.uv[v * 2 + 1]);
      if (m.joints && m.weights) {
        for (let k = 0; k < 4; k++) {
          joints.push(m.joints[v * 4 + k]);
          weights.push(m.weights[v * 4 + k]);
        }
      }
      if (m.color) {
        for (let k = 0; k < 4; k++) color.push(m.color[v * 4 + k]);
      }
    }
    remap[v] = found;
  }

  const indices = [];
  for (let t = 0; t < m.indices.length; t += 3) {
    const a = remap[m.indices[t]];
    const b = remap[m.indices[t + 1]];
    const c = remap[m.indices[t + 2]];
    if (a === b || b === c || a === c) continue;
    indices.push(a, b, c);
  }
  return compactPrim({
    ...m,
    pos: Float64Array.from(pos),
    nrm: nrmUnit ? Float64Array.from(nrmUnit) : null,
    uv: uv ? Float64Array.from(uv) : null,
    joints: joints ? Uint16Array.from(joints) : null,
    weights: weights ? Uint8Array.from(weights) : null,
    color: color ? Uint8Array.from(color) : null,
    indices: Uint32Array.from(indices),
  });
}

function simplifyPrim(m, targetTris, { lockBorder = true, maxError = 0.04, permissive = false } = {}) {
  if (m.triCount <= targetTris) return m;
  const nV = m.vertCount;
  const fPos = new Float32Array(nV * 3);
  for (let i = 0; i < nV * 3; i++) fPos[i] = m.pos[i];

  const hasNrm = Boolean(m.nrm);
  const hasUv = Boolean(m.uv);
  const attrStride = (hasNrm ? 3 : 0) + (hasUv ? 2 : 0);
  const targetIdx = Math.max(12, Math.floor(targetTris) * 3);
  const flags = [];
  if (lockBorder) flags.push("LockBorder");
  if (permissive) flags.push("Permissive");

  let newIndices;
  if (attrStride > 0) {
    const fAttr = new Float32Array(nV * attrStride);
    const weights = [];
    if (hasNrm) weights.push(0.25, 0.25, 0.25);
    if (hasUv) weights.push(0.9, 0.9);
    for (let v = 0; v < nV; v++) {
      let off = v * attrStride;
      if (hasNrm) {
        fAttr[off++] = m.nrm[v * 3];
        fAttr[off++] = m.nrm[v * 3 + 1];
        fAttr[off++] = m.nrm[v * 3 + 2];
      }
      if (hasUv) {
        fAttr[off++] = m.uv[v * 2];
        fAttr[off++] = m.uv[v * 2 + 1];
      }
    }
    [newIndices] = MeshoptSimplifier.simplifyWithAttributes(
      m.indices, fPos, 3, fAttr, attrStride, weights, null, targetIdx, maxError, flags
    );
    // Fallback if border-lock prevented reaching target
    if (newIndices.length / 3 > targetTris * 1.25 && lockBorder) {
      const relaxedFlags = permissive ? ["Permissive"] : [];
      [newIndices] = MeshoptSimplifier.simplifyWithAttributes(
        m.indices, fPos, 3, fAttr, attrStride, weights, null, targetIdx, Math.max(maxError * 2, 0.12), relaxedFlags
      );
    }
  } else {
    [newIndices] = MeshoptSimplifier.simplify(m.indices, fPos, 3, targetIdx, maxError, flags);
  }
  return compactPrim({ ...m, indices: newIndices });
}

function mergePrims(list) {
  let totalV = 0, totalI = 0;
  const hasNrm = list.every((m) => Boolean(m.nrm));
  const hasUv = list.every((m) => Boolean(m.uv));
  for (const m of list) {
    totalV += m.vertCount;
    totalI += m.indices.length;
  }
  const pos = new Float64Array(totalV * 3);
  const nrm = hasNrm ? new Float64Array(totalV * 3) : null;
  const uv = hasUv ? new Float64Array(totalV * 2) : null;
  const indices = new Uint32Array(totalI);
  let vOff = 0, iOff = 0;
  for (const m of list) {
    pos.set(m.pos, vOff * 3);
    if (nrm) nrm.set(m.nrm, vOff * 3);
    if (uv) uv.set(m.uv, vOff * 2);
    for (let k = 0; k < m.indices.length; k++) indices[iOff + k] = m.indices[k] + vOff;
    vOff += m.vertCount;
    iOff += m.indices.length;
  }
  return {
    material: list[0].material,
    pos,
    nrm,
    uv,
    indices,
    vertCount: totalV,
    triCount: totalI / 3,
  };
}

function writePrimitiveToBin(bb, m, { maxJointIdx = 0 } = {}) {
  const n = m.vertCount;
  const nI = m.indices.length;
  const posBuf = Buffer.alloc(n * 12);
  const pmin = [Infinity, Infinity, Infinity];
  const pmax = [-Infinity, -Infinity, -Infinity];
  for (let i = 0; i < n; i++) {
    for (let c = 0; c < 3; c++) {
      const p = Math.fround(m.pos[i * 3 + c]);
      posBuf.writeFloatLE(p, i * 12 + c * 4);
      if (p < pmin[c]) pmin[c] = p;
      if (p > pmax[c]) pmax[c] = p;
    }
  }
  const attributes = {
    POSITION: bb.addAccessor({
      bufferView: bb.addView(posBuf, { target: TARGET_ARRAY_BUFFER }),
      byteOffset: 0,
      count: n,
      componentType: COMP_FLOAT,
      type: "VEC3",
      min: pmin,
      max: pmax,
    }),
  };

  if (m.nrm) {
    const nrmBuf = Buffer.alloc(n * 12);
    for (let i = 0; i < n; i++) {
      const nx = m.nrm[i * 3], ny = m.nrm[i * 3 + 1], nz = m.nrm[i * 3 + 2];
      const l = Math.hypot(nx, ny, nz) || 1;
      nrmBuf.writeFloatLE(Math.fround(nx / l), i * 12);
      nrmBuf.writeFloatLE(Math.fround(ny / l), i * 12 + 4);
      nrmBuf.writeFloatLE(Math.fround(nz / l), i * 12 + 8);
    }
    attributes.NORMAL = bb.addAccessor({
      bufferView: bb.addView(nrmBuf, { target: TARGET_ARRAY_BUFFER }),
      byteOffset: 0,
      count: n,
      componentType: COMP_FLOAT,
      type: "VEC3",
    });
  }

  if (m.uv) {
    const uvBuf = Buffer.alloc(n * 8);
    for (let i = 0; i < n; i++) {
      uvBuf.writeFloatLE(Math.fround(m.uv[i * 2]), i * 8);
      uvBuf.writeFloatLE(Math.fround(m.uv[i * 2 + 1]), i * 8 + 4);
    }
    attributes.TEXCOORD_0 = bb.addAccessor({
      bufferView: bb.addView(uvBuf, { target: TARGET_ARRAY_BUFFER }),
      byteOffset: 0,
      count: n,
      componentType: COMP_FLOAT,
      type: "VEC2",
    });
  }

  if (m.color) {
    const cBuf = Buffer.from(m.color.buffer, m.color.byteOffset, m.color.byteLength);
    attributes.COLOR_0 = bb.addAccessor({
      bufferView: bb.addView(cBuf, { target: TARGET_ARRAY_BUFFER }),
      byteOffset: 0,
      count: n,
      componentType: COMP_UBYTE,
      normalized: true,
      type: "VEC4",
    });
  }

  if (m.joints && m.weights) {
    const useU8Joints = maxJointIdx <= 255;
    if (useU8Joints) {
      const jBuf = Buffer.alloc(n * 4);
      for (let i = 0; i < n * 4; i++) jBuf[i] = m.joints[i];
      attributes.JOINTS_0 = bb.addAccessor({
        bufferView: bb.addView(jBuf, { target: TARGET_ARRAY_BUFFER }),
        byteOffset: 0,
        count: n,
        componentType: COMP_UBYTE,
        type: "VEC4",
      });
    } else {
      const jBuf = Buffer.alloc(n * 8);
      for (let i = 0; i < n * 4; i++) jBuf.writeUInt16LE(m.joints[i], i * 2);
      attributes.JOINTS_0 = bb.addAccessor({
        bufferView: bb.addView(jBuf, { target: TARGET_ARRAY_BUFFER }),
        byteOffset: 0,
        count: n,
        componentType: COMP_USHORT,
        type: "VEC4",
      });
    }
    const wBuf = Buffer.from(m.weights.buffer, m.weights.byteOffset, m.weights.byteLength);
    attributes.WEIGHTS_0 = bb.addAccessor({
      bufferView: bb.addView(wBuf, { target: TARGET_ARRAY_BUFFER }),
      byteOffset: 0,
      count: n,
      componentType: COMP_UBYTE,
      normalized: true,
      type: "VEC4",
    });
  }

  const useU16Idx = n <= 65535;
  let idxBuf;
  if (useU16Idx) {
    idxBuf = Buffer.alloc(nI * 2);
    for (let i = 0; i < nI; i++) idxBuf.writeUInt16LE(m.indices[i], i * 2);
  } else {
    idxBuf = Buffer.alloc(nI * 4);
    for (let i = 0; i < nI; i++) idxBuf.writeUInt32LE(m.indices[i], i * 4);
  }
  const indices = bb.addAccessor({
    bufferView: bb.addView(idxBuf, { target: TARGET_ELEMENT_ARRAY_BUFFER }),
    byteOffset: 0,
    count: nI,
    componentType: useU16Idx ? COMP_USHORT : COMP_UINT,
    type: "SCALAR",
  });

  return { attributes, indices, material: m.material };
}

// ---------------------------------------------------------------------------
// Smooth Offline Vertex Arm-Relaxation (Unrigged T-Pose -> Natural Relaxed Pose)
// ---------------------------------------------------------------------------
function relaxArmsVertices(m, { dropDeg = 55, forwardDeg = 5, label = "" } = {}) {
  const nV = m.vertCount;
  let minY = Infinity, maxY = -Infinity, minX = Infinity, maxX = -Infinity;
  for (let v = 0; v < nV; v++) {
    const x = m.pos[v * 3], y = m.pos[v * 3 + 1];
    if (y < minY) minY = y;
    if (y > maxY) maxY = y;
    if (x < minX) minX = x;
    if (x > maxX) maxX = x;
  }
  const H = maxY - minY;
  if (H < 1e-4) return null;

  // 1. Auto-detect outer T-pose arm vertices: |x| > 0.25*H and yNorm > 0.56
  const armYs = [];
  const armZs = [];
  for (let v = 0; v < nV; v++) {
    const x = m.pos[v * 3], y = m.pos[v * 3 + 1], z = m.pos[v * 3 + 2];
    const yn = (y - minY) / H;
    if (Math.abs(x) > 0.25 * H && yn > 0.56 && yn < 0.90) {
      armYs.push(y);
      armZs.push(z);
    }
  }
  if (armYs.length < 10) {
    console.warn(`[arm-relax] ${label}: could not detect T-pose arms (${armYs.length} verts)`);
    return null;
  }
  armYs.sort((a, b) => a - b);
  armZs.sort((a, b) => a - b);
  const armYMin = armYs[Math.floor(armYs.length * 0.02)];
  const armYMax = armYs[Math.floor(armYs.length * 0.98)];
  const armYMed = armYs[Math.floor(armYs.length * 0.50)];
  const pivotY = armYMin + (armYMax - armYMin) * 0.58;
  const pivotZ = armZs[Math.floor(armZs.length * 0.50)];

  // 2. Measure torso half-width just below armpit so shoulder pivot lands anatomically cleanly
  const torsoXs = [];
  const torsoBandLo = armYMin - 0.10 * H;
  const torsoBandHi = armYMin - 0.015 * H;
  for (let v = 0; v < nV; v++) {
    const x = m.pos[v * 3], y = m.pos[v * 3 + 1];
    if (y >= torsoBandLo && y <= torsoBandHi && Math.abs(x) < 0.24 * H) {
      torsoXs.push(Math.abs(x));
    }
  }
  torsoXs.sort((a, b) => a - b);
  const rawTorsoHalfW = torsoXs.length > 8
    ? torsoXs[Math.floor(torsoXs.length * 0.94)]
    : 0.105 * H;
  const torsoHalfW = clamp(rawTorsoHalfW, 0.072 * H, 0.145 * H);

  // Deltoid blend zone in |x| and vertical safety gate in y
  const pivotX = torsoHalfW * 1.02;
  const xBlendStart = torsoHalfW * 0.78;
  const xBlendEnd = torsoHalfW * 1.44;
  const yGateLo0 = armYMin - 0.055 * H;
  const yGateLo1 = armYMin - 0.018 * H;
  const yGateHi1 = armYMax + 0.022 * H;
  const yGateHi0 = armYMax + 0.060 * H;

  const dropRad = (dropDeg * Math.PI) / 180;
  const fwdRad = (forwardDeg * Math.PI) / 180;

  let movedVerts = 0;
  for (let v = 0; v < nV; v++) {
    const x = m.pos[v * 3], y = m.pos[v * 3 + 1], z = m.pos[v * 3 + 2];
    const ax = Math.abs(x);
    if (ax <= xBlendStart || y <= yGateLo0 || y >= yGateHi0) continue;

    const wX = smoothstep(xBlendStart, xBlendEnd, ax);
    const wYLo = smoothstep(yGateLo0, yGateLo1, y);
    const wYHi = 1 - smoothstep(yGateHi1, yGateHi0, y);
    const w = wX * wYLo * wYHi;
    if (w <= 1e-6) continue;

    const side = x >= 0 ? 1 : -1;
    // Rotate downward around Z axis at (side * pivotX, pivotY):
    // For side = +1 (left arm in +X), downward is negative angle around +Z (x' = dx*c - dy*s, y' = dx*s + dy*c with angle = -dropRad*w)
    const thetaZ = -side * dropRad * w;
    const cz = Math.cos(thetaZ), sz = Math.sin(thetaZ);

    const dx = x - side * pivotX;
    const dy = y - pivotY;
    const dz = z - pivotZ;

    let rx = dx * cz - dy * sz;
    let ry = dx * sz + dy * cz;
    let rz = dz;

    // Gentle forward pitch (~5 deg) around Y axis so relaxed hands sit naturally slightly forward of hips
    const thetaY = side * fwdRad * w;
    const cy = Math.cos(thetaY), sy = Math.sin(thetaY);
    const fx = rx * cy + rz * sy;
    const fz = -rx * sy + rz * cy;

    m.pos[v * 3] = side * pivotX + fx;
    m.pos[v * 3 + 1] = pivotY + ry;
    m.pos[v * 3 + 2] = pivotZ + fz;

    if (m.nrm) {
      const nx = m.nrm[v * 3], ny = m.nrm[v * 3 + 1], nz = m.nrm[v * 3 + 2];
      const rnx = nx * cz - ny * sz;
      const rny = nx * sz + ny * cz;
      const rnz = nz;
      const fnx = rnx * cy + rnz * sy;
      const fnz = -rnx * sy + rnz * cy;
      const nl = Math.hypot(fnx, rny, fnz) || 1;
      m.nrm[v * 3] = fnx / nl;
      m.nrm[v * 3 + 1] = rny / nl;
      m.nrm[v * 3 + 2] = fnz / nl;
    }
    movedVerts++;
  }

  return {
    armYNorm: [+((armYMin - minY) / H).toFixed(3), +((armYMax - minY) / H).toFixed(3)],
    pivotYNorm: +((pivotY - minY) / H).toFixed(3),
    torsoHalfWNorm: +(torsoHalfW / H).toFixed(3),
    movedVerts,
  };
}

// ---------------------------------------------------------------------------
// Generic Skinned GLB Pruner + Compactor + Texture Optimizer + Transform Normalizer
// ---------------------------------------------------------------------------
async function optimizeSkinnedGlb({
  id,
  srcFile,
  outFile,
  stripNodePatterns = [],
  targetHeight = null, // null -> preserve natural height; number -> normalize H to targetHeight
  dropColor0 = false,
  dropTangents = true,
  decimateRules = [], // [{ match: RegExp, targetTris: number, lockBorder?: boolean }]
  texConfigFn = null, // (imgIdx, roleInfo) => { maxDim, quality }
  weldCreaseCos = 0.92,
}) {
  const srcPath = path.join(SRC_DIR, srcFile);
  const outPath = path.join(OUT_DIR, outFile);
  const src = loadGlb(srcPath);
  const g = src.gltf;
  const sceneIdx = g.scene ?? 0;
  const origRoots = g.scenes[sceneIdx].nodes || [];

  // 1. Collect reachable nodes excluding stripped subtrees
  const strippedSet = new Set();
  g.nodes.forEach((nd, ni) => {
    const nm = nd.name || "";
    if (stripNodePatterns.some((re) => re.test(nm))) strippedSet.add(ni);
  });

  const keepNodeSet = new Set();
  const walk = (ni) => {
    if (strippedSet.has(ni) || keepNodeSet.has(ni)) return;
    keepNodeSet.add(ni);
    for (const c of g.nodes[ni].children || []) walk(c);
  };
  for (const r of origRoots) walk(r);

  // Also ensure every joint referenced by a kept skinned node is kept
  const keepSkinSet = new Set();
  const keepMeshSet = new Set();
  for (const ni of keepNodeSet) {
    const nd = g.nodes[ni];
    if (nd.mesh !== undefined) keepMeshSet.add(nd.mesh);
    if (nd.skin !== undefined) keepSkinSet.add(nd.skin);
  }
  for (const si of keepSkinSet) {
    const sk = g.skins[si];
    if (sk.skeleton !== undefined) keepNodeSet.add(sk.skeleton);
    for (const jn of sk.joints) keepNodeSet.add(jn);
  }

  // 2. Measure skinned world BBox of all kept meshes BEFORE wrapping
  const { world } = computeNodeWorlds(g);
  const bMin = [Infinity, Infinity, Infinity];
  const bMax = [-Infinity, -Infinity, -Infinity];
  for (const ni of keepNodeSet) {
    const nd = g.nodes[ni];
    if (nd.mesh === undefined) continue;
    const mesh = g.meshes[nd.mesh];
    const isSkinned = nd.skin !== undefined;
    let skinMats = null;
    if (isSkinned) {
      const sk = g.skins[nd.skin];
      const ibm = readAccessor(src, sk.inverseBindMatrices);
      skinMats = sk.joints.map((jn, ji) => mat4Mul(world[jn], ibm.subarray(ji * 16, ji * 16 + 16)));
    }
    for (const p of mesh.primitives) {
      const pos = readAccessor(src, p.attributes.POSITION);
      const nV = pos.length / 3;
      if (isSkinned && p.attributes.JOINTS_0 !== undefined && p.attributes.WEIGHTS_0 !== undefined) {
        const jr = readAccessor(src, p.attributes.JOINTS_0, { raw: true });
        const wr = readAccessor(src, p.attributes.WEIGHTS_0);
        for (let v = 0; v < nV; v++) {
          let ax = 0, ay = 0, az = 0;
          const x = pos[v * 3], y = pos[v * 3 + 1], z = pos[v * 3 + 2];
          for (let k = 0; k < 4; k++) {
            const w = wr[v * 4 + k];
            if (!w) continue;
            const q = xformPoint(skinMats[jr[v * 4 + k]], x, y, z);
            ax += w * q[0]; ay += w * q[1]; az += w * q[2];
          }
          if (ax < bMin[0]) bMin[0] = ax; if (ax > bMax[0]) bMax[0] = ax;
          if (ay < bMin[1]) bMin[1] = ay; if (ay > bMax[1]) bMax[1] = ay;
          if (az < bMin[2]) bMin[2] = az; if (az > bMax[2]) bMax[2] = az;
        }
      } else {
        const wm = world[ni];
        for (let v = 0; v < nV; v++) {
          const q = xformPoint(wm, pos[v * 3], pos[v * 3 + 1], pos[v * 3 + 2]);
          if (q[0] < bMin[0]) bMin[0] = q[0]; if (q[0] > bMax[0]) bMax[0] = q[0];
          if (q[1] < bMin[1]) bMin[1] = q[1]; if (q[1] > bMax[1]) bMax[1] = q[1];
          if (q[2] < bMin[2]) bMin[2] = q[2]; if (q[2] > bMax[2]) bMax[2] = q[2];
        }
      }
    }
  }

  const rawH = bMax[1] - bMin[1];
  const scale = targetHeight ? targetHeight / rawH : 1.0;
  const cx = (bMin[0] + bMax[0]) * 0.5;
  const cz = (bMin[2] + bMax[2]) * 0.5;
  const rootTrans = [-cx * scale, -bMin[1] * scale, -cz * scale];
  const rootScale = [scale, scale, scale];

  // 3. Collect used materials, textures, images, samplers
  const keepMatSet = new Set();
  for (const mi of keepMeshSet) {
    for (const p of g.meshes[mi].primitives) {
      if (p.material !== undefined) keepMatSet.add(p.material);
    }
  }
  const keepTexSet = new Set();
  const imgRoles = new Map(); // origImgIdx -> { baseColor, normal, linear, alpha }
  const touchTex = (texRef, role, alphaMat) => {
    if (!texRef || texRef.index === undefined) return;
    const ti = texRef.index;
    keepTexSet.add(ti);
    const imgIdx = g.textures[ti]?.source;
    if (imgIdx === undefined) return;
    const r = imgRoles.get(imgIdx) || { baseColor: false, normal: false, linear: false, alpha: false };
    r[role] = true;
    if (alphaMat) r.alpha = true;
    imgRoles.set(imgIdx, r);
  };
  for (const mi of keepMatSet) {
    const m = g.materials[mi];
    const alphaMat = m.alphaMode === "MASK" || m.alphaMode === "BLEND";
    const pbr = m.pbrMetallicRoughness || {};
    touchTex(pbr.baseColorTexture, "baseColor", alphaMat);
    touchTex(pbr.metallicRoughnessTexture, "linear", false);
    touchTex(m.normalTexture, "normal", false);
    touchTex(m.occlusionTexture, "linear", false);
    touchTex(m.emissiveTexture, "baseColor", false);
  }
  const keepImgSet = new Set();
  for (const ti of keepTexSet) {
    const t = g.textures[ti];
    if (t && t.source !== undefined) keepImgSet.add(t.source);
  }

  // 4. Build remap tables
  // Node 0 = NPC_Root wrapping kept original root nodes
  const oldNodeOrder = [...keepNodeSet].sort((a, b) => a - b);
  const nodeMap = new Map(oldNodeOrder.map((oldIdx, i) => [oldIdx, i + 1]));
  const oldMeshOrder = [...keepMeshSet].sort((a, b) => a - b);
  const meshMap = new Map(oldMeshOrder.map((oldIdx, i) => [oldIdx, i]));
  const oldSkinOrder = [...keepSkinSet].sort((a, b) => a - b);
  const skinMap = new Map(oldSkinOrder.map((oldIdx, i) => [oldIdx, i]));
  const oldMatOrder = [...keepMatSet].sort((a, b) => a - b);
  const matMap = new Map(oldMatOrder.map((oldIdx, i) => [oldIdx, i]));
  const oldTexOrder = [...keepTexSet].sort((a, b) => a - b);
  const texMap = new Map(oldTexOrder.map((oldIdx, i) => [oldIdx, i]));
  const oldImgOrder = [...keepImgSet].sort((a, b) => a - b);
  const imgMap = new Map(oldImgOrder.map((oldIdx, i) => [oldIdx, i]));

  const bb = new BinBuilder();
  const out = {
    asset: {
      version: "2.0",
      generator: "optimize_world_npcs.mjs",
      ...(g.asset?.copyright ? { copyright: g.asset.copyright } : {}),
    },
    scene: 0,
    scenes: [{ name: id, nodes: [0] }],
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

  // Preserve safe extensionsUsed (KHR_materials_unlit, KHR_materials_specular) — NEVER KHR_materials_pbrSpecularGlossiness
  const safeExts = (g.extensionsUsed || []).filter((e) =>
    e === "KHR_materials_unlit" || e === "KHR_materials_specular"
  );
  if (safeExts.length) out.extensionsUsed = safeExts;

  // 5. Compress and pack kept images
  for (const oldImgIdx of oldImgOrder) {
    const rawBuf = getImageBuffer(src, oldImgIdx);
    const role = imgRoles.get(oldImgIdx) || { baseColor: true, normal: false, linear: false, alpha: false };
    const defaultCfg = {
      maxDim: role.baseColor ? 1024 : 512,
      quality: role.baseColor ? 84 : 80,
      needsAlpha: role.alpha,
      isNormal: role.normal,
      isLinear: role.linear,
    };
    const cfg = texConfigFn ? { ...defaultCfg, ...texConfigFn(oldImgIdx, role) } : defaultCfg;
    const { data, mimeType } = await optimizeTexture(rawBuf, cfg);
    const bv = bb.addView(data);
    out.images.push({
      name: g.images[oldImgIdx]?.name || `${id}_img_${oldImgIdx}`,
      mimeType,
      bufferView: bv,
    });
  }

  for (const oldTexIdx of oldTexOrder) {
    const t = g.textures[oldTexIdx];
    out.textures.push({
      sampler: 0,
      source: imgMap.get(t.source),
      ...(t.name ? { name: t.name } : {}),
    });
  }

  // 6. Remap materials (clean texCoord=0)
  const remapTexRef = (ref) => {
    if (!ref || ref.index === undefined) return undefined;
    const copy = { ...ref, index: texMap.get(ref.index) };
    if (copy.texCoord === 0) delete copy.texCoord;
    return copy;
  };
  for (const oldMatIdx of oldMatOrder) {
    const m = JSON.parse(JSON.stringify(g.materials[oldMatIdx]));
    if (m.pbrMetallicRoughness) {
      if (m.pbrMetallicRoughness.baseColorTexture) {
        m.pbrMetallicRoughness.baseColorTexture = remapTexRef(m.pbrMetallicRoughness.baseColorTexture);
      }
      if (m.pbrMetallicRoughness.metallicRoughnessTexture) {
        m.pbrMetallicRoughness.metallicRoughnessTexture = remapTexRef(m.pbrMetallicRoughness.metallicRoughnessTexture);
      }
    }
    if (m.normalTexture) m.normalTexture = remapTexRef(m.normalTexture);
    if (m.occlusionTexture) m.occlusionTexture = remapTexRef(m.occlusionTexture);
    if (m.emissiveTexture) m.emissiveTexture = remapTexRef(m.emissiveTexture);
    out.materials.push(m);
  }

  // 7. Remap skins & copy inverseBindMatrices
  const maxJointBySkin = new Map();
  for (const oldSkinIdx of oldSkinOrder) {
    const sk = g.skins[oldSkinIdx];
    const ibmData = readAccessor(src, sk.inverseBindMatrices);
    const ibmBuf = Buffer.alloc(ibmData.length * 4);
    for (let i = 0; i < ibmData.length; i++) ibmBuf.writeFloatLE(Math.fround(ibmData[i]), i * 4);
    const ibmAcc = bb.addAccessor({
      bufferView: bb.addView(ibmBuf),
      byteOffset: 0,
      count: sk.joints.length,
      componentType: COMP_FLOAT,
      type: "MAT4",
    });
    const newSkin = {
      ...(sk.name ? { name: sk.name } : {}),
      inverseBindMatrices: ibmAcc,
      joints: sk.joints.map((jn) => nodeMap.get(jn)),
    };
    if (sk.skeleton !== undefined && nodeMap.has(sk.skeleton)) {
      newSkin.skeleton = nodeMap.get(sk.skeleton);
    }
    maxJointBySkin.set(oldSkinIdx, sk.joints.length - 1);
    out.skins.push(newSkin);
  }

  // Determine max joint index per mesh
  const maxJointByMesh = new Map();
  for (const ni of keepNodeSet) {
    const nd = g.nodes[ni];
    if (nd.mesh !== undefined && nd.skin !== undefined) {
      maxJointByMesh.set(nd.mesh, maxJointBySkin.get(nd.skin) ?? 0);
    }
  }

  // 8. Rebuild meshes (strip unused TEXCOORD_1/2/TANGENT, weld, optional safe skinned decimate, compact pack)
  for (const oldMeshIdx of oldMeshOrder) {
    const mesh = g.meshes[oldMeshIdx];
    const meshName = mesh.name || `mesh_${oldMeshIdx}`;
    const maxJointIdx = maxJointByMesh.get(oldMeshIdx) ?? 0;
    const newPrims = [];

    for (const p of mesh.primitives) {
      const pos = readAccessor(src, p.attributes.POSITION);
      const nV = pos.length / 3;
      const nrm = p.attributes.NORMAL !== undefined ? readAccessor(src, p.attributes.NORMAL) : null;
      const uv = p.attributes.TEXCOORD_0 !== undefined ? readAccessor(src, p.attributes.TEXCOORD_0) : null;

      let joints = null, weights = null;
      if (p.attributes.JOINTS_0 !== undefined && p.attributes.WEIGHTS_0 !== undefined) {
        const jr = readAccessor(src, p.attributes.JOINTS_0, { raw: true });
        const wr = readAccessor(src, p.attributes.WEIGHTS_0);
        joints = new Uint16Array(nV * 4);
        weights = new Uint8Array(nV * 4);
        for (let v = 0; v < nV; v++) {
          const q = quantizeWeights4U8(
            wr[v * 4], wr[v * 4 + 1], wr[v * 4 + 2], wr[v * 4 + 3],
            jr[v * 4], jr[v * 4 + 1], jr[v * 4 + 2], jr[v * 4 + 3]
          );
          for (let k = 0; k < 4; k++) {
            joints[v * 4 + k] = q.j[k];
            weights[v * 4 + k] = q.w[k];
          }
        }
      }

      let color = null;
      if (!dropColor0 && p.attributes.COLOR_0 !== undefined) {
        const cr = readAccessor(src, p.attributes.COLOR_0);
        const nc = TYPE_NUM_COMPS[g.accessors[p.attributes.COLOR_0].type];
        let minC = 1;
        for (let i = 0; i < cr.length; i++) if (cr[i] < minC) minC = cr[i];
        // Skip constant pure-white COLOR_0 buffers to save 4 bytes/vert with zero visual difference
        if (minC < 0.995) {
          color = new Uint8Array(nV * 4);
          for (let v = 0; v < nV; v++) {
            color[v * 4] = clamp(Math.round(cr[v * nc] * 255), 0, 255);
            color[v * 4 + 1] = clamp(Math.round(cr[v * nc + 1] * 255), 0, 255);
            color[v * 4 + 2] = clamp(Math.round(cr[v * nc + 2] * 255), 0, 255);
            color[v * 4 + 3] = nc >= 4 ? clamp(Math.round(cr[v * nc + 3] * 255), 0, 255) : 255;
          }
        }
      }

      let indices;
      if (p.indices !== undefined) {
        const rawIdx = readAccessor(src, p.indices, { raw: true });
        indices = Uint32Array.from(rawIdx);
      } else {
        indices = new Uint32Array(nV);
        for (let i = 0; i < nV; i++) indices[i] = i;
      }

      let prim = compactPrim({
        material: p.material !== undefined ? matMap.get(p.material) : undefined,
        pos,
        nrm,
        uv,
        joints,
        weights,
        color,
        indices,
        vertCount: nV,
        triCount: indices.length / 3,
      });

      // Lossless vertex weld (identical pos+nrm+uv+joints+weights)
      prim = weldPrim(prim, { creaseCos: weldCreaseCos });

      // Optional safe skinned simplification on high-poly clothing/body/hair meshes
      for (const rule of decimateRules) {
        if (rule.match.test(meshName) && prim.triCount > rule.targetTris) {
          prim = simplifyPrim(prim, rule.targetTris, {
            lockBorder: rule.lockBorder !== false,
            maxError: rule.maxError ?? 0.035,
          });
          break;
        }
      }

      newPrims.push(writePrimitiveToBin(bb, prim, { maxJointIdx }));
    }
    out.meshes.push({ name: meshName, primitives: newPrims });
  }

  // 9. Build normalized root node [0] + remapped child nodes
  const keptOrigRoots = origRoots.filter((r) => nodeMap.has(r)).map((r) => nodeMap.get(r));
  out.nodes.push({
    name: `${id}_root`,
    translation: rootTrans.map((v) => Math.fround(v)),
    rotation: [0, 0, 0, 1],
    scale: rootScale.map((v) => Math.fround(v)),
    children: keptOrigRoots,
  });

  for (const oldNodeIdx of oldNodeOrder) {
    const nd = g.nodes[oldNodeIdx];
    const copy = {};
    if (nd.name !== undefined) copy.name = nd.name;
    if (nd.matrix !== undefined) copy.matrix = nd.matrix.slice();
    if (nd.translation !== undefined) copy.translation = nd.translation.slice();
    if (nd.rotation !== undefined) copy.rotation = nd.rotation.slice();
    if (nd.scale !== undefined) copy.scale = nd.scale.slice();
    if (nd.mesh !== undefined && meshMap.has(nd.mesh)) copy.mesh = meshMap.get(nd.mesh);
    if (nd.skin !== undefined && skinMap.has(nd.skin)) copy.skin = skinMap.get(nd.skin);
    if (nd.children?.length) {
      const mappedKids = nd.children.filter((c) => nodeMap.has(c)).map((c) => nodeMap.get(c));
      if (mappedKids.length) copy.children = mappedKids;
    }
    out.nodes.push(copy);
  }

  if (out.skins.length === 0) delete out.skins;
  const bin = bb.concat();
  out.accessors = bb.accessors;
  out.bufferViews = bb.bufferViews;
  out.buffers = [{ byteLength: bin.length }];

  const bytes = writeGlb(outPath, out, bin);
  console.log(`[ok] ${outFile.padEnd(28)} ${(src.bytes / 1e6).toFixed(2)}MB -> ${(bytes / 1e6).toFixed(2)}MB (scale=${scale.toFixed(4)})`);
  return outPath;
}

// ---------------------------------------------------------------------------
// 1. SCI-FI GIRL (SpecGloss -> MetallicRoughness, strip ground & 196K peach-fuzz, decimate ~30K, +Z)
// ---------------------------------------------------------------------------
async function buildScifiGirl() {
  const srcPath = path.join(SRC_DIR, "scifi_girl_v.01.glb");
  const outPath = path.join(OUT_DIR, "scifi_girl.glb");
  const src = loadGlb(srcPath);
  const g = src.gltf;
  const { world } = computeNodeWorlds(g);

  // Strip mesh[11] (ground plane Object_13) & mesh[5..10] (mat[5] "material", 0.04 alpha invisible peach fuzz, 196K tris)
  const dropMats = new Set([5, 6]);
  const rawParts = []; // { name, matOrigIdx, prim }

  g.nodes.forEach((nd, ni) => {
    if (nd.mesh === undefined) return;
    const mesh = g.meshes[nd.mesh];
    const wm = world[ni];
    const nmat = mat3InvTranspose(wm);
    for (const p of mesh.primitives) {
      if (dropMats.has(p.material)) continue;
      const pos = readAccessor(src, p.attributes.POSITION);
      const nV = pos.length / 3;
      const nrm = p.attributes.NORMAL !== undefined ? readAccessor(src, p.attributes.NORMAL) : null;
      const uv = p.attributes.TEXCOORD_0 !== undefined ? readAccessor(src, p.attributes.TEXCOORD_0) : null;
      const idx = Uint32Array.from(readAccessor(src, p.indices, { raw: true }));

      // Transform to world space AND rotate -90 deg around Y (x' = -z, z' = +x) so she faces +Z!
      const wPos = new Float64Array(nV * 3);
      const wNrm = nrm ? new Float64Array(nV * 3) : null;
      for (let v = 0; v < nV; v++) {
        const [wx, wy, wz] = xformPoint(wm, pos[v * 3], pos[v * 3 + 1], pos[v * 3 + 2]);
        wPos[v * 3] = -wz;
        wPos[v * 3 + 1] = wy;
        wPos[v * 3 + 2] = wx;
        if (wNrm) {
          const [nx, ny, nz] = xformNormal(nmat, nrm[v * 3], nrm[v * 3 + 1], nrm[v * 3 + 2]);
          wNrm[v * 3] = -nz;
          wNrm[v * 3 + 1] = ny;
          wNrm[v * 3 + 2] = nx;
        }
      }
      rawParts.push({
        name: g.materials[p.material]?.name || mesh.name || `part_${ni}`,
        matOrigIdx: p.material,
        prim: compactPrim({
          material: p.material,
          pos: wPos,
          nrm: wNrm,
          uv,
          indices: idx,
          vertCount: nV,
          triCount: idx.length / 3,
        }),
      });
    }
  });

  // Normalize all parts to H = 1.72m, minY = 0, centered X/Z
  const bMin = [Infinity, Infinity, Infinity];
  const bMax = [-Infinity, -Infinity, -Infinity];
  for (const part of rawParts) {
    const p = part.prim.pos;
    for (let v = 0; v < part.prim.vertCount; v++) {
      for (let c = 0; c < 3; c++) {
        if (p[v * 3 + c] < bMin[c]) bMin[c] = p[v * 3 + c];
        if (p[v * 3 + c] > bMax[c]) bMax[c] = p[v * 3 + c];
      }
    }
  }
  const s = 1.72 / (bMax[1] - bMin[1]);
  const cx = (bMin[0] + bMax[0]) * 0.5;
  const cz = (bMin[2] + bMax[2]) * 0.5;
  for (const part of rawParts) {
    const p = part.prim.pos;
    for (let v = 0; v < part.prim.vertCount; v++) {
      p[v * 3] = (p[v * 3] - cx) * s;
      p[v * 3 + 1] = (p[v * 3 + 1] - bMin[1]) * s;
      p[v * 3 + 2] = (p[v * 3 + 2] - cz) * s;
    }
  }

  // Per-material target tri counts (~30K total)
  const targetByMat = {
    0: 10500, // body (48.9K -> 10.5K)
    1: 13000, // cloth (66.4K -> 13K)
    7: 4000,  // hair_inner (10.2K -> 4K)
    8: 1500,  // hair_outer (2.9K -> 1.5K)
  };

  // Convert kept materials from KHR_materials_pbrSpecularGlossiness -> standard pbrMetallicRoughness
  const keptOrigMats = [...new Set(rawParts.map((r) => r.matOrigIdx))].sort((a, b) => a - b);
  const matIdxMap = new Map(keptOrigMats.map((oi, i) => [oi, i]));

  // Decide which original images to embed (dropping specularGlossinessTexture 1 & 5, peach fuzz 13)
  const texCfgByOrigImg = {
    0:  { maxDim: 1024, quality: 84, needsAlpha: false }, // body baseColor
    2:  { maxDim: 512,  quality: 82, isNormal: true },    // body normal
    3:  { maxDim: 512,  quality: 78, isLinear: true },    // body occlusion
    4:  { maxDim: 1024, quality: 84, needsAlpha: false }, // cloth baseColor
    6:  { maxDim: 512,  quality: 82, needsAlpha: false }, // cloth emissive
    7:  { maxDim: 512,  quality: 82, isNormal: true },    // cloth normal
    8:  { maxDim: 512,  quality: 78, isLinear: true },    // cloth occlusion
    9:  { maxDim: 512,  quality: 88, needsAlpha: true },  // eyelash alpha
    10: { maxDim: 512,  quality: 84, needsAlpha: false }, // eyes_inner baseColor
    11: { maxDim: 512,  quality: 82, isNormal: true },    // eyes_inner normal
    12: { maxDim: 256,  quality: 80, isNormal: true },    // eyes_outer normal
    14: { maxDim: 1024, quality: 88, needsAlpha: true },  // hair_inner alpha
    15: { maxDim: 512,  quality: 82, isNormal: true },    // hair normal
    16: { maxDim: 512,  quality: 88, needsAlpha: true },  // hair_outer alpha
  };

  const bb = new BinBuilder();
  const out = {
    asset: {
      version: "2.0",
      generator: "optimize_world_npcs.mjs",
      ...(g.asset?.copyright ? { copyright: g.asset.copyright } : {}),
    },
    scene: 0,
    scenes: [{ name: "scifi_girl", nodes: [0] }],
    nodes: [{ name: "scifi_girl_root", children: [] }],
    meshes: [],
    materials: [],
    textures: [],
    images: [],
    samplers: [{ magFilter: 9729, minFilter: 9987, wrapS: 10497, wrapT: 10497 }],
    accessors: null,
    bufferViews: null,
    buffers: null,
  };

  const newTexByOrigImg = new Map();
  for (const [imgIdxStr, cfg] of Object.entries(texCfgByOrigImg)) {
    const imgIdx = Number(imgIdxStr);
    const { data, mimeType } = await optimizeTexture(getImageBuffer(src, imgIdx), cfg);
    const bv = bb.addView(data);
    const newImgIdx = out.images.length;
    out.images.push({ name: `scifi_img_${imgIdx}`, mimeType, bufferView: bv });
    const newTexIdx = out.textures.length;
    out.textures.push({ sampler: 0, source: newImgIdx, name: `scifi_tex_${imgIdx}` });
    newTexByOrigImg.set(imgIdx, newTexIdx);
  }

  const texRef = (origTexIdx, extra = {}) => {
    const origImgIdx = g.textures[origTexIdx]?.source;
    const ti = newTexByOrigImg.get(origImgIdx);
    return ti !== undefined ? { index: ti, ...extra } : undefined;
  };

  for (const oi of keptOrigMats) {
    const om = g.materials[oi];
    const sg = om.extensions?.KHR_materials_pbrSpecularGlossiness || {};
    const df = sg.diffuseFactor || [1, 1, 1, 1];
    const gf = sg.glossinessFactor ?? 0.5;
    const sf = sg.specularFactor || [0, 0, 0];
    const maxSpec = Math.max(sf[0] || 0, sf[1] || 0, sf[2] || 0);

    // Per-material physically tuned MetallicRoughness conversion
    let baseColorFactor = df.slice();
    let metallicFactor = 0.05;
    let roughnessFactor = clamp(1 - gf * 0.72, 0.08, 0.92);

    if (om.name === "body") {
      baseColorFactor = [1, 1, 1, 1];
      metallicFactor = 0.04;
      roughnessFactor = 0.52;
    } else if (om.name === "cloth") {
      // Lift dark specGloss diffuseFactor (0.3) so metallic-roughness tactical suit reads richly in daylight & neon
      baseColorFactor = [0.62, 0.62, 0.62, 1];
      metallicFactor = 0.28;
      roughnessFactor = 0.44;
    } else if (om.name === "eyes_outer") {
      baseColorFactor = [1, 1, 1, 0.08];
      metallicFactor = 0.10;
      roughnessFactor = 0.06;
    } else if (om.name === "tear") {
      baseColorFactor = [1, 1, 1, 0.06];
      metallicFactor = 0.05;
      roughnessFactor = 0.08;
    } else if (om.name === "ring") {
      baseColorFactor = [0.12, 0.12, 0.12, 1];
      metallicFactor = 0.45;
      roughnessFactor = 0.48;
    } else if (om.name === "light") {
      baseColorFactor = [1, 1, 1, 1];
      metallicFactor = 0.0;
      roughnessFactor = 0.40;
    } else if (om.name === "hair_inner") {
      metallicFactor = 0.05;
      roughnessFactor = 0.48;
    } else if (om.name === "hair_outer") {
      metallicFactor = 0.05;
      roughnessFactor = 0.40;
    } else {
      metallicFactor = clamp((maxSpec - 0.04) * 0.35, 0, 0.6);
    }

    const pbr = {
      baseColorFactor,
      metallicFactor,
      roughnessFactor,
    };
    if (sg.diffuseTexture) {
      const tr = texRef(sg.diffuseTexture.index);
      if (tr) pbr.baseColorTexture = tr;
    }
    const nm = {
      name: om.name,
      pbrMetallicRoughness: pbr,
    };
    if (om.doubleSided) nm.doubleSided = true;
    if (om.alphaMode) nm.alphaMode = om.alphaMode;
    if (om.alphaCutoff !== undefined) nm.alphaCutoff = om.alphaCutoff;
    if (om.emissiveFactor) nm.emissiveFactor = om.emissiveFactor.slice();
    if (om.emissiveTexture) {
      const tr = texRef(om.emissiveTexture.index);
      if (tr) nm.emissiveTexture = tr;
    }
    if (om.normalTexture) {
      const tr = texRef(om.normalTexture.index, om.normalTexture.scale !== undefined ? { scale: om.normalTexture.scale } : {});
      if (tr) nm.normalTexture = tr;
    }
    if (om.occlusionTexture) {
      const tr = texRef(om.occlusionTexture.index, om.occlusionTexture.strength !== undefined ? { strength: om.occlusionTexture.strength } : {});
      if (tr) nm.occlusionTexture = tr;
    }
    out.materials.push(nm);
  }

  for (const part of rawParts) {
    let prim = weldPrim(part.prim, { creaseCos: 0.85 });
    const target = targetByMat[part.matOrigIdx];
    if (target && prim.triCount > target) {
      prim = simplifyPrim(prim, target, { lockBorder: true, maxError: 0.04, permissive: true });
    }
    prim.material = matIdxMap.get(part.matOrigIdx);
    const gltfPrim = writePrimitiveToBin(bb, prim);
    const meshIdx = out.meshes.length;
    out.meshes.push({ name: part.name, primitives: [gltfPrim] });
    const nodeIdx = out.nodes.length;
    out.nodes.push({ name: part.name, mesh: meshIdx });
    out.nodes[0].children.push(nodeIdx);
  }

  const bin = bb.concat();
  out.accessors = bb.accessors;
  out.bufferViews = bb.bufferViews;
  out.buffers = [{ byteLength: bin.length }];

  const bytes = writeGlb(outPath, out, bin);
  console.log(`[ok] ${"scifi_girl.glb".padEnd(28)} ${(src.bytes / 1e6).toFixed(2)}MB -> ${(bytes / 1e6).toFixed(2)}MB (SpecGloss->MR, stripped ground+fuzz)`);
  return outPath;
}

// ---------------------------------------------------------------------------
// 3. NOBLE CRAFTSMAN (Strip Plane001, keep anvil+hammer+hot iron+sparks, 4K->1K, H=1.84m)
// ---------------------------------------------------------------------------
async function buildNobleCraftsman() {
  const srcPath = path.join(SRC_DIR, "the_noble_craftsman.glb");
  const outPath = path.join(OUT_DIR, "noble_craftsman.glb");
  const src = loadGlb(srcPath);
  const g = src.gltf;
  const { world } = computeNodeWorlds(g);

  // Strip Plane001 (ground disc, mat[2]) and group all other meshes by material (3 draw calls: anvil, craftsman+tools, sparks!)
  const byMat = new Map();
  g.nodes.forEach((nd, ni) => {
    if (nd.mesh === undefined) return;
    const mesh = g.meshes[nd.mesh];
    if (/Plane001/i.test(nd.name || "") || /Plane001/i.test(mesh.name || "")) return;
    const wm = world[ni];
    const nmat = mat3InvTranspose(wm);
    for (const p of mesh.primitives) {
      if (p.material === 2) continue; // ground disc material
      const pos = readAccessor(src, p.attributes.POSITION);
      const nV = pos.length / 3;
      const nrm = p.attributes.NORMAL !== undefined ? readAccessor(src, p.attributes.NORMAL) : null;
      const uv = p.attributes.TEXCOORD_0 !== undefined ? readAccessor(src, p.attributes.TEXCOORD_0) : null;
      const idx = Uint32Array.from(readAccessor(src, p.indices, { raw: true }));

      const wPos = new Float64Array(nV * 3);
      const wNrm = nrm ? new Float64Array(nV * 3) : null;
      for (let v = 0; v < nV; v++) {
        const [wx, wy, wz] = xformPoint(wm, pos[v * 3], pos[v * 3 + 1], pos[v * 3 + 2]);
        wPos[v * 3] = wx; wPos[v * 3 + 1] = wy; wPos[v * 3 + 2] = wz;
        if (wNrm) {
          const [nx, ny, nz] = xformNormal(nmat, nrm[v * 3], nrm[v * 3 + 1], nrm[v * 3 + 2]);
          wNrm[v * 3] = nx; wNrm[v * 3 + 1] = ny; wNrm[v * 3 + 2] = nz;
        }
      }
      const list = byMat.get(p.material) || [];
      list.push(compactPrim({
        material: p.material,
        pos: wPos,
        nrm: wNrm,
        uv,
        indices: idx,
        vertCount: nV,
        triCount: idx.length / 3,
      }));
      byMat.set(p.material, list);
    }
  });

  const mergedGroups = [...byMat.entries()]
    .sort((a, b) => a[0] - b[0])
    .map(([matOrigIdx, list]) => ({ matOrigIdx, prim: mergePrims(list) }));

  // Normalize to H = 1.84m, minY = 0, centered X/Z
  const bMin = [Infinity, Infinity, Infinity];
  const bMax = [-Infinity, -Infinity, -Infinity];
  for (const grp of mergedGroups) {
    const p = grp.prim.pos;
    for (let v = 0; v < grp.prim.vertCount; v++) {
      for (let c = 0; c < 3; c++) {
        if (p[v * 3 + c] < bMin[c]) bMin[c] = p[v * 3 + c];
        if (p[v * 3 + c] > bMax[c]) bMax[c] = p[v * 3 + c];
      }
    }
  }
  const s = 1.84 / (bMax[1] - bMin[1]);
  const cx = (bMin[0] + bMax[0]) * 0.5;
  const cz = (bMin[2] + bMax[2]) * 0.5;
  for (const grp of mergedGroups) {
    const p = grp.prim.pos;
    for (let v = 0; v < grp.prim.vertCount; v++) {
      p[v * 3] = (p[v * 3] - cx) * s;
      p[v * 3 + 1] = (p[v * 3 + 1] - bMin[1]) * s;
      p[v * 3 + 2] = (p[v * 3 + 2] - cz) * s;
    }
  }

  const texCfgs = {
    0: { maxDim: 512,  quality: 84, needsAlpha: false }, // anvil
    1: { maxDim: 1024, quality: 84, needsAlpha: false }, // craftsman + hammer + iron baseColor
    2: { maxDim: 512,  quality: 82, needsAlpha: false }, // hot iron emissive
    4: { maxDim: 128,  quality: 90, needsAlpha: true },  // sparks alpha
    5: { maxDim: 128,  quality: 84, needsAlpha: false }, // sparks emissive
  };

  const bb = new BinBuilder();
  const out = {
    asset: {
      version: "2.0",
      generator: "optimize_world_npcs.mjs",
      ...(g.asset?.copyright ? { copyright: g.asset.copyright } : {}),
    },
    scene: 0,
    scenes: [{ name: "noble_craftsman", nodes: [0] }],
    nodes: [{ name: "noble_craftsman_root", children: [] }],
    meshes: [],
    materials: [],
    textures: [],
    images: [],
    samplers: [{ magFilter: 9729, minFilter: 9987, wrapS: 10497, wrapT: 10497 }],
    accessors: null,
    bufferViews: null,
    buffers: null,
  };

  const newTexByOrigImg = new Map();
  for (const [imgIdxStr, cfg] of Object.entries(texCfgs)) {
    const imgIdx = Number(imgIdxStr);
    const { data, mimeType } = await optimizeTexture(getImageBuffer(src, imgIdx), cfg);
    const bv = bb.addView(data);
    const newImgIdx = out.images.length;
    out.images.push({ name: `craftsman_img_${imgIdx}`, mimeType, bufferView: bv });
    const newTexIdx = out.textures.length;
    out.textures.push({ sampler: 0, source: newImgIdx });
    newTexByOrigImg.set(imgIdx, newTexIdx);
  }

  const matNameByOrig = { 0: "anvil", 1: "craftsman_body_tools", 3: "sparks" };
  for (const grp of mergedGroups) {
    const om = JSON.parse(JSON.stringify(g.materials[grp.matOrigIdx]));
    const remap = (ref) => {
      if (!ref || ref.index === undefined) return undefined;
      const origImg = g.textures[ref.index]?.source;
      const ti = newTexByOrigImg.get(origImg);
      return ti !== undefined ? { index: ti } : undefined;
    };
    if (om.pbrMetallicRoughness?.baseColorTexture) {
      om.pbrMetallicRoughness.baseColorTexture = remap(om.pbrMetallicRoughness.baseColorTexture);
    }
    if (om.emissiveTexture) om.emissiveTexture = remap(om.emissiveTexture);
    const newMatIdx = out.materials.length;
    out.materials.push(om);

    const prim = weldPrim(grp.prim, { creaseCos: 0.90 });
    prim.material = newMatIdx;
    const gltfPrim = writePrimitiveToBin(bb, prim);
    const meshIdx = out.meshes.length;
    const nm = matNameByOrig[grp.matOrigIdx] || `part_${grp.matOrigIdx}`;
    out.meshes.push({ name: nm, primitives: [gltfPrim] });
    const nodeIdx = out.nodes.length;
    out.nodes.push({ name: nm, mesh: meshIdx });
    out.nodes[0].children.push(nodeIdx);
  }

  const bin = bb.concat();
  out.accessors = bb.accessors;
  out.bufferViews = bb.bufferViews;
  out.buffers = [{ byteLength: bin.length }];

  const bytes = writeGlb(outPath, out, bin);
  console.log(`[ok] ${"noble_craftsman.glb".padEnd(28)} ${(src.bytes / 1e6).toFixed(2)}MB -> ${(bytes / 1e6).toFixed(2)}MB (stripped Plane001, H=1.84m)`);
  return outPath;
}

// ---------------------------------------------------------------------------
// 10. RUMI IDOL (Merge 8 chunks 950K tris -> smooth arm-relax -> decimate ~29K -> +Z, H=1.70m)
// ---------------------------------------------------------------------------
async function buildRumiIdol() {
  const srcPath = path.join(SRC_DIR, "rumi_kpop_demon_hunters_furry_t-pose_3d_model.glb");
  const outPath = path.join(OUT_DIR, "rumi_idol.glb");
  const src = loadGlb(srcPath);
  const g = src.gltf;
  const { world } = computeNodeWorlds(g);

  // Merge all 8 chunks into one continuous mesh in normalized +Z-facing Y-up coordinates
  const chunks = [];
  g.nodes.forEach((nd, ni) => {
    if (nd.mesh === undefined) return;
    const wm = world[ni];
    const nmat = mat3InvTranspose(wm);
    for (const p of g.meshes[nd.mesh].primitives) {
      const pos = readAccessor(src, p.attributes.POSITION);
      const nrm = readAccessor(src, p.attributes.NORMAL);
      const uv = readAccessor(src, p.attributes.TEXCOORD_0);
      const idx = Uint32Array.from(readAccessor(src, p.indices, { raw: true }));
      const nV = pos.length / 3;
      const wPos = new Float64Array(nV * 3);
      const wNrm = new Float64Array(nV * 3);
      for (let v = 0; v < nV; v++) {
        const [wx, wy, wz] = xformPoint(wm, pos[v * 3], pos[v * 3 + 1], pos[v * 3 + 2]);
        // Rotate -90 deg around Y (x' = -z, z' = +x) so feet/face point +Z and tail points -Z!
        wPos[v * 3] = -wz;
        wPos[v * 3 + 1] = wy;
        wPos[v * 3 + 2] = wx;
        const [nx, ny, nz] = xformNormal(nmat, nrm[v * 3], nrm[v * 3 + 1], nrm[v * 3 + 2]);
        wNrm[v * 3] = -nz;
        wNrm[v * 3 + 1] = ny;
        wNrm[v * 3 + 2] = nx;
      }
      chunks.push({ material: 0, pos: wPos, nrm: wNrm, uv, indices: idx, vertCount: nV, triCount: idx.length / 3 });
    }
  });

  let merged = mergePrims(chunks);

  // Normalize to H = 1.70m, minY = 0, centered X/Z BEFORE arm relaxation
  const normalizeInPlace = (m, targetH = null) => {
    const bMin = [Infinity, Infinity, Infinity];
    const bMax = [-Infinity, -Infinity, -Infinity];
    for (let v = 0; v < m.vertCount; v++) {
      for (let c = 0; c < 3; c++) {
        const val = m.pos[v * 3 + c];
        if (val < bMin[c]) bMin[c] = val;
        if (val > bMax[c]) bMax[c] = val;
      }
    }
    const s = targetH ? targetH / (bMax[1] - bMin[1]) : 1.0;
    const cx = (bMin[0] + bMax[0]) * 0.5;
    const cz = (bMin[2] + bMax[2]) * 0.5;
    for (let v = 0; v < m.vertCount; v++) {
      m.pos[v * 3] = (m.pos[v * 3] - cx) * s;
      m.pos[v * 3 + 1] = (m.pos[v * 3 + 1] - bMin[1]) * s;
      m.pos[v * 3 + 2] = (m.pos[v * 3 + 2] - cz) * s;
    }
  };

  normalizeInPlace(merged, 1.70);

  // Apply smooth offline arm relaxation on full high-res mesh BEFORE decimation so deltoid curvature is ultra smooth!
  const armInfo = relaxArmsVertices(merged, { dropDeg: 57, forwardDeg: 6, label: "rumi_idol" });
  // Re-center X/Z and snap minY = 0 after arm-drop
  normalizeInPlace(merged, null);

  // Weld chunk seams and decimate 950K -> ~29K tris cleanly via meshoptimizer
  // Note: Tripo 8-chunk seams share positions & UVs; simplifyWithAttributes with Permissive preserves UVs cleanly
  const nV = merged.vertCount;
  const fPos = new Float32Array(nV * 3);
  const fAttr = new Float32Array(nV * 5);
  for (let v = 0; v < nV; v++) {
    fPos[v * 3] = merged.pos[v * 3];
    fPos[v * 3 + 1] = merged.pos[v * 3 + 1];
    fPos[v * 3 + 2] = merged.pos[v * 3 + 2];
    fAttr[v * 5] = merged.nrm[v * 3];
    fAttr[v * 5 + 1] = merged.nrm[v * 3 + 1];
    fAttr[v * 5 + 2] = merged.nrm[v * 3 + 2];
    fAttr[v * 5 + 3] = merged.uv[v * 2];
    fAttr[v * 5 + 4] = merged.uv[v * 2 + 1];
  }
  const [reducedIdx] = MeshoptSimplifier.simplifyWithAttributes(
    merged.indices, fPos, 3, fAttr, 5, [0.08, 0.08, 0.08, 1.0, 1.0], null, 29000 * 3, 0.015, ["Permissive"]
  );
  const finalPrim = compactPrim({ ...merged, indices: reducedIdx });
  normalizeInPlace(finalPrim, 1.70);

  const bb = new BinBuilder();
  const out = {
    asset: {
      version: "2.0",
      generator: "optimize_world_npcs.mjs",
      ...(g.asset?.copyright ? { copyright: g.asset.copyright } : {}),
    },
    scene: 0,
    scenes: [{ name: "rumi_idol", nodes: [0] }],
    nodes: [{ name: "rumi_idol", mesh: 0 }],
    meshes: [],
    materials: [],
    textures: [],
    images: [],
    samplers: [{ magFilter: 9729, minFilter: 9987, wrapS: 10497, wrapT: 10497 }],
    accessors: null,
    bufferViews: null,
    buffers: null,
  };

  // Compress 3 textures: [0]=baseColor (1024px), [1]=metallicRoughness (512px), [2]=normal (512px)
  const rumiTexCfgs = [
    { maxDim: 1024, quality: 84, needsAlpha: false },
    { maxDim: 512,  quality: 80, isLinear: true },
    { maxDim: 512,  quality: 82, isNormal: true },
  ];
  for (let i = 0; i < 3; i++) {
    const { data, mimeType } = await optimizeTexture(getImageBuffer(src, i), rumiTexCfgs[i]);
    const bv = bb.addView(data);
    out.images.push({ name: `rumi_img_${i}`, mimeType, bufferView: bv });
    out.textures.push({ sampler: 0, source: i });
  }

  out.materials.push({
    name: "rumi_idol_mat",
    pbrMetallicRoughness: {
      baseColorTexture: { index: 0 },
      metallicRoughnessTexture: { index: 1 },
    },
    normalTexture: { index: 2 },
  });

  const gltfPrim = writePrimitiveToBin(bb, finalPrim);
  out.meshes.push({ name: "rumi_idol_mesh", primitives: [gltfPrim] });

  const bin = bb.concat();
  out.accessors = bb.accessors;
  out.bufferViews = bb.bufferViews;
  out.buffers = [{ byteLength: bin.length }];

  const bytes = writeGlb(outPath, out, bin);
  console.log(`[ok] ${"rumi_idol.glb".padEnd(28)} ${(src.bytes / 1e6).toFixed(2)}MB -> ${(bytes / 1e6).toFixed(2)}MB (${finalPrim.triCount} tris, armRelax=${JSON.stringify(armInfo)})`);
  return outPath;
}

// ---------------------------------------------------------------------------
// 11. 20 LOW-POLY CITIZEN NPC PACK SPLITTER (models/npcs/pack/npc_01..20.glb)
// ---------------------------------------------------------------------------
async function buildCitizenPack() {
  const srcPath = path.join(SRC_DIR, "20_npc_characters_pack_-_lowpoly.glb");
  const src = loadGlb(srcPath);
  const g = src.gltf;
  const { world } = computeNodeWorlds(g);

  // Collect all 20 mesh nodes sorted by NPC index 01..20
  const meshNodes = [];
  g.nodes.forEach((nd, ni) => {
    if (nd.mesh === undefined) return;
    const mn = g.meshes[nd.mesh].name || nd.name || "";
    const match = mn.match(/NPC\s*(\d+)/i);
    const num = match ? parseInt(match[1], 10) : meshNodes.length + 1;
    meshNodes.push({ num, nodeIdx: ni, meshIdx: nd.mesh, name: mn });
  });
  meshNodes.sort((a, b) => a.num - b.num);
  if (meshNodes.length !== 20) {
    throw new Error(`Expected 20 NPCs in pack, found ${meshNodes.length}`);
  }

  fs.mkdirSync(PACK_OUT_DIR, { recursive: true });
  const outPaths = [];

  for (const entry of meshNodes) {
    const id = `npc_${String(entry.num).padStart(2, "0")}`;
    const outPath = path.join(PACK_OUT_DIR, `${id}.glb`);
    const mesh = g.meshes[entry.meshIdx];
    const p = mesh.primitives[0];
    const wm = world[entry.nodeIdx];
    const nmat = mat3InvTranspose(wm);

    const pos = readAccessor(src, p.attributes.POSITION);
    const nrm = p.attributes.NORMAL !== undefined ? readAccessor(src, p.attributes.NORMAL) : null;
    const uv = p.attributes.TEXCOORD_0 !== undefined ? readAccessor(src, p.attributes.TEXCOORD_0) : null;
    const idx = Uint32Array.from(readAccessor(src, p.indices, { raw: true }));
    const nV = pos.length / 3;

    const wPos = new Float64Array(nV * 3);
    const wNrm = nrm ? new Float64Array(nV * 3) : null;
    for (let v = 0; v < nV; v++) {
      const [wx, wy, wz] = xformPoint(wm, pos[v * 3], pos[v * 3 + 1], pos[v * 3 + 2]);
      wPos[v * 3] = wx; wPos[v * 3 + 1] = wy; wPos[v * 3 + 2] = wz;
      if (wNrm) {
        const [nx, ny, nz] = xformNormal(nmat, nrm[v * 3], nrm[v * 3 + 1], nrm[v * 3 + 2]);
        wNrm[v * 3] = nx; wNrm[v * 3 + 1] = ny; wNrm[v * 3 + 2] = nz;
      }
    }

    let prim = compactPrim({
      material: 0,
      pos: wPos,
      nrm: wNrm,
      uv,
      indices: idx,
      vertCount: nV,
      triCount: idx.length / 3,
    });

    // Weld duplicate FBX vertices cleanly (60 deg crease threshold handles faceted low-poly normals cleanly)
    prim = weldPrim(prim, { creaseCos: 0.50 });

    const recenter = (m) => {
      const bMin = [Infinity, Infinity, Infinity];
      const bMax = [-Infinity, -Infinity, -Infinity];
      for (let v = 0; v < m.vertCount; v++) {
        for (let c = 0; c < 3; c++) {
          const val = m.pos[v * 3 + c];
          if (val < bMin[c]) bMin[c] = val;
          if (val > bMax[c]) bMax[c] = val;
        }
      }
      const cx = (bMin[0] + bMax[0]) * 0.5;
      const cz = (bMin[2] + bMax[2]) * 0.5;
      for (let v = 0; v < m.vertCount; v++) {
        m.pos[v * 3] -= cx;
        m.pos[v * 3 + 1] -= bMin[1];
        m.pos[v * 3 + 2] -= cz;
      }
      return { W: bMax[0] - bMin[0], H: bMax[1] - bMin[1], D: bMax[2] - bMin[2] };
    };

    const beforeDims = recenter(prim);
    const armInfo = relaxArmsVertices(prim, { dropDeg: 57, forwardDeg: 5, label: id });

    // Keep each citizen crisp & lightweight (~80–180 KB each!)
    if (prim.triCount > 4500 || prim.vertCount > 3600) {
      prim = simplifyPrim(prim, 4000, { lockBorder: false, maxError: 0.045, permissive: true });
      // Some pack characters (NPC 09-14) have per-polygon UV islands (~1.5 verts/tri);
      // trim cleanly so every standalone GLB stays <= 185 KB while preserving crisp silhouettes.
      if (prim.vertCount > 4100) {
        prim = simplifyPrim(prim, 2750, { lockBorder: false, maxError: 0.06, permissive: true });
      }
    }
    const afterDims = recenter(prim);

    // Extract & compress this citizen's own texture to 512px JPG
    const origMat = g.materials[p.material];
    const origTexIdx = origMat.pbrMetallicRoughness?.baseColorTexture?.index;
    const origImgIdx = g.textures[origTexIdx]?.source;
    const { data: texData, mimeType } = await optimizeTexture(getImageBuffer(src, origImgIdx), {
      maxDim: 512,
      quality: 78,
      needsAlpha: false,
    });

    const bb = new BinBuilder();
    const imgBv = bb.addView(texData);
    const gltfPrim = writePrimitiveToBin(bb, prim);

    const out = {
      asset: {
        version: "2.0",
        generator: "optimize_world_npcs.mjs",
        ...(g.asset?.copyright ? { copyright: g.asset.copyright } : {}),
      },
      scene: 0,
      scenes: [{ name: id, nodes: [0] }],
      nodes: [{ name: id, mesh: 0 }],
      meshes: [{ name: id, primitives: [gltfPrim] }],
      materials: [{
        name: `${id}_mat`,
        doubleSided: true,
        pbrMetallicRoughness: {
          baseColorTexture: { index: 0 },
          metallicFactor: 0.0,
          roughnessFactor: 0.82,
        },
      }],
      textures: [{ sampler: 0, source: 0 }],
      images: [{ name: `${id}_tex`, mimeType, bufferView: imgBv }],
      samplers: [{ magFilter: 9729, minFilter: 9987, wrapS: 10497, wrapT: 10497 }],
      accessors: bb.accessors,
      bufferViews: bb.bufferViews,
      buffers: null,
    };

    const bin = bb.concat();
    out.buffers = [{ byteLength: bin.length }];
    const bytes = writeGlb(outPath, out, bin);
    console.log(
      `[ok] pack/${id}.glb               ${(bytes / 1024).toFixed(0).padStart(4)}KB | ${String(prim.triCount).padStart(5)} tris | W ${beforeDims.W.toFixed(2)}->${afterDims.W.toFixed(2)}m H=${afterDims.H.toFixed(2)}m | armY=${JSON.stringify(armInfo?.armYNorm)}`
    );
    outPaths.push(outPath);
  }
  return outPaths;
}

// ---------------------------------------------------------------------------
// Comprehensive Verification (Structural + Three.js r170 GLTFLoader + git check-ignore)
// ---------------------------------------------------------------------------
async function verifyAll(allEntries) {
  console.log("\n================================================================================================================================");
  console.log("VERIFICATION — ALL 30 OUTPUT GLBs (Structural + NaN + World BBox + Three.js r170 GLTFLoader + git check-ignore)");
  console.log("================================================================================================================================");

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

  const failures = [];
  let totalBytes = 0;
  const rows = [];

  try {
    const THREE = await import(threeUrl);
    const { GLTFLoader } = await import(loaderUrl);
    const loader = new GLTFLoader();

    for (const entry of allEntries) {
      const rel = path.relative(ROOT_DIR, entry.outPath).replace(/\\/g, "/");
      const src = loadGlb(entry.outPath);
      const g = src.gltf;
      totalBytes += src.bytes;
      const mb = src.bytes / 1e6;

      // 1. Check size budget
      if (entry.maxMB && mb > entry.maxMB) {
        failures.push(`${rel}: ${mb.toFixed(2)} MB exceeds target ${entry.maxMB.toFixed(2)} MB`);
      }

      // 2. Check extensionsRequired (MUST NOT contain KHR_materials_pbrSpecularGlossiness!)
      const extReq = g.extensionsRequired || [];
      const extUsed = g.extensionsUsed || [];
      if (extReq.includes("KHR_materials_pbrSpecularGlossiness") || extUsed.includes("KHR_materials_pbrSpecularGlossiness")) {
        failures.push(`${rel}: still references KHR_materials_pbrSpecularGlossiness`);
      }

      // 3. NaN/Inf scan across all accessors
      let nanCount = 0;
      for (let ai = 0; ai < g.accessors.length; ai++) {
        const d = readAccessor(src, ai);
        for (let k = 0; k < d.length; k++) if (!Number.isFinite(d[k])) nanCount++;
      }
      if (nanCount > 0) failures.push(`${rel}: ${nanCount} NaN/Inf values in accessors`);

      // 4. Verify every embedded image decodes cleanly with sharp
      for (let ii = 0; ii < (g.images || []).length; ii++) {
        const meta = await sharp(getImageBuffer(src, ii)).metadata();
        if (!meta.width || !meta.height) failures.push(`${rel}: image[${ii}] failed sharp decode`);
      }

      // 5. Compute exact world BBox (CPU skinning for skinned meshes, node world matrix for static)
      const { world } = computeNodeWorlds(g);
      const bMin = [Infinity, Infinity, Infinity];
      const bMax = [-Infinity, -Infinity, -Infinity];
      let totalTris = 0;
      let meshCount = 0;
      let skinned = false;

      g.nodes.forEach((nd, ni) => {
        if (nd.mesh === undefined) return;
        meshCount++;
        const mesh = g.meshes[nd.mesh];
        const isSk = nd.skin !== undefined;
        if (isSk) skinned = true;
        let skinMats = null;
        if (isSk) {
          const sk = g.skins[nd.skin];
          const ibm = readAccessor(src, sk.inverseBindMatrices);
          skinMats = sk.joints.map((jn, ji) => mat4Mul(world[jn], ibm.subarray(ji * 16, ji * 16 + 16)));
        }
        for (const p of mesh.primitives) {
          const pos = readAccessor(src, p.attributes.POSITION);
          const nV = pos.length / 3;
          const idxCount = p.indices !== undefined ? g.accessors[p.indices].count : nV;
          totalTris += idxCount / 3;
          if (isSk && p.attributes.JOINTS_0 !== undefined && p.attributes.WEIGHTS_0 !== undefined) {
            const jr = readAccessor(src, p.attributes.JOINTS_0, { raw: true });
            const wr = readAccessor(src, p.attributes.WEIGHTS_0);
            for (let v = 0; v < nV; v++) {
              let ax = 0, ay = 0, az = 0;
              for (let k = 0; k < 4; k++) {
                const w = wr[v * 4 + k];
                if (!w) continue;
                const q = xformPoint(skinMats[jr[v * 4 + k]], pos[v * 3], pos[v * 3 + 1], pos[v * 3 + 2]);
                ax += w * q[0]; ay += w * q[1]; az += w * q[2];
              }
              if (ax < bMin[0]) bMin[0] = ax; if (ax > bMax[0]) bMax[0] = ax;
              if (ay < bMin[1]) bMin[1] = ay; if (ay > bMax[1]) bMax[1] = ay;
              if (az < bMin[2]) bMin[2] = az; if (az > bMax[2]) bMax[2] = az;
            }
          } else {
            const wm = world[ni];
            for (let v = 0; v < nV; v++) {
              const q = xformPoint(wm, pos[v * 3], pos[v * 3 + 1], pos[v * 3 + 2]);
              if (q[0] < bMin[0]) bMin[0] = q[0]; if (q[0] > bMax[0]) bMax[0] = q[0];
              if (q[1] < bMin[1]) bMin[1] = q[1]; if (q[1] > bMax[1]) bMax[1] = q[1];
              if (q[2] < bMin[2]) bMin[2] = q[2]; if (q[2] > bMax[2]) bMax[2] = q[2];
            }
          }
        }
      });

      const H = bMax[1] - bMin[1];
      const W = bMax[0] - bMin[0];
      const D = bMax[2] - bMin[2];
      const cx = (bMin[0] + bMax[0]) * 0.5;
      const cz = (bMin[2] + bMax[2]) * 0.5;

      if (Math.abs(bMin[1]) > 0.02) failures.push(`${rel}: minY=${bMin[1].toFixed(4)} not grounded at 0`);
      if (Math.abs(cx) > 0.03) failures.push(`${rel}: centerX=${cx.toFixed(4)} not centered`);
      if (Math.abs(cz) > 0.03) failures.push(`${rel}: centerZ=${cz.toFixed(4)} not centered`);
      if (H < 1.35 || H > 2.15) failures.push(`${rel}: height H=${H.toFixed(3)}m out of realistic humanoid range`);

      // 5b. Extra skinning integrity check (JOINTS_0 in range, WEIGHTS_0 sum == 255)
      if (g.skins?.length) {
        for (const nd of g.nodes) {
          if (nd.mesh === undefined || nd.skin === undefined) continue;
          const nJ = g.skins[nd.skin].joints.length;
          for (const p of g.meshes[nd.mesh].primitives) {
            const jr = readAccessor(src, p.attributes.JOINTS_0, { raw: true });
            const wr = readAccessor(src, p.attributes.WEIGHTS_0, { raw: true });
            const nV = g.accessors[p.attributes.POSITION].count;
            let jBad = 0, wBad = 0;
            for (let v = 0; v < nV; v++) {
              let s = 0;
              for (let k = 0; k < 4; k++) {
                if (jr[v * 4 + k] >= nJ) jBad++;
                s += wr[v * 4 + k];
              }
              if (s !== 255) wBad++;
            }
            if (jBad > 0) failures.push(`${rel}: ${jBad} JOINTS_0 indices out of range (>= ${nJ})`);
            if (wBad > 0) failures.push(`${rel}: ${wBad} vertices have WEIGHTS_0 byte sum != 255`);
          }
        }
      }

      // 5c. Per-model contract assertions
      if (rel === "models/npcs/alf_silver_palace.glb") {
        if ((g.skins?.length || 0) !== 1) failures.push(`${rel}: expected 1 skin after stripping 4 props, got ${g.skins?.length}`);
        if (/Flamethrower|Reactor|Rifle|Suitcase/i.test(JSON.stringify(g.nodes))) failures.push(`${rel}: side prop node still present`);
      }
      if (rel === "models/npcs/bentham_silver_palace.glb") {
        if ((g.skins?.length || 0) !== 1) failures.push(`${rel}: expected 1 skin after stripping 2 props, got ${g.skins?.length}`);
        if (/Leatherbag|Whip/i.test(JSON.stringify(g.nodes))) failures.push(`${rel}: side prop node still present`);
      }
      if (rel === "models/npcs/scifi_girl.glb") {
        if (/ground/i.test(JSON.stringify(g.materials))) failures.push(`${rel}: ground material still present`);
      }
      if (rel === "models/npcs/noble_craftsman.glb") {
        if (/Plane001/i.test(JSON.stringify(g.nodes))) failures.push(`${rel}: Plane001 still present`);
      }

      // 6. Parse cleanly with Three.js r170 GLTFLoader + verify skeleton update & zero NaN boneMatrices
      const rawBuf = fs.readFileSync(entry.outPath);
      const ab = rawBuf.buffer.slice(rawBuf.byteOffset, rawBuf.byteOffset + rawBuf.byteLength);
      let threeOk = false;
      try {
        const parsed = await new Promise((resolve, reject) => loader.parse(ab, "", resolve, reject));
        parsed.scene.updateMatrixWorld(true);
        let parsedMeshes = 0;
        let badBoneMat = 0;
        parsed.scene.traverse((obj) => {
          if (obj.isMesh || obj.isSkinnedMesh) parsedMeshes++;
          if (obj.isSkinnedMesh) {
            obj.skeleton.update();
            for (let i = 0; i < obj.skeleton.boneMatrices.length; i++) {
              if (!Number.isFinite(obj.skeleton.boneMatrices[i])) badBoneMat++;
            }
          }
        });
        threeOk = parsedMeshes === meshCount && badBoneMat === 0;
        if (!threeOk) failures.push(`${rel}: Three.js r${THREE.REVISION} check mismatch (meshes=${parsedMeshes}/${meshCount}, badBoneMat=${badBoneMat})`);
      } catch (err) {
        failures.push(`${rel}: Three.js GLTFLoader.parse threw: ${err.message}`);
      }

      // 7. Check git check-ignore (exit code 1 = NOT ignored -> GOOD; exit code 0 = IGNORED -> FAIL!)
      let gitIgnored = false;
      try {
        execFileSync("git", ["check-ignore", "-q", rel], { cwd: ROOT_DIR, stdio: "ignore" });
        gitIgnored = true;
      } catch (err) {
        gitIgnored = err.status === 0;
      }
      if (gitIgnored) failures.push(`${rel}: IGNORED by .gitignore!`);

      rows.push({
        rel,
        mb: mb.toFixed(3),
        tris: Math.round(totalTris),
        meshes: meshCount,
        skinned: skinned ? "YES" : "no",
        extReq: extReq.length ? extReq.join(",") : "none",
        minY: bMin[1].toFixed(3),
        H: H.toFixed(2),
        W: W.toFixed(2),
        D: D.toFixed(2),
        cx: cx.toFixed(3),
        cz: cz.toFixed(3),
        nan: nanCount,
        threeOk: threeOk ? "OK" : "FAIL",
        git: gitIgnored ? "IGNORED" : "TRACKED",
      });
    }
  } finally {
    hooks.deregister();
    if (origCreateImageBitmap === undefined) delete globalThis.createImageBitmap;
    else globalThis.createImageBitmap = origCreateImageBitmap;
    if (origSelf === undefined) delete globalThis.self;
    else globalThis.self = origSelf;
  }

  console.log(
    "File".padEnd(36) +
    "MB".padStart(7) +
    "Tris".padStart(8) +
    "Mesh".padStart(5) +
    "Skin".padStart(5) +
    "ExtReq".padStart(7) +
    "minY".padStart(7) +
    "H".padStart(6) +
    "W".padStart(6) +
    "D".padStart(6) +
    "cX".padStart(7) +
    "cZ".padStart(7) +
    "NaN".padStart(4) +
    "Three".padStart(6) +
    "Git".padStart(9)
  );
  console.log("-".repeat(128));
  for (const r of rows) {
    console.log(
      r.rel.padEnd(36) +
      r.mb.padStart(7) +
      String(r.tris).padStart(8) +
      String(r.meshes).padStart(5) +
      r.skinned.padStart(5) +
      r.extReq.padStart(7) +
      r.minY.padStart(7) +
      r.H.padStart(6) +
      r.W.padStart(6) +
      r.D.padStart(6) +
      r.cx.padStart(7) +
      r.cz.padStart(7) +
      String(r.nan).padStart(4) +
      r.threeOk.padStart(6) +
      r.git.padStart(9)
    );
  }
  console.log("-".repeat(128));
  console.log(`TOTAL: ${rows.length} GLBs | ${(totalBytes / 1e6).toFixed(2)} MB on disk`);

  if (failures.length) {
    console.error(`\n[FAILED] ${failures.length} verification error(s):\n  - ${failures.join("\n  - ")}`);
    process.exit(1);
  }
  console.log("\n[PASS] ALL 30 NPC GLBs PASSED 100% OF VERIFICATION CHECKS!");
}

// ---------------------------------------------------------------------------
// Main Pipeline
// ---------------------------------------------------------------------------
async function main() {
  const t0 = Date.now();
  await MeshoptSimplifier.ready;
  fs.mkdirSync(OUT_DIR, { recursive: true });
  fs.mkdirSync(PACK_OUT_DIR, { recursive: true });

  console.log("[wave57] Optimizing 10 Hero NPC GLBs + splitting 20 Pack Citizen GLBs...\n");

  const verifyList = [];

  // 1. Sci-Fi Girl
  verifyList.push({ outPath: await buildScifiGirl(), maxMB: 2.8 });

  // 2. Hakos Baelz
  verifyList.push({
    outPath: await optimizeSkinnedGlb({
      id: "hakos_baelz",
      srcFile: "hakos_baelz_kimono_outfit.glb",
      outFile: "hakos_baelz.glb",
      targetHeight: null, // natural 1.63m
      dropColor0: false,  // quantized to U8(N) = 180KB
      texConfigFn: () => ({ maxDim: 1024, quality: 84 }),
    }),
    maxMB: 2.8,
  });

  // 3. Noble Craftsman
  verifyList.push({ outPath: await buildNobleCraftsman(), maxMB: 1.2 });

  // 4. Odin Elf Female
  verifyList.push({
    outPath: await optimizeSkinnedGlb({
      id: "odin_elf",
      srcFile: "odin_npc_elf_female.glb",
      outFile: "odin_elf.glb",
      targetHeight: 1.72,
      dropTangents: true,
      decimateRules: [
        { match: /body02/i, targetTris: 13500, lockBorder: true, maxError: 0.035 },
        { match: /body01/i, targetTris: 7500, lockBorder: true, maxError: 0.035 },
        { match: /HR_low|HR_hi/i, targetTris: 6800, lockBorder: true, maxError: 0.035 },
      ],
      texConfigFn: (imgIdx, role) => {
        if (role.alpha) return { maxDim: 512, quality: 86, needsAlpha: true };
        if (role.baseColor) return { maxDim: 1024, quality: 80 };
        if (role.linear) return { maxDim: 256, quality: 75 };
        return { maxDim: 512, quality: 76 };
      },
    }),
    maxMB: 2.8,
  });

  // 5. AFK Journey Dolly
  verifyList.push({
    outPath: await optimizeSkinnedGlb({
      id: "afk_journey_dolly",
      srcFile: "afk_journey_npc.glb",
      outFile: "afk_journey_dolly.glb",
      targetHeight: 1.68,
      texConfigFn: () => ({ maxDim: 1024, quality: 85 }),
    }),
    maxMB: 2.5,
  });

  // 6. Ashley (Silver Palace)
  verifyList.push({
    outPath: await optimizeSkinnedGlb({
      id: "ashley_silver_palace",
      srcFile: "ashley_npc_-_silver_palace_3d_model.glb",
      outFile: "ashley_silver_palace.glb",
      targetHeight: null, // natural 1.79m
      decimateRules: [
        { match: /Body01_A/i, targetTris: 14000, lockBorder: true, maxError: 0.03 },
        { match: /Body01_B/i, targetTris: 11500, lockBorder: true, maxError: 0.03 },
        { match: /Socks01_A/i, targetTris: 6500, lockBorder: true, maxError: 0.03 },
        { match: /Hair01_A01/i, targetTris: 12500, lockBorder: true, maxError: 0.035 },
        { match: /Skin01_A/i, targetTris: 5500, lockBorder: true, maxError: 0.025 },
      ],
      texConfigFn: (imgIdx) => {
        // Large primary baseColor maps (Body, Skin, Socks, Hair, Face, Hat) -> 1024px; small eye/lash -> 512px
        const mainSet = new Set([0, 1, 2, 3, 4, 8, 9]);
        return { maxDim: mainSet.has(imgIdx) ? 1024 : 512, quality: 83 };
      },
    }),
    maxMB: 3.5,
  });

  // 7. Alf (Silver Palace) — STRIP 4 detached floating side prop rigs!
  verifyList.push({
    outPath: await optimizeSkinnedGlb({
      id: "alf_silver_palace",
      srcFile: "alf_-_silver_palace_3d_model.glb",
      outFile: "alf_silver_palace.glb",
      stripNodePatterns: [/Flamethrower01/i, /Reactor01/i, /Rifle01/i, /Suitcase01/i],
      targetHeight: null, // natural 1.52m
      decimateRules: [
        { match: /Body01_A/i, targetTris: 13500, lockBorder: true, maxError: 0.03 },
        { match: /Body01_B01/i, targetTris: 11500, lockBorder: true, maxError: 0.03 },
        { match: /Hair01_A01/i, targetTris: 8500, lockBorder: true, maxError: 0.035 },
      ],
      texConfigFn: (imgIdx) => {
        const mainSet = new Set([0, 1, 4, 5, 11, 12]);
        return { maxDim: mainSet.has(imgIdx) ? 1024 : 512, quality: 83 };
      },
    }),
    maxMB: 3.5,
  });

  // 8. Bentham (Silver Palace) — STRIP 2 detached floating side prop rigs!
  verifyList.push({
    outPath: await optimizeSkinnedGlb({
      id: "bentham_silver_palace",
      srcFile: "bentham_-_silver_palace_3d_model.glb",
      outFile: "bentham_silver_palace.glb",
      stripNodePatterns: [/Leatherbag01/i, /Whip01/i],
      targetHeight: null, // natural 1.76m
      decimateRules: [
        { match: /Body01_A/i, targetTris: 12500, lockBorder: true, maxError: 0.03 },
        { match: /Body01_B01/i, targetTris: 9500, lockBorder: true, maxError: 0.03 },
        { match: /Legblade01_A/i, targetTris: 10000, lockBorder: true, maxError: 0.03 },
        { match: /Hair01_A01/i, targetTris: 8500, lockBorder: true, maxError: 0.035 },
        { match: /Hair01_A02/i, targetTris: 6500, lockBorder: true, maxError: 0.035 },
      ],
      texConfigFn: (imgIdx) => {
        const mainSet = new Set([0, 1, 3, 4, 10, 11]);
        return { maxDim: mainSet.has(imgIdx) ? 1024 : 512, quality: 83 };
      },
    }),
    maxMB: 3.5,
  });

  // 9. Varka Knight (fix 0.020m -> 1.88m scale!)
  verifyList.push({
    outPath: await optimizeSkinnedGlb({
      id: "varka_knight",
      srcFile: "varka__npc__rigged_free.glb",
      outFile: "varka_knight.glb",
      targetHeight: 1.88,
      weldCreaseCos: 0.78,
      decimateRules: [
        { match: /Body_Avatar_Male_Claymore_Varka_Mat_Body/i, targetTris: 12000, lockBorder: true, maxError: 0.03 },
        { match: /Body_Avatar_Male_Claymore_Varka_Mat_Clothes/i, targetTris: 8500, lockBorder: true, maxError: 0.03 },
        { match: /Body_Avatar_Male_Claymore_Varka_Mat_Hair/i, targetTris: 8500, lockBorder: true, maxError: 0.03 },
      ],
      texConfigFn: () => ({ maxDim: 1024, quality: 81 }),
    }),
    maxMB: 2.2,
  });

  // 10. Rumi Idol (950K -> ~29K + smooth arm relaxation + +Z + H=1.70m)
  verifyList.push({ outPath: await buildRumiIdol(), maxMB: 2.0 });

  // 11. 20 Low-Poly Citizen Pack Split
  const packPaths = await buildCitizenPack();
  for (const p of packPaths) {
    verifyList.push({ outPath: p, maxMB: 0.20 });
  }

  await verifyAll(verifyList);
  console.log(`\n[done] All 30 NPC GLBs built & verified in ${((Date.now() - t0) / 1000).toFixed(1)}s`);
}

main().catch((err) => {
  console.error("[FATAL]", err);
  process.exit(1);
});
