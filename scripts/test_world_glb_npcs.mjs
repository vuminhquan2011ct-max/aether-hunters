// node scripts/test_world_glb_npcs.mjs
// Wave 57 Verification Suite for Zone-Aware World GLB NPC Engine & 30-NPC Roster
// Tests:
//   1. Source hygiene: 0 Vietnamese diacritics, 0 bare pow( calls
//   2. Locked 30-NPC roster integrity, exact zone counts, English dialogue, zero overlap
//   3. Strict zero-download gate before allowLoad === true
//   4. Proximity lazy-load (< 95m), distance hide (> 75m), 15Hz anim throttle (42-75m)
//   5. Strict zone gating across all 9 zones + inSubZone & boss-arena guard
//   6. Auto-normalize safety net (2cm Varka, 168m Odin, 54u Rowan, off-center Dolly, centered Rumi)
//   7. Universal Rig Relaxer & Smooth Alive Animator (UE, 3dsMax Biped, Blender/Baelz + .002 fallback)
//   8. Unrigged NPC idle styles (idol, forge + keepFacing: true, calm yaw turn)
//   9. Cyberpunk District dynamic grounding (waits for cyberCity ready without triggering spawn early)
//  10. [E] interaction cycling, pooled zero-GC nameplates, ensureLoaded, getStats, failed loads & dispose()

import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { registerHooks } from 'node:module';

const threeUrl = new URL('../src/vendor/three/build/three.module.min.js', import.meta.url);
const hooks = registerHooks({
  resolve(specifier, ctx, next) {
    return specifier === 'three' ? { url: threeUrl.href, shortCircuit: true } : next(specifier, ctx);
  },
});

const THREE = await import(threeUrl);
const { WORLD_GLB_NPC_ROSTER, createWorldGlbNpcs } = await import('../src/world/world_glb_npcs.js');
hooks.deregister();

const VN_DIACRITICS_RE =
  /[\u00C0-\u00C3\u00C8-\u00CA\u00CC-\u00CD\u00D2-\u00D5\u00D9-\u00DA\u00DD\u00E0-\u00E3\u00E8-\u00EA\u00EC-\u00ED\u00F2-\u00F5\u00F9-\u00FA\u00FD\u0102-\u0103\u0110-\u0111\u0128-\u0129\u0168-\u0169\u01A0-\u01A1\u01AF-\u01B0\u1EA0-\u1EF9]/;

const RAD2DEG = 180 / Math.PI;

function assertFiniteTree(root, label) {
  root.updateMatrixWorld(true);
  root.traverse((obj) => {
    for (let i = 0; i < 16; i++) {
      assert.ok(
        Number.isFinite(obj.matrixWorld.elements[i]),
        `NaN/Inf matrixWorld[${i}] on ${obj.name || obj.type} (${label})`
      );
    }
    if (obj.quaternion) {
      assert.ok(
        Number.isFinite(obj.quaternion.x) &&
          Number.isFinite(obj.quaternion.y) &&
          Number.isFinite(obj.quaternion.z) &&
          Number.isFinite(obj.quaternion.w),
        `NaN/Inf quaternion on ${obj.name || obj.type} (${label})`
      );
    }
  });
}

function makeStaticMockGltf({ minY = 0, height = 1.75, width = 0.6, depth = 0.4, offsetX = 0, offsetZ = 0, rootScale = 1 } = {}) {
  const root = new THREE.Group();
  root.scale.setScalar(rootScale);
  const geo = new THREE.BoxGeometry(width / rootScale, height / rootScale, depth / rootScale);
  geo.translate(offsetX / rootScale, (minY + height * 0.5) / rootScale, offsetZ / rootScale);
  const tex = new THREE.DataTexture(new Uint8Array([255, 255, 255, 255]), 1, 1, THREE.RGBAFormat);
  const mat = new THREE.MeshStandardMaterial({ map: tex });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.name = 'body_mesh';
  mesh.castShadow = true;
  mesh.receiveShadow = false;
  root.add(mesh);
  return { scene: root };
}

// Helper to build a real T-pose THREE.SkinnedMesh + THREE.Skeleton across UE / Biped / Blender conventions
function makeRiggedTPoseMockGltf(convention, { heightScale = 1, offsetX = 0 } = {}) {
  const root = new THREE.Group();
  root.scale.setScalar(heightScale);

  const names =
    convention === 'ue'
      ? {
          pelvis: 'pelvis_09',
          spines: ['spine_01_010', 'spine_02_011', 'spine_03_012'],
          neck: 'neck_01_080',
          head: 'head_081',
          clavL: 'clavicle_l_0228',
          upL: 'upperarm_l_0229',
          loL: 'lowerarm_l_0230',
          handL: 'hand_l_0231',
          clavR: 'clavicle_r_019',
          upR: 'upperarm_r_020',
          loR: 'lowerarm_r_021',
          handR: 'hand_r_031',
          distractors: ['fixed_upperarm_r_061', 'upperarm_bicep_r_062', 'Cm_Head_086', 'Wp_Hand_R_032'],
        }
      : convention === 'biped'
        ? {
            pelvis: 'Bip001_Pelvis_06',
            spines: ['Bip001_Spine_09', 'Bip001_Spine1_017'],
            neck: 'Bip001_Neck_018',
            head: 'Bip001_Head_019',
            clavL: 'Bip001_L_Clavicle_0150',
            upL: 'Bip001_L_UpperArm_0151',
            loL: 'Bip001_L_Forearm_0152',
            handL: 'Bip001_L_Hand_0153',
            clavR: 'Bip001_R_Clavicle_0273',
            upR: 'Bip001_R_UpperArm_0274',
            loR: 'Bip001_R_Forearm_0275',
            handR: 'Bip001_R_Hand_0276',
            distractors: ['Bip001_HeadNub_078', 'Bone_LUpArmTwist_0269'],
          }
        : convention === 'blender_baelz'
          ? {
              pelvis: 'Hips_02',
              spines: ['Spine_03', 'Chest_04'],
              neck: 'Neack_05',
              head: 'Head_06',
              clavL: 'Shoulder_L_068',
              upL: 'arm_L_00',
              loL: 'Elbow_L_01',
              handL: 'Wrist_L_069',
              clavR: 'Shoulder_R_096',
              upR: 'arm_R_097',
              loR: 'Elbow_R_098',
              handR: 'Wrist_R_099',
              distractors: ['arm_L002_086', 'arm_R002_0116'],
            }
          : {
              pelvis: 'Hips',
              spines: ['Spine_03', 'Chest_04'],
              neck: 'Neack_05',
              head: 'Head_06',
              clavL: 'Shoulder_L',
              upL: 'arm_L',
              loL: 'arm_L.002',
              handL: 'arm_L.003',
              clavR: 'Shoulder_R',
              upR: 'arm_R',
              loR: 'arm_R.002',
              handR: 'arm_R.003',
              distractors: [],
            };

  const bones = [];
  const mkBone = (name, parent, x, y, z, rx = 0, ry = 0, rz = 0) => {
    const b = new THREE.Bone();
    b.name = name;
    b.position.set(x, y, z);
    b.rotation.set(rx, ry, rz);
    if (parent) parent.add(b);
    bones.push(b);
    return b;
  };

  // Introduce distinct rotated local frames per convention to prove coordinate invariance!
  const twistL = convention === 'ue' ? 0.5 : convention === 'biped' ? -Math.PI * 0.5 : 0.25;
  const twistR = convention === 'ue' ? -0.5 : convention === 'biped' ? Math.PI * 0.5 : -0.25;

  const pelvis = mkBone(names.pelvis, root, offsetX, 0.95, 0);
  let curSpine = pelvis;
  const spineStep = 0.45 / names.spines.length;
  for (let i = 0; i < names.spines.length; i++) {
    curSpine = mkBone(names.spines[i], curSpine, 0, spineStep, 0);
  }
  const neck = mkBone(names.neck, curSpine, 0, 0.10, 0);
  const head = mkBone(names.head, neck, 0, 0.12, 0);

  // Left arm in pure horizontal T-pose (+X outward)
  const clavL = mkBone(names.clavL, curSpine, 0.06, 0.04, 0);
  const upL = mkBone(names.upL, clavL, 0.12, 0, 0, twistL, 0, 0);
  const loL = mkBone(names.loL, upL, 0.28, 0, 0);
  const handL = mkBone(names.handL, loL, 0.26, 0, 0);

  // Right arm in pure horizontal T-pose (-X outward)
  const clavR = mkBone(names.clavR, curSpine, -0.06, 0.04, 0);
  const upR = mkBone(names.upR, clavR, -0.12, 0, 0, twistR, 0, 0);
  const loR = mkBone(names.loR, upR, -0.28, 0, 0);
  const handR = mkBone(names.handR, loR, -0.26, 0, 0);

  // Add distractor bones that must NEVER hijack primary slots
  for (let i = 0; i < names.distractors.length; i++) {
    mkBone(names.distractors[i], curSpine, 0.01 * (i + 1), 0.02, 0.01);
  }

  // Skinned mesh spanning y = 0..1.80
  const geo = new THREE.BoxGeometry(0.5, 1.8, 0.35);
  geo.translate(offsetX, 0.9, 0);
  const vCount = geo.attributes.position.count;
  const skinIndices = new Uint16Array(vCount * 4);
  const skinWeights = new Float32Array(vCount * 4);
  for (let i = 0; i < vCount; i++) {
    skinIndices[i * 4] = 0;
    skinWeights[i * 4] = 1;
  }
  geo.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(skinIndices, 4));
  geo.setAttribute('skinWeight', new THREE.Float32BufferAttribute(skinWeights, 4));

  const tex = new THREE.DataTexture(new Uint8Array([220, 210, 255, 255]), 1, 1, THREE.RGBAFormat);
  const mat = new THREE.MeshStandardMaterial({ map: tex });
  const skinnedMesh = new THREE.SkinnedMesh(geo, mat);
  skinnedMesh.name = 'skinned_body_' + convention;
  skinnedMesh.castShadow = true;
  skinnedMesh.receiveShadow = false;
  skinnedMesh.frustumCulled = true;
  root.add(skinnedMesh);

  root.updateMatrixWorld(true);
  const skeleton = new THREE.Skeleton(bones);
  skinnedMesh.bind(skeleton);

  return {
    scene: root,
    bones: { pelvis, neck, head, clavL, upL, loL, handL, clavR, upR, loR, handR },
    skinnedMesh,
  };
}

function measureArmAngleFromDownDeg(upperArm, lowerArm, rootForUpdate) {
  rootForUpdate.updateMatrixWorld(true);
  const pU = new THREE.Vector3();
  const pL = new THREE.Vector3();
  upperArm.getWorldPosition(pU);
  lowerArm.getWorldPosition(pL);
  const dir = pL.sub(pU).normalize();
  const down = new THREE.Vector3(0, -1, 0);
  return Math.acos(Math.max(-1, Math.min(1, dir.dot(down)))) * RAD2DEG;
}

/* ============================================================================
 * 1. SOURCE HYGIENE: 0 VIETNAMESE DIACRITICS & 0 pow( CALLS
 * ==========================================================================*/
console.log('--- 1. Source Hygiene & English Language Audit ---');

const engineSrc = await readFile(new URL('../src/world/world_glb_npcs.js', import.meta.url), 'utf8');
const testSrc = await readFile(new URL('./test_world_glb_npcs.mjs', import.meta.url), 'utf8');

assert.equal(VN_DIACRITICS_RE.test(engineSrc), false, 'src/world/world_glb_npcs.js must contain 0 Vietnamese diacritics');
assert.equal(VN_DIACRITICS_RE.test(testSrc), false, 'scripts/test_world_glb_npcs.mjs must contain 0 Vietnamese diacritics');
assert.equal(/\bpow\s*\(/.test(engineSrc), false, 'src/world/world_glb_npcs.js must contain 0 pow( calls');
console.log('PASS 1: 0 Vietnamese diacritics in both files, 0 pow( calls');

/* ============================================================================
 * 2. LOCKED 30-NPC ROSTER INTEGRITY & SPATIAL CLEARANCE
 * ==========================================================================*/
console.log('--- 2. Locked 30-NPC Roster & Spatial Audit ---');

assert.equal(WORLD_GLB_NPC_ROSTER.length, 30, `Expected 30 NPCs, got ${WORLD_GLB_NPC_ROSTER.length}`);

const ids = new Set();
const urls = new Set();
const zoneCounts = {};
let featuredCount = 0;

for (const npc of WORLD_GLB_NPC_ROSTER) {
  assert.ok(!ids.has(npc.id), `Duplicate NPC id: ${npc.id}`);
  ids.add(npc.id);
  assert.ok(!urls.has(npc.url), `Duplicate NPC url: ${npc.url}`);
  urls.add(npc.url);

  assert.ok(npc.url.startsWith('./models/npcs/') && npc.url.endsWith('.glb'), `Invalid url for ${npc.id}: ${npc.url}`);
  assert.ok(npc.name.length >= 4 && !VN_DIACRITICS_RE.test(npc.name), `Invalid name for ${npc.id}`);
  assert.ok(npc.title.length >= 4 && !VN_DIACRITICS_RE.test(npc.title), `Invalid title for ${npc.id}`);
  assert.ok(Number.isFinite(npc.x) && Number.isFinite(npc.z) && Number.isFinite(npc.rotY), `Non-finite coords on ${npc.id}`);
  assert.ok(npc.targetHeight >= 1.60 && npc.targetHeight <= 1.90, `Unexpected targetHeight on ${npc.id}: ${npc.targetHeight}`);
  assert.equal(npc.lines.length, 3, `NPC ${npc.id} must have exactly 3 English dialogue lines`);
  for (const line of npc.lines) {
    assert.ok(typeof line === 'string' && line.length >= 25, `Line too short on ${npc.id}`);
    assert.equal(VN_DIACRITICS_RE.test(line), false, `Vietnamese diacritic found in ${npc.id} dialogue`);
  }

  zoneCounts[npc.zone] = (zoneCounts[npc.zone] || 0) + 1;
  if (npc.featured) featuredCount++;
}

assert.equal(featuredCount, 10, `Expected 10 featured hero NPCs, got ${featuredCount}`);
assert.deepEqual(zoneCounts, {
  overworld: 21,
  training: 1,
  forest: 2,
  meadow: 1,
  snow: 1,
  egypt: 1,
  rice: 1,
  celestia: 1,
  pirate: 1,
});

// Check no two NPCs in the same zone overlap (< 5m)
for (let i = 0; i < WORLD_GLB_NPC_ROSTER.length; i++) {
  for (let j = i + 1; j < WORLD_GLB_NPC_ROSTER.length; j++) {
    const a = WORLD_GLB_NPC_ROSTER[i];
    const b = WORLD_GLB_NPC_ROSTER[j];
    if (a.zone !== b.zone) continue;
    const d = Math.hypot(a.x - b.x, a.z - b.z);
    assert.ok(d >= 5.0, `NPCs ${a.id} and ${b.id} are too close (${d.toFixed(2)}m)`);
  }
}

// Check Sakura Village & Starlight Port clearance from existing NPCs & landmarks
const existingOverworldSpots = [
  ['ayaka', -5.4, -11.6],
  ['renji', -15.5, -5.1],
  ['sora', 12.0, 2.6],
  ['elder', -13.2, -16.2],
  ['takeshi', -2.4, -33.4],
  ['mei', 12.2, 6.5],
  ['hana', -8.6, 5.4],
  ['ken', -21.2, 38.4],
  ['haru', -4.6, 7.2],
  ['daiki', 9.4, -30.5],
  ['guildmaster', 46.0, 280.0],
  ['portmerchant', 58.0, 286.0],
  ['port_fountain', 52.0, 284.0],
];
for (const npc of WORLD_GLB_NPC_ROSTER) {
  if (npc.zone !== 'overworld') continue;
  for (const [label, ex, ez] of existingOverworldSpots) {
    const d = Math.hypot(npc.x - ex, npc.z - ez);
    assert.ok(d >= 3.5, `World NPC ${npc.id} collides with ${label} (${d.toFixed(2)}m)`);
  }
}

// Verify key special flags & polished QA coordinates (#932)
const rowanDef = WORLD_GLB_NPC_ROSTER.find((n) => n.id === 'rowan_craftsman');
const varkaDef = WORLD_GLB_NPC_ROSTER.find((n) => n.id === 'varka_commander');
const elowenDef = WORLD_GLB_NPC_ROSTER.find((n) => n.id === 'elowen_elf');
assert.equal(rowanDef.keepFacing, true);
assert.equal(rowanDef.x, 25.2);
assert.equal(rowanDef.z, 292.0);
assert.equal(varkaDef.x, 42.8);
assert.equal(varkaDef.z, -44.2);
assert.ok(Math.hypot(varkaDef.x - 34, varkaDef.z - -48) >= 9.0, 'Varka must stay well clear of Training Portal trigger');
assert.equal(elowenDef.x, -3997.5);
assert.equal(elowenDef.z, -7176.5);
assert.equal(elowenDef.rotY, 2.9);
assert.equal(WORLD_GLB_NPC_ROSTER.find((n) => n.id === 'rumi_idol').idleStyle, 'idol');
assert.equal(WORLD_GLB_NPC_ROSTER.find((n) => n.id === 'pack_galen').y, 120.0);
console.log('PASS 2: All 30 NPCs verified (10 heroes + 20 pack, 9 zones, 90 English lines, 0 collisions)');

/* ============================================================================
 * 3. ZERO DOWNLOADS BEFORE allowLoad === true + PROXIMITY / DISTANCE / THROTTLE
 * ==========================================================================*/
console.log('--- 3. Zero-Download Gate, Lazy Load, Distance Hide & 15Hz Throttle ---');

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(50, 16 / 9, 0.1, 700);
const mockRenderer = { capabilities: { getMaxAnisotropy: () => 16 } };
const loadedUrls = [];
const rigHandles = new Map();

class MockGLTFLoader {
  load(url, onLoad, _onProgress, onError) {
    loadedUrls.push(url);
    queueMicrotask(() => {
      if (url.includes('npc_20.glb')) {
        onError(new Error('Simulated 404 for failure-handling test'));
        return;
      }
      if (url.includes('varka_knight.glb')) {
        // Extreme 2cm tiny scale (0.02m raw!) + Biped rig
        const built = makeRiggedTPoseMockGltf('biped', { heightScale: 0.0111 });
        rigHandles.set('varka_commander', built);
        onLoad({ scene: built.scene });
        return;
      }
      if (url.includes('odin_elf.glb')) {
        // Extreme 168m cm-scale + Biped rig
        const built = makeRiggedTPoseMockGltf('biped', { heightScale: 93.3 });
        rigHandles.set('elowen_elf', built);
        onLoad({ scene: built.scene });
        return;
      }
      if (url.includes('hakos_baelz.glb')) {
        const built = makeRiggedTPoseMockGltf('blender_baelz', { heightScale: 1.0 });
        rigHandles.set('baelz_festival', built);
        onLoad({ scene: built.scene });
        return;
      }
      if (url.includes('ashley_silver_palace.glb')) {
        const built = makeRiggedTPoseMockGltf('ue', { heightScale: 1.05 });
        rigHandles.set('ashley_inspector', built);
        onLoad({ scene: built.scene });
        return;
      }
      if (url.includes('afk_journey_dolly.glb')) {
        // Off-center by -5.61m!
        const built = makeRiggedTPoseMockGltf('blender_alt', { heightScale: 1.18, offsetX: -5.61 });
        rigHandles.set('dolly_innkeeper', built);
        onLoad({ scene: built.scene });
        return;
      }
      if (url.includes('noble_craftsman.glb')) {
        // 54.12-unit tall static model
        onLoad(makeStaticMockGltf({ minY: 0, height: 54.12, width: 64.48, depth: 64.48 }));
        return;
      }
      if (url.includes('rumi_idol.glb')) {
        // Y-centered -0.5..+0.5 static model
        onLoad(makeStaticMockGltf({ minY: -0.5, height: 1.0, width: 0.45, depth: 0.35 }));
        return;
      }
      onLoad(makeStaticMockGltf({ minY: 0, height: 1.78, width: 0.6, depth: 0.4 }));
    });
  }
}

let cyberSpawnReads = 0;
let cyberReadyFlag = false;
const mockCyberCity = {
  get ready() {
    return cyberReadyFlag;
  },
  get spawn() {
    cyberSpawnReads++;
    return { x: -1550.0, z: -180.0 };
  },
  floorAt(x, z) {
    return cyberReadyFlag ? 4.25 + (x + 1550) * 0.001 : null;
  },
  collide(pos, rad) {
    // Push any NPC landing near (-1546.5, -176.0) slightly +X to simulate pillar collision avoidance
    if (Math.hypot(pos.x - -1546.5, pos.z - -176.0) < 0.8) {
      pos.x += rad;
    }
  },
};

const floorLookup = (x, z, zone) => {
  if (zone === 'training') return 120.0;
  if (zone === 'forest') return 14.5;
  if (zone === 'meadow') return 8.25;
  if (zone === 'snow') return 22.0;
  if (zone === 'egypt') return 6.0;
  if (zone === 'rice') return 11.5;
  if (zone === 'celestia') return 88.0;
  if (zone === 'pirate') return 2.4;
  return 2.0 + Math.sin(x * 0.01) * 0.5;
};

const npcSys = createWorldGlbNpcs({
  THREE,
  scene,
  GLTFLoader: MockGLTFLoader,
  renderer: mockRenderer,
  groundY: (x, z) => floorLookup(x, z, 'overworld'),
  getFloorY: floorLookup,
  cyberCity: mockCyberCity,
});

assert.equal(npcSys.group.name, 'world_glb_npcs');
assert.equal(npcSys.group.parent, scene);
assert.equal(npcSys.npcs.length, 30);
assert.equal(npcSys.group.visible, false);

// 3.1 Title Screen gate (allowLoad = false): 0 downloads even standing right on Baelz!
const playerPos = new THREE.Vector3(9.2, 2.0, -12.0);
for (let f = 0; f < 25; f++) {
  npcSys.update(1 / 60, f / 60, playerPos, camera, 'overworld', false, false);
}
assert.equal(loadedUrls.length, 0, 'Must perform ZERO downloads while allowLoad === false');
assert.equal(npcSys.getStats().loadedCount, 0);
assert.equal(npcSys.getStats().visibleCount, 0);
assert.equal(npcSys.group.visible, false);
assert.equal(npcSys.getNearestInteractable(playerPos, 'overworld', 3.8), null);
assert.equal(npcSys.getNameplateTargets(playerPos, 'overworld', 22).length, 0);

// 3.2 Far distance (> 95m from all NPCs) with allowLoad = true: still 0 downloads!
playerPos.set(500.0, 2.0, 500.0);
npcSys.update(1 / 60, 1.0, playerPos, camera, 'overworld', false, true);
await new Promise((r) => setTimeout(r, 10));
assert.equal(loadedUrls.length, 0, 'Must not load any NPC when player is > 95m from all NPCs');

// 3.3 Proximity lazy-load (< 95m) while still hidden (> 75m): approach Iris at (-48, -280)
const iris = npcSys.getNpc('pack_iris');
assert.ok(iris);
playerPos.set(iris.x + 85.0, 2.0, iris.z); // 85m away: < 95m (loads), > 75m (hidden!)
npcSys.update(1 / 60, 2.0, playerPos, camera, 'overworld', false, true);
await new Promise((r) => setTimeout(r, 15));
npcSys.update(1 / 60, 2.02, playerPos, camera, 'overworld', false, true);
assert.equal(iris.loaded, true, 'Iris should lazy-load at 85m (< 95m)');
assert.equal(iris.visible, false, 'Iris must remain hidden at 85m (> 75m)');
assert.equal(iris.root.visible, false);

// 3.4 Enter 42-75m band (55m away): visible + 15Hz animation throttle!
playerPos.set(iris.x + 55.0, 2.0, iris.z);
const stepsBeforeThrottle = iris.animSteps;
for (let f = 0; f < 60; f++) {
  npcSys.update(1 / 60, 3.0 + f / 60, playerPos, camera, 'overworld', false, true);
}
const throttleSteps = iris.animSteps - stepsBeforeThrottle;
assert.equal(iris.visible, true, 'Iris must be visible at 55m (<= 75m)');
assert.ok(
  throttleSteps >= 13 && throttleSteps <= 16,
  `Expected ~15Hz throttled animation steps in 1.0s at 55m, got ${throttleSteps}`
);

// 3.5 Enter <= 42m band (20m away): full 60Hz animation!
playerPos.set(iris.x + 20.0, 2.0, iris.z);
const stepsBeforeFull = iris.animSteps;
for (let f = 0; f < 30; f++) {
  npcSys.update(1 / 60, 4.0 + f / 60, playerPos, camera, 'overworld', false, true);
}
assert.equal(iris.animSteps - stepsBeforeFull, 30, 'Expected full-rate animation at 20m (<= 42m)');

// 3.6 Leave > 75m (80m away): hides cleanly!
playerPos.set(iris.x + 80.0, 2.0, iris.z);
npcSys.update(1 / 60, 5.0, playerPos, camera, 'overworld', false, true);
assert.equal(iris.visible, false, 'Iris must hide cleanly at 80m (> 75m)');
assert.equal(npcSys.group.visible, false, 'Root group hides when 0 NPCs visible');
console.log(`PASS 3: Zero-download gate, 85m lazy-load, 55m 15Hz throttle (${throttleSteps} steps/s), 20m full-rate & 80m hide verified`);

/* ============================================================================
 * 4. AUTO-NORMALIZE SAFETY NET & VISUAL POLISH
 * ==========================================================================*/
console.log('--- 4. Auto-Normalize Safety Net & Visual Polish ---');

const normalizeTargets = [
  ['varka_commander', 1.88],
  ['elowen_elf', 1.72],
  ['rowan_craftsman', 1.84],
  ['dolly_innkeeper', 1.66],
  ['rumi_idol', 1.70],
  ['baelz_festival', 1.62],
  ['ashley_inspector', 1.72],
];

for (const [id] of normalizeTargets) {
  await npcSys.ensureLoaded(id);
}

for (const [id, expectedH] of normalizeTargets) {
  const entry = npcSys.getNpc(id);
  assert.equal(entry.loaded, true, `${id} should be loaded`);
  entry.root.position.set(0, 0, 0);
  entry.root.rotation.set(0, 0, 0);
  entry.animWrap.position.set(0, 0, 0);
  entry.animWrap.rotation.set(0, 0, 0);
  entry.animWrap.scale.set(1, 1, 1);
  entry.root.updateMatrixWorld(true);

  const box = new THREE.Box3().setFromObject(entry.normWrap, true);
  const h = box.max.y - box.min.y;
  const cx = (box.min.x + box.max.x) * 0.5;
  const cz = (box.min.z + box.max.z) * 0.5;

  assert.ok(Math.abs(h - expectedH) < 0.03, `${id} normalized height ${h.toFixed(3)} != ${expectedH}`);
  assert.ok(Math.abs(box.min.y) < 0.03, `${id} minY should snap to 0, got ${box.min.y.toFixed(4)}`);
  assert.ok(Math.abs(cx) < 0.03, `${id} centerX should snap to 0, got ${cx.toFixed(4)}`);
  assert.ok(Math.abs(cz) < 0.03, `${id} centerZ should snap to 0, got ${cz.toFixed(4)}`);

  // Restore world position & check visual polish flags
  entry.root.position.set(entry.x, entry.y, entry.z);
  entry.root.rotation.y = entry.currentYaw;
  assert.ok(entry.shadowDisc && entry.shadowDisc.isMesh, `${id} missing contact shadow disc`);
  entry.normWrap.traverse((o) => {
    if (!o.isMesh && !o.isSkinnedMesh) return;
    assert.equal(o.castShadow, false, `${id} castShadow must be false`);
    assert.equal(o.receiveShadow, true, `${id} receiveShadow must be true`);
    if (o.isSkinnedMesh) {
      assert.equal(o.frustumCulled, false, `${id} SkinnedMesh frustumCulled must be false`);
    }
    const mats = Array.isArray(o.material) ? o.material : [o.material];
    for (const m of mats) {
      if (m && m.map) {
        assert.equal(m.map.anisotropy, 8, `${id} texture anisotropy must clamp to min(8, 16) = 8`);
      }
    }
  });
}
console.log('PASS 4: Auto-normalize verified (0.02m Varka -> 1.88m, 168m Odin -> 1.72m, 54u Rowan -> 1.84m, -5.61m Dolly -> X=0, Rumi Y -> 0..1.70m)');

/* ============================================================================
 * 5. UNIVERSAL RIG RELAXER & SMOOTH ALIVE ANIMATOR (UE, BIPED, BLENDER)
 * ==========================================================================*/
console.log('--- 5. Universal Rig Relaxer & Smooth Alive Animator ---');

const riggedTestIds = ['ashley_inspector', 'varka_commander', 'baelz_festival', 'dolly_innkeeper'];
for (const id of riggedTestIds) {
  const entry = npcSys.getNpc(id);
  const handle = rigHandles.get(id);
  assert.ok(entry.rig, `${id} must detect rig`);
  assert.ok(entry.rig.upperArmL && entry.rig.upperArmR, `${id} must bind both upper arms`);
  assert.ok(entry.rig.lowerArmL && entry.rig.lowerArmR, `${id} must bind both lower arms`);
  assert.ok(entry.rig.head && entry.rig.neck, `${id} must bind head & neck`);
  assert.ok(entry.rig.spines.length >= 2, `${id} must bind >= 2 spine bones`);
  assert.equal(entry.rig.relaxedArms, true, `${id} must relax T-pose arms`);

  // Verify no distractor bone hijacked primary slots
  assert.equal(entry.rig.upperArmR.bone, handle.bones.upR, `${id} upperArmR matched wrong bone: ${entry.rig.upperArmR.bone.name}`);
  assert.equal(entry.rig.head.bone, handle.bones.head, `${id} head matched wrong bone: ${entry.rig.head.bone.name}`);

  // Verify world-space arm angle dropped from 90 deg T-pose to natural ~15 deg A-angle!
  const angL = measureArmAngleFromDownDeg(handle.bones.upL, handle.bones.loL, entry.root);
  const angR = measureArmAngleFromDownDeg(handle.bones.upR, handle.bones.loR, entry.root);
  assert.ok(angL >= 10 && angL <= 21, `${id} left arm angle ${angL.toFixed(1)} deg outside natural 10-21 deg range`);
  assert.ok(angR >= 10 && angR <= 21, `${id} right arm angle ${angR.toFixed(1)} deg outside natural 10-21 deg range`);
}

// Verify head look-at (< 8m in front-left) + friendly wave on interactWith across 30/60/120 FPS!
const ashley = npcSys.getNpc('ashley_inspector');
ashley.currentYaw = 0; // facing +Z, left is +X
// Stand 3m in front-left of Ashley
playerPos.set(ashley.x + 2.2, ashley.y, ashley.z + 2.8);
for (const fps of [30, 60, 120]) {
  const dt = 1 / fps;
  for (let s = 0; s < Math.round(fps * 0.4); s++) {
    npcSys.update(dt, 10 + s * dt, playerPos, camera, 'overworld', false, true);
  }
}
assert.ok(ashley.headYaw > 0.15 && ashley.headYaw < 0.72, `Ashley headYaw should track front-left player, got ${ashley.headYaw.toFixed(3)}`);
assertFiniteTree(ashley.root, 'ashley look-at');

// Trigger friendly greeting wave via interactWith and verify graceful upper-arm lift + forearm wave!
const baseArmRQuat = ashley.rig.upperArmR.baseQuat.clone();
const baseForeRQuat = ashley.rig.lowerArmR.baseQuat.clone();
const dlg0 = npcSys.interactWith(ashley);
assert.equal(dlg0.id, 'ashley_inspector');
assert.equal(dlg0.index, 0);
assert.equal(dlg0.total, 3);
for (let s = 0; s < 35; s++) {
  npcSys.update(1 / 60, 15 + s / 60, playerPos, camera, 'overworld', false, true);
}
assert.ok(ashley.waveW > 0.65, `Ashley waveW should rise on interactWith, got ${ashley.waveW.toFixed(3)}`);
const waveAngleChange = ashley.rig.upperArmR.bone.quaternion.angleTo(baseArmRQuat);
const forearmWaveChange = ashley.rig.lowerArmR.bone.quaternion.angleTo(baseForeRQuat);
assert.ok(
  waveAngleChange > 0.30 && waveAngleChange < 0.85,
  `Ashley right upper arm should lift gracefully (0.30-0.85 rad, never stiff horizontal), got ${waveAngleChange.toFixed(3)}`
);
assert.ok(
  forearmWaveChange > 0.65,
  `Ashley right forearm should flex into greeting wave (> 0.65 rad), got ${forearmWaveChange.toFixed(3)}`
);

// Verify Baelz wide kimono sleeve stays graceful (< 60 deg from down) even at peak greeting wave!
const baelz = npcSys.getNpc('baelz_festival');
const baelzHandle = rigHandles.get('baelz_festival');
npcSys.interactWith(baelz);
playerPos.set(baelz.x + 1.5, baelz.y, baelz.z + 1.8);
for (let s = 0; s < 35; s++) {
  npcSys.update(1 / 60, 17 + s / 60, playerPos, camera, 'overworld', false, true);
}
const baelzWaveArmDeg = measureArmAngleFromDownDeg(baelzHandle.bones.upR, baelzHandle.bones.loR, baelz.root);
assert.ok(
  baelzWaveArmDeg > 25 && baelzWaveArmDeg < 60,
  `Baelz right upper arm during wave must stay graceful (25-60 deg from down), got ${baelzWaveArmDeg.toFixed(1)} deg`
);

// Walk behind Ashley: headYaw should smoothly relax back toward 0 (no 180 deg neck twist!)
playerPos.set(ashley.x, ashley.y, ashley.z - 3.5);
for (let s = 0; s < 120; s++) {
  npcSys.update(1 / 60, 20 + s / 60, playerPos, camera, 'overworld', false, true);
}
assert.ok(Math.abs(ashley.headYaw) < 0.08, `Ashley headYaw must relax when player is behind, got ${ashley.headYaw.toFixed(3)}`);
assertFiniteTree(ashley.root, 'ashley post-wave');

// Verify unrigged keepFacing: true on Rowan + upbeat idol sway on Rumi
const rowan = npcSys.getNpc('rowan_craftsman');
playerPos.set(rowan.x - 2.0, rowan.y, rowan.z - 2.0);
for (let s = 0; s < 30; s++) {
  npcSys.update(1 / 60, 25 + s / 60, playerPos, camera, 'overworld', false, true);
}
assert.equal(rowan.root.rotation.y, rowan.rotY, 'Master Forger Rowan must keepFacing his anvil');

const rumi = npcSys.getNpc('rumi_idol');
playerPos.set(rumi.x + 2.5, rumi.y, rumi.z + 2.0);
let maxIdolBounce = 0;
for (let s = 0; s < 45; s++) {
  npcSys.update(1 / 60, 30 + s / 60, playerPos, camera, 'overworld', false, true);
  if (rumi.animWrap.position.y > maxIdolBounce) maxIdolBounce = rumi.animWrap.position.y;
}
assert.ok(maxIdolBounce > 0.01, `Rumi idol idleStyle should have rhythmic bounce, got ${maxIdolBounce}`);
assert.notEqual(rumi.root.rotation.y, rumi.rotY, 'Rumi should gently turn toward nearby player');
console.log('PASS 5: Universal Rig Relaxer (UE/Biped/Blender ~15 deg A-angle), head look-at, wave, Rowan keepFacing & Rumi idol style verified');

/* ============================================================================
 * 6. STRICT ZONE GATING ACROSS ALL 9 ZONES + TRAINING ARENA & OUTER REALMS
 * ==========================================================================*/
console.log('--- 6. Zone Gating Across Overworld, Training Arena, Realms & Boss Arena ---');

// Wait for any proximity loads started synchronously during Section 5 to settle
await new Promise((r) => setTimeout(r, 20));

// Training Arena (zone: 'training', inSubZone: true)
const galen = npcSys.getNpc('pack_galen');
playerPos.set(galen.x + 2.0, 120.0, galen.z + 2.0);
npcSys.update(1 / 60, 40.0, playerPos, camera, 'training', true, true);
await new Promise((r) => setTimeout(r, 15));
npcSys.update(1 / 60, 40.02, playerPos, camera, 'training', true, true);
assert.equal(galen.loaded, true);
assert.equal(galen.visible, true, 'Arena Steward Galen must be visible in training zone even with inSubZone=true');
assert.equal(galen.y, 120.0, 'Galen must ground to y=120.0 in Training Arena');
assert.equal(ashley.visible, false, 'Overworld NPCs must hide in training zone');
assert.equal(npcSys.getStats().visibleCount, 1);

// Forest Realm (zone: 'forest', inSubZone: true)
const elowen = npcSys.getNpc('elowen_elf');
playerPos.set(elowen.x + 1.5, 14.5, elowen.z + 1.5);
npcSys.update(1 / 60, 41.0, playerPos, camera, 'forest', true, true);
await new Promise((r) => setTimeout(r, 15));
npcSys.update(1 / 60, 41.02, playerPos, camera, 'forest', true, true);
assert.equal(elowen.visible, true, 'Sylvan Ranger Elowen must be visible in forest zone');
assert.equal(elowen.y, 14.5, 'Elowen must ground to forest floorY=14.5');
assert.equal(galen.visible, false, 'Training NPC must hide in forest zone');

// Verify remaining outer dry realms ground & gate cleanly
const otherRealmChecks = [
  ['meadow', 'pack_clara', 8.25],
  ['snow', 'pack_soren', 22.0],
  ['egypt', 'pack_tariq', 6.0],
  ['rice', 'pack_minh', 11.5],
  ['celestia', 'pack_lyria', 88.0],
];
for (const [zone, id, expectedY] of otherRealmChecks) {
  const entry = npcSys.getNpc(id);
  playerPos.set(entry.x + 2.0, expectedY, entry.z + 2.0);
  npcSys.update(1 / 60, 41.5, playerPos, camera, zone, true, true);
  await new Promise((r) => setTimeout(r, 15));
  npcSys.update(1 / 60, 41.52, playerPos, camera, zone, true, true);
  assert.equal(entry.loaded, true, `${id} should load in ${zone}`);
  assert.equal(entry.visible, true, `${id} should be visible in ${zone}`);
  assert.equal(entry.y, expectedY, `${id} must ground to ${expectedY} in ${zone}`);
  assert.equal(npcSys.getStats().visibleCount, 1, `Only ${zone} NPC should be visible in ${zone}`);
}

// Boss Arena (zone: 'boss', inSubZone: true): ALL 30 NPCs hidden!
npcSys.update(1 / 60, 42.0, playerPos, camera, 'boss', true, true);
assert.equal(npcSys.getStats().visibleCount, 0, 'All 30 NPCs must hide in boss zone');
assert.equal(npcSys.group.visible, false);

// Overworld with inSubZone=true safety guard: overworld NPCs hidden
playerPos.set(ashley.x, ashley.y, ashley.z);
npcSys.update(1 / 60, 43.0, playerPos, camera, 'overworld', true, true);
assert.equal(ashley.visible, false, 'Overworld NPCs must hide if inSubZone=true');
console.log('PASS 6: Strict zone gating verified across overworld, training, forest, boss & inSubZone');

/* ============================================================================
 * 7. CYBERPUNK DISTRICT DYNAMIC GROUNDING (cyberOffset)
 * ==========================================================================*/
console.log('--- 7. Cyberpunk District Dynamic Grounding ---');

const nova = npcSys.getNpc('nova_netrunner');
const jax = npcSys.getNpc('pack_jax');
const kora = npcSys.getNpc('pack_kora');

// Before cyberCity is ready: MUST NOT read cyberCity.spawn or snap prematurely!
playerPos.set(-1554.5, 2.0, -166.0);
npcSys.update(1 / 60, 50.0, playerPos, camera, 'overworld', false, true);
await new Promise((r) => setTimeout(r, 15));
assert.equal(cyberSpawnReads, 0, 'Must NEVER access cyberCity.spawn before cyberCity is ready');
assert.equal(nova.cyberSnapped, false);
assert.equal(nova.visible, false);

// Now mark cyberCity ready -> all 3 Cyberpunk NPCs snap to spawn + cyberOffset + collide + floorAt!
cyberReadyFlag = true;
playerPos.set(-1550.0, 4.25, -180.0);
npcSys.update(1 / 60, 51.0, playerPos, camera, 'overworld', false, true);
await new Promise((r) => setTimeout(r, 20));
npcSys.update(1 / 60, 51.02, playerPos, camera, 'overworld', false, true);

assert.equal(nova.cyberSnapped, true);
assert.equal(jax.cyberSnapped, true);
assert.equal(kora.cyberSnapped, true);
// Nova raw target = (-1550 + 3.5, -180 + 4.0) = (-1546.5, -176.0), pushed +0.55 by mock collide!
assert.ok(Math.abs(nova.x - (-1546.5 + 0.55)) < 1e-4, `Nova collide snap expected -1545.95, got ${nova.x}`);
assert.ok(Math.abs(nova.z - -176.0) < 1e-4, `Nova z expected -176.0, got ${nova.z}`);
assert.ok(Math.abs(nova.y - mockCyberCity.floorAt(nova.x, nova.z)) < 1e-4, `Nova y must match cyberCity.floorAt`);
assert.equal(nova.visible, true);
assert.ok(Math.abs(jax.x - -1556.0) < 1e-4 && Math.abs(jax.z - -172.5) < 1e-4);
assert.ok(Math.abs(kora.x - -1541.5) < 1e-4 && Math.abs(kora.z - -186.5) < 1e-4);
console.log('PASS 7: Cyberpunk District dynamic snapping, wall-collision clearance & floorAt verified');

/* ============================================================================
 * 8. INTERACTION, DIALOGUE CYCLING, ZERO-GC NAMEPLATES, FAILED LOADS & DISPOSE
 * ==========================================================================*/
console.log('--- 8. Interaction, Pooled Nameplates, Stats, Failure Resilience & Dispose ---');

// Stand 2.0m from Nova in overworld
playerPos.set(nova.x + 2.0, nova.y, nova.z);
npcSys.update(1 / 60, 52.0, playerPos, camera, 'overworld', false, true);

const near = npcSys.getNearestInteractable(playerPos, 'overworld', 3.8);
assert.ok(near, 'Expected nearest interactable for Nova at 2.0m');
assert.equal(near.npc, nova);
assert.ok(Math.abs(near.dist - 2.0) < 1e-3);
assert.equal(near.prompt, '[E] Talk to Netrunner Nova \u00b7 Neon Sector Holo-Broker');
assert.equal(VN_DIACRITICS_RE.test(near.prompt), false);

// Wrong zone returns null
assert.equal(npcSys.getNearestInteractable(playerPos, 'forest', 3.8), null);
// Beyond maxDist returns null
assert.equal(npcSys.getNearestInteractable(playerPos, 'overworld', 1.5), null);

// Dialogue cycles cleanly 0 -> 1 -> 2 -> 0
const d0 = npcSys.interactWith(nova);
const d1 = npcSys.interactWith(nova);
const d2 = npcSys.interactWith(nova);
const d3 = npcSys.interactWith('nova_netrunner');
assert.deepEqual([d0.index, d1.index, d2.index, d3.index], [0, 1, 2, 0]);
assert.equal(d0.line, d3.line);
assert.notEqual(d0.line, d1.line);
assert.notEqual(d1.line, d2.line);

// Pooled zero-GC nameplates (same array reference AND same slot object references across calls!)
const npA = npcSys.getNameplateTargets(playerPos, 'overworld', 25);
assert.ok(npA.length >= 2, `Expected >= 2 nearby Cyberpunk nameplates within 25m, got ${npA.length}`);
assert.equal(npA[0].npc, nova, 'Closest NPC must be sorted first in nameplates');
assert.ok(Math.abs(npA[0].worldY - (nova.y + nova.targetHeight + 0.24)) < 1e-4);
const firstSlotRef = npA[0];
const npB = npcSys.getNameplateTargets(playerPos, 'overworld', 25);
assert.strictEqual(npA, npB, 'getNameplateTargets must reuse the exact same array (zero GC)');
assert.strictEqual(npB[0], firstSlotRef, 'getNameplateTargets must reuse pooled slot objects (zero GC)');

// Simulate failed GLB load (pack_garrick -> npc_20.glb) and verify clean telemetry
await npcSys.ensureLoaded('pack_garrick');
const stats = npcSys.getStats();
assert.equal(stats.total, 30);
assert.ok(stats.loadedCount >= 10, `Expected >= 10 loaded NPCs, got ${stats.loadedCount}`);
assert.equal(stats.failedCount, 1, `Expected 1 failedCount (pack_garrick), got ${stats.failedCount}`);
assert.equal(stats.byZone.overworld.total, 21);
assert.equal(stats.byZone.training.total, 1);
assert.equal(stats.byZone.forest.total, 2);

assertFiniteTree(npcSys.group, 'full scene before dispose');

// Clean dispose()
npcSys.dispose();
assert.equal(npcSys.group.parent, null, 'dispose() must detach group from scene');
assert.equal(npcSys.group.visible, false);
npcSys.update(1 / 60, 60.0, playerPos, camera, 'overworld', false, true); // safe no-op after dispose
assert.equal(npcSys.getNearestInteractable(playerPos, 'overworld', 3.8), null);
assert.equal(npcSys.getNameplateTargets(playerPos, 'overworld', 25).length, 0);

console.log('PASS 8: Interaction cycling, pooled zero-GC nameplates, failed-load telemetry & dispose() verified');

/* ============================================================================
 * 9. LIVE 30-GLB INTEGRATION AUDIT (WHEN models/npcs/*.glb ARE PRESENT ON DISK)
 * ==========================================================================*/
console.log('--- 9. Live 30-GLB Real Asset Integration Audit ---');

const fsAccess = (await import('node:fs/promises')).access;
let hasAllRealGlbs = true;
for (const def of WORLD_GLB_NPC_ROSTER) {
  try {
    await fsAccess(new URL('../' + def.url.replace(/^\.\//, ''), import.meta.url));
  } catch {
    hasAllRealGlbs = false;
    break;
  }
}

if (hasAllRealGlbs) {
  const realHooks = registerHooks({
    resolve(specifier, ctx, next) {
      return specifier === 'three' ? { url: threeUrl.href, shortCircuit: true } : next(specifier, ctx);
    },
  });
  const { GLTFLoader: RealGLTFLoader } = await import(
    '../src/vendor/three/examples/jsm/loaders/GLTFLoader.js'
  );
  realHooks.deregister();

  const prevSelf = globalThis.self;
  const prevCreateBitmap = globalThis.createImageBitmap;
  globalThis.self = globalThis;
  globalThis.createImageBitmap = async () => ({ width: 32, height: 32, close() {} });

  class NodeRealFileGLTFLoader {
    constructor() {
      this._loader = new RealGLTFLoader();
    }
    async loadAsync(url) {
      const buf = await readFile(new URL('../' + url.replace(/^\.\//, ''), import.meta.url));
      const ab = buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength);
      return await new Promise((res, rej) => this._loader.parse(ab, '', res, rej));
    }
  }

  const realScene = new THREE.Scene();
  const realSys = createWorldGlbNpcs({
    THREE,
    scene: realScene,
    GLTFLoader: NodeRealFileGLTFLoader,
    renderer: mockRenderer,
    groundY: () => 2.0,
    getFloorY: floorLookup,
  });

  try {
    let realRigged = 0;
    for (const def of WORLD_GLB_NPC_ROSTER) {
      const entry = await realSys.ensureLoaded(def.id);
      assert.ok(entry && entry.loaded, `Failed to load real GLB ${def.id} (${def.url})`);
      entry.root.position.set(0, 0, 0);
      entry.root.rotation.set(0, 0, 0);
      entry.root.updateMatrixWorld(true);

      const box = new THREE.Box3().setFromObject(entry.normWrap, true);
      const h = box.max.y - box.min.y;
      assert.ok(Math.abs(h - def.targetHeight) < 0.05, `Real GLB ${def.id} height ${h.toFixed(3)} != ${def.targetHeight}`);
      assert.ok(Math.abs(box.min.y) < 0.04, `Real GLB ${def.id} minY=${box.min.y.toFixed(3)}`);

      if (entry.rig) {
        realRigged++;
        assert.ok(entry.rig.head && entry.rig.neck && entry.rig.spines.length >= 2, `Real GLB ${def.id} missing spine/head`);
        assert.ok(entry.rig.upperArmL && entry.rig.upperArmR, `Real GLB ${def.id} missing upper arms`);
        assert.ok(entry.rig.lowerArmL && entry.rig.lowerArmR, `Real GLB ${def.id} missing lower arms`);
        const angL = measureArmAngleFromDownDeg(entry.rig.upperArmL.bone, entry.rig.lowerArmL.bone, entry.root);
        const angR = measureArmAngleFromDownDeg(entry.rig.upperArmR.bone, entry.rig.lowerArmR.bone, entry.root);
        assert.ok(angL >= 10 && angL <= 20, `Real GLB ${def.id} left arm ${angL.toFixed(1)} deg out of 10-20 deg`);
        assert.ok(angR >= 10 && angR <= 20, `Real GLB ${def.id} right arm ${angR.toFixed(1)} deg out of 10-20 deg`);
      }

      // Restore world placement & step animation cleanly (0 NaN check)
      entry.root.position.set(entry.x, entry.y, entry.z);
      realSys.interactWith(entry);
      const nearP = new THREE.Vector3(entry.x + 1.5, entry.y, entry.z + 1.5);
      realSys.update(1 / 60, 1.0, nearP, camera, entry.zone, entry.zone !== 'overworld', true);
      assertFiniteTree(entry.root, `real GLB ${def.id}`);
    }
    assert.equal(realRigged, 7, `Expected 7 rigged hero GLBs, got ${realRigged}`);
    console.log(`PASS 9: All 30/30 real optimized GLBs parsed, normalized, relaxed (${realRigged}/7 rigs at ~15 deg) & animated with 0 NaN`);
  } finally {
    realSys.dispose();
    if (prevSelf === undefined) delete globalThis.self;
    else globalThis.self = prevSelf;
    if (prevCreateBitmap === undefined) delete globalThis.createImageBitmap;
    else globalThis.createImageBitmap = prevCreateBitmap;
  }
} else {
  console.log('SKIP 9: Some models/npcs/*.glb not yet present on disk (mock suite passed 100%)');
}

console.log('ALL WORLD GLB NPC TESTS PASSED!');
