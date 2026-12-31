import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as THREE from '../src/vendor/three/build/three.module.min.js';
import { createLightBudget, createResolutionController } from '../src/render/frame_budget.js';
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
