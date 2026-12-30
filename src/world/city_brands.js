// Thành Phố Aether — Unique City Brand Registry, True Floor Heights & HD Signboard Atlases.
// Provides 20 rich venue categories (incl. Bakery, Jewelry & Karaoke), 12 curated Central Plaza hero flagships,
// 720+ 100% unique Vietnamese/Japanese/International city brands, and NaN-safe HD sign rendering.

export const PODIUM_1F_H = 5.6;
export const PODIUM_2F_H = 11.0;
export const UPPER_FLOOR_H = 4.0;
export const RISE = 4.8;

// Elevation above the lobby finish. The façade uses the same datums for slab edges.
export function floorElevation(floor) {
  if (floor <= 1) return 0;
  if (floor === 2) return RISE;
  return PODIUM_2F_H + (floor - 3) * UPPER_FLOOR_H;
}
export const ROOF_CAP_H = 1.6;

const NL = '\n';

function makeRng(seed) {
  let a = seed | 0;
  return () => {
    a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function hexStr(n) {
  return '#' + ((n >>> 0) & 0xffffff).toString(16).padStart(6, '0');
}

function darkenHex(hex, factor = 0.22) {
  const r = Math.max(8, Math.min(255, Math.round(((hex >> 16) & 255) * factor)));
  const g = Math.max(10, Math.min(255, Math.round(((hex >> 8) & 255) * factor)));
  const b = Math.max(16, Math.min(255, Math.round((hex & 255) * factor)));
  return `rgb(${r},${g},${b})`;
}

function mixHexToCss(hexA, hexB, t) {
  const r = Math.round(((hexA >> 16) & 255) * (1 - t) + ((hexB >> 16) & 255) * t);
  const g = Math.round(((hexA >> 8) & 255) * (1 - t) + ((hexB >> 8) & 255) * t);
  const b = Math.round((hexA & 255) * (1 - t) + (hexB & 255) * t);
  return `rgb(${r},${g},${b})`;
}

function rgbaHex(hex, alpha) {
  const r = (hex >> 16) & 255;
  const g = (hex >> 8) & 255;
  const b = hex & 255;
  return `rgba(${r},${g},${b},${alpha})`;
}

/* ---------- 20 Rich Venue Categories ---------- */

export const BRAND_CATEGORIES = {
  cafe: {
    key: 'cafe',
    labelVN: 'CÀ PHÊ ĐẶC SẢN',
    jpDefault: '珈琲',
    floorRange: [1, 5],
    interiorTheme: 0,
    facadeStyle: 0,
    propKit: 'cafe',
    roofFeature: 'awning_emblem',
    accents: [0xffb86c, 0xf29f58, 0xffcf88, 0xe8a060],
    walls: [0xe8d5c0, 0xdcc3a8, 0xefe0cc, 0xd4b698],
    trims: [0x5b3b29, 0x6b4530, 0x4a3123, 0x7a5036],
    glasses: [0x4d3c32, 0x5a4636, 0x44362c],
  },
  ramen: {
    key: 'ramen',
    labelVN: 'QUÁN MÌ RAMEN',
    jpDefault: '麺屋',
    floorRange: [1, 4],
    interiorTheme: 0,
    facadeStyle: 3,
    propKit: 'ramen',
    roofFeature: 'lantern_eaves',
    accents: [0xff5c3c, 0xff8838, 0xffb838, 0xf24838],
    walls: [0x3b2d2a, 0x4a362e, 0xd6c4b0, 0x332828],
    trims: [0x261a18, 0x7a2c22, 0x4c281e],
    glasses: [0x5c3626, 0x6e4328, 0x523426],
  },
  bakery: {
    key: 'bakery',
    labelVN: 'TIỆM BÁNH MÌ',
    jpDefault: '焼菓',
    floorRange: [1, 4],
    interiorTheme: 0,
    facadeStyle: 0,
    propKit: 'bakery',
    roofFeature: 'awning_emblem',
    accents: [0xffc857, 0xf5a948, 0xffd97d, 0xe89942],
    walls: [0xf3e2c6, 0xebd3b0, 0xe2c49e, 0xf7ebd6],
    trims: [0x7a4e2d, 0x8c5c36, 0x664024],
    glasses: [0x5c4a38, 0x6b563f, 0x524234],
  },
  patisserie: {
    key: 'patisserie',
    labelVN: 'BÁNH NGỌT & TRÀ',
    jpDefault: '洋菓',
    floorRange: [1, 5],
    interiorTheme: 0,
    facadeStyle: 4,
    propKit: 'patisserie',
    roofFeature: 'awning_emblem',
    accents: [0xff8ec4, 0xffa6c9, 0x8ae8d0, 0xc69eff],
    walls: [0xf8e8ee, 0xf3e9f6, 0xeaf5f2, 0xfbf2e8],
    trims: [0xc98b9e, 0xb896b8, 0x89b3a6, 0xc9a082],
    glasses: [0x635266, 0x556468, 0x66565c],
  },
  izakaya: {
    key: 'izakaya',
    labelVN: 'IZAKAYA & SUSHI',
    jpDefault: '酒場',
    floorRange: [1, 6],
    interiorTheme: 0,
    facadeStyle: 3,
    propKit: 'izakaya',
    roofFeature: 'lantern_eaves',
    accents: [0xff6e40, 0xffaa3b, 0xe84d3d, 0xffc24d],
    walls: [0x2d2a34, 0x3a2e2c, 0x283244, 0x46352e],
    trims: [0x1f191c, 0x8a2b24, 0x3e2d24],
    glasses: [0x583c2c, 0x483834, 0x543a2e],
  },
  hotel: {
    key: 'hotel',
    labelVN: 'KHÁCH SẠN',
    jpDefault: '酒店',
    floorRange: [8, 28],
    interiorTheme: 2,
    facadeStyle: 2,
    propKit: 'hotel',
    roofFeature: 'clock_crest',
    accents: [0xf7d478, 0xffdf8e, 0x7ac7ff, 0xe8be62],
    walls: [0xeae4d8, 0xdce3ee, 0xf0e9dc, 0xd6dce8],
    trims: [0xb89248, 0x323b52, 0xc49f54, 0x505a70],
    glasses: [0x2e4b73, 0x365682, 0x2a4468],
  },
  tech: {
    key: 'tech',
    labelVN: 'TẬP ĐOÀN CÔNG NGHỆ',
    jpDefault: '電脳',
    floorRange: [8, 28],
    interiorTheme: 3,
    facadeStyle: 1,
    propKit: 'tech',
    roofFeature: 'helipad_spire',
    accents: [0x4af2ff, 0x54b8ff, 0x4effcc, 0x7c8cff],
    walls: [0xcbd8e8, 0xb8cbe0, 0xd8e4f0, 0xaec2da],
    trims: [0x2c3c52, 0x384d68, 0x4a6280, 0x243448],
    glasses: [0x1e4e73, 0x245d85, 0x1b4466],
  },
  bank: {
    key: 'bank',
    labelVN: 'NGÂN HÀNG & TÀI CHÍNH',
    jpDefault: '銀行',
    floorRange: [6, 24],
    interiorTheme: 2,
    facadeStyle: 2,
    propKit: 'bank',
    roofFeature: 'clock_crest',
    accents: [0xf0c75e, 0xe3b448, 0xd8a842, 0x68d4a8],
    walls: [0xe2dcd0, 0xd4cfc4, 0xe8e2d6, 0xc9c6be],
    trims: [0x4e463a, 0x7d683c, 0x3a3e48, 0x685a3e],
    glasses: [0x2b3e52, 0x34495e, 0x283848],
  },
  clinic: {
    key: 'clinic',
    labelVN: 'BỆNH VIỆN & PHÒNG KHÁM',
    jpDefault: '医療',
    floorRange: [4, 20],
    interiorTheme: 2,
    facadeStyle: 1,
    propKit: 'clinic',
    roofFeature: 'medical_cross',
    accents: [0x38e4b8, 0x52d6ff, 0x2ed49e, 0xff6b7a],
    walls: [0xedf6f5, 0xe4f1f6, 0xf2f7f8, 0xdfeef0],
    trims: [0x2d6e70, 0x4a7f8c, 0x5c8e94, 0x36787e],
    glasses: [0x3b7888, 0x468896, 0x326a7a],
  },
  cinema: {
    key: 'cinema',
    labelVN: 'RẠP CHIẾU PHIM',
    jpDefault: '劇場',
    floorRange: [3, 14],
    interiorTheme: 3,
    facadeStyle: 5,
    propKit: 'cinema',
    roofFeature: 'marquee_crown',
    accents: [0xffd24c, 0xff52a8, 0xff4f5e, 0x64b5ff],
    walls: [0x26223c, 0x382032, 0x1f2a44, 0x322546],
    trims: [0xc99c3c, 0x4a2f52, 0x2e3b5c],
    glasses: [0x342d59, 0x3e2a4a, 0x2a365c],
  },
  arcade: {
    key: 'arcade',
    labelVN: 'TRUNG TÂM ARCADE',
    jpDefault: '遊技',
    floorRange: [3, 12],
    interiorTheme: 3,
    facadeStyle: 5,
    propKit: 'arcade',
    roofFeature: 'marquee_crown',
    accents: [0xff4fd8, 0x38f2ff, 0x9c6bff, 0xffb830],
    walls: [0x241d42, 0x1c2748, 0x2e1e48, 0x1f2c42],
    trims: [0x181430, 0x3d2864, 0x263864],
    glasses: [0x2d356b, 0x3a2b6e, 0x24426e],
  },
  bookstore: {
    key: 'bookstore',
    labelVN: 'NHÀ SÁCH & MANGA',
    jpDefault: '書店',
    floorRange: [2, 10],
    interiorTheme: 1,
    facadeStyle: 0,
    propKit: 'bookstore',
    roofFeature: 'sky_terrace',
    accents: [0x76e8c0, 0xf2be66, 0x6cc8e8, 0xe89b64],
    walls: [0xe6dfd1, 0xd8e2d8, 0xeadcc8, 0xd2d8dc],
    trims: [0x4a3d31, 0x355046, 0x5c4734, 0x3d4b58],
    glasses: [0x3d5254, 0x4a5248, 0x3a4a56],
  },
  vinyl: {
    key: 'vinyl',
    labelVN: 'ĐĨA THAN & ÂM NHẠC',
    jpDefault: '音盤',
    floorRange: [2, 8],
    interiorTheme: 1,
    facadeStyle: 5,
    propKit: 'vinyl',
    roofFeature: 'vinyl_sculpture',
    accents: [0xb378ff, 0xff9a44, 0x48e0d8, 0xff6890],
    walls: [0x2a2638, 0x332b34, 0x232d3d, 0x3a2e38],
    trims: [0x201d28, 0x8c6d3e, 0x3e3252],
    glasses: [0x363252, 0x42384c, 0x2c3c52],
  },
  florist: {
    key: 'florist',
    labelVN: 'TIỆM HOA & VƯỜN KÍNH',
    jpDefault: '花苑',
    floorRange: [1, 4],
    interiorTheme: 1,
    facadeStyle: 0,
    propKit: 'florist',
    roofFeature: 'glass_pergola',
    accents: [0xff7eb8, 0x5ce098, 0xffd05c, 0xc490ff],
    walls: [0xf0f4ec, 0xf6eef2, 0xe6f2ea, 0xf4f0e4],
    trims: [0x3e6650, 0x587a62, 0x7c6878, 0x4c7056],
    glasses: [0x548276, 0x608a80, 0x4c786a],
  },
  fashion: {
    key: 'fashion',
    labelVN: 'THỜI TRANG CAO CẤP',
    jpDefault: '服飾',
    floorRange: [2, 18],
    interiorTheme: 2,
    facadeStyle: 4,
    propKit: 'fashion',
    roofFeature: 'sky_terrace',
    accents: [0xffa6c4, 0xf2cf7e, 0xd8a2ff, 0xff6b88],
    walls: [0xf2ece8, 0x2a2834, 0xebe4ee, 0xf5efe6],
    trims: [0x222028, 0xc49c54, 0x403846, 0xa8864c],
    glasses: [0x3c3648, 0x4c4254, 0x363242],
  },
  dojo: {
    key: 'dojo',
    labelVN: 'VÕ ĐƯỜNG & HỘI QUÁN',
    jpDefault: '道場',
    floorRange: [1, 6],
    interiorTheme: 1,
    facadeStyle: 3,
    propKit: 'dojo',
    roofFeature: 'torii_roof',
    accents: [0xe84c3d, 0xf0be54, 0x52c896, 0xff8844],
    walls: [0xe8e0d2, 0x342c28, 0xded5c4, 0x3d332d],
    trims: [0x2a201c, 0x6b2822, 0x46362c],
    glasses: [0x5e5446, 0x4a4036, 0x564c3e],
  },
  gallery: {
    key: 'gallery',
    labelVN: 'PHÒNG TRANH & NGHỆ THUẬT',
    jpDefault: '画廊',
    floorRange: [2, 12],
    interiorTheme: 3,
    facadeStyle: 4,
    propKit: 'gallery',
    roofFeature: 'sky_terrace',
    accents: [0x6ec4ff, 0xff7a6b, 0xf5c452, 0xa882ff],
    walls: [0xf0f0f2, 0xeae6e0, 0xe2e8f0, 0xdedcd8],
    trims: [0x343844, 0x8a764c, 0x464e5c, 0x3c4452],
    glasses: [0x446078, 0x4e6678, 0x3c566c],
  },
  media: {
    key: 'media',
    labelVN: 'TRUYỀN THÔNG & THƯƠNG MẠI',
    jpDefault: '放送',
    floorRange: [6, 26],
    interiorTheme: 3,
    facadeStyle: 5,
    propKit: 'media',
    roofFeature: 'helipad_spire',
    accents: [0xff5e7e, 0x48e8ff, 0xffc648, 0x9e78ff],
    walls: [0xc4d0e2, 0x2c344a, 0xd2dcea, 0x36324e],
    trims: [0x262e42, 0x465878, 0x3a3656],
    glasses: [0x26486e, 0x343a68, 0x224064],
  },
  jewelry: {
    key: 'jewelry',
    labelVN: 'TRANG SỨC & KIM HOÀN',
    jpDefault: '宝石',
    floorRange: [1, 6],
    interiorTheme: 2,
    facadeStyle: 4,
    propKit: 'jewelry',
    roofFeature: 'diamond_crown',
    accents: [0xf7d87c, 0x58e6ff, 0x3ce8b5, 0xffd268],
    walls: [0x1b1d2b, 0x252232, 0xf2ece2, 0x1e2536],
    trims: [0xd4af5a, 0xe5c36c, 0x2b2838, 0xc49c48],
    glasses: [0x24425c, 0x284c52, 0x20364c],
  },
  karaoke: {
    key: 'karaoke',
    labelVN: 'KARAOKE & PHÒNG HÁT VIP',
    jpDefault: 'カラオケ',
    floorRange: [2, 8],
    interiorTheme: 3,
    facadeStyle: 5,
    propKit: 'karaoke',
    roofFeature: 'karaoke_neon',
    accents: [0xff44cc, 0x36f0ff, 0xffd24c, 0xb85cff],
    walls: [0x1e183c, 0x261a44, 0x182242, 0x2d1b46],
    trims: [0x15102b, 0x4a2468, 0xc89a38, 0x24305c],
    glasses: [0x382868, 0x283a6e, 0x462464],
  },
};

export const CATEGORY_KEYS = Object.keys(BRAND_CATEGORIES);

/* ---------- 12 Curated Flagship Central Plaza Hero Brands ---------- */

export const HERO_PLAZA_BRANDS = [
  {
    name: 'Tiệm Bánh Bơ Vàng',
    shortName: 'BƠ VÀNG',
    sub: 'Croissant Bơ Pháp Nướng Nóng Mỗi Giờ',
    jpTag: '焼菓子',
    category: 'bakery',
    floors: 1,
    accentHex: 0xffcb52,
    wallHex: 0xf4e4c8,
    trimHex: 0x7c4e28,
    glassHex: 0x5c4a38,
  },
  {
    name: 'Kim Hoàn Ngọc Bảo',
    shortName: 'NGỌC BẢO',
    sub: 'Kim Cương Tự Nhiên · Nhẫn Cưới & Đá Quý Hoàng Gia',
    jpTag: '宝飾館',
    category: 'jewelry',
    floors: 2,
    accentHex: 0xf7d87c,
    wallHex: 0x1b1e2c,
    trimHex: 0xd8b45c,
    glassHex: 0x264862,
  },
  {
    name: 'Cà Phê Rang Mộc Kurokawa',
    shortName: 'KUROKAWA',
    sub: 'Espresso Thủ Công & Pour Over Tuyển Chọn',
    jpTag: '黒川珈琲',
    category: 'cafe',
    floors: 2,
    accentHex: 0xffb366,
    wallHex: 0xe6d2bc,
    trimHex: 0x563626,
    glassHex: 0x4c3b30,
  },
  {
    name: 'Mì Ramen Hỏa Long',
    shortName: 'HỎA LONG',
    sub: 'Nước Dùng Hầm 18 Giờ · Đêm Khuya Aether',
    jpTag: '火龍麺',
    category: 'ramen',
    floors: 2,
    accentHex: 0xff5a36,
    wallHex: 0x382826,
    trimHex: 0x82281e,
    glassHex: 0x623828,
  },
  {
    name: 'Vườn Hoa Lam Ngọc',
    shortName: 'LAM NGỌC',
    sub: 'Nhà Kính Hoa Tươi & Nghệ Thuật Ikebana',
    jpTag: '藍玉花苑',
    category: 'florist',
    floors: 3,
    accentHex: 0x5ee8a4,
    wallHex: 0xedf6ee,
    trimHex: 0x3a6a52,
    glassHex: 0x52887c,
  },
  {
    name: 'Karaoke Ngân Hà VIP',
    shortName: 'NGÂN HÀ VIP',
    sub: 'Phòng Hát VIP Âm Thanh Vòm 360° · Ánh Sáng Neon',
    jpTag: '銀河歌',
    category: 'karaoke',
    floors: 4,
    accentHex: 0xff44cc,
    wallHex: 0x1f173e,
    trimHex: 0x4c246e,
    glassHex: 0x38266c,
  },
  {
    name: 'Akiba Pulse Arcade',
    shortName: 'AKIBA PULSE',
    sub: 'Trung Tâm Game Nhịp Điệu & Gắp Thú',
    jpTag: '電脳遊技',
    category: 'arcade',
    floors: 4,
    accentHex: 0xff4fd8,
    wallHex: 0x221c42,
    trimHex: 0x3e2668,
    glassHex: 0x2f346e,
  },
  {
    name: 'Rạp Chiếu Phim Ánh Sao',
    shortName: 'ÁNH SAO',
    sub: 'IMAX Starlight · Điện Ảnh Đỉnh Cao',
    jpTag: '星光劇場',
    category: 'cinema',
    floors: 6,
    accentHex: 0xffd24c,
    wallHex: 0x24203c,
    trimHex: 0xc99c3c,
    glassHex: 0x342c5a,
  },
  {
    name: 'Ngân Hàng Thái Dương',
    shortName: 'THÁI DƯƠNG',
    sub: 'Tài Chính Hoàng Kim & Tín Dụng Aether',
    jpTag: '太陽銀行',
    category: 'bank',
    floors: 10,
    accentHex: 0xf2c95c,
    wallHex: 0xe4ded2,
    trimHex: 0x7d683c,
    glassHex: 0x2c4054,
  },
  {
    name: 'Bệnh Viện Quốc Tế Bạch Liên',
    shortName: 'BẠCH LIÊN',
    sub: 'Trung Tâm Y Tế Công Nghệ Cao 24/7',
    jpTag: '白蓮医療',
    category: 'clinic',
    floors: 12,
    accentHex: 0x38e8bc,
    wallHex: 0xeef7f6,
    trimHex: 0x2e7074,
    glassHex: 0x3c7d8e,
  },
  {
    name: 'Khách Sạn Thiên Đỉnh Grand',
    shortName: 'THIÊN ĐỈNH',
    sub: 'Khách Sạn 5 Sao & Sky Observatory Suite',
    jpTag: '天頂酒店',
    category: 'hotel',
    floors: 20,
    accentHex: 0xf8d87a,
    wallHex: 0xede6da,
    trimHex: 0xb89248,
    glassHex: 0x30507a,
  },
  {
    name: 'Tập Đoàn Aether Dynamics',
    shortName: 'AETHER DYN',
    sub: 'Trí Tuệ Nhân Tạo · Năng Lượng & Robotics',
    jpTag: '蒼穹電脳',
    category: 'tech',
    floors: 26,
    accentHex: 0x4cf4ff,
    wallHex: 0xcad8ea,
    trimHex: 0x2c3e56,
    glassHex: 0x1e5078,
  },
];

/* ---------- Floor Directory Templates (by Category) ---------- */

const FLOOR_DIR_TEMPLATES = {
  cafe: {
    f1: 'Sảnh Espresso & Quầy Rang Thủ Công',
    f2: 'Không Gian Đọc Sách & Ban Công Nắng',
    mid: ['Phòng Thử Nếm Cà Phê Đơn Vùng', 'Xưởng Rang Hạt & Trà Đạo', 'Phòng Học Pha Chế Barista'],
    top: 'Sân Thượng Cà Phê Ngắm Phố',
  },
  ramen: {
    f1: 'Quầy Mì Nóng & Bếp Hầm Nước Dùng',
    f2: 'Phòng Chiếu Tatami & Góc Đèn Lồng',
    mid: ['Phòng Tiệc Nhóm & Quầy Gyoza'],
    top: 'Gác Mái Đèn Lồng Đêm Khuya',
  },
  bakery: {
    f1: 'Lò Nướng Thủ Công & Quầy Bánh Sáng',
    f2: 'Góc Thưởng Trà & Bánh Nóng',
    mid: ['Xưởng Bột Men Tự Nhiên'],
    top: 'Tầng Thượng Hương Bơ & Cỏ Ngọt',
  },
  patisserie: {
    f1: 'Tủ Bánh Kem Nghệ Thuật & Macaron',
    f2: 'Salon Trà Chiều Kiểu Pháp',
    mid: ['Xưởng Sô-cô-la Thủ Công', 'Phòng Tiệc Ngọt Riêng Tư'],
    top: 'Vườn Trà Kính Ngắm Hoàng Hôn',
  },
  izakaya: {
    f1: 'Quầy Sushi Tươi & Bếp Nướng Than Hoa',
    f2: 'Phòng Rượu Sake & Bàn Gỗ Ấm Cúng',
    mid: ['Phòng Omakase Riêng Tư', 'Hầm Sake Tuyển Chọn'],
    top: 'Sân Thượng Đèn Lồng Izakaya',
  },
  hotel: {
    f1: 'Đại Sảnh Lễ Tân & Sảnh Chờ Hoàng Gia',
    f2: 'Nhà Hàng Quốc Tế & Sảnh Tiệc Trà',
    mid: [
      'Tầng Phòng Deluxe Hướng Đại Lộ',
      'Khu Spa Khoáng Nóng & Phòng Gym',
      'Tầng Executive Lounge & Hội Nghị',
      'Khu Suite Hạng Sang & Butler',
    ],
    top: 'Sky Suite Tổng Thống & Đài Ngắm Sao',
  },
  tech: {
    f1: 'Sảnh Triển Lãm Công Nghệ & Lễ Tân AI',
    f2: 'Trung Tâm Trải Nghiệm & Quầy Tư Vấn',
    mid: [
      'Phòng Nghiên Cứu Phần Mềm & Dữ Liệu',
      'Xưởng Chế Tạo Robotics & Cảm Biến',
      'Trung Tâm Điện Toán Lượng Tử',
      'Học Viện Sáng Tạo & Hội Trường Lớn',
    ],
    top: 'Đài Quan Sát & Phòng Điều Hành Cấp Cao',
  },
  bank: {
    f1: 'Đại Sảnh Giao Dịch & Dịch Vụ Khách Hàng',
    f2: 'Tư Vấn Đầu Tư & Tín Dụng Cá Nhân',
    mid: [
      'Khối Tài Chính Doanh Nghiệp',
      'Trung Tâm Quản Lý Tài Sản Cao Cấp',
      'Phòng Phân Tích Thị Trường Aether',
      'Ban Kiểm Toán & An Ninh Tài Chính',
    ],
    top: 'Phòng Hội Đồng Quản Trị & Sảnh Toàn Cảnh',
  },
  clinic: {
    f1: 'Sảnh Tiếp Đón & Cấp Cứu Nhanh 24/7',
    f2: 'Khu Khám Chuyên Khoa & Nhà Thuốc',
    mid: [
      'Trung Tâm Chẩn Đoán Hình Ảnh',
      'Khoa Phục Hồi Chức Năng & Dưỡng Sinh',
      'Khu Điều Trị Nội Trú Tiêu Chuẩn Cao',
      'Viện Nghiên Cứu Y Sinh & Gen',
    ],
    top: 'Vườn Hồi Phục Trên Không & Phòng Hội Chẩn',
  },
  cinema: {
    f1: 'Đại Sảnh Bán Vé & Quầy Bắp Rang Bơ',
    f2: 'Phòng Chiếu Tiêu Chuẩn & Lounge Chờ',
    mid: [
      'Cụm Phòng Chiếu Âm Thanh Vòm',
      'Phòng Chiếu IMAX Màn Ảnh Cực Đại',
      'Phòng Chiếu Nghệ Thuật & Độc Lập',
    ],
    top: 'Rạp VIP Ánh Sao & Sky Bar Điện Ảnh',
  },
  arcade: {
    f1: 'Sảnh Máy Gắp Thú & Game Nhịp Điệu',
    f2: 'Đấu Trường Đối Kháng & Đua Xe Giả Lập',
    mid: [
      'Khu Thực Tế Ảo VR & Mô Phỏng Bay',
      'Sàn Thi Đấu eSports & Máy Cổ Điển',
      'Quầy Đổi Quà Figure & Manga',
    ],
    top: 'Đấu Trường Chung Kết Neon Toàn Cảnh',
  },
  bookstore: {
    f1: 'Sảnh Sách Mới, Văn Học & Văn Phòng Phẩm',
    f2: 'Thế Giới Manga, Light Novel & Artbook',
    mid: [
      'Kho Sách Thiết Kế, Kiến Trúc & Lịch Sử',
      'Góc Đọc Yên Tĩnh & Tạp Chí Quốc Tế',
      'Phòng Ra Mắt Sách & Giao Lưu Tác Giả',
    ],
    top: 'Thư Viện Kính Trên Cao & Quầy Trà Sách',
  },
  vinyl: {
    f1: 'Quầy Đĩa Than Tuyển Chọn & Đầu Kim Hi-Fi',
    f2: 'Phòng Nghe Thử Acoustic & Cassette Cổ',
    mid: [
      'Kho Đĩa Jazz, City Pop & Nhạc Phim',
      'Phòng Thu Âm Analog & Phối Khí',
    ],
    top: 'Sky Listening Bar & Sân Khấu Đêm',
  },
  florist: {
    f1: 'Vườn Hoa Tươi & Quầy Bó Hoa Nghệ Thuật',
    f2: 'Nhà Kính Xương Rồng, Lan & Cây Cảnh',
    mid: ['Xưởng Cắm Hoa Ikebana & Tinh Dầu'],
    top: 'Vườn Kính Thiên Đường Trên Mái',
  },
  fashion: {
    f1: 'Sảnh Bộ Sưu Tập Mới & Phụ Kiện Cao Cấp',
    f2: 'Khu Thời Trang Dạo Phố & Thiết Kế Riêng',
    mid: [
      'Tầng Dạ Hội & May Đo Thủ Công',
      'Xưởng Thiết Kế & Kho Vải Lụa',
      'Salon Trang Sức & Nước Hoa Độc Bản',
    ],
    top: 'Sàn Diễn Runway & VIP Styling Lounge',
  },
  dojo: {
    f1: 'Chánh Điện Tập Luyện & Giá Gỗ Kiếm Đạo',
    f2: 'Phòng Thiền Định & Trưng Bày Binh Khí',
    mid: ['Học Đường Võ Học & Thư Pháp', 'Phòng Chữa Lành & Trà Đạo'],
    top: 'Võ Đài Lộng Gió Trên Cao',
  },
  gallery: {
    f1: 'Đại Sảnh Triển Lãm Đương Đại & Tượng Đá',
    f2: 'Phòng Tranh Sơn Dầu, Màu Nước & In Khắc',
    mid: [
      'Không Gian Nghệ Thuật Ánh Sáng',
      'Xưởng Phục Chế & Lưu Trữ Tác Phẩm',
      'Phòng Đấu Giá & Sưu Tầm Nghệ Thuật',
    ],
    top: 'Vườn Tượng Sky Gallery & Sân Thượng',
  },
  media: {
    f1: 'Đại Sảnh Truyền Thông & Màn Hình Tin Tức',
    f2: 'Studio Phỏng Vấn & Trung Tâm Sự Kiện',
    mid: [
      'Phòng Biên Tập & Sản Xuất Phim Trường',
      'Trung Tâm Phát Sóng Trực Tiếp 4K',
      'Hãng Quảng Cáo Sáng Tạo & Thương Mại',
      'Phòng Điều Phối Mạng Lưới Aether',
    ],
    top: 'Đài Phát Sóng Thượng Đỉnh & Sky Studio',
  },
  jewelry: {
    f1: 'Sảnh Trưng Bày Kim Cương & Nhẫn Cưới',
    f2: 'Phòng Chế Tác & VIP Kim Hoàn',
    mid: [
      'Bộ Sưu Tập Đá Quý, Ngọc Trai & Lục Bảo',
      'Phòng Kiểm Định Kim Cương & Đá Thiên Nhiên',
      'Xưởng Khắc Chạm Thủ Công & Thiết Kế Riêng',
    ],
    top: 'Phòng Trưng Bày Độc Bản & Sảnh VIP Hoàng Gia',
  },
  karaoke: {
    f1: 'Sảnh Lễ Tân & Phòng Hát VIP 01-02',
    f2: 'Dãy Phòng Karaoke VIP 201-204',
    mid: [
      'Khu Phòng Hát Gia Đình & Nhóm Bạn',
      'Dãy Phòng Super VIP Âm Thanh Vòm 360°',
      'Phòng Party Neon & Quầy Cocktail Đêm',
    ],
    top: 'Phòng Hát Hoàng Gia & Sân Khấu Đêm',
  },
};

export function buildFloorDirectory(catKey, floors) {
  const tpl = FLOOR_DIR_TEMPLATES[catKey] || FLOOR_DIR_TEMPLATES.cafe;
  const out = [{ floor: 1, label: tpl.f1 }];
  if (floors >= 2) out.push({ floor: 2, label: tpl.f2 });
  // Group related departments on consecutive levels so the lobby sign can show ranges.
  const count = floors - 3;
  const departments = Math.min(count, tpl.mid.length);
  for (let floor = 3; floor < floors; floor++) {
    const department = Math.floor((floor - 3) * departments / count);
    out.push({ floor, label: tpl.mid[department], department });
  }
  if (floors >= 3) out.push({ floor: floors, label: tpl.top });
  return out;
}

/* ---------- 724+ Curated Globally-Unique Brand Roots Across All 20 Categories ---------- */
// Every root across all 20 categories is distinct so both full brand.name and brand.shortName
// are 100% unique with ZERO lazy numeric suffixes!

const CATEGORY_CATALOG = {
  cafe: {
    prefixes: ['Cà Phê', 'Tiệm Cà Phê', 'Rang Xay', 'Trà & Cà Phê', 'Quán Cà Phê'],
    subs: [
      'Rang Mộc Thủ Công & Pour Over',
      'Espresso Đặc Sản & Bánh Sáng',
      'Hạt Arabica Cầu Đất & Trà Ô Long',
      'Không Gian Thư Giãn & Cold Brew',
    ],
    jpTags: ['珈琲', '焙煎', '喫茶', '茶房'],
    roots: [
      'Sương Sớm', 'Nắng Chiều', 'Khói Lam', 'Đồi Thông', 'Mưa Phùn', 'Lá Phong',
      'Cỏ Mật', 'Gió Thu', 'Trăng Non', 'Bến Mơ', 'Mộc Trà', 'Hương Quế',
      'Komorebi', 'Hoshino', 'Tsukimi', 'Asagiri', 'Kazeiro', 'Yukimi',
      'Shizuku', 'Haruka', 'Aozora', 'Kitsune', 'Minato', 'Tachibana',
      'Solstice', 'Verbena', 'Halcyon', 'Velvet', 'Lumina', 'Boreal',
      'Nắng Mai', 'Chiều Tà', 'Đom Đóm', 'Hoa Sữa', 'Vân Du', 'Tĩnh Lặng',
    ],
  },
  ramen: {
    prefixes: ['Mì Ramen', 'Quán Mì', 'Tiệm Ramen', 'Mì Nhật', 'Phố Mì'],
    subs: [
      'Nước Dùng Tonkotsu Hầm 16 Giờ',
      'Mì Tươi Thủ Công & Xá Xíu Nướng',
      'Ramen Miso Đậm Vị & Trứng Lòng Đào',
      'Quán Đêm Khuya · Đèn Lồng Ấm Cúng',
    ],
    jpTags: ['麺屋', '拉麺', '一龍', '暖簾'],
    roots: [
      'Xích Long', 'Bạch Hổ', 'Lôi Thần', 'Phong Vũ', 'Huyền Vũ', 'Kim Kê',
      'Kurogane', 'Raiden', 'Tetsujin', 'Fujiyama', 'Kagero', 'Shoryu',
      'Daruma', 'Ebisu', 'Bishamonten', 'Inari', 'Tanuki', 'Hotei',
      'Hỏa Diệm', 'Sóng Bạc', 'Đỉnh Tuyết', 'Rừng Trúc', 'Cầu Đỏ', 'Bếp Than',
      'Akatsuki', 'Yamato', 'Sapporo', 'Hakata', 'Kyushu', 'Sendai',
      'Gió Biển', 'Đêm Đông', 'Lửa Hồng', 'Suối Nóng', 'Vị Xưa', 'Kinh Đô',
    ],
  },
  bakery: {
    prefixes: ['Tiệm Bánh', 'Lò Bánh Mì', 'Bánh Nướng', 'Bếp Bánh', 'Hiệu Bánh'],
    subs: [
      'Men Tự Nhiên & Bơ Thơm Nướng Nóng',
      'Bánh Mì Sourdough & Brioche Thủ Công',
      'Bánh Nướng Kiểu Âu & Sữa Hạt',
      'Hương Lúa Mạch Mới Mỗi Sáng',
    ],
    jpTags: ['焼菓', '麦香', '窯焼', 'パン'],
    roots: [
      'Lúa Vàng', 'Bơ Sữa', 'Mật Ong', 'Hạt Dẻ', 'Hương Vani', 'Quế Thơm',
      'Cối Xay', 'Bình Minh', 'Mùa Gặt', 'Nắng Vàng', 'Đồng Cỏ', 'Hạt Mầm',
      'Brioche', 'Levain', 'Farine', 'Pain Doré', 'Tartine', 'Boulange',
      'Komugi', 'Kogane', 'Koharu', 'Hinata', 'Mugiho', 'Anpan',
      'Bếp Củi', 'Giỏ Mây', 'Khăn Xanh', 'Sớm Mai', 'Nếp Xưa', 'Vị Quê',
      'Saffron', 'Cardamom', 'Nutmeg', 'Cinnamon', 'Hazelnut', 'Almond',
    ],
  },
  patisserie: {
    prefixes: ['Bánh Ngọt', 'Tiệm Trà Bánh', 'Patisserie', 'Salon Bánh', 'Ngọt Ngào'],
    subs: [
      'Bánh Kem Nghệ Thuật & Trà Hoa Nhài',
      'Macaron Thủ Công & Mousse Trái Cây',
      'Trà Chiều Kiểu Pháp & Tart Dâu Tây',
      'Sô-cô-la Tươi & Bánh Ngọt Mùa Xuân',
    ],
    jpTags: ['洋菓', '甘味', '紅茶', '桜菓'],
    roots: [
      'Mây Hồng', 'Cánh Đào', 'Sương Ngọc', 'Hoa Mơ', 'Trà Bạch', 'Ngọc Trai',
      'Chantilly', 'Millefeuille', 'Éclair', 'Praline', 'Ganache', 'Madeleine',
      'Sakuragi', 'Momoka', 'Ichigo', 'Yuzuka', 'Matcha', 'Shirayuki',
      'Amour', 'Fleuron', 'Meringue', 'Caramel', 'Pistache', 'Framboise',
      'Bạch Trà', 'Lệ Chi', 'Hồng Nhung', 'Tuyết Liên', 'Cúc Họa', 'Sữa Hoa',
      'Celeste', 'Seraphine', 'Rosette', 'Chiffon', 'Parfait', 'Soufflé',
    ],
  },
  izakaya: {
    prefixes: ['Izakaya', 'Quán Nướng', 'Sushi & Sake', 'Tiệm Nhật', 'Hầm Sake'],
    subs: [
      'Yakitori Than Hoa & Rượu Sake Tuyển Chọn',
      'Sashimi Tươi Trong Ngày & Omakase',
      'Món Nhắm Truyền Thống & Bia Lạnh',
      'Không Gian Đèn Lồng Ấm Cúng Đêm Khuya',
    ],
    jpTags: ['酒場', '鮨処', '炭火', '居酒屋'],
    roots: [
      'Ngư Ông', 'Bến Cảng', 'Sóng Đỏ', 'Đèn Lồng', 'Trăng Rằm', 'Thuyền Gỗ',
      'Kuroshio', 'Umihara', 'Takumi', 'Katsuo', 'Maguro', 'Sazae',
      'Izumo', 'Naniwa', 'Gion', 'Shinano', 'Kamo', 'Arashiyama',
      'Biển Đông', 'Đảo Ngọc', 'Vịnh Xanh', 'Bờ Cát', 'San Hô', 'Hải Âu',
      'Hokkaido', 'Okinawa', 'Kanazawa', 'Nagasaki', 'Matsue', 'Takayama',
      'Bếp Lửa', 'Rượu Nếp', 'Chén Ngọc', 'Đêm Trăng', 'Quán Nhỏ', 'Hương Biển',
    ],
  },
  hotel: {
    prefixes: ['Khách Sạn', 'Grand Hotel', 'Tháp Khách Sạn', 'Dinh Thự', 'Aether Suites'],
    subs: [
      'Khách Sạn 5 Sao & Hồ Bơi Vô Cực',
      'Sky Suite Toàn Cảnh & Nhà Hàng Thượng Hạng',
      'Nghỉ Dưỡng Đô Thị & Spa Khoáng Nóng',
      'Dịch Vụ Hoàng Gia & Phòng Hội Nghị Quốc Tế',
    ],
    jpTags: ['酒店', '蒼天', '白銀', '王冠'],
    roots: [
      'Hoàng Gia', 'Ngân Hà', 'Vương Miện', 'Kim Cương', 'Bạch Kim', 'Hải Đăng',
      'Sovereign', 'Belvedere', 'Aurelia', 'Imperial', 'Monarch', 'Vespera',
      'Sotenkaku', 'Hakugin', 'Seiran', 'Kogetsu', 'Ryokufu', 'Tenzan',
      'Thiên Hà', 'Thiên Thanh', 'Minh Châu', 'Đông Phương', 'Cẩm Thạch', 'Trường An',
      'Excelsior', 'Majestic', 'Regency', 'Astoria', 'Mirador', 'Elysian',
      'Tây Hồ', 'Nam Hải', 'Bắc Đẩu', 'Thiên Nga', 'Hồng Ngọc', 'Phượng Hoàng',
    ],
  },
  tech: {
    prefixes: ['Tập Đoàn', 'Công Nghệ', 'Hệ Thống', 'Phòng Lab', 'Kỹ Thuật'],
    subs: [
      'Trí Tuệ Nhân Tạo & Hạ Tầng Đám Mây',
      'Vi Mạch Lượng Tử & Năng Lượng Sạch',
      'Robotics Tự Hành & Đô Thị Thông Minh',
      'Cảm Biến Quang Học & Mạng Lưới Aether',
    ],
    jpTags: ['電脳', '未来', '量子', '精密'],
    roots: [
      'Hyperion', 'Valkyrie', 'Chronos', 'Helios', 'Kestrel', 'Aegis',
      'Nexora', 'Synthetix', 'Quanta', 'Vortex', 'Stratos', 'Solarix',
      'MiraiCore', 'DennoLab', 'Kagaku', 'Seimitsu', 'HikariSys', 'Ryushi',
      'Thiên Cơ', 'Quang Minh', 'Tinh Vân', 'Lượng Tử', 'Tân Kỷ', 'Bạch Quang',
      'Orbis', 'Polaris', 'Zenith', 'Cortex', 'Vector', 'Cygnus',
      'Kinetix', 'Optima', 'Arcadia', 'Novaris', 'Veridian', 'Cobalt',
    ],
  },
  bank: {
    prefixes: ['Ngân Hàng', 'Tài Chính', 'Quỹ Đầu Tư', 'Tín Dụng', 'Kho Bạc'],
    subs: [
      'Ngân Hàng Thương Mại & Quản Lý Tài Sản',
      'Tài Chính Quốc Tế & Tín Dụng Doanh Nghiệp',
      'Bảo Hiểm Đầu Tư & Lưu Ký Hoàng Kim',
      'Giải Pháp Thanh Toán Số Toàn Cầu',
    ],
    jpTags: ['銀行', '信託', '金庫', '資産'],
    roots: [
      'Thịnh Vượng', 'Trường Thịnh', 'An Khang', 'Kim Bảo', 'Đại Tín', 'Phú Quý',
      'Hưng Phát', 'Vĩnh Phát', 'Toàn Cầu', 'Đại Dương', 'Hoàng Kim', 'Minh Tín',
      'Meridian', 'Sterling', 'Vanguard', 'Citadel', 'Crestwood', 'Fidelity',
      'Shintaku', 'Kinko', 'Daiwa', 'Mitsui', 'Sumitomo', 'Mizuho',
      'Bảo Tín', 'Khải Hoàn', 'Bình An', 'Đồng Tâm', 'Tân Tiến', 'Hòa Bình',
      'Capitol', 'Keystone', 'Bullion', 'Reserve', 'Treasury', 'Dominion',
    ],
  },
  clinic: {
    prefixes: ['Bệnh Viện', 'Phòng Khám', 'Trung Tâm Y Tế', 'Viện Dưỡng Sinh', 'Y Khoa'],
    subs: [
      'Chăm Sóc Sức Khỏe Toàn Diện 24/7',
      'Chẩn Đoán Công Nghệ Cao & Nội Khoa',
      'Nha Khoa, Nhãn Khoa & Phục Hồi Chức Năng',
      'Y Học Hiện Đại Kết Hợp Dưỡng Sinh',
    ],
    jpTags: ['医療', '病院', '養生', '白衣'],
    roots: [
      'An Nhiên', 'Tâm Đức', 'Hạnh Phúc', 'Bình Minh Y', 'Hoa Sen', 'Thảo Dược',
      'Minh Tâm', 'Nhân Ái', 'Trường Thọ', 'Thanh Xuân', 'Diệu Pháp', 'An Lạc',
      'Vitalis', 'Salus', 'Sanctuary', 'Medica', 'Benevolence', 'Clarity',
      'Seimei', 'Kenko', 'Yojo', 'Hakua', 'Shinryo', 'Iyasu',
      'Ngọc Lan', 'Cẩm Tú', 'Thiên Y', 'Phúc An', 'Vạn Xuân', 'Đông Y',
      'Serenity', 'Asclepius', 'Lifecare', 'Wellness', 'BioCare', 'PureLife',
    ],
  },
  cinema: {
    prefixes: ['Rạp Chiếu Phim', 'Nhà Hát', 'Rạp Điện Ảnh', 'Cụm Rạp', 'Khán Phòng'],
    subs: [
      'Màn Ảnh IMAX & Âm Thanh Vòm Sống Động',
      'Điện Ảnh Anime, Bom Tấn & Phim Nghệ Thuật',
      'Phòng Chiếu Đêm & Ghế Nằm Hạng Sang',
      'Liên Hoan Phim Độc Lập & Chiếu Sớm',
    ],
    jpTags: ['劇場', '映画', '銀幕', '星劇'],
    roots: [
      'Bầu Trời', 'Ngân Mạc', 'Sao Băng', 'Hào Quang', 'Chạng Vạng', 'Đêm Sao',
      'Lumière', 'Odeon', 'Rialto', 'Palais', 'Cineplex', 'Marquee',
      'Ginmaku', 'Seigeki', 'Eigakan', 'Shochiku', 'Toho', 'Kadokawa',
      'Nguyệt Ảnh', 'Quang Ảnh', 'Mộng Mơ', 'Kịch Trường', 'Cánh Buồm', 'Kính Vạn',
      'Starlight', 'Spotlight', 'Premiere', 'Cinemax', 'Biograph', 'Pantheon',
      'Vũ Trụ', 'Phim Trường', 'Màn Nhung', 'Ánh Đèn', 'Sân Khấu', 'Huyền Ảo',
    ],
  },
  arcade: {
    prefixes: ['Trung Tâm Game', 'Arcade', 'Đấu Trường', 'Thế Giới Game', 'Khu Vui Chơi'],
    subs: [
      'Máy Nhịp Điệu, Đối Kháng & Gắp Thú UFO',
      'Thực Tế Ảo VR & Đua Xe Giả Lập 4D',
      'eSports Arena & Thế Giới Thùng Game Cổ',
      'Khu Giải Trí Neon Mở Cửa Tới Khuya',
    ],
    jpTags: ['遊技', '電遊', '格闘', '音弾'],
    roots: [
      'PixelWave', 'HyperBit', 'NeonDash', 'TurboJoy', 'ComboMax', 'StarCoin',
      'LaserBeat', 'PrismPlay', 'Overdrive', 'GlitchPop', 'CyberRing', 'NovaPlay',
      'Taito', 'Segaia', 'Namcoir', 'Capcomia', 'Konamia', 'Akihabara',
      'Tia Chớp', 'Nhịp Điệu', 'Pháo Hoa', 'Sấm Sét', 'Cầu Vồng', 'Sao Chổi',
      'Joystick', 'HighScore', 'Continue', 'BossRush', 'PowerUp', 'LevelUp',
      'Bão Điện', 'Sóng Từ', 'Vũ Điệu', 'Ngôi Sao', 'Hào Khí', 'Đột Phá',
    ],
  },
  bookstore: {
    prefixes: ['Nhà Sách', 'Hiệu Sách', 'Thư Quán', 'Tiệm Manga', 'Kho Sách'],
    subs: [
      'Văn Học, Thiết Kế, Manga & Light Novel',
      'Sách Hiếm, Artbook & Văn Phòng Phẩm Nhật',
      'Không Gian Đọc Sách Yên Tĩnh & Tạp Chí',
      'Ấn Phẩm Nghệ Thuật & Sách Ngoại Văn',
    ],
    jpTags: ['書店', '文庫', '漫画', '書斎'],
    roots: [
      'Trang Giấy', 'Mực Xanh', 'Ngòi Bút', 'Thư Hương', 'Đèn Bàn', 'Kệ Gỗ',
      'Cổ Tích', 'Mùa Đọc', 'Khởi Nguyên', 'Tri Thức', 'Bản Thảo', 'Chữ Vàng',
      'Bunko', 'Shosai', 'Tsutaya', 'Kinokuniya', 'Maruzen', 'Junkudo',
      'Folio', 'Codex', 'Parchment', 'Lexicon', 'Vellum', 'Chapter',
      'Lá Thư', 'Tập Thơ', 'Góc Tĩnh', 'Mái Hiên', 'Sông Trăng', 'Bút Nghiên',
      'Scriptorium', 'Librairie', 'Athenaeum', 'Anthology', 'Chronicle', 'Prologue',
    ],
  },
  vinyl: {
    prefixes: ['Đĩa Than', 'Tiệm Nhạc', 'Vinyl Bar', 'Phòng Thu', 'Hiệu Âm Thanh'],
    subs: [
      'Đĩa Than City Pop, Jazz & Nhạc Phim Cổ',
      'Thiết Bị Hi-Fi Analog & Tai Nghe Kiểm Âm',
      'Phòng Nghe Nhạc Đêm & Băng Cassette',
      'Tuyển Tập Đĩa Hiếm Từ Tokyo & Sài Gòn',
    ],
    jpTags: ['音盤', '音楽', '響館', '夜音'],
    roots: [
      'Giai Điệu', 'Bản Giao', 'Nốt Trầm', 'Khúc Mưa', 'Đêm Jazz', 'Tiếng Vang',
      'Turntable', 'GrooveBox', 'Analogia', 'Harmonia', 'Crescendo', 'Resonance',
      'Onban', 'Hibiki', 'Senritsu', 'Kanade', 'Yozora', 'Rhythmica',
      'Cung Đàn', 'Sóng Âm', 'Đàn Tranh', 'Kèn Đồng', 'Hòa Âm', 'Tĩnh Âm',
      'BlueNote', 'WaxWorks', 'NeedleDrop', 'HiFiClub', 'TapeDeck', 'Vinylia',
      'Phím Đàn', 'Mưa Đêm', 'Khúc Thu', 'Dư Âm', 'Tiếng Tơ', 'Bản Ballad',
    ],
  },
  florist: {
    prefixes: ['Tiệm Hoa', 'Vườn Hoa', 'Nhà Kính', 'Hoa Nghệ Thuật', 'Thảo Mộc'],
    subs: [
      'Hoa Tươi Nhập Khẩu & Nghệ Thuật Cắm Hoa',
      'Nhà Kính Cây Cảnh, Lan Hồ Điệp & Terrarium',
      'Bó Hoa Thiết Kế & Tinh Dầu Thiên Nhiên',
      'Không Gian Xanh Mát Giữa Lòng Thành Phố',
    ],
    jpTags: ['花苑', '花屋', '植物', '緑園'],
    roots: [
      'Cẩm Chướng', 'Hướng Dương', 'Oải Hương', 'Mẫu Đơn', 'Thủy Tiên', 'Tú Cầu',
      'Bách Hợp', 'Trà My', 'Phong Lan', 'Mai Anh', 'Dạ Yến', 'Thiên Điểu',
      'Hanazono', 'Botanica', 'Kadan', 'Midoriga', 'Tsubaki', 'Ajisai',
      'Petaluma', 'Camellia', 'Wisteria', 'Magnolia', 'Gardenia', 'Freesia',
      'Vườn Xuân', 'Sắc Hoa', 'Nụ Hồng', 'Cỏ Xanh', 'Sương Hoa', 'Hương Rừng',
      'Herbarium', 'Conservatory', 'Blossom', 'Meadow', 'Orchidée', 'Jardin',
    ],
  },
  fashion: {
    prefixes: ['Thời Trang', 'Nhà Mốt', 'Boutique', 'Xưởng May', 'Atelier'],
    subs: [
      'Bộ Sưu Tập Mùa Mới & Thiết Kế Độc Bản',
      'Lụa Tơ Tằm, Vest May Đo & Phụ Kiện Da',
      'Phong Cách Tokyo Streetwear & Haute Couture',
      'Trang Sức Thủ Công & Nước Hoa Cao Cấp',
    ],
    jpTags: ['服飾', '洋装', '綾絹', '流行'],
    roots: [
      'Lụa Tơ', 'Cẩm Nhung', 'Gấm Vóc', 'Ánh Trăng', 'Dạ Hội', 'Sợi Vàng',
      'Maison', 'Couture', 'Silhouet', 'Sartoria', 'Atelier', 'VogueLine',
      'Ayaginu', 'Nishiki', 'Kasuri', 'Yuzen', 'Kinuori', 'Someno',
      'Brocade', 'Cashmere', 'Organza', 'Chiffonier', 'Taffeta', 'Satinelle',
      'Kiều Diễm', 'Thanh Lịch', 'Ngọc Diệp', 'Tố Nữ', 'Mỹ Lệ', 'Yến Oanh',
      'Elegance', 'Chateau', 'Opaline', 'Marquise', 'Duchess', 'Riviera',
    ],
  },
  dojo: {
    prefixes: ['Võ Đường', 'Hội Quán', 'Kiếm Đạo', 'Trà & Võ', 'Tịnh Xá'],
    subs: [
      'Kendo, Aikido & Nghệ Thuật Rèn Luyện Tâm Thân',
      'Võ Học Cổ Truyền & Thư Pháp Đạo',
      'Cung Đạo Kyudo & Thiền Định Sáng',
      'Huấn Luyện Tinh Hoa & Giao Lưu Võ Sĩ',
    ],
    jpTags: ['道場', '武館', '剣心', '静心'],
    roots: [
      'Thanh Long', 'Hắc Hổ', 'Bạch Hạc', 'Thần Ưng', 'Vô Cực', 'Thái Cực',
      'Chân Võ', 'Tĩnh Tâm', 'Kiên Định', 'Hùng Phong', 'Trường Kiếm', 'Thiết Quyền',
      'Bushido', 'Kenshin', 'Shingen', 'Musashi', 'Kojiro', 'Hattori',
      'Takeda', 'Uesugi', 'Oda', 'Sanada', 'Shimazu', 'Date',
      'Đức Võ', 'Nhất Kiếm', 'Bách Thắng', 'Phi Vân', 'Lôi Đình', 'Sơn Lâm',
      'Seishin', 'Mushin', 'Zanshin', 'Fudoshin', 'KendoKan', 'AikiKan',
    ],
  },
  gallery: {
    prefixes: ['Phòng Tranh', 'Triển Lãm', 'Bảo Tàng Nhỏ', 'Xưởng Vẽ', 'Art Space'],
    subs: [
      'Tranh Sơn Dầu, Màu Nước & Điêu Khắc Đương Đại',
      'Triển Lãm Nghệ Thuật Ánh Sáng & Sắp Đặt',
      'Không Gian Sáng Tác & Tranh In Khắc Gỗ',
      'Sưu Tập Tác Phẩm Nghệ Sĩ Trẻ Aether',
    ],
    jpTags: ['画廊', '美術', '彩館', '芸術'],
    roots: [
      'Sắc Màu', 'Nét Cọ', 'Chân Dung', 'Phong Cảnh', 'Thủy Mặc', 'Sơn Mài',
      'Khung Vàng', 'Bóng Nắng', 'Mảng Sáng', 'Tạo Hình', 'Điêu Khắc', 'Phác Thảo',
      'Garou', 'Bijutsu', 'Irodori', 'Ukiyo', 'Sumie', 'Nihonga',
      'Palette', 'Chroma', 'Fresco', 'Mosaic', 'Aquarelle', 'Impasto',
      'Tượng Đá', 'Gốm Sứ', 'Sơn Dầu', 'Bích Họa', 'Ánh Bạc', 'Hội Họa',
      'Esthetica', 'VanguardArt', 'Curator', 'Kinetica', 'PrismArt', 'Solarium',
    ],
  },
  media: {
    prefixes: ['Truyền Thông', 'Đài Phát Sóng', 'Tòa Soạn', 'Studio', 'Thương Mại'],
    subs: [
      'Phát Sóng Trực Tiếp 4K & Bản Tin Đô Thị',
      'Sản Xuất Phim Hoạt Hình & Quảng Cáo Sáng Tạo',
      'Tòa Soạn Nhật Báo & Tạp Chí Văn Hóa',
      'Trung Tâm Sự Kiện & Mạng Lưới Truyền Hình',
    ],
    jpTags: ['放送', '報道', '映像', '通信'],
    roots: [
      'Tín Hiệu', 'Sóng Xanh', 'Nhịp Sống', 'Tin Nhanh', 'Tiêu Điểm', 'Toàn Cảnh',
      'Tầm Nhìn', 'Góc Quay', 'Ống Kính', 'Đường Truyền', 'Phát Thanh', 'Nhật Báo',
      'Hoso', 'Eizo', 'Tsushin', 'Dentsu', 'Hakuhodo', 'AsahiTV',
      'Broadcast', 'Telecom', 'Spectrum', 'HorizonTV', 'PulseNews', 'WaveCast',
      'Kênh Sáng', 'Thời Đại', 'Hải Đăng Tin', 'Cầu Nối', 'Đa Chiều', 'Sáng Tạo',
      'SkylineTV', 'MetroCast', 'Airwave', 'Headline', 'Editorial', 'PrimeTime',
    ],
  },
  jewelry: {
    prefixes: ['Kim Hoàn', 'Trang Sức', 'Ngọc Quý', 'Bạch Kim', 'Kim Cương'],
    subs: [
      'Kim Cương Tự Nhiên, Nhẫn Cưới & Đá Quý Tuyển Chọn',
      'Chế Tác Vàng 24K, Bạch Kim & Ngọc Trai Cao Cấp',
      'Trang Sức Thiết Kế Độc Bản & Kiểm Định Quốc Tế',
      'Lục Bảo, Sapphire & Bộ Sưu Tập Hoàng Gia Aether',
    ],
    jpTags: ['宝石', '宝飾', '真珠', '貴金'],
    roots: [
      'Ánh Kim', 'Lục Bảo', 'Ngọc Bích', 'Trân Châu', 'Hoàng Ngọc', 'Bích Ngọc',
      'Hồng Lựu', 'Tử Ngọc', 'Phi Thúy', 'Hổ Phách', 'Thạch Anh', 'Bảo Thạch',
      'Kỳ Trân', 'Kim Tuyến', 'Ngân Châu', 'Khánh Ngọc', 'Minh Ngọc', 'Vân Ngọc',
      'Thanh Châu', 'Diễm Châu', 'Nhật Quang', 'Nguyệt Quang', 'Lấp Lánh', 'Thiên Ngọc',
      'Carat', 'Solitaire', 'Brilliant', 'Sapphira', 'Emeralda', 'Rubina',
      'Diamant', 'Platina', 'Hoseki', 'Shinju', 'Kagayaki', 'Kirameki',
      'Opalia', 'Crystalia',
    ],
  },
  karaoke: {
    prefixes: ['Karaoke', 'Karaoke VIP', 'Phòng Hát', 'KTV', 'Club Karaoke'],
    subs: [
      'Phòng Hát VIP Âm Thanh Vòm 360° & Màn Hình 4K',
      'Hệ Thống Ánh Sáng Neon, Sân Khấu Đêm & Cocktail',
      'Phòng Hát Gia Đình, Party Nhóm Bạn Mở Cửa Tới Khuya',
      'Kho Nhạc Quốc Tế Cập Nhật & Micro Không Dây Hi-Fi',
    ],
    jpTags: ['カラオケ', '歌館', '夜歌', '音星'],
    roots: [
      'Ánh Đêm', 'Giai Điệu Vàng', 'Phố Sáng', 'Nhịp Tim', 'Đêm Nhạc', 'Hòa Ca',
      'Vũ Khúc', 'Sao Đêm', 'Sân Khấu Vàng', 'Âm Vang', 'Khúc Ca', 'Đèn Màu',
      'Hội Ngộ', 'Sôi Động', 'Thăng Hoa', 'Rực Rỡ', 'Đêm Say', 'Ánh Tím',
      'Phố Đêm', 'Hương Đêm', 'Tia Sáng', 'Khúc Hát', 'Ngân Nga', 'Hoàng Hôn Đêm',
      'StarVox', 'NeonMic', 'EchoPop', 'VibeBox', 'SingStar', 'PulseKTV',
      'MoonMic', 'DiscoLux', 'UtaBox', 'KoeClub', 'YoruUta', 'KaraStar',
      'MelodyBox', 'Encore',
    ],
  },
};

const FALLBACK_ADJ = [
  'Thiên', 'Ngọc', 'Thanh', 'Minh', 'Hải', 'Vân', 'Hoàng', 'Bạch',
  'Lam', 'Hồng', 'Kim', 'Nhật', 'Nguyệt', 'Tinh', 'Phong', 'Linh',
  'An', 'Thái', 'Phúc', 'Xuân', 'Thu', 'Đông', 'Hạ', 'Tân',
];
const FALLBACK_NOUN = [
  'Hòa', 'Khánh', 'Lộc', 'Phát', 'Vương', 'Đỉnh', 'Sơn', 'Giang',
  'Châu', 'Cảnh', 'Hương', 'Trà', 'Viên', 'Lâu', 'Các', 'Đường',
  'Quán', 'Phố', 'Thành', 'Nguyên', 'Quang', 'Dương', 'Vũ', 'Lan',
];

function makeShortName(root) {
  return root.toUpperCase().trim();
}

function buildCategoryPool(catKey, rng) {
  const spec = CATEGORY_CATALOG[catKey];
  const out = [];
  const n = spec.roots.length;
  // Deterministic Fisher-Yates shuffle of indices
  const order = Array.from({ length: n }, (_, i) => i);
  for (let i = n - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    const tmp = order[i];
    order[i] = order[j];
    order[j] = tmp;
  }
  for (let k = 0; k < n; k++) {
    const idx = order[k];
    const root = spec.roots[idx];
    const prefix = spec.prefixes[(idx + Math.floor(rng() * spec.prefixes.length)) % spec.prefixes.length];
    const name = `${prefix} ${root}`;
    const shortName = makeShortName(root);
    const sub = spec.subs[(idx + k) % spec.subs.length];
    const jpTag = spec.jpTags[idx % spec.jpTags.length];
    out.push({ name, shortName, sub, jpTag, category: catKey });
  }
  return out;
}

function pickPalette(cat, rng) {
  const pick = (arr) => arr[Math.floor(rng() * arr.length) % arr.length];
  return {
    accentHex: pick(cat.accents),
    wallHex: pick(cat.walls),
    trimHex: pick(cat.trims),
    glassHex: pick(cat.glasses),
  };
}

function chooseRingConfig(r) {
  if (r < 260) {
    return {
      minF: 6, maxF: 28,
      cats: ['tech', 'hotel', 'bank', 'media', 'clinic', 'fashion', 'cinema', 'arcade', 'karaoke', 'jewelry', 'gallery', 'bookstore', 'vinyl', 'cafe', 'patisserie', 'izakaya', 'ramen', 'dojo'],
    };
  }
  if (r < 480) {
    return {
      minF: 4, maxF: 18,
      cats: ['hotel', 'bank', 'clinic', 'media', 'fashion', 'jewelry', 'karaoke', 'cinema', 'arcade', 'gallery', 'bookstore', 'vinyl', 'dojo', 'izakaya', 'cafe', 'patisserie', 'tech', 'ramen', 'bakery', 'florist'],
    };
  }
  if (r < 720) {
    return {
      minF: 2, maxF: 10,
      cats: ['cafe', 'ramen', 'bakery', 'patisserie', 'izakaya', 'florist', 'jewelry', 'karaoke', 'bookstore', 'vinyl', 'dojo', 'gallery', 'fashion', 'arcade', 'cinema', 'clinic', 'media', 'bank', 'hotel'],
    };
  }
  return {
    minF: 1, maxF: 6,
    cats: ['bakery', 'jewelry', 'karaoke', 'cafe', 'ramen', 'patisserie', 'florist', 'izakaya', 'dojo', 'bookstore', 'vinyl', 'gallery', 'fashion', 'arcade', 'clinic'],
  };
}

function applyBrandToTower(t, idx, data, isHero) {
  const cat = BRAND_CATEGORIES[data.category] || BRAND_CATEGORIES.cafe;
  const floors = Math.max(1, Math.min(28, Math.round(data.floors)));
  const base = floors === 1 ? PODIUM_1F_H : PODIUM_2F_H;
  const upperFloors = Math.max(0, floors - 2);
  const h = floors === 1
    ? PODIUM_1F_H
    : (floors === 2 ? PODIUM_2F_H : PODIUM_2F_H + upperFloors * UPPER_FLOOR_H);

  t.floors = floors;
  t.base = base;
  t.upperFloors = upperFloors;
  t.h = h;
  t.brand = {
    id: `brand_${String(idx).padStart(3, '0')}`,
    index: idx,
    name: data.name,
    shortName: data.shortName,
    sub: data.sub,
    jpTag: data.jpTag || cat.jpDefault,
    category: cat.key,
    categoryLabel: cat.labelVN,
    interiorTheme: cat.interiorTheme,
    floors,
    accentHex: data.accentHex,
    wallHex: data.wallHex,
    trimHex: data.trimHex,
    glassHex: data.glassHex,
    facadeStyle: cat.facadeStyle,
    propKit: cat.propKit,
    roofFeature: cat.roofFeature,
    floorDirectory: buildFloorDirectory(cat.key, floors),
    isHero: Boolean(isHero),
  };
}

/* ---------- assignUniqueBrands(towers, seed = 90210) ---------- */

export function assignUniqueBrands(towers, seed = 90210) {
  if (!Array.isArray(towers)) throw new Error('assignUniqueBrands expects an array of towers');
  const rng = makeRng(seed ^ 0x51a3c7);

  // Pre-build shuffled pools for all 20 categories (724 handcrafted entries)
  const pools = {};
  const poolCursor = {};
  for (const key of CATEGORY_KEYS) {
    pools[key] = buildCategoryPool(key, rng);
    poolCursor[key] = 0;
  }

  const usedNames = new Set();
  const usedShortNames = new Set();
  const categoryCounts = {};
  for (const key of CATEGORY_KEYS) categoryCounts[key] = 0;

  let fallbackCursor = 0;
  const nextUniqueFromCategory = (catKey) => {
    const list = pools[catKey];
    while (poolCursor[catKey] < list.length) {
      const cand = list[poolCursor[catKey]++];
      if (!usedNames.has(cand.name) && !usedShortNames.has(cand.shortName)) {
        usedNames.add(cand.name);
        usedShortNames.add(cand.shortName);
        return cand;
      }
    }
    // Non-numeric poetic compound fallback if ever > 648 towers
    const spec = CATEGORY_CATALOG[catKey];
    const maxCombos = FALLBACK_ADJ.length * FALLBACK_NOUN.length;
    for (let step = 0; step < maxCombos * 2; step++) {
      const c = fallbackCursor++;
      const a = FALLBACK_ADJ[c % FALLBACK_ADJ.length];
      const b = FALLBACK_NOUN[Math.floor(c / FALLBACK_ADJ.length) % FALLBACK_NOUN.length];
      const a2 = FALLBACK_ADJ[Math.floor(c / maxCombos) % FALLBACK_ADJ.length];
      const root = c < maxCombos ? `${a} ${b}` : `${a} ${a2} ${b}`;
      const prefix = spec.prefixes[c % spec.prefixes.length];
      const name = `${prefix} ${root}`;
      const shortName = makeShortName(root);
      if (!usedNames.has(name) && !usedShortNames.has(shortName)) {
        usedNames.add(name);
        usedShortNames.add(shortName);
        return {
          name,
          shortName,
          sub: spec.subs[c % spec.subs.length],
          jpTag: spec.jpTags[c % spec.jpTags.length],
          category: catKey,
        };
      }
    }
    throw new Error(`Exhausted unique brand names for category ${catKey}`);
  };

  // Step 1: Identify the 12 towers nearest Central Plaza spawn (0, +40)
  const indexed = towers.map((t, idx) => ({
    t,
    idx,
    spawnDist: Math.hypot((t.x || 0) - 0, (t.z || 0) - 40),
    padArea: (t.pw || t.w || 30) * (t.pd || t.d || 30),
  }));
  indexed.sort((a, b) => a.spawnDist - b.spawnDist || a.idx - b.idx);

  const heroSlots = indexed.slice(0, Math.min(HERO_PLAZA_BRANDS.length, towers.length));
  // Pair cozy 1F-3F hero shops to smaller pads and towering 12F-26F flagships to larger pads
  heroSlots.sort((a, b) => a.padArea - b.padArea || a.spawnDist - b.spawnDist);
  const sortedHeroes = HERO_PLAZA_BRANDS.slice(0, heroSlots.length).sort((a, b) => a.floors - b.floors);

  const heroSet = new Set();
  for (let i = 0; i < heroSlots.length; i++) {
    const slot = heroSlots[i];
    const hero = sortedHeroes[i];
    heroSet.add(slot.idx);
    usedNames.add(hero.name);
    usedShortNames.add(hero.shortName);
    applyBrandToTower(slot.t, slot.idx, hero, true);
    categoryCounts[hero.category]++;
  }

  // Step 2: Assign remaining towers with guaranteed 20-category coverage & urban ring realism
  const uncoveredCats = CATEGORY_KEYS.filter((k) => categoryCounts[k] === 0);
  const remaining = indexed.filter((item) => !heroSet.has(item.idx));

  for (let i = 0; i < remaining.length; i++) {
    const { t, idx, padArea } = remaining[i];
    const r = typeof t.r === 'number' ? t.r : Math.hypot(t.x || 0, t.z || 0);
    const ring = chooseRingConfig(r);

    let catKey = null;
    if (uncoveredCats.length > 0) {
      // Prioritize uncovered categories near downtown/mid-ring so all 20 categories appear early
      let pickIdx = uncoveredCats.findIndex((k) => {
        const [cMin, cMax] = BRAND_CATEGORIES[k].floorRange;
        return cMax >= ring.minF && cMin <= ring.maxF;
      });
      if (pickIdx < 0) pickIdx = 0;
      catKey = uncoveredCats.splice(pickIdx, 1)[0];
    } else {
      // Choose a category compatible with the ring that still has unused handcrafted brands
      const eligible = ring.cats.filter((k) => poolCursor[k] < pools[k].length);
      const candidates = eligible.length > 0 ? eligible : ring.cats;
      // Weight slightly towards less-represented categories for rich street variety
      let bestK = candidates[Math.floor(rng() * candidates.length)];
      let bestScore = Infinity;
      const tries = Math.min(4, candidates.length);
      for (let s = 0; s < tries; s++) {
        const ck = candidates[Math.floor(rng() * candidates.length)];
        const score = categoryCounts[ck] + rng() * 2.5;
        if (score < bestScore) {
          bestScore = score;
          bestK = ck;
        }
      }
      catKey = bestK;
    }

    const cat = BRAND_CATEGORIES[catKey];
    const [catMin, catMax] = cat.floorRange;
    let lo = Math.max(catMin, ring.minF);
    let hi = Math.min(catMax, ring.maxF);
    if (lo > hi) {
      // Keep category physically believable if ring disagrees
      lo = catMin;
      hi = catMax;
    }

    // Subtle pad-size & radial bias so bigger downtown footprints feel tall & majestic
    const padK = Math.max(0, Math.min(1, (padArea - 650) / 1600));
    const mixU = rng() * 0.72 + padK * 0.28;
    const floors = Math.max(1, Math.min(28, lo + Math.round(mixU * (hi - lo))));

    const entry = nextUniqueFromCategory(catKey);
    const palette = pickPalette(cat, rng);
    applyBrandToTower(t, idx, {
      ...entry,
      floors,
      ...palette,
    }, false);
    categoryCounts[catKey]++;
  }

  // Step 3: Hard Uniqueness & Floor Math Verification
  const verifyNames = new Set();
  const verifyShorts = new Set();
  let minFloors = Infinity;
  let maxFloors = 0;
  for (let i = 0; i < towers.length; i++) {
    const t = towers[i];
    const b = t.brand;
    if (!b || !b.name || !b.shortName) {
      throw new Error(`assignUniqueBrands: missing brand on tower index ${i}`);
    }
    if (verifyNames.has(b.name)) {
      throw new Error(`assignUniqueBrands: duplicate brand.name "${b.name}" at index ${i}`);
    }
    if (verifyShorts.has(b.shortName)) {
      throw new Error(`assignUniqueBrands: duplicate brand.shortName "${b.shortName}" at index ${i}`);
    }
    verifyNames.add(b.name);
    verifyShorts.add(b.shortName);
    if (t.floors < minFloors) minFloors = t.floors;
    if (t.floors > maxFloors) maxFloors = t.floors;
  }

  return {
    totalAssigned: towers.length,
    uniqueNames: verifyNames.size,
    uniqueShortNames: verifyShorts.size,
    categoryCounts,
    minFloors: towers.length > 0 ? minFloors : 0,
    maxFloors,
    heroCount: heroSlots.length,
  };
}

/* ---------- Category Luxury Anime Signboard Themes (All 20 Categories) ---------- */

const CATEGORY_SIGN_THEMES = {
  cafe:       { bg0: '#24140d', bg1: '#3b2114', bg2: '#1b0f0a', bevelHi: '#ffe0a8', bevelLo: '#6e4226', style: 'artisan',     subBg: 'rgba(20,10,6,0.52)' },
  bakery:     { bg0: '#2b190c', bg1: '#4a2b12', bg2: '#221308', bevelHi: '#ffe59e', bevelLo: '#8a5220', style: 'artisan',     subBg: 'rgba(28,15,6,0.54)' },
  patisserie: { bg0: '#2d1425', bg1: '#4e213e', bg2: '#211022', bevelHi: '#ffd2ec', bevelLo: '#874268', style: 'artisan',     subBg: 'rgba(28,10,22,0.52)' },
  ramen:      { bg0: '#240c0c', bg1: '#421612', bg2: '#190a0c', bevelHi: '#ffc478', bevelLo: '#7a2418', style: 'traditional', subBg: 'rgba(24,8,8,0.56)' },
  izakaya:    { bg0: '#1c101c', bg1: '#381920', bg2: '#140c16', bevelHi: '#ffd088', bevelLo: '#7c2b22', style: 'traditional', subBg: 'rgba(20,9,14,0.56)' },
  dojo:       { bg0: '#1d1310', bg1: '#361f18', bg2: '#150f0d', bevelHi: '#f4d082', bevelLo: '#6b281c', style: 'traditional', subBg: 'rgba(18,10,8,0.58)' },
  hotel:      { bg0: '#0e1628', bg1: '#1d2b48', bg2: '#111829', bevelHi: '#fce29c', bevelLo: '#8c6b2d', style: 'luxury',      subBg: 'rgba(8,14,26,0.58)' },
  bank:       { bg0: '#101824', bg1: '#212d3d', bg2: '#141a24', bevelHi: '#f5d47a', bevelLo: '#7c622b', style: 'luxury',      subBg: 'rgba(10,14,22,0.58)' },
  jewelry:    { bg0: '#0a0d1d', bg1: '#191d3b', bg2: '#0f1229', bevelHi: '#ffebb0', bevelLo: '#9e7c36', style: 'luxury',      subBg: 'rgba(8,10,24,0.62)' },
  fashion:    { bg0: '#191322', bg1: '#31213d', bg2: '#14101c', bevelHi: '#f8d8a2', bevelLo: '#7a5a68', style: 'luxury',      subBg: 'rgba(16,10,22,0.56)' },
  clinic:     { bg0: '#092229', bg1: '#123d46', bg2: '#0a1f28', bevelHi: '#9efbe6', bevelLo: '#1e6e72', style: 'medical',     subBg: 'rgba(6,24,30,0.56)' },
  tech:       { bg0: '#081529', bg1: '#102b4d', bg2: '#09162e', bevelHi: '#92f8ff', bevelLo: '#22598a', style: 'tech',        subBg: 'rgba(6,16,32,0.60)' },
  media:      { bg0: '#131330', bg1: '#242052', bg2: '#10142e', bevelHi: '#94ecff', bevelLo: '#5a3c8c', style: 'tech',        subBg: 'rgba(10,10,30,0.58)' },
  cinema:     { bg0: '#240d1e', bg1: '#3e1634', bg2: '#17112c', bevelHi: '#ffe282', bevelLo: '#8c5a20', style: 'neon',        subBg: 'rgba(20,8,20,0.58)' },
  arcade:     { bg0: '#150d34', bg1: '#2e1658', bg2: '#10173e', bevelHi: '#8cf8ff', bevelLo: '#8a248c', style: 'neon',        subBg: 'rgba(14,8,34,0.60)' },
  karaoke:    { bg0: '#180b32', bg1: '#3a1352', bg2: '#121238', bevelHi: '#ff96f0', bevelLo: '#802294', style: 'neon',        subBg: 'rgba(18,8,36,0.60)' },
  florist:    { bg0: '#0d2219', bg1: '#1a3e2c', bg2: '#0f241c', bevelHi: '#b6f7cf', bevelLo: '#327550', style: 'botanical',   subBg: 'rgba(8,24,16,0.54)' },
  bookstore:  { bg0: '#1c1813', bg1: '#30271e', bg2: '#171c22', bevelHi: '#f4d99e', bevelLo: '#6b5336', style: 'artisan',     subBg: 'rgba(16,14,10,0.56)' },
  vinyl:      { bg0: '#181326', bg1: '#2d2042', bg2: '#141224', bevelHi: '#ffd28e', bevelLo: '#6a468c', style: 'neon',        subBg: 'rgba(14,10,24,0.58)' },
  gallery:    { bg0: '#161924', bg1: '#282d40', bg2: '#141722', bevelHi: '#f2dba2', bevelLo: '#5a627a', style: 'luxury',      subBg: 'rgba(12,14,22,0.56)' },
};

function getSignTheme(category) {
  return CATEGORY_SIGN_THEMES[category] || CATEGORY_SIGN_THEMES.cafe;
}

function drawRoundedRectPath(g, x, y, w, h, rad) {
  const r = Math.min(rad, w * 0.5, h * 0.5);
  g.beginPath();
  g.moveTo(x + r, y);
  g.lineTo(x + w - r, y);
  g.quadraticCurveTo(x + w, y, x + w, y + r);
  g.lineTo(x + w, y + h - r);
  g.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  g.lineTo(x + r, y + h);
  g.quadraticCurveTo(x, y + h, x, y + h - r);
  g.lineTo(x, y + r);
  g.quadraticCurveTo(x, y, x + r, y);
  g.closePath();
}

function drawCornerBrackets(g, x, y, w, h, len, color, lw) {
  g.save();
  g.strokeStyle = color;
  g.lineWidth = lw;
  g.lineCap = 'square';
  g.beginPath();
  // Top-left
  g.moveTo(x, y + len); g.lineTo(x, y); g.lineTo(x + len, y);
  // Top-right
  g.moveTo(x + w - len, y); g.lineTo(x + w, y); g.lineTo(x + w, y + len);
  // Bottom-left
  g.moveTo(x, y + h - len); g.lineTo(x, y + h); g.lineTo(x + len, y + h);
  // Bottom-right
  g.moveTo(x + w - len, y + h); g.lineTo(x + w, y + h); g.lineTo(x + w, y + h - len);
  g.stroke();
  g.restore();
}

function drawGlassSheen(g, x, y, w, h, alpha = 0.11) {
  g.save();
  g.beginPath();
  g.rect(x, y, w, h);
  g.clip();
  // Crisp diagonal glossy reflection band
  const sheen = g.createLinearGradient(x, y, x + w * 0.65, y + h);
  sheen.addColorStop(0, `rgba(255,255,255,${(alpha * 1.45).toFixed(3)})`);
  sheen.addColorStop(0.32, `rgba(255,255,255,${(alpha * 0.45).toFixed(3)})`);
  sheen.addColorStop(0.33, 'rgba(255,255,255,0)');
  sheen.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = sheen;
  g.beginPath();
  g.moveTo(x, y);
  g.lineTo(x + w * 0.56, y);
  g.lineTo(x + w * 0.28, y + h);
  g.lineTo(x, y + h);
  g.closePath();
  g.fill();

  // Secondary thin crystal glint stripe
  g.fillStyle = `rgba(255,255,255,${(alpha * 0.65).toFixed(3)})`;
  g.beginPath();
  g.moveTo(x + w * 0.62, y);
  g.lineTo(x + w * 0.68, y);
  g.lineTo(x + w * 0.42, y + h);
  g.lineTo(x + w * 0.36, y + h);
  g.closePath();
  g.fill();

  // Subtle top lip highlight
  g.fillStyle = `rgba(255,255,255,${(alpha * 1.6).toFixed(3)})`;
  g.fillRect(x, y, w, Math.max(1.2, h * 0.035));
  g.restore();
}

function drawCrispText(g, text, x, y, fillColor, shadowOffset = 1.6, strokeWidth = 0) {
  g.save();
  g.fillStyle = 'rgba(4, 6, 14, 0.90)';
  g.fillText(text, x + shadowOffset * 0.45, y + shadowOffset);
  if (strokeWidth > 0) {
    g.strokeStyle = 'rgba(5, 8, 18, 0.85)';
    g.lineWidth = strokeWidth;
    g.lineJoin = 'round';
    g.strokeText(text, x, y);
  }
  g.fillStyle = fillColor;
  g.fillText(text, x, y);
  g.restore();
}

/* ---------- Custom Vector Category Emblems (All 20 Categories) ---------- */

export function drawCategoryEmblem(g, category, cx, cy, r, accentColor, lightColor = '#fff7e6') {
  g.save();
  g.translate(cx, cy);
  g.strokeStyle = accentColor;
  g.fillStyle = accentColor;
  g.lineWidth = Math.max(1.5, r * 0.12);
  g.lineCap = 'round';
  g.lineJoin = 'round';

  switch (category) {
    case 'cafe': {
      // Sculpted espresso cup + saucer + crema highlight + graceful rising steam curls
      g.beginPath();
      g.moveTo(-r * 0.54, -r * 0.12);
      g.lineTo(r * 0.36, -r * 0.12);
      g.quadraticCurveTo(r * 0.34, r * 0.46, r * 0.18, r * 0.52);
      g.lineTo(-r * 0.36, r * 0.52);
      g.quadraticCurveTo(-r * 0.52, r * 0.46, -r * 0.54, -r * 0.12);
      g.closePath();
      g.fill();
      // Crema highlight rim
      g.strokeStyle = lightColor;
      g.lineWidth = Math.max(1.2, r * 0.09);
      g.beginPath();
      g.moveTo(-r * 0.44, -r * 0.02);
      g.lineTo(r * 0.26, -r * 0.02);
      g.stroke();
      // Cup handle + saucer
      g.strokeStyle = accentColor;
      g.lineWidth = Math.max(1.5, r * 0.12);
      g.beginPath();
      g.arc(r * 0.36, r * 0.16, r * 0.22, -Math.PI * 0.48, Math.PI * 0.48);
      g.stroke();
      g.beginPath();
      g.moveTo(-r * 0.66, r * 0.64);
      g.quadraticCurveTo(-r * 0.08, r * 0.74, r * 0.54, r * 0.64);
      g.stroke();
      // Double rising steam curls
      g.strokeStyle = lightColor;
      g.lineWidth = Math.max(1.2, r * 0.09);
      for (const sx of [-r * 0.26, r * 0.05]) {
        g.beginPath();
        g.moveTo(sx, -r * 0.26);
        g.bezierCurveTo(sx - r * 0.16, -r * 0.44, sx + r * 0.16, -r * 0.56, sx - r * 0.02, -r * 0.76);
        g.stroke();
      }
      break;
    }
    case 'ramen': {
      // Ornate steaming ramen bowl + wavy rim + crossed chopsticks + rising steam
      g.beginPath();
      g.arc(0, r * 0.06, r * 0.62, 0, Math.PI);
      g.closePath();
      g.fill();
      g.fillRect(-r * 0.30, r * 0.62, r * 0.60, r * 0.15);
      // Decorative light rim band on bowl
      g.strokeStyle = lightColor;
      g.lineWidth = Math.max(1.2, r * 0.09);
      g.beginPath();
      g.moveTo(-r * 0.52, r * 0.22);
      g.lineTo(r * 0.52, r * 0.22);
      g.stroke();
      // Crossed chopsticks + steam wisps
      g.beginPath();
      g.moveTo(-r * 0.62, -r * 0.24);
      g.lineTo(r * 0.64, -r * 0.56);
      g.moveTo(-r * 0.58, -r * 0.08);
      g.lineTo(r * 0.64, -r * 0.28);
      g.stroke();
      g.strokeStyle = accentColor;
      for (const sx of [-r * 0.22, r * 0.12]) {
        g.beginPath();
        g.moveTo(sx, -r * 0.34);
        g.quadraticCurveTo(sx - r * 0.12, -r * 0.54, sx + r * 0.06, -r * 0.74);
        g.stroke();
      }
      break;
    }
    case 'bakery': {
      // Sculpted golden croissant arc + crisp scoring + twin crossed wheat sprigs
      g.beginPath();
      g.arc(0, r * 0.22, r * 0.58, Math.PI * 1.12, Math.PI * 1.88);
      g.quadraticCurveTo(r * 0.74, r * 0.38, r * 0.44, r * 0.54);
      g.quadraticCurveTo(0, r * 0.08, -r * 0.44, r * 0.54);
      g.quadraticCurveTo(-r * 0.74, r * 0.38, -r * 0.54, 0.0);
      g.closePath();
      g.fill();
      g.strokeStyle = lightColor;
      g.lineWidth = Math.max(1.2, r * 0.09);
      for (const ang of [-0.38, 0, 0.38]) {
        g.beginPath();
        g.moveTo(Math.sin(ang) * r * 0.42, -r * 0.32);
        g.lineTo(Math.sin(ang) * r * 0.26, r * 0.16);
        g.stroke();
      }
      // Twin golden wheat-ear accents crowning the croissant
      g.fillStyle = lightColor;
      for (const s of [-1, 1]) {
        g.beginPath();
        g.ellipse(s * r * 0.24, -r * 0.58, r * 0.14, r * 0.07, s * -0.5, 0, Math.PI * 2);
        g.fill();
      }
      g.beginPath();
      g.arc(0, -r * 0.68, r * 0.08, 0, Math.PI * 2);
      g.fill();
      break;
    }
    case 'patisserie': {
      // Layered French cake slice + scalloped frosting + ruby cherry + sparkle
      g.beginPath();
      g.moveTo(-r * 0.58, r * 0.56);
      g.lineTo(r * 0.62, r * 0.56);
      g.lineTo(r * 0.62, -r * 0.10);
      g.lineTo(-r * 0.58, -r * 0.44);
      g.closePath();
      g.fill();
      g.strokeStyle = lightColor;
      g.lineWidth = Math.max(1.3, r * 0.10);
      g.beginPath();
      g.moveTo(-r * 0.54, r * 0.10);
      g.lineTo(r * 0.58, r * 0.20);
      g.moveTo(-r * 0.54, r * 0.34);
      g.lineTo(r * 0.58, r * 0.40);
      g.stroke();
      // Cream swirl & glossy cherry
      g.fillStyle = lightColor;
      g.beginPath();
      g.arc(-r * 0.10, -r * 0.50, r * 0.19, 0, Math.PI * 2);
      g.fill();
      g.strokeStyle = accentColor;
      g.beginPath();
      g.moveTo(-r * 0.06, -r * 0.66);
      g.quadraticCurveTo(r * 0.14, -r * 0.80, r * 0.22, -r * 0.66);
      g.stroke();
      break;
    }
    case 'izakaya': {
      // Glowing ribbed chochin lantern + inner warm core + lacquer caps + tassel
      g.beginPath();
      g.ellipse(0, -r * 0.02, r * 0.46, r * 0.56, 0, 0, Math.PI * 2);
      g.fill();
      // Subtle luminous center core
      g.fillStyle = lightColor;
      g.globalAlpha = 0.38;
      g.beginPath();
      g.ellipse(0, -r * 0.02, r * 0.22, r * 0.36, 0, 0, Math.PI * 2);
      g.fill();
      g.globalAlpha = 1.0;
      // Top & bottom lacquer caps + hanging bail & tassel
      g.fillStyle = lightColor;
      g.fillRect(-r * 0.28, -r * 0.68, r * 0.56, r * 0.14);
      g.fillRect(-r * 0.24, r * 0.50, r * 0.48, r * 0.12);
      g.strokeStyle = lightColor;
      g.lineWidth = Math.max(1.1, r * 0.08);
      g.beginPath();
      g.moveTo(0, r * 0.62);
      g.lineTo(0, r * 0.78);
      g.stroke();
      g.strokeStyle = 'rgba(18,8,10,0.60)';
      for (const ry of [-r * 0.24, -r * 0.02, r * 0.20]) {
        g.beginPath();
        g.moveTo(-r * 0.44, ry);
        g.lineTo(r * 0.44, ry);
        g.stroke();
      }
      break;
    }
    case 'hotel': {
      // Royal 3-peak gilded crown + jewel tips + 4-point star crest above
      g.beginPath();
      g.moveTo(-r * 0.60, r * 0.48);
      g.lineTo(-r * 0.68, -r * 0.18);
      g.lineTo(-r * 0.26, r * 0.10);
      g.lineTo(0, -r * 0.44);
      g.lineTo(r * 0.26, r * 0.10);
      g.lineTo(r * 0.68, -r * 0.18);
      g.lineTo(r * 0.60, r * 0.48);
      g.closePath();
      g.fill();
      g.fillStyle = lightColor;
      g.fillRect(-r * 0.62, r * 0.55, r * 1.24, r * 0.15);
      // Jewel pearls on crown tips + radiant star above center peak
      for (const [jx, jy] of [[-r * 0.68, -r * 0.24], [0, -r * 0.50], [r * 0.68, -r * 0.24]]) {
        g.beginPath();
        g.arc(jx, jy, r * 0.09, 0, Math.PI * 2);
        g.fill();
      }
      g.strokeStyle = lightColor;
      g.lineWidth = Math.max(1.1, r * 0.08);
      g.beginPath();
      g.moveTo(0, -r * 0.80); g.lineTo(0, -r * 0.60);
      g.moveTo(-r * 0.10, -r * 0.70); g.lineTo(r * 0.10, -r * 0.70);
      g.stroke();
      break;
    }
    case 'tech': {
      // Cyber circuit-diamond AI core with glowing traces & terminal nodes
      g.beginPath();
      g.moveTo(0, -r * 0.62);
      g.lineTo(r * 0.62, 0);
      g.lineTo(0, r * 0.62);
      g.lineTo(-r * 0.62, 0);
      g.closePath();
      g.stroke();
      // Inner luminous diamond + core dot
      g.fillStyle = accentColor;
      g.globalAlpha = 0.28;
      g.fill();
      g.globalAlpha = 1.0;
      g.fillStyle = lightColor;
      g.beginPath();
      g.arc(0, 0, r * 0.20, 0, Math.PI * 2);
      g.fill();
      // 4 radiating circuit traces with node dots
      g.strokeStyle = accentColor;
      g.fillStyle = lightColor;
      for (let i = 0; i < 4; i++) {
        const a = (i / 4) * Math.PI * 2 + Math.PI * 0.25;
        const x0 = Math.cos(a) * r * 0.42;
        const y0 = Math.sin(a) * r * 0.42;
        const x1 = Math.cos(a) * r * 0.74;
        const y1 = Math.sin(a) * r * 0.74;
        g.beginPath();
        g.moveTo(x0, y0);
        g.lineTo(x1, y1);
        g.stroke();
        g.beginPath();
        g.arc(x1, y1, r * 0.08, 0, Math.PI * 2);
        g.fill();
      }
      break;
    }
    case 'bank': {
      // Classical marble pediment + inner gold dot + 3 fluted pillars + stepped plinth
      g.beginPath();
      g.moveTo(-r * 0.70, -r * 0.18);
      g.lineTo(0, -r * 0.68);
      g.lineTo(r * 0.70, -r * 0.18);
      g.closePath();
      g.fill();
      g.fillStyle = lightColor;
      g.beginPath();
      g.arc(0, -r * 0.36, r * 0.10, 0, Math.PI * 2);
      g.fill();
      g.fillStyle = accentColor;
      for (const px of [-r * 0.46, 0, r * 0.46]) {
        g.fillRect(px - r * 0.11, -r * 0.10, r * 0.22, r * 0.56);
      }
      g.fillStyle = lightColor;
      g.fillRect(-r * 0.68, r * 0.48, r * 1.36, r * 0.11);
      g.fillRect(-r * 0.76, r * 0.60, r * 1.52, r * 0.11);
      break;
    }
    case 'clinic': {
      // Crisp glowing medical cross inside double concentric halo rings
      g.beginPath();
      g.arc(0, 0, r * 0.74, 0, Math.PI * 2);
      g.stroke();
      g.strokeStyle = lightColor;
      g.lineWidth = Math.max(1.0, r * 0.07);
      g.globalAlpha = 0.6;
      g.beginPath();
      g.arc(0, 0, r * 0.58, 0, Math.PI * 2);
      g.stroke();
      g.globalAlpha = 1.0;
      g.fillStyle = accentColor;
      g.fillRect(-r * 0.17, -r * 0.48, r * 0.34, r * 0.96);
      g.fillRect(-r * 0.48, -r * 0.17, r * 0.96, r * 0.34);
      g.fillStyle = lightColor;
      g.fillRect(-r * 0.07, -r * 0.34, r * 0.14, r * 0.68);
      g.fillRect(-r * 0.34, -r * 0.07, r * 0.68, r * 0.14);
      break;
    }
    case 'cinema': {
      // Sculpted cinema film reel with circular sprocket holes + strip tail + star glint
      g.beginPath();
      g.arc(-r * 0.04, -r * 0.04, r * 0.64, 0, Math.PI * 2);
      g.stroke();
      g.fillStyle = accentColor;
      g.globalAlpha = 0.24;
      g.fill();
      g.globalAlpha = 1.0;
      // 4 film reel sprocket holes
      g.fillStyle = lightColor;
      for (let i = 0; i < 4; i++) {
        const a = (i / 4) * Math.PI * 2 + Math.PI * 0.25;
        g.beginPath();
        g.arc(-r * 0.04 + Math.cos(a) * r * 0.34, -r * 0.04 + Math.sin(a) * r * 0.34, r * 0.13, 0, Math.PI * 2);
        g.fill();
      }
      g.fillStyle = accentColor;
      g.beginPath();
      g.arc(-r * 0.04, -r * 0.04, r * 0.13, 0, Math.PI * 2);
      g.fill();
      // Flowing film strip tail
      g.strokeStyle = lightColor;
      g.lineWidth = Math.max(1.5, r * 0.12);
      g.beginPath();
      g.moveTo(r * 0.22, r * 0.56);
      g.quadraticCurveTo(r * 0.56, r * 0.64, r * 0.72, r * 0.46);
      g.stroke();
      break;
    }
    case 'arcade': {
      // Retro neon gamepad + D-pad + twin glowing buttons + upper power spark
      g.beginPath();
      g.ellipse(-r * 0.36, r * 0.10, r * 0.32, r * 0.36, 0, 0, Math.PI * 2);
      g.ellipse(r * 0.36, r * 0.10, r * 0.32, r * 0.36, 0, 0, Math.PI * 2);
      g.fillRect(-r * 0.36, -r * 0.24, r * 0.72, r * 0.52);
      g.fill();
      g.fillStyle = lightColor;
      g.fillRect(-r * 0.46, r * 0.02, r * 0.26, r * 0.09);
      g.fillRect(-r * 0.375, -r * 0.065, r * 0.09, r * 0.26);
      g.beginPath();
      g.arc(r * 0.28, -r * 0.02, r * 0.09, 0, Math.PI * 2);
      g.arc(r * 0.44, r * 0.12, r * 0.09, 0, Math.PI * 2);
      g.fill();
      // Top neon sparkle
      g.strokeStyle = lightColor;
      g.lineWidth = Math.max(1.1, r * 0.08);
      g.beginPath();
      g.moveTo(0, -r * 0.70); g.lineTo(0, -r * 0.44);
      g.moveTo(-r * 0.13, -r * 0.57); g.lineTo(r * 0.13, -r * 0.57);
      g.stroke();
      break;
    }
    case 'bookstore': {
      // Open hardcover book with layered pages + bookmark ribbon
      g.beginPath();
      g.moveTo(0, -r * 0.36);
      g.quadraticCurveTo(-r * 0.36, -r * 0.58, -r * 0.68, -r * 0.34);
      g.lineTo(-r * 0.68, r * 0.48);
      g.quadraticCurveTo(-r * 0.36, r * 0.26, 0, r * 0.50);
      g.quadraticCurveTo(r * 0.36, r * 0.26, r * 0.68, r * 0.48);
      g.lineTo(r * 0.68, -r * 0.34);
      g.quadraticCurveTo(r * 0.36, -r * 0.58, 0, -r * 0.36);
      g.closePath();
      g.fillStyle = accentColor;
      g.globalAlpha = 0.24;
      g.fill();
      g.globalAlpha = 1.0;
      g.stroke();
      g.beginPath();
      g.moveTo(0, -r * 0.36);
      g.lineTo(0, r * 0.50);
      g.stroke();
      // Bookmark ribbon + page lines
      g.strokeStyle = lightColor;
      g.lineWidth = Math.max(1.1, r * 0.08);
      g.beginPath();
      g.moveTo(-r * 0.48, -r * 0.10); g.lineTo(-r * 0.16, -r * 0.14);
      g.moveTo(-r * 0.48, r * 0.12);  g.lineTo(-r * 0.16, r * 0.08);
      g.moveTo(r * 0.16, -r * 0.14);  g.lineTo(r * 0.48, -r * 0.10);
      g.moveTo(r * 0.16, r * 0.08);   g.lineTo(r * 0.48, r * 0.12);
      g.stroke();
      g.fillStyle = lightColor;
      g.fillRect(r * 0.24, -r * 0.44, r * 0.12, r * 0.34);
      break;
    }
    case 'vinyl': {
      // Glossy vinyl record disc + concentric grooves + specular arc + center label
      g.beginPath();
      g.arc(0, 0, r * 0.70, 0, Math.PI * 2);
      g.stroke();
      g.lineWidth = Math.max(1.0, r * 0.07);
      g.beginPath();
      g.arc(0, 0, r * 0.48, 0, Math.PI * 2);
      g.stroke();
      // Glossy specular sheen arc
      g.strokeStyle = lightColor;
      g.beginPath();
      g.arc(0, 0, r * 0.58, -Math.PI * 0.85, -Math.PI * 0.42);
      g.stroke();
      g.fillStyle = accentColor;
      g.beginPath();
      g.arc(0, 0, r * 0.26, 0, Math.PI * 2);
      g.fill();
      g.fillStyle = lightColor;
      g.beginPath();
      g.arc(0, 0, r * 0.09, 0, Math.PI * 2);
      g.fill();
      break;
    }
    case 'florist': {
      // Lush 5-petal sakura/lotus blossom + luminous core + twin botanical leaves
      for (let i = 0; i < 5; i++) {
        const a = (i / 5) * Math.PI * 2 - Math.PI / 2;
        g.beginPath();
        g.ellipse(Math.cos(a) * r * 0.36, Math.sin(a) * r * 0.36, r * 0.26, r * 0.19, a, 0, Math.PI * 2);
        g.fill();
      }
      g.fillStyle = lightColor;
      g.beginPath();
      g.arc(0, 0, r * 0.19, 0, Math.PI * 2);
      g.fill();
      g.fillStyle = accentColor;
      g.beginPath();
      g.arc(0, 0, r * 0.08, 0, Math.PI * 2);
      g.fill();
      break;
    }
    case 'fashion': {
      // Haute-couture diamond crest with inner facets & crown sparkle
      g.beginPath();
      g.moveTo(-r * 0.44, -r * 0.40);
      g.lineTo(r * 0.44, -r * 0.40);
      g.lineTo(r * 0.68, -r * 0.02);
      g.lineTo(0, r * 0.68);
      g.lineTo(-r * 0.68, -r * 0.02);
      g.closePath();
      g.fillStyle = accentColor;
      g.globalAlpha = 0.24;
      g.fill();
      g.globalAlpha = 1.0;
      g.stroke();
      g.beginPath();
      g.moveTo(-r * 0.68, -r * 0.02);
      g.lineTo(r * 0.68, -r * 0.02);
      g.moveTo(-r * 0.22, -r * 0.40);
      g.lineTo(0, r * 0.68);
      g.lineTo(r * 0.22, -r * 0.40);
      g.stroke();
      g.strokeStyle = lightColor;
      g.lineWidth = Math.max(1.1, r * 0.08);
      g.beginPath();
      g.moveTo(0, -r * 0.74); g.lineTo(0, -r * 0.50);
      g.moveTo(-r * 0.12, -r * 0.62); g.lineTo(r * 0.12, -r * 0.62);
      g.stroke();
      break;
    }
    case 'dojo': {
      // Iconic Japanese Torii gate inside a circular mon crest
      g.strokeStyle = lightColor;
      g.lineWidth = Math.max(1.1, r * 0.08);
      g.globalAlpha = 0.55;
      g.beginPath();
      g.arc(0, 0, r * 0.74, 0, Math.PI * 2);
      g.stroke();
      g.globalAlpha = 1.0;

      g.strokeStyle = accentColor;
      g.fillStyle = accentColor;
      g.lineWidth = Math.max(1.8, r * 0.14);
      // Curved upper kasagi lintel
      g.beginPath();
      g.moveTo(-r * 0.62, -r * 0.44);
      g.quadraticCurveTo(0, -r * 0.30, r * 0.62, -r * 0.44);
      g.stroke();
      // Lower nuki tie-beam
      g.lineWidth = Math.max(1.5, r * 0.11);
      g.beginPath();
      g.moveTo(-r * 0.48, -r * 0.14);
      g.lineTo(r * 0.48, -r * 0.14);
      g.stroke();
      // Twin slightly splayed hashira pillars + center gakuzuka plaque
      g.beginPath();
      g.moveTo(-r * 0.34, -r * 0.36); g.lineTo(-r * 0.40, r * 0.56);
      g.moveTo(r * 0.34, -r * 0.36);  g.lineTo(r * 0.40, r * 0.56);
      g.stroke();
      g.fillStyle = lightColor;
      g.fillRect(-r * 0.08, -r * 0.34, r * 0.16, r * 0.22);
      break;
    }
    case 'gallery': {
      // Ornate double-framed artwork with mountain ridge & glowing sun disc
      g.strokeRect(-r * 0.64, -r * 0.54, r * 1.28, r * 1.04);
      g.beginPath();
      g.moveTo(-r * 0.50, r * 0.36);
      g.lineTo(-r * 0.12, -r * 0.14);
      g.lineTo(r * 0.16, r * 0.14);
      g.lineTo(r * 0.36, -r * 0.06);
      g.lineTo(r * 0.52, r * 0.36);
      g.closePath();
      g.fill();
      g.fillStyle = lightColor;
      g.beginPath();
      g.arc(r * 0.28, -r * 0.26, r * 0.13, 0, Math.PI * 2);
      g.fill();
      break;
    }
    case 'jewelry': {
      // Sparkling multi-faceted brilliant diamond gem with crisp highlight glint lines
      g.beginPath();
      g.moveTo(-r * 0.42, -r * 0.40);
      g.lineTo(r * 0.42, -r * 0.40);
      g.lineTo(r * 0.68, -r * 0.04);
      g.lineTo(0, r * 0.68);
      g.lineTo(-r * 0.68, -r * 0.04);
      g.closePath();
      g.fillStyle = accentColor;
      g.globalAlpha = 0.32;
      g.fill();
      g.globalAlpha = 1.0;
      g.strokeStyle = accentColor;
      g.lineWidth = Math.max(1.5, r * 0.11);
      g.stroke();

      // Inner facets (girdle, crown table, star & pavilion lines)
      g.beginPath();
      g.moveTo(-r * 0.68, -r * 0.04);
      g.lineTo(r * 0.68, -r * 0.04);
      g.moveTo(-r * 0.42, -r * 0.40);
      g.lineTo(-r * 0.24, -r * 0.04);
      g.lineTo(0, r * 0.68);
      g.lineTo(r * 0.24, -r * 0.04);
      g.lineTo(r * 0.42, -r * 0.40);
      g.moveTo(-r * 0.24, -r * 0.04);
      g.lineTo(0, -r * 0.40);
      g.lineTo(r * 0.24, -r * 0.04);
      g.stroke();

      // Crisp highlight glint rays & 4-point star sparkle at upper-right crown
      g.strokeStyle = lightColor;
      g.lineWidth = Math.max(1.2, r * 0.09);
      g.beginPath();
      g.moveTo(0, -r * 0.74);
      g.lineTo(0, -r * 0.54);
      g.moveTo(-r * 0.52, -r * 0.62);
      g.lineTo(-r * 0.38, -r * 0.48);
      g.moveTo(r * 0.52, -r * 0.62);
      g.lineTo(r * 0.38, -r * 0.48);
      // 4-point sparkle glint
      g.moveTo(r * 0.56, -r * 0.54);
      g.lineTo(r * 0.56, -r * 0.26);
      g.moveTo(r * 0.42, -r * 0.40);
      g.lineTo(r * 0.70, -r * 0.40);
      g.stroke();
      break;
    }
    case 'karaoke': {
      // Glowing stage microphone flanked by twin musical eighth-notes
      g.fillStyle = accentColor;
      g.beginPath();
      g.arc(0, -r * 0.30, r * 0.27, 0, Math.PI * 2);
      g.fill();
      g.strokeStyle = lightColor;
      g.lineWidth = Math.max(1.3, r * 0.09);
      g.beginPath();
      g.moveTo(-r * 0.26, -r * 0.30);
      g.lineTo(r * 0.26, -r * 0.30);
      g.stroke();
      g.fillStyle = lightColor;
      g.beginPath();
      g.moveTo(-r * 0.14, -r * 0.02);
      g.lineTo(r * 0.14, -r * 0.02);
      g.lineTo(r * 0.09, r * 0.46);
      g.lineTo(-r * 0.09, r * 0.46);
      g.closePath();
      g.fill();
      g.strokeStyle = accentColor;
      g.lineWidth = Math.max(1.3, r * 0.09);
      g.beginPath();
      g.moveTo(0, r * 0.46);
      g.quadraticCurveTo(0, r * 0.68, r * 0.22, r * 0.68);
      g.stroke();

      const drawNote = (nx, ny, dir) => {
        g.fillStyle = lightColor;
        g.strokeStyle = lightColor;
        g.lineWidth = Math.max(1.2, r * 0.08);
        g.beginPath();
        g.ellipse(nx, ny + r * 0.14, r * 0.11, r * 0.08, -0.35, 0, Math.PI * 2);
        g.fill();
        g.beginPath();
        g.moveTo(nx + r * 0.09, ny + r * 0.12);
        g.lineTo(nx + r * 0.09, ny - r * 0.24);
        g.quadraticCurveTo(nx + r * 0.09 + dir * r * 0.20, ny - r * 0.18, nx + r * 0.09 + dir * r * 0.16, ny - r * 0.02);
        g.stroke();
      };
      drawNote(-r * 0.56, r * 0.02, 1);
      drawNote(r * 0.44, -r * 0.08, 1);
      break;
    }
    case 'media':
    default: {
      // Broadcast tower spire & glowing concentric signal waves
      g.beginPath();
      g.moveTo(0, -r * 0.26);
      g.lineTo(-r * 0.34, r * 0.64);
      g.moveTo(0, -r * 0.26);
      g.lineTo(r * 0.34, r * 0.64);
      g.moveTo(-r * 0.22, r * 0.24);
      g.lineTo(r * 0.22, r * 0.24);
      g.stroke();
      g.beginPath();
      g.arc(0, -r * 0.34, r * 0.15, 0, Math.PI * 2);
      g.fill();
      g.strokeStyle = lightColor;
      for (const wr of [r * 0.34, r * 0.58]) {
        g.beginPath();
        g.arc(0, -r * 0.34, wr, -Math.PI * 0.78, -Math.PI * 0.22);
        g.stroke();
      }
      break;
    }
  }
  g.restore();
}

/* ---------- Text Fitting Helper ---------- */

function fitTextFont(g, text, maxW, maxPx, minPx, family, weight = '900') {
  let px = maxPx;
  while (px > minPx) {
    g.font = `${weight} ${px}px ${family}`;
    if (g.measureText(text).width <= maxW) break;
    px -= 1.5;
  }
  g.font = `${weight} ${px}px ${family}`;
  return px;
}

/* ---------- High-Res Unique Signboard Atlases (2H + 2V = 512 Unique Signs) ---------- */

function paintHorizontalTile(g, brand, ox, oy) {
  const W = 256;
  const H = 64;
  const accent = hexStr(brand.accentHex);
  const theme = getSignTheme(brand.category);

  g.save();
  g.beginPath();
  g.rect(ox, oy, W, H);
  g.clip();

  // Dark 2px bleed guard margin (prevents atlas UV neighbor bleeding)
  g.fillStyle = '#080c18';
  g.fillRect(ox, oy, W, H);

  // Rich category-tailored 3-stop luxury gradient backdrop
  const grad = g.createLinearGradient(ox + 2, oy + 2, ox + W - 2, oy + H - 2);
  grad.addColorStop(0, theme.bg0);
  grad.addColorStop(0.52, theme.bg1);
  grad.addColorStop(1, theme.bg2);
  g.fillStyle = grad;
  g.fillRect(ox + 2, oy + 2, W - 4, H - 4);

  // Subtle brand-accent radial back-glow centered behind title
  const radGlow = g.createRadialGradient(ox + 128, oy + 30, 8, ox + 128, oy + 30, 108);
  radGlow.addColorStop(0, rgbaHex(brand.accentHex, 0.24));
  radGlow.addColorStop(1, rgbaHex(brand.accentHex, 0.0));
  g.fillStyle = radGlow;
  g.fillRect(ox + 2, oy + 2, W - 4, H - 4);

  // Subtle architectural stripe texture tailored to sign style
  if (theme.style === 'traditional') {
    g.strokeStyle = rgbaHex(brand.accentHex, 0.14);
    g.lineWidth = 1;
    for (let sx = ox + 52; sx < ox + W - 48; sx += 16) {
      g.beginPath();
      g.moveTo(sx, oy + 6);
      g.lineTo(sx, oy + H - 6);
      g.stroke();
    }
  } else if (theme.style === 'tech') {
    g.strokeStyle = rgbaHex(brand.accentHex, 0.16);
    g.lineWidth = 1;
    g.beginPath();
    g.moveTo(ox + 50, oy + 11); g.lineTo(ox + 206, oy + 11);
    g.moveTo(ox + 50, oy + H - 11); g.lineTo(ox + 206, oy + H - 11);
    g.stroke();
  }

  // Diagonal glossy acrylic glass sheen
  drawGlassSheen(g, ox + 3, oy + 3, W - 6, H - 6, 0.11);

  // Sculpted double-bevel metallic/neon outer border
  // Top & left metallic highlight bevel
  g.strokeStyle = theme.bevelHi;
  g.lineWidth = 2.0;
  g.beginPath();
  g.moveTo(ox + 3, oy + H - 3);
  g.lineTo(ox + 3, oy + 3);
  g.lineTo(ox + W - 3, oy + 3);
  g.stroke();
  // Bottom & right metallic shadow bevel
  g.strokeStyle = theme.bevelLo;
  g.lineWidth = 2.0;
  g.beginPath();
  g.moveTo(ox + W - 3, oy + 3);
  g.lineTo(ox + W - 3, oy + H - 3);
  g.lineTo(ox + 3, oy + H - 3);
  g.stroke();

  // Inner glowing neon pinstripe frame
  g.strokeStyle = accent;
  g.lineWidth = 1.6;
  g.strokeRect(ox + 5.5, oy + 5.5, W - 11, H - 11);

  // Crisp 4-corner accent brackets
  drawCornerBrackets(g, ox + 4, oy + 4, W - 8, H - 8, 8.5, theme.bevelHi, 1.8);

  // Festive marquee micro-bulbs for neon entertainment categories (cinema / karaoke / arcade / vinyl)
  if (theme.style === 'neon') {
    g.fillStyle = theme.bevelHi;
    for (let bx = ox + 56; bx <= ox + 202; bx += 18) {
      g.beginPath();
      g.arc(bx, oy + 5.5, 1.5, 0, Math.PI * 2);
      g.arc(bx, oy + H - 5.5, 1.5, 0, Math.PI * 2);
      g.fill();
    }
  }

  // Left glowing circular vector emblem medallion
  const emX = ox + 28;
  const emY = oy + 32;
  const emGrad = g.createRadialGradient(emX, emY - 3, 2, emX, emY, 19);
  emGrad.addColorStop(0, rgbaHex(brand.accentHex, 0.32));
  emGrad.addColorStop(1, 'rgba(7, 10, 20, 0.86)');
  g.fillStyle = emGrad;
  g.beginPath();
  g.arc(emX, emY, 18.5, 0, Math.PI * 2);
  g.fill();
  g.strokeStyle = accent;
  g.lineWidth = 1.8;
  g.stroke();
  g.strokeStyle = 'rgba(255,255,255,0.35)';
  g.lineWidth = 0.8;
  g.beginPath();
  g.arc(emX, emY, 15.8, 0, Math.PI * 2);
  g.stroke();
  drawCategoryEmblem(g, brand.category, emX, emY, 13.5, accent, '#fff9ec');

  // Right sculpted beveled NF Floor Badge Pill
  const bx = ox + W - 44;
  const by = oy + 10;
  const bw = 34;
  const bh = 44;
  drawRoundedRectPath(g, bx, by, bw, bh, 4);
  g.fillStyle = accent;
  g.fill();
  drawRoundedRectPath(g, bx + 2, by + 2, bw - 4, bh - 4, 2.5);
  g.fillStyle = '#0c1120';
  g.fill();
  g.fillStyle = rgbaHex(brand.accentHex, 0.22);
  g.fillRect(bx + 2, by + 2, bw - 4, 18);

  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.font = '900 15px "Segoe UI", sans-serif';
  drawCrispText(g, `${brand.floors}F`, bx + bw * 0.5, by + 16, theme.bevelHi, 1.0);
  g.fillStyle = accent;
  g.fillRect(bx + 6, by + 25.5, bw - 12, 1.2);
  g.font = '800 8.5px "Segoe UI", sans-serif';
  g.fillStyle = '#f8f2e4';
  g.fillText('TẦNG', bx + bw * 0.5, by + 34.5);

  // Center Brand Name (razor-sharp bold Vietnamese with drop shadow) + Stylized Tagline Pill
  const textCenterX = ox + 130;
  const maxTextW = 148;
  g.textAlign = 'center';
  g.textBaseline = 'middle';

  fitTextFont(g, brand.shortName, maxTextW, 20.5, 11, '"Segoe UI", sans-serif', '900');
  drawCrispText(g, brand.shortName, textCenterX, oy + 23, '#fffdf5', 1.8, 2.2);

  // Category sub-tagline pill strip for crisp contrast in both bright sun and glowing night
  drawRoundedRectPath(g, ox + 54, oy + 37.5, 152, 16, 4);
  g.fillStyle = theme.subBg;
  g.fill();
  g.strokeStyle = rgbaHex(brand.accentHex, 0.45);
  g.lineWidth = 0.9;
  g.stroke();

  const subText = `${brand.jpTag} · ${brand.categoryLabel}`;
  fitTextFont(g, subText, maxTextW - 4, 9.5, 6.8, '"Segoe UI", "Yu Gothic", sans-serif', 'bold');
  drawCrispText(g, subText, textCenterX, oy + 45.8, theme.bevelHi, 0.9);

  g.restore();
}

function paintVerticalTile(g, brand, ox, oy) {
  const W = 64;
  const H = 256;
  const accent = hexStr(brand.accentHex);
  const theme = getSignTheme(brand.category);

  g.save();
  g.beginPath();
  g.rect(ox, oy, W, H);
  g.clip();

  // Dark 2px bleed guard
  g.fillStyle = '#080c18';
  g.fillRect(ox, oy, W, H);

  // Rich category-tailored 3-stop vertical gradient panel
  const grad = g.createLinearGradient(ox + 2, oy + 2, ox + W - 2, oy + H - 2);
  grad.addColorStop(0, theme.bg0);
  grad.addColorStop(0.5, theme.bg1);
  grad.addColorStop(1, theme.bg2);
  g.fillStyle = grad;
  g.fillRect(ox + 2, oy + 2, W - 4, H - 4);

  // Soft vertical accent glow down the center spine
  const radGlow = g.createRadialGradient(ox + 32, oy + 118, 6, ox + 32, oy + 118, 92);
  radGlow.addColorStop(0, rgbaHex(brand.accentHex, 0.24));
  radGlow.addColorStop(1, rgbaHex(brand.accentHex, 0.0));
  g.fillStyle = radGlow;
  g.fillRect(ox + 2, oy + 2, W - 4, H - 4);

  // Glossy glass sheen
  drawGlassSheen(g, ox + 3, oy + 3, W - 6, H - 6, 0.11);

  // Sculpted double-bevel metallic border + inner neon pinstripe + corner brackets
  g.strokeStyle = theme.bevelHi;
  g.lineWidth = 2.0;
  g.beginPath();
  g.moveTo(ox + 3, oy + H - 3);
  g.lineTo(ox + 3, oy + 3);
  g.lineTo(ox + W - 3, oy + 3);
  g.stroke();
  g.strokeStyle = theme.bevelLo;
  g.lineWidth = 2.0;
  g.beginPath();
  g.moveTo(ox + W - 3, oy + 3);
  g.lineTo(ox + W - 3, oy + H - 3);
  g.lineTo(ox + 3, oy + H - 3);
  g.stroke();

  g.strokeStyle = accent;
  g.lineWidth = 1.6;
  g.strokeRect(ox + 5.5, oy + 5.5, W - 11, H - 11);
  drawCornerBrackets(g, ox + 4, oy + 4, W - 8, H - 8, 8.5, theme.bevelHi, 1.8);

  if (theme.style === 'neon') {
    g.fillStyle = theme.bevelHi;
    for (let by = oy + 60; by <= oy + 206; by += 20) {
      g.beginPath();
      g.arc(ox + 5.5, by, 1.4, 0, Math.PI * 2);
      g.arc(ox + W - 5.5, by, 1.4, 0, Math.PI * 2);
      g.fill();
    }
  }

  // Top glowing emblem medallion
  const emX = ox + 32;
  const emY = oy + 31;
  const emGrad = g.createRadialGradient(emX, emY - 3, 2, emX, emY, 19);
  emGrad.addColorStop(0, rgbaHex(brand.accentHex, 0.34));
  emGrad.addColorStop(1, 'rgba(7, 10, 20, 0.86)');
  g.fillStyle = emGrad;
  g.beginPath();
  g.arc(emX, emY, 19, 0, Math.PI * 2);
  g.fill();
  g.strokeStyle = accent;
  g.lineWidth = 1.8;
  g.stroke();
  g.strokeStyle = 'rgba(255,255,255,0.34)';
  g.lineWidth = 0.8;
  g.beginPath();
  g.arc(emX, emY, 16.2, 0, Math.PI * 2);
  g.stroke();
  drawCategoryEmblem(g, brand.category, emX, emY, 13.8, accent, '#fff9ec');

  // Vertical JP characters with subtle dark backing & drop shadow
  const jp = (brand.jpTag || '星光').slice(0, 4);
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  const charCount = Math.max(1, jp.length);
  const charSize = charCount <= 2 ? 24 : (charCount === 3 ? 20 : 17);
  const stepY = charCount <= 2 ? 32 : (charCount === 3 ? 25 : 21);
  const startY = oy + 76;
  g.font = `900 ${charSize}px "Segoe UI", "Yu Gothic", sans-serif`;
  for (let i = 0; i < jp.length; i++) {
    drawCrispText(g, jp[i], ox + 32, startY + i * stepY, '#fffdf5', 1.6, 1.8);
  }

  // Glowing ornament divider bar with center diamond pip
  g.fillStyle = accent;
  g.fillRect(ox + 11, oy + 165, W - 22, 2.0);
  g.fillStyle = theme.bevelHi;
  g.beginPath();
  g.moveTo(ox + 32, oy + 162);
  g.lineTo(ox + 36, oy + 166);
  g.lineTo(ox + 32, oy + 170);
  g.lineTo(ox + 28, oy + 166);
  g.closePath();
  g.fill();

  // Compact bold Vietnamese brand tag (up to 2 lines) on high-contrast pill
  drawRoundedRectPath(g, ox + 8, oy + 173, W - 16, 34, 4);
  g.fillStyle = theme.subBg;
  g.fill();
  g.strokeStyle = rgbaHex(brand.accentHex, 0.36);
  g.lineWidth = 0.8;
  g.stroke();

  const words = brand.shortName.split(' ');
  if (words.length >= 2) {
    fitTextFont(g, words[0], W - 18, 11, 7, '"Segoe UI", sans-serif', '900');
    drawCrispText(g, words[0], ox + 32, oy + 184, '#fff9ee', 1.1, 1.2);
    fitTextFont(g, words.slice(1).join(' '), W - 18, 10, 6.8, '"Segoe UI", sans-serif', 'bold');
    drawCrispText(g, words.slice(1).join(' '), ox + 32, oy + 198, theme.bevelHi, 1.0);
  } else {
    fitTextFont(g, brand.shortName, W - 18, 11.5, 7, '"Segoe UI", sans-serif', '900');
    drawCrispText(g, brand.shortName, ox + 32, oy + 190, '#fff9ee', 1.1, 1.2);
  }

  // Bottom Beveled Floor Badge
  drawRoundedRectPath(g, ox + 9, oy + 213, W - 18, 32, 4);
  g.fillStyle = accent;
  g.fill();
  drawRoundedRectPath(g, ox + 11, oy + 215, W - 22, 28, 2.5);
  g.fillStyle = '#0c1120';
  g.fill();
  g.fillStyle = rgbaHex(brand.accentHex, 0.20);
  g.fillRect(ox + 11, oy + 215, W - 22, 13);
  g.font = '900 16px "Segoe UI", sans-serif';
  drawCrispText(g, `${brand.floors}F`, ox + 32, oy + 229, theme.bevelHi, 1.0);

  g.restore();
}

function makeDummyTexture(T) {
  if (T && typeof T.DataTexture === 'function') {
    const data = new Uint8Array([22, 30, 52, 255]);
    const tex = new T.DataTexture(data, 1, 1);
    if (T.SRGBColorSpace) tex.colorSpace = T.SRGBColorSpace;
    tex.needsUpdate = true;
    return tex;
  }
  return { isTexture: true, dispose() {} };
}

export function createBrandSignAtlases(T, towers, quality = 2) {
  const hCols = 8;
  const hRows = 32;
  const vCols = 32;
  const vRows = 8;
  const perAtlas = 256;

  if (typeof document === 'undefined') {
    const hAtlases = [makeDummyTexture(T), makeDummyTexture(T)];
    const vAtlases = [makeDummyTexture(T), makeDummyTexture(T)];
    return {
      hAtlases,
      vAtlases,
      hCols,
      hRows,
      vCols,
      vRows,
      perAtlas,
      dispose() {
        for (const tex of hAtlases) if (tex && tex.dispose) tex.dispose();
        for (const tex of vAtlases) if (tex && tex.dispose) tex.dispose();
      },
    };
  }

  const size = quality <= 1 ? 1024 : 2048;
  const scale = size / 2048;
  const aniso = quality > 1 ? 8 : 2;

  const makeCanvas = () => {
    const c = document.createElement('canvas');
    c.width = size;
    c.height = size;
    const g = c.getContext('2d');
    g.fillStyle = '#080c18';
    g.fillRect(0, 0, size, size);
    g.scale(scale, scale);
    return { c, g };
  };

  const hPages = [makeCanvas(), makeCanvas()];
  const vPages = [makeCanvas(), makeCanvas()];

  const count = Math.min(Array.isArray(towers) ? towers.length : 0, perAtlas * 2);
  for (let i = 0; i < count; i++) {
    const t = towers[i];
    const brand = t && t.brand;
    if (!brand) continue;
    const pageIdx = Math.floor(i / perAtlas);
    const localIdx = i % perAtlas;

    const hCol = localIdx % hCols;
    const hRow = Math.floor(localIdx / hCols);
    paintHorizontalTile(hPages[pageIdx].g, brand, hCol * 256, hRow * 64);

    const vCol = localIdx % vCols;
    const vRow = Math.floor(localIdx / vCols);
    paintVerticalTile(vPages[pageIdx].g, brand, vCol * 64, vRow * 256);
  }

  const toTex = ({ c }) => {
    const tex = new T.CanvasTexture(c);
    if (T.SRGBColorSpace) tex.colorSpace = T.SRGBColorSpace;
    tex.anisotropy = aniso;
    tex.needsUpdate = true;
    return tex;
  };

  const hAtlases = hPages.map(toTex);
  const vAtlases = vPages.map(toTex);

  return {
    hAtlases,
    vAtlases,
    hCols,
    hRows,
    vCols,
    vRows,
    perAtlas,
    dispose() {
      for (const tex of hAtlases) if (tex && tex.dispose) tex.dispose();
      for (const tex of vAtlases) if (tex && tex.dispose) tex.dispose();
    },
  };
}

/* ---------- NaN-Safe Instanced Sign Material (per-instance vec2 aTile) ---------- */

export function createBrandSignMaterial(T, atlasTex, cols = 8, rows = 32) {
  const safeCols = Math.max(1, Number(cols) || 8);
  const safeRows = Math.max(1, Number(rows) || 32);
  const uGlow = { value: 1.0 };
  const uCols = { value: safeCols };
  const uRows = { value: safeRows };

  const mat = new T.MeshBasicMaterial({
    map: atlasTex,
    color: 0xffffff,
    toneMapped: false,
  });
  mat.userData.uGlow = uGlow;
  mat.userData.cols = safeCols;
  mat.userData.rows = safeRows;
  mat.customProgramCacheKey = () => `brand_sign_atlas_${safeCols}x${safeRows}`;

  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uGlow = uGlow;
    shader.uniforms.uCols = uCols;
    shader.uniforms.uRows = uRows;
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', [
        '#include <common>',
        'attribute vec2 aTile;',
        'varying vec2 vBrandTile;',
        'varying vec2 vBrandUv;',
        'varying vec3 vBrandN;',
      ].join(NL))
      .replace('#include <begin_vertex>', [
        '#include <begin_vertex>',
        'vBrandTile = aTile;',
        'vBrandUv = uv;',
        'vBrandN = normal;',
      ].join(NL));

    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', [
        '#include <common>',
        'uniform float uGlow;',
        'uniform float uCols;',
        'uniform float uRows;',
        'varying vec2 vBrandTile;',
        'varying vec2 vBrandUv;',
        'varying vec3 vBrandN;',
      ].join(NL))
      .replace('#include <map_fragment>', [
        '#ifdef USE_MAP',
        '  vec2 bUv = clamp(vBrandUv, 0.0, 1.0);',
        '  vec2 insetUv = mix(vec2(0.008), vec2(0.992), bUv);',
        '  vec2 atlasUv = vec2(',
        '    (insetUv.x + vBrandTile.x) / max(uCols, 1.0),',
        '    (insetUv.y + (max(uRows, 1.0) - 1.0 - vBrandTile.y)) / max(uRows, 1.0)',
        '  );',
        '  vec4 bTex = texture2D(map, clamp(atlasUv, 0.0, 1.0));',
        '  float bFace = step(0.5, abs(vBrandN.z));',
        '  float bGlow = clamp(uGlow, 0.5, 2.2);',
        '  vec3 bPanel = clamp(bTex.rgb * bGlow, vec3(0.0), vec3(2.2));',
        '  vec3 bFrame = vec3(0.08, 0.11, 0.18);',
        '  diffuseColor.rgb *= mix(bFrame, bPanel, bFace);',
        '#endif',
      ].join(NL));
  };

  return mat;
}

/* ---------- Close-Up HD Entrance Signboard Painter (1024x200) ---------- */

export function paintStorefrontSignCanvas(canvas, brand) {
  if (!canvas || typeof canvas.getContext !== 'function') return canvas;
  const g = canvas.getContext('2d');
  if (!g) return canvas;

  const b = brand || {
    name: 'Aether Boutique',
    shortName: 'AETHER',
    sub: 'Thành Phố Aether',
    jpTag: '星光',
    category: 'cafe',
    categoryLabel: 'CÀ PHÊ ĐẶC SẢN',
    floors: 2,
    accentHex: 0xffbe76,
    wallHex: 0xe8d5c0,
    trimHex: 0x3b2a22,
  };

  const cw = canvas.width || 1024;
  const ch = canvas.height || 200;
  const W = 1024;
  const H = 200;

  g.save();
  g.scale(cw / W, ch / H);

  const accent = hexStr(b.accentHex || 0xffbe76);
  const theme = getSignTheme(b.category);

  // Rich category-tailored 3-stop luxury gradient backdrop
  const grad = g.createLinearGradient(0, 0, W, H);
  grad.addColorStop(0, theme.bg0);
  grad.addColorStop(0.52, theme.bg1);
  grad.addColorStop(1, theme.bg2);
  g.fillStyle = grad;
  g.fillRect(0, 0, W, H);

  // Warm/neon radial halo glow behind main lettering
  const halo = g.createRadialGradient(505, 100, 30, 505, 100, 380);
  halo.addColorStop(0, rgbaHex(b.accentHex || 0xffbe76, 0.22));
  halo.addColorStop(1, rgbaHex(b.accentHex || 0xffbe76, 0.0));
  g.fillStyle = halo;
  g.fillRect(0, 0, W, H);

  // Subtle architectural pinstripe pattern
  g.strokeStyle = 'rgba(255,255,255,0.045)';
  g.lineWidth = 1.2;
  for (let x = 24; x < W; x += 36) {
    g.beginPath();
    g.moveTo(x, 0);
    g.lineTo(x + 28, H);
    g.stroke();
  }

  // Diagonal glossy glass reflection sheen
  drawGlassSheen(g, 8, 8, W - 16, H - 16, 0.11);

  // Sculpted double-bevel metallic outer frame
  g.strokeStyle = theme.bevelHi;
  g.lineWidth = 4;
  g.beginPath();
  g.moveTo(8, H - 8); g.lineTo(8, 8); g.lineTo(W - 8, 8);
  g.stroke();
  g.strokeStyle = theme.bevelLo;
  g.lineWidth = 4;
  g.beginPath();
  g.moveTo(W - 8, 8); g.lineTo(W - 8, H - 8); g.lineTo(8, H - 8);
  g.stroke();

  // Inner glowing neon pinstripe border + corner brackets
  g.strokeStyle = accent;
  g.lineWidth = 3.2;
  g.strokeRect(16, 16, W - 32, H - 32);
  g.strokeStyle = 'rgba(255,255,255,0.26)';
  g.lineWidth = 1.2;
  g.strokeRect(23, 23, W - 46, H - 46);
  drawCornerBrackets(g, 11, 11, W - 22, H - 22, 26, theme.bevelHi, 4.2);

  // Festive marquee bulb dots on neon entertainment signs
  if (theme.style === 'neon') {
    g.fillStyle = theme.bevelHi;
    for (let mx = 195; mx <= W - 215; mx += 44) {
      g.beginPath();
      g.arc(mx, 16, 3.6, 0, Math.PI * 2);
      g.arc(mx, H - 16, 3.6, 0, Math.PI * 2);
      g.fill();
    }
  }

  // Left circular emblem medallion with radial luminescence
  const emGrad = g.createRadialGradient(104, H / 2 - 8, 8, 104, H / 2, 60);
  emGrad.addColorStop(0, rgbaHex(b.accentHex || 0xffbe76, 0.34));
  emGrad.addColorStop(1, 'rgba(8, 12, 24, 0.88)');
  g.fillStyle = emGrad;
  g.beginPath();
  g.arc(104, H / 2, 58, 0, Math.PI * 2);
  g.fill();
  g.strokeStyle = accent;
  g.lineWidth = 3.8;
  g.stroke();
  g.strokeStyle = theme.bevelHi;
  g.lineWidth = 1.4;
  g.beginPath();
  g.arc(104, H / 2, 50, 0, Math.PI * 2);
  g.stroke();
  drawCategoryEmblem(g, b.category, 104, H / 2, 40, accent, '#fff9ec');

  // Right prominent beveled floor badge shield
  const badgeX = W - 182;
  const badgeY = 30;
  const badgeW = 148;
  const badgeH = 140;
  drawRoundedRectPath(g, badgeX, badgeY, badgeW, badgeH, 10);
  g.fillStyle = accent;
  g.fill();
  drawRoundedRectPath(g, badgeX + 6, badgeY + 6, badgeW - 12, badgeH - 12, 6);
  g.fillStyle = '#0d1222';
  g.fill();
  g.fillStyle = rgbaHex(b.accentHex || 0xffbe76, 0.18);
  g.fillRect(badgeX + 6, badgeY + 6, badgeW - 12, 56);
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  const floors = Math.max(1, b.floors || 1);
  g.font = '900 58px "Segoe UI", sans-serif';
  drawCrispText(g, `${floors}F`, badgeX + badgeW / 2, badgeY + 56, theme.bevelHi, 2.5);
  g.fillStyle = accent;
  g.fillRect(badgeX + 24, badgeY + 88, badgeW - 48, 2.5);
  g.fillStyle = '#fff5df';
  g.font = '800 20px "Segoe UI", sans-serif';
  g.fillText(`${floors} TẦNG`, badgeX + badgeW / 2, badgeY + 112);

  // Center typography block
  const centerX = 505;
  const maxTextW = 626;
  g.textAlign = 'center';
  g.textBaseline = 'middle';

  // Category & JP Tag header pill
  const topLine = `${b.categoryLabel || 'CỬA HÀNG'}  ·  ${b.jpTag || '星光'}`;
  drawRoundedRectPath(g, centerX - 245, 29, 490, 32, 8);
  g.fillStyle = theme.subBg;
  g.fill();
  g.strokeStyle = rgbaHex(b.accentHex || 0xffbe76, 0.45);
  g.lineWidth = 1.4;
  g.stroke();
  fitTextFont(g, topLine, maxTextW - 40, 22, 15, '"Segoe UI", "Yu Gothic", sans-serif', 'bold');
  drawCrispText(g, topLine, centerX, 45.5, theme.bevelHi, 1.4);

  // Main unique brand name with crisp drop shadow & outline
  fitTextFont(g, b.name || b.shortName, maxTextW, 56, 28, 'Georgia, "Segoe UI", serif', 'bold');
  drawCrispText(g, b.name || b.shortName, centerX, 105, '#fffdf6', 3.4, 4.2);

  // Subtitle
  fitTextFont(g, b.sub || '', maxTextW, 21, 14, '"Segoe UI", sans-serif', '600');
  drawCrispText(g, b.sub || '', centerX, 158, 'rgba(255, 246, 228, 0.92)', 1.8);

  g.restore();
  return canvas;
}

/* ---------- Crisp Lobby Floor Directory Board Painter (512x640) ---------- */

export function paintFloorDirectoryCanvas(canvas, brand) {
  if (!canvas || typeof canvas.getContext !== 'function') return canvas;
  const g = canvas.getContext('2d');
  if (!g) return canvas;

  const b = brand || {
    id: 'brand_000',
    name: 'Aether Tower',
    category: 'cafe',
    categoryLabel: 'CÀ PHÊ ĐẶC SẢN',
    jpTag: '星光',
    floors: 2,
    accentHex: 0xffbe76,
    wallHex: 0x222c42,
    trimHex: 0x161d30,
    floorDirectory: [
      { floor: 1, label: 'Sảnh Chính' },
      { floor: 2, label: 'Tầng Lửng' },
    ],
  };

  const cw = canvas.width || 512;
  const ch = canvas.height || 640;
  const W = 512;
  const H = 640;

  g.save();
  g.scale(cw / W, ch / H);

  const accent = hexStr(b.accentHex || 0xffbe76);
  const theme = getSignTheme(b.category);
  const floors = Math.max(1, b.floors || 1);

  // Sleek dark category-tinted architectural directory backing
  const bg = g.createLinearGradient(0, 0, W, H);
  bg.addColorStop(0, theme.bg0);
  bg.addColorStop(0.55, '#121b30');
  bg.addColorStop(1, theme.bg2);
  g.fillStyle = bg;
  g.fillRect(0, 0, W, H);

  drawGlassSheen(g, 12, 12, W - 24, H - 24, 0.07);

  // Outer brass/neon double-bevel border + corner brackets
  g.strokeStyle = accent;
  g.lineWidth = 4;
  g.strokeRect(12, 12, W - 24, H - 24);
  g.strokeStyle = 'rgba(255,255,255,0.20)';
  g.lineWidth = 1.2;
  g.strokeRect(20, 20, W - 40, H - 40);
  drawCornerBrackets(g, 9, 9, W - 18, H - 18, 22, theme.bevelHi, 3.2);

  // Header emblem + title
  drawCategoryEmblem(g, b.category, 68, 72, 28, accent, '#fff8e8');

  g.textAlign = 'left';
  g.textBaseline = 'middle';
  fitTextFont(g, `${b.categoryLabel || ''} · ${b.jpTag || ''}`, 365, 16, 11, '"Segoe UI", "Yu Gothic", sans-serif', 'bold');
  drawCrispText(g, `${b.categoryLabel || ''} · ${b.jpTag || ''}`, 112, 52, theme.bevelHi, 1.2);

  fitTextFont(g, b.name || '', 365, 28, 17, 'Georgia, "Segoe UI", serif', 'bold');
  drawCrispText(g, b.name || '', 112, 84, '#fffdf6', 2.0);

  // Total floor count banner
  drawRoundedRectPath(g, 28, 122, W - 56, 56, 6);
  g.fillStyle = rgbaHex(b.accentHex || 0xffbe76, 0.18);
  g.fill();
  g.strokeStyle = accent;
  g.lineWidth = 1.6;
  g.stroke();

  g.textAlign = 'center';
  g.font = '900 22px "Segoe UI", sans-serif';
  drawCrispText(g, `TỔNG SỐ TẦNG: ${floors} TẦNG`, W / 2, 142, theme.bevelHi, 1.5);
  g.fillStyle = '#edf3fc';
  g.font = '600 13px "Segoe UI", sans-serif';
  const modeHint = floors === 1
    ? 'KHÔNG GIAN 1 TẦNG MẶT PHỐ'
    : (floors === 2 ? 'THANG BỘ & THANG MÁY 1F ↔ 2F' : `THANG MÁY TỐC HÀNH: 1F · 2F · TẦNG ${floors}`);
  g.fillText(modeHint, W / 2, 164);

  // Floor directory entries
  const directory = Array.isArray(b.floorDirectory) && b.floorDirectory.length > 0
    ? b.floorDirectory
    : buildFloorDirectory(b.category, floors);
  const entries = [];
  for (const item of directory) {
    const prev = entries[entries.length - 1];
    if (prev && prev.label === item.label && prev.last + 1 === item.floor) prev.last = item.floor;
    else entries.push({ ...item, last: item.floor });
  }

  const listTop = 204;
  const listBottom = 576;
  const rowH = Math.min(62, Math.floor((listBottom - listTop) / Math.max(1, entries.length)));

  for (let i = 0; i < entries.length; i++) {
    const entry = entries[i];
    const y = listTop + i * rowH;
    const isTop = entry.floor === floors;

    if (isTop || entry.floor === 1) {
      g.fillStyle = 'rgba(255,255,255,0.06)';
      g.fillRect(28, y, W - 56, rowH - 8);
    }

    drawRoundedRectPath(g, 36, y + 6, 64, rowH - 20, 4);
    g.fillStyle = isTop ? accent : 'rgba(255,255,255,0.12)';
    g.fill();
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillStyle = isTop ? '#0e1424' : theme.bevelHi;
    g.font = '900 18px "Segoe UI", sans-serif';
    const range = entry.last === entry.floor ? `${entry.floor}F` : `${entry.floor}–${entry.last}`;
    g.fillText(range, 68, y + (rowH - 8) / 2, 59);

    g.textAlign = 'left';
    g.fillStyle = isTop ? '#fff8e2' : '#e4ecf8';
    fitTextFont(g, entry.label, W - 148, 18, 13, '"Segoe UI", sans-serif', isTop ? 'bold' : '600');
    g.fillText(entry.label, 116, y + (rowH - 8) / 2);

    if (i < entries.length - 1) {
      g.strokeStyle = 'rgba(255,255,255,0.10)';
      g.lineWidth = 1;
      g.beginPath();
      g.moveTo(36, y + rowH - 4);
      g.lineTo(W - 36, y + rowH - 4);
      g.stroke();
    }
  }

  // Footer
  g.textAlign = 'center';
  g.fillStyle = 'rgba(225, 234, 248, 0.62)';
  g.font = 'bold 12px "Segoe UI", sans-serif';
  g.fillText(`THÀNH PHỐ AETHER  ·  ${String(b.id || 'AETHER').toUpperCase()}`, W / 2, H - 38);

  g.restore();
  return canvas;
}
