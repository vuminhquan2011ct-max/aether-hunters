// Start node play.mjs --prod --no-open after building, then run this script with an optional URL.
import assert from 'node:assert/strict';
import { chromium } from 'playwright-core';

const browser = await chromium.launch({ channel: 'chrome', headless: true });
try {
  const page = await browser.newPage({ viewport: { width: 1100, height: 640 } });
  page.setDefaultTimeout(90000);
  const errors = [], requests = [];
  page.on('pageerror', error => errors.push(error.message));
  page.on('request', req => {
    if (/\.(glb|vrm)$/i.test(req.url())) requests.push(req.url());
  });
  async function shot(name) {
    if (process.env.QA_DIR) {
      await page.screenshot({ path: process.env.QA_DIR + '/world-' + name + '.jpg', quality: 92 });
    }
  }
  await page.goto(process.argv[2] ?? 'http://localhost:4400/', { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => window.__aetherBooted);
  assert.deepEqual(requests, [], 'title screen should not start model downloads');
  await page.click('#startBtn');
  await page.keyboard.press('Tab');

  // Observe actual attachments before travel. Reading a readiness getter would itself start a load.
  await page.waitForFunction(() => {
    const { treePool, bossSys, forestMonsters, creatureSys, shadowGauntlet } = __aw;
    const rigs = { kurogane: 'kurogane', titan: 'sonarTitan', ignis: 'nemesis', leviathan: 'seaKing', aetherion: 'aldrich' };
    return treePool && bossSys.bosses.length === 5 && bossSys.bosses.every(b => b.rig[rigs[b.id]]) &&
      forestMonsters.getStats().loadedSpecies === 5 && creatureSys.dragons.filter(d => d.glbRig).length === 2 &&
      shadowGauntlet.getStats().loadedTemplates.length === 2;
  });
  const village = await page.evaluate(() => __aw.getTreeStats());
  assert.equal(village.libStats.loadedCount, 6);
  assert.equal(village.proceduralTrees, 0);
  assert.equal(village.sanctuary.ready, true);
  assert.ok(village.pool.bySpecies.ancient_tree && village.pool.bySpecies.realistic_tree);
  console.log('PASS village trees and background loading for both forests, dragons and bosses');

  await page.evaluate(() => { __aw.teleport(-55, -184); __aw.CAM.yaw = 0; });
  await page.waitForFunction(() => {
    const nearby = __aw.forestMonsters.monsters.filter(m => m.root.visible);
    return nearby.length >= 5 && nearby.every(m => m.realm === 'overworld' && m.modelLoaded && m.meshes.length);
  });
  await shot('woods');
  await page.evaluate(() => { __aw.enterRealm('forest'); });
  await page.waitForFunction(() => {
    const grove = __aw.scene.getObjectByName('PrimevalVegetation');
    return grove?.children.some(o => o.name.endsWith('_distant') && o.visible && o.count) &&
      __aw.forestMonsters.monsters.filter(m => m.realm === 'forest' && m.root.visible && m.modelLoaded).length >= 5;
  });
  await shot('forest');
  await page.evaluate(() => { __aw.exitRealm(); });
  const ids = await page.evaluate(() => __aw.bossSys.bosses.map(b => b.id));
  for (const id of ids) {
    await page.evaluate(id => { __aw.enterBossArena(id); }, id);
    await page.waitForFunction(id => __aw.bossSys.bosses.every(b => b.root.visible === (b.id === id)) &&
      __aw.forestMonsters.getStats().activeVisible === 0, id);
    await shot(id);
    await page.evaluate(() => { __aw.exitBossArena(); });
  }
  await page.evaluate(() => { __aw.teleport(0, 0); });
  await page.waitForFunction(() => __aw.treePool.getStats().activeInstances > 0 &&
    __aw.bossSys.bosses.every(b => !b.root.visible));
  assert.deepEqual(errors, []);
  console.log('PASS forest entry, all five arenas and return to the village');
} finally {
  await browser.close();
}
