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
function simulate(fps, seconds) {
  for (let i = 0; i < fps * seconds; i++) quality.sample(1 / fps);
}
quality.sample(2);
assert.equal(ratio(), 1);
simulate(25, 1);
assert.equal(ratio(), 0.8);
simulate(25, 3);
assert.equal(ratio(), 0.6);
simulate(60, 2);
assert.equal(ratio(), 0.6);
simulate(60, 3);
assert.ok(ratio() > 0.6);
settings.dyn = false;
assert.equal(ratio(), 1);
settings.dyn = true;
quality.reset();
assert.equal(quality.pixelRatio(settings, 3840, 2160, 2), 0.5);
const hd = {preset:1, res:1, dyn:true, aa:4};
for (let i=0;i<40;i++) quality.sample(1/40, true);
assert.equal(quality.pixelRatio(hd,1280,720,1),.9);
assert.equal(quality.outputRatio(hd,1280,720,1),1);
assert.equal(quality.outputRatio(hd,3840,2160,2),.5);
for (let i=0;i<80;i++) quality.sample(1/22,true);
assert.equal(quality.pixelRatio(hd,1280,720,1),.6);
for (let i=0;i<44*13;i++) quality.sample(1/44,true);
assert.equal(quality.pixelRatio(hd,1280,720,1),.75);
assert.equal(quality.outputRatio(hd,1280,720,1),1);
hd.dyn = false;
assert.equal(quality.outputRatio(hd,1280,720,1),1);

const ultra = {preset:4, res:1.5, aa:4, dyn:true};
quality.reset();
assert.equal(quality.pixelRatio(ultra,1280,720,1),1.5);
assert.equal(quality.pixelRatio(ultra,1920,1080,2),2);
assert.equal(quality.pixelRatio(ultra,3840,2160,1),1);
for(let i=0;i<32;i++)quality.sample(1/10,true,true);
assert.ok(quality.underLoad());
assert.equal(quality.pixelRatio(ultra,1280,720,1),1);
assert.equal(quality.outputRatio(ultra,1280,720,1.5),1.5);
assert.equal(quality.pixelRatio({...ultra,dyn:false},1280,720,1),1.5);
assert.equal(quality.pixelRatio({...ultra,dyn:false},3840,2160,2),1);
assert.equal(createResolutionController(4096).pixelRatio(ultra,8192,512,2),.5);
for(let i=0;i<60*12;i++)quality.sample(1/60,true,true);
assert.ok(!quality.underLoad() && quality.pixelRatio(ultra,1280,720,1)>1);

const scene = new THREE.Scene();
const hero = new THREE.PointLight(0xffffff, 1);
const lamp = new THREE.PointLight(0xff8800, 2, 7, 1.5);
const skill = new THREE.PointLight(0x77ffff, 3);
const group = new THREE.Group();
group.position.x = 5;
group.add(lamp);
scene.add(hero, group, skill);
const budget = createLightBudget(THREE, scene, [hero], 1);
const lights = () => {
  const visible = [];
  scene.traverseVisible(o => { if (o.isPointLight) visible.push(o); });
  assert.equal(visible.length, 2);
  assert.ok(visible.includes(hero));
  return visible.find(o => o !== hero);
};
budget(hero.position, () => assert.equal(lights().intensity, 3));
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
