// Offline: node scripts/prepare_meadow_hills.mjs (requires sharp).
import assert from 'node:assert/strict';
import { mkdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';
import { Box3, MathUtils, PlaneGeometry, Vector3 } from '../src/vendor/three/build/three.module.min.js';
import { loadSourceGlb, extractNodePrimitiveWorld, mergePrimitives, writeCleanGlb } from './extract_trees.mjs';

// Rasterize the original irregular triangles onto a regular grid shared by
// rendering and ground queries. Rows go from -Z to +Z, matching PlaneGeometry.
function druidGrid(src) {
  const segments = 160;
  const side = segments + 1;
  const heights = new Float32Array(side * side).fill(NaN);
  const { pos, indices } = mergePrimitives([2, 3].flatMap(i => extractNodePrimitiveWorld(src, i)));
  for (let i = 0; i < pos.length; i += 3) {
    pos[i] *= segments / 8000;
    pos[i + 1] = (pos[i + 1] - 970) / 2607;
    pos[i + 2] = (pos[i + 2] + 8000) * segments / 8000;
  }
  for (let i = 0; i < indices.length; i += 3) {
    const a = indices[i] * 3, b = indices[i + 1] * 3, c = indices[i + 2] * 3;
    const ax = pos[a], bx = pos[b], cx = pos[c];
    const az = pos[a + 2], bz = pos[b + 2], cz = pos[c + 2];
    const det = (bx - ax) * (cz - az) - (bz - az) * (cx - ax);
    if (Math.abs(det) < 1e-10) continue;
    const x0 = Math.ceil(Math.min(ax, bx, cx)), x1 = Math.floor(Math.max(ax, bx, cx));
    const z0 = Math.ceil(Math.min(az, bz, cz)), z1 = Math.floor(Math.max(az, bz, cz));
    for (let z = z0; z <= z1; z++) {
      for (let x = x0; x <= x1; x++) {
        const u = ((x - ax) * (cz - az) - (z - az) * (cx - ax)) / det;
        const v = ((z - az) * (bx - ax) - (x - ax) * (bz - az)) / det;
        if (u < -1e-6 || v < -1e-6 || u + v > 1.000001) continue;
        heights[z * side + x] = (1 - u - v) * pos[a + 1] + u * pos[b + 1] + v * pos[c + 1];
      }
    }
  }
  assert(heights.every(Number.isFinite), 'Druid Hills does not cover the entire grid');
  const plane = new PlaneGeometry(1, 1, segments, segments).rotateX(-Math.PI / 2);
  const { position, normal, uv } = plane.attributes;
  for (let i = 0; i < heights.length; i++) {
    const edge = .5 - Math.hypot(position.getX(i), position.getZ(i));
    position.setY(i, MathUtils.lerp(-.15, heights[i], MathUtils.smoothstep(edge, 0, .155)));
  }
  plane.computeVertexNormals();
  return { pos: position.array, norm: normal.array, uv: uv.array, indices: plane.index.array };
}

function removePaper(geom) {
  // The scroll is a triangle soup. Compact complete triangles, including
  // their original corner normals and UV seams, in source order.
  assert(geom.indices.every((index, i) => index === i));
  let count = 0;
  for (let i = 0; i < geom.indices.length; i += 3) {
    const y = i * 3 + 1;
    if (Math.max(geom.pos[y], geom.pos[y + 3], geom.pos[y + 6]) < .18) continue;
    geom.pos.copyWithin(count * 3, i * 3, i * 3 + 9);
    geom.norm.copyWithin(count * 3, i * 3, i * 3 + 9);
    geom.uv.copyWithin(count * 2, i * 2, i * 2 + 6);
    count += 3;
  }
  return {
    pos: geom.pos.subarray(0, count * 3), norm: geom.norm.subarray(0, count * 3),
    uv: geom.uv.subarray(0, count * 2), indices: geom.indices.subarray(0, count)
  };
}

function summit(src, node, scroll) {
  const [part] = extractNodePrimitiveWorld(src, node);
  const geom = scroll ? removePaper(part) : part;
  const { pos, norm } = geom;
  const bounds = new Box3().setFromArray(pos);
  const center = bounds.getCenter(new Vector3());
  const height = bounds.max.y - bounds.min.y;
  for (let i = 0; i < pos.length; i += 3) {
    const x = (pos[i] - center.x) / height;
    const z = (pos[i + 2] - center.z) / height;
    pos[i] = scroll ? z : x;
    pos[i + 1] = (pos[i + 1] - bounds.min.y) / height;
    pos[i + 2] = scroll ? -x : z;
    if (scroll) [norm[i], norm[i + 2]] = [norm[i + 2], -norm[i]]; // +90° around Y
  }
  return geom;
}

async function albedo({ gltf, bin }, node, meadow) {
  const { material } = gltf.meshes[gltf.nodes[node].mesh].primitives[0];
  const tex = gltf.materials[material].pbrMetallicRoughness.baseColorTexture.index;
  const view = gltf.bufferViews[gltf.images[gltf.textures[tex].source].bufferView];
  const start = view.byteOffset || 0;
  let image = sharp(bin.subarray(start, start + view.byteLength)).resize(2048, 2048, { fit: 'inside' });
  if (meadow) {
    const { data, info } = await image.removeAlpha().raw().toBuffer({ resolveWithObject: true });
    // Grass has much less blue than the rock. Vary the hue by brightness
    // so the lit blades stay warm rather than tinting the entire hillside.
    for (let i = 0; i < data.length; i += 3) {
      const r = data[i], g = data[i + 1], b = data[i + 2];
      const grass = MathUtils.smoothstep(g - b, 24, 57);
      const light = MathUtils.smoothstep(r, 125, 208);
      data[i] = Math.max(0, Math.round(r - grass * (13 - light * 19) - (1-grass)*10));
      data[i + 1] = Math.min(255, Math.round(g + grass * (36 - light * 9)));
      data[i + 2] = Math.min(255, Math.round(b + grass * (42 - light * 16) + (1-grass)*13));
    }
    image = sharp(data, { raw: info });
  }
  return { bytes: await image.jpeg({ quality: 78 }).toBuffer(), mimeType: 'image/jpeg' };
}

const meshes = [], materials = [], textures = new Map();
for (const [name, file, node] of [
  ['DruidHills', 'druid_hills.glb', 2],
  ['CloudyMountain', 'cloudy_mountain.glb', 4],
  ['RiverScroll', 'mountain_and_river_scroll.glb', 19]
]) {
  const src = loadSourceGlb(file);
  const meadow = name === 'DruidHills';
  const geom = meadow ? druidGrid(src) : summit(src, node, name === 'RiverScroll');
  meshes.push({ name, geom, materialIndex: materials.length });
  materials.push({ name, baseColorTex: name, roughnessFactor: .92 });
  textures.set(name, await albedo(src, node, meadow));
  console.log(name, geom.indices.length / 3, 'triangles', new Box3().setFromArray(geom.pos));
}
const folder = new URL('../models/hills/', import.meta.url);
mkdirSync(folder, { recursive: true });
console.log('Bytes:', writeCleanGlb(fileURLToPath(new URL('meadow.glb', folder)),
  'MeadowHills', meshes, materials, textures));
