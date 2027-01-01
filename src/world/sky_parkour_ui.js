import { ROUTES, STEP, clamp, makeCourse, createRun, validRecord } from './sky_parkour.js';
import { createSkyScene } from './sky_parkour_scene.js';

const paths = {
  back:'M20 12H4m7-7-7 7 7 7', go:'M4 12h16m-7-7 7 7-7 7',
  pause:'M8 5v14M16 5v14', play:'M7 4v16l12-8z',
  sound:'M4 9h4l5-5v16l-5-5H4zM16 9q3 3 0 6m3-9q6 6 0 12',
  mute:'M4 9h4l5-5v16l-5-5H4zM16 10l5 5m0-5-5 5',
  time:'M10 2h4m-2 0v3m6 2 2-2m-8 4v5l3 1m5-2a8 8 0 1 1-16 0 8 8 0 1 1 16 0',
  peak:'M2 19 10 5l5 8 3-5 5 11zM7 11l3 2 3-2',
  flag:'M5 21V3c5-4 9 4 15 0v10c-6 4-10-4-15 0',
  fall:'M12 3v12m-5-5 5 5 5-5M4 20h16',
  retry:'M3 9a9 9 0 1 1 1 9M3 3v6h6',
  dawn:'M4 18h14a4 4 0 1 0-1-8 6 6 0 0 0-11 2 3 3 0 0 0-2 6M3 22h9M15 3V1m5 5 2-2M8 4 6 2',
  dusk:'M3 15h18M5 19h14M8 22h8M6 15a6 6 0 0 1 12 0M12 5V2M2 6l3 2m17-2-3 2',
  moon:'M20 15A9 9 0 0 1 9 3a9 9 0 1 0 11 12M17 2v7m-3.5-3.5h7M21 10v3m-1.5-1.5h3',
  jump:'M12 21V4M4 12l8-8 8 8', star:'M12 1l3.3 7 7.5 1.2-5.4 5.4 1.3 7.5-6.7-3.6-6.7 3.6 1.3-7.5-5.4-5.4L8.7 8z'
};
const icon = name => `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${paths[name]}"/></svg>`;
const pad2 = n => String(n).padStart(2,'0');
const clock = t => pad2(Math.floor(t/60))+':'+pad2(Math.floor(t%60));
const countStars = mask => mask.toString(2).split('1').length-1;
const hints = {
  crack:'Bệ nứt sắp vỡ · Nhảy tiếp ngay!',
  drift:'Bệ tím trượt ngang · Canh lúc bệ tới gần',
  spring:'Bệ bật · Giữ tiến và nhảy để vượt khoảng xa',
  sweep:'Tránh thanh đỏ · Tâm bệ xanh an toàn',
  beam:'Cầu hẹp · Chỉnh hướng khi đang bay'
};

function effects() {
  let audio;
  return {
    enable() {
      if (!window.AudioContext) return;
      audio ??= new AudioContext();
      if (audio.state==='suspended') audio.resume();
    },
    play(event) {
      if (audio?.state!=='running') return;
      const [from,to,duration,volume]=({
        jump:[245,505,.11,.035],boost:[300,950,.26,.055],land:[130,60,.07,.042],
        hit:[135,38,.32,.06],fall:[330,65,.32,.04],gate:[760,1300,.46,.06],
        finish:[780,1560,.8,.082], star:[1180,1750,.35,.054]
      })[event] || [];
      if(!from) return;
      const osc=audio.createOscillator(), g=audio.createGain(), t=audio.currentTime;
      osc.frequency.setValueAtTime(from,t);
      osc.frequency.exponentialRampToValueAtTime(to,t+duration);
      g.gain.setValueAtTime(.0001,t);
      g.gain.linearRampToValueAtTime(volume,t+.016);
      g.gain.exponentialRampToValueAtTime(.0001,t+duration);
      osc.connect(g).connect(audio.destination);
      osc.start(t);osc.stop(t+duration+.01);
    }
  };
}

export function createSkyParkour({dialog, clearActions=()=>{}, standalone=false}) {
  const $=s=>dialog.querySelector(s);
  const sound=effects(), courses=ROUTES.map((_,i)=>makeCourse(i));
  const records=courses.map(c=>{
    try {return validRecord(c,JSON.parse(localStorage.getItem('aw_parkour_'+c.route.id)));}
    catch {return validRecord(c);}
  });
  let stage,run,index=0,mode='closed',muted=false,canSave=true;
  let raf,last=0,time=0,debt=0,yaw=0,pitch=0,notice='',until=0;
  let drag=null,stick=null,stickX=0,stickY=0;
  const keys=new Set();
  const pressed=(...codes)=>codes.some(c=>keys.has(c))?1:0;

  dialog.innerHTML=`
    <canvas class="pk-world" aria-label="Đường leo 3D"></canvas>
    <section class="pk-select">
      <div class="pk-list">
        <div class="pk-overline"><span></span> SKY PARKOUR <span></span></div>
        <h1 id="pk-title">Thành phố<br><em>trên mây</em></h1>
        <div class="pk-courses"></div>
        <div class="pk-meta"></div>
        <div class="pk-actions">
          <button class="pk-primary" data-do="start"></button>
          <button class="pk-circle" data-do="reset" title="Chơi lại từ đầu" aria-label="Chơi lại từ đầu">${icon('retry')}</button>
        </div>
      </div>
    </section>
    <div class="pk-tools">
      <button class="pk-circle" data-do="sound" aria-label="Tắt âm thanh">${icon('sound')}</button>
      <button class="pk-back" data-do="leave" ${standalone?'hidden':''}>${icon('back')} Quay lại</button>
      <button class="pk-circle" data-do="pause" aria-label="Tạm dừng" title="Tạm dừng (Esc)">${icon('pause')}</button>
    </div>
    <div class="pk-hud" hidden>
      <div class="pk-status">
        <div class="pk-name"></div>
        <div class="pk-info"><span>${icon('peak')} <b class="pk-alt"></b></span>
          <span>${icon('time')} <b class="pk-clock"></b></span>
          <span title="Số lần trở lại mốc">${icon('fall')} <b class="pk-falls"></b></span>
        </div>
      </div>
      <div class="pk-track">
        <div><span class="pk-step"></span><span class="pk-next"></span></div>
        <div class="pk-line"><i></i><b>${icon('flag')}</b></div>
      </div>
      <div class="pk-notice" role="status"></div>
      <div class="pk-hint"></div>
      <div class="pk-keys"><span><kbd>WASD</kbd> Di chuyển</span><span><kbd>Space</kbd> Nhảy</span><span>Kéo chuột để nhìn</span><span><kbd>T</kbd> Nhìn thẳng</span><span><kbd>R</kbd> Về mốc</span></div>
      <div class="pk-touch">
        <div class="pk-stick"><i></i></div>
        <button class="pk-circle" data-do="center" aria-label="Nhìn thẳng">${icon('retry')}</button>
        <button class="pk-jump" aria-label="Nhảy">${icon('jump')}</button>
      </div>
    </div>
    <div class="pk-shade" hidden><section class="pk-panel"></section></div>
    <div class="pk-storage" hidden>Không thể lưu vào trình duyệt. Tiến độ chỉ giữ trong phiên này.</div>`;
  const canvas=$('canvas'), hud=$('.pk-hud'), list=$('.pk-courses'), panel=$('.pk-panel');
  const btn=name=>$('[data-do="'+name+'"]');
  const line=$('.pk-line'), thumb=$('.pk-stick i');
  const fields=Object.fromEntries(['name','alt','clock','falls','step','next','notice','hint'].map(k=>[k,$('.pk-'+k)]));
  function write(name,value) {
    if(fields[name].textContent!==value) fields[name].textContent=value;
  }
  function save() {
    records[index]=run.progress;
    try {localStorage.setItem('aw_parkour_'+run.course.route.id,JSON.stringify(records[index]));}
    catch {canSave=false;$('.pk-storage').hidden=false;}
  }
  function clear(){
    keys.clear();stick=drag=null;stickX=stickY=0;
    thumb.style.transform='';
    debt=0;
  }
  function switchMode(next) {
    clear();
    mode=next;
    dialog.dataset.mode=mode;
    $('.pk-select').hidden=mode!=='select';
    hud.hidden=mode!=='play';
    $('.pk-tools').hidden=!['select','play'].includes(mode);
    btn('leave').hidden=standalone || mode!=='select';
    btn('pause').hidden=mode!=='play';
    $('.pk-shade').hidden=mode==='play'||mode==='select';
    canvas.focus({preventScroll:true});
    last=0;
  }
  function choose(i) {
    index=i;
    const course=courses[i], {route,end,distance}=course, rec=records[i];
    run=createRun(course);
    stage.reset();
    switchMode('select');
    list.innerHTML=courses.map(({route:r},n)=>`
      <button data-route="${n}" aria-pressed="${n===i}">
        <i>${icon(r.id)}</i>
        <span><strong>${r.name}</strong><small>${r.level} · ${r.count} lần nhảy</small></span>
        <b>${records[n].best?'★':records[n].gate?Math.floor(records[n].gate*100/r.count)+'%':pad2(n+1)}</b>
      </button>`).join('');
    $('.pk-meta').innerHTML=`<span>${icon('peak')} ${Math.round(end.y)} m</span><span>${(distance/1000).toFixed(2).replace('.',',')} km</span>
      <span>${rec.best ? icon('time')+' '+clock(rec.best) : icon('flag')+' Mỗi '+route.section+' bệ'}</span>`;
    btn('start').innerHTML=(rec.gate===route.count?'Vào thành phố':rec.gate?'Tiếp tục từ bệ '+rec.gate:'Bắt đầu leo')+icon('go');
    btn('reset').hidden=!(rec.gate||rec.seconds||rec.falls);
  }
  function message(text,seconds=1.75){notice=text;until=time+seconds;}
  function showPanel(title,description,buttons) {
    panel.innerHTML=`<div class="pk-overline">✦　${run.course.route.name}　✦</div>
      <h2>${title}</h2><p>${description}</p>`+buttons.map(([action,label],i)=>
      `<button data-do="${action}" class="${i===0?'pk-primary':'pk-secondary'}">${label}</button>`).join('');
    panel.querySelector('button').focus({preventScroll:true});
  }
  function pause() {
    if(mode!=='play')return;
    save();switchMode('pause');
    const {gate,seconds,falls}=run.progress;
    const buttons=[['resume','Chơi tiếp'],['retry',run.won?'Về cổng thành':'Về mốc gần nhất'],['select','Chọn đường leo']];
    if(!standalone) buttons.push(['leave','Trở về Aether Hunters']);
    showPanel('Tạm dừng',`${run.won?'Thành phố trên mây':'Mốc '+gate+' / '+run.course.end.i} · ${clock(seconds)} · ${falls} lần thử lại`,buttons);
  }
  function onEvent(event) {
    if(!muted)sound.play(event);
    if(event==='gate'||event==='finish'||event==='star') {
      save();
      stage.celebrate(run.p,event==='finish');
      if(event==='gate') message((canSave?'Đã lưu mốc ':'Đã tới mốc ')+run.step);
      if(event==='star') message(run.stars===31?'Đã tìm đủ 5 sao!':'Sao thành phố  ·  '+countStars(run.stars)+' / 5');
      if(event==='finish') {
        switchMode('finish');
        const {seconds,falls}=run.progress;
        showPanel('Chạm tới mây!',`Bạn đã vượt ${run.step} bệ trong ${clock(seconds)} với ${falls} lần thử lại. Thành phố còn 5 ngôi sao để bạn khám phá.`,
          [['resume','Khám phá thành phố'],['select','Chọn đường khác']]);
      }
    }
    if(['retry','hit','fall'].includes(event)) {
      yaw=pitch=0;
      stage.reset();
      save();
      message((event==='hit'?'Chạm thanh quét!  ·  ':'')+(run.won?'Cổng thành':'Về mốc '+run.step),1.15);
    }
  }
  function start(fresh=false) {
    if(!muted)sound.enable();
    const rec=records[index];
    run=createRun(courses[index],fresh?{best:rec.best,stars:rec.stars}:rec,onEvent);
    if(fresh)save();
    yaw=pitch=until=0;
    stage.reset();
    switchMode('play');
    updateHud();
  }
  function updateHud(){
    const {p,course,step}=run, {route,pads,end}=course, {seconds,falls,gate}=run.progress;
    write('name',run.won?'Thành phố trên mây':route.name);
    write('alt',Math.max(0,Math.round(p.y))+' m');
    write('clock',clock(seconds));write('falls',String(falls));
    write('step',run.won?'★ '+countStars(run.stars)+' / 5':'Bệ '+step+' / '+end.i);
    write('next',run.won?'Đã về đích':'Mốc '+(gate+route.section));
    line.style.setProperty('--amount',(step/end.i*100)+'%');
    write('notice',time<until?notice:'');
    const here=pads[step].kind,next=pads[step+1]?.kind;
    const upcoming=next==='crack'?'Bệ đỏ sẽ vỡ sau khi đáp xuống':hints[next];
    const hint=run.won ? (run.stars===31?'Đã thu thập đủ sao thành phố':'Tìm 5 ngôi sao vàng quanh quảng trường')
      : hints[here] || upcoming || (step<2?'Vừa tiến vừa nhảy · Thả hướng để hãm đà':'');
    write('hint',hint);
  }
  function frame(now) {
    if (!dialog.open) return;
    const dt=last ? Math.min((now-last)/1000,.1) : 0;
    last=now;
    if(mode==='play'||mode==='select'||mode==='finish') {
      time+=dt;
      if(mode==='play'){
        const x=pressed('KeyD','ArrowRight')-pressed('KeyA','ArrowLeft')+stickX;
        const d=pressed('KeyW','ArrowUp')-pressed('KeyS','ArrowDown')+stickY;
        const right=Math.cos(yaw)*x+Math.sin(yaw)*d,forward=Math.cos(yaw)*d-Math.sin(yaw)*x;
        debt+=dt;
        while(debt>=STEP && mode==='play'){
          debt-=STEP;
          run.tick(right,forward);
        }
        updateHud();
      }
    }
    if(mode!=='pause' || dt===0)stage.draw(run,time,dt,mode==='select'||mode==='reset',yaw,pitch);
    raf=requestAnimationFrame(frame);
  }
  function open(){
    if(dialog.open)return;
    clearActions();
    dialog.showModal();
    stage=createSkyScene(canvas);
    choose(index);
    raf=requestAnimationFrame(frame);
  }
  function close(){
    if (!dialog.open || standalone) return;
    if(mode==='play')save();
    cancelAnimationFrame(raf);
    clear();clearActions();
    stage.dispose();stage=null;
    mode='closed';
    dialog.close();
  }
  function action(name) {
    switch(name){
      case 'sound':
        muted=!muted;if(!muted){sound.enable();sound.play('star');}
        btn('sound').innerHTML=icon(muted?'mute':'sound');
        btn('sound').setAttribute('aria-label',muted?'Bật âm thanh':'Tắt âm thanh');
        break;
      case 'start': start();break;
      case 'reset':
        switchMode('reset');
        showPanel('Leo lại từ đầu?','Mốc hiện tại sẽ bị xóa. Bạn vẫn giữ kỷ lục và các sao đã tìm thấy.',
          [['fresh','Leo lại từ đầu'],['select','Hủy']]);break;
      case 'fresh':start(true);break;
      case 'pause':pause();break;
      case 'resume':switchMode('play');break;
      case 'retry':run.retry();switchMode('play');break;
      case 'center':yaw=pitch=0;break;
      case 'select':choose(index);break;
      case 'leave':close();break;
    }
  }
  function keydown(e) {
    e.stopImmediatePropagation();
    if(e.code==='Escape'){
      e.preventDefault();
      if(!e.repeat){
        if(mode==='select')close();
        else if(mode==='reset')choose(index);
        else if(mode==='play')pause();
        else switchMode('play');
      }
    }else if(mode==='play'){
      if(e.code==='Tab'||e.code==='Enter')return;
      e.preventDefault();
      keys.add(e.code);
      if(!e.repeat){
        if(e.code==='Space')run.jump();
        if(e.code==='KeyR')run.retry();
        if(e.code==='KeyT')yaw=pitch=0;
      }
    }else if(mode==='select' && !e.repeat && /^Digit[123]$/.test(e.code))choose(+e.code.at(-1)-1);
    else if(mode==='select' && e.code==='Enter' && e.target.tagName!=='BUTTON')start();
  }
  dialog.addEventListener('cancel',e=>{e.preventDefault();if(mode==='play')pause();else if(mode==='select')close();});
  dialog.addEventListener('click',e=>{
    const button=e.target.closest('button');
    if(!button)return;
    if(button.dataset.route!==undefined)choose(+button.dataset.route);
    else action(button.dataset.do);
  });
  canvas.tabIndex=-1;
  canvas.addEventListener('pointerdown',e=>{
    if(mode!=='play')return;
    drag={x:e.clientX,y:e.clientY,id:e.pointerId};
    canvas.setPointerCapture(e.pointerId);
  });
  canvas.addEventListener('pointermove',e=>{
    if(e.pointerId!==drag?.id)return;
    yaw+=(e.clientX-drag.x)*.005;
    pitch=clamp(pitch+(e.clientY-drag.y)*.003,-.3,.5);
    drag.x=e.clientX;drag.y=e.clientY;
  });
  canvas.addEventListener('lostpointercapture',()=>{drag=null;});
  const joystick=$('.pk-stick');
  function moveStick(e){
    if(e.pointerId!==stick)return;
    const box=joystick.getBoundingClientRect(),r=box.width/2;
    const x=e.clientX-box.left-r,y=e.clientY-box.top-r;
    const norm=Math.max(r*.62,Math.hypot(x,y));
    stickX=x/norm;stickY=-y/norm;
    thumb.style.transform=`translate(${stickX*r*.62}px,${-stickY*r*.62}px)`;
  }
  joystick.addEventListener('pointerdown',e=>{
    stick=e.pointerId;joystick.setPointerCapture(stick);moveStick(e);
  });
  joystick.addEventListener('pointermove',moveStick);
  joystick.addEventListener('lostpointercapture',()=>{
    stick=null;stickX=stickY=0;thumb.style.transform='';
  });
  $('.pk-jump').addEventListener('pointerdown',e=>{e.preventDefault();run.jump();});
  window.addEventListener('keyup',e=>keys.delete(e.code));
  window.addEventListener('resize',()=>{last=0;});
  window.addEventListener('blur',pause);
  document.addEventListener('visibilitychange',()=>{if(document.hidden)pause();});
  return {open,isOpen:()=>dialog.open,keydown};
}
