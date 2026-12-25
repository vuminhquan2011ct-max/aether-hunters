// The shrine coordinates sit on dry ground near, not on, each fast-travel pad.
const SEALS = [
  ['bloom', 'Hoa thức giấc', 'Đồng Anh Đào', 52, 16, 0xffa8bf, 60, 'Đến vòng cột đá phía đông làng và nhấn E bên viên ngọc để đánh thức ấn đầu tiên.',
    'Trong một cánh hoa ép giữa hai trang giấy, Kaito tìm thấy nét mực của mẹ: “Đi theo vệt sao. Mẹ sẽ thắp đèn ở bờ bên kia.”'],
  ['wolf', 'Lời thề của sói', 'Rừng Bóng Đêm', -122, -214, 0xb99aff, 100, 'Hạ ba con sói canh giữ vòng đá. Đừng rời xa di tích.',
    'Ba con sói từng dẫn đoàn lữ hành vượt rừng trong đêm không trăng. Trên cổ chúng vẫn còn chuông bạc của những người đi trước.'],
  ['tide', 'Dòng hải lưu', 'Hồ Ngọc Lam', 206, 74, 0x64e9ef, 130, 'Lần theo các đốm sáng quanh bờ hồ trước khi chúng tắt.',
    'Mỗi khi đèn cảng tắt, người lái đò lại nhìn xuống nước. Những ngôi sao đã chìm vẫn nhớ đường về nhà.'],
  ['wind', 'Đỉnh đón gió', 'Đỉnh Sao Đá', 294, -358, 0xffd283, 160, 'Dùng F để bay qua năm vòng gió theo thứ tự. Giữ Shift để tăng tốc.',
    'Từ trên cao, các vách đá ghép thành một đôi cánh. Đường bay ban nãy chính là nét vẽ cuối cùng còn thiếu.'],
  ['ember', 'Tro tàn bất diệt', 'Đất Dung Nham', -308, 375, 0xff8460, 210, 'Vượt qua hai đợt quái bảo vệ lò rèn. Hãy mang theo bình thuốc.',
    'Lưỡi kiếm đầu tiên của làng được rèn ở đây. Trong lớp tro mỏng, một hòn than vẫn đỏ suốt ba trăm năm.'],
  ['zenith', 'Ngôi sao cuối', 'Cấm Địa Thiên Đỉnh', -371, -477, 0xe6afff, 320, 'Hợp nhất năm ấn còn lại rồi vượt thử thách cuối cùng trên thiên đỉnh.',
    'Sáu vệt sáng nối thành bản đồ. Ở nơi các đường sáng gặp nhau là mái nhà cũ của Kaito, với ngọn đèn mẹ vẫn để bên cửa.'],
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
  {name:'Kiếm phong', glyph:'blade', effect:'+3 sát thương mỗi bậc', detail:'Đòn kiếm và kỹ năng chém gây thêm sát thương.'},
  {name:'Thạch tâm', glyph:'guard', effect:'−5% sát thương nhận mỗi bậc', detail:'Giảm sát thương từ quái vật, rồng và boss.'},
  {name:'Phong hành', glyph:'wind', effect:'+2 thể lực/giây mỗi bậc', detail:'Hồi thêm thể lực cả khi đang bơi hoặc tăng tốc trên không.'},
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
    toast(id === 'zenith' ? 'DANH HIỆU · NGƯỜI DẪN SAO' : 'ĐÃ MỞ ẤN · ' + site.name + '  ' + claimed.size + '/6');
    return true;
  }

  function invest(index) {
    if (!count(index) || index >= ranks.length || ranks[index] >= 4 || points() < 1) return false;
    ranks[index]++;
    logMsg(PATHS[index].name + ' · Bậc ' + ranks[index]);
    return true;
  }

  function craft() {
    if (potions >= 5 || G.wood < 2 || G.crystals < 1) return false;
    G.wood -= 2;
    G.crystals--;
    potions++;
    logMsg('Đã pha một bình hồi phục.');
    return true;
  }

  function drink() {
    if (P.dead || cooldown > 0 || !potions || P.hp >= P.maxHp) return false;
    const heal = Math.min(P.maxHp - P.hp, Math.ceil(P.maxHp * 0.45));
    P.hp += heal;
    potions--;
    cooldown = 12;
    burst(P.pos.x, P.pos.y + 1, P.pos.z, 22, 0x65ffd2, 3.5, 2);
    toast('Hồi phục +' + Math.round(heal) + ' HP');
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
