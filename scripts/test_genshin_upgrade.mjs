// node scripts/test_genshin_upgrade.mjs
// Wave 33 Verification Suite — Genshin Impact Peak Visuals, Village Detail Pack,
// Elemental Reactions, Exploration Loop, Wind Glider, Plunge Attack & Footsteps:
//   1. Static & ANGLE/D3D11 Safety (0 unguarded pow(, live ShaderMaterial varying match, wiring audit)
//   2. Genshin Atmosphere & Toon Ramp (day/sunset/night/indoor, presets 0..4, <= 4 DC outdoors, 0 DC indoors, dispose)
//   3. Village Detail Pack & Village Integration (statuePos clearance, <= 22 extra DC, 60f day/night, cutaway & doors, dispose)
//   4. Genshin Gameplay & Locomotion (4 reactions + 1.35x shred + 3rd Astral Resonance, Combo D->SSS,
//      strict 7-arg burst, 12 chests, 10 Aetherculus, 3 Seelies, 6 Updrafts, Statue heal/Lv1->5,
//      Plunge impact, Wind Glider startGlide + single-Space mid-air + updraft + -2.15m/s + banking,
//      Plunge -22m/s dive + callback + kneel, onFootstep emissions, 0 NaN, clean dispose)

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
  createGenshinUniforms,
  createGenshinRamp,
  updateGenshinFrame,
  GENSHIN_GRADE_SHADER
} = await import('../src/render/genshin_toon.js');
const { createGenshinAtmosphere } = await import('../src/render/genshin_atmosphere.js');
const { buildVillageDetailPack } = await import('../src/world/village_detail_pack.js');
const { buildAnimeVillage, VILLAGE_SPOTS } = await import('../src/world/village.js');
const { ELEMENTS, createGenshinGameplay } = await import('../src/world/genshin_gameplay.js');
const { createLocomotionController } = await import('../src/world/locomotion.js');
hooks.deregister();

/* ============================================================================
 * HELPERS: BALANCED pow() GUARD AUDITOR, GLSL VARYING MATCHER & NaN SCANNERS
 * ============================================================================ */

function findPowCalls(src) {
  const results = [];
  const re = /\bpow\s*\(/g;
  let m;
  while ((m = re.exec(src)) !== null) {
    const startIdx = m.index;
    const openParen = src.indexOf('(', startIdx);
    let depth = 0;
    let commaIdx = -1;
    let closeIdx = -1;
    for (let i = openParen; i < src.length; i++) {
      const ch = src[i];
      if (ch === '(') depth++;
      else if (ch === ')') {
        depth--;
        if (depth === 0) {
          closeIdx = i;
          break;
        }
      } else if (ch === ',' && depth === 1 && commaIdx === -1) {
        commaIdx = i;
      }
    }
    const line = src.slice(0, startIdx).split('\n').length;
    const arg0 = commaIdx > openParen ? src.slice(openParen + 1, commaIdx).trim() : '';
    const snippet = closeIdx > startIdx ? src.slice(startIdx, closeIdx + 1) : src.slice(startIdx, startIdx + 40);
    // Guarded iff base arg is max(<expr>, <positive literal>) or max(<positive literal>, <expr>)
    const guarded = /^max\s*\([\s\S]*,\s*(?:0?\.\d*[1-9]\d*|1e-\d+|\d+\.\d*[1-9]\d*|[1-9]\d*(?:\.\d+)?)\s*\)$/.test(arg0)
      || /^max\s*\(\s*(?:0?\.\d*[1-9]\d*|1e-\d+|\d+\.\d*[1-9]\d*|[1-9]\d*(?:\.\d+)?)\s*,[\s\S]*\)$/.test(arg0);
    results.push({ line, arg0, snippet, guarded });
  }
  return results;
}

function parseGlslVaryings(shaderSrc) {
  const clean = shaderSrc
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/\/\/[^\n]*/g, '');
  const map = new Map();
  const re = /\b(?:(?:flat|smooth|noperspective|centroid)\s+)?varying\s+(?:(?:lowp|mediump|highp)\s+)?([a-zA-Z_]\w*)\s+([^;]+);/g;
  let m;
  while ((m = re.exec(clean)) !== null) {
    const type = m[1];
    const decls = m[2].split(',');
    for (const raw of decls) {
      const name = raw.trim().replace(/\[[^\]]*\]$/, '').trim();
      if (!name) continue;
      if (map.has(name)) {
        assert.equal(map.get(name), type, `Duplicate varying '${name}' with mismatched types`);
      }
      map.set(name, type);
    }
  }
  return map;
}

function verifyGlslPair(vertexShader, fragmentShader, label) {
  assert.equal(typeof vertexShader, 'string', `${label}: vertexShader must be string`);
  assert.equal(typeof fragmentShader, 'string', `${label}: fragmentShader must be string`);
  const vertV = parseGlslVaryings(vertexShader);
  const fragV = parseGlslVaryings(fragmentShader);

  for (const [name, fType] of fragV.entries()) {
    assert.ok(vertV.has(name), `${label}: fragment varying '${name}' (${fType}) missing from vertexShader`);
    assert.equal(
      vertV.get(name),
      fType,
      `${label}: varying '${name}' type mismatch (vert=${vertV.get(name)}, frag=${fType})`
    );
  }
  for (const [name, vType] of vertV.entries()) {
    if (fragV.has(name)) {
      assert.equal(fragV.get(name), vType, `${label}: varying '${name}' type mismatch`);
    }
  }

  const unguardedVert = findPowCalls(vertexShader).filter((p) => !p.guarded);
  const unguardedFrag = findPowCalls(fragmentShader).filter((p) => !p.guarded);
  assert.equal(unguardedVert.length, 0, `${label}: unguarded pow() in vertexShader: ${JSON.stringify(unguardedVert)}`);
  assert.equal(unguardedFrag.length, 0, `${label}: unguarded pow() in fragmentShader: ${JSON.stringify(unguardedFrag)}`);
  return { vertVaryings: vertV.size, fragVaryings: fragV.size };
}

function auditSceneShaderMaterials(rootObj, label) {
  const seen = new Set();
  const audited = [];
  rootObj.traverse((obj) => {
    const mats = Array.isArray(obj.material) ? obj.material : (obj.material ? [obj.material] : []);
    for (const mat of mats) {
      if (!mat || !mat.isShaderMaterial || seen.has(mat)) continue;
      seen.add(mat);
      const res = verifyGlslPair(mat.vertexShader, mat.fragmentShader, `${label}/${obj.name || mat.name || mat.type}`);
      audited.push({ name: obj.name || mat.name || 'ShaderMaterial', ...res });
    }
  });
  return audited;
}

function scanObject3DForNaN(rootObj, label) {
  let checkedFloats = 0;
  rootObj.updateMatrixWorld(true);
  rootObj.traverse((obj) => {
    for (let i = 0; i < 16; i++) {
      const v = obj.matrixWorld.elements[i];
      assert.ok(Number.isFinite(v), `${label}: matrixWorld[${i}] non-finite on ${obj.name || obj.type}`);
      checkedFloats++;
    }
    if (obj.isInstancedMesh && obj.instanceMatrix && obj.instanceMatrix.array) {
      const arr = obj.instanceMatrix.array;
      const lim = Math.min(arr.length, Math.max(0, obj.count) * 16);
      for (let i = 0; i < lim; i++) {
        assert.ok(Number.isFinite(arr[i]), `${label}: instanceMatrix[${i}] non-finite on ${obj.name || obj.type}`);
        checkedFloats++;
      }
    }
    if (obj.geometry && obj.geometry.attributes) {
      for (const [attrName, attr] of Object.entries(obj.geometry.attributes)) {
        if (!attr || !attr.array) continue;
        const arr = attr.array;
        for (let i = 0; i < arr.length; i++) {
          assert.ok(Number.isFinite(arr[i]), `${label}: geo.${attrName}[${i}] non-finite on ${obj.name || obj.type}`);
          checkedFloats++;
        }
      }
    }
    const mats = Array.isArray(obj.material) ? obj.material : (obj.material ? [obj.material] : []);
    for (const mat of mats) {
      if (mat && mat.uniforms) {
        for (const [uName, u] of Object.entries(mat.uniforms)) {
          if (!u) continue;
          const val = u.value;
          if (typeof val === 'number') {
            assert.ok(Number.isFinite(val), `${label}: uniform ${uName} non-finite (${val})`);
            checkedFloats++;
          } else if (val && val.isVector3) {
            assert.ok(Number.isFinite(val.x) && Number.isFinite(val.y) && Number.isFinite(val.z), `${label}: uniform vec3 ${uName} non-finite`);
            checkedFloats += 3;
          } else if (val && val.isColor) {
            assert.ok(Number.isFinite(val.r) && Number.isFinite(val.g) && Number.isFinite(val.b), `${label}: uniform color ${uName} non-finite`);
            checkedFloats += 3;
          }
        }
      }
    }
  });
  return checkedFloats;
}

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

/* ============================================================================
 * PART 1: STATIC & ANGLE/D3D11 SAFETY + WIRING AUDIT
 * ============================================================================ */
console.log('--- PART 1: Static, ANGLE/D3D11 Safety & Wiring Audit ---');
{
  const auditFiles = [
    { rel: '../src/render/genshin_toon.js', allowGuardedPow: true },
    { rel: '../src/render/genshin_atmosphere.js', allowGuardedPow: false },
    { rel: '../src/world/village_detail_pack.js', allowGuardedPow: false },
    { rel: '../src/world/genshin_gameplay.js', allowGuardedPow: false },
    { rel: '../src/world/locomotion.js', allowGuardedPow: false }
  ];

  let totalPowGuarded = 0;
  for (const f of auditFiles) {
    const src = await readFile(new URL(f.rel, import.meta.url), 'utf8');
    const calls = findPowCalls(src);
    const unguarded = calls.filter((c) => !c.guarded);
    assert.equal(
      unguarded.length,
      0,
      `${f.rel} has ${unguarded.length} unguarded pow() call(s): ${JSON.stringify(unguarded)}`
    );
    if (!f.allowGuardedPow) {
      assert.equal(calls.length, 0, `${f.rel} must have 0 raw pow( calls, found ${calls.length}`);
    }
    totalPowGuarded += calls.length;
  }

  // Verify GENSHIN_GRADE_SHADER vertex/fragment varying match & guarded pow
  verifyGlslPair(GENSHIN_GRADE_SHADER.vertexShader, GENSHIN_GRADE_SHADER.fragmentShader, 'GENSHIN_GRADE_SHADER');

  // Verify wiring in anime_open_world_rpg.html, play.mjs, test-watch.mjs, src/world/village.js
  const htmlSrc = await readFile(new URL('../anime_open_world_rpg.html', import.meta.url), 'utf8');
  const playSrc = await readFile(new URL('../play.mjs', import.meta.url), 'utf8');
  const watchSrc = await readFile(new URL('../test-watch.mjs', import.meta.url), 'utf8');
  const villageSrc = await readFile(new URL('../src/world/village.js', import.meta.url), 'utf8');

  // All 3 new modules registered in play.mjs & test-watch.mjs
  for (const modName of ['genshin_atmosphere.js', 'village_detail_pack.js', 'genshin_gameplay.js']) {
    assert.ok(playSrc.includes(modName), `play.mjs must reference ${modName}`);
    assert.ok(watchSrc.includes(modName), `test-watch.mjs must serve & require ${modName}`);
  }
  assert.match(htmlSrc, /from\s+['"]\.\/src\/render\/genshin_atmosphere\.js['"]/, 'HTML must import genshin_atmosphere.js');
  assert.match(htmlSrc, /from\s+['"]\.\/src\/world\/genshin_gameplay\.js['"]/, 'HTML must import genshin_gameplay.js');
  assert.match(villageSrc, /from\s+['"]\.\/village_detail_pack\.js['"]/, 'village.js must import village_detail_pack.js');
  assert.match(htmlSrc, /createGenshinAtmosphere\s*\(/, 'HTML must instantiate createGenshinAtmosphere');
  assert.match(htmlSrc, /createGenshinGameplay\s*\(/, 'HTML must instantiate createGenshinGameplay');

  // HUD elements & Wind Glider builder in HTML
  assert.match(htmlSrc, /id="explorePill"|id='explorePill'/, 'HTML must define #explorePill');
  assert.match(htmlSrc, /id="glideBadge"|id='glideBadge'/, 'HTML must define #glideBadge');
  assert.match(htmlSrc, /function\s+buildWindGlider\s*\(/, 'HTML must define buildWindGlider()');
  assert.match(htmlSrc, /buildWindGlider\s*\(\s*\)/, 'HTML must invoke buildWindGlider()');

  // All window.__aw Genshin QA hooks
  const awIdx = htmlSrc.indexOf('window.__aw=Object.assign');
  assert.ok(awIdx > 0, 'HTML must expose window.__aw=Object.assign(...)');
  const awBlock = htmlSrc.slice(awIdx, awIdx + 6500);
  const requiredHooks = [
    'genshinAtmo',
    'genshinGameplay',
    'startGlide',
    'triggerPlunge',
    'triggerReactionTest',
    'tpStatue',
    'tpNearestChest',
    'tpNearestOculus',
    'getGenshinStats'
  ];
  for (const hook of requiredHooks) {
    assert.ok(awBlock.includes(hook), `window.__aw must expose '${hook}'`);
  }

  console.log(
    `  PASS: 0 unguarded pow( across all 5 files (${totalPowGuarded} max-guarded pow( in genshin_toon.js, 0 total in 4 others); ` +
    `3 new modules + #explorePill + #glideBadge + buildWindGlider + ${requiredHooks.length} window.__aw QA hooks verified.`
  );
}

/* ============================================================================
 * PART 2: GENSHIN ATMOSPHERE (genshin_atmosphere.js) & TOON RAMP (genshin_toon.js)
 * ============================================================================ */
console.log('--- PART 2: Genshin Atmosphere & Toon Ramp ---');
let atmoShaderCount = 0;
let atmoPeakOutdoorDC = 0;
{
  // 2A. Verify genshin_toon.js headless ramp + uniforms + golden-hour update
  const U = createGenshinUniforms(THREE);
  const ramp = createGenshinRamp(THREE, 2);
  assert.ok(ramp && ramp.isTexture, 'createGenshinRamp must return a valid Texture in Node headless mode');
  ramp.userData.repaint(0);
  ramp.userData.repaint(1);
  ramp.userData.repaint(2);
  const headObj = new THREE.Object3D();
  headObj.rotation.set(0.1, 0.5, 0);
  updateGenshinFrame(THREE, U, { sunDir: new THREE.Vector3(0.8, 0.14, 0.3), head: headObj, night: 0.0 });
  assert.ok(U.gGolden.value > 0.6, `Golden hour uniform must peak near low sun, got ${U.gGolden.value}`);
  updateGenshinFrame(THREE, U, { sunDir: new THREE.Vector3(0.3, -0.4, 0.2), head: headObj, night: 1.0 });
  assert.equal(U.gNight.value, 1.0, 'gNight must clamp to 1.0');
  ramp.dispose();

  // 2B. Instantiate & exercise createGenshinAtmosphere across day/sunset/night/indoor + presets 0..4
  const scene = new THREE.Scene();
  const S = { preset: 3 };
  const atmo = createGenshinAtmosphere({ THREE, scene, S });

  // Audit all live ShaderMaterial vertex/fragment varyings
  const audited = auditSceneShaderMaterials(scene, 'genshin_atmosphere');
  atmoShaderCount = audited.length;
  assert.equal(atmoShaderCount, 3, `Expected 3 live ShaderMaterials in genshin_atmosphere, got ${atmoShaderCount}`);

  const playerPos = new THREE.Vector3(12, 1.5, -8);
  const camera = new THREE.PerspectiveCamera(50, 16 / 9, 0.1, 500);
  camera.position.set(12, 4.5, -2);
  camera.updateMatrixWorld(true);

  const daySun = new THREE.Vector3(0.45, 0.78, 0.35).normalize();
  const sunsetSun = new THREE.Vector3(0.92, 0.14, 0.28).normalize();
  const nightSun = new THREE.Vector3(-0.3, -0.55, -0.4).normalize();

  // Daytime stepping
  let t = 0;
  for (let i = 0; i < 20; i++) {
    t += 1 / 60;
    playerPos.x += 0.25;
    atmo.update(1 / 60, t, playerPos, camera, daySun, 0.0, false);
  }
  const dayStats = atmo.getStats();
  atmoPeakOutdoorDC = Math.max(atmoPeakOutdoorDC, dayStats.drawCalls);
  assert.ok(dayStats.drawCalls >= 1 && dayStats.drawCalls <= 4, `Daytime DC must be 1..4, got ${dayStats.drawCalls}`);
  assert.ok(dayStats.godRayAlpha > 0.08 && dayStats.godRayAlpha <= 0.16, `Daytime godRayAlpha must be 0.08..0.16, got ${dayStats.godRayAlpha}`);
  scanObject3DForNaN(scene, 'atmo_day');

  // Sunset / Golden hour stepping
  for (let i = 0; i < 15; i++) {
    t += 1 / 60;
    atmo.update(1 / 60, t, playerPos, camera, sunsetSun, 0.08, false);
  }
  const sunsetStats = atmo.getStats();
  atmoPeakOutdoorDC = Math.max(atmoPeakOutdoorDC, sunsetStats.drawCalls);
  assert.ok(sunsetStats.drawCalls <= 4, `Sunset DC must be <= 4, got ${sunsetStats.drawCalls}`);
  assert.ok(sunsetStats.godRayAlpha >= dayStats.godRayAlpha && sunsetStats.godRayAlpha <= 0.16, `Sunset godRayAlpha should glow warmly <= 0.16, got ${sunsetStats.godRayAlpha}`);
  scanObject3DForNaN(scene, 'atmo_sunset');

  // Deep Night stepping: godRayAlpha dims cleanly to 0
  for (let i = 0; i < 15; i++) {
    t += 1 / 60;
    atmo.update(1 / 60, t, playerPos, camera, nightSun, 1.0, false);
  }
  const nightStats = atmo.getStats();
  assert.ok(nightStats.drawCalls <= 4, `Night DC must be <= 4, got ${nightStats.drawCalls}`);
  assert.equal(nightStats.godRayAlpha, 0, `Deep night godRayAlpha must dim to 0, got ${nightStats.godRayAlpha}`);
  scanObject3DForNaN(scene, 'atmo_night');

  // Also test high night factor (0.85) with sun above horizon to verify nightFade dims god-rays
  atmo.update(1 / 60, t + 0.016, playerPos, camera, daySun, 0.85, false);
  assert.equal(atmo.getStats().godRayAlpha, 0, `godRayAlpha at night=0.85 must dim to 0, got ${atmo.getStats().godRayAlpha}`);

  // Indoor shutdown: strictly 0 DC & 0 visible meshes
  atmo.update(1 / 60, t + 0.032, playerPos, camera, daySun, 0.0, true);
  const indoorStats = atmo.getStats();
  assert.equal(indoorStats.drawCalls, 0, `Indoor DC must be 0, got ${indoorStats.drawCalls}`);
  assert.equal(indoorStats.visibleMeshes, 0, `Indoor visibleMeshes must be 0, got ${indoorStats.visibleMeshes}`);
  assert.equal(indoorStats.godRayAlpha, 0, `Indoor godRayAlpha must be 0`);

  // Presets 0..4 scaling + NaN input resilience
  const presetCounts = [];
  for (let p = 0; p <= 4; p++) {
    S.preset = p;
    t += 1 / 60;
    atmo.update(1 / 60, t, playerPos, camera, daySun, 0.0, false);
    const st = atmo.getStats();
    atmoPeakOutdoorDC = Math.max(atmoPeakOutdoorDC, st.drawCalls);
    assert.ok(st.drawCalls <= 4, `Preset ${p} DC must be <= 4, got ${st.drawCalls}`);
    presetCounts.push({ p, dc: st.drawCalls, rib: st.ribbonCount, motes: st.moteCount });
    scanObject3DForNaN(scene, `atmo_preset_${p}`);
  }
  assert.ok(presetCounts[0].motes < presetCounts[3].motes, 'Motes must scale up from preset 0 to preset 3');
  assert.ok(presetCounts[0].rib < presetCounts[3].rib, 'Ribbons must scale up from preset 0 to preset 3');

  // Deliberate NaN guard check
  atmo.update(NaN, NaN, { x: NaN, y: Infinity, z: -Infinity }, camera, { x: 0, y: 0, z: 0 }, NaN, false);
  scanObject3DForNaN(scene, 'atmo_nan_guard');

  // Clean dispose -> 0 scene children
  atmo.dispose();
  assert.equal(scene.children.length, 0, `atmo.dispose() must leave 0 scene children, left ${scene.children.length}`);
  assert.equal(atmo.getStats().drawCalls, 0, 'atmo.getStats().drawCalls must be 0 after dispose');

  console.log(
    `  PASS: ${atmoShaderCount} ShaderMaterials verified; outdoorDC=${atmoPeakOutdoorDC} (<=4), indoorDC=0, ` +
    `godRayAlpha(day=${dayStats.godRayAlpha.toFixed(3)}, sunset=${sunsetStats.godRayAlpha.toFixed(3)}, night=${nightStats.godRayAlpha}), ` +
    `presets 0..4 motes=[${presetCounts.map((c) => c.motes).join(',')}], 0 NaN, dispose->0 children.`
  );
}

/* ============================================================================
 * PART 3: VILLAGE DETAIL PACK (village_detail_pack.js & village.js)
 * ============================================================================ */
console.log('--- PART 3: Village Detail Pack & Village Integration ---');
let detailExtraDC = 0;
let detailShaderCount = 0;
{
  const groundY = (x, z) => Math.sin(x * 0.03) * 0.15 + Math.cos(z * 0.03) * 0.15;

  // 3A. Standalone buildVillageDetailPack check
  const standaloneParent = new THREE.Group();
  const standaloneCols = [];
  const standalonePack = buildVillageDetailPack({
    THREE,
    parentGroup: standaloneParent,
    groundY,
    STATIC_COLS: standaloneCols
  });
  const standaloneStats = standalonePack.getStats();
  assert.ok(standaloneStats.totalDrawCalls <= 22, `Standalone detailPack DC must be <= 22, got ${standaloneStats.totalDrawCalls}`);
  standalonePack.update(1 / 60, 1.2, 0.5);
  scanObject3DForNaN(standaloneParent, 'standalone_detail_pack');
  standalonePack.dispose();
  assert.equal(standaloneParent.children.length, 0, 'Standalone detailPack.dispose() must remove root from parentGroup');

  // 3B. Full buildAnimeVillage integration check
  const scene = new THREE.Scene();
  const staticCols = [];
  const villageSys = buildAnimeVillage({
    THREE,
    scene,
    groundY,
    WATER_Y: -1.2,
    STATIC_COLS: staticCols
  });

  assert.ok(villageSys && villageSys.statuePos, 'villageSys.statuePos must be exposed');
  assert.ok(villageSys.detailPack, 'villageSys.detailPack must be exposed');

  const sp = villageSys.statuePos;
  assert.ok(
    Number.isFinite(sp.x) && Number.isFinite(sp.y) && Number.isFinite(sp.z),
    `villageSys.statuePos must be finite, got ${JSON.stringify(sp)}`
  );

  // Verify statue clearance from VILLAGE_SPOTS (kaitoStart, ayaka, hana)
  const clearances = {};
  for (const key of ['kaitoStart', 'ayaka', 'hana']) {
    const spot = VILLAGE_SPOTS[key];
    assert.ok(spot, `VILLAGE_SPOTS.${key} must exist`);
    const dist = Math.hypot(sp.x - spot.x, sp.z - spot.z);
    clearances[key] = dist;
    assert.ok(dist >= 3.0, `Statue (${sp.x},${sp.z}) too close to VILLAGE_SPOTS.${key} (${spot.x},${spot.z}): ${dist.toFixed(2)}m`);
  }

  // Verify <= 22 extra DC & audit any live ShaderMaterials on detailPack
  const dStats = villageSys.detailPack.getStats();
  detailExtraDC = dStats.totalDrawCalls;
  assert.ok(detailExtraDC > 0 && detailExtraDC <= 22, `village detailPack extra DC must be 1..22, got ${detailExtraDC}`);
  const dpShaders = auditSceneShaderMaterials(villageSys.detailPack.root, 'village_detail_pack');
  detailShaderCount = dpShaders.length;

  // Step 60 frames daytime + 60 frames nighttime with 0 NaN
  const pPos = new THREE.Vector3(0, groundY(0, 0), 0);
  const cPos = new THREE.Vector3(0, 4.5, 6);
  let t = 0;
  for (let i = 0; i < 60; i++) {
    t += 1 / 60;
    villageSys.update(1 / 60, t, 0.0, pPos, cPos);
  }
  scanObject3DForNaN(villageSys.detailPack.root, 'village_detail_day60');

  for (let i = 0; i < 60; i++) {
    t += 1 / 60;
    villageSys.update(1 / 60, t, 1.0, pPos, cPos);
  }
  scanObject3DForNaN(villageSys.detailPack.root, 'village_detail_night60');

  // Verify interior cutaway & door interaction still work cleanly!
  assert.ok(Array.isArray(villageSys.enterableHouses) && villageSys.enterableHouses.length >= 5, 'Must have enterable houses');
  const testHouse = villageSys.enterableHouses.find((h) => h.doorPos);
  assert.ok(testHouse && testHouse.doorPos, 'Must find an enterable house with doorPos');

  const dp = testHouse.doorPos;
  const prompt = villageSys.getInteractPrompt(dp);
  assert.ok(prompt && typeof prompt === 'string' && prompt.length > 0, `getInteractPrompt near door must return prompt, got ${prompt}`);
  const interacted = villageSys.interact(dp);
  assert.equal(interacted, true, 'villageSys.interact(doorPos) must open the sliding door');

  // Step door opening animation
  for (let i = 0; i < 25; i++) {
    t += 1 / 60;
    villageSys.update(1 / 60, t, 0.2, new THREE.Vector3(dp.x, dp.y, dp.z), new THREE.Vector3(dp.x, dp.y + 2.5, dp.z + 3));
  }

  // Step player INSIDE house -> verify cutaway triggers cleanly & detailPack syncs with 0 NaN
  const insidePos = new THREE.Vector3(testHouse.x, testHouse.floor1Y + 0.1, testHouse.z);
  const insideCam = new THREE.Vector3(testHouse.x, testHouse.floor1Y + 3.0, testHouse.z + 4.0);
  const activeIdx = villageSys.houseAt(insidePos.x, insidePos.z, insidePos.y);
  assert.equal(activeIdx, testHouse.idx, `houseAt inside ${testHouse.name} must return ${testHouse.idx}, got ${activeIdx}`);
  villageSys.update(1 / 60, t + 0.016, 0.2, insidePos, insideCam);
  scanObject3DForNaN(villageSys.detailPack.root, 'village_cutaway_inside');

  // Step player back OUTSIDE house -> verify exterior shell & detailPack restore cleanly
  villageSys.update(1 / 60, t + 0.032, 0.2, pPos, cPos);
  assert.equal(villageSys.houseAt(pPos.x, pPos.z, pPos.y), -1, 'houseAt at plaza origin must return -1');
  scanObject3DForNaN(villageSys.detailPack.root, 'village_cutaway_outside');

  // Clean dispose -> 0 scene children
  villageSys.dispose();
  assert.equal(scene.children.length, 0, `villageSys.dispose() must leave 0 scene children, left ${scene.children.length}`);
  assert.equal(villageSys.detailPack.root.parent, null, 'detailPack.root must detach on dispose');

  console.log(
    `  PASS: statuePos=(${sp.x.toFixed(1)},${sp.y.toFixed(2)},${sp.z.toFixed(1)}) clear of ` +
    `kaitoStart(${clearances.kaitoStart.toFixed(2)}m)/ayaka(${clearances.ayaka.toFixed(2)}m)/hana(${clearances.hana.toFixed(2)}m), ` +
    `extraDC=${detailExtraDC} (<=22, ${dStats.meshCount}m+${dStats.instancedCount}im), ` +
    `60f day+60f night 0 NaN, door & cutaway verified on '${testHouse.name}', dispose->0 children.`
  );
}

/* ============================================================================
 * PART 4A: GENSHIN GAMEPLAY (genshin_gameplay.js)
 * ============================================================================ */
console.log('--- PART 4A: Genshin Gameplay (Reactions, Combo, 12 Chests, 10 Oculi, 3 Seelies, 6 Updrafts, Statue) ---');
let gpShaderCount = 0;
let gpPeakDC = 0;
let strictBurstCalls = 0;
{
  const scene = new THREE.Scene();
  const groundY = (x, z) => Math.sin(x * 0.02) * 0.2 + Math.cos(z * 0.02) * 0.2;
  const statuePos = { x: 4.4, y: groundY(4.4, -5.6), z: -5.6 };

  const P = {
    pos: new THREE.Vector3(0, groundY(0, 0), 0),
    hp: 100,
    maxHp: 120,
    st: 50,
    lvl: 5,
    atkBonus: 0,
    cd: [0, 0, 4.0, 6.0, 8.0],
    dead: false,
    joyT: 0
  };
  const G = { crystals: 0 };

  let totalXp = 0;
  let shakeCount = 0;
  let hitStopCount = 0;
  const aoeEvents = [];
  const dmgPopups = [];
  const toasts = [];

  // Strict 7-arg finite numeric burst validator!
  function strictBurst(x, y, z, n, hex, spd, up) {
    assert.equal(arguments.length, 7, `burst() must receive strictly 7 args, got ${arguments.length}`);
    for (let i = 0; i < 7; i++) {
      const v = arguments[i];
      assert.equal(typeof v, 'number', `burst() arg[${i}] must be number, got ${typeof v}`);
      assert.ok(Number.isFinite(v), `burst() arg[${i}] must be finite, got ${v}`);
    }
    strictBurstCalls++;
  }

  const gp = createGenshinGameplay({
    THREE,
    scene,
    P,
    G,
    groundY,
    WATER_Y: -1.2,
    statuePos,
    burst: strictBurst,
    addShake: (amt) => { assert.ok(Number.isFinite(amt)); shakeCount++; },
    addHitStop: (ms) => { assert.ok(Number.isFinite(ms)); hitStopCount++; },
    toast: (msg) => toasts.push(String(msg)),
    logMsg: () => {},
    addXp: (xp) => { assert.ok(Number.isFinite(xp) && xp >= 0); totalXp += xp; },
    spawnDmg: (x, y, z, dmg, crit, label) => dmgPopups.push({ x, y, z, dmg, crit, label }),
    onAoEDamage: (pos, radius, dmg, kind) => aoeEvents.push({ pos: pos.clone(), radius, dmg, kind })
  });

  const newExploration = gp.snapshot();
  // Audit all live ShaderMaterials in genshin_gameplay
  const gpShaders = auditSceneShaderMaterials(scene, 'genshin_gameplay');
  gpShaderCount = gpShaders.length;
  assert.equal(gpShaderCount, 3, `Expected 3 live ShaderMaterials in genshin_gameplay, got ${gpShaderCount}`);
  assert.deepEqual(Object.keys(ELEMENTS).sort(), ['aether', 'cryo', 'electro', 'pyro']);

  // 1. All 4 Elemental Reactions + Superconduct 1.35x Shred + 3rd-Reaction Astral Resonance!
  const dummyA = { id: 'monA', pos: new THREE.Vector3(2, 0, 2) };
  const dummyB = { id: 'monB', pos: new THREE.Vector3(4, 0, 2) };
  const dummyC = { id: 'monC', pos: new THREE.Vector3(6, 0, 2) };
  const dummyD = { id: 'monD', pos: new THREE.Vector3(8, 0, 2) };

  // Reaction #1: Melt (pyro -> cryo)
  const m1 = gp.applyElement(dummyA, 'pyro', 50, dummyA.pos);
  assert.equal(m1.reaction, null);
  const m2 = gp.applyElement(dummyA, 'cryo', 60, dummyA.pos);
  assert.equal(m2.reaction, 'melt', `Expected melt, got ${m2.reaction}`);
  assert.equal(m2.mult, 2.0, `Melt mult must be 2.0, got ${m2.mult}`);
  assert.equal(m2.bonusDmg, 60, `Melt bonusDmg on 60 base must be 60, got ${m2.bonusDmg}`);
  assert.ok(hitStopCount >= 1, 'Melt should trigger addHitStop');

  // Reaction #2: Overloaded (pyro -> electro)
  gp.applyElement(dummyB, 'pyro', 40, dummyB.pos);
  const o2 = gp.applyElement(dummyB, 'electro', 40, dummyB.pos);
  assert.equal(o2.reaction, 'overloaded', `Expected overloaded, got ${o2.reaction}`);
  assert.ok(o2.bonusDmg >= 40, `Overloaded bonusDmg expected >= 40 at lvl 5, got ${o2.bonusDmg}`);
  assert.ok(shakeCount >= 1, 'Overloaded must trigger addShake');
  assert.ok(aoeEvents.some((e) => e.kind === 'overloaded' && e.radius === 5.5), 'Overloaded must invoke onAoEDamage(r=5.5)');

  // Reaction #3: Superconduct (cryo -> electro) + 1.35x shred + Astral Resonance (+22 st, -1.5s CDs)!
  const stBeforeRes = P.st;
  const cd2Before = P.cd[2];
  const cd3Before = P.cd[3];
  assert.equal(gp.getTargetShredMult(dummyC), 1.0, 'Unshredded target shredMult must be 1.0');
  gp.applyElement(dummyC, 'cryo', 40, dummyC.pos);
  const s2 = gp.applyElement(dummyC, 'electro', 40, dummyC.pos);
  assert.equal(s2.reaction, 'superconduct', `Expected superconduct, got ${s2.reaction}`);
  assert.ok(s2.bonusDmg >= 30, `Superconduct bonusDmg expected >= 30 at lvl 5, got ${s2.bonusDmg}`);
  assert.equal(gp.getTargetShredMult(dummyC), 1.35, `Superconduct must apply 1.35x shred, got ${gp.getTargetShredMult(dummyC)}`);
  assert.equal(P.st, stBeforeRes + 22, `3rd reaction Astral Resonance must grant +22 stamina (${stBeforeRes} -> ${P.st})`);
  assert.equal(P.cd[2], cd2Before - 1.5, `Astral Resonance must reduce P.cd[2] by 1.5s`);
  assert.equal(P.cd[3], cd3Before - 1.5, `Astral Resonance must reduce P.cd[3] by 1.5s`);

  // Reaction #4: Swirl (pyro -> aether)
  gp.applyElement(dummyD, 'pyro', 35, dummyD.pos);
  const w2 = gp.applyElement(dummyD, 'aether', 35, dummyD.pos);
  assert.equal(w2.reaction, 'swirl', `Expected swirl, got ${w2.reaction}`);
  assert.ok(w2.bonusDmg >= 25, `Swirl bonusDmg expected >= 25 at lvl 5, got ${w2.bonusDmg}`);
  assert.ok(aoeEvents.some((e) => e.kind === 'swirl' && e.radius === 7.5), 'Swirl must invoke onAoEDamage(r=7.5)');
  assert.equal(gp.getProgress().reactionsCount, 4, 'reactionsCount must be 4');

  // Capture true worst-case peak DC while ALL meshes (12 chest beacons, 10 oculi, 3 seelies, 6 updrafts, active rings + pillars) are visible!
  let gpTime = 0.016;
  gp.update(0.016, gpTime);
  const stFullPeak = gp.getStats();
  gpPeakDC = Math.max(gpPeakDC, stFullPeak.drawCalls);
  assert.ok(stFullPeak.drawCalls > 0 && stFullPeak.drawCalls <= 16, `Full-scene peak DC must be 1..16, got ${stFullPeak.drawCalls}`);
  assert.equal(stFullPeak.naNCount, 0, 'Full-scene peak naNCount must be 0');
  scanObject3DForNaN(scene, 'genshin_gameplay_full_peak');

  // 2. Combo Rank progression (D -> C -> B -> A -> S -> SS -> SSS)
  const seenRanks = new Set();
  for (let i = 0; i < 30; i++) {
    const res = gp.registerCombatHit(i === 0 ? 35 : 55, (i > 0 && i % 4 === 0) ? 'melt' : null);
    seenRanks.add(res.comboRank);
  }
  for (const r of ['D', 'C', 'B', 'A', 'S', 'SS', 'SSS']) {
    assert.ok(seenRanks.has(r), `Combo rank progression missing tier '${r}', saw [${[...seenRanks].join(',')}]`);
  }
  assert.equal(gp.getProgress().comboRank, 'SSS');

  // 3. Test 6 Updraft Wind Currents returning positive lift
  const updraftCoords = [
    [4.5, -11.5],
    [13.2, 6.2],
    [-9.0, -33.5],
    [26.5, 10.5],
    [-25.5, 24.0],
    [42.0, -22.5]
  ];
  let updraftLifts = [];
  for (const [ux, uz] of updraftCoords) {
    const uy = groundY(ux, uz);
    const lift = gp.getUpdraftForce({ x: ux, y: uy + 1.5, z: uz });
    assert.ok(lift > 5.0, `Updraft at (${ux},${uz}) must return strong positive lift, got ${lift}`);
    updraftLifts.push(lift);
  }
  assert.equal(gp.getUpdraftForce({ x: 999, y: 1, z: 999 }), 0, 'Far outside updraft must return 0');

  // 4. Advance all 3 Guiding Seelies across their waypoints to Courts (unlocks 3 Precious Chests!)
  const seelieWaypoints = [
    [{ x: -14.0, z: 18.0 }, { x: -18.0, z: 23.5 }, { x: -21.2, z: 28.0 }, { x: -24.0, z: 32.0 }],
    [{ x: 22.0, z: -16.0 }, { x: 27.0, z: -21.2 }, { x: 31.8, z: -26.8 }, { x: 36.0, z: -32.0 }],
    [{ x: 34.0, z: 14.0 }, { x: 41.5, z: 18.0 }, { x: 49.0, z: 22.2 }, { x: 56.0, z: 26.0 }]
  ];
  for (let si = 0; si < seelieWaypoints.length; si++) {
    const wps = seelieWaypoints[si];
    for (let wi = 0; wi < wps.length - 1; wi++) {
      P.pos.set(wps[wi].x, groundY(wps[wi].x, wps[wi].z), wps[wi].z);
      // Step ~2.0s so Seelie nudges & glides cleanly to next waypoint
      for (let f = 0; f < 45; f++) {
        gpTime += 0.05;
        gp.update(0.05, gpTime);
      }
    }
  }
  assert.equal(gp.getProgress().seeliesHome, 3, `All 3 Seelies must reach Courts, got ${gp.getProgress().seeliesHome}`);

  // 5. Open all 12 Treasure Chests (9 scenic + 3 unlocked Seelie Precious Chests)
  for (let i = 0; i < 12; i++) {
    const nc = gp.getNearestChest();
    assert.ok(nc && !nc.locked, `Chest #${i + 1} must exist and be unlocked, got ${JSON.stringify(nc)}`);
    P.pos.set(nc.x, nc.y, nc.z);
    const pr = gp.getNearbyPrompt();
    assert.ok(pr && pr.kind === 'chest', `Expected chest prompt at ${nc.id}, got ${JSON.stringify(pr)}`);
    assert.equal(gp.tryInteract(), true, `tryInteract() must open chest ${nc.id}`);
    gpTime += 0.05;
    gp.update(0.05, gpTime);
  }
  assert.equal(gp.getProgress().chestsOpened, 12, `Expected 12/12 chests opened, got ${gp.getProgress().chestsOpened}`);
  assert.equal(gp.getNearestChest(), null, 'No unopened chests should remain');
  assert.ok(G.crystals >= 40, `Opening 12 chests must award crystals, got ${G.crystals}`);
  assert.ok(P.atkBonus >= 10, `Opening 5 Precious chests must award +10 ATK, got ${P.atkBonus}`);

  // 6. Collect all 10 Floating Aetherculus
  const maxHpBeforeOculi = P.maxHp;
  for (let i = 0; i < 10; i++) {
    const no = gp.getNearestOculus();
    assert.ok(no, `Oculus #${i + 1} must exist`);
    P.pos.set(no.x, no.y - 1.0, no.z);
    gpTime += 0.05;
    gp.update(0.05, gpTime);
  }
  assert.equal(gp.getProgress().oculiFound, 10, `Expected 10/10 Aetherculus collected, got ${gp.getProgress().oculiFound}`);
  assert.equal(gp.getNearestOculus(), null, 'No uncollected Aetherculus should remain');
  assert.equal(P.maxHp, maxHpBeforeOculi + 100, '10 Aetherculus must grant +100 Max HP');

  // 7. Statue of the Seven Passive Heal & Level-Up (Lv 1 -> Lv 5)
  P.pos.set(statuePos.x + 1.0, statuePos.y, statuePos.z + 1.0);
  P.hp = 40;
  P.st = 20;
  for (let f = 0; f < 20; f++) {
    gpTime += 0.05;
    gp.update(0.05, gpTime);
  }
  assert.ok(P.hp > 50, `Statue passive heal must restore HP (40 -> ${P.hp.toFixed(1)})`);
  assert.ok(P.st > 35, `Statue passive heal must restore stamina (20 -> ${P.st.toFixed(1)})`);

  const maxHpBeforeStatue = P.maxHp;
  const atkBeforeStatue = P.atkBonus;
  for (let lvl = 2; lvl <= 5; lvl++) {
    const stPr = gp.getNearbyPrompt();
    assert.ok(stPr && stPr.kind === 'statue', `Expected statue prompt at Lv ${lvl - 1}`);
    assert.equal(gp.tryInteract(), true, `Statue offering Lv ${lvl} must succeed`);
    assert.equal(gp.getProgress().statueLvl, lvl, `Statue must reach Lv ${lvl}`);
  }
  assert.equal(P.maxHp, maxHpBeforeStatue + 72, 'Statue Lv 1->5 (4 upgrades) must grant +72 Max HP');
  assert.equal(P.atkBonus, atkBeforeStatue + 12, 'Statue Lv 1->5 (4 upgrades) must grant +12 ATK');
  assert.equal(P.hp, P.maxHp, 'Statue upgrade must full-heal HP');

  const fullExploration = JSON.parse(JSON.stringify(gp.snapshot()));
  const earnedStats = [P.maxHp,P.atkBonus,G.crystals,totalXp];
  assert.ok(gp.restore(newExploration));
  assert.equal(gp.getProgress().chestsOpened,0);
  assert.equal(gp.restore({...newExploration,statueLvl:5}),false);
  assert.equal(gp.restore({...fullExploration,spirits:newExploration.spirits}),false);
  assert.equal(gp.restore({...fullExploration,oculi:['unknown']}),false);
  assert.deepEqual(gp.snapshot(),newExploration);
  assert.ok(gp.restore(fullExploration));
  assert.deepEqual(gp.snapshot(),fullExploration);
  assert.deepEqual([P.maxHp,P.atkBonus,G.crystals,totalXp],earnedStats);
  assert.equal(gp.getNearestChest(),null);
  assert.equal(gp.getNearestOculus(),null);
  assert.equal(gp.getProgress().seeliesHome,3);

  // 8. Plunge Impact VFX + Peak DC <= 16 + 0 NaN + Clean Dispose
  gp.triggerPlungeImpact(new THREE.Vector3(2, 0, 2));
  gpTime += 0.016;
  gp.update(0.016, gpTime);
  const stPeak = gp.getStats();
  gpPeakDC = Math.max(gpPeakDC, stPeak.drawCalls);
  assert.ok(gpPeakDC > 0 && gpPeakDC <= 16, `genshin_gameplay peak DC must be 1..16, got ${gpPeakDC}`);
  assert.equal(stPeak.naNCount, 0, `genshin_gameplay naNCount must be 0, got ${stPeak.naNCount}`);
  scanObject3DForNaN(scene, 'genshin_gameplay_peak');

  // Step until combo decays cleanly to idle
  for (let f = 0; f < 110; f++) {
    gpTime += 0.05;
    gp.update(0.05, gpTime);
  }
  assert.equal(gp.getProgress().comboRank, '', 'Combo rank must decay back to idle after COMBO_DECAY_SEC');
  scanObject3DForNaN(scene, 'genshin_gameplay_post_decay');

  gp.dispose();
  assert.equal(scene.children.length, 0, `gp.dispose() must leave 0 scene children, left ${scene.children.length}`);

  console.log(
    `  PASS: 4 reactions (Melt 2.0x, Overloaded AoE, Superconduct 1.35x shred + 3rd Astral Resonance +22st/-1.5sCD, Swirl AoE), ` +
    `Combo D->SSS, 12/12 chests, 10/10 Aetherculus, 3/3 Seelies, 6/6 Updrafts (lift=${updraftLifts[0].toFixed(1)}), ` +
    `Statue heal & Lv1->5, PlungeVFX, peakDC=${gpPeakDC} (<=16), ${gpShaderCount} ShaderMaterials, ${strictBurstCalls} strict 7-arg bursts, 0 NaN, dispose->0 children.`
  );
}

/* ============================================================================
 * PART 4B: LOCOMOTION — WIND GLIDER, PLUNGE ATTACK & FOOTSTEPS (locomotion.js)
 * ============================================================================ */
console.log('--- PART 4B: Locomotion Wind Glider, Plunge Attack & Footsteps ---');
{
  const root = new THREE.Group();
  const procRoot = new THREE.Group();
  const vrmWrap = new THREE.Group();
  root.add(procRoot, vrmWrap);

  const hips = new THREE.Group(); hips.position.y = 0.96;
  const spine = new THREE.Group();
  const chest = new THREE.Group();
  const head = new THREE.Group();
  const pony = new THREE.Group();
  const ahoge = new THREE.Group();
  hips.add(spine); spine.add(chest); chest.add(head); head.add(pony, ahoge);
  procRoot.add(hips);

  const mkArm = () => {
    const sh = new THREE.Group();
    const el = new THREE.Group();
    const hand = new THREE.Group();
    sh.add(el); el.add(hand); chest.add(sh);
    return { sh, el, hand };
  };
  const mkLeg = () => {
    const hip = new THREE.Group();
    const knee = new THREE.Group();
    const ankle = new THREE.Group();
    hip.add(knee); knee.add(ankle); hips.add(hip);
    return { hip, knee, ankle };
  };

  const arm = [mkArm(), mkArm()];
  const leg = [mkLeg(), mkLeg()];
  const tails = [new THREE.Group(), new THREE.Group()];
  tails.forEach((tg) => hips.add(tg));
  const swordMount = new THREE.Group();
  const sayaMount = new THREE.Group();
  const scabbard = new THREE.Group();
  const sword = new THREE.Group();
  arm[0].hand.add(swordMount);
  hips.add(sayaMount);
  sayaMount.add(scabbard, sword);

  const gliderRoot = new THREE.Group();
  gliderRoot.visible = false;
  const leftWing = new THREE.Group();
  const rightWing = new THREE.Group();
  gliderRoot.add(leftWing, rightWing);
  chest.add(gliderRoot);

  const hero = {
    root, procRoot, vrmWrap, hips, spine, chest, head, pony, ahoge,
    arm, leg, tails, swordMount, sayaMount, scabbard, sword,
    glider: { root: gliderRoot, leftWing, rightWing }
  };

  const P = {
    pos: new THREE.Vector3(0, 0, 0),
    vel: new THREE.Vector3(0, 0, 0),
    vy: 0, face: 0, faceT: 0, speed: 0,
    grounded: true, dead: false,
    hp: 100, mhp: 100, st: 100, mst: 100,
    cd: [0, 0, 0, 0], inv: 0,
    atk: 0, atkDur: 0.34, combo: 0, comboT: 0, unarmedAtk: false,
    spin: 0, wave: 0, ult: 0, ultDur: 1.45, skyUlt: 0, skyUltDur: 2.05,
    dash: 0, dashDir: new THREE.Vector3(0, 0, 1),
    hurtT: 0, joyT: 0, runPh: 0
  };
  const AP = {};
  const keys = {};
  const CAM = { yaw: Math.PI, pitch: 0.34, dist: 5.5, distT: 5.5, look: new THREE.Vector3(0, 1.22, 0) };
  const S = { fov: 50, fovKick: true, cs: 1.0, shoulder: 0, shake: 1, charEye: 0 };
  const G = { run: true, shake: 0 };
  const camera = new THREE.PerspectiveCamera(50, 16 / 9, 0.1, 1000);
  const sun = { position: new THREE.Vector3(), target: { position: new THREE.Vector3() } };
  const SUN_OFF = new THREE.Vector3(30, 50, 20);
  const sky = { position: new THREE.Vector3() };

  let mockUpdraft = 0;
  const plungeImpacts = [];
  const footsteps = [];

  const loco = createLocomotionController({
    THREE, P, hero, AP,
    WATER_Y: -20,
    heightAt: () => 0,
    groundY: () => 0,
    collideTrees: () => {},
    updateTerrain: () => {},
    keys, CAM, S, G, camera, sun, SUN_OFF, sky,
    nearestMon: () => null,
    getVRM: () => null,
    drawAnimeFace: () => {},
    faceState: { blink: 0, expr: 'idle', shout: 0 },
    burst: () => {},
    getUpdraftForce: () => mockUpdraft,
    onPlungeImpact: (pos) => plungeImpacts.push({ x: pos.x, y: pos.y, z: pos.z }),
    onFootstep: (pos, speedNorm, isSprint) => {
      assert.ok(Number.isFinite(pos.x) && Number.isFinite(pos.y) && Number.isFinite(pos.z), 'onFootstep pos finite');
      assert.ok(Number.isFinite(speedNorm) && speedNorm > 0, `onFootstep speedNorm invalid: ${speedNorm}`);
      footsteps.push({ x: pos.x, y: pos.y, z: pos.z, speedNorm, isSprint: !!isSprint });
    },
    toast: () => {},
    addHitStop: () => {},
    addShake: () => {}
  });

  let clock = 0;
  function step(dt = 1 / 60) {
    clock += dt;
    loco.updateMove(dt, clock);
    loco.animateHero(dt, clock);
    loco.updateCamera(dt);
    for (const k of AP_CHANNELS) {
      assert.ok(Number.isFinite(AP[k]), `AP.${k} non-finite (${AP[k]})`);
    }
    assert.ok(
      Number.isFinite(P.pos.x) && Number.isFinite(P.pos.y) && Number.isFinite(P.pos.z) &&
      Number.isFinite(P.vy) && Number.isFinite(P.glideBlend) && Number.isFinite(P.face),
      'P state non-finite'
    );
    scanObject3DForNaN(hero.root, 'loco_hero');
  }

  // 1. startGlide(true) -> P.gliding === true, P.glideBlend -> 1, gentle -2.15 m/s descent, banking turn, updraft lift!
  P.pos.set(0, 22, 0);
  P.grounded = false;
  loco.reset();
  assert.equal(loco.startGlide(true), true, 'startGlide(true) must activate Wind Glider');
  assert.equal(P.gliding, true, 'P.gliding must be true after startGlide(true)');

  for (let i = 0; i < 50; i++) step(1 / 60);
  assert.ok(P.glideBlend > 0.92, `P.glideBlend must approach 1.0, got ${P.glideBlend.toFixed(3)}`);
  assert.equal(hero.glider.root.visible, true, 'hero.glider.root must be visible while gliding');
  const steadySinkVy = P.vy;
  assert.ok(
    steadySinkVy <= -1.90 && steadySinkVy >= -2.40,
    `Gentle glide descent must settle near -2.15 m/s, got ${steadySinkVy.toFixed(3)}`
  );

  // Banking turn while gliding (KeyW -> KeyD steering)
  keys.KeyW = true;
  for (let i = 0; i < 25; i++) step(1 / 60);
  keys.KeyW = false;
  keys.KeyD = true;
  let peakBankHipRz = 0;
  let peakGliderBankZ = 0;
  let peakGlideSpeed = 0;
  for (let i = 0; i < 35; i++) {
    step(1 / 60);
    peakBankHipRz = Math.max(peakBankHipRz, Math.abs(AP.hipRz));
    peakGliderBankZ = Math.max(peakGliderBankZ, Math.abs(hero.glider.root.rotation.z));
    peakGlideSpeed = Math.max(peakGlideSpeed, P.speed);
  }
  keys.KeyD = false;
  assert.ok(peakGlideSpeed > 6.0, `Gliding forward/turning speed must ramp smoothly (>6 m/s), got ${peakGlideSpeed.toFixed(2)}`);
  assert.ok(peakBankHipRz > 0.04, `Gliding turn must bank body (|AP.hipRz|>0.04), got ${peakBankHipRz.toFixed(3)}`);
  assert.ok(peakGliderBankZ > 0.02, `Gliding turn must bank glider wing (|rot.z|>0.02), got ${peakGliderBankZ.toFixed(3)}`);

  // Updraft lift while gliding -> positive vertical velocity & rising altitude!
  const yBeforeUpdraft = P.pos.y;
  const stBeforeUpdraft = P.st;
  mockUpdraft = 10.5;
  for (let i = 0; i < 35; i++) step(1 / 60);
  mockUpdraft = 0;
  const updraftVy = P.vy;
  assert.ok(updraftVy > 5.0, `Updraft must lift glider upward (vy > 5), got ${updraftVy.toFixed(2)}`);
  assert.ok(P.pos.y > yBeforeUpdraft + 2.0, `Updraft must raise altitude (+2m), delta=${(P.pos.y - yBeforeUpdraft).toFixed(2)}`);
  assert.ok(P.st >= stBeforeUpdraft, 'Updraft must replenish stamina while gliding');

  // 2. Single Space mid-air while descending -> P.gliding === true & P.glideBlend -> 1!
  loco.startGlide(false);
  P.pos.set(0, 12, 0);
  P.vy = -1.2;
  P.grounded = false;
  loco.reset();
  // Fall for 0.45s so airTime > 0.38, alt > 1.35, P.vy < 1.8 (clear of double-tap window)
  for (let i = 0; i < 28; i++) step(1 / 60);
  assert.equal(P.gliding, false);
  assert.equal(P.flying, false);
  assert.ok(P.pos.y > 2.5 && P.vy < 0, `Must be descending mid-air before Space tap (y=${P.pos.y.toFixed(2)}, vy=${P.vy.toFixed(2)})`);

  // Single Space tap mid-air
  keys.Space = true;
  step(1 / 60);
  keys.Space = false;
  assert.equal(P.gliding, true, 'Single Space mid-air while descending must unfurl Wind Glider');
  assert.equal(P.flying, false, 'Single Space must NOT trigger 3D flight');
  for (let i = 0; i < 40; i++) step(1 / 60);
  const peakGlideBlend = P.glideBlend;
  assert.ok(peakGlideBlend > 0.90, `Mid-air Space glider must blend P.glideBlend -> 1, got ${peakGlideBlend.toFixed(3)}`);

  // 3. Plunge Attack (triggerPlunge() -> -22 m/s dive -> onPlungeImpact callback + landing kneel!)
  P.pos.y = 14.0;
  loco.startGlide(true);
  step(1 / 60);
  assert.equal(loco.triggerPlunge(), true, 'triggerPlunge() from glider must succeed');
  assert.equal(P.plunging, true, 'P.plunging must be true');
  assert.equal(P.gliding, false, 'triggerPlunge() must fold glider');
  assert.ok(P.vy <= -20.0, `Plunge dive vy must be ~ -22 m/s, got ${P.vy.toFixed(2)}`);
  assert.equal(P.swordDrawn, true, 'Plunge must auto-draw katana');

  let impactWLand = 0;
  for (let i = 0; i < 80; i++) {
    step(1 / 60);
    if (plungeImpacts.length > 0 && impactWLand === 0) {
      impactWLand = loco.getWeights().wLand;
    }
  }
  assert.equal(plungeImpacts.length, 1, `onPlungeImpact must fire once on touchdown, fired ${plungeImpacts.length}`);
  assert.equal(P.plunging, false, 'P.plunging must clear on impact');
  assert.equal(P.grounded, true, 'Kaito must be grounded after plunge impact');
  assert.ok(impactWLand >= 0.55, `Plunge impact must trigger superhero landing kneel (wLand >= 0.55), got ${impactWLand.toFixed(3)}`);

  // 4. onFootstep emissions (running + sprinting)
  for (let i = 0; i < 30; i++) step(1 / 60); // settle landing
  footsteps.length = 0;
  keys.KeyW = true;
  for (let i = 0; i < 90; i++) step(1 / 60);
  const runSteps = footsteps.filter((f) => !f.isSprint).length;
  keys.ShiftLeft = true;
  for (let i = 0; i < 110; i++) step(1 / 60);
  const sprintSteps = footsteps.filter((f) => f.isSprint).length;
  keys.KeyW = false;
  keys.ShiftLeft = false;
  assert.ok(runSteps >= 2, `Running must emit >= 2 footsteps, got ${runSteps}`);
  assert.ok(sprintSteps >= 2, `Sprinting must emit >= 2 footsteps, got ${sprintSteps}`);

  console.log(
    `  PASS: Wind Glider (startGlide + mid-air single Space -> P.gliding=true, glideBlend=${peakGlideBlend.toFixed(2)}, ` +
    `sinkVy=${steadySinkVy.toFixed(2)}m/s, updraftVy=+${updraftVy.toFixed(2)}m/s, bankHipRz=${peakBankHipRz.toFixed(3)}, gliderBankZ=${peakGliderBankZ.toFixed(3)}), ` +
    `Plunge (-22m/s dive -> onPlungeImpact=1, kneel wLand=${impactWLand.toFixed(2)}), ` +
    `Footsteps (run=${runSteps}, sprint=${sprintSteps}), 0 NaN.`
  );
}

console.log(
  `\nALL WAVE 33 GENSHIN UPGRADE CHECKS PASSED ` +
  `(atmoDC=${atmoPeakOutdoorDC}<=4, detailDC=${detailExtraDC}<=22, gameplayDC=${gpPeakDC}<=16, ` +
  `auditedShaders=${atmoShaderCount + detailShaderCount + gpShaderCount}, strict7ArgBursts=${strictBurstCalls}, 0 unguarded pow, 0 NaN).`
);
