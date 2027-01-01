import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as THREE from '../src/vendor/three/build/three.module.min.js';
import { createLightBudget, createResolutionController, createDragonCulling } from '../src/render/frame_budget.js';
import { createGrassCulling } from '../src/render/grass_culling.js';
import { createSunCache, createContactShadow } from '../src/render/sun_shadows.js';
import { avatarBatches } from '../src/render/avatar_batches.js';

const quality = createResolutionController();
const settings = {preset: 3, res: 1, dyn: true};
const ratio = () => quality.pixelRatio(settings, 1280, 720, 1);
function simulateWindow(fps, balanced = false, ultra = false) {
  const dt = 1 / fps;
  let elapsed = 0;
  let changed = false;
  while (elapsed < 1.8) {
    elapsed += dt;
    if (quality.sample(dt, balanced, ultra)) changed = true;
  }
  return changed;
}
function simulateWindows(n, fps, balanced = false, ultra = false) {
  let changed = false;
  for (let i = 0; i < n; i++) {
    if (simulateWindow(fps, balanced, ultra)) changed = true;
  }
  return changed;
}

// Single large frame spike (> 0.25s) must be ignored
assert.equal(quality.sample(2), false);
assert.equal(ratio(), 1);

// Wave 54: 1.8s sample window — 1.0s of slow frames does not complete a window
for (let i = 0; i < 25; i++) assert.equal(quality.sample(1 / 25), false);
assert.equal(ratio(), 1);

// Completing 1st slow 1.8s window must NOT drop scale yet (requires 2 consecutive slow windows)
quality.reset();
assert.equal(simulateWindow(25), false);
assert.equal(ratio(), 1);

// 2nd consecutive slow 1.8s window steps down by -0.10 to 0.90
assert.equal(simulateWindow(25), true);
assert.equal(ratio(), 0.9);

// Further sustained slow windows clamp at crisp safe floor 0.85 (never drops to 0.6/0.55)
simulateWindows(6, 25);
assert.equal(ratio(), 0.85);

// Recovery requires 3 consecutive healthy 1.8s windows for +0.05
assert.equal(simulateWindows(2, 60), false);
assert.equal(ratio(), 0.85);
assert.equal(simulateWindow(60), true);
assert.equal(ratio(), 0.9);
simulateWindows(6, 60);
assert.equal(ratio(), 1);

// Disabling dynamic scaling returns requested ratio immediately
simulateWindows(4, 25);
assert.equal(ratio(), 0.85);
settings.dyn = false;
assert.equal(ratio(), 1);
settings.dyn = true;
quality.reset();
assert.equal(quality.pixelRatio(settings, 3840, 2160, 2), 0.5);

// Low preset (0) enforces 0.75 floor
const lowPreset = {preset: 0, res: 0.85, dyn: true};
simulateWindows(6, 25);
assert.equal(quality.pixelRatio(lowPreset, 1280, 720, 1), 0.75);

// Balanced preset (1, balanced=true): 2 consecutive slow windows (<46fps) -> -0.10, floor 0.85
quality.reset();
const hd = {preset: 1, res: 1, dyn: true, aa: 4};
assert.equal(simulateWindow(40, true), false);
assert.equal(quality.pixelRatio(hd, 1280, 720, 1), 1);
assert.equal(simulateWindow(40, true), true);
assert.equal(quality.pixelRatio(hd, 1280, 720, 1), 0.9);
assert.equal(quality.outputRatio(hd, 1280, 720, 1), 1);
assert.equal(quality.outputRatio(hd, 3840, 2160, 2), 0.5);
simulateWindows(6, 22, true);
assert.equal(quality.pixelRatio(hd, 1280, 720, 1), 0.85);
// Neutral band (50 fps in [46, 54)) neither degrades nor recovers
assert.equal(simulateWindows(4, 50, true), false);
assert.equal(quality.pixelRatio(hd, 1280, 720, 1), 0.85);
// 3 healthy windows (>=54 fps) recover +0.05 -> 0.90
assert.equal(simulateWindows(3, 56, true), true);
assert.equal(quality.pixelRatio(hd, 1280, 720, 1), 0.9);
assert.equal(quality.outputRatio(hd, 1280, 720, 1), 1);
hd.dyn = false;
assert.equal(quality.outputRatio(hd, 1280, 720, 1), 1);

// Ultra preset (4, ultra=true): keeps >= 1.0x at dpr >= 1 even under sustained heavy load
const ultra = {preset: 4, res: 1.5, aa: 4, dyn: true};
const ultra125 = {preset: 4, res: 1.25, aa: 2, dyn: true};
quality.reset();
assert.equal(quality.pixelRatio(ultra, 1280, 720, 1), 1.5);
assert.equal(quality.pixelRatio(ultra125, 1280, 720, 1), 1.25);
assert.equal(quality.pixelRatio(ultra, 1920, 1080, 2), 2);
assert.equal(quality.pixelRatio(ultra, 3840, 2160, 1), 1);
simulateWindows(8, 10, true, true);
assert.ok(quality.underLoad());
assert.ok(quality.pixelRatio(ultra, 1280, 720, 1) >= 1);
assert.equal(quality.pixelRatio(ultra125, 1280, 720, 1), 1);
assert.equal(quality.pixelRatio(ultra125, 1280, 720, 1.5), 1.5);
assert.ok(quality.outputRatio(ultra, 1280, 720, 1.5) >= 1.5);
assert.equal(quality.pixelRatio({...ultra, dyn: false}, 1280, 720, 1), 1.5);
assert.equal(quality.pixelRatio({...ultra, dyn: false}, 3840, 2160, 2), 1);
assert.equal(createResolutionController(4096).pixelRatio(ultra, 8192, 512, 2), 0.5);
simulateWindows(9, 60, true, true);
assert.ok(!quality.underLoad() && quality.pixelRatio(ultra125, 1280, 720, 1) > 1);

const scene = new THREE.Scene();
const hero = new THREE.PointLight(0xffffff, 1);
const lamp = new THREE.PointLight(0xff8800, 2, 7, 1.5);
const skill = new THREE.PointLight(0x77ffff, 3);
const group = new THREE.Group();
group.position.x = 5;
group.add(lamp);
scene.add(hero, group, skill);
const budget = createLightBudget(THREE, scene, [hero], 1);
let traverseCount = 0;
const origTraverse = scene.traverse.bind(scene);
scene.traverse = (cb) => {
  traverseCount++;
  return origTraverse(cb);
};
const lights = () => {
  const visible = [];
  scene.traverseVisible(o => { if (o.isPointLight) visible.push(o); });
  assert.equal(visible.length, 2);
  assert.ok(visible.includes(hero));
  return visible.find(o => o !== hero);
};
budget(hero.position, () => assert.equal(lights().intensity, 3));
assert.equal(traverseCount, 1);
skill.visible = false;
budget(hero.position, () => {
  const light = lights();
  assert.equal(light.position.x, 5);
  assert.equal(light.distance, 7);
  assert.equal(light.decay, 1.5);
  assert.ok(light.color.equals(lamp.color));
});
assert.throws(() => budget(hero.position, () => { throw Error('interrupted'); }));
assert.ok(lamp.visible && !skill.visible);
// Wave 54: 45-frame cached scan — 42 more frames (45 total since scan #1) must stay at 1 traversal
for (let i = 0; i < 42; i++) budget(hero.position, () => {});
assert.equal(traverseCount, 1);
// Frame 46 triggers the next scheduled rescan
budget(hero.position, () => {});
assert.equal(traverseCount, 2);
// Explicit invalidate() forces an immediate rescan on the next call
const nestedTorch = new THREE.PointLight(0x44ff88, 9);
group.add(nestedTorch);
budget.invalidate();
budget(hero.position, () => assert.equal(lights().intensity, 9));
assert.equal(traverseCount, 3);
group.remove(nestedTorch);
budget.invalidate();
budget(hero.position, () => assert.equal(lights().intensity, 2));
assert.equal(traverseCount, 4);
// Root scene.children.length change also triggers an immediate rescan (without invalidate)
const tempRootLight = new THREE.PointLight(0xff44ff, 6);
scene.add(tempRootLight);
budget(hero.position, () => assert.equal(lights().intensity, 6));
assert.equal(traverseCount, 5);
scene.remove(tempRootLight);
scene.traverse = origTraverse;

const camera = new THREE.PerspectiveCamera(55, 1.5, .1, 500);
const cull = createDragonCulling(THREE);
const dragon = {root: new THREE.Group()};
dragon.root.position.z = -260;
cull([dragon],camera,155,()=>assert.ok(!dragon.root.visible));
assert.ok(dragon.root.visible);
dragon.root.position.z = -120;
cull([dragon],camera,155,()=>assert.ok(dragon.root.visible));
dragon.root.position.z = 90;
cull([dragon],camera,155,()=>assert.ok(!dragon.root.visible));
dragon.engaged = true;
cull([dragon],camera,155,()=>assert.ok(dragon.root.visible));

const grass = createGrassCulling(THREE);
const chunk = new THREE.Group();
const im = new THREE.InstancedMesh(new THREE.PlaneGeometry(),new THREE.MeshBasicMaterial(),3);
const tuft = {im,grass:true,n:3};
const stem = new THREE.InstancedMesh(im.geometry,im.material,3);
const head = new THREE.InstancedMesh(im.geometry,im.material,3);
head.instanceMatrix=stem.instanceMatrix;
chunk.userData = {dec:[tuft,{im:stem,n:3},{im:head,n:3}],lodNear:true};
for(const [i,z] of [20,-80,-19].entries()){
  im.setMatrixAt(i,new THREE.Matrix4().makeTranslation(0,0,z));
  im.setColorAt(i,new THREE.Color(i/2,0,0));
  stem.setMatrixAt(i,new THREE.Matrix4().makeTranslation(0,0,z));
  head.setColorAt(i,new THREE.Color(i/2,0,0));
}
grass([chunk],camera,1);
assert.equal(im.count,1);
assert.equal(im.instanceMatrix.array[14],-19);
assert.equal(im.instanceColor.array[0],1);
camera.rotation.y = Math.PI;
camera.updateMatrixWorld();
grass([chunk],camera,1);
assert.equal(im.count,1);
assert.equal(im.instanceMatrix.array[14],20);
assert.equal(im.instanceColor.array[0],0);
assert.equal(stem.count,1);
assert.equal(head.count,1);
assert.equal(head.instanceColor.array[0],0);
tuft.filtered=false;
grass([chunk],camera,0);
assert.equal(im.count,0);
assert.ok(!im.visible);

const sun = new THREE.DirectionalLight();
sun.castShadow = true;
const actor = new THREE.Mesh(), building = new THREE.Mesh();
actor.castShadow = building.castShadow = true;
building.name = 'sakuraAnimeVillage';
scene.add(sun,actor,building);
const shadow = createSunCache(THREE,scene,sun);
const pos = new THREE.Vector3(), off = new THREE.Vector3(30,60,40);
shadow.configure(true);
function refresh() {
  assert.ok(!actor.castShadow && building.castShadow && sun.shadow.needsUpdate);
  sun.shadow.map = {};
  sun.shadow.needsUpdate = false;
}
shadow.render(pos,off,refresh);
assert.ok(actor.castShadow);
shadow.render(pos,off,()=>assert.ok(!sun.shadow.needsUpdate && actor.castShadow));
pos.x = 12;
shadow.render(pos,off,refresh);
shadow.invalidate();
assert.throws(()=>shadow.render(pos,off,()=>{ throw Error('cancel'); }));
assert.ok(actor.castShadow);
shadow.configure(false);
assert.ok(sun.shadow.autoUpdate && sun.shadow.camera.right===46);
const footprint = createContactShadow(THREE,scene);
const patch = scene.getObjectByName('HeroContactShadow');
footprint(pos,()=>0,off,0,true);
assert.ok(patch.visible);
footprint(pos,()=>-5,off,0,true);
assert.ok(!patch.visible);
console.log('PASS: adaptive output, grass and dragon culling, shadow refresh and restoration');
group.visible = false;
budget(hero.position, () => assert.equal(lights().intensity, 0));

// Compare every index for each material to the on-disk model. Face blend
// shapes and any alpha-blended surfaces must keep their original draw order.
const bytes = readFileSync(new URL('../models/kaito.vrm', import.meta.url));
const end = 20 + bytes.readUInt32LE(12);
const json = JSON.parse(bytes.toString('utf8', 20, end));
const source = structuredClone(json.meshes);
function getDependency(type, id) {
  assert.equal(type, 'accessor');
  const a = json.accessors[id], view = json.bufferViews[a.bufferView];
  assert.equal(a.componentType, 5125);
  const offset = bytes.byteOffset + end + 8 + (view.byteOffset || 0) + (a.byteOffset || 0);
  return {count:a.count, array:new Uint32Array(bytes.buffer, offset, a.count)};
}
const plugin = avatarBatches({json, getDependency});
await plugin.beforeRoot();
assert.deepEqual(json.meshes[0], source[0]);
assert.equal(json.meshes[2].primitives.length, 6);
for (let i = 1; i < json.meshes.length; i++) {
  for (const p of json.meshes[i].primitives) {
    const originals = source[i].primitives.filter(o => o.material === p.material);
    const expected = originals.flatMap(o => Array.from(getDependency('accessor', o.indices).array));
    const buffer = await plugin.loadBufferView(json.accessors[p.indices].bufferView);
    const actual = buffer ? new Uint32Array(buffer) : getDependency('accessor', p.indices).array;
    assert.deepEqual(Array.from(actual), expected);
    for (const original of originals) assert.deepEqual(p.attributes, original.attributes);
  }
}
console.log('PASS: resolution, light selection and restoration, Kaito geometry and morph targets');
