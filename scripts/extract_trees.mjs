#!/usr/bin/env node
/**
 * Offline Tree GLB Extraction & Optimization Pipeline
 *
 * Extracts 6 clean, standalone, Three.js r170-native single-tree GLB files
 * plus manifest.json into d:\Game xin\models\trees\ from the 5 raw GLBs in
 * d:\Game xin\models\ (strictly read-only on source files).
 *
 * Usage:
 *   node scripts/extract_trees.mjs
 */

import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, "..");
const MODELS_DIR = path.join(ROOT_DIR, "models");
const OUT_DIR = path.join(MODELS_DIR, "trees");
const PY_OPTIMIZER = path.join(__dirname, "optimize_textures.py");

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

// ---------------------------------------------------------------------------
// 4x4 Matrix Math (glTF column-major layout)
// ---------------------------------------------------------------------------

function mat4Mul(a, b) {
  const out = new Array(16);
  for (let c = 0; c < 4; c++) {
    const b0 = b[c * 4];
    const b1 = b[c * 4 + 1];
    const b2 = b[c * 4 + 2];
    const b3 = b[c * 4 + 3];
    for (let r = 0; r < 4; r++) {
      out[c * 4 + r] =
        a[r] * b0 +
        a[4 + r] * b1 +
        a[8 + r] * b2 +
        a[12 + r] * b3;
    }
  }
  return out;
}

function nodeLocalMatrix(node) {
  if (node.matrix) return node.matrix.slice();
  const t = node.translation || [0, 0, 0];
  const r = node.rotation || [0, 0, 0, 1];
  const s = node.scale || [1, 1, 1];
  const [x, y, z, w] = r;
  const x2 = x + x;
  const y2 = y + y;
  const z2 = z + z;
  const xx = x * x2;
  const xy = x * y2;
  const xz = x * z2;
  const yy = y * y2;
  const yz = y * z2;
  const zz = z * z2;
  const wx = w * x2;
  const wy = w * y2;
  const wz = w * z2;

  return [
    (1 - (yy + zz)) * s[0], (xy + wz) * s[0], (xz - wy) * s[0], 0,
    (xy - wz) * s[1], (1 - (xx + zz)) * s[1], (yz + wx) * s[1], 0,
    (xz + wy) * s[2], (yz - wx) * s[2], (1 - (xx + yy)) * s[2], 0,
    t[0], t[1], t[2], 1,
  ];
}

function computeWorldMatrices(gltf) {
  const parentOf = new Map();
  const nodes = gltf.nodes || [];
  for (let i = 0; i < nodes.length; i++) {
    for (const child of nodes[i].children || []) {
      parentOf.set(child, i);
    }
  }
  const cache = new Map();
  function getWorld(idx) {
    if (cache.has(idx)) return cache.get(idx);
    const local = nodeLocalMatrix(nodes[idx]);
    const p = parentOf.get(idx);
    const world = p !== undefined ? mat4Mul(getWorld(p), local) : local;
    cache.set(idx, world);
    return world;
  }
  for (let i = 0; i < nodes.length; i++) getWorld(i);
  return cache;
}

/**
 * Computes determinant and inverse-transpose 3x3 normal matrix (column-major 9 floats)
 * of the upper-left 3x3 of a column-major 4x4 matrix m.
 */
function computeNormalMatrix3(m) {
  // Columns of upper 3x3:
  const a00 = m[0], a10 = m[1], a20 = m[2];
  const a01 = m[4], a11 = m[5], a21 = m[6];
  const a02 = m[8], a12 = m[9], a22 = m[10];

  // Cofactors of A (which equal det(A) * (A^-1)^T directly in column-major!)
  const c00 = a11 * a22 - a12 * a21;
  const c10 = -(a01 * a22 - a02 * a21);
  const c20 = a01 * a12 - a02 * a11;

  const c01 = -(a10 * a22 - a12 * a20);
  const c11 = a00 * a22 - a02 * a20;
  const c21 = -(a00 * a12 - a02 * a10);

  const c02 = a10 * a21 - a11 * a20;
  const c12 = -(a00 * a21 - a01 * a20);
  const c22 = a00 * a11 - a01 * a10;

  const det = a00 * c00 + a10 * c10 + a20 * c20;
  if (Math.abs(det) < 1e-18) {
    throw new Error(`Singular node transform matrix (det=${det})`);
  }
  const invDet = 1 / det;
  // Column-major normal matrix N = (A^-1)^T:
  // col0 = [c00, c10, c20] * invDet, col1 = [c01, c11, c21] * invDet, col2 = [c02, c12, c22] * invDet
  return {
    det,
    nmat: [
      c00 * invDet, c10 * invDet, c20 * invDet,
      c01 * invDet, c11 * invDet, c21 * invDet,
      c02 * invDet, c12 * invDet, c22 * invDet,
    ],
  };
}

// ---------------------------------------------------------------------------
// GLB Reader (read-only)
// ---------------------------------------------------------------------------

function loadSourceGlb(fileName) {
  const fullPath = path.join(MODELS_DIR, fileName);
  const buf = fs.readFileSync(fullPath);
  if (buf.length < 20) throw new Error(`Invalid GLB (too short): ${fileName}`);
  const magic = buf.readUInt32LE(0);
  const version = buf.readUInt32LE(4);
  if (magic !== GLB_MAGIC || version !== GLB_VERSION) {
    throw new Error(`Invalid GLB header in ${fileName}: magic=${magic.toString(16)} ver=${version}`);
  }
  const jsonLen = buf.readUInt32LE(12);
  const jsonType = buf.readUInt32LE(16);
  if (jsonType !== CHUNK_JSON) throw new Error(`Missing JSON chunk in ${fileName}`);
  const gltf = JSON.parse(buf.subarray(20, 20 + jsonLen).toString("utf8"));

  const binHdrOff = 20 + jsonLen;
  const binLen = buf.readUInt32LE(binHdrOff);
  const binType = buf.readUInt32LE(binHdrOff + 4);
  if (binType !== CHUNK_BIN) throw new Error(`Missing BIN chunk in ${fileName}`);
  const binOffsetInFile = binHdrOff + 8;
  const bin = buf.subarray(binOffsetInFile, binOffsetInFile + binLen);
  const worldMatrices = computeWorldMatrices(gltf);

  return { fileName, fullPath, gltf, bin, binOffsetInFile, worldMatrices };
}

function readScalarComp(bin, offset, compType, normalized) {
  let v;
  switch (compType) {
    case COMP_FLOAT:
      return bin.readFloatLE(offset);
    case COMP_UINT:
      v = bin.readUInt32LE(offset);
      return normalized ? v / 4294967295 : v;
    case COMP_USHORT:
      v = bin.readUInt16LE(offset);
      return normalized ? v / 65535 : v;
    case COMP_SHORT:
      v = bin.readInt16LE(offset);
      return normalized ? Math.max(v / 32767, -1) : v;
    case COMP_UBYTE:
      v = bin.readUInt8(offset);
      return normalized ? v / 255 : v;
    case COMP_BYTE:
      v = bin.readInt8(offset);
      return normalized ? Math.max(v / 127, -1) : v;
    default:
      throw new Error(`Unsupported componentType ${compType}`);
  }
}

function readAccessorAsFloat32(src, accIdx) {
  const acc = src.gltf.accessors[accIdx];
  if (acc.sparse) throw new Error(`Sparse accessors not supported (accessor ${accIdx})`);
  const numComps = TYPE_NUM_COMPS[acc.type];
  const compSize = COMP_BYTE_SIZE[acc.componentType];
  const bv = src.gltf.bufferViews[acc.bufferView];
  const baseOff = (bv.byteOffset || 0) + (acc.byteOffset || 0);
  const stride = bv.byteStride || numComps * compSize;
  const norm = Boolean(acc.normalized);
  const out = new Float32Array(acc.count * numComps);

  if (acc.componentType === COMP_FLOAT && stride === numComps * 4) {
    for (let i = 0; i < acc.count * numComps; i++) {
      out[i] = src.bin.readFloatLE(baseOff + i * 4);
    }
    return out;
  }

  for (let i = 0; i < acc.count; i++) {
    const elemOff = baseOff + i * stride;
    for (let c = 0; c < numComps; c++) {
      out[i * numComps + c] = readScalarComp(src.bin, elemOff + c * compSize, acc.componentType, norm);
    }
  }
  return out;
}

function readIndicesAsUint32(src, accIdx, fallbackVertCount) {
  if (accIdx === undefined || accIdx === null) {
    const out = new Uint32Array(fallbackVertCount);
    for (let i = 0; i < fallbackVertCount; i++) out[i] = i;
    return out;
  }
  const acc = src.gltf.accessors[accIdx];
  const compSize = COMP_BYTE_SIZE[acc.componentType];
  const bv = src.gltf.bufferViews[acc.bufferView];
  const baseOff = (bv.byteOffset || 0) + (acc.byteOffset || 0);
  const stride = bv.byteStride || compSize;
  const out = new Uint32Array(acc.count);
  for (let i = 0; i < acc.count; i++) {
    out[i] = readScalarComp(src.bin, baseOff + i * stride, acc.componentType, false);
  }
  return out;
}

function getImageFileRange(src, imageIndex) {
  const img = src.gltf.images[imageIndex];
  if (!img || img.bufferView === undefined) {
    throw new Error(`Image[${imageIndex}] in ${src.fileName} is missing bufferView`);
  }
  const bv = src.gltf.bufferViews[img.bufferView];
  return {
    glbPath: src.fullPath,
    offset: src.binOffsetInFile + (bv.byteOffset || 0),
    length: bv.byteLength,
  };
}

// ---------------------------------------------------------------------------
// Primitive Extraction, Transform Baking, and Merging
// ---------------------------------------------------------------------------

function extractNodePrimitiveWorld(src, nodeIndex, expectedNamePart) {
  const node = src.gltf.nodes[nodeIndex];
  if (!node) throw new Error(`Missing node[${nodeIndex}] in ${src.fileName}`);
  if (expectedNamePart && !(node.name || "").includes(expectedNamePart)) {
    throw new Error(
      `Node[${nodeIndex}] in ${src.fileName} expected name containing "${expectedNamePart}", got "${node.name}"`
    );
  }
  if (node.mesh === undefined) {
    throw new Error(`Node[${nodeIndex}] ("${node.name}") in ${src.fileName} has no mesh`);
  }

  const mesh = src.gltf.meshes[node.mesh];
  const worldMat = src.worldMatrices.get(nodeIndex);
  const { det, nmat } = computeNormalMatrix3(worldMat);
  const flipWinding = det < 0;

  const parts = [];
  for (const prim of mesh.primitives) {
    const mode = prim.mode ?? 4;
    if (mode !== 4) {
      throw new Error(`Unsupported primitive mode ${mode} on node[${nodeIndex}] in ${src.fileName}`);
    }
    const rawPos = readAccessorAsFloat32(src, prim.attributes.POSITION);
    const vertCount = rawPos.length / 3;
    const rawNorm =
      prim.attributes.NORMAL !== undefined
        ? readAccessorAsFloat32(src, prim.attributes.NORMAL)
        : null;
    const rawUv =
      prim.attributes.TEXCOORD_0 !== undefined
        ? readAccessorAsFloat32(src, prim.attributes.TEXCOORD_0)
        : new Float32Array(vertCount * 2);
    const indices = readIndicesAsUint32(src, prim.indices, vertCount);

    const pos = new Float32Array(vertCount * 3);
    const norm = new Float32Array(vertCount * 3);
    const uv = new Float32Array(vertCount * 2);

    for (let i = 0; i < vertCount; i++) {
      const i3 = i * 3;
      const i2 = i * 2;
      const x = rawPos[i3];
      const y = rawPos[i3 + 1];
      const z = rawPos[i3 + 2];

      const wx = worldMat[0] * x + worldMat[4] * y + worldMat[8] * z + worldMat[12];
      const wy = worldMat[1] * x + worldMat[5] * y + worldMat[9] * z + worldMat[13];
      const wz = worldMat[2] * x + worldMat[6] * y + worldMat[10] * z + worldMat[14];
      pos[i3] = Number.isFinite(wx) ? wx : 0;
      pos[i3 + 1] = Number.isFinite(wy) ? wy : 0;
      pos[i3 + 2] = Number.isFinite(wz) ? wz : 0;

      let nx = 0;
      let ny = 1;
      let nz = 0;
      if (rawNorm) {
        const rx = rawNorm[i3];
        const ry = rawNorm[i3 + 1];
        const rz = rawNorm[i3 + 2];
        nx = nmat[0] * rx + nmat[3] * ry + nmat[6] * rz;
        ny = nmat[1] * rx + nmat[4] * ry + nmat[7] * rz;
        nz = nmat[2] * rx + nmat[5] * ry + nmat[8] * rz;
        const len = Math.hypot(nx, ny, nz);
        if (len > 1e-6 && Number.isFinite(len)) {
          nx /= len;
          ny /= len;
          nz /= len;
        } else {
          nx = 0;
          ny = 1;
          nz = 0;
        }
      }
      norm[i3] = nx;
      norm[i3 + 1] = ny;
      norm[i3 + 2] = nz;

      const u = rawUv[i2];
      const v = rawUv[i2 + 1];
      uv[i2] = Number.isFinite(u) ? u : 0;
      uv[i2 + 1] = Number.isFinite(v) ? v : 0;
    }

    if (flipWinding) {
      for (let t = 0; t + 2 < indices.length; t += 3) {
        const tmp = indices[t + 1];
        indices[t + 1] = indices[t + 2];
        indices[t + 2] = tmp;
      }
    }

    // If source mesh had no normals, compute flat/smooth vertex normals from triangles
    if (!rawNorm) {
      norm.fill(0);
      for (let t = 0; t + 2 < indices.length; t += 3) {
        const a = indices[t] * 3;
        const b = indices[t + 1] * 3;
        const c = indices[t + 2] * 3;
        const e1x = pos[b] - pos[a], e1y = pos[b + 1] - pos[a + 1], e1z = pos[b + 2] - pos[a + 2];
        const e2x = pos[c] - pos[a], e2y = pos[c + 1] - pos[a + 1], e2z = pos[c + 2] - pos[a + 2];
        const fx = e1y * e2z - e1z * e2y;
        const fy = e1z * e2x - e1x * e2z;
        const fz = e1x * e2y - e1y * e2x;
        for (const vi of [a, b, c]) {
          norm[vi] += fx;
          norm[vi + 1] += fy;
          norm[vi + 2] += fz;
        }
      }
      for (let i = 0; i < vertCount; i++) {
        const i3 = i * 3;
        const len = Math.hypot(norm[i3], norm[i3 + 1], norm[i3 + 2]);
        if (len > 1e-6) {
          norm[i3] /= len;
          norm[i3 + 1] /= len;
          norm[i3 + 2] /= len;
        } else {
          norm[i3] = 0;
          norm[i3 + 1] = 1;
          norm[i3 + 2] = 0;
        }
      }
    }

    parts.push({ pos, norm, uv, indices });
  }
  return parts;
}

function mergePrimitives(parts) {
  let totalVerts = 0;
  let totalIndices = 0;
  for (const p of parts) {
    totalVerts += p.pos.length / 3;
    totalIndices += p.indices.length;
  }
  const pos = new Float32Array(totalVerts * 3);
  const norm = new Float32Array(totalVerts * 3);
  const uv = new Float32Array(totalVerts * 2);
  const indices = new Uint32Array(totalIndices);

  let vOff = 0;
  let iOff = 0;
  for (const p of parts) {
    const vCount = p.pos.length / 3;
    pos.set(p.pos, vOff * 3);
    norm.set(p.norm, vOff * 3);
    uv.set(p.uv, vOff * 2);
    for (let k = 0; k < p.indices.length; k++) {
      indices[iOff + k] = p.indices[k] + vOff;
    }
    vOff += vCount;
    iOff += p.indices.length;
  }
  return { pos, norm, uv, indices };
}

// ---------------------------------------------------------------------------
// GLB Writer (Pure glTF 2.0, zero extensionsRequired, zero extensionsUsed)
// ---------------------------------------------------------------------------

function calcMinMax(typedArr, numComps) {
  const min = new Array(numComps).fill(Infinity);
  const max = new Array(numComps).fill(-Infinity);
  const count = typedArr.length / numComps;
  for (let i = 0; i < count; i++) {
    for (let c = 0; c < numComps; c++) {
      const v = typedArr[i * numComps + c];
      if (v < min[c]) min[c] = v;
      if (v > max[c]) max[c] = v;
    }
  }
  return { min, max };
}

function writeCleanGlb(outPath, treeId, meshEntries, materialDefs, texResultsById) {
  const binChunks = [];
  let binByteOffset = 0;
  const bufferViews = [];
  const accessors = [];
  const images = [];
  const textures = [];
  const materials = [];
  const meshes = [];
  const nodes = [];

  function pushBinBuffer(buf, target) {
    // 4-byte align
    const pad = (4 - (binByteOffset % 4)) % 4;
    if (pad > 0) {
      binChunks.push(Buffer.alloc(pad));
      binByteOffset += pad;
    }
    const bvIndex = bufferViews.length;
    const bv = {
      buffer: 0,
      byteOffset: binByteOffset,
      byteLength: buf.length,
    };
    if (target !== undefined) bv.target = target;
    bufferViews.push(bv);
    binChunks.push(buf);
    binByteOffset += buf.length;
    return bvIndex;
  }

  function addTypedAccessor(typedArr, compType, type, numComps, target) {
    const rawBuf = Buffer.from(typedArr.buffer, typedArr.byteOffset, typedArr.byteLength);
    const bvIndex = pushBinBuffer(rawBuf, target);
    const { min, max } = calcMinMax(typedArr, numComps);
    const accIndex = accessors.length;
    accessors.push({
      bufferView: bvIndex,
      componentType: compType,
      count: typedArr.length / numComps,
      type,
      min,
      max,
    });
    return accIndex;
  }

  // Deduplicate textures/images inside this GLB by texture job id
  const texIndexByJobId = new Map();
  function ensureTexture(jobId) {
    if (!jobId) return undefined;
    if (texIndexByJobId.has(jobId)) return texIndexByJobId.get(jobId);
    const meta = texResultsById.get(jobId);
    if (!meta) throw new Error(`Missing optimized texture for jobId="${jobId}"`);
    const imgBytes = meta.bytes ?? fs.readFileSync(meta.outPath);
    const bvIndex = pushBinBuffer(imgBytes, undefined);
    const imgIndex = images.length;
    images.push({
      name: jobId,
      bufferView: bvIndex,
      mimeType: meta.mimeType,
    });
    const texIndex = textures.length;
    textures.push({
      sampler: 0,
      source: imgIndex,
    });
    texIndexByJobId.set(jobId, texIndex);
    return texIndex;
  }

  // Build materials (pure glTF 2.0 pbrMetallicRoughness, ZERO extensions)
  for (const mdef of materialDefs) {
    const pbr = {
      baseColorFactor: mdef.baseColorFactor || [1, 1, 1, 1],
      metallicFactor: mdef.metallicFactor ?? 0.0,
      roughnessFactor: mdef.roughnessFactor ?? 0.8,
    };
    if (mdef.baseColorTex) {
      pbr.baseColorTexture = { index: ensureTexture(mdef.baseColorTex) };
    }
    if (mdef.mrTex) {
      pbr.metallicRoughnessTexture = { index: ensureTexture(mdef.mrTex) };
    }

    const mat = {
      name: mdef.name,
      pbrMetallicRoughness: pbr,
      alphaMode: mdef.alphaMode || "OPAQUE",
      doubleSided: mdef.doubleSided ?? true,
    };
    if (mat.alphaMode === "MASK") {
      mat.alphaCutoff = mdef.alphaCutoff ?? 0.45;
    }
    if (mdef.normalTex) {
      mat.normalTexture = { index: ensureTexture(mdef.normalTex) };
    }
    if (mdef.occlusionTex) {
      mat.occlusionTexture = { index: ensureTexture(mdef.occlusionTex), strength: mdef.occlusionStrength ?? 0.85 };
    }
    materials.push(mat);
  }

  // Build meshes & child nodes under a single identity root node
  const childNodeIndices = [];
  // Reserve node 0 for root group
  nodes.push({ name: treeId, children: childNodeIndices });

  for (const me of meshEntries) {
    const vertCount = me.geom.pos.length / 3;
    const posAcc = addTypedAccessor(me.geom.pos, COMP_FLOAT, "VEC3", 3, TARGET_ARRAY_BUFFER);
    const normAcc = addTypedAccessor(me.geom.norm, COMP_FLOAT, "VEC3", 3, TARGET_ARRAY_BUFFER);
    const uvAcc = addTypedAccessor(me.geom.uv, COMP_FLOAT, "VEC2", 2, TARGET_ARRAY_BUFFER);

    let idxAcc;
    // Per glTF 2.0 / WebGL2, 65535 is reserved for primitive restart, so use UINT16 iff vertCount <= 65534
    if (vertCount <= 65534) {
      const idx16 = new Uint16Array(me.geom.indices.length);
      for (let i = 0; i < me.geom.indices.length; i++) idx16[i] = me.geom.indices[i];
      idxAcc = addTypedAccessor(idx16, COMP_USHORT, "SCALAR", 1, TARGET_ELEMENT_ARRAY_BUFFER);
    } else {
      idxAcc = addTypedAccessor(me.geom.indices, COMP_UINT, "SCALAR", 1, TARGET_ELEMENT_ARRAY_BUFFER);
    }

    const meshIndex = meshes.length;
    meshes.push({
      name: me.name,
      primitives: [
        {
          attributes: {
            POSITION: posAcc,
            NORMAL: normAcc,
            TEXCOORD_0: uvAcc,
          },
          indices: idxAcc,
          material: me.materialIndex,
          mode: 4,
        },
      ],
    });

    const nodeIndex = nodes.length;
    nodes.push({
      name: me.name,
      mesh: meshIndex,
    });
    childNodeIndices.push(nodeIndex);
  }

  // Final 4-byte pad on BIN chunk
  const binPad = (4 - (binByteOffset % 4)) % 4;
  if (binPad > 0) {
    binChunks.push(Buffer.alloc(binPad));
    binByteOffset += binPad;
  }
  const binBuf = Buffer.concat(binChunks);

  const gltfJson = {
    asset: {
      version: "2.0",
      generator: "extract_trees.mjs (Three.js r170 clean tree pipeline)",
    },
    scene: 0,
    scenes: [{ name: treeId, nodes: [0] }],
    nodes,
    meshes,
    materials,
    textures,
    images,
    samplers: [
      {
        magFilter: 9729, // LINEAR
        minFilter: 9987, // LINEAR_MIPMAP_LINEAR
        wrapS: 10497, // REPEAT
        wrapT: 10497, // REPEAT
      },
    ],
    accessors,
    bufferViews,
    buffers: [{ byteLength: binBuf.length }],
  };

  const jsonRaw = Buffer.from(JSON.stringify(gltfJson), "utf8");
  const jsonPad = (4 - (jsonRaw.length % 4)) % 4;
  const jsonBuf = jsonPad > 0 ? Buffer.concat([jsonRaw, Buffer.alloc(jsonPad, 0x20)]) : jsonRaw;

  const totalLength = 12 + 8 + jsonBuf.length + 8 + binBuf.length;
  const header = Buffer.alloc(12);
  header.writeUInt32LE(GLB_MAGIC, 0);
  header.writeUInt32LE(GLB_VERSION, 4);
  header.writeUInt32LE(totalLength, 8);

  const jsonChunkHdr = Buffer.alloc(8);
  jsonChunkHdr.writeUInt32LE(jsonBuf.length, 0);
  jsonChunkHdr.writeUInt32LE(CHUNK_JSON, 4);

  const binChunkHdr = Buffer.alloc(8);
  binChunkHdr.writeUInt32LE(binBuf.length, 0);
  binChunkHdr.writeUInt32LE(CHUNK_BIN, 4);

  const outBuf = Buffer.concat([header, jsonChunkHdr, jsonBuf, binChunkHdr, binBuf]);
  fs.writeFileSync(outPath, outBuf);
  return outBuf.length;
}

// ---------------------------------------------------------------------------
// Tree Definitions (Exact verified nodes & material conversions for all 6 trees)
// ---------------------------------------------------------------------------

const TREE_SPECS = [
  {
    id: "lowpoly_a",
    file: "lowpoly_a.glb",
    source: "low_poly_tree_scene_free.glb",
    textures: [
      { id: "lp_bark_albedo", imgIdx: 0, maxSize: 1024, mode: "opaque_albedo", quality: 82 },
      { id: "lp_bark_mr", imgIdx: 1, maxSize: 512, mode: "data_rgb", quality: 80 },
      { id: "lp_bark_normal", imgIdx: 2, maxSize: 512, mode: "normal", quality: 78 },
      { id: "lp_leaves_albedo", imgIdx: 9, maxSize: 768, mode: "alpha_foliage" },
      { id: "lp_leaves_normal", imgIdx: 10, maxSize: 512, mode: "normal", quality: 78 },
    ],
    materials: [
      {
        name: "bark",
        alphaMode: "OPAQUE",
        doubleSided: true,
        baseColorFactor: [1, 1, 1, 1],
        metallicFactor: 0.0,
        roughnessFactor: 1.0,
        baseColorTex: "lp_bark_albedo",
        mrTex: "lp_bark_mr",
        normalTex: "lp_bark_normal",
      },
      {
        name: "leaves",
        alphaMode: "MASK",
        alphaCutoff: 0.45,
        doubleSided: true,
        baseColorFactor: [1, 1, 1, 1],
        metallicFactor: 0.0,
        roughnessFactor: 0.55,
        baseColorTex: "lp_leaves_albedo",
        normalTex: "lp_leaves_normal",
      },
    ],
    meshes: [
      { name: "bark", kind: "bark", materialIndex: 0, nodes: [{ idx: 5340, expect: "Object_5340" }] },
      { name: "leaves", kind: "foliage", materialIndex: 1, nodes: [{ idx: 5342, expect: "Object_5342" }] },
    ],
  },
  {
    id: "lowpoly_b",
    file: "lowpoly_b.glb",
    source: "low_poly_tree_scene_free.glb",
    textures: [
      { id: "lp_bark_albedo", imgIdx: 0, maxSize: 1024, mode: "opaque_albedo", quality: 82 },
      { id: "lp_bark_mr", imgIdx: 1, maxSize: 512, mode: "data_rgb", quality: 80 },
      { id: "lp_bark_normal", imgIdx: 2, maxSize: 512, mode: "normal", quality: 78 },
      { id: "lp_leaves_albedo", imgIdx: 9, maxSize: 768, mode: "alpha_foliage" },
      { id: "lp_leaves_normal", imgIdx: 10, maxSize: 512, mode: "normal", quality: 78 },
    ],
    materials: [
      {
        name: "bark",
        alphaMode: "OPAQUE",
        doubleSided: true,
        baseColorFactor: [1, 1, 1, 1],
        metallicFactor: 0.0,
        roughnessFactor: 1.0,
        baseColorTex: "lp_bark_albedo",
        mrTex: "lp_bark_mr",
        normalTex: "lp_bark_normal",
      },
      {
        name: "leaves",
        alphaMode: "MASK",
        alphaCutoff: 0.45,
        doubleSided: true,
        baseColorFactor: [1, 1, 1, 1],
        metallicFactor: 0.0,
        roughnessFactor: 0.55,
        baseColorTex: "lp_leaves_albedo",
        normalTex: "lp_leaves_normal",
      },
    ],
    meshes: [
      { name: "bark", kind: "bark", materialIndex: 0, nodes: [{ idx: 5344, expect: "Object_5344" }] },
      { name: "leaves", kind: "foliage", materialIndex: 1, nodes: [{ idx: 5346, expect: "Object_5346" }] },
    ],
  },
  {
    id: "realistic_tree",
    file: "realistic_tree.glb",
    source: "realistic_tree.glb",
    textures: [
      { id: "rt_leaves_albedo", imgIdx: 0, maxSize: 256, mode: "alpha_foliage" },
      { id: "rt_leaves_normal", imgIdx: 2, maxSize: 256, mode: "normal", quality: 85 },
      { id: "rt_bark_albedo", imgIdx: 3, maxSize: 1024, mode: "opaque_albedo", quality: 85 },
      { id: "rt_bark_normal", imgIdx: 5, maxSize: 512, mode: "normal", quality: 82 },
      { id: "rt_bark_ao", imgIdx: 6, maxSize: 512, mode: "data_rgb", quality: 82 },
    ],
    materials: [
      {
        name: "bark",
        alphaMode: "OPAQUE",
        doubleSided: true,
        baseColorFactor: [1, 1, 1, 1],
        metallicFactor: 0.0,
        roughnessFactor: 0.9,
        baseColorTex: "rt_bark_albedo",
        normalTex: "rt_bark_normal",
        occlusionTex: "rt_bark_ao",
        occlusionStrength: 0.85,
      },
      {
        name: "leaves",
        alphaMode: "MASK",
        alphaCutoff: 0.45,
        doubleSided: true,
        baseColorFactor: [1, 1, 1, 1],
        metallicFactor: 0.0,
        roughnessFactor: 0.65,
        baseColorTex: "rt_leaves_albedo",
        normalTex: "rt_leaves_normal",
      },
    ],
    meshes: [
      // Merge br_low (node[6]) + trunk_low (node[8]) into ONE bark mesh!
      {
        name: "bark",
        kind: "bark",
        materialIndex: 0,
        nodes: [
          { idx: 6, expect: "br_low" },
          { idx: 8, expect: "trunk_low" },
        ],
      },
      {
        name: "leaves",
        kind: "foliage",
        materialIndex: 1,
        nodes: [{ idx: 4, expect: "crown merged" }],
      },
    ],
  },
  {
    id: "ancient_tree",
    file: "ancient_tree.glb",
    source: "tree_gn.glb",
    textures: [
      { id: "at_cluster_albedo", imgIdx: 0, maxSize: 768, mode: "alpha_foliage" },
      { id: "at_cluster_normal", imgIdx: 2, maxSize: 512, mode: "normal", quality: 80 },
      { id: "at_vines_albedo", imgIdx: 3, maxSize: 768, mode: "alpha_foliage" },
      { id: "at_vines_normal", imgIdx: 5, maxSize: 512, mode: "normal", quality: 80 },
      { id: "at_twigs_albedo", imgIdx: 6, maxSize: 768, mode: "alpha_foliage" },
      { id: "at_bark_albedo", imgIdx: 7, maxSize: 1024, mode: "opaque_albedo", quality: 84 },
      { id: "at_bark_normal", imgIdx: 9, maxSize: 512, mode: "normal", quality: 78 },
      { id: "at_cortex_albedo", imgIdx: 13, maxSize: 512, mode: "alpha_foliage" },
      { id: "at_cortex_normal", imgIdx: 15, maxSize: 512, mode: "normal", quality: 78 },
    ],
    materials: [
      {
        name: "BarkB",
        alphaMode: "OPAQUE",
        doubleSided: true,
        baseColorFactor: [1, 1, 1, 1],
        metallicFactor: 0.0,
        roughnessFactor: 0.88,
        baseColorTex: "at_bark_albedo",
        normalTex: "at_bark_normal",
      },
      {
        name: "CortexB",
        alphaMode: "MASK",
        alphaCutoff: 0.45,
        doubleSided: true,
        baseColorFactor: [1, 1, 1, 1],
        metallicFactor: 0.0,
        roughnessFactor: 0.88,
        baseColorTex: "at_cortex_albedo",
        normalTex: "at_cortex_normal",
      },
      {
        name: "ClusterB",
        alphaMode: "MASK",
        alphaCutoff: 0.45,
        doubleSided: true,
        baseColorFactor: [1, 1, 1, 1],
        metallicFactor: 0.0,
        roughnessFactor: 0.65,
        baseColorTex: "at_cluster_albedo",
        normalTex: "at_cluster_normal",
      },
      {
        name: "VinesB",
        alphaMode: "MASK",
        alphaCutoff: 0.45,
        doubleSided: true,
        baseColorFactor: [1, 1, 1, 1],
        metallicFactor: 0.0,
        roughnessFactor: 0.65,
        baseColorTex: "at_vines_albedo",
        normalTex: "at_vines_normal",
      },
      {
        name: "ClusterB2",
        alphaMode: "MASK",
        alphaCutoff: 0.45,
        doubleSided: true,
        baseColorFactor: [1, 1, 1, 1],
        metallicFactor: 0.0,
        roughnessFactor: 0.65,
        baseColorTex: "at_twigs_albedo",
        normalTex: "at_cluster_normal",
      },
    ],
    meshes: [
      // Strip Sun.001 (node[10..12]) and PruneB (node[8], 10 tris)
      { name: "bark", kind: "bark", materialIndex: 0, nodes: [{ idx: 7, expect: "BarkB" }] },
      { name: "cortex", kind: "bark", materialIndex: 1, nodes: [{ idx: 9, expect: "CortexB" }] },
      { name: "leaves_cluster", kind: "foliage", materialIndex: 2, nodes: [{ idx: 4, expect: "ClusterB" }] },
      { name: "leaves_vines", kind: "foliage", materialIndex: 3, nodes: [{ idx: 5, expect: "VinesB" }] },
      { name: "leaves_twigs", kind: "foliage", materialIndex: 4, nodes: [{ idx: 6, expect: "ClusterB2" }] },
    ],
  },
  {
    id: "pine_tree",
    file: "pine_tree.glb",
    source: "pine_forest_at_sunset.glb",
    textures: [
      { id: "pine_bark_albedo", imgIdx: 0, maxSize: 1024, mode: "opaque_albedo", quality: 82 },
      { id: "pine_bark_normal", imgIdx: 1, maxSize: 512, mode: "normal", quality: 78 },
      { id: "pine_leaves_albedo", imgIdx: 2, maxSize: 768, mode: "alpha_foliage" },
    ],
    materials: [
      {
        name: "bark",
        alphaMode: "OPAQUE",
        doubleSided: true,
        // Lift dark sunset baseColorFactor (0.175 -> daylight warm bark)
        baseColorFactor: [0.72, 0.66, 0.6, 1.0],
        metallicFactor: 0.0,
        roughnessFactor: 0.88,
        baseColorTex: "pine_bark_albedo",
        normalTex: "pine_bark_normal",
      },
      {
        name: "leaves",
        alphaMode: "MASK",
        alphaCutoff: 0.35,
        doubleSided: true,
        // Lift dark sunset baseColorFactor (0.496 -> vivid daylight pine)
        baseColorFactor: [1.0, 1.0, 1.0, 1.0],
        metallicFactor: 0.0,
        roughnessFactor: 0.72,
        baseColorTex: "pine_leaves_albedo",
      },
    ],
    meshes: [
      { name: "bark", kind: "bark", materialIndex: 0, nodes: [{ idx: 367, expect: "Object_367" }] },
      { name: "leaves", kind: "foliage", materialIndex: 1, nodes: [{ idx: 369, expect: "Object_369" }] },
    ],
  },
  {
    id: "banana_tree",
    file: "banana_tree.glb",
    source: "banana_tree.glb",
    textures: [
      { id: "banana_albedo", imgIdx: 0, maxSize: 1024, mode: "opaque_albedo", quality: 85 },
    ],
    materials: [
      {
        name: "banana_leaf",
        alphaMode: "OPAQUE",
        doubleSided: true,
        baseColorFactor: [1, 1, 1, 1],
        metallicFactor: 0.0,
        roughnessFactor: 0.68,
        baseColorTex: "banana_albedo",
      },
    ],
    meshes: [
      { name: "banana_tree", kind: "foliage", materialIndex: 0, nodes: [{ idx: 4, expect: "Object_4" }] },
    ],
  },
];

// ---------------------------------------------------------------------------
// Normalization & Metrics
// ---------------------------------------------------------------------------

function normalizeTreeMeshes(meshEntries) {
  let minX = Infinity, minY = Infinity, minZ = Infinity;
  let maxX = -Infinity, maxY = -Infinity, maxZ = -Infinity;

  for (const me of meshEntries) {
    const p = me.geom.pos;
    for (let i = 0; i < p.length; i += 3) {
      const x = p[i], y = p[i + 1], z = p[i + 2];
      if (x < minX) minX = x;
      if (x > maxX) maxX = x;
      if (y < minY) minY = y;
      if (y > maxY) maxY = y;
      if (z < minZ) minZ = z;
      if (z > maxZ) maxZ = z;
    }
  }

  const origW = maxX - minX;
  const origH = maxY - minY;
  const origD = maxZ - minZ;
  if (!(origH > 1e-6)) {
    throw new Error(`Degenerate tree height: ${origH}`);
  }

  // Compute true trunk-base center from bottom 12% of vertices.
  // Prefer bark vertices so low-hanging leaves/vines never bias the trunk off (0,0);
  // fallback to all vertices in bottom 12%, then to AABB center X/Z if sparse (<3 verts).
  const yCut = minY + origH * 0.12;
  let barkSumX = 0, barkSumZ = 0, barkCount = 0;
  let allSumX = 0, allSumZ = 0, allCount = 0;

  for (const me of meshEntries) {
    const p = me.geom.pos;
    const isBark = me.kind === "bark";
    for (let i = 0; i < p.length; i += 3) {
      if (p[i + 1] <= yCut) {
        allSumX += p[i];
        allSumZ += p[i + 2];
        allCount++;
        if (isBark) {
          barkSumX += p[i];
          barkSumZ += p[i + 2];
          barkCount++;
        }
      }
    }
  }

  let baseX, baseZ;
  if (barkCount >= 3) {
    baseX = barkSumX / barkCount;
    baseZ = barkSumZ / barkCount;
  } else if (allCount >= 3) {
    baseX = allSumX / allCount;
    baseZ = allSumZ / allCount;
  } else {
    baseX = (minX + maxX) * 0.5;
    baseZ = (minZ + maxZ) * 0.5;
  }

  const invH = 1 / origH;
  let unitFootprintR = 0;
  const trunkRadii = [];
  const allBaseRadii = [];

  for (const me of meshEntries) {
    const p = me.geom.pos;
    const isBark = me.kind === "bark";
    for (let i = 0; i < p.length; i += 3) {
      const nx = (p[i] - baseX) * invH;
      const ny = (p[i + 1] - minY) * invH;
      const nz = (p[i + 2] - baseZ) * invH;
      p[i] = nx;
      p[i + 1] = ny;
      p[i + 2] = nz;

      const r = Math.hypot(nx, nz);
      if (r > unitFootprintR) unitFootprintR = r;
      if (ny <= 0.14) {
        allBaseRadii.push(r);
        if (isBark) trunkRadii.push(r);
      }
    }
  }

  const rPool = trunkRadii.length >= 3 ? trunkRadii : allBaseRadii;
  rPool.sort((a, b) => a - b);
  const trunkRadiusUnit =
    rPool.length > 0 ? rPool[Math.min(rPool.length - 1, Math.floor(rPool.length * 0.75))] : 0.03;

  return {
    origSize: [+origW.toFixed(4), +origH.toFixed(4), +origD.toFixed(4)],
    unitFootprintR: +unitFootprintR.toFixed(4),
    trunkRadiusUnit: +trunkRadiusUnit.toFixed(4),
  };
}

// ---------------------------------------------------------------------------
// Main Pipeline
// ---------------------------------------------------------------------------

function main() {
  const t0 = Date.now();
  fs.mkdirSync(OUT_DIR, { recursive: true });

  console.log("Loading 5 source GLBs (read-only)...");
  const sourceCache = new Map();
  for (const spec of TREE_SPECS) {
    if (!sourceCache.has(spec.source)) {
      sourceCache.set(spec.source, loadSourceGlb(spec.source));
    }
  }

  // Deduplicate texture optimization jobs across all 6 trees (lowpoly_a & lowpoly_b share textures)
  const jobMap = new Map();
  for (const spec of TREE_SPECS) {
    const src = sourceCache.get(spec.source);
    for (const tex of spec.textures) {
      if (jobMap.has(tex.id)) continue;
      const range = getImageFileRange(src, tex.imgIdx);
      jobMap.set(tex.id, {
        id: tex.id,
        glbPath: range.glbPath,
        offset: range.offset,
        length: range.length,
        maxSize: tex.maxSize,
        mode: tex.mode,
        quality: tex.quality ?? 85,
      });
    }
  }

  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "tree-tex-opt-"));
  try {
    console.log(`Optimizing ${jobMap.size} unique textures via Pillow...`);
    const pyPayload = JSON.stringify({
      outDir: tmpDir,
      jobs: Array.from(jobMap.values()),
    });
    const pyRes = spawnSync("python", [PY_OPTIMIZER], {
      input: pyPayload,
      encoding: "utf8",
      maxBuffer: 32 * 1024 * 1024,
    });
    if (pyRes.status !== 0) {
      throw new Error(`Texture optimizer failed (exit ${pyRes.status}):\n${pyRes.stderr || pyRes.stdout}`);
    }
    const texResults = JSON.parse(pyRes.stdout);
    const texResultsById = new Map(texResults.map((r) => [r.id, r]));

    for (const tr of texResults) {
      const alphaStr = tr.hasAlpha ? ` RGBA alpha=[${tr.alphaMin},${tr.alphaMax}] opaque=${tr.opaquePct}%` : "";
      console.log(
        `  [tex] ${tr.id.padEnd(20)} ${tr.origWidth}x${tr.origHeight} -> ${tr.width}x${tr.height} ${tr.mimeType.padEnd(10)} ${(tr.bytes / 1024).toFixed(1).padStart(7)} KB${alphaStr}`
      );
    }

    const manifestTrees = {};
    let totalBytes = 0;

    console.log("\nExtracting, normalizing, and packing 6 standalone GLBs...");
    for (const spec of TREE_SPECS) {
      const src = sourceCache.get(spec.source);
      const meshEntries = [];
      let totalTris = 0;

      for (const mspec of spec.meshes) {
        const extractedParts = [];
        for (const nref of mspec.nodes) {
          extractedParts.push(...extractNodePrimitiveWorld(src, nref.idx, nref.expect));
        }
        const merged = mergePrimitives(extractedParts);
        totalTris += merged.indices.length / 3;
        meshEntries.push({
          name: mspec.name,
          kind: mspec.kind,
          materialIndex: mspec.materialIndex,
          geom: merged,
        });
      }

      const metrics = normalizeTreeMeshes(meshEntries);
      const outPath = path.join(OUT_DIR, spec.file);
      const bytes = writeCleanGlb(outPath, spec.id, meshEntries, spec.materials, texResultsById);
      totalBytes += bytes;

      const foliageMeshNames = meshEntries.filter((m) => m.kind === "foliage").map((m) => m.name);
      const barkMeshNames = meshEntries.filter((m) => m.kind === "bark").map((m) => m.name);

      manifestTrees[spec.id] = {
        file: spec.file,
        source: spec.source,
        tris: totalTris,
        meshes: meshEntries.length,
        bytes,
        origSize: metrics.origSize,
        unitFootprintR: metrics.unitFootprintR,
        trunkRadiusUnit: metrics.trunkRadiusUnit,
        foliageMeshNames,
        barkMeshNames,
      };

      console.log(
        `  [glb] ${spec.file.padEnd(20)} ${(bytes / 1024 / 1024).toFixed(2)} MiB (${(bytes / 1024).toFixed(0)} KB) | ${String(totalTris).padStart(6)} tris | ${meshEntries.length} meshes | orig=${JSON.stringify(metrics.origSize)} | footR=${metrics.unitFootprintR} trunkR=${metrics.trunkRadiusUnit}`
      );
    }

    const manifest = {
      version: 1,
      generatedAt: new Date().toISOString(),
      normalizedHeight: 1.0,
      pivot: "trunk_base_origin_y0",
      totalBytes,
      trees: manifestTrees,
    };
    const manifestPath = path.join(OUT_DIR, "manifest.json");
    fs.writeFileSync(manifestPath, JSON.stringify(manifest, null, 2) + "\n", "utf8");

    console.log(
      `\nDone in ${((Date.now() - t0) / 1000).toFixed(2)}s! Total size: ${(totalBytes / 1024 / 1024).toFixed(2)} MiB (${(totalBytes / 1e6).toFixed(2)} MB).`
    );
    console.log(`Manifest written to ${manifestPath}`);
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
}

export { loadSourceGlb, extractNodePrimitiveWorld, mergePrimitives, normalizeTreeMeshes, writeCleanGlb };
if (process.argv[1] && path.resolve(process.argv[1]) === __filename) main();
