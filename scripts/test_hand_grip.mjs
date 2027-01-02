// node scripts/test_hand_grip.mjs
// Wave 51 Comprehensive Verification Suite — Universal Hand Articulation, Weapon Grip & Holdable Props:
//   1. Static & Shader Hygiene (0 raw exponent calls across character_roster.js, locomotion.js,
//      hand_grip_system.js, kaito_actions.js, photo_mode.js & test_hand_grip.mjs) + HTML/Photo/Server Wiring Locks
//   2. Real GLB Rigify Gojo Shinjuku F2 (162b / 30f): calibrated staggered 30-finger cascade,
//      'grip'/'pinch'/'carry', universal getHandSocket('right'|'left') scale~1.0, orbsVisible===false, 0 NaN
//   3. Real GLB Igris (186b / 30 real Biped fingers): staggered 30-finger cascade, sword lock intact
//      (weaponMesh.parent === Bip001_Prop1_068, culledCount===3, visibleCount===2, keptTris===30684),
//      setWeaponHiddenForProp(true/false), getHandSocket scale~1.0, 0 NaN
//   4. Real GLB Shanks (hb.leftHand === LHand_Palm_037, setWeaponHiddenForProp, handOpen/Close coordination,
//      getHandSocket scale~1.0) + Young Gojo & Son Goku universal sockets & grip/pinch/carry gestures
//   5. VRM 30-Finger Staggered Cascade + 24-Finger Null-Safety (Sora/Fenrir) + Frame-6 Unarmed Punch
//      (|indexProximal.z| > 1.0 on VRM 0.x & 1.0) + Procedural Kaito 3-Axis Wrist & Layer 4.95 P.holdPose
//   6. createHandGripSystem Full Lifecycle: all 10 props (1H + 2H), pendulum physics, smooth reach/settle/drop,
//      useHeldProp + onHeal, 6 gestures, combatBusy yield/restore, 0 DC idle, 0 NaN, clean dispose() -> 0 children

import assert from 'node:assert/strict';
import fs from 'node:fs';
import { readFile } from 'node:fs/promises';
import { registerHooks } from 'node:module';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const SCRIPT_DIR = path.dirname(fileURLToPath(import.meta.url));
const ROOT_DIR = path.resolve(SCRIPT_DIR, '..');

// Minimal browser shims so vendored Three.js r170 GLTFLoader parses real disk GLB files in Node
if (typeof globalThis.self === 'undefined') globalThis.self = globalThis;
if (typeof globalThis.createImageBitmap === 'undefined') {
  globalThis.createImageBitmap = async (blob) => ({
    width: 2,
    height: 2,
    close() {},
    _byteLength: blob?.size ?? 0,
  });
}

const threeUrl = new URL('../src/vendor/three/build/three.module.min.js', import.meta.url);
const hooks = registerHooks({
  resolve(specifier, ctx, next) {
    return specifier === 'three' ? { url: threeUrl.href, shortCircuit: true } : next(specifier, ctx);
  },
});

const THREE = await import(threeUrl);
const { GLTFLoader } = await import('../src/vendor/three/examples/jsm/loaders/GLTFLoader.js');
const {
  CHARACTER_ROSTER,
  loadAvatarModel,
} = await import('../src/world/character_roster.js');
const { createLocomotionController } = await import('../src/world/locomotion.js');
const {
  HOLDABLE_PROPS,
  HAND_GESTURE_PRESETS,
  createHandGripSystem,
} = await import('../src/world/hand_grip_system.js');
const {
  KAITO_POSTURES,
  KAITO_EMOTES,
  KAITO_MENU_ACTIONS,
} = await import('../src/world/kaito_actions.js');
hooks.deregister();

class RealDiskGLTFLoader {
  constructor() {
    this._inner = new GLTFLoader();
  }
  register(cb) {
    this._inner.register(cb);
    return this;
  }
  loadAsync(url) {
    const rel = decodeURIComponent(String(url || '').replace(/^\.\//, ''));
    const diskPath = path.resolve(ROOT_DIR, rel);
    const buf = fs.readFileSync(diskPath);
    const ab = buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength);
    return new Promise((resolve, reject) => {
      this._inner.parse(ab, '', resolve, reject);
    });
  }
}

// Build exponent-call regex dynamically so this test file itself also stays 100% clean
const FORBIDDEN_EXP_RE = new RegExp('\\b(?:Math\\s*\\.\\s*)?po' + 'w\\s*\\(', 'g');

function findForbiddenExponentCalls(source) {
  const hits = [];
  const stripped = source
    .replace(/\/\*[\s\S]*?\*\//g, (m) => m.replace(/[^\n]/g, ' '))
    .replace(/\/\/[^\n]*/g, (m) => ' '.repeat(m.length));
  FORBIDDEN_EXP_RE.lastIndex = 0;
  let m;
  while ((m = FORBIDDEN_EXP_RE.exec(stripped)) !== null) {
    const lineNo = stripped.slice(0, m.index).split('\n').length;
    const snippet = source.slice(Math.max(0, m.index - 18), m.index + 38).replace(/\s+/g, ' ');
    hits.push({ lineNo, snippet });
  }
  return hits;
}

function assertObjectTreeFinite(root, label) {
  root.updateMatrixWorld(true);
  root.traverse((obj) => {
    for (let i = 0; i < 16; i++) {
      assert.ok(
        Number.isFinite(obj.matrixWorld.elements[i]),
        `Non-finite matrixWorld[${i}] on "${obj.name || obj.type}" (${label})`
      );
    }
    if (obj.quaternion) {
      assert.ok(
        Number.isFinite(obj.quaternion.x) && Number.isFinite(obj.quaternion.y) &&
        Number.isFinite(obj.quaternion.z) && Number.isFinite(obj.quaternion.w),
        `Non-finite quaternion on "${obj.name || obj.type}" (${label})`
      );
    }
  });
}

function verifyUniversalSockets(handle, label) {
  assert.equal(typeof handle.getHandSocket, 'function', `${label}: must expose getHandSocket(side)`);
  assert.equal(typeof handle.setWeaponHiddenForProp, 'function', `${label}: must expose setWeaponHiddenForProp(hidden)`);
  assert.ok(handle.handAnchorR, `${label}: must expose handAnchorR`);
  assert.ok(handle.handAnchorL, `${label}: must expose handAnchorL`);
  assert.equal(handle.getHandSocket('right'), handle.handAnchorR, `${label}: getHandSocket('right') must return handAnchorR`);
  assert.equal(handle.getHandSocket('left'), handle.handAnchorL, `${label}: getHandSocket('left') must return handAnchorL`);

  handle.root.updateMatrixWorld(true);
  const wScaleR = new THREE.Vector3();
  const wScaleL = new THREE.Vector3();
  const wPosR = new THREE.Vector3();
  const wPosL = new THREE.Vector3();
  handle.handAnchorR.getWorldScale(wScaleR);
  handle.handAnchorL.getWorldScale(wScaleL);
  handle.handAnchorR.getWorldPosition(wPosR);
  handle.handAnchorL.getWorldPosition(wPosL);

  for (const [side, sc, pos] of [['right', wScaleR, wPosR], ['left', wScaleL, wPosL]]) {
    assert.ok(
      Number.isFinite(sc.x) && Number.isFinite(sc.y) && Number.isFinite(sc.z) &&
      Math.abs(sc.x - 1.0) < 0.03 && Math.abs(sc.y - 1.0) < 0.03 && Math.abs(sc.z - 1.0) < 0.03,
      `${label} (${side}): handAnchor world scale must be ~1.0m, got (${sc.x.toFixed(3)}, ${sc.y.toFixed(3)}, ${sc.z.toFixed(3)})`
    );
    assert.ok(
      Number.isFinite(pos.x) && Number.isFinite(pos.y) && Number.isFinite(pos.z) && pos.y > 0.2 && pos.y < 2.2,
      `${label} (${side}): handAnchor world position out of range (${pos.x.toFixed(3)}, ${pos.y.toFixed(3)}, ${pos.z.toFixed(3)})`
    );
  }
  return { scaleR: wScaleR.x, scaleL: wScaleL.x, distLR: wPosR.distanceTo(wPosL) };
}

function verifyStaggered30Fingers(handle, label) {
  const dt = 1 / 60;
  let simT = 0;

  const stepSign = (signL, signR, frames, onFrame) => {
    for (let f = 1; f <= frames; f++) {
      simT += dt;
      handle.updateGLB(dt, simT, {
        speed: 0, runPh: 0, grounded: true, vy: 0, face: 0, posture: 'stand', postureW: 0,
        handSignL: signL, handSignR: signR,
      }, null);
      assertObjectTreeFinite(handle.root, `${label}:${signL}/${signR}#${f}`);
      if (onFrame) onFrame(f, handle.getPoseDebug());
    }
  };

  // 1) Settle in 'open'
  stepSign('open', 'open', 55);
  const openDbg = handle.getPoseDebug();
  assert.equal(openDbg.handGestureL, 'open', `${label}: expected handGestureL='open', got ${openDbg.handGestureL}`);
  assert.equal(openDbg.handGestureR, 'open', `${label}: expected handGestureR='open', got ${openDbg.handGestureR}`);
  assert.ok(Array.isArray(openDbg.fingerCurlL) && openDbg.fingerCurlL.length === 5, `${label}: fingerCurlL must have 5 entries`);
  assert.ok(Array.isArray(openDbg.fingerCurlR) && openDbg.fingerCurlR.length === 5, `${label}: fingerCurlR must have 5 entries`);
  const openCurlsL = [...openDbg.fingerCurlL];
  const openCurlsR = [...openDbg.fingerCurlR];
  for (let fi = 0; fi < 5; fi++) {
    assert.ok(openCurlsL[fi] < 0.16 && openCurlsR[fi] < 0.16, `${label}: open curl[${fi}] too high (L=${openCurlsL[fi]}, R=${openCurlsR[fi]})`);
  }

  // 2) Transition 'open' -> 'fist': no f=1 snap + f=5 pinky-to-index-to-thumb stagger
  let closeF1Max = 0;
  let closeMidL = null;
  let closeMidR = null;
  stepSign('fist', 'fist', 52, (f, d) => {
    if (f === 1) {
      for (let fi = 0; fi < 5; fi++) {
        closeF1Max = Math.max(closeF1Max, d.fingerCurlL[fi], d.fingerCurlR[fi]);
        assert.ok(
          d.fingerCurlL[fi] > openCurlsL[fi] + 0.004 && d.fingerCurlL[fi] < 0.65,
          `${label} open->fist f=1 snapped L[${fi}] (${openCurlsL[fi].toFixed(3)} -> ${d.fingerCurlL[fi].toFixed(3)})`
        );
        assert.ok(
          d.fingerCurlR[fi] > openCurlsR[fi] + 0.004 && d.fingerCurlR[fi] < 0.65,
          `${label} open->fist f=1 snapped R[${fi}] (${openCurlsR[fi].toFixed(3)} -> ${d.fingerCurlR[fi].toFixed(3)})`
        );
      }
    }
    if (f === 5) {
      closeMidL = [...d.fingerCurlL];
      closeMidR = [...d.fingerCurlR];
      for (const [side, c] of [['L', closeMidL], ['R', closeMidR]]) {
        assert.ok(
          c[3] > c[2] && c[2] > c[1] && c[1] > c[0] && c[0] > c[4],
          `${label} open->fist f=5 (${side}) must stagger little>ring>mid>idx>thumb, got [${c.map((v) => v.toFixed(3)).join(', ')}]`
        );
        assert.ok(
          c[3] - c[4] > 0.25,
          `${label} open->fist f=5 (${side}) stagger gap too narrow (${(c[3] - c[4]).toFixed(3)})`
        );
      }
    }
  });
  const fistDbg = handle.getPoseDebug();
  for (let fi = 0; fi < 5; fi++) {
    assert.ok(fistDbg.fingerCurlL[fi] > 0.94 && fistDbg.fingerCurlR[fi] > 0.94, `${label}: fist curl[${fi}] failed to converge`);
  }

  // 3) Transition 'fist' -> 'open': no f=1 snap + f=5 reverse thumb/index-to-pinky stagger
  let openMidL = null;
  let openMidR = null;
  stepSign('open', 'open', 52, (f, d) => {
    if (f === 1) {
      for (let fi = 0; fi < 5; fi++) {
        assert.ok(
          d.fingerCurlL[fi] > 0.35 && d.fingerCurlL[fi] < 0.99,
          `${label} fist->open f=1 snapped L[${fi}] (${d.fingerCurlL[fi].toFixed(3)})`
        );
        assert.ok(
          d.fingerCurlR[fi] > 0.35 && d.fingerCurlR[fi] < 0.99,
          `${label} fist->open f=1 snapped R[${fi}] (${d.fingerCurlR[fi].toFixed(3)})`
        );
      }
    }
    if (f === 5) {
      openMidL = [...d.fingerCurlL];
      openMidR = [...d.fingerCurlR];
      for (const [side, c] of [['L', openMidL], ['R', openMidR]]) {
        assert.ok(
          c[4] < c[0] && c[0] < c[1] && c[1] < c[2] && c[2] < c[3],
          `${label} fist->open f=5 (${side}) must stagger thumb<idx<mid<ring<little, got [${c.map((v) => v.toFixed(3)).join(', ')}]`
        );
        assert.ok(
          c[3] - c[0] > 0.20,
          `${label} fist->open f=5 (${side}) stagger gap too narrow (${(c[3] - c[0]).toFixed(3)})`
        );
      }
    }
  });

  // 4) New Wave 51 gripping gestures: 'grip', 'pinch', 'carry'
  const meanCurls = {};
  for (const g of ['grip', 'pinch', 'carry']) {
    stepSign(g, g, 42);
    const gd = handle.getPoseDebug();
    assert.equal(gd.handGestureL, g, `${label}: expected handGestureL='${g}', got '${gd.handGestureL}'`);
    assert.equal(gd.handGestureR, g, `${label}: expected handGestureR='${g}', got '${gd.handGestureR}'`);
    let sum = 0;
    for (let fi = 0; fi < 5; fi++) {
      assert.ok(Number.isFinite(gd.fingerCurlL[fi]) && gd.fingerCurlL[fi] >= 0 && gd.fingerCurlL[fi] <= 1);
      assert.ok(Number.isFinite(gd.fingerCurlR[fi]) && gd.fingerCurlR[fi] >= 0 && gd.fingerCurlR[fi] <= 1);
      sum += gd.fingerCurlR[fi];
    }
    meanCurls[g] = sum / 5;
  }
  assert.ok(
    meanCurls.carry < meanCurls.pinch && meanCurls.pinch < meanCurls.grip,
    `${label}: expected curl order carry < pinch < grip, got ${JSON.stringify(meanCurls)}`
  );

  // 5) Smooth P.holdPose upper-body blending across 1H + 2H hold kinds
  for (const kind of ['lantern', 'sip', 'umbrella', 'grip', 'carry', 'orb']) {
    const isTwoHand = kind === 'carry' || kind === 'orb';
    for (let f = 0; f < 16; f++) {
      simT += dt;
      handle.updateGLB(dt, simT, {
        speed: kind === 'carry' ? 3.2 : 0,
        runPh: simT * 6,
        grounded: true,
        vy: 0,
        face: 0,
        posture: 'stand',
        postureW: 0,
        holdPose: {
          active: true,
          kind,
          hand: isTwoHand ? 'both' : 'right',
          blend: Math.min(1, (f + 1) / 10),
          reachT: Math.min(1, (f + 1) / 10),
          useT: kind === 'sip' ? Math.sin((f / 16) * Math.PI) : 0,
          swayX: Math.sin(simT * 5) * 0.1,
          swayZ: Math.cos(simT * 5) * 0.08,
          gestureR: isTwoHand ? (kind === 'orb' ? 'cup' : 'carry') : (kind === 'lantern' || kind === 'sip' ? 'pinch' : 'grip'),
          gestureL: isTwoHand ? (kind === 'orb' ? 'cup' : 'carry') : 'relax',
        },
      }, null);
      assertObjectTreeFinite(handle.root, `${label}:holdPose_${kind}#${f}`);
    }
  }

  return {
    closeF1Max,
    closeMidLit: closeMidL[3],
    closeMidIdx: closeMidL[0],
    closeMidThm: closeMidL[4],
    openMidIdx: openMidL[0],
    openMidLit: openMidL[3],
    meanCurls,
  };
}

console.log('=== Wave 51 Universal Hand Articulation, Weapon Grip & Holdable Props Suite ===');

/* ============================================================================
 * PART 1: STATIC HYGIENE & HTML / PHOTO / PLAY / TEST-WATCH WIRING LOCKS
 * ==========================================================================*/
console.log('--- PART 1: Static Hygiene (0 raw exponent calls) & Wiring Locks ---');
{
  const auditFiles = [
    'src/world/character_roster.js',
    'src/world/locomotion.js',
    'src/world/hand_grip_system.js',
    'src/world/kaito_actions.js',
    'src/world/photo_mode.js',
    'scripts/test_hand_grip.mjs',
  ];
  for (const rel of auditFiles) {
    const src = await readFile(path.join(ROOT_DIR, rel), 'utf8');
    const bad = findForbiddenExponentCalls(src);
    assert.equal(bad.length, 0, `${rel} contains forbidden exponent call(s): ${JSON.stringify(bad)}`);
  }

  const html = await readFile(path.join(ROOT_DIR, 'anime_open_world_rpg.html'), 'utf8');
  const photoSrc = await readFile(path.join(ROOT_DIR, 'src/world/photo_mode.js'), 'utf8');
  const playSrc = await readFile(path.join(ROOT_DIR, 'play.mjs'), 'utf8');
  const watchSrc = await readFile(path.join(ROOT_DIR, 'test-watch.mjs'), 'utf8');

  assert.match(html, /import\s*\{\s*createHandGripSystem\s*\}\s*from\s*['"]\.\/src\/world\/hand_grip_system\.js['"]/, 'HTML must import createHandGripSystem');
  assert.match(html, /R\.procHandAnchorR\s*=\s*joint\(R\.arm\[0\]\.hand/, 'HTML buildHero must mount procHandAnchorR on R.arm[0].hand (right)');
  assert.match(html, /R\.procHandAnchorL\s*=\s*joint\(R\.arm\[1\]\.hand/, 'HTML buildHero must mount procHandAnchorL on R.arm[1].hand (left)');
  assert.match(html, /R\.getHandSocket\s*=/, 'HTML buildHero must expose R.getHandSocket');
  assert.match(html, /e\.code==='Backquote'[\s\S]*?handGripSys\.cycleProp\(1\)/, 'HTML must bind Backquote to cycleProp(1)');
  assert.match(html, /e\.code==='BracketLeft'[\s\S]*?handGripSys\.cycleProp\(-1\)/, 'HTML must bind BracketLeft to cycleProp(-1)');
  assert.match(html, /e\.code==='BracketRight'[\s\S]*?handGripSys\.cycleProp\(1\)/, 'HTML must bind BracketRight to cycleProp(1)');
  assert.match(html, /e\.code==='Digit0'[\s\S]*?handGripSys\.dropProp\(\)/, 'HTML must bind Digit0 to dropProp()');
  assert.match(html, /KeyG/, 'HTML must preserve KeyG binding');
  assert.match(html, /activeAvatar\?\.setWeaponHiddenForProp\?\.\(false\)/, 'HTML applyPlayerCharacter must restore weapon on avatar swap');
  assert.match(html, /id\.startsWith\('grip_prop:'\)/, 'HTML kaitoActions.onAction must route grip_prop:*');
  assert.match(html, /id==='grip_drop'/, 'HTML kaitoActions.onAction must route grip_drop');
  assert.match(html, /id==='grip_use'/, 'HTML kaitoActions.onAction must route grip_use');
  assert.match(html, /id\.startsWith\('grip_gesture:'\)/, 'HTML kaitoActions.onAction must route grip_gesture:*');

  // Zero-frame-lag update ordering: syncVRM/updateGLB -> handGripSys.update -> renderWorld
  const idxSyncVRM = html.indexOf('loco.syncVRM(animDt,t);');
  const idxGripUpd = html.indexOf('handGripSys.update(');
  const idxRender = html.indexOf('animeHeroSkills.renderWorld(composer);');
  assert.ok(idxSyncVRM > 0 && idxGripUpd > idxSyncVRM && idxRender > idxGripUpd,
    `Zero-frame-lag ordering broken: syncVRM=${idxSyncVRM}, handGripSys.update=${idxGripUpd}, render=${idxRender}`);

  // window.__aw hooks strictly AFTER getTrainingArenaStats & getWave48HeroStats
  const idxTrainStats = html.indexOf('getTrainingArenaStats:');
  const idxW48Stats = html.indexOf('getWave48HeroStats:');
  const idxAwGripSys = html.indexOf('handGripSys,', idxW48Stats);
  const idxAwGripStats = html.indexOf('getHandGripStats:', idxW48Stats);
  assert.ok(idxTrainStats > 0 && idxW48Stats > idxTrainStats && idxAwGripSys > idxW48Stats && idxAwGripStats > idxAwGripSys,
    'window.__aw.handGripSys & getHandGripStats must appear strictly AFTER getTrainingArenaStats & getWave48HeroStats');

  // Photo Mode hide list + play.mjs + test-watch.mjs registration
  assert.match(photoSrc, /body\.aw-photo-mode\s+#gripPropBtn/, 'photo_mode.js must hide #gripPropBtn in body.aw-photo-mode');
  assert.match(playSrc, /hand_grip_system/, 'play.mjs must register hand_grip_system.js');
  assert.match(watchSrc, /\/src\/world\/hand_grip_system\.js/, 'test-watch.mjs routes must include /src/world/hand_grip_system.js');
  assert.match(watchSrc, /'hand_grip_system\.js'/, 'test-watch.mjs requiredMods must include hand_grip_system.js');

  // kaito_actions.js locks + 4th 'grip' section
  assert.equal(KAITO_POSTURES.length, 5, 'KAITO_POSTURES must remain 5');
  assert.equal(KAITO_EMOTES.length, 5, 'KAITO_EMOTES must remain 5');
  assert.ok(KAITO_MENU_ACTIONS.length >= 26, `Expected KAITO_MENU_ACTIONS >= 26 with grip section, got ${KAITO_MENU_ACTIONS.length}`);
  const gripActions = KAITO_MENU_ACTIONS.filter((a) => a.section === 'grip' || a.category === 'grip');
  assert.ok(gripActions.length >= 12, `Expected >= 12 grip drawer actions, got ${gripActions.length}`);
  for (const p of HOLDABLE_PROPS) {
    assert.ok(gripActions.some((a) => a.id === `grip_prop:${p.id}`), `KAITO_MENU_ACTIONS missing grip_prop:${p.id}`);
  }
  assert.ok(gripActions.some((a) => a.id === 'grip_drop'), 'KAITO_MENU_ACTIONS missing grip_drop');

  console.log(`  PASS: 6 files verified 0 forbidden exponent calls; HTML/Photo/play/test-watch wiring & ${gripActions.length} grip drawer actions verified.`);
}

/* ============================================================================
 * PART 2: REAL GLB RIGIFY GOJO SHINJUKU F2 (162B / 30F) SMOOTH STAGGER & SOCKETS
 * ==========================================================================*/
console.log('--- PART 2: Real GLB Rigify Gojo Shinjuku F2 (30-Finger Stagger & Sockets) ---');
let gojoF2Metrics = null;
{
  const gojo2Entry = CHARACTER_ROSTER.find((e) => e.id === 'gojo-shinjuku-glb');
  assert.ok(gojo2Entry, 'CHARACTER_ROSTER missing gojo-shinjuku-glb');
  const handle = await loadAvatarModel({ THREE, GLTFLoader: RealDiskGLTFLoader }, gojo2Entry);
  const hostScene = new THREE.Scene();
  hostScene.add(handle.root);

  const sock = verifyUniversalSockets(handle, 'gojo-shinjuku-glb');
  const fRes = verifyStaggered30Fingers(handle, 'gojo-shinjuku-glb');
  assert.equal(handle.getPoseDebug().orbsVisible, false, 'gojo-shinjuku-glb: orbsVisible must stay false outside skills');

  handle.dispose();
  assert.equal(hostScene.children.length, 0, 'gojo-shinjuku-glb: dispose() must leave 0 scene children');
  gojoF2Metrics = { ...fRes, ...sock };
  console.log(
    `  PASS: Gojo F2 Rigify 30f (f1Max=${fRes.closeF1Max.toFixed(2)}, close[lit=${fRes.closeMidLit.toFixed(2)}>idx=${fRes.closeMidIdx.toFixed(2)}>thm=${fRes.closeMidThm.toFixed(2)}], ` +
    `open[idx=${fRes.openMidIdx.toFixed(2)}<lit=${fRes.openMidLit.toFixed(2)}], carry=${fRes.meanCurls.carry.toFixed(2)}<pinch=${fRes.meanCurls.pinch.toFixed(2)}<grip=${fRes.meanCurls.grip.toFixed(2)}, ` +
    `socketScale=${sock.scaleR.toFixed(3)}/${sock.scaleL.toFixed(3)})`
  );
}

/* ============================================================================
 * PART 3: REAL GLB IGRIS (186B / 30 REAL BIPED FINGERS) & SWORD LOCK
 * ==========================================================================*/
console.log('--- PART 3: Real GLB Igris (30 Real Biped Fingers, Sword Lock & Weapon Hide) ---');
let igrisMetrics = null;
{
  const igrisEntry = CHARACTER_ROSTER.find((e) => e.id === 'igris-glb');
  assert.ok(igrisEntry, 'CHARACTER_ROSTER missing igris-glb');
  const handle = await loadAvatarModel({ THREE, GLTFLoader: RealDiskGLTFLoader }, igrisEntry);
  const hostScene = new THREE.Scene();
  hostScene.add(handle.root);

  // Verify Igris sword & LOD locks remain 100% intact
  assert.ok(handle.igris, 'igris-glb: missing handle.igris controller');
  const ig = handle.igris;
  assert.equal(ig.stats.culledCount, 3, 'igris-glb: culledCount lock broken');
  assert.equal(ig.stats.visibleCount, 2, 'igris-glb: visibleCount lock broken');
  assert.equal(ig.stats.keptTris, 30684, 'igris-glb: keptTris lock broken');
  assert.ok(ig.weaponMesh && ig.weaponSocket, 'igris-glb: missing weaponMesh/weaponSocket');
  assert.equal(ig.weaponMesh.parent, ig.weaponSocket, 'igris-glb: weaponMesh must remain parented to Bip001_Prop1_068');
  assert.equal(ig.weaponSocket.name, 'Bip001_Prop1_068', 'igris-glb: weaponSocket name lock broken');
  assert.ok(ig.weaponMesh.position.length() < 1e-6, 'igris-glb: weaponMesh local offset must remain 0');

  // Verify default idle posture: right hand sword 'grip', left hand 'relax'
  for (let f = 0; f < 30; f++) {
    handle.updateGLB(1 / 60, f / 60, { speed: 0, grounded: true, vy: 0, face: 0, posture: 'stand' }, null);
  }
  const initDbg = handle.getPoseDebug();
  assert.equal(initDbg.handGestureR, 'grip', `igris-glb: default R hand must be 'grip' for greatsword, got '${initDbg.handGestureR}'`);
  assert.equal(initDbg.handGestureL, 'relax', `igris-glb: default L hand must be 'relax', got '${initDbg.handGestureL}'`);

  // Verify setWeaponHiddenForProp toggles visibility ONLY (never reparents!)
  assert.equal(ig.weaponMesh.visible, true, 'igris-glb: weapon must start visible');
  handle.setWeaponHiddenForProp(true);
  assert.equal(ig.weaponMesh.visible, false, 'igris-glb: setWeaponHiddenForProp(true) must hide weaponMesh');
  assert.equal(ig.weaponMesh.parent, ig.weaponSocket, 'igris-glb: hiding weapon must NEVER reparent it');
  handle.setWeaponHiddenForProp(false);
  assert.equal(ig.weaponMesh.visible, true, 'igris-glb: setWeaponHiddenForProp(false) must restore weaponMesh');

  const sock = verifyUniversalSockets(handle, 'igris-glb');
  const fRes = verifyStaggered30Fingers(handle, 'igris-glb');

  handle.dispose();
  assert.equal(hostScene.children.length, 0, 'igris-glb: dispose() must leave 0 scene children');
  igrisMetrics = { ...fRes, ...sock };
  console.log(
    `  PASS: Igris 30f (default R='grip'/L='relax', swordLock OK, weaponHide toggle OK, ` +
    `close[lit=${fRes.closeMidLit.toFixed(2)}>idx=${fRes.closeMidIdx.toFixed(2)}>thm=${fRes.closeMidThm.toFixed(2)}], ` +
    `open[idx=${fRes.openMidIdx.toFixed(2)}<lit=${fRes.openMidLit.toFixed(2)}], socketScale=${sock.scaleR.toFixed(3)}/${sock.scaleL.toFixed(3)})`
  );
}

/* ============================================================================
 * PART 4: REAL GLB SHANKS (hb.leftHand, weaponHide, handOpen) & YOUNG GOJO / GOKU SOCKETS
 * ==========================================================================*/
console.log('--- PART 4: Real GLB Shanks + Young Gojo & Son Goku Universal Sockets ---');
{
  const shanksEntry = CHARACTER_ROSTER.find((e) => e.id === 'shanks-glb');
  const shanks = await loadAvatarModel({ THREE, GLTFLoader: RealDiskGLTFLoader }, shanksEntry);
  const hostScene = new THREE.Scene();
  hostScene.add(shanks.root);

  assert.ok(shanks.hb.leftHand, 'shanks-glb: hb.leftHand must be mapped (LHand_Palm_037)');
  assert.equal(shanks.hb.leftHand.name, 'LHand_Palm_037', `shanks-glb: expected hb.leftHand='LHand_Palm_037', got '${shanks.hb.leftHand.name}'`);
  const shSock = verifyUniversalSockets(shanks, 'shanks-glb');

  // Weapon hide/restore for props
  shanks.updateGLB(1 / 60, 0.1, { speed: 0, grounded: true, vy: 0 }, null);
  assert.equal(shanks.shanks.parts.weapon01.visible, true, 'shanks-glb: weapon01 must start visible');
  assert.equal(shanks.shanks.parts.weapon02.visible, true, 'shanks-glb: weapon02 must start visible');
  shanks.setWeaponHiddenForProp(true);
  shanks.updateGLB(1 / 60, 0.2, { speed: 0, grounded: true, vy: 0, handSignR: 'pinch' }, null);
  assert.equal(shanks.shanks.parts.weapon01.visible, false, 'shanks-glb: weapon01 must hide when setWeaponHiddenForProp(true)');
  assert.equal(shanks.shanks.parts.weapon02.visible, false, 'shanks-glb: weapon02 must hide when setWeaponHiddenForProp(true)');
  assert.equal(shanks.shanks.parts.handOpen.visible, true, 'shanks-glb: pinch/open handSignR must show handOpen');
  assert.equal(shanks.shanks.parts.handClose.visible, false, 'shanks-glb: pinch/open handSignR must hide handClose');

  shanks.updateGLB(1 / 60, 0.3, { speed: 0, grounded: true, vy: 0, handSignR: 'grip' }, null);
  assert.equal(shanks.shanks.parts.handClose.visible, true, 'shanks-glb: grip/fist handSignR must show handClose');
  assert.equal(shanks.shanks.parts.handOpen.visible, false, 'shanks-glb: grip/fist handSignR must hide handOpen');

  shanks.setWeaponHiddenForProp(false);
  shanks.updateGLB(1 / 60, 0.4, { speed: 0, grounded: true, vy: 0 }, null);
  assert.equal(shanks.shanks.parts.weapon01.visible, true, 'shanks-glb: setWeaponHiddenForProp(false) must restore weapon01');
  assert.equal(shanks.shanks.parts.weapon02.visible, true, 'shanks-glb: setWeaponHiddenForProp(false) must restore weapon02');
  assertObjectTreeFinite(shanks.root, 'shanks-glb:post-restore');
  shanks.dispose();
  assert.equal(hostScene.children.length, 0, 'shanks-glb: dispose() must leave 0 scene children');

  // Verify Young Gojo & Son Goku universal sockets + new grip/pinch/carry gestures
  for (const cid of ['young-gojo-glb', 'goku-glb']) {
    const entry = CHARACTER_ROSTER.find((e) => e.id === cid);
    const h = await loadAvatarModel({ THREE, GLTFLoader: RealDiskGLTFLoader }, entry);
    hostScene.add(h.root);
    const s = verifyUniversalSockets(h, cid);
    for (const g of ['grip', 'pinch', 'carry']) {
      for (let f = 0; f < 30; f++) {
        h.updateGLB(1 / 60, f / 60, { speed: 0, grounded: true, vy: 0, handSignL: g, handSignR: g }, null);
      }
      assert.equal(h.getPoseDebug().handGestureR, g, `${cid}: failed to adopt '${g}'`);
      assertObjectTreeFinite(h.root, `${cid}:${g}`);
    }
    h.dispose();
    assert.equal(hostScene.children.length, 0, `${cid}: dispose() must leave 0 scene children`);
    console.log(`  PASS: ${cid} universal sockets (scale=${s.scaleR.toFixed(3)}/${s.scaleL.toFixed(3)}) + grip/pinch/carry OK.`);
  }
  console.log(`  PASS: shanks-glb hb.leftHand=LHand_Palm_037, weaponHide toggle, handOpen/Close sync, sockets=${shSock.scaleR.toFixed(3)}/${shSock.scaleL.toFixed(3)}.`);
}

/* ============================================================================
 * PART 5: VRM 30F STAGGER, 24F NULL-SAFETY (SORA/FENRIR), PUNCH F6 LOCK & PROC KAITO
 * ==========================================================================*/
console.log('--- PART 5: VRM 30f/24f Staggered Cascade, Frame-6 Punch & Proc Kaito HoldPose ---');
{
  const VRM_30F_BONES = [
    'hips', 'spine', 'chest', 'upperChest', 'neck', 'head',
    'leftShoulder', 'rightShoulder', 'leftUpperArm', 'leftLowerArm', 'leftHand',
    'rightUpperArm', 'rightLowerArm', 'rightHand',
    'leftUpperLeg', 'leftLowerLeg', 'leftFoot', 'rightUpperLeg', 'rightLowerLeg', 'rightFoot',
    'rightThumbProximal', 'rightThumbIntermediate', 'rightThumbDistal',
    'rightIndexProximal', 'rightIndexIntermediate', 'rightIndexDistal',
    'rightMiddleProximal', 'rightMiddleIntermediate', 'rightMiddleDistal',
    'rightRingProximal', 'rightRingIntermediate', 'rightRingDistal',
    'rightLittleProximal', 'rightLittleIntermediate', 'rightLittleDistal',
    'leftThumbProximal', 'leftThumbIntermediate', 'leftThumbDistal',
    'leftIndexProximal', 'leftIndexIntermediate', 'leftIndexDistal',
    'leftMiddleProximal', 'leftMiddleIntermediate', 'leftMiddleDistal',
    'leftRingProximal', 'leftRingIntermediate', 'leftRingDistal',
    'leftLittleProximal', 'leftLittleIntermediate', 'leftLittleDistal',
  ];

  function createMockVRM(version = '0', includeLittle = true) {
    const sgn = version === '0' ? 1 : -1;
    const vrmScene = new THREE.Group();
    const hb = {};
    for (const name of VRM_30F_BONES) {
      if (!includeLittle && name.includes('Little')) continue;
      const b = new THREE.Object3D();
      b.name = name;
      vrmScene.add(b);
      hb[name] = b;
    }
    const handAnchorR = new THREE.Group();
    const handAnchorL = new THREE.Group();
    hb.rightHand.position.set(-0.24, 1.08, 0.22);
    hb.leftHand.position.set(0.24, 1.08, 0.22);
    hb.rightHand.add(handAnchorR);
    hb.leftHand.add(handAnchorL);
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
      handAnchorR,
      handAnchorL,
      getHandSocket(side) { return side === 'left' ? handAnchorL : handAnchorR; },
      setWeaponHiddenForProp() {},
      vrm: {
        scene: vrmScene,
        update() {},
        springBoneManager: { reset() {} },
        expressionManager: { getExpression() { return null; }, setValue() {} },
      },
    };
  }

  function createProcHero() {
    const root = new THREE.Group();
    const procRoot = new THREE.Group();
    const vrmWrap = new THREE.Group();
    root.add(procRoot, vrmWrap);
    const hips = new THREE.Group(); hips.position.y = 0.96;
    const spine = new THREE.Group();
    const chest = new THREE.Group();
    const head = new THREE.Group();
    hips.add(spine); spine.add(chest); chest.add(head);
    procRoot.add(hips);
    const mkArm = (x) => {
      const sh = new THREE.Group(); sh.position.set(x, 0.232, 0);
      const up = new THREE.Group();
      const el = new THREE.Group(); el.position.set(0, -0.27, 0);
      const hand = new THREE.Group(); hand.position.set(0, -0.26, 0);
      sh.add(up); up.add(el); el.add(hand); chest.add(sh);
      return { sh, up, el, hand };
    };
    const mkLeg = (x) => {
      const hip = new THREE.Group(); hip.position.set(x, -0.04, 0);
      const knee = new THREE.Group(); knee.position.set(0, -0.44, 0);
      const ankle = new THREE.Group(); ankle.position.set(0, -0.43, 0);
      hip.add(knee); knee.add(ankle); hips.add(hip);
      return { hip, knee, ankle };
    };
    const arm = [mkArm(-0.186), mkArm(0.186)]; // arm[0]=RIGHT, arm[1]=LEFT
    const leg = [mkLeg(-0.09), mkLeg(0.09)];
    const procSwordMount = new THREE.Group(); arm[0].hand.add(procSwordMount);
    const procSayaMount = new THREE.Group(); hips.add(procSayaMount);
    const procHandAnchorR = new THREE.Group(); procHandAnchorR.position.set(0.006, -0.042, 0.018); arm[0].hand.add(procHandAnchorR);
    const procHandAnchorL = new THREE.Group(); procHandAnchorL.position.set(-0.006, -0.042, 0.018); arm[1].hand.add(procHandAnchorL);
    const sword = new THREE.Group(); procSayaMount.add(sword);
    return {
      root, procRoot, vrmWrap, hips, spine, chest, head, arm, leg,
      procSwordMount, procSayaMount, procHandAnchorR, procHandAnchorL, sword,
      getHandSocket(side) { return side === 'left' ? procHandAnchorL : procHandAnchorR; },
      tails: [new THREE.Group(), new THREE.Group()],
      pony: new THREE.Group(),
      ahoge: new THREE.Group(),
    };
  }

  const hero = createProcHero();
  const vrm0 = createMockVRM('0', true);
  const vrm1 = createMockVRM('1', true);
  const vrm24 = createMockVRM('0', false); // 24-finger Sora/Fenrir (no Little* bones)
  let curVRM = vrm0;
  hero.vrmWrap.add(vrm0.vrm.scene, vrm1.vrm.scene, vrm24.vrm.scene);

  const P = {
    pos: new THREE.Vector3(0, 0, 0),
    vel: new THREE.Vector3(),
    vy: 0, grounded: true, swimming: false, wading: false, swimFast: false, waterDepth: 0,
    flying: false, flyBoost: false, flyAlt: 0, winglessFlight: false, gliding: false, glideBlend: 0, plunging: false,
    swordState: 'sheathed', swordDrawT: 0, swordDrawn: false,
    posture: 'stand', emote: null, emoteT: 0, crawlPh: 0, postureW: 0, walkMode: false,
    unarmedAtk: false, combatStyle: null, charId: 'kaito-vrm', holdPose: null, handSignL: null, handSignR: null,
    turnRate: 0, face: 0, faceT: 0, hp: 120, maxHp: 120, st: 100, speed: 0, runPh: 0,
    atk: 0, atkDur: 0.34, atkDir: 1, combo: 0, comboT: 0, dash: 0, dashDir: new THREE.Vector3(),
    inv: 0, dead: false, spin: 0, wave: 0, ult: 0, ultDur: 1.4, skyUlt: 0, skyUltDur: 2.05,
    exSkill: null, exSkillT: 0, exSkillDur: 0, heroSkill: null, heroSkillT: 0, heroSkillDur: 0,
    hurtT: 0, joyT: 0, perfectDodgeT: 0, counterReady: false,
  };
  const AP = {
    hipY: 0, hipRx: 0, hipRy: 0, hipRz: 0, spRx: 0, spRz: 0, chRx: 0, chRy: 0, chRz: 0,
    hdRx: 0, hdRy: 0, hdRz: 0, rShZ: -0.04, lShZ: 0.04,
    rArmX: 0, rArmY: 0, rArmZ: -1.24, rElX: 0, rElY: 0.38, rHandX: 0, rHandY: 0, rHandZ: 0,
    lArmX: 0, lArmY: 0, lArmZ: 1.26, lElX: 0, lElY: -0.42, lHandX: 0, lHandY: 0, lHandZ: 0,
    rLegX: 0, rLegY: -0.08, rLegZ: 0.075, rKnee: 0, rFoot: 0,
    lLegX: 0, lLegY: 0.08, lLegZ: -0.075, lKnee: 0, lFoot: 0,
  };
  const CAM = { yaw: 0, pitch: 0.14, freeYaw: 0, freePitch: 0, dist: 3.8, distT: 3.8, view: 0, look: new THREE.Vector3(0, 1.3, 0), get viewYaw() { return this.yaw; } };
  const keys = {};
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const lerp = (a, b, t) => a + (b - a) * t;
  const damp = (a, b, k, dt) => lerp(a, b, 1 - Math.exp(-k * dt));
  const angDiff = (a, b) => { let d = (b - a) % (Math.PI * 2); if (d > Math.PI) d -= Math.PI * 2; if (d < -Math.PI) d += Math.PI * 2; return d; };

  const loco = createLocomotionController({
    THREE, P, AP, CAM, S: { cs: 1, shoulder: 0, fov: 50, fovKick: false }, G: { run: true, time: 0 },
    keys, hero, camera: new THREE.PerspectiveCamera(50, 1.6, 0.1, 500),
    getVRM: () => curVRM,
    heightAt: () => 0, groundY: () => 0, WATER_Y: -5,
    collide: () => {}, updateTerrain: () => {},
    rand: (a, b) => (a + b) * 0.5, clamp, lerp, damp, angDiff,
  });

  const dt = 1 / 60;
  let simT = 0;
  const stepVRM = (frames, onFrame) => {
    for (let f = 1; f <= frames; f++) {
      simT += dt;
      loco.updateMove(dt, simT);
      loco.animateHero(dt, simT);
      loco.syncVRM(dt, simT);
      if (onFrame) onFrame(f, loco.getVRMHandState());
    }
  };

  // 5A. VRM 30-finger staggered open -> fist -> open + grip/pinch/carry
  P.handSignL = 'open'; P.handSignR = 'open';
  stepVRM(50);
  const vOpen = Array.from(loco.getVRMHandState().right.curl);
  for (let fi = 0; fi < 5; fi++) assert.ok(vOpen[fi] < 0.16, `VRM open curl[${fi}] too high: ${vOpen[fi]}`);

  let vCloseMid = null;
  P.handSignL = 'fist'; P.handSignR = 'fist';
  stepVRM(50, (f, hs) => {
    const c = hs.right.curl;
    if (f === 1) {
      for (let fi = 0; fi < 5; fi++) assert.ok(c[fi] < 0.65, `VRM open->fist f=1 snapped finger[${fi}]=${c[fi]}`);
    }
    if (f === 5) {
      vCloseMid = Array.from(c);
      assert.ok(
        c[3] > c[2] && c[2] > c[1] && c[1] > c[0] && c[0] > c[4],
        `VRM open->fist f=5 must stagger pinky->index->thumb, got [${vCloseMid.map((x) => x.toFixed(3)).join(', ')}]`
      );
    }
  });

  let vOpenMid = null;
  P.handSignL = 'open'; P.handSignR = 'open';
  stepVRM(50, (f, hs) => {
    const c = hs.right.curl;
    if (f === 5) {
      vOpenMid = Array.from(c);
      assert.ok(
        c[4] < c[0] && c[0] < c[1] && c[1] < c[2] && c[2] < c[3],
        `VRM fist->open f=5 must stagger thumb->index->pinky, got [${vOpenMid.map((x) => x.toFixed(3)).join(', ')}]`
      );
    }
  });

  const vMeans = {};
  for (const g of ['carry', 'pinch', 'grip']) {
    P.handSignL = g; P.handSignR = g;
    stepVRM(40);
    const c = loco.getVRMHandState().right.curl;
    vMeans[g] = (c[0] + c[1] + c[2] + c[3] + c[4]) / 5;
  }
  assert.ok(vMeans.carry < vMeans.pinch && vMeans.pinch < vMeans.grip, `VRM curl order carry<pinch<grip failed: ${JSON.stringify(vMeans)}`);

  // 5B. 24-Finger VRM Null-Safety (Sora / Fenrir without Little* bones)
  curVRM = vrm24;
  for (const g of ['relax', 'open', 'spread', 'fist', 'grip', 'pinch', 'carry', 'cup', 'point', 'void']) {
    P.handSignL = g; P.handSignR = g;
    stepVRM(10);
    assertObjectTreeFinite(vrm24.vrm.scene, `vrm24_${g}`);
  }
  P.handSignL = null; P.handSignR = null;

  // 5C. Frame-6 Unarmed Punch Lock on BOTH VRM 0.x and VRM 1.0 (|indexProximal.z| > 1.0, swordDrawn === false)
  let punchR0 = 0, punchL0 = 0, punchR1 = 0, punchL1 = 0;
  for (const [ver, mock] of [['0', vrm0], ['1', vrm1]]) {
    curVRM = mock;
    loco.sheathSword(true);
    P.handSignL = 'open'; P.handSignR = 'open';
    stepVRM(25);
    P.handSignL = null; P.handSignR = null;
    P.combo = 1; P.unarmedAtk = true; P.atk = 0.30; P.atkDur = 0.34;
    for (let f = 1; f <= 8; f++) {
      P.atk = Math.max(0.01, P.atk - dt);
      stepVRM(1);
      assert.equal(P.swordDrawn, false, `VRM${ver}: swordDrawn must stay false on unarmed punch`);
      if (f === 6) {
        const rz = Math.abs(mock.hb.rightIndexProximal.rotation.z);
        const lz = Math.abs(mock.hb.leftIndexProximal.rotation.z);
        assert.ok(rz > 1.0 && lz > 1.0, `VRM${ver} frame-6 punch |indexProximal.z| must exceed 1.0 (R=${rz.toFixed(3)}, L=${lz.toFixed(3)})`);
        if (ver === '0') { punchR0 = rz; punchL0 = lz; }
        else { punchR1 = rz; punchL1 = lz; }
      }
    }
    P.atk = 0; P.unarmedAtk = false;
  }

  // 5D. Procedural Kaito 3-axis wrist & Layer 4.95 holdPose blending
  curVRM = null;
  hero.procRoot.visible = true;
  hero.vrmWrap.visible = false;
  P.holdPose = null;
  stepVRM(25);
  const idleHandX = hero.arm[0].hand.rotation.x;
  const idleArmX = hero.arm[0].sh.rotation.x;
  P.holdPose = {
    active: true, kind: 'lantern', hand: 'right', blend: 1, reachT: 1, useT: 0,
    swayX: 0.12, swayZ: -0.08, gestureR: 'pinch', gestureL: 'relax',
  };
  stepVRM(30);
  assertObjectTreeFinite(hero.root, 'procKaito_holdPose_lantern');
  assert.ok(
    Math.abs(hero.arm[0].sh.rotation.x - idleArmX) > 0.15 || Math.abs(hero.arm[0].hand.rotation.x - idleHandX) > 0.05,
    `Proc Kaito Layer 4.95 lantern must articulate arm & 3-axis wrist (armX ${idleArmX.toFixed(3)}->${hero.arm[0].sh.rotation.x.toFixed(3)}, handX ${idleHandX.toFixed(3)}->${hero.arm[0].hand.rotation.x.toFixed(3)})`
  );
  // Check proc Kaito socket world scale === 1.0
  hero.root.updateMatrixWorld(true);
  const pSc = new THREE.Vector3();
  hero.getHandSocket('right').getWorldScale(pSc);
  assert.ok(Math.abs(pSc.x - 1) < 1e-4 && Math.abs(pSc.y - 1) < 1e-4, `Proc Kaito socket scale must be 1.0, got ${pSc.x}`);

  console.log(
    `  PASS: VRM 30f close[lit=${vCloseMid[3].toFixed(2)}>idx=${vCloseMid[0].toFixed(2)}>thm=${vCloseMid[4].toFixed(2)}], ` +
    `open[idx=${vOpenMid[0].toFixed(2)}<lit=${vOpenMid[3].toFixed(2)}], 24f null-safe OK, ` +
    `punch f6 VRM0(${punchR0.toFixed(2)}/${punchL0.toFixed(2)}) VRM1(${punchR1.toFixed(2)}/${punchL1.toFixed(2)}) > 1.0, Proc Kaito 3-axis wrist & holdPose OK.`
  );
}

/* ============================================================================
 * PART 6: createHandGripSystem FULL LIFECYCLE (ALL 10 PROPS, 1H+2H, YIELD, 0 DC, DISPOSE)
 * ==========================================================================*/
console.log('--- PART 6: createHandGripSystem Full Lifecycle (10 Props, Pendulum, Yield, 0 DC, Dispose) ---');
{
  const scene = new THREE.Scene();
  const P = { pos: new THREE.Vector3(0, 0, 0), face: 0, speed: 0, dead: false, handSignR: null, handSignL: null };
  const toasts = [];
  const heals = [];

  // Mock avatar with movable right/left hand sockets & weapon-hide tracking
  const avatarRoot = new THREE.Group();
  const sockR = new THREE.Group(); sockR.position.set(-0.24, 1.12, 0.34);
  const sockL = new THREE.Group(); sockL.position.set(0.24, 1.12, 0.34);
  avatarRoot.add(sockR, sockL);
  scene.add(avatarRoot);
  let weaponHidden = false;
  const mockAvatar = {
    handAnchorR: sockR,
    handAnchorL: sockL,
    getHandSocket(side) { return side === 'left' ? sockL : sockR; },
    setWeaponHiddenForProp(h) { weaponHidden = !!h; },
  };

  const gripSys = createHandGripSystem({
    THREE,
    scene,
    P,
    onToast: (m) => toasts.push(m),
    onHeal: (r) => heals.push(r),
  });

  // 6A. Strictly 0 DC when idle
  assert.equal(HOLDABLE_PROPS.length, 10, `Expected 10 HOLDABLE_PROPS, got ${HOLDABLE_PROPS.length}`);
  assert.equal(HAND_GESTURE_PRESETS.length, 6, `Expected 6 HAND_GESTURE_PRESETS, got ${HAND_GESTURE_PRESETS.length}`);
  assert.equal(gripSys.isHolding(), false);
  assert.equal(gripSys.getHeldProp(), null);
  assert.equal(gripSys.getActiveHoldPose(), null);
  assert.equal(gripSys.root.visible, false, 'Idle root.visible MUST be false (0 DC)');
  assert.equal(gripSys.getStats().visibleMeshes, 0, 'Idle visibleMeshes MUST be 0 (0 DC)');

  const dt = 1 / 60;
  let t = 0;
  const stepGrip = (frames, extra = {}) => {
    for (let i = 0; i < frames; i++) {
      t += dt;
      avatarRoot.updateMatrixWorld(true);
      gripSys.update(dt, t, {
        avatar: mockAvatar,
        playerPos: P.pos,
        playerFace: P.face,
        speed: P.speed,
        turnRate: extra.turnRate || 0,
        night: extra.night ?? 0,
        combatBusy: !!extra.combatBusy,
        hidden: !!extra.hidden,
      });
    }
  };

  // 6B. Equip, ramp smoothly, track sockets, useHeldProp across ALL 10 props (1H + 2H)
  let lanternSwingPeak = 0;
  for (const prop of HOLDABLE_PROPS) {
    assert.equal(gripSys.equipProp(prop.id), true, `equipProp(${prop.id}) must return true`);
    assert.equal(gripSys.isHolding(), true);
    assert.equal(gripSys.getHeldProp().id, prop.id);

    // Smooth reach ramp (f=1 blend must be < 0.7, settled f=24 blend === 1.0)
    stepGrip(1);
    const earlyBlend = gripSys.getActiveHoldPose().blend;
    assert.ok(earlyBlend > 0 && earlyBlend < 0.75, `${prop.id}: equip ramp snapped (${earlyBlend})`);

    stepGrip(25, { night: prop.id === 'lantern' ? 1.0 : 0.2 });
    const st = gripSys.getStats();
    assert.equal(st.rootVisible, true, `${prop.id}: rootVisible must be true when held`);
    assert.ok(st.visibleMeshes > 0, `${prop.id}: must render visible meshes`);
    assert.ok(st.blend > 0.99, `${prop.id}: blend must converge to 1.0, got ${st.blend}`);
    assert.equal(weaponHidden, true, `${prop.id}: avatar weapon must hide while holding prop`);
    assert.equal(P.holdPose.kind, prop.poseKind, `${prop.id}: P.holdPose.kind mismatch`);
    assert.equal(P.handSignR, prop.gestureR, `${prop.id}: P.handSignR mismatch`);
    if (prop.hand === 'both') {
      assert.equal(P.handSignL, prop.gestureL, `${prop.id}: P.handSignL mismatch for 2H prop`);
    }

    // Verify palm/midpoint spatial lock
    const node = gripSys.root.getObjectByName(`prop_${prop.id}`);
    assert.ok(node && node.visible, `${prop.id}: prop group must be visible`);
    const wp = new THREE.Vector3();
    node.getWorldPosition(wp);
    if (prop.hand === 'right') {
      const sr = new THREE.Vector3();
      sockR.getWorldPosition(sr);
      const dist = wp.distanceTo(sr);
      assert.ok(dist < 0.08, `${prop.id}: 1H prop drifted from right palm socket (${dist.toFixed(3)}m)`);
    } else {
      const mid = new THREE.Vector3().addVectors(sockR.position, sockL.position).multiplyScalar(0.5);
      const dist = wp.distanceTo(mid);
      assert.ok(dist < 0.12, `${prop.id}: 2H prop drifted from L/R midpoint (${dist.toFixed(3)}m)`);
    }

    // Trigger useHeldProp() & confirm smooth useT bell curve
    assert.equal(gripSys.useHeldProp(), true, `${prop.id}: useHeldProp() must return true`);
    let maxUseT = 0;
    for (let u = 0; u < 30; u++) {
      if (prop.id === 'lantern') {
        P.pos.z += 0.09;
        P.speed = 5.4;
      }
      stepGrip(1, { turnRate: prop.id === 'lantern' ? 2.5 : 0, night: 1.0 });
      maxUseT = Math.max(maxUseT, gripSys.getState().useT);
      if (prop.id === 'lantern') {
        const ls = gripSys.getStats();
        lanternSwingPeak = Math.max(lanternSwingPeak, Math.abs(ls.pendulumPitch) + Math.abs(ls.pendulumRoll));
      }
    }
    P.speed = 0;
    assert.ok(maxUseT > 0.45, `${prop.id}: useHeldProp() must animate useT bell > 0.45, got ${maxUseT.toFixed(3)}`);
    assertObjectTreeFinite(gripSys.root, `prop_${prop.id}`);

    // Advance past HEAL_COOLDOWN before next edible prop so both coffee & croissant fire onHeal
    if (prop.id === 'coffee') t += 4.5;
  }
  assert.ok(lanternSwingPeak > 0.05, `Lantern damped pendulum must swing under motion, got ${lanternSwingPeak.toFixed(4)}`);
  assert.ok(heals.length >= 2, `Expected coffee & croissant to fire onHeal, got ${JSON.stringify(heals)}`);

  // 6C. cycleProp(+1 / -1) wraparound
  gripSys.dropProp({ immediate: true, silent: true });
  assert.equal(gripSys.cycleProp(1).id, HOLDABLE_PROPS[0].id, 'cycleProp(1) from idle must pick first prop');
  assert.equal(gripSys.cycleProp(-1).id, HOLDABLE_PROPS[HOLDABLE_PROPS.length - 1].id, 'cycleProp(-1) must wrap to last prop');
  assert.equal(gripSys.cycleProp(1).id, HOLDABLE_PROPS[0].id, 'cycleProp(1) from last must wrap to first prop');

  // 6D. combatBusy auto-yield & auto-restore
  stepGrip(25);
  assert.equal(gripSys.getStats().rootVisible, true);
  assert.equal(weaponHidden, true);
  stepGrip(16, { combatBusy: true });
  assert.equal(gripSys.isHolding(), true, 'combatBusy must preserve selectedProp');
  assert.equal(gripSys.getStats().yielded, true, 'combatBusy must set yielded=true');
  assert.equal(gripSys.getStats().rootVisible, false, 'combatBusy yield must drop to 0 DC');
  assert.equal(gripSys.getStats().visibleMeshes, 0, 'combatBusy yield visibleMeshes must be 0');
  assert.equal(weaponHidden, false, 'combatBusy yield must restore avatar weapon');
  stepGrip(25, { combatBusy: false });
  assert.equal(gripSys.getStats().yielded, false, 'combatBusy=false must restore prop');
  assert.equal(gripSys.getStats().rootVisible, true, 'Restored prop must be visible');
  assert.equal(weaponHidden, true, 'Restored prop must re-hide avatar weapon');

  // 6E. Smooth dropProp() -> eases out cleanly to 0 DC
  assert.equal(gripSys.dropProp(), true);
  assert.equal(gripSys.isHolding(), false);
  stepGrip(3);
  assert.ok(gripSys.getStats().blend > 0.1 && gripSys.getStats().blend < 0.95, 'dropProp must ease out smoothly (no snap)');
  stepGrip(20);
  assert.equal(gripSys.getStats().rootVisible, false, 'Post-drop rootVisible MUST be false (0 DC)');
  assert.equal(gripSys.getStats().visibleMeshes, 0, 'Post-drop visibleMeshes MUST be 0 (0 DC)');
  assert.equal(weaponHidden, false, 'Post-drop avatar weapon MUST be restored');
  assert.equal(P.handSignR, null, 'Post-drop owned P.handSignR MUST clear to null');

  // 6F. All 6 expressible hand gestures + NaN dt resilience
  for (const g of HAND_GESTURE_PRESETS) {
    assert.equal(gripSys.setHandGesture(g, 0.5), true, `setHandGesture(${g}) must succeed`);
    stepGrip(2);
    assert.equal(P.handSignR, g, `setHandGesture(${g}) must write P.handSignR`);
  }
  gripSys.update(Number.NaN, Number.NaN, { avatar: mockAvatar, playerPos: { x: NaN, y: NaN, z: NaN }, speed: NaN, turnRate: NaN, night: NaN });
  assertObjectTreeFinite(gripSys.root, 'gripSys_NaN_resilience');

  // 6G. Clean idempotent dispose() -> 0 scene children belonging to gripSys
  scene.remove(avatarRoot);
  assert.equal(scene.children.length, 1, 'Scene should contain handGripPropsRoot before dispose()');
  gripSys.dispose();
  assert.equal(scene.children.length, 0, 'dispose() must detach root leaving 0 scene children');
  assert.equal(gripSys.getStats().disposed, true);
  gripSys.equipProp('lantern');
  gripSys.update(1 / 60, t + 1, { avatar: mockAvatar });
  gripSys.dispose();
  assert.equal(scene.children.length, 0, 'Post-dispose calls must be idempotent no-ops');

  console.log(
    `  PASS: All 10 props (1H+2H), pendulumSwing=${lanternSwingPeak.toFixed(3)}rad, heals=${JSON.stringify(heals)}, ` +
    `6 gestures, combatBusy yield/restore, smooth drop -> 0 DC, NaN safety & dispose() -> 0 scene children.`
  );
}

// The glass follows a real articulated palm throughout the sip. Rotate
// the root and vary the seat height to catch world/local-space mixups.
for (const fps of [30, 60, 120]) {
  const scene = new THREE.Scene();
  const root = new THREE.Group();
  scene.add(root);
  root.position.set(12, 2.4, -7);
  root.rotation.y = 1.35;
  const joint = (parent, x, y, z) => {
    const j = new THREE.Group();
    parent.add(j);
    j.position.set(x, y, z);
    return j;
  };
  const head = joint(root, 0, 1.57, 0);
  const sh = joint(root, -0.19, 1.39, 0);
  const el = joint(sh, 0, -0.31, 0);
  const hand = joint(el, 0, -0.26, 0);
  const palm = joint(hand, 0, -0.04, 0.01);
  const hero = { head, arm: [{ sh, el, hand }], getHandSocket: side => side === 'right' ? palm : null };
  const P = { pos: root.position, face: root.rotation.y, speed: 0 };
  const grip = createHandGripSystem({ THREE, scene, P });
  const context = { hero, playerPos: P.pos, playerFace: P.face };
  const tick = dt => {
    sh.rotation.set(0, 0, 0);
    el.rotation.set(0, 0, 0);
    grip.update(dt, 0, context);
  };
  grip.equipProp('water');
  for (let i = 0; i < fps; i++) tick(1 / fps);
  const cup = scene.getObjectByName('prop_water');
  const world = joint => joint.getWorldPosition(new THREE.Vector3());
  assert.ok(grip.useHeldProp());
  for (let i = 1; i <= fps * 2; i++) {
    root.position.y = 2.4 - Math.min(1, i / fps) * 0.28;
    tick(1 / fps);
    assert.ok(world(cup).distanceTo(world(palm)) < 0.018, 'glass stays in palm');
    assert.ok(Math.abs(world(hand).distanceTo(world(el)) - 0.26) < 1e-6);
    if (i === Math.round(fps * 0.86)) {
      const distance = world(cup).distanceTo(world(head));
      assert.ok(distance < 0.25 && distance > 0.13);
      const use = P.holdPose.useT;
      for (let n = 0; n < 60; n++) tick(0);
      assert.equal(P.holdPose.useT, use);
    }
  }
  assert.ok(world(cup).distanceTo(world(head)) > 0.4);
  grip.dispose();
}
console.log('PASS: sip contact, pause and lowering at 30/60/120 FPS');
console.log('\nALL WAVE 51 HAND GRIP & UNIVERSAL ARTICULATION TESTS PASSED!');
