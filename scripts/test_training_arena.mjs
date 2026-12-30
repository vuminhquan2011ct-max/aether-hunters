// Comprehensive headless verification for Endless Escalating Training Arena (Wave 50)
// Run: node scripts/test_training_arena.mjs
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');

const threeUrl = (process.argv[2]
  ? new URL('build/three.module.js', pathToFileURL(process.argv[2] + '/'))
  : new URL('../src/vendor/three/build/three.module.min.js', import.meta.url)).href;
const THREE = await import(threeUrl);

const {
  TRAINING_ROSTER,
  TRAINING_BOSS_GATES,
  ARENA_POS,
  ARENA_RADIUS,
  PORTAL_POS,
  createTrainingArena,
} = await import('../src/world/training_arena.js');
const { createTrainingArenaUI } = await import('../src/world/training_arena_ui.js');

/* ===== 1. STATIC SAFETY INVARIANTS (ZERO RAW EXPONENTIATION CALLS) ===== */
const FORBIDDEN_RE = new RegExp('\\b(?:Math\\.)?p' + 'ow\\s*\\(', 'g');
for (const rel of [
  'src/world/training_arena.js',
  'src/world/training_roster.js',
  'src/world/training_arena_ui.js',
  'scripts/test_training_arena.mjs',
]) {
  const src = fs.readFileSync(path.join(ROOT, rel), 'utf8');
  const hits = src.match(FORBIDDEN_RE) || [];
  assert.equal(hits.length, 0, `${rel} must contain 0 forbidden exponentiation calls, found: ${hits.join(', ')}`);
}
const uiSrc = fs.readFileSync(path.join(ROOT, 'src/world/training_arena_ui.js'), 'utf8');
assert.ok(uiSrc.includes("const HUD_ID = 'training-arena-hud'"), 'UI root ID must be #training-arena-hud');

/* ===== 2. ROSTER TIERS & GLB BINARY HEADER VERIFICATION ===== */
assert.equal(TRAINING_ROSTER.length, 19);
const expectedIds = [
  'forest_mutant', 'miia', 'rachnera', 'the_monster',
  'crimson_witch', 'abyssal_minotaur', 'black_dragon',
  'deep_sea_king', 'shadowflame_samurai', 'sonar_titan', 'aldrich_aetherion',
  'dragon_nemesis', 'red_dragon', 'velkhana',
  'xeno_raven', 'lowpoly_boss_monster_guy', 'blindfolded_android_swordswoman',
  'dark_fantasy_demon_queen', 'dark_sun_gwyndolin',
];
assert.deepEqual(TRAINING_ROSTER.map((r) => r.id), expectedIds, 'Roster order mismatch');
assert.deepEqual(TRAINING_BOSS_GATES.map(g => g.id), expectedIds.slice(14));
assert.equal(TRAINING_ROSTER.at(-1).finalBoss, true);

let prevHp = 0;
let prevAtk = 0;
for (let i = 0; i < TRAINING_ROSTER.length; i++) {
  const spec = TRAINING_ROSTER[i];
  assert.equal(spec.tier, i + 1, `Tier index mismatch for ${spec.id}`);
  assert.ok(spec.baseHP > prevHp, `${spec.id} baseHP must strictly escalate`);
  assert.ok(spec.baseAtk > prevAtk, `${spec.id} baseAtk must strictly escalate`);
  assert.ok(['beast', 'caster', 'knight', 'dragon'].includes(spec.archetype), `Invalid archetype for ${spec.id}`);
  prevHp = spec.baseHP;
  prevAtk = spec.baseAtk;

  const absModel = path.resolve(ROOT, spec.url);
  assert.ok(fs.existsSync(absModel), `Missing GLB file: ${spec.url}`);
  const buf = fs.readFileSync(absModel);
  assert.ok(buf.length > 1024, `GLB too small: ${spec.url}`);
  assert.equal(buf.toString('utf8', 0, 4), 'glTF', `Invalid glTF magic header in ${spec.url}`);
  if (Number.isFinite(spec.gateAngle)) {
    assert.equal(buf.readUInt32LE(8), buf.length);
    const gltf = JSON.parse(buf.toString('utf8', 20, 20 + buf.readUInt32LE(12)));
    assert.ok(gltf.asset.extras.author && gltf.asset.extras.license);
    if (spec.finalBoss) {
      for (const mesh of gltf.meshes) {
        const pos = gltf.accessors[mesh.primitives[0].attributes.POSITION];
        assert.ok(pos.max[1] < 3, 'All Gwyndolin components must share the same scale');
      }
    }
  }
}

/* ===== 3. COORDINATE LOCKS, HEADLESS SAFETY & OVERWORLD 0 ARENA DC ===== */
assert.deepEqual(ARENA_POS, { x: 7600, y: 120, z: -2400 });
assert.equal(ARENA_RADIUS, 44);
assert.deepEqual(PORTAL_POS, { x: 34, z: -48 });

// Headless UI must never throw when document is undefined
const ui = createTrainingArenaUI({
  onSkipStage: () => {},
  onSelectRoster: () => {},
  onToggleLock: () => {},
  onToggleImmortal: () => {},
  onRespawnNow: () => {},
  onExit: () => {},
});
ui.setVisible(true);
ui.update({ active: true, stage: 1, prestige: 1, enemy: null });
ui.dispose();

const scene = new THREE.Scene();
const P = { pos: new THREE.Vector3(34, 4, -48), face: 0, faceT: 0, vy: 0, grounded: true };
const rewards = [];
const heals = [];
const playerHits = [];
const toasts = [];
let burstCalls = 0;
let shakeCalls = 0;

const arena = createTrainingArena({
  THREE,
  scene,
  GLTFLoader: null, // headless fallback verification
  groundY: () => 4,
  P,
  burst: () => { burstCalls++; },
  addShake: () => { shakeCalls++; },
  onToast: (msg) => { toasts.push(msg); },
  onReward: (rw) => { rewards.push(rw); },
  onPlayerHit: (dmg, info) => { playerHits.push({ dmg, info }); },
  onHealPlayer: (frac) => { heals.push(frac); },
});

// Verify complete public contract surface
for (const key of [
  'root', 'ARENA_POS', 'ARENA_RADIUS', 'PORTAL_POS', 'TRAINING_ROSTER',
  'isActive', 'isImmortal', 'setImmortal', 'isNearPortal', 'isNearReturnPortal',
  'getInteractPrompt', 'enterArena', 'exitArena', 'setStage', 'skipStage',
  'setLockMode', 'respawnNow', 'damageActiveEnemy', 'getActiveTarget',
  'getState', 'update', 'snapshot', 'restore', 'getStats', 'dispose',
]) {
  assert.ok(key in arena, `Missing required export key: ${key}`);
}

assert.equal(arena.isActive(), false);
assert.equal(arena.isImmortal(), true, 'Immortal training mode must default to ON');
assert.equal(arena.getActiveTarget(), null);
assert.equal(arena.isNearPortal({ x: 34, z: -48 }), true);
assert.equal(arena.isNearPortal({ x: 0, z: 0 }), false);
assert.equal(arena.isNearReturnPortal({ x: 7600, z: -2366 }), false);
assert.ok(typeof arena.getInteractPrompt({ x: 34, z: -48 }) === 'string');

const idleStats = arena.getStats();
assert.equal(idleStats.arenaVisible, false);
assert.equal(idleStats.arenaDrawCalls, 0, 'Arena must have strictly 0 draw calls when inactive');
assert.ok(idleStats.portalDrawCalls > 0 && idleStats.portalDrawCalls <= 6, `Overworld portal DC must be 1..6, got ${idleStats.portalDrawCalls}`);

// Step idle overworld update
let simT = 0;
const stepArena = (sec, stepDt = 0.05) => {
  const n = Math.ceil(sec / stepDt);
  for (let i = 0; i < n; i++) {
    simT += stepDt;
    arena.update(stepDt, simT, P.pos, 0.25);
  }
};
stepArena(0.2);
assert.equal(arena.getStats().arenaDrawCalls, 0);

/* ===== 4. ENTER ARENA, HALF-ANGLE ARC HIT/MISS, KILL REWARD & 1.2s AUTO-RESPAWN ===== */
assert.equal(arena.enterArena(P.pos), true);
assert.equal(arena.isActive(), true);
assert.ok(arena.getStats().arenaDrawCalls > 0);
assert.equal(arena.isNearReturnPortal({ x: 7600, z: -2366 }), true);
assert.ok(typeof arena.getInteractPrompt({ x: 7600, z: -2366 }) === 'string');

const t1 = arena.getActiveTarget();
assert.ok(t1, 'Tier 1 enemy must be active immediately upon enterArena');
assert.equal(t1.tier, 1);
assert.equal(t1.stage, 1);
assert.equal(t1.maxHp, 320);
assert.equal(t1.hp, 320);
assert.equal(t1.alive, true);
assert.equal(t1.name, 'Dị Nhân Rừng Thẳm');

// Position player 4.5m away from Tier 1 (> hitRadius + 1.2 = 3.05m) for narrow cone test
const attackPos = new THREE.Vector3(t1.pos.x, ARENA_POS.y, t1.pos.z + 4.5);
const angleToEnemy = Math.atan2(t1.pos.x - attackPos.x, t1.pos.z - attackPos.z);

// Narrow slash facing AWAY -> MUST MISS
const missHit = arena.damageActiveEnemy(attackPos, angleToEnemy + Math.PI, 6.0, 0.45, 50);
assert.equal(missHit, 0, 'Narrow slash facing away must miss');
assert.equal(arena.getActiveTarget().hp, 320);

// Narrow slash facing TOWARD -> MUST HIT
const directHit = arena.damageActiveEnemy(attackPos, angleToEnemy, 6.0, 0.45, 80);
assert.equal(directHit, 1, 'Narrow slash facing enemy must hit');
assert.equal(arena.getActiveTarget().hp, 240);

// 360° AoE (arc = Math.PI) facing AWAY -> MUST HIT
const aoeHit = arena.damageActiveEnemy(attackPos, angleToEnemy + Math.PI, 6.0, Math.PI, 100);
assert.equal(aoeHit, 1, '360-degree AoE (arc = Math.PI) must hit regardless of facing');
assert.equal(arena.getActiveTarget().hp, 140);

// Step 0.2s and confirm live DPS meter is active
stepArena(0.2);
const midState = arena.getState();
assert.ok(midState.dps > 0, 'Live rolling DPS must be > 0 after dealing damage');
assert.ok(midState.peakDps >= midState.dps, 'Peak DPS must track live DPS');

// Finish Tier 1 -> verify onReward, onHealPlayer, and 1.2s respawn countdown
const killHit = arena.damageActiveEnemy(attackPos, angleToEnemy, 8.0, Math.PI, 500);
assert.equal(killHit, 1);
assert.equal(rewards.length, 1, 'onReward must trigger on kill');
assert.equal(rewards[0].stage, 1);
assert.equal(rewards[0].enemyId, 'forest_mutant');
assert.equal(rewards[0].coins, 35);
assert.equal(heals.length, 1);
assert.equal(heals[0], 0.35);
assert.equal(arena.getActiveTarget(), null, 'getActiveTarget() must be null during respawn countdown');
assert.equal(arena.getState().respawning, true);
assert.ok(arena.getState().respawnTimer > 1.0 && arena.getState().respawnTimer <= 1.2);

// Advance 1.3s -> auto-respawns Tier 2 (Lamia Độc Xà Miia)!
stepArena(1.3);
const t2 = arena.getActiveTarget();
assert.ok(t2, 'Tier 2 enemy must auto-spawn after 1.2s countdown');
assert.equal(t2.tier, 2);
assert.equal(t2.stage, 2);
assert.equal(t2.name, 'Lamia Độc Xà Miia');
assert.equal(t2.maxHp, 420);

/* ===== 5. STAGE 14 -> NEW BOSSES -> PRESTIGE VÒNG II + IMMORTAL CHECK ===== */
arena.setStage(14);
const t14 = arena.getActiveTarget();
assert.ok(t14);
assert.equal(t14.tier, 14);
assert.equal(t14.stage, 14);
assert.equal(t14.name, 'Băng Thần Thiên Long Velkhana');
assert.equal(t14.maxHp, 9200);
const st14 = arena.getState();
assert.equal(st14.prestige, 1);
assert.equal(st14.enemy.atk, 76);

// Exercise AI combat ticks while player stands right beside Velkhana with Immortal ON -> 0 hits!
P.pos.set(t14.pos.x, ARENA_POS.y, t14.pos.z + 3.0);
stepArena(3.5);
assert.equal(playerHits.length, 0, 'Immortal mode ON must block all player damage');

// Toggle Immortal OFF -> verify toggle reflects state & enemy CAN hurt player
arena.setImmortal(false);
assert.equal(arena.isImmortal(), false);
arena.setStage(6); // Knight (Minotaur) close melee cleave
const t6 = arena.getActiveTarget();
P.pos.set(t6.pos.x, ARENA_POS.y, t6.pos.z + 2.5);
stepArena(3.2);
assert.ok(playerHits.length > 0, 'With Immortal OFF, enemy attacks must invoke onPlayerHit');
arena.setImmortal(true);
assert.equal(arena.isImmortal(), true);

// Velkhana now leads into the five gate bosses. Only Gwyndolin ends the round.
arena.setStage(14);
const v14 = arena.getActiveTarget();
assert.equal(arena.damageActiveEnemy(v14.pos, 0, 12, Math.PI, 20000), 1);
stepArena(1.3);

const t15 = arena.getActiveTarget();
assert.ok(t15, 'Stage 15 must auto-spawn after killing Stage 14');
assert.equal(t15.stage, 15);
for (const gate of TRAINING_BOSS_GATES) {
  const target = arena.getActiveTarget();
  assert.equal(target.tier, gate.tier);
  assert.equal(target.id, gate.id);
  assert.equal(target.prestige, 1);
  assert.equal(arena.damageActiveEnemy(target.pos, 0, 10, Math.PI, target.maxHp), 1);
  stepArena(1.3);
}
const st20 = arena.getState();
assert.equal(st20.stage, 20);
assert.equal(st20.enemy.tier, 1);
assert.equal(st20.prestige, 2);
assert.equal(st20.enemy.maxHp, Math.round(320 * 2.60));
assert.equal(st20.enemy.atk, Math.round(10 * 1.55));

// Each gate is reachable, has its own label, and starts a locked duel at the same prestige.
assert.equal(arena.enterBossGate('invalid'), false);
assert.equal(arena.interact(P.pos), false);
for (const gate of TRAINING_BOSS_GATES) {
  const object = arena.root.getObjectByName('TrainingBossGate_' + gate.id);
  assert.ok(object);
  P.pos.copy(object.getWorldPosition(new THREE.Vector3()));
  assert.ok(Math.hypot(P.pos.x - ARENA_POS.x, P.pos.z - ARENA_POS.z) < ARENA_RADIUS - 2);
  assert.equal(arena.getNearbyBossGate(P.pos), gate);
  assert.ok(arena.getInteractPrompt(P.pos).includes(gate.name));
  assert.equal(arena.interact(P.pos), true);
  assert.equal(arena.getNearbyBossGate(P.pos), null);
  const duel = arena.getState();
  assert.equal(duel.stage, 19 + gate.tier);
  assert.equal(duel.prestige, 2);
  assert.equal(duel.lockMode, true);
  assert.equal(duel.enemy.id, gate.id);
  assert.equal(duel.killStreakInLock, 0);
  const target = arena.getActiveTarget();
  arena.damageActiveEnemy(target.pos, 0, 10, Math.PI, target.maxHp);
  assert.equal(rewards.at(-1).enemyId, gate.id);
  stepArena(1.3);
  assert.equal(arena.getActiveTarget().id, gate.id);
  assert.ok(arena.getActiveTarget().maxHp > target.maxHp);
}
const savedDuel = arena.snapshot();
assert.equal(savedDuel.lockMode, true);
assert.equal(savedDuel.rosterLength, TRAINING_ROSTER.length);
arena.setImmortal(false);
const finalBoss = arena.getActiveTarget();
arena.damageActiveEnemy(finalBoss.pos, 0, 10, Math.PI, Math.ceil(finalBoss.maxHp / 2));
stepArena(1.6);
assert.equal(arena.getState().enemy.eclipse, true);
assert.ok(playerHits.some(h => h.info.source === 'Nhật Thực'));
arena.setImmortal(true);

/* ===== 6. LOCK-TARGET CONTINUOUS ESCALATING RESPAWN (KUROGANE, INDEX 8) ===== */
arena.setLockMode(true, 8);
const k0 = arena.getState();
assert.equal(k0.lockMode, true);
assert.equal(k0.lockedRosterIdx, 8);
assert.equal(k0.enemy.id, 'shadowflame_samurai');
assert.equal(k0.enemy.name, 'Thánh Kiếm Hắc Ám Kurogane');
assert.equal(k0.killStreakInLock, 0);
const hp0 = k0.enemy.maxHp;
const atk0 = k0.enemy.atk;

// Kill Kurogane #1
assert.equal(arena.damageActiveEnemy(arena.getActiveTarget().pos, 0, 10, Math.PI, hp0 + 500), 1);
stepArena(1.3);
const k1 = arena.getState();
assert.equal(k1.enemy.id, 'shadowflame_samurai', 'Lock mode must respawn the SAME boss');
assert.equal(k1.killStreakInLock, 1);
assert.ok(k1.enemy.maxHp > hp0, `Lock respawn #1 HP (${k1.enemy.maxHp}) must exceed #0 (${hp0})`);
assert.ok(k1.enemy.atk > atk0, `Lock respawn #1 ATK (${k1.enemy.atk}) must exceed #0 (${atk0})`);

// Kill Kurogane #2
assert.equal(arena.damageActiveEnemy(arena.getActiveTarget().pos, 0, 10, Math.PI, k1.enemy.maxHp + 500), 1);
// Verify respawnNow() immediately finishes respawn without waiting 1.2s!
assert.equal(arena.getActiveTarget(), null);
assert.equal(arena.respawnNow(), true);
const k2 = arena.getState();
assert.ok(arena.getActiveTarget(), 'respawnNow() must spawn immediately');
assert.equal(k2.enemy.id, 'shadowflame_samurai', 'Lock mode respawn #2 must still be Kurogane');
assert.equal(k2.killStreakInLock, 2);
assert.ok(k2.enemy.maxHp > k1.enemy.maxHp, `Lock respawn #2 HP (${k2.enemy.maxHp}) must exceed #1 (${k1.enemy.maxHp})`);
assert.ok(k2.enemy.atk > k1.enemy.atk, `Lock respawn #2 ATK (${k2.enemy.atk}) must exceed #1 (${k1.enemy.atk})`);

// Test skipStage and unlock
arena.skipStage(1);
assert.equal(arena.getState().enemy.id, 'sonar_titan');
arena.setLockMode(false);
assert.equal(arena.getState().lockMode, false);

// Exercise Caster archetype AI as well (Tier 5 Crimson Witch)
arena.setStage(5);
stepArena(2.5);

/* ===== 7. NAN SAFETY, SNAPSHOT/RESTORE, EXIT (0 ARENA DC) & CLEAN DISPOSE ===== */
arena.update(NaN, NaN, { x: NaN, y: NaN, z: NaN }, NaN);
arena.damageActiveEnemy({ x: NaN, y: NaN, z: NaN }, NaN, NaN, NaN, NaN);
const afterNaN = arena.getState();
assert.ok(Number.isFinite(afterNaN.dps));
assert.ok(Number.isFinite(afterNaN.enemy.hp));
assert.ok(Number.isFinite(afterNaN.enemy.pos.x) && Number.isFinite(afterNaN.enemy.pos.y) && Number.isFinite(afterNaN.enemy.pos.z));

// Verify zero NaN across every scene object transform
arena.root.traverse((o) => {
  assert.ok(Number.isFinite(o.position.x) && Number.isFinite(o.position.y) && Number.isFinite(o.position.z), `NaN position on ${o.name}`);
  assert.ok(Number.isFinite(o.rotation.x) && Number.isFinite(o.rotation.y) && Number.isFinite(o.rotation.z), `NaN rotation on ${o.name}`);
  assert.ok(Number.isFinite(o.scale.x) && Number.isFinite(o.scale.y) && Number.isFinite(o.scale.z), `NaN scale on ${o.name}`);
});

// Snapshot & Restore round-trip
const snap = arena.snapshot();
assert.ok(snap.bestStage >= 14, `Expected bestStage >= 14, got ${snap.bestStage}`);
assert.ok(snap.totalKills >= 4, `Expected totalKills >= 4, got ${snap.totalKills}`);

const scene2 = new THREE.Scene();
const arena2 = createTrainingArena({ THREE, scene: scene2, groundY: () => 0 });
assert.equal(arena2.enterBossGate('dark_sun_gwyndolin'), false);
assert.equal(arena2.restore({stage: 15, bestStage: 14}), true);
assert.equal(arena2.getState().stage, 20, 'Retain prestige and opponent from a legacy save');
assert.equal(arena2.getState().bestStage, 14);
arena2.restore(savedDuel);
assert.equal(arena2.getState().nextEnemyName, 'Dark Sun Gwyndolin');
assert.equal(arena2.getState().prestige, 2);
assert.equal(arena2.getState().lockMode, true);
assert.equal(arena2.restore(snap), true);
const snap2 = arena2.snapshot();
assert.deepEqual(snap2, snap, 'snapshot/restore round-trip must preserve all fields');
// At frame rates that do not divide the jump duration, the first grounded frame
// still needs to reach the marked destination before the impact shockwave.
const aim = new THREE.Vector3(ARENA_POS.x + 9, ARENA_POS.y, ARENA_POS.z + 18);
arena2.enterArena(aim.clone());
for (const fps of [30, 60, 120, 144]) {
  arena2.setStage(1);
  const target = arena2.getActiveTarget();
  const root = arena2.root.getObjectByName('TrainingArenaEnemyContainer').children[0];
  const prevRot = root.quaternion.clone();
  let airborne = false, landed = false;
  for (let i = 0; i < 3 * fps; i++) {
    arena2.update(1 / fps, 10000 + i / fps, aim, 0);
    assert.ok(prevRot.angleTo(root.quaternion) < 8 / fps, 'Abrupt boss rotation');
    prevRot.copy(root.quaternion);
    if (target.pos.y > ARENA_POS.y + 0.1) airborne = true;
    if (airborne && target.pos.y <= ARENA_POS.y + 1e-6) {
      assert.ok(target.pos.distanceTo(aim) < 1e-5, 'Missed leap destination at ' + fps + ' FPS');
      landed = true;
      break;
    }
  }
  assert.ok(landed, 'Missing beast pounce at ' + fps + ' FPS');
}
arena2.dispose();
assert.equal(scene2.children.length, 0);

// Exit Arena -> 0 arena draw calls & player restored to overworld
assert.equal(arena.exitArena(P.pos), true);
assert.equal(arena.isActive(), false);
assert.equal(arena.getActiveTarget(), null);
assert.equal(arena.getStats().arenaVisible, false);
assert.equal(arena.getStats().arenaDrawCalls, 0, 'Arena must return to strictly 0 draw calls after exitArena');
assert.equal(P.pos.x, 34);
assert.equal(P.pos.z, -48);

// Clean Dispose (and idempotent second call)
arena.dispose();
arena.dispose();
assert.equal(arena.root.parent, null);
assert.equal(scene.children.length, 0);
assert.ok(burstCalls > 0 && shakeCalls > 0 && toasts.length > 0);

/* ===== 8. GLB TEMPLATE PRELOAD, BOX3 GROUND NORMALIZATION & NEXT-TIER CACHE ===== */
const loadedUrls = [];
class MockGLTFLoader {
  async loadAsync(url) {
    loadedUrls.push(url);
    const g = new THREE.Group();
    // Simulate offset/unscaled mesh (Y in [-1.5, +3.5] => raw height 5.0m)
    const geo = new THREE.BoxGeometry(1.2, 5.0, 1.2);
    geo.translate(0, 1.0, 0); // minY = -1.5, maxY = +3.5
    const mat = new THREE.MeshStandardMaterial({ color: 0x88ccff });
    const mesh = new THREE.Mesh(geo, mat);
    g.add(mesh);
    return { scene: g, animations: [] };
  }
}
const scene3 = new THREE.Scene();
const arena3 = createTrainingArena({ THREE, scene: scene3, GLTFLoader: MockGLTFLoader, groundY: () => 0 });
arena3.enterArena(new THREE.Vector3(34, 0, -48));
// Wait a microtask tick for MockGLTFLoader promises to settle
await new Promise((r) => setTimeout(r, 15));
assert.ok(loadedUrls.includes(TRAINING_ROSTER[0].url), 'Must load active Tier 1 GLB');
assert.ok(loadedUrls.includes(TRAINING_ROSTER[1].url), 'Must background-preload next Tier 2 GLB');
assert.equal(arena3.getState().enemy.usingGlb, true, 'Active enemy must hot-swap to loaded GLB');

// Verify Box3 grounding (world minY ~= ARENA_POS.y = 120, height ~= spec.h = 2.35)
const enemyRoot = arena3.root.getObjectByName('TrainingArenaEnemyContainer');
assert.ok(enemyRoot && enemyRoot.children.length === 1);
const normWrap = enemyRoot.children[0].children[0];
scene3.updateMatrixWorld(true);
const worldBox = new THREE.Box3().setFromObject(normWrap, true);
const minLocalY = worldBox.min.y - ARENA_POS.y;
const heightLocal = worldBox.max.y - worldBox.min.y;
assert.ok(Math.abs(minLocalY) < 0.05, `Grounded minY expected ~0, got ${minLocalY}`);
assert.ok(Math.abs(heightLocal - TRAINING_ROSTER[0].h) < 0.05, `Scaled height expected ${TRAINING_ROSTER[0].h}, got ${heightLocal}`);
arena3.dispose();
assert.equal(scene3.children.length, 0);

console.log(
  `PASS: Endless Training Arena verified (19 GLBs, 5 unique boss gates, 0 forbidden calls, ` +
  `portalDC=${idleStats.portalDrawCalls}<=6, idleArenaDC=0, ` +
  `Stage1->14->19->20 Prestige Vòng II HP=${st20.enemy.maxHp}/ATK=${st20.enemy.atk}, ` +
  `Lock Kurogane HP ${hp0}->${k1.enemy.maxHp}->${k2.enemy.maxHp}, ` +
  `GLB preload+grounding=${heightLocal.toFixed(2)}m, bestStage=${snap.bestStage}, kills=${snap.totalKills}, peakDPS=${snap.peakDps}, 0 NaN, clean dispose)`
);
