#!/usr/bin/env node
/**
 * Offline Dragon GLB Optimization Pipeline (SkinnedMesh PBR, Three.js r170 native)
 *
 * Strictly read-only on raw source GLBs:
 *   - d:\Game xin\models\monster_hunter_world_iceborne_-_velkhana.glb
 *   - d:\Game xin\models\red_dragon.glb
 *
 * Generates:
 *   - d:\Game xin\models\dragons\velkhana.glb
 *   - d:\Game xin\models\dragons\red_dragon.glb
 *   - d:\Game xin\models\dragons\manifest.json
 *
 * Usage:
 *   node scripts/optimize_dragons.mjs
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
const OUT_DIR = path.join(MODELS_DIR, "dragons");
const PY_TEX_HELPER = path.join(__dirname, "optimize_dragon_textures.py");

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
// Float64 4x4 Matrix & Quaternion Math (glTF column-major layout)
// ---------------------------------------------------------------------------

function mat4Identity() {
  return Float64Array.from([
    1, 0, 0, 0,
    0, 1, 0, 0,
    0, 0, 1, 0,
    0, 0, 0, 1,
  ]);
}

function mat4Mul(a, b) {
  const out = new Float64Array(16);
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

function mat4Inv(m) {
  const a = Float64Array.from(m);
  const inv = mat4Identity();
  for (let col = 0; col < 4; col++) {
    let piv = col;
    for (let r = col + 1; r < 4; r++) {
      if (Math.abs(a[col * 4 + r]) > Math.abs(a[col * 4 + piv])) piv = r;
    }
    if (Math.abs(a[col * 4 + piv]) < 1e-18) {
      throw new Error("Singular 4x4 matrix cannot be inverted");
    }
    if (piv !== col) {
      for (let c = 0; c < 4; c++) {
        let tmp = a[c * 4 + col];
        a[c * 4 + col] = a[c * 4 + piv];
        a[c * 4 + piv] = tmp;
        tmp = inv[c * 4 + col];
        inv[c * 4 + col] = inv[c * 4 + piv];
        inv[c * 4 + piv] = tmp;
      }
    }
    const diag = a[col * 4 + col];
    for (let c = 0; c < 4; c++) {
      a[c * 4 + col] /= diag;
      inv[c * 4 + col] /= diag;
    }
    for (let r = 0; r < 4; r++) {
      if (r === col) continue;
      const factor = a[col * 4 + r];
      for (let c = 0; c < 4; c++) {
        a[c * 4 + r] -= factor * a[c * 4 + col];
        inv[c * 4 + r] -= factor * inv[c * 4 + col];
      }
    }
  }
  return inv;
}

function nodeLocalMatrix(node) {
  if (node.matrix) return Float64Array.from(node.matrix);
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

  return Float64Array.from([
    (1 - (yy + zz)) * s[0], (xy + wz) * s[0], (xz - wy) * s[0], 0,
    (xy - wz) * s[1], (1 - (xx + zz)) * s[1], (yz + wx) * s[1], 0,
    (xz + wy) * s[2], (yz - wx) * s[2], (1 - (xx + yy)) * s[2], 0,
    t[0], t[1], t[2], 1,
  ]);
}

function decomposeTRS(m) {
  const tx = m[12];
  const ty = m[13];
  const tz = m[14];

  let sx = Math.hypot(m[0], m[1], m[2]);
  let sy = Math.hypot(m[4], m[5], m[6]);
  let sz = Math.hypot(m[8], m[9], m[10]);

  const det =
    m[0] * (m[5] * m[10] - m[6] * m[9]) -
    m[4] * (m[1] * m[10] - m[2] * m[9]) +
    m[8] * (m[1] * m[6] - m[2] * m[5]);
  if (det < 0) sx = -sx;

  const r00 = m[0] / sx, r10 = m[1] / sx, r20 = m[2] / sx;
  const r01 = m[4] / sy, r11 = m[5] / sy, r21 = m[6] / sy;
  const r02 = m[8] / sz, r12 = m[9] / sz, r22 = m[10] / sz;

  const trace = r00 + r11 + r22;
  let qx, qy, qz, qw;
  if (trace > 0) {
    const s = 0.5 / Math.sqrt(trace + 1.0);
    qw = 0.25 / s;
    qx = (r21 - r12) * s;
    qy = (r02 - r20) * s;
    qz = (r10 - r01) * s;
  } else if (r00 > r11 && r00 > r22) {
    const s = 2.0 * Math.sqrt(1.0 + r00 - r11 - r22);
    qw = (r21 - r12) / s;
    qx = 0.25 * s;
    qy = (r01 + r10) / s;
    qz = (r02 + r20) / s;
  } else if (r11 > r22) {
    const s = 2.0 * Math.sqrt(1.0 + r11 - r00 - r22);
    qw = (r02 - r20) / s;
    qx = (r01 + r10) / s;
    qy = 0.25 * s;
    qz = (r12 + r21) / s;
  } else {
    const s = 2.0 * Math.sqrt(1.0 + r22 - r00 - r11);
    qw = (r10 - r01) / s;
    qx = (r02 + r20) / s;
    qy = (r12 + r21) / s;
    qz = 0.25 * s;
  }
  const ql = Math.hypot(qx, qy, qz, qw) || 1;
  return {
    translation: [tx, ty, tz],
    rotation: [qx / ql, qy / ql, qz / ql, qw / ql],
    scale: [sx, sy, sz],
  };
}

function quatMul(a, b) {
  const [ax, ay, az, aw] = a;
  const [bx, by, bz, bw] = b;
  return [
    aw * bx + ax * bw + ay * bz - az * by,
    aw * by - ax * bz + ay * bw + az * bx,
    aw * bz + ax * by - ay * bx + az * bw,
    aw * bw - ax * bx - ay * by - az * bz,
  ];
}

function computeWorldMatrices(nodes, rootPrefixMat = null) {
  const parentOf = new Map();
  for (let i = 0; i < nodes.length; i++) {
    for (const c of nodes[i].children || []) {
      parentOf.set(c, i);
    }
  }
  const cache = new Map();
  function getWorld(idx) {
    if (cache.has(idx)) return cache.get(idx);
    const local = nodeLocalMatrix(nodes[idx]);
    const p = parentOf.get(idx);
    const world =
      p !== undefined
        ? mat4Mul(getWorld(p), local)
        : rootPrefixMat
          ? mat4Mul(rootPrefixMat, local)
          : local;
    cache.set(idx, world);
    return world;
  }
  for (let i = 0; i < nodes.length; i++) getWorld(i);
  return cache;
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
    throw new Error(`GLB length mismatch in ${fullPath}: header=${declaredLen} actual=${buf.length}`);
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
  if (acc.sparse) throw new Error(`Sparse accessor ${accIdx} not supported`);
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

function readAccessorAsUint32(src, accIdx) {
  const acc = src.gltf.accessors[accIdx];
  if (acc.sparse) throw new Error(`Sparse accessor ${accIdx} not supported`);
  const numComps = TYPE_NUM_COMPS[acc.type];
  const compSize = COMP_BYTE_SIZE[acc.componentType];
  const bv = src.gltf.bufferViews[acc.bufferView];
  const baseOff = (bv.byteOffset || 0) + (acc.byteOffset || 0);
  const stride = bv.byteStride || numComps * compSize;
  const out = new Uint32Array(acc.count * numComps);
  for (let i = 0; i < acc.count; i++) {
    const elemOff = baseOff + i * stride;
    for (let c = 0; c < numComps; c++) {
      out[i * numComps + c] = readScalarComp(src.bin, elemOff + c * compSize, acc.componentType, false);
    }
  }
  return out;
}

function getImageFileRange(src, imageIndex) {
  const img = src.gltf.images[imageIndex];
  const bv = src.gltf.bufferViews[img.bufferView];
  return {
    glbPath: src.fullPath,
    offset: src.binOffsetInFile + (bv.byteOffset || 0),
    length: bv.byteLength,
  };
}

// ---------------------------------------------------------------------------
// Skinned Primitive Merging, Quantized Core Attribute Packing & Deduplication
// ---------------------------------------------------------------------------

/**
 * Quantizes 4 non-negative skin weights to 4 uint8 values whose exact sum is 255
 * using Hamilton / largest-remainder allocation so WEIGHTS_0 sums to 1.000000.
 */
function quantizeWeightsU8(w0, w1, w2, w3) {
  let ws = [
    Number.isFinite(w0) && w0 > 0 ? w0 : 0,
    Number.isFinite(w1) && w1 > 0 ? w1 : 0,
    Number.isFinite(w2) && w2 > 0 ? w2 : 0,
    Number.isFinite(w3) && w3 > 0 ? w3 : 0,
  ];
  const sum = ws[0] + ws[1] + ws[2] + ws[3];
  if (sum <= 1e-8) return [255, 0, 0, 0];

  const scaled = ws.map((w) => (w / sum) * 255);
  const floors = scaled.map((v) => Math.floor(v));
  let rem = 255 - (floors[0] + floors[1] + floors[2] + floors[3]);
  if (rem > 0) {
    const order = [0, 1, 2, 3].sort((a, b) => (scaled[b] - floors[b]) - (scaled[a] - floors[a]));
    for (let k = 0; k < rem; k++) floors[order[k]] += 1;
  }
  return floors;
}

function quantizeUvU16(v) {
  const c = Math.max(0, Math.min(1, Number.isFinite(v) ? v : 0));
  return Math.round(c * 65535);
}

/**
 * Merges a list of SkinnedMesh indices from `src` into ONE single primitive,
 * stripping unused attributes (TEXCOORD_1..3, TANGENT), performing lossless
 * deduplication on identical packed vertices, and verifying UINT16 index fit.
 */
function mergeSkinnedMeshes(src, meshIndices, jointCount) {
  const useU8Joints = jointCount <= 255;

  const outPos = [];
  const outNorm = [];
  const outUv = [];
  const outJoints = [];
  const outWeights = [];
  const outIndices = [];

  const vertMap = new Map();
  let nextVert = 0;

  // Scratch float32 views for exact bit-key deduplication
  const f32Tmp = new Float32Array(6);
  const u32View = new Uint32Array(f32Tmp.buffer);

  for (const mi of meshIndices) {
    const mesh = src.gltf.meshes[mi];
    for (const prim of mesh.primitives) {
      const mode = prim.mode ?? 4;
      if (mode !== 4) throw new Error(`Unsupported primitive mode ${mode} on mesh[${mi}]`);

      const pos = readAccessorAsFloat32(src, prim.attributes.POSITION);
      const vertCount = pos.length / 3;
      const norm = readAccessorAsFloat32(src, prim.attributes.NORMAL);
      const uv = readAccessorAsFloat32(src, prim.attributes.TEXCOORD_0);
      const joints = readAccessorAsUint32(src, prim.attributes.JOINTS_0);
      const weights = readAccessorAsFloat32(src, prim.attributes.WEIGHTS_0);
      const indices = readAccessorAsUint32(src, prim.indices);

      // Map original vertex index -> merged deduplicated vertex index
      const remap = new Uint32Array(vertCount);
      remap.fill(0xffffffff);

      for (let i = 0; i < indices.length; i++) {
        const oldIdx = indices[i];
        let mapped = remap[oldIdx];
        if (mapped === 0xffffffff) {
          const p3 = oldIdx * 3;
          const u2 = oldIdx * 2;
          const j4 = oldIdx * 4;

          const px = pos[p3], py = pos[p3 + 1], pz = pos[p3 + 2];
          let nx = norm[p3], ny = norm[p3 + 1], nz = norm[p3 + 2];
          const nlen = Math.hypot(nx, ny, nz);
          if (nlen > 1e-8) {
            nx /= nlen;
            ny /= nlen;
            nz /= nlen;
          } else {
            nx = 0;
            ny = 1;
            nz = 0;
          }

          const rawU = uv[u2], rawV = uv[u2 + 1];
          if (rawU < -1e-4 || rawU > 1.0001 || rawV < -1e-4 || rawV > 1.0001) {
            throw new Error(`UV out of [0,1] on mesh[${mi}] vert ${oldIdx}: (${rawU}, ${rawV})`);
          }
          const qu = quantizeUvU16(rawU);
          const qv = quantizeUvU16(rawV);

          const [w0, w1, w2, w3] = quantizeWeightsU8(
            weights[j4],
            weights[j4 + 1],
            weights[j4 + 2],
            weights[j4 + 3]
          );
          const j0 = w0 > 0 ? joints[j4] : 0;
          const j1 = w1 > 0 ? joints[j4 + 1] : 0;
          const j2 = w2 > 0 ? joints[j4 + 2] : 0;
          const j3 = w3 > 0 ? joints[j4 + 3] : 0;
          if (j0 >= jointCount || j1 >= jointCount || j2 >= jointCount || j3 >= jointCount) {
            throw new Error(`JOINTS_0 out of bounds [${j0},${j1},${j2},${j3}] >= ${jointCount}`);
          }

          f32Tmp[0] = px; f32Tmp[1] = py; f32Tmp[2] = pz;
          f32Tmp[3] = nx; f32Tmp[4] = ny; f32Tmp[5] = nz;
          const key =
            `${u32View[0]},${u32View[1]},${u32View[2]}|` +
            `${u32View[3]},${u32View[4]},${u32View[5]}|` +
            `${qu},${qv}|${j0},${j1},${j2},${j3}|${w0},${w1},${w2},${w3}`;

          const existing = vertMap.get(key);
          if (existing !== undefined) {
            mapped = existing;
          } else {
            mapped = nextVert++;
            vertMap.set(key, mapped);
            outPos.push(px, py, pz);
            outNorm.push(nx, ny, nz);
            outUv.push(qu, qv);
            outJoints.push(j0, j1, j2, j3);
            outWeights.push(w0, w1, w2, w3);
          }
          remap[oldIdx] = mapped;
        }
        outIndices.push(mapped);
      }
    }
  }

  if (nextVert > 65535) {
    throw new Error(`Merged mesh vertex count ${nextVert} exceeds UINT16 limit (65535)!`);
  }

  const posArr = new Float32Array(outPos);
  const normArr = new Float32Array(outNorm);
  const uvArr = new Uint16Array(outUv);
  const jointsArr = useU8Joints ? new Uint8Array(outJoints) : new Uint16Array(outJoints);
  const weightsArr = new Uint8Array(outWeights);
  const idxArr = new Uint16Array(outIndices);

  return {
    vertCount: nextVert,
    triCount: idxArr.length / 3,
    useU8Joints,
    pos: posArr,
    norm: normArr,
    uv: uvArr,
    joints: jointsArr,
    weights: weightsArr,
    indices: idxArr,
  };
}

// ---------------------------------------------------------------------------
// Node Graph Pruner & Root Wrapper Builder
// ---------------------------------------------------------------------------

/**
 * Keeps only nodes reachable from `ancestorChainRoot` down to `joints` plus
 * newly added merged SkinnedMesh nodes attached to `meshAttachOldNodeIdx`,
 * wrapped cleanly inside a new root node `0` (`rootWrapperName`, `rootRotation`).
 */
function buildCleanSkinnedNodeGraph({
  origNodes,
  origSkin,
  rootWrapperName,
  rootRotation,
  meshAttachOldNodeIdx,
  mergedMeshes,
}) {
  // Build parent map of original nodes
  const parentOf = new Map();
  for (let i = 0; i < origNodes.length; i++) {
    for (const c of origNodes[i].children || []) {
      parentOf.set(c, i);
    }
  }

  // Mark all nodes to keep: every joint in skin, skin.skeleton, meshAttachOldNodeIdx,
  // and every ancestor of those nodes up to scene root.
  const keepSet = new Set();
  function markAncestors(idx) {
    let cur = idx;
    while (cur !== undefined && !keepSet.has(cur)) {
      keepSet.add(cur);
      cur = parentOf.get(cur);
    }
  }
  for (const jIdx of origSkin.joints) markAncestors(jIdx);
  if (origSkin.skeleton !== undefined) markAncestors(origSkin.skeleton);
  markAncestors(meshAttachOldNodeIdx);

  // Preserve original ascending index order for kept nodes (starting at new index 1)
  const keptOldIndices = Array.from(keepSet).sort((a, b) => a - b);
  const oldToNew = new Map();
  const newNodes = [];

  // Node 0: clean upright root wrapper
  newNodes.push({
    name: rootWrapperName,
    rotation: rootRotation,
    children: [],
  });

  for (const oldIdx of keptOldIndices) {
    const newIdx = newNodes.length;
    oldToNew.set(oldIdx, newIdx);
    const src = origNodes[oldIdx];
    const cloned = {};
    if (src.name !== undefined) cloned.name = src.name;
    if (src.matrix !== undefined) cloned.matrix = src.matrix.slice();
    if (src.translation !== undefined) cloned.translation = src.translation.slice();
    if (src.rotation !== undefined) cloned.rotation = src.rotation.slice();
    if (src.scale !== undefined) cloned.scale = src.scale.slice();
    newNodes.push(cloned);
  }

  // Wire up children arrays cleanly (only kept children)
  for (const oldIdx of keptOldIndices) {
    const src = origNodes[oldIdx];
    const newIdx = oldToNew.get(oldIdx);
    const keptChildren = (src.children || [])
      .filter((c) => oldToNew.has(c))
      .map((c) => oldToNew.get(c));
    if (keptChildren.length > 0) {
      newNodes[newIdx].children = keptChildren;
    }
  }

  // Attach original top-level root(s) under node 0
  for (const oldIdx of keptOldIndices) {
    if (!parentOf.has(oldIdx)) {
      newNodes[0].children.push(oldToNew.get(oldIdx));
    }
  }

  // Append merged SkinnedMesh nodes under the exact attachment node (sibling of _rootJoint)
  const attachNewIdx = oldToNew.get(meshAttachOldNodeIdx);
  if (!newNodes[attachNewIdx].children) newNodes[attachNewIdx].children = [];
  for (let mi = 0; mi < mergedMeshes.length; mi++) {
    const meshNodeIdx = newNodes.length;
    newNodes.push({
      name: mergedMeshes[mi].name,
      mesh: mi,
      skin: 0,
    });
    newNodes[attachNewIdx].children.push(meshNodeIdx);
  }

  // Remap skin joints (preserving exact joint index order -> JOINTS_0 & IBM untouched!)
  const newSkin = {
    joints: origSkin.joints.map((oldJ) => {
      const nj = oldToNew.get(oldJ);
      if (nj === undefined) throw new Error(`Joint node ${oldJ} missing from remapped nodes`);
      return nj;
    }),
  };
  if (origSkin.skeleton !== undefined) {
    newSkin.skeleton = oldToNew.get(origSkin.skeleton);
  }

  return { nodes: newNodes, skin: newSkin, oldToNew };
}

// ---------------------------------------------------------------------------
// GLB Writer (strict glTF 2.0 4-byte binary alignment)
// ---------------------------------------------------------------------------

function writeSkinnedGlb({
  outPath,
  sceneName,
  nodes,
  skin,
  ibmFloat32,
  mergedMeshes,
  materials,
  texSpecs,
  texResultsById,
  extensionsUsed,
}) {
  const binChunks = [];
  let binOffset = 0;
  const bufferViews = [];
  const accessors = [];

  function appendBufferView(buf, target) {
    const pad = (4 - (binOffset % 4)) % 4;
    if (pad > 0) {
      binChunks.push(Buffer.alloc(pad));
      binOffset += pad;
    }
    const bvIdx = bufferViews.length;
    const bv = {
      buffer: 0,
      byteOffset: binOffset,
      byteLength: buf.length,
    };
    if (target !== undefined) bv.target = target;
    bufferViews.push(bv);
    binChunks.push(buf);
    binOffset += buf.length;
    return bvIdx;
  }

  function typedArrayToBuffer(arr) {
    return Buffer.from(arr.buffer, arr.byteOffset, arr.byteLength);
  }

  // 1. Embed optimized images
  const images = [];
  const textures = [];
  const texIdToIdx = new Map();
  for (const ts of texSpecs) {
    const tr = texResultsById.get(ts.id);
    const imgBytes = fs.readFileSync(tr.outPath);
    const bvIdx = appendBufferView(imgBytes, undefined);
    const imgIdx = images.length;
    images.push({
      name: ts.id,
      bufferView: bvIdx,
      mimeType: tr.mimeType,
    });
    const texIdx = textures.length;
    textures.push({
      sampler: 0,
      source: imgIdx,
    });
    texIdToIdx.set(ts.id, texIdx);
  }

  // 2. Materials (mapping tex IDs -> texture indices)
  const gltfMaterials = materials.map((m) => {
    const out = {
      name: m.name,
      doubleSided: m.doubleSided ?? true,
      pbrMetallicRoughness: {
        metallicFactor: m.metallicFactor ?? 0,
      },
    };
    if (m.roughnessFactor !== undefined) {
      out.pbrMetallicRoughness.roughnessFactor = m.roughnessFactor;
    }
    if (m.baseColorTex) {
      out.pbrMetallicRoughness.baseColorTexture = { index: texIdToIdx.get(m.baseColorTex) };
    }
    if (m.mrTex) {
      out.pbrMetallicRoughness.metallicRoughnessTexture = { index: texIdToIdx.get(m.mrTex) };
    }
    if (m.normalTex) {
      out.normalTexture = { index: texIdToIdx.get(m.normalTex) };
    }
    if (m.occlusionTex) {
      out.occlusionTexture = { index: texIdToIdx.get(m.occlusionTex) };
    }
    if (m.emissiveTex) {
      out.emissiveTexture = { index: texIdToIdx.get(m.emissiveTex) };
    }
    if (m.emissiveFactor) {
      out.emissiveFactor = m.emissiveFactor.slice();
    }
    if (m.alphaMode && m.alphaMode !== "OPAQUE") {
      out.alphaMode = m.alphaMode;
      if (m.alphaMode === "MASK" && m.alphaCutoff !== undefined) {
        out.alphaCutoff = m.alphaCutoff;
      }
    }
    if (m.extensions) {
      out.extensions = structuredClone(m.extensions);
    }
    return out;
  });

  // 3. Skin inverseBindMatrices (MAT4 FLOAT, untouched!)
  const ibmBvIdx = appendBufferView(typedArrayToBuffer(ibmFloat32), undefined);
  const ibmAccIdx = accessors.length;
  accessors.push({
    bufferView: ibmBvIdx,
    componentType: COMP_FLOAT,
    count: skin.joints.length,
    type: "MAT4",
  });
  const gltfSkin = {
    inverseBindMatrices: ibmAccIdx,
    joints: skin.joints,
  };
  if (skin.skeleton !== undefined) gltfSkin.skeleton = skin.skeleton;

  // 4. Meshes & packed vertex/index buffers
  const gltfMeshes = [];
  for (const me of mergedMeshes) {
    const g = me.geom;

    // POSITION (VEC3 FLOAT) + exact min/max
    let minX = Infinity, minY = Infinity, minZ = Infinity;
    let maxX = -Infinity, maxY = -Infinity, maxZ = -Infinity;
    for (let i = 0; i < g.pos.length; i += 3) {
      const x = g.pos[i], y = g.pos[i + 1], z = g.pos[i + 2];
      if (x < minX) minX = x; if (x > maxX) maxX = x;
      if (y < minY) minY = y; if (y > maxY) maxY = y;
      if (z < minZ) minZ = z; if (z > maxZ) maxZ = z;
    }
    const posBv = appendBufferView(typedArrayToBuffer(g.pos), TARGET_ARRAY_BUFFER);
    const posAcc = accessors.length;
    accessors.push({
      bufferView: posBv,
      componentType: COMP_FLOAT,
      count: g.vertCount,
      type: "VEC3",
      min: [minX, minY, minZ],
      max: [maxX, maxY, maxZ],
    });

    // NORMAL (VEC3 FLOAT)
    const normBv = appendBufferView(typedArrayToBuffer(g.norm), TARGET_ARRAY_BUFFER);
    const normAcc = accessors.length;
    accessors.push({
      bufferView: normBv,
      componentType: COMP_FLOAT,
      count: g.vertCount,
      type: "VEC3",
    });

    // TEXCOORD_0 (VEC2 UNSIGNED_SHORT normalized)
    const uvBv = appendBufferView(typedArrayToBuffer(g.uv), TARGET_ARRAY_BUFFER);
    const uvAcc = accessors.length;
    accessors.push({
      bufferView: uvBv,
      componentType: COMP_USHORT,
      normalized: true,
      count: g.vertCount,
      type: "VEC2",
    });

    // JOINTS_0 (VEC4 UNSIGNED_BYTE or UNSIGNED_SHORT)
    const jBv = appendBufferView(typedArrayToBuffer(g.joints), TARGET_ARRAY_BUFFER);
    const jAcc = accessors.length;
    accessors.push({
      bufferView: jBv,
      componentType: g.useU8Joints ? COMP_UBYTE : COMP_USHORT,
      count: g.vertCount,
      type: "VEC4",
    });

    // WEIGHTS_0 (VEC4 UNSIGNED_BYTE normalized, exact sum = 255/255)
    const wBv = appendBufferView(typedArrayToBuffer(g.weights), TARGET_ARRAY_BUFFER);
    const wAcc = accessors.length;
    accessors.push({
      bufferView: wBv,
      componentType: COMP_UBYTE,
      normalized: true,
      count: g.vertCount,
      type: "VEC4",
    });

    // INDICES (SCALAR UNSIGNED_SHORT)
    const idxBv = appendBufferView(typedArrayToBuffer(g.indices), TARGET_ELEMENT_ARRAY_BUFFER);
    const idxAcc = accessors.length;
    accessors.push({
      bufferView: idxBv,
      componentType: COMP_USHORT,
      count: g.indices.length,
      type: "SCALAR",
    });

    gltfMeshes.push({
      name: me.name,
      primitives: [
        {
          attributes: {
            POSITION: posAcc,
            NORMAL: normAcc,
            TEXCOORD_0: uvAcc,
            JOINTS_0: jAcc,
            WEIGHTS_0: wAcc,
          },
          indices: idxAcc,
          material: me.materialIndex,
          mode: 4,
        },
      ],
    });
  }

  // Final 4-byte BIN padding
  const binPad = (4 - (binOffset % 4)) % 4;
  if (binPad > 0) {
    binChunks.push(Buffer.alloc(binPad));
    binOffset += binPad;
  }
  const binBuf = Buffer.concat(binChunks);

  const gltfJson = {
    asset: {
      version: "2.0",
      generator: "optimize_dragons.mjs (Three.js r170 native SkinnedMesh PBR)",
    },
    scene: 0,
    scenes: [{ name: sceneName, nodes: [0] }],
    nodes,
    skins: [gltfSkin],
    meshes: gltfMeshes,
    materials: gltfMaterials,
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
  if (extensionsUsed && extensionsUsed.length > 0) {
    gltfJson.extensionsUsed = extensionsUsed;
  }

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
  return { bytes: outBuf.length, jsonBytes: jsonBuf.length, binBytes: binBuf.length };
}

// ---------------------------------------------------------------------------
// Red Dragon IK Re-Parenting Fix
// ---------------------------------------------------------------------------

const RED_DRAGON_REPARENTS = [
  { childIdx: 14, childName: "wingHand.L_08", newParentIdx: 117, newParentName: "lowerWing.L_085" },
  { childIdx: 201, childName: "wingHand.R_0147", newParentIdx: 125, newParentName: "lowerWing.R_091" },
  { childIdx: 163, childName: "hand.L_0122", newParentIdx: 122, newParentName: "forearm.L_089" },
  { childIdx: 236, childName: "hand.R_0177", newParentIdx: 130, newParentName: "forearm.R_095" },
  { childIdx: 179, childName: "foot.L_0133", newParentIdx: 156, newParentName: "ankle.L_0116" },
  { childIdx: 252, childName: "foot.R_0188", newParentIdx: 161, newParentName: "ankle.R_0121" },
];

function reparentRedDragonIK(origNodes, origSkin) {
  const nodes = structuredClone(origNodes);
  const originIdx = 7;
  if (nodes[originIdx]?.name !== "Origin_04") {
    throw new Error(`Expected node[7] = "Origin_04", got "${nodes[originIdx]?.name}"`);
  }

  const worldBefore = computeWorldMatrices(nodes);

  for (const rp of RED_DRAGON_REPARENTS) {
    const child = nodes[rp.childIdx];
    const newParent = nodes[rp.newParentIdx];
    if (child?.name !== rp.childName) {
      throw new Error(`Expected node[${rp.childIdx}]="${rp.childName}", got "${child?.name}"`);
    }
    if (newParent?.name !== rp.newParentName) {
      throw new Error(`Expected node[${rp.newParentIdx}]="${rp.newParentName}", got "${newParent?.name}"`);
    }

    // Remove child from Origin_04
    const originChildren = nodes[originIdx].children || [];
    const posInOrigin = originChildren.indexOf(rp.childIdx);
    if (posInOrigin === -1) {
      throw new Error(`Node[${rp.childIdx}] ("${rp.childName}") not found under Origin_04`);
    }
    originChildren.splice(posInOrigin, 1);

    // Append child to newParent
    if (!newParent.children) newParent.children = [];
    newParent.children.push(rp.childIdx);

    // Compute exact new local TRS: M_newLocal = inv(M_newParentWorld) * M_childWorld
    const mParentW = worldBefore.get(rp.newParentIdx);
    const mChildW = worldBefore.get(rp.childIdx);
    const mNewLocal = mat4Mul(mat4Inv(mParentW), mChildW);
    const trs = decomposeTRS(mNewLocal);

    delete child.matrix;
    child.translation = trs.translation;
    child.rotation = trs.rotation;
    child.scale = trs.scale;
  }

  // Mathematically verify EVERY single joint's world bind matrix is preserved (< 1e-5)
  const worldAfter = computeWorldMatrices(nodes);
  let maxErr = 0;
  for (const jIdx of origSkin.joints) {
    const wb = worldBefore.get(jIdx);
    const wa = worldAfter.get(jIdx);
    for (let i = 0; i < 16; i++) {
      const diff = Math.abs(wa[i] - wb[i]);
      if (diff > maxErr) maxErr = diff;
    }
  }
  if (!(maxErr < 1e-5)) {
    throw new Error(`Red Dragon IK re-parenting world matrix error too large: ${maxErr}`);
  }
  return { nodes, maxWorldDiff: maxErr };
}

// ---------------------------------------------------------------------------
// Key Bone Specifications (all verified verbatim in nodes AND skins[0].joints)
// Convention in upright +Y UP / +Z FORWARD space: +X = anatomical LEFT, -X = anatomical RIGHT
// ---------------------------------------------------------------------------

const VELKHANA_KEY_BONES = {
  root: "Root_00",
  pelvis: "BoneFunction.000_01",
  spine: ["BoneFunction.001_02", "BoneFunction.002_03"],
  chest: "BoneFunction.002_03",
  neck: [
    "BoneFunction.100_05",
    "BoneFunction.101_06",
    "BoneFunction.102_07",
    "BoneFunction.103_08",
  ],
  head: "BoneFunction.003_09",
  jaw: "BoneFunction.004_012",
  tongue: "BoneFunction.120_013",
  // +X anatomical left wing (clavicle -> shoulder -> elbow -> wrist)
  leftWing: [
    "BoneFunction.021_081",
    "BoneFunction.022_082",
    "BoneFunction.023_083",
    "BoneFunction.024_084",
  ],
  // -X anatomical right wing (clavicle -> shoulder -> elbow -> wrist)
  rightWing: [
    "BoneFunction.025_045",
    "BoneFunction.026_046",
    "BoneFunction.027_047",
    "BoneFunction.028_048",
  ],
  leftWingFingers: [
    ["BoneFunction.151_085", "BoneFunction.152_086", "BoneFunction.153_087", "BoneFunction.154_088"],
    ["BoneFunction.200_089", "BoneFunction.201_090", "BoneFunction.202_091", "BoneFunction.203_092"],
    ["BoneFunction.155_093", "BoneFunction.156_094", "BoneFunction.157_095", "BoneFunction.158_096"],
    ["BoneFunction.204_097", "BoneFunction.205_098", "BoneFunction.206_099", "BoneFunction.207_0100"],
    ["BoneFunction.159_0101", "BoneFunction.160_0102", "BoneFunction.161_0103", "BoneFunction.162_0104"],
  ],
  rightWingFingers: [
    ["BoneFunction.171_049", "BoneFunction.172_050", "BoneFunction.173_051", "BoneFunction.174_052"],
    ["BoneFunction.220_053", "BoneFunction.221_054", "BoneFunction.222_055", "BoneFunction.223_056"],
    ["BoneFunction.175_057", "BoneFunction.176_058", "BoneFunction.177_059", "BoneFunction.178_060"],
    ["BoneFunction.224_061", "BoneFunction.225_062", "BoneFunction.226_063", "BoneFunction.227_064"],
    ["BoneFunction.179_065", "BoneFunction.180_066", "BoneFunction.181_067", "BoneFunction.182_068"],
  ],
  leftWingTip: "BoneFunction.158_096",
  rightWingTip: "BoneFunction.178_060",
  tail: [
    "BoneFunction.140_0143",
    "BoneFunction.141_0144",
    "BoneFunction.142_0145",
    "BoneFunction.143_0146",
    "BoneFunction.144_0147",
    "BoneFunction.145_0148",
    "BoneFunction.146_0149",
    "BoneFunction.147_0150",
    "BoneFunction.148_0151",
    "BoneFunction.149_0152",
  ],
  legs: {
    frontLeft: [
      "BoneFunction.005_017",
      "BoneFunction.006_018",
      "BoneFunction.007_019",
      "BoneFunction.008_020",
      "BoneFunction.040_021",
    ],
    frontRight: [
      "BoneFunction.009_031",
      "BoneFunction.010_032",
      "BoneFunction.011_033",
      "BoneFunction.012_034",
      "BoneFunction.060_035",
    ],
    hindLeft: [
      "BoneFunction.013_0131",
      "BoneFunction.014_0132",
      "BoneFunction.015_0133",
      "BoneFunction.016_0134",
      "BoneFunction.080_0135",
    ],
    hindRight: [
      "BoneFunction.017_0119",
      "BoneFunction.018_0120",
      "BoneFunction.019_0121",
      "BoneFunction.020_0122",
      "BoneFunction.090_0123",
    ],
  },
};

const RED_DRAGON_KEY_BONES = {
  root: "Origin_04",
  pelvis: "pelvis_038",
  spine: ["spine4_039", "spine3_040", "spine2_041", "spine1_042"],
  chest: "chest_043",
  neck: ["neck1_044", "neck2_045", "neck3_046", "neck4_047", "neck5_048"],
  head: "head_049",
  jaw: "jaw_050",
  tongue: "tongue1_055",
  // +X anatomical left wing (wingHand.L_08 re-parented cleanly under lowerWing.L_085!)
  leftWing: ["upperWing.L_084", "lowerWing.L_085", "wingHand.L_08"],
  // -X anatomical right wing (wingHand.R_0147 re-parented cleanly under lowerWing.R_091!)
  rightWing: ["upperWing.R_090", "lowerWing.R_091", "wingHand.R_0147"],
  leftWingFingers: [
    ["wingPointer1.L_09", "wingPointer2.L_010", "wingPointer3.L_011", "wingPointer4.L_012", "wingPointer5.L_013"],
    ["wingThumb1.L_014", "wingThumb2.L_015"],
    ["wingMiddle1.L_016", "wingMiddle2.L_017", "wingMiddle3.L_018", "wingMiddle4.L_019", "wingMiddle5.L_020", "wingMiddle6.L_021", "wingMiddle6.L.001_022", "wingMiddle7.L_023"],
    ["wingRing1.L_024", "wingRing2.L_025", "wingRing3.L_026", "wingRing4.L_027", "wingRing5.L_028", "wingRing6.L_029", "wingRing7.L_030", "wingRing8.L_031"],
    ["wingPinky1.L_032", "wingPinky2.L_033", "wingPinky3.L_034", "wingPinky4.L_035", "wingPinky5.L_036", "wingPinky6.L_037"],
  ],
  rightWingFingers: [
    ["wingPointer1.R_0148", "wingPointer2.R_0149", "wingPointer3.R_0150", "wingPointer4.R_0151", "wingPointer5.R_0152"],
    ["wingThumb1.R_0153", "wingThumb2.R_0154"],
    ["wingMiddle1.R_0155", "wingMiddle2.R_0156", "wingMiddle3.R_0157", "wingMiddle4.R_0158", "wingMiddle5.R_0159", "wingMiddle6.R_0160", "wingMiddle6.R.001_0161", "wingMiddle7.R_0162"],
    ["wingRing1.R_0163", "wingRing2.R_0164", "wingRing3.R_0165", "wingRing4.R_0166", "wingRing5.R_0167", "wingRing6.R_0168", "wingRing7.R_0169", "wingRing8.R_0170"],
    ["wingPinky1.R_0171", "wingPinky2.R_0172", "wingPinky3.R_0173", "wingPinky4.R_0174", "wingPinky5.R_0175", "wingPinky6.R_0176"],
  ],
  leftWingTip: "wingMiddle7.L_end_0206",
  rightWingTip: "wingMiddle7.R_end_0250",
  tail: [
    "tail1_099", "tail2_0100", "tail3_0101", "tail4_0102", "tail5_0103",
    "tail6_0104", "tail7_0105", "tail8_0106", "tail9_0107", "tail10_0108",
    "tail11_0109", "tail12_0110", "tail13_0111", "tail14_0112",
  ],
  legs: {
    frontLeft: ["shoulder.L_086", "upperArm.L_087", "elbow.L_088", "forearm.L_089", "hand.L_0122"],
    frontRight: ["shoulder.R_092", "upperArm.R_093", "elbow.R_094", "forearm.R_095", "hand.R_0177"],
    hindLeft: ["Hip.L_0113", "thigh.L_0114", "lowerLeg.L_0115", "ankle.L_0116", "foot.L_0133"],
    hindRight: ["Hip.R_0117", "thigh.R_0118", "lowerLeg.R_0119", "ankle.R_0121", "foot.R_0188"],
  },
};

function collectAllBoneNames(obj, out = []) {
  if (typeof obj === "string") {
    out.push(obj);
  } else if (Array.isArray(obj)) {
    for (const v of obj) collectAllBoneNames(v, out);
  } else if (obj && typeof obj === "object") {
    for (const v of Object.values(obj)) collectAllBoneNames(v, out);
  }
  return out;
}

// ---------------------------------------------------------------------------
// Comprehensive Post-Write Validator (Reads actual output GLBs back from disk)
// ---------------------------------------------------------------------------

function validateOutputGlb({
  id,
  outPath,
  rawSrc,
  expectedRootRot,
  keyBones,
  expectedMeshNames,
  verifyIKWingTest,
}) {
  const out = loadGlb(outPath);
  const { gltf } = out;

  // 1. Extensions check
  if (gltf.extensionsRequired && gltf.extensionsRequired.length > 0) {
    throw new Error(`[${id}] extensionsRequired must be empty, got ${JSON.stringify(gltf.extensionsRequired)}`);
  }
  if (gltf.animations && gltf.animations.length > 0) {
    throw new Error(`[${id}] expected 0 animations, got ${gltf.animations.length}`);
  }

  // 2. BufferView 4-byte alignment & range check
  for (let i = 0; i < gltf.bufferViews.length; i++) {
    const bv = gltf.bufferViews[i];
    if ((bv.byteOffset || 0) % 4 !== 0) {
      throw new Error(`[${id}] bufferView[${i}] byteOffset ${bv.byteOffset} not 4-byte aligned`);
    }
    if ((bv.byteOffset || 0) + bv.byteLength > out.bin.length) {
      throw new Error(`[${id}] bufferView[${i}] exceeds BIN length`);
    }
  }

  // 3. Node transform finiteness check
  for (let i = 0; i < gltf.nodes.length; i++) {
    const n = gltf.nodes[i];
    for (const key of ["translation", "rotation", "scale", "matrix"]) {
      if (n[key]) {
        for (const v of n[key]) {
          if (!Number.isFinite(v)) throw new Error(`[${id}] Non-finite value in node[${i}].${key}`);
        }
      }
    }
  }

  // 4. Skin & keyBones check (every keyBone verbatim in nodes AND skins[0].joints)
  if (!gltf.skins || gltf.skins.length !== 1) {
    throw new Error(`[${id}] Expected exactly 1 skin`);
  }
  const skin = gltf.skins[0];
  const jointCount = skin.joints.length;
  const nodeNameSet = new Set(gltf.nodes.map((n) => n.name));
  const jointNameSet = new Set(skin.joints.map((jIdx) => gltf.nodes[jIdx].name));
  for (const bName of collectAllBoneNames(keyBones)) {
    if (!nodeNameSet.has(bName)) {
      throw new Error(`[${id}] keyBone "${bName}" missing from output GLB nodes`);
    }
    if (!jointNameSet.has(bName)) {
      throw new Error(`[${id}] keyBone "${bName}" missing from output GLB skins[0].joints`);
    }
  }

  // 5. Mesh, index, attribute, NaN/Inf, JOINTS_0 bounds, WEIGHTS_0 sum, and Skinned Bind-Pose AABB
  const meshNames = gltf.meshes.map((m) => m.name);
  if (JSON.stringify(meshNames) !== JSON.stringify(expectedMeshNames)) {
    throw new Error(`[${id}] Mesh names mismatch: got ${JSON.stringify(meshNames)}, expected ${JSON.stringify(expectedMeshNames)}`);
  }

  const wm = computeWorldMatrices(gltf.nodes);
  const ibms = readAccessorAsFloat32(out, skin.inverseBindMatrices);
  for (let i = 0; i < ibms.length; i++) {
    if (!Number.isFinite(ibms[i])) throw new Error(`[${id}] Non-finite value in inverseBindMatrices[${i}]`);
  }
  const skinMats = skin.joints.map((jNodeIdx, ji) =>
    mat4Mul(wm.get(jNodeIdx), Float64Array.from(ibms.subarray(ji * 16, ji * 16 + 16)))
  );

  let totalVerts = 0;
  let totalTris = 0;
  let maxWeightSumErr = 0;
  const min = [Infinity, Infinity, Infinity];
  const max = [-Infinity, -Infinity, -Infinity];

  for (let mi = 0; mi < gltf.meshes.length; mi++) {
    const prim = gltf.meshes[mi].primitives[0];
    const idxAcc = gltf.accessors[prim.indices];
    if (idxAcc.componentType !== COMP_USHORT) {
      throw new Error(`[${id}] Mesh[${mi}] indices must be UINT16 (5123), got ${idxAcc.componentType}`);
    }
    const pos = readAccessorAsFloat32(out, prim.attributes.POSITION);
    const norm = readAccessorAsFloat32(out, prim.attributes.NORMAL);
    const uv = readAccessorAsFloat32(out, prim.attributes.TEXCOORD_0);
    const jts = readAccessorAsUint32(out, prim.attributes.JOINTS_0);
    const wts = readAccessorAsFloat32(out, prim.attributes.WEIGHTS_0);
    const idx = readAccessorAsUint32(out, prim.indices);
    const vc = pos.length / 3;
    totalVerts += vc;
    totalTris += idx.length / 3;

    for (let i = 0; i < idx.length; i++) {
      if (idx[i] >= vc) throw new Error(`[${id}] Mesh[${mi}] index[${i}]=${idx[i]} >= ${vc}`);
    }
    for (let i = 0; i < pos.length; i++) {
      if (!Number.isFinite(pos[i])) throw new Error(`[${id}] Non-finite POSITION`);
      if (!Number.isFinite(norm[i])) throw new Error(`[${id}] Non-finite NORMAL`);
    }
    for (let i = 0; i < uv.length; i++) {
      if (!Number.isFinite(uv[i])) throw new Error(`[${id}] Non-finite TEXCOORD_0`);
    }
    for (let v = 0; v < vc; v++) {
      const j4 = v * 4;
      const wSum = wts[j4] + wts[j4 + 1] + wts[j4 + 2] + wts[j4 + 3];
      const wErr = Math.abs(wSum - 1.0);
      if (wErr > maxWeightSumErr) maxWeightSumErr = wErr;
      if (wErr > 1e-3) throw new Error(`[${id}] Mesh[${mi}] vert ${v} weight sum=${wSum}`);

      const vx = pos[v * 3], vy = pos[v * 3 + 1], vz = pos[v * 3 + 2];
      let sx = 0, sy = 0, sz = 0;
      for (let k = 0; k < 4; k++) {
        const jIdx = jts[j4 + k];
        if (jIdx >= jointCount) throw new Error(`[${id}] JOINTS_0=${jIdx} >= ${jointCount}`);
        const w = wts[j4 + k];
        if (w === 0) continue;
        const M = skinMats[jIdx];
        sx += w * (M[0] * vx + M[4] * vy + M[8] * vz + M[12]);
        sy += w * (M[1] * vx + M[5] * vy + M[9] * vz + M[13]);
        sz += w * (M[2] * vx + M[6] * vy + M[10] * vz + M[14]);
      }
      if (sx < min[0]) min[0] = sx; if (sy < min[1]) min[1] = sy; if (sz < min[2]) min[2] = sz;
      if (sx > max[0]) max[0] = sx; if (sy > max[1]) max[1] = sy; if (sz > max[2]) max[2] = sz;
    }
  }

  // 6. Verify upright orientation: snout/head at +Z, tail at -Z, leftWing at +X, rightWing at -X, head higher than minY
  const findJointPos = (name, worldMap = wm) => {
    const idx = gltf.nodes.findIndex((n) => n.name === name);
    const M = worldMap.get(idx);
    return [M[12], M[13], M[14]];
  };
  const rootPos = findJointPos(keyBones.root);
  const headPos = findJointPos(keyBones.head);
  const tailEndPos = findJointPos(keyBones.tail[keyBones.tail.length - 1]);
  const leftTipPos = findJointPos(keyBones.leftWingTip);
  const rightTipPos = findJointPos(keyBones.rightWingTip);

  if (!(headPos[2] > 0.3 && tailEndPos[2] < -1.0)) {
    throw new Error(`[${id}] Facing direction failed! headZ=${headPos[2]}, tailZ=${tailEndPos[2]}`);
  }
  if (!(leftTipPos[0] > 1.0 && rightTipPos[0] < -1.0)) {
    throw new Error(`[${id}] Wingspan axis failed! leftTipX=${leftTipPos[0]}, rightTipX=${rightTipPos[0]}`);
  }
  if (!(max[1] - min[1] > 0.3 && max[1] > min[1])) {
    throw new Error(`[${id}] Upright Y height failed! minY=${min[1]}, maxY=${max[1]}`);
  }

  // 7. Compare all joint world matrices against raw source + expectedRootRot
  const rawPrefix = nodeLocalMatrix({ rotation: expectedRootRot });
  const rawWm = computeWorldMatrices(rawSrc.gltf.nodes, rawPrefix);
  let maxJointWorldDiff = 0;
  for (let ji = 0; ji < jointCount; ji++) {
    const outM = wm.get(skin.joints[ji]);
    const rawM = rawWm.get(rawSrc.gltf.skins[0].joints[ji]);
    for (let k = 0; k < 16; k++) {
      const d = Math.abs(outM[k] - rawM[k]);
      if (d > maxJointWorldDiff) maxJointWorldDiff = d;
    }
  }
  if (!(maxJointWorldDiff < 1e-5)) {
    throw new Error(`[${id}] Joint bind world matrix drift ${maxJointWorldDiff} >= 1e-5!`);
  }

  // 8. Red Dragon kinematic wingbeat test: rotate upperWing.L_084 by +30 deg X and verify wingHand.L + all 5 fingers move rigidly!
  let ikWingTest = null;
  if (verifyIKWingTest) {
    const posedNodes = structuredClone(gltf.nodes);
    const uwIdx = posedNodes.findIndex((n) => n.name === "upperWing.L_084");
    const lwEndIdx = posedNodes.findIndex((n) => n.name === "lowerWing.L_end_0229");
    const whIdx = posedNodes.findIndex((n) => n.name === "wingHand.L_08");
    const fingerTipNames = [
      "wingPointer5.L_end_0204",
      "wingThumb2.L_end_0205",
      "wingMiddle7.L_end_0206",
      "wingRing8.L_end_0207",
      "wingPinky6.L_end_0208",
    ];

    // Verify wingHand.L_08 is now a child of lowerWing.L_085
    const lwIdx = posedNodes.findIndex((n) => n.name === "lowerWing.L_085");
    if (!(posedNodes[lwIdx].children || []).includes(whIdx)) {
      throw new Error(`[${id}] wingHand.L_08 is NOT a child of lowerWing.L_085!`);
    }

    // Apply +30 deg rotation around local X on upperWing.L_084
    const ang = (30 * Math.PI) / 180;
    const dq = [Math.sin(ang / 2), 0, 0, Math.cos(ang / 2)];
    const origR = posedNodes[uwIdx].rotation || [0, 0, 0, 1];
    posedNodes[uwIdx].rotation = quatMul(origR, dq);

    const posedWm = computeWorldMatrices(posedNodes);
    const lwEndM = posedWm.get(lwEndIdx);
    const whM = posedWm.get(whIdx);
    const jointGap = Math.hypot(
      lwEndM[12] - whM[12],
      lwEndM[13] - whM[13],
      lwEndM[14] - whM[14]
    );
    if (jointGap > 1e-5) {
      throw new Error(`[${id}] IK detachment detected! lowerWing.L_end -> wingHand.L gap=${jointGap}`);
    }

    const tipDisps = {};
    for (const fName of fingerTipNames) {
      const fIdx = posedNodes.findIndex((n) => n.name === fName);
      const bM = wm.get(fIdx);
      const pM = posedWm.get(fIdx);
      const disp = Math.hypot(pM[12] - bM[12], pM[13] - bM[13], pM[14] - bM[14]);
      if (!(disp > 0.15)) {
        throw new Error(`[${id}] Finger tip "${fName}" failed to move with upperWing.L (disp=${disp})`);
      }
      tipDisps[fName] = +disp.toFixed(4);
    }
    ikWingTest = {
      jointGap: +jointGap.toExponential(2),
      wingHandMoved: +Math.hypot(
        whM[12] - wm.get(whIdx)[12],
        whM[13] - wm.get(whIdx)[13],
        whM[14] - wm.get(whIdx)[14]
      ).toFixed(4),
      fingerTipDisplacements: tipDisps,
    };
  }

  const size = [max[0] - min[0], max[1] - min[1], max[2] - min[2]];
  return {
    bytes: out.bytes,
    verts: totalVerts,
    tris: totalTris,
    meshes: gltf.meshes.length,
    joints: jointCount,
    maxWeightSumErr,
    maxJointWorldDiff,
    uprightBounds: {
      min: min.map((v) => +v.toFixed(4)),
      max: max.map((v) => +v.toFixed(4)),
      size: size.map((v) => +v.toFixed(4)),
    },
    wingspan: +size[0].toFixed(4),
    height: +size[1].toFixed(4),
    length: +size[2].toFixed(4),
    rootY: +rootPos[1].toFixed(4),
    headPos: headPos.map((v) => +v.toFixed(4)),
    tailEndPos: tailEndPos.map((v) => +v.toFixed(4)),
    leftTipPos: leftTipPos.map((v) => +v.toFixed(4)),
    rightTipPos: rightTipPos.map((v) => +v.toFixed(4)),
    ikWingTest,
  };
}

// ---------------------------------------------------------------------------
// Main Pipeline
// ---------------------------------------------------------------------------

function main() {
  const t0 = Date.now();
  fs.mkdirSync(OUT_DIR, { recursive: true });

  const velRawPath = path.join(MODELS_DIR, "monster_hunter_world_iceborne_-_velkhana.glb");
  const redRawPath = path.join(MODELS_DIR, "red_dragon.glb");

  console.log("1. Loading raw source dragon GLBs (strictly read-only)...");
  const velSrc = loadGlb(velRawPath);
  const redSrc = loadGlb(redRawPath);
  console.log(
    `   Velkhana raw: ${(velSrc.bytes / 1e6).toFixed(2)} MB (${velSrc.gltf.meshes.length} meshes, ${velSrc.gltf.skins[0].joints.length} joints, ${(velSrc.gltf.animations || []).length} anims)`
  );
  console.log(
    `   RedDragon raw: ${(redSrc.bytes / 1e6).toFixed(2)} MB (${redSrc.gltf.meshes.length} meshes, ${redSrc.gltf.skins[0].joints.length} joints, ${(redSrc.gltf.animations || []).length} anims)`
  );

  // Texture optimization specs
  // Note: Velkhana Img[2] (body RGBA) uses 1536x1536 8-bit paletted RGBA PNG (FASTOCTREE + 2px pyramid RGB edge-bleed,
  // 0px alpha error) instead of 8.26 MB RGBA32 PNG so combined GLBs stay cleanly inside the <= 11 MB budget!
  const velTexSpecs = [
    { id: "vel_eye_bc", imgIdx: 0, maxSize: 512, mode: "opaque_albedo", quality: 90 },
    { id: "vel_eye_nm", imgIdx: 1, maxSize: 512, mode: "normal", quality: 88 },
    { id: "vel_body_bc", imgIdx: 2, maxSize: 1536, mode: "alpha_paletted", colors: 256 },
    { id: "vel_body_nm", imgIdx: 3, maxSize: 1024, mode: "normal", quality: 80 },
    { id: "vel_ice_bc", imgIdx: 4, maxSize: 1024, mode: "opaque_albedo", quality: 84 },
    { id: "vel_ice_nm", imgIdx: 5, maxSize: 1024, mode: "normal", quality: 80 },
    { id: "vel_crest_bc", imgIdx: 6, maxSize: 768, mode: "opaque_albedo", quality: 85 },
    { id: "vel_crest_nm", imgIdx: 7, maxSize: 768, mode: "normal", quality: 80 },
  ];

  const redTexSpecs = [
    { id: "red_bc", imgIdx: 0, maxSize: 2048, mode: "opaque_albedo", quality: 82 },
    { id: "red_mr_ao", imgIdx: 1, maxSize: 1024, mode: "data_rgb", quality: 78 },
    { id: "red_em", imgIdx: 2, maxSize: 1024, mode: "opaque_albedo", quality: 92 },
    { id: "red_nm", imgIdx: 3, maxSize: 1536, mode: "normal", quality: 78 },
  ];

  const allTexJobs = [
    ...velTexSpecs.map((ts) => ({
      id: ts.id,
      ...getImageFileRange(velSrc, ts.imgIdx),
      maxSize: ts.maxSize,
      mode: ts.mode,
      quality: ts.quality ?? 85,
      colors: ts.colors ?? 256,
    })),
    ...redTexSpecs.map((ts) => ({
      id: ts.id,
      ...getImageFileRange(redSrc, ts.imgIdx),
      maxSize: ts.maxSize,
      mode: ts.mode,
      quality: ts.quality ?? 85,
      colors: ts.colors ?? 256,
    })),
  ];

  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "dragon-tex-opt-"));
  try {
    console.log(`\n2. Optimizing ${allTexJobs.length} dragon textures via Pillow...`);
    const pyRes = spawnSync("python", [PY_TEX_HELPER], {
      input: JSON.stringify({ action: "optimize", outDir: tmpDir, jobs: allTexJobs }),
      encoding: "utf8",
      maxBuffer: 32 * 1024 * 1024,
    });
    if (pyRes.status !== 0) {
      throw new Error(`Texture optimizer failed (exit ${pyRes.status}):\n${pyRes.stderr || pyRes.stdout}`);
    }
    const texResults = JSON.parse(pyRes.stdout);
    const texResultsById = new Map(texResults.map((r) => [r.id, r]));

    let velTexBytes = 0;
    let redTexBytes = 0;
    for (const tr of texResults) {
      if (tr.id.startsWith("vel_")) velTexBytes += tr.bytes;
      else redTexBytes += tr.bytes;
      const alphaInfo = tr.hasAlpha
        ? ` RGBA alpha=[${tr.alphaMin},${tr.alphaMax}] opaque=${tr.opaquePct}% errPx=${tr.alphaErrPx}`
        : "";
      console.log(
        `   [tex] ${tr.id.padEnd(14)} ${(tr.origWidth + "x" + tr.origHeight).padEnd(10)} -> ${(tr.width + "x" + tr.height).padEnd(10)} ${tr.mimeType.padEnd(10)} ${(tr.bytes / 1024).toFixed(1).padStart(7)} KB${alphaInfo}`
      );
    }
    console.log(
      `   Texture totals: Velkhana ${(velTexBytes / 1e6).toFixed(2)} MB | RedDragon ${(redTexBytes / 1e6).toFixed(2)} MB`
    );

    // -----------------------------------------------------------------------
    // 3. Build Velkhana (models/dragons/velkhana.glb)
    // -----------------------------------------------------------------------
    console.log("\n3. Building models/dragons/velkhana.glb...");
    const velDropMeshes = new Set([3, 4]); // drop MHW severed-tail cap part=005 & broken-horn stub part=006
    // Verify exact mesh names before dropping
    if (!velSrc.gltf.meshes[3].name.includes("005") || !velSrc.gltf.meshes[4].name.includes("006")) {
      throw new Error(`Unexpected drop mesh names: M[3]=${velSrc.gltf.meshes[3].name}, M[4]=${velSrc.gltf.meshes[4].name}`);
    }

    const velMatBuckets = [[], [], [], []];
    for (let mi = 0; mi < velSrc.gltf.meshes.length; mi++) {
      if (velDropMeshes.has(mi)) continue;
      const matIdx = velSrc.gltf.meshes[mi].primitives[0].material;
      velMatBuckets[matIdx].push(mi);
    }

    const velSkin0 = velSrc.gltf.skins[0];
    const velJointCount = velSkin0.joints.length;
    const velIbm = readAccessorAsFloat32(velSrc, velSkin0.inverseBindMatrices);

    const velMeshDefs = [
      { name: "velkhana_eye", materialIndex: 0, sourceMeshes: velMatBuckets[0] },
      { name: "velkhana_body", materialIndex: 1, sourceMeshes: velMatBuckets[1] },
      { name: "velkhana_ice", materialIndex: 2, sourceMeshes: velMatBuckets[2] },
      { name: "velkhana_crest", materialIndex: 3, sourceMeshes: velMatBuckets[3] },
    ];
    const velMergedMeshes = velMeshDefs.map((def) => {
      const geom = mergeSkinnedMeshes(velSrc, def.sourceMeshes, velJointCount);
      console.log(
        `   [vel] ${def.name.padEnd(16)} merged ${String(def.sourceMeshes.length).padStart(2)} meshes -> ${String(geom.vertCount).padStart(6)}v, ${String(geom.triCount).padStart(6)}t (JOINTS_0=${geom.useU8Joints ? "UINT8" : "UINT16"})`
      );
      return { name: def.name, materialIndex: def.materialIndex, geom };
    });

    const velRootRot = [Math.SQRT1_2, 0, 0, Math.SQRT1_2]; // +90 deg X -> +Y UP, +Z FORWARD
    const velGraph = buildCleanSkinnedNodeGraph({
      origNodes: velSrc.gltf.nodes,
      origSkin: velSkin0,
      rootWrapperName: "velkhana_upright_root",
      rootRotation: velRootRot,
      meshAttachOldNodeIdx: 47, // Object_47 (parent of _rootJoint & all raw SkinnedMeshes)
      mergedMeshes: velMergedMeshes,
    });

    const velMaterials = [
      {
        name: "velkhana_eye_mat",
        alphaMode: "OPAQUE",
        doubleSided: true,
        metallicFactor: 0,
        roughnessFactor: 0.8211145618000169,
        baseColorTex: "vel_eye_bc",
        normalTex: "vel_eye_nm",
      },
      {
        name: "velkhana_body_mat",
        alphaMode: "MASK", // CRITICAL FIX from BLEND -> MASK!
        alphaCutoff: 0.5,
        doubleSided: true,
        metallicFactor: 0,
        roughnessFactor: 0.8211145618000169,
        baseColorTex: "vel_body_bc",
        normalTex: "vel_body_nm",
      },
      {
        name: "velkhana_ice_mat",
        alphaMode: "OPAQUE",
        doubleSided: true,
        metallicFactor: 0,
        roughnessFactor: 0.8211145618000169,
        baseColorTex: "vel_ice_bc",
        normalTex: "vel_ice_nm",
      },
      {
        name: "velkhana_crest_mat",
        alphaMode: "OPAQUE",
        doubleSided: true,
        metallicFactor: 0,
        roughnessFactor: 0.8211145618000169,
        baseColorTex: "vel_crest_bc",
        normalTex: "vel_crest_nm",
      },
    ];

    const velOutPath = path.join(OUT_DIR, "velkhana.glb");
    const velWriteStats = writeSkinnedGlb({
      outPath: velOutPath,
      sceneName: "velkhana",
      nodes: velGraph.nodes,
      skin: velGraph.skin,
      ibmFloat32: velIbm,
      mergedMeshes: velMergedMeshes,
      materials: velMaterials,
      texSpecs: velTexSpecs,
      texResultsById,
      extensionsUsed: [],
    });
    console.log(
      `   Wrote velkhana.glb: ${(velWriteStats.bytes / 1e6).toFixed(2)} MB (JSON ${(velWriteStats.jsonBytes / 1024).toFixed(1)} KB, BIN ${(velWriteStats.binBytes / 1e6).toFixed(2)} MB)`
    );

    // -----------------------------------------------------------------------
    // 4. Build Red Dragon (models/dragons/red_dragon.glb)
    // -----------------------------------------------------------------------
    console.log("\n4. Building models/dragons/red_dragon.glb (with 6-joint IK re-parenting fix)...");
    const redSkin0 = redSrc.gltf.skins[0];
    const redJointCount = redSkin0.joints.length;
    const redIbm = readAccessorAsFloat32(redSrc, redSkin0.inverseBindMatrices);

    const { nodes: redReparentedNodes, maxWorldDiff: redReparentMaxErr } = reparentRedDragonIK(
      redSrc.gltf.nodes,
      redSkin0
    );
    console.log(
      `   IK re-parented 6 detached limb roots (maxWorldBindDiff = ${redReparentMaxErr.toExponential(3)} < 1e-5)`
    );

    const redMeshDefs = [
      { name: "red_dragon_body", materialIndex: 0, sourceMeshes: [0, 2] }, // mesh + teeth
      { name: "red_dragon_eyes", materialIndex: 1, sourceMeshes: [1] }, // eyes (independent fire glow!)
    ];
    const redMergedMeshes = redMeshDefs.map((def) => {
      const geom = mergeSkinnedMeshes(redSrc, def.sourceMeshes, redJointCount);
      console.log(
        `   [red] ${def.name.padEnd(16)} merged ${String(def.sourceMeshes.length).padStart(2)} meshes -> ${String(geom.vertCount).padStart(6)}v, ${String(geom.triCount).padStart(6)}t (JOINTS_0=${geom.useU8Joints ? "UINT8" : "UINT16"})`
      );
      return { name: def.name, materialIndex: def.materialIndex, geom };
    });

    const redRootRot = [0, 1, 0, 0]; // 180 deg Y -> +Y UP, +Z SNOUT FORWARD
    const redGraph = buildCleanSkinnedNodeGraph({
      origNodes: redReparentedNodes,
      origSkin: redSkin0,
      rootWrapperName: "red_dragon_upright_root",
      rootRotation: redRootRot,
      meshAttachOldNodeIdx: 5, // Object_5 (parent of _rootJoint & raw SkinnedMeshes)
      mergedMeshes: redMergedMeshes,
    });

    const redMaterials = [
      {
        name: "redDragon_mat",
        alphaMode: "OPAQUE",
        doubleSided: true, // prevents thin bat-wing membranes from disappearing from underneath
        metallicFactor: 0,
        baseColorTex: "red_bc",
        mrTex: "red_mr_ao",
        occlusionTex: "red_mr_ao",
        emissiveTex: "red_em",
        emissiveFactor: [1, 1, 1],
        normalTex: "red_nm",
        extensions: {
          KHR_materials_emissive_strength: { emissiveStrength: 5 },
        },
      },
      {
        name: "redDragon_eyes_mat",
        alphaMode: "OPAQUE",
        doubleSided: true,
        metallicFactor: 0,
        baseColorTex: "red_bc",
        mrTex: "red_mr_ao",
        occlusionTex: "red_mr_ao",
        emissiveTex: "red_em",
        emissiveFactor: [1, 1, 1],
        normalTex: "red_nm",
        extensions: {
          KHR_materials_emissive_strength: { emissiveStrength: 6 },
        },
      },
    ];

    const redOutPath = path.join(OUT_DIR, "red_dragon.glb");
    const redWriteStats = writeSkinnedGlb({
      outPath: redOutPath,
      sceneName: "red_dragon",
      nodes: redGraph.nodes,
      skin: redGraph.skin,
      ibmFloat32: redIbm,
      mergedMeshes: redMergedMeshes,
      materials: redMaterials,
      texSpecs: redTexSpecs,
      texResultsById,
      extensionsUsed: ["KHR_materials_emissive_strength"],
    });
    console.log(
      `   Wrote red_dragon.glb: ${(redWriteStats.bytes / 1e6).toFixed(2)} MB (JSON ${(redWriteStats.jsonBytes / 1024).toFixed(1)} KB, BIN ${(redWriteStats.binBytes / 1e6).toFixed(2)} MB)`
    );

    // -----------------------------------------------------------------------
    // 5. Full Post-Write Binary, Skinned Bind-Pose, IK Kinematic & Image Validation
    // -----------------------------------------------------------------------
    console.log("\n5. Running strict post-write verification on both generated GLBs...");
    const velVal = validateOutputGlb({
      id: "velkhana",
      outPath: velOutPath,
      rawSrc: velSrc,
      expectedRootRot: velRootRot,
      keyBones: VELKHANA_KEY_BONES,
      expectedMeshNames: ["velkhana_eye", "velkhana_body", "velkhana_ice", "velkhana_crest"],
      verifyIKWingTest: false,
    });
    const redVal = validateOutputGlb({
      id: "red_dragon",
      outPath: redOutPath,
      rawSrc: redSrc,
      expectedRootRot: redRootRot,
      keyBones: RED_DRAGON_KEY_BONES,
      expectedMeshNames: ["red_dragon_body", "red_dragon_eyes"],
      verifyIKWingTest: true,
    });

    // Pillow embedded image decode verification
    const pyVer = spawnSync("python", [PY_TEX_HELPER], {
      input: JSON.stringify({
        action: "verify",
        files: [
          { id: "velkhana", path: velOutPath },
          { id: "red_dragon", path: redOutPath },
        ],
      }),
      encoding: "utf8",
      maxBuffer: 16 * 1024 * 1024,
    });
    if (pyVer.status !== 0) {
      throw new Error(`Pillow image verification failed:\n${pyVer.stderr || pyVer.stdout}`);
    }
    const imgReports = JSON.parse(pyVer.stdout);
    const velBodyImg = imgReports.velkhana.find((im) => im.name === "vel_body_bc");
    if (!velBodyImg || !velBodyImg.hasAlpha || velBodyImg.alphaMin !== 0 || velBodyImg.alphaMax !== 255) {
      throw new Error(`Velkhana body texture failed intact RGBA alpha check: ${JSON.stringify(velBodyImg)}`);
    }

    const combinedBytes = velVal.bytes + redVal.bytes;
    console.log(
      `   [OK] velkhana.glb   : ${(velVal.bytes / 1e6).toFixed(2)} MB | ${velVal.verts}v ${velVal.tris}t | ${velVal.meshes} meshes | ${velVal.joints} joints | size=${JSON.stringify(velVal.uprightBounds.size)} | headZ=${velVal.headPos[2]} tailZ=${velVal.tailEndPos[2]} | LTipX=${velVal.leftTipPos[0]} RTipX=${velVal.rightTipPos[0]} | maxBindErr=${velVal.maxJointWorldDiff.toExponential(2)} | maxWgtErr=${velVal.maxWeightSumErr.toExponential(2)}`
    );
    console.log(
      `   [OK] red_dragon.glb : ${(redVal.bytes / 1e6).toFixed(2)} MB | ${redVal.verts}v ${redVal.tris}t | ${redVal.meshes} meshes | ${redVal.joints} joints | size=${JSON.stringify(redVal.uprightBounds.size)} | headZ=${redVal.headPos[2]} tailZ=${redVal.tailEndPos[2]} | LTipX=${redVal.leftTipPos[0]} RTipX=${redVal.rightTipPos[0]} | maxBindErr=${redVal.maxJointWorldDiff.toExponential(2)} | maxWgtErr=${redVal.maxWeightSumErr.toExponential(2)}`
    );
    console.log(
      `   [OK] Red Dragon IK Wingbeat Test (+30 deg X on upperWing.L_084): jointGap=${redVal.ikWingTest.jointGap}, wingHandMoved=${redVal.ikWingTest.wingHandMoved}, fingerTips=${JSON.stringify(redVal.ikWingTest.fingerTipDisplacements)}`
    );
    console.log(
      `   [OK] Pillow verified ${imgReports.velkhana.length} Velkhana images (body RGBA alpha=[${velBodyImg.alphaMin},${velBodyImg.alphaMax}], opaque=${velBodyImg.opaquePct}%) & ${imgReports.red_dragon.length} Red Dragon images!`
    );
    console.log(
      `   [OK] Combined output size: ${(combinedBytes / 1e6).toFixed(2)} MB (${(combinedBytes / 1024 / 1024).toFixed(2)} MiB)`
    );

    if (combinedBytes > 11_000_000) {
      throw new Error(`Combined size ${(combinedBytes / 1e6).toFixed(2)} MB exceeds 11.00 MB budget!`);
    }

    // -----------------------------------------------------------------------
    // 6. Write models/dragons/manifest.json
    // -----------------------------------------------------------------------
    const manifest = {
      version: 1,
      generatedAt: new Date().toISOString(),
      coordinateSystem: {
        up: "+Y",
        forward: "+Z",
        anatomicalLeft: "+X",
        anatomicalRight: "-X",
      },
      totalBytes: combinedBytes,
      dragons: {
        velkhana: {
          file: "velkhana.glb",
          source: "monster_hunter_world_iceborne_-_velkhana.glb",
          bytes: velVal.bytes,
          tris: velVal.tris,
          verts: velVal.verts,
          meshes: velVal.meshes,
          meshNames: ["velkhana_eye", "velkhana_body", "velkhana_ice", "velkhana_crest"],
          joints: velVal.joints,
          uprightBounds: velVal.uprightBounds,
          wingspan: velVal.wingspan,
          length: velVal.length,
          height: velVal.height,
          rootY: velVal.rootY,
          keyBones: VELKHANA_KEY_BONES,
          verifiedIKMaxErr: Number(velVal.maxJointWorldDiff.toExponential(3)),
        },
        red_dragon: {
          file: "red_dragon.glb",
          source: "red_dragon.glb",
          bytes: redVal.bytes,
          tris: redVal.tris,
          verts: redVal.verts,
          meshes: redVal.meshes,
          meshNames: ["red_dragon_body", "red_dragon_eyes"],
          joints: redVal.joints,
          uprightBounds: redVal.uprightBounds,
          wingspan: redVal.wingspan,
          length: redVal.length,
          height: redVal.height,
          rootY: redVal.rootY,
          keyBones: RED_DRAGON_KEY_BONES,
          verifiedIKMaxErr: Number(redVal.maxJointWorldDiff.toExponential(3)),
        },
      },
    };

    const manifestPath = path.join(OUT_DIR, "manifest.json");
    fs.writeFileSync(manifestPath, JSON.stringify(manifest, null, 2) + "\n", "utf8");
    console.log(`\nDone in ${((Date.now() - t0) / 1000).toFixed(2)}s! Manifest written to ${manifestPath}`);
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
}

main();
