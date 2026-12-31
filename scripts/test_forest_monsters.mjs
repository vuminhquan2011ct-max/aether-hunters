// node scripts/test_forest_monsters.mjs
// Full headless verification suite for the 3D GLB Forest Monster Ecosystem & Combat System
// (src/world/forest_monsters.js + models/monsters/manifest.json + 5 optimized GLBs)

import assert from 'node:assert/strict';
import { readFile, stat } from 'node:fs/promises';
import { registerHooks } from 'node:module';

const threeUrl = new URL('../src/vendor/three/build/three.module.min.js', import.meta.url);
const hooks = registerHooks({
  resolve(specifier, ctx, next) {
    return specifier === 'three' ? { url: threeUrl.href, shortCircuit: true } : next(specifier, ctx);
  }
});

const THREE = await import(threeUrl);
const { GLTFLoader } = await import('../src/vendor/three/examples/jsm/loaders/GLTFLoader.js');
const { expandedGroundY, WATER_Y } = await import('../src/world/world_map.js');
const { createRealmPortalSystem, DIMENSIONAL_REALMS } = await import('../src/world/realm_portals.js');
const {
  FOREST_MONSTER_SPECIES,
  createForestMonsterSystem,
} = await import('../src/world/forest_monsters.js');
hooks.deregister();

const EXPECTED_SPECIES = ['black_dragon', 'the_monster', 'forest_mutant', 'rachnera', 'miia'];
const SIZE_LIMITS_MB = {
  black_dragon: 3.8,
  the_monster: 3.5,
  forest_mutant: 2.2,
  rachnera: 2.2,
  miia: 2.4,
};

// 1. Source hygiene: ZERO pow( / Math.pow( in src/world/forest_monsters.js
const fmSrc = await readFile(new URL('../src/world/forest_monsters.js', import.meta.url), 'utf8');
assert.equal(/\bpow\s*\(/.test(fmSrc), false, 'src/world/forest_monsters.js must contain 0 pow( calls');
assert.equal(/\bMath\.pow\s*\(/.test(fmSrc), false, 'src/world/forest_monsters.js must contain 0 Math.pow( calls');
console.log('PASS hygiene: 0 pow( / Math.pow( in src/world/forest_monsters.js');

// 2. Unified manifest.json & on-disk GLB integrity checks
const manifestPath = new URL('../models/monsters/manifest.json', import.meta.url);
const manifest = JSON.parse(await readFile(manifestPath, 'utf8'));
assert.equal(manifest.count, 5, 'manifest.json must list 5 monster species');
assert.deepEqual(manifest.speciesOrder, EXPECTED_SPECIES, 'manifest.json speciesOrder mismatch');

const diskSizesMB = {};
for (const sp of EXPECTED_SPECIES) {
  const entry = manifest.models[sp];
  assert.ok(entry, `manifest.json missing models.${sp}`);
  const glbUrl = new URL(`../${entry.file}`, import.meta.url);
  const st = await stat(glbUrl);
  const mb = st.size / 1e6;
  diskSizesMB[sp] = Number(mb.toFixed(3));
  assert.equal(st.size, entry.bytes, `${sp} manifest bytes mismatch`);
  assert.ok(mb <= SIZE_LIMITS_MB[sp], `${sp} GLB ${mb.toFixed(3)} MB exceeds ${SIZE_LIMITS_MB[sp]} MB cap`);
  const hdr = (await readFile(glbUrl)).subarray(0, 4).toString('utf8');
  assert.equal(hdr, 'glTF', `${sp} GLB missing glTF magic header`);
}
console.log('PASS manifest & GLB files on disk:', JSON.stringify(diskSizesMB));

// 3. Headless GLTFLoader reading real GLBs from disk (keeps geometry, skeletons, weights & materials; strips image refs)
const requests = [];
class HeadlessMonsterLoader extends GLTFLoader {
  async loadAsync(relPath) {
    requests.push(relPath);
    const clean = String(relPath).replace(/^\.?\//, '');
    const source = new URL(`../${clean}`, import.meta.url);
    const bytes = Buffer.from(await readFile(source));
    const jsonLen = bytes.readUInt32LE(12);
    const end = 20 + jsonLen;
    const json = JSON.parse(bytes.subarray(20, end).toString('utf8'));
    for (const material of json.materials ?? []) {
      for (const obj of [material, material.pbrMetallicRoughness]) {
        for (const key of Object.keys(obj ?? {})) {
          if (key.endsWith('Texture')) delete obj[key];
        }
      }
    }
    const header = Buffer.from(JSON.stringify(json), 'utf8');
    assert.ok(header.length <= jsonLen, `stripped JSON header grew unexpectedly for ${relPath}`);
    bytes.fill(32, 20, end);
    header.copy(bytes, 20);
    return this.parseAsync(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.length), '');
  }

  load(url, onLoad, _onProgress, onError) {
    this.loadAsync(url).then(onLoad, onError);
  }
}

// 4. Setup headless scene, realmPortals & createForestMonsterSystem
const scene = new THREE.Scene();
const P = {
  pos: new THREE.Vector3(0, expandedGroundY(0, 0), 0),
  vel: new THREE.Vector3(),
  vy: 0,
  face: 0,
  faceT: 0,
  grounded: true,
  flying: false,
  flyBoost: false,
  flyAlt: 0,
  swimming: false,
  wading: false,
  swimFast: false,
  waterDepth: 0,
  hp: 300,
  maxHp: 300,
  dead: false,
  inv: 0,
  lvl: 10,
};
const G = { run: true, score: 0, kills: 0, crystals: 0 };
const CAM = { yaw: 0, pitch: 0.2, look: new THREE.Vector3() };

const realmPortals = createRealmPortalSystem({
  THREE,
  scene,
  P,
  G,
  CAM,
  groundY: expandedGroundY,
  WATER_Y,
  updateTerrain: () => {},
});

let xpGained = 0;
let dropsSpawned = 0;
let impactsTriggered = 0;
let dmgPopups = 0;
let burstsTriggered = 0;
let killCallbacks = 0;
let playerHurtCount = 0;

const forestMonsters = createForestMonsterSystem({
  THREE,
  GLTFLoader: HeadlessMonsterLoader,
  scene,
  P,
  G,
  realmPortals,
  bossPortals: { isInArena: () => false },
  groundY: expandedGroundY,
  WATER_Y,
  hurtPlayer: () => { playerHurtCount++; },
  burst: () => { burstsTriggered++; },
  spawnDmg: () => { dmgPopups++; },
  addShake: () => {},
  addHitStop: () => {},
  addXp: (v) => { xpGained += v; },
  spawnDrop: () => { dropsSpawned++; },
  skillFX: { impact: () => { impactsTriggered++; } },
  logMsg: () => {},
  toast: () => {},
  onMonsterKill: () => { killCallbacks++; },
});

// Simulate entering the woods before the first download finishes. The synchronous
// ticks keep the file reads pending while we exercise combat and proximity loading.
assert.equal(requests.length, 0);
const ready = forestMonsters.ready;
const startPos = P.pos.clone();
const pending = forestMonsters.monsters.find(m => m.realm === 'overworld');
P.pos.copy(pending.pos);
for (let i = 0; i < 240; i++) forestMonsters.update(1 / 60, i / 60, null, false);
assert.equal(playerHurtCount, 0);
assert.equal(forestMonsters.getStats().activeVisible, 0);
assert.equal(forestMonsters.nearestTarget(P.pos, 20), null);
assert.equal(forestMonsters.getMinimapMarkers().length, 0);
assert.equal(forestMonsters.damageInSlash(P.pos, 0, 10, Math.PI, 100, 0, true), 0);
P.pos.copy(startPos);
assert.equal(await ready, EXPECTED_SPECIES.length);
assert.equal(requests.length, EXPECTED_SPECIES.length, 'preload and proximity must share requests');
console.log('PASS no invisible combat or duplicate downloads while entering the forest');

// 5. Verify all 5 species loaded, 24 Forest Realm + 10 Overworld = 34 total, all 5 species present in BOTH forests
const stats = forestMonsters.getStats();
assert.equal(stats.loadedSpecies, 5, `expected loadedSpecies === 5, got ${stats.loadedSpecies}`);
assert.equal(stats.totalMonsters, 34, `expected totalMonsters === 34, got ${stats.totalMonsters}`);
assert.equal(stats.forestRealmCount, 24, `expected forestRealmCount === 24, got ${stats.forestRealmCount}`);
assert.equal(stats.overworldCount, 10, `expected overworldCount === 10, got ${stats.overworldCount}`);

const forestBySpecies = Object.fromEntries(EXPECTED_SPECIES.map((s) => [s, 0]));
const overworldBySpecies = Object.fromEntries(EXPECTED_SPECIES.map((s) => [s, 0]));

for (const m of forestMonsters.monsters) {
  assert.equal(m.modelLoaded, true, `monster ${m.id} failed to attach cloned GLB`);
  assert.ok(m.meshes.length >= 1, `monster ${m.id} has 0 meshes`);
  const expectedBones = FOREST_MONSTER_SPECIES[m.species].bones;
  for (const bn of expectedBones) {
    assert.ok(m.bones[bn], `monster ${m.id} missing expected semantic bone '${bn}'`);
  }
  if (m.realm === 'forest') forestBySpecies[m.species]++;
  else if (m.realm === 'overworld') overworldBySpecies[m.species]++;
}

for (const sp of EXPECTED_SPECIES) {
  assert.ok(forestBySpecies[sp] >= 1, `species ${sp} missing from Forest Realm`);
  assert.ok(overworldBySpecies[sp] >= 1, `species ${sp} missing from Overworld Shadow Forest`);
}
console.log('PASS species & population:', JSON.stringify({
  loadedSpecies: stats.loadedSpecies,
  total: stats.totalMonsters,
  forestBySpecies,
  overworldBySpecies,
}));

// Helper: assert 0 NaN/Infinity across all 34 monsters' positions, roots, bone quaternions & world matrices
function assertAllMonstersFinite(label) {
  scene.updateMatrixWorld(true);
  for (const m of forestMonsters.monsters) {
    assert.ok(
      Number.isFinite(m.pos.x) && Number.isFinite(m.pos.y) && Number.isFinite(m.pos.z),
      `non-finite pos on ${m.id} during ${label}: (${m.pos.x}, ${m.pos.y}, ${m.pos.z})`
    );
    assert.ok(Number.isFinite(m.yaw), `non-finite yaw on ${m.id} during ${label}`);
    for (let i = 0; i < 16; i++) {
      assert.ok(Number.isFinite(m.root.matrixWorld.elements[i]), `non-finite root matrixWorld on ${m.id} during ${label}`);
    }
    for (const [bn, bone] of Object.entries(m.bones)) {
      const q = bone.quaternion;
      assert.ok(
        Number.isFinite(q.x) && Number.isFinite(q.y) && Number.isFinite(q.z) && Number.isFinite(q.w),
        `non-finite quaternion on ${m.id}.${bn} during ${label}`
      );
      const qLen = Math.hypot(q.x, q.y, q.z, q.w);
      assert.ok(Math.abs(qLen - 1) < 1e-3, `unnormalized quaternion (${qLen}) on ${m.id}.${bn} during ${label}`);
      for (let i = 0; i < 16; i++) {
        assert.ok(Number.isFinite(bone.matrixWorld.elements[i]), `non-finite bone matrixWorld on ${m.id}.${bn} during ${label}`);
      }
    }
  }
}

// 6. Step update at 30 / 60 / 120 FPS in BOTH Forest Realm AND Overworld Shadow Forest
const fpsSteps = [1 / 30, 1 / 60, 1 / 120];
let simT = 0;

// 6a. Enter Forest Realm
realmPortals.enterRealm('forest');
const fDef = DIMENSIONAL_REALMS.forest;
P.pos.set(fDef.centerX, realmPortals.floorAt(fDef.centerX, fDef.centerZ + 12), fDef.centerZ + 12);

for (const dt of fpsSteps) {
  for (let i = 0; i < 12; i++) {
    simT += dt;
    realmPortals.update(dt, simT, P.pos);
    forestMonsters.update(dt, simT, 'forest', false);
  }
}
assertAllMonstersFinite('Forest Realm 30/60/120 FPS');

const forestVisibleCount = forestMonsters.monsters.filter((m) => m.realm === 'forest' && m.root.visible).length;
const overworldLeakInForest = forestMonsters.monsters.filter((m) => m.realm === 'overworld' && m.root.visible).length;
assert.ok(forestVisibleCount >= 5, `expected >= 5 visible showcase monsters in Forest Realm, got ${forestVisibleCount}`);
assert.equal(overworldLeakInForest, 0, 'Overworld monsters must stay hidden inside Forest Realm');

const forestMarkers = forestMonsters.getMinimapMarkers('forest', false);
assert.equal(forestMarkers.length, 24, `expected 24 Forest Realm minimap markers, got ${forestMarkers.length}`);
assert.ok(forestMarkers.some((mk) => mk.species === 'black_dragon' && mk.isDragon), 'black_dragon minimap marker must set isDragon=true');

// 6b. Exit to Overworld Shadow Forest
realmPortals.exitRealm({ silent: true });
P.pos.set(-65, expandedGroundY(-65, -265), -265);
for (const dt of fpsSteps) {
  for (let i = 0; i < 12; i++) {
    simT += dt;
    realmPortals.update(dt, simT, P.pos);
    forestMonsters.update(dt, simT, null, false);
  }
}
assertAllMonstersFinite('Overworld Shadow Forest 30/60/120 FPS');

const overworldVisibleCount = forestMonsters.monsters.filter((m) => m.realm === 'overworld' && m.root.visible).length;
const forestLeakInOverworld = forestMonsters.monsters.filter((m) => m.realm === 'forest' && m.root.visible).length;
assert.ok(overworldVisibleCount >= 4, `expected >= 4 visible Shadow Forest monsters near (-65,-265), got ${overworldVisibleCount}`);
assert.equal(forestLeakInOverworld, 0, 'Forest Realm monsters must stay hidden in Overworld');

const overworldMarkers = forestMonsters.getMinimapMarkers(null, false);
assert.equal(overworldMarkers.length, 10, `expected 10 Overworld Shadow Forest minimap markers, got ${overworldMarkers.length}`);

// 6c. Boss Arena isolation
forestMonsters.update(1 / 60, simT + 0.02, null, true);
assert.equal(forestMonsters.getStats().activeVisible, 0, 'all forest monsters must hide inside Boss Arena');
assert.equal(forestMonsters.getMinimapMarkers(null, true).length, 0, 'minimap markers must be empty inside Boss Arena');
console.log('PASS 30/60/120 FPS simulation & world isolation (0 NaN/Inf, Forest vis=' + forestVisibleCount + ', Overworld vis=' + overworldVisibleCount + ')');

// 7. Combat, nearestTarget, getTargetHUD, XP, drops & respawn verification (in Forest Realm)
realmPortals.enterRealm('forest');
const targetDragon = forestMonsters.monsters.find((m) => m.realm === 'forest' && m.species === 'black_dragon' && m.showcase);
assert.ok(targetDragon, 'showcase black_dragon missing');

P.pos.set(targetDragon.pos.x, targetDragon.pos.y, targetDragon.pos.z + 3.2);
P.face = Math.atan2(targetDragon.pos.x - P.pos.x, targetDragon.pos.z - P.pos.z);
simT += 1 / 60;
forestMonsters.update(1 / 60, simT, 'forest', false);

const locked = forestMonsters.nearestTarget(P.pos, 18);
assert.equal(locked, targetDragon, 'nearestTarget must lock onto closest showcase black_dragon');
const fwdLocked = forestMonsters.nearestTarget(P.pos, 18, P.face, 0.5);
assert.equal(fwdLocked, targetDragon, 'nearestTarget with yaw/minDot must lock onto black_dragon ahead');

// Non-lethal slash -> damages dragon & populates getTargetHUD()
const hpBefore = targetDragon.hp;
const hits1 = forestMonsters.damageInSlash(P.pos, P.face, 5.0, 1.2, 45, 10, false, false);
assert.ok(hits1 >= 1, `expected damageInSlash to hit black_dragon, got ${hits1}`);
assert.ok(targetDragon.hp < hpBefore && targetDragon.hp > 0, `expected non-lethal damage (${targetDragon.hp}/${hpBefore})`);
const hud1 = forestMonsters.getTargetHUD();
assert.ok(hud1 && hud1.active, 'getTargetHUD() must return active target after hit');
assert.equal(hud1.name, targetDragon.name);
assert.equal(hud1.maxHp, targetDragon.maxHp);
assert.ok(hud1.hp > 0 && hud1.hp < hud1.maxHp);

// Lethal slash -> kills dragon, grants XP, spawns Aether drop (black_dragon dropChance = 1.0), fires onMonsterKill
const xpBefore = xpGained;
const dropsBefore = dropsSpawned;
const killsBefore = killCallbacks;
const hits2 = forestMonsters.damageInSlash(P.pos, P.face, 6.0, Math.PI, 9999, 14, true, true);
assert.ok(hits2 >= 1, 'lethal damageInSlash must hit');
assert.equal(targetDragon.alive, false, 'black_dragon must be dead after lethal hit');
assert.equal(targetDragon.state, 'dying');
assert.ok(xpGained >= xpBefore + targetDragon.xp, `expected >= ${targetDragon.xp} XP gained`);
assert.ok(dropsSpawned >= dropsBefore + 1, 'expected Aether drop spawned on black_dragon kill');
assert.ok(killCallbacks >= killsBefore + 1, 'expected onMonsterKill callback invoked');
assert.ok(dmgPopups >= 2 && burstsTriggered >= 2 && impactsTriggered >= 2, 'expected combat FX callbacks');
assert.equal(forestMonsters.getTargetHUD(), null, 'getTargetHUD() must clear once target dies');

// Advance through dying + 30s respawn timer
for (let i = 0; i < 650; i++) {
  simT += 0.05;
  forestMonsters.update(0.05, simT, 'forest', false);
}
assert.equal(targetDragon.alive, true, 'dead monster must respawn cleanly after 30s');
assert.equal(targetDragon.hp, targetDragon.maxHp, 'respawned monster must restore full HP');
assertAllMonstersFinite('post-combat & respawn');
console.log(`PASS combat/HUD/drops/respawn: xp=+${xpGained}, drops=${dropsSpawned}, kills=${killCallbacks}, dmgPopups=${dmgPopups}, impacts=${impactsTriggered}`);

// 8. Clean dispose() -> 0 leftover objects in scene!
forestMonsters.dispose();
realmPortals.dispose();
assert.equal(scene.children.length, 0, `expected 0 leftover scene children after dispose(), got ${scene.children.length}`);
console.log('PASS clean dispose(): 0 leftover objects in scene');
