// node play.mjs --no-open --no-watch, then node scripts/test_metro_browser.mjs [url] [playwright-core/index.mjs]
import assert from 'node:assert/strict';
import { pathToFileURL } from 'node:url';
const { chromium } = await import(process.argv[3] ? pathToFileURL(process.argv[3]).href : 'playwright-core');
const browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--enable-unsafe-swiftshader'] });
try {
  const page = await browser.newPage({ viewport: { width: 960, height: 540 } });
  page.setDefaultTimeout(105000);
  await page.addInitScript(() => localStorage.setItem('aw_settings', JSON.stringify({
    preset: 0, dens: .04, res: 1, view: 0, shadow: 0, aa: 0, bloom: 0, charId: 'kaito-proc', _v: 15,
  })));
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  page.on('console', m => {
    if (/Shader Error|city_metropolis.*failed/.test(m.text())) { errors.push(m.text()); console.error(m.text().slice(0, 650)); }
  });
  const shot = async name => {
    if (process.env.QA_DIR) await page.screenshot({path: process.env.QA_DIR + '/' + name + '.png'});
  };
  await page.goto(process.argv[2] ?? 'http://localhost:4400/?watch=0', { waitUntil: 'domcontentloaded' });
  await page.waitForSelector('#loading', { state: 'hidden' });
  assert.deepEqual(errors, []);
  await page.focus('#startBtn');
  await page.keyboard.press('Enter');
  await page.waitForFunction(() => window.__aw.G.run);
  await page.keyboard.press('Tab');
  await page.waitForFunction(() => window.__aw.storySys.getState().step === 'meet_ayaka');
  const door = await page.evaluate(() => {
    const { metroCity, teleport, CAM } = window.__aw;
    const { x, z, name } = metroCity.towers.find(t => t.floors === 2 && t.brand.isHero).doors[1];
    teleport(x, z + 2);
    CAM.yaw = 0;
    CAM.pitch = 0.14;
    const other = metroCity.entrances.find(d => d.x === x && d.side === -1);
    return { x, z, name, center: (z + other.z) / 2 };
  });
  const prompt = page.locator('#doorPrompt.show');
  await prompt.waitFor();
  assert.ok((await prompt.textContent()).includes('Open Door · ' + door.name));
  console.log('At entrance:', door);
  await shot('metro-outside');
  await page.keyboard.down('w');
  await page.waitForFunction(z => window.__aw.P.pos.z < z + 0.65, door.z);
  await page.keyboard.up('w');
  assert.ok(await page.evaluate(z => window.__aw.P.pos.z > z + 0.5, door.z));
  await page.keyboard.press('e');
  await page.waitForFunction(z => window.__aw.metroCity.entrances.some(d => d.z === z && d.progress === 1), door.z);
  await shot('metro-open');
  await page.keyboard.down('w');
  await page.waitForFunction(z => window.__aw.P.pos.z < z - 6, door.z);
  await page.keyboard.up('w');
  await page.keyboard.press('f');
  await page.waitForFunction(() => window.__aw.CAM.dist < 5.3);
  const status = await page.evaluate(() => {
    const { P, metroCity, CAM } = window.__aw;
    return [metroCity.isIndoor(P.pos), P.flying, CAM.distT];
  });
  assert.deepEqual(status, [true, false, 4.4]);
  await shot('metro-inside');
  await page.keyboard.down('s');
  await page.waitForFunction(z => window.__aw.P.pos.z > z + 0.8, door.z);
  await page.keyboard.up('s');
  await prompt.click();
  await page.waitForFunction(() => document.querySelector('#doorPrompt.show')?.textContent.includes('Open Door'));
  const place = async (dx, dz, level, yaw = 0, pitch = 0.14) => {
    await page.evaluate(({ x, z, y, yaw, pitch }) => {
      const { teleport, CAM } = window.__aw;
      teleport(x, z, y);
      CAM.yaw = yaw;
      CAM.pitch = pitch;
    }, { x: door.x + dx, z: door.center + dz, y: 2.085 + level * 4.8, yaw, pitch });
    await page.waitForTimeout(420);
  };
  async function walk(key, check, destination) {
    await page.keyboard.down(key);
    try { await page.waitForFunction(check, destination, { timeout: 45000 }); }
    finally { await page.keyboard.up(key); }
  }
  await place(-6.4, 7.5, 0);
  await shot('metro-stairs');
  await walk('w', z => window.__aw.P.pos.z < z, door.center - 6.3);
  assert.ok(await page.evaluate(() => window.__aw.P.pos.y > 6.8));
  await shot('metro-upstairs');
  await walk('s', z => window.__aw.P.pos.z > z, door.center + 6.1);
  assert.ok(await page.evaluate(() => window.__aw.P.pos.y < 2.2));
  console.log('PASS: climb and descend both flights');
  await place(2, 0, 0, -Math.PI / 2, 0.05);
  const waitPrompt = text => page.waitForFunction(s => document.querySelector('#doorPrompt.show')?.textContent.includes(s), text, { timeout: 45000 });
  await waitPrompt('Call Elevator');
  await shot('metro-lift');
  await page.keyboard.press('e');
  await walk('w', x => window.__aw.P.pos.x > x, door.x + 6.05);
  await waitPrompt('Go up to Floor 2');
  await shot('metro-cabin');
  await page.keyboard.press('e');
  await waitPrompt('Go down to Floor 1');
  assert.ok(await page.evaluate(() => window.__aw.P.pos.y > 6.8));
  await walk('s', x => window.__aw.P.pos.x < x, door.x + 2.7);
  await page.waitForTimeout(320);
  assert.ok(await page.evaluate(() => window.__aw.P.pos.y > 6.8));
  await walk('w', x => window.__aw.P.pos.x > x, door.x + 6.02);
  await waitPrompt('Go down to Floor 1');
  await page.keyboard.press('e');
  await waitPrompt('Go up to Floor 2');
  assert.ok(await page.evaluate(() => window.__aw.P.pos.y < 2.2));
  await walk('s', x => window.__aw.P.pos.x < x, door.x + 2.7);
  console.log('PASS: call, board, ride upstairs, exit, board and ride downstairs');
  const highRise = await page.evaluate(() => {
    const { metroCity: m, teleport, P, CAM } = window.__aw;
    const tower = m.towers.find(t => t.floors === 26 && t.brand.category === 'tech');
    const x = m.root.position.x + tower.x, z = m.root.position.z + tower.z;
    const base = m.restoreFloor(x + 2.7, z, 1);
    teleport(x + 2.7, z, base);
    CAM.yaw = -Math.PI / 2;
    m.interact(P.pos);
    m.update(.6, 0, P.pos);
    teleport(x + 6, z, base);
    return { x, base };
  });
  await waitPrompt('Select Floor');
  await page.keyboard.press('e');
  const panel = page.locator('#liftPanel[open]');
  await panel.waitFor();
  assert.equal(await panel.locator('#liftGrid button').count(), 26);
  await shot('metro-panel');
  await page.keyboard.press('Escape');
  await panel.waitFor({ state: 'hidden' });
  await page.keyboard.press('e');
  await panel.waitFor();
  await page.keyboard.press('1');
  await page.keyboard.press('4');
  await page.keyboard.press('Enter');
  const arrive = floor => page.waitForFunction(f => {
    const { metroCity: m, P } = window.__aw;
    return m.liftPanelAt(P.pos)?.current === f;
  }, floor);
  await arrive(14);
  await walk('s', x => window.__aw.P.pos.x < x, highRise.x + 3);
  const cp = await page.evaluate(() => {
    const { metroCity: m, P, CAM } = window.__aw;
    CAM.yaw = Math.PI / 2;
    return { ...m.checkpoint(P.pos), y: P.pos.y, inside: m.isIndoor(P.pos), cabin: m.inLift(P.pos) };
  });
  assert.ok(cp.inside && !cp.cabin && cp.storey === 14 && Math.abs(cp.y - highRise.base - 55) < .1);
  await shot('metro-14');
  await walk('s', x => window.__aw.P.pos.x > x, highRise.x + 5.5);
  await waitPrompt('Select Floor');
  await page.keyboard.press('e');
  await panel.locator('button[value="5"]').click();
  await arrive(5);
  console.log('PASS: 26 stops, cancel, keyboard to 14, walk out and back, click to 5');
  await page.reload({ waitUntil: 'domcontentloaded' });
  await page.waitForSelector('#loading', { state: 'hidden' });
  assert.equal(await page.evaluate(() => JSON.parse(localStorage.aw_adventure).player.storey), 5);
  await page.click('#startBtn');
  await page.waitForFunction(() => window.__aw.G.run);
  const restored = await page.evaluate(() => {
    const { metroCity: m, P } = window.__aw;
    return [m.checkpoint(P.pos)?.storey, m.isIndoor(P.pos), m.inLift(P.pos)];
  });
  assert.deepEqual(restored, [5, true, false]);
  console.log('PASS: resumed safely in the 5F lobby after a browser reload');
  if (process.env.QA_DIR) {
    await place(0, door.z - door.center + 2, 0);
    await page.evaluate(() => {
      const { CAM, S } = window.__aw;
      CAM.yaw = 0.46;
      CAM.pitch = 0.04;
      S.time = 22;
      S.auto = true;
    });
    await page.waitForFunction(() => window.__aw.S.time > 22.05);
    await shot('metro-night');
    await page.evaluate(({ x, z }) => {
      const { teleport, CAM } = window.__aw;
      teleport(x, z - 10);
      CAM.yaw = -1;
      CAM.pitch = 0.18;
    }, door);
    await page.waitForFunction(() => window.__aw.CAM.dist < 4.6);
    await shot('metro-lounge');
    // Inspect the primary upstairs bay of each venue without interfering with a user's save.
    for (const [index, type] of ['cafe', 'bookstore', 'hotel', 'gallery'].entries()) {
      const point = await page.evaluate(type => {
        const { metroCity, teleport, CAM, S } = window.__aw;
        S.time = 11;
        const d = metroCity.towers.find(t => t.brand.category === type && t.floors > 1).doors[0];
        const y = metroCity.restoreFloor(d.x, d.z + 1, 2);
        let edge = 0;
        while (metroCity.floorAt(d.x + edge, d.z + 1) != null) edge += 0.1;
        const x = d.x + (edge + 2.95) / 2;
        teleport(x, d.z + 9, y);
        CAM.yaw = 0; CAM.pitch = 0.18;
        return { name: metroCity.shopAt(window.__aw.P.pos), y };
      }, type);
      assert.ok(point.name && point.y > 6.8);
      await page.waitForTimeout(750);
      await shot('metro-venue-' + index);
    }
  }
  assert.deepEqual(errors, []);
  console.log('PASS: closed door, E, entry, indoor camera, flight lock, exit and click to close');
} finally {
  await browser.close();
}
