// node scripts/test_kaito_skills.mjs
// Wave 31 Verification Suite:
//   1. Static & ANGLE/D3D11 Shader Safety (kaito_skills.js, locomotion.js, kaito_actions.js, HTML, test-watch.mjs)
//   2. GPU Pool & Draw-Call Hygiene (createKaitoSkills: 0 idle DC, all 7 triggers + BladeRibbon <= 18 DC,
//      strict 7-arg numeric burst, flat ground mandalas, 240+ frames @ 30/60/120 FPS, 0 NaN, clean 0-child dispose)
//   3. Distinct Multi-Phase Skeletal Poses (sampleKaitoSkillPose across u=0.15/0.45/0.80, pairwise L2 > 0.8,
//      rKnee/lKnee <= 0, liftY, spinYawAdd, camFovAdd/camDistAdd)
//   4. Locomotion Smoothness & 5-Hit Combo Integration (cornering bank + counter-level hdRz, sprint braking settle,
//      5 distinct sword combo poses w/ hit 3 lift & hit 4 shout, blinkSlash terrain-clamped warp,
//      phoenixSpin lift + landing cushion, astralCut smooth FOV zoom & clean restoration — 0 NaN/Infinity)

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
  KAITO_EXTRA_SKILLS,
  KAITO_EXTRA_SKILL_MAP,
  sampleKaitoSkillPose,
  createKaitoSkills
} = await import('../src/world/kaito_skills.js');
const { createLocomotionController } = await import('../src/world/locomotion.js');
hooks.deregister();

const AP_CHANNELS = [
  'hipY', 'hipRx', 'hipRy', 'hipRz',
  'spRx', 'spRz',
  'chRx', 'chRy', 'chRz',
  'hdRx', 'hdRy', 'hdRz',
  'rShZ', 'lShZ',
  'rArmX', 'rArmY', 'rArmZ', 'rElX', 'rElY', 'rHandY', 'rHandZ',
  'lArmX', 'lArmY', 'lArmZ', 'lElX', 'lElY', 'lHandY', 'lHandZ',
  'rLegX', 'rLegY', 'rLegZ', 'rKnee', 'rFoot',
  'lLegX', 'lLegY', 'lLegZ', 'lKnee', 'lFoot'
];

const VRM_BONE_NAMES = [
  'hips', 'spine', 'chest', 'upperChest', 'neck', 'head',
  'leftShoulder', 'rightShoulder',
  'leftUpperArm', 'leftLowerArm', 'leftHand',
  'rightUpperArm', 'rightLowerArm', 'rightHand',
  'leftUpperLeg', 'leftLowerLeg', 'leftFoot',
  'rightUpperLeg', 'rightLowerLeg', 'rightFoot',
  'rightThumbProximal', 'rightThumbIntermediate', 'rightThumbDistal',
  'rightIndexProximal', 'rightIndexIntermediate', 'rightIndexDistal',
  'rightMiddleProximal', 'rightMiddleIntermediate', 'rightMiddleDistal',
  'rightRingProximal', 'rightRingIntermediate', 'rightRingDistal',
  'rightLittleProximal', 'rightLittleIntermediate', 'rightLittleDistal',
  'leftThumbProximal', 'leftThumbIntermediate', 'leftThumbDistal',
  'leftIndexProximal', 'leftIndexIntermediate', 'leftIndexDistal',
  'leftMiddleProximal', 'leftMiddleIntermediate', 'leftMiddleDistal',
  'leftRingProximal', 'leftRingIntermediate', 'leftRingDistal',
  'leftLittleProximal', 'leftLittleIntermediate', 'leftLittleDistal'
];

function angDiff(a, b) {
  let d = (b - a) % (Math.PI * 2);
  if (d > Math.PI) d -= Math.PI * 2;
  if (d < -Math.PI) d += Math.PI * 2;
  return d;
}

/** Count unguarded GLSL pow( calls (allows JS Math.pow and guarded GLSL pow(max(..., eps), ...)). */
function findUnguardedPow(source, isPureGLSL = false) {
  const unguarded = [];
  const re = /\bpow\s*\(/g;
  let m;
  while ((m = re.exec(source)) !== null) {
    const idx = m.index;
    // Skip JS Math.pow( unless auditing pure GLSL shader strings
    if (!isPureGLSL && idx >= 5 && source.slice(idx - 5, idx) === 'Math.') continue;
    // Skip comments
    const lineStart = source.lastIndexOf('\n', idx) + 1;
    const linePrefix = source.slice(lineStart, idx).trim();
    if (linePrefix.startsWith('//') || linePrefix.startsWith('*')) continue;
    // Check if first argument is guarded with max(..., positiveConst)
    const after = source.slice(idx + m[0].length, idx + m[0].length + 64);
    const isGuarded = /^\s*max\s*\([^,]+,\s*0?\.\d+/.test(after);
    if (!isGuarded) {
      const lineNo = source.slice(0, idx).split('\n').length;
      unguarded.push({ lineNo, snippet: source.slice(Math.max(0, idx - 24), idx + 48).replace(/\s+/g, ' ') });
    }
  }
  return unguarded;
}

function createMockHero() {
  const root = new THREE.Group();
  root.name = 'heroRoot';
  const procRoot = new THREE.Group();
  procRoot.name = 'procRoot';
  const vrmWrap = new THREE.Group();
  vrmWrap.name = 'vrmWrap';
  root.add(procRoot, vrmWrap);

  const hips = new THREE.Group();
  hips.position.y = 0.96;
  const spine = new THREE.Group();
  const chest = new THREE.Group();
  const head = new THREE.Group();
  const pony = new THREE.Group();
  const ahoge = new THREE.Group();
  hips.add(spine);
  spine.add(chest);
  chest.add(head);
  head.add(pony, ahoge);
  procRoot.add(hips);

  const makeArm = (name) => {
    const sh = new THREE.Group(); sh.name = `${name}_sh`;
    const el = new THREE.Group(); el.name = `${name}_el`;
    const hand = new THREE.Group(); hand.name = `${name}_hand`;
    sh.add(el);
    el.add(hand);
    chest.add(sh);
    return { sh, el, hand };
  };

  const makeLeg = (name) => {
    const hip = new THREE.Group(); hip.name = `${name}_hip`;
    const knee = new THREE.Group(); knee.name = `${name}_knee`;
    const ankle = new THREE.Group(); ankle.name = `${name}_ankle`;
    hip.add(knee);
    knee.add(ankle);
    hips.add(hip);
    return { hip, knee, ankle };
  };

  const arm = [makeArm('rArm'), makeArm('lArm')];
  const leg = [makeLeg('rLeg'), makeLeg('lLeg')];
  const tails = [new THREE.Group(), new THREE.Group()];
  tails.forEach((tg) => hips.add(tg));

  const swordMount = new THREE.Group();
  const sayaMount = new THREE.Group();
  const scabbard = new THREE.Group();
  const sword = new THREE.Group();
  const base = new THREE.Object3D();
  base.name = 'bladeBase';
  base.position.set(0, 0.14, 0.01);
  const tip = new THREE.Object3D();
  tip.name = 'bladeTip';
  tip.position.set(0, 1.24, 0.045);
  sword.add(base, tip);

  arm[0].hand.add(swordMount);
  hips.add(sayaMount);
  sayaMount.add(scabbard);
  sayaMount.add(sword);

  const makeScarfChain = () => {
    const segs = [];
    let parent = chest;
    for (let i = 0; i < 4; i++) {
      const seg = new THREE.Group();
      parent.add(seg);
      segs.push(seg);
      parent = seg;
    }
    return segs;
  };
  const scarfRoot = new THREE.Group();
  chest.add(scarfRoot);

  return {
    root,
    procRoot,
    vrmWrap,
    hips,
    spine,
    chest,
    head,
    pony,
    ahoge,
    arm,
    leg,
    tails,
    swordMount,
    sayaMount,
    scabbard,
    sword,
    base,
    tip,
    scarfRoot,
    scarf: {
      tailL: makeScarfChain(),
      tailR: makeScarfChain()
    }
  };
}

function createMockVRM(version = '0') {
  const sgn = version === '0' ? 1 : -1;
  const vrmScene = new THREE.Group();
  vrmScene.name = `mockVRM_${version}`;
  const hb = {};
  for (const name of VRM_BONE_NAMES) {
    const b = new THREE.Object3D();
    b.name = name;
    vrmScene.add(b);
    hb[name] = b;
  }

  const exprValues = { blink: 0, angry: 0, aa: 0, sad: 0, happy: 0, joy: 0 };
  const expressionManager = {
    values: exprValues,
    getExpression(nm) {
      return Object.prototype.hasOwnProperty.call(exprValues, nm) ? { name: nm } : null;
    },
    setValue(nm, val) {
      exprValues[nm] = val;
    }
  };

  // Mock VRM SpringBone joints to verify anti-explosion tail clamping during blinkSlash
  const joints = [
    { _center: null, _currentTail: new THREE.Vector3(0, 1.4, -0.2), _prevTail: new THREE.Vector3(0, 1.4, -0.2) },
    { _center: null, _currentTail: new THREE.Vector3(0, 0.9, -0.3), _prevTail: new THREE.Vector3(0, 0.9, -0.3) }
  ];

  let springResets = 0;
  let updates = 0;
  const swordMount = new THREE.Group();
  const sayaMount = new THREE.Group();
  hb.rightHand.add(swordMount);
  hb.hips.add(sayaMount);

  return {
    version,
    sgn,
    baseY: 0,
    hb,
    swordMount,
    sayaMount,
    blinkT: 99,
    blinkP: 0,
    expr: { angry: 0, aa: 0, sorrow: 0, joy: 0 },
    vrm: {
      scene: vrmScene,
      expressionManager,
      lookAt: {},
      springBoneManager: {
        joints,
        reset() { springResets++; }
      },
      update(dt) {
        assert.ok(Number.isFinite(dt) && dt > 0 && dt <= 1 / 29, `VRM update dt invalid: ${dt}`);
        updates++;
      }
    },
    getStats() {
      return { springResets, updates };
    }
  };
}

function createHarness({ vrmVersion = '0', heightFn = () => 0 } = {}) {
  const scene = new THREE.Scene();
  const hero = createMockHero();
  scene.add(hero.root);
  const vrm0 = createMockVRM('0');
  const vrm1 = createMockVRM('1');
  let activeVRM = vrmVersion === '1' ? vrm1 : vrm0;
  hero.vrmWrap.add(activeVRM.vrm.scene);

  const P = {
    pos: new THREE.Vector3(0, heightFn(0, 0), 0),
    vel: new THREE.Vector3(0, 0, 0),
    vy: 0,
    face: 0,
    faceT: 0,
    speed: 0,
    grounded: true,
    dead: false,
    hp: 100,
    mhp: 100,
    st: 100,
    mst: 100,
    cd: new Array(11).fill(0),
    inv: 0,
    atk: 0,
    atkDur: 0.34,
    combo: 0,
    comboT: 0,
    unarmedAtk: false,
    spin: 0,
    wave: 0,
    ult: 0,
    ultDur: 1.45,
    skyUlt: 0,
    skyUltDur: 2.05,
    exSkill: null,
    exSkillT: 0,
    exSkillDur: 0,
    exSkillStart: new THREE.Vector3(0, heightFn(0, 0), 0),
    exSkillEnd: new THREE.Vector3(0, heightFn(0, 0), 0),
    dash: 0,
    dashDir: new THREE.Vector3(0, 0, 1),
    hurtT: 0,
    joyT: 0,
    runPh: 0,
    walkMode: false,
    sprinting: false,
    posture: 'stand',
    emote: null,
    emoteT: 0,
    crawlPh: 0,
    postureW: 0,
    swordState: 'sheathed',
    swordDrawT: 0,
    swordDrawn: false
  };

  const AP = {};
  const keys = {};
  const CAM = {
    yaw: Math.PI, // Camera behind Kaito so KeyW moves along +Z
    pitch: 0.34,
    dist: 5.5,
    distT: 5.5,
    look: new THREE.Vector3(0, 1.22, 0)
  };
  const S = { fov: 50, fovKick: true, cs: 1.0, shoulder: 0, shake: 1, charEye: 0 };
  const G = { run: true, shake: 0 };
  const camera = new THREE.PerspectiveCamera(50, 16 / 9, 0.1, 1000);
  const sun = { position: new THREE.Vector3(), target: { position: new THREE.Vector3() } };
  const SUN_OFF = new THREE.Vector3(30, 50, 20);
  const sky = { position: new THREE.Vector3() };
  const vrmLookTarget = { position: new THREE.Vector3() };
  const faceState = { blink: 0, expr: 'idle', shout: 0 };
  const bursts = [];
  const toasts = [];

  const loco = createLocomotionController({
    THREE,
    P,
    hero,
    AP,
    WATER_Y: -20,
    heightAt: heightFn,
    groundY: heightFn,
    collideTrees: () => {},
    updateTerrain: () => {},
    keys,
    CAM,
    S,
    G,
    camera,
    sun,
    SUN_OFF,
    sky,
    nearestMon: () => null,
    vrmLookTarget,
    getVRM: () => activeVRM,
    drawAnimeFace: () => {},
    faceState,
    burst: (...args) => bursts.push(args),
    toast: (msg) => toasts.push(msg),
    addHitStop: () => {},
    addShake: () => {}
  });

  let clock = 0;

  function setVRM(ver) {
    hero.vrmWrap.remove(activeVRM.vrm.scene);
    activeVRM = ver === '1' ? vrm1 : vrm0;
    hero.vrmWrap.add(activeVRM.vrm.scene);
  }

  function stepFrame(dt = 1 / 60) {
    clock += dt;
    // Match game loop timer progression for P.atk / P.exSkillT
    if (P.atk > 0) P.atk = Math.max(0, P.atk - dt);
    if (P.exSkill && P.exSkillT > 0) {
      P.exSkillT = Math.max(0, P.exSkillT - dt);
      if (P.exSkillT <= 0) {
        P.exSkill = null;
        P.exSkillDur = 0;
      }
    }
    loco.updateMove(dt, clock);
    loco.animateHero(dt, clock);
    loco.syncVRM(dt, clock);
    loco.updateCamera(dt);
  }

  function assertAllFinite(label) {
    for (const k of AP_CHANNELS) {
      assert.ok(Number.isFinite(AP[k]), `AP.${k} non-finite (${AP[k]}) during ${label}`);
    }
    for (const f of ['x', 'y', 'z']) {
      assert.ok(Number.isFinite(P.pos[f]), `P.pos.${f} non-finite during ${label}`);
      assert.ok(Number.isFinite(P.vel[f]), `P.vel.${f} non-finite during ${label}`);
      assert.ok(Number.isFinite(CAM.look[f]), `CAM.look.${f} non-finite during ${label}`);
      assert.ok(Number.isFinite(camera.position[f]), `camera.position.${f} non-finite during ${label}`);
    }
    assert.ok(
      Number.isFinite(P.vy) && Number.isFinite(P.speed) && Number.isFinite(P.face) && Number.isFinite(camera.fov),
      `P scalar or camera.fov non-finite during ${label}`
    );
    hero.root.updateMatrixWorld(true);
    hero.root.traverse((obj) => {
      for (let i = 0; i < 16; i++) {
        assert.ok(Number.isFinite(obj.matrixWorld.elements[i]), `hero matrixWorld[${i}] non-finite on ${obj.name || obj.type} (${label})`);
      }
    });
    for (const bName of VRM_BONE_NAMES) {
      const b = activeVRM.hb[bName];
      assert.ok(
        Number.isFinite(b.rotation.x) && Number.isFinite(b.rotation.y) && Number.isFinite(b.rotation.z),
        `VRM${activeVRM.version}.${bName}.rotation non-finite during ${label}`
      );
    }
  }

  function clearKeys() {
    for (const k of Object.keys(keys)) keys[k] = false;
  }

  return {
    scene, hero, vrm0, vrm1, get activeVRM() { return activeVRM; }, setVRM,
    P, AP, keys, CAM, S, G, camera, faceState, bursts, toasts,
    loco, stepFrame, assertAllFinite, clearKeys,
    get clock() { return clock; }
  };
}

function poseL2(a, b) {
  let sumSq = 0;
  for (const k of AP_CHANNELS) {
    const d = (a[k] || 0) - (b[k] || 0);
    sumSq += d * d;
  }
  return Math.sqrt(sumSq);
}

/* ============================================================================
 * PART 1: STATIC & ANGLE/D3D11 SHADER SAFETY
 * ==========================================================================*/
console.log('--- PART 1: Static & ANGLE/D3D11 Shader Safety ---');
{
  const skillsSrc = await readFile(new URL('../src/world/kaito_skills.js', import.meta.url), 'utf8');
  const locoSrc = await readFile(new URL('../src/world/locomotion.js', import.meta.url), 'utf8');
  const actionsSrc = await readFile(new URL('../src/world/kaito_actions.js', import.meta.url), 'utf8');
  const htmlSrc = await readFile(new URL('../anime_open_world_rpg.html', import.meta.url), 'utf8');
  const watchSrc = await readFile(new URL('../test-watch.mjs', import.meta.url), 'utf8');

  const unguardedSkills = findUnguardedPow(skillsSrc, false);
  const unguardedLoco = findUnguardedPow(locoSrc, false);
  const unguardedActions = findUnguardedPow(actionsSrc, false);
  assert.equal(
    unguardedSkills.length,
    0,
    `src/world/kaito_skills.js has unguarded pow(: ${JSON.stringify(unguardedSkills)}`
  );
  assert.equal(
    unguardedLoco.length,
    0,
    `src/world/locomotion.js has unguarded pow(: ${JSON.stringify(unguardedLoco)}`
  );
  assert.equal(
    unguardedActions.length,
    0,
    `src/world/kaito_actions.js has unguarded pow(: ${JSON.stringify(unguardedActions)}`
  );

  // Verify locked skill metadata exports
  assert.equal(KAITO_EXTRA_SKILLS.length, 5, `KAITO_EXTRA_SKILLS must have 5 skills, got ${KAITO_EXTRA_SKILLS.length}`);
  const expectedIds = ['blinkSlash', 'phoenixSpin', 'frostLotus', 'swordRain', 'astralCut'];
  assert.deepEqual(KAITO_EXTRA_SKILLS.map((s) => s.id), expectedIds);
  for (let i = 0; i < expectedIds.length; i++) {
    const id = expectedIds[i];
    assert.equal(KAITO_EXTRA_SKILLS[i].slot, 6 + i, `${id} slot must be ${6 + i}`);
    assert.ok(KAITO_EXTRA_SKILL_MAP[id], `KAITO_EXTRA_SKILL_MAP must contain ${id}`);
  }

  // Verify HTML wiring: import, #skillsExtra + #sk6..#sk10, Digit5..Digit9 / KeyG, window.__aw hooks
  assert.match(htmlSrc, /from\s+['"]\.\/src\/world\/kaito_skills\.js['"]/, 'HTML must import ./src/world/kaito_skills.js');
  assert.match(htmlSrc, /createKaitoSkills\s*\(/, 'HTML must instantiate createKaitoSkills(...)');
  assert.match(htmlSrc, /id=['"]skillsExtra['"]/, 'HTML must declare #skillsExtra');
  for (let slot = 6; slot <= 10; slot++) {
    assert.match(htmlSrc, new RegExp(`id=['"]sk${slot}['"]`), `HTML must declare #sk${slot}`);
  }
  for (const keyCode of ['Digit5', 'Digit6', 'Digit7', 'Digit8', 'Digit9', 'KeyG']) {
    assert.match(htmlSrc, new RegExp(`\\b${keyCode}\\b`), `HTML must wire hotkey ${keyCode}`);
  }
  for (const hook of ['castSkill', 'getKaitoSkillsStats', 'getActiveExtraSkill', 'resetSkillCooldowns']) {
    assert.match(htmlSrc, new RegExp(`\\b${hook}\\b`), `HTML must expose window.__aw.${hook}`);
  }

  // Verify test-watch.mjs registration
  assert.match(watchSrc, /\/src\/world\/kaito_skills\.js/, 'test-watch.mjs routes must include /src/world/kaito_skills.js');
  assert.match(watchSrc, /['"]kaito_skills\.js['"]/, 'test-watch.mjs requiredMods must include kaito_skills.js');

  console.log(
    `  PASS: 0 unguarded pow( in kaito_skills.js, locomotion.js & kaito_actions.js; ` +
    `HTML imports kaito_skills.js, declares #skillsExtra + #sk6..#sk10, wires Digit5..Digit9/KeyG & window.__aw QA hooks; test-watch.mjs verified.`
  );
}

/* ============================================================================
 * PART 2: GPU POOL & DRAW-CALL HYGIENE (createKaitoSkills)
 * ==========================================================================*/
console.log('--- PART 2: GPU Pool & Draw-Call Hygiene (createKaitoSkills) ---');
{
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(50, 16 / 9, 0.1, 1000);
  camera.position.set(0, 4, -8);
  camera.lookAt(0, 1.2, 0);
  camera.updateMatrixWorld(true);

  const hero = createMockHero();
  // Mount sword in right hand so hero.base / hero.tip provide live world endpoints for BladeRibbon
  hero.swordMount.add(hero.sword);
  hero.root.updateMatrixWorld(true);

  const P = {
    pos: new THREE.Vector3(0, 0, 0),
    face: 0,
    dead: false,
    atk: 0,
    combo: 0,
    unarmedAtk: false,
    spin: 0,
    wave: 0,
    ult: 0,
    skyUlt: 0,
    exSkill: null,
    exSkillT: 0
  };

  const burstCalls = [];
  let shakeCalls = 0;
  let hitStopCalls = 0;

  const kaitoSkills = createKaitoSkills({
    THREE,
    scene,
    camera,
    hero,
    P,
    groundY: (x, z) => 0.15 * Math.sin(x * 0.2) + 0.10 * Math.cos(z * 0.2),
    WATER_Y: -1.2,
    burst(...args) {
      assert.equal(args.length, 7, `burst(...) must be called with EXACTLY 7 args, got ${args.length}: ${JSON.stringify(args)}`);
      for (let i = 0; i < 7; i++) {
        assert.equal(typeof args[i], 'number', `burst arg[${i}] must be number, got ${typeof args[i]}`);
        assert.ok(Number.isFinite(args[i]), `burst arg[${i}] must be finite, got ${args[i]}`);
      }
      burstCalls.push(args);
    },
    addShake: () => { shakeCalls++; },
    addHitStop: () => { hitStopCalls++; },
    getVRM: () => null
  });

  // 2A. Idle check: 0 visible meshes, 0 draw calls, 0 NaN
  const idleStats = kaitoSkills.getActiveStats();
  assert.equal(idleStats.visibleMeshes, 0, `Idle visibleMeshes must be 0, got ${idleStats.visibleMeshes}`);
  assert.equal(idleStats.drawCalls, 0, `Idle drawCalls must be 0, got ${idleStats.drawCalls}`);
  assert.equal(idleStats.naNCount, 0, `Idle naNCount must be 0, got ${idleStats.naNCount}`);

  // Verify every live ShaderMaterial in kaitoSkillsVFX has 0 unguarded GLSL pow(
  const vfxRoot = scene.getObjectByName('kaitoSkillsVFX');
  assert.ok(vfxRoot, 'kaitoSkillsVFX root group must exist in scene');
  let shaderMatCount = 0;
  let mandalaInst = null;
  let ribbonMesh = null;
  vfxRoot.traverse((obj) => {
    if (obj.material && obj.material.isShaderMaterial) {
      shaderMatCount++;
      const badV = findUnguardedPow(obj.material.vertexShader || '', true);
      const badF = findUnguardedPow(obj.material.fragmentShader || '', true);
      assert.equal(badV.length, 0, `Vertex shader has unguarded pow(: ${JSON.stringify(badV)}`);
      assert.equal(badF.length, 0, `Fragment shader has unguarded pow(: ${JSON.stringify(badF)}`);
    }
    if (obj.isInstancedMesh && obj.geometry && obj.geometry.getAttribute('aMandParam')) {
      mandalaInst = obj;
    }
    if (obj.isMesh && !obj.isInstancedMesh && obj.geometry && obj.geometry.getAttribute('aAge')) {
      ribbonMesh = obj;
    }
  });
  assert.ok(shaderMatCount >= 12, `Expected >= 12 ShaderMaterials in kaitoSkillsVFX, found ${shaderMatCount}`);
  assert.ok(mandalaInst, 'Must locate pooled ground mandala InstancedMesh');
  assert.ok(ribbonMesh, 'Must locate live BladeRibbon Mesh');

  // Verify baked-flat mandala PlaneGeometry lies strictly on y === 0
  const mandPosAttr = mandalaInst.geometry.getAttribute('position');
  for (let i = 0; i < mandPosAttr.count; i++) {
    assert.ok(Math.abs(mandPosAttr.getY(i)) < 1e-5, `Mandala geometry vertex ${i} must be flat (y≈0), got y=${mandPosAttr.getY(i)}`);
  }

  // Reusable scratch objects for matrix & quaternion verification
  const _m = new THREE.Matrix4();
  const _p = new THREE.Vector3();
  const _q = new THREE.Quaternion();
  const _s = new THREE.Vector3();

  let peakDrawCalls = 0;
  let maxMandalaTilt = 0;
  let mandalaInstancesChecked = 0;
  let ribbonSeenActive = false;
  let maxRibbonVerts = 0;
  let totalSimFrames = 0;

  function fireAllSevenTriggers(originOffsetX = 0) {
    const startPos = new THREE.Vector3(originOffsetX, 0.2, 0);
    const endPos = new THREE.Vector3(originOffsetX, 0.2, 9.5);
    const targetPos = new THREE.Vector3(originOffsetX, 0.2, 7.5);
    kaitoSkills.triggerBlinkSlash(startPos, 0, endPos);
    kaitoSkills.triggerPhoenixSpin(startPos, 0.4);
    kaitoSkills.triggerFrostLotus(startPos, 0.8);
    kaitoSkills.triggerSwordRain(startPos, 0.0, targetPos);
    kaitoSkills.triggerAstralCut(startPos, 1.2);
    kaitoSkills.triggerComboSlashFX(3, startPos, 0.2, false);
    kaitoSkills.triggerComboSlashFX(4, startPos, 0.2, true);
    kaitoSkills.triggerChiWaveFX(startPos, 0.0);
  }

  function validateSceneVFX(label) {
    vfxRoot.updateMatrixWorld(true);
    vfxRoot.traverse((obj) => {
      for (let i = 0; i < 16; i++) {
        assert.ok(Number.isFinite(obj.matrixWorld.elements[i]), `VFX matrixWorld[${i}] non-finite (${label})`);
      }
      if (obj.isInstancedMesh && obj.visible && obj.count > 0) {
        const arr = obj.instanceMatrix.array;
        for (let k = 0; k < obj.count * 16; k++) {
          assert.ok(Number.isFinite(arr[k]), `InstancedMesh matrix[${k}] non-finite (${label})`);
        }
        for (const attrName of Object.keys(obj.geometry.attributes)) {
          const attr = obj.geometry.attributes[attrName];
          if (attr.isInstancedBufferAttribute) {
            const limit = Math.min(attr.array.length, obj.count * attr.itemSize);
            for (let k = 0; k < limit; k++) {
              assert.ok(Number.isFinite(attr.array[k]), `Instanced attr ${attrName}[${k}] non-finite (${label})`);
            }
          }
        }
      }
    });

    // Validate flat horizontal ground mandalas (q.x ≈ 0, q.z ≈ 0) on every active instance
    if (mandalaInst.visible && mandalaInst.count > 0) {
      for (let i = 0; i < mandalaInst.count; i++) {
        mandalaInst.getMatrixAt(i, _m);
        _m.decompose(_p, _q, _s);
        const tilt = Math.max(Math.abs(_q.x), Math.abs(_q.z));
        maxMandalaTilt = Math.max(maxMandalaTilt, tilt);
        assert.ok(
          Math.abs(_q.x) < 1e-5 && Math.abs(_q.z) < 1e-5,
          `Mandala[${i}] must stay strictly horizontal (q.x≈0, q.z≈0), got q=(${_q.x}, ${_q.y}, ${_q.z}, ${_q.w}) at ${label}`
        );
        mandalaInstancesChecked++;
      }
    }

    // Validate live BladeRibbon vertex buffer & ages
    const rPos = ribbonMesh.geometry.getAttribute('position').array;
    const rAge = ribbonMesh.geometry.getAttribute('aAge').array;
    for (let i = 0; i < rPos.length; i++) {
      assert.ok(Number.isFinite(rPos[i]), `BladeRibbon pos[${i}] non-finite (${label})`);
    }
    for (let i = 0; i < rAge.length; i++) {
      assert.ok(Number.isFinite(rAge[i]), `BladeRibbon age[${i}] non-finite (${label})`);
    }
  }

  // Simulate 240 frames split cleanly across 30 / 60 / 120 FPS (80 frames each = 240 frames)
  const fpsPlan = [
    { fps: 30, dt: 1 / 30, frames: 80 },
    { fps: 60, dt: 1 / 60, frames: 80 },
    { fps: 120, dt: 1 / 120, frames: 80 }
  ];
  const exSkillIds = ['blinkSlash', 'phoenixSpin', 'frostLotus', 'swordRain', 'astralCut'];
  let tSim = 0;

  for (let pIdx = 0; pIdx < fpsPlan.length; pIdx++) {
    const { fps, dt, frames } = fpsPlan[pIdx];
    fireAllSevenTriggers(pIdx * 2.5);

    for (let f = 0; f < frames; f++) {
      tSim += dt;
      totalSimFrames++;

      // Drive live katana arm sweep so BladeRibbon samples moving world coordinates across all skills
      P.pos.set(pIdx * 2.5 + Math.sin(tSim * 2.0) * 0.4, 0.2, Math.cos(tSim * 2.0) * 0.4);
      P.face = tSim * 1.4;
      P.atk = 0.4;
      P.unarmedAtk = false;
      P.exSkill = exSkillIds[Math.floor(f / 16) % exSkillIds.length];
      P.exSkillT = 0.5;
      hero.root.position.copy(P.pos);
      hero.root.rotation.y = P.face;
      hero.arm[0].sh.rotation.set(-1.1 - Math.sin(tSim * 14) * 0.9, Math.cos(tSim * 12) * 0.8, -0.35);
      hero.root.updateMatrixWorld(true);

      // Re-trigger mid-phase at 60/120 FPS to hit simultaneous peak overlap with delayed detonations
      if (f === 36) fireAllSevenTriggers(pIdx * 2.5 + 1.0);

      kaitoSkills.update(dt, tSim);
      const st = kaitoSkills.getActiveStats();
      peakDrawCalls = Math.max(peakDrawCalls, st.drawCalls);
      if (st.ribbonActive) {
        ribbonSeenActive = true;
        maxRibbonVerts = Math.max(maxRibbonVerts, st.ribbonVerts);
      }
      assert.ok(st.drawCalls <= 18, `Peak drawCalls must be <= 18, got ${st.drawCalls} at ${fps}FPS frame ${f}`);
      assert.equal(st.naNCount, 0, `getActiveStats().naNCount must be 0, got ${st.naNCount} at ${fps}FPS frame ${f}`);
      validateSceneVFX(`${fps}FPS_f${f}`);
    }
  }

  assert.equal(totalSimFrames, 240, `Expected 240 simulated frames across 30/60/120 FPS, ran ${totalSimFrames}`);
  assert.ok(peakDrawCalls >= 10 && peakDrawCalls <= 18, `Peak drawCalls must be in 10..18 under full overlap, got ${peakDrawCalls}`);
  assert.ok(ribbonSeenActive && maxRibbonVerts === 56, `Live BladeRibbon must activate with 56 verts, got active=${ribbonSeenActive}, verts=${maxRibbonVerts}`);
  assert.ok(burstCalls.length >= 25, `Expected >= 25 strict 7-arg burst calls, got ${burstCalls.length}`);
  assert.ok(mandalaInstancesChecked >= 100, `Expected >= 100 active mandala instance checks, got ${mandalaInstancesChecked}`);
  assert.ok(shakeCalls >= 1 && hitStopCalls >= 1, `Expected shake (${shakeCalls}) & hitStop (${hitStopCalls}) callbacks on finishers/AstralCut`);

  // Verify clean expiration back to 0 DC (stop ribbon emission & advance 3.0s)
  P.atk = 0;
  P.exSkill = null;
  P.exSkillT = 0;
  for (let i = 0; i < 180; i++) {
    tSim += 1 / 60;
    kaitoSkills.update(1 / 60, tSim);
  }
  const expiredStats = kaitoSkills.getActiveStats();
  assert.equal(expiredStats.visibleMeshes, 0, `Expired visibleMeshes must return to 0, got ${expiredStats.visibleMeshes}`);
  assert.equal(expiredStats.drawCalls, 0, `Expired drawCalls must return to 0, got ${expiredStats.drawCalls}`);
  assert.equal(expiredStats.ribbonActive, false, 'Expired BladeRibbon must be inactive');
  assert.equal(expiredStats.naNCount, 0, 'Expired naNCount must be 0');

  // Verify clean dispose() leaves 0 scene children behind & subsequent calls are safe no-ops
  kaitoSkills.dispose();
  assert.equal(scene.children.length, 0, `dispose() must leave 0 scene children, left ${scene.children.length}`);
  kaitoSkills.triggerAstralCut(new THREE.Vector3(), 0);
  kaitoSkills.update(1 / 60, tSim + 0.016);
  assert.equal(scene.children.length, 0, 'Post-dispose calls must remain safe no-ops');

  // Headless BladeRibbon fallback test (no hero.base / hero.tip)
  {
    const fbScene = new THREE.Scene();
    const fbP = { pos: new THREE.Vector3(1, 0, 2), face: 0.5, dead: false, atk: 0.4, combo: 2, unarmedAtk: false };
    const fbSkills = createKaitoSkills({ THREE, scene: fbScene, camera, hero: null, P: fbP });
    for (let i = 0; i < 12; i++) fbSkills.update(1 / 60, i / 60);
    const fbStats = fbSkills.getActiveStats();
    assert.equal(fbStats.ribbonActive, true, 'Headless fallback BladeRibbon must activate without hero.base/tip');
    assert.equal(fbStats.ribbonVerts, 56, 'Headless fallback BladeRibbon must have 56 verts');
    assert.equal(fbStats.naNCount, 0, 'Headless fallback BladeRibbon must have 0 NaN');
    fbSkills.dispose();
    assert.equal(fbScene.children.length, 0, 'Headless fallback dispose() must leave 0 children');
  }

  console.log(
    `  PASS: Idle=0 DC, Peak=${peakDrawCalls}/18 DC across ${totalSimFrames} frames (30/60/120 FPS), ` +
    `ShaderMats=${shaderMatCount} (0 unguarded pow), BurstCalls=${burstCalls.length} (100% 7-arg finite), ` +
    `MandalasChecked=${mandalaInstancesChecked} (maxTilt=${maxMandalaTilt.toExponential(1)}), ` +
    `BladeRibbon=${maxRibbonVerts}v, Expired=0 DC, Dispose=0 children.`
  );
}

/* ============================================================================
 * PART 3: DISTINCT MULTI-PHASE SKELETAL POSES (sampleKaitoSkillPose)
 * ==========================================================================*/
console.log('--- PART 3: Distinct Multi-Phase Skeletal Poses (sampleKaitoSkillPose) ---');
{
  // Inactive check
  const idleOut = {};
  const idleRes = sampleKaitoSkillPose({ exSkill: null, exSkillT: 0, exSkillDur: 0 }, 0, idleOut);
  assert.equal(idleRes.active, false, 'Inactive exSkill must return active=false');

  const sampleUs = [0.15, 0.45, 0.80];
  const phasePoses = {}; // skillId -> { 0.15: {...}, 0.45: {...}, 0.80: {...} }
  const skillMetrics = {};

  for (const sk of KAITO_EXTRA_SKILLS) {
    phasePoses[sk.id] = {};
    let maxLiftY = -Infinity;
    let maxSpinYaw = -Infinity;
    let minCamFov = Infinity;
    let maxCamFov = -Infinity;
    let minCamDist = Infinity;
    let maxCamDist = -Infinity;
    let maxKneeVal = -Infinity;

    // Sample required key phases (0.15, 0.45, 0.80)
    for (const u of sampleUs) {
      const out = {};
      const Pmock = { exSkill: sk.id, exSkillDur: sk.dur, exSkillT: sk.dur * (1 - u) };
      const res = sampleKaitoSkillPose(Pmock, u * sk.dur, out);
      assert.equal(res.active, true, `${sk.id} at u=${u} must return active=true`);
      assert.ok(Number.isFinite(res.weight) && res.weight > 0, `${sk.id} weight must be > 0 at u=${u}`);
      for (const ch of AP_CHANNELS) {
        assert.ok(Number.isFinite(out[ch]), `${sk.id} u=${u} AP.${ch} non-finite (${out[ch]})`);
      }
      for (const rf of ['weight', 'lookH', 'blink', 'angry', 'joy', 'shout', 'camDistAdd', 'camFovAdd', 'liftY', 'spinYawAdd']) {
        assert.ok(Number.isFinite(res[rf]), `${sk.id} u=${u} res.${rf} non-finite (${res[rf]})`);
      }
      assert.ok(out.rKnee <= 0 && out.lKnee <= 0, `${sk.id} u=${u} knees must be <= 0, got r=${out.rKnee}, l=${out.lKnee}`);
      phasePoses[sk.id][u] = Object.assign({}, out);
    }

    // Dense 21-point sweep (u = 0.00..1.00) for peak liftY, spinYawAdd, camFovAdd, camDistAdd & knee safety
    const denseOut = {};
    for (let step = 0; step <= 20; step++) {
      const u = step / 20;
      const rem = Math.max(0.0001, sk.dur * (1 - u));
      const res = sampleKaitoSkillPose({ exSkill: sk.id, exSkillDur: sk.dur, exSkillT: rem }, u * sk.dur, denseOut);
      assert.equal(res.active, true);
      for (const ch of AP_CHANNELS) {
        assert.ok(Number.isFinite(denseOut[ch]), `${sk.id} dense u=${u} AP.${ch} non-finite`);
      }
      assert.ok(denseOut.rKnee <= 0 && denseOut.lKnee <= 0, `${sk.id} dense u=${u} knee > 0: r=${denseOut.rKnee}, l=${denseOut.lKnee}`);
      maxKneeVal = Math.max(maxKneeVal, denseOut.rKnee, denseOut.lKnee);
      maxLiftY = Math.max(maxLiftY, res.liftY);
      maxSpinYaw = Math.max(maxSpinYaw, res.spinYawAdd);
      minCamFov = Math.min(minCamFov, res.camFovAdd);
      maxCamFov = Math.max(maxCamFov, res.camFovAdd);
      minCamDist = Math.min(minCamDist, res.camDistAdd);
      maxCamDist = Math.max(maxCamDist, res.camDistAdd);
    }

    skillMetrics[sk.id] = { maxLiftY, maxSpinYaw, minCamFov, maxCamFov, minCamDist, maxCamDist, maxKneeVal };
  }

  // Pairwise pose distinctness across all 5 skills (both at mid-phase u=0.45 and across 3 phases combined)
  const ids = KAITO_EXTRA_SKILLS.map((s) => s.id);
  let minMidL2 = Infinity;
  let minMultiPhaseL2 = Infinity;
  for (let i = 0; i < ids.length; i++) {
    for (let j = i + 1; j < ids.length; j++) {
      const a = ids[i];
      const b = ids[j];
      const dMid = poseL2(phasePoses[a][0.45], phasePoses[b][0.45]);
      let sumMultiSq = 0;
      for (const u of sampleUs) {
        const du = poseL2(phasePoses[a][u], phasePoses[b][u]);
        sumMultiSq += du * du;
      }
      const dMulti = Math.sqrt(sumMultiSq / sampleUs.length);
      minMidL2 = Math.min(minMidL2, dMid);
      minMultiPhaseL2 = Math.min(minMultiPhaseL2, dMulti);
      assert.ok(dMid > 0.8, `Skills '${a}' & '${b}' must be distinct at u=0.45 (L2=${dMid.toFixed(2)} <= 0.8)`);
      assert.ok(dMulti > 0.8, `Skills '${a}' & '${b}' must be distinct across u=0.15/0.45/0.80 (RMS L2=${dMulti.toFixed(2)} <= 0.8)`);
    }
  }

  // Assert expected physical & camera signatures per skill
  assert.ok(skillMetrics.phoenixSpin.maxLiftY > 1.5, `phoenixSpin max liftY must be > 1.5m, got ${skillMetrics.phoenixSpin.maxLiftY.toFixed(2)}`);
  assert.ok(skillMetrics.swordRain.maxLiftY > 0.6, `swordRain max liftY must be > 0.6m, got ${skillMetrics.swordRain.maxLiftY.toFixed(2)}`);
  assert.ok(skillMetrics.phoenixSpin.maxSpinYaw > 10.0, `phoenixSpin spinYawAdd must be > 10 rad (4*PI), got ${skillMetrics.phoenixSpin.maxSpinYaw.toFixed(2)}`);
  assert.ok(skillMetrics.frostLotus.maxSpinYaw > 7.5, `frostLotus spinYawAdd must be > 7.5 rad (3*PI), got ${skillMetrics.frostLotus.maxSpinYaw.toFixed(2)}`);
  assert.ok(skillMetrics.blinkSlash.maxCamFov > 5.0 && skillMetrics.blinkSlash.maxCamDist > 0.5,
    `blinkSlash must have positive speed camFovAdd/camDistAdd, got fov=${skillMetrics.blinkSlash.maxCamFov.toFixed(2)}, dist=${skillMetrics.blinkSlash.maxCamDist.toFixed(2)}`);
  assert.ok(skillMetrics.astralCut.minCamFov < -3.0 && skillMetrics.astralCut.minCamDist < -0.5,
    `astralCut must tighten camera in Phase 1-2, got minFov=${skillMetrics.astralCut.minCamFov.toFixed(2)}, minDist=${skillMetrics.astralCut.minCamDist.toFixed(2)}`);
  assert.ok(skillMetrics.astralCut.maxCamFov > 5.0 && skillMetrics.astralCut.maxCamDist > 1.0,
    `astralCut must release camera on detonation snap, got maxFov=${skillMetrics.astralCut.maxCamFov.toFixed(2)}, maxDist=${skillMetrics.astralCut.maxCamDist.toFixed(2)}`);

  console.log(
    `  PASS: All 5 skill poses distinct (minMidL2=${minMidL2.toFixed(2)}, min3PhaseL2=${minMultiPhaseL2.toFixed(2)}, all knees<=0), ` +
    `liftY(phoenix=${skillMetrics.phoenixSpin.maxLiftY.toFixed(2)}m, swordRain=${skillMetrics.swordRain.maxLiftY.toFixed(2)}m), ` +
    `spinYaw(phoenix=${skillMetrics.phoenixSpin.maxSpinYaw.toFixed(2)}, frost=${skillMetrics.frostLotus.maxSpinYaw.toFixed(2)}), ` +
    `cam(blink=+${skillMetrics.blinkSlash.maxCamFov.toFixed(1)}°, astral=${skillMetrics.astralCut.minCamFov.toFixed(1)}°..+${skillMetrics.astralCut.maxCamFov.toFixed(1)}°).`
  );
}

/* ============================================================================
 * PART 4: LOCOMOTION SMOOTHNESS & 5-HIT COMBO INTEGRATION
 * ==========================================================================*/
console.log('--- PART 4: Locomotion Smoothness & 5-Hit Combo Integration ---');
{
  const terrainFn = (x, z) => 0.45 * Math.sin(x * 0.22) + 0.35 * Math.cos(z * 0.18);
  const h = createHarness({ vrmVersion: '0', heightFn: terrainFn });
  for (let i = 0; i < 20; i++) {
    h.stepFrame(1 / 60);
    h.assertAllFinite(`init_${i}`);
  }

  // 4A. Velocity-Driven Cornering Bank (|spRz| > 0.03 on sharp turn with counter-level hdRz)
  h.keys.KeyW = true;
  for (let i = 0; i < 65; i++) {
    h.stepFrame(1 / 60);
    h.assertAllFinite(`corner_accel_${i}`);
  }
  // Execute sharp right turn while running fast
  h.keys.KeyW = false;
  h.keys.KeyD = true;
  let peakAbsSpRz = 0;
  let bankSpRzAtPeak = 0;
  let bankHdRzAtPeak = 0;
  for (let i = 0; i < 45; i++) {
    // Also sweep camera smoothly to sustain a continuous tight corner arc
    h.CAM.yaw -= 0.045;
    h.stepFrame(1 / 60);
    h.assertAllFinite(`corner_turn_${i}`);
    if (Math.abs(h.AP.spRz) > peakAbsSpRz) {
      peakAbsSpRz = Math.abs(h.AP.spRz);
      bankSpRzAtPeak = h.AP.spRz;
      bankHdRzAtPeak = h.AP.hdRz;
    }
  }
  assert.ok(peakAbsSpRz > 0.03, `Cornering bank |AP.spRz| must be > 0.03 rad on sharp turn, got ${peakAbsSpRz.toFixed(4)}`);
  assert.ok(
    bankSpRzAtPeak * bankHdRzAtPeak < 0 && Math.abs(bankHdRzAtPeak) > 0.015,
    `Head roll hdRz must counter-level spine bank spRz (spRz=${bankSpRzAtPeak.toFixed(4)}, hdRz=${bankHdRzAtPeak.toFixed(4)})`
  );

  // 4B. Braking Settle on Sprint Stop
  h.clearKeys();
  h.CAM.yaw = Math.PI;
  for (let i = 0; i < 25; i++) h.stepFrame(1 / 60);
  h.keys.KeyW = true;
  h.keys.ShiftLeft = true;
  for (let i = 0; i < 110; i++) {
    h.stepFrame(1 / 60);
    h.assertAllFinite(`sprint_prebrake_${i}`);
  }
  const preBrakeSpeed = h.P.speed;
  const sprintSpRx = h.AP.spRx;
  assert.ok(preBrakeSpeed > 9.0, `Sprint speed before brake must be > 9.0 m/s, got ${preBrakeSpeed.toFixed(2)}`);

  // Release all movement keys sharply -> trigger deceleration braking settle
  h.clearKeys();
  let peakBrakeW = 0;
  let minBrakeHipY = Infinity;
  let maxBrakeSpRx = -Infinity;
  for (let i = 0; i < 70; i++) {
    h.stepFrame(1 / 60);
    h.assertAllFinite(`brake_settle_${i}`);
    const ms = h.loco.getMotionState();
    peakBrakeW = Math.max(peakBrakeW, ms.brakeW);
    minBrakeHipY = Math.min(minBrakeHipY, h.AP.hipY);
    maxBrakeSpRx = Math.max(maxBrakeSpRx, h.AP.spRx);
  }
  assert.ok(peakBrakeW > 0.35, `Braking settle peakBrakeW must be > 0.35 on sprint stop, got ${peakBrakeW.toFixed(3)}`);
  assert.ok(maxBrakeSpRx > sprintSpRx + 0.10, `Braking settle must counter-lean spine back vs sprint (sprint=${sprintSpRx.toFixed(3)}, brakeMax=${maxBrakeSpRx.toFixed(3)})`);
  assert.ok(minBrakeHipY < -0.05, `Braking settle must compress hips (minHipY < -0.05), got ${minBrakeHipY.toFixed(3)}`);
  assert.ok(h.P.speed < 0.25, `Kaito must settle cleanly to rest after braking, speed=${h.P.speed.toFixed(3)}`);

  // 4C. 5 Distinct Sword Combo Poses (combo 0..4, Hit 3 elevated hipY, Hit 4 shout)
  h.loco.drawSword(true);
  for (let i = 0; i < 10; i++) h.stepFrame(1 / 60);
  const comboDurs = [0.34, 0.34, 0.38, 0.40, 0.50];
  const comboSnaps = [];
  let peakHit3HipY = -Infinity;
  let peakHit4Shout = 0;
  let peakHit4VrmAa = 0;
  const comboStartPos = h.P.pos.clone();

  for (let c = 0; c < 5; c++) {
    h.P.unarmedAtk = false;
    h.P.combo = c;
    h.P.comboT = 1.18;
    h.P.atk = h.P.atkDur = comboDurs[c];
    const totalFrames = Math.round(comboDurs[c] * 60);
    const snapFrame = Math.round(totalFrames * (c === 4 ? 0.52 : 0.42));
    for (let f = 0; f < totalFrames; f++) {
      h.stepFrame(1 / 60);
      h.assertAllFinite(`combo_${c}_f${f}`);
      if (f === snapFrame) {
        comboSnaps.push(Object.assign({}, h.AP));
      }
      if (c === 3) peakHit3HipY = Math.max(peakHit3HipY, h.AP.hipY);
      if (c === 4) {
        peakHit4Shout = Math.max(peakHit4Shout, h.faceState.shout || 0);
        peakHit4VrmAa = Math.max(peakHit4VrmAa, h.activeVRM.vrm.expressionManager.values.aa || 0);
      }
    }
  }
  const comboLungeDist = h.P.pos.distanceTo(comboStartPos);
  let minComboPairL2 = Infinity;
  for (let i = 0; i < 5; i++) {
    for (let j = i + 1; j < 5; j++) {
      const d = poseL2(comboSnaps[i], comboSnaps[j]);
      minComboPairL2 = Math.min(minComboPairL2, d);
      assert.ok(d > 0.8, `Sword combo hits ${i} & ${j} must be distinct (L2=${d.toFixed(2)} <= 0.8)`);
    }
  }
  assert.ok(peakHit3HipY > 0.05, `Combo hit 3 (rising uppercut) must elevate hipY (> 0.05), got ${peakHit3HipY.toFixed(3)}`);
  assert.ok(peakHit4Shout > 0.7 && peakHit4VrmAa > 0.25,
    `Combo hit 4 (overhead finisher) must trigger shout (face=${peakHit4Shout.toFixed(2)}, vrmAa=${peakHit4VrmAa.toFixed(2)})`);
  assert.ok(comboLungeDist > 0.6, `5-hit combo must step forward smoothly (> 0.6m), moved ${comboLungeDist.toFixed(2)}m`);

  // Settle before extra skills
  for (let i = 0; i < 35; i++) h.stepFrame(1 / 60);

  // 4D. blinkSlash Smooth Ground-Clamped Warp (over uneven rolling terrain, VRM SpringBone safe!)
  const blinkStart = h.P.pos.clone();
  const blinkEnd = new THREE.Vector3(blinkStart.x + 2.5, terrainFn(blinkStart.x + 2.5, blinkStart.z + 9.0), blinkStart.z + 9.0);
  h.P.exSkill = 'blinkSlash';
  h.P.exSkillDur = 0.76;
  h.P.exSkillT = 0.76;
  h.P.exSkillStart.copy(blinkStart);
  h.P.exSkillEnd.copy(blinkEnd);

  let maxBlinkTerrErr = 0;
  let maxBlinkSingleStep = 0;
  let prevBlinkX = h.P.pos.x;
  let prevBlinkZ = h.P.pos.z;
  const vrmStatsBeforeBlink = h.activeVRM.getStats();

  for (let i = 0; i < 60; i++) {
    if (i === 25) h.setVRM('1'); // Exercise VRM 1.0 sign convention too!
    h.stepFrame(1 / 60);
    h.assertAllFinite(`blinkSlash_${i}`);
    const stepD = Math.hypot(h.P.pos.x - prevBlinkX, h.P.pos.z - prevBlinkZ);
    maxBlinkSingleStep = Math.max(maxBlinkSingleStep, stepD);
    prevBlinkX = h.P.pos.x;
    prevBlinkZ = h.P.pos.z;
    const expectedH = terrainFn(h.P.pos.x, h.P.pos.z);
    maxBlinkTerrErr = Math.max(maxBlinkTerrErr, Math.abs(h.P.pos.y - expectedH));
  }
  const blinkEndErr = Math.hypot(h.P.pos.x - blinkEnd.x, h.P.pos.z - blinkEnd.z);
  assert.ok(blinkEndErr < 0.25, `blinkSlash must arrive smoothly at exSkillEnd, err=${blinkEndErr.toFixed(3)}m`);
  assert.ok(maxBlinkTerrErr < 0.16, `blinkSlash must stay ground-clamped on rolling terrain (< 0.16m), maxErr=${maxBlinkTerrErr.toFixed(3)}m`);
  assert.ok(maxBlinkSingleStep < 2.2, `blinkSlash warp must be smooth (not a single-frame teleport), maxStep=${maxBlinkSingleStep.toFixed(2)}m`);
  assert.equal(h.vrm0.getStats().springResets, vrmStatsBeforeBlink.springResets, 'blinkSlash must not trigger violent SpringBone resets');
  h.setVRM('0');

  for (let i = 0; i < 30; i++) h.stepFrame(1 / 60);

  // 4E. phoenixSpin Acrobatic Lift + Landing Cushion
  const phBaseY = h.P.pos.y;
  const phStartYaw = h.hero.root.rotation.y;
  h.P.exSkill = 'phoenixSpin';
  h.P.exSkillDur = 0.92;
  h.P.exSkillT = 0.92;

  let peakPhoenixLift = 0;
  let peakPhoenixYawDelta = 0;
  let peakPhoenixLandW = 0;
  let sawPhoenixAir = false;
  for (let i = 0; i < 95; i++) {
    h.stepFrame(1 / 60);
    h.assertAllFinite(`phoenixSpin_${i}`);
    const curLift = h.loco.getVisPos().y - phBaseY;
    peakPhoenixLift = Math.max(peakPhoenixLift, curLift);
    peakPhoenixYawDelta = Math.max(peakPhoenixYawDelta, Math.abs(h.hero.root.rotation.y - phStartYaw));
    if (curLift > 1.0) sawPhoenixAir = true;
    if (sawPhoenixAir && curLift < 0.35) {
      peakPhoenixLandW = Math.max(peakPhoenixLandW, h.loco.getWeights().wLand);
    }
  }
  const finalPhoenixLiftErr = Math.abs(h.loco.getVisPos().y - h.P.pos.y);
  const finalPhoenixYawErr = Math.abs(angDiff(h.P.face, h.hero.root.rotation.y));
  assert.ok(peakPhoenixLift > 1.5, `phoenixSpin visual lift must be > 1.5m, got ${peakPhoenixLift.toFixed(2)}m`);
  assert.ok(peakPhoenixYawDelta > 9.0, `phoenixSpin must spin dramatically (> 9 rad), got ${peakPhoenixYawDelta.toFixed(2)} rad`);
  assert.ok(peakPhoenixLandW > 0.25, `phoenixSpin landing cushion wLand must be > 0.25, got ${peakPhoenixLandW.toFixed(3)}`);
  assert.ok(finalPhoenixLiftErr < 0.03, `phoenixSpin must settle cleanly back to ground, residual=${finalPhoenixLiftErr.toFixed(4)}m`);
  assert.ok(finalPhoenixYawErr < 0.05, `phoenixSpin yaw must wrap cleanly on exit, residual=${finalPhoenixYawErr.toFixed(4)} rad`);

  // Settle camera FOV cleanly to base 50° before astralCut
  for (let i = 0; i < 60; i++) h.stepFrame(1 / 60);
  const baseFovBeforeAstral = h.camera.fov;
  assert.ok(Math.abs(baseFovBeforeAstral - 50) < 0.3, `Base FOV must settle near 50°, got ${baseFovBeforeAstral.toFixed(2)}°`);

  // 4F. astralCut Smooth FOV Zoom & Clean Restoration
  h.P.exSkill = 'astralCut';
  h.P.exSkillDur = 1.48;
  h.P.exSkillT = 1.48;

  let minAstralFov = Infinity;
  let maxAstralFov = -Infinity;
  let maxFovStep = 0;
  let prevFov = h.camera.fov;
  for (let i = 0; i < 180; i++) {
    h.stepFrame(1 / 60);
    h.assertAllFinite(`astralCut_${i}`);
    minAstralFov = Math.min(minAstralFov, h.camera.fov);
    maxAstralFov = Math.max(maxAstralFov, h.camera.fov);
    maxFovStep = Math.max(maxFovStep, Math.abs(h.camera.fov - prevFov));
    prevFov = h.camera.fov;
  }
  const finalAstralFov = h.camera.fov;
  assert.ok(minAstralFov < 47.0, `astralCut must zoom FOV in (< 47°), min=${minAstralFov.toFixed(2)}°`);
  assert.ok(maxAstralFov > 54.0, `astralCut must expand FOV on detonation (> 54°), max=${maxAstralFov.toFixed(2)}°`);
  assert.ok(maxFovStep < 2.2, `astralCut FOV transition must be smooth (< 2.2°/frame), maxStep=${maxFovStep.toFixed(2)}°`);
  assert.ok(Math.abs(finalAstralFov - 50.0) < 0.25, `astralCut must restore base FOV 50.0°, final=${finalAstralFov.toFixed(2)}°`);

  console.log(
    `  PASS: Bank(spRz=${bankSpRzAtPeak.toFixed(3)}, hdRz=${bankHdRzAtPeak.toFixed(3)}), ` +
    `Brake(peakW=${peakBrakeW.toFixed(2)}, minHipY=${minBrakeHipY.toFixed(3)}), ` +
    `5-HitCombo(minPairL2=${minComboPairL2.toFixed(2)}, hit3HipY=+${peakHit3HipY.toFixed(3)}, hit4Shout=${peakHit4Shout.toFixed(2)}, lunge=${comboLungeDist.toFixed(2)}m), ` +
    `BlinkWarp(endErr=${blinkEndErr.toFixed(3)}m, terrErr=${maxBlinkTerrErr.toFixed(3)}m), ` +
    `PhoenixSpin(lift=${peakPhoenixLift.toFixed(2)}m, yaw=${peakPhoenixYawDelta.toFixed(2)}rad, landW=${peakPhoenixLandW.toFixed(2)}), ` +
    `AstralCut(FOV ${minAstralFov.toFixed(1)}°..${maxAstralFov.toFixed(1)}° -> ${finalAstralFov.toFixed(2)}°).`
  );
}

console.log('\nALL WAVE 31 KAITO SKILLS & LOCOMOTION SMOOTHNESS VERIFICATION CHECKS PASSED!');
