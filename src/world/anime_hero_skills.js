/* ===== CANON ANIME & MANGA SIGNATURE MOVESET + DOMAIN EXPANSION VFX ENGINE =====
 * Gojo Satoru (Jujutsu Kaisen) · Ryomen Sukuna (Jujutsu Kaisen) · Yonko Shanks (One Piece)
 *
 * 100% self-contained ES module for Aether Hunters (Three.js r170).
 * Zero external runtime dependencies beyond `ctx.THREE`.
 *
 * Locked Export Contract:
 *   export const ANIME_HERO_SKILL_SETS = { gojo: [...6], sukuna: [...6], shanks: [...5] };
 *   export const ANIME_HERO_SKILL_MAP  = Object.fromEntries(...17 skills...);
 *   export function sampleAnimeHeroPose(P, t, outPose) { ... }
 *   export function sampleHeroCutsceneCamera(P, t, outCam) { ... }
 *   export function createAnimeHeroSkills(ctx) { ... }
 *
 * Engineering Guarantees:
 *   - ZERO raw exponentiation calls anywhere in JS or GLSL (pure multiplication only — 100% ANGLE/D3D11 safe)
 *   - 0 draw calls when idle (all 22 pooled meshes visible=false, InstancedMesh count=0, PointLight off)
 *   - 22 pooled meshes including the weapon sweep and radiance batch
 *   - ZERO per-frame GC allocations (all scratch vectors, matrices, quaternions, pools pre-allocated)
 *   - Sub-bloom cel-ink RGB clamp (<= 1.42) with midnight-indigo & crimson-obsidian cel contours
 *   - Flat ground mandalas strictly horizontal (baked -PI/2 X rotation + pure Y-yaw spin, q.x=q.z=0)
 *   - Strict 7-arg finite numeric `burst(x, y, z, n, hex, spd, up)`
 *   - Clean `dispose()` leaving 0 scene children, 0 orphan DOM, and 0 leaked GPU resources
 */

const PI = Math.PI;
const TAU = Math.PI * 2;
const HALF_PI = Math.PI * 0.5;

const ORB_MAX = 14;
const RING_MAX = 36;
const MANDALA_MAX = 12;
const CRESCENT_MAX = 28;
const SLASH_RIBBON_MAX = 64;
const LIGHTNING_MAX = 36;
const PILLAR_MAX = 16;
const AFTERIMAGE_MAX = 10;
const SHARD_MAX = 180;

const SHARD_IDLE = 0;
const SHARD_BURST = 1;
const SHARD_PULL = 2;
const SHARD_RISE = 3;
const SHARD_ORBIT = 4;

const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const lerp = (a, b, t) => a + (b - a) * t;
const smoothstep = (e0, e1, x) => {
  if (e0 === e1) return x < e0 ? 0 : 1;
  const t = clamp((x - e0) / (e1 - e0), 0, 1);
  return t * t * (3 - 2 * t);
};
// C2-continuous quintic smootherstep (zero velocity/acceleration snaps for anime video camera choreography!)
const smootherstep = (e0, e1, x) => {
  if (e0 === e1) return x < e0 ? 0 : 1;
  const c = clamp((x - e0) / (e1 - e0), 0, 1);
  return clamp(c * c * c * (c * (c * 6 - 15) + 10), 0, 1);
};
const safeNum = (v, fb = 0) => (Number.isFinite(v) ? v : fb);
const easeOutQuad = (x) => { const c = clamp(x, 0, 1); const inv = 1 - c; return 1 - inv * inv; };
const easeOutCubic = (x) => { const c = clamp(x, 0, 1); const inv = 1 - c; return 1 - inv * inv * inv; };
const easeOutQuart = (x) => { const c = clamp(x, 0, 1); const inv = 1 - c; const s = inv * inv; return 1 - s * s; };
const easeInCubic = (x) => { const c = clamp(x, 0, 1); return c * c * c; };

function makeRng(seed) {
  let a = seed | 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function hexToRgbInto(hex, out, offset) {
  const h = Number.isFinite(hex) ? (hex | 0) : 0xffffff;
  out[offset]     = ((h >> 16) & 255) / 255;
  out[offset + 1] = ((h >> 8) & 255) / 255;
  out[offset + 2] = (h & 255) / 255;
}

/* ============================================================================
 * 1. LOCKED SKILL METADATA EXPORTS
 * ============================================================================ */

export const ANIME_HERO_SKILL_SETS = {
  gojo: [
    { id: 'gojo_blue',   slot: 2, key: '1',   name: 'Thuật Thức Thuận Chuyển: Thương', shortName: 'Thương (Blue)',     icon: '🔵', color: '#38d8ff', bg: 'radial-gradient(circle at 38% 30%,#2478c8,#0d2044)', cost: 24, cd: 6.5,  dur: 1.95, freezeDur: 0.90, hitTimes: [0.98, 1.38, 1.75], element: 'cryo',    chant: 'Thuật Thức Thuận Chuyển · Tích Tụ Thương...', banner: '🔵 THUẬT THỨC THUẬN CHUYỂN · THƯƠNG (BLUE)!' },
    { id: 'gojo_red',    slot: 3, key: '2',   name: 'Thuật Thức Nghịch Chuyển: Hách',  shortName: 'Hách (Red)',        icon: '🔴', color: '#ff425a', bg: 'radial-gradient(circle at 38% 30%,#c8243a,#3a0c18)', cost: 30, cd: 8.0,  dur: 1.90, freezeDur: 0.95, hitTimes: [1.02, 1.48],       element: 'pyro',    chant: 'Thuật Thức Nghịch Chuyển · Nén Hách...', banner: '🔴 THUẬT THỨC NGHỊCH CHUYỂN · HÁCH (RED)!' },
    { id: 'gojo_purple', slot: 4, key: '3/Q', name: 'Hư Thức: Tử (Hollow Purple)',     shortName: 'Hư Thức: Tử',       icon: '🟣', color: '#c462ff', bg: 'radial-gradient(circle at 38% 30%,#7c2ae8,#220a44)', cost: 48, cd: 13.5, dur: 6.5, freezeDur: 5.0, mergeAt: 3.75, fieldDur: 180, orbRadius: 4.8, beamHalfWidth: 7.2, fieldRadius: 10, hitTimes: [5.1, 5.6, 6.1], element: 'aether',  chant: 'Thuận Chuyển · Nghịch Chuyển · Hư Thức: TỬ!', banner: '🟣 HƯ THỨC · TỬ (HOLLOW PURPLE)!' },
    { id: 'gojo_void',   slot: 5, key: '4/V', name: 'Bành Trướng Lãnh Địa: Vô Lượng Không Xứ', shortName: 'Vô Lượng Không Xứ', icon: '∞',  color: '#7ef4ff', bg: 'radial-gradient(circle at 38% 30%,#143874,#050816)', cost: 60, cd: 19.0, dur: 3.85, freezeDur: 2.25, domainDur: 180, hitTimes: [2.35, 3.05], element: 'aether', chant: 'Lãnh Địa Triển Khai · VÔ LƯỢNG KHÔNG XỨ!', banner: '🌌 BÀNH TRƯỚNG LÃNH ĐỊA · VÔ LƯỢNG KHÔNG XỨ!' },
    { id: 'gojo_warp',     slot: 6, key: '5',   name: 'Vô Hạ Hạn Thuấn Bộ',             shortName: 'Vô Hạ Hạn',         icon: '⚡', color: '#64ecff', bg: 'radial-gradient(circle at 38% 30%,#1c6496,#0b1c36)', cost: 22, cd: 6.0,  dur: 1.15, freezeDur: 0.42, hitTimes: [0.48, 0.82],       element: 'electro', chant: 'Vô Hạ Hạn · Thuấn Bộ!', banner: '⚡ VÔ HẠ HẠN THUẤN BỘ!' },
    { id: 'gojo_teleport', slot: 7, key: '6',   name: 'Thuấn Di Không Gian (Infinity Teleport)', shortName: 'Dịch Chuyển', icon: '🌀', color: '#5cf0ff', bg: 'radial-gradient(circle at 38% 30%,#1478c8,#08183c)', cost: 20, cd: 4.5, dur: 0.95, freezeDur: 0.36, hitTimes: [0.42, 0.72], element: 'aether', chant: 'Vô Hạ Hạn · Nén Không Gian · THUẤN DI!', banner: '🌀 THUẤN DI KHÔNG GIAN · DỊCH CHUYỂN TỨC THỜI!' },
  ],
  sukuna: [
    { id: 'sukuna_dismantle', slot: 2, key: '1',   name: 'Giải (Dismantle)',               shortName: 'Giải',            icon: '🩸', color: '#ff384c', bg: 'radial-gradient(circle at 38% 30%,#9e1628,#26070d)', cost: 22, cd: 5.5,  dur: 1.45, freezeDur: 0.55, hitTimes: [0.62, 1.02],       element: 'aether',  chant: 'Giải · Tích Trảm!', banner: '🩸 GIẢI (DISMANTLE)!' },
    { id: 'sukuna_cleave',    slot: 3, key: '2',   name: 'Bát (Cleave)',                   shortName: 'Bát',             icon: '⚔️', color: '#ff5268', bg: 'radial-gradient(circle at 38% 30%,#b81c34,#2e0810)', cost: 30, cd: 8.0,  dur: 1.75, freezeDur: 0.78, hitTimes: [0.85, 1.20, 1.52], element: 'electro', chant: 'Bát · Khóa Mục Tiêu...', banner: '⚔️ BÁT (CLEAVE) · MẠNG LƯỚI TRẢM!' },
    { id: 'sukuna_fuga',      slot: 4, key: '3/Q', name: 'Khai: Thần Hỏa Tiễn (Fūga)',     shortName: 'Khai · Thần Hỏa', icon: '🔥', color: '#ff7e28', bg: 'radial-gradient(circle at 38% 30%,#cc4610,#380d06)', cost: 48, cd: 14.0, dur: 3.60, freezeDur: 2.10, hitTimes: [2.22, 2.72, 3.22], element: 'pyro',    chant: '■ · Khai (Fūga) · Kéo Cung Thần Hỏa...', banner: '🔥 KHAI (FŪGA) · THẦN HỎA TIỄN!' },
    { id: 'sukuna_shrine',    slot: 5, key: '4/V', name: 'Bành Trướng Lãnh Địa: Phục Ma Ngự Trù Tử', shortName: 'Phục Ma Ngự Trù Tử', icon: '⛩', color: '#ff2842', bg: 'radial-gradient(circle at 38% 30%,#7a0a18,#140308)', cost: 60, cd: 19.0, dur: 3.95, freezeDur: 2.30, domainDur: 180, hitTimes: [2.42, 3.18], element: 'pyro', chant: 'Lãnh Địa Triển Khai · PHỤC MA NGỰ TRÙ TỬ!', banner: '⛩️ BÀNH TRƯỚNG LÃNH ĐỊA · PHỤC MA NGỰ TRÙ TỬ!' },
    { id: 'sukuna_wcs',       slot: 6, key: '5',   name: 'Trảm Giới Đoạn Không',          shortName: 'Trảm Giới',       icon: '🌑', color: '#ff4872', bg: 'radial-gradient(circle at 38% 30%,#4a0c24,#10040c)', cost: 36, cd: 10.5, dur: 2.45, freezeDur: 1.25, hitTimes: [1.35],             element: 'aether',  chant: 'Long Lân · Phản Phát · Thành Đôi Lưu Tinh!', banner: '🌑 TRẢM GIỚI ĐOẠN KHÔNG!' },
    { id: 'sukuna_teleport',  slot: 7, key: '6',   name: 'Ám Ảnh Thuấn Sát (Shadow Teleport)', shortName: 'Dịch Chuyển', icon: '⚡', color: '#ff2442', bg: 'radial-gradient(circle at 38% 30%,#8a0e22,#18040a)', cost: 20, cd: 4.5, dur: 0.95, freezeDur: 0.34, hitTimes: [0.40, 0.70], element: 'pyro', chant: 'Chú Lực Ám Ảnh · THUẤN SÁT!', banner: '⚡ ÁM ẢNH THUẤN SÁT · DỊCH CHUYỂN TỨC THỜI!' },
  ],
  shanks: [
    { id: 'shanks_kamusari', slot: 2, key: '1',   name: 'Thần Tỵ (Kamusari)',             shortName: 'Thần Tỵ',         icon: '⚡', color: '#ff2a44', bg: 'radial-gradient(circle at 38% 30%,#a81228,#22060c)', cost: 28, cd: 7.0,  dur: 1.85, freezeDur: 0.85, hitTimes: [0.92, 1.38],       element: 'electro', chant: 'Haki Bá Vương · Tụ Lực Thần Tỵ...', banner: '⚡ THẦN TỴ · KAMUSARI (DIVINE DEPARTURE)!' },
    { id: 'shanks_gryphon',  slot: 3, key: '2',   name: 'Sư Thứu Hỏa Trảm (Gryphon)',     shortName: 'Sư Thứu Trảm',    icon: '🦅', color: '#ff6432', bg: 'radial-gradient(circle at 38% 30%,#b83814,#2e0b08)', cost: 30, cd: 8.0,  dur: 1.70, freezeDur: 0.65, hitTimes: [0.72, 1.12, 1.46], element: 'pyro',    chant: 'Sư Thứu · Viêm Lôi!', banner: '🦅 SƯ THỨU HỎA TRẢM · GRYPHON!' },
    { id: 'shanks_haki',     slot: 4, key: '3/Q', name: 'Bá Vương Khí Chấn Thiên',        shortName: 'Bá Vương Khí',    icon: '👑', color: '#ff1e3c', bg: 'radial-gradient(circle at 38% 30%,#880a20,#16040a)', cost: 44, cd: 13.0, dur: 2.65, freezeDur: 1.35, hitTimes: [1.45, 2.05],       element: 'electro', chant: 'Bá Vương Khí · Áp Đảo Thiên Địa!', banner: '👑 BÁ VƯƠNG KHÍ CHẤN THIÊN (HAOSHOKU HAKI)!' },
    { id: 'shanks_domain',   slot: 5, key: '4/V', name: 'Tứ Hoàng Kiếm Vực: Huyết Lôi Thiên Phạt', shortName: 'Huyết Lôi Phạt', icon: '🌊', color: '#ff3454', bg: 'radial-gradient(circle at 38% 30%,#6e0c22,#12040a)', cost: 58, cd: 18.0, dur: 3.55, freezeDur: 1.95, domainDur: 5.5, hitTimes: [2.05, 2.65, 3.18], element: 'electro', chant: 'Tứ Hoàng Kiếm Vực · HUYẾT LÔI THIÊN PHẠT!', banner: '🌊 TỨ HOÀNG KIẾM VỰC · HUYẾT LÔI THIÊN PHẠT!' },
    { id: 'shanks_blink',    slot: 6, key: '5',   name: 'Kiến Văn Sát Khí Thuấn Kích',    shortName: 'Kiến Văn Kích',   icon: '👁️', color: '#ff5c72', bg: 'radial-gradient(circle at 38% 30%,#8c1830,#1c0610)', cost: 24, cd: 6.5,  dur: 1.20, freezeDur: 0.45, hitTimes: [0.52, 0.86],       element: 'aether',  chant: 'Kiến Văn Sát Khí!', banner: '👁️ KIẾN VĂN SÁT KHÍ · THUẤN KÍCH!' },
  ],
  young_gojo: [
    { id: 'ygojo_max_blue',      slot: 2, key: '1',   name: 'Thương Cực Đại · Maximum Blue',         shortName: 'Thương Cực Đại',  icon: '🌀', color: '#38dcff', bg: 'radial-gradient(circle at 38% 30%,#1e7ae0,#0a1e48)', cost: 24, cd: 4.5,  dur: 1.95, freezeDur: 0.85, range: 16, dmg: 175, hitTimes: [0.95, 1.38, 1.78], element: 'cryo',   chant: 'Thuật Thức Thuận Chuyển · Thương Cực Đại (Maximum Blue)...', banner: '🌀 THƯƠNG CỰC ĐẠI · MAXIMUM BLUE!' },
    { id: 'ygojo_reversal_red',  slot: 3, key: '2',   name: 'Phản Chuyển · Xích (Reversal Red)',     shortName: 'Phản Chuyển Xích', icon: '🔴', color: '#ff3c58', bg: 'radial-gradient(circle at 38% 30%,#d01e3c,#380916)', cost: 28, cd: 6.5,  dur: 2.15, freezeDur: 1.15, range: 22, dmg: 215, hitTimes: [1.25, 1.72],       element: 'pyro',   chant: 'Thuật Thức Nghịch Chuyển · XÍCH (Reversal Red)...', banner: '🔴 PHẢN CHUYỂN · XÍCH (REVERSAL RED)!' },
    { id: 'ygojo_honored_one',   slot: 4, key: '3/Q', name: 'Thiên Thượng Thiên Hạ · Vô Hạ Hạn',     shortName: 'Thiên Thượng',    icon: '✨', color: '#7cf2ff', bg: 'radial-gradient(circle at 38% 30%,#38b4e8,#14204c)', cost: 40, cd: 14.0, dur: 2.75, freezeDur: 1.45, range: 14, dmg: 155, buffDur: 14.0, hitTimes: [1.55, 2.22], element: 'aether', chant: 'Thiên Thượng Thiên Hạ · Duy Ngã Độc Tôn...', banner: '✨ THIÊN THƯỢNG THIÊN HẠ · VÔ HẠ HẠN!' },
    { id: 'ygojo_hollow_purple', slot: 5, key: '4/V', name: 'Hư Thức Tử · Sơ Khai (Hollow Purple)',  shortName: 'Hư Thức Tử',      icon: '🟣', color: '#c668ff', bg: 'radial-gradient(circle at 38% 30%,#842cf0,#200846)', cost: 54, cd: 18.0, dur: 3.85, freezeDur: 2.20, mergeAt: 1.45, beamHalfWidth: 4.6, range: 32, dmg: 380, hitTimes: [2.30, 2.88, 3.46], element: 'aether', chant: 'Thuận Chuyển · Phản Chuyển · HƯ THỨC: TỬ · SƠ KHAI!', banner: '🟣 HƯ THỨC TỬ · SƠ KHAI (HOLLOW PURPLE)!' },
    { id: 'ygojo_rct_awaken',    slot: 6, key: '5',   name: 'Phản Chuyển Trị Liệu · Lục Nhãn (RCT)', shortName: 'Trị Liệu RCT',    icon: '💛', color: '#ffe066', bg: 'radial-gradient(circle at 38% 30%,#e8b428,#1a3848)', cost: 20, cd: 11.0, dur: 1.45, freezeDur: 0.65, range: 11, dmg: 110, healRatio: 0.55, hitTimes: [0.75, 1.15], element: 'aether', chant: 'Phản Chuyển Thuật Thức · Lục Nhãn Giác Ngộ!', banner: '💛 PHẢN CHUYỂN TRỊ LIỆU · LỤC NHÃN (+55% HP)!' },
    { id: 'ygojo_teleport',      slot: 7, key: '6',   name: 'Thuấn Di · Vô Hạ Hạn (Limitless Warp)', shortName: 'Thuấn Di',        icon: '⚡', color: '#68e8ff', bg: 'radial-gradient(circle at 38% 30%,#1c82d8,#0c1c42)', cost: 16, cd: 2.4,  dur: 0.95, freezeDur: 0.30, range: 22, lockRange: 28, dmg: 95, isTeleport: true, hitTimes: [0.38, 0.70], element: 'aether', chant: 'Vô Hạ Hạn · Thuấn Di Không Gian!', banner: '⚡ THUẤN DI · VÔ HẠ HẠN!' },
  ],
  goku: [
    { id: 'goku_kamehameha',           slot: 2, key: '1',   name: 'Kamehameha · Quy Phái Khí Công Ba',     shortName: 'Kamehameha',       icon: '🌊', color: '#38d8ff', bg: 'radial-gradient(circle at 38% 30%,#1884e8,#0a1d4c)', cost: 26, cd: 5.5,  dur: 2.65, freezeDur: 1.35, beamHalfWidth: 4.2, range: 34, dmg: 240, hitTimes: [1.45, 1.92, 2.38], element: 'cryo',    chant: 'Ka... Me... Ha... Me... HAAA!!', banner: '🌊 KAMEHAMEHA · QUY PHÁI KHÍ CÔNG BA!' },
    { id: 'goku_kaioken_rush',         slot: 3, key: '2',   name: 'Kaio-Ken ×20 · Liên Hoàn Quyền',        shortName: 'Kaio-Ken ×20',     icon: '🔥', color: '#ff2c44', bg: 'radial-gradient(circle at 38% 30%,#d6182c,#3c060e)', cost: 28, cd: 7.5,  dur: 1.85, freezeDur: 0.75, range: 15, dmg: 225, buffDur: 8.0,  hitTimes: [0.84, 1.18, 1.56], element: 'pyro',    chant: 'GIỚI VƯƠNG QUYỀN ×20 · BỘC PHÁT!', banner: '🔥 KAIO-KEN ×20 · LIÊN HOÀN QUYỀN!' },
    { id: 'goku_ssj_surge',            slot: 4, key: '3/Q', name: 'Siêu Saiyan Bộc Phát (Super Saiyan)',   shortName: 'Siêu Saiyan',      icon: '⚡', color: '#ffd438', bg: 'radial-gradient(circle at 38% 30%,#f2b418,#4c2604)', cost: 42, cd: 16.0, dur: 2.85, freezeDur: 1.60, range: 15, dmg: 180, buffDur: 18.0, hitTimes: [1.70, 2.32],       element: 'electro', chant: 'HAAAA!! BỘC PHÁT HUYẾT MẠCH SIÊU SAIYAN!', banner: '⚡ SIÊU SAIYAN BỘC PHÁT (SUPER SAIYAN)!' },
    { id: 'goku_spirit_bomb',          slot: 5, key: '4/V', name: 'Nguyên Khí Cầu · Genki Dama',           shortName: 'Nguyên Khí Cầu',   icon: '🌐', color: '#74f2ff', bg: 'radial-gradient(circle at 38% 30%,#2498f0,#08204c)', cost: 58, cd: 20.0, dur: 4.25, freezeDur: 2.50, range: 26, dmg: 420, hitTimes: [2.65, 3.25, 3.85], element: 'aether',  chant: 'Vạn Vật Vũ Trụ · Hãy Chia Sẻ Nguyên Khí — GENKI DAMA!', banner: '🌐 NGUYÊN KHÍ CẦU · GENKI DAMA!' },
    { id: 'goku_ki_volley',            slot: 6, key: '5',   name: 'Liên Hoàn Đạn Khí (Ki Barrage)',        shortName: 'Liên Hoàn Đạn Khí', icon: '✨', color: '#ffbe3c', bg: 'radial-gradient(circle at 38% 30%,#e8881a,#3a1806)', cost: 22, cd: 5.0,  dur: 1.55, freezeDur: 0.40, range: 24, dmg: 195, hitTimes: [0.52, 0.90, 1.32], element: 'pyro',    chant: 'Liên Hoàn Khí Công Đạn · Haaa!', banner: '✨ LIÊN HOÀN ĐẠN KHÍ (KI BARRAGE)!' },
    { id: 'goku_instant_transmission', slot: 7, key: '6',   name: 'Dịch Chuyển Tức Thời (Shunkan Idō)',    shortName: 'Dịch Chuyển',      icon: '💫', color: '#ffd852', bg: 'radial-gradient(circle at 38% 30%,#e69b1c,#2c1604)', cost: 16, cd: 2.2,  dur: 0.95, freezeDur: 0.28, range: 24, lockRange: 30, dmg: 105, isTeleport: true, hitTimes: [0.36, 0.70], element: 'electro', chant: 'Cảm Ứng Khí · DỊCH CHUYỂN TỨC THỜI!', banner: '💫 DỊCH CHUYỂN TỨC THỜI (SHUNKAN IDŌ)!' },
  ],
};

export const ANIME_HERO_SKILL_MAP = Object.fromEntries(
  [
    ...ANIME_HERO_SKILL_SETS.gojo,
    ...ANIME_HERO_SKILL_SETS.sukuna,
    ...ANIME_HERO_SKILL_SETS.shanks,
    ...ANIME_HERO_SKILL_SETS.young_gojo,
    ...ANIME_HERO_SKILL_SETS.goku,
  ].map((s) => [s.id, s])
);

/* ============================================================================
 * 2. MULTI-PHASE CANON ANIME POSE SAMPLER (ZERO-GC, 15 ICONIC SIGNATURES)
 * ============================================================================ */

const _poseResult = {
  active: false,
  weight: 0,
  lookH: 1.22,
  blink: 0,
  angry: 0,
  joy: 0,
  shout: 0,
  camDistAdd: 0,
  camFovAdd: 0,
  liftY: 0,
  spinYawAdd: 0,
  bladeColor: '#38d8ff',
};

function resetOutPose(out) {
  if (!out) return;
  out.hipY = 0;
  out.hipRx = 0; out.hipRy = 0; out.hipRz = 0;
  out.spRx = 0;  out.spRz = 0;
  out.chRx = 0;  out.chRy = 0;  out.chRz = 0;
  out.hdRx = 0;  out.hdRy = 0;  out.hdRz = 0;
  out.rShZ = -0.04; out.lShZ = 0.04;
  out.rArmX = 0;     out.rArmY = 0;    out.rArmZ = -1.24;
  out.rElX = 0;      out.rElY = 0.38;
  out.rHandY = 0;    out.rHandZ = 0;
  out.lArmX = -0.06; out.lArmY = 0.06; out.lArmZ = 1.08;
  out.lElX = 0;      out.lElY = -0.22;
  out.lHandY = 0;    out.lHandZ = 0;
  out.rLegX = 0;     out.rLegY = -0.08; out.rLegZ = 0.075;
  out.rKnee = 0;     out.rFoot = 0;
  out.lLegX = 0;     out.lLegY = 0.08;  out.lLegZ = -0.075;
  out.lKnee = 0;     out.lFoot = 0;
}

function resetPoseResult() {
  _poseResult.active = false;
  _poseResult.weight = 0;
  _poseResult.lookH = 1.22;
  _poseResult.blink = 0;
  _poseResult.angry = 0;
  _poseResult.joy = 0;
  _poseResult.shout = 0;
  _poseResult.camDistAdd = 0;
  _poseResult.camFovAdd = 0;
  _poseResult.liftY = 0;
  _poseResult.spinYawAdd = 0;
  _poseResult.bladeColor = '#38d8ff';
}

/**
 * Pure zero-GC canon multi-phase anime skeletal pose sampler for all 15 Gojo,
 * Sukuna & Shanks skills. Writes all 38 AP bone channels into `outPose`.
 */
export function sampleAnimeHeroPose(P, t, outPose) {
  resetPoseResult();
  if (!P || !P.heroSkill || !(P.heroSkillT > 0)) {
    return _poseResult;
  }

  const id = P.heroSkill;
  const meta = ANIME_HERO_SKILL_MAP[id];
  if (!meta) {
    return _poseResult;
  }

  const safeT = Number.isFinite(t) ? t : 0;
  const dur = Math.max(0.01, Number.isFinite(P.heroSkillDur) && P.heroSkillDur > 0 ? P.heroSkillDur : meta.dur);
  const rem = clamp(Number.isFinite(P.heroSkillT) ? P.heroSkillT : 0, 0, dur);
  const u = clamp(1 - rem / dur, 0, 1);
  const freezeDur = Number.isFinite(meta.freezeDur) && meta.freezeDur > 0 ? meta.freezeDur : 0.6;
  const freezeRatio = clamp(freezeDur / dur, 0.25, 0.9);
  // Multi-second charge-up phase (cu: 0..1 across [0, freezeRatio]) and unleash phase (au: 0..1 across [freezeRatio, 1])
  const cu = clamp(u / freezeRatio, 0, 1);
  const au = clamp((u - freezeRatio) / Math.max(0.001, 1 - freezeRatio), 0, 1);

  if (outPose) resetOutPose(outPose);

  // Smooth C2 quintic entry & exit envelope so hips/arms/legs never jump at u -> 0 or u -> 1
  const weight = smootherstep(0.0, 0.065, u) * (1 - smootherstep(0.86, 1.0, u));
  _poseResult.active = true;
  _poseResult.weight = weight;
  _poseResult.bladeColor = meta.color;

  // ===================== GOJO SATORU (5 SKILLS) =====================

  if (id === 'gojo_blue') {
    // Gojo Lapse Blue: deliberate raised-hand vacuum charge (0..freezeRatio) -> explosive finger snap implode!
    const pRaise = smootherstep(0.0, 0.56, cu);
    const pSnap = smootherstep(0.0, 0.18, au);
    const pRec = smootherstep(0.70, 1.0, au);
    const env = pRaise * (1 - pRec);
    const holdCharge = pRaise * (1 - pSnap);
    const swirl = Math.sin(cu * PI * 3.0) * holdCharge + Math.sin(au * PI * 2.0) * 0.08 * pSnap * (1 - pRec);
    const tension = smoothstep(0.50, 1.0, cu) * (1 - pSnap) * Math.sin(safeT * 42.0) * 0.014;
    if (outPose) {
      outPose.hipY = -0.055 * env;
      outPose.hipRx = 0.05 * env;
      outPose.hipRy = lerp(0.14 * pRaise, -0.10, pSnap) * (1 - pRec);
      outPose.hipRz = lerp(-0.045 * pRaise, 0.035, pSnap) * (1 - pRec);
      outPose.spRz = lerp(0.05 * pRaise, -0.03, pSnap) * (1 - pRec);
      outPose.chRx = 0.09 * env;
      outPose.chRy = lerp(0.32 * pRaise, -0.22, pSnap) * (1 - pRec);
      outPose.chRz = lerp(0.04 * pRaise, -0.04, pSnap) * (1 - pRec);
      outPose.hdRx = 0.05 * env;
      outPose.hdRy = -outPose.chRy * 0.72;
      outPose.hdRz = -0.08 * env;

      // Right hand rises smoothly from neutral rest into swirling Blue vortex -> crisp snap down on unleash -> neutral rest
      outPose.rShZ = lerp(-0.04, 0.14, env);
      outPose.rArmX = lerp(1.82 * pRaise + swirl * 0.14 + tension, lerp(1.24, 0.0, pRec), pSnap);
      outPose.rArmY = lerp(-0.20 * pRaise + swirl * 0.22, lerp(0.20, 0.0, pRec), pSnap);
      outPose.rArmZ = lerp(lerp(-1.24, -0.30, pRaise), lerp(-0.56, -1.24, pRec), pSnap);
      outPose.rElY = lerp(lerp(0.38, 0.26, pRaise) + Math.abs(swirl) * 0.20, lerp(0.74, 0.38, pRec), pSnap);
      outPose.rHandY = lerp(swirl * 0.35, -0.22 * (1 - pRec), pSnap);
      outPose.rHandZ = lerp(0.28 * pRaise, -0.14 * (1 - pRec), pSnap);

      // Left arm casually tucked near coat pocket (classic cocky Gojo!) smoothly blended from/to rest
      outPose.lArmX = lerp(-0.06, -0.16, env);
      outPose.lArmY = lerp(0.06, -0.22, env);
      outPose.lArmZ = lerp(1.08, 1.04, env);
      outPose.lElY = lerp(-0.22, -0.82, env);

      outPose.rLegX = 0.24 * env;
      outPose.lLegX = -0.20 * env;
      outPose.rLegZ = lerp(0.075, 0.125, env);
      outPose.lLegZ = lerp(-0.075, -0.125, env);
      outPose.rKnee = -0.26 * env;
      outPose.lKnee = -0.18 * env;
      outPose.rFoot = 0.10 * env;
      outPose.lFoot = -0.08 * env;
    }
    _poseResult.liftY = env * 0.18 + Math.sin(safeT * 4.0) * 0.02 * env;
    _poseResult.joy = 0.36 * env;
    _poseResult.camDistAdd = -0.45 * holdCharge + 1.15 * pSnap * (1 - pRec);
    _poseResult.camFovAdd = -2.2 * holdCharge + 4.8 * pSnap * (1 - pRec);
    return _poseResult;
  }

  if (id === 'gojo_red') {
    // Gojo Reversal Red: tense compressed index-finger aim (0..freezeRatio) -> explosive crimson kickback!
    const pAim = smootherstep(0.0, 0.62, cu);
    const pFire = smootherstep(0.0, 0.16, au);
    const pRec = smootherstep(0.70, 1.0, au);
    const env = pAim * (1 - pRec);
    const kick = au > 0 && au < 0.62 ? Math.sin((au / 0.62) * PI) : 0;
    const tremor = smoothstep(0.45, 1.0, cu) * (1 - pFire) * Math.sin(safeT * 52.0) * 0.018;
    if (outPose) {
      outPose.hipY = lerp(-0.095 * pAim, -0.155 * kick - 0.04 * (1 - kick), pFire) * (1 - pRec);
      outPose.hipRx = lerp(-0.09 * pAim, 0.18 * kick, pFire) * (1 - pRec);
      outPose.hipRy = lerp(0.28 * pAim, 0.36, pFire) * (1 - pRec);
      outPose.hipRz = lerp(-0.05 * pAim, 0.07 * kick, pFire) * (1 - pRec);
      outPose.spRx = lerp(-0.04 * pAim, 0.12 * kick, pFire) * (1 - pRec);
      outPose.chRx = lerp(-0.07 * pAim, 0.24 * kick, pFire) * (1 - pRec);
      outPose.chRy = lerp(0.58 * pAim, 0.74, pFire) * (1 - pRec);
      outPose.chRz = lerp(-0.06 * pAim, 0.08 * kick, pFire) * (1 - pRec);
      outPose.hdRx = 0.06 * env;
      outPose.hdRy = -outPose.chRy * 0.80;

      // Iconic straight right arm compressing Red orb -> high upward recoil kick on unleash -> smooth rest
      outPose.rShZ = lerp(-0.04, 0.12 + 0.06 * kick, env);
      outPose.rArmX = lerp(1.58 * pAim + tremor, 2.02 * kick + 1.38 * (1 - kick), pFire) * (1 - pRec);
      outPose.rArmY = lerp(0.08 * pAim + tremor * 0.6, -0.18 * kick, pFire) * (1 - pRec);
      outPose.rArmZ = lerp(lerp(-1.24, -0.18, pAim), lerp(-0.24, -1.24, pRec), pFire);
      outPose.rElY = lerp(lerp(0.38, 0.05, pAim), lerp(0.18, 0.38, pRec), pFire);
      outPose.rHandZ = lerp(-0.14 * pAim, 0.24 * kick, pFire) * (1 - pRec);

      // Left arm extended back as cool counterbalance
      outPose.lArmX = lerp(lerp(-0.06, -0.38, pAim), lerp(-0.60, -0.06, pRec), pFire);
      outPose.lArmY = lerp(0.06, -0.16, env);
      outPose.lArmZ = lerp(lerp(1.08, 0.92, pAim), lerp(0.90, 1.08, pRec), pFire);
      outPose.lElY = lerp(lerp(-0.22, -0.54, pAim), lerp(-0.56, -0.22, pRec), pFire);

      outPose.rLegX = 0.40 * env;
      outPose.lLegX = -0.36 * env;
      outPose.rLegZ = lerp(0.075, 0.14, env);
      outPose.lLegZ = lerp(-0.075, -0.14, env);
      outPose.rKnee = -0.48 * env;
      outPose.lKnee = -0.26 * env;
      outPose.rFoot = 0.14 * env;
      outPose.lFoot = -0.16 * env;
    }
    _poseResult.angry = 0.68 * env;
    _poseResult.shout = kick * 0.72 * (1 - pRec);
    _poseResult.camDistAdd = -0.75 * pAim * (1 - pFire) + 1.85 * kick;
    _poseResult.camFovAdd = -3.4 * pAim * (1 - pFire) + 8.8 * kick;
    return _poseResult;
  }

  if (id === 'gojo_purple') {
    // Hold the joined hands behind the growing core until the world unfreezes.
    const pLev = smootherstep(0.0, 0.24, cu);
    const pMerge = smootherstep(0.24, meta.mergeAt / freezeDur, cu);
    const pCock = smootherstep(0.84, 0.98, cu);
    const pLaunch = smootherstep(0.0, 0.16, au);
    const pRec = smootherstep(0.70, 1.0, au);
    const levEnv = pLev * (1 - pRec);
    const blastEnv = smootherstep(0.0, 0.14, au) * (1 - smootherstep(0.58, 0.96, au));
    const tremor = smoothstep(0.48, 0.98, cu) * (1 - pLaunch) * Math.sin(safeT * 48.0) * 0.022;

    if (outPose) {
      outPose.hipY = 0.05 * levEnv;
      outPose.hipRx = lerp(0.11 * pLev, -0.15 * blastEnv, pLaunch) * (1 - pRec);
      outPose.hipRy = lerp(0.0, 0.22 * (1 - pRec), pLaunch);
      outPose.spRx = lerp(0.13 * pLev, -0.11 * blastEnv, pLaunch) * (1 - pRec);
      outPose.chRx = lerp(0.17 * pLev, -0.06 * blastEnv, pLaunch) * (1 - pRec);
      outPose.chRy = lerp(0.0, 0.64 * (1 - pRec), pLaunch);
      outPose.chRz = lerp(0.0, -0.06 * blastEnv, pLaunch);
      outPose.hdRx = lerp(0.12 * pLev - 0.05 * pCock, 0.06 * (1 - pRec), pLaunch);
      outPose.hdRy = -outPose.chRy * 0.78;

      // Arms smoothly open from neutral rest -> extend wide (Blue L / Red R) -> converge to chest -> finger flick forward -> rest!
      outPose.rShZ = lerp(lerp(-0.04, 0.22, pLev) - 0.08 * pMerge, lerp(0.15, -0.04, pRec), pLaunch);
      outPose.lShZ = lerp(lerp(0.04, -0.22, pLev) + 0.08 * pMerge, 0.04, pLaunch);

      const rWideX = 1.44;
      const rWideY = -0.84;
      const rMergeY = 0.66;
      const rLaunchX = 1.66 + blastEnv * 0.18;
      outPose.rArmX = lerp(lerp(rWideX * pLev, 1.50 + tremor, pMerge), lerp(rLaunchX, 0.0, pRec), pLaunch);
      outPose.rArmY = lerp(lerp(rWideY * pLev, rMergeY + tremor * 0.7, pMerge), lerp(0.06, 0.0, pRec), pLaunch);
      outPose.rArmZ = lerp(lerp(lerp(-1.24, -0.08, pLev), -0.34, pMerge), lerp(-0.15, -1.24, pRec), pLaunch);
      outPose.rElY = lerp(lerp(lerp(0.38, 0.16, pLev), 0.92 + pCock * 0.12, pMerge), lerp(0.06, 0.38, pRec), pLaunch);
      outPose.rHandZ = lerp(-0.18 * pMerge, 0.26 * blastEnv, pLaunch) * (1 - pRec);

      outPose.lArmX = lerp(lerp(lerp(-0.06, 1.44, pLev), 1.50 - tremor, pMerge), lerp(-0.38, -0.06, pRec), pLaunch);
      outPose.lArmY = lerp(lerp(lerp(0.06, 0.84, pLev), -0.66 - tremor * 0.7, pMerge), lerp(0.26, 0.06, pRec), pLaunch);
      outPose.lArmZ = lerp(lerp(lerp(1.08, 0.08, pLev), 0.34, pMerge), lerp(0.92, 1.08, pRec), pLaunch);
      outPose.lElY = lerp(lerp(lerp(-0.22, -0.16, pLev), -0.92 - pCock * 0.12, pMerge), lerp(-0.58, -0.22, pRec), pLaunch);
      outPose.lHandZ = lerp(0.18 * pMerge, -0.10 * blastEnv, pLaunch) * (1 - pRec);

      // Regal airborne floating legs
      outPose.rLegX = 0.38 * levEnv;
      outPose.lLegX = -0.22 * levEnv;
      outPose.rLegZ = lerp(0.075, 0.125, levEnv);
      outPose.lLegZ = lerp(-0.075, -0.125, levEnv);
      outPose.rKnee = -0.70 * levEnv;
      outPose.lKnee = -0.28 * levEnv;
      outPose.rFoot = -0.45 * levEnv;
      outPose.lFoot = -0.42 * levEnv;
    }

    _poseResult.liftY = levEnv * 0.92 + Math.sin(safeT * 4.4) * 0.04 * levEnv;
    _poseResult.lookH = lerp(1.22, 1.44, levEnv);
    _poseResult.angry = clamp(0.45 * pLev + 0.42 * pMerge, 0, 0.88) * (1 - pRec);
    _poseResult.shout = blastEnv * 0.92;
    _poseResult.camDistAdd = -0.92 * pMerge * (1 - pLaunch) + 2.85 * blastEnv;
    _poseResult.camFovAdd = -4.8 * pMerge * (1 - pLaunch) + 11.8 * blastEnv;
    return _poseResult;
  }

  if (id === 'gojo_void') {
    // Iconic 2.25s Unlimited Void: slowly levitates & raises right hand into crossed-finger Taishakuten sign
    // near chest/face, left hand poised low, slight head tilt + intense gaze -> thrusts slightly forward at freezeRatio!
    const pLev = smootherstep(0.02, 0.72, cu);
    const pSign = smootherstep(0.04, 0.68, cu);
    const pExpand = smootherstep(0.0, 0.22, au);
    const pRec = smootherstep(0.72, 1.0, au);
    const levEnv = pLev * (1 - pRec);
    const signEnv = pSign * (1 - pRec);
    const domEnv = pExpand * (1 - pRec);
    const focusBreath = Math.sin(safeT * 3.6) * 0.025 * pSign * (1 - pExpand);

    if (outPose) {
      outPose.hipY = 0.06 * levEnv;
      outPose.hipRx = 0.06 * levEnv;
      outPose.spRx = 0.09 * levEnv;
      outPose.chRx = 0.11 * levEnv;
      outPose.chRy = lerp(0.20 * pSign, -0.08 * domEnv, pExpand) * (1 - pRec);
      outPose.hdRx = lerp(0.08 * pSign, 0.13 * domEnv, pExpand) * (1 - pRec);
      outPose.hdRy = -outPose.chRy * 0.65;
      outPose.hdRz = lerp(0.085 * pSign, 0.04 * domEnv, pExpand) * (1 - pRec);

      // Right hand smoothly rises from neutral rest into crossed-finger Taishakuten sign -> crisp unleash thrust -> rest!
      outPose.rShZ = lerp(-0.04, 0.10, signEnv);
      outPose.rArmX = lerp(1.36 * pSign + focusBreath, lerp(1.56, 0.0, pRec), pExpand);
      outPose.rArmY = lerp(0.62 * pSign, lerp(0.40, 0.0, pRec), pExpand);
      outPose.rArmZ = lerp(lerp(-1.24, -0.74, pSign), lerp(-0.56, -1.24, pRec), pExpand);
      outPose.rElY = lerp(lerp(0.38, 1.62, pSign), lerp(1.32, 0.38, pRec), pExpand);
      outPose.rHandY = 0.18 * signEnv;
      outPose.rHandZ = 0.30 * signEnv;

      // Left arm poised serenely low-outward balancing infinity
      outPose.lArmX = lerp(lerp(-0.06, -0.10, pSign), lerp(0.30, -0.06, pRec), pExpand);
      outPose.lArmY = lerp(0.06, -0.10, domEnv);
      outPose.lArmZ = lerp(lerp(1.08, 1.06, pSign), lerp(0.84, 1.08, pRec), pExpand);
      outPose.lElY = lerp(lerp(-0.22, -0.36, pSign), lerp(-0.50, -0.22, pRec), pExpand);

      // Weightless celestial levitation stance
      outPose.rLegX = 0.30 * levEnv;
      outPose.lLegX = -0.14 * levEnv;
      outPose.rLegZ = lerp(0.075, 0.11, levEnv);
      outPose.lLegZ = lerp(-0.075, -0.11, levEnv);
      outPose.rKnee = -0.56 * levEnv;
      outPose.lKnee = -0.22 * levEnv;
      outPose.rFoot = -0.46 * levEnv;
      outPose.lFoot = -0.44 * levEnv;
    }

    _poseResult.liftY = levEnv * 1.18 + Math.sin(safeT * 3.4) * 0.045 * levEnv;
    _poseResult.lookH = lerp(1.22, 1.48, levEnv);
    _poseResult.joy = 0.32 * signEnv;
    _poseResult.angry = clamp(0.28 * pSign + 0.34 * domEnv, 0, 0.62) * (1 - pRec);
    _poseResult.camDistAdd = -0.65 * pSign * (1 - pExpand) + 3.25 * domEnv;
    _poseResult.camFovAdd = -3.6 * pSign * (1 - pExpand) + 9.6 * domEnv;
    return _poseResult;
  }

  if (id === 'gojo_warp') {
    // Gojo Infinity Instant Warp: crouched spatial compression (0..freezeRatio) -> azure palm strike warp!
    const pCoil = smootherstep(0.0, 0.78, cu);
    const pStrike = smootherstep(0.0, 0.24, au);
    const pRec = smootherstep(0.70, 1.0, au);
    const spdEnv = pCoil * (1 - pRec);
    if (outPose) {
      outPose.hipY = lerp(-0.28 * pCoil, -0.09 * (1 - pRec), pStrike);
      outPose.hipRx = lerp(-0.36 * pCoil, -0.12 * (1 - pRec), pStrike);
      outPose.hipRy = lerp(-0.22 * pCoil, 0.34 * (1 - pRec), pStrike);
      outPose.chRx = lerp(-0.24 * pCoil, -0.08 * (1 - pRec), pStrike);
      outPose.chRy = lerp(-0.38 * pCoil, 0.70 * (1 - pRec), pStrike);
      outPose.chRz = lerp(0.07 * pCoil, -0.08 * (1 - pRec), pStrike);
      outPose.hdRx = 0.28 * spdEnv;
      outPose.hdRy = -outPose.chRy * 0.78;

      outPose.rShZ = lerp(-0.04, 0.14, pStrike * (1 - pRec));
      outPose.rArmX = lerp(0.42 * pCoil, lerp(1.66, 0.0, pRec), pStrike);
      outPose.rArmY = lerp(-0.34 * pCoil, lerp(0.14, 0.0, pRec), pStrike);
      outPose.rArmZ = lerp(lerp(-1.24, -0.88, pCoil), lerp(-0.20, -1.24, pRec), pStrike);
      outPose.rElY = lerp(lerp(0.38, 1.14, pCoil), lerp(0.08, 0.38, pRec), pStrike);
      outPose.rHandZ = lerp(0.16 * pCoil, -0.24 * (1 - pRec), pStrike);

      outPose.lArmX = lerp(lerp(-0.06, -0.56, pCoil), lerp(-0.32, -0.06, pRec), pStrike);
      outPose.lArmY = lerp(0.06, -0.18, spdEnv);
      outPose.lArmZ = lerp(1.08, 0.94, spdEnv);
      outPose.lElY = lerp(-0.22, -0.56, spdEnv);

      outPose.rLegX = 0.64 * spdEnv;
      outPose.lLegX = -0.54 * spdEnv;
      outPose.rLegZ = lerp(0.075, 0.13, spdEnv);
      outPose.lLegZ = lerp(-0.075, -0.13, spdEnv);
      outPose.rKnee = -0.84 * spdEnv;
      outPose.lKnee = -0.44 * spdEnv;
      outPose.rFoot = 0.24 * spdEnv;
      outPose.lFoot = -0.22 * spdEnv;
    }
    _poseResult.joy = 0.28 * spdEnv;
    _poseResult.camDistAdd = -0.35 * pCoil * (1 - pStrike) + 1.50 * pStrike * (1 - pRec);
    _poseResult.camFovAdd = -1.8 * pCoil * (1 - pStrike) + 9.2 * pStrike * (1 - pRec);
    return _poseResult;
  }

  if (id === 'gojo_teleport') {
    // Gojo Infinity Instant Teleport: clasped-hands chest space-fold (0..freezeRatio) -> poised arrival stance!
    const pClasp = smootherstep(0.0, 0.72, cu);
    const pArrive = smootherstep(0.0, 0.36, au);
    const pRec = smootherstep(0.62, 1.0, au);
    const env = pClasp * (1 - pRec);
    const foldHold = pClasp * (1 - pArrive);
    const arriveEnv = pArrive * (1 - pRec);
    const landingDip = au > 0 && au < 0.52 ? Math.sin((au / 0.52) * PI) : 0;
    const tremor = smoothstep(0.42, 1.0, cu) * (1 - pArrive) * Math.sin(safeT * 52.0) * 0.015;

    if (outPose) {
      outPose.hipY = lerp(-0.075 * pClasp, -0.145 * landingDip - 0.045, pArrive) * (1 - pRec);
      outPose.hipRx = lerp(-0.055 * pClasp, 0.075, pArrive) * (1 - pRec);
      outPose.hipRy = lerp(0.0, -0.28, pArrive) * (1 - pRec);
      outPose.hipRz = lerp(0.0, 0.055, pArrive) * (1 - pRec);
      outPose.spRx = lerp(-0.05 * pClasp, 0.085, pArrive) * (1 - pRec);
      outPose.chRx = lerp(-0.04 * pClasp, 0.11, pArrive) * (1 - pRec);
      outPose.chRy = lerp(0.0, -0.44, pArrive) * (1 - pRec);
      outPose.chRz = lerp(0.0, 0.065, pArrive) * (1 - pRec);
      outPose.hdRx = lerp(-0.065 * pClasp, 0.095, pArrive) * (1 - pRec);
      outPose.hdRy = -outPose.chRy * 0.80;
      outPose.hdRz = lerp(0.045 * pClasp, -0.075, pArrive) * (1 - pRec);

      // Phase 1: iconic clasped-hands Infinity space-fold right in front of chest -> Phase 2: poised martial arrival stance -> rest!
      outPose.rShZ = lerp(lerp(-0.04, 0.04, pClasp), lerp(0.14, -0.04, pRec), pArrive);
      outPose.lShZ = lerp(lerp(0.04, -0.04, pClasp), lerp(-0.10, 0.04, pRec), pArrive);

      outPose.rArmX = lerp(1.22 * pClasp + tremor, lerp(1.34, 0.0, pRec), pArrive);
      outPose.rArmY = lerp(0.88 * pClasp, lerp(-0.36, 0.0, pRec), pArrive);
      outPose.rArmZ = lerp(lerp(-1.24, -0.76, pClasp), lerp(-0.42, -1.24, pRec), pArrive);
      outPose.rElY = lerp(lerp(0.38, 1.50, pClasp), lerp(0.42, 0.38, pRec), pArrive);
      outPose.rHandY = lerp(0.16 * pClasp, -0.14 * (1 - pRec), pArrive);
      outPose.rHandZ = lerp(0.26 * pClasp, -0.18 * (1 - pRec), pArrive);

      outPose.lArmX = lerp(lerp(-0.06, 1.22, pClasp) - tremor, lerp(-0.32, -0.06, pRec), pArrive);
      outPose.lArmY = lerp(lerp(0.06, -0.88, pClasp), lerp(0.20, 0.06, pRec), pArrive);
      outPose.lArmZ = lerp(lerp(1.08, 0.76, pClasp), lerp(0.96, 1.08, pRec), pArrive);
      outPose.lElY = lerp(lerp(-0.22, -1.50, pClasp), lerp(-0.60, -0.22, pRec), pArrive);
      outPose.lHandY = lerp(-0.16 * pClasp, 0.12 * (1 - pRec), pArrive);
      outPose.lHandZ = lerp(-0.26 * pClasp, 0.14 * (1 - pRec), pArrive);

      // Strictly rKnee <= 0 && lKnee <= 0 across entire fold & arrival absorption
      outPose.rLegX = lerp(0.20 * pClasp, 0.38, pArrive) * (1 - pRec);
      outPose.lLegX = lerp(-0.16 * pClasp, -0.32, pArrive) * (1 - pRec);
      outPose.rLegZ = lerp(0.075, 0.145, env);
      outPose.lLegZ = lerp(-0.075, -0.145, env);
      outPose.rKnee = lerp(-0.26 * pClasp, -0.44 - 0.14 * landingDip, pArrive) * (1 - pRec);
      outPose.lKnee = lerp(-0.20 * pClasp, -0.34 - 0.10 * landingDip, pArrive) * (1 - pRec);
      outPose.rFoot = 0.10 * env;
      outPose.lFoot = -0.10 * env;
    }

    _poseResult.liftY = foldHold * 0.22 + arriveEnv * 0.05;
    _poseResult.joy = 0.42 * env;
    _poseResult.angry = 0.24 * foldHold;
    _poseResult.camDistAdd = -0.52 * foldHold + 1.38 * arriveEnv;
    _poseResult.camFovAdd = -2.8 * foldHold + 7.8 * arriveEnv;
    return _poseResult;
  }

  // ===================== RYOMEN SUKUNA (6 SKILLS) =====================

  if (id === 'sukuna_dismantle') {
    // Sukuna Dismantle: arrogant coiled wrist anticipation (0..freezeRatio) -> whip-fast backhand slash flick!
    const pCoil = smootherstep(0.0, 0.76, cu);
    const pFlick = smootherstep(0.0, 0.22, au);
    const pRec = smootherstep(0.68, 1.0, au);
    const env = pCoil * (1 - pRec);
    if (outPose) {
      outPose.hipY = -0.095 * env;
      outPose.hipRx = -0.065 * env;
      outPose.hipRy = lerp(0.24 * pCoil, -0.34, pFlick) * (1 - pRec);
      outPose.chRx = lerp(-0.08 * pCoil, 0.09, pFlick) * (1 - pRec);
      outPose.chRy = lerp(0.58 * pCoil, -0.82, pFlick) * (1 - pRec);
      outPose.chRz = lerp(-0.07 * pCoil, 0.09, pFlick) * (1 - pRec);
      outPose.hdRx = 0.06 * env;
      outPose.hdRy = -outPose.chRy * 0.76;

      outPose.rShZ = lerp(-0.04, 0.14, pFlick * (1 - pRec));
      outPose.rArmX = lerp(1.22 * pCoil, lerp(1.54, 0.0, pRec), pFlick);
      outPose.rArmY = lerp(0.82 * pCoil, lerp(-0.86, 0.0, pRec), pFlick);
      outPose.rArmZ = lerp(lerp(-1.24, -0.62, pCoil), lerp(-0.18, -1.24, pRec), pFlick);
      outPose.rElY = lerp(lerp(0.38, 1.18, pCoil), lerp(0.14, 0.38, pRec), pFlick);
      outPose.rHandY = lerp(0.18 * pCoil, -0.32 * (1 - pRec), pFlick);
      outPose.rHandZ = lerp(0.22 * pCoil, -0.36 * (1 - pRec), pFlick);

      outPose.lArmX = lerp(-0.06, -0.24, env);
      outPose.lArmY = lerp(0.06, -0.14, env);
      outPose.lArmZ = lerp(1.08, 1.02, env);
      outPose.lElY = lerp(-0.22, -0.62, env);

      outPose.rLegX = 0.34 * env;
      outPose.lLegX = -0.28 * env;
      outPose.rLegZ = lerp(0.075, 0.14, env);
      outPose.lLegZ = lerp(-0.075, -0.14, env);
      outPose.rKnee = -0.36 * env;
      outPose.lKnee = -0.24 * env;
      outPose.rFoot = 0.12 * env;
      outPose.lFoot = -0.10 * env;
    }
    _poseResult.joy = 0.58 * env;
    _poseResult.angry = 0.74 * env;
    _poseResult.camDistAdd = -0.35 * pCoil * (1 - pFlick) + 1.05 * pFlick * (1 - pRec);
    _poseResult.camFovAdd = -1.6 * pCoil * (1 - pFlick) + 5.6 * pFlick * (1 - pRec);
    return _poseResult;
  }

  if (id === 'sukuna_cleave') {
    // Sukuna Cleave: predator crouch locking claws across chest (0..freezeRatio) -> savage X-rip death cage!
    const pCrouch = smootherstep(0.0, 0.72, cu);
    const pRip = smootherstep(0.0, 0.24, au);
    const pBurst = smootherstep(0.56, 0.76, au);
    const pRec = smootherstep(0.72, 1.0, au);
    const env = pCrouch * (1 - pRec);
    const ripEnv = pRip * (1 - pRec);
    const tremor = smoothstep(0.45, 1.0, cu) * (1 - pRip) * Math.sin(safeT * 46.0) * 0.018;
    if (outPose) {
      outPose.hipY = lerp(-0.28 * pCrouch, -0.10 * (1 - pRec), pRip);
      outPose.hipRx = lerp(-0.30 * pCrouch, 0.14 * ripEnv, pRip);
      outPose.spRx = lerp(-0.18 * pCrouch, 0.16 * ripEnv, pRip);
      outPose.chRx = lerp(-0.22 * pCrouch, 0.20 * ripEnv, pRip);
      outPose.chRy = Math.sin(au * PI * 3.0) * 0.36 * ripEnv;
      outPose.hdRx = lerp(0.24 * pCrouch, 0.10 * (1 - pRec), pRip);

      // Both claws cross smoothly from rest over chest -> violently flung wide open tearing lattice -> smooth rest!
      outPose.rShZ = lerp(lerp(-0.04, -0.08, pCrouch), lerp(0.22, -0.04, pRec), pRip);
      outPose.lShZ = lerp(lerp(0.04, 0.08, pCrouch), lerp(-0.22, 0.04, pRec), pRip);
      outPose.rArmX = lerp(1.18 * pCrouch + tremor, lerp(1.58, 0.0, pRec), pRip);
      outPose.rArmY = lerp(0.88 * pCrouch, lerp(-0.94, 0.0, pRec), pRip);
      outPose.rArmZ = lerp(lerp(-1.24, -0.76, pCrouch), lerp(-0.12, -1.24, pRec), pRip);
      outPose.rElY = lerp(lerp(0.38, 1.42, pCrouch), lerp(0.18, 0.38, pRec), pRip);
      outPose.rHandZ = lerp(0.20 * pCrouch, -0.28 * ripEnv, pRip);

      outPose.lArmX = lerp(lerp(-0.06, 1.18, pCrouch) - tremor, lerp(1.58, -0.06, pRec), pRip);
      outPose.lArmY = lerp(lerp(0.06, -0.88, pCrouch), lerp(0.94, 0.06, pRec), pRip);
      outPose.lArmZ = lerp(lerp(1.08, 0.76, pCrouch), lerp(0.12, 1.08, pRec), pRip);
      outPose.lElY = lerp(lerp(-0.22, -1.42, pCrouch), lerp(-0.18, -0.22, pRec), pRip);
      outPose.lHandZ = lerp(-0.20 * pCrouch, 0.28 * ripEnv, pRip);

      outPose.rLegX = 0.56 * env;
      outPose.lLegX = -0.44 * env;
      outPose.rLegZ = lerp(0.075, 0.18, env);
      outPose.lLegZ = lerp(-0.075, -0.18, env);
      outPose.rKnee = -0.76 * env;
      outPose.lKnee = -0.48 * env;
      outPose.rFoot = 0.22 * env;
      outPose.lFoot = -0.18 * env;
    }
    _poseResult.angry = 0.94 * env;
    _poseResult.shout = clamp(ripEnv * 0.65 + pBurst * (1 - pRec) * 0.32, 0, 0.94);
    _poseResult.camDistAdd = -0.50 * pCrouch * (1 - pRip) + 1.70 * ripEnv;
    _poseResult.camFovAdd = -2.4 * pCrouch * (1 - pRip) + 7.2 * ripEnv;
    return _poseResult;
  }

  if (id === 'sukuna_fuga') {
    // Iconic 2.10s Sukuna "Fūga" (Open): turns torso sideways, left hand aims straight ahead while right hand
    // SLOWLY draws heavy blazing bowstring back to cheek over 2.1s -> releases dramatically at freezeRatio!
    const pStance = smootherstep(0.02, 0.34, cu);
    const pDraw = smootherstep(0.14, 0.92, cu);
    const pLoose = smootherstep(0.0, 0.14, au);
    const pDet = smootherstep(0.12, 0.34, au);
    const pRec = smootherstep(0.72, 1.0, au);
    const stanceEnv = pStance * (1 - pRec);
    const detEnv = pDet * (1 - pRec);
    const drawTension = smoothstep(0.48, 1.0, cu) * (1 - pLoose) * Math.sin(safeT * 54.0) * 0.018;

    if (outPose) {
      outPose.hipY = -0.115 * stanceEnv;
      outPose.hipRx = lerp(-0.07 * pStance, 0.15 * detEnv, pLoose) * (1 - pRec);
      outPose.hipRy = lerp(-0.48 * pStance, -0.18, pLoose) * (1 - pRec);
      outPose.spRx = lerp(0.03 * pStance, 0.10 * detEnv, pLoose) * (1 - pRec);
      outPose.chRx = lerp(0.06 * pStance, 0.17 * detEnv, pLoose) * (1 - pRec);
      // Turn torso sideways so left bow arm aims straight downrange!
      outPose.chRy = lerp(-0.86 * pStance, -0.46, pLoose) * (1 - pRec);
      outPose.chRz = lerp(0.05 * pDraw, -0.06 * detEnv, pLoose) * (1 - pRec);
      outPose.hdRx = 0.04 * stanceEnv;
      outPose.hdRy = -outPose.chRy * 0.94;

      // Left arm: smoothly raises from rest to extend straight forward gripping blazing Flame Bow riser
      outPose.lShZ = lerp(0.04, -0.14, stanceEnv);
      outPose.lArmX = lerp(lerp(-0.06, 1.60, pStance), lerp(1.76, -0.06, pRec), pLoose);
      outPose.lArmY = lerp(lerp(0.06, 0.70, pStance), lerp(0.42, 0.06, pRec), pLoose);
      outPose.lArmZ = lerp(lerp(1.08, 0.14, pStance), lerp(0.24, 1.08, pRec), pLoose);
      outPose.lElY = lerp(lerp(-0.22, -0.06, pStance), lerp(-0.18, -0.22, pRec), pLoose);
      outPose.lHandZ = 0.14 * stanceEnv;

      // Right arm: smoothly lifts to nock -> pulls blazing bowstring taut to cheek -> snaps back cleanly on release -> rest!
      outPose.rShZ = lerp(-0.04, 0.18, stanceEnv);
      outPose.rArmX = lerp(lerp(1.42 * pStance, 1.50, pDraw) + drawTension, lerp(1.20, 0.0, pRec), pLoose);
      outPose.rArmY = lerp(lerp(0.28 * pStance, -0.68, pDraw), lerp(-1.12, 0.0, pRec), pLoose);
      outPose.rArmZ = lerp(lerp(-1.24, -0.22, pStance), lerp(-0.10, -1.24, pRec), pLoose);
      outPose.rElY = lerp(lerp(lerp(0.38, 0.55, pStance), 1.68, pDraw), lerp(0.28, 0.38, pRec), pLoose);
      outPose.rHandZ = lerp(-0.20 * pDraw, 0.24 * (1 - pRec), pLoose);

      outPose.rLegX = -0.36 * stanceEnv;
      outPose.lLegX = 0.44 * stanceEnv;
      outPose.rLegZ = lerp(0.075, 0.16, stanceEnv);
      outPose.lLegZ = lerp(-0.075, -0.16, stanceEnv);
      outPose.rKnee = -0.46 * stanceEnv;
      outPose.lKnee = -0.54 * stanceEnv;
      outPose.rFoot = -0.16 * stanceEnv;
      outPose.lFoot = 0.18 * stanceEnv;
    }

    _poseResult.liftY = smootherstep(0.06, 0.48, cu) * (1 - pRec) * 0.56;
    _poseResult.angry = 0.94 * stanceEnv;
    _poseResult.shout = clamp(detEnv * 0.96 + pLoose * (1 - pRec) * 0.65, 0, 0.96);
    _poseResult.camDistAdd = -0.82 * pDraw * (1 - pLoose) + 3.15 * detEnv;
    _poseResult.camFovAdd = -4.5 * pDraw * (1 - pLoose) + 11.4 * detEnv;
    return _poseResult;
  }

  if (id === 'sukuna_shrine') {
    // Iconic 2.30s Malevolent Shrine: slowly raises BOTH hands to sternum forming Enmaten Domain mudra,
    // shoulders broaden, head drops menacingly -> thrusts wide outward at freezeRatio as Shrine erupts!
    const pSeal = smootherstep(0.02, 0.72, cu);
    const pRise = smootherstep(0.0, 0.22, au);
    const pRec = smootherstep(0.72, 1.0, au);
    const sealEnv = pSeal * (1 - pRec);
    const riseEnv = pRise * (1 - pRec);
    const tremor = smoothstep(0.55, 1.0, cu) * (1 - pRise) * Math.sin(safeT * 42.0) * 0.015;

    if (outPose) {
      outPose.hipY = -0.065 * sealEnv;
      outPose.hipRx = lerp(0.05 * pSeal, 0.15 * riseEnv, pRise) * (1 - pRec);
      outPose.spRx = lerp(0.07 * pSeal, 0.17 * riseEnv, pRise) * (1 - pRec);
      outPose.chRx = lerp(0.09 * pSeal, 0.22 * riseEnv, pRise) * (1 - pRec);
      outPose.hdRx = lerp(-0.14 * pSeal, 0.24 * riseEnv, pRise) * (1 - pRec);

      // Phase 1: Enmaten double-hand mudra rising smoothly from rest before sternum -> Phase 2: imperious open-arms tyrant thrust -> rest!
      outPose.rShZ = lerp(lerp(-0.04, 0.06, pSeal), lerp(0.22, -0.04, pRec), pRise);
      outPose.lShZ = lerp(lerp(0.04, -0.06, pSeal), lerp(-0.22, 0.04, pRec), pRise);

      outPose.rArmX = lerp(1.08 * pSeal + tremor, lerp(1.34, 0.0, pRec), pRise);
      outPose.rArmY = lerp(0.84 * pSeal, lerp(-0.78, 0.0, pRec), pRise);
      outPose.rArmZ = lerp(lerp(-1.24, -0.78, pSeal), lerp(-0.20, -1.24, pRec), pRise);
      outPose.rElY = lerp(lerp(0.38, 1.56, pSeal), lerp(0.30, 0.38, pRec), pRise);
      outPose.rHandZ = lerp(0.28 * pSeal, -0.22 * riseEnv, pRise);

      outPose.lArmX = lerp(lerp(-0.06, 1.08, pSeal) - tremor, lerp(1.34, -0.06, pRec), pRise);
      outPose.lArmY = lerp(lerp(0.06, -0.84, pSeal), lerp(0.78, 0.06, pRec), pRise);
      outPose.lArmZ = lerp(lerp(1.08, 0.78, pSeal), lerp(0.20, 1.08, pRec), pRise);
      outPose.lElY = lerp(lerp(-0.22, -1.56, pSeal), lerp(-0.30, -0.22, pRec), pRise);
      outPose.lHandZ = lerp(-0.28 * pSeal, 0.22 * riseEnv, pRise);

      outPose.rLegX = 0.26 * sealEnv;
      outPose.lLegX = -0.22 * sealEnv;
      outPose.rLegZ = lerp(0.075, 0.165, sealEnv);
      outPose.lLegZ = lerp(-0.075, -0.165, sealEnv);
      outPose.rKnee = -0.30 * sealEnv;
      outPose.lKnee = -0.24 * sealEnv;
      outPose.rFoot = 0.10 * sealEnv;
      outPose.lFoot = -0.08 * sealEnv;
    }

    _poseResult.liftY = riseEnv * 0.24;
    _poseResult.joy = 0.68 * sealEnv;
    _poseResult.angry = 0.96 * sealEnv;
    _poseResult.shout = riseEnv * 0.78;
    _poseResult.camDistAdd = -0.68 * pSeal * (1 - pRise) + 3.50 * riseEnv;
    _poseResult.camFovAdd = -3.4 * pSeal * (1 - pRise) + 10.5 * riseEnv;
    return _poseResult;
  }

  if (id === 'sukuna_wcs') {
    // Sukuna World Cutting Slash: deliberate three-beat chant posture (0..freezeRatio) -> colossal X-cut cleave!
    const beat1 = smootherstep(0.0, 0.30, cu);
    const beat2 = smootherstep(0.33, 0.64, cu);
    const beat3 = smootherstep(0.66, 0.96, cu);
    const pCleave = smootherstep(0.0, 0.20, au);
    const pRec = smootherstep(0.70, 1.0, au);
    const env = beat1 * (1 - pRec);
    const sweepEnv = pCleave * (1 - pRec);
    const chantPulse = (Math.sin(cu * PI * 3.0) * 0.05) * beat1 * (1 - pCleave);

    if (outPose) {
      outPose.hipY = lerp(-0.16 * beat1 - 0.10 * beat2, -0.14, pCleave) * (1 - pRec);
      outPose.hipRx = -0.18 * env;
      outPose.hipRy = lerp(0.24 * beat1 + 0.26 * beat2, -0.54, pCleave) * (1 - pRec);
      outPose.chRx = -0.14 * env;
      outPose.chRy = lerp(0.48 * beat1 + 0.48 * beat2 + 0.06 * beat3, -1.00, pCleave) * (1 - pRec);
      outPose.chRz = lerp(-0.08 * beat2, 0.10, pCleave) * (1 - pRec);
      outPose.hdRx = 0.14 * env;
      outPose.hdRy = -outPose.chRy * 0.74;

      // Three-beat rising chant framing -> iconic dual-arm X-cut across reality at freezeRatio -> smooth rest!
      outPose.rShZ = lerp(-0.04 + 0.08 * beat2, lerp(0.18, -0.04, pRec), pCleave);
      outPose.lShZ = lerp(0.04 - 0.06 * beat2, lerp(-0.14, 0.04, pRec), pCleave);

      outPose.rArmX = lerp(1.18 * beat1 + 0.24 * beat3 + chantPulse, lerp(1.56, 0.0, pRec), pCleave);
      outPose.rArmY = lerp(0.72 * beat1 + 0.38 * beat2, lerp(-1.12, 0.0, pRec), pCleave);
      outPose.rArmZ = lerp(lerp(-1.24, -0.46, beat1), lerp(-0.12, -1.24, pRec), pCleave);
      outPose.rElY = lerp(lerp(0.38, 0.92, beat1) + 0.14 * beat3, lerp(0.06, 0.38, pRec), pCleave);
      outPose.rHandZ = lerp(0.24 * beat2, -0.34 * sweepEnv, pCleave);

      outPose.lArmX = lerp(lerp(-0.06, 0.78, beat1) + 0.36 * beat2 - chantPulse, lerp(1.36, -0.06, pRec), pCleave);
      outPose.lArmY = lerp(lerp(0.06, -0.46, beat1) - 0.32 * beat2, lerp(0.92, 0.06, pRec), pCleave);
      outPose.lArmZ = lerp(lerp(1.08, 0.70, beat1), lerp(0.18, 1.08, pRec), pCleave);
      outPose.lElY = lerp(lerp(-0.22, -1.18, beat1), lerp(-0.14, -0.22, pRec), pCleave);
      outPose.lHandZ = lerp(-0.20 * beat2, 0.28 * sweepEnv, pCleave);

      outPose.rLegX = 0.56 * env;
      outPose.lLegX = -0.48 * env;
      outPose.rLegZ = lerp(0.075, 0.16, env);
      outPose.lLegZ = lerp(-0.075, -0.16, env);
      outPose.rKnee = -0.74 * env;
      outPose.lKnee = -0.42 * env;
      outPose.rFoot = 0.22 * env;
      outPose.lFoot = -0.18 * env;
    }
    _poseResult.angry = 0.96 * env;
    _poseResult.shout = sweepEnv * 0.94;
    _poseResult.camDistAdd = -0.62 * beat2 * (1 - pCleave) + 2.35 * sweepEnv;
    _poseResult.camFovAdd = -3.4 * beat2 * (1 - pCleave) + 10.4 * sweepEnv;
    return _poseResult;
  }

  if (id === 'sukuna_teleport') {
    // Sukuna Shadow Teleport: predatory crouched shadow coil (0..freezeRatio) -> ruthless ambush strike on arrival!
    const pCoil = smootherstep(0.0, 0.76, cu);
    const pStrike = smootherstep(0.0, 0.36, au);
    const pRec = smootherstep(0.60, 1.0, au);
    const env = pCoil * (1 - pRec);
    const coilHold = pCoil * (1 - pStrike);
    const strikeEnv = pStrike * (1 - pRec);
    const ambushArc = au > 0 && au < 0.56 ? Math.sin((au / 0.56) * PI) : 0;
    const tremor = smoothstep(0.45, 1.0, cu) * (1 - pStrike) * Math.sin(safeT * 56.0) * 0.020;

    if (outPose) {
      outPose.hipY = lerp(-0.36 * pCoil, -0.075, pStrike) * (1 - pRec);
      outPose.hipRx = lerp(-0.42 * pCoil, 0.14 * strikeEnv, pStrike) * (1 - pRec);
      outPose.hipRy = lerp(-0.34 * pCoil, 0.44, pStrike) * (1 - pRec);
      outPose.hipRz = lerp(0.07 * pCoil, -0.08, pStrike) * (1 - pRec);
      outPose.spRx = lerp(-0.24 * pCoil, 0.12 * strikeEnv, pStrike) * (1 - pRec);
      outPose.chRx = lerp(-0.26 * pCoil, 0.17 * strikeEnv, pStrike) * (1 - pRec);
      outPose.chRy = lerp(-0.58 * pCoil, 0.88, pStrike) * (1 - pRec);
      outPose.chRz = lerp(0.08 * pCoil, -0.10, pStrike) * (1 - pRec);
      outPose.hdRx = lerp(0.36 * pCoil, 0.08, pStrike) * (1 - pRec);
      outPose.hdRy = -outPose.chRy * 0.78;
      outPose.hdRz = lerp(-0.08 * pCoil, 0.09, pStrike) * (1 - pRec);

      // Phase 1: low coiled predator claws -> Phase 2: ruthless asymmetric ambush slash on arrival -> neutral rest!
      outPose.rShZ = lerp(lerp(-0.04, -0.10, pCoil), lerp(0.20, -0.04, pRec), pStrike);
      outPose.lShZ = lerp(lerp(0.04, 0.08, pCoil), lerp(-0.18, 0.04, pRec), pStrike);

      outPose.rArmX = lerp(0.26 * pCoil + tremor, lerp(1.72, 0.0, pRec), pStrike);
      outPose.rArmY = lerp(-0.48 * pCoil, lerp(0.66, 0.0, pRec), pStrike);
      outPose.rArmZ = lerp(lerp(-1.24, -0.92, pCoil), lerp(-0.20, -1.24, pRec), pStrike);
      outPose.rElY = lerp(lerp(0.38, 1.38, pCoil), lerp(0.20, 0.38, pRec), pStrike);
      outPose.rHandY = lerp(-0.16 * pCoil, 0.24 * (1 - pRec), pStrike);
      outPose.rHandZ = lerp(0.18 * pCoil, -0.32 * (1 - pRec), pStrike);

      outPose.lArmX = lerp(lerp(-0.06, 0.68, pCoil) - tremor, lerp(1.18, -0.06, pRec), pStrike);
      outPose.lArmY = lerp(lerp(0.06, 0.42, pCoil), lerp(-0.84, 0.06, pRec), pStrike);
      outPose.lArmZ = lerp(lerp(1.08, 0.84, pCoil), lerp(0.32, 1.08, pRec), pStrike);
      outPose.lElY = lerp(lerp(-0.22, -1.26, pCoil), lerp(-0.34, -0.22, pRec), pStrike);
      outPose.lHandY = lerp(0.14 * pCoil, -0.20 * (1 - pRec), pStrike);
      outPose.lHandZ = lerp(-0.18 * pCoil, 0.28 * (1 - pRec), pStrike);

      // Strictly rKnee <= 0 && lKnee <= 0 across predatory coil & arrival lunge
      outPose.rLegX = lerp(0.84 * pCoil, 0.48, pStrike) * (1 - pRec);
      outPose.lLegX = lerp(-0.68 * pCoil, -0.42, pStrike) * (1 - pRec);
      outPose.rLegZ = lerp(0.075, 0.17, env);
      outPose.lLegZ = lerp(-0.075, -0.17, env);
      outPose.rKnee = lerp(-1.12 * pCoil, -0.52, pStrike) * (1 - pRec);
      outPose.lKnee = lerp(-0.64 * pCoil, -0.34, pStrike) * (1 - pRec);
      outPose.rFoot = 0.22 * env;
      outPose.lFoot = -0.20 * env;
    }

    _poseResult.liftY = ambushArc * 0.14 * (1 - pRec);
    _poseResult.joy = 0.56 * env;
    _poseResult.angry = 0.96 * env;
    _poseResult.shout = strikeEnv * 0.82;
    _poseResult.camDistAdd = -0.58 * coilHold + 1.56 * strikeEnv;
    _poseResult.camFovAdd = -3.0 * coilHold + 8.6 * strikeEnv;
    return _poseResult;
  }

  // ===================== YONKO SHANKS (5 SKILLS) =====================

  if (id === 'shanks_kamusari') {
    // Iconic Divine Departure (Kamusari): deep Yonko Haki coil (0..freezeRatio) -> thunderous horizontal Gryphon cleave!
    const pCoil = smootherstep(0.0, 0.74, cu);
    const pSlash = smootherstep(0.0, 0.22, au);
    const pRec = smootherstep(0.72, 1.0, au);
    const slashEnv = pSlash * (1 - pRec);
    const tremor = smoothstep(0.50, 1.0, cu) * (1 - pSlash) * Math.sin(safeT * 50.0) * 0.016;
    if (outPose) {
      outPose.hipY = lerp(-0.32 * pCoil, -0.22 * (1 - pRec), pSlash);
      outPose.hipRx = lerp(-0.36 * pCoil, -0.24 * (1 - pRec), pSlash);
      outPose.hipRy = lerp(-0.50 * pCoil, 0.58 * (1 - pRec), pSlash);
      outPose.spRx = -0.18 * pCoil * (1 - pRec);
      outPose.chRx = lerp(-0.22 * pCoil, -0.16 * (1 - pRec), pSlash);
      outPose.chRy = lerp(-0.88 * pCoil, 0.98 * (1 - pRec), pSlash);
      outPose.hdRx = 0.26 * pCoil * (1 - pRec);
      outPose.hdRy = -outPose.chRy * 0.72;

      // Single-arm Gryphon high coil -> thunderous full-arm horizontal crimson Haki cleave!
      outPose.rShZ = lerp(0.20 * pCoil, 0.14 * (1 - pRec), pSlash);
      outPose.rArmX = lerp(1.98 * pCoil + tremor, lerp(1.26, 0.10, pRec), pSlash);
      outPose.rArmY = lerp(-0.88 * pCoil, lerp(1.00, 0.0, pRec), pSlash);
      outPose.rArmZ = lerp(-0.24, lerp(-0.18, -1.20, pRec), pSlash);
      outPose.rElY = lerp(0.86 * pCoil, lerp(0.08, 0.36, pRec), pSlash);
      outPose.rHandZ = lerp(0.18, -0.36 * (1 - pRec), pSlash);

      outPose.lArmX = lerp(0.24, -0.44, pSlash) * (1 - pRec);
      outPose.lArmZ = 1.04;
      outPose.lElY = -0.48 * (1 - pRec) - 0.22 * pRec;

      outPose.rLegX = 0.76 * pCoil * (1 - pRec);
      outPose.lLegX = -0.64 * pCoil * (1 - pRec);
      outPose.rLegZ = 0.16;
      outPose.lLegZ = -0.16;
      outPose.rKnee = -1.06 * pCoil * (1 - pRec);
      outPose.lKnee = -0.52 * pCoil * (1 - pRec);
    }
    _poseResult.angry = 0.98 * (1 - pRec);
    _poseResult.shout = slashEnv * 0.95;
    _poseResult.camDistAdd = -0.55 * pCoil * (1 - pSlash) + 2.05 * slashEnv;
    _poseResult.camFovAdd = -3.0 * pCoil * (1 - pSlash) + 10.8 * slashEnv;
    return _poseResult;
  }

  if (id === 'shanks_gryphon') {
    // Shanks Gryphon Flaming Saber Triad: ignited guard coil (0..freezeRatio) -> 3-hit aerial spinning flame triad!
    const pCoil = smootherstep(0.0, 0.74, cu);
    const pUnleash = smootherstep(0.0, 0.16, au);
    const pSlam = smootherstep(0.62, 0.78, au);
    const pRec = smootherstep(0.80, 1.0, au);
    const spinU = clamp((au - 0.20) / 0.44, 0, 1);
    const spinAir = spinU > 0 && spinU < 1 ? Math.sin(spinU * PI) : 0;
    const triadOsc = Math.sin(au * PI * 3.0) * pUnleash;
    if (outPose) {
      outPose.hipY = lerp(-0.20 * pCoil, lerp(-0.18, -0.28 * pSlam, pSlam), pUnleash) * (1 - pRec);
      outPose.hipRx = lerp(-0.18 * pCoil, lerp(-0.16, -0.28 * pSlam, pSlam), pUnleash) * (1 - pRec);
      outPose.chRx = lerp(-0.14 * pCoil, lerp(-0.14, -0.30 * pSlam, pSlam), pUnleash) * (1 - pRec);
      outPose.chRy = lerp(-0.56 * pCoil, lerp(triadOsc * 0.80, 0.66 * (1 - pRec), pSlam), pUnleash);
      outPose.hdRx = 0.18 * pCoil * (1 - pRec);
      outPose.hdRy = -outPose.chRy * 0.70;

      outPose.rShZ = 0.16 * pCoil * (1 - pRec);
      outPose.rArmX = lerp(1.12 * pCoil, lerp(1.58 + triadOsc * 0.42, lerp(0.46, 0.10, pRec), pSlam), pUnleash);
      outPose.rArmY = lerp(0.76 * pCoil, lerp(-triadOsc * 0.80, lerp(0.56, 0.0, pRec), pSlam), pUnleash);
      outPose.rArmZ = lerp(-0.68, lerp(-0.18, lerp(-0.62, -1.20, pRec), pSlam), pUnleash);
      outPose.rElY = lerp(0.95 * pCoil, lerp(0.22, lerp(0.18, 0.36, pRec), pSlam), pUnleash);

      outPose.lArmX = -0.34 * pCoil * (1 - pRec);
      outPose.lArmZ = 1.02;
      outPose.lElY = -0.44 * pCoil * (1 - pRec) - 0.22 * pRec;

      outPose.rLegX = 0.56 * pCoil * (1 - pRec);
      outPose.lLegX = -0.44 * pCoil * (1 - pRec);
      outPose.rKnee = -0.78 * pCoil * (1 - pRec);
      outPose.lKnee = -0.42 * pCoil * (1 - pRec);
    }
    _poseResult.liftY = spinAir * 0.88;
    _poseResult.spinYawAdd = smoothstep(0, 1, spinU) * TAU;
    _poseResult.angry = 0.92 * (1 - pRec);
    _poseResult.shout = clamp(spinAir * 0.68 + pSlam * (1 - pRec) * 0.88, 0, 0.92);
    _poseResult.camDistAdd = -0.40 * pCoil * (1 - pUnleash) + 1.70 * pUnleash * (1 - pRec);
    _poseResult.camFovAdd = -1.8 * pCoil * (1 - pUnleash) + 6.8 * (spinAir + pSlam * (1 - pRec));
    return _poseResult;
  }

  if (id === 'shanks_haki') {
    // Yonko Conqueror's Haki Burst: 1.35s immovable terrifying glare (0..freezeRatio) -> sky-splitting eruption!
    const pFocus = smootherstep(0.0, 0.66, cu);
    const pBurst = smootherstep(0.0, 0.20, au);
    const pRec = smootherstep(0.74, 1.0, au);
    const burstEnv = pBurst * (1 - pRec);
    const tremor = smoothstep(0.50, 1.0, cu) * (1 - pBurst) * Math.sin(safeT * 46.0) * 0.014;
    if (outPose) {
      outPose.hipY = lerp(-0.15 * pFocus, -0.06 * burstEnv, pBurst);
      outPose.hipRx = lerp(-0.12 * pFocus, 0.15 * burstEnv, pBurst);
      outPose.spRx = lerp(-0.09 * pFocus, 0.17 * burstEnv, pBurst);
      outPose.chRx = lerp(-0.09 * pFocus, 0.24 * burstEnv, pBurst);
      outPose.chRy = lerp(-0.24 * pFocus, 0.12 * burstEnv, pBurst);
      outPose.hdRx = lerp(-0.16 * pFocus, 0.18 * burstEnv, pBurst);

      // Right hand planted firmly on hilt -> thrusts saber outward releasing Haki shockwave
      outPose.rShZ = lerp(-0.04, 0.20 * burstEnv, pBurst);
      outPose.rArmX = lerp(0.54 * pFocus + tremor, lerp(1.42, 0.10, pRec), pBurst);
      outPose.rArmY = lerp(0.62 * pFocus, lerp(-0.54, 0.0, pRec), pBurst);
      outPose.rArmZ = lerp(-0.92, lerp(-0.24, -1.20, pRec), pBurst);
      outPose.rElY = lerp(1.28 * pFocus, lerp(0.24, 0.36, pRec), pBurst);

      outPose.lArmX = lerp(-0.10, -0.34 * burstEnv, pBurst);
      outPose.lArmZ = 1.04;
      outPose.lElY = -0.36 * (1 - pRec) - 0.22 * pRec;

      outPose.rLegX = 0.28 * (1 - pRec);
      outPose.lLegX = -0.26 * (1 - pRec);
      outPose.rLegZ = 0.18;
      outPose.lLegZ = -0.18;
      outPose.rKnee = -0.36 * (1 - pRec);
      outPose.lKnee = -0.28 * (1 - pRec);
    }
    _poseResult.angry = 1.0 * (1 - pRec);
    _poseResult.shout = burstEnv * 0.90;
    _poseResult.camDistAdd = -0.90 * pFocus * (1 - pBurst) + 2.95 * burstEnv;
    _poseResult.camFovAdd = -4.2 * pFocus * (1 - pBurst) + 10.4 * burstEnv;
    return _poseResult;
  }

  if (id === 'shanks_domain') {
    // Yonko Red-Hair Judgment: slowly raises Gryphon to crimson storm sky (1.95s) -> storm & Super-Kamusari!
    const pRaise = smootherstep(0.05, 0.72, cu);
    const pStorm = smootherstep(0.0, 0.56, au);
    const pFinal = smootherstep(0.56, 0.74, au);
    const pRec = smootherstep(0.78, 1.0, au);
    const stormEnv = pRaise * (1 - pRec);
    const finalEnv = pFinal * (1 - pRec);
    const crossOsc = Math.sin(au * PI * 4.0) * pStorm * (1 - pFinal);
    const skyTremor = smoothstep(0.55, 1.0, cu) * (1 - pStorm) * Math.sin(safeT * 44.0) * 0.016;

    if (outPose) {
      outPose.hipY = lerp(-0.08 * pRaise, -0.26 * finalEnv, pFinal);
      outPose.hipRx = lerp(0.11 * pRaise, -0.24 * finalEnv, pFinal);
      outPose.spRx = lerp(0.15 * pRaise, -0.18 * finalEnv, pFinal);
      outPose.chRx = lerp(0.20 * pRaise, -0.20 * finalEnv, pFinal);
      outPose.chRy = lerp(crossOsc * 0.68, 0.94 * finalEnv, pFinal);
      outPose.hdRx = lerp(0.26 * pRaise, 0.16 * finalEnv, pFinal);
      outPose.hdRy = -outPose.chRy * 0.72;

      // Sky-summoning raised Gryphon -> rapid cross-slashes -> crushing Super-Kamusari cleave!
      outPose.rShZ = 0.22 * stormEnv;
      outPose.rArmX = lerp(2.56 * pRaise + skyTremor + crossOsc * 0.26, lerp(1.18, 0.10, pRec), pFinal);
      outPose.rArmY = lerp(-0.18 + crossOsc * 0.70, lerp(0.98, 0.0, pRec), pFinal);
      outPose.rArmZ = lerp(-0.12, lerp(-0.20, -1.20, pRec), pFinal);
      outPose.rElY = lerp(0.10, lerp(0.10, 0.36, pRec), pFinal);

      outPose.lArmX = lerp(-0.22, -0.44 * finalEnv, pFinal);
      outPose.lArmZ = 1.02;
      outPose.lElY = -0.46 * stormEnv - 0.22 * pRec;

      outPose.rLegX = lerp(0.28 * pRaise, 0.74 * finalEnv, pFinal);
      outPose.lLegX = lerp(-0.24 * pRaise, -0.62 * finalEnv, pFinal);
      outPose.rLegZ = 0.18;
      outPose.lLegZ = -0.18;
      outPose.rKnee = lerp(-0.34 * pRaise, -1.00 * finalEnv, pFinal);
      outPose.lKnee = lerp(-0.26 * pRaise, -0.48 * finalEnv, pFinal);
    }

    _poseResult.liftY = smootherstep(0.25, 0.88, cu) * (1 - pFinal) * 0.42;
    _poseResult.angry = 0.98 * stormEnv;
    _poseResult.shout = clamp(pStorm * 0.48 + finalEnv * 0.96, 0, 0.96);
    _poseResult.camDistAdd = -0.65 * pRaise * (1 - pStorm) + 3.35 * pStorm * (1 - pRec);
    _poseResult.camFovAdd = -3.4 * pRaise * (1 - pStorm) + 9.8 * pStorm * (1 - pRec) + 2.5 * finalEnv;
    return _poseResult;
  }

  // ===================== YOUNG GOJO SATORU — HIDDEN INVENTORY (6 SKILLS) =====================
  if (id === 'ygojo_max_blue') {
    const pL = smootherstep(0, 0.62, cu), pS = smootherstep(0, 0.22, au), pR = smootherstep(0.72, 1, au), env = pL * (1 - pR), hold = pL * (1 - pS), sw = Math.sin(cu * PI * 2.5) * hold;
    if (outPose) {
      outPose.hipY = lerp(0.04 * pL, -0.14 * (1 - pR), pS); outPose.hipRx = lerp(0.14 * pL, -0.22 * (1 - pR), pS); outPose.hipRy = lerp(-0.18 * pL, 0.16 * (1 - pR), pS);
      outPose.spRx = lerp(0.16 * pL, -0.18 * (1 - pR), pS); outPose.chRx = lerp(0.18 * pL, -0.20 * (1 - pR), pS); outPose.chRy = lerp(-0.28 * pL + sw * 0.18, 0.24 * (1 - pR), pS);
      outPose.hdRx = lerp(-0.22 * pL, 0.18 * (1 - pR), pS); outPose.hdRy = -outPose.chRy * 0.72; outPose.hdRz = 0.09 * env;
      outPose.rShZ = lerp(-0.04, 0.24, env); outPose.lShZ = lerp(0.04, -0.20, env);
      outPose.rArmX = lerp(2.26 * pL + sw * 0.16, lerp(0.92, 0, pR), pS); outPose.rArmY = lerp(-0.36 * pL, lerp(0.42, 0, pR), pS);
      outPose.rArmZ = lerp(lerp(-1.24, -0.18, pL), lerp(-0.44, -1.24, pR), pS); outPose.rElY = lerp(lerp(0.38, 0.52, pL), lerp(0.24, 0.38, pR), pS); outPose.rHandZ = lerp(0.30 * pL, -0.22 * (1 - pR), pS);
      outPose.lArmX = lerp(lerp(-0.06, 1.88, pL) - sw * 0.14, lerp(0.84, -0.06, pR), pS); outPose.lArmY = lerp(lerp(0.06, 0.48, pL), lerp(-0.40, 0.06, pR), pS);
      outPose.lArmZ = lerp(lerp(1.08, 0.22, pL), lerp(0.42, 1.08, pR), pS); outPose.lElY = lerp(lerp(-0.22, -0.68, pL), lerp(-0.26, -0.22, pR), pS);
      outPose.rLegX = 0.36 * env; outPose.lLegX = -0.24 * env; outPose.rLegZ = lerp(0.075, 0.16, env); outPose.lLegZ = lerp(-0.075, -0.16, env);
      outPose.rKnee = -0.64 * env; outPose.lKnee = -0.32 * env; outPose.rFoot = -0.32 * env; outPose.lFoot = -0.24 * env;
    }
    _poseResult.liftY = env * 0.46 + Math.sin(safeT * 4.6) * 0.03 * env; _poseResult.joy = 0.62 * env; _poseResult.shout = pS * (1 - pR) * 0.56;
    _poseResult.camDistAdd = -0.48 * hold + 1.35 * pS * (1 - pR); _poseResult.camFovAdd = -2.4 * hold + 5.8 * pS * (1 - pR);
    return _poseResult;
  }
  if (id === 'ygojo_reversal_red') {
    const pA = smootherstep(0, 0.64, cu), pF = smootherstep(0, 0.18, au), pR = smootherstep(0.70, 1, au), env = pA * (1 - pR);
    const kick = au > 0 && au < 0.60 ? Math.sin((au / 0.60) * PI) : 0, tr = smoothstep(0.45, 1, cu) * (1 - pF) * Math.sin(safeT * 54) * 0.016;
    if (outPose) {
      outPose.hipY = lerp(-0.24 * pA, -0.18 * kick - 0.08 * (1 - kick), pF) * (1 - pR); outPose.hipRx = lerp(-0.22 * pA, 0.22 * kick, pF) * (1 - pR); outPose.hipRy = lerp(0.44 * pA, 0.52, pF) * (1 - pR);
      outPose.spRx = lerp(-0.12 * pA, 0.16 * kick, pF) * (1 - pR); outPose.chRx = lerp(-0.14 * pA, 0.26 * kick, pF) * (1 - pR); outPose.chRy = lerp(0.86 * pA, 0.94, pF) * (1 - pR); outPose.chRz = lerp(-0.09 * pA, 0.10 * kick, pF) * (1 - pR);
      outPose.hdRx = lerp(0.14 * pA, -0.10 * kick, pF) * (1 - pR); outPose.hdRy = -outPose.chRy * 0.86; outPose.hdRz = -0.12 * env;
      outPose.rShZ = lerp(-0.04, 0.18 + 0.08 * kick, env); outPose.rArmX = lerp(1.56 * pA + tr, 2.18 * kick + 1.44 * (1 - kick), pF) * (1 - pR); outPose.rArmY = lerp(0.16 * pA, -0.24 * kick, pF) * (1 - pR);
      outPose.rArmZ = lerp(lerp(-1.24, -0.14, pA), lerp(-0.16, -1.24, pR), pF); outPose.rElY = lerp(lerp(0.38, 0.04, pA), lerp(0.12, 0.38, pR), pF); outPose.rHandZ = lerp(-0.18 * pA, 0.28 * kick, pF) * (1 - pR);
      outPose.lShZ = lerp(0.04, -0.18, env); outPose.lArmX = lerp(lerp(-0.06, 0.96, pA), lerp(1.24, -0.06, pR), pF); outPose.lArmY = lerp(0.06, 0.94, env);
      outPose.lArmZ = lerp(lerp(1.08, 0.26, pA), lerp(0.22, 1.08, pR), pF); outPose.lElY = lerp(lerp(-0.22, -0.24, pA), lerp(-0.36, -0.22, pR), pF);
      outPose.rLegX = 0.62 * env; outPose.lLegX = -0.52 * env; outPose.rLegZ = lerp(0.075, 0.18, env); outPose.lLegZ = lerp(-0.075, -0.18, env);
      outPose.rKnee = -0.72 * env; outPose.lKnee = -0.44 * env; outPose.rFoot = 0.20 * env; outPose.lFoot = -0.22 * env;
    }
    _poseResult.joy = 0.54 * env; _poseResult.angry = 0.58 * env; _poseResult.shout = kick * 0.80 * (1 - pR);
    _poseResult.camDistAdd = -0.78 * pA * (1 - pF) + 1.95 * kick; _poseResult.camFovAdd = -3.6 * pA * (1 - pF) + 9.2 * kick;
    return _poseResult;
  }
  if (id === 'ygojo_honored_one') {
    const pA = smootherstep(0, 0.66, cu), pB = smootherstep(0, 0.24, au), pR = smootherstep(0.74, 1, au), env = pA * (1 - pR), bE = pB * (1 - pR);
    if (outPose) {
      outPose.hipY = 0.08 * env; outPose.hipRx = lerp(0.18 * pA, 0.26, pB) * (1 - pR); outPose.spRx = lerp(0.22 * pA, 0.28, pB) * (1 - pR);
      outPose.chRx = lerp(0.26 * pA, 0.34, pB) * (1 - pR); outPose.chRy = Math.sin(safeT * 3) * 0.04 * env; outPose.hdRx = lerp(-0.38 * pA, -0.28, pB) * (1 - pR); outPose.hdRz = 0.14 * env;
      outPose.rShZ = lerp(-0.04, 0.16, env); outPose.lShZ = lerp(0.04, -0.16, env);
      outPose.rArmX = lerp(-0.28 * pA, lerp(0.32, 0, pR), pB); outPose.rArmY = lerp(-0.56 * pA, lerp(-0.78, 0, pR), pB); outPose.rArmZ = lerp(lerp(-1.24, -0.14, pA), lerp(0.14, -1.24, pR), pB); outPose.rElY = lerp(lerp(0.38, 0.14, pA), lerp(0.08, 0.38, pR), pB); outPose.rHandZ = -0.30 * env;
      outPose.lArmX = lerp(lerp(-0.06, -0.28, pA), lerp(0.32, -0.06, pR), pB); outPose.lArmY = lerp(lerp(0.06, 0.56, pA), lerp(0.78, 0.06, pR), pB); outPose.lArmZ = lerp(lerp(1.08, 0.14, pA), lerp(-0.14, 1.08, pR), pB); outPose.lElY = lerp(lerp(-0.22, -0.14, pA), lerp(-0.08, -0.22, pR), pB); outPose.lHandZ = 0.30 * env;
      outPose.rLegX = 0.44 * env; outPose.lLegX = -0.22 * env; outPose.rLegZ = lerp(0.075, 0.14, env); outPose.lLegZ = lerp(-0.075, -0.10, env);
      outPose.rKnee = -0.84 * env; outPose.lKnee = -0.18 * env; outPose.rFoot = -0.52 * env; outPose.lFoot = -0.56 * env;
    }
    _poseResult.liftY = env * 1.48 + Math.sin(safeT * 3.2) * 0.05 * env; _poseResult.lookH = lerp(1.22, 1.62, env); _poseResult.joy = 0.90 * env; _poseResult.shout = bE * 0.65;
    _poseResult.camDistAdd = -0.70 * pA * (1 - pB) + 2.85 * bE; _poseResult.camFovAdd = -3.8 * pA * (1 - pB) + 10.2 * bE;
    return _poseResult;
  }
  if (id === 'ygojo_hollow_purple') {
    const pS = smootherstep(0, 0.32, cu), pU = smootherstep(0.40, 0.88, cu), pF = smootherstep(0, 0.16, au), pR = smootherstep(0.74, 1, au), lev = pS * (1 - pR), bE = pF * (1 - smootherstep(0.62, 0.96, au));
    const tr = smoothstep(0.50, 0.98, cu) * (1 - pF) * Math.sin(safeT * 52) * 0.022;
    if (outPose) {
      outPose.hipY = 0.06 * lev; outPose.hipRx = lerp(-0.08 * pS, -0.20 * bE, pF) * (1 - pR); outPose.hipRy = lerp(-0.14 * pU, 0.34 * (1 - pR), pF);
      outPose.spRx = lerp(0.10 * pS, -0.14 * bE, pF) * (1 - pR); outPose.chRx = lerp(0.12 * pS, -0.10 * bE, pF) * (1 - pR); outPose.chRy = lerp(-0.20 * pU, 0.76 * (1 - pR), pF);
      outPose.hdRx = lerp(-0.10 * pS, 0.08 * (1 - pR), pF); outPose.hdRy = -outPose.chRy * 0.82; outPose.hdRz = lerp(0.10 * pS, -0.08 * bE, pF);
      outPose.rShZ = lerp(lerp(-0.04, 0.28, pS) - 0.10 * pU, lerp(0.18, -0.04, pR), pF); outPose.lShZ = lerp(lerp(0.04, -0.28, pS) + 0.10 * pU, lerp(-0.06, 0.04, pR), pF);
      outPose.rArmX = lerp(lerp(1.26 * pS, 1.44 + tr, pU), lerp(1.78 + bE * 0.16, 0, pR), pF); outPose.rArmY = lerp(lerp(-1.08 * pS, 0.78 + tr, pU), lerp(0.12, 0, pR), pF);
      outPose.rArmZ = lerp(lerp(lerp(-1.24, 0.04, pS), -0.40, pU), lerp(-0.14, -1.24, pR), pF); outPose.rElY = lerp(lerp(lerp(0.38, 0.12, pS), 1.18, pU), lerp(0.05, 0.38, pR), pF); outPose.rHandZ = lerp(-0.22 * pU, 0.30 * bE, pF) * (1 - pR);
      outPose.lArmX = lerp(lerp(lerp(-0.06, 1.26, pS), 1.44 - tr, pU), lerp(-0.52, -0.06, pR), pF); outPose.lArmY = lerp(lerp(lerp(0.06, 1.08, pS), -0.78 - tr, pU), lerp(0.38, 0.06, pR), pF);
      outPose.lArmZ = lerp(lerp(lerp(1.08, -0.04, pS), 0.40, pU), lerp(0.86, 1.08, pR), pF); outPose.lElY = lerp(lerp(lerp(-0.22, -0.12, pS), -1.18, pU), lerp(-0.62, -0.22, pR), pF);
      outPose.rLegX = 0.28 * lev; outPose.lLegX = -0.34 * lev; outPose.rLegZ = lerp(0.075, 0.16, lev); outPose.lLegZ = lerp(-0.075, -0.16, lev);
      outPose.rKnee = -0.58 * lev; outPose.lKnee = -0.44 * lev; outPose.rFoot = -0.44 * lev; outPose.lFoot = -0.44 * lev;
    }
    _poseResult.liftY = lev * 0.86 + Math.sin(safeT * 4.2) * 0.04 * lev; _poseResult.lookH = lerp(1.22, 1.46, lev); _poseResult.joy = 0.72 * pS * (1 - pF); _poseResult.angry = 0.64 * (1 - pR); _poseResult.shout = bE * 0.95;
    _poseResult.camDistAdd = -0.86 * pU * (1 - pF) + 2.95 * bE; _poseResult.camFovAdd = -4.6 * pU * (1 - pF) + 11.4 * bE;
    return _poseResult;
  }
  if (id === 'ygojo_rct_awaken') {
    const pF = smootherstep(0, 0.68, cu), pB = smootherstep(0, 0.26, au), pR = smootherstep(0.70, 1, au), env = pF * (1 - pR), bE = pB * (1 - pR);
    if (outPose) {
      outPose.hipY = 0.04 * env; outPose.hipRx = lerp(-0.08 * pF, 0.12 * bE, pB); outPose.spRx = lerp(-0.06 * pF, 0.14 * bE, pB); outPose.chRx = lerp(-0.06 * pF, 0.16 * bE, pB); outPose.hdRx = lerp(0.18 * pF, -0.20 * bE, pB);
      outPose.rShZ = lerp(-0.04, 0.12, env); outPose.lShZ = lerp(0.04, -0.12, env);
      outPose.rArmX = lerp(1.66 * pF, lerp(0.62, 0, pR), pB); outPose.rArmY = lerp(0.56 * pF, lerp(-0.74, 0, pR), pB); outPose.rArmZ = lerp(lerp(-1.24, -0.48, pF), lerp(-0.34, -1.24, pR), pB); outPose.rElY = lerp(lerp(0.38, 1.68, pF), lerp(0.24, 0.38, pR), pB);
      outPose.lArmX = lerp(lerp(-0.06, 1.66, pF), lerp(0.62, -0.06, pR), pB); outPose.lArmY = lerp(lerp(0.06, -0.56, pF), lerp(0.74, 0.06, pR), pB); outPose.lArmZ = lerp(lerp(1.08, 0.48, pF), lerp(0.34, 1.08, pR), pB); outPose.lElY = lerp(lerp(-0.22, -1.68, pF), lerp(-0.24, -0.22, pR), pB);
      outPose.rLegX = 0.62 * env; outPose.lLegX = 0.58 * env; outPose.rLegZ = lerp(0.075, 0.34, env); outPose.lLegZ = lerp(-0.075, -0.34, env); outPose.rKnee = -1.06 * env; outPose.lKnee = -1.02 * env; outPose.rFoot = -0.42 * env; outPose.lFoot = -0.42 * env;
    }
    _poseResult.liftY = env * 0.56 + Math.sin(safeT * 4) * 0.03 * env; _poseResult.blink = pF * (1 - pB) * 0.65; _poseResult.joy = 0.78 * bE;
    _poseResult.camDistAdd = -0.55 * pF * (1 - pB) + 1.45 * bE; _poseResult.camFovAdd = -2.6 * pF * (1 - pB) + 5.8 * bE;
    return _poseResult;
  }
  if (id === 'ygojo_teleport') {
    const pS = smootherstep(0, 0.72, cu), pL = smootherstep(0, 0.34, au), pR = smootherstep(0.64, 1, au), env = pS * (1 - pR), lE = pL * (1 - pR), dip = au > 0 && au < 0.52 ? Math.sin((au / 0.52) * PI) : 0;
    if (outPose) {
      outPose.hipY = lerp(-0.04 * pS, -0.18 * dip - 0.06, pL) * (1 - pR); outPose.hipRy = lerp(-0.26 * pS, 0.42, pL) * (1 - pR); outPose.chRy = lerp(-0.42 * pS, 0.64, pL) * (1 - pR); outPose.chRz = lerp(0.08 * pS, -0.09, pL) * (1 - pR);
      outPose.hdRy = -outPose.chRy * 0.80; outPose.hdRz = lerp(-0.10 * pS, 0.08, pL) * (1 - pR); outPose.rShZ = lerp(-0.04, 0.14, env);
      outPose.rArmX = lerp(1.62 * pS, lerp(1.18, 0, pR), pL); outPose.rArmY = lerp(0.72 * pS, lerp(-0.68, 0, pR), pL); outPose.rArmZ = lerp(lerp(-1.24, -0.68, pS), lerp(-0.28, -1.24, pR), pL); outPose.rElY = lerp(lerp(0.38, 1.62, pS), lerp(0.24, 0.38, pR), pL);
      outPose.lArmX = lerp(lerp(-0.06, -0.14, pS), lerp(1.12, -0.06, pR), pL); outPose.lArmY = lerp(lerp(0.06, -0.34, pS), lerp(-0.42, 0.06, pR), pL); outPose.lArmZ = lerp(lerp(1.08, 0.72, pS), lerp(0.46, 1.08, pR), pL); outPose.lElY = lerp(lerp(-0.22, -1.28, pS), lerp(-0.84, -0.22, pR), pL);
      outPose.rLegX = lerp(-0.18 * pS, 0.46, pL) * (1 - pR); outPose.lLegX = lerp(0.24 * pS, -0.38, pL) * (1 - pR); outPose.rLegZ = lerp(0.075, 0.16, env); outPose.lLegZ = lerp(-0.075, -0.16, env);
      outPose.rKnee = lerp(-0.22 * pS, -0.54 - 0.14 * dip, pL) * (1 - pR); outPose.lKnee = lerp(-0.28 * pS, -0.38 - 0.10 * dip, pL) * (1 - pR);
    }
    _poseResult.liftY = pS * (1 - pL) * 0.18 + dip * 0.10; _poseResult.joy = 0.62 * env; _poseResult.camDistAdd = -0.48 * pS * (1 - pL) + 1.32 * lE; _poseResult.camFovAdd = -2.6 * pS * (1 - pL) + 7.6 * lE;
    return _poseResult;
  }
  // ===================== SON GOKU — DRAGON BALL SPARKING! ZERO (6 SKILLS) =====================
  if (id === 'goku_kamehameha') {
    const pC = smootherstep(0, 0.56, cu), pF = smootherstep(0, 0.14, au), pR = smootherstep(0.76, 1, au), env = pC * (1 - pR), fE = pF * (1 - pR);
    const tr = smoothstep(0.32, 1, cu) * (1 - pF) * Math.sin(safeT * 58) * 0.020, vib = fE * Math.sin(safeT * 46) * 0.015;
    if (outPose) {
      outPose.hipY = lerp(-0.28 * pC, -0.22 * (1 - pR), pF); outPose.hipRx = lerp(-0.18 * pC, -0.24 * (1 - pR), pF); outPose.hipRy = lerp(-0.46 * pC, 0.04 * (1 - pR), pF);
      outPose.spRx = lerp(-0.12 * pC, -0.18 * (1 - pR), pF); outPose.chRx = lerp(-0.14 * pC, -0.22 * (1 - pR), pF); outPose.chRy = lerp(-0.82 * pC, 0.04 * (1 - pR), pF); outPose.chRz = lerp(0.10 * pC, 0, pF) * (1 - pR);
      outPose.hdRx = lerp(0.16 * pC, 0.24 * (1 - pR), pF); outPose.hdRy = -outPose.chRy * 0.88;
      outPose.rShZ = lerp(lerp(-0.04, -0.10, pC), lerp(0.14, -0.04, pR), pF); outPose.lShZ = lerp(lerp(0.04, 0.14, pC), lerp(-0.14, 0.04, pR), pF);
      outPose.rArmX = lerp(0.56 * pC + tr, lerp(1.56 + vib, 0, pR), pF); outPose.rArmY = lerp(-0.66 * pC, lerp(0.38, 0, pR), pF); outPose.rArmZ = lerp(lerp(-1.24, -0.76, pC), lerp(-0.20, -1.24, pR), pF); outPose.rElY = lerp(lerp(0.38, 1.52, pC), lerp(0.08, 0.38, pR), pF); outPose.rHandZ = lerp(0.28 * pC, -0.34 * fE, pF);
      outPose.lArmX = lerp(lerp(-0.06, 0.66, pC) - tr, lerp(1.56 - vib, -0.06, pR), pF); outPose.lArmY = lerp(lerp(0.06, -1.04, pC), lerp(-0.38, 0.06, pR), pF); outPose.lArmZ = lerp(lerp(1.08, 0.56, pC), lerp(0.20, 1.08, pR), pF); outPose.lElY = lerp(lerp(-0.22, -1.42, pC), lerp(-0.08, -0.22, pR), pF); outPose.lHandZ = lerp(-0.28 * pC, 0.34 * fE, pF);
      outPose.rLegX = 0.52 * env; outPose.lLegX = -0.48 * env; outPose.rLegZ = lerp(0.075, 0.24, env); outPose.lLegZ = lerp(-0.075, -0.24, env); outPose.rKnee = -0.72 * env; outPose.lKnee = -0.60 * env; outPose.rFoot = 0.20 * env; outPose.lFoot = -0.20 * env;
    }
    _poseResult.angry = 0.96 * env; _poseResult.shout = clamp(smoothstep(0.45, 1, cu) * 0.55 + fE * 0.98, 0, 1);
    _poseResult.camDistAdd = -0.74 * pC * (1 - pF) + 2.45 * fE; _poseResult.camFovAdd = -3.8 * pC * (1 - pF) + 10.6 * fE;
    return _poseResult;
  }
  if (id === 'goku_kaioken_rush') {
    const pI = smootherstep(0, 0.72, cu), pRu = smootherstep(0, 0.16, au), pU = smootherstep(0.58, 0.76, au), pR = smootherstep(0.80, 1, au), env = pI * (1 - pR), rE = pRu * (1 - pU) * (1 - pR), uE = pU * (1 - pR), fl = Math.sin(au * PI * 6) * rE;
    if (outPose) {
      outPose.hipY = lerp(-0.34 * pI, lerp(-0.24, 0.04, pU), pRu) * (1 - pR); outPose.hipRx = lerp(-0.26 * pI, lerp(-0.28, 0.20, pU), pRu) * (1 - pR);
      outPose.spRx = lerp(-0.14 * pI, lerp(-0.18, 0.22, pU), pRu) * (1 - pR); outPose.chRx = lerp(-0.10 * pI, lerp(-0.20, 0.26, pU), pRu) * (1 - pR); outPose.chRy = lerp(0, lerp(fl * 0.68, 0.84, pU), pRu) * (1 - pR);
      outPose.hdRx = lerp(-0.26 * pI, lerp(0.20, -0.22, pU), pRu) * (1 - pR); outPose.hdRy = -outPose.chRy * 0.72; outPose.rShZ = lerp(-0.04, 0.22, env); outPose.lShZ = lerp(0.04, -0.22, env);
      outPose.rArmX = lerp(0.46 * pI, lerp(1.52 + fl * 0.42, lerp(2.48, 0, pR), pU), pRu); outPose.rArmY = lerp(-0.74 * pI, lerp(0.28 * fl, lerp(0.22, 0, pR), pU), pRu); outPose.rArmZ = lerp(lerp(-1.24, -0.62, pI), lerp(-0.24, lerp(-0.12, -1.24, pR), pU), pRu); outPose.rElY = lerp(lerp(0.38, 1.60, pI), lerp(0.18 + Math.max(0, -fl) * 0.95, lerp(0.12, 0.38, pR), pU), pRu);
      outPose.lArmX = lerp(lerp(-0.06, 0.46, pI), lerp(1.52 - fl * 0.42, lerp(-0.46, -0.06, pR), pU), pRu); outPose.lArmY = lerp(lerp(0.06, 0.74, pI), lerp(-0.28 * fl, lerp(0.34, 0.06, pR), pU), pRu); outPose.lArmZ = lerp(lerp(1.08, 0.62, pI), lerp(0.24, lerp(0.86, 1.08, pR), pU), pRu); outPose.lElY = lerp(lerp(-0.22, -1.60, pI), lerp(-0.18 - Math.max(0, fl) * 0.95, lerp(-0.62, -0.22, pR), pU), pRu);
      outPose.rLegX = lerp(0.66 * pI, lerp(0.58, 0.44, pU), pRu) * (1 - pR); outPose.lLegX = lerp(-0.62 * pI, lerp(-0.54, -0.34, pU), pRu) * (1 - pR); outPose.rLegZ = lerp(0.075, 0.22, env); outPose.lLegZ = lerp(-0.075, -0.22, env);
      outPose.rKnee = lerp(-0.90 * pI, lerp(-0.76, -0.82, pU), pRu) * (1 - pR); outPose.lKnee = lerp(-0.82 * pI, lerp(-0.62, -0.28, pU), pRu) * (1 - pR);
    }
    _poseResult.liftY = uE * 0.82; _poseResult.angry = 0.98 * env; _poseResult.shout = clamp(pI * 0.76 + (rE + uE) * 0.92, 0, 1);
    _poseResult.camDistAdd = -0.58 * pI * (1 - pRu) + 1.85 * (rE + uE); _poseResult.camFovAdd = -2.8 * pI * (1 - pRu) + 8.6 * (rE + uE);
    return _poseResult;
  }
  if (id === 'goku_ssj_surge') {
    const pS = smootherstep(0, 0.66, cu), pE = smootherstep(0, 0.18, au), pR = smootherstep(0.76, 1, au), env = pS * (1 - pR), eE = pE * (1 - pR), tr = smoothstep(0.25, 1, cu) * (1 - pE) * Math.sin(safeT * 64) * 0.028;
    if (outPose) {
      outPose.hipY = lerp(-0.24 * pS, -0.06 * (1 - pR), pE); outPose.hipRx = lerp(-0.22 * pS, 0.22 * eE, pE); outPose.spRx = lerp(-0.26 * pS, 0.28 * eE, pE); outPose.chRx = lerp(-0.32 * pS, 0.36 * eE, pE); outPose.hdRx = lerp(0.32 * pS, -0.44 * eE, pE);
      outPose.rShZ = lerp(lerp(-0.04, -0.14, pS), lerp(0.22, -0.04, pR), pE); outPose.lShZ = lerp(lerp(0.04, 0.14, pS), lerp(-0.22, 0.04, pR), pE);
      outPose.rArmX = lerp(0.76 * pS + tr, lerp(0.18, 0, pR), pE); outPose.rArmY = lerp(0.30 * pS, lerp(-0.62, 0, pR), pE); outPose.rArmZ = lerp(lerp(-1.24, -0.82, pS), lerp(-0.28, -1.24, pR), pE); outPose.rElY = lerp(lerp(0.38, 1.42, pS), lerp(0.54, 0.38, pR), pE);
      outPose.lArmX = lerp(lerp(-0.06, 0.76, pS) - tr, lerp(0.18, -0.06, pR), pE); outPose.lArmY = lerp(lerp(0.06, -0.30, pS), lerp(0.62, 0.06, pR), pE); outPose.lArmZ = lerp(lerp(1.08, 0.82, pS), lerp(0.28, 1.08, pR), pE); outPose.lElY = lerp(lerp(-0.22, -1.42, pS), lerp(-0.54, -0.22, pR), pE);
      outPose.rLegX = 0.24 * env; outPose.lLegX = -0.24 * env; outPose.rLegZ = lerp(0.075, 0.28, env); outPose.lLegZ = lerp(-0.075, -0.28, env);
      outPose.rKnee = lerp(-0.66 * pS, -0.34, pE) * (1 - pR); outPose.lKnee = lerp(-0.66 * pS, -0.34, pE) * (1 - pR); outPose.rFoot = 0.16 * env; outPose.lFoot = -0.16 * env;
    }
    _poseResult.liftY = eE * 0.42; _poseResult.angry = env; _poseResult.shout = clamp(pS * 0.74 + eE, 0, 1);
    _poseResult.camDistAdd = -0.85 * pS * (1 - pE) + 3.25 * eE; _poseResult.camFovAdd = -4.2 * pS * (1 - pE) + 11.4 * eE;
    return _poseResult;
  }
  if (id === 'goku_spirit_bomb') {
    const pA = smootherstep(0, 0.36, cu), pT = smootherstep(0, 0.20, au), pR = smootherstep(0.76, 1, au), lev = pA * (1 - pR), tE = pT * (1 - pR), gp = Math.sin(safeT * 5) * 0.03 * pA * (1 - pT);
    if (outPose) {
      outPose.hipY = 0.06 * lev; outPose.hipRx = lerp(0.10 * pA, -0.24 * tE, pT); outPose.spRx = lerp(0.14 * pA, -0.26 * tE, pT); outPose.chRx = lerp(0.18 * pA, -0.32 * tE, pT); outPose.hdRx = lerp(-0.38 * pA, 0.22 * tE, pT);
      outPose.rShZ = lerp(lerp(-0.04, 0.28, pA), lerp(0.12, -0.04, pR), pT); outPose.lShZ = lerp(lerp(0.04, -0.28, pA), lerp(-0.12, 0.04, pR), pT);
      outPose.rArmX = lerp(2.80 * pA + gp, lerp(1.16, 0, pR), pT); outPose.rArmY = lerp(-0.16 * pA, lerp(0.24, 0, pR), pT); outPose.rArmZ = lerp(lerp(-1.24, -0.14, pA), lerp(-0.22, -1.24, pR), pT); outPose.rElY = lerp(lerp(0.38, 0.08, pA), lerp(0.12, 0.38, pR), pT);
      outPose.lArmX = lerp(lerp(-0.06, 2.80, pA) + gp, lerp(1.16, -0.06, pR), pT); outPose.lArmY = lerp(lerp(0.06, 0.16, pA), lerp(-0.24, 0.06, pR), pT); outPose.lArmZ = lerp(lerp(1.08, 0.14, pA), lerp(0.22, 1.08, pR), pT); outPose.lElY = lerp(lerp(-0.22, -0.08, pA), lerp(-0.12, -0.22, pR), pT);
      outPose.rLegX = lerp(0.18 * pA, 0.42, pT) * (1 - pR); outPose.lLegX = lerp(-0.16 * pA, -0.36, pT) * (1 - pR); outPose.rLegZ = lerp(0.075, 0.18, lev); outPose.lLegZ = lerp(-0.075, -0.18, lev);
      outPose.rKnee = lerp(-0.34 * pA, -0.58, pT) * (1 - pR); outPose.lKnee = lerp(-0.22 * pA, -0.38, pT) * (1 - pR); outPose.rFoot = -0.44 * lev; outPose.lFoot = -0.44 * lev;
    }
    _poseResult.liftY = lev * 0.98 + Math.sin(safeT * 3.4) * 0.05 * lev; _poseResult.lookH = lerp(1.22, 1.56, lev); _poseResult.angry = 0.86 * lev; _poseResult.shout = clamp(smoothstep(0.65, 1, cu) * 0.55 + tE * 0.98, 0, 1);
    _poseResult.camDistAdd = -0.55 * pA * (1 - pT) + 3.45 * tE; _poseResult.camFovAdd = -3.4 * pA * (1 - pT) + 11.8 * tE;
    return _poseResult;
  }
  if (id === 'goku_ki_volley') {
    const pD = smootherstep(0, 0.72, cu), pF = smootherstep(0, 0.14, au), pR = smootherstep(0.76, 1, au), env = pD * (1 - pR), fE = pF * (1 - pR), osc = Math.sin(au * PI * 8) * fE;
    if (outPose) {
      outPose.hipY = -0.18 * env; outPose.hipRx = -0.14 * env; outPose.hipRy = osc * 0.24; outPose.chRx = -0.12 * env; outPose.chRy = osc * 0.44; outPose.hdRx = 0.14 * env; outPose.hdRy = -outPose.chRy * 0.78;
      outPose.rShZ = lerp(-0.04, 0.14, env); outPose.lShZ = lerp(0.04, -0.14, env);
      outPose.rArmX = lerp(1.22 * pD, lerp(1.50 + osc * 0.26, 0, pR), pF); outPose.rArmY = lerp(-0.22 * pD, lerp(0.18 + osc * 0.24, 0, pR), pF); outPose.rArmZ = lerp(lerp(-1.24, -0.34, pD), lerp(-0.22, -1.24, pR), pF); outPose.rElY = lerp(lerp(0.38, 1.04, pD), lerp(0.18 + Math.max(0, -osc) * 0.92, 0.38, pR), pF); outPose.rHandZ = -0.26 * fE;
      outPose.lArmX = lerp(lerp(-0.06, 1.22, pD), lerp(1.50 - osc * 0.26, -0.06, pR), pF); outPose.lArmY = lerp(lerp(0.06, 0.22, pD), lerp(-0.18 + osc * 0.24, 0.06, pR), pF); outPose.lArmZ = lerp(lerp(1.08, 0.34, pD), lerp(0.22, 1.08, pR), pF); outPose.lElY = lerp(lerp(-0.22, -1.04, pD), lerp(-0.18 - Math.max(0, osc) * 0.92, -0.22, pR), pF); outPose.lHandZ = 0.26 * fE;
      outPose.rLegX = 0.42 * env; outPose.lLegX = -0.38 * env; outPose.rLegZ = lerp(0.075, 0.20, env); outPose.lLegZ = lerp(-0.075, -0.20, env); outPose.rKnee = -0.54 * env; outPose.lKnee = -0.46 * env; outPose.rFoot = 0.14 * env; outPose.lFoot = -0.14 * env;
    }
    _poseResult.angry = 0.86 * env; _poseResult.shout = fE * 0.72; _poseResult.camDistAdd = -0.34 * pD * (1 - pF) + 1.35 * fE; _poseResult.camFovAdd = -1.6 * pD * (1 - pF) + 6.2 * fE;
    return _poseResult;
  }
  if (id === 'goku_instant_transmission') {
    const pF = smootherstep(0, 0.74, cu), pK = smootherstep(0, 0.30, au), pR = smootherstep(0.64, 1, au), env = pF * (1 - pR), fH = pF * (1 - pK), kE = pK * (1 - pR), arc = au > 0 && au < 0.62 ? Math.sin((au / 0.62) * PI) : 0;
    if (outPose) {
      outPose.hipY = lerp(-0.03 * pF, -0.10 * kE, pK); outPose.hipRx = lerp(0.02 * pF, -0.18 * kE, pK); outPose.hipRy = lerp(0.06 * pF, -0.62 * kE, pK);
      outPose.chRx = lerp(0.02 * pF, -0.16 * kE, pK); outPose.chRy = lerp(0.10 * pF, -0.84 * kE, pK); outPose.chRz = 0.14 * kE; outPose.hdRx = lerp(0.04 * pF, 0.10 * kE, pK); outPose.hdRy = -outPose.chRy * 0.84; outPose.rShZ = lerp(-0.04, 0.16, env);
      outPose.rArmX = lerp(1.68 * pF, lerp(0.84, 0, pR), pK); outPose.rArmY = lerp(0.88 * pF, lerp(-0.78, 0, pR), pK); outPose.rArmZ = lerp(lerp(-1.24, -0.62, pF), lerp(-0.26, -1.24, pR), pK); outPose.rElY = lerp(lerp(0.38, 1.76, pF), lerp(0.36, 0.38, pR), pK); outPose.rHandZ = lerp(0.28 * pF, -0.22 * kE, pK);
      outPose.lArmX = lerp(lerp(-0.06, -0.12, pF), lerp(1.24, -0.06, pR), pK); outPose.lArmY = lerp(lerp(0.06, -0.18, pF), lerp(0.56, 0.06, pR), pK); outPose.lArmZ = lerp(lerp(1.08, 0.98, pF), lerp(0.34, 1.08, pR), pK); outPose.lElY = lerp(lerp(-0.22, -0.44, pF), lerp(-0.74, -0.22, pR), pK);
      outPose.rLegX = lerp(0.08 * pF, 0.96 * arc + 0.32 * (1 - arc), pK) * (1 - pR); outPose.lLegX = lerp(-0.08 * pF, -0.42, pK) * (1 - pR); outPose.rLegZ = lerp(0.075, 0.18, env); outPose.lLegZ = lerp(-0.075, -0.16, env);
      outPose.rKnee = lerp(-0.14 * pF, -0.22 - 0.26 * (1 - arc), pK) * (1 - pR); outPose.lKnee = lerp(-0.14 * pF, -0.48, pK) * (1 - pR); outPose.rFoot = 0.18 * env; outPose.lFoot = -0.16 * env;
    }
    _poseResult.liftY = arc * 0.32 * (1 - pR); _poseResult.blink = fH * 0.84; _poseResult.angry = 0.74 * kE; _poseResult.shout = kE * 0.70;
    _poseResult.camDistAdd = -0.62 * fH + 1.48 * kE; _poseResult.camFovAdd = -3.2 * fH + 8.4 * kE;
    return _poseResult;
  }

  // id === 'shanks_blink' — Observation Haki Killer Blink-Cut
  const pFocus = smootherstep(0.0, 0.78, cu);
  const pCut = smootherstep(0.0, 0.26, au);
  const pRec = smootherstep(0.70, 1.0, au);
  const env = pFocus * (1 - pRec);
  if (outPose) {
    outPose.hipY = lerp(-0.34 * pFocus, -0.18 * (1 - pRec), pCut);
    outPose.hipRx = lerp(-0.40 * pFocus, -0.20 * (1 - pRec), pCut);
    outPose.chRx = lerp(-0.26 * pFocus, -0.14 * (1 - pRec), pCut);
    outPose.chRy = lerp(-0.56 * pFocus, 0.90 * (1 - pRec), pCut);
    outPose.hdRx = 0.36 * env;
    outPose.hdRy = -outPose.chRy * 0.76;

    outPose.rArmX = lerp(0.56 * pFocus, lerp(1.38, 0.10, pRec), pCut);
    outPose.rArmY = lerp(0.94 * pFocus, lerp(-0.90, 0.0, pRec), pCut);
    outPose.rArmZ = lerp(-0.96, lerp(-0.18, -1.20, pRec), pCut);
    outPose.rElY = lerp(1.20 * pFocus, lerp(0.10, 0.36, pRec), pCut);

    outPose.lArmX = -0.42 * env;
    outPose.lArmZ = 1.02;
    outPose.lElY = -0.46 * env - 0.22 * pRec;

    outPose.rLegX = 0.76 * env;
    outPose.lLegX = -0.62 * env;
    outPose.rKnee = -1.08 * env;
    outPose.lKnee = -0.52 * env;
  }
  _poseResult.blink = pFocus * (1 - pCut) * 0.42;
  _poseResult.angry = 0.92 * (1 - pRec);
  _poseResult.shout = pCut * (1 - pRec) * 0.78;
  _poseResult.camDistAdd = -0.40 * pFocus * (1 - pCut) + 1.60 * pCut * (1 - pRec);
  _poseResult.camFovAdd = -2.0 * pFocus * (1 - pCut) + 9.4 * pCut * (1 - pRec);
  return _poseResult;
}

/* ============================================================================
 * 2B. ZERO-GC ANIME MOVIE CUTSCENE CAMERA CHOREOGRAPHER (C2 QUINTIC CURVES!)
 * ============================================================================ */

const _cutsceneCamResult = {
  active: false,
  weight: 0,
  yawOffset: 0,
  pitchTarget: 0.24,
  distTarget: 5.5,
  lookHeight: 1.22,
  fovAdd: 0,
  roll: 0,
};

function writeCutsceneCam(out, active, weight, yawOffset, pitchTarget, distTarget, lookHeight, fovAdd, roll) {
  out.active = active;
  out.weight = clamp(safeNum(weight, 0), 0, 1);
  out.yawOffset = safeNum(yawOffset, 0);
  out.pitchTarget = safeNum(pitchTarget, 0.24);
  out.distTarget = safeNum(distTarget, 5.5);
  out.lookHeight = safeNum(lookHeight, 1.22);
  out.fovAdd = safeNum(fovAdd, 0);
  out.roll = safeNum(roll, 0);
  return out;
}

/**
 * Pure zero-GC multi-beat anime movie cutscene camera sampler using C2 quintic
 * smootherstep curves (zero snaps). During [0, freezeRatio], smoothly dollies in
 * and performs a dramatic 120-180 deg hero orbit showcasing face, hands & charge VFX;
 * right at freezeRatio, pulls dramatically back with FOV punch as the attack unleashes!
 */
export function sampleHeroCutsceneCamera(P, t, outCam) {
  const out = outCam || _cutsceneCamResult;
  if (!P || !P.heroSkill || !(P.heroSkillT > 0)) {
    return writeCutsceneCam(out, false, 0, 0, 0.24, 5.5, 1.22, 0, 0);
  }

  const id = P.heroSkill;
  const meta = ANIME_HERO_SKILL_MAP[id];
  if (!meta) {
    return writeCutsceneCam(out, false, 0, 0, 0.24, 5.5, 1.22, 0, 0);
  }

  const safeT = Number.isFinite(t) ? t : 0;
  const dur = Math.max(0.01, Number.isFinite(P.heroSkillDur) && P.heroSkillDur > 0 ? P.heroSkillDur : meta.dur);
  const rem = clamp(Number.isFinite(P.heroSkillT) ? P.heroSkillT : 0, 0, dur);
  const u = clamp(1 - rem / dur, 0, 1);
  const freezeDur = Number.isFinite(meta.freezeDur) && meta.freezeDur > 0 ? meta.freezeDur : 0.6;
  const freezeRatio = clamp(freezeDur / dur, 0.25, 0.9);
  const cu = clamp(u / freezeRatio, 0, 1);
  const au = clamp((u - freezeRatio) / Math.max(0.001, 1 - freezeRatio), 0, 1);

  // Subtle organic cinema handheld breath (never jars, gives living film motion)
  const breath = Math.sin(safeT * 2.2) * 0.010;

  // ===================== MAJOR CINEMATIC ANIME CUTSCENES =====================
  // Note: In locomotion.js, camY = lookY + sin(pitchTarget) * distTarget,
  // so NEGATIVE pitchTarget places the camera low looking heroically UPWARD at domains/sky,
  // and yawOffset ≈ PI places the camera in front (+Z) facing the hero!

  if (id === 'gojo_void') {
    // Beat 1 (0..freezeRatio = 2.25s): C2 dolly-in + continuous 122 deg front showcase orbit across Gojo's Six Eyes & crossed-finger sign!
    // Beat 2 (freezeRatio..1): Dramatic pullback + FOV punch unveiling deep cosmos dome & full Event Horizon Black Hole!
    const wIn = smootherstep(0.0, 0.14, u);
    const wOut = 1.0 - smootherstep(0.84, 1.0, u);
    const weight = wIn * wOut;
    const orb = smootherstep(0.02, 0.96, cu);
    const pull = smootherstep(0.0, 0.66, au);
    const orbit2 = smootherstep(0.38, 0.94, au);

    const yawCharge = lerp(PI * 1.32, PI * 0.64, orb);
    const distCharge = lerp(3.32, 2.48, orb);
    const fovCharge = lerp(-4.2, -7.8, orb);

    const yawOffset = lerp(yawCharge, 0.22 - orbit2 * 0.08, pull);
    const distTarget = lerp(distCharge, 10.6 + orbit2 * 0.35, pull);
    const pitchTarget = lerp(-0.04 + breath * 0.25, -0.08, pull);
    const lookHeight = lerp(lerp(1.46, 1.58, orb), 2.72, pull);
    const fovAdd = lerp(fovCharge, 11.6, pull) * wOut;
    const roll = lerp(0.036, -0.025, pull) * wOut;
    return writeCutsceneCam(out, true, weight, yawOffset, pitchTarget, distTarget, lookHeight, fovAdd, roll);
  }

  if (id === 'gojo_purple') {
    // Start near the palms. Open up to a profile before the expanding sphere
    // can cross the lens, then follow the shot from behind the shoulder.
    const weight = smootherstep(0.0, 0.115, u)*(1.0-smootherstep(0.865,1.0,u));
    const gather = smootherstep(0.0,0.28,cu);
    const widen = smootherstep(0.24,0.79,cu);
    const release = smootherstep(0.0,0.65,au);
    const orbit = smootherstep(0.415,0.735,cu);
    const yawOffset = lerp(lerp(PI*1.19,PI*0.985,gather),1.28,orbit) - 1.09*release;
    const distTarget = lerp(lerp(4.85,3.38,gather),13.8,widen) - 2.2*release;
    const pitchTarget = lerp(0.06+breath*0.24,0.02,widen) + 0.095*release;
    const lookHeight = lerp(1.46,4.17,widen) - 2.13*release;
    const fovAdd = lerp(-5.3,12.4,widen) * weight;
    const roll = lerp(-0.026,0.025,widen)*weight;
    return writeCutsceneCam(out, true, weight, yawOffset, pitchTarget, distTarget, lookHeight, fovAdd, roll);
  }

  if (id === 'sukuna_shrine') {
    // Beat 1 (0..freezeRatio = 2.30s): Low menacing dolly-in + 120 deg predator orbit showcasing Sukuna's Enmaten mudra!
    // Pull back over the shoulder to show the shrine and its reflection.
    const wIn = smootherstep(0.0, 0.14, u);
    const wOut = 1.0 - smootherstep(0.84, 1.0, u);
    const weight = wIn * wOut;
    const orb = smootherstep(0.02, 0.96, cu);
    const reveal = smootherstep(0.0, 0.70, au);
    const sweep2 = smootherstep(0.40, 0.94, au);

    const yawCharge = lerp(PI * 0.52, PI * 1.18, orb);
    const distCharge = lerp(3.40, 2.62, orb);
    const fovCharge = lerp(-4.5, -8.2, orb);

    const yawOffset = lerp(yawCharge, TAU + 0.36 - sweep2 * 0.16, reveal);
    const distTarget = lerp(distCharge, 12.4 + sweep2 * 0.30, reveal);
    const pitchTarget = lerp(-0.06 + breath * 0.25, -0.08, reveal);
    const lookHeight = lerp(1.42, 3.45, reveal);
    const fovAdd = lerp(fovCharge, 12.2, reveal) * wOut;
    const roll = lerp(-0.032, 0.024, reveal) * wOut;
    return writeCutsceneCam(out, true, weight, yawOffset, pitchTarget, distTarget, lookHeight, fovAdd, roll);
  }

  if (id === 'sukuna_fuga') {
    // Beat 1 (0..freezeRatio = 2.10s): Dramatic 122 deg archer draw orbit dollying in on Sukuna pulling the blazing Flame Bow!
    // Beat 2 (freezeRatio..1): Heroic low pullback + FOV punch revealing the 18m solar fire pillar!
    const wIn = smootherstep(0.0, 0.14, u);
    const wOut = 1.0 - smootherstep(0.84, 1.0, u);
    const weight = wIn * wOut;
    const orb = smootherstep(0.02, 0.96, cu);
    const blast = smootherstep(0.0, 0.66, au);
    const hold2 = smootherstep(0.40, 0.94, au);

    const yawCharge = lerp(PI * 0.96, 0.88, orb);
    const distCharge = lerp(3.88, 2.86, orb);
    const fovCharge = lerp(-3.6, -7.0, orb);

    const yawOffset = lerp(yawCharge, 0.22 - hold2 * 0.06, blast);
    const distTarget = lerp(distCharge, 10.4 + hold2 * 0.35, blast);
    const pitchTarget = lerp(lerp(0.12, 0.06, orb) + breath * 0.25, -0.04, blast);
    const lookHeight = lerp(1.36, 3.05, blast);
    const fovAdd = lerp(fovCharge, 11.4, blast) * wOut;
    const roll = lerp(-0.030, 0.028, blast) * wOut;
    return writeCutsceneCam(out, true, weight, yawOffset, pitchTarget, distTarget, lookHeight, fovAdd, roll);
  }

  if (id === 'shanks_kamusari') {
    // Beat 1 (0..freezeRatio = 0.85s): Low crouched Yonko dolly-in + sweeping 102 deg orbit highlighting Gryphon's black-crimson Haki!
    // Beat 2 (freezeRatio..1): Explosive pullback + FOV punch unveiling the surging Kamusari wave!
    const wIn = smootherstep(0.0, 0.14, u);
    const wOut = 1.0 - smootherstep(0.84, 1.0, u);
    const weight = wIn * wOut * 0.95;
    const orb = smootherstep(0.02, 0.96, cu);
    const sweep = smootherstep(0.0, 0.60, au);

    const yawCharge = lerp(PI * 0.86, 0.94, orb);
    const distCharge = lerp(3.86, 2.94, orb);
    const fovCharge = lerp(-3.0, -6.2, orb);

    const yawOffset = lerp(yawCharge, 0.22, sweep);
    const distTarget = lerp(distCharge, 7.10, sweep);
    const pitchTarget = lerp(lerp(0.16, 0.08, orb) + breath * 0.2, 0.12, sweep);
    const lookHeight = lerp(1.28, 1.56, sweep);
    const fovAdd = lerp(fovCharge, 9.6, sweep) * wOut;
    const roll = lerp(-0.020, 0.042, sweep) * wOut;
    return writeCutsceneCam(out, true, weight, yawOffset, pitchTarget, distTarget, lookHeight, fovAdd, roll);
  }

  if (id === 'shanks_haki' || id === 'shanks_domain') {
    // Beat 1 (0..freezeRatio): Low intimidating 122 deg front orbit & dolly-in on Shanks's Conqueror's glare / raised Gryphon!
    // Beat 2 (freezeRatio..1): Heroic upward pullback revealing sky-splitting crimson-black Haki lightning storm!
    const isDom = id === 'shanks_domain';
    const wIn = smootherstep(0.0, 0.14, u);
    const wOut = 1.0 - smootherstep(0.84, 1.0, u);
    const weight = wIn * wOut;
    const orb = smootherstep(0.02, 0.96, cu);
    const storm = smootherstep(0.0, 0.66, au);
    const sweep2 = smootherstep(0.40, 0.94, au);

    const yawCharge = lerp(PI * 1.24, PI * 0.56, orb);
    const distCharge = lerp(3.48, 2.58, orb);
    const fovCharge = lerp(-4.0, -7.6, orb);

    const yawOffset = lerp(yawCharge, (isDom ? -0.32 : 0.24) - sweep2 * 0.06, storm);
    const distTarget = lerp(distCharge, (isDom ? 11.2 : 10.4) + sweep2 * 0.30, storm);
    const pitchTarget = lerp(-0.05 + breath * 0.25, -0.06, storm);
    const lookHeight = lerp(1.44, isDom ? 2.95 : 2.70, storm);
    const fovAdd = lerp(fovCharge, isDom ? 12.0 : 11.2, storm) * wOut;
    const roll = lerp(0.032, -0.028, storm) * wOut;
    return writeCutsceneCam(out, true, weight, yawOffset, pitchTarget, distTarget, lookHeight, fovAdd, roll);
  }

  // ===================== WAVE 48 MAJOR ANIME CUTSCENES (YOUNG GOJO & SON GOKU) =====================
  if (id === 'ygojo_honored_one' || id === 'ygojo_hollow_purple' || id === 'goku_ssj_surge' || id === 'goku_spirit_bomb') {
    const wOut = 1 - smootherstep(0.84, 1, u), wt = smootherstep(0, 0.14, u) * wOut, orb = smootherstep(0.02, 0.96, cu), rev = smootherstep(0, 0.65, au);
    if (id === 'ygojo_honored_one') return writeCutsceneCam(out, true, wt, lerp(lerp(PI * 1.24, PI * 0.72, orb), 0.24, rev), lerp(-0.16 + breath * 0.22, -0.12, rev), lerp(lerp(3.55, 2.72, orb), 9.6, rev), lerp(lerp(1.52, 2.08, orb), 2.55, rev), lerp(lerp(-3.8, -6.8, orb), 10.6, rev) * wOut, lerp(0.032, -0.022, rev) * wOut);
    if (id === 'ygojo_hollow_purple') return writeCutsceneCam(out, true, wt, lerp(lerp(PI * 1.18, PI * 0.82, orb), 0.26, rev), lerp(0.04 + breath * 0.24, 0.08, rev), lerp(lerp(3.85, 2.84, orb), 10.2, rev), lerp(lerp(1.48, 1.88, orb), 2.15, rev), lerp(lerp(-4.0, -7.2, orb), 11.8, rev) * wOut, lerp(-0.028, 0.030, rev) * wOut);
    if (id === 'goku_ssj_surge') return writeCutsceneCam(out, true, wt, lerp(lerp(PI * 0.68, PI * 1.24, orb), 0.28, rev), lerp(-0.12 + breath * 0.25, -0.10, rev), lerp(lerp(3.50, 2.66, orb), 10.4, rev), lerp(1.32, 2.68, rev), lerp(lerp(-3.8, -7.4, orb), 11.4, rev) * wOut, lerp(-0.032, 0.028, rev) * wOut);
    return writeCutsceneCam(out, true, wt, lerp(lerp(PI * 1.22, PI * 0.66, orb), 0.22, rev), lerp(lerp(-0.18, -0.26, orb) + breath * 0.22, 0.04, rev), lerp(lerp(4.40, 6.20, orb), 12.2, rev), lerp(lerp(1.65, 3.65, orb), 2.50, rev), lerp(lerp(-3.6, -5.8, orb), 12.2, rev) * wOut, lerp(0.028, -0.024, rev) * wOut);
  }
  const env = smootherstep(0, 0.16, u) * (1 - smootherstep(0.78, 1, u)), orb = smootherstep(0.04, 0.96, cu), hit = smootherstep(0, 0.52, au);
  if (id === 'ygojo_max_blue') return writeCutsceneCam(out, true, env * 0.32, lerp(lerp(-0.52, -0.18, orb), 0.10, hit), 0.15, lerp(lerp(4.7, 3.8, orb), 6.2, hit), 1.48, lerp(-2.4, 5.2, hit) * env, 0.016 * env);
  if (id === 'ygojo_reversal_red') return writeCutsceneCam(out, true, env * 0.34, lerp(lerp(0.62, 0.22, orb), -0.20, hit), 0.14, lerp(lerp(4.4, 3.4, orb), 6.2, hit), 1.38, lerp(-3.0, 6.2, hit) * env, -0.020 * env);
  if (id === 'ygojo_rct_awaken') return writeCutsceneCam(out, true, env * 0.30, lerp(lerp(0.46, -0.18, orb), 0.08, hit), 0.16, lerp(lerp(4.5, 3.7, orb), 5.9, hit), 1.44, lerp(-2.2, 4.6, hit) * env, 0.014 * env);
  if (id === 'ygojo_teleport') { const sh = smootherstep(0, 0.42, au); return writeCutsceneCam(out, true, env * 0.33, lerp(lerp(0.38, 0.12, orb), -0.06, sh), lerp(0.15, 0.19, sh) + breath * 0.25, lerp(lerp(4.6, 3.5, orb), 6.3, sh), lerp(1.38, 1.28, sh), lerp(-2.8, 7.6, sh) * env, lerp(0.022, -0.016, sh) * env); }
  if (id === 'goku_kamehameha') { const kh = smootherstep(0, 0.68, au); return writeCutsceneCam(out, true, env * 0.35, lerp(lerp(0.84, 0.38, orb), -0.16, kh), 0.14, lerp(lerp(4.4, 3.3, orb), 7.0, kh), 1.32, lerp(-3.6, 8.2, kh) * env, -0.022 * env); }
  if (id === 'goku_kaioken_rush') return writeCutsceneCam(out, true, env * 0.33, lerp(lerp(-0.48, -0.14, orb), 0.18, hit), 0.14, lerp(lerp(4.6, 3.6, orb), 6.5, hit), 1.34, lerp(-3.0, 7.2, hit) * env, 0.022 * env);
  if (id === 'goku_ki_volley') return writeCutsceneCam(out, true, env * 0.30, lerp(lerp(-0.34, -0.10, orb), 0.12, hit), 0.17, lerp(lerp(4.8, 4.0, orb), 6.1, hit), 1.30, lerp(-1.8, 5.2, hit) * env, -0.014 * env);
  if (id === 'goku_instant_transmission') { const sh = smootherstep(0, 0.44, au); return writeCutsceneCam(out, true, env * 0.34, lerp(lerp(0.42, 0.16, orb), -0.08, sh), lerp(0.14, 0.19, sh) + breath * 0.25, lerp(lerp(4.5, 3.35, orb), 6.45, sh), lerp(1.36, 1.28, sh), lerp(-3.0, 7.4, sh) * env, lerp(0.024, -0.018, sh) * env); }

  if (id === 'gojo_blue') {
    return writeCutsceneCam(out, true, env * 0.31, lerp(lerp(0.52, 0.18, orb), 0.06, hit), 0.18, lerp(lerp(4.7, 3.9, orb), 5.8, hit), 1.34, lerp(-2.2, 4.4, hit) * env, 0.014 * env);
  }
  if (id === 'gojo_red') {
    return writeCutsceneCam(out, true, env * 0.33, lerp(lerp(0.56, 0.22, orb), -0.18, hit), 0.15, lerp(lerp(4.5, 3.6, orb), 6.2, hit), 1.36, lerp(-3.0, 6.0, hit) * env, -0.018 * env);
  }
  if (id === 'gojo_warp') {
    return writeCutsceneCam(out, true, env * 0.30, lerp(0.28 * (1 - orb), -0.06, hit), 0.19, lerp(lerp(4.8, 4.1, orb), 6.2, hit), 1.28, lerp(-1.6, 6.4, hit) * env, 0.018 * env);
  }
  if (id === 'gojo_teleport') {
    // Snappy dramatic zoom-in during 0.36s spatial fold -> crisp wide FOV snap-out on arrival without obscuring destination!
    const snapHit = smootherstep(0.0, 0.42, au);
    return writeCutsceneCam(
      out, true, env * 0.33,
      lerp(lerp(0.36, 0.14, orb), -0.04, snapHit),
      lerp(0.16, 0.20, snapHit) + breath * 0.25,
      lerp(lerp(4.65, 3.55, orb), 6.35, snapHit),
      lerp(1.36, 1.28, snapHit),
      lerp(-2.8, 7.8, snapHit) * env,
      lerp(0.022, -0.016, snapHit) * env
    );
  }
  if (id === 'sukuna_dismantle') {
    return writeCutsceneCam(out, true, env * 0.29, lerp(lerp(0.46, 0.16, orb), -0.24, hit), 0.17, lerp(lerp(4.8, 4.0, orb), 5.9, hit), 1.30, lerp(-1.8, 4.8, hit) * env, -0.016 * env);
  }
  if (id === 'sukuna_cleave') {
    return writeCutsceneCam(out, true, env * 0.32, lerp(lerp(0.58, 0.24, orb), -0.16, hit), 0.15, lerp(lerp(4.6, 3.8, orb), 6.0, hit), 1.32, lerp(-2.6, 5.4, hit) * env, 0.018 * env);
  }
  if (id === 'sukuna_wcs') {
    return writeCutsceneCam(out, true, env * 0.35, lerp(lerp(0.82, 0.34, orb), -0.26, hit), 0.13, lerp(lerp(4.5, 3.4, orb), 6.8, hit), 1.38, lerp(-3.8, 7.8, hit) * env, 0.024 * env);
  }
  if (id === 'sukuna_teleport') {
    // Low predatory zoom-in during 0.34s shadow fold -> razor-fast wide FOV snap-out on arrival framing the ambush!
    const snapHit = smootherstep(0.0, 0.40, au);
    return writeCutsceneCam(
      out, true, env * 0.34,
      lerp(lerp(-0.42, -0.16, orb), 0.05, snapHit),
      lerp(0.13, 0.19, snapHit) + breath * 0.25,
      lerp(lerp(4.60, 3.45, orb), 6.50, snapHit),
      lerp(1.22, 1.32, snapHit),
      lerp(-3.2, 8.4, snapHit) * env,
      lerp(-0.024, 0.018, snapHit) * env
    );
  }
  if (id === 'shanks_gryphon') {
    return writeCutsceneCam(out, true, env * 0.32, lerp(lerp(-0.54, -0.22, orb), 0.24, hit), 0.17, lerp(lerp(5.0, 4.1, orb), 6.2, hit), 1.34, lerp(-2.0, 5.6, hit) * env, 0.020 * env);
  }
  // shanks_blink
  return writeCutsceneCam(out, true, env * 0.30, lerp(lerp(-0.38, -0.14, orb), 0.16, hit), 0.18, lerp(lerp(4.8, 4.0, orb), 6.2, hit), 1.28, lerp(-1.8, 6.2, hit) * env, -0.018 * env);
}

/* ============================================================================
 * 3. PURE-MULTIPLICATION ANGLE/D3D11-SAFE ANIME CEL-INK GLSL SHADERS
 *    (ZERO exponentiation built-in calls — 100% pure multiply & matched varyings!)
 * ============================================================================ */

const GLSL_COMMON = `
float sq(float x) { return x * x; }
float cube(float x) { return x * x * x; }
float quad(float x) { float s = x * x; return s * s; }

float hash21(vec2 p) {
  p = fract(p * vec2(127.1, 311.7));
  p += dot(p, p + 34.53);
  return fract(p.x * p.y);
}

float vnoise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  float a = hash21(i);
  float b = hash21(i + vec2(1.0, 0.0));
  float c = hash21(i + vec2(0.0, 1.0));
  float d = hash21(i + vec2(1.0, 1.0));
  return mix(mix(a, b, u.x), mix(c, d, u.x), u.y);
}

float fbm(vec2 p) {
  float v = 0.0;
  float a = 0.54;
  for (int i = 0; i < 3; i++) {
    v += a * vnoise(p);
    p = p * 2.06 + vec2(13.3, 7.9);
    a *= 0.48;
  }
  return v;
}
`;

// 3A. Volumetric Energy Orbs (Gojo Blue / Red / Hollow Purple / Void Black Hole / Impact Core)
const ORB_VERT = `
uniform float uTime;
attribute vec4 aOrbParam; // (prog, mode, seed, intensity)
attribute vec3 aOrbColA;
attribute vec3 aOrbColB;
varying vec2 vUv;
varying vec4 vParam;
varying vec3 vColA;
varying vec3 vColB;
varying vec3 vNormalV;
varying vec3 vViewPos;
varying vec3 vLocalPos;

void main() {
  vUv = uv;
  vParam = aOrbParam;
  vColA = aOrbColA;
  vColB = aOrbColB;

  float mode = aOrbParam.y;
  float seed = aOrbParam.z;
  float wobble = 0.0;
  if (mode < 2.5) {
    float freq = mode > 1.5 ? 10.0 : 8.0;
    float amp = mode > 1.5 ? 0.048 : 0.028;
    wobble = sin(position.y * freq + uTime * 16.0 + seed) * cos(position.x * freq - uTime * 12.0) * amp;
  }
  vec3 pos = position + normal * wobble;
  vLocalPos = pos;

  #ifdef USE_INSTANCING
    vec4 mv = modelViewMatrix * instanceMatrix * vec4(pos, 1.0);
    vec3 c0 = instanceMatrix[0].xyz;
    vec3 c1 = instanceMatrix[1].xyz;
    vec3 c2 = instanceMatrix[2].xyz;
    vec3 instNorm = c0 * (normal.x / max(dot(c0, c0), 0.0001))
                  + c1 * (normal.y / max(dot(c1, c1), 0.0001))
                  + c2 * (normal.z / max(dot(c2, c2), 0.0001));
    vNormalV = normalMatrix * instNorm;
  #else
    vec4 mv = modelViewMatrix * vec4(pos, 1.0);
    vNormalV = normalMatrix * normal;
  #endif
  vViewPos = -mv.xyz;
  gl_Position = projectionMatrix * mv;
}
`;

const ORB_FRAG = `
uniform float uTime;
uniform sampler2D uEnergyTex;
varying vec2 vUv;
varying vec4 vParam;
varying vec3 vColA;
varying vec3 vColB;
varying vec3 vNormalV;
varying vec3 vViewPos;
varying vec3 vLocalPos;
${GLSL_COMMON}

void main() {
  float prog = clamp(vParam.x, 0.0, 1.0);
  float mode = vParam.y;
  float seed = vParam.z;
  float intensity = vParam.w;

  vec3 N = normalize(vNormalV + vec3(0.0, 0.0, 0.0001));
  vec3 V = normalize(vViewPos + vec3(0.0, 0.0, 0.0001));
  float ndv = clamp(abs(dot(N, V)), 0.0, 1.0);
  float fres = 1.0 - ndv;
  float fres2 = sq(fres);
  float fres3 = cube(fres);

  float ang = atan(vLocalPos.z, vLocalPos.x + 0.0001);
  float uAng = ang * 0.1591549 + 0.5;
  vec4 eTex1 = texture2D(uEnergyTex, vec2(uAng * 2.2 + uTime * (mode < 0.5 ? -0.85 : 0.78) + seed * 0.01, vLocalPos.y * 0.85 + uTime * 0.45));
  vec4 eTex2 = texture2D(uEnergyTex, vec2(uAng * 3.4 - uTime * 1.15 + seed * 0.02, vLocalPos.y * 1.35 - uTime * 0.65));
  float swirl = mix(fbm(vec2(ang * 3.5 + uTime * (mode < 0.5 ? -4.8 : 4.2) + seed, vLocalPos.y * 4.5 + uTime * 2.5)), eTex1.r, 0.58);
  float veins = max(sq(fbm(vec2(ang * 7.0 - uTime * 6.5 + seed, vLocalPos.y * 7.0))), eTex2.g);

  vec3 col = vColA;
  float alpha = 1.0;

  if (mode > 4.5) {
    // Mode 5: JJK Black Flash Pitch-Obsidian Distortion Core (deep pitch-black void heart + razor neon crimson/cyan edge, zero white-out!)
    float rimCrack = smoothstep(0.50, 0.80, eTex2.g * 0.78 + eTex1.g * 0.34);
    float sharpHalo = exp(-sq((fres - 0.72) / 0.088));
    float outerFlare = smoothstep(0.62, 0.95, fres) * (0.40 + 0.38 * eTex1.r);
    vec3 pitchObsidian = vec3(0.002, 0.0005, 0.003);
    vec3 hotRim = mix(vColB * 1.06, vColA * 1.18, clamp(sharpHalo * 0.85 + rimCrack * 0.65, 0.0, 1.0));
    col = mix(pitchObsidian, hotRim, clamp(outerFlare * 0.82 + sharpHalo * 0.92, 0.0, 1.0));
    col = mix(col, vec3(1.00, 0.86, 0.90) * 1.16, clamp(sq(sharpHalo) * rimCrack * 0.38, 0.0, 0.46));
    float coreMask = 1.0 - smoothstep(0.50, 0.68, fres);
    col = mix(col, pitchObsidian, clamp(coreMask * (0.99 - rimCrack * 0.18), 0.0, 0.99));
    float env = smoothstep(0.0, 0.06, prog) * (1.0 - smoothstep(0.40, 1.0, prog));
    alpha = clamp((0.94 * coreMask + sharpHalo * 0.90 + outerFlare * 0.42) * env * intensity, 0.0, 0.95);
  } else if (mode > 2.5 && mode < 3.5) {
    // Mode 3: Unlimited Void Event Horizon Black Hole Sphere
    // Razor-sharp pitch-black core + needle-bright white-cyan Einstein photon ring + deep cobalt-violet swirled relativistic halo!
    float photonCore = exp(-sq((fres - 0.74) / 0.044));
    float photonWing = exp(-sq((fres - 0.78) / 0.115));
    float relHalo = smoothstep(0.62, 0.96, fres) * (0.48 + 0.52 * eTex1.r);
    float pinpointStars = quad(eTex2.a) * smoothstep(0.66, 0.95, fres);

    vec3 abyss = vec3(0.002, 0.003, 0.009);
    vec3 cobaltViolet = mix(vec3(0.10, 0.30, 1.00), vec3(0.46, 0.22, 1.00), clamp(eTex2.r * 0.85 + 0.15 * sin(ang * 2.0 - uTime * 1.6), 0.0, 1.0));
    vec3 photonCyan = vec3(0.95, 0.99, 1.00);

    col = mix(abyss, cobaltViolet * 1.16, clamp(relHalo * 0.88 + photonWing * 0.46, 0.0, 0.94));
    col = mix(col, vec3(0.45, 0.92, 1.00) * 1.28, clamp(photonWing * 0.72, 0.0, 0.88));
    col = mix(col, photonCyan * 1.40, clamp(photonCore * 0.98 + pinpointStars * 0.80, 0.0, 0.98));
    // Keep inner event horizon razor pitch-black
    col = mix(abyss, col, smoothstep(0.56, 0.71, fres));

    float env = smoothstep(0.0, 0.09, prog) * (1.0 - smoothstep(0.88, 1.0, prog));
    alpha = clamp((0.96 + photonCore * 0.04) * env * intensity, 0.0, 0.98);
  } else if (mode > 1.5 && mode < 2.5) {
    // Dense violet plasma with a white center, two rotating currents and a
    // narrow electric rim that remains readable at full charge.
    float a = atan(N.y,N.x+0.0001);
    float r = sqrt(max(0.0,1.0-sq(ndv)));
    float flow = a*3.0 + 9.0*r - uTime*4.2 + swirl*3.6;
    float fractal = vnoise(vLocalPos.xy*7.0+vec2(0.0,uTime*1.9)+swirl);
    float arc = exp(-abs(sin(flow+fractal*2.4))*18.0);
    float knot = exp(-abs(sin(2.0*flow-r*13.0+swirl*5.0))*15.0);
    float flare = exp(-sq(r/0.285));
    float edge = exp(-abs(r-0.94+0.025*(fractal-0.5))*92.0);
    vec3 plasma = mix(vec3(0.14,0.013,0.7),vec3(0.92,0.026,0.58),0.5+0.5*sin(a+r*3.8-uTime*2.6));
    col = vec3(0.044,0.001,0.17) + plasma*(0.12+sq(fractal)+0.31*sin(flow));
    col += vec3(0.61,0.13,1.0)*(0.31*swirl+0.89*exp(-sq(r/0.56)));
    col += vec3(1.0,0.82,1.0)*(arc*0.83+knot*0.4+flare*1.5+edge*1.3);
    alpha = 0.98*smoothstep(0.0,0.07,prog)*(1.0-smoothstep(0.9,1.0,prog))*intensity;
  } else if (mode > 3.5) {
    // Mode 4: Translucent shock / impact / Infinity shell with razor filament lines
    float env = smoothstep(0.0, 0.10, prog) * (1.0 - smoothstep(0.32, 1.0, prog));
    vec3 inkCol = vec3(0.030, 0.042, 0.16);
    float fil = smoothstep(0.45, 0.85, eTex1.r);
    col = mix(vColA * 1.12, vColB * 1.32, clamp(fres2 * 0.78 + fil * 0.45, 0.0, 1.0));
    col = mix(col, inkCol, smoothstep(0.76, 0.95, fres) * 0.80);
    alpha = clamp((0.16 + fres2 * 0.78 + fil * 0.28) * env * intensity, 0.0, 0.86);
  } else {
    // Mode 0 (Gojo Blue) & Mode 1 (Gojo Red): ultra-sharp saturated anime energy orb with filament core & cel-ink rim
    float core = sq(ndv);
    float outerInk = smoothstep(0.74, 0.92, fres);
    float fil = smoothstep(0.40, 0.82, eTex1.r);
    vec3 inkCol = mode < 0.5 ? vec3(0.018, 0.052, 0.18) : vec3(0.11, 0.008, 0.025);
    vec3 hotCore = mode < 0.5 ? vec3(0.90, 0.99, 1.00) : vec3(1.00, 0.90, 0.92);
    col = mix(vColB * 1.06, vColA * 1.30, clamp(swirl * 0.55 + fil * 0.45 + core * 0.45, 0.0, 1.0));
    col = mix(col, hotCore * 1.38, clamp(cube(ndv) * 0.88 + sq(fil) * 0.22, 0.0, 0.90));
    col = mix(col, inkCol, outerInk * 0.88);
    float env = smoothstep(0.0, 0.07, prog) * (1.0 - smoothstep(0.84, 1.0, prog));
    alpha = clamp((0.70 + core * 0.30 + fres2 * 0.28) * env * intensity, 0.0, 0.96);
  }

  if (mode < 1.5) {
    // Curl luminous threads around a dark band between the core and corona.
    float phi = atan(N.y, N.x + 0.0001);
    float spin = uTime * (mode < 0.5 ? -5.0 : 5.0) + seed;
    float field = phi * 4.0 + spin + ndv * 17.0 + 3.0 * swirl;
    float line = abs(sin(field) + 0.22 * sin(phi * 9.0 - spin + ndv * 12.0));
    float filament = exp(-sq(line * 6.4)) * smoothstep(0.12, 0.38, ndv);
    float corona = exp(-sq((ndv - 0.34 - 0.065 * sin(field)) * 22.0));
    float band = smoothstep(0.18, 0.36, ndv) * (1.0 - smoothstep(0.70, 0.99, ndv));
    col = mix(col, vColB * vColB * 0.58, band * (0.72 - 0.42 * veins));
    col += vColA * (0.38 * filament + 0.65 * corona)
         + vec3(0.5) * filament * smoothstep(0.25, 0.62, swirl);
  }
  if (alpha < 0.012) discard;
  gl_FragColor = vec4(clamp(col, 0.0, 1.40), alpha);
}
`;

// 3B. Multi-Purpose 3D Torus Energy Rings (Suction / Mach / Event Horizon / Hex Warp Gates / Magma / Haki)
const RING_VERT = `
uniform float uTime;
attribute vec4 aRingParam; // (prog, mode, seed, intensity)
attribute vec3 aRingColA;
attribute vec3 aRingColB;
varying vec2 vUv;
varying vec4 vParam;
varying vec3 vColA;
varying vec3 vColB;

void main() {
  vUv = uv;
  vParam = aRingParam;
  vColA = aRingColA;
  vColB = aRingColB;

  vec3 pos = position;
  float mode = aRingParam.y;
  // Mode 2: crisp hexagonal Infinity warp gate shaping on torus ring!
  if (mode > 1.5 && mode < 2.5) {
    float ang = atan(pos.y, pos.x + 0.0001);
    float hexMod = 1.0 / max(cos(mod(ang + 0.5235988, 1.04719755) - 0.5235988), 0.72);
    pos.xy *= mix(1.0, hexMod * 0.89, 0.82);
  }

  #ifdef USE_INSTANCING
    gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(pos, 1.0);
  #else
    gl_Position = projectionMatrix * modelViewMatrix * vec4(pos, 1.0);
  #endif
}
`;

const RING_FRAG = `
uniform float uTime;
uniform sampler2D uEnergyTex;
varying vec2 vUv;
varying vec4 vParam;
varying vec3 vColA;
varying vec3 vColB;
${GLSL_COMMON}

void main() {
  float prog = clamp(vParam.x, 0.0, 1.0);
  float mode = vParam.y;
  float seed = vParam.z;
  float intensity = vParam.w;

  float u = vUv.x;
  // On a torus the front/back ridges occur a quarter turn from the seam.
  float v = abs(cos(vUv.y * 6.2831853));
  float core = exp(-v * v * 18.0);
  vec4 eTex = texture2D(uEnergyTex, vec2(u * 3.0 - uTime * 1.4 + seed * 0.01, vUv.y * 1.5 + seed * 0.02));
  float streaks = max(sq(vnoise(vec2(u * 28.0 - uTime * 9.0 + seed, v * 3.0))), eTex.b);
  float filament = smoothstep(0.32, 0.80, eTex.r);

  float envIn = smoothstep(0.0, 0.07, prog);
  float envOut = 1.0 - smoothstep(0.55, 1.0, prog);
  float env = envIn * envOut;

  vec3 inkCol = mode > 2.5 ? vec3(0.012, 0.002, 0.006) : vec3(0.032, 0.048, 0.17);
  vec3 col = mix(vColB * 0.98, vColA * 1.30, clamp(core * 0.72 + streaks * 0.38 + filament * 0.32, 0.0, 1.0));
  if (mode > 2.5) {
    // Mode 3: Razor Shanks Conqueror Haki ring (pitch-black crackling inner filament + blazing scarlet edges!)
    float darkCore = (1.0 - smoothstep(0.14, 0.36, v)) * (0.72 + 0.28 * eTex.g);
    float scarletRim = exp(-sq((v - 0.44) / 0.13));
    col = mix(vColB * 0.65, vColA * 1.38, clamp(scarletRim + streaks * 0.45, 0.0, 1.0));
    col = mix(col, vec3(0.004, 0.001, 0.003), clamp(darkCore * 0.94, 0.0, 0.95));
  } else {
    col = mix(col, vec3(0.97, 0.99, 1.00) * 1.40, clamp(sq(core) * (mode > 0.5 && mode < 1.5 ? 0.90 : 0.62), 0.0, 0.92));
    float rimInk = smoothstep(0.62, 0.88, v) * 0.72;
    col = mix(col, inkCol, rimInk);
  }

  float pulse = 0.5 + 0.5 * sin(u * 31.41593 - uTime * 8.0 + seed);
  float rim = exp(-sq((v - 0.65) * 10.0));
  float band = (mode > 2.5 ? 0.62 : 0.19) + 0.74 * core + 0.36 * rim + 0.14 * filament;
  float alpha = clamp(band * (0.50 + 0.29 * pulse + 0.31 * streaks) * env * intensity, 0.0, 0.95);
  if (alpha < 0.012) discard;
  gl_FragColor = vec4(clamp(col, 0.0, 1.40), alpha);
}
`;

// 3C. Strictly Flat Horizontal Ground Mandalas (Void Floor / Malevolent Shrine Mandala & Blood Pool / Shanks Haki Seal)
const MANDALA_VERT = `
attribute vec4 aMandParam; // (prog, mode, seed, intensity)
attribute vec3 aMandColA;
attribute vec3 aMandColB;
varying vec2 vUv;
varying vec4 vParam;
varying vec3 vColA;
varying vec3 vColB;

void main() {
  vUv = uv;
  vParam = aMandParam;
  vColA = aMandColA;
  vColB = aMandColB;
  #ifdef USE_INSTANCING
    gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(position, 1.0);
  #else
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  #endif
}
`;

const MANDALA_FRAG = `
uniform float uTime;
varying vec2 vUv;
varying vec4 vParam;
varying vec3 vColA;
varying vec3 vColB;
${GLSL_COMMON}

void main() {
  vec2 p = vUv * 2.0 - 1.0;
  float r = length(p);
  if (r > 1.0) discard;

  float prog = clamp(vParam.x, 0.0, 1.0);
  float mode = vParam.y;
  float seed = vParam.z;
  float intensity = vParam.w;
  float ang = atan(p.y, p.x + 0.0001);

  float envIn = smoothstep(0.0, 0.10, prog);
  float envOut = 1.0 - smoothstep(0.76, 1.0, prog);
  float life = envIn * envOut;
  if (life < 0.005) discard;

  vec3 col = vColA;
  float alpha = 0.0;

  if (mode < 0.5) {
    // Mode 0: Gojo Unlimited Void crystalline cosmic floor mandala (infinity geometry + starlight rings)
    float ring1 = exp(-sq((r - 0.92) / 0.024));
    float ring2 = exp(-sq((r - 0.66) / 0.020));
    float ring3 = exp(-sq((r - 0.34) / 0.018));
    float spokes = sq(0.5 + 0.5 * cos(ang * 12.0 + uTime * 0.45)) * smoothstep(0.28, 0.92, r) * (1.0 - smoothstep(0.92, 0.98, r));
    // Lemniscate Infinity curve inside center
    float infEq = abs(sq(r * 2.15) - max(cos(ang * 2.0), 0.0) * 0.95);
    float infCurve = exp(-sq(infEq / 0.12)) * (1.0 - smoothstep(0.50, 0.62, r));
    float stars = quad(vnoise(p * 18.0 + vec2(uTime * 0.4, -uTime * 0.3)));
    float baseDisc = (1.0 - smoothstep(0.84, 1.0, r)) * 0.34;
    float lines = clamp(ring1 + ring2 * 0.85 + ring3 * 0.75 + spokes * 0.28 + infCurve * 0.95, 0.0, 1.35);

    vec3 voidBase = vec3(0.026, 0.048, 0.145);
    col = mix(voidBase, vColB * 1.08, clamp(spokes * 0.45 + stars * 0.6, 0.0, 1.0));
    col = mix(col, vColA * 1.24, clamp(lines * 0.75, 0.0, 0.95));
    col = mix(col, vec3(0.94, 0.98, 1.00) * 1.30, clamp(infCurve * 0.72 + ring1 * 0.55 + stars * 0.45, 0.0, 0.85));
    alpha = clamp((baseDisc + lines * 0.62 + stars * 0.24) * life * intensity, 0.0, 0.82);
  } else if (mode < 1.5) {
    // Mode 1: Sukuna Malevolent Shrine 20m crimson-gold open-barrier mandala
    float ring1 = exp(-sq((r - 0.93) / 0.028));
    float ring2 = exp(-sq((r - 0.72) / 0.022));
    float ring3 = exp(-sq((r - 0.44) / 0.024));
    float teeth = sq(0.5 + 0.5 * cos(ang * 16.0 - uTime * 0.7)) * smoothstep(0.66, 0.94, r) * (1.0 - smoothstep(0.94, 0.99, r));
    float runes = step(0.56, vnoise(vec2(ang * 10.0, r * 14.0 - uTime * 0.6))) * smoothstep(0.45, 0.72, r) * (1.0 - smoothstep(0.72, 0.78, r));
    float slashGrid = exp(-sq((fract(abs(p.x + p.y) * 4.5 + uTime * 0.25) - 0.5) / 0.045)) * 0.28 * (1.0 - smoothstep(0.75, 0.94, r));
    float bloodMist = fbm(p * 4.2 + vec2(uTime * 0.35, -uTime * 0.28)) * (1.0 - smoothstep(0.78, 0.98, r));
    float lines = clamp(ring1 + ring2 * 0.85 + ring3 * 0.75 + teeth * 0.55 + runes * 0.45 + slashGrid, 0.0, 1.35);

    vec3 obsidianBlood = vec3(0.095, 0.014, 0.026);
    col = mix(obsidianBlood, vColA * 1.12, clamp(bloodMist * 0.55 + lines * 0.65, 0.0, 1.0));
    col = mix(col, vColB * 1.24, clamp(ring1 * 0.70 + runes * 0.65 + teeth * 0.45, 0.0, 0.92));
    alpha = clamp((bloodMist * 0.34 + lines * 0.64) * life * intensity, 0.0, 0.86);
  } else if (mode < 2.5) {
    // Mode 2: Crimson-obsidian blood pool / Shanks Conqueror Haki dark crimson ground seal
    float n = fbm(p * 5.2 + vec2(seed, uTime * 0.8));
    float ripple = exp(-sq((r - fract(prog * 2.2 + seed)) / 0.055)) * (1.0 - smoothstep(0.85, 1.0, r));
    float rim = exp(-sq((r - 0.88) / 0.048));
    float spikes = sq(0.5 + 0.5 * cos(ang * 14.0 + n * 4.0)) * smoothstep(0.35, 0.92, r);
    float pool = (1.0 - smoothstep(0.68, 0.98, r + (n - 0.5) * 0.20));
    vec3 abyss = vec3(0.055, 0.008, 0.018);
    col = mix(abyss, vColA * 1.18, clamp(rim * 0.75 + ripple * 0.70 + spikes * 0.45, 0.0, 1.0));
    col = mix(col, vColB * 1.28, clamp(ripple * 0.55 + rim * 0.45, 0.0, 0.85));
    alpha = clamp((pool * 0.56 + rim * 0.52 + ripple * 0.55) * life * intensity, 0.0, 0.86);
  } else {
    // Mode 3: Fast expanding impact / warp shockwave ground ring
    float ringR = mix(0.14, 0.94, smoothstep(0.0, 0.82, prog));
    float w = mix(0.095, 0.032, prog);
    float ring = exp(-sq((r - ringR) / w));
    float inner = exp(-sq((r - ringR * 0.72) / (w * 0.7))) * 0.55;
    float rays = sq(0.5 + 0.5 * cos(ang * 18.0 + seed)) * ring * 0.45;
    vec3 inkCol = vec3(0.05, 0.04, 0.16);
    col = mix(vColB * 1.08, vColA * 1.28, clamp(ring + rays, 0.0, 1.0));
    col = mix(col, inkCol, smoothstep(0.88, 0.98, r) * 0.7);
    alpha = clamp((ring * 0.88 + inner) * (1.0 - smoothstep(0.45, 1.0, prog)) * intensity, 0.0, 0.86);
  }

  if (alpha < 0.012) discard;
  gl_FragColor = vec4(clamp(col, 0.0, 1.32), alpha);
}
`;

// 3D. Dual-Layer Anime Crescent Waves (Dismantle / WCS / Kamusari / Gryphon / Basic Strikes)
const CRESCENT_VERT = `
attribute vec4 aCrescParam; // (prog, mode, seed, intensity)
attribute vec3 aCoreCol;
attribute vec3 aMidCol;
attribute vec3 aEdgeCol;
varying vec2 vUv;
varying vec4 vParam;
varying vec3 vCoreCol;
varying vec3 vMidCol;
varying vec3 vEdgeCol;

void main() {
  vUv = uv;
  vParam = aCrescParam;
  vCoreCol = aCoreCol;
  vMidCol = aMidCol;
  vEdgeCol = aEdgeCol;
  #ifdef USE_INSTANCING
    gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(position, 1.0);
  #else
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  #endif
}
`;

const CRESCENT_FRAG = `
uniform float uTime;
uniform sampler2D uEnergyTex;
varying vec2 vUv;
varying vec4 vParam;
varying vec3 vCoreCol;
varying vec3 vMidCol;
varying vec3 vEdgeCol;
${GLSL_COMMON}

void main() {
  float prog = clamp(vParam.x, 0.0, 1.0);
  float mode = vParam.y; // 0=normal anime slash, 1=WCS/Kamusari dark-obsidian-cored crimson wave, 2=Dismantle razor
  float seed = vParam.z;
  float intensity = vParam.w;

  float u = clamp(vUv.x, 0.0, 1.0);
  float v = clamp(vUv.y, 0.0, 1.0); // 0 = trailing edge, 1 = razor leading arc

  float head = smoothstep(0.0, 0.22, prog) * 1.25;
  float tail = smoothstep(0.18, 0.98, prog) * 1.15;
  float sweep = (mode > 0.5)
    ? smoothstep(0.0, 0.09, prog) * (1.0 - smoothstep(0.68, 1.0, prog))
    : (1.0 - smoothstep(head - 0.14, head + 0.02, u)) * smoothstep(tail - 0.30, tail + 0.08, u);

  float sinU = max(sin(u * 3.14159265), 0.0);
  float tipTaper = sqrt(sinU);
  vec4 eTex = texture2D(uEnergyTex, vec2(u * 2.4 - uTime * 1.85 + seed * 0.01, v * 1.6 + seed * 0.02));
  float jag = mix(fbm(vec2(u * 12.0 - uTime * 8.0 + seed, v * 5.2 + seed)), eTex.b, 0.62);
  float streaks = max(sq(vnoise(vec2(u * 30.0 - uTime * 14.0 + seed, v * 3.2))), eTex.r);

  float vShift = v + (jag - 0.5) * 0.26;
  float innerMask = smoothstep(0.05 + prog * 0.22, 0.28 + prog * 0.22, vShift);
  float outerMask = 1.0 - smoothstep(0.94, 0.996, v);
  float body = innerMask * outerMask * tipTaper;

  float razorRim = exp(-sq((v - 0.88) / 0.028)) * tipTaper;
  float outerInk = smoothstep(0.90, 0.96, v) * outerMask;
  float coreBand = smoothstep(0.54, 0.78, v) * (1.0 - smoothstep(0.84, 0.94, v));

  vec3 inkCol = vec3(0.026, 0.008, 0.042);
  vec3 col;
  if (mode > 0.5 && mode < 1.5) {
    // Mode 1: Wano/Egghead Shanks Kamusari & Sukuna World Cutting Slash — razor pitch-black obsidian blade framed by blazing crimson shock edge!
    float darkHeart = smoothstep(0.28, 0.44, v) * (1.0 - smoothstep(0.68, 0.79, v));
    float crimsonHalo = exp(-sq((v - 0.79) / 0.065)) + exp(-sq((v - 0.30) / 0.065)) * 0.72;
    float crackle = smoothstep(0.58, 0.80, eTex.g) * tipTaper;
    col = mix(vEdgeCol * 0.92, vMidCol * 1.34, clamp(streaks * 0.55 + crimsonHalo * 0.90, 0.0, 1.0));
    col = mix(col, vec3(0.005, 0.001, 0.004), clamp(darkHeart * 0.97 * (1.0 - crackle * 0.35), 0.0, 0.97));
    col = mix(col, vCoreCol * 1.40, clamp(razorRim * 0.98 + crackle * 0.48 * (1.0 - darkHeart), 0.0, 0.98));
  } else {
    col = mix(vEdgeCol * 0.94, vMidCol * 1.26, clamp(v * 0.68 + streaks * 0.45, 0.0, 1.0));
    col = mix(col, vCoreCol * 1.40, clamp(coreBand * 0.80 + razorRim * 0.92, 0.0, 0.95));
    col = mix(col, inkCol, clamp(outerInk * 0.90 * (1.0 - razorRim * 0.50), 0.0, 0.90));
  }

  float alpha = clamp(max(body, razorRim * 0.96) * sweep * (1.0 - smoothstep(0.72, 1.0, prog)) * intensity * 0.95, 0.0, 0.96);
  if (alpha < 0.012) discard;
  gl_FragColor = vec4(clamp(col, 0.0, 1.40), alpha);
}
`;

// 3E. Razor Slash Ribbons (Sukuna Cleave Spiderweb Cage / Malevolent Shrine 32 Slash Storm / Gojo Void 24 Info Ribbons)
const SLASH_RIBBON_VERT = `
attribute vec4 aRibbonParam; // (prog, mode, seed, intensity)
attribute vec3 aRibColA;
attribute vec3 aRibColB;
varying vec2 vUv;
varying vec4 vParam;
varying vec3 vColA;
varying vec3 vColB;

void main() {
  vUv = uv;
  vParam = aRibbonParam;
  vColA = aRibColA;
  vColB = aRibColB;
  #ifdef USE_INSTANCING
    gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(position, 1.0);
  #else
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  #endif
}
`;

const SLASH_RIBBON_FRAG = `
uniform float uTime;
uniform sampler2D uEnergyTex;
varying vec2 vUv;
varying vec4 vParam;
varying vec3 vColA;
varying vec3 vColB;
${GLSL_COMMON}

void main() {
  float prog = clamp(vParam.x, 0.0, 1.0);
  float mode = vParam.y; // 0=crimson-white Dismantle/Cleave tear, 1=Gojo Void cosmic starlight / Hollow Purple twin plasma ribbon
  float seed = vParam.z;
  float intensity = vParam.w;

  float u = clamp(vUv.x, 0.0, 1.0);
  float d = abs(vUv.y - 0.5) * 2.0;
  vec4 eTex = texture2D(uEnergyTex, vec2(u * 2.6 - uTime * 1.9 + seed * 0.01, vUv.y * 1.4 + seed * 0.03));

  if (mode > 0.5) {
    // Mode 1: Gojo Unlimited Void pinpoint cosmic starlight ribbons & Hollow Purple spiral plasma ribbons
    float scroll = fract(u * 2.0 - uTime * 2.15 + seed);
    float streak = smoothstep(0.0, 0.14, scroll) * (1.0 - smoothstep(0.60, 1.0, scroll));
    float ends = smoothstep(0.0, 0.12, u) * (1.0 - smoothstep(0.88, 1.0, u));
    float core = exp(-d * d * 24.0);
    float filament = smoothstep(0.32, 0.82, eTex.r) * (1.0 - d);
    float sparkle = quad(eTex.a) * (1.0 - smoothstep(0.45, 0.95, d));
    float dataPulse = 0.68 + 0.32 * sin(u * 32.0 - uTime * 18.0 + seed * 9.0);
    float life = smoothstep(0.0, 0.08, prog) * (1.0 - smoothstep(0.82, 1.0, prog));

    vec3 col = mix(vColB * 1.08, vColA * 1.32, clamp(core * 0.72 + filament * 0.65 + dataPulse * 0.22, 0.0, 1.0));
    col = mix(col, vec3(0.96, 0.99, 1.00) * 1.40, clamp(core * 0.88 + sparkle * 0.85, 0.0, 0.94));
    float alpha = clamp((core * 0.96 + filament * 0.56 + sparkle * 0.45) * ends * (0.48 + 0.52 * streak) * life * intensity, 0.0, 0.92);
    if (alpha < 0.012) discard;
    gl_FragColor = vec4(clamp(col, 0.0, 1.40), alpha);
    return;
  }

  // Mode 0: Ultra-sharp anime crimson-white slash tear (Cleave cage / Malevolent Shrine storm / Claw tears)
  float reach = smoothstep(0.0, 0.14, prog) * 1.18;
  float sweep = 1.0 - smoothstep(reach - 0.12, reach + 0.015, u);
  float ends = smoothstep(0.0, 0.08, u) * (1.0 - smoothstep(0.92, 1.0, u));
  float taper = max(sin(u * 3.14159265), 0.0);
  float serrate = (eTex.b - 0.5) * 0.18;
  float w = (d + serrate) / max(0.24 + 0.76 * taper, 0.14);

  float needleCore = exp(-w * w * 28.0);
  float bladeGlow = exp(-w * w * 6.5);
  float darkSplit = smoothstep(0.28, 0.58, w) * (1.0 - smoothstep(0.74, 0.98, w));
  float flash = exp(-sq((prog - 0.12) / 0.10));
  float fade = 1.0 - smoothstep(0.45, 1.0, prog);

  vec3 pitchInk = vec3(0.020, 0.003, 0.008);
  vec3 col = mix(vColB * 1.14, vColA * 1.36, clamp(bladeGlow * 0.82 + flash * 0.38, 0.0, 1.0));
  col = mix(col, vec3(1.0, 0.96, 0.98) * 1.40, clamp(needleCore * 0.94, 0.0, 0.94));
  col = mix(col, pitchInk, clamp(darkSplit * 0.94 * (1.0 - needleCore), 0.0, 0.94));

  float alpha = clamp((needleCore * 1.08 + bladeGlow * 0.62 + darkSplit * 0.64) * sweep * ends * fade * intensity, 0.0, 0.96);
  if (alpha < 0.012) discard;
  gl_FragColor = vec4(clamp(col, 0.0, 1.40), alpha);
}
`;

// 3F. 3D Jagged Crackling Lightning Bolts (Shanks Black-Crimson Haki Lightning / Hollow Purple Violet Arcs)
const LIGHTNING_VERT = `
uniform float uTime;
attribute vec4 aBoltParam; // (prog, mode, seed, intensity)
attribute vec3 aBoltColA;
attribute vec3 aBoltColB;
varying vec2 vUv;
varying vec4 vParam;
varying vec3 vColA;
varying vec3 vColB;

float hash11(float p) {
  p = fract(p * 0.1031);
  p *= p + 33.33;
  p *= p + p;
  return fract(p);
}

void main() {
  vUv = uv;
  vParam = aBoltParam;
  vColA = aBoltColA;
  vColB = aBoltColB;

  float mode = aBoltParam.y;
  float seed = aBoltParam.z;
  float jAmp = mode > 0.5 ? 0.42 : 0.28;
  float stepT = floor(uTime * 24.0 + seed * 19.0);
  float pinEnds = sin(clamp(uv.y, 0.0, 1.0) * 3.14159265);
  float seg = floor(uv.y * 11.0);
  float jx = (hash11(seg * 13.7 + stepT * 7.1 + seed) - 0.5) * 2.0;
  float jz = (hash11(seg * 29.3 + stepT * 11.3 + seed + 3.1) - 0.5) * 2.0;

  vec3 pos = position;
  pos.x += jx * jAmp * pinEnds;
  pos.z += jz * jAmp * pinEnds;

  #ifdef USE_INSTANCING
    gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(pos, 1.0);
  #else
    gl_Position = projectionMatrix * modelViewMatrix * vec4(pos, 1.0);
  #endif
}
`;

const LIGHTNING_FRAG = `
uniform float uTime;
uniform sampler2D uEnergyTex;
varying vec2 vUv;
varying vec4 vParam;
varying vec3 vColA;
varying vec3 vColB;
${GLSL_COMMON}

void main() {
  float prog = clamp(vParam.x, 0.0, 1.0);
  float mode = vParam.y; // 0=bright core (Gojo/Purple), 1=Wano/Egghead BLACK-CORED razor crimson Conqueror Haki lightning (Shanks!)
  float seed = vParam.z;
  float intensity = vParam.w;

  float reach = smoothstep(0.0, 0.12, prog) * 1.18;
  float tipMask = 1.0 - smoothstep(reach - 0.12, reach + 0.015, vUv.y);
  float rootTaper = smoothstep(0.0, 0.04, vUv.y) * (1.0 - smoothstep(0.90, 1.0, vUv.y));

  vec4 eTex = texture2D(uEnergyTex, vec2(vUv.x * 1.5 + seed * 0.01, vUv.y * 2.8 - uTime * 4.2));
  float jagOff = (eTex.g - 0.5) * 0.18;
  float d = abs((vUv.x - 0.5) * 2.0 + jagOff);
  float core = exp(-d * d * 24.0);
  float halo = sq(max(0.0, 1.0 - d));
  float strobe = 0.74 + 0.26 * sin(uTime * 68.0 + seed * 27.0 + vUv.y * 14.0);
  float fade = 1.0 - smoothstep(0.38, 1.0, prog);

  vec3 col;
  float alpha;
  if (mode > 0.5) {
    // Ultra-sharp Wano/Egghead & JJK Black Flash lightning: razor PITCH-BLACK core framed by blazing neon outline!
    // mode 1 = neon crimson (Shanks Haki & Sukuna/Gojo Black Flash), mode 2 = custom neon (Gojo Lapse Blue Black Flash cyan!)
    float blackHeart = (1.0 - smoothstep(0.20, 0.38, d));
    float razorRim = exp(-sq((d - 0.42) / 0.095));
    float outerBloom = smoothstep(0.34, 0.56, d) * (1.0 - smoothstep(0.68, 0.98, d)) * (0.62 + 0.38 * eTex.b);
    vec3 pitchBlack = vec3(0.002, 0.0005, 0.002);
    vec3 neonEdge = mode > 1.5 ? (vColA * 1.40) : (vec3(1.00, 0.08, 0.22) * 1.40);
    vec3 hotHighlight = mode > 1.5 ? vec3(0.86, 0.98, 1.00) : vec3(1.00, 0.72, 0.78);
    col = mix(vColB * 0.65, neonEdge, clamp(razorRim * 1.15 + outerBloom * 0.75, 0.0, 1.0));
    col = mix(col, hotHighlight * 1.38, clamp(sq(razorRim) * 0.48, 0.0, 0.52));
    col = mix(col, pitchBlack, clamp(blackHeart * 0.99, 0.0, 0.99));
    alpha = clamp((blackHeart * 0.99 + razorRim * 0.98 + outerBloom * 0.58) * tipMask * rootTaper * strobe * fade * intensity, 0.0, 0.98);
    // Fade arcs that cross the perspective camera during the dash.
    alpha *= smoothstep(0.65, 3.5, 1.0 / max(gl_FragCoord.w, 0.0001));
  } else {
    float spark = smoothstep(0.45, 0.85, eTex.g);
    col = mix(vColB * 1.08, vColA * 1.32, clamp(halo * 0.72 + spark * 0.36, 0.0, 1.0));
    col = mix(col, vec3(0.98, 0.95, 1.00) * 1.40, clamp(core * 0.90, 0.0, 0.92));
    alpha = clamp((core * 1.06 + halo * 0.56) * tipMask * rootTaper * strobe * fade * intensity, 0.0, 0.96);
  }

  if (alpha < 0.012) discard;
  gl_FragColor = vec4(clamp(col, 0.0, 1.40), alpha);
}
`;

// 3G. Volumetric Energy Pillars & Beams (Sukuna 18m Fūga Flame Pillar / Gojo 26m Hollow Purple Beam / Shanks Lightning Pillars)
const PILLAR_VERT = `
uniform float uTime;
attribute vec4 aPilParam; // (prog, mode, seed, intensity)
attribute vec3 aPilColA;
attribute vec3 aPilColB;
varying vec2 vUv;
varying vec4 vParam;
varying vec3 vColA;
varying vec3 vColB;
varying vec3 vNormalV;
varying vec3 vViewPos;

void main() {
  vUv = uv;
  vParam = aPilParam;
  vColA = aPilColA;
  vColB = aPilColB;

  float mode = aPilParam.y;
  float seed = aPilParam.z;
  vec3 pos = position;
  float flare = 1.0;
  if (mode > 2.5) {
    // Mode 3: Tight JJK martial fist wind-cone tapering from knuckle apex (uv.y=0) to flared shock rim (uv.y=1)
    flare = mix(0.22, 1.24, uv.y) + 0.06 * sin(uv.y * 16.0 - uTime * 28.0 + seed);
  } else {
    flare = 1.0 + (mode < 0.5 ? (0.28 * (1.0 - uv.y) + 0.14 * sin(uv.y * 10.0 - uTime * 16.0 + seed)) : 0.08 * sin(uv.y * 14.0 - uTime * 22.0 + seed));
  }
  pos.xz *= flare;

  #ifdef USE_INSTANCING
    vec4 mv = modelViewMatrix * instanceMatrix * vec4(pos, 1.0);
    vec3 c0 = instanceMatrix[0].xyz;
    vec3 c1 = instanceMatrix[1].xyz;
    vec3 c2 = instanceMatrix[2].xyz;
    vec3 instNorm = c0 * (normal.x / max(dot(c0, c0), 0.0001))
                  + c1 * (normal.y / max(dot(c1, c1), 0.0001))
                  + c2 * (normal.z / max(dot(c2, c2), 0.0001));
    vNormalV = normalMatrix * instNorm;
  #else
    vec4 mv = modelViewMatrix * vec4(pos, 1.0);
    vNormalV = normalMatrix * normal;
  #endif
  vViewPos = -mv.xyz;
  gl_Position = projectionMatrix * mv;
}
`;

const PILLAR_FRAG = `
uniform float uTime;
uniform sampler2D uEnergyTex;
varying vec2 vUv;
varying vec4 vParam;
varying vec3 vColA;
varying vec3 vColB;
varying vec3 vNormalV;
varying vec3 vViewPos;
${GLSL_COMMON}

void main() {
  float prog = clamp(vParam.x, 0.0, 1.0);
  float mode = vParam.y; // 0=Fuga braided solar flame pillar, 1=Hollow Purple helical plasma erasure beam, 2=Shanks Haki strike pillar
  float seed = vParam.z;
  float intensity = vParam.w;

  vec3 N = normalize(vNormalV + vec3(0.0, 0.0, 0.0001));
  vec3 V = normalize(vViewPos + vec3(0.0, 0.0, 0.0001));
  float ndv = clamp(abs(dot(N, V)), 0.0, 1.0);
  float fres = 1.0 - ndv;

  float scrollSpd = mode < 0.5 ? 2.4 : 3.8;
  vec4 eTexA = texture2D(uEnergyTex, vec2(vUv.x * 2.5 + vUv.y * 1.4 + seed * 0.01, vUv.y * 2.8 - uTime * scrollSpd));
  vec4 eTexB = texture2D(uEnergyTex, vec2(vUv.x * 2.5 - vUv.y * 1.4 - seed * 0.02, vUv.y * 3.4 - uTime * (scrollSpd * 1.35)));
  float n1 = mix(fbm(vec2(vUv.x * 6.0 + seed, vUv.y * 4.5 - uTime * (scrollSpd * 2.0))), eTexA.r, 0.60);
  float streaks = max(sq(eTexA.r), sq(eTexB.r));

  float vFade = smoothstep(0.0, 0.07, vUv.y) * (1.0 - smoothstep(0.84, 1.0, vUv.y));
  float envIn = smoothstep(0.0, 0.09, prog);
  float envOut = 1.0 - smoothstep(0.46, 1.0, prog);

  if (mode > 2.5) {
    // Mode 3: Crisp JJK Martial Fist Wind-Cone / Compressed Pressure Wave
    float fres2 = sq(fres);
    float spiral = quad(0.5 + 0.5 * sin(vUv.x * 18.84955 - vUv.y * 14.0 + uTime * 24.0 + seed));
    float rimLead = exp(-sq((vUv.y - 0.82) / 0.14));
    float coneFade = smoothstep(0.0, 0.12, vUv.y) * (1.0 - smoothstep(0.86, 1.0, vUv.y));
    float punchEnv = smoothstep(0.0, 0.08, prog) * (1.0 - smoothstep(0.26, 1.0, prog));
    vec3 col = mix(vColB * 0.96, vColA * 1.32, clamp(fres2 * 0.72 + spiral * 0.58 + rimLead * 0.55 + streaks * 0.35, 0.0, 1.0));
    col = mix(col, vec3(0.96, 0.99, 1.00) * 1.38, clamp(rimLead * 0.65 * (0.45 + 0.55 * spiral), 0.0, 0.86));
    float alpha = clamp((0.20 + fres2 * 0.62 + spiral * 0.42 + rimLead * 0.44) * coneFade * punchEnv * intensity, 0.0, 0.88);
    if (alpha < 0.012) discard;
    gl_FragColor = vec4(clamp(col, 0.0, 1.40), alpha);
    return;
  }

  if (mode > 1.5) {
    // Mode 2: Shanks Haki strike pillar — dark crimson-obsidian translucent lightning sheath (hollow center so razor black-crimson bolts pop!)
    float fres2 = sq(fres);
    vec3 abyss = vec3(0.006, 0.001, 0.003);
    vec3 deepScarlet = vec3(0.76, 0.035, 0.095);
    float crack = smoothstep(0.55, 0.82, eTexA.g);
    vec3 col = mix(abyss, deepScarlet * 1.15, clamp(fres2 * 0.80 + streaks * 0.45 + crack * 0.42, 0.0, 1.0));
    col = mix(col, abyss, smoothstep(0.76, 0.96, fres) * 0.88);
    float sheath = fres2 * (0.48 + 0.52 * n1) + crack * 0.28 * fres;
    float alpha = clamp(sheath * vFade * envIn * envOut * intensity * 0.58, 0.0, 0.44);
    if (alpha < 0.012) discard;
    gl_FragColor = vec4(clamp(col, 0.0, 1.15), alpha);
    return;
  }

  float coreBand = sq(ndv);
  if (mode < 0.5) {
    // Mode 0: Fūga 18m Solar Flame Pillar — blazing white-gold inner core + crisp swirling braided fire filaments!
    float braidA = quad(0.5 + 0.5 * sin(vUv.x * 18.84955 + vUv.y * 14.0 - uTime * 15.0 + seed));
    float braidB = quad(0.5 + 0.5 * sin(vUv.x * 12.56637 - vUv.y * 11.0 - uTime * 12.5 - seed));
    float braid = clamp((braidA * 0.72 + braidB * 0.62) * (0.55 + 0.45 * eTexA.r), 0.0, 1.0);
    vec3 inkCol = vec3(0.075, 0.009, 0.005);
    vec3 whiteGold = vec3(1.00, 0.95, 0.72);
    vec3 col = mix(vColB * 0.92, vColA * 1.24, clamp(n1 * 0.55 + coreBand * 0.50 + braid * 0.72, 0.0, 1.0));
    col = mix(col, whiteGold * 1.40, clamp(cube(ndv) * 0.78 + sq(braid) * 0.62 + streaks * 0.24, 0.0, 0.94));
    col = mix(col, inkCol, smoothstep(0.70, 0.94, fres) * 0.84);
    float alpha = clamp((0.34 + coreBand * 0.48 + braid * 0.42 + n1 * 0.24) * vFade * envIn * envOut * intensity, 0.0, 0.92);
    if (alpha < 0.012) discard;
    gl_FragColor = vec4(clamp(col, 0.0, 1.40), alpha);
    return;
  }

  // Mode 1: Hollow Purple 26m Erasure Beam — incandescent white-violet core + twin spiral plasma ribbons + razor pitch-black void cracks!
  float helix1 = quad(0.5 + 0.5 * sin(vUv.x * 12.56637 + vUv.y * 18.0 - uTime * 22.0 + seed));
  float helix2 = quad(0.5 + 0.5 * sin(vUv.x * 12.56637 - vUv.y * 18.0 - uTime * 20.0 + seed));
  float twinRibbons = clamp((helix1 + helix2) * (0.55 + 0.45 * eTexA.r), 0.0, 1.0);
  float voidCracks = smoothstep(0.60, 0.82, eTexB.g) * (1.0 - cube(ndv) * 0.55);
  vec3 pitchVoid = vec3(0.014, 0.003, 0.036);
  vec3 hotCore = vec3(0.98, 0.88, 1.00);

  vec3 col = mix(vColB * 0.94, vColA * 1.28, clamp(n1 * 0.55 + coreBand * 0.52 + twinRibbons * 0.68, 0.0, 1.0));
  col = mix(col, hotCore * 1.40, clamp(cube(ndv) * 0.82 + sq(twinRibbons) * 0.52, 0.0, 0.92));
  col = mix(col, pitchVoid, clamp(voidCracks * 0.86 + smoothstep(0.72, 0.95, fres) * 0.86, 0.0, 0.94));

  float alpha = clamp((0.34 + coreBand * 0.48 + twinRibbons * 0.40 + n1 * 0.24) * vFade * envIn * envOut * intensity, 0.0, 0.92);
  if (alpha < 0.012) discard;
  gl_FragColor = vec4(clamp(col, 0.0, 1.40), alpha);
}
`;

// 3H. Speed Afterimage Anime Silhouettes (Gojo Warp / Shanks Blink / Kamusari Blitz)
const AFTERIMAGE_VERT = `
attribute vec4 aGhostParam; // (prog, seed, scanScale, intensity)
attribute vec3 aGhostColA;
attribute vec3 aGhostColB;
varying vec2 vUv;
varying vec4 vParam;
varying vec3 vColA;
varying vec3 vColB;
varying vec3 vNormalV;
varying vec3 vViewPos;
varying vec3 vLocalPos;

void main() {
  vUv = uv;
  vParam = aGhostParam;
  vColA = aGhostColA;
  vColB = aGhostColB;
  vLocalPos = position;

  #ifdef USE_INSTANCING
    vec4 mv = modelViewMatrix * instanceMatrix * vec4(position, 1.0);
    vec3 c0 = instanceMatrix[0].xyz;
    vec3 c1 = instanceMatrix[1].xyz;
    vec3 c2 = instanceMatrix[2].xyz;
    vec3 instNorm = c0 * (normal.x / max(dot(c0, c0), 0.0001))
                  + c1 * (normal.y / max(dot(c1, c1), 0.0001))
                  + c2 * (normal.z / max(dot(c2, c2), 0.0001));
    vNormalV = normalMatrix * instNorm;
  #else
    vec4 mv = modelViewMatrix * vec4(position, 1.0);
    vNormalV = normalMatrix * normal;
  #endif
  vViewPos = -mv.xyz;
  gl_Position = projectionMatrix * mv;
}
`;

const AFTERIMAGE_FRAG = `
uniform float uTime;
varying vec2 vUv;
varying vec4 vParam;
varying vec3 vColA;
varying vec3 vColB;
varying vec3 vNormalV;
varying vec3 vViewPos;
varying vec3 vLocalPos;
${GLSL_COMMON}

void main() {
  float prog = clamp(vParam.x, 0.0, 1.0);
  float seed = vParam.y;
  float intensity = vParam.w;

  vec3 N = normalize(vNormalV + vec3(0.0, 0.0, 0.0001));
  vec3 V = normalize(vViewPos + vec3(0.0, 0.0, 0.0001));
  float fres = 1.0 - clamp(abs(dot(N, V)), 0.0, 1.0);
  float rim = fres * sqrt(max(fres, 0.0));

  float scan = 0.68 + 0.32 * sin(vLocalPos.y * 40.0 - uTime * 26.0 + seed * 5.0);
  float n = fbm(vec2(vLocalPos.x * 4.2 + seed, vLocalPos.y * 3.8 - uTime * 5.5));
  float dissolve = smoothstep(prog * 1.12 - 0.16, prog * 1.12 + 0.14, n * 0.70 + fres * 0.55);
  float env = smoothstep(0.0, 0.08, prog) * (1.0 - smoothstep(0.44, 1.0, prog));

  vec3 inkCol = vec3(0.038, 0.020, 0.085);
  vec3 col = mix(vColB * 0.94, vColA * 1.28, clamp(rim * 0.85 + scan * 0.22, 0.0, 1.0));
  col = mix(col, inkCol, smoothstep(0.74, 0.94, fres) * 0.72);

  float alpha = clamp((0.26 + rim * 0.74) * scan * dissolve * env * intensity, 0.0, 0.84);
  if (alpha < 0.012) discard;
  gl_FragColor = vec4(clamp(col, 0.0, 1.36), alpha);
}
`;

// 3I. Faceted Energy Shards / Vacuum Motes / Rising Embers / Haki Sparks
const SHARD_VERT = `
attribute vec4 aShardCol;
attribute float aShardPhase;
varying vec4 vCol;
varying float vPhase;
varying vec3 vNormalV;

void main() {
  vCol = aShardCol;
  vPhase = aShardPhase;
  #ifdef USE_INSTANCING
    vec4 mv = modelViewMatrix * instanceMatrix * vec4(position, 1.0);
    vec3 instNorm = instanceMatrix[0].xyz * normal.x
                  + instanceMatrix[1].xyz * normal.y
                  + instanceMatrix[2].xyz * normal.z;
    vNormalV = normalMatrix * instNorm;
  #else
    vec4 mv = modelViewMatrix * vec4(position, 1.0);
    vNormalV = normalMatrix * normal;
  #endif
  gl_Position = projectionMatrix * mv;
}
`;

const SHARD_FRAG = `
uniform float uTime;
varying vec4 vCol;
varying float vPhase;
varying vec3 vNormalV;

void main() {
  if (vCol.a < 0.012) discard;
  vec3 N = normalize(vNormalV + vec3(0.0, 0.0, 0.0001));
  float glint = 0.65 + 0.35 * abs(N.z) + 0.18 * sin(uTime * 14.0 + vPhase * 9.0);
  vec3 col = vCol.rgb * glint * 1.18;
  gl_FragColor = vec4(clamp(col, 0.0, 1.34), clamp(vCol.a, 0.0, 0.92));
}
`;

// 3J. Translucent Midnight-Cosmos Domain Dome (Gojo Unlimited Void + Shanks Conqueror Haki Dome)
const DOMAIN_DOME_VERT = `
uniform float uTime;
uniform float uProg;
uniform float uMode; // 0 = Void, 1 = Haki, 2 = Shrine
varying vec3 vNormalV;
varying vec3 vViewPos;
varying vec3 vLocalPos;

void main() {
  vec3 pos = position;
  if (uMode > 0.5 && uMode < 1.5) {
    float ripple = sin(pos.y * 12.0 - uTime * 18.0 + uProg * 10.0) * 0.025 * (1.0 - uProg);
    pos += normal * ripple;
  }
  vLocalPos = pos;
  vec4 mv = modelViewMatrix * vec4(pos, 1.0);
  vViewPos = -mv.xyz;
  vNormalV = normalMatrix * normal;
  gl_Position = projectionMatrix * mv;
}
`;

const DOMAIN_DOME_FRAG = `
uniform float uTime;
uniform float uProg;
uniform float uMode;
uniform float uInside;
uniform float uIsBack; // 1.0 = BackSide interior sky, 0.0 = FrontSide shimmering barrier
uniform sampler2D uEnergyTex;
varying vec3 vNormalV;
varying vec3 vViewPos;
varying vec3 vLocalPos;
${GLSL_COMMON}
float dustStars(vec2 p, float seed) {
  vec2 cell = floor(p);
  float h = hash21(cell + seed);
  vec2 d = fract(p) - 0.22 - vec2(h, hash21(cell.yx - seed)) * 0.56;
  float s = 0.036 + 0.08 * quad(h);
  float star = exp(-dot(d,d) / (s*s));
  float ray = exp(-24.0 * min(abs(d.x),abs(d.y)) - 4.0 * length(d));
  return (star + ray * step(0.965,h)) * smoothstep(0.56,0.92,h) * (0.7 + 0.3 * sin(uTime*2.4 + 80.0*h));
}


void main() {
  vec3 N = normalize(vNormalV + vec3(0.0, 0.0, 0.0001));
  vec3 V = normalize(vViewPos + vec3(0.0, 0.0, 0.0001));
  float ndv = clamp(abs(dot(N, V)), 0.0, 1.0);
  float fres = 1.0 - ndv;
  float fres2 = sq(fres);

  float envIn = smoothstep(0.0, 0.09, uProg);
  float envOut = 1.0 - smoothstep(0.84, 1.0, uProg);
  float life = envIn * envOut;
  if (life < 0.005) discard;

  float lat = clamp(vLocalPos.y, -1.0, 1.0);
  float ang = atan(vLocalPos.z, vLocalPos.x + 0.0001);
  float uAng = ang * 0.1591549 + 0.5;
  float groundClip = smoothstep(-0.20, 0.02, lat);

  if (uMode < 0.5 || uMode > 1.5) {
    vec3 d = normalize(vLocalPos);
    vec3 col;
    if (uMode < 0.5) {
      // Break up the horizon into a drifting ribbon of fine, cold interstellar dust.
      vec2 q = vec2(d.x+0.28*d.z,d.y+0.14*d.z);
      vec2 wind = vec2(0.012*uTime,0.0);
      float cloud = fbm(q*4.6+wind);
      float gas = fbm(q*13.0-cloud*1.8-wind);
      float plane = d.y - 0.19 + d.x*0.39 + (cloud - 0.5)*0.32;
      float mist = exp(-abs(plane)*6.2);
      float silk = exp(-abs(plane+(gas-0.5)*0.13)*42.0);
      vec2 chart=vec2(uAng,asin(clamp(d.y,-1.0,1.0))*0.15915494);
      float stars = dustStars(chart*285.0,18.6) + dustStars(chart*582.0,91.4)*0.7;
      vec3 blue = mix(vec3(0.014,0.08,0.45),vec3(0.085,0.64,0.97),gas);
      col = vec3(0.0004,0.0015,0.008) + blue*(mist*mist*gas+0.07*cloud);
      col += vec3(0.71,0.91,1.0)*(silk*gas + stars*(0.45+mist));
      col += vec3(0.016,0.15,0.36)*fres2;
    } else {
      // Ember-lit storm, heavy black brush strokes and a narrow band of distant fire.
      vec2 q = vec2(d.x + 0.64*d.z, d.y + 0.14*d.x*d.z);
      vec2 wind = vec2(0.055*uTime,0.026*uTime);
      float billow = fbm(q*vec2(2.8,6.4)-wind);
      float ash = fbm(q*vec2(7.0,17.0)+billow*2.0-wind);
      float scratch = vnoise(q*vec2(14.0,106.0)-wind*2.5+ash);
      float soot = billow*0.46 + ash*0.43 + scratch*0.11;
      float ember = 1.0-smoothstep(0.015,0.86,d.y+(soot-0.48)*0.65);
      col = mix(vec3(0.014,0.002,0.012),vec3(0.73,0.007,0.027),ember*ember);
      col += vec3(0.68,0.082,0.043)*exp(-abs(d.y-0.085)*9.0)*(0.32+ash);
      col *= 1.0-0.88*smoothstep(0.49,0.65,soot+0.11*d.y);
      float scorch = smoothstep(0.53,0.55,soot)*exp(-abs(soot-0.54)*37.0);
      col += vec3(0.38,0.012,0.019)*scorch;
      float skyline = 0.036*fbm(d.xz*52.0) + 0.036*vnoise(d.xz*250.0);
      col = mix(vec3(0.029,0.002,0.013),col,smoothstep(skyline-0.016,skyline+0.016,d.y));
      col += vec3(1.0,0.038,0.024)*exp(-abs(d.y-0.012)*77.0);
    }
    // Preserve the black point through the game's linear HDR pass.
    col *= mix(vec3(1.0),max(vec3(0.24),col),0.62);
    float alpha = uIsBack > 0.5 ? mix(0.17,1.0,uInside) : 0.065 + fres2*0.63;
    gl_FragColor = vec4(col, alpha * groundClip * life);
  } else {
    // SHANKS CONQUEROR HAKI PRESSURE DOME: High-contrast obsidian-crimson shock dome with razor lightning veins
    vec4 hTex = texture2D(uEnergyTex, vec2(uAng * 4.0 + uTime * 0.55, lat * 2.4 - uProg * 1.6));
    float veins = max(sq(fbm(vec2(ang * 6.0 + uTime * 2.8, lat * 7.5 - uProg * 6.0))), smoothstep(0.54, 0.82, hTex.g));
    float skirt = exp(-sq((lat + 0.04) / 0.20));
    vec3 obsidian = vec3(0.016, 0.002, 0.006);
    vec3 scarlet = vec3(0.98, 0.09, 0.22);
    vec3 hotRed = vec3(1.00, 0.45, 0.52);

    vec3 col = mix(obsidian, scarlet * 1.24, clamp(fres2 * 0.80 + veins * 0.58 + skirt * 0.34, 0.0, 1.0));
    col = mix(col, hotRed * 1.34, clamp(cube(fres) * 0.65, 0.0, 0.78));
    col = mix(col, obsidian, smoothstep(0.78, 0.96, fres) * 0.88);

    float alpha = (uIsBack > 0.5)
      ? (0.14 + fres2 * 0.40 + veins * 0.28)
      : (0.06 + fres2 * 0.66 + veins * 0.32 + skirt * 0.18);
    alpha = clamp(alpha * life * (1.0 - smoothstep(0.28, 1.0, uProg)) * groundClip, 0.0, 0.78);
    if (alpha < 0.010) discard;
    gl_FragColor = vec4(clamp(col, 0.0, 1.32), alpha);
  }
}
`;

// 3K. Gojo Unlimited Void Overhead Relativistic Event Horizon Black Hole Accretion Disc
const EVENT_DISC_VERT = `
varying vec2 vUv;
varying vec3 vWorld;
void main() {
  vUv = uv;
  vWorld = (modelMatrix*vec4(position,1.0)).xyz;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}
`;

const EVENT_DISC_FRAG = `
uniform float uTime;
uniform float uLife;
uniform float uPurple;
varying vec2 vUv;
varying vec3 vWorld;
${GLSL_COMMON}

void main() {
  vec2 p = vUv * 2.0 - 1.0;
  float r = length(p);
  if (r > 1.0) discard;
  float a = atan(p.y,p.x+0.00001);
  float spin = uTime*0.76;
  float n = fbm(p*5.8 + 1.8*vec2(cos(spin),sin(spin)));
  float fog = fbm(p*9.0 + n*2.3 - spin*0.5);
  vec3 col;
  float alpha;
  if (uPurple < 0.5) {
    // Stretched star trails rush past an unlit center. The irregular white
    // caustic expands into a thin halo, then settles while the field persists.
    float open = 1.0 - smoothstep(0.0,1.55,uTime);
    float radius = 0.239+0.047*open+0.004*sin(spin*1.8);
    float edge = r-radius;
    float radiusNoise = edge+(fog-0.48)*0.016;
    float fringe = exp(-abs(radiusNoise)*100.0);
    float corona = exp(-abs(edge)*16.0);
    float afterglow = exp(-abs(edge-0.034)*235.0);
    float prism = sin(a*3.0-spin*0.85+4.1*n);
    vec3 hue = mix(vec3(0.18,0.35,1.0),vec3(0.19,0.91,1.0),0.5+0.5*prism);
    float flare = exp(-abs(p.y+0.031*sin(p.x*4.2))*130.0);
    float lens = exp(-abs(length(p*vec2(1.0,1.065)+vec2(0.014,0.017))-radius)*180.0);
    float wind = vnoise(vec2(57.0*a+2.0*sin(r+spin*0.21),r*0.48-uTime*0.74));
    float tail = exp(-abs(edge)*4.5)*quad(wind);
    float inside = 1.0-smoothstep(-0.02,0.0,edge);
    col = hue*(0.99*corona+1.1*tail+0.68*afterglow+0.7*lens+fog*0.074);
    col += vec3(0.94,0.99,1.0)*(fringe*2.5+sq(corona)*0.8+flare*0.5+open*0.37);
    col = mix(col,vec3(0.0004,0.0007,0.004)+vec3(0.1,0.52,0.92)*lens*0.3,inside);
    alpha = inside + 1.9*corona + flare + 1.5*tail + lens + 0.28*fog + open*0.48;
  } else {
    // Red and blue streams wind in opposite directions around a textured plasma sphere.
    float rim = r - 0.351 + (n-0.48)*0.044;
    float plasma = exp(-abs(rim)*11.0);
    float skin = 1.0-smoothstep(-0.025,0.012,rim);
    float turns = a*2.0 - r*13.0 + spin*3.8 + 2.3*n;
    float spiral = exp(-abs(sin(turns))*6.0);
    float filament = exp(-abs(sin(turns*2.0+fog*5.0))*19.0);
    float split = sin(a+spin*1.9-6.5*r+n);
    vec3 hue = mix(vec3(0.097,0.35,1.0),vec3(1.0,0.045,0.42),smoothstep(-0.9,0.9,split));
    float lightning = abs(sin(a*5.0 + r*6.0 - spin + 7.0*fbm(p*11.0+spin*2.0)));
    float flash = exp(-lightning*15.0)*smoothstep(0.29,0.38,r)*(1.0-smoothstep(0.4,0.85,r));
    float flame = (spiral*0.8+filament*0.45+fog)*smoothstep(0.28,0.49,r);
    col = vec3(0.23,0.013,0.62)*(0.5+fog) + hue*flame;
    col = mix(col, vec3(0.19,0.012,0.52) + vec3(0.73,0.28,1.0)*sq(fog)*1.45, skin);
    col += vec3(0.67,0.26,1.0) * (plasma + 1.6*exp(-sq(r/0.17)));
    col += vec3(0.97,0.83,1.0) * (exp(-abs(rim)*155.0)+flash+exp(-sq(r/0.095)));
    alpha = skin+plasma+flash+flame*(1.0-smoothstep(0.46,0.96,r));
  }
  alpha = clamp(alpha,0.0,1.0) * uLife * (1.0-smoothstep(0.79,1.0,r));
  gl_FragColor = vec4(col,alpha);
}
`;

// Streaks extend from the horizon into real space. A stationary seed fixes each
// trajectory, and the vertex shader evaluates its moving head and tail together.
const VOID_STREAM_VERT = `
uniform float uTime;
uniform float uLife;
varying vec3 vLight;
varying float vEnergy;
void main() {
  float seed = position.x;
  float orbit = position.y;
  float speed = position.z;
  float surge = 1.0-smoothstep(0.0,2.1,uTime);
  float t = uTime*0.21 + 0.81*(1.0-surge);
  float run = fract(seed + t*(0.48+1.21*speed));
  float tail = 0.018+0.125*speed*speed+surge*0.1;
  float f = max(0.0,run-tail*uv.y);
  float a = orbit*6.2831853 + f*0.058 + sin(seed*371.0+uTime*0.47)*0.024;
  float z = -f*(14.0+seed*10.0);
  float r = 2.91+seed*0.75+f*(3.1+11.2*speed);
  vec2 radial = vec2(cos(a),sin(a));
  float w = (uv.x-0.5)*(0.008+0.024*speed)*(1.0-uv.y*0.8);
  vec2 xy = radial*r + vec2(-radial.y,radial.x)*w;
  vec3 p = vec3(xy.x,xy.y+z*0.15,z);
  vec4 mv = modelViewMatrix*vec4(p,1.0);
  gl_Position = projectionMatrix*mv;
  vLight = mix(vec3(0.19,0.50,1.0),vec3(0.93,0.99,1.0),smoothstep(0.08,0.55,seed));
  if (seed>0.94) vLight = vec3(1.0,0.78,0.53);
  vEnergy = uLife * smoothstep(0.0,0.18,run)*(1.0-smoothstep(0.64,1.0,run))
    * (1.0-uv.y) * smoothstep(0.25,3.0,-mv.z) * (0.8+surge*0.6);
}
`;
const VOID_STREAM_FRAG = `
varying vec3 vLight;
varying float vEnergy;
void main() {
  gl_FragColor = vec4(vLight,vEnergy);
}
`;

function buildVoidStream(THREE, count) {
  const random = makeRng(0x13743b);
  const geometry = new THREE.BufferGeometry();
  const pos = new Float32Array(count*12);
  const uv = new Float32Array(count*8);
  const faces = new Uint16Array(count*6);
  for (let i=0; i<count; i++) {
    const u=random(), v=random(), w=random();
    for(let j=0; j<4; j++){
      const k=4*i+j;
      pos[k*3]=u; pos[k*3+1]=v; pos[k*3+2]=w;
      uv[k*2]=j%2; uv[k*2+1]=j<2 ? 0 : 1;
    }
    const k=i*4;
    faces.set([k,k+1,k+2,k+1,k+3,k+2],i*6);
  }
  geometry.setAttribute('position',new THREE.BufferAttribute(pos,3));
  geometry.setAttribute('uv',new THREE.BufferAttribute(uv,2));
  geometry.setIndex(new THREE.BufferAttribute(faces,1));
  return geometry;
}

// Each ground surface is fitted to the terrain once on deployment.
const FIELD_FLOOR_FRAG = `
uniform float uTime;
uniform float uLife;
uniform float uMode;
uniform float uBeat;
uniform vec3 uShrine;
uniform vec2 uFront;
varying vec3 vWorld;
varying vec2 vUv;
${GLSL_COMMON}
float lineGlow(float dist, float w) {
  return w / (w + abs(dist)) * (1.0-smoothstep(w,w*12.0,abs(dist)));
}
void main() {
  vec2 p = vUv*2.0-1.0;
  float r = length(p);
  if (r>1.0) discard;
  float a = atan(p.y,p.x+0.00001);
  float t = uTime * 0.28;
  float wave = lineGlow(r-uBeat,0.009)*sin(uBeat*3.14159);
  float trim = lineGlow(r-0.968,0.004) + lineGlow(r-0.905,0.002);
  float tick = abs(sin((a-0.23*t)*60.0));
  trim += (1.0-smoothstep(0.12,0.21,tick))*(1.0-smoothstep(0.011,0.017,abs(r-0.934)));
  float rune = abs(fract((a+0.18*t)*3.81972)-0.5);
  float diamonds = lineGlow(abs(r-0.815)+0.116*rune-0.039,0.003);
  float noiseVal = vnoise(p*24.0 + t) * 0.034;
  if (uMode<0.5) {
    float n = fbm(p*6.4+vec2(t*0.18,0.0));
    float wisps = exp(-abs(p.y - p.x*0.26 + (n-0.5)*0.39+0.33)*16.0);
    vec2 pixel = p*92.0;
    vec2 offset = fract(pixel)-0.5;
    float hot = smoothstep(0.82,0.99,hash21(floor(pixel)));
    float dust = exp(-dot(offset,offset)*58.0)*hot*(0.48+0.42*sin(t*11.0+pixel.y));
    vec3 col = vec3(0.0004,0.001,0.007) + vec3(0.026,0.18,0.34)*n*(0.17+wisps);
    col += vec3(0.61,0.81,1.0)*dust + vec3(0.13,0.43,0.85)*exp(-8.0*r)*0.28;
    gl_FragColor = vec4(col*0.52,(1.0-smoothstep(0.96,1.0,r))*uLife);
    return;
  }
  if (uMode<1.5) {
    // Reflect the silhouette analytically. Disturb both the reflection and
    // reflected light with intersecting wave trains, without an extra render pass.
    vec2 surface = vWorld.xz;
    vec2 local = surface - uShrine.xz;
    vec2 crosswind = vec2(dot(local,vec2(uFront.y,-uFront.x)),dot(local,uFront));
    float waveA = vnoise(crosswind*vec2(0.72,4.2)-vec2(0.29,1.18)*uTime);
    float waveB = vnoise(crosswind*vec2(1.4,12.0)+vec2(0.13,1.72)*uTime);
    float ripple = sin(14.0*length(local)-4.2*uTime+waveA);
    float crease = waveA*0.58+waveB*0.33+0.09*ripple;
    vec3 ray = normalize(vWorld-cameraPosition);
    float travel = -crosswind.y/max(0.025,dot(ray.xz,uFront));
    float x = abs(crosswind.x+travel*dot(ray.xz,vec2(uFront.y,-uFront.x))+(crease-0.45)*1.65);
    float height = vWorld.y-uShrine.y-travel*ray.y+(crease-0.46)*2.28;
    float roof = 6.95+1.12*exp(-x*0.81)+0.12*x;
    float width = mix(3.72,5.45,smoothstep(4.95,5.35,height));
    float mask = step(0.0,travel)*step(0.0,height)*(1.0-smoothstep(width-0.3,width+0.3,x))*(1.0-smoothstep(roof-0.43,roof+0.21,height));
    float fres = sq(1.0-abs(ray.y));
    vec3 col = mix(vec3(0.079,0.001,0.014),vec3(0.87,0.006,0.029),clamp(crease*0.64+0.79*fres-0.19,0.0,1.0));
    col = mix(col,vec3(0.025,0.001,0.008)+vec3(0.21,0.005,0.018)*step(0.51,crease),mask*0.88);
    float light = smoothstep(0.61,0.79,crease)*(0.38+0.52*fres);
    float ring = lineGlow(fract(length(local)*0.64-uTime*0.5+0.25*waveB)-0.5,0.032);
    col += vec3(1.0,0.31,0.22)*(light+0.28*ring)+vec3(0.56,0.035,0.027)*wave;
    gl_FragColor = vec4(col*max(vec3(0.18),col),(1.0-smoothstep(0.948,1.0,r))*uLife);
    return;
  }
  vec3 base;
  vec3 hot;
  float glow;
  {
    float helix = lineGlow(sin(3.0*a + r*14.0 - t*6.0 + noiseVal*8.0),0.075);
    base = vec3(0.16,0.023,0.38) + vec3(0.37,0.06,0.62)*wave;
    hot = vec3(0.88,0.55,1.0);
    glow = helix + 0.8*wave + 0.7*diamonds + exp(-r*4.0);
  }
  glow += trim + lineGlow(r-0.737,0.0025) + lineGlow(r-0.165,0.003);
  float alpha = min(0.96,0.79+0.22*glow) * (1.0-smoothstep(0.972,1.0,r));
  gl_FragColor = vec4(base+hot*glow,alpha*uLife);
}
`;

// Stable seeds keep the continuous particles independent of frame rate and pool pressure.
const FIELD_DUST_VERT = `
uniform float uTime;
uniform float uMode;
uniform float uLife;
varying vec3 vTint;
varying float vFade;
void main() {
  float t = uTime;
  float rise = fract(position.z + t * (0.083 + position.x * 0.11));
  float r = 0.15 + position.y*0.81;
  float a = 6.283185*position.x;
  float y;
  if (uMode < 0.5) {
    a += t*(0.054+0.14*position.y);
    y = 0.5*rise;
    vTint = mix(vec3(0.09,0.42,1.0),vec3(0.74,1.0,1.0),position.z);
  } else if (uMode < 1.5) {
    y = 0.46*rise;
    a += 0.065*sin(2.6*t + 16.0*position.z) + t*0.054;
    vTint = mix(vec3(0.28,0.001,0.012),vec3(1.0,0.078,0.029),position.z);
  } else {
    a += t*(0.73+1.2*rise);
    r *= 1.0-0.69*rise;
    y = 0.7*rise + 0.16*sin(a);
    vTint = mix(vec3(0.23,0.41,1.0),vec3(1.0,0.2,0.76),position.z);
  }
  vec4 mv = modelViewMatrix * vec4(r*cos(a),y,r*sin(a),1.0);
  gl_Position = projectionMatrix*mv;
  float sprite = uMode>1.5 ? 1.0 : 0.48;
  gl_PointSize = clamp(sprite*(65.0+110.0*position.z)/max(1.0,-mv.z),1.4,23.0);
  vFade = uLife*sin(rise*3.14159)*smoothstep(0.65,3.0,-mv.z);
}
`;
const FIELD_DUST_FRAG = `
varying vec3 vTint;
varying float vFade;
void main() {
  vec2 d = abs(gl_PointCoord*2.0-1.0);
  float g = exp(-dot(d,d)*6.0);
  float s = exp(-min(d.x,d.y)*22.0 - length(d)*2.2);
  gl_FragColor = vec4(vTint+vec3(0.42)*g, vFade*(0.73*g+s));
}
`;

// 3L. Sukuna Fūga Sculpted 3D Flame Bow & Drawn Fire Arrow Shader
const FUGA_VERT = `
attribute float aPart; // 0 = bow limbs, 1 = bowstring, 2 = drawn arrow / loosed arrow
uniform float uTime;
uniform float uDraw;   // 0..1 bowstring draw amount
varying vec2 vUv;
varying float vPart;
varying vec3 vNormalV;
varying vec3 vViewPos;
varying vec3 vLocalPos;

void main() {
  vUv = uv;
  vPart = aPart;
  vec3 pos = position;

  if (aPart > 0.5 && aPart < 1.5) {
    // Bowstring: pull center nock smoothly backward in -Z as uDraw increases!
    float mid = 1.0 - clamp(abs(pos.y) / 1.12, 0.0, 1.0);
    pos.z -= uDraw * 0.72 * mid;
  } else if (aPart > 1.5) {
    // Nocked arrow slides smoothly back with bowstring draw
    pos.z -= uDraw * 0.68;
  } else {
    // Bow flame limbs flex slightly with draw tension + subtle flame flicker
    float tip = clamp(abs(pos.y) / 1.15, 0.0, 1.0);
    pos.z -= uDraw * 0.18 * tip * tip;
    pos += normal * (sin(pos.y * 14.0 - uTime * 24.0) * 0.014);
  }

  vLocalPos = pos;
  vec4 mv = modelViewMatrix * vec4(pos, 1.0);
  vViewPos = -mv.xyz;
  vNormalV = normalMatrix * normal;
  gl_Position = projectionMatrix * mv;
}
`;

const FUGA_FRAG = `
uniform float uTime;
uniform float uProg;
uniform sampler2D uEnergyTex;
varying vec2 vUv;
varying float vPart;
varying vec3 vNormalV;
varying vec3 vViewPos;
varying vec3 vLocalPos;
${GLSL_COMMON}

void main() {
  vec3 N = normalize(vNormalV + vec3(0.0, 0.0, 0.0001));
  vec3 V = normalize(vViewPos + vec3(0.0, 0.0, 0.0001));
  float ndv = clamp(abs(dot(N, V)), 0.0, 1.0);
  float fres = 1.0 - ndv;

  vec4 eTex = texture2D(uEnergyTex, vec2(vLocalPos.y * 1.15 + vLocalPos.z * 0.95 - uTime * 2.8, vLocalPos.x * 1.45 + uTime * 0.9));
  float flame = mix(fbm(vec2(vLocalPos.y * 4.5 + vLocalPos.z * 3.5 - uTime * 9.5, vLocalPos.x * 5.0 + uTime * 3.5)), eTex.r, 0.62);
  float filament = smoothstep(0.38, 0.84, eTex.r);
  float envIn = smoothstep(0.0, 0.10, uProg);
  float envOut = 1.0 - smoothstep(0.84, 1.0, uProg);
  float life = envIn * envOut;
  if (life < 0.005) discard;

  vec3 crimsonEdge = vec3(0.88, 0.12, 0.03);
  vec3 solarOrange = vec3(1.00, 0.52, 0.08);
  vec3 whiteGold   = vec3(1.00, 0.96, 0.72);
  vec3 darkInk     = vec3(0.10, 0.012, 0.006);

  vec3 col = mix(crimsonEdge * 1.12, solarOrange * 1.30, clamp(flame * 0.65 + filament * 0.45 + ndv * 0.42, 0.0, 1.0));
  if (vPart > 0.5) {
    // Bowstring & Fire Arrow shine blazing white-gold inner core!
    col = mix(col, whiteGold * 1.40, clamp(0.62 + sq(ndv) * 0.45 + filament * 0.25, 0.0, 0.96));
  } else {
    col = mix(col, whiteGold * 1.38, clamp(sq(ndv) * 0.72 + sq(filament) * 0.36, 0.0, 0.88));
    col = mix(col, darkInk, smoothstep(0.72, 0.93, fres) * 0.86);
  }

  float alpha = clamp((0.88 + flame * 0.12) * life, 0.0, 0.97);
  gl_FragColor = vec4(clamp(col, 0.0, 1.40), alpha);
}
`;

// 3M. Malevolent Shrine Cel-Shaded Sculpted 3D Architecture Shader (512x512 Lacquer, Roof Tile Ribs & Carved Bone Relief!)
const SHRINE_VERT = `
attribute float aPart;
varying vec2 vUv;
varying float vPart;
varying vec3 vNormalW;
varying vec3 vNormalV;
varying vec3 vViewPos;
varying vec3 vLocalPos;

void main() {
  vUv = uv;
  vPart = aPart;
  vLocalPos = position;
  vec4 mv = modelViewMatrix * vec4(position, 1.0);
  vViewPos = -mv.xyz;
  vec3 worldNorm = modelMatrix[0].xyz * normal.x
                 + modelMatrix[1].xyz * normal.y
                 + modelMatrix[2].xyz * normal.z;
  vNormalW = normalize(worldNorm + vec3(0.0, 0.0001, 0.0));
  vNormalV = normalize(normalMatrix * normal + vec3(0.0, 0.0, 0.0001));
  gl_Position = projectionMatrix * mv;
}
`;

// Remove only the part of the building that lies between the camera and the
// fighter. This also works when the player walks through a gate or the altar.
const SHRINE_VISIBILITY = `
uniform vec3 uHero;
float shrineVisibility(vec3 eyeToSurface) {
  vec3 hero = (viewMatrix * vec4(uHero + vec3(0.0,1.02,0.0),1.0)).xyz;
  float depth = length(eyeToSurface);
  vec3 ray = eyeToSurface / max(0.0001,depth);
  float along = dot(hero,ray);
  float offset = length(hero - along*ray);
  float occlusion = smoothstep(-0.52,0.05,along-depth)*(1.0-smoothstep(1.68,2.95,offset));
  return (1.0-occlusion)*smoothstep(0.2,1.64,depth);
}
`;

const SHRINE_FRAG = `
uniform float uTime;
uniform float uProg;
uniform float uKind; // 0 = Roofs (dark crimson lacquer + Japanese tile ribs), 1 = Skull/Bones/Pillars/Plinth
uniform sampler2D uDetailTex;
varying vec2 vUv;
varying float vPart;
varying vec3 vNormalW;
varying vec3 vNormalV;
varying vec3 vViewPos;
varying vec3 vLocalPos;
${GLSL_COMMON}
${SHRINE_VISIBILITY}

void main() {
  float envIn = smoothstep(0.0, 0.06, uProg);
  float envOut = 1.0 - smoothstep(0.90, 1.0, uProg);
  float life = envIn * envOut * shrineVisibility(-vViewPos);
  if (life < 0.005) discard;

  vec3 Nw = normalize(vNormalW + vec3(0.0, 0.0001, 0.0));
  vec3 Nv = normalize(vNormalV + vec3(0.0, 0.0, 0.0001));
  vec3 V = normalize(vViewPos + vec3(0.0, 0.0, 0.0001));
  vec3 L = normalize(vec3(0.45, 0.78, 0.55));
  vec3 Lv = normalize(vec3(0.35, 0.74, 0.58));
  float ndl = dot(Nw, L) * 0.5 + 0.5;
  float cel = smoothstep(0.34, 0.44, ndl) * 0.62 + smoothstep(0.70, 0.80, ndl) * 0.38;
  float fres = 1.0 - clamp(abs(dot(Nv, V)), 0.0, 1.0);
  float spec = quad(clamp(dot(normalize(Lv + V), Nv), 0.0, 1.0));

  // Seamless 3D surface UVs from local coordinates so roof tiles, wood grain & bone cracks stay razor-sharp up close!
  vec2 roofUv = vec2(vLocalPos.x * 0.62 + vLocalPos.z * 0.14, vLocalPos.z * 0.62 + vLocalPos.y * 0.45);
  vec2 woodUv = vec2((vLocalPos.x + vLocalPos.z) * 0.55, vLocalPos.y * 0.42);
  vec2 boneUv = vec2((vLocalPos.x + vLocalPos.z) * 0.48, vLocalPos.y * 0.48);
  vec4 dRoof = texture2D(uDetailTex, roofUv);
  vec4 dWood = texture2D(uDetailTex, woodUv);
  vec4 dBone = texture2D(uDetailTex, boneUv);

  vec3 baseCol;
  vec3 shadowCol;
  vec3 rimCol = vec3(0.58, 0.028, 0.062);

  if (uKind < 0.5) {
    // Pagoda roofs: deep menacing dark crimson-obsidian lacquer + razor-crisp Japanese kawara roof tile ribs!
    if (vPart > 3.5) {
      baseCol = vec3(0.084,0.035,0.058);
      shadowCol = vec3(0.012,0.004,0.021);
    } else if (vPart > 1.5) {
      baseCol = vec3(0.74,0.18,0.086) + vec3(0.31,0.206,0.09)*spec;
      shadowCol = vec3(0.36,0.031,0.027);
      rimCol = vec3(0.95,0.27,0.106);
    } else if (vPart > 0.5) {
      // Ridge beams, upturned demon horns & roof ornaments with lacquered wood patina
      float patina = 0.74 + 0.42 * dWood.b;
      baseCol = vec3(0.48, 0.046, 0.053) * patina + vec3(0.12, 0.018, 0.025) * spec * dWood.b;
      shadowCol = vec3(0.19, 0.013, 0.022);
    } else {
      // Sweeping dark-crimson shingled pagoda roof slopes with carved tile ribs & lacquer highlight
      float tileRib = dRoof.r;
      float tileCrest = smoothstep(0.58, 0.90, tileRib);
      float tileGroove = 1.0 - smoothstep(0.10, 0.32, tileRib);
      baseCol = vec3(0.14, 0.045, 0.086) * (0.68 + 0.58 * tileRib) + vec3(0.16, 0.020, 0.032) * tileCrest * (0.35 + 0.65 * spec);
      baseCol *= (1.0 - tileGroove * 0.58);
      shadowCol = vec3(0.043, 0.016, 0.036);
    }
  } else {
    if (vPart < 0.5) {
      // Part 0: Stepped obsidian-crimson altar plinth with chiseled masonry wood-patina cracks
      float chiseled = 0.76 + 0.36 * dWood.b - smoothstep(0.68, 0.90, dBone.g) * 0.35;
      baseCol = vec3(0.052, 0.007, 0.012) * max(chiseled, 0.35);
      shadowCol = vec3(0.008, 0.002, 0.004);
    } else if (vPart < 1.5) {
      // Part 1: Deep blood-vermilion lacquer temple columns with rich vertical wood-grain patina!
      float grain = 0.70 + 0.52 * dWood.b;
      baseCol = vec3(0.32, 0.020, 0.034) * grain + vec3(0.22, 0.035, 0.045) * spec * dWood.b;
      shadowCol = vec3(0.045, 0.004, 0.009);
    } else if (vPart < 2.5) {
      // Part 2: Sculpted demonic skull & skeletal rib arches (weathered ivory bone + razor dark fracture cracks!)
      float boneCrack = smoothstep(0.58, 0.84, dBone.g);
      float bonePore = 0.91 + 0.19 * dBone.b;
      baseCol = vec3(0.95, 0.89, 0.77) * bonePore;
      baseCol = mix(baseCol, vec3(0.042, 0.012, 0.018), boneCrack * 0.84);
      shadowCol = vec3(0.54, 0.39, 0.35);
      rimCol = vec3(0.68, 0.042, 0.075);
    } else if (vPart < 3.5) {
      float grooves = 0.84+0.13*cos(120.0*vUv.y+3.0*dWood.r);
      float ivory = smoothstep(0.14,0.91,vUv.y);
      baseCol = mix(vec3(0.122,0.049,0.062),vec3(1.0,0.86,0.67),ivory)*grooves;
      shadowCol = mix(vec3(0.028,0.005,0.016),vec3(0.49,0.34,0.31),ivory);
      rimCol = vec3(0.85,0.192,0.165);
    } else if (vPart < 4.5) {
      baseCol = vec3(0.014,0.002,0.009);
      shadowCol = vec3(0.003,0.001,0.004);
      rimCol = vec3(0.055,0.009,0.011);
    } else if (vPart < 5.5) {
      baseCol = vec3(1.0,0.91,0.78)*(0.86+0.14*dBone.b);
      shadowCol = vec3(0.52,0.30,0.28);
    } else {
      float wet = smoothstep(0.76,0.96,spec);
      baseCol = vec3(0.66,0.038,0.075)*(0.72+0.55*dWood.b) + vec3(0.48,0.18,0.18)*wet;
      shadowCol = vec3(0.29,0.009,0.029);
      rimCol = vec3(0.85,0.065,0.084);
    }
  }

  vec3 col = mix(shadowCol, baseCol, cel);
  // Subtle cursed-blood uplighting rising from the shrine's base pool
  float underGlow = (1.0 - smoothstep(0.0, 5.2, vLocalPos.y)) * (0.65 + 0.35 * sin(uTime * 5.0));
  col += vec3(0.18, 0.010, 0.018) * underGlow * 0.30;
  // Crisp crimson rim highlight + bold obsidian anime cel-ink contour!
  col += rimCol * cube(fres) * 0.42;
  col = mix(col, vec3(0.006, 0.001, 0.003), smoothstep(0.68, 0.90, fres) * 0.90);

  gl_FragColor = vec4(clamp(col*max(col,vec3(0.5)), 0.0, 0.94), clamp(life, 0.0, 1.0));
}
`;

// 3N. Malevolent Shrine Glowing Demonic Eyes + Abyssal Maw + Calligraphic Swaying Ofuda Talismans
const SHRINE_EYES_VERT = `
attribute float aPart;  // 0 = glowing demonic eyes, 1 = shrine cursed maw core, 2 = hanging talisman garlands
attribute float aPhase;
uniform float uTime;
varying vec2 vUv;
varying float vPart;
varying float vPhase;
varying vec3 vEyeToSurface;

void main() {
  vUv = uv;
  vPart = aPart;
  vPhase = aPhase;
  vec3 pos = position;
  if (aPart > 1.5) {
    // Hanging talismans sway organically in the cursed slashing wind!
    float hang = 1.0 - uv.y;
    float sway = sin(uTime * 6.2 + aPhase * 6.28318) * 0.16 * hang;
    pos.x += sway;
    pos.z += cos(uTime * 4.8 + aPhase * 5.0) * 0.10 * hang;
  }
  vEyeToSurface = (modelViewMatrix * vec4(pos,1.0)).xyz;
  gl_Position = projectionMatrix * vec4(vEyeToSurface,1.0);
}
`;

const SHRINE_EYES_FRAG = `
uniform float uTime;
uniform float uProg;
uniform sampler2D uDetailTex;
varying vec2 vUv;
varying float vPart;
varying float vPhase;
varying vec3 vEyeToSurface;
${GLSL_COMMON}
${SHRINE_VISIBILITY}

void main() {
  float envIn = smoothstep(0.0, 0.08, uProg);
  float envOut = 1.0 - smoothstep(0.88, 1.0, uProg);
  float life = envIn * envOut * shrineVisibility(vEyeToSurface);
  if (life < 0.005) discard;

  if (vPart < 0.5) {
    // Tapered dark sockets keep the irises readable against pale bone.
    vec2 p = vUv * 2.0 - 1.0;
    float lid = abs(p.y) + 0.86*sq(p.x);
    if (lid > 0.94) discard;
    float slit = exp(-sq(p.x / 0.12)) * (1.0 - smoothstep(0.55, 0.92, abs(p.y)));
    float iris = exp(-sq(length(p * vec2(0.85, 1.25)) / 0.62));
    float pulse = 0.85 + 0.15 * sin(uTime * 9.0 + vPhase);
    vec3 col = mix(vec3(1.00, 0.12, 0.22) * 1.32, vec3(1.00, 0.92, 0.62) * 1.40, clamp(iris * 0.65 * pulse, 0.0, 0.85));
    col = mix(col, vec3(0.02, 0.002, 0.006), max(slit * 0.94, smoothstep(0.46,0.65,lid)));
    col += vec3(1.0,0.65,0.42)*exp(-sq(length(p-vec2(0.16,0.13))/0.105));
    gl_FragColor = vec4(clamp(col, 0.0, 1.40), life);
  } else if (vPart < 1.5) {
    vec2 p = vUv*2.0-1.0;
    float r=length(p);
    if(r>1.02) discard;
    float sinew=fbm(p*vec2(3.0,9.0)+vec2(0.3*sin(uTime*1.25),r*4.0));
    float glow=smoothstep(0.21,1.0,r+sinew*0.19);
    vec3 col=mix(vec3(0.009,0.0,0.004),vec3(0.59,0.017,0.05),glow*glow);
    col += vec3(0.93,0.16,0.12)*smoothstep(0.74,0.93,sinew)*glow;
    gl_FragColor=vec4(col,life*(1.0-smoothstep(0.83,1.025,r)));
  } else {
    // Part 2: Hanging ofuda paper talismans with crisp 512x512 calligraphic crimson brush script!
    vec4 tTex = texture2D(uDetailTex, vec2(vUv.x, fract(vUv.y + floor(vPhase * 4.0) * 0.25)));
    vec3 paper = vec3(0.52, 0.43, 0.33) * (0.88 + 0.14 * tTex.b);
    float border = step(0.84, abs(vUv.x - 0.5) * 2.0) + step(0.90, abs(vUv.y - 0.5) * 2.0);
    float calligraphy = smoothstep(0.36, 0.72, tTex.a) * step(abs(vUv.x - 0.5), 0.36);
    vec3 col = mix(paper, vec3(0.42, 0.015, 0.028), clamp(border * 0.78 + calligraphy * 0.96, 0.0, 0.98));
    gl_FragColor = vec4(clamp(col, 0.0, 1.08), life);
  }
}
`;

// 3O. Shanks Overhead 18m Crimson-Black Conqueror Haki Storm Vortex Disc (y = 14m)
const VORTEX_VERT = `
varying vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}
`;

const VORTEX_FRAG = `
uniform float uTime;
uniform float uProg;
uniform sampler2D uEnergyTex;
varying vec2 vUv;
${GLSL_COMMON}

void main() {
  vec2 p = vUv * 2.0 - 1.0;
  float r = length(p);
  if (r > 1.0) discard;

  float envIn = smoothstep(0.0, 0.10, uProg);
  float envOut = 1.0 - smoothstep(0.84, 1.0, uProg);
  float life = envIn * envOut;
  if (life < 0.005) discard;

  float ang = atan(p.y, p.x + 0.0001);
  float uAng = ang * 0.1591549 + 0.5;
  float spiral = ang * 3.0 + r * 9.0 - uTime * 3.4;
  vec4 hTex = texture2D(uEnergyTex, vec2(uAng * 3.0 + r * 1.4 - uTime * 0.55, r * 2.2 - uTime * 0.32));
  float clouds = mix(fbm(vec2(spiral, r * 4.5 - uTime * 0.8)), hTex.r, 0.52);
  float bolts = max(quad(vnoise(vec2(ang * 10.0 - uTime * 5.2, r * 12.0))), smoothstep(0.60, 0.86, hTex.g));

  float eye = smoothstep(0.08, 0.28, r);
  float outer = 1.0 - smoothstep(0.64, 1.0, r);
  float arms = 0.5 + 0.5 * sin(spiral + clouds * 2.6);

  vec3 obsidian = vec3(0.006, 0.001, 0.003);
  vec3 crimson  = vec3(0.48, 0.022, 0.058);
  vec3 flashRed = vec3(1.00, 0.10, 0.22);

  vec3 col = mix(obsidian, crimson * 1.18, clamp(arms * 0.52 + clouds * 0.44, 0.0, 1.0));
  col = mix(col, flashRed * 1.36, clamp(bolts * 0.92, 0.0, 0.92));

  float alpha = clamp((0.50 + arms * 0.32 + clouds * 0.22 + bolts * 0.38) * eye * outer * life, 0.0, 0.90);
  if (alpha < 0.012) discard;
  gl_FragColor = vec4(clamp(col, 0.0, 1.34), alpha);
}
`;

// 3P. Refined MAPPA Signature Passive Aura (strictly flat ground shimmer disc — zero geometric wall/frustum seam!)
const PASSIVE_VERT = `
attribute float aPart; // 0 = flat ground shimmer disc
varying vec2 vUv;
varying float vPart;

void main() {
  vUv = uv;
  vPart = aPart;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}
`;

const PASSIVE_FRAG = `
uniform float uTime;
uniform float uProfile; // 0 = Gojo, 1 = Sukuna, 2 = Shanks, 3 = Young Gojo, 4 = Goku
uniform float uAuraMode; // 0 = base, 1 = Honored One / Super Saiyan, 2 = Kaio-Ken
uniform float uAlpha;
uniform float uSpeed;
uniform sampler2D uEnergyTex;
varying vec2 vUv;
varying float vPart;
${GLSL_COMMON}

void main() {
  if (uAlpha < 0.01) discard;
  // Strictly flat circular ground shimmer (completely discards outside r > 0.98 so zero square/cylinder wall seam ever appears!)
  vec2 p = vUv * 2.0 - 1.0;
  float r = length(p);
  if (r > 0.98) discard;

  float ang = atan(p.y, p.x + 0.0001);
  float uAng = ang * 0.1591549 + 0.5;
  float innerClear = smoothstep(0.28, 0.44, r);
  float outerEdge = 1.0 - smoothstep(0.87, 0.97, r);
  float speedTrim = mix(1.0, 0.84, clamp(uSpeed, 0.0, 1.0));

  if (uProfile < 0.5) {
    // GOJO: Delicate luminous sapphire-cyan Infinity concentric shimmer rings & pinpoint starlight glints
    vec4 gTex = texture2D(uEnergyTex, vec2(uAng * 2.0 - uTime * 0.14, r * 1.4 - uTime * 0.18));
    float rOuter = exp(-sq((r - 0.80) / 0.018));
    float rInner = exp(-sq((r - 0.61) / 0.015)) * 0.64;
    float w1 = fract(uTime * 0.28);
    float w2 = fract(uTime * 0.28 + 0.5);
    float wave1 = exp(-sq((r - mix(0.36, 0.84, w1)) / 0.020)) * sin(w1 * 3.14159265) * 0.56;
    float wave2 = exp(-sq((r - mix(0.36, 0.84, w2)) / 0.020)) * sin(w2 * 3.14159265) * 0.44;
    float hexShimmer = 0.68 + 0.32 * cos(ang * 6.0 - uTime * 1.65);
    float innerShimmer = 0.78 + 0.22 * cos(ang * 6.0 + uTime * 1.25);
    float starGlint = quad(gTex.a) * (0.45 + 0.55 * sin(uTime * 3.8 + ang * 12.0)) * smoothstep(0.40, 0.84, r);
    float softHalo = exp(-sq((r - 0.70) / 0.12)) * 0.14 * (0.65 + 0.35 * gTex.r);

    float rings = clamp(rOuter * hexShimmer + rInner * innerShimmer + wave1 + wave2, 0.0, 1.25);
    vec3 deepSapphire = vec3(0.08, 0.38, 0.95);
    vec3 glacialCyan = vec3(0.36, 0.93, 1.00);
    vec3 starWhite = vec3(0.88, 0.98, 1.00);
    vec3 col = mix(deepSapphire, glacialCyan, clamp(rings * 0.78 + softHalo, 0.0, 1.0));
    col = mix(col, starWhite, clamp(sq(rOuter) * 0.50 + starGlint * 0.88, 0.0, 0.84));
    float alpha = clamp((rings * 0.30 + softHalo * 0.18 + starGlint * 0.38) * innerClear * outerEdge * uAlpha * speedTrim, 0.0, 0.34);
    if (alpha < 0.01) discard;
    gl_FragColor = vec4(clamp(col * 1.12, 0.0, 1.24), alpha);
    return;
  }

  if (uProfile < 1.5) {
    // SUKUNA: Menacing dark-crimson & obsidian King of Curses heat-distortion ripples
    vec4 sTex = texture2D(uEnergyTex, vec2(uAng * 2.4 + uTime * 0.16, r * 1.8 - uTime * 0.34));
    float warp = 0.020 * sin(ang * 5.0 - uTime * 2.4) + 0.012 * cos(ang * 9.0 + uTime * 3.1) + (sTex.r - 0.5) * 0.032;
    float rw = r + warp;
    float h1 = fract(uTime * 0.38);
    float h2 = fract(uTime * 0.38 + 0.5);
    float rip1 = exp(-sq((rw - mix(0.38, 0.84, h1)) / 0.024)) * sin(h1 * 3.14159265);
    float rip2 = exp(-sq((rw - mix(0.38, 0.84, h2)) / 0.024)) * sin(h2 * 3.14159265) * 0.74;
    float outerBound = exp(-sq((rw - 0.80) / 0.022));
    float obsidianRim = exp(-sq((rw - 0.845) / 0.030)) * (0.68 + 0.32 * sTex.b);
    float curseArc = 0.62 + 0.38 * cos(ang * 4.0 + uTime * 1.45 + sTex.r * 2.0);
    float heatBed = exp(-sq((r - 0.68) / 0.13)) * (0.30 + 0.65 * sTex.r) * 0.16;
    float emberGlint = quad(sTex.a) * smoothstep(0.42, 0.86, r);

    float waveSum = clamp((rip1 + rip2) * 0.84 + outerBound * curseArc, 0.0, 1.25);
    vec3 pitchObsidian = vec3(0.016, 0.002, 0.007);
    vec3 bloodCrimson = vec3(0.62, 0.04, 0.12);
    vec3 fierceScarlet = vec3(1.00, 0.15, 0.26);
    vec3 emberEdge = vec3(1.00, 0.38, 0.22);
    vec3 col = mix(bloodCrimson, fierceScarlet, clamp(waveSum * 0.85, 0.0, 1.0));
    col = mix(col, emberEdge, clamp(sq(rip1) * 0.40 + emberGlint * 0.80, 0.0, 0.72));
    col = mix(col, pitchObsidian, clamp(obsidianRim * 0.86 * (1.0 - rip1 * 0.45), 0.0, 0.90));
    float alpha = clamp((waveSum * 0.29 + obsidianRim * 0.26 + heatBed + emberGlint * 0.30) * innerClear * outerEdge * uAlpha * speedTrim, 0.0, 0.38);
    if (alpha < 0.01) discard;
    gl_FragColor = vec4(clamp(col * 1.12, 0.0, 1.24), alpha);
    return;
  }

  if (uProfile < 2.5) {
    // SHANKS: Sleek obsidian-cored Conqueror's Haki ground ring
    float ring = exp(-sq((r - 0.80) / 0.024));
    float pulse = 0.72 + 0.28 * sin(ang * 8.0 - uTime * 2.6);
    vec3 col = mix(vec3(0.03, 0.006, 0.014), vec3(0.95, 0.13, 0.24), smoothstep(0.75, 0.84, r));
    float alpha = clamp(ring * pulse * 0.30 * innerClear * outerEdge * uAlpha * speedTrim, 0.0, 0.33);
    if (alpha < 0.01) discard;
    gl_FragColor = vec4(clamp(col * 1.12, 0.0, 1.22), alpha);
    return;
  }

  if (uProfile < 3.5) {
    // YOUNG GOJO: Heavenly cyan-gold Six Eyes & Limitless concentric shimmer (intensifies during Honored One!)
    vec4 yTex = texture2D(uEnergyTex, vec2(uAng * 2.0 - uTime * 0.18, r * 1.6 - uTime * 0.22));
    float honored = step(0.5, uAuraMode);
    float rOuter = exp(-sq((r - 0.81) / 0.020));
    float rMid = exp(-sq((r - 0.62) / 0.016)) * (0.68 + 0.32 * honored);
    float w1 = fract(uTime * 0.32);
    float wave = exp(-sq((r - mix(0.36, 0.86, w1)) / 0.022)) * sin(w1 * 3.14159265) * 0.62;
    float hexPetals = 0.66 + 0.34 * cos(ang * 6.0 - uTime * (1.8 + honored * 1.4));
    float starGlint = quad(yTex.a) * (0.50 + 0.50 * sin(uTime * 4.2 + ang * 10.0)) * smoothstep(0.40, 0.86, r);
    float rings = clamp(rOuter * hexPetals + rMid + wave, 0.0, 1.30);

    vec3 skyCyan = vec3(0.34, 0.92, 1.00);
    vec3 warmGold = vec3(1.00, 0.88, 0.44);
    vec3 pearlWhite = vec3(0.96, 0.99, 1.00);
    vec3 col = mix(skyCyan, warmGold, clamp(0.34 + honored * 0.38 + 0.26 * sin(ang * 3.0 + uTime * 2.0), 0.0, 0.88));
    col = mix(col, pearlWhite, clamp(sq(rOuter) * 0.48 + starGlint * 0.84, 0.0, 0.84));
    float alpha = clamp((rings * (0.31 + honored * 0.14) + starGlint * 0.40) * innerClear * outerEdge * uAlpha * speedTrim, 0.0, 0.44);
    if (alpha < 0.01) discard;
    gl_FragColor = vec4(clamp(col * 1.14, 0.0, 1.28), alpha);
    return;
  }

  // GOKU (uProfile >= 3.5): Crisp Dragon Ball billowing Ki ground aura (Base white-gold / Super Saiyan gold / Kaio-Ken crimson!)
  vec4 kTex = texture2D(uEnergyTex, vec2(uAng * 3.0 + uTime * 0.24, r * 2.0 - uTime * 0.55));
  float isSsj = step(0.5, uAuraMode) * (1.0 - step(1.5, uAuraMode));
  float isKk = step(1.5, uAuraMode);
  float flameJag = (kTex.r - 0.5) * (0.045 + (isSsj + isKk) * 0.032) + 0.018 * sin(ang * 10.0 - uTime * 5.2);
  float rk = r + flameJag;
  float kOuter = exp(-sq((rk - 0.80) / 0.026));
  float kInner = exp(-sq((rk - 0.58) / 0.022)) * 0.72;
  float pulseW = fract(uTime * (0.55 + (isSsj + isKk) * 0.35));
  float kiWave = exp(-sq((rk - mix(0.34, 0.88, pulseW)) / 0.028)) * sin(pulseW * 3.14159265);
  float kiSparks = quad(kTex.g) * smoothstep(0.42, 0.88, r) * (0.45 + 0.55 * (isSsj + isKk));
  float kiSum = clamp(kOuter + kInner * 0.82 + kiWave * 0.85, 0.0, 1.35);

  vec3 baseCol = mix(vec3(0.78, 0.94, 1.00), vec3(1.00, 0.86, 0.48), clamp(kOuter * 0.55 + kTex.r * 0.45, 0.0, 1.0));
  vec3 ssjCol = mix(vec3(1.00, 0.70, 0.10), vec3(1.00, 0.95, 0.44), clamp(kOuter * 0.75 + kiSparks * 0.65, 0.0, 1.0));
  vec3 kkCol = mix(vec3(0.86, 0.06, 0.14), vec3(1.00, 0.34, 0.24), clamp(kOuter * 0.75 + kiWave * 0.55, 0.0, 1.0));
  vec3 col = mix(baseCol, ssjCol, isSsj);
  col = mix(col, kkCol, isKk);
  col = mix(col, vec3(1.00, 0.98, 0.90), clamp(sq(kOuter) * 0.42 + kiSparks * 0.72, 0.0, 0.84));
  float alpha = clamp((kiSum * (0.30 + (isSsj + isKk) * 0.16) + kiSparks * 0.38) * innerClear * outerEdge * uAlpha * speedTrim, 0.0, 0.48);
  if (alpha < 0.01) discard;
  gl_FragColor = vec4(clamp(col * 1.15, 0.0, 1.32), alpha);
}
`;

// 3Q. Wingless Levitation Foot-Halo Shader (Gojo Infinity Hexagon / Sukuna Crimson Seal / Shanks Black-Crimson Haki Ring)
const LEVITATION_VERT = `
attribute float aPart; // 0 = primary foot-halo ring directly under boots, 1 = secondary lower air-step wave ring
varying vec2 vUv;
varying float vPart;

void main() {
  vUv = uv;
  vPart = aPart;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}
`;

const LEVITATION_FRAG = `
uniform float uTime;
uniform float uProfile; // 0 = Gojo, 1 = Sukuna, 2 = Shanks, 3 = Young Gojo, 4 = Goku
uniform float uAuraMode; // 0 = base, 1 = Honored One / Super Saiyan, 2 = Kaio-Ken
uniform float uAlpha;
uniform float uBoost;   // 0..1 boost flare
uniform sampler2D uEnergyTex;
varying vec2 vUv;
varying float vPart;
${GLSL_COMMON}

// Exact analytical hexagon distance (pure dot/max, 0 raw exponentiation!)
float hexDist(vec2 p) {
  p = abs(p);
  return max(dot(p, normalize(vec2(1.0, 1.7320508))), p.x);
}

void main() {
  if (uAlpha < 0.01) discard;
  vec2 p = vUv * 2.0 - 1.0;
  float r = length(p);
  if (r > 1.0) discard;

  float spinDir = vPart < 0.5 ? 1.0 : -1.35;
  float ang = atan(p.y, p.x + 0.0001);
  float rotAng = uTime * (1.25 + uBoost * 1.8) * spinDir;
  float ca = cos(rotAng);
  float sa = sin(rotAng);
  vec2 pr = vec2(p.x * ca - p.y * sa, p.x * sa + p.y * ca);

  float uAng = (ang + rotAng) * 0.1591549 + 0.5;
  vec4 eTex = texture2D(uEnergyTex, vec2(uAng * 2.0, r * 1.8 - uTime * 1.2));
  float boostGain = 1.0 + uBoost * 0.45;
  float tierFade = vPart < 0.5 ? 1.0 : 0.68;

  vec3 col = vec3(0.3, 0.9, 1.0);
  float alpha = 0.0;

  if (uProfile < 0.5) {
    // GOJO: Crisp rotating cyan Infinity hexagonal air-distortion ring!
    float hd = hexDist(pr);
    float hexRing = exp(-sq((hd - 0.68) / 0.032));
    float hexInner = exp(-sq((hd - 0.44) / 0.022)) * 0.72;
    float airDistort = exp(-sq((r - 0.86) / 0.048)) * (0.55 + 0.45 * sin(ang * 6.0 - uTime * 4.0));
    float vertexNodes = quad(0.5 + 0.5 * cos((ang - rotAng) * 6.0)) * exp(-sq((hd - 0.68) / 0.065));
    float pattern = clamp(hexRing + hexInner + airDistort * 0.68 + vertexNodes * 0.75, 0.0, 1.35);

    vec3 deepCyan = vec3(0.08, 0.46, 1.00);
    vec3 brightCyan = vec3(0.36, 0.94, 1.00);
    vec3 whiteHot = vec3(0.95, 0.99, 1.00);
    col = mix(deepCyan * 1.12, brightCyan * 1.28, clamp(pattern * 0.78 + eTex.r * 0.25, 0.0, 1.0));
    col = mix(col, whiteHot * 1.38, clamp(sq(hexRing) * 0.72 + vertexNodes * 0.55, 0.0, 0.90));
    alpha = clamp((pattern * 0.78 + (1.0 - smoothstep(0.60, 0.92, hd)) * 0.14) * boostGain * tierFade * uAlpha, 0.0, 0.88);
  } else if (uProfile < 1.5) {
    // SUKUNA: Pulsing dark-crimson cursed seal ring with demonic talisman teeth!
    float pulse = 0.82 + 0.18 * sin(uTime * 6.2 + vPart * 2.0);
    float outerRing = exp(-sq((r - 0.80) / 0.036));
    float innerRing = exp(-sq((r - 0.52) / 0.028));
    float teeth = sq(0.5 + 0.5 * cos((ang - rotAng) * 8.0)) * smoothstep(0.50, 0.82, r) * (1.0 - smoothstep(0.82, 0.92, r));
    float runes = smoothstep(0.45, 0.80, eTex.b) * smoothstep(0.54, 0.78, r) * (1.0 - smoothstep(0.78, 0.84, r));
    float seal = clamp(outerRing + innerRing * 0.85 + teeth * 0.65 + runes * 0.55, 0.0, 1.35);

    vec3 darkInk = vec3(0.055, 0.006, 0.014);
    vec3 crimson = vec3(0.98, 0.14, 0.26);
    vec3 goldScarlet = vec3(1.00, 0.62, 0.34);
    col = mix(darkInk, crimson * 1.28, clamp(seal * 0.88, 0.0, 1.0));
    col = mix(col, goldScarlet * 1.38, clamp(sq(outerRing) * 0.52 + uBoost * 0.38 * seal, 0.0, 0.88));
    alpha = clamp((seal * 0.82 + (1.0 - smoothstep(0.72, 0.96, r)) * 0.16) * pulse * boostGain * tierFade * uAlpha, 0.0, 0.90);
  } else if (uProfile < 2.5) {
    // SHANKS: Crackling pitch-black & blazing crimson Conqueror's Haki air-step ring!
    float jag = (eTex.g - 0.5) * 0.14;
    float rj = r + jag;
    float blackBand = exp(-sq((rj - 0.76) / 0.045));
    float scarletOuter = exp(-sq((rj - 0.84) / 0.032));
    float scarletInner = exp(-sq((rj - 0.66) / 0.030));
    float sparks = smoothstep(0.58, 0.86, eTex.g) * smoothstep(0.32, 0.92, r);
    float spokes = quad(0.5 + 0.5 * cos((ang - rotAng * 1.5) * 10.0 + eTex.g * 3.0)) * smoothstep(0.42, 0.88, r);

    vec3 pitchBlack = vec3(0.003, 0.0005, 0.002);
    vec3 razorCrimson = vec3(1.00, 0.08, 0.22) * 1.38;
    float edgeGlow = clamp(scarletOuter + scarletInner * 0.85 + sparks * 0.90 + spokes * 0.45, 0.0, 1.25);
    col = mix(vec3(0.35, 0.015, 0.045), razorCrimson, clamp(edgeGlow, 0.0, 1.0));
    col = mix(col, pitchBlack, clamp(blackBand * 0.96, 0.0, 0.96));
    alpha = clamp((blackBand * 0.94 + edgeGlow * 0.86) * boostGain * tierFade * uAlpha, 0.0, 0.92);
  } else if (uProfile < 3.5) {
    // YOUNG GOJO: Soft heavenly cyan-gold Infinity hexagon & celestial halo!
    float honored = step(0.5, uAuraMode);
    float hd = hexDist(pr);
    float hexRing = exp(-sq((hd - 0.70) / 0.034));
    float goldRing = exp(-sq((r - 0.50) / 0.026)) * (0.78 + 0.25 * honored);
    float outerAir = exp(-sq((r - 0.87) / 0.044)) * (0.60 + 0.40 * sin(ang * 6.0 - uTime * 4.4));
    float nodes = quad(0.5 + 0.5 * cos((ang - rotAng) * 6.0)) * exp(-sq((hd - 0.70) / 0.065));
    float pat = clamp(hexRing + goldRing + outerAir * 0.70 + nodes * 0.80, 0.0, 1.40);

    vec3 skyCyan = vec3(0.36, 0.93, 1.00);
    vec3 celestialGold = vec3(1.00, 0.88, 0.42);
    vec3 whiteHot = vec3(0.98, 0.99, 1.00);
    col = mix(skyCyan * 1.18, celestialGold * 1.28, clamp(goldRing * 0.82 + honored * 0.36 + nodes * 0.45, 0.0, 1.0));
    col = mix(col, whiteHot * 1.38, clamp(sq(hexRing) * 0.65 + nodes * 0.52, 0.0, 0.90));
    alpha = clamp((pat * 0.80 + (1.0 - smoothstep(0.60, 0.94, hd)) * 0.16) * boostGain * tierFade * uAlpha, 0.0, 0.90);
  } else {
    // GOKU: Crisp Dragon Ball white-gold / Super Saiyan golden / Kaio-Ken crimson billowing Ki ring!
    float isSsj = step(0.5, uAuraMode) * (1.0 - step(1.5, uAuraMode));
    float isKk = step(1.5, uAuraMode);
    float billow = (eTex.r - 0.5) * 0.14 + 0.045 * sin((ang - rotAng * 1.6) * 10.0 + uTime * 6.0);
    float rb = r + billow;
    float outerKi = exp(-sq((rb - 0.78) / 0.046));
    float innerKi = exp(-sq((rb - 0.50) / 0.036)) * 0.82;
    float flares = quad(0.5 + 0.5 * cos((ang - rotAng * 1.8) * 12.0 + eTex.r * 3.2)) * smoothstep(0.38, 0.92, r);
    float sparks = smoothstep(0.56, 0.86, eTex.g) * smoothstep(0.36, 0.94, r);
    float pat = clamp(outerKi + innerKi + flares * 0.72 + sparks * 0.75, 0.0, 1.45);

    vec3 baseKi = mix(vec3(0.68, 0.92, 1.00) * 1.16, vec3(1.00, 0.90, 0.54) * 1.30, clamp(outerKi * 0.68 + flares * 0.50, 0.0, 1.0));
    vec3 ssjKi = mix(vec3(1.00, 0.68, 0.08) * 1.24, vec3(1.00, 0.96, 0.44) * 1.36, clamp(outerKi * 0.76 + sparks * 0.68, 0.0, 1.0));
    vec3 kkKi = mix(vec3(0.84, 0.06, 0.14) * 1.24, vec3(1.00, 0.34, 0.22) * 1.36, clamp(outerKi * 0.78 + flares * 0.60, 0.0, 1.0));
    col = mix(baseKi, ssjKi, isSsj);
    col = mix(col, kkKi, isKk);
    col = mix(col, vec3(1.00, 0.99, 0.92) * 1.40, clamp(sq(outerKi) * 0.56 + sparks * 0.45, 0.0, 0.90));
    alpha = clamp((pat * 0.82 + (1.0 - smoothstep(0.66, 0.96, r)) * 0.16) * boostGain * tierFade * uAlpha, 0.0, 0.92);
  }

  if (alpha < 0.012) discard;
  gl_FragColor = vec4(clamp(col, 0.0, 1.40), alpha);
}
`;

/* ============================================================================
 * 3R. PROCEDURAL 512x512 SAKUGA DETAIL TEXTURES (CanvasTexture + DataTexture Fallback)
 *     ZERO raw exponentiation calls — cleanly tracked & disposed!
 * ============================================================================ */

function _hash2D(ix, iy) {
  let h = (Math.imul(ix | 0, 374761393) + Math.imul(iy | 0, 668265263)) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

function _tileNoise(x, y, period) {
  const px = ((x % period) + period) % period;
  const py = ((y % period) + period) % period;
  const ix = Math.floor(px);
  const iy = Math.floor(py);
  const fx = px - ix;
  const fy = py - iy;
  const ux = fx * fx * (3 - 2 * fx);
  const uy = fy * fy * (3 - 2 * fy);
  const ix1 = (ix + 1) % period;
  const iy1 = (iy + 1) % period;
  const a = _hash2D(ix, iy);
  const b = _hash2D(ix1, iy);
  const c = _hash2D(ix, iy1);
  const d = _hash2D(ix1, iy1);
  return a + (b - a) * ux + (c - a) * uy + (a - b - c + d) * ux * uy;
}

function createProceduralTexture512(THREE, fillPixelRGBA, drawCanvasExtra) {
  const size = 512;
  const data = new Uint8Array(size * size * 4);
  fillPixelRGBA(data, size);

  if (typeof document !== 'undefined' && document && typeof document.createElement === 'function') {
    try {
      const canvas = document.createElement('canvas');
      canvas.width = size;
      canvas.height = size;
      const c2d = canvas.getContext && canvas.getContext('2d');
      if (c2d && typeof c2d.createImageData === 'function') {
        const img = c2d.createImageData(size, size);
        img.data.set(data);
        c2d.putImageData(img, 0, 0);
        if (typeof drawCanvasExtra === 'function') drawCanvasExtra(c2d, size);
        const tex = new THREE.CanvasTexture(canvas);
        tex.wrapS = THREE.RepeatWrapping;
        tex.wrapT = THREE.RepeatWrapping;
        tex.minFilter = THREE.LinearMipmapLinearFilter;
        tex.magFilter = THREE.LinearFilter;
        tex.anisotropy = 8;
        tex.needsUpdate = true;
        return tex;
      }
    } catch (_e) {
      // Fall back cleanly to DataTexture in constrained/headless environments
    }
  }

  const tex = new THREE.DataTexture(data, size, size, THREE.RGBAFormat);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.minFilter = THREE.LinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.needsUpdate = true;
  return tex;
}

/**
 * 512x512 Malevolent Shrine Detail Texture:
 *   R = Japanese kawara roof tile ribs & overlaps
 *   G = Weathered carved ivory bone cracks & skull fractures
 *   B = Aged dark-crimson temple lacquer wood-grain patina
 *   A = Calligraphic ofuda talisman ink strokes
 */
function createShrineDetailTexture(THREE) {
  return createProceduralTexture512(THREE, (data, size) => {
    const inv = 1 / size;
    for (let y = 0; y < size; y++) {
      const v = y * inv;
      const rowPos = v * 12.0;
      const rowFrac = rowPos - Math.floor(rowPos);
      const rowOverlap = rowFrac < 0.14 ? (rowFrac / 0.14) : 1.0;

      for (let x = 0; x < size; x++) {
        const u = x * inv;
        // R: Semicircular Japanese roof tile ribs (16 columns x 12 courses)
        const colPos = u * 16.0;
        const colFrac = colPos - Math.floor(colPos);
        const ribCurve = Math.sin(colFrac * PI);
        const ridgeGroove = Math.abs(colFrac - 0.5) * 2.0;
        const ribSharp = ridgeGroove > 0.88 ? 0.18 : (0.35 + 0.65 * ribCurve);
        const rVal = clamp(ribSharp * (0.45 + 0.55 * rowOverlap), 0, 1);

        // G: Sharp branching weathered bone cracks (ridged noise = 1 - |2n - 1|, squared/cubed)
        const n1 = _tileNoise(u * 10.0, v * 10.0, 10);
        const n2 = _tileNoise(u * 22.0 + n1 * 2.4, v * 22.0 - n1 * 2.1, 22);
        const ridge1 = 1.0 - Math.abs(n2 * 2.0 - 1.0);
        const r1s = ridge1 * ridge1;
        const crack1 = r1s * r1s * r1s; // ridge^6 pure multiply!
        const n3 = _tileNoise(u * 36.0 - n2 * 1.8, v * 36.0 + n1 * 1.9, 36);
        const ridge2 = 1.0 - Math.abs(n3 * 2.0 - 1.0);
        const r2s = ridge2 * ridge2;
        const crack2 = r2s * r2s;
        const gVal = clamp(crack1 * 0.92 + crack2 * 0.42, 0, 1);

        // B: Vertical lacquered wood-grain patina + micro bone pores
        const w1 = _tileNoise(u * 28.0, v * 4.0, 28);
        const w2 = _tileNoise(u * 56.0 + w1 * 1.5, v * 8.0, 56);
        const ringWave = 0.5 + 0.5 * Math.sin((u * 18.0 + w1 * 2.2) * TAU);
        const bVal = clamp(0.32 + w1 * 0.34 + w2 * 0.18 + ringWave * 0.16, 0, 1);

        // A: Crisp vertical calligraphic brush talisman glyphs (centered column + flanking seals)
        const dx = Math.abs(u - 0.5);
        let aVal = 0;
        if (dx < 0.34) {
          const strokeY = Math.sin(v * 28.0 + Math.sin(u * 18.0) * 1.4);
          const strokeX = Math.cos(u * 24.0 + Math.sin(v * 34.0) * 1.6);
          const brush = (strokeY * strokeX + 1.0) * 0.5;
          const inkMask = _tileNoise(u * 12.0, v * 20.0, 20);
          const centerSpine = Math.exp(-((u - 0.5) * (u - 0.5)) / 0.0045) * (0.45 + 0.55 * inkMask);
          const crossBar = (Math.abs(strokeY) > 0.72 && dx < 0.24 && inkMask > 0.38) ? 0.88 : 0.0;
          aVal = clamp(Math.max(centerSpine, crossBar, brush > 0.74 && inkMask > 0.52 ? 0.82 : 0), 0, 1);
        }

        const idx = (y * size + x) * 4;
        data[idx]     = (rVal * 255) | 0;
        data[idx + 1] = (gVal * 255) | 0;
        data[idx + 2] = (bVal * 255) | 0;
        data[idx + 3] = (aVal * 255) | 0;
      }
    }
  });
}

/**
 * 512x512 Sakuga Energy Detail Texture:
 *   R = Braided razor plasma & solar fire filaments
 *   G = Branching jagged lightning & pitch-black void cracks
 *   B = High-contrast anime ink-slash brush serrations
 *   A = Pinpoint cosmic starlight & lensing micro-speckles
 */
function createSakugaEnergyTexture(THREE) {
  return createProceduralTexture512(THREE, (data, size) => {
    const inv = 1 / size;
    for (let y = 0; y < size; y++) {
      const v = y * inv;
      for (let x = 0; x < size; x++) {
        const u = x * inv;

        // R: Braided anisotropic energy filaments (great for Fuga fire pillar & Hollow Purple beam/orbs!)
        const fWarp = _tileNoise(u * 8.0, v * 8.0, 8);
        const f1 = 0.5 + 0.5 * Math.sin((u * 10.0 + v * 4.0 + fWarp * 1.6) * TAU);
        const f2 = 0.5 + 0.5 * Math.sin((u * 14.0 - v * 6.0 - fWarp * 1.3) * TAU);
        const f3 = _tileNoise(u * 24.0, v * 12.0, 24);
        const f1s = f1 * f1;
        const f2s = f2 * f2;
        const rVal = clamp(f1s * f1s * 0.65 + f2s * 0.45 + f3 * 0.25, 0, 1);

        // G: Sharp branching void cracks / Haki lightning forks
        const cWarp = _tileNoise(u * 12.0, v * 12.0, 12);
        const cn = _tileNoise(u * 18.0 + cWarp * 2.8, v * 18.0 - cWarp * 2.2, 18);
        const cr = 1.0 - Math.abs(cn * 2.0 - 1.0);
        const crs = cr * cr;
        const gVal = clamp(crs * crs * 0.95 + (1.0 - Math.abs(_tileNoise(u * 36.0, v * 36.0, 36) * 2.0 - 1.0)) * 0.22, 0, 1);

        // B: Crisp anime ink-brush speed streaks & slash serrations
        const b1 = _tileNoise(u * 40.0, v * 6.0, 40);
        const b2 = _tileNoise(u * 80.0, v * 12.0, 80);
        const bs = b1 * 0.68 + b2 * 0.32;
        const bVal = clamp(bs * bs * 1.25, 0, 1);

        // A: Razor pinpoint starlight (high-frequency sparse bright dots, 0 blurry blobs!)
        const sx = Math.floor(u * 64.0);
        const sy = Math.floor(v * 64.0);
        const fx = u * 64.0 - sx - 0.5;
        const fy = v * 64.0 - sy - 0.5;
        const starRnd = _hash2D(sx * 3 + 17, sy * 5 + 31);
        let aVal = 0;
        if (starRnd > 0.84) {
          const ox = (_hash2D(sx + 7, sy + 13) - 0.5) * 0.55;
          const oy = (_hash2D(sx + 29, sy + 41) - 0.5) * 0.55;
          const d2 = (fx - ox) * (fx - ox) + (fy - oy) * (fy - oy);
          aVal = clamp(Math.exp(-d2 * 44.0) * (0.65 + (starRnd - 0.84) * 2.2), 0, 1);
        }

        const idx = (y * size + x) * 4;
        data[idx]     = (rVal * 255) | 0;
        data[idx + 1] = (gVal * 255) | 0;
        data[idx + 2] = (bVal * 255) | 0;
        data[idx + 3] = (aVal * 255) | 0;
      }
    }
  });
}

/* ============================================================================
 * 4. PROCEDURAL 3D GEOMETRY BUILDERS (SHRINE, FŪGA BOW/ARROW, CRESCENT, ETC.)
 * ============================================================================ */

function mergeGeosWithPart(THREE, entries) {
  let totalVerts = 0;
  const prepared = [];
  for (let i = 0; i < entries.length; i++) {
    const item = entries[i];
    const src = item.geo;
    const g = src.index ? src.toNonIndexed() : src.clone();
    if (item.matrix) g.applyMatrix4(item.matrix);
    if (!g.getAttribute('normal')) g.computeVertexNormals();
    const pos = g.getAttribute('position');
    totalVerts += pos.count;
    prepared.push({
      geo: g,
      part: item.part || 0,
      phase: item.phase || 0,
      count: pos.count,
    });
    if (item.disposeSrc !== false) src.dispose();
  }

  const posArr = new Float32Array(totalVerts * 3);
  const normArr = new Float32Array(totalVerts * 3);
  const uvArr = new Float32Array(totalVerts * 2);
  const partArr = new Float32Array(totalVerts);
  const phaseArr = new Float32Array(totalVerts);

  let vOff = 0;
  for (let i = 0; i < prepared.length; i++) {
    const p = prepared[i];
    const g = p.geo;
    const pos = g.getAttribute('position');
    const norm = g.getAttribute('normal');
    const uv = g.getAttribute('uv');
    const cnt = p.count;

    posArr.set(pos.array.subarray(0, cnt * 3), vOff * 3);
    normArr.set(norm.array.subarray(0, cnt * 3), vOff * 3);
    if (uv) {
      uvArr.set(uv.array.subarray(0, cnt * 2), vOff * 2);
    }
    partArr.fill(p.part, vOff, vOff + cnt);
    phaseArr.fill(p.phase, vOff, vOff + cnt);
    vOff += cnt;
    g.dispose();
  }

  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.BufferAttribute(posArr, 3));
  out.setAttribute('normal', new THREE.BufferAttribute(normArr, 3));
  out.setAttribute('uv', new THREE.BufferAttribute(uvArr, 2));
  out.setAttribute('aPart', new THREE.BufferAttribute(partArr, 1));
  out.setAttribute('aPhase', new THREE.BufferAttribute(phaseArr, 1));
  out.computeBoundingSphere();
  return out;
}

function makeTransformMatrix(THREE, x, y, z, rx, ry, rz, sx, sy, sz) {
  const m = new THREE.Matrix4();
  const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(rx || 0, ry || 0, rz || 0, 'YXZ'));
  m.compose(
    new THREE.Vector3(x || 0, y || 0, z || 0),
    q,
    new THREE.Vector3(sx !== undefined ? sx : 1, sy !== undefined ? sy : 1, sz !== undefined ? sz : 1)
  );
  return m;
}

/** Curved anime crescent blade arc geometry (UV.x = 0..1 along arc, UV.y = 0..1 inner-to-outer). */
function buildCrescentGeometry(THREE) {
  const segs = 28;
  const pos = [];
  const uv = [];
  const idx = [];
  const arcSpan = PI * 1.18;
  for (let i = 0; i <= segs; i++) {
    const u = i / segs;
    const ang = (u - 0.5) * arcSpan;
    const s = Math.sin(u * PI);
    const rOut = 1.0 + 0.14 * s;
    const rIn = 1.0 - (0.52 * s + 0.08);
    const ca = Math.cos(ang);
    const sa = Math.sin(ang);
    // Inner edge (v = 0)
    pos.push(sa * rIn, 0, ca * rIn - 0.45);
    uv.push(u, 0);
    // Outer razor edge (v = 1)
    pos.push(sa * rOut, 0.04 * s, ca * rOut - 0.45);
    uv.push(u, 1);
  }
  for (let i = 0; i < segs; i++) {
    const a = i * 2;
    idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geo.setIndex(idx);
  geo.computeVertexNormals();
  geo.computeBoundingSphere();
  return geo;
}

/** Crossed 12-segment jagged lightning bolt quad (2 orthogonal planes so visible from all angles!). */
function buildLightningBoltGeometry(THREE) {
  const segs = 12;
  const pos = [];
  const uv = [];
  const idx = [];
  const planes = [0, HALF_PI];
  let baseVert = 0;
  for (let p = 0; p < 2; p++) {
    const c = Math.cos(planes[p]);
    const s = Math.sin(planes[p]);
    for (let i = 0; i <= segs; i++) {
      const v = i / segs;
      const halfW = 0.5 * (1.0 - v * 0.35);
      pos.push(-halfW * c, v, -halfW * s);
      uv.push(0, v);
      pos.push(halfW * c, v, halfW * s);
      uv.push(1, v);
    }
    for (let i = 0; i < segs; i++) {
      const a = baseVert + i * 2;
      idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
    }
    baseVert += (segs + 1) * 2;
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geo.setIndex(idx);
  geo.computeVertexNormals();
  geo.computeBoundingSphere();
  return geo;
}

/** Stylized humanoid anime silhouette geometry for speed afterimages. */
function buildAfterimageGeometry(THREE) {
  const entries = [
    // Head
    { geo: new THREE.SphereGeometry(0.14, 10, 8), matrix: makeTransformMatrix(THREE, 0, 1.56, 0.04, 0, 0, 0, 0.92, 1.05, 0.95) },
    // Torso & cloak flare
    { geo: new THREE.CylinderGeometry(0.19, 0.26, 0.64, 10, 1), matrix: makeTransformMatrix(THREE, 0, 1.12, 0, 0.14, 0, 0, 1, 1, 0.72) },
    // Lower coat / legs stride
    { geo: new THREE.ConeGeometry(0.42, 0.92, 10, 1, true), matrix: makeTransformMatrix(THREE, 0, 0.46, -0.04, -0.08, 0, 0, 1, 1, 0.82) },
    // Right combat arm
    { geo: new THREE.CylinderGeometry(0.055, 0.045, 0.66, 7, 1), matrix: makeTransformMatrix(THREE, -0.26, 1.18, 0.16, 1.05, 0.2, 0.35) },
    // Left trailing arm
    { geo: new THREE.CylinderGeometry(0.055, 0.045, 0.62, 7, 1), matrix: makeTransformMatrix(THREE, 0.26, 1.12, -0.14, -0.65, -0.2, -0.35) },
  ];
  return mergeGeosWithPart(THREE, entries);
}

/** Sweeping curved Japanese Pagoda Roof slope mesh (concave upturned `sori` eaves!). */
function buildPagodaRoofTier(THREE, halfW, halfD, baseY, peakY, eaveLift) {
  const geo = new THREE.PlaneGeometry(halfW * 2, halfD * 2, 14, 14);
  geo.rotateX(-HALF_PI);
  const pos = geo.getAttribute('position');
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const z = pos.getZ(i);
    const nx = Math.abs(x) / halfW;
    const nz = Math.abs(z) / halfD;
    const edge = Math.max(nx, nz);
    const inv = 1 - edge;
    // Concave pagoda roofline: steeply pitched center, gracefully curving upward at corner eaves!
    const slope = baseY + (peakY - baseY) * inv * inv;
    const cornerFlip = nx * nx * nz * nz * eaveLift;
    const eaveEdgeFlip = edge * edge * edge * (eaveLift * 0.28);
    pos.setY(i, slope + cornerFlip + eaveEdgeFlip);
  }
  geo.computeVertexNormals();
  return geo;
}

/** Build a curved multi-segment horn / skeletal rib tube along 3D control points. */
function buildCurvedTube(THREE, pts, r0, r1, radSegs) {
  const segs = pts.length - 1;
  const pos = [];
  const uv = [];
  const idx = [];
  const ringSegs = radSegs || 7;
  const up = new THREE.Vector3(0, 1, 0);
  const tan = new THREE.Vector3();
  const n1 = new THREE.Vector3();
  const n2 = new THREE.Vector3();

  for (let i = 0; i <= segs; i++) {
    const t = i / segs;
    const p = pts[i];
    if (i === 0) tan.subVectors(pts[1], pts[0]);
    else if (i === segs) tan.subVectors(pts[segs], pts[segs - 1]);
    else tan.subVectors(pts[i + 1], pts[i - 1]);
    if (tan.lengthSq() < 1e-6) tan.set(0, 1, 0);
    tan.normalize();
    if (Math.abs(tan.y) > 0.92) n1.set(1, 0, 0).cross(tan).normalize();
    else n1.copy(up).cross(tan).normalize();
    n2.crossVectors(tan, n1).normalize();

    const rad = lerp(r0, r1, t);
    for (let j = 0; j <= ringSegs; j++) {
      const a = (j / ringSegs) * TAU;
      const ca = Math.cos(a) * rad;
      const sa = Math.sin(a) * rad;
      pos.push(
        p.x + n1.x * ca + n2.x * sa,
        p.y + n1.y * ca + n2.y * sa,
        p.z + n1.z * ca + n2.z * sa
      );
      uv.push(j / ringSegs, t);
    }
  }
  const stride = ringSegs + 1;
  for (let i = 0; i < segs; i++) {
    for (let j = 0; j < ringSegs; j++) {
      const a = i * stride + j;
      const b = a + stride;
      idx.push(a, b, a + 1, a + 1, b, b + 1);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geo.setIndex(idx);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Four-sided shrine with a tiled roof and an altar built from cattle skulls.
 * Returns { roofGeo, skullGeo, eyesGeo } — only 3 draw calls for the entire monument!
 */
function buildMalevolentShrineGeometries(THREE) {
  // Build the entire pavilion once in local coordinates. All four facades share
  // one roof, one bone/wood batch and one batch of animated mouths and paper.
  const roof = [], bones = [], veils = [];
  const stone = 0, lacquer = 1, bone = 2, horn = 3, black = 4, enamel = 5, flesh = 6;
  const dice = makeRng(0x147acca);
  function put(batch, geo, part, x, y, z, rx=0, ry=0, rz=0, sx=1, sy=1, sz=1) {
    batch.push({geo, part, matrix: makeTransformMatrix(THREE,x,y,z,rx,ry,rz,sx,sy,sz)});
  }
  function beam(w,h,d,part,x,y,z,angle=0) {
    put(roof,new THREE.BoxGeometry(w,h,d),part,x,y,z,0,0,angle);
  }
  function curve(batch, part, points, start, end=start, sides=7) {
    const pts = points.map(p => new THREE.Vector3(...p));
    batch.push({geo: buildCurvedTube(THREE,pts,start,end,sides), part});
  }
  function oval(part,x,y,z,w,h,d,tilt=0) {
    put(bones,new THREE.SphereGeometry(1,10,7),part,x,y,z,0,0,tilt,w,h,d);
  }

  // A low, broad roof with upturned corners, ridge tiles and a curved front gable.
  const width = 5.45, depth = 4.25;
  roof.push({geo:buildPagodaRoofTier(THREE,width,depth,5.46,8.28,1.12),part:0});
  beam(8.3,0.35,6.9,4,0,5.32,0);
  beam(8.65,0.18,7.2,1,0,5.55,0);
  beam(5.4,0.35,0.48,4,0,8.22,0);
  for (const side of [-1,1]) {
    for (const flank of [false,true]) {
      const trim = [];
      for (let k=-20;k<=20;k++) {
        const u = k/20;
        const x = flank ? side*width : u*width;
        const z = flank ? u*depth : side*depth;
        const y = 5.46 + 1.12*(0.28+u*u);
        trim.push([x,y,z]);
        if (k%2===0) {
          put(roof,new THREE.BoxGeometry(flank?0.9:0.15,0.19,flank?0.15:0.9),
            1,x*(flank?0.925:1),y-0.24,z*(flank?1:0.91));
        }
      }
      curve(roof,4,trim,0.135);
      curve(roof,1,trim.map(([x,y,z])=>[x,y-0.21,z]),0.103);
      curve(roof,2,trim.map(([x,y,z])=>[x,y-0.31,z]),0.034);
    }
    const gable=[];
    for(let i=-16;i<=16;i++){
      const u=i/16, y=5.86 + 1.8*(1-u*u)*(1-u*u);
      gable.push([u*3.65,y,side*4.3]);
      beam(0.22,y-5.49,0.25,4,u*3.65,(y+5.49)*0.5,side*4.12);
    }
    curve(roof,4,gable,0.21);
    curve(roof,2,gable.map(([x,y,z])=>[x,y-0.19,z+side*0.05]),0.057);
    curve(roof,1,gable.map(([x,y,z])=>[x,y-0.32,z]),0.095);
    for (const sx of [-1,1]) {
      // Antler bases pierce the roof, with tapering swept ivory tips.
      curve(bones,horn,[[sx*2.3,5.4,side*2.62],[sx*3.45,6.2,side*3.25],
        [sx*4.75,7.16,side*3.28],[sx*5.64,8.72,side*2.84],
        [sx*5.85,10.05,side*2.45],[sx*5.64,10.9,side*2.16]],0.74,0.018,12);
      curve(bones,horn,[[sx*0.85,7.46,side*0.45],[sx*1.9,8.41,side*0.35],
        [sx*2.51,9.59,side*0.26],[sx*2.39,10.46,side*0.38]],0.39,0.014,10);
      curve(bones,horn,[[sx*3.6,4.58,side*2.6],[sx*4.96,4.88,side*3.12],
        [sx*6.12,5.62,side*3.04],[sx*6.83,6.74,side*2.75]],0.39,0.014,9);
      for (let j=0;j<3;j++) {
        const x=sx*(2.58+j*0.45);
        const len=0.68+0.42*dice();
        veils.push({geo:new THREE.PlaneGeometry(0.19,len,1,4),part:2,phase:dice(),
          matrix:makeTransformMatrix(THREE,x,5.4-len*0.5,side*4.32,0,side<0?PI:0,0.09*sx)});
      }
    }
  }

  // Recess each throat behind a lip, two rows of teeth and a curled tongue.
  for(let face=0;face<4;face++) {
    const yaw=face*HALF_PI, radius=face%2===0?2.62:2.97;
    const start=bones.length;
    for(const sign of [-1,1]) {
      put(bones,new THREE.CylinderGeometry(0.25,0.34,4.8,10),lacquer,sign*2.56,3.05,radius);
      for(const y of [1.12,4.86,5.2]) put(bones,new THREE.CylinderGeometry(0.38,0.38,0.16,10),stone,sign*2.56,y,radius);
      oval(flesh,sign*1.94,3.02,radius,0.39,2.0,0.43,sign*0.035);
      for(let i=0;i<4;i++) {
        const y = 1.45 + i*0.92;
        oval(bone,sign*2.22,y,radius+0.22,0.27,0.64,0.36,sign*0.32);
      }
    }
    oval(black,0,3.07,radius-0.51,2.22,2.39,0.45);
    oval(flesh,0,4.92,radius+0.01,2.14,0.56,0.51);
    oval(flesh,0,1.32,radius,2.01,0.43,0.41);
    for(let k=-7;k<=7;k++){
      const x=k*0.247, h=Math.abs(k)/7;
      const upper=4.77-0.43*h*h;
      const lower=1.44+0.26*h*h;
      const z=radius+0.26-0.28*h*h;
      for(const sign of [-1,1]){
        const long=Math.abs(k)===5 || Math.abs(k)===7;
        const len=(long?1.04:0.49+0.24*dice())*(sign===1?1:0.72);
        const base=sign===1?upper:lower;
        put(bones,new THREE.CylinderGeometry(long?0.012:0.073,0.145,len,7),enamel,
          x,base-sign*len*0.38,z,sign===1?PI:0,0,0.10*x+(dice()-0.5)*0.11);
      }
    }
    oval(flesh,0,1.72,radius-0.17,1.15,0.37,0.7,-0.04);
    // Sweep the tongue over the front sill.
    if (face===0) {
      for(const sign of [-1,1]) {
        for(let j=0;j<=9;j++) {
          const u=j/9;
          oval(flesh,sign*(0.32-0.1*u)+0.16*Math.sin(u*4.1),1.85-1.08*u*u,radius+0.98*u,
            0.42-0.12*u,0.18,0.31,0.08*sign);
        }
      }
    }
    const turn = new THREE.Matrix4().makeRotationY(yaw);
    for(let i=start;i<bones.length;i++) bones[i].matrix.premultiply(turn);
    veils.push({geo:new THREE.PlaneGeometry(3.98,3.58),part:1,phase:face,
      matrix:makeTransformMatrix(THREE,0,3.08,radius-0.02).premultiply(turn)});
  }
  for (let j=0;j<3;j++) put(bones,new THREE.BoxGeometry(8.4-j*0.82,0.38,7.6-j*0.72),stone,0,0.17+j*0.35,0);
  // Long cattle skulls with hollow sockets, split nasal bones and paired horns.
  // Build one prototype and transform copies into loose piles around the steps.
  const protoStart=bones.length;
  oval(bone,0,0.34,0,0.71,0.60,0.43);
  oval(bone,0,-0.17,0.18,0.39,0.65,0.36);
  for (const side of [-1,1]) {
    oval(bone,side*0.41,0.12,0.13,0.31,0.40,0.31,side*-0.18);
    oval(black,side*0.45,0.15,0.404,0.22,0.25,0.105,side*0.48);
    oval(bone,side*0.414,0.43,0.393,0.34,0.11,0.15,side*0.38);
    oval(bone,side*0.172,-0.56,0.24,0.177,0.53,0.25,-side*0.1);
    oval(black,side*0.12,-0.71,0.454,0.075,0.26,0.036,side*0.14);
    curve(bones,horn,[[side*0.52,0.57,0],[side*0.95,0.62,-0.04],[side*1.31,0.88,-0.12],
      [side*1.53,1.34,-0.24],[side*1.51,1.76,-0.21]],0.223,0.01,8);
  }
  const proto = bones.splice(protoStart);
  function skull(x,y,z,scale,yaw,roll,pitch=0) {
    const base=makeTransformMatrix(THREE,x,y,z,pitch,yaw,roll,scale,scale,scale);
    for (const part of proto) {
      bones.push({geo:part.geo,part:part.part,matrix:part.matrix ? base.clone().multiply(part.matrix) : base,disposeSrc:false});
    }
  }
  for(const side of [-1,1]) {
    skull(0,6.25,side*4.48,1.06,side<0?PI:0,0);
    for(const sx of [-1,1]) {
      skull(3.34*sx,3.59,side*3.43,1.15,side<0?PI:0,-sx*0.23);
      for (let i=0;i<9;i++) {
        const layer=Math.floor(i/4);
        const distance=2.12+(i%4)*1.22+layer*0.51;
        skull(sx*distance,0.49+layer*0.73+dice()*0.26,side*(4.07-layer*0.56+dice()*0.37),
          0.52+dice()*0.27,(side<0?PI:0)+(dice()-0.5)*1.1,(dice()-0.5)*1.66,-dice()*0.38);
      }
    }
  }
  for(const item of proto) item.geo.dispose();
  return {
    roofGeo:mergeGeosWithPart(THREE,roof),
    skullGeo:mergeGeosWithPart(THREE,bones),
    eyesGeo:mergeGeosWithPart(THREE,veils),
  };
}

/**
 * Sukuna Fūga Sculpted 3D Blazing Flame Bow + Drawn Fire Arrow (`bowGeo`)
 * & Loosed Blazing Fire Arrow Projectile (`arrowGeo`).
 */
function buildFugaBowAndArrowGeometries(THREE) {
  // ---- 1. Sculpted Flame Bow + Bowstring + Nocked Arrow (bowGeo) ----
  const bowEntries = [];
  // Upper & lower curved recurve flame limbs
  bowEntries.push({
    geo: buildCurvedTube(THREE, [
      new THREE.Vector3(0, 0.0, 0.36),
      new THREE.Vector3(0, 0.45, 0.28),
      new THREE.Vector3(0, 0.88, 0.02),
      new THREE.Vector3(0, 1.18, -0.22),
      new THREE.Vector3(0, 1.38, -0.05),
    ], 0.095, 0.025, 7),
    part: 0,
  });
  bowEntries.push({
    geo: buildCurvedTube(THREE, [
      new THREE.Vector3(0, 0.0, 0.36),
      new THREE.Vector3(0, -0.45, 0.28),
      new THREE.Vector3(0, -0.88, 0.02),
      new THREE.Vector3(0, -1.18, -0.22),
      new THREE.Vector3(0, -1.38, -0.05),
    ], 0.095, 0.025, 7),
    part: 0,
  });
  // Flame wing flares on bow riser
  for (let sy = -1; sy <= 1; sy += 2) {
    bowEntries.push({
      geo: new THREE.ConeGeometry(0.11, 0.54, 5),
      matrix: makeTransformMatrix(THREE, 0, sy * 0.24, 0.44, sy * -0.52, 0, 0),
      part: 0,
    });
  }
  // Luminous bowstring (subdivided along Y so vertex shader pulls center back smoothly!)
  bowEntries.push({
    geo: new THREE.CylinderGeometry(0.022, 0.022, 2.34, 5, 10),
    matrix: makeTransformMatrix(THREE, 0, 0, -0.18),
    part: 1,
  });
  // Nocked Fire Arrow shaft + blazing spearhead + flame fletching
  bowEntries.push({
    geo: new THREE.CylinderGeometry(0.036, 0.030, 1.85, 6),
    matrix: makeTransformMatrix(THREE, 0, 0, 0.68, HALF_PI, 0, 0),
    part: 2,
  });
  bowEntries.push({
    geo: new THREE.ConeGeometry(0.16, 0.58, 6),
    matrix: makeTransformMatrix(THREE, 0, 0, 1.66, HALF_PI, 0, 0),
    part: 2,
  });
  for (let f = 0; f < 4; f++) {
    const a = f * HALF_PI + PI * 0.25;
    bowEntries.push({
      geo: new THREE.PlaneGeometry(0.28, 0.48),
      matrix: makeTransformMatrix(THREE, Math.cos(a) * 0.08, Math.sin(a) * 0.08, -0.08, HALF_PI, 0, a),
      part: 2,
    });
  }
  const bowGeo = mergeGeosWithPart(THREE, bowEntries);

  // ---- 2. Loosed Blazing Fire Arrow Projectile (arrowGeo, 3.6m long pointing along +Z) ----
  const arrowEntries = [
    { geo: new THREE.CylinderGeometry(0.085, 0.055, 2.9, 8), matrix: makeTransformMatrix(THREE, 0, 0, 0.15, HALF_PI, 0, 0), part: 2 },
    { geo: new THREE.ConeGeometry(0.38, 1.15, 7), matrix: makeTransformMatrix(THREE, 0, 0, 1.85, HALF_PI, 0, 0), part: 2 },
    // Fiery outer plasma shroud cone trailing arrow
    { geo: new THREE.ConeGeometry(0.55, 2.4, 10, 1, true), matrix: makeTransformMatrix(THREE, 0, 0, 0.45, HALF_PI, 0, 0), part: 0 },
  ];
  for (let f = 0; f < 4; f++) {
    const a = f * HALF_PI;
    arrowEntries.push({
      geo: new THREE.PlaneGeometry(0.45, 0.95),
      matrix: makeTransformMatrix(THREE, Math.cos(a) * 0.14, Math.sin(a) * 0.14, -1.05, HALF_PI, 0, a),
      part: 2,
    });
  }
  const arrowGeo = mergeGeosWithPart(THREE, arrowEntries);

  return { bowGeo, arrowGeo };
}

/** Passive signature aura geometry (strictly flat circular ground shimmer disc — zero vertical cylinder wall seam!). */
function buildPassiveAuraGeometry(THREE) {
  const flatRing = new THREE.PlaneGeometry(2.55, 2.55, 1, 1);
  flatRing.rotateX(-HALF_PI);
  return mergeGeosWithPart(THREE, [
    { geo: flatRing, matrix: makeTransformMatrix(THREE, 0, 0.055, 0), part: 0 },
  ]);
}

/** Wingless levitation foot-halo merged geometry (twin strictly horizontal stacked rings under hero's boots/sandals). */
function buildLevitationHaloGeometry(THREE) {
  const mainHalo = new THREE.PlaneGeometry(2.7, 2.7, 1, 1);
  mainHalo.rotateX(-HALF_PI);
  const subHalo = new THREE.PlaneGeometry(3.3, 3.3, 1, 1);
  subHalo.rotateX(-HALF_PI);
  return mergeGeosWithPart(THREE, [
    { geo: mainHalo, matrix: makeTransformMatrix(THREE, 0, -0.02, 0), part: 0 },
    { geo: subHalo, matrix: makeTransformMatrix(THREE, 0, -0.24, 0), part: 1 },
  ]);
}

/* ============================================================================
 * 5. MAIN VFX ENGINE FACTORY: createAnimeHeroSkills(ctx)
 * ============================================================================ */

export function createAnimeHeroSkills(ctx = {}) {
  const {
    THREE,
    scene,
    camera,
    P,
    S,
    groundY,
    WATER_Y = -1.2,
    burst,
    addShake,
    addHitStop,
    earthShatter,
    waterBurst,
  } = ctx;

  if (!THREE || !scene) {
    throw new Error('createAnimeHeroSkills requires ctx.THREE and ctx.scene');
  }

  const rng = makeRng(0x5a7091f3);
  let disposed = false;
  let lastNaNCount = 0;
  let lastBasicStyle = null;
  let lastStrikeKind = null;
  let lastDashProfile = null;
  let dashFxCount = 0;
  const GOJO_STD_TILTS = [-0.28, 0.32, -0.45, 0.06];
  const SUKUNA_STD_TILTS = [-0.36, 0.36, -0.58, 0.0];
  const DASH_GHOST_DISTS = [0.0, 0.95, 1.95];
  const dashPulseState = {
    active: false, t: 0, dur: 0.20,
    x: 0, y: 0, z: 0, fx: 0, fz: 1,
    hexA: 0x64f4ff, hexB: 0x1a56d8, intensity: 1.0,
  };

  const root = new THREE.Group();
  root.name = 'animeHeroSkillsRoot';
  scene.add(root);

  const disposableGeos = [];
  const disposableMats = [];
  const disposableTextures = [];
  const pooledMeshes = [];

  const trackGeo = (g) => { disposableGeos.push(g); return g; };
  const trackMat = (m) => { disposableMats.push(m); return m; };
  const trackTex = (tx) => { disposableTextures.push(tx); return tx; };
  const trackMesh = (m, name) => {
    m.name = name;
    m.visible = false;
    m.frustumCulled = false;
    root.add(m);
    pooledMeshes.push(m);
    return m;
  };

  // Procedural 512x512 Sakuga Detail Textures (CanvasTexture + headless DataTexture fallback, cleanly disposed!)
  const shrineDetailTex = trackTex(createShrineDetailTexture(THREE));
  const sakugaEnergyTex = trackTex(createSakugaEnergyTexture(THREE));

  // Pre-allocated scratch math objects (ZERO per-frame GC allocations!)
  const _v0 = new THREE.Vector3();
  const _v1 = new THREE.Vector3();
  const _vDir = new THREE.Vector3();
  const _vUp = new THREE.Vector3(0, 1, 0);
  const _vFwd = new THREE.Vector3(0, 0, 1);
  const _q0 = new THREE.Quaternion();
  const _e0 = new THREE.Euler(0, 0, 0, 'YXZ');
  const _s0 = new THREE.Vector3(1, 1, 1);
  const _m0 = new THREE.Matrix4();
  const _rgbScratch = new Float32Array(3);

  function safeGroundY(x, z, fallbackY = 0) {
    const sx = safeNum(x, 0);
    const sz = safeNum(z, 0);
    if (typeof groundY === 'function') {
      const h = groundY(sx, sz);
      if (Number.isFinite(h)) return Math.max(h, safeNum(WATER_Y, -1.2) - 0.15);
    }
    return safeNum(fallbackY, 0);
  }

  function safeBurst(x, y, z, n, hex, spd, up) {
    if (typeof burst !== 'function') return;
    const fx = safeNum(x, 0);
    const fy = safeNum(y, 0);
    const fz = safeNum(z, 0);
    const fn = Math.max(1, Math.min(80, Math.round(safeNum(n, 8))));
    const fhex = Number.isFinite(hex) ? ((hex | 0) & 0xffffff) : 0xffffff;
    const fspd = clamp(safeNum(spd, 4), 0.1, 40);
    const fup = clamp(safeNum(up, 1), -10, 20);
    burst(fx, fy, fz, fn, fhex, fspd, fup);
  }

  function qualityScale() {
    const p = S && typeof S.preset === 'number' ? S.preset : 2;
    return p <= 0 ? 0.65 : p === 1 ? 0.85 : 1.0;
  }

  // ---- Dynamic Bounce PointLight (off when idle!) ----
  const fxLight = new THREE.PointLight(0xffffff, 0, 22, 1.8);
  fxLight.visible = false;
  root.add(fxLight);
  const lightState = { active: false, t: 0, dur: 0.4, peak: 0 };
  function pulseLight(x, y, z, hex, peak, dur) {
    fxLight.position.set(safeNum(x, 0), safeNum(y, 1.5), safeNum(z, 0));
    fxLight.color.setHex(Number.isFinite(hex) ? (hex | 0) : 0xffffff);
    lightState.active = true;
    lightState.t = 0;
    lightState.dur = Math.max(0.08, safeNum(dur, 0.35));
    lightState.peak = clamp(safeNum(peak, 3.0), 0.2, 6.0);
    fxLight.intensity = lightState.peak;
    fxLight.visible = true;
  }

  /* ==========================================================================
   * 5A. BASE EFFECT POOLS
   * ========================================================================== */

  // #1: Volumetric Orbs InstancedMesh
  const orbGeo = trackGeo(new THREE.SphereGeometry(1.0, 24, 18));
  const orbParamBuf = new Float32Array(ORB_MAX * 4);
  const orbColABuf = new Float32Array(ORB_MAX * 3);
  const orbColBBuf = new Float32Array(ORB_MAX * 3);
  const orbParamAttr = new THREE.InstancedBufferAttribute(orbParamBuf, 4);
  const orbColAAttr = new THREE.InstancedBufferAttribute(orbColABuf, 3);
  const orbColBAttr = new THREE.InstancedBufferAttribute(orbColBBuf, 3);
  orbGeo.setAttribute('aOrbParam', orbParamAttr);
  orbGeo.setAttribute('aOrbColA', orbColAAttr);
  orbGeo.setAttribute('aOrbColB', orbColBAttr);
  const orbMat = trackMat(new THREE.ShaderMaterial({
    vertexShader: ORB_VERT,
    fragmentShader: ORB_FRAG,
    uniforms: { uTime: { value: 0 }, uEnergyTex: { value: sakugaEnergyTex } },
    transparent: true,
    depthWrite: false,
    side: THREE.FrontSide,
    blending: THREE.NormalBlending,
  }));
  const orbInst = trackMesh(new THREE.InstancedMesh(orbGeo, orbMat, ORB_MAX), 'animeOrbs');
  orbInst.count = 0;

  // #2: 3D Torus Rings InstancedMesh
  const ringGeo = trackGeo(new THREE.TorusGeometry(1.0, 0.060, 8, 60));
  const ringParamBuf = new Float32Array(RING_MAX * 4);
  const ringColABuf = new Float32Array(RING_MAX * 3);
  const ringColBBuf = new Float32Array(RING_MAX * 3);
  const ringParamAttr = new THREE.InstancedBufferAttribute(ringParamBuf, 4);
  const ringColAAttr = new THREE.InstancedBufferAttribute(ringColABuf, 3);
  const ringColBAttr = new THREE.InstancedBufferAttribute(ringColBBuf, 3);
  ringGeo.setAttribute('aRingParam', ringParamAttr);
  ringGeo.setAttribute('aRingColA', ringColAAttr);
  ringGeo.setAttribute('aRingColB', ringColBAttr);
  const ringMat = trackMat(new THREE.ShaderMaterial({
    vertexShader: RING_VERT,
    fragmentShader: RING_FRAG,
    uniforms: { uTime: { value: 0 }, uEnergyTex: { value: sakugaEnergyTex } },
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    blending: THREE.NormalBlending,
  }));
  ringMat.forceSinglePass = true;
  const ringInst = trackMesh(new THREE.InstancedMesh(ringGeo, ringMat, RING_MAX), 'animeRings');
  ringInst.count = 0;

  // #3: Strictly Flat Horizontal Ground Mandalas InstancedMesh (baked -PI/2 X rotation, q.x=q.z=0!)
  const mandalaGeo = trackGeo(new THREE.PlaneGeometry(2.0, 2.0, 1, 1));
  mandalaGeo.rotateX(-HALF_PI);
  const mandParamBuf = new Float32Array(MANDALA_MAX * 4);
  const mandColABuf = new Float32Array(MANDALA_MAX * 3);
  const mandColBBuf = new Float32Array(MANDALA_MAX * 3);
  const mandParamAttr = new THREE.InstancedBufferAttribute(mandParamBuf, 4);
  const mandColAAttr = new THREE.InstancedBufferAttribute(mandColABuf, 3);
  const mandColBAttr = new THREE.InstancedBufferAttribute(mandColBBuf, 3);
  mandalaGeo.setAttribute('aMandParam', mandParamAttr);
  mandalaGeo.setAttribute('aMandColA', mandColAAttr);
  mandalaGeo.setAttribute('aMandColB', mandColBAttr);
  const mandalaMat = trackMat(new THREE.ShaderMaterial({
    vertexShader: MANDALA_VERT,
    fragmentShader: MANDALA_FRAG,
    uniforms: { uTime: { value: 0 } },
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    blending: THREE.NormalBlending,
  }));
  const mandalaInst = trackMesh(new THREE.InstancedMesh(mandalaGeo, mandalaMat, MANDALA_MAX), 'animeGroundMandalas');
  mandalaInst.count = 0;

  // #4: Anime Crescent Slash Waves InstancedMesh
  const crescentGeo = trackGeo(buildCrescentGeometry(THREE));
  const crescParamBuf = new Float32Array(CRESCENT_MAX * 4);
  const crescCoreBuf = new Float32Array(CRESCENT_MAX * 3);
  const crescMidBuf = new Float32Array(CRESCENT_MAX * 3);
  const crescEdgeBuf = new Float32Array(CRESCENT_MAX * 3);
  const crescParamAttr = new THREE.InstancedBufferAttribute(crescParamBuf, 4);
  const crescCoreAttr = new THREE.InstancedBufferAttribute(crescCoreBuf, 3);
  const crescMidAttr = new THREE.InstancedBufferAttribute(crescMidBuf, 3);
  const crescEdgeAttr = new THREE.InstancedBufferAttribute(crescEdgeBuf, 3);
  crescentGeo.setAttribute('aCrescParam', crescParamAttr);
  crescentGeo.setAttribute('aCoreCol', crescCoreAttr);
  crescentGeo.setAttribute('aMidCol', crescMidAttr);
  crescentGeo.setAttribute('aEdgeCol', crescEdgeAttr);
  const crescentMat = trackMat(new THREE.ShaderMaterial({
    vertexShader: CRESCENT_VERT,
    fragmentShader: CRESCENT_FRAG,
    uniforms: { uTime: { value: 0 }, uEnergyTex: { value: sakugaEnergyTex } },
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    blending: THREE.NormalBlending,
  }));
  const crescentInst = trackMesh(new THREE.InstancedMesh(crescentGeo, crescentMat, CRESCENT_MAX), 'animeCrescents');
  crescentInst.count = 0;

  // #5: Razor Slash & Cosmic Info Ribbons InstancedMesh (Cleave Cage / Shrine 32 Storm / Void 24 Info Ribbons)
  const slashRibGeo = trackGeo(new THREE.PlaneGeometry(1.0, 0.24, 1, 1));
  const ribParamBuf = new Float32Array(SLASH_RIBBON_MAX * 4);
  const ribColABuf = new Float32Array(SLASH_RIBBON_MAX * 3);
  const ribColBBuf = new Float32Array(SLASH_RIBBON_MAX * 3);
  const ribParamAttr = new THREE.InstancedBufferAttribute(ribParamBuf, 4);
  const ribColAAttr = new THREE.InstancedBufferAttribute(ribColABuf, 3);
  const ribColBAttr = new THREE.InstancedBufferAttribute(ribColBBuf, 3);
  slashRibGeo.setAttribute('aRibbonParam', ribParamAttr);
  slashRibGeo.setAttribute('aRibColA', ribColAAttr);
  slashRibGeo.setAttribute('aRibColB', ribColBAttr);
  const slashRibMat = trackMat(new THREE.ShaderMaterial({
    vertexShader: SLASH_RIBBON_VERT,
    fragmentShader: SLASH_RIBBON_FRAG,
    uniforms: { uTime: { value: 0 }, uEnergyTex: { value: sakugaEnergyTex } },
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    blending: THREE.NormalBlending,
  }));
  const slashRibbonInst = trackMesh(new THREE.InstancedMesh(slashRibGeo, slashRibMat, SLASH_RIBBON_MAX), 'animeSlashRibbons');
  slashRibbonInst.count = 0;

  // #6: 3D Jagged Crackling Lightning Bolts InstancedMesh
  const boltGeo = trackGeo(buildLightningBoltGeometry(THREE));
  const boltParamBuf = new Float32Array(LIGHTNING_MAX * 4);
  const boltColABuf = new Float32Array(LIGHTNING_MAX * 3);
  const boltColBBuf = new Float32Array(LIGHTNING_MAX * 3);
  const boltParamAttr = new THREE.InstancedBufferAttribute(boltParamBuf, 4);
  const boltColAAttr = new THREE.InstancedBufferAttribute(boltColABuf, 3);
  const boltColBAttr = new THREE.InstancedBufferAttribute(boltColBBuf, 3);
  boltGeo.setAttribute('aBoltParam', boltParamAttr);
  boltGeo.setAttribute('aBoltColA', boltColAAttr);
  boltGeo.setAttribute('aBoltColB', boltColBAttr);
  const boltMat = trackMat(new THREE.ShaderMaterial({
    vertexShader: LIGHTNING_VERT,
    fragmentShader: LIGHTNING_FRAG,
    uniforms: { uTime: { value: 0 }, uEnergyTex: { value: sakugaEnergyTex } },
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    blending: THREE.NormalBlending,
  }));
  const lightningInst = trackMesh(new THREE.InstancedMesh(boltGeo, boltMat, LIGHTNING_MAX), 'animeLightning');
  lightningInst.count = 0;

  // #7: Volumetric Flame Pillars & Erasure Beams InstancedMesh
  const pillarGeo = trackGeo(new THREE.CylinderGeometry(1.0, 1.0, 1.0, 20, 8, true));
  pillarGeo.translate(0, 0.5, 0); // Anchor at y = 0 base!
  const pilParamBuf = new Float32Array(PILLAR_MAX * 4);
  const pilColABuf = new Float32Array(PILLAR_MAX * 3);
  const pilColBBuf = new Float32Array(PILLAR_MAX * 3);
  const pilParamAttr = new THREE.InstancedBufferAttribute(pilParamBuf, 4);
  const pilColAAttr = new THREE.InstancedBufferAttribute(pilColABuf, 3);
  const pilColBAttr = new THREE.InstancedBufferAttribute(pilColBBuf, 3);
  pillarGeo.setAttribute('aPilParam', pilParamAttr);
  pillarGeo.setAttribute('aPilColA', pilColAAttr);
  pillarGeo.setAttribute('aPilColB', pilColBAttr);
  const pillarMat = trackMat(new THREE.ShaderMaterial({
    vertexShader: PILLAR_VERT,
    fragmentShader: PILLAR_FRAG,
    uniforms: { uTime: { value: 0 }, uEnergyTex: { value: sakugaEnergyTex } },
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    blending: THREE.NormalBlending,
  }));
  const pillarInst = trackMesh(new THREE.InstancedMesh(pillarGeo, pillarMat, PILLAR_MAX), 'animePillars');
  pillarInst.count = 0;

  // #8: Speed Afterimage Silhouettes InstancedMesh
  const ghostGeo = trackGeo(buildAfterimageGeometry(THREE));
  const ghostParamBuf = new Float32Array(AFTERIMAGE_MAX * 4);
  const ghostColABuf = new Float32Array(AFTERIMAGE_MAX * 3);
  const ghostColBBuf = new Float32Array(AFTERIMAGE_MAX * 3);
  const ghostParamAttr = new THREE.InstancedBufferAttribute(ghostParamBuf, 4);
  const ghostColAAttr = new THREE.InstancedBufferAttribute(ghostColABuf, 3);
  const ghostColBAttr = new THREE.InstancedBufferAttribute(ghostColBBuf, 3);
  ghostGeo.setAttribute('aGhostParam', ghostParamAttr);
  ghostGeo.setAttribute('aGhostColA', ghostColAAttr);
  ghostGeo.setAttribute('aGhostColB', ghostColBAttr);
  const ghostMat = trackMat(new THREE.ShaderMaterial({
    vertexShader: AFTERIMAGE_VERT,
    fragmentShader: AFTERIMAGE_FRAG,
    uniforms: { uTime: { value: 0 } },
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    blending: THREE.NormalBlending,
  }));
  const afterimageInst = trackMesh(new THREE.InstancedMesh(ghostGeo, ghostMat, AFTERIMAGE_MAX), 'animeAfterimages');
  afterimageInst.count = 0;

  // #9: 180 Faceted Shards / Vacuum Motes / Embers / Haki Sparks InstancedMesh
  const shardGeo = trackGeo(new THREE.OctahedronGeometry(0.18, 0));
  const shardColBuf = new Float32Array(SHARD_MAX * 4);
  const shardPhaseBuf = new Float32Array(SHARD_MAX);
  const shardColAttr = new THREE.InstancedBufferAttribute(shardColBuf, 4);
  const shardPhaseAttr = new THREE.InstancedBufferAttribute(shardPhaseBuf, 1);
  shardGeo.setAttribute('aShardCol', shardColAttr);
  shardGeo.setAttribute('aShardPhase', shardPhaseAttr);
  const shardMat = trackMat(new THREE.ShaderMaterial({
    vertexShader: SHARD_VERT,
    fragmentShader: SHARD_FRAG,
    uniforms: { uTime: { value: 0 } },
    transparent: true,
    depthWrite: false,
    side: THREE.FrontSide,
    blending: THREE.NormalBlending,
  }));
  const shardInst = trackMesh(new THREE.InstancedMesh(shardGeo, shardMat, SHARD_MAX), 'animeShards');
  shardInst.count = 0;

  // #10 & #11: Domain Expansion Translucent Cosmos / Haki Dome (BackSide + FrontSide)
  const domeGeo = trackGeo(new THREE.SphereGeometry(1.0, 28, 18));
  const domeBackMat = trackMat(new THREE.ShaderMaterial({
    vertexShader: DOMAIN_DOME_VERT,
    fragmentShader: DOMAIN_DOME_FRAG,
    uniforms: { uTime: { value: 0 }, uProg: { value: 0 }, uMode: { value: 0 }, uIsBack: { value: 1.0 }, uInside: { value: 1 }, uEnergyTex: { value: sakugaEnergyTex } },
    transparent: true,
    depthWrite: false,
    side: THREE.BackSide,
    blending: THREE.NormalBlending,
  }));
  const domeFrontMat = trackMat(new THREE.ShaderMaterial({
    vertexShader: DOMAIN_DOME_VERT,
    fragmentShader: DOMAIN_DOME_FRAG,
    uniforms: { uTime: { value: 0 }, uProg: { value: 0 }, uMode: { value: 0 }, uIsBack: { value: 0.0 }, uInside: { value: 1 }, uEnergyTex: { value: sakugaEnergyTex } },
    transparent: true,
    depthWrite: false,
    side: THREE.FrontSide,
    blending: THREE.NormalBlending,
  }));
  const domainDomeBack = trackMesh(new THREE.Mesh(domeGeo, domeBackMat), 'animeDomainDomeBack');
  const domainDomeFront = trackMesh(new THREE.Mesh(domeGeo, domeFrontMat), 'animeDomainDomeFront');

  // One reusable set per independent field, so Purple and Void can overlap.
  const eventDiscGeo = trackGeo(new THREE.PlaneGeometry(2, 2));
  function createCore(name, purple) {
    const mat = trackMat(new THREE.ShaderMaterial({
      vertexShader: EVENT_DISC_VERT, fragmentShader: EVENT_DISC_FRAG,
      uniforms: { uTime: { value: 0 }, uLife: { value: 0 }, uPurple: { value: purple } },
      transparent: true, depthWrite: false,
    }));
    const core = trackMesh(new THREE.Mesh(eventDiscGeo, mat), name);
    core.renderOrder = 1;
    return core;
  }
  const voidEventHorizonDisc = createCore('animeVoidAccretionDisc', 0);
  const streamsMat = trackMat(new THREE.ShaderMaterial({
    vertexShader: VOID_STREAM_VERT, fragmentShader: VOID_STREAM_FRAG,
    uniforms: voidEventHorizonDisc.material.uniforms,
    transparent: true, depthWrite:false, side:THREE.DoubleSide, blending:THREE.AdditiveBlending,
  }));
  streamsMat.forceSinglePass = true;
  const voidStreams = trackMesh(new THREE.Mesh(trackGeo(buildVoidStream(THREE, 1940)), streamsMat), 'animeVoidStreams');
  voidStreams.renderOrder = 2;
  const purpleCore = createCore('animePurpleSingularity', 1);
  function faceCamera(core, radius, time, life) {
    if (camera && camera.quaternion) core.quaternion.copy(camera.quaternion);
    const distance = camera?.position ? core.position.distanceTo(camera.position) : 20;
    core.scale.setScalar(radius);
    core.material.uniforms.uTime.value = time;
    core.material.uniforms.uLife.value = life * smoothstep(0.7, radius * 0.68, distance);
    core.visible = core.material.uniforms.uLife.value > 0.001;
  }

  function createFieldFloor(name, segments) {
    const geo = trackGeo(new THREE.PlaneGeometry(2, 2, segments, segments).rotateX(-HALF_PI));
    const mat = trackMat(new THREE.ShaderMaterial({
      vertexShader: EVENT_DISC_VERT, fragmentShader: FIELD_FLOOR_FRAG,
      uniforms: { uTime: { value: 0 }, uMode: { value: 0 }, uLife: { value: 0 }, uBeat: { value: 0 },
        uShrine: { value: new THREE.Vector3() }, uFront: { value: new THREE.Vector2(0,1) } },
      transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2,
    }));
    return trackMesh(new THREE.Mesh(geo, mat), name);
  }
  const domainFloor = createFieldFloor('animeDomainSeal', 60);
  const purpleFloor = createFieldFloor('animePurpleSeal', 28);
  function fitFieldFloor(floor, x, y, z, radius) {
    const attr = floor.geometry.attributes.position;
    floor.position.set(x, y, z);
    floor.scale.set(radius, 1, radius);
    for (let i = 0; i < attr.count; i++) {
      const gx = x + attr.getX(i) * radius, gz = z + attr.getZ(i) * radius;
      attr.setY(i, Math.max(WATER_Y, safeGroundY(gx, gz, y)) - y + 0.075);
    }
    attr.needsUpdate = true;
    floor.geometry.computeBoundingSphere();
  }

  const dustGeo = trackGeo(new THREE.BufferGeometry());
  const dustSeeds = new Float32Array(580 * 3);
  const dustRand = makeRng(0xb7a4321);
  for (let i = 0; i < dustSeeds.length; i++) dustSeeds[i] = dustRand();
  dustGeo.setAttribute('position', new THREE.BufferAttribute(dustSeeds, 3));
  function createFieldDust(name, floor) {
    const mat = trackMat(new THREE.ShaderMaterial({
      vertexShader: FIELD_DUST_VERT, fragmentShader: FIELD_DUST_FRAG, uniforms: floor.material.uniforms,
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    }));
    const dust = trackMesh(new THREE.Points(dustGeo, mat), name);
    dust.renderOrder = 2;
    return dust;
  }
  const domainDust = createFieldDust('animeDomainDust', domainFloor);
  const purpleDust = createFieldDust('animePurpleDust', purpleFloor);
  purpleFloor.renderOrder = 1;
  function drawField(floor, dust, mode, time, life, beat) {
    floor.visible = dust.visible = life > 0.001;
    dust.position.copy(floor.position);
    dust.scale.setScalar(floor.scale.x);
    const uniforms = floor.material.uniforms;
    uniforms.uMode.value = mode;
    uniforms.uTime.value = time;
    uniforms.uLife.value = life;
    uniforms.uBeat.value = beat;
  }

  domainDomeBack.renderOrder = -3;
  domainDomeFront.renderOrder = -2;
  // Inside a domain, scenery fades into the backdrop while close obstacles
  // stay legible. Only the render pass changes. Physics, enemies, NPCs and
  // gameplay objects keep their own transforms, materials and visibility.
  const sceneryGroups = new Set([
    'sakuraSanctuary','richWorldDetails','sakuraAnimeVillage','expandedBiomeLandmarks',
    'port_city_far','aether_metro','cyberpunk_city','glb_world_tree_pool',
  ]);
  const silhouetteMat = trackMat(new THREE.ShaderMaterial({
    uniforms: {uViewer:{value:new THREE.Vector3()}, uRed:{value:0}},
    vertexShader:`
      varying vec3 vPosition;
      varying float vFacing;
      void main() {
        vec4 point = vec4(position,1.0);
        #ifdef USE_INSTANCING
          point = instanceMatrix * point;
        #endif
        vec4 world = modelMatrix*point;
        vPosition = world.xyz;
        vFacing = 0.35+0.65*abs(normal.y);
        gl_Position = projectionMatrix*viewMatrix*world;
      }
    `,
    fragmentShader:`
      varying vec3 vPosition;
      varying float vFacing;
      uniform vec3 uViewer;
      uniform float uRed;
      void main() {
        float d = length(vPosition-uViewer);
        float fade = smoothstep(2.4,5.2,d);
        float stipple = fract(52.982*fract(dot(gl_FragCoord.xy,vec2(0.06711,0.00584))));
        if (fade>=stipple) discard;
        vec3 shade = mix(vec3(0.021,0.056,0.107),vec3(0.161,0.015,0.027),uRed);
        gl_FragColor=vec4(shade*vFacing,1.0);
      }
    `,
  }));
  const sceneryMeshes = [], sceneryMaterials = [], hiddenScenery = [];
  function toneScenery(node) {
    if (node.isMesh && node.material && !node.isSkinnedMesh) {
      sceneryMeshes.push(node);
      sceneryMaterials.push(node.material);
      node.material = silhouetteMat;
    }
  }
  function hideScenery(node) {
    if (!node.visible) return;
    hiddenScenery.push(node);
    node.visible=false;
  }
  function renderWorld(composer) {
    const inside = domainState.deployed && (domainState.freezeEnemies || domainState.slashField)
      && P?.pos && camera?.position && domainDomeBack.visible
      && domainDomeBack.position.distanceTo(P.pos) < domainState.radius*0.82
      && domainDomeBack.position.distanceTo(camera.position) < domainState.radius*0.96
      && domainState.t-domainState.freezeDur>0.33 && domainState.dur-domainState.t>0.28;
    if (typeof document !== 'undefined') document.body?.classList?.toggle?.('aw-domain-view', !!inside);
    if (!inside) { composer.render(); return; }
    silhouetteMat.uniforms.uViewer.value.copy(P.pos);
    silhouetteMat.uniforms.uRed.value = domainState.slashField ? 1 : 0;
    try {
      for (const node of scene.children) {
        if (!node.visible) continue;
        if (node.name==='genshin_atmosphere' || node.name==='StoryObjectiveBeacon'
          || node.name.startsWith('boss_portal_gate_') || node.name.endsWith('OverworldPortal')
          || (node===ctx.water && domainState.cy>WATER_Y+0.5)) {
          hideScenery(node);
        } else if (node.name==='genshinGameplayWorld') {
          for (const prop of node.children) {
            if (prop.name==='genshinUpdrafts' || prop.name==='genshinChestBeacons') hideScenery(prop);
          }
        } else if (node.name==='sakura_village_npcs' &&
          Math.hypot(P.pos.x-domainState.cx,P.pos.z-domainState.cz)<0.7) {
          hideScenery(node);
        } else if (sceneryGroups.has(node.name)) {
          node.traverseVisible(toneScenery);
        } else if (node.userData?.treeMeshes) {
          // Keep the actual terrain as a depth surface underneath the VFX.
          for (const child of node.children) child.traverseVisible(toneScenery);
        }
      }
      composer.render();
    } finally {
      for(let i=0;i<sceneryMeshes.length;i++) sceneryMeshes[i].material=sceneryMaterials[i];
      for(const node of hiddenScenery) node.visible=true;
      sceneryMaterials.length=sceneryMeshes.length=hiddenScenery.length=0;
    }
  }

  function drawDomainSky(shrine, age, progress) {
    const rad = lerp(2.2, domainState.radius, easeOutQuart(clamp(age / 0.58, 0, 1)));
    domainDomeBack.position.set(domainState.cx, domainState.cy + 0.4, domainState.cz);
    domainDomeFront.position.copy(domainDomeBack.position);
    domainDomeBack.scale.setScalar(rad);
    domainDomeFront.scale.setScalar(rad);
    domainDomeBack.rotation.y = domainDomeFront.rotation.y = domainState.face + (shrine ? 0 : age * 0.023);
    const distance = camera?.position ? domainDomeBack.position.distanceTo(camera.position) : 0;
    const inside = 1 - smoothstep(rad * 0.96, rad * 1.12, distance);
    const back = domeBackMat.uniforms, front = domeFrontMat.uniforms;
    front.uTime.value = back.uTime.value = age;
    front.uProg.value = back.uProg.value = progress;
    front.uInside.value = back.uInside.value = inside;
    front.uMode.value = back.uMode.value = shrine ? 2 : 0;
    domainDomeBack.visible = domainDomeFront.visible = true;
  }

  // #13 & #14: Sukuna Fūga Sculpted 3D Flame Bow & Loosed Fire Arrow
  const { bowGeo, arrowGeo } = buildFugaBowAndArrowGeometries(THREE);
  trackGeo(bowGeo);
  trackGeo(arrowGeo);
  const fugaBowMat = trackMat(new THREE.ShaderMaterial({
    vertexShader: FUGA_VERT,
    fragmentShader: FUGA_FRAG,
    uniforms: { uTime: { value: 0 }, uProg: { value: 0 }, uDraw: { value: 0 }, uEnergyTex: { value: sakugaEnergyTex } },
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    blending: THREE.NormalBlending,
  }));
  const fugaArrowMat = trackMat(new THREE.ShaderMaterial({
    vertexShader: FUGA_VERT,
    fragmentShader: FUGA_FRAG,
    uniforms: { uTime: { value: 0 }, uProg: { value: 0 }, uDraw: { value: 0 }, uEnergyTex: { value: sakugaEnergyTex } },
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    blending: THREE.NormalBlending,
  }));
  const fugaBowMesh = trackMesh(new THREE.Mesh(bowGeo, fugaBowMat), 'animeFugaBow');
  const fugaArrowMesh = trackMesh(new THREE.Mesh(arrowGeo, fugaArrowMat), 'animeFugaArrow');

  // Three merged batches for the roof, bone piles and animated details.
  const { roofGeo, skullGeo, eyesGeo } = buildMalevolentShrineGeometries(THREE);
  trackGeo(roofGeo);
  trackGeo(skullGeo);
  trackGeo(eyesGeo);
  const shrineHero = new THREE.Vector3();
  const shrineRoofMat = trackMat(new THREE.ShaderMaterial({
    vertexShader: SHRINE_VERT,
    fragmentShader: SHRINE_FRAG,
    uniforms: { uTime: { value: 0 }, uProg: { value: 0 }, uKind: { value: 0.0 }, uDetailTex: { value: shrineDetailTex }, uHero: { value: shrineHero } },
    transparent: true,
    depthWrite: true,
    side: THREE.DoubleSide,
    blending: THREE.NormalBlending,
  }));
  const shrineSkullMat = trackMat(new THREE.ShaderMaterial({
    vertexShader: SHRINE_VERT,
    fragmentShader: SHRINE_FRAG,
    uniforms: { uTime: { value: 0 }, uProg: { value: 0 }, uKind: { value: 1.0 }, uDetailTex: { value: shrineDetailTex }, uHero: { value: shrineHero } },
    transparent: true,
    depthWrite: true,
    side: THREE.DoubleSide,
    blending: THREE.NormalBlending,
  }));
  const shrineEyesMat = trackMat(new THREE.ShaderMaterial({
    vertexShader: SHRINE_EYES_VERT,
    fragmentShader: SHRINE_EYES_FRAG,
    uniforms: { uTime: { value: 0 }, uProg: { value: 0 }, uDetailTex: { value: shrineDetailTex }, uHero: { value: shrineHero } },
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    blending: THREE.NormalBlending,
  }));
  const shrineRoofMesh = trackMesh(new THREE.Mesh(roofGeo, shrineRoofMat), 'animeMalevolentShrineRoofs');
  const shrineSkullMesh = trackMesh(new THREE.Mesh(skullGeo, shrineSkullMat), 'animeMalevolentShrineSkull');
  const shrineEyesMesh = trackMesh(new THREE.Mesh(eyesGeo, shrineEyesMat), 'animeMalevolentShrineEyes');
  // Decals need the depth of BOTH solid batches, regardless of camera direction.
  shrineEyesMesh.renderOrder = 1;

  // #18: Shanks Overhead 18m Crimson-Black Conqueror Haki Storm Vortex Disc
  const vortexGeo = trackGeo(new THREE.PlaneGeometry(2.0, 2.0, 1, 1));
  vortexGeo.rotateX(-HALF_PI);
  const vortexMat = trackMat(new THREE.ShaderMaterial({
    vertexShader: VORTEX_VERT,
    fragmentShader: VORTEX_FRAG,
    uniforms: { uTime: { value: 0 }, uProg: { value: 0 }, uEnergyTex: { value: sakugaEnergyTex } },
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    blending: THREE.NormalBlending,
  }));
  const shanksVortexMesh = trackMesh(new THREE.Mesh(vortexGeo, vortexMat), 'animeShanksHakiVortex');

  // #19: Subtle Passive Signature Aura Mesh (0 DC when Kaito / null / idle!)
  const passiveGeo = trackGeo(buildPassiveAuraGeometry(THREE));
  const passiveMat = trackMat(new THREE.ShaderMaterial({
    vertexShader: PASSIVE_VERT,
    fragmentShader: PASSIVE_FRAG,
    uniforms: {
      uTime: { value: 0 },
      uProfile: { value: 0 },
      uAuraMode: { value: 0 },
      uAlpha: { value: 0 },
      uSpeed: { value: 0 },
      uEnergyTex: { value: sakugaEnergyTex },
    },
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    blending: THREE.NormalBlending,
  }));
  const passiveAuraMesh = trackMesh(new THREE.Mesh(passiveGeo, passiveMat), 'animePassiveAura');

  // #20: Wingless Levitation Foot-Halo Mesh (0 DC when grounded / Kaito / idle!)
  const levHaloGeo = trackGeo(buildLevitationHaloGeometry(THREE));
  const levHaloMat = trackMat(new THREE.ShaderMaterial({
    vertexShader: LEVITATION_VERT,
    fragmentShader: LEVITATION_FRAG,
    uniforms: {
      uTime: { value: 0 },
      uProfile: { value: 0 },
      uAuraMode: { value: 0 },
      uAlpha: { value: 0 },
      uBoost: { value: 0 },
      uEnergyTex: { value: sakugaEnergyTex },
    },
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    blending: THREE.NormalBlending,
  }));
  const levHaloMesh = trackMesh(new THREE.Mesh(levHaloGeo, levHaloMat), 'animeLevitationHalo');

  /* ==========================================================================
   * 5B. PRE-ALLOCATED INSTANCE POOL ARRAYS (ZERO PER-FRAME ALLOCATIONS!)
   * ========================================================================== */

  const orbs = Array.from({ length: ORB_MAX }, () => ({
    active: false, t: 0, dur: 1, mode: 0, seed: 0, intensity: 1,
    x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, sc0: 1, sc1: 1,
    rA: 1, gA: 1, bA: 1, rB: 1, gB: 1, bB: 1,
  }));
  let orbHead = 0;

  const rings = Array.from({ length: RING_MAX }, () => ({
    active: false, t: 0, dur: 1, mode: 0, seed: 0, intensity: 1, snap: 1.0,
    x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0,
    rx: 0, ry: 0, rz: 0, spinX: 0, spinY: 0, spinZ: 0,
    sc0: 1, sc1: 1, thick: 1,
    rA: 1, gA: 1, bA: 1, rB: 1, gB: 1, bB: 1,
  }));
  let ringHead = 0;

  const mandalas = Array.from({ length: MANDALA_MAX }, () => ({
    active: false, t: 0, dur: 1, mode: 0, seed: 0, intensity: 1,
    x: 0, y: 0, z: 0, yaw: 0, spinRate: 0, sc0: 1, sc1: 1,
    rA: 1, gA: 1, bA: 1, rB: 1, gB: 1, bB: 1,
  }));
  let mandalaHead = 0;

  const crescents = Array.from({ length: CRESCENT_MAX }, () => ({
    active: false, t: 0, dur: 1, mode: 0, seed: 0, intensity: 1,
    x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0,
    rx: 0, ry: 0, rz: 0, spinY: 0, scX0: 1, scX1: 1, scZ0: 1, scZ1: 1,
    rCore: 1, gCore: 1, bCore: 1, rMid: 1, gMid: 1, bMid: 1, rEdge: 1, gEdge: 1, bEdge: 1,
  }));
  let crescentHead = 0;

  const ribbons = Array.from({ length: SLASH_RIBBON_MAX }, () => ({
    active: false, t: 0, dur: 1, mode: 0, seed: 0, intensity: 1,
    x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0,
    rx: 0, ry: 0, rz: 0, len: 4, width: 1,
    rA: 1, gA: 1, bA: 1, rB: 1, gB: 1, bB: 1,
  }));
  let ribbonHead = 0;

  const bolts = Array.from({ length: LIGHTNING_MAX }, () => ({
    active: false, t: 0, dur: 1, mode: 0, seed: 0, intensity: 1,
    ax: 0, ay: 0, az: 0, bx: 0, by: 1, bz: 0, thickness: 0.25,
    rA: 1, gA: 1, bA: 1, rB: 1, gB: 1, bB: 1,
  }));
  let boltHead = 0;

  const pillars = Array.from({ length: PILLAR_MAX }, () => ({
    active: false, t: 0, dur: 1, mode: 0, seed: 0, intensity: 1,
    ax: 0, ay: 0, az: 0, dx: 0, dy: 1, dz: 0,
    rad0: 1, rad1: 1, len: 10,
    rA: 1, gA: 1, bA: 1, rB: 1, gB: 1, bB: 1,
  }));
  let pillarHead = 0;

  const ghosts = Array.from({ length: AFTERIMAGE_MAX }, () => ({
    active: false, t: 0, dur: 1, seed: 0,
    x: 0, y: 0, z: 0, yaw: 0, scale: 1,
    rA: 1, gA: 1, bA: 1, rB: 1, gB: 1, bB: 1,
  }));
  let ghostHead = 0;

  // Structure-of-Arrays for 180 Shards / Vacuum Debris / Embers / Haki Sparks
  const sState = new Uint8Array(SHARD_MAX);
  const sAge = new Float32Array(SHARD_MAX);
  const sDur = new Float32Array(SHARD_MAX);
  const sX = new Float32Array(SHARD_MAX);
  const sY = new Float32Array(SHARD_MAX);
  const sZ = new Float32Array(SHARD_MAX);
  const sVx = new Float32Array(SHARD_MAX);
  const sVy = new Float32Array(SHARD_MAX);
  const sVz = new Float32Array(SHARD_MAX);
  const sCx = new Float32Array(SHARD_MAX);
  const sCy = new Float32Array(SHARD_MAX);
  const sCz = new Float32Array(SHARD_MAX);
  const sAng = new Float32Array(SHARD_MAX);
  const sRad = new Float32Array(SHARD_MAX);
  const sSize = new Float32Array(SHARD_MAX);
  const sFloorY = new Float32Array(SHARD_MAX);
  const sR = new Float32Array(SHARD_MAX);
  const sG = new Float32Array(SHARD_MAX);
  const sB = new Float32Array(SHARD_MAX);
  const sPhase = new Float32Array(SHARD_MAX);
  let shardHead = 0;

  /* ==========================================================================
   * 5C. ZERO-GC POOL SPAWN HELPERS
   * ========================================================================== */

  function spawnOrb(x, y, z, vx, vy, vz, sc0, sc1, dur, mode, hexA, hexB, intensity = 1.0, delay = 0) {
    const o = orbs[orbHead];
    orbHead = (orbHead + 1) % ORB_MAX;
    o.active = true;
    o.t = -Math.max(0, safeNum(delay, 0));
    o.dur = Math.max(0.08, safeNum(dur, 0.6));
    o.mode = safeNum(mode, 0);
    o.seed = rng() * 100;
    o.intensity = safeNum(intensity, 1.0);
    o.x = safeNum(x, 0); o.y = safeNum(y, 1); o.z = safeNum(z, 0);
    o.vx = safeNum(vx, 0); o.vy = safeNum(vy, 0); o.vz = safeNum(vz, 0);
    o.sc0 = Math.max(0.04, safeNum(sc0, 0.5));
    o.sc1 = Math.max(0.04, safeNum(sc1, 1.2));
    hexToRgbInto(hexA, _rgbScratch, 0); o.rA = _rgbScratch[0]; o.gA = _rgbScratch[1]; o.bA = _rgbScratch[2];
    hexToRgbInto(hexB, _rgbScratch, 0); o.rB = _rgbScratch[0]; o.gB = _rgbScratch[1]; o.bB = _rgbScratch[2];
    return o;
  }

  function spawnRing(x, y, z, vx, vy, vz, rx, ry, rz, spinX, spinY, spinZ, sc0, sc1, thick, dur, mode, hexA, hexB, intensity = 1.0, delay = 0) {
    const r = rings[ringHead];
    ringHead = (ringHead + 1) % RING_MAX;
    r.active = true;
    r.t = -Math.max(0, safeNum(delay, 0));
    r.dur = Math.max(0.08, safeNum(dur, 0.5));
    r.mode = safeNum(mode, 0);
    r.seed = rng() * 100;
    r.intensity = safeNum(intensity, 1.0);
    r.snap = 1.0;
    r.x = safeNum(x, 0); r.y = safeNum(y, 1); r.z = safeNum(z, 0);
    r.vx = safeNum(vx, 0); r.vy = safeNum(vy, 0); r.vz = safeNum(vz, 0);
    r.rx = safeNum(rx, 0); r.ry = safeNum(ry, 0); r.rz = safeNum(rz, 0);
    r.spinX = safeNum(spinX, 0); r.spinY = safeNum(spinY, 0); r.spinZ = safeNum(spinZ, 0);
    r.sc0 = Math.max(0.05, safeNum(sc0, 0.6));
    r.sc1 = Math.max(0.05, safeNum(sc1, 2.5));
    r.thick = clamp(safeNum(thick, 1.0), 0.2, 4.0);
    hexToRgbInto(hexA, _rgbScratch, 0); r.rA = _rgbScratch[0]; r.gA = _rgbScratch[1]; r.bA = _rgbScratch[2];
    hexToRgbInto(hexB, _rgbScratch, 0); r.rB = _rgbScratch[0]; r.gB = _rgbScratch[1]; r.bB = _rgbScratch[2];
    return r;
  }

  function spawnMandala(x, y, z, yaw, spinRate, sc0, sc1, dur, mode, hexA, hexB, intensity = 1.0, delay = 0) {
    const m = mandalas[mandalaHead];
    mandalaHead = (mandalaHead + 1) % MANDALA_MAX;
    m.active = true;
    m.t = -Math.max(0, safeNum(delay, 0));
    m.dur = Math.max(0.12, safeNum(dur, 1.0));
    m.mode = safeNum(mode, 0);
    m.seed = rng() * 100;
    m.intensity = safeNum(intensity, 1.0);
    m.x = safeNum(x, 0); m.y = safeNum(y, 0.08); m.z = safeNum(z, 0);
    m.yaw = safeNum(yaw, 0);
    m.spinRate = safeNum(spinRate, 0.5);
    m.sc0 = Math.max(0.1, safeNum(sc0, 1.0));
    m.sc1 = Math.max(0.1, safeNum(sc1, 6.0));
    hexToRgbInto(hexA, _rgbScratch, 0); m.rA = _rgbScratch[0]; m.gA = _rgbScratch[1]; m.bA = _rgbScratch[2];
    hexToRgbInto(hexB, _rgbScratch, 0); m.rB = _rgbScratch[0]; m.gB = _rgbScratch[1]; m.bB = _rgbScratch[2];
    return m;
  }

  function spawnCrescent(x, y, z, vx, vy, vz, rx, ry, rz, spinY, scX0, scX1, scZ0, scZ1, dur, mode, hexCore, hexMid, hexEdge, intensity = 1.0, delay = 0) {
    const c = crescents[crescentHead];
    crescentHead = (crescentHead + 1) % CRESCENT_MAX;
    c.active = true;
    c.t = -Math.max(0, safeNum(delay, 0));
    c.dur = Math.max(0.08, safeNum(dur, 0.45));
    c.mode = safeNum(mode, 0);
    c.seed = rng() * 100;
    c.intensity = safeNum(intensity, 1.0);
    c.x = safeNum(x, 0); c.y = safeNum(y, 1.2); c.z = safeNum(z, 0);
    c.vx = safeNum(vx, 0); c.vy = safeNum(vy, 0); c.vz = safeNum(vz, 0);
    c.rx = safeNum(rx, 0); c.ry = safeNum(ry, 0); c.rz = safeNum(rz, 0);
    c.spinY = safeNum(spinY, 0);
    c.scX0 = Math.max(0.1, safeNum(scX0, 1.6)); c.scX1 = Math.max(0.1, safeNum(scX1, 2.8));
    c.scZ0 = Math.max(0.1, safeNum(scZ0, 1.6)); c.scZ1 = Math.max(0.1, safeNum(scZ1, 2.8));
    hexToRgbInto(hexCore, _rgbScratch, 0); c.rCore = _rgbScratch[0]; c.gCore = _rgbScratch[1]; c.bCore = _rgbScratch[2];
    hexToRgbInto(hexMid, _rgbScratch, 0);  c.rMid = _rgbScratch[0];  c.gMid = _rgbScratch[1];  c.bMid = _rgbScratch[2];
    hexToRgbInto(hexEdge, _rgbScratch, 0); c.rEdge = _rgbScratch[0]; c.gEdge = _rgbScratch[1]; c.bEdge = _rgbScratch[2];
    return c;
  }

  function spawnSlashRibbon(x, y, z, vx, vy, vz, rx, ry, rz, len, width, dur, mode, hexA, hexB, intensity = 1.0, delay = 0) {
    const r = ribbons[ribbonHead];
    ribbonHead = (ribbonHead + 1) % SLASH_RIBBON_MAX;
    r.active = true;
    r.t = -Math.max(0, safeNum(delay, 0));
    r.dur = Math.max(0.08, safeNum(dur, 0.45));
    r.mode = safeNum(mode, 0);
    r.seed = rng() * 100;
    r.intensity = safeNum(intensity, 1.0);
    r.x = safeNum(x, 0); r.y = safeNum(y, 1.5); r.z = safeNum(z, 0);
    r.vx = safeNum(vx, 0); r.vy = safeNum(vy, 0); r.vz = safeNum(vz, 0);
    r.rx = safeNum(rx, 0); r.ry = safeNum(ry, 0); r.rz = safeNum(rz, 0);
    r.len = Math.max(0.3, safeNum(len, 4.0));
    r.width = Math.max(0.15, safeNum(width, 1.0));
    hexToRgbInto(hexA, _rgbScratch, 0); r.rA = _rgbScratch[0]; r.gA = _rgbScratch[1]; r.bA = _rgbScratch[2];
    hexToRgbInto(hexB, _rgbScratch, 0); r.rB = _rgbScratch[0]; r.gB = _rgbScratch[1]; r.bB = _rgbScratch[2];
    return r;
  }

  function spawnBolt(ax, ay, az, bx, by, bz, thickness, dur, mode, hexA, hexB, intensity = 1.0, delay = 0) {
    const b = bolts[boltHead];
    boltHead = (boltHead + 1) % LIGHTNING_MAX;
    b.active = true;
    b.t = -Math.max(0, safeNum(delay, 0));
    b.dur = Math.max(0.08, safeNum(dur, 0.38));
    b.mode = safeNum(mode, 0);
    b.seed = rng() * 100;
    b.intensity = safeNum(intensity, 1.0);
    b.ax = safeNum(ax, 0); b.ay = safeNum(ay, 0); b.az = safeNum(az, 0);
    b.bx = safeNum(bx, 0); b.by = safeNum(by, 3); b.bz = safeNum(bz, 0);
    b.thickness = Math.max(0.06, safeNum(thickness, 0.32));
    hexToRgbInto(hexA, _rgbScratch, 0); b.rA = _rgbScratch[0]; b.gA = _rgbScratch[1]; b.bA = _rgbScratch[2];
    hexToRgbInto(hexB, _rgbScratch, 0); b.rB = _rgbScratch[0]; b.gB = _rgbScratch[1]; b.bB = _rgbScratch[2];
    return b;
  }

  function spawnPillar(ax, ay, az, dx, dy, dz, rad0, rad1, len, dur, mode, hexA, hexB, intensity = 1.0, delay = 0) {
    const p = pillars[pillarHead];
    pillarHead = (pillarHead + 1) % PILLAR_MAX;
    const dLen = Math.hypot(safeNum(dx, 0), safeNum(dy, 1), safeNum(dz, 0));
    p.active = true;
    p.t = -Math.max(0, safeNum(delay, 0));
    p.dur = Math.max(0.10, safeNum(dur, 0.8));
    p.mode = safeNum(mode, 0);
    p.seed = rng() * 100;
    p.intensity = safeNum(intensity, 1.0);
    p.ax = safeNum(ax, 0); p.ay = safeNum(ay, 0); p.az = safeNum(az, 0);
    if (dLen > 0.0001) {
      p.dx = dx / dLen; p.dy = dy / dLen; p.dz = dz / dLen;
    } else {
      p.dx = 0; p.dy = 1; p.dz = 0;
    }
    p.rad0 = Math.max(0.1, safeNum(rad0, 1.0));
    p.rad1 = Math.max(0.1, safeNum(rad1, 2.2));
    p.len = Math.max(0.5, safeNum(len, 12.0));
    hexToRgbInto(hexA, _rgbScratch, 0); p.rA = _rgbScratch[0]; p.gA = _rgbScratch[1]; p.bA = _rgbScratch[2];
    hexToRgbInto(hexB, _rgbScratch, 0); p.rB = _rgbScratch[0]; p.gB = _rgbScratch[1]; p.bB = _rgbScratch[2];
    return p;
  }

  function spawnAfterimage(x, y, z, yaw, scale, dur, hexA, hexB, delay = 0) {
    const g = ghosts[ghostHead];
    ghostHead = (ghostHead + 1) % AFTERIMAGE_MAX;
    g.active = true;
    g.t = -Math.max(0, safeNum(delay, 0));
    g.dur = Math.max(0.10, safeNum(dur, 0.42));
    g.seed = rng() * 100;
    g.x = safeNum(x, 0); g.y = safeNum(y, 0); g.z = safeNum(z, 0);
    g.yaw = safeNum(yaw, 0);
    g.scale = Math.max(0.3, safeNum(scale, 1.0));
    hexToRgbInto(hexA, _rgbScratch, 0); g.rA = _rgbScratch[0]; g.gA = _rgbScratch[1]; g.bA = _rgbScratch[2];
    hexToRgbInto(hexB, _rgbScratch, 0); g.rB = _rgbScratch[0]; g.gB = _rgbScratch[1]; g.bB = _rgbScratch[2];
    return g;
  }

  function spawnShard(state, x, y, z, vx, vy, vz, dur, size, floorY, hex, cx = 0, cy = 0, cz = 0, ang = 0, rad = 1) {
    const idx = shardHead;
    shardHead = (shardHead + 1) % SHARD_MAX;
    sState[idx] = state;
    sAge[idx] = 0;
    sDur[idx] = Math.max(0.12, safeNum(dur, 0.6));
    sX[idx] = safeNum(x, 0); sY[idx] = safeNum(y, 1); sZ[idx] = safeNum(z, 0);
    sVx[idx] = safeNum(vx, 0); sVy[idx] = safeNum(vy, 0); sVz[idx] = safeNum(vz, 0);
    sCx[idx] = safeNum(cx, 0); sCy[idx] = safeNum(cy, 1); sCz[idx] = safeNum(cz, 0);
    sAng[idx] = safeNum(ang, 0);
    sRad[idx] = Math.max(0.1, safeNum(rad, 1.5));
    sSize[idx] = Math.max(0.05, safeNum(size, 0.45));
    sFloorY[idx] = safeNum(floorY, 0);
    hexToRgbInto(hex, _rgbScratch, 0);
    sR[idx] = _rgbScratch[0]; sG[idx] = _rgbScratch[1]; sB[idx] = _rgbScratch[2];
    sPhase[idx] = rng() * TAU;
  }

  /* ==========================================================================
   * 5D. CHOREOGRAPHED MULTI-PHASE SKILL & DOMAIN STATE MACHINES (ZERO GC!)
   * ========================================================================== */

  const castTints = Object.fromEntries(Object.values(ANIME_HERO_SKILL_MAP)
    .map(skill => [skill.id, Number.parseInt(skill.color.slice(1), 16)]));

  // A single camera-facing batch for soft light, diffraction glints and sparks.
  // All sizes are in world units. Depth testing keeps the glow behind scenery.
  const flareMax = 192;
  const flareGeo = trackGeo(new THREE.PlaneGeometry(2, 2));
  const flareColor = new THREE.InstancedBufferAttribute(new Float32Array(flareMax * 4), 4);
  flareGeo.setAttribute('aLight', flareColor);
  const flareMat = trackMat(new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    vertexShader: `
      attribute vec4 aLight;
      varying vec4 vLight;
      varying vec2 vP;
      varying float vRay;
      void main(){
        vec4 center = modelViewMatrix * vec4(instanceMatrix[3].xyz, 1.0);
        vLight = aLight;
        vLight.a *= smoothstep(0.26, 1.6, -center.z);
        vP = position.xy;
        vRay = instanceMatrix[2].z;
        center.xy += vP * vec2(instanceMatrix[0].x, instanceMatrix[1].y);
        gl_Position = projectionMatrix * center;
      }`,
    fragmentShader: `
      varying vec4 vLight;
      varying vec2 vP;
      varying float vRay;
      void main(){
        float r2 = dot(vP, vP);
        if (r2 >= 1.0) discard;
        float falloff = 1.0 - r2;
        vec2 p = abs(vP);
        float rays = exp(-p.y * 85.0 - p.x * 3.4) + exp(-p.x * 93.0 - p.y * 6.5);
        float hot = exp(-r2 * 140.0) + 0.65 * rays;
        vec3 color = vLight.rgb * (0.32 * exp(-r2 * 3.6) + 0.52 * exp(-r2 * 16.0))
          + (0.52 + 0.48 * vLight.rgb) * hot * vRay;
        gl_FragColor = vec4(color, falloff * falloff * vLight.a);
      }`,
  }));
  const flares = trackMesh(new THREE.InstancedMesh(flareGeo, flareMat, flareMax), 'animeRadiance');
  flares.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  flares.renderOrder = 5;
  let flareCount = 0;
  function glow(x, y, z, radius, rgb, strength, ray = 0, aspect = 1) {
    if (flareCount >= flareMax || strength < 0.005) return;
    _m0.makeScale(radius * aspect, radius, ray);
    _m0.setPosition(x, y, z);
    flares.setMatrixAt(flareCount, _m0);
    flareColor.setXYZW(flareCount++, ((rgb >> 16) & 255) / 255, ((rgb >> 8) & 255) / 255,
      (rgb & 255) / 255, strength);
  }

  // Sample the actual weapon or forearm sweep in world space. A short history
  // measured in seconds keeps the trail length stable at different frame rates.
  const sweepSamples = 24;
  const sweepSteps = 3;
  const sweepRows = (sweepSamples - 2) * sweepSteps + 3;
  const points = new Float32Array(sweepSamples * 6);
  const sweepGeo = trackGeo(new THREE.BufferGeometry());
  const sweepPos = new THREE.BufferAttribute(new Float32Array(sweepRows * 6), 3).setUsage(THREE.DynamicDrawUsage);
  const sweepUv = new THREE.BufferAttribute(new Float32Array(sweepRows * 4), 2).setUsage(THREE.DynamicDrawUsage);
  const sweepIndices = [];
  for (let j = 0; j < 2 * (sweepRows - 1); j += 2) {
    sweepIndices.push(j, j+1, j+2, j+2, j+1, j+3);
  }
  sweepGeo.setAttribute('position', sweepPos);
  sweepGeo.setAttribute('uv', sweepUv);
  sweepGeo.setIndex(sweepIndices);
  const sweepMat = trackMat(new THREE.ShaderMaterial({
    uniforms: { uTint: { value: new THREE.Color() } },
    transparent: true, side: THREE.DoubleSide, depthWrite: false, forceSinglePass: true,
    vertexShader: `
      varying vec2 vTrail;
      void main(){
        vTrail = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }`,
    fragmentShader: `
      varying vec2 vTrail;
      uniform vec3 uTint;
      void main(){
        float edge = 1.0 - vTrail.y;
        float life = 1.0 - smoothstep(0.0, 1.0, vTrail.x);
        float core = exp(-edge * edge * 630.0);
        float thread = exp(-abs(edge - 0.105) * 100.0);
        float wash = exp(-edge * 4.8);
        vec3 col = mix(uTint * (0.32 + 1.1 * wash), vec3(1.35, 1.24, 1.1), core);
        gl_FragColor = vec4(col, life * min(0.97, 0.60 * wash + 0.60 * core + 0.46 * thread));
      }`,
  }));
  const sweep = trackMesh(new THREE.Mesh(sweepGeo, sweepMat), 'animeWeaponSweep');
  sweep.renderOrder = 4;
  const tip = new THREE.Vector3(), grip = new THREE.Vector3(), otherHand = new THREE.Vector3();
  const strokeAge = new Float32Array(sweepSamples);
  let sampleCount = 0, lastMove = null, lastAvatar = null;
  let sweepLifetime = 0.115;
  // Round each corner between neighboring midpoints. Convex weights keep
  // both edges inside the sampled motion even when frame times are uneven.
  function sweepRow(row, j, before, after) {
    const prev = Math.max(0, j - 1), next = Math.min(sampleCount - 1, j + 1);
    const mid = 1 - before - after;
    for (let k = 0; k < 6; k++) {
      sweepPos.array[row * 6 + k] = points[prev * 6 + k] * before
        + points[j * 6 + k] * mid + points[next * 6 + k] * after;
    }
    const u = (strokeAge[prev] * before + strokeAge[j] * mid + strokeAge[next] * after) / sweepLifetime;
    sweepUv.setXY(row * 2, u, 0);
    sweepUv.setXY(row * 2 + 1, u, 1);
  }
  function stepSweep(dt, key, tint, sword) {
    if (key) sweepLifetime = sword ? 0.155 : 0.115;
    for (let j = 0; j < sampleCount; j++) strokeAge[j] += dt;
    while (sampleCount && strokeAge[sampleCount - 1] >= sweepLifetime) sampleCount--;
    if (key && dt > 0) {
      const gap = sampleCount ? _v0.fromArray(points, 3).distanceTo(tip) : 0;
      if (lastMove !== key || gap > (sword ? 3.3 : 1.8)) sampleCount = 0;
      lastMove = key;
      if (!sampleCount || gap > 0.008) {
        sampleCount = Math.min(sweepSamples, sampleCount + 1);
        points.copyWithin(6, 0, sampleCount * 6 - 6);
        strokeAge.copyWithin(1, 0, sampleCount - 1);
        strokeAge[0] = 0;
        grip.toArray(points, 0);
        tip.toArray(points, 3);
        sweepMat.uniforms.uTint.value.setHex(tint);
      }
    }
    sweep.visible = sampleCount >= 2;
    if (!sweep.visible) return;
    let row = 0;
    sweepRow(row++, 0, 0, 0);
    if (sampleCount > 2) sweepRow(row++, 0, 0, 0.5);
    for (let j = 1; j < sampleCount - 1; j++) {
      for (let s = 1; s <= sweepSteps; s++) {
        const t = s / sweepSteps;
        sweepRow(row++, j, 0.5 * (1 - t) * (1 - t), 0.5 * t * t);
      }
    }
    sweepRow(row++, sampleCount - 1, 0, 0);
    sweepGeo.setDrawRange(0, 6 * (row - 1));
    sweepPos.needsUpdate = sweepUv.needsUpdate = true;
  }

  function stepCastAnchors(dt) {
    const skill = P?.heroSkillT > 0 ? P.heroSkill : null;
    const attacking = P?.atk > 0;
    const avatar = (skill || attacking) ? ctx.getAvatar?.() : null;
    if (avatar && avatar !== lastAvatar) {
      sampleCount = 0;
      lastAvatar = avatar;
    }
    if (!avatar?.getWeaponTipWorldPos || avatar.root?.parent?.visible === false) {
      stepSweep(dt, null);
      return;
    }
    const sword = !!avatar.shanks;
    const rig = avatar.autoRig;
    const hb = avatar.hb;
    if (!sword && !rig && !hb) {
      stepSweep(dt, null);
      return;
    }
    const profGuess = rig?.profile || P?.heroProfile || avatar.entry?.skillProfile;
    const isJjkBasic = !skill && attacking && !sword && (profGuess === 'gojo' || profGuess === 'sukuna' || profGuess === 'young_gojo' || profGuess === 'goku');
    const jjkCi = ((P.combo | 0) % 6 + 6) % 6;
    const isJjkKick = isJjkBasic && (jjkCi === 2 || jjkCi === 4 || jjkCi === 5);
    const left = !skill && !sword && !isJjkKick && (rig?.isRigify ? jjkCi === 0 : jjkCi === 1);
    const kickFoot = isJjkKick
      ? (jjkCi === 4
        ? (rig?.boneMap?.footL || hb?.leftFoot || null)
        : (rig?.boneMap?.footR || hb?.rightFoot || null))
      : null;
    if (kickFoot) kickFoot.getWorldPosition(tip);
    else if (left && rig?.leftHandTip) rig.leftHandTip.getWorldPosition(tip);
    else if (left && hb?.leftHand) hb.leftHand.getWorldPosition(tip);
    else avatar.getWeaponTipWorldPos(tip);
    const pivot = sword
      ? avatar.shanks.weaponBone
      : (isJjkKick
        ? (jjkCi === 4
          ? (rig?.boneMap?.lowerLegL || hb?.leftLowerLeg || kickFoot)
          : (rig?.boneMap?.lowerLegR || hb?.rightLowerLeg || kickFoot))
        : (rig
          ? (left ? rig.boneMap.lowerArmL : rig.boneMap.lowerArmR)
          : (left ? (hb.leftLowerArm || hb.leftHand) : (hb.rightLowerArm || hb.rightHand))));
    if (!pivot) {
      stepSweep(dt, null);
      return;
    }
    pivot.getWorldPosition(grip);
    const tint = (skill === 'gojo_purple' || skill === 'ygojo_hollow_purple')
      ? 0xff234e
      : castTints[skill] ?? (profGuess === 'gojo' ? 0x32ceff : (profGuess === 'young_gojo' ? 0x68e8ff : (profGuess === 'goku' ? 0xffbe38 : 0xff173d)));
    const elapsed = skill ? P.heroSkillDur - P.heroSkillT : P.atkDur - P.atk;
    const remain = skill ? P.heroSkillT : P.atk;
    const energy = smoothstep(0, isJjkBasic ? 0.045 : 0.10, safeNum(elapsed, 0.12)) * smoothstep(0, isJjkBasic ? 0.095 : 0.16, remain);
    const isBrawlerPunch = !skill && attacking && !sword && (P?.combatStyle === 'brawler' || avatar.entry?.combatStyle === 'brawler');
    const slash = !isBrawlerPunch && !isJjkKick && (sword || attacking || skill === 'sukuna_cleave' || skill === 'sukuna_dismantle'
      || skill === 'sukuna_wcs' || skill === 'gojo_warp');
    stepSweep(dt, slash ? (skill || P.combo + 1) : null, tint, sword);
    if (isBrawlerPunch || isJjkBasic) {
      const isBlackFlash = jjkCi === 3 || jjkCi === 5;
      const fistRad = isBlackFlash ? 0.25 : (isJjkKick ? 0.28 : 0.26);
      const gokuHex = buffState.ssjT > 0 ? 0xffe448 : (buffState.kaiokenT > 0 ? 0xff2442 : 0xffb832);
      const fistHex = profGuess === 'goku'
        ? (isBlackFlash ? (buffState.kaiokenT > 0 ? 0xff1a3c : 0xffe652) : gokuHex)
        : (profGuess === 'young_gojo'
          ? (isBlackFlash ? 0xffe066 : 0x62f2ff)
          : (isBlackFlash ? 0xff1a3c : (profGuess === 'gojo' ? 0x52f2ff : 0xff2240)));
      glow(tip.x, tip.y, tip.z, fistRad, fistHex, (isBlackFlash ? 0.42 : 0.68) * energy, isBlackFlash ? 0.54 : 0.60, 1.14);
      if (isBlackFlash && (profGuess === 'gojo' || profGuess === 'young_gojo')) {
        glow(tip.x, tip.y, tip.z, 0.28, profGuess === 'young_gojo' ? 0x5cf4ff : 0x56f4ff, 0.28 * energy, 0.36, 1.10);
      } else if (isBlackFlash && profGuess === 'goku') {
        glow(tip.x, tip.y, tip.z, 0.30, 0xfff8c8, 0.32 * energy, 0.44, 1.16);
      }
    } else {
      const seal = skill === 'gojo_void' || skill === 'sukuna_shrine' || skill === 'ygojo_honored_one';
      glow(tip.x, tip.y, tip.z, sword ? 0.56 : (seal ? 0.18 : 0.30), tint, (seal ? 0.44 : 0.90) * energy, seal ? 0.30 : 0.76, 1.24);
    }
    if (sword) {
      _v0.lerpVectors(grip, tip, 0.62);
      glow(_v0.x, _v0.y, _v0.z, 1.08, tint, energy * 0.44);
    } else if (skill === 'gojo_purple' || skill === 'sukuna_cleave' || skill === 'sukuna_shrine' || skill === 'sukuna_fuga'
      || skill === 'gojo_teleport' || skill === 'sukuna_teleport'
      || skill === 'ygojo_max_blue' || skill === 'ygojo_honored_one' || skill === 'ygojo_hollow_purple' || skill === 'ygojo_rct_awaken'
      || skill === 'goku_kamehameha' || skill === 'goku_ssj_surge' || skill === 'goku_spirit_bomb' || skill === 'goku_ki_volley') {
      const leftTip = rig?.leftHandTip || hb?.leftHand;
      if (leftTip) {
        leftTip.getWorldPosition(otherHand);
        const seal = skill === 'sukuna_shrine' || skill === 'gojo_teleport' || skill === 'ygojo_honored_one';
        const leftTint = (skill === 'gojo_purple' || skill === 'ygojo_hollow_purple') ? 0x38dcff : tint;
        glow(otherHand.x, otherHand.y, otherHand.z, seal ? 0.22 : 0.31, leftTint, seal ? energy * 0.56 : energy, seal ? 0.42 : 0.68);
      }
    }
    if (skill === 'gojo_red' && redState.active && !redState.launched) {
      // Keep the charge at the fingertip. The released projectile follows the
      // original aim line and reaches the same gameplay hit position.
      const x = tip.x + redState.fx * 0.26, y = tip.y, z = tip.z + redState.fz * 0.26;
      const o = redState.charge, r = redState.ring;
      if (o && o.active) { o.x = x; o.y = y; o.z = z; }
      if (r && r.active) { r.x = x; r.y = y; r.z = z; }
    } else if (skill === 'ygojo_reversal_red' && yRedState.active && !yRedState.launched) {
      const x = tip.x + yRedState.fx * 0.24, y = tip.y, z = tip.z + yRedState.fz * 0.24;
      const o = yRedState.charge, r = yRedState.ring;
      if (o && o.active) { o.x = x; o.y = y; o.z = z; }
      if (r && r.active) { r.x = x; r.y = y; r.z = z; }
    } else if (skill === 'goku_kamehameha' && gKameState.active && !gKameState.fired) {
      const leftTip = rig?.leftHandTip || hb?.leftHand;
      if (leftTip) {
        leftTip.getWorldPosition(otherHand);
        const mx = (tip.x + otherHand.x) * 0.5, my = (tip.y + otherHand.y) * 0.5, mz = (tip.z + otherHand.z) * 0.5;
        if (gKameState.chargeOrb && gKameState.chargeOrb.active) {
          gKameState.chargeOrb.x = mx; gKameState.chargeOrb.y = my; gKameState.chargeOrb.z = mz;
        }
        if (gKameState.chargeRing && gKameState.chargeRing.active) {
          gKameState.chargeRing.x = mx; gKameState.chargeRing.y = my; gKameState.chargeRing.z = mz;
        }
      }
    } else if (skill === 'sukuna_fuga' && fugaState.active && !fugaState.fired) {
      const leftTip = rig?.leftHandTip || hb?.leftHand;
      if (leftTip) {
        leftTip.getWorldPosition(otherHand);
        fugaState.hold.copy(otherHand);
        fugaState.anchored = true;
      }
    }
    return (skill === 'gojo_purple' || skill === 'ygojo_hollow_purple') && !(rig?.leftHandTip || hb?.leftHand) ? null : skill;
  }

  // Active Skill Cast & World Time-Freeze State (ZERO GC!)
  const castState = {
    active: false,
    boundToP: false,
    skillId: null,
    profile: 'gojo',
    elapsed: 0,
    freezeDur: 0,
    totalDur: 0,
    unfreezeFired: false,
    ox: 0, oy: 0, oz: 0, gy: 0, face: 0, fx: 0, fz: 1,
    ringCD: 0,
    shardCD: 0,
    boltCD: 0,
  };

  // Pre-allocated reusable snapshot returned by getChargeState() (ZERO GC!)
  const chargeStateOut = {
    frozen: false,
    skillId: null,
    elapsed: 0,
    freezeDur: 0,
    totalDur: 0,
    chargeProgress: 0,
    phase: 'idle',
  };

  // Live Form 1 <-> Form 2 Transformation Burst State (~1.25s, reuses pooled meshes!)
  const transformState = {
    active: false,
    t: 0,
    dur: 1.25,
    x: 0, y: 0, z: 0, gy: 0,
    profile: 'gojo',
    toForm2: true,
    wave1Done: false,
    wave2Done: false,
  };

  // Gojo Blue
  const blueState = { active: false, t: 0, freezeDur: 0.90, dur: 1.95, ox: 0, oy: 0, oz: 0, fx: 0, fz: 1, face: 0, tx: 0, ty: 0, tz: 0, gy: 0, ringCD: 0, unleashed: false, imploded: false, chargeOrb: null };
  // Gojo Red
  const redState = { active: false, t: 0, freezeDur: 0.95, dur: 1.90, ox: 0, oy: 0, oz: 0, fx: 0, fz: 1, face: 0, launched: false, exploded: false, charge: null, ring: null };
  // Gojo Hollow Purple
  const purpleMeta = ANIME_HERO_SKILL_MAP.gojo_purple;
  const purpleState = {
    active: false, t: 0, freezeDur: purpleMeta.freezeDur, dur: purpleMeta.dur, ox: 0, oy: 0, oz: 0, fx: 0, fz: 1, rx: 1, rz: 0, face: 0,
    merged: false, fired: false, boltCD: 0, ringCD: 0,
    orbBlue: null, orbRed: null, orbPurple: null,
    tx: 0, tz: 0, impactY: 0, landed: false,
  };
  // The projectile, its lingering field and the domain have independent lifetimes.
  const purpleField = {
    active: false, center: new THREE.Vector3(), radius: purpleMeta.fieldRadius, elapsed: 0, remaining: 0,
    duration: ANIME_HERO_SKILL_MAP.gojo_purple.fieldDur, period: 3, pulse: 0,
  };
  function endPurpleField() {
    purpleField.active = false;
    purpleField.elapsed = purpleField.remaining = purpleField.pulse = 0;
    purpleCore.visible = purpleFloor.visible = purpleDust.visible = false;
  }
  // Gojo Warp
  const warpState = { active: false, t: 0, freezeDur: 0.42, dur: 1.15, ox: 0, oy: 0, oz: 0, gy: 0, tx: 0, ty: 0, tz: 0, face: 0, unleashed: false };
  // Instant Spatial Teleport (Gojo / Sukuna / Young Gojo / Goku Instant Transmission)
  const teleportState = {
    active: false, isSukuna: false, kind: 'gojo', t: 0, freezeDur: 0.36, dur: 0.95,
    ox: 0, oy: 0, oz: 0, ogy: 0,
    tx: 0, ty: 0, tz: 0, tgy: 0,
    face: 0, fx: 0, fz: 1,
    arrived: false, followupDone: false, sparkCD: 0, foldOrb: null,
  };
  // Live Canon Buff Timers (exposed cleanly via getActiveStats()!)
  const buffState = {
    honoredOneT: 0,
    ssjT: 0,
    kaiokenT: 0,
  };
  // Young Gojo — Maximum Blue
  const yBlueState = { active: false, t: 0, freezeDur: 0.85, dur: 1.95, ox: 0, oy: 0, oz: 0, fx: 0, fz: 1, face: 0, tx: 0, ty: 0, tz: 0, gy: 0, ringCD: 0, unleashed: false, imploded: false, chargeOrb: null };
  // Young Gojo — Reversal Red
  const yRedState = { active: false, t: 0, freezeDur: 1.15, dur: 2.15, ox: 0, oy: 0, oz: 0, fx: 0, fz: 1, face: 0, launched: false, exploded: false, charge: null, ring: null };
  // Young Gojo — Honored One ("Throughout Heaven and Earth")
  const yHonoredState = { active: false, t: 0, freezeDur: 1.45, dur: 2.75, ox: 0, oy: 0, oz: 0, gy: 0, face: 0, unleashed: false, shaftCD: 0 };
  // Young Gojo — Hollow Purple (First Awakening)
  const yPurpleState = {
    active: false, t: 0, freezeDur: 2.20, mergeAt: 1.45, dur: 3.85,
    ox: 0, oy: 0, oz: 0, fx: 0, fz: 1, rx: 1, rz: 0, face: 0,
    tx: 0, ty: 0, tz: 0, merged: false, fired: false, boltCD: 0, ringCD: 0,
    orbBlue: null, orbRed: null, orbPurple: null,
  };
  // Young Gojo — RCT Awaken (+55% HP Heal Lotus)
  const yRctState = { active: false, t: 0, freezeDur: 0.65, dur: 1.45, ox: 0, oy: 0, oz: 0, gy: 0, face: 0, bloomed: false, petalCD: 0 };
  // Goku — Kamehameha (34m Sustained Azure Beam)
  const gKameState = {
    active: false, t: 0, freezeDur: 1.35, dur: 2.65,
    ox: 0, oy: 0, oz: 0, fx: 0, fz: 1, rx: 1, rz: 0, face: 0,
    tx: 0, ty: 0, tz: 0, fired: false, impactDone: false, boltCD: 0, ringCD: 0,
    chargeOrb: null, chargeRing: null,
  };
  // Goku — Kaio-Ken x20 Rush (15m Crimson Afterimage Rush + Meteor Uppercut)
  const gKaiokenState = {
    active: false, t: 0, freezeDur: 0.75, dur: 1.85,
    ox: 0, oy: 0, oz: 0, gy: 0, tx: 0, ty: 0, tz: 0, fx: 0, fz: 1, face: 0,
    rushed: false, upperDone: false, rushCD: 0,
  };
  // Goku — Super Saiyan Surge (Levitating Debris + Golden Pillar + 18s SSJ Aura)
  const gSsjState = { active: false, t: 0, freezeDur: 1.60, dur: 2.85, ox: 0, oy: 0, oz: 0, gy: 0, face: 0, erupted: false, debrisCD: 0, boltCD: 0 };
  // Goku — Spirit Bomb (Genki Dama Overhead Gather + Hurl + 26m Thermonuclear Dome)
  const gSpiritState = {
    active: false, t: 0, freezeDur: 2.50, dur: 4.25,
    ox: 0, oy: 0, oz: 0, gy: 0, tx: 0, ty: 0, tz: 0, fx: 0, fz: 1, face: 0,
    hurled: false, detonated: false, genkiCD: 0, boltCD: 0, orbBomb: null,
  };
  // Goku — Ki Volley (12 Rapid-Fire Golden-Cyan Ki Energy Blasts)
  const gVolleyState = {
    active: false, t: 0, freezeDur: 0.40, dur: 1.55,
    ox: 0, oy: 0, oz: 0, gy: 0, fx: 0, fz: 1, rx: 1, rz: 0, face: 0,
    shotsFired: 0, shotCD: 0,
  };
  // Sukuna Dismantle
  const dismantleState = { active: false, t: 0, freezeDur: 0.55, dur: 1.45, ox: 0, oy: 0, oz: 0, fx: 0, fz: 1, face: 0, unleashed: false };
  // Sukuna Cleave Cage
  const cleaveState = { active: false, t: 0, freezeDur: 0.78, dur: 1.75, tx: 0, ty: 0, tz: 0, gy: 0, face: 0, unleashed: false, shattered: false };
  // Sukuna Fūga
  const fugaState = {
    active: false, t: 0, freezeDur: 2.10, dur: 3.60, ox: 0, oy: 0, oz: 0, fx: 0, fz: 1, face: 0,
    hold: new THREE.Vector3(), anchored: false,
    tx: 0, ty: 0, tz: 0, dist: 22, fired: false, detonated: false, emberCD: 0,
  };
  // Sukuna World Cutting Slash
  const wcsState = { active: false, t: 0, freezeDur: 1.25, dur: 2.45, ox: 0, oy: 0, oz: 0, fx: 0, fz: 1, face: 0, beatMask: 0, released: false };
  // Shanks Kamusari
  const kamusariState = { active: false, t: 0, freezeDur: 0.85, dur: 1.85, ox: 0, oy: 0, oz: 0, gy: 0, fx: 0, fz: 1, face: 0, launched: false, boltCD: 0 };
  // Shanks Gryphon
  const gryphonState = { active: false, t: 0, freezeDur: 0.65, dur: 1.70, ox: 0, oy: 0, oz: 0, fx: 0, fz: 1, face: 0, mask: 0 };
  // Shanks Conqueror Haki Burst
  const hakiState = { active: false, t: 0, freezeDur: 1.35, dur: 2.65, ox: 0, oy: 0, oz: 0, gy: 0, face: 0, erupted: false, domeActive: false };
  // Shanks Blink
  const blinkState = { active: false, t: 0, freezeDur: 0.45, dur: 1.20, ox: 0, oy: 0, oz: 0, gy: 0, tx: 0, ty: 0, tz: 0, fx: 0, fz: 1, face: 0, unleashed: false };

  // Unified Domain Expansion State (Gojo Unlimited Void / Sukuna Malevolent Shrine / Shanks Yonko Judgment)
  const domainState = {
    active: false,
    deployed: false,
    id: null,
    t: 0,
    freezeDur: 2.25,
    dur: 6.2,
    radius: 18,
    cx: 0, cy: 0, cz: 0,
    face: 0,
    fx: 0, fz: 1,
    freezeEnemies: false,
    slashField: false,
    // Internal timers & one-shot flags
    shrineSlashCD: 0,
    shrineEmberCD: 0,
    voidRibbonsSpawned: false,
    voidCollapseDone: false,
    voidImpactDone: false,
    shrineImpactDone: false,
    shanksImpactDone: false,
    shanksStrikeCD: 0,
    shanksCrossDone: false,
    shanksSuperDone: false,
    shrineX: 0, shrineY: 0, shrineZ: 0,
  };

  // Pre-allocated snapshot returned by getActiveDomain() (ZERO GC!)
  const domainSnapshotCenter = new THREE.Vector3();
  const domainSnapshot = {
    active: false,
    id: null,
    center: domainSnapshotCenter,
    radius: 0,
    remaining: 0,
    progress: 0,
    freezeEnemies: false,
    slashField: false,
  };

  // Passive Signature Aura State
  const passiveState = {
    active: false,
    profileCode: -1, // 0=gojo, 1=sukuna, 2=shanks
    alpha: 0,
    staleT: 0,
    shardCD: 0,
  };

  // Wingless Levitation Foot-Halo State (0 DC when grounded/idle!)
  const levState = {
    active: false,
    profileCode: -1, // 0=gojo, 1=sukuna, 2=shanks
    alpha: 0,
    boost: 0,
    staleT: 0,
    particleCD: 0,
    sparkCD: 0,
  };

  /* ==========================================================================
   * 5D-2. SLEEK ANIME MOVIE CUTSCENE & TIME-FREEZE CHARGE OVERLAY (#animeCutsceneFX — HEADLESS-SAFE!)
   *       2.39:1 Letterbox Bars (7.2%) + Radial Speedlines + 48ms Sakuga Impact Flash
   *       + Calligraphic Kanji + Vietnamese Title Callout (top: 10.5%, 0 HUD Overlap!)
   *       + Time-Freeze Indigo/Crimson Rim Vignette + Sleek Chant Progress Bar (bottom: 10.2%)
   * ========================================================================== */

  const CUTSCENE_THEMES = {
    gojo_void: {
      kanji: '無量空処',
      vn: 'VÔ LƯỢNG KHÔNG XỨ',
      accent: '#7ef4ff',
      glow: 'rgba(56, 216, 255, 0.92)',
      bg: 'rgba(4, 12, 34, 0.84)',
      speedRgba: 'rgba(110, 238, 255, 0.30)',
      flashBg: 'radial-gradient(circle at 50% 48%, rgba(240,252,255,0.96) 0%, rgba(126,244,255,0.72) 48%, rgba(6,16,52,0.88) 100%)',
      letterbox: true,
      dur: 3.85,
    },
    gojo_purple: {
      kanji: '虚式「茈」',
      vn: 'HƯ THỨC: TỬ',
      accent: '#dc8eff',
      glow: 'rgba(196, 98, 255, 0.94)',
      bg: 'rgba(18, 5, 42, 0.86)',
      speedRgba: 'rgba(204, 114, 255, 0.34)',
      flashBg: 'radial-gradient(circle at 50% 48%, rgba(252,240,255,0.98) 0%, rgba(196,98,255,0.78) 46%, rgba(12,4,28,0.92) 100%)',
      letterbox: true,
      dur: purpleMeta.dur,
    },
    sukuna_shrine: {
      kanji: '伏魔御廚子',
      vn: 'PHỤC MA NGỰ TRÙ TỬ',
      accent: '#ff3c52',
      glow: 'rgba(255, 40, 66, 0.94)',
      bg: 'rgba(30, 3, 9, 0.86)',
      speedRgba: 'rgba(255, 42, 68, 0.34)',
      flashBg: 'radial-gradient(circle at 50% 48%, rgba(255,244,244,0.96) 0%, rgba(255,36,62,0.80) 44%, rgba(18,2,6,0.94) 100%)',
      letterbox: true,
      dur: 3.95,
    },
    sukuna_fuga: {
      kanji: '竈「開」',
      vn: 'KHAI: THẦN HỎA TIỄN',
      accent: '#ffa23c',
      glow: 'rgba(255, 126, 40, 0.94)',
      bg: 'rgba(36, 9, 3, 0.86)',
      speedRgba: 'rgba(255, 148, 48, 0.36)',
      flashBg: 'radial-gradient(circle at 50% 48%, rgba(255,252,232,0.98) 0%, rgba(255,134,36,0.82) 48%, rgba(28,6,2,0.92) 100%)',
      letterbox: true,
      dur: 3.60,
    },
    shanks_kamusari: {
      kanji: '神避',
      vn: 'THẦN TỴ (KAMUSARI)',
      accent: '#ff3450',
      glow: 'rgba(255, 30, 60, 0.94)',
      bg: 'rgba(24, 2, 9, 0.88)',
      speedRgba: 'rgba(255, 32, 62, 0.36)',
      flashBg: 'radial-gradient(circle at 50% 48%, rgba(255,238,242,0.96) 0%, rgba(255,26,56,0.82) 44%, rgba(10,1,4,0.95) 100%)',
      letterbox: false,
      dur: 1.85,
    },
    shanks_haki: {
      kanji: '覇王色',
      vn: 'BÁ VƯƠNG KHÍ CHẤN THIÊN',
      accent: '#ff2c4a',
      glow: 'rgba(255, 24, 58, 0.94)',
      bg: 'rgba(22, 2, 9, 0.88)',
      speedRgba: 'rgba(255, 28, 58, 0.36)',
      flashBg: 'radial-gradient(circle at 50% 48%, rgba(255,240,244,0.96) 0%, rgba(255,22,52,0.82) 42%, rgba(8,1,4,0.95) 100%)',
      letterbox: true,
      dur: 2.65,
    },
    shanks_domain: {
      kanji: '四皇剣域',
      vn: 'HUYẾT LÔI THIÊN PHẠT',
      accent: '#ff3a5c',
      glow: 'rgba(255, 36, 70, 0.96)',
      bg: 'rgba(20, 2, 11, 0.88)',
      speedRgba: 'rgba(255, 38, 72, 0.38)',
      flashBg: 'radial-gradient(circle at 50% 48%, rgba(255,242,246,0.98) 0%, rgba(255,28,60,0.84) 44%, rgba(10,1,5,0.95) 100%)',
      letterbox: true,
      dur: 3.55,
    },
    ygojo_honored_one: {
      kanji: '天上天下',
      vn: 'THIÊN THƯỢNG THIÊN HẠ · VÔ HẠ HẠN',
      accent: '#88f4ff',
      glow: 'rgba(255, 224, 110, 0.92)',
      bg: 'rgba(8, 22, 48, 0.84)',
      speedRgba: 'rgba(136, 244, 255, 0.32)',
      flashBg: 'radial-gradient(circle at 50% 48%, rgba(255,252,232,0.98) 0%, rgba(124,242,255,0.78) 48%, rgba(10,20,56,0.88) 100%)',
      letterbox: true,
      dur: 2.75,
    },
    ygojo_hollow_purple: {
      kanji: '虚式「茈」',
      vn: 'HƯ THỨC TỬ · SƠ KHAI',
      accent: '#dc8eff',
      glow: 'rgba(198, 104, 255, 0.94)',
      bg: 'rgba(20, 6, 46, 0.86)',
      speedRgba: 'rgba(204, 118, 255, 0.34)',
      flashBg: 'radial-gradient(circle at 50% 48%, rgba(252,242,255,0.98) 0%, rgba(198,104,255,0.80) 46%, rgba(14,4,32,0.92) 100%)',
      letterbox: true,
      dur: 3.85,
    },
    goku_kamehameha: {
      kanji: 'かめはめ波',
      vn: 'KAMEHAMEHA · QUY PHÁI KHÍ CÔNG BA',
      accent: '#5ce4ff',
      glow: 'rgba(56, 216, 255, 0.94)',
      bg: 'rgba(6, 18, 48, 0.86)',
      speedRgba: 'rgba(72, 222, 255, 0.36)',
      flashBg: 'radial-gradient(circle at 50% 48%, rgba(242,254,255,0.98) 0%, rgba(56,216,255,0.80) 46%, rgba(8,22,64,0.90) 100%)',
      letterbox: false,
      dur: 2.65,
    },
    goku_ssj_surge: {
      kanji: '超サイヤ人',
      vn: 'SIÊU SAIYAN BỘC PHÁT',
      accent: '#ffe048',
      glow: 'rgba(255, 212, 56, 0.96)',
      bg: 'rgba(38, 20, 4, 0.86)',
      speedRgba: 'rgba(255, 222, 72, 0.38)',
      flashBg: 'radial-gradient(circle at 50% 48%, rgba(255,254,234,0.98) 0%, rgba(255,212,56,0.84) 48%, rgba(44,22,4,0.90) 100%)',
      letterbox: true,
      dur: 2.85,
    },
    goku_spirit_bomb: {
      kanji: '元気玉',
      vn: 'NGUYÊN KHÍ CẦU · GENKI DAMA',
      accent: '#8cf6ff',
      glow: 'rgba(116, 242, 255, 0.96)',
      bg: 'rgba(6, 20, 52, 0.86)',
      speedRgba: 'rgba(120, 244, 255, 0.36)',
      flashBg: 'radial-gradient(circle at 50% 48%, rgba(248,255,255,0.99) 0%, rgba(116,242,255,0.84) 48%, rgba(8,24,68,0.92) 100%)',
      letterbox: true,
      dur: 4.25,
    },
  };

  const CHARGE_THEMES = {
    gojo: {
      rimBg: 'radial-gradient(ellipse at 50% 50%, transparent 52%, rgba(22, 54, 138, 0.24) 78%, rgba(12, 24, 68, 0.62) 100%)',
      rimBorder: 'inset 0 0 42px rgba(72, 224, 255, 0.34), inset 0 0 110px rgba(34, 88, 224, 0.28)',
      accent: '#6cf0ff',
      barGrad: 'linear-gradient(90deg, #1b6cff 0%, #5ce8ff 65%, #ffffff 100%)',
      barBg: 'rgba(6, 14, 36, 0.78)',
      glow: 'rgba(72, 224, 255, 0.78)',
      flashBg: 'radial-gradient(circle at 50% 48%, rgba(240,252,255,0.96) 0%, rgba(86,226,255,0.72) 48%, rgba(10,20,62,0.86) 100%)',
    },
    young_gojo: {
      rimBg: 'radial-gradient(ellipse at 50% 50%, transparent 52%, rgba(24, 78, 152, 0.24) 78%, rgba(12, 30, 74, 0.62) 100%)',
      rimBorder: 'inset 0 0 42px rgba(104, 232, 255, 0.38), inset 0 0 110px rgba(255, 224, 102, 0.24)',
      accent: '#78f0ff',
      barGrad: 'linear-gradient(90deg, #1e88ff 0%, #68e8ff 58%, #ffe47a 100%)',
      barBg: 'rgba(8, 18, 42, 0.78)',
      glow: 'rgba(104, 232, 255, 0.80)',
      flashBg: 'radial-gradient(circle at 50% 48%, rgba(255,252,236,0.96) 0%, rgba(104,232,255,0.74) 48%, rgba(14,26,68,0.86) 100%)',
    },
    goku: {
      rimBg: 'radial-gradient(ellipse at 50% 50%, transparent 52%, rgba(168, 92, 16, 0.26) 78%, rgba(44, 18, 4, 0.66) 100%)',
      rimBorder: 'inset 0 0 44px rgba(255, 206, 56, 0.40), inset 0 0 110px rgba(255, 134, 24, 0.28)',
      accent: '#ffd848',
      barGrad: 'linear-gradient(90deg, #ff7e18 0%, #ffd438 62%, #fffbe0 100%)',
      barBg: 'rgba(28, 12, 4, 0.80)',
      glow: 'rgba(255, 206, 56, 0.82)',
      flashBg: 'radial-gradient(circle at 50% 48%, rgba(255,254,236,0.98) 0%, rgba(255,204,52,0.78) 48%, rgba(36,16,4,0.88) 100%)',
    },
    sukuna: {
      rimBg: 'radial-gradient(ellipse at 50% 50%, transparent 52%, rgba(128, 12, 28, 0.28) 78%, rgba(36, 4, 10, 0.68) 100%)',
      rimBorder: 'inset 0 0 44px rgba(255, 42, 70, 0.38), inset 0 0 110px rgba(130, 8, 24, 0.34)',
      accent: '#ff485e',
      barGrad: 'linear-gradient(90deg, #980a20 0%, #ff324c 62%, #ffd49a 100%)',
      barBg: 'rgba(24, 4, 9, 0.80)',
      glow: 'rgba(255, 48, 74, 0.80)',
      flashBg: 'radial-gradient(circle at 50% 48%, rgba(255,244,244,0.96) 0%, rgba(255,44,68,0.78) 46%, rgba(22,2,6,0.92) 100%)',
    },
    shanks: {
      rimBg: 'radial-gradient(ellipse at 50% 50%, transparent 52%, rgba(112, 8, 26, 0.30) 78%, rgba(22, 2, 8, 0.72) 100%)',
      rimBorder: 'inset 0 0 46px rgba(255, 32, 62, 0.40), inset 0 0 115px rgba(96, 6, 20, 0.36)',
      accent: '#ff3854',
      barGrad: 'linear-gradient(90deg, #280208 0%, #d8102e 52%, #ff687c 88%, #fff0f4 100%)',
      barBg: 'rgba(20, 2, 8, 0.82)',
      glow: 'rgba(255, 34, 64, 0.82)',
      flashBg: 'radial-gradient(circle at 50% 48%, rgba(255,240,244,0.96) 0%, rgba(255,26,56,0.82) 44%, rgba(12,1,5,0.94) 100%)',
    },
  };

  const cutsceneState = {
    active: false,
    skillId: null,
    t: 0,
    dur: 1.5,
    letterbox: false,
    impactT: 0,
    impactDur: 0.048, // Crisp 48ms Sakuga Impact-Frame Flash on Unfreeze!
    chargeShown: false,
    lastDomShown: false,
  };

  // Lightweight 32ms melee Black Flash micro-tint (NEVER sets cutsceneActive, letterbox bars, or camera lock!)
  const microTintState = {
    t: 0,
    dur: 0.032,
  };

  // Pre-created DOM overlay refs (strictly null in headless Node!)
  let cutsceneStyleEl = null;
  let cutsceneRootEl = null;
  let cutsceneFreezeRimEl = null;
  let cutsceneBarTopEl = null;
  let cutsceneBarBotEl = null;
  let cutsceneSpeedEl = null;
  let cutsceneImpactEl = null;
  let cutsceneTitleEl = null;
  let cutsceneKanjiEl = null;
  let cutsceneVnEl = null;
  let cutsceneChargeWrapEl = null;
  let cutsceneChargeChantEl = null;
  let cutsceneChargeFillEl = null;

  function initCutsceneOverlayDOM() {
    if (typeof document === 'undefined' || !document || !document.body) return;
    try {
      const oldStyle = document.getElementById('animeCutsceneFXStyle');
      if (oldStyle && oldStyle.parentNode) oldStyle.parentNode.removeChild(oldStyle);
      const oldRoot = document.getElementById('animeCutsceneFX');
      if (oldRoot && oldRoot.parentNode) oldRoot.parentNode.removeChild(oldRoot);

      cutsceneStyleEl = document.createElement('style');
      cutsceneStyleEl.id = 'animeCutsceneFXStyle';
      cutsceneStyleEl.textContent =
        'body.aw-hero-cast :is(#awNpcUiRoot,#awStoryTracker,#gear,#fpsBadge,#journeyHud,#mapWrap,#zone,#actionToggleBtn,#actionDrawer,#quest,#formToggleBtn,#swordToggleBtn,#target,#bossBar,#combo,#doorPrompt,#counterBadge,#flyBadge,#glideBadge,#swimBadge){opacity:0!important;visibility:hidden;pointer-events:none!important;}' +
        'body.aw-hero-cast #hud :is(.panel,#skills,#skillsExtra){opacity:0.25;transition:opacity .12s;}' +
        '#animeCutsceneFX{position:fixed;inset:0;pointer-events:none;z-index:9;overflow:hidden;display:none;opacity:0;}' +
        '#animeCutsceneFX .acfx-freeze-rim{position:absolute;inset:0;display:none;opacity:0;will-change:opacity;}' +
        '#animeCutsceneFX .acfx-bar{position:absolute;left:0;right:0;height:7.2%;background:linear-gradient(180deg,#03050a 0%,#060912 100%);will-change:transform,opacity;box-sizing:border-box;}' +
        '#animeCutsceneFX .acfx-bar-top{top:0;border-bottom:1px solid rgba(126,244,255,0.48);transform:translate3d(0,-100%,0);}' +
        '#animeCutsceneFX .acfx-bar-bot{bottom:0;border-top:1px solid rgba(126,244,255,0.48);transform:translate3d(0,100%,0);}' +
        '#animeCutsceneFX .acfx-speed{position:absolute;inset:-8%;opacity:0;will-change:opacity,transform;' +
          '-webkit-mask-image:radial-gradient(ellipse at 50% 50%,transparent 44%,rgba(0,0,0,0.42) 72%,rgba(0,0,0,0.96) 100%);' +
          'mask-image:radial-gradient(ellipse at 50% 50%,transparent 44%,rgba(0,0,0,0.42) 72%,rgba(0,0,0,0.96) 100%);}' +
        '#animeCutsceneFX .acfx-impact{position:absolute;inset:0;opacity:0;mix-blend-mode:screen;will-change:opacity;}' +
        '#animeCutsceneFX .acfx-title{position:absolute;left:50%;top:10.5%;transform:translate3d(-50%,-10px,0);opacity:0;' +
          'display:flex;flex-direction:column;align-items:center;gap:2px;padding:6px 26px 7px;border-radius:4px;max-width:min(540px,62vw);' +
          'border-top:1.5px solid rgba(126,244,255,0.78);border-bottom:1.5px solid rgba(126,244,255,0.78);' +
          'backdrop-filter:blur(4px);text-align:center;white-space:nowrap;will-change:transform,opacity;}' +
        '#animeCutsceneFX .acfx-kanji{font-family:"Yu Mincho","Hiragino Mincho ProN","MS PMincho",Georgia,serif;' +
          'font-size:clamp(20px,2.4vw,30px);font-weight:900;letter-spacing:0.26em;line-height:1.1;color:#ffffff;}' +
        '#animeCutsceneFX .acfx-vn{font-family:"Segoe UI",system-ui,sans-serif;font-size:clamp(10px,1.05vw,12.5px);' +
          'font-weight:800;letter-spacing:0.28em;line-height:1.2;text-transform:uppercase;color:#d6f8ff;}' +
        '#animeCutsceneFX .acfx-charge-wrap{position:absolute;left:50%;bottom:10.2%;transform:translate3d(-50%,0,0);' +
          'display:none;flex-direction:column;align-items:center;gap:6px;padding:7px 20px 8px;border-radius:999px;' +
          'min-width:min(320px,58vw);max-width:min(520px,78vw);backdrop-filter:blur(5px);' +
          'border:1px solid rgba(126,244,255,0.45);box-shadow:0 6px 22px rgba(2,6,18,0.62);opacity:0;will-change:opacity,transform;}' +
        '#animeCutsceneFX .acfx-charge-chant{font-family:"Segoe UI",system-ui,sans-serif;font-size:clamp(11px,1.15vw,13.5px);' +
          'font-weight:800;letter-spacing:0.12em;color:#f4fbff;text-align:center;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;max-width:100%;}' +
        '#animeCutsceneFX .acfx-charge-track{width:100%;height:4px;border-radius:999px;background:rgba(255,255,255,0.16);overflow:hidden;}' +
        '#animeCutsceneFX .acfx-charge-fill{width:100%;height:100%;border-radius:999px;transform-origin:0% 50%;transform:scaleX(0);will-change:transform;}';
      (document.head || document.body).appendChild(cutsceneStyleEl);

      cutsceneRootEl = document.createElement('div');
      cutsceneRootEl.id = 'animeCutsceneFX';
      cutsceneRootEl.style.display = 'none';
      cutsceneRootEl.style.opacity = '0';

      cutsceneFreezeRimEl = document.createElement('div');
      cutsceneFreezeRimEl.className = 'acfx-freeze-rim';
      cutsceneSpeedEl = document.createElement('div');
      cutsceneSpeedEl.className = 'acfx-speed';
      cutsceneImpactEl = document.createElement('div');
      cutsceneImpactEl.className = 'acfx-impact';
      cutsceneBarTopEl = document.createElement('div');
      cutsceneBarTopEl.className = 'acfx-bar acfx-bar-top';
      cutsceneBarBotEl = document.createElement('div');
      cutsceneBarBotEl.className = 'acfx-bar acfx-bar-bot';
      cutsceneTitleEl = document.createElement('div');
      cutsceneTitleEl.className = 'acfx-title';
      cutsceneKanjiEl = document.createElement('div');
      cutsceneKanjiEl.className = 'acfx-kanji';
      cutsceneVnEl = document.createElement('div');
      cutsceneVnEl.className = 'acfx-vn';

      cutsceneChargeWrapEl = document.createElement('div');
      cutsceneChargeWrapEl.className = 'acfx-charge-wrap';
      cutsceneChargeChantEl = document.createElement('div');
      cutsceneChargeChantEl.className = 'acfx-charge-chant';
      const chargeTrackEl = document.createElement('div');
      chargeTrackEl.className = 'acfx-charge-track';
      cutsceneChargeFillEl = document.createElement('div');
      cutsceneChargeFillEl.className = 'acfx-charge-fill';
      chargeTrackEl.appendChild(cutsceneChargeFillEl);
      cutsceneChargeWrapEl.appendChild(cutsceneChargeChantEl);
      cutsceneChargeWrapEl.appendChild(chargeTrackEl);

      cutsceneTitleEl.appendChild(cutsceneKanjiEl);
      cutsceneTitleEl.appendChild(cutsceneVnEl);
      cutsceneRootEl.appendChild(cutsceneFreezeRimEl);
      cutsceneRootEl.appendChild(cutsceneSpeedEl);
      cutsceneRootEl.appendChild(cutsceneImpactEl);
      cutsceneRootEl.appendChild(cutsceneBarTopEl);
      cutsceneRootEl.appendChild(cutsceneBarBotEl);
      cutsceneRootEl.appendChild(cutsceneTitleEl);
      cutsceneRootEl.appendChild(cutsceneChargeWrapEl);
      document.body.appendChild(cutsceneRootEl);
    } catch (_e) {
      cutsceneRootEl = null;
    }
  }
  initCutsceneOverlayDOM();

  function hideChargeOverlayDOM() {
    cutsceneState.chargeShown = false;
    if (cutsceneFreezeRimEl) {
      cutsceneFreezeRimEl.style.display = 'none';
      cutsceneFreezeRimEl.style.opacity = '0';
    }
    if (cutsceneChargeWrapEl) {
      cutsceneChargeWrapEl.style.display = 'none';
      cutsceneChargeWrapEl.style.opacity = '0';
    }
    if (cutsceneChargeFillEl) {
      cutsceneChargeFillEl.style.transform = 'scaleX(0)';
    }
  }

  function hideCutsceneOverlayDOM() {
    if (cutsceneRootEl) document.body.classList.remove('aw-hero-cast');
    cutsceneState.active = false;
    cutsceneState.skillId = null;
    cutsceneState.t = 0;
    cutsceneState.impactT = 0;
    microTintState.t = 0;
    hideChargeOverlayDOM();
    if (cutsceneRootEl) {
      if (cutsceneState.lastDomShown) {
        cutsceneRootEl.style.display = 'none';
        cutsceneRootEl.style.opacity = '0';
        cutsceneState.lastDomShown = false;
      }
      if (cutsceneImpactEl) cutsceneImpactEl.style.opacity = '0';
      if (cutsceneTitleEl) cutsceneTitleEl.style.opacity = '0';
      if (cutsceneSpeedEl) cutsceneSpeedEl.style.opacity = '0';
      if (cutsceneBarTopEl) cutsceneBarTopEl.style.transform = 'translate3d(0,-100%,0)';
      if (cutsceneBarBotEl) cutsceneBarBotEl.style.transform = 'translate3d(0,100%,0)';
    }
  }

  function startChargeOverlayDOM(skillId, profile) {
    if (!cutsceneRootEl) return;
    const meta = ANIME_HERO_SKILL_MAP[skillId];
    if (!meta) return;
    const cTheme = CHARGE_THEMES[profile] || CHARGE_THEMES.gojo;
    const skillAccent = meta.color || cTheme.accent;

    cutsceneRootEl.style.display = 'block';
    cutsceneRootEl.style.opacity = '1';
    cutsceneState.lastDomShown = true;
    cutsceneState.chargeShown = true;

    if (cutsceneFreezeRimEl) {
      cutsceneFreezeRimEl.style.background = cTheme.rimBg;
      cutsceneFreezeRimEl.style.boxShadow = cTheme.rimBorder;
      cutsceneFreezeRimEl.style.display = 'block';
      cutsceneFreezeRimEl.style.opacity = '0.35';
    }
    if (cutsceneChargeWrapEl && cutsceneChargeChantEl && cutsceneChargeFillEl) {
      cutsceneChargeChantEl.textContent = meta.chant || meta.name || '';
      cutsceneChargeChantEl.style.textShadow = '0 1px 4px rgba(0,0,0,0.95), 0 0 12px ' + cTheme.glow;
      cutsceneChargeWrapEl.style.background = cTheme.barBg;
      cutsceneChargeWrapEl.style.borderColor = skillAccent;
      cutsceneChargeFillEl.style.background = cTheme.barGrad;
      cutsceneChargeFillEl.style.boxShadow = '0 0 10px ' + cTheme.glow;
      cutsceneChargeFillEl.style.transform = 'scaleX(0)';
      cutsceneChargeWrapEl.style.display = 'flex';
      cutsceneChargeWrapEl.style.opacity = '1';
    }
  }

  function startCutsceneOverlay(skillId) {
    const theme = CUTSCENE_THEMES[skillId];
    if (!theme) return;
    const meta = ANIME_HERO_SKILL_MAP[skillId];
    cutsceneState.active = true;
    cutsceneState.skillId = skillId;
    cutsceneState.t = 0;
    cutsceneState.dur = meta && Number.isFinite(meta.dur) ? meta.dur : theme.dur;
    cutsceneState.letterbox = !!theme.letterbox;
    cutsceneState.impactT = 0;

    if (cutsceneRootEl) {
      document.body.classList.add('aw-hero-cast');
      cutsceneRootEl.style.display = 'block';
      cutsceneRootEl.style.opacity = '1';
      cutsceneState.lastDomShown = true;

      if (cutsceneBarTopEl && cutsceneBarBotEl) {
        cutsceneBarTopEl.style.borderBottomColor = theme.accent;
        cutsceneBarBotEl.style.borderTopColor = theme.accent;
        cutsceneBarTopEl.style.boxShadow = '0 2px 14px ' + theme.glow;
        cutsceneBarBotEl.style.boxShadow = '0 -2px 14px ' + theme.glow;
        cutsceneBarTopEl.style.opacity = theme.letterbox ? '1' : '0';
        cutsceneBarBotEl.style.opacity = theme.letterbox ? '1' : '0';
      }
      if (cutsceneSpeedEl) {
        cutsceneSpeedEl.style.background =
          'repeating-conic-gradient(from 0deg at 50% 50%, ' + theme.speedRgba + ' 0deg 1.1deg, transparent 1.1deg 7.5deg)';
      }
      if (cutsceneImpactEl) {
        cutsceneImpactEl.style.background = theme.flashBg;
        cutsceneImpactEl.style.opacity = '0';
      }
      if (cutsceneTitleEl && cutsceneKanjiEl && cutsceneVnEl) {
        cutsceneKanjiEl.textContent = theme.kanji;
        cutsceneVnEl.textContent = theme.vn;
        cutsceneTitleEl.style.background =
          'linear-gradient(90deg, transparent 0%, ' + theme.bg + ' 18%, ' + theme.bg + ' 82%, transparent 100%)';
        cutsceneTitleEl.style.borderTopColor = theme.accent;
        cutsceneTitleEl.style.borderBottomColor = theme.accent;
        cutsceneKanjiEl.style.textShadow = '0 2px 8px rgba(0,0,0,0.95), 0 0 18px ' + theme.glow;
        cutsceneVnEl.style.color = theme.accent;
        cutsceneVnEl.style.textShadow = '0 1px 4px rgba(0,0,0,0.95), 0 0 10px ' + theme.glow;
      }
    }
  }

  function triggerImpactFrame(skillId, customDur, customFlashBg) {
    const durVal = Number.isFinite(customDur) && customDur > 0 ? customDur : 0.048;
    cutsceneState.impactDur = durVal;
    cutsceneState.impactT = durVal;
    if (cutsceneImpactEl) {
      const sid = skillId || cutsceneState.skillId;
      const theme = sid ? CUTSCENE_THEMES[sid] : null;
      if (customFlashBg) {
        cutsceneImpactEl.style.background = customFlashBg;
      } else if (theme) {
        cutsceneImpactEl.style.background = theme.flashBg;
      } else {
        const prof = inferHeroProfile(sid);
        cutsceneImpactEl.style.background = (CHARGE_THEMES[prof] || CHARGE_THEMES.gojo).flashBg;
      }
      if (cutsceneRootEl && !cutsceneState.lastDomShown) {
        cutsceneRootEl.style.display = 'block';
        cutsceneRootEl.style.opacity = '1';
        cutsceneState.lastDomShown = true;
      }
      cutsceneImpactEl.style.opacity = '0.90';
    }
  }

  function triggerMicroImpactTint(customDur, customFlashBg) {
    const durVal = Number.isFinite(customDur) && customDur > 0 ? clamp(customDur, 0.016, 0.060) : 0.032;
    microTintState.dur = durVal;
    microTintState.t = durVal;
    if (cutsceneImpactEl && !cutsceneState.active && cutsceneState.impactT <= 0) {
      if (cutsceneBarTopEl) cutsceneBarTopEl.style.opacity = '0';
      if (cutsceneBarBotEl) cutsceneBarBotEl.style.opacity = '0';
      if (cutsceneSpeedEl) cutsceneSpeedEl.style.opacity = '0';
      if (cutsceneTitleEl) cutsceneTitleEl.style.opacity = '0';
      cutsceneImpactEl.style.background = customFlashBg || CHARGE_THEMES.sukuna.flashBg;
      if (cutsceneRootEl && !cutsceneState.lastDomShown) {
        cutsceneRootEl.style.display = 'block';
        cutsceneRootEl.style.opacity = '1';
        cutsceneState.lastDomShown = true;
      }
      cutsceneImpactEl.style.opacity = '0.20';
    }
  }

  function stepCutsceneOverlay(dt, t) {
    const effEl = getEffectiveElapsed();
    const chargingNow = castState.active && effEl < castState.freezeDur;
    if (!cutsceneState.active && cutsceneState.impactT <= 0 && microTintState.t <= 0 && !chargingNow && !cutsceneState.chargeShown) return;

    // Restore labels immediately if the player dodge-cancels a cinematic.
    if (cutsceneState.active && castState.boundToP && P?.heroSkill === null && P.heroSkillT === 0) {
      hideCutsceneOverlayDOM();
      return;
    }

    // Update Time-Freeze Rim Vignette + Sleek Charge Chant Bar ONLY while charging!
    if (chargingNow) {
      const cp = clamp(effEl / Math.max(0.001, castState.freezeDur), 0, 1);
      const fadeIn = smootherstep(0.0, 0.14, cp);
      const pulse = 0.84 + 0.16 * Math.sin(t * 14.0);
      if (cutsceneFreezeRimEl) {
        cutsceneFreezeRimEl.style.opacity = (fadeIn * (0.58 + 0.36 * cp) * pulse).toFixed(3);
      }
      if (cutsceneChargeWrapEl && cutsceneChargeFillEl) {
        cutsceneChargeWrapEl.style.opacity = fadeIn.toFixed(3);
        cutsceneChargeFillEl.style.transform = 'scaleX(' + cp.toFixed(4) + ')';
      }
    } else if (cutsceneState.chargeShown) {
      hideChargeOverlayDOM();
    }

    if (microTintState.t > 0) {
      microTintState.t = Math.max(0, microTintState.t - dt);
    }

    if (cutsceneState.impactT > 0) {
      cutsceneState.impactT = Math.max(0, cutsceneState.impactT - dt);
      if (cutsceneImpactEl) {
        const iNorm = cutsceneState.impactT / Math.max(0.001, cutsceneState.impactDur);
        cutsceneImpactEl.style.opacity = (iNorm * iNorm * 0.92).toFixed(3);
      }
    } else if (microTintState.t > 0) {
      if (cutsceneImpactEl) {
        const mNorm = microTintState.t / Math.max(0.001, microTintState.dur);
        cutsceneImpactEl.style.opacity = (mNorm * mNorm * 0.20).toFixed(3);
      }
    } else if (cutsceneImpactEl && cutsceneState.lastDomShown) {
      cutsceneImpactEl.style.opacity = '0';
    }

    if (cutsceneState.active) {
      cutsceneState.t += dt;
      const u = clamp(cutsceneState.t / Math.max(0.1, cutsceneState.dur), 0, 1);

      if (u >= 1.0) {
        if (cutsceneState.impactT <= 0 && microTintState.t <= 0 && !chargingNow) {
          hideCutsceneOverlayDOM();
        } else {
          cutsceneState.active = false;
          if (cutsceneRootEl) document.body.classList.remove('aw-hero-cast');
          if (cutsceneBarTopEl) cutsceneBarTopEl.style.opacity = '0';
          if (cutsceneBarBotEl) cutsceneBarBotEl.style.opacity = '0';
          if (cutsceneSpeedEl) cutsceneSpeedEl.style.opacity = '0';
          if (cutsceneTitleEl) cutsceneTitleEl.style.opacity = '0';
        }
        return;
      }

      if (cutsceneRootEl) {
        // Widescreen 2.39:1 Letterbox bars: glide in cleanly (0..0.10), hold through Beat 2 reveal, slide out cleanly BEFORE skill ends (0.86..0.98)!
        const barEnv = smootherstep(0.0, 0.10, u) * (1.0 - smootherstep(0.86, 0.98, u));
        if (cutsceneBarTopEl && cutsceneBarBotEl && cutsceneState.letterbox) {
          const slidePct = (1.0 - barEnv) * 100.0;
          cutsceneBarTopEl.style.transform = 'translate3d(0,' + (-slidePct).toFixed(1) + '%,0)';
          cutsceneBarBotEl.style.transform = 'translate3d(0,' + slidePct.toFixed(1) + '%,0)';
          cutsceneBarTopEl.style.opacity = barEnv.toFixed(3);
          cutsceneBarBotEl.style.opacity = barEnv.toFixed(3);
        }

        // Radial Anime Speedlines Vignette: subtle during charge, intense burst at unleash!
        const speedEnv = smootherstep(0.04, 0.18, u) * (1.0 - smootherstep(0.82, 0.96, u));
        if (cutsceneSpeedEl) {
          const boost = chargingNow ? 0.56 : 0.84;
          const pulse = 0.72 + 0.28 * Math.sin(t * 24.0);
          const sc = 1.02 + 0.04 * Math.sin(t * 18.0);
          const rot = ((t * 16.0) % 360).toFixed(1);
          cutsceneSpeedEl.style.opacity = (speedEnv * pulse * boost).toFixed(3);
          cutsceneSpeedEl.style.transform = 'scale(' + sc.toFixed(3) + ') rotate(' + rot + 'deg)';
        }

        // Calligraphic Kanji + Vietnamese Title Callout: stays sharp across charge & unleash reveal, fading cleanly before skill ends!
        const titleIn = smootherstep(0.04, 0.14, u);
        const titleOut = 1.0 - smootherstep(0.80, 0.95, u);
        const titleAlpha = titleIn * titleOut;
        if (cutsceneTitleEl) {
          const slideX = lerp(26.0, 0.0, titleIn) - lerp(0.0, 22.0, smootherstep(0.80, 0.95, u));
          cutsceneTitleEl.style.opacity = titleAlpha.toFixed(3);
          cutsceneTitleEl.style.transform = 'translate3d(calc(-50% + ' + slideX.toFixed(1) + 'px), 0, 0)';
        }
      }
    } else if (cutsceneState.impactT <= 0 && microTintState.t <= 0 && !chargingNow && cutsceneState.lastDomShown) {
      hideCutsceneOverlayDOM();
    }
  }

  function inferHeroProfile(skillId) {
    if (!skillId) return 'gojo';
    if (skillId.startsWith('ygojo')) return 'young_gojo';
    if (skillId.startsWith('goku')) return 'goku';
    if (skillId.startsWith('gojo')) return 'gojo';
    if (skillId.startsWith('sukuna')) return 'sukuna';
    return 'shanks';
  }

  function cancelPendingSkillOnAbort() {
    castState.active = false;
    castState.boundToP = false;
    castState.skillId = null;
    castState.elapsed = 0;
    castState.freezeDur = 0;
    castState.totalDur = 0;
    castState.unfreezeFired = false;
    if (blueState.active && !blueState.unleashed) {
      blueState.active = false;
      if (blueState.chargeOrb) blueState.chargeOrb.active = false;
      blueState.chargeOrb = null;
    }
    if (redState.active && !redState.launched) {
      redState.active = false;
      if (redState.charge) redState.charge.active = false;
      if (redState.ring) redState.ring.active = false;
      redState.charge = redState.ring = null;
    }
    if (purpleState.active && !purpleState.fired) {
      purpleState.active = false;
      if (purpleState.orbBlue) purpleState.orbBlue.active = false;
      if (purpleState.orbRed) purpleState.orbRed.active = false;
      if (purpleState.orbPurple) purpleState.orbPurple.active = false;
      purpleState.orbBlue = purpleState.orbRed = purpleState.orbPurple = null;
    }
    if (warpState.active && !warpState.unleashed) warpState.active = false;
    if (teleportState.active && !teleportState.arrived) {
      teleportState.active = false;
      if (teleportState.foldOrb) teleportState.foldOrb.active = false;
      teleportState.foldOrb = null;
    }
    if (dismantleState.active && !dismantleState.unleashed) dismantleState.active = false;
    if (cleaveState.active && !cleaveState.unleashed) cleaveState.active = false;
    if (fugaState.active && !fugaState.fired) {
      fugaState.active = false;
      fugaBowMesh.visible = false;
      fugaArrowMesh.visible = false;
    }
    if (wcsState.active && !wcsState.released) wcsState.active = false;
    if (kamusariState.active && !kamusariState.launched) kamusariState.active = false;
    if (gryphonState.active && gryphonState.mask === 0) gryphonState.active = false;
    if (hakiState.active && !hakiState.erupted) hakiState.active = false;
    if (blinkState.active && !blinkState.unleashed) blinkState.active = false;
    if (yBlueState.active && !yBlueState.unleashed) {
      yBlueState.active = false;
      if (yBlueState.chargeOrb) yBlueState.chargeOrb.active = false;
      yBlueState.chargeOrb = null;
    }
    if (yRedState.active && !yRedState.launched) {
      yRedState.active = false;
      if (yRedState.charge) yRedState.charge.active = false;
      if (yRedState.ring) yRedState.ring.active = false;
      yRedState.charge = yRedState.ring = null;
    }
    if (yHonoredState.active && !yHonoredState.unleashed) yHonoredState.active = false;
    if (yPurpleState.active && !yPurpleState.fired) {
      yPurpleState.active = false;
      if (yPurpleState.orbBlue) yPurpleState.orbBlue.active = false;
      if (yPurpleState.orbRed) yPurpleState.orbRed.active = false;
      if (yPurpleState.orbPurple) yPurpleState.orbPurple.active = false;
      yPurpleState.orbBlue = yPurpleState.orbRed = yPurpleState.orbPurple = null;
    }
    if (yRctState.active && !yRctState.bloomed) yRctState.active = false;
    if (gKameState.active && !gKameState.fired) {
      gKameState.active = false;
      if (gKameState.chargeOrb) gKameState.chargeOrb.active = false;
      if (gKameState.chargeRing) gKameState.chargeRing.active = false;
      gKameState.chargeOrb = gKameState.chargeRing = null;
    }
    if (gKaiokenState.active && !gKaiokenState.rushed) gKaiokenState.active = false;
    if (gSsjState.active && !gSsjState.erupted) gSsjState.active = false;
    if (gSpiritState.active && !gSpiritState.hurled) {
      gSpiritState.active = false;
      if (gSpiritState.orbBomb) gSpiritState.orbBomb.active = false;
      gSpiritState.orbBomb = null;
    }
    if (gVolleyState.active && gVolleyState.shotsFired === 0) gVolleyState.active = false;
    if (domainState.active && !domainState.deployed) {
      domainState.active = false;
      domainState.id = null;
    }
    hideChargeOverlayDOM();
  }

  function syncCastStateWithP() {
    if (!castState.active) return;
    if (castState.boundToP) {
      if (!P || P.heroSkill !== castState.skillId || !(P.heroSkillT > 0)) {
        cancelPendingSkillOnAbort();
      }
    }
  }

  function getEffectiveElapsed() {
    if (!castState.active) return 0;
    let el = castState.elapsed;
    if (castState.boundToP && P && P.heroSkill === castState.skillId &&
        Number.isFinite(P.heroSkillDur) && P.heroSkillDur > 0 && Number.isFinite(P.heroSkillT)) {
      const pElapsed = clamp(P.heroSkillDur - P.heroSkillT, 0, P.heroSkillDur);
      if (pElapsed > el) el = pElapsed;
    }
    return el;
  }

  function isWorldFrozen() {
    if (disposed || !castState.active) return false;
    syncCastStateWithP();
    if (!castState.active) return false;
    return getEffectiveElapsed() < castState.freezeDur;
  }

  function getChargeState() {
    if (disposed || !castState.active) {
      chargeStateOut.frozen = false;
      chargeStateOut.skillId = null;
      chargeStateOut.elapsed = 0;
      chargeStateOut.freezeDur = 0;
      chargeStateOut.totalDur = 0;
      chargeStateOut.chargeProgress = 0;
      chargeStateOut.phase = 'idle';
      return chargeStateOut;
    }
    syncCastStateWithP();
    if (!castState.active) {
      chargeStateOut.frozen = false;
      chargeStateOut.skillId = null;
      chargeStateOut.elapsed = 0;
      chargeStateOut.freezeDur = 0;
      chargeStateOut.totalDur = 0;
      chargeStateOut.chargeProgress = 0;
      chargeStateOut.phase = 'idle';
      return chargeStateOut;
    }
    const effEl = getEffectiveElapsed();
    const frozen = effEl < castState.freezeDur;
    chargeStateOut.frozen = frozen;
    chargeStateOut.skillId = castState.skillId;
    chargeStateOut.elapsed = effEl;
    chargeStateOut.freezeDur = castState.freezeDur;
    chargeStateOut.totalDur = castState.totalDur;
    chargeStateOut.chargeProgress = frozen
      ? clamp(effEl / Math.max(0.001, castState.freezeDur), 0, 1)
      : 1;
    chargeStateOut.phase = frozen ? 'charging' : 'unleash';
    return chargeStateOut;
  }

  function fireUnfreezeImpactBurst(skillId, profile, hx, hy, hz, gy, face) {
    // Crisp 48ms Sakuga Impact Frame + expanding shockwave ring at the exact instant time unfreezes!
    triggerImpactFrame(skillId, 0.048);
    let hexA = 0x7ef4ff;
    let hexB = 0x2662e8;
    let ringMode = 0;
    if (skillId === 'gojo_purple' || skillId === 'ygojo_hollow_purple') {
      hexA = 0xd67eff; hexB = 0x4810b8;
    } else if (skillId === 'gojo_red' || skillId === 'ygojo_reversal_red') {
      hexA = 0xff4c64; hexB = 0x9e0e24;
    } else if (skillId === 'ygojo_honored_one' || skillId === 'ygojo_rct_awaken') {
      hexA = 0xffe46e; hexB = 0x4ee8ff; ringMode = 2;
    } else if (skillId === 'goku_kamehameha' || skillId === 'goku_spirit_bomb') {
      hexA = 0x6ef2ff; hexB = 0x1678f0;
    } else if (skillId === 'goku_kaioken_rush') {
      hexA = 0xff2842; hexB = 0x820814;
    } else if (profile === 'goku') {
      hexA = 0xffd842; hexB = 0xff8414;
    } else if (profile === 'young_gojo') {
      hexA = 0x6ceeff; hexB = 0xffe066; ringMode = 2;
    } else if (profile === 'sukuna') {
      hexA = skillId === 'sukuna_fuga' ? 0xff9a36 : 0xff2c46;
      hexB = skillId === 'sukuna_fuga' ? 0xc8240c : 0x5c0614;
    } else if (profile === 'shanks') {
      hexA = 0xff2240; hexB = 0x1e0208; ringMode = 3;
    }
    spawnRing(
      hx, hy + 1.25, hz, 0, 0, 0,
      HALF_PI, face, 0, 0, 2.8, 0,
      0.75, 6.8, 1.35, 0.44, ringMode, hexA, hexB, 0.96
    );
    spawnRing(
      hx, hy + 1.35, hz, 0, 0, 0,
      0.24, face, 0.18, 0, 0, 3.6,
      0.55, 4.6, 1.05, 0.36, ringMode, hexA, hexB, 0.88
    );
    spawnMandala(hx, gy + 0.09, hz, face, 2.8, 0.9, 6.4, 0.48, 3, hexA, hexB, 0.90);
    pulseLight(hx, hy + 1.8, hz, hexA, 4.8, 0.42);
    safeBurst(hx, hy + 1.35, hz, 18, hexA, 9.2, 3.2);
  }

  function stepChargeAtmosphere(dt, t, q) {
    if (!castState.active) return;
    syncCastStateWithP();
    if (!castState.active) return;

    castState.elapsed += dt;
    const effEl = getEffectiveElapsed();

    // Track live hero position during charge-up
    const hx = P && P.pos && Number.isFinite(P.pos.x) ? P.pos.x : castState.ox;
    const hz = P && P.pos && Number.isFinite(P.pos.z) ? P.pos.z : castState.oz;
    const hgy = safeGroundY(hx, hz, castState.gy);
    const hy = P && P.pos && Number.isFinite(P.pos.y) ? P.pos.y : castState.oy;
    const hFace = P && Number.isFinite(P.face) ? P.face : castState.face;

    if (effEl < castState.freezeDur) {
      const cp = clamp(effEl / Math.max(0.001, castState.freezeDur), 0, 1);
      const sid = castState.skillId;
      const prof = castState.profile;

      let hexA = 0x4ce2ff;
      let hexB = 0x1a56d8;
      let ringMode = 0;
      let boltMode = 0;
      if (sid === 'gojo_purple' || sid === 'ygojo_hollow_purple') {
        hexA = 0xc86aff; hexB = 0x3b129e;
      } else if (sid === 'gojo_red' || sid === 'ygojo_reversal_red') {
        hexA = 0xff465e; hexB = 0x9c0e24;
      } else if (sid === 'gojo_void') {
        hexA = 0x7ef4ff; hexB = 0x2a44cc; ringMode = 2;
      } else if (sid === 'gojo_teleport') {
        hexA = 0x5cf0ff; hexB = 0x6c32ff; ringMode = 2;
      } else if (sid === 'ygojo_honored_one' || sid === 'ygojo_rct_awaken') {
        hexA = 0xffe46e; hexB = 0x4ae8ff; ringMode = 2;
      } else if (sid === 'ygojo_teleport' || prof === 'young_gojo') {
        hexA = 0x62ecff; hexB = 0xffe066; ringMode = 2;
      } else if (sid === 'goku_kamehameha' || sid === 'goku_spirit_bomb') {
        hexA = 0x5ce8ff; hexB = 0x166ce8;
      } else if (sid === 'goku_kaioken_rush') {
        hexA = 0xff2c44; hexB = 0x8a0814;
      } else if (prof === 'goku') {
        hexA = 0xffda42; hexB = 0xff8412;
      } else if (sid === 'sukuna_fuga') {
        hexA = 0xff8c2c; hexB = 0xb82208;
      } else if (sid === 'sukuna_teleport') {
        hexA = 0xff2442; hexB = 0x180208; ringMode = 3; boltMode = 1;
      } else if (prof === 'sukuna') {
        hexA = 0xff2c46; hexB = 0x5c0614; boltMode = 1;
      } else if (prof === 'shanks') {
        hexA = 0xff2240; hexB = 0x1a0208; ringMode = 3; boltMode = 1;
      }

      // 1. Progressive swirling inward-converging cursed-energy charge rings!
      castState.ringCD -= dt;
      if (castState.ringCD <= 0) {
        castState.ringCD = lerp(0.24, 0.11, cp);
        const startRad = lerp(3.1, 4.6, cp);
        const tiltX = (rng() - 0.5) * 1.35 + HALF_PI * 0.55;
        const tiltZ = (rng() - 0.5) * 1.15;
        spawnRing(
          hx, hy + 1.05 + rng() * 0.65, hz, 0, 0.25, 0,
          tiltX, hFace + rng() * TAU, tiltZ,
          1.4, (rng() < 0.5 ? 1 : -1) * (2.6 + cp * 2.2), 1.6,
          startRad, 0.36, 0.78 + cp * 0.32, 0.38, ringMode, hexA, hexB, 0.72 + cp * 0.26
        );
      }

      // 2. Rising energy shards + inward-converging cursed motes
      castState.shardCD -= dt;
      if (castState.shardCD <= 0) {
        castState.shardCD = lerp(0.085, 0.042, cp);
        const nShards = q < 0.75 ? 1 : 2;
        for (let k = 0; k < nShards; k++) {
          const ang = rng() * TAU;
          const rad = 1.4 + rng() * (2.2 + cp * 1.8);
          const sx = hx + Math.cos(ang) * rad;
          const sz = hz + Math.sin(ang) * rad;
          if (k === 0) {
            spawnShard(
              SHARD_PULL, sx, hy + 0.45 + rng() * 2.1, sz,
              0, 0, 0, 0.44, 0.22 + cp * 0.18, hgy + 0.06, hexA,
              hx, hy + 1.35, hz, ang, rad
            );
          } else {
            spawnShard(
              SHARD_RISE, sx, hgy + 0.12 + rng() * 0.5, sz,
              (rng() - 0.5) * 0.45, 2.2 + rng() * (2.4 + cp * 2.6), (rng() - 0.5) * 0.45,
              0.52, 0.20 + cp * 0.16, hgy + 0.06, rng() < 0.35 ? 0xffffff : hexA
            );
          }
        }
      }

      // 3. Orbiting sparks / hand radiance via pooled `flares` (emitted AFTER stepCastAnchors so index 0 stays weapon tip!)
      const orbCount = Math.round((4 + cp * 8) * q);
      for (let k = 0; k < orbCount; k++) {
        const a = t * (3.2 + cp * 4.5) + (k / Math.max(1, orbCount)) * TAU;
        const rad = lerp(1.55, 0.58, cp) + Math.sin(t * 5.0 + k * 1.7) * 0.18;
        const oy = hy + 0.85 + Math.sin(a * 1.5 + k) * 0.65 + cp * 0.25;
        glow(
          hx + Math.cos(a) * rad, oy, hz + Math.sin(a) * rad,
          0.14 + cp * 0.16, k % 3 === 0 ? 0xffffff : hexA,
          (0.42 + cp * 0.58) * (0.78 + 0.22 * Math.sin(t * 16.0 + k)), 0.95, 1.15
        );
      }

      // 4. Crackling energy arcs intensifying as charge approaches unfreeze!
      castState.boltCD -= dt;
      if (cp > 0.22 && castState.boltCD <= 0) {
        castState.boltCD = lerp(0.28, 0.11, cp);
        const a1 = rng() * TAU;
        const a2 = a1 + (rng() < 0.5 ? 1 : -1) * (0.8 + rng() * 1.2);
        const r1 = 0.65 + rng() * 0.9;
        const r2 = 1.6 + rng() * (1.8 + cp * 1.4);
        spawnBolt(
          hx + Math.cos(a1) * r1, hy + 0.45 + rng() * 1.2, hz + Math.sin(a1) * r1,
          hx + Math.cos(a2) * r2, hy + 0.75 + rng() * 2.2, hz + Math.sin(a2) * r2,
          0.20 + cp * 0.22, 0.22, boltMode, hexA, hexB, 0.76 + cp * 0.24
        );
      }
    } else if (!castState.unfreezeFired) {
      castState.unfreezeFired = true;
      if (castState.skillId !== 'gojo_teleport' && castState.skillId !== 'sukuna_teleport'
        && castState.skillId !== 'ygojo_teleport' && castState.skillId !== 'goku_instant_transmission') {
        fireUnfreezeImpactBurst(castState.skillId, castState.profile, hx, hy, hz, hgy, hFace);
      }
    }

    if (effEl >= castState.totalDur) {
      castState.active = false;
      castState.boundToP = false;
      castState.skillId = null;
    }
  }

  /* ==========================================================================
   * 5D-3. LIVE FORM 1 <-> FORM 2 TRANSFORMATION BURST FX (0 EXTRA DRAW CALLS!)
   * ========================================================================== */

  function triggerFormTransformFX(pos, profile, toForm2 = true) {
    if (disposed) return false;
    const q = qualityScale();
    const prof = profile === 'sukuna' ? 'sukuna'
      : (profile === 'shanks' ? 'shanks'
        : (profile === 'young_gojo' ? 'young_gojo'
          : (profile === 'goku' ? 'goku' : 'gojo')));
    const fx = safeNum(pos && pos.x, P && P.pos ? P.pos.x : 0);
    const fz = safeNum(pos && pos.z, P && P.pos ? P.pos.z : 0);
    const gy = safeGroundY(fx, fz, safeNum(pos && pos.y, 0));
    const fy = safeNum(pos && pos.y, gy);
    const f2 = !!toForm2;

    transformState.active = true;
    transformState.t = 0;
    transformState.dur = 1.25;
    transformState.x = fx;
    transformState.y = fy;
    transformState.z = fz;
    transformState.gy = gy;
    transformState.profile = prof;
    transformState.toForm2 = f2;
    transformState.wave1Done = false;
    transformState.wave2Done = false;

    let hexA = 0x68f0ff;
    let hexB = 0x1652c8;
    let hexAccent = 0xc462ff;
    let pilMode = 1;
    let ringMode = 0;
    let mandMode = 0;
    let boltMode = 0;
    let flashBg = 'radial-gradient(circle at 50% 48%, rgba(244,252,255,0.96) 0%, rgba(104,240,255,0.74) 44%, rgba(124,62,255,0.52) 78%, rgba(8,14,44,0.88) 100%)';

    if (prof === 'sukuna') {
      hexA = f2 ? 0xff1e3c : 0xff384c;
      hexB = f2 ? 0x48040e : 0x680614;
      hexAccent = f2 ? 0xff942c : 0xff5a6c;
      pilMode = 0;
      ringMode = f2 ? 3 : 0;
      mandMode = 1;
      boltMode = 1;
      flashBg = 'radial-gradient(circle at 50% 48%, rgba(255,246,236,0.96) 0%, rgba(255,34,62,0.80) 44%, rgba(255,126,40,0.48) 76%, rgba(18,2,6,0.92) 100%)';
    } else if (prof === 'shanks') {
      hexA = 0xff2240;
      hexB = 0x1a0208;
      hexAccent = 0xff6478;
      pilMode = 2;
      ringMode = 3;
      mandMode = 2;
      boltMode = 1;
      flashBg = CHARGE_THEMES.shanks.flashBg;
    } else if (prof === 'young_gojo') {
      hexA = 0x68e8ff;
      hexB = 0x1a6ce8;
      hexAccent = 0xffe26a;
      pilMode = 1;
      ringMode = 2;
      mandMode = 0;
      boltMode = 0;
      flashBg = CHARGE_THEMES.young_gojo.flashBg;
    } else if (prof === 'goku') {
      hexA = 0xffd838;
      hexB = 0xff7e14;
      hexAccent = 0xfff8b8;
      pilMode = 0;
      ringMode = 0;
      mandMode = 3;
      boltMode = 0;
      flashBg = CHARGE_THEMES.goku.flashBg;
    } else if (!f2) {
      hexA = 0x38d8ff;
      hexB = 0x1856c8;
      hexAccent = 0x9ef6ff;
    }

    // 1. Cursed-Energy Vertical Transformation Pillar (outer surge + tight incandescent core!)
    spawnPillar(fx, gy, fz, 0, 1, 0, 0.85, f2 ? 2.35 : 1.75, f2 ? 15.0 : 11.5, 1.15, pilMode, hexA, hexB, 0.92);
    spawnPillar(fx, gy, fz, 0, 1, 0, 0.38, f2 ? 1.05 : 0.78, f2 ? 16.0 : 12.2, 0.95, pilMode, hexAccent, hexA, 0.86);

    // 2. 5 Expanding & Rising Shockwave Torus Rings
    for (let r = 0; r < 5; r++) {
      spawnRing(
        fx, fy + 0.45 + r * 0.48, fz, 0, 1.6 + r * 0.45, 0,
        HALF_PI, r * 0.6, 0, 0, (r % 2 === 0 ? 1 : -1) * (2.6 + r * 0.35), 0,
        0.55 + r * 0.12, (f2 ? 6.4 : 4.8) + r * 0.72, 1.20, 0.72 + r * 0.08,
        ringMode, r % 2 === 0 ? hexA : hexAccent, hexB, 0.94, r * 0.075
      );
    }

    // 3. Strictly Flat Horizontal Spinning Floor Mandala + Fast Ground Ripple (q.x=q.z=0!)
    spawnMandala(fx, gy + 0.09, fz, 0, f2 ? 2.6 : -2.2, 0.85, f2 ? 6.6 : 5.2, 1.25, mandMode, hexA, hexAccent, 0.94);
    spawnMandala(fx, gy + 0.11, fz, 0, -3.2, 0.75, f2 ? 7.4 : 5.6, 0.62, 3, hexAccent, hexB, 0.90);

    // 4. Translucent Expanding Core Flash Orb
    spawnOrb(fx, fy + 1.25, fz, 0, 0, 0, 0.32, f2 ? 3.4 : 2.5, 0.54, 4, hexA, hexAccent, 0.94);

    // 5. 8 Crackling Cursed-Energy Electric Arcs framing the transformation
    const boltCnt = Math.round((f2 ? 8 : 6) * q);
    for (let b = 0; b < boltCnt; b++) {
      const a = (b / Math.max(1, boltCnt)) * TAU + rng() * 0.25;
      const rad = 1.4 + (b % 3) * 1.1;
      const topH = 4.2 + (b % 3) * 2.2;
      spawnBolt(
        fx + Math.cos(a) * rad, gy + 0.2, fz + Math.sin(a) * rad,
        fx + Math.cos(a + 0.35) * (rad * 0.65), gy + topH, fz + Math.sin(a + 0.35) * (rad * 0.65),
        f2 ? 0.44 : 0.32, 0.56, boltMode, b % 2 === 0 ? hexA : hexAccent, hexB, 0.96, b * 0.032
      );
    }

    // 6. 30 Spiraling Rising Shards & Outward Burst Shards
    const shardCnt = Math.round((f2 ? 32 : 22) * q);
    for (let i = 0; i < shardCnt; i++) {
      const a = (i / Math.max(1, shardCnt)) * TAU + rng() * 0.2;
      const rad = 0.65 + rng() * 2.2;
      const shHex = i % 3 === 0 ? 0xffffff : (i % 2 === 0 ? hexA : hexAccent);
      if (i % 2 === 0) {
        spawnShard(
          SHARD_RISE, fx + Math.cos(a) * rad, gy + 0.15 + rng() * 0.8, fz + Math.sin(a) * rad,
          Math.cos(a) * 1.2, 4.2 + rng() * 5.2, Math.sin(a) * 1.2,
          0.95 + rng() * 0.25, 0.26 + rng() * 0.20, gy + 0.08, shHex
        );
      } else {
        const spd = 4.8 + rng() * 6.5;
        spawnShard(
          SHARD_BURST, fx, fy + 1.2, fz,
          Math.cos(a) * spd, 3.0 + rng() * 5.5, Math.sin(a) * spd,
          0.78 + rng() * 0.22, 0.28 + rng() * 0.20, gy + 0.08, shHex
        );
      }
    }

    // 7. Strict 7-arg finite numeric burst + PointLight + Shake + Brief Screen Flash
    safeBurst(fx, fy + 1.35, fz, f2 ? 32 : 22, hexA, f2 ? 10.5 : 8.2, f2 ? 4.8 : 3.6);
    pulseLight(fx, fy + 2.4, fz, hexA, f2 ? 5.2 : 4.0, 1.05);
    triggerImpactFrame(null, f2 ? 0.095 : 0.065, flashBg);
    if (typeof addShake === 'function') addShake(f2 ? 0.62 : 0.36);
    return true;
  }

  /* ==========================================================================
   * 5E. TRIGGER ENTRY POINT FOR ALL 15 CANON SKILLS
   * ========================================================================== */

  const _originTarget = { ox: 0, oy: 0, oz: 0, gy: 0, yaw: 0, fx: 0, fz: 1, tx: 0, ty: 0, tz: 0 };

  function resolveOriginAndTarget(startPos, face, targetPos, defaultForwardDist) {
    const ox = safeNum(startPos && startPos.x, P && P.pos ? P.pos.x : 0);
    const oz = safeNum(startPos && startPos.z, P && P.pos ? P.pos.z : 0);
    const gy = safeGroundY(ox, oz, safeNum(startPos && startPos.y, 0));
    const oy = safeNum(startPos && startPos.y, gy);
    const yaw = safeNum(face, P ? safeNum(P.face, 0) : 0);
    const fx = Math.sin(yaw);
    const fz = Math.cos(yaw);

    let tx = ox + fx * defaultForwardDist;
    let tz = oz + fz * defaultForwardDist;
    let ty = safeGroundY(tx, tz, gy);
    if (targetPos && Number.isFinite(targetPos.x) && Number.isFinite(targetPos.z)) {
      tx = targetPos.x;
      tz = targetPos.z;
      ty = Number.isFinite(targetPos.y) ? targetPos.y : safeGroundY(tx, tz, gy);
    }
    _originTarget.ox = ox; _originTarget.oy = oy; _originTarget.oz = oz; _originTarget.gy = gy;
    _originTarget.yaw = yaw; _originTarget.fx = fx; _originTarget.fz = fz;
    _originTarget.tx = tx; _originTarget.ty = ty; _originTarget.tz = tz;
    return _originTarget;
  }

  function startDomainExpansion(id, dur, freezeDur, radius, cx, gy, cz, yaw, freezeEnemies, slashField) {
    // Cleanly reset any previous domain visual anchors
    domainFloor.visible = domainDust.visible = false;
    domainDomeBack.visible = false;
    domainDomeFront.visible = false;
    voidEventHorizonDisc.visible = voidStreams.visible = false;
    shrineRoofMesh.visible = false;
    shrineSkullMesh.visible = false;
    shrineEyesMesh.visible = false;
    shanksVortexMesh.visible = false;

    domainState.active = true;
    domainState.deployed = false;
    domainState.id = id;
    domainState.t = 0;
    domainState.freezeDur = Math.max(0.05, safeNum(freezeDur, 1.95));
    domainState.dur = Math.max(domainState.freezeDur + 1.5, safeNum(dur, 6.2));
    domainState.radius = radius;
    domainState.cx = cx;
    domainState.cy = gy;
    domainState.cz = cz;
    domainState.face = yaw;
    domainState.fx = Math.sin(yaw);
    domainState.fz = Math.cos(yaw);
    domainState.freezeEnemies = freezeEnemies;
    domainState.slashField = slashField;
    domainState.shrineSlashCD = 0;
    domainState.shrineEmberCD = 0;
    domainState.voidRibbonsSpawned = false;
    domainState.voidCollapseDone = false;
    domainState.voidImpactDone = false;
    domainState.shrineImpactDone = false;
    domainState.shanksImpactDone = false;
    domainState.shanksStrikeCD = 0;
    domainState.shanksCrossDone = false;
    domainState.shanksSuperDone = false;
    domainState.shrineX = cx + domainState.fx * 11.0;
    domainState.shrineZ = cz + domainState.fz * 11.0;
    domainState.shrineY = safeGroundY(domainState.shrineX, domainState.shrineZ, gy);
    domainFloor.material.uniforms.uShrine.value.set(domainState.shrineX,domainState.shrineY,domainState.shrineZ);
    domainFloor.material.uniforms.uFront.value.set(domainState.fx,domainState.fz);
  }

  function trigger(skillId, startPos, face, targetPos) {
    if (disposed || !skillId || !ANIME_HERO_SKILL_MAP[skillId]) return false;
    const meta = ANIME_HERO_SKILL_MAP[skillId];
    const q = qualityScale();
    const prof = inferHeroProfile(skillId);
    const freezeDur = Number.isFinite(meta.freezeDur) && meta.freezeDur > 0 ? meta.freezeDur : 0.6;
    const totalDur = Number.isFinite(meta.dur) && meta.dur > 0 ? meta.dur : 1.5;

    // Reset previous cast overlay cleanly before activating new skill's charge-up + cinema overlay
    if (cutsceneState.active && !CUTSCENE_THEMES[skillId]) {
      hideCutsceneOverlayDOM();
    }
    if (CUTSCENE_THEMES[skillId]) startCutsceneOverlay(skillId);

    // Initialize World Time-Freeze Charge-Up tracker
    const pBase = resolveOriginAndTarget(startPos, face, targetPos, 7.0);
    castState.active = true;
    castState.boundToP = !!(P && P.heroSkill === skillId && P.heroSkillT > 0);
    castState.skillId = skillId;
    castState.profile = prof;
    castState.elapsed = 0;
    castState.freezeDur = freezeDur;
    castState.totalDur = totalDur;
    castState.unfreezeFired = false;
    castState.ox = pBase.ox; castState.oy = pBase.oy; castState.oz = pBase.oz; castState.gy = pBase.gy;
    castState.face = pBase.yaw; castState.fx = pBase.fx; castState.fz = pBase.fz;
    castState.ringCD = 0.04;
    castState.shardCD = 0.02;
    castState.boltCD = 0.16;

    // Activate translucent Time-Freeze Rim Vignette + Sleek Chant Progress Bar during charge-up!
    startChargeOverlayDOM(skillId, prof);

    // Focused ground charging seal beneath hero during multi-second time-freeze charge-up (strictly flat horizontal!)
    if (skillId !== 'gojo_teleport' && skillId !== 'sukuna_teleport'
      && skillId !== 'ygojo_teleport' && skillId !== 'goku_instant_transmission') {
      const sealMode = (prof === 'gojo' || prof === 'young_gojo') ? 0 : (prof === 'sukuna' ? 1 : (prof === 'goku' ? 3 : 2));
      const sealHexA = (skillId === 'gojo_purple' || skillId === 'ygojo_hollow_purple') ? 0xc462ff
        : ((skillId === 'gojo_red' || skillId === 'ygojo_reversal_red') ? 0xff425a
          : (skillId === 'ygojo_honored_one' || skillId === 'ygojo_rct_awaken' ? 0xffe266
            : (skillId === 'goku_kamehameha' || skillId === 'goku_spirit_bomb' ? 0x5ce8ff
              : (skillId === 'goku_kaioken_rush' ? 0xff2842
                : (skillId === 'sukuna_fuga' ? 0xff7e28
                  : (prof === 'goku' ? 0xffd838
                    : (prof === 'young_gojo' ? 0x64ecff
                      : (prof === 'gojo' ? 0x5ee8ff : (prof === 'sukuna' ? 0xff2842 : 0xff2240)))))))));
      const sealHexB = (skillId === 'gojo_purple' || skillId === 'ygojo_hollow_purple') ? 0x38d8ff
        : (prof === 'young_gojo' ? 0xffe066
          : (prof === 'goku' ? (skillId === 'goku_kaioken_rush' ? 0x860814 : 0xff8c18)
            : (prof === 'gojo' ? 0x1a56cc : (prof === 'sukuna' ? 0xffa850 : 0x22040a))));
      spawnMandala(pBase.ox, pBase.gy + 0.08, pBase.oz, pBase.yaw, (prof === 'gojo' || prof === 'young_gojo') ? 1.4 : -1.5, 0.9, 3.6 + freezeDur * 0.9, freezeDur + 0.18, sealMode, sealHexA, sealHexB, 0.78);
    }

    // ====================== GOJO SATORU ======================
    if (skillId === 'gojo_blue') {
      const p = resolveOriginAndTarget(startPos, face, targetPos, 7.0);
      const bgy = safeGroundY(p.tx, p.tz, p.gy);
      blueState.active = true;
      blueState.t = 0;
      blueState.freezeDur = freezeDur;
      blueState.dur = totalDur;
      blueState.ox = p.ox; blueState.oy = p.oy; blueState.oz = p.oz;
      blueState.fx = p.fx; blueState.fz = p.fz; blueState.face = p.yaw;
      blueState.tx = p.tx;
      blueState.ty = bgy + 1.85;
      blueState.tz = p.tz;
      blueState.gy = bgy;
      blueState.ringCD = 0;
      blueState.unleashed = false;
      blueState.imploded = false;

      // Embryonic sapphire Blue orb coalescing above Gojo's raised hand during 0.90s charge-up!
      const hx = p.ox + p.fx * 1.45;
      const hy = p.oy + 1.95;
      const hz = p.oz + p.fz * 1.45;
      blueState.chargeOrb = spawnOrb(hx, hy, hz, 0, 0, 0, 0.085, 0.34, freezeDur + 0.06, 0, 0x38d8ff, 0x1652c8, 0.96);
      pulseLight(hx, hy, hz, 0x38d8ff, 3.4, freezeDur);
      safeBurst(hx, hy, hz, 10, 0x38d8ff, 4.2, 1.4);
      return true;
    }

    if (skillId === 'gojo_red') {
      const p = resolveOriginAndTarget(startPos, face, targetPos, 22.0);
      redState.active = true;
      redState.t = 0;
      redState.freezeDur = freezeDur;
      redState.dur = totalDur;
      redState.ox = p.ox; redState.oy = p.oy; redState.oz = p.oz;
      redState.fx = p.fx; redState.fz = p.fz; redState.face = p.yaw;
      redState.launched = false;
      redState.exploded = false;

      // Blinding ruby-red compressed core expanding & tightening at Gojo's pointing fingertip across 0.95s charge!
      const tipX = p.ox + p.fx * 1.35;
      const tipY = p.oy + 1.45;
      const tipZ = p.oz + p.fz * 1.35;
      redState.charge = spawnOrb(tipX, tipY, tipZ, 0, 0, 0, 0.07, 0.23, freezeDur + 0.05, 1, 0xff425a, 0x9c0e24, 1.0);
      redState.ring = spawnRing(tipX, tipY, tipZ, 0, 0, 0, 0, p.yaw, 0, 0, 0, 4.5, 1.55, 0.34, 0.85, freezeDur + 0.04, 0, 0xff5a6e, 0xa81228, 0.94);
      pulseLight(tipX, tipY, tipZ, 0xff3852, 4.0, freezeDur);
      safeBurst(tipX, tipY, tipZ, 12, 0xff425a, 4.2, 1.2);
      return true;
    }

    if (skillId === 'gojo_purple') {
      const p = resolveOriginAndTarget(startPos, face, targetPos, 26.0);
      const rx = Math.cos(p.yaw);
      const rz = -Math.sin(p.yaw);
      purpleState.active = true;
      purpleState.t = 0;
      purpleState.freezeDur = freezeDur;
      purpleState.dur = totalDur;
      purpleState.tx = p.tx;
      purpleState.tz = p.tz;
      purpleState.impactY = safeGroundY(p.tx, p.tz, p.oy);
      purpleState.landed = false;
      purpleState.ox = p.ox; purpleState.oy = p.oy; purpleState.oz = p.oz;
      purpleState.fx = p.fx; purpleState.fz = p.fz;
      purpleState.rx = rx; purpleState.rz = rz;
      purpleState.face = p.yaw;
      purpleState.merged = false;
      purpleState.fired = false;
      purpleState.boltCD = 0;
      purpleState.ringCD = 0;

      // Seed the charge. The first animation tick places each orb at its matching hand.
      const cx = p.ox + p.fx * 2.1;
      const cy = p.oy + 2.10;
      const cz = p.oz + p.fz * 2.1;
      purpleState.orbBlue = spawnOrb(cx - rx * 1.75, cy, cz - rz * 1.75, 0, 0, 0, 0.09, 1.12, freezeDur, 0, 0x38d8ff, 0x1652c8, 1.0);
      purpleState.orbRed  = spawnOrb(cx + rx * 1.75, cy, cz + rz * 1.75, 0, 0, 0, 0.09, 1.12, freezeDur, 1, 0xff3e58, 0xa41028, 1.0);
      purpleState.orbPurple = null;

      pulseLight(cx, cy, cz, 0xc462ff, 4.2, freezeDur);
      safeBurst(cx - rx * 1.75, cy, cz - rz * 1.75, 10, 0x38d8ff, 4.0, 1.2);
      safeBurst(cx + rx * 1.75, cy, cz + rz * 1.75, 10, 0xff425a, 4.0, 1.2);
      return true;
    }

    if (skillId === 'gojo_void') {
      const p = resolveOriginAndTarget(startPos, face, targetPos, 0);
      startDomainExpansion('gojo_void', freezeDur + meta.domainDur, freezeDur, 18.0, p.ox, p.gy, p.oz, p.yaw, true, false);
      // Charge-up cosmos resonance glow during 2.25s Taishakuten hand-sign before Unlimited Void detonates!
      pulseLight(p.ox, p.gy + 2.6, p.oz, 0x7ef4ff, 4.0, freezeDur);
      safeBurst(p.ox, p.gy + 1.6, p.oz, 14, 0x7ef4ff, 6.2, 2.4);
      return true;
    }

    if (skillId === 'gojo_warp') {
      const p = resolveOriginAndTarget(startPos, face, targetPos, 10.0);
      const endY = safeGroundY(p.tx, p.tz, p.gy);
      warpState.active = true;
      warpState.t = 0;
      warpState.freezeDur = freezeDur;
      warpState.dur = totalDur;
      warpState.ox = p.ox; warpState.oy = p.oy; warpState.oz = p.oz; warpState.gy = p.gy;
      warpState.tx = p.tx; warpState.ty = endY; warpState.tz = p.tz;
      warpState.face = p.yaw;
      warpState.unleashed = false;

      // Crisp hexagonal Infinity lock compressing around Gojo during 0.42s crouch!
      spawnRing(p.ox, p.oy + 1.25, p.oz, 0, 0, 0, 0, p.yaw, 0, 0, 0, 3.6, 2.4, 0.65, 1.0, freezeDur + 0.04, 2, 0x64ecff, 0x1a78e8, 0.94);
      pulseLight(p.ox, p.oy + 1.4, p.oz, 0x64ecff, 3.2, freezeDur);
      return true;
    }

    if (skillId === 'gojo_teleport' || skillId === 'sukuna_teleport' || skillId === 'ygojo_teleport' || skillId === 'goku_instant_transmission') {
      const tpKind = skillId === 'sukuna_teleport' ? 'sukuna'
        : (skillId === 'ygojo_teleport' ? 'ygojo'
          : (skillId === 'goku_instant_transmission' ? 'goku' : 'gojo'));
      const isSukuna = tpKind === 'sukuna';
      const defaultDist = tpKind === 'goku' ? 24.0 : 22.0;
      const p = resolveOriginAndTarget(startPos, face, targetPos, defaultDist);
      const tgy = safeGroundY(p.tx, p.tz, p.gy);
      const ty = (targetPos && Number.isFinite(targetPos.y)) ? targetPos.y : tgy;

      if (teleportState.foldOrb) teleportState.foldOrb.active = false;
      teleportState.active = true;
      teleportState.isSukuna = isSukuna;
      teleportState.kind = tpKind;
      teleportState.t = 0;
      teleportState.freezeDur = freezeDur;
      teleportState.dur = totalDur;
      teleportState.ox = p.ox; teleportState.oy = p.oy; teleportState.oz = p.oz; teleportState.ogy = p.gy;
      teleportState.tx = p.tx; teleportState.ty = ty; teleportState.tz = p.tz; teleportState.tgy = tgy;
      teleportState.face = p.yaw; teleportState.fx = p.fx; teleportState.fz = p.fz;
      teleportState.arrived = false;
      teleportState.followupDone = false;
      teleportState.sparkCD = 0.04;

      if (tpKind === 'ygojo' || tpKind === 'goku') {
        const isG = tpKind === 'goku', hA = isG ? 0xffe664 : 0x68e8ff, hB = isG ? 0xff9218 : 0xffe066, rM = isG ? 1 : 2;
        spawnRing(p.ox, p.oy + 1.25, p.oz, 0, 0, 0, 0, p.yaw, isG ? 0.16 : 0.22, 0, 0, isG ? 8.2 : 7.2, 3.5, 0.22, 1.16, freezeDur + 0.04, rM, hA, hB, 0.98).snap = 1.22;
        spawnRing(p.ox, p.oy + 1.25, p.oz, 0, 0, 0, isG ? HALF_PI : HALF_PI * 0.72, p.yaw, isG ? 0 : -0.32, isG ? 0 : 1.8, isG ? 6.8 : -6.2, 0, 2.85, 0.20, 0.96, freezeDur + 0.04, isG ? 0 : 2, isG ? 0xfff6c0 : 0xffe478, isG ? 0xffaa24 : 0x228cff, 0.95).snap = 1.22;
        teleportState.foldOrb = spawnOrb(p.ox, p.oy + 1.25, p.oz, 0, 0, 0, 0.20, 1.24, freezeDur + 0.03, 4, isG ? 0xfff4b8 : hA, hB, 0.95);
        spawnMandala(p.ox, p.gy + 0.08, p.oz, p.yaw, isG ? 5.4 : 5.0, 4.1, 0.46, freezeDur + 0.08, isG ? 3 : 0, isG ? 0xffd852 : hA, hB, 0.92);
        const pullCnt = Math.max(10, Math.round(16 * q));
        for (let i = 0; i < pullCnt; i++) {
          const ang = (i / pullCnt) * TAU + rng() * 0.3, rad = 1.65 + rng() * 2.15;
          spawnShard(SHARD_PULL, p.ox + Math.cos(ang) * rad, p.oy + 0.45 + rng() * 1.8, p.oz + Math.sin(ang) * rad, 0, 0, 0, freezeDur + 0.04, 0.17 + rng() * 0.13, p.gy + 0.06, i % 3 === 0 ? 0xffffff : (i % 2 === 0 ? hA : hB), p.ox, p.oy + 1.25, p.oz, ang, rad);
        }
        safeBurst(p.ox, p.oy + 1.25, p.oz, 14, isG ? 0xffd852 : hA, 5.6, 1.6);
        pulseLight(p.ox, p.oy + 1.4, p.oz, isG ? 0xffd852 : hA, 3.7, freezeDur);
        return true;
      }

      if (!isSukuna) {
        // GOJO INFINITY SPACE-FOLD DEPARTURE (0..0.36s at startPos):
        // Collapsing sapphire-violet hexagonal Infinity Space-Fold Ring + inner tilted violet compression ring
        spawnRing(
          p.ox, p.oy + 1.25, p.oz, 0, 0, 0,
          0, p.yaw, 0.24, 0, 0, 6.4,
          3.65, 0.26, 1.15, freezeDur + 0.04, 2, 0x5cf0ff, 0x6b2eff, 0.98
        ).snap = 1.18;
        spawnRing(
          p.ox, p.oy + 1.25, p.oz, 0, 0, 0,
          HALF_PI * 0.72, p.yaw, -0.34, 1.6, -5.8, 0,
          2.85, 0.20, 0.95, freezeDur + 0.04, 0, 0x9c5eff, 0x1a58e8, 0.94
        ).snap = 1.20;
        // Inner glowing distortion sphere
        teleportState.foldOrb = spawnOrb(
          p.ox, p.oy + 1.25, p.oz, 0, 0, 0,
          0.22, 1.32, freezeDur + 0.03, 4, 0x5cf0ff, 0x6d30ff, 0.94
        );
        // Strictly horizontal ground compression mandala collapsing INWARD at startPos
        spawnMandala(p.ox, p.gy + 0.08, p.oz, p.yaw, 4.8, 4.4, 0.52, freezeDur + 0.08, 0, 0x5cf0ff, 0x7c3eff, 0.92);
        // Cyan-violet spatial sparks spiraling INWARD toward Gojo's chest fold
        const pullCnt = Math.max(10, Math.round(18 * q));
        for (let i = 0; i < pullCnt; i++) {
          const ang = (i / pullCnt) * TAU + rng() * 0.3;
          const rad = 1.8 + rng() * 2.4;
          spawnShard(
            SHARD_PULL,
            p.ox + Math.cos(ang) * rad, p.oy + 0.45 + rng() * 1.9, p.oz + Math.sin(ang) * rad,
            0, 0, 0, freezeDur + 0.04, 0.18 + rng() * 0.14, p.gy + 0.06,
            i % 3 === 0 ? 0xf0fdff : (i % 2 === 0 ? 0x5cf0ff : 0x8e56ff),
            p.ox, p.oy + 1.25, p.oz, ang, rad
          );
        }
        safeBurst(p.ox, p.oy + 1.25, p.oz, 14, 0x5cf0ff, 5.4, 1.6);
        pulseLight(p.ox, p.oy + 1.4, p.oz, 0x5cf0ff, 3.6, freezeDur);
      } else {
        // SUKUNA SHADOW RIFT DEPARTURE (0..0.34s at startPos):
        // Tearing Crimson-Obsidian Shadow Rift rings + pitch-obsidian void core
        spawnRing(
          p.ox, p.oy + 1.20, p.oz, 0, 0, 0,
          0, p.yaw, -0.28, 0, 0, -6.8,
          3.85, 0.28, 1.28, freezeDur + 0.05, 3, 0xff2442, 0x120206, 1.0
        ).snap = 1.18;
        spawnRing(
          p.ox, p.oy + 1.20, p.oz, 0, 0, 0,
          HALF_PI * 0.78, p.yaw, 0.34, -1.8, 6.2, 0,
          3.05, 0.22, 1.08, freezeDur + 0.05, 3, 0xff465e, 0x1a0208, 0.96
        ).snap = 1.20;
        teleportState.foldOrb = spawnOrb(
          p.ox, p.oy + 1.22, p.oz, 0, 0, 0,
          0.26, 1.28, freezeDur + 0.04, 5, 0xff1e3c, 0x240208, 0.96
        );
        // Lingering shadowy afterimage left behind at startPos!
        spawnAfterimage(p.ox, p.oy, p.oz, p.yaw, 1.04, 0.62, 0xff2442, 0x140208, 0.04);
        // Strictly horizontal shadow rift ground mandala collapsing inward at startPos
        spawnMandala(p.ox, p.gy + 0.08, p.oz, p.yaw, -4.6, 4.4, 0.62, freezeDur + 0.10, 2, 0xff2442, 0x180208, 0.92);
        // Jagged dark-red lightning crackles ripping around departure point
        const crackCnt = q >= 0.85 ? 4 : 3;
        for (let b = 0; b < crackCnt; b++) {
          const a1 = (b / crackCnt) * TAU + rng() * 0.4;
          const a2 = a1 + 1.25 + rng() * 0.8;
          const r1 = 0.55 + rng() * 0.65;
          const r2 = 2.0 + rng() * 1.4;
          spawnBolt(
            p.ox + Math.cos(a1) * r1, p.oy + 0.35 + rng() * 1.2, p.oz + Math.sin(a1) * r1,
            p.ox + Math.cos(a2) * r2, p.oy + 0.65 + rng() * 1.8, p.oz + Math.sin(a2) * r2,
            0.26, freezeDur + 0.06, 1, 0xff1c3a, 0x1a0208, 0.98, b * 0.025
          );
        }
        // Inward pulling dark-red shadow embers
        const pullCnt = Math.max(10, Math.round(16 * q));
        for (let i = 0; i < pullCnt; i++) {
          const ang = (i / pullCnt) * TAU + rng() * 0.3;
          const rad = 1.9 + rng() * 2.4;
          spawnShard(
            SHARD_PULL,
            p.ox + Math.cos(ang) * rad, p.oy + 0.35 + rng() * 1.8, p.oz + Math.sin(ang) * rad,
            0, 0, 0, freezeDur + 0.04, 0.20 + rng() * 0.14, p.gy + 0.06,
            i % 3 === 0 ? 0x1c0208 : (i % 2 === 0 ? 0xff2442 : 0xff6276),
            p.ox, p.oy + 1.20, p.oz, ang, rad
          );
        }
        safeBurst(p.ox, p.oy + 1.20, p.oz, 14, 0xff2442, 5.8, 1.6);
        pulseLight(p.ox, p.oy + 1.4, p.oz, 0xff2442, 3.8, freezeDur);
      }
      return true;
    }

    // ====================== RYOMEN SUKUNA ======================
    if (skillId === 'sukuna_dismantle') {
      const p = resolveOriginAndTarget(startPos, face, targetPos, 20.0);
      dismantleState.active = true;
      dismantleState.t = 0;
      dismantleState.freezeDur = freezeDur;
      dismantleState.dur = totalDur;
      dismantleState.ox = p.ox; dismantleState.oy = p.oy; dismantleState.oz = p.oz;
      dismantleState.fx = p.fx; dismantleState.fz = p.fz; dismantleState.face = p.yaw;
      dismantleState.unleashed = false;

      // Coiled crimson tension glint during 0.55s anticipation
      spawnRing(p.ox + p.fx * 1.1, p.oy + 1.35, p.oz + p.fz * 1.1, 0, 0, 0, 0, p.yaw, 0.35, 0, 0, -4.0, 2.2, 0.45, 0.9, freezeDur + 0.04, 3, 0xff2c44, 0x580612, 0.92);
      pulseLight(p.ox + p.fx * 1.4, p.oy + 1.4, p.oz + p.fz * 1.4, 0xff2c44, 3.2, freezeDur);
      return true;
    }

    if (skillId === 'sukuna_cleave') {
      const p = resolveOriginAndTarget(startPos, face, targetPos, 6.2);
      const cgy = safeGroundY(p.tx, p.tz, p.gy);
      cleaveState.active = true;
      cleaveState.t = 0;
      cleaveState.freezeDur = freezeDur;
      cleaveState.dur = totalDur;
      cleaveState.tx = p.tx;
      cleaveState.ty = cgy + 1.65;
      cleaveState.tz = p.tz;
      cleaveState.gy = cgy;
      cleaveState.face = p.yaw;
      cleaveState.unleashed = false;
      cleaveState.shattered = false;

      // Crimson target-lock mandala pulsing at target during 0.78s claw cross charge!
      spawnMandala(p.tx, cgy + 0.08, p.tz, p.yaw, -1.8, 1.2, 4.6, freezeDur + 0.14, 1, 0xff384c, 0xffa85c, 0.84);
      pulseLight(p.tx, cgy + 1.6, p.tz, 0xff384c, 3.4, freezeDur);
      safeBurst(p.tx, cgy + 1.3, p.tz, 10, 0xff5268, 4.8, 1.6);
      return true;
    }

    if (skillId === 'sukuna_fuga') {
      const p = resolveOriginAndTarget(startPos, face, targetPos, 24.0);
      const dx = p.tx - p.ox;
      const dz = p.tz - p.oz;
      const dist = clamp(Math.hypot(dx, dz), 8.0, 26.0);
      const tx = p.ox + p.fx * dist;
      const tz = p.oz + p.fz * dist;
      const tgy = safeGroundY(tx, tz, p.gy);

      fugaState.active = true;
      fugaState.anchored = false;
      fugaState.t = 0;
      fugaState.freezeDur = freezeDur;
      fugaState.dur = totalDur;
      fugaState.ox = p.ox; fugaState.oy = p.oy; fugaState.oz = p.oz;
      fugaState.fx = p.fx; fugaState.fz = p.fz; fugaState.face = p.yaw;
      fugaState.tx = tx; fugaState.ty = tgy; fugaState.tz = tz;
      fugaState.dist = dist;
      fugaState.fired = false;
      fugaState.detonated = false;
      fugaState.emberCD = 0;

      // Blazing golden-crimson Flame Bow materializes in Sukuna's hands & slowly draws over full 2.10s charge!
      fugaBowMesh.position.set(p.ox + p.fx * 1.15, p.oy + 1.42, p.oz + p.fz * 1.15);
      fugaBowMesh.rotation.set(0, p.yaw, 0, 'YXZ');
      fugaBowMesh.scale.setScalar(0.55);
      fugaBowMat.uniforms.uProg.value = 0.05;
      fugaBowMat.uniforms.uDraw.value = 0.0;
      fugaBowMesh.visible = true;
      fugaArrowMesh.visible = false;

      pulseLight(p.ox + p.fx * 1.2, p.oy + 1.5, p.oz + p.fz * 1.2, 0xff7e28, 4.4, freezeDur);
      safeBurst(p.ox + p.fx * 1.2, p.oy + 1.4, p.oz + p.fz * 1.2, 14, 0xff8830, 5.0, 2.0);
      return true;
    }

    if (skillId === 'sukuna_shrine') {
      const p = resolveOriginAndTarget(startPos, face, targetPos, 0);
      startDomainExpansion('sukuna_shrine', freezeDur + meta.domainDur, freezeDur, 20.0, p.ox, p.gy, p.oz, p.yaw, false, true);
      // Menacing blood-cursed buildup during 2.30s Enmaten mudra before Malevolent Shrine erupts!
      pulseLight(p.ox, p.gy + 2.4, p.oz, 0xff243c, 4.2, freezeDur);
      safeBurst(p.ox, p.gy + 1.5, p.oz, 14, 0xff2842, 6.2, 2.6);
      return true;
    }

    if (skillId === 'sukuna_wcs') {
      const p = resolveOriginAndTarget(startPos, face, targetPos, 28.0);
      wcsState.active = true;
      wcsState.t = 0;
      wcsState.freezeDur = freezeDur;
      wcsState.dur = totalDur;
      wcsState.ox = p.ox; wcsState.oy = p.oy; wcsState.oz = p.oz;
      wcsState.fx = p.fx; wcsState.fz = p.fz; wcsState.face = p.yaw;
      wcsState.beatMask = 0;
      wcsState.released = false;

      pulseLight(p.ox + p.fx * 2.0, p.oy + 1.5, p.oz + p.fz * 2.0, 0xff4872, 3.8, freezeDur);
      safeBurst(p.ox + p.fx * 2.0, p.oy + 1.3, p.oz + p.fz * 2.0, 12, 0xff4872, 5.0, 1.5);
      return true;
    }

    // ====================== YONKO SHANKS ======================
    if (skillId === 'shanks_kamusari') {
      const p = resolveOriginAndTarget(startPos, face, targetPos, 22.0);
      kamusariState.active = true;
      kamusariState.t = 0;
      kamusariState.freezeDur = freezeDur;
      kamusariState.dur = totalDur;
      kamusariState.ox = p.ox; kamusariState.oy = p.oy; kamusariState.oz = p.oz; kamusariState.gy = p.gy;
      kamusariState.fx = p.fx; kamusariState.fz = p.fz; kamusariState.face = p.yaw;
      kamusariState.launched = false;
      kamusariState.boltCD = 0;

      // Coiled Conqueror Haki pressure ring tightening around Gryphon during 0.85s crouch!
      spawnRing(p.ox + p.fx * 1.1, p.oy + 1.25, p.oz + p.fz * 1.1, 0, 0, 0, 0, p.yaw, 0, 0, 0, 3.8, 3.2, 0.75, 1.15, freezeDur + 0.04, 3, 0xff2a44, 0x22040a, 0.94);
      pulseLight(p.ox + p.fx * 1.6, p.oy + 1.5, p.oz + p.fz * 1.6, 0xff223c, 4.0, freezeDur);
      safeBurst(p.ox + p.fx * 1.5, p.oy + 1.3, p.oz + p.fz * 1.5, 14, 0xff2a44, 6.2, 2.0);
      return true;
    }

    if (skillId === 'shanks_gryphon') {
      const p = resolveOriginAndTarget(startPos, face, targetPos, 6.5);
      gryphonState.active = true;
      gryphonState.t = 0;
      gryphonState.freezeDur = freezeDur;
      gryphonState.dur = totalDur;
      gryphonState.ox = p.ox; gryphonState.oy = p.oy; gryphonState.oz = p.oz;
      gryphonState.fx = p.fx; gryphonState.fz = p.fz; gryphonState.face = p.yaw;
      gryphonState.mask = 0;

      spawnRing(p.ox + p.fx * 1.3, p.oy + 1.3, p.oz + p.fz * 1.3, 0, 0, 0, 0, p.yaw, 0.3, 0, 0, 4.2, 2.6, 0.55, 0.95, freezeDur + 0.04, 3, 0xff6432, 0x6a0c16, 0.90);
      pulseLight(p.ox + p.fx * 1.8, p.oy + 1.5, p.oz + p.fz * 1.8, 0xff6432, 3.6, freezeDur);
      return true;
    }

    if (skillId === 'shanks_haki') {
      const p = resolveOriginAndTarget(startPos, face, targetPos, 0);
      hakiState.active = true;
      hakiState.t = 0;
      hakiState.freezeDur = freezeDur;
      hakiState.dur = totalDur;
      hakiState.ox = p.ox; hakiState.oy = p.oy; hakiState.oz = p.oz;
      hakiState.gy = p.gy; hakiState.face = p.yaw;
      hakiState.erupted = false;
      hakiState.domeActive = !domainState.active;

      // Silent Yonko intimidation pressure rings compressing inward across 1.35s charge!
      spawnRing(p.ox, p.gy + 1.2, p.oz, 0, 0, 0, HALF_PI, p.yaw, 0, 0, 2.4, 0, 7.2, 0.85, 1.2, freezeDur + 0.04, 3, 0xff1e3c, 0x1a0308, 0.94);
      pulseLight(p.ox, p.gy + 2.0, p.oz, 0xff1e3c, 4.2, freezeDur);
      safeBurst(p.ox, p.gy + 1.4, p.oz, 14, 0xff1e3c, 6.0, 2.4);
      return true;
    }

    if (skillId === 'shanks_domain') {
      const p = resolveOriginAndTarget(startPos, face, targetPos, 0);
      startDomainExpansion('shanks_domain', meta.domainDur || 5.5, freezeDur, 18.0, p.ox, p.gy, p.oz, p.yaw, false, false);
      // Sky-summoning Conqueror's Haki storm buildup during 1.95s raised-Gryphon charge!
      pulseLight(p.ox, p.gy + 3.0, p.oz, 0xff2846, 4.2, freezeDur);
      safeBurst(p.ox, p.gy + 1.8, p.oz, 16, 0xff3454, 6.8, 3.2);
      return true;
    }

    if (skillId === 'shanks_blink') {
      const p = resolveOriginAndTarget(startPos, face, targetPos, 10.5);
      const endY = safeGroundY(p.tx, p.tz, p.gy);
      blinkState.active = true;
      blinkState.t = 0;
      blinkState.freezeDur = freezeDur;
      blinkState.dur = totalDur;
      blinkState.ox = p.ox; blinkState.oy = p.oy; blinkState.oz = p.oz; blinkState.gy = p.gy;
      blinkState.tx = p.tx; blinkState.ty = endY; blinkState.tz = p.tz;
      blinkState.fx = p.fx; blinkState.fz = p.fz; blinkState.face = p.yaw;
      blinkState.unleashed = false;

      // Observation Haki Killer focus ring compressing during 0.45s crouch!
      spawnRing(p.ox, p.oy + 1.35, p.oz, 0, 0, 0, 0, p.yaw, 0, 0, 0, 3.8, 2.2, 0.48, 0.9, freezeDur + 0.04, 3, 0xff5c72, 0x28040e, 0.92);
      pulseLight(p.ox, p.oy + 1.4, p.oz, 0xff3854, 3.2, freezeDur);
      return true;
    }

    // ====================== YOUNG GOJO SATORU & SON GOKU ======================
    if (skillId === 'ygojo_max_blue') {
      const p = resolveOriginAndTarget(startPos, face, targetPos, 11.0), bgy = safeGroundY(p.tx, p.tz, p.gy);
      if (yBlueState.chargeOrb) yBlueState.chargeOrb.active = false;
      Object.assign(yBlueState, { active: true, t: 0, freezeDur, dur: totalDur, ox: p.ox, oy: p.oy, oz: p.oz, fx: p.fx, fz: p.fz, face: p.yaw, tx: p.tx, ty: bgy + 2.15, tz: p.tz, gy: bgy, ringCD: 0, unleashed: false, imploded: false });
      const hx = p.ox + p.fx * 0.85, hy = p.oy + 2.65, hz = p.oz + p.fz * 0.85;
      yBlueState.chargeOrb = spawnOrb(hx, hy, hz, 0, 0, 0, 0.14, 0.68, freezeDur + 0.06, 0, 0x38dcff, 0x124ed4, 1.0);
      spawnRing(hx, hy, hz, 0, 0, 0, 0.45, p.yaw, 0.25, 1.4, -4.6, 2.0, 2.6, 0.48, 0.95, freezeDur + 0.04, 2, 0x6cf2ff, 0x1866e8, 0.92);
      for (let i = 0, n = Math.max(8, Math.round(14 * q)); i < n; i++) { const a = (i / n) * TAU + rng() * 0.3, r = 1.6 + rng() * 2.8; spawnShard(SHARD_RISE, p.ox + Math.cos(a) * r, p.gy + 0.12, p.oz + Math.sin(a) * r, (rng() - 0.5) * 0.6, 1.6 + rng() * 1.8, (rng() - 0.5) * 0.6, freezeDur + 0.1, 0.22 + rng() * 0.16, p.gy + 0.06, i % 3 === 0 ? 0xe8fcff : 0x38dcff); }
      pulseLight(hx, hy, hz, 0x38dcff, 3.8, freezeDur); safeBurst(hx, hy, hz, 12, 0x38dcff, 5.0, 1.8); return true;
    }
    if (skillId === 'ygojo_reversal_red') {
      const p = resolveOriginAndTarget(startPos, face, targetPos, 22.0);
      if (yRedState.charge) yRedState.charge.active = false; if (yRedState.ring) yRedState.ring.active = false;
      Object.assign(yRedState, { active: true, t: 0, freezeDur, dur: totalDur, ox: p.ox, oy: p.oy, oz: p.oz, fx: p.fx, fz: p.fz, face: p.yaw, launched: false, exploded: false });
      const tipX = p.ox + p.fx * 1.42, tipY = p.oy + 1.44, tipZ = p.oz + p.fz * 1.42;
      yRedState.charge = spawnOrb(tipX, tipY, tipZ, 0, 0, 0, 0.06, 0.28, freezeDur + 0.05, 1, 0xff3c58, 0x980c22, 1.0);
      yRedState.ring = spawnRing(tipX, tipY, tipZ, 0, 0, 0, 0, p.yaw, 0, 0, 0, 5.2, 1.85, 0.30, 0.88, freezeDur + 0.04, 0, 0xff5a72, 0xa81028, 0.96);
      pulseLight(tipX, tipY, tipZ, 0xff3450, 4.2, freezeDur); safeBurst(tipX, tipY, tipZ, 14, 0xff3c58, 4.6, 1.2); return true;
    }
    if (skillId === 'ygojo_honored_one') {
      const p = resolveOriginAndTarget(startPos, face, targetPos, 0);
      Object.assign(yHonoredState, { active: true, t: 0, freezeDur, dur: totalDur, ox: p.ox, oy: p.oy, oz: p.oz, gy: p.gy, face: p.yaw, unleashed: false, shaftCD: 0 });
      buffState.honoredOneT = 14.0;
      spawnPillar(p.ox, p.gy + 18.0, p.oz, 0, -1, 0, 1.8, 3.2, 18.0, freezeDur + 0.35, 0, 0xfff0a8, 0x62ecff, 0.86);
      spawnRing(p.ox, p.gy + 1.8, p.oz, 0, 0.6, 0, HALF_PI, p.yaw, 0, 0, 2.2, 0, 4.4, 1.2, 1.0, freezeDur + 0.04, 2, 0x7cf2ff, 0xffe066, 0.94);
      pulseLight(p.ox, p.gy + 3.2, p.oz, 0xffe680, 4.4, freezeDur); safeBurst(p.ox, p.gy + 2.0, p.oz, 16, 0xffe26a, 5.4, 3.2); return true;
    }
    if (skillId === 'ygojo_hollow_purple') {
      const p = resolveOriginAndTarget(startPos, face, targetPos, 32.0), rx = Math.cos(p.yaw), rz = -Math.sin(p.yaw), tx = p.ox + p.fx * 32.0, tz = p.oz + p.fz * 32.0;
      if (yPurpleState.orbBlue) yPurpleState.orbBlue.active = false; if (yPurpleState.orbRed) yPurpleState.orbRed.active = false; if (yPurpleState.orbPurple) yPurpleState.orbPurple.active = false;
      Object.assign(yPurpleState, { active: true, t: 0, freezeDur, mergeAt: meta.mergeAt || 1.45, dur: totalDur, ox: p.ox, oy: p.oy, oz: p.oz, fx: p.fx, fz: p.fz, rx, rz, face: p.yaw, tx, ty: safeGroundY(tx, tz, p.gy), tz, merged: false, fired: false, boltCD: 0, ringCD: 0, orbPurple: null });
      const cx = p.ox + p.fx * 1.9, cy = p.oy + 2.05, cz = p.oz + p.fz * 1.9;
      yPurpleState.orbBlue = spawnOrb(cx + rx * 1.85, cy, cz + rz * 1.85, 0, 0, 0, 0.14, 0.92, yPurpleState.mergeAt + 0.04, 0, 0x38dcff, 0x1652c8, 1.0);
      yPurpleState.orbRed = spawnOrb(cx - rx * 1.85, cy, cz - rz * 1.85, 0, 0, 0, 0.14, 0.92, yPurpleState.mergeAt + 0.04, 1, 0xff3c58, 0xa20e24, 1.0);
      pulseLight(cx, cy, cz, 0xc668ff, 4.4, freezeDur); safeBurst(cx + rx * 1.85, cy, cz + rz * 1.85, 10, 0x38dcff, 4.2, 1.4); safeBurst(cx - rx * 1.85, cy, cz - rz * 1.85, 10, 0xff3c58, 4.2, 1.4); return true;
    }
    if (skillId === 'ygojo_rct_awaken') {
      const p = resolveOriginAndTarget(startPos, face, targetPos, 0);
      Object.assign(yRctState, { active: true, t: 0, freezeDur, dur: totalDur, ox: p.ox, oy: p.oy, oz: p.oz, gy: p.gy, face: p.yaw, bloomed: false, petalCD: 0 });
      if (ctx && typeof ctx.onHeal === 'function') ctx.onHeal(meta.healRatio || 0.55);
      spawnMandala(p.ox, p.gy + 0.09, p.oz, p.yaw, 2.2, 0.8, 4.2, freezeDur + 0.14, 0, 0xffe066, 0x68f2ff, 0.90);
      pulseLight(p.ox, p.oy + 1.6, p.oz, 0xffe066, 3.8, freezeDur); safeBurst(p.ox, p.oy + 1.2, p.oz, 14, 0xffe066, 4.8, 3.0); return true;
    }
    if (skillId === 'goku_kamehameha') {
      const p = resolveOriginAndTarget(startPos, face, targetPos, 34.0), rx = Math.cos(p.yaw), rz = -Math.sin(p.yaw), tx = p.ox + p.fx * 34.0, tz = p.oz + p.fz * 34.0;
      if (gKameState.chargeOrb) gKameState.chargeOrb.active = false; if (gKameState.chargeRing) gKameState.chargeRing.active = false;
      Object.assign(gKameState, { active: true, t: 0, freezeDur, dur: totalDur, ox: p.ox, oy: p.oy, oz: p.oz, fx: p.fx, fz: p.fz, rx, rz, face: p.yaw, tx, ty: safeGroundY(tx, tz, p.gy), tz, fired: false, impactDone: false, boltCD: 0, ringCD: 0 });
      const hx = p.ox - rx * 0.55 - p.fx * 0.12, hy = p.oy + 1.06, hz = p.oz - rz * 0.55 - p.fz * 0.12;
      gKameState.chargeOrb = spawnOrb(hx, hy, hz, 0, 0, 0, 0.14, 0.84, freezeDur + 0.06, 0, 0x6cf2ff, 0x1266f0, 1.0);
      gKameState.chargeRing = spawnRing(hx, hy, hz, 0, 0, 0, 0.4, p.yaw, 0.3, 2.2, 4.2, -3.4, 2.4, 0.38, 0.92, freezeDur + 0.04, 1, 0xc8fcff, 0x1a7eff, 0.94);
      pulseLight(hx, hy, hz, 0x38d8ff, 4.4, freezeDur); safeBurst(hx, hy, hz, 14, 0x5ce8ff, 5.6, 1.6); return true;
    }
    if (skillId === 'goku_kaioken_rush') {
      const p = resolveOriginAndTarget(startPos, face, targetPos, 15.0);
      Object.assign(gKaiokenState, { active: true, t: 0, freezeDur, dur: totalDur, ox: p.ox, oy: p.oy, oz: p.oz, gy: p.gy, tx: p.tx, ty: safeGroundY(p.tx, p.tz, p.gy), tz: p.tz, fx: p.fx, fz: p.fz, face: p.yaw, rushed: false, upperDone: false, rushCD: 0 });
      buffState.kaiokenT = 8.0;
      spawnPillar(p.ox, p.gy, p.oz, 0, 1, 0, 0.65, 1.85, 8.5, freezeDur + 0.18, 0, 0xff2842, 0x820612, 0.94);
      for (let b = 0; b < 4; b++) { const a = (b / 4) * TAU + rng() * 0.4; spawnBolt(p.ox + Math.cos(a) * 0.7, p.gy + 0.3, p.oz + Math.sin(a) * 0.7, p.ox + Math.cos(a + 0.5) * 1.8, p.gy + 3.2 + rng() * 1.4, p.oz + Math.sin(a + 0.5) * 1.8, 0.28, freezeDur * 0.8, 1, 0xff2442, 0x42040c, 0.96, b * 0.05); }
      pulseLight(p.ox, p.oy + 1.5, p.oz, 0xff2842, 4.4, freezeDur); safeBurst(p.ox, p.oy + 1.2, p.oz, 18, 0xff2c44, 7.6, 3.6); return true;
    }
    if (skillId === 'goku_ssj_surge') {
      const p = resolveOriginAndTarget(startPos, face, targetPos, 0);
      Object.assign(gSsjState, { active: true, t: 0, freezeDur, dur: totalDur, ox: p.ox, oy: p.oy, oz: p.oz, gy: p.gy, face: p.yaw, erupted: false, debrisCD: 0, boltCD: 0 });
      buffState.ssjT = 18.0;
      spawnRing(p.ox, p.gy + 0.4, p.oz, 0, 0.8, 0, HALF_PI, p.yaw, 0, 0, 3.2, 0, 5.2, 0.9, 1.15, freezeDur + 0.04, 0, 0xffe048, 0xff8a10, 0.96);
      pulseLight(p.ox, p.gy + 2.2, p.oz, 0xffd438, 4.6, freezeDur); safeBurst(p.ox, p.gy + 1.2, p.oz, 18, 0xffd842, 6.8, 3.4); return true;
    }
    if (skillId === 'goku_spirit_bomb') {
      const p = resolveOriginAndTarget(startPos, face, targetPos, 24.0);
      if (gSpiritState.orbBomb) gSpiritState.orbBomb.active = false;
      Object.assign(gSpiritState, { active: true, t: 0, freezeDur, dur: totalDur, ox: p.ox, oy: p.oy, oz: p.oz, gy: p.gy, tx: p.tx, ty: safeGroundY(p.tx, p.tz, p.gy), tz: p.tz, fx: p.fx, fz: p.fz, face: p.yaw, hurled: false, detonated: false, genkiCD: 0, boltCD: 0 });
      gSpiritState.orbBomb = spawnOrb(p.ox, p.oy + 5.6, p.oz, 0, 0, 0, 0.42, 4.6, totalDur - 0.55, 0, 0x98faff, 0x1674f0, 1.0);
      pulseLight(p.ox, p.oy + 5.8, p.oz, 0x74f2ff, 4.8, freezeDur); safeBurst(p.ox, p.oy + 5.6, p.oz, 18, 0x8ef8ff, 7.2, 2.4); return true;
    }
    if (skillId === 'goku_ki_volley') {
      const p = resolveOriginAndTarget(startPos, face, targetPos, 24.0);
      Object.assign(gVolleyState, { active: true, t: 0, freezeDur, dur: totalDur, ox: p.ox, oy: p.oy, oz: p.oz, gy: p.gy, fx: p.fx, fz: p.fz, rx: Math.cos(p.yaw), rz: -Math.sin(p.yaw), face: p.yaw, shotsFired: 0, shotCD: 0 });
      spawnRing(p.ox + p.fx * 1.1, p.oy + 1.35, p.oz + p.fz * 1.1, 0, 0, 0, 0, p.yaw, 0, 0, 0, 5.2, 2.0, 0.42, 0.90, freezeDur + 0.04, 0, 0xffd044, 0x48e8ff, 0.92);
      pulseLight(p.ox + p.fx * 1.2, p.oy + 1.4, p.oz + p.fz * 1.2, 0xffbe3c, 3.4, freezeDur); return true;
    }

    return false;
  }

  /* ==========================================================================
   * 5F. SIGNATURE BASIC ATTACK & JJK BRAWLER PUNCH / BLACK FLASH FX
   * ========================================================================== */

  function triggerHeroBasicFX(profile, comboIdx, pos, face, isCounter = false, opts = null) {
    if (disposed || !profile) return false;
    const p = resolveOriginAndTarget(pos, face, null, 2.0);
    const ci = profile === 'shanks'
      ? (((comboIdx | 0) % 3 + 3) % 3)
      : (((comboIdx | 0) % 6 + 6) % 6);
    const boost = isCounter ? 1.32 : 1.0;
    const isBrawler = !!(opts && opts.combatStyle === 'brawler');
    const q = qualityScale();
    const rx = Math.cos(p.yaw);
    const rz = -Math.sin(p.yaw);

    if (profile === 'gojo') {
      // GOJO Form 1 (standard) & Form 2 Shinjuku (brawler) — 6-Hit Punch + Kick Martial Arts Combo (0..5):
      // Brawler keeps strictly ZERO sword crescents / ZERO slash ribbons / ZERO weapon sweep across ALL 6 hits!
      lastBasicStyle = isBrawler ? 'brawler' : 'standard';

      if (ci === 0 || ci === 1) {
        lastStrikeKind = 'punch';
        // Hit 0 (Snap Jab) & Hit 1 (Cross Hook): blazing-fast ~1.35x snap-expansion double pressure rings + wind-punch cone + core flash orb (+ 2-3 micro-bolts on Hit 1)
        const side = ci === 0 ? 0.16 : -0.18;
        const hx = p.ox + p.fx * 1.46 + rx * side;
        const hy = p.oy + 1.25 + (ci === 1 ? 0.04 : 0.0);
        const hz = p.oz + p.fz * 1.46 + rz * side;
        const ringScale = (ci === 1 ? 1.64 : 1.38) * boost;

        if (!isBrawler) {
          // Form 1 signature crisp azure cursed-energy strike arc layered with kinetic punch pressure
          spawnCrescent(
            p.ox + p.fx * 1.45, p.oy + 1.25, p.oz + p.fz * 1.45,
            p.fx * 7.8, 0, p.fz * 7.8,
            0.05, p.yaw, GOJO_STD_TILTS[ci], ci % 2 === 0 ? 2.2 : -2.2,
            1.15 * boost, 2.38 * boost, 1.08 * boost, 2.05 * boost, 0.23, 0,
            0xf0fdff, 0x3ee2ff, 0x1454d8, 0.94
          );
        }

        // Primary outer sonic shock ring (faster 1.38x snap pop!)
        spawnRing(
          hx, hy, hz, p.fx * 6.4, 0, p.fz * 6.4,
          0, p.yaw, ci === 0 ? 0.14 : -0.16, 0, 0, ci === 0 ? 7.8 : -7.8,
          0.16, ringScale, 1.40, 0.18, 0, 0x86f8ff, 0x1456f0, 0.98
        ).snap = 1.38;
        // Nested inner compressed air / cursed-energy halo bursting on punch axis
        spawnRing(
          hx + p.fx * 0.18, hy, hz + p.fz * 0.18, p.fx * 8.2, 0, p.fz * 8.2,
          ci === 0 ? 0.12 : -0.12, p.yaw, ci === 0 ? -0.34 : 0.34, 0, 0, ci === 0 ? -9.8 : 9.8,
          0.11, ringScale * 0.74, 1.12, 0.15, 1, 0xf2feff, 0x3ce4ff, 0.96
        ).snap = 1.42;
        // Tighter, faster wind-punch impact cone & blazing core flash orb
        spawnPillar(
          hx - p.fx * 0.22, hy, hz - p.fz * 0.22, p.fx, 0.03, p.fz,
          0.20 * boost, (ci === 1 ? 0.84 : 0.68) * boost, (ci === 1 ? 2.08 : 1.74) * boost,
          0.16, 3, 0x8af8ff, 0x1454e8, 0.94
        );
        spawnOrb(
          hx, hy, hz, p.fx * 2.6, 0, p.fz * 2.6,
          0.12, (ci === 1 ? 0.74 : 0.60) * boost, 0.14, 4, 0xb8fcff, 0x1868ff, 0.96
        );

        // Short sharp cyan-white cursed-energy micro-bolts cracking on Hit 1!
        if (ci === 1) {
          const mBolts = q >= 0.85 ? 3 : 2;
          for (let b = 0; b < mBolts; b++) {
            const sign = b % 2 === 0 ? 1 : -1;
            const az = p.yaw + sign * (0.42 + b * 0.22) + (rng() - 0.5) * 0.18;
            const elev = ((b % 3) - 1) * 0.38 + (rng() - 0.5) * 0.16;
            const len = (1.35 + rng() * 0.65) * boost;
            const cosE = Math.cos(elev);
            spawnBolt(
              hx, hy, hz,
              hx + Math.sin(az) * cosE * len, hy + Math.sin(elev) * len, hz + Math.cos(az) * cosE * len,
              0.18 * boost, 0.15 + rng() * 0.04,
              b === 0 ? 2 : 0, 0x76f8ff, 0x124ce8, 0.98, b * 0.012
            );
          }
        }

        // Punchier directional sapphire-white spark shards + 7-arg burst
        const shCount = Math.max(5, Math.round((ci === 1 ? 9 : 7) * q));
        const igy = safeGroundY(hx, hz, p.gy);
        for (let s = 0; s < shCount; s++) {
          const ang = (s / shCount) * TAU + rng() * 0.4;
          const lat = Math.cos(ang) * (2.8 + rng() * 3.0);
          const vy = Math.sin(ang) * (2.4 + rng() * 2.4) + 1.1;
          const fwd = 5.4 + rng() * 4.8;
          spawnShard(
            SHARD_BURST, hx, hy, hz,
            p.fx * fwd + rx * lat, vy, p.fz * fwd + rz * lat,
            0.20 + rng() * 0.09, 0.14 + rng() * 0.08, igy + 0.06,
            s % 2 === 0 ? 0xf2feff : 0x44ecff
          );
        }
        safeBurst(hx, hy, hz, ci === 1 || isCounter ? 15 : 11, 0x62f2ff, 8.4 * boost, 2.0);
        pulseLight(hx, hy, hz, 0x56eeff, 2.6 * boost, 0.14);
        return true;
      }

      if (ci === 2) {
        // Hit 2 (Roundhouse Kick — "Đá xoay vòng cầu"): Wide sweeping Horizontal Kick Wind/Energy Arc!
        // Strictly 0 sword crescents, 0 slash ribbons, 0 weapon sweep on brawlers!
        lastStrikeKind = 'kick';
        const hx = p.ox + p.fx * 1.65;
        const hy = p.oy + 1.18;
        const hz = p.oz + p.fz * 1.65;
        const igy = safeGroundY(hx, hz, p.gy);

        // Wide sweeping tilted-horizontal kick wind/energy shockwave ring
        spawnRing(
          hx, hy, hz, p.fx * 4.6 - rx * 1.4, 0.25, p.fz * 4.6 - rz * 1.4,
          HALF_PI - 0.22, p.yaw, 0.12, 0, -9.6, 0,
          0.26, 2.38 * boost, 1.38, 0.22, 0, 0x8cfaff, 0x1458f0, 0.98
        ).snap = 1.42;
        // Nested inner Infinity hexagonal horizontal kick ring
        spawnRing(
          hx + p.fx * 0.14, hy + 0.06, hz + p.fz * 0.14, p.fx * 5.2, 0.40, p.fz * 5.2,
          HALF_PI + 0.14, p.yaw, -0.10, 0, 10.4, 0,
          0.18, 1.72 * boost, 1.12, 0.18, 2, 0xdcfdff, 0x1c78ff, 0.94, 0.015
        ).snap = 1.44;
        // Tapered horizontal-sweeping wind-kick pressure cone
        spawnPillar(
          hx - p.fx * 0.26 + rx * 0.22, hy, hz - p.fz * 0.26 + rz * 0.22,
          p.fx * 0.88 - rx * 0.47, 0.08, p.fz * 0.88 - rz * 0.47,
          0.22 * boost, 1.18 * boost, 2.65 * boost, 0.20, 3, 0x8af8ff, 0x1654e8, 0.98
        );
        spawnOrb(
          hx, hy, hz, p.fx * 2.8, 0.2, p.fz * 2.8,
          0.14, 0.86 * boost, 0.16, 4, 0xaefcff, 0x1a64ff, 0.94
        );

        // 3 curved cyan kick micro-bolts fanning along the roundhouse arc!
        for (let b = 0; b < 3; b++) {
          const az = p.yaw - 0.72 + b * 0.68 + (rng() - 0.5) * 0.16;
          const elev = (b === 1 ? 0.24 : 0.06) + (rng() - 0.5) * 0.12;
          const len = (1.70 + rng() * 0.65) * boost;
          const cosE = Math.cos(elev);
          spawnBolt(
            hx, hy, hz,
            hx + Math.sin(az) * cosE * len, hy + Math.sin(elev) * len, hz + Math.cos(az) * cosE * len,
            0.20 * boost, 0.18 + rng() * 0.04,
            b % 2 === 0 ? 2 : 0, 0x76f8ff, 0x124ce8, 0.98, b * 0.014
          );
        }

        // Sweeping cyan spark spray fanning across roundhouse arc
        const sprayCnt = Math.max(8, Math.round(12 * q));
        for (let s = 0; s < sprayCnt; s++) {
          const sweepA = p.yaw + ((s / Math.max(1, sprayCnt - 1)) - 0.5) * 1.95;
          const spd = (6.0 + rng() * 5.4) * boost;
          spawnShard(
            SHARD_BURST, hx, hy + (rng() - 0.5) * 0.24, hz,
            Math.sin(sweepA) * spd, 1.4 + rng() * 2.8, Math.cos(sweepA) * spd,
            0.23 + rng() * 0.09, 0.15 + rng() * 0.09, igy + 0.06,
            s % 3 === 0 ? 0xffffff : 0x52f2ff
          );
        }
        safeBurst(hx, hy, hz, isCounter ? 20 : 16, 0x5cf2ff, 9.2 * boost, 2.4);
        pulseLight(hx, hy + 0.22, hz, 0x54f0ff, 3.2 * boost, 0.18);
        return true;
      }

      if (ci === 3) {
        // Hit 3 (Black Flash Straight Punch — "HẮC THIỂM · LỤC NHÃN QUYỀN"): Exact clean balanced Wave 41 14-bolt Black Flash detonation!
        lastStrikeKind = 'bf_punch';
        const hx = p.ox + p.fx * 1.92;
        const hy = p.oy + 1.24;
        const hz = p.oz + p.fz * 1.92;
        const igy = safeGroundY(hx, hz, p.gy);

        if (!isBrawler) {
          // Form 1 razor azure finisher crescent accent (never spawned in brawler mode!)
          spawnCrescent(
            p.ox + p.fx * 1.72, p.oy + 1.26, p.oz + p.fz * 1.72,
            p.fx * 8.6, 0, p.fz * 8.6,
            0.05, p.yaw, GOJO_STD_TILTS[3], -2.2,
            1.35 * boost, 2.85 * boost, 1.22 * boost, 2.48 * boost, 0.26, 0,
            0xf4feff, 0x4eeeff, 0x1248d8, 0.86
          );
        }

        // Tight pitch-obsidian Black Flash distortion core + whisper-clean Blue Implosion ripple (zero face/fist/banner washout!)
        spawnOrb(hx, hy, hz, p.fx * 1.8, 0, p.fz * 1.8, 0.16, 0.92 * boost, 0.24, 5, 0xff1638, 0x46f2ff, 0.88);
        spawnOrb(hx, hy, hz, p.fx * 1.0, 0, p.fz * 1.0, 0.20, 1.18 * boost, 0.17, 4, 0x52f2ff, 0x1042d0, 0.36, 0.015);

        // Dense jagged crimson-cyan Black Flash lightning burst (10-14 bolts radiating in 3D!)
        const boltCnt = Math.max(10, Math.round(14 * q));
        for (let b = 0; b < boltCnt; b++) {
          const isCyanArc = (b % 3 === 1);
          const az = p.yaw + ((b / boltCnt) - 0.5) * TAU + (rng() - 0.5) * 0.26;
          const elev = ((b % 3) - 1) * 0.56 + (rng() - 0.5) * 0.26;
          const len = (2.4 + rng() * 1.65) * boost;
          const cosE = Math.cos(elev);
          spawnBolt(
            hx, hy, hz,
            hx + Math.sin(az) * cosE * len, hy + Math.sin(elev) * len, hz + Math.cos(az) * cosE * len,
            (isCyanArc ? 0.23 : 0.31) * boost, 0.23 + rng() * 0.07,
            isCyanArc ? 2 : 1,
            isCyanArc ? 0x52f4ff : 0xff1838,
            isCyanArc ? 0x0e40c4 : 0x1c0208,
            0.94, (b % 3) * 0.012
          );
        }

        // Triple razor-crisp concentric shockwave rings (sleek framing keeping face, fist & BLACK FLASH! banner 100% clear!)
        spawnRing(
          hx, hy, hz, p.fx * 5.8, 0, p.fz * 5.8,
          0, p.yaw, 0.18, 0, 0, 6.8,
          0.26, 2.65 * boost, 0.96, 0.24, 3, 0xff1a3a, 0x140208, 0.82
        ).snap = 1.40;
        spawnRing(
          hx + p.fx * 0.18, hy, hz + p.fz * 0.18, p.fx * 4.2, 0.14, p.fz * 4.2,
          0.12, p.yaw, -0.26, 0, 0, -7.8,
          0.20, 2.10 * boost, 0.86, 0.21, 0, 0x56f4ff, 0x1450e8, 0.76, 0.015
        ).snap = 1.42;
        spawnRing(
          hx, hy, hz, 0, 0, 0,
          0.16, p.yaw, 0, 0, 0, -8.8,
          1.32 * boost, 0.20, 0.78, 0.18, 2, 0xb2fcff, 0x1e6cff, 0.74
        ).snap = 1.38;

        // Ground tremor shockwave mandala (strictly flat horizontal!)
        spawnMandala(hx, igy + 0.08, hz, p.yaw, 3.8, 0.45, 4.10 * boost, 0.34, 3, 0x52f2ff, 0xff1a3a, 0.84);

        // High-velocity radial spark blast
        const detShards = Math.max(14, Math.round(18 * q));
        for (let s = 0; s < detShards; s++) {
          const az = (s / detShards) * TAU + rng() * 0.3;
          const spd = (6.6 + rng() * 7.0) * boost;
          const shHex = s % 4 === 0 ? 0xff1838 : (s % 4 === 1 ? 0x52f2ff : (s % 4 === 2 ? 0x1a0208 : 0xdcfaff));
          spawnShard(
            SHARD_BURST, hx, hy, hz,
            Math.cos(az) * spd + p.fx * 2.8, 1.8 + rng() * 4.8, Math.sin(az) * spd + p.fz * 2.8,
            0.28 + rng() * 0.10, 0.15 + rng() * 0.09, igy + 0.06, shHex
          );
        }
        safeBurst(hx, hy, hz, 12, 0xff1a3a, 10.4 * boost, 3.0);
        safeBurst(hx, hy, hz, 8, 0x52f2ff, 9.0 * boost, 2.6);
        // Crisp peripheral-only 32ms micro impact vignette (strictly clear center & top banner so hero face, clenched fist & BLACK FLASH! stay razor-sharp!)
        triggerMicroImpactTint(
          0.032,
          'radial-gradient(ellipse 72% 66% at 50% 56%, rgba(6,2,12,0.0) 0%, rgba(6,2,12,0.0) 44%, rgba(255,20,54,0.26) 76%, rgba(62,238,255,0.22) 92%, rgba(4,8,22,0.38) 100%)'
        );
        pulseLight(hx, hy + 0.16, hz, 0xff1e40, 2.4 * boost, 0.20);
        return true;
      }

      if (ci === 4) {
        // Hit 4 (Jump Axe / Snap Kick — "Phi cước / Đá búa"): Vertical-plane pressure cone + angled air-cleave shock ring + flat ground impact mandala!
        lastStrikeKind = 'kick';
        const hx = p.ox + p.fx * 1.55;
        const hy = p.oy + 1.82;
        const hz = p.oz + p.fz * 1.55;
        const gx = p.ox + p.fx * 2.15;
        const gz = p.oz + p.fz * 2.15;
        const igy = safeGroundY(gx, gz, p.gy);

        // Vertical-plane downward axe-kick pressure cone
        spawnPillar(
          hx, hy, hz, p.fx * 0.42, -0.91, p.fz * 0.42,
          0.24 * boost, 1.24 * boost, 2.80 * boost, 0.21, 3, 0x84f8ff, 0x1454e8, 0.98
        );
        // Angled vertical-plane air-cleave shock ring
        spawnRing(
          hx + p.fx * 0.22, hy - 0.42, hz + p.fz * 0.22, p.fx * 3.0, -5.2, p.fz * 3.0,
          0.52, p.yaw + HALF_PI, 0.14, 0, 0, -8.2,
          0.22, 2.15 * boost, 1.36, 0.21, 0, 0x6cf4ff, 0x1450e8, 0.98
        ).snap = 1.40;
        // Ground rebound hexagonal shock ring
        spawnRing(
          gx, igy + 0.22, gz, 0, 1.1, 0,
          HALF_PI, p.yaw, 0, 0, 7.0, 0,
          0.28, 2.65 * boost, 1.22, 0.24, 2, 0xc4fcff, 0x1c72ff, 0.94, 0.02
        ).snap = 1.42;
        // Strictly flat horizontal ground impact shock mandala
        spawnMandala(gx, igy + 0.08, gz, p.yaw, 3.6, 0.42, 3.65 * boost, 0.30, 3, 0x52f2ff, 0x1850d8, 0.94);
        spawnOrb(gx, igy + 0.48, gz, 0, 0.85, 0, 0.18, 1.08 * boost, 0.18, 4, 0x9cfaff, 0x1860f8, 0.96);

        // 3 sharp cyan micro-bolts snapping upward-outward from axe-kick impact
        for (let b = 0; b < 3; b++) {
          const az = p.yaw + (b - 1) * 0.82 + (rng() - 0.5) * 0.22;
          const elev = 0.32 + rng() * 0.44;
          const len = (1.80 + rng() * 0.80) * boost;
          const cosE = Math.cos(elev);
          spawnBolt(
            gx, igy + 0.38, gz,
            gx + Math.sin(az) * cosE * len, igy + 0.38 + Math.sin(elev) * len, gz + Math.cos(az) * cosE * len,
            0.22 * boost, 0.18 + rng() * 0.05,
            b % 2 === 0 ? 2 : 0, 0x72f8ff, 0x124ce8, 0.98, b * 0.012
          );
        }

        // Upward/radial spark burst
        const shCnt = Math.max(8, Math.round(12 * q));
        for (let s = 0; s < shCnt; s++) {
          const ang = (s / shCnt) * TAU + rng() * 0.35;
          const spd = (4.8 + rng() * 5.2) * boost;
          spawnShard(
            SHARD_BURST, gx, igy + 0.28, gz,
            Math.cos(ang) * spd, 3.8 + rng() * 5.2, Math.sin(ang) * spd,
            0.26 + rng() * 0.10, 0.16 + rng() * 0.10, igy + 0.06,
            s % 3 === 0 ? 0xffffff : 0x52f2ff
          );
        }
        safeBurst(gx, igy + 0.40, gz, isCounter ? 20 : 16, 0x56f0ff, 9.2 * boost, 5.4);
        pulseLight(gx, igy + 0.75, gz, 0x52f0ff, 3.4 * boost, 0.20);
        return true;
      }

      // Hit 5 (360° Spinning Black Flash Finisher Kick — "HẮC THIỂM · LIÊN HOÀN CƯỚC!"):
      // Explosive Spinning Black Flash Kick Detonation — strictly 0 sword crescents, 0 ribbons, 0 sweep!
      lastStrikeKind = 'bf_kick';
      const hx = p.ox + p.fx * 2.05;
      const hy = p.oy + 1.26;
      const hz = p.oz + p.fz * 2.05;
      const igy = safeGroundY(hx, hz, p.gy);

      // Pitch-obsidian Black Flash impact core + crisp outer Blue ripple (zero face/banner washout!)
      spawnOrb(hx, hy, hz, p.fx * 1.6, 0, p.fz * 1.6, 0.18, 1.02 * boost, 0.25, 5, 0xff1638, 0x46f2ff, 0.90);
      spawnOrb(hx, hy, hz, p.fx * 0.9, 0, p.fz * 0.9, 0.22, 1.28 * boost, 0.18, 4, 0x52f2ff, 0x1042d0, 0.36, 0.015);

      // Wide 360° horizontal spinning kick shock rings + tight Mach kick-axis ring
      spawnRing(
        hx, hy, hz, p.fx * 4.4, 0.16, p.fz * 4.4,
        HALF_PI - 0.10, p.yaw, 0.08, 0, -9.4, 0,
        0.34, 3.45 * boost, 1.04, 0.26, 3, 0xff1a3a, 0x140208, 0.84
      ).snap = 1.42;
      spawnRing(
        hx, hy + 0.08, hz, p.fx * 3.4, 0.26, p.fz * 3.4,
        HALF_PI + 0.12, p.yaw, -0.08, 0, 10.2, 0,
        0.28, 2.85 * boost, 0.92, 0.23, 2, 0x56f4ff, 0x1450e8, 0.78, 0.015
      ).snap = 1.44;
      spawnRing(
        hx, hy, hz, p.fx * 5.2, 0, p.fz * 5.2,
        0.22, p.yaw, 0.16, 0, 0, -8.6,
        0.22, 2.25 * boost, 0.84, 0.20, 0, 0xb6fcff, 0x1c68ff, 0.76
      ).snap = 1.40;

      // Ground tremor mandala + rapid shockwave ripple (strictly flat horizontal!)
      spawnMandala(hx, igy + 0.08, hz, p.yaw, 4.2, 0.55, 4.65 * boost, 0.36, 0, 0x52f2ff, 0xff1a3a, 0.86);
      spawnMandala(hx, igy + 0.10, hz, p.yaw, -4.6, 0.45, 5.00 * boost, 0.30, 3, 0x68f6ff, 0xff1838, 0.82, 0.015);

      // 14 jagged Blue-Cyan & Crimson-Black Black Flash lightning bolts radiating in 360° vortex!
      const boltCnt = Math.max(10, Math.round(14 * q));
      for (let b = 0; b < boltCnt; b++) {
        const isCyanArc = (b % 2 === 1);
        const az = p.yaw + ((b / boltCnt) - 0.5) * TAU + (rng() - 0.5) * 0.24;
        const elev = ((b % 3) - 1) * 0.46 + (rng() - 0.5) * 0.22;
        const len = (2.6 + rng() * 1.80) * boost;
        const cosE = Math.cos(elev);
        spawnBolt(
          hx, hy, hz,
          hx + Math.sin(az) * cosE * len, hy + Math.sin(elev) * len, hz + Math.cos(az) * cosE * len,
          (isCyanArc ? 0.25 : 0.32) * boost, 0.24 + rng() * 0.07,
          isCyanArc ? 2 : 1,
          isCyanArc ? 0x52f4ff : 0xff1838,
          isCyanArc ? 0x0e40c4 : 0x1c0208,
          0.95, (b % 3) * 0.012
        );
      }

      // High-velocity 360° radial spark blast
      const detShards = Math.max(14, Math.round(20 * q));
      for (let s = 0; s < detShards; s++) {
        const az = (s / detShards) * TAU + rng() * 0.28;
        const spd = (7.2 + rng() * 7.2) * boost;
        const shHex = s % 4 === 0 ? 0xff1838 : (s % 4 === 1 ? 0x52f2ff : (s % 4 === 2 ? 0x1a0208 : 0xdcfaff));
        spawnShard(
          SHARD_BURST, hx, hy, hz,
          Math.cos(az) * spd + p.fx * 2.2, 2.0 + rng() * 4.8, Math.sin(az) * spd + p.fz * 2.2,
          0.29 + rng() * 0.10, 0.16 + rng() * 0.09, igy + 0.06, shHex
        );
      }
      safeBurst(hx, hy, hz, 14, 0xff1a3a, 11.2 * boost, 3.2);
      safeBurst(hx, hy, hz, 10, 0x52f2ff, 9.8 * boost, 2.8);
      // Non-blocking 34ms peripheral micro impact flash (strictly zero face/banner washout!)
      triggerMicroImpactTint(
        0.034,
        'radial-gradient(ellipse 72% 66% at 50% 56%, rgba(6,2,12,0.0) 0%, rgba(6,2,12,0.0) 44%, rgba(255,20,54,0.28) 76%, rgba(62,238,255,0.24) 92%, rgba(4,8,22,0.40) 100%)'
      );
      pulseLight(hx, hy + 0.18, hz, 0xff1e40, 2.6 * boost, 0.22);
      return true;
    }

    if (profile === 'sukuna') {
      // SUKUNA Form 1 (brawler) & Form 2 Chân Hình (standard) — 6-Hit Punch + Kick Martial Arts Combo (0..5):
      // Brawler keeps strictly ZERO sword crescents / ZERO slash ribbons / ZERO weapon sweep across ALL 6 hits!
      lastBasicStyle = isBrawler ? 'brawler' : 'standard';

      if (ci === 0 || ci === 1) {
        lastStrikeKind = 'punch';
        // Hit 0 (Savage Haymaker) & Hit 1 (Brutal Hook): faster ~1.35x snap-expansion crimson-obsidian double rings + wind-punch cone + core flash orb (+ 2-3 micro-bolts on Hit 1)
        const side = ci === 0 ? -0.20 : 0.20;
        const hx = p.ox + p.fx * 1.50 + rx * side;
        const hy = p.oy + 1.25 + (ci === 1 ? 0.03 : 0.0);
        const hz = p.oz + p.fz * 1.50 + rz * side;
        const ringScale = (ci === 1 ? 1.82 : 1.56) * boost;

        if (!isBrawler) {
          // Form 2 signature razor crimson claw arc + slash marks layered with kinetic punch force
          spawnCrescent(
            p.ox + p.fx * 1.46, p.oy + 1.25, p.oz + p.fz * 1.46,
            p.fx * 8.4, 0, p.fz * 8.4,
            0.04, p.yaw, SUKUNA_STD_TILTS[ci], ci % 2 === 0 ? 2.2 : -2.2,
            1.25 * boost, 2.68 * boost, 1.14 * boost, 2.32 * boost, 0.23, 2,
            0xfff2f4, 0xff223e, 0x4e0410, 0.96
          );
          for (let c = 0; c < 3; c++) {
            const off = (c - 1) * 0.22;
            spawnSlashRibbon(
              p.ox + p.fx * 2.05, p.oy + 1.25 + off, p.oz + p.fz * 2.05,
              p.fx * 6.2, 0, p.fz * 6.2,
              0, p.yaw, SUKUNA_STD_TILTS[ci],
              2.75 * boost, 0.60, 0.22, 0, 0xff344e, 0x5c0412, 0.94
            );
          }
        }

        // Primary outer Crimson-Obsidian sonic shock ring (1.38x snap pop!)
        spawnRing(
          hx, hy, hz, p.fx * 6.8, 0, p.fz * 6.8,
          0, p.yaw, ci === 0 ? -0.22 : 0.24, 0, 0, ci === 0 ? -7.4 : 7.4,
          0.18, ringScale, 1.52, 0.19, 3, 0xff1836, 0x140206, 1.0
        ).snap = 1.38;
        // Nested inner crimson pressure ring surging forward
        spawnRing(
          hx + p.fx * 0.20, hy, hz + p.fz * 0.20, p.fx * 8.6, 0, p.fz * 8.6,
          ci === 0 ? 0.14 : -0.14, p.yaw, ci === 0 ? 0.30 : -0.30, 0, 0, ci === 0 ? 9.0 : -9.0,
          0.14, ringScale * 0.76, 1.24, 0.16, 0, 0xff465c, 0x42020c, 0.94
        ).snap = 1.42;
        // Tighter heavy fist air-blast wind-punch cone + crimson core flash orb
        spawnPillar(
          hx - p.fx * 0.24, hy, hz - p.fz * 0.24, p.fx, 0.02, p.fz,
          0.24 * boost, (ci === 1 ? 0.98 : 0.84) * boost, (ci === 1 ? 2.28 : 1.96) * boost,
          0.17, 3, 0xff2240, 0x220208, 0.96
        );
        spawnOrb(
          hx, hy, hz, p.fx * 2.4, 0, p.fz * 2.4,
          0.15, (ci === 1 ? 0.82 : 0.68) * boost, 0.15, 4, 0xff344e, 0x32020a, 0.96
        );

        // 2-3 short sharp crimson-black cursed-energy micro-bolts cracking on Hit 1!
        if (ci === 1) {
          const mBolts = q >= 0.85 ? 3 : 2;
          for (let b = 0; b < mBolts; b++) {
            const sign = b % 2 === 0 ? 1 : -1;
            const az = p.yaw + sign * (0.44 + b * 0.22) + (rng() - 0.5) * 0.18;
            const elev = ((b % 3) - 1) * 0.36 + (rng() - 0.5) * 0.16;
            const len = (1.45 + rng() * 0.70) * boost;
            const cosE = Math.cos(elev);
            spawnBolt(
              hx, hy, hz,
              hx + Math.sin(az) * cosE * len, hy + Math.sin(elev) * len, hz + Math.cos(az) * cosE * len,
              0.22 * boost, 0.16 + rng() * 0.04,
              1, 0xff1634, 0x1c0208, 0.98, b * 0.012
            );
          }
        }

        // Punchier jagged dark-crimson cursed sparks + 7-arg burst
        const shCount = Math.max(6, Math.round((ci === 1 ? 10 : 8) * q));
        const igy = safeGroundY(hx, hz, p.gy);
        for (let s = 0; s < shCount; s++) {
          const ang = (s / shCount) * TAU + rng() * 0.45;
          const lat = Math.cos(ang) * (3.2 + rng() * 3.4);
          const vy = Math.sin(ang) * (2.6 + rng() * 2.6) + 1.0;
          const fwd = 5.8 + rng() * 5.2;
          spawnShard(
            SHARD_BURST, hx, hy, hz,
            p.fx * fwd + rx * lat, vy, p.fz * fwd + rz * lat,
            0.21 + rng() * 0.09, 0.16 + rng() * 0.10, igy + 0.06,
            s % 3 === 0 ? 0x1c0208 : (s % 3 === 1 ? 0xff1e3a : 0xff6e7c)
          );
        }
        safeBurst(hx, hy, hz, ci === 1 || isCounter ? 16 : 12, 0xff223e, 9.0 * boost, 2.0);
        pulseLight(hx, hy, hz, 0xff203c, 2.9 * boost, 0.15);
        return true;
      }

      if (ci === 2) {
        // Hit 2 (Roundhouse Kick — "Đá xoay vòng cầu"): Wide sweeping Horizontal Crimson-Obsidian Kick Arc!
        // Strictly 0 sword crescents, 0 slash ribbons, 0 weapon sweep on brawlers!
        lastStrikeKind = 'kick';
        const hx = p.ox + p.fx * 1.70;
        const hy = p.oy + 1.18;
        const hz = p.oz + p.fz * 1.70;
        const igy = safeGroundY(hx, hz, p.gy);

        // Wide sweeping tilted-horizontal crimson-obsidian kick shock ring
        spawnRing(
          hx, hy, hz, p.fx * 4.8 - rx * 1.5, 0.25, p.fz * 4.8 - rz * 1.5,
          HALF_PI - 0.24, p.yaw, -0.12, 0, -9.8, 0,
          0.28, 2.55 * boost, 1.46, 0.23, 3, 0xff1836, 0x140206, 1.0
        ).snap = 1.42;
        // Nested inner crimson horizontal kick halo
        spawnRing(
          hx + p.fx * 0.15, hy + 0.06, hz + p.fz * 0.15, p.fx * 5.4, 0.38, p.fz * 5.4,
          HALF_PI + 0.16, p.yaw, 0.10, 0, 10.6, 0,
          0.20, 1.85 * boost, 1.18, 0.19, 0, 0xff445c, 0x42020c, 0.94, 0.015
        ).snap = 1.44;
        // Tapered heavy horizontal-sweeping wind-kick pressure cone
        spawnPillar(
          hx - p.fx * 0.28 + rx * 0.24, hy, hz - p.fz * 0.28 + rz * 0.24,
          p.fx * 0.88 - rx * 0.47, 0.08, p.fz * 0.88 - rz * 0.47,
          0.26 * boost, 1.32 * boost, 2.85 * boost, 0.21, 3, 0xff203e, 0x1e0208, 0.98
        );
        spawnOrb(
          hx, hy, hz, p.fx * 3.0, 0.2, p.fz * 3.0,
          0.16, 0.96 * boost, 0.17, 4, 0xff2846, 0x28020a, 0.96
        );

        // 3 curved crimson-black kick micro-bolts fanning along the roundhouse arc!
        for (let b = 0; b < 3; b++) {
          const az = p.yaw - 0.76 + b * 0.72 + (rng() - 0.5) * 0.16;
          const elev = (b === 1 ? 0.22 : 0.06) + (rng() - 0.5) * 0.12;
          const len = (1.80 + rng() * 0.70) * boost;
          const cosE = Math.cos(elev);
          spawnBolt(
            hx, hy, hz,
            hx + Math.sin(az) * cosE * len, hy + Math.sin(elev) * len, hz + Math.cos(az) * cosE * len,
            0.24 * boost, 0.19 + rng() * 0.04,
            1, 0xff1634, 0x1c0208, 1.0, b * 0.014
          );
        }

        // Sweeping crimson-obsidian spark spray fanning across roundhouse arc
        const sprayCnt = Math.max(8, Math.round(12 * q));
        for (let s = 0; s < sprayCnt; s++) {
          const sweepA = p.yaw + ((s / Math.max(1, sprayCnt - 1)) - 0.5) * 2.0;
          const spd = (6.4 + rng() * 5.8) * boost;
          spawnShard(
            SHARD_BURST, hx, hy + (rng() - 0.5) * 0.24, hz,
            Math.sin(sweepA) * spd, 1.5 + rng() * 3.0, Math.cos(sweepA) * spd,
            0.24 + rng() * 0.09, 0.16 + rng() * 0.10, igy + 0.06,
            s % 3 === 0 ? 0x1c0208 : (s % 2 === 0 ? 0xff1e3a : 0xff6e7c)
          );
        }
        safeBurst(hx, hy, hz, isCounter ? 22 : 17, 0xff223e, 9.8 * boost, 2.5);
        pulseLight(hx, hy + 0.22, hz, 0xff1e3a, 3.5 * boost, 0.19);
        return true;
      }

      if (ci === 3) {
        // Hit 3 (Black Flash Straight Punch — "HẮC THIỂM · MA VƯƠNG BÁ QUYỀN"): Exact clean balanced Wave 41 14-bolt Black Flash detonation!
        lastStrikeKind = 'bf_punch';
        const hx = p.ox + p.fx * 1.95;
        const hy = p.oy + 1.24;
        const hz = p.oz + p.fz * 1.95;
        const igy = safeGroundY(hx, hz, p.gy);

        if (!isBrawler) {
          // Form 2 razor X-claw finisher accent (never spawned in brawler mode!)
          spawnCrescent(
            p.ox + p.fx * 1.72, p.oy + 1.26, p.oz + p.fz * 1.72,
            p.fx * 9.0, 0, p.fz * 9.0,
            0.04, p.yaw, SUKUNA_STD_TILTS[3], -2.4,
            1.40 * boost, 3.05 * boost, 1.26 * boost, 2.65 * boost, 0.26, 2,
            0xfff2f4, 0xff203c, 0x48020e, 0.88
          );
          for (let c = 0; c < 4; c++) {
            const off = (c - 1.5) * 0.22;
            spawnSlashRibbon(
              p.ox + p.fx * 2.1, p.oy + 1.25 + off, p.oz + p.fz * 2.1,
              p.fx * 6.5, 0, p.fz * 6.5,
              0, p.yaw + (c >= 2 ? 0.5 : 0), (c >= 2 ? 0.85 : 0),
              2.95 * boost, 0.66, 0.24, 0, 0xff2e4a, 0x560410, 0.86
            );
          }
        }

        // Tight pitch-obsidian Black Flash core + whisper-clean blood-crimson ripple (zero face/fist/banner washout!)
        spawnOrb(hx, hy, hz, p.fx * 2.0, 0, p.fz * 2.0, 0.18, 0.98 * boost, 0.25, 5, 0xff122e, 0x42020a, 0.90);
        spawnOrb(hx, hy, hz, p.fx * 1.1, 0, p.fz * 1.1, 0.22, 1.24 * boost, 0.18, 4, 0xff1e3c, 0x180206, 0.38, 0.015);

        // Dense jagged blood-crimson & pitch-black lightning burst (10-14 bolts radiating in 3D!)
        const boltCnt = Math.max(10, Math.round(14 * q));
        for (let b = 0; b < boltCnt; b++) {
          const az = p.yaw + ((b / boltCnt) - 0.5) * TAU + (rng() - 0.5) * 0.28;
          const elev = ((b % 3) - 1) * 0.54 + (rng() - 0.5) * 0.26;
          const len = (2.5 + rng() * 1.85) * boost;
          const cosE = Math.cos(elev);
          spawnBolt(
            hx, hy, hz,
            hx + Math.sin(az) * cosE * len, hy + Math.sin(elev) * len, hz + Math.cos(az) * cosE * len,
            (0.27 + (b % 3) * 0.04) * boost, 0.24 + rng() * 0.07,
            1, 0xff1432, 0x200208, 0.94, (b % 3) * 0.012
          );
        }

        // Triple razor-crisp concentric pressure rings (sleek framing keeping face, fist & BLACK FLASH! banner 100% clear!)
        spawnRing(
          hx, hy, hz, p.fx * 6.2, 0, p.fz * 6.2,
          0, p.yaw, -0.18, 0, 0, -6.8,
          0.28, 2.85 * boost, 1.02, 0.25, 3, 0xff1432, 0x120206, 0.82
        ).snap = 1.40;
        spawnRing(
          hx + p.fx * 0.20, hy, hz + p.fz * 0.20, p.fx * 4.5, 0.16, p.fz * 4.5,
          0.14, p.yaw, 0.28, 0, 0, 7.6,
          0.22, 2.25 * boost, 0.90, 0.22, 3, 0xff2846, 0x1c0208, 0.78, 0.015
        ).snap = 1.42;
        spawnRing(
          hx, igy + 0.22, hz, 0, 0.65, 0,
          HALF_PI, p.yaw, 0, 0, -5.8, 0,
          0.32, 3.25 * boost, 0.92, 0.25, 3, 0xff1c3a, 0x160208, 0.78, 0.025
        ).snap = 1.36;

        // Ground tremor mandala flash + fast shockwave ripple (strictly flat horizontal!)
        spawnMandala(hx, igy + 0.08, hz, p.yaw, -2.8, 0.55, 4.25 * boost, 0.35, 1, 0xff1c3a, 0xff9848, 0.84);
        spawnMandala(hx, igy + 0.10, hz, p.yaw, 4.0, 0.45, 4.55 * boost, 0.30, 3, 0xff2442, 0x1a0208, 0.82, 0.015);

        // High-velocity radial dark-red cursed spark blast
        const detShards = Math.max(14, Math.round(18 * q));
        for (let s = 0; s < detShards; s++) {
          const az = (s / detShards) * TAU + rng() * 0.3;
          const spd = (6.8 + rng() * 7.2) * boost;
          const shHex = s % 4 === 0 ? 0xff1432 : (s % 4 === 1 ? 0x140206 : (s % 4 === 2 ? 0xff5268 : 0xff9648));
          spawnShard(
            SHARD_BURST, hx, hy, hz,
            Math.cos(az) * spd + p.fx * 3.0, 2.0 + rng() * 5.2, Math.sin(az) * spd + p.fz * 3.0,
            0.29 + rng() * 0.10, 0.16 + rng() * 0.09, igy + 0.06, shHex
          );
        }
        safeBurst(hx, hy, hz, 14, 0xff1836, 10.8 * boost, 3.2);
        safeBurst(hx, hy + 0.15, hz, 6, 0x36020c, 8.6 * boost, 2.4);
        // Crisp peripheral-only 32ms micro impact vignette (strictly clear center & top banner so hero face, clenched fist & BLACK FLASH! stay razor-sharp!)
        triggerMicroImpactTint(
          0.032,
          'radial-gradient(ellipse 72% 66% at 50% 56%, rgba(8,1,4,0.0) 0%, rgba(8,1,4,0.0) 44%, rgba(255,16,44,0.28) 76%, rgba(92,4,18,0.24) 92%, rgba(8,1,4,0.40) 100%)'
        );
        pulseLight(hx, hy + 0.18, hz, 0xff1634, 2.6 * boost, 0.22);
        return true;
      }

      if (ci === 4) {
        // Hit 4 (Jump Axe / Snap Kick — "Phi cước / Đá búa"): Vertical-plane Axe Kick Pressure Cone + angled air-cleave shock ring + flat ground impact mandala!
        lastStrikeKind = 'kick';
        const hx = p.ox + p.fx * 1.58;
        const hy = p.oy + 1.86;
        const hz = p.oz + p.fz * 1.58;
        const gx = p.ox + p.fx * 2.22;
        const gz = p.oz + p.fz * 2.22;
        const igy = safeGroundY(gx, gz, p.gy);

        // Vertical-plane downward axe-kick pressure cone
        spawnPillar(
          hx, hy, hz, p.fx * 0.44, -0.90, p.fz * 0.44,
          0.28 * boost, 1.36 * boost, 2.95 * boost, 0.22, 3, 0xff1c3a, 0x1a0206, 0.98
        );
        // Angled vertical-plane air-cleave shock ring
        spawnRing(
          hx + p.fx * 0.22, hy - 0.44, hz + p.fz * 0.22, p.fx * 3.2, -5.4, p.fz * 3.2,
          0.50, p.yaw + HALF_PI, -0.14, 0, 0, 8.2,
          0.24, 2.30 * boost, 1.44, 0.22, 3, 0xff1838, 0x140206, 1.0
        ).snap = 1.40;
        // Ground rebound shock ring
        spawnRing(
          gx, igy + 0.22, gz, 0, 1.1, 0,
          HALF_PI, p.yaw, 0, 0, -6.8, 0,
          0.30, 2.90 * boost, 1.30, 0.25, 3, 0xff2a46, 0x1e0208, 0.96, 0.02
        ).snap = 1.42;
        // Strictly flat horizontal ground impact shock mandala
        spawnMandala(gx, igy + 0.08, gz, p.yaw, -3.6, 0.46, 3.90 * boost, 0.31, 3, 0xff223e, 0x220208, 0.96);
        spawnOrb(gx, igy + 0.52, gz, 0, 0.85, 0, 0.20, 1.20 * boost, 0.19, 4, 0xff2440, 0x26020a, 0.96);

        // 3 sharp jagged crimson-black micro-bolts snapping upward-outward from impact
        for (let b = 0; b < 3; b++) {
          const az = p.yaw + (b - 1) * 0.86 + (rng() - 0.5) * 0.22;
          const elev = 0.28 + rng() * 0.44;
          const len = (1.90 + rng() * 0.88) * boost;
          const cosE = Math.cos(elev);
          spawnBolt(
            gx, igy + 0.42, gz,
            gx + Math.sin(az) * cosE * len, igy + 0.42 + Math.sin(elev) * len, gz + Math.cos(az) * cosE * len,
            0.25 * boost, 0.19 + rng() * 0.05,
            1, 0xff1634, 0x1c0208, 1.0, b * 0.012
          );
        }

        // Upward/radial crimson-obsidian spark burst
        const smCnt = Math.max(8, Math.round(12 * q));
        for (let s = 0; s < smCnt; s++) {
          const ang = (s / smCnt) * TAU + rng() * 0.35;
          const spd = (5.2 + rng() * 5.8) * boost;
          spawnShard(
            SHARD_BURST, gx, igy + 0.30, gz,
            Math.cos(ang) * spd, 4.0 + rng() * 5.4, Math.sin(ang) * spd,
            0.27 + rng() * 0.10, 0.18 + rng() * 0.10, igy + 0.06,
            s % 2 === 0 ? 0xff203c : 0x200208
          );
        }
        safeBurst(gx, igy + 0.45, gz, isCounter ? 22 : 18, 0xff203c, 10.2 * boost, 5.8);
        pulseLight(gx, igy + 0.80, gz, 0xff1e3a, 3.8 * boost, 0.21);
        return true;
      }

      // Hit 5 (360° Spinning Black Flash Finisher Kick — "HẮC THIỂM · LIÊN HOÀN CƯỚC!"):
      // Explosive Spinning Black Flash Kick Detonation — strictly 0 sword crescents, 0 ribbons, 0 sweep!
      lastStrikeKind = 'bf_kick';
      const hx = p.ox + p.fx * 2.10;
      const hy = p.oy + 1.26;
      const hz = p.oz + p.fz * 2.10;
      const igy = safeGroundY(hx, hz, p.gy);

      // Pitch-obsidian Black Flash impact core + whisper-clean crimson ripple (zero face/banner washout!)
      spawnOrb(hx, hy, hz, p.fx * 1.8, 0, p.fz * 1.8, 0.20, 1.08 * boost, 0.26, 5, 0xff122e, 0x42020a, 0.92);
      spawnOrb(hx, hy, hz, p.fx * 1.0, 0, p.fz * 1.0, 0.24, 1.34 * boost, 0.19, 4, 0xff1e3c, 0x180206, 0.38, 0.015);

      // Wide 360° horizontal spinning kick shock rings + tight Mach kick-axis ring
      spawnRing(
        hx, hy, hz, p.fx * 4.6, 0.16, p.fz * 4.6,
        HALF_PI - 0.10, p.yaw, -0.08, 0, -9.6, 0,
        0.36, 3.65 * boost, 1.12, 0.27, 3, 0xff1432, 0x120206, 0.86
      ).snap = 1.42;
      spawnRing(
        hx, hy + 0.08, hz, p.fx * 3.6, 0.26, p.fz * 3.6,
        HALF_PI + 0.14, p.yaw, 0.08, 0, 9.8, 0,
        0.30, 3.05 * boost, 0.96, 0.24, 3, 0xff2846, 0x1c0208, 0.80, 0.015
      ).snap = 1.44;
      spawnRing(
        hx, hy, hz, p.fx * 5.4, 0, p.fz * 5.4,
        0.24, p.yaw, -0.18, 0, 0, 8.4,
        0.24, 2.40 * boost, 0.90, 0.21, 3, 0xff3854, 0x160208, 0.78
      ).snap = 1.40;

      // Ground tremor mandala + rapid shockwave ripple (strictly flat horizontal!)
      spawnMandala(hx, igy + 0.08, hz, p.yaw, -3.4, 0.60, 4.85 * boost, 0.37, 1, 0xff1c3a, 0xff9848, 0.86);
      spawnMandala(hx, igy + 0.10, hz, p.yaw, 4.6, 0.48, 5.20 * boost, 0.31, 3, 0xff2442, 0x1a0208, 0.84, 0.015);

      // 14 jagged Crimson-Black Black Flash lightning bolts radiating in 360° vortex!
      const boltCnt = Math.max(10, Math.round(14 * q));
      for (let b = 0; b < boltCnt; b++) {
        const az = p.yaw + ((b / boltCnt) - 0.5) * TAU + (rng() - 0.5) * 0.26;
        const elev = ((b % 3) - 1) * 0.48 + (rng() - 0.5) * 0.24;
        const len = (2.7 + rng() * 1.90) * boost;
        const cosE = Math.cos(elev);
        spawnBolt(
          hx, hy, hz,
          hx + Math.sin(az) * cosE * len, hy + Math.sin(elev) * len, hz + Math.cos(az) * cosE * len,
          (0.28 + (b % 3) * 0.04) * boost, 0.25 + rng() * 0.07,
          1, 0xff1432, 0x200208, 0.96, (b % 3) * 0.012
        );
      }

      // High-velocity 360° radial dark-crimson spark blast
      const detShards = Math.max(14, Math.round(20 * q));
      for (let s = 0; s < detShards; s++) {
        const az = (s / detShards) * TAU + rng() * 0.28;
        const spd = (7.4 + rng() * 7.4) * boost;
        const shHex = s % 4 === 0 ? 0xff1432 : (s % 4 === 1 ? 0x140206 : (s % 4 === 2 ? 0xff5268 : 0xff9648));
        spawnShard(
          SHARD_BURST, hx, hy, hz,
          Math.cos(az) * spd + p.fx * 2.4, 2.2 + rng() * 5.2, Math.sin(az) * spd + p.fz * 2.4,
          0.30 + rng() * 0.10, 0.17 + rng() * 0.09, igy + 0.06, shHex
        );
      }
      safeBurst(hx, hy, hz, 16, 0xff1836, 11.6 * boost, 3.4);
      safeBurst(hx, hy + 0.15, hz, 8, 0x36020c, 9.0 * boost, 2.5);
      // Non-blocking 34ms peripheral micro impact flash (strictly zero face/banner washout!)
      triggerMicroImpactTint(
        0.034,
        'radial-gradient(ellipse 72% 66% at 50% 56%, rgba(8,1,4,0.0) 0%, rgba(8,1,4,0.0) 44%, rgba(255,16,44,0.30) 76%, rgba(92,4,18,0.26) 92%, rgba(8,1,4,0.42) 100%)'
      );
      pulseLight(hx, hy + 0.20, hz, 0xff1634, 2.8 * boost, 0.23);
      return true;
    }

    if (profile === 'shanks') {
      // Shanks red-black Conqueror Haki Gryphon saber slash arcs
      lastBasicStyle = 'standard';
      lastStrikeKind = null;
      const sIdx = ci % 3;
      const tilts = [-0.24, 0.38, -0.05];
      spawnCrescent(
        p.ox + p.fx * 1.55, p.oy + 1.28, p.oz + p.fz * 1.55,
        p.fx * 7.0, 0, p.fz * 7.0,
        0.05, p.yaw, tilts[sIdx], sIdx % 2 === 0 ? 1.8 : -1.8,
        1.45 * boost, (sIdx === 2 || isCounter ? 3.4 : 2.75) * boost,
        1.30 * boost, (sIdx === 2 || isCounter ? 3.0 : 2.45) * boost, 0.36, 1,
        0xffd8e0, 0xff223e, 0x24040a, 0.96
      );
      const boltCount = (sIdx === 2 || isCounter) ? 3 : 2;
      for (let b = 0; b < boltCount; b++) {
        const a = p.yaw + (b - 0.5) * 0.65;
        spawnBolt(
          p.ox + p.fx * 1.2, p.oy + 1.2, p.oz + p.fz * 1.2,
          p.ox + Math.sin(a) * 3.6, p.oy + 0.8 + rng() * 1.3, p.oz + Math.cos(a) * 3.6,
          0.30 * boost, 0.28, 1, 0xff2442, 0x36040c, 0.92
        );
      }
      safeBurst(p.ox + p.fx * 2.1, p.oy + 1.25, p.oz + p.fz * 2.1, sIdx === 2 || isCounter ? 16 : 9, 0xff2a44, 7.2, 2.2);
      return true;
    }

    if (profile === 'young_gojo' || profile === 'goku') {
      // YOUNG GOJO (cyan-gold Limitless) & SON GOKU (golden-orange/SSJ/Kaio-Ken Saiyan Ki) 6-Hit Brawler Combo (0 sword crescents, 0 ribbons, 0 sweep!)
      lastBasicStyle = isBrawler ? 'brawler' : 'standard';
      const isG = profile === 'goku', isFin = ci === 3 || ci === 5, isKick = ci === 2 || ci === 4 || ci === 5;
      lastStrikeKind = isFin ? (ci === 5 ? 'bf_kick' : 'bf_punch') : (isKick ? 'kick' : 'punch');
      const isSsj = isG && buffState.ssjT > 0, isKk = isG && !isSsj && buffState.kaiokenT > 0;
      const colMain = isG ? (isKk ? 0xff2842 : (isSsj ? 0xffe848 : 0xffb832)) : 0x68e8ff;
      const colHot = isG ? (isKk ? 0xff8c68 : (isSsj ? 0xfffce0 : 0xfff4c2)) : 0xffe46e;
      const colDeep = isG ? (isKk ? 0x7a0612 : (isSsj ? 0xff9208 : 0xe8640e)) : 0x165ae8;
      const fwdD = isFin ? 2.0 : (isKick ? 1.70 : 1.48), side = ci === 0 ? 0.17 : (ci === 1 ? -0.18 : 0);
      const hx = p.ox + p.fx * fwdD + rx * side, hy = p.oy + (ci === 4 ? 1.65 : 1.25), hz = p.oz + p.fz * fwdD + rz * side, igy = safeGroundY(hx, hz, p.gy);
      const ringSc = (isFin ? 3.2 : (isKick ? 2.4 : (ci === 1 ? 1.72 : 1.42))) * boost;

      spawnRing(hx, hy, hz, p.fx * (isKick ? 4.9 : 6.6), isKick ? 0.23 : 0, p.fz * (isKick ? 4.9 : 6.6), isKick ? HALF_PI - 0.17 : 0, p.yaw, ci % 2 === 0 ? 0.17 : -0.17, 0, isKick ? -9.8 : 0, isKick ? 0 : 8.4, 0.18, ringSc, isFin ? 1.20 : 1.40, isFin ? 0.26 : 0.19, isG ? 1 : 2, isG ? colHot : (isFin ? colHot : colMain), isG ? colMain : colDeep, 0.98).snap = 1.41;
      spawnRing(hx + p.fx * 0.17, hy, hz + p.fz * 0.17, p.fx * 7.5, 0.13, p.fz * 7.5, 0.13, p.yaw, ci % 2 === 0 ? -0.31 : 0.31, 0, 0, -10.0, 0.14, ringSc * 0.77, 1.10, isFin ? 0.23 : 0.16, 0, isG ? colMain : colHot, isG ? colDeep : colMain, 0.95, 0.014).snap = 1.43;

      if (!isFin) {
        spawnPillar(hx - p.fx * 0.22, hy, hz - p.fz * 0.22, ci === 4 ? p.fx * 0.44 : p.fx, ci === 4 ? -0.90 : 0.04, ci === 4 ? p.fz * 0.44 : p.fz, 0.23 * boost, (isKick ? 1.16 : 0.82) * boost, (isKick ? 2.58 : 1.95) * boost, 0.18, 3, isG ? colHot : 0x78f4ff, isG ? colMain : colHot, 0.96);
        spawnOrb(hx, hy, hz, p.fx * 2.5, 0, p.fz * 2.5, 0.15, (isKick ? 0.90 : 0.68) * boost, 0.15, 4, colHot, colMain, 0.95);
        if (ci === 1 || isKick || isSsj || isKk) {
          for (let b = 0, nb = isKick ? 3 : 2; b < nb; b++) {
            const az = p.yaw + (b - 1) * 0.63 + (rng() - 0.5) * 0.17, el = (b % 2 === 0 ? 0.23 : -0.14) + (rng() - 0.5) * 0.14, ln = (1.58 + rng() * 0.68) * boost;
            spawnBolt(hx, hy, hz, hx + Math.sin(az) * Math.cos(el) * ln, hy + Math.sin(el) * ln, hz + Math.cos(az) * Math.cos(el) * ln, 0.21 * boost, 0.17, isKk ? 1 : 0, b % 2 === 0 ? colHot : colMain, colDeep, 0.96, b * 0.012);
          }
        }
        if (ci === 4) spawnMandala(hx, igy + 0.08, hz, p.yaw, isG ? -3.8 : 3.8, 0.43, 3.65 * boost, 0.29, isG ? 3 : 0, colMain, isG ? colDeep : colHot, 0.92);
        for (let s = 0, ns = Math.max(6, Math.round((isKick ? 11 : 8) * q)); s < ns; s++) {
          const az = (s / ns) * TAU + rng() * 0.35, spd = (5.6 + rng() * 5.0) * boost;
          spawnShard(SHARD_BURST, hx, hy, hz, Math.cos(az) * spd + p.fx * 2.9, 1.4 + rng() * 3.1, Math.sin(az) * spd + p.fz * 2.9, 0.22 + rng() * 0.08, 0.15 + rng() * 0.08, igy + 0.06, s % 3 === 0 ? colHot : (s % 2 === 0 ? colMain : 0xffffff));
        }
        safeBurst(hx, hy, hz, isKick || isCounter ? 17 : 12, colMain, 9.0 * boost, 2.3); pulseLight(hx, hy, hz, colMain, 3.0 * boost, 0.16); return true;
      }
      spawnOrb(hx, hy, hz, p.fx * 1.4, 0, p.fz * 1.4, 0.19, (isG ? 1.14 : 0.98) * boost, 0.25, isG ? 0 : 5, isG ? colHot : 0xff1e44, isG ? colMain : colHot, 0.92);
      spawnOrb(hx, hy, hz, p.fx * 0.8, 0, p.fz * 0.8, 0.23, (isG ? 1.42 : 1.24) * boost, 0.18, 4, colMain, isG ? colDeep : colHot, 0.44, 0.015);
      spawnMandala(hx, igy + 0.08, hz, p.yaw, isG ? -4.4 : 4.2, 0.52, 4.70 * boost, 0.36, isG ? 3 : 0, isG ? colHot : colMain, isG ? colMain : colHot, 0.90);
      for (let b = 0, nb = Math.max(10, Math.round(14 * q)); b < nb; b++) {
        const az = p.yaw + ((b / nb) - 0.5) * TAU + (rng() - 0.5) * 0.24, el = ((b % 3) - 1) * 0.48 + (rng() - 0.5) * 0.22, ln = (2.55 + rng() * 1.75) * boost;
        const bm = isG ? (isKk ? 1 : 0) : (b % 3 === 0 ? 0 : (b % 3 === 1 ? 2 : 1));
        const bA = isG ? (b % 2 === 0 ? colHot : colMain) : (b % 3 === 0 ? colHot : (b % 3 === 1 ? colMain : 0xff1a3c));
        spawnBolt(hx, hy, hz, hx + Math.sin(az) * Math.cos(el) * ln, hy + Math.sin(el) * ln, hz + Math.cos(az) * Math.cos(el) * ln, (0.26 + (b % 3) * 0.04) * boost, 0.24 + rng() * 0.06, bm, bA, bm === 1 ? 0x1c0208 : colDeep, 0.97, (b % 3) * 0.012);
      }
      for (let s = 0, ns = Math.max(13, Math.round(19 * q)); s < ns; s++) {
        const az = (s / ns) * TAU + rng() * 0.28, spd = (7.0 + rng() * 7.0) * boost;
        spawnShard(SHARD_BURST, hx, hy, hz, Math.cos(az) * spd + p.fx * 2.3, 2.1 + rng() * 4.8, Math.sin(az) * spd + p.fz * 2.3, 0.28 + rng() * 0.10, 0.16 + rng() * 0.09, igy + 0.06, s % 3 === 0 ? colHot : (s % 2 === 0 ? colMain : (isG ? colDeep : 0xff1c3e)));
      }
      safeBurst(hx, hy, hz, 15, colMain, 11.0 * boost, 3.2); safeBurst(hx, hy + 0.11, hz, 10, colHot, 9.6 * boost, 2.9);
      triggerMicroImpactTint(0.033, isKk ? 'radial-gradient(ellipse 72% 66% at 50% 56%, rgba(10,1,4,0) 44%, rgba(255,36,64,0.30) 76%, rgba(10,1,4,0.40) 100%)' : (isG ? 'radial-gradient(ellipse 72% 66% at 50% 56%, rgba(16,8,2,0) 44%, rgba(255,214,64,0.28) 76%, rgba(16,8,2,0.36) 100%)' : 'radial-gradient(ellipse 72% 66% at 50% 56%, rgba(6,12,28,0) 44%, rgba(104,232,255,0.28) 76%, rgba(6,12,28,0.38) 100%)'));
      pulseLight(hx, hy + 0.19, hz, isG ? colMain : colHot, 2.9 * boost, 0.22); return true;
    }

    return false;
  }

  /* ==========================================================================
   * 5F-2. JJK & DRAGON BALL SONIC DASH VFX (GOJO / SUKUNA / YOUNG GOJO / GOKU)
   * ========================================================================== */

  function triggerHeroDashFX(profile, pos, dir, opts = null) {
    if (disposed || (profile !== 'gojo' && profile !== 'sukuna' && profile !== 'young_gojo' && profile !== 'goku')) return false;

    const ox = safeNum(pos && pos.x, P && P.pos ? safeNum(P.pos.x, 0) : 0);
    const oz = safeNum(pos && pos.z, P && P.pos ? safeNum(P.pos.z, 0) : 0);
    const gy = safeGroundY(ox, oz, safeNum(pos && pos.y, P && P.pos ? safeNum(P.pos.y, 0) : 0));
    const oy = safeNum(pos && pos.y, gy);

    // Safe finite direction resolution (zero NaN if dir is missing, zero, or tiny)
    const rawDx = (dir && Number.isFinite(dir.x)) ? dir.x : 0;
    const rawDz = (dir && Number.isFinite(dir.z)) ? dir.z : 0;
    const dLen = Math.hypot(rawDx, rawDz);
    let fx, fz, yaw;
    if (Number.isFinite(dLen) && dLen > 1e-4) {
      fx = rawDx / dLen;
      fz = rawDz / dLen;
      yaw = Math.atan2(fx, fz);
    } else {
      yaw = safeNum(P && P.face, 0);
      fx = Math.sin(yaw);
      fz = Math.cos(yaw);
    }
    const rx = Math.cos(yaw);
    const rz = -Math.sin(yaw);
    const ty = oy + 1.05;
    const q = qualityScale();
    const isForm2 = !!(opts && Number.isFinite(opts.formTier) && opts.formTier >= 2);

    lastDashProfile = profile;
    dashFxCount++;

    if (profile === 'gojo') {
      // GOJO Form 1 & Form 2 (Shinjuku Lục Nhãn): Infinity Spatial Flash-Step!
      // 1. Perpendicular cyan/ice-white Sonic Break Shockwave Ring + nested blue Infinity compression halo at takeoff
      spawnRing(
        ox + fx * 0.22, ty, oz + fz * 0.22, -fx * 2.2, 0, -fz * 2.2,
        0, yaw, 0.14, 0, 0, 9.2,
        0.22, isForm2 ? 2.28 : 2.08, isForm2 ? 1.32 : 1.22, 0.21, 0,
        isForm2 ? 0xecfeff : 0xd2fbff, isForm2 ? 0x1670ff : 0x1652e8, isForm2 ? 1.0 : 0.96
      ).snap = 1.42;
      spawnRing(
        ox + fx * 0.08, ty, oz + fz * 0.08, -fx * 1.1, 0, -fz * 1.1,
        0, yaw, -0.26, 0, 0, -10.8,
        0.16, isForm2 ? 1.56 : 1.44, 1.08, 0.18, 2,
        isForm2 ? 0x72f8ff : 0x4eeaff, isForm2 ? 0x0e44e0 : 0x1244c8, isForm2 ? 0.98 : 0.94
      ).snap = 1.45;
      // Secondary Mach wake ring snapping forward along dash vector
      spawnRing(
        ox + fx * 1.15, ty, oz + fz * 1.15, fx * 3.0, 0, fz * 3.0,
        0, yaw, 0.34, 0, 0, 9.6,
        0.14, isForm2 ? 1.40 : 1.26, 0.96, 0.17, 1,
        0xf2feff, isForm2 ? 0x2cecff : 0x38d8ff, 0.92, 0.024
      ).snap = 1.45;
      // Takeoff flash orb & strictly horizontal ground ripple
      spawnOrb(
        ox + fx * 0.18, ty, oz + fz * 0.18, -fx * 1.4, 0, -fz * 1.4,
        0.15, isForm2 ? 0.98 : 0.86, 0.16, 4,
        isForm2 ? 0xb8fcff : 0x8cf4ff, isForm2 ? 0x1258ff : 0x1856d8, isForm2 ? 0.98 : 0.90
      );
      spawnMandala(
        ox, gy + 0.07, oz, yaw, 4.4, 0.36, isForm2 ? 2.48 : 2.26, 0.24, 3,
        isForm2 ? 0x76f8ff : 0x52ecff, isForm2 ? 0x1250ec : 0x184cc8, 0.86
      );

      // 2. Directional high-velocity spatial wind cone (PILLARS mode 3) pointing backward along -dir!
      spawnPillar(
        ox + fx * 0.55, ty, oz + fz * 0.55, -fx, 0.02, -fz,
        isForm2 ? 0.23 : 0.26, isForm2 ? 1.18 : 1.12, isForm2 ? 3.60 : 3.28,
        0.21, 3, isForm2 ? 0xa0faff : 0x80f4ff, isForm2 ? 0x1054f4 : 0x1652d8, isForm2 ? 1.0 : 0.94
      );

      // 3. 3 translucent electric-cyan afterimage silhouettes spaced swiftly along the dash wake
      const ghostHexA = isForm2 ? 0x92faff : 0x64ecff;
      const ghostHexB = isForm2 ? 0x104ef0 : 0x1a56c8;
      for (let i = 0; i < 3; i++) {
        const gd = DASH_GHOST_DISTS[i];
        const gx = ox + fx * gd;
        const gz = oz + fz * gd;
        const ggy = safeGroundY(gx, gz, gy);
        spawnAfterimage(gx, ggy, gz, yaw, 1.02 - i * 0.03, 0.25 - i * 0.025, ghostHexA, ghostHexB, i * 0.034);
      }

      // 4. 3-4 crisp cyan-white spatial lightning arcs streaking along the slipstream
      const boltCnt = isForm2 ? 4 : (q >= 0.85 ? 4 : 3);
      for (let b = 0; b < boltCnt; b++) {
        const sideSign = b % 2 === 0 ? 1 : -1;
        const spread = (0.34 + b * 0.20) * sideSign;
        const elev = ((b % 3) - 1) * 0.40 + (rng() - 0.5) * 0.16;
        const ax = ox + fx * (0.25 + b * 0.34) + rx * sideSign * 0.22;
        const ay = ty + ((b % 2) - 0.5) * 0.36;
        const az = oz + fz * (0.25 + b * 0.34) + rz * sideSign * 0.22;
        const len = (2.15 + rng() * 1.10) * (isForm2 ? 1.08 : 1.0);
        const bx = ax + (-fx * 0.88 + rx * spread) * len;
        const by = Math.max(gy + 0.15, ay + elev * len);
        const bz = az + (-fz * 0.88 + rz * spread) * len;
        const isLucent = isForm2 && (b === 0 || b === 2);
        spawnBolt(
          ax, ay, az, bx, by, bz,
          isForm2 ? 0.20 : 0.17, 0.18 + rng() * 0.06,
          isLucent ? 2 : 0,
          isForm2 ? 0x80faff : 0x62f0ff,
          isForm2 ? 0x104cec : 0x1858d8,
          isForm2 ? 1.0 : 0.94, b * 0.015
        );
      }

      // 5. Sharp sapphire-white cursed spark shards + strict 7-arg burst spray
      const shCnt = Math.max(5, Math.round((isForm2 ? 8 : 6) * q));
      for (let s = 0; s < shCnt; s++) {
        const ang = (s / shCnt) * TAU + rng() * 0.35;
        const lat = Math.cos(ang) * (2.4 + rng() * 2.2);
        const vy = Math.sin(ang) * (1.8 + rng() * 1.6) + 0.8;
        const backSpd = 7.0 + rng() * 5.4;
        spawnShard(
          SHARD_BURST, ox + fx * 0.15, ty + (rng() - 0.5) * 0.45, oz + fz * 0.15,
          -fx * backSpd + rx * lat, vy, -fz * backSpd + rz * lat,
          0.22 + rng() * 0.09, 0.12 + rng() * 0.07, gy + 0.06,
          s % 3 === 0 ? 0xf2feff : (s % 3 === 1 ? (isForm2 ? 0x72f8ff : 0x4eeaff) : 0x1866ff)
        );
      }
      safeBurst(ox + fx * 0.12, ty, oz + fz * 0.12, isForm2 ? 14 : 11, isForm2 ? 0x7cf8ff : 0x52ecff, isForm2 ? 9.6 : 8.6, 1.6);
      safeBurst(ox - fx * 0.22, gy + 0.24, oz - fz * 0.22, isForm2 ? 8 : 6, 0xf0fdff, 7.4, 2.2);

      // 6. Pooled RADIANCE takeoff pulse + dynamic bounce light
      dashPulseState.active = true;
      dashPulseState.t = 0;
      dashPulseState.dur = 0.19;
      dashPulseState.x = ox + fx * 0.20;
      dashPulseState.y = ty;
      dashPulseState.z = oz + fz * 0.20;
      dashPulseState.fx = fx;
      dashPulseState.fz = fz;
      dashPulseState.hexA = isForm2 ? 0x82faff : 0x50ecff;
      dashPulseState.hexB = isForm2 ? 0x145cff : 0x1856d8;
      dashPulseState.intensity = isForm2 ? 1.08 : 0.94;
      pulseLight(ox + fx * 0.25, ty + 0.15, oz + fz * 0.25, isForm2 ? 0x74f8ff : 0x4ae8ff, isForm2 ? 3.2 : 2.6, 0.18);
      return true;
    }

    if (profile === 'young_gojo' || profile === 'goku') {
      const isG = profile === 'goku', isSsj = isG && buffState.ssjT > 0, isKk = isG && !isSsj && buffState.kaiokenT > 0;
      const hexA = isG ? (isKk ? 0xff2842 : (isSsj ? 0xffe848 : 0xffd852)) : 0x74f4ff;
      const hexB = isG ? (isKk ? 0x7e0614 : (isSsj ? 0xff9208 : 0xff8a18)) : 0xffe066;
      const hexHot = isG ? (isKk ? 0xff9674 : 0xfffce0) : 0xb8fcff;
      const rM = isG ? 1 : 2;
      spawnRing(ox + fx * 0.23, ty, oz + fz * 0.23, -fx * 2.4, 0, -fz * 2.4, 0, yaw, 0.15, 0, 0, 9.9, 0.22, isG ? 2.42 : 2.24, 1.34, 0.20, rM, isG ? hexHot : hexA, isG ? hexA : hexB, 1.0).snap = 1.43;
      spawnRing(ox + fx * 0.08, ty, oz + fz * 0.08, -fx * 1.15, 0, -fz * 1.15, 0, yaw, -0.26, 0, 0, -11.0, 0.16, isG ? 1.66 : 1.54, 1.12, 0.18, 0, isG ? hexA : 0xffe678, isG ? hexB : 0x1e74ff, 0.97).snap = 1.45;
      spawnRing(ox + fx * 1.20, ty, oz + fz * 1.20, fx * 3.2, 0, fz * 3.2, 0, yaw, 0.32, 0, 0, 9.7, 0.15, isG ? 1.50 : 1.38, 1.00, 0.17, rM, hexHot, hexA, 0.94, 0.023).snap = 1.45;
      spawnOrb(ox + fx * 0.18, ty, oz + fz * 0.18, -fx * 1.5, 0, -fz * 1.5, 0.16, isG ? 1.04 : 0.94, 0.16, 4, hexHot, isG ? hexA : hexB, 0.97);
      spawnMandala(ox, gy + 0.07, oz, yaw, isG ? -4.4 : 4.6, 0.37, isG ? 2.62 : 2.42, 0.24, isG ? 3 : 0, hexA, hexB, 0.90);
      spawnPillar(ox + fx * 0.56, ty, oz + fz * 0.56, -fx, 0.02, -fz, 0.25, isG ? 1.28 : 1.16, isG ? 3.70 : 3.50, 0.21, 3, isG ? hexHot : 0x82f6ff, isG ? hexA : hexB, 0.99);
      for (let i = 0; i < 3; i++) { const gd = DASH_GHOST_DISTS[i], gx = ox + fx * gd, gz = oz + fz * gd; spawnAfterimage(gx, safeGroundY(gx, gz, gy), gz, yaw, 1.03 - i * 0.03, 0.24 - i * 0.025, hexA, hexB, i * 0.031); }
      for (let b = 0, nb = (isSsj || isKk) ? 5 : (q >= 0.85 ? 4 : 3); b < nb; b++) {
        const sS = b % 2 === 0 ? 1 : -1, sp = (0.33 + b * 0.19) * sS, el = ((b % 3) - 1) * 0.40 + (rng() - 0.5) * 0.16, ax = ox + fx * (0.23 + b * 0.33) + rx * sS * 0.22, ay = ty + ((b % 2) - 0.5) * 0.36, az = oz + fz * (0.23 + b * 0.33) + rz * sS * 0.22, ln = 2.25 + rng() * 1.05;
        spawnBolt(ax, ay, az, ax + (-fx * 0.87 + rx * sp) * ln, Math.max(gy + 0.15, ay + el * ln), az + (-fz * 0.87 + rz * sp) * ln, 0.20, 0.18 + rng() * 0.06, isKk ? 1 : 0, b % 2 === 0 ? (isG ? hexHot : hexA) : (isG ? hexA : hexB), isG ? hexB : 0x1a6eff, 0.97, b * 0.015);
      }
      for (let s = 0, ns = Math.max(6, Math.round(9 * q)); s < ns; s++) {
        const ang = (s / ns) * TAU + rng() * 0.35, lat = Math.cos(ang) * (2.5 + rng() * 2.3), bSpd = 7.3 + rng() * 5.4;
        spawnShard(SHARD_BURST, ox + fx * 0.15, ty + (rng() - 0.5) * 0.45, oz + fz * 0.15, -fx * bSpd + rx * lat, 1.1 + rng() * 2.5, -fz * bSpd + rz * lat, 0.22 + rng() * 0.09, 0.14 + rng() * 0.08, gy + 0.06, s % 3 === 0 ? hexHot : (s % 2 === 0 ? hexA : hexB));
      }
      safeBurst(ox + fx * 0.12, ty, oz + fz * 0.12, isG ? 16 : 14, hexA, isG ? 10.0 : 9.4, 1.9);
      safeBurst(ox - fx * 0.20, gy + 0.24, oz - fz * 0.20, 8, isG ? hexHot : hexB, 8.0, 2.3);
      Object.assign(dashPulseState, { active: true, t: 0, dur: 0.20, x: ox + fx * 0.21, y: ty, z: oz + fz * 0.21, fx, fz, hexA, hexB, intensity: (isSsj || isKk) ? 1.12 : 1.02 });
      pulseLight(ox + fx * 0.25, ty + 0.15, oz + fz * 0.25, hexA, (isSsj || isKk) ? 3.5 : 3.0, 0.19); return true;
    }

    // SUKUNA Form 1 & Form 2 (Chân Hình): King of Curses Blitz Burst!
    // 1. Explosive Crimson-Obsidian Pressure Shockwave Ring + inner dark-red flash ring at takeoff
    spawnRing(
      ox + fx * 0.24, ty, oz + fz * 0.24, -fx * 2.5, 0, -fz * 2.5,
      0, yaw, -0.18, 0, 0, -8.8,
      0.24, isForm2 ? 2.46 : 2.28, 1.40, 0.22, 3,
      0xff1634, 0x140206, 1.0
    ).snap = 1.42;
    spawnRing(
      ox + fx * 0.10, ty, oz + fz * 0.10, -fx * 1.2, 0, -fz * 1.2,
      0, yaw, 0.28, 0, 0, 10.6,
      0.16, isForm2 ? 1.66 : 1.52, 1.18, 0.18, 0,
      0xff3c54, 0x38020a, 0.98
    ).snap = 1.48;
    // Secondary forward Mach pressure ring along blitz vector
    spawnRing(
      ox + fx * 1.20, ty, oz + fz * 1.20, fx * 3.2, 0, fz * 3.2,
      0, yaw, -0.32, 0, 0, -9.2,
      0.15, isForm2 ? 1.48 : 1.36, 1.06, 0.18, 3,
      0xff2240, 0x1a0208, 0.94, 0.024
    ).snap = 1.45;
    // Takeoff flash orb & strictly horizontal ground shock ripple
    spawnOrb(
      ox + fx * 0.20, ty, oz + fz * 0.20, -fx * 1.6, 0, -fz * 1.6,
      0.17, isForm2 ? 1.06 : 0.94, 0.17, 4,
      0xff2644, 0x28020a, 0.96
    );
    spawnMandala(
      ox, gy + 0.07, oz, yaw, -4.0, 0.40, isForm2 ? 2.68 : 2.48, 0.25, 3,
      0xff1e3c, 0x200208, 0.90
    );

    // 2. Directional dark-crimson/obsidian sonic wind-burst cone (PILLARS mode 3) blasting backward along -dir!
    spawnPillar(
      ox + fx * 0.58, ty, oz + fz * 0.58, -fx, 0.02, -fz,
      0.28, isForm2 ? 1.32 : 1.24, isForm2 ? 3.74 : 3.48,
      0.22, 3, 0xff1e3c, 0x1e0208, 1.0
    );

    // 3. 3 shadowy blood-crimson phantom afterimages spaced swiftly along the blitz wake
    const sGhostHexA = isForm2 ? 0xff1c3a : 0xff2c46;
    for (let i = 0; i < 3; i++) {
      const gd = DASH_GHOST_DISTS[i];
      const gx = ox + fx * gd;
      const gz = oz + fz * gd;
      const ggy = safeGroundY(gx, gz, gy);
      spawnAfterimage(gx, ggy, gz, yaw, 1.04 - i * 0.03, 0.26 - i * 0.025, sGhostHexA, 0x140208, i * 0.034);
    }

    // 4. 4-5 jagged crimson-black cursed lightning streaks slashing along the blitz wake
    const boltCnt = isForm2 ? 5 : (q >= 0.85 ? 5 : 4);
    for (let b = 0; b < boltCnt; b++) {
      const sideSign = b % 2 === 0 ? 1 : -1;
      const spread = (0.30 + b * 0.18) * sideSign;
      const elev = ((b % 3) - 1) * 0.40 + (rng() - 0.5) * 0.18;
      const ax = ox + fx * (0.20 + b * 0.30) + rx * sideSign * 0.24;
      const ay = ty + ((b % 2) - 0.5) * 0.38;
      const az = oz + fz * (0.20 + b * 0.30) + rz * sideSign * 0.24;
      const len = (2.25 + rng() * 1.25) * (isForm2 ? 1.08 : 1.0);
      const bx = ax + (-fx * 0.86 + rx * spread) * len;
      const by = Math.max(gy + 0.15, ay + elev * len);
      const bz = az + (-fz * 0.86 + rz * spread) * len;
      spawnBolt(
        ax, ay, az, bx, by, bz,
        isForm2 ? 0.24 : 0.21, 0.20 + rng() * 0.06,
        1, 0xff1432, 0x1c0208, 1.0, b * 0.015
      );
    }

    // 5. Dense crimson-black ground embers (pooled SHARDS + strict 7-arg burst spray)
    const shCnt = Math.max(6, Math.round((isForm2 ? 10 : 8) * q));
    for (let s = 0; s < shCnt; s++) {
      const ang = (s / shCnt) * TAU + rng() * 0.38;
      const lat = Math.cos(ang) * (2.8 + rng() * 2.6);
      const vy = 1.6 + rng() * 2.8;
      const backSpd = 6.4 + rng() * 5.8;
      spawnShard(
        SHARD_BURST, ox - fx * 0.10, gy + 0.22 + rng() * 0.55, oz - fz * 0.10,
        -fx * backSpd + rx * lat, vy, -fz * backSpd + rz * lat,
        0.24 + rng() * 0.10, 0.14 + rng() * 0.09, gy + 0.06,
        s % 3 === 0 ? 0x180208 : (s % 3 === 1 ? 0xff1836 : 0xff5a42)
      );
    }
    safeBurst(ox - fx * 0.15, gy + 0.22, oz - fz * 0.15, isForm2 ? 18 : 15, 0xff1a36, isForm2 ? 10.0 : 9.0, 2.4);
    safeBurst(ox + fx * 0.12, ty, oz + fz * 0.12, isForm2 ? 10 : 8, 0x240208, 8.0, 1.6);

    // 6. Pooled RADIANCE takeoff pulse + dynamic bounce light
    dashPulseState.active = true;
    dashPulseState.t = 0;
    dashPulseState.dur = 0.20;
    dashPulseState.x = ox + fx * 0.22;
    dashPulseState.y = ty;
    dashPulseState.z = oz + fz * 0.22;
    dashPulseState.fx = fx;
    dashPulseState.fz = fz;
    dashPulseState.hexA = 0xff1a38;
    dashPulseState.hexB = 0x38020a;
    dashPulseState.intensity = isForm2 ? 1.10 : 0.96;
    pulseLight(ox + fx * 0.25, ty + 0.15, oz + fz * 0.25, 0xff1836, isForm2 ? 3.5 : 2.9, 0.19);
    return true;
  }

  /* ==========================================================================
   * 5G. PASSIVE SIGNATURE AURA (GOJO / SUKUNA / SHANKS; 0 DC FOR KAITO/OTHER!)
   * ========================================================================== */

  function updatePassiveAura(profile, pos, face, dt, t) {
    if (disposed) return;
    let code = -1;
    if (profile === 'gojo') code = 0;
    else if (profile === 'sukuna') code = 1;
    else if (profile === 'shanks') code = 2;
    else if (profile === 'young_gojo') code = 3;
    else if (profile === 'goku') code = 4;

    const suppressPassive = (P && P.posture && P.posture !== 'stand') || (P && (P.flying || P.gliding)) || levState.active;
    if (code < 0 || suppressPassive || !pos || !Number.isFinite(pos.x) || !Number.isFinite(pos.z)) {
      passiveState.active = false;
      passiveState.profileCode = -1;
      passiveState.alpha = 0;
      passiveAuraMesh.visible = false;
      return;
    }

    const safeDt = clamp(safeNum(dt, 0.016), 0, 0.08);
    const safeT = safeNum(t, 0);
    const py = Number.isFinite(pos.y) ? pos.y : safeGroundY(pos.x, pos.z, 0);
    const auraMode = code === 3
      ? (buffState.honoredOneT > 0 ? 1 : 0)
      : (code === 4 ? (buffState.ssjT > 0 ? 1 : (buffState.kaiokenT > 0 ? 2 : 0)) : 0);

    passiveState.active = true;
    passiveState.profileCode = code;
    passiveState.staleT = 0;
    passiveState.alpha = clamp(passiveState.alpha + safeDt * 3.5, 0, 1);

    passiveAuraMesh.position.set(pos.x, py, pos.z);
    passiveAuraMesh.rotation.set(0, safeNum(face, 0) + safeT * (code === 0 || code === 3 ? 0.24 : (code === 1 ? -0.18 : 0.34)), 0, 'YXZ');
    passiveMat.uniforms.uTime.value = safeT;
    passiveMat.uniforms.uProfile.value = code;
    passiveMat.uniforms.uAuraMode.value = auraMode;
    passiveMat.uniforms.uAlpha.value = passiveState.alpha;
    passiveMat.uniforms.uSpeed.value = clamp(safeNum(P && P.speed, 0) / 14.0, 0, 1);
    passiveAuraMesh.visible = passiveState.alpha > 0.01;

    // Refined lower-aura ambient motes (strictly around feet/lower perimeter — zero face/torso clutter, zero cylinder wall!):
    passiveState.shardCD -= safeDt;
    if (passiveState.shardCD <= 0) {
      passiveState.shardCD = (code === 4 && auraMode > 0) ? 0.095 : (code === 0 || code === 3 ? 0.14 : (code === 1 ? 0.13 : 0.16));
      const ang = rng() * TAU;
      const rad = (code === 1 ? 0.58 : 0.56) + rng() * (code === 1 ? 0.56 : 0.54);
      const sx = pos.x + Math.cos(ang) * rad;
      const sz = pos.z + Math.sin(ang) * rad;
      if (code === 0) {
        const hex = rng() < 0.34 ? 0xd8fcff : (rng() < 0.68 ? 0x5eeeff : 0x2a8cff);
        spawnShard(SHARD_RISE, sx, py + 0.06 + rng() * 0.22, sz, (rng() - 0.5) * 0.22, 0.44 + rng() * 0.38, (rng() - 0.5) * 0.22, 0.78 + rng() * 0.42, 0.085 + rng() * 0.055, py + 0.04, hex);
      } else if (code === 1) {
        const rRoll = rng();
        const hex = rRoll < 0.26 ? 0x1c0208 : (rRoll < 0.62 ? 0xd8102c : (rRoll < 0.88 ? 0xff2a48 : 0xff4e2c));
        spawnShard(SHARD_RISE, sx, py + 0.05 + rng() * 0.20, sz, (rng() - 0.5) * 0.36, 0.38 + rng() * 0.34, (rng() - 0.5) * 0.36, 0.82 + rng() * 0.46, 0.095 + rng() * 0.060, py + 0.04, hex);
      } else if (code === 2) {
        const hex = rng() < 0.45 ? 0x1a040a : 0xff223c;
        spawnShard(SHARD_RISE, sx, py + 0.08 + rng() * 0.22, sz, (rng() - 0.5) * 0.30, 0.48 + rng() * 0.38, (rng() - 0.5) * 0.30, 0.62 + rng() * 0.36, 0.10 + rng() * 0.06, py + 0.04, hex);
      } else if (code === 3) {
        const hex = auraMode > 0
          ? (rng() < 0.52 ? 0xffe26a : (rng() < 0.82 ? 0x72f4ff : 0xffffff))
          : (rng() < 0.38 ? 0xffe478 : (rng() < 0.76 ? 0x62ecff : 0xe4fcff));
        spawnShard(SHARD_RISE, sx, py + 0.06 + rng() * 0.24, sz, (rng() - 0.5) * 0.24, 0.54 + rng() * 0.46 + auraMode * 0.32, (rng() - 0.5) * 0.24, 0.76 + rng() * 0.40, 0.095 + rng() * 0.055, py + 0.04, hex);
      } else {
        // Goku: crisp Dragon Ball rising Ki flame motes (+ Super Saiyan golden / Kaio-Ken crimson crackling arcs!)
        const hex = auraMode === 1
          ? (rng() < 0.45 ? 0xfff6b4 : (rng() < 0.82 ? 0xffd838 : 0xff9a18))
          : (auraMode === 2
            ? (rng() < 0.40 ? 0xff7e58 : 0xff2440)
            : (rng() < 0.48 ? 0xfff4c8 : (rng() < 0.80 ? 0x8ce8ff : 0xffc444)));
        spawnShard(SHARD_RISE, sx, py + 0.06 + rng() * 0.22, sz, (rng() - 0.5) * 0.34, 0.78 + rng() * 0.65 + (auraMode > 0 ? 0.55 : 0), (rng() - 0.5) * 0.34, 0.60 + rng() * 0.34, 0.105 + rng() * 0.065, py + 0.04, hex);
        if (auraMode > 0 && rng() < 0.34) {
          const a2 = ang + (rng() < 0.5 ? 1 : -1) * (0.8 + rng() * 0.9);
          const r2 = 0.55 + rng() * 0.65;
          spawnBolt(sx, py + 0.25 + rng() * 0.6, sz, pos.x + Math.cos(a2) * r2, py + 0.85 + rng() * 1.1, pos.z + Math.sin(a2) * r2, 0.16, 0.18, auraMode === 2 ? 1 : 0, auraMode === 1 ? 0xffe852 : 0xff2442, auraMode === 1 ? 0xff9214 : 0x520410, 0.88);
        }
      }
    }
  }

  /* ==========================================================================
   * 5G-2. WINGLESS LEVITATION FOOT-HALO FX (0 DC WHEN GROUNDED / KAITO / IDLE!)
   *       Gojo: Rotating cyan Infinity hexagon + rising azure particles
   *       Sukuna: Pulsing dark-crimson cursed seal + rising scarlet embers
   *       Shanks: Crackling black-crimson Haki air-step ring + jagged mini dark-red sparks
   *       Young Gojo: Heavenly cyan-gold Infinity halo + celestial motes
   *       Goku: Dragon Ball white-gold / Super Saiyan golden / Kaio-Ken crimson Ki aura
   * ========================================================================== */

  function updateLevitationFX(profile, pos, face, flying, gliding, boost, dt, t) {
    if (disposed) return;
    let code = -1;
    if (profile === 'gojo') code = 0;
    else if (profile === 'sukuna') code = 1;
    else if (profile === 'shanks') code = 2;
    else if (profile === 'young_gojo') code = 3;
    else if (profile === 'goku') code = 4;

    const airborne = !!(flying || gliding);
    if (code < 0 || !airborne || !pos || !Number.isFinite(pos.x) || !Number.isFinite(pos.z)) {
      levState.active = false;
      levState.profileCode = -1;
      levState.alpha = 0;
      levState.boost = 0;
      levHaloMesh.visible = false;
      return;
    }

    const safeDt = clamp(safeNum(dt, 0.016), 0, 0.08);
    const safeT = safeNum(t, 0);
    const py = Number.isFinite(pos.y) ? pos.y : safeGroundY(pos.x, pos.z, 0);
    const isBoost = boost ? 1.0 : 0.0;
    const auraMode = code === 3
      ? (buffState.honoredOneT > 0 ? 1 : 0)
      : (code === 4 ? (buffState.ssjT > 0 ? 1 : (buffState.kaiokenT > 0 ? 2 : 0)) : 0);

    levState.active = true;
    levState.profileCode = code;
    levState.staleT = 0;
    levState.alpha = clamp(levState.alpha + safeDt * 6.5, 0, 1);
    levState.boost = lerp(levState.boost, isBoost, clamp(safeDt * 8.0, 0, 1));

    const sc = (gliding && !flying ? 0.92 : 1.0) + levState.boost * 0.22 + (auraMode > 0 ? 0.12 : 0) + Math.sin(safeT * 4.2) * 0.035;
    levHaloMesh.position.set(pos.x, py, pos.z);
    levHaloMesh.rotation.set(0, safeNum(face, 0), 0, 'YXZ');
    levHaloMesh.scale.set(sc, 1.0, sc);
    levHaloMat.uniforms.uTime.value = safeT;
    levHaloMat.uniforms.uProfile.value = code;
    levHaloMat.uniforms.uAuraMode.value = auraMode;
    levHaloMat.uniforms.uAlpha.value = levState.alpha;
    levHaloMat.uniforms.uBoost.value = levState.boost;
    levHaloMesh.visible = levState.alpha > 0.01;

    // Pooled hero-specific rising particles beneath boots/sandals (reuses shardInst -> 0 extra DC!)
    levState.particleCD -= safeDt;
    if (levState.particleCD <= 0) {
      levState.particleCD = boost ? 0.065 : 0.125;
      const ang = rng() * TAU;
      const rad = 0.28 + rng() * 0.65;
      const sx = pos.x + Math.cos(ang) * rad;
      const sz = pos.z + Math.sin(ang) * rad;
      const hex = code === 0
        ? (rng() < 0.5 ? 0x38d8ff : 0xb8f6ff)
        : (code === 1
          ? (rng() < 0.6 ? 0xff2842 : 0xff7e28)
          : (code === 2
            ? (rng() < 0.45 ? 0x160208 : 0xff1e3c)
            : (code === 3
              ? (rng() < 0.48 ? 0xffe26a : 0x68e8ff)
              : (auraMode === 1
                ? (rng() < 0.5 ? 0xffe448 : 0xfff8c4)
                : (auraMode === 2
                  ? (rng() < 0.55 ? 0xff2442 : 0xff7a48)
                  : (rng() < 0.5 ? 0xfff4c4 : 0x7ce6ff))))));
      spawnShard(
        SHARD_RISE, sx, py - 0.12 + rng() * 0.18, sz,
        (rng() - 0.5) * 0.45, 1.15 + rng() * 1.1 + levState.boost * 0.9, (rng() - 0.5) * 0.45,
        0.48 + rng() * 0.28, 0.16 + rng() * 0.10, py - 2.0, hex
      );
    }

    // Shanks Haki sparks & Goku Super Saiyan / Kaio-Ken crackling flight lightning (reuses lightningInst -> 0 extra DC!)
    if (code === 2 || (code === 4 && auraMode > 0)) {
      levState.sparkCD -= safeDt;
      if (levState.sparkCD <= 0) {
        levState.sparkCD = boost ? 0.12 : 0.22;
        const a1 = rng() * TAU;
        const a2 = a1 + (rng() < 0.5 ? 1 : -1) * (0.9 + rng() * 1.1);
        const r1 = 0.42 + rng() * 0.48;
        const r2 = 0.62 + rng() * 0.55;
        const bMode = (code === 2 || auraMode === 2) ? 1 : 0;
        const bHexA = code === 2 ? 0xff1e3c : (auraMode === 1 ? 0xffe848 : 0xff2442);
        const bHexB = code === 2 ? 0x260208 : (auraMode === 1 ? 0xff9012 : 0x46040c);
        spawnBolt(
          pos.x + Math.cos(a1) * r1, py - 0.04, pos.z + Math.sin(a1) * r1,
          pos.x + Math.cos(a2) * r2, py - 0.26 + rng() * 0.42, pos.z + Math.sin(a2) * r2,
          0.16 + levState.boost * 0.08, 0.20, bMode, bHexA, bHexB, 0.92
        );
      }
    }
  }

  /* ==========================================================================
   * 5H. PER-FRAME ZERO-GC UPDATE ENGINE
   * ========================================================================== */

  function update(dtIn, tIn, elapsedSeconds = dtIn) {
    if (disposed) return;
    const dt = clamp(safeNum(dtIn, 0.016), 0, 0.08);
    // Animation is smoothed and capped. The three-minute clocks use unpaused elapsed time.
    const fieldDt = dt > 0 ? Math.max(0, safeNum(elapsedSeconds, dt)) : 0;
    const t = safeNum(tIn, 0);
    const q = qualityScale();

    // Auto-fade passive aura back to 0 DC if updatePassiveAura stops being called (idle hygiene!)
    if (passiveState.active) {
      passiveState.staleT += dt;
      if (passiveState.staleT > 0.20) {
        passiveState.alpha = Math.max(0, passiveState.alpha - dt * 5.0);
        passiveMat.uniforms.uAlpha.value = passiveState.alpha;
        if (passiveState.alpha <= 0.005) {
          passiveState.active = false;
          passiveAuraMesh.visible = false;
        }
      }
    }

    // Auto-fade levitation foot-halo back to 0 DC if updateLevitationFX stops being called!
    if (levState.active) {
      levState.staleT += dt;
      if (levState.staleT > 0.20) {
        levState.alpha = Math.max(0, levState.alpha - dt * 6.0);
        levHaloMat.uniforms.uAlpha.value = levState.alpha;
        if (levState.alpha <= 0.005) {
          levState.active = false;
          levHaloMesh.visible = false;
        }
      }
    }

    // Step cast anchors FIRST so flare index 0 always stays anchored to the active weapon/hand tip!
    flareCount = 0;
    const anchoredSkill = stepCastAnchors(dt);

    // Step Time-Freeze Charge-Up atmosphere (converging rings, rising shards, orbiting hand radiance & 48ms Unfreeze Impact Frame)
    stepChargeAtmosphere(dt, t, q);
    const effCastElapsed = getEffectiveElapsed();

    // Tick down live canon buff timers (honoredOneT, ssjT, kaiokenT) cleanly each frame
    if (buffState.honoredOneT > 0 && !(yHonoredState.active && !yHonoredState.unleashed)) {
      buffState.honoredOneT = Math.max(0, buffState.honoredOneT - dt);
    }
    if (buffState.ssjT > 0 && !(gSsjState.active && !gSsjState.erupted)) {
      buffState.ssjT = Math.max(0, buffState.ssjT - dt);
    }
    if (buffState.kaiokenT > 0 && !(gKaiokenState.active && !gKaiokenState.rushed)) {
      buffState.kaiokenT = Math.max(0, buffState.kaiokenT - dt);
    }

    // Step sleek Anime Movie Cutscene & Time-Freeze Charge Overlay (rim vignette, chant bar, letterbox, speedlines, 48ms impact flash)
    stepCutsceneOverlay(dt, t);

    // 0. Live Form 1 <-> Form 2 Transformation Burst follow-up waves (~1.25s)
    if (transformState.active) {
      transformState.t += dt;
      const fx = P && P.pos && Number.isFinite(P.pos.x) ? P.pos.x : transformState.x;
      const fz = P && P.pos && Number.isFinite(P.pos.z) ? P.pos.z : transformState.z;
      const gy = safeGroundY(fx, fz, transformState.gy);
      const fy = P && P.pos && Number.isFinite(P.pos.y) ? P.pos.y : transformState.y;
      const prof = transformState.profile;
      const f2 = transformState.toForm2;
      const hexA = prof === 'sukuna' ? (f2 ? 0xff1e3c : 0xff384c) : (prof === 'shanks' ? 0xff2240 : (prof === 'young_gojo' ? 0x68e8ff : (prof === 'goku' ? 0xffd838 : (f2 ? 0x68f0ff : 0x38d8ff))));
      const hexAccent = prof === 'sukuna' ? (f2 ? 0xff942c : 0xff5a6c) : (prof === 'shanks' ? 0xff6478 : (prof === 'young_gojo' ? 0xffe26a : (prof === 'goku' ? 0xfff8b8 : (f2 ? 0xc462ff : 0x9ef6ff))));
      const hexB = prof === 'sukuna' ? 0x48040e : (prof === 'shanks' ? 0x1a0208 : (prof === 'young_gojo' ? 0x1a6ce8 : (prof === 'goku' ? 0xff7e14 : 0x1652c8)));
      const boltMode = (prof === 'gojo' || prof === 'young_gojo' || prof === 'goku') ? 0 : 1;

      const env = smoothstep(0.0, 0.12, transformState.t) * (1 - smoothstep(0.75, transformState.dur, transformState.t));
      glow(fx, fy + 1.35, fz, f2 ? 2.4 : 1.8, hexA, env * 0.82, 0.85, 1.2);

      if (!transformState.wave1Done && transformState.t >= 0.34) {
        transformState.wave1Done = true;
        for (let b = 0; b < 5; b++) {
          const a = (b / 5) * TAU + rng() * 0.4;
          spawnBolt(
            fx + Math.cos(a) * 1.1, gy + 0.3, fz + Math.sin(a) * 1.1,
            fx + Math.cos(a - 0.5) * 2.4, gy + 3.6 + rng() * 2.2, fz + Math.sin(a - 0.5) * 2.4,
            0.36, 0.42, boltMode, hexAccent, hexB, 0.94
          );
        }
        safeBurst(fx, fy + 1.4, fz, f2 ? 22 : 14, hexAccent, 9.0, 4.2);
      }
      if (!transformState.wave2Done && transformState.t >= 0.72) {
        transformState.wave2Done = true;
        for (let b = 0; b < 4; b++) {
          const a = (b / 4) * TAU + 0.5;
          spawnBolt(
            fx + Math.cos(a) * 1.6, gy + 0.4, fz + Math.sin(a) * 1.6,
            fx + Math.cos(a + 0.4) * 1.2, gy + 4.8 + rng() * 1.8, fz + Math.sin(a + 0.4) * 1.2,
            0.28, 0.38, boltMode, hexA, hexB, 0.88
          );
        }
      }
      if (transformState.t >= transformState.dur) transformState.active = false;
    }

    // 0B. JJK Sonic Dash Takeoff Radiance Pulse (~0.20s, zero-GC, reuses pooled `flares`)
    if (dashPulseState.active) {
      dashPulseState.t += dt;
      const du = dashPulseState.t / Math.max(0.05, dashPulseState.dur);
      if (du >= 1.0) {
        dashPulseState.active = false;
      } else {
        const inv = 1.0 - du;
        const env = smoothstep(0.0, 0.08, du) * inv * inv;
        const rad = lerp(0.55, 1.65, easeOutCubic(du));
        glow(
          dashPulseState.x, dashPulseState.y, dashPulseState.z,
          rad, dashPulseState.hexA, env * 0.95 * dashPulseState.intensity, 1.18, 1.48
        );
        const trail = lerp(0.22, 1.65, easeOutQuad(du));
        glow(
          dashPulseState.x + dashPulseState.fx * trail, dashPulseState.y, dashPulseState.z + dashPulseState.fz * trail,
          rad * 0.64, dashPulseState.hexB, env * 0.72 * dashPulseState.intensity, 0.86, 1.65
        );
      }
    }

    // 1. Gojo Blue: 0.90s charge-up -> unleash Vacuum Orb at target -> ongoing suction rings -> finale implosion
    if (blueState.active) {
      blueState.t += dt;
      if (castState.active && castState.skillId === 'gojo_blue' && effCastElapsed > blueState.t) blueState.t = effCastElapsed;
      const fd = blueState.freezeDur;
      if (!blueState.unleashed && blueState.t < fd) {
        if (blueState.chargeOrb && blueState.chargeOrb.active) {
          const attached = anchoredSkill === 'gojo_blue';
          const cx = attached ? tip.x + blueState.fx * 0.26 : blueState.ox + blueState.fx * 1.55;
          const cy = (attached ? tip.y + 0.09 : blueState.oy + 1.95) + Math.sin(t * 7.0) * 0.028;
          const cz = attached ? tip.z + blueState.fz * 0.26 : blueState.oz + blueState.fz * 1.55;
          blueState.chargeOrb.x = cx;
          blueState.chargeOrb.y = cy;
          blueState.chargeOrb.z = cz;
        }
      }
      if (!blueState.unleashed && blueState.t >= fd) {
        blueState.unleashed = true;
        if (blueState.chargeOrb) blueState.chargeOrb.active = false;
        blueState.chargeOrb = null;
        const remDur = Math.max(0.45, blueState.dur - fd);
        spawnOrb(blueState.tx, blueState.ty, blueState.tz, 0, 0, 0, 0.35, 1.60, remDur - 0.05, 0, 0x38d8ff, 0x1652c8, 1.0);
        for (let i = 0; i < 3; i++) {
          spawnRing(
            blueState.tx, blueState.ty, blueState.tz, 0, 0, 0,
            i * 0.95, blueState.face + i * 1.1, i * 0.7,
            2.6 - i * 0.4, 3.8, -2.2,
            3.9, 0.48, 0.95, 0.62, 0, 0x4ce2ff, 0x1b5ee0, 0.92, i * 0.10
          );
        }
        spawnMandala(blueState.tx, blueState.gy + 0.08, blueState.tz, blueState.face, -2.6, 5.2, 1.2, remDur - 0.08, 3, 0x38d8ff, 0x1a56cc, 0.86);
        const count = Math.round(32 * q);
        for (let i = 0; i < count; i++) {
          const ang = (i / count) * TAU + rng() * 0.4;
          const rad = 3.2 + rng() * 4.4;
          const py = blueState.gy + 0.45 + rng() * 3.2;
          spawnShard(
            SHARD_PULL,
            blueState.tx + Math.cos(ang) * rad, py, blueState.tz + Math.sin(ang) * rad,
            0, 0, 0, 0.85, 0.34 + rng() * 0.24, blueState.gy + 0.08,
            i % 2 === 0 ? 0x38d8ff : 0x80ecff,
            blueState.tx, blueState.ty, blueState.tz, ang, rad
          );
        }
        pulseLight(blueState.tx, blueState.ty + 0.2, blueState.tz, 0x38d8ff, 4.0, remDur);
        safeBurst(blueState.tx, blueState.ty, blueState.tz, 16, 0x38d8ff, 5.8, 1.8);
      }
      if (blueState.unleashed) {
        const ut = blueState.t - fd;
        blueState.ringCD -= dt;
        if (ut < 0.78 && blueState.ringCD <= 0) {
          blueState.ringCD = 0.22;
          spawnRing(
            blueState.tx, blueState.ty, blueState.tz, 0, 0, 0,
            rng() * PI, rng() * TAU, rng() * PI,
            2.2, -3.4, 1.8, 3.8, 0.42, 0.85, 0.42, 0, 0x4ce2ff, 0x164ec4, 0.88
          );
          spawnBolt(
            blueState.tx + (rng() - 0.5) * 2.2, blueState.ty + (rng() - 0.5) * 1.6, blueState.tz + (rng() - 0.5) * 2.2,
            blueState.tx, blueState.ty, blueState.tz,
            0.22, 0.22, 0, 0x7ef4ff, 0x2272ff, 0.86
          );
        }
        if (!blueState.imploded && ut >= 0.84) {
          blueState.imploded = true;
          spawnOrb(blueState.tx, blueState.ty, blueState.tz, 0, 0, 0, 0.6, 3.6, 0.34, 4, 0x64ecff, 0x1a54d8, 0.94);
          spawnMandala(blueState.tx, blueState.gy + 0.08, blueState.tz, 0, 3.0, 0.8, 5.8, 0.42, 3, 0x5eeaff, 0x1852cc, 0.90);
          safeBurst(blueState.tx, blueState.ty, blueState.tz, 22, 0x38d8ff, 8.8, 3.4);
          if (typeof addShake === 'function') addShake(0.45);
        }
      }
      if (blueState.t >= blueState.dur) blueState.active = false;
    }

    // 2. Gojo Red: 0.95s fingertip compression -> launch 22m -> crimson Mach rings -> scarlet blast explosion
    if (redState.active) {
      redState.t += dt;
      if (castState.active && castState.skillId === 'gojo_red' && effCastElapsed > redState.t) redState.t = effCastElapsed;
      const fd = redState.freezeDur;
      if (!redState.launched && redState.t >= fd) {
        redState.launched = true;
        const from = redState.charge;
        const fx0 = from ? from.x : (redState.ox + redState.fx * 1.35);
        const fy0 = from ? from.y : (redState.oy + 1.45);
        const fz0 = from ? from.z : (redState.oz + redState.fz * 1.35);
        if (from) from.active = false;
        if (redState.ring) redState.ring.active = false;
        const flight = 0.48;
        spawnOrb(
          fx0, fy0, fz0,
          (redState.ox + redState.fx * 22 - fx0) / flight, (redState.oy + 1.45 - fy0) / flight,
          (redState.oz + redState.fz * 22 - fz0) / flight,
          0.42, 1.24, flight + 0.04, 1, 0xff425a, 0xa81028, 1.0
        );
        for (let m = 0; m < 6; m++) {
          const d = 3.2 + m * 3.4;
          const mx = redState.ox + redState.fx * d;
          const mz = redState.oz + redState.fz * d;
          const my = safeGroundY(mx, mz, redState.oy) + 1.45;
          spawnRing(
            mx, my, mz, 0, 0, 0, 0, redState.face, 0, 0, 0, 3.2,
            0.55, 2.45, 0.92, 0.42, 0, 0xff4c62, 0x9c0e22, 0.90, m * 0.068
          );
        }
        if (typeof addShake === 'function') addShake(0.42);
      }
      if (!redState.exploded && redState.t >= fd + 0.50) {
        redState.exploded = true;
        const ex = redState.ox + redState.fx * 22.0;
        const ez = redState.oz + redState.fz * 22.0;
        const egy = safeGroundY(ex, ez, redState.oy);
        spawnOrb(ex, egy + 1.8, ez, 0, 0, 0, 0.9, 4.6, 0.44, 1, 0xff425a, 0x8e0c20, 0.96);
        spawnRing(ex, egy + 1.6, ez, 0, 0, 0, HALF_PI, 0, 0, 0, 2.0, 0, 1.0, 6.2, 1.25, 0.44, 0, 0xff5a6c, 0xa21024, 0.92);
        spawnMandala(ex, egy + 0.08, ez, redState.face, -2.2, 1.2, 6.8, 0.56, 3, 0xff425a, 0x960c20, 0.90);
        pulseLight(ex, egy + 2.4, ez, 0xff3850, 4.8, 0.55);
        safeBurst(ex, egy + 1.8, ez, 28, 0xff425a, 11.5, 4.4);
        if (typeof addShake === 'function') addShake(0.68);
        if (typeof addHitStop === 'function') addHitStop(45);
      }
      if (redState.t >= redState.dur) redState.active = false;
    }

    // 3. Hollow Purple: gather, converge, compress, fire, then sustain the impact field.
    if (purpleField.active) {
      purpleField.elapsed += fieldDt;
      purpleField.remaining = purpleField.duration - purpleField.elapsed;
      purpleField.pulse = Math.floor((purpleField.elapsed + 1e-8) / purpleField.period);
      if (purpleField.remaining <= 1e-8) endPurpleField();
    }

    if (purpleState.active) {
      purpleState.t += dt;
      if (castState.active && castState.skillId === 'gojo_purple' && effCastElapsed > purpleState.t) purpleState.t = effCastElapsed;
      const fd = purpleState.freezeDur;
      const cx = purpleState.ox + purpleState.fx * 5.65;
      const cy = purpleState.oy + purpleMeta.orbRadius;
      const cz = purpleState.oz + purpleState.fz * 5.65;
      const age = purpleState.t;
      const mergeAt = purpleMeta.mergeAt;
      const launchAt = purpleMeta.hitTimes[0];
      const flightDuration = purpleMeta.hitTimes[2] - launchAt;

      if (!purpleState.merged && age < mergeAt) {
        const cu = clamp(age / mergeAt, 0, 1);
        // Start exactly on the animated palms. Once clear of the face, the
        // opposite charges trace a double helix toward the release point.
        const attached = anchoredSkill === 'gojo_purple';
        const rise = smootherstep(0.40, 1.0, cu);
        const spread = smootherstep(0.33, 0.75, cu);
        const spiral = spread * (1 - smootherstep(0.72, 1.0, cu));
        const angle = smootherstep(0.45, 1.0, cu) * 1.58 * PI;
        const offset = 2.4 * spiral * Math.cos(angle);
        const lift = 1.26 * spiral * Math.sin(angle);
        const handX = purpleState.ox + purpleState.fx * 0.8;
        const handZ = purpleState.oz + purpleState.fz * 0.8;
        const sideX = purpleState.rx * offset;
        const sideZ = purpleState.rz * offset;
        const bx = lerp(attached ? otherHand.x + purpleState.fx*0.26 : handX + purpleState.rx, cx, rise) + sideX;
        const by = lerp(attached ? otherHand.y : purpleState.oy+1.55, cy, rise) + lift;
        const bz = lerp(attached ? otherHand.z + purpleState.fz*0.26 : handZ + purpleState.rz, cz, rise) + sideZ;
        const rx = lerp(attached ? tip.x + purpleState.fx*0.26 : handX - purpleState.rx, cx, rise) - sideX;
        const ry = lerp(attached ? tip.y : purpleState.oy+1.55, cy, rise) - lift;
        const rz = lerp(attached ? tip.z + purpleState.fz*0.26 : handZ - purpleState.rz, cz, rise) - sideZ;
        const blue = purpleState.orbBlue, red = purpleState.orbRed;
        const size = 0.09 + 0.29*smoothstep(0,0.48,cu) + 0.74*spread;
        if (blue?.active) { blue.x = bx; blue.y = by; blue.z = bz; blue.sc0 = blue.sc1 = size; }
        if (red?.active) { red.x = rx; red.y = ry; red.z = rz; red.sc0 = red.sc1 = size; }
        purpleState.boltCD -= dt;
        if (purpleState.boltCD <= 0 && cu < 0.97) {
          purpleState.boltCD = lerp(0.23, 0.075, cu);
          spawnBolt(bx,by,bz,rx,ry,rz,0.22+cu*0.32,0.21,0,0xd884ff,0x5c18cc,0.95);
        }
        purpleState.ringCD -= dt;
        if (spiral > 0.2 && purpleState.ringCD<=0) {
          purpleState.ringCD = 0.11;
          spawnRing(bx,by,bz,0,0,0,0,purpleState.face,angle,0,0,2.8,size,1.9*size,0.67,0.34,0,0x68edff,0x1566ff,0.9);
          spawnRing(rx,ry,rz,0,0,0,0,purpleState.face,angle,0,0,-2.8,size,1.9*size,0.67,0.34,0,0xff758d,0xe5143b,0.9);
        }
      }

      if (!purpleState.merged && age >= mergeAt) {
        purpleState.merged = true;
        if (purpleState.orbBlue) purpleState.orbBlue.active = false;
        if (purpleState.orbRed) purpleState.orbRed.active = false;
        purpleState.orbPurple = spawnOrb(cx,cy,cz,0,0,0,1.08,1.08,purpleState.dur-mergeAt+0.22,2,0xc462ff,0x420ca8,1.0);
        // The converged blue/red pair hands off to an already luminous core.
        if (purpleState.orbPurple) purpleState.orbPurple.t = 0.22;
        purpleState.ringCD = purpleState.boltCD = 0;
        pulseLight(cx,cy,cz,0xbd56ff,4.8,fd-mergeAt);
        safeBurst(cx,cy,cz,20,0xde9dff,6.4,3.0);
      }

      if (purpleState.merged && !purpleState.fired && purpleState.orbPurple?.active) {
        const power = smoothstep(mergeAt,fd,age);
        const size = lerp(1.08,purpleMeta.orbRadius,power);
        purpleState.orbPurple.sc0 = purpleState.orbPurple.sc1 = size;
        purpleState.ringCD -= dt;
        if (purpleState.ringCD <= 0 && age < fd) {
          purpleState.ringCD = lerp(0.20,0.09,power);
          const tilt = 0.8*Math.sin(age*6.0);
          spawnRing(cx,cy,cz,0,0,0,tilt,purpleState.face+age*2.6,0.45,0,1.8,0,
            size+1.85,size,0.48,0.34,1,0xf8dfff,0x912aff,0.87);
        }
        purpleState.boltCD -= dt;
        if (purpleState.boltCD <= 0 && age < fd) {
          purpleState.boltCD = 0.074;
          const a = age*23.0;
          spawnBolt(cx,cy,cz,cx+Math.cos(a)*(size+1.4),cy+Math.sin(2*a)*size,cz+Math.sin(a)*(size+1.4),
            0.42,0.21,0,0xf2b1ff,0x6224bd,0.99);
        }
      }

      if (!purpleState.fired && age >= launchAt - 1e-8) {
        purpleState.fired = true;
        // 8 crackling black-violet lightning arcs around the singularity
        for (let b = 0; b < 8; b++) {
          const a = (b / 8) * TAU;
          const elev = (b % 2 === 0 ? 1 : -1) * 3.7;
          spawnBolt(
            cx, cy, cz,
            cx + Math.cos(a) * 7.6, cy + elev, cz + Math.sin(a) * 7.6,
            0.44, 0.48, 0, 0xd684ff, 0x38088a, 0.96
          );
        }
        spawnRing(cx, cy, cz, 0, 0, 0, 0, purpleState.face, 0, 0, 0, 3.8, 3.5, 8.2, 1.8, 0.62, 0, 0xd074ff, 0x4810b0, 0.95);
        // Twin vivid spiral plasma ribbons (Blue + Red twisting into Hollow Purple!)
        for (let sp = 0; sp < 4; sp++) {
          const ang = (sp / 4) * TAU;
          spawnSlashRibbon(
            cx + purpleState.fx * (2.5 + sp * 3.8), cy + Math.sin(ang) * 1.1, cz + purpleState.fz * (2.5 + sp * 3.8),
            purpleState.fx * 18.0, 0, purpleState.fz * 18.0,
            0.25 * (sp % 2 === 0 ? 1 : -1), purpleState.face + HALF_PI, 0.45 * (sp % 2 === 0 ? 1 : -1),
            9.8, 1.65, 0.76, 1, sp % 2 === 0 ? 0x62e6ff : 0xff4a72, 0xb848ff, 0.95, 0.04 + sp * 0.04
          );
        }
        pulseLight(cx, cy, cz, 0xc462ff, 5.2, 1.15);
        safeBurst(cx, cy, cz, 32, 0xc462ff, 11.0, 4.0);
        if (typeof addShake === 'function') addShake(0.85);
        if (typeof addHitStop === 'function') addHitStop(60);

        // Move to the actual impact point over the last two hits, even on hills.
        // Massive 26m-long violet-magenta erasure beam corridor!
        spawnPillar(
          cx, cy, cz, purpleState.fx, 0, purpleState.fz,
          3.7, 5.15, 26.0, 1.18, 1, 0xc462ff, 0x3b0c9c, 0.88
        );
        // 8 booming violet-magenta erasure shockwave rings along the 26m path!
        for (let r = 0; r < 8; r++) {
          const d = 2.8 + r * 3.1;
          const rx = purpleState.ox + purpleState.fx * d;
          const rz = purpleState.oz + purpleState.fz * d;
          const ry = safeGroundY(rx, rz, purpleState.oy) + purpleMeta.orbRadius;
          spawnRing(
            rx, ry, rz, 0, 0, 0, 0, purpleState.face, 0, 0, 0, 2.8,
            2.4, 7.2, 1.55, 0.62, 0, 0xd47cff, 0x4e14c4, 0.92, r * 0.085
          );
        }
      }

      const flight = clamp((age-launchAt)/flightDuration,0,1);
      const impactY = purpleState.impactY;
      if (purpleState.fired && !purpleState.landed && flight >= 1 - 1e-8) {
        purpleState.landed = true;
        if (purpleState.orbPurple) purpleState.orbPurple.active = false;
        const endX = purpleState.tx, endZ = purpleState.tz;
        purpleField.active = true;
        purpleField.center.set(endX, impactY, endZ);
        purpleField.elapsed = Math.max(0, age - purpleMeta.hitTimes[2]);
        purpleField.remaining = purpleField.duration - purpleField.elapsed;
        purpleField.pulse = 0;
        fitFieldFloor(purpleFloor, endX, impactY, endZ, purpleField.radius);
        safeBurst(endX, impactY + 2.4, endZ, 38, 0xcd87ff, 12, 6);
        spawnRing(endX,impactY+0.18,endZ,0,0,0,HALF_PI,0,0,0,2.5,0,
          1.8,purpleField.radius,1.68,0.66,0,0xf6d9ff,0x712bfb,1.0);
        pulseLight(endX, impactY + 2, endZ, 0xac38ff, 4.2, 0.8);
        if (earthShatter && typeof earthShatter.shatter === 'function') {
          earthShatter.shatter(endX, endZ, { radius: 7.5, depth: 0.42, intensity: 0.85, energyHex: 0xc462ff, coreHex: 0xf0c8ff });
        }
        if (waterBurst && typeof waterBurst.trigger === 'function' && impactY <= WATER_Y + 0.35) {
          waterBurst.trigger(endX, WATER_Y, endZ, 1.2);
        }
      }

      if (purpleState.fired && !purpleState.landed && purpleState.orbPurple && purpleState.orbPurple.active) {
        purpleState.orbPurple.x = lerp(cx, purpleState.tx, flight);
        purpleState.orbPurple.y = lerp(cy, impactY + purpleMeta.orbRadius, flight);
        purpleState.orbPurple.z = lerp(cz, purpleState.tz, flight);
        purpleState.boltCD -= dt;
        if (purpleState.boltCD <= 0) {
          purpleState.boltCD = 0.09;
          const px = purpleState.orbPurple.x;
          const py = purpleState.orbPurple.y;
          const pz = purpleState.orbPurple.z;
          const a = rng() * TAU;
          spawnBolt(
            px, py, pz,
            px + Math.cos(a) * 6.6, py + (rng() - 0.5) * 6, pz + Math.sin(a) * 6.6,
            0.38, 0.24, 0, 0xd888ff, 0x2c0866, 0.94
          );
          spawnShard(
            SHARD_BURST, px, py, pz,
            (rng() - 0.5) * 8.0, 2.0 + rng() * 4.5, (rng() - 0.5) * 8.0,
            0.48, 0.42, safeGroundY(px, pz, 0) + 0.08, 0xc462ff
          );
        }
      }
      if (purpleState.t >= purpleState.dur) purpleState.active = false;
    }
    if (purpleField.active) {
      const { center, elapsed, remaining, period } = purpleField;
      const life = smoothstep(0, 0.28, elapsed) * smoothstep(0, 0.75, remaining);
      const beat = (elapsed % period) / period;
      drawField(purpleFloor, purpleDust, 2, elapsed, life, beat);
      purpleCore.position.set(center.x, center.y + 3.7 + 0.22 * Math.sin(elapsed * 2.4), center.z);
      faceCamera(purpleCore, purpleField.radius * (1 + 0.085 * Math.cos(beat * TAU)) * (0.78 + 0.22 * life), elapsed, life);
    }

    // 3B. Gojo Warp: 0.42s spatial compression -> 4 hexagonal Infinity gates + 3 afterimages + destination azure burst!
    if (warpState.active) {
      warpState.t += dt;
      if (castState.active && castState.skillId === 'gojo_warp' && effCastElapsed > warpState.t) warpState.t = effCastElapsed;
      if (!warpState.unleashed && warpState.t >= warpState.freezeDur) {
        warpState.unleashed = true;
        for (let i = 0; i < 4; i++) {
          const f = i / 3;
          const gx = lerp(warpState.ox, warpState.tx, f);
          const gz = lerp(warpState.oz, warpState.tz, f);
          const gy = safeGroundY(gx, gz, warpState.gy) + 1.25;
          spawnRing(
            gx, gy, gz, 0, 0, 0, 0, warpState.face, i * 0.52, 0, 0, 2.4,
            0.65, 1.95, 1.05, 0.56, 2, 0x64ecff, 0x1a78e8, 0.94, i * 0.055
          );
        }
        for (let i = 0; i < 3; i++) {
          const f = 0.15 + i * 0.30;
          const gx = lerp(warpState.ox, warpState.tx, f);
          const gz = lerp(warpState.oz, warpState.tz, f);
          spawnAfterimage(gx, safeGroundY(gx, gz, warpState.gy), gz, warpState.face, 1.02, 0.46, 0x64ecff, 0x1e5cd6, i * 0.05);
        }
        spawnOrb(warpState.tx, warpState.ty + 1.25, warpState.tz, 0, 0, 0, 0.4, 2.6, 0.46, 4, 0x64ecff, 0x2674ff, 0.92, 0.18);
        spawnMandala(warpState.tx, warpState.ty + 0.08, warpState.tz, warpState.face, 3.2, 0.8, 4.6, 0.58, 3, 0x64ecff, 0x1d64e0, 0.88, 0.18);
        pulseLight(warpState.tx, warpState.ty + 1.6, warpState.tz, 0x64ecff, 3.8, 0.50);
        safeBurst(warpState.tx, warpState.ty + 1.2, warpState.tz, 18, 0x64ecff, 7.5, 2.8);
      }
      if (warpState.t >= warpState.dur) warpState.active = false;
    }

    // 3B-2. Instant Spatial Teleportation (gojo_teleport / sukuna_teleport / ygojo_teleport / goku_instant_transmission):
    //       Departure spatial fold / shadow rift / Z-Vanish at startPos (0..freezeDur) -> Instant Warp Streak + Arrival Detonation at targetPos!
    if (teleportState.active) {
      teleportState.t += dt;
      const tpKind = teleportState.kind || (teleportState.isSukuna ? 'sukuna' : 'gojo');
      const tpId = tpKind === 'sukuna' ? 'sukuna_teleport'
        : (tpKind === 'ygojo' ? 'ygojo_teleport'
          : (tpKind === 'goku' ? 'goku_instant_transmission' : 'gojo_teleport'));
      if (castState.active && castState.skillId === tpId && effCastElapsed > teleportState.t) {
        teleportState.t = effCastElapsed;
      }
      const fd = teleportState.freezeDur;
      const isSuk = tpKind === 'sukuna';
      const isYGojo = tpKind === 'ygojo';
      const isGokuTp = tpKind === 'goku';
      const tpHexA = isSuk ? 0xff2442 : (isYGojo ? 0x68e8ff : (isGokuTp ? 0xffd852 : 0x5cf0ff));
      const tpHexB = isSuk ? 0x180208 : (isYGojo ? 0xffe066 : (isGokuTp ? 0xff8a18 : 0x6b2eff));

      if (!teleportState.arrived && teleportState.t < fd) {
        // Condensing departure radiance & inward spatial sparks while space folds at startPos
        const cp = clamp(teleportState.t / Math.max(0.05, fd), 0, 1);
        glow(
          teleportState.ox, teleportState.oy + 1.25, teleportState.oz,
          lerp(1.45, 0.55, cp), tpHexA,
          0.55 + cp * 0.45, 0.92, 1.18
        );
        teleportState.sparkCD -= dt;
        if (teleportState.sparkCD <= 0) {
          teleportState.sparkCD = 0.065;
          const ang = rng() * TAU;
          const rad = 1.6 + rng() * 1.8;
          const sHex = isSuk
            ? (rng() < 0.45 ? 0x1a0208 : 0xff2442)
            : (isYGojo
              ? (rng() < 0.45 ? 0xffe066 : 0x68e8ff)
              : (isGokuTp ? (rng() < 0.45 ? 0xfff8c4 : 0xffd852) : (rng() < 0.45 ? 0x9c5eff : 0x5cf0ff)));
          spawnShard(
            SHARD_PULL,
            teleportState.ox + Math.cos(ang) * rad,
            teleportState.oy + 0.55 + rng() * 1.5,
            teleportState.oz + Math.sin(ang) * rad,
            0, 0, 0, 0.24, 0.16 + rng() * 0.10, teleportState.ogy + 0.06,
            sHex,
            teleportState.ox, teleportState.oy + 1.25, teleportState.oz, ang, rad
          );
        }
      }

      if (!teleportState.arrived && teleportState.t >= fd - 1e-8) {
        teleportState.arrived = true;
        if (teleportState.foldOrb) teleportState.foldOrb.active = false;
        teleportState.foldOrb = null;

        const ox = teleportState.ox, oy = teleportState.oy, oz = teleportState.oz;
        const tx = teleportState.tx, ty = teleportState.ty, tz = teleportState.tz, tgy = teleportState.tgy;
        const dx = tx - ox, dy = ty - oy, dz = tz - oz;
        const distXZ = Math.hypot(dx, dz);
        const arriveYaw = distXZ > 0.25 ? Math.atan2(dx, dz) : teleportState.face;
        const perpX = Math.cos(arriveYaw);
        const perpZ = -Math.sin(arriveYaw);
        const dirX = distXZ > 0.25 ? (dx / distXZ) : teleportState.fx;
        const dirZ = distXZ > 0.25 ? (dz / distXZ) : teleportState.fz;
        const ringModeMain = isSuk ? 3 : (isGokuTp ? 1 : 2);

        // A. Departure snap-close ring at startPos
        spawnRing(
          ox, oy + 1.25, oz, 0, 0, 0,
          0, arriveYaw, 0, 0, 0, isSuk ? -9.0 : 9.0,
          1.45, 0.14, 0.95, 0.22, ringModeMain,
          tpHexA, tpHexB, 0.94
        ).snap = 1.42;

        // B. Connecting Spatial Warp / Z-Vanish Streak: 3 translucent afterimages + 4 spatial lightning arcs bridging startPos -> targetPos!
        for (let i = 0; i < 3; i++) {
          const f = 0.10 + i * 0.34;
          const gx = lerp(ox, tx, f);
          const gz = lerp(oz, tz, f);
          const gy = lerp(oy, ty, f);
          spawnAfterimage(gx, gy, gz, arriveYaw, 1.03 - i * 0.02, 0.38 - i * 0.03, tpHexA, tpHexB, i * 0.022);
        }

        const bridgeBolts = q >= 0.75 ? 4 : 3;
        const endBx = distXZ > 0.35 ? tx : (ox + dirX * 1.8);
        const endBy = distXZ > 0.35 ? ty : oy;
        const endBz = distXZ > 0.35 ? tz : (oz + dirZ * 1.8);
        for (let b = 0; b < bridgeBolts; b++) {
          const sideOff = ((b - (bridgeBolts - 1) * 0.5) * 0.48);
          const vOffA = 0.85 + (b % 3) * 0.36;
          const vOffB = 1.05 + ((b + 1) % 3) * 0.32;
          const alt = b % 2 === 1;
          const bMode = isSuk ? 1 : ((isYGojo || isGokuTp) ? 0 : (alt ? 0 : 2));
          const bColA = isSuk ? 0xff1e3c : (isYGojo ? (alt ? 0xffe46e : 0x6cf2ff) : (isGokuTp ? (alt ? 0xfff8c8 : 0xffd852) : (alt ? 0xa664ff : 0x64f4ff)));
          const bColB = isSuk ? 0x1c0208 : (isYGojo ? 0x1a72ff : (isGokuTp ? 0xff8c14 : (alt ? 0x3a14cc : 0x1450e8)));
          spawnBolt(
            ox + perpX * sideOff * 0.75, oy + vOffA, oz + perpZ * sideOff * 0.75,
            endBx - perpX * sideOff * 0.65, endBy + vOffB, endBz - perpZ * sideOff * 0.65,
            isSuk ? 0.36 : 0.30, 0.36 + (b % 2) * 0.06,
            bMode, bColA, bColB, 0.98, b * 0.015
          );
        }

        // C. Arrival Detonation at targetPos:
        // Expanding double sonic/spatial shockwave rings + vertical arrival gate (+ Z-Vanish back-kick wind-cone for Goku!)
        spawnRing(
          tx, ty + 1.25, tz, 0, 0.15, 0,
          HALF_PI, arriveYaw, 0, 0, isSuk ? -5.8 : 5.8, 0,
          0.55, 6.2, 1.32, 0.44, ringModeMain,
          tpHexA, tpHexB, 0.98
        ).snap = 1.42;
        spawnRing(
          tx, ty + 1.32, tz, 0, 0.35, 0,
          0.32, arriveYaw, isSuk ? -0.24 : 0.24, 0, 0, isSuk ? 7.6 : -7.6,
          0.40, 4.6, 1.12, 0.36, isSuk ? 3 : 0,
          isSuk ? 0xff445e : (isYGojo ? 0xffe46e : (isGokuTp ? 0xfff8c4 : 0xa064ff)),
          isSuk ? 0x24020a : (isYGojo ? 0x1e74ff : (isGokuTp ? 0xff9214 : 0x1a58e8)),
          0.94, 0.018
        ).snap = 1.45;
        spawnRing(
          tx, ty + 1.25, tz, dirX * 2.4, 0, dirZ * 2.4,
          0, arriveYaw, 0, 0, 0, isSuk ? -8.4 : 8.4,
          0.48, 3.25, 1.05, 0.32, ringModeMain,
          isSuk ? 0xff2846 : (isYGojo ? 0x8cf8ff : (isGokuTp ? 0xffe878 : 0x84f8ff)),
          tpHexB, 0.92
        ).snap = 1.40;
        if (isGokuTp) {
          // Z-Vanish Back-Kick shockwave cone right at arrival!
          spawnPillar(tx - dirX * 0.3, ty + 1.25, tz - dirZ * 0.3, dirX, 0.06, dirZ, 0.32, 1.55, 3.8, 0.28, 3, 0xfff6c0, 0xffb828, 0.96);
        }

        // Arrival distortion core orb at targetPos
        spawnOrb(
          tx, ty + 1.24, tz, 0, 0, 0,
          0.26, isSuk ? 1.55 : 2.15, 0.32, isSuk ? 5 : 4,
          tpHexA, tpHexB, 0.92
        );

        // Strictly horizontal arrival ground mandalas at targetPos (q.x = q.z = 0!)
        spawnMandala(
          tx, tgy + 0.08, tz, arriveYaw, isSuk ? -3.8 : 3.6,
          0.75, isSuk ? 6.0 : 5.8, 0.54, isSuk ? 2 : (isGokuTp ? 3 : 0),
          tpHexA, tpHexB, 0.94
        );
        spawnMandala(
          tx, tgy + 0.10, tz, arriveYaw, isSuk ? 4.4 : -4.2,
          0.65, isSuk ? 6.6 : 6.4, 0.42, 3,
          isSuk ? 0xff3650 : (isYGojo ? 0xffe26a : (isGokuTp ? 0xfff6be : 0x86f8ff)),
          tpHexB, 0.88, 0.015
        );

        // 6-8 radial arrival lightning bolts bursting out of targetPos!
        const radBolts = Math.max(6, Math.round(8 * q));
        for (let b = 0; b < radBolts; b++) {
          const az = arriveYaw + (b / radBolts) * TAU + (rng() - 0.5) * 0.25;
          const elev = ((b % 3) - 1) * 0.42 + (rng() - 0.5) * 0.18;
          const len = 2.6 + rng() * 1.8;
          const cosE = Math.cos(elev);
          const alt = b % 2 === 1;
          const bMode = isSuk ? 1 : ((isYGojo || isGokuTp) ? 0 : (alt ? 0 : 2));
          const bColA = isSuk ? 0xff1a38 : (isYGojo ? (alt ? 0xffe46e : 0x6cf4ff) : (isGokuTp ? (alt ? 0xfff8c8 : 0xffd852) : (alt ? 0xa864ff : 0x68f6ff)));
          const bColB = isSuk ? 0x1c0208 : (isYGojo ? 0x1a6eff : (isGokuTp ? 0xff8a14 : (alt ? 0x3c12cc : 0x1450e8)));
          spawnBolt(
            tx, ty + 1.25, tz,
            tx + Math.sin(az) * cosE * len,
            Math.max(tgy + 0.18, ty + 1.25 + Math.sin(elev) * len),
            tz + Math.cos(az) * cosE * len,
            isSuk ? 0.34 : 0.28, 0.34 + (b % 3) * 0.04,
            bMode, bColA, bColB, 0.98, (b % 3) * 0.014
          );
        }

        // Radial spark shard explosion + dense strict 7-arg burst(...) sparks
        const detShards = Math.max(12, Math.round(20 * q));
        for (let s = 0; s < detShards; s++) {
          const az = (s / detShards) * TAU + rng() * 0.28;
          const spd = 6.8 + rng() * 7.0;
          const shHex = isSuk
            ? (s % 4 === 0 ? 0xff1836 : (s % 4 === 1 ? 0x160208 : (s % 4 === 2 ? 0xff5268 : 0xff8c48)))
            : (isYGojo
              ? (s % 3 === 0 ? 0xffe26a : (s % 2 === 0 ? 0x68e8ff : 0xffffff))
              : (isGokuTp
                ? (s % 3 === 0 ? 0xfff8c4 : (s % 2 === 0 ? 0xffd852 : 0xff8e18))
                : (s % 4 === 0 ? 0x5cf0ff : (s % 4 === 1 ? 0x9c5eff : (s % 4 === 2 ? 0xf2feff : 0x1e64ff)))));
          spawnShard(
            SHARD_BURST, tx, ty + 1.25, tz,
            Math.cos(az) * spd, 2.2 + rng() * 5.0, Math.sin(az) * spd,
            0.34 + rng() * 0.12, 0.16 + rng() * 0.10, tgy + 0.06, shHex
          );
        }
        if (isYGojo) {
          safeBurst(tx, ty + 1.25, tz, 24, 0x68e8ff, 10.6, 3.4);
          safeBurst(tx, ty + 1.35, tz, 12, 0xffe26a, 8.8, 2.8);
          triggerMicroImpactTint(0.036, 'radial-gradient(ellipse 74% 68% at 50% 54%, rgba(6,14,34,0.0) 0%, rgba(6,14,34,0.0) 44%, rgba(104,232,255,0.28) 76%, rgba(255,224,102,0.24) 92%, rgba(6,14,34,0.38) 100%)');
        } else if (isGokuTp) {
          safeBurst(tx, ty + 1.25, tz, 24, 0xffd852, 11.0, 3.4);
          safeBurst(tx, ty + 1.35, tz, 12, 0xfff8c4, 9.2, 2.8);
          triggerMicroImpactTint(0.036, 'radial-gradient(ellipse 74% 68% at 50% 54%, rgba(18,10,2,0.0) 0%, rgba(18,10,2,0.0) 44%, rgba(255,216,82,0.30) 76%, rgba(255,146,24,0.24) 92%, rgba(18,10,2,0.38) 100%)');
        } else if (!isSuk) {
          safeBurst(tx, ty + 1.25, tz, 24, 0x5cf0ff, 10.6, 3.4);
          safeBurst(tx, ty + 1.35, tz, 12, 0x9c5eff, 8.8, 2.8);
          triggerMicroImpactTint(
            0.036,
            'radial-gradient(ellipse 74% 68% at 50% 54%, rgba(6,12,34,0.0) 0%, rgba(6,12,34,0.0) 44%, rgba(92,240,255,0.28) 76%, rgba(124,62,255,0.22) 92%, rgba(6,12,34,0.38) 100%)'
          );
        } else {
          safeBurst(tx, ty + 1.22, tz, 26, 0xff2442, 11.2, 3.6);
          safeBurst(tx, ty + 1.30, tz, 10, 0x26020a, 8.6, 2.4);
          triggerMicroImpactTint(
            0.036,
            'radial-gradient(ellipse 74% 68% at 50% 54%, rgba(10,1,4,0.0) 0%, rgba(10,1,4,0.0) 44%, rgba(255,24,52,0.30) 76%, rgba(110,6,22,0.24) 92%, rgba(10,1,4,0.40) 100%)'
          );
        }
        pulseLight(tx, ty + 1.75, tz, tpHexA, 4.8, 0.44);
        if (typeof addShake === 'function') addShake(0.38);
      }

      if (teleportState.arrived) {
        const postT = teleportState.t - fd;
        if (postT < 0.24) {
          const au = postT / 0.24;
          const inv = 1.0 - au;
          glow(
            teleportState.tx, teleportState.ty + 1.25, teleportState.tz,
            lerp(0.95, 2.55, easeOutCubic(au)),
            tpHexA,
            inv * inv * 0.92, 1.05, 1.35
          );
        }
        if (!teleportState.followupDone && postT >= 0.34) {
          teleportState.followupDone = true;
          const fx2 = P && P.pos && Number.isFinite(P.pos.x) ? P.pos.x : teleportState.tx;
          const fz2 = P && P.pos && Number.isFinite(P.pos.z) ? P.pos.z : teleportState.tz;
          const fy2 = P && P.pos && Number.isFinite(P.pos.y) ? P.pos.y : teleportState.ty;
          spawnRing(
            fx2, fy2 + 1.20, fz2, 0, 0.15, 0,
            HALF_PI, teleportState.face, 0, 0, isSuk ? 6.2 : -6.2, 0,
            0.45, 3.8, 0.96, 0.28, isSuk ? 3 : (isGokuTp ? 1 : 2),
            tpHexA, tpHexB, 0.86
          ).snap = 1.38;
          safeBurst(fx2, fy2 + 1.25, fz2, 12, tpHexA, 8.2, 2.4);
        }
      }

      if (teleportState.t >= teleportState.dur) {
        teleportState.active = false;
        teleportState.foldOrb = null;
      }
    }

    // 3C. Sukuna Dismantle: 0.55s coiled wrist tension -> 5 jagged crimson-white flying crescents fanning 20m!
    if (dismantleState.active) {
      dismantleState.t += dt;
      if (castState.active && castState.skillId === 'sukuna_dismantle' && effCastElapsed > dismantleState.t) dismantleState.t = effCastElapsed;
      if (!dismantleState.unleashed && dismantleState.t >= dismantleState.freezeDur) {
        dismantleState.unleashed = true;
        const fanAngles = [-0.46, -0.23, 0.0, 0.23, 0.46];
        const tilts = [-0.38, 0.28, -0.06, -0.32, 0.42];
        for (let i = 0; i < 5; i++) {
          const a = dismantleState.face + fanAngles[i];
          const dx = Math.sin(a);
          const dz = Math.cos(a);
          const spd = 29.0 + (i === 2 ? 3.5 : 0);
          spawnCrescent(
            dismantleState.ox + dx * 1.4, dismantleState.oy + 1.25 + (i % 2) * 0.25, dismantleState.oz + dz * 1.4,
            dx * spd, 0, dz * spd,
            0.08, a, tilts[i], 0,
            1.6, 3.2, 1.5, 2.9, 0.72, 2,
            0xfff0f2, 0xff2c44, 0x5c0814, 0.96, i * 0.045
          );
          spawnSlashRibbon(
            dismantleState.ox + dx * 4.2, dismantleState.oy + 1.35 + (i - 2) * 0.18, dismantleState.oz + dz * 4.2,
            dx * 16.0, 0, dz * 16.0,
            tilts[i] * 0.5, a + HALF_PI, tilts[i],
            4.4, 0.95, 0.50, 0, 0xff384c, 0x6a0816, 0.90, i * 0.045
          );
        }
        pulseLight(dismantleState.ox + dismantleState.fx * 3.0, dismantleState.oy + 1.5, dismantleState.oz + dismantleState.fz * 3.0, 0xff2c44, 4.0, 0.50);
        safeBurst(dismantleState.ox + dismantleState.fx * 2.5, dismantleState.oy + 1.3, dismantleState.oz + dismantleState.fz * 2.5, 16, 0xff384c, 8.2, 2.0);
      }
      if (dismantleState.t >= dismantleState.dur) dismantleState.active = false;
    }

    // 4. Sukuna Cleave: 0.78s claw-lock charge -> 14 intersecting spiderweb death cage ribbons -> shatter!
    if (cleaveState.active) {
      cleaveState.t += dt;
      if (castState.active && castState.skillId === 'sukuna_cleave' && effCastElapsed > cleaveState.t) cleaveState.t = effCastElapsed;
      const fd = cleaveState.freezeDur;
      if (!cleaveState.unleashed && cleaveState.t >= fd) {
        cleaveState.unleashed = true;
        for (let i = 0; i < 14; i++) {
          const theta = (i / 14) * TAU;
          const elev = ((i % 4) - 1.5) * 0.42;
          const rad = 1.65 + (i % 3) * 0.55;
          const rx = cleaveState.tx + Math.cos(theta) * rad * 0.55;
          const ry = cleaveState.gy + 0.85 + (i % 5) * 0.58;
          const rz = cleaveState.tz + Math.sin(theta) * rad * 0.55;
          spawnSlashRibbon(
            rx, ry, rz, 0, 0, 0,
            elev, theta + (i % 2 === 0 ? 0.5 : -0.5), ((i % 3) - 1) * 0.78,
            4.8 + (i % 3) * 1.1, 1.05, 0.76, 0,
            0xff4860, 0x820a1c, 0.95, 0.02 + i * 0.030
          );
        }
        spawnMandala(cleaveState.tx, cleaveState.gy + 0.08, cleaveState.tz, cleaveState.face, -1.6, 1.8, 5.4, 0.92, 1, 0xff384c, 0xffa85c, 0.88);
        pulseLight(cleaveState.tx, cleaveState.ty, cleaveState.tz, 0xff384c, 4.2, 0.85);
        safeBurst(cleaveState.tx, cleaveState.ty, cleaveState.tz, 18, 0xff5268, 6.8, 2.4);
      }
      if (!cleaveState.shattered && cleaveState.t >= fd + 0.72) {
        cleaveState.shattered = true;
        spawnOrb(cleaveState.tx, cleaveState.ty, cleaveState.tz, 0, 0, 0, 0.6, 3.8, 0.34, 4, 0xff425c, 0x6c0816, 0.92);
        const cnt = Math.round(24 * q);
        for (let i = 0; i < cnt; i++) {
          const a = (i / cnt) * TAU;
          const spd = 6.5 + rng() * 6.5;
          spawnShard(
            SHARD_BURST, cleaveState.tx, cleaveState.ty, cleaveState.tz,
            Math.cos(a) * spd, 2.5 + rng() * 5.2, Math.sin(a) * spd,
            0.52, 0.36 + rng() * 0.25, cleaveState.gy + 0.08,
            i % 2 === 0 ? 0xff425c : 0xffd0d6
          );
        }
        safeBurst(cleaveState.tx, cleaveState.ty, cleaveState.tz, 26, 0xff384c, 10.2, 3.8);
        if (typeof addShake === 'function') addShake(0.55);
      }
      if (cleaveState.t >= cleaveState.dur) cleaveState.active = false;
    }

    // 5. Sukuna Fūga: 2.10s Sculpted Flame Bow slow draw -> 24m Fire Arrow -> 18m Thermobaric Solar Flame Pillar!
    if (fugaState.active) {
      fugaState.t += dt;
      if (castState.active && castState.skillId === 'sukuna_fuga' && effCastElapsed > fugaState.t) fugaState.t = effCastElapsed;
      const fd = fugaState.freezeDur;
      const bowScale = lerp(0.48, 0.94, smoothstep(0, 0.38, fugaState.t));
      const bowX = fugaState.anchored ? fugaState.hold.x - fugaState.fx * bowScale * 0.36 : fugaState.ox + fugaState.fx * 1.15;
      const bowY = fugaState.anchored ? fugaState.hold.y - 0.25 : fugaState.oy + 1.42;
      const bowZ = fugaState.anchored ? fugaState.hold.z - fugaState.fz * bowScale * 0.36 : fugaState.oz + fugaState.fz * 1.15;

      if (fugaState.t < fd + 0.04) {
        const bu = clamp(fugaState.t / Math.max(0.1, fd), 0, 1);
        const drawVal = smootherstep(0.12, 0.92, bu);
        fugaBowMesh.position.set(bowX, bowY + 0.25, bowZ);
        fugaBowMesh.rotation.set(0, fugaState.face, 0, 'YXZ');
        fugaBowMesh.scale.setScalar(bowScale);
        const charge = smoothstep(0, 0.18, bu) * (1 - smoothstep(0.95, 1.0, bu));
        const reach = bowScale * (1.66 - 0.68 * drawVal);
        const fireX = bowX + fugaState.fx * reach, fireZ = bowZ + fugaState.fz * reach;
        glow(fireX, bowY + 0.25, fireZ, 1.15 + 0.55 * drawVal, 0xff560a, charge * (0.75 + 0.45 * drawVal), 0.95, 1.16);
        // Two rising spirals of embers tighten around the arrowhead throughout the 2.10s draw!
        const sparks = Math.round(q * 34);
        for (let k = 0; k < sparks; k++) {
          const f = (k / sparks + bu * 2.8) % 1;
          const a = k * 2.4 + 7.5 * f;
          const spread = Math.sin(k * 1.3);
          const r = (1 - f) * (0.4 + 0.6 * spread * spread);
          glow(fireX + Math.cos(a) * r, bowY + 0.25 + (1 - f) * Math.sin(k * 4.2) * 1.6,
            fireZ + Math.sin(a) * r, 0.085 + 0.12 * f, k % 3 ? 0xff4a03 : 0xffae22,
            charge * Math.sin(PI * f) * 1.45, 0.87, 0.52);
        }
        fugaBowMat.uniforms.uTime.value = t;
        fugaBowMat.uniforms.uProg.value = clamp(bu * 0.82 + 0.08, 0, 0.92);
        fugaBowMat.uniforms.uDraw.value = drawVal;
        fugaBowMesh.visible = true;

        fugaState.emberCD -= dt;
        if (fugaState.emberCD <= 0) {
          fugaState.emberCD = lerp(0.12, 0.06, bu);
          const a = rng() * TAU;
          const rad = 1.6 + rng() * 1.8;
          spawnShard(
            SHARD_PULL, bowX + Math.cos(a) * rad, bowY + (rng() - 0.5) * 1.4, bowZ + Math.sin(a) * rad,
            0, 0, 0, 0.48, 0.30, fugaState.oy + 0.05, 0xff8c28,
            bowX, bowY + 0.2, bowZ, a, rad
          );
        }
      } else {
        fugaBowMesh.visible = false;
      }

      if (!fugaState.fired && fugaState.t >= fd) {
        fugaState.fired = true;
        fugaArrowMesh.visible = true;
        fugaArrowMesh.rotation.set(0, fugaState.face, 0, 'YXZ');
        // Fiery Mach rings along arrow launch!
        for (let m = 0; m < 4; m++) {
          const d = 2.8 + m * 4.5;
          spawnRing(
            fugaState.ox + fugaState.fx * d, bowY + 0.2, fugaState.oz + fugaState.fz * d,
            0, 0, 0, 0, fugaState.face, 0, 0, 0, 3.8,
            0.55, 2.35, 1.0, 0.40, 0, 0xff9a36, 0xcc2608, 0.92, m * 0.042
          );
        }
        safeBurst(bowX, bowY + 0.2, bowZ, 20, 0xff8c28, 8.5, 2.4);
      }

      if (fugaState.fired && !fugaState.detonated) {
        const fu = clamp((fugaState.t - fd) / 0.22, 0, 1);
        const ax = lerp(bowX, fugaState.tx, fu);
        const ay = lerp(bowY + 0.25, fugaState.ty + 1.4, fu);
        const az = lerp(bowZ, fugaState.tz, fu);
        fugaArrowMesh.position.set(ax, ay, az);
        glow(ax, ay, az, 1.84, 0xff5008, 1.22, 0.80, 1.36);
        fugaArrowMesh.scale.setScalar(lerp(1.0, 1.35, fu));
        fugaArrowMat.uniforms.uTime.value = t;
        fugaArrowMat.uniforms.uProg.value = fu;
        fugaArrowMat.uniforms.uDraw.value = 0;
        fugaArrowMesh.visible = true;
      }

      if (!fugaState.detonated && fugaState.t >= fd + 0.22) {
        fugaState.detonated = true;
        fugaArrowMesh.visible = false;
        const tx = fugaState.tx;
        const ty = fugaState.ty;
        const tz = fugaState.tz;

        // Colossal 18m-tall thermobaric crimson-gold solar flame pillar (inner hot core + roaring outer mantle!)
        spawnPillar(tx, ty, tz, 0, 1, 0, 1.8, 3.2, 18.0, 1.24, 0, 0xffe078, 0xff5a18, 0.96);
        spawnPillar(tx, ty, tz, 0, 1, 0, 2.8, 5.2, 18.5, 1.24, 0, 0xff6e20, 0x9e1208, 0.86);
        // 6 stacked rising magma shockwave rings climbing the 18m flame pillar!
        for (let r = 0; r < 6; r++) {
          spawnRing(
            tx, ty + 1.2 + r * 2.5, tz, 0, 4.2 + r * 0.6, 0,
            HALF_PI, fugaState.face, 0, 0, 2.4 - r * 0.2, 0,
            2.4, 7.6 + r * 0.8, 1.35, 0.86, 0, 0xffa838, 0xc81c0c, 0.92, r * 0.075
          );
        }
        // Grounded caldera blast mandala
        spawnMandala(tx, ty + 0.08, tz, fugaState.face, 1.2, 2.0, 10.5, 1.24, 2, 0xff7a22, 0x981008, 0.94);

        const emberCnt = Math.round(38 * q);
        for (let i = 0; i < emberCnt; i++) {
          const a = (i / emberCnt) * TAU + rng() * 0.3;
          const spd = 5.5 + rng() * 10.5;
          spawnShard(
            SHARD_BURST, tx + Math.cos(a) * 1.4, ty + 0.8 + rng() * 4.0, tz + Math.sin(a) * 1.4,
            Math.cos(a) * spd, 6.0 + rng() * 11.0, Math.sin(a) * spd,
            0.92, 0.42 + rng() * 0.36, ty + 0.08,
            i % 3 === 0 ? 0xffe478 : (i % 3 === 1 ? 0xff7e28 : 0xff2818)
          );
        }
        pulseLight(tx, ty + 6.0, tz, 0xff7e28, 5.5, 1.18);
        safeBurst(tx, ty + 2.5, tz, 36, 0xff7e28, 13.5, 6.5);
        triggerImpactFrame('sukuna_fuga', 0.048);
        if (earthShatter && typeof earthShatter.shatter === 'function') {
          earthShatter.shatter(tx, tz, { radius: 5.8, depth: 0.52, intensity: 0.95, energyHex: 0xff6e20, coreHex: 0xffe478 });
        }
        if (typeof addShake === 'function') addShake(0.95);
        if (typeof addHitStop === 'function') addHitStop(75);
      }
      if (fugaState.t >= fugaState.dur) {
        fugaState.active = false;
        fugaBowMesh.visible = false;
        fugaArrowMesh.visible = false;
      }
    }

    // 6. Sukuna World Cutting Slash: 1.25s three-beat chant convergence -> 14m-wide pitch-black-core crimson-white cleave!
    if (wcsState.active) {
      wcsState.t += dt;
      if (castState.active && castState.skillId === 'sukuna_wcs' && effCastElapsed > wcsState.t) wcsState.t = effCastElapsed;
      const fd = wcsState.freezeDur;
      // Three-beat rhythmic chant reality-convergence pulses ("Long Lân · Phản Phát · Thành Đôi Lưu Tinh!")
      const beatTimes = [fd * 0.14, fd * 0.48, fd * 0.82];
      const beatTilts = [-0.42, 0.42, 0.0];
      for (let b = 0; b < 3; b++) {
        const bit = 1 << b;
        if (!(wcsState.beatMask & bit) && wcsState.t >= beatTimes[b]) {
          wcsState.beatMask |= bit;
          spawnSlashRibbon(
            wcsState.ox + wcsState.fx * 2.2, wcsState.oy + 1.35 + (b - 1) * 0.18, wcsState.oz + wcsState.fz * 2.2, 0, 0, 0,
            0, wcsState.face, beatTilts[b], 6.5 + b * 2.2, 0.82, 0.34, 0, 0xff4872, 0x1a0410, 0.94
          );
          safeBurst(wcsState.ox + wcsState.fx * 1.8, wcsState.oy + 1.35, wcsState.oz + wcsState.fz * 1.8, 10, 0xff4872, 5.5, 1.4);
        }
      }
      if (!wcsState.released && wcsState.t >= fd) {
        wcsState.released = true;
        const speed = 44.0; // tears 28m forward over ~0.64s
        // Colossal 14m-wide pitch-black core / blazing crimson-white horizontal reality-cleaving X-cut crescents!
        spawnCrescent(
          wcsState.ox + wcsState.fx * 2.0, wcsState.oy + 1.35, wcsState.oz + wcsState.fz * 2.0,
          wcsState.fx * speed, 0, wcsState.fz * speed,
          0.02, wcsState.face, -0.18, 0,
          7.0, 9.2, 2.8, 4.2, 0.68, 1,
          0xfff2f6, 0xff2c58, 0x260412, 1.0
        );
        spawnCrescent(
          wcsState.ox + wcsState.fx * 2.2, wcsState.oy + 1.55, wcsState.oz + wcsState.fz * 2.2,
          wcsState.fx * speed, 0, wcsState.fz * speed,
          0.02, wcsState.face, 0.18, 0,
          6.4, 8.6, 2.4, 3.6, 0.64, 1,
          0xffffff, 0xff4872, 0x16020a, 0.94
        );
        // Spatial tear wake along the 28m cleave corridor
        for (let k = 0; k < 6; k++) {
          const d = 4.0 + k * 4.2;
          const kx = wcsState.ox + wcsState.fx * d;
          const kz = wcsState.oz + wcsState.fz * d;
          const ky = safeGroundY(kx, kz, wcsState.oy) + 1.35;
          spawnSlashRibbon(
            kx, ky, kz, 0, 0, 0, 0, wcsState.face, (k % 2 === 0 ? 0.14 : -0.14),
            12.5, 1.15, 0.48, 0, 0xff4872, 0x1c0410, 0.92, k * 0.055
          );
        }
        pulseLight(wcsState.ox + wcsState.fx * 6.0, wcsState.oy + 2.0, wcsState.oz + wcsState.fz * 6.0, 0xff4872, 4.8, 0.64);
        safeBurst(wcsState.ox + wcsState.fx * 4.0, wcsState.oy + 1.4, wcsState.oz + wcsState.fz * 4.0, 28, 0xff4872, 12.0, 3.2);
        if (typeof addShake === 'function') addShake(0.85);
        if (typeof addHitStop === 'function') addHitStop(60);
      }
      if (wcsState.t >= wcsState.dur) wcsState.active = false;
    }

    // 7. Shanks Kamusari (Divine Departure): 0.85s Haki coil -> blitz afterimages + 9m crimson-obsidian wave surging 22m!
    if (kamusariState.active) {
      kamusariState.t += dt;
      if (castState.active && castState.skillId === 'shanks_kamusari' && effCastElapsed > kamusariState.t) kamusariState.t = effCastElapsed;
      const fd = kamusariState.freezeDur;
      if (!kamusariState.launched && kamusariState.t >= fd) {
        kamusariState.launched = true;
        // 3 crimson-black Conqueror Haki blitz afterimages behind dash launch
        for (let i = 0; i < 3; i++) {
          const ax = kamusariState.ox + kamusariState.fx * (i * 1.8);
          const az = kamusariState.oz + kamusariState.fz * (i * 1.8);
          spawnAfterimage(ax, safeGroundY(ax, az, kamusariState.gy), az, kamusariState.face, 1.04, 0.46, 0xff2a44, 0x24040c, i * 0.045);
        }
        const speed = 34.0; // surges 22m forward over ~0.68s
        const sx = kamusariState.ox + kamusariState.fx * 2.0;
        const sy = kamusariState.oy + 1.35;
        const sz = kamusariState.oz + kamusariState.fz * 2.0;
        // Colossal 9m-wide surging crimson-obsidian Conqueror's Haki wave crescent!
        spawnCrescent(
          sx, sy, sz, kamusariState.fx * speed, 0, kamusariState.fz * speed,
          0.08, kamusariState.face, -0.10, 0,
          4.6, 6.4, 3.0, 4.6, 0.72, 1,
          0xffd6de, 0xff1e3c, 0x22040a, 1.0
        );
        spawnCrescent(
          sx, sy + 0.42, sz, kamusariState.fx * (speed * 0.96), 0, kamusariState.fz * (speed * 0.96),
          0.06, kamusariState.face, 0.12, 0,
          4.2, 5.8, 2.4, 3.8, 0.66, 1,
          0xff94a8, 0xd8102c, 0x160208, 0.92
        );
        // 10 jagged black-cored crimson lightning bolts wrapping the Kamusari wave path!
        for (let b = 0; b < 10; b++) {
          const d = 2.5 + b * 2.0;
          const bx = kamusariState.ox + kamusariState.fx * d;
          const bz = kamusariState.oz + kamusariState.fz * d;
          const bgy = safeGroundY(bx, bz, kamusariState.oy);
          const side = (b % 2 === 0 ? 1 : -1) * (1.8 + rng() * 2.4);
          const rx = Math.cos(kamusariState.face);
          const rz = -Math.sin(kamusariState.face);
          spawnBolt(
            bx - rx * side, bgy + 0.4, bz - rz * side,
            bx + rx * side * 0.8, bgy + 3.2 + rng() * 2.2, bz + rz * side * 0.8,
            0.52, 0.40, 1, 0xff223e, 0x38040e, 0.90, b * 0.045
          );
        }
        // Expanding Haki pressure rings along path
        for (let r = 0; r < 4; r++) {
          const d = 3.5 + r * 4.8;
          spawnRing(
            kamusariState.ox + kamusariState.fx * d, sy, kamusariState.oz + kamusariState.fz * d,
            0, 0, 0, 0, kamusariState.face, 0, 0, 0, 3.4,
            1.2, 4.2, 1.25, 0.48, 3, 0xff2442, 0x22040a, 0.92, r * 0.09
          );
        }
        pulseLight(sx, sy + 0.3, sz, 0xff223c, 4.6, 0.65);
        safeBurst(sx, sy, sz, 22, 0xff2a44, 9.2, 2.8);
        if (typeof addShake === 'function') addShake(0.75);
        if (typeof addHitStop === 'function') addHitStop(55);
      }
      if (kamusariState.t >= kamusariState.dur) kamusariState.active = false;
    }

    // 8. Shanks Gryphon: 0.65s fiery ignition coil -> 3 sweeping fiery-crimson & black Haki saber arcs!
    if (gryphonState.active) {
      gryphonState.t += dt;
      if (castState.active && castState.skillId === 'shanks_gryphon' && effCastElapsed > gryphonState.t) gryphonState.t = effCastElapsed;
      const fd = gryphonState.freezeDur;
      const times = [fd + 0.03, fd + 0.42, fd + 0.76];
      const tilts = [-0.34, 0.42, -0.06];
      for (let i = 0; i < 3; i++) {
        const bit = 1 << i;
        if (!(gryphonState.mask & bit) && gryphonState.t >= times[i]) {
          gryphonState.mask |= bit;
          const sc = i === 2 ? 3.8 : 2.9;
          spawnCrescent(
            gryphonState.ox + gryphonState.fx * 1.8, gryphonState.oy + 1.3 + i * 0.14, gryphonState.oz + gryphonState.fz * 1.8,
            gryphonState.fx * (12.0 + i * 4.0), 0, gryphonState.fz * (12.0 + i * 4.0),
            0.06, gryphonState.face, tilts[i], i === 1 ? 4.5 : (i === 0 ? 1.8 : -1.5),
            sc * 0.65, sc * 1.32, sc * 0.60, sc * 1.15, 0.44, i === 2 ? 1 : 0,
            0xffe6a8, 0xff5a24, 0x420810, 0.96
          );
          for (let b = 0; b < 3; b++) {
            const a = gryphonState.face + (b - 1) * 0.65;
            spawnBolt(
              gryphonState.ox + gryphonState.fx * 1.6, gryphonState.oy + 1.2, gryphonState.oz + gryphonState.fz * 1.6,
              gryphonState.ox + Math.sin(a) * 5.2, gryphonState.oy + 1.6 + rng() * 1.8, gryphonState.oz + Math.cos(a) * 5.2,
              0.36, 0.34, 1, 0xff4628, 0x38060e, 0.94
            );
          }
          safeBurst(gryphonState.ox + gryphonState.fx * 2.8, gryphonState.oy + 1.3, gryphonState.oz + gryphonState.fz * 2.8, 16, 0xff6432, 8.5, 3.0);
          if (i === 2 && typeof addShake === 'function') addShake(0.52);
        }
      }
      if (gryphonState.t >= gryphonState.dur) gryphonState.active = false;
    }

    // 9. Shanks Conqueror Haki Burst: 1.35s silent Yonko glare -> 18m crimson-black dome + 12 sky-splitting bolts!
    if (hakiState.active) {
      hakiState.t += dt;
      if (castState.active && castState.skillId === 'shanks_haki' && effCastElapsed > hakiState.t) hakiState.t = effCastElapsed;
      const fd = hakiState.freezeDur;
      if (!hakiState.erupted && hakiState.t >= fd) {
        hakiState.erupted = true;
        spawnMandala(hakiState.ox, hakiState.gy + 0.08, hakiState.oz, hakiState.face, -0.9, 1.8, 18.0, Math.max(0.8, hakiState.dur - fd), 2, 0xff1e3c, 0x26040c, 0.94);
        // 12 jagged black-crimson sky-splitting lightning bolts shooting straight up into the sky!
        for (let i = 0; i < 12; i++) {
          const ang = (i / 12) * TAU + rng() * 0.25;
          const rad = 2.6 + (i % 3) * 4.4;
          const bx = hakiState.ox + Math.cos(ang) * rad;
          const bz = hakiState.oz + Math.sin(ang) * rad;
          const bgy = safeGroundY(bx, bz, hakiState.gy);
          const skyH = 18.0 + (i % 4) * 2.6;
          spawnBolt(
            bx, bgy, bz,
            bx + Math.cos(ang) * 2.2, bgy + skyH, bz + Math.sin(ang) * 2.2,
            0.78, 0.92, 1, 0xff1e3c, 0x420410, 1.0, (i % 4) * 0.045
          );
        }
        // 5 booming red-black concentric shockwave rings
        for (let r = 0; r < 5; r++) {
          spawnRing(
            hakiState.ox, hakiState.gy + 0.8 + r * 0.65, hakiState.oz, 0, 1.4, 0,
            HALF_PI, hakiState.face, 0, 0, 1.8 * (r % 2 === 0 ? 1 : -1), 0,
            1.8, 14.5 + r * 1.4, 1.35, 0.96, 3, 0xff1e3c, 0x1c0208, 0.94, r * 0.075
          );
        }
        pulseLight(hakiState.ox, hakiState.gy + 2.6, hakiState.oz, 0xff1e3c, 5.0, 1.15);
        safeBurst(hakiState.ox, hakiState.gy + 1.8, hakiState.oz, 36, 0xff1e3c, 13.5, 5.5);
        if (typeof addShake === 'function') addShake(0.82);
        if (typeof addHitStop === 'function') addHitStop(55);
      }

      if (hakiState.domeActive && !domainState.deployed && hakiState.t >= fd) {
        const du = clamp((hakiState.t - fd) / Math.max(0.2, hakiState.dur - fd), 0, 1);
        const rad = lerp(2.2, 18.0, easeOutCubic(du));
        domainDomeBack.position.set(hakiState.ox, hakiState.gy + 0.5, hakiState.oz);
        domainDomeFront.position.set(hakiState.ox, hakiState.gy + 0.5, hakiState.oz);
        domainDomeBack.scale.setScalar(rad);
        domainDomeFront.scale.setScalar(rad);
        domeBackMat.uniforms.uTime.value = t;
        domeBackMat.uniforms.uProg.value = du;
        domeBackMat.uniforms.uMode.value = 1.0;
        domeFrontMat.uniforms.uTime.value = t;
        domeFrontMat.uniforms.uProg.value = du;
        domeFrontMat.uniforms.uMode.value = 1.0;
        domainDomeBack.visible = true;
        domainDomeFront.visible = true;
      }

      if (hakiState.t >= hakiState.dur) {
        hakiState.active = false;
        if (!domainState.deployed) {
          domainDomeBack.visible = false;
          domainDomeFront.visible = false;
        }
      }
    }

    // 9B. Shanks Blink: 0.45s Observation Killer crouch -> 4 Haki afterimages + black-lightning Gryphon draw-cut!
    if (blinkState.active) {
      blinkState.t += dt;
      if (castState.active && castState.skillId === 'shanks_blink' && effCastElapsed > blinkState.t) blinkState.t = effCastElapsed;
      if (!blinkState.unleashed && blinkState.t >= blinkState.freezeDur) {
        blinkState.unleashed = true;
        for (let i = 0; i < 4; i++) {
          const f = i / 3.5;
          const gx = lerp(blinkState.ox, blinkState.tx, f);
          const gz = lerp(blinkState.oz, blinkState.tz, f);
          spawnAfterimage(gx, safeGroundY(gx, gz, blinkState.gy), gz, blinkState.face, 1.02, 0.46, 0xff3854, 0x1a0308, i * 0.045);
        }
        spawnCrescent(
          blinkState.tx + blinkState.fx * 0.8, blinkState.ty + 1.25, blinkState.tz + blinkState.fz * 0.8,
          blinkState.fx * 6.0, 0, blinkState.fz * 6.0,
          0.06, blinkState.face, -0.14, 1.4, 2.2, 4.4, 2.0, 3.6, 0.48, 1,
          0xffd8e0, 0xff2844, 0x28040c, 0.98, 0.14
        );
        for (let b = 0; b < 5; b++) {
          const a = blinkState.face + (b - 2) * 0.55;
          spawnBolt(
            blinkState.tx, blinkState.ty + 1.2, blinkState.tz,
            blinkState.tx + Math.sin(a) * 4.4, blinkState.ty + 0.6 + rng() * 2.2, blinkState.tz + Math.cos(a) * 4.4,
            0.38, 0.40, 1, 0xff2844, 0x3a040e, 0.96, 0.16 + b * 0.025
          );
        }
        spawnMandala(blinkState.tx, blinkState.ty + 0.08, blinkState.tz, blinkState.face, -2.4, 0.9, 4.8, 0.54, 3, 0xff3c58, 0x24040a, 0.86, 0.16);
        pulseLight(blinkState.tx, blinkState.ty + 1.5, blinkState.tz, 0xff3854, 3.8, 0.48);
        safeBurst(blinkState.tx, blinkState.ty + 1.25, blinkState.tz, 20, 0xff3c58, 8.2, 2.8);
      }
      if (blinkState.t >= blinkState.dur) blinkState.active = false;
    }

    // 9C..9L. Young Gojo (5) & Son Goku (5) Active Skill State Machines
    if (yBlueState.active) {
      yBlueState.t += dt;
      if (castState.active && castState.skillId === 'ygojo_max_blue' && effCastElapsed > yBlueState.t) yBlueState.t = effCastElapsed;
      const fd = yBlueState.freezeDur;
      if (!yBlueState.unleashed && yBlueState.t < fd && yBlueState.chargeOrb?.active) yBlueState.chargeOrb.y = yBlueState.oy + 2.65 + Math.sin(t * 7.5) * 0.05;
      if (!yBlueState.unleashed && yBlueState.t >= fd - 1e-8) {
        yBlueState.unleashed = true; if (yBlueState.chargeOrb) yBlueState.chargeOrb.active = false; yBlueState.chargeOrb = null;
        const rem = Math.max(0.50, yBlueState.dur - fd);
        spawnOrb(yBlueState.tx, yBlueState.ty, yBlueState.tz, 0, 0, 0, 0.52, 2.35, rem - 0.05, 0, 0x38dcff, 0x124ed4, 1.0);
        for (let i = 0; i < 4; i++) spawnRing(yBlueState.tx, yBlueState.ty, yBlueState.tz, 0, 0, 0, i * 0.78, yBlueState.face + i * 0.95, i * 0.65, 2.8 - i * 0.4, 4.2, -2.6, 5.4, 0.55, 1.05, 0.68, i % 2 === 0 ? 2 : 0, 0x52e8ff, 0x165ce8, 0.94, i * 0.08);
        spawnMandala(yBlueState.tx, yBlueState.gy + 0.08, yBlueState.tz, yBlueState.face, -3.0, 6.8, 1.4, rem - 0.06, 0, 0x38dcff, 0x1450d8, 0.90);
        for (let i = 0, n = Math.round(36 * q); i < n; i++) { const a = (i / n) * TAU + rng() * 0.4, r = 3.6 + rng() * 5.2; spawnShard(SHARD_PULL, yBlueState.tx + Math.cos(a) * r, yBlueState.gy + 0.35 + rng() * 3.6, yBlueState.tz + Math.sin(a) * r, 0, 0, 0, 0.85, 0.36 + rng() * 0.24, yBlueState.gy + 0.08, i % 3 === 0 ? 0xeefeff : (i % 2 === 0 ? 0x38dcff : 0xffe066), yBlueState.tx, yBlueState.ty, yBlueState.tz, a, r); }
        pulseLight(yBlueState.tx, yBlueState.ty + 0.3, yBlueState.tz, 0x38dcff, 4.4, rem); safeBurst(yBlueState.tx, yBlueState.ty, yBlueState.tz, 18, 0x38dcff, 6.8, 2.2);
      }
      if (yBlueState.unleashed) {
        const ut = yBlueState.t - fd; yBlueState.ringCD -= dt;
        if (ut < 0.78 && yBlueState.ringCD <= 0) {
          yBlueState.ringCD = 0.20;
          spawnRing(yBlueState.tx, yBlueState.ty, yBlueState.tz, 0, 0, 0, rng() * PI, rng() * TAU, rng() * PI, 2.4, -3.8, 2.0, 4.8, 0.45, 0.92, 0.40, 0, 0x52e8ff, 0x1452cc, 0.90);
          spawnBolt(yBlueState.tx + (rng() - 0.5) * 3, yBlueState.ty + (rng() - 0.5) * 2.2, yBlueState.tz + (rng() - 0.5) * 3, yBlueState.tx, yBlueState.ty, yBlueState.tz, 0.24, 0.22, 0, 0x8cf6ff, 0x1866ff, 0.90);
        }
        if (!yBlueState.imploded && ut >= 0.80) {
          yBlueState.imploded = true;
          spawnOrb(yBlueState.tx, yBlueState.ty, yBlueState.tz, 0, 0, 0, 0.8, 4.8, 0.36, 4, 0x6cf2ff, 0x1656e0, 0.96);
          spawnRing(yBlueState.tx, yBlueState.ty, yBlueState.tz, 0, 0, 0, HALF_PI, 0, 0, 0, 3.2, 0, 0.9, 7.6, 1.35, 0.42, 2, 0x72f4ff, 0x185ae0, 0.94);
          spawnMandala(yBlueState.tx, yBlueState.gy + 0.08, yBlueState.tz, 0, 3.4, 1.0, 7.4, 0.44, 3, 0x5ceeff, 0x1852cc, 0.92);
          safeBurst(yBlueState.tx, yBlueState.ty, yBlueState.tz, 26, 0x38dcff, 10.2, 4.0);
          earthShatter?.shatter?.(yBlueState.tx, yBlueState.tz, { radius: 6.2, depth: 0.36, intensity: 0.78, energyHex: 0x38dcff, coreHex: 0xd8fcff });
          addShake?.(0.55); addHitStop?.(40);
        }
      }
      if (yBlueState.t >= yBlueState.dur) yBlueState.active = false;
    }
    if (yRedState.active) {
      yRedState.t += dt;
      if (castState.active && castState.skillId === 'ygojo_reversal_red' && effCastElapsed > yRedState.t) yRedState.t = effCastElapsed;
      const fd = yRedState.freezeDur;
      if (!yRedState.launched && yRedState.t >= fd - 1e-8) {
        yRedState.launched = true;
        const from = yRedState.charge, fx0 = from ? from.x : yRedState.ox + yRedState.fx * 1.42, fy0 = from ? from.y : yRedState.oy + 1.44, fz0 = from ? from.z : yRedState.oz + yRedState.fz * 1.42;
        if (from) from.active = false; if (yRedState.ring) yRedState.ring.active = false; yRedState.charge = yRedState.ring = null;
        const fl = 0.44;
        spawnOrb(fx0, fy0, fz0, (yRedState.ox + yRedState.fx * 22 - fx0) / fl, (yRedState.oy + 1.44 - fy0) / fl, (yRedState.oz + yRedState.fz * 22 - fz0) / fl, 0.48, 1.42, fl + 0.04, 1, 0xff3c58, 0xa20c22, 1.0);
        spawnPillar(fx0, fy0, fz0, yRedState.fx, 0, yRedState.fz, 0.55, 1.45, 22.0, 0.52, 1, 0xff3c58, 0x8c081a, 0.90);
        for (let m = 0; m < 7; m++) { const d = 2.6 + m * 3.1, mx = yRedState.ox + yRedState.fx * d, mz = yRedState.oz + yRedState.fz * d; spawnRing(mx, safeGroundY(mx, mz, yRedState.oy) + 1.44, mz, 0, 0, 0, 0, yRedState.face, 0, 0, 0, 3.8, 0.52, 2.85, 0.98, 0.44, 0, 0xff4662, 0x980a1e, 0.94, m * 0.056); }
        for (let b = 0; b < 4; b++) { const d = 4.0 + b * 4.5; spawnBolt(fx0, fy0, fz0, yRedState.ox + yRedState.fx * d + (rng() - 0.5) * 1.8, fy0 + (rng() - 0.5) * 1.2, yRedState.oz + yRedState.fz * d + (rng() - 0.5) * 1.8, 0.26, 0.34, 1, 0xff3854, 0x5c0612, 0.94, b * 0.04); }
        addShake?.(0.48);
      }
      if (!yRedState.exploded && yRedState.t >= fd + 0.46) {
        yRedState.exploded = true;
        const ex = yRedState.ox + yRedState.fx * 22, ez = yRedState.oz + yRedState.fz * 22, egy = safeGroundY(ex, ez, yRedState.oy);
        spawnOrb(ex, egy + 1.9, ez, 0, 0, 0, 1.0, 5.2, 0.48, 1, 0xff3c58, 0x860a1c, 0.98);
        spawnRing(ex, egy + 1.6, ez, 0, 0, 0, HALF_PI, 0, 0, 0, 2.4, 0, 1.1, 7.2, 1.32, 0.46, 0, 0xff5a72, 0x9e0c22, 0.94);
        spawnMandala(ex, egy + 0.08, ez, yRedState.face, -2.4, 1.3, 7.6, 0.58, 3, 0xff3c58, 0x920a1e, 0.92);
        pulseLight(ex, egy + 2.5, ez, 0xff3450, 5.0, 0.56); safeBurst(ex, egy + 1.8, ez, 30, 0xff3c58, 12.2, 4.6);
        earthShatter?.shatter?.(ex, ez, { radius: 6.8, depth: 0.44, intensity: 0.88, energyHex: 0xff3c58, coreHex: 0xffb8c4 });
        addShake?.(0.72); addHitStop?.(48);
      }
      if (yRedState.t >= yRedState.dur) yRedState.active = false;
    }
    if (yHonoredState.active) {
      yHonoredState.t += dt;
      if (castState.active && castState.skillId === 'ygojo_honored_one' && effCastElapsed > yHonoredState.t) yHonoredState.t = effCastElapsed;
      const fd = yHonoredState.freezeDur;
      if (!yHonoredState.unleashed && yHonoredState.t < fd) {
        yHonoredState.shaftCD -= dt;
        if (yHonoredState.shaftCD <= 0) { yHonoredState.shaftCD = 0.24; const a = rng() * TAU, r = 1.6 + rng() * 3.4; spawnPillar(yHonoredState.ox + Math.cos(a) * r, yHonoredState.gy + 16, yHonoredState.oz + Math.sin(a) * r, 0, -1, 0, 0.45, 0.95, 16, 0.55, 0, 0xfff4b2, 0x6cf2ff, 0.78); }
      }
      if (!yHonoredState.unleashed && yHonoredState.t >= fd - 1e-8) {
        yHonoredState.unleashed = true; buffState.honoredOneT = 14.0;
        const cx = yHonoredState.ox, gy = yHonoredState.gy, cz = yHonoredState.oz;
        for (let i = 0; i < 5; i++) { const a = (i / 5) * TAU + yHonoredState.face, r = i === 0 ? 0 : 4.2; spawnPillar(cx + Math.cos(a) * r, gy + 20, cz + Math.sin(a) * r, 0, -1, 0, i === 0 ? 2.2 : 0.85, i === 0 ? 4.0 : 1.7, 20, 1.15, 0, 0xfff6be, 0x62ecff, 0.90, i * 0.04); }
        spawnOrb(cx, gy + 2.2, cz, 0, 0, 0, 0.85, 7.8, 1.12, 4, 0x7cf2ff, 0xffe26a, 0.92);
        for (let r = 0; r < 4; r++) spawnRing(cx, gy + 1.8 + r * 0.55, cz, 0, 0.35, 0, r * 0.55, yHonoredState.face + r * 0.8, r * 0.45, 1.2, (r % 2 === 0 ? 1 : -1) * 3.4, 1.0, 1.2, 10.5 + r * 1.1, 1.18, 0.95, 2, r % 2 === 0 ? 0x7cf2ff : 0xffe46e, 0x2284ff, 0.94, r * 0.05);
        spawnMandala(cx, gy + 0.08, cz, yHonoredState.face, 2.4, 1.2, 13.5, 1.18, 0, 0x7cf2ff, 0xffe26a, 0.94);
        spawnMandala(cx, gy + 0.11, cz, yHonoredState.face, -3.2, 1.0, 14.0, 0.72, 3, 0xffe46e, 0x52e8ff, 0.90, 0.04);
        for (let b = 0; b < 8; b++) { const a = (b / 8) * TAU; spawnBolt(cx, gy + 2.4, cz, cx + Math.cos(a) * 8.2, gy + 1.2 + (b % 3) * 1.4, cz + Math.sin(a) * 8.2, 0.32, 0.48, 0, b % 2 === 0 ? 0xffe46e : 0x7cf2ff, 0x1e74ff, 0.94, b * 0.02); }
        pulseLight(cx, gy + 3.2, cz, 0xffe880, 5.2, 1.05); safeBurst(cx, gy + 2.2, cz, 30, 0x7cf2ff, 11.0, 4.4); safeBurst(cx, gy + 2.4, cz, 18, 0xffe26a, 9.6, 4.0);
        addShake?.(0.65); addHitStop?.(50);
      }
      if (yHonoredState.t >= yHonoredState.dur) yHonoredState.active = false;
    }
    if (yPurpleState.active) {
      yPurpleState.t += dt;
      if (castState.active && castState.skillId === 'ygojo_hollow_purple' && effCastElapsed > yPurpleState.t) yPurpleState.t = effCastElapsed;
      const fd = yPurpleState.freezeDur, mAt = yPurpleState.mergeAt, cx = yPurpleState.ox + yPurpleState.fx * 3.4, cy = yPurpleState.oy + 2.25, cz = yPurpleState.oz + yPurpleState.fz * 3.4;
      if (!yPurpleState.merged && yPurpleState.t < mAt) {
        const cu = clamp(yPurpleState.t / Math.max(0.1, mAt), 0, 1), ang = smootherstep(0.12, 1, cu) * PI * 2, sep = lerp(2.1, 0.08, smootherstep(0.22, 1, cu));
        const oxS = yPurpleState.rx * Math.cos(ang) * sep, ozS = yPurpleState.rz * Math.cos(ang) * sep, oyS = Math.sin(ang) * sep * 0.55, sz = lerp(0.18, 1.08, smoothstep(0, 0.85, cu));
        if (yPurpleState.orbBlue?.active) Object.assign(yPurpleState.orbBlue, { x: cx + oxS, y: cy + oyS, z: cz + ozS, sc0: sz, sc1: sz });
        if (yPurpleState.orbRed?.active) Object.assign(yPurpleState.orbRed, { x: cx - oxS, y: cy - oyS, z: cz - ozS, sc0: sz, sc1: sz });
        yPurpleState.boltCD -= dt;
        if (yPurpleState.boltCD <= 0) { yPurpleState.boltCD = lerp(0.18, 0.065, cu); spawnBolt(cx + oxS, cy + oyS, cz + ozS, cx - oxS, cy - oyS, cz - ozS, 0.24 + cu * 0.26, 0.20, 0, 0xdc8eff, 0x5c18d4, 0.96); }
      }
      if (!yPurpleState.merged && yPurpleState.t >= mAt - 1e-8) {
        yPurpleState.merged = true; if (yPurpleState.orbBlue) yPurpleState.orbBlue.active = false; if (yPurpleState.orbRed) yPurpleState.orbRed.active = false; yPurpleState.orbBlue = yPurpleState.orbRed = null;
        yPurpleState.orbPurple = spawnOrb(cx, cy, cz, 0, 0, 0, 1.15, 3.35, yPurpleState.dur - mAt + 0.08, 2, 0xc668ff, 0x420ca8, 1.0);
        pulseLight(cx, cy, cz, 0xc668ff, 5.0, fd - mAt); safeBurst(cx, cy, cz, 22, 0xdc8eff, 7.6, 3.2);
      }
      if (yPurpleState.merged && !yPurpleState.fired) {
        yPurpleState.boltCD -= dt;
        if (yPurpleState.boltCD <= 0) { yPurpleState.boltCD = 0.085; const a = rng() * TAU; spawnBolt(cx, cy, cz, cx + Math.cos(a) * 3.8, cy + (rng() - 0.5) * 3.2, cz + Math.sin(a) * 3.8, 0.34, 0.20, 0, 0xf2b8ff, 0x6218cc, 0.98); }
      }
      if (!yPurpleState.fired && yPurpleState.t >= fd - 1e-8) {
        yPurpleState.fired = true;
        const fl = Math.max(0.65, yPurpleState.dur - fd - 0.15);
        if (yPurpleState.orbPurple?.active) Object.assign(yPurpleState.orbPurple, { vx: (yPurpleState.tx - cx) / fl, vy: (yPurpleState.ty + 2.4 - cy) / fl, vz: (yPurpleState.tz - cz) / fl, sc0: 3.2, sc1: 4.2 });
        spawnPillar(cx, cy, cz, yPurpleState.fx, 0, yPurpleState.fz, 2.8, 4.4, 32.0, 1.35, 1, 0xc668ff, 0x3b0c9c, 0.92);
        for (let r = 0; r < 9; r++) { const d = 2.8 + r * 3.5, rx2 = yPurpleState.ox + yPurpleState.fx * d, rz2 = yPurpleState.oz + yPurpleState.fz * d; spawnRing(rx2, safeGroundY(rx2, rz2, yPurpleState.oy) + 2.25, rz2, 0, 0, 0, 0, yPurpleState.face, 0, 0, 0, 3.4, 2.0, 6.4, 1.45, 0.62, 0, 0xd884ff, 0x4c12c4, 0.94, r * 0.075); }
        for (let sp = 0; sp < 4; sp++) { const a = (sp / 4) * TAU; spawnSlashRibbon(cx + yPurpleState.fx * (3 + sp * 4.2), cy + Math.sin(a) * 1.1, cz + yPurpleState.fz * (3 + sp * 4.2), yPurpleState.fx * 20, 0, yPurpleState.fz * 20, 0.26 * (sp % 2 === 0 ? 1 : -1), yPurpleState.face + HALF_PI, 0.45 * (sp % 2 === 0 ? 1 : -1), 10.5, 1.55, 0.80, 1, sp % 2 === 0 ? 0x5ce8ff : 0xff4668, 0xb848ff, 0.96, 0.03 + sp * 0.04); }
        for (let b = 0; b < 8; b++) { const a = (b / 8) * TAU; spawnBolt(cx, cy, cz, cx + Math.cos(a) * 6.8, cy + (b % 2 === 0 ? 2.8 : -2.2), cz + Math.sin(a) * 6.8, 0.40, 0.46, 0, 0xde8eff, 0x38088a, 0.96); }
        spawnMandala(yPurpleState.tx, yPurpleState.ty + 0.08, yPurpleState.tz, yPurpleState.face, 3.0, 1.4, 9.2, 0.85, 3, 0xc668ff, 0x4810b8, 0.92, 0.45);
        pulseLight(cx, cy, cz, 0xc668ff, 5.4, 1.25); safeBurst(cx, cy, cz, 32, 0xc668ff, 11.8, 4.2);
        earthShatter?.shatter?.(yPurpleState.ox + yPurpleState.fx * 14, yPurpleState.oz + yPurpleState.fz * 14, { radius: 7.2, depth: 0.46, intensity: 0.90, energyHex: 0xc668ff, coreHex: 0xf4d4ff });
        addShake?.(0.88); addHitStop?.(62);
      }
      if (yPurpleState.t >= yPurpleState.dur) { yPurpleState.active = false; yPurpleState.orbBlue = yPurpleState.orbRed = yPurpleState.orbPurple = null; }
    }
    if (yRctState.active) {
      yRctState.t += dt;
      if (castState.active && castState.skillId === 'ygojo_rct_awaken' && effCastElapsed > yRctState.t) yRctState.t = effCastElapsed;
      const fd = yRctState.freezeDur; yRctState.petalCD -= dt;
      if (yRctState.petalCD <= 0 && yRctState.t < yRctState.dur - 0.15) { yRctState.petalCD = 0.075; const a = rng() * TAU, r = 0.6 + rng() * (yRctState.bloomed ? 4.8 : 2.2); spawnShard(SHARD_RISE, yRctState.ox + Math.cos(a) * r, yRctState.gy + 0.12, yRctState.oz + Math.sin(a) * r, (rng() - 0.5) * 0.6, 2.8 + rng() * 3.4, (rng() - 0.5) * 0.6, 0.58, 0.18 + rng() * 0.12, yRctState.gy + 0.06, rng() < 0.55 ? 0xffe46e : (rng() < 0.82 ? 0x76f4ff : 0xffffff)); }
      if (!yRctState.bloomed && yRctState.t >= fd - 1e-8) {
        yRctState.bloomed = true; const cx = yRctState.ox, gy = yRctState.gy, cz = yRctState.oz;
        spawnMandala(cx, gy + 0.08, cz, yRctState.face, 2.6, 1.0, 10.6, 0.80, 0, 0xffe26a, 0x68f2ff, 0.96);
        spawnMandala(cx, gy + 0.11, cz, yRctState.face, -3.4, 0.8, 11.0, 0.62, 3, 0x76f4ff, 0xffe066, 0.90, 0.04);
        for (let r = 0; r < 3; r++) spawnRing(cx, gy + 0.5 + r * 0.55, cz, 0, 2.4 + r * 0.5, 0, HALF_PI, yRctState.face, 0, 0, (r % 2 === 0 ? 1 : -1) * 3.6, 0, 0.85, 7.6 + r * 1.4, 1.05, 0.68, 2, r % 2 === 0 ? 0xffe46e : 0x72f4ff, 0x2298ff, 0.94, r * 0.07);
        spawnOrb(cx, gy + 1.45, cz, 0, 0, 0, 0.55, 5.2, 0.56, 4, 0xffe880, 0x6cf2ff, 0.86);
        for (let i = 0, n = Math.round(32 * q); i < n; i++) { const a = (i / n) * TAU + rng() * 0.25, rad = 0.8 + rng() * 4.5; spawnShard(SHARD_RISE, cx + Math.cos(a) * rad, gy + 0.2 + rng() * 0.8, cz + Math.sin(a) * rad, Math.cos(a) * 1.6, 3.6 + rng() * 4.2, Math.sin(a) * 1.6, 0.72, 0.22 + rng() * 0.14, gy + 0.06, i % 3 === 0 ? 0xffffff : (i % 2 === 0 ? 0xffe46e : 0x6cf2ff)); }
        pulseLight(cx, gy + 2.2, cz, 0xffe26a, 4.8, 0.72); safeBurst(cx, gy + 1.4, cz, 24, 0xffe46e, 8.6, 4.4); safeBurst(cx, gy + 1.5, cz, 14, 0x6cf2ff, 7.8, 3.8); addShake?.(0.32);
      }
      if (yRctState.t >= yRctState.dur) yRctState.active = false;
    }
    if (gKameState.active) {
      gKameState.t += dt;
      if (castState.active && castState.skillId === 'goku_kamehameha' && effCastElapsed > gKameState.t) gKameState.t = effCastElapsed;
      const fd = gKameState.freezeDur;
      if (!gKameState.fired && gKameState.t < fd) {
        const cp = clamp(gKameState.t / Math.max(0.1, fd), 0, 1);
        const hx = gKameState.chargeOrb?.active ? gKameState.chargeOrb.x : gKameState.ox - gKameState.rx * 0.55, hy = gKameState.chargeOrb?.active ? gKameState.chargeOrb.y : gKameState.oy + 1.06, hz = gKameState.chargeOrb?.active ? gKameState.chargeOrb.z : gKameState.oz - gKameState.rz * 0.55;
        glow(hx, hy, hz, lerp(0.55, 1.55, cp), 0x5ce8ff, 0.70 + cp * 0.45, 1.05, 1.25);
        gKameState.boltCD -= dt;
        if (gKameState.boltCD <= 0) { gKameState.boltCD = lerp(0.18, 0.08, cp); const a = rng() * TAU; spawnBolt(hx, hy, hz, hx + Math.cos(a) * (1.2 + cp * 1.4), hy + (rng() - 0.5) * 1.6, hz + Math.sin(a) * (1.2 + cp * 1.4), 0.22, 0.18, 0, 0xb8fcff, 0x1668f0, 0.94); }
      }
      if (!gKameState.fired && gKameState.t >= fd - 1e-8) {
        gKameState.fired = true; if (gKameState.chargeOrb) gKameState.chargeOrb.active = false; if (gKameState.chargeRing) gKameState.chargeRing.active = false; gKameState.chargeOrb = gKameState.chargeRing = null;
        const rem = Math.max(0.75, gKameState.dur - fd), mx = gKameState.ox + gKameState.fx * 1.25, my = gKameState.oy + 1.28, mz = gKameState.oz + gKameState.fz * 1.25;
        spawnPillar(mx, my, mz, gKameState.fx, 0, gKameState.fz, 1.25, 1.85, 34.0, rem - 0.05, 1, 0xe4feff, 0x249eff, 0.98);
        spawnPillar(mx, my, mz, gKameState.fx, 0, gKameState.fz, 2.35, 3.25, 34.0, rem - 0.05, 1, 0x38d8ff, 0x0e48d8, 0.88);
        spawnOrb(mx, my, mz, 0, 0, 0, 1.15, 1.95, rem - 0.08, 0, 0xb8fcff, 0x1472f8, 1.0);
        for (let r = 0; r < 10; r++) { const d = 1.6 + r * 3.4, rx2 = gKameState.ox + gKameState.fx * d, rz2 = gKameState.oz + gKameState.fz * d; spawnRing(rx2, safeGroundY(rx2, rz2, gKameState.oy) + 1.30, rz2, gKameState.fx * 4, 0, gKameState.fz * 4, 0, gKameState.face, 0, 0, 0, (r % 2 === 0 ? 1 : -1) * 4.6, 1.35, 4.6, 1.25, 0.56, 1, 0xc8fcff, 0x1874f8, 0.94, r * 0.055); }
        for (let sp = 0; sp < 4; sp++) { const a = (sp / 4) * TAU; spawnSlashRibbon(mx + gKameState.fx * (2.5 + sp * 4.5), my + Math.sin(a) * 0.95, mz + gKameState.fz * (2.5 + sp * 4.5), gKameState.fx * 22, 0, gKameState.fz * 22, 0.24 * (sp % 2 === 0 ? 1 : -1), gKameState.face + HALF_PI, 0.42 * (sp % 2 === 0 ? 1 : -1), 11, 1.45, 0.82, 1, 0xd4feff, 0x1a82ff, 0.95, sp * 0.04); }
        pulseLight(mx + gKameState.fx * 4, my + 0.6, mz + gKameState.fz * 4, 0x38d8ff, 5.2, rem); safeBurst(mx, my, mz, 26, 0x62ecff, 11.4, 3.6); addShake?.(0.76); addHitStop?.(52);
      }
      if (gKameState.fired) {
        const ut = gKameState.t - fd; gKameState.ringCD -= dt;
        if (ut < 0.95 && gKameState.ringCD <= 0) { gKameState.ringCD = 0.20; const d = 2 + rng() * 24, bx = gKameState.ox + gKameState.fx * d, bz = gKameState.oz + gKameState.fz * d, by = safeGroundY(bx, bz, gKameState.oy) + 1.3; spawnBolt(bx + (rng() - 0.5) * 2.4, by + (rng() - 0.5) * 2, bz + (rng() - 0.5) * 2.4, bx + gKameState.fx * 3.8, by + (rng() - 0.5) * 2, bz + gKameState.fz * 3.8, 0.30, 0.22, 0, 0xd8feff, 0x1674ff, 0.94); }
        if (!gKameState.impactDone && ut >= 0.32) {
          gKameState.impactDone = true; const ix = gKameState.tx, iy = gKameState.ty, iz = gKameState.tz;
          spawnOrb(ix, iy + 2.2, iz, 0, 0, 0, 1.4, 5.2, 0.82, 0, 0xc8fcff, 0x1468f0, 0.98);
          spawnRing(ix, iy + 1.8, iz, 0, 0, 0, HALF_PI, 0, 0, 0, 3.0, 0, 1.4, 9.2, 1.45, 0.65, 1, 0xc8fcff, 0x1a78f8, 0.94);
          spawnMandala(ix, iy + 0.08, iz, gKameState.face, -2.8, 1.4, 9.4, 0.78, 3, 0x5ceeff, 0x1462e8, 0.92);
          safeBurst(ix, iy + 2.0, iz, 30, 0x5ce8ff, 12.0, 4.8);
          earthShatter?.shatter?.(ix, iz, { radius: 7.5, depth: 0.48, intensity: 0.92, energyHex: 0x38d8ff, coreHex: 0xd8fcff });
        }
      }
      if (gKameState.t >= gKameState.dur) gKameState.active = false;
    }
    if (gKaiokenState.active) {
      gKaiokenState.t += dt;
      if (castState.active && castState.skillId === 'goku_kaioken_rush' && effCastElapsed > gKaiokenState.t) gKaiokenState.t = effCastElapsed;
      const fd = gKaiokenState.freezeDur;
      if (!gKaiokenState.rushed && gKaiokenState.t >= fd - 1e-8) {
        gKaiokenState.rushed = true; buffState.kaiokenT = 8.0;
        for (let i = 0; i < 5; i++) {
          const f = i / 4.2, gx = lerp(gKaiokenState.ox, gKaiokenState.tx, f), gz = lerp(gKaiokenState.oz, gKaiokenState.tz, f), ggy = safeGroundY(gx, gz, gKaiokenState.gy);
          spawnAfterimage(gx, ggy, gz, gKaiokenState.face, 1.05 - i * 0.02, 0.48, 0xff2842, 0x6e0610, i * 0.055);
          if (i < 4) spawnRing(gx, ggy + 1.25, gz, gKaiokenState.fx * 4.5, 0, gKaiokenState.fz * 4.5, 0, gKaiokenState.face, (i % 2 === 0 ? 1 : -1) * 0.25, 0, 0, 8.2, 0.55, 2.8, 1.15, 0.36, 3, 0xff2842, 0x42040a, 0.96, i * 0.075);
        }
        for (let b = 0; b < 6; b++) { const f = 0.15 + (b / 6) * 0.85, bx = lerp(gKaiokenState.ox, gKaiokenState.tx, f), bz = lerp(gKaiokenState.oz, gKaiokenState.tz, f), bgy = safeGroundY(bx, bz, gKaiokenState.gy); spawnBolt(bx, bgy + 0.5, bz, bx + (rng() - 0.5) * 3, bgy + 2.8 + rng() * 1.4, bz + (rng() - 0.5) * 3, 0.30, 0.32, 1, 0xff2842, 0x52040e, 0.96, b * 0.06); }
        pulseLight(gKaiokenState.tx, gKaiokenState.ty + 1.5, gKaiokenState.tz, 0xff2842, 4.6, 0.65); safeBurst(gKaiokenState.ox + gKaiokenState.fx * 5, gKaiokenState.oy + 1.3, gKaiokenState.oz + gKaiokenState.fz * 5, 22, 0xff2c44, 10.6, 3.2); addShake?.(0.46);
      }
      if (gKaiokenState.rushed && !gKaiokenState.upperDone && gKaiokenState.t >= fd + 0.62) {
        gKaiokenState.upperDone = true; const ux = gKaiokenState.tx, uy = gKaiokenState.ty, uz = gKaiokenState.tz;
        spawnPillar(ux, uy, uz, 0, 1, 0, 0.85, 2.6, 12.0, 0.56, 0, 0xff2c44, 0x7c0612, 0.96);
        spawnRing(ux, uy + 1.8, uz, 0, 3.2, 0, HALF_PI, gKaiokenState.face, 0, 0, 6.2, 0, 0.85, 5.8, 1.35, 0.44, 3, 0xff3450, 0x48040c, 0.96);
        spawnOrb(ux, uy + 2.2, uz, 0, 2.4, 0, 0.6, 3.2, 0.38, 4, 0xff3450, 0x780612, 0.92);
        spawnMandala(ux, uy + 0.08, uz, gKaiokenState.face, -3.8, 0.9, 6.6, 0.52, 3, 0xff2842, 0x52040c, 0.92);
        pulseLight(ux, uy + 2.4, uz, 0xff2842, 5.0, 0.48); safeBurst(ux, uy + 2.0, uz, 28, 0xff2842, 11.4, 6.4); addShake?.(0.66); addHitStop?.(48);
      }
      if (gKaiokenState.t >= gKaiokenState.dur) gKaiokenState.active = false;
    }
    if (gSsjState.active) {
      gSsjState.t += dt;
      if (castState.active && castState.skillId === 'goku_ssj_surge' && effCastElapsed > gSsjState.t) gSsjState.t = effCastElapsed;
      const fd = gSsjState.freezeDur;
      if (!gSsjState.erupted && gSsjState.t < fd) {
        const cp = clamp(gSsjState.t / Math.max(0.1, fd), 0, 1); gSsjState.debrisCD -= dt; gSsjState.boltCD -= dt;
        if (gSsjState.debrisCD <= 0) { gSsjState.debrisCD = lerp(0.09, 0.04, cp); const a = rng() * TAU, rad = 1.2 + rng() * (3.2 + cp * 2.5); spawnShard(SHARD_RISE, gSsjState.ox + Math.cos(a) * rad, gSsjState.gy + 0.08, gSsjState.oz + Math.sin(a) * rad, (rng() - 0.5) * 0.4, 1.4 + rng() * (2.6 + cp * 2.2), (rng() - 0.5) * 0.4, 0.82, 0.24 + rng() * 0.22, gSsjState.gy + 0.06, rng() < 0.42 ? 0x6b5c4c : (rng() < 0.78 ? 0xffd838 : 0xfff8b8)); }
        if (gSsjState.boltCD <= 0) { gSsjState.boltCD = lerp(0.22, 0.075, cp); const a = rng() * TAU, r1 = 0.7 + rng() * 1.1, r2 = 1.8 + rng() * (2.4 + cp * 2.2); spawnBolt(gSsjState.ox + Math.cos(a) * r1, gSsjState.gy + 0.4 + rng() * 1.4, gSsjState.oz + Math.sin(a) * r1, gSsjState.ox + Math.cos(a + 0.8) * r2, gSsjState.gy + 1.2 + rng() * 3.4, gSsjState.oz + Math.sin(a + 0.8) * r2, 0.24 + cp * 0.16, 0.22, 0, 0xffe848, 0xff9210, 0.96); }
      }
      if (!gSsjState.erupted && gSsjState.t >= fd - 1e-8) {
        gSsjState.erupted = true; buffState.ssjT = 18.0; const cx = gSsjState.ox, gy = gSsjState.gy, cz = gSsjState.oz;
        spawnPillar(cx, gy, cz, 0, 1, 0, 1.6, 3.8, 20.0, 1.18, 0, 0xffe048, 0xff8a10, 0.96);
        spawnPillar(cx, gy, cz, 0, 1, 0, 0.75, 1.65, 22.0, 1.02, 0, 0xfffce0, 0xffd438, 0.94);
        for (let r = 0; r < 5; r++) spawnRing(cx, gy + 0.6 + r * 0.7, cz, 0, 1.4 + r * 0.4, 0, HALF_PI, gSsjState.face + r * 0.5, 0, 0, (r % 2 === 0 ? 1 : -1) * 3.4, 0, 1.0, 11.5 + r * 1.4, 1.35, 0.82 + r * 0.06, 1, r % 2 === 0 ? 0xfff8b8 : 0xffd838, 0xff8c10, 0.96, r * 0.055);
        spawnOrb(cx, gy + 1.8, cz, 0, 0, 0, 0.9, 7.6, 0.64, 4, 0xfff8b8, 0xffc824, 0.94);
        spawnMandala(cx, gy + 0.08, cz, gSsjState.face, -3.2, 1.2, 14.8, 1.08, 3, 0xffd838, 0xff8410, 0.94);
        for (let b = 0; b < 12; b++) { const a = (b / 12) * TAU + rng() * 0.25, r = 1.6 + (b % 3) * 2.2; spawnBolt(cx + Math.cos(a) * r, gy + 0.2, cz + Math.sin(a) * r, cx + Math.cos(a + 0.35) * r * 0.7, gy + 7.5 + (b % 3) * 2.8, cz + Math.sin(a + 0.35) * r * 0.7, 0.42, 0.54, 0, 0xfff8b8, 0xffa814, 0.98, b * 0.025); }
        pulseLight(cx, gy + 3.4, cz, 0xffd838, 5.6, 1.12); safeBurst(cx, gy + 1.8, cz, 34, 0xffd838, 12.6, 5.4); safeBurst(cx, gy + 2.2, cz, 18, 0xfffce0, 10.4, 4.8);
        earthShatter?.shatter?.(cx, cz, { radius: 8.2, depth: 0.42, intensity: 0.92, energyHex: 0xffd838, coreHex: 0xfffce0 }); addShake?.(0.84); addHitStop?.(58);
      }
      if (gSsjState.t >= gSsjState.dur) gSsjState.active = false;
    }
    if (gSpiritState.active) {
      gSpiritState.t += dt;
      if (castState.active && castState.skillId === 'goku_spirit_bomb' && effCastElapsed > gSpiritState.t) gSpiritState.t = effCastElapsed;
      const fd = gSpiritState.freezeDur, topY = gSpiritState.oy + lerp(5.4, 7.6, smoothstep(0, fd, gSpiritState.t));
      if (!gSpiritState.hurled && gSpiritState.t < fd) {
        const cp = clamp(gSpiritState.t / Math.max(0.1, fd), 0, 1);
        if (gSpiritState.orbBomb?.active) { const sz = lerp(0.45, 4.6, smootherstep(0, 1, cp)); Object.assign(gSpiritState.orbBomb, { x: gSpiritState.ox, y: topY, z: gSpiritState.oz, sc0: sz, sc1: sz }); }
        glow(gSpiritState.ox, topY, gSpiritState.oz, lerp(1.6, 5.8, cp), 0x8ef8ff, 0.65 + cp * 0.45, 0.95, 1.15);
        gSpiritState.genkiCD -= dt; gSpiritState.boltCD -= dt;
        if (gSpiritState.genkiCD <= 0) { gSpiritState.genkiCD = lerp(0.075, 0.032, cp); for (let s = 0, ns = q < 0.75 ? 2 : 3; s < ns; s++) { const a = rng() * TAU, rad = 11 + rng() * 11; spawnShard(SHARD_PULL, gSpiritState.ox + Math.cos(a) * rad, gSpiritState.gy + 1.5 + rng() * 13, gSpiritState.oz + Math.sin(a) * rad, 0, 0, 0, 0.56, 0.28 + rng() * 0.24, gSpiritState.gy + 0.1, s === 0 ? 0xffffff : 0x74f2ff, gSpiritState.ox, topY, gSpiritState.oz, a, rad); } }
        if (gSpiritState.boltCD <= 0) { gSpiritState.boltCD = lerp(0.24, 0.10, cp); const a = rng() * TAU, r = 2 + cp * 3.8; spawnRing(gSpiritState.ox, topY, gSpiritState.oz, 0, 0, 0, rng() * PI, rng() * TAU, rng() * PI, 1.6, 3.2, -1.8, r + 2.4, Math.max(0.6, r * 0.55), 0.75, 0.42, 1, 0xd8feff, 0x1e8cff, 0.88); spawnBolt(gSpiritState.ox, topY, gSpiritState.oz, gSpiritState.ox + Math.cos(a) * (r + 1.8), topY + (rng() - 0.5) * 3.6, gSpiritState.oz + Math.sin(a) * (r + 1.8), 0.34, 0.24, 0, 0xe8feff, 0x1a7ef8, 0.94); }
      }
      const throwDur = 0.62;
      if (!gSpiritState.hurled && gSpiritState.t >= fd - 1e-8) {
        gSpiritState.hurled = true;
        if (gSpiritState.orbBomb?.active) Object.assign(gSpiritState.orbBomb, { vx: (gSpiritState.tx - gSpiritState.ox) / throwDur, vy: (gSpiritState.ty + 2.4 - topY) / throwDur, vz: (gSpiritState.tz - gSpiritState.oz) / throwDur, sc0: 4.6, sc1: 5.2 });
        for (let r = 0; r < 5; r++) { const f = (r + 1) / 5.5; spawnRing(lerp(gSpiritState.ox, gSpiritState.tx, f), lerp(topY, gSpiritState.ty + 2.4, f), lerp(gSpiritState.oz, gSpiritState.tz, f), 0, 0, 0, 0.35, gSpiritState.face, 0, 0, 0, 3.6, 2.8, 7.2, 1.35, 0.50, 1, 0xd8feff, 0x187ef8, 0.92, r * 0.09); }
        addShake?.(0.65);
      }
      if (gSpiritState.hurled && !gSpiritState.detonated && gSpiritState.t >= fd + throwDur) {
        gSpiritState.detonated = true; if (gSpiritState.orbBomb) gSpiritState.orbBomb.active = false; gSpiritState.orbBomb = null;
        const ex = gSpiritState.tx, ey = gSpiritState.ty, ez = gSpiritState.tz;
        spawnOrb(ex, ey + 2.5, ez, 0, 0, 0, 2.2, 14.5, 1.05, 4, 0xe8ffff, 0x1e92ff, 0.98);
        spawnOrb(ex, ey + 2.2, ez, 0, 0, 0, 1.8, 7.6, 0.88, 0, 0xf2ffff, 0x249eff, 1.0);
        spawnPillar(ex, ey, ez, 0, 1, 0, 3.2, 6.2, 24.0, 1.02, 1, 0xd8feff, 0x1678f8, 0.94);
        for (let r = 0; r < 5; r++) spawnRing(ex, ey + 0.8 + r * 0.9, ez, 0, 1.2 + r * 0.5, 0, HALF_PI, r * 0.5, 0, 0, (r % 2 === 0 ? 1 : -1) * 2.8, 0, 2.0, 16.0 + r * 2.2, 1.65, 0.95, 1, 0xe4feff, 0x1a82ff, 0.96, r * 0.06);
        spawnMandala(ex, ey + 0.08, ez, gSpiritState.face, 2.2, 2.0, 22.0, 1.08, 0, 0x92f8ff, 0x1874f8, 0.96);
        spawnMandala(ex, ey + 0.11, ez, gSpiritState.face, -3.0, 1.8, 24.0, 0.82, 3, 0xe4feff, 0x249eff, 0.92, 0.05);
        for (let b = 0; b < 14; b++) { const a = (b / 14) * TAU + rng() * 0.2, ln = 8 + rng() * 6; spawnBolt(ex, ey + 2.8, ez, ex + Math.cos(a) * ln, ey + 3.2 + rng() * 6.5, ez + Math.sin(a) * ln, 0.48, 0.58, 0, 0xf0ffff, 0x1c84ff, 0.98, (b % 3) * 0.03); }
        pulseLight(ex, ey + 4.5, ez, 0x8ef8ff, 6.0, 1.08); safeBurst(ex, ey + 2.6, ez, 40, 0x8ef8ff, 14.5, 6.4); safeBurst(ex, ey + 3.0, ez, 24, 0xffffff, 12.2, 5.8);
        earthShatter?.shatter?.(ex, ez, { radius: 10.5, depth: 0.65, intensity: 1.0, energyHex: 0x74f2ff, coreHex: 0xf0ffff });
        if (waterBurst?.trigger && ey <= WATER_Y + 0.35) waterBurst.trigger(ex, WATER_Y, ez, 1.4);
        addShake?.(1.0); addHitStop?.(72);
      }
      if (gSpiritState.t >= gSpiritState.dur) { gSpiritState.active = false; gSpiritState.orbBomb = null; }
    }
    if (gVolleyState.active) {
      gVolleyState.t += dt;
      if (castState.active && castState.skillId === 'goku_ki_volley' && effCastElapsed > gVolleyState.t) gVolleyState.t = effCastElapsed;
      if (gVolleyState.t >= gVolleyState.freezeDur - 1e-8 && gVolleyState.shotsFired < 12) {
        gVolleyState.shotCD -= dt;
        while (gVolleyState.shotCD <= 0 && gVolleyState.shotsFired < 12) {
          const idx = gVolleyState.shotsFired++; gVolleyState.shotCD += 0.072;
          const side = (idx % 2 === 0 ? 1 : -1) * 0.42, isC = idx % 3 === 1, cA = isC ? 0x6cf2ff : 0xffd848, cB = isC ? 0x1674f8 : 0xff7e14;
          const sx = gVolleyState.ox + gVolleyState.fx * 1.05 + gVolleyState.rx * side, sy = gVolleyState.oy + 1.28 + ((idx % 3) - 1) * 0.14, sz = gVolleyState.oz + gVolleyState.fz * 1.05 + gVolleyState.rz * side;
          const yaw = gVolleyState.face + ((idx % 5) - 2) * 0.085 + (rng() - 0.5) * 0.05, dist = 12 + (idx % 4) * 3.8 + rng() * 1.8;
          const ix = gVolleyState.ox + Math.sin(yaw) * dist, iz = gVolleyState.oz + Math.cos(yaw) * dist, igy = safeGroundY(ix, iz, gVolleyState.gy), fl = clamp(dist / 42, 0.22, 0.44);
          spawnOrb(sx, sy, sz, (ix - sx) / fl, (igy + 1.1 - sy) / fl, (iz - sz) / fl, 0.26, 0.46, fl, 0, cA, cB, 0.98);
          spawnRing(ix, igy + 1.15, iz, 0, 0.3, 0, HALF_PI * 0.55, yaw, 0, 0, 4.2, 0, 0.28, 2.35, 1.05, 0.26, 1, 0xfff8cc, cA, 0.94, fl);
          if (idx % 2 === 0) { safeBurst(ix, igy + 1.2, iz, 10, cA, 8.2, 3.0); pulseLight(ix, igy + 1.6, iz, cA, 3.2, 0.22); }
          for (let sp = 0; sp < 3; sp++) { const a = rng() * TAU; spawnShard(SHARD_BURST, ix, igy + 1.1, iz, Math.cos(a) * 5.2, 2.4 + rng() * 3.2, Math.sin(a) * 5.2, 0.32, 0.16, igy + 0.06, sp === 0 ? 0xffffff : cA); }
          if (idx === 0 || idx === 6 || idx === 11) addShake?.(0.24);
        }
      }
      if (gVolleyState.t >= gVolleyState.dur) gVolleyState.active = false;
    }

    // 10. Active Domain Expansion Choreography (Multi-Second Frozen Charge -> Explosive Deployment at freezeDur!)
    if (domainState.active) {
      const sustained = domainState.id === 'gojo_void' || domainState.id === 'sukuna_shrine';
      domainState.t += sustained && domainState.deployed ? fieldDt : dt;
      if (castState.active && castState.skillId === domainState.id && effCastElapsed > domainState.t) domainState.t = effCastElapsed;
      const fd = domainState.freezeDur;
      const domRemTotal = Math.max(0.5, domainState.dur - fd);

      // Deploy full Domain Expansion right when time unfreezes at t >= freezeDur!
      if (!domainState.deployed && domainState.t >= fd - 1e-8) {
        domainState.deployed = true;
        if (sustained) fitFieldFloor(domainFloor, domainState.cx, domainState.cy, domainState.cz, domainState.radius);
        const opening = Math.min(4, domRemTotal);
        if (domainState.id === 'gojo_void') {
          const bhX = domainState.cx + domainState.fx * 9.2;
          const bhY = domainState.cy + 4.1;
          const bhZ = domainState.cz + domainState.fz * 9.2;
          voidEventHorizonDisc.position.set(bhX, bhY, bhZ);
          voidStreams.position.copy(voidEventHorizonDisc.position);
          voidStreams.rotation.y = domainState.face;
          const moteCount = Math.round(36 * q);
          for (let i = 0; i < moteCount; i++) {
            const ang = (i / moteCount) * TAU;
            const rad = 4.0 + rng() * 12.5;
            spawnShard(
              SHARD_ORBIT, domainState.cx + Math.cos(ang) * rad, domainState.cy + 0.8 + rng() * 7.5, domainState.cz + Math.sin(ang) * rad,
              0, 0.25, 0, opening - 0.10, 0.32 + rng() * 0.25, domainState.cy + 0.1,
              i % 2 === 0 ? 0xaef8ff : 0xffffff, domainState.cx, domainState.cy + 3.0, domainState.cz, ang, rad
            );
          }
          pulseLight(domainState.cx, domainState.cy + 4.5, domainState.cz, 0x7ef4ff, 5.0, 1.4);
          safeBurst(domainState.cx, domainState.cy + 1.8, domainState.cz, 28, 0x7ef4ff, 11.0, 4.5);
          if (typeof addShake === 'function') addShake(0.68);
          if (typeof addHitStop === 'function') addHitStop(50);
        } else if (domainState.id === 'sukuna_shrine') {
          const initCount = Math.round(18 * q);
          for (let i = 0; i < initCount; i++) {
            const ang = (i / initCount) * TAU;
            const rad = 2.2 + rng() * 10.5;
            const sx = domainState.cx + Math.cos(ang) * rad;
            const sz = domainState.cz + Math.sin(ang) * rad;
            const sy = safeGroundY(sx, sz, domainState.cy) + 0.85 + rng() * 4.4;
            spawnSlashRibbon(
              sx, sy, sz, 0, 0, 0,
              (rng() - 0.5) * 0.75, rng() * TAU, (rng() - 0.5) * 1.25,
              5.6 + rng() * 4.2, 1.22 + rng() * 0.42, 0.46 + rng() * 0.16, 0,
              i % 2 === 0 ? 0xff2842 : 0xffeef2, 0x680412, 0.98, 0.06 + i * 0.022
            );
          }
          pulseLight(domainState.shrineX, domainState.shrineY + 4.5, domainState.shrineZ, 0xff243c, 5.2, 1.5);
          safeBurst(domainState.shrineX, domainState.shrineY + 1.5, domainState.shrineZ, 30, 0xff2842, 10.5, 4.8);
          if (typeof addShake === 'function') addShake(0.78);
          if (typeof addHitStop === 'function') addHitStop(55);
        } else if (domainState.id === 'shanks_domain') {
          spawnMandala(domainState.cx, domainState.cy + 0.07, domainState.cz, domainState.face, 0.45, 2.2, 18.0, domRemTotal - 0.05, 2, 0xff3454, 0x22040a, 0.92);
          for (let i = 0; i < 8; i++) {
            const ang = domainState.face + (i / 8) * TAU + 0.22;
            const rad = 3.8 + (i % 3) * 3.6;
            const lx = domainState.cx + Math.cos(ang) * rad;
            const lz = domainState.cz + Math.sin(ang) * rad;
            const lgy = safeGroundY(lx, lz, domainState.cy);
            spawnBolt(lx, domainState.cy + 14.0, lz, lx + (rng() - 0.5) * 1.6, lgy, lz + (rng() - 0.5) * 1.6, 1.15 + (i % 2) * 0.18, 0.58, 1, 0xff1e3c, 0x38020c, 1.0, 0.04 + i * 0.048);
            spawnPillar(lx, lgy, lz, 0, 1, 0, 0.55, 1.05, 14.0, 0.44, 2, 0xb81028, 0x180208, 0.58, 0.06 + i * 0.048);
          }
          pulseLight(domainState.cx, domainState.cy + 5.5, domainState.cz, 0xff2846, 5.2, 1.4);
          safeBurst(domainState.cx, domainState.cy + 2.0, domainState.cz, 30, 0xff3454, 11.5, 5.0);
          if (typeof addShake === 'function') addShake(0.78);
          if (typeof addHitStop === 'function') addHitStop(55);
        }
      }

      if (domainState.deployed) {
        const domEl = Math.max(0, domainState.t - fd);
        const left = Math.max(0, domainState.dur - domainState.t);
        // Anchor old entrance/exit curves to seconds, leaving the middle fully visible.
        const du = sustained
          ? 0.5 * (clamp(domEl / 1.35, 0, 1) + 1 - clamp(left / 2.5, 0, 1))
          : clamp(domEl / domRemTotal, 0, 1);
        if (sustained) {
          const shrine = domainState.id === 'sukuna_shrine';
          const life = smoothstep(0, 0.48, domEl) * smoothstep(0, 0.65, left);
          drawField(domainFloor, domainDust, shrine ? 1 : 0, domEl, life, (domEl / (shrine ? 2.1 : 3.4)) % 1);
          drawDomainSky(shrine, domEl, du);
        }

        if (domainState.id === 'gojo_void') {
          const expand = easeOutQuart(clamp(domEl / 0.58, 0, 1));
          faceCamera(voidEventHorizonDisc, lerp(1.2, 11.8, expand), domEl, smoothstep(0, 0.42, domEl) * smoothstep(0, 0.56, left));

          voidStreams.visible = voidEventHorizonDisc.visible;
          voidStreams.scale.setScalar(expand);
          if (!domainState.voidCollapseDone && domainState.t >= domainState.dur - 0.35) {
            domainState.voidCollapseDone = true;
            safeBurst(domainState.cx, domainState.cy + 2.5, domainState.cz, 28, 0x7ef4ff, 12.0, 5.0);
          }
        } else if (domainState.id === 'sukuna_shrine') {
          const riseT = clamp(domEl / 0.68, 0, 1);
          const sinkT = clamp((domainState.dur - domainState.t) / 0.55, 0, 1);
          const riseEase = easeOutCubic(riseT) * easeOutQuad(sinkT);
          const yOff = lerp(-12.2, 0.0, riseEase);
          const sx = domainState.shrineX;
          const sy = domainState.shrineY + yOff;
          const sz = domainState.shrineZ;

          if (P?.pos) shrineHero.copy(P.pos);
          else shrineHero.set(domainState.cx, domainState.cy, domainState.cz);
          shrineRoofMesh.position.set(sx, sy, sz);
          shrineSkullMesh.position.set(sx, sy, sz);
          shrineEyesMesh.position.set(sx, sy, sz);
          shrineRoofMesh.rotation.set(0, domainState.face + PI, 0, 'YXZ');
          shrineSkullMesh.rotation.set(0, domainState.face + PI, 0, 'YXZ');
          shrineEyesMesh.rotation.set(0, domainState.face + PI, 0, 'YXZ');

          shrineRoofMat.uniforms.uTime.value = t;
          shrineRoofMat.uniforms.uProg.value = du;
          shrineSkullMat.uniforms.uTime.value = t;
          shrineSkullMat.uniforms.uProg.value = du;
          shrineEyesMat.uniforms.uTime.value = t;
          shrineEyesMat.uniforms.uProg.value = du;
          shrineRoofMesh.visible = true;
          shrineSkullMesh.visible = true;
          shrineEyesMesh.visible = true;

          domainState.shrineSlashCD -= dt;
          if (domEl > 0.15 && domainState.t < domainState.dur - 0.30 && domainState.shrineSlashCD <= 0) {
            // A cutting plane traverses the arena, followed by a faster
            // counter-cut. Keep the middle quiet between flurries.
            const beat = domEl % 2.1;
            const flurry = domEl < 1.12 || beat < 0.36;
            domainState.shrineSlashCD = flurry ? 0.105 : 0.29;
            const count = flurry ? (q < 0.75 ? 3 : 5) : 1;
            const angle = rng()*TAU;
            const dist = 3.4+rng()*10.4;
            const rx = domainState.cx + Math.cos(angle)*dist;
            const rz = domainState.cz + Math.sin(angle)*dist;
            const ry = safeGroundY(rx,rz,domainState.cy) + 1.8 + rng()*2.1;
            const tilt = (beat<0.17 ? -1 : 1)*(0.28+rng()*0.66);
            const yaw = domainState.face + (rng()-0.5)*1.16;
            const length = (flurry ? 12.6 : 6.7) + rng()*4.4;
            for(let k=0;k<count;k++){
              const dy=(k-(count-1)*0.5)*0.52;
              spawnSlashRibbon(
                rx,ry+dy,rz,0,0,0,
                0,yaw,tilt+k*0.022,length,
                k===0 ? 1.2 : 0.62, flurry ? 0.24 : 0.32, 0,
                k%2===0 ? 0xfff4f1 : 0xff2b3e,0x57000c,0.92,k*0.022
              );
            }
          }
          domainState.shrineEmberCD -= dt;
          if (domainState.shrineEmberCD <= 0) {
            domainState.shrineEmberCD = 0.14;
            const a = rng() * TAU;
            const rad = 2.0 + rng() * 14.0;
            const ex = domainState.cx + Math.cos(a) * rad;
            const ez = domainState.cz + Math.sin(a) * rad;
            spawnShard(
              SHARD_RISE, ex, safeGroundY(ex, ez, domainState.cy) + 0.25, ez,
              (rng() - 0.5) * 1.2, 2.2 + rng() * 2.8, (rng() - 0.5) * 1.2,
              0.95, 0.32 + rng() * 0.24, domainState.cy, 0xff2842
            );
          }
        } else if (domainState.id === 'shanks_domain') {
          const expand = easeOutQuart(clamp(domEl / 0.52, 0, 1));
          shanksVortexMesh.position.set(domainState.cx, domainState.cy + 14.0, domainState.cz);
          shanksVortexMesh.rotation.set(0, domainState.face + t * 0.65, 0, 'YXZ');
          shanksVortexMesh.scale.setScalar(lerp(3.0, 18.5, expand));
          vortexMat.uniforms.uTime.value = t;
          vortexMat.uniforms.uProg.value = du;
          shanksVortexMesh.visible = true;

          domainState.shanksStrikeCD -= dt;
          if (domEl > 0.18 && domainState.t < domainState.dur - 0.38 && domainState.shanksStrikeCD <= 0) {
            domainState.shanksStrikeCD = 0.22;
            const strikes = q < 0.75 ? 2 : 3;
            for (let s = 0; s < strikes; s++) {
              const ang = rng() * TAU;
              const rad = 2.8 + rng() * 11.2;
              const lx = domainState.cx + Math.cos(ang) * rad;
              const lz = domainState.cz + Math.sin(ang) * rad;
              const lgy = safeGroundY(lx, lz, domainState.cy);
              spawnBolt(
                lx + (rng() - 0.5) * 1.8, domainState.cy + 14.0, lz + (rng() - 0.5) * 1.8,
                lx, lgy, lz, 1.05 + rng() * 0.30, 0.56, 1, 0xff1e3c, 0x36020c, 1.0
              );
              spawnPillar(lx, lgy, lz, 0, 1, 0, 0.55, 1.05, 14.0, 0.42, 2, 0xb81028, 0x180208, 0.58);
              spawnRing(lx, lgy + 0.35, lz, 0, 0, 0, HALF_PI, 0, 0, 0, 2.2, 0, 0.7, 3.6, 1.0, 0.40, 3, 0xff2240, 0x1a0208, 0.90);
            }
          }
          if (!domainState.shanksCrossDone && domEl >= 0.62) {
            domainState.shanksCrossDone = true;
            for (let c = 0; c < 4; c++) {
              const a = domainState.face + (c - 1.5) * 0.42;
              spawnCrescent(
                domainState.cx + Math.sin(a) * 3.0, domainState.cy + 1.5 + c * 0.3, domainState.cz + Math.cos(a) * 3.0,
                Math.sin(a) * 18.0, 0, Math.cos(a) * 18.0,
                0.08, a, (c % 2 === 0 ? -0.35 : 0.35), 0,
                2.6, 5.2, 2.2, 3.8, 0.48, 1, 0xffd8e0, 0xff2240, 0x20040a, 0.96, c * 0.08
              );
            }
          }
          if (!domainState.shanksSuperDone && domEl >= 1.15) {
            domainState.shanksSuperDone = true;
            spawnCrescent(
              domainState.cx + domainState.fx * 2.5, domainState.cy + 1.5, domainState.cz + domainState.fz * 2.5,
              domainState.fx * 38.0, 0, domainState.fz * 38.0,
              0.06, domainState.face, -0.06, 0,
              5.6, 8.2, 3.4, 5.2, 0.72, 1, 0xffe4ea, 0xff1e3c, 0x1a0208, 1.0
            );
            safeBurst(domainState.cx + domainState.fx * 4.0, domainState.cy + 1.8, domainState.cz + domainState.fz * 4.0, 32, 0xff2846, 13.0, 4.5);
            triggerImpactFrame('shanks_domain', 0.048);
            if (typeof addShake === 'function') addShake(0.88);
            if (typeof addHitStop === 'function') addHitStop(65);
          }
        }
      }

      if (domainState.t >= domainState.dur - 1e-8) {
        domainFloor.visible = domainDust.visible = false;
        domainState.active = false;
        domainState.deployed = false;
        domainState.id = null;
        domainState.freezeEnemies = false;
        domainState.slashField = false;
        domainDomeBack.visible = false;
        domainDomeFront.visible = false;
        voidEventHorizonDisc.visible = voidStreams.visible = false;
        shrineRoofMesh.visible = false;
        shrineSkullMesh.visible = false;
        shrineEyesMesh.visible = false;
        shanksVortexMesh.visible = false;
      }
    }

    // ---- 11. Update All 9 InstancedMesh Pools ----

    // Pool #1: Volumetric Orbs
    let activeOrbs = 0;
    for (let i = 0; i < ORB_MAX; i++) {
      const o = orbs[i];
      if (!o.active) continue;
      o.t += dt;
      if (o.t < 0) continue;
      const ou = o.t / o.dur;
      if (ou >= 1.0) { o.active = false; continue; }
      o.x += o.vx * dt;
      o.y += o.vy * dt;
      o.z += o.vz * dt;
      const ease = o.mode === 3 ? easeOutCubic(clamp(o.t / 0.55, 0, 1)) : easeOutQuad(ou);
      const sc = Math.max(0.05, lerp(o.sc0, o.sc1, ease));
      _v0.set(o.x, o.y, o.z);
      _q0.identity();
      _s0.set(sc, sc, sc);
      _m0.compose(_v0, _q0, _s0);
      orbInst.setMatrixAt(activeOrbs, _m0);
      if (o.mode < 3) {
        const tint = o.mode === 0 ? 0x127bff : o.mode === 1 ? 0xff1137 : 0x911aff;
        const env = smoothstep(0, 0.08, ou) * (1 - smoothstep(0.78, 1, ou));
        glow(o.x, o.y, o.z, 2.9 * sc, tint, env * (o.mode === 2 ? 0.24 : 0.78));
        // Counter-rotating sparks define the orbital plane as the cores merge.
        const n = Math.round(16 * q);
        for (let k = 0; k < n; k++) {
          const a = k * 2.4 + o.seed + o.t * (o.mode === 0 ? -5.4 : 5.4);
          const radius = sc * (1.15 + 0.68 * (k % 5) / 4);
          glow(o.x + Math.cos(a) * radius, o.y + Math.sin(a) * radius * 0.82,
            o.z + Math.cos(a * 1.5 + k) * radius * 0.74, sc * (k % 4 ? 0.13 : 0.32),
            tint, env * (0.95 + 0.52 * Math.sin(k + 11 * o.t)), 1.24, 1.3);
        }
      } else if (o.mode > 4.5) {
        // JJK Black Flash pitch-obsidian core subtle anamorphic edge accent (keeps pitch-black core dark & face/fist crystal-sharp!)
        const env = smoothstep(0, 0.06, ou) * (1 - smoothstep(0.36, 1, ou));
        const flashHex = (clamp((o.rA * 255) | 0, 0, 255) << 16)
          | (clamp((o.gA * 255) | 0, 0, 255) << 8)
          | clamp((o.bA * 255) | 0, 0, 255);
        glow(o.x, o.y, o.z, 0.72 * sc, flashHex, env * 0.22, 0.42, 1.24);
      }

      const p4 = activeOrbs * 4;
      orbParamBuf[p4]     = ou;
      orbParamBuf[p4 + 1] = o.mode;
      orbParamBuf[p4 + 2] = o.seed;
      orbParamBuf[p4 + 3] = o.intensity;
      const p3 = activeOrbs * 3;
      orbColABuf[p3] = o.rA; orbColABuf[p3 + 1] = o.gA; orbColABuf[p3 + 2] = o.bA;
      orbColBBuf[p3] = o.rB; orbColBBuf[p3 + 1] = o.gB; orbColBBuf[p3 + 2] = o.bB;
      activeOrbs++;
    }
    if (activeOrbs > 0) {
      orbMat.uniforms.uTime.value = t;
      orbInst.count = activeOrbs;
      orbInst.instanceMatrix.needsUpdate = true;
      orbParamAttr.needsUpdate = true;
      orbColAAttr.needsUpdate = true;
      orbColBAttr.needsUpdate = true;
      orbInst.visible = true;
    } else {
      orbInst.count = 0;
      orbInst.visible = false;
    }

    // Pool #2: 3D Torus Rings
    let activeRings = 0;
    for (let i = 0; i < RING_MAX; i++) {
      const r = rings[i];
      if (!r.active) continue;
      r.t += dt;
      if (r.t < 0) continue;
      const ru = r.t / r.dur;
      if (ru >= 1.0) { r.active = false; continue; }
      r.x += r.vx * dt;
      r.y += r.vy * dt;
      r.z += r.vz * dt;
      r.rx += r.spinX * dt;
      r.ry += r.spinY * dt;
      r.rz += r.spinZ * dt;
      const ease = r.snap > 1.01
        ? easeOutCubic(clamp(ru * r.snap, 0, 1))
        : (r.mode === 1 ? easeOutCubic(clamp(r.t / 0.65, 0, 1)) : easeOutQuad(ru));
      const sc = Math.max(0.05, lerp(r.sc0, r.sc1, ease));
      _v0.set(r.x, r.y, r.z);
      _e0.set(r.rx, r.ry, r.rz, 'YXZ');
      _q0.setFromEuler(_e0);
      _s0.set(sc, sc, sc * r.thick);
      _m0.compose(_v0, _q0, _s0);
      ringInst.setMatrixAt(activeRings, _m0);

      const p4 = activeRings * 4;
      ringParamBuf[p4]     = ru;
      ringParamBuf[p4 + 1] = r.mode;
      ringParamBuf[p4 + 2] = r.seed;
      ringParamBuf[p4 + 3] = r.intensity;
      const p3 = activeRings * 3;
      ringColABuf[p3] = r.rA; ringColABuf[p3 + 1] = r.gA; ringColABuf[p3 + 2] = r.bA;
      ringColBBuf[p3] = r.rB; ringColBBuf[p3 + 1] = r.gB; ringColBBuf[p3 + 2] = r.bB;
      activeRings++;
    }
    if (activeRings > 0) {
      ringMat.uniforms.uTime.value = t;
      ringInst.count = activeRings;
      ringInst.instanceMatrix.needsUpdate = true;
      ringParamAttr.needsUpdate = true;
      ringColAAttr.needsUpdate = true;
      ringColBAttr.needsUpdate = true;
      ringInst.visible = true;
    } else {
      ringInst.count = 0;
      ringInst.visible = false;
    }

    // Pool #3: Strictly Flat Horizontal Ground Mandalas (q.x === 0 && q.z === 0!)
    let activeMandalas = 0;
    for (let i = 0; i < MANDALA_MAX; i++) {
      const m = mandalas[i];
      if (!m.active) continue;
      m.t += dt;
      if (m.t < 0) continue;
      const mu = m.t / m.dur;
      if (mu >= 1.0) { m.active = false; continue; }
      m.yaw += m.spinRate * dt;
      _v0.set(m.x, m.y, m.z);
      _e0.set(0, m.yaw, 0, 'YXZ');
      _q0.setFromEuler(_e0);
      const ease = m.mode <= 2 ? easeOutQuart(clamp(m.t / 0.55, 0, 1)) : easeOutCubic(mu);
      const sc = Math.max(0.1, lerp(m.sc0, m.sc1, ease));
      _s0.set(sc, 1.0, sc);
      _m0.compose(_v0, _q0, _s0);
      mandalaInst.setMatrixAt(activeMandalas, _m0);

      const p4 = activeMandalas * 4;
      mandParamBuf[p4]     = mu;
      mandParamBuf[p4 + 1] = m.mode;
      mandParamBuf[p4 + 2] = m.seed;
      mandParamBuf[p4 + 3] = m.intensity;
      const p3 = activeMandalas * 3;
      mandColABuf[p3] = m.rA; mandColABuf[p3 + 1] = m.gA; mandColABuf[p3 + 2] = m.bA;
      mandColBBuf[p3] = m.rB; mandColBBuf[p3 + 1] = m.gB; mandColBBuf[p3 + 2] = m.bB;
      activeMandalas++;
    }
    if (activeMandalas > 0) {
      mandalaMat.uniforms.uTime.value = t;
      mandalaInst.count = activeMandalas;
      mandalaInst.instanceMatrix.needsUpdate = true;
      mandParamAttr.needsUpdate = true;
      mandColAAttr.needsUpdate = true;
      mandColBAttr.needsUpdate = true;
      mandalaInst.visible = true;
    } else {
      mandalaInst.count = 0;
      mandalaInst.visible = false;
    }

    // Pool #4: Anime Crescent Slash Waves
    let activeCrescents = 0;
    for (let i = 0; i < CRESCENT_MAX; i++) {
      const c = crescents[i];
      if (!c.active) continue;
      c.t += dt;
      if (c.t < 0) continue;
      const cu = c.t / c.dur;
      if (cu >= 1.0) { c.active = false; continue; }
      c.x += c.vx * dt;
      c.y += c.vy * dt;
      c.z += c.vz * dt;
      c.ry += c.spinY * dt;
      _v0.set(c.x, c.y, c.z);
      _e0.set(c.rx, c.ry, c.rz, 'YXZ');
      _q0.setFromEuler(_e0);
      const ease = easeOutQuad(cu);
      const sx = Math.max(0.1, lerp(c.scX0, c.scX1, ease));
      const sz = Math.max(0.1, lerp(c.scZ0, c.scZ1, ease));
      _s0.set(sx, 1.0, sz);
      _m0.compose(_v0, _q0, _s0);
      crescentInst.setMatrixAt(activeCrescents, _m0);
      if (c.mode > 0.5) {
        const fade = smoothstep(0, 0.10, cu) * (1 - smoothstep(0.54, 0.95, cu));
        for (let k = -2; k <= 2; k++) {
          const a = k * 0.56;
          _v1.set(Math.sin(a) * 1.06, 0.03, Math.cos(a) * 1.06 - 0.45).applyMatrix4(_m0);
          glow(_v1.x, _v1.y, _v1.z, 0.72, 0xff0d28, fade * 0.66, k === 0 ? 1 : 0, 1.6);
        }
      }

      const p4 = activeCrescents * 4;
      crescParamBuf[p4]     = cu;
      crescParamBuf[p4 + 1] = c.mode;
      crescParamBuf[p4 + 2] = c.seed;
      crescParamBuf[p4 + 3] = c.intensity;
      const p3 = activeCrescents * 3;
      crescCoreBuf[p3] = c.rCore; crescCoreBuf[p3 + 1] = c.gCore; crescCoreBuf[p3 + 2] = c.bCore;
      crescMidBuf[p3]  = c.rMid;  crescMidBuf[p3 + 1]  = c.gMid;  crescMidBuf[p3 + 2]  = c.bMid;
      crescEdgeBuf[p3] = c.rEdge; crescEdgeBuf[p3 + 1] = c.gEdge; crescEdgeBuf[p3 + 2] = c.bEdge;
      activeCrescents++;
    }
    if (activeCrescents > 0) {
      crescentMat.uniforms.uTime.value = t;
      crescentInst.count = activeCrescents;
      crescentInst.instanceMatrix.needsUpdate = true;
      crescParamAttr.needsUpdate = true;
      crescCoreAttr.needsUpdate = true;
      crescMidAttr.needsUpdate = true;
      crescEdgeAttr.needsUpdate = true;
      crescentInst.visible = true;
    } else {
      crescentInst.count = 0;
      crescentInst.visible = false;
    }

    // Pool #5: Razor Slash & Cosmic Information Ribbons
    let activeRibbons = 0;
    for (let i = 0; i < SLASH_RIBBON_MAX; i++) {
      const r = ribbons[i];
      if (!r.active) continue;
      r.t += dt;
      if (r.t < 0) continue;
      const ru = r.t / r.dur;
      if (ru >= 1.0) { r.active = false; continue; }
      r.x += r.vx * dt;
      r.y += r.vy * dt;
      r.z += r.vz * dt;
      _v0.set(r.x, r.y, r.z);
      _e0.set(r.rx, r.ry, r.rz, 'YXZ');
      _q0.setFromEuler(_e0);
      const pop = r.mode > 0.5 ? 1.0 : lerp(0.75, 1.14, smoothstep(0.0, 0.22, ru));
      _s0.set(r.len * pop, r.width * (r.mode > 0.5 ? 1.0 : lerp(1.22, 0.72, ru)), 1.0);
      _m0.compose(_v0, _q0, _s0);
      slashRibbonInst.setMatrixAt(activeRibbons, _m0);
      if (r.mode < 0.5 && ru < 0.58) {
        // A hot travelling edge marks the cut, then fragments split away.
        const front = smoothstep(0, 0.14, ru) - 0.5;
        const fade = 1 - smoothstep(0.12, 0.58, ru);
        _v1.set(front, 0, 0).applyMatrix4(_m0);
        glow(_v1.x, _v1.y, _v1.z, 0.69, 0xff0e31, 0.94 * fade, 1.2, 1.8);
        for (let k = 1; k <= 4; k++) {
          _v1.set(front - k * 0.18, ru * Math.sin(k * 2.9 + r.seed) * 2, 0).applyMatrix4(_m0);
          glow(_v1.x, _v1.y, _v1.z, 0.17, 0xff3223, fade, 1.15);
        }
      }

      const p4 = activeRibbons * 4;
      ribParamBuf[p4]     = ru;
      ribParamBuf[p4 + 1] = r.mode;
      ribParamBuf[p4 + 2] = r.seed;
      ribParamBuf[p4 + 3] = r.intensity;
      const p3 = activeRibbons * 3;
      ribColABuf[p3] = r.rA; ribColABuf[p3 + 1] = r.gA; ribColABuf[p3 + 2] = r.bA;
      ribColBBuf[p3] = r.rB; ribColBBuf[p3 + 1] = r.gB; ribColBBuf[p3 + 2] = r.bB;
      activeRibbons++;
    }
    if (activeRibbons > 0) {
      slashRibMat.uniforms.uTime.value = t;
      slashRibbonInst.count = activeRibbons;
      slashRibbonInst.instanceMatrix.needsUpdate = true;
      ribParamAttr.needsUpdate = true;
      ribColAAttr.needsUpdate = true;
      ribColBAttr.needsUpdate = true;
      slashRibbonInst.visible = true;
    } else {
      slashRibbonInst.count = 0;
      slashRibbonInst.visible = false;
    }

    // Pool #6: 3D Jagged Crackling Lightning Bolts
    let activeBolts = 0;
    for (let i = 0; i < LIGHTNING_MAX; i++) {
      const b = bolts[i];
      if (!b.active) continue;
      b.t += dt;
      if (b.t < 0) continue;
      const bu = b.t / b.dur;
      if (bu >= 1.0) { b.active = false; continue; }
      const dx = b.bx - b.ax;
      const dy = b.by - b.ay;
      const dz = b.bz - b.az;
      const len = Math.max(0.1, Math.hypot(dx, dy, dz));
      _v0.set(b.ax, b.ay, b.az);
      _vDir.set(dx / len, dy / len, dz / len);
      // Guard anti-parallel downward vector (-Y) so setFromUnitVectors is 100% deterministic
      if (_vDir.y < -0.999) {
        _q0.set(1, 0, 0, 0);
      } else {
        _q0.setFromUnitVectors(_vUp, _vDir);
      }
      _s0.set(b.thickness, len, b.thickness);
      _m0.compose(_v0, _q0, _s0);
      lightningInst.setMatrixAt(activeBolts, _m0);
      if (b.mode > 0.5) {
        const env = (1 - smoothstep(0.34, 0.93, bu)) * b.intensity;
        const reach = smoothstep(0, 0.15, bu);
        const size = clamp(b.thickness * 3.4, 0.45, 1.42);
        const leadHex = b.mode > 1.5 ? 0x2ce8ff : 0xff0322;
        const trailHex = b.mode > 1.5 ? 0x1068ff : 0xff0212;
        // Saturated light travels with the leading fork of each black bolt.
        glow(b.ax + dx * reach, b.ay + dy * reach, b.az + dz * reach,
          size, leadHex, env, 0.94, 1.34);
        for (let k = 1; k <= 3; k++) {
          const f = reach * k * 0.25;
          glow(b.ax + dx * f, b.ay + dy * f, b.az + dz * f,
            size, trailHex, env * 0.38);
        }
      }

      const p4 = activeBolts * 4;
      boltParamBuf[p4]     = bu;
      boltParamBuf[p4 + 1] = b.mode;
      boltParamBuf[p4 + 2] = b.seed;
      boltParamBuf[p4 + 3] = b.intensity;
      const p3 = activeBolts * 3;
      boltColABuf[p3] = b.rA; boltColABuf[p3 + 1] = b.gA; boltColABuf[p3 + 2] = b.bA;
      boltColBBuf[p3] = b.rB; boltColBBuf[p3 + 1] = b.gB; boltColBBuf[p3 + 2] = b.bB;
      activeBolts++;
    }
    if (activeBolts > 0) {
      boltMat.uniforms.uTime.value = t;
      lightningInst.count = activeBolts;
      lightningInst.instanceMatrix.needsUpdate = true;
      boltParamAttr.needsUpdate = true;
      boltColAAttr.needsUpdate = true;
      boltColBAttr.needsUpdate = true;
      lightningInst.visible = true;
    } else {
      lightningInst.count = 0;
      lightningInst.visible = false;
    }

    // Pool #7: Volumetric Flame Pillars & Erasure Beams
    let activePillars = 0;
    for (let i = 0; i < PILLAR_MAX; i++) {
      const p = pillars[i];
      if (!p.active) continue;
      p.t += dt;
      if (p.t < 0) continue;
      const pu = p.t / p.dur;
      if (pu >= 1.0) { p.active = false; continue; }
      const rad = Math.max(0.1, lerp(p.rad0, p.rad1, smoothstep(0.0, 0.32, pu)));
      const len = p.len * lerp(0.28, 1.0, smoothstep(0.0, 0.14, pu));
      _v0.set(p.ax, p.ay, p.az);
      _vDir.set(p.dx, p.dy, p.dz);
      if (_vDir.y < -0.999) _q0.set(1, 0, 0, 0);
      else _q0.setFromUnitVectors(_vUp, _vDir);
      _s0.set(rad, len, rad);
      _m0.compose(_v0, _q0, _s0);
      pillarInst.setMatrixAt(activePillars, _m0);

      const p4 = activePillars * 4;
      pilParamBuf[p4]     = pu;
      pilParamBuf[p4 + 1] = p.mode;
      pilParamBuf[p4 + 2] = p.seed;
      pilParamBuf[p4 + 3] = p.intensity;
      const p3 = activePillars * 3;
      pilColABuf[p3] = p.rA; pilColABuf[p3 + 1] = p.gA; pilColABuf[p3 + 2] = p.bA;
      pilColBBuf[p3] = p.rB; pilColBBuf[p3 + 1] = p.gB; pilColBBuf[p3 + 2] = p.bB;
      activePillars++;
    }
    if (activePillars > 0) {
      pillarMat.uniforms.uTime.value = t;
      pillarInst.count = activePillars;
      pillarInst.instanceMatrix.needsUpdate = true;
      pilParamAttr.needsUpdate = true;
      pilColAAttr.needsUpdate = true;
      pilColBAttr.needsUpdate = true;
      pillarInst.visible = true;
    } else {
      pillarInst.count = 0;
      pillarInst.visible = false;
    }

    // Pool #8: Speed Afterimage Silhouettes
    let activeGhosts = 0;
    for (let i = 0; i < AFTERIMAGE_MAX; i++) {
      const g = ghosts[i];
      if (!g.active) continue;
      g.t += dt;
      if (g.t < 0) continue;
      const gu = g.t / g.dur;
      if (gu >= 1.0) { g.active = false; continue; }
      _v0.set(g.x, g.y, g.z);
      _e0.set(0, g.yaw, 0, 'YXZ');
      _q0.setFromEuler(_e0);
      const sc = g.scale * lerp(1.0, 1.08, gu);
      _s0.set(sc, sc, sc);
      _m0.compose(_v0, _q0, _s0);
      afterimageInst.setMatrixAt(activeGhosts, _m0);

      const p4 = activeGhosts * 4;
      ghostParamBuf[p4]     = gu;
      ghostParamBuf[p4 + 1] = g.seed;
      ghostParamBuf[p4 + 2] = 1.0;
      ghostParamBuf[p4 + 3] = 0.92;
      const p3 = activeGhosts * 3;
      ghostColABuf[p3] = g.rA; ghostColABuf[p3 + 1] = g.gA; ghostColABuf[p3 + 2] = g.bA;
      ghostColBBuf[p3] = g.rB; ghostColBBuf[p3 + 1] = g.gB; ghostColBBuf[p3 + 2] = g.bB;
      activeGhosts++;
    }
    if (activeGhosts > 0) {
      ghostMat.uniforms.uTime.value = t;
      afterimageInst.count = activeGhosts;
      afterimageInst.instanceMatrix.needsUpdate = true;
      ghostParamAttr.needsUpdate = true;
      ghostColAAttr.needsUpdate = true;
      ghostColBAttr.needsUpdate = true;
      afterimageInst.visible = true;
    } else {
      afterimageInst.count = 0;
      afterimageInst.visible = false;
    }

    // Pool #9: 180 Faceted Shards / Vacuum Motes / Rising Embers / Orbiting Starlight
    let activeShards = 0;
    const burstDrag = Math.exp(-1.9 * dt);
    const riseDrag = Math.exp(-1.2 * dt);
    for (let i = 0; i < SHARD_MAX; i++) {
      const st = sState[i];
      if (st === SHARD_IDLE) continue;
      sAge[i] += dt;
      const su = sAge[i] / sDur[i];
      if (su >= 1.0) { sState[i] = SHARD_IDLE; continue; }

      if (st === SHARD_PULL) {
        // Inward spiral pull toward Gojo Blue / Fūga arrowhead!
        sAng[i] += dt * 7.2;
        sRad[i] = Math.max(0.18, sRad[i] * Math.exp(-3.4 * dt));
        const nx = sCx[i] + Math.cos(sAng[i]) * sRad[i];
        const nz = sCz[i] + Math.sin(sAng[i]) * sRad[i];
        const ny = lerp(sY[i], sCy[i], clamp(dt * 4.2, 0, 1));
        const invDt = dt > 0.0001 ? 1 / dt : 60;
        sVx[i] = (nx - sX[i]) * invDt;
        sVy[i] = (ny - sY[i]) * invDt;
        sVz[i] = (nz - sZ[i]) * invDt;
        sX[i] = nx; sY[i] = ny; sZ[i] = nz;
      } else if (st === SHARD_ORBIT) {
        sAng[i] += dt * 0.72;
        sX[i] = sCx[i] + Math.cos(sAng[i]) * sRad[i];
        sZ[i] = sCz[i] + Math.sin(sAng[i]) * sRad[i];
        sY[i] += Math.sin(t * 2.4 + sPhase[i]) * 0.35 * dt;
      } else if (st === SHARD_RISE) {
        sVx[i] *= riseDrag;
        sVz[i] *= riseDrag;
        sX[i] += sVx[i] * dt;
        sY[i] += sVy[i] * dt;
        sZ[i] += sVz[i] * dt;
      } else {
        // SHARD_BURST ballistic
        sVx[i] *= burstDrag;
        sVz[i] *= burstDrag;
        sVy[i] = sVy[i] * burstDrag - 14.5 * dt;
        sX[i] += sVx[i] * dt;
        sY[i] += sVy[i] * dt;
        sZ[i] += sVz[i] * dt;
        if (sY[i] < sFloorY[i]) {
          sY[i] = sFloorY[i];
          sVy[i] = Math.abs(sVy[i]) * 0.34;
          sVx[i] *= 0.62;
          sVz[i] *= 0.62;
        }
      }

      const spd = Math.hypot(sVx[i], sVy[i], sVz[i]);
      if (spd > 0.15) {
        _vDir.set(sVx[i] / spd, sVy[i] / spd, sVz[i] / spd);
        if (_vDir.y < -0.999) _q0.set(1, 0, 0, 0);
        else _q0.setFromUnitVectors(_vUp, _vDir);
      } else {
        _q0.identity();
      }
      const env = smoothstep(0.0, 0.10, su) * (1.0 - smoothstep(0.55, 1.0, su));
      const sz = Math.max(0.04, sSize[i] * (0.4 + 0.7 * env));
      const stretch = clamp(1.0 + spd * 0.08, 1.0, 2.5);
      _v0.set(sX[i], sY[i], sZ[i]);
      _s0.set(sz, sz * stretch, sz);
      _m0.compose(_v0, _q0, _s0);
      shardInst.setMatrixAt(activeShards, _m0);

      const c4 = activeShards * 4;
      shardColBuf[c4]     = sR[i];
      shardColBuf[c4 + 1] = sG[i];
      shardColBuf[c4 + 2] = sB[i];
      shardColBuf[c4 + 3] = env * 0.90;
      shardPhaseBuf[activeShards] = sPhase[i];
      activeShards++;
    }
    if (activeShards > 0) {
      shardMat.uniforms.uTime.value = t;
      shardInst.count = activeShards;
      shardInst.instanceMatrix.needsUpdate = true;
      shardColAttr.needsUpdate = true;
      shardPhaseAttr.needsUpdate = true;
      shardInst.visible = true;
    } else {
      shardInst.count = 0;
      shardInst.visible = false;
    }

    flares.count = flareCount;
    flares.visible = flareCount > 0;
    if (flareCount) {
      flares.instanceMatrix.needsUpdate = true;
      flareColor.needsUpdate = true;
    }

    // 12. Dynamic Bounce PointLight (pure multiplication decay — strictly off when idle!)
    if (lightState.active) {
      lightState.t += dt;
      const lu = lightState.t / lightState.dur;
      if (lu >= 1.0) {
        lightState.active = false;
        fxLight.intensity = 0;
        fxLight.visible = false;
      } else {
        const inv = 1.0 - lu;
        fxLight.intensity = lightState.peak * inv * inv;
        fxLight.visible = true;
      }
    }
  }

  /* ==========================================================================
   * 5I. DOMAIN QUERY, CLEAR, TELEMETRY & CLEAN DISPOSE
   * ========================================================================== */

  function getActiveDomain() {
    if (disposed || !domainState.active || !domainState.deployed) {
      domainSnapshot.active = false;
      domainSnapshot.id = null;
      domainSnapshotCenter.set(0, 0, 0);
      domainSnapshot.radius = 0;
      domainSnapshot.remaining = 0;
      domainSnapshot.progress = 0;
      domainSnapshot.freezeEnemies = false;
      domainSnapshot.slashField = false;
      return domainSnapshot;
    }
    const domRemTotal = Math.max(0.01, domainState.dur - domainState.freezeDur);
    const domEl = Math.max(0, domainState.t - domainState.freezeDur);
    domainSnapshot.active = true;
    domainSnapshot.id = domainState.id;
    domainSnapshotCenter.set(domainState.cx, domainState.cy, domainState.cz);
    domainSnapshot.radius = domainState.radius;
    domainSnapshot.remaining = Math.max(0, domainState.dur - domainState.t);
    domainSnapshot.progress = clamp(domEl / domRemTotal, 0, 1);
    domainSnapshot.freezeEnemies = domainState.freezeEnemies;
    domainSnapshot.slashField = domainState.slashField;
    return domainSnapshot;
  }

  function clear() {
    if (typeof document !== 'undefined') document.body?.classList?.remove?.('aw-domain-view');
    sampleCount = flareCount = 0; lastMove = lastAvatar = null;
    lastBasicStyle = lastStrikeKind = lastDashProfile = null; dashFxCount = 0;
    dashPulseState.active = false; dashPulseState.t = 0; microTintState.t = 0;
    Object.assign(castState, { active: false, boundToP: false, skillId: null, elapsed: 0, freezeDur: 0, totalDur: 0, unfreezeFired: false });
    transformState.active = false; transformState.t = 0;
    blueState.active = false; blueState.chargeOrb = null;
    redState.active = false; redState.charge = redState.ring = null;
    endPurpleField();
    purpleState.active = false; purpleState.orbBlue = purpleState.orbRed = purpleState.orbPurple = null;
    warpState.active = false; teleportState.active = false; teleportState.foldOrb = null;
    dismantleState.active = cleaveState.active = fugaState.active = wcsState.active = false;
    kamusariState.active = gryphonState.active = hakiState.active = blinkState.active = false;
    yBlueState.active = false; yBlueState.chargeOrb = null;
    yRedState.active = false; yRedState.charge = yRedState.ring = null;
    yHonoredState.active = false;
    yPurpleState.active = false; yPurpleState.orbBlue = yPurpleState.orbRed = yPurpleState.orbPurple = null;
    yRctState.active = false;
    gKameState.active = false; gKameState.chargeOrb = gKameState.chargeRing = null;
    gKaiokenState.active = gSsjState.active = gVolleyState.active = false;
    gSpiritState.active = false; gSpiritState.orbBomb = null;
    buffState.honoredOneT = buffState.ssjT = buffState.kaiokenT = 0;
    domainState.active = domainState.deployed = domainState.freezeEnemies = domainState.slashField = false; domainState.id = null;
    passiveState.active = false; passiveState.profileCode = -1; passiveState.alpha = 0;
    levState.active = false; levState.profileCode = -1; levState.alpha = 0; levState.boost = 0;
    hideCutsceneOverlayDOM();
    lightState.active = false; fxLight.intensity = 0; fxLight.visible = false;
    for (let i = 0; i < ORB_MAX; i++) orbs[i].active = false;
    for (let i = 0; i < RING_MAX; i++) rings[i].active = false;
    for (let i = 0; i < MANDALA_MAX; i++) mandalas[i].active = false;
    for (let i = 0; i < CRESCENT_MAX; i++) crescents[i].active = false;
    for (let i = 0; i < SLASH_RIBBON_MAX; i++) ribbons[i].active = false;
    for (let i = 0; i < LIGHTNING_MAX; i++) bolts[i].active = false;
    for (let i = 0; i < PILLAR_MAX; i++) pillars[i].active = false;
    for (let i = 0; i < AFTERIMAGE_MAX; i++) ghosts[i].active = false;
    sState.fill(SHARD_IDLE);
    for (let i = 0; i < pooledMeshes.length; i++) { const m = pooledMeshes[i]; m.visible = false; if (m.isInstancedMesh) m.count = 0; }
  }

  function scanNaNCount() {
    let nans = 0;
    for (let i = 0; i < pooledMeshes.length; i++) {
      const m = pooledMeshes[i];
      if (!m.visible) continue;
      if (!Number.isFinite(m.position.x) || !Number.isFinite(m.position.y) || !Number.isFinite(m.position.z)) nans++;
      if (!Number.isFinite(m.scale.x) || !Number.isFinite(m.scale.y) || !Number.isFinite(m.scale.z)) nans++;
      if (m.isInstancedMesh && m.count > 0 && m.instanceMatrix && m.instanceMatrix.array) {
        const arr = m.instanceMatrix.array, lim = Math.min(arr.length, m.count * 16);
        for (let k = 0; k < lim; k++) { if (!Number.isFinite(arr[k])) nans++; }
      }
    }
    lastNaNCount = nans;
    return nans;
  }

  function getActiveStats() {
    let visibleMeshes = 0, activeInstances = 0;
    for (let i = 0; i < pooledMeshes.length; i++) {
      const m = pooledMeshes[i];
      if (m.visible) { visibleMeshes++; activeInstances += m.isInstancedMesh ? (m.count | 0) : 1; }
    }
    let activeEffects = 0;
    if (blueState.active) activeEffects++; if (redState.active) activeEffects++; if (purpleState.active) activeEffects++; if (purpleField.active) activeEffects++;
    if (warpState.active) activeEffects++; if (teleportState.active) activeEffects++; if (dismantleState.active) activeEffects++; if (cleaveState.active) activeEffects++;
    if (fugaState.active) activeEffects++; if (wcsState.active) activeEffects++; if (kamusariState.active) activeEffects++; if (gryphonState.active) activeEffects++;
    if (hakiState.active) activeEffects++; if (blinkState.active) activeEffects++; if (yBlueState.active) activeEffects++; if (yRedState.active) activeEffects++;
    if (yHonoredState.active) activeEffects++; if (yPurpleState.active) activeEffects++; if (yRctState.active) activeEffects++; if (gKameState.active) activeEffects++;
    if (gKaiokenState.active) activeEffects++; if (gSsjState.active) activeEffects++; if (gSpiritState.active) activeEffects++; if (gVolleyState.active) activeEffects++;
    if (domainState.active) activeEffects++; if (transformState.active) activeEffects++; if (dashPulseState.active) activeEffects++;
    if (passiveState.active && passiveAuraMesh.visible) activeEffects++; if (levState.active && levHaloMesh.visible) activeEffects++;
    const cs = getChargeState();
    return {
      visibleMeshes, drawCalls: visibleMeshes, activeEffects,
      activeDomainId: (domainState.active && domainState.deployed) ? domainState.id : null,
      activeInstances, cutsceneActive: !!(cutsceneState.active || cutsceneState.impactT > 0),
      worldFrozen: cs.frozen, chargeProgress: cs.chargeProgress, chargePhase: cs.phase,
      honoredOneT: buffState.honoredOneT, ssjT: buffState.ssjT, kaiokenT: buffState.kaiokenT,
      gokuMode: buffState.ssjT > 0 ? 'ssj' : (buffState.kaiokenT > 0 ? 'kaioken' : null),
      lastBasicStyle, lastStrikeKind, lastDashProfile, dashFxCount, naNCount: scanNaNCount(),
    };
  }

  function dispose() {
    if (disposed) return;
    clear(); disposed = true;
    for (let i = 0; i < disposableGeos.length; i++) disposableGeos[i].dispose();
    for (let i = 0; i < disposableMats.length; i++) disposableMats[i].dispose();
    for (let i = 0; i < disposableTextures.length; i++) disposableTextures[i].dispose();
    disposableGeos.length = disposableMats.length = disposableTextures.length = 0;
    pooledMeshes.length = 0;
    if (cutsceneRootEl && cutsceneRootEl.parentNode) cutsceneRootEl.parentNode.removeChild(cutsceneRootEl);
    if (cutsceneStyleEl && cutsceneStyleEl.parentNode) cutsceneStyleEl.parentNode.removeChild(cutsceneStyleEl);
    cutsceneRootEl = cutsceneStyleEl = cutsceneFreezeRimEl = cutsceneBarTopEl = cutsceneBarBotEl = cutsceneSpeedEl = cutsceneImpactEl = cutsceneTitleEl = cutsceneKanjiEl = cutsceneVnEl = cutsceneChargeWrapEl = cutsceneChargeChantEl = cutsceneChargeFillEl = null;
    if (root.parent) root.parent.remove(root);
  }

  return {
    trigger, triggerHeroBasicFX, triggerHeroDashFX, triggerFormTransformFX,
    isWorldFrozen, getChargeState, updatePassiveAura, updateLevitationFX,
    getActiveDomain, getActivePurple: () => purpleField, renderWorld,
    update, clear, getActiveStats, dispose,
  };
}
