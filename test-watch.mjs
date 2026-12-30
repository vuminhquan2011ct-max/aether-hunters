import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import http from 'node:http';
import { execFileSync, spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const dir = path.dirname(fileURLToPath(import.meta.url));
const once = process.argv.includes('--once');

const HTML_FILE = path.join(dir, 'anime_open_world_rpg.html');
const PLAY_FILE = path.join(dir, 'play.mjs');
const WORLD_DIR = path.join(dir, 'src', 'world');
const RENDER_DIR = path.join(dir, 'src', 'render');
const AUDIO_DIR = path.join(dir, 'src', 'audio');
const VRM_FILE = path.join(dir, 'models', 'kaito.vrm');

function checkSyntax(filePath, label) {
  try {
    execFileSync(process.execPath, ['--check', filePath], { stdio: 'pipe' });
    return { ok: true, label };
  } catch (e) {
    return { ok: false, label, detail: (e.stderr ? e.stderr.toString('utf8').trim() : e.message) };
  }
}

function checkImportsContract(html) {
  const importRe = /import\s*\{([^}]+)\}\s*from\s*['"]\.\/src\/(world|render|audio)\/([^'"]+)['"]/g;
  const issues = [];
  let m;
  while ((m = importRe.exec(html)) !== null) {
    const names = m[1].split(',').map((s) => s.trim().split(/\s+as\s+/)[0].trim()).filter(Boolean);
    const subDir = m[2];
    const modPath = path.join(dir, 'src', subDir, m[3]);
    if (!fs.existsSync(modPath)) {
      issues.push(`Thieu module: src/${subDir}/${m[3]}`);
      continue;
    }
    const modSrc = fs.readFileSync(modPath, 'utf8');
    for (const name of names) {
      const expRe = new RegExp(`export\\s+(?:async\\s+)?(?:function|const|let|var|class)\\s+${name}\\b|export\\s*\\{[^}]*\\b${name}\\b`);
      if (!expRe.test(modSrc)) issues.push(`src/${subDir}/${m[3]} thieu export '${name}'`);
    }
  }
  return issues;
}

function checkVRM() {
  if (!fs.existsSync(VRM_FILE)) return { ok: false, detail: 'Khong thay models/kaito.vrm (game se dung Kaito 3D dung san)' };
  const fd = fs.openSync(VRM_FILE, 'r');
  const buf = Buffer.alloc(12);
  fs.readSync(fd, buf, 0, 12, 0);
  fs.closeSync(fd);
  const magic = buf.toString('utf8', 0, 4);
  const size = fs.statSync(VRM_FILE).size;
  if (magic !== 'glTF' || size < 1024) return { ok: false, detail: `models/kaito.vrm khong hop le (magic=${magic}, size=${size})` };
  return { ok: true, detail: `models/kaito.vrm OK (${(size / 1048576).toFixed(2)} MB)` };
}

function httpGet(port, urlPath, collectBody = false) {
  return new Promise((resolve) => {
    const req = http.get({ host: '127.0.0.1', port, path: urlPath, timeout: 3000 }, (res) => {
      if (!collectBody) {
        res.resume();
        resolve(res.statusCode);
        return;
      }
      const chunks = [];
      res.on('data', (c) => chunks.push(c));
      res.on('end', () => resolve({ code: res.statusCode, body: Buffer.concat(chunks).toString('utf8') }));
    });
    req.on('error', () => resolve(collectBody ? { code: 0, body: '' } : 0));
    req.on('timeout', () => { req.destroy(); resolve(collectBody ? { code: 0, body: '' } : 0); });
  });
}

async function checkHttpRoutes() {
  const port = 4477;
  const child = spawn(process.execPath, [PLAY_FILE, '--no-open', '--no-watch', `--port=${port}`], {
    cwd: dir,
    stdio: 'ignore'
  });
  try {
    for (let i = 0; i < 20; i++) {
      const st = await httpGet(port, '/');
      if (st === 200) break;
      await new Promise((r) => setTimeout(r, 120));
    }
    const routes = [
      '/',
      '/src/art/starfall.png',
      '/src/vendor/three/build/three.module.min.js',
      '/src/vendor/three/examples/jsm/loaders/GLTFLoader.js',
      '/src/vendor/three-vrm/lib/three-vrm.module.min.js',
      '/src/world/adventure.css',
      '/src/world/adventure.js',
      '/src/world/adventure_save.js',
      '/src/world/adventure_ui.js',
      '/src/world/relic_sites.js',
      '/src/world/star_trials.js',
      '/src/world/starweave.js',
      '/src/world/starweave_ui.js',
      '/src/world/starweave.css',
      '/src/world/starwing.js',
      '/src/art/starweave.webp',
      '/src/art/hunter-guild.webp',
      '/src/world/field_guide.js',
      '/src/world/hunter_guild.css',
      '/src/render/genshin_toon.js',
      '/src/render/genshin_atmosphere.js',
      '/src/render/sky_realism.js',
      '/src/audio/world_audio.js',
      '/src/world/weather_wildlife.js',
      '/src/world/locomotion.js',
      '/src/world/genshin_gameplay.js',
      '/src/world/kaito_actions.js',
      '/src/world/kaito_skills.js',
      '/src/world/anime_hero_skills.js',
      '/src/world/character_roster.js',
      '/src/world/hero_deformation.js',
      '/src/world/character_select.js',
      '/src/world/creatures.js',
      '/src/world/dragon_rig.js',
      '/src/world/world_fx.js',
      '/src/world/village.js',
      '/src/world/village_detail_pack.js',
      '/src/world/npcs.js',
      '/src/world/story.js',
      '/src/world/world_map.js',
      '/src/world/boss_portals.js',
      '/src/world/realm_snow.js',
      '/src/world/realm_egypt.js',
      '/src/world/realm_ocean.js',
      '/src/world/realm_forest.js',
      '/src/world/forest_monsters.js',
      '/models/monsters/manifest.json',
      '/models/monsters/black_dragon.glb',
      '/models/monsters/the_monster.glb',
      '/models/monsters/forest_mutant.glb',
      '/models/monsters/rachnera.glb',
      '/models/monsters/miia.glb',
      '/src/world/forest_vegetation.js',
      '/src/world/grass_surface.js',
      '/models/grass/forest.glb',
      '/models/trees/forest_lod.png',
      ...['oak', 'wild', 'tree', 'banyan', 'ancient'].map(id => '/models/trees/forest_' + id + '.glb'),
      '/src/world/realm_rice.js',
      '/src/world/realm_meadow.js',
      '/src/world/meadow_hills.js',
      '/models/hills/meadow.glb',
      '/src/world/realm_celestia.js',
      '/src/world/realm_pirate.js',
      '/src/world/pirate_art.js',
      '/src/world/pirate_flagship.js',
      '/src/world/realm_portals.js',
      '/src/world/boss_skill_vfx.js',
      '/src/world/bosses.js',
      '/src/world/sea_king.js',
      '/src/world/sonar_titan_rig.js',
      '/src/world/nemesis_rig.js',
      '/models/dragon_nemesis__the_infernal_wyrm.glb',
      '/src/world/kurogane_rig.js',
      '/src/world/aldrich_rig.js',
      '/models/deep_sea_king_monster_form.glb',
      '/models/bosses/manifest.json',
      '/models/bosses/sonar_titan.glb',
      '/models/bosses/shadowflame_samurai_manifest.json',
      '/models/bosses/shadowflame_samurai.glb',
      '/models/bosses/aldrich_aetherion_manifest.json',
      '/models/bosses/aldrich_aetherion.glb',
      '/src/world/earth_shatter.js',
      '/src/world/skill_fx.js',
      '/src/world/water_burst.js',
      '/src/world/sky_burst.js',
      '/src/world/flight_fx.js',
      '/src/world/city_metropolis.js',
      '/src/world/city_brands.js',
      '/src/world/city_storefronts.js',
      '/src/world/metro_pedestrians.js',
      '/src/world/metro_storeys.js',
      '/src/world/metro_shop_interiors.js',
      '/src/world/metro_room_modules.js',
      '/src/world/cyberpunk_city.js',
      '/src/world/glb_trees.js',
      '/src/world/glb_grass.js',
      '/src/world/economy_inventory.js',
      '/src/world/commerce_ui.js',
      '/src/world/supercar_drive.js',
      '/src/world/street_racing.js',
      '/src/world/bounty_contracts.js',
      '/src/world/shadow_gauntlet.js',
      '/src/world/igris_skills.js',
      '/src/world/photo_mode.js',
      '/src/world/training_arena.js',
      '/src/world/training_arena_ui.js',
      '/src/world/training_roster.js',
      '/src/world/hand_grip_system.js',
      '/models/bosses/xeno_raven.glb',
      '/models/bosses/lowpoly_boss_monster_guy.glb',
      '/models/bosses/blindfolded_android_swordswoman_-_image_to_stl.glb',
      '/models/bosses/dark_fantasy_demon_queen.glb',
      '/models/bosses/dark_sun_gwyndolin.glb',
      '/models/vehicles/amg_gt3.glb',
      '/models/monsters/crimson_witch.glb',
      '/models/monsters/abyssal_minotaur.glb',
      '/models/grass/meadow.glb',
      '/models/kaito.vrm',
      '/models/freefire_new_gojo_coal_model.glb',
      '/models/satoru_gojo_shinjuku_battle_version__jjk.glb',
      '/models/sukuna.glb',
      '/models/ryomen_sukuna_from_jujutsu_kaisen.glb',
      '/models/one_piece_bounty_rush_shanks_yonko.glb',
      '/models/young_gojo_satoru_-_jujutsu_kaisen_ridho.mnf.glb',
      '/models/dbsz_cc_goku_base.glb',
      '/models/trees/manifest.json',
      '/models/trees/lowpoly_a.glb',
      '/models/trees/lowpoly_b.glb',
      '/models/trees/realistic_tree.glb',
      '/models/trees/ancient_tree.glb',
      '/models/trees/pine_tree.glb',
      '/models/trees/banana_tree.glb',
      '/models/dragons/manifest.json',
      '/models/dragons/velkhana.glb',
      '/models/dragons/red_dragon.glb'
    ];
    const bad = [];
    for (const r of routes) {
      const code = await httpGet(port, r);
      if (code !== 200) bad.push(`${r} -> HTTP ${code}`);
    }
    const trav = await httpGet(port, '/src/../play.mjs');
    if (trav === 200) bad.push('/src/../play.mjs bi lo file (phai 404)');
    const rootRes = await httpGet(port, '/', true);
    if (rootRes.code === 200) {
      const m = rootRes.body.match(/<script type=['"]module['"]>([\s\S]*?)<\/script>/);
      if (!m) {
        bad.push('Served / thieu <script type="module">');
      } else {
        const tmpServed = path.join(os.tmpdir(), 'aw_test_watch_served.mjs');
        fs.writeFileSync(tmpServed, m[1], 'utf8');
        const syn = checkSyntax(tmpServed, 'served / <script> (with play.mjs patch)');
        if (!syn.ok) bad.push(`Served / <script> SyntaxError: ${syn.detail}`);
      }
    }
    return bad;
  } finally {
    child.kill();
  }
}

let running = false;
async function runAll(reason = 'khoi dong') {
  if (running) return;
  running = true;
  const t0 = Date.now();
  const stamp = new Date().toLocaleTimeString();
  console.log(`\n=== [${stamp}] KIEM TRA TU DONG (${reason}) ===`);
  let failed = 0;

  try {
    // 1. Syntax checks (including all required world & render modules)
    const requiredMods = ['src/render/genshin_toon.js', 'src/render/genshin_atmosphere.js', 'src/render/sky_realism.js', 'src/audio/world_audio.js', 'weather_wildlife.js', 'nemesis_rig.js', 'locomotion.js', 'genshin_gameplay.js', 'kaito_actions.js', 'kaito_skills.js', 'anime_hero_skills.js', 'character_roster.js', 'hero_deformation.js', 'character_select.js', 'creatures.js', 'dragon_rig.js', 'world_fx.js', 'village.js', 'village_detail_pack.js', 'npcs.js', 'story.js', 'world_map.js', 'boss_portals.js', 'realm_snow.js', 'realm_egypt.js', 'realm_ocean.js', 'realm_forest.js', 'forest_monsters.js', 'realm_rice.js', 'realm_meadow.js', 'realm_celestia.js', 'realm_portals.js', 'boss_skill_vfx.js', 'bosses.js', 'sonar_titan_rig.js', 'kurogane_rig.js', 'aldrich_rig.js', 'earth_shatter.js', 'skill_fx.js', 'water_burst.js', 'sky_burst.js', 'flight_fx.js', 'city_metropolis.js', 'city_brands.js', 'city_storefronts.js', 'metro_pedestrians.js', 'metro_storeys.js', 'metro_shop_interiors.js', 'metro_room_modules.js', 'glb_trees.js', 'economy_inventory.js', 'commerce_ui.js', 'supercar_drive.js', 'street_racing.js', 'bounty_contracts.js', 'shadow_gauntlet.js', 'igris_skills.js', 'photo_mode.js', 'training_arena.js', 'training_arena_ui.js', 'training_roster.js', 'hand_grip_system.js'];
    for (const reqMod of requiredMods) {
      const fullPath = reqMod.includes('/') ? path.join(dir, reqMod) : path.join(WORLD_DIR, reqMod);
      const disp = reqMod.includes('/') ? reqMod : `src/world/${reqMod}`;
      if (!fs.existsSync(fullPath)) {
        console.error(`  [FAIL] Thieu module bat buoc: ${disp}`);
        failed++;
      }
    }
    const files = [
      [PLAY_FILE, 'play.mjs'],
      ...(fs.existsSync(RENDER_DIR) ? fs.readdirSync(RENDER_DIR).filter((f) => f.endsWith('.js')).map((f) => [path.join(RENDER_DIR, f), `src/render/${f}`]) : []),
      ...(fs.existsSync(AUDIO_DIR) ? fs.readdirSync(AUDIO_DIR).filter((f) => f.endsWith('.js')).map((f) => [path.join(AUDIO_DIR, f), `src/audio/${f}`]) : []),
      ...fs.readdirSync(WORLD_DIR).filter((f) => f.endsWith('.js')).map((f) => [path.join(WORLD_DIR, f), `src/world/${f}`])
    ];
    const html = fs.readFileSync(HTML_FILE, 'utf8');
    const m = html.match(/<script type=['"]module['"]>([\s\S]*?)<\/script>/);
    if (!m) {
      console.error('  [FAIL] anime_open_world_rpg.html: khong tim thay <script type="module">');
      failed++;
    } else {
      const tmp = path.join(os.tmpdir(), 'aw_test_watch_inline.mjs');
      fs.writeFileSync(tmp, m[1], 'utf8');
      files.push([tmp, 'anime_open_world_rpg.html <script>']);
    }

    for (const [fp, lbl] of files) {
      const res = checkSyntax(fp, lbl);
      if (res.ok) console.log(`  [PASS] Cu phap: ${lbl}`);
      else { console.error(`  [FAIL] Cu phap: ${lbl}\n${res.detail}`); failed++; }
    }

    // 2. Import/Export contract
    const contractIssues = checkImportsContract(html);
    if (contractIssues.length === 0) console.log('  [PASS] Hop dong import/export ES modules khop 100%');
    else {
      for (const it of contractIssues) console.error('  [FAIL] ' + it);
      failed += contractIssues.length;
    }

    // 3. VRM asset check
    const vrm = checkVRM();
    if (vrm.ok) console.log('  [PASS] ' + vrm.detail);
    else console.warn('  [WARN] ' + vrm.detail);

    // 4. HTTP server smoke test
    if (failed === 0) {
      const routeIssues = await checkHttpRoutes();
      if (routeIssues.length === 0) console.log('  [PASS] HTTP server phuc vu du /, /src/world/*.js, /models/kaito.vrm, /models/trees/*, /models/dragons/* & /models/bosses/* (bao mat path traversal OK)');
      else {
        for (const it of routeIssues) console.error('  [FAIL] HTTP: ' + it);
        failed += routeIssues.length;
      }
    }
  } catch (e) {
    console.error('  [FAIL] Loi kiem tra:', e.message);
    failed++;
  }

  const ms = Date.now() - t0;
  if (failed === 0) console.log(`>>> TAT CA DEU ON (${ms}ms) - san sang choi & test!`);
  else console.error(`>>> CO ${failed} LOI (${ms}ms) - sua file va luu de tu dong kiem tra lai.`);
  running = false;
  if (once) process.exit(failed ? 1 : 0);
}

await runAll('bat dau');
if (!once) {
  console.log('\nDang theo doi thay doi lien tuc (Ctrl+C de dung)...');
  let debounce = null;
  const trigger = (name) => {
    clearTimeout(debounce);
    debounce = setTimeout(() => runAll(name), 250);
  };
  for (const target of [HTML_FILE, PLAY_FILE, WORLD_DIR, RENDER_DIR, AUDIO_DIR]) {
    if (!fs.existsSync(target)) continue;
    fs.watch(target, { persistent: true }, (_, fname) => trigger(fname || path.basename(target)));
  }
}
