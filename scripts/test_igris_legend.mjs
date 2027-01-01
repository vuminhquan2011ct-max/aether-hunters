// node scripts/test_igris_legend.mjs
// Wave 47 Track 4 Verification Suite — Blood-Red Commander Igris (Solo Leveling):
//   1. Locked Roster Invariants (17 entries, 7 featured, exact 4 brawlers, igris-glb metadata
//      with igrisRig/legendModule/hideKaitoGear and NO skillProfile/featured), 0 pow(/Math.pow(
//      across character_roster.js & igris_skills.js, computeSoleMinY free of updateMatrixWorld().
//   2. Real Disk models/igris-bosssolo_leveling_arsie.glb Visual & Rig Verification:
//      - Duplicate LOD culling (Body0_NLOD1, Lowmesh0, Weapon0_NLOD1 hidden; 55,229 -> 30,684 tris)
//      - Greatsword (Weapon0_NLOD0) reparented onto Bip001_Prop1_068 w/ zeroed offset inside right hand
//      - Normalized height ~1.88m, grounded minY ~0 (sword never shrinks Igris)
//      - 10-bone Helmet Plume (Ponytail1..19) + 3-chain Flowing Cape (Xtra01/02/03) procedural sway
//      - Crimson Visor Eyes + Anime Cel-Rim Shader (0 pow(, matching varyings), 0 NaN, clean dispose()
//   3. createIgrisSkillSystem — 5 Canon Solo Leveling Skills + ARISE 2 Shadow Knight Soldiers:
//      - 0 DC when idle, 0 pow( + matching varyings across ALL live ShaderMaterials
//      - Cooldowns, Blood-Red Dash Slash (13m), Telekinetic Blade Tempest (9m cyclone + return),
//        ARISE 2 Shadow Soldiers AI chasing & damaging a mock enemy over 60 frames + 25s lifecycle,
//        Monarch's Shadow Domain (r=26m sky dome, horizontal mandala, 8 pillars) lifecycle,
//        Shadow Blink Execution (18m forward + behind-enemy lock within 26m),
//        idle 0 DC return, NaN resilience & clean idempotent dispose().

import assert from 'node:assert/strict';
import fs from 'node:fs';
import { readFile } from 'node:fs/promises';
import { registerHooks } from 'node:module';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const SCRIPT_DIR = path.dirname(fileURLToPath(import.meta.url));
const ROOT_DIR = path.resolve(SCRIPT_DIR, '..');

// Minimal browser shims so vendored Three.js r170 GLTFLoader parses real untouched GLB files in Node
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
} = await import('../src/world/character_roster.js');
const {
  IGRIS_SKILLS,
  createIgrisSkillSystem,
} = await import('../src/world/igris_skills.js');
hooks.deregister();

/** Real disk GLTFLoader wrapper matching scripts/test_anime_heroes.mjs */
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

/** Strict 0 pow( and 0 Math.pow( scanner (ignores comments) */
function findAnyPowCalls(source) {
  const hits = [];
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
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/\/\/[^\n]*/g, '');
  const re = /\bvarying\s+(?:(?:lowp|mediump|highp)\s+)?(float|vec2|vec3|vec4|mat2|mat3|mat4|int)\s+([A-Za-z_]\w*)\s*;/g;
  let m;
  while ((m = re.exec(clean)) !== null) {
    map.set(m[2], m[1]);
  }
  return map;
}

function auditShaderMaterials(root, label) {
  let shaderCount = 0;
  let varyingChecks = 0;
  const seen = new Set();
  root.traverse((obj) => {
    const mats = Array.isArray(obj.material) ? obj.material : (obj.material ? [obj.material] : []);
    for (const mat of mats) {
      if (!mat || !mat.isShaderMaterial || seen.has(mat)) continue;
      seen.add(mat);
      shaderCount++;
      const vs = mat.vertexShader || '';
      const fsSrc = mat.fragmentShader || '';
      const badV = findAnyPowCalls(vs);
      const badF = findAnyPowCalls(fsSrc);
      assert.equal(badV.length, 0, `${label} (${mat.name}): vertexShader has pow(: ${JSON.stringify(badV)}`);
      assert.equal(badF.length, 0, `${label} (${mat.name}): fragmentShader has pow(: ${JSON.stringify(badF)}`);
      const vMap = parseGLSLVaryings(vs);
      const fMap = parseGLSLVaryings(fsSrc);
      for (const [vName, fType] of fMap.entries()) {
        varyingChecks++;
        assert.equal(
          vMap.get(vName),
          fType,
          `${label} (${mat.name}): varying "${vName}" type mismatch (vert=${vMap.get(vName)}, frag=${fType})`
        );
      }
    }
  });
  return { shaderCount, varyingChecks };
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

/* ============================================================================
 * PART 1: LOCKED ROSTER INVARIANTS & STATIC ANGLE/D3D11 SAFETY
 * ==========================================================================*/
console.log('--- PART 1: Locked Roster Invariants & Static ANGLE/D3D11 Safety ---');
{
  assert.equal(CHARACTER_ROSTER.length, 17, `Expected 17 CHARACTER_ROSTER entries, got ${CHARACTER_ROSTER.length}`);
  assert.equal(
    CHARACTER_ROSTER.filter((e) => e.featured).length,
    7,
    'CHARACTER_ROSTER must keep strictly 7 featured Anime Legends'
  );

  const brawlerIds = CHARACTER_ROSTER.filter((e) => e.combatStyle === 'brawler').map((e) => e.id).sort();
  assert.deepEqual(
    brawlerIds,
    ['gojo-shinjuku-glb', 'goku-glb', 'sukuna-glb', 'young-gojo-glb'],
    `brawlerIds lock broken: ${JSON.stringify(brawlerIds)}`
  );

  const igrisEntry = CHARACTER_ROSTER.find((e) => e.id === 'igris-glb');
  assert.ok(igrisEntry, 'CHARACTER_ROSTER must contain igris-glb');
  assert.equal(igrisEntry.name, 'Igris · Blood-Red Commander');
  assert.equal(igrisEntry.igrisRig, true, 'igris-glb must set igrisRig: true');
  assert.equal(igrisEntry.legendModule, 'igris', 'igris-glb must set legendModule: "igris"');
  assert.equal(igrisEntry.hideKaitoGear, true, 'igris-glb must set hideKaitoGear: true');
  assert.equal(igrisEntry.scaleH, 1.88, 'igris-glb must set scaleH: 1.88');
  assert.equal(igrisEntry.targetHeight, 1.88, 'igris-glb must set targetHeight: 1.88');
  assert.equal(igrisEntry.skillProfile, undefined, 'igris-glb MUST NOT set skillProfile (preserves test_anime_heroes.mjs lock)');
  assert.ok(!igrisEntry.featured, 'igris-glb MUST NOT set featured: true (preserves featured.length === 7 lock)');
  assert.equal(igrisEntry.signatureMoves?.length, 5, 'igris-glb must expose 5 signatureMoves');
  assert.match(igrisEntry.desc, /Solo Leveling/i, 'igris-glb desc must highlight Solo Leveling');
  assert.match(igrisEntry.desc, /ARISE/i, 'igris-glb desc must highlight ARISE');

  // Verify 0 raw pow( AND 0 Math.pow( across character_roster.js & igris_skills.js
  const rosterSrc = await readFile(new URL('../src/world/character_roster.js', import.meta.url), 'utf8');
  const igrisSrc = await readFile(new URL('../src/world/igris_skills.js', import.meta.url), 'utf8');
  const badRoster = findAnyPowCalls(rosterSrc);
  const badIgris = findAnyPowCalls(igrisSrc);
  assert.equal(badRoster.length, 0, `character_roster.js has pow(/Math.pow(: ${JSON.stringify(badRoster)}`);
  assert.equal(badIgris.length, 0, `igris_skills.js has pow(/Math.pow(: ${JSON.stringify(badIgris)}`);

  // Verify computeSoleMinY does NOT call updateMatrixWorld(
  const soleMatch = rosterSrc.match(/function\s+computeSoleMinY[\s\S]*?\n  \}/);
  assert.ok(soleMatch, 'Expected computeSoleMinY definition in character_roster.js');
  assert.ok(!soleMatch[0].includes('updateMatrixWorld'), 'computeSoleMinY MUST NOT call updateMatrixWorld()');

  // Verify IGRIS_SKILLS contract
  assert.equal(IGRIS_SKILLS.length, 5, `Expected 5 IGRIS_SKILLS, got ${IGRIS_SKILLS.length}`);
  assert.deepEqual(IGRIS_SKILLS.map((s) => s.key), ['1', '2', '3', '4', '5']);
  assert.deepEqual(IGRIS_SKILLS.map((s) => s.cd), [3.5, 6.5, 14, 18, 4.5]);
  assert.match(IGRIS_SKILLS[2].callout, /ARISE.*SHADOW MONARCH/i);

  console.log(
    `  PASS: Roster locks 100% preserved (len=17, featured=7, brawlers=4, igris skillProfile=undefined), ` +
    `0 pow(/Math.pow( across character_roster.js & igris_skills.js, computeSoleMinY clean, 5 IGRIS_SKILLS verified.`
  );
}

/* ============================================================================
 * PART 2: REAL IGRIS GLB — LOD CULL, GREATSWORD REPARENT, PLUME/CAPE & POLISH
 * ==========================================================================*/
console.log('--- PART 2: Real Igris GLB Rig, LOD Cull, Greatsword, Plume & Cape ---');
{
  const igrisEntry = CHARACTER_ROSTER.find((e) => e.id === 'igris-glb');
  const handle = await loadAvatarModel({ THREE, GLTFLoader: RealDiskGLTFLoader }, igrisEntry);
  const hostScene = new THREE.Scene();
  hostScene.add(handle.root);

  assert.equal(handle.kind, 'glb');
  assert.ok(handle.igris, 'Igris handle must expose handle.igris controller');
  const ig = handle.igris;

  // 2A. Defect 1: Stacked duplicate LOD culling (Body0_NLOD1, Lowmesh0, Weapon0_NLOD1 hidden!)
  assert.equal(ig.stats.culledCount, 3, `Expected 3 culled duplicate LOD meshes, got ${ig.stats.culledCount}`);
  assert.equal(ig.stats.visibleCount, 2, `Expected strictly 2 visible GLB meshes (Body0_NLOD0 + Weapon0_NLOD0), got ${ig.stats.visibleCount}`);
  assert.equal(ig.stats.totalRawTris, 55229, `Expected 55,229 raw tris, got ${ig.stats.totalRawTris}`);
  assert.equal(ig.stats.keptTris, 30684, `Expected 30,684 kept tris (44% cut), got ${ig.stats.keptTris}`);

  const byName = {};
  handle.model.traverse((o) => { if (o.name) byName[o.name] = o; });
  assert.equal(byName.Object_11?.visible, true, 'Body0_NLOD0 (Object_11) must be visible');
  assert.equal(byName.Object_13?.visible, false, 'Body0_NLOD1 (Object_13) must be hidden');
  assert.equal(byName.Object_15?.visible, false, 'Lowmesh0 (Object_15) must be hidden');
  assert.equal(byName.IgrisBoss_Weapon0_NLOD0_ShadowIgris_Body0_0?.visible, true, 'Weapon0_NLOD0 must be visible');
  assert.equal(byName.IgrisBoss_Weapon0_NLOD1_ShadowIgris_Body0_0?.visible, false, 'Weapon0_NLOD1 must be hidden');

  // 2B. Defect 2: Greatsword reparented onto Bip001_Prop1_068, floating offset zeroed, cleanly inside right hand!
  assert.equal(ig.swordReparented, true, 'Greatsword must be reparented');
  assert.equal(ig.weaponSocket?.name, 'Bip001_Prop1_068', 'Weapon socket should be Bip001_Prop1_068');
  assert.equal(ig.weaponMesh.parent, ig.weaponSocket, 'Weapon0_NLOD0 must be directly parented to Bip001_Prop1_068');
  assert.ok(ig.weaponMesh.position.length() < 1e-6, 'Weapon0_NLOD0 local offset must be zeroed');

  handle.root.updateMatrixWorld(true);
  const handW = new THREE.Vector3();
  const gripW = new THREE.Vector3();
  const tipW = new THREE.Vector3();
  handle.hb.rightHand.getWorldPosition(handW);
  ig.weaponMesh.getWorldPosition(gripW);
  handle.getWeaponTipWorldPos(tipW);
  const handToGrip = handW.distanceTo(gripW);
  assert.ok(handToGrip < 0.25, `Greatsword grip must sit right inside right hand (<0.25m), got ${handToGrip.toFixed(3)}m`);
  assert.ok(tipW.y > 0.20 && tipW.z > gripW.z + 0.4, `Sword tip must project forward above ground: ${tipW.toArray().map((n) => n.toFixed(2))}`);

  // Bounding box normalization check (body height ~1.88m, feet flush at y=0; sword never shrinks Igris!)
  ig.weaponMesh.visible = false;
  if (ig.bladeAuraGroup) ig.bladeAuraGroup.visible = false;
  handle.root.updateMatrixWorld(true);
  const bodyBox = new THREE.Box3().setFromObject(handle.root);
  ig.weaponMesh.visible = true;
  if (ig.bladeAuraGroup) ig.bladeAuraGroup.visible = true;
  const bodyH = bodyBox.max.y - bodyBox.min.y;
  assert.ok(Math.abs(bodyBox.min.y) < 0.025, `Igris feet must ground flush near y=0, got minY=${bodyBox.min.y.toFixed(4)}`);
  assert.ok(Math.abs(bodyH - 1.88) < 0.04, `Igris body height must normalize to ~1.88m, got ${bodyH.toFixed(4)}m`);

  // 2C. Defect 3: 10-bone Plume + 3-chain Cape + Visor Eyes + Shader Audit + 90-frame motion + Preview poses
  assert.equal(ig.plumeBones.length, 10, `Expected 10 helmet plume bones (Ponytail1..19), got ${ig.plumeBones.length}`);
  assert.equal(ig.stats.capeChainCount, 3, `Expected 3 cape chains (Xtra01/02/02Opp), got ${ig.stats.capeChainCount}`);
  assert.equal(ig.stats.capeBoneCount, 15, `Expected 15 cape bones across 3 chains, got ${ig.stats.capeBoneCount}`);
  assert.ok(ig.visorGroup && ig.visorGroup.children.length === 2, 'Expected 2 glowing crimson visor eye meshes on head');
  assert.ok(ig.bladeAuraGroup && ig.bladeAuraGroup.children.length === 2, 'Expected crimson-violet blade aura meshes on weaponSocket');

  const igrisShaderAudit = auditShaderMaterials(handle.root, 'igris-avatar');
  assert.ok(igrisShaderAudit.shaderCount >= 2, `Expected >=2 live ShaderMaterials on Igris avatar, got ${igrisShaderAudit.shaderCount}`);

  // Record rest plume tip & cape tip quaternions before driving locomotion/sprint/attack
  const plumeTip = ig.plumeBones[ig.plumeBones.length - 1];
  const capeTip = ig.capeChains[0].bones[ig.capeChains[0].bones.length - 1];
  const plumeIdleQ = plumeTip.quaternion.clone();
  const capeIdleQ = capeTip.quaternion.clone();

  const simStates = [
    { name: 'idle',   frames: 15, P: { speed: 0,    sprinting: false, grounded: true,  vy: 0,   face: 0, atk: 0 } },
    { name: 'sprint', frames: 25, P: { speed: 11.2, sprinting: true,  grounded: true,  vy: 0,   face: 0, atk: 0, runPh: 0 } },
    { name: 'jump',   frames: 25, P: { speed: 6.5,  sprinting: false, grounded: false, vy: -8,  face: 0.4, atk: 0, runPh: 2 } },
    { name: 'attack', frames: 25, P: { speed: 3.0,  sprinting: false, grounded: true,  vy: 0,   face: 0.9, atk: 0.4, atkDur: 0.4, runPh: 4 } },
  ];

  let t = 0;
  let maxPlumeDelta = 0;
  let maxCapeDelta = 0;
  for (const st of simStates) {
    const P = { ...st.P };
    for (let f = 0; f < st.frames; f++) {
      t += 1 / 60;
      P.runPh = (P.runPh || 0) + (1 / 60) * 11;
      if (st.name === 'sprint') P.face += (1 / 60) * 1.6;
      if (st.name === 'attack') P.atk = Math.max(0, P.atk - 1 / 60);
      handle.updateGLB(1 / 60, t, P, null);
      assertObjectTreeFinite(handle.root, `igris.updateGLB:${st.name}#${f}`);
      maxPlumeDelta = Math.max(maxPlumeDelta, plumeIdleQ.angleTo(plumeTip.quaternion));
      maxCapeDelta = Math.max(maxCapeDelta, capeIdleQ.angleTo(capeTip.quaternion));
    }
  }
  assert.ok(maxPlumeDelta > 0.08, `Helmet plume must visibly animate with wind/motion, maxAngle=${maxPlumeDelta.toFixed(4)}`);
  assert.ok(maxCapeDelta > 0.12, `Knight cape must visibly billow with wind/motion, maxAngle=${maxCapeDelta.toFixed(4)}`);

  // Edge NaN input guard
  handle.updateGLB(NaN, Infinity, { speed: NaN, vy: Infinity, face: NaN, atk: NaN }, null);
  assertObjectTreeFinite(handle.root, 'igris.updateGLB:nan_guard');

  // All 4 Studio Preview poses
  for (const pose of ['idle', 'ready', 'wave', 'dance']) {
    for (let f = 0; f < 10; f++) {
      t += 1 / 60;
      applyPreviewPose(handle, pose, t, 1 / 60);
      assertObjectTreeFinite(handle.root, `igris.preview:${pose}#${f}`);
    }
  }

  disposeAvatarHandle(handle);
  assert.equal(hostScene.children.length, 0, 'disposeAvatarHandle must detach Igris root from scene');

  console.log(
    `  PASS: Real Igris GLB verified — LOD culled ${ig.stats.totalRawTris}->${ig.stats.keptTris} tris (-44.4%), ` +
    `greatsword reparented onto ${ig.weaponSocket.name} (hand->grip=${handToGrip.toFixed(3)}m), ` +
    `height=${bodyH.toFixed(2)}m minY=${bodyBox.min.y.toFixed(3)}m, ` +
    `10 plume + 15 cape bones animated (dPlume=${maxPlumeDelta.toFixed(2)}rad, dCape=${maxCapeDelta.toFixed(2)}rad), ` +
    `${igrisShaderAudit.shaderCount} shaders 0 pow(, 0 NaN, clean dispose.`
  );
}

/* ============================================================================
 * PART 3: IGRIS 5 CANON SKILLS, ARISE 2 SHADOW SOLDIERS AI, DOMAIN & 0 DC IDLE
 * ==========================================================================*/
console.log('--- PART 3: Igris 5 Canon Skills, ARISE Shadow Soldiers AI & Shadow Domain ---');
{
  const scene = new THREE.Scene();
  const P = {
    pos: new THREE.Vector3(0, 0, 0),
    face: 0,
    faceT: 0,
    igrisSkillT: 0,
  };
  const bursts = [];
  const shakes = [];
  const toasts = [];
  const dmgCalls = [];

  const sys = createIgrisSkillSystem({
    THREE,
    scene,
    P,
    groundY: () => 0,
    burst: (x, y, z, n, hex, spd, up) => {
      assert.ok([x, y, z, n, hex, spd, up].every(Number.isFinite), 'burst args must all be finite');
      bursts.push({ x, y, z, n, hex });
    },
    addShake: (v) => {
      assert.ok(Number.isFinite(v), 'addShake arg must be finite');
      shakes.push(v);
    },
    damageTargets: (pos, radius, dmg, meta) => {
      assert.ok(Number.isFinite(pos.x) && Number.isFinite(pos.y) && Number.isFinite(pos.z), 'damageTargets pos finite');
      assert.ok(Number.isFinite(radius) && Number.isFinite(dmg), 'damageTargets radius/dmg finite');
      dmgCalls.push({ pos: pos.clone(), radius, dmg, meta });
    },
    onToast: (msg) => toasts.push(String(msg)),
  });

  // Contract API check
  assert.ok(sys.root && sys.root.isGroup && sys.root.parent === scene, 'sys.root must attach to scene');
  assert.equal(sys.IGRIS_SKILLS, IGRIS_SKILLS);
  for (const fn of ['castSkill', 'getCooldowns', 'isDomainActive', 'getShadowSoldiers', 'update', 'getStats', 'dispose']) {
    assert.equal(typeof sys[fn], 'function', `createIgrisSkillSystem must expose ${fn}()`);
  }

  // Initial strictly 0 DC when idle!
  const initStats = sys.getStats();
  assert.equal(initStats.drawCalls, 0, `Expected 0 DC when idle at init, got ${initStats.drawCalls}`);
  assert.equal(initStats.activeSoldiers, 0);
  assert.equal(initStats.domainActive, false);
  assert.equal(sys.isDomainActive(), false);
  assert.deepEqual(sys.getShadowSoldiers(), []);
  assert.deepEqual(sys.getCooldowns(), [0, 0, 0, 0, 0]);

  // Audit EVERY live ShaderMaterial in sys.root for 0 pow( and 100% matching varyings!
  const skillShaders = auditShaderMaterials(sys.root, 'igris-skills');
  assert.ok(skillShaders.shaderCount >= 9, `Expected >=9 live ShaderMaterials in igris_skills, got ${skillShaders.shaderCount}`);

  let t = 0;
  const stepFrames = (n, dt = 1 / 60, enemies = []) => {
    for (let i = 0; i < n; i++) {
      t += dt;
      sys.update(dt, t, P.pos, enemies);
      assert.equal(sys.getStats().naNCount, 0, `NaN detected during update at t=${t.toFixed(3)}`);
      assertObjectTreeFinite(sys.root, `igris_skills#t=${t.toFixed(2)}`);
    }
  };

  // --- 3A. Skill [1]: Huyết Trảm Đột Kích (Blood-Red Dash Slash, cd=3.5s, 13m dash) ---
  const dashRes = sys.castSkill(0, P.pos, 0);
  assert.equal(dashRes.ok, true, 'Skill 1 cast should succeed');
  assert.equal(sys.getCooldowns()[0], 3.5, 'Skill 1 cooldown must start at 3.5s');
  const dashRej = sys.castSkill(0, P.pos, 0);
  assert.equal(dashRej.ok, false, 'Skill 1 recast on cooldown must be rejected');
  assert.equal(dashRej.reason, 'cooldown');

  stepFrames(20); // ~0.33s -> completes 0.22s dash
  assert.ok(Math.abs(P.pos.z - 13.0) < 0.2, `Blood-Red Dash must advance P.pos ~13m forward, got z=${P.pos.z.toFixed(2)}`);
  assert.ok(sys.getStats().drawCalls > 0, 'Dash VFX must be visible during active trail');

  // --- 3B. Skill [2]: Bão Kiếm Điều Khí (Telekinetic Blade Tempest, cd=6.5s, r=9m) ---
  P.pos.set(0, 0, 0);
  const vortexEnemy = { id: 'vortex_dummy', pos: new THREE.Vector3(0, 0, 12.0), hp: 300, maxHp: 300, active: true };
  const tempRes = sys.castSkill(1, P.pos, 0, [vortexEnemy]);
  assert.equal(tempRes.ok, true, 'Skill 2 cast should succeed');
  assert.equal(sys.getCooldowns()[1], 6.5, 'Skill 2 cooldown must start at 6.5s');

  stepFrames(40, 1 / 60, [vortexEnemy]); // ~0.67s: blade flying & cyclone shredding
  const tempestSwordObj = sys.root.getObjectByName('igrisTempestSword');
  const cycloneObj = sys.root.getObjectByName('igrisTempestCyclone');
  assert.equal(tempestSwordObj?.visible, true, 'Spinning crimson greatsword must be visible mid-tempest');
  assert.equal(cycloneObj?.visible, true, 'Telekinetic vortex cyclone must be visible mid-tempest');
  stepFrames(120, 1 / 60, [vortexEnemy]); // Finish 2.35s cyclone & snap back to hand
  assert.ok(vortexEnemy.hp < 300, `Blade Tempest vortex must damage enemy within 9m (hp=${vortexEnemy.hp})`);
  assert.equal(tempestSwordObj?.visible, false, 'Tempest sword must hide after snapping back to hand');
  assert.equal(cycloneObj?.visible, false, 'Tempest cyclone must hide after completion');

  // --- 3C. Skill [3]: TRỖI DẬY · ARISE! (cd=14s, 2 Shadow Soldiers AI chasing & damaging enemy over 60 frames) ---
  P.pos.set(0, 0, 0);
  const mockEnemy = { id: 'shadow_gauntlet_boss', pos: new THREE.Vector3(0, 0, 7.2), hp: 500, maxHp: 500, active: true };
  const ariseRes = sys.castSkill(2, P.pos, 0, [mockEnemy]);
  assert.equal(ariseRes.ok, true, 'Skill 3 (ARISE) cast should succeed');
  assert.equal(sys.getCooldowns()[2], 14.0, 'Skill 3 cooldown must start at 14s');
  assert.ok(toasts.some((m) => /ARISE.*SHADOW MONARCH/i.test(m)), 'ARISE must trigger bold 「 ARISE · SHADOW MONARCH 」 toast callout');

  const initSoldiers = sys.getShadowSoldiers();
  assert.equal(initSoldiers.length, 2, 'ARISE must summon exactly 2 Shadow Knight Soldiers');
  const initDist0 = Math.hypot(mockEnemy.pos.x - initSoldiers[0].pos.x, mockEnemy.pos.z - initSoldiers[0].pos.z);
  const initDist1 = Math.hypot(mockEnemy.pos.x - initSoldiers[1].pos.x, mockEnemy.pos.z - initSoldiers[1].pos.z);
  const hpAfterEruption = mockEnemy.hp;

  // Step 60 frames (1.0s): both Shadow Knight Soldiers must run toward mockEnemy & slash it!
  stepFrames(60, 1 / 60, [mockEnemy]);

  const activeSoldiers = sys.getShadowSoldiers();
  assert.equal(activeSoldiers.length, 2, 'Both Shadow Soldiers must remain active after 60 frames (25s duration)');
  const postDist0 = Math.hypot(mockEnemy.pos.x - activeSoldiers[0].pos.x, mockEnemy.pos.z - activeSoldiers[0].pos.z);
  const postDist1 = Math.hypot(mockEnemy.pos.x - activeSoldiers[1].pos.x, mockEnemy.pos.z - activeSoldiers[1].pos.z);
  assert.ok(postDist0 < initDist0 - 1.5, `Soldier 1 must chase enemy (${initDist0.toFixed(2)}m -> ${postDist0.toFixed(2)}m)`);
  assert.ok(postDist1 < initDist1 - 1.5, `Soldier 2 must chase enemy (${initDist1.toFixed(2)}m -> ${postDist1.toFixed(2)}m)`);
  assert.ok(mockEnemy.hp < hpAfterEruption, `Shadow Soldiers must damage mock enemy during 60f (${hpAfterEruption} -> ${mockEnemy.hp})`);
  assert.ok(sys.getStats().soldierHits >= 2, `Expected >=2 Shadow Soldier melee hits in 60 frames, got ${sys.getStats().soldierHits}`);
  assert.ok(
    dmgCalls.some((c) => c.meta && c.meta.source === 'shadow_soldier'),
    'Shadow Soldiers must emit damageTargets with source="shadow_soldier"'
  );

  const soldierArmor = sys.root.getObjectByName('igrisShadowSoldierArmor');
  const soldierEyes = sys.root.getObjectByName('igrisShadowSoldierEyes');
  const soldierSwords = sys.root.getObjectByName('igrisShadowSoldierSwords');
  assert.equal(soldierArmor?.visible, true);
  assert.equal(soldierArmor?.count, 2, 'Instanced Shadow Soldier armor count must be 2');
  assert.equal(soldierEyes?.count, 4, 'Instanced Shadow Soldier eyes count must be 4 (2 per knight)');
  assert.equal(soldierSwords?.count, 2, 'Instanced Shadow Soldier greatswords count must be 2');

  // --- 3D. Skill [4]: Lãnh Địa Quân Vương Bóng Tối (Monarch's Shadow Domain, cd=18s, r=26m) ---
  const domRes = sys.castSkill(3, P.pos, 0, [mockEnemy]);
  assert.equal(domRes.ok, true, 'Skill 4 (Shadow Domain) cast should succeed');
  assert.equal(sys.getCooldowns()[3], 18.0, 'Skill 4 cooldown must start at 18s');
  assert.equal(sys.isDomainActive(), true, 'isDomainActive() must be true after casting Skill 4');

  stepFrames(30, 1 / 60, [mockEnemy]);
  const domeObj = sys.root.getObjectByName('igrisDomainSkyDome');
  const mandalaObj = sys.root.getObjectByName('igrisDomainMandala');
  const pillarsObj = sys.root.getObjectByName('igrisDomainPillars');
  assert.equal(domeObj?.visible, true, 'Domain sky dome must be visible');
  assert.equal(mandalaObj?.visible, true, 'Domain ground rune mandala must be visible');
  assert.equal(mandalaObj.rotation.x, 0, 'Domain ground mandala must stay strictly flat (rotation.x === 0)');
  assert.equal(mandalaObj.rotation.z, 0, 'Domain ground mandala must stay strictly flat (rotation.z === 0)');
  assert.equal(pillarsObj?.visible, true, 'Domain shadow pillars must be visible');
  assert.equal(pillarsObj?.count, 8, 'Domain must raise 8 shadow pillars');

  // Advance 10.2s so Domain completes cleanly
  stepFrames(210, 0.05, [mockEnemy]);
  assert.equal(sys.isDomainActive(), false, 'Domain must expire cleanly after 10s');
  assert.equal(domeObj?.visible, false, 'Domain sky dome must hide on expiry');
  assert.equal(mandalaObj?.visible, false, 'Domain ground mandala must hide on expiry');
  assert.equal(pillarsObj?.visible, false, 'Domain shadow pillars must hide on expiry');

  // --- 3E. Skill [5]: Bước Nhảy Huyết Ảnh (Shadow Blink Execution, cd=4.5s, 18m or behind enemy in 26m) ---
  // Case 1: Empty air -> 18m forward shadow-step!
  P.pos.set(0, 0, 0);
  P.face = 0;
  const blinkOpen = sys.castSkill(4, P.pos, 0, []);
  assert.equal(blinkOpen.ok, true, 'Skill 5 open-field cast should succeed');
  assert.equal(blinkOpen.backstab, false);
  assert.equal(sys.getCooldowns()[4], 4.5, 'Skill 5 cooldown must start at 4.5s');
  assert.ok(Math.abs(P.pos.z - 18.0) < 0.05, `Shadow Blink without target must teleport 18m forward, got z=${P.pos.z.toFixed(2)}`);

  // Advance 5.0s so Skill 5 comes off cooldown
  stepFrames(100, 0.05, []);
  assert.equal(sys.getCooldowns()[4], 0, 'Skill 5 cooldown should reach 0 after 5s');

  // Case 2: Enemy within 26m -> instant teleport directly BEHIND enemy + backstab cleave!
  P.pos.set(0, 0, 0);
  const blinkTarget = { id: 'elite_target', pos: new THREE.Vector3(0, 0, 20.0), hp: 200, maxHp: 200, active: true };
  const blinkBackstab = sys.castSkill(4, P.pos, 0, [blinkTarget]);
  assert.equal(blinkBackstab.ok, true, 'Skill 5 backstab cast should succeed');
  assert.equal(blinkBackstab.backstab, true, 'Shadow Blink must lock behind nearest enemy within 26m');
  assert.ok(P.pos.z > 20.5 && P.pos.z < 23.0, `Must teleport directly behind enemy at z=20 -> got z=${P.pos.z.toFixed(2)}`);
  assert.ok(blinkTarget.hp < 200, `Backstab cleave must damage locked target (hp=${blinkTarget.hp})`);

  // --- 3F. Advance remaining ARISE soldier lifetime (25s) & VFX -> verify STRICT 0 DC IDLE! ---
  stepFrames(240, 0.05, []); // +12s (total elapsed since ARISE > 25s + all VFX decayed)
  assert.equal(sys.getShadowSoldiers().length, 0, 'ARISE soldiers must expire cleanly after 25s');
  const idleAfterStats = sys.getStats();
  assert.equal(idleAfterStats.drawCalls, 0, `Expected strictly 0 DC when idle after expiry, got ${idleAfterStats.drawCalls}`);
  assert.equal(idleAfterStats.naNCount, 0, 'Expected 0 NaN after expiry');

  // --- 3G. NaN input resilience ---
  sys.update(NaN, Infinity, { x: NaN, y: Infinity, z: NaN }, null);
  assert.equal(sys.getStats().naNCount, 0, 'Must maintain 0 NaN under NaN/Infinity inputs');

  // --- 3H. Clean idempotent dispose() ---
  sys.dispose();
  assert.equal(scene.children.length, 0, 'dispose() must remove root cleanly from scene');
  assert.equal(sys.getStats().drawCalls, 0, 'dispose() must report 0 drawCalls');
  assert.equal(sys.isDomainActive(), false);
  assert.deepEqual(sys.getShadowSoldiers(), []);
  sys.dispose(); // idempotent double-dispose
  assert.equal(sys.castSkill(0, P.pos, 0).ok, false, 'castSkill after dispose must fail cleanly');

  console.log(
    `  PASS: All 5 Igris skills verified (${skillShaders.shaderCount} shaders / ${skillShaders.varyingChecks} varyings 0 pow(), ` +
    `ARISE 2 soldiers chased & landed ${idleAfterStats.soldierHits} hits in 60f, Domain lifecycle OK, ` +
    `Shadow Blink 18m & backstab OK, 0 DC idle -> active -> 0 DC idle, 0 NaN, clean dispose).`
  );
}

console.log('\nALL IGRIS LEGEND VERIFICATION CHECKS PASSED!');
