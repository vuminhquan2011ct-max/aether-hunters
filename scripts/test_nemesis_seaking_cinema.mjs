// node scripts/test_nemesis_seaking_cinema.mjs
// End-to-end cinema choreography verification for Dragon Nemesis (greatsword slashes)
// and Deep Sea King (athletic hit-and-run brawler) at 30 / 60 / 120 FPS using real GLB rigs.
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
const { GLTFLoader } = await import('../src/vendor/three/examples/jsm/loaders/GLTFLoader.js');
const { createBossSystem } = await import('../src/world/bosses.js');
hooks.deregister();

const ALLOWED_MODELS = [
  '/models/bosses/aldrich_aetherion.glb',
  '/models/bosses/shadowflame_samurai.glb',
  '/models/bosses/sonar_titan.glb',
  '/models/deep_sea_king_monster_form.glb',
  '/models/dragon_nemesis__the_infernal_wyrm.glb'
];

// 1. Source hygiene: 0 pow( / Math.pow( across Nemesis, Sea King, Boss AI & VFX
for (const rel of [
  '../src/world/nemesis_rig.js',
  '../src/world/sea_king.js',
  '../src/world/bosses.js',
  '../src/world/boss_skill_vfx.js'
]) {
  const src = await readFile(new URL(rel, import.meta.url), 'utf8');
  assert.equal(/\bpow\s*\(/.test(src), false, `${rel} must contain 0 pow( calls`);
  assert.equal(/\bMath\.pow\s*\(/.test(src), false, `${rel} must contain 0 Math.pow( calls`);
}
console.log('PASS hygiene: 0 pow( / Math.pow( in nemesis_rig.js, sea_king.js, bosses.js, boss_skill_vfx.js');

// Headless GLB loader: keeps real geometry, skeleton, weights & materials; strips texture refs in memory.
class HeadlessLoader extends GLTFLoader {
  async loadAsync(path) {
    const source = new URL(path, new URL('../', import.meta.url));
    assert.ok(
      ALLOWED_MODELS.some((suffix) => source.pathname.endsWith(suffix)),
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
    assert.ok(header.length <= end - 20);
    bytes.fill(32, 20, end);
    header.copy(bytes, 20);
    return this.parseAsync(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.length), '');
  }
}

function angDiff(a, b) {
  let d = (b - a) % (Math.PI * 2);
  if (d > Math.PI) d -= Math.PI * 2;
  if (d < -Math.PI) d += Math.PI * 2;
  return d;
}

function assertAllFinite(boss, bones, label) {
  const fields = [
    'vx', 'vz', 'vy', 'moveSpeed', 'maxSpeed', 'speedNorm',
    'vFwd', 'vRight', 'yaw', 'yawVel', 'turnLead',
    'lungeFactor', 'airborne', 'leapProgress', 'castCharge'
  ];
  for (const k of fields) {
    assert.ok(Number.isFinite(boss[k]), `${boss.id}.${k} non-finite (${boss[k]}) during ${label}`);
  }
  for (const bone of bones) {
    for (let i = 0; i < 16; i++) {
      assert.ok(Number.isFinite(bone.matrixWorld.elements[i]), `non-finite matrix in ${bone.name} during ${label}`);
    }
  }
}

const scene = new THREE.Scene();
const P = { pos: new THREE.Vector3(), vel: new THREE.Vector3(), hp: 400, maxHp: 400, dead: false, face: 0, dash: 0, combo: 0 };
const G = { run: true, score: 0, kills: 0, crystals: 0, bossKills: 0 };
const raid = createBossSystem({ THREE, GLTFLoader: HeadlessLoader, scene, P, G });
raid.init();

await Promise.all(raid.bosses.filter((b) => b.modelReady).map(async (b) => {
  assert.equal(await b.modelReady, true, `Failed to load real GLB model for ${b.id}`);
}));

const nemesis = raid.bosses.find((b) => b.id === 'ignis');
const seaKing = raid.bosses.find((b) => b.id === 'leviathan');
assert.ok(nemesis?.rig.nemesis?.model, 'Dragon Nemesis real GLB model missing');
assert.ok(seaKing?.rig.seaKing?.model, 'Deep Sea King real GLB model missing');

let simTime = 0;
function tick(dt) {
  simTime += dt;
  raid.update(dt, simTime);
  scene.updateMatrixWorld(true);
}

/* ============================================================================
 * PART 1: DRAGON NEMESIS — CINEMA GREATSWORD SWORDSMANSHIP (30 / 60 / 120 FPS)
 * ============================================================================ */
let nemSkin = null;
nemesis.rig.nemesis.model.traverseVisible((obj) => {
  if (obj.isSkinnedMesh) nemSkin = obj;
});
assert.ok(nemSkin, 'Dragon Nemesis SkinnedMesh missing');
const nemBones = nemSkin.skeleton.bones;
const swordBone = nemBones.find((b) => b.name === 'sword');
assert.ok(swordBone, 'Dragon Nemesis missing sword bone');
const swordTipLocal = new THREE.Vector3(0, -1.38, 0);
const _tmpV = new THREE.Vector3();

function nemSwordTipInBossLocal(target = new THREE.Vector3()) {
  target.copy(swordTipLocal);
  swordBone.localToWorld(target);
  nemesis.root.worldToLocal(target);
  return target;
}

function measureArcSpan(points) {
  let maxChord = 0;
  let pathLen = 0;
  for (let i = 0; i < points.length; i++) {
    if (i > 0) pathLen += points[i].distanceTo(points[i - 1]);
    for (let j = i + 1; j < points.length; j++) {
      const d = points[i].distanceTo(points[j]);
      if (d > maxChord) maxChord = d;
    }
  }
  return { maxChord, pathLen };
}

for (const fps of [30, 60, 120]) {
  const dt = 1 / fps;

  // 1A. Elevated battle-ready sword guard during pursue
  raid.respawnBoss('ignis');
  nemesis.phase = 2;
  nemesis.pos.set(nemesis.homeX, nemesis.pos.y, nemesis.homeZ);
  nemesis.yaw = 0;
  P.pos.set(nemesis.homeX, nemesis.pos.y, nemesis.homeZ + 14.5);
  P.hp = P.maxHp;
  P.dead = false;
  tick(dt);
  assert.equal(nemesis.state, 'pursue', `Nemesis@${fps}fps did not enter pursue`);
  nemesis.cooldown = 10.0;

  let pursueTipYMin = Infinity;
  let pursueTipYMax = -Infinity;
  let pursuePeakSpeed = 0;
  let maxYawRate = 0;
  for (let i = 0; i < Math.ceil(1.0 * fps); i++) {
    const prevYaw = nemesis.yaw;
    tick(dt);
    assertAllFinite(nemesis, nemBones, `nemesis@${fps}fps pursue`);
    const yawRate = Math.abs(angDiff(prevYaw, nemesis.yaw)) / dt;
    maxYawRate = Math.max(maxYawRate, yawRate);
    assert.ok(yawRate <= 6.75, `Nemesis@${fps}fps yaw spike in pursue: ${yawRate.toFixed(2)} rad/s`);
    if (i > Math.ceil(0.35 * fps)) {
      const tip = nemSwordTipInBossLocal(_tmpV);
      pursueTipYMin = Math.min(pursueTipYMin, tip.y);
      pursueTipYMax = Math.max(pursueTipYMax, tip.y);
      pursuePeakSpeed = Math.max(pursuePeakSpeed, nemesis.moveSpeed);
    }
  }
  assert.ok(
    pursueTipYMin > 1.8,
    `Nemesis@${fps}fps sword tip dragging near floor during pursue: minTipY=${pursueTipYMin.toFixed(2)}m`
  );
  assert.ok(
    pursuePeakSpeed > 5.0,
    `Nemesis@${fps}fps pursue speed too slow: ${pursuePeakSpeed.toFixed(2)} m/s`
  );

  // Helper to run a specific Nemesis attack cleanly and measure sword tip arc travel + speed limits
  function runNemesisAttack(attackId, durationSec) {
    raid.respawnBoss('ignis');
    nemesis.phase = 2;
    nemesis.pos.set(nemesis.homeX, nemesis.pos.y, nemesis.homeZ);
    nemesis.yaw = 0;
    P.pos.set(nemesis.homeX, nemesis.pos.y, nemesis.homeZ + 8.0);
    P.hp = P.maxHp;
    P.dead = false;
    tick(dt);
    nemesis.state = 'attack';
    nemesis.attackId = attackId;
    nemesis.stateT = 0;
    nemesis.attackStep = 0;
    nemesis.attackSubT = 0;
    nemesis.castWarning = attackId;
    nemesis.cooldown = 10.0;

    const tips = [];
    let maxStepSpeed = 0;
    let maxAttackYaw = 0;
    let peakSlashLines = 0;
    let peakImpacts = 0;
    const totalSteps = Math.ceil(durationSec * fps);
    for (let i = 0; i < totalSteps; i++) {
      P.hp = P.maxHp;
      const px = nemesis.pos.x, pz = nemesis.pos.z, pyaw = nemesis.yaw;
      tick(dt);
      assertAllFinite(nemesis, nemBones, `nemesis@${fps}fps ${attackId}`);
      const stepSpd = Math.hypot(nemesis.pos.x - px, nemesis.pos.z - pz) / dt;
      maxStepSpeed = Math.max(maxStepSpeed, stepSpd);
      assert.ok(stepSpd <= 20.01, `Nemesis@${fps}fps exceeded 20 m/s in ${attackId}: ${stepSpd.toFixed(2)} m/s`);
      const yRate = Math.abs(angDiff(pyaw, nemesis.yaw)) / dt;
      maxAttackYaw = Math.max(maxAttackYaw, yRate);
      assert.ok(yRate <= 6.75, `Nemesis@${fps}fps yaw spike in ${attackId}: ${yRate.toFixed(2)} rad/s`);
      tips.push(nemSwordTipInBossLocal(new THREE.Vector3()));
      const st = raid.getSkillVFXStats();
      if (st) {
        peakSlashLines = Math.max(peakSlashLines, st.activeSlashLines);
        peakImpacts = Math.max(peakImpacts, st.activeImpacts);
      }
      if (nemesis.state !== 'attack') break;
    }
    return { ...measureArcSpan(tips), maxStepSpeed, maxAttackYaw, peakSlashLines, peakImpacts };
  }

  const cleave = runNemesisAttack('magma_cleave', 2.8);
  const fissures = runNemesisAttack('hellfire_fissures', 2.1);
  const leap = runNemesisAttack('meteor_leap', 1.9);

  assert.ok(
    cleave.maxChord > 5.0,
    `Nemesis@${fps}fps magma_cleave sword arc too small: chord=${cleave.maxChord.toFixed(2)}m (path=${cleave.pathLen.toFixed(2)}m)`
  );
  assert.ok(
    fissures.maxChord > 4.5,
    `Nemesis@${fps}fps hellfire_fissures sword smash arc too small: chord=${fissures.maxChord.toFixed(2)}m`
  );
  assert.ok(
    leap.maxChord > 4.5,
    `Nemesis@${fps}fps meteor_leap overhead sword arc too small: chord=${leap.maxChord.toFixed(2)}m`
  );
  assert.ok(cleave.peakSlashLines > 0 && cleave.peakImpacts > 0, `Nemesis@${fps}fps magma_cleave missing slash/impact VFX`);
  assert.ok(fissures.peakSlashLines > 0 && fissures.peakImpacts > 0, `Nemesis@${fps}fps hellfire_fissures missing slash/impact VFX`);
  assert.ok(leap.peakSlashLines > 0 && leap.peakImpacts > 0, `Nemesis@${fps}fps meteor_leap missing slash/impact VFX`);

  console.log(
    `PASS Nemesis@${fps}fps: guardTipY=${pursueTipYMin.toFixed(2)}..${pursueTipYMax.toFixed(2)}m, ` +
    `cleaveSpan=${cleave.maxChord.toFixed(2)}m (path=${cleave.pathLen.toFixed(1)}m, vMax=${cleave.maxStepSpeed.toFixed(1)}m/s), ` +
    `fissureSpan=${fissures.maxChord.toFixed(2)}m, leapSpan=${leap.maxChord.toFixed(2)}m`
  );
}

/* ============================================================================
 * PART 2: DEEP SEA KING — HIT-AND-RUN BRAWLER CINEMA CHECK (30 / 60 / 120 FPS)
 * ============================================================================ */
const skSkins = [];
seaKing.rig.seaKing.model.traverseVisible((obj) => {
  if (obj.isSkinnedMesh && obj.material.opacity > 0) skSkins.push(obj);
});
assert.ok(skSkins.length > 0, 'Deep Sea King SkinnedMesh missing');
const skBones = skSkins[0].skeleton.bones;
const skJoint = (key) => {
  const b = skBones.find((bone) => bone.name.includes('_' + key + '_'));
  assert.ok(b, 'Deep Sea King missing joint: ' + key);
  return b;
};

const skShouldersAndHead = [skJoint('SHOULDER_L'), skJoint('SHOULDER_R'), skJoint('HEAD')];
const skWrists = [skJoint('WRIST_L'), skJoint('WRIST_R')];
const skChest = skJoint('SPINE3');
const skThighL = skJoint('THIGH_L');
const skThighR = skJoint('THIGH_R');
const skKneeL = skJoint('CLANK_L');
const skKneeR = skJoint('CLANK_R');
const skAnkleR = skJoint('TOE1_R');

const boneWorldPos = (bone, out = new THREE.Vector3()) => out.setFromMatrixPosition(bone.matrixWorld);
function boneInBossLocal(bone, out = new THREE.Vector3()) {
  boneWorldPos(bone, out);
  return seaKing.root.worldToLocal(out);
}

for (const fps of [30, 60, 120]) {
  const dt = 1 / fps;

  // Reset Deep Sea King in idle first to establish baseline idle fist Z relative to chest
  raid.respawnBoss('leviathan');
  seaKing.phase = 1;
  seaKing.pos.set(seaKing.homeX, seaKing.pos.y, seaKing.homeZ);
  seaKing.yaw = 0;
  P.pos.set(seaKing.homeX, seaKing.pos.y, seaKing.homeZ + 35); // outside engage radius
  for (let i = 0; i < Math.ceil(0.6 * fps); i++) tick(dt);
  const idleChest = boneInBossLocal(skChest, new THREE.Vector3());
  const idleWristL = boneInBossLocal(skWrists[0], new THREE.Vector3());
  const idleWristR = boneInBossLocal(skWrists[1], new THREE.Vector3());
  const idleRelZL = idleWristL.z - idleChest.z;
  const idleRelZR = idleWristR.z - idleChest.z;

  // Frame safety tracker for strict test_sea_king bounds: SHOULDER/HEAD < 18*dt, WRIST < 145*dt
  let prevQuats = skShouldersAndHead.map((j) => j.quaternion.clone());
  let prevWrists = skWrists.map((w) => boneWorldPos(w, new THREE.Vector3()));
  let maxJointRate = 0;
  let maxWristSpeed = 0;
  function resetSafetyTrackers() {
    prevQuats = skShouldersAndHead.map((j) => j.quaternion.clone());
    prevWrists = skWrists.map((w) => boneWorldPos(w, new THREE.Vector3()));
  }
  function stepAndCheckSeaKing(label) {
    tick(dt);
    assertAllFinite(seaKing, skBones, label);
    skShouldersAndHead.forEach((j, idx) => {
      const ang = prevQuats[idx].angleTo(j.quaternion);
      maxJointRate = Math.max(maxJointRate, ang / dt);
      assert.ok(ang < 18 * dt, `SeaKing@${fps}fps snapped joint ${j.name} (${(ang / dt).toFixed(2)} >= 18 rad/s) in ${label}`);
      prevQuats[idx].copy(j.quaternion);
    });
    skWrists.forEach((w, idx) => {
      const p = boneWorldPos(w, _tmpV);
      const dist = p.distanceTo(prevWrists[idx]);
      maxWristSpeed = Math.max(maxWristSpeed, dist / dt);
      assert.ok(dist < 50 * dt, `SeaKing@${fps}fps wrist teleport ${w.name} (${(dist / dt).toFixed(1)} >= 50 m/s) in ${label}`);
      prevWrists[idx].copy(p);
    });
  }

  // 2A. Athletic Sprint Pursuit (peakSpeed > 5.5 m/s, thigh/knee stride amplitude > 0.35 rad)
  raid.respawnBoss('leviathan');
  seaKing.phase = 1;
  seaKing.pos.set(seaKing.homeX, seaKing.pos.y, seaKing.homeZ);
  seaKing.yaw = 0;
  P.pos.set(seaKing.homeX, seaKing.pos.y, seaKing.homeZ + 17.0);
  P.hp = P.maxHp;
  P.dead = false;
  tick(dt);
  assert.equal(seaKing.state, 'pursue', `SeaKing@${fps}fps did not enter pursue`);
  seaKing.cooldown = 10.0;
  resetSafetyTrackers();

  let peakPursueSpeed = 0;
  const thighLRest = skThighL.quaternion.clone();
  const thighRRest = skThighR.quaternion.clone();
  const kneeLRest = skKneeL.quaternion.clone();
  const kneeRRest = skKneeR.quaternion.clone();
  let thighLAmp = 0, thighRAmp = 0, kneeLAmp = 0, kneeRAmp = 0;

  for (let i = 0; i < Math.ceil(1.6 * fps); i++) {
    // Keep player ahead so Sea King sustains a clean athletic sprint
    P.pos.set(seaKing.pos.x, seaKing.pos.y, seaKing.pos.z + 13.0);
    seaKing.cooldown = 10.0;
    stepAndCheckSeaKing(`seaKing@${fps}fps pursue`);
    peakPursueSpeed = Math.max(peakPursueSpeed, seaKing.moveSpeed);
    thighLAmp = Math.max(thighLAmp, thighLRest.angleTo(skThighL.quaternion));
    thighRAmp = Math.max(thighRAmp, thighRRest.angleTo(skThighR.quaternion));
    kneeLAmp = Math.max(kneeLAmp, kneeLRest.angleTo(skKneeL.quaternion));
    kneeRAmp = Math.max(kneeRAmp, kneeRRest.angleTo(skKneeR.quaternion));
  }
  const strideAmp = Math.max(thighLAmp, thighRAmp, kneeLAmp, kneeRAmp);
  assert.ok(peakPursueSpeed > 5.5, `SeaKing@${fps}fps pursue peakSpeed too slow: ${peakPursueSpeed.toFixed(2)} m/s`);
  assert.ok(strideAmp > 0.35, `SeaKing@${fps}fps thigh/knee stride too stiff: ${strideAmp.toFixed(3)} rad`);

  // 2B. tidal_ring — Compact 2.35m Sprint-In -> Left Jab -> Right Haymaker -> 360 Spinning Roundhouse Kick -> Hit-and-Run Sprint-Out
  for (const phase of [1, 2]) {
    raid.respawnBoss('leviathan');
    seaKing.phase = phase;
    seaKing.pos.set(seaKing.homeX, seaKing.pos.y, seaKing.homeZ);
    seaKing.yaw = 0;
    P.pos.set(seaKing.homeX, seaKing.pos.y, seaKing.homeZ + 6.5);
    P.hp = P.maxHp;
    P.dead = false;
    tick(dt);
    seaKing.state = 'attack';
    seaKing.attackId = 'tidal_ring';
    seaKing.stateT = 0;
    seaKing.attackStep = 0;
    seaKing.attackSubT = 0;
    seaKing.cooldown = 10.0;
    resetSafetyTrackers();

    const startPos = seaKing.pos.clone();
    let rushAdvance = 0;
    let minDistToPlayer = Infinity;
    let peakRightFistRelZ = -Infinity;
    let peakPunchW = 0;
    let peakKickW = 0;
    let runOutDist = 0;
    const runOutStart = phase === 2 ? 1.72 : 0.98;
    const prevRunPos = seaKing.pos.clone();
    let inRunOut = false;

    for (let i = 0; i < Math.ceil((phase === 2 ? 2.6 : 1.9) * fps); i++) {
      P.hp = P.maxHp;
      prevRunPos.copy(seaKing.pos);
      stepAndCheckSeaKing(`seaKing@${fps}fps tidal_ring P${phase}`);
      const dP = Math.hypot(P.pos.x - seaKing.pos.x, P.pos.z - seaKing.pos.z);
      minDistToPlayer = Math.min(minDistToPlayer, dP);

      const dbg = seaKing.rig.seaKing.getMotionDebug();
      peakPunchW = Math.max(peakPunchW, dbg.punchW);
      peakKickW = Math.max(peakKickW, dbg.kickW);

      if (seaKing.state === 'attack' && seaKing.stateT <= 0.56) {
        rushAdvance = Math.max(rushAdvance, startPos.distanceTo(seaKing.pos));
      }
      if (seaKing.state === 'attack' && seaKing.stateT >= 0.40 && seaKing.stateT <= 0.72) {
        const chestL = boneInBossLocal(skChest, new THREE.Vector3());
        const wristRL = boneInBossLocal(skWrists[1], new THREE.Vector3());
        peakRightFistRelZ = Math.max(peakRightFistRelZ, wristRL.z - chestL.z);
      }
      if (seaKing.state === 'attack' && seaKing.stateT >= runOutStart) {
        if (inRunOut) runOutDist += prevRunPos.distanceTo(seaKing.pos);
        inRunOut = true;
      }
      if (seaKing.state !== 'attack') break;
    }

    const fistThrustDelta = peakRightFistRelZ - idleRelZR;
    assert.ok(
      rushAdvance > 1.2,
      `SeaKing@${fps}fps tidal_ring P${phase} failed to rush in: advance=${rushAdvance.toFixed(2)}m`
    );
    assert.ok(
      minDistToPlayer > 1.5,
      `SeaKing@${fps}fps tidal_ring P${phase} overshot through player: minDist=${minDistToPlayer.toFixed(2)}m`
    );
    assert.ok(
      peakRightFistRelZ > 0.45 && fistThrustDelta > 0.30,
      `SeaKing@${fps}fps tidal_ring P${phase} WRIST_R did not punch forward (+Z): relZ=${peakRightFistRelZ.toFixed(2)}m (delta=${fistThrustDelta.toFixed(2)}m)`
    );
    assert.ok(
      peakPunchW > 0.5 && peakKickW > 0.5,
      `SeaKing@${fps}fps tidal_ring P${phase} missing punch/kick combo: punchW=${peakPunchW.toFixed(2)}, kickW=${peakKickW.toFixed(2)}`
    );
    assert.ok(
      runOutDist > 2.0,
      `SeaKing@${fps}fps tidal_ring P${phase} missing post-punch hit-and-run sprint: runOutDist=${runOutDist.toFixed(2)}m`
    );

    if (phase === 2) {
      console.log(
        `PASS SeaKing@${fps}fps tidal_ring(P2): rush=${rushAdvance.toFixed(2)}m, minDist=${minDistToPlayer.toFixed(2)}m, ` +
        `rightFistZ=+${peakRightFistRelZ.toFixed(2)}m (+${fistThrustDelta.toFixed(2)}m), punchW=${peakPunchW.toFixed(2)}, kickW=${peakKickW.toFixed(2)}, runOut=${runOutDist.toFixed(2)}m`
      );
    }
  }

  // 2C. tidal_geysers — Advancing Alternating Punch + High-Kick Barrage
  raid.respawnBoss('leviathan');
  seaKing.phase = 2;
  seaKing.pos.set(seaKing.homeX, seaKing.pos.y, seaKing.homeZ);
  seaKing.yaw = 0;
  P.pos.set(seaKing.homeX, seaKing.pos.y, seaKing.homeZ + 7.5);
  P.hp = P.maxHp;
  P.dead = false;
  tick(dt);
  seaKing.state = 'attack';
  seaKing.attackId = 'tidal_geysers';
  seaKing.stateT = 0;
  seaKing.attackStep = 0;
  seaKing.attackSubT = 0;
  seaKing.cooldown = 10.0;
  resetSafetyTrackers();

  const geyserStart = seaKing.pos.clone();
  let geyserMove = 0;
  let peakLeftZ = -Infinity, peakRightFootY = -Infinity;
  let peakPunchW = 0, peakKickW = 0;
  let peakPunchT = 0, peakKickT = 0;
  for (let i = 0; i < Math.ceil(3.6 * fps); i++) {
    P.hp = P.maxHp;
    const prev = seaKing.pos.clone();
    stepAndCheckSeaKing(`seaKing@${fps}fps tidal_geysers`);
    geyserMove += prev.distanceTo(seaKing.pos);
    const chestL = boneInBossLocal(skChest, new THREE.Vector3());
    const wl = boneInBossLocal(skWrists[0], new THREE.Vector3()).z - chestL.z;
    const footRY = boneInBossLocal(skAnkleR, new THREE.Vector3()).y;
    const dbg = seaKing.rig.seaKing.getMotionDebug();
    if (wl > peakLeftZ) peakLeftZ = wl;
    if (footRY > peakRightFootY) peakRightFootY = footRY;
    if (dbg.punchW > peakPunchW) { peakPunchW = dbg.punchW; peakPunchT = seaKing.stateT; }
    if (dbg.kickW > peakKickW) { peakKickW = dbg.kickW; peakKickT = seaKing.stateT; }
    if (seaKing.state !== 'attack') break;
  }
  const geyserAdvance = geyserStart.distanceTo(seaKing.pos);
  assert.ok(geyserMove > 2.0 && geyserAdvance > 1.0, `SeaKing@${fps}fps tidal_geysers did not advance: move=${geyserMove.toFixed(2)}m`);
  assert.ok(
    (peakLeftZ - idleRelZL) > 0.25 && peakPunchW > 0.5 && peakKickW > 0.5 && peakRightFootY > 0.55,
    `SeaKing@${fps}fps tidal_geysers missing alternating punches+kicks: LΔ=${(peakLeftZ - idleRelZL).toFixed(2)}m, punchW=${peakPunchW.toFixed(2)}, kickW=${peakKickW.toFixed(2)}, footY=${peakRightFootY.toFixed(2)}m`
  );
  assert.ok(
    Math.abs(peakPunchT - peakKickT) > 0.15,
    `SeaKing@${fps}fps tidal_geysers punch & kick beats did not alternate: tP=${peakPunchT.toFixed(2)}s, tK=${peakKickT.toFixed(2)}s`
  );

  console.log(
    `PASS SeaKing@${fps}fps pursue+geysers: pursuePeak=${peakPursueSpeed.toFixed(2)}m/s, stride=${strideAmp.toFixed(2)}rad, ` +
    `geyserMove=${geyserMove.toFixed(2)}m, L-punchZ=+${peakLeftZ.toFixed(2)}m, R-kickY=${peakRightFootY.toFixed(2)}m, ` +
    `maxJoint=${maxJointRate.toFixed(1)}<18rad/s, maxWrist=${maxWristSpeed.toFixed(1)}<50m/s`
  );
}

raid.dispose();
assert.equal(scene.children.length, 0, `expected empty scene after dispose(), got ${scene.children.length}`);
console.log('PASS test_nemesis_seaking_cinema: ALL 30/60/120 FPS checks & clean dispose()');
