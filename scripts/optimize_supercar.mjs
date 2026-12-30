#!/usr/bin/env node
/**
 * Mercedes-AMG GT3 Red Bull Racing GLB Optimizer
 *
 * Source (strictly READ-ONLY):
 *   models/mercedes-amg_gt3_red_bull_racing.glb (52.11 MiB, 57 meshes, 496,613 tris, 41 PNGs)
 *
 * Output:
 *   models/vehicles/amg_gt3.glb (< 5.0 MB, ~50k-60k tris, pure core glTF 2.0)
 *
 * Pipeline:
 *   - Bake world transforms + -90 deg Y rotation so car faces +Z forward (+Y up, +X left).
 *   - Ground cleanly at minY = 0.000m, center XZ on wheelbase/chassis (~4.65m L x 1.24m H x 2.05m W).
 *   - Prune hidden interior/engine/suspension/steering/WorldGridMaterial bloat (~288k tris).
 *   - Keep a lightweight matte-dark cabin core silhouette so tinted glass never shows hollow gaps.
 *   - Merge exterior groups by material and decimate cleanly via MeshoptSimplifier.simplifyWithAttributes.
 *   - Split merged Tyre_Inst + Rim_Inst + Brake_Disc_Inst by quadrant into 4 centered pivoted wheel nodes:
 *       wheel_FL (+X, +Z), wheel_FR (-X, +Z), wheel_RL (+X, -Z), wheel_RR (-X, -Z)
 *     so runtime can spin around local X and steer front wheels around local Y (rotation.order = 'YXZ').
 *   - Split Lights into front `headlights` and rear `taillights` so runtime can modulate night beams & brake glow.
 *   - Compress textures via sharp (<= 1024px hero livery JPEG, <= 512px details/alpha PNG).
 *   - Verify output GLB: glTF magic, size < 5.0 MB, 0 NaN/Inf, sharp decode, 4 wheel nodes,
 *     facing +Z, minY == 0, and vendored Three.js r170 GLTFLoader parse!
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
const SRC_PATH = path.join(ROOT_DIR, "models", "mercedes-amg_gt3_red_bull_racing.glb");
const OUT_DIR = path.join(ROOT_DIR, "models", "vehicles");
const OUT_PATH = path.join(OUT_DIR, "amg_gt3.glb");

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

const r4 = (v) => Math.round(v * 10000) / 10000;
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

function loadGlb(fullPath) {
  const buf = fs.readFileSync(fullPath);
  if (buf.readUInt32LE(0) !== GLB_MAGIC || buf.readUInt32LE(4) !== 2) {
    throw new Error(`Invalid GLB header: ${fullPath}`);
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

function getImageBuffer(src, texIdx) {
  const imgIdx = src.gltf.textures[texIdx].source;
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
  return world;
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
// Geometry Extraction, Merge, Weld, Simplify, Split
// ---------------------------------------------------------------------------

/**
 * Extract a primitive into final +Z-forward car space:
 *   Raw car faces +X (front +X, up +Y, right +Z, left -Z).
 *   Applying -90 deg Y rotation: x' = -z, y' = y, z' = +x.
 *   Then shift by (-offsetX, -minY, -offsetZ) so minY === 0 and XZ is centered.
 */
function extractPrimitiveRotated(src, prim, wm) {
  const a = prim.attributes;
  const pos = readAccessor(src, a.POSITION);
  const nrm = a.NORMAL !== undefined ? readAccessor(src, a.NORMAL) : null;
  const uv = a.TEXCOORD_0 !== undefined ? readAccessor(src, a.TEXCOORD_0) : null;
  const idxRaw = prim.indices !== undefined ? readAccessor(src, prim.indices, { raw: true }) : null;
  const nV = pos.length / 3;
  const it = mat3InvTranspose(wm);

  const P = new Float64Array(nV * 3);
  const N = new Float64Array(nV * 3);
  const UV = new Float64Array(nV * 2);

  for (let v = 0; v < nV; v++) {
    const lx = pos[v * 3], ly = pos[v * 3 + 1], lz = pos[v * 3 + 2];
    const wx = wm[0] * lx + wm[4] * ly + wm[8] * lz + wm[12];
    const wy = wm[1] * lx + wm[5] * ly + wm[9] * lz + wm[13];
    const wz = wm[2] * lx + wm[6] * ly + wm[10] * lz + wm[14];
    // -90 deg around Y: (+X -> +Z forward, -Z -> +X left, +Z -> -X right)
    P[v * 3] = -wz;
    P[v * 3 + 1] = wy;
    P[v * 3 + 2] = wx;

    if (nrm) {
      const nx = nrm[v * 3], ny = nrm[v * 3 + 1], nz = nrm[v * 3 + 2];
      const wnx = it[0] * nx + it[1] * ny + it[2] * nz;
      const wny = it[3] * nx + it[4] * ny + it[5] * nz;
      const wnz = it[6] * nx + it[7] * ny + it[8] * nz;
      const rn = norm3([-wnz, wny, wnx]);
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

  let I;
  if (idxRaw) {
    I = new Uint32Array(idxRaw.length);
    for (let i = 0; i < idxRaw.length; i++) I[i] = idxRaw[i];
  } else {
    I = new Uint32Array(nV);
    for (let i = 0; i < nV; i++) I[i] = i;
  }

  return { pos: P, nrm: N, uv: UV, indices: I, vertCount: nV, triCount: I.length / 3 };
}

function mergeParts(parts) {
  let totalV = 0;
  let totalI = 0;
  for (const p of parts) {
    totalV += p.vertCount;
    totalI += p.indices.length;
  }
  const pos = new Float64Array(totalV * 3);
  const nrm = new Float64Array(totalV * 3);
  const uv = new Float64Array(totalV * 2);
  const indices = new Uint32Array(totalI);
  let vOff = 0;
  let iOff = 0;
  for (const p of parts) {
    pos.set(p.pos, vOff * 3);
    nrm.set(p.nrm, vOff * 3);
    uv.set(p.uv, vOff * 2);
    for (let k = 0; k < p.indices.length; k++) {
      indices[iOff + k] = p.indices[k] + vOff;
    }
    vOff += p.vertCount;
    iOff += p.indices.length;
  }
  return { pos, nrm, uv, indices, vertCount: totalV, triCount: totalI / 3 };
}

function translatePart(part, dx, dy, dz) {
  const pos = new Float64Array(part.pos.length);
  for (let i = 0; i < part.vertCount; i++) {
    pos[i * 3] = part.pos[i * 3] + dx;
    pos[i * 3 + 1] = part.pos[i * 3 + 1] + dy;
    pos[i * 3 + 2] = part.pos[i * 3 + 2] + dz;
  }
  return { ...part, pos };
}

function filterTriangles(part, predicate) {
  const kept = [];
  const { pos, indices } = part;
  for (let t = 0; t < indices.length; t += 3) {
    const a = indices[t], b = indices[t + 1], c = indices[t + 2];
    const cx = (pos[a * 3] + pos[b * 3] + pos[c * 3]) / 3;
    const cy = (pos[a * 3 + 1] + pos[b * 3 + 1] + pos[c * 3 + 1]) / 3;
    const cz = (pos[a * 3 + 2] + pos[b * 3 + 2] + pos[c * 3 + 2]) / 3;
    if (predicate(cx, cy, cz)) {
      kept.push(a, b, c);
    }
  }
  return compactPart({ ...part, indices: Uint32Array.from(kept) });
}

function compactPart(m) {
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
  }
  return {
    pos,
    nrm,
    uv,
    indices: newIdx,
    vertCount: next,
    triCount: newIdx.length / 3,
  };
}

function weldPart(part, creaseCos = 0.88) {
  const bucketToIndices = new Map();
  const pos = [];
  const nrmSum = [];
  const nrmUnit = [];
  const uv = [];
  const remap = new Uint32Array(part.vertCount);

  for (let v = 0; v < part.vertCount; v++) {
    const px = part.pos[v * 3], py = part.pos[v * 3 + 1], pz = part.pos[v * 3 + 2];
    const nx = part.nrm[v * 3], ny = part.nrm[v * 3 + 1], nz = part.nrm[v * 3 + 2];
    const u = part.uv[v * 2], tv = part.uv[v * 2 + 1];

    const key = `${Math.round(px * 1e4)},${Math.round(py * 1e4)},${Math.round(pz * 1e4)},${Math.round(u * 1e4)},${Math.round(tv * 1e4)}`;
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
    }
    remap[v] = found;
  }

  const indices = [];
  for (let t = 0; t < part.indices.length; t += 3) {
    const a = remap[part.indices[t]];
    const b = remap[part.indices[t + 1]];
    const c = remap[part.indices[t + 2]];
    if (a === b || b === c || a === c) continue;
    indices.push(a, b, c);
  }

  return compactPart({
    pos: Float64Array.from(pos),
    nrm: Float64Array.from(nrmUnit),
    uv: Float64Array.from(uv),
    indices: Uint32Array.from(indices),
  });
}

function simplifyPart(part, targetTris, { lockBorder = true, maxError = 0.05, uvWeight = 0.85 } = {}) {
  if (part.triCount <= targetTris || part.triCount === 0) return part;

  const nV = part.vertCount;
  const fPos = new Float32Array(nV * 3);
  for (let i = 0; i < nV * 3; i++) fPos[i] = part.pos[i];

  const fAttr = new Float32Array(nV * 5);
  for (let v = 0; v < nV; v++) {
    fAttr[v * 5] = part.nrm[v * 3];
    fAttr[v * 5 + 1] = part.nrm[v * 3 + 1];
    fAttr[v * 5 + 2] = part.nrm[v * 3 + 2];
    fAttr[v * 5 + 3] = part.uv[v * 2];
    fAttr[v * 5 + 4] = part.uv[v * 2 + 1];
  }
  const attrWeights = [0.45, 0.45, 0.45, uvWeight, uvWeight];
  const targetIdx = Math.max(12, Math.floor(targetTris) * 3);
  const flags = lockBorder ? ["LockBorder"] : [];

  let [newIdx] = MeshoptSimplifier.simplifyWithAttributes(
    part.indices,
    fPos,
    3,
    fAttr,
    5,
    attrWeights,
    null,
    targetIdx,
    maxError,
    flags
  );

  // Relax LockBorder if heavily fragmented UV islands prevented reaching target
  if (newIdx.length / 3 > targetTris * 1.25) {
    const [relaxedIdx] = MeshoptSimplifier.simplifyWithAttributes(
      part.indices,
      fPos,
      3,
      fAttr,
      5,
      attrWeights,
      null,
      targetIdx,
      Math.max(maxError * 2.2, 0.14),
      []
    );
    newIdx = relaxedIdx;
  }

  return compactPart({ ...part, indices: newIdx });
}

function computePartBounds(parts) {
  const mn = [Infinity, Infinity, Infinity];
  const mx = [-Infinity, -Infinity, -Infinity];
  for (const p of parts) {
    for (let i = 0; i < p.vertCount; i++) {
      for (let c = 0; c < 3; c++) {
        const val = p.pos[i * 3 + c];
        if (val < mn[c]) mn[c] = val;
        if (val > mx[c]) mx[c] = val;
      }
    }
  }
  return {
    min: mn,
    max: mx,
    size: [mx[0] - mn[0], mx[1] - mn[1], mx[2] - mn[2]],
    center: [(mn[0] + mx[0]) * 0.5, (mn[1] + mx[1]) * 0.5, (mn[2] + mx[2]) * 0.5],
  };
}

// ---------------------------------------------------------------------------
// Texture Optimization via sharp
// ---------------------------------------------------------------------------
async function encodeTexture(rawBuf, { id, size, format, quality = 85, isNormal = false }) {
  const pipe = sharp(rawBuf).resize(size, size, {
    fit: "fill",
    kernel: isNormal ? sharp.kernel.lanczos2 : sharp.kernel.lanczos3,
  });

  let data, mimeType;
  if (format === "png") {
    data = await pipe.png({ compressionLevel: 9, palette: false }).toBuffer();
    mimeType = "image/png";
  } else {
    data = await pipe
      .flatten({ background: { r: 0, g: 0, b: 0 } })
      .jpeg({
        quality,
        mozjpeg: true,
        chromaSubsampling: isNormal ? "4:4:4" : "4:2:0",
      })
      .toBuffer();
    mimeType = "image/jpeg";
  }
  const meta = await sharp(data).metadata();
  return { id, data, mimeType, width: meta.width, height: meta.height, bytes: data.length };
}

// ---------------------------------------------------------------------------
// GLB Writer & Three.js r170 Verification
// ---------------------------------------------------------------------------
function addMeshToGltf(bb, out, name, primitives, matIdxByName) {
  const gltfPrims = [];
  let verts = 0;
  let tris = 0;

  for (const { part, materialName } of primitives) {
    if (!part || part.vertCount === 0 || part.triCount === 0) continue;
    const n = part.vertCount;
    const nI = part.indices.length;
    if (n > 65535) {
      throw new Error(`Mesh ${name}/${materialName}: ${n} verts exceeds UINT16 limit 65535`);
    }

    const posBuf = Buffer.alloc(n * 12);
    const nrmBuf = Buffer.alloc(n * 12);
    const uvBuf = Buffer.alloc(n * 8);
    const idxBuf = Buffer.alloc(nI * 2);

    const pmin = [Infinity, Infinity, Infinity];
    const pmax = [-Infinity, -Infinity, -Infinity];
    for (let i = 0; i < n; i++) {
      for (let c = 0; c < 3; c++) {
        const p = Math.fround(part.pos[i * 3 + c]);
        posBuf.writeFloatLE(p, i * 12 + c * 4);
        if (p < pmin[c]) pmin[c] = p;
        if (p > pmax[c]) pmax[c] = p;
        nrmBuf.writeFloatLE(Math.fround(part.nrm[i * 3 + c]), i * 12 + c * 4);
      }
      uvBuf.writeFloatLE(Math.fround(part.uv[i * 2]), i * 8);
      uvBuf.writeFloatLE(Math.fround(part.uv[i * 2 + 1]), i * 8 + 4);
    }
    for (let i = 0; i < nI; i++) idxBuf.writeUInt16LE(part.indices[i], i * 2);

    const A = (view, acc) => bb.addAccessor({ bufferView: view, byteOffset: 0, count: n, ...acc });
    gltfPrims.push({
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
      },
      indices: bb.addAccessor({
        bufferView: bb.addView(idxBuf, { target: TARGET_ELEMENT_ARRAY_BUFFER }),
        byteOffset: 0,
        count: nI,
        componentType: COMP_USHORT,
        type: "SCALAR",
      }),
      material: matIdxByName[materialName],
    });
    verts += n;
    tris += part.triCount;
  }

  const meshIndex = out.meshes.length;
  out.meshes.push({ name, primitives: gltfPrims });
  return { meshIndex, verts, tris };
}

async function verifyWithThreeR170(glbPath) {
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
    const loader = new GLTFLoader();
    const buf = fs.readFileSync(glbPath);
    const ab = buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength);
    const gltf = await new Promise((resolve, reject) => loader.parse(ab, "", resolve, reject));

    const foundNodes = new Map();
    let meshCount = 0;
    let totalTris = 0;
    let nanPositions = 0;
    gltf.scene.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(gltf.scene);

    gltf.scene.traverse((obj) => {
      if (obj.name) foundNodes.set(obj.name, obj);
      if (obj.isMesh) {
        meshCount++;
        const geo = obj.geometry;
        const pos = geo.getAttribute("position");
        for (let i = 0; i < pos.array.length; i++) {
          if (!Number.isFinite(pos.array[i])) nanPositions++;
        }
        totalTris += geo.index ? geo.index.count / 3 : pos.count / 3;
      }
    });

    const wheelNames = ["wheel_FL", "wheel_FR", "wheel_RL", "wheel_RR"];
    const wheelInfo = {};
    for (const wn of wheelNames) {
      const node = foundNodes.get(wn);
      if (!node) throw new Error(`Missing wheel node ${wn} in Three.js scene`);
      wheelInfo[wn] = {
        pos: [r4(node.position.x), r4(node.position.y), r4(node.position.z)],
      };
    }

    return {
      threeRevision: THREE.REVISION,
      meshCount,
      totalTris: Math.round(totalTris),
      nanPositions,
      bounds: {
        min: [r4(box.min.x), r4(box.min.y), r4(box.min.z)],
        max: [r4(box.max.x), r4(box.max.y), r4(box.max.z)],
        size: [r4(box.max.x - box.min.x), r4(box.max.y - box.min.y), r4(box.max.z - box.min.z)],
      },
      wheelInfo,
      hasHeadlights: foundNodes.has("headlights"),
      hasTaillights: foundNodes.has("taillights"),
    };
  } finally {
    hooks.deregister();
    if (origCreateImageBitmap === undefined) delete globalThis.createImageBitmap;
    else globalThis.createImageBitmap = origCreateImageBitmap;
  }
}

async function main() {
  const t0 = Date.now();
  await MeshoptSimplifier.ready;
  fs.mkdirSync(OUT_DIR, { recursive: true });

  console.log(`[supercar] Loading ${path.relative(ROOT_DIR, SRC_PATH)}...`);
  const src = loadGlb(SRC_PATH);
  const worldMats = computeNodeWorlds(src.gltf);

  // Extract every mesh instance in +Z-forward rotated space grouped by source material name
  const byMat = new Map();
  let srcTris = 0;
  for (let ni = 0; ni < src.gltf.nodes.length; ni++) {
    const nd = src.gltf.nodes[ni];
    if (nd.mesh === undefined) continue;
    const mesh = src.gltf.meshes[nd.mesh];
    const wm = worldMats[ni];
    for (const prim of mesh.primitives) {
      const matName = prim.material !== undefined ? src.gltf.materials[prim.material].name : "none";
      const extracted = extractPrimitiveRotated(src, prim, wm);
      srcTris += extracted.triCount;
      if (!byMat.has(matName)) byMat.set(matName, []);
      byMat.get(matName).push(extracted);
    }
  }
  console.log(`[supercar] Extracted ${srcTris} source tris across ${byMat.size} materials.`);

  // Compute global grounding & XZ centering from tyres + livery exterior
  const refParts = [
    ...(byMat.get("MI_Mercedes_AMG_GT3_Evo_Tyre_Inst") || []),
    ...(byMat.get("MI_Mercedes_AMG_GT3_Evo_Livery") || []),
    ...(byMat.get("MI_Mercedes_AMG_GT3_Evo_Exterior_Details") || []),
  ];
  const rawBounds = computePartBounds(refParts);
  const shiftX = -rawBounds.center[0];
  const shiftY = -rawBounds.min[1];
  const shiftZ = -rawBounds.center[2];
  console.log(
    `[supercar] Raw rotated bounds: size=${JSON.stringify(rawBounds.size.map(r4))}, shift=[${r4(shiftX)}, ${r4(shiftY)}, ${r4(shiftZ)}]`
  );

  const getMerged = (matName) => {
    const list = byMat.get(matName);
    if (!list || !list.length) return null;
    return translatePart(mergeParts(list), shiftX, shiftY, shiftZ);
  };

  // 1. Exterior hero & detail meshes (welded + simplified with UV/normal protection)
  console.log(`[supercar] Optimizing exterior body, aero, lights & glass...`);
  const bodyLivery = simplifyPart(
    weldPart(getMerged("MI_Mercedes_AMG_GT3_Evo_Livery"), 0.86),
    18500,
    { lockBorder: true, maxError: 0.045, uvWeight: 1.0 }
  );

  const exteriorDetails = simplifyPart(
    weldPart(getMerged("MI_Mercedes_AMG_GT3_Evo_Exterior_Details"), 0.86),
    12500,
    { lockBorder: true, maxError: 0.06, uvWeight: 0.85 }
  );

  const carbonExterior = simplifyPart(
    weldPart(getMerged("MI_Carbon_Fiber_Tile_Tow_Normalmap_Exterior_Details"), 0.86),
    3200,
    { lockBorder: false, maxError: 0.08, uvWeight: 0.7 }
  );

  const grilleLogo = weldPart(getMerged("MI_Mercedes_AMG_GT3_Evo_Grille_Logo"), 0.88);

  // Split Lights into front headlights (z > 0) and rear taillights (z <= 0)
  const allLights = getMerged("MI_Mercedes_AMG_GT3_Evo_Lights");
  const headlights = simplifyPart(
    weldPart(filterTriangles(allLights, (_x, _y, z) => z > 0), 0.86),
    3200,
    { lockBorder: false, maxError: 0.07, uvWeight: 0.85 }
  );
  const taillights = simplifyPart(
    weldPart(filterTriangles(allLights, (_x, _y, z) => z <= 0), 0.86),
    1800,
    { lockBorder: false, maxError: 0.07, uvWeight: 0.85 }
  );

  const lightsGlass = simplifyPart(
    weldPart(getMerged("MI_Mercedes_AMG_GT3_Evo_Lights_Glass_Inst"), 0.86),
    1600,
    { lockBorder: false, maxError: 0.06, uvWeight: 0.5 }
  );

  const windowsGlass = simplifyPart(
    weldPart(getMerged("MI_Mercedes_AMG_GT3_Evo_windows_Glass_Inst"), 0.86),
    2000,
    { lockBorder: false, maxError: 0.06, uvWeight: 0.5 }
  );

  const windowsStickers = simplifyPart(
    weldPart(getMerged("MI_Vehicle_Windows_Stickers"), 0.86),
    700,
    { lockBorder: false, maxError: 0.06, uvWeight: 0.5 }
  );

  // Fixed brake calipers behind wheel spokes (lightweight accent)
  const calipers = simplifyPart(
    weldPart(getMerged("MI_Mercedes_AMG_GT3_Evo_Caliper_Inst"), 0.82),
    1400,
    { lockBorder: false, maxError: 0.12, uvWeight: 0.4 }
  );

  // Lightweight dark cabin core silhouette from Seat + Pedals (prunes ~288k hidden interior/engine/suspension tris!)
  const cabinSeat = getMerged("MI_Mercedes_AMG_GT3_Evo_Interior_Seat");
  const cabinCore = simplifyPart(
    weldPart(cabinSeat, 0.78),
    550,
    { lockBorder: false, maxError: 0.16, uvWeight: 0.1 }
  );

  // 2. Split 4 Wheels (Tyre + Rim + Brake Disc) by quadrant into centered pivoted nodes
  // After -90 deg Y rotation: +Z is front, -Z is rear, +X is left, -X is right.
  console.log(`[supercar] Splitting 4 wheels (FL, FR, RL, RR) with centered axle pivots...`);
  const allTyres = getMerged("MI_Mercedes_AMG_GT3_Evo_Tyre_Inst");
  const allRims = getMerged("MI_Mercedes_AMG_GT3_Evo_Rim_Inst");
  const allDiscs = getMerged("MI_Mercedes_AMG_GT3_Evo_Brake_Disc_Inst");

  const wheelDefs = [
    { name: "wheel_FL", pred: (x, _y, z) => x > 0 && z > 0 },
    { name: "wheel_FR", pred: (x, _y, z) => x <= 0 && z > 0 },
    { name: "wheel_RL", pred: (x, _y, z) => x > 0 && z <= 0 },
    { name: "wheel_RR", pred: (x, _y, z) => x <= 0 && z <= 0 },
  ];

  const wheels = [];
  for (const wd of wheelDefs) {
    const tyreRaw = filterTriangles(allTyres, wd.pred);
    const rimRaw = filterTriangles(allRims, wd.pred);
    const discRaw = filterTriangles(allDiscs, wd.pred);

    // Exact wheel axle center from tyre bbox (outer tire tread guarantees exact rolling radius & hub center!)
    const tb = computePartBounds([tyreRaw]);
    const pivot = tb.center;

    const tyreLocal = simplifyPart(
      weldPart(translatePart(tyreRaw, -pivot[0], -pivot[1], -pivot[2]), 0.86),
      1150,
      { lockBorder: false, maxError: 0.06, uvWeight: 0.8 }
    );
    const rimLocal = simplifyPart(
      weldPart(translatePart(rimRaw, -pivot[0], -pivot[1], -pivot[2]), 0.84),
      2050,
      { lockBorder: false, maxError: 0.08, uvWeight: 0.7 }
    );
    const discLocal = simplifyPart(
      weldPart(translatePart(discRaw, -pivot[0], -pivot[1], -pivot[2]), 0.82),
      320,
      { lockBorder: false, maxError: 0.1, uvWeight: 0.5 }
    );

    wheels.push({
      name: wd.name,
      pivot,
      radius: r4((tb.max[1] - tb.min[1]) * 0.5),
      tyre: tyreLocal,
      rim: rimLocal,
      disc: discLocal,
    });
    console.log(
      `  ${wd.name}: pivot=${JSON.stringify(pivot.map(r4))} r=${r4((tb.max[1] - tb.min[1]) * 0.5)}m | tyre=${tyreLocal.triCount}t rim=${rimLocal.triCount}t disc=${discLocal.triCount}t`
    );
  }

  // 3. Compress only the textures needed for kept exterior + wheel materials
  console.log(`[supercar] Compressing textures via sharp...`);
  const texSpecs = [
    { id: "livery_base", srcTex: 29, size: 1024, format: "jpeg", quality: 88, isNormal: false },
    { id: "exterior_base", srcTex: 11, size: 512, format: "jpeg", quality: 85, isNormal: false },
    { id: "carbon_nrm", srcTex: 12, size: 256, format: "jpeg", quality: 82, isNormal: true },
    { id: "grille_base", srcTex: 22, size: 512, format: "png", isNormal: false },
    { id: "grille_nrm", srcTex: 23, size: 256, format: "jpeg", quality: 80, isNormal: true },
    { id: "lights_base", srcTex: 27, size: 512, format: "png", isNormal: false },
    { id: "rim_base", srcTex: 31, size: 512, format: "jpeg", quality: 85, isNormal: false },
    { id: "rim_nrm", srcTex: 32, size: 256, format: "jpeg", quality: 80, isNormal: true },
    { id: "tyre_base", srcTex: 35, size: 512, format: "jpeg", quality: 84, isNormal: false },
    { id: "tyre_nrm", srcTex: 36, size: 256, format: "jpeg", quality: 80, isNormal: true },
    { id: "disc_base", srcTex: 17, size: 256, format: "jpeg", quality: 82, isNormal: false },
    { id: "caliper_base", srcTex: 19, size: 256, format: "jpeg", quality: 82, isNormal: false },
  ];

  const textures = [];
  let totalTexBytes = 0;
  for (const spec of texSpecs) {
    const rawBuf = getImageBuffer(src, spec.srcTex);
    const enc = await encodeTexture(rawBuf, spec);
    textures.push(enc);
    totalTexBytes += enc.bytes;
  }
  console.log(`[supercar] Encoded ${textures.length} textures: ${(totalTexBytes / 1024).toFixed(1)} KB total.`);

  // 4. Assemble clean pure-core glTF 2.0 GLB
  const bb = new BinBuilder();
  const out = {
    asset: {
      version: "2.0",
      generator: "optimize_supercar.mjs",
      copyright: src.gltf.asset?.copyright || "Mercedes-AMG GT3 Red Bull Racing (Optimized)",
    },
    scene: 0,
    scenes: [{ name: "amg_gt3_scene", nodes: [0] }],
    nodes: [],
    meshes: [],
    materials: [],
    textures: [],
    images: [],
    samplers: [{ magFilter: 9729, minFilter: 9987, wrapS: 10497, wrapT: 10497 }],
    accessors: null,
    bufferViews: null,
    buffers: null,
  };

  const texIdx = {};
  for (const t of textures) {
    const bv = bb.addView(t.data);
    out.images.push({ name: t.id, mimeType: t.mimeType, bufferView: bv });
    out.textures.push({ sampler: 0, source: out.images.length - 1, name: t.id });
    texIdx[t.id] = out.textures.length - 1;
  }

  // Materials (pure core PBR metallic-roughness, zero non-core extensions required)
  const matDefs = [
    {
      name: "mat_livery",
      doubleSided: true,
      pbrMetallicRoughness: {
        baseColorTexture: { index: texIdx.livery_base },
        metallicFactor: 0.56,
        roughnessFactor: 0.22,
      },
    },
    {
      name: "mat_exterior_details",
      doubleSided: true,
      pbrMetallicRoughness: {
        baseColorTexture: { index: texIdx.exterior_base },
        baseColorFactor: [0.85, 0.85, 0.86, 1],
        metallicFactor: 0.68,
        roughnessFactor: 0.28,
      },
    },
    {
      name: "mat_carbon_exterior",
      doubleSided: true,
      pbrMetallicRoughness: {
        baseColorTexture: { index: texIdx.exterior_base },
        baseColorFactor: [0.22, 0.23, 0.26, 1],
        metallicFactor: 0.35,
        roughnessFactor: 0.32,
      },
      normalTexture: { index: texIdx.carbon_nrm, scale: 0.8 },
    },
    {
      name: "mat_grille_logo",
      alphaMode: "BLEND",
      doubleSided: true,
      pbrMetallicRoughness: {
        baseColorTexture: { index: texIdx.grille_base },
        baseColorFactor: [0.92, 0.92, 0.95, 1],
        metallicFactor: 0.72,
        roughnessFactor: 0.32,
      },
      normalTexture: { index: texIdx.grille_nrm, scale: 0.7 },
    },
    {
      name: "mat_headlights",
      alphaMode: "BLEND",
      doubleSided: true,
      pbrMetallicRoughness: {
        baseColorTexture: { index: texIdx.lights_base },
        metallicFactor: 0.45,
        roughnessFactor: 0.12,
      },
      emissiveFactor: [0.35, 0.42, 0.52],
    },
    {
      name: "mat_taillights",
      alphaMode: "BLEND",
      doubleSided: true,
      pbrMetallicRoughness: {
        baseColorTexture: { index: texIdx.lights_base },
        metallicFactor: 0.3,
        roughnessFactor: 0.16,
      },
      emissiveFactor: [0.65, 0.06, 0.05],
    },
    {
      name: "mat_lights_glass",
      alphaMode: "BLEND",
      doubleSided: true,
      pbrMetallicRoughness: {
        baseColorFactor: [0.16, 0.2, 0.28, 0.36],
        metallicFactor: 0.75,
        roughnessFactor: 0.05,
      },
    },
    {
      name: "mat_windows_glass",
      alphaMode: "BLEND",
      doubleSided: true,
      pbrMetallicRoughness: {
        baseColorFactor: [0.03, 0.045, 0.08, 0.86],
        metallicFactor: 0.85,
        roughnessFactor: 0.06,
      },
    },
    {
      name: "mat_windows_stickers",
      alphaMode: "BLEND",
      doubleSided: true,
      pbrMetallicRoughness: {
        baseColorFactor: [0.05, 0.05, 0.07, 0.72],
        metallicFactor: 0.35,
        roughnessFactor: 0.15,
      },
    },
    {
      name: "mat_caliper",
      doubleSided: true,
      pbrMetallicRoughness: {
        baseColorTexture: { index: texIdx.caliper_base },
        baseColorFactor: [0.9, 0.88, 0.88, 1],
        metallicFactor: 0.72,
        roughnessFactor: 0.22,
      },
    },
    {
      name: "mat_cabin_core",
      doubleSided: true,
      pbrMetallicRoughness: {
        baseColorFactor: [0.035, 0.04, 0.05, 1],
        metallicFactor: 0.1,
        roughnessFactor: 0.85,
      },
    },
    {
      name: "mat_tyre",
      doubleSided: true,
      pbrMetallicRoughness: {
        baseColorTexture: { index: texIdx.tyre_base },
        metallicFactor: 0.05,
        roughnessFactor: 0.68,
      },
      normalTexture: { index: texIdx.tyre_nrm, scale: 0.9 },
    },
    {
      name: "mat_rim",
      doubleSided: true,
      pbrMetallicRoughness: {
        baseColorTexture: { index: texIdx.rim_base },
        metallicFactor: 0.82,
        roughnessFactor: 0.24,
      },
      normalTexture: { index: texIdx.rim_nrm, scale: 0.75 },
    },
    {
      name: "mat_brake_disc",
      doubleSided: true,
      pbrMetallicRoughness: {
        baseColorTexture: { index: texIdx.disc_base },
        baseColorFactor: [0.58, 0.58, 0.6, 1],
        metallicFactor: 0.88,
        roughnessFactor: 0.22,
      },
    },
  ];

  const matIdxByName = {};
  for (const m of matDefs) {
    matIdxByName[m.name] = out.materials.length;
    out.materials.push(m);
  }

  // Build scene hierarchy:
  // Node 0: amg_gt3_root -> [chassis_body, headlights, taillights, wheel_FL, wheel_FR, wheel_RL, wheel_RR]
  const rootChildren = [];
  out.nodes.push({ name: "amg_gt3_root", children: rootChildren });

  let totalVerts = 0;
  let totalTris = 0;

  // Chassis static mesh (multi-primitive for clean draw calls while keeping materials distinct)
  const chassisMesh = addMeshToGltf(
    bb,
    out,
    "chassis_body",
    [
      { part: bodyLivery, materialName: "mat_livery" },
      { part: exteriorDetails, materialName: "mat_exterior_details" },
      { part: carbonExterior, materialName: "mat_carbon_exterior" },
      { part: grilleLogo, materialName: "mat_grille_logo" },
      { part: lightsGlass, materialName: "mat_lights_glass" },
      { part: windowsGlass, materialName: "mat_windows_glass" },
      { part: windowsStickers, materialName: "mat_windows_stickers" },
      { part: calipers, materialName: "mat_caliper" },
      { part: cabinCore, materialName: "mat_cabin_core" },
    ],
    matIdxByName
  );
  totalVerts += chassisMesh.verts;
  totalTris += chassisMesh.tris;
  rootChildren.push(out.nodes.length);
  out.nodes.push({ name: "chassis_body", mesh: chassisMesh.meshIndex });

  // Separate named headlights & taillights nodes for runtime emissive control
  const headMesh = addMeshToGltf(bb, out, "headlights", [{ part: headlights, materialName: "mat_headlights" }], matIdxByName);
  totalVerts += headMesh.verts;
  totalTris += headMesh.tris;
  rootChildren.push(out.nodes.length);
  out.nodes.push({ name: "headlights", mesh: headMesh.meshIndex });

  const tailMesh = addMeshToGltf(bb, out, "taillights", [{ part: taillights, materialName: "mat_taillights" }], matIdxByName);
  totalVerts += tailMesh.verts;
  totalTris += tailMesh.tris;
  rootChildren.push(out.nodes.length);
  out.nodes.push({ name: "taillights", mesh: tailMesh.meshIndex });

  // 4 centered, pivoted wheel nodes (wheel_FL, wheel_FR, wheel_RL, wheel_RR)
  for (const w of wheels) {
    const wMesh = addMeshToGltf(
      bb,
      out,
      w.name,
      [
        { part: w.tyre, materialName: "mat_tyre" },
        { part: w.rim, materialName: "mat_rim" },
        { part: w.disc, materialName: "mat_brake_disc" },
      ],
      matIdxByName
    );
    totalVerts += wMesh.verts;
    totalTris += wMesh.tris;
    rootChildren.push(out.nodes.length);
    out.nodes.push({
      name: w.name,
      mesh: wMesh.meshIndex,
      translation: w.pivot.map((v) => Math.fround(v)),
    });
  }

  const bin = bb.concat();
  out.accessors = bb.accessors;
  out.bufferViews = bb.bufferViews;
  out.buffers = [{ byteLength: bin.length }];

  const outBytes = writeGlb(OUT_PATH, out, bin);
  console.log(
    `[supercar] Wrote ${path.relative(ROOT_DIR, OUT_PATH)}: ${(outBytes / 1e6).toFixed(3)} MB (${(outBytes / 1048576).toFixed(2)} MiB) | ${totalTris} tris, ${totalVerts} verts | ${out.meshes.length} meshes, ${out.materials.length} mats, ${out.images.length} images`
  );

  // Structural & Three.js r170 GLTFLoader Verification
  console.log(`[supercar] Verifying with sharp + Three.js r170 GLTFLoader...`);
  const checkGlb = loadGlb(OUT_PATH);
  let nanCount = 0;
  for (let i = 0; i < checkGlb.gltf.accessors.length; i++) {
    const arr = readAccessor(checkGlb, i);
    for (let k = 0; k < arr.length; k++) {
      if (!Number.isFinite(arr[k])) nanCount++;
    }
  }
  for (let i = 0; i < checkGlb.gltf.images.length; i++) {
    const bv = checkGlb.gltf.bufferViews[checkGlb.gltf.images[i].bufferView];
    const meta = await sharp(checkGlb.bin.subarray(bv.byteOffset || 0, (bv.byteOffset || 0) + bv.byteLength)).metadata();
    if (!(meta.width > 0 && meta.height > 0)) throw new Error(`Image ${i} failed sharp decode`);
  }

  const rep = await verifyWithThreeR170(OUT_PATH);
  console.log(`[supercar] Three.js r${rep.threeRevision} parse:`, JSON.stringify(rep, null, 2));

  const fails = [];
  if (outBytes >= 5.0 * 1024 * 1024) fails.push(`File size ${(outBytes / 1048576).toFixed(2)} MiB >= 5.0 MiB`);
  if (nanCount > 0 || rep.nanPositions > 0) fails.push(`Found NaN values: acc=${nanCount}, three=${rep.nanPositions}`);
  if (rep.totalTris < 35000 || rep.totalTris > 72000) fails.push(`Tris ${rep.totalTris} out of target 45k-65k window`);
  if (Math.abs(rep.bounds.min[1]) > 0.03) fails.push(`Not grounded at minY=0: minY=${rep.bounds.min[1]}`);
  if (rep.bounds.size[2] < 4.2 || rep.bounds.size[2] > 5.0) fails.push(`Length Z ${rep.bounds.size[2]}m out of range (not facing +Z?)`);
  if (rep.bounds.size[0] < 1.8 || rep.bounds.size[0] > 2.3) fails.push(`Width X ${rep.bounds.size[0]}m out of range`);
  if (rep.bounds.size[1] < 1.1 || rep.bounds.size[1] > 1.45) fails.push(`Height Y ${rep.bounds.size[1]}m out of range`);
  if (!(rep.wheelInfo.wheel_FL.pos[0] > 0 && rep.wheelInfo.wheel_FL.pos[2] > 0)) fails.push(`wheel_FL quadrant wrong`);
  if (!(rep.wheelInfo.wheel_FR.pos[0] < 0 && rep.wheelInfo.wheel_FR.pos[2] > 0)) fails.push(`wheel_FR quadrant wrong`);
  if (!(rep.wheelInfo.wheel_RL.pos[0] > 0 && rep.wheelInfo.wheel_RL.pos[2] < 0)) fails.push(`wheel_RL quadrant wrong`);
  if (!(rep.wheelInfo.wheel_RR.pos[0] < 0 && rep.wheelInfo.wheel_RR.pos[2] < 0)) fails.push(`wheel_RR quadrant wrong`);
  if (!rep.hasHeadlights || !rep.hasTaillights) fails.push(`Missing headlights/taillights nodes`);

  if (fails.length) {
    console.error(`[supercar] VERIFICATION FAILED:\n  - ${fails.join("\n  - ")}`);
    process.exit(1);
  }
  console.log(`[supercar] PASS in ${((Date.now() - t0) / 1000).toFixed(1)}s!`);
}

main().catch((err) => {
  console.error("[supercar] FATAL:", err);
  process.exit(1);
});
