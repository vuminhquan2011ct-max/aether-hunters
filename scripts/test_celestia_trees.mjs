// Run against node play.mjs --no-open. Optional QA_DIR saves views of the groves.
import assert from 'node:assert/strict';
import { writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { chromium } from 'playwright-core';
import { CELESTIA_ISLANDS } from '../src/world/realm_celestia.js';

const browser = await chromium.launch({ channel: 'chrome', headless: true });
try {
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  page.setDefaultTimeout(90000);
  await page.goto(process.argv[2] || 'http://localhost:4400/?test&watch=0', { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => window.__aetherBooted);
  await page.evaluate(() => {
    const a = window.__aw;
    a.G.run = true;
    a.enterCelestia();
  });
  await page.waitForFunction(() => {
    const group = window.__aw.scene.getObjectByName('CelestiaGroves');
    return ['forest_oak', 'forest_ancient', 'forest_banyan', 'pine_tree'].every(name =>
      group.getObjectByName(name + '_bark') && group.getObjectByName(name + '_distant')?.count);
  });
  const report = await page.evaluate(islands => {
    const a = window.__aw, r = a.realmPortals.realms.find(r => r.def.id === 'celestia');
    const { centerX, centerZ, floorY } = r.def;
    const group = r.realmGroup.getObjectByName('CelestiaGroves');
    const matrix = a.camera.matrix.clone();
    const counts = Object.fromEntries(islands.map(i => [i.id, 0]));
    const stats = r.getStats();
    let close = 0, far = 0;
    r.update(0.016, 1, r.spawnPos, true);
    for (const mesh of group.children) {
      const detailed = mesh.name.endsWith('_bark');
      if (!detailed && !mesh.name.endsWith('_distant')) continue;
      for (let index = 0; index < mesh.count; index++) {
        mesh.getMatrixAt(index, matrix);
        const [x, y, z] = matrix.elements.slice(12, 15);
        const island = islands.find(i => Math.hypot(x - i.cx, z - i.cz) <= i.r - 11);
        if (!island) throw Error('Tree outside island ' + [x, z]);
        counts[island.id]++;
        const ground = r.floorAt(centerX + x, centerZ + z);
        const burial = ground - floorY - y;
        if (!(burial > 0 && burial < 2.5)) throw Error('Bad root height ' + [x, y, z, ground]);
        const probe = { x: centerX + x, y: ground, z: centerZ + z };
        if (!r.collide(probe) || Math.hypot(probe.x - centerX - x, probe.z - centerZ - z) < 0.45)
          throw Error('Missing trunk collision ' + [x, z]);
        if (detailed) close++;
        else far++;
      }
    }
    a.exitRealm({ silent: true });
    r.update(0.016, 2, r.ascent.dock, false);
    const onDock = r.portalGroup.getObjectByName(group.name) === group && group.parent.visible &&
      group.children.some(m => m.name.endsWith('_bark') && m.count);
    a.enterCelestia();
    const sameGroup = r.realmGroup.getObjectByName(group.name) === group;
    return { counts, close, far, onDock, sameGroup, models: stats.modelTreeCount, draws: stats.drawEstimate };
  }, CELESTIA_ISLANDS);
  console.log(report);
  assert.ok(report.onDock && report.sameGroup);
  assert.ok(report.close > 0 && report.far > 0 && report.close + report.far === report.models);
  assert.ok(Object.values(report.counts).every(n => n > 0));
  assert.ok(report.draws <= 75);
  if (process.env.QA_DIR) {
    await page.waitForFunction(() => window.__aw.scene.fog.far > 1160);
    for (const [name, pose] of Object.entries({
      plaza: [0, 6, 36, 0, 12, -55],
      south: [0, 10, 637, 0, 15, 535],
      bridge: [215, 41, 46, 412, 9, -31],
      sky: [80, 235, 404, 0, 0, -55],
    })) {
      const jpeg = await page.evaluate(([x, y, z, tx, ty, tz]) => {
        const { renderer, realmPortals, camera, scene } = window.__aw;
        const r = realmPortals.realms.find(r => r.def.id === 'celestia');
        const { centerX, centerZ, floorY } = r.def;
        const cam = camera.clone();
        cam.position.set(centerX + x, floorY + y, centerZ + z);
        cam.lookAt(centerX + tx, floorY + ty, centerZ + tz);
        cam.fov = 60;
        cam.updateProjectionMatrix();
        r.update(0.016, 3, cam.position, true);
        renderer.setPixelRatio(1);
        renderer.setSize(1280, 720, false);
        renderer.render(scene, cam);
        return renderer.domElement.toDataURL('image/jpeg', 0.94).split(',')[1];
      }, pose);
      await writeFile(join(process.env.QA_DIR, 'celestia-' + name + '.jpg'), Buffer.from(jpeg, 'base64'));
    }
  }
  assert.deepEqual(errors, []);
  console.log('PASS Celestia GLBs, island placement, collisions, dock and re-entry');
} finally {
  await browser.close();
}
