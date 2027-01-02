// node scripts/test_npc_motion_hud.mjs
// Wave 29 Verification Suite:
//   1. NPC Motion, Multi-Speed Locomotion, Role Actions, Companion AI & Smoothness (src/world/npcs.js)
//   2. VRM NPC Full-Body Articulation across VRM 0.x & VRM 1.0 (src/world/npc_vrm.js)
//   3. Compact Glass HUD & Control Panel Contract Check (HTML / CSS / story / portals)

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
const {
  NPC_CAST_DEFS,
  NPC_ID_ALIASES,
  normalizeNPCId,
  createNPCSystem
} = await import('../src/world/npcs.js');
const { createNPCVRMManager } = await import('../src/world/npc_vrm.js');
hooks.deregister();

const ALL_11_ROLES = [
  'ayaka', 'renji', 'sora', 'haku', 'haru',
  'takeshi', 'daiki', 'ken', 'mei', 'hana', 'genkei'
];

const ALL_11_ACTION_KINDS = [
  'pray', 'forge', 'alchemy', 'sage', 'tea',
  'flower', 'play_hop', 'guard_salute', 'chop', 'fish', 'katana_ready'
];

function assertFiniteMatrixTree(root, label) {
  root.updateMatrixWorld(true);
  root.traverse((obj) => {
    for (let i = 0; i < 16; i++) {
      assert.ok(
        Number.isFinite(obj.matrixWorld.elements[i]),
        `NaN/Inf in matrixWorld[${i}] of ${obj.name || obj.type} (${label})`
      );
    }
    if (obj.position) {
      assert.ok(
        Number.isFinite(obj.position.x) && Number.isFinite(obj.position.y) && Number.isFinite(obj.position.z),
        `NaN/Inf in position of ${obj.name || obj.type} (${label})`
      );
    }
    if (obj.rotation) {
      assert.ok(
        Number.isFinite(obj.rotation.x) && Number.isFinite(obj.rotation.y) && Number.isFinite(obj.rotation.z),
        `NaN/Inf in rotation of ${obj.name || obj.type} (${label})`
      );
    }
  });
}

function snapshotRigAngles(rig) {
  const joints = [
    rig.hips, rig.spine, rig.chest, rig.head,
    rig.arm[0].sh, rig.arm[0].el,
    rig.arm[1].sh, rig.arm[1].el,
    rig.leg[0].hip, rig.leg[0].knee,
    rig.leg[1].hip, rig.leg[1].knee
  ];
  const out = [];
  for (let i = 0; i < joints.length; i++) {
    const j = joints[i];
    out.push(j.rotation.x, j.rotation.y, j.rotation.z);
  }
  return out;
}

function maxAngleStep(prev, next) {
  let maxD = 0;
  for (let i = 0; i < prev.length; i++) {
    const d = Math.abs(next[i] - prev[i]);
    if (d > maxD) maxD = d;
  }
  return maxD;
}

function assertTelemetryBounded(npc, label) {
  const numFields = [
    'speed', 'walkW', 'runW', 'dashW', 'actionW', 'actionPh',
    'waveW', 'atkW', 'atkPh', 'turnLean', 'headYaw', 'headPitch', 'walkPh'
  ];
  for (const f of numFields) {
    assert.ok(
      typeof npc[f] === 'number' && Number.isFinite(npc[f]),
      `${npc.id}.${f} must be finite (${label}), got ${npc[f]}`
    );
  }
  assert.ok(npc.speed >= 0 && npc.speed <= 25, `${npc.id}.speed out of range: ${npc.speed} (${label})`);
  for (const w of ['walkW', 'runW', 'dashW', 'actionW', 'waveW', 'atkW']) {
    assert.ok(npc[w] >= 0 && npc[w] <= 1.0001, `${npc.id}.${w} out of [0,1]: ${npc[w]} (${label})`);
  }
  assert.ok(
    npc.turnLean >= -0.351 && npc.turnLean <= 0.351,
    `${npc.id}.turnLean out of [-0.35,0.35]: ${npc.turnLean} (${label})`
  );
  assert.ok(
    npc.headYaw >= -0.651 && npc.headYaw <= 0.651,
    `${npc.id}.headYaw out of [-0.65,0.65]: ${npc.headYaw} (${label})`
  );
  assert.ok(
    npc.headPitch >= -0.251 && npc.headPitch <= 0.251,
    `${npc.id}.headPitch out of [-0.25,0.25]: ${npc.headPitch} (${label})`
  );
}

/* ============================================================================
 * PART 1: NPC MOTION, SMOOTHNESS & COMPANION AI (src/world/npcs.js)
 * ==========================================================================*/
console.log('--- PART 1: NPC Motion & Smoothness (src/world/npcs.js) ---');

// 1.1 Static GLSL pow( hygiene check on npcs.js (allow JS Math.pow, forbid bare GLSL pow()
const npcsSrc = await readFile(new URL('../src/world/npcs.js', import.meta.url), 'utf8');
const barePowMatches = npcsSrc.match(/(?<!Math\.)\bpow\s*\(/g) || [];
assert.equal(
  barePowMatches.length,
  0,
  `src/world/npcs.js must contain 0 bare/GLSL pow( calls, found ${barePowMatches.length}`
);

// 1.2 Instantiate createNPCSystem in headless scene with mock groundY, P, monsters & village spots
const scene = new THREE.Scene();
const groundY = (x, z) => 2.0 + Math.sin(x * 0.03) * 0.15 + Math.cos(z * 0.03) * 0.15;
const P = {
  pos: new THREE.Vector3(0, groundY(0, 0), 0),
  face: 0,
  speed: 0,
  lvl: 5,
  dead: false
};
const G = { run: true };
const burstLog = [];
const mockSpots = {
  ayaka:   { x: 4.8,  z: -12.6, rotY: -0.35 },
  renji:   { x: -16.8, z: -4.2, rotY: 1.35 },
  anvil:   { x: -15.4, z: -3.8 },
  sora:    { x: 15.8, z: 3.8,   rotY: -1.45 },
  haku:    { x: 22.0, z: -18.0, rotY: 0.4 },
  genkei:  { x: -3.5, z: -16.5, rotY: 0.15 },
  takeshi: { x: 0.5,  z: 14.0,  rotY: 0.0 },
  mei:     { x: -12.0, z: 8.5,  rotY: 0.9 },
  hana:    { x: 8.0,  z: 6.0,   rotY: -0.7 },
  ken:     { x: -24.0, z: 16.0, rotY: 2.1 },
  haru:    { x: 2.0,  z: 4.0,   rotY: 0.2 },
  daiki:   { x: 20.0, z: 12.0,  rotY: -1.1 },
  villagerPath: [
    { x: 8, z: 6 }, { x: 12, z: 2 }, { x: 6, z: -4 }, { x: 4, z: 4 }
  ],
  kidPath: [
    { x: 2, z: 4 }, { x: 9, z: 4 }, { x: 9, z: -3 }, { x: 2, z: -3 }
  ]
};

let deepWater = false;
const npcSys = createNPCSystem({
  heightAt: (x, z) => deepWater ? -4.5 : groundY(x, z),
  THREE,
  scene,
  groundY,
  WATER_Y: -1.2,
  P,
  G,
  spots: mockSpots,
  burst: (...args) => burstLog.push(args)
});

assert.ok(NPC_CAST_DEFS.length >= 11, `expected at least 11 NPC_CAST_DEFS, got ${NPC_CAST_DEFS.length}`);
assert.equal(npcSys.npcs.length, NPC_CAST_DEFS.length, 'expected all NPC_CAST_DEFS built');
assert.equal(normalizeNPCId('genkei'), 'elder', 'genkei alias must resolve to elder');
assert.ok(NPC_ID_ALIASES.genkei === 'elder', 'NPC_ID_ALIASES must map genkei -> elder');

// Verify every named role alias lookup + every built NPC's rig, geometry NaN hygiene, and runtime onBeforeCompile GLSL pow( hygiene
for (const roleId of ALL_11_ROLES) {
  assert.ok(npcSys.getNPC(roleId), `missing NPC for role "${roleId}"`);
}
let inspectedMeshes = 0;
let inspectedShaders = 0;
const seenMats = new Set();
for (const npc of npcSys.npcs) {
  const roleId = npc.id;
  assert.ok(npc.rig && npc.rig.hips && npc.rig.spine && npc.rig.chest && npc.rig.head, `${roleId} missing core spine rig`);
  assert.ok(npc.rig.arm[0]?.sh && npc.rig.arm[0]?.el && npc.rig.arm[1]?.sh && npc.rig.arm[1]?.el, `${roleId} missing arm rig`);
  assert.ok(npc.rig.leg[0]?.hip && npc.rig.leg[0]?.knee && npc.rig.leg[1]?.hip && npc.rig.leg[1]?.knee, `${roleId} missing leg rig`);

  npc.root.traverse((obj) => {
    if (!obj.isMesh) return;
    inspectedMeshes++;
    const posAttr = obj.geometry?.attributes?.position;
    if (posAttr) {
      for (let i = 0; i < posAttr.count; i++) {
        assert.ok(
          Number.isFinite(posAttr.getX(i)) && Number.isFinite(posAttr.getY(i)) && Number.isFinite(posAttr.getZ(i)),
          `NaN vertex in ${roleId} mesh ${obj.name || ''}`
        );
      }
    }
    const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
    for (const m of mats) {
      if (!m || seenMats.has(m)) continue;
      seenMats.add(m);
      if (m.isShaderMaterial) {
        inspectedShaders++;
        assert.equal(/\bpow\s*\(/.test(m.vertexShader || ''), false, `ShaderMaterial vertexShader has pow( in ${roleId}`);
        assert.equal(/\bpow\s*\(/.test(m.fragmentShader || ''), false, `ShaderMaterial fragmentShader has pow( in ${roleId}`);
      } else if (typeof m.onBeforeCompile === 'function' && m.onBeforeCompile !== THREE.Material.prototype.onBeforeCompile) {
        const fakeShader = {
          uniforms: {},
          vertexShader: '#include <common>\n#include <begin_vertex>\n#include <project_vertex>',
          fragmentShader: '#include <common>\n#include <color_fragment>\n#include <normal_fragment_maps>\n#include <lights_fragment_end>\n#include <emissivemap_fragment>\n#include <opaque_fragment>\n#include <tonemapping_fragment>\n#include <dithering_fragment>'
        };
        m.onBeforeCompile(fakeShader, {});
        inspectedShaders++;
        assert.equal(/\bpow\s*\(/.test(fakeShader.vertexShader), false, `onBeforeCompile vertexShader has pow( in ${roleId}`);
        assert.equal(/\bpow\s*\(/.test(fakeShader.fragmentShader), false, `onBeforeCompile fragmentShader has pow( in ${roleId}`);
      }
    }
  });
}
assertFiniteMatrixTree(npcSys.group, 'initial build');
console.log(`PASS 1.1-1.2: ${npcSys.npcs.length}/${NPC_CAST_DEFS.length} NPCs (all 11 required roles + city cast) built cleanly (${inspectedMeshes} meshes, ${inspectedShaders} shaders, 0 GLSL pow(, 0 NaN)`);

// 1.3 Test forceTestState & live updates across 30 / 60 / 120 FPS for idle, walk, run, dash, action, combat
//     covering ALL 11 roles and verifying smooth angular transitions (max single-frame bone delta <= 1.5 rad!)
const FPS_RATES = [30, 60, 120];
const TEST_MODES = ['idle', 'walk', 'run', 'dash', 'action', 'combat', 'idle'];
let simT = 0;
let worstProcBoneDelta = 0;

// Place player far enough initially so proximity wave doesn't interfere with forced mode checks,
// then keep each NPC in forced mode (which bypasses distance culling).
P.pos.set(0, groundY(0, 0), 30);
npcSys.update(1 / 60, simT, P.pos);

const seenActionKinds = new Set();
for (const fps of FPS_RATES) {
  const dt = 1 / fps;
  const stepsPerMode = Math.max(12, Math.round(fps * 0.45));
  for (const mode of TEST_MODES) {
    assert.equal(npcSys.forceTestState('all', mode), true, `forceTestState('all', '${mode}') failed`);
    const prevAngles = new Map();
    for (const npc of npcSys.npcs) {
      prevAngles.set(npc.id, snapshotRigAngles(npc.rig));
    }

    for (let s = 0; s < stepsPerMode; s++) {
      simT += dt;
      npcSys.update(dt, simT, P.pos);

      for (const npc of npcSys.npcs) {
        assertTelemetryBounded(npc, `fps=${fps} mode=${mode} step=${s}`);
        const cur = snapshotRigAngles(npc.rig);
        const prev = prevAngles.get(npc.id);
        const delta = maxAngleStep(prev, cur);
        if (delta > worstProcBoneDelta) worstProcBoneDelta = delta;
        assert.ok(
          delta <= 1.5,
          `Bone snap > 1.5 rad on ${npc.id} at ${fps}FPS mode=${mode} step=${s}: ${delta.toFixed(3)} rad`
        );
        prevAngles.set(npc.id, cur);
      }
    }

    // Verify expected steady-state telemetry for each forced mode
    const snap = npcSys.getMotionSnapshot();
    assert.equal(snap.length, npcSys.npcs.length, 'getMotionSnapshot must return all built NPCs');
    for (const rec of snap) {
      assert.equal(rec.gaitMode, mode, `${rec.id} gaitMode mismatch at ${fps}FPS`);
      seenActionKinds.add(rec.actionKind);
      if (mode === 'walk') assert.ok(rec.walkW > 0.7, `${rec.id} walkW too low in walk: ${rec.walkW}`);
      if (mode === 'run') assert.ok(rec.runW > 0.7, `${rec.id} runW too low in run: ${rec.runW}`);
      if (mode === 'dash') assert.ok(rec.dashW > 0.7, `${rec.id} dashW too low in dash: ${rec.dashW}`);
      if (mode === 'action') assert.ok(rec.actionW > 0.7, `${rec.id} actionW too low in action: ${rec.actionW}`);
    }
  }
}

for (const kind of ALL_11_ACTION_KINDS) {
  assert.ok(seenActionKinds.has(kind), `Missing actionKind "${kind}" across 11 NPCs`);
}
assertFiniteMatrixTree(npcSys.group, 'post 30/60/120 FPS forced sweep');
assert.equal(npcSys.forceTestState('all', null), true, 'clearing forced test state failed');
console.log(
  `PASS 1.3: 30/60/120 FPS mode transitions across all 11 roles & 11 actionKinds (maxBoneDelta=${worstProcBoneDelta.toFixed(3)} rad <= 1.5 rad)`
);

// 1.4 Proximity greeting wave check (Kaito stands 2.5m away from Ayaka & Sora -> waveW > 0.3)
const ayaka = npcSys.getNPC('ayaka');
P.pos.set(ayaka.pos.x, groundY(ayaka.pos.x, ayaka.pos.z + 2.5), ayaka.pos.z + 2.5);
for (let i = 0; i < 45; i++) {
  simT += 1 / 60;
  npcSys.update(1 / 60, simT, P.pos);
}
assert.ok(ayaka.waveW > 0.3, `Expected Ayaka waveW > 0.3 at 2.5m, got ${ayaka.waveW.toFixed(3)}`);
assertTelemetryBounded(ayaka, 'proximity wave');
console.log(`PASS 1.4: Proximity greeting wave verified (Ayaka waveW=${ayaka.waveW.toFixed(3)} > 0.3 at 2.5m)`);

// 1.5 Live free-roam simulation (Haru, Takeshi, Hana, Daiki, Mei, Artisans)
P.pos.set(45, groundY(45, 45), 45); // inside 65m cull radius, outside greet stop radius
const observedNaturalModes = new Set();
for (let i = 0; i < 300; i++) {
  simT += 1 / 60;
  npcSys.update(1 / 60, simT, P.pos);
  for (const npc of npcSys.npcs) {
    assertTelemetryBounded(npc, `live-roam frame ${i}`);
    if (npc.id === 'haru' || npc.id === 'takeshi') observedNaturalModes.add(npc.gaitMode);
  }
}
assert.ok(
  observedNaturalModes.has('walk') || observedNaturalModes.has('run') || observedNaturalModes.has('action'),
  `Expected natural live patrol modes, got ${[...observedNaturalModes].join(',')}`
);

// 1.6 Haku Companion AI: Follow (walk), Sprint (run), Catch-up Wind-Dash (dash), and Combat Assist!
const haku = npcSys.getNPC('haku');
assert.equal(npcSys.setCompanionActive(true), true, 'setCompanionActive(true) must return true');
assert.equal(npcSys.isCompanionActive(), true, 'isCompanionActive() must be true');

// 1.6a Walk pace (Kaito ~4.5m ahead)
P.pos.set(0, groundY(0, 0), 0);
P.face = 0;
P.speed = 2.0;
haku.pos.set(0, groundY(0, -4.5), -4.5);
haku.speed = 0;
haku.dashCd = 0;
haku.dashT = 0;
let hakuPeakWalk = 0;
for (let i = 0; i < 45; i++) {
  simT += 1 / 60;
  npcSys.update(1 / 60, simT, P.pos, []);
  if (haku.walkW > hakuPeakWalk) hakuPeakWalk = haku.walkW;
}
assert.ok(hakuPeakWalk > 0.4, `Expected Haku companion walkW > 0.4, got ${hakuPeakWalk.toFixed(3)}`);

// 1.6b Sprint pace (Kaito ~9.5m ahead, running)
P.pos.set(0, groundY(0, 9.5), 9.5);
P.speed = 5.5;
haku.pos.set(0, groundY(0, 0), 0);
haku.dashCd = 5; // isolate sprint before dash
let hakuPeakRun = 0;
for (let i = 0; i < 40; i++) {
  simT += 1 / 60;
  npcSys.update(1 / 60, simT, P.pos, []);
  if (haku.runW > hakuPeakRun) hakuPeakRun = haku.runW;
}
assert.ok(hakuPeakRun > 0.5, `Expected Haku companion runW > 0.5, got ${hakuPeakRun.toFixed(3)}`);

// 1.6c Catch-up Anime Wind-Dash (Kaito ~16m away, dashCd = 0)
P.pos.set(0, groundY(0, 16.0), 16.0);
P.speed = 6.0;
haku.pos.set(0, groundY(0, 0), 0);
haku.dashCd = 0;
haku.dashT = 0;
let hakuPeakDash = 0;
let hakuPeakDashSpeed = 0;
for (let i = 0; i < 35; i++) {
  simT += 1 / 60;
  npcSys.update(1 / 60, simT, P.pos, []);
  if (haku.dashW > hakuPeakDash) hakuPeakDash = haku.dashW;
  if (haku.speed > hakuPeakDashSpeed) hakuPeakDashSpeed = haku.speed;
}
assert.ok(hakuPeakDash > 0.45, `Expected Haku catch-up dashW > 0.45, got ${hakuPeakDash.toFixed(3)}`);
assert.ok(hakuPeakDashSpeed > 7.5, `Expected Haku dash speed > 7.5 m/s, got ${hakuPeakDashSpeed.toFixed(2)}`);

// 1.6d Combat Assist against mock monster
P.pos.set(0, groundY(0, 0), 0);
P.speed = 0;
haku.pos.set(1.5, groundY(1.5, 0), 0);
haku.atkCd = 0;
haku.atkT = 0;
haku.dashT = 0;
const mockMonsters = [
  {
    active: true,
    dying: 0,
    hp: 150,
    sc: 1.0,
    pos: new THREE.Vector3(3.0, groundY(3.0, 0), 0)
  }
];
let damageHits = 0;
let totalDmgDealt = 0;
let hakuPeakAtk = 0;
for (let i = 0; i < 60; i++) {
  simT += 1 / 60;
  npcSys.update(1 / 60, simT, P.pos, mockMonsters, (m, dmg) => {
    damageHits++;
    totalDmgDealt += dmg;
    m.hp = Math.max(0, m.hp - dmg);
  });
  if (haku.atkW > hakuPeakAtk) hakuPeakAtk = haku.atkW;
  assertTelemetryBounded(haku, `haku combat frame ${i}`);
}
assert.ok(hakuPeakAtk > 0.5, `Expected Haku combat atkW > 0.5, got ${hakuPeakAtk.toFixed(3)}`);
assert.ok(damageHits >= 1 && totalDmgDealt > 0, `Expected Haku to damage mock monster, hits=${damageHits}`);
assertFiniteMatrixTree(npcSys.group, 'post Haku companion AI');
console.log(
  `PASS 1.5-1.6: Haku companion walk(${hakuPeakWalk.toFixed(2)}) / run(${hakuPeakRun.toFixed(2)}) / dash(${hakuPeakDash.toFixed(2)}, ${hakuPeakDashSpeed.toFixed(1)} m/s) / combat(atkW=${hakuPeakAtk.toFixed(2)}, hits=${damageHits}, dmg=${totalDmgDealt})`
);

// Far patrols must advance on every rendered frame, including beyond the VRM physics radius.
const walker = npcSys.getNPC('hana');
walker.patrolPath = [{ x: walker.pos.x + 20, z: walker.pos.z }, { x: walker.pos.x, z: walker.pos.z }];
walker.wpIdx = 0;
walker.wpPause = 0;
for (const distance of [38, 52, 60]) {
  const observer = walker.pos.clone();
  observer.z += distance;
  for (let i = 0; i < 30; i++) {
    const prevX = walker.pos.x;
    npcSys.update(1 / 120, simT += 1 / 120, observer, []);
    assert.ok(walker.pos.x > prevX, 'Patrol stalled at ' + distance + 'm');
    assert.equal(walker.root.position.x, walker.pos.x, 'Visible patrol lagged behind simulation');
  }
}

// Exercise Haku's activity layer on the real articulated fallback rig.
P.pos.set(0, groundY(0, 0), 0);
P.speed = 0;
P.face = 0;
haku.pos.set(1.5, groundY(1.5, -2.4), -2.4);
const advanceHaku = seconds => {
  for (let i = 0; i < seconds * 60; i++) npcSys.update(1 / 60, simT += 1 / 60, P.pos, []);
};
P.posture = 'sit';
advanceHaku(2.1);
assert.ok(haku.rig.hips.position.y < haku.rig.hipBaseY - 0.69);
P.holdPose = { active: true, propId: 'water', blend: 1, useT: 1 };
advanceHaku(0.8);
const glass = scene.getObjectByName('HakuWater');
assert.ok(glass?.visible);
const distanceTo = joint => glass.getWorldPosition(new THREE.Vector3()).distanceTo(joint.getWorldPosition(new THREE.Vector3()));
assert.ok(distanceTo(haku.rig.head) < 0.33 && distanceTo(haku.rig.arm[1].hand) < 0.02);
P.holdPose = null;
P.posture = 'sleep';
advanceHaku(1.6);
assert.ok(haku.rig.hips.rotation.x < -1.35 && haku.companionPose.blink > 0.95);
assert.equal(glass.visible, false);
P.posture = 'stand';
advanceHaku(1);
deepWater = true;
advanceHaku(1);
assert.ok(haku.swimming && haku.companionPose.swim > 0.99);
assert.ok(Math.abs(haku.pos.y + 2.28) < 0.015);
P.pos.z += 9;
advanceHaku(0.45);
assert.ok(haku.rig.hips.rotation.x > 0.7 && haku.companionPose.stroke.rBend > 0.2);
deepWater = false;
advanceHaku(1);
assert.ok(!haku.swimming && haku.companionPose.swim < 0.01);
console.log('PASS Haku seated sip, sleep, water entry, swimming and shore recovery');

// 1.7 Clean dispose()
const childrenBeforeDispose = scene.children.length;
npcSys.dispose();
assert.equal(scene.children.length, childrenBeforeDispose - 1, 'npcSys.dispose() must remove NPC group from scene');
assert.equal(scene.children.length, 0, 'scene should have 0 remaining children after npcSys.dispose()');
console.log('PASS 1.7: npcSys.dispose() cleanly removed all scene objects');

/* ============================================================================
 * PART 2: VRM NPC FULL ARTICULATION (src/world/npc_vrm.js)
 * ==========================================================================*/
console.log('\n--- PART 2: VRM NPC Full Articulation (src/world/npc_vrm.js) ---');

function createMockVRM(metaVersion) {
  const isV0 = metaVersion === '0';
  const rootScene = new THREE.Group();
  rootScene.name = `mock_vrm_v${metaVersion}`;

  // Simple body mesh so Box3 height normalization works identically to a real VRM
  const bodyGeo = new THREE.BoxGeometry(0.45, 1.65, 0.25);
  const bodyMesh = new THREE.Mesh(bodyGeo, new THREE.MeshBasicMaterial());
  bodyMesh.position.set(0, 0.825, 0);
  rootScene.add(bodyMesh);

  // Build normalized humanoid skeleton matching VRM 0.x (-Z forward before rotateVRM0 -> +Z after)
  // vs VRM 1.0 (+Z forward directly).
  const dir = isV0 ? -1 : 1; // VRM0 faces -Z initially; VRMUtils.rotateVRM0 rotates scene 180 deg around Y!

  const bones = {};
  const makeBone = (name, parent, x, y, z) => {
    const b = new THREE.Object3D();
    b.name = name;
    b.position.set(x, y, z);
    parent.add(b);
    bones[name] = b;
    return b;
  };

  const hips = makeBone('hips', rootScene, 0, 0.92, 0);
  const spine = makeBone('spine', hips, 0, 0.14, 0);
  const chest = makeBone('chest', spine, 0, 0.16, 0);
  const upperChest = makeBone('upperChest', chest, 0, 0.14, 0);
  const neck = makeBone('neck', upperChest, 0, 0.12, 0);
  const head = makeBone('head', neck, 0, 0.12, 0);

  // Left arm extends along +X in VRM 1.0, -X in unrotated VRM 0.x (so after rotateVRM0 it is +X!)
  const lSh = makeBone('leftShoulder', upperChest, 0.08 * dir, 0.06, 0);
  const lUA = makeBone('leftUpperArm', lSh, 0.10 * dir, 0, 0);
  const lLA = makeBone('leftLowerArm', lUA, 0.26 * dir, 0, 0);
  const lHand = makeBone('leftHand', lLA, 0.24 * dir, 0, 0);

  const rSh = makeBone('rightShoulder', upperChest, -0.08 * dir, 0.06, 0);
  const rUA = makeBone('rightUpperArm', rSh, -0.10 * dir, 0, 0);
  const rLA = makeBone('rightLowerArm', rUA, -0.26 * dir, 0, 0);
  const rHand = makeBone('rightHand', rLA, -0.24 * dir, 0, 0);

  // Finger chains
  const fingerNames = ['Index', 'Middle', 'Ring', 'Little'];
  for (let i = 0; i < fingerNames.length; i++) {
    const fn = fingerNames[i];
    const lp = makeBone(`left${fn}Proximal`, lHand, 0.06 * dir, 0, (0.02 - i * 0.012) * dir);
    makeBone(`left${fn}Intermediate`, lp, 0.03 * dir, 0, 0);
    const rp = makeBone(`right${fn}Proximal`, rHand, -0.06 * dir, 0, (0.02 - i * 0.012) * dir);
    makeBone(`right${fn}Intermediate`, rp, -0.03 * dir, 0, 0);
  }

  // Legs downward (-Y), feet forward (+Z in VRM1, -Z in unrotated VRM0)
  const lUL = makeBone('leftUpperLeg', hips, 0.10 * dir, -0.06, 0);
  const lLL = makeBone('leftLowerLeg', lUL, 0, -0.42, 0);
  const lFoot = makeBone('leftFoot', lLL, 0, -0.40, 0);
  makeBone('leftToes', lFoot, 0, -0.04, 0.12 * dir);

  const rUL = makeBone('rightUpperLeg', hips, -0.10 * dir, -0.06, 0);
  const rLL = makeBone('rightLowerLeg', rUL, 0, -0.42, 0);
  const rFoot = makeBone('rightFoot', rLL, 0, -0.40, 0);
  makeBone('rightToes', rFoot, 0, -0.04, 0.12 * dir);

  const exprValues = { blink: 0, happy: 0, joy: 0, angry: 0 };
  const exprCalls = [];
  const updateDts = [];

  const vrm = {
    meta: { metaVersion },
    scene: rootScene,
    humanoid: {
      getNormalizedBoneNode(name) {
        return bones[name] || null;
      }
    },
    expressionManager: {
      getExpression(name) {
        return Object.prototype.hasOwnProperty.call(exprValues, name) ? { name } : null;
      },
      setValue(name, val) {
        assert.ok(Number.isFinite(val), `VRM expression "${name}" received non-finite value: ${val}`);
        exprValues[name] = val;
        exprCalls.push({ name, val });
      }
    },
    update(dt) {
      updateDts.push(dt);
    }
  };

  return { vrm, bones, exprValues, exprCalls, updateDts, bodyGeo };
}

function snapshotVRMBones(bones) {
  const keys = Object.keys(bones);
  const vals = [];
  for (let i = 0; i < keys.length; i++) {
    const b = bones[keys[i]];
    vals.push(b.rotation.x, b.rotation.y, b.rotation.z);
  }
  return vals;
}

function assertAllVRMBonesFinite(bones, label) {
  for (const [name, b] of Object.entries(bones)) {
    assert.ok(
      Number.isFinite(b.rotation.x) && Number.isFinite(b.rotation.y) && Number.isFinite(b.rotation.z),
      `NaN/Inf rotation on VRM bone "${name}" (${label})`
    );
    assert.ok(
      Number.isFinite(b.position.x) && Number.isFinite(b.position.y) && Number.isFinite(b.position.z),
      `NaN/Inf position on VRM bone "${name}" (${label})`
    );
  }
}

for (const metaVersion of ['0', '1']) {
  const mock = createMockVRM(metaVersion);
  let deepDisposed = false;

  class MockGLTFLoader {
    register() {}
    async loadAsync() {
      return { scene: mock.vrm.scene, userData: { vrm: mock.vrm } };
    }
  }

  const vrmScene = new THREE.Scene();
  const vrmMgr = createNPCVRMManager({
    THREE,
    GLTFLoader: MockGLTFLoader,
    importVRM: async () => ({
      VRMLoaderPlugin: class {},
      VRMUtils: {
        removeUnnecessaryVertices() {},
        combineSkeletons() {},
        rotateVRM0(v) {
          v.scene.rotation.y = Math.PI;
        },
        deepDispose() {
          deepDisposed = true;
        }
      }
    })
  });

  const procRoot = new THREE.Group();
  const npc = {
    id: 'haku',
    pos: new THREE.Vector3(0, 0, 0),
    rotY: 0,
    idlePh: 0.5,
    speed: 0,
    gaitMode: 'idle',
    walkW: 0,
    runW: 0,
    dashW: 0,
    actionKind: 'katana_ready',
    actionW: 0,
    actionPh: 0,
    waveW: 0,
    atkW: 0,
    atkPh: 0,
    combo: 0,
    turnLean: 0,
    headYaw: 0,
    headPitch: 0,
    walkPh: 0,
    vrmState: null
  };

  await vrmMgr.attach(npc, `mock_npc_v${metaVersion}.vrm`, vrmScene, 1.72);
  assert.ok(npc.vrmState && npc.vrmState.ok, `VRM v${metaVersion} attach failed`);
  assert.equal(vrmScene.children.length, 1, `VRM v${metaVersion} wrap must be added to scene`);

  const s = npc.vrmState;
  const b = mock.bones;
  let t = 0;

  // Baseline idle settle
  for (let i = 0; i < 30; i++) {
    t += 1 / 60;
    const shown = vrmMgr.update(npc, 1 / 60, t, 100, procRoot);
    assert.equal(shown, true, 'VRM must be shown at distSq=100');
    assert.equal(procRoot.visible, false, 'procRoot must hide when VRM is visible');
    assertAllVRMBonesFinite(b, `v${metaVersion} idle`);
  }
  const idleHipY = b.hips.position.y;
  const idleTorsoLean = s.torsoFwdSign * (b.spine.rotation.x + b.chest.rotation.x + b.upperChest.rotation.x);
  const idleRightArmDrop = Math.abs(b.rightUpperArm.rotation.z);

  // Check walk, run, dash across 30 / 60 / 120 FPS + record articulation peaks
  let maxElbow = 0;
  let maxKnee = 0;
  let maxFoot = 0;
  let maxFinger = 0;
  let maxRunTorsoLean = -999;
  let maxDashTorsoLean = -999;
  let minDashHipY = 999;
  let worstVrmStepDelta = 0;

  const vrmModes = [
    { name: 'walk', walkW: 1, runW: 0, dashW: 0, speed: 2.0 },
    { name: 'run',  walkW: 0, runW: 1, dashW: 0, speed: 6.2 },
    { name: 'dash', walkW: 0, runW: 0, dashW: 1, speed: 13.0 },
    { name: 'idle', walkW: 0, runW: 0, dashW: 0, speed: 0.0 }
  ];

  for (const fps of FPS_RATES) {
    const dt = 1 / fps;
    const frames = Math.max(18, Math.round(fps * 0.6));
    let prevSnap = snapshotVRMBones(b);

    for (const m of vrmModes) {
      npc.gaitMode = m.name;
      npc.walkW = m.walkW;
      npc.runW = m.runW;
      npc.dashW = m.dashW;
      npc.speed = m.speed;
      npc.actionW = 0;
      npc.waveW = 0;
      npc.atkW = 0;
      npc.turnLean = m.name === 'run' ? 0.22 : m.name === 'dash' ? -0.25 : 0;

      for (let i = 0; i < frames; i++) {
        t += dt;
        npc.walkPh += dt * (m.speed > 0.1 ? 3.0 + m.speed * 1.5 : 0);
        vrmMgr.update(npc, dt, t, 64, procRoot);
        assertAllVRMBonesFinite(b, `v${metaVersion} fps=${fps} ${m.name}`);

        const curSnap = snapshotVRMBones(b);
        const stepD = maxAngleStep(prevSnap, curSnap);
        if (stepD > worstVrmStepDelta) worstVrmStepDelta = stepD;
        assert.ok(
          stepD <= 1.5,
          `VRM v${metaVersion} bone snap > 1.5 rad at ${fps}FPS ${m.name}: ${stepD.toFixed(3)}`
        );
        prevSnap = curSnap;

        maxElbow = Math.max(maxElbow, Math.abs(b.leftLowerArm.rotation.y), Math.abs(b.rightLowerArm.rotation.y));
        maxKnee = Math.max(maxKnee, Math.abs(b.leftLowerLeg.rotation.x), Math.abs(b.rightLowerLeg.rotation.x));
        maxFoot = Math.max(maxFoot, Math.abs(b.leftFoot.rotation.x), Math.abs(b.rightFoot.rotation.x));
        maxFinger = Math.max(
          maxFinger,
          Math.abs(b.leftIndexProximal.rotation.z),
          Math.abs(b.rightIndexProximal.rotation.z)
        );

        const torsoFwd = s.torsoFwdSign * (b.spine.rotation.x + b.chest.rotation.x + b.upperChest.rotation.x);
        if (m.name === 'run') maxRunTorsoLean = Math.max(maxRunTorsoLean, torsoFwd);
        if (m.name === 'dash') {
          maxDashTorsoLean = Math.max(maxDashTorsoLean, torsoFwd);
          minDashHipY = Math.min(minDashHipY, b.hips.position.y);
        }
      }
    }
  }

  assert.ok(maxElbow > 0.8, `VRM v${metaVersion} elbows must articulate strongly (got ${maxElbow.toFixed(3)})`);
  assert.ok(maxKnee > 0.5, `VRM v${metaVersion} knees must articulate strongly (got ${maxKnee.toFixed(3)})`);
  assert.ok(maxFoot > 0.2, `VRM v${metaVersion} feet must articulate (got ${maxFoot.toFixed(3)})`);
  assert.ok(maxFinger > 0.4, `VRM v${metaVersion} fingers must curl (got ${maxFinger.toFixed(3)})`);
  assert.ok(
    maxRunTorsoLean > idleTorsoLean + 0.12,
    `VRM v${metaVersion} run must lean torso forward (${maxRunTorsoLean.toFixed(3)} vs idle ${idleTorsoLean.toFixed(3)})`
  );
  assert.ok(
    maxDashTorsoLean > maxRunTorsoLean,
    `VRM v${metaVersion} dash must lean torso deeper than run (${maxDashTorsoLean.toFixed(3)} vs ${maxRunTorsoLean.toFixed(3)})`
  );
  assert.ok(
    minDashHipY < idleHipY - 0.06,
    `VRM v${metaVersion} dash must crouch hips (${minDashHipY.toFixed(3)} vs idle ${idleHipY.toFixed(3)})`
  );

  // Test ALL 11 actionKinds
  npc.walkW = 0; npc.runW = 0; npc.dashW = 0; npc.speed = 0;
  npc.gaitMode = 'action';
  npc.actionW = 1;
  npc.waveW = 0;
  npc.atkW = 0;
  for (const kind of ALL_11_ACTION_KINDS) {
    npc.actionKind = kind;
    for (let i = 0; i < 20; i++) {
      t += 1 / 60;
      npc.actionPh += (1 / 60) * 3.0;
      vrmMgr.update(npc, 1 / 60, t, 49, procRoot);
      assertAllVRMBonesFinite(b, `v${metaVersion} action=${kind}`);
    }
  }

  // Test Friendly Wave overlay (right arm raises & joy/happy expression activates!)
  npc.actionW = 0;
  npc.waveW = 1;
  npc.atkW = 0;
  npc.gaitMode = 'idle';
  let minWaveArmDrop = 999;
  let maxWaveArmFwd = -999;
  let maxWaveJoy = 0;
  for (let i = 0; i < 40; i++) {
    t += 1 / 60;
    vrmMgr.update(npc, 1 / 60, t, 16, procRoot);
    assertAllVRMBonesFinite(b, `v${metaVersion} wave`);
    // During wave, right arm lifts away from relaxed hanging drop (-0.36 vs 1.26) & pitches forward
    minWaveArmDrop = Math.min(minWaveArmDrop, Math.abs(b.rightUpperArm.rotation.z));
    maxWaveArmFwd = Math.max(maxWaveArmFwd, Math.abs(b.rightUpperArm.rotation.x));
    maxWaveJoy = Math.max(maxWaveJoy, mock.exprValues.happy, mock.exprValues.joy);
  }
  assert.ok(
    minWaveArmDrop < idleRightArmDrop - 0.4 || maxWaveArmFwd > 0.35,
    `VRM v${metaVersion} wave must raise right arm (drop ${minWaveArmDrop.toFixed(3)} vs idle ${idleRightArmDrop.toFixed(3)}, fwd ${maxWaveArmFwd.toFixed(3)})`
  );
  assert.ok(maxWaveJoy > 0.25, `VRM v${metaVersion} wave must smile via happy/joy expression (got ${maxWaveJoy.toFixed(3)})`);

  // Test 3-hit Combat Slash (atkW across combos 0, 1, 2)
  npc.waveW = 0;
  npc.atkW = 1;
  npc.gaitMode = 'combat';
  let maxFocusExpr = 0;
  for (let combo = 0; combo < 3; combo++) {
    npc.combo = combo;
    for (let i = 0; i < 18; i++) {
      t += 1 / 60;
      npc.atkPh = i / 17;
      vrmMgr.update(npc, 1 / 60, t, 25, procRoot);
      assertAllVRMBonesFinite(b, `v${metaVersion} atk combo=${combo}`);
      maxFocusExpr = Math.max(maxFocusExpr, mock.exprValues.angry);
    }
  }
  assert.ok(maxFocusExpr > 0.3, `VRM v${metaVersion} combat must trigger focus/angry expression (got ${maxFocusExpr.toFixed(3)})`);

  // Test HUGE dt spikes (dt = 0.25s and dt = 2.5s) -> vrm.update(stepDt) MUST be capped <= 0.035s!
  const beforeSpikeCount = mock.updateDts.length;
  vrmMgr.update(npc, 0.25, t + 0.25, 25, procRoot);
  vrmMgr.update(npc, 2.5, t + 2.75, 25, procRoot);
  const spikeDts = mock.updateDts.slice(beforeSpikeCount);
  assert.equal(spikeDts.length, 2, `VRM v${metaVersion} must call vrm.update on spike frames`);
  for (const sdt of spikeDts) {
    assert.ok(sdt > 0 && sdt <= 0.035, `VRM v${metaVersion} vrm.update(dt) spike not capped <= 0.035s: got ${sdt}`);
  }
  assertAllVRMBonesFinite(b, `v${metaVersion} post dt-spike`);

  // Adversarial NaN telemetry test -> zero NaN leakage into bones or expressions
  npc.walkW = NaN; npc.runW = Infinity; npc.dashW = -Infinity;
  npc.turnLean = NaN; npc.headYaw = NaN; npc.headPitch = NaN;
  vrmMgr.update(npc, NaN, NaN, 25, procRoot);
  assertAllVRMBonesFinite(b, `v${metaVersion} NaN resilience`);

  // Distance guards: > SHOW_DIST_SQ (58^2) hides VRM and shows procRoot; between 44^2..58^2 shows VRM without stepping
  const shownFar = vrmMgr.update(npc, 1 / 60, t + 3, 62 * 62, procRoot);
  assert.equal(shownFar, false, 'VRM must hide beyond 58m');
  assert.equal(procRoot.visible, true, 'procRoot must be shown when VRM is hidden');

  const countBeforeFreeze = mock.updateDts.length;
  const shownMid = vrmMgr.update(npc, 1 / 60, t + 3.02, 50 * 50, procRoot);
  assert.equal(shownMid, true, 'VRM must remain visible between 44m and 58m');
  assert.equal(procRoot.visible, false, 'procRoot must hide while VRM is visible at 50m');
  assert.equal(mock.updateDts.length, countBeforeFreeze, 'VRM must freeze animation beyond 44m');

  // Verify ALL recorded vrm.update(dt) calls never exceeded 0.035s
  for (const udt of mock.updateDts) {
    assert.ok(udt > 0 && udt <= 0.035, `VRM v${metaVersion} recorded vrm.update(dt)=${udt} > 0.035s`);
  }

  // Clean dispose()
  vrmMgr.dispose();
  assert.equal(vrmScene.children.length, 0, `VRM v${metaVersion} dispose() must remove wrap from scene`);
  assert.equal(npc.vrmState, null, `VRM v${metaVersion} dispose() must clear npc.vrmState`);
  assert.equal(deepDisposed, true, `VRM v${metaVersion} dispose() must invoke VRMUtils.deepDispose`);
  mock.bodyGeo.dispose();

  console.log(
    `PASS 2 (VRM v${metaVersion}.x): elbow=${maxElbow.toFixed(2)}, knee=${maxKnee.toFixed(2)}, foot=${maxFoot.toFixed(2)}, finger=${maxFinger.toFixed(2)}, runLean=${maxRunTorsoLean.toFixed(2)}, dashLean=${maxDashTorsoLean.toFixed(2)}, waveJoy=${maxWaveJoy.toFixed(2)}, maxDelta=${worstVrmStepDelta.toFixed(3)}, spikeDts=[${spikeDts.map((x) => x.toFixed(3)).join(', ')}], dispose OK`
  );
}

/* ============================================================================
 * PART 3: COMPACT HUD & CONTROL PANEL CONTRACT CHECK
 * ==========================================================================*/
console.log('\n--- PART 3: Compact HUD & Control Panel Contract Check ---');

const [htmlSrc, cssSrc, storySrc, bossPortalSrc, realmPortalSrc] = await Promise.all([
  readFile(new URL('../anime_open_world_rpg.html', import.meta.url), 'utf8'),
  readFile(new URL('../src/world/adventure.css', import.meta.url), 'utf8'),
  readFile(new URL('../src/world/story.js', import.meta.url), 'utf8'),
  readFile(new URL('../src/world/boss_portals.js', import.meta.url), 'utf8'),
  readFile(new URL('../src/world/realm_portals.js', import.meta.url), 'utf8')
]);

// 3.1 Verify ALL 16 required DOM IDs are preserved in their owning files
const HTML_DOM_IDS = [
  'hud', 'mapWrap', 'quest', 'journeyHud', 'openJournal', 'useFlask',
  'guide', 'log', 'gear', 'fpsBadge', 'skills', 'swordToggleBtn'
];
for (const id of HTML_DOM_IDS) {
  const re = new RegExp(`id\\s*=\\s*['"]${id}['"]`);
  assert.ok(re.test(htmlSrc), `anime_open_world_rpg.html missing required DOM id="#${id}"`);
}
// #settings is created dynamically in anime_open_world_rpg.html and styled via #settings
assert.ok(
  /\.id\s*=\s*['"]settings['"]|id\s*=\s*['"]settings['"]/.test(htmlSrc) && /#settings\s*\{/.test(htmlSrc),
  'anime_open_world_rpg.html missing required #settings drawer DOM & styles'
);
assert.ok(
  /\.id\s*=\s*['"]awStoryTracker['"]/.test(storySrc) && /#awStoryTracker\b/.test(storySrc),
  'src/world/story.js missing required #awStoryTracker'
);
assert.ok(
  /\.id\s*=\s*['"]awRealmExitBtn['"]/.test(realmPortalSrc) && /#awRealmExitBtn\b/.test(realmPortalSrc),
  'src/world/realm_portals.js missing required #awRealmExitBtn'
);
assert.ok(
  /\.id\s*=\s*['"]awBossArenaExitBtn['"]/.test(bossPortalSrc) && /#awBossArenaExitBtn\b/.test(bossPortalSrc),
  'src/world/boss_portals.js missing required #awBossArenaExitBtn'
);

// 3.2 Compact collapsible #quest (q-collapsed)
assert.ok(
  /<div[^>]*id=['"]quest['"][^>]*class=['"][^'"]*q-collapsed[^'"]*['"]/.test(htmlSrc),
  '#quest must default to class="q-collapsed"'
);
assert.ok(
  /#quest\.q-collapsed\s+\.q-detail\s*\{[^}]*display\s*:\s*none/.test(htmlSrc),
  '#quest.q-collapsed .q-detail must hide details'
);
assert.ok(
  /classList\.toggle\(\s*['"]q-collapsed['"]\s*\)/.test(htmlSrc),
  '#quest must support click-to-toggle q-collapsed'
);

// 3.3 Compact collapsible #awStoryTracker (aw-st-compact)
assert.ok(
  /className\s*=\s*['"][^'"]*aw-st-compact[^'"]*['"]/.test(storySrc),
  '#awStoryTracker must default to aw-st-compact'
);
assert.ok(
  /#awStoryTracker\.aw-st-compact\b/.test(storySrc),
  'story.js must define #awStoryTracker.aw-st-compact compact styles'
);
assert.ok(
  /classList\.toggle\(\s*['"]aw-st-compact['"]\s*\)/.test(storySrc),
  '#awStoryTracker must toggle aw-st-compact on click'
);

// 3.4 Auto-fading #log
const logRuleMatch = htmlSrc.match(/#log\s*\{([^}]+)\}/);
assert.ok(logRuleMatch, 'missing #log CSS rule');
assert.ok(/opacity\s*:\s*0\b/.test(logRuleMatch[1]), '#log must default to opacity:0 for auto-fade');
assert.ok(/#log\.active\s*\{[^}]*opacity\s*:\s*\.?\d+/.test(htmlSrc), '#log.active must restore opacity');
assert.ok(
  /classList\.add\(\s*['"]active['"]\s*\)/.test(htmlSrc) &&
  /classList\.remove\(\s*['"]active['"]\s*\)/.test(htmlSrc) &&
  /setTimeout/.test(htmlSrc),
  '#log must auto-fade via setTimeout removing .active'
);

// 3.5 #hudCleanBtn & Zen Mode (aw-hud-zen)
assert.ok(/id\s*=\s*['"]hudCleanBtn['"]/.test(htmlSrc), 'missing #hudCleanBtn in anime_open_world_rpg.html');
assert.ok(/#hudCleanBtn\b/.test(cssSrc), 'missing #hudCleanBtn styling in src/world/adventure.css');
assert.ok(/body\.aw-hud-zen\b/.test(htmlSrc), 'missing body.aw-hud-zen CSS in anime_open_world_rpg.html');
assert.ok(/body\.aw-hud-zen\b/.test(cssSrc), 'missing body.aw-hud-zen CSS in src/world/adventure.css');
assert.ok(/body\.aw-hud-zen\s+#awStoryTracker/.test(storySrc), 'missing body.aw-hud-zen #awStoryTracker rule in story.js');
assert.ok(/body\.aw-hud-zen\s+#awBossArenaExitBtn/.test(bossPortalSrc), 'missing body.aw-hud-zen #awBossArenaExitBtn rule in boss_portals.js');
assert.ok(/body\.aw-hud-zen\s+#awRealmExitBtn/.test(realmPortalSrc), 'missing body.aw-hud-zen #awRealmExitBtn rule in realm_portals.js');
assert.ok(/classList\.toggle\(\s*['"]aw-hud-zen['"]\s*\)/.test(htmlSrc), 'missing aw-hud-zen toggle logic in anime_open_world_rpg.html');

// 3.6 Compact #mapWrap (<= 132px)
const mapWrapRule = htmlSrc.match(/#mapWrap\s*\{([^}]+)\}/);
assert.ok(mapWrapRule, 'missing #mapWrap CSS rule');
const mapW = mapWrapRule[1].match(/width\s*:\s*(\d+)px/);
const mapH = mapWrapRule[1].match(/height\s*:\s*(\d+)px/);
assert.ok(mapW && mapH, '#mapWrap must declare explicit px width & height');
const mapWidthPx = Number(mapW[1]);
const mapHeightPx = Number(mapH[1]);
assert.ok(mapWidthPx <= 132 && mapHeightPx <= 132, `#mapWrap must be <= 132px, got ${mapWidthPx}x${mapHeightPx}px`);

// 3.7 Compact top-left utility strip & guide in adventure.css
assert.ok(/#journeyHud\s*\{[^}]*left\s*:\s*\d+px/.test(cssSrc), 'adventure.css missing compact #journeyHud strip');
assert.ok(/#journeyHud\s+#guide\s*\{/.test(cssSrc), 'adventure.css missing compact #journeyHud #guide chip');

console.log(
  `PASS 3: All 16 required HUD DOM IDs preserved, collapsible #quest (q-collapsed) & #awStoryTracker (aw-st-compact), auto-fading #log, #hudCleanBtn / aw-hud-zen across all 5 files, compact #mapWrap (${mapWidthPx}x${mapHeightPx}px <= 132px)`
);
console.log('\nALL WAVE 29 NPC MOTION, VRM ARTICULATION & COMPACT HUD CHECKS PASSED!');
