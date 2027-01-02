import { grassSurface } from './grass_surface.js';

// Order matches the two rows baked by scripts/bake_forest_lod.mjs.
// File stem, mature height, trunk radius / height, root burial, half crown width.
const SPECIES = [
  ['forest_oak',     17, 0.048, 0.018, 0.46],
  ['forest_wild',    14, 0.057, 0.025, 0.48],
  ['forest_tree',    18, 0.014, 0.019, 0.31],
  ['forest_banyan',  24, 0.094, 0.038, 0.61],
  ['forest_ancient', 20, 0.090, 0.075, 0.81],
  ['pine_tree',      23, 0.025, 0.020, 0.38],
];
const speciesIndex = new Map(SPECIES.map(([name], i) => [name, i]));

// Crop the empty sides of each atlas tile to limit overdraw in dense stands.
// Dome-biased upward normals let crossed tree cards light smoothly under MeshLambertMaterial
// across day, dusk, and night without dark X-intersection seams or glowing night silhouettes.
function distantCrown(THREE, index) {
  const w = SPECIES[index][4];
  const pos = [], norm = [], uv = [], indices = [];
  for (let side = 0; side < 2; side++) {
    const start = pos.length / 3;
    for (const v of [0, 1]) {
      for (const x of [-w, w]) {
        const y = v * 1.05 - 0.025;
        const px = side ? 0 : x;
        const pz = side ? -x : 0;
        pos.push(px, y, pz);
        const nx = (px / (w || 1)) * (v ? 0.28 : 0.42);
        const ny = v ? 0.92 : 0.78;
        const nz = (pz / (w || 1)) * (v ? 0.28 : 0.42);
        const nl = Math.hypot(nx, ny, nz) || 1;
        norm.push(nx / nl, ny / nl, nz / nl);
        uv.push((index % 3 + 0.5 + x / 2.1) / 3, (1 - Math.floor(index / 3) + v) / 2);
      }
    }
    indices.push(start, start+1, start+2, start+2, start+1, start+3);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(norm, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geo.setIndex(indices);
  return geo;
}

export function createForestVegetation({
  THREE, realmGroup, terrainGeo, outerTerrainGeo, heroCliffPines, isTreeSpotClear, isTrail,
  GLTFLoader, grassModels, makeGrassMaterial, randomSource, radius, meadowHills, treeLayout,
}) {
  const root = new THREE.Group();
  root.name = treeLayout?.name ?? (meadowHills ? 'HillsideVegetation' : 'PrimevalVegetation');
  (treeLayout?.parent ?? realmGroup).add(root);
  const species = SPECIES.map(() => ({ trees: [], detail: [], far: null }));
  const kinds = treeLayout ? [...new Set(treeLayout.trees.map(t => speciesIndex.get(t.species)))]
    : meadowHills ? [0, 2, 5] : SPECIES.map((_, i) => i);
  const range = treeLayout?.range ?? (meadowHills ? 980 : 535);
  const sunlitTrees = meadowHills || treeLayout?.sunlit;
  const cover = new Map();
  const tiles = new Map();
  const trunks = new Map();
  const owned = new Set();
  const modelRoot = typeof document !== 'undefined' && document.baseURI
    ? new URL('./models/', document.baseURI)
    : new URL('../../models/', import.meta.url);
  let started = false, disposed = false, dirty = true;
  let atlasRequested = false, canopyMaterial = null;
  let lastX = Infinity, lastZ = Infinity;
  const matrix = new THREE.Matrix4(), scale = new THREE.Vector3(), color = new THREE.Color();
  const up = new THREE.Vector3(0, 1, 0), slope = new THREE.Vector3();
  const tilt = new THREE.Quaternion(), rotation = new THREE.Quaternion();
  const uNight = { value: 0 };

  function setNight(night = 0) {
    if (Number.isFinite(night)) uNight.value = Math.max(0, Math.min(1, night));
  }

  // Follow the actual visible triangles, including the overlap of the two grids.
  function ground(x, z) {
    const outer = grassSurface(outerTerrainGeo, x, z);
    const y = Math.max(Math.abs(x), Math.abs(z)) < terrainGeo.parameters.width / 2
      ? Math.max(outer, grassSurface(terrainGeo, x, z)) : outer;
    return meadowHills ? meadowHills.heightAt(x, z, y) : y;
  }

  function plantHillside(plant, random) {
    // Loose families of oaks below the tree line; pines favour exposed ridges.
    // Keep the field between groups open instead of repeating the forest canopy.
    const copses = [[-28,28], [38,32], [-67,-30], [98,-43], [16,-120], [-80,74]];
    // Scatter pines in bands along the exposed foot of each ridge.
    meadowHills.addFoothillGroves(copses);
    for (let i = 0; i < 325; i++) {
      const angle = random() * Math.PI * 2;
      const r = 95 + Math.sqrt(random()) * (radius - 108);
      copses.push([Math.cos(angle) * r, Math.sin(angle) * r]);
    }
    for (const [cx, cz] of copses) {
      const count = 4 + Math.floor(random() * 10);
      const lean = random();
      for (let j = 0; j < count; j++) {
        const a = random() * Math.PI * 2;
        const dist = j ? 6 + random() * 23 : 0;
        const x = cx + Math.cos(a)*dist, z = cz + Math.sin(a)*dist;
        if (!isTreeSpotClear(x,z) || hasNeighbor(x,z,5.7)) continue;
        const y = ground(x,z);
        if (y < 0.55 || y > 86 || Math.hypot(ground(x+1,z)-y,ground(x,z+1)-y) > 0.65) continue;
        const kind = y > 32 || lean < 0.19 ? 5 : random() < 0.65 ? 0 : 2;
        const h = (kind === 5 ? 16 : 12) * (0.62 + random()*0.78);
        plant(kind, x, y, z, h, random() * Math.PI * 2);
      }
    }
  }

  function hasNeighbor(x, z, gap) {
    const gx = Math.floor(x/12), gz = Math.floor(z/12);
    for (let a = gx-1; a <= gx+1; a++) {
      for (let b = gz-1; b <= gz+1; b++) {
        if (trunks.get(a*256+b)?.some(t => (x-t.x)**2 + (z-t.z)**2 < (gap+t.r)**2)) return true;
      }
    }
    return false;
  }

  function plantTrees() {
    const random = randomSource(304917);
    function plant(kind, x, y, z, height, yaw, cliff = false) {
      const [, , thickness, sink] = SPECIES[kind];
      const width = height * (0.87 + random() * 0.34);
      const base = y - height * sink - 0.12;
      const transform = new THREE.Matrix4().makeRotationY(yaw)
        .scale(scale.set(width, height, width)).setPosition(x, base, z);
      const tint = new THREE.Color().setHSL(0.18 + random() * 0.15, 0.16 + random() * 0.25, 0.68 + random() * 0.29);
      if (sunlitTrees) tint.multiplyScalar(1.48);
      const tree = { kind, x, z, base, height, r: width * thickness, transform, tint };
      species[kind].trees.push(tree);
      if (cliff) return;
      const key = Math.floor(x / 12) * 256 + Math.floor(z / 12);
      if (!trunks.has(key)) trunks.set(key, []);
      trunks.get(key).push(tree);
    }
    // Islands supply their own ground heights and clearings, in realm-local coordinates.
    if (treeLayout) {
      for (const t of treeLayout.trees) plant(speciesIndex.get(t.species), t.x, t.y, t.z, t.height, t.yaw);
      return;
    }
    if (meadowHills) return plantHillside(plant, random);
    for (const [x,y,z,size,yaw] of heroCliffPines) plant(5, x, y, z, size * 11, yaw, true);

    // Frame the bridge with mature trees while leaving a clear view of the falls.
    for (const [kind,x,z,h] of [[3,-16,28,24],[0,11,29,17],[1,17,35,13],
        [2,-9,21,15],[4,24,39,19],[5,-22,38,24],[0,-11,34,11]]) {
      plant(kind, x, ground(x,z), z, h, random() * 6.28);
    }
    // A continuous density field breaks up the canopy into groves and clearings.
    // Minimum spacing depends on trunk girth, not the width of overlapping crowns.
    for (let i = 0; i < 33500; i++) {
      const angle = random() * Math.PI * 2;
      const r = Math.sqrt(random()) * (radius - 4);
      const x = Math.cos(angle) * r, z = Math.sin(angle) * r;
      const grove = Math.sin(x * 0.039 + z * 0.023) + Math.cos(z * 0.055 - x * 0.016)
        + 0.6 * Math.sin(z * 0.12 + x * 0.11);
      if (random() > 0.75 + grove * 0.27 || !isTreeSpotClear(x, z)) continue;
      const y = ground(x, z);
      if (y < 0.48) continue;
      const steep = Math.hypot(ground(x+1,z) - y, ground(x,z+1) - y);
      if (steep > 0.86) continue;
      const upland = y > 24 || grove < -0.8 || steep > 0.39;
      const roll = random();
      const kind = upland ? (roll < 0.68 ? 5 : roll < 0.88 ? 2 : 0)
        : roll < 0.33 ? 0 : roll < 0.48 ? 1 : roll < 0.7 ? 2 : roll < 0.78 ? 3 : roll < 0.83 ? 4 : 5;
      const young = kind < 3 && random() < 0.28;
      const h = SPECIES[kind][1] * (young ? 0.25 + random() * 0.31 : 0.76 + random() * 0.55);
      const gap = (young ? 2.5 : 4.3) + h * SPECIES[kind][2];
      if (!hasNeighbor(x,z,gap)) plant(kind, x, y, z, h, random() * Math.PI * 2);
    }
  }

  function collide(pos, rad) {
    const x = pos.x - realmGroup.position.x, z = pos.z - realmGroup.position.z;
    const gx = Math.floor(x/12), gz = Math.floor(z/12);
    let hit = false;
    for (let a = gx-1; a <= gx+1; a++) for (let b = gz-1; b <= gz+1; b++) {
      const cell = trunks.get(a*256+b);
      if (!cell) continue;
      for (const t of cell) {
        const group = species[t.kind];
        if (!group.far && !group.detail.length) continue;
        if (pos.y > realmGroup.position.y + t.base + t.height * 0.72) continue;
        const dx = pos.x - realmGroup.position.x - t.x, dz = pos.z - realmGroup.position.z - t.z;
        const d = Math.hypot(dx, dz), limit = rad + t.r;
        if (d >= limit) continue;
        pos.x += d ? dx * (limit - d) / d : limit;
        pos.z += d ? dz * (limit - d) / d : 0;
        hit = true;
      }
    }
    return hit;
  }

  function batch(name, geo, mat, capacity, shadows = false, receiveShadow = !mat.isMeshBasicMaterial) {
    const mesh = new THREE.InstancedMesh(geo, mat, capacity);
    mesh.name = name;
    mesh.count = 0;
    mesh.castShadow = shadows;
    mesh.receiveShadow = receiveShadow;
    mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    root.add(mesh);
    owned.add(mesh);
    dirty = true;
    return mesh;
  }

  function append(mesh, transform, tint) {
    if (!mesh || mesh.count >= mesh.instanceMatrix.count) return;
    mesh.setMatrixAt(mesh.count, transform);
    mesh.setColorAt(mesh.count++, tint);
  }

  async function loadPack(loader, path, kind) {
    const { scene } = await loader.loadAsync(new URL(path, modelRoot).href);
    scene.traverse(node => {
      if (!node.isMesh) return;
      const { geometry, material } = node;
      owned.add(geometry);
      owned.add(material);
      for (const map of Object.values(material)) if (map?.isTexture) owned.add(map);
      if (disposed) return;
      if (kind != null) {
        if (sunlitTrees && material.alphaTest) material.emissive.setHex(0x192507);
        species[kind].detail.push(batch(SPECIES[kind][0] + '_' + node.name, geometry, material, 512, true));
      } else {
        const mat = node.name === 'blades' && makeGrassMaterial ? makeGrassMaterial(material.map) : material;
        owned.add(mat);
        cover.set(node.name, batch(node.name, geometry, mat, node.name === 'stones' ? 300 : 3500));
      }
    });
    if (disposed) release();
  }

  const failed = err => console.warn('[Forest] Cannot load vegetation:', err);

  function buildCanopy() {
    if (!started || !canopyMaterial) return;
    for (const i of kinds) {
      const group = species[i];
      const geo = distantCrown(THREE, i);
      owned.add(geo);
      group.far = batch(SPECIES[i][0] + '_distant', geo, canopyMaterial, group.trees.length, false, false);
    }
  }

  // Fetch the small tree atlas first. It can stand in for every species until
  // the detailed models arrive, without planting the entire forest at startup.
  function preloadCanopy() {
    if (atlasRequested || disposed || !GLTFLoader) return;
    atlasRequested = true;
    const atlas = new THREE.TextureLoader().load(new URL('trees/forest_lod.png', modelRoot).href, map => {
      if (disposed) return;
      // Lit Lambert material responds naturally to sun + hemisphere lighting across day, dusk & night
      // (fixing unlit bright-green distant forest cards glowing at night).
      const mat = new THREE.MeshLambertMaterial({
        map,
        color: sunlitTrees ? 0xd2d8cc : 0xcdd4c8,
        alphaTest: 0.27,
        side: THREE.DoubleSide,
      });
      mat.onBeforeCompile = shader => {
        shader.uniforms.uNight = uNight;
        shader.vertexShader = shader.vertexShader
          .replace('#include <common>', '#include <common>\nvarying float vCardH;')
          .replace('#include <begin_vertex>', '#include <begin_vertex>\nvCardH = clamp(position.y, 0.0, 1.0);');
        shader.fragmentShader = shader.fragmentShader
          .replace('#include <common>', '#include <common>\nuniform float uNight;\nvarying float vCardH;')
          .replace(
            '#include <map_fragment>',
            `#include <map_fragment>
  ${sunlitTrees ? 'diffuseColor.rgb += vec3(0.023, 0.041, 0.008);' : ''}
  diffuseColor.rgb *= mix(0.76, 1.05, smoothstep(0.0, 0.26, vCardH));`
          )
          .replace(
            '#include <normal_fragment_begin>',
            `#include <normal_fragment_begin>
#ifdef DOUBLE_SIDED
  normal *= faceDirection;
  nonPerturbedNormal = normal;
#endif`
          )
          .replace(
            '#include <opaque_fragment>',
            `outgoingLight *= mix(vec3(1.0), vec3(0.42, 0.50, 0.68), uNight);
#include <opaque_fragment>`
          );
      };
      mat.customProgramCacheKey = () => sunlitTrees ? 'forest-distant-lambert-meadow-v1' : 'forest-distant-lambert-v1';
      owned.add(mat);
      canopyMaterial = mat;
      buildCanopy();
    }, undefined, failed);
    atlas.colorSpace = THREE.SRGBColorSpace;
    owned.add(atlas);
  }

  function preload() {
    if (started || disposed || !GLTFLoader) return;
    started = true;
    const loader = new GLTFLoader();
    plantTrees();
    buildCanopy();
    preloadCanopy();
    for (const i of kinds) loadPack(loader, 'trees/' + SPECIES[i][0] + '.glb', i).catch(failed);
    if (!terrainGeo) return;
    loadPack(loader, 'grass/forest.glb').catch(failed);
    // Borrow the overworld grass assets without taking ownership of them.
    for (const { name, geometry, material } of grassModels || []) {
      cover.set(name, batch(name, geometry, material, 8500));
    }
  }

  // Cache seeded patches, not a million individual tufts across the entire map.
  function patch(gx, gz) {
    const rand = randomSource(Math.imul(gx, 73856093) ^ Math.imul(gz, 19349663) ^ 293717);
    const items = [];
    for (let i = 0; i < 28; i++) {
      const cx = (gx + rand()) * 12, cz = (gz + rand()) * 12;
      const roll = rand();
      const name = i === 0 ? 'stones' : roll < 0.13 ? 'meadow' : roll < 0.31 ? 'blades'
        : roll < 0.51 ? 'clover' : 'wild';
      const size = 0.68 + rand() * 0.78;
      for (let j = 0; j < (i ? 8 : 1); j++) {
        const a = rand() * Math.PI * 2, d = j ? rand() * 2.25 : 0;
        const x = cx + Math.cos(a)*d, z = cz + Math.sin(a)*d;
        const y = ground(x,z);
        if (y < 0.12 || isTrail(x,z,rand()*0.9-0.6) || x*x + z*z > radius*radius) continue;
        const s = size * (0.68 + rand() * 0.58);
        const width = i ? s * 2.1 : s;
        // Align wide clumps and stones with hillside triangles instead of floating.
        slope.set(y - ground(x+0.5,z), 0.5, y - ground(x,z+0.5)).normalize();
        if (slope.y < 0.69) continue;
        tilt.setFromUnitVectors(up, slope);
        rotation.setFromAxisAngle(up, a).premultiply(tilt);
        matrix.makeRotationFromQuaternion(rotation).scale(scale.set(width,s,width)).setPosition(x,y-0.035,z);
        const sunlit = meadowHills ? 0xd4e995 : 0x91a570;
        const shaded = meadowHills ? 0xa7d881 : 0x73976d;
        color.setHex(i ? (rand() < 0.5 ? shaded : sunlit) : 0xdcdac8).multiplyScalar(0.65 + rand()*0.48);
        const reach = i ? 19 + 29 * rand() ** 2 : 48;
        items.push({ name, x, z, reach2:reach*reach, transform:matrix.clone(), tint:color.clone() });
      }
    }
    return items;
  }

  function update(x, z, night) {
    if (Number.isFinite(night)) setNight(night);
    if (!started || disposed || (!dirty && (x-lastX)**2 + (z-lastZ)**2 < 16)) return;
    dirty = false;
    lastX = x;
    lastZ = z;
    for (const mesh of root.children) mesh.count = 0;
    for (const { trees, detail, far } of species) {
      for (const t of trees) {
        const d2 = (t.x-x)**2 + (t.z-z)**2;
        if (d2 > range*range) continue;
        if (detail.length && d2 < (35 + t.height * 0.95)**2) {
          for (const mesh of detail) append(mesh, t.transform, t.tint);
        } else append(far, t.transform, t.tint);
      }
    }
    if (terrainGeo) updateGroundCover(x, z);
    for (const mesh of root.children) {
      mesh.visible = mesh.count > 0;
      if (!mesh.visible) continue;
      mesh.instanceMatrix.needsUpdate = true;
      mesh.instanceColor.needsUpdate = true;
      // All submitted instances are already distance-culled; keep a conservative
      // local bound rather than scanning every grass matrix again on each step.
      mesh.boundingSphere ??= new THREE.Sphere();
      mesh.boundingSphere.center.set(x, 50, z);
      mesh.boundingSphere.radius = mesh.name.endsWith('_distant') ? range + 65 : 125;
    }
  }

  function updateGroundCover(x, z) {
    const active = new Set();
    for (let gx = Math.floor(x/12)-5; gx <= Math.floor(x/12)+5; gx++) {
      for (let gz = Math.floor(z/12)-5; gz <= Math.floor(z/12)+5; gz++) {
        if ((gx*12+6-x)**2 + (gz*12+6-z)**2 > 59*59) continue;
        const key = gx*256+gz;
        active.add(key);
        if (!tiles.has(key)) tiles.set(key, patch(gx,gz));
        for (const item of tiles.get(key)) {
          if ((x-item.x)**2 + (z-item.z)**2 < item.reach2) append(cover.get(item.name), item.transform, item.tint);
        }
      }
    }
    for (const key of tiles.keys()) if (!active.has(key)) tiles.delete(key);
  }

  function release() {
    for (const obj of owned) {
      if (obj.isTexture) obj.image?.close?.();
      obj.dispose();
    }
    owned.clear();
  }

  function dispose() {
    disposed = true;
    root.removeFromParent();
    root.clear();
    release();
    tiles.clear();
    trunks.clear();
    cover.clear();
    species.length = 0;
  }

  function getStats() {
    return {
      treeCount: species.reduce((n, group) => n + group.trees.length, 0),
      treeSpecies: Object.fromEntries(kinds.map(i => [SPECIES[i][0], species[i]?.trees.length || 0])),
      groundCover: Object.fromEntries([...cover].map(([name, mesh]) => [name, mesh.count])),
    };
  }
  return { preloadCanopy, preload, update, setNight, collide, dispose, getStats };
}
