// Headless verification suite for Track 5 Studio Photo Mode (src/world/photo_mode.js)
// Run: node scripts/test_photo_mode.mjs

import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readFile, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import * as THREE from '../src/vendor/three/build/three.module.min.js';
import { createPhotoMode, PHOTO_FILTERS } from '../src/world/photo_mode.js';

const ROOT_DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

function stripComments(src) {
  return src.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/[^\n]*/g, '');
}

let passed = 0;
async function test(name, fn) {
  await fn();
  passed++;
  console.log(`  [PASS] ${name}`);
}

console.log('=== Studio Photo Mode Verification ===');

await test('Static hygiene: 0 raw pow( and 0 Math.pow( in photo_mode.js', async () => {
  const src = await readFile(path.join(ROOT_DIR, 'src/world/photo_mode.js'), 'utf8');
  const clean = stripComments(src);
  const rawPow = clean.match(/\bpow\s*\(/g) || [];
  const mathPow = clean.match(/Math\.pow\s*\(/g) || [];
  assert.equal(rawPow.length, 0, `Found raw pow(: ${rawPow}`);
  assert.equal(mathPow.length, 0, `Found Math.pow(: ${mathPow}`);
});

await test('Exports 5 filters with required IDs (natural, shinkai, golden, cyber, noir)', () => {
  const ids = PHOTO_FILTERS.map((f) => f.id);
  assert.deepEqual(ids, ['natural', 'shinkai', 'golden', 'cyber', 'noir']);
});

await test('Headless lifecycle: enter, free-cam WASD/QE movement, FOV/Roll clamping, filter switching, exit restore', () => {
  const camera = new THREE.PerspectiveCamera(50, 16 / 9, 0.1, 700);
  camera.position.set(12, 5, 20);
  camera.lookAt(12, 4, 10);
  camera.updateProjectionMatrix();

  const origPos = camera.position.clone();
  const origQuat = camera.quaternion.clone();
  const origFov = camera.fov;

  const S = { time: 10, fov: 50, sens: 1, invY: false };
  const toggleEvents = [];
  let appliedTime = null;
  let weatherMode = 'clear';

  const pm = createPhotoMode({
    THREE,
    camera,
    renderer: { domElement: { style: { filter: '' } } },
    S,
    applyTime: (h) => { appliedTime = h; },
    setWeather: (w) => { weatherMode = w; },
    getWeather: () => ({ mode: weatherMode }),
    onToggle: (st) => toggleEvents.push(st),
  });

  assert.equal(pm.isActive(), false);
  assert.equal(pm.toggle(), true);
  assert.equal(pm.isActive(), true);
  assert.deepEqual(toggleEvents, [true]);

  // Move forward + up + right with free-cam
  const before = camera.position.clone();
  for (let i = 0; i < 15; i++) {
    pm.update(1 / 60, { KeyW: true, KeyE: true, KeyD: true, ShiftLeft: true });
  }
  assert.ok(camera.position.distanceTo(before) > 1.0, 'Free-cam must move camera position');
  assert.ok(camera.position.y > before.y + 0.5, 'KeyE must raise camera');
  assert.ok(
    Number.isFinite(camera.position.x) &&
    Number.isFinite(camera.position.y) &&
    Number.isFinite(camera.position.z),
    'Camera coordinates must stay finite'
  );

  // FOV clamping [25..90]
  assert.equal(pm.setFov(10), 25);
  assert.equal(camera.fov, 25);
  assert.equal(pm.setFov(140), 90);
  assert.equal(camera.fov, 90);
  assert.equal(pm.setFov(38), 38);
  assert.equal(camera.fov, 38);

  // Roll clamping [-30..+30]
  assert.equal(pm.setRoll(-80), -30);
  assert.equal(pm.setRoll(80), 30);
  assert.equal(pm.setRoll(15), 15);
  assert.ok(Math.abs(camera.rotation.z - (15 * Math.PI) / 180) < 1e-4, 'Roll must apply to camera Z');

  // Filter switching + invalid filter ignored
  assert.equal(pm.setFilter('shinkai'), 'shinkai');
  assert.equal(pm.setFilter('nonexistent'), 'shinkai');
  assert.equal(pm.setFilter('noir'), 'noir');

  const st = pm.getStats();
  assert.equal(st.active, true);
  assert.equal(st.filter, 'noir');
  assert.equal(st.fov, 38);
  assert.equal(st.roll, 15);

  // Headless capturePng does not crash
  const cap = pm.capturePng();
  assert.equal(cap.ok, false);
  assert.equal(cap.reason, 'headless');
  assert.equal(cap.filter, 'noir');

  // Exit restores camera position, quaternion, FOV, and filter cleanly
  assert.equal(pm.exit(), false);
  assert.equal(pm.isActive(), false);
  assert.deepEqual(toggleEvents, [true, false]);
  assert.ok(camera.position.distanceTo(origPos) < 1e-5, 'Exit must restore camera position');
  assert.ok(camera.quaternion.angleTo(origQuat) < 1e-4, 'Exit must restore camera orientation');
  assert.equal(camera.fov, origFov, 'Exit must restore camera FOV');

  // Calling update when inactive must not move camera
  pm.update(0.1, { KeyW: true, KeyE: true });
  assert.ok(camera.position.distanceTo(origPos) < 1e-5, 'Inactive update must be a no-op');

  // Dispose cleans up safely
  pm.dispose();
  assert.equal(pm.toggle(true), false, 'Disposed photoMode must refuse enter');
  assert.equal(appliedTime, null);
});

await test('Soft spherical tether, zero/NaN dt safety, and idempotent enter/exit', () => {
  const camera = new THREE.PerspectiveCamera(50, 16 / 9, 0.1, 700);
  camera.position.set(0, 10, 0);
  const pm = createPhotoMode({ THREE, camera, S: { time: 12, fov: 50 } });

  assert.equal(pm.exit(), false, 'Exit when inactive is a no-op');
  assert.equal(pm.enter(), true);
  assert.equal(pm.enter(), true, 'Repeated enter is idempotent');

  // NaN / 0 / negative dt must never poison camera coordinates
  pm.update(0, { KeyW: true });
  pm.update(-1, { KeyW: true });
  pm.update(Number.NaN, { KeyW: true });
  assert.ok(Number.isFinite(camera.position.x) && Number.isFinite(camera.position.y) && Number.isFinite(camera.position.z));

  // Fly far in one direction -> clamped within 180m soft tether
  for (let i = 0; i < 600; i++) {
    pm.update(0.05, { KeyW: true, ShiftLeft: true });
  }
  const dist = camera.position.distanceTo(new THREE.Vector3(0, 10, 0));
  assert.ok(dist <= 180.01 && dist > 100, `Expected tethered distance (100..180m), got ${dist.toFixed(2)}`);

  pm.dispose();
});

await test('Wave 47 HTML, play.mjs, test-watch.mjs, and .gitignore wiring invariants', async () => {
  const html = await readFile(path.join(ROOT_DIR, 'anime_open_world_rpg.html'), 'utf8');
  const play = await readFile(path.join(ROOT_DIR, 'play.mjs'), 'utf8');
  const watch = await readFile(path.join(ROOT_DIR, 'test-watch.mjs'), 'utf8');
  const gitignore = await readFile(path.join(ROOT_DIR, '.gitignore'), 'utf8');

  // Locked invariants preserved
  assert.match(html, /id=['"]explorePill['"]/, 'Preserve #explorePill');
  assert.match(html, /id=['"]glideBadge['"]/, 'Preserve #glideBadge');
  assert.match(html, /buildWindGlider\s*\(/, 'Preserve buildWindGlider()');

  // Wave 47 imports
  for (const mod of [
    'economy_inventory.js',
    'commerce_ui.js',
    'supercar_drive.js',
    'street_racing.js',
    'bounty_contracts.js',
    'shadow_gauntlet.js',
    'igris_skills.js',
    'photo_mode.js',
  ]) {
    assert.ok(html.includes(`./src/world/${mod}`), `HTML must import ${mod}`);
    assert.ok(play.includes(mod.replace('.js', '')), `play.mjs must register ${mod}`);
    assert.ok(watch.includes(mod), `test-watch.mjs must register ${mod}`);
  }

  // Hotkeys KeyI, KeyO, KeyY
  assert.match(html, /e\.code==='KeyI'[\s\S]{0,120}commerceUI\.toggleBackpack\(\)/, 'KeyI wired to commerceUI.toggleBackpack()');
  assert.match(html, /e\.code==='KeyO'[\s\S]{0,120}photoMode\.toggle\(\)/, 'KeyO wired to photoMode.toggle()');
  assert.match(html, /e\.code==='KeyY'[\s\S]{0,420}supercar\.toggleDrive\(P\.pos,P\.face\)/, 'KeyY wired to supercar.toggleDrive on land');

  // Inline HTML <script type="module"> syntax check
  const m = html.match(/<script type=['"]module['"]>([\s\S]*?)<\/script>/);
  assert.ok(m, 'anime_open_world_rpg.html must have <script type="module">');
  const tmpScript = path.join(os.tmpdir(), 'aw_photo_mode_html_check.mjs');
  await writeFile(tmpScript, m[1], 'utf8');
  execFileSync(process.execPath, ['--check', tmpScript], { stdio: 'pipe' });

  // window.__aw hooks strictly AFTER getGenshinStats
  const awIdx = html.indexOf('window.__aw=Object.assign');
  assert.ok(awIdx >= 0, 'window.__aw block present');
  const awTail = html.slice(awIdx);
  const idxGenshin = awTail.indexOf('getGenshinStats');
  assert.ok(idxGenshin >= 0, 'getGenshinStats present in window.__aw');
  for (const hook of [
    'economy',
    'commerceUI',
    'supercar',
    'streetRacing',
    'bountyContracts',
    'shadowGauntlet',
    'igrisSkills',
    'photoMode',
    'getExpansionStats',
  ]) {
    const idx = awTail.indexOf(hook, idxGenshin);
    assert.ok(idx > idxGenshin, `window.__aw.${hook} must appear strictly AFTER getGenshinStats`);
  }

  // .gitignore allowlists
  for (const line of [
    '!models/vehicles/',
    '!models/vehicles/amg_gt3.glb',
    '!models/monsters/crimson_witch.glb',
    '!models/monsters/abyssal_minotaur.glb',
  ]) {
    assert.ok(gitignore.includes(line), `.gitignore must include ${line}`);
  }
});

console.log(`\nALL ${passed} PHOTO MODE TESTS PASSED!`);
