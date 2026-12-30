// Start node play.mjs --no-open --no-watch, then node scripts/test_training_arena_browser.mjs [url]
import assert from 'node:assert/strict';
import { chromium } from 'playwright-core';

const browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--enable-unsafe-swiftshader'] });
try {
  const page = await browser.newPage({ viewport: { width: 1440, height: 810 } });
  page.setDefaultTimeout(105000);
  const errors = [];
  page.on('pageerror', e => { errors.push(e.message); console.error(e.message); });
  page.on('console', m => {
    if (/Shader Error|training_arena.*Failed to load/.test(m.text())) {
      errors.push(m.text());
      console.error(m.text().slice(0, 500));
    }
  });
  const shot = async name => {
    if (process.env.QA_DIR) await page.screenshot({ path: process.env.QA_DIR + '/training-' + name + '.jpg', quality: 92 });
  };
  await page.addInitScript(() => localStorage.setItem('aw_settings', JSON.stringify({
    preset: 0, dens: .04, res: 1, dyn: false, view: 0, shadow: 0, aa: 0, bloom: 0, charId: 'kaito-proc', _v: 15,
  })));
  await page.goto(process.argv[2] ?? 'http://localhost:4400/?watch=0', { waitUntil: 'domcontentloaded' });
  await page.waitForSelector('#loading', { state: 'hidden' });
  await page.focus('#startBtn');
  await page.keyboard.press('Enter');
  await page.waitForFunction(() => window.__aw.G.run);
  await page.keyboard.press('Tab');
  await page.waitForFunction(() => window.__aw.storySys.getState().step === 'meet_ayaka');
  console.log('Entering training from the expansion menu');
  await page.click('#awExpLauncher');
  await page.click('[data-exp="training"]');
  await page.waitForSelector('#training-arena-hud.visible');
  const gates = await page.evaluate(() => window.__aw.trainingArena.TRAINING_BOSS_GATES);
  assert.equal(gates.length, 5);
  assert.equal(await page.locator('.ta-gate').count(), gates.length);
  assert.equal(await page.locator('#ta-roster-select option').count(), 19);
  await page.waitForFunction(() => window.__aw.trainingArena.getState().enemy?.usingGlb);
  await shot('entry');
  for (const gate of gates) {
    await page.evaluate(gate => {
      const { P, CAM, trainingArena } = window.__aw;
      const { x, z } = trainingArena.ARENA_POS;
      P.pos.set(gate.x + (x - gate.x) * 0.1, gate.y, gate.z + (z - gate.z) * 0.1);
      P.vel.set(0, 0, 0);
      CAM.look.copy(P.pos);
      CAM.yaw = Math.atan2(x - gate.x, z - gate.z);
    }, gate);
    await page.waitForFunction(name => document.querySelector('#doorPrompt.show')?.textContent.includes(name), gate.name);
    await page.keyboard.press('e');
    await page.waitForFunction(id => {
      const s = window.__aw.trainingArena.getState();
      return s.lockMode && s.enemy.id === id && s.enemy.usingGlb;
    }, gate.id);
    assert.equal(await page.locator('.ta-gate[aria-pressed=true]').getAttribute('data-gate'), gate.id);
    assert.equal(await page.locator('.ta-enemy-name').textContent(), gate.name);
    const dimensions = await page.evaluate(async () => {
      const { Box3, Vector3 } = await import('three');
      const { trainingArena: arena, scene } = window.__aw;
      const root = arena.root.getObjectByName('TrainingArenaEnemyContainer');
      scene.updateMatrixWorld(true);
      const box = new Box3().setFromObject(root, true);
      const { x, y, z } = box.getSize(new Vector3());
      return { ratio: Math.max(x, z) / y, height: y, visibleRange: scene.fog.near };
    });
    assert.ok(dimensions.visibleRange >= 80);
    assert.ok(dimensions.height > 2 && dimensions.height < 7);
    assert.ok(dimensions.ratio < 2, 'Unexpected bounds for ' + gate.id);
    console.log('Loaded through gate', gate.tier, gate.id);
    await shot(gate.id);
  }
  await page.click('.ta-gate[data-gate="xeno_raven"]');
  await page.waitForFunction(() => window.__aw.trainingArena.getActiveTarget()?.id === 'xeno_raven');
  await page.click('.ta-gate[data-gate="dark_sun_gwyndolin"]');
  const before = await page.evaluate(() => {
    const arena = window.__aw.trainingArena, target = arena.getActiveTarget();
    arena.damageActiveEnemy(target.pos, 0, 10, Math.PI, target.hp);
    return target.maxHp;
  });
  await page.waitForFunction(hp => {
    const target = window.__aw.trainingArena.getActiveTarget();
    return target?.id === 'dark_sun_gwyndolin' && target.maxHp > hp;
  }, before);
  await page.click('.ta-act-exit');
  assert.equal(await page.evaluate(() => window.__aw.trainingArena.isActive()), false);
  assert.deepEqual(errors, []);
  console.log('PASS: five live GLBs, E interactions, quick selection, locked respawn and exit.');
} catch (e) {
  if (process.env.QA_DIR) await browser.contexts()[0]?.pages()[0]?.screenshot({ path: process.env.QA_DIR + '/training-error.png' }).catch(() => {});
  throw e;
} finally {
  await browser.close();
}
