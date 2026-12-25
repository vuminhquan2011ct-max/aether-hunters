// node scripts/test_aetherion.mjs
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
const { ALDRICH_HEIGHT } = await import('../src/world/aldrich_rig.js');
hooks.deregister();

const ALLOWED_MODELS = [
  '/models/bosses/aldrich_aetherion.glb',
  '/models/bosses/shadowflame_samurai.glb',
  '/models/bosses/sonar_titan.glb',
  '/models/deep_sea_king_monster_form.glb',
  '/models/dragon_nemesis__the_infernal_wyrm.glb'
];

const EXPECTED_BONES = [
  'root', 'pelvis',
  'underspine_1', 'underspine_2', 'underspine_3', 'underspine_4',
  'spine', 'chest', 'neck', 'head',
  'clavicle_L', 'upperarm_L', 'forearm_L', 'hand_L',
  'clavicle_R', 'upperarm_R', 'forearm_R', 'hand_R', 'glaive',
  'tail_1', 'tail_2', 'tail_3', 'tail_4', 'tail_5', 'tail_6', 'tail_7'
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

// 1. Source shader/code hygiene check: 0 pow( / Math.pow in src/world/aldrich_rig.js
const rigSrc = await readFile(new URL('../src/world/aldrich_rig.js', import.meta.url), 'utf8');
assert.equal(/\bpow\s*\(/.test(rigSrc), false, 'src/world/aldrich_rig.js must contain 0 pow( calls');
assert.equal(/\bMath\.pow\s*\(/.test(rigSrc), false, 'src/world/aldrich_rig.js must contain 0 Math.pow calls');

const scene = new THREE.Scene();
const P = { pos: new THREE.Vector3(), vel: new THREE.Vector3(), face: 0, hp: 120, maxHp: 120, dead: false };
const G = { run: false, bossKills: 0, kills: 0, score: 0, crystals: 0 };
const raid = createBossSystem({ THREE, GLTFLoader: HeadlessLoader, scene, P, G });
raid.init();

const boss = raid.bosses.find(b => b.id === 'aetherion');
assert.ok(boss, 'missing Aetherion boss');
const fallbackBody = boss.rig.body;
const vortexRing = boss.rig.vortexRing;
assert.ok(fallbackBody, 'missing procedural Aetherion fallback body');
assert.ok(vortexRing, 'missing Aetherion vortexRing');
assert.ok(boss.modelReady instanceof Promise, 'missing Aetherion modelReady Promise');

// A sibling loader catches parse errors and resolves false to enable its fallback.
// Fail here instead of silently exercising a different model during this test.
await Promise.all(raid.bosses.filter(b => b.modelReady).map(async b => {
  assert.equal(await b.modelReady, true, `Failed to load the ${b.id} boss model`);
}));

const aldrich = boss.rig.aldrich;
const model = aldrich?.model;
assert.ok(model?.isGroup && boss.root.getObjectById(model.id) === model, 'real Aldrich model not attached to boss.root');
assert.ok(!scene.getObjectById(fallbackBody.id), 'procedural fallback body is still in the scene');
assert.equal(boss.root.getObjectById(vortexRing.id), vortexRing, 'vortexRing must remain attached to boss.root');
assert.equal(boss.hitHeight, 9.75);
assert.equal(boss.hitRadius, 4.4);
assert.equal(ALDRICH_HEIGHT, 9.75);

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
  assert.ok(!boss.culled && boss.root.visible, 'Aetherion (Aldrich) should be unculled and visible near player');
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

// 2. Visible SkinnedMeshes (5), 26/26 bound bones, CPU-skinned solid bounds (~9.75-10.14m, planted at floor)
near(14);
for (let i = 0; i < 60; i++) tick(1 / 60);

const skins = [];
model.traverseVisible(obj => {
  if (obj.isSkinnedMesh && obj.material.opacity > 0) skins.push(obj);
});
assert.equal(skins.length, 5, 'expected 5 visible SkinnedMeshes, got ' + skins.length);

const solidSkins = skins.filter(m => !m.material?.transparent && m.name !== 'Gwyndolin_Mist');
assert.equal(solidSkins.length, 4, 'expected 4 solid SkinnedMeshes, got ' + solidSkins.length);

const weaponMesh = skins.find(m => m.name === 'Aldrich_Weapon' || m.material?.name === 'aldrich_weapon_mat');
assert.ok(weaponMesh, 'missing Aldrich_Weapon SkinnedMesh');

const skeletonBones = skins[0].skeleton.bones;
assert.equal(skeletonBones.length, 26, 'expected 26 skeleton bones, got ' + skeletonBones.length);
const boneMap = new Map();
for (const name of EXPECTED_BONES) {
  const b = aldrich.bones?.[name] || skeletonBones.find(x => x.name === name);
  assert.ok(b && b.isBone, 'missing bound bone: ' + name);
  boneMap.set(name, b);
}
const stats = aldrich.getStats();
assert.equal(stats.bonesBound, 26, 'expected stats.bonesBound === 26');

const idleBounds = measureSkinnedBounds(solidSkins);
const idleHeight = idleBounds.max.y - idleBounds.min.y;
assert.ok(
  idleHeight >= 9.0 && idleHeight <= 11.2,
  'unexpected posed solid height (expected ~9.75-10.14m): ' + idleHeight.toFixed(3)
);
assert.ok(
  Math.abs(idleBounds.min.y - boss.pos.y) < 0.6,
  'solid minY not planted near boss.pos.y: minY=' + idleBounds.min.y.toFixed(3) + ' floor=' + boss.pos.y.toFixed(3)
);

const glaiveTip = aldrich.getWorldGlaiveTip(new THREE.Vector3());
assert.ok(
  Number.isFinite(glaiveTip.x) && Number.isFinite(glaiveTip.y) && Number.isFinite(glaiveTip.z),
  'getWorldGlaiveTip returned non-finite coordinates'
);
assert.ok(
  glaiveTip.distanceTo(boss.pos) > 2.0 && glaiveTip.distanceTo(boss.pos) < 16.0,
  'unexpected world glaive tip distance from boss.pos: ' + glaiveTip.distanceTo(boss.pos).toFixed(2)
);

// Measure rigid glaive span between its two farthest vertices to verify zero deformation during combat
function measureGlaiveSpan() {
  const posAttr = weaponMesh.geometry.attributes.position;
  let minIdx = 0, maxIdx = 0;
  let minY = Infinity, maxY = -Infinity;
  for (let i = 0; i < posAttr.count; i++) {
    const y = posAttr.getY(i);
    if (y < minY) { minY = y; minIdx = i; }
    if (y > maxY) { maxY = y; maxIdx = i; }
  }
  return [minIdx, maxIdx];
}
const [glaiveIdxA, glaiveIdxB] = measureGlaiveSpan();
const _vA = new THREE.Vector3();
const _vB = new THREE.Vector3();
const getGlaiveWorldSpan = () => {
  weaponMesh.getVertexPosition(glaiveIdxA, _vA).applyMatrix4(weaponMesh.matrixWorld);
  weaponMesh.getVertexPosition(glaiveIdxB, _vB).applyMatrix4(weaponMesh.matrixWorld);
  return _vA.distanceTo(_vB);
};
const restGlaiveSpan = getGlaiveWorldSpan();
assert.ok(restGlaiveSpan > 6.0 && restGlaiveSpan < 11.0, 'unexpected glaive span: ' + restGlaiveSpan.toFixed(3));

console.log(
  'PASS real Aldrich (Aetherion) mesh: 5 SkinnedMeshes, 26/26 bones, 0 pow(, solidHeight',
  idleHeight.toFixed(2) + 'm, solidMinY',
  idleBounds.min.y.toFixed(2) + 'm (floor ' + boss.pos.y.toFixed(2) + 'm), glaiveSpan',
  restGlaiveSpan.toFixed(2) + 'm'
);

// 3. Tall-boss melee slash vertical hitbox (ground y=0, mid-air y=7, miss y=15 and y=-8)
function slash(y, damage = 10, pow = 10) {
  const pos = boss.pos.clone();
  pos.y += y;
  pos.z += 6.5;
  return raid.damageBossesInSlash(pos, Math.PI, 3.0, 1.25, damage, pow);
}
assert.equal(slash(15), 0, 'hit far above Aldrich crown (y=15)');
assert.equal(slash(-8), 0, 'hit far below Aldrich arena (y=-8)');
assert.equal(boss.hp, boss.maxHp);
assert.equal(slash(7), 1, 'mid-air slash (y=7) missed 9.75m Aldrich');
const hpAfterAir = boss.hp;
assert.ok(hpAfterAir < boss.maxHp);
assert.equal(slash(0), 1, 'ground slash (y=0) missed Aldrich');
assert.ok(boss.hp < hpAfterAir);
console.log('PASS tall-boss melee slash vertical hitbox (hits y=0 & y=7, misses y=15 & y=-8)');

// 4. Exercise ALL 3 Phases & ALL 5 attacks across 30/60/120 FPS with 0 NaN/Inf + serpentine tail slither & rigid glaive motion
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
const tailNames = ['tail_1', 'tail_2', 'tail_3', 'tail_4', 'tail_5', 'tail_6', 'tail_7'];
const fpsSteps = [1 / 60, 1 / 30, 1 / 120];

// 4a. Engage & test active serpentine tail slither in 'pursue'
G.run = true;
boss.hp = boss.maxHp;
boss.phase = 1;
boss.state = 'idle';
boss.engaged = false;
boss.pos.set(boss.homeX, boss.pos.y, boss.homeZ);
P.pos.set(boss.homeX, boss.pos.y, boss.homeZ + 18);
tick(1 / 60);
assert.equal(boss.state, 'pursue', 'Aetherion did not enter pursue when player entered arena');
const pursueStartPos = boss.pos.clone();
const tailRest = tailNames.map(n => boneMap.get(n).quaternion.clone());
let maxTailSlitherAngle = 0;
for (let i = 0; i < 45; i++) {
  const dt = fpsSteps[i % fpsSteps.length];
  P.pos.set(boss.homeX, boss.pos.y, boss.homeZ + 18);
  tick(dt);
  assertPoseFinite('pursue');
  tailNames.forEach((n, idx) => {
    maxTailSlitherAngle = Math.max(maxTailSlitherAngle, tailRest[idx].angleTo(boneMap.get(n).quaternion));
  });
}
assert.ok(boss.pos.distanceTo(pursueStartPos) > 0.3, 'Aetherion did not advance during pursue');
assert.ok(maxTailSlitherAngle > 0.08, 'serpentine tail frozen during pursue: ' + maxTailSlitherAngle.toFixed(4));

// 4b. Trigger Phase 1 -> Phase 2 (<= 60% HP) and step through phase_shift
boss.hp = Math.floor(boss.maxHp * 0.6) + 1;
assert.equal(slash(0, 30, 10), 1);
assert.equal(boss.state, 'phase_shift', 'did not enter phase_shift for Phase 2');
assert.equal(boss.phase, 2, 'did not advance to Phase 2');
for (let i = 0; i < 85; i++) {
  tick(fpsSteps[i % fpsSteps.length]);
  assertPoseFinite('phase_shift_p2');
}
assert.notEqual(boss.state, 'phase_shift', 'Aetherion stayed stuck in Phase 2 phase_shift');

// 4c. Trigger Phase 2 -> Phase 3 (<= 25% HP) and step through phase_shift
boss.hp = Math.floor(boss.maxHp * 0.25) + 1;
assert.equal(slash(0, 30, 10), 1);
assert.equal(boss.state, 'phase_shift', 'did not enter phase_shift for Phase 3');
assert.equal(boss.phase, 3, 'did not advance to Phase 3');
for (let i = 0; i < 85; i++) {
  tick(fpsSteps[i % fpsSteps.length]);
  assertPoseFinite('phase_shift_p3');
}
assert.notEqual(boss.state, 'phase_shift', 'Aetherion stayed stuck in Phase 3 phase_shift');

// 4d. Cycle ALL 5 attacks (void_starfall, astral_breath, gravity_supernova, dive_bomb, void_cataclysm) across 30/60/120 FPS
const seenAttacks = new Set();
const trackBoneNames = ['upperarm_R', 'forearm_R', 'hand_R', 'glaive', 'upperarm_L', 'underspine_2', 'chest', 'head'];
const attackRest = trackBoneNames.map(n => boneMap.get(n).quaternion.clone());
const attackMaxAngle = trackBoneNames.map(() => 0);
let maxTipDisplacement = 0;
let maxGlaiveSpanErr = 0;
let sawVortexActive = false;
const initTipLocal = aldrich.getWorldGlaiveTip(new THREE.Vector3()).sub(boss.pos);

const schedule = [
  { fps: 60, secs: 11 },
  { fps: 30, secs: 11 },
  { fps: 120, secs: 11 }
];
for (const seg of schedule) {
  const steps = Math.ceil(seg.secs * seg.fps);
  const dt = 1 / seg.fps;
  for (let i = 0; i < steps; i++) {
    P.hp = P.maxHp;
    P.dead = false;
    P.pos.set(boss.homeX, boss.pos.y, boss.homeZ + 10);
    tick(dt);
    if (boss.state === 'attack') seenAttacks.add(boss.attackId);
    if (boss.vortexActive) {
      assert.equal(vortexRing.visible, true, 'vortexRing must be visible while boss.vortexActive is true');
      sawVortexActive = true;
    }
    assertPoseFinite(boss.state + ':' + boss.attackId + '@' + seg.fps + 'fps');
    trackBoneNames.forEach((n, idx) => {
      attackMaxAngle[idx] = Math.max(attackMaxAngle[idx], attackRest[idx].angleTo(boneMap.get(n).quaternion));
    });
    tailNames.forEach((n, idx) => {
      maxTailSlitherAngle = Math.max(maxTailSlitherAngle, tailRest[idx].angleTo(boneMap.get(n).quaternion));
    });
    const curTipLocal = aldrich.getWorldGlaiveTip(new THREE.Vector3()).sub(boss.pos);
    maxTipDisplacement = Math.max(maxTipDisplacement, curTipLocal.distanceTo(initTipLocal));
    if (i % 10 === 0) {
      maxGlaiveSpanErr = Math.max(maxGlaiveSpanErr, Math.abs(getGlaiveWorldSpan() - restGlaiveSpan));
    }
  }
}
assert.deepEqual(
  seenAttacks,
  new Set(['void_starfall', 'astral_breath', 'gravity_supernova', 'dive_bomb', 'void_cataclysm']),
  'missing Aetherion attacks: ' + [...seenAttacks].join(', ')
);
assert.ok(sawVortexActive, 'never observed gravity_supernova vortexActive ring');
assert.ok(
  attackMaxAngle[0] > 0.2 && (attackMaxAngle[3] > 0.08 || maxTipDisplacement > 1.2),
  'glaive/arm frozen during attacks: upperarm_R=' + attackMaxAngle[0].toFixed(3) +
  ' glaive=' + attackMaxAngle[3].toFixed(3) + ' tipDisp=' + maxTipDisplacement.toFixed(2)
);
assert.ok(
  maxGlaiveSpanErr < 1e-3,
  'glaive deformed non-rigidly during combat: spanErr=' + maxGlaiveSpanErr.toFixed(5)
);

// 4e. Staggered state across 30/60/120 FPS (staggeredT = 3.5s)
assert.equal(slash(0, 10, 300), 1);
assert.equal(boss.state, 'staggered');
for (let i = 0; i < 260; i++) {
  tick(fpsSteps[i % fpsSteps.length]);
  assertPoseFinite('staggered');
  if (boss.state !== 'staggered') break;
}
assert.notEqual(boss.state, 'staggered', 'Aetherion did not recover from staggered');
console.log(
  'PASS all 3 phases, states & 5 attacks across 30/60/120 FPS (tailSlither=' +
  maxTailSlitherAngle.toFixed(2) + 'rad, armR=' +
  attackMaxAngle[0].toFixed(2) + 'rad, glaiveTipDisp=' +
  maxTipDisplacement.toFixed(2) + 'm, rigidErr=' +
  maxGlaiveSpanErr.toExponential(1) + ', 0 NaN/Inf)'
);

// 5. Distance culling check
P.pos.set(1000, 0, 1000);
tick(1 / 60);
assert.ok(boss.culled && !boss.root.visible, 'Aetherion should cull at >180m');
assert.equal(slash(0), 0, 'culled Aetherion should not be hittable');

// 6. Dying serpentine deity collapse (NO spin-shrink!) -> hide -> respawnBoss('aetherion') -> dispose
G.run = false;
boss.state = 'idle';
boss.attackId = '';
boss.engaged = false;
near(14);
for (let i = 0; i < 45; i++) tick(1 / 60);
const standingHeadY = worldPos(boneMap.get('head')).y;
const preDeathYaw = boss.root.rotation.y;

assert.equal(slash(0, 1e5, 10), 1);
assert.ok(boss.dead && boss.dying > 0 && boss.state === 'dead', 'Aetherion did not enter dying state');

let minDeathHeadY = standingHeadY;
let checkedMidDeath = false;
for (let i = 0; i < 3 * 60; i++) {
  const wasDying = boss.dying > 0;
  tick(1 / 60);
  if (wasDying) {
    assertPoseFinite('dying');
    assert.equal(boss.root.scale.x, 1, 'dying Aetherion must NOT spin-shrink (scale.x !== 1)');
    assert.equal(boss.root.scale.y, 1, 'dying Aetherion must NOT spin-shrink (scale.y !== 1)');
    assert.equal(boss.root.scale.z, 1, 'dying Aetherion must NOT spin-shrink (scale.z !== 1)');
    assert.ok(
      Math.abs(boss.root.rotation.y - preDeathYaw) < 1e-4,
      'dying Aetherion root.rotation.y spun unexpectedly'
    );
    if (boss.dying > 0 && boss.dying < 0.45) {
      checkedMidDeath = true;
      minDeathHeadY = Math.min(minDeathHeadY, worldPos(boneMap.get('head')).y);
    }
  }
}
assert.ok(checkedMidDeath, 'did not observe late dying collapse frames');
assert.ok(
  standingHeadY - minDeathHeadY > 0.8,
  'dying serpentine collapse did not lower head cleanly: standing=' + standingHeadY.toFixed(2) + ' collapsed=' + minDeathHeadY.toFixed(2)
);
assert.ok(!boss.active && !boss.root.visible && boss.respawnT > 0, 'Aetherion did not hide cleanly after dying');
assert.equal(G.bossKills, 1);

// 7. Respawn resets pose & upright height cleanly
G.run = false;
raid.respawnBoss('aetherion');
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
assert.equal(boss.rig.aldrich.model, model);
assert.equal(scene.getObjectById(model.id), model);
assert.ok(!scene.getObjectById(fallbackBody.id));
assert.equal(boss.root.getObjectById(vortexRing.id), vortexRing);

const respawnBounds = measureSkinnedBounds(solidSkins);
const respawnHeight = respawnBounds.max.y - respawnBounds.min.y;
assert.ok(respawnHeight >= 9.0 && respawnHeight <= 11.2, 'respawned height mismatch: ' + respawnHeight.toFixed(3));
assert.ok(Math.abs(respawnBounds.min.y - boss.pos.y) < 0.6, 'respawned solid minY not planted: ' + respawnBounds.min.y.toFixed(3));

// 8. Clean disposal
raid.dispose();
assert.ok(!scene.getObjectById(model.id), 'Aldrich model still in scene after dispose');
assert.ok(!scene.getObjectById(boss.root.id), 'Aetherion root still in scene after dispose');
console.log(
  'PASS culling, serpentine collapse death (drop ' +
  (standingHeadY - minDeathHeadY).toFixed(2) +
  'm, no spin-shrink), respawn (' +
  respawnHeight.toFixed(2) + 'm) & disposal'
);
