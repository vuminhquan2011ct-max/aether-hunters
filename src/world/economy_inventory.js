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
  cafe:       { key: 'cafe',       labelVN: 'Specialty Coffee',        jpTag: '珈琲',   icon: '☕', accent: '#ffb86c', subtitle: 'Artisan craft roast · Restores Stamina & Speed' },
  bakery:     { key: 'bakery',     labelVN: 'Artisan Bakery',          jpTag: '焼菓',   icon: '🥐', accent: '#ffc857', subtitle: 'Warm golden butter pastries baked fresh every hour' },
  patisserie: { key: 'patisserie', labelVN: 'Patisserie & Tea',        jpTag: '洋菓',   icon: '🍰', accent: '#ff8ec4', subtitle: 'Delicate mousse cakes · Boosts Defense & Crit' },
  ramen:      { key: 'ramen',      labelVN: 'Ramen House',             jpTag: '麺屋',   icon: '🍜', accent: '#ff6e42', subtitle: '18-hour slow-simmered broth · Explosive Attack power' },
  izakaya:    { key: 'izakaya',    labelVN: 'Izakaya & Sushi',         jpTag: '酒場',   icon: '🍣', accent: '#ff8c42', subtitle: 'Fresh sashimi & charcoal skewers · Critical breakthrough' },
  bookstore:  { key: 'bookstore',  labelVN: 'Bookstore & Manga',       jpTag: '書店',   icon: '📚', accent: '#76e8c0', subtitle: 'Ancient runes, tactical manuals & wisdom charms' },
  fashion:    { key: 'fashion',    labelVN: 'Haute Couture',           jpTag: '服飾',   icon: '👗', accent: '#ffa6c4', subtitle: 'Aether signature attire · Agility & Elegance' },
  gallery:    { key: 'gallery',    labelVN: 'Art Gallery',             jpTag: '画廊',   icon: '🎨', accent: '#6ec4ff', subtitle: 'Master painter emblems & Shinkai light exhibitions' },
  florist:    { key: 'florist',    labelVN: 'Florist & Conservatory',  jpTag: '花苑',   icon: '🌸', accent: '#ff7eb8', subtitle: 'Floral hairpins & herbal teas · Boosts Max HP' },
  jewelry:    { key: 'jewelry',    labelVN: 'Fine Jewelry',            jpTag: '宝石',   icon: '💍', accent: '#f7d87c', subtitle: 'Royal gemstones · Exquisite Relic Charms' },
  karaoke:    { key: 'karaoke',    labelVN: 'VIP Karaoke Lounge',      jpTag: 'カラオケ', icon: '🎤', accent: '#ff44cc', subtitle: 'Electrifying music · Combat Hype Buffs' },
  arcade:     { key: 'arcade',     labelVN: 'Arcade Center',           jpTag: '遊技',   icon: '🕹️', accent: '#38f2ff', subtitle: 'Reflex speed trials · Hype & Crit boosts' },
  cinema:     { key: 'cinema',     labelVN: 'Starlight Cinema',        jpTag: '劇場',   icon: '🎬', accent: '#ffd24c', subtitle: 'Astral IMAX films · Fuels fighting spirit' },
  vinyl:      { key: 'vinyl',      labelVN: 'Vinyl & Music Lounge',    jpTag: '音盤',   icon: '🎵', accent: '#b378ff', subtitle: 'Ethereal analog sound · Elite combat rhythm' },
  hotel:      { key: 'hotel',      labelVN: 'Luxury Hotel',            jpTag: '酒店',   icon: '🏨', accent: '#f7d478', subtitle: 'VIP suites · Full HP recovery & greet the dawn' },
  tech:       { key: 'tech',       labelVN: 'Tech Conglomerate',       jpTag: '電脳',   icon: '⚡', accent: '#4af2ff', subtitle: 'Cyber Overclock cores & futuristic gear' },
  bank:       { key: 'bank',       labelVN: 'Bank & Finance',          jpTag: '銀行',   icon: '🏦', accent: '#f0c75e', subtitle: 'Dividend funds & Royal Lucky Coin Charms' },
  clinic:     { key: 'clinic',     labelVN: 'Hospital & Clinic',       jpTag: '医療',   icon: '🏥', accent: '#38e4b8', subtitle: 'White Lotus medicine · Full recovery & tonics' },
  dojo:       { key: 'dojo',       labelVN: 'Martial Dojo',            jpTag: '道場',   icon: '🥋', accent: '#e84c3d', subtitle: 'Swordsmanship talismans & indomitable warrior spirit' },
  media:      { key: 'media',      labelVN: 'Media & Broadcasting',    jpTag: '放送', icon: '📡', accent: '#ff5e7e', subtitle: 'Fame aura & Aether optical lenses' },
  general:    { key: 'general',    labelVN: 'Aether Merchant Guild',   jpTag: '商会',   icon: '🏪', accent: '#e8d4a2', subtitle: 'Essentials, healing potions & starter travel charms' },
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
    name: 'Artisan Roast Espresso',
    category: 'cafe',
    type: 'drink',
    icon: '☕',
    price: 45,
    rarity: 'common',
    desc: 'Rich highland coffee aroma that makes every stride light and swift.',
    buffName: 'Espresso Rush',
    duration: 90,
    healPct: 0.25,
    staminaPct: 0.50,
    stats: { speedMult: 0.18 },
  }),
  defItem({
    id: 'cafe_tra_sua_aether',
    name: 'Aether Brown Sugar Boba',
    category: 'cafe',
    type: 'drink',
    icon: '🧋',
    price: 55,
    rarity: 'rare',
    desc: 'Glossy brown sugar pearls that replenish stamina in an instant.',
    buffName: 'Aether Sweetness',
    duration: 90,
    healPct: 0.30,
    staminaPct: 0.65,
    stats: { staminaMult: 0.30 },
  }),
  defItem({
    id: 'cafe_coldbrew_tinh_tu',
    name: 'Starlight Cold Brew',
    category: 'cafe',
    type: 'drink',
    icon: '🧊',
    price: 75,
    rarity: 'rare',
    desc: 'Cold-steeped 16 hours with starflower petals for all-around combat agility.',
    buffName: 'Cold Brew Essence',
    duration: 105,
    healPct: 0.35,
    staminaPct: 0.55,
    stats: { atkMult: 0.12, speedMult: 0.10, staminaMult: 0.15 },
  }),

  // 2. BAKERY
  defItem({
    id: 'bakery_croissant_bo',
    name: 'Golden Butter Croissant',
    category: 'bakery',
    type: 'food',
    icon: '🥐',
    price: 40,
    rarity: 'common',
    desc: 'Flaky French butter croissant baked crisp to boost speed and endurance.',
    buffName: 'Golden Butter Aroma',
    duration: 90,
    healPct: 0.35,
    staminaPct: 0.50,
    stats: { speedMult: 0.20, staminaMult: 0.20 },
  }),
  defItem({
    id: 'bakery_baguette_thao_moc',
    name: 'Rosemary Herb Baguette',
    category: 'bakery',
    type: 'food',
    icon: '🥖',
    price: 50,
    rarity: 'common',
    desc: 'Crisp rosemary-infused loaf that fortifies your defenses.',
    buffName: 'Herbal Bastion',
    duration: 90,
    healPct: 0.45,
    staminaPct: 0.30,
    stats: { defMult: 0.15 },
  }),
  defItem({
    id: 'bakery_brioche_mat_ong',
    name: 'Wild Honey Brioche',
    category: 'bakery',
    type: 'food',
    icon: '🍞',
    price: 70,
    rarity: 'rare',
    desc: 'Tender brioche glazed with forest honey for lasting vitality.',
    buffName: 'Warm Honey Glow',
    duration: 120,
    healPct: 0.55,
    staminaPct: 0.35,
    stats: { maxHpBonus: 25, defMult: 0.12 },
  }),

  // 3. PATISSERIE
  defItem({
    id: 'patisserie_mousse_anh_dao',
    name: 'Sakura Mousse Cake',
    category: 'patisserie',
    type: 'food',
    icon: '🍰',
    price: 60,
    rarity: 'rare',
    desc: 'Silky cherry blossom cream that restores health deeply and adds +20% DEF.',
    buffName: 'Sakura Ward',
    duration: 90,
    healPct: 0.50,
    staminaPct: 0.30,
    stats: { defMult: 0.20 },
  }),
  defItem({
    id: 'patisserie_macaron_tinh_van',
    name: 'Nebula Macaron Box',
    category: 'patisserie',
    type: 'food',
    icon: '🧁',
    price: 75,
    rarity: 'rare',
    desc: 'Six vibrant macarons that sharpen precision with every strike.',
    buffName: 'Nebula Palette',
    duration: 90,
    healPct: 0.40,
    staminaPct: 0.45,
    stats: { critBonus: 0.14, speedMult: 0.12 },
  }),
  defItem({
    id: 'patisserie_tra_chieu_hoang_gia',
    name: 'Royal Afternoon Tea Set',
    category: 'patisserie',
    type: 'food',
    icon: '🫖',
    price: 95,
    rarity: 'epic',
    desc: 'Three-tier pastry tower with Earl Grey tea boosting offense and defense alike.',
    buffName: 'Royal Poise',
    duration: 120,
    healPct: 0.65,
    staminaPct: 0.65,
    stats: { atkMult: 0.15, defMult: 0.15, staminaMult: 0.25 },
  }),

  // 4. RAMEN
  defItem({
    id: 'ramen_hoa_long',
    name: 'Fiery Dragon Ramen',
    category: 'ramen',
    type: 'food',
    icon: '🍜',
    price: 65,
    rarity: 'rare',
    desc: 'Blazing spicy dragon broth that unleashes +22% Attack power.',
    buffName: 'Blazing Dragon Fury',
    duration: 90,
    healPct: 0.55,
    staminaPct: 0.35,
    stats: { atkMult: 0.22 },
  }),
  defItem({
    id: 'ramen_tonkotsu_hoang_kim',
    name: 'Golden Tonkotsu Ramen',
    category: 'ramen',
    type: 'food',
    icon: '🍲',
    price: 80,
    rarity: 'rare',
    desc: 'Rich slow-simmered pork bone broth with soft-boiled egg, restoring 75% HP.',
    buffName: 'Tonkotsu Essence',
    duration: 105,
    healPct: 0.75,
    staminaPct: 0.40,
    stats: { atkMult: 0.16, maxHpBonus: 30 },
  }),
  defItem({
    id: 'ramen_tsukemen_loi_dinh',
    name: 'Thunderbolt Tsukemen',
    category: 'ramen',
    type: 'food',
    icon: '🥢',
    price: 90,
    rarity: 'epic',
    desc: 'Springy chilled noodles with Sichuan pepper dipping sauce for surging crits.',
    buffName: 'Thunderbolt Resolve',
    duration: 105,
    healPct: 0.60,
    staminaPct: 0.45,
    stats: { atkMult: 0.18, critBonus: 0.12 },
  }),

  // 5. IZAKAYA
  defItem({
    id: 'izakaya_sushi_ca_hoi',
    name: 'Gilded Salmon Sushi',
    category: 'izakaya',
    type: 'food',
    icon: '🍣',
    price: 85,
    rarity: 'epic',
    desc: 'Rich salmon slices dusted in Aether gold leaf, surging Crit Rate by +25%.',
    buffName: 'Gilded Precision',
    duration: 90,
    healPct: 0.60,
    staminaPct: 0.35,
    stats: { critBonus: 0.25 },
  }),
  defItem({
    id: 'izakaya_yakitori_than_hong',
    name: 'Charcoal Yakitori Skewers',
    category: 'izakaya',
    type: 'food',
    icon: '🍢',
    price: 55,
    rarity: 'common',
    desc: 'Binchotan-grilled chicken skewers glazed in traditional tare sauce.',
    buffName: 'Ember Spirit',
    duration: 90,
    healPct: 0.45,
    staminaPct: 0.40,
    stats: { atkMult: 0.16, staminaMult: 0.15 },
  }),
  defItem({
    id: 'izakaya_sake_nguyet_anh',
    name: 'Moonshadow Sake Tea',
    category: 'izakaya',
    type: 'drink',
    icon: '🍶',
    price: 95,
    rarity: 'epic',
    desc: 'Fragrant moon-brewed rice infusion enhancing both Attack and Crit Rate.',
    buffName: 'Moonshadow Strike',
    duration: 105,
    healPct: 0.50,
    staminaPct: 0.40,
    stats: { atkMult: 0.20, critBonus: 0.14 },
  }),

  // 6. JEWELRY
  defItem({
    id: 'charm_nhan_ngoc_bao',
    name: 'Astral Sapphire Ring',
    category: 'jewelry',
    type: 'charm',
    icon: '💍',
    price: 220,
    rarity: 'epic',
    desc: 'Relic Charm forged from pure starstone, amplifying critical strike power.',
    stats: { atkMult: 0.16, critBonus: 0.08 },
  }),
  defItem({
    id: 'charm_vong_co_kim_cuong',
    name: 'Aether Diamond Necklace',
    category: 'jewelry',
    type: 'charm',
    icon: '💎',
    price: 260,
    rarity: 'legendary',
    desc: 'Indestructible diamond pendant raising Max HP and astral armor plating.',
    stats: { defMult: 0.18, maxHpBonus: 40 },
  }),
  defItem({
    id: 'charm_khuyen_tai_nguyet_thach',
    name: 'Moonstone Earrings',
    category: 'jewelry',
    type: 'charm',
    icon: '🌙',
    price: 190,
    rarity: 'rare',
    desc: 'Soft lunar radiance that sharpens accuracy and speeds stamina recovery.',
    stats: { critBonus: 0.12, staminaMult: 0.20 },
  }),

  // 7. DOJO
  defItem({
    id: 'charm_ho_phu_kiem_dao',
    name: 'Swordmaster Talisman',
    category: 'dojo',
    type: 'charm',
    icon: '⚔️',
    price: 210,
    rarity: 'epic',
    desc: 'Ancient dojo seal inscribed with sword intent, granting +18% ATK.',
    stats: { atkMult: 0.18 },
  }),
  defItem({
    id: 'charm_dai_den_vo_thanh',
    name: 'Grandmaster Black Belt',
    category: 'dojo',
    type: 'charm',
    icon: '🥋',
    price: 245,
    rarity: 'legendary',
    desc: 'Mark of a martial grandmaster, perfectly balancing offense, defense, and vitality.',
    stats: { atkMult: 0.14, defMult: 0.15, maxHpBonus: 20 },
  }),
  defItem({
    id: 'dojo_tra_vo_si',
    name: 'Warrior Ceremonial Matcha',
    category: 'dojo',
    type: 'drink',
    icon: '🍵',
    price: 60,
    rarity: 'rare',
    desc: 'Hand-whisked matcha that calms the mind and empowers every technique.',
    buffName: 'Serene Blade Focus',
    duration: 90,
    healPct: 0.40,
    staminaPct: 0.60,
    stats: { atkMult: 0.15, staminaMult: 0.20 },
  }),

  // 8. TECH
  defItem({
    id: 'charm_loi_cyber_overclock',
    name: 'Cyber Overclock Core',
    category: 'tech',
    type: 'charm',
    icon: '⚡',
    price: 250,
    rarity: 'legendary',
    desc: 'Quantum overclock processor: +15% Movement Speed & +12% Crit Rate.',
    stats: { speedMult: 0.15, critBonus: 0.12 },
  }),
  defItem({
    id: 'charm_chip_aether_shield',
    name: 'Aether Forcefield Chip',
    category: 'tech',
    type: 'charm',
    icon: '🔋',
    price: 230,
    rarity: 'epic',
    desc: 'Projects a featherlight electromagnetic barrier: +22% DEF & +25% Stamina Regen.',
    stats: { defMult: 0.22, staminaMult: 0.25 },
  }),
  defItem({
    id: 'tech_nuoc_tang_luc_neon',
    name: 'Neon Volt Energy Drink',
    category: 'tech',
    type: 'drink',
    icon: '🧪',
    price: 65,
    rarity: 'rare',
    desc: 'Neon electrolyte surge restoring 80% Stamina and boosting movement speed.',
    buffName: 'Neon Pulse',
    duration: 90,
    healPct: 0.30,
    staminaPct: 0.80,
    stats: { speedMult: 0.16, critBonus: 0.10 },
  }),

  // 9. FLORIST
  defItem({
    id: 'charm_tram_hoa_anh_dao',
    name: 'Sakura Blossom Hairpin',
    category: 'florist',
    type: 'charm',
    icon: '🌸',
    price: 195,
    rarity: 'epic',
    desc: 'Ever-blooming sakura petals infused with Aether: +35 Max HP & +15% DEF.',
    stats: { maxHpBonus: 35, defMult: 0.15 },
  }),
  defItem({
    id: 'charm_vong_hoa_phong_lan',
    name: 'Wild Orchid Garland',
    category: 'florist',
    type: 'charm',
    icon: '💐',
    price: 185,
    rarity: 'rare',
    desc: 'Pure forest blossom scent keeping your footsteps nimble and tireless.',
    stats: { speedMult: 0.10, staminaMult: 0.30, maxHpBonus: 20 },
  }),
  defItem({
    id: 'florist_tra_hoa_cuc',
    name: 'Forest Chamomile Honey Tea',
    category: 'florist',
    type: 'drink',
    icon: '🌼',
    price: 45,
    rarity: 'common',
    desc: 'Soothing brew restoring 55% HP and bolstering resilience for 90s.',
    buffName: 'Herbal Serenity',
    duration: 90,
    healPct: 0.55,
    staminaPct: 0.35,
    stats: { defMult: 0.15, staminaMult: 0.20 },
  }),

  // 10. FASHION
  defItem({
    id: 'charm_ao_choang_aether',
    name: 'Aether Couture Cloak',
    category: 'fashion',
    type: 'charm',
    icon: '🧥',
    price: 225,
    rarity: 'epic',
    desc: 'Woven from astral optic fibers: +12% Speed, +20 Max HP & +10% DEF.',
    stats: { speedMult: 0.12, maxHpBonus: 20, defMult: 0.10 },
  }),
  defItem({
    id: 'charm_kinh_mat_shibuya',
    name: 'Shibuya Sunset Shades',
    category: 'fashion',
    type: 'charm',
    icon: '🕶️',
    price: 175,
    rarity: 'rare',
    desc: 'Stylish shades that lock onto weak points: +14% Crit & +8% Speed.',
    stats: { critBonus: 0.14, speedMult: 0.08 },
  }),
  defItem({
    id: 'charm_khan_lua_tinh_ha',
    name: 'Starlight Silk Scarf',
    category: 'fashion',
    type: 'charm',
    icon: '🧣',
    price: 200,
    rarity: 'rare',
    desc: 'Shimmering silk that empowers strikes and smooths stamina recovery.',
    stats: { atkMult: 0.12, staminaMult: 0.25 },
  }),

  // 11. GALLERY
  defItem({
    id: 'charm_huy_hieu_hoa_si',
    name: 'Shinkai Master Painter Crest',
    category: 'gallery',
    type: 'charm',
    icon: '🎨',
    price: 215,
    rarity: 'epic',
    desc: 'Keepsake from the gallery of light: +14% ATK & +10% Crit Rate.',
    stats: { atkMult: 0.14, critBonus: 0.10 },
  }),
  defItem({
    id: 'charm_mat_day_thuy_tinh',
    name: 'Prismatic Glass Pendant',
    category: 'gallery',
    type: 'charm',
    icon: '🔮',
    price: 205,
    rarity: 'rare',
    desc: 'Refracts light to shield its wearer: +16% DEF & +25 Max HP.',
    stats: { defMult: 0.16, maxHpBonus: 25 },
  }),
  defItem({
    id: 'gallery_ve_trien_lam',
    name: 'Light Exhibition Ticket',
    category: 'gallery',
    type: 'service',
    icon: '🖼️',
    price: 50,
    rarity: 'common',
    desc: 'Immerse yourself in radiant art: grants an Inspiration Buff for 120s.',
    buffName: 'Prismatic Inspiration',
    duration: 120,
    staminaPct: 0.45,
    stats: { critBonus: 0.14, defMult: 0.12 },
  }),

  // 12. BOOKSTORE
  defItem({
    id: 'charm_dau_trang_co_ngu',
    name: 'Aether Rune Bookmark',
    category: 'bookstore',
    type: 'charm',
    icon: '🔖',
    price: 185,
    rarity: 'rare',
    desc: 'Lost ancient script notes: +12% ATK, +10% Crit & +15% Stamina Regen.',
    stats: { atkMult: 0.12, critBonus: 0.10, staminaMult: 0.15 },
  }),
  defItem({
    id: 'charm_bi_kip_hanh_gia',
    name: 'Astral Traveler Compendium',
    category: 'bookstore',
    type: 'charm',
    icon: '📖',
    price: 195,
    rarity: 'rare',
    desc: 'Field guide to conquering all 6 biomes: +14% Speed & +25% Stamina Regen.',
    stats: { speedMult: 0.14, staminaMult: 0.25 },
  }),
  defItem({
    id: 'bookstore_so_tay_chien_thuat',
    name: 'Special Tactical Handbook',
    category: 'bookstore',
    type: 'food',
    icon: '📘',
    price: 55,
    rarity: 'common',
    desc: 'Study enemy weaknesses: +16% Crit & +10% ATK for 120s.',
    buffName: 'Tactical Clarity',
    duration: 120,
    staminaPct: 0.25,
    stats: { critBonus: 0.16, atkMult: 0.10 },
  }),

  // 13. VINYL
  defItem({
    id: 'charm_dia_nhac_huyen_ao',
    name: 'Ethereal Vinyl Record',
    category: 'vinyl',
    type: 'charm',
    icon: '💿',
    price: 210,
    rarity: 'epic',
    desc: 'Limited pressing: +10% Crit, +10% Speed & +10% ATK.',
    stats: { critBonus: 0.10, speedMult: 0.10, atkMult: 0.10 },
  }),
  defItem({
    id: 'charm_tai_nghe_lo_fi',
    name: 'Galactic Lo-Fi Headphones',
    category: 'vinyl',
    type: 'charm',
    icon: '🎧',
    price: 185,
    rarity: 'rare',
    desc: 'Mellow beats keep your breathing steady: +30% Stamina Regen & +12% DEF.',
    stats: { staminaMult: 0.30, defMult: 0.12 },
  }),
  defItem({
    id: 'vinyl_nghe_nhac_phong_thu',
    name: 'VIP Vinyl Listening Session',
    category: 'vinyl',
    type: 'service',
    icon: '🎶',
    price: 55,
    rarity: 'common',
    desc: 'Unwind in a hi-fi studio lounge: +14% Speed & +25% Stamina Regen (120s).',
    buffName: 'Galactic Melody',
    duration: 120,
    staminaPct: 0.60,
    stats: { speedMult: 0.14, staminaMult: 0.25 },
  }),

  // 14. MEDIA
  defItem({
    id: 'charm_the_nha_bao_vip',
    name: 'VIP Press Pass',
    category: 'media',
    type: 'charm',
    icon: '🪪',
    price: 220,
    rarity: 'epic',
    desc: 'All-access VIP pass across Aether Metropolis: +14% Speed & +12% ATK.',
    stats: { speedMult: 0.14, atkMult: 0.12 },
  }),
  defItem({
    id: 'charm_ong_kinh_quang_hoc',
    name: 'Aether Optical Lens',
    category: 'media',
    type: 'charm',
    icon: '📷',
    price: 200,
    rarity: 'rare',
    desc: 'Precision lens capturing every moment: +16% Crit & +15 Max HP.',
    stats: { critBonus: 0.16, maxHpBonus: 15 },
  }),
  defItem({
    id: 'media_goi_phat_song',
    name: 'Hero Spotlight Interview',
    category: 'media',
    type: 'service',
    icon: '🎙️',
    price: 60,
    rarity: 'rare',
    desc: 'Broadcast citywide: Fame Aura Buff granting +18% ATK & +10% Crit (120s).',
    buffName: 'Aura of Renown',
    duration: 120,
    staminaPct: 0.50,
    stats: { atkMult: 0.18, critBonus: 0.10 },
  }),

  // 15. HOTEL
  defItem({
    id: 'service_hotel_vip',
    name: 'VIP Luxury Suite Stay',
    category: 'hotel',
    type: 'service',
    icon: '🛏️',
    price: 90,
    rarity: 'epic',
    desc: 'Restores 100% HP & Stamina, advances time to 08:00 AM, and grants a Rested Buff.',
    buffName: 'Serene Dawn',
    duration: 120,
    healPct: 1.0,
    staminaPct: 1.0,
    advanceTimeTo: 8,
    stats: { defMult: 0.12, staminaMult: 0.20 },
  }),
  defItem({
    id: 'service_hotel_spa',
    name: 'Hot Spring Onsen Session',
    category: 'hotel',
    type: 'service',
    icon: '♨️',
    price: 70,
    rarity: 'rare',
    desc: 'Mineral hot spring soak restoring 100% HP & Stamina plus +30 Max HP for 120s.',
    buffName: 'Revitalizing Springs',
    duration: 120,
    healPct: 1.0,
    staminaPct: 1.0,
    stats: { maxHpBonus: 30, staminaMult: 0.25 },
  }),
  defItem({
    id: 'hotel_bua_sang_buffet',
    name: 'Royal Breakfast Buffet',
    category: 'hotel',
    type: 'food',
    icon: '🍽️',
    price: 80,
    rarity: 'rare',
    desc: 'Lavish morning feast restoring 70% HP & Stamina with +15% ATK & DEF.',
    buffName: 'Royal Feast',
    duration: 120,
    healPct: 0.70,
    staminaPct: 0.70,
    stats: { atkMult: 0.15, defMult: 0.15 },
  }),

  // 16. CLINIC
  defItem({
    id: 'service_clinic_bach_lien',
    name: 'White Lotus Recovery Package',
    category: 'clinic',
    type: 'service',
    icon: '🏥',
    price: 85,
    rarity: 'epic',
    desc: 'Immediate 100% HP & Stamina recovery plus 2× White Lotus Healing Potions.',
    buffName: 'White Lotus Blessing',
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
    name: 'White Lotus Healing Potion',
    category: 'clinic',
    type: 'potion',
    icon: '🧪',
    price: 45,
    rarity: 'common',
    desc: 'Refined tonic instantly restoring 65% HP & 35% Stamina in a pinch.',
    healPct: 0.65,
    staminaPct: 0.35,
  }),
  defItem({
    id: 'clinic_vitamin_aether',
    name: 'Aether Vitamin Serum',
    category: 'clinic',
    type: 'potion',
    icon: '💊',
    price: 70,
    rarity: 'rare',
    desc: 'Restores 50% HP & 100% Stamina, fortifying +20 Max HP & +18% DEF (120s).',
    buffName: 'Aether Vitality',
    duration: 120,
    healPct: 0.50,
    staminaPct: 1.0,
    stats: { maxHpBonus: 20, defMult: 0.18 },
  }),

  // 17. KARAOKE
  defItem({
    id: 'service_karaoke_ngan_ha',
    name: 'Galactic Karaoke Pass',
    category: 'karaoke',
    type: 'service',
    icon: '🎤',
    price: 65,
    rarity: 'rare',
    desc: 'Sing your heart out in a neon suite: Hype Buff +15% ATK & +12% Speed (120s).',
    buffName: 'Galactic Hype',
    duration: 120,
    staminaPct: 0.65,
    stats: { atkMult: 0.15, speedMult: 0.12 },
  }),
  defItem({
    id: 'service_karaoke_song_ca',
    name: 'Aether VIP Duet Suite',
    category: 'karaoke',
    type: 'service',
    icon: '🌟',
    price: 95,
    rarity: 'epic',
    desc: 'Electric VIP stage: restores 100% Stamina + Maximum Hype Buff (120s).',
    buffName: 'Maximum Hype',
    duration: 120,
    healPct: 0.35,
    staminaPct: 1.0,
    stats: { atkMult: 0.20, speedMult: 0.15, critBonus: 0.10 },
  }),
  defItem({
    id: 'karaoke_cocktail_neon',
    name: 'Neon Fruit Mocktail',
    category: 'karaoke',
    type: 'drink',
    icon: '🍹',
    price: 50,
    rarity: 'common',
    desc: 'Chilled glowing mocktail boosting Speed and Crit Rate for 90s.',
    buffName: 'Neon Refresh',
    duration: 90,
    healPct: 0.35,
    staminaPct: 0.50,
    stats: { speedMult: 0.12, critBonus: 0.10 },
  }),

  // 18. ARCADE
  defItem({
    id: 'service_arcade_combo',
    name: 'VIP Arcade Game Pass',
    category: 'arcade',
    type: 'service',
    icon: '🕹️',
    price: 60,
    rarity: 'rare',
    desc: 'Smash cabinet high scores: Hype Buff +15% ATK, +12% Speed & +10% Crit (120s).',
    buffName: 'Arcade Hype',
    duration: 120,
    staminaPct: 0.55,
    stats: { atkMult: 0.15, speedMult: 0.12, critBonus: 0.10 },
  }),
  defItem({
    id: 'charm_tay_cam_hoang_kim',
    name: 'Golden Gamepad Charm',
    category: 'arcade',
    type: 'charm',
    icon: '🎮',
    price: 200,
    rarity: 'epic',
    desc: 'Arcade champion trophy: +14% Crit & +10% Reflex Speed.',
    stats: { critBonus: 0.14, speedMult: 0.10 },
  }),
  defItem({
    id: 'arcade_soda_pixel',
    name: 'Mint Pixel Soda',
    category: 'arcade',
    type: 'drink',
    icon: '🥤',
    price: 40,
    rarity: 'common',
    desc: 'Crisp sparkling soda refilling 65% Stamina & +15% Speed (90s).',
    buffName: 'Pixel Boost',
    duration: 90,
    healPct: 0.25,
    staminaPct: 0.65,
    stats: { speedMult: 0.15 },
  }),

  // 19. CINEMA
  defItem({
    id: 'service_cinema_imax',
    name: 'Astral IMAX Movie Ticket',
    category: 'cinema',
    type: 'service',
    icon: '🎬',
    price: 65,
    rarity: 'rare',
    desc: 'Catch a blockbuster premiere: heals 50% HP & Hype Buff +15% ATK, +12% Speed (120s).',
    buffName: 'Cinema Hype',
    duration: 120,
    healPct: 0.50,
    staminaPct: 0.60,
    stats: { atkMult: 0.15, speedMult: 0.12 },
  }),
  defItem({
    id: 'cinema_bap_rang_caramel',
    name: 'Caramel Popcorn Combo',
    category: 'cinema',
    type: 'food',
    icon: '🍿',
    price: 45,
    rarity: 'common',
    desc: 'Crunchy sweet caramel popcorn granting +14% DEF & +12% Speed (90s).',
    buffName: 'Caramel Crunch',
    duration: 90,
    healPct: 0.40,
    staminaPct: 0.40,
    stats: { defMult: 0.14, speedMult: 0.12 },
  }),
  defItem({
    id: 'cinema_tra_dao_cam_sa',
    name: 'Cinema Peach Lemongrass Tea',
    category: 'cinema',
    type: 'drink',
    icon: '🍑',
    price: 40,
    rarity: 'common',
    desc: 'Refreshing iced tea granting +25% Stamina Regen for 90s.',
    buffName: 'Peach Citrus Breeze',
    duration: 90,
    healPct: 0.30,
    staminaPct: 0.55,
    stats: { staminaMult: 0.25 },
  }),

  // 20. BANK
  defItem({
    id: 'service_bank_quy_dau_tu',
    name: 'Bank Investment Fund',
    category: 'bank',
    type: 'service',
    icon: '🏦',
    price: 180,
    rarity: 'legendary',
    desc: 'Open a premier fund: +60🪙 dividend & Lucky Coin Charm (or +100🪙 + Prosperity Buff if already owned).',
    buffName: 'Fortune & Prosperity',
    duration: 120,
    grantItemId: 'charm_dong_xu_may_man',
    grantItemQty: 1,
    cashbackCoins: 60,
    altCashbackCoins: 100,
    stats: { atkMult: 0.12, critBonus: 0.12 },
  }),
  defItem({
    id: 'charm_dong_xu_may_man',
    name: 'Aether Lucky Coin',
    category: 'bank',
    type: 'charm',
    icon: '🪙',
    price: 230,
    rarity: 'legendary',
    desc: 'Gold coin minted at the Central Bank: +12% Crit, +10% ATK & +10% Speed.',
    stats: { critBonus: 0.12, atkMult: 0.10, speedMult: 0.10 },
  }),
  defItem({
    id: 'service_bank_ket_sat_bao_ho',
    name: 'Royal Protection Plan',
    category: 'bank',
    type: 'service',
    icon: '🛡️',
    price: 75,
    rarity: 'rare',
    desc: 'Activates a VIP protective barrier: heals 60% HP, +25% DEF & +25 Max HP (120s).',
    buffName: 'Gilded Aegis',
    duration: 120,
    healPct: 0.60,
    staminaPct: 0.40,
    stats: { defMult: 0.25, maxHpBonus: 25 },
  }),

  // 21. GENERAL (FALLBACK)
  defItem({
    id: 'general_banh_mi_hanh_gia',
    name: 'Traveler Bread',
    category: 'general',
    type: 'food',
    icon: '🥖',
    price: 35,
    rarity: 'common',
    desc: 'Handy rations for any journey, restoring 35% HP & +12% Speed.',
    buffName: 'Traveler Stride',
    duration: 75,
    healPct: 0.35,
    staminaPct: 0.45,
    stats: { speedMult: 0.12 },
  }),
  defItem({
    id: 'general_thuoc_hoi_phuc',
    name: 'Guild Healing Flask',
    category: 'general',
    type: 'potion',
    icon: '⚗️',
    price: 45,
    rarity: 'common',
    desc: 'Standard guild potion instantly restoring 55% HP and 30% Stamina.',
    healPct: 0.55,
    staminaPct: 0.30,
  }),
  defItem({
    id: 'charm_bua_lu_hanh',
    name: 'Traveler Relic Charm',
    category: 'general',
    type: 'charm',
    icon: '🧭',
    price: 150,
    rarity: 'rare',
    desc: 'Starter charm for astral hunters: +10% ATK, +10% DEF & +15 Max HP.',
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
      return a.item.name.localeCompare(b.item.name, 'en');
    });
    return out;
  }

  function addItem(itemId, qty = 1) {
    const item = ITEMS_BY_ID[itemId];
    const amount = safeInt(qty, 0);
    if (!item || amount <= 0) {
      return { ok: false, itemId: String(itemId || ''), qty: 0, totalQty: 0, message: 'Invalid item.' };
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
      message: `Added ${item.name} ×${next - prev}`,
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
      return { ok: false, message: 'Item does not exist.' };
    }
    if (item.type === 'charm') {
      return { ok: false, message: 'Relic Charms must be equipped into one of the 3 charm slots.' };
    }
    if (item.type === 'service') {
      return { ok: false, message: 'Services activate immediately at the shop.' };
    }
    const owned = inventory.get(itemId) || 0;
    if (owned <= 0) {
      return { ok: false, message: `You do not have ${item.name} in your inventory.` };
    }

    if (owned === 1) {
      inventory.delete(itemId);
    } else {
      inventory.set(itemId, owned - 1);
    }
    stats.itemsUsed += 1;

    const effects = applyDirectEffects(item, ctx);
    const parts = [`Used ${item.icon} ${item.name}`];
    if (effects.healPct > 0) parts.push(`healed ${Math.round(effects.healPct * 100)}% HP`);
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
      return { ok: false, message: `Invalid equipment slot (choose 0–${CHARM_SLOTS - 1}).` };
    }
    const item = ITEMS_BY_ID[itemId];
    if (!item || item.type !== 'charm') {
      return { ok: false, message: 'Only Relic Charms can be equipped in this slot.' };
    }
    if ((inventory.get(itemId) || 0) <= 0) {
      return { ok: false, message: `You do not own ${item.name}.` };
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
        message: `${item.name} is already in Slot ${idx + 1}.`,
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
      message: `Equipped ${item.icon} ${item.name} into Slot ${idx + 1}`,
    };
  }

  function unequipCharm(slotIdx) {
    const idx = Number.isInteger(slotIdx) ? slotIdx : -1;
    if (idx < 0 || idx >= CHARM_SLOTS) {
      return { ok: false, message: `Invalid equipment slot (choose 0–${CHARM_SLOTS - 1}).` };
    }
    const currentId = equippedCharms[idx];
    if (!currentId) {
      return { ok: false, message: `Slot ${idx + 1} is already empty.` };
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
      message: `Unequipped ${removedItem ? removedItem.name : currentId} from Slot ${idx + 1}`,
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
        message: 'This item is not sold at this shop.',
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
        message: `Requires ${item.price} 🪙 (you have ${coins} 🪙).`,
      };
    }

    if (!spendCoins(item.price)) {
      return {
        ok: false,
        reason: 'spend_failed',
        coins,
        message: 'Transaction could not be completed.',
      };
    }

    stats.totalPurchases += 1;

    // Venue Services execute immediately upon purchase
    if (item.type === 'service') {
      stats.servicesUsed += 1;
      const effects = applyDirectEffects(item, ctx);
      const notes = [`Used ${item.icon} ${item.name}`];
      if (effects.advanceTimeTo != null) notes.push('Advanced time to 08:00 AM');
      if (effects.grantedItem) notes.push(`+${effects.grantedQty} ${effects.grantedItem.name}`);
      if (effects.coinBonus > 0) notes.push(`+${effects.coinBonus} 🪙 dividend`);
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
    let message = `Purchased ${item.icon} ${item.name} (−${item.price} 🪙)`;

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
          message = `Purchased & equipped ${item.icon} ${item.name} into Slot ${emptyIdx + 1}`;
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
