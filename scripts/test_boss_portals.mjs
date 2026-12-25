// node scripts/test_boss_portals.mjs
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { registerHooks } from 'node:module';

const threeUrl = new URL('../src/vendor/three/build/three.module.min.js', import.meta.url);
const hooks = registerHooks({
  resolve(specifier, ctx, next) {
    return specifier === 'three' ? { url: threeUrl.href, shortCircuit: true } : next(specifier, ctx);
  }
});

const THREE = await import(threeUrl);
const { BOSS_ARENAS, expandedGroundY, WATER_Y } = await import('../src/world/world_map.js');
const { PRIVATE_BOSS_ARENAS, createBossPortalSystem } = await import('../src/world/boss_portals.js');
const { createBossSystem } = await import('../src/world/bosses.js');
hooks.deregister();

const BOSS_IDS = ['kurogane', 'leviathan', 'titan', 'ignis', 'aetherion'];

// 1. Source shader/code hygiene check: 0 pow( / Math.pow( in boss_portals.js
const portalSrc = await readFile(new URL('../src/world/boss_portals.js', import.meta.url), 'utf8');
assert.equal(/\bpow\s*\(/.test(portalSrc), false, 'src/world/boss_portals.js must contain 0 pow( calls');
assert.equal(/\bMath\.pow\s*\(/.test(portalSrc), false, 'src/world/boss_portals.js must contain 0 Math.pow( calls');
console.log('PASS shader hygiene: 0 pow( / Math.pow( in src/world/boss_portals.js');

// Setup headless scene, player & callbacks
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
  hp: 200,
  maxHp: 200,
  dead: false,
  inv: 0,
  lvl: 10,
  atkBonus: 20,
  combo: 0
};
const G = { run: true, score: 0, kills: 0, crystals: 0, bossKills: 0 };
const CAM = { yaw: 0, pitch: 0.2, look: new THREE.Vector3() };

let terrainUpdates = 0;
let enterCount = 0;
let exitCount = 0;
let bossSys = null;

const bossPortals = createBossPortalSystem({
  THREE,
  scene,
  BOSS_ARENAS,
  P,
  G,
  CAM,
  groundY: expandedGroundY,
  WATER_Y,
  updateTerrain: () => { terrainUpdates++; },
  onEnterArena: (bossId) => {
    enterCount++;
    bossSys?.onArenaEntered?.(bossId);
  },
  onExitArena: (bossId, opts) => {
    exitCount++;
    bossSys?.onArenaExited?.(bossId, opts);
  }
});

bossSys = createBossSystem({
  THREE,
  scene,
  BOSS_ARENAS,
  bossPortals,
  P,
  G,
  CAM,
  groundY: expandedGroundY,
  WATER_Y
});
bossSys.init();

let simTime = 0;
function tick(dt = 1 / 60) {
  simTime += dt;
  bossPortals.update(dt, simTime, P.pos, bossSys.bosses);
  bossSys.update(dt, simTime);
  scene.updateMatrixWorld(true);
}

function assertSceneFinite(label) {
  scene.updateMatrixWorld(true);
  const tmpMat = new THREE.Matrix4();
  scene.traverse((obj) => {
    for (let i = 0; i < 16; i++) {
      assert.ok(Number.isFinite(obj.matrixWorld.elements[i]), `NaN/Inf in matrixWorld of ${obj.name || obj.type} during ${label}`);
    }
    if (obj.isInstancedMesh) {
      for (let idx = 0; idx < obj.count; idx++) {
        obj.getMatrixAt(idx, tmpMat);
        for (let k = 0; k < 16; k++) {
          assert.ok(Number.isFinite(tmpMat.elements[k]), `NaN/Inf in InstancedMesh ${obj.name || 'IM'}[${idx}] during ${label}`);
        }
      }
    }
  });
}

// 2. Assert initial state: 5 Overworld Portal Gates at BOSS_ARENAS[i].{x, z},
//    all 5 Private Arenas hidden at x >= 2400, floorY === 120.0, all 5 bosses culled/hidden!
assert.equal(bossPortals.portals.length, 5, 'expected 5 boss portals');
assert.equal(bossPortals.isInArena(), false, 'must start outside private arenas');
assert.equal(bossPortals.getActiveArena(), null, 'active arena must be null initially');
assert.equal(bossPortals.getAtmosphereOverride(), null, 'atmosphere override must be null in overworld');

for (const id of BOSS_IDS) {
  const ow = BOSS_ARENAS.find((a) => a.id === id || a.bossId === id);
  assert.ok(ow, `missing BOSS_ARENAS entry for ${id}`);
  const p = bossPortals.portals.find((x) => x.id === id);
  assert.ok(p, `missing portal entry for ${id}`);
  assert.equal(p.overworldX, ow.x, `${id} portal overworldX mismatch`);
  assert.equal(p.overworldZ, ow.z, `${id} portal overworldZ mismatch`);
  assert.equal(p.arenaGroup.visible, false, `${id} private arena must start hidden`);
  assert.ok(p.arena.x >= 2400, `${id} private arena x must be >= 2400`);
  assert.equal(p.arena.floorY, 120.0, `${id} private arena floorY must be 120.0`);

  const boss = bossSys.bosses.find((b) => b.id === id);
  assert.ok(boss, `missing boss instance for ${id}`);
  assert.equal(boss.inPrivateArena, true, `${id} boss must have inPrivateArena === true`);
  assert.equal(boss.portalX, ow.x, `${id} boss portalX mismatch`);
  assert.equal(boss.portalZ, ow.z, `${id} boss portalZ mismatch`);
  assert.equal(boss.culled, true, `${id} boss must start culled in overworld`);
  assert.equal(boss.root.visible, false, `${id} boss must start hidden in overworld`);
}

// Verify overworld markers point to Overworld Portal Gates
const owMarkers = bossSys.getBossMarkers();
assert.equal(owMarkers.length, 5);
for (const id of BOSS_IDS) {
  const ow = BOSS_ARENAS.find((a) => a.id === id);
  const mk = owMarkers.find((m) => m.id === id);
  assert.equal(mk.x, ow.x, `${id} marker x must match overworld portal`);
  assert.equal(mk.z, ow.z, `${id} marker z must match overworld portal`);
  assert.equal(mk.homeX, ow.x);
  assert.equal(mk.homeZ, ow.z);
}
tick();
assertSceneFinite('initial overworld');
console.log('PASS initial state: 5 Overworld Portal Gates + 5 hidden Private Arenas (x>=2400, y=120) + 5 culled bosses');

// 3. teleportToBoss('kurogane') places Kaito ~7.5m in front of Kurogane's Overworld Portal Gate
const tpBoss = bossSys.teleportToBoss('kurogane');
assert.ok(tpBoss && tpBoss.id === 'kurogane');
assert.equal(bossPortals.isInArena(), false, 'default teleportToBoss must stop at Overworld Portal Gate');
const kPortal = bossPortals.getPortalPos('kurogane');
const distToGate = Math.hypot(P.pos.x - kPortal.x, P.pos.z - kPortal.z);
assert.ok(Math.abs(distToGate - 7.5) < 0.25, `expected ~7.5m from Kurogane portal gate, got ${distToGate.toFixed(2)}m`);
assert.equal(bossPortals.getInteractPrompt(P.pos), null, 'too far at 7.5m for [E] prompt');

// Walk up in front of Kurogane's Overworld Portal Gate -> [E] prompt appears
P.pos.set(kPortal.x, kPortal.y, kPortal.z + 3.2);
const enterPrompt = bossPortals.getInteractPrompt(P.pos);
assert.equal(
  enterPrompt,
  '[E] Bước vào Đấu Trường · Kiếm Thánh Hắc Ám · Kurogane',
  `unexpected enter prompt: ${enterPrompt}`
);
console.log('PASS overworld portal approach & [E] prompt:', enterPrompt);

// 4. interact(P.pos) enters Kurogane's Private Arena (Huyết Nguyệt Cổ Điện)
assert.equal(bossPortals.interact(P.pos), true, 'interact at Kurogane portal must return true');
assert.equal(bossPortals.isInArena(), true);
const activeArena = bossPortals.getActiveArena();
assert.ok(activeArena && activeArena.id === 'kurogane' && activeArena.name === 'Huyết Nguyệt Cổ Điện');
assert.ok(bossPortals.getAtmosphereOverride() !== null, 'atmosphere override must be active inside arena');
assert.equal(bossPortals.floorAt(P.pos.x, P.pos.z), 120.0, 'floorAt inside Kurogane arena must be 120.0');

tick();

// ONLY Kurogane's arena and Kurogane boss visible; the other 4 arenas and bosses remain hidden!
for (const p of bossPortals.portals) {
  assert.equal(p.arenaGroup.visible, p.id === 'kurogane', `arena ${p.id} visibility mismatch`);
}
for (const b of bossSys.bosses) {
  if (b.id === 'kurogane') {
    assert.equal(b.culled, false, 'Kurogane must be unculled inside private arena');
    assert.equal(b.root.visible, true, 'Kurogane must be visible inside private arena');
    assert.equal(b.pos.y, 120.0, `Kurogane boss.pos.y expected 120.0, got ${b.pos.y}`);
  } else {
    assert.equal(b.culled, true, `${b.id} must remain culled while fighting Kurogane`);
    assert.equal(b.root.visible, false, `${b.id} must remain hidden while fighting Kurogane`);
  }
}

// Verify collide(P.pos) clamps strictly inside r < 30 and y >= 120.0
const testPos = new THREE.Vector3(activeArena.x + 85, 110, activeArena.z - 60);
assert.equal(bossPortals.collide(testPos, 0.45), true, 'collide must clamp far-out position');
const clampedR = Math.hypot(testPos.x - activeArena.x, testPos.z - activeArena.z);
assert.ok(clampedR < activeArena.radius, `clamped radius ${clampedR.toFixed(2)} must be < ${activeArena.radius}`);
assert.ok(testPos.y >= 120.0, `clamped y ${testPos.y} must be >= 120.0`);

// Combat slash deals real damage & Kurogane attacks land at y >= 120.0!
const kuroBoss = bossSys.bosses.find((b) => b.id === 'kurogane');
const hpBefore = kuroBoss.hp;
P.pos.set(kuroBoss.pos.x, 120.0, kuroBoss.pos.z + 3.2);
const hits = bossSys.damageBossesInSlash(P.pos, Math.PI, 4.0, 1.4, 80, 16, false, false);
assert.equal(hits, 1, 'slash must hit Kurogane in private arena');
assert.ok(kuroBoss.hp < hpBefore, 'Kurogane HP must decrease after slash');

// Step combat for ~4 seconds so Kurogane launches telegraphed attacks and verify FX Y >= 120.0
const fxRoot = scene.getObjectByName('RaidBossFXPool');
assert.ok(fxRoot, 'RaidBossFXPool missing from scene');
let observedFxAt120 = 0;
for (let step = 0; step < 240; step++) {
  P.hp = P.maxHp;
  P.dead = false;
  tick(1 / 60);
  for (const child of fxRoot.children) {
    if (!child.visible) continue;
    assert.ok(
      child.position.y >= 119.5 && child.position.y <= 160,
      `boss attack FX landed off private arena floor: y=${child.position.y.toFixed(2)}`
    );
    observedFxAt120++;
  }
}
assert.ok(observedFxAt120 > 0, 'expected Kurogane to spawn active attack FX at y=120.0 during combat');
assertSceneFinite('Kurogane private arena combat');
console.log(`PASS Kurogane private arena combat: dmg ${hpBefore}->${kuroBoss.hp}, ${observedFxAt120} FX frames verified at y>=120.0`);

// 5. Walk to Return Portal -> [E] prompt -> interact returns cleanly to overworld!
const kEntry = bossPortals.portals.find((p) => p.id === 'kurogane');
P.pos.set(kEntry.returnPos.x, 120.0, kEntry.returnPos.z - 2.0);
const exitPrompt = bossPortals.getInteractPrompt(P.pos);
assert.equal(exitPrompt, '[E] Rời Đấu Trường · Trở Về Thế Giới Mở', `unexpected exit prompt: ${exitPrompt}`);
assert.equal(bossPortals.interact(P.pos), true, 'interact at Return Portal must return true');
assert.equal(bossPortals.isInArena(), false, 'must be back in overworld after exiting Return Portal');
assert.equal(bossPortals.getActiveArena(), null);
assert.equal(bossPortals.getAtmosphereOverride(), null);
tick();
for (const p of bossPortals.portals) {
  assert.equal(p.arenaGroup.visible, false, `${p.id} arena must be hidden after exit`);
}
for (const b of bossSys.bosses) {
  assert.equal(b.culled, true, `${b.id} boss must be culled after exit`);
  assert.equal(b.root.visible, false, `${b.id} boss must be hidden after exit`);
}
const distOutsideAfterExit = Math.hypot(P.pos.x - kPortal.x, P.pos.z - kPortal.z);
assert.ok(distOutsideAfterExit >= 7.0 && distOutsideAfterExit <= 10.5, `unexpected return distance from portal: ${distOutsideAfterExit.toFixed(2)}m`);
console.log('PASS Return Portal exit back to overworld cleanly');

// 6. Repeat enter/exit + grounding + combat isolation across ALL 5 bosses (including leviathan at y=120.0!)
for (const id of BOSS_IDS) {
  // Test direct entry API as well
  const entered = bossSys.teleportToBoss(id, { direct: true });
  assert.ok(entered && entered.id === id, `direct teleportToBoss failed for ${id}`);
  assert.equal(bossPortals.isInArena(), true);
  assert.equal(bossPortals.getActiveArena()?.id, id);

  const expectedArena = PRIVATE_BOSS_ARENAS[id];
  assert.equal(bossPortals.floorAt(P.pos.x, P.pos.z), 120.0, `${id} floorAt must be 120.0`);
  assert.equal(P.pos.y, 120.0, `${id} player spawn y must be 120.0`);

  tick(1 / 60);
  const b = bossSys.bosses.find((x) => x.id === id);
  assert.equal(b.culled, false, `${id} boss must be unculled inside its arena`);
  assert.equal(b.root.visible, true, `${id} boss must be visible inside its arena`);
  assert.equal(b.pos.y, 120.0, `${id} boss.pos.y must be 120.0 (got ${b.pos.y})`);

  for (const other of bossSys.bosses) {
    if (other.id !== id) {
      assert.equal(other.culled, true, `${other.id} must stay culled inside ${id} arena`);
      assert.equal(other.root.visible, false, `${other.id} must stay hidden inside ${id} arena`);
    }
  }
  for (const p of bossPortals.portals) {
    assert.equal(p.arenaGroup.visible, p.id === id, `only ${id} arenaGroup should be visible`);
  }

  // Clamp check
  const edgeProbe = new THREE.Vector3(expectedArena.x + 100, 115, expectedArena.z + 100);
  assert.equal(bossPortals.collide(edgeProbe, 0.45), true);
  assert.ok(Math.hypot(edgeProbe.x - expectedArena.x, edgeProbe.z - expectedArena.z) < expectedArena.radius);
  assert.ok(edgeProbe.y >= 120.0);

  // Brief combat tick + NaN check
  for (let i = 0; i < 15; i++) {
    P.hp = P.maxHp;
    P.dead = false;
    tick(1 / 60);
  }
  assertSceneFinite(`${id} arena`);

  // Clean exit via exitBossArena
  const prevId = bossSys.exitBossArena();
  assert.equal(prevId, id);
  assert.equal(bossPortals.isInArena(), false);
  tick(1 / 60);
  assert.equal(b.culled, true, `${id} boss must re-cull after exitBossArena`);
  assert.equal(b.root.visible, false, `${id} boss must hide after exitBossArena`);
}
assert.ok(enterCount >= 6 && exitCount >= 6, `expected enter/exit callbacks to fire (enter=${enterCount}, exit=${exitCount})`);
console.log(`PASS all 5 boss arenas enter/exit/grounding/isolation (0 NaN, enterCb=${enterCount}, exitCb=${exitCount}, terrainUpdates=${terrainUpdates})`);

// 7. Clean dispose()
bossSys.dispose();
bossPortals.dispose();
assert.equal(scene.children.length, 0, `expected empty scene after dispose(), found ${scene.children.length} leftover children`);
console.log('PASS clean dispose(): 0 leftover objects in scene');
