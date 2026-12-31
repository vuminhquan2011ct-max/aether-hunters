// Optional benchmark. Start the production server first and provide the URL.
// Uses the installed Chrome with a fresh profile and playwright-core.
import assert from 'node:assert/strict';
import { chromium } from 'playwright-core';

const url = process.argv[2] || 'http://127.0.0.1:4400/';
const browser = await chromium.launch({ channel: 'chrome', headless: true });
try {
  const page = await browser.newPage({viewport:{width:1280,height:720}});
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  page.on('console', m => { if (m.type() === 'error') errors.push(m.text().slice(0, 250)); });
  await page.addInitScript(() => {
    let seed = 1543;
    Math.random = () => ((seed = (Math.imul(1664525, seed) + 1013904223) >>> 0) / 4294967296);
  });
  await page.goto(url, {waitUntil:'domcontentloaded',timeout:90000});
  await page.waitForFunction(() => window.__aetherBooted, null, {timeout:60000});
  const t0 = Date.now();
  await page.evaluate(() => document.querySelector('#startBtn').click());
  await page.keyboard.press('Tab');
  await page.waitForFunction(() => document.querySelector('#worldWarmup')?.hidden !== false &&
    window.__aw.getRealismStats().sceneCalls > 0, null, {timeout:60000});
  console.log('First world frame (ms)', Date.now()-t0);
  await page.waitForFunction(() => window.__aw.treePool && window.__aw.isGrassUpgraded(), null, {timeout:90000});
  await page.waitForTimeout(5000);
  async function sample(label, ms) {
    const result = await page.evaluate(duration => new Promise(resolve => {
      const {renderer, P} = window.__aw;
      const times = [], calls = [], triangles = [];
      const startPos = P.pos.clone();
      let first, prev;
      function tick(t) {
        first ??= t;
        if (prev != null) {
          times.push(t-prev);
          calls.push(renderer.info.render.calls);
          triangles.push(renderer.info.render.triangles);
        }
        prev = t;
        if (t-first < duration) return requestAnimationFrame(tick);
        const percentile = (arr, p) => arr.sort((a,b) => a-b)[Math.floor(arr.length*p)];
        resolve({
          fps:+(times.length*1000/(t-first)).toFixed(1),
          p95ms:+percentile(times, 0.95).toFixed(1),
          longestMs:+times.at(-1).toFixed(1),
          calls:percentile(calls, 0.5), triangles:percentile(triangles, 0.5),
          sceneWidth:window.__aw.getRealismStats().sceneWidth, outputWidth:renderer.domElement.width,
          distance:+P.pos.distanceTo(startPos).toFixed(2),
        });
      }
      requestAnimationFrame(tick);
    }), ms);
    console.log(label, result);
    assert.ok(result.calls > 0 && result.triangles > 10000);
    return result;
  }
  await sample('Spawn', 8000);
  await page.keyboard.down('w');
  const walk = await sample('Moving', 6000);
  await page.keyboard.up('w');
  assert.ok(walk.distance > 1, 'Character did not move');
  assert.deepEqual(errors, []);
} finally {
  await browser.close();
}
