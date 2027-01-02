// Run against node play.mjs --no-open. Optional QA_DIR saves a landscape view.
import assert from 'node:assert/strict';
import { writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { chromium } from 'playwright-core';

const browser = await chromium.launch({ channel:'chrome', headless:true });
try {
  const page = await browser.newPage({ viewport: { width:1280, height:720 } });
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.goto(process.argv[2] || 'http://localhost:4400/?test&watch=0', {waitUntil:'domcontentloaded'});
  await page.waitForFunction(() => window.__aw?.realmPortals);
  // The meadow borrows the overworld grass meshes when its vegetation loads.
  await page.evaluate(() => { window.__aw.G.run = true; });
  await page.waitForFunction(() => window.__aw.isGrassUpgraded(), null, {timeout:90000});
  await page.evaluate(() => { window.__aw.enterRealm('meadow'); });
  await page.waitForFunction(() => {
    const a = window.__aw;
    return a.scene.getObjectByName('SacredTree_leaves') &&
      a.scene.getObjectByName('HighlandMist') &&
      a.realmPortals.getStats().byRealm.meadow.groundCover.blades > 0 &&
      Math.abs(a.scene.fog.far - 1200) < 2;
  }, null, {timeout:60000});
  const report = await page.evaluate(async () => {
    const THREE = await import('three');
    const a = window.__aw;
    const r = a.realmPortals.realms.find(o => o.def.id === 'meadow');
    const hills = r.realmGroup.getObjectByName('DruidHills');
    const {centerX,centerZ,floorY} = r.def;
    const mat = new THREE.Matrix4(), p = new THREE.Vector3();
    const samples = [];
    for (let i = 0; i < hills.count; i++) {
      hills.getMatrixAt(i,mat);
      const ray = new THREE.Raycaster(new THREE.Vector3(),new THREE.Vector3(0,-1,0));
      for (const [u,v] of [[0,0],[-0.065,-0.18],[0.05,0.08]]) {
        p.set(u,0,v).applyMatrix4(mat);
        ray.ray.origin.set(p.x + centerX, floorY + 240, p.z + centerZ);
        const hit = ray.intersectObject(hills,false)[0].point;
        const floor = r.floorAt(hit.x,hit.z);
        samples.push(Math.abs(floor - hit.y));
      }
    }
    const stats = r.getStats();
    a.exitRealm({silent:true});
    const hidden = !r.realmGroup.visible;
    a.enterRealm('meadow');
    r.update(0.016,2,a.P.pos,true);
    return {samples, hidden, treeCount:stats.treeCount, treeSpecies:stats.treeSpecies,
      drawEstimate:stats.drawEstimate, cover:stats.groundCover,
      peaks:['CloudyMountain','RiverScroll'].map(name => r.realmGroup.getObjectByName(name).count),
      requests:performance.getEntriesByType('resource').filter(e => e.name.endsWith('/hills/meadow.glb')).length};
  });
  console.log(report);
  assert.equal(report.samples.length, 12);
  assert.ok(report.samples.every(delta => delta < 0.01));
  assert.ok(report.hidden && report.requests === 1 && report.drawEstimate <= 75);
  assert.ok(report.peaks.every(n => n > 0) && report.treeCount > 650);
  assert.ok(Object.values(report.treeSpecies).every(count => count > 0));
  assert.ok(Object.values(report.cover).every(count => count > 0));
  if (process.env.QA_DIR) {
    const jpeg = await page.evaluate(() => {
      const {scene,renderer,camera,realmPortals} = window.__aw;
      const cam = camera.clone(), r = realmPortals.realms.find(o => o.def.id === 'meadow');
      const center = r.realmGroup.position;
      cam.position.copy(center);
      cam.position.x -= 49;
      cam.position.z += 98;
      cam.position.y += 36;
      cam.lookAt(center.x+17,center.y+22,center.z-104);
      cam.fov = 49;
      cam.updateProjectionMatrix();
      r.update(0.016, 11, cam.position, true);
      renderer.setPixelRatio(1);
      renderer.setSize(1536,864,false);
      renderer.render(scene,cam);
      return renderer.domElement.toDataURL('image/jpeg',0.94).split(',')[1];
    });
    await writeFile(join(process.env.QA_DIR,'meadow-hills.jpg'),Buffer.from(jpeg,'base64'));
  }
  assert.deepEqual(errors, []);
  console.log('PASS meadow GLBs, ground/mesh agreement, vegetation, exit and re-entry');
} finally {
  await browser.close();
}
