// node scripts/test_starweave.mjs [http://localhost:4400/?watch=0]
import assert from 'node:assert/strict';
import { CHARTS, createTrace } from '../src/world/starweave.js';

const solutions = [];
for (const chart of CHARTS) {
  const trace = createTrace(chart);
  const start = trace.head();
  assert.equal(trace.move(-1), false);
  assert.equal(trace.move(start), false);
  assert.ok(trace.move(trace.choices()[0]));
  assert.equal(trace.move(start), false, 'A thread cannot be used backwards twice');
  trace.undo();
  assert.deepEqual(trace.path, [start]);
  assert.equal(trace.used.size, 0);
  for (let i = 0; i < chart.threads.length; i++) {
    const hint = trace.hint();
    assert.equal(hint.undone, 0);
    assert.ok(trace.move(hint.next));
  }
  assert.ok(trace.complete);
  assert.equal(trace.hint(), null);
  solutions.push(trace.path.slice());
}
const lotus = createTrace(CHARTS[1]);
for (const v of [1,2,3,0,8]) assert.ok(lotus.move(v));
assert.deepEqual(lotus.choices(), []);
assert.equal(lotus.complete, false);
const hint = lotus.hint();
assert.equal(hint.undone, 1);
assert.deepEqual(lotus.path, [0,1,2,3,0]);
assert.notEqual(hint.next, 8);
console.log('PASS all charts, reverse-edge rejection, undo, hints and dead-end recovery');

if (!process.argv[2]) process.exit(0);
const { chromium } = await import('playwright-core');
const browser = await chromium.launch({channel:'chrome',headless:true});
try {
  const page = await browser.newPage({viewport:{width:1100,height:640},hasTouch:true});
  page.setDefaultTimeout(60000);
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  page.on('response', r => { if (r.status() >= 400) errors.push(r.url()); });
  const star = i => page.locator(`[data-star="${i}"]`);
  const click = s => page.locator(s).click();
  const key = code => page.keyboard.press(code);
  const saved = () => page.evaluate(() => JSON.parse(localStorage.getItem('aw_starweave')));
  const count = () => page.locator('.sw-threads .lit').count();
  const ready = () => page.waitForSelector('#loading', {state:'hidden'});
  const shot = async name => {
    if (!process.env.QA_DIR) return;
    await page.waitForTimeout(1350);
    await page.screenshot({path:process.env.QA_DIR+'/'+name+'.jpg',quality:92});
  };
  await page.addInitScript(() => {
    localStorage.setItem('aw_settings',JSON.stringify({preset:0,res:.7,aa:0,dens:.35,shadow:0,view:2}));
  });
  await page.goto(process.argv[2],{waitUntil:'domcontentloaded'});
  await ready();
  await click('#weaveNow');
  await shot('starweave');
  await star(3).click();
  assert.equal(await count(),0);
  await key('h');
  assert.ok(await star(1).evaluate(b => b.classList.contains('hint')));
  await star(1).tap();
  assert.equal(await count(),1);
  await key('z');
  assert.equal(await count(),0);
  await star(1).press('Enter');
  assert.equal(await count(),1);
  assert.equal(await page.evaluate(()=>window.__aw.G.run),false);
  await key('r');
  assert.equal(await count(),0);
  for (const [i,v] of solutions[0].entries()) {
    const b = await star(v).boundingBox();
    await page.mouse.move(b.x+b.width/2,b.y+b.height/2,{steps:12});
    if (i === 0) await page.mouse.down();
  }
  await page.mouse.up();
  assert.deepEqual(await saved(),{unlocked:1,equipped:0});
  await shot('starweave-won');
  await click('[data-sw="next"]');
  await star(8).click();
  assert.match(await page.innerText('#swRule'), /Dead end/);
  await click('[data-sw="hint"]');
  assert.equal(await count(),0);
  assert.match(await page.innerText('#swRule'), /Undid 1 step/);
  for (let i=1; i<solutions.length; i++) {
    for (const v of solutions[i].slice(1)) await star(v).click();
    assert.deepEqual(await saved(),{unlocked:i+1,equipped:i});
    if (i===3) await shot('starweave-crane');
    if (i<solutions.length-1) await click('[data-sw="next"]');
  }
  await click('.sw-looks');
  await click('[data-dye="1"]');
  await key('Escape');
  assert.equal(await page.evaluate(()=>localStorage.getItem('aw_adventure')),null);
  await page.reload({waitUntil:'domcontentloaded'});
  await ready();
  assert.match(await page.innerText('#weaveNow'), /5\/5.*Peach Blossom/);
  await click('#startBtn');
  await key('Tab');
  await page.waitForFunction(() => window.__aw.scene.getObjectByName('Starwing')?.visible);
  await click('#awExpLauncher');
  await click('[data-exp="weave"]');
  const time = () => page.evaluate(() => window.__aw.G.time);
  const before = await time();
  for (const k of ['m','p','i','o','n','h','w','Space','Enter']) {
    await key(k);
    assert.ok(await page.isVisible('#starweave[open]'), 'Unexpected close on ' + k);
  }
  assert.equal(await time(),before);
  await click('.sw-looks');
  await click('[data-dye="off"]');
  await key('Escape');
  await page.waitForFunction(t => {
    const {G,scene} = window.__aw;
    return G.time > t && !scene.getObjectByName('Starwing').visible;
  },before);
  assert.deepEqual(await saved(),{unlocked:5,equipped:null});
  assert.deepEqual(errors,[]);
  console.log('PASS touch, drag, keyboard, 5 unlocks, reload, in-game pause, companion and hide');
} finally {
  await browser.close();
}
