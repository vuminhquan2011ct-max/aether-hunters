// node scripts/test_kurogane.mjs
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
const { KUROGANE_HEIGHT } = await import('../src/world/kurogane_rig.js');
hooks.deregister();

const ALLOWED_MODELS = [
  '/models/bosses/aldrich_aetherion.glb',
  '/models/bosses/shadowflame_samurai.glb',
  '/models/bosses/sonar_titan.glb',
  '/models/deep_sea_king_monster_form.glb',
  '/models/dragon_nemesis__the_infernal_wyrm.glb'
];

const EXPECTED_BONES = [
  'root', 'hip', 'pelvis', 'tasset_front', 'tasset_back', 'scabbard',
  'waist', 'spine', 'chest', 'neck', 'head',
  'clavicle_L', 'upperarm_L', 'forearm_L', 'hand_L',
  'clavicle_R', 'upperarm_R', 'forearm_R', 'hand_R', 'katana',
  'thigh_L', 'calf_L', 'foot_L',
  'thigh_R', 'calf_R', 'foot_R'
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

// 1. Source shader/code hygiene check: 0 pow( / Math.pow in src/world/kurogane_rig.js
const rigSrc = await readFile(new URL('../src/world/kurogane_rig.js', import.meta.url), 'utf8');
assert.equal(/\bpow\s*\(/.test(rigSrc), false, 'src/world/kurogane_rig.js must contain 0 pow( calls');
assert.equal(/\bMath\.pow\s*\(/.test(rigSrc), false, 'src/world/kurogane_rig.js must contain 0 Math.pow calls');

const scene = new THREE.Scene();
const P = { pos: new THREE.Vector3(), vel: new THREE.Vector3(), face: 0, hp: 120, maxHp: 120, dead: false };
const G = { run: false, bossKills: 0, kills: 0, score: 0, crystals: 0 };
const raid = createBossSystem({ THREE, GLTFLoader: HeadlessLoader, scene, P, G });
raid.init();

const boss = raid.bosses.find(b => b.id === 'kurogane');
assert.ok(boss, 'missing Kurogane boss');
const fallback = boss.rig.bodyRoot;
assert.ok(fallback, 'missing procedural Kurogane fallback bodyRoot');
assert.ok(boss.modelReady instanceof Promise, 'missing Kurogane modelReady Promise');

// A sibling loader catches parse errors and resolves false to enable its fallback.
// Fail here instead of silently exercising a different model during this test.
await Promise.all(raid.bosses.filter(b => b.modelReady).map(async b => {
  assert.equal(await b.modelReady, true, `Failed to load the ${b.id} boss model`);
}));

const kurogane = boss.rig.kurogane;
const model = kurogane?.model;
assert.ok(model?.isGroup && boss.root.getObjectById(model.id) === model, 'real Kurogane model not attached to boss.root');
assert.ok(!scene.getObjectById(fallback.id), 'procedural fallback bodyRoot is still in the scene');
assert.equal(boss.hitHeight, 4.75);
assert.equal(boss.hitRadius, 2.55);
assert.equal(KUROGANE_HEIGHT, 4.75);

let time = 0;
function tick(dt = 1 / 60) {
  raid.update(dt, time += dt);
  boss.root.updateMatrixWorld(true);
}
function near(zOffset = 10) {
  P.pos.copy(boss.pos);
  P.pos.z += zOffset;
  P.hp = P.maxHp;
  P.dead = false;
  tick();
  assert.ok(!boss.culled && boss.root.visible, 'Kurogane should be unculled and visible near player');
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

// 2. Visible SkinnedMeshes (9), 26/26 bound bones, CPU-skinned bounds (~4.75m, soles planted)
near(10);
for (let i = 0; i < 60; i++) tick(1 / 60);

const skins = [];
model.traverseVisible(obj => {
  if (obj.isSkinnedMesh && obj.material.opacity > 0) skins.push(obj);
});
assert.equal(skins.length, 9, 'expected 9 visible SkinnedMeshes, got ' + skins.length);

const skeletonBones = skins[0].skeleton.bones;
assert.equal(skeletonBones.length, 26, 'expected 26 skeleton bones, got ' + skeletonBones.length);
const boneMap = new Map();
for (const name of EXPECTED_BONES) {
  const b = kurogane.bones?.[name] || skeletonBones.find(x => x.name === name);
  assert.ok(b && b.isBone, 'missing bound bone: ' + name);
  boneMap.set(name, b);
}
const stats = kurogane.getStats();
assert.equal(stats.bonesBound, 26, 'expected stats.bonesBound === 26');

const idleBounds = measureSkinnedBounds(skins);
const idleHeight = idleBounds.max.y - idleBounds.min.y;
assert.ok(Math.abs(idleHeight - 4.75) < 0.7, 'unexpected posed height: ' + idleHeight.toFixed(3));
assert.ok(Math.abs(idleBounds.min.y - boss.pos.y) < 0.45, 'soles not planted near boss.pos.y: minY=' + idleBounds.min.y.toFixed(3) + ' floor=' + boss.pos.y.toFixed(3));

const bladeTip = kurogane.getWorldBladeTip(new THREE.Vector3());
assert.ok(
  Number.isFinite(bladeTip.x) && Number.isFinite(bladeTip.y) && Number.isFinite(bladeTip.z),
  'getWorldBladeTip returned non-finite coordinates'
);
assert.ok(
  bladeTip.distanceTo(boss.pos) > 0.5 && bladeTip.distanceTo(boss.pos) < 8.0,
  'unexpected world blade tip distance from boss.pos: ' + bladeTip.distanceTo(boss.pos).toFixed(2)
);
console.log(
  'PASS real Kurogane mesh: 9 SkinnedMeshes, 26/26 bones, 0 pow(, height',
  idleHeight.toFixed(2) + 'm, soleMinY',
  idleBounds.min.y.toFixed(2) + 'm (floor ' + boss.pos.y.toFixed(2) + 'm)'
);

// 3. Melee slash vertical hitbox (ground y=0, mid-air y=2.5, miss y=10 and y=-8)
function slash(y, damage = 10, pow = 10) {
  const pos = boss.pos.clone();
  pos.y += y;
  pos.z += 4.5;
  return raid.damageBossesInSlash(pos, Math.PI, 3.0, 1.25, damage, pow);
}
assert.equal(slash(10), 0, 'hit far above Kurogane crown (y=10)');
assert.equal(slash(-8), 0, 'hit far below Kurogane arena (y=-8)');
assert.equal(boss.hp, boss.maxHp);
assert.equal(slash(2.5), 1, 'mid-air slash (y=2.5) missed 4.75m Kurogane');
const hpAfterAir = boss.hp;
assert.ok(hpAfterAir < boss.maxHp);
assert.equal(slash(0), 1, 'ground slash (y=0) missed Kurogane');
assert.ok(boss.hp < hpAfterAir);
console.log('PASS Kurogane melee slash vertical hitbox (hits y=0 & y=2.5, misses y=10 & y=-8)');

// 4. Exercise ALL states & attacks across 30/60/120 FPS with 0 NaN/Inf + active stride & katana motion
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
boss.pos.set(boss.homeX, boss.pos.y, boss.homeZ);
P.pos.set(boss.homeX, boss.pos.y, boss.homeZ + 14);
tick(1 / 60);
assert.equal(boss.state, 'pursue', 'Kurogane did not enter pursue when player entered arena');
const strideStartPos = boss.pos.clone();
const legRest = ['thigh_L', 'thigh_R', 'calf_L', 'calf_R'].map(n => boneMap.get(n).quaternion.clone());
let maxStrideAngle = 0;
const fpsSteps = [1 / 60, 1 / 30, 1 / 120];
for (let i = 0; i < 45; i++) {
  const dt = fpsSteps[i % fpsSteps.length];
  P.pos.set(boss.homeX, boss.pos.y, boss.homeZ + 16);
  tick(dt);
  assertPoseFinite('pursue');
  ['thigh_L', 'thigh_R', 'calf_L', 'calf_R'].forEach((n, idx) => {
    maxStrideAngle = Math.max(maxStrideAngle, legRest[idx].angleTo(boneMap.get(n).quaternion));
  });
}
assert.ok(boss.pos.distanceTo(strideStartPos) > 0.3, 'Kurogane did not advance during pursue stride');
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
assert.notEqual(boss.state, 'phase_shift', 'Kurogane stayed stuck in phase_shift');

// 4c. Cycle ALL 4 attacks (shadow_blink, crescent_combo, judgment_cut, crimson_cyclone) across 30/60/120 FPS
const seenAttacks = new Set();
const trackBoneNames = ['upperarm_R', 'forearm_R', 'hand_R', 'katana', 'upperarm_L', 'chest', 'head'];
const attackRest = trackBoneNames.map(n => boneMap.get(n).quaternion.clone());
const attackMaxAngle = trackBoneNames.map(() => 0);
let maxTipDisplacement = 0;
const initTipLocal = kurogane.getWorldBladeTip(new THREE.Vector3()).sub(boss.pos);

const schedule = [
  { fps: 60, secs: 9 },
  { fps: 30, secs: 9 },
  { fps: 120, secs: 9 }
];
for (const seg of schedule) {
  const steps = Math.ceil(seg.secs * seg.fps);
  const dt = 1 / seg.fps;
  for (let i = 0; i < steps; i++) {
    P.hp = P.maxHp;
    P.dead = false;
    P.pos.set(boss.homeX, boss.pos.y, boss.homeZ + 6);
    tick(dt);
    if (boss.state === 'attack') seenAttacks.add(boss.attackId);
    assertPoseFinite(boss.state + ':' + boss.attackId + '@' + seg.fps + 'fps');
    trackBoneNames.forEach((n, idx) => {
      attackMaxAngle[idx] = Math.max(attackMaxAngle[idx], attackRest[idx].angleTo(boneMap.get(n).quaternion));
    });
    const curTipLocal = kurogane.getWorldBladeTip(new THREE.Vector3()).sub(boss.pos);
    maxTipDisplacement = Math.max(maxTipDisplacement, curTipLocal.distanceTo(initTipLocal));
  }
}
assert.deepEqual(
  seenAttacks,
  new Set(['shadow_blink', 'crescent_combo', 'judgment_cut', 'crimson_cyclone']),
  'missing Kurogane attacks: ' + [...seenAttacks].join(', ')
);
assert.ok(
  attackMaxAngle[0] > 0.2 && (attackMaxAngle[3] > 0.08 || maxTipDisplacement > 0.8),
  'katana/sword arm frozen during attacks: upperarm_R=' + attackMaxAngle[0].toFixed(3) +
  ' katana=' + attackMaxAngle[3].toFixed(3) + ' tipDisp=' + maxTipDisplacement.toFixed(2)
);

// 4d. Staggered state across 30/60/120 FPS (staggeredT = 3.5s)
assert.equal(slash(0, 10, 200), 1);
assert.equal(boss.state, 'staggered');
for (let i = 0; i < 260; i++) {
  tick(fpsSteps[i % fpsSteps.length]);
  assertPoseFinite('staggered');
  if (boss.state !== 'staggered') break;
}
assert.notEqual(boss.state, 'staggered', 'Kurogane did not recover from staggered');
console.log(
  'PASS all states & 4 attacks across 30/60/120 FPS (stride=' +
  maxStrideAngle.toFixed(2) + 'rad, swordArm=' +
  attackMaxAngle[0].toFixed(2) + 'rad, katana=' +
  attackMaxAngle[3].toFixed(2) + 'rad, tipDisp=' +
  maxTipDisplacement.toFixed(2) + 'm, 0 NaN/Inf)'
);

// 5. Distance culling check
P.pos.set(1000, 0, 1000);
tick(1 / 60);
assert.ok(boss.culled && !boss.root.visible, 'Kurogane should cull at >180m');
assert.equal(slash(0), 0, 'culled Kurogane should not be hittable');

// 6. Dying honorable samurai kneel-collapse (NO spin-shrink!) -> hide -> respawnBoss('kurogane') -> dispose
G.run = false;
boss.state = 'idle';
boss.attackId = '';
boss.engaged = false;
near(10);
for (let i = 0; i < 45; i++) tick(1 / 60);
const standingHeadY = worldPos(boneMap.get('head')).y;
const preDeathYaw = boss.root.rotation.y;

assert.equal(slash(0, 1e5, 10), 1);
assert.ok(boss.dead && boss.dying > 0 && boss.state === 'dead', 'Kurogane did not enter dying state');

let minDeathHeadY = standingHeadY;
let checkedMidDeath = false;
for (let i = 0; i < 3 * 60; i++) {
  const wasDying = boss.dying > 0;
  tick(1 / 60);
  if (wasDying) {
    assertPoseFinite('dying');
    assert.equal(boss.root.scale.x, 1, 'dying Kurogane must NOT spin-shrink (scale.x !== 1)');
    assert.equal(boss.root.scale.y, 1, 'dying Kurogane must NOT spin-shrink (scale.y !== 1)');
    assert.equal(boss.root.scale.z, 1, 'dying Kurogane must NOT spin-shrink (scale.z !== 1)');
    assert.ok(
      Math.abs(boss.root.rotation.y - preDeathYaw) < 1e-4,
      'dying Kurogane root.rotation.y spun unexpectedly'
    );
    if (boss.dying > 0 && boss.dying < 0.45) {
      checkedMidDeath = true;
      minDeathHeadY = Math.min(minDeathHeadY, worldPos(boneMap.get('head')).y);
    }
  }
}
assert.ok(checkedMidDeath, 'did not observe late dying collapse frames');
assert.ok(
  standingHeadY - minDeathHeadY > 0.6,
  'dying kneel-collapse did not lower head cleanly: standing=' + standingHeadY.toFixed(2) + ' collapsed=' + minDeathHeadY.toFixed(2)
);
assert.ok(!boss.active && !boss.root.visible && boss.respawnT > 0, 'Kurogane did not hide cleanly after dying');
assert.equal(G.bossKills, 1);

// 7. Respawn resets pose & height cleanly
G.run = false;
raid.respawnBoss('kurogane');
near(10);
for (let i = 0; i < 30; i++) tick(1 / 60);
assertPoseFinite('respawn');
assert.ok(boss.alive && boss.active && boss.root.visible);
assert.equal(boss.hp, boss.maxHp);
assert.equal(boss.phase, 1);
assert.equal(boss.state, 'idle');
assert.equal(boss.root.scale.x, 1);
assert.equal(boss.root.scale.y, 1);
assert.equal(boss.root.scale.z, 1);
assert.equal(boss.rig.kurogane.model, model);
assert.equal(scene.getObjectById(model.id), model);
assert.ok(!scene.getObjectById(fallback.id));

const respawnBounds = measureSkinnedBounds(skins);
const respawnHeight = respawnBounds.max.y - respawnBounds.min.y;
assert.ok(Math.abs(respawnHeight - 4.75) < 0.7, 'respawned height mismatch: ' + respawnHeight.toFixed(3));
assert.ok(Math.abs(respawnBounds.min.y - boss.pos.y) < 0.45, 'respawned soles not planted: ' + respawnBounds.min.y.toFixed(3));

// 8. Clean disposal
raid.dispose();
assert.ok(!scene.getObjectById(model.id), 'Kurogane model still in scene after dispose');
assert.ok(!scene.getObjectById(boss.root.id), 'Kurogane root still in scene after dispose');
console.log(
  'PASS culling, kneel-collapse death (drop ' +
  (standingHeadY - minDeathHeadY).toFixed(2) +
  'm, no spin-shrink), respawn (' +
  respawnHeight.toFixed(2) + 'm) & disposal'
);
