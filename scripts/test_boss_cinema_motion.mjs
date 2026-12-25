// node scripts/test_boss_cinema_motion.mjs
// Wave 34 Movie-Grade Boss Cinema Motion, Compact 2.35m Agile Sea King,
// Sword-Wielding Bosses (Sonar Titan, Kurogane, Dragon Nemesis) BladeRibbon + SwordWave,
// and 5-Boss 30/60/120 FPS Smoothness Verification Gate.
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
const { createBossSystem, BOSS_DEFS } = await import('../src/world/bosses.js');
const { SEA_KING_HEIGHT } = await import('../src/world/sea_king.js');
hooks.deregister();

const ALLOWED_MODELS = [
  '/models/bosses/aldrich_aetherion.glb',
  '/models/bosses/shadowflame_samurai.glb',
  '/models/bosses/sonar_titan.glb',
  '/models/deep_sea_king_monster_form.glb',
  '/models/dragon_nemesis__the_infernal_wyrm.glb'
];

/* ============================================================================
 * PART 1: STRICT SHADER & CODE HYGIENE AUDIT + HTML GIANT-BOSS CONTRACT
 * ============================================================================ */
const HYGIENE_FILES = [
  '../src/world/sea_king.js',
  '../src/world/sonar_titan_rig.js',
  '../src/world/kurogane_rig.js',
  '../src/world/nemesis_rig.js',
  '../src/world/aldrich_rig.js',
  '../src/world/boss_skill_vfx.js',
  '../src/world/bosses.js'
];

for (const rel of HYGIENE_FILES) {
  const src = await readFile(new URL(rel, import.meta.url), 'utf8');
  assert.equal(/\bpow\s*\(/.test(src), false, `${rel} must have 0 raw pow( calls`);
  assert.equal(/\bMath\.pow\s*\(/.test(src), false, `${rel} must have 0 Math.pow( calls`);
}

// Verify anime_open_world_rpg.html does NOT treat Sea King as a giant boss
const htmlSrc = await readFile(new URL('../anime_open_world_rpg.html', import.meta.url), 'utf8');
const giantToggleMatch = htmlSrc.match(/classList\.toggle\(\s*['"]giant-battle['"][^\n;]*\)/);
assert.ok(giantToggleMatch, 'Missing giant-battle classList.toggle in anime_open_world_rpg.html');
assert.equal(
  /leviathan|seaKing/i.test(giantToggleMatch[0]),
  false,
  `giant-battle toggle must exclude leviathan/seaKing: ${giantToggleMatch[0]}`
);
const getGiantMatch = htmlSrc.match(/getGiantBoss\s*:\s*[^\n,]+/);
assert.ok(getGiantMatch, 'Missing getGiantBoss in anime_open_world_rpg.html');
assert.equal(
  /leviathan|seaKing/i.test(getGiantMatch[0]),
  false,
  `getGiantBoss must exclude leviathan/seaKing: ${getGiantMatch[0]}`
);
assert.ok(htmlSrc.includes('triggerBossAttack'), 'Missing window.__aw.triggerBossAttack hook');
assert.ok(htmlSrc.includes('setBossTestMode'), 'Missing window.__aw.setBossTestMode hook');
assert.ok(htmlSrc.includes('getBossMotionSnapshot'), 'Missing window.__aw.getBossMotionSnapshot hook');
console.log('PASS [1/4] Hygiene & HTML: 0 pow( / 0 Math.pow( across 7 boss files; Sea King excluded from giant-battle & getGiantBoss');

/* ============================================================================
 * SHARED HEADLESS REAL-GLB LOADER & HELPERS
 * ============================================================================ */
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

function collectRigBones(model) {
  const bones = [];
  const seen = new Set();
  model.traverse((obj) => {
    if (obj.isSkinnedMesh && obj.skeleton) {
      for (const b of obj.skeleton.bones) {
        if (!seen.has(b)) {
          seen.add(b);
          bones.push(b);
        }
      }
    }
  });
  return bones;
}

function assertBossFinite(boss, bones, label) {
  const fields = [
    'vx', 'vz', 'vy', 'moveSpeed', 'maxSpeed', 'speedNorm',
    'vFwd', 'vRight', 'yaw', 'visYaw', 'yawVel', 'turnRate', 'turnLead',
    'lungeFactor', 'airborne', 'leapProgress', 'castCharge'
  ];
  for (const k of fields) {
    assert.ok(Number.isFinite(boss[k]), `${boss.id}.${k}=${boss[k]} non-finite in ${label}`);
  }
  for (const v of [boss.pos, boss.visPos]) {
    assert.ok(
      Number.isFinite(v.x) && Number.isFinite(v.y) && Number.isFinite(v.z),
      `${boss.id} pos/visPos non-finite in ${label}`
    );
  }
  for (const b of bones) {
    for (let i = 0; i < 16; i++) {
      assert.ok(Number.isFinite(b.matrixWorld.elements[i]), `${boss.id} bone ${b.name} non-finite in ${label}`);
    }
  }
}

function assertRibbonGeometryFinite(ribbonMesh, label) {
  const pos = ribbonMesh?.geometry?.attributes?.position;
  assert.ok(pos && pos.count >= 48, `${label} missing BladeRibbon vertex positions`);
  const arr = pos.array;
  let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity, minZ = Infinity, maxZ = -Infinity;
  for (let i = 0; i < arr.length; i += 3) {
    const x = arr[i], y = arr[i + 1], z = arr[i + 2];
    assert.ok(Number.isFinite(x) && Number.isFinite(y) && Number.isFinite(z), `${label} BladeRibbon NaN/Inf vert at ${i}`);
    if (x < minX) minX = x; if (x > maxX) maxX = x;
    if (y < minY) minY = y; if (y > maxY) maxY = y;
    if (z < minZ) minZ = z; if (z > maxZ) maxZ = z;
  }
  const span = Math.hypot(maxX - minX, maxY - minY, maxZ - minZ);
  return span;
}

const scene = new THREE.Scene();
const P = {
  pos: new THREE.Vector3(),
  vel: new THREE.Vector3(),
  vy: 0,
  face: 0,
  hp: 600,
  maxHp: 600,
  dead: false,
  dash: 0,
  combo: 0
};
const G = { run: true, score: 0, kills: 0, crystals: 0, bossKills: 0 };

const raid = createBossSystem({ THREE, GLTFLoader: HeadlessLoader, scene, P, G });
raid.init();

await Promise.all(raid.bosses.filter((b) => b.modelReady).map(async (b) => {
  assert.equal(await b.modelReady, true, `Failed to load real GLB model for ${b.id}`);
}));

const bossById = Object.fromEntries(raid.bosses.map((b) => [b.id, b]));
const bossBones = {
  kurogane: collectRigBones(bossById.kurogane.rig.kurogane.model),
  leviathan: collectRigBones(bossById.leviathan.rig.seaKing.model),
  titan: collectRigBones(bossById.titan.rig.sonarTitan.model),
  ignis: collectRigBones(bossById.ignis.rig.nemesis.model),
  aetherion: collectRigBones(bossById.aetherion.rig.aldrich.model)
};

let simTime = 0;
function tick(dt) {
  simTime += dt;
  raid.update(dt, simTime);
  scene.updateMatrixWorld(true);
}

/* ============================================================================
 * PART 2: COMPACT AGILE 2.35m SEA KING (sea_king.js + bosses.js) @ 30/60/120 FPS
 * ============================================================================ */
assert.equal(SEA_KING_HEIGHT, 2.35, `Expected SEA_KING_HEIGHT === 2.35, got ${SEA_KING_HEIGHT}`);
assert.ok(
  BOSS_DEFS.leviathan.hitRadius <= 1.25,
  `Expected BOSS_DEFS.leviathan.hitRadius <= 1.25, got ${BOSS_DEFS.leviathan.hitRadius}`
);

const seaKing = bossById.leviathan;
const skRig = seaKing.rig.seaKing;
assert.ok(skRig && typeof skRig.getMotionDebug === 'function' && typeof skRig.getStrikeWorldPos === 'function');
assert.equal(seaKing.hitHeight, 2.35, `Expected Sea King hitHeight === 2.35, got ${seaKing.hitHeight}`);
assert.ok(seaKing.hitRadius <= 1.25, `Expected Sea King hitRadius <= 1.25, got ${seaKing.hitRadius}`);

// Measure real GLB posed skinned height
raid.respawnBoss('leviathan');
P.pos.set(seaKing.homeX, seaKing.pos.y, seaKing.homeZ + 35); // unculled & idle
for (let i = 0; i < 45; i++) tick(1 / 60);
const skSkins = [];
skRig.model.traverseVisible((o) => {
  if (o.isSkinnedMesh && o.material.opacity > 0) skSkins.push(o);
});
assert.ok(skSkins.length > 0, 'Sea King has no visible SkinnedMesh');
const skBounds = new THREE.Box3();
const _v = new THREE.Vector3();
for (const m of skSkins) {
  for (let i = 0; i < m.geometry.attributes.position.count; i++) {
    skBounds.expandByPoint(m.getVertexPosition(i, _v).applyMatrix4(m.matrixWorld));
  }
}
const skHeight = skBounds.max.y - skBounds.min.y;
assert.ok(skHeight >= 2.15 && skHeight <= 2.50, `Sea King real skinned height ${skHeight.toFixed(3)}m out of 2.15..2.50m`);
assert.ok(Math.abs(skBounds.min.y - seaKing.pos.y) < 0.18, `Sea King feet off ground: minY=${skBounds.min.y.toFixed(3)}m`);

const skJointsToTrack = ['SHOULDER_L', 'SHOULDER_R', 'HEAD'].map((k) => {
  const b = bossBones.leviathan.find((bone) => bone.name.includes('_' + k + '_'));
  assert.ok(b, 'Sea King missing joint ' + k);
  return b;
});

const skSummary = {};
for (const fps of [30, 60, 120]) {
  const dt = 1 / fps;
  let peakPunchW = 0, peakKickW = 0, peakJumpW = 0, peakRunW = 0;
  let peakMeteorAirHeight = 0;
  let maxJointRate = 0;
  let maxVisPosSpd = 0;
  let strikeSamples = 0;
  const strikeOut = new THREE.Vector3();

  function runSeaKingMove(phase, attackId, durSec, playerDist) {
    raid.respawnBoss('leviathan');
    seaKing.phase = phase;
    seaKing.pos.set(seaKing.homeX, seaKing.pos.y, seaKing.homeZ);
    seaKing.yaw = 0;
    P.pos.set(seaKing.homeX, seaKing.pos.y, seaKing.homeZ + playerDist);
    P.hp = P.maxHp;
    P.dead = false;
    tick(dt);
    // Warm up short chase before attack to catch stale leapStart / spring-lag takeoff pops!
    if (attackId === 'ice_meteors') {
      seaKing.cooldown = 10.0;
      for (let w = 0; w < Math.ceil(0.30 * fps); w++) tick(dt);
    }
    if (attackId) {
      raid.forceAttack('leviathan', attackId);
    } else {
      raid.setTestMode('leviathan', 'pursue');
    }

    const baseFloorY = seaKing.pos.y;
    const prevQ = skJointsToTrack.map((j) => j.quaternion.clone());
    const prevVis = seaKing.visPos.clone();
    const steps = Math.ceil(durSec * fps);

    for (let i = 0; i < steps; i++) {
      P.hp = P.maxHp;
      if (!attackId) {
        P.pos.set(seaKing.pos.x, seaKing.pos.y, seaKing.pos.z + 11.0);
        seaKing.cooldown = 10.0;
      }
      tick(dt);
      assertBossFinite(seaKing, bossBones.leviathan, `seaKing@${fps}fps ${attackId || 'chase'} P${phase}`);

      // Frame-to-frame joint & visual root smoothness
      for (let j = 0; j < skJointsToTrack.length; j++) {
        const rate = prevQ[j].angleTo(skJointsToTrack[j].quaternion) / dt;
        maxJointRate = Math.max(maxJointRate, rate);
        assert.ok(rate < 18.0, `SeaKing@${fps}fps joint snap ${skJointsToTrack[j].name}: ${rate.toFixed(2)} rad/s`);
        prevQ[j].copy(skJointsToTrack[j].quaternion);
      }
      const visSpd = seaKing.visPos.distanceTo(prevVis) / dt;
      maxVisPosSpd = Math.max(maxVisPosSpd, visSpd);
      assert.ok(
        visSpd < 36.0,
        `SeaKing@${fps}fps visPos teleport pop in ${attackId || 'chase'} P${phase} st=${seaKing.stateT.toFixed(3)}: ${visSpd.toFixed(1)} m/s`
      );
      prevVis.copy(seaKing.visPos);

      const dbg = skRig.getMotionDebug();
      assert.equal(dbg.height, 2.35);
      for (const k of ['punchW', 'kickW', 'jumpW', 'runW', 'spinYaw']) {
        assert.ok(Number.isFinite(dbg[k]), `SeaKing getMotionDebug().${k} non-finite`);
      }
      peakPunchW = Math.max(peakPunchW, dbg.punchW);
      peakKickW = Math.max(peakKickW, dbg.kickW);
      peakJumpW = Math.max(peakJumpW, dbg.jumpW);
      peakRunW = Math.max(peakRunW, dbg.runW);

      if (attackId === 'ice_meteors') {
        peakMeteorAirHeight = Math.max(peakMeteorAirHeight, seaKing.pos.y - baseFloorY);
      }

      skRig.getStrikeWorldPos(strikeOut);
      assert.ok(
        Number.isFinite(strikeOut.x) && Number.isFinite(strikeOut.y) && Number.isFinite(strikeOut.z),
        `SeaKing@${fps}fps non-finite getStrikeWorldPos()`
      );
      strikeSamples++;

      if (attackId && seaKing.state !== 'attack') break;
    }
  }

  runSeaKingMove(1, null, 1.0, 12.0);              // sprint chase -> runW
  runSeaKingMove(1, 'tidal_ring', 2.0, 6.2);       // P1 punch + spinning kick + sprint-out
  runSeaKingMove(2, 'tidal_ring', 2.7, 6.2);       // P2 uppercut + jumping axe-kick + sprint-out
  runSeaKingMove(2, 'tidal_geysers', 3.6, 6.5);    // 5-beat punch + high-kick barrage
  runSeaKingMove(2, 'ice_meteors', 2.8, 7.5);      // parabolic leap > 2.5m + diving heel-kick slam
  runSeaKingMove(2, 'frost_breath', 3.5, 6.5);     // low roar beam + agile back-hop

  assert.ok(peakPunchW > 0.5, `SeaKing@${fps}fps punchW=${peakPunchW.toFixed(2)} <= 0.5`);
  assert.ok(peakKickW > 0.5, `SeaKing@${fps}fps kickW=${peakKickW.toFixed(2)} <= 0.5`);
  assert.ok(peakJumpW > 0.5, `SeaKing@${fps}fps jumpW=${peakJumpW.toFixed(2)} <= 0.5`);
  assert.ok(peakRunW > 0.5, `SeaKing@${fps}fps runW=${peakRunW.toFixed(2)} <= 0.5`);
  assert.ok(
    peakMeteorAirHeight > 2.5,
    `SeaKing@${fps}fps ice_meteors airborne height ${peakMeteorAirHeight.toFixed(2)}m <= 2.5m`
  );
  assert.ok(strikeSamples > 100);
  skSummary[fps] = { peakPunchW, peakKickW, peakJumpW, peakRunW, peakMeteorAirHeight, maxJointRate, maxVisPosSpd };
}

console.log(
  `PASS [2/4] Compact Agile Sea King: height=${skHeight.toFixed(2)}m (SEA_KING_HEIGHT=${SEA_KING_HEIGHT}, hitR=${seaKing.hitRadius}m), ` +
  `60fps punchW=${skSummary[60].peakPunchW.toFixed(2)}, kickW=${skSummary[60].peakKickW.toFixed(2)}, ` +
  `jumpW=${skSummary[60].peakJumpW.toFixed(2)} (leapY=+${skSummary[60].peakMeteorAirHeight.toFixed(2)}m), ` +
  `runW=${skSummary[60].peakRunW.toFixed(2)}, maxJ=${skSummary[60].maxJointRate.toFixed(1)}rad/s, maxVisSpd=${skSummary[60].maxVisPosSpd.toFixed(1)}m/s`
);

/* ============================================================================
 * PART 3: SWORD-WIELDING BOSSES — GREATSWORD MOUNT, BLADE RIBBONS & SWORD WAVES
 * ============================================================================ */
const SWORD_SPECS = [
  {
    id: 'titan',
    rigKey: 'sonarTitan',
    minBladeLen: 5.0,
    attacks: [
      { id: 'triple_slam', dur: 3.2, dist: 9.0 },
      { id: 'solar_beam', dur: 3.6, dist: 10.5 },
      { id: 'boulder_barrage', dur: 3.2, dist: 10.5 },
      { id: 'solar_cross', dur: 3.4, dist: 10.5 }
    ]
  },
  {
    id: 'kurogane',
    rigKey: 'kurogane',
    minBladeLen: 1.5,
    attacks: [
      { id: 'shadow_blink', dur: 1.6, dist: 7.5 },
      { id: 'crescent_combo', dur: 2.7, dist: 6.5 },
      { id: 'judgment_cut', dur: 2.8, dist: 8.0 },
      { id: 'crimson_cyclone', dur: 3.0, dist: 6.5 }
    ]
  },
  {
    id: 'ignis',
    rigKey: 'nemesis',
    minBladeLen: 3.5,
    attacks: [
      { id: 'magma_cleave', dur: 2.8, dist: 8.5 },
      { id: 'hellfire_fissures', dur: 2.0, dist: 9.0 },
      { id: 'meteor_leap', dur: 2.0, dist: 9.5 },
      { id: 'inferno_nova', dur: 2.2, dist: 9.0 }
    ]
  }
];

// Verify Sonar Titan mounts SonarGreatsword on wrist_R with > 5m world blade length
const titanBoss = bossById.titan;
const titanRig = titanBoss.rig.sonarTitan;
assert.ok(titanRig?.bones?.wrist_R, 'Sonar Titan missing wrist_R bone');
const mountedSword = titanRig.bones.wrist_R.getObjectByName('SonarGreatsword');
assert.ok(mountedSword, 'SonarGreatsword must be mounted under wrist_R');

const vBase = new THREE.Vector3();
const vTip = new THREE.Vector3();
const swordWaveTotals = {};
let nemesisPlungeMaxY = -Infinity;
let nemesisPlungeMinY = Infinity;

for (const spec of SWORD_SPECS) {
  const b = bossById[spec.id];
  const rig = b.rig[spec.rigKey];
  assert.ok(rig, `Missing rig ${spec.rigKey} on ${spec.id}`);
  assert.equal(typeof rig.getSwordTipWorldPos, 'function', `${spec.id} missing getSwordTipWorldPos`);
  assert.equal(typeof rig.getSwordBaseWorldPos, 'function', `${spec.id} missing getSwordBaseWorldPos`);
  assert.equal(typeof rig.getSlashIntensity, 'function', `${spec.id} missing getSlashIntensity`);
  assert.ok(rig.bladeRibbon?.mesh, `${spec.id} missing live bladeRibbon.mesh`);

  // Idle check: BladeRibbon must be hidden (visible === false -> 0 idle DC!) & valid blade length
  raid.respawnBoss(spec.id);
  P.pos.set(b.homeX, b.pos.y, b.homeZ + 38); // idle, unculled
  for (let i = 0; i < 30; i++) tick(1 / 60);
  rig.getSwordBaseWorldPos(vBase);
  rig.getSwordTipWorldPos(vTip);
  const bladeLen = vBase.distanceTo(vTip);
  assert.ok(
    Number.isFinite(bladeLen) && bladeLen > spec.minBladeLen,
    `${spec.id} world blade length ${bladeLen.toFixed(2)}m <= ${spec.minBladeLen}m`
  );
  assert.equal(
    rig.bladeRibbon.mesh.visible,
    false,
    `${spec.id} BladeRibbon must be hidden (0 idle DC) when idle`
  );
  assert.equal(
    raid.getSkillVFXStats()?.activeSwordWaves,
    0,
    `Expected 0 active swordWaves when ${spec.id} is idle`
  );

  swordWaveTotals[spec.id] = { bladeLen, perAttack: {} };

  // Test EVERY attack across 30 / 60 / 120 FPS!
  for (const atk of spec.attacks) {
    let minWavesAcrossFps = Infinity;
    let maxRibbonSpanAcrossFps = 0;
    let maxSlashIntAcrossFps = 0;

    for (const fps of [30, 60, 120]) {
      const dt = 1 / fps;
      raid.respawnBoss(spec.id);
      b.phase = b.maxPhases;
      b.pos.set(b.homeX, b.pos.y, b.homeZ);
      b.yaw = 0;
      P.pos.set(b.homeX, b.pos.y, b.homeZ + atk.dist);
      P.hp = P.maxHp;
      P.dead = false;
      tick(dt);
      raid.forceAttack(spec.id, atk.id);

      let sawRibbonVisible = false;
      let peakRibbonSpan = 0;
      let peakSlashInt = 0;
      let peakBossWaves = 0;
      let peakVfxWaves = 0;
      let novaMaxTipY = -Infinity;
      let novaDetMinTipY = Infinity;

      const steps = Math.ceil(atk.dur * fps);
      for (let i = 0; i < steps; i++) {
        P.hp = P.maxHp;
        tick(dt);
        assertBossFinite(b, bossBones[spec.id], `${spec.id}@${fps}fps ${atk.id}`);

        rig.getSwordBaseWorldPos(vBase);
        rig.getSwordTipWorldPos(vTip);
        assert.ok(
          Number.isFinite(vBase.x) && Number.isFinite(vBase.y) && Number.isFinite(vBase.z) &&
          Number.isFinite(vTip.x) && Number.isFinite(vTip.y) && Number.isFinite(vTip.z),
          `${spec.id}@${fps}fps ${atk.id} non-finite sword base/tip`
        );

        const sInt = rig.getSlashIntensity();
        assert.ok(Number.isFinite(sInt) && sInt >= 0 && sInt <= 1.05, `${spec.id} invalid getSlashIntensity=${sInt}`);
        peakSlashInt = Math.max(peakSlashInt, sInt);

        if (rig.bladeRibbon.mesh.visible) {
          sawRibbonVisible = true;
          const span = assertRibbonGeometryFinite(rig.bladeRibbon.mesh, `${spec.id}@${fps}fps ${atk.id}`);
          peakRibbonSpan = Math.max(peakRibbonSpan, span);
        }

        peakBossWaves = Math.max(peakBossWaves, raid.getActiveSwordWaveCount(spec.id));
        peakVfxWaves = Math.max(peakVfxWaves, raid.getSkillVFXStats()?.activeSwordWaves || 0);

        if (spec.id === 'ignis' && atk.id === 'inferno_nova' && b.state === 'attack') {
          const tipRelY = vTip.y - b.pos.y;
          novaMaxTipY = Math.max(novaMaxTipY, tipRelY);
          if (b.stateT >= 1.15 && b.stateT <= 1.55) {
            novaDetMinTipY = Math.min(novaDetMinTipY, tipRelY);
          }
        }

        if (b.state !== 'attack') break;
      }

      assert.ok(
        sawRibbonVisible && peakRibbonSpan > 0.5,
        `${spec.id}@${fps}fps ${atk.id} BladeRibbon did not activate (visible=${sawRibbonVisible}, span=${peakRibbonSpan.toFixed(2)}m)`
      );
      assert.ok(
        peakSlashInt > 0.25,
        `${spec.id}@${fps}fps ${atk.id} low slashIntensity=${peakSlashInt.toFixed(2)}`
      );
      assert.ok(
        peakBossWaves > 0 && peakVfxWaves > 0,
        `${spec.id}@${fps}fps ${atk.id} did not launch traveling sword waves (bossWaves=${peakBossWaves}, vfxWaves=${peakVfxWaves})`
      );

      if (spec.id === 'ignis' && atk.id === 'inferno_nova') {
        assert.ok(
          novaMaxTipY > 13.0,
          `Nemesis@${fps}fps inferno_nova hoist tipY=${novaMaxTipY.toFixed(2)}m <= 13m`
        );
        assert.ok(
          novaDetMinTipY <= 1.5,
          `Nemesis@${fps}fps inferno_nova plunge tipY=${novaDetMinTipY.toFixed(2)}m > 1.5m near detonation`
        );
        nemesisPlungeMaxY = Math.max(nemesisPlungeMaxY, novaMaxTipY);
        nemesisPlungeMinY = Math.min(nemesisPlungeMinY, novaDetMinTipY);
      }

      minWavesAcrossFps = Math.min(minWavesAcrossFps, peakBossWaves);
      maxRibbonSpanAcrossFps = Math.max(maxRibbonSpanAcrossFps, peakRibbonSpan);
      maxSlashIntAcrossFps = Math.max(maxSlashIntAcrossFps, peakSlashInt);
    }

    swordWaveTotals[spec.id].perAttack[atk.id] = {
      waves: minWavesAcrossFps,
      ribbonSpan: maxRibbonSpanAcrossFps,
      slashInt: maxSlashIntAcrossFps
    };
  }
}

console.log(
  `PASS [3/4] 3 Sword Bosses (all 12 attacks @ 30/60/120 FPS): ` +
  `Titan SonarGreatsword=${swordWaveTotals.titan.bladeLen.toFixed(2)}m, ` +
  `Kurogane=${swordWaveTotals.kurogane.bladeLen.toFixed(2)}m, ` +
  `Nemesis=${swordWaveTotals.ignis.bladeLen.toFixed(2)}m (inferno_nova plunge tipY ${nemesisPlungeMaxY.toFixed(2)}m -> ${nemesisPlungeMinY.toFixed(2)}m); ` +
  `0 idle DC & live BladeRibbon + traveling swordWaves on all 12/12 attacks`
);

/* ============================================================================
 * PART 4: ALL 5 BOSSES FULL LIFECYCLE SMOOTHNESS GATE @ 30 / 60 / 120 FPS
 * ============================================================================ */
const SMOOTH_SPECS = [
  { id: 'kurogane',  desiredDist: 4.2, maxYaw: 10.5, sigAttack: 'crescent_combo',  sigDur: 2.5, maxStepSpd: 30.0 },
  { id: 'leviathan', desiredDist: 2.8, maxYaw: 9.8,  sigAttack: 'ice_meteors',     sigDur: 2.5, maxStepSpd: 32.0 },
  { id: 'titan',     desiredDist: 8.5, maxYaw: 5.5,  sigAttack: 'triple_slam',     sigDur: 2.8, maxStepSpd: 24.0 },
  { id: 'ignis',     desiredDist: 5.2, maxYaw: 7.2,  sigAttack: 'meteor_leap',     sigDur: 1.9, maxStepSpd: 46.0 },
  { id: 'aetherion', desiredDist: 8.5, maxYaw: 6.0,  sigAttack: 'dive_bomb',       sigDur: 1.9, maxStepSpd: 52.0 }
];

const gateStats = {};
for (const sp of SMOOTH_SPECS) {
  const b = bossById[sp.id];
  const bones = bossBones[sp.id];
  let worstChasePop = 0;
  let worstTurnRate = 0;
  let worstAttackPop = 0;

  for (const fps of [30, 60, 120]) {
    const dt = 1 / fps;

    // 4A. Chase + Circling + Sharp 180° Turn (0 teleport pops!)
    raid.respawnBoss(sp.id);
    b.phase = b.maxPhases;
    b.pos.set(b.homeX, b.pos.y, b.homeZ);
    b.yaw = 0;
    P.pos.set(b.homeX, b.pos.y, b.homeZ + 14.0);
    P.hp = P.maxHp;
    P.dead = false;
    tick(dt);
    raid.setTestMode(sp.id, 'pursue');

    const prevVis = b.visPos.clone();
    let prevYaw = b.yaw;
    let prevVisYaw = b.visYaw;

    // 0.7s chase
    for (let i = 0; i < Math.ceil(0.7 * fps); i++) {
      b.cooldown = 10.0;
      tick(dt);
      assertBossFinite(b, bones, `${sp.id}@${fps}fps chase`);
      const vSpd = b.visPos.distanceTo(prevVis) / dt;
      worstChasePop = Math.max(worstChasePop, vSpd);
      assert.ok(vSpd <= b.maxSpeed * 1.45 + 1.5, `${sp.id}@${fps}fps chase pop: ${vSpd.toFixed(2)} m/s`);
      prevVis.copy(b.visPos);
      prevYaw = b.yaw;
      prevVisYaw = b.visYaw;
    }

    // 0.8s circling at desiredDist
    for (let i = 0; i < Math.ceil(0.8 * fps); i++) {
      P.pos.set(b.pos.x, b.pos.y, b.pos.z + sp.desiredDist);
      b.cooldown = 10.0;
      tick(dt);
      assertBossFinite(b, bones, `${sp.id}@${fps}fps circle`);
      const vSpd = b.visPos.distanceTo(prevVis) / dt;
      worstChasePop = Math.max(worstChasePop, vSpd);
      assert.ok(vSpd <= b.maxSpeed * 1.45 + 1.5, `${sp.id}@${fps}fps circle pop: ${vSpd.toFixed(2)} m/s`);
      prevVis.copy(b.visPos);
      prevYaw = b.yaw;
      prevVisYaw = b.visYaw;
    }

    // 0.6s sharp 180° turn (player jumps directly behind boss!)
    const behindAngle = b.yaw + Math.PI;
    P.pos.set(
      b.pos.x + Math.sin(behindAngle) * sp.desiredDist,
      b.pos.y,
      b.pos.z + Math.cos(behindAngle) * sp.desiredDist
    );
    for (let i = 0; i < Math.ceil(0.6 * fps); i++) {
      b.cooldown = 10.0;
      tick(dt);
      assertBossFinite(b, bones, `${sp.id}@${fps}fps sharp-turn`);
      const yawRate = Math.abs(angDiff(prevYaw, b.yaw)) / dt;
      const visYawRate = Math.abs(angDiff(prevVisYaw, b.visYaw)) / dt;
      worstTurnRate = Math.max(worstTurnRate, yawRate, visYawRate);
      assert.ok(yawRate <= sp.maxYaw, `${sp.id}@${fps}fps sharp-turn yaw snap: ${yawRate.toFixed(2)} > ${sp.maxYaw}`);
      assert.ok(visYawRate <= sp.maxYaw * 1.35, `${sp.id}@${fps}fps sharp-turn visYaw snap: ${visYawRate.toFixed(2)}`);
      const vSpd = b.visPos.distanceTo(prevVis) / dt;
      worstChasePop = Math.max(worstChasePop, vSpd);
      assert.ok(vSpd <= b.maxSpeed * 1.5 + 1.5, `${sp.id}@${fps}fps sharp-turn pop: ${vSpd.toFixed(2)} m/s`);
      prevVis.copy(b.visPos);
      prevYaw = b.yaw;
      prevVisYaw = b.visYaw;
    }

    // 4B. Signature Attack (continuous from pursuit — catches stale leapStart / spring-lag snaps!)
    raid.forceAttack(sp.id, sp.sigAttack);
    prevVis.copy(b.visPos);
    for (let i = 0; i < Math.ceil(sp.sigDur * fps); i++) {
      P.hp = P.maxHp;
      tick(dt);
      assertBossFinite(b, bones, `${sp.id}@${fps}fps atk:${sp.sigAttack}`);
      const vSpd = b.visPos.distanceTo(prevVis) / dt;
      worstAttackPop = Math.max(worstAttackPop, vSpd);
      assert.ok(
        vSpd <= sp.maxStepSpd,
        `${sp.id}@${fps}fps ${sp.sigAttack} visPos pop st=${b.stateT.toFixed(3)}: ${vSpd.toFixed(2)} > ${sp.maxStepSpd} m/s`
      );
      const visLag = b.visPos.distanceTo(b.pos);
      assert.ok(
        visLag < 2.6,
        `${sp.id}@${fps}fps ${sp.sigAttack} visPos lag st=${b.stateT.toFixed(3)}: lag=${visLag.toFixed(2)}m`
      );
      prevVis.copy(b.visPos);
      if (b.state !== 'attack') break;
    }

    // 4C. Stagger & Recovery
    raid.setTestMode(sp.id, 'staggered');
    assert.equal(b.state, 'staggered', `${sp.id}@${fps}fps failed to enter staggered`);
    for (let i = 0; i < Math.ceil(3.6 * fps); i++) {
      tick(dt);
      assertBossFinite(b, bones, `${sp.id}@${fps}fps staggered`);
    }
    assert.notEqual(b.state, 'staggered', `${sp.id}@${fps}fps stuck in staggered`);

    // 4D. Death & Respawn (run on 60 FPS for full kill->collapse->despawn->respawn lifecycle)
    if (fps === 60) {
      const slashPos = b.pos.clone();
      slashPos.z += Math.min(2.6, b.hitRadius + 1.4);
      const killsBefore = G.bossKills;
      const hits = raid.damageBossesInSlash(slashPos, Math.PI, 4.5, 1.5, 1e6, 20, true, false);
      assert.equal(hits, 1, `${sp.id} lethal slash missed`);
      assert.ok(b.dead && b.dying > 0, `${sp.id} did not enter dying state`);
      for (let i = 0; i < 3 * 60; i++) {
        tick(dt);
        assertBossFinite(b, bones, `${sp.id}@60fps dying`);
      }
      assert.ok(!b.active && !b.root.visible && b.respawnT > 0, `${sp.id} did not despawn after death`);
      assert.equal(G.bossKills, killsBefore + 1, `${sp.id} kill count did not increment`);

      raid.respawnBoss(sp.id);
      tick(dt);
      assertBossFinite(b, bones, `${sp.id}@60fps respawned`);
      assert.ok(b.alive && b.active && b.root.visible && b.hp === b.maxHp, `${sp.id} respawn failed`);
    }
  }

  gateStats[sp.id] = { worstChasePop, worstTurnRate, worstAttackPop };
}

// Final full-scene finite matrix check & clean dispose()
scene.traverse((obj) => {
  for (let i = 0; i < 16; i++) {
    assert.ok(Number.isFinite(obj.matrixWorld.elements[i]), `Non-finite matrixWorld on ${obj.name || obj.type}`);
  }
});

raid.dispose();
assert.equal(scene.children.length, 0, `Expected 0 scene children after dispose(), got ${scene.children.length}`);

const gateSummary = Object.entries(gateStats)
  .map(([id, s]) => `${id}(chase=${s.worstChasePop.toFixed(1)}m/s, turn=${s.worstTurnRate.toFixed(1)}rad/s, atk=${s.worstAttackPop.toFixed(1)}m/s)`)
  .join(', ');
console.log(`PASS [4/4] All 5 Bosses Smoothness Gate @ 30/60/120 FPS (chase/circle/turn/attack/stagger/death/respawn/dispose=0): ${gateSummary}`);
console.log('ALL WAVE 34 BOSS CINEMA MOTION VERIFICATION CHECKS PASSED!');
