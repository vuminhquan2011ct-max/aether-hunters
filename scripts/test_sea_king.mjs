// node scripts/test_sea_king.mjs
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { registerHooks } from 'node:module';

const three = new URL('../src/vendor/three/build/three.module.min.js', import.meta.url);
const hooks = registerHooks({
  resolve(specifier, ctx, next) {
    return specifier === 'three' ? { url: three.href, shortCircuit: true } : next(specifier, ctx);
  }
});
const THREE = await import(three);
const { GLTFLoader } = await import('../src/vendor/three/examples/jsm/loaders/GLTFLoader.js');
const { createBossSystem } = await import('../src/world/bosses.js');
const { SEA_KING_HEIGHT } = await import('../src/world/sea_king.js');
hooks.deregister();

const ALLOWED_MODELS = [
  '/models/bosses/aldrich_aetherion.glb',
  '/models/bosses/shadowflame_samurai.glb',
  '/models/bosses/sonar_titan.glb',
  '/models/deep_sea_king_monster_form.glb',
  '/models/dragon_nemesis__the_infernal_wyrm.glb'
];

// Keep the source skeleton, weights, material names and alpha (including
// hidden facial variants). Only remove texture references, in memory.
class HeadlessLoader extends GLTFLoader {
  async loadAsync(path) {
    const source = new URL(path, new URL('../', import.meta.url));
    assert.ok(
      ALLOWED_MODELS.some(suffix => source.pathname.endsWith(suffix)),
      'unexpected model path: ' + source.pathname
    );
    const bytes = await readFile(source);
    const end = 20 + bytes.readUInt32LE(12);
    const json = JSON.parse(bytes.subarray(20, end));
    for (const material of json.materials) {
      for (const obj of [material, material.pbrMetallicRoughness]) {
        for (const key of Object.keys(obj ?? {})) if (key.endsWith('Texture')) delete obj[key];
      }
    }
    const header = Buffer.from(JSON.stringify(json));
    assert.ok(header.length <= end - 20);
    bytes.fill(32, 20, end);
    header.copy(bytes, 20);
    return this.parseAsync(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.length), '');
  }
}

const scene = new THREE.Scene();
const P = { pos: new THREE.Vector3(), vel: new THREE.Vector3(), hp: 120, maxHp: 120, dead: false };
const G = { run: false };
const raid = createBossSystem({ THREE, GLTFLoader: HeadlessLoader, scene, P, G });
raid.init();
const boss = raid.bosses.find(b => b.id === 'leviathan');
const fallback = boss.rig.bodyRoot;
assert.ok(boss.modelReady instanceof Promise, 'missing Sea King loader');

// A sibling loader catches parse errors and resolves false to enable its fallback.
// Fail here instead of silently exercising a different model during this test.
await Promise.all(raid.bosses.filter(b => b.modelReady).map(async b => {
  assert.equal(await b.modelReady, true, `Failed to load the ${b.id} boss model`);
}));
const model = boss.rig.seaKing?.model;
assert.ok(model?.isGroup && boss.root.getObjectById(model.id) === model, 'real model not attached');
assert.ok(!scene.getObjectById(fallback.id), 'the former serpent is still in the scene');
assert.equal(SEA_KING_HEIGHT, 2.35);
assert.equal(boss.hitHeight, 2.35);
assert.equal(boss.hitRadius, 1.05);

let time = 0;
function tick(dt = 1 / 60) {
  raid.update(dt, time += dt);
  boss.root.updateMatrixWorld(true);
}
function near() {
  P.pos.copy(boss.pos);
  P.pos.z += 14;
  tick();
  assert.ok(!boss.culled && boss.root.visible);
}
near();
for (let i = 0; i < 60; i++) tick();
const skins = [];
model.traverseVisible(obj => {
  if (obj.isSkinnedMesh && obj.material.opacity > 0) skins.push(obj);
});
assert.ok(skins.length > 0, 'no skinned meshes visible');
// Measure actual skinned surfaces, not the tiny source coordinates or bones
// alone. Morph targets and hidden facial variants can distort geometry bounds.
const bounds = new THREE.Box3();
const point = new THREE.Vector3();
for (const mesh of skins) {
  for (let i = 0; i < mesh.geometry.attributes.position.count; i++) {
    bounds.expandByPoint(mesh.getVertexPosition(i, point).applyMatrix4(mesh.matrixWorld));
  }
}
const height = bounds.max.y - bounds.min.y;
assert.ok(height >= 2.15 && height <= 2.50, 'unexpected posed height: ' + height);
assert.ok(Math.abs(bounds.min.y - boss.pos.y) < 0.18, 'feet not on the arena floor: ' + bounds.min.y);
const joint = key => {
  const bone = skins[0].skeleton.bones.find(b => b.name.includes('_' + key + '_'));
  assert.ok(bone, 'missing joint: ' + key);
  return bone;
};
const position = bone => new THREE.Vector3().setFromMatrixPosition(bone.matrixWorld);
const wrists = ['L', 'R'].map(side => {
  const wrist = joint('WRIST_' + side);
  const drop = position(joint('SHOULDER_' + side)).y - position(wrist).y;
  assert.ok(drop > 0.20, side + ' arm still in T-pose: drop ' + drop);
  return wrist;
});
console.log('PASS real Sea King mesh, height', height.toFixed(2), 'm, lowered hands');

// Check the real phase transition, all four casts and stagger. Track local
// bone angles separately from world positions so turning alone cannot pass.
function slash(y, damage = 10, pow = 10) {
  const pos = boss.pos.clone();
  pos.y += y;
  pos.z += 2.6;
  return raid.damageBossesInSlash(pos, Math.PI, 3, 1.25, damage, pow);
}
assert.equal(slash(6), 0, 'hit from above the crown');
assert.equal(slash(-6), 0, 'hit from underneath the arena');
assert.equal(boss.hp, boss.maxHp);
assert.equal(slash(1.6), 1, 'airborne sword missed the torso');
assert.ok(boss.hp < boss.maxHp);
G.run = true;
boss.hp = boss.maxHp / 2 + 1;
assert.equal(slash(0), 1);
assert.equal(boss.state, 'phase_shift');
assert.equal(boss.phase, 2);
const seen = new Set();
const joints = [joint('SHOULDER_L'), joint('SHOULDER_R'), joint('HEAD')];
const rest = joints.map(j => j.quaternion.clone());
const previous = rest.map(q => q.clone());
const reach = joints.map(() => 0);
const lastHands = wrists.map(position);
function checkFrame(dt) {
  tick(dt);
  if (boss.state === 'attack') seen.add(boss.attackId);
  for (const bone of skins[0].skeleton.bones) {
    assert.ok(bone.matrixWorld.elements.every(Number.isFinite), 'invalid pose: ' + bone.name);
  }
  joints.forEach((j, i) => {
    assert.ok(previous[i].angleTo(j.quaternion) < 18 * dt, 'snapped joint: ' + j.name);
    reach[i] = Math.max(reach[i], rest[i].angleTo(j.quaternion));
    previous[i].copy(j.quaternion);
  });
  wrists.forEach((w, i) => {
    const p = position(w);
    assert.ok(p.distanceTo(lastHands[i]) < 45 * dt, 'hand teleported: ' + w.name);
    lastHands[i].copy(p);
  });
}
for (let i = 0; i < 23 * 60; i++) checkFrame(1 / 60);
assert.deepEqual(seen, new Set(['tidal_geysers', 'tidal_ring', 'frost_breath', 'ice_meteors']));
assert.ok(reach[0] > 0.12 && reach[1] > 0.12, 'arms frozen during attacks');
assert.equal(slash(0, 10, 150), 1);
assert.equal(boss.state, 'staggered');
for (let i = 0; i < 4 * 30; i++) checkFrame(1 / 30);
assert.notEqual(boss.state, 'staggered');
console.log('PASS vertical reach, phase change, spell cycle and stagger');

P.pos.set(1000, 0, 1000);
tick();
assert.ok(boss.culled && !boss.root.visible);
const hiddenPose = wrists.map(position);
for (let i = 0; i < 30; i++) tick();
wrists.forEach((w, i) => assert.ok(position(w).distanceTo(hiddenPose[i]) < 1e-6));
assert.equal(slash(0), 0, 'culled boss still hittable');
near();
assert.equal(slash(0, 1e5), 1);
assert.ok(boss.dead && boss.dying > 0);
for (let i = 0; i < 3 * 60; i++) tick();
assert.ok(!boss.active && !boss.root.visible && boss.respawnT > 0);
assert.equal(G.bossKills, 1);
boss.respawnT = 0.01;
tick();
tick();
assert.ok(boss.alive && boss.active && boss.root.visible && boss.root.scale.y === 1);
assert.equal(boss.hp, boss.maxHp);
assert.equal(boss.rig.seaKing.model, model);
assert.equal(scene.getObjectById(model.id), model);
assert.ok(!scene.getObjectById(fallback.id));
raid.dispose();
assert.ok(!scene.getObjectById(model.id));
console.log('PASS distance culling, death, timed respawn and disposal');
