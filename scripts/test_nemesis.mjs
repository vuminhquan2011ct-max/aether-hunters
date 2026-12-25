// node scripts/test_nemesis.mjs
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
const { BOSS_ARENAS, WAYPOINTS, isInsideArena } = await import('../src/world/world_map.js');
hooks.deregister();

const ALLOWED_MODELS = [
  '/models/bosses/shadowflame_samurai.glb',
  '/models/bosses/sonar_titan.glb',
  '/models/deep_sea_king_monster_form.glb',
  '/models/dragon_nemesis__the_infernal_wyrm.glb'
];

// Feed the real asset through GLTFLoader. Omit only image lookups so Node
// can parse materials and geometry without a browser image decoder.
let sourceVertices;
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
    if (source.pathname.endsWith('/dragon_nemesis__the_infernal_wyrm.glb')) {
      sourceVertices = json.accessors[json.meshes[0].primitives[0].attributes.POSITION].count;
    }
    for (const material of json.materials ?? []) {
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
const P = {pos: new THREE.Vector3(), vel: new THREE.Vector3(), hp: 120, maxHp: 120, dead: false};
const G = {run: false};
const raid = createBossSystem({THREE, GLTFLoader: HeadlessLoader, scene, P, G});
raid.init();
const boss = raid.bosses.find(b => b.id === 'ignis');
const fallback = boss.rig.torso;
assert.ok(boss.modelReady instanceof Promise, 'missing Nemesis loader');
assert.equal(await boss.modelReady, true, 'real Nemesis asset did not load');
await Promise.all(raid.bosses.map(b => b.modelReady));

const model = boss.rig.nemesis?.model;
assert.ok(model?.isGroup && boss.root.getObjectById(model.id) === model);
assert.ok(!scene.getObjectById(fallback.id), 'old torso still attached');
assert.equal(boss.name, 'Dragon Nemesis');
assert.equal(boss.shortName, boss.name);
const arena=BOSS_ARENAS.find(a=>a.id===boss.id);
const gate=WAYPOINTS.find(w=>w.id===arena.waypointId);
assert.equal(arena.bossName, boss.name);
assert.equal(gate.bossId, boss.id);
assert.ok(Math.hypot(gate.spawnX-arena.x,gate.spawnZ-arena.z)>arena.radius+6, 'spawned in attack range');
for(let i=0;i<=32;i++){
  const x=gate.spawnX+(arena.x-gate.spawnX)*i/32, z=gate.spawnZ+(arena.z-gate.spawnZ)*i/32;
  assert.ok(isInsideArena(x,z), 'obstacles allowed between waypoint and gate');
}
assert.equal(raid.getBossMarkers().find(m => m.id === 'ignis').name, boss.name);
assert.equal(boss.hitHeight, 11);
assert.equal(boss.hitRadius, 3.5);

let time = 0;
function tick(dt = 1 / 60) {
  raid.update(dt, time += dt);
  boss.root.updateMatrixWorld(true);
}
function approach() {
  P.pos.copy(boss.pos);
  P.pos.z += 16;
  for (let i = 0; i < 60; i++) tick();
  assert.ok(!boss.culled && boss.root.visible);
  assert.equal(raid.getActiveBoss()?.shortName, 'Dragon Nemesis');
}
approach();

// This GLB is static on disk. Confirm that its actual vertices, not a proxy
// shape, were bound at runtime; check every joint index and normalized weight.
let skin;
model.traverseVisible(mesh => {
  if (mesh.isSkinnedMesh && mesh.geometry.attributes.position.count === sourceVertices) skin = mesh;
});
assert.ok(skin, 'source mesh not skinned');
const {position, skinIndex, skinWeight} = skin.geometry.attributes;
const bones = skin.skeleton.bones;
assert.equal(skinIndex.count, sourceVertices);
assert.equal(skinWeight.count, sourceVertices);
const weighted = new Map();
const seams = new Map();
for (let i = 0; i < sourceVertices; i++) {
  // Vertices duplicated at texture seams must deform together.
  const key = [position.getX(i), position.getY(i), position.getZ(i)].join(',');
  const paired = seams.get(key);
  seams.set(key, i);
  let sum = 0;
  for (let slot = 0; slot < 4; slot++) {
    const index = skinIndex.getComponent(i, slot);
    const weight = skinWeight.getComponent(i, slot);
    assert.ok(bones[index] && weight >= 0 && weight <= 1, 'invalid influence at vertex ' + i);
    if (paired !== undefined) {
      assert.equal(index, skinIndex.getComponent(paired, slot), 'seam joint mismatch');
      assert.equal(weight, skinWeight.getComponent(paired, slot), 'seam weight mismatch');
    }
    sum += weight;
    if (weight > 0) {
      const name = bones[index].name;
      if (!weighted.has(name)) weighted.set(name, []);
      weighted.get(name).push(i);
    }
  }
  assert.ok(Math.abs(sum - 1) < 1e-4, 'unnormalized weights at vertex ' + i);
}
for (const key of ['head', 'sword', 'cape', 'thigh_L', 'thigh_R']) {
  assert.ok(weighted.has(key), 'no vertices bound to ' + key);
}
const vertex = (i, target) => skin.getVertexPosition(i, target).applyMatrix4(skin.matrixWorld);
function checkSize() {
  const bounds = new THREE.Box3();
  const p = new THREE.Vector3();
  for (let i = 0; i < sourceVertices; i++) bounds.expandByPoint(vertex(i, p));
  const height = bounds.max.y - bounds.min.y;
  assert.ok(Math.abs(height - 11) < 1, 'unexpected posed height: ' + height);
  assert.ok(Math.abs(bounds.min.y - boss.pos.y) < 0.55, 'feet not near floor: ' + bounds.min.y);
  return height;
}
console.log('PASS Dragon Nemesis:', sourceVertices, 'vertices,', weighted.size, 'weighted bones,', checkSize().toFixed(2), 'm');

function slash(y, damage = 10, power = 10, distance = 6.4) {
  const p = boss.pos.clone();
  p.y += y;
  p.z += distance;
  return raid.damageBossesInSlash(p, Math.PI, 3, 1.25, damage, power);
}
assert.equal(slash(13), 0, 'hit above horns');
assert.equal(slash(-7), 0, 'hit from below floor');
assert.equal(slash(0, 10, 10, 6.6), 0, 'hit beyond horizontal reach');
assert.equal(boss.hp, boss.maxHp);
assert.equal(slash(8), 1, 'mid-air strike missed upper body');
assert.equal(slash(0), 1, 'ground strike missed legs');
assert.ok(boss.hp < boss.maxHp);

// Sample the CPU-skinned surface in local space: pursue, turn and leap
// movement on the parent root must not masquerade as limb animation.
function trackSurface(key) {
  const points = weighted.get(key);
  const samples = points.filter((_, i) => i % Math.ceil(points.length / 24) === 0);
  const local = new THREE.Matrix4(), p = new THREE.Vector3();
  const rest = samples.map(i => boss.root.worldToLocal(vertex(i, new THREE.Vector3())));
  let travel = 0;
  return () => {
    local.copy(boss.root.matrixWorld).invert();
    samples.forEach((i, n) => {
      travel = Math.max(travel, vertex(i, p).applyMatrix4(local).distanceTo(rest[n]));
    });
    return travel;
  };
}
const legs = ['thigh_L', 'thigh_R'].map(trackSurface);
const sword = trackSurface('sword'), cape = trackSurface('cape');
function frame(dt) {
  tick(dt);
  for (const bone of bones) {
    assert.ok(bone.matrixWorld.elements.every(Number.isFinite), 'non-finite joint: ' + bone.name);
  }
}
G.run = true;
const start = boss.pos.clone();
for (let i = 0; i < 45; i++) {
  frame(1 / 60);
  legs.forEach(sample => sample());
}
assert.equal(boss.state, 'pursue');
assert.ok(start.distanceTo(boss.pos) > 1);
assert.ok(legs.every(sample => sample() > 0.1), 'frozen legs during pursuit');
boss.hp = boss.maxHp / 2 + 1;
assert.equal(slash(0), 1);
assert.equal(boss.phase, 2);
assert.equal(boss.state, 'phase_shift');
assert.equal(slash(0), 0, 'phase protection disabled');
const attacks = new Set();
let leap = 0;
let lungeDistance = 0;
for (const fps of [30, 60, 120]) {
  for (let i = 0; i < 6 * fps; i++) {
    const x=boss.pos.x, z=boss.pos.z;
    frame(1 / fps);
    if (boss.state !== 'attack') continue;
    attacks.add(boss.attackId);
    if (boss.attackId === 'meteor_leap') leap = Math.max(leap, boss.pos.y - start.y);
    if (boss.attackId === 'magma_cleave') {
      const travel=Math.hypot(boss.pos.x-x,boss.pos.z-z);
      assert.ok(travel*fps<=20.01, 'instant teleport during cleave');
      lungeDistance+=travel;
      sword();
    }
    cape();
  }
}
assert.deepEqual(attacks, new Set(['hellfire_fissures', 'meteor_leap', 'magma_cleave', 'inferno_nova']));
assert.ok(leap > 10, 'leap stayed grounded');
assert.ok(lungeDistance > 2, 'cleave no longer advances');
assert.ok(sword() > 0.8 && cape() > 0.08, 'frozen sword or cape');
assert.equal(slash(0, 10, 200), 1);
assert.equal(boss.state, 'staggered');
for (let i = 0; i < 120; i++) frame(1 / 30);
assert.notEqual(boss.state, 'staggered');
console.log('PASS ground and aerial hits, pursuit, phase change, four attacks and stagger');

P.pos.set(1000, 0, 1000);
tick();
assert.ok(boss.culled && !boss.root.visible);
assert.equal(slash(0), 0);
G.run = false;
approach();
const head = bones.find(bone => bone.name === 'head');
const standing = head.getWorldPosition(new THREE.Vector3()).y;
assert.equal(slash(0, 1e5), 1);
assert.ok(boss.dead && boss.dying > 0);
for (let i = 0; i < 180; i++) {
  frame(1 / 60);
  if (i === 120) {
    assert.equal(boss.root.scale.y, 1, 'death must not shrink the model');
    assert.ok(standing - head.getWorldPosition(new THREE.Vector3()).y > 1, 'missing collapse');
  }
}
assert.ok(!boss.active && !boss.root.visible && boss.respawnT > 0);
assert.equal(G.bossKills, 1);
raid.respawnBoss('ignis');
approach();
assert.ok(boss.alive && boss.active && boss.phase === 1 && boss.hp === boss.maxHp);
assert.equal(boss.rig.nemesis.model, model);
assert.ok(!scene.getObjectById(fallback.id));
checkSize();
let disposed = false;
skin.geometry.addEventListener('dispose', () => { disposed = true; });
raid.dispose();
assert.ok(disposed, 'runtime geometry leaked');
assert.ok(!scene.getObjectById(model.id) && !scene.getObjectById(boss.root.id));
console.log('PASS culling, death, respawn, and disposal');
