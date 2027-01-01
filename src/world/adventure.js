// The shrine coordinates sit on dry ground near, not on, each fast-travel pad.
const SEALS = [
  ['bloom', 'Awakened Blossom', 'Sakura Blossom Vale', 52, 16, 0xffa8bf, 60, 'Visit the stone pillar ring east of the village and press E beside the crystal to awaken the first seal.',
    'Pressed between two pages inside a sakura petal, Kaito found his mother’s ink: "Follow the starlight trail. I will keep a lantern lit on the far shore."'],
  ['wolf', 'Oath of the Wolves', 'Shadow Woods', -122, -214, 0xb99aff, 100, 'Defeat the three wolves guarding the stone ring. Do not stray far from the ruins.',
    'Three wolves once guided travelers through the woods on moonless nights. Silver bells left by those who walked before still hang around their necks.'],
  ['tide', 'Ocean Current', 'Turquoise Lagoon', 206, 74, 0x64e9ef, 130, 'Follow the glowing droplets around the lagoon shore before they fade.',
    'Whenever the harbor lanterns go dark, the ferryman gazes down into the water. Even sunken stars still remember the way home.'],
  ['wind', 'Windcrest Peak', 'Starstone Peak', 294, -358, 0xffd283, 160, 'Press F to fly through five wind rings in order. Hold Shift to boost.',
    'From high above, the cliffs form a pair of outstretched wings. The flight path you just traced was the final missing stroke.'],
  ['ember', 'Undying Embers', 'Lava Wastes', -308, 375, 0xff8460, 210, 'Survive two waves of monsters guarding the forge. Bring healing potions.',
    'The village’s first blade was forged right here. Beneath a thin bed of ash, a single ember has burned bright for three hundred years.'],
  ['zenith', 'The Final Star', 'Zenith Sanctum', -371, -477, 0xe6afff, 320, 'Unite the other five seals, then overcome the final trial atop the zenith.',
    'Six trails of starlight join into a map. Where every luminous line meets stands Kaito’s old roof, with his mother’s lantern still glowing beside the door.'],
];

// Chunk decoration runs before the adventure is constructed. Reserve the
// shrine footprints, combat clearings and every ground pickup from the start.
export const TIDE_ROUTE = [[13, 6], [5, 15], [-11, 8], [-7, -10]];
const clearings = SEALS.map(([id,,, x, z]) => ({
  x, z, r: id === 'bloom' ? 7.5 : ['wolf', 'ember', 'zenith'].includes(id) ? 11 : 4
}));
const [,,, tideX, tideZ] = SEALS.find(s => s[0] === 'tide');
for (const [dx, dz] of TIDE_ROUTE) clearings.push({x:tideX + dx, z:tideZ + dz, r:3});
export function isNearRelic(x, z, padding = 0) {
  for (const c of clearings) {
    const dx = x - c.x, dz = z - c.z, r = c.r + padding;
    if (dx * dx + dz * dz <= r * r) return true;
  }
  return false;
}

export const PATHS = [
  {name:'Blade Edge', glyph:'blade', effect:'+3 ATK per rank', detail:'Sword strikes and slash skills deal bonus damage.'},
  {name:'Stone Heart', glyph:'guard', effect:'−5% damage taken per rank', detail:'Reduces damage taken from monsters, dragons, and bosses.'},
  {name:'Wind Stride', glyph:'wind', effect:'+2 Stamina/sec per rank', detail:'Restores extra stamina even while swimming or boosting in flight.'},
];
const count = n => Number.isSafeInteger(n) && n >= 0;
const earned = (level, seals) => Math.min(12, seals + Math.floor((level - 1) / 2));
const spent = ranks => ranks.reduce((a, b) => a + b, 0);

export function createAdventure({P, G, addXp, toast, logMsg, burst, groundY}) {
  const sites = SEALS.map(([id, name, region, x, z, color, xp, task, lore], i) => ({
    id, name, region, x, y: groundY(x,z), z, color, xp, task, lore, crystals: i + 2
  }));
  const claimed = new Set();
  const ranks = [0, 0, 0];
  let tracked = 'bloom', potions = 2, cooldown = 0;
  const exists = id => sites.some(s => s.id === id);
  const locked = id => id === 'zenith' && claimed.size < 5;
  const points = () => earned(P.lvl, claimed.size) - spent(ranks);

  function track(id) {
    if (id !== null && (!exists(id) || claimed.has(id))) return false;
    tracked = id === tracked ? null : id;
    return true;
  }

  function claim(id) {
    const site = sites.find(s => s.id === id);
    if (!site || claimed.has(id) || locked(id) || P.dead) return false;
    claimed.add(id);
    G.crystals += site.crystals;
    addXp(site.xp);
    if (id === tracked || !tracked) tracked = sites.find(s => !claimed.has(s.id))?.id ?? null;
    burst(site.x, site.y + 2, site.z, 48, site.color, 8, 3);
    logMsg(site.name + ' · +' + site.xp + ' XP · +' + site.crystals + ' Aether');
    toast(id === 'zenith' ? 'TITLE UNLOCKED · STARBEARER' : 'SEAL AWAKENED · ' + site.name + '  ' + claimed.size + '/6');
    return true;
  }

  function invest(index) {
    if (!count(index) || index >= ranks.length || ranks[index] >= 4 || points() < 1) return false;
    ranks[index]++;
    logMsg(PATHS[index].name + ' · Rank ' + ranks[index]);
    return true;
  }

  function craft() {
    if (potions >= 5 || G.wood < 2 || G.crystals < 1) return false;
    G.wood -= 2;
    G.crystals--;
    potions++;
    logMsg('Brewed a Healing Potion.');
    return true;
  }

  function drink() {
    if (P.dead || cooldown > 0 || !potions || P.hp >= P.maxHp) return false;
    const heal = Math.min(P.maxHp - P.hp, Math.ceil(P.maxHp * 0.45));
    P.hp += heal;
    potions--;
    cooldown = 12;
    burst(P.pos.x, P.pos.y + 1, P.pos.z, 22, 0x65ffd2, 3.5, 2);
    toast('Healed +' + Math.round(heal) + ' HP');
    return true;
  }

  function validate(data, level = P.lvl) {
    if (!data || !Array.isArray(data.claimed) || !data.claimed.every(exists) ||
        new Set(data.claimed).size !== data.claimed.length ||
        (data.claimed.includes('zenith') && data.claimed.length !== sites.length)) return false;
    return (data.tracked === null || (exists(data.tracked) && !data.claimed.includes(data.tracked))) &&
      (data.cooldown === undefined || (Number.isFinite(data.cooldown) && data.cooldown >= 0 && data.cooldown <= 12)) &&
      count(data.potions) && data.potions <= 5 && Array.isArray(data.ranks) && data.ranks.length === PATHS.length &&
      data.ranks.every(n => count(n) && n <= 4) && spent(data.ranks) <= earned(level, data.claimed.length);
  }

  function restore(data) {
    if (!validate(data)) return false;
    claimed.clear();
    data.claimed.forEach(id => claimed.add(id));
    tracked = data.tracked;
    potions = data.potions;
    cooldown = data.cooldown ?? 0;
    ranks.splice(0, ranks.length, ...data.ranks);
    return true;
  }

  return {
    sites, claimed, ranks, track, claim, locked, invest, craft, drink, validate, restore,
    snapshot: () => ({claimed:[...claimed], tracked, potions, cooldown, ranks:ranks.slice()}),
    get tracked(){return tracked;}, get points(){return points();},
    get potions(){return potions;}, get cooldown(){return cooldown;},
    get damageBonus(){return ranks[0] * 3 + (claimed.has('zenith') ? 6 : 0);},
    get damageFactor(){return 1 - ranks[1] * 0.05;},
    update(dt) {
      if (dt <= 0 || P.dead) return;
      cooldown = Math.max(0, cooldown - dt);
      if (ranks[2]) P.st = Math.min(100, P.st + 2 * ranks[2] * dt);
    }
  };
}
