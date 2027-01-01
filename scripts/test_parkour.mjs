// node scripts/test_parkour.mjs
import assert from 'node:assert/strict';
import { ROUTES, GRAVITY, STARS, STEP, centerX, createRun, jumpSpeed, makeCourse, validRecord } from '../src/world/sky_parkour.js';

// Pilot with normal movement inputs, no position edits, flight or time skips.
// Begin on the front half of a pad and steer in the air towards the landing.
function climb(course) {
  let lastSave, gates=0, finishes=0;
  const run=createRun(course,{},event=>{
    if(event==='gate' || event==='finish') {
      lastSave=run.progress;
      if(event==='gate')gates++;
      else finishes++;
    }
    if(event==='fall'||event==='hit') assert.fail(event+' going to '+target+' on '+course.route.name);
  });
  const {p}=run;
  let target;
  for(target=1;target<=course.end.i;target++){
    const pad=course.pads[target-1],next=course.pads[target];
    const v=jumpSpeed(pad);
    const flight=(v+Math.sqrt(v*v-2*GRAVITY*(next.y-pad.y)))/GRAVITY;
    assert.ok(flight>0);
    let inAir=false,aimX,aimD;
    for(let i=0;i<600 && run.step!==target;i++){
      if(!inAir){
        aimX=centerX(next,run.time+flight);
        aimD=next.d;
        const drift=Math.abs(aimX-p.x);
        if(p.d-pad.d>=.84 || (pad.kind==='sweep'&&p.d>=pad.d-.1)){
          run.jump();
          inAir=true;
        }else{
          const ahead=pad.l/2-.22;
          const dx=centerX(pad,run.time)-p.x+Math.sign(aimX-p.x)*Math.min(drift,pad.w*.5-.22,1.14);
          run.tick(dx*1.5,(pad.d+ahead-p.d)*1.5);
          continue;
        }
      }
      run.tick((aimX-p.x)*.75,(aimD-p.d)*.75);
    }
    assert.equal(run.step,target);
    assert.ok(run.grounded);
    if(next.kind==='gate') {
      const resume=createRun(course,lastSave);
      assert.equal(resume.step,target);
      assert.deepEqual(resume.progress,lastSave);
    }
  }
  assert.ok(run.won);
  assert.equal(gates,course.route.count/course.route.section-1);
  assert.equal(finishes,1);
  assert.equal(run.progress.falls,0);
  assert.ok(run.progress.best>0);
  const elapsed=run.progress.seconds;
  for(const [x,d] of STARS){
    for(let n=0;n<600 && Math.hypot(x-p.x,course.end.d+d-p.d)>.7;n++)
      run.tick(x-p.x,course.end.d+d-p.d);
  }
  assert.equal(run.stars,31);
  assert.equal(elapsed,run.progress.seconds);
  assert.ok(createRun(course,run.progress).won);
  console.log('PASS',course.route.name,course.route.count,'jumps,',gates,'gates, 5 stars');
}

for(const i of ROUTES.keys()) {
  const course=makeCourse(i);
  assert.deepEqual(course,makeCourse(i));
  assert.equal(validRecord(course,{gate:2,seconds:-2}).gate,0);
  assert.equal(validRecord(course,{gate:Infinity}).gate,0);
  assert.equal(course.end.x,0);
  const fall=createRun(course,{gate:course.route.section});
  for(let j=0;j<130;j++)fall.tick(1,0);
  assert.equal(fall.progress.falls,1);
  assert.equal(fall.step,course.route.section);
  fall.retry();
  assert.equal(fall.p.x,course.pads[course.route.section].x);
  assert.equal(fall.progress.falls,2);
  climb(course);
}

// Short, isolated obstacle fixtures to cover the failure paths a successful
// pilot never takes. Land on the platform once and release all controls.
function fixture(kind) {
  const course=makeCourse(0);
  Object.assign(course.pads[1],{kind,x:0,d:6,y:1,amplitude:kind==='drift'?.5:0});
  const run=createRun(course);
  run.jump();
  for(let i=0;i<110 && run.step===0;i++)run.tick(0,1);
  assert.equal(run.step,1);
  return run;
}
const cracked=fixture('crack');
for(let i=0;i<3/STEP;i++)cracked.tick(0,0);
assert.equal(cracked.progress.falls,1);
assert.equal(cracked.step,0);
assert.equal(cracked.broken.size,0);
const moving=fixture('drift');
const offset=()=>moving.p.x-centerX(moving.course.pads[1],moving.time);
const x0=offset();
for(let i=0;i<2/STEP;i++)moving.tick(0,0);
assert.ok(Math.abs(offset()-x0)<1e-6);
const sweep=fixture('sweep');
for(let i=0;i<2/STEP;i++)sweep.tick(0,0);
assert.equal(sweep.progress.falls,0);
for(let i=0;i<14;i++)sweep.tick(1,0);
for(let i=0;i<2/STEP;i++)sweep.tick(0,0);
assert.equal(sweep.progress.falls,1);
console.log('PASS crumble, moving platform carry, safe hub and sweep collision');
