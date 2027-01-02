// node scripts/test_realm_portals.mjs
// Full headless verification suite for 8 Colossal Realm Portals & Mega-Realms
// (Snow / Egypt / Ocean / Forest / Rice / Meadow / Celestia / Pirate) + Interactive Physical Doorway Suite
// + unified realm_portals.js manager + static & runtime GLSL uniform audit
// + real THREE.MeshToonMaterial warning audit.

import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { registerHooks } from 'node:module';
import { CELESTIA_ISLANDS } from '../src/world/realm_celestia.js';

const threeUrl = new URL('../src/vendor/three/build/three.module.min.js', import.meta.url);
const hooks = registerHooks({
  resolve(specifier, ctx, next) {
    return specifier === 'three' ? { url: threeUrl.href, shortCircuit: true } : next(specifier, ctx);
  }
});

const THREE = await import(threeUrl);
const { expandedGroundY, WATER_Y } = await import('../src/world/world_map.js');
const {
  DIMENSIONAL_REALMS,
  REALM_ORDER,
  isNearOverworldRealmPortal,
  createRealmPortalSystem,
} = await import('../src/world/realm_portals.js');
hooks.deregister();

const REALM_IDS = ['snow', 'egypt', 'ocean', 'forest', 'rice', 'meadow', 'celestia', 'pirate'];
const EXPECTED_MAP_LABELS = {
  snow: 'SNOW',
  egypt: 'EGYPT',
  ocean: 'OCEAN',
  forest: 'FOREST',
  rice: 'RICE',
  meadow: 'MEADOW',
  celestia: 'CELESTIA',
  pirate: 'PIRATE',
};
const REALM_CONTENT_FILES = [
  '../src/world/realm_snow.js',
  '../src/world/realm_egypt.js',
  '../src/world/realm_ocean.js',
  '../src/world/realm_forest.js',
  '../src/world/realm_rice.js',
  '../src/world/realm_meadow.js',
  '../src/world/realm_celestia.js',
  '../src/world/realm_pirate.js',
];
const ALL_REALM_FILES = [
  ...REALM_CONTENT_FILES,
  '../src/world/realm_portals.js',
];

// 1. Strict GLSL & source hygiene check: ZERO pow( across all realm modules!
for (const rel of ALL_REALM_FILES) {
  const src = await readFile(new URL(rel, import.meta.url), 'utf8');
  assert.equal(/\bpow\s*\(/.test(src), false, `${rel} must contain 0 pow( calls`);
}
console.log(`PASS shader hygiene: 0 pow( calls across all ${ALL_REALM_FILES.length} realm modules`);

// 2. Static GLSL uniform audit across 8 realm content files:
//    Every custom uniform `u[A-Z]\w*` referenced in any vertexShader / fragmentShader
//    must be declared via `uniform <type> <name>` inside that same shader!
function extractShaders(src) {
  const shaders = [];
  const seenOffsets = new Set();

  // Match backtick template literals (handles escaped backticks)
  const tplRe = /`((?:\\[\s\S]|[^`\\])*)`/g;
  let m;
  while ((m = tplRe.exec(src)) !== null) {
    const body = m[1];
    const startIdx = m.index;
    const prefix = src.slice(Math.max(0, startIdx - 60), startIdx);
    const isNamedShader = /\b(?:vertexShader|fragmentShader)\s*:\s*$/.test(prefix);
    const isGlslMain = /\bvoid\s+main\s*\(\s*\)/.test(body);
    if ((isNamedShader || isGlslMain) && !seenOffsets.has(startIdx)) {
      seenOffsets.add(startIdx);
      const lineNo = src.slice(0, startIdx).split('\n').length;
      const kind = /fragmentShader\s*:\s*$/.test(prefix)
        ? 'fragmentShader'
        : /vertexShader\s*:\s*$/.test(prefix)
          ? 'vertexShader'
          : /\bgl_FragColor\b/.test(body)
            ? 'fragmentShader'
            : 'vertexShader';
      shaders.push({ lineNo, kind, body });
    }
  }
  return shaders;
}

function auditShaderUniforms(fileLabel, shader) {
  // Strip C/GLSL comments and JS template interpolations
  const clean = shader.body
    .replace(/\/\*[\s\S]*?\*\//g, ' ')
    .replace(/\/\/[^\n]*/g, ' ')
    .replace(/\$\{[^}]*\}/g, ' 0 ');

  const declared = new Set();
  const declRe = /\buniform\s+(?:(?:highp|mediump|lowp)\s+)?\w+\s+([^;]+);/g;
  let dm;
  while ((dm = declRe.exec(clean)) !== null) {
    const parts = dm[1].split(',');
    for (const raw of parts) {
      const idMatch = raw.trim().match(/^([A-Za-z_]\w*)/);
      if (idMatch) declared.add(idMatch[1]);
    }
  }

  // Also allow local variables/functions/varyings/attributes if any start with u[A-Z]
  const nonUniformDeclRe = /\b(?:attribute|varying|in|out|const|float|int|bool|vec[234]|ivec[234]|mat[234])\s+([A-Za-z_]\w*)/g;
  let nm;
  while ((nm = nonUniformDeclRe.exec(clean)) !== null) {
    declared.add(nm[1]);
  }

  const refRe = /(?<![.\w])(u[A-Z]\w*)\b/g;
  const missing = new Set();
  let rm;
  while ((rm = refRe.exec(clean)) !== null) {
    const name = rm[1];
    if (!declared.has(name)) missing.add(name);
  }
  assert.equal(
    missing.size,
    0,
    `GLSL undeclared uniform(s) in ${fileLabel}:${shader.lineNo} (${shader.kind}): ${[...missing].join(', ')}`
  );
}

let totalShadersAudited = 0;
for (const rel of REALM_CONTENT_FILES) {
  const src = await readFile(new URL(rel, import.meta.url), 'utf8');
  const shaders = extractShaders(src);
  assert.ok(shaders.length >= 1, `${rel} expected >= 1 GLSL shader to audit`);
  for (const sh of shaders) {
    auditShaderUniforms(rel, sh);
    totalShadersAudited++;
  }
}
console.log(`PASS static GLSL uniform audit: ${totalShadersAudited} shaders verified across all ${REALM_CONTENT_FILES.length} realm modules (0 undeclared uniforms)`);

// 3. Setup headless scene, real THREE.MeshToonMaterial toon factory & console.warn capture!
const scene = new THREE.Scene();
const P = {
  pos: new THREE.Vector3(0, expandedGroundY(0, 0), 0),
  vel: new THREE.Vector3(),
  vy: 0,
  face: 0,
  faceT: 0,
  grounded: true,
  flying: false,
  flyBoost: false,
  flyAlt: 0,
  swimming: false,
  wading: false,
  swimFast: false,
  waterDepth: 0,
  hp: 200,
  maxHp: 200,
  dead: false,
};
const G = { run: true, score: 0, kills: 0 };
const keys = {};
const CAM = { yaw: 0, pitch: 0.2, look: new THREE.Vector3() };

let terrainUpdates = 0;
let enterCount = 0;
let exitCount = 0;
let lastEntered = null;
let lastExited = null;

// Real MeshToonMaterial factory matching anime_open_world_rpg.html so any
// unsupported material props (e.g. roughness / metalness) trigger THREE warnings!
const toonFactory = (color, extra) => {
  const opts = Object.assign({ color }, extra || {});
  delete opts._hairHl;
  delete opts._gKind;
  return new THREE.MeshToonMaterial(opts);
};

const creationWarnings = [];
const origWarn = console.warn;
console.warn = (...args) => {
  creationWarnings.push(args.map((a) => String(a)).join(' '));
};

let realmPortals;
try {
  realmPortals = createRealmPortalSystem({
    THREE,
    scene,
    P,
    G,
    CAM,
    keys,
    toon: toonFactory,
    groundY: expandedGroundY,
    WATER_Y,
    updateTerrain: () => { terrainUpdates++; },
    onEnterRealm: (id) => { enterCount++; lastEntered = id; },
    onExitRealm: (id) => { exitCount++; lastExited = id; },
  });
} finally {
  console.warn = origWarn;
}

assert.equal(
  creationWarnings.length,
  0,
  `Expected 0 console.warn during realm creation with MeshToonMaterial, got ${creationWarnings.length}:\n  - ${creationWarnings.slice(0, 8).join('\n  - ')}`
);
console.log('PASS MeshToonMaterial creation audit: 0 console.warn across 8 portals & realms');

// 3b. Runtime ShaderMaterial audit across every live ShaderMaterial in the scene
const auditedMaterials = new Set();
let runtimeShaderMaterials = 0;
scene.traverse((obj) => {
  const mats = Array.isArray(obj.material) ? obj.material : (obj.material ? [obj.material] : []);
  for (const mat of mats) {
    if (!mat || !mat.isShaderMaterial || auditedMaterials.has(mat)) continue;
    auditedMaterials.add(mat);
    runtimeShaderMaterials++;
    const tag = `${obj.name || obj.type}#ShaderMaterial`;
    if (typeof mat.vertexShader === 'string') {
      assert.equal(/\bpow\s*\(/.test(mat.vertexShader), false, `runtime ${tag} vertexShader contains pow(`);
      auditShaderUniforms(tag, { lineNo: 0, kind: 'vertexShader', body: mat.vertexShader });
    }
    if (typeof mat.fragmentShader === 'string') {
      assert.equal(/\bpow\s*\(/.test(mat.fragmentShader), false, `runtime ${tag} fragmentShader contains pow(`);
      auditShaderUniforms(tag, { lineNo: 0, kind: 'fragmentShader', body: mat.fragmentShader });
    }
  }
});
assert.ok(runtimeShaderMaterials >= 12, `expected >= 12 live ShaderMaterials across 8 realms, got ${runtimeShaderMaterials}`);
console.log(`PASS runtime ShaderMaterial audit: ${runtimeShaderMaterials} live ShaderMaterials verified (0 pow(, 0 undeclared uniforms)`);

function assertSceneFinite(label) {
  scene.updateMatrixWorld(true);
  const tmpMat = new THREE.Matrix4();
  scene.traverse((obj) => {
    for (let i = 0; i < 16; i++) {
      assert.ok(Number.isFinite(obj.matrixWorld.elements[i]), `NaN/Inf in matrixWorld of ${obj.name || obj.type} during ${label}`);
    }
    if (obj.isMesh && obj.geometry && obj.geometry.attributes && obj.geometry.attributes.position) {
      const pAttr = obj.geometry.attributes.position;
      const step = Math.max(1, Math.floor(pAttr.count / 128));
      for (let i = 0; i < pAttr.count; i += step) {
        assert.ok(
          Number.isFinite(pAttr.getX(i)) && Number.isFinite(pAttr.getY(i)) && Number.isFinite(pAttr.getZ(i)),
          `NaN/Inf vertex in ${obj.name || obj.type} during ${label}`
        );
      }
    }
    if (obj.isInstancedMesh) {
      for (let idx = 0; idx < obj.count; idx++) {
        obj.getMatrixAt(idx, tmpMat);
        for (let k = 0; k < 16; k++) {
          assert.ok(Number.isFinite(tmpMat.elements[k]), `NaN/Inf in InstancedMesh ${obj.name || 'IM'}[${idx}] during ${label}`);
        }
      }
    }
  });
}

// 4. Verify 8 colossal portals/doors build cleanly, mega-world scale,
//    pairwise separation >= 3,200m, drawEstimate <= 75, portalHeight >= 20m, initial hidden realmGroups
assert.deepEqual(REALM_ORDER, REALM_IDS, 'REALM_ORDER must match 8 realms in order');
assert.equal(realmPortals.realms.length, REALM_IDS.length, 'expected 8 dimensional realms');
assert.equal(realmPortals.isInRealm(), false, 'must start outside dimensional realms');
assert.equal(realmPortals.getActiveRealm(), null);
assert.equal(realmPortals.getAtmosphereOverride(), null);

scene.updateMatrixWorld(true);
const portalHeights = {};
const drawEstimates = {};
const realmRadii = {};

for (const id of REALM_IDS) {
  const def = DIMENSIONAL_REALMS[id];
  assert.ok(def && def.id === id, `missing DIMENSIONAL_REALMS[${id}]`);
  const r = realmPortals.realms.find((x) => x.def.id === id);
  assert.ok(r, `missing realm instance for ${id}`);
  assert.equal(r.portalGroup.visible, true, `${id} portalGroup must start visible`);
  assert.equal(r.realmGroup.visible, false, `${id} realmGroup must start hidden`);
  assert.equal(r.def.radius, id === 'celestia' ? 900 : 650, `${id} mega-realm radius`);
  assert.ok(r.def.centerX <= -3000, `${id} pocket centerX must be <= -3000`);
  assert.ok(
    r.def.centerX + r.def.radius + 80 < -2000,
    `${id} eastern pocket edge (${r.def.centerX + r.def.radius + 80}) must remain strictly < -2000`
  );
  assert.equal(r.def.floorY, 120.0, `${id} pocket floorY must be 120.0`);
  realmRadii[id] = r.def.radius;

  const stats = typeof r.getStats === 'function' ? r.getStats() : null;
  assert.ok(stats && Number.isFinite(stats.drawEstimate), `${id} getStats().drawEstimate must be finite`);
  assert.ok(stats.drawEstimate <= 75, `${id} drawEstimate ${stats.drawEstimate} exceeds 75 draw-call budget`);
  drawEstimates[id] = stats.drawEstimate;

  const box = new THREE.Box3().setFromObject(r.portalGroup);
  const measuredH = box.max.y - box.min.y;
  const reportedH = stats && Number.isFinite(stats.portalHeight) ? stats.portalHeight : measuredH;
  const effectiveH = Math.max(measuredH, reportedH);
  portalHeights[id] = { reported: Number(reportedH.toFixed(2)), measured: Number(measuredH.toFixed(2)) };
  assert.ok(
    effectiveH >= 20,
    `${id} colossal portal height must be >= 20m (reported=${reportedH.toFixed(2)}m, measured=${measuredH.toFixed(2)}m)`
  );
  assert.ok(
    r.portalGroup.position.y + 20 <= box.max.y + 0.5 || reportedH >= 20,
    `${id} portal must rise >= 20m above ground`
  );

  // Static and instance clearance checks
  assert.equal(isNearOverworldRealmPortal(def.overworldX, def.overworldZ, 16), true, `static clearance failed for ${id}`);
  assert.equal(realmPortals.isNearOverworldPortal(def.overworldX, def.overworldZ, 16), true, `instance clearance failed for ${id}`);

  // Verify overworldFloorAt finiteness & smoothness around each portal gate
  if (typeof r.overworldFloorAt === 'function') {
    for (let ox = -14; ox <= 14; ox += 4) {
      for (let oz = -14; oz <= 26; oz += 4) {
        const y = r.overworldFloorAt(def.overworldX + ox, def.overworldZ + oz);
        assert.ok(y === null || Number.isFinite(y), `${id} overworldFloorAt returned non-finite ${y}`);
      }
    }
  }
}

// Pairwise non-overlapping mega-realm center separation check (>= 3,200m)
let minPairSep = Infinity;
for (let i = 0; i < REALM_IDS.length; i++) {
  for (let j = i + 1; j < REALM_IDS.length; j++) {
    const a = DIMENSIONAL_REALMS[REALM_IDS[i]];
    const b = DIMENSIONAL_REALMS[REALM_IDS[j]];
    const sep = Math.hypot(a.centerX - b.centerX, a.centerZ - b.centerZ);
    if (sep < minPairSep) minPairSep = sep;
    assert.ok(
      sep >= 3200,
      `realm centers [${a.id}] (${a.centerX},${a.centerZ}) and [${b.id}] (${b.centerX},${b.centerZ}) too close: ${sep.toFixed(1)}m < 3200m`
    );
    assert.ok(
      sep > a.radius + b.radius + 1000,
      `realms [${a.id}] and [${b.id}] lack safe buffer (${sep.toFixed(1)}m vs rSum=${a.radius + b.radius}m)`
    );
  }
}
const sysStats = realmPortals.getStats();
assert.equal(sysStats.realmCount, REALM_IDS.length, 'manager getStats().realmCount');
assert.equal(sysStats.minRadius, 650, `manager getStats().minRadius ${sysStats.minRadius} must be 650`);
assert.equal(sysStats.maxRadius, 900, 'Celestia sets the maximum realm radius');
assert.ok(sysStats.minCenterSeparation >= 3200, `manager getStats().minCenterSeparation ${sysStats.minCenterSeparation} must be >= 3200`);

// Verify key overworld landmarks are NOT excluded by any portals
assert.equal(isNearOverworldRealmPortal(0, 0, 16), false, 'village origin (0,0) must not be marked near a realm portal');
assert.equal(isNearOverworldRealmPortal(52, 16, 16), false, 'Bloom Relic (52,16) must not be marked near a realm portal');

const markers = realmPortals.getMinimapMarkers();
assert.equal(markers.length, REALM_IDS.length, 'expected 8 minimap markers');
for (const id of REALM_IDS) {
  const m = markers.find((x) => x.id === id);
  assert.ok(m, `missing minimap marker for ${id}`);
  assert.equal(m.mapLabel, EXPECTED_MAP_LABELS[id], `unexpected mapLabel for ${id}: ${m.mapLabel}`);
}
console.log('PASS 8 colossal portals/doors (>=20m) & mega-realm radii (sep>=3200m):', JSON.stringify({ realmRadii, minPairSep: Math.round(minPairSep), drawEstimates, portalHeights }));

// 5. Verify Overworld Ocean sea-dais & southern pier walkability
const oceanRealm = realmPortals.realms.find((r) => r.def.id === 'ocean');
const daisY = oceanRealm.overworldFloorAt(135, 165);
const pierY = oceanRealm.overworldFloorAt(135, 185);
const mgrDaisY = realmPortals.floorAt(135, 165);
const mgrPierY = realmPortals.floorAt(135, 185);
assert.ok(Number.isFinite(daisY) && daisY > -1.2, `ocean overworldFloorAt(135,165) must be > -1.2, got ${daisY}`);
assert.ok(Number.isFinite(pierY) && pierY > -1.2, `ocean overworldFloorAt(135,185) must be > -1.2, got ${pierY}`);
assert.ok(Number.isFinite(mgrDaisY) && mgrDaisY > -1.2, `manager floorAt(135,165) must be > -1.2, got ${mgrDaisY}`);
assert.ok(Number.isFinite(mgrPierY) && mgrPierY > -1.2, `manager floorAt(135,185) must be > -1.2, got ${mgrPierY}`);
console.log(`PASS ocean overworld sea-dais & pier walkable: daisY=${daisY.toFixed(2)}, pierY=${pierY.toFixed(2)}`);

// 6. Full roundtrip verification across 8 mega-realms:
//    teleportToPortal -> [E] prompt -> (open physical door if requiresDoorOpen) -> enterRealm ->
//    30/60/120 FPS near spawn & far outer frontier (centerX+420, floorY+25, centerZ-380) ->
//    inner + outer frontier + dual-tier seam floorAt continuity ->
//    radial boundary (~648m) & BOTH inner AND outer solid landmark collide ->
//    return [E] prompt -> (open return door if requiresDoorOpen) -> exitRealm
let simTime = 0;
function advanceSim(seconds, dt = 1 / 60) {
  const steps = Math.max(1, Math.ceil(seconds / dt));
  for (let s = 0; s < steps; s++) {
    simTime += dt;
    realmPortals.update(dt, simTime, P.pos);
  }
}

const fpsSteps = [1 / 30, 1 / 60, 1 / 120];
const OUTER_TEST_RADII = [200, 250, 350, 450, 500, 620];
const solidTargets = {
  snow: [32, -8],    // Alpine Nordic Timber Chalet
  egypt: [-14, -68], // Great Pyramid of Khufu
  ocean: [0, -32],   // Sunken Atlantis Rotunda Temple / Pearl Pedestal
};

for (const id of REALM_IDS) {
  const r = realmPortals.realms.find((x) => x.def.id === id);
  const def = r.def;

  // Verify pocket-dimension fallback floorAt works even before entering realm (inner & outer)
  const preOuterY = realmPortals.floorAt(def.centerX + 450, def.centerZ - 250);
  assert.ok(Number.isFinite(preOuterY), `${id} fallback floorAt(outer r~515m) returned non-finite ${preOuterY}`);

  // 6a. teleportToPortal places Kaito at approachPos facing portal
  const tpRes = realmPortals.teleportToPortal(id);
  assert.ok(tpRes && tpRes.def.id === id, `teleportToPortal(${id}) failed`);
  assert.equal(realmPortals.isInRealm(), false);
  const distApproach = Math.hypot(P.pos.x - r.approachPos.x, P.pos.z - r.approachPos.z);
  assert.ok(distApproach < 0.25, `${id} approachPos mismatch: dist=${distApproach.toFixed(3)}`);

  // 6b. Walk close to colossal overworld gate / doorway -> [E] prompt & interact
  P.pos.set(r.overworldPos.x, r.overworldPos.y, r.overworldPos.z + 5.0);
  if (def.requiresDoorOpen) {
    assert.equal(r.isDoorOpen('overworld'), false, `${id} overworld door must start closed`);
    const openPrompt = realmPortals.getInteractPrompt(P.pos);
    assert.equal(
      openPrompt,
      `[E] Open Door · ${def.shortName} (${def.name})`,
      `unexpected closed-door enter prompt for ${id}: ${openPrompt}`
    );
    assert.equal(realmPortals.interact(P.pos), true, `first interact() at ${id} must open door`);
    assert.equal(realmPortals.isInRealm(), false, `first interact() at ${id} must NOT enter immediately`);
    advanceSim(1.3);
    assert.equal(r.isDoorOpen('overworld'), true, `${id} overworld door must be open after ~1.3s`);
    const stepThroughPrompt = realmPortals.getInteractPrompt(P.pos);
    assert.equal(
      stepThroughPrompt,
      `[E] Step Through Door · ${def.shortName}`,
      `unexpected open-door enter prompt for ${id}: ${stepThroughPrompt}`
    );
    assert.equal(realmPortals.interact(P.pos), true, `second interact() at open ${id} door must enter realm`);
  } else {
    const enterPrompt = realmPortals.getInteractPrompt(P.pos);
    assert.equal(
      enterPrompt,
      `[E] Enter ${def.shortName} · ${def.name}`,
      `unexpected enter prompt for ${id}: ${enterPrompt}`
    );
    assert.equal(realmPortals.interact(P.pos), true, `interact() at ${id} overworld gate must enter realm`);
  }
  assert.equal(realmPortals.isInRealm(), true);
  assert.equal(realmPortals.getActiveRealm()?.id, id);
  assert.equal(lastEntered, id);
  assert.ok(realmPortals.getAtmosphereOverride() !== null, `${id} atmosphere override must be active`);

  // Verify isolation: only active realmGroup visible
  for (const other of realmPortals.realms) {
    assert.equal(other.realmGroup.visible, other.def.id === id, `only ${id} realmGroup should be visible`);
  }

  // 6c. Step 30 / 60 / 120 FPS updates BOTH near spawn AND far out at (centerX+420, floorY+25, centerZ-380)
  for (const dt of fpsSteps) {
    for (let k = 0; k < 5; k++) {
      simTime += dt;
      realmPortals.update(dt, simTime, P.pos);
    }
  }
  assertSceneFinite(`${id} realm near spawn after 30/60/120 FPS ticks`);

  const farExplorePos = new THREE.Vector3(def.centerX + 420, def.floorY + 25, def.centerZ - 380);
  P.pos.copy(farExplorePos);
  for (const dt of fpsSteps) {
    for (let k = 0; k < 5; k++) {
      simTime += dt;
      realmPortals.update(dt, simTime, P.pos);
    }
  }
  assert.equal(realmPortals.isInRealm(), true, `${id} syncExternalTeleport must NOT exit at deep outer exploration point (r~566m)`);
  assertSceneFinite(`${id} realm deep outer exploration (+420, +25, -380) after 30/60/120 FPS ticks`);

  // 6d. floorAt continuity & finiteness across:
  //     (i) inner core grid (r <= 150m),
  //     (ii) outer frontier rings (r = 200, 250, 350, 450, 500, 620m in 8 compass directions),
  //     (iii) dual-tier terrain boundary seam check (r = 165..190m across 16 compass rays).
  let samplesChecked = 0;
  let minY = Infinity;
  let maxY = -Infinity;
  let maxStepJump = 0;
  let maxSeamJump = 0;

  function sampleFloorCheck(wx, wz, ctxLabel) {
    const y0 = realmPortals.floorAt(wx, wz);
    assert.ok(Number.isFinite(y0), `${id} floorAt(${wx.toFixed(1)}, ${wz.toFixed(1)}) [${ctxLabel}] returned non-finite ${y0}`);
    assert.ok(y0 >= def.floorY - 40 && y0 <= def.floorY + 220, `${id} floorAt [${ctxLabel}] out of range: ${y0}`);
    if (y0 < minY) minY = y0;
    if (y0 > maxY) maxY = y0;
    const yDx = realmPortals.floorAt(wx + 0.5, wz);
    const yDz = realmPortals.floorAt(wx, wz + 0.5);
    assert.ok(Number.isFinite(yDx) && Number.isFinite(yDz), `${id} derivative probe non-finite [${ctxLabel}]`);
    const jump = Math.max(Math.abs(yDx - y0), Math.abs(yDz - y0));
    if (jump > maxStepJump) maxStepJump = jump;
    samplesChecked++;
    return { y0, jump };
  }

  // (i) Inner core dense grid (r <= 150m)
  for (let gx = -150; gx <= 150; gx += 12) {
    for (let gz = -150; gz <= 150; gz += 12) {
      if (Math.hypot(gx, gz) > 150) continue;
      sampleFloorCheck(def.centerX + gx, def.centerZ + gz, 'inner-core');
    }
  }

  // (ii) Vast outer frontier: 8 compass directions at r = 200, 250, 350, 450, 500, 620m + coarse outer grid
  for (const rad of OUTER_TEST_RADII) {
    if (rad > def.radius - 5) continue;
    for (let dir = 0; dir < 8; dir++) {
      const ang = (dir * Math.PI) / 4;
      const wx = def.centerX + Math.cos(ang) * rad;
      const wz = def.centerZ + Math.sin(ang) * rad;
      sampleFloorCheck(wx, wz, `outer-ring-r${rad}`);
    }
  }
  for (let gx = -def.radius + 30; gx <= def.radius - 30; gx += 45) {
    for (let gz = -def.radius + 30; gz <= def.radius - 30; gz += 45) {
      const rr = Math.hypot(gx, gz);
      if (rr <= 150 || rr > def.radius - 10) continue;
      sampleFloorCheck(def.centerX + gx, def.centerZ + gz, 'outer-grid');
    }
  }

  // (iii) Dual-tier terrain boundary seam check across r = 165..190m (16 compass directions, 0.5m radial step)
  for (let dir = 0; dir < 16; dir++) {
    const ang = (dir * Math.PI) / 8;
    const ca = Math.cos(ang);
    const sa = Math.sin(ang);
    for (let rad = 165; rad <= 190; rad += 2) {
      const yA = realmPortals.floorAt(def.centerX + ca * rad, def.centerZ + sa * rad);
      const yB = realmPortals.floorAt(def.centerX + ca * (rad + 0.5), def.centerZ + sa * (rad + 0.5));
      assert.ok(Number.isFinite(yA) && Number.isFinite(yB), `${id} dual-tier seam non-finite at r=${rad}`);
      const sJump = Math.abs(yB - yA);
      if (sJump > maxSeamJump) maxSeamJump = sJump;
      samplesChecked++;
    }
  }

  assert.ok(samplesChecked >= 900, `${id} expected >= 900 floor samples, got ${samplesChecked}`);
  assert.ok(maxStepJump < 4.5, `${id} floorAt discontinuity detected: maxStepJump=${maxStepJump.toFixed(2)}m over 0.5m`);
  assert.ok(maxSeamJump < 4.5, `${id} dual-tier terrain seam cliff at r=165..190m: maxSeamJump=${maxSeamJump.toFixed(2)}m over 0.5m`);

  // 6e. collide() enforces radial boundary and detects landmarks in both inner and outer zones.
  const farProbe = new THREE.Vector3(def.centerX + def.radius + 120, def.floorY - 10, def.centerZ - def.radius - 90);
  const clamped = realmPortals.collide(farProbe, 0.45);
  assert.equal(clamped, true, `${id} collide must clamp out-of-bounds probe`);
  assert.ok(Number.isFinite(farProbe.x) && Number.isFinite(farProbe.y) && Number.isFinite(farProbe.z), `${id} collide produced NaN`);
  const clampedR = Math.hypot(farProbe.x - def.centerX, farProbe.z - def.centerZ);
  assert.ok(
    clampedR <= def.radius && clampedR >= def.radius - 16,
    `${id} clampedR ${clampedR.toFixed(2)}m must lie near radial boundary (~${def.radius - 2}m, <= ${def.radius}m)`
  );

  // Specific known inner solid landmark checks
  const st = solidTargets[id];
  if (st) {
    const sProbe = new THREE.Vector3(def.centerX + st[0] + 0.5, def.floorY + 1.0, def.centerZ + st[1] + 0.5);
    const beforeX = sProbe.x, beforeZ = sProbe.z;
    const pushed = realmPortals.collide(sProbe, 0.45);
    assert.ok(Number.isFinite(sProbe.x) && Number.isFinite(sProbe.z), `${id} solid collide produced NaN`);
    if (id !== 'ocean') {
      assert.equal(pushed, true, `${id} collide must push player out of solid landmark at local (${st[0]}, ${st[1]})`);
      assert.ok(Math.hypot(sProbe.x - beforeX, sProbe.z - beforeZ) > 0.1, `${id} solid push-out distance too small`);
    }
  }

  // Dual-zone landmark collision sweep: inner core (r <= 160m) AND outer frontier (160m < r <= radius - 20m)
  let innerHits = 0;
  let outerHits = 0;
  const sweepProbe = new THREE.Vector3();

  for (let gx = -160; gx <= 160; gx += 8) {
    for (let gz = -160; gz <= 160; gz += 8) {
      if (Math.hypot(gx, gz) > 160) continue;
      const wx = def.centerX + gx;
      const wz = def.centerZ + gz;
      const fy = realmPortals.floorAt(wx, wz);
      sweepProbe.set(wx, fy + 1.2, wz);
      const hit = realmPortals.collide(sweepProbe, 0.45);
      assert.ok(
        Number.isFinite(sweepProbe.x) && Number.isFinite(sweepProbe.y) && Number.isFinite(sweepProbe.z),
        `${id} inner collide produced NaN at local (${gx}, ${gz})`
      );
      if (hit && Math.hypot(sweepProbe.x - wx, sweepProbe.z - wz) > 0.05) innerHits++;
    }
  }

  const maxOuterSweepR = def.radius - 20;
  for (let gx = -maxOuterSweepR; gx <= maxOuterSweepR; gx += 12) {
    for (let gz = -maxOuterSweepR; gz <= maxOuterSweepR; gz += 12) {
      const rr = Math.hypot(gx, gz);
      if (rr <= 160 || rr > maxOuterSweepR) continue;
      const wx = def.centerX + gx;
      const wz = def.centerZ + gz;
      const fy = realmPortals.floorAt(wx, wz);
      sweepProbe.set(wx, fy + 1.2, wz);
      const hit = realmPortals.collide(sweepProbe, 0.45);
      assert.ok(
        Number.isFinite(sweepProbe.x) && Number.isFinite(sweepProbe.y) && Number.isFinite(sweepProbe.z),
        `${id} outer collide produced NaN at local (${gx}, ${gz})`
      );
      if (hit && Math.hypot(sweepProbe.x - wx, sweepProbe.z - wz) > 0.05) outerHits++;
    }
  }

  assert.ok(innerHits >= 1, `${id} expected >= 1 inner-zone solid landmark collision hit, got ${innerHits}`);
  assert.ok(outerHits >= 1, `${id} expected >= 1 outer-zone (r>160m) solid landmark collision hit, got ${outerHits}`);

  // 6f. Return Portal / Return Door [E] prompt & interact exits cleanly back to overworld
  P.pos.set(r.returnPos.x, r.returnPos.y, r.returnPos.z - 4.0);
  if (def.requiresDoorOpen) {
    assert.equal(r.isDoorOpen('return'), false, `${id} return door must start closed upon entry`);
    const openRetPrompt = realmPortals.getInteractPrompt(P.pos);
    assert.equal(
      openRetPrompt,
      '[E] Open Door · Return to Overworld',
      `unexpected closed return-door prompt for ${id}: ${openRetPrompt}`
    );
    assert.equal(realmPortals.interact(P.pos), true, `first interact() at ${id} return door must open it`);
    assert.equal(realmPortals.isInRealm(), true, `first interact() at ${id} return door must NOT exit immediately`);
    advanceSim(1.3);
    assert.equal(r.isDoorOpen('return'), true, `${id} return door must be open after ~1.3s`);
    const stepOutPrompt = realmPortals.getInteractPrompt(P.pos);
    assert.equal(
      stepOutPrompt,
      '[E] Step Through Door · Return to Overworld',
      `unexpected open return-door prompt for ${id}: ${stepOutPrompt}`
    );
    assert.equal(realmPortals.interact(P.pos), true, `second interact() at open ${id} return door must exit realm`);
  } else {
    const exitPrompt = realmPortals.getInteractPrompt(P.pos);
    assert.equal(
      exitPrompt,
      `[E] Leave ${def.shortName} · Return to Overworld`,
      `unexpected exit prompt for ${id}: ${exitPrompt}`
    );
    assert.equal(realmPortals.interact(P.pos), true, `interact() at ${id} return portal must exit realm`);
  }
  assert.equal(realmPortals.isInRealm(), false);
  assert.equal(realmPortals.getActiveRealm(), null);
  assert.equal(realmPortals.getAtmosphereOverride(), null);
  assert.equal(lastExited, id);

  for (const other of realmPortals.realms) {
    assert.equal(other.realmGroup.visible, false, `${other.def.id} realmGroup must hide after exit`);
    assert.equal(other.portalGroup.visible, true, `${other.def.id} portalGroup must show after exit`);
  }

  // Overworld update step after exit
  simTime += 1 / 60;
  realmPortals.update(1 / 60, simTime, P.pos);
  assertSceneFinite(`${id} post-exit overworld`);

  console.log(
    `PASS mega-realm [${id}] (r=${def.radius}m, draw=${drawEstimates[id]}): ` +
    `${samplesChecked} floor samples [${minY.toFixed(1)}..${maxY.toFixed(1)}m], ` +
    `maxStep=${maxStepJump.toFixed(2)}m, maxSeam=${maxSeamJump.toFixed(2)}m, ` +
    `clampedR=${clampedR.toFixed(1)}m/${def.radius}m, hits(in=${innerHits},out=${outerHits}), enter/exit OK`
  );
}

// The sea loads on entry. Exercise the helm with the game's keyboard state.
{
  const sea = realmPortals.pirateRealm;
  const {waterY:y} = sea.def;
  realmPortals.enterRealm('pirate');
  const stats = sea.getStats();
  assert.ok(stats.drawEstimate > 0 && stats.drawEstimate <= 75, 'loaded sea draw budget');
  assert.ok(sea.sailing && P.pos.y > y, 'spawn at helm');
  assert.ok(realmPortals.interact(P.pos) && !sea.sailing && P.pos.y < y, 'swim in open water');
  assert.ok(realmPortals.interact(P.pos) && sea.sailing, 'board from water');
  function sail(seconds, input, fps = 60) {
    Object.assign(keys,input);
    for(let i=0;i<seconds*fps;i++){
      sea.steer(1/fps);
      simTime += 1/fps;
      realmPortals.update(1/fps,simTime,P.pos);
    }
    for(const code of Object.keys(input)) keys[code]=false;
  }
  sail(4,{KeyW:true,ShiftLeft:true},30);
  assert.match(realmPortals.getInteractPrompt(P.pos),/Go Ashore/);
  assert.ok(sea.getStats().ship.z > -25, 'ship stops short of port beach');
  assert.ok(realmPortals.interact(P.pos) && !sea.sailing && P.pos.y > y, 'land on dry sand');
  assert.equal(sea.snapshot(),0);
  const treasurePositions=[];
  sea.realmGroup.updateWorldMatrix(true,true);
  sea.realmGroup.traverse(obj=>{
    if(obj.name==='Pirate Chest')treasurePositions.push(obj.getWorldPosition(new THREE.Vector3()));
  });
  assert.equal(treasurePositions.length,6);
  const before=G.crystals||0;
  for (const pos of treasurePositions){
    P.pos.copy(pos); P.pos.z+=2;
    assert.ok(sea.floorAt(P.pos.x,P.pos.z)>y);
    assert.match(realmPortals.getInteractPrompt(P.pos),/Open Chest/);
    assert.ok(realmPortals.interact(P.pos));
    assert.equal(realmPortals.interact(P.pos),false,'cannot collect twice');
  }
  assert.equal(G.crystals-before,20);
  assert.equal(sea.getStats().treasures,6);
  const progress=sea.snapshot();
  assert.ok(sea.validate(undefined)&&sea.validate(progress)&&!sea.validate(64)&&!sea.validate(-1));
  sea.restore(undefined);
  assert.equal(sea.getStats().treasures,0);
  sea.restore(progress);
  sea.board();
  sail(1,{KeyD:true},120);
  assert.ok(sea.getStats().ship.yaw<-.5);
  sail(1,{KeyS:true});
  assert.ok(sea.getStats().ship.speed<0);
  const eye=new THREE.Vector3(),focus=new THREE.Vector3();
  sea.camera(eye,focus);
  assert.ok(eye.y>y&&eye.distanceTo(focus)>15);
  // Release a moving, rotated helm. Deck queries must follow ship-local axes.
  assert.ok(sea.walkDeck() && sea.walking && !sea.sailing);
  const anchored = sea.getStats().ship;
  assert.equal(anchored.speed,0);
  assert.match(realmPortals.getInteractPrompt(P.pos),/Take the Helm/);
  advanceSim(.25);
  assert.deepEqual(sea.getStats().ship,anchored);
  assert.ok(Math.abs(P.pos.y-sea.floorAt(P.pos.x,P.pos.z))<1e-6,'feet follow the swell');
  const c=Math.cos(anchored.yaw),s=Math.sin(anchored.yaw);
  function onShip(x,z) {
    const wx=sea.def.centerX+anchored.x+x*c+z*s;
    const wz=sea.def.centerZ+anchored.z-x*s+z*c;
    return new THREE.Vector3(wx,sea.floorAt(wx,wz),wz);
  }
  const main=onShip(-1.67,3).y;
  assert.ok(Math.abs(onShip(-1.67,13).y-main-2.2)<1e-6);
  assert.ok(Math.abs(onShip(-1.67,-14).y-main-1.5)<1e-6);
  let prev=onShip(-1.67,13.5);
  for(let z=13.25;z>=-16.5;z-=.25){
    P.pos.copy(onShip(-1.67,z));
    assert.ok(!sea.collide(P.pos), 'clear port side route at z='+z);
    assert.ok(Math.abs(prev.y-P.pos.y)<.14,'walkable step at z='+z);
    prev.copy(P.pos);
  }
  assert.ok(sea.collide(onShip(0,-.55)),'solid main mast');
  assert.ok(sea.collide(onShip(7,2)),'solid rail');
  assert.match(realmPortals.getInteractPrompt(P.pos),/Set Sail|Go Ashore/);
  assert.ok(realmPortals.interact(P.pos) && !sea.walking && !sea.sailing, 'leave over bow');
  assert.ok(sea.board() && sea.walkDeck());
  assert.ok(realmPortals.interact(P.pos) && sea.sailing, 'take wheel on foot');
  assert.ok(sea.walkDeck());
  realmPortals.exitRealm();
  assert.ok(!sea.active&&!sea.sailing&&!sea.walking);
  realmPortals.enterRealm('pirate');
  assert.equal(sea.getStats().treasures,6);
  assert.equal(sea.getStats().drawEstimate,stats.drawEstimate,'no duplicate meshes on reentry');
  realmPortals.exitRealm();
  console.log('PASS pirate voyage, deck traversal, swimming, docking, six unique rewards, reentry, draws:',stats.drawEstimate);
}

// 7. Dedicated Interactive Physical Door & Floating Sky-Islands Verification Suite for 'celestia'
{
  const cel = realmPortals.realms.find((x) => x.def.id === 'celestia');
  assert.ok(cel, 'celestia realm instance missing');
  const cDef = cel.def;
  assert.equal(cDef.requiresDoorOpen, true, 'celestia def must set requiresDoorOpen === true');

  // Ensure overworld door starts CLOSED (snap closed from Section 6 roundtrip & clear cooldown)
  realmPortals.closeRealmDoor('celestia', 'overworld');
  P.pos.set(cel.approachPos.x, cel.approachPos.y, cel.approachPos.z);
  advanceSim(2.2); // clear any prior portalCooldown completely

  const owLeftPivot = cel.portalGroup.getObjectByName('celestia_ow_left_door_pivot');
  const owRightPivot = cel.portalGroup.getObjectByName('celestia_ow_right_door_pivot');
  assert.ok(owLeftPivot && owRightPivot, 'celestia overworld hinged door leaf pivots must exist');

  // 7a. Overworld door starts CLOSED, blocks walk-through, blocks auto walk-in, prompts 'Open Door',
  //     and first interact() opens door WITHOUT entering immediately.
  assert.equal(cel.isDoorOpen('overworld'), false, 'celestia overworld door must start CLOSED');
  const owClosedSt = realmPortals.getRealmDoorState('celestia', 'overworld');
  assert.ok(owClosedSt && owClosedSt.open === false && owClosedSt.progress === 0, `expected closed overworld door state, got ${JSON.stringify(owClosedSt)}`);
  assert.ok(Math.abs(owLeftPivot.rotation.y) < 1e-4 && Math.abs(owRightPivot.rotation.y) < 1e-4, 'closed overworld door leaves must sit at 0 rad');

  // Closed slab physical collision blocks player walking through center (z pushed outside!)
  const closedProbe = new THREE.Vector3(cel.overworldPos.x, cel.overworldPos.y, cel.overworldPos.z + 0.35);
  const blockedClosed = realmPortals.collideOverworld(closedProbe, 0.45);
  assert.equal(blockedClosed, true, 'collideOverworld must physically block player walking through closed door slab');
  assert.ok(
    closedProbe.z >= cel.overworldPos.z + 1.05,
    `closed door slab must push player z outside (>= ${cel.overworldPos.z + 1.05}), got ${closedProbe.z.toFixed(3)}`
  );

  // Auto walk-in in update() must NOT enter while overworld door is closed (even at threshold with 0 cooldown!)
  P.pos.set(cel.overworldPos.x, cel.overworldPos.y, cel.overworldPos.z + 1.2);
  advanceSim(0.5);
  assert.equal(realmPortals.isInRealm(), false, 'update() auto walk-in must NOT enter celestia while door is closed');

  // Prompt while closed says 'Open Door'; first interact opens door without entering immediately
  P.pos.set(cel.overworldPos.x, cel.overworldPos.y, cel.overworldPos.z + 5.2);
  const closedPrompt = realmPortals.getInteractPrompt(P.pos);
  assert.ok(
    typeof closedPrompt === 'string' && closedPrompt.includes('Open Door'),
    `expected overworld closed-door prompt containing 'Open Door', got: ${closedPrompt}`
  );
  assert.equal(realmPortals.interact(P.pos), true, 'first interact() near closed celestia door must trigger door open');
  assert.equal(realmPortals.isInRealm(), false, 'first interact() must NOT enter celestia immediately');
  const openingSt = realmPortals.getRealmDoorState('celestia', 'overworld');
  assert.equal(openingSt.opening, true, 'door state should report opening === true right after first interact');

  // 7b. Advance update() ~1.3s -> door fully open (progress >= 0.99), hinged leaves swung open,
  //     central opening walkable while stone jambs remain solid, prompt says 'Step Through Door',
  //     and walking to threshold enters celestia automatically!
  advanceSim(1.3);
  const owOpenSt = realmPortals.getRealmDoorState('celestia', 'overworld');
  assert.ok(
    owOpenSt && owOpenSt.open === true && owOpenSt.progress >= 0.99,
    `expected overworld door open with progress >= 0.99 after 1.3s, got ${JSON.stringify(owOpenSt)}`
  );
  assert.equal(cel.isDoorOpen('overworld'), true, 'isDoorOpen("overworld") must be true after 1.3s');
  assert.ok(
    owLeftPivot.rotation.y <= -1.85 && owRightPivot.rotation.y >= 1.85,
    `hinged overworld door leaves must swing open (~∓1.92 rad), got L=${owLeftPivot.rotation.y.toFixed(3)}, R=${owRightPivot.rotation.y.toFixed(3)}`
  );

  // Open central opening lets player pass cleanly with zero push-back
  for (const offset of [[0, 0.2], [0, -0.2], [1.4, 0], [-1.4, 0]]) {
    const passProbe = new THREE.Vector3(cel.overworldPos.x + offset[0], cel.overworldPos.y, cel.overworldPos.z + offset[1]);
    const hitCenter = realmPortals.collideOverworld(passProbe, 0.45);
    assert.equal(hitCenter, false, `open door central opening at (${offset[0]},${offset[1]}) must not block player`);
  }
  // Left & right stone door jambs remain solid even when leaves are swung wide open
  for (const side of [-1, 1]) {
    const jambProbe = new THREE.Vector3(cel.overworldPos.x + side * 3.1, cel.overworldPos.y, cel.overworldPos.z);
    const jambBeforeX = jambProbe.x;
    const hitJamb = realmPortals.collideOverworld(jambProbe, 0.45);
    assert.equal(hitJamb, true, `stone jamb at side=${side} must remain solid when door is open`);
    assert.ok(Math.abs(jambProbe.x - jambBeforeX) > 0.1 || Math.abs(jambProbe.z - cel.overworldPos.z) > 0.1, 'jamb must push player out');
  }

  const openPrompt = realmPortals.getInteractPrompt(P.pos);
  assert.ok(
    typeof openPrompt === 'string' && openPrompt.includes('Step Through Door'),
    `expected open-door prompt containing 'Step Through Door', got: ${openPrompt}`
  );

  // Walking to threshold auto-enters 'celestia' (no interact() call!)
  P.pos.set(cel.overworldPos.x, cel.overworldPos.y, cel.overworldPos.z + 1.2);
  advanceSim(0.1);
  assert.equal(realmPortals.isInRealm(), true, 'walking through open celestia threshold must auto-enter realm');
  assert.equal(realmPortals.getActiveRealm()?.id, 'celestia', 'active realm must be celestia after auto walk-in');

  // 7c. Inside celestia: return door starts CLOSED; verify floorAt finite & continuous across
  //     Central Sanctuary, all 6 bridges, all 6 satellite islands and the outer cloud sea.
  assert.equal(cel.isDoorOpen('return'), false, 'celestia return door must start CLOSED on entry');
  const retClosedSt = realmPortals.getRealmDoorState('celestia', 'return');
  assert.ok(retClosedSt && retClosedSt.open === false && retClosedSt.progress === 0, `expected closed return door state, got ${JSON.stringify(retClosedSt)}`);

  const retLeftPivot = cel.realmGroup.getObjectByName('celestia_ret_left_door_pivot');
  const retRightPivot = cel.realmGroup.getObjectByName('celestia_ret_right_door_pivot');
  assert.ok(retLeftPivot && retRightPivot, 'celestia return hinged door leaf pivots must exist');

  assert.deepEqual(CELESTIA_ISLANDS.map(i => i.r), [320, 160, 160, 200, 145, 145, 145]);
  const { modelTreeCount, treeSpecies } = cel.getStats();
  assert.ok(modelTreeCount > 1000 && Object.keys(treeSpecies).length === 4);
  assert.equal(Object.values(treeSpecies).reduce((total, n) => total + n, 0), modelTreeCount);
  const centralR = CELESTIA_ISLANDS[0].r;
  for (const [idx, island] of CELESTIA_ISLANDS.entries()) {
    assert.ok(Math.hypot(island.cx, island.cz) + island.r + 28 < cDef.radius, island.id + ' fits inside realm');
    for (const other of CELESTIA_ISLANDS.slice(idx + 1)) {
      assert.ok(Math.hypot(island.cx - other.cx, island.cz - other.cz) > island.r + other.r,
        island.id + ' must be separate from ' + other.id);
    }
  }
  let skyFloorSamples = 0;
  let maxSkyJump = 0;
  function checkSkyPoint(lx, lz, tag) {
    const wx = cDef.centerX + lx;
    const wz = cDef.centerZ + lz;
    const y0 = realmPortals.floorAt(wx, wz);
    const yX = realmPortals.floorAt(wx + 0.5, wz);
    const yZ = realmPortals.floorAt(wx, wz + 0.5);
    assert.ok(Number.isFinite(y0) && Number.isFinite(yX) && Number.isFinite(yZ), `NaN floorAt in celestia [${tag}] at (${lx.toFixed(1)},${lz.toFixed(1)})`);
    const jump = Math.max(Math.abs(yX - y0), Math.abs(yZ - y0));
    if (jump > maxSkyJump) maxSkyJump = jump;
    assert.ok(jump < 3.5, `steep discontinuity (${jump.toFixed(2)}m / 0.5m) in celestia [${tag}] at (${lx.toFixed(1)},${lz.toFixed(1)})`);
    skyFloorSamples++;
    return y0;
  }

  // Central Sanctuary (plaza, twin pools, citadel, return dais, rim)
  for (let gx = -centralR; gx <= centralR; gx += 15) {
    for (let gz = -centralR; gz <= centralR; gz += 15) {
      if (Math.hypot(gx, gz) <= centralR - 4) checkSkyPoint(gx, gz, 'central-sanctuary');
    }
  }
  const citFloor = checkSkyPoint(0, -125, 'citadel-crest');
  assert.ok(citFloor > cDef.floorY + 15, `expected elevated Northern Citadel floor, got ${citFloor.toFixed(2)}`);

  // All 6 Satellite Sky-Islands + All 6 Starlight Bridges connecting Central Sanctuary to each Satellite
  for (let si = 1; si < CELESTIA_ISLANDS.length; si++) {
    const sat = CELESTIA_ISLANDS[si];
    // Satellite center & interior + rim rings
    const satCenterY = checkSkyPoint(sat.cx, sat.cz, `satellite-${sat.id}-center`);
    assert.ok(satCenterY > cDef.floorY + 4, `satellite ${sat.id} center must float well above cloud-sea, got ${satCenterY.toFixed(2)}`);
    for (const frac of [0.35, 0.72, 0.96]) {
      for (let k = 0; k < 8; k++) {
        const a = (k / 8) * Math.PI * 2;
        checkSkyPoint(sat.cx + Math.cos(a) * sat.r * frac, sat.cz + Math.sin(a) * sat.r * frac, `satellite-${sat.id}`);
      }
    }
    // Starlight Bridge axis from Central rim to Satellite rim
    const dist = Math.hypot(sat.cx, sat.cz);
    const ux = sat.cx / dist;
    const uz = sat.cz / dist;
    const startD = centralR - 14;
    const endD = dist - (sat.r - 14);
    for (let step = 0; step <= 24; step++) {
      const dAlong = startD + ((endD - startD) * step) / 24;
      const by = checkSkyPoint(ux * dAlong, uz * dAlong, `bridge-${sat.id}`);
      assert.ok(by > cDef.floorY - 2, `starlight bridge to ${sat.id} dipped into cloud-sea (${by.toFixed(2)}m) at step=${step}`);
    }
  }

  // Outer cloud-sea floor up to the expanded boundary.
  for (const rad of [240, 320, 440, 540, 620, 650, 760, 840, cDef.radius - 2, cDef.radius]) {
    for (let k = 0; k < 24; k++) {
      const a = (k / 24) * Math.PI * 2;
      checkSkyPoint(Math.cos(a) * rad, Math.sin(a) * rad, `cloud-sea-r${rad}`);
    }
  }

  // Return door closed physical collision + no auto walk-out while closed (clear enter cooldown first!)
  P.pos.set(cel.returnPos.x, cel.returnPos.y, cel.returnPos.z - 5.2);
  advanceSim(2.2); // clear 2.0s enter portalCooldown
  const retClosedProbe = new THREE.Vector3(cel.returnPos.x, cel.returnPos.y, cel.returnPos.z - 0.35);
  const retBlockedClosed = realmPortals.collide(retClosedProbe, 0.45);
  assert.equal(retBlockedClosed, true, 'collide() must physically block closed return door inside celestia');
  assert.ok(
    retClosedProbe.z <= cel.returnPos.z - 1.05,
    `closed return door must push player north outside (<= ${cel.returnPos.z - 1.05}), got ${retClosedProbe.z.toFixed(3)}`
  );

  // Standing at return threshold with cooldown elapsed must NOT exit while return door is closed
  P.pos.set(cel.returnPos.x, cel.returnPos.y, cel.returnPos.z - 1.2);
  advanceSim(0.4);
  assert.equal(realmPortals.isInRealm(), true, 'update() auto walk-out must NOT exit while return door is closed');

  // [E] interact opens return door -> advance ~1.3s -> return door opens -> walking across threshold exits!
  P.pos.set(cel.returnPos.x, cel.returnPos.y, cel.returnPos.z - 5.2);
  const retClosedPrompt = realmPortals.getInteractPrompt(P.pos);
  assert.ok(
    typeof retClosedPrompt === 'string' && retClosedPrompt.includes('Open Door'),
    `expected return closed-door prompt containing 'Open Door', got: ${retClosedPrompt}`
  );
  assert.equal(realmPortals.interact(P.pos), true, 'interact() must open closed return door');
  assert.equal(realmPortals.isInRealm(), true, 'opening return door must NOT exit celestia immediately');
  advanceSim(1.3);
  const retOpenSt = realmPortals.getRealmDoorState('celestia', 'return');
  assert.ok(
    retOpenSt && retOpenSt.open === true && retOpenSt.progress >= 0.99,
    `expected return door open with progress >= 0.99 after 1.3s, got ${JSON.stringify(retOpenSt)}`
  );
  assert.ok(
    retLeftPivot.rotation.y <= -1.85 && retRightPivot.rotation.y >= 1.85,
    `hinged return door leaves must swing open (~∓1.92 rad), got L=${retLeftPivot.rotation.y.toFixed(3)}, R=${retRightPivot.rotation.y.toFixed(3)}`
  );
  const retPassProbe = new THREE.Vector3(cel.returnPos.x, cel.returnPos.y, cel.returnPos.z - 0.15);
  assert.equal(realmPortals.collide(retPassProbe, 0.45), false, 'open return door central opening must be walkable');
  const retOpenPrompt = realmPortals.getInteractPrompt(P.pos);
  assert.ok(
    typeof retOpenPrompt === 'string' && retOpenPrompt.includes('Step Through Door'),
    `expected return open-door prompt containing 'Step Through Door', got: ${retOpenPrompt}`
  );

  // Walk across return threshold -> auto-exits cleanly back to Overworld!
  P.pos.set(cel.returnPos.x, cel.returnPos.y, cel.returnPos.z - 1.2);
  advanceSim(0.1);
  assert.equal(realmPortals.isInRealm(), false, 'walking across open return threshold must auto-exit back to overworld');
  assert.equal(realmPortals.getActiveRealm(), null);
  assert.equal(lastExited, 'celestia');

  // 7d. Walking > 24m away from open overworld door smoothly auto-closes it (progress -> 0)
  P.pos.set(cel.overworldPos.x, cel.overworldPos.y, cel.overworldPos.z + 6.0);
  realmPortals.openRealmDoor('celestia', 'overworld');
  advanceSim(1.3);
  assert.equal(realmPortals.getRealmDoorState('celestia', 'overworld').open, true, 'overworld door should be open before auto-close test');

  // Walk 30m away (> 24m auto-close distance)
  P.pos.set(cel.overworldPos.x, cel.overworldPos.y, cel.overworldPos.z + 30.0);
  advanceSim(0.5);
  const midCloseSt = realmPortals.getRealmDoorState('celestia', 'overworld');
  assert.ok(
    midCloseSt.progress > 0.01 && midCloseSt.progress < 0.99,
    `expected smooth auto-close mid-transition (0 < progress < 1), got ${JSON.stringify(midCloseSt)}`
  );
  advanceSim(1.2);
  const autoClosedSt = realmPortals.getRealmDoorState('celestia', 'overworld');
  assert.ok(
    autoClosedSt.open === false && autoClosedSt.progress <= 0.001,
    `expected overworld door auto-closed (progress -> 0) after walking >24m away, got ${JSON.stringify(autoClosedSt)}`
  );
  assert.ok(
    Math.abs(owLeftPivot.rotation.y) < 0.01 && Math.abs(owRightPivot.rotation.y) < 0.01,
    `auto-closed door leaves must return to 0 rad, got L=${owLeftPivot.rotation.y.toFixed(4)}, R=${owRightPivot.rotation.y.toFixed(4)}`
  );
  const reClosedProbe = new THREE.Vector3(cel.overworldPos.x, cel.overworldPos.y, cel.overworldPos.z + 0.35);
  assert.equal(realmPortals.collideOverworld(reClosedProbe, 0.45), true, 'auto-closed overworld door must block collision again');
  assertSceneFinite('celestia interactive physical door suite');

  console.log(
    `PASS celestia interactive physical door & sky-islands suite: ` +
    `closed-block -> [E] open (~1.3s, ±1.92rad) -> pass-center/solid-jamb -> walk-in enter -> ` +
    `${skyFloorSamples} sky/bridge/cloud-sea samples (0 NaN, maxJump=${maxSkyJump.toFixed(2)}m) -> ` +
    `return closed-block -> [E] open -> walk-out exit -> >24m smooth auto-close (progress=${autoClosedSt.progress})`
  );
}

// 8. Verify syncExternalTeleport keeps player inside at r=radius+60 and auto-exits past r=radius+80 / overworld
realmPortals.enterRealm('forest');
assert.equal(realmPortals.isInRealm(), true);
const forestDef = DIMENSIONAL_REALMS.forest;
P.pos.set(forestDef.centerX + forestDef.radius + 40, forestDef.floorY + 10, forestDef.centerZ);
realmPortals.update(1 / 60, simTime + 0.02, P.pos);
assert.equal(realmPortals.isInRealm(), true, 'syncExternalTeleport should allow small buffer inside radius+80');
P.pos.set(0, 1.5, 0);
realmPortals.update(1 / 60, simTime + 0.04, P.pos);
assert.equal(realmPortals.isInRealm(), false, 'syncExternalTeleport must auto-exit when moved to overworld');
assert.ok(enterCount >= 9 && exitCount >= 9, `expected enter/exit callbacks (enter=${enterCount}, exit=${exitCount})`);
console.log(`PASS syncExternalTeleport & callbacks (enter=${enterCount}, exit=${exitCount}, terrainUpdates=${terrainUpdates})`);

// 9. Clean dispose()
realmPortals.dispose();
assert.equal(scene.children.length, 0, `expected empty scene after dispose(), found ${scene.children.length} leftover children`);
console.log('PASS clean dispose(): 0 leftover objects in scene');
