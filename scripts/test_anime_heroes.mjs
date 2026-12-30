// node scripts/test_anime_heroes.mjs
// Wave 35..42 + Wave 48 + Wave 49 Verification Suite — Gojo Satoru (Form 1 & Shinjuku Form 2),
// Ryomen Sukuna (Form 1 & Chân Hình Form 2), Yonko Shanks, Young Gojo Satoru (Hoài Ngọc) & Son Goku (DBSZ):
//   1. Static, GitHub Allowlist & ANGLE/D3D11 Safety:
//      - 0 raw pow( AND 0 Math.pow( across anime_hero_skills.js, character_roster.js,
//        character_select.js & locomotion.js
//      - Vertex-vs-fragment GLSL varying type match + 0 raw pow( across ALL >= 20 live
//        ShaderMaterials in createAnimeHeroSkills (incl. animeLevitationHalo)
//      - .gitignore cleanly allows ALL 5 hero GLBs (Gojo F1/F2, Sukuna F1/F2, Shanks)
//        AND all 5 exist on disk (< 10 MB each, valid glTF binary header)
//      - anime_open_world_rpg.html, play.mjs, character_select.js & test-watch.mjs wire
//        Form 2 swap (#formToggleBtn, transformHeroForm, csFormSwitchBtn, formPairId/formTier),
//        world-freeze charge (worldFrozen, worldClockT, isWorldFrozen, getHeroChargeState,
//        getHeroFormState), anime_hero_skills.js, winglessFlight & window.__aw QA hooks
//   2. Real GLB Rig, Form 2, HD Visuals, Smooth Anatomy & Wingless Levitation (character_roster.js):
//      - 15 roster entries (5 featured anime legends) with reciprocal Form 1 <-> Form 2 pairing
//      - Load ALL 5 real anime hero GLBs via loadAvatarModel with vendored Three.js r170 GLTFLoader:
//        * Gojo F1 (1.84m), Sukuna F1 (1.88m), Sukuna Form 2 (1.90m): 19-bone anatomical auto-rig
//          skinWeights, upright +Z, arms dropped, grounded sit/lie/sleep/crawl (minFootY near 0),
//          distinct walk/run/sprint, punch, wingless levitation, 0 NaN, clean dispose()
//        * Gojo Shinjuku Form 2 (1.86m): 162-bone Rigify bind-pose recovery, orbsVisible===false
//          on ALL non-skill/preview postures and true on active skills, smooth finite updateGLB
//          across idle/walk/run/sprint/jump/punch/sit/lie/sleep/crawl/fly/heroSkill + applyPreviewPose,
//          grounded sit (minFootY near 0), 0 NaN, clean dispose()
//        * Shanks (1.88m): 61-bone + 31-clip controller, 1-face visibility, weapon01+02,
//          world_joint_04 lock < 0.05m, grounded postures, walk/run, wingless levitation
//   3. All 15 Canon Skills, Multi-Second World-Freeze Charge, 3 Domains, Camera & Form Transform FX:
//      - All 15 skills have multi-second dur, freezeDur > 0, every hitTime > freezeDur, chant text
//      - isWorldFrozen() true during 0..freezeDur, flips false at freezeDur / clear() / dodge-cancel
//      - getChargeState() progresses smoothly 0 -> 1 (zero-GC), triggerFormTransformFX settles to 0 DC
//      - sampleHeroCutsceneCamera C2 smooth curves for all 7 major + 8 minor skills
//      - updateLevitationFX, 30/60/120 FPS VFX stress sweep, 3 post-freeze domains, sampleAnimeHeroPose
//   4. Locomotion Cutscene Camera, Post-Freeze Warp, Posture Crossfade, Wingless Levitation & Flight FX.

import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import { readFile } from 'node:fs/promises';
import { registerHooks } from 'node:module';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const SCRIPT_DIR = path.dirname(fileURLToPath(import.meta.url));
const ROOT_DIR = path.resolve(SCRIPT_DIR, '..');

// Minimal browser stubs so vendored Three.js r170 GLTFLoader parses real untouched GLB files in Node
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
  applyPreviewPose,
  disposeAvatarHandle,
  enhanceAnimeHeroVisuals,
} = await import('../src/world/character_roster.js');
const {
  ANIME_HERO_SKILL_SETS,
  ANIME_HERO_SKILL_MAP,
  sampleAnimeHeroPose,
  sampleHeroCutsceneCamera,
  createAnimeHeroSkills,
} = await import('../src/world/anime_hero_skills.js');
const { createLocomotionController } = await import('../src/world/locomotion.js');
const { createFlightFX } = await import('../src/world/flight_fx.js');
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
  'lLegX', 'lLegY', 'lLegZ', 'lKnee', 'lFoot',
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
  'leftLittleProximal', 'leftLittleIntermediate', 'leftLittleDistal',
];

const PREVIEW_POSES = ['idle', 'ready', 'wave', 'dance'];

/**
 * Find ANY raw `pow(` OR `Math.pow(` call outside single-line/block comments.
 * Zero tolerance for ANGLE/D3D11 WebGL2 safety.
 */
function findAnyPowCalls(source) {
  const hits = [];
  // Strip block comments and line comments while preserving line count
  const stripped = source
    .replace(/\/\*[\s\S]*?\*\//g, (m) => m.replace(/[^\n]/g, ' '))
    .replace(/\/\/[^\n]*/g, (m) => ' '.repeat(m.length));
  const re = /\b(?:Math\s*\.\s*)?pow\s*\(/g;
  let m;
  while ((m = re.exec(stripped)) !== null) {
    const lineNo = stripped.slice(0, m.index).split('\n').length;
    const snippet = source.slice(Math.max(0, m.index - 20), m.index + 44).replace(/\s+/g, ' ');
    hits.push({ lineNo, snippet });
  }
  return hits;
}

/** Parse GLSL varying declarations: `varying [precision] <type> <name>;` */
function parseGLSLVaryings(glsl) {
  const map = new Map();
  const clean = String(glsl || '')
    .replace(/\/\*[\s\S]*?\*\//g, ' ')
    .replace(/\/\/[^\n]*/g, '');
  const re = /\bvarying\s+(?:(?:highp|mediump|lowp)\s+)?(float|vec2|vec3|vec4|mat2|mat3|mat4|int|ivec2|ivec3|ivec4)\s+([A-Za-z_]\w*)\s*;/g;
  let m;
  while ((m = re.exec(clean)) !== null) {
    map.set(m[2], m[1]);
  }
  return map;
}

function assertObjectTreeFinite(root, label) {
  assert.ok(root, `Expected Object3D root for ${label}`);
  root.updateMatrixWorld(true);
  let count = 0;
  root.traverse((obj) => {
    count++;
    for (let i = 0; i < 16; i++) {
      assert.ok(
        Number.isFinite(obj.matrixWorld.elements[i]),
        `Non-finite matrixWorld[${i}] on "${obj.name || obj.type}" (${label})`
      );
    }
    if (obj.position) {
      assert.ok(
        Number.isFinite(obj.position.x) && Number.isFinite(obj.position.y) && Number.isFinite(obj.position.z),
        `Non-finite position on "${obj.name || obj.type}" (${label})`
      );
    }
    if (obj.rotation) {
      assert.ok(
        Number.isFinite(obj.rotation.x) && Number.isFinite(obj.rotation.y) && Number.isFinite(obj.rotation.z),
        `Non-finite rotation on "${obj.name || obj.type}" (${label})`
      );
    }
    if (obj.quaternion) {
      assert.ok(
        Number.isFinite(obj.quaternion.x) && Number.isFinite(obj.quaternion.y) &&
        Number.isFinite(obj.quaternion.z) && Number.isFinite(obj.quaternion.w),
        `Non-finite quaternion on "${obj.name || obj.type}" (${label})`
      );
    }
    if (obj.scale) {
      assert.ok(
        Number.isFinite(obj.scale.x) && Number.isFinite(obj.scale.y) && Number.isFinite(obj.scale.z),
        `Non-finite scale on "${obj.name || obj.type}" (${label})`
      );
    }
  });
  return count;
}

/** Real GLTFLoader reading actual .glb files directly from disk with zero JSON mutation. */
class RealDiskGLTFLoader extends GLTFLoader {
  async loadAsync(url) {
    const rel = decodeURIComponent(String(url || '').replace(/^\.\//, ''));
    const fullPath = path.resolve(ROOT_DIR, rel);
    assert.ok(fullPath.startsWith(ROOT_DIR + path.sep), `GLB path escapes workspace: ${fullPath}`);
    const buf = await readFile(fullPath);
    const ab = buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength);
    return this.parseAsync(ab, '');
  }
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
  base.position.set(0, 0.14, 0.01);
  const tip = new THREE.Object3D();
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
  const gliderRoot = new THREE.Group();
  gliderRoot.name = 'mockGliderRoot';
  chest.add(gliderRoot);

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
    glider: { root: gliderRoot },
    scarf: {
      tailL: makeScarfChain(),
      tailR: makeScarfChain(),
    },
  };
}

function createMockVRM() {
  const vrmScene = new THREE.Group();
  const hb = {};
  for (const name of VRM_BONE_NAMES) {
    const b = new THREE.Object3D();
    b.name = name;
    vrmScene.add(b);
    hb[name] = b;
  }
  const exprValues = { blink: 0, angry: 0, aa: 0, sad: 0, happy: 0, joy: 0 };
  const swordMount = new THREE.Group();
  const sayaMount = new THREE.Group();
  hb.rightHand.add(swordMount);
  hb.hips.add(sayaMount);

  return {
    kind: 'vrm',
    entry: { id: 'kaito-vrm', hideKaitoGear: false },
    sgn: 1,
    baseY: 0,
    hb,
    swordMount,
    sayaMount,
    blinkT: 99,
    blinkP: 0,
    expr: { angry: 0, aa: 0, sorrow: 0, joy: 0 },
    vrm: {
      scene: vrmScene,
      expressionManager: {
        getExpression: (nm) => (Object.prototype.hasOwnProperty.call(exprValues, nm) ? { name: nm } : null),
        setValue: (nm, val) => { exprValues[nm] = val; },
      },
      lookAt: {},
      springBoneManager: { joints: [], reset() {} },
      update(dt) {
        assert.ok(Number.isFinite(dt) && dt > 0 && dt <= 1 / 29, `VRM update dt out of range: ${dt}`);
      },
    },
  };
}

function poseFeatureDistance(a, b) {
  let sumSq = 0;
  for (const k of AP_CHANNELS) {
    const d = (a[k] || 0) - (b[k] || 0);
    sumSq += d * d;
  }
  return Math.sqrt(sumSq);
}

/* ============================================================================
 * PART 1: STATIC, GITHUB ALLOWLIST & ANGLE/D3D11 SAFETY
 * ==========================================================================*/
console.log('--- PART 1: Static, GitHub Allowlist & ANGLE/D3D11 Safety ---');
const glbSizesMB = {};
{
  const powAuditFiles = [
    'src/world/anime_hero_skills.js',
    'src/world/character_roster.js',
    'src/world/hero_deformation.js',
    'src/world/character_select.js',
    'src/world/locomotion.js',
  ];
  for (const rel of powAuditFiles) {
    const src = await readFile(path.join(ROOT_DIR, rel), 'utf8');
    const hits = findAnyPowCalls(src);
    assert.equal(
      hits.length,
      0,
      `${rel} must have 0 raw pow( and 0 Math.pow( calls, found ${hits.length}: ${JSON.stringify(hits)}`
    );
  }

  // Verify .gitignore allowlist & real GLB files on disk (< 10 MB each, valid glTF binary header)
  const gitignoreSrc = await readFile(path.join(ROOT_DIR, '.gitignore'), 'utf8');
  const requiredGlbs = [
    'models/sukuna.glb',
    'models/freefire_new_gojo_coal_model.glb',
    'models/satoru_gojo_shinjuku_battle_version__jjk.glb',
    'models/ryomen_sukuna_from_jujutsu_kaisen.glb',
    'models/one_piece_bounty_rush_shanks_yonko.glb',
    'models/young_gojo_satoru_-_jujutsu_kaisen_ridho.mnf.glb',
    'models/dbsz_cc_goku_base.glb',
  ];
  for (const rel of requiredGlbs) {
    assert.match(
      gitignoreSrc,
      new RegExp(`^!${rel.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\r?$`, 'm'),
      `.gitignore must cleanly allow !${rel}`
    );
    const full = path.join(ROOT_DIR, rel);
    assert.ok(fs.existsSync(full), `Required GLB missing on disk: ${full}`);
    const st = fs.statSync(full);
    assert.ok(st.isFile() && st.size > 1024, `Invalid GLB file size at ${full}: ${st.size} B`);
    const mb = st.size / (1024 * 1024);
    assert.ok(mb < 10.0, `GLB ${rel} must be < 10 MB, got ${mb.toFixed(2)} MB`);
    glbSizesMB[path.basename(rel)] = mb;

    const fd = fs.openSync(full, 'r');
    const hdr = Buffer.alloc(4);
    fs.readSync(fd, hdr, 0, 4, 0);
    fs.closeSync(fd);
    assert.equal(hdr.toString('utf8'), 'glTF', `${rel}: expected binary 'glTF' magic header`);
  }

  // Double-check with `git check-ignore` when inside a Git repository
  if (fs.existsSync(path.join(ROOT_DIR, '.git'))) {
    let ignoredOutput = '';
    try {
      ignoredOutput = execFileSync('git', ['check-ignore', ...requiredGlbs], {
        cwd: ROOT_DIR,
        encoding: 'utf8',
        stdio: ['ignore', 'pipe', 'pipe'],
      }).trim();
    } catch (err) {
      // Exit code 1 means NONE of the paths are ignored — expected!
      ignoredOutput = (err.stdout || '').toString().trim();
    }
    assert.equal(ignoredOutput, '', `.gitignore must NOT ignore new hero GLBs, but git ignored: ${ignoredOutput}`);
    const trackedList = execFileSync('git', ['ls-files', '--cached', '--others', '--exclude-standard', ...requiredGlbs], {
      cwd: ROOT_DIR,
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'pipe'],
    }).split(/\r?\n/).map((s) => s.trim()).filter(Boolean);
    for (const rel of requiredGlbs) {
      assert.ok(trackedList.includes(rel), `git ls-files (push-github.mjs) must include ${rel}, got: ${JSON.stringify(trackedList)}`);
    }
  }

  // Verify HTML, play.mjs & test-watch.mjs wiring
  const htmlSrc = await readFile(path.join(ROOT_DIR, 'anime_open_world_rpg.html'), 'utf8');
  const playSrc = await readFile(path.join(ROOT_DIR, 'play.mjs'), 'utf8');
  const watchSrc = await readFile(path.join(ROOT_DIR, 'test-watch.mjs'), 'utf8');
  const selectSrc = await readFile(path.join(ROOT_DIR, 'src/world/character_select.js'), 'utf8');

  assert.match(
    htmlSrc,
    /from\s+['"]\.\/src\/world\/anime_hero_skills\.js['"]/,
    'anime_open_world_rpg.html must import ./src/world/anime_hero_skills.js'
  );
  assert.match(htmlSrc, /function\s+syncHeroSkillBar\s*\(/, 'HTML must implement syncHeroSkillBar(entry)');
  assert.match(htmlSrc, /\bsyncHeroSkillBar\s*\(/, 'HTML must invoke syncHeroSkillBar(...)');
  assert.match(htmlSrc, /\bhideKaitoGear\b/, 'HTML must wire hideKaitoGear');
  assert.match(htmlSrc, /createAnimeHeroSkills\s*\(/, 'HTML must instantiate createAnimeHeroSkills(...)');
  // Wave 36 HTML wiring: P.winglessFlight, updateLevitationFX, getLevitationState & hiding hero.glider when wingless
  assert.match(htmlSrc, /\bwinglessFlight\s*:\s*false\b/, 'HTML must initialize P.winglessFlight = false');
  assert.match(htmlSrc, /\bP\.winglessFlight\s*=/, 'HTML must sync P.winglessFlight on character change');
  assert.match(htmlSrc, /\banimeHeroSkills\.updateLevitationFX\s*\(/, 'HTML must call animeHeroSkills.updateLevitationFX(...)');
  assert.match(
    htmlSrc,
    /function\s+updateWindGlider\s*\([\s\S]{0,240}?if\s*\(\s*P\.winglessFlight\s*\)\s*\{\s*g\.root\.visible\s*=\s*false\s*;\s*return\s*;\s*\}/,
    'HTML updateWindGlider must hide hero.glider when P.winglessFlight is true'
  );
  assert.match(
    htmlSrc,
    /hero\.glider\.root\.visible\s*=\s*false/,
    'HTML must explicitly hide hero.glider.root when wingless'
  );
  assert.match(htmlSrc, /\bwingless\s*=\s*!!\s*P\.winglessFlight\b/, 'HTML must forward wingless flag into flightFX.update');

  // Wave 37 HTML wiring: Form 2 toggle button, transformHeroForm, true outside-world time-freeze & cinema HUD suppression
  assert.match(htmlSrc, /id=['"]formToggleBtn['"]/, 'HTML must declare #formToggleBtn');
  assert.match(htmlSrc, /async\s+function\s+transformHeroForm\s*\(/, 'HTML must implement async transformHeroForm(...)');
  assert.match(htmlSrc, /\bworldClockT\b/, 'HTML must track monotonic worldClockT');
  assert.match(htmlSrc, /\bworldFrozen\b/, 'HTML must compute worldFrozen from animeHeroSkills.isWorldFrozen()');
  assert.match(
    htmlSrc,
    /body\.aw-hero-cast[\s\S]{0,400}?#formToggleBtn/,
    'HTML body.aw-hero-cast CSS must suppress #formToggleBtn during anime skill cutscenes'
  );
  assert.match(
    htmlSrc,
    /body\.aw-hero-cast[\s\S]{0,400}?#target/,
    'HTML body.aw-hero-cast CSS must suppress #target during anime skill cutscenes'
  );
  assert.match(
    htmlSrc,
    /body\.aw-hero-cast[\s\S]{0,400}?#genshinComboHud/,
    'HTML body.aw-hero-cast CSS must suppress #genshinComboHud during anime skill cutscenes'
  );
  const skillsSrc = await readFile(path.join(ROOT_DIR, 'src/world/anime_hero_skills.js'), 'utf8');
  assert.match(
    skillsSrc,
    /body\.aw-hero-cast\s*:is\([\s\S]{0,400}?#formToggleBtn[\s\S]{0,400}?#target[\s\S]{0,400}?#combo/,
    'anime_hero_skills.js body.aw-hero-cast CSS must suppress #formToggleBtn, #target, and #combo'
  );

  const awIdx = htmlSrc.indexOf('window.__aw');
  assert.ok(awIdx >= 0, 'HTML must expose window.__aw');
  const awSlice = htmlSrc.slice(awIdx);
  for (const hook of [
    'animeHeroSkills',
    'castHeroSkill',
    'getActiveHeroSkillSet',
    'getAnimeSkillsStats',
    'getActiveDomain',
    'getLevitationState',
    'transformHeroForm',
    'isWorldFrozen',
    'getHeroChargeState',
    'getHeroFormState',
    'getHeroCombatStyle',
    'triggerDash',
    'getHeroSpeedForceStats',
    'getAnimeRunStats',
    'getHeroVisualQualityStats',
    'getHeroKickTeleportStats',
    'getWave48HeroStats',
  ]) {
    assert.match(awSlice, new RegExp(`\\b${hook}\\b`), `HTML must expose window.__aw.${hook}`);
  }
  {
    const idxGenshinW48 = awSlice.indexOf('getGenshinStats');
    const idxW48 = awSlice.indexOf('getWave48HeroStats');
    assert.ok(
      idxGenshinW48 >= 0 && idxW48 > idxGenshinW48,
      'HTML must expose window.__aw.getWave48HeroStats strictly AFTER getGenshinStats'
    );
    assert.match(htmlSrc, /\bygojo_teleport\b/, 'HTML must wire ygojo_teleport');
    assert.match(htmlSrc, /\bgoku_instant_transmission\b/, 'HTML must wire goku_instant_transmission');
    assert.match(htmlSrc, /\bHERO_BRAWLER_CONFIG\b/, 'HTML must wire HERO_BRAWLER_CONFIG');
  }

  // Wave 41 Static Checks:
  // 1) character_roster.js computeSoleMinY must NOT call root.updateMatrixWorld(true) per frame,
  //    and MAPPA anime_hero_cel_v6 + anime_ink_outline_v2 must be present.
  {
    const rosterSrc = await readFile(path.join(ROOT_DIR, 'src/world/character_roster.js'), 'utf8');
    assert.match(rosterSrc, /anime_hero_cel_v6/, 'character_roster.js must implement MAPPA anime_hero_cel_v6');
    assert.match(rosterSrc, /anime_ink_outline_v2/, 'character_roster.js must implement anime_ink_outline_v2');
    const extractFnBody = (src, fnDecl) => {
      const start = src.indexOf(fnDecl);
      assert.ok(start >= 0, `Could not locate "${fnDecl}" in character_roster.js`);
      const braceStart = src.indexOf('{', start);
      assert.ok(braceStart >= 0, `Could not locate opening brace for "${fnDecl}"`);
      let depth = 0;
      for (let i = braceStart; i < src.length; i++) {
        if (src[i] === '{') depth++;
        else if (src[i] === '}') {
          depth--;
          if (depth === 0) return src.slice(start, i + 1);
        }
      }
      assert.fail(`Unclosed function body for "${fnDecl}"`);
    };
    const soleFnBody = extractFnBody(rosterSrc, 'function computeSoleMinY(');
    assert.doesNotMatch(
      soleFnBody,
      /updateMatrixWorld\s*\(/,
      'character_roster.js computeSoleMinY must NOT call root.updateMatrixWorld(true) per frame!'
    );
    const walkSoleBody = extractFnBody(rosterSrc, 'function walkSolePointToMotion(');
    assert.doesNotMatch(
      walkSoleBody,
      /updateMatrixWorld\s*\(/,
      'character_roster.js walkSolePointToMotion must NOT call updateMatrixWorld per frame!'
    );
  }

  // 2) anime_open_world_rpg.html Wave 41 wiring & 0 pow( slice audit:
  //    getHeroVisualQualityStats strictly after getGenshinStats, heroFillLight, heroRimLight,
  //    receiveShadow=false for anime GLB heroes, spike-proof smoothFrameDt/resetFrameDt
  {
    const idxGenshin = awSlice.indexOf('getGenshinStats');
    const idxHeroVis = awSlice.indexOf('getHeroVisualQualityStats');
    assert.ok(idxGenshin >= 0 && idxHeroVis > idxGenshin, 'HTML must expose getHeroVisualQualityStats strictly AFTER getGenshinStats');
    assert.match(
      awSlice,
      /getHeroVisualQualityStats\s*:\s*\(\s*\)\s*=>\s*\(\{[\s\S]*?\bfps\b[\s\S]*?\bdrawCalls\b[\s\S]*?\bcamFov\b[\s\S]*?\bspeed\b[\s\S]*?\bposeDebug\b/,
      'HTML window.__aw.getHeroVisualQualityStats must report fps, drawCalls, camFov, speed & poseDebug'
    );
    assert.match(htmlSrc, /\bconst\s+heroFillLight\s*=\s*new\s+THREE\.PointLight\s*\(/, 'HTML must create heroFillLight PointLight');
    assert.match(htmlSrc, /\bconst\s+heroRimLight\s*=\s*new\s+THREE\.PointLight\s*\(/, 'HTML must create heroRimLight PointLight');
    assert.match(htmlSrc, /function\s+updateHeroAnimeLights\s*\(/, 'HTML must define updateHeroAnimeLights(...)');
    assert.match(
      htmlSrc,
      /if\s*\(\s*avatar\.kind\s*===\s*'glb'\s*&&\s*target\.skillProfile\s*\)\s*\{[\s\S]{0,220}?receiveShadow\s*=\s*false/,
      'HTML must disable receiveShadow=false on active anime GLB heroes'
    );
    assert.match(htmlSrc, /function\s+resetFrameDt\s*\(/, 'HTML must define resetFrameDt()');
    assert.match(htmlSrc, /function\s+smoothFrameDt\s*\(/, 'HTML must define smoothFrameDt(raw)');

    const w41HtmlSlices = [
      { label: 'HTML Wave 41 heroFillLight/heroRimLight/updateHeroAnimeLights', idx: htmlSrc.indexOf('const heroFillLight'), len: 1850 },
      { label: 'HTML Wave 41 anime GLB receiveShadow=false', idx: htmlSrc.indexOf("avatar.kind==='glb'"), len: 420 },
      { label: 'HTML Wave 41 smoothFrameDt/resetFrameDt', idx: htmlSrc.indexOf('function resetFrameDt'), len: 950 },
      { label: 'HTML Wave 41 getHeroVisualQualityStats', idx: htmlSrc.indexOf('getHeroVisualQualityStats'), len: 450 },
    ];
    for (const sl of w41HtmlSlices) {
      assert.ok(sl.idx >= 0, `Could not locate ${sl.label} in anime_open_world_rpg.html`);
      const hits = findAnyPowCalls(htmlSrc.slice(sl.idx, sl.idx + sl.len));
      assert.equal(hits.length, 0, `${sl.label} must have 0 raw pow(/Math.pow(, found: ${JSON.stringify(hits)}`);
    }
  }

  // 3) character_select.js Wave 41 Studio 3-point lighting & resolveStudioRimPalette
  assert.match(selectSrc, /function\s+resolveStudioRimPalette\s*\(/, 'character_select.js must define resolveStudioRimPalette(entry)');
  assert.match(selectSrc, /resolveStudioRimPalette\s*\(\s*activeEntry\s*\)/, 'character_select.js must invoke resolveStudioRimPalette');
  assert.match(selectSrc, /hemiLight\s*=\s*new\s+THREE\.HemisphereLight\s*\(/, 'character_select.js must configure Studio hemiLight');
  assert.match(selectSrc, /keyLight\s*=\s*new\s+THREE\.DirectionalLight\s*\(/, 'character_select.js must configure Studio keyLight');
  assert.match(selectSrc, /fillLight\s*=\s*new\s+THREE\.DirectionalLight\s*\(/, 'character_select.js must configure Studio fillLight');
  assert.match(selectSrc, /rimLight\s*=\s*new\s+THREE\.DirectionalLight\s*\(/, 'character_select.js must configure Studio rimLight');
  assert.match(selectSrc, /accentPoint\s*=\s*new\s+THREE\.PointLight\s*\(/, 'character_select.js must configure Studio rear rim accentPoint');
  assert.match(selectSrc, /toneMappingExposure\s*=\s*0\.96\b/, 'character_select.js must calibrate ACESFilmic toneMappingExposure = 0.96');

  // Wave 40 HTML Telemetry & High-Speed Footstep Sparks Static Checks
  assert.match(
    awSlice,
    /getGenshinStats[\s\S]*getAnimeRunStats\s*:\s*\(\s*\)\s*=>\s*\(\{[\s\S]*?\bspeed\b[\s\S]*?\bwalkMode\b[\s\S]*?\bsprinting\b[\s\S]*?\bcamFov\b[\s\S]*?\bposeDebug\b/,
    'HTML must expose window.__aw.getAnimeRunStats after getGenshinStats with speed/walkMode/sprinting/camFov/poseDebug'
  );
  assert.match(
    htmlSrc,
    /if\s*\(\s*!worldFrozen\s*&&\s*!paused\s*&&\s*!P\.dead\s*&&\s*!storyBusy\s*&&\s*P\.grounded\s*&&\s*!P\.swimming\s*&&\s*P\.posture\s*===\s*'stand'\s*&&\s*P\.speed\s*>\s*9\.6\s*&&\s*\(\s*P\.heroProfile\s*===\s*'gojo'\s*\|\|\s*P\.heroProfile\s*===\s*'sukuna'\s*\|\|\s*P\.heroProfile\s*===\s*'shanks'\s*\)\s*\)\s*\{[\s\S]{0,420}?animeRunFxT[\s\S]{0,420}?burst\s*\([^)]+,[^)]+,[^)]+,[^)]+,[^)]+,[^)]+,[^)]+\)/,
    'HTML must include the guarded Wave 40 high-speed footstep sparks block (speed>9.6, gojo/sukuna/shanks, animeRunFxT, 7-arg burst)'
  );
  {
    const runFxIdx = htmlSrc.indexOf('P.speed>9.6');
    assert.ok(runFxIdx >= 0, 'Could not locate Wave 40 high-speed footstep sparks guard in anime_open_world_rpg.html');
    const runFxSlice = htmlSrc.slice(Math.max(0, runFxIdx - 160), runFxIdx + 640);
    const w40HtmlPowHits = findAnyPowCalls(runFxSlice);
    assert.equal(
      w40HtmlPowHits.length,
      0,
      `Wave 40 HTML high-speed footstep sparks block must have 0 raw pow(/Math.pow(, found: ${JSON.stringify(w40HtmlPowHits)}`
    );
  }

  // Wave 39 + Wave 42 HTML Wiring & Static Checks (Sonic Dash, 6-Hit Punch+Kick Durations, Teleportation & QA Hooks)
  assert.match(
    htmlSrc,
    /\bHERO_JJK_STD_DURS\s*=\s*\[\s*0\.21\s*,\s*0\.23\s*,\s*0\.30\s*,\s*0\.36\s*,\s*0\.32\s*,\s*0\.40\s*\]/,
    'HTML must define 6-entry HERO_JJK_STD_DURS=[0.21,0.23,0.30,0.36,0.32,0.40]'
  );
  assert.match(
    htmlSrc,
    /\bHERO_BRAWLER_DURS\s*=\s*\[\s*0\.19\s*,\s*0\.21\s*,\s*0\.28\s*,\s*0\.34\s*,\s*0\.30\s*,\s*0\.38\s*\]/,
    'HTML must define 6-entry HERO_BRAWLER_DURS=[0.19,0.21,0.28,0.34,0.30,0.38]'
  );
  assert.match(htmlSrc, /\btriggerHeroDashFX\b/, 'HTML must wire animeHeroSkills.triggerHeroDashFX');
  assert.match(htmlSrc, /function\s+computeSafeTeleportDest\s*\(/, 'HTML must define computeSafeTeleportDest(...)');
  assert.match(htmlSrc, /LIÊN HOÀN CƯỚC/, 'HTML must include LIÊN HOÀN CƯỚC Hit 5 Black Flash finisher kick callout');
  assert.match(
    htmlSrc,
    /if\s*\(\s*keys\.Digit6\s*\)\s*\{\s*const\s+s\s*=\s*getHeroSkillBySlot\s*\(\s*7\s*\)\s*;\s*if\s*\(\s*s\s*\)\s*castHeroSkill\s*\(\s*s\.id\s*\)\s*;\s*\}/,
    'HTML must dispatch Digit6 to hero skill slot 7 (gojo_teleport / sukuna_teleport)'
  );
  {
    const idxGenshinW42 = awSlice.indexOf('getGenshinStats');
    const idxKickTp = awSlice.indexOf('getHeroKickTeleportStats');
    assert.ok(
      idxGenshinW42 >= 0 && idxKickTp > idxGenshinW42,
      'HTML must expose window.__aw.getHeroKickTeleportStats strictly AFTER getGenshinStats'
    );
    assert.match(
      awSlice,
      /getHeroKickTeleportStats\s*:\s*\(\s*\)\s*=>\s*\(\{[\s\S]*?\bcombo\b[\s\S]*?\bsk7Visible\b[\s\S]*?\bteleportSkillId\b[\s\S]*?\bpos\b[\s\S]*?\bface\b[\s\S]*?\bposeDebug\b[\s\S]*?\bfxStats\b/,
      'HTML window.__aw.getHeroKickTeleportStats must report combo, sk7Visible, teleportSkillId, pos, face, poseDebug & fxStats'
    );
    const awAssignIdx = htmlSrc.indexOf('window.__aw=Object.assign');
    const w39HtmlSlices = [
      { label: 'HTML Wave 42 computeSafeTeleportDest', idx: htmlSrc.indexOf('function computeSafeTeleportDest'), len: 3600 },
      { label: 'HTML HERO_JJK_STD_DURS..startAttack', idx: htmlSrc.indexOf('HERO_JJK_STD_DURS'), len: 2200 },
      { label: 'HTML Wave 42 castHeroSkill/triggerHeroSkillHit teleport', idx: htmlSrc.indexOf("id==='gojo_teleport'"), len: 2400 },
      { label: 'HTML Wave 42 Digit6 & LIÊN HOÀN CƯỚC', idx: htmlSrc.indexOf('if(keys.Digit6)'), len: 1800 },
      { label: 'HTML onDash->triggerHeroDashFX', idx: htmlSrc.indexOf('triggerHeroDashFX'), len: 500 },
      { label: 'HTML window.__aw Wave 39-42 hooks', idx: awAssignIdx, len: htmlSrc.length - awAssignIdx },
    ];
    for (const sl of w39HtmlSlices) {
      assert.ok(sl.idx >= 0, `Could not locate ${sl.label} in anime_open_world_rpg.html`);
      const hits = findAnyPowCalls(htmlSrc.slice(sl.idx, sl.idx + sl.len));
      assert.equal(hits.length, 0, `${sl.label} must have 0 raw pow(/Math.pow(, found: ${JSON.stringify(hits)}`);
    }
  }

  // Wave 38 HTML & Studio Brawler Wiring Static Checks
  assert.match(htmlSrc, /\bP\.combatStyle\b/, 'HTML must wire P.combatStyle');
  assert.match(htmlSrc, /HẮC THIỂM/, 'HTML must include HẮC THIỂM Black Flash callout');
  assert.ok(
    /triggerHeroBasicFX[\s\S]{0,160}\{\s*combatStyle\b/.test(htmlSrc) ||
      (/const\s+_heroBasicFxOpts\s*=\s*\{\s*combatStyle\s*:/.test(htmlSrc) &&
        /_heroBasicFxOpts\.combatStyle\s*=/.test(htmlSrc) &&
        /triggerHeroBasicFX\?\.\([\s\S]{0,90}_heroBasicFxOpts\s*\)/.test(htmlSrc)),
    'HTML must pass combatStyle options into triggerHeroBasicFX'
  );
  assert.match(selectSrc, /cs-brawler-pill/, 'character_select.js must define/render .cs-brawler-pill');
  assert.match(selectSrc, /QUYỀN THUẬT/, 'character_select.js must render QUYỀN THUẬT brawler label');
  assert.match(selectSrc, /\bcombatStyle\b/, 'character_select.js must preserve combatStyle');
  assert.match(selectSrc, /\bbasicOrbIcon\b/, 'character_select.js must preserve basicOrbIcon');
  assert.match(selectSrc, /\bbasicOrbTitle\b/, 'character_select.js must preserve basicOrbTitle');

  // Verify Wave 36 exports exist
  assert.equal(typeof enhanceAnimeHeroVisuals, 'function', 'character_roster.js must export enhanceAnimeHeroVisuals');
  assert.equal(typeof sampleHeroCutsceneCamera, 'function', 'anime_hero_skills.js must export sampleHeroCutsceneCamera');

  assert.match(playSrc, /['"]anime_hero_skills\.js['"]/, 'play.mjs must register anime_hero_skills.js');
  assert.match(watchSrc, /\/src\/world\/anime_hero_skills\.js/, 'test-watch.mjs routes must include /src/world/anime_hero_skills.js');
  assert.match(watchSrc, /['"]anime_hero_skills\.js['"]/, 'test-watch.mjs requiredMods must include anime_hero_skills.js');
  for (const rel of requiredGlbs) {
    assert.ok(watchSrc.includes(`/${rel}`), `test-watch.mjs routes must include /${rel}`);
  }
  assert.match(selectSrc, /id:\s*['"]featured['"]/, 'character_select.js must include featured filter tab');
  assert.match(selectSrc, /signatureMoves/, 'character_select.js must support signatureMoves preview strip');
  assert.match(selectSrc, /\bformPairId\b/, 'character_select.js must preserve formPairId');
  assert.match(selectSrc, /\bformTier\b/, 'character_select.js must preserve formTier');
  assert.match(selectSrc, /csFormSwitchBtn/, 'character_select.js must render #csFormSwitchBtn Form 1<->2 switcher');

  // Verify live ShaderMaterials inside createAnimeHeroSkills: 0 raw pow( + 100% varying type match + 0 mat3(mat4)
  const auditScene = new THREE.Scene();
  const auditCam = new THREE.PerspectiveCamera(50, 16 / 9, 0.1, 1000);
  const auditSys = createAnimeHeroSkills({
    THREE,
    scene: auditScene,
    camera: auditCam,
    P: { pos: new THREE.Vector3(), face: 0 },
  });
  let shaderMatCount = 0;
  let varyingsVerified = 0;
  let foundLevHaloShader = false;
  const checkedMats = new Set();
  auditScene.traverse((obj) => {
    const mats = Array.isArray(obj.material) ? obj.material : (obj.material ? [obj.material] : []);
    for (const mat of mats) {
      if (!mat || !mat.isShaderMaterial || checkedMats.has(mat)) continue;
      checkedMats.add(mat);
      shaderMatCount++;
      if (obj.name === 'animeLevitationHalo') foundLevHaloShader = true;
      const vs = mat.vertexShader || '';
      const fsSrc = mat.fragmentShader || '';
      const vPow = findAnyPowCalls(vs);
      const fPow = findAnyPowCalls(fsSrc);
      assert.equal(vPow.length, 0, `ShaderMaterial on "${obj.name}" vertexShader has pow(: ${JSON.stringify(vPow)}`);
      assert.equal(fPow.length, 0, `ShaderMaterial on "${obj.name}" fragmentShader has pow(: ${JSON.stringify(fPow)}`);
      assert.ok(
        !/\bmat3\s*\(\s*(?:instanceMatrix|modelMatrix)\s*\)/.test(vs),
        `ShaderMaterial on "${obj.name}" vertexShader uses non-ES1 mat3(mat4) cast`
      );
      const vMap = parseGLSLVaryings(vs);
      const fMap = parseGLSLVaryings(fsSrc);
      for (const [vName, fType] of fMap.entries()) {
        assert.equal(
          vMap.get(vName),
          fType,
          `GLSL varying mismatch on "${obj.name}" for "${vName}": vertex=${vMap.get(vName)} vs fragment=${fType}`
        );
        varyingsVerified++;
      }
    }
  });
  assert.ok(shaderMatCount >= 20, `Expected >= 20 live ShaderMaterials in createAnimeHeroSkills (incl. levitation halo), got ${shaderMatCount}`);
  assert.equal(foundLevHaloShader, true, 'createAnimeHeroSkills must contain animeLevitationHalo ShaderMaterial');
  assert.equal(typeof auditSys.updateLevitationFX, 'function', 'createAnimeHeroSkills must expose updateLevitationFX(...)');
  assert.equal(typeof auditSys.isWorldFrozen, 'function', 'createAnimeHeroSkills must expose isWorldFrozen()');
  assert.equal(typeof auditSys.getChargeState, 'function', 'createAnimeHeroSkills must expose getChargeState()');
  assert.equal(typeof auditSys.triggerFormTransformFX, 'function', 'createAnimeHeroSkills must expose triggerFormTransformFX(...)');
  assert.equal(typeof auditSys.triggerHeroDashFX, 'function', 'createAnimeHeroSkills must expose triggerHeroDashFX(...)');
  auditSys.dispose();
  assert.equal(auditScene.children.length, 0, 'Audit createAnimeHeroSkills.dispose() must leave 0 scene children');

  console.log(
    `  PASS: 0 pow(/Math.pow( across ${powAuditFiles.length} modules; ${shaderMatCount} live ShaderMaterials verified (>=20 incl. levitation halo, ` +
    `${varyingsVerified} varyings 100% matched, 0 pow()); .gitignore + git ls-files + 7 GLBs OK ` +
    `(gojo1=${glbSizesMB['freefire_new_gojo_coal_model.glb'].toFixed(2)}MB, ` +
    `gojo2=${glbSizesMB['satoru_gojo_shinjuku_battle_version__jjk.glb'].toFixed(2)}MB, ` +
    `sukuna1=${glbSizesMB['sukuna.glb'].toFixed(2)}MB, ` +
    `sukuna2=${glbSizesMB['ryomen_sukuna_from_jujutsu_kaisen.glb'].toFixed(2)}MB, ` +
    `shanks=${glbSizesMB['one_piece_bounty_rush_shanks_yonko.glb'].toFixed(2)}MB, ` +
    `youngGojo=${glbSizesMB['young_gojo_satoru_-_jujutsu_kaisen_ridho.mnf.glb'].toFixed(2)}MB, ` +
    `goku=${glbSizesMB['dbsz_cc_goku_base.glb'].toFixed(2)}MB < 10MB); ` +
    `HTML (Form 2 toggle, worldFrozen/worldClockT, winglessFlight, Wave 48 hooks) / character_select.js / play.mjs / test-watch.mjs wiring 100% verified.`
  );
}

/* ============================================================================
 * PART 2: REAL GLB RIG & ORIENTATION VERIFICATION (character_roster.js)
 * ==========================================================================*/
console.log('--- PART 2: Real GLB Rig & Orientation Verification (character_roster.js) ---');
const rigSummary = {};
{
  assert.equal(CHARACTER_ROSTER.length, 17, `Expected 17 CHARACTER_ROSTER entries, got ${CHARACTER_ROSTER.length}`);
  const gojoEntry = CHARACTER_ROSTER.find((e) => e.id === 'gojo-glb');
  const gojo2Entry = CHARACTER_ROSTER.find((e) => e.id === 'gojo-shinjuku-glb');
  const sukunaEntry = CHARACTER_ROSTER.find((e) => e.id === 'sukuna-glb');
  const sukuna2Entry = CHARACTER_ROSTER.find((e) => e.id === 'sukuna-form2-glb');
  const shanksEntry = CHARACTER_ROSTER.find((e) => e.id === 'shanks-glb');
  const youngGojoEntry = CHARACTER_ROSTER.find((e) => e.id === 'young-gojo-glb');
  const gokuEntry = CHARACTER_ROSTER.find((e) => e.id === 'goku-glb');
  assert.ok(
    gojoEntry && gojo2Entry && sukunaEntry && sukuna2Entry && shanksEntry && youngGojoEntry && gokuEntry,
    'CHARACTER_ROSTER must include gojo-glb, gojo-shinjuku-glb, sukuna-glb, sukuna-form2-glb, shanks-glb, young-gojo-glb, goku-glb'
  );
  assert.equal(CHARACTER_ROSTER.filter((e) => e.featured).length, 7, 'CHARACTER_ROSTER must have 7 featured Anime Legends');

  for (const e of [gojoEntry, gojo2Entry, sukunaEntry, sukuna2Entry, shanksEntry, youngGojoEntry, gokuEntry]) {
    assert.equal(e.hideKaitoGear, true, `${e.id}: hideKaitoGear must be true`);
    assert.equal(e.winglessFlight, true, `${e.id}: winglessFlight must be true`);
    assert.equal(e.featured, true, `${e.id}: featured must be true`);
    const expectedSigCount = e.id === 'shanks-glb' ? 5 : 6;
    assert.equal(e.signatureMoves?.length, expectedSigCount, `${e.id}: must expose ${expectedSigCount} signatureMoves`);
  }

  // Wave 48 metadata locks for Young Gojo & Son Goku
  assert.equal(youngGojoEntry.youngGojoRig, true, 'young-gojo-glb: youngGojoRig must be true');
  assert.equal(youngGojoEntry.skillProfile, 'young_gojo', 'young-gojo-glb: skillProfile must be young_gojo');
  assert.equal(youngGojoEntry.targetHeight, 1.90, 'young-gojo-glb: targetHeight must be 1.90');
  assert.equal(gokuEntry.gokuRig, true, 'goku-glb: gokuRig must be true');
  assert.equal(gokuEntry.skillProfile, 'goku', 'goku-glb: skillProfile must be goku');
  assert.equal(gokuEntry.targetHeight, 1.82, 'goku-glb: targetHeight must be 1.82');

  // Wave 37 Form 1 <-> Form 2 locked metadata & reciprocal pairing
  assert.equal(gojoEntry.formPairId, 'gojo-shinjuku-glb', 'gojo-glb: formPairId must point to gojo-shinjuku-glb');
  assert.equal(gojoEntry.formTier, 1, 'gojo-glb: formTier must be 1');
  assert.equal(gojoEntry.skillProfile, 'gojo', 'gojo-glb: skillProfile must be gojo');

  assert.equal(gojo2Entry.rigifyRig, true, 'gojo-shinjuku-glb: rigifyRig must be true');
  assert.equal(gojo2Entry.formPairId, 'gojo-glb', 'gojo-shinjuku-glb: formPairId must point to gojo-glb');
  assert.equal(gojo2Entry.formTier, 2, 'gojo-shinjuku-glb: formTier must be 2');
  assert.equal(gojo2Entry.winglessFlight, true, 'gojo-shinjuku-glb: winglessFlight must be true');
  assert.equal(gojo2Entry.skillProfile, 'gojo', 'gojo-shinjuku-glb: skillProfile must be gojo');
  assert.equal(gojo2Entry.featured, true, 'gojo-shinjuku-glb: featured must be true');

  assert.equal(sukunaEntry.formPairId, 'sukuna-form2-glb', 'sukuna-glb: formPairId must point to sukuna-form2-glb');
  assert.equal(sukunaEntry.formTier, 1, 'sukuna-glb: formTier must be 1');
  assert.equal(sukunaEntry.skillProfile, 'sukuna', 'sukuna-glb: skillProfile must be sukuna');

  assert.equal(sukuna2Entry.autoRig, true, 'sukuna-form2-glb: autoRig must be true');
  assert.equal(sukuna2Entry.formPairId, 'sukuna-glb', 'sukuna-form2-glb: formPairId must point to sukuna-glb');
  assert.equal(sukuna2Entry.formTier, 2, 'sukuna-form2-glb: formTier must be 2');
  assert.equal(sukuna2Entry.winglessFlight, true, 'sukuna-form2-glb: winglessFlight must be true');
  assert.equal(sukuna2Entry.skillProfile, 'sukuna', 'sukuna-form2-glb: skillProfile must be sukuna');
  assert.equal(sukuna2Entry.featured, true, 'sukuna-form2-glb: featured must be true');

  // Wave 38 + Wave 48: Brawler Roster Contract (Gojo F2, Sukuna F1, Young Gojo & Son Goku are brawlers; Gojo F1, Sukuna F2, Shanks & others remain non-brawler)
  for (const brawlerEntry of [gojo2Entry, sukunaEntry, youngGojoEntry, gokuEntry]) {
    assert.equal(brawlerEntry.combatStyle, 'brawler', `${brawlerEntry.id}: combatStyle must be 'brawler'`);
    assert.equal(brawlerEntry.basicOrbIcon, '👊', `${brawlerEntry.id}: basicOrbIcon must be '👊'`);
    assert.ok(
      typeof brawlerEntry.basicOrbTitle === 'string' && brawlerEntry.basicOrbTitle.trim().length > 0,
      `${brawlerEntry.id}: basicOrbTitle must be a non-empty string`
    );
  }
  for (const nonBrawler of [gojoEntry, sukuna2Entry, shanksEntry]) {
    assert.notEqual(nonBrawler.combatStyle, 'brawler', `${nonBrawler.id}: must remain non-brawler`);
  }
  const brawlerIds = CHARACTER_ROSTER.filter((e) => e.combatStyle === 'brawler').map((e) => e.id).sort();
  assert.deepEqual(
    brawlerIds,
    ['gojo-shinjuku-glb', 'goku-glb', 'sukuna-glb', 'young-gojo-glb'],
    `Expected strictly ['gojo-shinjuku-glb', 'goku-glb', 'sukuna-glb', 'young-gojo-glb'] as brawler roster entries, got ${JSON.stringify(brawlerIds)}`
  );

  // 2A. Verify 19-Bone Anatomical Auto-Skinned Gojo F1 (1.84m), Sukuna F1 (1.88m) & Sukuna Form 2 (1.90m)
  const autoRigSpecs = [
    {
      entry: gojoEntry,
      expectedH: 1.84,
      expectedYawFix: 0,
      skills: ['gojo_blue', 'gojo_red', 'gojo_purple', 'gojo_void', 'gojo_warp'],
    },
    {
      entry: sukunaEntry,
      expectedH: 1.88,
      expectedYawFix: Math.PI,
      skills: ['sukuna_dismantle', 'sukuna_cleave', 'sukuna_fuga', 'sukuna_shrine', 'sukuna_wcs'],
    },
    {
      entry: sukuna2Entry,
      expectedH: 1.90,
      expectedYawFix: null, // validated by upright +Z geometry & shoulder orientation
      skills: ['sukuna_dismantle', 'sukuna_cleave', 'sukuna_fuga', 'sukuna_shrine', 'sukuna_wcs'],
    },
  ];

  for (const spec of autoRigSpecs) {
    const { entry, expectedH, skills } = spec;
    const handle = await loadAvatarModel({ THREE, GLTFLoader: RealDiskGLTFLoader }, entry);
    const hostScene = new THREE.Scene();
    hostScene.add(handle.root);

    assert.equal(handle.kind, 'glb', `${entry.id}: expected handle.kind === 'glb'`);
    assert.ok(handle.autoRig, `${entry.id}: expected 19-bone autoRig object`);
    assert.equal(handle.autoRig.bones.length, 19, `${entry.id}: expected exactly 19 bones, got ${handle.autoRig.bones.length}`);
    assert.ok(handle.autoRig.skinnedMeshes.length >= 1, `${entry.id}: expected >= 1 SkinnedMesh`);
    if (spec.expectedYawFix !== null) {
      assert.ok(
        Math.abs(handle.autoRig.yawFix - spec.expectedYawFix) < 0.05,
        `${entry.id}: expected yawFix ≈ ${spec.expectedYawFix}, got ${handle.autoRig.yawFix}`
      );
    }

    // Measure baked rest-geometry bounds (exact grounding minY ≈ 0 & targetHeight)
    const restBox = new THREE.Box3();
    let totalVertsChecked = 0;
    for (const skm of handle.autoRig.skinnedMeshes) {
      assert.equal(skm.isSkinnedMesh, true, `${entry.id}: mesh "${skm.name}" must be THREE.SkinnedMesh`);
      assert.equal(skm.frustumCulled, false, `${entry.id}: SkinnedMesh "${skm.name}" must have frustumCulled=false`);
      assert.equal(skm.skeleton.bones.length, 19, `${entry.id}: skeleton must have 19 bones`);
      skm.geometry.computeBoundingBox();
      restBox.union(skm.geometry.boundingBox);

      // Verify 4 skinWeights sum strictly to 1.0 & indices in [0..18] on every vertex
      const si = skm.geometry.getAttribute('skinIndex');
      const sw = skm.geometry.getAttribute('skinWeight');
      assert.ok(si && sw, `${entry.id}: missing skinIndex/skinWeight on "${skm.name}"`);
      for (let i = 0; i < sw.count; i++) {
        const wSum = sw.getX(i) + sw.getY(i) + sw.getZ(i) + sw.getW(i);
        assert.ok(Math.abs(wSum - 1.0) < 1e-3, `${entry.id}: vertex ${i} skinWeight sum=${wSum} != 1.0`);
        for (const idxVal of [si.getX(i), si.getY(i), si.getZ(i), si.getW(i)]) {
          assert.ok(idxVal >= 0 && idxVal < 19, `${entry.id}: skinIndex out of range: ${idxVal}`);
        }
        totalVertsChecked++;
      }
    }

    const restMinY = restBox.min.y;
    const restH = restBox.max.y - restBox.min.y;
    assert.ok(Math.abs(restMinY) < 0.05, `${entry.id}: expected grounded |minY| < 0.05, got ${restMinY}`);
    assert.ok(Math.abs(restH - expectedH) < 0.04, `${entry.id}: expected height ~${expectedH}m, got ${restH}`);

    // Verify upright +Z orientation and arms dropped out of T-pose on frame 0
    handle.root.updateMatrixWorld(true);
    const bm = handle.autoRig.boneMap;
    const wHead = new THREE.Vector3();
    const wHips = new THREE.Vector3();
    const wShL = new THREE.Vector3();
    const wShR = new THREE.Vector3();
    const wElR = new THREE.Vector3();
    const wTipR = new THREE.Vector3();
    bm.head.getWorldPosition(wHead);
    bm.hips.getWorldPosition(wHips);
    bm.upperArmL.getWorldPosition(wShL);
    bm.upperArmR.getWorldPosition(wShR);
    bm.lowerArmR.getWorldPosition(wElR);
    handle.getWeaponTipWorldPos(wTipR);

    assert.ok(wHead.y > 1.5 && wHips.y > 0.8 && wHead.y > wHips.y + 0.5, `${entry.id}: upright check failed (headY=${wHead.y}, hipsY=${wHips.y})`);
    assert.ok(wShL.x > wShR.x + 0.15, `${entry.id}: facing +Z shoulder check failed (leftX=${wShL.x}, rightX=${wShR.x})`);
    assert.ok(handle.autoRig.armRestDropZ > 0.24, `${entry.id}: armRestDropZ too small (${handle.autoRig.armRestDropZ})`);
    assert.ok(
      bm.upperArmR.rotation.z > 0.24 && bm.upperArmL.rotation.z < -0.24,
      `${entry.id}: frame-0 arms not dropped out of T-pose (rZ=${bm.upperArmR.rotation.z}, lZ=${bm.upperArmL.rotation.z})`
    );
    assert.ok(
      wTipR.y < wShR.y - 0.18,
      `${entry.id}: relaxed right hand tip (y=${wTipR.y.toFixed(3)}) must hang below shoulder (y=${wShR.y.toFixed(3)})`
    );

    // Exercise all 5 character canon poses (plus cross-test all 10 Gojo+Sukuna poseTags!) + run/jump/combo/preview
    const all10CanonPoses = [
      'gojo_blue', 'gojo_red', 'gojo_purple', 'gojo_void', 'gojo_warp',
      'sukuna_dismantle', 'sukuna_cleave', 'sukuna_fuga', 'sukuna_shrine', 'sukuna_wcs',
    ];
    let simT = 0;
    const dt = 1 / 60;
    const poseSnapshots = {};

    for (const poseId of all10CanonPoses) {
      const dur = ANIME_HERO_SKILL_MAP[poseId].dur;
      for (let f = 0; f < 18; f++) {
        simT += dt;
        const rem = Math.max(0.01, dur * (1 - f / 18));
        handle.updateGLB(dt, simT, {
          speed: 0, runPh: 0, grounded: true, vy: 0, face: 0, posture: 'stand',
          heroSkill: poseId, heroSkillT: rem, heroSkillDur: dur,
        }, null);
        assertObjectTreeFinite(handle.root, `${entry.id}:${poseId}#${f}`);
        // Knees on auto-rigged skeleton must bend strictly backward (>= 0 in +X local space)
        assert.ok(bm.lowerLegR.rotation.x >= -1e-6 && bm.lowerLegL.rotation.x >= -1e-6, `${entry.id}:${poseId}: invalid knee bend`);
      }
      if (skills.includes(poseId)) {
        poseSnapshots[poseId] = [
          bm.upperArmR.rotation.x, bm.upperArmR.rotation.y, bm.upperArmR.rotation.z,
          bm.lowerArmR.rotation.x, bm.upperArmL.rotation.x, bm.upperArmL.rotation.z,
          bm.chest.rotation.y, bm.hips.position.y,
        ];
      }
    }

    // Confirm this hero's 5 canon skill poses are meaningfully distinct on the 16-bone skeleton
    for (let i = 0; i < skills.length; i++) {
      for (let j = i + 1; j < skills.length; j++) {
        const a = poseSnapshots[skills[i]];
        const b = poseSnapshots[skills[j]];
        let d2 = 0;
        for (let k = 0; k < a.length; k++) d2 += (a[k] - b[k]) * (a[k] - b[k]);
        assert.ok(Math.sqrt(d2) > 0.25, `${entry.id}: canon poses ${skills[i]} vs ${skills[j]} too similar (${Math.sqrt(d2).toFixed(3)})`);
      }
    }

    // Exercise idle, run, sprint, jump, 4-hit unarmed punch combo, and all 4 preview poses
    const locoModes = [
      { name: 'idle',   P: { speed: 0, runPh: 0, grounded: true, vy: 0, face: 0, posture: 'stand' } },
      { name: 'run',    P: { speed: 8.5, runPh: 0, grounded: true, vy: 0, face: 0, posture: 'stand' } },
      { name: 'sprint', P: { speed: 10.8, runPh: 0, grounded: true, vy: 0, face: 0, posture: 'stand', sprinting: true } },
      { name: 'jump',   P: { speed: 4.0, runPh: 1, grounded: false, vy: 5.0, face: 0.3, posture: 'stand' } },
      { name: 'combo0', P: { speed: 1.0, runPh: 0, grounded: true, vy: 0, face: 0, atk: 0.30, atkDur: 0.34, combo: 0, unarmedAtk: true } },
      { name: 'combo1', P: { speed: 1.0, runPh: 0, grounded: true, vy: 0, face: 0, atk: 0.30, atkDur: 0.34, combo: 1, unarmedAtk: true } },
      { name: 'combo2', P: { speed: 1.0, runPh: 0, grounded: true, vy: 0, face: 0, atk: 0.30, atkDur: 0.34, combo: 2, unarmedAtk: true } },
      { name: 'combo3', P: { speed: 1.0, runPh: 0, grounded: true, vy: 0, face: 0, atk: 0.30, atkDur: 0.34, combo: 3, unarmedAtk: true } },
    ];
    for (const lm of locoModes) {
      const pState = { ...lm.P };
      for (let f = 0; f < 12; f++) {
        simT += dt;
        if (lm.name === 'run' || lm.name === 'sprint') { pState.runPh += dt * (lm.name === 'sprint' ? 13.5 : 11.5); pState.face += dt * 1.1; }
        if (lm.name === 'jump') pState.vy -= 18 * dt;
        if (pState.atk > 0) pState.atk = Math.max(0.01, pState.atk - dt);
        handle.updateGLB(dt, simT, pState, null);
        assertObjectTreeFinite(handle.root, `${entry.id}:${lm.name}#${f}`);
      }
    }
    for (const pp of PREVIEW_POSES) {
      for (let f = 0; f < 10; f++) {
        simT += dt;
        applyPreviewPose(handle, pp, simT, dt);
        assertObjectTreeFinite(handle.root, `${entry.id}:preview_${pp}#${f}`);
      }
    }

    const tipOut = handle.getWeaponTipWorldPos(new THREE.Vector3());
    assert.ok(
      Number.isFinite(tipOut.x) && Number.isFinite(tipOut.y) && Number.isFinite(tipOut.z),
      `${entry.id}: getWeaponTipWorldPos must return finite Vector3`
    );

    // Wave 36: HD Visuals, Grounded Postures (sit/lie/sleep/crawl), Distinct walkMode vs run & Wingless Levitation
    assert.equal(typeof handle.getPoseDebug, 'function', `${entry.id}: must expose getPoseDebug()`);
    const initDbg = handle.getPoseDebug();
    assert.equal(initDbg.hasOutline, true, `${entry.id}: getPoseDebug().hasOutline must be true`);
    assert.equal(initDbg.hasAccentFX, true, `${entry.id}: getPoseDebug().hasAccentFX must be true`);

    // Wave 38: Sukuna Form 1 Brawler Contract & Smooth 4-Hit Choreography + Sukuna Form 2 Kimono Cleanliness
    if (entry.id === 'sukuna-glb') {
      assert.equal(initDbg.combatStyle, 'brawler', 'sukuna-glb: getPoseDebug().combatStyle must be brawler');
      assert.equal(initDbg.punchStyle, 'sukuna_brawler', 'sukuna-glb: getPoseDebug().punchStyle must be sukuna_brawler');
      const s1BrawlerDurs = [0.26, 0.28, 0.32, 0.44];
      const s1PunchPeaks = [];
      for (let c = 0; c < 4; c++) {
        const dur = s1BrawlerDurs[c];
        const steps = Math.ceil(dur / dt);
        let prevArmRx = bm.upperArmR.rotation.x;
        let peakVec = null;
        for (let f = 0; f < steps; f++) {
          simT += dt;
          const rem = Math.max(0.01, dur - f * dt);
          handle.updateGLB(dt, simT, {
            speed: 0.8, runPh: 0, grounded: true, vy: 0, face: 0, posture: 'stand',
            atk: rem, atkDur: dur, combo: c, unarmedAtk: true, combatStyle: 'brawler',
          }, null);
          assertObjectTreeFinite(handle.root, `sukuna-glb:brawler_hit${c}#${f}`);
          const dStep = Math.abs(bm.upperArmR.rotation.x - prevArmRx);
          if (f > 2) {
            assert.ok(dStep < 0.85, `sukuna-glb: brawler hit ${c} arm jump too abrupt (${dStep.toFixed(3)})`);
          }
          prevArmRx = bm.upperArmR.rotation.x;
          if (f === Math.floor(steps * 0.45)) {
            peakVec = [
              bm.upperArmR.rotation.x, bm.upperArmR.rotation.y, bm.upperArmR.rotation.z,
              bm.upperArmL.rotation.x, bm.upperArmL.rotation.y, bm.upperArmL.rotation.z,
              bm.chest.rotation.y, bm.chest.rotation.x,
            ];
          }
          if (c === 3 && Math.abs((1 - rem / dur) - 0.305) < 0.04) {
            const impactFist = handle.getWeaponTipWorldPos(new THREE.Vector3());
            assert.ok(
              impactFist.z > 0.35,
              `sukuna-glb: Hit 3 Black Flash right fist must be extended forward (>0.35m) at impact au~0.305, got z=${impactFist.z.toFixed(3)}m`
            );
          }
        }
        const dbgHit = handle.getPoseDebug();
        assert.equal(dbgHit.combatStyle, 'brawler', `sukuna-glb hit ${c}: combatStyle drifted`);
        assert.equal(dbgHit.punchStyle, 'sukuna_brawler', `sukuna-glb hit ${c}: punchStyle drifted`);
        s1PunchPeaks.push(peakVec);
      }
      // Ensure distinct 4-hit brawler punch choreography across combos 0..3
      for (let i = 0; i < 4; i++) {
        for (let j = i + 1; j < 4; j++) {
          let d2 = 0;
          for (let k = 0; k < s1PunchPeaks[i].length; k++) {
            const dv = s1PunchPeaks[i][k] - s1PunchPeaks[j][k];
            d2 += dv * dv;
          }
          assert.ok(
            Math.sqrt(d2) > 0.25,
            `sukuna-glb: brawler punch hit ${i} vs ${j} too similar (L2=${Math.sqrt(d2).toFixed(3)})`
          );
        }
      }
    } else if (entry.id === 'sukuna-form2-glb') {
      assert.notEqual(initDbg.combatStyle, 'brawler', 'sukuna-form2-glb: getPoseDebug().combatStyle must stay non-brawler');
      // Verify kimono SkinnedMeshes (ClothesA material) exist, are visible, and stay finite & cleanly grounded across run/walk/jump/sit/lie
      const kimonoMeshes = handle.autoRig.skinnedMeshes.filter((m) => {
        const mats = Array.isArray(m.material) ? m.material : (m.material ? [m.material] : []);
        return /clothes|kimono|robe/i.test(m.name || '') ||
          mats.some((mat) => mat && (/clothesa/i.test(mat.name || '') || mat.userData?._sukunaKimonoMat));
      });
      assert.ok(kimonoMeshes.length >= 1, 'sukuna-form2-glb: expected kimono/ClothesA SkinnedMesh');
      for (const km of kimonoMeshes) {
        assert.ok(km.visible, `sukuna-form2-glb: kimono mesh "${km.name}" must stay visible`);
      }
    }

    const postureMinY = {};
    for (const postureName of ['sit', 'lie', 'sleep', 'crawl']) {
      let crawlPh = 0;
      for (let f = 0; f < 48; f++) {
        simT += dt;
        if (postureName === 'crawl') crawlPh += dt * 5.2;
        handle.updateGLB(dt, simT, {
          speed: postureName === 'crawl' ? 1.75 : 0,
          runPh: 0,
          crawlPh,
          grounded: true,
          vy: 0,
          face: 0,
          posture: postureName,
          postureW: 1,
          walkMode: false,
          flying: false,
          gliding: false,
        }, null);
        assertObjectTreeFinite(handle.root, `${entry.id}:posture_${postureName}#${f}`);
      }
      const pDbg = handle.getPoseDebug();
      assert.equal(pDbg.posture, postureName, `${entry.id}: expected posture=${postureName}, got ${pDbg.posture}`);
      assert.equal(pDbg.levitating, false, `${entry.id}: posture ${postureName} must have levitating===false`);
      assert.equal(pDbg.hasOutline, true, `${entry.id}: posture ${postureName} must keep hasOutline===true`);
      assert.equal(pDbg.hasAccentFX, true, `${entry.id}: posture ${postureName} must keep hasAccentFX===true`);
      assert.ok(
        Number.isFinite(pDbg.rootMinY) && Math.abs(pDbg.rootMinY) < 0.08,
        `${entry.id}: posture ${postureName} grounded |rootMinY| < 0.08 failed (got ${pDbg.rootMinY})`
      );
      assert.ok(Number.isFinite(pDbg.spinePitch), `${entry.id}: posture ${postureName} spinePitch non-finite`);
      postureMinY[postureName] = pDbg.rootMinY;
    }

    // Distinct walkMode vs run verification
    let walkRunPh = 0;
    let walkMaxThigh = 0;
    let walkPitchSum = 0;
    for (let f = 0; f < 36; f++) {
      simT += dt;
      walkRunPh += dt * 6.2;
      handle.updateGLB(dt, simT, {
        speed: 2.55, runPh: walkRunPh, grounded: true, vy: 0, face: 0,
        posture: 'stand', postureW: 0, walkMode: true, flying: false, gliding: false,
      }, null);
      assertObjectTreeFinite(handle.root, `${entry.id}:walkMode#${f}`);
      if (f >= 12) {
        walkMaxThigh = Math.max(walkMaxThigh, Math.abs(bm.upperLegR.rotation.x), Math.abs(bm.upperLegL.rotation.x));
        walkPitchSum += handle.getPoseDebug().spinePitch;
      }
    }
    const walkDbg = handle.getPoseDebug();
    assert.equal(walkDbg.walkMode, true, `${entry.id}: walkMode must report walkMode===true`);
    assert.equal(walkDbg.levitating, false, `${entry.id}: walkMode must report levitating===false`);

    let fastRunPh = 0;
    let runMaxThigh = 0;
    let runPitchSum = 0;
    for (let f = 0; f < 36; f++) {
      simT += dt;
      fastRunPh += dt * 11.5;
      handle.updateGLB(dt, simT, {
        speed: 8.5, runPh: fastRunPh, grounded: true, vy: 0, face: 0,
        posture: 'stand', postureW: 0, walkMode: false, flying: false, gliding: false,
      }, null);
      assertObjectTreeFinite(handle.root, `${entry.id}:runMode#${f}`);
      if (f >= 12) {
        runMaxThigh = Math.max(runMaxThigh, Math.abs(bm.upperLegR.rotation.x), Math.abs(bm.upperLegL.rotation.x));
        runPitchSum += handle.getPoseDebug().spinePitch;
      }
    }
    const runDbg = handle.getPoseDebug();
    assert.equal(runDbg.walkMode, false, `${entry.id}: run must report walkMode===false`);
    const avgWalkPitch = walkPitchSum / 24;
    const avgRunPitch = runPitchSum / 24;
    assert.ok(
      Math.abs(runMaxThigh - walkMaxThigh) > 0.12 || Math.abs(avgRunPitch - avgWalkPitch) > 0.05,
      `${entry.id}: walkMode vs run must be kinematically distinct (thigh ${walkMaxThigh.toFixed(3)} vs ${runMaxThigh.toFixed(3)}, pitch ${avgWalkPitch.toFixed(3)} vs ${avgRunPitch.toFixed(3)})`
    );

    // Wingless levitation verification during BOTH flying & gliding
    for (const airMode of [
      { label: 'flying',  flying: true,  gliding: false, flyBoost: false, speed: 6.0 },
      { label: 'flyBoost',flying: true,  gliding: false, flyBoost: true,  speed: 18.0 },
      { label: 'gliding', flying: false, gliding: true,  flyBoost: false, speed: 8.4 },
    ]) {
      for (let f = 0; f < 24; f++) {
        simT += dt;
        handle.updateGLB(dt, simT, {
          speed: airMode.speed, runPh: 0, grounded: false, vy: airMode.gliding ? -2.0 : 1.0,
          face: f * 0.03, posture: 'stand', postureW: 0, walkMode: false,
          flying: airMode.flying, gliding: airMode.gliding, flyBoost: airMode.flyBoost,
        }, null);
        assertObjectTreeFinite(handle.root, `${entry.id}:${airMode.label}#${f}`);
      }
      const airDbg = handle.getPoseDebug();
      assert.equal(airDbg.levitating, true, `${entry.id}: ${airMode.label} must report levitating===true`);
      assert.ok(Number.isFinite(airDbg.rootMinY) && Number.isFinite(airDbg.spinePitch), `${entry.id}: ${airMode.label} debug metrics non-finite`);
    }

    rigSummary[entry.id] = {
      height: restH,
      minY: restMinY,
      bones: handle.autoRig.bones.length,
      skinnedMeshes: handle.autoRig.skinnedMeshes.length,
      verts: totalVertsChecked,
      armRestDropZ: handle.autoRig.armRestDropZ,
      yawFixDeg: Math.round((handle.autoRig.yawFix * 180) / Math.PI),
      postureMinY,
      walkThigh: walkMaxThigh,
      runThigh: runMaxThigh,
    };

    handle.dispose();
    assert.equal(hostScene.children.length, 0, `${entry.id}: handle.dispose() must detach root from scene`);
    const postDisposeDbg = handle.getPoseDebug();
    assert.equal(postDisposeDbg.hasOutline, false, `${entry.id}: dispose() must clear hasOutline`);
    assert.equal(postDisposeDbg.hasAccentFX, false, `${entry.id}: dispose() must clear hasAccentFX`);
  }

  // 2B. Verify Yonko Shanks Bounty Rush 61-Bone + 31-Clip Controller
  {
    const handle = await loadAvatarModel({ THREE, GLTFLoader: RealDiskGLTFLoader }, shanksEntry);
    const hostScene = new THREE.Scene();
    hostScene.add(handle.root);

    assert.equal(handle.kind, 'glb', 'shanks-glb: expected kind === glb');
    assert.ok(handle.shanks, 'shanks-glb: expected handle.shanks controller');
    assert.equal(handle.shanks.clipCount, 31, `shanks-glb: expected 31 clips loaded, got ${handle.shanks.clipCount}`);

    // Normalized height & grounding
    handle.root.updateMatrixWorld(true);
    const sBox = new THREE.Box3().setFromObject(handle.root);
    const sMinY = sBox.min.y;
    const sHeight = sBox.max.y - sBox.min.y;
    assert.ok(Math.abs(sMinY) < 0.05, `shanks-glb: expected grounded |minY| < 0.05, got ${sMinY}`);
    assert.ok(Math.abs(sHeight - 1.88) < 0.06, `shanks-glb: expected height ~1.88m, got ${sHeight}`);

    const parts = handle.shanks.parts;
    assert.ok(parts.faceNormal && parts.faceAttack && parts.faceDamage, 'shanks-glb: all 3 face meshes must be mapped');
    assert.ok(parts.handClose && parts.handOpen, 'shanks-glb: both hand meshes must be mapped');
    assert.ok(parts.weapon01 && parts.weapon02 && parts.weapon03, 'shanks-glb: all 3 weapon meshes must be mapped');
    assert.ok(handle.shanks.worldJoint, 'shanks-glb: world_joint_04 must be mapped');
    assert.ok(handle.shanks.weaponBone, 'shanks-glb: RHand_Weapon_044 must be mapped');

    let maxRootDrift = 0;
    const worldJointOrigin = new THREE.Vector3();
    const worldJointCur = new THREE.Vector3();
    handle.root.updateMatrixWorld(true);
    handle.shanks.worldJoint.getWorldPosition(worldJointOrigin);

    const assertShanksInvariants = (expectedFace, expectedHandOpen, label) => {
      const visibleFaces = [parts.faceNormal, parts.faceAttack, parts.faceDamage].filter((m) => m.visible);
      assert.equal(visibleFaces.length, 1, `shanks-glb (${label}): strictly 1 face mesh must be visible, got ${visibleFaces.length}`);
      if (expectedFace === 'normal') assert.equal(parts.faceNormal.visible, true, `shanks-glb (${label}): expected faceNormal visible`);
      if (expectedFace === 'attack') assert.equal(parts.faceAttack.visible, true, `shanks-glb (${label}): expected faceAttack visible`);
      if (expectedFace === 'damage') assert.equal(parts.faceDamage.visible, true, `shanks-glb (${label}): expected faceDamage visible`);

      assert.equal(parts.weapon01.visible, true, `shanks-glb (${label}): weapon_01 must be visible`);
      assert.equal(parts.weapon02.visible, true, `shanks-glb (${label}): weapon_02 must be visible`);
      assert.equal(parts.weapon03.visible, false, `shanks-glb (${label}): weapon_03 must be hidden`);
      assert.equal(parts.handOpen.visible, expectedHandOpen, `shanks-glb (${label}): handOpen mismatch`);
      assert.equal(parts.handClose.visible, !expectedHandOpen, `shanks-glb (${label}): handClose mismatch`);

      assertObjectTreeFinite(handle.root, `shanks-glb:${label}`);

      // Verify world_joint_04 root drift locked < 0.05m
      const localDrift = handle.shanks.worldJoint.position.length();
      handle.shanks.worldJoint.getWorldPosition(worldJointCur);
      const xzDrift = Math.hypot(worldJointCur.x - worldJointOrigin.x, worldJointCur.z - worldJointOrigin.z);
      maxRootDrift = Math.max(maxRootDrift, localDrift, xzDrift);
      assert.ok(localDrift < 0.05 && xzDrift < 0.05, `shanks-glb (${label}): world_joint_04 drifted (local=${localDrift}, xz=${xzDrift})`);

      const tip = handle.getWeaponTipWorldPos(new THREE.Vector3());
      assert.ok(
        Number.isFinite(tip.x) && Number.isFinite(tip.y) && Number.isFinite(tip.z),
        `shanks-glb (${label}): getWeaponTipWorldPos non-finite`
      );
      return tip;
    };

    const dt = 1 / 60;
    let simT = 0;
    const tipPositions = [];

    const shanksStates = [
      { label: 'idle',    face: 'normal', open: false, frames: 14, P: { speed: 0, grounded: true, vy: 0 } },
      { label: 'run',     face: 'normal', open: false, frames: 18, P: { speed: 8.5, grounded: true, vy: 0 } },
      { label: 'jump',    face: 'normal', open: false, frames: 16, P: { speed: 4.5, grounded: false, vy: 5.5 } },
      { label: 'wave',    face: 'normal', open: true,  frames: 12, P: { speed: 0, grounded: true, emote: 'wave' } },
      { label: 'combo0',  face: 'attack', open: false, frames: 16, P: { speed: 0, grounded: true, atk: 0.4, atkDur: 0.4, combo: 0 } },
      { label: 'combo1',  face: 'attack', open: false, frames: 16, P: { speed: 0, grounded: true, atk: 0.4, atkDur: 0.4, combo: 1 } },
      { label: 'combo2',  face: 'attack', open: false, frames: 28, P: { speed: 0, grounded: true, atk: 0.6, atkDur: 0.6, combo: 2 } },
      { label: 'kamusari',face: 'attack', open: false, frames: 26, P: { speed: 0, grounded: true, heroSkill: 'shanks_kamusari', heroSkillT: 0.92, heroSkillDur: 0.92 } },
      { label: 'gryphon', face: 'attack', open: false, frames: 26, P: { speed: 0, grounded: true, heroSkill: 'shanks_gryphon', heroSkillT: 1.04, heroSkillDur: 1.04 } },
      { label: 'haki',    face: 'attack', open: false, frames: 20, P: { speed: 0, grounded: true, heroSkill: 'shanks_haki', heroSkillT: 1.38, heroSkillDur: 1.38 } },
      { label: 'domain',  face: 'attack', open: false, frames: 28, P: { speed: 0, grounded: true, heroSkill: 'shanks_domain', heroSkillT: 1.72, heroSkillDur: 1.72 } },
      { label: 'blink',   face: 'attack', open: false, frames: 20, P: { speed: 0, grounded: true, heroSkill: 'shanks_blink', heroSkillT: 0.72, heroSkillDur: 0.72 } },
      { label: 'hurt',    face: 'damage', open: false, frames: 14, P: { speed: 0, grounded: true, hurtT: 0.45 } },
    ];

    for (const st of shanksStates) {
      const pState = { ...st.P };
      for (let f = 0; f < st.frames; f++) {
        simT += dt;
        if (pState.heroSkillT > 0) pState.heroSkillT = Math.max(0.01, pState.heroSkillT - dt);
        if (pState.atk > 0) pState.atk = Math.max(0.01, pState.atk - dt);
        if (pState.hurtT > 0) pState.hurtT = Math.max(0.06, pState.hurtT - dt);
        handle.updateGLB(dt, simT, pState, null);
        const tip = assertShanksInvariants(st.face, st.open, `${st.label}#${f}`);
        if (f === Math.floor(st.frames / 2)) tipPositions.push(tip);
      }
    }

    // Confirm Gryphon weapon tip actually animates across stances/swings
    let maxTipDelta = 0;
    for (let i = 1; i < tipPositions.length; i++) {
      maxTipDelta = Math.max(maxTipDelta, tipPositions[i].distanceTo(tipPositions[0]));
    }
    assert.ok(maxTipDelta > 0.25, `shanks-glb: Gryphon weapon tip did not animate across clips (maxDelta=${maxTipDelta})`);

    // Also test all 4 preview poses on Shanks
    for (const pp of PREVIEW_POSES) {
      for (let f = 0; f < 10; f++) {
        simT += dt;
        applyPreviewPose(handle, pp, simT, dt);
        assertShanksInvariants(pp === 'ready' ? 'attack' : 'normal', pp === 'wave', `preview_${pp}#${f}`);
      }
    }

    // Wave 36: Shanks HD Visuals, Grounded Postures (sit/lie/sleep/crawl), Distinct walkMode vs run & Wingless Levitation
    assert.equal(typeof handle.getPoseDebug, 'function', 'shanks-glb: must expose getPoseDebug()');
    const sInitDbg = handle.getPoseDebug();
    assert.equal(sInitDbg.hasOutline, true, 'shanks-glb: getPoseDebug().hasOutline must be true');
    assert.equal(sInitDbg.hasAccentFX, true, 'shanks-glb: getPoseDebug().hasAccentFX must be true');

    const shanksPostureMinY = {};
    for (const postureName of ['sit', 'lie', 'sleep', 'crawl']) {
      let crawlPh = 0;
      for (let f = 0; f < 48; f++) {
        simT += dt;
        if (postureName === 'crawl') crawlPh += dt * 5.2;
        handle.updateGLB(dt, simT, {
          speed: postureName === 'crawl' ? 1.75 : 0,
          crawlPh,
          grounded: true,
          vy: 0,
          face: 0,
          posture: postureName,
          postureW: 1,
          walkMode: false,
          flying: false,
          gliding: false,
        }, null);
        assertShanksInvariants('normal', false, `posture_${postureName}#${f}`);
      }
      const spDbg = handle.getPoseDebug();
      assert.equal(spDbg.posture, postureName, `shanks-glb: expected posture=${postureName}, got ${spDbg.posture}`);
      assert.equal(spDbg.levitating, false, `shanks-glb: posture ${postureName} must have levitating===false`);
      assert.equal(spDbg.hasOutline, true, `shanks-glb: posture ${postureName} must keep hasOutline===true`);
      assert.equal(spDbg.hasAccentFX, true, `shanks-glb: posture ${postureName} must keep hasAccentFX===true`);
      assert.ok(
        Number.isFinite(spDbg.rootMinY) && Math.abs(spDbg.rootMinY) < 0.08,
        `shanks-glb: posture ${postureName} grounded |rootMinY| < 0.08 failed (got ${spDbg.rootMinY})`
      );
      assert.ok(Number.isFinite(spDbg.spinePitch), `shanks-glb: posture ${postureName} spinePitch non-finite`);
      shanksPostureMinY[postureName] = spDbg.rootMinY;
    }

    // Shanks distinct walkMode vs run verification
    let sWalkPitchSum = 0;
    for (let f = 0; f < 36; f++) {
      simT += dt;
      handle.updateGLB(dt, simT, {
        speed: 2.55, grounded: true, vy: 0, face: 0,
        posture: 'stand', postureW: 0, walkMode: true, flying: false, gliding: false,
      }, null);
      assertShanksInvariants('normal', false, `walkMode#${f}`);
      if (f >= 12) sWalkPitchSum += handle.getPoseDebug().spinePitch;
    }
    const sWalkDbg = handle.getPoseDebug();
    const sWalkTimeScale = handle.shanks.actionsByName[handle.shanks.getActiveClipName()].timeScale;
    assert.equal(sWalkDbg.walkMode, true, 'shanks-glb: walkMode must report walkMode===true');
    assert.equal(sWalkDbg.levitating, false, 'shanks-glb: walkMode must report levitating===false');

    let sRunPitchSum = 0;
    for (let f = 0; f < 36; f++) {
      simT += dt;
      handle.updateGLB(dt, simT, {
        speed: 8.5, grounded: true, vy: 0, face: 0,
        posture: 'stand', postureW: 0, walkMode: false, flying: false, gliding: false,
      }, null);
      assertShanksInvariants('normal', false, `runMode#${f}`);
      if (f >= 12) sRunPitchSum += handle.getPoseDebug().spinePitch;
    }
    const sRunDbg = handle.getPoseDebug();
    const sRunTimeScale = handle.shanks.actionsByName[handle.shanks.getActiveClipName()].timeScale;
    assert.equal(sRunDbg.walkMode, false, 'shanks-glb: run must report walkMode===false');
    const sAvgWalkPitch = sWalkPitchSum / 24;
    const sAvgRunPitch = sRunPitchSum / 24;
    assert.ok(
      Math.abs(sRunTimeScale - sWalkTimeScale) > 0.5 || Math.abs(sAvgRunPitch - sAvgWalkPitch) > 0.05,
      `shanks-glb: walkMode vs run must be distinct (timeScale ${sWalkTimeScale.toFixed(2)} vs ${sRunTimeScale.toFixed(2)}, pitch ${sAvgWalkPitch.toFixed(3)} vs ${sAvgRunPitch.toFixed(3)})`
    );

    // Shanks wingless levitation during BOTH flying & gliding
    for (const airMode of [
      { label: 'flying',   flying: true,  gliding: false, flyBoost: false, speed: 6.0 },
      { label: 'flyBoost', flying: true,  gliding: false, flyBoost: true,  speed: 18.0 },
      { label: 'gliding',  flying: false, gliding: true,  flyBoost: false, speed: 8.4 },
    ]) {
      for (let f = 0; f < 24; f++) {
        simT += dt;
        handle.updateGLB(dt, simT, {
          speed: airMode.speed, grounded: false, vy: airMode.gliding ? -2.0 : 1.0,
          face: f * 0.03, posture: 'stand', postureW: 0, walkMode: false,
          flying: airMode.flying, gliding: airMode.gliding, flyBoost: airMode.flyBoost,
        }, null);
        assertShanksInvariants('normal', false, `${airMode.label}#${f}`);
      }
      const sAirDbg = handle.getPoseDebug();
      assert.equal(sAirDbg.levitating, true, `shanks-glb: ${airMode.label} must report levitating===true`);
      assert.ok(Number.isFinite(sAirDbg.rootMinY) && Number.isFinite(sAirDbg.spinePitch), `shanks-glb: ${airMode.label} debug metrics non-finite`);
    }

    rigSummary['shanks-glb'] = {
      height: sHeight,
      minY: sMinY,
      clips: handle.shanks.clipCount,
      maxRootDrift,
      maxTipDelta,
      postureMinY: shanksPostureMinY,
      walkTimeScale: sWalkTimeScale,
      runTimeScale: sRunTimeScale,
    };

    handle.dispose();
    assert.equal(hostScene.children.length, 0, 'shanks-glb: handle.dispose() must detach root from scene');
    const sPostDisposeDbg = handle.getPoseDebug();
    assert.equal(sPostDisposeDbg.hasOutline, false, 'shanks-glb: dispose() must clear hasOutline');
    assert.equal(sPostDisposeDbg.hasAccentFX, false, 'shanks-glb: dispose() must clear hasAccentFX');
  }

  // 2C. Wave 37: Verify Gojo Shinjuku Form 2 (gojo-shinjuku-glb) 162-Bone Rigify Bind-Pose Recovery & Smooth Anatomy
  {
    const handle = await loadAvatarModel({ THREE, GLTFLoader: RealDiskGLTFLoader }, gojo2Entry);
    const hostScene = new THREE.Scene();
    hostScene.add(handle.root);

    assert.equal(handle.kind, 'glb', 'gojo-shinjuku-glb: expected handle.kind === glb');
    assert.ok(handle.rigifyRig, 'gojo-shinjuku-glb: expected handle.rigifyRig controller');
    assert.equal(handle.rigifyRig.bones.length, 162, `gojo-shinjuku-glb: expected 162 Rigify bones, got ${handle.rigifyRig.bones.length}`);

    const dbg0 = handle.getPoseDebug();
    assert.equal(dbg0.rigType, 'rigify', `gojo-shinjuku-glb: expected rigType=rigify, got ${dbg0.rigType}`);
    assert.equal(dbg0.modelId, 'gojo-shinjuku-glb', `gojo-shinjuku-glb: unexpected modelId=${dbg0.modelId}`);
    assert.equal(dbg0.formTier, 2, `gojo-shinjuku-glb: expected formTier=2, got ${dbg0.formTier}`);
    assert.equal(dbg0.boneCount, 162, `gojo-shinjuku-glb: expected boneCount=162, got ${dbg0.boneCount}`);
    assert.equal(dbg0.orbsVisible, false, 'gojo-shinjuku-glb: frame-0 orbsVisible MUST be false');
    assert.equal(dbg0.hasOutline, true, 'gojo-shinjuku-glb: hasOutline must be true');
    assert.equal(dbg0.hasAccentFX, true, 'gojo-shinjuku-glb: hasAccentFX must be true');
    assert.equal(dbg0.facialRigActive, true, 'gojo-shinjuku-glb: facialRigActive MUST be true');
    assert.equal(dbg0.combatStyle, 'brawler', 'gojo-shinjuku-glb: combatStyle MUST be brawler');
    assert.equal(dbg0.punchStyle, 'gojo_martial', 'gojo-shinjuku-glb: punchStyle MUST be gojo_martial');
    assert.ok(
      Number.isFinite(dbg0.minFootY) && Math.abs(dbg0.minFootY) < 0.08,
      `gojo-shinjuku-glb: frame-0 must be grounded (|minFootY|<0.08), got ${dbg0.minFootY}`
    );

    // Upright +Z bind-pose recovery check (head above hips, left shoulder X > right shoulder X)
    handle.root.updateMatrixWorld(true);
    const gHead = new THREE.Vector3();
    const gHips = new THREE.Vector3();
    const gShL = new THREE.Vector3();
    const gShR = new THREE.Vector3();
    handle.hb.head.getWorldPosition(gHead);
    handle.hb.hips.getWorldPosition(gHips);
    handle.hb.leftUpperArm.getWorldPosition(gShL);
    handle.hb.rightUpperArm.getWorldPosition(gShR);
    assert.ok(gHead.y > 1.45 && gHips.y > 0.75 && gHead.y > gHips.y + 0.45, `gojo-shinjuku-glb: upright bind-pose failed (headY=${gHead.y}, hipsY=${gHips.y})`);
    assert.ok(gShL.x > gShR.x + 0.12, `gojo-shinjuku-glb: +Z facing shoulder check failed (leftX=${gShL.x}, rightX=${gShR.x})`);

    const dt = 1 / 60;
    let simT = 0;

    // Non-skill locomotion & combat states: idle, walk, run, sprint, jump, 4-hit punch -> orbsVisible MUST remain false & 0 NaN
    const g2LocoStates = [
      { name: 'idle',   frames: 24, P: { speed: 0, runPh: 0, grounded: true, vy: 0, face: 0, posture: 'stand', postureW: 0, walkMode: false, sprinting: false, flying: false, gliding: false } },
      { name: 'walk',   frames: 36, P: { speed: 2.55, runPh: 0, grounded: true, vy: 0, face: 0, posture: 'stand', postureW: 0, walkMode: true, sprinting: false, flying: false, gliding: false } },
      { name: 'run',    frames: 36, P: { speed: 7.6, runPh: 0, grounded: true, vy: 0, face: 0, posture: 'stand', postureW: 0, walkMode: false, sprinting: false, flying: false, gliding: false } },
      { name: 'sprint', frames: 36, P: { speed: 10.8, runPh: 0, grounded: true, vy: 0, face: 0, posture: 'stand', postureW: 0, walkMode: false, sprinting: true, flying: false, gliding: false } },
      { name: 'jump',   frames: 24, P: { speed: 4.0, runPh: 0, grounded: false, vy: 6.5, face: 0.2, posture: 'stand', postureW: 0, walkMode: false, sprinting: false, flying: false, gliding: false } },
      { name: 'punch0', frames: 14, P: { speed: 0.5, runPh: 0, grounded: true, vy: 0, face: 0, posture: 'stand', atk: 0.30, atkDur: 0.34, combo: 0, unarmedAtk: true } },
      { name: 'punch1', frames: 14, P: { speed: 0.5, runPh: 0, grounded: true, vy: 0, face: 0, posture: 'stand', atk: 0.30, atkDur: 0.34, combo: 1, unarmedAtk: true } },
      { name: 'punch2', frames: 14, P: { speed: 0.5, runPh: 0, grounded: true, vy: 0, face: 0, posture: 'stand', atk: 0.30, atkDur: 0.34, combo: 2, unarmedAtk: true } },
      { name: 'punch3', frames: 14, P: { speed: 0.5, runPh: 0, grounded: true, vy: 0, face: 0, posture: 'stand', atk: 0.30, atkDur: 0.34, combo: 3, unarmedAtk: true } },
    ];
    for (const st of g2LocoStates) {
      const pState = { ...st.P };
      for (let f = 0; f < st.frames; f++) {
        simT += dt;
        if (st.name === 'walk') pState.runPh += dt * 6.2;
        if (st.name === 'run') pState.runPh += dt * 11.2;
        if (st.name === 'sprint') pState.runPh += dt * 13.4;
        if (st.name === 'jump') pState.vy -= 18 * dt;
        if (pState.atk > 0) pState.atk = Math.max(0.01, pState.atk - dt);
        handle.updateGLB(dt, simT, pState, null);
        assertObjectTreeFinite(handle.root, `gojo-shinjuku-glb:${st.name}#${f}`);
      }
      const d = handle.getPoseDebug();
      assert.equal(d.orbsVisible, false, `gojo-shinjuku-glb:${st.name}: orbsVisible MUST be false on non-skill posture`);
      assert.ok(d.kneeBendL >= -1e-6 && d.kneeBendR >= -1e-6, `gojo-shinjuku-glb:${st.name}: negative knee bend (${d.kneeBendL}, ${d.kneeBendR})`);
    }

    // Grounded daily postures: sit, lie, sleep, crawl -> orbsVisible===false, grounded minFootY near 0, sit realistic knee bend
    const g2PostureMinY = {};
    let g2SitKnee = 0;
    for (const postureName of ['sit', 'lie', 'sleep', 'crawl']) {
      let crawlPh = 0;
      for (let f = 0; f < 54; f++) {
        simT += dt;
        if (postureName === 'crawl') crawlPh += dt * 5.2;
        handle.updateGLB(dt, simT, {
          speed: postureName === 'crawl' ? 1.75 : 0,
          runPh: 0, crawlPh, grounded: true, vy: 0, face: 0,
          posture: postureName, postureW: 1, walkMode: false, flying: false, gliding: false,
        }, null);
        assertObjectTreeFinite(handle.root, `gojo-shinjuku-glb:posture_${postureName}#${f}`);
      }
      const pDbg = handle.getPoseDebug();
      assert.equal(pDbg.posture, postureName, `gojo-shinjuku-glb: expected posture=${postureName}, got ${pDbg.posture}`);
      assert.equal(pDbg.orbsVisible, false, `gojo-shinjuku-glb: posture ${postureName} must keep orbsVisible===false`);
      assert.equal(pDbg.levitating, false, `gojo-shinjuku-glb: posture ${postureName} must have levitating===false`);
      assert.ok(
        Number.isFinite(pDbg.minFootY) && Math.abs(pDbg.minFootY) < 0.08,
        `gojo-shinjuku-glb: posture ${postureName} grounded |minFootY| < 0.08 failed (got ${pDbg.minFootY})`
      );
      assert.ok(pDbg.kneeBendL >= -1e-6 && pDbg.kneeBendR >= -1e-6, `gojo-shinjuku-glb: ${postureName} invalid knee bend`);
      if (postureName === 'sit') {
        g2SitKnee = Math.min(pDbg.kneeBendL, pDbg.kneeBendR);
        assert.ok(g2SitKnee > 1.0, `gojo-shinjuku-glb: sit posture must bend knees realistically (>1.0 rad), got ${g2SitKnee.toFixed(3)}`);
        const sitHips = new THREE.Vector3();
        handle.hb.hips.getWorldPosition(sitHips);
        assert.ok(
          sitHips.y > 0.08 && sitHips.y < 0.34,
          `gojo-shinjuku-glb: sit pelvis must rest low on grass (0.08 < hipsY < 0.34), got ${sitHips.y.toFixed(3)}m`
        );
      }
      if (postureName === 'sleep') {
        assert.equal(pDbg.facialState, 'sleep', `gojo-shinjuku-glb: sleep posture must report facialState==='sleep', got ${pDbg.facialState}`);
        assert.ok(
          Number.isFinite(pDbg.blinkWeight) && pDbg.blinkWeight > 0.7,
          `gojo-shinjuku-glb: sleep posture must report blinkWeight > 0.7, got ${pDbg.blinkWeight}`
        );
      }
      g2PostureMinY[postureName] = pDbg.minFootY;
    }

    // Wingless levitation (flying, flyBoost, gliding) -> levitating===true, orbsVisible===false
    for (const airMode of [
      { label: 'fly',      flying: true,  gliding: false, flyBoost: false, speed: 6.0 },
      { label: 'flyBoost', flying: true,  gliding: false, flyBoost: true,  speed: 18.0 },
      { label: 'gliding',  flying: false, gliding: true,  flyBoost: false, speed: 8.4 },
    ]) {
      for (let f = 0; f < 24; f++) {
        simT += dt;
        handle.updateGLB(dt, simT, {
          speed: airMode.speed, runPh: 0, grounded: false, vy: airMode.gliding ? -2.0 : 1.0,
          face: f * 0.03, posture: 'stand', postureW: 0, walkMode: false,
          flying: airMode.flying, gliding: airMode.gliding, flyBoost: airMode.flyBoost,
        }, null);
        assertObjectTreeFinite(handle.root, `gojo-shinjuku-glb:${airMode.label}#${f}`);
      }
      const airDbg = handle.getPoseDebug();
      assert.equal(airDbg.levitating, true, `gojo-shinjuku-glb: ${airMode.label} must report levitating===true`);
      assert.equal(airDbg.orbsVisible, false, `gojo-shinjuku-glb: ${airMode.label} must keep orbsVisible===false`);
    }

    // Preview studio poses (idle, ready, wave, dance) -> orbsVisible MUST remain false & 0 NaN
    for (const pp of PREVIEW_POSES) {
      for (let f = 0; f < 12; f++) {
        simT += dt;
        applyPreviewPose(handle, pp, simT, dt);
        assertObjectTreeFinite(handle.root, `gojo-shinjuku-glb:preview_${pp}#${f}`);
      }
      assert.equal(handle.getPoseDebug().orbsVisible, false, `gojo-shinjuku-glb: preview_${pp} must keep orbsVisible===false`);
    }

    // Active heroSkills (all 5 Gojo skills) -> orbsVisible MUST become true during skill & hide again afterward!
    const gojoSkillIds = ['gojo_blue', 'gojo_red', 'gojo_purple', 'gojo_void', 'gojo_warp'];
    for (const skId of gojoSkillIds) {
      const dur = ANIME_HERO_SKILL_MAP[skId].dur;
      let sawOrbsOn = false;
      for (let f = 0; f < 30; f++) {
        simT += dt;
        const rem = Math.max(0.05, dur * (1 - f / 40));
        handle.updateGLB(dt, simT, {
          speed: 0, runPh: 0, grounded: true, vy: 0, face: 0, posture: 'stand',
          heroSkill: skId, heroSkillT: rem, heroSkillDur: dur,
        }, null);
        assertObjectTreeFinite(handle.root, `gojo-shinjuku-glb:${skId}#${f}`);
        const d = handle.getPoseDebug();
        if (d.orbsVisible) sawOrbsOn = true;
        assert.ok(d.kneeBendL >= -1e-6 && d.kneeBendR >= -1e-6, `gojo-shinjuku-glb:${skId}: invalid knee bend`);
      }
      assert.equal(sawOrbsOn, true, `gojo-shinjuku-glb:${skId}: orbsVisible MUST be true during active heroSkill`);
    }
    // Clear heroSkill and step until orbs fade cleanly back to orbsVisible === false
    for (let f = 0; f < 45; f++) {
      simT += dt;
      handle.updateGLB(dt, simT, {
        speed: 0, runPh: 0, grounded: true, vy: 0, face: 0, posture: 'stand',
        heroSkill: null, heroSkillT: 0, heroSkillDur: 0,
      }, null);
      assertObjectTreeFinite(handle.root, `gojo-shinjuku-glb:postSkill#${f}`);
    }
    assert.equal(handle.getPoseDebug().orbsVisible, false, 'gojo-shinjuku-glb: orbsVisible must return to false after heroSkill ends');

    // Wave 38: Gojo Form 2 Living Facial Rig State Transitions & Natural Blink Cycle Verification
    {
      // 1) 'smirk' on idle, walk, and preview('idle')
      for (let f = 0; f < 24; f++) {
        simT += dt;
        handle.updateGLB(dt, simT, {
          speed: 0, runPh: 0, grounded: true, vy: 0, face: 0, posture: 'stand', postureW: 0, walkMode: false,
        }, null);
        assertObjectTreeFinite(handle.root, `gojo-shinjuku-glb:face_idle#${f}`);
      }
      assert.equal(handle.getPoseDebug().facialState, 'smirk', 'gojo-shinjuku-glb: idle must report facialState==="smirk"');

      let wPh = 0;
      for (let f = 0; f < 24; f++) {
        simT += dt;
        wPh += dt * 6.2;
        handle.updateGLB(dt, simT, {
          speed: 2.55, runPh: wPh, grounded: true, vy: 0, face: 0, posture: 'stand', postureW: 0, walkMode: true,
        }, null);
        assertObjectTreeFinite(handle.root, `gojo-shinjuku-glb:face_walk#${f}`);
      }
      assert.equal(handle.getPoseDebug().facialState, 'smirk', 'gojo-shinjuku-glb: walk must report facialState==="smirk"');

      for (let f = 0; f < 16; f++) {
        simT += dt;
        applyPreviewPose(handle, 'idle', simT, dt);
        assertObjectTreeFinite(handle.root, `gojo-shinjuku-glb:face_preview_idle#${f}`);
      }
      assert.equal(handle.getPoseDebug().facialState, 'smirk', 'gojo-shinjuku-glb: preview("idle") must report facialState==="smirk"');

      // 2) 'focus' on run and early punch (Hit 0 & Hit 1)
      let rPh = 0;
      for (let f = 0; f < 24; f++) {
        simT += dt;
        rPh += dt * 11.2;
        handle.updateGLB(dt, simT, {
          speed: 7.6, runPh: rPh, grounded: true, vy: 0, face: 0, posture: 'stand', postureW: 0, walkMode: false,
        }, null);
        assertObjectTreeFinite(handle.root, `gojo-shinjuku-glb:face_run#${f}`);
      }
      assert.equal(handle.getPoseDebug().facialState, 'focus', 'gojo-shinjuku-glb: run must report facialState==="focus"');

      for (const earlyCombo of [0, 1]) {
        const dur = earlyCombo === 0 ? 0.26 : 0.28;
        for (let f = 0; f < 10; f++) {
          simT += dt;
          handle.updateGLB(dt, simT, {
            speed: 1.0, runPh: 0, grounded: true, vy: 0, face: 0, posture: 'stand',
            atk: Math.max(0.02, dur - f * dt), atkDur: dur, combo: earlyCombo, unarmedAtk: true, combatStyle: 'brawler',
          }, null);
          assertObjectTreeFinite(handle.root, `gojo-shinjuku-glb:face_punch${earlyCombo}#${f}`);
        }
        assert.equal(
          handle.getPoseDebug().facialState,
          'focus',
          `gojo-shinjuku-glb: early punch combo ${earlyCombo} must report facialState==="focus"`
        );
      }

      // 3) 'shout' with jawOpen > 0.05 on Hit 3 punch AND skill unleash (+ Black Flash straight fist extension at impact au~0.305)
      let peakHit3Jaw = 0;
      let hit3ImpactFistZ = -Infinity;
      for (let f = 0; f < 20; f++) {
        simT += dt;
        const rem3 = Math.max(0.02, 0.44 - f * dt);
        handle.updateGLB(dt, simT, {
          speed: 0.8, runPh: 0, grounded: true, vy: 0, face: 0, posture: 'stand',
          atk: rem3, atkDur: 0.44, combo: 3, unarmedAtk: true, combatStyle: 'brawler',
        }, null);
        assertObjectTreeFinite(handle.root, `gojo-shinjuku-glb:face_punch3#${f}`);
        const d3 = handle.getPoseDebug();
        assert.equal(d3.facialState, 'shout', `gojo-shinjuku-glb: Hit 3 punch f=${f} must report facialState==="shout"`);
        peakHit3Jaw = Math.max(peakHit3Jaw, d3.jawOpen);
        if (Math.abs((1 - rem3 / 0.44) - 0.305) < 0.04) {
          hit3ImpactFistZ = Math.max(hit3ImpactFistZ, handle.getWeaponTipWorldPos(new THREE.Vector3()).z);
        }
      }
      assert.ok(peakHit3Jaw > 0.05, `gojo-shinjuku-glb: Hit 3 punch must open jaw (> 0.05), got ${peakHit3Jaw.toFixed(4)}`);
      assert.ok(
        hit3ImpactFistZ > 0.35,
        `gojo-shinjuku-glb: Hit 3 Black Flash right fist must be extended forward (>0.35m) at impact au~0.305, got z=${hit3ImpactFistZ.toFixed(3)}m`
      );

      const voidDur = ANIME_HERO_SKILL_MAP.gojo_void.dur;
      let peakUnleashJaw = 0;
      for (let f = 0; f < 22; f++) {
        simT += dt;
        const u = 0.66 + (f / 22) * 0.24; // strictly past freeze fraction (0.58)
        handle.updateGLB(dt, simT, {
          speed: 0, runPh: 0, grounded: true, vy: 0, face: 0, posture: 'stand',
          heroSkill: 'gojo_void', heroSkillT: voidDur * (1 - u), heroSkillDur: voidDur,
        }, null);
        assertObjectTreeFinite(handle.root, `gojo-shinjuku-glb:face_unleash#${f}`);
        const du = handle.getPoseDebug();
        assert.equal(du.facialState, 'shout', `gojo-shinjuku-glb: skill unleash f=${f} must report facialState==="shout"`);
        peakUnleashJaw = Math.max(peakUnleashJaw, du.jawOpen);
      }
      assert.ok(peakUnleashJaw > 0.05, `gojo-shinjuku-glb: skill unleash must open jaw (> 0.05), got ${peakUnleashJaw.toFixed(4)}`);

      // 4) 'chant' with oscillating jawOpen during freeze charge (gojo_void u = 0.06..0.52)
      let chantMinJaw = Infinity;
      let chantMaxJaw = -Infinity;
      for (let f = 0; f < 66; f++) {
        simT += dt;
        const u = 0.06 + (f / 66) * 0.44; // stays strictly below freeze fraction (0.58)
        handle.updateGLB(dt, simT, {
          speed: 0, runPh: 0, grounded: true, vy: 0, face: 0, posture: 'stand',
          heroSkill: 'gojo_void', heroSkillT: voidDur * (1 - u), heroSkillDur: voidDur,
        }, null);
        assertObjectTreeFinite(handle.root, `gojo-shinjuku-glb:face_chant#${f}`);
        const dc = handle.getPoseDebug();
        assert.equal(dc.facialState, 'chant', `gojo-shinjuku-glb: freeze charge f=${f} must report facialState==="chant"`);
        assert.ok(Number.isFinite(dc.jawOpen), `gojo-shinjuku-glb: chant jawOpen non-finite`);
        if (f >= 12) {
          chantMinJaw = Math.min(chantMinJaw, dc.jawOpen);
          chantMaxJaw = Math.max(chantMaxJaw, dc.jawOpen);
        }
      }
      assert.ok(
        chantMaxJaw > 0.05 && (chantMaxJaw - chantMinJaw) > 0.015,
        `gojo-shinjuku-glb: chant jawOpen must oscillate meaningfully (min=${chantMinJaw.toFixed(4)}, max=${chantMaxJaw.toFixed(4)})`
      );

      // 5) Natural blinking cycles in idle without NaN (step 5.5s = 330 frames across 2.8-4.4s cadence)
      let blinkSawOpen = false;
      let blinkSawPeak = false;
      let blinkReopened = false;
      let maxNaturalBlink = 0;
      for (let f = 0; f < 330; f++) {
        simT += dt;
        handle.updateGLB(dt, simT, {
          speed: 0, runPh: 0, grounded: true, vy: 0, face: 0, posture: 'stand', postureW: 0,
          heroSkill: null, heroSkillT: 0, heroSkillDur: 0,
        }, null);
        assertObjectTreeFinite(handle.root, `gojo-shinjuku-glb:face_blink#${f}`);
        const db = handle.getPoseDebug();
        assert.ok(
          Number.isFinite(db.blinkWeight) && db.blinkWeight >= 0 && db.blinkWeight <= 1.0001 &&
          Number.isFinite(db.jawOpen) && Number.isFinite(db.browFurrow),
          `gojo-shinjuku-glb: invalid facial weights during blink cycle (${JSON.stringify(db)})`
        );
        maxNaturalBlink = Math.max(maxNaturalBlink, db.blinkWeight);
        if (!blinkSawOpen && db.blinkWeight < 0.12) blinkSawOpen = true;
        if (blinkSawOpen && db.blinkWeight > 0.45) blinkSawPeak = true;
        if (blinkSawPeak && db.blinkWeight < 0.12) blinkReopened = true;
      }
      assert.equal(blinkSawOpen && blinkSawPeak && blinkReopened, true,
        `gojo-shinjuku-glb: expected full natural blink cycle (open->peak->reopen), maxBlink=${maxNaturalBlink.toFixed(3)}`
      );
      assert.equal(handle.getPoseDebug().orbsVisible, false, 'gojo-shinjuku-glb: orbsVisible must stay false after blink cycle');
    }

    const g2Tip = handle.getWeaponTipWorldPos(new THREE.Vector3());
    assert.ok(
      Number.isFinite(g2Tip.x) && Number.isFinite(g2Tip.y) && Number.isFinite(g2Tip.z),
      'gojo-shinjuku-glb: getWeaponTipWorldPos must be finite'
    );

    rigSummary['gojo-shinjuku-glb'] = {
      height: gojo2Entry.targetHeight,
      bones: handle.rigifyRig.bones.length,
      postureMinY: g2PostureMinY,
      sitKnee: g2SitKnee,
    };

    handle.dispose();
    assert.equal(hostScene.children.length, 0, 'gojo-shinjuku-glb: handle.dispose() must detach root from scene');
    const g2PostDispose = handle.getPoseDebug();
    assert.equal(g2PostDispose.hasOutline, false, 'gojo-shinjuku-glb: dispose() must clear hasOutline');
    assert.equal(g2PostDispose.hasAccentFX, false, 'gojo-shinjuku-glb: dispose() must clear hasAccentFX');
  }

  const fmtPostures = (pm) =>
    `sit=${pm.sit.toFixed(3)},lie=${pm.lie.toFixed(3)},sleep=${pm.sleep.toFixed(3)},crawl=${pm.crawl.toFixed(3)}`;
  console.log(
    `  PASS: Gojo1 (H=${rigSummary['gojo-glb'].height.toFixed(3)}m, ${rigSummary['gojo-glb'].bones}b, postures[${fmtPostures(rigSummary['gojo-glb'].postureMinY)}]); ` +
    `Gojo2-Shinjuku (H=${rigSummary['gojo-shinjuku-glb'].height.toFixed(2)}m, ${rigSummary['gojo-shinjuku-glb'].bones}b Rigify, orbs=false->true->false, sitKnee=${rigSummary['gojo-shinjuku-glb'].sitKnee.toFixed(2)}rad, postures[${fmtPostures(rigSummary['gojo-shinjuku-glb'].postureMinY)}]); ` +
    `Sukuna1 (H=${rigSummary['sukuna-glb'].height.toFixed(3)}m, ${rigSummary['sukuna-glb'].bones}b, postures[${fmtPostures(rigSummary['sukuna-glb'].postureMinY)}]); ` +
    `Sukuna2-Form2 (H=${rigSummary['sukuna-form2-glb'].height.toFixed(3)}m, ${rigSummary['sukuna-form2-glb'].bones}b, postures[${fmtPostures(rigSummary['sukuna-form2-glb'].postureMinY)}]); ` +
    `Shanks (H=${rigSummary['shanks-glb'].height.toFixed(3)}m, ${rigSummary['shanks-glb'].clips} clips, postures[${fmtPostures(rigSummary['shanks-glb'].postureMinY)}], ` +
    `maxRootDrift=${rigSummary['shanks-glb'].maxRootDrift.toExponential(1)}m, GryphonTipDelta=${rigSummary['shanks-glb'].maxTipDelta.toFixed(2)}m), 0 NaN, clean dispose().`
  );
}

/* ============================================================================
 * PART 3: ALL 17 CANON SKILLS (15 + 2 TELEPORTS), 3 DOMAIN EXPANSIONS & POSES
 * ==========================================================================*/
console.log('--- PART 3: All 17 Canon Skills, 3 Domain Expansions & sampleAnimeHeroPose ---');
const vfxSummary = {};
{
  const allSkills = [
    ...ANIME_HERO_SKILL_SETS.gojo,
    ...ANIME_HERO_SKILL_SETS.sukuna,
    ...ANIME_HERO_SKILL_SETS.shanks,
  ];
  assert.equal(ANIME_HERO_SKILL_SETS.gojo.length, 6, 'Gojo must have 6 skills (incl. gojo_teleport)');
  assert.equal(ANIME_HERO_SKILL_SETS.sukuna.length, 6, 'Sukuna must have 6 skills (incl. sukuna_teleport)');
  assert.equal(ANIME_HERO_SKILL_SETS.shanks.length, 5, 'Shanks must have 5 skills');
  assert.equal(ANIME_HERO_SKILL_SETS.young_gojo.length, 6, 'Young Gojo must have 6 skills');
  assert.equal(ANIME_HERO_SKILL_SETS.goku.length, 6, 'Son Goku must have 6 skills');
  assert.equal(Object.keys(ANIME_HERO_SKILL_MAP).length, 29, 'ANIME_HERO_SKILL_MAP must have 29 skills');

  const gojoTpMeta = ANIME_HERO_SKILL_SETS.gojo.find((s) => s.id === 'gojo_teleport');
  const sukunaTpMeta = ANIME_HERO_SKILL_SETS.sukuna.find((s) => s.id === 'sukuna_teleport');
  assert.ok(gojoTpMeta && gojoTpMeta.slot === 7 && gojoTpMeta.key === '6', 'gojo_teleport must be in Gojo skill set with slot 7 key "6"');
  assert.ok(sukunaTpMeta && sukunaTpMeta.slot === 7 && sukunaTpMeta.key === '6', 'sukuna_teleport must be in Sukuna skill set with slot 7 key "6"');

  // Wave 37 + Wave 42: 15 multi-second skills (dur >= 1.1s) + 2 instant teleportation skills (dur === 0.95s, slot 7, key '6')
  const MAJOR_FREEZE_IDS = new Set(['gojo_purple', 'gojo_void', 'sukuna_fuga', 'sukuna_shrine', 'shanks_domain']);
  const TELEPORT_SKILL_IDS = new Set(['gojo_teleport', 'sukuna_teleport']);
  for (const sk of allSkills) {
    if (TELEPORT_SKILL_IDS.has(sk.id)) {
      assert.equal(sk.slot, 7, `${sk.id}: expected slot 7`);
      assert.equal(sk.key, '6', `${sk.id}: expected key '6'`);
      assert.equal(sk.dur, 0.95, `${sk.id}: expected dur === 0.95s, got ${sk.dur}`);
    } else {
      assert.ok(Number.isFinite(sk.dur) && sk.dur >= 1.1, `${sk.id}: expected multi-second dur >= 1.1s, got ${sk.dur}`);
    }
    assert.ok(
      Number.isFinite(sk.freezeDur) && sk.freezeDur > 0 && sk.freezeDur < sk.dur,
      `${sk.id}: expected 0 < freezeDur < dur, got freezeDur=${sk.freezeDur}, dur=${sk.dur}`
    );
    if (MAJOR_FREEZE_IDS.has(sk.id)) {
      assert.ok(sk.dur >= 3.5 && sk.freezeDur >= 1.9, `${sk.id}: major ultimate expected dur>=3.5 & freezeDur>=1.9, got dur=${sk.dur}, freezeDur=${sk.freezeDur}`);
    }
    assert.ok(Array.isArray(sk.hitTimes) && sk.hitTimes.length >= 1, `${sk.id}: must declare non-empty hitTimes`);
    for (let h = 0; h < sk.hitTimes.length; h++) {
      const ht = sk.hitTimes[h];
      assert.ok(
        Number.isFinite(ht) && ht > sk.freezeDur && ht < sk.dur,
        `${sk.id}: hitTimes[${h}]=${ht} must satisfy freezeDur (${sk.freezeDur}) < hitTime < dur (${sk.dur})`
      );
    }
    assert.ok(typeof sk.chant === 'string' && sk.chant.trim().length > 0, `${sk.id}: must declare non-empty chant string`);
  }

  // 3A. Verify sampleAnimeHeroPose across all 15 skills (distinct poses, rKnee <= 0 && lKnee <= 0, 0 NaN)
  const inactivePose = sampleAnimeHeroPose({ heroSkill: null, heroSkillT: 0, heroSkillDur: 0 }, 0, {});
  assert.equal(inactivePose.active, false, 'Inactive heroSkill must return active=false');

  const phaseSamples = [0.15, 0.45, 0.80];
  const combinedVecs = {};
  let maxKneeSeen = -Infinity;
  let poseChecks = 0;

  for (const sk of allSkills) {
    const feat = [];
    let peakLift = 0;
    let peakSpin = 0;
    let peakFov = 0;
    for (let s = 1; s <= 19; s++) {
      const u = s / 20;
      const out = {};
      const res = sampleAnimeHeroPose(
        { heroSkill: sk.id, heroSkillT: sk.dur * (1 - u), heroSkillDur: sk.dur },
        u * sk.dur,
        out
      );
      assert.equal(res.active, true, `${sk.id} at u=${u}: expected active=true`);
      for (const ch of AP_CHANNELS) {
        assert.ok(Number.isFinite(out[ch]), `${sk.id} AP.${ch} non-finite at u=${u}`);
      }
      assert.ok(out.rKnee <= 1e-6 && out.lKnee <= 1e-6, `${sk.id} at u=${u}: knees must be <= 0 (r=${out.rKnee}, l=${out.lKnee})`);
      maxKneeSeen = Math.max(maxKneeSeen, out.rKnee, out.lKnee);
      assert.ok(
        Number.isFinite(res.liftY) && Number.isFinite(res.spinYawAdd) &&
        Number.isFinite(res.camDistAdd) && Number.isFinite(res.camFovAdd),
        `${sk.id}: non-finite meta outputs at u=${u}`
      );
      peakLift = Math.max(peakLift, res.liftY);
      peakSpin = Math.max(peakSpin, Math.abs(res.spinYawAdd));
      peakFov = Math.max(peakFov, res.camFovAdd);
      poseChecks++;
    }
    for (const u of phaseSamples) {
      const out = {};
      sampleAnimeHeroPose({ heroSkill: sk.id, heroSkillT: sk.dur * (1 - u), heroSkillDur: sk.dur }, u * sk.dur, out);
      feat.push(out);
    }
    combinedVecs[sk.id] = feat;

    if (sk.id === 'gojo_void' || sk.id === 'gojo_purple' || sk.id === 'sukuna_fuga') {
      assert.ok(peakLift >= 0.45, `${sk.id}: expected levitation liftY >= 0.45, got ${peakLift}`);
    }
    if (sk.id === 'shanks_gryphon') {
      assert.ok(peakSpin > 3.0, `shanks_gryphon: expected aerial spinYawAdd > 3.0, got ${peakSpin}`);
    }
    if (sk.id === 'gojo_void' || sk.id === 'sukuna_shrine' || sk.id === 'shanks_domain') {
      assert.ok(peakFov >= 7.0, `${sk.id}: expected domain FOV zoom >= 7.0, got ${peakFov}`);
    }
  }

  let minPairDist = Infinity;
  let minPairNames = '';
  for (let i = 0; i < allSkills.length; i++) {
    for (let j = i + 1; j < allSkills.length; j++) {
      const a = combinedVecs[allSkills[i].id];
      const b = combinedVecs[allSkills[j].id];
      let sumSq = 0;
      for (let p = 0; p < phaseSamples.length; p++) {
        const d = poseFeatureDistance(a[p], b[p]);
        sumSq += d * d;
      }
      const dist = Math.sqrt(sumSq);
      if (dist < minPairDist) {
        minPairDist = dist;
        minPairNames = `${allSkills[i].id} vs ${allSkills[j].id}`;
      }
      assert.ok(dist > 0.65, `Distinct pose check failed: ${allSkills[i].id} vs ${allSkills[j].id} L2=${dist.toFixed(3)}`);
    }
  }

  // 3B. Verify createAnimeHeroSkills VFX Engine across ALL 15 skills + 3 domains + 3 basic FX + 3 passive auras
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(50, 16 / 9, 0.1, 1000);
  camera.position.set(0, 4, -9);
  camera.lookAt(0, 1.5, 0);
  camera.updateMatrixWorld(true);

  const P = { pos: new THREE.Vector3(0, 0, 0), face: 0, dead: false };
  const burstCalls = [];
  const shatterCalls = [];
  let shakeCalls = 0;
  let hitStopCalls = 0;

  const fx = createAnimeHeroSkills({
    THREE,
    scene,
    camera,
    hero: createMockHero(),
    P,
    groundY: (x, z) => 0.18 * Math.sin(x * 0.15) + 0.12 * Math.cos(z * 0.15),
    WATER_Y: -2.0,
    earthShatter: {
      shatter(x, z, opts) {
        assert.equal(typeof x, 'number', `earthShatter.shatter x must be number, got ${typeof x}`);
        assert.equal(typeof z, 'number', `earthShatter.shatter z must be number, got ${typeof z}`);
        assert.ok(Number.isFinite(x) && Number.isFinite(z), `earthShatter.shatter coords non-finite: (${x}, ${z})`);
        assert.ok(opts && typeof opts === 'object', `earthShatter.shatter 3rd arg must be options object, got ${typeof opts}`);
        assert.ok(Number.isFinite(opts.radius) && opts.radius > 0, `earthShatter.shatter opts.radius invalid: ${opts.radius}`);
        shatterCalls.push({ x, z, opts });
      },
    },
    burst(...args) {
      assert.equal(args.length, 7, `burst(...) MUST receive exactly 7 args, got ${args.length}`);
      for (let i = 0; i < 7; i++) {
        assert.equal(typeof args[i], 'number', `burst arg[${i}] must be number, got ${typeof args[i]}`);
        assert.ok(Number.isFinite(args[i]), `burst arg[${i}] must be finite, got ${args[i]}`);
      }
      burstCalls.push(args);
    },
    addShake: () => { shakeCalls++; },
    addHitStop: () => { hitStopCalls++; },
  });

  // Idle check: strictly 0 DC
  const idleSt = fx.getActiveStats();
  assert.equal(idleSt.drawCalls, 0, `Idle drawCalls must be 0, got ${idleSt.drawCalls}`);
  assert.equal(idleSt.visibleMeshes, 0, `Idle visibleMeshes must be 0, got ${idleSt.visibleMeshes}`);
  assert.equal(idleSt.naNCount, 0, `Idle naNCount must be 0, got ${idleSt.naNCount}`);
  assert.equal(idleSt.cutsceneActive, false, 'Idle cutsceneActive must be false');
  assert.equal(fx.getActiveDomain().active, false, 'Idle getActiveDomain().active must be false');

  // Verify passive aura = 0 DC for null/Kaito, > 0 DC for gojo/sukuna/shanks
  fx.updatePassiveAura(null, P.pos, 0, 1 / 60, 0.1);
  assert.equal(fx.getActiveStats().drawCalls, 0, 'Passive aura for Kaito/null must cost 0 DC');

  // Locate flat ground mandala InstancedMesh & sculpted domain meshes
  let mandalaInst = null;
  let shrineRoofs = null;
  let shrineSkull = null;
  let shrineEyes = null;
  let shanksVortex = null;
  scene.traverse((obj) => {
    if (obj.isInstancedMesh && obj.geometry?.getAttribute('aMandParam')) mandalaInst = obj;
    if (obj.name === 'animeMalevolentShrineRoofs') shrineRoofs = obj;
    if (obj.name === 'animeMalevolentShrineSkull') shrineSkull = obj;
    if (obj.name === 'animeMalevolentShrineEyes') shrineEyes = obj;
    if (obj.name === 'animeShanksHakiVortex') shanksVortex = obj;
  });
  assert.ok(mandalaInst, 'Must locate pooled ground mandala InstancedMesh');
  assert.ok(shrineRoofs && shrineSkull && shrineEyes, 'Must locate sculpted Malevolent Shrine meshes');
  assert.ok(shanksVortex, 'Must locate Shanks Haki vortex mesh');

  // Confirm mandala base PlaneGeometry lies flat at y === 0
  const mPos = mandalaInst.geometry.getAttribute('position');
  for (let i = 0; i < mPos.count; i++) {
    assert.ok(Math.abs(mPos.getY(i)) < 1e-5, `Mandala vertex ${i} not flat (y=${mPos.getY(i)})`);
  }

  const _m = new THREE.Matrix4();
  const _p = new THREE.Vector3();
  const _q = new THREE.Quaternion();
  const _s = new THREE.Vector3();

  let peakDrawCalls = 0;
  let maxMandalaTilt = 0;
  let mandalaChecks = 0;
  let totalFrames = 0;
  let simT = 0;

  const validateVFXFrame = (label) => {
    const st = fx.getActiveStats();
    peakDrawCalls = Math.max(peakDrawCalls, st.drawCalls);
    assert.ok(st.drawCalls <= 22, `Peak DC exceeded 22: got ${st.drawCalls} (${label})`);
    assert.equal(st.naNCount, 0, `getActiveStats().naNCount != 0 (${st.naNCount}) at ${label}`);

    scene.updateMatrixWorld(true);
    scene.traverse((obj) => {
      for (let i = 0; i < 16; i++) {
        assert.ok(Number.isFinite(obj.matrixWorld.elements[i]), `VFX matrixWorld[${i}] non-finite (${label})`);
      }
      if (obj.isInstancedMesh && obj.visible && obj.count > 0) {
        const arr = obj.instanceMatrix.array;
        for (let k = 0; k < obj.count * 16; k++) {
          assert.ok(Number.isFinite(arr[k]), `InstancedMesh matrix[${k}] non-finite (${label})`);
        }
        for (const aName of Object.keys(obj.geometry.attributes)) {
          const attr = obj.geometry.attributes[aName];
          if (attr.isInstancedBufferAttribute) {
            const lim = Math.min(attr.array.length, obj.count * attr.itemSize);
            for (let k = 0; k < lim; k++) {
              assert.ok(Number.isFinite(attr.array[k]), `Instanced attr ${aName}[${k}] non-finite (${label})`);
            }
          }
        }
      }
    });

    if (mandalaInst.visible && mandalaInst.count > 0) {
      for (let i = 0; i < mandalaInst.count; i++) {
        mandalaInst.getMatrixAt(i, _m);
        _m.decompose(_p, _q, _s);
        const tilt = Math.max(Math.abs(_q.x), Math.abs(_q.z));
        maxMandalaTilt = Math.max(maxMandalaTilt, tilt);
        assert.ok(
          Math.abs(_q.x) < 1e-4 && Math.abs(_q.z) < 1e-4,
          `Mandala[${i}] must stay strictly horizontal (|q.x|<1e-4 && |q.z|<1e-4), got (${_q.x}, ${_q.z}) at ${label}`
        );
        mandalaChecks++;
      }
    }
  };

  // Explicit 3 Domain Expansion verification (Wave 37: world freezes during charge, domain deploys RIGHT at freezeDur!)
  let sawGojoVoidFreeze = false;
  let sawSukunaShrineSlashField = false;
  let sawSukunaShrineMeshes = false;
  let sawShanksDomainVortex = false;

  // 1) Gojo Unlimited Void (freezeDur = 2.25s -> deploys right after unfreeze)
  fx.trigger('gojo_void', new THREE.Vector3(0, 0, 0), 0, new THREE.Vector3(0, 0, 6));
  assert.equal(fx.getActiveStats().cutsceneActive, true, 'gojo_void must activate cutsceneActive');
  assert.equal(fx.isWorldFrozen(), true, 'gojo_void must freeze world immediately on trigger');
  assert.equal(fx.getActiveDomain().active, false, 'gojo_void domain must hold deployment until freezeDur');
  for (let f = 0; f < Math.ceil((ANIME_HERO_SKILL_MAP.gojo_void.freezeDur + 0.55) * 60); f++) {
    simT += 1 / 60;
    totalFrames++;
    fx.updatePassiveAura('gojo', P.pos, 0, 1 / 60, simT);
    fx.update(1 / 60, simT);
    const dom = fx.getActiveDomain();
    if (dom.active && dom.id === 'gojo_void' && dom.freezeEnemies === true && dom.slashField === false && dom.radius >= 15) {
      sawGojoVoidFreeze = true;
    }
    validateVFXFrame(`gojo_void_f${f}`);
  }
  assert.equal(fx.isWorldFrozen(), false, 'gojo_void must unfreeze world once past freezeDur');
  assert.equal(sawGojoVoidFreeze, true, 'gojo_void must report getActiveDomain().freezeEnemies === true after freezeDur');

  // 2) Sukuna Malevolent Shrine (freezeDur = 2.30s -> deploys right after unfreeze)
  fx.trigger('sukuna_shrine', new THREE.Vector3(2, 0, 2), 0.3, new THREE.Vector3(2, 0, 10));
  assert.equal(fx.isWorldFrozen(), true, 'sukuna_shrine must freeze world during charge');
  for (let f = 0; f < Math.ceil((ANIME_HERO_SKILL_MAP.sukuna_shrine.freezeDur + 0.60) * 60); f++) {
    simT += 1 / 60;
    totalFrames++;
    fx.updatePassiveAura('sukuna', P.pos, 0.3, 1 / 60, simT);
    fx.update(1 / 60, simT);
    const dom = fx.getActiveDomain();
    if (dom.active && dom.id === 'sukuna_shrine' && dom.slashField === true && dom.freezeEnemies === false && dom.radius >= 18) {
      sawSukunaShrineSlashField = true;
    }
    if (shrineRoofs.visible && shrineSkull.visible && shrineEyes.visible) {
      sawSukunaShrineMeshes = true;
    }
    validateVFXFrame(`sukuna_shrine_f${f}`);
  }
  assert.equal(fx.isWorldFrozen(), false, 'sukuna_shrine must unfreeze world once past freezeDur');
  assert.equal(sawSukunaShrineSlashField, true, 'sukuna_shrine must report getActiveDomain().slashField === true after freezeDur');
  assert.equal(sawSukunaShrineMeshes, true, 'sukuna_shrine must render sculpted 3D Malevolent Shrine meshes after freezeDur');

  // 3) Shanks Yonko Domain (freezeDur = 1.95s -> deploys right after unfreeze)
  fx.trigger('shanks_domain', new THREE.Vector3(-2, 0, 1), -0.4, new THREE.Vector3(-2, 0, 10));
  assert.equal(fx.isWorldFrozen(), true, 'shanks_domain must freeze world during charge');
  for (let f = 0; f < Math.ceil((ANIME_HERO_SKILL_MAP.shanks_domain.freezeDur + 0.60) * 60); f++) {
    simT += 1 / 60;
    totalFrames++;
    fx.updatePassiveAura('shanks', P.pos, -0.4, 1 / 60, simT);
    fx.update(1 / 60, simT);
    const dom = fx.getActiveDomain();
    if (dom.active && dom.id === 'shanks_domain' && shanksVortex.visible) {
      sawShanksDomainVortex = true;
    }
    validateVFXFrame(`shanks_domain_f${f}`);
  }
  assert.equal(fx.isWorldFrozen(), false, 'shanks_domain must unfreeze world once past freezeDur');
  assert.equal(sawShanksDomainVortex, true, 'shanks_domain must activate domain & overhead Haki vortex after freezeDur');

  // Full 30 / 60 / 120 FPS Stress Sweep firing ALL 15 skills + 3 basic FX + 3 passive auras
  const fpsPlan = [
    { fps: 30,  dt: 1 / 30,  profile: 'gojo',   skills: ANIME_HERO_SKILL_SETS.gojo },
    { fps: 60,  dt: 1 / 60,  profile: 'sukuna', skills: ANIME_HERO_SKILL_SETS.sukuna },
    { fps: 120, dt: 1 / 120, profile: 'shanks', skills: ANIME_HERO_SKILL_SETS.shanks },
  ];
  for (const plan of fpsPlan) {
    const start = new THREE.Vector3(0, 0.2, 0);
    const target = new THREE.Vector3(0, 0.2, 10.5);
    for (let sIdx = 0; sIdx < plan.skills.length; sIdx++) {
      fx.trigger(plan.skills[sIdx].id, start, sIdx * 0.25, target);
    }
    // Also exercise basic FX (all combos + counter) for this hero
    for (let c = 0; c < 4; c++) {
      fx.triggerHeroBasicFX(plan.profile, c, start, c * 0.3, c === 3);
    }
    for (let f = 0; f < 72; f++) {
      simT += plan.dt;
      totalFrames++;
      P.pos.set(Math.sin(simT) * 1.5, 0.2, Math.cos(simT) * 1.5);
      P.face = simT * 0.7;
      fx.updatePassiveAura(plan.profile, P.pos, P.face, plan.dt, simT);
      fx.update(plan.dt, simT);
      validateVFXFrame(`${plan.fps}FPS_${plan.profile}_f${f}`);
    }
  }

  // Simultaneous 15-skill worst-case overlap burst to prove peak DC <= 22 even under extreme load
  {
    const oStart = new THREE.Vector3(0, 0.2, 0);
    const oTarget = new THREE.Vector3(0, 0.2, 10.0);
    for (let i = 0; i < allSkills.length; i++) {
      fx.trigger(allSkills[i].id, oStart, i * 0.4, oTarget);
    }
    for (let f = 0; f < 45; f++) {
      simT += 1 / 60;
      totalFrames++;
      fx.updatePassiveAura('sukuna', P.pos, P.face, 1 / 60, simT);
      fx.update(1 / 60, simT);
      validateVFXFrame(`overlap15_f${f}`);
    }
  }

  // Let every cast finish, including Purple's independent three-minute field.
  for (let f = 0; f < 186 * 60; f++) {
    simT += 1 / 60;
    fx.updatePassiveAura(null, P.pos, P.face, 1 / 60, simT);
    fx.update(1 / 60, simT);
  }
  const expSt = fx.getActiveStats();
  assert.equal(expSt.drawCalls, 0, `Expired drawCalls must return to 0, got ${expSt.drawCalls}`);
  assert.equal(expSt.visibleMeshes, 0, `Expired visibleMeshes must return to 0, got ${expSt.visibleMeshes}`);
  assert.equal(expSt.naNCount, 0, `Expired naNCount must be 0, got ${expSt.naNCount}`);
  assert.equal(expSt.cutsceneActive, false, 'Expired cutsceneActive must return to false');
  assert.equal(fx.getActiveDomain().active, false, 'Expired getActiveDomain().active must be false');

  // The opening pose and freeze end quickly. After deployment, each field must
  // stay visible for 180 seconds of unpaused time, even at a low frame rate.
  const stepField = (seconds, frame = 0.05) => {
    for (let f = 0; f < Math.round(seconds / frame); f++) {
      simT += frame;
      fx.update(Math.min(frame,0.05), simT, frame);
    }
  };
  for (const id of ['gojo_void', 'sukuna_shrine', 'gojo_purple']) {
    const purple = id === 'gojo_purple';
    const read = purple ? fx.getActivePurple : fx.getActiveDomain;
    const meta = ANIME_HERO_SKILL_MAP[id];
    assert.equal(purple ? meta.fieldDur : meta.domainDur, 180);
    fx.trigger(id, new THREE.Vector3(), 0, new THREE.Vector3(0, 0, 24));
    stepField(meta.freezeDur + (purple ? 1.1 : 0));
    assert.ok(read().active && Math.abs(read().remaining-180)<1e-6, id+' must start at 3:00');
    if (purple) assert.equal(read().center.z, 24);
    stepField(6);
    assert.equal(fx.isWorldFrozen(), false);
    assert.equal(fx.getActiveStats().cutsceneActive, false);
    const before = read().remaining;
    fx.update(0, simT, 1);
    assert.equal(read().remaining, before, id+' paused timer');
    const stable = fx.getActiveStats().drawCalls;
    assert.ok(stable >= 3 && stable <= 22);
    stepField(84,0.1);
    assert.ok(Math.abs(read().remaining-90)<1e-6, id+' halfway');
    assert.ok(scene.getObjectByName(purple ? 'animePurpleSeal' : 'animeDomainSeal').visible);
    assert.ok(fx.getActiveStats().drawCalls<=22);
    validateVFXFrame(id+'_90s');
    assert.equal(scene.getObjectByName('animeVoidStreams').visible,id==='gojo_void');
    if (!purple) {
      const obstacle = new THREE.Mesh(new THREE.BoxGeometry(),new THREE.MeshBasicMaterial());
      const scenery = new THREE.Group();
      scenery.name = 'sakuraSanctuary';
      scenery.add(obstacle);
      const atmosphere = new THREE.Group();
      atmosphere.name = 'genshin_atmosphere';
      scene.add(scenery, atmosphere);
      const original = obstacle.material;
      const render = () => {
        assert.notEqual(obstacle.material,original);
        assert.equal(atmosphere.visible,false);
        assert.equal(scenery.visible,true);
      };
      fx.renderWorld({render});
      assert.equal(obstacle.material,original);
      assert.equal(atmosphere.visible,true);
      assert.throws(()=>fx.renderWorld({render(){render();throw Error('render interrupted');}}),/render interrupted/);
      assert.equal(obstacle.material,original);
      assert.equal(atmosphere.visible,true);
      camera.position.z=-45;
      fx.renderWorld({render(){assert.equal(obstacle.material,original);assert.ok(atmosphere.visible);}});
      camera.position.z=-9;
      scene.remove(scenery,atmosphere);
      obstacle.material.dispose();
      obstacle.geometry.dispose();
    }
    if (purple) assert.equal(read().pulse,30);
    stepField(89.95);
    assert.ok(read().active && read().remaining>0 && read().remaining<0.051);
    stepField(0.05);
    assert.equal(read().active,false,id+' must expire at 180s');
    stepField(1.2);
    assert.equal(fx.getActiveStats().drawCalls,0,id+' must retire all field meshes and particles');
  }
  const purpleCast = ANIME_HERO_SKILL_MAP.gojo_purple;
  assert.equal(purpleCast.freezeDur,5);
  assert.equal(purpleCast.hitTimes[0],purpleCast.freezeDur+0.1);
  assert.equal(purpleCast.hitTimes[2]-purpleCast.hitTimes[0],1);
  assert.equal(purpleCast.beamHalfWidth,7.2);
  fx.trigger('gojo_purple',new THREE.Vector3(),0,new THREE.Vector3(0,0,24));
  stepField(4.95);
  assert.ok(fx.isWorldFrozen() && !fx.getActivePurple().active);
  const orbs = scene.getObjectByName('animeOrbs');
  const matrix = new THREE.Matrix4(), scale = new THREE.Vector3();
  let maxRadius = 0;
  for (let i=0; i<orbs.count; i++){
    orbs.getMatrixAt(i,matrix);
    maxRadius=Math.max(maxRadius,scale.setFromMatrixScale(matrix).x);
  }
  assert.ok(maxRadius>4.7 && maxRadius<=4.81,'Purple reaches full size before firing');
  stepField(0.2);
  assert.ok(!fx.isWorldFrozen() && !fx.getActivePurple().active);
  stepField(purpleCast.dur-5.15);
  assert.equal(fx.getActivePurple().radius,10);
  fx.trigger('gojo_void',new THREE.Vector3(),0);
  stepField(5);
  assert.ok(fx.getActiveDomain().active && fx.getActivePurple().active);
  fx.trigger('gojo_purple',new THREE.Vector3(2,0,1),0,new THREE.Vector3(2,0,25));
  stepField(purpleCast.dur);
  assert.equal(fx.getActivePurple().center.z,25);
  assert.ok(fx.getActivePurple().remaining>179 && fx.getActiveDomain().remaining<175);
  fx.clear();
  assert.equal(fx.getActivePurple().active,false);
  assert.equal(fx.getActiveDomain().active,false);
  assert.equal(fx.getActiveStats().drawCalls,0);

  // Verify clear() immediately resets active cutscene & VFX to 0 DC
  fx.trigger('sukuna_shrine', new THREE.Vector3(0, 0, 0), 0, new THREE.Vector3(0, 0, 8));
  assert.equal(fx.getActiveStats().cutsceneActive, true, 'sukuna_shrine must activate cutsceneActive');
  fx.clear();
  assert.equal(fx.getActiveStats().cutsceneActive, false, 'clear() must immediately reset cutsceneActive to false');
  assert.equal(fx.getActiveStats().drawCalls, 0, 'clear() must immediately reset drawCalls to 0');

  // Clean dispose() leaves 0 scene children & post-dispose calls are safe no-ops
  fx.dispose();
  assert.equal(scene.children.length, 0, `dispose() must leave 0 scene children, left ${scene.children.length}`);
  fx.trigger('gojo_purple', new THREE.Vector3(), 0, new THREE.Vector3(0, 0, 10));
  fx.update(1 / 60, simT + 0.016);
  assert.equal(scene.children.length, 0, 'Post-dispose calls must remain safe no-ops');

  vfxSummary.peakDC = peakDrawCalls;
  vfxSummary.totalFrames = totalFrames;
  vfxSummary.bursts = burstCalls.length;
  vfxSummary.mandalaChecks = mandalaChecks;
  vfxSummary.maxMandalaTilt = maxMandalaTilt;
  vfxSummary.minPairDist = minPairDist;
  vfxSummary.minPairNames = minPairNames;
  vfxSummary.poseChecks = poseChecks;

  assert.ok(burstCalls.length >= 40, `Expected >= 40 strict 7-arg burst calls, got ${burstCalls.length}`);
  assert.ok(shatterCalls.length >= 2, `Expected >= 2 valid earthShatter.shatter(x, z, opts) calls, got ${shatterCalls.length}`);
  assert.ok(mandalaChecks >= 50, `Expected >= 50 flat mandala checks, got ${mandalaChecks}`);
  assert.ok(shakeCalls >= 3 && hitStopCalls >= 2, `Expected shake (${shakeCalls}) & hitStop (${hitStopCalls}) callbacks`);

  console.log(
    `  PASS: ${allSkills.length}/${allSkills.length} skills + 3 domains (Void freezeEnemies=true, Shrine slashField=true+3D shrine, Shanks vortex) + ` +
    `3 basic FX + 3 passive auras; Idle=0 DC, Peak=${peakDrawCalls}/22 DC across ${totalFrames} frames (30/60/120 FPS), ` +
    `Bursts=${burstCalls.length} (100% 7-arg finite), Shatters=${shatterCalls.length} (100% (x,z,opts)), ` +
    `Mandalas=${mandalaChecks} (maxTilt=${maxMandalaTilt.toExponential(1)}), ` +
    `Poses=${poseChecks} (minPairL2=${minPairDist.toFixed(2)} [${minPairNames}], maxKnee=${maxKneeSeen.toFixed(3)}<=0), ` +
    `Expired=0 DC, Dispose=0 children.`
  );

  // 3C. Wave 36: sampleHeroCutsceneCamera (all 7 major + 8 minor skills) & updateLevitationFX
  const MAJOR_CUTSCENE_SKILLS = [
    'gojo_void', 'gojo_purple',
    'sukuna_shrine', 'sukuna_fuga',
    'shanks_kamusari', 'shanks_haki', 'shanks_domain',
  ];
  const MINOR_CUTSCENE_SKILLS = allSkills
    .map((s) => s.id)
    .filter((id) => !MAJOR_CUTSCENE_SKILLS.includes(id));

  const camScratch = {};
  const idleCam = sampleHeroCutsceneCamera({ heroSkill: null, heroSkillT: 0, heroSkillDur: 0 }, 0, camScratch);
  assert.equal(idleCam, camScratch, 'sampleHeroCutsceneCamera must be zero-GC (return passed outCam)');
  assert.equal(idleCam.active, false, 'Inactive skill must return active === false');
  assert.equal(idleCam.weight, 0, 'Inactive skill must return weight === 0');

  let camCurveSamples = 0;
  let maxMajorWeightStep = 0;
  for (const skId of MAJOR_CUTSCENE_SKILLS) {
    const dur = ANIME_HERO_SKILL_MAP[skId].dur;
    const steps = 60;
    let prev = null;
    let peakW = 0;
    let minDist = Infinity;
    let maxDist = -Infinity;
    let minFov = Infinity;
    let maxFov = -Infinity;

    for (let s = 1; s < steps; s++) {
      const u = s / steps;
      const res = sampleHeroCutsceneCamera(
        { heroSkill: skId, heroSkillT: dur * (1 - u), heroSkillDur: dur },
        u * dur,
        camScratch
      );
      assert.equal(res, camScratch, `${skId}: sampleHeroCutsceneCamera must reuse outCam`);
      assert.equal(res.active, true, `${skId} u=${u.toFixed(3)}: expected active === true`);
      for (const fName of ['weight', 'yawOffset', 'pitchTarget', 'distTarget', 'lookHeight', 'fovAdd', 'roll']) {
        assert.ok(Number.isFinite(res[fName]), `${skId} u=${u.toFixed(3)}: ${fName} non-finite (${res[fName]})`);
      }
      assert.ok(res.weight >= 0 && res.weight <= 1, `${skId}: weight out of [0,1]: ${res.weight}`);
      assert.ok(res.distTarget >= 2.0 && res.distTarget <= 14.0, `${skId}: distTarget out of range: ${res.distTarget}`);
      assert.ok(res.fovAdd >= -12.0 && res.fovAdd <= 16.0, `${skId}: fovAdd out of range: ${res.fovAdd}`);
      assert.ok(Math.abs(res.roll) <= 0.12, `${skId}: roll out of range: ${res.roll}`);
      assert.ok(Math.abs(res.pitchTarget) <= 0.7, `${skId}: pitchTarget out of range: ${res.pitchTarget}`);

      peakW = Math.max(peakW, res.weight);
      minDist = Math.min(minDist, res.distTarget);
      maxDist = Math.max(maxDist, res.distTarget);
      minFov = Math.min(minFov, res.fovAdd);
      maxFov = Math.max(maxFov, res.fovAdd);

      if (prev) {
        const dW = Math.abs(res.weight - prev.weight);
        const dYaw = Math.abs(res.yawOffset - prev.yawOffset);
        const dDist = Math.abs(res.distTarget - prev.distTarget);
        const dFov = Math.abs(res.fovAdd - prev.fovAdd);
        const dRoll = Math.abs(res.roll - prev.roll);
        maxMajorWeightStep = Math.max(maxMajorWeightStep, dW);
        assert.ok(dW < 0.28, `${skId} C2 continuity: weight jump ${dW} at u=${u.toFixed(3)}`);
        assert.ok(dYaw < 0.45, `${skId} C2 continuity: yawOffset jump ${dYaw} at u=${u.toFixed(3)}`);
        assert.ok(dDist < 1.25, `${skId} C2 continuity: distTarget jump ${dDist} at u=${u.toFixed(3)}`);
        assert.ok(dFov < 3.2, `${skId} C2 continuity: fovAdd jump ${dFov} at u=${u.toFixed(3)}`);
        assert.ok(dRoll < 0.025, `${skId} C2 continuity: roll jump ${dRoll} at u=${u.toFixed(3)}`);
      }
      prev = { ...res };
      camCurveSamples++;
    }
    assert.ok(peakW >= 0.90, `${skId}: major cutscene peak weight expected >= 0.90, got ${peakW}`);
    assert.ok(minDist < 3.6 && maxDist > 6.0, `${skId}: expected close-up->reveal dist sweep (${minDist.toFixed(2)}..${maxDist.toFixed(2)})`);
    assert.ok(minFov < -3.0 && maxFov > 8.0, `${skId}: expected telephoto->wide FOV sweep (${minFov.toFixed(2)}..${maxFov.toFixed(2)})`);

    // End of skill (u -> 1) must smoothly ease weight -> 0
    const endSample = sampleHeroCutsceneCamera(
      { heroSkill: skId, heroSkillT: 0.0001, heroSkillDur: dur },
      dur,
      camScratch
    );
    assert.ok(endSample.weight < 0.02, `${skId}: end weight must ease smoothly to ~0, got ${endSample.weight}`);
  }

  for (const skId of MINOR_CUTSCENE_SKILLS) {
    const dur = ANIME_HERO_SKILL_MAP[skId].dur;
    let peakMinorW = 0;
    for (let s = 1; s < 20; s++) {
      const u = s / 20;
      const res = sampleHeroCutsceneCamera(
        { heroSkill: skId, heroSkillT: dur * (1 - u), heroSkillDur: dur },
        u * dur,
        camScratch
      );
      assert.equal(res.active, true, `${skId}: expected active === true`);
      assert.ok(res.weight >= 0 && res.weight <= 0.35 + 1e-6, `${skId}: minor skill weight must stay <= 0.35, got ${res.weight}`);
      for (const fName of ['yawOffset', 'pitchTarget', 'distTarget', 'lookHeight', 'fovAdd', 'roll']) {
        assert.ok(Number.isFinite(res[fName]), `${skId}: ${fName} non-finite`);
      }
      peakMinorW = Math.max(peakMinorW, res.weight);
      camCurveSamples++;
    }
    assert.ok(peakMinorW > 0.15, `${skId}: expected minor combat breath weight > 0.15, got ${peakMinorW}`);
  }

  // Verify updateLevitationFX (0 DC grounded / Kaito; active levitation halo for Gojo/Sukuna/Shanks when flying||gliding; 0 NaN; clean dispose)
  const levScene = new THREE.Scene();
  const levCam = new THREE.PerspectiveCamera(50, 16 / 9, 0.1, 1000);
  const levP = { pos: new THREE.Vector3(0, 0, 0), face: 0 };
  const levFx = createAnimeHeroSkills({ THREE, scene: levScene, camera: levCam, P: levP });

  let levHaloMesh = null;
  levScene.traverse((o) => { if (o.name === 'animeLevitationHalo') levHaloMesh = o; });
  assert.ok(levHaloMesh, 'Must locate animeLevitationHalo mesh inside createAnimeHeroSkills');

  // Grounded check across all profiles + Kaito flying check => strictly 0 DC!
  let levT = 0;
  for (const prof of ['gojo', 'sukuna', 'shanks', null]) {
    levT += 1 / 60;
    levFx.updateLevitationFX(prof, levP.pos, 0, false, false, false, 1 / 60, levT);
    levFx.update(1 / 60, levT);
    const st = levFx.getActiveStats();
    assert.equal(st.drawCalls, 0, `updateLevitationFX grounded (${prof}) must cost 0 DC, got ${st.drawCalls}`);
    assert.equal(levHaloMesh.visible, false, `animeLevitationHalo must stay hidden grounded (${prof})`);
    assert.equal(st.naNCount, 0, `updateLevitationFX grounded (${prof}) naNCount != 0`);
  }
  levT += 1 / 60;
  levFx.updateLevitationFX(null, new THREE.Vector3(0, 12, 0), 0, true, false, true, 1 / 60, levT);
  levFx.update(1 / 60, levT);
  assert.equal(levFx.getActiveStats().drawCalls, 0, 'updateLevitationFX for Kaito (null) while flying must cost 0 DC');

  const levProfilesChecked = [];
  for (const prof of ['gojo', 'sukuna', 'shanks']) {
    const airPos = new THREE.Vector3(3, 14, -2);
    for (const mode of [
      { label: 'flying',  flying: true,  gliding: false, boost: false },
      { label: 'boost',   flying: true,  gliding: false, boost: true },
      { label: 'gliding', flying: false, gliding: true,  boost: false },
    ]) {
      for (let f = 0; f < 16; f++) {
        levT += 1 / 60;
        airPos.x += 0.05;
        levFx.updateLevitationFX(prof, airPos, f * 0.06, mode.flying, mode.gliding, mode.boost, 1 / 60, levT);
        levFx.update(1 / 60, levT);
        assertObjectTreeFinite(levScene, `levFX_${prof}_${mode.label}#${f}`);
      }
      const st = levFx.getActiveStats();
      assert.equal(levHaloMesh.visible, true, `updateLevitationFX ${prof}:${mode.label} must show animeLevitationHalo`);
      assert.ok(st.drawCalls >= 1, `updateLevitationFX ${prof}:${mode.label} expected >= 1 DC, got ${st.drawCalls}`);
      assert.equal(st.naNCount, 0, `updateLevitationFX ${prof}:${mode.label} naNCount != 0`);
    }
    // Land back on ground & let particles expire cleanly to 0 DC
    for (let f = 0; f < 90; f++) {
      levT += 1 / 60;
      levFx.updateLevitationFX(prof, levP.pos, 0, false, false, false, 1 / 60, levT);
      levFx.update(1 / 60, levT);
    }
    const landSt = levFx.getActiveStats();
    assert.equal(levHaloMesh.visible, false, `updateLevitationFX ${prof} grounded must hide animeLevitationHalo`);
    assert.equal(landSt.drawCalls, 0, `updateLevitationFX ${prof} grounded expiry must return to 0 DC, got ${landSt.drawCalls}`);
    assert.equal(landSt.naNCount, 0, `updateLevitationFX ${prof} grounded naNCount != 0`);
    levProfilesChecked.push(prof);
  }

  levFx.dispose();
  assert.equal(levScene.children.length, 0, `levFx.dispose() must leave 0 scene children, left ${levScene.children.length}`);

  console.log(
    `  PASS (Wave 36 Camera & Levitation FX): sampleHeroCutsceneCamera verified across ${MAJOR_CUTSCENE_SKILLS.length} major + ${MINOR_CUTSCENE_SKILLS.length} minor skills ` +
    `(${camCurveSamples} C2 samples, maxΔw=${maxMajorWeightStep.toFixed(3)}, 0 snaps, zero-GC); ` +
    `updateLevitationFX verified for [${levProfilesChecked.join(', ')}] (grounded/Kaito=0 DC, flying+gliding halo active, ` +
    `0 NaN, clean dispose=0 children).`
  );

  // 3D. Wave 37: Multi-Second World-Freeze Charge (isWorldFrozen, getChargeState, clear, dodge-cancel) & triggerFormTransformFX
  {
    const wfScene = new THREE.Scene();
    const wfCam = new THREE.PerspectiveCamera(50, 16 / 9, 0.1, 1000);
    const wfP = {
      pos: new THREE.Vector3(0, 0, 0),
      face: 0,
      heroSkill: null,
      heroSkillT: 0,
      heroSkillDur: 0,
    };
    let wfBursts = 0;
    const wfFx = createAnimeHeroSkills({
      THREE,
      scene: wfScene,
      camera: wfCam,
      P: wfP,
      groundY: () => 0,
      burst(...args) {
        assert.equal(args.length, 7, `Wave 37 burst must receive 7 args, got ${args.length}`);
        for (let i = 0; i < 7; i++) {
          assert.ok(typeof args[i] === 'number' && Number.isFinite(args[i]), `Wave 37 burst arg[${i}] invalid`);
        }
        wfBursts++;
      },
    });

    assert.equal(wfFx.isWorldFrozen(), false, 'Idle isWorldFrozen() must be false');
    const csRef = wfFx.getChargeState();
    assert.equal(csRef.frozen, false, 'Idle getChargeState().frozen must be false');
    assert.equal(csRef.phase, 'idle', 'Idle getChargeState().phase must be idle');
    assert.equal(csRef.chargeProgress, 0, 'Idle getChargeState().chargeProgress must be 0');

    let wfT = 0;
    const dt = 1 / 60;
    let freezeSkillsVerified = 0;

    // Verify all 15 skills freeze cleanly for 0..freezeDur, progress smoothly 0 -> 1, and flip false right at freezeDur!
    for (const sk of allSkills) {
      wfP.heroSkill = sk.id;
      wfP.heroSkillDur = sk.dur;
      wfP.heroSkillT = sk.dur;
      wfFx.trigger(sk.id, wfP.pos, 0, new THREE.Vector3(0, 0, 8));
      assert.equal(wfFx.isWorldFrozen(), true, `${sk.id}: isWorldFrozen() must be true immediately after trigger()`);

      let prevProg = -1;
      let peakPreUnfreezeProg = 0;
      const freezeFrames = Math.floor(sk.freezeDur / dt);
      for (let f = 1; f < freezeFrames; f++) {
        wfT += dt;
        wfP.heroSkillT = Math.max(0.001, sk.dur - f * dt);
        wfFx.update(dt, wfT);
        assert.equal(wfFx.isWorldFrozen(), true, `${sk.id} f=${f}/${freezeFrames}: isWorldFrozen() flipped early`);
        const cs = wfFx.getChargeState();
        assert.equal(cs, csRef, `${sk.id}: getChargeState() must be zero-GC (return same object ref)`);
        assert.equal(cs.frozen, true, `${sk.id}: cs.frozen must be true during charge`);
        assert.equal(cs.skillId, sk.id, `${sk.id}: cs.skillId mismatch (${cs.skillId})`);
        assert.equal(cs.phase, 'charging', `${sk.id}: cs.phase must be 'charging'`);
        assert.ok(
          Number.isFinite(cs.chargeProgress) && cs.chargeProgress >= prevProg - 1e-6 && cs.chargeProgress <= 1,
          `${sk.id}: chargeProgress must increase smoothly (${prevProg} -> ${cs.chargeProgress})`
        );
        if (prevProg >= 0) {
          assert.ok(cs.chargeProgress - prevProg < 0.08, `${sk.id}: chargeProgress jump too large (${cs.chargeProgress - prevProg})`);
        }
        prevProg = cs.chargeProgress;
        peakPreUnfreezeProg = Math.max(peakPreUnfreezeProg, cs.chargeProgress);
      }
      assert.ok(peakPreUnfreezeProg > 0.88, `${sk.id}: chargeProgress expected > 0.88 before unfreeze, got ${peakPreUnfreezeProg}`);

      // Cross freezeDur boundary -> MUST flip false and enter 'unleash' with chargeProgress === 1!
      for (let f = 0; f < 3; f++) {
        wfT += dt;
        wfP.heroSkillT = Math.max(0.001, wfP.heroSkillT - dt);
        wfFx.update(dt, wfT);
      }
      assert.equal(wfFx.isWorldFrozen(), false, `${sk.id}: isWorldFrozen() must flip false right past freezeDur`);
      const postCs = wfFx.getChargeState();
      assert.equal(postCs.frozen, false, `${sk.id}: post-freeze cs.frozen must be false`);
      assert.equal(postCs.phase, 'unleash', `${sk.id}: post-freeze cs.phase must be 'unleash', got ${postCs.phase}`);
      assert.equal(postCs.chargeProgress, 1, `${sk.id}: post-freeze cs.chargeProgress must be 1, got ${postCs.chargeProgress}`);

      wfFx.clear();
      wfP.heroSkill = null;
      wfP.heroSkillT = 0;
      wfP.heroSkillDur = 0;
      assert.equal(wfFx.isWorldFrozen(), false, `${sk.id}: clear() must ensure isWorldFrozen() === false`);
      assert.equal(wfFx.getActiveStats().drawCalls, 0, `${sk.id}: clear() must return to 0 DC`);
      freezeSkillsVerified++;
    }

    // Verify clear() mid-freeze immediately unfreezes & resets to 0 DC
    wfP.heroSkill = 'gojo_purple';
    wfP.heroSkillDur = ANIME_HERO_SKILL_MAP.gojo_purple.dur;
    wfP.heroSkillT = wfP.heroSkillDur;
    wfFx.trigger('gojo_purple', wfP.pos, 0, new THREE.Vector3(0, 0, 8));
    for (let f = 0; f < 25; f++) {
      wfT += dt;
      wfP.heroSkillT -= dt;
      wfFx.update(dt, wfT);
    }
    assert.equal(wfFx.isWorldFrozen(), true, 'gojo_purple mid-charge must be frozen before clear()');
    wfFx.clear();
    assert.equal(wfFx.isWorldFrozen(), false, 'clear() mid-freeze MUST immediately flip isWorldFrozen() to false');
    assert.equal(wfFx.getChargeState().phase, 'idle', 'clear() mid-freeze MUST reset charge phase to idle');
    assert.equal(wfFx.getActiveStats().drawCalls, 0, 'clear() mid-freeze MUST reset drawCalls to 0');

    // Verify P-bound dodge-cancel mid-freeze IMMEDIATELY flips isWorldFrozen() to false across all 3 hero profiles!
    for (const cancelId of ['gojo_void', 'gojo_purple', 'sukuna_shrine', 'shanks_haki']) {
      const sk = ANIME_HERO_SKILL_MAP[cancelId];
      wfP.heroSkill = sk.id;
      wfP.heroSkillDur = sk.dur;
      wfP.heroSkillT = sk.dur;
      wfFx.trigger(sk.id, wfP.pos, 0, new THREE.Vector3(0, 0, 8));
      // Interrupt Purple after fusion but before launch.
      const midFrames = Math.floor((sk.freezeDur * (cancelId==='gojo_purple' ? 0.93 : 0.4)) / dt);
      for (let f = 0; f < midFrames; f++) {
        wfT += dt;
        wfP.heroSkillT = Math.max(0.01, sk.dur - f * dt);
        wfFx.update(dt, wfT);
      }
      assert.equal(wfFx.isWorldFrozen(), true, `${cancelId}: must be frozen before dodge-cancel`);
      // Simulate player dodge-cancel clearing P.heroSkill / P.heroSkillT
      wfP.heroSkill = null;
      wfP.heroSkillT = 0;
      wfP.heroSkillDur = 0;
      assert.equal(wfFx.isWorldFrozen(), false, `${cancelId}: dodge-cancel MUST immediately flip isWorldFrozen() to false`);
      const cState = wfFx.getChargeState();
      assert.equal(cState.frozen, false, `${cancelId}: dodge-cancel must set chargeState.frozen=false`);
      assert.equal(cState.phase, 'idle', `${cancelId}: dodge-cancel must reset chargeState.phase='idle'`);
      if (cancelId==='gojo_purple') {
        for (let f=0;f<180;f++) wfFx.update(dt,wfT+=dt);
        assert.equal(wfFx.getActivePurple().active,false,'Interrupted fusion must not create an impact field');
        assert.equal(wfScene.getObjectByName('animeOrbs').visible,false);
      }
      wfFx.clear();
    }

    // Verify triggerFormTransformFX for Gojo & Sukuna (Form 1 -> 2 and Form 2 -> 1) runs cleanly & settles to 0 DC!
    let transformRuns = 0;
    let transformPeakDC = 0;
    for (const [prof, toF2] of [['gojo', true], ['gojo', false], ['sukuna', true], ['sukuna', false]]) {
      const ok = wfFx.triggerFormTransformFX(new THREE.Vector3(2, 0, -1), prof, toF2);
      assert.equal(ok, true, `triggerFormTransformFX(${prof}, ${toF2}) must return true`);
      assert.equal(wfFx.isWorldFrozen(), false, `triggerFormTransformFX(${prof}, ${toF2}) must NOT freeze world`);
      let sawActiveDC = false;
      for (let f = 0; f < 130; f++) {
        wfT += dt;
        wfFx.update(dt, wfT);
        const st = wfFx.getActiveStats();
        assert.equal(st.naNCount, 0, `triggerFormTransformFX(${prof}, ${toF2}) f=${f}: naNCount != 0`);
        assert.ok(st.drawCalls <= 22, `triggerFormTransformFX(${prof}, ${toF2}) f=${f}: DC exceeded 22 (${st.drawCalls})`);
        if (st.drawCalls > 0) sawActiveDC = true;
        transformPeakDC = Math.max(transformPeakDC, st.drawCalls);
        assertObjectTreeFinite(wfScene, `transformFX_${prof}_${toF2}#${f}`);
      }
      assert.equal(sawActiveDC, true, `triggerFormTransformFX(${prof}, ${toF2}) must emit active transformation FX`);
      const settled = wfFx.getActiveStats();
      assert.equal(settled.drawCalls, 0, `triggerFormTransformFX(${prof}, ${toF2}) must settle to 0 DC, got ${settled.drawCalls}`);
      assert.equal(settled.visibleMeshes, 0, `triggerFormTransformFX(${prof}, ${toF2}) must settle to 0 visibleMeshes`);
      transformRuns++;
    }

    wfFx.dispose();
    assert.equal(wfScene.children.length, 0, 'wfFx.dispose() must leave 0 scene children');

    console.log(
      `  PASS (Wave 37 World-Freeze Charge & Transform FX): ${freezeSkillsVerified}/${allSkills.length} skills verified ` +
      `(isWorldFrozen true->false at freezeDur, zero-GC getChargeState 0->1, clear() & 4x P-bound dodge-cancel instant unfreeze); ` +
      `triggerFormTransformFX ${transformRuns}/4 runs (peakDC=${transformPeakDC}/22, bursts=${wfBursts}, settled=0 DC, 0 NaN, dispose=0 children).`
    );
  }

  // 3E. Wave 38: Brawler Punch & Black Flash VFX (Gojo F2 & Sukuna F1 — 0 sword crescents, 0 slash ribbons, Hit 3 Black Flash lightning, non-blocking, settles to 0 DC)
  {
    const bfScene = new THREE.Scene();
    const bfCam = new THREE.PerspectiveCamera(50, 16 / 9, 0.1, 1000);
    const bfP = {
      pos: new THREE.Vector3(0, 0, 0),
      face: 0,
      atk: 0,
      atkDur: 0.3,
      unarmedAtk: true,
      combatStyle: 'brawler',
      heroSkill: null,
      heroSkillT: 0,
    };
    let bfBursts = 0;
    const bfFx = createAnimeHeroSkills({
      THREE,
      scene: bfScene,
      camera: bfCam,
      hero: createMockHero(),
      P: bfP,
      groundY: () => 0,
      burst(...args) {
        assert.equal(args.length, 7, `Brawler burst must receive 7 args, got ${args.length}`);
        for (let i = 0; i < 7; i++) {
          assert.ok(typeof args[i] === 'number' && Number.isFinite(args[i]), `Brawler burst arg[${i}] non-finite`);
        }
        bfBursts++;
      },
      addShake: () => {},
      addHitStop: () => {},
    });

    const cresMesh = bfScene.getObjectByName('animeCrescents');
    const ribMesh = bfScene.getObjectByName('animeSlashRibbons');
    const lightMesh = bfScene.getObjectByName('animeLightning');
    const ringMesh = bfScene.getObjectByName('animeRings');
    const sweepMesh = bfScene.getObjectByName('animeWeaponSweep');
    assert.ok(cresMesh && ribMesh && lightMesh && ringMesh && sweepMesh, 'Brawler VFX audit must locate pooled crescent/ribbon/lightning/ring/sweep meshes');

    assert.equal(bfFx.getActiveStats().lastBasicStyle, null, 'Idle lastBasicStyle must be null');
    assert.equal(bfFx.getActiveStats().drawCalls, 0, 'Idle brawler VFX drawCalls must be 0');

    let bfT = 0;
    const dt = 1 / 60;
    let bfPeakDC = 0;
    let bfHitsChecked = 0;

    for (const profile of ['gojo', 'sukuna']) {
      for (let comboIdx = 0; comboIdx < 4; comboIdx++) {
        bfP.atk = comboIdx === 3 ? 0.44 : 0.28;
        bfP.atkDur = bfP.atk;
        bfFx.triggerHeroBasicFX(profile, comboIdx, bfP.pos, comboIdx * 0.2, false, { combatStyle: 'brawler' });

        const stNow = bfFx.getActiveStats();
        assert.equal(stNow.lastBasicStyle, 'brawler', `${profile} hit ${comboIdx}: lastBasicStyle must be 'brawler'`);
        assert.equal(stNow.cutsceneActive, false, `${profile} hit ${comboIdx}: brawler punch must NOT lock cutsceneActive`);
        assert.equal(stNow.worldFrozen, false, `${profile} hit ${comboIdx}: brawler punch must NOT freeze world`);
        assert.equal(bfFx.isWorldFrozen(), false, `${profile} hit ${comboIdx}: isWorldFrozen() must stay false`);

        let sawRings = false;
        let sawLightning = false;
        let sawActiveDC = false;
        for (let f = 0; f < 105; f++) {
          bfT += dt;
          bfP.atk = Math.max(0, bfP.atk - dt);
          bfFx.update(dt, bfT);
          const st = bfFx.getActiveStats();
          bfPeakDC = Math.max(bfPeakDC, st.drawCalls);
          if (st.drawCalls > 0) sawActiveDC = true;

          // Zero sword crescents, zero slash ribbons, zero weapon sweep across all brawler punches!
          assert.ok(
            !cresMesh.visible || cresMesh.count === 0,
            `${profile} hit ${comboIdx} f=${f}: brawler punch spawned sword crescents (count=${cresMesh.count})`
          );
          assert.ok(
            !ribMesh.visible || ribMesh.count === 0,
            `${profile} hit ${comboIdx} f=${f}: brawler punch spawned slash ribbons (count=${ribMesh.count})`
          );
          assert.equal(sweepMesh.visible, false, `${profile} hit ${comboIdx} f=${f}: brawler punch leaked animeWeaponSweep`);

          // Non-blocking: never locks cutsceneActive or worldFrozen
          assert.equal(st.cutsceneActive, false, `${profile} hit ${comboIdx} f=${f}: cutsceneActive locked during brawler punch`);
          assert.equal(st.worldFrozen, false, `${profile} hit ${comboIdx} f=${f}: worldFrozen locked during brawler punch`);
          assert.equal(bfFx.isWorldFrozen(), false, `${profile} hit ${comboIdx} f=${f}: isWorldFrozen() became true during brawler punch`);
          assert.equal(st.naNCount, 0, `${profile} hit ${comboIdx} f=${f}: naNCount != 0`);
          assert.ok(st.drawCalls <= 22, `${profile} hit ${comboIdx} f=${f}: DC exceeded 22 (${st.drawCalls})`);
          assertObjectTreeFinite(bfScene, `brawler_${profile}_hit${comboIdx}#${f}`);

          if (ringMesh.visible && ringMesh.count > 0) sawRings = true;
          if (lightMesh.visible && lightMesh.count > 0) sawLightning = true;
        }

        assert.equal(sawActiveDC, true, `${profile} hit ${comboIdx}: expected active brawler punch VFX draw calls`);
        assert.equal(sawRings, true, `${profile} hit ${comboIdx}: expected brawler shockwave rings`);
        if (comboIdx === 3) {
          assert.equal(sawLightning, true, `${profile} Hit 3: Black Flash MUST activate lightning bolts!`);
        }

        const settled = bfFx.getActiveStats();
        assert.equal(settled.drawCalls, 0, `${profile} hit ${comboIdx}: brawler punch VFX must settle cleanly to 0 DC, got ${settled.drawCalls}`);
        assert.equal(settled.visibleMeshes, 0, `${profile} hit ${comboIdx}: must settle to 0 visibleMeshes`);
        assert.equal(settled.naNCount, 0, `${profile} hit ${comboIdx}: settled naNCount != 0`);
        bfHitsChecked++;
      }
    }

    // Standard mode backward-compatibility & clear() reset check
    bfFx.triggerHeroBasicFX('gojo', 0, bfP.pos, 0, false);
    assert.equal(bfFx.getActiveStats().lastBasicStyle, 'standard', 'Standard triggerHeroBasicFX without opts must set lastBasicStyle==="standard"');
    bfFx.clear();
    assert.equal(bfFx.getActiveStats().lastBasicStyle, null, 'clear() must reset lastBasicStyle to null');
    assert.equal(bfFx.getActiveStats().drawCalls, 0, 'clear() must reset drawCalls to 0');

    bfFx.dispose();
    assert.equal(bfScene.children.length, 0, 'bfFx.dispose() must leave 0 scene children');

    console.log(
      `  PASS (Wave 38 Brawler Punch & Black Flash VFX): ${bfHitsChecked}/8 Gojo+Sukuna brawler hits verified ` +
      `(lastBasicStyle='brawler', 0 sword crescents, 0 slash ribbons, 0 sweep, Hit 3 Black Flash lightning active, ` +
      `cutsceneActive=false & worldFrozen=false, peakDC=${bfPeakDC}/22, bursts=${bfBursts}, settled=0 DC, dispose=0 children).`
    );
  }

  // 3F. Wave 39: JJK Sonic Dash VFX (Gojo F1/F2 & Sukuna F1/F2 + NaN/zero-dir guards) & All 4 Forms' Upgraded triggerHeroBasicFX
  {
    const w39Scene = new THREE.Scene();
    const w39Cam = new THREE.PerspectiveCamera(50, 16 / 9, 0.1, 1000);
    const w39P = {
      pos: new THREE.Vector3(0, 0, 0),
      face: 0.35,
      atk: 0,
      atkDur: 0.24,
      unarmedAtk: true,
      combatStyle: 'brawler',
      heroSkill: null,
      heroSkillT: 0,
    };
    let w39Bursts = 0;
    const w39Fx = createAnimeHeroSkills({
      THREE,
      scene: w39Scene,
      camera: w39Cam,
      hero: createMockHero(),
      P: w39P,
      groundY: () => 0,
      burst(...args) {
        assert.equal(args.length, 7, `Wave 39 burst must receive 7 args, got ${args.length}`);
        for (let i = 0; i < 7; i++) {
          assert.ok(typeof args[i] === 'number' && Number.isFinite(args[i]), `Wave 39 burst arg[${i}] non-finite`);
        }
        w39Bursts++;
      },
      addShake: () => {},
      addHitStop: () => {},
    });

    const ringMesh = w39Scene.getObjectByName('animeRings');
    const pillarMesh = w39Scene.getObjectByName('animePillars');
    const afterimageMesh = w39Scene.getObjectByName('animeAfterimages');
    const lightMesh = w39Scene.getObjectByName('animeLightning');
    const cresMesh = w39Scene.getObjectByName('animeCrescents');
    const ribMesh = w39Scene.getObjectByName('animeSlashRibbons');
    const sweepMesh = w39Scene.getObjectByName('animeWeaponSweep');
    const mandMesh = w39Scene.getObjectByName('animeGroundMandalas');
    assert.ok(
      ringMesh && pillarMesh && afterimageMesh && lightMesh && cresMesh && ribMesh && sweepMesh && mandMesh,
      'Wave 39 VFX audit must locate pooled ring/pillar/afterimage/lightning/crescent/ribbon/sweep/mandala meshes'
    );

    // Idle dash stats check
    const initDashSt = w39Fx.getActiveStats();
    assert.equal(initDashSt.lastDashProfile, null, 'Idle lastDashProfile must be null');
    assert.equal(initDashSt.dashFxCount, 0, 'Idle dashFxCount must be 0');
    assert.equal(initDashSt.drawCalls, 0, 'Idle drawCalls must be 0');

    // Unsupported profiles must cleanly no-op without mutating counters
    assert.equal(w39Fx.triggerHeroDashFX('shanks', w39P.pos, { x: 0, z: 1 }, null), false, 'shanks must return false for triggerHeroDashFX');
    assert.equal(w39Fx.triggerHeroDashFX(null, w39P.pos, { x: 0, z: 1 }, null), false, 'null profile must return false for triggerHeroDashFX');
    assert.equal(w39Fx.getActiveStats().dashFxCount, 0, 'Rejected profiles must not increment dashFxCount');
    assert.equal(w39Fx.getActiveStats().lastDashProfile, null, 'Rejected profiles must not set lastDashProfile');

    let w39T = 0;
    const dt = 1 / 60;
    let dashCasesPassed = 0;
    let dashPeakDC = 0;

    const dashCases = [
      { label: 'gojo_f1',    profile: 'gojo',   pos: new THREE.Vector3(0, 0, 0),      dir: { x: 0, z: 1 },          opts: { formTier: 1, charId: 'gojo-glb' } },
      { label: 'gojo_f2',    profile: 'gojo',   pos: new THREE.Vector3(1.5, 0, -0.5), dir: { x: 0.6, z: 0.8 },      opts: { formTier: 2, charId: 'gojo-shinjuku-glb' } },
      { label: 'sukuna_f1',  profile: 'sukuna', pos: new THREE.Vector3(-1, 0, 1),     dir: { x: 0, z: 1 },          opts: { formTier: 1, charId: 'sukuna-glb' } },
      { label: 'sukuna_f2',  profile: 'sukuna', pos: new THREE.Vector3(2, 0, 0.5),    dir: { x: -0.7, z: 0.7 },     opts: { formTier: 2, charId: 'sukuna-form2-glb' } },
      { label: 'gojo_zero',  profile: 'gojo',   pos: { x: NaN, y: NaN, z: NaN },      dir: { x: 0, z: 0 },          opts: { formTier: 2 } },
      { label: 'sukuna_nan', profile: 'sukuna', pos: new THREE.Vector3(0, 0, 0),      dir: { x: NaN, z: Infinity }, opts: { formTier: 1 } },
      { label: 'sukuna_nil', profile: 'sukuna', pos: new THREE.Vector3(0, 0, 0),      dir: null,                    opts: null },
    ];

    for (let idx = 0; idx < dashCases.length; idx++) {
      const tc = dashCases[idx];
      const ok = w39Fx.triggerHeroDashFX(tc.profile, tc.pos, tc.dir, tc.opts);
      assert.equal(ok, true, `triggerHeroDashFX(${tc.label}) must return true`);

      const stNow = w39Fx.getActiveStats();
      assert.equal(stNow.lastDashProfile, tc.profile, `${tc.label}: lastDashProfile mismatch`);
      assert.equal(stNow.dashFxCount, idx + 1, `${tc.label}: dashFxCount expected ${idx + 1}, got ${stNow.dashFxCount}`);
      assert.equal(stNow.cutsceneActive, false, `${tc.label}: dash FX must NOT set cutsceneActive`);
      assert.equal(stNow.worldFrozen, false, `${tc.label}: dash FX must NOT set worldFrozen`);
      assert.equal(w39Fx.isWorldFrozen(), false, `${tc.label}: isWorldFrozen() must stay false`);

      let sawRings = false;
      let sawWindCone = false;
      let sawAfterimages = false;
      let sawLightning = false;
      for (let f = 0; f < 48; f++) {
        w39T += dt;
        w39Fx.update(dt, w39T);
        const st = w39Fx.getActiveStats();
        dashPeakDC = Math.max(dashPeakDC, st.drawCalls);
        assert.equal(st.cutsceneActive, false, `${tc.label} f=${f}: cutsceneActive became true during dash FX`);
        assert.equal(st.worldFrozen, false, `${tc.label} f=${f}: worldFrozen became true during dash FX`);
        assert.equal(w39Fx.isWorldFrozen(), false, `${tc.label} f=${f}: isWorldFrozen() became true during dash FX`);
        assert.equal(st.naNCount, 0, `${tc.label} f=${f}: naNCount != 0`);
        assert.ok(st.drawCalls <= 22, `${tc.label} f=${f}: DC exceeded 22 (${st.drawCalls})`);
        assertObjectTreeFinite(w39Scene, `dashFX_${tc.label}#${f}`);

        if (ringMesh.visible && ringMesh.count > 0) sawRings = true;
        if (pillarMesh.visible && pillarMesh.count > 0) sawWindCone = true;
        if (afterimageMesh.visible && afterimageMesh.count > 0) sawAfterimages = true;
        if (lightMesh.visible && lightMesh.count > 0) sawLightning = true;
      }
      assert.equal(sawRings, true, `${tc.label}: dash FX must spawn active shockwave rings`);
      assert.equal(sawWindCone, true, `${tc.label}: dash FX must spawn directional wind cone (animePillars)`);
      assert.equal(sawAfterimages, true, `${tc.label}: dash FX must spawn afterimages`);
      assert.equal(sawLightning, true, `${tc.label}: dash FX must spawn lightning arcs`);

      const settled = w39Fx.getActiveStats();
      assert.equal(settled.drawCalls, 0, `${tc.label}: dash FX must settle cleanly to 0 DC, got ${settled.drawCalls}`);
      assert.equal(settled.visibleMeshes, 0, `${tc.label}: dash FX must settle to 0 visibleMeshes`);
      assert.equal(settled.naNCount, 0, `${tc.label}: settled naNCount != 0`);
      dashCasesPassed++;
    }

    w39Fx.clear();
    assert.equal(w39Fx.getActiveStats().lastDashProfile, null, 'clear() must reset lastDashProfile to null');
    assert.equal(w39Fx.getActiveStats().dashFxCount, 0, 'clear() must reset dashFxCount to 0');
    assert.equal(w39Fx.getActiveStats().drawCalls, 0, 'clear() must reset drawCalls to 0');

    // All 4 Gojo & Sukuna forms' upgraded triggerHeroBasicFX (Hits 0-3)
    const fourFormSpecs = [
      { label: 'gojo_f1_std',     profile: 'gojo',   combatStyle: 'standard', charId: 'gojo-glb' },
      { label: 'gojo_f2_brawler', profile: 'gojo',   combatStyle: 'brawler',  charId: 'gojo-shinjuku-glb' },
      { label: 'sukuna_f1_brawl', profile: 'sukuna', combatStyle: 'brawler',  charId: 'sukuna-glb' },
      { label: 'sukuna_f2_std',   profile: 'sukuna', combatStyle: 'standard', charId: 'sukuna-form2-glb' },
    ];
    let fourFormHitsPassed = 0;
    let basicPeakDC = 0;
    for (const form of fourFormSpecs) {
      const isBrawler = form.combatStyle === 'brawler';
      const durs = isBrawler ? [0.19, 0.21, 0.24, 0.34] : [0.21, 0.23, 0.26, 0.36];
      for (let comboIdx = 0; comboIdx < 4; comboIdx++) {
        w39P.combatStyle = form.combatStyle;
        w39P.atk = durs[comboIdx];
        w39P.atkDur = durs[comboIdx];
        const ok = w39Fx.triggerHeroBasicFX(form.profile, comboIdx, w39P.pos, comboIdx * 0.25, false, {
          combatStyle: form.combatStyle,
          charId: form.charId,
        });
        assert.equal(ok, true, `${form.label} hit ${comboIdx}: triggerHeroBasicFX must return true`);
        assert.equal(
          w39Fx.getActiveStats().lastBasicStyle,
          form.combatStyle,
          `${form.label} hit ${comboIdx}: lastBasicStyle expected ${form.combatStyle}`
        );

        let sawRings = false;
        let sawWindCone = false;
        let sawMandala = false;
        let peakBolts = 0;
        for (let f = 0; f < 96; f++) {
          w39T += dt;
          w39P.atk = Math.max(0, w39P.atk - dt);
          w39Fx.update(dt, w39T);
          const st = w39Fx.getActiveStats();
          basicPeakDC = Math.max(basicPeakDC, st.drawCalls);
          assert.equal(st.cutsceneActive, false, `${form.label} hit ${comboIdx} f=${f}: cutsceneActive locked`);
          assert.equal(st.worldFrozen, false, `${form.label} hit ${comboIdx} f=${f}: worldFrozen locked`);
          assert.equal(w39Fx.isWorldFrozen(), false, `${form.label} hit ${comboIdx} f=${f}: isWorldFrozen() became true`);
          assert.equal(st.naNCount, 0, `${form.label} hit ${comboIdx} f=${f}: naNCount != 0`);
          assert.ok(st.drawCalls <= 22, `${form.label} hit ${comboIdx} f=${f}: DC exceeded 22 (${st.drawCalls})`);
          assertObjectTreeFinite(w39Scene, `w39basic_${form.label}_h${comboIdx}#${f}`);

          if (isBrawler) {
            assert.ok(
              !cresMesh.visible || cresMesh.count === 0,
              `${form.label} hit ${comboIdx} f=${f}: brawler spawned crescents (${cresMesh.count})`
            );
            assert.ok(
              !ribMesh.visible || ribMesh.count === 0,
              `${form.label} hit ${comboIdx} f=${f}: brawler spawned slash ribbons (${ribMesh.count})`
            );
            assert.equal(sweepMesh.visible, false, `${form.label} hit ${comboIdx} f=${f}: brawler leaked animeWeaponSweep`);
          }
          if (ringMesh.visible && ringMesh.count > 0) sawRings = true;
          if (pillarMesh.visible && pillarMesh.count > 0) sawWindCone = true;
          if (mandMesh.visible && mandMesh.count > 0) sawMandala = true;
          if (lightMesh.visible && lightMesh.count > 0) peakBolts = Math.max(peakBolts, lightMesh.count);
        }

        assert.equal(sawRings, true, `${form.label} hit ${comboIdx}: expected upgraded shockwave rings`);
        if (comboIdx <= 2) {
          assert.equal(sawWindCone, true, `${form.label} hit ${comboIdx}: expected wind-punch cone`);
        }
        if (comboIdx === 3) {
          assert.ok(
            peakBolts >= 10,
            `${form.label} Hit 3 Black Flash: expected >= 10 active lightning bolts, got ${peakBolts}`
          );
          assert.equal(sawMandala, true, `${form.label} Hit 3 Black Flash: expected flat ground mandala`);
        }

        const settled = w39Fx.getActiveStats();
        assert.equal(settled.drawCalls, 0, `${form.label} hit ${comboIdx}: must settle cleanly to 0 DC, got ${settled.drawCalls}`);
        assert.equal(settled.visibleMeshes, 0, `${form.label} hit ${comboIdx}: must settle to 0 visibleMeshes`);
        assert.equal(settled.naNCount, 0, `${form.label} hit ${comboIdx}: settled naNCount != 0`);
        fourFormHitsPassed++;
      }
    }

    w39Fx.dispose();
    assert.equal(w39Scene.children.length, 0, 'w39Fx.dispose() must leave 0 scene children');

    console.log(
      `  PASS (Wave 39 Sonic Dash & 4-Form Punch VFX): ${dashCasesPassed}/7 triggerHeroDashFX cases ` +
      `(Gojo F1/F2, Sukuna F1/F2 + NaN/zero/null dir guards; rings+cone+afterimages+lightning active, ` +
      `cutsceneActive=false & worldFrozen=false, peakDC=${dashPeakDC}/22, settled=0 DC); ` +
      `${fourFormHitsPassed}/16 4-form triggerHeroBasicFX hits verified (brawler 0 crescents/0 ribbons/0 sweep, ` +
      `Hit 3 Black Flash >=10 bolts, peakDC=${basicPeakDC}/22, bursts=${w39Bursts}, settled=0 DC, dispose=0 children).`
    );
  }
}

/* ============================================================================
 * PART 4: LOCOMOTION INTEGRATION (gojo_warp, shanks_kamusari, gojo_void, hideKaitoGear)
 * ==========================================================================*/
console.log('--- PART 4: Locomotion Integration (Warp, Blitz, Void Lift/FOV & hideKaitoGear) ---');
{
  const heightFn = (x, z) => 0.35 * Math.sin(x * 0.14) + 0.25 * Math.cos(z * 0.12);
  const scene = new THREE.Scene();
  const hero = createMockHero();
  scene.add(hero.root);

  const mockVRM = createMockVRM();
  hero.vrmWrap.add(mockVRM.vrm.scene);

  // Switchable active avatar so we test BOTH hideKaitoGear=true (Gojo/Sukuna/Shanks) & false (Kaito)
  let currentAvatar = {
    kind: 'glb',
    entry: { id: 'gojo-glb', hideKaitoGear: true, winglessFlight: true, skillProfile: 'gojo' },
    swordMount: new THREE.Group(),
    sayaMount: new THREE.Group(),
  };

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
    exSkillStart: new THREE.Vector3(),
    exSkillEnd: new THREE.Vector3(),
    heroSkill: null,
    heroSkillT: 0,
    heroSkillDur: 0,
    heroSkillHitMask: 0,
    heroSkillStart: new THREE.Vector3(),
    heroSkillEnd: new THREE.Vector3(),
    heroSkillTarget: new THREE.Vector3(),
    heroProfile: 'gojo',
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
    swordDrawn: false,
  };

  const AP = {};
  const keys = {};
  const CAM = {
    yaw: Math.PI,
    pitch: 0.34,
    dist: 5.5,
    distT: 5.5,
    look: new THREE.Vector3(0, heightFn(0, 0) + 1.22, 0),
  };
  const S = { fov: 50, fovKick: true, cs: 1.0, shoulder: 0, shake: 1, charEye: 0 };
  const G = { run: true, shake: 0 };
  const camera = new THREE.PerspectiveCamera(50, 16 / 9, 0.1, 1000);
  const sun = { position: new THREE.Vector3(), target: { position: new THREE.Vector3() } };
  const SUN_OFF = new THREE.Vector3(30, 50, 20);
  const sky = { position: new THREE.Vector3() };
  const vrmLookTarget = { position: new THREE.Vector3() };
  const faceState = { blink: 0, expr: 'idle', shout: 0 };

  const dashSpyCalls = [];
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
    getVRM: () => (currentAvatar.kind === 'vrm' ? mockVRM : null),
    getAvatar: () => currentAvatar,
    drawAnimeFace: () => {},
    faceState,
    burst: () => {},
    onDash: (pos, dir) => {
      assert.ok(
        pos && Number.isFinite(pos.x) && Number.isFinite(pos.y) && Number.isFinite(pos.z) &&
        dir && Number.isFinite(dir.x) && Number.isFinite(dir.z),
        'onDash callback received non-finite pos or dir'
      );
      dashSpyCalls.push({ profile: P.heroProfile, dx: dir.x, dz: dir.z });
    },
    toast: () => {},
    addHitStop: () => {},
    addShake: () => {},
  });

  let clock = 0;
  const stepFrame = (dt = 1 / 60) => {
    clock += dt;
    if (P.atk > 0) P.atk = Math.max(0, P.atk - dt);
    if (P.heroSkill && P.heroSkillT > 0) {
      P.heroSkillT = Math.max(0, P.heroSkillT - dt);
      if (P.heroSkillT <= 0) {
        P.heroSkill = null;
        P.heroSkillDur = 0;
      }
    }
    loco.updateMove(dt, clock);
    loco.animateHero(dt, clock);
    loco.syncVRM(dt, clock);
    loco.updateCamera(dt);

    for (const k of AP_CHANNELS) {
      assert.ok(Number.isFinite(AP[k]), `Locomotion AP.${k} non-finite`);
    }
    assert.ok(
      Number.isFinite(P.pos.x) && Number.isFinite(P.pos.y) && Number.isFinite(P.pos.z) &&
      Number.isFinite(camera.fov) && Number.isFinite(hero.root.position.y),
      'Locomotion state non-finite'
    );
  };

  // Warmup settle
  for (let i = 0; i < 15; i++) stepFrame();

  // 4A. Verify hideKaitoGear=true hides generic Kaito sword/scabbard & blocks drawSword()
  hero.sword.visible = true;
  hero.scabbard.visible = true;
  assert.equal(loco.drawSword(true), false, 'drawSword() must return false when hideKaitoGear === true');
  stepFrame();
  assert.equal(hero.sword.visible, false, 'hero.sword must stay hidden when hideKaitoGear === true');
  assert.equal(hero.scabbard.visible, false, 'hero.scabbard must stay hidden when hideKaitoGear === true');

  // 4B. Verify gojo_warp (10m) smooth terrain-clamped warp
  const warpStart = P.pos.clone();
  const warpEnd = new THREE.Vector3(warpStart.x, heightFn(warpStart.x, warpStart.z + 10.0), warpStart.z + 10.0);
  P.heroSkill = 'gojo_warp';
  P.heroSkillDur = ANIME_HERO_SKILL_MAP.gojo_warp.dur;
  P.heroSkillT = P.heroSkillDur;
  P.heroSkillStart.copy(warpStart);
  P.heroSkillEnd.copy(warpEnd);
  P.face = P.faceT = 0;
  for (let i = 0; i < Math.ceil(P.heroSkillDur * 60) + 8; i++) stepFrame();
  const warpDist = Math.hypot(P.pos.x - warpStart.x, P.pos.z - warpStart.z);
  const warpTerrErr = Math.abs(P.pos.y - heightFn(P.pos.x, P.pos.z));
  assert.ok(Math.abs(warpDist - 10.0) < 0.35, `gojo_warp expected ~10.0m displacement, got ${warpDist.toFixed(3)}m`);
  assert.ok(warpTerrErr < 0.25, `gojo_warp must stay terrain-clamped, got err=${warpTerrErr.toFixed(3)}m`);

  // 4C. Verify shanks_kamusari (11m) forward blitz
  const blitzStart = P.pos.clone();
  const blitzEnd = new THREE.Vector3(blitzStart.x, heightFn(blitzStart.x, blitzStart.z + 11.0), blitzStart.z + 11.0);
  P.heroProfile = 'shanks';
  P.heroSkill = 'shanks_kamusari';
  P.heroSkillDur = ANIME_HERO_SKILL_MAP.shanks_kamusari.dur;
  P.heroSkillT = P.heroSkillDur;
  P.heroSkillStart.copy(blitzStart);
  P.heroSkillEnd.copy(blitzEnd);
  for (let i = 0; i < Math.ceil(P.heroSkillDur * 60) + 8; i++) stepFrame();
  const blitzDist = Math.hypot(P.pos.x - blitzStart.x, P.pos.z - blitzStart.z);
  const blitzTerrErr = Math.abs(P.pos.y - heightFn(P.pos.x, P.pos.z));
  assert.ok(Math.abs(blitzDist - 11.0) < 0.35, `shanks_kamusari expected ~11.0m blitz, got ${blitzDist.toFixed(3)}m`);
  assert.ok(blitzTerrErr < 0.25, `shanks_kamusari must stay terrain-clamped, got err=${blitzTerrErr.toFixed(3)}m`);

  // 4D. Verify gojo_void levitation liftY + dynamic FOV zoom & clean restoration
  // Settle FOV cleanly to base 50 first
  for (let i = 0; i < 60; i++) stepFrame();
  const baseFov = camera.fov;
  P.heroProfile = 'gojo';
  P.heroSkill = 'gojo_void';
  P.heroSkillDur = ANIME_HERO_SKILL_MAP.gojo_void.dur;
  P.heroSkillT = P.heroSkillDur;
  P.heroSkillStart.copy(P.pos);
  P.heroSkillEnd.copy(P.pos);

  let peakLiftY = 0;
  let peakFov = baseFov;
  for (let i = 0; i < Math.ceil(P.heroSkillDur * 60) + 4; i++) {
    stepFrame();
    peakLiftY = Math.max(peakLiftY, hero.root.position.y - P.pos.y);
    peakFov = Math.max(peakFov, camera.fov);
  }
  assert.ok(peakLiftY > 0.85, `gojo_void expected levitation liftY > 0.85m, got ${peakLiftY.toFixed(3)}m`);
  assert.ok(peakFov > baseFov + 5.0, `gojo_void expected FOV zoom > ${baseFov + 5}, got ${peakFov.toFixed(2)}`);

  // Step post-skill recovery and confirm lift & FOV restore cleanly
  for (let i = 0; i < 120; i++) stepFrame();
  const settledLiftErr = Math.abs(hero.root.position.y - P.pos.y);
  const settledFovErr = Math.abs(camera.fov - S.fov);
  assert.ok(settledLiftErr < 0.05, `gojo_void liftY failed to restore cleanly (err=${settledLiftErr.toFixed(3)}m)`);
  assert.ok(settledFovErr < 0.15, `gojo_void FOV failed to restore to ${S.fov}° (got ${camera.fov.toFixed(2)}°)`);

  // 4E. Switch back to Kaito (hideKaitoGear=false) and verify zero regression on sword draw & mounting
  currentAvatar = mockVRM;
  P.heroProfile = null;
  hero.sword.visible = true;
  hero.scabbard.visible = true;
  assert.equal(loco.drawSword(true), true, 'drawSword() must succeed after switching back to Kaito (hideKaitoGear=false)');
  stepFrame();
  assert.equal(hero.sword.parent, mockVRM.swordMount, 'Kaito sword must re-mount cleanly to swordMount');
  assert.equal(hero.scabbard.parent, mockVRM.sayaMount, 'Kaito scabbard must re-mount cleanly to sayaMount');

  // 4F. Wave 36: Sakuga Cutscene Camera smooth blend, exact rotation.z===0 & FOV restore on end AND abrupt cancel,
  //     CAM.yaw/CAM.pitch immutability, plus Wingless Flight & GLB Posture/Walk updates (VRMK === null)
  currentAvatar = {
    kind: 'glb',
    entry: { id: 'gojo-glb', hideKaitoGear: true, winglessFlight: true, skillProfile: 'gojo' },
    swordMount: new THREE.Group(),
    sayaMount: new THREE.Group(),
  };
  P.winglessFlight = true;
  P.heroProfile = 'gojo';
  for (let i = 0; i < 60; i++) stepFrame();

  const savedCamYaw = CAM.yaw;
  const savedCamPitch = CAM.pitch;
  const majorCutsceneIds = [
    'gojo_void', 'gojo_purple',
    'sukuna_shrine', 'sukuna_fuga',
    'shanks_kamusari', 'shanks_haki', 'shanks_domain',
  ];
  let maxObservedRoll = 0;
  let cutsceneLocoSkillsPassed = 0;

  for (const skId of majorCutsceneIds) {
    P.heroProfile = skId.startsWith('gojo') ? 'gojo' : (skId.startsWith('sukuna') ? 'sukuna' : 'shanks');
    P.heroSkill = skId;
    P.heroSkillDur = ANIME_HERO_SKILL_MAP[skId].dur;
    P.heroSkillT = P.heroSkillDur;
    P.heroSkillStart.copy(P.pos);
    P.heroSkillEnd.copy(P.pos);

    let peakRoll = 0;
    let sawFovDelta = false;
    const totalSkillFrames = Math.ceil(P.heroSkillDur * 60) + 4;
    for (let f = 0; f < totalSkillFrames; f++) {
      stepFrame();
      assert.equal(CAM.yaw, savedCamYaw, `${skId} f=${f}: cutscene camera must NOT mutate CAM.yaw`);
      assert.equal(CAM.pitch, savedCamPitch, `${skId} f=${f}: cutscene camera must NOT mutate CAM.pitch`);
      assert.ok(
        Number.isFinite(camera.position.x) && Number.isFinite(camera.position.y) && Number.isFinite(camera.position.z) &&
        Number.isFinite(camera.rotation.x) && Number.isFinite(camera.rotation.y) && Number.isFinite(camera.rotation.z),
        `${skId} f=${f}: camera transform non-finite`
      );
      peakRoll = Math.max(peakRoll, Math.abs(camera.rotation.z));
      if (Math.abs(camera.fov - S.fov) > 2.5) sawFovDelta = true;
    }
    assert.ok(peakRoll > 0.004, `${skId}: expected visible cinematic Dutch roll during cutscene, got ${peakRoll}`);
    assert.equal(sawFovDelta, true, `${skId}: expected dynamic cutscene FOV curve`);
    maxObservedRoll = Math.max(maxObservedRoll, peakRoll);

    // Recover after natural end: exact camera.rotation.z === 0 and base FOV restored!
    for (let f = 0; f < 105; f++) {
      stepFrame();
      assert.equal(CAM.yaw, savedCamYaw, `${skId} recover f=${f}: CAM.yaw mutated`);
      assert.equal(CAM.pitch, savedCamPitch, `${skId} recover f=${f}: CAM.pitch mutated`);
    }
    assert.equal(camera.rotation.z, 0, `${skId}: camera.rotation.z must restore strictly to 0 after skill end, got ${camera.rotation.z}`);
    assert.ok(
      Math.abs(camera.fov - S.fov) < 0.05,
      `${skId}: camera.fov must restore to base ${S.fov}° after skill end, got ${camera.fov}`
    );
    cutsceneLocoSkillsPassed++;
  }

  // Abrupt mid-cutscene cancel test at oblique camera angle (cancel sukuna_shrine at 35% progress while peak roll & FOV active!)
  CAM.yaw = 0.78;
  CAM.pitch = 0.22;
  const cancelYaw = CAM.yaw;
  const cancelPitch = CAM.pitch;
  P.heroProfile = 'sukuna';
  P.heroSkill = 'sukuna_shrine';
  P.heroSkillDur = ANIME_HERO_SKILL_MAP.sukuna_shrine.dur;
  P.heroSkillT = P.heroSkillDur;
  P.heroSkillStart.copy(P.pos);
  P.heroSkillEnd.copy(P.pos);
  for (let f = 0; f < Math.floor(P.heroSkillDur * 60 * 0.35); f++) stepFrame();
  assert.ok(Math.abs(camera.rotation.z) > 0.002, 'Pre-cancel cutscene should have active Dutch roll');
  // Abruptly cancel skill mid-cutscene!
  P.heroSkill = null;
  P.heroSkillT = 0;
  P.heroSkillDur = 0;
  for (let f = 0; f < 130; f++) {
    stepFrame();
    assert.equal(CAM.yaw, cancelYaw, `Abrupt cancel f=${f}: CAM.yaw mutated`);
    assert.equal(CAM.pitch, cancelPitch, `Abrupt cancel f=${f}: CAM.pitch mutated`);
  }
  assert.equal(camera.rotation.z, 0, `Abrupt cancel must restore camera.rotation.z === 0, got ${camera.rotation.z}`);
  assert.ok(
    Math.abs(camera.fov - S.fov) < 0.02,
    `Abrupt cancel must restore camera.fov to ${S.fov}°, got ${camera.fov}`
  );
  CAM.yaw = savedCamYaw;
  CAM.pitch = savedCamPitch;

  // Wingless Flight + Glider Suppression + GLB Posture/Walk updates (when VRMK === null)
  hero.glider.root.visible = true;
  loco.toggleFlight(true);
  for (let f = 0; f < 20; f++) stepFrame();
  assert.equal(P.flying, true, 'Wingless hero toggleFlight(true) must enter flight');
  assert.equal(loco.getFlightState().wingless, true, 'getFlightState().wingless must be true for wingless hero');
  assert.equal(hero.glider.root.visible, false, 'hero.glider.root must stay hidden when wingless');
  loco.toggleFlight(false);
  P.pos.y = heightFn(P.pos.x, P.pos.z) + 4.5;
  P.grounded = false;
  P.vy = -1.0;
  loco.startGlide(true);
  for (let f = 0; f < 16; f++) stepFrame();
  assert.equal(P.gliding, true, 'Wingless hero must support mid-air wingless glide levitation');
  assert.equal(hero.glider.root.visible, false, 'hero.glider.root must stay hidden during wingless glide');
  loco.startGlide(false);
  P.pos.y = heightFn(P.pos.x, P.pos.z);
  P.grounded = true;
  P.vy = 0;
  for (let f = 0; f < 12; f++) stepFrame();

  loco.setWalkMode(true);
  assert.equal(P.walkMode, true, 'setWalkMode(true) must update P.walkMode for GLB hero (VRMK===null)');
  loco.setPosture('sit');
  for (let f = 0; f < 24; f++) stepFrame();
  assert.equal(P.posture, 'sit', 'setPosture(sit) must update P.posture for GLB hero');
  assert.ok(P.postureW > 0.75, `P.postureW must ramp smoothly for GLB hero, got ${P.postureW}`);
  // Wave 37: verify direct posture-to-posture crossfade (sit -> lie -> sleep -> crawl -> stand) stays smooth with 0 snaps
  let maxCrossfadeHipRxStep = 0;
  for (const nextPosture of ['lie', 'sleep', 'crawl', 'stand']) {
    loco.setPosture(nextPosture);
    let prevHipRx = AP.hipRx;
    for (let f = 0; f < 24; f++) {
      stepFrame();
      maxCrossfadeHipRxStep = Math.max(maxCrossfadeHipRxStep, Math.abs(AP.hipRx - prevHipRx));
      prevHipRx = AP.hipRx;
    }
    assert.equal(P.posture, nextPosture, `setPosture(${nextPosture}) must transition cleanly`);
  }
  assert.ok(maxCrossfadeHipRxStep < 0.35, `Posture crossfade hipRx step too abrupt: ${maxCrossfadeHipRxStep.toFixed(3)}`);
  loco.setWalkMode(false);

  // 4G. Wave 38: Locomotion turnRate (finite, clamped |turnRate| <= 4.5) & Brawler 4-Hit Step-In Lunge (> 0.35m per hit)
  currentAvatar = {
    kind: 'glb',
    entry: { id: 'gojo-shinjuku-glb', hideKaitoGear: true, winglessFlight: true, skillProfile: 'gojo', combatStyle: 'brawler' },
    swordMount: new THREE.Group(),
    sayaMount: new THREE.Group(),
  };
  P.combatStyle = 'brawler';
  P.heroProfile = 'gojo';
  P.posture = 'stand';
  P.postureW = 0;
  P.grounded = true;
  P.vy = 0;
  P.atk = 0;
  P.unarmedAtk = false;
  P.vel.set(0, 0, 0);
  for (let f = 0; f < 16; f++) stepFrame();

  // Turning test: smooth left/right turns + abrupt 180-deg flip must produce finite P.turnRate clamped within [-4.5, 4.5]
  keys.KeyW = true;
  let peakAbsTurnRate = 0;
  for (let f = 0; f < 90; f++) {
    if (f < 30) CAM.yaw += 0.085;
    else if (f === 30) CAM.yaw += Math.PI; // abrupt 180-deg flip stress
    else if (f < 60) CAM.yaw -= 0.095;
    else CAM.yaw += 0.05;
    stepFrame();
    assert.ok(
      Number.isFinite(P.turnRate) && Math.abs(P.turnRate) <= 4.5 + 1e-6,
      `Turning f=${f}: P.turnRate out of [-4.5, 4.5] or non-finite (${P.turnRate})`
    );
    const lSt = loco.getLocomotionState();
    assert.ok(
      Number.isFinite(lSt.turnRate) && Math.abs(lSt.turnRate) <= 4.5 + 1e-6,
      `Turning f=${f}: getLocomotionState().turnRate invalid (${lSt.turnRate})`
    );
    peakAbsTurnRate = Math.max(peakAbsTurnRate, Math.abs(P.turnRate));
  }
  assert.ok(peakAbsTurnRate > 0.35, `Expected dynamic turning |P.turnRate| > 0.35 rad/s, got ${peakAbsTurnRate.toFixed(3)}`);
  keys.KeyW = false;
  for (let f = 0; f < 45; f++) {
    stepFrame();
    assert.ok(Number.isFinite(P.turnRate) && Math.abs(P.turnRate) <= 4.5 + 1e-6, `Post-turn settle P.turnRate invalid (${P.turnRate})`);
  }
  assert.ok(Math.abs(P.turnRate) < 0.15, `P.turnRate should settle near 0 after stopping, got ${P.turnRate.toFixed(3)}`);

  // Brawler 4-hit punch forward step-in lunge (> 0.35m per hit, smooth per-frame step, terrain-clamped, 0 NaN)
  P.face = P.faceT = 0;
  P.vel.set(0, 0, 0);
  P.pos.set(0, heightFn(0, 0), 0);
  const BRAWLER_HIT_DURS = [0.26, 0.28, 0.32, 0.44];
  const lungeDists = [];
  for (let c = 0; c < 4; c++) {
    const startX = P.pos.x;
    const startZ = P.pos.z;
    const fwdX = Math.sin(P.face);
    const fwdZ = Math.cos(P.face);
    P.combo = c;
    P.atkDur = BRAWLER_HIT_DURS[c];
    P.atk = P.atkDur;
    P.unarmedAtk = true;
    P.hitDone = false;

    const hitFrames = Math.ceil(P.atkDur * 60) + 2;
    let prevX = P.pos.x;
    let prevZ = P.pos.z;
    for (let f = 0; f < hitFrames; f++) {
      stepFrame();
      const frameDisp = Math.hypot(P.pos.x - prevX, P.pos.z - prevZ);
      assert.ok(Number.isFinite(frameDisp) && frameDisp < 0.30, `Brawler hit ${c} f=${f}: non-smooth lunge jump (${frameDisp.toFixed(3)}m)`);
      assert.ok(Number.isFinite(P.turnRate) && Math.abs(P.turnRate) <= 4.5 + 1e-6, `Brawler hit ${c} f=${f}: turnRate invalid`);
      prevX = P.pos.x;
      prevZ = P.pos.z;
    }
    const fwdDisp = (P.pos.x - startX) * fwdX + (P.pos.z - startZ) * fwdZ;
    const terrErr = Math.abs(P.pos.y - heightFn(P.pos.x, P.pos.z));
    assert.ok(
      Number.isFinite(fwdDisp) && fwdDisp > 0.35 && fwdDisp < 1.8,
      `Brawler hit ${c}: expected smooth forward step-in lunge in (0.35m, 1.8m), got ${fwdDisp.toFixed(3)}m`
    );
    assert.ok(terrErr < 0.25, `Brawler hit ${c}: terrain clamp failed (err=${terrErr.toFixed(3)}m)`);
    lungeDists.push(fwdDisp);
  }
  P.unarmedAtk = false;
  P.combatStyle = null;

  // 4H. Wave 39: JJK Sonic Dash Physics (0.21s, ~29.5 m/s, cd1=0.56, 14 ST, >=9.0 m/s exit into run, FOV surge > +4.5 deg -> base 50) & Kaito/Shanks Parity (0.24s / 21.5 m/s / 0.85s / 18 ST)
  const jjkDashMetrics = {};
  for (const profile of ['gojo', 'sukuna']) {
    currentAvatar = {
      kind: 'glb',
      entry: {
        id: profile === 'gojo' ? 'gojo-shinjuku-glb' : 'sukuna-glb',
        hideKaitoGear: true,
        winglessFlight: true,
        skillProfile: profile,
        combatStyle: 'brawler',
      },
      swordMount: new THREE.Group(),
      sayaMount: new THREE.Group(),
    };
    P.heroProfile = profile;
    P.combatStyle = 'brawler';
    P.posture = 'stand';
    P.postureW = 0;
    P.grounded = true;
    P.flying = false;
    P.gliding = false;
    P.plunging = false;
    P.swimming = false;
    P.atk = 0;
    P.heroSkill = null;
    P.heroSkillT = 0;
    P.dash = 0;
    P.inv = 0;
    P.vel.set(0, 0, 0);
    P.speed = 0;
    P.face = P.faceT = 0;
    CAM.yaw = Math.PI;
    CAM.pitch = 0.34;
    keys.KeyW = false;
    keys.ShiftLeft = false;
    for (let f = 0; f < 90; f++) stepFrame();
    assert.ok(Math.abs(camera.fov - S.fov) < 0.05, `${profile} pre-dash FOV failed to settle to ${S.fov}° (got ${camera.fov})`);

    P.st = 100;
    P.cd[1] = 0;
    const spyBefore = dashSpyCalls.length;
    keys.KeyW = true; // Hold forward so hero glides straight from Sonic Dash into Run with zero braking hitch!
    const started = loco.startDash(0, 1);
    assert.equal(started, true, `${profile}: startDash(0, 1) must succeed`);
    assert.equal(dashSpyCalls.length, spyBefore + 1, `${profile}: onDash callback must fire`);
    assert.ok(Math.abs(P.dash - 0.21) < 1e-6, `${profile}: expected 0.21s dash duration, got ${P.dash}`);
    assert.ok(Math.abs(P.dashDur - 0.21) < 1e-6, `${profile}: expected P.dashDur === 0.21, got ${P.dashDur}`);
    assert.ok(Math.abs(P.cd[1] - 0.56) < 1e-6, `${profile}: expected P.cd[1] === 0.56, got ${P.cd[1]}`);
    assert.ok(Math.abs((100 - P.st) - 14) < 1e-6, `${profile}: expected stamina cost 14, spent ${100 - P.st}`);
    assert.ok(P.speed > 26 && Math.abs(P.speed - 29.5) < 1e-6, `${profile}: expected peak burst ~29.5 m/s (>26), got ${P.speed}`);
    assert.ok(P.inv >= 0.36 - 1e-6, `${profile}: expected >= 0.36s dash invulnerability, got ${P.inv}`);

    let peakSpeed = P.speed;
    let peakDashFov = camera.fov;
    let exitSpeed = 0;
    let minPostExitRunSpeed = Infinity;
    let exited = false;
    let postExitFrames = 0;
    for (let f = 0; f < 36; f++) {
      const wasDashing = P.dash > 0;
      stepFrame();
      peakSpeed = Math.max(peakSpeed, P.speed);
      peakDashFov = Math.max(peakDashFov, camera.fov);
      if (wasDashing && P.dash <= 0) {
        exited = true;
        exitSpeed = P.speed;
      } else if (exited && postExitFrames < 10) {
        minPostExitRunSpeed = Math.min(minPostExitRunSpeed, P.speed);
        postExitFrames++;
      }
    }
    assert.equal(exited, true, `${profile}: Sonic Dash must complete within 36 frames`);
    assert.ok(peakSpeed > 26 && Math.abs(peakSpeed - 29.5) < 0.5, `${profile}: peak burst speed expected ~29.5 m/s, got ${peakSpeed.toFixed(2)}`);
    assert.ok(exitSpeed >= 9.0, `${profile}: aerodynamic exit speed must be >= 9.0 m/s, got ${exitSpeed.toFixed(2)}`);
    assert.ok(
      minPostExitRunSpeed >= 7.2,
      `${profile}: Dash->Run transition had a braking hitch (minPostExitRunSpeed=${minPostExitRunSpeed.toFixed(2)} m/s < 7.2)`
    );
    assert.ok(
      peakDashFov > S.fov + 4.5,
      `${profile}: expected camera FOV surge > +4.5° above ${S.fov}°, got peak ${peakDashFov.toFixed(2)}°`
    );

    // Release KeyW and settle strictly back to base FOV (|fov - 50| < 0.05)
    keys.KeyW = false;
    for (let f = 0; f < 110; f++) stepFrame();
    assert.ok(
      Math.abs(camera.fov - 50) < 0.05,
      `${profile}: camera FOV must restore strictly back to base 50° (|fov - 50| < 0.05), got ${camera.fov.toFixed(4)}°`
    );

    // Verify JJK Dash->Punch cancel at dashProgress >= 0.65
    P.st = 100;
    P.cd[1] = 0;
    assert.equal(loco.startDash(0, 1), true, `${profile}: second dash for cancel test must succeed`);
    for (let f = 0; f < 9; f++) stepFrame(); // ~0.15s / 0.21s = 0.71 >= 0.65
    assert.ok(P.dash > 0 && P.dash <= 0.075, `${profile}: expected dash in tail cancel window, got ${P.dash}`);
    P.atk = 0.19;
    P.atkDur = 0.19;
    P.unarmedAtk = true;
    stepFrame();
    assert.equal(P.dash, 0, `${profile}: Dash->Punch cancel at progress >= 0.65 must immediately end P.dash`);
    P.atk = 0;
    P.unarmedAtk = false;
    for (let f = 0; f < 60; f++) stepFrame();

    jjkDashMetrics[profile] = { peakSpeed, exitSpeed, minPostExitRunSpeed, peakDashFov, restoredFov: camera.fov };
  }

  // Parity check for Kaito (heroProfile=null) & Shanks (heroProfile='shanks'): 0.24s / 21.5 m/s / 0.85s / 18 ST
  const paritySpecs = [
    {
      label: 'kaito',
      profile: null,
      avatar: mockVRM,
    },
    {
      label: 'shanks',
      profile: 'shanks',
      avatar: {
        kind: 'glb',
        entry: { id: 'shanks-glb', hideKaitoGear: true, winglessFlight: true, skillProfile: 'shanks' },
        swordMount: new THREE.Group(),
        sayaMount: new THREE.Group(),
      },
    },
  ];
  for (const ps of paritySpecs) {
    currentAvatar = ps.avatar;
    P.heroProfile = ps.profile;
    P.combatStyle = null;
    P.dash = 0;
    P.atk = 0;
    P.vel.set(0, 0, 0);
    P.speed = 0;
    keys.KeyW = false;
    for (let f = 0; f < 90; f++) stepFrame();
    P.st = 100;
    P.cd[1] = 0;
    const ok = loco.startDash(0, 1);
    assert.equal(ok, true, `${ps.label}: startDash(0, 1) parity test must succeed`);
    assert.ok(Math.abs(P.dash - 0.24) < 1e-6, `${ps.label}: expected 0.24s dash parity, got ${P.dash}`);
    assert.ok(Math.abs(P.dashDur - 0.24) < 1e-6, `${ps.label}: expected P.dashDur === 0.24, got ${P.dashDur}`);
    assert.ok(Math.abs(P.speed - 21.5) < 1e-6, `${ps.label}: expected 21.5 m/s dash parity, got ${P.speed}`);
    assert.ok(Math.abs(P.cd[1] - 0.85) < 1e-6, `${ps.label}: expected P.cd[1] === 0.85 parity, got ${P.cd[1]}`);
    assert.ok(Math.abs((100 - P.st) - 18) < 1e-6, `${ps.label}: expected 18 stamina parity, spent ${100 - P.st}`);
    for (let f = 0; f < 110; f++) stepFrame();
    assert.ok(Math.abs(camera.fov - 50) < 0.05, `${ps.label}: FOV failed to restore to 50° (got ${camera.fov.toFixed(4)}°)`);
  }

  // 4I. Wave 40: Anime Legend Speeds (2.85 / 10.8 / 15.2 m/s), Dynamic Run/Sprint FOV (-> exact 50.00° on stop),
  //     Continuous P.runPh (0 backward jumps across walk -> run -> sprint -> stop), plus Kaito 2.55/7.60/10.80 & Shanks Dash Parity
  const w40LocoMetrics = {};
  const animeProfiles = [
    { profile: 'gojo',   charId: 'gojo-shinjuku-glb' },
    { profile: 'sukuna', charId: 'sukuna-glb' },
    { profile: 'shanks', charId: 'shanks-glb' },
  ];
  for (const ap of animeProfiles) {
    currentAvatar = {
      kind: 'glb',
      entry: { id: ap.charId, hideKaitoGear: true, winglessFlight: true, skillProfile: ap.profile },
      swordMount: new THREE.Group(),
      sayaMount: new THREE.Group(),
    };
    P.heroProfile = ap.profile;
    P.charId = ap.charId;
    P.combatStyle = null;
    P.posture = 'stand';
    P.postureW = 0;
    P.grounded = true;
    P.flying = false;
    P.gliding = false;
    P.plunging = false;
    P.swimming = false;
    P.dash = 0;
    P.atk = 0;
    P.heroSkill = null;
    P.heroSkillT = 0;
    P.vel.set(0, 0, 0);
    P.speed = 0;
    P.face = P.faceT = 0;
    CAM.yaw = Math.PI;
    CAM.pitch = 0.34;
    S.fov = 50;
    S.fovKick = true;
    keys.KeyW = false;
    keys.ShiftLeft = false;
    loco.setWalkMode(false);
    for (let f = 0; f < 100; f++) stepFrame();
    assert.ok(Math.abs(camera.fov - 50) < 0.02, `${ap.profile}: pre-Wave40 FOV did not settle to 50.00° (got ${camera.fov.toFixed(4)}°)`);

    let prevRunPh = P.runPh;
    let backwardJumps = 0;
    let maxPhaseStep = 0;
    let minActiveDPh = Infinity;
    let maxStopSettleStep = 0;

    const trackRunPh = (phaseLabel, frameIdx) => {
      assert.ok(Number.isFinite(P.runPh), `${ap.profile} ${phaseLabel}#${frameIdx}: P.runPh non-finite`);
      const dPh = P.runPh - prevRunPh;
      maxPhaseStep = Math.max(maxPhaseStep, Math.abs(dPh));
      if (P.speed > 0.08) {
        minActiveDPh = Math.min(minActiveDPh, dPh);
        if (dPh < -1e-6) backwardJumps++;
        assert.ok(
          dPh >= -1e-6 && dPh < 0.60,
          `${ap.profile} ${phaseLabel}#${frameIdx}: P.runPh discontinuity/backward jump while moving (dPh=${dPh.toFixed(4)}, sp=${P.speed.toFixed(2)})`
        );
      } else {
        maxStopSettleStep = Math.max(maxStopSettleStep, Math.abs(dPh));
        if (dPh < -0.25) backwardJumps++;
        assert.ok(
          Math.abs(dPh) < 0.25,
          `${ap.profile} ${phaseLabel}#${frameIdx}: abrupt P.runPh jump during stop settle (dPh=${dPh.toFixed(4)})`
        );
      }
      prevRunPh = P.runPh;
    };

    // Walk phase (~2.85 m/s)
    loco.setWalkMode(true);
    keys.KeyW = true;
    keys.ShiftLeft = false;
    let walkSpeed = 0;
    for (let f = 0; f < 90; f++) {
      P.st = 100;
      stepFrame();
      trackRunPh('walk', f);
      if (f >= 60) walkSpeed = Math.max(walkSpeed, P.speed);
    }
    assert.ok(
      Math.abs(walkSpeed - 2.85) < 0.08,
      `${ap.profile}: Walk must reach ~2.85 m/s, got ${walkSpeed.toFixed(3)} m/s`
    );

    // Run phase (~10.8 m/s, > 10.2; FOV > 52.0°)
    loco.setWalkMode(false);
    keys.KeyW = true;
    keys.ShiftLeft = false;
    let runSpeed = 0;
    let runFov = 0;
    for (let f = 0; f < 120; f++) {
      P.st = 100;
      stepFrame();
      trackRunPh('run', f);
      if (f >= 80) {
        runSpeed = Math.max(runSpeed, P.speed);
        runFov = Math.max(runFov, camera.fov);
      }
    }
    assert.ok(
      runSpeed > 10.2 && Math.abs(runSpeed - 10.8) < 0.12,
      `${ap.profile}: Run must reach ~10.8 m/s (>10.2), got ${runSpeed.toFixed(3)} m/s`
    );
    assert.ok(
      runFov > 52.0 && runFov < 55.5,
      `${ap.profile}: Run FOV must lift > 52.0°, got ${runFov.toFixed(2)}°`
    );

    // Sprint phase (~15.2 m/s, > 14.5; FOV > 55.5°)
    loco.setWalkMode(false);
    keys.KeyW = true;
    keys.ShiftLeft = true;
    let sprintSpeed = 0;
    let sprintFov = 0;
    let sawSprinting = false;
    for (let f = 0; f < 120; f++) {
      P.st = 100;
      stepFrame();
      trackRunPh('sprint', f);
      if (P.sprinting) sawSprinting = true;
      if (f >= 80) {
        sprintSpeed = Math.max(sprintSpeed, P.speed);
        sprintFov = Math.max(sprintFov, camera.fov);
      }
    }
    assert.equal(sawSprinting, true, `${ap.profile}: Sprint must set P.sprinting === true`);
    assert.ok(
      sprintSpeed > 14.5 && Math.abs(sprintSpeed - 15.2) < 0.15,
      `${ap.profile}: Sprint must reach ~15.2 m/s (>14.5), got ${sprintSpeed.toFixed(3)} m/s`
    );
    assert.ok(
      sprintFov > 55.5 && sprintFov > runFov + 2.0,
      `${ap.profile}: Sprint FOV must lift > 55.5° (and above runFov ${runFov.toFixed(2)}°), got ${sprintFov.toFixed(2)}°`
    );

    // Stop phase -> speed settles to 0 and FOV restores strictly back to 50.00°
    keys.KeyW = false;
    keys.ShiftLeft = false;
    for (let f = 0; f < 140; f++) {
      P.st = 100;
      stepFrame();
      trackRunPh('stop', f);
    }
    assert.ok(P.speed < 0.05, `${ap.profile}: stop speed must settle near 0, got ${P.speed.toFixed(4)} m/s`);
    assert.ok(
      Math.abs(camera.fov - 50.0) < 0.005,
      `${ap.profile}: FOV must restore strictly back to 50.00° on stop, got ${camera.fov.toFixed(4)}°`
    );
    assert.equal(backwardJumps, 0, `${ap.profile}: expected 0 P.runPh backward jumps, got ${backwardJumps}`);

    w40LocoMetrics[ap.profile] = {
      walkSpeed,
      runSpeed,
      sprintSpeed,
      runFov,
      sprintFov,
      stopFov: camera.fov,
      maxPhaseStep,
      minActiveDPh,
      maxStopSettleStep,
    };
  }

  // Kaito exact 2.55 / 7.60 / 10.80 m/s parity check
  currentAvatar = mockVRM;
  P.heroProfile = null;
  P.charId = 'kaito-vrm';
  P.combatStyle = null;
  P.posture = 'stand';
  P.grounded = true;
  P.dash = 0;
  P.atk = 0;
  P.vel.set(0, 0, 0);
  P.speed = 0;
  P.face = P.faceT = 0;
  CAM.yaw = Math.PI;
  CAM.pitch = 0.34;
  keys.KeyW = false;
  keys.ShiftLeft = false;
  loco.setWalkMode(false);
  for (let f = 0; f < 90; f++) stepFrame();

  loco.setWalkMode(true);
  keys.KeyW = true;
  let kaitoWalk = 0;
  for (let f = 0; f < 90; f++) { P.st = 100; stepFrame(); if (f >= 60) kaitoWalk = Math.max(kaitoWalk, P.speed); }
  loco.setWalkMode(false);
  let kaitoRun = 0;
  for (let f = 0; f < 100; f++) { P.st = 100; stepFrame(); if (f >= 70) kaitoRun = Math.max(kaitoRun, P.speed); }
  keys.ShiftLeft = true;
  let kaitoSprint = 0;
  for (let f = 0; f < 100; f++) { P.st = 100; stepFrame(); if (f >= 70) kaitoSprint = Math.max(kaitoSprint, P.speed); }
  keys.KeyW = false;
  keys.ShiftLeft = false;
  for (let f = 0; f < 120; f++) stepFrame();

  assert.ok(Math.abs(kaitoWalk - 2.55) < 0.05, `Kaito Walk parity failed: expected ~2.55 m/s, got ${kaitoWalk.toFixed(3)}`);
  assert.ok(Math.abs(kaitoRun - 7.60) < 0.08, `Kaito Run parity failed: expected ~7.60 m/s, got ${kaitoRun.toFixed(3)}`);
  assert.ok(Math.abs(kaitoSprint - 10.80) < 0.10, `Kaito Sprint parity failed: expected ~10.80 m/s, got ${kaitoSprint.toFixed(3)}`);
  assert.ok(Math.abs(camera.fov - 50.0) < 0.005, `Kaito stop FOV must restore strictly to 50.00°, got ${camera.fov.toFixed(4)}°`);

  console.log(
    `  PASS: hideKaitoGear=true guards sword/scabbard & restores cleanly on Kaito; ` +
    `gojo_warp=${warpDist.toFixed(2)}m, shanks_kamusari=${blitzDist.toFixed(2)}m, ` +
    `gojo_void liftY=${peakLiftY.toFixed(2)}m->0.00m & FOV=${baseFov.toFixed(1)}°->${peakFov.toFixed(2)}°->${camera.fov.toFixed(2)}°; ` +
    `CutsceneCam ${cutsceneLocoSkillsPassed}/7 + abrupt cancel (maxRoll=${maxObservedRoll.toFixed(3)}rad->0, FOV->${S.fov}°, CAM.yaw/pitch untouched); ` +
    `wingless flight+glide & GLB posture/walk OK; Wave 38 turnRate peak=${peakAbsTurnRate.toFixed(2)}<=4.5, ` +
    `brawler lunge=[${lungeDists.map((d) => d.toFixed(2) + 'm').join(', ')}]; ` +
    `Wave 39 JJK Sonic Dash gojo(peak=${jjkDashMetrics.gojo.peakSpeed.toFixed(1)}m/s, exit=${jjkDashMetrics.gojo.exitSpeed.toFixed(1)}m/s, fov=${jjkDashMetrics.gojo.peakDashFov.toFixed(1)}°->${jjkDashMetrics.gojo.restoredFov.toFixed(2)}°) ` +
    `& sukuna(peak=${jjkDashMetrics.sukuna.peakSpeed.toFixed(1)}m/s, exit=${jjkDashMetrics.sukuna.exitSpeed.toFixed(1)}m/s, fov=${jjkDashMetrics.sukuna.peakDashFov.toFixed(1)}°->${jjkDashMetrics.sukuna.restoredFov.toFixed(2)}°) ` +
    `+ Kaito/Shanks 0.24s/21.5m/s/0.85s parity OK; ` +
    `Wave 40 Anime Speeds & FOV: ` +
    animeProfiles
      .map((ap) => {
        const m = w40LocoMetrics[ap.profile];
        return `${ap.profile}[${m.walkSpeed.toFixed(2)}/${m.runSpeed.toFixed(2)}/${m.sprintSpeed.toFixed(2)}m/s, FOV ${m.runFov.toFixed(1)}°/${m.sprintFov.toFixed(1)}°->${m.stopFov.toFixed(2)}°, 0 runPh jumps]`;
      })
      .join(', ') +
    `, Kaito parity[${kaitoWalk.toFixed(2)}/${kaitoRun.toFixed(2)}/${kaitoSprint.toFixed(2)}m/s], 0 NaN.`
  );
}

/* ============================================================================
 * PART 5: WAVE 36 FLIGHT FX WINGLESS SUPPRESSION VS KAITO WINGS PRESERVATION
 * ==========================================================================*/
console.log('--- PART 5: Wave 36 Flight FX Wingless Suppression vs Kaito Wings Preservation ---');
{
  const fScene = new THREE.Scene();
  const fHero = createMockHero();
  fScene.add(fHero.root);
  const fP = {
    pos: new THREE.Vector3(0, 12, 0),
    vel: new THREE.Vector3(0, 0, 12),
    vy: 1.5,
    face: 0,
    speed: 12,
    flying: false,
    flyBoost: false,
    winglessFlight: false,
  };
  let flightBurstCount = 0;
  const flightFX = createFlightFX({
    THREE,
    scene: fScene,
    hero: fHero,
    getVRM: () => null,
    P: fP,
    S: {},
    burst() { flightBurstCount++; },
  });

  // 5A. Idle check: strictly 0 DC & wings hidden
  const fIdle = flightFX.getActiveStats();
  assert.equal(fIdle.activeDrawCalls, 0, `flightFX idle DC must be 0, got ${fIdle.activeDrawCalls}`);
  assert.equal(fIdle.wingsVisible, false, 'flightFX idle wingsVisible must be false');

  // 5B. Kaito winged flight (wingless: false) -> Luminous Aether Wings MUST remain visible & active!
  let ft = 0;
  fP.flying = true;
  fP.winglessFlight = false;
  flightFX.onTakeoff(fP.pos);
  for (let f = 0; f < 30; f++) {
    ft += 1 / 60;
    fP.pos.z += 0.22;
    fHero.root.position.copy(fP.pos);
    flightFX.update(1 / 60, ft, {
      flying: true, boost: false, alt: 12, speed: 13.2, climbRate: 1.5, turnRate: 0.2,
      wFly: 1, wFlyMove: 0.85, wFlyBoost: 0, wingless: false,
    });
    assertObjectTreeFinite(fScene, `flightFX_kaito#${f}`);
  }
  const kaitoFlyStats = flightFX.getActiveStats();
  assert.equal(kaitoFlyStats.wingsVisible, true, 'Kaito (wingless:false) MUST keep wingsVisible === true');
  assert.ok(kaitoFlyStats.activeDrawCalls >= 3, `Kaito flight expected >= 3 DC, got ${kaitoFlyStats.activeDrawCalls}`);

  // Boost burst on Kaito
  flightFX.onBoostStart(fP.pos, new THREE.Vector3(0, 0, 1));
  ft += 1 / 60;
  flightFX.update(1 / 60, ft, {
    flying: true, boost: true, alt: 16, speed: 24.0, climbRate: 2.5, turnRate: 0.1,
    wFly: 1, wFlyMove: 1, wFlyBoost: 1, wingless: false,
  });
  const kaitoBoostStats = flightFX.getActiveStats();
  assert.equal(kaitoBoostStats.wingsVisible, true, 'Kaito boost must keep wingsVisible === true');

  // 5C. Wingless hero (Gojo / Sukuna / Shanks: wingless: true) -> strictly 0 DC & wingsVisible === false!
  fP.winglessFlight = true;
  const burstsBeforeWingless = flightBurstCount;
  flightFX.onTakeoff(fP.pos);
  flightFX.onBoostStart(fP.pos, new THREE.Vector3(0, 0, 1));
  assert.equal(
    flightBurstCount,
    burstsBeforeWingless,
    'flightFX onTakeoff/onBoostStart must NOT spawn Kaito wing bursts when P.winglessFlight === true'
  );
  for (let f = 0; f < 20; f++) {
    ft += 1 / 60;
    fP.pos.z += 0.32;
    fHero.root.position.copy(fP.pos);
    flightFX.update(1 / 60, ft, {
      flying: true, boost: true, alt: 22, speed: 24.0, climbRate: 3.0, turnRate: 0.4,
      wFly: 1, wFlyMove: 1, wFlyBoost: 1, wingless: true,
    });
    const wStats = flightFX.getActiveStats();
    assert.equal(wStats.wingsVisible, false, `Wingless hero f=${f}: wingsVisible MUST be false`);
    assert.equal(wStats.activeDrawCalls, 0, `Wingless hero f=${f}: activeDrawCalls MUST be 0, got ${wStats.activeDrawCalls}`);
    assert.equal(wStats.feathersActive, 0, `Wingless hero f=${f}: feathersActive MUST be 0`);
    assert.equal(wStats.ribbonsActive, 0, `Wingless hero f=${f}: ribbonsActive MUST be 0`);
  }

  // 5D. Switch back to Kaito (wingless: false) -> wings restore cleanly, then land & dispose
  fP.winglessFlight = false;
  flightFX.onTakeoff(fP.pos);
  for (let f = 0; f < 24; f++) {
    ft += 1 / 60;
    fP.pos.z += 0.20;
    fHero.root.position.copy(fP.pos);
    flightFX.update(1 / 60, ft, {
      flying: true, boost: false, alt: 10, speed: 12.0, climbRate: 0.5, turnRate: 0,
      wFly: 1, wFlyMove: 0.75, wFlyBoost: 0, wingless: false,
    });
  }
  const kaitoRestoreStats = flightFX.getActiveStats();
  assert.equal(kaitoRestoreStats.wingsVisible, true, 'Switching back to Kaito must cleanly restore wingsVisible === true');
  assert.ok(kaitoRestoreStats.activeDrawCalls >= 3, 'Switching back to Kaito must restore Aether Wings draw calls');

  flightFX.dispose();
  assert.equal(flightFX.getActiveStats().activeDrawCalls, 0, 'flightFX.dispose() must report 0 DC');
  assert.equal(flightFX.getActiveStats().wingsVisible, false, 'flightFX.dispose() must report wingsVisible === false');
  assert.equal(fScene.children.length, 1, `flightFX.dispose() must leave only hero root in scene, got ${fScene.children.length}`);

  console.log(
    `  PASS: Kaito (wingless:false) wingsVisible=true (DC=${kaitoFlyStats.activeDrawCalls}, boostDC=${kaitoBoostStats.activeDrawCalls}); ` +
    `Wingless Gojo/Sukuna/Shanks (wingless:true) wingsVisible=false, activeDrawCalls=0, 0 bursts; ` +
    `Kaito restore OK (DC=${kaitoRestoreStats.activeDrawCalls}), clean dispose().`
  );
}

// Exercise the real deformed boots and avatar-bound VFX together. Pose debug
// reads the skinned mesh, so this also catches bad weights and buried toes.
{
  const scene = new THREE.Scene();
  const P = { pos: new THREE.Vector3(), face: 0, grounded: true };
  let avatar;
  const fx = createAnimeHeroSkills({ THREE, scene, P, groundY: () => 0, getAvatar: () => avatar });
  const sweep = scene.getObjectByName('animeWeaponSweep');
  const light = scene.getObjectByName('animeRadiance');
  const tip = new THREE.Vector3();
  const center = new THREE.Vector3();
  const matrix = new THREE.Matrix4();
  for (const entry of CHARACTER_ROSTER.filter(e => e.skillProfile)) {
    avatar = await loadAvatarModel({ THREE, GLTFLoader: RealDiskGLTFLoader }, entry);
    scene.add(avatar.root);
    const profile = entry.skillProfile;
    const { leftFoot, rightFoot, hips } = avatar.hb;
    assert.ok(leftFoot && rightFoot, profile + ' needs both ankle pivots');
    let t = 0;
    const tick = dt => { t += dt; avatar.updateGLB(dt, t, P, null); };
    for (const [speed, stride] of [[2.55, 1.94], [7.6, 4.35], [10.8, 5.2]]) {
      Object.assign(P, { speed, heroStride: stride, walkMode: speed === 2.55, sprinting: speed > 9 });
      let contact = 0, peak = -Infinity;
      const dt = stride / speed / 36;
      for (let f = 0; f < 108; f++) {
        P.runPh = Math.PI * 2 * f / 36;
        tick(dt);
        if (f < 72) continue;
        const y = avatar.getPoseDebug().rootMinY;
        assert.ok(y > -0.047, profile + ' foot penetration ' + y);
        if (Math.abs(y) < 0.045) contact++;
        peak = Math.max(peak, y);
      }
      assert.ok(contact >= (P.walkMode ? 32 : 9), profile + ' missing ground contacts');
      assert.ok(P.walkMode ? peak < 0.047 : peak > 0.054, profile + ' incorrect suspension phase');
    }
    Object.assign(P, { grounded: false, sprinting: false, speed: 0 });
    for (let f = 0; f < 44; f++) {
      P.vy = 9.5 - f * 26 / 60;
      tick(1 / 60);
      assert.ok(hips.getWorldPosition(center).y < 1.24, profile + ' double jump translation');
    }
    Object.assign(P, { grounded: true, vy: 0 });
    let lowest = Infinity;
    for (let f = 0; f < 48; f++) {
      tick(1 / 60);
      lowest = Math.min(lowest, hips.getWorldPosition(center).y);
    }
    assert.ok(hips.getWorldPosition(center).y - lowest > 0.05, profile + ' missing landing compression');

    for (const skill of ANIME_HERO_SKILL_SETS[profile]) {
      Object.assign(P, { heroSkill: skill.id, heroSkillT: skill.dur, heroSkillDur: skill.dur });
      fx.trigger(skill.id, P.pos, P.face, new THREE.Vector3(0, 0, 6));
      let sawTrail = false;
      for (let i = 1; i <= 15; i++) {
        P.heroSkillT = skill.dur - i / 60;
        tick(1 / 60);
        fx.update(1 / 60, t);
        if (i > 2) {
          assert.ok(light.visible && light.count > 0, skill.id + ' missing hand light');
          light.getMatrixAt(0, matrix);
          avatar.getWeaponTipWorldPos(tip);
          assert.ok(center.setFromMatrixPosition(matrix).distanceTo(tip) < 0.001, skill.id + ' detached casting light');
        }
        if (sweep.visible) {
          sawTrail = true;
          const { position, uv } = sweep.geometry.attributes;
          const rows = 1 + sweep.geometry.drawRange.count / 6;
          assert.ok(rows >= 2 && rows * 2 <= position.count, skill.id + ' invalid trail length');
          assert.ok(position.array.every(Number.isFinite), skill.id + ' invalid trail');
          for (let r = 1; r < rows; r++) {
            assert.ok(uv.getX(r * 2) >= uv.getX(r * 2 - 2), skill.id + ' reversed trail fade');
          }
          avatar.getWeaponTipWorldPos(tip);
          assert.ok(center.fromBufferAttribute(position, 1).distanceTo(tip) < 0.009, skill.id + ' detached trail');
        }
      }
      if (profile === 'shanks' || skill.id === 'sukuna_dismantle') assert.ok(sawTrail, skill.id + ' missing trail');
      P.heroSkill = null;
      P.heroSkillT = 0;
      for (let f = 0; f < 11; f++) {
        tick(1 / 60);
        fx.update(1 / 60, t);
      }
      assert.equal(sweep.visible, false, skill.id + ' trail stayed visible after cast');
      fx.clear();
      assert.equal(fx.getActiveStats().drawCalls, 0);
    }
    scene.remove(avatar.root);
    avatar.dispose();
  }
  fx.dispose();
  assert.equal(scene.children.length, 0);
  console.log('  PASS: walk contacts, run and sprint suspension, jump and landing, 17 attached skill lights and sweep cleanup.');
}

// Measure actual hand anchors at the same point in the attack as gameplay.
// A finite pose alone won't catch a straight punch thrown off to the side.
for (const entry of CHARACTER_ROSTER.filter(e => e.formPairId && ['gojo', 'sukuna'].includes(e.skillProfile))) {
  const avatar = await loadAvatarModel({ THREE, GLTFLoader: RealDiskGLTFLoader }, entry);
  const rig = avatar.autoRig;
  const right = new THREE.Vector3(), left = new THREE.Vector3();
  let time = 0;
  const tick = (dt, pose) => {
    time += dt;
    avatar.updateGLB(dt, time, { grounded: true, speed: 0, ...pose });
  };
  const hands = rig.skinnedMeshes.find(m => m.morphTargetDictionary?.gripR != null);
  const weight = name => hands.morphTargetInfluences[hands.morphTargetDictionary[name]];
  // Check the hanging cuffs, where even a few stray waist weights pull
  // adjacent vertices apart when the arm extends.
  const cuffEdges = [];
  const a = new THREE.Vector3(), b = new THREE.Vector3();
  const kimono = rig.skinnedMeshes.find(m => m.material.name.endsWith('_ClothesA'));
  if (entry.id === 'sukuna-form2-glb') {
    const { index, attributes: { position } } = kimono.geometry;
    for (let i = 0; i < index.count; i++) {
      const u = index.getX(i), v = index.getX(i % 3 === 2 ? i - 2 : i + 1);
      a.fromBufferAttribute(position, u);
      b.fromBufferAttribute(position, v);
      if (Math.abs(a.x) > 0.27 && a.y > 0.94 && a.y < 1.16 && b.y < 1.21) {
        cuffEdges.push([u, v, a.distanceTo(b)]);
      }
    }
    assert.ok(cuffEdges.length > 100, 'missing kimono cuff geometry');
  }
  if (!rig.isRigify) {
    assert.ok(hands, entry.id + ' missing grip shapes');
    const hull = avatar.animeVisuals.outlineMeshes.find(m => m.geometry === hands.geometry);
    assert.equal(hull?.morphTargetInfluences, hands.morphTargetInfluences, entry.id + ' detached hand outline');
    for (const mesh of rig.skinnedMeshes) {
      for (const attr of mesh.geometry.morphAttributes.position || []) {
        assert.ok(attr.array.every(Number.isFinite), entry.id + ' invalid shape ' + attr.name);
      }
    }
  }
  const durations = entry.combatStyle === 'brawler'
    ? [0.19, 0.21, 0.28, 0.34, 0.30, 0.38]
    : [0.21, 0.23, 0.30, 0.36, 0.32, 0.40];
  for (const fps of [30, 60, 120]) {
    const dt = 1 / fps;
    for (const [combo, atkDur] of durations.entries()) {
      for (let i = 0; i < fps / 2; i++) tick(dt, {});
      for (let i = 1; i <= Math.ceil(atkDur * 0.30 * fps); i++) {
        tick(dt, { unarmedAtk: true, combo, atkDur, atk: atkDur - i * dt });
      }
      rig.rightHandTip.getWorldPosition(right);
      rig.leftHandTip.getWorldPosition(left);
      const lead = (rig.isRigify ? combo === 0 : combo === 1) ? left : right;
      const label = entry.id + ' hit ' + combo + ' at ' + fps + 'fps';
      if (combo === 0 || combo === 1 || combo === 3) {
        assert.ok(lead.z > 0.43 && Math.abs(lead.x) < 0.26, label + ' misdirected punch ' + lead.toArray());
      }
      if (hands) assert.ok(weight('gripR') > 0.91 && weight('gripL') > 0.91, label + ' open fist');
      for (const [u, v, rest] of cuffEdges) {
        kimono.getVertexPosition(u, a);
        kimono.getVertexPosition(v, b);
        assert.ok(a.distanceTo(b) < rest + 0.09, label + ' stretched sleeve edge ' + u + '-' + v);
      }
    }
  }
  const gojo = entry.skillProfile === 'gojo';
  const skill = ANIME_HERO_SKILL_MAP[gojo ? 'gojo_void' : 'sukuna_shrine'];
  for (let i = 0; i < 110; i++) {
    tick(1 / 60, { heroSkill: skill.id, heroSkillDur: skill.dur, heroSkillT: skill.dur - i / 60 });
  }
  rig.rightHandTip.getWorldPosition(right);
  rig.leftHandTip.getWorldPosition(left);
  assert.equal(rig.handSignR, 'void');
  if (hands) assert.ok(weight('gripR') > 0.95 && weight('indexR') < 0.05 && weight('middleR') < 0.05);
  if (gojo) {
    assert.ok(right.distanceTo(avatar.hb.head.getWorldPosition(new THREE.Vector3())) < 0.25, 'hand sign too far from face');
  } else {
    assert.ok(right.distanceTo(left) < 0.10 && right.x < left.x, entry.id + ' separated or inverted shrine seal');
  }
  for (let i = 0; i < 60; i++) tick(1 / 60, {});
  assert.equal(avatar.getPoseDebug().facialState, 'smirk');
  if (hands) assert.ok(weight('gripR') < 0.4, entry.id + ' retained casting grip');

  // Check both sides of material seams in the posed mesh, including morphs.
  const pair = ({
    'gojo-glb': ['mat0.003', 'mat0.001', 14],
    'gojo-shinjuku-glb': ['Object_13', 'Object_14', 24],
    'sukuna-form2-glb': ['_ClothesA', '_ClothesC', 127],
  })[entry.id];
  if (pair) {
    const [a, b] = pair.slice(0, 2).map(key => rig.skinnedMeshes.find(m => m.name === key || m.material.name.endsWith(key)));
    const left = new THREE.Vector3(), right = new THREE.Vector3();
    const points = mesh => {
      const result = new Map();
      const pos = mesh.geometry.attributes.position;
      for (let i = 0; i < pos.count; i++) {
        const key = left.fromBufferAttribute(pos, i).toArray().join(',');
        result.set(key, i);
      }
      return result;
    };
    const second = points(b), matched = [];
    for (const [key, i] of points(a)) {
      if (second.has(key)) matched.push([i, second.get(key)]);
    }
    assert.equal(matched.length, pair[2], entry.id + ' missing shared panel positions');
    for (let f = 0; f < 60; f++) {
      tick(1 / 60, { speed: 8, runPh: f * 0.19, heroStride: 4.35 });
      avatar.root.updateMatrixWorld(true);
      for (const [i, j] of matched) {
        a.getVertexPosition(i, left).applyMatrix4(a.matrixWorld);
        b.getVertexPosition(j, right).applyMatrix4(b.matrixWorld);
        assert.ok(left.distanceTo(right) < 0.0001, entry.id + ' seam opened at frame ' + f);
      }
    }
  }
  avatar.dispose();
}
console.log('  PASS: four forms, 165 moving seam pairs, 48 punch impacts, kimono sleeves, animated grips, domain gestures and recovery.');

/* ============================================================================
 * PART 6: WAVE 39 — 4-FORM FAST PUNCH, SONIC DASH POSE & SMOOTH GAIT TELEMETRY
 * ==========================================================================*/
console.log('--- PART 6: Wave 39 4-Form Fast Punch (au=0.24), Dash Pose & Smooth Gait Telemetry (30/60/120 FPS) ---');
{
  const smooth5 = (e0, e1, x) => {
    const t = Math.max(0, Math.min(1, (x - e0) / (e1 - e0)));
    return t * t * t * (t * (t * 6 - 15) + 10);
  };
  const fourFormIds = ['gojo-glb', 'gojo-shinjuku-glb', 'sukuna-glb', 'sukuna-form2-glb'];
  const w39Summary = {};
  const _fistVec = new THREE.Vector3();
  const _qPrev = new THREE.Quaternion();
  const _qCur = new THREE.Quaternion();

  for (const formId of fourFormIds) {
    const entry = CHARACTER_ROSTER.find((e) => e.id === formId);
    assert.ok(entry, `Wave 39 Part 6: missing roster entry ${formId}`);
    const avatar = await loadAvatarModel({ THREE, GLTFLoader: RealDiskGLTFLoader }, entry);
    const hostScene = new THREE.Scene();
    hostScene.add(avatar.root);

    const fastDurs = entry.combatStyle === 'brawler'
      ? [0.19, 0.21, 0.24, 0.34]
      : [0.21, 0.23, 0.26, 0.36];
    let simT = 0;
    let minHit3FistZ = Infinity;
    let maxDashLean = 0;
    let maxGaitBoneStep = 0;
    let peakWalkHipShift = 0;
    const gaitPeakStepByFps = {};

    for (const fps of [30, 60, 120]) {
      const dt = 1 / fps;

      // 6A. Fast Punch Timing ([0.19,0.21,0.24,0.34] / [0.21,0.23,0.26,0.36]): at au=0.24, Hit 3 fistZ > 0.44m, 0 NaN
      for (let combo = 0; combo < 4; combo++) {
        const atkDur = fastDurs[combo];
        // Settle cleanly in idle before each punch
        for (let f = 0; f < Math.ceil(0.30 * fps); f++) {
          simT += dt;
          avatar.updateGLB(dt, simT, {
            speed: 0, runPh: 0, grounded: true, vy: 0, face: 0, posture: 'stand',
            atk: 0, atkDur: 0, dash: 0, combatStyle: entry.combatStyle || null,
          }, null);
        }
        const targetTime = atkDur * 0.24;
        const nSteps = Math.max(2, Math.floor(targetTime / dt));
        for (let i = 1; i <= nSteps; i++) {
          simT += dt;
          const elapsed = Math.min(targetTime, i * dt);
          avatar.updateGLB(dt, simT, {
            speed: 0.4, runPh: 0, grounded: true, vy: 0, face: 0, posture: 'stand',
            unarmedAtk: true, combo, atkDur, atk: Math.max(0.001, atkDur - elapsed),
            combatStyle: entry.combatStyle || null,
          }, null);
          assertObjectTreeFinite(avatar.root, `${formId}:fastPunch_c${combo}_${fps}fps#${i}`);
        }
        // Evaluate right at exact au = 0.24 (if nSteps * dt < targetTime, advance the remaining fractional slice)
        const remSlice = targetTime - nSteps * dt;
        if (remSlice > 1e-4) {
          simT += remSlice;
          avatar.updateGLB(remSlice, simT, {
            speed: 0.4, runPh: 0, grounded: true, vy: 0, face: 0, posture: 'stand',
            unarmedAtk: true, combo, atkDur, atk: atkDur * (1 - 0.24),
            combatStyle: entry.combatStyle || null,
          }, null);
          assertObjectTreeFinite(avatar.root, `${formId}:fastPunch_c${combo}_${fps}fps@au0.24`);
        }
        const pDbg = avatar.getPoseDebug();
        assert.ok(
          Number.isFinite(pDbg.punchSnapT) && pDbg.punchSnapT > 0.70,
          `${formId} hit ${combo} @${fps}fps au=0.24: expected punchSnapT > 0.70, got ${pDbg.punchSnapT}`
        );
        if (combo === 3) {
          avatar.root.updateMatrixWorld(true);
          if (avatar.autoRig && avatar.autoRig.rightHandTip) {
            avatar.autoRig.rightHandTip.getWorldPosition(_fistVec);
          } else {
            avatar.getWeaponTipWorldPos(_fistVec);
          }
          assert.ok(
            Number.isFinite(_fistVec.z) && _fistVec.z > 0.44,
            `${formId} Hit 3 @${fps}fps au=0.24: punching fist must be fully extended (fistZ > 0.44m), got ${_fistVec.z.toFixed(3)}m`
          );
          minHit3FistZ = Math.min(minHit3FistZ, _fistVec.z);
        }
      }

      // 6B. Active Sonic Dash Pose (P.dash > 0, 0.21s): dashPoseActive===true, finite smooth lean, 0 floor clip, clean exit when P.dash===0
      let runPh = 0;
      for (let f = 0; f < Math.ceil(0.25 * fps); f++) {
        simT += dt;
        runPh += (Math.PI * 2 * 7.6 * dt) / 4.35;
        avatar.updateGLB(dt, simT, {
          speed: 7.6, runPh, grounded: true, vy: 0, face: 0, posture: 'stand',
          dash: 0, atk: 0, walkMode: false, sprinting: false,
        }, null);
      }
      const dashDur = 0.21;
      const dashSteps = Math.max(4, Math.floor(dashDur * fps));
      let prevDashPitch = avatar.getPoseDebug().spinePitch;
      let peakLeanThisFps = 0;
      for (let f = 0; f < dashSteps; f++) {
        simT += dt;
        const dashRem = Math.max(0.002, dashDur - f * dt);
        const dp = 1 - dashRem / dashDur;
        const dashSpeed = 29.5 - (29.5 - 10.6) * dp;
        avatar.updateGLB(dt, simT, {
          speed: dashSpeed, runPh, grounded: true, vy: 0, face: 0, posture: 'stand',
          dash: dashRem, dashDur, atk: 0, walkMode: false, sprinting: false,
        }, null);
        assertObjectTreeFinite(avatar.root, `${formId}:dash_${fps}fps#${f}`);
        const dDbg = avatar.getPoseDebug();
        assert.equal(dDbg.dashPoseActive, true, `${formId} dash @${fps}fps f=${f}: dashPoseActive must be true`);
        assert.ok(Number.isFinite(dDbg.spinePitch), `${formId} dash @${fps}fps f=${f}: spinePitch non-finite`);
        assert.ok(
          Number.isFinite(dDbg.rootMinY) && dDbg.rootMinY > -0.05,
          `${formId} dash @${fps}fps f=${f}: floor clip detected (rootMinY=${dDbg.rootMinY})`
        );
        const leanStep = Math.abs(dDbg.spinePitch - prevDashPitch);
        const maxAllowedLeanStep = dt * 16.0;
        assert.ok(
          leanStep < maxAllowedLeanStep,
          `${formId} dash @${fps}fps f=${f}: abrupt spinePitch snap (${leanStep.toFixed(3)} >= ${maxAllowedLeanStep.toFixed(3)})`
        );
        prevDashPitch = dDbg.spinePitch;
        peakLeanThisFps = Math.max(peakLeanThisFps, dDbg.spinePitch);
      }
      assert.ok(
        peakLeanThisFps > 0.25,
        `${formId} dash @${fps}fps: expected forward flash-step lean spinePitch > 0.25 rad, got ${peakLeanThisFps.toFixed(3)}`
      );
      maxDashLean = Math.max(maxDashLean, peakLeanThisFps);

      // Clean exit when P.dash === 0
      for (let f = 0; f < Math.ceil(0.25 * fps); f++) {
        simT += dt;
        runPh += (Math.PI * 2 * 7.6 * dt) / 4.35;
        avatar.updateGLB(dt, simT, {
          speed: 7.6, runPh, grounded: true, vy: 0, face: 0, posture: 'stand',
          dash: 0, dashDur: 0, atk: 0, walkMode: false, sprinting: false,
        }, null);
        assertObjectTreeFinite(avatar.root, `${formId}:dashExit_${fps}fps#${f}`);
        const exDbg = avatar.getPoseDebug();
        assert.equal(exDbg.dashPoseActive, false, `${formId} dash exit @${fps}fps f=${f}: dashPoseActive must return false`);
        assert.ok(exDbg.rootMinY > -0.05, `${formId} dash exit @${fps}fps f=${f}: floor clip on exit (${exDbg.rootMinY})`);
      }

      // 6C. Smooth Gait Sweep: idle -> walk -> run -> sprint -> stop across 30/60/120 FPS
      // Reset smoothly to idle before sweep
      for (let f = 0; f < Math.ceil(0.45 * fps); f++) {
        simT += dt;
        avatar.updateGLB(dt, simT, {
          speed: 0, runPh, grounded: true, vy: 0, face: 0, posture: 'stand',
          dash: 0, atk: 0, walkMode: false, sprinting: false,
        }, null);
      }

      const stages = [
        { name: 'idle',        dur: 0.25, s0: 0,    s1: 0,    walkMode: false, sprinting: false },
        { name: 'ramp_walk',   dur: 0.25, s0: 0,    s1: 2.55, walkMode: true,  sprinting: false },
        { name: 'walk',        dur: 0.70, s0: 2.55, s1: 2.55, walkMode: true,  sprinting: false },
        { name: 'ramp_run',    dur: 0.30, s0: 2.55, s1: 7.6,  walkMode: false, sprinting: false },
        { name: 'run',         dur: 0.65, s0: 7.6,  s1: 7.6,  walkMode: false, sprinting: false },
        { name: 'ramp_sprint', dur: 0.25, s0: 7.6,  s1: 10.8, walkMode: false, sprinting: true  },
        { name: 'sprint',      dur: 0.65, s0: 10.8, s1: 10.8, walkMode: false, sprinting: true  },
        { name: 'ramp_stop',   dur: 0.30, s0: 10.8, s1: 0,    walkMode: false, sprinting: false },
        { name: 'stop',        dur: 0.50, s0: 0,    s1: 0,    walkMode: false, sprinting: false },
      ];

      const trackedBones = [
        { bone: avatar.hb.hips, maxRate: 6.0 },
        { bone: avatar.hb.chest, maxRate: 6.0 },
        { bone: avatar.hb.rightUpperArm, maxRate: 20.0 },
        { bone: avatar.hb.rightUpperLeg, maxRate: 60.0 },
      ].filter((tb) => tb.bone);
      const prevQuats = trackedBones.map((tb) => tb.bone.quaternion.clone());
      let prevDbg = avatar.getPoseDebug();
      let peakWalkB = 0;
      let peakRunB = 0;
      let peakSprintB = 0;
      let walkHipShiftAbs = 0;
      let maxBoneStepThisFps = 0;

      for (const stg of stages) {
        const frames = Math.max(2, Math.round(stg.dur * fps));
        for (let f = 0; f < frames; f++) {
          simT += dt;
          const u = (f + 1) / frames;
          const sp = stg.s0 + (stg.s1 - stg.s0) * smooth5(0, 1, u);
          const stride = 1.94 + 2.41 * smooth5(2.55, 7.6, sp) + 0.85 * smooth5(7.6, 10.8, sp);
          runPh += (Math.PI * 2 * sp * dt) / stride;
          avatar.updateGLB(dt, simT, {
            speed: sp, runPh, heroStride: stride, grounded: true, vy: 0, face: 0,
            posture: 'stand', dash: 0, atk: 0, walkMode: stg.walkMode, sprinting: stg.sprinting,
          }, null);
          assertObjectTreeFinite(avatar.root, `${formId}:gait_${stg.name}_${fps}fps#${f}`);

          const gDbg = avatar.getPoseDebug();
          for (const fld of ['walkBlend', 'runBlend', 'sprintBlend', 'hipShiftX', 'punchSnapT', 'spinePitch', 'rootMinY']) {
            assert.ok(Number.isFinite(gDbg[fld]), `${formId} gait ${stg.name}@${fps}fps: ${fld} non-finite (${gDbg[fld]})`);
          }
          assert.ok(
            gDbg.walkBlend >= 0 && gDbg.walkBlend <= 1 &&
            gDbg.runBlend >= 0 && gDbg.runBlend <= 1 &&
            gDbg.sprintBlend >= 0 && gDbg.sprintBlend <= 1,
            `${formId} gait ${stg.name}@${fps}fps: blend out of [0,1]`
          );
          assert.equal(gDbg.dashPoseActive, false, `${formId} gait ${stg.name}@${fps}fps: dashPoseActive must be false`);
          assert.equal(gDbg.punchSnapT, 0, `${formId} gait ${stg.name}@${fps}fps: punchSnapT must be 0 during pure gait`);
          const minAllowedFloorY = fps >= 60 ? -0.05 : -0.06;
          assert.ok(gDbg.rootMinY > minAllowedFloorY, `${formId} gait ${stg.name}@${fps}fps: floor clip (rootMinY=${gDbg.rootMinY})`);

          // Smooth continuous blend & bone transition checks (no abrupt per-frame snaps!)
          const maxBlendStep = dt * 15.0;
          assert.ok(
            Math.abs(gDbg.walkBlend - prevDbg.walkBlend) < maxBlendStep &&
            Math.abs(gDbg.runBlend - prevDbg.runBlend) < maxBlendStep &&
            Math.abs(gDbg.sprintBlend - prevDbg.sprintBlend) < maxBlendStep,
            `${formId} gait ${stg.name}@${fps}fps f=${f}: abrupt blend jump (walk=${Math.abs(gDbg.walkBlend - prevDbg.walkBlend).toFixed(3)}, run=${Math.abs(gDbg.runBlend - prevDbg.runBlend).toFixed(3)}, sprint=${Math.abs(gDbg.sprintBlend - prevDbg.sprintBlend).toFixed(3)})`
          );
          const maxHipStep = dt * 1.0;
          assert.ok(
            Math.abs(gDbg.hipShiftX - prevDbg.hipShiftX) < maxHipStep,
            `${formId} gait ${stg.name}@${fps}fps f=${f}: abrupt hipShiftX jump (${Math.abs(gDbg.hipShiftX - prevDbg.hipShiftX).toFixed(4)})`
          );
          for (let bi = 0; bi < trackedBones.length; bi++) {
            const tb = trackedBones[bi];
            _qCur.copy(tb.bone.quaternion);
            _qPrev.copy(prevQuats[bi]);
            const ang = _qPrev.angleTo(_qCur);
            const maxBoneAngStep = dt * tb.maxRate;
            assert.ok(
              Number.isFinite(ang) && ang < maxBoneAngStep,
              `${formId} gait ${stg.name}@${fps}fps f=${f}: abrupt bone snap on ${tb.bone.name} (${ang.toFixed(3)} rad >= ${maxBoneAngStep.toFixed(3)})`
            );
            maxBoneStepThisFps = Math.max(maxBoneStepThisFps, ang);
            maxGaitBoneStep = Math.max(maxGaitBoneStep, ang);
            prevQuats[bi].copy(_qCur);
          }

          if (stg.name === 'walk') {
            peakWalkB = Math.max(peakWalkB, gDbg.walkBlend);
            walkHipShiftAbs = Math.max(walkHipShiftAbs, Math.abs(gDbg.hipShiftX));
          }
          if (stg.name === 'run') peakRunB = Math.max(peakRunB, gDbg.runBlend);
          if (stg.name === 'sprint') peakSprintB = Math.max(peakSprintB, gDbg.sprintBlend);
          prevDbg = gDbg;
        }
      }
      gaitPeakStepByFps[fps] = maxBoneStepThisFps;

      assert.ok(peakWalkB > 0.75, `${formId}@${fps}fps: expected walkBlend > 0.75 during walk, got ${peakWalkB.toFixed(3)}`);
      assert.ok(walkHipShiftAbs > 0.008, `${formId}@${fps}fps: expected lateral hipShiftX > 0.008m during walk, got ${walkHipShiftAbs.toFixed(4)}`);
      assert.ok(peakRunB > 0.75, `${formId}@${fps}fps: expected runBlend > 0.75 during run, got ${peakRunB.toFixed(3)}`);
      assert.ok(peakSprintB > 0.75, `${formId}@${fps}fps: expected sprintBlend > 0.75 during sprint, got ${peakSprintB.toFixed(3)}`);
      assert.ok(
        prevDbg.walkBlend < 0.05 && prevDbg.runBlend < 0.05 && prevDbg.sprintBlend < 0.05,
        `${formId}@${fps}fps: gait blends failed to settle after stop (${prevDbg.walkBlend.toFixed(3)}, ${prevDbg.runBlend.toFixed(3)}, ${prevDbg.sprintBlend.toFixed(3)})`
      );
      peakWalkHipShift = Math.max(peakWalkHipShift, walkHipShiftAbs);
    }

    // Cross-FPS smoothness proof: peak per-frame bone step shrinks proportionally with dt across 30 -> 60 -> 120 FPS (0 discontinuities!)
    assert.ok(
      gaitPeakStepByFps[60] < gaitPeakStepByFps[30] * 0.65 &&
      gaitPeakStepByFps[120] < gaitPeakStepByFps[60] * 0.65,
      `${formId}: gait peak bone step did not shrink continuously with dt (30fps=${gaitPeakStepByFps[30].toFixed(3)}, 60fps=${gaitPeakStepByFps[60].toFixed(3)}, 120fps=${gaitPeakStepByFps[120].toFixed(3)})`
    );

    w39Summary[formId] = { minHit3FistZ, maxDashLean, maxGaitBoneStep, peakWalkHipShift };
    avatar.dispose();
    assert.equal(hostScene.children.length, 0, `${formId}: Wave 39 dispose() must detach root`);
  }

  console.log(
    `  PASS: Wave 39 4-form fast punch (au=0.24 Hit3 fistZ>0.44m), 0.21s dash pose & smooth gait (30/60/120 FPS): ` +
    fourFormIds
      .map((id) => `${id}[fistZ>=${w39Summary[id].minHit3FistZ.toFixed(2)}m, dashLean=${w39Summary[id].maxDashLean.toFixed(2)}rad, hipX=${(w39Summary[id].peakWalkHipShift * 100).toFixed(1)}cm]`)
      .join('; ') +
    `, 0 NaN, 0 floor clip, 0 bone snaps.`
  );
}

/* ============================================================================
 * PART 7: WAVE 40 — FORWARD-LEANING RUN/SPRINT, HEAD COUNTER-PITCH & SHANKS COAT BILLOWING (ALL 5 MODELS)
 * ==========================================================================*/
console.log('--- PART 7: Wave 40 Forward-Leaning Run/Sprint, Head Counter-Pitch & Shanks Coat Billowing (ALL 5 Anime Models) ---');
{
  const all5HeroIds = [
    'gojo-glb',
    'gojo-shinjuku-glb',
    'sukuna-glb',
    'sukuna-form2-glb',
    'shanks-glb',
  ];
  const w40RigSummary = {};
  const _w40WorldOrig = new THREE.Vector3();
  const _w40WorldCur = new THREE.Vector3();
  const _w40CoatQIdle = new THREE.Quaternion();
  const _w40CoatQPrev = new THREE.Quaternion();
  const _w40CoatQCur = new THREE.Quaternion();

  for (const modelId of all5HeroIds) {
    const entry = CHARACTER_ROSTER.find((e) => e.id === modelId);
    assert.ok(entry, `Wave 40 Part 7: missing roster entry ${modelId}`);
    const avatar = await loadAvatarModel({ THREE, GLTFLoader: RealDiskGLTFLoader }, entry);
    const hostScene = new THREE.Scene();
    hostScene.add(avatar.root);

    const isShanks = modelId === 'shanks-glb';
    let shanksCoatBones = null;
    if (isShanks) {
      assert.ok(avatar.shanks, 'shanks-glb: Wave 40 requires handle.shanks controller');
      assert.equal(avatar.shanks.clipCount, 31, `shanks-glb: expected 31 clips, got ${avatar.shanks.clipCount}`);
      assert.ok(avatar.shanks.worldJoint, 'shanks-glb: missing world_joint_04');
      avatar.root.updateMatrixWorld(true);
      avatar.shanks.worldJoint.getWorldPosition(_w40WorldOrig);
      shanksCoatBones = {
        c1: avatar.root.getObjectByName('C_Cort01_010'),
        c2: avatar.root.getObjectByName('C_Cort02_011'),
        c3: avatar.root.getObjectByName('C_Cort03_012'),
        l1: avatar.root.getObjectByName('L_Cort01_019'),
        r1: avatar.root.getObjectByName('R_Cort01_023'),
        f1: avatar.root.getObjectByName('F_Cort01_014'),
      };
      assert.ok(
        shanksCoatBones.c1 && shanksCoatBones.c2 && shanksCoatBones.c3 &&
        shanksCoatBones.l1 && shanksCoatBones.r1 && shanksCoatBones.f1,
        'shanks-glb: expected all Yonko coat chain bones (C/L/R/F_Cort01..03)'
      );
    }

    const assertShanksWave40Invariants = (label) => {
      if (!isShanks) return;
      const parts = avatar.shanks.parts;
      const visFaces = [parts.faceNormal, parts.faceAttack, parts.faceDamage].filter((m) => m && m.visible);
      assert.equal(visFaces.length, 1, `shanks-glb (${label}): strictly 1 face mesh must be visible, got ${visFaces.length}`);
      const localDrift = avatar.shanks.worldJoint.position.length();
      avatar.shanks.worldJoint.getWorldPosition(_w40WorldCur);
      const xzDrift = Math.hypot(_w40WorldCur.x - _w40WorldOrig.x, _w40WorldCur.z - _w40WorldOrig.z);
      assert.ok(
        localDrift < 0.05 && xzDrift < 0.05,
        `shanks-glb (${label}): world_joint_04 XZ drifted (local=${localDrift.toFixed(4)}, xz=${xzDrift.toFixed(4)})`
      );
    };

    const dt = 1 / 60;
    let simT = 0;
    let runPh = 0;

    // Capture Shanks coat reference quaternion in neutral idle
    if (isShanks) {
      for (let f = 0; f < 24; f++) {
        simT += dt;
        avatar.updateGLB(dt, simT, {
          speed: 0, runPh: 0, heroStride: 2.00, grounded: true, vy: 0, face: 0,
          posture: 'stand', postureW: 0, walkMode: false, sprinting: false, dash: 0, atk: 0,
        }, null);
        assertObjectTreeFinite(avatar.root, `shanks-glb:w40_idle#${f}`);
        assertShanksWave40Invariants(`w40_idle#${f}`);
      }
      _w40CoatQIdle.copy(shanksCoatBones.c1.quaternion);
    }

    // 7A. Walk (2.85 m/s, stride 2.00m): upright (totalTorsoLean < 0.14 rad), minFootY >= -0.028m, 0 NaN
    let walkLeanPeak = -Infinity;
    let walkLeanSum = 0;
    let walkSamples = 0;
    let walkMinFootY = Infinity;
    for (let f = 0; f < 90; f++) {
      simT += dt;
      runPh += (Math.PI * 2 * 2.85 * dt) / 2.00;
      avatar.updateGLB(dt, simT, {
        speed: 2.85, runPh, heroStride: 2.00, grounded: true, vy: 0, face: 0,
        posture: 'stand', postureW: 0, walkMode: true, sprinting: false, dash: 0, atk: 0,
      }, null);
      assertObjectTreeFinite(avatar.root, `${modelId}:w40_walk#${f}`);
      assertShanksWave40Invariants(`w40_walk#${f}`);
      const d = avatar.getPoseDebug();
      assert.ok(
        Number.isFinite(d.totalTorsoLean) && Number.isFinite(d.headCounterPitch) && Number.isFinite(d.minFootY),
        `${modelId}: walk getPoseDebug() returned non-finite Wave 40 telemetry (${JSON.stringify(d)})`
      );
      if (f >= 45) {
        walkLeanPeak = Math.max(walkLeanPeak, d.totalTorsoLean);
        walkLeanSum += d.totalTorsoLean;
        walkMinFootY = Math.min(walkMinFootY, d.minFootY);
        walkSamples++;
      }
    }
    const walkLeanMean = walkLeanSum / walkSamples;
    assert.ok(
      walkLeanMean < 0.14 && walkLeanPeak < 0.14,
      `${modelId}: Walk (2.85 m/s) must stay upright (totalTorsoLean < 0.14 rad), got mean=${walkLeanMean.toFixed(3)}, peak=${walkLeanPeak.toFixed(3)}`
    );
    assert.ok(
      walkMinFootY >= -0.028,
      `${modelId}: Walk (2.85 m/s) minFootY must be >= -0.028m, got ${walkMinFootY.toFixed(4)}m`
    );

    // 7B. Run (10.8 m/s, stride 4.95m): athletic forward lean [0.38, 0.58] AND headCounterPitch <= -0.28, minFootY >= -0.028m, 0 NaN
    let runLeanSum = 0;
    let runLeanMin = Infinity;
    let runLeanMax = -Infinity;
    let runHeadSum = 0;
    let runHeadMax = -Infinity;
    let runMinFootY = Infinity;
    let runSamples = 0;
    for (let f = 0; f < 96; f++) {
      simT += dt;
      runPh += (Math.PI * 2 * 10.8 * dt) / 4.95;
      avatar.updateGLB(dt, simT, {
        speed: 10.8, runPh, heroStride: 4.95, grounded: true, vy: 0, face: 0,
        posture: 'stand', postureW: 0, walkMode: false, sprinting: false, dash: 0, atk: 0,
      }, null);
      assertObjectTreeFinite(avatar.root, `${modelId}:w40_run#${f}`);
      assertShanksWave40Invariants(`w40_run#${f}`);
      const d = avatar.getPoseDebug();
      assert.ok(
        Number.isFinite(d.totalTorsoLean) && Number.isFinite(d.headCounterPitch) && Number.isFinite(d.minFootY),
        `${modelId}: run getPoseDebug() non-finite Wave 40 telemetry`
      );
      if (f >= 48) {
        runLeanSum += d.totalTorsoLean;
        runLeanMin = Math.min(runLeanMin, d.totalTorsoLean);
        runLeanMax = Math.max(runLeanMax, d.totalTorsoLean);
        runHeadSum += d.headCounterPitch;
        runHeadMax = Math.max(runHeadMax, d.headCounterPitch);
        runMinFootY = Math.min(runMinFootY, d.minFootY);
        runSamples++;
      }
    }
    const runLean = runLeanSum / runSamples;
    const runHeadPitch = runHeadSum / runSamples;
    assert.ok(
      runLean >= 0.38 && runLean <= 0.58 && runLeanMin >= 0.36 && runLeanMax <= 0.60,
      `${modelId}: Run (10.8 m/s) totalTorsoLean must be in [0.38, 0.58], got mean=${runLean.toFixed(3)} (range ${runLeanMin.toFixed(3)}..${runLeanMax.toFixed(3)})`
    );
    assert.ok(
      runHeadPitch <= -0.28 && runHeadMax <= -0.25,
      `${modelId}: Run (10.8 m/s) headCounterPitch must be <= -0.28 rad, got mean=${runHeadPitch.toFixed(3)} (max=${runHeadMax.toFixed(3)})`
    );
    assert.ok(
      runMinFootY >= -0.028,
      `${modelId}: Run (10.8 m/s) minFootY must be >= -0.028m, got ${runMinFootY.toFixed(4)}m`
    );

    // 7C. Sprint (15.2 m/s, sprinting: true, stride 6.15m): deeper crouch [0.52, 0.72] AND > runLean + 0.08,
    //     stronger headCounterPitch <= -0.40, minFootY >= -0.028m, 0 NaN (+ Shanks coat billowing!)
    let sprintLeanSum = 0;
    let sprintLeanMin = Infinity;
    let sprintLeanMax = -Infinity;
    let sprintHeadSum = 0;
    let sprintHeadMax = -Infinity;
    let sprintMinFootY = Infinity;
    let sprintSamples = 0;
    let shanksCoatDeflection = 0;
    let shanksCoatFlutter = 0;

    for (let f = 0; f < 96; f++) {
      simT += dt;
      runPh += (Math.PI * 2 * 15.2 * dt) / 6.15;
      avatar.updateGLB(dt, simT, {
        speed: 15.2, runPh, heroStride: 6.15, grounded: true, vy: 0, face: 0,
        posture: 'stand', postureW: 0, walkMode: false, sprinting: true, dash: 0, atk: 0,
      }, null);
      assertObjectTreeFinite(avatar.root, `${modelId}:w40_sprint#${f}`);
      assertShanksWave40Invariants(`w40_sprint#${f}`);
      const d = avatar.getPoseDebug();
      assert.ok(
        Number.isFinite(d.totalTorsoLean) && Number.isFinite(d.headCounterPitch) && Number.isFinite(d.minFootY),
        `${modelId}: sprint getPoseDebug() non-finite Wave 40 telemetry`
      );
      if (f >= 48) {
        sprintLeanSum += d.totalTorsoLean;
        sprintLeanMin = Math.min(sprintLeanMin, d.totalTorsoLean);
        sprintLeanMax = Math.max(sprintLeanMax, d.totalTorsoLean);
        sprintHeadSum += d.headCounterPitch;
        sprintHeadMax = Math.max(sprintHeadMax, d.headCounterPitch);
        sprintMinFootY = Math.min(sprintMinFootY, d.minFootY);
        sprintSamples++;

        if (isShanks) {
          _w40CoatQCur.copy(shanksCoatBones.c1.quaternion);
          shanksCoatDeflection = Math.max(shanksCoatDeflection, _w40CoatQIdle.angleTo(_w40CoatQCur));
          if (f > 48) {
            shanksCoatFlutter = Math.max(shanksCoatFlutter, _w40CoatQPrev.angleTo(_w40CoatQCur));
          }
          _w40CoatQPrev.copy(_w40CoatQCur);
        }
      }
    }
    const sprintLean = sprintLeanSum / sprintSamples;
    const sprintHeadPitch = sprintHeadSum / sprintSamples;
    assert.ok(
      sprintLean >= 0.52 && sprintLean <= 0.72 && sprintLeanMin >= 0.50 && sprintLeanMax <= 0.74,
      `${modelId}: Sprint (15.2 m/s) totalTorsoLean must be in [0.52, 0.72], got mean=${sprintLean.toFixed(3)} (range ${sprintLeanMin.toFixed(3)}..${sprintLeanMax.toFixed(3)})`
    );
    assert.ok(
      sprintLean > runLean + 0.08,
      `${modelId}: Sprint lean (${sprintLean.toFixed(3)}) must be strictly > runLean + 0.08 (${(runLean + 0.08).toFixed(3)})`
    );
    assert.ok(
      sprintHeadPitch <= -0.40 && sprintHeadMax <= -0.37,
      `${modelId}: Sprint (15.2 m/s) headCounterPitch must be <= -0.40 rad, got mean=${sprintHeadPitch.toFixed(3)} (max=${sprintHeadMax.toFixed(3)})`
    );
    assert.ok(
      sprintMinFootY >= -0.028,
      `${modelId}: Sprint (15.2 m/s) minFootY must be >= -0.028m, got ${sprintMinFootY.toFixed(4)}m`
    );

    if (isShanks) {
      assert.ok(
        shanksCoatDeflection > 0.12 && shanksCoatFlutter > 0.004,
        `shanks-glb: Yonko coat must billow backward & flutter at 15.2 m/s (deflection=${shanksCoatDeflection.toFixed(3)}rad, flutter=${shanksCoatFlutter.toFixed(4)}rad)`
      );
    }

    // 7D. 30 FPS & 120 FPS Sprint Grounding Safety Check (minFootY >= -0.028m, 0 NaN)
    let multiFpsMinFootY = Math.min(walkMinFootY, runMinFootY, sprintMinFootY);
    for (const fps of [30, 120]) {
      const fdt = 1 / fps;
      for (let f = 0; f < Math.ceil(fps * 0.75); f++) {
        simT += fdt;
        runPh += (Math.PI * 2 * 15.2 * fdt) / 6.15;
        avatar.updateGLB(fdt, simT, {
          speed: 15.2, runPh, heroStride: 6.15, grounded: true, vy: 0, face: 0,
          posture: 'stand', postureW: 0, walkMode: false, sprinting: true, dash: 0, atk: 0,
        }, null);
        assertObjectTreeFinite(avatar.root, `${modelId}:w40_sprint_${fps}fps#${f}`);
        assertShanksWave40Invariants(`w40_sprint_${fps}fps#${f}`);
        const fd = avatar.getPoseDebug();
        assert.ok(
          Number.isFinite(fd.minFootY) && fd.minFootY >= -0.028,
          `${modelId}: Sprint @${fps}fps minFootY must be >= -0.028m, got ${fd.minFootY.toFixed(4)}m`
        );
        multiFpsMinFootY = Math.min(multiFpsMinFootY, fd.minFootY);
      }
    }

    w40RigSummary[modelId] = {
      walkLean: walkLeanMean,
      runLean,
      runHead: runHeadPitch,
      sprintLean,
      sprintHead: sprintHeadPitch,
      minFootY: multiFpsMinFootY,
      coatDeflection: shanksCoatDeflection,
    };

    avatar.dispose();
    assert.equal(hostScene.children.length, 0, `${modelId}: Wave 40 Part 7 dispose() must detach root`);
  }

  console.log(
    `  PASS: Wave 40 Forward-Leaning Run/Sprint & Head Counter-Pitch (ALL 5 Anime Models): ` +
    all5HeroIds
      .map((id) => {
        const s = w40RigSummary[id];
        const extra = id === 'shanks-glb' ? `, coatBillow=${s.coatDeflection.toFixed(2)}rad, 31clips+1face+worldJointLock` : '';
        return `${id}[walk=${s.walkLean.toFixed(2)}, run=${s.runLean.toFixed(2)}/hd=${s.runHead.toFixed(2)}, sprint=${s.sprintLean.toFixed(2)}/hd=${s.sprintHead.toFixed(2)}, minFootY=${s.minFootY.toFixed(3)}m${extra}]`;
      })
      .join('; ') +
    `, 0 NaN.`
  );
}

/* ============================================================================
 * PART 8: WAVE 41 — MAPPA CEL V6 / OUTLINE V2 COMPILED SHADERS, 60Hz SUB-STEPPED
 *         ZERO-HITCH MOTION (25/30/60/120 FPS), HILLY LOCOMOTION PARITY &
 *         PASSIVE AURA / BALANCED BLACK FLASH VFX
 * ==========================================================================*/
console.log('--- PART 8: Wave 41 MAPPA Cel V6/Outline V2, 25/30/60/120 FPS Smoothness & Hilly Parity, Passive Aura & Black Flash ---');
{
  // 8A & 8B. All 4 Gojo & Sukuna Models:
  //   - poseDebug.shaderVersion === 'anime_hero_cel_v6', subStepped === true, outlineCount > 0
  //   - Compiled onBeforeCompile shader audit: anime_hero_cel_v6 + anime_ink_outline_v2 + live ShaderMaterials
  //     (0 raw pow(, 100% GLSL varying type match)
  //   - Zero-hitch floor-offset smoothness at 60 FPS across walk (2.85), run (10.8), sprint (15.2), dash (29.5):
  //     maxFloorDelta < 0.025m, minFootY >= -0.028m, run/sprint suspension peak > 0.054m, 0 NaN
  //   - 25 / 30 / 60 / 120 FPS sub-stepped trajectory parity (25 FPS tracks 60 FPS smoothly!)
  const w41HeroIds = ['gojo-glb', 'gojo-shinjuku-glb', 'sukuna-glb', 'sukuna-form2-glb'];
  const w41ModelSummary = {};
  let totalCelV6Compiled = 0;
  let totalOutlineV2Compiled = 0;
  let totalHeroShaderMats = 0;
  let totalHeroVaryings = 0;

  const verifyCompiledMaterial = (mat, label) => {
    const cacheKey = typeof mat.customProgramCacheKey === 'function' ? String(mat.customProgramCacheKey()) : '';
    if (cacheKey.startsWith('anime_hero_cel_v6_')) {
      const mockShader = {
        uniforms: {},
        vertexShader: THREE.ShaderLib.standard.vertexShader,
        fragmentShader: THREE.ShaderLib.standard.fragmentShader,
      };
      assert.equal(typeof mat.onBeforeCompile, 'function', `${label}: cel_v6 material missing onBeforeCompile`);
      mat.onBeforeCompile(mockShader);
      assert.equal(findAnyPowCalls(mockShader.vertexShader).length, 0, `${label} (${cacheKey}): cel_v6 vertexShader contains pow(`);
      assert.equal(findAnyPowCalls(mockShader.fragmentShader).length, 0, `${label} (${cacheKey}): cel_v6 fragmentShader contains pow(`);
      const vMap = parseGLSLVaryings(mockShader.vertexShader);
      const fMap = parseGLSLVaryings(mockShader.fragmentShader);
      for (const [vName, fType] of fMap.entries()) {
        if (vName.startsWith('vHero')) {
          assert.equal(vMap.get(vName), fType, `${label} (${cacheKey}): GLSL varying mismatch for ${vName}`);
          totalHeroVaryings++;
        }
      }
      totalCelV6Compiled++;
      return 'cel_v6';
    }
    if (cacheKey.startsWith('anime_ink_outline_v2_')) {
      const mockShader = {
        uniforms: {},
        vertexShader: THREE.ShaderLib.basic.vertexShader,
        fragmentShader: THREE.ShaderLib.basic.fragmentShader,
      };
      assert.equal(typeof mat.onBeforeCompile, 'function', `${label}: outline_v2 material missing onBeforeCompile`);
      mat.onBeforeCompile(mockShader);
      assert.equal(findAnyPowCalls(mockShader.vertexShader).length, 0, `${label} (${cacheKey}): outline_v2 vertexShader contains pow(`);
      assert.equal(findAnyPowCalls(mockShader.fragmentShader).length, 0, `${label} (${cacheKey}): outline_v2 fragmentShader contains pow(`);
      assert.match(mockShader.vertexShader, /olDistScale/, `${label} (${cacheKey}): outline_v2 missing distance-compensated extrusion`);
      totalOutlineV2Compiled++;
      return 'outline_v2';
    }
    if (mat.isShaderMaterial) {
      const vs = mat.vertexShader || '';
      const fsSrc = mat.fragmentShader || '';
      assert.equal(findAnyPowCalls(vs).length, 0, `${label}: ShaderMaterial vertexShader contains pow(`);
      assert.equal(findAnyPowCalls(fsSrc).length, 0, `${label}: ShaderMaterial fragmentShader contains pow(`);
      const vMap = parseGLSLVaryings(vs);
      const fMap = parseGLSLVaryings(fsSrc);
      for (const [vName, fType] of fMap.entries()) {
        assert.equal(vMap.get(vName), fType, `${label}: ShaderMaterial varying mismatch for ${vName}`);
        totalHeroVaryings++;
      }
      totalHeroShaderMats++;
      return 'shader';
    }
    return null;
  };

  for (const modelId of w41HeroIds) {
    const entry = CHARACTER_ROSTER.find((e) => e.id === modelId);
    assert.ok(entry, `Wave 41 Part 8: missing roster entry ${modelId}`);
    const avatar = await loadAvatarModel({ THREE, GLTFLoader: RealDiskGLTFLoader }, entry);
    const hostScene = new THREE.Scene();
    hostScene.add(avatar.root);

    // 8A. MAPPA anime_hero_cel_v6 + anime_ink_outline_v2 telemetry & compiled shader audit
    const dbg0 = avatar.getPoseDebug();
    assert.equal(
      dbg0.shaderVersion,
      'anime_hero_cel_v6',
      `${modelId}: poseDebug.shaderVersion must be 'anime_hero_cel_v6', got ${dbg0.shaderVersion}`
    );
    assert.equal(dbg0.subStepped, true, `${modelId}: poseDebug.subStepped must be true`);
    assert.ok(
      Number.isInteger(dbg0.outlineCount) && dbg0.outlineCount > 0,
      `${modelId}: poseDebug.outlineCount must be > 0, got ${dbg0.outlineCount}`
    );

    const seenMats = new Set();
    let modelCelCount = 0;
    let modelOutlineCount = 0;
    avatar.root.traverse((obj) => {
      const mats = Array.isArray(obj.material) ? obj.material : (obj.material ? [obj.material] : []);
      for (const mat of mats) {
        if (!mat || seenMats.has(mat)) continue;
        seenMats.add(mat);
        const kind = verifyCompiledMaterial(mat, `${modelId}:${obj.name || obj.type}`);
        if (kind === 'cel_v6') modelCelCount++;
        if (kind === 'outline_v2') modelOutlineCount++;
      }
    });
    assert.ok(modelCelCount >= 1, `${modelId}: expected >= 1 compiled anime_hero_cel_v6 material, got ${modelCelCount}`);
    assert.ok(modelOutlineCount >= 1, `${modelId}: expected >= 1 compiled anime_ink_outline_v2 material, got ${modelOutlineCount}`);

    // 8B. Zero-hitch 60Hz sub-stepped smoothness & floor-offset parity across 25 / 30 / 60 / 120 FPS
    const settleIdle = (fps, durSec = 1.0) => {
      const dt = 1 / fps;
      const steps = Math.round(durSec * fps);
      let t = 0;
      for (let i = 0; i < steps; i++) {
        t += dt;
        avatar.updateGLB(dt, t, {
          speed: 0, runPh: 0, heroStride: 2.0, grounded: true, vy: 0, face: 0,
          posture: 'stand', postureW: 0, walkMode: false, sprinting: false, dash: 0, dashDur: 0, atk: 0,
        }, null);
        assertObjectTreeFinite(avatar.root, `${modelId}:w41_settle_${fps}fps#${i}`);
      }
      return t;
    };

    // 60 FPS smoothness check across walk (2.85), run (10.8), sprint (15.2), dash (29.5)
    let t60 = settleIdle(60, 1.2);
    const dt60 = 1 / 60;
    let runPh60 = 0;
    const mode60Stats = {};

    const modes60 = [
      { name: 'walk',   speed: 2.85, stride: 2.00, walkMode: true,  sprinting: false, frames: 120, checkSusp: false },
      { name: 'run',    speed: 10.8, stride: 4.95, walkMode: false, sprinting: false, frames: 120, checkSusp: true  },
      { name: 'sprint', speed: 15.2, stride: 6.15, walkMode: false, sprinting: true,  frames: 120, checkSusp: true  },
    ];
    for (const m of modes60) {
      let peakFloorDelta = 0;
      let minFootY = Infinity;
      let peakFootY = -Infinity;
      for (let f = 0; f < m.frames; f++) {
        t60 += dt60;
        runPh60 += (Math.PI * 2 * m.speed * dt60) / m.stride;
        avatar.updateGLB(dt60, t60, {
          speed: m.speed, runPh: runPh60, heroStride: m.stride, grounded: true, vy: 0, face: 0,
          posture: 'stand', postureW: 0, walkMode: m.walkMode, sprinting: m.sprinting, dash: 0, dashDur: 0, atk: 0,
        }, null);
        assertObjectTreeFinite(avatar.root, `${modelId}:w41_60fps_${m.name}#${f}`);
        const d = avatar.getPoseDebug();
        assert.ok(
          Number.isFinite(d.maxFloorDelta) && Number.isFinite(d.minFootY) && Number.isFinite(d.groundOffsetY),
          `${modelId} 60fps ${m.name}#${f}: non-finite floor telemetry`
        );
        if (f >= 60) {
          peakFloorDelta = Math.max(peakFloorDelta, d.maxFloorDelta);
          minFootY = Math.min(minFootY, d.minFootY);
          peakFootY = Math.max(peakFootY, d.rootMinY);
        }
      }
      assert.ok(
        peakFloorDelta < 0.025,
        `${modelId} 60fps ${m.name}: maxFloorDelta must stay < 0.025m (no hard vertical snap!), got ${peakFloorDelta.toFixed(4)}m`
      );
      assert.ok(
        minFootY >= -0.028,
        `${modelId} 60fps ${m.name}: minFootY must be >= -0.028m, got ${minFootY.toFixed(4)}m`
      );
      if (m.checkSusp) {
        assert.ok(
          peakFootY > 0.054,
          `${modelId} 60fps ${m.name}: suspension peak must be > 0.054m, got ${peakFootY.toFixed(4)}m`
        );
      }
      mode60Stats[m.name] = { peakFloorDelta, minFootY, peakFootY };
    }

    // Dash (29.5 m/s, 0.21s) right out of sprint -> smooth floor offset (< 0.025m), minFootY >= -0.028m, 0 NaN
    {
      const dashDur = 0.21;
      const dashFrames = Math.ceil(dashDur * 60);
      let dashMaxFloorDelta = 0;
      let dashMinFootY = Infinity;
      for (let f = 0; f < dashFrames; f++) {
        t60 += dt60;
        const rem = Math.max(0.002, dashDur - f * dt60);
        const dp = 1 - rem / dashDur;
        const sp = 29.5 - (29.5 - 10.6) * dp;
        avatar.updateGLB(dt60, t60, {
          speed: sp, runPh: runPh60, heroStride: 6.15, grounded: true, vy: 0, face: 0,
          posture: 'stand', postureW: 0, walkMode: false, sprinting: false, dash: rem, dashDur, atk: 0,
        }, null);
        assertObjectTreeFinite(avatar.root, `${modelId}:w41_60fps_dash#${f}`);
        const d = avatar.getPoseDebug();
        assert.equal(d.dashPoseActive, true, `${modelId} 60fps dash#${f}: dashPoseActive must be true`);
        dashMaxFloorDelta = Math.max(dashMaxFloorDelta, d.maxFloorDelta);
        dashMinFootY = Math.min(dashMinFootY, d.minFootY);
      }
      assert.ok(
        dashMaxFloorDelta < 0.025,
        `${modelId} 60fps dash (29.5m/s): maxFloorDelta must stay < 0.025m, got ${dashMaxFloorDelta.toFixed(4)}m`
      );
      assert.ok(
        dashMinFootY >= -0.028,
        `${modelId} 60fps dash (29.5m/s): minFootY must be >= -0.028m, got ${dashMinFootY.toFixed(4)}m`
      );
      mode60Stats.dash = { peakFloorDelta: dashMaxFloorDelta, minFootY: dashMinFootY };
    }

    // Cross-FPS (25 / 30 / 60 / 120 FPS) synchronized trajectory comparison at exact 0.20s checkpoints
    // (0.20s is an exact integer multiple of 1/25, 1/30, 1/60, and 1/120!)
    const trajByFps = {};
    for (const fps of [25, 30, 60, 120]) {
      settleIdle(fps, 1.2);
      const dt = 1 / fps;
      const framesPer020 = Math.round(fps * 0.20); // 5, 6, 12, 24 exact
      let simT = 0;
      const samples = [];
      let minFootFps = Infinity;
      let runPeakFps = -Infinity;
      let sprintPeakFps = -Infinity;

      // 6 checkpoints (1.20s) of Run (10.8 m/s) + 6 checkpoints (1.20s) of Sprint (15.2 m/s)
      const stages = [
        { name: 'run',    speed: 10.8, stride: 4.95, sprinting: false, blocks: 6 },
        { name: 'sprint', speed: 15.2, stride: 6.15, sprinting: true,  blocks: 6 },
      ];
      let runPh = 0;
      for (const stg of stages) {
        const omega = (Math.PI * 2 * stg.speed) / stg.stride;
        for (let blk = 0; blk < stg.blocks; blk++) {
          for (let sub = 0; sub < framesPer020; sub++) {
            simT += dt;
            runPh += omega * dt;
            avatar.updateGLB(dt, simT, {
              speed: stg.speed, runPh, heroStride: stg.stride, grounded: true, vy: 0, face: 0,
              posture: 'stand', postureW: 0, walkMode: false, sprinting: stg.sprinting, dash: 0, dashDur: 0, atk: 0,
            }, null);
            assertObjectTreeFinite(avatar.root, `${modelId}:w41_${fps}fps_${stg.name}_b${blk}#${sub}`);
            const d = avatar.getPoseDebug();
            if (blk >= 2) {
              minFootFps = Math.min(minFootFps, d.minFootY);
              if (stg.name === 'run') runPeakFps = Math.max(runPeakFps, d.rootMinY);
              if (stg.name === 'sprint') sprintPeakFps = Math.max(sprintPeakFps, d.rootMinY);
            }
          }
          const cp = avatar.getPoseDebug();
          if (blk >= 2) {
            samples.push({
              stage: stg.name,
              blk,
              lean: cp.totalTorsoLean,
              floorY: cp.groundOffsetY,
              footY: cp.minFootY,
              spinePitch: cp.spinePitch,
            });
          }
        }
      }
      assert.ok(
        minFootFps >= -0.028,
        `${modelId} @${fps}fps run/sprint: minFootY must be >= -0.028m, got ${minFootFps.toFixed(4)}m`
      );
      assert.ok(
        runPeakFps > 0.054 && sprintPeakFps > 0.054,
        `${modelId} @${fps}fps: suspension peak must be > 0.054m (run=${runPeakFps.toFixed(4)}m, sprint=${sprintPeakFps.toFixed(4)}m)`
      );
      trajByFps[fps] = { samples, minFootFps, runPeakFps, sprintPeakFps };
    }

    // Verify 25 FPS sub-stepped trajectory tracks 60 FPS smoothly (and 30/120 FPS too!)
    const ref60 = trajByFps[60].samples;
    let max25vs60LeanErr = 0;
    let max25vs60FloorErr = 0;
    let max25vs60FootErr = 0;
    for (const cmpFps of [25, 30, 120]) {
      const cur = trajByFps[cmpFps].samples;
      assert.equal(cur.length, ref60.length, `${modelId} @${cmpFps}fps: checkpoint count mismatch`);
      for (let i = 0; i < ref60.length; i++) {
        const dLean = Math.abs(cur[i].lean - ref60[i].lean);
        const dFloor = Math.abs(cur[i].floorY - ref60[i].floorY);
        const dFoot = Math.abs(cur[i].footY - ref60[i].footY);
        assert.ok(
          dLean < 0.030,
          `${modelId} ${cmpFps}fps vs 60fps (${cur[i].stage}#${cur[i].blk}): totalTorsoLean diverged (${dLean.toFixed(4)} rad)`
        );
        assert.ok(
          dFloor < 0.020,
          `${modelId} ${cmpFps}fps vs 60fps (${cur[i].stage}#${cur[i].blk}): groundOffsetY diverged (${dFloor.toFixed(4)} m)`
        );
        assert.ok(
          dFoot < 0.055,
          `${modelId} ${cmpFps}fps vs 60fps (${cur[i].stage}#${cur[i].blk}): minFootY diverged (${dFoot.toFixed(4)} m)`
        );
        if (cmpFps === 25) {
          max25vs60LeanErr = Math.max(max25vs60LeanErr, dLean);
          max25vs60FloorErr = Math.max(max25vs60FloorErr, dFloor);
          max25vs60FootErr = Math.max(max25vs60FootErr, dFoot);
        }
      }
    }

    w41ModelSummary[modelId] = {
      celV6: modelCelCount,
      outlines: dbg0.outlineCount,
      maxFloorDelta60: Math.max(
        mode60Stats.walk.peakFloorDelta,
        mode60Stats.run.peakFloorDelta,
        mode60Stats.sprint.peakFloorDelta,
        mode60Stats.dash.peakFloorDelta
      ),
      minFootY60: Math.min(
        mode60Stats.walk.minFootY,
        mode60Stats.run.minFootY,
        mode60Stats.sprint.minFootY,
        mode60Stats.dash.minFootY
      ),
      runPeak60: mode60Stats.run.peakFootY,
      sprintPeak60: mode60Stats.sprint.peakFootY,
      err25vs60Floor: max25vs60FloorErr,
      err25vs60Lean: max25vs60LeanErr,
    };

    avatar.dispose();
    assert.equal(hostScene.children.length, 0, `${modelId}: Wave 41 Part 8 dispose() must detach root`);
  }

  console.log(
    `  PASS (Wave 41 MAPPA Cel V6/Outline V2 & 25/30/60/120 FPS Smoothness): ` +
    `cel_v6=${totalCelV6Compiled}, outline_v2=${totalOutlineV2Compiled}, shaderMats=${totalHeroShaderMats}, ` +
    `varyings=${totalHeroVaryings} (0 pow(); 100% matched); ` +
    w41HeroIds
      .map((id) => {
        const s = w41ModelSummary[id];
        return `${id}[outlines=${s.outlines}, maxFlΔ=${(s.maxFloorDelta60 * 1000).toFixed(1)}mm<25mm, minFoot=${s.minFootY60.toFixed(3)}m, susp=${s.runPeak60.toFixed(3)}/${s.sprintPeak60.toFixed(3)}m, 25vs60Δfl=${(s.err25vs60Floor * 1000).toFixed(1)}mm]`;
      })
      .join('; ') +
    `, 0 NaN.`
  );

  // 8C. Hilly-Terrain locomotion.js Parity at 25 / 30 / 60 / 120 FPS:
  //     0 airborne hiccups while running/sprinting/dashing over slopes, zero camera XZ lag, smooth FOV restore to 50.00°
  {
    const hillyHeightFn = (x, z) =>
      1.65 * Math.sin(x * 0.13) +
      1.45 * Math.cos(z * 0.11) +
      0.38 * Math.sin((x + z) * 0.34) +
      0.12 * Math.cos((x - z) * 0.72);

    const hillySummary = {};
    for (const profile of ['gojo', 'sukuna']) {
      hillySummary[profile] = {};
      for (const fps of [25, 30, 60, 120]) {
        const dt = 1 / fps;
        const hScene = new THREE.Scene();
        const hHero = createMockHero();
        hScene.add(hHero.root);
        const curAv = {
          kind: 'glb',
          entry: {
            id: profile === 'gojo' ? 'gojo-shinjuku-glb' : 'sukuna-glb',
            hideKaitoGear: true,
            winglessFlight: true,
            skillProfile: profile,
            combatStyle: 'brawler',
          },
          swordMount: new THREE.Group(),
          sayaMount: new THREE.Group(),
        };
        const hP = {
          pos: new THREE.Vector3(0, hillyHeightFn(0, 0), 0),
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
          atkDur: 0.24,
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
          exSkillStart: new THREE.Vector3(),
          exSkillEnd: new THREE.Vector3(),
          heroSkill: null,
          heroSkillT: 0,
          heroSkillDur: 0,
          heroSkillHitMask: 0,
          heroSkillStart: new THREE.Vector3(),
          heroSkillEnd: new THREE.Vector3(),
          heroSkillTarget: new THREE.Vector3(),
          heroProfile: profile,
          charId: curAv.entry.id,
          combatStyle: 'brawler',
          dash: 0,
          dashDur: 0,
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
          swordDrawn: false,
        };
        const hAP = {};
        const hKeys = {};
        const hCAM = {
          yaw: Math.PI,
          pitch: 0.34,
          dist: 5.5,
          distT: 5.5,
          look: new THREE.Vector3(0, hillyHeightFn(0, 0) + 1.22, 0),
        };
        const hS = { fov: 50, fovKick: true, cs: 1.0, shoulder: 0, shake: 1, charEye: 0 };
        const hG = { run: true, shake: 0 };
        const hCam = new THREE.PerspectiveCamera(50, 16 / 9, 0.1, 1000);
        const hSun = { position: new THREE.Vector3(), target: { position: new THREE.Vector3() } };
        const hSky = { position: new THREE.Vector3() };
        const hLookTgt = { position: new THREE.Vector3() };
        const hFaceSt = { blink: 0, expr: 'idle', shout: 0 };

        const hLoco = createLocomotionController({
          THREE,
          P: hP,
          hero: hHero,
          AP: hAP,
          WATER_Y: -20,
          heightAt: hillyHeightFn,
          groundY: hillyHeightFn,
          collideTrees: () => {},
          updateTerrain: () => {},
          keys: hKeys,
          CAM: hCAM,
          S: hS,
          G: hG,
          camera: hCam,
          sun: hSun,
          SUN_OFF: new THREE.Vector3(30, 50, 20),
          sky: hSky,
          nearestMon: () => null,
          vrmLookTarget: hLookTgt,
          getVRM: () => null,
          getAvatar: () => curAv,
          drawAnimeFace: () => {},
          faceState: hFaceSt,
          burst: () => {},
          onDash: () => {},
          toast: () => {},
          addHitStop: () => {},
          addShake: () => {},
        });

        let hClock = 0;
        let airHiccups = 0;
        let maxCamLagXZ = 0;
        let peakFov = 50;
        let maxFovStep = 0;
        let prevFov = 50;

        const stepHilly = (checkGrounded, label) => {
          hClock += dt;
          hP.st = 100;
          hLoco.updateMove(dt, hClock);
          hLoco.animateHero(dt, hClock);
          hLoco.syncVRM(dt, hClock);
          hLoco.updateCamera(dt);

          const visPos = hLoco.getVisPos();
          assert.ok(
            Number.isFinite(hP.pos.x) && Number.isFinite(hP.pos.y) && Number.isFinite(hP.pos.z) &&
            Number.isFinite(visPos.x) && Number.isFinite(visPos.y) && Number.isFinite(visPos.z) &&
            Number.isFinite(hCAM.look.x) && Number.isFinite(hCAM.look.y) && Number.isFinite(hCAM.look.z) &&
            Number.isFinite(hCam.position.x) && Number.isFinite(hCam.position.y) && Number.isFinite(hCam.position.z) &&
            Number.isFinite(hCam.fov),
            `Hilly ${profile}@${fps}fps (${label}): non-finite locomotion/camera state`
          );

          if (checkGrounded && !hP.grounded) airHiccups++;
          const camLagXZ = Math.hypot(hCAM.look.x - visPos.x, hCAM.look.z - visPos.z);
          maxCamLagXZ = Math.max(maxCamLagXZ, camLagXZ);
          peakFov = Math.max(peakFov, hCam.fov);
          maxFovStep = Math.max(maxFovStep, Math.abs(hCam.fov - prevFov));
          prevFov = hCam.fov;
        };

        // Warmup settle
        for (let f = 0; f < Math.ceil(0.3 * fps); f++) stepHilly(true, 'warmup');

        // Run over rolling hills (1.8s)
        hKeys.KeyW = true;
        hKeys.ShiftLeft = false;
        let runSp = 0;
        for (let f = 0; f < Math.round(1.8 * fps); f++) {
          stepHilly(true, `run#${f}`);
          if (f > Math.round(1.0 * fps)) runSp = Math.max(runSp, hP.speed);
        }
        assert.ok(runSp > 10.2, `Hilly ${profile}@${fps}fps: run speed expected > 10.2 m/s, got ${runSp.toFixed(2)}`);

        // Sprint over steep rolling slopes (1.8s)
        hKeys.ShiftLeft = true;
        let sprintSp = 0;
        for (let f = 0; f < Math.round(1.8 * fps); f++) {
          stepHilly(true, `sprint#${f}`);
          if (f > Math.round(1.0 * fps)) sprintSp = Math.max(sprintSp, hP.speed);
        }
        assert.ok(sprintSp > 14.5, `Hilly ${profile}@${fps}fps: sprint speed expected > 14.5 m/s, got ${sprintSp.toFixed(2)}`);

        // Sonic Dash (29.5 m/s) directly across hilly terrain crest/valley!
        hP.cd[1] = 0;
        hP.st = 100;
        assert.equal(hLoco.startDash(0, 1), true, `Hilly ${profile}@${fps}fps: startDash failed`);
        for (let f = 0; f < Math.round(0.65 * fps); f++) {
          stepHilly(true, `dash#${f}`);
        }

        // Release controls and verify smooth FOV restore strictly back to 50.00°
        hKeys.KeyW = false;
        hKeys.ShiftLeft = false;
        for (let f = 0; f < Math.round(2.6 * fps); f++) {
          stepHilly(true, `stop#${f}`);
        }

        assert.equal(
          airHiccups,
          0,
          `Hilly ${profile}@${fps}fps: expected 0 airborne hiccups over slopes, got ${airHiccups}`
        );
        assert.ok(
          maxCamLagXZ < 1e-4,
          `Hilly ${profile}@${fps}fps: expected zero camera XZ lag (<1e-4m), got ${maxCamLagXZ.toExponential(2)}m`
        );
        assert.ok(
          peakFov > 56.0,
          `Hilly ${profile}@${fps}fps: expected dynamic sprint/dash FOV surge > 56°, got ${peakFov.toFixed(2)}°`
        );
        assert.ok(
          Math.abs(hCam.fov - 50.0) < 0.01,
          `Hilly ${profile}@${fps}fps: FOV failed to restore cleanly to 50.00°, got ${hCam.fov.toFixed(4)}°`
        );
        assert.ok(
          hP.pos.z > 40.0,
          `Hilly ${profile}@${fps}fps: expected substantial hilly travel (>40m), got z=${hP.pos.z.toFixed(2)}m`
        );

        hillySummary[profile][fps] = {
          airHiccups,
          maxCamLagXZ,
          peakFov,
          restoredFov: hCam.fov,
          travelZ: hP.pos.z,
        };
      }

      // Cross-FPS travel parity across hilly slopes (25 vs 60 vs 120 FPS stay tightly aligned!)
      const z60 = hillySummary[profile][60].travelZ;
      for (const cmpFps of [25, 30, 120]) {
        const zCmp = hillySummary[profile][cmpFps].travelZ;
        const relErr = Math.abs(zCmp - z60) / Math.max(1, z60);
        assert.ok(
          relErr < 0.04,
          `Hilly ${profile}: ${cmpFps}fps travelZ (${zCmp.toFixed(2)}m) drifted > 4% from 60fps (${z60.toFixed(2)}m)`
        );
      }
    }

    console.log(
      `  PASS (Wave 41 Hilly-Terrain Locomotion Parity 25/30/60/120 FPS): ` +
      ['gojo', 'sukuna']
        .map((prof) => {
          const s25 = hillySummary[prof][25];
          const s60 = hillySummary[prof][60];
          const s120 = hillySummary[prof][120];
          return `${prof}[0 airHiccups, camLagXZ=${Math.max(s25.maxCamLagXZ, s60.maxCamLagXZ, s120.maxCamLagXZ).toExponential(1)}, ` +
            `FOV ${s60.peakFov.toFixed(1)}°->${s60.restoredFov.toFixed(2)}°, z25/60/120=${s25.travelZ.toFixed(1)}/${s60.travelZ.toFixed(1)}/${s120.travelZ.toFixed(1)}m]`;
        })
        .join('; ') +
      `, 0 NaN.`
    );
  }

  // 8D. Passive Aura & Balanced Black Flash VFX (anime_hero_skills.js):
  //     - updatePassiveAura runs cleanly for gojo & sukuna (0 NaN, lower-perimeter geometry <= 0.75m)
  //     - hides cleanly (0 DC) when posture !== 'stand' OR profile === null
  //     - Hit 3 Black Flash settles cleanly to 0 DC with 0 crescents / 0 ribbons / 0 sweep on brawlers
  {
    const paScene = new THREE.Scene();
    const paCam = new THREE.PerspectiveCamera(50, 16 / 9, 0.1, 1000);
    const paP = {
      pos: new THREE.Vector3(0, 0, 0),
      face: 0,
      speed: 0,
      posture: 'stand',
      flying: false,
      gliding: false,
      atk: 0,
      atkDur: 0.34,
      unarmedAtk: true,
      combatStyle: 'brawler',
      heroSkill: null,
      heroSkillT: 0,
    };
    const paFx = createAnimeHeroSkills({
      THREE,
      scene: paScene,
      camera: paCam,
      hero: createMockHero(),
      P: paP,
      groundY: () => 0,
      burst() {},
      addShake() {},
      addHitStop() {},
    });

    const passiveMesh = paScene.getObjectByName('animePassiveAura');
    const cresMesh = paScene.getObjectByName('animeCrescents');
    const ribMesh = paScene.getObjectByName('animeSlashRibbons');
    const sweepMesh = paScene.getObjectByName('animeWeaponSweep');
    const lightMesh = paScene.getObjectByName('animeLightning');
    const ringMesh = paScene.getObjectByName('animeRings');
    const mandMesh = paScene.getObjectByName('animeGroundMandalas');
    assert.ok(passiveMesh, 'Wave 41: must locate animePassiveAura mesh');
    assert.equal(typeof paFx.updatePassiveAura, 'function', 'Wave 41: createAnimeHeroSkills must expose updatePassiveAura');

    // Verify passive aura geometry stays strictly in lower perimeter (y <= 0.75m, zero face/torso clutter)
    passiveMesh.geometry.computeBoundingBox();
    const paBox = passiveMesh.geometry.boundingBox;
    assert.ok(
      paBox.min.y >= 0.0 && paBox.max.y <= 0.75,
      `animePassiveAura geometry must stay in lower perimeter [0, 0.75]m, got [${paBox.min.y.toFixed(3)}, ${paBox.max.y.toFixed(3)}]`
    );

    const dt = 1 / 60;
    let paT = 0;

    // Null profile (Kaito) from idle -> strictly 0 DC immediately!
    for (let f = 0; f < 10; f++) {
      paT += dt;
      paFx.updatePassiveAura(null, paP.pos, 0, dt, paT);
      paFx.update(dt, paT);
      const st = paFx.getActiveStats();
      assert.equal(passiveMesh.visible, false, `updatePassiveAura(null) f=${f}: passiveMesh must stay hidden`);
      assert.equal(st.drawCalls, 0, `updatePassiveAura(null) f=${f}: must stay 0 DC, got ${st.drawCalls}`);
      assert.equal(st.naNCount, 0, `updatePassiveAura(null) f=${f}: naNCount != 0`);
    }

    // Non-stand posture from idle -> strictly 0 DC immediately!
    for (const nonStand of ['sit', 'lie', 'sleep', 'crawl']) {
      paP.posture = nonStand;
      paT += dt;
      paFx.updatePassiveAura('gojo', paP.pos, 0, dt, paT);
      paFx.update(dt, paT);
      const st = paFx.getActiveStats();
      assert.equal(passiveMesh.visible, false, `updatePassiveAura posture=${nonStand}: must stay hidden`);
      assert.equal(st.drawCalls, 0, `updatePassiveAura posture=${nonStand}: must cost 0 DC, got ${st.drawCalls}`);
    }
    paP.posture = 'stand';

    // Active stand passive aura for Gojo & Sukuna -> visible, >= 1 DC, 0 NaN; then hide cleanly on posture !== stand & profile === null
    for (const prof of ['gojo', 'sukuna']) {
      paP.posture = 'stand';
      let sawVisible = false;
      for (let f = 0; f < 36; f++) {
        paT += dt;
        paP.pos.set(Math.sin(paT) * 0.5, 0, Math.cos(paT) * 0.5);
        paFx.updatePassiveAura(prof, paP.pos, paT * 0.4, dt, paT);
        paFx.update(dt, paT);
        assertObjectTreeFinite(paScene, `w41_passive_${prof}#${f}`);
        const st = paFx.getActiveStats();
        assert.equal(st.naNCount, 0, `w41 passive ${prof}#${f}: naNCount != 0`);
        if (passiveMesh.visible && st.drawCalls >= 1) sawVisible = true;
      }
      assert.equal(sawVisible, true, `updatePassiveAura(${prof}) while standing must show passive aura (>=1 DC)`);

      // Hide via posture !== 'stand' -> immediate mesh hide + 0 DC after ambient motes expire
      paP.posture = 'sit';
      paT += dt;
      paFx.updatePassiveAura(prof, paP.pos, 0, dt, paT);
      paFx.update(dt, paT);
      assert.equal(passiveMesh.visible, false, `updatePassiveAura(${prof}) posture=sit must immediately hide passiveAuraMesh`);
      for (let f = 0; f < 95; f++) {
        paT += dt;
        paFx.updatePassiveAura(prof, paP.pos, 0, dt, paT);
        paFx.update(dt, paT);
      }
      const afterSit = paFx.getActiveStats();
      assert.equal(afterSit.drawCalls, 0, `updatePassiveAura(${prof}) posture=sit must settle to 0 DC, got ${afterSit.drawCalls}`);
      assert.equal(afterSit.naNCount, 0, `updatePassiveAura(${prof}) posture=sit naNCount != 0`);

      // Re-activate while standing, then hide via profile === null -> immediate mesh hide + 0 DC after motes expire
      paP.posture = 'stand';
      for (let f = 0; f < 24; f++) {
        paT += dt;
        paFx.updatePassiveAura(prof, paP.pos, 0, dt, paT);
        paFx.update(dt, paT);
      }
      assert.equal(passiveMesh.visible, true, `updatePassiveAura(${prof}) re-enable while standing failed`);
      paT += dt;
      paFx.updatePassiveAura(null, paP.pos, 0, dt, paT);
      paFx.update(dt, paT);
      assert.equal(passiveMesh.visible, false, `updatePassiveAura(null) after ${prof} must immediately hide passiveAuraMesh`);
      for (let f = 0; f < 95; f++) {
        paT += dt;
        paFx.updatePassiveAura(null, paP.pos, 0, dt, paT);
        paFx.update(dt, paT);
      }
      const afterNull = paFx.getActiveStats();
      assert.equal(afterNull.drawCalls, 0, `updatePassiveAura(null) after ${prof} must settle to 0 DC, got ${afterNull.drawCalls}`);
      assert.equal(afterNull.naNCount, 0, `updatePassiveAura(null) after ${prof} naNCount != 0`);
    }

    // Balanced Hit 3 Black Flash VFX on Gojo F2 & Sukuna F1 brawlers:
    // 0 crescents, 0 ribbons, 0 sweep, >= 10 bolts, rings + mandala active, settles cleanly to 0 DC
    const bfBrawlerResults = [];
    for (const spec of [
      { profile: 'gojo',   charId: 'gojo-shinjuku-glb' },
      { profile: 'sukuna', charId: 'sukuna-glb' },
    ]) {
      paP.atk = 0.34;
      paP.atkDur = 0.34;
      paP.combatStyle = 'brawler';
      const ok = paFx.triggerHeroBasicFX(spec.profile, 3, new THREE.Vector3(0, 0, 0), 0.2, false, {
        combatStyle: 'brawler',
        charId: spec.charId,
      });
      assert.equal(ok, true, `Wave 41 Hit 3 Black Flash (${spec.charId}) must trigger cleanly`);

      let peakBolts = 0;
      let peakDC = 0;
      let sawRings = false;
      let sawMandala = false;
      for (let f = 0; f < 105; f++) {
        paT += dt;
        paP.atk = Math.max(0, paP.atk - dt);
        paFx.update(dt, paT);
        const st = paFx.getActiveStats();
        peakDC = Math.max(peakDC, st.drawCalls);
        assert.equal(st.naNCount, 0, `Wave 41 Black Flash (${spec.charId}) f=${f}: naNCount != 0`);
        assert.equal(st.cutsceneActive, false, `Wave 41 Black Flash (${spec.charId}) f=${f}: cutsceneActive must stay false`);
        assert.equal(st.worldFrozen, false, `Wave 41 Black Flash (${spec.charId}) f=${f}: worldFrozen must stay false`);
        assert.ok(st.drawCalls <= 22, `Wave 41 Black Flash (${spec.charId}) f=${f}: DC exceeded 22 (${st.drawCalls})`);
        assert.ok(!cresMesh.visible || cresMesh.count === 0, `Wave 41 Black Flash (${spec.charId}) f=${f}: brawler leaked crescents`);
        assert.ok(!ribMesh.visible || ribMesh.count === 0, `Wave 41 Black Flash (${spec.charId}) f=${f}: brawler leaked ribbons`);
        assert.equal(sweepMesh.visible, false, `Wave 41 Black Flash (${spec.charId}) f=${f}: brawler leaked sweep`);
        assertObjectTreeFinite(paScene, `w41_blackflash_${spec.charId}#${f}`);
        if (lightMesh.visible && lightMesh.count > 0) peakBolts = Math.max(peakBolts, lightMesh.count);
        if (ringMesh.visible && ringMesh.count > 0) sawRings = true;
        if (mandMesh.visible && mandMesh.count > 0) sawMandala = true;
      }
      assert.ok(peakBolts >= 10, `Wave 41 Black Flash (${spec.charId}): expected >= 10 bolts, got ${peakBolts}`);
      assert.equal(sawRings, true, `Wave 41 Black Flash (${spec.charId}): expected shockwave rings`);
      assert.equal(sawMandala, true, `Wave 41 Black Flash (${spec.charId}): expected ground mandala`);
      const settled = paFx.getActiveStats();
      assert.equal(settled.drawCalls, 0, `Wave 41 Black Flash (${spec.charId}): must settle to 0 DC, got ${settled.drawCalls}`);
      assert.equal(settled.visibleMeshes, 0, `Wave 41 Black Flash (${spec.charId}): must settle to 0 visibleMeshes`);
      bfBrawlerResults.push(`${spec.profile}(bolts=${peakBolts}, peakDC=${peakDC}/22, 0 cres/rib/sweep, settled=0DC)`);
    }

    paFx.dispose();
    assert.equal(paScene.children.length, 0, 'Wave 41 paFx.dispose() must leave 0 scene children');

    console.log(
      `  PASS (Wave 41 Passive Aura & Balanced Black Flash VFX): ` +
      `updatePassiveAura gojo+sukuna OK (lowerY=[${paBox.min.y.toFixed(2)},${paBox.max.y.toFixed(2)}]m, posture!=stand & profile=null -> 0 DC, 0 NaN); ` +
      `Black Flash Hit 3 [${bfBrawlerResults.join('; ')}], dispose=0 children.`
    );
  }
}

/* ============================================================================
 * PART 9: WAVE 42 — 6-HIT PUNCH + KICK CHOREOGRAPHY, INSTANT TELEPORTATION
 *         POSES, LOCOMOTION PHYSICS & VFX (ALL 4 GOJO & SUKUNA FORMS)
 * ==========================================================================*/
console.log('--- PART 9: Wave 42 6-Hit Punch+Kick Choreography, Teleportation Poses, Physics & VFX ---');
{
  const EXPECTED_STRIKE_KINDS = [
    'jab',
    'cross',
    'roundhouse_kick',
    'bf_punch',
    'jump_axe_kick',
    'bf_spin_kick',
  ];
  const EXPECTED_IS_KICK = [false, false, true, false, true, true];
  const EXPECTED_FX_STRIKE_KINDS = ['punch', 'punch', 'kick', 'bf_punch', 'kick', 'bf_kick'];

  // 9A. 6-Hit Punch + Kick Choreography & Teleportation Poses across ALL 4 Gojo & Sukuna forms
  {
    const w42FormIds = ['gojo-glb', 'gojo-shinjuku-glb', 'sukuna-glb', 'sukuna-form2-glb'];
    const w42PoseSummary = {};
    const _vA = new THREE.Vector3();
    const _vB = new THREE.Vector3();
    const _fistPos = new THREE.Vector3();

    for (const formId of w42FormIds) {
      const entry = CHARACTER_ROSTER.find((e) => e.id === formId);
      assert.ok(entry, `Wave 42 9A: missing roster entry ${formId}`);
      const avatar = await loadAvatarModel({ THREE, GLTFLoader: RealDiskGLTFLoader }, entry);
      const hostScene = new THREE.Scene();
      hostScene.add(avatar.root);

      const durs = entry.combatStyle === 'brawler'
        ? [0.19, 0.21, 0.28, 0.34, 0.30, 0.38]
        : [0.21, 0.23, 0.30, 0.36, 0.32, 0.40];
      const dt = 1 / 60;
      let simT = 0;

      // For Sukuna F2, collect kimono cuff & lower-hem edges to prove clean deformation across all 3 kicks
      let kimonoMesh = null;
      const kimonoCuffEdges = [];
      const kimonoHemEdges = [];
      if (formId === 'sukuna-form2-glb') {
        kimonoMesh = avatar.autoRig.skinnedMeshes.find((m) => m.material && m.material.name && m.material.name.endsWith('_ClothesA'));
        assert.ok(kimonoMesh, 'Wave 42 9A: sukuna-form2-glb missing _ClothesA kimono SkinnedMesh');
        const idxAttr = kimonoMesh.geometry.index;
        const posAttr = kimonoMesh.geometry.attributes.position;
        for (let i = 0; i < idxAttr.count; i++) {
          const u = idxAttr.getX(i);
          const v = idxAttr.getX(i % 3 === 2 ? i - 2 : i + 1);
          _vA.fromBufferAttribute(posAttr, u);
          _vB.fromBufferAttribute(posAttr, v);
          const rest = _vA.distanceTo(_vB);
          if (rest <= 1e-5) continue;
          if (Math.abs(_vA.x) > 0.27 && _vA.y > 0.94 && _vA.y < 1.16 && _vB.y < 1.21) {
            kimonoCuffEdges.push([u, v, rest]);
          } else if (_vA.y < 0.72 && _vB.y < 0.72 && kimonoHemEdges.length < 400) {
            kimonoHemEdges.push([u, v, rest]);
          }
        }
        assert.ok(kimonoCuffEdges.length > 100, 'Wave 42 9A: missing Sukuna F2 kimono cuff edges');
        assert.ok(kimonoHemEdges.length > 100, 'Wave 42 9A: missing Sukuna F2 kimono hem edges');
      }

      const settleNeutral = (frames = 24) => {
        for (let f = 0; f < frames; f++) {
          simT += dt;
          avatar.updateGLB(dt, simT, {
            speed: 0, runPh: 0, grounded: true, vy: 0, face: 0, posture: 'stand',
            atk: 0, atkDur: 0, dash: 0, heroSkill: null, heroSkillT: 0, heroSkillDur: 0,
            combatStyle: entry.combatStyle || null,
          }, null);
          assertObjectTreeFinite(avatar.root, `${formId}:w42_settle#${f}`);
        }
      };

      settleNeutral(24);
      let hit3FistZ = -Infinity;
      let hit4ApexFootY = -Infinity;
      let hit4LandFootY = Infinity;
      let hit5ApexFootY = -Infinity;
      let hit5LandFootY = Infinity;
      let maxKimonoCuffDelta = 0;
      let maxKimonoHemRatio = 0;
      let gojoF2Hit3Shout = false;
      let gojoF2Hit5Shout = false;

      for (let combo = 0; combo < 6; combo++) {
        settleNeutral(18);
        const atkDur = durs[combo];
        const totalSteps = Math.ceil(atkDur / dt);
        let sawExpectedKind = false;
        let peakMinFootY = -Infinity;

        for (let f = 1; f <= totalSteps; f++) {
          simT += dt;
          const elapsed = Math.min(atkDur, f * dt);
          const rem = Math.max(0.001, atkDur - elapsed);
          const au = elapsed / atkDur;
          avatar.updateGLB(dt, simT, {
            speed: 0.4, runPh: 0, grounded: true, vy: 0, face: 0, posture: 'stand',
            unarmedAtk: true, combo, atkDur, atk: rem,
            combatStyle: entry.combatStyle || null,
          }, null);
          assertObjectTreeFinite(avatar.root, `${formId}:w42_combo${combo}#${f}`);
          const d = avatar.getPoseDebug();
          assert.equal(
            d.strikeKind,
            EXPECTED_STRIKE_KINDS[combo],
            `${formId} combo ${combo} f=${f}: expected strikeKind='${EXPECTED_STRIKE_KINDS[combo]}', got '${d.strikeKind}'`
          );
          assert.equal(
            d.isKickHit,
            EXPECTED_IS_KICK[combo],
            `${formId} combo ${combo} f=${f}: expected isKickHit=${EXPECTED_IS_KICK[combo]}, got ${d.isKickHit}`
          );
          sawExpectedKind = true;
          assert.ok(Number.isFinite(d.minFootY), `${formId} combo ${combo} f=${f}: minFootY non-finite`);
          peakMinFootY = Math.max(peakMinFootY, d.minFootY);

          if (combo === 3 && Math.abs(au - 0.24) < 0.06) {
            avatar.root.updateMatrixWorld(true);
            if (avatar.autoRig && avatar.autoRig.rightHandTip) {
              avatar.autoRig.rightHandTip.getWorldPosition(_fistPos);
            } else {
              avatar.getWeaponTipWorldPos(_fistPos);
            }
            hit3FistZ = Math.max(hit3FistZ, _fistPos.z);
          }
          if (formId === 'gojo-shinjuku-glb' && combo === 3 && d.facialState === 'shout' && d.jawOpen > 0.05) {
            gojoF2Hit3Shout = true;
          }
          if (formId === 'gojo-shinjuku-glb' && combo === 5 && d.facialState === 'shout' && d.jawOpen > 0.05) {
            gojoF2Hit5Shout = true;
          }

          // Check Sukuna F2 kimono cuff & hem cleanliness on ALL 3 kicks (combo 2, 4, 5)
          if (kimonoMesh && EXPECTED_IS_KICK[combo] && f % 2 === 0) {
            assert.equal(kimonoMesh.visible, true, `sukuna-form2-glb kick ${combo} f=${f}: kimono hidden`);
            for (let ei = 0; ei < kimonoCuffEdges.length; ei++) {
              const [u, v, rest] = kimonoCuffEdges[ei];
              kimonoMesh.getVertexPosition(u, _vA);
              kimonoMesh.getVertexPosition(v, _vB);
              assert.ok(
                Number.isFinite(_vA.x) && Number.isFinite(_vA.y) && Number.isFinite(_vA.z) &&
                Number.isFinite(_vB.x) && Number.isFinite(_vB.y) && Number.isFinite(_vB.z),
                `sukuna-form2-glb kick ${combo} f=${f}: non-finite kimono cuff vertex`
              );
              const delta = _vA.distanceTo(_vB) - rest;
              maxKimonoCuffDelta = Math.max(maxKimonoCuffDelta, delta);
              assert.ok(delta < 0.09, `sukuna-form2-glb kick ${combo} f=${f}: kimono cuff stretched by ${delta.toFixed(4)}m`);
            }
            for (let ei = 0; ei < kimonoHemEdges.length; ei++) {
              const [u, v, rest] = kimonoHemEdges[ei];
              kimonoMesh.getVertexPosition(u, _vA);
              kimonoMesh.getVertexPosition(v, _vB);
              const ratio = _vA.distanceTo(_vB) / rest;
              maxKimonoHemRatio = Math.max(maxKimonoHemRatio, ratio);
              assert.ok(
                Number.isFinite(ratio) && ratio < 4.95,
                `sukuna-form2-glb kick ${combo} f=${f}: kimono hem over-stretched (ratio=${ratio.toFixed(2)})`
              );
            }
          }
        }
        assert.equal(sawExpectedKind, true, `${formId} combo ${combo}: never observed strike telemetry`);

        // Smooth grounded landing after Hits 4 & 5 jump kicks
        if (combo === 4 || combo === 5) {
          assert.ok(
            peakMinFootY > 0.08,
            `${formId} combo ${combo} (${EXPECTED_STRIKE_KINDS[combo]}): expected genuine airborne hop apexMinFootY > 0.08m, got ${peakMinFootY.toFixed(4)}m`
          );
          let prevFootY = avatar.getPoseDebug().minFootY;
          for (let lf = 0; lf < 14; lf++) {
            simT += dt;
            avatar.updateGLB(dt, simT, {
              speed: 0, runPh: 0, grounded: true, vy: 0, face: 0, posture: 'stand',
              atk: 0, atkDur: 0, combatStyle: entry.combatStyle || null,
            }, null);
            assertObjectTreeFinite(avatar.root, `${formId}:w42_land_c${combo}#${lf}`);
            const curFootY = avatar.getPoseDebug().minFootY;
            assert.ok(
              Number.isFinite(curFootY) && curFootY >= -0.045,
              `${formId} combo ${combo} land f=${lf}: foot clipped floor (${curFootY.toFixed(4)}m)`
            );
            assert.ok(
              Math.abs(curFootY - prevFootY) < 0.08,
              `${formId} combo ${combo} land f=${lf}: abrupt landing snap (${Math.abs(curFootY - prevFootY).toFixed(4)}m)`
            );
            prevFootY = curFootY;
          }
          const landedFootY = avatar.getPoseDebug().minFootY;
          assert.ok(
            Math.abs(landedFootY) < 0.05,
            `${formId} combo ${combo}: failed to settle smoothly grounded (|minFootY| < 0.05m), got ${landedFootY.toFixed(4)}m`
          );
          if (combo === 4) { hit4ApexFootY = peakMinFootY; hit4LandFootY = landedFootY; }
          if (combo === 5) { hit5ApexFootY = peakMinFootY; hit5LandFootY = landedFootY; }
        }
      }

      assert.ok(
        hit3FistZ > 0.44,
        `${formId} Hit 3 (bf_punch): straight fist extension must stay > 0.44m, got ${hit3FistZ.toFixed(3)}m`
      );
      if (formId === 'gojo-shinjuku-glb') {
        assert.equal(gojoF2Hit3Shout, true, 'gojo-shinjuku-glb: Hit 3 (bf_punch) must trigger facialState==="shout" with jawOpen > 0.05');
        assert.equal(gojoF2Hit5Shout, true, 'gojo-shinjuku-glb: Hit 5 (bf_spin_kick) must trigger facialState==="shout" with jawOpen > 0.05');
      }

      // Teleportation pose check on real GLB (gojo_teleport for Gojo F1/F2, sukuna_teleport for Sukuna F1/F2)
      settleNeutral(18);
      const tpSkillId = entry.skillProfile === 'gojo' ? 'gojo_teleport' : 'sukuna_teleport';
      const tpMeta = ANIME_HERO_SKILL_MAP[tpSkillId];
      let sawTpOrbsOn = false;
      let sawTpFocus = false;
      let sawTpSmirk = false;
      const tpFrames = Math.ceil(tpMeta.dur / dt);
      for (let f = 1; f <= tpFrames; f++) {
        simT += dt;
        const elapsed = Math.min(tpMeta.dur, f * dt);
        avatar.updateGLB(dt, simT, {
          speed: 0, runPh: 0, grounded: true, vy: 0, face: 0, posture: 'stand',
          heroSkill: tpSkillId, heroSkillT: Math.max(0.001, tpMeta.dur - elapsed), heroSkillDur: tpMeta.dur,
        }, null);
        assertObjectTreeFinite(avatar.root, `${formId}:${tpSkillId}#${f}`);
        const td = avatar.getPoseDebug();
        if (formId === 'gojo-shinjuku-glb') {
          assert.ok(td.kneeBendL >= -1e-6 && td.kneeBendR >= -1e-6, `gojo-shinjuku-glb:${tpSkillId} negative knee bend`);
          if (td.orbsVisible) sawTpOrbsOn = true;
          if (elapsed < tpMeta.freezeDur && td.facialState === 'focus') sawTpFocus = true;
          if (elapsed > tpMeta.freezeDur + 0.08 && td.facialState === 'smirk') sawTpSmirk = true;
        }
      }
      if (formId === 'gojo-shinjuku-glb') {
        assert.equal(sawTpOrbsOn, true, 'gojo-shinjuku-glb: gojo_teleport must activate spatial-fold palm orbs');
        assert.equal(sawTpFocus && sawTpSmirk, true, `gojo-shinjuku-glb: gojo_teleport must transition focus->smirk (focus=${sawTpFocus}, smirk=${sawTpSmirk})`);
        settleNeutral(40);
        assert.equal(avatar.getPoseDebug().orbsVisible, false, 'gojo-shinjuku-glb: orbsVisible must return to false after gojo_teleport');
      }

      w42PoseSummary[formId] = {
        hit3FistZ,
        hit4ApexFootY,
        hit4LandFootY,
        hit5ApexFootY,
        hit5LandFootY,
        maxKimonoCuffDelta,
        maxKimonoHemRatio,
      };

      avatar.dispose();
      assert.equal(hostScene.children.length, 0, `${formId}: Wave 42 9A dispose() must detach root`);
    }

    console.log(
      `  PASS (Wave 42 9A 6-Hit Punch+Kick & Teleport Poses — ALL 4 Forms): ` +
      w42FormIds
        .map((id) => {
          const s = w42PoseSummary[id];
          const extra = id === 'sukuna-form2-glb'
            ? `, kimonoCuffΔ=${(s.maxKimonoCuffDelta * 1000).toFixed(1)}mm, hemRatio=${s.maxKimonoHemRatio.toFixed(2)}`
            : (id === 'gojo-shinjuku-glb' ? ', shout(H3+H5)+tpOrbs+focus->smirk' : '');
          return `${id}[H3fistZ=${s.hit3FistZ.toFixed(2)}m, H4apex=${s.hit4ApexFootY.toFixed(2)}m->${s.hit4LandFootY.toFixed(3)}m, H5apex=${s.hit5ApexFootY.toFixed(2)}m->${s.hit5LandFootY.toFixed(3)}m${extra}]`;
        })
        .join('; ') +
      ', 0 NaN.'
    );
  }

  // 9B. Teleportation Pose & Camera Curves (sampleAnimeHeroPose & sampleHeroCutsceneCamera)
  {
    const tpCurveSummary = {};
    const camOut = {};
    const poseOut = {};
    for (const tpId of ['gojo_teleport', 'sukuna_teleport']) {
      const meta = ANIME_HERO_SKILL_MAP[tpId];
      assert.equal(meta.slot, 7, `${tpId}: slot must be 7`);
      assert.equal(meta.key, '6', `${tpId}: key must be '6'`);
      assert.equal(meta.dur, 0.95, `${tpId}: dur must be 0.95`);
      assert.ok(meta.freezeDur > 0 && meta.freezeDur < meta.dur, `${tpId}: freezeDur must satisfy 0 < freezeDur < dur`);
      for (let i = 0; i < meta.hitTimes.length; i++) {
        assert.ok(
          meta.hitTimes[i] > meta.freezeDur && meta.hitTimes[i] < meta.dur,
          `${tpId}: hitTimes[${i}]=${meta.hitTimes[i]} must be strictly after freezeDur (${meta.freezeDur})`
        );
      }

      const steps = 60;
      let prevPose = null;
      let prevCam = null;
      let maxCamDw = 0;
      let peakCamW = 0;
      let maxPoseStep = 0;
      let minDist = Infinity;
      let maxDist = -Infinity;

      for (let s = 1; s < steps; s++) {
        const u = s / steps;
        const pArg = { heroSkill: tpId, heroSkillT: meta.dur * (1 - u), heroSkillDur: meta.dur };
        const pRes = sampleAnimeHeroPose(pArg, u * meta.dur, poseOut);
        assert.equal(pRes.active, true, `${tpId} u=${u.toFixed(3)}: pose must be active`);
        for (const ch of AP_CHANNELS) {
          assert.ok(Number.isFinite(poseOut[ch]), `${tpId} pose AP.${ch} non-finite`);
        }
        assert.ok(
          poseOut.rKnee <= 1e-6 && poseOut.lKnee <= 1e-6,
          `${tpId} u=${u.toFixed(3)}: knees must be <= 0 (r=${poseOut.rKnee}, l=${poseOut.lKnee})`
        );
        if (prevPose) {
          const dPose = poseFeatureDistance(poseOut, prevPose);
          maxPoseStep = Math.max(maxPoseStep, dPose);
          assert.ok(dPose < 1.35, `${tpId} pose discontinuity at u=${u.toFixed(3)} (Δ=${dPose.toFixed(3)})`);
        }
        prevPose = { ...poseOut };

        const cRes = sampleHeroCutsceneCamera(pArg, u * meta.dur, camOut);
        assert.equal(cRes, camOut, `${tpId}: sampleHeroCutsceneCamera must be zero-GC`);
        assert.equal(cRes.active, true, `${tpId} u=${u.toFixed(3)}: cam must be active`);
        for (const fName of ['weight', 'yawOffset', 'pitchTarget', 'distTarget', 'lookHeight', 'fovAdd', 'roll']) {
          assert.ok(Number.isFinite(cRes[fName]), `${tpId} cam.${fName} non-finite`);
        }
        assert.ok(cRes.weight >= 0 && cRes.weight <= 0.35 + 1e-6, `${tpId}: cam weight exceeded 0.35 (${cRes.weight})`);
        peakCamW = Math.max(peakCamW, cRes.weight);
        minDist = Math.min(minDist, cRes.distTarget);
        maxDist = Math.max(maxDist, cRes.distTarget);
        if (prevCam) {
          const dW = Math.abs(cRes.weight - prevCam.weight);
          maxCamDw = Math.max(maxCamDw, dW);
          assert.ok(dW <= 0.35, `${tpId}: cam C2 maxΔw exceeded 0.35 (${dW})`);
          assert.ok(Math.abs(cRes.distTarget - prevCam.distTarget) < 0.75, `${tpId}: cam dist jump too abrupt`);
          assert.ok(Math.abs(cRes.fovAdd - prevCam.fovAdd) < 2.2, `${tpId}: cam fov jump too abrupt`);
        }
        prevCam = { ...cRes };
      }
      assert.ok(minDist < 3.8 && maxDist > 6.0, `${tpId}: expected zoom-in -> wide arrival sweep (${minDist.toFixed(2)}..${maxDist.toFixed(2)})`);
      tpCurveSummary[tpId] = { peakCamW, maxCamDw, maxPoseStep, minDist, maxDist };
    }
    console.log(
      `  PASS (Wave 42 9B Teleport Poses & C2 Camera Curves): ` +
      Object.entries(tpCurveSummary)
        .map(([id, s]) => `${id}[peakW=${s.peakCamW.toFixed(2)}<=0.35, maxΔw=${s.maxCamDw.toFixed(3)}, dist=${s.minDist.toFixed(2)}->${s.maxDist.toFixed(2)}m, maxPoseΔ=${s.maxPoseStep.toFixed(2)}]`)
        .join('; ') +
      ', rKnee/lKnee <= 0.'
    );
  }

  // 9C. Locomotion Instant Teleportation (Grounded + Flying Altitude Preserved + ArriveFace) & 6-Hit Lunges
  {
    const tpHeightFn = (x, z) => 0.45 * Math.sin(x * 0.12) + 0.35 * Math.cos(z * 0.14);
    const lScene = new THREE.Scene();
    const lHero = createMockHero();
    lScene.add(lHero.root);

    let activeAv = {
      kind: 'glb',
      entry: { id: 'gojo-shinjuku-glb', hideKaitoGear: true, winglessFlight: true, skillProfile: 'gojo', combatStyle: 'brawler' },
      swordMount: new THREE.Group(),
      sayaMount: new THREE.Group(),
    };
    const lP = {
      pos: new THREE.Vector3(0, tpHeightFn(0, 0), 0),
      vel: new THREE.Vector3(0, 0, 0),
      vy: 0,
      face: 0,
      faceT: 0,
      speed: 0,
      grounded: true,
      flying: false,
      flyAlt: 0,
      gliding: false,
      plunging: false,
      swimming: false,
      winglessFlight: true,
      dead: false,
      hp: 100,
      mhp: 100,
      st: 100,
      mst: 100,
      cd: new Array(11).fill(0),
      inv: 0,
      atk: 0,
      atkDur: 0.24,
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
      exSkillStart: new THREE.Vector3(),
      exSkillEnd: new THREE.Vector3(),
      heroSkill: null,
      heroSkillT: 0,
      heroSkillDur: 0,
      heroSkillHitMask: 0,
      heroSkillStart: new THREE.Vector3(),
      heroSkillEnd: new THREE.Vector3(),
      heroSkillTarget: new THREE.Vector3(),
      heroSkillArriveFace: 0,
      heroProfile: 'gojo',
      charId: 'gojo-shinjuku-glb',
      combatStyle: 'brawler',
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
      swordDrawn: false,
    };
    const lAP = {};
    const lKeys = {};
    const lCAM = {
      yaw: Math.PI,
      pitch: 0.34,
      dist: 5.5,
      distT: 5.5,
      look: new THREE.Vector3(0, tpHeightFn(0, 0) + 1.22, 0),
    };
    const lS = { fov: 50, fovKick: true, cs: 1.0, shoulder: 0, shake: 1, charEye: 0 };
    const lG = { run: true, shake: 0 };
    const lCam = new THREE.PerspectiveCamera(50, 16 / 9, 0.1, 1000);
    const lLoco = createLocomotionController({
      THREE,
      P: lP,
      hero: lHero,
      AP: lAP,
      WATER_Y: -20,
      heightAt: tpHeightFn,
      groundY: tpHeightFn,
      collideTrees: () => {},
      updateTerrain: () => {},
      keys: lKeys,
      CAM: lCAM,
      S: lS,
      G: lG,
      camera: lCam,
      sun: { position: new THREE.Vector3(), target: { position: new THREE.Vector3() } },
      SUN_OFF: new THREE.Vector3(30, 50, 20),
      sky: { position: new THREE.Vector3() },
      nearestMon: () => null,
      vrmLookTarget: { position: new THREE.Vector3() },
      getVRM: () => null,
      getAvatar: () => activeAv,
      drawAnimeFace: () => {},
      faceState: { blink: 0, expr: 'idle', shout: 0 },
      burst: () => {},
      onDash: () => {},
      toast: () => {},
      addHitStop: () => {},
      addShake: () => {},
    });

    let lClock = 0;
    const dt = 1 / 60;
    const stepLoco = () => {
      lClock += dt;
      // Match anime_open_world_rpg.html frame loop order: updateMove -> updateCombat timer tick -> animate/camera
      lLoco.updateMove(dt, lClock);
      if (lP.atk > 0) lP.atk = Math.max(0, lP.atk - dt);
      if (lP.heroSkill && lP.heroSkillT > 0) {
        lP.heroSkillT = Math.max(0, lP.heroSkillT - dt);
        if (lP.heroSkillT <= 0) {
          lP.heroSkill = null;
          lP.heroSkillDur = 0;
        }
      }
      lLoco.animateHero(dt, lClock);
      lLoco.syncVRM(dt, lClock);
      lLoco.updateCamera(dt);
      assert.ok(
        Number.isFinite(lP.pos.x) && Number.isFinite(lP.pos.y) && Number.isFinite(lP.pos.z) &&
        Number.isFinite(lP.face) && Number.isFinite(lCAM.look.x) && Number.isFinite(lCAM.look.y) && Number.isFinite(lCAM.look.z),
        'Wave 42 9C: non-finite locomotion/camera state'
      );
    };

    for (let f = 0; f < 15; f++) stepLoco();

    // Test BOTH gojo_teleport & sukuna_teleport on GROUNDED and FLYING states (plus repeat cast!)
    const tpCases = [
      { label: 'gojo_ground',   id: 'gojo_teleport',   profile: 'gojo',   flying: false, start: [0, 0],    end: [12, 16],  alt: 0,    arriveFace: 2.35 },
      { label: 'gojo_flying',   id: 'gojo_teleport',   profile: 'gojo',   flying: true,  start: [12, 16],  end: [-4, 28],  alt: 18.0, arriveFace: -1.15 },
      { label: 'sukuna_ground', id: 'sukuna_teleport', profile: 'sukuna', flying: false, start: [-4, 28],  end: [14, 10],  alt: 0,    arriveFace: -2.40 },
      { label: 'sukuna_flying', id: 'sukuna_teleport', profile: 'sukuna', flying: true,  start: [14, 10],  end: [26, -6],  alt: 22.5, arriveFace: 0.92 },
    ];
    for (const tc of tpCases) {
      const meta = ANIME_HERO_SKILL_MAP[tc.id];
      lP.heroProfile = tc.profile;
      lP.flying = tc.flying;
      lP.grounded = !tc.flying;
      const startY = tpHeightFn(tc.start[0], tc.start[1]) + tc.alt;
      const endGroundY = tpHeightFn(tc.end[0], tc.end[1]);
      // Deliberately give a slightly off-ground endY on grounded case to prove locomotion ground-clamps cleanly!
      const endY = tc.flying ? (endGroundY + tc.alt) : (endGroundY + 3.5);
      lP.pos.set(tc.start[0], startY, tc.start[1]);
      lP.vel.set(0, 0, 0);
      lP.face = lP.faceT = 0.25;
      lP.heroSkillStart.set(tc.start[0], startY, tc.start[1]);
      lP.heroSkillEnd.set(tc.end[0], endY, tc.end[1]);
      lP.heroSkillTarget.copy(lP.heroSkillEnd);
      lP.heroSkillArriveFace = tc.arriveFace;
      lP.heroSkill = tc.id;
      lP.heroSkillDur = meta.dur;
      lP.heroSkillT = meta.dur;

      let teleportFrameCount = 0;
      let prevAtEnd = false;
      const totalF = Math.ceil(meta.dur / dt) + 4;
      for (let f = 1; f <= totalF; f++) {
        stepLoco();
        const elapsed = f * dt;
        const distStart = Math.hypot(lP.pos.x - tc.start[0], lP.pos.z - tc.start[1]);
        const distEnd = Math.hypot(lP.pos.x - tc.end[0], lP.pos.z - tc.end[1]);
        if (elapsed < meta.freezeDur - 1e-4) {
          assert.ok(
            distStart < 1e-3,
            `${tc.label} f=${f} (t=${elapsed.toFixed(3)} < freezeDur=${meta.freezeDur}): hero moved before freezeDur (distStart=${distStart.toFixed(4)}m)`
          );
          assert.equal(lP.speed, 0, `${tc.label} f=${f}: speed must stay 0 during freeze`);
        } else if (elapsed >= meta.freezeDur + dt * 0.5 && lP.heroSkill) {
          assert.ok(
            distEnd < 1e-3,
            `${tc.label} f=${f} (t=${elapsed.toFixed(3)} >= freezeDur=${meta.freezeDur}): hero failed to teleport to heroSkillEnd (distEnd=${distEnd.toFixed(4)}m)`
          );
          if (!prevAtEnd) {
            teleportFrameCount++;
            prevAtEnd = true;
          }
          assert.ok(
            Math.abs(lP.face - tc.arriveFace) < 1e-4,
            `${tc.label} f=${f}: P.face did not orient to heroSkillArriveFace (${lP.face} vs ${tc.arriveFace})`
          );
          if (tc.flying) {
            assert.equal(lP.flying, true, `${tc.label}: P.flying must stay true after flying teleport`);
            assert.ok(
              Math.abs(lP.pos.y - endY) < 0.05,
              `${tc.label}: flying altitude not preserved (${lP.pos.y.toFixed(3)} vs ${endY.toFixed(3)})`
            );
          } else {
            assert.equal(lP.grounded, true, `${tc.label}: P.grounded must be true after grounded teleport`);
            assert.ok(
              Math.abs(lP.pos.y - endGroundY) < 1e-3,
              `${tc.label}: grounded teleport not terrain-clamped (${lP.pos.y.toFixed(3)} vs ground ${endGroundY.toFixed(3)})`
            );
          }
        }
      }
      assert.equal(teleportFrameCount, 1, `${tc.label}: must teleport strictly ONCE per cast, got ${teleportFrameCount}`);
      lP.flying = false;
      lP.grounded = true;
    }

    // 6-Hit Punch + Kick Step-In Lunge Verification (BOTH Brawler & JJK Standard, Hits 0..3 parity + Hits 4..5!)
    const lungeMetrics = {};
    for (const styleSpec of [
      { label: 'brawler', profile: 'gojo',   combatStyle: 'brawler', durs: [0.19, 0.21, 0.28, 0.34, 0.30, 0.38] },
      { label: 'jjk_std', profile: 'sukuna', combatStyle: null,      durs: [0.21, 0.23, 0.30, 0.36, 0.32, 0.40] },
    ]) {
      lP.heroProfile = styleSpec.profile;
      lP.combatStyle = styleSpec.combatStyle;
      lP.flying = false;
      lP.grounded = true;
      lP.face = lP.faceT = 0;
      lP.vel.set(0, 0, 0);
      lP.pos.set(0, tpHeightFn(0, 0), 0);
      for (let f = 0; f < 10; f++) stepLoco();

      const dists = [];
      for (let c = 0; c < 6; c++) {
        const sx = lP.pos.x;
        const sz = lP.pos.z;
        lP.combo = c;
        lP.atkDur = styleSpec.durs[c];
        lP.atk = lP.atkDur;
        lP.unarmedAtk = true;
        lP.hitDone = false;
        let prevX = lP.pos.x;
        let prevZ = lP.pos.z;
        const frames = Math.ceil(lP.atkDur / dt) + 2;
        for (let f = 0; f < frames; f++) {
          stepLoco();
          const stepD = Math.hypot(lP.pos.x - prevX, lP.pos.z - prevZ);
          assert.ok(Number.isFinite(stepD) && stepD < 0.32, `${styleSpec.label} hit ${c} f=${f}: abrupt lunge step (${stepD.toFixed(3)}m)`);
          prevX = lP.pos.x;
          prevZ = lP.pos.z;
        }
        const fwd = lP.pos.z - sz;
        const terrErr = Math.abs(lP.pos.y - tpHeightFn(lP.pos.x, lP.pos.z));
        assert.ok(
          Number.isFinite(fwd) && fwd > 0.35 && fwd < 1.80,
          `${styleSpec.label} hit ${c}: expected smooth forward lunge in (0.35, 1.80)m, got ${fwd.toFixed(3)}m`
        );
        assert.ok(terrErr < 0.25, `${styleSpec.label} hit ${c}: terrain clamp err=${terrErr.toFixed(3)}m`);
        dists.push(fwd);
      }
      // Verify Wave 38-41 Hits 0..3 monotonic closing lunge parity + Hit 5 strongest finisher reach!
      assert.ok(
        dists[0] < dists[1] && dists[1] < dists[2] && dists[2] < dists[3] && dists[5] > dists[4],
        `${styleSpec.label}: 6-hit lunge curve parity broken: [${dists.map((d) => d.toFixed(3)).join(', ')}]`
      );
      lungeMetrics[styleSpec.label] = dists;
    }

    console.log(
      `  PASS (Wave 42 9C Locomotion Teleport & 6-Hit Lunges): 4/4 teleport cases (Gojo+Sukuna grounded clamped & flying alt preserved, ` +
      `hold->1-shot teleport->arriveFace); brawler=[${lungeMetrics.brawler.map((d) => d.toFixed(2) + 'm').join(', ')}], ` +
      `jjk_std=[${lungeMetrics.jjk_std.map((d) => d.toFixed(2) + 'm').join(', ')}], 0 NaN.`
    );
  }

  // 9D. VFX Engine: gojo_teleport & sukuna_teleport (Departure Freeze -> Arrival Burst -> 0 DC + Dodge-Cancel Abort)
  //     AND All 24 (4 Forms × 6 Hits) triggerHeroBasicFX (lastStrikeKind, Brawler 0 cres/rib/sweep, Hit 5 14 BF Bolts -> 0 DC)
  {
    const w42Scene = new THREE.Scene();
    const w42Cam = new THREE.PerspectiveCamera(50, 16 / 9, 0.1, 1000);
    const w42P = {
      pos: new THREE.Vector3(0, 0, 0),
      face: 0,
      atk: 0,
      atkDur: 0.30,
      unarmedAtk: true,
      combatStyle: 'brawler',
      heroSkill: null,
      heroSkillT: 0,
      heroSkillDur: 0,
    };
    let w42BurstCnt = 0;
    const w42Fx = createAnimeHeroSkills({
      THREE,
      scene: w42Scene,
      camera: w42Cam,
      hero: createMockHero(),
      P: w42P,
      groundY: () => 0,
      burst(...args) {
        assert.equal(args.length, 7, `Wave 42 burst must receive 7 args, got ${args.length}`);
        for (let i = 0; i < 7; i++) {
          assert.ok(typeof args[i] === 'number' && Number.isFinite(args[i]), `Wave 42 burst arg[${i}] invalid`);
        }
        w42BurstCnt++;
      },
      addShake: () => {},
      addHitStop: () => {},
    });

    const cresMesh = w42Scene.getObjectByName('animeCrescents');
    const ribMesh = w42Scene.getObjectByName('animeSlashRibbons');
    const sweepMesh = w42Scene.getObjectByName('animeWeaponSweep');
    const lightMesh = w42Scene.getObjectByName('animeLightning');
    const ringMesh = w42Scene.getObjectByName('animeRings');
    const mandMesh = w42Scene.getObjectByName('animeGroundMandalas');
    const afterMesh = w42Scene.getObjectByName('animeAfterimages');
    assert.ok(
      cresMesh && ribMesh && sweepMesh && lightMesh && ringMesh && mandMesh && afterMesh,
      'Wave 42 9D: missing pooled VFX meshes'
    );

    const dt = 1 / 60;
    let fxT = 0;
    let tpPeakDC = 0;

    // 1) gojo_teleport & sukuna_teleport full lifecycle (departure freeze -> arrival burst -> 0 DC) + dodge-cancel abort
    for (const tpId of ['gojo_teleport', 'sukuna_teleport']) {
      const meta = ANIME_HERO_SKILL_MAP[tpId];
      const startPos = new THREE.Vector3(0, 0, 0);
      const destPos = new THREE.Vector3(0, 0, 18);
      w42P.pos.copy(startPos);
      w42P.heroSkill = tpId;
      w42P.heroSkillDur = meta.dur;
      w42P.heroSkillT = meta.dur;
      const burstBefore = w42BurstCnt;
      w42Fx.trigger(tpId, startPos, 0, destPos);

      assert.equal(w42Fx.isWorldFrozen(), true, `${tpId}: must freeze world during departure fold`);
      let sawDepDC = false;
      let sawArrivalBurst = false;
      let sawArrivalRings = false;
      let sawArrivalBolts = false;
      let sawArrivalAfterimages = false;
      let unfrozeAtExpectedTime = false;

      const freezeF = Math.floor(meta.freezeDur / dt);
      for (let f = 1; f <= Math.ceil((meta.dur + 1.2) / dt); f++) {
        fxT += dt;
        const elapsed = f * dt;
        if (elapsed < meta.dur) {
          w42P.heroSkillT = Math.max(0.001, meta.dur - elapsed);
          if (elapsed >= meta.freezeDur) w42P.pos.copy(destPos);
        } else {
          w42P.heroSkill = null;
          w42P.heroSkillT = 0;
        }
        w42Fx.update(dt, fxT);
        const st = w42Fx.getActiveStats();
        tpPeakDC = Math.max(tpPeakDC, st.drawCalls);
        assert.equal(st.naNCount, 0, `${tpId} f=${f}: naNCount != 0`);
        assert.ok(st.drawCalls <= 22, `${tpId} f=${f}: DC exceeded 22 (${st.drawCalls})`);
        assertObjectTreeFinite(w42Scene, `w42_${tpId}#${f}`);

        if (f < freezeF) {
          assert.equal(w42Fx.isWorldFrozen(), true, `${tpId} f=${f}: unfroze before freezeDur`);
          if (st.drawCalls > 0) sawDepDC = true;
        } else if (f >= freezeF + 2 && elapsed < meta.dur) {
          if (!w42Fx.isWorldFrozen()) unfrozeAtExpectedTime = true;
          if (w42BurstCnt > burstBefore) sawArrivalBurst = true;
          if (ringMesh.visible && ringMesh.count > 0) sawArrivalRings = true;
          if (lightMesh.visible && lightMesh.count > 0) sawArrivalBolts = true;
          if (afterMesh.visible && afterMesh.count > 0) sawArrivalAfterimages = true;
        }
      }
      assert.equal(sawDepDC, true, `${tpId}: expected active departure fold FX`);
      assert.equal(unfrozeAtExpectedTime, true, `${tpId}: must unfreeze right at freezeDur`);
      assert.equal(sawArrivalBurst && sawArrivalRings && sawArrivalBolts && sawArrivalAfterimages, true,
        `${tpId}: arrival burst incomplete (burst=${sawArrivalBurst}, rings=${sawArrivalRings}, bolts=${sawArrivalBolts}, after=${sawArrivalAfterimages})`
      );
      const settled = w42Fx.getActiveStats();
      assert.equal(settled.drawCalls, 0, `${tpId}: must settle cleanly to 0 DC, got ${settled.drawCalls}`);
      assert.equal(settled.visibleMeshes, 0, `${tpId}: must settle cleanly to 0 visibleMeshes`);

      // Dodge-cancel abort mid-freeze -> immediate unfreeze, NO arrival detonation burst, settles cleanly to 0 DC!
      w42P.pos.copy(startPos);
      w42P.heroSkill = tpId;
      w42P.heroSkillDur = meta.dur;
      w42P.heroSkillT = meta.dur;
      w42Fx.trigger(tpId, startPos, 0, destPos);
      const halfFreezeF = Math.max(2, Math.floor((meta.freezeDur * 0.45) / dt));
      for (let f = 1; f <= halfFreezeF; f++) {
        fxT += dt;
        w42P.heroSkillT = Math.max(0.01, meta.dur - f * dt);
        w42Fx.update(dt, fxT);
      }
      assert.equal(w42Fx.isWorldFrozen(), true, `${tpId}: must be frozen before dodge-cancel`);
      const burstsAtCancel = w42BurstCnt;
      // Player dodge-cancels mid-freeze
      w42P.heroSkill = null;
      w42P.heroSkillT = 0;
      w42P.heroSkillDur = 0;
      assert.equal(w42Fx.isWorldFrozen(), false, `${tpId}: dodge-cancel MUST immediately flip isWorldFrozen() to false`);
      for (let f = 0; f < 95; f++) {
        fxT += dt;
        w42Fx.update(dt, fxT);
        assert.equal(w42Fx.getActiveStats().naNCount, 0, `${tpId} cancel settle f=${f}: naNCount != 0`);
      }
      assert.equal(w42BurstCnt, burstsAtCancel, `${tpId}: dodge-canceled teleport must NOT fire arrival burst!`);
      assert.equal(w42Fx.getActiveStats().drawCalls, 0, `${tpId}: dodge-canceled teleport must settle to 0 DC`);
    }

    // 2) All 24 (4 Forms × 6 Hits) triggerHeroBasicFX: accurate lastStrikeKind, brawler 0 cres/rib/sweep, Hit 5 14 BF bolts -> 0 DC
    const w42Forms = [
      { label: 'gojo_f1_std',     profile: 'gojo',   combatStyle: 'standard', charId: 'gojo-glb' },
      { label: 'gojo_f2_brawler', profile: 'gojo',   combatStyle: 'brawler',  charId: 'gojo-shinjuku-glb' },
      { label: 'sukuna_f1_brawl', profile: 'sukuna', combatStyle: 'brawler',  charId: 'sukuna-glb' },
      { label: 'sukuna_f2_std',   profile: 'sukuna', combatStyle: 'standard', charId: 'sukuna-form2-glb' },
    ];
    let total24Passed = 0;
    let minHit5Bolts = Infinity;
    let basic24PeakDC = 0;

    for (const form of w42Forms) {
      const isBrawler = form.combatStyle === 'brawler';
      const durs = isBrawler
        ? [0.19, 0.21, 0.28, 0.34, 0.30, 0.38]
        : [0.21, 0.23, 0.30, 0.36, 0.32, 0.40];
      for (let ci = 0; ci < 6; ci++) {
        w42P.combatStyle = form.combatStyle;
        w42P.atk = durs[ci];
        w42P.atkDur = durs[ci];
        const ok = w42Fx.triggerHeroBasicFX(form.profile, ci, new THREE.Vector3(0, 0, 0), ci * 0.2, false, {
          combatStyle: form.combatStyle,
          charId: form.charId,
        });
        assert.equal(ok, true, `${form.label} hit ${ci}: triggerHeroBasicFX returned false`);
        const st0 = w42Fx.getActiveStats();
        assert.equal(
          st0.lastStrikeKind,
          EXPECTED_FX_STRIKE_KINDS[ci],
          `${form.label} hit ${ci}: expected lastStrikeKind='${EXPECTED_FX_STRIKE_KINDS[ci]}', got '${st0.lastStrikeKind}'`
        );
        assert.equal(st0.lastBasicStyle, form.combatStyle, `${form.label} hit ${ci}: lastBasicStyle mismatch`);

        let peakBolts = 0;
        let sawRings = false;
        let sawMandala = false;
        for (let f = 0; f < 105; f++) {
          fxT += dt;
          w42P.atk = Math.max(0, w42P.atk - dt);
          w42Fx.update(dt, fxT);
          const st = w42Fx.getActiveStats();
          basic24PeakDC = Math.max(basic24PeakDC, st.drawCalls);
          assert.equal(st.naNCount, 0, `${form.label} hit ${ci} f=${f}: naNCount != 0`);
          assert.equal(st.cutsceneActive, false, `${form.label} hit ${ci} f=${f}: cutsceneActive locked`);
          assert.equal(st.worldFrozen, false, `${form.label} hit ${ci} f=${f}: worldFrozen locked`);
          assert.ok(st.drawCalls <= 22, `${form.label} hit ${ci} f=${f}: DC exceeded 22 (${st.drawCalls})`);
          assertObjectTreeFinite(w42Scene, `w42_basic_${form.label}_h${ci}#${f}`);

          if (isBrawler) {
            assert.ok(!cresMesh.visible || cresMesh.count === 0, `${form.label} hit ${ci} f=${f}: brawler spawned crescents (${cresMesh.count})`);
            assert.ok(!ribMesh.visible || ribMesh.count === 0, `${form.label} hit ${ci} f=${f}: brawler spawned ribbons (${ribMesh.count})`);
            assert.equal(sweepMesh.visible, false, `${form.label} hit ${ci} f=${f}: brawler leaked animeWeaponSweep`);
          }
          if (lightMesh.visible && lightMesh.count > 0) peakBolts = Math.max(peakBolts, lightMesh.count);
          if (ringMesh.visible && ringMesh.count > 0) sawRings = true;
          if (mandMesh.visible && mandMesh.count > 0) sawMandala = true;
        }
        assert.equal(sawRings, true, `${form.label} hit ${ci}: expected shockwave rings`);
        if (ci === 5) {
          assert.equal(
            peakBolts,
            14,
            `${form.label} Hit 5 (bf_kick): expected exactly 14 Black Flash lightning bolts, got ${peakBolts}`
          );
          assert.equal(sawMandala, true, `${form.label} Hit 5 (bf_kick): expected flat ground tremor mandala`);
          minHit5Bolts = Math.min(minHit5Bolts, peakBolts);
        }
        const settled = w42Fx.getActiveStats();
        assert.equal(settled.drawCalls, 0, `${form.label} hit ${ci}: must settle to 0 DC, got ${settled.drawCalls}`);
        assert.equal(settled.visibleMeshes, 0, `${form.label} hit ${ci}: must settle to 0 visibleMeshes`);
        total24Passed++;
      }
    }

    w42Fx.clear();
    assert.equal(w42Fx.getActiveStats().lastStrikeKind, null, 'clear() must reset lastStrikeKind to null');
    w42Fx.dispose();
    assert.equal(w42Scene.children.length, 0, 'Wave 42 w42Fx.dispose() must leave 0 scene children');

    console.log(
      `  PASS (Wave 42 9D Teleport & 24-Hit Kick/Punch VFX): gojo_teleport + sukuna_teleport ` +
      `(freeze->arrival burst->0 DC + dodge-cancel abort, peakDC=${tpPeakDC}/22); ` +
      `${total24Passed}/24 4-form×6-hit triggerHeroBasicFX verified (lastStrikeKind exact, brawlers 0 cres/rib/sweep, ` +
      `Hit 5 Black Flash bolts=${minHit5Bolts}, peakDC=${basic24PeakDC}/22, settled=0 DC, dispose=0 children).`
    );
  }
}

/* ============================================================================
 * PART 10: WAVE 48 — YOUNG GOJO SATORU (HOÀI NGỌC) & SON GOKU (DBSZ)
 *          REAL-GLB RIGS, MATERIAL TRAPS, SECONDARY PHYSICS & 12-SKILL SUITE
 * ==========================================================================*/
console.log('--- PART 10: Wave 48 Young Gojo & Son Goku Real-GLB Rigs + 12-Skill Verification Suite ---');
{
  const youngGojoEntry = CHARACTER_ROSTER.find((e) => e.id === 'young-gojo-glb');
  const gokuEntry = CHARACTER_ROSTER.find((e) => e.id === 'goku-glb');
  assert.ok(youngGojoEntry && gokuEntry, 'Wave 48 Part 10: missing young-gojo-glb or goku-glb in CHARACTER_ROSTER');

  const computeSkinnedBounds = (root, model) => {
    root.updateMatrixWorld(true);
    let minY = Infinity;
    let maxY = -Infinity;
    const v = new THREE.Vector3();
    model.traverse((obj) => {
      if (!obj || !obj.isMesh || !obj.visible) return;
      if (obj.userData && (obj.userData.isAnimeOutline || obj.userData.isAnimeAccent)) return;
      const posAttr = obj.geometry && obj.geometry.attributes && obj.geometry.attributes.position;
      if (!posAttr) return;
      if (obj.isSkinnedMesh && obj.skeleton && typeof obj.skeleton.update === 'function') {
        obj.skeleton.update();
      }
      const stride = posAttr.count > 8000 ? 4 : 2;
      for (let i = 0; i < posAttr.count; i += stride) {
        v.fromBufferAttribute(posAttr, i);
        if (obj.isSkinnedMesh && typeof obj.applyBoneTransform === 'function') {
          obj.applyBoneTransform(i, v);
        }
        v.applyMatrix4(obj.matrixWorld);
        if (Number.isFinite(v.y)) {
          if (v.y < minY) minY = v.y;
          if (v.y > maxY) maxY = v.y;
        }
      }
    });
    return { minY, maxY, height: maxY - minY };
  };

  // 10A. Real GLB Verification — Young Gojo Satoru (models/young_gojo_satoru_-_jujutsu_kaisen_ridho.mnf.glb)
  {
    const handle = await loadAvatarModel({ THREE, GLTFLoader: RealDiskGLTFLoader }, youngGojoEntry);
    const hostScene = new THREE.Scene();
    hostScene.add(handle.root);

    assert.equal(handle.kind, 'glb', 'young-gojo-glb: expected kind === glb');
    assert.ok(handle.youngGojoRig, 'young-gojo-glb: expected handle.youngGojoRig controller');
    assert.equal(handle.youngGojoRig.bones.length, 67, `young-gojo-glb: expected 67 bones, got ${handle.youngGojoRig.bones.length}`);

    const dbg0 = handle.getPoseDebug();
    assert.equal(dbg0.rigType, 'youngGojo', `young-gojo-glb: expected rigType='youngGojo', got '${dbg0.rigType}'`);
    assert.equal(dbg0.combatStyle, 'brawler', 'young-gojo-glb: combatStyle must be brawler');
    assert.equal(dbg0.hasOutline, true, 'young-gojo-glb: hasOutline must be true');
    assert.equal(dbg0.hasAccentFX, true, 'young-gojo-glb: hasAccentFX must be true');
    assert.equal(dbg0.facialRigActive, true, 'young-gojo-glb: facialRigActive must be true');

    // Upright height ~1.90m & grounded minY within ±0.05m
    const bounds0 = computeSkinnedBounds(handle.root, handle.model);
    assert.ok(
      Math.abs(bounds0.height - 1.90) <= 0.08,
      `young-gojo-glb: expected upright height ~1.90m (±0.08m), got ${bounds0.height.toFixed(4)}m`
    );
    assert.ok(
      Math.abs(bounds0.minY) <= 0.05 && Math.abs(dbg0.minFootY) <= 0.05,
      `young-gojo-glb: expected grounded minY within ±0.05m, got bounds.minY=${bounds0.minY.toFixed(4)}, dbg.minFootY=${dbg0.minFootY.toFixed(4)}`
    );

    // Facing +Z & upright skeleton
    handle.root.updateMatrixWorld(true);
    const yHead = new THREE.Vector3();
    const yHips = new THREE.Vector3();
    const yShL = new THREE.Vector3();
    const yShR = new THREE.Vector3();
    handle.hb.head.getWorldPosition(yHead);
    handle.hb.hips.getWorldPosition(yHips);
    handle.hb.leftUpperArm.getWorldPosition(yShL);
    handle.hb.rightUpperArm.getWorldPosition(yShR);
    assert.ok(yHead.y > 1.50 && yHips.y > 0.78 && yHead.y > yHips.y + 0.50, `young-gojo-glb: upright check failed (headY=${yHead.y}, hipsY=${yHips.y})`);
    assert.ok(yShL.x > yShR.x + 0.12, `young-gojo-glb: +Z facing check failed (leftX=${yShL.x}, rightX=${yShR.x})`);

    // CRITICAL TRAP 1 FIX: hand.L/R reparented under lower_arm.L/R & foot.L/R reparented under lower_leg.L/R!
    assert.ok(handle.hb.leftHand && handle.hb.leftLowerArm, 'young-gojo-glb: missing leftHand/leftLowerArm');
    assert.ok(handle.hb.rightHand && handle.hb.rightLowerArm, 'young-gojo-glb: missing rightHand/rightLowerArm');
    assert.ok(handle.hb.leftFoot && handle.hb.leftLowerLeg, 'young-gojo-glb: missing leftFoot/leftLowerLeg');
    assert.ok(handle.hb.rightFoot && handle.hb.rightLowerLeg, 'young-gojo-glb: missing rightFoot/rightLowerLeg');
    assert.equal(handle.hb.leftHand.parent, handle.hb.leftLowerArm, `young-gojo-glb: hand.L must be reparented under lower_arm.L (parent=${handle.hb.leftHand.parent?.name})`);
    assert.equal(handle.hb.rightHand.parent, handle.hb.rightLowerArm, `young-gojo-glb: hand.R must be reparented under lower_arm.R (parent=${handle.hb.rightHand.parent?.name})`);
    assert.equal(handle.hb.leftFoot.parent, handle.hb.leftLowerLeg, `young-gojo-glb: foot.L must be reparented under lower_leg.L (parent=${handle.hb.leftFoot.parent?.name})`);
    assert.equal(handle.hb.rightFoot.parent, handle.hb.rightLowerLeg, `young-gojo-glb: foot.R must be reparented under lower_leg.R (parent=${handle.hb.rightFoot.parent?.name})`);
    assert.match(handle.hb.leftLowerArm.name, /lower_arm\.?l/i, `young-gojo-glb: unexpected leftLowerArm name ${handle.hb.leftLowerArm.name}`);
    assert.match(handle.hb.rightLowerArm.name, /lower_arm\.?r/i, `young-gojo-glb: unexpected rightLowerArm name ${handle.hb.rightLowerArm.name}`);
    assert.match(handle.hb.leftLowerLeg.name, /lower_leg\.?l/i, `young-gojo-glb: unexpected leftLowerLeg name ${handle.hb.leftLowerLeg.name}`);
    assert.match(handle.hb.rightLowerLeg.name, /lower_leg\.?r/i, `young-gojo-glb: unexpected rightLowerLeg name ${handle.hb.rightLowerLeg.name}`);

    // CRITICAL MATERIAL TRAPS FIX: Glasses depthWrite===false & _skipAnimeOutline===true + all KHR_materials_unlit upgraded!
    let foundGlassesMat = null;
    let glassesMesh = null;
    let upgradedStdCount = 0;
    handle.model.traverse((obj) => {
      if (!obj || !obj.isMesh || obj.userData?.isAnimeOutline || obj.userData?.isAnimeAccent) return;
      const mats = Array.isArray(obj.material) ? obj.material : (obj.material ? [obj.material] : []);
      for (const m of mats) {
        if (!m) continue;
        if (m.isMeshStandardMaterial) upgradedStdCount++;
        if (String(m.name || '').toLowerCase().includes('glasses')) {
          foundGlassesMat = m;
          glassesMesh = obj;
        }
      }
    });
    assert.ok(foundGlassesMat && glassesMesh, 'young-gojo-glb: must locate Glasses mesh/material');
    assert.equal(foundGlassesMat.depthWrite, false, 'young-gojo-glb: Glasses must have depthWrite === false');
    assert.equal(foundGlassesMat.userData?._skipAnimeOutline, true, 'young-gojo-glb: Glasses must have userData._skipAnimeOutline === true');
    assert.equal(foundGlassesMat.userData?._skipAnimeCel, true, 'young-gojo-glb: Glasses must have userData._skipAnimeCel === true');
    assert.equal(glassesMesh.castShadow, false, 'young-gojo-glb: Glasses mesh must have castShadow === false');
    assert.ok(upgradedStdCount >= 4, `young-gojo-glb: expected all 4 KHR_materials_unlit materials upgraded to MeshStandardMaterial, got ${upgradedStdCount}`);

    // Record rest forearm-to-hand distance to verify zero detachment across animation
    const vArm = new THREE.Vector3();
    const vHand = new THREE.Vector3();
    handle.hb.rightLowerArm.getWorldPosition(vArm);
    handle.hb.rightHand.getWorldPosition(vHand);
    const restForearmLen = vArm.distanceTo(vHand);

    // Eyelid blink + locomotion + 6-hit combat + honoredOne + all 6 ygojo_* skills + 4 preview poses with 0 NaN
    const dt = 1 / 60;
    let simT = 0;
    let maxBlinkSeen = 0;
    let blinkSawOpen = false;
    let blinkSawPeak = false;
    let maxForearmDrift = 0;

    // Natural eyelid blink cycle in idle (step 3.8s = 228 frames)
    for (let f = 0; f < 228; f++) {
      simT += dt;
      handle.updateGLB(dt, simT, {
        speed: 0, runPh: 0, grounded: true, vy: 0, face: 0, posture: 'stand', postureW: 0,
      }, null);
      assertObjectTreeFinite(handle.root, `young-gojo-glb:blink#${f}`);
      const d = handle.getPoseDebug();
      assert.ok(Number.isFinite(d.blinkWeight) && d.blinkWeight >= 0 && d.blinkWeight <= 1.0001, `young-gojo-glb: invalid blinkWeight ${d.blinkWeight}`);
      maxBlinkSeen = Math.max(maxBlinkSeen, d.blinkWeight);
      if (d.blinkWeight < 0.12) blinkSawOpen = true;
      if (blinkSawOpen && d.blinkWeight > 0.35) blinkSawPeak = true;
    }
    assert.equal(blinkSawOpen && blinkSawPeak, true, `young-gojo-glb: expected live eyelid blink cycle (maxBlink=${maxBlinkSeen.toFixed(3)})`);

    // Locomotion, 6-hit combat, postures, wingless levitation & honoredOne mode
    const yStates = [
      { name: 'walk',       frames: 24, P: { speed: 2.55, runPh: 0, grounded: true, vy: 0, face: 0, posture: 'stand', walkMode: true } },
      { name: 'run',        frames: 24, P: { speed: 7.8,  runPh: 0, grounded: true, vy: 0, face: 0, posture: 'stand' } },
      { name: 'sprint',     frames: 24, P: { speed: 10.8, runPh: 0, grounded: true, vy: 0, face: 0, posture: 'stand', sprinting: true } },
      { name: 'jump',       frames: 18, P: { speed: 4.0,  runPh: 0, grounded: false, vy: 6.5, face: 0.2, posture: 'stand' } },
      { name: 'sit',        frames: 20, P: { speed: 0,    runPh: 0, grounded: true, vy: 0, face: 0, posture: 'sit', postureW: 1 } },
      { name: 'levitate',   frames: 20, P: { speed: 8.0,  runPh: 0, grounded: false, vy: 1.0, face: 0, posture: 'stand', flying: true, honoredOne: true } },
      { name: 'hit0',       frames: 12, P: { speed: 0.8,  grounded: true, vy: 0, face: 0, posture: 'stand', atk: 0.19, atkDur: 0.19, combo: 0, unarmedAtk: true, combatStyle: 'brawler' } },
      { name: 'hit3',       frames: 16, P: { speed: 0.8,  grounded: true, vy: 0, face: 0, posture: 'stand', atk: 0.34, atkDur: 0.34, combo: 3, unarmedAtk: true, combatStyle: 'brawler' } },
      { name: 'hit5_kick',  frames: 18, P: { speed: 0.8,  grounded: true, vy: 0, face: 0, posture: 'stand', atk: 0.38, atkDur: 0.38, combo: 5, unarmedAtk: true, combatStyle: 'brawler' } },
    ];
    for (const st of yStates) {
      const p = { ...st.P };
      for (let f = 0; f < st.frames; f++) {
        simT += dt;
        if (st.name === 'walk') p.runPh += dt * 6.2;
        if (st.name === 'run' || st.name === 'sprint') p.runPh += dt * 12.2;
        if (st.name === 'jump') p.vy -= 18 * dt;
        if (p.atk > 0) p.atk = Math.max(0.01, p.atk - dt);
        handle.updateGLB(dt, simT, p, null);
        assertObjectTreeFinite(handle.root, `young-gojo-glb:${st.name}#${f}`);
        handle.hb.rightLowerArm.getWorldPosition(vArm);
        handle.hb.rightHand.getWorldPosition(vHand);
        maxForearmDrift = Math.max(maxForearmDrift, Math.abs(vArm.distanceTo(vHand) - restForearmLen));
      }
      if (st.name === 'levitate') {
        assert.equal(handle.getPoseDebug().levitating, true, 'young-gojo-glb: levitate must report levitating===true');
        assert.equal(handle.getPoseDebug().honoredOne, true, 'young-gojo-glb: honoredOne mode must reflect in getPoseDebug()');
      }
    }
    assert.ok(maxForearmDrift < 0.01, `young-gojo-glb: reparented hand detached from forearm (drift=${maxForearmDrift.toFixed(4)}m)`);

    // All 6 Young Gojo canon skills + all 4 Studio preview poses
    for (const sk of ANIME_HERO_SKILL_SETS.young_gojo) {
      for (let f = 0; f < 16; f++) {
        simT += dt;
        const rem = Math.max(0.01, sk.dur * (1 - f / 16));
        handle.updateGLB(dt, simT, {
          speed: 0, grounded: true, vy: 0, face: 0, posture: 'stand',
          heroSkill: sk.id, heroSkillT: rem, heroSkillDur: sk.dur,
        }, null);
        assertObjectTreeFinite(handle.root, `young-gojo-glb:${sk.id}#${f}`);
      }
    }
    for (const pp of PREVIEW_POSES) {
      for (let f = 0; f < 8; f++) {
        simT += dt;
        applyPreviewPose(handle, pp, simT, dt);
        assertObjectTreeFinite(handle.root, `young-gojo-glb:preview_${pp}#${f}`);
      }
    }

    handle.dispose();
    assert.equal(hostScene.children.length, 0, 'young-gojo-glb: handle.dispose() must detach root from scene');
    console.log(
      `  PASS (Wave 48 10A Young Gojo Real GLB): H=${bounds0.height.toFixed(3)}m, minY=${bounds0.minY.toFixed(4)}m, ` +
      `67 bones, hand/foot IK->FK reparented (maxForearmDrift=${maxForearmDrift.toFixed(4)}m), Glasses(depthWrite=false,_skipAnimeOutline=true), ` +
      `upgradedStd=${upgradedStdCount}, blinkMax=${maxBlinkSeen.toFixed(3)}, 6 skills + combat + preview poses 0 NaN, clean dispose.`
    );
  }

  // 10B. Real GLB Verification — Son Goku DBSZ (models/dbsz_cc_goku_base.glb)
  {
    const handle = await loadAvatarModel({ THREE, GLTFLoader: RealDiskGLTFLoader }, gokuEntry);
    const hostScene = new THREE.Scene();
    hostScene.add(handle.root);

    assert.equal(handle.kind, 'glb', 'goku-glb: expected kind === glb');
    assert.ok(handle.gokuRig, 'goku-glb: expected handle.gokuRig controller');
    assert.equal(handle.gokuRig.bones.length, 369, `goku-glb: expected 369 DBSZ bones, got ${handle.gokuRig.bones.length}`);

    const dbg0 = handle.getPoseDebug();
    assert.equal(dbg0.rigType, 'gokuDBSZ', `goku-glb: expected rigType='gokuDBSZ', got '${dbg0.rigType}'`);
    assert.equal(dbg0.combatStyle, 'brawler', 'goku-glb: combatStyle must be brawler');
    assert.equal(dbg0.hasOutline, true, 'goku-glb: hasOutline must be true');
    assert.equal(dbg0.hasAccentFX, true, 'goku-glb: hasAccentFX must be true');

    // Upright height ~1.82m & grounded minY within ±0.05m
    const bounds0 = computeSkinnedBounds(handle.root, handle.model);
    assert.ok(
      Math.abs(bounds0.height - 1.82) <= 0.08,
      `goku-glb: expected upright height ~1.82m (±0.08m), got ${bounds0.height.toFixed(4)}m`
    );
    assert.ok(
      Math.abs(bounds0.minY) <= 0.05 && Math.abs(dbg0.minFootY) <= 0.05,
      `goku-glb: expected grounded minY within ±0.05m, got bounds.minY=${bounds0.minY.toFixed(4)}, dbg.minFootY=${dbg0.minFootY.toFixed(4)}`
    );

    // DBSZ Core Humanoid Bones Mapped (hips/spine/chest/upperChest/neck/head/arms/legs/feet)
    const requiredCoreKeys = [
      'hips', 'spine', 'chest', 'upperChest', 'neck', 'head',
      'leftShoulder', 'rightShoulder',
      'leftUpperArm', 'leftLowerArm', 'leftHand',
      'rightUpperArm', 'rightLowerArm', 'rightHand',
      'leftUpperLeg', 'leftLowerLeg', 'leftFoot',
      'rightUpperLeg', 'rightLowerLeg', 'rightFoot',
    ];
    for (const key of requiredCoreKeys) {
      assert.ok(handle.hb[key], `goku-glb: DBSZ core bone hb.${key} must be mapped!`);
    }

    // Upright +Z orientation & T-pose arm drop applied (hands clearly below shoulder height!)
    handle.updateGLB(1 / 60, 0.016, { speed: 0, grounded: true, vy: 0, face: 0, posture: 'stand' }, null);
    handle.root.updateMatrixWorld(true);
    const gHead = new THREE.Vector3();
    const gHips = new THREE.Vector3();
    const gShL = new THREE.Vector3();
    const gShR = new THREE.Vector3();
    const gHandL = new THREE.Vector3();
    const gHandR = new THREE.Vector3();
    handle.hb.head.getWorldPosition(gHead);
    handle.hb.hips.getWorldPosition(gHips);
    handle.hb.leftUpperArm.getWorldPosition(gShL);
    handle.hb.rightUpperArm.getWorldPosition(gShR);
    handle.hb.leftHand.getWorldPosition(gHandL);
    handle.hb.rightHand.getWorldPosition(gHandR);
    assert.ok(gHead.y > 1.40 && gHips.y > 0.72 && gHead.y > gHips.y + 0.45, `goku-glb: upright check failed (headY=${gHead.y}, hipsY=${gHips.y})`);
    assert.ok(gShL.x > gShR.x + 0.12, `goku-glb: +Z facing check failed (leftX=${gShL.x}, rightX=${gShR.x})`);
    assert.ok(handle.gokuRig.armRestDropZ >= 0.90, `goku-glb: expected T-pose armRestDropZ >= 0.90, got ${handle.gokuRig.armRestDropZ}`);
    const dropL = gShL.y - gHandL.y;
    const dropR = gShR.y - gHandR.y;
    assert.ok(
      dropL > 0.18 && dropR > 0.18,
      `goku-glb: T-pose arm drop not applied — hands stuck near shoulder height! (dropL=${dropL.toFixed(3)}m, dropR=${dropR.toFixed(3)}m)`
    );

    // CRITICAL MATERIAL TRAPS FIX: 7_decal_1.0_0_0 polygonOffset===true & _skipAnimeOutline===true + 9 unlit mats upgraded!
    let foundDecalMat = null;
    let decalMesh = null;
    let hairMat = null;
    let upgradedStdCount = 0;
    handle.model.traverse((obj) => {
      if (!obj || !obj.isMesh || obj.userData?.isAnimeOutline || obj.userData?.isAnimeAccent) return;
      const mats = Array.isArray(obj.material) ? obj.material : (obj.material ? [obj.material] : []);
      for (const m of mats) {
        if (!m) continue;
        if (m.isMeshStandardMaterial) upgradedStdCount++;
        const nm = String(m.name || '').toLowerCase();
        if (nm.includes('7_decal')) {
          foundDecalMat = m;
          decalMesh = obj;
        }
        if (nm.includes('5_hair')) {
          hairMat = m;
        }
      }
    });
    assert.ok(foundDecalMat && decalMesh, 'goku-glb: must locate 7_decal_1.0_0_0 mesh/material');
    assert.equal(foundDecalMat.polygonOffset, true, 'goku-glb: 7_decal_1.0_0_0 must have polygonOffset === true');
    assert.equal(foundDecalMat.depthWrite, false, 'goku-glb: 7_decal_1.0_0_0 must have depthWrite === false');
    assert.equal(foundDecalMat.userData?._skipAnimeOutline, true, 'goku-glb: 7_decal_1.0_0_0 must have userData._skipAnimeOutline === true');
    assert.equal(foundDecalMat.userData?._skipAnimeCel, true, 'goku-glb: 7_decal_1.0_0_0 must have userData._skipAnimeCel === true');
    assert.equal(decalMesh.castShadow, false, 'goku-glb: 7_decal_1.0_0_0 mesh must have castShadow === false');
    assert.ok(hairMat, 'goku-glb: must locate 5_hair material');
    assert.ok(upgradedStdCount >= 9, `goku-glb: expected all 9 KHR_materials_unlit materials upgraded to MeshStandardMaterial, got ${upgradedStdCount}`);

    // Obi & Hair Secondary Sway + Super Saiyan / Kaio-Ken Mode Updates + All 6 Skills + Preview Poses (0 NaN)
    const obiList = [...(handle.gokuRig.obiL || []), ...(handle.gokuRig.obiR || [])];
    const hairList = handle.gokuRig.hairBones || [];
    assert.ok(obiList.length >= 10, `goku-glb: expected >= 10 obi belt bones, got ${obiList.length}`);
    assert.ok(hairList.length >= 20, `goku-glb: expected >= 20 hair physics bones, got ${hairList.length}`);

    const sampleObiEntry = obiList[obiList.length - 1];
    const sampleHairEntry = hairList[hairList.length - 1];
    const sampleObiBone = sampleObiEntry?.bone || sampleObiEntry;
    const sampleHairBone = sampleHairEntry?.bone || sampleHairEntry;
    assert.ok(sampleObiBone?.quaternion && sampleHairBone?.quaternion, 'goku-glb: obi and hair sample bones must expose valid quaternions');
    const obiInitQ = sampleObiBone.quaternion.clone();
    const hairInitQ = sampleHairBone.quaternion.clone();

    const dt = 1 / 60;
    let simT = 0.016;
    let maxObiDelta = 0;
    let maxHairDelta = 0;

    // Sprint + jump + SSJ mode + Kaio-Ken mode + combat + 6 skills
    const gStates = [
      { name: 'sprint',   frames: 30, P: { speed: 11.2, runPh: 0, grounded: true, vy: 0, face: 0, posture: 'stand', sprinting: true, gokuMode: null } },
      { name: 'ssj',      frames: 24, P: { speed: 9.0,  runPh: 0, grounded: false, vy: 2.0, face: 0.4, posture: 'stand', flying: true, gokuMode: 'ssj' } },
      { name: 'kaioken',  frames: 24, P: { speed: 10.5, runPh: 0, grounded: true, vy: 0, face: 0.8, posture: 'stand', sprinting: true, gokuMode: 'kaioken' } },
      { name: 'base',     frames: 12, P: { speed: 0,    runPh: 0, grounded: true, vy: 0, face: 0, posture: 'stand', gokuMode: null } },
      { name: 'hit0',     frames: 12, P: { speed: 0.8,  grounded: true, vy: 0, face: 0, posture: 'stand', atk: 0.19, atkDur: 0.19, combo: 0, unarmedAtk: true, combatStyle: 'brawler' } },
      { name: 'hit5_kick',frames: 18, P: { speed: 0.8,  grounded: true, vy: 0, face: 0, posture: 'stand', atk: 0.38, atkDur: 0.38, combo: 5, unarmedAtk: true, combatStyle: 'brawler', gokuMode: 'ssj' } },
    ];
    let ssjHairEmissive = 0;
    let baseHairEmissive = 0;
    let kaiokenHairR = 0;
    for (const st of gStates) {
      const p = { ...st.P };
      for (let f = 0; f < st.frames; f++) {
        simT += dt;
        if (st.name === 'sprint' || st.name === 'kaioken') { p.runPh += dt * 13.0; p.face += dt * 1.4; }
        if (p.atk > 0) p.atk = Math.max(0.01, p.atk - dt);
        handle.updateGLB(dt, simT, p, null);
        assertObjectTreeFinite(handle.root, `goku-glb:${st.name}#${f}`);
        maxObiDelta = Math.max(maxObiDelta, obiInitQ.angleTo(sampleObiBone.quaternion));
        maxHairDelta = Math.max(maxHairDelta, hairInitQ.angleTo(sampleHairBone.quaternion));
      }
      if (st.name === 'ssj') {
        assert.equal(handle.getPoseDebug().gokuMode, 'ssj', 'goku-glb: expected gokuMode==="ssj"');
        assert.equal(handle.getPoseDebug().levitating, true, 'goku-glb: flying must report levitating===true');
        ssjHairEmissive = hairMat.emissiveIntensity;
        assert.ok(hairMat.emissive.r > 0.7 && hairMat.emissive.g > 0.55, `goku-glb: SSJ hair must glow golden (emissive=${hairMat.emissive.getHexString()})`);
      }
      if (st.name === 'kaioken') {
        assert.equal(handle.getPoseDebug().gokuMode, 'kaioken', 'goku-glb: expected gokuMode==="kaioken"');
        kaiokenHairR = hairMat.emissive.r;
        assert.ok(kaiokenHairR > 0.5 && hairMat.emissive.r > hairMat.emissive.b, `goku-glb: Kaio-Ken hair must flare crimson (emissive=${hairMat.emissive.getHexString()})`);
      }
      if (st.name === 'base') {
        assert.equal(handle.getPoseDebug().gokuMode, null, 'goku-glb: expected gokuMode===null in base form');
        baseHairEmissive = hairMat.emissiveIntensity;
      }
    }
    assert.ok(ssjHairEmissive > baseHairEmissive + 0.2, `goku-glb: SSJ hair emissive (${ssjHairEmissive}) must exceed base (${baseHairEmissive})`);
    assert.ok(maxObiDelta > 0.05, `goku-glb: obi belt tails must sway during sprint/flight (maxObiDelta=${maxObiDelta.toFixed(4)})`);
    assert.ok(maxHairDelta > 0.01, `goku-glb: spiky hair locks must animate with wind/Ki (maxHairDelta=${maxHairDelta.toFixed(4)})`);

    // All 6 Goku canon skills + all 4 Studio preview poses
    for (const sk of ANIME_HERO_SKILL_SETS.goku) {
      for (let f = 0; f < 16; f++) {
        simT += dt;
        const rem = Math.max(0.01, sk.dur * (1 - f / 16));
        handle.updateGLB(dt, simT, {
          speed: 0, grounded: true, vy: 0, face: 0, posture: 'stand',
          heroSkill: sk.id, heroSkillT: rem, heroSkillDur: sk.dur,
          gokuMode: sk.id === 'goku_ssj_surge' ? 'ssj' : (sk.id === 'goku_kaioken_rush' ? 'kaioken' : null),
        }, null);
        assertObjectTreeFinite(handle.root, `goku-glb:${sk.id}#${f}`);
      }
    }
    for (const pp of PREVIEW_POSES) {
      for (let f = 0; f < 8; f++) {
        simT += dt;
        applyPreviewPose(handle, pp, simT, dt);
        assertObjectTreeFinite(handle.root, `goku-glb:preview_${pp}#${f}`);
      }
    }

    handle.dispose();
    assert.equal(hostScene.children.length, 0, 'goku-glb: handle.dispose() must detach root from scene');
    console.log(
      `  PASS (Wave 48 10B Son Goku Real GLB): H=${bounds0.height.toFixed(3)}m, minY=${bounds0.minY.toFixed(4)}m, ` +
      `369 bones (20/20 DBSZ core mapped), armDrop=(L:${dropL.toFixed(2)}m, R:${dropR.toFixed(2)}m), ` +
      `7_decal(polygonOffset=true,_skipAnimeOutline=true), upgradedStd=${upgradedStdCount}, ` +
      `obiSway=${maxObiDelta.toFixed(2)}rad, hairSway=${maxHairDelta.toFixed(3)}rad, SSJ/Kaio-Ken glow OK, 6 skills + preview 0 NaN, clean dispose.`
    );
  }

  // 10C. Comprehensive 12-Skill Suite (6 young_gojo + 6 goku) — Poses, C2 Cameras, VFX Lifecycle, Buff Timers, 0 DC Idle, 0 NaN, 0 pow(
  {
    const EXPECTED_YGOJO_IDS = [
      'ygojo_max_blue', 'ygojo_reversal_red', 'ygojo_honored_one',
      'ygojo_hollow_purple', 'ygojo_rct_awaken', 'ygojo_teleport',
    ];
    const EXPECTED_GOKU_IDS = [
      'goku_kamehameha', 'goku_kaioken_rush', 'goku_ssj_surge',
      'goku_spirit_bomb', 'goku_ki_volley', 'goku_instant_transmission',
    ];
    assert.deepEqual(ANIME_HERO_SKILL_SETS.young_gojo.map((s) => s.id), EXPECTED_YGOJO_IDS, 'Wave 48 young_gojo skill IDs mismatch');
    assert.deepEqual(ANIME_HERO_SKILL_SETS.goku.map((s) => s.id), EXPECTED_GOKU_IDS, 'Wave 48 goku skill IDs mismatch');

    const wave48Skills = [...ANIME_HERO_SKILL_SETS.young_gojo, ...ANIME_HERO_SKILL_SETS.goku];
    assert.equal(wave48Skills.length, 12, 'Expected 12 Wave 48 skills');

    const W48_MAJOR_CAMS = new Set(['ygojo_honored_one', 'ygojo_hollow_purple', 'goku_ssj_surge', 'goku_spirit_bomb']);
    const W48_TELEPORTS = new Set(['ygojo_teleport', 'goku_instant_transmission']);

    // 1) Metadata, sampleAnimeHeroPose (12 distinct poses, knees <= 0) & sampleHeroCutsceneCamera (zero-GC C2 smooth)
    const poseVecs = {};
    const camScratch = {};
    let w48PoseSamples = 0;
    let w48CamSamples = 0;

    for (const sk of wave48Skills) {
      assert.equal(ANIME_HERO_SKILL_MAP[sk.id], sk, `${sk.id} must be registered in ANIME_HERO_SKILL_MAP`);
      assert.ok(Number.isFinite(sk.dur) && sk.dur >= 0.9, `${sk.id}: invalid dur=${sk.dur}`);
      assert.ok(Number.isFinite(sk.freezeDur) && sk.freezeDur > 0 && sk.freezeDur < sk.dur, `${sk.id}: invalid freezeDur=${sk.freezeDur}`);
      assert.ok(Array.isArray(sk.hitTimes) && sk.hitTimes.length >= 1, `${sk.id}: missing hitTimes`);
      for (const ht of sk.hitTimes) {
        assert.ok(Number.isFinite(ht) && ht > sk.freezeDur && ht < sk.dur, `${sk.id}: hitTime=${ht} must be in (${sk.freezeDur}, ${sk.dur})`);
      }
      assert.ok(typeof sk.chant === 'string' && sk.chant.trim().length > 0, `${sk.id}: missing chant`);
      if (W48_TELEPORTS.has(sk.id)) {
        assert.equal(sk.isTeleport, true, `${sk.id}: must set isTeleport: true`);
        assert.equal(sk.slot, 7, `${sk.id}: teleport must be slot 7`);
        assert.equal(sk.key, '6', `${sk.id}: teleport must be key '6'`);
      }
      if (sk.id === 'ygojo_rct_awaken') {
        assert.equal(sk.healRatio, 0.55, 'ygojo_rct_awaken: must declare healRatio === 0.55');
      }

      // sampleAnimeHeroPose
      for (let s = 1; s <= 19; s++) {
        const u = s / 20;
        const out = {};
        const pRes = sampleAnimeHeroPose(
          { heroSkill: sk.id, heroSkillT: sk.dur * (1 - u), heroSkillDur: sk.dur },
          u * sk.dur,
          out
        );
        assert.equal(pRes.active, true, `${sk.id} pose u=${u}: expected active=true`);
        for (const ch of AP_CHANNELS) {
          assert.ok(Number.isFinite(out[ch]), `${sk.id} pose AP.${ch} non-finite at u=${u}`);
        }
        assert.ok(out.rKnee <= 1e-6 && out.lKnee <= 1e-6, `${sk.id} pose u=${u}: invalid knee bend (${out.rKnee}, ${out.lKnee})`);
        assert.ok(Number.isFinite(pRes.liftY) && Number.isFinite(pRes.spinYawAdd) && Number.isFinite(pRes.camFovAdd), `${sk.id}: non-finite pose meta`);
        w48PoseSamples++;
      }
      const feat = [];
      for (const u of [0.15, 0.45, 0.80]) {
        const out = {};
        sampleAnimeHeroPose({ heroSkill: sk.id, heroSkillT: sk.dur * (1 - u), heroSkillDur: sk.dur }, u * sk.dur, out);
        feat.push(out);
      }
      poseVecs[sk.id] = feat;

      // sampleHeroCutsceneCamera
      let prevCam = null;
      let peakW = 0;
      const isMajor = W48_MAJOR_CAMS.has(sk.id);
      const steps = isMajor ? 50 : 24;
      for (let s = 1; s < steps; s++) {
        const u = s / steps;
        const cRes = sampleHeroCutsceneCamera(
          { heroSkill: sk.id, heroSkillT: sk.dur * (1 - u), heroSkillDur: sk.dur },
          u * sk.dur,
          camScratch
        );
        assert.equal(cRes, camScratch, `${sk.id}: sampleHeroCutsceneCamera must be zero-GC`);
        assert.equal(cRes.active, true, `${sk.id} cam u=${u}: expected active=true`);
        for (const fName of ['weight', 'yawOffset', 'pitchTarget', 'distTarget', 'lookHeight', 'fovAdd', 'roll']) {
          assert.ok(Number.isFinite(cRes[fName]), `${sk.id} cam.${fName} non-finite`);
        }
        peakW = Math.max(peakW, cRes.weight);
        if (!isMajor) {
          assert.ok(cRes.weight >= 0 && cRes.weight <= 0.35 + 1e-6, `${sk.id}: minor cam weight exceeded 0.35 (${cRes.weight})`);
        }
        if (prevCam) {
          assert.ok(Math.abs(cRes.weight - prevCam.weight) < 0.32, `${sk.id}: cam C2 weight discontinuity`);
          assert.ok(Math.abs(cRes.distTarget - prevCam.distTarget) < 1.35, `${sk.id}: cam C2 dist discontinuity`);
          assert.ok(Math.abs(cRes.fovAdd - prevCam.fovAdd) < 3.5, `${sk.id}: cam C2 fov discontinuity`);
        }
        prevCam = { ...cRes };
        w48CamSamples++;
      }
      if (isMajor) {
        assert.ok(peakW >= 0.90, `${sk.id}: major cutscene peak weight expected >= 0.90, got ${peakW}`);
      } else {
        assert.ok(peakW > 0.15, `${sk.id}: minor combat cam weight expected > 0.15, got ${peakW}`);
      }
    }

    // All 12 Wave 48 skill poses pairwise distinct
    let w48MinPairL2 = Infinity;
    for (let i = 0; i < wave48Skills.length; i++) {
      for (let j = i + 1; j < wave48Skills.length; j++) {
        let sumSq = 0;
        for (let p = 0; p < 3; p++) {
          const d = poseFeatureDistance(poseVecs[wave48Skills[i].id][p], poseVecs[wave48Skills[j].id][p]);
          sumSq += d * d;
        }
        const dist = Math.sqrt(sumSq);
        w48MinPairL2 = Math.min(w48MinPairL2, dist);
        assert.ok(dist > 0.65, `Wave 48 pose distinctness failed: ${wave48Skills[i].id} vs ${wave48Skills[j].id} (L2=${dist.toFixed(3)})`);
      }
    }

    // 2) Full VFX Engine Lifecycle for ALL 12 Skills (charge -> active -> cleanup -> 0 DC idle) + Buff Timers + onHeal
    const w48Scene = new THREE.Scene();
    const w48Cam = new THREE.PerspectiveCamera(50, 16 / 9, 0.1, 1000);
    const w48P = {
      pos: new THREE.Vector3(0, 0, 0),
      face: 0,
      atk: 0,
      atkDur: 0.28,
      unarmedAtk: true,
      combatStyle: 'brawler',
      heroSkill: null,
      heroSkillT: 0,
      heroSkillDur: 0,
    };
    const healEvents = [];
    let w48Bursts = 0;
    const w48Fx = createAnimeHeroSkills({
      THREE,
      scene: w48Scene,
      camera: w48Cam,
      hero: createMockHero(),
      P: w48P,
      groundY: () => 0,
      onHeal: (ratio) => {
        assert.ok(Number.isFinite(ratio) && ratio > 0, `onHeal ratio invalid: ${ratio}`);
        healEvents.push(ratio);
      },
      burst(...args) {
        assert.equal(args.length, 7, `Wave 48 burst must receive 7 args, got ${args.length}`);
        for (let i = 0; i < 7; i++) {
          assert.ok(typeof args[i] === 'number' && Number.isFinite(args[i]), `Wave 48 burst arg[${i}] invalid`);
        }
        w48Bursts++;
      },
      addShake: () => {},
      addHitStop: () => {},
    });

    // Initial strictly 0 DC & 0 buff timers
    const stInit = w48Fx.getActiveStats();
    assert.equal(stInit.drawCalls, 0, 'Wave 48 idle drawCalls must be 0');
    assert.equal(stInit.honoredOneT, 0, 'Wave 48 idle honoredOneT must be 0');
    assert.equal(stInit.ssjT, 0, 'Wave 48 idle ssjT must be 0');
    assert.equal(stInit.kaiokenT, 0, 'Wave 48 idle kaiokenT must be 0');
    assert.equal(stInit.gokuMode, null, 'Wave 48 idle gokuMode must be null');

    const dt = 1 / 60;
    let fxT = 0;
    let w48PeakDC = 0;
    const buffVerified = { honoredOne: false, kaioken: false, ssj: false };

    for (const sk of wave48Skills) {
      w48P.pos.set(0, 0, 0);
      w48P.heroSkill = sk.id;
      w48P.heroSkillDur = sk.dur;
      w48P.heroSkillT = sk.dur;
      w48Fx.trigger(sk.id, w48P.pos, 0, new THREE.Vector3(0, 0, 14));
      assert.equal(w48Fx.isWorldFrozen(), true, `${sk.id}: isWorldFrozen() must be true during charge`);

      let sawChargeDC = false;
      let sawActiveDC = false;
      let sawUnfreeze = false;
      const totalSteps = Math.ceil((sk.dur + 1.8) / dt);
      const freezeF = Math.floor(sk.freezeDur / dt);

      for (let f = 1; f <= totalSteps; f++) {
        fxT += dt;
        const elapsed = f * dt;
        if (elapsed < sk.dur) {
          w48P.heroSkillT = Math.max(0.001, sk.dur - elapsed);
        } else {
          w48P.heroSkill = null;
          w48P.heroSkillT = 0;
          w48P.heroSkillDur = 0;
        }
        w48Fx.update(dt, fxT);
        const st = w48Fx.getActiveStats();
        w48PeakDC = Math.max(w48PeakDC, st.drawCalls);
        assert.equal(st.naNCount, 0, `${sk.id} f=${f}: naNCount != 0`);
        assert.ok(st.drawCalls <= 22, `${sk.id} f=${f}: peak DC exceeded 22 (${st.drawCalls})`);
        assertObjectTreeFinite(w48Scene, `w48_${sk.id}#${f}`);

        if (f < freezeF) {
          assert.equal(w48Fx.isWorldFrozen(), true, `${sk.id} f=${f}: unfroze early before freezeDur`);
          if (st.drawCalls > 0) sawChargeDC = true;
        } else if (f >= freezeF + 3 && elapsed < sk.dur) {
          if (!w48Fx.isWorldFrozen()) sawUnfreeze = true;
          if (st.drawCalls > 0) sawActiveDC = true;
          if (sk.id === 'ygojo_honored_one' && st.honoredOneT > 12.0) buffVerified.honoredOne = true;
          if (sk.id === 'goku_kaioken_rush' && st.kaiokenT > 6.5 && st.gokuMode === 'kaioken') buffVerified.kaioken = true;
          if (sk.id === 'goku_ssj_surge' && st.ssjT > 16.0 && st.gokuMode === 'ssj') buffVerified.ssj = true;
        }
      }

      assert.equal(sawChargeDC, true, `${sk.id}: expected active charge VFX`);
      assert.equal(sawUnfreeze, true, `${sk.id}: must unfreeze cleanly at freezeDur`);
      assert.equal(sawActiveDC, true, `${sk.id}: expected active release VFX`);

      // Wait any remaining particle/mesh tail to confirm clean return to strictly 0 DC idle!
      for (let f = 0; f < 90; f++) {
        fxT += dt;
        w48Fx.update(dt, fxT);
      }
      const postSt = w48Fx.getActiveStats();
      assert.equal(postSt.drawCalls, 0, `${sk.id}: must settle cleanly to 0 DC idle, got ${postSt.drawCalls}`);
      assert.equal(postSt.visibleMeshes, 0, `${sk.id}: must settle cleanly to 0 visibleMeshes`);
      assert.equal(postSt.naNCount, 0, `${sk.id}: settled naNCount != 0`);
    }

    assert.equal(buffVerified.honoredOne, true, 'ygojo_honored_one must activate honoredOneT (> 12s) on getActiveStats()');
    assert.equal(buffVerified.kaioken, true, 'goku_kaioken_rush must activate kaiokenT (> 6.5s) & gokuMode==="kaioken"');
    assert.equal(buffVerified.ssj, true, 'goku_ssj_surge must activate ssjT (> 16s) & gokuMode==="ssj"');
    assert.ok(healEvents.some((r) => Math.abs(r - 0.55) < 1e-6), `ygojo_rct_awaken must invoke onHeal(0.55), got ${JSON.stringify(healEvents)}`);

    // Advance 20s so all buff timers decay cleanly to 0 / null
    for (let f = 0; f < 400; f++) {
      fxT += 0.05;
      w48Fx.update(0.05, fxT);
    }
    const decayedSt = w48Fx.getActiveStats();
    assert.equal(decayedSt.honoredOneT, 0, `honoredOneT must decay to 0, got ${decayedSt.honoredOneT}`);
    assert.equal(decayedSt.ssjT, 0, `ssjT must decay to 0, got ${decayedSt.ssjT}`);
    assert.equal(decayedSt.kaiokenT, 0, `kaiokenT must decay to 0, got ${decayedSt.kaiokenT}`);
    assert.equal(decayedSt.gokuMode, null, `gokuMode must return to null after buff expiry, got ${decayedSt.gokuMode}`);
    assert.equal(decayedSt.drawCalls, 0, 'Decayed buff state must remain 0 DC idle');

    // Verify 6-hit brawler basic FX, sonic dash FX, passive aura & wingless levitation FX for young_gojo & goku -> 0 DC idle
    const cresMesh = w48Scene.getObjectByName('animeCrescents');
    const ribMesh = w48Scene.getObjectByName('animeSlashRibbons');
    const sweepMesh = w48Scene.getObjectByName('animeWeaponSweep');
    for (const prof of ['young_gojo', 'goku']) {
      for (let ci = 0; ci < 6; ci++) {
        assert.equal(
          w48Fx.triggerHeroBasicFX(prof, ci, w48P.pos, ci * 0.25, false, { combatStyle: 'brawler' }),
          true,
          `${prof} hit ${ci}: triggerHeroBasicFX returned false`
        );
        for (let f = 0; f < 8; f++) {
          fxT += dt;
          w48Fx.update(dt, fxT);
          assert.ok(!cresMesh.visible || cresMesh.count === 0, `${prof} brawler hit ${ci}: leaked crescents`);
          assert.ok(!ribMesh.visible || ribMesh.count === 0, `${prof} brawler hit ${ci}: leaked ribbons`);
          assert.equal(sweepMesh.visible, false, `${prof} brawler hit ${ci}: leaked weapon sweep`);
        }
      }
      assert.equal(w48Fx.triggerHeroDashFX(prof, w48P.pos, { x: 0, z: 1 }, null), true, `${prof}: triggerHeroDashFX failed`);
      for (let f = 0; f < 16; f++) {
        fxT += dt;
        w48Fx.updatePassiveAura(prof, w48P.pos, 0, dt, fxT);
        w48Fx.updateLevitationFX(prof, new THREE.Vector3(0, 8, 0), 0, true, false, true, dt, fxT);
        w48Fx.update(dt, fxT);
        assert.equal(w48Fx.getActiveStats().naNCount, 0, `${prof} aura/lev f=${f}: naNCount != 0`);
      }
      for (let f = 0; f < 105; f++) {
        fxT += dt;
        w48Fx.updatePassiveAura(null, w48P.pos, 0, dt, fxT);
        w48Fx.updateLevitationFX(prof, w48P.pos, 0, false, false, false, dt, fxT);
        w48Fx.update(dt, fxT);
      }
      assert.equal(w48Fx.getActiveStats().drawCalls, 0, `${prof}: basic+dash+aura+lev must settle cleanly to 0 DC`);
    }

    w48Fx.dispose();
    assert.equal(w48Scene.children.length, 0, 'Wave 48 w48Fx.dispose() must leave 0 scene children');

    console.log(
      `  PASS (Wave 48 10C 12-Skill Suite): 12/12 young_gojo + goku skills verified ` +
      `(poses=${w48PoseSamples} samples minPairL2=${w48MinPairL2.toFixed(2)}, cams=${w48CamSamples} C2 zero-GC samples, ` +
      `charge->active->0 DC idle, buffs[honoredOneT/kaiokenT/ssjT/gokuMode] + onHeal(0.55) OK, ` +
      `brawler 6-hit + dash + passive/levitation FX -> 0 DC, peakDC=${w48PeakDC}/22, bursts=${w48Bursts}, 0 NaN, dispose=0 children).`
    );
  }

  // 10D. Wave 49 — Young Gojo Visual Repair (Solidify Twin Removal, Welded Normals, Z-Up Cel/Outline,
  //      Translucent Cobalt/Silver Glasses) & Young Gojo + Son Goku Smooth Staggered 30-Finger Kinematics
  {
    const countGeoTris = (geo) => {
      if (!geo || !geo.attributes || !geo.attributes.position) return 0;
      return geo.index
        ? Math.floor(geo.index.count / 3)
        : Math.floor(geo.attributes.position.count / 3);
    };

    const auditCleanedGeometry = (geo, label) => {
      assert.ok(geo && geo.attributes && geo.attributes.position && geo.attributes.normal, `${label}: missing position/normal attributes`);
      assert.ok(geo.index, `${label}: expected indexed geometry`);
      const posAttr = geo.attributes.position;
      const normAttr = geo.attributes.normal;
      const idxArr = geo.index.array;
      const vCount = posAttr.count;
      const triCount = Math.floor(idxArr.length / 3);

      // Union-Find connected component twin-shell check + face-vs-vertex normal flip count
      const parent = new Int32Array(vCount);
      for (let i = 0; i < vCount; i++) parent[i] = i;
      const findRoot = (x) => {
        let r = x;
        while (parent[r] !== r) {
          parent[r] = parent[parent[r]];
          r = parent[r];
        }
        return r;
      };
      const union = (a, b) => {
        const ra = findRoot(a);
        const rb = findRoot(b);
        if (ra !== rb) parent[rb] = ra;
      };

      const keptVerts = new Uint8Array(vCount);
      let flippedFaceCount = 0;
      for (let ti = 0; ti < triCount; ti++) {
        const base = ti * 3;
        const i0 = idxArr[base];
        const i1 = idxArr[base + 1];
        const i2 = idxArr[base + 2];
        keptVerts[i0] = 1;
        keptVerts[i1] = 1;
        keptVerts[i2] = 1;
        union(i0, i1);
        union(i1, i2);

        const x0 = posAttr.getX(i0), y0 = posAttr.getY(i0), z0 = posAttr.getZ(i0);
        const x1 = posAttr.getX(i1), y1 = posAttr.getY(i1), z1 = posAttr.getZ(i1);
        const x2 = posAttr.getX(i2), y2 = posAttr.getY(i2), z2 = posAttr.getZ(i2);
        const e1x = x1 - x0, e1y = y1 - y0, e1z = z1 - z0;
        const e2x = x2 - x0, e2y = y2 - y0, e2z = z2 - z0;
        const fnx = e1y * e2z - e1z * e2y;
        const fny = e1z * e2x - e1x * e2z;
        const fnz = e1x * e2y - e1y * e2x;
        const fLenSq = fnx * fnx + fny * fny + fnz * fnz;
        if (fLenSq > 1e-14) {
          const avx = normAttr.getX(i0) + normAttr.getX(i1) + normAttr.getX(i2);
          const avy = normAttr.getY(i0) + normAttr.getY(i1) + normAttr.getY(i2);
          const avz = normAttr.getZ(i0) + normAttr.getZ(i1) + normAttr.getZ(i2);
          if (fnx * avx + fny * avy + fnz * avz < 0) flippedFaceCount++;
        }
      }

      const compMap = new Map();
      const comps = [];
      for (let ti = 0; ti < triCount; ti++) {
        const base = ti * 3;
        const i0 = idxArr[base], i1 = idxArr[base + 1], i2 = idxArr[base + 2];
        const r = findRoot(i0);
        let c = compMap.get(r);
        if (!c) {
          c = { triCount: 0, area: 0, cx: 0, cy: 0, cz: 0, nx: 0, ny: 0, nz: 0 };
          compMap.set(r, c);
          comps.push(c);
        }
        const x0 = posAttr.getX(i0), y0 = posAttr.getY(i0), z0 = posAttr.getZ(i0);
        const x1 = posAttr.getX(i1), y1 = posAttr.getY(i1), z1 = posAttr.getZ(i1);
        const x2 = posAttr.getX(i2), y2 = posAttr.getY(i2), z2 = posAttr.getZ(i2);
        const nx = (y1 - y0) * (z2 - z0) - (z1 - z0) * (y2 - y0);
        const ny = (z1 - z0) * (x2 - x0) - (x1 - x0) * (z2 - z0);
        const nz = (x1 - x0) * (y2 - y0) - (y1 - y0) * (x2 - x0);
        c.triCount += 1;
        c.area += 0.5 * Math.hypot(nx, ny, nz);
        c.cx += (x0 + x1 + x2) / 3;
        c.cy += (y0 + y1 + y2) / 3;
        c.cz += (z0 + z1 + z2) / 3;
        c.nx += nx;
        c.ny += ny;
        c.nz += nz;
      }
      for (const c of comps) {
        c.cx /= c.triCount;
        c.cy /= c.triCount;
        c.cz /= c.triCount;
      }
      // Flipped-twin Solidify shells share matching tri count, close centroid (<1cm), and OPPOSITE face winding (nDot < -0.5)
      // or near-identical co-located twin geometry (dist < 4mm & similar area)
      let flippedTwinPairs = 0;
      const maxDistSq = 0.01 * 0.01;
      for (let a = 0; a < comps.length; a++) {
        for (let b = a + 1; b < comps.length; b++) {
          if (Math.abs(comps[a].triCount - comps[b].triCount) > 4) continue;
          const dx = comps[a].cx - comps[b].cx;
          const dy = comps[a].cy - comps[b].cy;
          const dz = comps[a].cz - comps[b].cz;
          const dSq = dx * dx + dy * dy + dz * dz;
          if (dSq >= maxDistSq) continue;
          const lenA = Math.hypot(comps[a].nx, comps[a].ny, comps[a].nz);
          const lenB = Math.hypot(comps[b].nx, comps[b].ny, comps[b].nz);
          const nDot = (lenA > 1e-10 && lenB > 1e-10)
            ? (comps[a].nx * comps[b].nx + comps[a].ny * comps[b].ny + comps[a].nz * comps[b].nz) / (lenA * lenB)
            : 0;
          const maxArea = Math.max(comps[a].area, comps[b].area, 1e-10);
          const relAreaDiff = Math.abs(comps[a].area - comps[b].area) / maxArea;
          if (nDot < -0.5 || (dSq < 0.004 * 0.004 && relAreaDiff < 0.25)) {
            flippedTwinPairs++;
          }
        }
      }

      // Smooth UV-seam welded normals + finite unit length check over all kept vertices
      const buckets = new Map();
      for (let v = 0; v < vCount; v++) {
        if (!keptVerts[v]) continue;
        const nx = normAttr.getX(v), ny = normAttr.getY(v), nz = normAttr.getZ(v);
        const nLen = Math.hypot(nx, ny, nz);
        assert.ok(Number.isFinite(nLen) && Math.abs(nLen - 1.0) < 1e-2, `${label}: non-unit/non-finite normal at v=${v} (len=${nLen})`);
        const key = `${Math.round(posAttr.getX(v) * 10000)},${Math.round(posAttr.getY(v) * 10000)},${Math.round(posAttr.getZ(v) * 10000)}`;
        let list = buckets.get(key);
        if (!list) {
          list = [v];
          buckets.set(key, list);
        } else {
          list.push(v);
        }
      }
      let seamSameHemiPairs = 0;
      let seamWeldedPairs = 0;
      buckets.forEach((list) => {
        if (list.length !== 2) return;
        const a = list[0], b = list[1];
        const dot =
          normAttr.getX(a) * normAttr.getX(b) +
          normAttr.getY(a) * normAttr.getY(b) +
          normAttr.getZ(a) * normAttr.getZ(b);
        if (dot > 0.25) {
          seamSameHemiPairs++;
          if (dot > 0.995) seamWeldedPairs++;
        }
      });

      return { triCount, compCount: comps.length, flippedTwinPairs, flippedFaceCount, seamSameHemiPairs, seamWeldedPairs };
    };

    const compileMockStandardShader = (mat, label) => {
      assert.equal(typeof mat.onBeforeCompile, 'function', `${label}: expected onBeforeCompile shader hook`);
      const mockShader = {
        uniforms: {},
        vertexShader: `#include <common>\nvoid main() {\n#include <project_vertex>\n}`,
        fragmentShader: `#include <common>\nvoid main() {\nvec3 outgoingLight = vec3(1.0);\nvec4 diffuseColor = vec4(1.0);\n#include <opaque_fragment>\n}`,
      };
      mat.onBeforeCompile(mockShader);
      const vPow = findAnyPowCalls(mockShader.vertexShader);
      const fPow = findAnyPowCalls(mockShader.fragmentShader);
      assert.equal(vPow.length, 0, `${label}: vertexShader contains raw pow(: ${JSON.stringify(vPow)}`);
      assert.equal(fPow.length, 0, `${label}: fragmentShader contains raw pow(: ${JSON.stringify(fPow)}`);
      const vMap = parseGLSLVaryings(mockShader.vertexShader);
      const fMap = parseGLSLVaryings(mockShader.fragmentShader);
      for (const [vName, fType] of fMap.entries()) {
        assert.equal(vMap.get(vName), fType, `${label}: GLSL varying mismatch for "${vName}" (${vMap.get(vName)} vs ${fType})`);
      }
      return mockShader;
    };

    // 10D-1. Young Gojo Mesh, Material, Glasses Shader & Z-Up Cel/Outline Repair Verification
    {
      const yHandle = await loadAvatarModel({ THREE, GLTFLoader: RealDiskGLTFLoader }, youngGojoEntry);
      const hostScene = new THREE.Scene();
      hostScene.add(yHandle.root);

      const dbg = yHandle.getPoseDebug();
      assert.ok(dbg.youngGojoCleanedTris, 'Wave 49 10D: getPoseDebug().youngGojoCleanedTris must be populated');
      assert.equal(dbg.youngGojoCleanedTris.clothes, 7004, `Wave 49 10D: youngGojoCleanedTris.clothes expected 7004, got ${dbg.youngGojoCleanedTris.clothes}`);
      assert.equal(dbg.youngGojoCleanedTris.base, 16400, `Wave 49 10D: youngGojoCleanedTris.base expected 16400, got ${dbg.youngGojoCleanedTris.base}`);
      assert.equal(dbg.youngGojoCleanedTris.hair, 6704, `Wave 49 10D: youngGojoCleanedTris.hair expected 6704, got ${dbg.youngGojoCleanedTris.hair}`);
      assert.equal(dbg.youngGojoCleanedTris.glasses, 290, `Wave 49 10D: youngGojoCleanedTris.glasses expected 290, got ${dbg.youngGojoCleanedTris.glasses}`);
      assert.equal(dbg.youngGojoCleanedTris.totalRemoved, 23410, `Wave 49 10D: expected 23410 Solidify twin tris stripped, got ${dbg.youngGojoCleanedTris.totalRemoved}`);

      let clothesMesh = null, baseMesh = null, hairMesh = null, glassesMesh = null;
      let clothesMat = null, baseMat = null, hairMat = null, glassesMat = null;
      yHandle.model.traverse((obj) => {
        if (!obj || !obj.isMesh || obj.userData?.isAnimeOutline || obj.userData?.isAnimeAccent) return;
        const m = Array.isArray(obj.material) ? obj.material[0] : obj.material;
        const nm = String(m?.name || '').toLowerCase();
        if (nm.includes('clothes')) { clothesMesh = obj; clothesMat = m; }
        else if (nm.includes('base')) { baseMesh = obj; baseMat = m; }
        else if (nm.includes('hair')) { hairMesh = obj; hairMat = m; }
        else if (nm.includes('glasses')) { glassesMesh = obj; glassesMat = m; }
      });
      assert.ok(clothesMesh && baseMesh && hairMesh && glassesMesh, 'Wave 49 10D: must locate Clothes, Base.001, Hair.001 & Glasses meshes');

      // Exact cleaned triangle counts & FrontSide / DoubleSide locks
      assert.equal(countGeoTris(clothesMesh.geometry), 7004, `Wave 49 10D: Clothes must be cleaned to 7004 tris`);
      assert.equal(countGeoTris(baseMesh.geometry), 16400, `Wave 49 10D: Base.001 must be cleaned to 16400 tris`);
      assert.equal(countGeoTris(hairMesh.geometry), 6704, `Wave 49 10D: Hair.001 must preserve all 6704 tris`);
      assert.equal(countGeoTris(glassesMesh.geometry), 290, `Wave 49 10D: Glasses must preserve 290 tris`);
      assert.equal(clothesMat.side, THREE.FrontSide, 'Wave 49 10D: Clothes must use THREE.FrontSide');
      assert.equal(baseMat.side, THREE.FrontSide, 'Wave 49 10D: Base.001 must use THREE.FrontSide');
      assert.equal(hairMat.side, THREE.DoubleSide, 'Wave 49 10D: Hair.001 must keep THREE.DoubleSide');
      assert.equal(glassesMat.side, THREE.DoubleSide, 'Wave 49 10D: Glasses must keep THREE.DoubleSide');

      // Independent Union-Find 0 flipped-twin Solidify shells, exact halved components & smooth welded normals audit
      const clothesAudit = auditCleanedGeometry(clothesMesh.geometry, 'YoungGojo:Clothes');
      const baseAudit = auditCleanedGeometry(baseMesh.geometry, 'YoungGojo:Base.001');
      const hairAudit = auditCleanedGeometry(hairMesh.geometry, 'YoungGojo:Hair.001');
      assert.equal(clothesAudit.compCount, 28, `Wave 49 10D: Clothes expected 28 cleaned components (half of 56), got ${clothesAudit.compCount}`);
      assert.equal(baseAudit.compCount, 52, `Wave 49 10D: Base.001 expected 52 cleaned components (half of 104), got ${baseAudit.compCount}`);
      assert.equal(clothesAudit.flippedTwinPairs, 0, `Wave 49 10D: Clothes still has ${clothesAudit.flippedTwinPairs} flipped-twin Solidify shells!`);
      assert.equal(baseAudit.flippedTwinPairs, 0, `Wave 49 10D: Base.001 still has ${baseAudit.flippedTwinPairs} flipped-twin Solidify shells!`);
      assert.ok(clothesAudit.flippedFaceCount <= 5, `Wave 49 10D: Clothes flipped faces too high (${clothesAudit.flippedFaceCount}, raw was 469)`);
      assert.ok(baseAudit.flippedFaceCount <= 60, `Wave 49 10D: Base.001 flipped faces too high (${baseAudit.flippedFaceCount}, raw was 1935)`);
      assert.ok(hairAudit.flippedFaceCount <= 10, `Wave 49 10D: Hair.001 flipped faces too high (${hairAudit.flippedFaceCount}, raw was 817)`);
      for (const [nm, aud] of [['Clothes', clothesAudit], ['Base.001', baseAudit], ['Hair.001', hairAudit]]) {
        assert.ok(aud.seamSameHemiPairs >= 50, `Wave 49 10D: ${nm} expected >=50 UV-seam pairs to audit, got ${aud.seamSameHemiPairs}`);
        const weldRatio = aud.seamWeldedPairs / aud.seamSameHemiPairs;
        assert.ok(weldRatio >= 0.99, `Wave 49 10D: ${nm} UV-seam welded normal ratio too low (${(weldRatio * 100).toFixed(2)}%)`);
      }

      // Glasses white color (#ffffff) + translucent cobalt lens / brushed silver-titanium frame shader (0 pow)
      assert.equal(glassesMat.color.getHex(), 0xffffff, `Wave 49 10D: Glasses m.color must stay #ffffff, got #${glassesMat.color.getHexString()}`);
      assert.equal(glassesMat.depthWrite, false, 'Wave 49 10D: Glasses depthWrite must be false');
      assert.equal(glassesMat.transparent, true, 'Wave 49 10D: Glasses transparent must be true');
      assert.equal(glassesMat.userData?._skipAnimeOutline, true, 'Wave 49 10D: Glasses _skipAnimeOutline must be true');
      assert.equal(glassesMat.userData?._skipAnimeCel, true, 'Wave 49 10D: Glasses _skipAnimeCel must be true');
      assert.equal(glassesMat.userData?._youngGojoGlassesShader, true, 'Wave 49 10D: Glasses _youngGojoGlassesShader must be true');
      assert.equal(glassesMat.customProgramCacheKey?.(), 'young_gojo_glasses_v2', 'Wave 49 10D: Glasses customProgramCacheKey mismatch');
      const glassesShader = compileMockStandardShader(glassesMat, 'YoungGojo:Glasses');
      assert.match(glassesShader.fragmentShader, /\bisMetal\b/, 'Wave 49 10D: Glasses shader must separate lens vs metal frame via isMetal');
      assert.match(glassesShader.fragmentShader, /\blensAlpha\b/, 'Wave 49 10D: Glasses shader must define translucent lensAlpha');
      assert.match(glassesShader.fragmentShader, /\bmetalBase\b/, 'Wave 49 10D: Glasses shader must define silver-titanium metalBase');

      // Z-up uHeroMinY / uHeroSpanY (~0..3.07) on Young Gojo cel & outline materials + 0 raw pow(
      const hu = yHandle.animeVisuals && yHandle.animeVisuals.heroUniforms;
      assert.ok(hu && hu.uHeroMinY && hu.uHeroSpanY, 'Wave 49 10D: Young Gojo animeVisuals.heroUniforms missing uHeroMinY/uHeroSpanY');
      assert.ok(
        hu.uHeroMinY.value >= -0.05 && hu.uHeroMinY.value <= 0.05,
        `Wave 49 10D: Young Gojo Z-up uHeroMinY must be ~0, got ${hu.uHeroMinY.value}`
      );
      assert.ok(
        hu.uHeroSpanY.value >= 2.95 && hu.uHeroSpanY.value <= 3.20,
        `Wave 49 10D: Young Gojo Z-up uHeroSpanY must be ~3.07, got ${hu.uHeroSpanY.value}`
      );
      for (const [mLabel, mat] of [['Clothes', clothesMat], ['Base.001', baseMat], ['Hair.001', hairMat]]) {
        const sh = compileMockStandardShader(mat, `YoungGojo:Cel:${mLabel}`);
        assert.equal(sh.uniforms.uHeroMinY, hu.uHeroMinY, `Wave 49 10D: ${mLabel} cel shader must bind Z-up uHeroMinY`);
        assert.equal(sh.uniforms.uHeroSpanY, hu.uHeroSpanY, `Wave 49 10D: ${mLabel} cel shader must bind Z-up uHeroSpanY`);
        assert.match(
          sh.vertexShader,
          /vHeroYNorm\s*=\s*clamp\s*\(\s*\(\s*position\.z\s*-\s*uHeroMinY\s*\)/,
          `Wave 49 10D: ${mLabel} cel vertexShader must compute vHeroYNorm from Blender Z-up position.z`
        );
      }
      const olMeshes = yHandle.animeVisuals.outlineMeshes || [];
      assert.ok(olMeshes.length >= 3, `Wave 49 10D: expected >=3 Young Gojo outline meshes, got ${olMeshes.length}`);
      const checkedOlMats = new Set();
      for (const olm of olMeshes) {
        const om = olm.material;
        if (!om || checkedOlMats.has(om)) continue;
        checkedOlMats.add(om);
        const osh = compileMockStandardShader(om, `YoungGojo:Outline:${om.name}`);
        assert.match(osh.vertexShader, /olHeadTaper\s*=\s*1\.0\s*-\s*0\.68\s*\*\s*smoothstep\s*\(\s*2\.68\s*,\s*2\.86\s*,\s*position\.z\s*\)/, 'Wave 49 10D: Young Gojo outline must taper head using Z-up position.z');
        assert.match(osh.vertexShader, /olHandTaper\s*=\s*\(\s*1\.0\s*-\s*0\.72\s*\*\s*smoothstep\s*\(\s*0\.92\s*,\s*1\.08\s*,\s*abs\s*\(\s*position\.x\s*\)\s*\)\s*\)/, 'Wave 49 10D: Young Gojo outline must taper hands using abs(position.x)');
        assert.match(osh.vertexShader, /smoothstep\s*\(\s*2\.55\s*,\s*2\.78\s*,\s*position\.z\s*\)/, 'Wave 49 10D: Young Gojo outline vHeroInkFade must use Z-up position.z');
      }

      yHandle.dispose();
      assert.equal(hostScene.children.length, 0, 'Wave 49 10D: Young Gojo visual audit handle.dispose() must leave 0 children');
      console.log(
        `  PASS (Wave 49 10D-1 Young Gojo Visual Repair): Clothes=7004(FrontSide,0 twins,flip=${clothesAudit.flippedFaceCount}), ` +
        `Base.001=16400(FrontSide,0 twins,flip=${baseAudit.flippedFaceCount}), Hair.001=6704(DoubleSide,flip=${hairAudit.flippedFaceCount}), ` +
        `UV-seam normals welded >=99%, Glasses=#ffffff+young_gojo_glasses_v2(isMetal,0 pow), ` +
        `Z-up uHeroMinY=${hu.uHeroMinY.value.toFixed(4)}/uHeroSpanY=${hu.uHeroSpanY.value.toFixed(3)} + cel/outline 0 pow().`
      );
    }

    // 10D-2. Smooth Staggered 30-Finger Kinematics (BOTH Young Gojo & Son Goku Real GLBs)
    {
      const ALL_7_GESTURES = ['relax', 'fist', 'open', 'spread', 'cup', 'void', 'point'];

      const measureHandWorld = (wristBone, chains, sideSign) => {
        const pW = new THREE.Vector3();
        const pIdx0 = new THREE.Vector3();
        const pMid0 = new THREE.Vector3();
        const pLit0 = new THREE.Vector3();
        const pIdx1 = new THREE.Vector3();
        const pMid1 = new THREE.Vector3();
        const pLit1 = new THREE.Vector3();
        const pThm1 = new THREE.Vector3();
        const pThm2 = new THREE.Vector3();
        const qThm2 = new THREE.Quaternion();
        wristBone.getWorldPosition(pW);
        chains[0][0].bone.getWorldPosition(pIdx0);
        chains[1][0].bone.getWorldPosition(pMid0);
        chains[3][0].bone.getWorldPosition(pLit0);
        chains[0][1].bone.getWorldPosition(pIdx1);
        chains[1][1].bone.getWorldPosition(pMid1);
        chains[3][1].bone.getWorldPosition(pLit1);
        chains[4][1].bone.getWorldPosition(pThm1);
        chains[4][2].bone.getWorldPosition(pThm2);
        chains[4][2].bone.getWorldQuaternion(qThm2);

        const segLen = Math.max(0.015, pThm2.distanceTo(pThm1) * 0.85);
        const tipDirW = chains[4][2].axPron.clone().multiplyScalar(sideSign).applyQuaternion(qThm2).normalize();
        const thumbTipW = pThm2.clone().addScaledVector(tipDirW, segLen);
        const palmCenterW = pW.clone().add(pIdx0).add(pMid0).add(pLit0).multiplyScalar(0.25);

        return {
          dPalm: thumbTipW.distanceTo(palmCenterW),
          dMidPIP: thumbTipW.distanceTo(pMid1),
          dTipMidPIP: pThm2.distanceTo(pMid1),
          fingerSpan: pIdx1.distanceTo(pLit1),
        };
      };

      const verifyHero30Fingers = async (entry, rigProp, label) => {
        const handle = await loadAvatarModel({ THREE, GLTFLoader: RealDiskGLTFLoader }, entry);
        const hostScene = new THREE.Scene();
        hostScene.add(handle.root);

        const rig = handle[rigProp];
        assert.ok(rig && rig.fingersL && rig.fingersR, `${label}: missing ${rigProp}.fingersL/R`);
        assert.equal(rig.fingersL.length, 5, `${label}: expected 5 left finger chains`);
        assert.equal(rig.fingersR.length, 5, `${label}: expected 5 right finger chains`);
        let boneAxisCount = 0;
        for (const chains of [rig.fingersL, rig.fingersR]) {
          for (let fi = 0; fi < 5; fi++) {
            assert.equal(chains[fi].length, 3, `${label}: finger chain[${fi}] must have 3 phalanges`);
            for (let seg = 0; seg < 3; seg++) {
              const e = chains[fi][seg];
              assert.ok(e.axPalm && e.axUlnar && e.axPron, `${label}: missing runtime-calibrated axes on finger[${fi}][${seg}]`);
              for (const ax of [e.axPalm, e.axUlnar, e.axPron]) {
                const len = ax.length();
                assert.ok(Number.isFinite(len) && Math.abs(len - 1.0) < 1e-3, `${label}: non-unit calibrated axis on finger[${fi}][${seg}]`);
              }
              boneAxisCount++;
            }
          }
        }
        assert.equal(boneAxisCount, 30, `${label}: expected 30 runtime-calibrated finger bones`);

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

        // Measure 'spread' span for starfish-splay check
        stepSign('spread', 'spread', 45);
        handle.root.updateMatrixWorld(true);
        const spreadL = measureHandWorld(handle.hb.leftHand, rig.fingersL, 1);
        const spreadR = measureHandWorld(handle.hb.rightHand, rig.fingersR, -1);

        // 1) Settle in 'open', record baseline open curls & thumb distances
        stepSign('open', 'open', 55);
        handle.root.updateMatrixWorld(true);
        const openDbg = handle.getPoseDebug();
        assert.equal(openDbg.handGestureL, 'open', `${label}: expected handGestureL='open'`);
        assert.equal(openDbg.handGestureR, 'open', `${label}: expected handGestureR='open'`);
        const openCurlsL = [...openDbg.fingerCurlL];
        const openCurlsR = [...openDbg.fingerCurlR];
        for (let fi = 0; fi < 5; fi++) {
          assert.ok(openCurlsL[fi] < 0.16 && openCurlsR[fi] < 0.16, `${label}: open curl[${fi}] too high (L=${openCurlsL[fi]}, R=${openCurlsR[fi]})`);
        }
        const openL = measureHandWorld(handle.hb.leftHand, rig.fingersL, 1);
        const openR = measureHandWorld(handle.hb.rightHand, rig.fingersR, -1);

        // 2) Transition 'open' -> 'fist' at dt=1/60: assert NO 1-frame snap + pinky-to-index closing stagger + inward thumb wrap
        let closeMidL = null;
        let closeMidR = null;
        let closeF1L = null;
        stepSign('fist', 'fist', 50, (f, d) => {
          if (f === 1) {
            closeF1L = [...d.fingerCurlL];
            for (let fi = 0; fi < 5; fi++) {
              assert.ok(
                d.fingerCurlL[fi] > openCurlsL[fi] + 0.005 && d.fingerCurlL[fi] < 0.65,
                `${label} open->fist f=1 snapped on L finger[${fi}] (${openCurlsL[fi].toFixed(3)} -> ${d.fingerCurlL[fi].toFixed(3)})`
              );
              assert.ok(
                d.fingerCurlR[fi] > openCurlsR[fi] + 0.005 && d.fingerCurlR[fi] < 0.65,
                `${label} open->fist f=1 snapped on R finger[${fi}] (${openCurlsR[fi].toFixed(3)} -> ${d.fingerCurlR[fi].toFixed(3)})`
              );
            }
          }
          if (f === 5) {
            closeMidL = [...d.fingerCurlL];
            closeMidR = [...d.fingerCurlR];
            for (const [side, c] of [['L', closeMidL], ['R', closeMidR]]) {
              // [0=index, 1=middle, 2=ring, 3=little, 4=thumb]
              assert.ok(
                c[3] > c[2] && c[2] > c[1] && c[1] > c[0] && c[0] > c[4],
                `${label} open->fist mid-clench (${side}) must stagger pinky->index->thumb, got [${c.map((v) => v.toFixed(3)).join(', ')}]`
              );
              assert.ok(
                c[3] - c[4] > 0.25,
                `${label} open->fist mid-clench (${side}) stagger gap little-thumb too narrow (${(c[3] - c[4]).toFixed(3)})`
              );
            }
          }
        });
        handle.root.updateMatrixWorld(true);
        const fistDbg = handle.getPoseDebug();
        for (let fi = 0; fi < 5; fi++) {
          assert.ok(fistDbg.fingerCurlL[fi] > 0.95 && fistDbg.fingerCurlR[fi] > 0.95, `${label}: fist curl[${fi}] failed to converge (L=${fistDbg.fingerCurlL[fi]}, R=${fistDbg.fingerCurlR[fi]})`);
        }
        const fistL = measureHandWorld(handle.hb.leftHand, rig.fingersL, 1);
        const fistR = measureHandWorld(handle.hb.rightHand, rig.fingersR, -1);

        // Anatomical inward thumb wrap (fixes Goku outward-thumb bug AND Young Gojo stuck thumb!)
        assert.ok(
          fistL.dPalm < openL.dPalm - 0.008 && fistR.dPalm < openR.dPalm - 0.008,
          `${label}: thumbTip must move CLOSER to palm in fist vs open! ` +
          `(L: ${(openL.dPalm * 100).toFixed(2)}cm -> ${(fistL.dPalm * 100).toFixed(2)}cm, ` +
          `R: ${(openR.dPalm * 100).toFixed(2)}cm -> ${(fistR.dPalm * 100).toFixed(2)}cm)`
        );
        assert.ok(
          fistL.dMidPIP < openL.dMidPIP - 0.035 && fistR.dMidPIP < openR.dMidPIP - 0.035 &&
          fistL.dMidPIP < 0.042 && fistR.dMidPIP < 0.042,
          `${label}: thumbTip must rest cleanly atop curled middle PIP in fist! ` +
          `(L: ${(openL.dMidPIP * 100).toFixed(2)}cm -> ${(fistL.dMidPIP * 100).toFixed(2)}cm, ` +
          `R: ${(openR.dMidPIP * 100).toFixed(2)}cm -> ${(fistR.dMidPIP * 100).toFixed(2)}cm)`
        );
        assert.ok(
          Math.abs(fistL.dPalm - fistR.dPalm) < 0.015 && Math.abs(fistL.dMidPIP - fistR.dMidPIP) < 0.015,
          `${label}: L/R thumb symmetry drift too high (dPalm L=${(fistL.dPalm * 100).toFixed(2)}cm R=${(fistR.dPalm * 100).toFixed(2)}cm)`
        );
        assert.ok(
          fistL.fingerSpan < spreadL.fingerSpan - 0.004 && fistR.fingerSpan < spreadR.fingerSpan - 0.004,
          `${label}: fingers must adduct cleanly in fist vs spread (no starfish splay! L: ${(spreadL.fingerSpan * 100).toFixed(2)} -> ${(fistL.fingerSpan * 100).toFixed(2)}cm)`
        );

        // 3) Transition 'fist' -> 'open' at dt=1/60: assert NO 1-frame snap + reverse thumb/index-to-pinky opening stagger
        let openMidL = null;
        let openMidR = null;
        stepSign('open', 'open', 50, (f, d) => {
          if (f === 1) {
            for (let fi = 0; fi < 5; fi++) {
              assert.ok(
                d.fingerCurlL[fi] > 0.35 && d.fingerCurlL[fi] < 0.99,
                `${label} fist->open f=1 snapped on L finger[${fi}] (${d.fingerCurlL[fi].toFixed(3)})`
              );
              assert.ok(
                d.fingerCurlR[fi] > 0.35 && d.fingerCurlR[fi] < 0.99,
                `${label} fist->open f=1 snapped on R finger[${fi}] (${d.fingerCurlR[fi].toFixed(3)})`
              );
            }
          }
          if (f === 5) {
            openMidL = [...d.fingerCurlL];
            openMidR = [...d.fingerCurlR];
            for (const [side, c] of [['L', openMidL], ['R', openMidR]]) {
              assert.ok(
                c[4] < c[0] && c[0] < c[1] && c[1] < c[2] && c[2] < c[3],
                `${label} fist->open mid-open (${side}) must stagger thumb->index->pinky, got [${c.map((v) => v.toFixed(3)).join(', ')}]`
              );
              assert.ok(
                c[3] - c[0] > 0.20,
                `${label} fist->open mid-open (${side}) stagger gap little-index too narrow (${(c[3] - c[0]).toFixed(3)})`
              );
            }
          }
        });

        // 4) All 7 gestures ('relax', 'fist', 'open', 'spread', 'cup', 'void', 'point') — distinct curls & 0 NaN
        const gestureMeans = {};
        for (const g of ALL_7_GESTURES) {
          stepSign(g, g, 42);
          const gd = handle.getPoseDebug();
          assert.equal(gd.handGestureL, g, `${label}: gesture ${g} mismatch on L (${gd.handGestureL})`);
          assert.equal(gd.handGestureR, g, `${label}: gesture ${g} mismatch on R (${gd.handGestureR})`);
          const cL = gd.fingerCurlL;
          const cR = gd.fingerCurlR;
          for (let fi = 0; fi < 5; fi++) {
            assert.ok(Number.isFinite(cL[fi]) && cL[fi] >= 0 && cL[fi] <= 1, `${label}: invalid L curl on ${g}`);
            assert.ok(Number.isFinite(cR[fi]) && cR[fi] >= 0 && cR[fi] <= 1, `${label}: invalid R curl on ${g}`);
          }
          gestureMeans[g] = (cL[0] + cL[1] + cL[2] + cL[3] + cL[4]) / 5;
          if (g === 'void') {
            assert.ok(cL[0] < 0.12 && cL[1] < 0.12 && cL[2] > 0.88 && cL[3] > 0.88, `${label}: 'void' must extend index+middle and curl ring+little (${cL})`);
          }
          if (g === 'point') {
            assert.ok(cL[0] < 0.12 && cL[1] > 0.88 && cL[2] > 0.88 && cL[3] > 0.88, `${label}: 'point' must extend index and curl middle+ring+little (${cL})`);
          }
        }
        assert.ok(
          gestureMeans.spread < gestureMeans.open && gestureMeans.open < gestureMeans.cup && gestureMeans.cup < gestureMeans.fist,
          `${label}: gesture curl order failed (spread=${gestureMeans.spread.toFixed(3)}, open=${gestureMeans.open.toFixed(3)}, cup=${gestureMeans.cup.toFixed(3)}, fist=${gestureMeans.fist.toFixed(3)})`
        );

        // 5) Real Skill Hand Transitions on the GLB
        const stepSkillTransition = (skillId, dur, handKey, uPhase1, sign1, uPhase2, sign2) => {
          const checkPhase = (uStart, uEnd, expectedSign, steps) => {
            let lastDbg = null;
            for (let s = 0; s < steps; s++) {
              const u = uStart + (uEnd - uStart) * (s / Math.max(1, steps - 1));
              simT += dt;
              handle.updateGLB(dt, simT, {
                speed: 0, grounded: true, vy: 0, face: 0, posture: 'stand',
                heroSkill: skillId, heroSkillT: Math.max(0.01, dur * (1 - u)), heroSkillDur: dur,
              }, null);
              assertObjectTreeFinite(handle.root, `${label}:${skillId}_${expectedSign}#${s}`);
              lastDbg = handle.getPoseDebug();
            }
            const gField = handKey === 'L' ? 'handGestureL' : 'handGestureR';
            assert.equal(lastDbg[gField], expectedSign, `${label}: ${skillId} phase expected ${gField}='${expectedSign}', got '${lastDbg[gField]}'`);
            return lastDbg;
          };
          const d1 = checkPhase(uPhase1[0], uPhase1[1], sign1, 24);
          const d2 = checkPhase(uPhase2[0], uPhase2[1], sign2, 28);
          return { d1, d2 };
        };

        if (rigProp === 'gokuRig') {
          const kameSk = ANIME_HERO_SKILL_MAP.goku_kamehameha;
          const kame = stepSkillTransition('goku_kamehameha', kameSk.dur, 'R', [0.06, 0.36], 'cup', [0.48, 0.90], 'spread');
          assert.ok(kame.d1.fingerCurlR[1] > 0.32 && kame.d2.fingerCurlR[1] < 0.10, `goku_kamehameha cup->spread curl transition failed (${kame.d1.fingerCurlR[1]} -> ${kame.d2.fingerCurlR[1]})`);

          const itSk = ANIME_HERO_SKILL_MAP.goku_instant_transmission;
          const it = stepSkillTransition('goku_instant_transmission', itSk.dur, 'R', [0.18, 0.34], 'void', [0.54, 0.88], 'fist');
          assert.ok(it.d1.fingerCurlR[0] < 0.15 && it.d1.fingerCurlR[3] > 0.85 && it.d2.fingerCurlR[0] > 0.90, `goku_instant_transmission void->fist transition failed`);
        } else {
          const redSk = ANIME_HERO_SKILL_MAP.ygojo_reversal_red;
          const red = stepSkillTransition('ygojo_reversal_red', redSk.dur, 'R', [0.02, 0.18], 'open', [0.28, 0.86], 'point');
          assert.ok(red.d1.fingerCurlR[2] < 0.22 && red.d2.fingerCurlR[0] < 0.12 && red.d2.fingerCurlR[2] > 0.88, `ygojo_reversal_red open->point transition failed`);
        }

        handle.dispose();
        assert.equal(hostScene.children.length, 0, `${label}: handle.dispose() must leave 0 children`);

        return {
          closeF1Max: Math.max(...closeF1L),
          closeMidLit: closeMidL[3],
          closeMidIdx: closeMidL[0],
          closeMidThm: closeMidL[4],
          openMidIdx: openMidL[0],
          openMidLit: openMidL[3],
          openPalmCm: openL.dPalm * 100,
          fistPalmCm: fistL.dPalm * 100,
          openMidPIPCm: openL.dMidPIP * 100,
          fistMidPIPCm: fistL.dMidPIP * 100,
        };
      };

      const yRes = await verifyHero30Fingers(youngGojoEntry, 'youngGojoRig', 'YoungGojo-30Fingers');
      const gRes = await verifyHero30Fingers(gokuEntry, 'gokuRig', 'SonGoku-30Fingers');

      console.log(
        `  PASS (Wave 49 10D-2 Smooth 30-Finger Kinematics): ` +
        `YoungGojo(f1Max=${yRes.closeF1Max.toFixed(2)}, close[lit=${yRes.closeMidLit.toFixed(2)}>idx=${yRes.closeMidIdx.toFixed(2)}>thm=${yRes.closeMidThm.toFixed(2)}], ` +
        `open[idx=${yRes.openMidIdx.toFixed(2)}<lit=${yRes.openMidLit.toFixed(2)}], thumb dPalm ${yRes.openPalmCm.toFixed(1)}->${yRes.fistPalmCm.toFixed(1)}cm, dMidPIP ${yRes.openMidPIPCm.toFixed(1)}->${yRes.fistMidPIPCm.toFixed(1)}cm) | ` +
        `SonGoku(f1Max=${gRes.closeF1Max.toFixed(2)}, close[lit=${gRes.closeMidLit.toFixed(2)}>idx=${gRes.closeMidIdx.toFixed(2)}>thm=${gRes.closeMidThm.toFixed(2)}], ` +
        `open[idx=${gRes.openMidIdx.toFixed(2)}<lit=${gRes.openMidLit.toFixed(2)}], thumb dPalm ${gRes.openPalmCm.toFixed(1)}->${gRes.fistPalmCm.toFixed(1)}cm, dMidPIP ${gRes.openMidPIPCm.toFixed(1)}->${gRes.fistMidPIPCm.toFixed(1)}cm); ` +
        `all 7 gestures + 3 skill transitions (kamehameha cup->spread, IT void->fist, red open->point) 0 NaN, clean dispose.`
      );
    }
  }
}

console.log('\nALL WAVE 35..42 + WAVE 48 + WAVE 49 ANIME HEROES CHECKS PASSED!');
