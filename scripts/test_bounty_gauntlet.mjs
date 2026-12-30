// node scripts/test_bounty_gauntlet.mjs
// Full headless verification suite for Track 3:
//  - models/monsters/crimson_witch.glb & models/monsters/abyssal_minotaur.glb
//  - src/world/shadow_gauntlet.js
//  - src/world/bounty_contracts.js

import assert from 'node:assert/strict';
import { readFile, stat } from 'node:fs/promises';
import { registerHooks } from 'node:module';

const threeUrl = new URL('../src/vendor/three/build/three.module.min.js', import.meta.url);
const hooks = registerHooks({
  resolve(specifier, ctx, next) {
    return specifier === 'three' ? { url: threeUrl.href, shortCircuit: true } : next(specifier, ctx);
  },
});

const THREE = await import(threeUrl);
const { GLTFLoader } = await import('../src/vendor/three/examples/jsm/loaders/GLTFLoader.js');
const { expandedGroundY } = await import('../src/world/world_map.js');
const { createShadowGauntlet, ARENA_POS, PORTAL_POS } = await import('../src/world/shadow_gauntlet.js');
const { createBountyContracts, BOUNTY_CONTRACT_POOL } = await import('../src/world/bounty_contracts.js');
hooks.deregister();

// ---------------------------------------------------------------------------
// 1. Source Hygiene: Strictly 0 raw pow( and 0 Math.pow( across runtime JS
// ---------------------------------------------------------------------------
for (const rel of ['../src/world/shadow_gauntlet.js', '../src/world/bounty_contracts.js']) {
  const src = await readFile(new URL(rel, import.meta.url), 'utf8');
  assert.equal(/\bpow\s*\(/.test(src), false, `${rel} must contain 0 raw pow( calls`);
  assert.equal(/\bMath\.pow\s*\(/.test(src), false, `${rel} must contain 0 Math.pow( calls`);
}
console.log('PASS hygiene: 0 pow( and 0 Math.pow( across shadow_gauntlet.js & bounty_contracts.js');

// ---------------------------------------------------------------------------
// 2. Optimized GLB Structural & Material Verification
// ---------------------------------------------------------------------------
function parseGlbStruct(buf) {
  assert.equal(buf.subarray(0, 4).toString('utf8'), 'glTF', 'missing glTF magic header');
  const jsonLen = buf.readUInt32LE(12);
  const gltf = JSON.parse(buf.subarray(20, 20 + jsonLen).toString('utf8'));
  const binHdr = 20 + jsonLen;
  const binLen = buf.readUInt32LE(binHdr);
  const bin = buf.subarray(binHdr + 8, binHdr + 8 + binLen);
  return { gltf, bin };
}

function readFloatAccessor(gltf, bin, accIdx) {
  const acc = gltf.accessors[accIdx];
  const bv = gltf.bufferViews[acc.bufferView];
  const comps = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4, MAT4: 16 }[acc.type];
  const csz = { 5120: 1, 5121: 1, 5122: 2, 5123: 2, 5125: 4, 5126: 4 }[acc.componentType];
  const stride = bv.byteStride || comps * csz;
  const base = (bv.byteOffset || 0) + (acc.byteOffset || 0);
  const out = new Float64Array(acc.count * comps);
  for (let i = 0; i < acc.count; i++) {
    for (let c = 0; c < comps; c++) {
      const off = base + i * stride + c * csz;
      let v = 0;
      if (acc.componentType === 5126) v = bin.readFloatLE(off);
      else if (acc.componentType === 5125) v = bin.readUInt32LE(off);
      else if (acc.componentType === 5123) v = bin.readUInt16LE(off);
      else if (acc.componentType === 5121) v = bin.readUInt8(off);
      else if (acc.componentType === 5122) v = bin.readInt16LE(off);
      else v = bin.readInt8(off);
      out[i * comps + c] = v;
    }
  }
  return out;
}

function verifyGlbAsset(buf, label, { maxMB, minH, maxH, expectedBones, forbidBlackBase }) {
  const mb = buf.length / 1e6;
  assert.ok(mb < maxMB, `${label} size ${mb.toFixed(3)} MB >= ${maxMB} MB limit`);
  const { gltf, bin } = parseGlbStruct(buf);

  // Zero NaN across all accessors
  for (let i = 0; i < gltf.accessors.length; i++) {
    const arr = readFloatAccessor(gltf, bin, i);
    for (let k = 0; k < arr.length; k++) {
      assert.ok(Number.isFinite(arr[k]), `${label}: NaN/Inf in accessor ${i}[${k}]`);
    }
  }

  // Skin & bones check
  assert.ok(Array.isArray(gltf.skins) && gltf.skins.length >= 1, `${label}: missing skin`);
  const jointNames = gltf.skins[0].joints.map((ni) => gltf.nodes[ni].name);
  for (const bn of expectedBones) {
    assert.ok(jointNames.includes(bn), `${label}: missing required bone "${bn}"`);
  }

  // Material checks (zero black baseColorFactor=[0,0,0,1] trap!)
  if (forbidBlackBase) {
    for (const m of gltf.materials || []) {
      const bcf = m.pbrMetallicRoughness?.baseColorFactor;
      if (Array.isArray(bcf)) {
        assert.equal(bcf[0] === 0 && bcf[1] === 0 && bcf[2] === 0, false, `${label}: material ${m.name} has black baseColorFactor`);
      }
      assert.equal(m.emissiveTexture, undefined, `${label}: material ${m.name} still has emissiveTexture`);
      assert.ok(m.pbrMetallicRoughness?.baseColorTexture, `${label}: material ${m.name} missing baseColorTexture`);
    }
    for (const mesh of gltf.meshes || []) {
      assert.equal(mesh.name.includes('Outline'), false, `${label}: Outline mesh ${mesh.name} was not dropped`);
    }
  }

  // Height & grounding check
  let minY = Infinity, maxY = -Infinity, totalTris = 0;
  for (const mesh of gltf.meshes) {
    for (const prim of mesh.primitives) {
      assert.ok(prim.attributes.JOINTS_0 !== undefined && prim.attributes.WEIGHTS_0 !== undefined, `${label}/${mesh.name}: missing skinning attributes`);
      const pos = readFloatAccessor(gltf, bin, prim.attributes.POSITION);
      for (let i = 1; i < pos.length; i += 3) {
        if (pos[i] < minY) minY = pos[i];
        if (pos[i] > maxY) maxY = pos[i];
      }
      totalTris += gltf.accessors[prim.indices].count / 3;
    }
  }
  const h = maxY - minY;
  assert.ok(minY >= -0.08 && minY <= 0.08, `${label}: minY=${minY.toFixed(4)} not grounded near 0`);
  assert.ok(h >= minH && h <= maxH, `${label}: height ${h.toFixed(3)}m outside [${minH}, ${maxH}]`);

  console.log(`PASS GLB ${label}: ${mb.toFixed(3)} MB, ${totalTris} tris, ${jointNames.length} bones, H=${h.toFixed(2)}m (minY=${minY.toFixed(3)}), 0 NaN`);
}

const witchUrl = new URL('../models/monsters/crimson_witch.glb', import.meta.url);
const minoUrl = new URL('../models/monsters/abyssal_minotaur.glb', import.meta.url);
await stat(witchUrl);
await stat(minoUrl);

verifyGlbAsset(await readFile(witchUrl), 'crimson_witch.glb', {
  maxMB: 5.0,
  minH: 2.05,
  maxH: 2.25,
  expectedBones: ['root', 'hips', 'spine', 'chest', 'neck', 'head', 'hat', 'handR', 'coat_L', 'coat_R'],
  forbidBlackBase: true,
});

verifyGlbAsset(await readFile(minoUrl), 'abyssal_minotaur.glb', {
  maxMB: 5.0,
  minH: 3.35,
  maxH: 3.55,
  expectedBones: [
    'hips', 'spine', 'chest', 'neck', 'head',
    'upperArmL', 'lowerArmL', 'handL', 'upperArmR', 'lowerArmR', 'handR',
    'thighL', 'shinL', 'footL', 'thighR', 'shinR', 'footR',
  ],
  forbidBlackBase: true,
});

// ---------------------------------------------------------------------------
// 3. Headless GLTFLoader reading real optimized GLBs from disk
// ---------------------------------------------------------------------------
class HeadlessGlbLoader extends GLTFLoader {
  async loadAsync(relPath) {
    const clean = String(relPath).replace(/^\.?\//, '');
    const srcUrl = new URL(`../${clean}`, import.meta.url);
    const bytes = Buffer.from(await readFile(srcUrl));
    const jsonLen = bytes.readUInt32LE(12);
    const end = 20 + jsonLen;
    const json = JSON.parse(bytes.subarray(20, end).toString('utf8'));
    for (const mat of json.materials ?? []) {
      for (const obj of [mat, mat.pbrMetallicRoughness]) {
        for (const k of Object.keys(obj ?? {})) {
          if (k.endsWith('Texture')) delete obj[k];
        }
      }
    }
    const header = Buffer.from(JSON.stringify(json), 'utf8');
    bytes.fill(32, 20, end);
    header.copy(bytes, 20);
    return this.parseAsync(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.length), '');
  }
  load(url, onLoad, _onProgress, onError) {
    this.loadAsync(url).then(onLoad, onError);
  }
}

// ---------------------------------------------------------------------------
// 4. Shadow Gauntlet End-to-End Simulation
// ---------------------------------------------------------------------------
const scene = new THREE.Scene();
const P = {
  pos: new THREE.Vector3(0, expandedGroundY(0, 0), 0),
  face: 0,
  faceT: 0,
  vy: 0,
  grounded: true,
  hp: 300,
  maxHp: 300,
};

const rewards = [];
const toasts = [];
let playerHitCount = 0;
let burstCount = 0;
let shakeCount = 0;

const gauntlet = createShadowGauntlet({
  THREE,
  scene,
  GLTFLoader: HeadlessGlbLoader,
  groundY: expandedGroundY,
  P,
  burst: () => { burstCount++; },
  addShake: () => { shakeCount++; },
  onToast: (msg) => { toasts.push(msg); },
  onReward: (rw) => { rewards.push(rw); },
  onPlayerHit: () => { playerHitCount++; },
});

await gauntlet.ready;

// Verify locked coordinates & 0 DC when inactive!
assert.deepEqual(ARENA_POS, { x: 6400, y: 120, z: -2400 });
assert.equal(PORTAL_POS.x, -54);
assert.equal(PORTAL_POS.z, 42);
assert.equal(gauntlet.isActive(), false, 'must start inactive');
assert.equal(gauntlet.getStats().arenaVisible, false, 'arena must start hidden');
assert.equal(gauntlet.getStats().arenaDrawCalls, 0, 'arena must emit 0 draw calls when inactive');
assert.equal(gauntlet.isNearPortal(new THREE.Vector3(0, 0, 0)), false, 'origin must not be near portal');
assert.equal(gauntlet.isNearPortal(new THREE.Vector3(-54, 0, 44.5)), true, 'player near (-54, 42) must detect portal');

function assertSceneFinite(tag) {
  scene.updateMatrixWorld(true);
  scene.traverse((o) => {
    for (let i = 0; i < 16; i++) {
      assert.ok(Number.isFinite(o.matrixWorld.elements[i]), `NaN/Inf in ${o.name || o.type} during ${tag}`);
    }
  });
}

let simT = 0;
function stepGauntlet(steps = 1, dt = 1 / 30) {
  for (let i = 0; i < steps; i++) {
    simT += dt;
    gauntlet.update(dt, simT, P.pos, 0.2);
  }
  assertSceneFinite(`t=${simT.toFixed(2)}`);
}

// Enter Gauntlet -> Wave 1 Crimson Witch!
P.pos.set(-54, expandedGroundY(-54, 42), 45);
assert.equal(gauntlet.enterGauntlet(P.pos), true, 'enterGauntlet must return true');
assert.equal(gauntlet.isActive(), true, 'gauntlet must be active');
assert.equal(gauntlet.getStats().arenaVisible, true, 'arena must be visible when active');
assert.equal(P.pos.y, 120, 'player must teleport onto arena floor y=120');

let st = gauntlet.getState();
assert.equal(st.wave, 1, 'initial wave must be 1');
assert.ok(st.boss && st.boss.id === 'crimson_witch', 'wave 1 must spawn crimson_witch');
assert.equal(st.boss.usingGlb, true, 'wave 1 crimson_witch must use loaded GLB');

// Run Witch AI for 3.5 seconds (hover, strafe, hex orbs / arcane rings / blink)
stepGauntlet(105, 1 / 30);
const w1HpBefore = gauntlet.getState().boss.hp;
const w1BossPos = gauntlet.getState().boss.pos;
// Place player 4.2m south of Witch (outside point-blank overlap):
// - Narrow forward slash facing away (+Z = 0) must MISS
// - Full 360° AoE (arc = Math.PI, half-angle convention) facing away (+Z = 0) must HIT!
P.pos.set(w1BossPos.x, 120, w1BossPos.z + 4.2);
assert.equal(gauntlet.damageActiveBoss(P.pos, 0, 4.5, 0.7, 50), 0, 'narrow slash facing away must miss');
const hitW1 = gauntlet.damageActiveBoss(P.pos, 0, 4.5, Math.PI, 120);
assert.equal(hitW1, 1, '360° AoE (arc=Math.PI) must hit Witch even when facing away');
assert.ok(gauntlet.getState().boss.hp < w1HpBefore, 'Witch HP must decrease');

// Defeat Wave 1 Witch -> verify reward callback
gauntlet.damageActiveBoss(P.pos, Math.PI, 4.5, Math.PI, 9999);
assert.equal(rewards.length, 1, 'Wave 1 clear must fire onReward');
assert.equal(rewards[0].wave, 1);
assert.equal(rewards[0].bossName, 'Huyết Ma Nữ Elaina');
assert.ok(rewards[0].coins > 0 && rewards[0].xp > 0);
assert.equal(rewards[0].bestWave, 1);
console.log(`PASS Wave 1 Crimson Witch clear: +${rewards[0].coins} coins, +${rewards[0].xp} XP`);

// Step past 2.0s intermission -> Wave 2 Abyssal Minotaur auto-spawns!
stepGauntlet(75, 1 / 30);
st = gauntlet.getState();
assert.equal(st.wave, 2, 'wave 2 must auto-spawn after intermission');
assert.ok(st.boss && st.boss.id === 'abyssal_minotaur', 'wave 2 must spawn abyssal_minotaur');
assert.equal(st.boss.usingGlb, true, 'wave 2 abyssal_minotaur must use loaded GLB');
assert.ok(st.boss.maxHp > w1HpBefore, 'wave 2 Minotaur HP must scale above wave 1 Witch');

// Run Minotaur AI for 4.5 seconds (stride, bull_charge / leap_slam / cleave)
stepGauntlet(135, 1 / 30);
const w2BossPos = gauntlet.getState().boss.pos;
P.pos.set(w2BossPos.x, 120, w2BossPos.z + 2.6);
assert.equal(gauntlet.damageActiveBoss(P.pos, Math.PI, 5.0, Math.PI, 9999), 1, 'slash must defeat Minotaur');
assert.equal(rewards.length, 2, 'Wave 2 clear must fire onReward');
assert.equal(rewards[1].wave, 2);
assert.equal(rewards[1].bossName, 'Ngưu Ma Vương Vực Thẳm');
assert.equal(rewards[1].bestWave, 2);
console.log(`PASS Wave 2 Abyssal Minotaur clear: +${rewards[1].coins} coins, +${rewards[1].xp} XP (bursts=${burstCount}, shakes=${shakeCount}, playerHits=${playerHitCount})`);

// Snapshot & restore persistence check
const gSnap = gauntlet.snapshot();
assert.equal(gSnap.bestWave, 2);
assert.equal(gSnap.totalWavesCleared, 2);

// Exit Gauntlet -> verify 0 DC when inactive!
assert.equal(gauntlet.exitGauntlet(P.pos), true, 'exitGauntlet must succeed');
assert.equal(gauntlet.isActive(), false, 'must be inactive after exit');
assert.equal(gauntlet.getStats().arenaVisible, false, 'arena must hide immediately on exit');
assert.equal(gauntlet.getStats().arenaDrawCalls, 0, 'arena must emit 0 draw calls when inactive');
assert.ok(Math.hypot(P.pos.x - PORTAL_POS.x, P.pos.z - PORTAL_POS.z) < 12, 'player must return near overworld portal');
stepGauntlet(5, 1 / 30);

// Dispose cleanly
gauntlet.dispose();
assert.equal(scene.children.includes(gauntlet.root), false, 'dispose must detach root from scene');
console.log('PASS Shadow Gauntlet lifecycle: enter -> W1 Witch -> W2 Minotaur -> exit (0 DC) -> dispose');

// ---------------------------------------------------------------------------
// 5. Bounty Contracts Verification
// ---------------------------------------------------------------------------
const bountyRewards = [];
const bountyToasts = [];
const tracked = [];

const bounty = createBountyContracts({
  onReward: (rw) => bountyRewards.push(rw),
  onToast: (msg) => bountyToasts.push(msg),
  onTrackTarget: (c) => tracked.push(c),
});

// Verify all 6 required contract types exist in the rotating pool
const poolTypes = new Set(BOUNTY_CONTRACT_POOL.map((c) => c.type));
for (const reqType of ['slay_monsters', 'slay_boss', 'clear_gauntlet', 'win_race', 'shop_visit', 'slay_elite']) {
  assert.ok(poolTypes.has(reqType), `BOUNTY_CONTRACT_POOL missing contract type "${reqType}"`);
}

// Initial 3 slots & headless modal toggles
let list = bounty.getContracts();
assert.equal(list.length, 3, 'bounty board must maintain 3 slots');
assert.equal(bounty.isOpen(), false);
bounty.openBoard();
assert.equal(bounty.isOpen(), true);
bounty.toggleBoard();
assert.equal(bounty.isOpen(), false);
bounty.toggleBoard(true);
assert.equal(bounty.isOpen(), true);
bounty.closeBoard();
assert.equal(bounty.isOpen(), false);

// Accept first contract -> reportEvent progress -> claim payout -> auto-refill rotation
const c0 = list[0];
assert.equal(bounty.acceptContract(c0.id), true, 'acceptContract must return true');
assert.equal(bounty.acceptContract(c0.id), false, 're-accepting accepted contract must return false');

// Partial progress -> cannot claim early
if (c0.target > 1) {
  assert.equal(bounty.reportEvent(c0.type, { count: 1 }), 1, 'reportEvent must update accepted contract');
  assert.equal(bounty.claimContract(c0.id), null, 'cannot claim incomplete contract');
}

// Complete contract -> becomes ready -> claim succeeds & rotates slot!
bounty.reportEvent(c0.type, { count: c0.target });
const updatedC0 = bounty.getContracts().find((x) => x.id === c0.id);
assert.equal(updatedC0.status, 'ready', 'completed contract must transition to ready');
assert.equal(updatedC0.progress, c0.target);

const claimRes = bounty.claimContract(c0.id);
assert.ok(claimRes && claimRes.coins === c0.rewards.coins && claimRes.xp === c0.rewards.xp, 'claim must return exact reward');
assert.equal(bountyRewards.length, 1);

const afterClaim = bounty.getContracts();
assert.equal(afterClaim.length, 3, 'board must auto-refill back to 3 slots after claim');
assert.equal(afterClaim.some((x) => x.id === c0.id), false, 'claimed contract id must be rotated out');

// Complete & claim 4 more contracts to verify smooth rotation across pool types
const seenTypes = new Set([c0.type]);
for (let k = 0; k < 4; k++) {
  const cur = bounty.getContracts()[k % 3];
  seenTypes.add(cur.type);
  bounty.acceptContract(cur.id);
  bounty.reportEvent(cur.type, { count: cur.target });
  const rw = bounty.claimContract(cur.id);
  assert.ok(rw && rw.coins > 0, `rotation claim #${k + 2} must pay out`);
}
assert.ok(seenTypes.size >= 4, `expected diverse contract rotation across >=4 types, saw ${[...seenTypes].join(', ')}`);

// Snapshot / Restore verification on fresh instance
const bSnap = bounty.snapshot();
const bounty2 = createBountyContracts();
assert.equal(bounty2.restore(bSnap), true, 'restore must succeed');
assert.deepEqual(bounty2.getContracts(), bounty.getContracts(), 'restored contracts must match snapshot exactly');
assert.equal(bounty2.getStats().completedCount, bSnap.completedCount);
assert.equal(bounty2.getStats().totalCoinsEarned, bSnap.totalCoinsEarned);

bounty.dispose();
bounty2.dispose();
console.log(`PASS Bounty Contracts: 3-slot rotation (${seenTypes.size} types tested), ${bSnap.completedCount} claims, +${bSnap.totalCoinsEarned} coins, snapshot/restore, dispose`);
console.log('\nALL BOUNTY & SHADOW GAUNTLET TESTS PASSED (100%)!');
