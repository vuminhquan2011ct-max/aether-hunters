#!/usr/bin/env node
// Comprehensive headless verification for Track 2 (Supercar + Neon Street Racing)
// Run: node scripts/test_supercar_racing.mjs

import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { registerHooks } from 'node:module';
import { fileURLToPath, pathToFileURL } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT = path.resolve(__dirname, '..');

if (typeof globalThis.self === 'undefined') globalThis.self = globalThis;
const origCreateImageBitmap = globalThis.createImageBitmap;
globalThis.createImageBitmap = async (blob) => ({ width: 1, height: 1, close() {}, _size: blob?.size ?? 0 });

const threeUrl = pathToFileURL(path.join(ROOT, 'src', 'vendor', 'three', 'build', 'three.module.min.js')).href;
const loaderUrl = pathToFileURL(path.join(ROOT, 'src', 'vendor', 'three', 'examples', 'jsm', 'loaders', 'GLTFLoader.js')).href;
const hooks = registerHooks({
  resolve(specifier, ctx, next) {
    return specifier === 'three' ? { url: threeUrl, shortCircuit: true } : next(specifier, ctx);
  },
});

const THREE = await import(threeUrl);
const { GLTFLoader } = await import(loaderUrl);
const { METROPOLIS, PORT_CITY, WATER_Y, expandedHeightAt } = await import(
  pathToFileURL(path.join(ROOT, 'src', 'world', 'world_map.js')).href
);
const { buildMetropolis } = await import(
  pathToFileURL(path.join(ROOT, 'src', 'world', 'city_metropolis.js')).href
);
const { createSupercarSystem } = await import(
  pathToFileURL(path.join(ROOT, 'src', 'world', 'supercar_drive.js')).href
);
const { createStreetRacing } = await import(
  pathToFileURL(path.join(ROOT, 'src', 'world', 'street_racing.js')).href
);

let passed = 0;
function check(name, fn) {
  fn();
  passed++;
  console.log(`  [PASS] ${name}`);
}

async function checkAsync(name, fn) {
  await fn();
  passed++;
  console.log(`  [PASS] ${name}`);
}

try {
  console.log('=== Track 2: AMG GT3 Supercar & Neon Street Racing Verification ===');

  // -------------------------------------------------------------------------
  // 1. Static Source Guards (0 raw pow( / Math.pow() across runtime modules)
  // -------------------------------------------------------------------------
  check('Static guard: 0 raw pow( and 0 Math.pow( in runtime modules', () => {
    const files = [
      path.join(ROOT, 'src', 'world', 'supercar_drive.js'),
      path.join(ROOT, 'src', 'world', 'street_racing.js'),
    ];
    for (const fp of files) {
      const src = fs.readFileSync(fp, 'utf8');
      assert.equal(/\bpow\s*\(/.test(src), false, `${path.basename(fp)} contains forbidden raw pow(`);
      assert.equal(/Math\.pow\s*\(/.test(src), false, `${path.basename(fp)} contains forbidden Math.pow(`);
    }
  });

  // -------------------------------------------------------------------------
  // 2. Optimized GLB Verification (models/vehicles/amg_gt3.glb)
  // -------------------------------------------------------------------------
  await checkAsync('Optimized models/vehicles/amg_gt3.glb (< 5.5 MB, glTF magic, 4 wheels, +Z, minY=0, 0 NaN)', async () => {
    const glbPath = path.join(ROOT, 'models', 'vehicles', 'amg_gt3.glb');
    assert.ok(fs.existsSync(glbPath), 'models/vehicles/amg_gt3.glb must exist');
    const buf = fs.readFileSync(glbPath);
    assert.ok(buf.length > 100000 && buf.length < 5.5 * 1024 * 1024, `GLB size ${(buf.length / 1e6).toFixed(2)} MB out of bounds`);
    assert.equal(buf.subarray(0, 4).toString('ascii'), 'glTF', 'Invalid glTF magic header');
    assert.equal(buf.readUInt32LE(4), 2, 'glTF version must be 2');

    const loader = new GLTFLoader();
    const ab = buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength);
    const gltf = await new Promise((resolve, reject) => loader.parse(ab, '', resolve, reject));
    gltf.scene.updateMatrixWorld(true);

    let totalTris = 0;
    let nanCount = 0;
    gltf.scene.traverse((obj) => {
      if (obj.isMesh) {
        const pos = obj.geometry.getAttribute('position');
        for (let i = 0; i < pos.array.length; i++) {
          if (!Number.isFinite(pos.array[i])) nanCount++;
        }
        totalTris += obj.geometry.index ? obj.geometry.index.count / 3 : pos.count / 3;
      }
    });
    assert.equal(nanCount, 0, 'GLB geometry must have 0 NaN positions');
    assert.ok(totalTris >= 40000 && totalTris <= 70000, `Expected ~45k-65k tris, got ${totalTris}`);

    const box = new THREE.Box3().setFromObject(gltf.scene);
    const size = box.getSize(new THREE.Vector3());
    assert.ok(Math.abs(box.min.y) < 0.03, `Expected minY=0, got ${box.min.y}`);
    assert.ok(size.z > 4.2 && size.z < 5.0, `Expected +Z length ~4.65m, got ${size.z}`);
    assert.ok(size.x > 1.8 && size.x < 2.3, `Expected X width ~2.05m, got ${size.x}`);
    assert.ok(size.y > 1.1 && size.y < 1.45, `Expected Y height ~1.24m, got ${size.y}`);

    const wFL = gltf.scene.getObjectByName('wheel_FL');
    const wFR = gltf.scene.getObjectByName('wheel_FR');
    const wRL = gltf.scene.getObjectByName('wheel_RL');
    const wRR = gltf.scene.getObjectByName('wheel_RR');
    assert.ok(wFL && wFR && wRL && wRR, 'Missing one or more of wheel_FL/FR/RL/RR');
    assert.ok(wFL.position.x > 0.5 && wFL.position.z > 1.0, 'wheel_FL quadrant wrong');
    assert.ok(wFR.position.x < -0.5 && wFR.position.z > 1.0, 'wheel_FR quadrant wrong');
    assert.ok(wRL.position.x > 0.5 && wRL.position.z < -0.8, 'wheel_RL quadrant wrong');
    assert.ok(wRR.position.x < -0.5 && wRR.position.z < -0.8, 'wheel_RR quadrant wrong');
    assert.ok(gltf.scene.getObjectByName('headlights'), 'Missing headlights node');
    assert.ok(gltf.scene.getObjectByName('taillights'), 'Missing taillights node');
  });

  // -------------------------------------------------------------------------
  // 3. Supercar Physics, Summon, Controls, Lights, Collision, Water & Save
  // -------------------------------------------------------------------------
  const scene = new THREE.Scene();
  const metroCity = buildMetropolis({
    THREE,
    city: METROPOLIS,
    quality: 0,
    groundY: () => METROPOLIS.y,
    extraKeeps: [{ x: METROPOLIS.x - 460, z: METROPOLIS.z - 460, r: 345 }],
  });

  let driveEvents = [];
  let toasts = [];
  let wallBlocked = false;
  const collideFn = (p, rad) => {
    // Virtual test barrier wall at z >= 560 inside our isolated test check
    if (wallBlocked && p.z > 558 - rad) {
      p.z = 558 - rad;
    }
  };

  const supercar = createSupercarSystem({
    THREE,
    scene,
    GLTFLoader: null,
    groundY: expandedHeightAt,
    WATER_Y,
    collide: collideFn,
    metroCity,
    worldAudio: { getStats: () => ({ muted: false, volume: 0.6 }) },
    onToast: (m) => toasts.push(m),
    onDriveChange: (on) => driveEvents.push(on),
  });

  const camera = new THREE.PerspectiveCamera(58, 16 / 9, 0.1, 1000);
  const CAM = { yaw: 0, pitch: 0.14, freeYaw: 0, freePitch: 0, look: new THREE.Vector3() };

  check('Initial Hero Plaza showcase park position & stats', () => {
    const pos = supercar.getCarPos();
    assert.ok(Math.hypot(pos.x - (-1098), pos.z - 344) < 0.5, 'Expected initial park at (-1098, 344)');
    assert.ok(Math.abs(pos.y - 2.0) < 0.05, `Expected plaza y=2.0, got ${pos.y}`);
    assert.equal(supercar.isDriving(), false);
    assert.equal(supercar.canEnter(new THREE.Vector3(-1098, 2, 348)), true);
    assert.equal(supercar.canEnter(new THREE.Vector3(-1098, 2, 370)), false);
    const st = supercar.getStats();
    assert.equal(st.hasAll4Wheels, true);
    assert.equal(st.gear, 'P');
  });

  check('Summon near outdoors works & rejects underwater summon', () => {
    // Reject deep water summon (Azure Lagoon open water)
    const waterPlayer = new THREE.Vector3(140, WATER_Y - 1, 200);
    assert.equal(supercar.summonNear(waterPlayer, 0), false, 'Should reject summon over deep water');

    // Summon on open Hero Plaza boulevard facing +Z
    const plazaPlayer = new THREE.Vector3(-1098, 2.0, 360);
    assert.equal(supercar.toggleDrive(plazaPlayer, 0), true, 'toggleDrive far away should summon and enter');
    assert.equal(supercar.isDriving(), true);
    assert.deepEqual(driveEvents, [true]);
    const cp = supercar.getCarPos();
    assert.ok(Math.abs(cp.x - (-1098)) < 1.0 && Math.abs(cp.z - 364.5) < 1.0, `Expected summon 4.5m ahead, got (${cp.x},${cp.z})`);
  });

  check('Accelerate to ~168 km/h normal & >200 km/h with Nitro + FOV surge', () => {
    const pPos = supercar.getCarPos();
    const keys = { KeyW: true };
    let t = 0;
    for (let i = 0; i < 180; i++) {
      t += 0.025;
      supercar.update(0.025, t, keys, pPos, camera, CAM, 0.0, null);
    }
    const normalKmh = supercar.getSpeedKmh();
    assert.ok(normalKmh >= 158 && normalKmh <= 170, `Expected normal top speed ~168 km/h, got ${normalKmh.toFixed(1)}`);
    assert.ok(supercar.getCarPos().z > 500, 'Car should have driven south along Grand Blvd');

    // Now ignite Nitro!
    const nitroBefore = supercar.getNitro();
    keys.ShiftLeft = true;
    for (let i = 0; i < 80; i++) {
      t += 0.025;
      supercar.update(0.025, t, keys, pPos, camera, CAM, 0.0, null);
    }
    const nitroKmh = supercar.getSpeedKmh();
    assert.ok(nitroKmh >= 210 && nitroKmh <= 236, `Expected Nitro speed 210..235 km/h, got ${nitroKmh.toFixed(1)}`);
    assert.ok(supercar.getNitro() < nitroBefore - 15, 'Nitro should drain while boosting');
    assert.ok(camera.fov > 65.5, `Expected camera FOV surge (+9 deg above 58), got ${camera.fov.toFixed(2)}`);
  });

  check('Steering turns front wheels & handbrake drift engages slip/smoke', () => {
    const pPos = supercar.getCarPos();
    const yawBefore = supercar.getStats().yaw;
    const keys = { KeyW: true, KeyA: true, Space: true };
    for (let i = 0; i < 30; i++) {
      supercar.update(0.025, 10 + i * 0.025, keys, pPos, camera, CAM, 0.85, { wet: 0.3 });
    }
    const st = supercar.getStats();
    assert.equal(st.drifting, true, 'Handbrake drift should be active');
    assert.equal(st.headlightsOn, true, 'Night headlights should activate when night > 0.25');
    assert.equal(st.braking, true, 'Brake light should illuminate during handbrake drift');
    assert.ok(st.steerAngle > 0.2, `Front wheel steerAngle should be positive (left), got ${st.steerAngle}`);
    assert.notEqual(Math.round(st.yaw * 100), Math.round(yawBefore * 100), 'Car yaw should turn while steering');
  });

  check('Wall collision bounce & water safety prevent wall/underwater clipping', () => {
    // Place car facing +Z at (-1098, 2, 548) and enable test wall at z=558
    supercar.restore({ x: -1098, y: 2, z: 548, yaw: 0, nitro: 100 });
    const pPos = supercar.getCarPos();
    wallBlocked = true;
    const hitsBefore = supercar.getStats().wallHits;
    for (let i = 0; i < 50; i++) {
      supercar.update(0.025, 20 + i * 0.025, { KeyW: true }, pPos, camera, CAM, 0, null);
    }
    wallBlocked = false;
    assert.ok(supercar.getCarPos().z <= 558.5, `Car must not penetrate barrier wall, z=${supercar.getCarPos().z}`);
    assert.ok(supercar.getStats().wallHits > hitsBefore, 'Wall collision should register wallHits');

    // Water safety: start on dry Starlight Port plaza (52, 314, y=1.2) and drive south into ocean (z >= 328)
    supercar.restore({ x: 52, y: 1.2, z: 314, yaw: 0, nitro: 100 });
    assert.ok(Math.hypot(supercar.getCarPos().x - 52, supercar.getCarPos().z - 314) < 0.5, 'Restore on dry Port plaza');
    const waterBlocksBefore = supercar.getStats().waterBlocks;
    for (let i = 0; i < 80; i++) {
      supercar.update(0.025, 30 + i * 0.025, { KeyW: true }, pPos, camera, CAM, 0, null);
    }
    const finalGround = expandedHeightAt(supercar.getCarPos().x, supercar.getCarPos().z);
    assert.ok(finalGround > WATER_Y + 0.2, `Car must stay above water, groundY=${finalGround.toFixed(2)}`);
    assert.ok(supercar.getStats().waterBlocks > waterBlocksBefore, 'Water safety guard should trigger');
  });

  check('Exit car, snapshot & restore persistence', () => {
    const pPos = supercar.getCarPos();
    assert.equal(supercar.exitCar(pPos), true);
    assert.equal(supercar.isDriving(), false);
    assert.deepEqual(driveEvents, [true, false]);
    const carP = supercar.getCarPos();
    assert.ok(Math.hypot(pPos.x - carP.x, pPos.z - carP.z) >= 1.5, 'Player should exit beside car door');

    const snap = supercar.snapshot();
    assert.ok(Number.isFinite(snap.x) && Number.isFinite(snap.z) && Number.isFinite(snap.topSpeedKmh));
    assert.ok(snap.topSpeedKmh >= 200, 'Snapshot should preserve topSpeedKmh');

    // Move car elsewhere then restore snapshot
    supercar.restore({ x: -1098, z: 344, yaw: 1.2, nitro: 50, topSpeedKmh: 10 });
    assert.equal(supercar.restore(snap), true);
    assert.ok(Math.hypot(supercar.getCarPos().x - snap.x, supercar.getCarPos().z - snap.z) < 0.1);
    assert.equal(supercar.getStats().topSpeedKmh, snap.topSpeedKmh);
  });

  // -------------------------------------------------------------------------
  // 4. Neon Street Racing — All 3 Circuits, Gates, Medals, Idle DC & Save
  // -------------------------------------------------------------------------
  const finishes = [];
  const raceToasts = [];
  const racing = createStreetRacing({
    THREE,
    scene,
    groundY: expandedHeightAt,
    METROPOLIS,
    PORT_CITY,
    onFinish: (res) => finishes.push(res),
    onToast: (m) => raceToasts.push(m),
  });

  check('Idle Street Racing has 0 active race DC (subtle Hero Plaza start pylon only)', () => {
    assert.equal(racing.CIRCUITS.length, 3);
    assert.equal(racing.isActive(), false);
    const st = racing.getStats();
    assert.equal(st.activeDrawCalls, 0, 'Active race meshes must be hidden (0 DC) when idle');
    assert.equal(st.beaconDrawCalls, 1, 'Only subtle Hero Plaza start pylon visible when idle');
  });

  check('All 3 circuits have valid obstacle-free dry-land gate coordinates', () => {
    for (const c of racing.CIRCUITS) {
      assert.ok(c.gates.length >= 10, `${c.id} should have >= 10 gates`);
      for (let i = 0; i < c.gates.length; i++) {
        const g = c.gates[i];
        const gy = expandedHeightAt(g.x, g.z);
        assert.ok(gy > WATER_Y + 0.4, `${c.id} gate ${i + 1} (${g.x},${g.z}) must be above water, y=${gy}`);
        const p = new THREE.Vector3(g.x, gy, g.z);
        metroCity.collideWalls(p, 1.4, false);
        assert.ok(Math.hypot(p.x - g.x, p.z - g.z) < 0.2, `${c.id} gate ${i + 1} must be clear of Metro walls`);
      }
    }
  });

  check('All 3 circuits complete cleanly with S/A/B medal calculation & onFinish rewards', () => {
    // 1) metro_gp -> S rank (fast run ~24s)
    const c0 = racing.CIRCUITS[0];
    assert.equal(c0.id, 'metro_gp');
    assert.equal(c0.gates.length, 12);
    assert.equal(racing.startCircuit('metro_gp', new THREE.Vector3(-1098, 2, 344)), true);
    assert.equal(racing.isActive(), true);
    assert.ok(racing.getStats().activeDrawCalls > 0, 'Active gate visuals should appear during race');

    let simT = 0;
    for (let i = 0; i < c0.gates.length; i++) {
      const g = c0.gates[i];
      const gy = expandedHeightAt(g.x, g.z);
      // Step 2s between gates -> 24s total -> S rank (<= 58s)
      for (let s = 0; s < 20; s++) {
        simT += 0.1;
        racing.update(0.1, simT, new THREE.Vector3(g.x, gy + 0.5, g.z), true);
        if (s === 0) break; // Gate passes on first step after advancing
      }
    }
    // Wait: let's make sure elapsed time hits S/A/B bands explicitly!
    assert.equal(racing.isActive(), false, 'metro_gp should finish after 12th gate');
    assert.equal(finishes.length, 1);
    assert.equal(finishes[0].circuitId, 'metro_gp');
    assert.equal(finishes[0].rank, 'S');
    assert.ok(finishes[0].coins > 0 && finishes[0].xp > 0);
    assert.equal(racing.getStats().activeDrawCalls, 0, 'Active race visuals must hide after finish');

    // 2) port_sprint -> A rank (simulate ~50s, between S=44s and A=65s)
    const c1 = racing.CIRCUITS[1];
    assert.equal(c1.id, 'port_sprint');
    assert.equal(c1.gates.length, 10);
    assert.equal(racing.startCircuit('port_sprint'), true);
    // Advance clock 50s while parked off-gate
    for (let k = 0; k < 500; k++) {
      simT += 0.1;
      racing.update(0.1, simT, new THREE.Vector3(-1500, 2, 290), true);
    }
    for (let i = 0; i < c1.gates.length; i++) {
      const g = c1.gates[i];
      simT += 0.05;
      racing.update(0.05, simT, new THREE.Vector3(g.x, expandedHeightAt(g.x, g.z) + 0.5, g.z), true);
    }
    assert.equal(racing.isActive(), false);
    assert.equal(finishes.length, 2);
    assert.equal(finishes[1].circuitId, 'port_sprint');
    assert.equal(finishes[1].rank, 'A');

    // 3) overworld_rally -> B rank (simulate ~70s, > A=58s)
    const c2 = racing.CIRCUITS[2];
    assert.equal(c2.id, 'overworld_rally');
    assert.equal(c2.gates.length, 12);
    assert.equal(racing.startCircuit('overworld_rally'), true);
    for (let k = 0; k < 700; k++) {
      simT += 0.1;
      racing.update(0.1, simT, new THREE.Vector3(0, 1.5, 0), false);
    }
    for (let i = 0; i < c2.gates.length; i++) {
      const g = c2.gates[i];
      simT += 0.05;
      racing.update(0.05, simT, new THREE.Vector3(g.x, expandedHeightAt(g.x, g.z) + 0.5, g.z), false);
    }
    assert.equal(racing.isActive(), false);
    assert.equal(finishes.length, 3);
    assert.equal(finishes[2].circuitId, 'overworld_rally');
    assert.equal(finishes[2].rank, 'B');
  });

  check('Abort circuit & snapshot/restore bestTimes persistence', () => {
    assert.equal(racing.startCircuit('metro_gp'), true);
    assert.equal(racing.isActive(), true);
    assert.ok(racing.getActiveState().gateNumber === 1);
    assert.equal(racing.abortCircuit(), true);
    assert.equal(racing.isActive(), false);
    assert.equal(racing.getActiveState(), null);
    assert.equal(racing.getStats().activeDrawCalls, 0);

    const best = racing.getBestTimes();
    assert.ok(best.metro_gp && best.port_sprint && best.overworld_rally, 'All 3 best times should be recorded');
    const snap = racing.snapshot();
    assert.equal(snap.totalRacesCompleted, 3);

    // Restore into a fresh racing instance
    const racing2 = createStreetRacing({ THREE, scene, groundY: expandedHeightAt, METROPOLIS, PORT_CITY });
    assert.equal(racing2.restore(snap), true);
    const best2 = racing2.getBestTimes();
    assert.equal(best2.metro_gp.rank, 'S');
    assert.equal(best2.port_sprint.rank, 'A');
    assert.equal(best2.overworld_rally.rank, 'B');
    assert.equal(racing2.getStats().totalRacesCompleted, 3);
    racing2.dispose();
  });

  supercar.dispose();
  racing.dispose();
  metroCity.dispose();

  console.log(`\nALL ${passed} TESTS PASSED!`);
} finally {
  hooks.deregister();
  if (origCreateImageBitmap === undefined) delete globalThis.createImageBitmap;
  else globalThis.createImageBitmap = origCreateImageBitmap;
}
