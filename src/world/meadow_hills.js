import { grassSurface } from './grass_surface.js';

// Local coordinates. The four ridges fit between the mill terraces, the lake
// and the countryside trails. Rotation is around Y, in radians.
const HILLS = [
  { x: 20, z: -352, width: 262, height: 99, yaw: 0 },
  { x: -445, z: -236, width: 233, height: 78, yaw: 1.15 },
  { x: 470, z: -57, width: 250, height: 92, yaw: -1.15 },
  { x: -22, z: 391, width: 366, height: 117, yaw: Math.PI },
].map(h => ({ ...h, cos: Math.cos(h.yaw), sin: Math.sin(h.yaw) }));

// Tangential mountain groups, beyond the playable radius. Keep the ink-painted
// ranges in the haze, with individual mossy crags breaking up their silhouette.
const CRAGS = [
  [-0.47, 877, 222, 364, 0.6], [0.61, 902, 242, 323, 2.23],
  [1.72, 866, 199, 301, 1.3], [2.72, 907, 249, 370, 4.7],
  [-2.36, 884, 226, 319, 3.2], [-1.44, 846, 180, 286, 0.1],
];
const SCROLLS = [
  [0.04, 886, 224, 260], [1.16, 910, 208, 201], [2.21, 895, 228, 325],
  [3.31, 916, 217, 215], [4.32, 896, 206, 276], [5.30, 914, 221, 228],
];

// A single translucent bank of mist replaces the source scan's thousands of
// overlapping cloud cards. Cluster the wisps along the shoulders, below peaks.
function mistTexture(THREE, random) {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 128;
  const g = canvas.getContext('2d');
  for (let i = 0; i < 94; i++) {
    const x = 50 + random() * 412;
    const span = Math.sin(Math.PI * x / 512);
    const y = 72 - 18 * span + (random() - 0.5) * 34 * span;
    const r = (17 + random() * 33) * span;
    const cloud = g.createRadialGradient(x,y,0,x,y,r);
    cloud.addColorStop(0, 'rgba(255,255,255,0.46)');
    cloud.addColorStop(0.5, 'rgba(237,249,255,0.26)');
    cloud.addColorStop(1, 'rgba(214,240,255,0)');
    g.fillStyle = cloud;
    g.fillRect(x-r,y-r,r*2,r*2);
  }
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  return map;
}

export function createMeadowHills(THREE, GLTFLoader, randomSource) {
  const group = new THREE.Group();
  group.name = 'MeadowHighlands';
  const owned = new Set();
  let terrain, grid, mist, disposed = false;

  function heightAt(x, z, ground) {
    if (!terrain) return ground;
    for (const h of HILLS) {
      const dx = x - h.x, dz = z - h.z;
      const u = (dx * h.cos - dz * h.sin) / h.width;
      const v = (dx * h.sin + dz * h.cos) / h.width;
      if (Math.abs(u) > 0.5 || Math.abs(v) > 0.5) continue;
      // Match the rendered triangles, including their diagonal, for both the
      // player's feet and the roots of every tree/tuft growing on the hillside.
      ground = Math.max(ground, 10 + h.height * grassSurface(terrain, u, v, grid));
    }
    return ground;
  }

  function instances(name, geometry, material, count, place) {
    const mesh = new THREE.InstancedMesh(geometry, material, count);
    const transform = new THREE.Object3D();
    mesh.name = name;
    for (let i = 0; i < count; i++) {
      place(transform, i);
      transform.updateMatrix();
      mesh.setMatrixAt(i, transform.matrix);
    }
    group.add(mesh);
    owned.add(mesh);
    return mesh;
  }

  async function loadAsset(file) {
    const url = typeof document !== 'undefined' && document.baseURI
      ? new URL('./models/' + file, document.baseURI)
      : new URL('../../models/' + file, import.meta.url);
    const { scene } = await new GLTFLoader().loadAsync(url.href);
    scene.traverse(node => {
      if (!node.isMesh) return;
      owned.add(node.geometry);
      owned.add(node.material);
      for (const map of Object.values(node.material)) if (map?.isTexture) owned.add(map);
    });
    if (disposed) return dispose();
    return scene;
  }

  async function loadTrees(realmGroup, sites, wood, canopy) {
    const scene = await loadAsset('trees/realistic_tree.glb');
    if (!scene) return;
    const crownColors = [[2.15,1.85,1.12], [4.1,1.26,1.62], [1.18,1.85,1.38]];
    for (const name of ['bark','leaves']) {
      const { geometry, material } = scene.getObjectByName(name);
      const trees = instances('SacredTree_' + name, geometry, material, sites.length, (obj,i) => {
        const [x,y,z,w,h,yaw] = sites[i];
        obj.position.set(x, y - h * 0.022, z);
        obj.rotation.y = yaw;
        obj.scale.set(w,h,w);
      });
      if (name === 'leaves') {
        material.alphaTest = 0.28;
        material.emissive.setHex(0x142008);
        crownColors.forEach((rgb, i) => trees.setColorAt(i, new THREE.Color(...rgb)));
      }
      trees.castShadow = trees.receiveShadow = true;
    }
    if (!group.parent) realmGroup.add(group);
    realmGroup.remove(wood, canopy);
  }

  async function load(realmGroup) {
    const scene = await loadAsset('hills/meadow.glb');
    if (!scene) return;
    const druid = scene.getObjectByName('DruidHills');
    const cloudy = scene.getObjectByName('CloudyMountain');
    const scroll = scene.getObjectByName('RiverScroll');
    terrain = druid.geometry;
    grid = { width: 1, widthSegments: Math.sqrt(terrain.attributes.position.count) - 1 };
    druid.material.map.anisotropy = 4;
    const hills = instances('DruidHills', terrain, druid.material, HILLS.length, (obj, i) => {
      const h = HILLS[i];
      obj.position.set(h.x, 10, h.z);
      obj.rotation.y = h.yaw;
      obj.scale.set(h.width, h.height, h.width);
    });
    hills.receiveShadow = true;
    cloudy.material.color.setHex(0xd8f0ed);
    instances('CloudyMountain', cloudy.geometry, cloudy.material, CRAGS.length, (obj, i) => {
      const [a, radius, w, h, yaw] = CRAGS[i];
      obj.position.set(radius * Math.sin(a), -70, -radius * Math.cos(a));
      obj.rotation.y = yaw;
      obj.scale.set(w, h, w);
    });
    const ink = new THREE.MeshBasicMaterial({ map:scroll.material.map, color:0xc1e1e6, side:THREE.DoubleSide });
    owned.add(ink);
    instances('RiverScroll', scroll.geometry, ink, SCROLLS.length, (obj, i) => {
      const [a, radius, w, h] = SCROLLS[i];
      obj.position.set(radius * Math.sin(a), -26, -radius * Math.cos(a));
      obj.rotation.y = -a + (i % 2) * Math.PI;
      obj.scale.set(w, h, 107);
    });
    if (!group.parent) realmGroup.add(group);
    if (typeof document === 'undefined') return;
    const random = randomSource(87413);
    const map = mistTexture(THREE, random);
    const mat = new THREE.MeshBasicMaterial({
      map, transparent:true, opacity:0.4, depthWrite:false, side:THREE.DoubleSide,
    });
    mat.forceSinglePass = true;
    const plane = new THREE.PlaneGeometry();
    owned.add(map);
    owned.add(mat);
    owned.add(plane);
    mist = instances('HighlandMist', plane, mat, CRAGS.length * 5, (obj, i) => {
      const [a, radius] = CRAGS[Math.floor(i/5)];
      const t = a + (random()-0.5)*0.58;
      const r = radius - 125 - random()*65;
      obj.position.set(r*Math.sin(t), 70 + random()*82, -r*Math.cos(t));
      obj.rotation.y = -t;
      obj.scale.set(190 + random()*255, 24 + random()*60, 1);
    });
  }

  function dispose() {
    disposed = true;
    group.removeFromParent();
    group.clear();
    for (const obj of owned) {
      if (obj?.isTexture) obj.image?.close?.();
      obj?.dispose();
    }
    owned.clear();
    terrain = mist = null;
  }
  function update(t) {
    if (mist) mist.rotation.y = Math.sin(t * 0.036) * 0.063;
  }
  function addFoothillGroves(copses) {
    const rand = randomSource(18441);
    for (const h of HILLS) {
      for (let i = 0; i < 19; i++) {
        const a = rand() * Math.PI * 2, r = (0.26 + rand()*0.2) * h.width;
        copses.push([h.x + Math.cos(a)*r, h.z + Math.sin(a)*r]);
      }
    }
  }
  return { load, loadTrees, heightAt, update, addFoothillGroves, dispose };
}
