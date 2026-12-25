// node scripts/test_boss_smooth_vfx.mjs
// Comprehensive verification of zero-stutter boss locomotion, smooth yaw turning,
// organic combat circling, shared telemetry contract, and cinematic anime boss skill VFX
// across ALL 5 bosses at 30 / 60 / 120 FPS.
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
const { createBossSystem } = await import('../src/world/bosses.js');
hooks.deregister();

const BOSS_IDS = ['kurogane', 'leviathan', 'titan', 'ignis', 'aetherion'];
const BOSS_META = {
  kurogane:  { desiredDist: 4.2, maxRate: 9.5, maxSpin: 15.0 },
  leviathan: { desiredDist: 2.8, maxRate: 8.8, maxSpin: 1.2 },
  titan:     { desiredDist: 8.5, maxRate: 4.5, maxSpin: 1.0 },
  ignis:     { desiredDist: 5.2, maxRate: 6.2, maxSpin: 1.0 },
  aetherion: { desiredDist: 8.5, maxRate: 5.0, maxSpin: 1.6 }
};

function angDiff(a, b) {
  let d = (b - a) % (Math.PI * 2);
  if (d > Math.PI) d -= Math.PI * 2;
  if (d < -Math.PI) d += Math.PI * 2;
  return d;
}

// 1. Source shader/code hygiene check: 0 pow( / Math.pow( in boss_skill_vfx.js & sea_king.js
for (const rel of ['../src/world/boss_skill_vfx.js', '../src/world/sea_king.js']) {
  const src = await readFile(new URL(rel, import.meta.url), 'utf8');
  assert.equal(/\bpow\s*\(/.test(src), false, `${rel} must contain 0 pow( calls`);
  assert.equal(/\bMath\.pow\s*\(/.test(src), false, `${rel} must contain 0 Math.pow( calls`);
}
console.log('PASS shader hygiene: 0 pow( / Math.pow( in boss_skill_vfx.js & sea_king.js');

const scene = new THREE.Scene();
const P = {
  pos: new THREE.Vector3(0, 0, 0),
  vel: new THREE.Vector3(),
  vy: 0,
  face: 0,
  hp: 300,
  maxHp: 300,
  dead: false,
  dash: 0,
  combo: 0
};
const G = { run: true, score: 0, kills: 0, crystals: 0, bossKills: 0 };

let lastHitStop = 0;
const raid = createBossSystem({
  THREE,
  scene,
  P,
  G,
  addHitStop: (ms) => { lastHitStop = ms; }
});
raid.init();

const fxPoolRoot = scene.getObjectByName('RaidBossFXPool');
const skillVfxRoot = scene.getObjectByName('RaidBossSkillVFX');
assert.ok(fxPoolRoot, 'RaidBossFXPool missing from scene');
assert.ok(skillVfxRoot, 'RaidBossSkillVFX missing from scene');
assert.notEqual(fxPoolRoot, skillVfxRoot, 'RaidBossSkillVFX must be separate from RaidBossFXPool');
assert.equal(raid.getSkillVFXStats()?.totalActive, 0, 'VFX pools must start idle with 0 active slots');

let simTime = 0;
function tick(dt) {
  simTime += dt;
  raid.update(dt, simTime);
  scene.updateMatrixWorld(true);
}

function assertTelemetryFinite(b, label) {
  assert.equal(b.locoVersion, 1, `${b.id} missing locoVersion === 1 (${label})`);
  const fields = [
    'vx', 'vz', 'vy', 'moveSpeed', 'maxSpeed', 'speedNorm',
    'vFwd', 'vRight', 'yaw', 'yawVel', 'turnLead',
    'lungeFactor', 'airborne', 'leapProgress', 'castCharge'
  ];
  for (const k of fields) {
    assert.ok(Number.isFinite(b[k]), `${b.id}.${k} non-finite (${b[k]}) during ${label}`);
  }
}

function assertSceneFinite(label) {
  scene.traverse((obj) => {
    for (let i = 0; i < 16; i++) {
      assert.ok(
        Number.isFinite(obj.matrixWorld.elements[i]),
        `NaN/Inf in matrixWorld of ${obj.name || obj.type} during ${label}`
      );
    }
  });
}

// Track VFX pool coverage across ALL 5 bosses
let maxCharges = 0;
let maxPhantoms = 0;
let maxImpacts = 0;
let maxSlashLines = 0;
let maxSwordWaves = 0;

for (const id of BOSS_IDS) {
  const b = raid.bosses.find((x) => x.id === id);
  const meta = BOSS_META[id];
  assert.ok(b, `missing boss ${id}`);

  // A. Smooth acceleration & organic combat circling at desiredDist across 30/60/120 FPS
  for (const fps of [30, 60, 120]) {
    const dt = 1 / fps;
    raid.respawnBoss(id);
    b.pos.set(b.homeX, b.pos.y, b.homeZ);
    b.yaw = 0;

    // Place player 15m away to trigger pursue acceleration from 0 m/s
    P.pos.set(b.homeX + 15, b.pos.y, b.homeZ);
    P.hp = P.maxHp;
    P.dead = false;
    tick(dt); // idle -> pursue
    assert.equal(b.state, 'pursue', `${id}@${fps}fps did not enter pursue`);
    b.cooldown = 10.0; // Hold in pursue to measure smooth accel + circling cleanly

    // First acceleration tick: must NOT jump straight to full maxSpeed in 1 frame!
    tick(dt);
    assertTelemetryFinite(b, `${id}@${fps}fps accel-1`);
    assert.ok(
      b.moveSpeed < b.maxSpeed * 0.88,
      `${id}@${fps}fps snapped to full speed in 1 frame: moveSpeed=${b.moveSpeed.toFixed(2)}, max=${b.maxSpeed}`
    );

    // Step 0.6s of pursuit — speed must ramp smoothly upward
    let peakApproachSpeed = b.moveSpeed;
    for (let i = 0; i < Math.ceil(0.6 * fps); i++) {
      tick(dt);
      assertTelemetryFinite(b, `${id}@${fps}fps approach`);
      peakApproachSpeed = Math.max(peakApproachSpeed, b.moveSpeed);
    }
    assert.ok(
      peakApproachSpeed > b.maxSpeed * 0.72,
      `${id}@${fps}fps failed to accelerate smoothly: peak=${peakApproachSpeed.toFixed(2)}`
    );

    // Now position player right at desiredDist and verify organic circling (NO dead-stop!)
    let circlingSamples = 0;
    let circlingSpeedSum = 0;
    let maxRightSpeed = 0;
    for (let i = 0; i < Math.ceil(1.2 * fps); i++) {
      P.pos.set(b.pos.x, b.pos.y, b.pos.z + meta.desiredDist);
      b.cooldown = 10.0;
      const prevYaw = b.yaw;
      tick(dt);
      assertTelemetryFinite(b, `${id}@${fps}fps circling`);
      const dyaw = Math.abs(angDiff(prevYaw, b.yaw));
      assert.ok(
        dyaw <= (meta.maxRate + 0.5) * dt + 1e-4,
        `${id}@${fps}fps yaw snap during circling: |Δyaw|=${dyaw.toFixed(4)} > ${(meta.maxRate + 0.5) * dt}`
      );
      if (i > Math.ceil(0.25 * fps)) {
        circlingSamples++;
        circlingSpeedSum += b.moveSpeed;
        maxRightSpeed = Math.max(maxRightSpeed, Math.abs(b.vRight));
      }
    }
    const avgCircleSpd = circlingSpeedSum / Math.max(1, circlingSamples);
    assert.ok(
      avgCircleSpd > 0.45 && maxRightSpeed > 0.35,
      `${id}@${fps}fps dead-stopped near desiredDist! avgSpeed=${avgCircleSpd.toFixed(3)}, maxVRight=${maxRightSpeed.toFixed(3)}`
    );
  }

  // B. Full Phase 2 / Phase 3 combat rotation across 30/60/120 FPS:
  //    Verify zero 1-frame yaw snaps on ANY attack (even when player orbits behind boss!)
  //    AND verify boss_skill_vfx.js active accent pools fire!
  raid.respawnBoss(id);
  b.phase = b.maxPhases;
  b.pos.set(b.homeX, b.pos.y, b.homeZ);
  P.pos.set(b.homeX, b.pos.y, b.homeZ + 9.0);
  tick(1 / 60);

  // Trigger phase_shift once to exercise phase-shift castCharge + impactBurst
  b.phase = 1;
  b.hp = Math.floor(b.maxHp * 0.45);
  const hitCount = raid.damageBossesInSlash(
    new THREE.Vector3(b.pos.x, b.pos.y, b.pos.z + 3.2),
    Math.PI, 4.5, 1.5, 20, 10, false, false
  );
  assert.equal(hitCount, 1, `${id} slash should hit`);
  assert.ok(lastHitStop <= 75, `expected smooth hitStop (<=75ms), got ${lastHitStop}`);
  b.phase = b.maxPhases;

  let maxObservedYawRate = 0;
  let sawAttacks = new Set();
  for (const fps of [30, 60, 120]) {
    const dt = 1 / fps;
    const steps = Math.ceil(6.5 * fps);
    for (let i = 0; i < steps; i++) {
      P.hp = P.maxHp;
      P.dead = false;
      // Orbit player smoothly around arena so every attack faces a moving/opposite target!
      const orbitA = simTime * 0.95;
      P.pos.set(b.homeX + Math.sin(orbitA) * 8.5, b.pos.y, b.homeZ + Math.cos(orbitA) * 8.5);
      P.face = orbitA + Math.PI;
      const prevYaw = b.yaw;
      tick(dt);
      assertTelemetryFinite(b, `${id}@${fps}fps combat:${b.state}:${b.attackId}`);
      const dyaw = Math.abs(angDiff(prevYaw, b.yaw));
      const yawRate = dyaw / dt;
      maxObservedYawRate = Math.max(maxObservedYawRate, yawRate);
      const allowedRate = meta.maxRate + meta.maxSpin + 0.5;
      assert.ok(
        dyaw <= allowedRate * dt + 1e-4,
        `${id}@${fps}fps 1-frame yaw snap in ${b.state}:${b.attackId}: rate=${yawRate.toFixed(2)} rad/s > ${allowedRate.toFixed(2)}`
      );
      if (b.state === 'attack' && b.attackId) sawAttacks.add(b.attackId);

      const st = raid.getSkillVFXStats();
      if (st) {
        maxCharges = Math.max(maxCharges, st.activeCharges);
        maxPhantoms = Math.max(maxPhantoms, st.activePhantoms);
        maxImpacts = Math.max(maxImpacts, st.activeImpacts);
        maxSlashLines = Math.max(maxSlashLines, st.activeSlashLines);
        maxSwordWaves = Math.max(maxSwordWaves, st.activeSwordWaves || 0);
      }
    }
  }
  assert.ok(sawAttacks.size >= 3, `${id} expected >= 3 distinct attacks during combat, got ${[...sawAttacks].join(',')}`);
  assertSceneFinite(`${id} full combat`);

  // C. Verify basic slash hitStop was dialed down (<= 55ms for basic/crit/counter)
  raid.respawnBoss(id);
  b.pos.set(b.homeX, b.pos.y, b.homeZ);
  P.pos.set(b.homeX, b.pos.y, b.homeZ + 3.2);
  tick(1 / 60);
  lastHitStop = 999;
  raid.damageBossesInSlash(P.pos, Math.PI, 4.5, 1.5, 10, 8, false, false);
  assert.ok(lastHitStop === 18 || lastHitStop === 32, `expected basic/crit hitStop 18 or 32ms, got ${lastHitStop}`);
  lastHitStop = 999;
  raid.damageBossesInSlash(P.pos, Math.PI, 4.5, 1.5, 10, 8, false, true);
  assert.equal(lastHitStop, 55, `expected counter hitStop 55ms, got ${lastHitStop}`);

  console.log(
    `PASS ${id}: smooth accel+circling @30/60/120fps, maxYawRate=${maxObservedYawRate.toFixed(2)}rad/s, attacks=[${[...sawAttacks].join(', ')}]`
  );
}

// Verify ALL 5 boss_skill_vfx.js accent pools fired across the 5 boss movesets!
assert.ok(maxCharges > 0, `expected chargePool to fire during boss casts (maxCharges=${maxCharges})`);
assert.ok(maxPhantoms > 0, `expected phantomPool to fire during blinks/leaps/cleaves (maxPhantoms=${maxPhantoms})`);
assert.ok(maxImpacts > 0, `expected impactPool to fire during detonations/slams (maxImpacts=${maxImpacts})`);
assert.ok(maxSlashLines > 0, `expected slashLinePool to fire during blade attacks (maxSlashLines=${maxSlashLines})`);
assert.ok(maxSwordWaves > 0, `expected swordWavePool to fire during sword/kick waves (maxSwordWaves=${maxSwordWaves})`);
console.log(
  `PASS boss_skill_vfx pools fired: peak charges=${maxCharges}, phantoms=${maxPhantoms}, impacts=${maxImpacts}, slashLines=${maxSlashLines}, swordWaves=${maxSwordWaves}`
);

// Clean dispose() leaves scene 100% empty (0 leftover children!)
raid.dispose();
assert.equal(scene.children.length, 0, `expected empty scene after dispose(), found ${scene.children.length} children`);
console.log('PASS clean dispose(): scene.children.length === 0');
