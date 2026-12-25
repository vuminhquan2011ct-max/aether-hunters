// Offline only: node scripts/prepare_forest_trees.mjs (meshoptimizer 1.1.1, sharp 0.35.5).
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';
import { MeshoptSimplifier as opt } from 'meshoptimizer';
import { loadSourceGlb, extractNodePrimitiveWorld, mergePrimitives,
  normalizeTreeMeshes, writeCleanGlb } from './extract_trees.mjs';

await opt.ready;

// Each leaf of the wild tree is an isolated triangle fan. Preserve complete
// leaves rather than letting the trunk simplifier collapse all the foliage.
function thinLeaves({ pos, indices }) {
  const kept = [];
  let leaf = 0;
  for (let start = 0, end; start < indices.length; start = end) {
    const first = indices[start];
    let last = first;
    end = start;
    do {
      last = Math.max(last, indices[end], indices[end + 1], indices[end + 2]);
      end += 3;
    } while (end < indices.length && indices[end] <= last);
    if (leaf++ % 22) continue;
    for (let k = 0; k < 3; k++) {
      let center = 0;
      for (let i = first; i <= last; i++) center += pos[i * 3 + k];
      center /= last - first + 1;
      for (let i = first; i <= last; i++) {
        const j = i * 3 + k;
        pos[j] = center + (pos[j] - center) * 3.8;
      }
    }
    for (let i = start; i < end; i++) kept.push(indices[i]);
  }
  return new Uint32Array(kept);
}

function compact(geom, indices) {
  const [remap, size] = opt.compactMesh(indices);
  for (const [key, stride] of [['pos',3], ['norm',3], ['uv',2]]) {
    const out = new Float32Array(size * stride);
    remap.forEach((to, from) => {
      if (to >= size) return;
      for (let k = 0; k < stride; k++) out[to * stride + k] = geom[key][from * stride + k];
    });
    geom[key] = out;
  }
  geom.indices = indices;
}

async function build(id, file, root, barkBudget) {
  const src = loadSourceGlb(file);
  const { gltf, bin } = src;
  const groups = gltf.materials.map(() => []);
  function visit(i) {
    if (id === 'banyan' && i >= 8010) return; // unused leaf templates
    const node = gltf.nodes[i];
    if (node.mesh != null) {
      const primitives = gltf.meshes[node.mesh].primitives;
      extractNodePrimitiveWorld(src, i).forEach((part, j) => groups[primitives[j].material].push(part));
    }
    node.children?.forEach(visit);
  }
  visit(root);
  const meshes = groups.map((parts, i) => ({
    name: i ? 'leaves' + i : 'bark', kind: i ? 'leaves' : 'bark',
    materialIndex: i, geom: mergePrimitives(parts)
  }));
  const bounds = normalizeTreeMeshes(meshes);
  const materials = [], textures = new Map();
  for (const { name, geom, materialIndex: i } of meshes) {
    if (!i && geom.indices.length > barkBudget * 3) {
      const [indices] = opt.simplifyWithAttributes(geom.indices, geom.pos, 3, geom.uv, 2,
        [0.002, 0.002], null, barkBudget * 3, 0.1, ['Permissive','Prune']);
      compact(geom, indices);
    } else if (i && id === 'wild') {
      compact(geom, thinLeaves(geom));
    }
    const mat = gltf.materials[i];
    const image = gltf.textures[mat.pbrMetallicRoughness.baseColorTexture.index].source;
    const view = gltf.bufferViews[gltf.images[image].bufferView];
    const start = view.byteOffset || 0;
    const size = id === 'banyan' && i ? 512 : 1024;
    const resized = sharp(bin.subarray(start, start + view.byteLength))
      .resize(size, size, { fit: 'inside', withoutEnlargement: true });
    const bytes = await (i ? resized.png({ palette:true, effort:5 }) : resized.jpeg({ quality:85 })).toBuffer();
    textures.set(name, { bytes, mimeType: i ? 'image/png' : 'image/jpeg' });
    materials.push({ name, baseColorTex:name, alphaMode:i ? 'MASK' : 'OPAQUE',
      alphaCutoff:0.36, doubleSided:true, roughnessFactor:0.94 });
  }
  const out = new URL('../models/trees/forest_' + id + '.glb', import.meta.url);
  writeCleanGlb(fileURLToPath(out), 'forest_' + id, meshes, materials, textures);
  console.log(id, bounds, meshes.map(m => m.geom.indices.length / 3));
}

await build('oak', 'oak_trees.glb', 171, 2600);
await build('tree', 'tree.glb', 0, 3200);
await build('ancient', 'ancient_tree.glb', 0, 5600);
await build('banyan', 'big_banyan_tree_3d_model_free.glb', 0, 7500);
await build('wild', 'more_realistic_trees_free.glb', 18, 5600);
