// node scripts/test_kaito_actions.mjs
// Wave 30 Verification Suite:
//   1. Static & Shader Hygiene (kaito_actions.js, locomotion.js, anime_open_world_rpg.html, test-watch.mjs)
//   2. Lifelike Human Walk / Run / Sprint / 4-Phase Jump (locomotion.js, procedural hero + VRM 0.x & 1.0)
//   3. All 5 Postures (stand, sit, crawl w/ live movement, lie, sleep w/ VRM blink & Zzz FX) + Input Auto-Cancel
//   4. All 5 Emotes (dance, wave, bow, cheer, meditate w/ VRM expressions, one-shot auto-end & WASD cancel)
//   5. 4-Hit Unarmed Martial Punch Combo (!P.swordDrawn, distinct arms, VRM boxer fists, punch shockwave FX)
//   6. 30 / 60 / 120 FPS Stability & Clean kaitoActions.dispose()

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
  KAITO_POSTURES,
  KAITO_EMOTES,
  KAITO_MENU_ACTIONS,
  sampleKaitoActionPose,
  sampleUnarmedPunchPose,
  createKaitoActionUI
} = await import('../src/world/kaito_actions.js');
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

  const exprValues = {
    blink: 0,
    angry: 0,
    aa: 0,
    sad: 0,
    happy: 0,
    joy: 0
  };
  const expressionManager = {
    values: exprValues,
    getExpression(nm) {
      return Object.prototype.hasOwnProperty.call(exprValues, nm) ? { name: nm } : null;
    },
    setValue(nm, val) {
      exprValues[nm] = val;
    }
  };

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
    blinkT: 99, // Disable random blink so posture/emote blink assertions are deterministic
    blinkP: 0,
    expr: { angry: 0, aa: 0, sorrow: 0, joy: 0 },
    vrm: {
      scene: vrmScene,
      expressionManager,
      lookAt: {},
      springBoneManager: {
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

function createHarness({ vrmVersion = '0' } = {}) {
  const scene = new THREE.Scene();
  const hero = createMockHero();
  const vrm0 = createMockVRM('0');
  const vrm1 = createMockVRM('1');
  let activeVRM = vrmVersion === '1' ? vrm1 : vrm0;
  hero.vrmWrap.add(activeVRM.vrm.scene);

  const P = {
    pos: new THREE.Vector3(0, 0, 0),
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
    cd: [0, 0, 0, 0],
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
    heightAt: () => 0,
    groundY: () => 0,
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

  const kaitoActions = createKaitoActionUI({
    THREE,
    scene,
    P,
    G,
    loco,
    burst: (...args) => bursts.push(args),
    toast: (msg) => toasts.push(msg),
    triggerSlashAction: () => {
      loco.setPosture('stand');
      loco.setEmote(null);
      loco.drawSword(true);
      P.unarmedAtk = false;
      P.atk = P.atkDur = 0.38;
    },
    triggerPunchAction: () => {
      loco.setPosture('stand');
      loco.setEmote(null);
      loco.sheathSword(true);
      P.unarmedAtk = true;
      P.atk = P.atkDur = 0.30;
    },
    triggerJumpAction: () => loco.triggerJump()
  });

  let clock = 0;

  function setVRM(ver) {
    hero.vrmWrap.remove(activeVRM.vrm.scene);
    activeVRM = ver === '1' ? vrm1 : vrm0;
    hero.vrmWrap.add(activeVRM.vrm.scene);
  }

  function stepFrame(dt = 1 / 60, speedMult = 1) {
    clock += dt;
    loco.updateMove(dt, clock, speedMult);
    loco.animateHero(dt, clock);
    loco.syncVRM(dt, clock);
    loco.updateCamera(dt);
    kaitoActions.update(dt, clock, P);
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
    assert.ok(Number.isFinite(P.vy) && Number.isFinite(P.speed) && Number.isFinite(P.face), `P scalar non-finite during ${label}`);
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
    scene.updateMatrixWorld(true);
    scene.traverse((obj) => {
      for (let i = 0; i < 16; i++) {
        assert.ok(Number.isFinite(obj.matrixWorld.elements[i]), `scene FX matrixWorld[${i}] non-finite on ${obj.name || obj.type} (${label})`);
      }
    });
  }

  function clearKeys() {
    for (const k of Object.keys(keys)) keys[k] = false;
  }

  return {
    scene, hero, vrm0, vrm1, get activeVRM() { return activeVRM; }, setVRM,
    P, AP, keys, CAM, S, G, camera, faceState, bursts, toasts,
    loco, kaitoActions, stepFrame, assertAllFinite, clearKeys,
    get clock() { return clock; }
  };
}

function poseDistance(a, b) {
  let sumSq = 0;
  for (const k of AP_CHANNELS) {
    const d = (a[k] || 0) - (b[k] || 0);
    sumSq += d * d;
  }
  return Math.sqrt(sumSq);
}

/* ============================================================================
 * PART 1: STATIC & SHADER HYGIENE
 * ==========================================================================*/
console.log('--- PART 1: Static & Shader Hygiene ---');
{
  const kaitoActionsSrc = await readFile(new URL('../src/world/kaito_actions.js', import.meta.url), 'utf8');
  const locomotionSrc = await readFile(new URL('../src/world/locomotion.js', import.meta.url), 'utf8');
  const htmlSrc = await readFile(new URL('../anime_open_world_rpg.html', import.meta.url), 'utf8');
  const watchSrc = await readFile(new URL('../test-watch.mjs', import.meta.url), 'utf8');

  const powKA = (kaitoActionsSrc.match(/\bpow\s*\(/g) || []).length;
  const powLoco = (locomotionSrc.match(/\bpow\s*\(/g) || []).length;
  assert.equal(powKA, 0, `src/world/kaito_actions.js must have 0 pow(, found ${powKA}`);
  assert.equal(powLoco, 0, `src/world/locomotion.js must have 0 pow(, found ${powLoco}`);

  // Verify HTML wiring of kaito_actions.js, unarmed punch combat, hotkeys, and #controlsTemplate
  assert.match(htmlSrc, /from\s+['"]\.\/src\/world\/kaito_actions\.js['"]/, 'HTML must import ./src/world/kaito_actions.js');
  assert.match(htmlSrc, /createKaitoActionUI\s*\(/, 'HTML must instantiate createKaitoActionUI(...)');
  assert.match(htmlSrc, /P\.unarmedAtk/, 'HTML must wire P.unarmedAtk unarmed punch combat');
  assert.match(htmlSrc, /emitPunchFX/, 'HTML must trigger kaitoActions.emitPunchFX on unarmed hits');
  assert.match(htmlSrc, /KeyB/, 'HTML must bind KeyB for action drawer toggle');
  assert.match(htmlSrc, /AltLeft/, 'HTML must bind AltLeft for walk/run toggle');
  assert.match(htmlSrc, /KeyX/, 'HTML must bind KeyX for sit posture');
  assert.match(htmlSrc, /ControlLeft/, 'HTML must bind ControlLeft for crawl posture');
  assert.match(htmlSrc, /KeyL/, 'HTML must bind KeyL for lie posture');
  assert.match(htmlSrc, /id="controlsTemplate"/, 'HTML must define #controlsTemplate');

  const ctrlIdx = htmlSrc.indexOf('id="controlsTemplate"');
  const ctrlEnd = htmlSrc.indexOf('</template>', ctrlIdx);
  assert.ok(ctrlIdx > 0 && ctrlEnd > ctrlIdx, '#controlsTemplate block must be well-formed');
  const ctrlHtml = htmlSrc.slice(ctrlIdx, ctrlEnd);
  assert.match(ctrlHtml, /Actions|Dance|Sleep/i, '#controlsTemplate must document Kaito action menu');
  assert.match(ctrlHtml, /Walk|Alt/i, '#controlsTemplate must document Walk/Run toggle');
  assert.match(ctrlHtml, /Punch/i, '#controlsTemplate must document Unarmed Punch');

  // Verify cinema-mode hiding selectors & test-watch.mjs registration
  assert.match(htmlSrc, /#actionToggleBtn/, 'HTML must reference #actionToggleBtn for cinema mode hiding');
  assert.match(htmlSrc, /#actionDrawer/, 'HTML must reference #actionDrawer for cinema mode hiding');
  assert.match(watchSrc, /\/src\/world\/kaito_actions\.js/, 'test-watch.mjs must serve /src/world/kaito_actions.js');
  assert.match(watchSrc, /['"]kaito_actions\.js['"]/, 'test-watch.mjs requiredMods must include kaito_actions.js');

  // Verify exported constants
  assert.deepEqual([...KAITO_POSTURES], ['stand', 'sit', 'crawl', 'lie', 'sleep']);
  assert.deepEqual([...KAITO_EMOTES], ['dance', 'wave', 'bow', 'cheer', 'meditate']);
  assert.ok(KAITO_MENU_ACTIONS.length >= 14, `Expected >= 14 menu actions, got ${KAITO_MENU_ACTIONS.length}`);

  console.log(`  PASS: 0 pow( in kaito_actions.js & locomotion.js; HTML wiring (kaito_actions, P.unarmedAtk, KeyB/AltLeft/KeyX/ControlLeft/KeyL, #controlsTemplate) & test-watch.mjs verified.`);
}

/* ============================================================================
 * PART 2: LIFELIKENESS — WALK / RUN / SPRINT / 4-PHASE JUMP (locomotion.js)
 * ==========================================================================*/
console.log('--- PART 2: Walk / Run / Sprint / 4-Phase Jump (locomotion.js) ---');
{
  const h = createHarness({ vrmVersion: '0' });
  h.stepFrame(1 / 60);
  h.assertAllFinite('initial_idle');

  // 2A. Walk Mode (toggleWalkMode(true))
  assert.equal(h.loco.toggleWalkMode(true), true, 'toggleWalkMode(true) should return true');
  assert.equal(h.loco.isWalkMode(), true, 'isWalkMode() should be true');
  h.keys.KeyW = true;

  let minRFoot = Infinity, maxRFoot = -Infinity;
  let minLFoot = Infinity, maxLFoot = -Infinity;
  let minHipRz = Infinity, maxHipRz = -Infinity;
  for (let i = 0; i < 120; i++) {
    // Alternate VRM 0.x and 1.0 mid-run to verify both conventions
    if (i === 60) h.setVRM('1');
    h.stepFrame(1 / 60);
    h.assertAllFinite(`walk_frame_${i}`);
    if (i >= 45) {
      minRFoot = Math.min(minRFoot, h.AP.rFoot);
      maxRFoot = Math.max(maxRFoot, h.AP.rFoot);
      minLFoot = Math.min(minLFoot, h.AP.lFoot);
      maxLFoot = Math.max(maxLFoot, h.AP.lFoot);
      minHipRz = Math.min(minHipRz, h.AP.hipRz);
      maxHipRz = Math.max(maxHipRz, h.AP.hipRz);
    }
  }
  const walkSpeed = h.P.speed;
  const walkW = h.loco.getWeights();
  const rFootSpan = maxRFoot - minRFoot;
  const lFootSpan = maxLFoot - minLFoot;
  const hipRzSpan = maxHipRz - minHipRz;
  assert.ok(walkSpeed >= 2.1 && walkSpeed <= 2.9, `Walk speed must be 2.1..2.9 m/s (~2.55), got ${walkSpeed.toFixed(3)}`);
  assert.ok(walkW.wWalk > 0.7, `Walk weight wWalk must be > 0.7, got ${walkW.wWalk.toFixed(3)}`);
  assert.ok(walkW.wRun < 0.15, `Walk wRun must be < 0.15, got ${walkW.wRun.toFixed(3)}`);
  assert.ok(rFootSpan > 0.18 && lFootSpan > 0.18, `Heel-to-toe ankle roll span must be > 0.18 rad, got R=${rFootSpan.toFixed(3)} L=${lFootSpan.toFixed(3)}`);
  assert.ok(hipRzSpan > 0.03, `Pelvic list hipRz must be active (>0.03 rad span), got ${hipRzSpan.toFixed(3)}`);
  h.setVRM('0');

  // 2B. Run Mode (toggleWalkMode(false))
  assert.equal(h.loco.toggleWalkMode(false), false, 'toggleWalkMode(false) should return false');
  assert.equal(h.loco.isWalkMode(), false, 'isWalkMode() should be false');
  let minRunSpRx = Infinity;
  let minRunKnee = Infinity;
  let minRElY = Infinity, maxRElY = -Infinity;
  let minLElY = Infinity, maxLElY = -Infinity;
  for (let i = 0; i < 120; i++) {
    h.stepFrame(1 / 60);
    h.assertAllFinite(`run_frame_${i}`);
    if (i >= 45) {
      minRunSpRx = Math.min(minRunSpRx, h.AP.spRx);
      minRunKnee = Math.min(minRunKnee, h.AP.rKnee, h.AP.lKnee);
      minRElY = Math.min(minRElY, h.AP.rElY);
      maxRElY = Math.max(maxRElY, h.AP.rElY);
      minLElY = Math.min(minLElY, h.AP.lElY);
      maxLElY = Math.max(maxLElY, h.AP.lElY);
    }
  }
  const runSpeed = h.P.speed;
  const runW = h.loco.getWeights();
  assert.ok(runSpeed >= 6.5 && runSpeed <= 8.5, `Run speed must be 6.5..8.5 m/s (~7.6), got ${runSpeed.toFixed(3)}`);
  assert.ok(runW.wRun > 0.7, `Run weight wRun must be > 0.7, got ${runW.wRun.toFixed(3)}`);
  assert.ok(minRunSpRx < -0.08, `Run forward lean spRx must be < -0.08 rad, got ${minRunSpRx.toFixed(3)}`);
  assert.ok(minRunKnee < -0.65, `Run knee drive must bend strongly (< -0.65 rad), got ${minRunKnee.toFixed(3)}`);
  assert.ok(maxRElY > 0.9 && minLElY < -0.9, `Run pumping elbows must bend strongly (rElY>${maxRElY.toFixed(2)}, lElY<${minLElY.toFixed(2)})`);

  // 2C. Sprint Mode (holding ShiftLeft while moving forward)
  h.keys.ShiftLeft = true;
  // Wait for dash to finish (Shift tap initiates dash, holding continues into sprint)
  for (let i = 0; i < 110; i++) {
    h.stepFrame(1 / 60);
    h.assertAllFinite(`sprint_frame_${i}`);
  }
  const sprintSpeed = h.P.speed;
  const sprintW = h.loco.getWeights();
  assert.ok(sprintSpeed > 9.2 && sprintSpeed <= 11.6, `Sprint speed must be 9.2..11.6 m/s (~10.8), got ${sprintSpeed.toFixed(3)}`);
  assert.ok(sprintW.wSprint > 0.65, `Sprint wSprint must be > 0.65, got ${sprintW.wSprint.toFixed(3)}`);
  h.clearKeys();

  // Settle back to grounded idle
  for (let i = 0; i < 60; i++) h.stepFrame(1 / 60);

  // 2D. 4-Phase Jump (triggerJump())
  h.loco.triggerJump();
  h.stepFrame(1 / 60);
  const takeoffVy = h.P.vy;
  assert.ok(takeoffVy > 6.0, `Jump takeoff vy must be > 6, got ${takeoffVy.toFixed(3)}`);

  let maxWAir = 0;
  let minVy = 0;
  let reachedAir = false;
  let touchedDown = false;
  let maxWLandAfterTouchdown = 0;
  for (let i = 0; i < 150; i++) {
    h.stepFrame(1 / 60);
    h.assertAllFinite(`jump_frame_${i}`);
    const w = h.loco.getWeights();
    maxWAir = Math.max(maxWAir, w.wAir);
    minVy = Math.min(minVy, h.P.vy);
    if (!h.P.grounded && h.P.pos.y > 0.25) reachedAir = true;
    if (reachedAir && h.P.grounded) {
      touchedDown = true;
      maxWLandAfterTouchdown = Math.max(maxWLandAfterTouchdown, w.wLand);
    }
  }
  assert.ok(reachedAir, 'Jump must reach airborne apex');
  assert.ok(maxWAir > 0.5, `Apex wAir must be > 0.5, got ${maxWAir.toFixed(3)}`);
  assert.ok(minVy < -2.0, `Descent must reach vy < -2.0, got ${minVy.toFixed(3)}`);
  assert.ok(touchedDown, 'Jump must land back on ground');
  assert.ok(maxWLandAfterTouchdown > 0.25, `Landing compression wLand must be > 0.25 after touchdown, got ${maxWLandAfterTouchdown.toFixed(3)}`);

  console.log(
    `  PASS: Walk=${walkSpeed.toFixed(2)}m/s (wWalk=${walkW.wWalk.toFixed(2)}, ankleSpan=${rFootSpan.toFixed(2)}rad, hipRzSpan=${hipRzSpan.toFixed(3)}), ` +
    `Run=${runSpeed.toFixed(2)}m/s (wRun=${runW.wRun.toFixed(2)}, lean=${minRunSpRx.toFixed(2)}), ` +
    `Sprint=${sprintSpeed.toFixed(2)}m/s (wSprint=${sprintW.wSprint.toFixed(2)}), ` +
    `Jump(takeoffVy=${takeoffVy.toFixed(2)}, wAir=${maxWAir.toFixed(2)}, wLand=${maxWLandAfterTouchdown.toFixed(2)})`
  );
  h.kaitoActions.dispose();
}

/* ============================================================================
 * PART 3: ALL 5 POSTURES (stand, sit, crawl, lie, sleep) + AUTO-CANCEL
 * ==========================================================================*/
console.log('--- PART 3: All 5 Postures (stand, sit, crawl, lie, sleep) ---');
{
  const h = createHarness({ vrmVersion: '0' });
  for (let i = 0; i < 15; i++) h.stepFrame(1 / 60);

  // 3A. 'sit'
  assert.equal(h.loco.setPosture('sit'), true);
  for (let i = 0; i < 65; i++) {
    h.stepFrame(1 / 60);
    h.assertAllFinite(`sit_${i}`);
  }
  const sitLookH = h.CAM.look.y - h.P.pos.y;
  const sitHipY = h.AP.hipY;
  assert.equal(h.loco.getPosture(), 'sit');
  assert.ok(h.AP.hipY < -0.68, `sit AP.hipY must be grounded (< -0.68), got ${h.AP.hipY.toFixed(3)}`);
  assert.ok(Math.abs(h.AP.rKnee) > 0.9 && Math.abs(h.AP.lKnee) > 0.9, `sit knees must be bent (>0.9 rad), got R=${h.AP.rKnee.toFixed(3)} L=${h.AP.lKnee.toFixed(3)}`);
  assert.ok(sitLookH < 1.0, `sit camera look height must be < 1.0m, got ${sitLookH.toFixed(3)}`);

  // WASD cancels 'sit' smoothly back to 'stand'
  h.keys.KeyW = true;
  for (let i = 0; i < 20; i++) h.stepFrame(1 / 60);
  assert.equal(h.loco.getPosture(), 'stand', 'WASD must cancel sit back to stand');
  h.clearKeys();
  for (let i = 0; i < 35; i++) h.stepFrame(1 / 60);

  // 3B. 'crawl' + live WASD crawling locomotion (> 1.5m in 1.2s)
  assert.equal(h.loco.setPosture('crawl'), true);
  for (let i = 0; i < 55; i++) {
    h.stepFrame(1 / 60);
    h.assertAllFinite(`crawl_enter_${i}`);
  }
  const crawlHipY = h.AP.hipY;
  const crawlHipRx = h.AP.hipRx;
  assert.equal(h.loco.getPosture(), 'crawl');
  assert.ok(h.AP.hipY < -0.52, `crawl AP.hipY must be < -0.52, got ${h.AP.hipY.toFixed(3)}`);
  assert.ok(Math.abs(h.AP.hipRx) > 1.0, `crawl torso must be horizontal (|hipRx| > 1.0), got ${h.AP.hipRx.toFixed(3)}`);

  const crawlStartPos = h.P.pos.clone();
  const crawlStartPh = h.P.crawlPh;
  let minArmDiff = Infinity, maxArmDiff = -Infinity;
  let minLegDiff = Infinity, maxLegDiff = -Infinity;
  h.keys.KeyW = true;
  // 1.2s at 60 FPS = 72 frames
  for (let i = 0; i < 72; i++) {
    h.stepFrame(1 / 60);
    h.assertAllFinite(`crawl_move_${i}`);
    const armDiff = h.AP.rArmX - h.AP.lArmX;
    const legDiff = h.AP.rLegX - h.AP.lLegX;
    minArmDiff = Math.min(minArmDiff, armDiff);
    maxArmDiff = Math.max(maxArmDiff, armDiff);
    minLegDiff = Math.min(minLegDiff, legDiff);
    maxLegDiff = Math.max(maxLegDiff, legDiff);
  }
  h.clearKeys();
  const crawlDist = h.P.pos.distanceTo(crawlStartPos);
  const crawlPhDelta = h.P.crawlPh - crawlStartPh;
  assert.equal(h.loco.getPosture(), 'crawl', 'Holding KeyW must KEEP crawl active while crawling');
  assert.ok(crawlDist > 1.5, `Crawling with KeyW must move Kaito > 1.5m in 1.2s, moved ${crawlDist.toFixed(3)}m`);
  assert.ok(crawlPhDelta > 2.0, `P.crawlPh must advance continuously during crawl, delta=${crawlPhDelta.toFixed(3)}`);
  assert.ok(minArmDiff < -0.15 && maxArmDiff > 0.15, `Crawl arms must oscillate contralaterally, range=[${minArmDiff.toFixed(2)}, ${maxArmDiff.toFixed(2)}]`);
  assert.ok(minLegDiff < -0.15 && maxLegDiff > 0.15, `Crawl legs must oscillate contralaterally, range=[${minLegDiff.toFixed(2)}, ${maxLegDiff.toFixed(2)}]`);

  // Space cancels 'crawl' back to 'stand' (without launching into an unintended jump!)
  h.keys.Space = true;
  for (let i = 0; i < 10; i++) h.stepFrame(1 / 60);
  assert.equal(h.loco.getPosture(), 'stand', 'Space must cancel crawl back to stand');
  assert.equal(h.P.grounded, true, 'Canceling crawl with Space must stay grounded cleanly');
  h.clearKeys();
  for (let i = 0; i < 30; i++) h.stepFrame(1 / 60);

  // 3C. 'lie'
  assert.equal(h.loco.setPosture('lie'), true);
  for (let i = 0; i < 65; i++) {
    h.stepFrame(1 / 60);
    h.assertAllFinite(`lie_${i}`);
  }
  const lieHipY = h.AP.hipY;
  const lieHipRx = h.AP.hipRx;
  assert.equal(h.loco.getPosture(), 'lie');
  assert.ok(h.AP.hipY < -0.70, `lie AP.hipY must be < -0.70, got ${h.AP.hipY.toFixed(3)}`);
  assert.ok(Math.abs(h.AP.hipRx) > 1.1, `lie supine pitch |AP.hipRx| must be > 1.1, got ${h.AP.hipRx.toFixed(3)}`);

  // WASD cancels 'lie'
  h.keys.KeyW = true;
  for (let i = 0; i < 20; i++) h.stepFrame(1 / 60);
  assert.equal(h.loco.getPosture(), 'stand', 'WASD must cancel lie back to stand');
  h.clearKeys();
  for (let i = 0; i < 30; i++) h.stepFrame(1 / 60);

  // 3D. 'sleep' (VRM blink >= 0.85 + Zzz FX sprites active)
  assert.equal(h.loco.setPosture('sleep'), true);
  for (let i = 0; i < 75; i++) {
    h.stepFrame(1 / 60);
    h.assertAllFinite(`sleep_${i}`);
  }
  const sleepHipY = h.AP.hipY;
  const sleepBlink = h.activeVRM.vrm.expressionManager.values.blink;
  const fxGroup = h.scene.getObjectByName('kaitoActionFX');
  assert.ok(fxGroup, 'kaitoActionFX group must be present in scene');
  let visibleZzz = 0;
  fxGroup.traverse((obj) => {
    if (obj.isSprite && obj.visible && obj.material && obj.material.opacity > 0.05) {
      visibleZzz++;
    }
  });
  assert.equal(h.loco.getPosture(), 'sleep');
  assert.ok(h.AP.hipY < -0.70, `sleep AP.hipY must be < -0.70, got ${h.AP.hipY.toFixed(3)}`);
  assert.ok(h.AP.rArmX < 0.45 && h.AP.lArmX < 0.45, `sleep arms must rest naturally (not point skyward, rArmX/lArmX < 0.45), got R=${h.AP.rArmX.toFixed(2)} L=${h.AP.lArmX.toFixed(2)}`);
  assert.ok(sleepBlink >= 0.85, `sleep VRM blink must be >= 0.85 (eyes closed!), got ${sleepBlink.toFixed(3)}`);
  assert.ok(visibleZzz >= 2, `sleep must activate Zzz sprites (>=2 visible), got ${visibleZzz}`);

  // WASD cancels 'sleep' back to 'stand'
  h.keys.KeyD = true;
  for (let i = 0; i < 20; i++) h.stepFrame(1 / 60);
  assert.equal(h.loco.getPosture(), 'stand', 'WASD must cancel sleep back to stand');
  h.clearKeys();

  console.log(
    `  PASS: sit(hipY=${sitHipY.toFixed(2)}, lookH=${sitLookH.toFixed(2)}m), ` +
    `crawl(hipY=${crawlHipY.toFixed(2)}, hipRx=${crawlHipRx.toFixed(2)}, dist=${crawlDist.toFixed(2)}m in 1.2s, crawlPh+=${crawlPhDelta.toFixed(2)}, Space->stand), ` +
    `lie(hipY=${lieHipY.toFixed(2)}, hipRx=${lieHipRx.toFixed(2)}), ` +
    `sleep(hipY=${sleepHipY.toFixed(2)}, blink=${sleepBlink.toFixed(2)}, ZzzSprites=${visibleZzz}, WASD->stand)`
  );
  h.kaitoActions.dispose();
}

// Check world-space furniture contact on both rigs, including reversing
// the transition, pausing halfway and leaving the solid via a movement key.
for (const fps of [30, 60, 120]) {
  const h = createHarness({ vrmVersion: fps === 60 ? '1' : '0' });
  const frames = n => { for (let i = 0; i < Math.round(n * fps); i++) h.stepFrame(1 / fps); };
  frames(0.3);
  const origin = h.P.pos.clone();
  for (const bed of [false, true]) {
    const target = { kind: bed ? 'bed' : 'seat', x: 0.88, z: -0.42, y: bed ? 0.64 : 0.53, yaw: Math.PI / 2 };
    const posture = bed ? 'sleep' : 'sit';
    assert.ok(h.loco.setPosture(posture, target));
    frames(0.39);
    const beforePause = h.hero.root.position.clone();
    assert.ok(beforePause.distanceTo(origin) > 0.02 && beforePause.distanceTo(target) > 0.15);
    h.loco.animateHero(0, h.clock);
    h.loco.syncVRM(0, h.clock);
    assert.ok(h.hero.root.position.distanceTo(beforePause) < 0.001);
    if (bed) assert.ok(h.AP.hipRx < 0.6, 'Kaito sits before reclining');
    frames(1.6);
    assert.ok(h.loco.isUsingFurniture());
    assert.equal(h.hero.sword.visible, false);
    assert.equal(h.hero.scabbard.visible, false);
    assert.ok(h.hero.root.position.distanceTo(target) < 0.001);
    assert.ok(h.P.pos.distanceTo(origin) < 0.01, 'collision capsule stays outside furniture');
    assert.ok(Math.abs(h.hero.root.rotation.y - target.yaw) < 0.02);
    assert.ok(bed ? h.AP.hipRx > 1.45 : Math.abs(h.AP.rKnee + 1.53) < 0.08);
    h.keys.KeyW = true;
    h.stepFrame(1 / fps);
    h.clearKeys();
    frames(0.9);
    assert.equal(h.loco.getPosture(), 'stand');
    assert.ok(h.hero.root.position.distanceTo(h.P.pos) < 0.02);
    assert.ok(!h.loco.isUsingFurniture());
    assert.equal(h.hero.sword.visible, true);
    assert.equal(h.hero.scabbard.visible, true);
  }
  h.kaitoActions.dispose();
  console.log('  PASS: bed and seat contact, pause and dismount at ' + fps + ' FPS');
}

/* ============================================================================
 * PART 4: ALL 5 EMOTES (dance, wave, bow, cheer, meditate)
 * ==========================================================================*/
console.log('--- PART 4: All 5 Emotes (dance, wave, bow, cheer, meditate) ---');
{
  const h = createHarness({ vrmVersion: '0' });
  for (let i = 0; i < 20; i++) h.stepFrame(1 / 60);

  const snapshots = {};
  const peakJoy = {};
  const peakBlink = {};

  for (const emote of KAITO_EMOTES) {
    assert.equal(h.loco.setEmote(emote), true, `setEmote('${emote}') must succeed`);
    let maxJoy = 0;
    let maxBlink = 0;
    // Step ~1.0s to capture peak mid-emote articulation & expressions
    for (let i = 0; i < 60; i++) {
      h.stepFrame(1 / 60);
      h.assertAllFinite(`emote_${emote}_${i}`);
      const em = h.activeVRM.vrm.expressionManager.values;
      maxJoy = Math.max(maxJoy, em.happy || 0, em.joy || 0);
      maxBlink = Math.max(maxBlink, em.blink || 0);
    }
    snapshots[emote] = Object.assign({}, h.AP);
    peakJoy[emote] = maxJoy;
    peakBlink[emote] = maxBlink;

    if (emote === 'wave' || emote === 'bow' || emote === 'cheer') {
      // One-shot emotes must auto-finish cleanly after ~2.5s total
      for (let i = 0; i < 100; i++) {
        h.stepFrame(1 / 60);
        h.assertAllFinite(`emote_${emote}_end_${i}`);
      }
      assert.equal(h.loco.getEmote(), null, `One-shot emote '${emote}' must auto-finish back to null after ~2.5s`);
    } else {
      // Continuous emotes ('dance', 'meditate') must stay active until canceled, then cancel cleanly on WASD
      assert.equal(h.loco.getEmote(), emote, `Continuous emote '${emote}' must remain active`);
      if (emote === 'meditate') {
        // Confirm meditate Aether aura FX is active in scene
        const fxGroup = h.scene.getObjectByName('kaitoActionFX');
        let visibleAura = 0;
        fxGroup.traverse((obj) => {
          if ((obj.isSprite || obj.isMesh) && obj.visible && obj.material && obj.material.opacity > 0.05) {
            visibleAura++;
          }
        });
        assert.ok(visibleAura >= 5, `meditate must activate cyan Aether aura FX (>=5 visible), got ${visibleAura}`);
      }
      h.keys.KeyW = true;
      for (let i = 0; i < 20; i++) h.stepFrame(1 / 60);
      assert.equal(h.loco.getEmote(), null, `WASD must cancel continuous emote '${emote}'`);
      h.clearKeys();
    }

    // Settle back to neutral before next emote
    for (let i = 0; i < 25; i++) h.stepFrame(1 / 60);
  }

  // Verify expression targets
  for (const joyEmote of ['dance', 'wave', 'cheer']) {
    assert.ok(peakJoy[joyEmote] > 0.5, `VRM joy on '${joyEmote}' must be > 0.5, got ${peakJoy[joyEmote].toFixed(3)}`);
  }
  assert.ok(peakBlink.meditate > 0.6, `VRM blink on 'meditate' must be > 0.6, got ${peakBlink.meditate.toFixed(3)}`);

  // Verify every pair of emotes produces distinct poses
  let minPairDist = Infinity;
  for (let i = 0; i < KAITO_EMOTES.length; i++) {
    for (let j = i + 1; j < KAITO_EMOTES.length; j++) {
      const d = poseDistance(snapshots[KAITO_EMOTES[i]], snapshots[KAITO_EMOTES[j]]);
      minPairDist = Math.min(minPairDist, d);
      assert.ok(d > 0.8, `Emotes '${KAITO_EMOTES[i]}' & '${KAITO_EMOTES[j]}' must be distinct (L2=${d.toFixed(2)})`);
    }
  }

  console.log(
    `  PASS: All 5 emotes distinct (minPairL2=${minPairDist.toFixed(2)}), ` +
    `joy(dance=${peakJoy.dance.toFixed(2)}, wave=${peakJoy.wave.toFixed(2)}, cheer=${peakJoy.cheer.toFixed(2)}), ` +
    `meditateBlink=${peakBlink.meditate.toFixed(2)}, one-shots auto-finished & WASD canceled dance/meditate.`
  );
  h.kaitoActions.dispose();
}

/* ============================================================================
 * PART 5: 4-HIT UNARMED MARTIAL PUNCH COMBO (!P.swordDrawn)
 * ==========================================================================*/
console.log('--- PART 5: 4-Hit Unarmed Martial Punch Combo (!P.swordDrawn) ---');
{
  const h = createHarness({ vrmVersion: '0' });
  h.loco.sheathSword(true);
  for (let i = 0; i < 15; i++) h.stepFrame(1 / 60);
  assert.equal(h.P.swordDrawn, false, 'Sword must start sheathed');

  const hitPeaks = [];
  const hitSnapshots = [];
  const rawPunchOut = {};

  for (let combo = 0; combo < 4; combo++) {
    // Also verify pure solver outputs exact fistL === 1 && fistR === 1
    assert.equal(sampleUnarmedPunchPose(combo, 0.35, rawPunchOut), true);
    assert.equal(rawPunchOut._fistL, 1, `Hit ${combo} raw _fistL must be 1`);
    assert.equal(rawPunchOut._fistR, 1, `Hit ${combo} raw _fistR must be 1`);

    // Simulate unarmed combat state just like anime_open_world_rpg.html
    h.P.combo = combo;
    h.P.unarmedAtk = true;
    h.P.atkDur = 0.34;
    h.P.atk = 0.30;

    // Emit punch shockwave FX & verify exact 7-numeric-arg burst(x, y, z, n, hex, spd, up) contract
    const burstBefore = h.bursts.length;
    h.kaitoActions.emitPunchFX(h.P.pos, h.P.face, combo, combo === 3);
    assert.equal(h.bursts.length, burstBefore + 1, `emitPunchFX(combo=${combo}) must invoke burst once`);
    const bArgs = h.bursts[h.bursts.length - 1];
    assert.equal(bArgs.length, 7, `emitPunchFX burst call must pass 7 numeric args (x,y,z,n,hex,spd,up), got ${bArgs.length}`);
    for (let bi = 0; bi < 7; bi++) {
      assert.ok(
        typeof bArgs[bi] === 'number' && Number.isFinite(bArgs[bi]),
        `emitPunchFX burst arg[${bi}] must be a finite number (combo=${combo}), got ${typeof bArgs[bi]} (${bArgs[bi]})`
      );
    }

    let maxLArmX = -Infinity;
    let maxRArmX = -Infinity;
    let peakSnap = null;
    let vrm0RightIndexCurl = 0;
    let vrm0LeftIndexCurl = 0;
    let vrm1RightIndexCurl = 0;
    let vrm1LeftIndexCurl = 0;

    // Step through punch strike window (checking both VRM 0.x and VRM 1.0 finger fists!)
    for (let f = 0; f < 18; f++) {
      h.P.atk = Math.max(0, h.P.atk - 1 / 60);
      h.setVRM(f % 2 === 0 ? '0' : '1');
      h.stepFrame(1 / 60);
      h.assertAllFinite(`punch_${combo}_f${f}`);

      // Sword MUST NEVER auto-draw during unarmed punches!
      assert.equal(h.P.swordDrawn, false, `P.swordDrawn must stay FALSE during unarmed punch combo ${combo} frame ${f}`);
      assert.equal(h.loco.getSwordState().drawn, false, `getSwordState().drawn must stay FALSE during unarmed punch combo ${combo}`);

      if (h.AP.lArmX > maxLArmX) maxLArmX = h.AP.lArmX;
      if (h.AP.rArmX > maxRArmX) maxRArmX = h.AP.rArmX;

      if (f === 6) {
        peakSnap = Object.assign({}, h.AP);
        // Check VRM 0.x fist curl (poseVRMFingers sets rightIndexProximal.z = -1.08*sgn, leftIndexProximal.z = +1.08*sgn at fist=1.0)
        vrm0RightIndexCurl = Math.abs(h.vrm0.hb.rightIndexProximal.rotation.z);
        vrm0LeftIndexCurl = Math.abs(h.vrm0.hb.leftIndexProximal.rotation.z);
      }
      if (f === 7) {
        vrm1RightIndexCurl = Math.abs(h.vrm1.hb.rightIndexProximal.rotation.z);
        vrm1LeftIndexCurl = Math.abs(h.vrm1.hb.leftIndexProximal.rotation.z);
      }

      if (f === 2) {
        // Confirm punch FX shockwave slot is active & visible in scene with 0 NaN
        const fxGroup = h.scene.getObjectByName('kaitoActionFX');
        let activePunchRings = 0;
        fxGroup.traverse((obj) => {
          if (obj.isMesh && obj.parent && obj.parent.visible && obj.material && obj.material.opacity > 0.1) {
            activePunchRings++;
          }
        });
        assert.ok(activePunchRings >= 2, `emitPunchFX(combo=${combo}) must spawn visible shockwave ring + core`);
      }
    }

    assert.ok(vrm0RightIndexCurl > 1.0 && vrm0LeftIndexCurl > 1.0, `VRM 0.x must clench boxer fists (got R=${vrm0RightIndexCurl.toFixed(2)}, L=${vrm0LeftIndexCurl.toFixed(2)})`);
    assert.ok(vrm1RightIndexCurl > 1.0 && vrm1LeftIndexCurl > 1.0, `VRM 1.0 must clench boxer fists (got R=${vrm1RightIndexCurl.toFixed(2)}, L=${vrm1LeftIndexCurl.toFixed(2)})`);

    hitPeaks.push({ combo, maxLArmX, maxRArmX });
    hitSnapshots.push(peakSnap);

    // Clear atk & let arm settle briefly before next hit
    h.P.atk = 0;
    h.P.unarmedAtk = false;
    for (let r = 0; r < 14; r++) h.stepFrame(1 / 60);
  }

  // Confirm arm extension roles: hits 0 (Left Jab) & 2 (Left Uppercut) drive lArmX; hits 1 (Right Cross) & 3 (Right Haymaker) drive rArmX
  assert.ok(hitPeaks[0].maxLArmX > 1.0 && hitPeaks[0].maxLArmX > hitPeaks[0].maxRArmX, `Hit 0 (Left Jab) must extend lArmX strongly: ${JSON.stringify(hitPeaks[0])}`);
  assert.ok(hitPeaks[1].maxRArmX > 1.0 && hitPeaks[1].maxRArmX > hitPeaks[1].maxLArmX, `Hit 1 (Right Cross) must extend rArmX strongly: ${JSON.stringify(hitPeaks[1])}`);
  assert.ok(hitPeaks[2].maxLArmX > 1.0 && hitPeaks[2].maxLArmX > hitPeaks[2].maxRArmX, `Hit 2 (Left Uppercut) must extend lArmX strongly: ${JSON.stringify(hitPeaks[2])}`);
  assert.ok(hitPeaks[3].maxRArmX > 1.0 && hitPeaks[3].maxRArmX > hitPeaks[3].maxLArmX, `Hit 3 (Right Haymaker) must extend rArmX strongly: ${JSON.stringify(hitPeaks[3])}`);

  // Confirm all 4 hits are pairwise distinct
  let minPunchPair = Infinity;
  for (let i = 0; i < 4; i++) {
    for (let j = i + 1; j < 4; j++) {
      const d = poseDistance(hitSnapshots[i], hitSnapshots[j]);
      minPunchPair = Math.min(minPunchPair, d);
      assert.ok(d > 0.7, `Unarmed punch hits ${i} and ${j} must be distinct (L2=${d.toFixed(2)})`);
    }
  }

  console.log(
    `  PASS: 4-hit unarmed combo (swordDrawn stayed false; ` +
    `H0 L=${hitPeaks[0].maxLArmX.toFixed(2)}, H1 R=${hitPeaks[1].maxRArmX.toFixed(2)}, ` +
    `H2 L=${hitPeaks[2].maxLArmX.toFixed(2)}, H3 R=${hitPeaks[3].maxRArmX.toFixed(2)}; ` +
    `minPairL2=${minPunchPair.toFixed(2)}; VRM0/1 boxer fists & punch FX verified)`
  );
  h.kaitoActions.dispose();
}

/* ============================================================================
 * PART 6: 30 / 60 / 120 FPS STABILITY & CLEAN dispose()
 * ==========================================================================*/
console.log('--- PART 6: 30 / 60 / 120 FPS Stability & Clean dispose() ---');
{
  const rates = [30, 60, 120];
  let totalFramesChecked = 0;

  for (const fps of rates) {
    const dt = 1 / fps;
    const h = createHarness({ vrmVersion: fps === 60 ? '1' : '0' });
    const framesFor = (sec) => Math.max(4, Math.round(sec * fps));

    // Walk -> Run -> Sprint -> Jump
    h.loco.toggleWalkMode(true);
    h.keys.KeyW = true;
    for (let i = 0; i < framesFor(0.45); i++) { h.stepFrame(dt); h.assertAllFinite(`fps${fps}_walk`); totalFramesChecked++; }
    h.loco.toggleWalkMode(false);
    for (let i = 0; i < framesFor(0.45); i++) { h.stepFrame(dt); h.assertAllFinite(`fps${fps}_run`); totalFramesChecked++; }
    h.keys.ShiftLeft = true;
    for (let i = 0; i < framesFor(0.45); i++) { h.stepFrame(dt); h.assertAllFinite(`fps${fps}_sprint`); totalFramesChecked++; }
    h.clearKeys();
    h.loco.triggerJump();
    for (let i = 0; i < framesFor(1.1); i++) { h.stepFrame(dt); h.assertAllFinite(`fps${fps}_jump`); totalFramesChecked++; }

    // All 5 postures (including moving crawl)
    for (const p of KAITO_POSTURES) {
      h.loco.setPosture(p);
      if (p === 'crawl') h.keys.KeyW = true;
      for (let i = 0; i < framesFor(0.35); i++) { h.stepFrame(dt); h.assertAllFinite(`fps${fps}_posture_${p}`); totalFramesChecked++; }
      h.clearKeys();
    }
    h.loco.setPosture('stand');

    // All 5 emotes
    for (const em of KAITO_EMOTES) {
      h.loco.setEmote(em);
      for (let i = 0; i < framesFor(0.35); i++) { h.stepFrame(dt); h.assertAllFinite(`fps${fps}_emote_${em}`); totalFramesChecked++; }
    }
    h.loco.setEmote(null);

    // All 4 unarmed punches + FX
    h.loco.sheathSword(true);
    for (let c = 0; c < 4; c++) {
      h.P.combo = c;
      h.P.unarmedAtk = true;
      h.P.atk = h.P.atkDur = 0.30;
      h.kaitoActions.emitPunchFX(h.P.pos, h.P.face, c, c === 3);
      for (let i = 0; i < framesFor(0.25); i++) {
        h.P.atk = Math.max(0, h.P.atk - dt);
        h.stepFrame(dt);
        h.assertAllFinite(`fps${fps}_punch_${c}`);
        totalFramesChecked++;
      }
      h.P.atk = 0;
      h.P.unarmedAtk = false;
    }

    // Verify clean dispose() removes EVERY scene object & is idempotent
    assert.ok(h.scene.children.length > 0, 'Scene should have kaitoActionFX before dispose()');
    h.kaitoActions.dispose();
    assert.equal(h.scene.children.length, 0, `kaitoActions.dispose() must leave 0 scene objects at ${fps} FPS, left ${h.scene.children.length}`);
    // Calling update/emitPunchFX/dispose after dispose must be a safe no-op
    h.kaitoActions.emitPunchFX(h.P.pos, 0, 0, false);
    h.kaitoActions.update(dt, h.clock + dt, h.P);
    h.kaitoActions.dispose();
    assert.equal(h.scene.children.length, 0, 'Post-dispose operations must leave 0 scene objects');
  }

  // Also test pure sampleKaitoActionPose edge cases (NaN inputs, unknown mode)
  const safeOut = {};
  assert.equal(sampleKaitoActionPose('stand', 0, 0, 0, safeOut), false);
  assert.equal(sampleKaitoActionPose(null, 0, 0, 0, safeOut), false);
  assert.equal(sampleKaitoActionPose('sit', NaN, NaN, NaN, safeOut), true);
  for (const k of AP_CHANNELS) {
    assert.ok(Number.isFinite(safeOut[k]), `sampleKaitoActionPose must sanitize NaN inputs on AP.${k}`);
  }

  console.log(`  PASS: 30/60/120 FPS stability verified across ${totalFramesChecked} simulated frames (0 NaN/Infinity, 0 post-dispose scene objects).`);
}

// Speed bonuses must be visible even on 144 Hz frames without a physics step.
{
  let reference;
  for (const fps of [30, 60, 120, 144]) {
    const h = createHarness();
    h.keys.KeyW = true;
    const start = h.P.pos.clone();
    const root = h.hero.root.position;
    const prev = root.clone();
    let peakError = 0;
    for (let i = 0; i < fps * 2; i++) {
      h.stepFrame(1 / fps, 1.35);
      if (i >= fps) {
        const renderedSpeed = Math.hypot(root.x - prev.x, root.z - prev.z) * fps;
        peakError = Math.max(peakError, Math.abs(renderedSpeed - h.P.speed));
      }
      prev.copy(root);
    }
    const distance = h.P.pos.distanceTo(start);
    reference ??= distance;
    assert.ok(Math.abs(distance - reference) < 1e-4, 'Boosted distance drifted at ' + fps + ' FPS');
    assert.ok(h.P.speed > 1 && Math.abs(h.P.speed - 1.35 * Math.hypot(h.P.vel.x, h.P.vel.z)) < 1e-4);
    assert.ok(peakError < 0.01, 'Uneven boosted stride at ' + fps + ' FPS, error ' + peakError);
    console.log('  PASS: ' + fps + ' FPS, 2s boosted distance ' + distance.toFixed(4) + 'm, peak steady speed error ' + peakError.toFixed(5) + 'm/s');
    h.kaitoActions.dispose();
  }
}

console.log('\nALL WAVE 30 KAITO ACTIONS & LIFELIKE LOCOMOTION TESTS PASSED!');
