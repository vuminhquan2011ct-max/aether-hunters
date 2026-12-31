// Merge index lists before the VRM plugin builds skinned meshes, outlines
// and skeletons. Only the built-in Kaito model opts in. Its hair and clothes
// reuse the same vertex data across many small, opaque material batches.
export function avatarBatches(parser) {
  const buffers = new Map();
  const json = parser.json;
  return {
    name: 'AetherAvatarBatches',
    loadBufferView(index) {
      if (buffers.has(index)) return Promise.resolve(buffers.get(index));
      return null;
    },
    async beforeRoot() {
      for (const mesh of json.meshes) {
        const groups = new Map();
        for (const part of mesh.primitives) {
          if (part.mode !== 4 || part.targets || part.extensions ||
              part.indices == null || json.materials[part.material]?.alphaMode === 'BLEND') continue;
          const key = JSON.stringify([part.material, part.attributes]);
          if (!groups.has(key)) groups.set(key, []);
          groups.get(key).push(part);
        }
        const merged = new Set();
        for (const parts of groups.values()) {
          if (parts.length < 2) continue;
          const indices = await Promise.all(parts.map(p => parser.getDependency('accessor', p.indices)));
          const array = new Uint32Array(indices.reduce((n, a) => n + a.count, 0));
          let offset = 0;
          for (const a of indices) {
            array.set(a.array, offset);
            offset += a.count;
          }
          const bufferView = json.bufferViews.length;
          buffers.set(bufferView, array.buffer);
          json.bufferViews.push({buffer: 0, byteLength: array.byteLength});
          parts[0].indices = json.accessors.length;
          json.accessors.push({bufferView, componentType: 5125, type: 'SCALAR', count: array.length});
          for (let i = 1; i < parts.length; i++) merged.add(parts[i]);
        }
        if (merged.size) mesh.primitives = mesh.primitives.filter(p => !merged.has(p));
      }
    },
  };
}
