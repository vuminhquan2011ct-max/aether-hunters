// node scripts/test_sonar_titan.mjs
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
const { SONAR_TITAN_HEIGHT, SONAR_TITAN_CORE_Y } = await import('../src/world/sonar_titan_rig.js');
hooks.deregister();

const ALLOWED_MODELS = [
  '/models/bosses/aldrich_aetherion.glb',
  '/models/bosses/shadowflame_samurai.glb',
  '/models/bosses/sonar_titan.glb',
  '/models/deep_sea_king_monster_form.glb',
  '/models/dragon_nemesis__the_infernal_wyrm.glb'
];

const EXPECTED_BONES = [
  'root', 'pelvis', 'spine', 'chest', 'neck', 'head',
  'shoulder_L', 'elbow_L', 'wrist_L',
  'shoulder_R', 'elbow_R', 'wrist_R',
  'cannons_L', 'cannons_R',
  'hip_L', 'knee_L', 'ankle_L',
  'hip_R', 'knee_R', 'ankle_R'
];

// Keep source skeleton, weights, tangents, material names and emissive extensions.
// Strip only texture references in memory so Three.js GLTFLoader runs cleanly in headless Node.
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
    for (const material of json.materials ?? []) {
      for (const obj of [material, material.pbrMetallicRoughness]) {
        for (const key of Object.keys(obj ?? {})) {
          if (key.endsWith('Texture')) delete obj[key];
        }
      }
    }
    const header = Buffer.from(JSON.stringify(json));
    assert.ok(header.length <= end - 20, 'rewritten glTF JSON exceeded chunk size');
    bytes.fill(32, 20, end);
    header.copy(bytes, 20);
    return this.parseAsync(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.length), '');
  }
}

// 1. Source shader/code hygiene check: 0 pow( in src/world/sonar_titan_rig.js
const rigSrc = await readFile(new URL('../src/world/sonar_titan_rig.js', import.meta.url), 'utf8');
assert.equal(/\bpow\s*\(/.test(rigSrc), false, 'src/world/sonar_titan_rig.js must contain 0 pow( calls');

const scene = new THREE.Scene();
const P = { pos: new THREE.Vector3(), vel: new THREE.Vector3(), hp: 120, maxHp: 120, dead: false };
const G = { run: false, bossKills: 0, kills: 0, score: 0, crystals: 0 };
const raid = createBossSystem({ THREE, GLTFLoader: HeadlessLoader, scene, P, G });
raid.init();

const boss = raid.bosses.find(b => b.id === 'titan');
assert.ok(boss, 'missing Solaris Titan boss');
const fallback = boss.rig.bodyRoot;
assert.ok(fallback, 'missing procedural Titan fallback bodyRoot');
assert.ok(boss.modelReady instanceof Promise, 'missing Sonar Titan modelReady Promise');

// A sibling loader catches parse errors and resolves false to enable its fallback.
// Fail here instead of silently exercising a different model during this test.
await Promise.all(raid.bosses.filter(b => b.modelReady).map(async b => {
  assert.equal(await b.modelReady, true, `Failed to load the ${b.id} boss model`);
}));

const titan = boss.rig.sonarTitan;
const model = titan?.model;
assert.ok(model?.isGroup && boss.root.getObjectById(model.id) === model, 'real Sonar Titan model not attached to boss.root');
assert.ok(!scene.getObjectById(fallback.id), 'procedural fallback bodyRoot is still in the scene');
assert.equal(boss.hitHeight, 11.45);
assert.equal(boss.hitRadius, 3.8);
assert.equal(SONAR_TITAN_HEIGHT, 11.45);
assert.equal(SONAR_TITAN_CORE_Y, 7.59);

let time = 0;
function tick(dt = 1 / 60) {
  raid.update(dt, time += dt);
  boss.root.updateMatrixWorld(true);
}
function near(zOffset = 14) {
  P.pos.copy(boss.pos);
  P.pos.z += zOffset;
  P.hp = P.maxHp;
  P.dead = false;
  tick();
  assert.ok(!boss.culled && boss.root.visible, 'Titan should be unculled and visible near player');
}

function measureSkinnedBounds(skins) {
  const bounds = new THREE.Box3();
  const pt = new THREE.Vector3();
  for (const mesh of skins) {
    const count = mesh.geometry.attributes.position.count;
    for (let i = 0; i < count; i++) {
      bounds.expandByPoint(mesh.getVertexPosition(i, pt).applyMatrix4(mesh.matrixWorld));
    }
  }
  return bounds;
}

// 2. Visible SkinnedMeshes (17), 20/20 bound bones, CPU-skinned bounds (~11.45m, soles planted)
near(14);
for (let i = 0; i < 60; i++) tick(1 / 60);

const skins = [];
model.traverseVisible(obj => {
  if (obj.isSkinnedMesh && obj.material.opacity > 0) skins.push(obj);
});
assert.equal(skins.length, 17, 'expected 17 visible SkinnedMeshes, got ' + skins.length);

const skeletonBones = skins[0].skeleton.bones;
assert.equal(skeletonBones.length, 20, 'expected 20 skeleton bones, got ' + skeletonBones.length);
const boneMap = new Map();
for (const name of EXPECTED_BONES) {
  const b = titan.bones?.[name] || skeletonBones.find(x => x.name === name);
  assert.ok(b && b.isBone, 'missing bound bone: ' + name);
  boneMap.set(name, b);
}
const stats = titan.getStats();
assert.equal(stats.bonesBound, 20, 'expected stats.bonesBound === 20');

const idleBounds = measureSkinnedBounds(skins);
const idleHeight = idleBounds.max.y - idleBounds.min.y;
assert.ok(Math.abs(idleHeight - 11.45) < 1.2, 'unexpected posed height: ' + idleHeight.toFixed(3));
assert.ok(Math.abs(idleBounds.min.y - boss.pos.y) < 0.7, 'soles not planted near boss.pos.y: minY=' + idleBounds.min.y.toFixed(3) + ' floor=' + boss.pos.y.toFixed(3));

const corePos = titan.getWorldCorePos(new THREE.Vector3());
assert.ok(
  Number.isFinite(corePos.x) && Number.isFinite(corePos.y) && Number.isFinite(corePos.z),
  'getWorldCorePos returned non-finite coordinates'
);
assert.ok(
  Math.abs((corePos.y - boss.pos.y) - SONAR_TITAN_CORE_Y) < 1.8,
  'unexpected world core height offset: ' + (corePos.y - boss.pos.y).toFixed(2)
);
console.log(
  'PASS real Sonar Titan mesh: 17 SkinnedMeshes, 20/20 bones, 0 pow(, height',
  idleHeight.toFixed(2) + 'm, soleMinY',
  idleBounds.min.y.toFixed(2) + 'm (floor ' + boss.pos.y.toFixed(2) + 'm)'
);

// 3. Tall-boss melee slash hit test (ground y=0, mid-air y=8, miss y=16 and y=-8)
function slash(y, damage = 10, pow = 10) {
  const pos = boss.pos.clone();
  pos.y += y;
  pos.z += 6.0;
  return raid.damageBossesInSlash(pos, Math.PI, 3.0, 1.25, damage, pow);
}
assert.equal(slash(16), 0, 'hit above Titan crown (y=16)');
assert.equal(slash(-8), 0, 'hit far below Titan arena (y=-8)');
assert.equal(boss.hp, boss.maxHp);
assert.equal(slash(8), 1, 'mid-air slash (y=8) missed 11.45m Sonar Titan');
const hpAfterAir = boss.hp;
assert.ok(hpAfterAir < boss.maxHp);
assert.equal(slash(0), 1, 'ground slash (y=0) missed Sonar Titan');
assert.ok(boss.hp < hpAfterAir);
console.log('PASS tall-boss melee slash vertical hitbox (hits y=0 & y=8, misses y=16 & y=-8)');

// 4. Exercise ALL states & attacks across 30/60/120 FPS with 0 NaN/Inf + active bone motion
function assertPoseFinite(label) {
  assert.ok(
    Number.isFinite(model.position.x) && Number.isFinite(model.position.y) && Number.isFinite(model.position.z),
    'non-finite model.position during ' + label
  );
  for (const name of EXPECTED_BONES) {
    const bone = boneMap.get(name);
    assert.ok(
      bone.matrixWorld.elements.every(Number.isFinite),
      'non-finite matrixWorld on bone ' + name + ' during ' + label
    );
    assert.ok(
      Number.isFinite(bone.position.x) && Number.isFinite(bone.position.y) && Number.isFinite(bone.position.z) &&
      Number.isFinite(bone.quaternion.x) && Number.isFinite(bone.quaternion.y) &&
      Number.isFinite(bone.quaternion.z) && Number.isFinite(bone.quaternion.w),
      'non-finite local transform on bone ' + name + ' during ' + label
    );
  }
}

const worldPos = bone => new THREE.Vector3().setFromMatrixPosition(bone.matrixWorld);

// 4a. Engage & test active stride in 'pursue'
G.run = true;
boss.hp = boss.maxHp;
boss.state = 'idle';
boss.engaged = false;
P.pos.set(boss.pos.x, boss.pos.y, boss.pos.z + 18);
tick(1 / 60);
assert.equal(boss.state, 'pursue', 'Titan did not enter pursue when player entered arena');
const strideStartPos = boss.pos.clone();
const legRest = ['hip_L', 'hip_R', 'knee_L', 'knee_R'].map(n => boneMap.get(n).quaternion.clone());
let maxStrideAngle = 0;
const fpsSteps = [1 / 60, 1 / 30, 1 / 120];
for (let i = 0; i < 45; i++) {
  const dt = fpsSteps[i % fpsSteps.length];
  P.pos.set(boss.pos.x, boss.pos.y, boss.pos.z + 18);
  tick(dt);
  assertPoseFinite('pursue');
  ['hip_L', 'hip_R', 'knee_L', 'knee_R'].forEach((n, idx) => {
    maxStrideAngle = Math.max(maxStrideAngle, legRest[idx].angleTo(boneMap.get(n).quaternion));
  });
}
assert.ok(boss.pos.distanceTo(strideStartPos) > 0.3, 'Titan did not advance during pursue stride');
assert.ok(maxStrideAngle > 0.08, 'leg bones frozen during pursue stride: ' + maxStrideAngle.toFixed(4));

// 4b. Trigger phase_shift -> Phase 2 and step through it
boss.hp = boss.maxHp / 2 + 1;
assert.equal(slash(0, 20, 10), 1);
assert.equal(boss.state, 'phase_shift');
assert.equal(boss.phase, 2);
for (let i = 0; i < 85; i++) {
  tick(fpsSteps[i % fpsSteps.length]);
  assertPoseFinite('phase_shift');
}
assert.notEqual(boss.state, 'phase_shift', 'Titan stayed stuck in phase_shift');

// 4c. Cycle ALL 4 attacks (triple_slam, solar_cross, boulder_barrage, solar_beam) across 30/60/120 FPS
const seenAttacks = new Set();
const trackBoneNames = ['shoulder_L', 'shoulder_R', 'elbow_L', 'elbow_R', 'chest', 'head', 'cannons_L', 'cannons_R'];
const attackRest = trackBoneNames.map(n => boneMap.get(n).quaternion.clone());
const attackMaxAngle = trackBoneNames.map(() => 0);

// Run 30, 60, 120 FPS regimes cleanly over full Phase 2 attack rotation (~24-30s sim time)
const schedule = [
  { fps: 60, secs: 10 },
  { fps: 30, secs: 10 },
  { fps: 120, secs: 10 }
];
for (const seg of schedule) {
  const steps = Math.ceil(seg.secs * seg.fps);
  const dt = 1 / seg.fps;
  for (let i = 0; i < steps; i++) {
    P.hp = P.maxHp;
    P.dead = false;
    P.pos.set(boss.pos.x, boss.pos.y, boss.pos.z + 11);
    tick(dt);
    if (boss.state === 'attack') seenAttacks.add(boss.attackId);
    assertPoseFinite(boss.state + ':' + boss.attackId + '@' + seg.fps + 'fps');
    trackBoneNames.forEach((n, idx) => {
      attackMaxAngle[idx] = Math.max(attackMaxAngle[idx], attackRest[idx].angleTo(boneMap.get(n).quaternion));
    });
  }
}
assert.deepEqual(
  seenAttacks,
  new Set(['triple_slam', 'solar_beam', 'boulder_barrage', 'solar_cross']),
  'missing Solaris Titan attacks: ' + [...seenAttacks].join(', ')
);
assert.ok(
  attackMaxAngle[0] > 0.15 && attackMaxAngle[1] > 0.15,
  'shoulder blades frozen during attacks: L=' + attackMaxAngle[0].toFixed(3) + ' R=' + attackMaxAngle[1].toFixed(3)
);

// 4d. Staggered state across 30/60/120 FPS (staggeredT = 3.5s)
assert.equal(slash(0, 10, 200), 1);
assert.equal(boss.state, 'staggered');
for (let i = 0; i < 260; i++) {
  tick(fpsSteps[i % fpsSteps.length]);
  assertPoseFinite('staggered');
  if (boss.state !== 'staggered') break;
}
assert.notEqual(boss.state, 'staggered', 'Titan did not recover from staggered');
console.log(
  'PASS all states & 4 attacks across 30/60/120 FPS (stride=' +
  maxStrideAngle.toFixed(2) + 'rad, arms L/R=' +
  attackMaxAngle[0].toFixed(2) + '/' + attackMaxAngle[1].toFixed(2) + 'rad, 0 NaN/Inf)'
);

// 5. Distance culling check
P.pos.set(1000, 0, 1000);
tick(1 / 60);
assert.ok(boss.culled && !boss.root.visible, 'Titan should cull at >180m');
assert.equal(slash(0), 0, 'culled Titan should not be hittable');

// 6. Dying kneel-collapse (NO spin-shrink!) -> hide -> respawnBoss('titan') -> dispose
G.run = false;
boss.state = 'idle';
boss.attackId = '';
boss.engaged = false;
near(14);
for (let i = 0; i < 45; i++) tick(1 / 60);
const standingHeadY = worldPos(boneMap.get('head')).y;
const preDeathYaw = boss.root.rotation.y;

assert.equal(slash(0, 1e5, 10), 1);
assert.ok(boss.dead && boss.dying > 0 && boss.state === 'dead', 'Titan did not enter dying state');

let minDeathHeadY = standingHeadY;
let checkedMidDeath = false;
for (let i = 0; i < 3 * 60; i++) {
  const wasDying = boss.dying > 0;
  tick(1 / 60);
  if (wasDying) {
    assertPoseFinite('dying');
    assert.equal(boss.root.scale.x, 1, 'dying Titan must NOT spin-shrink (scale.x !== 1)');
    assert.equal(boss.root.scale.y, 1, 'dying Titan must NOT spin-shrink (scale.y !== 1)');
    assert.equal(boss.root.scale.z, 1, 'dying Titan must NOT spin-shrink (scale.z !== 1)');
    assert.ok(
      Math.abs(boss.root.rotation.y - preDeathYaw) < 1e-4,
      'dying Titan root.rotation.y spun unexpectedly'
    );
    if (boss.dying > 0 && boss.dying < 0.45) {
      checkedMidDeath = true;
      minDeathHeadY = Math.min(minDeathHeadY, worldPos(boneMap.get('head')).y);
    }
  }
}
assert.ok(checkedMidDeath, 'did not observe late dying collapse frames');
assert.ok(
  standingHeadY - minDeathHeadY > 1.0,
  'dying kneel-collapse did not lower head cleanly: standing=' + standingHeadY.toFixed(2) + ' collapsed=' + minDeathHeadY.toFixed(2)
);
assert.ok(!boss.active && !boss.root.visible && boss.respawnT > 0, 'Titan did not hide cleanly after dying');
assert.equal(G.bossKills, 1);

// 7. Respawn resets pose & height cleanly
G.run = false;
raid.respawnBoss('titan');
near(14);
for (let i = 0; i < 30; i++) tick(1 / 60);
assertPoseFinite('respawn');
assert.ok(boss.alive && boss.active && boss.root.visible);
assert.equal(boss.hp, boss.maxHp);
assert.equal(boss.phase, 1);
assert.equal(boss.state, 'idle');
assert.equal(boss.root.scale.x, 1);
assert.equal(boss.root.scale.y, 1);
assert.equal(boss.root.scale.z, 1);
assert.equal(boss.rig.sonarTitan.model, model);
assert.equal(scene.getObjectById(model.id), model);
assert.ok(!scene.getObjectById(fallback.id));

const respawnBounds = measureSkinnedBounds(skins);
const respawnHeight = respawnBounds.max.y - respawnBounds.min.y;
assert.ok(Math.abs(respawnHeight - 11.45) < 1.2, 'respawned height mismatch: ' + respawnHeight.toFixed(3));
assert.ok(Math.abs(respawnBounds.min.y - boss.pos.y) < 0.7, 'respawned soles not planted: ' + respawnBounds.min.y.toFixed(3));

// 8. Clean disposal
raid.dispose();
assert.ok(!scene.getObjectById(model.id), 'Sonar Titan model still in scene after dispose');
assert.ok(!scene.getObjectById(boss.root.id), 'Titan root still in scene after dispose');
console.log(
  'PASS culling, kneel-collapse death (drop ' +
  (standingHeadY - minDeathHeadY).toFixed(2) +
  'm, no spin-shrink), respawn (' +
  respawnHeight.toFixed(2) + 'm) & disposal'
);
