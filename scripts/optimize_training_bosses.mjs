// Run with node scripts/optimize_training_bosses.mjs after placing the five source GLBs in models/.
// Keeps original credits, materials, skinning and alpha channels. No runtime decoder required.
import fs from 'node:fs';
import assert from 'node:assert/strict';
import sharp from 'sharp';
import { MeshoptSimplifier as meshopt } from 'meshoptimizer';

const models = new URL('../models/', import.meta.url);
const bosses = [
  'xeno_raven', 'lowpoly_boss_monster_guy', 'blindfolded_android_swordswoman_-_image_to_stl',
  'dark_fantasy_demon_queen', 'dark_sun_gwyndolin',
];

// The two high-poly statues were exported as nine chunks of one textured surface.
// Simplify them together so that adjacent chunks keep matching borders.
function simplifyStatue(g, views) {
  const primitives = g.meshes.map(m => m.primitives[0]);
  const read = index => {
    const a = g.accessors[index];
    const buf = views[a.bufferView];
    const ArrayType = a.componentType === 5126 ? Float32Array : Uint32Array;
    const width = { SCALAR: 1, VEC3: 3, VEC2: 2 }[a.type];
    assert.ok([5125, 5126].includes(a.componentType) && width);
    return new ArrayType(buf.buffer, buf.byteOffset + (a.byteOffset || 0), a.count * width);
  };
  const vertexCount = primitives.reduce((n, p) => n + g.accessors[p.attributes.POSITION].count, 0);
  const positions = new Float32Array(vertexCount * 3);
  const attributes = new Float32Array(vertexCount * 5);
  const indices = new Uint32Array(primitives.reduce((n, p) => n + g.accessors[p.indices].count, 0));
  let base = 0, offset = 0;
  for (const p of primitives) {
    assert.equal(p.material, 0);
    const a = p.attributes, pos = read(a.POSITION), normal = read(a.NORMAL), uv = read(a.TEXCOORD_0);
    for (const key of ['TEXCOORD_1', 'TEXCOORD_2', 'TEXCOORD_3']) {
      if (a[key] != null) assert.deepEqual(read(a[key]), uv);
    }
    positions.set(pos, base * 3);
    for (let i = 0; i < pos.length / 3; i++) {
      attributes.set(normal.subarray(i * 3, i * 3 + 3), (base + i) * 5);
      attributes.set(uv.subarray(i * 2, i * 2 + 2), (base + i) * 5 + 3);
    }
    for (const index of read(p.indices)) indices[offset++] = base + index;
    base += pos.length / 3;
  }
  const [reduced] = meshopt.simplifyWithAttributes(indices, positions, 3, attributes, 5,
    [0.08, 0.08, 0.08, 1, 1], null, 64000 * 3, 0.01, ['Permissive']);
  const [remap, count] = meshopt.compactMesh(reduced);
  const pos = new Float32Array(count * 3), nor = new Float32Array(count * 3), uv = new Float32Array(count * 2);
  const min = [Infinity, Infinity, Infinity], max = [-Infinity, -Infinity, -Infinity];
  for (let i = 0; i < remap.length; i++) {
    const j = remap[i];
    if (j >= count) continue;
    for (let k = 0; k < 3; k++) {
      const value = positions[i * 3 + k];
      min[k] = Math.min(min[k], value);
      max[k] = Math.max(max[k], value);
      pos[j * 3 + k] = value;
      nor[j * 3 + k] = attributes[i * 5 + k];
    }
    uv.set(attributes.subarray(i * 5 + 3, i * 5 + 5), j * 2);
  }
  const idx = count < 65536 ? new Uint16Array(reduced) : reduced;
  g.accessors = [
    { bufferView: 0, componentType: 5126, type: 'VEC3', count, min, max },
    { bufferView: 1, componentType: 5126, type: 'VEC3', count },
    { bufferView: 2, componentType: 5126, type: 'VEC2', count },
    { bufferView: 3, componentType: idx.BYTES_PER_ELEMENT === 2 ? 5123 : 5125, type: 'SCALAR', count: idx.length },
  ];
  g.meshes = [{ primitives: [{ attributes: { POSITION: 0, NORMAL: 1, TEXCOORD_0: 2 }, indices: 3, material: 0 }] }];
  g.nodes[3].children = [4];
  g.nodes.length = 5;
  const mat = g.materials[0];
  if (mat.normalTexture) delete mat.normalTexture.texCoord;
  if (mat.pbrMetallicRoughness.metallicRoughnessTexture) delete mat.pbrMetallicRoughness.metallicRoughnessTexture.texCoord;
  const images = g.images.map(i => views[i.bufferView]);
  g.images.forEach((image, i) => { image.bufferView = 4 + i; });
  return [pos, nor, uv, idx].map(a => Buffer.from(a.buffer)).concat(images);
}

function encode(g, views) {
  const parts = [];
  let size = 0;
  g.bufferViews = views.map(data => {
    const item = { buffer: 0, byteOffset: size, byteLength: data.length };
    const padding = (4 - data.length % 4) % 4;
    parts.push(data, Buffer.alloc(padding));
    size += data.length + padding;
    return item;
  });
  g.buffers = [{ byteLength: size }];
  const json = Buffer.from(JSON.stringify(g));
  const len = json.length + (4 - json.length % 4) % 4;
  const header = Buffer.from(new Uint32Array([0x46546c67, 2, 28 + len + size, len, 0x4e4f534a]).buffer);
  const bin = Buffer.from(new Uint32Array([size, 0x004e4942]).buffer);
  return Buffer.concat([header, json, Buffer.alloc(len - json.length, 32), bin, ...parts]);
}

await meshopt.ready;
for (const id of bosses) {
  const input = fs.readFileSync(new URL(id + '.glb', models));
  const end = 20 + input.readUInt32LE(12);
  const g = JSON.parse(input.toString('utf8', 20, end));
  const bin = input.subarray(end + 8);
  let views = g.bufferViews.map(({ byteOffset = 0, byteLength }) => bin.subarray(byteOffset, byteOffset + byteLength));
  const statue = id.startsWith('blindfolded') || id === 'dark_fantasy_demon_queen';
  if (statue) views = simplifyStatue(g, views);
  if (id === 'dark_sun_gwyndolin') {
    // The face and part of the snakes share seam vertices with the body at exactly 199:1.
    // Repair the exported positions before skinning and computing the combat bounds.
    const part = g.meshes.find(m => g.materials[m.primitives[0].material].name === 'Head_and_Snakes.001');
    const a = g.accessors[part.primitives[0].attributes.POSITION];
    assert.ok(a.max[1] > 470 && a.max[1] < 472 && a.componentType === 5126);
    const view = views[a.bufferView];
    const pos = new Float32Array(view.buffer, view.byteOffset + (a.byteOffset || 0), a.count * 3);
    for (let i = 0; i < pos.length; i++) pos[i] /= 199;
    a.min = a.min.map(v => Math.fround(v / 199));
    a.max = a.max.map(v => Math.fround(v / 199));
  }
  for (const image of g.images) {
    const source = sharp(views[image.bufferView]);
    const meta = await source.metadata();
    if (Math.max(meta.width, meta.height) <= 512) continue;
    const size = statue && image === g.images[0] ? 2048 : 1024;
    source.resize(size, size, { fit: 'inside', withoutEnlargement: true });
    const output = meta.hasAlpha ? source.png() : source.jpeg({ quality: 88, chromaSubsampling: '4:4:4' });
    views[image.bufferView] = await output.toBuffer();
    image.mimeType = meta.hasAlpha ? 'image/png' : 'image/jpeg';
  }
  const file = encode(g, views);
  fs.writeFileSync(new URL('bosses/' + id + '.glb', models), file);
  console.log(id, input.length, '->', file.length, 'bytes');
}
