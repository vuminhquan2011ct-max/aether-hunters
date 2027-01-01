// Run with the local game server and playwright-core installed.
import assert from 'node:assert/strict';
import { chromium } from 'playwright-core';

const browser = await chromium.launch({ channel:'chrome', headless:true });
try {
  const page = await browser.newPage({viewport:{width:960,height:540}});
  page.setDefaultTimeout(120000);
  const errors = [];
  page.on('pageerror', e=>errors.push(e.message));
  page.on('console', m=>{
    if(m.type()==='error'||/GL_INVALID|INVALID_FRAMEBUFFER|context lost/i.test(m.text()))
      errors.push(m.text().slice(0,500));
  });
  await page.addInitScript(()=>{
    if(!sessionStorage.seeded){
      sessionStorage.seeded='yes';
      localStorage.aw_settings=JSON.stringify({
        _v:17,preset:1,res:1,aa:4,shadow:4,view:2,dens:.65,bloom:.16,dyn:true,audioVol:.35,
      });
    }
  });
  await page.goto(process.argv[2]||'http://localhost:4400/',{waitUntil:'domcontentloaded'});
  const boot=()=>page.waitForFunction(()=>window.__aetherBooted);
  const settings=()=>page.evaluate(()=>['preset','aa','res','shadow','view','dens','audioVol'].map(
    key=>Number(document.getElementById('opt_'+key).value)));
  async function change(key,value){
    const result=await page.evaluate(async ([key,value])=>{
      const el=document.getElementById('opt_'+key);
      if(el.tagName==='BUTTON')el.click();
      else {
        el.value=value;
        el.dispatchEvent(new Event(el.tagName==='SELECT'?'change':'input'));
      }
      for(let i=0;i<5;i++)await new Promise(r=>requestAnimationFrame(r));
      const stats=__aw.getRealismStats(), gl=__aw.renderer.getContext();
      return {width:stats.sceneWidth, calls:stats.sceneCalls, ao:stats.ao, samples:stats.samples,
        shadow:stats.shadowSize, error:gl.getError(),lost:gl.isContextLost()};
    },[key,value]);
    assert.equal(result.error,0);
    assert.ok(!result.lost && result.calls>0);
    assert.deepEqual(errors,[]);
    return result;
  }
  await boot();
  assert.deepEqual(await settings(),[3,2,1,4,4,1,.35]);
  assert.deepEqual(await page.evaluate(()=>({
    ao:document.querySelector('#opt_ao').classList.contains('on'),
    sharp:Number(document.getElementById('opt_sharp').value),
    vig:Number(document.getElementById('opt_vig').value),
  })),{ao:false,sharp:.62,vig:.08});
  await page.evaluate(()=>document.getElementById('startBtn').click());
  await page.keyboard.press('Tab');
  await page.waitForFunction(()=>__aw.treePool && __aw.isGrassUpgraded() &&
    __aw.scene.getObjectByName('FallenBlossoms')?.count>0 && __aw.getRealismStats().sceneCalls>0);
  const fixed=await change('dyn');
  assert.equal(fixed.width,960);
  assert.ok(!fixed.ao && fixed.shadow>0);
  await page.setViewportSize({width:997,height:561});
  const resized=await change('ao');
  assert.equal(resized.width,997);
  assert.ok(resized.ao);
  assert.ok(!(await change('ao')).ao);
  const ultra=await change('preset',4);
  assert.equal(ultra.width,Math.floor(997*1.25));
  assert.ok(ultra.ao && ultra.samples>0 && ultra.shadow>0);
  const high=await change('preset',3);
  assert.ok(!high.ao && high.samples>0 && high.samples<=4 && high.shadow>0);
  const low=await change('preset',0);
  assert.ok(!low.ao && !low.samples && !low.shadow);
  assert.deepEqual(await settings(),[0,0,.85,0,2,.35,.35]);
  await change('preset',1);
  await change('preset',4);
  await change('aa',2);
  await change('ao');
  await change('res',.85);
  const custom=await settings();
  assert.deepEqual(custom,[5,2,.85,3,5,1,.35]);
  await page.reload({waitUntil:'domcontentloaded'});
  await boot();
  assert.deepEqual(await settings(),custom);
  assert.equal(await page.evaluate(()=>document.querySelector('#opt_ao').classList.contains('on')),false);
  assert.deepEqual(errors,[]);
  console.log('PASS graphics migration, native/125%, foreground, resizing, SSAO, MSAA and saved custom settings');
} finally {
  await browser.close();
}
