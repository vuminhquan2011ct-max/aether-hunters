// node scripts/test_parkour_browser.mjs [http://localhost:4400/?watch=0]
import assert from 'node:assert/strict';
import { chromium } from 'playwright-core';
import { pathToFileURL } from 'node:url';

const integrated=!!process.argv[2];
const browser=await chromium.launch({channel:'chrome',headless:true});
try{
  const p=await browser.newPage({viewport:{width:1280,height:720},hasTouch:true});
  p.setDefaultTimeout(30000);
  const errors=[];
  p.on('pageerror',e=>{console.error(e);errors.push(e.message);});
  const shot=async name=>{
    if(!process.env.QA_DIR)return;
    await p.waitForTimeout(450);
    await p.screenshot({path:process.env.QA_DIR+'/pk-'+name+'.png'});
  };
  const click=s=>p.locator(s).click();
  const key=code=>p.keyboard.press(code);
  const active=()=>p.locator('#skyParkour').getAttribute('data-mode');
  const load=async()=>{
    await p.goto(process.argv[2]||pathToFileURL('dist/Sky-Parkour.html').href,{waitUntil:'domcontentloaded'});
    if(integrated){
      await p.waitForFunction(()=>window.__aetherBooted || document.querySelector('#loading')?.innerText.includes('initialization error'));
      assert.ok(await p.evaluate(()=>window.__aetherBooted));
      await p.waitForSelector('#loading',{state:'hidden'});
      await shot('rpg');
      await click('#parkourNow');
    }
    await p.waitForSelector('#skyParkour[open]');
  };
  await load();
  await shot('title');
  await click('[data-route="2"]');
  await shot('moon');
  await click('[data-route="1"]');
  await shot('dusk');
  await click('[data-route="0"]');
  await click('[data-do=start]');
  await shot('first');
  await p.keyboard.down('w');
  await key('Space');
  await p.waitForFunction(()=>document.querySelector('.pk-step').textContent==='Bệ 1 / 144',null,{timeout:12000});
  await p.keyboard.up('w');
  await key('r');
  await key('Escape');
  assert.equal(await active(),'pause');
  await shot('pause');
  await click('.pk-panel [data-do=resume]');
  await p.keyboard.down('a');
  await p.waitForFunction(()=>Number(document.querySelector('.pk-falls').textContent)>=2);
  await p.keyboard.up('a');
  await key('Escape');
  await click('.pk-panel [data-do=select]');
  if(integrated){
    await key('Escape');
    assert.equal(await p.evaluate(()=>window.__aw.G.run),false);
    await click('#startBtn');
    await key('Tab');
    await click('#awExpLauncher');
    await click('[data-exp=parkour]');
    await p.waitForSelector('#skyParkour[open]');
    await shot('expand');
    assert.equal(await p.evaluate(()=>window.__aw.G.run),true);
    const t=await p.evaluate(()=>window.__aw.G.time);
    await click('[data-do=start]');
    await key('Space');
    await key('Escape');
    assert.equal(await p.evaluate(()=>window.__aw.G.time),t);
    await click('.pk-panel [data-do=leave]');
    await p.waitForFunction(old=>window.__aw.G.time>old,t);
  }else{
    await p.evaluate(()=>{
      localStorage.setItem('aw_parkour_dusk',JSON.stringify({gate:99,seconds:144,falls:6}));
      localStorage.setItem('aw_parkour_moon',JSON.stringify({gate:300,seconds:554,best:554}));
    });
    await p.reload();
    await click('[data-route="1"]');
    await click('[data-do=start]');
    assert.equal(await p.innerText('.pk-step'),'Bệ 99 / 216');
    await shot('middle');
    await key('Escape');
    await click('.pk-panel [data-do=select]');
    await click('[data-route="2"]');
    await click('[data-do=start]');
    await shot('city');
    await p.keyboard.down('w');
    await p.waitForFunction(()=>document.querySelector('.pk-step').textContent.includes('1 / 5'));
    await p.keyboard.up('w');
    await key('Escape');
    await click('.pk-panel [data-do=select]');
    await click('[data-do=reset]');
    await click('[data-do=fresh]');
    assert.equal(await p.innerText('.pk-step'),'Bệ 0 / 300');
    await shot('night');
    await key('Escape');
    await click('.pk-panel [data-do=select]');
    await p.setViewportSize({width:390,height:844});
    await shot('mobile');
    await click('[data-do=start]');
    await shot('touch');
    await p.locator('.pk-jump').tap();
    await p.waitForFunction(()=>document.querySelector('.pk-alt').textContent==='2 m');
    await p.setViewportSize({width:740,height:375});
    await shot('landscape');
  }
  assert.deepEqual(errors,[]);
  console.log('PASS',integrated?'RPG title, Expand, freeze and return':'Offline, resume, city and reset','+ jump, retry, pause and fall');
}finally{await browser.close();}
