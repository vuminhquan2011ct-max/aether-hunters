import { PATHS } from './adventure.js';

export function createAdventureUI({P, G, CAM, adventure: a, trials, journeySave: saves, storySys, toast, startGame, clearActions, openOptions, openMap, busy, fieldGuide, openHunterBoard}) {
  const $ = id => document.getElementById(id);
  const atlas = $('atlas'), guide = $('guide'), prompt = $('sealPrompt');
  const preview = saves.info();
  let page = 'seals', selected = a.sites[0], refreshIn = 0, sound, justEarned;
  const hex = s => '#' + s.color.toString(16).padStart(6,'0');
  const dist = s => Math.hypot(s.x-P.pos.x, s.z-P.pos.z, s.y-P.pos.y);
  const current = () => a.sites.find(s => s.id === a.tracked);
  const active = () => trials.getActive();
  const target = () => active()?.target ?? fieldGuide?.target() ?? current();
  const following = id => !fieldGuide?.target() && id === a.tracked;
  const heroName = () => $('heroHudName')?.textContent || 'Kaito';
  const nearby = () => a.sites.find(s => dist(s) <= 5 && !a.claimed.has(s.id));
  const allowed = () => G.run && !P.dead && !busy() && !atlas.open;
  const number = n => String(n).padStart(2,'0');

  function chime(notes) {
    if (!window.AudioContext) return;
    sound ??= new AudioContext();
    if (sound.state === 'suspended') sound.resume().catch(()=>{});
    notes.forEach((hz, i) => {
      const osc = sound.createOscillator(), gain = sound.createGain();
      const t = sound.currentTime + i * 0.105;
      osc.frequency.value = hz;
      gain.gain.setValueAtTime(0, t);
      gain.gain.linearRampToValueAtTime(0.045, t + 0.016);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.85);
      osc.connect(gain).connect(sound.destination);
      osc.start(t);
      osc.stop(t + 0.9);
    });
  }

  const glyphs = {
    bloom: 'M16 12C5 1 27 1 16 12M20 15C27 1 34 22 20 15M19 19C34 21 16 34 19 19M13 19C16 34 -2 21 13 19M12 15C-2 22 5 1 12 15M16 14L18 16L16 18L14 16Z',
    wolf: 'M4 4L13 10H19L28 4L26 17L16 29L6 17ZM9 14L13 16M23 14L19 16M13 21H19L16 24Z',
    tide: 'M16 2C13 8 6 13 6 19A10 10 0 0 0 26 19C26 13 19 8 16 2ZM6 19Q11 15 16 19T26 19',
    ember: 'M16 29C2 28 4 13 10 10Q9 15 13 15Q17 10 14 2Q23 6 22 16L26 11C31 24 22 29 16 29ZM16 29Q9 25 17 18Q23 25 16 29',
    zenith: 'M16 1L20 12L31 16L20 20L16 31L12 20L1 16L12 12ZM5 10L10 5M22 5L27 10M27 22L22 27M10 27L5 22',
    blade: 'M8 24L24 8L29 3L28 10L12 26M5 19L15 29M3 29L9 23',
    guard: 'M16 3L28 8V15Q28 23 16 30Q4 23 4 15V8ZM16 8V24M10 15H22',
    wind: 'M3 11H19C28 11 24 1 19 6M6 16H25C32 16 30 8 27 9M2 21H17C26 21 20 32 16 26',
    flask: 'M11 4H21M13 4V12L6 22Q3 29 10 29H22Q29 29 26 22L19 12V4M9 19Q13 16 16 19T23 19',
    star: 'M16 1L20 12L31 16L20 20L16 31L12 20L1 16L12 12ZM16 10V22M10 16H22',
  };
  const icon = name => `<svg aria-hidden="true" viewBox="0 0 32 32" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round" stroke-linecap="round"><path d="${glyphs[name]}"/></svg>`;
  const action = (id,label,off=false) => `<button class="gold-action" data-act="${id}" ${off?'disabled':''}>${label}</button>`;

  function sealsView() {
    const s = selected, taken = a.claimed.has(s.id), locked = a.locked(s.id);
    const list = a.sites.map((item, i) =>
      `<button data-act="site-${item.id}" style="--tint:${hex(item)}" aria-pressed="${item===s}">
        <span class="seal-index">${a.claimed.has(item.id)?'✓':number(i+1)}</span>
        <span><small>${item.region}</small>${item.name}</span>
        ${following(item.id)?icon('star'):''}</button>`).join('');
    return `<div class="seal-grid">
      <div class="seal-list">${list}</div>
      <section class="seal-detail" style="--tint:${hex(s)}">
        <div class="seal-banner"><span>${icon(s.id)}</span></div>
        <div class="seal-copy">
          <small>${taken?'ĐÃ THỨC TỈNH':locked?'CẦN 5 ẤN':s.region.toUpperCase()} · ${Math.round(dist(s))} m</small>
          <h3>${s.name}</h3>
          <p>${taken?s.lore:s.task}</p>
          <div class="seal-loot">${taken?'Đã nhận':'Phần thưởng'} · ${s.xp} XP　${s.crystals} Aether　${s.id==='zenith'?'+6 ATK · ':''}${a.points+a.ranks.reduce((v,n)=>v+n,0)<12?'1 điểm thiên phú':'Thiên phú đã đủ điểm'}</div>
          <div class="atlas-actions">
            ${taken?'':action('track',following(s.id)?'Bỏ theo dõi':'Dẫn đường',!!active())}
            <button data-act="map">Bản đồ <kbd>M</kbd></button>
          </div>
        </div>
      </section></div>
      <div class="story-line"></div>`;
  }

  function talentsView() {
    return `<div class="atlas-intro"><h3>${a.points} điểm khả dụng</h3><p>Mỗi ấn tinh tú và mỗi hai lần lên cấp cho bạn một điểm. Tối đa 12 điểm.</p></div>
      <div class="path-grid">${PATHS.map((p,i)=>`<section>
        <div class="path-icon">${icon(p.glyph)}</div><h3>${p.name}</h3><strong>${p.effect}</strong>
        <p>${p.detail}</p><div class="pips">${[0,1,2,3].map(j=>`<i class="${j<a.ranks[i]?'earned':''}"></i>`).join('')}</div>
        ${action('rank-'+i,a.ranks[i]===4?'Đã tối đa':'Nâng bậc · 1 điểm',a.ranks[i]===4||!a.points)}
      </section>`).join('')}</div>`;
  }

  function bagView() {
    const full = a.potions >= 5;
    return `<div class="atlas-intro"><h3><span data-hero></span> · Cấp ${P.lvl}</h3><p>${P.xp} / ${P.xpNext} XP　·　${Math.ceil(P.hp)} / ${P.maxHp} HP　·　+${P.atkBonus+a.damageBonus} ATK</p></div>
      <div class="bag-grid"><section><div class="path-icon">${icon('flask')}</div><h3>Bình hồi phục · ${a.potions}/5</h3>
        <p>Nhấn <kbd>H</kbd> khi chiến đấu để hồi 45% HP. Sau 12 giây có thể dùng tiếp.</p>
        <strong>Nguyên liệu: 2 gỗ + 1 tinh thể Aether</strong>
        ${action('craft',full?'Túi đã đầy':G.wood<2||!G.crystals?'Thiếu nguyên liệu':'Pha một bình',full||G.wood<2||!G.crystals)}
      </section><section><h3>Chiến tích</h3>
      ${[['Gỗ',G.wood],['Tinh thể Aether',G.crystals],['Quái đã hạ',G.kills],['Rồng đã hạ',G.dragonKills],['Boss đã hạ',G.bossKills]].map(([k,v])=>`<div class="stat-line">${k}<strong>${v}</strong></div>`).join('')}
      <p>Chặt cây bằng kiếm để lấy gỗ. Săn quái và giải ấn để tìm tinh thể.</p></section></div>`;
  }

  const tabs = {seals:'Dấu ấn',talents:'Thiên phú',bag:'Hành trang',keys:'Điều khiển'};
  function render(focusId) {
    const confirm = page==='restart';
    atlas.classList.toggle('compact',!G.run);
    let content;
    if (confirm) {
      content = `<p>Bản lưu hiện tại sẽ được thay thế khi bạn đến điểm lưu đầu tiên của hành trình mới.</p>
        <div class="atlas-actions"><button data-act="close">Quay lại</button>${action('new','Bắt đầu lại')}</div>`;
    } else if (page==='keys') {
      content = $('controlsTemplate').innerHTML;
    } else content = page==='seals'?sealsView():page==='talents'?talentsView():bagView();
    const nav = Object.entries(tabs).map(([id,name])=>`<button data-act="${id}" aria-pressed="${page===id}">${name}${id==='talents'&&a.points?' · '+a.points:''}</button>`).join('');
    atlas.innerHTML = `<div class="atlas-shell">
      <header><div><small>${G.run?(a.claimed.size===6?'NGƯỜI DẪN SAO':'<span data-hero></span> · CẤP '+P.lvl):'AETHER HUNTERS'}</small>
      <h2 id="atlasTitle">${G.run?'Nhật ký tinh tú':confirm?'Hành trình mới?':'Điều khiển'}</h2></div>
      ${G.run?`<span class="seal-total">${icon('star')} ${a.claimed.size} / 6 ấn</span>`:''}
      <button aria-label="Đóng" class="close-atlas" data-act="close">×</button></header>
      ${G.run?`<nav>${nav}</nav>`:''}
      <div class="atlas-main">${content}</div>
      ${G.run?`<footer><span id="saveStatus" role="status"></span><button data-act="save">Lưu ngay</button>
      ${active()?'<button data-act="cancel">Dừng thử thách</button>':''}<button data-act="close">Trở lại <kbd>Esc</kbd></button></footer>`:''}
    </div>`;
    for(const node of atlas.querySelectorAll('[data-hero]'))node.textContent=heroName();
    if ($('saveStatus')) $('saveStatus').textContent=saves.status();
    const story=atlas.querySelector('.story-line');
    if(story) {
      const goal=storySys.getObjectiveMarker();
      story.textContent=goal?'Chính tuyến · '+goal.chapterTitle+' — '+goal.label:'Đã hoàn thành chính tuyến';
    }
    if(focusId) atlas.querySelector('[data-act="'+focusId+'"]:not(:disabled)')?.focus({preventScroll:true});
  }
  function open(tab='seals', fromGuide=false) {
    if (busy() || P.dead || atlas.open) return;
    selected = a.sites.find(s=>s.id===active()?.id) ?? (fromGuide ? current() : nearby() ?? justEarned) ?? current() ?? selected;
    justEarned = null;
    page=tab;
    clearActions();
    render();
    atlas.showModal();
  }
  function close() {
    atlas.close();
    clearActions();
    refreshIn=0;
  }
  function track(id) {
    if (active()) return;
    if((id===a.tracked&&fieldGuide?.target())||a.track(id)) {
      fieldGuide?.clear();
      saves.save();
      refreshIn=0;
    }
  }
  function drink() {
    if(!allowed()) return;
    if (a.drink()) {
      chime([493.88,659.26]);
      saves.save();
      refreshIn=0;
    } else toast(!a.potions?'Hết thuốc · Nhấn N để pha thêm':a.cooldown>0?'Chờ '+Math.ceil(a.cooldown)+' giây':'HP đã đầy');
  }
  function interact() {
    if (!allowed() || active()) return false;
    const site=nearby();
    if (!site) return false;
    if (a.locked(site.id)) toast('Cần đánh thức năm ấn còn lại');
    else {
      if(a.tracked!==site.id) a.track(site.id);
      trials.start(site);
      refreshIn=0;
    }
    return true;
  }
  function reward(id) {
    justEarned=a.sites.find(s=>s.id===id);
    chime(id==='zenith'?[330,494,659,740,988,1318]:[440,554,659,880]);
    refreshIn=0;
  }

  atlas.addEventListener('click',e=>{
    if(e.target===atlas){close();return;}
    const key=e.target.closest('[data-act]')?.dataset.act;
    if(!key)return;
    if(key==='close'){close();return;}
    if(key==='new'){close();startGame(false);return;}
    if(key==='map'){close();openMap();return;}
    if(key==='save'){
      const ok=saves.save();
      $('saveStatus').textContent=ok?saves.status():'Chưa thể lưu · '+saves.status();
      return;
    }
    if(key==='cancel'){trials.cancel();close();return;}
    if(key==='track'){track(selected.id);close();return;}
    if(key.startsWith('site-')) selected=a.sites.find(s=>s.id===key.slice(5));
    if(Object.hasOwn(tabs,key)) page=key;
    if((key==='craft'&&a.craft()) || (key.startsWith('rank-')&&a.invest(Number(key.slice(5))))){
      chime([523.25,783.99]);
      saves.save();
    }
    render(key);
  });
  atlas.addEventListener('cancel',e=>{e.preventDefault();close();});
  window.addEventListener('keydown',e=>{
    if(atlas.open) {
      if(e.code==='Escape'||e.code==='KeyN'||(G.run&&e.code==='KeyM')) {
        e.preventDefault();
        if(!e.repeat){close();if(e.code==='KeyM')openMap();}
      }
      e.stopImmediatePropagation();
    } else if(!G.run && !busy() && e.code==='Enter' && !e.repeat && e.target.tagName!=='BUTTON') {
      e.preventDefault();$('startBtn').click();
    }
  },true);
  if(preview) {
    $('startBtn').textContent='Tiếp tục hành trình';
    $('savePreview').hidden=$('freshStart').hidden=false;
    $('savePreview').textContent='Cấp '+preview.level+'　·　Chương '+preview.chapter+'　·　'+preview.seals+'/6 ấn';
  }
  $('startBtn').onclick=()=>{if(!busy()&&!atlas.open)startGame(!!preview);};
  $('freshStart').onclick=()=>open('restart');
  $('showControls').onclick=()=>open('keys');
  $('openOptions').onclick=openOptions;
  $('openJournal').onclick=()=>open();
  $('useFlask').onclick=drink;
  prompt.onclick=interact;
  guide.onclick=()=>{
    const t=target();
    if(t?.contractId)openHunterBoard();
    else if(t?.route)openMap();
    else open('seals',true);
  };

  function update(dt) {
    refreshIn-=dt;
    if(refreshIn>0)return;
    refreshIn=0.075;
    const visible=allowed();
    $('journeyHud').hidden=!visible;
    const site=visible&&!active()?nearby():null;
    prompt.hidden=!site;
    if(!visible)return;
    if(site) prompt.lastElementChild.textContent=a.locked(site.id)?'Cần 5 ấn tinh tú':'Khám phá · '+site.name;
    $('pendingPoints').textContent=a.points?'+'+a.points:'';
    $('flaskCount').textContent=a.cooldown>0?Math.ceil(a.cooldown)+'s':'Thuốc ×'+a.potions;
    const trial=active();
    const t=target();
    guide.hidden=!t;
    if(!t)return;
    guide.classList.toggle('route',!!t.route);
    guide.classList.toggle('ready',!!t.ready);
    guide.title=t.contractId?t.name+' · F2 để mở bảng săn thưởng':t.route?'Xem điểm ghim trên bản đồ':'Mở nhật ký tinh tú';
    if(t.ready||t.away){
      guide.firstElementChild.style.transform='';
      guide.lastElementChild.textContent=t.ready?'Nhận thưởng · F2':(t.progress?t.progress+' · ':'')+'Trở về đất liền';
      return;
    }
    const dx=t.x-P.pos.x,dz=t.z-P.pos.z;
    const yaw=CAM.viewYaw??CAM.yaw;
    const angle=Math.atan2(dx*Math.sin(yaw)+dz*Math.cos(yaw),dx*Math.cos(yaw)-dz*Math.sin(yaw));
    guide.firstElementChild.style.transform='rotate('+angle+'rad)';
    if(t.route){
      const m=Math.round(Math.hypot(dx,dz));
      const label=t.contractId?'Săn thưởng '+t.progress:t.name;
      guide.lastElementChild.textContent=label+' · '+(m<=5?'Đã tới':m+' m');
      return;
    }
    const diff=Math.round(t.y-P.pos.y);
    const elevation=!trial&&Math.abs(diff)>5?(diff>0?' ↑ ':' ↓ ')+Math.abs(diff)+' m':'';
    guide.lastElementChild.textContent=(trial?.text??t.name)+' · '+Math.round(dist(t))+' m'+elevation;
  }
  return {open,update,isOpen:()=>atlas.open,track,interact,drink,target,reward};
}
