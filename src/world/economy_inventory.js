// Aether Hunters — Wave 47 Economy, 20-Category City Shops, Inventory, Timed Food Buffs & 3-Slot Relic Charms.
// 100% headless Node safe, strictly zero NaN, strictly zero exponent calls.

export const CHARM_SLOTS = 3;
export const STARTING_COINS = 350;
const MAX_COINS = 99999999;
const MAX_STACK = 99;
const MAX_ACTIVE_BUFFS = 8;

const clamp = (v, min, max) => (v < min ? min : v > max ? max : v);
const safeInt = (v, fallback = 0) => (Number.isFinite(v) ? Math.floor(v) : fallback);
const safeNum = (v, fallback = 0) => (Number.isFinite(v) ? v : fallback);

/* ============================================================================
 * 20 CITY BRAND CATEGORIES (+ 'general' FALLBACK) METADATA
 * Mirrors all 20 BRAND_CATEGORIES keys in src/world/city_brands.js
 * ============================================================================ */

export const CATEGORY_META = Object.freeze({
  cafe:       { key: 'cafe',       labelVN: 'Cà Phê Đặc Sản',          jpTag: '珈琲',   icon: '☕', accent: '#ffb86c', subtitle: 'Rang mộc thủ công · Phục hồi Thể lực & Tốc độ' },
  bakery:     { key: 'bakery',     labelVN: 'Tiệm Bánh Mì',            jpTag: '焼菓',   icon: '🥐', accent: '#ffc857', subtitle: 'Bánh nướng bơ vàng nóng giòn mỗi giờ' },
  patisserie: { key: 'patisserie', labelVN: 'Bánh Ngọt & Trà',         jpTag: '洋菓',   icon: '🍰', accent: '#ff8ec4', subtitle: 'Bánh mousse tinh tế · Gia tăng Giáp & Bạo kích' },
  ramen:      { key: 'ramen',      labelVN: 'Quán Mì Ramen',           jpTag: '麺屋',   icon: '🍜', accent: '#ff6e42', subtitle: 'Nước dùng hầm 18 giờ · Bùng nổ Sát thương' },
  izakaya:    { key: 'izakaya',    labelVN: 'Izakaya & Sushi',         jpTag: '酒場',   icon: '🍣', accent: '#ff8c42', subtitle: 'Hải sản tươi & xiên nướng · Đột phá Bạo kích' },
  bookstore:  { key: 'bookstore',  labelVN: 'Nhà Sách & Manga',        jpTag: '書店',   icon: '📚', accent: '#76e8c0', subtitle: 'Cổ ngữ, bí kíp chiến thuật & bùa trí tuệ' },
  fashion:    { key: 'fashion',    labelVN: 'Thời Trang Cao Cấp',      jpTag: '服飾',   icon: '👗', accent: '#ffa6c4', subtitle: 'Phục trang tinh hoa Aether · Nhanh nhẹn & Thanh lịch' },
  gallery:    { key: 'gallery',    labelVN: 'Phòng Tranh & Nghệ Thuật', jpTag: '画廊',   icon: '🎨', accent: '#6ec4ff', subtitle: 'Huy hiệu nghệ nhân & triển lãm ánh sáng Shinkai' },
  florist:    { key: 'florist',    labelVN: 'Tiệm Hoa & Vườn Kính',    jpTag: '花苑',   icon: '🌸', accent: '#ff7eb8', subtitle: 'Trâm hoa & trà thảo mộc · Gia tăng Sinh lực' },
  jewelry:    { key: 'jewelry',    labelVN: 'Trang Sức & Kim Hoàn',    jpTag: '宝石',   icon: '💍', accent: '#f7d87c', subtitle: 'Đá quý hoàng gia · Bùa Hộ Mệnh thượng hạng' },
  karaoke:    { key: 'karaoke',    labelVN: 'Karaoke & Phòng Hát VIP', jpTag: 'カラオケ', icon: '🎤', accent: '#ff44cc', subtitle: 'Âm nhạc bùng nổ · Buff Hưng Phấn chiến đấu' },
  arcade:     { key: 'arcade',     labelVN: 'Trung Tâm Arcade',        jpTag: '遊技',   icon: '🕹️', accent: '#38f2ff', subtitle: 'Thử thách tốc độ phản xạ · Hưng Phấn & Bạo kích' },
  cinema:     { key: 'cinema',     labelVN: 'Rạp Chiếu Phim',          jpTag: '劇場',   icon: '🎬', accent: '#ffd24c', subtitle: 'Điện ảnh IMAX Tinh Tú · Tiếp thêm nhiệt huyết' },
  vinyl:      { key: 'vinyl',      labelVN: 'Đĩa Than & Âm Nhạc',      jpTag: '音盤',   icon: '🎵', accent: '#b378ff', subtitle: 'Âm thanh analog huyền ảo · Nhịp điệu tinh anh' },
  hotel:      { key: 'hotel',      labelVN: 'Khách Sạn',               jpTag: '酒店',   icon: '🏨', accent: '#f7d478', subtitle: 'Phòng VIP nghỉ dưỡng · Hồi đầy HP & đón bình minh' },
  tech:       { key: 'tech',       labelVN: 'Tập Đoàn Công Nghệ',      jpTag: '電脳',   icon: '⚡', accent: '#4af2ff', subtitle: 'Lõi Cyber Overclock & thiết bị tương lai' },
  bank:       { key: 'bank',       labelVN: 'Ngân Hàng & Tài Chính',   jpTag: '銀行',   icon: '🏦', accent: '#f0c75e', subtitle: 'Quỹ đầu tư cổ tức & Đồng Xu May Mắn Hoàng Gia' },
  clinic:     { key: 'clinic',     labelVN: 'Bệnh Viện & Phòng Khám',  jpTag: '医療',   icon: '🏥', accent: '#38e4b8', subtitle: 'Y thuật Bạch Liên · Hồi phục toàn diện & dược phẩm' },
  dojo:       { key: 'dojo',       labelVN: 'Võ Đường & Hội Quán',     jpTag: '道場',   icon: '🥋', accent: '#e84c3d', subtitle: 'Hộ phù kiếm đạo & tinh thần võ sĩ bất khuất' },
  media:      { key: 'media',      labelVN: 'Truyền Thông & Thương Mại', jpTag: '放送', icon: '📡', accent: '#ff5e7e', subtitle: 'Hào quang danh tiếng & ống kính quang học Aether' },
  general:    { key: 'general',    labelVN: 'Thương Hội Aether',       jpTag: '商会',   icon: '🏪', accent: '#e8d4a2', subtitle: 'Nhu yếu phẩm, thuốc hồi phục & bùa lữ hành cơ bản' },
});

/* ============================================================================
 * ITEM DEFINITIONS (64 CURATED ITEMS ACROSS ALL 20 CITY CATEGORIES + GENERAL)
 * ============================================================================ */

function defItem(spec) {
  return Object.freeze({
    id: spec.id,
    name: spec.name,
    category: spec.category,
    type: spec.type, // 'food' | 'drink' | 'potion' | 'charm' | 'service'
    icon: spec.icon,
    price: spec.price,
    rarity: spec.rarity || 'common', // 'common' | 'rare' | 'epic' | 'legendary'
    desc: spec.desc,
    buffName: spec.buffName || spec.name,
    duration: spec.duration || 0,
    healPct: spec.healPct || 0,
    healFlat: spec.healFlat || 0,
    staminaPct: spec.staminaPct || 0,
    staminaFlat: spec.staminaFlat || 0,
    advanceTimeTo: spec.advanceTimeTo != null ? spec.advanceTimeTo : null,
    grantItemId: spec.grantItemId || null,
    grantItemQty: spec.grantItemQty || 0,
    potionsGrant: spec.potionsGrant || 0,
    cashbackCoins: spec.cashbackCoins || 0,
    altCashbackCoins: spec.altCashbackCoins || 0,
    stats: Object.freeze({
      atkMult: spec.stats?.atkMult || 0,
      speedMult: spec.stats?.speedMult || 0,
      critBonus: spec.stats?.critBonus || 0,
      defMult: spec.stats?.defMult || 0,
      maxHpBonus: spec.stats?.maxHpBonus || 0,
      staminaMult: spec.stats?.staminaMult || 0,
    }),
  });
}

const RAW_ITEMS = [
  // 1. CAFE
  defItem({
    id: 'cafe_espresso_moc',
    name: 'Espresso Rang Mộc',
    category: 'cafe',
    type: 'drink',
    icon: '☕',
    price: 45,
    rarity: 'common',
    desc: 'Hương cà phê cao nguyên đậm đà giúp bước chân thanh thoát.',
    buffName: 'Tỉnh Táo Espresso',
    duration: 90,
    healPct: 0.25,
    staminaPct: 0.50,
    stats: { speedMult: 0.18 },
  }),
  defItem({
    id: 'cafe_tra_sua_aether',
    name: 'Trà Sữa Trân Châu Aether',
    category: 'cafe',
    type: 'drink',
    icon: '🧋',
    price: 55,
    rarity: 'rare',
    desc: 'Trân châu đường nâu óng ánh tiếp đầy thể lực tức thì.',
    buffName: 'Ngọt Ngào Aether',
    duration: 90,
    healPct: 0.30,
    staminaPct: 0.65,
    stats: { staminaMult: 0.30 },
  }),
  defItem({
    id: 'cafe_coldbrew_tinh_tu',
    name: 'Cold Brew Tinh Tú',
    category: 'cafe',
    type: 'drink',
    icon: '🧊',
    price: 75,
    rarity: 'rare',
    desc: 'Ủ lạnh 16 giờ cùng cánh hoa sao, tăng toàn diện tốc chiến.',
    buffName: 'Tinh Hoa Cold Brew',
    duration: 105,
    healPct: 0.35,
    staminaPct: 0.55,
    stats: { atkMult: 0.12, speedMult: 0.10, staminaMult: 0.15 },
  }),

  // 2. BAKERY
  defItem({
    id: 'bakery_croissant_bo',
    name: 'Bánh Sừng Bò Bơ Vàng',
    category: 'bakery',
    type: 'food',
    icon: '🥐',
    price: 40,
    rarity: 'common',
    desc: 'Croissant bơ Pháp nhiều lớp giòn rụm, tăng tốc độ và sức bền.',
    buffName: 'Hương Bơ Vàng',
    duration: 90,
    healPct: 0.35,
    staminaPct: 0.50,
    stats: { speedMult: 0.20, staminaMult: 0.20 },
  }),
  defItem({
    id: 'bakery_baguette_thao_moc',
    name: 'Bánh Mì Nướng Thảo Mộc',
    category: 'bakery',
    type: 'food',
    icon: '🥖',
    price: 50,
    rarity: 'common',
    desc: 'Ổ bánh mì giòn thơm hương hương thảo, củng cố phòng ngự.',
    buffName: 'Vững Vàng Thảo Mộc',
    duration: 90,
    healPct: 0.45,
    staminaPct: 0.30,
    stats: { defMult: 0.15 },
  }),
  defItem({
    id: 'bakery_brioche_mat_ong',
    name: 'Bánh Brioche Mật Ong',
    category: 'bakery',
    type: 'food',
    icon: '🍞',
    price: 70,
    rarity: 'rare',
    desc: 'Bánh mềm phủ mật ong rừng giúp gia tăng sinh lực bền bỉ.',
    buffName: 'Mật Ong Ấm Áp',
    duration: 120,
    healPct: 0.55,
    staminaPct: 0.35,
    stats: { maxHpBonus: 25, defMult: 0.12 },
  }),

  // 3. PATISSERIE
  defItem({
    id: 'patisserie_mousse_anh_dao',
    name: 'Bánh Mousse Anh Đào',
    category: 'patisserie',
    type: 'food',
    icon: '🍰',
    price: 60,
    rarity: 'rare',
    desc: 'Lớp kem hoa anh đào mềm mịn, hồi phục sâu và tăng 20% Giáp.',
    buffName: 'Hộ Vệ Anh Đào',
    duration: 90,
    healPct: 0.50,
    staminaPct: 0.30,
    stats: { defMult: 0.20 },
  }),
  defItem({
    id: 'patisserie_macaron_tinh_van',
    name: 'Hộp Macaron Tinh Vân',
    category: 'patisserie',
    type: 'food',
    icon: '🧁',
    price: 75,
    rarity: 'rare',
    desc: 'Sáu vị macaron rực rỡ kích thích độ chuẩn xác trong từng đòn đánh.',
    buffName: 'Sắc Màu Tinh Vân',
    duration: 90,
    healPct: 0.40,
    staminaPct: 0.45,
    stats: { critBonus: 0.14, speedMult: 0.12 },
  }),
  defItem({
    id: 'patisserie_tra_chieu_hoang_gia',
    name: 'Set Trà Chiều Hoàng Gia',
    category: 'patisserie',
    type: 'food',
    icon: '🫖',
    price: 95,
    rarity: 'epic',
    desc: 'Tháp bánh 3 tầng cùng trà bá tước, tăng mạnh công thủ toàn diện.',
    buffName: 'Khí Chất Hoàng Gia',
    duration: 120,
    healPct: 0.65,
    staminaPct: 0.65,
    stats: { atkMult: 0.15, defMult: 0.15, staminaMult: 0.25 },
  }),

  // 4. RAMEN
  defItem({
    id: 'ramen_hoa_long',
    name: 'Ramen Hỏa Long Cay Nồng',
    category: 'ramen',
    type: 'food',
    icon: '🍜',
    price: 65,
    rarity: 'rare',
    desc: 'Tô mì cay rực lửa Hỏa Long giúp bùng nổ +22% Sát thương.',
    buffName: 'Hỏa Long Nộ Diễm',
    duration: 90,
    healPct: 0.55,
    staminaPct: 0.35,
    stats: { atkMult: 0.22 },
  }),
  defItem({
    id: 'ramen_tonkotsu_hoang_kim',
    name: 'Ramen Tonkotsu Hoàng Kim',
    category: 'ramen',
    type: 'food',
    icon: '🍲',
    price: 80,
    rarity: 'rare',
    desc: 'Nước dùng xương hầm đậm đặc kèm trứng lòng đào, hồi 75% HP.',
    buffName: 'Tinh Túy Tonkotsu',
    duration: 105,
    healPct: 0.75,
    staminaPct: 0.40,
    stats: { atkMult: 0.16, maxHpBonus: 30 },
  }),
  defItem({
    id: 'ramen_tsukemen_loi_dinh',
    name: 'Mì Lạnh Tsukemen Lôi Đình',
    category: 'ramen',
    type: 'food',
    icon: '🥢',
    price: 90,
    rarity: 'epic',
    desc: 'Sợi mì dai lạnh chấm sốt tiêu Tứ Xuyên bùng phát sát thương chí mạng.',
    buffName: 'Lôi Đình Chiến Ý',
    duration: 105,
    healPct: 0.60,
    staminaPct: 0.45,
    stats: { atkMult: 0.18, critBonus: 0.12 },
  }),

  // 5. IZAKAYA
  defItem({
    id: 'izakaya_sushi_ca_hoi',
    name: 'Sushi Cá Hồi Hoàng Kim',
    category: 'izakaya',
    type: 'food',
    icon: '🍣',
    price: 85,
    rarity: 'epic',
    desc: 'Lát cá hồi béo ngậy phủ vảy vàng Aether, tăng vọt +25% Bạo kích.',
    buffName: 'Nhãn Quan Hoàng Kim',
    duration: 90,
    healPct: 0.60,
    staminaPct: 0.35,
    stats: { critBonus: 0.25 },
  }),
  defItem({
    id: 'izakaya_yakitori_than_hong',
    name: 'Xiên Nướng Yakitori Than Hồng',
    category: 'izakaya',
    type: 'food',
    icon: '🍢',
    price: 55,
    rarity: 'common',
    desc: 'Thịt gà nướng than hoa đậm vị sốt tare truyền thống.',
    buffName: 'Nhiệt Huyết Than Hồng',
    duration: 90,
    healPct: 0.45,
    staminaPct: 0.40,
    stats: { atkMult: 0.16, staminaMult: 0.15 },
  }),
  defItem({
    id: 'izakaya_sake_nguyet_anh',
    name: 'Trà Sake Nguyệt Ảnh',
    category: 'izakaya',
    type: 'drink',
    icon: '🍶',
    price: 95,
    rarity: 'epic',
    desc: 'Thức uống ủ gạo thơm dịu dưới ánh trăng, tăng công lẫn bạo kích.',
    buffName: 'Nguyệt Ảnh Xuất Chiêu',
    duration: 105,
    healPct: 0.50,
    staminaPct: 0.40,
    stats: { atkMult: 0.20, critBonus: 0.14 },
  }),

  // 6. JEWELRY
  defItem({
    id: 'charm_nhan_ngoc_bao',
    name: 'Nhẫn Ngọc Bảo Tinh Tú',
    category: 'jewelry',
    type: 'charm',
    icon: '💍',
    price: 220,
    rarity: 'epic',
    desc: 'Bùa Hộ Mệnh chế tác từ đá sao tinh khiết, gia tăng sát thương chí mạng.',
    stats: { atkMult: 0.16, critBonus: 0.08 },
  }),
  defItem({
    id: 'charm_vong_co_kim_cuong',
    name: 'Dây Chuyền Kim Cương Aether',
    category: 'jewelry',
    type: 'charm',
    icon: '💎',
    price: 260,
    rarity: 'legendary',
    desc: 'Viên kim cương bất hoại nâng cao sinh lực tối đa và lớp giáp tinh tú.',
    stats: { defMult: 0.18, maxHpBonus: 40 },
  }),
  defItem({
    id: 'charm_khuyen_tai_nguyet_thach',
    name: 'Khuyên Tai Nguyệt Thạch',
    category: 'jewelry',
    type: 'charm',
    icon: '🌙',
    price: 190,
    rarity: 'rare',
    desc: 'Ánh nguyệt thạch dịu nhẹ giúp ra đòn chuẩn xác và hồi thể lực nhanh.',
    stats: { critBonus: 0.12, staminaMult: 0.20 },
  }),

  // 7. DOJO
  defItem({
    id: 'charm_ho_phu_kiem_dao',
    name: 'Hộ Phù Kiếm Đạo',
    category: 'dojo',
    type: 'charm',
    icon: '⚔️',
    price: 210,
    rarity: 'epic',
    desc: 'Ấn phù khắc kiếm ý cổ đại của võ đường, tăng trực tiếp +18% ATK.',
    stats: { atkMult: 0.18 },
  }),
  defItem({
    id: 'charm_dai_den_vo_thanh',
    name: 'Đai Lưng Võ Thánh',
    category: 'dojo',
    type: 'charm',
    icon: '🥋',
    price: 245,
    rarity: 'legendary',
    desc: 'Chứng nhận bậc thầy võ học, cân bằng hoàn hảo giữa công, thủ và sinh lực.',
    stats: { atkMult: 0.14, defMult: 0.15, maxHpBonus: 20 },
  }),
  defItem({
    id: 'dojo_tra_vo_si',
    name: 'Trà Đạo Võ Sĩ',
    category: 'dojo',
    type: 'drink',
    icon: '🍵',
    price: 60,
    rarity: 'rare',
    desc: 'Matcha đánh tay đậm đặc giúp tĩnh tâm và gia tăng uy lực xuất chiêu.',
    buffName: 'Tĩnh Tâm Kiếm Ý',
    duration: 90,
    healPct: 0.40,
    staminaPct: 0.60,
    stats: { atkMult: 0.15, staminaMult: 0.20 },
  }),

  // 8. TECH
  defItem({
    id: 'charm_loi_cyber_overclock',
    name: 'Lõi Cyber Overclock',
    category: 'tech',
    type: 'charm',
    icon: '⚡',
    price: 250,
    rarity: 'legendary',
    desc: 'Vi xử lý ép xung lượng tử: +15% Tốc độ di chuyển & +12% Bạo kích.',
    stats: { speedMult: 0.15, critBonus: 0.12 },
  }),
  defItem({
    id: 'charm_chip_aether_shield',
    name: 'Chip Trường Lực Aether',
    category: 'tech',
    type: 'charm',
    icon: '🔋',
    price: 230,
    rarity: 'epic',
    desc: 'Tạo lớp khiên điện từ siêu nhẹ: +22% Giáp & +25% Hồi Thể lực.',
    stats: { defMult: 0.22, staminaMult: 0.25 },
  }),
  defItem({
    id: 'tech_nuoc_tang_luc_neon',
    name: 'Nước Tăng Lực Neon Volt',
    category: 'tech',
    type: 'drink',
    icon: '🧪',
    price: 65,
    rarity: 'rare',
    desc: 'Nước điện giải neon nạp ngay 80% Thể lực và đẩy nhanh tốc độ.',
    buffName: 'Xung Nhịp Neon',
    duration: 90,
    healPct: 0.30,
    staminaPct: 0.80,
    stats: { speedMult: 0.16, critBonus: 0.10 },
  }),

  // 9. FLORIST
  defItem({
    id: 'charm_tram_hoa_anh_dao',
    name: 'Trâm Hoa Anh Đào',
    category: 'florist',
    type: 'charm',
    icon: '🌸',
    price: 195,
    rarity: 'epic',
    desc: 'Cánh hoa anh đào bất diệt ướp tinh chất Aether: +35 Max HP & +15% Giáp.',
    stats: { maxHpBonus: 35, defMult: 0.15 },
  }),
  defItem({
    id: 'charm_vong_hoa_phong_lan',
    name: 'Vòng Hoa Phong Lan Rừng',
    category: 'florist',
    type: 'charm',
    icon: '💐',
    price: 185,
    rarity: 'rare',
    desc: 'Hương hoa rừng thanh khiết giúp di chuyển nhẹ nhàng và bền bỉ.',
    stats: { speedMult: 0.10, staminaMult: 0.30, maxHpBonus: 20 },
  }),
  defItem({
    id: 'florist_tra_hoa_cuc',
    name: 'Trà Hoa Cúc Mật Rừng',
    category: 'florist',
    type: 'drink',
    icon: '🌼',
    price: 45,
    rarity: 'common',
    desc: 'Hồi phục êm dịu 55% HP và nâng cao sức đề kháng trong 90 giây.',
    buffName: 'An Yên Thảo Mộc',
    duration: 90,
    healPct: 0.55,
    staminaPct: 0.35,
    stats: { defMult: 0.15, staminaMult: 0.20 },
  }),

  // 10. FASHION
  defItem({
    id: 'charm_ao_choang_aether',
    name: 'Áo Choàng Thời Trang Aether',
    category: 'fashion',
    type: 'charm',
    icon: '🧥',
    price: 225,
    rarity: 'epic',
    desc: 'Thiết kế dệt từ sợi quang tinh tú: +12% Tốc độ, +20 Max HP & +10% Giáp.',
    stats: { speedMult: 0.12, maxHpBonus: 20, defMult: 0.10 },
  }),
  defItem({
    id: 'charm_kinh_mat_shibuya',
    name: 'Kính Mát Hoàng Hôn Shibuya',
    category: 'fashion',
    type: 'charm',
    icon: '🕶️',
    price: 175,
    rarity: 'rare',
    desc: 'Phụ kiện thời thượng khóa mục tiêu sắc bén: +14% Bạo kích & +8% Tốc độ.',
    stats: { critBonus: 0.14, speedMult: 0.08 },
  }),
  defItem({
    id: 'charm_khan_lua_tinh_ha',
    name: 'Khăn Lụa Tinh Hà',
    category: 'fashion',
    type: 'charm',
    icon: '🧣',
    price: 200,
    rarity: 'rare',
    desc: 'Lụa mềm óng ánh giúp tăng lực đánh và phục hồi thể lực mượt mà.',
    stats: { atkMult: 0.12, staminaMult: 0.25 },
  }),

  // 11. GALLERY
  defItem({
    id: 'charm_huy_hieu_hoa_si',
    name: 'Huy Hiệu Danh Họa Shinkai',
    category: 'gallery',
    type: 'charm',
    icon: '🎨',
    price: 215,
    rarity: 'epic',
    desc: 'Kỷ vật từ phòng tranh ánh sáng: +14% ATK & +10% Bạo kích.',
    stats: { atkMult: 0.14, critBonus: 0.10 },
  }),
  defItem({
    id: 'charm_mat_day_thuy_tinh',
    name: 'Mặt Dây Thủy Tinh Quang Phổ',
    category: 'gallery',
    type: 'charm',
    icon: '🔮',
    price: 205,
    rarity: 'rare',
    desc: 'Khúc xạ ánh sáng bảo vệ chủ nhân: +16% Giáp & +25 Max HP.',
    stats: { defMult: 0.16, maxHpBonus: 25 },
  }),
  defItem({
    id: 'gallery_ve_trien_lam',
    name: 'Vé Thưởng Lãm Ánh Sáng',
    category: 'gallery',
    type: 'service',
    icon: '🖼️',
    price: 50,
    rarity: 'common',
    desc: 'Đắm chìm trong tác phẩm nghệ thuật: nhận ngay Buff Cảm Hứng 120s.',
    buffName: 'Cảm Hứng Quang Phổ',
    duration: 120,
    staminaPct: 0.45,
    stats: { critBonus: 0.14, defMult: 0.12 },
  }),

  // 12. BOOKSTORE
  defItem({
    id: 'charm_dau_trang_co_ngu',
    name: 'Dấu Trang Cổ Ngữ Aether',
    category: 'bookstore',
    type: 'charm',
    icon: '🔖',
    price: 185,
    rarity: 'rare',
    desc: 'Ghi chép cổ ngữ thất truyền: +12% ATK, +10% Bạo kích & +15% Thể lực.',
    stats: { atkMult: 0.12, critBonus: 0.10, staminaMult: 0.15 },
  }),
  defItem({
    id: 'charm_bi_kip_hanh_gia',
    name: 'Bí Kíp Lữ Hành Tinh Tú',
    category: 'bookstore',
    type: 'charm',
    icon: '📖',
    price: 195,
    rarity: 'rare',
    desc: 'Cẩm nang chinh phục 6 vùng đất: +14% Tốc độ & +25% Hồi Thể lực.',
    stats: { speedMult: 0.14, staminaMult: 0.25 },
  }),
  defItem({
    id: 'bookstore_so_tay_chien_thuat',
    name: 'Sổ Tay Chiến Thuật Đặc Biệt',
    category: 'bookstore',
    type: 'food',
    icon: '📘',
    price: 55,
    rarity: 'common',
    desc: 'Nghiên cứu điểm yếu đối thủ: +16% Bạo kích & +10% ATK trong 120s.',
    buffName: 'Chiến Thuật Minh Mẫn',
    duration: 120,
    staminaPct: 0.25,
    stats: { critBonus: 0.16, atkMult: 0.10 },
  }),

  // 13. VINYL
  defItem({
    id: 'charm_dia_nhac_huyen_ao',
    name: 'Đĩa Nhạc Huyền Ảo',
    category: 'vinyl',
    type: 'charm',
    icon: '💿',
    price: 210,
    rarity: 'epic',
    desc: 'Bản thu âm giới hạn: +10% Bạo kích, +10% Tốc độ & +10% ATK.',
    stats: { critBonus: 0.10, speedMult: 0.10, atkMult: 0.10 },
  }),
  defItem({
    id: 'charm_tai_nghe_lo_fi',
    name: 'Tai Nghe Lo-Fi Ngân Hà',
    category: 'vinyl',
    type: 'charm',
    icon: '🎧',
    price: 185,
    rarity: 'rare',
    desc: 'Giai điệu êm ái giúp giữ nhịp thở đều: +30% Hồi Thể lực & +12% Giáp.',
    stats: { staminaMult: 0.30, defMult: 0.12 },
  }),
  defItem({
    id: 'vinyl_nghe_nhac_phong_thu',
    name: 'Phiên Nghe Đĩa Than VIP',
    category: 'vinyl',
    type: 'service',
    icon: '🎶',
    price: 55,
    rarity: 'common',
    desc: 'Thư giãn trong phòng âm thanh chuẩn: +14% Tốc độ & +25% Thể lực (120s).',
    buffName: 'Giai Điệu Ngân Hà',
    duration: 120,
    staminaPct: 0.60,
    stats: { speedMult: 0.14, staminaMult: 0.25 },
  }),

  // 14. MEDIA
  defItem({
    id: 'charm_the_nha_bao_vip',
    name: 'Thẻ Đặc Quyền Truyền Thông',
    category: 'media',
    type: 'charm',
    icon: '🪪',
    price: 220,
    rarity: 'epic',
    desc: 'Thẻ VIP toàn Thành Phố Aether: +14% Tốc độ & +12% ATK.',
    stats: { speedMult: 0.14, atkMult: 0.12 },
  }),
  defItem({
    id: 'charm_ong_kinh_quang_hoc',
    name: 'Ống Kính Quang Học Aether',
    category: 'media',
    type: 'charm',
    icon: '📷',
    price: 200,
    rarity: 'rare',
    desc: 'Thấu kính bắt trọn từng khoảnh khắc: +16% Bạo kích & +15 Max HP.',
    stats: { critBonus: 0.16, maxHpBonus: 15 },
  }),
  defItem({
    id: 'media_goi_phat_song',
    name: 'Gói Phỏng Vấn Người Hùng',
    category: 'media',
    type: 'service',
    icon: '🎙️',
    price: 60,
    rarity: 'rare',
    desc: 'Lên sóng truyền hình toàn thành phố: Buff Hào Quang +18% ATK (120s).',
    buffName: 'Hào Quang Danh Tiếng',
    duration: 120,
    staminaPct: 0.50,
    stats: { atkMult: 0.18, critBonus: 0.10 },
  }),

  // 15. HOTEL
  defItem({
    id: 'service_hotel_vip',
    name: 'Nghỉ Dưỡng Phòng VIP Khách Sạn',
    category: 'hotel',
    type: 'service',
    icon: '🛏️',
    price: 90,
    rarity: 'epic',
    desc: 'Hồi đầy 100% HP & Thể lực, chuyển thời gian sang 08:00 sáng và nhận Buff Thư Thái.',
    buffName: 'Bình Minh Thư Thái',
    duration: 120,
    healPct: 1.0,
    staminaPct: 1.0,
    advanceTimeTo: 8,
    stats: { defMult: 0.12, staminaMult: 0.20 },
  }),
  defItem({
    id: 'service_hotel_spa',
    name: 'Liệu Trình Suối Nước Nóng Onsen',
    category: 'hotel',
    type: 'service',
    icon: '♨️',
    price: 70,
    rarity: 'rare',
    desc: 'Ngâm khoáng nóng hồi 100% HP & Thể lực, tăng +30 Max HP trong 120s.',
    buffName: 'Khoáng Nóng Hồi Sinh',
    duration: 120,
    healPct: 1.0,
    staminaPct: 1.0,
    stats: { maxHpBonus: 30, staminaMult: 0.25 },
  }),
  defItem({
    id: 'hotel_bua_sang_buffet',
    name: 'Bữa Sáng Buffet Hoàng Gia',
    category: 'hotel',
    type: 'food',
    icon: '🍽️',
    price: 80,
    rarity: 'rare',
    desc: 'Bữa tiệc buffet thịnh soạn hồi 70% HP & Thể lực, tăng +15% ATK & Giáp.',
    buffName: 'No Đủ Hoàng Gia',
    duration: 120,
    healPct: 0.70,
    staminaPct: 0.70,
    stats: { atkMult: 0.15, defMult: 0.15 },
  }),

  // 16. CLINIC
  defItem({
    id: 'service_clinic_bach_lien',
    name: 'Gói Hồi Phục Bạch Liên',
    category: 'clinic',
    type: 'service',
    icon: '🏥',
    price: 85,
    rarity: 'epic',
    desc: 'Điều trị hồi đầy 100% HP & Thể lực ngay lập tức + tặng kèm 2× Thuốc Bạch Liên.',
    buffName: 'Phước Lành Bạch Liên',
    duration: 90,
    healPct: 1.0,
    staminaPct: 1.0,
    grantItemId: 'clinic_thuoc_bach_lien',
    grantItemQty: 2,
    potionsGrant: 2,
    stats: { defMult: 0.10 },
  }),
  defItem({
    id: 'clinic_thuoc_bach_lien',
    name: 'Thuốc Hồi Phục Bạch Liên',
    category: 'clinic',
    type: 'potion',
    icon: '🧪',
    price: 45,
    rarity: 'common',
    desc: 'Dược phẩm tinh chế hồi tức thì 65% HP & 35% Thể lực khi cần kíp.',
    healPct: 0.65,
    staminaPct: 0.35,
  }),
  defItem({
    id: 'clinic_vitamin_aether',
    name: 'Tinh Chất Vitamin Aether',
    category: 'clinic',
    type: 'potion',
    icon: '💊',
    price: 70,
    rarity: 'rare',
    desc: 'Phục hồi 50% HP & 100% Thể lực, củng cố +20 Max HP & +18% Giáp (120s).',
    buffName: 'Khỏe Khoắn Aether',
    duration: 120,
    healPct: 0.50,
    staminaPct: 1.0,
    stats: { maxHpBonus: 20, defMult: 0.18 },
  }),

  // 17. KARAOKE
  defItem({
    id: 'service_karaoke_ngan_ha',
    name: 'Vé Hát Karaoke Ngân Hà',
    category: 'karaoke',
    type: 'service',
    icon: '🎤',
    price: 65,
    rarity: 'rare',
    desc: 'Hát thỏa thích trong phòng ánh sáng neon: Buff Hưng Phấn +15% ATK & +12% Tốc (120s).',
    buffName: 'Hưng Phấn Ngân Hà',
    duration: 120,
    staminaPct: 0.65,
    stats: { atkMult: 0.15, speedMult: 0.12 },
  }),
  defItem({
    id: 'service_karaoke_song_ca',
    name: 'Phòng VIP Song Ca Aether',
    category: 'karaoke',
    type: 'service',
    icon: '🌟',
    price: 95,
    rarity: 'epic',
    desc: 'Sân khấu VIP đầy cảm xúc: hồi 100% Thể lực + Buff Hưng Phấn Cực Đại (120s).',
    buffName: 'Hưng Phấn Cực Đại',
    duration: 120,
    healPct: 0.35,
    staminaPct: 1.0,
    stats: { atkMult: 0.20, speedMult: 0.15, critBonus: 0.10 },
  }),
  defItem({
    id: 'karaoke_cocktail_neon',
    name: 'Mocktail Trái Cây Neon',
    category: 'karaoke',
    type: 'drink',
    icon: '🍹',
    price: 50,
    rarity: 'common',
    desc: 'Ly mocktail mát lạnh rực rỡ tăng tốc độ và bạo kích 90s.',
    buffName: 'Sảng Khoái Neon',
    duration: 90,
    healPct: 0.35,
    staminaPct: 0.50,
    stats: { speedMult: 0.12, critBonus: 0.10 },
  }),

  // 18. ARCADE
  defItem({
    id: 'service_arcade_combo',
    name: 'Vé Chơi Game Arcade VIP',
    category: 'arcade',
    type: 'service',
    icon: '🕹️',
    price: 60,
    rarity: 'rare',
    desc: 'Chinh phục máy thùng kỷ lục: Buff Hưng Phấn +15% ATK, +12% Tốc & +10% Bạo kích (120s).',
    buffName: 'Hưng Phấn Arcade',
    duration: 120,
    staminaPct: 0.55,
    stats: { atkMult: 0.15, speedMult: 0.12, critBonus: 0.10 },
  }),
  defItem({
    id: 'charm_tay_cam_hoang_kim',
    name: 'Bùa Tay Cầm Hoàng Kim',
    category: 'arcade',
    type: 'charm',
    icon: '🎮',
    price: 200,
    rarity: 'epic',
    desc: 'Kỷ vật nhà vô địch Arcade: +14% Bạo kích & +10% Tốc độ phản xạ.',
    stats: { critBonus: 0.14, speedMult: 0.10 },
  }),
  defItem({
    id: 'arcade_soda_pixel',
    name: 'Soda Pixel Bạc Hà',
    category: 'arcade',
    type: 'drink',
    icon: '🥤',
    price: 40,
    rarity: 'common',
    desc: 'Soda có ga mát lạnh nạp nhanh 65% Thể lực & +15% Tốc độ (90s).',
    buffName: 'Bứt Tốc Pixel',
    duration: 90,
    healPct: 0.25,
    staminaPct: 0.65,
    stats: { speedMult: 0.15 },
  }),

  // 19. CINEMA
  defItem({
    id: 'service_cinema_imax',
    name: 'Vé Chiếu Phim IMAX Tinh Tú',
    category: 'cinema',
    type: 'service',
    icon: '🎬',
    price: 65,
    rarity: 'rare',
    desc: 'Thưởng thức siêu phẩm màn ảnh rộng: hồi 50% HP & Buff Hưng Phấn +15% ATK, +12% Tốc (120s).',
    buffName: 'Hưng Phấn Điện Ảnh',
    duration: 120,
    healPct: 0.50,
    staminaPct: 0.60,
    stats: { atkMult: 0.15, speedMult: 0.12 },
  }),
  defItem({
    id: 'cinema_bap_rang_caramel',
    name: 'Combo Bắp Rang Caramel',
    category: 'cinema',
    type: 'food',
    icon: '🍿',
    price: 45,
    rarity: 'common',
    desc: 'Bắp rang giòn thơm ngọt dịu, tăng +14% Giáp & +12% Tốc độ (90s).',
    buffName: 'Giòn Tan Caramel',
    duration: 90,
    healPct: 0.40,
    staminaPct: 0.40,
    stats: { defMult: 0.14, speedMult: 0.12 },
  }),
  defItem({
    id: 'cinema_tra_dao_cam_sa',
    name: 'Trà Đào Cam Sả Rạp Phim',
    category: 'cinema',
    type: 'drink',
    icon: '🍑',
    price: 40,
    rarity: 'common',
    desc: 'Thức uống mát lành tiếp thêm +25% Hồi Thể lực trong 90s.',
    buffName: 'Thanh Mát Đào Sả',
    duration: 90,
    healPct: 0.30,
    staminaPct: 0.55,
    stats: { staminaMult: 0.25 },
  }),

  // 20. BANK
  defItem({
    id: 'service_bank_quy_dau_tu',
    name: 'Đầu Tư Quỹ Ngân Hàng',
    category: 'bank',
    type: 'service',
    icon: '🏦',
    price: 180,
    rarity: 'legendary',
    desc: 'Mở quỹ ưu đãi: hoàn cổ tức +60🪙 & tặng Bùa Đồng Xu May Mắn (hoặc hoàn +100🪙 + Buff Thịnh Vượng nếu đã có).',
    buffName: 'Thịnh Vượng Tài Lộc',
    duration: 120,
    grantItemId: 'charm_dong_xu_may_man',
    grantItemQty: 1,
    cashbackCoins: 60,
    altCashbackCoins: 100,
    stats: { atkMult: 0.12, critBonus: 0.12 },
  }),
  defItem({
    id: 'charm_dong_xu_may_man',
    name: 'Đồng Xu May Mắn Aether',
    category: 'bank',
    type: 'charm',
    icon: '🪙',
    price: 230,
    rarity: 'legendary',
    desc: 'Đồng xu vàng đúc tại Ngân Hàng Trung Ương: +12% Bạo kích, +10% ATK & +10% Tốc độ.',
    stats: { critBonus: 0.12, atkMult: 0.10, speedMult: 0.10 },
  }),
  defItem({
    id: 'service_bank_ket_sat_bao_ho',
    name: 'Gói Bảo Hiểm Hoàng Gia',
    category: 'bank',
    type: 'service',
    icon: '🛡️',
    price: 75,
    rarity: 'rare',
    desc: 'Kích hoạt lá chắn bảo hộ VIP: hồi 60% HP, +25% Giáp & +25 Max HP (120s).',
    buffName: 'Hộ Thuẫn Kim Tiền',
    duration: 120,
    healPct: 0.60,
    staminaPct: 0.40,
    stats: { defMult: 0.25, maxHpBonus: 25 },
  }),

  // 21. GENERAL (FALLBACK)
  defItem({
    id: 'general_banh_mi_hanh_gia',
    name: 'Bánh Mì Lữ Hành',
    category: 'general',
    type: 'food',
    icon: '🥖',
    price: 35,
    rarity: 'common',
    desc: 'Khẩu phần tiện lợi cho mọi hành trình, hồi 35% HP & +12% Tốc độ.',
    buffName: 'Bước Chân Lữ Hành',
    duration: 75,
    healPct: 0.35,
    staminaPct: 0.45,
    stats: { speedMult: 0.12 },
  }),
  defItem({
    id: 'general_thuoc_hoi_phuc',
    name: 'Bình Hồi Phục Thương Hội',
    category: 'general',
    type: 'potion',
    icon: '⚗️',
    price: 45,
    rarity: 'common',
    desc: 'Bình thuốc tiêu chuẩn giúp hồi ngay 55% HP và 30% Thể lực.',
    healPct: 0.55,
    staminaPct: 0.30,
  }),
  defItem({
    id: 'charm_bua_lu_hanh',
    name: 'Bùa Hộ Mệnh Lữ Hành',
    category: 'general',
    type: 'charm',
    icon: '🧭',
    price: 150,
    rarity: 'rare',
    desc: 'Bùa hộ mệnh khởi đầu cho thợ săn tinh tú: +10% ATK, +10% Giáp & +15 Max HP.',
    stats: { atkMult: 0.10, defMult: 0.10, maxHpBonus: 15 },
  }),
];

export const ITEMS_BY_ID = Object.freeze(
  Object.fromEntries(RAW_ITEMS.map((item) => [item.id, item]))
);

const _catalogMap = {};
for (const key of Object.keys(CATEGORY_META)) {
  _catalogMap[key] = Object.freeze(RAW_ITEMS.filter((it) => it.category === key));
}
export const SHOP_CATALOG = Object.freeze(_catalogMap);

/* ============================================================================
 * ECONOMY, INVENTORY, CHARMS & TIMED BUFFS ENGINE
 * ============================================================================ */

export function createEconomyInventory(opts = {}) {
  const startCoins = Number.isFinite(opts.startingCoins) && opts.startingCoins >= 0
    ? clamp(Math.floor(opts.startingCoins), 0, MAX_COINS)
    : STARTING_COINS;

  let coins = startCoins;
  const inventory = new Map(); // itemId -> qty
  const equippedCharms = Array(CHARM_SLOTS).fill(null); // [itemId | null, ...]
  let activeBuffs = []; // [{ id, itemId, name, icon, category, remaining, duration, stats, accent }]

  const stats = {
    totalEarned: startCoins,
    totalSpent: 0,
    totalPurchases: 0,
    itemsUsed: 0,
    servicesUsed: 0,
  };

  function normalizeCategory(category) {
    const key = typeof category === 'string' ? category.trim().toLowerCase() : '';
    return Object.prototype.hasOwnProperty.call(SHOP_CATALOG, key) ? key : 'general';
  }

  function getCoins() {
    return coins;
  }

  function addCoins(n, reason = '') {
    const amt = safeInt(n, 0);
    if (amt <= 0) return coins;
    const prev = coins;
    coins = clamp(coins + amt, 0, MAX_COINS);
    const delta = coins - prev;
    if (delta > 0) {
      stats.totalEarned = clamp(stats.totalEarned + delta, 0, MAX_COINS);
      if (typeof opts.onCoinsChange === 'function') {
        try {
          opts.onCoinsChange({ coins, delta, reason: String(reason || '') });
        } catch {
          // Ignore callback errors
        }
      }
    }
    return coins;
  }

  function spendCoins(n) {
    if (!Number.isFinite(n)) return false;
    const cost = Math.floor(n);
    if (cost < 0) return false;
    if (cost === 0) return true;
    if (coins < cost) return false;
    coins -= cost;
    stats.totalSpent = clamp(stats.totalSpent + cost, 0, MAX_COINS);
    if (typeof opts.onCoinsChange === 'function') {
      try {
        opts.onCoinsChange({ coins, delta: -cost, reason: 'spend' });
      } catch {
        // Ignore callback errors
      }
    }
    return true;
  }

  function getEquippedSlotOf(itemId) {
    for (let i = 0; i < CHARM_SLOTS; i++) {
      if (equippedCharms[i] === itemId) return i;
    }
    return -1;
  }

  function getInventory() {
    const out = [];
    for (const [itemId, qty] of inventory.entries()) {
      const item = ITEMS_BY_ID[itemId];
      if (!item || qty <= 0) continue;
      out.push({
        itemId,
        qty,
        equippedSlot: getEquippedSlotOf(itemId),
        item,
      });
    }
    const order = { charm: 0, potion: 1, food: 2, drink: 3, service: 4 };
    out.sort((a, b) => {
      const oa = order[a.item.type] ?? 9;
      const ob = order[b.item.type] ?? 9;
      if (oa !== ob) return oa - ob;
      return a.item.name.localeCompare(b.item.name, 'vi');
    });
    return out;
  }

  function addItem(itemId, qty = 1) {
    const item = ITEMS_BY_ID[itemId];
    const amount = safeInt(qty, 0);
    if (!item || amount <= 0) {
      return { ok: false, itemId: String(itemId || ''), qty: 0, totalQty: 0, message: 'Vật phẩm không hợp lệ.' };
    }
    const prev = inventory.get(itemId) || 0;
    const next = clamp(prev + amount, 1, MAX_STACK);
    inventory.set(itemId, next);
    return {
      ok: true,
      itemId,
      qty: next - prev,
      totalQty: next,
      item,
      message: `Đã thêm ${item.name} ×${next - prev}`,
    };
  }

  function applyBuffFromItem(item) {
    if (!item || !(item.duration > 0)) return null;
    const hasStats =
      item.stats.atkMult !== 0 ||
      item.stats.speedMult !== 0 ||
      item.stats.critBonus !== 0 ||
      item.stats.defMult !== 0 ||
      item.stats.maxHpBonus !== 0 ||
      item.stats.staminaMult !== 0;
    if (!hasStats) return null;

    const meta = CATEGORY_META[item.category] || CATEGORY_META.general;
    const buffEntry = {
      id: item.id,
      itemId: item.id,
      name: item.buffName || item.name,
      icon: item.icon,
      category: item.category,
      accent: meta.accent,
      remaining: item.duration,
      duration: item.duration,
      stats: { ...item.stats },
    };

    const existingIdx = activeBuffs.findIndex((b) => b.itemId === item.id);
    if (existingIdx >= 0) {
      activeBuffs[existingIdx] = buffEntry;
    } else {
      if (activeBuffs.length >= MAX_ACTIVE_BUFFS) {
        activeBuffs.shift();
      }
      activeBuffs.push(buffEntry);
    }
    return { ...buffEntry, stats: { ...buffEntry.stats } };
  }

  function applyDirectEffects(item, ctx = {}) {
    const effects = {
      healPct: item.healPct || 0,
      healFlat: item.healFlat || 0,
      staminaPct: item.staminaPct || 0,
      staminaFlat: item.staminaFlat || 0,
      hpRestored: 0,
      staminaRestored: 0,
      advanceTimeTo: item.advanceTimeTo,
      potionsAdded: 0,
      coinBonus: 0,
      grantedItem: null,
      grantedQty: 0,
      buffApplied: null,
    };

    // Apply HP / Stamina directly if a player handle is passed in ctx
    const player = ctx?.P || ctx?.player || null;
    if (player && Number.isFinite(player.hp) && Number.isFinite(player.maxHp) && player.maxHp > 0) {
      if (effects.healPct > 0 || effects.healFlat > 0) {
        const gain = Math.round(player.maxHp * effects.healPct + effects.healFlat);
        const before = player.hp;
        player.hp = clamp(player.hp + gain, 0, player.maxHp);
        effects.hpRestored = Math.max(0, Math.round(player.hp - before));
      }
      if (Number.isFinite(player.st) && (effects.staminaPct > 0 || effects.staminaFlat > 0)) {
        const maxSt = Number.isFinite(player.maxSt) && player.maxSt > 0 ? player.maxSt : 100;
        const stGain = maxSt * effects.staminaPct + effects.staminaFlat;
        const beforeSt = player.st;
        player.st = clamp(player.st + stGain, 0, maxSt);
        effects.staminaRestored = Math.max(0, Math.round(player.st - beforeSt));
      }
    }

    // Apply timed buff if defined
    effects.buffApplied = applyBuffFromItem(item);

    // Handle Bank / Clinic bonus item grants & cashback dividends
    if (item.grantItemId && ITEMS_BY_ID[item.grantItemId] && item.grantItemQty > 0) {
      const targetItem = ITEMS_BY_ID[item.grantItemId];
      if (targetItem.type === 'charm') {
        const alreadyOwned = (inventory.get(targetItem.id) || 0) > 0;
        if (!alreadyOwned) {
          addItem(targetItem.id, 1);
          effects.grantedItem = targetItem;
          effects.grantedQty = 1;
          if (item.cashbackCoins > 0) {
            addCoins(item.cashbackCoins, 'bank_dividend');
            effects.coinBonus = item.cashbackCoins;
          }
        } else {
          const altCoins = item.altCashbackCoins > 0 ? item.altCashbackCoins : item.cashbackCoins;
          if (altCoins > 0) {
            addCoins(altCoins, 'bank_dividend');
            effects.coinBonus = altCoins;
          }
        }
      } else {
        const added = addItem(targetItem.id, item.grantItemQty);
        if (added.ok) {
          effects.grantedItem = targetItem;
          effects.grantedQty = added.qty;
        }
        if (item.cashbackCoins > 0) {
          addCoins(item.cashbackCoins, 'dividend');
          effects.coinBonus = item.cashbackCoins;
        }
      }
    } else if (item.cashbackCoins > 0) {
      addCoins(item.cashbackCoins, 'dividend');
      effects.coinBonus = item.cashbackCoins;
    }

    if (item.potionsGrant > 0) {
      effects.potionsAdded = item.potionsGrant;
    }

    // Time-of-day advance hook (e.g., Hotel VIP morning 08:00)
    if (effects.advanceTimeTo != null && typeof ctx?.onAdvanceTime === 'function') {
      try {
        ctx.onAdvanceTime(effects.advanceTimeTo);
      } catch {
        // Ignore callback errors
      }
    }

    return effects;
  }

  function useItem(itemId, ctx = {}) {
    const item = ITEMS_BY_ID[itemId];
    if (!item) {
      return { ok: false, message: 'Vật phẩm không tồn tại.' };
    }
    if (item.type === 'charm') {
      return { ok: false, message: 'Bùa hộ mệnh cần được trang bị vào 1 trong 3 ô.' };
    }
    if (item.type === 'service') {
      return { ok: false, message: 'Dịch vụ được kích hoạt ngay tại cửa hàng.' };
    }
    const owned = inventory.get(itemId) || 0;
    if (owned <= 0) {
      return { ok: false, message: `Bạn không có ${item.name} trong hành trang.` };
    }

    if (owned === 1) {
      inventory.delete(itemId);
    } else {
      inventory.set(itemId, owned - 1);
    }
    stats.itemsUsed += 1;

    const effects = applyDirectEffects(item, ctx);
    const parts = [`Đã dùng ${item.icon} ${item.name}`];
    if (effects.healPct > 0) parts.push(`hồi ${Math.round(effects.healPct * 100)}% HP`);
    if (effects.buffApplied) parts.push(`Buff ${effects.buffApplied.duration}s`);

    return {
      ok: true,
      item,
      remainingQty: inventory.get(itemId) || 0,
      effects,
      activeBuffs: getActiveBuffs(),
      multipliers: getStatMultipliers(),
      message: parts.join(' · '),
    };
  }

  function equipCharm(slotIdx, itemId) {
    const idx = Number.isInteger(slotIdx) ? slotIdx : -1;
    if (idx < 0 || idx >= CHARM_SLOTS) {
      return { ok: false, message: `Ô trang bị không hợp lệ (chọn 0–${CHARM_SLOTS - 1}).` };
    }
    const item = ITEMS_BY_ID[itemId];
    if (!item || item.type !== 'charm') {
      return { ok: false, message: 'Chỉ có thể trang bị Bùa Hộ Mệnh vào ô này.' };
    }
    if ((inventory.get(itemId) || 0) <= 0) {
      return { ok: false, message: `Bạn chưa sở hữu ${item.name}.` };
    }

    // Prevent equipping duplicate charm ID in two slots simultaneously; move cleanly if already equipped
    const prevSlot = getEquippedSlotOf(itemId);
    if (prevSlot === idx) {
      return {
        ok: true,
        slotIdx: idx,
        itemId,
        item,
        equipped: getEquippedCharms(),
        multipliers: getStatMultipliers(),
        message: `${item.name} đã ở ô ${idx + 1}.`,
      };
    }
    if (prevSlot >= 0) {
      equippedCharms[prevSlot] = null;
    }

    const replacedItemId = equippedCharms[idx];
    equippedCharms[idx] = itemId;

    return {
      ok: true,
      slotIdx: idx,
      itemId,
      item,
      replacedItemId,
      equipped: getEquippedCharms(),
      multipliers: getStatMultipliers(),
      message: `Đã trang bị ${item.icon} ${item.name} vào Ô ${idx + 1}`,
    };
  }

  function unequipCharm(slotIdx) {
    const idx = Number.isInteger(slotIdx) ? slotIdx : -1;
    if (idx < 0 || idx >= CHARM_SLOTS) {
      return { ok: false, message: `Ô trang bị không hợp lệ (chọn 0–${CHARM_SLOTS - 1}).` };
    }
    const currentId = equippedCharms[idx];
    if (!currentId) {
      return { ok: false, message: `Ô ${idx + 1} đang trống.` };
    }
    equippedCharms[idx] = null;
    const removedItem = ITEMS_BY_ID[currentId] || null;
    return {
      ok: true,
      slotIdx: idx,
      removedItemId: currentId,
      item: removedItem,
      equipped: getEquippedCharms(),
      multipliers: getStatMultipliers(),
      message: `Đã tháo ${removedItem ? removedItem.name : currentId} khỏi Ô ${idx + 1}`,
    };
  }

  function getEquippedCharms() {
    return equippedCharms.map((itemId, slotIdx) => {
      if (!itemId || !ITEMS_BY_ID[itemId]) return null;
      return {
        slotIdx,
        itemId,
        item: ITEMS_BY_ID[itemId],
      };
    });
  }

  function getActiveBuffs() {
    return activeBuffs.map((b) => ({
      id: b.id,
      itemId: b.itemId,
      name: b.name,
      icon: b.icon,
      category: b.category,
      accent: b.accent,
      remaining: b.remaining,
      duration: b.duration,
      stats: { ...b.stats },
    }));
  }

  function getStatMultipliers() {
    let atkAdd = 0;
    let speedAdd = 0;
    let critAdd = 0;
    let defAdd = 0;
    let maxHpAdd = 0;
    let staminaAdd = 0;

    // 1. Equipped 3-slot Relic Charms
    for (let i = 0; i < CHARM_SLOTS; i++) {
      const id = equippedCharms[i];
      const item = id ? ITEMS_BY_ID[id] : null;
      if (!item || item.type !== 'charm') continue;
      atkAdd += safeNum(item.stats.atkMult, 0);
      speedAdd += safeNum(item.stats.speedMult, 0);
      critAdd += safeNum(item.stats.critBonus, 0);
      defAdd += safeNum(item.stats.defMult, 0);
      maxHpAdd += safeNum(item.stats.maxHpBonus, 0);
      staminaAdd += safeNum(item.stats.staminaMult, 0);
    }

    // 2. Active timed Food / Drink / Venue Service Buffs
    for (let i = 0; i < activeBuffs.length; i++) {
      const b = activeBuffs[i];
      if (!b || !(b.remaining > 0) || !b.stats) continue;
      atkAdd += safeNum(b.stats.atkMult, 0);
      speedAdd += safeNum(b.stats.speedMult, 0);
      critAdd += safeNum(b.stats.critBonus, 0);
      defAdd += safeNum(b.stats.defMult, 0);
      maxHpAdd += safeNum(b.stats.maxHpBonus, 0);
      staminaAdd += safeNum(b.stats.staminaMult, 0);
    }

    const round3 = (n) => Math.round(n * 1000) / 1000;
    return {
      atkMult: round3(clamp(1 + atkAdd, 1.0, 2.5)),
      speedMult: round3(clamp(1 + speedAdd, 1.0, 1.85)),
      critBonus: round3(clamp(critAdd, 0.0, 0.75)),
      defMult: round3(clamp(1 + defAdd, 1.0, 2.2)),
      maxHpBonus: Math.round(clamp(maxHpAdd, 0, 500)),
      staminaMult: round3(clamp(1 + staminaAdd, 1.0, 2.5)),
    };
  }

  function getShopCatalog(category) {
    const resolved = normalizeCategory(category);
    const meta = CATEGORY_META[resolved] || CATEGORY_META.general;
    const list = SHOP_CATALOG[resolved] || SHOP_CATALOG.general;
    return {
      category: resolved,
      labelVN: meta.labelVN,
      jpTag: meta.jpTag,
      icon: meta.icon,
      accent: meta.accent,
      subtitle: meta.subtitle,
      items: list.map((it) => ({
        ...it,
        stats: { ...it.stats },
        ownedQty: inventory.get(it.id) || 0,
        equippedSlot: getEquippedSlotOf(it.id),
      })),
    };
  }

  function buyFromShop(category, itemId, ctx = {}) {
    const resolved = normalizeCategory(category);
    const list = SHOP_CATALOG[resolved] || SHOP_CATALOG.general;
    const item = list.find((it) => it.id === itemId);
    if (!item) {
      return {
        ok: false,
        reason: 'item_not_in_shop',
        category: resolved,
        coins,
        message: 'Mặt hàng không có tại cửa hàng này.',
      };
    }

    if (coins < item.price) {
      return {
        ok: false,
        reason: 'insufficient_coins',
        needed: item.price,
        coins,
        item,
        category: resolved,
        message: `Cần ${item.price} 🪙 (hiện có ${coins} 🪙).`,
      };
    }

    if (!spendCoins(item.price)) {
      return {
        ok: false,
        reason: 'spend_failed',
        coins,
        message: 'Giao dịch không thể hoàn tất.',
      };
    }

    stats.totalPurchases += 1;

    // Venue Services execute immediately upon purchase
    if (item.type === 'service') {
      stats.servicesUsed += 1;
      const effects = applyDirectEffects(item, ctx);
      const notes = [`Đã dùng ${item.icon} ${item.name}`];
      if (effects.advanceTimeTo != null) notes.push('Chuyển sang 08:00 sáng');
      if (effects.grantedItem) notes.push(`+${effects.grantedQty} ${effects.grantedItem.name}`);
      if (effects.coinBonus > 0) notes.push(`+${effects.coinBonus} 🪙 cổ tức`);
      if (effects.buffApplied) notes.push(`Buff ${effects.buffApplied.duration}s`);

      return {
        ok: true,
        category: resolved,
        item,
        spent: item.price,
        coins,
        autoApplied: true,
        effects,
        multipliers: getStatMultipliers(),
        message: notes.join(' · '),
      };
    }

    // Food / Drink / Potion / Charm added to inventory
    addItem(item.id, 1);

    let effects = null;
    let autoApplied = false;
    let equippedSlot = getEquippedSlotOf(item.id);
    let message = `Đã mua ${item.icon} ${item.name} (−${item.price} 🪙)`;

    if (ctx?.autoUse && (item.type === 'food' || item.type === 'drink' || item.type === 'potion')) {
      const used = useItem(item.id, ctx);
      if (used.ok) {
        effects = used.effects;
        autoApplied = true;
        message = used.message;
      }
    } else if (ctx?.autoEquip && item.type === 'charm' && equippedSlot < 0) {
      const emptyIdx = equippedCharms.findIndex((s) => s === null);
      if (emptyIdx >= 0) {
        const eq = equipCharm(emptyIdx, item.id);
        if (eq.ok) {
          equippedSlot = emptyIdx;
          autoApplied = true;
          message = `Đã mua & trang bị ${item.icon} ${item.name} vào Ô ${emptyIdx + 1}`;
        }
      }
    }

    return {
      ok: true,
      category: resolved,
      item,
      spent: item.price,
      coins,
      ownedQty: inventory.get(item.id) || 0,
      equippedSlot,
      autoApplied,
      effects,
      multipliers: getStatMultipliers(),
      message,
    };
  }

  function update(dt) {
    if (!Number.isFinite(dt) || dt <= 0) return { activeCount: activeBuffs.length, expired: [] };
    if (activeBuffs.length === 0) return { activeCount: 0, expired: [] };

    const expired = [];
    const next = [];
    for (let i = 0; i < activeBuffs.length; i++) {
      const b = activeBuffs[i];
      const rem = b.remaining - dt;
      if (Number.isFinite(rem) && rem > 0) {
        b.remaining = rem;
        next.push(b);
      } else {
        expired.push(b.itemId);
      }
    }
    activeBuffs = next;
    return { activeCount: activeBuffs.length, expired };
  }

  function snapshot() {
    const invObj = {};
    for (const [id, qty] of inventory.entries()) {
      if (ITEMS_BY_ID[id] && Number.isSafeInteger(qty) && qty > 0) {
        invObj[id] = clamp(qty, 1, MAX_STACK);
      }
    }
    return {
      version: 1,
      coins,
      inventory: invObj,
      equippedCharms: equippedCharms.map((id) => (id && ITEMS_BY_ID[id] ? id : null)),
      activeBuffs: activeBuffs
        .filter((b) => b && ITEMS_BY_ID[b.itemId] && Number.isFinite(b.remaining) && b.remaining > 0)
        .map((b) => ({
          itemId: b.itemId,
          remaining: Math.round(b.remaining * 100) / 100,
          duration: b.duration,
        })),
      stats: { ...stats },
    };
  }

  function validate(data) {
    // Legacy save compatibility: undefined/null means pre-Wave-47 save and MUST validate cleanly
    if (data === undefined || data === null) return true;
    if (typeof data !== 'object' || Array.isArray(data)) return false;
    if (data.coins !== undefined && (!Number.isFinite(data.coins) || data.coins < 0)) return false;
    if (data.inventory !== undefined && (typeof data.inventory !== 'object' || data.inventory === null || Array.isArray(data.inventory))) {
      return false;
    }
    if (data.equippedCharms !== undefined && !Array.isArray(data.equippedCharms)) return false;
    if (data.activeBuffs !== undefined && !Array.isArray(data.activeBuffs)) return false;
    return true;
  }

  function resetToDefaults() {
    coins = startCoins;
    inventory.clear();
    for (let i = 0; i < CHARM_SLOTS; i++) equippedCharms[i] = null;
    activeBuffs = [];
    stats.totalEarned = startCoins;
    stats.totalSpent = 0;
    stats.totalPurchases = 0;
    stats.itemsUsed = 0;
    stats.servicesUsed = 0;
  }

  function restore(data) {
    // Tolerate undefined, null, primitives, or partially corrupted legacy payloads cleanly
    if (data === undefined || data === null || typeof data !== 'object' || Array.isArray(data)) {
      resetToDefaults();
      return true;
    }

    // 1. Coins
    if (Number.isFinite(data.coins) && data.coins >= 0) {
      coins = clamp(Math.floor(data.coins), 0, MAX_COINS);
    } else {
      coins = startCoins;
    }

    // 2. Inventory
    inventory.clear();
    if (data.inventory && typeof data.inventory === 'object' && !Array.isArray(data.inventory)) {
      for (const [itemId, rawQty] of Object.entries(data.inventory)) {
        if (!ITEMS_BY_ID[itemId]) continue;
        const q = safeInt(rawQty, 0);
        if (q > 0) {
          inventory.set(itemId, clamp(q, 1, MAX_STACK));
        }
      }
    }

    // 3. Equipped Charms (deduplicated, valid charm type, strictly 3 slots)
    for (let i = 0; i < CHARM_SLOTS; i++) equippedCharms[i] = null;
    const seenCharms = new Set();
    if (Array.isArray(data.equippedCharms)) {
      for (let i = 0; i < CHARM_SLOTS && i < data.equippedCharms.length; i++) {
        const cid = data.equippedCharms[i];
        if (typeof cid !== 'string') continue;
        const item = ITEMS_BY_ID[cid];
        if (!item || item.type !== 'charm' || seenCharms.has(cid)) continue;
        // Ensure charm is present in inventory if it was saved equipped
        if ((inventory.get(cid) || 0) <= 0) {
          inventory.set(cid, 1);
        }
        equippedCharms[i] = cid;
        seenCharms.add(cid);
      }
    }

    // 4. Active Timed Buffs
    activeBuffs = [];
    const seenBuffs = new Set();
    if (Array.isArray(data.activeBuffs)) {
      for (let i = 0; i < data.activeBuffs.length && activeBuffs.length < MAX_ACTIVE_BUFFS; i++) {
        const raw = data.activeBuffs[i];
        if (!raw || typeof raw !== 'object') continue;
        const item = ITEMS_BY_ID[raw.itemId];
        if (!item || !(item.duration > 0) || seenBuffs.has(item.id)) continue;
        const rem = safeNum(raw.remaining, 0);
        if (rem <= 0) continue;
        const meta = CATEGORY_META[item.category] || CATEGORY_META.general;
        activeBuffs.push({
          id: item.id,
          itemId: item.id,
          name: item.buffName || item.name,
          icon: item.icon,
          category: item.category,
          accent: meta.accent,
          remaining: clamp(rem, 0.01, item.duration),
          duration: item.duration,
          stats: { ...item.stats },
        });
        seenBuffs.add(item.id);
      }
    }

    // 5. Stats
    const st = data.stats && typeof data.stats === 'object' ? data.stats : {};
    stats.totalEarned = clamp(Math.max(coins, safeInt(st.totalEarned, coins)), 0, MAX_COINS);
    stats.totalSpent = clamp(Math.max(0, safeInt(st.totalSpent, 0)), 0, MAX_COINS);
    stats.totalPurchases = clamp(Math.max(0, safeInt(st.totalPurchases, 0)), 0, MAX_COINS);
    stats.itemsUsed = clamp(Math.max(0, safeInt(st.itemsUsed, 0)), 0, MAX_COINS);
    stats.servicesUsed = clamp(Math.max(0, safeInt(st.servicesUsed, 0)), 0, MAX_COINS);

    return true;
  }

  function getStats() {
    let totalItemCount = 0;
    for (const qty of inventory.values()) {
      if (qty > 0) totalItemCount += qty;
    }
    let equippedCount = 0;
    for (let i = 0; i < CHARM_SLOTS; i++) {
      if (equippedCharms[i]) equippedCount += 1;
    }
    return {
      coins,
      totalEarned: stats.totalEarned,
      totalSpent: stats.totalSpent,
      totalPurchases: stats.totalPurchases,
      itemsUsed: stats.itemsUsed,
      servicesUsed: stats.servicesUsed,
      uniqueItemsOwned: inventory.size,
      totalItemCount,
      equippedCount,
      activeBuffCount: activeBuffs.length,
      multipliers: getStatMultipliers(),
    };
  }

  return {
    getCoins,
    addCoins,
    spendCoins,
    getInventory,
    addItem,
    useItem,
    equipCharm,
    unequipCharm,
    getEquippedCharms,
    getActiveBuffs,
    getStatMultipliers,
    getShopCatalog,
    buyFromShop,
    update,
    snapshot,
    restore,
    validate,
    getStats,
  };
}
