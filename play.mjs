import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import zlib from 'node:zlib';
import { exec, execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const VERSION = '1.0.0';
const dir = path.dirname(fileURLToPath(import.meta.url));
const file = path.join(dir, 'anime_open_world_rpg.html');
const buildRoot = path.resolve(dir, 'web-build');
const prodHtmlFile = path.join(buildRoot, 'index.html');
const srcRoot = path.resolve(dir, 'src');
const modelsRoot = path.resolve(dir, 'models');

const args = process.argv.slice(2);
const isDevExplicit = args.includes('--dev');
const isProd = !isDevExplicit && (
  args.includes('--prod') ||
  String(process.env.NODE_ENV || '').toLowerCase() === 'production' ||
  (process.env.PORT !== undefined && process.env.PORT !== '')
);

const portArg = args.find((a) => a.startsWith('--port='));
const rawPort = portArg ? portArg.slice('--port='.length) : process.env.PORT;
const parsedPort = rawPort !== undefined && rawPort !== '' ? Number(rawPort) : NaN;
const hasExplicitPort = Number.isInteger(parsedPort) && parsedPort >= 0 && parsedPort <= 65535;
const startPort = hasExplicitPort ? parsedPort : 4400;
const explicitPort = hasExplicitPort || isProd;

const hostArg = args.find((a) => a.startsWith('--host='));
const listenHost = (hostArg ? hostArg.slice('--host='.length) : process.env.HOST) || (isProd ? '0.0.0.0' : undefined);
const watchEnabled = !isProd && !args.includes('--no-watch');

if (args.includes('--help') || args.includes('-h')) {
  console.log([
    'Aether Hunters - chay va test game lien tuc tu terminal / 24/7 Cloud Server',
    '',
    '  node play.mjs                   mo game binh thuong (tu dong reload khi sua code)',
    '  node play.mjs --prod            che do PRODUCTION 24/7 (0.0.0.0, gzip, ETag, cache, /healthz, khong inject dev/cheat)',
    '  node play.mjs --dev             ep che do DEV ngay ca khi co bien PORT / NODE_ENV=production',
    '  node play.mjs --test            CHE DO TEST FULL: bat tu, max cap, 0 hoi chieu, bang goi Rong/Quai/Boi/Chat cay + bat loi',
    '  node play.mjs --lvl --god       bat tu + len cap nhanh',
    '  node play.mjs --no-open         chi bat server, khong tu mo trinh duyet',
    '  node play.mjs --no-watch        tat tu dong reload khi sua file (khong inject /__reload SSE)',
    '  node play.mjs --port=5000       doi cong (tu dong tim cong trong neu bi trung o che do dev)',
    '  PORT=8080 NODE_ENV=production   tu dong chay che do production cloud',
    '',
    'Dung server bang Ctrl+C.'
  ].join('\n'));
  process.exit(0);
}

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.glb': 'model/gltf-binary',
  '.vrm': 'model/gltf-binary',
  '.gltf': 'model/gltf+json',
  '.bin': 'application/octet-stream',
  '.wasm': 'application/wasm',
  '.mp3': 'audio/mpeg',
  '.ogg': 'audio/ogg',
  '.wav': 'audio/wav',
  '.woff2': 'font/woff2'
};

const COMPRESSIBLE_EXTS = new Set(['.html', '.js', '.mjs', '.css', '.json', '.svg']);

const devPatchCore = [
  "const __q=new URLSearchParams(location.search);",
  "const __isTest=__q.has('test');",
  "if(__q.has('god')||__isTest){setInterval(()=>{if(G.run&&!P.dead){P.hp=P.maxHp;P.st=100;if(__isTest){for(let i=0;i<P.cd.length;i++)P.cd[i]=0;}}},80);}",
  "window.__aw=Object.assign(window.__aw||{},{G,P,CAM,camera,S,applyS,mons,spawnMon,addXp,heightAt,groundY,baseHeightAt,baseGroundY,craterHeightAt,WATER_Y,zoneAt,ZN,BIOMES,BOSS_ARENAS,WAYPOINTS,updateTerrain,villageSys,expandedLandmarks,npcSys,storySys,bossPortals,bossSys,worldMapUI,earthShatter,skillFX,waterBurst,skyBurst,flightFX,loco,startAttack,skillSpin,skillWave,skillUlt,skillSkyUlt,earthStats:()=>typeof earthShatter!=='undefined'&&earthShatter&&earthShatter.getActiveStats?earthShatter.getActiveStats():null,skillStats:()=>typeof skillFX!=='undefined'&&skillFX&&skillFX.getActiveStats?skillFX.getActiveStats():null,waterStats:()=>typeof waterBurst!=='undefined'&&waterBurst&&waterBurst.getActiveStats?waterBurst.getActiveStats():null,skyBurstStats:()=>typeof skyBurst!=='undefined'&&skyBurst&&skyBurst.getActiveStats?skyBurst.getActiveStats():null,flightStats:()=>typeof flightFX!=='undefined'&&flightFX&&flightFX.getActiveStats?flightFX.getActiveStats():null,fxStats:()=>({earth:typeof earthShatter!=='undefined'&&earthShatter&&earthShatter.getActiveStats?earthShatter.getActiveStats():null,skill:typeof skillFX!=='undefined'&&skillFX&&skillFX.getActiveStats?skillFX.getActiveStats():null,water:typeof waterBurst!=='undefined'&&waterBurst&&waterBurst.getActiveStats?waterBurst.getActiveStats():null,skyBurst:typeof skyBurst!=='undefined'&&skyBurst&&skyBurst.getActiveStats?skyBurst.getActiveStats():null,flight:typeof flightFX!=='undefined'&&flightFX&&flightFX.getActiveStats?flightFX.getActiveStats():null}),isFlying:()=>typeof loco!=='undefined'&&loco&&loco.isFlying?loco.isFlying():!!P.flying,toggleFlight:(v)=>typeof loco!=='undefined'&&loco&&loco.toggleFlight?loco.toggleFlight(v):false,flightState:()=>typeof loco!=='undefined'&&loco&&loco.getFlightState?loco.getFlightState():null,flyTo:(alt=22)=>{if(!P.flying&&typeof loco!=='undefined'&&loco&&loco.toggleFlight)loco.toggleFlight(true);P.pos.y=Math.max(groundY(P.pos.x,P.pos.z),WATER_Y)+alt;P.vy=0;},craterOffset:(x,z)=>typeof earthShatter!=='undefined'&&earthShatter&&earthShatter.getCraterOffset?earthShatter.getCraterOffset(x??P.pos.x,z??P.pos.z):0,shatterAt:(x,z,opts)=>typeof earthShatter!=='undefined'&&earthShatter?earthShatter.shatter(x??P.pos.x,z??P.pos.z,opts):null,triggerCombo:(step=2)=>{P.cd[0]=0;P.atk=0;P.ult=0;P.skyUlt=0;P.dash=0;P.spin=0;P.wave=0;P.combo=((step%3)+2)%3;P.comboT=1.0;startAttack();},triggerCounter:()=>{P.perfectDodgeT=3.0;P.counterReady=true;P.cd[0]=0;P.atk=0;P.ult=0;P.skyUlt=0;P.dash=0;P.spin=0;P.wave=0;startAttack();},triggerSpin:()=>{P.cd[2]=0;P.st=100;P.ult=0;P.skyUlt=0;skillSpin();},triggerWave:()=>{P.cd[3]=0;P.st=100;P.ult=0;P.skyUlt=0;skillWave();},triggerUlt:()=>{P.cd[4]=0;P.st=100;P.ult=0;P.skyUlt=0;skillUlt();},triggerSkyUlt:()=>{P.cd[5]=0;P.st=100;P.ult=0;P.skyUlt=0;skillSkyUlt();},tpBoss:(id,opts)=>typeof bossSys!=='undefined'&&bossSys?bossSys.teleportToBoss(id,opts):null,enterBossArena:(id)=>bossPortals?.enterArena?.(id)||bossSys?.enterBossArena?.(id),exitBossArena:(opts)=>bossPortals?.exitArena?.(opts)||bossSys?.exitBossArena?.(opts),perfStats:()=>({calls:renderer.info.render.calls,sceneCalls:typeof perfTrack!=='undefined'?perfTrack.sceneCalls:renderer.info.render.calls,tris:renderer.info.render.triangles,geoms:renderer.info.memory.geometries,texs:renderer.info.memory.textures,fps:typeof perfTrack!=='undefined'?perfTrack.fps:60}),jumpChapter:(c)=>typeof storySys!=='undefined'&&storySys?storySys.jumpToChapter(c):null,dragons:()=>typeof creatureSys!=='undefined'?creatureSys.dragons:[],spawnDragon:(v)=>typeof creatureSys!=='undefined'?creatureSys.spawnDragonNearPlayer(v):null,chopTest:(...a)=>typeof treeChopper!=='undefined'?(a.length>=2&&a[0]&&typeof a[0]==='object'?treeChopper.tryChopTrees(...a):treeChopper.tryChopTrees(P.pos,P.face,a[0]??5.5,a[1]??1.6,a[2]??45,a[3]??true)):0,isSwimming:()=>typeof loco!=='undefined'?loco.isSwimming():!!P.swimming,waterDepth:()=>typeof loco!=='undefined'?loco.getWaterDepth():0,tp:(x,z,y)=>{if(typeof bossPortals!=='undefined'&&bossPortals&&bossPortals.isInArena()&&bossPortals.floorAt(x,z)==null)bossPortals.exitArena({keepPosition:true,silent:true});const fh=villageSys&&villageSys.floorHeightAt?villageSys.floorHeightAt(x,z,y!=null?y:P.pos.y):null;const ty=y!=null?y:(fh!=null?Math.max(groundY(x,z),fh)+0.05:groundY(x,z)+0.2);P.pos.set(x,ty,z);P.vel.set(0,0,0);P.vy=0;updateTerrain(x,z,true);CAM.look.set(x,P.pos.y+1.2,z);if(typeof resetSlashTrail==='function')resetSlashTrail();if(typeof loco!=='undefined'&&loco.reset)loco.reset();},tpMetro:()=>window.__aw.tp(-1098,330),tpCyber:()=>{const s=typeof cyberCity!=='undefined'&&cyberCity&&cyberCity.spawn;if(s)window.__aw.tp(s.x,s.z);return s;},goHaku:()=>{const h=typeof npcSys!=='undefined'&&npcSys?npcSys.getNPC('haku'):null;const sp=(h&&h.pos)||(typeof villageSys!=='undefined'&&villageSys&&villageSys.spots&&villageSys.spots.haku)||{x:0,z:-153.2};window.__aw.tp(sp.x,sp.z+2.8);P.face=P.faceT=Math.atan2(sp.x-P.pos.x,sp.z-P.pos.z);if(typeof loco!=='undefined'&&loco.reset)loco.reset();return [sp.x,sp.z];},toWater:()=>{for(let r=20;r<220;r+=4)for(let a=0;a<6.28;a+=0.22){const x=Math.cos(a)*r,z=Math.sin(a)*r;if(baseHeightAt(x,z)<WATER_Y-1.6&&baseHeightAt(x+6,z)<WATER_Y-1.0&&baseHeightAt(x-6,z)<WATER_Y-1.0&&baseHeightAt(x,z+6)<WATER_Y-1.0&&baseHeightAt(x,z-6)<WATER_Y-1.0){window.__aw.tp(x,z,WATER_Y-0.65);return [x,z];}}return window.__aw.findWater();},findWater:()=>{for(let r=12;r<160;r+=4)for(let a=0;a<6.28;a+=0.25){const x=Math.cos(a)*r,z=Math.sin(a)*r;if(baseHeightAt(x,z)<WATER_Y-1.3){window.__aw.tp(x,z,WATER_Y-0.65);return [x,z];}}return null;},findTree:()=>{for(let r=26;r<140;r+=6)for(let a=0;a<6.28;a+=0.3){const x=Math.cos(a)*r,z=Math.sin(a)*r;const cx=Math.floor(x/64),cz=Math.floor(z/64);const ch=chunks.get(cx+','+cz);const tl=ch&&ch.userData&&ch.userData.treeList;if(tl){const t=tl.find(q=>!q.felled);if(t){window.__aw.tp(t.wx-2.2,t.wz-2.2);P.face=Math.atan2(t.wx-P.pos.x,t.wz-P.pos.z);return [t.wx,t.wz];}}}return null;}});",
  // Compact live test toolbar + error monitor in --test mode
  "if(__isTest){(function(){let errs=0,fc=0,ft=performance.now(),fps=60;const box=document.createElement('div');box.style.cssText='position:fixed;left:16px;top:116px;z-index:40;width:258px;max-height:calc(100vh - 140px);overflow-y:auto;padding:10px;border-radius:12px;border:2px solid #ffd77a;background:rgba(12,16,38,.86);color:#fff;font:600 12px/1.4 Segoe UI,sans-serif;backdrop-filter:blur(4px);box-shadow:0 4px 16px rgba(0,0,0,.45)';box.innerHTML='<div style=\"display:flex;justify-content:space-between;align-items:center;margin-bottom:6px;color:#ffd77a;letter-spacing:.08em\"><span>TEST SANDBOX</span><span id=\"__tfps\">60 FPS | 0 ERR</span></div><div id=\"__tbtns\" style=\"display:grid;grid-template-columns:1fr 1fr;gap:5px\"></div><div id=\"__terr\" style=\"margin-top:6px;font-size:11px;color:#ff90a8;max-height:56px;overflow:auto;display:none\"></div>';document.body.appendChild(box);const prep=()=>{if(!G.run)$('startBtn').click();if(storySys&&storySys.isDialogueOpen())storySys.skipCutscene();if(worldMapUI&&worldMapUI.isOpen())worldMapUI.toggle(false);};const btns=[['Map (M)',()=>{if(!G.run)$('startBtn').click();if(storySys&&storySys.isDialogueOpen())storySys.skipCutscene();if(worldMapUI)worldMapUI.toggle();}],['Fly (F)',()=>{prep();window.__aw.toggleFlight();}],['⚔ Draw/Sheathe',()=>{prep();window.__aw?.toggleSword?.();}],['Sakura Village',()=>{prep();window.__aw.tp(0,0);}],['Starlight Port',()=>{prep();window.__aw.tp(52,272);}],['TP Aether',()=>{prep();window.__aw.tp(-1098,330);}],['TP Cyberpunk',()=>{prep();window.__aw.tpCyber();}],['Boss Kurogane',()=>{prep();window.__aw.tpBoss('kurogane');}],['Boss Sea King',()=>{prep();window.__aw.tpBoss('leviathan');}],['Boss Titan',()=>{prep();window.__aw.tpBoss('titan');}],['Boss Dragon Nemesis',()=>{prep();window.__aw.tpBoss('ignis');}],['Boss Aetherion',()=>{prep();window.__aw.tpBoss('aetherion');}],['Next Chapter',()=>{if(!G.run)$('startBtn').click();window.__aw.jumpChapter('next');}],['Meet Haku',()=>{prep();window.__aw.goHaku();}],['Celestial Dragon',()=>{if(!G.run)$('startBtn').click();window.__aw.spawnDragon(0);}],['Fire Dragon',()=>{if(!G.run)$('startBtn').click();window.__aw.spawnDragon(1);}],['Spawn Wolf',()=>{if(!G.run)$('startBtn').click();spawnMon(true,1);}],['Spawn Golem',()=>{if(!G.run)$('startBtn').click();spawnMon(true,2);}],['To Lake (Swim)',()=>{prep();window.__aw.toWater();}],['Lake (Water VFX)',()=>{prep();window.__aw.toWater();}],['To Tree (Chop)',()=>{prep();window.__aw.findTree();}],['Chop Now',()=>{if(!G.run)$('startBtn').click();window.__aw.chopTest(6,2,60,true);}],['Combo 3',()=>{prep();window.__aw.triggerCombo(2);}],['Whirlwind (1)',()=>{prep();window.__aw.triggerSpin();}],['Earthshatter (2)',()=>{prep();window.__aw.triggerWave();}],['Celestial Slash (3)',()=>{prep();window.__aw.triggerUlt();}],['Nebula (4/V)',()=>{prep();window.__aw.triggerSkyUlt();}]];const wrap=box.querySelector('#__tbtns');btns.forEach(([lbl,fn])=>{const b=document.createElement('button');b.textContent=lbl;const isBoss=lbl.startsWith('Boss ');const isMap=lbl.startsWith('Map')||lbl.startsWith('Fly ');const isSky=lbl.startsWith('Nebula');const baseBg=isSky?'linear-gradient(135deg,rgba(46,184,255,.34),rgba(255,204,76,.34))':isBoss?'rgba(255,70,90,.22)':isMap?'rgba(80,220,255,.22)':'rgba(255,255,255,.12)';b.style.cssText='padding:5px 6px;border-radius:8px;border:1px solid '+(isSky?'rgba(255,220,116,.92)':isBoss?'rgba(255,120,120,.55)':isMap?'rgba(110,244,255,.6)':'rgba(255,255,255,.35)')+';background:'+baseBg+(isSky?';box-shadow:0 0 10px rgba(82,232,255,.45),inset 0 0 6px rgba(255,220,116,.35);color:#fff6d0;font-weight:700':';color:#fff')+';font-size:11px;cursor:pointer';b.onmouseenter=()=>b.style.background=isSky?'linear-gradient(135deg,rgba(78,226,255,.58),rgba(255,220,108,.58))':'rgba(255,158,199,.45)';b.onmouseleave=()=>b.style.background=baseBg;b.onclick=fn;wrap.appendChild(b);});const showErr=(msg)=>{errs++;const e=box.querySelector('#__terr');e.style.display='block';e.textContent='ERR: '+msg;box.querySelector('#__tfps').textContent=fps+' FPS | '+errs+' ERR';};addEventListener('error',ev=>showErr(ev.message||String(ev.error)));addEventListener('unhandledrejection',ev=>showErr(ev.reason&&ev.reason.message||String(ev.reason)));(function tick(){fc++;const now=performance.now();if(now-ft>=500){fps=Math.round(fc*1000/(now-ft));fc=0;ft=now;const dc=window.__aw.perfStats().calls;const el=box.querySelector('#__tfps');el.textContent=fps+' FPS | '+dc+' DC | '+errs+' ERR';el.style.color=errs?'#ff7090':'#8affb4';}requestAnimationFrame(tick);})();})();}"
];

const devWatchPatch = "if(__q.get('watch')!=='0'){try{const __es=new EventSource('/__reload');__es.onmessage=(e)=>{if(e.data==='reload')location.reload();};}catch(e){}}";

function buildDevPatch() {
  const lines = watchEnabled
    ? [devPatchCore[0], devPatchCore[1], devPatchCore[2], devPatchCore[3], devWatchPatch, devPatchCore[4]]
    : devPatchCore;
  return lines.join('\n');
}

function page() {
  const src = fs.readFileSync(file, 'utf8');
  if (isProd) return src;
  const cut = src.lastIndexOf('</script>');
  return src.slice(0, cut) + buildDevPatch() + '\n' + src.slice(cut);
}

function acceptsGzip(req) {
  const ae = String(req.headers['accept-encoding'] || '');
  if (!ae) return false;
  return /(^|[,\s])gzip(?:\s*;\s*q=(?!0(?:\.0+)?(?:\s*,|$))[\d.]+)?(?=\s*,|$)/i.test(ae);
}

function makeWeakEtag(stat) {
  return `W/"${stat.size.toString(16)}-${Math.floor(stat.mtimeMs).toString(16)}"`;
}

function etagMatches(header, etag) {
  if (!header || !etag) return false;
  const trimmed = String(header).trim();
  if (trimmed === '*') return true;
  const normalize = (tag) => tag.trim().replace(/^W\//, '');
  const expected = normalize(etag);
  return trimmed.split(',').some((candidate) => normalize(candidate) === expected);
}

function hasTraversal(urlPath) {
  if (urlPath.includes('\0') || urlPath.includes('\\')) return true;
  return /(^|\/)\.\.(\/|$)/.test(urlPath);
}

// Validate syntax before triggering live reload (dev mode only)
function checkAllSyntax() {
  const tmpHtmlScript = path.join(os.tmpdir(), 'aw_live_check.mjs');
  const targets = [
    path.join(dir, 'src', 'render', 'genshin_toon.js'),
    path.join(dir, 'src', 'render', 'genshin_atmosphere.js'),
    path.join(dir, 'src', 'render', 'sky_realism.js'),
    path.join(dir, 'src', 'audio', 'world_audio.js'),
    path.join(dir, 'src', 'world', 'weather_wildlife.js'),
    path.join(dir, 'src', 'world', 'locomotion.js'),
    path.join(dir, 'src', 'world', 'genshin_gameplay.js'),
    path.join(dir, 'src', 'world', 'kaito_actions.js'),
    path.join(dir, 'src', 'world', 'kaito_skills.js'),
    path.join(dir, 'src', 'world', 'anime_hero_skills.js'),
    path.join(dir, 'src', 'world', 'character_roster.js'),
    path.join(dir, 'src', 'world', 'hero_deformation.js'),
    path.join(dir, 'src', 'world', 'character_select.js'),
    path.join(dir, 'src', 'world', 'creatures.js'),
    path.join(dir, 'src', 'world', 'dragon_rig.js'),
    path.join(dir, 'src', 'world', 'glb_grass.js'),
    ...['adventure', 'adventure_ui', 'adventure_save', 'field_guide', 'relic_sites', 'star_trials', 'starweave', 'starweave_ui', 'starwing']
      .map(name => path.join(dir, 'src', 'world', name + '.js')),
    path.join(dir, 'src', 'world', 'world_fx.js'),
    path.join(dir, 'src', 'world', 'village.js'),
    path.join(dir, 'src', 'world', 'village_detail_pack.js'),
    path.join(dir, 'src', 'world', 'npcs.js'),
    path.join(dir, 'src', 'world', 'story.js'),
    path.join(dir, 'src', 'world', 'world_map.js'),
    ...['realm_portals','realm_pirate','pirate_art','pirate_flagship'].map(name => path.join(dir, 'src', 'world', name + '.js')),
    path.join(dir, 'src', 'world', 'boss_portals.js'),
    path.join(dir, 'src', 'world', 'boss_skill_vfx.js'),
    path.join(dir, 'src', 'world', 'bosses.js'),
    path.join(dir, 'src', 'world', 'sea_king.js'),
    path.join(dir, 'src', 'world', 'sonar_titan_rig.js'),
    path.join(dir, 'src', 'world', 'nemesis_rig.js'),
    path.join(dir, 'src', 'world', 'kurogane_rig.js'),
    path.join(dir, 'src', 'world', 'aldrich_rig.js'),
    path.join(dir, 'src', 'world', 'earth_shatter.js'),
    path.join(dir, 'src', 'world', 'skill_fx.js'),
    path.join(dir, 'src', 'world', 'water_burst.js'),
    path.join(dir, 'src', 'world', 'sky_burst.js'),
    path.join(dir, 'src', 'world', 'flight_fx.js'),
    path.join(dir, 'src', 'world', 'city_metropolis.js'),
    path.join(dir, 'src', 'world', 'city_brands.js'),
    path.join(dir, 'src', 'world', 'city_storefronts.js'),
    ...['metro_streets', 'metro_pedestrians', 'metro_glazing', 'metro_storeys', 'metro_frontage', 'metro_lobby', 'metro_upstairs', 'metro_shop_interiors', 'metro_room_modules', 'metro_stairs', 'metro_lift', 'metro_finishes']
      .map(name => path.join(dir, 'src', 'world', name + '.js')),
    path.join(dir, 'src', 'world', 'cyberpunk_city.js'),
    path.join(dir, 'src', 'world', 'glb_trees.js'),
    ...['economy_inventory', 'commerce_ui', 'supercar_drive', 'street_racing', 'bounty_contracts', 'shadow_gauntlet', 'igris_skills', 'photo_mode', 'training_arena', 'training_arena_ui', 'training_roster', 'hand_grip_system']
      .map(name => path.join(dir, 'src', 'world', name + '.js'))
  ].filter((f) => fs.existsSync(f));

  const html = page();
  const m = html.match(/<script type=['"]module['"]>([\s\S]*?)<\/script>/);
  if (!m) return { ok: false, error: 'Khong tim thay <script type="module"> trong anime_open_world_rpg.html' };
  fs.writeFileSync(tmpHtmlScript, m[1], 'utf8');

  for (const f of [...targets, tmpHtmlScript]) {
    try {
      execFileSync(process.execPath, ['--check', f], { stdio: 'pipe' });
    } catch (e) {
      const label = f === tmpHtmlScript ? 'anime_open_world_rpg.html <script>' : path.relative(dir, f);
      return { ok: false, error: label + '\n' + (e.stderr ? e.stderr.toString('utf8').trim() : e.message) };
    }
  }
  return { ok: true };
}

const sseClients = new Set();
const watchers = [];

function broadcastReload(changedFile) {
  const res = checkAllSyntax();
  const stamp = new Date().toLocaleTimeString();
  if (!res.ok) {
    console.error(`\n[${stamp}] LOI CU PHAP (${changedFile}) - tam giu trang cu, sua xong se tu reload:\n${res.error}\n`);
    return;
  }
  console.log(`[${stamp}] OK (${changedFile}) -> tu dong reload ${sseClients.size} tab trinh duyet.`);
  for (const client of sseClients) {
    try { client.write('data: reload\n\n'); } catch { sseClients.delete(client); }
  }
}

// In-memory HTML cache for --prod mode (auto-invalidates whenever target file or ETag changes)
let prodHtmlCache = { target: '', etag: '', raw: null, gzip: null };

async function resolveProdHtml() {
  try {
    const st = await fs.promises.stat(prodHtmlFile);
    if (st.isFile()) return { target: prodHtmlFile, stat: st };
  } catch {}
  return { target: file, stat: await fs.promises.stat(file) };
}

async function serveHtml(req, res, isHead) {
  if (isProd) {
    const { target, stat } = await resolveProdHtml();
    const etag = makeWeakEtag(stat);
    const cacheControl = 'no-cache';

    if (etagMatches(req.headers['if-none-match'], etag)) {
      res.writeHead(304, {
        etag,
        'cache-control': cacheControl,
        vary: 'Accept-Encoding'
      });
      res.end();
      return;
    }

    if (prodHtmlCache.target !== target || prodHtmlCache.etag !== etag) {
      const raw = await fs.promises.readFile(target);
      const gzipped = await new Promise((resolve, reject) => {
        zlib.gzip(raw, { level: 6 }, (err, buf) => (err ? reject(err) : resolve(buf)));
      });
      prodHtmlCache = { target, etag, raw, gzip: gzipped };
    }

    const useGzip = acceptsGzip(req);
    const body = useGzip ? prodHtmlCache.gzip : prodHtmlCache.raw;
    const headers = {
      'content-type': MIME_TYPES['.html'],
      'content-length': body.length,
      etag,
      'cache-control': cacheControl,
      vary: 'Accept-Encoding',
      'x-content-type-options': 'nosniff'
    };
    if (useGzip) headers['content-encoding'] = 'gzip';

    res.writeHead(200, headers);
    res.end(isHead ? undefined : body);
    return;
  }

  // Dev mode: inject window.__aw / --test helpers (and /__reload SSE only if watchEnabled)
  const rawBuf = Buffer.from(page(), 'utf8');
  const useGzip = !isHead && acceptsGzip(req);
  if (useGzip) {
    const gzBuf = await new Promise((resolve, reject) => {
      zlib.gzip(rawBuf, { level: 6 }, (err, buf) => (err ? reject(err) : resolve(buf)));
    });
    res.writeHead(200, {
      'content-type': MIME_TYPES['.html'],
      'content-length': gzBuf.length,
      'content-encoding': 'gzip',
      vary: 'Accept-Encoding',
      'cache-control': 'no-store',
      'x-content-type-options': 'nosniff'
    });
    res.end(gzBuf);
    return;
  }

  res.writeHead(200, {
    'content-type': MIME_TYPES['.html'],
    'content-length': rawBuf.length,
    'cache-control': 'no-store',
    'x-content-type-options': 'nosniff'
  });
  res.end(isHead ? undefined : rawBuf);
}

async function serveStaticFile(req, res, rootDir, rel, kind, isHead, urlPath) {
  const isModels = kind === 'models';
  const isBuild = kind === 'build';
  if (!rel || rel.split('/').some((seg) => seg === '' || seg === '.' || seg === '..' || seg.startsWith('.'))) {
    res.writeHead(403, { 'content-type': 'text/plain; charset=utf-8', 'cache-control': 'no-store' });
    res.end('Forbidden');
    return;
  }

  const target = path.resolve(rootDir, rel);
  if (!target.startsWith(rootDir + path.sep)) {
    res.writeHead(403, { 'content-type': 'text/plain; charset=utf-8', 'cache-control': 'no-store' });
    res.end('Forbidden');
    return;
  }

  const ext = path.extname(target).toLowerCase();
  const contentType = isModels ? (MIME_TYPES[ext] || 'application/octet-stream') : MIME_TYPES[ext];
  if (!contentType) {
    res.writeHead(404, { 'content-type': 'text/plain; charset=utf-8' });
    res.end('Not found');
    return;
  }

  let stat;
  try {
    stat = await fs.promises.stat(target);
  } catch {
    res.writeHead(404, { 'content-type': 'text/plain; charset=utf-8' });
    res.end('Not found');
    return;
  }

  if (!stat.isFile()) {
    res.writeHead(404, { 'content-type': 'text/plain; charset=utf-8' });
    res.end('Not found');
    return;
  }

  const etag = makeWeakEtag(stat);
  let cacheControl;
  if (isProd) {
    if (isBuild) {
      const isHashedBundle = /^\/web-build\/app\.[a-f0-9]{8,}\.(?:js|css)$/i.test(urlPath);
      cacheControl = isHashedBundle
        ? 'public, max-age=31536000, immutable'
        : (ext === '.html' ? 'no-cache' : 'public, max-age=3600');
    } else {
      cacheControl = isModels ? 'public, max-age=604800, immutable' : 'public, max-age=3600';
    }
  } else if (isModels) {
    const isCacheableModel =
      urlPath === '/models/dragon_nemesis__the_infernal_wyrm.glb' ||
      urlPath.startsWith('/models/trees/') ||
      urlPath.startsWith('/models/dragons/') ||
      urlPath.startsWith('/models/grass/') ||
      urlPath.startsWith('/models/bosses/') ||
      urlPath.startsWith('/models/vehicles/') ||
      urlPath.startsWith('/models/monsters/') ||
      urlPath === '/models/deep_sea_king_monster_form.glb';
    cacheControl = isCacheableModel ? 'public, max-age=3600' : 'no-store';
  } else {
    cacheControl = 'no-store';
  }

  const isCompressible = COMPRESSIBLE_EXTS.has(ext);
  if ((isProd || isModels) && etagMatches(req.headers['if-none-match'], etag)) {
    const headers304 = { etag, 'cache-control': cacheControl };
    if (isCompressible) headers304.vary = 'Accept-Encoding';
    res.writeHead(304, headers304);
    res.end();
    return;
  }

  const useGzip = !isHead && isCompressible && acceptsGzip(req);
  const headers = {
    'content-type': contentType,
    'cache-control': cacheControl,
    etag,
    'x-content-type-options': 'nosniff'
  };
  if (isCompressible) headers.vary = 'Accept-Encoding';
  if (useGzip) {
    headers['content-encoding'] = 'gzip';
  } else {
    headers['content-length'] = stat.size;
  }

  // HEAD returns headers immediately with ZERO file read stream opened
  if (isHead) {
    res.writeHead(200, headers);
    res.end();
    return;
  }

  res.writeHead(200, headers);
  const stream = fs.createReadStream(target);
  stream.on('error', () => {
    if (!res.headersSent) {
      res.writeHead(500, { 'content-type': 'text/plain; charset=utf-8' });
      res.end('Internal server error');
    } else {
      res.destroy();
    }
  });

  if (useGzip) {
    const gzip = zlib.createGzip({ level: 6 });
    gzip.on('error', () => res.destroy());
    res.on('close', () => {
      stream.destroy();
      gzip.destroy();
    });
    stream.pipe(gzip).pipe(res);
  } else {
    res.on('close', () => stream.destroy());
    stream.pipe(res);
  }
}

const server = http.createServer(async (req, res) => {
  try {
    const method = (req.method || 'GET').toUpperCase();
    if (method !== 'GET' && method !== 'HEAD') {
      res.writeHead(405, { allow: 'GET, HEAD', 'content-type': 'text/plain; charset=utf-8' });
      res.end('Method not allowed');
      return;
    }
    const isHead = method === 'HEAD';

    const rawPath = (req.url || '/').split('?')[0];
    let p;
    try {
      p = decodeURIComponent(rawPath);
    } catch {
      res.writeHead(400, { 'content-type': 'text/plain; charset=utf-8' });
      res.end('Bad request');
      return;
    }

    if (hasTraversal(rawPath) || hasTraversal(p)) {
      res.writeHead(403, { 'content-type': 'text/plain; charset=utf-8', 'cache-control': 'no-store' });
      res.end('Forbidden');
      return;
    }

    if (p === '/healthz') {
      const payload = Buffer.from(JSON.stringify({
        ok: true,
        mode: isProd ? 'prod' : 'dev',
        bundled: isProd ? fs.existsSync(prodHtmlFile) : false,
        uptimeSec: Math.floor(process.uptime()),
        version: VERSION
      }));
      res.writeHead(200, {
        'content-type': 'application/json; charset=utf-8',
        'content-length': payload.length,
        'cache-control': 'no-store',
        'x-content-type-options': 'nosniff'
      });
      res.end(isHead ? undefined : payload);
      return;
    }

    if (p === '/__reload') {
      if (isProd || !watchEnabled) {
        res.writeHead(404, { 'content-type': 'text/plain; charset=utf-8' });
        res.end('Not found');
        return;
      }
      res.writeHead(200, {
        'content-type': 'text/event-stream',
        'cache-control': 'no-cache',
        connection: 'keep-alive'
      });
      if (isHead) {
        res.end();
        return;
      }
      res.write('retry: 1000\n\n');
      sseClients.add(res);
      req.on('close', () => sseClients.delete(res));
      return;
    }

    if (p === '/' || p === '/index.html' || p === '/anime_open_world_rpg.html') {
      await serveHtml(req, res, isHead);
      return;
    }

    if (p.startsWith('/web-build/')) {
      await serveStaticFile(req, res, buildRoot, p.slice('/web-build/'.length), 'build', isHead, p);
      return;
    }

    if (p.startsWith('/src/')) {
      await serveStaticFile(req, res, srcRoot, p.slice(5), 'src', isHead, p);
      return;
    }

    if (p.startsWith('/models/')) {
      await serveStaticFile(req, res, modelsRoot, p.slice(8), 'models', isHead, p);
      return;
    }

    if (p === '/favicon.ico') {
      res.writeHead(204, { 'cache-control': isProd ? 'public, max-age=86400' : 'no-store' });
      res.end();
      return;
    }

    res.writeHead(404, { 'content-type': 'text/plain; charset=utf-8' });
    res.end('Not found');
  } catch (e) {
    if (!res.headersSent) {
      res.writeHead(500, { 'content-type': 'text/plain; charset=utf-8' });
      res.end('Khong doc duoc tai nguyen: ' + (e && e.message ? e.message : String(e)));
    } else {
      res.destroy();
    }
  }
});

if (isProd) {
  server.keepAliveTimeout = 65000;
  server.headersTimeout = 66000;
}

let currentPort = startPort;
function listenServer() {
  if (listenHost) {
    server.listen(currentPort, listenHost);
  } else {
    server.listen(currentPort);
  }
}

server.on('error', (e) => {
  if (e.code === 'EADDRINUSE' && !explicitPort && !isProd && currentPort < startPort + 50) {
    currentPort += 1;
    listenServer();
    return;
  }
  console.error(e.code === 'EADDRINUSE'
    ? 'Cong ' + currentPort + ' dang duoc dung. Thu: node play.mjs --port=' + (currentPort + 1)
    : 'Loi server: ' + e.message);
  process.exit(1);
});

server.on('listening', () => {
  const addr = server.address();
  const boundPort = addr && typeof addr === 'object' ? addr.port : currentPort;

  if (isProd) {
    const displayHost = listenHost || '0.0.0.0';
    const hasBuildBundle = fs.existsSync(prodHtmlFile);
    console.log(`[aether-hunters] Production server v${VERSION} listening on http://${displayHost}:${boundPort} (${hasBuildBundle ? 'bundled web-build/' : 'source fallback'})`);
    console.log(`[aether-hunters] Health endpoint: http://${displayHost}:${boundPort}/healthz`);
    return;
  }

  const flags = [];
  if (args.includes('--test')) flags.push('test');
  if (args.includes('--lvl')) flags.push('lvl');
  if (args.includes('--god')) flags.push('god');
  if (!watchEnabled) flags.push('watch=0');
  const url = 'http://localhost:' + boundPort + '/' + (flags.length ? '?' + flags.join('&') : '');
  const initCheck = checkAllSyntax();
  console.log([
    '',
    '=== AETHER HUNTERS ===',
    'Game dang chay tai: ' + url,
    initCheck.ok ? 'Trang thai code: PASS (khong loi cu phap)' : 'CANH BAO CU PHAP:\n' + initCheck.error,
    watchEnabled ? 'Tu dong kiem tra & reload khi luu file: BAT' : 'Tu dong reload: TAT',
    '',
    'WASD: di chuyen | E: mo cua nha & tro chuyen | M: ban do & dich chuyen | F / 2x Space: bay len troi (Space: len, Ctrl/X: xuong, Shift: tang toc) | Space: nhay / ne song | Shift: luot / Ne Hoan Hao / boi nhanh | R/Z: rut/cat kiem | Giu chuot phai va keo: nhin quanh khi chay, tha de quay ve | Nhan chuot phai: xoay 360 do | Chuot trai/J: tan cong | 1: xoay kiem | 2: song chan dong / Loi Vu | 3/Q: Thien Long Tram | 4/V: Tinh Van Thien Giang (Chieu Troi) | C: doi goc nhin | T: camera sau lung | F3: FPS/DC | Esc: cai dat',
    flags.length ? 'Che do: ' + flags.join(', ') : 'Che do: binh thuong',
    '',
    'Nhan Ctrl+C de dung.'
  ].join('\n'));

  if (watchEnabled) {
    let timer = null;
    const onChange = (name) => {
      clearTimeout(timer);
      timer = setTimeout(() => broadcastReload(name), 220);
    };
    const watchTargets = [file, path.join(dir, 'src', 'world'), path.join(dir, 'src', 'render'), path.join(dir, 'src', 'audio')];
    for (const wt of watchTargets) {
      if (!fs.existsSync(wt)) continue;
      try {
        const w = fs.watch(wt, { persistent: true }, (_, fname) => onChange(fname || path.basename(wt)));
        watchers.push(w);
      } catch {}
    }
  }

  if (args.includes('--no-open')) return;
  if (process.platform === 'win32') {
    exec('start "" "' + url + '"');
  } else if (process.platform === 'darwin') {
    exec('open "' + url + '"');
  } else {
    exec('xdg-open "' + url + '"');
  }
});

let shuttingDown = false;
function gracefulShutdown(signal) {
  if (shuttingDown) return;
  shuttingDown = true;
  if (isProd) console.log(`[aether-hunters] Received ${signal}, shutting down gracefully...`);
  for (const w of watchers) {
    try { w.close(); } catch {}
  }
  watchers.length = 0;
  for (const client of sseClients) {
    try { client.end(); } catch {}
  }
  sseClients.clear();
  server.close(() => {
    process.exit(0);
  });
  if (typeof server.closeIdleConnections === 'function') {
    server.closeIdleConnections();
  }
  const forceTimer = setTimeout(() => {
    if (typeof server.closeAllConnections === 'function') {
      server.closeAllConnections();
    }
    process.exit(0);
  }, 4000);
  forceTimer.unref();
}

process.on('SIGTERM', () => gracefulShutdown('SIGTERM'));
process.on('SIGINT', () => gracefulShutdown('SIGINT'));

listenServer();
