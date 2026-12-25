// Offline only: node scripts/prepare_forest_grass.mjs (sharp, meshoptimizer).
// The meadow pack already covers grass.glb and simple_grass_chunks.glb.
import fs from 'node:fs';
import assert from 'node:assert/strict';
import sharp from 'sharp';
import { MeshoptSimplifier } from 'meshoptimizer';
import { BufferGeometry, Float32BufferAttribute } from '../src/vendor/three/build/three.module.min.js';

const models = new URL('../models/', import.meta.url);
const pack = {
  asset: { version: '2.0', extras: { sources: [] } },
  scene: 0, scenes: [{ nodes: [] }], nodes: [], meshes: [], materials: [],
  textures: [], images: [], accessors: [], bufferViews: [], buffers: [{ byteLength: 0 }]
};
const chunks = [];
const widths = { SCALAR: 1, VEC2: 2, VEC3: 3 };

function open(file) {
  const bytes = fs.readFileSync(new URL(file, models));
  const end = 20 + bytes.readUInt32LE(12);
  const doc = JSON.parse(bytes.toString('utf8', 20, end));
  pack.asset.extras.sources.push({ file, ...doc.asset.extras });
  function view(id) {
    const v = doc.bufferViews[id], start = end + 8 + (v.byteOffset || 0);
    return bytes.subarray(start, start + v.byteLength);
  }
  function read(id) {
    const a = doc.accessors[id], data = view(a.bufferView);
    const type = a.componentType === 5125 ? Uint32Array : Float32Array;
    assert.ok([5125, 5126].includes(a.componentType));
    assert.ok(!doc.bufferViews[a.bufferView].byteStride ||
      doc.bufferViews[a.bufferView].byteStride === widths[a.type] * 4);
    return new type(data.buffer, data.byteOffset + (a.byteOffset || 0), a.count * widths[a.type]);
  }
  return { file, doc, read, diffuse: view(doc.images[0].bufferView) };
}

function append(data) {
  const buffer = pack.buffers[0];
  const view = { buffer: 0, byteOffset: buffer.byteLength, byteLength: data.length };
  const pad = Buffer.alloc((4 - data.length % 4) % 4);
  chunks.push(data, pad);
  buffer.byteLength += data.length + pad.length;
  return pack.bufferViews.push(view) - 1;
}

function attribute(values, type) {
  const indices = type === 'SCALAR';
  const data = indices ? Uint16Array.from(values) : Float32Array.from(values);
  const a = { type, count: data.length / widths[type], componentType: indices ? 5123 : 5126,
    bufferView: append(Buffer.from(data.buffer)) };
  if (type === 'VEC3') {
    const axes = [0, 1, 2].map(k => data.filter((_, i) => i % 3 === k));
    a.min = axes.map(axis => Math.min(...axis));
    a.max = axes.map(axis => Math.max(...axis));
  }
  return pack.accessors.push(a) - 1;
}

// The scan stores both windings in arbitrary order. Keep one, then walk
// neighbouring triangles to give each rock a consistent surface orientation.
function orientScan(faces) {
  const seen = new Set(), triangles = [], links = new Map();
  for (let i = 0; i < faces.length; i += 3) {
    const tri = faces.slice(i, i + 3);
    const key = [...tri].sort((a, b) => a - b).join(',');
    if (seen.has(key)) continue;
    seen.add(key);
    triangles.push(tri);
  }
  const visited = new Set();
  const edgeKey = (a, b) => Math.min(a, b) * 65536 + Math.max(a, b);
  for (const tri of triangles) {
    tri.forEach((a, i) => {
      const key = edgeKey(a, tri[(i + 1) % 3]);
      if (!links.has(key)) links.set(key, []);
      links.get(key).push(tri);
    });
  }
  for (const tri of triangles) {
    if (visited.has(tri)) continue;
    const queue = [tri];
    visited.add(tri);
    while (queue.length) {
      const face = queue.pop();
      face.forEach((a, i) => {
        const b = face[(i + 1) % 3];
        for (const other of links.get(edgeKey(a, b))) {
          if (visited.has(other)) continue;
          if (other[(other.indexOf(a) + 1) % 3] === b) other.reverse();
          visited.add(other);
          queue.push(other);
        }
      });
    }
  }
  return Uint32Array.from(triangles.flat());
}

async function extract(input, name) {
  const grass = name === 'blades';
  const xyz = [], normals = [], tex = [], faces = [], vertices = new Map();
  for (const mesh of input.doc.meshes) {
    const p = mesh.primitives[0];
    if (p.material !== 0) continue; // Omit the scan's surrounding grass display planes.
    const positions = input.read(p.attributes.POSITION), uv = input.read(p.attributes.TEXCOORD_0);
    const indices = input.read(p.indices);
    // Each leaf is six consecutive triangles. Retain whole blades rooted near
    // the centre rather than decimating the entire display patch into scraps.
    const step = grass ? 18 : 3;
    for (let i = 0; i < indices.length; i += step) {
      const base = indices[i] * 3;
      if (grass && Math.hypot(positions[base], positions[base + 1]) > 1.5) continue;
      for (let j = i; j < i + step; j++) {
        const a = indices[j] * 3, b = indices[j] * 2;
        const x = positions[a], y = positions[a + 1], z = positions[a + 2];
        const u = uv[b], v = uv[b + 1];
        // Weld the scan's split primitives without merging distinct UV islands.
        const key = [x, y, z, u, v].join(',');
        if (!vertices.has(key)) {
          const scale = grass ? 0.04 : 0.052;
          vertices.set(key, vertices.size);
          xyz.push(x * scale, z * scale, -y * scale);
          tex.push(u, v);
          if (grass) {
            const length = Math.hypot(x, 8, y);
            normals.push(x / length, 8 / length, -y / length);
          }
        }
        faces.push(vertices.get(key));
      }
    }
  }
  let indices;
  if (grass) indices = Uint32Array.from(faces);
  else {
    assert.ok(vertices.size < 65536);
    [indices] = MeshoptSimplifier.simplifyWithAttributes(orientScan(faces), Float32Array.from(xyz), 3,
      Float32Array.from(tex), 2, [0.8, 0.8], null, 900 * 3, 0.1, ['Prune']);
  }
  const [remap, count] = MeshoptSimplifier.compactMesh(indices);
  assert.ok(count > 0 && count <= 65535);
  const compact = (source, width) => {
    const data = new Float32Array(count * width);
    remap.forEach((dest, i) => {
      if (dest < count) data.set(source.slice(i * width, (i + 1) * width), dest * width);
    });
    return data;
  };
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new Float32BufferAttribute(compact(xyz, 3), 3));
  geometry.setIndex(Array.from(indices));
  if (!grass) geometry.computeVertexNormals();
  const attributes = {
    POSITION: attribute(geometry.attributes.position.array, 'VEC3'),
    NORMAL: attribute(grass ? compact(normals, 3) : geometry.attributes.normal.array, 'VEC3'),
    TEXCOORD_0: attribute(compact(tex, 2), 'VEC2')
  };
  const texture = grass ? input.diffuse : await sharp(input.diffuse).jpeg({ quality: 86 }).toBuffer();
  const id = pack.meshes.length;
  pack.images.push({ mimeType: grass ? 'image/png' : 'image/jpeg', bufferView: append(texture) });
  pack.textures.push({ source: id });
  pack.materials.push({ name, doubleSided: true, ...(grass && { alphaMode: 'MASK', alphaCutoff: 0.32 }),
    pbrMetallicRoughness: { baseColorTexture: { index: id }, metallicFactor: 0, roughnessFactor: 1 } });
  pack.meshes.push({ name, primitives: [{ attributes, material: id, indices: attribute(indices, 'SCALAR') }] });
  pack.nodes.push({ name, mesh: id, extras: { source: input.file } });
  pack.scenes[0].nodes.push(id);
  console.log(name, indices.length / 3, 'triangles', pack.accessors[attributes.POSITION]);
}

await MeshoptSimplifier.ready;
await extract(open('realistics_grass_06.glb'), 'blades');
await extract(open('stones_and_grass.glb'), 'stones');
const json = Buffer.from(JSON.stringify(pack)), bin = Buffer.concat(chunks);
const padded = Buffer.alloc(Math.ceil(json.length / 4) * 4, 32);
json.copy(padded);
const header = Buffer.from(new Uint32Array([0x46546c67, 2, 28 + padded.length + bin.length, padded.length, 0x4e4f534a]).buffer);
const binary = Buffer.from(new Uint32Array([bin.length, 0x004e4942]).buffer);
fs.writeFileSync(new URL('grass/forest.glb', models), Buffer.concat([header, padded, binary, bin]));
