// Run against node play.mjs --no-open. Uses a fresh Chrome context, never a player's profile.
// node scripts/test_adventure_browser.mjs [URL] [path/to/playwright-core/index.mjs]
import assert from 'node:assert/strict';
import { pathToFileURL } from 'node:url';
import { createAdventure } from '../src/world/adventure.js';

const { chromium } = await import(process.argv[3] ? pathToFileURL(process.argv[3]).href : 'playwright-core');
const url = process.argv[2] ?? 'http://localhost:4400/?watch=0';
const browser = await chromium.launch({ channel: 'chrome', headless: true });
try {
  const page = await browser.newPage({ viewport: { width: 876, height: 434 } });
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  page.on('request', req => {
    if (/^https?:/.test(req.url()) && new URL(req.url()).origin !== new URL(url).origin)
      errors.push('External request: ' + req.url());
  });
  const shot = async name => {
    if (process.env.QA_DIR) await page.screenshot({path: process.env.QA_DIR + '/' + name + '.png'});
  };
  const action = key => page.locator('[data-act="' + key + '"]').first().click();
  const save = () => page.evaluate(() => JSON.parse(localStorage.aw_adventure));
  const sites = createAdventure({ groundY: () => 0 }).sites;
  const bloom = sites.find(s => s.id === 'bloom');
  const tide = sites.find(s => s.id === 'tide');
  await page.goto(url, { waitUntil: 'domcontentloaded' });
  await page.waitForSelector('#loading', { state: 'hidden' });
  const grass = await page.evaluate(() => {
    const {chunks,S,applyS} = window.__aw;
    const batches = [...chunks.values()].flatMap(c => c.userData.dec.filter(d=>d.grass));
    const old = S.dens;
    const set = value => { S.dens=value; applyS('dens'); };
    set(0);
    const hidden = batches.every(d=>d.im.count===0);
    set(1);
    const valid = batches.every(({im,n}) => im.isInstancedMesh && im.count===n &&
      im.geometry.attributes.uv && im.material.map?.image.width && im.material.alphaTest>0 &&
      im.instanceMatrix.array.every(Number.isFinite));
    set(old);
    return {hidden,valid, sources:[...new Set(batches.filter(d=>d.im.visible).map(d=>d.im.userData.source))].sort()};
  });
  assert.deepEqual(grass,{hidden:true,valid:true,sources:['grass.glb','simple_grass_chunks.glb']});
  assert.equal(await page.locator('#startBtn').textContent(), 'Start Journey');
  await page.click('#showControls');
  await page.keyboard.press('Escape');
  await page.focus('#startBtn');
  await page.keyboard.press('Enter');
  await page.waitForFunction(() => window.__aw.G.run);
  await page.keyboard.press('Tab');
  await page.waitForFunction(() => window.__aw.storySys.getState().step === 'meet_ayaka');
  const approach = { x: bloom.x - 2, z: bloom.z };
  await page.evaluate(({x,z}) => window.__aw.teleport(x,z), approach);
  await page.waitForSelector('#sealPrompt:visible');
  await shot('hud');
  assert.ok(await page.evaluate(() => {
    const rect = sel => document.querySelector(sel).getBoundingClientRect();
    return rect('.panel').right < rect('#skills').left;
  }), 'Health and skills overlap');
  await page.keyboard.press('e');
  await page.keyboard.press('n');
  await page.waitForSelector('#atlas[open]');
  assert.ok((await page.innerText('#atlas')).includes(bloom.lore));
  assert.match(await page.innerText('.story-line'), /Ayaka/);
  await shot('journal');
  await action('talents');
  await action('rank-0');
  await action('save');
  assert.deepEqual((await save()).extra.ranks, [1,0,0]);
  await shot('talents');
  await page.keyboard.press('m');
  const box = await page.locator('#worldMapCanvas').boundingBox();
  const x = box.x + box.width * (720 + tide.x) / 1440;
  const y = box.y + box.height * (720 + tide.z) / 1440;
  await page.mouse.move(x,y);
  assert.ok((await page.innerText('#worldMapTooltip')).includes(tide.name));
  await page.mouse.click(x,y);
  assert.equal((await save()).extra.tracked, 'tide');
  await shot('map');
  await page.reload({ waitUntil: 'domcontentloaded' });
  await page.waitForSelector('#loading', { state: 'hidden' });
  assert.equal(await page.innerText('#startBtn').then(s=>s.toLowerCase()), 'continue journey');
  await page.click('#freshStart');
  await page.keyboard.press('Escape');
  await page.click('#startBtn');
  await page.waitForFunction(() => window.__aw.G.run && document.querySelector('#guide').innerText.toLowerCase().includes('ocean current'));
  const restored = await page.evaluate(() => {
    const { P, G, storySys } = window.__aw;
    return [P.lvl, G.crystals, Math.round(P.pos.x), Math.round(P.pos.z), storySys.getState().step];
  });
  assert.deepEqual(restored, [2, 2, approach.x, approach.z, 'meet_ayaka']);
  await page.keyboard.press('n');
  await action('bag');
  assert.match(await page.innerText('#atlas'), /\+3 ATK/);
  assert.deepEqual(errors, []);
  console.log('PASS title, first seal, compact HUD, journal, talent, map hover + tracking, save and resume');
} finally {
  await browser.close();
}
