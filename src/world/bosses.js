import { createSeaKing, disposeSeaKingAsset, SEA_KING_URL, SEA_KING_HEIGHT } from './sea_king.js';
import { createSonarTitan, disposeSonarTitanAsset, SONAR_TITAN_URL, SONAR_TITAN_HEIGHT } from './sonar_titan_rig.js';
import { createKurogane, disposeKuroganeAsset, KUROGANE_URL, KUROGANE_HEIGHT } from './kurogane_rig.js';
import { createAldrich, disposeAldrichAsset, ALDRICH_URL, ALDRICH_HEIGHT } from './aldrich_rig.js';
import { createNemesis, disposeNemesisAsset, NEMESIS_URL, NEMESIS_HEIGHT } from './nemesis_rig.js';
import { createBossSkillVFX } from './boss_skill_vfx.js';

// Ultra-Hard Multi-Phase 3D Anime World Boss System for Aether Hunters
// Owns: 512x512 procedural boss textures, 5 high-detail articulated 3D Raid Bosses
//       (Kurogane, Leviathan, Solaris Titan, Dragon Nemesis, Aetherion),
//       pooled 3D telegraphs/projectiles/beams/meteors/domes/fissures/hazards,
//       Stagger (Phá Giáp) + Perfect Dodge detection + dedicated Raid Boss HUD.

/* ===== DEFAULT SAFE ARENA FALLBACK COORDINATES ===== */
export const DEFAULT_BOSS_ARENAS = {
  kurogane: { id: 'kurogane', bossId: 'kurogane', name: 'Rừng Bóng Đêm', biome: 1, x: -60, z: -290, radius: 22, floorY: 8.5 },
  leviathan: { id: 'leviathan', bossId: 'leviathan', name: 'Hồ Ngọc Lam', biome: 2, x: 245, z: 185, radius: 22, floorY: -0.85 },
  titan: { id: 'titan', bossId: 'titan', name: 'Đỉnh Núi Sao Đá', biome: 3, x: 360, z: -340, radius: 22, floorY: 28.0 },
  ignis: { id: 'ignis', bossId: 'ignis', name: 'Vùng Đất Dung Nham', biome: 4, x: -360, z: 320, radius: 22, floorY: 14.0 },
  aetherion: { id: 'aetherion', bossId: 'aetherion', name: 'Cấm Địa Thiên Đỉnh', biome: 5, x: -480, z: -540, radius: 22, floorY: 36.0 }
};

/* ===== 5 ULTRA-HARD WORLD BOSS DEFINITIONS ===== */
const _BOSS_DEFS_LIST = [
  {
    id: 'kurogane',
    name: 'KIẾM THÁNH HẮC ÁM · KUROGANE',
    shortName: 'Kurogane',
    title: 'Ảnh Kiếm Rừng Bóng Đêm',
    location: 'Rừng Bóng Đêm',
    biome: 1,
    maxHp: 1150,
    staggerMax: 100,
    phases: 2,
    phaseThresholds: [0.5],
    stars: 5,
    starText: '★★★★★',
    hitRadius: 2.35,
    hitHeight: 4.5,
    arenaRadius: 22,
    colorHex: 0xff2a55,
    secondaryHex: 0x9b30ff,
    accentColor: '#ff3b6b',
    barGradient: 'linear-gradient(90deg,#8a0d2e 0%,#e61c4f 52%,#ff94a8 100%)',
    rewards: { atk: 12, maxHp: 35, xp: 450, crystals: 6, blessing: 'Kiếm Ý Hắc Ám' },
    defaultPos: { x: -60, z: -290 }
  },
  {
    id: 'leviathan',
    name: 'HẢI LONG VƯƠNG',
    shortName: 'Hải Long Vương',
    title: 'Deep Sea King · Bạo Chúa Vực Sâu',
    location: 'Hồ Ngọc Lam',
    biome: 2,
    maxHp: 1450,
    staggerMax: 120,
    phases: 2,
    phaseThresholds: [0.5],
    stars: 5,
    starText: '★★★★★',
    hitRadius: 1.05,
    hitHeight: 2.45,
    arenaRadius: 22,
    colorHex: 0x38d8ff,
    secondaryHex: 0x9ef8ff,
    accentColor: '#4ee6ff',
    barGradient: 'linear-gradient(90deg,#0c52a8 0%,#26b8f2 55%,#c2fcff 100%)',
    rewards: { atk: 15, maxHp: 45, xp: 650, crystals: 7, blessing: 'Hàn Băng Hải Vương' },
    defaultPos: { x: 245, z: 185 }
  },
  {
    id: 'titan',
    name: 'CỰ THẦN THÁI CỔ · SOLARIS TITAN',
    shortName: 'Solaris Titan',
    title: 'Cổ Thần Đỉnh Sao Đá',
    location: 'Đỉnh Núi Sao Đá',
    biome: 3,
    maxHp: 1850,
    staggerMax: 145,
    phases: 2,
    phaseThresholds: [0.5],
    stars: 5.5,
    starText: '★★★★★+',
    hitRadius: 3.4,
    hitHeight: 9.5,
    arenaRadius: 22,
    colorHex: 0xffc838,
    secondaryHex: 0xfff0a0,
    accentColor: '#ffd452',
    barGradient: 'linear-gradient(90deg,#945208 0%,#e89e1a 52%,#fff2a8 100%)',
    rewards: { atk: 18, maxHp: 55, xp: 850, crystals: 8, blessing: 'Ánh Dương Thái Cổ' },
    defaultPos: { x: 360, z: -340 }
  },
  {
    id: 'ignis',
    name: 'Dragon Nemesis',
    shortName: 'Dragon Nemesis',
    title: 'Kỵ Sĩ Hắc Hỏa',
    location: 'Vùng Đất Dung Nham',
    biome: 4,
    maxHp: 2150,
    staggerMax: 155,
    phases: 2,
    phaseThresholds: [0.5],
    stars: 6,
    starText: '★★★★★★',
    hitRadius: 3.1,
    hitHeight: 7.5,
    arenaRadius: 22,
    colorHex: 0xff5218,
    secondaryHex: 0xffae2b,
    accentColor: '#ff6428',
    barGradient: 'linear-gradient(90deg,#7a1004 0%,#e83c10 52%,#ffbf48 100%)',
    rewards: { atk: 21, maxHp: 65, xp: 1100, crystals: 10, blessing: 'Hỏa Ngục Nemesis' },
    defaultPos: { x: -360, z: 320 }
  },
  {
    id: 'aetherion',
    name: 'CỔ LONG VỰC THẲM · AETHERION',
    shortName: 'Aetherion',
    title: 'Đế Long Cấm Địa Thiên Đỉnh',
    location: 'Cấm Địa Thiên Đỉnh',
    biome: 5,
    maxHp: 2900,
    staggerMax: 185,
    phases: 3,
    phaseThresholds: [0.6, 0.25],
    stars: 7,
    starText: '★★★★★★★',
    hitRadius: 4.2,
    hitHeight: 9.0,
    arenaRadius: 22,
    colorHex: 0xb84aff,
    secondaryHex: 0xffd25a,
    accentColor: '#d072ff',
    barGradient: 'linear-gradient(90deg,#4c0e8f 0%,#b824d8 48%,#ff4a7a 78%,#ffe27a 100%)',
    rewards: { atk: 25, maxHp: 80, xp: 1500, crystals: 12, blessing: 'Thánh Long Vực Thẳm' },
    defaultPos: { x: -480, z: -540 }
  }
];

// Expose BOSS_DEFS as an Array of 5 definitions AND allow non-enumerable keyed lookup (BOSS_DEFS.kurogane, etc.)
export const BOSS_DEFS = _BOSS_DEFS_LIST;
for (let i = 0; i < _BOSS_DEFS_LIST.length; i++) {
  Object.defineProperty(BOSS_DEFS, _BOSS_DEFS_LIST[i].id, {
    value: _BOSS_DEFS_LIST[i],
    enumerable: false,
    configurable: false,
    writable: false
  });
}

/* ===== LOCAL MATH & GEOMETRY SAFETY HELPERS ===== */
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const lerp = (a, b, t) => a + (b - a) * t;
const damp = (a, b, k, dt) => lerp(a, b, 1 - Math.exp(-k * dt));
const smoothstep = (e0, e1, x) => {
  const t = clamp((x - e0) / (e1 - e0 || 1), 0, 1);
  return t * t * (3 - 2 * t);
};
const rand = (a, b) => a + Math.random() * (b - a);
const angDiff = (a, b) => {
  let d = (b - a) % (Math.PI * 2);
  if (d > Math.PI) d -= Math.PI * 2;
  if (d < -Math.PI) d += Math.PI * 2;
  return d;
};

/* ===== PER-BOSS SMOOTH LOCOMOTION & COMBAT CIRCLING TUNING ===== */
const BOSS_LOCO_CFG = {
  kurogane:  { maxSpeed: 6.2, p2Speed: 7.8, desiredDist: 4.2, kAccel: 9.5,  kDecel: 11.5, strafeScale: 0.58, maxYawRate: 9.5 },
  leviathan: { maxSpeed: 7.4, p2Speed: 9.2, desiredDist: 2.8, kAccel: 11.5, kDecel: 13.0, strafeScale: 0.72, maxYawRate: 8.8 },
  titan:     { maxSpeed: 3.2, p2Speed: 3.6, desiredDist: 8.5, kAccel: 5.2,  kDecel: 9.0,  strafeScale: 0.28, maxYawRate: 4.5 },
  ignis:     { maxSpeed: 5.4, p2Speed: 6.8, desiredDist: 5.2, kAccel: 7.5,  kDecel: 10.5, strafeScale: 0.46, maxYawRate: 6.2 },
  aetherion: { maxSpeed: 4.6, p2Speed: 5.4, desiredDist: 8.5, kAccel: 6.2,  kDecel: 9.5,  strafeScale: 0.48, maxYawRate: 5.0 }
};

/* ===== ZERO-ALLOC CRITICALLY-DAMPED HARMONIC SPRING ===== */
const _spOut = { v: 0, d: 0 };
function springStep(val, vel, target, omega, dt, out) {
  const safeDt = clamp(dt, 0, 0.08);
  const f = 1 + 2 * safeDt * omega;
  const oo = omega * omega;
  const hoo = safeDt * oo;
  const hhoo = safeDt * hoo;
  const detInv = 1 / (f + hhoo);
  const nextVal = (f * val + safeDt * vel + hhoo * target) * detInv;
  const nextVel = (vel + hoo * (target - val)) * detInv;
  out.v = Number.isFinite(nextVal) ? nextVal : target;
  out.d = Number.isFinite(nextVel) ? nextVel : 0;
}

function seededRng(seed) {
  let a = seed | 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function sanitizeGeometry(THREE, geo) {
  if (!geo || !geo.attributes || !geo.attributes.position) return geo;
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    let x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
    if (!Number.isFinite(x)) x = 0;
    if (!Number.isFinite(y)) y = 0;
    if (!Number.isFinite(z)) z = 0;
    pos.setXYZ(i, x, y, z);
  }
  pos.needsUpdate = true;

  if (!geo.attributes.normal) geo.computeVertexNormals();
  const nor = geo.attributes.normal;
  if (nor) {
    for (let i = 0; i < nor.count; i++) {
      const nx = nor.getX(i), ny = nor.getY(i), nz = nor.getZ(i);
      const len = Math.hypot(nx, ny, nz);
      if (!Number.isFinite(len) || len < 1e-4) {
        const py = pos.getY(i);
        nor.setXYZ(i, 0, py < 0 ? -1 : 1, 0);
      } else {
        nor.setXYZ(i, nx / len, ny / len, nz / len);
      }
    }
    nor.needsUpdate = true;
  }

  if (!geo.attributes.uv) {
    const uvs = new Float32Array(pos.count * 2);
    for (let i = 0; i < pos.count; i++) {
      uvs[i * 2] = pos.getX(i) * 0.5 + 0.5;
      uvs[i * 2 + 1] = pos.getY(i) * 0.5 + 0.5;
    }
    geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  } else {
    const uv = geo.attributes.uv;
    for (let i = 0; i < uv.count; i++) {
      const u = uv.getX(i), v = uv.getY(i);
      if (!Number.isFinite(u) || !Number.isFinite(v)) {
        uv.setXY(i, Number.isFinite(u) ? u : 0, Number.isFinite(v) ? v : 0);
      }
    }
    uv.needsUpdate = true;
  }

  geo.computeBoundingBox();
  geo.computeBoundingSphere();
  return geo;
}

/* ===== 512x512 PROCEDURAL BOSS TEXTURE SUITE ===== */
function makeCanvas2D(size) {
  if (typeof document !== 'undefined' && document.createElement) {
    const c = document.createElement('canvas');
    c.width = size;
    c.height = size;
    const g = c.getContext && c.getContext('2d');
    if (g) return { canvas: c, g };
  }
  return null;
}

function finalizeTexture(THREE, tex, isColor, repX = 1, repY = 1, maxAniso = 4) {
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repX, repY);
  if (isColor && THREE.SRGBColorSpace) tex.colorSpace = THREE.SRGBColorSpace;
  else if (!isColor && THREE.NoColorSpace) tex.colorSpace = THREE.NoColorSpace;
  if (maxAniso > 1) tex.anisotropy = maxAniso;
  tex.needsUpdate = true;
  return tex;
}

function makeFallbackDataTex(THREE, size, fn, isColor, repX = 1, repY = 1) {
  const data = new Uint8Array(size * size * 4);
  const out = [0, 0, 0, 255];
  for (let y = 0; y < size; y++) {
    const v = y / size;
    for (let x = 0; x < size; x++) {
      const u = x / size;
      fn(u, v, out);
      const k = (y * size + x) * 4;
      data[k] = clamp(out[0] | 0, 0, 255);
      data[k + 1] = clamp(out[1] | 0, 0, 255);
      data[k + 2] = clamp(out[2] | 0, 0, 255);
      data[k + 3] = clamp(out[3] | 0, 0, 255);
    }
  }
  const tex = new THREE.DataTexture(data, size, size, THREE.RGBAFormat);
  return finalizeTexture(THREE, tex, isColor, repX, repY, 1);
}

export function createBossTextures(THREE, maxAniso = 4) {
  const S = 512;
  const aniso = clamp(maxAniso | 0, 1, 8);
  const all = [];
  const reg = (t) => { all.push(t); return t; };

  // 1. Kurogane: Lacquered Crimson-Obsidian Samurai Lamellar Armor (512x512)
  function buildKuroganeSet() {
    const cD = makeCanvas2D(S), cB = makeCanvas2D(S), cC = makeCanvas2D(S);
    if (!cD || !cB || !cC) {
      const map = reg(makeFallbackDataTex(THREE, S, (u, v, o) => {
        const band = Math.floor(v * 10) % 2;
        const lace = Math.abs(((u * 16) % 1) - 0.5) < 0.12;
        o[0] = lace ? 175 : (band ? 34 : 22);
        o[1] = lace ? 22 : (band ? 20 : 16);
        o[2] = lace ? 48 : (band ? 42 : 30);
        o[3] = 255;
      }, true, 2, 2));
      const bump = reg(makeFallbackDataTex(THREE, S, (u, v, o) => {
        const h = ((v * 10) % 1) > 0.12 ? 190 : 50;
        o[0] = o[1] = o[2] = h; o[3] = 255;
      }, false, 2, 2));
      const cloak = reg(makeFallbackDataTex(THREE, S, (u, v, o) => {
        const edge = Math.abs(u - 0.5) > 0.36;
        o[0] = edge ? 195 : 26; o[1] = edge ? 24 : 16; o[2] = edge ? 62 : 42; o[3] = 255;
      }, true, 1, 1));
      return { map, bump, cloak };
    }
    const gD = cD.g, gB = cB.g, gC = cC.g;
    const r = seededRng(1091);

    // Armored lamellar base
    gD.fillStyle = '#161122'; gD.fillRect(0, 0, S, S);
    gB.fillStyle = '#202020'; gB.fillRect(0, 0, S, S);
    const rows = 8, rh = S / rows;
    for (let row = 0; row < rows; row++) {
      const y = row * rh;
      const gr = gD.createLinearGradient(0, y, 0, y + rh);
      gr.addColorStop(0, '#30243d');
      gr.addColorStop(0.28, '#1b1428');
      gr.addColorStop(0.84, '#0f0b18');
      gr.addColorStop(1, '#581228');
      gD.fillStyle = gr;
      gD.fillRect(0, y + 3, S, rh - 5);

      gB.fillStyle = '#c8c8c8'; gB.fillRect(0, y + 4, S, rh - 8);
      gB.fillStyle = '#303030'; gB.fillRect(0, y, S, 4);

      // Vertical kozane scale seams & crimson silk lacing (odoshi)
      const cols = 16, cw = S / cols;
      for (let col = 0; col < cols; col++) {
        const x = col * cw;
        gD.strokeStyle = 'rgba(255,95,130,0.18)';
        gD.lineWidth = 1.5;
        gD.strokeRect(x + 1, y + 4, cw - 2, rh - 7);
        // Crimson braided cord knots
        if (col % 2 === 0) {
          gD.fillStyle = '#b8143c';
          gD.fillRect(x + cw * 0.25, y + rh * 0.3, cw * 0.5, rh * 0.42);
          gD.fillStyle = '#ff4b72';
          gD.fillRect(x + cw * 0.34, y + rh * 0.36, cw * 0.32, 3);
          gB.fillStyle = '#f0f0f0';
          gB.fillRect(x + cw * 0.25, y + rh * 0.3, cw * 0.5, rh * 0.42);
        }
      }
      // Gold lacquer trim stripe every 4 rows
      if (row % 4 === 3) {
        gD.fillStyle = '#d9a441';
        gD.fillRect(0, y + rh - 9, S, 4);
      }
    }
    // Fine battle scratches
    gD.strokeStyle = 'rgba(210,200,235,0.22)';
    gD.lineWidth = 1.2;
    for (let i = 0; i < 45; i++) {
      const x = r() * S, y = r() * S, len = 18 + r() * 44, a = r() * Math.PI;
      gD.beginPath(); gD.moveTo(x, y); gD.lineTo(x + Math.cos(a) * len, y + Math.sin(a) * len); gD.stroke();
    }

    // Spectral tattered cloak texture
    const cg = gC.createLinearGradient(0, 0, 0, S);
    cg.addColorStop(0, '#1e122c');
    cg.addColorStop(0.58, '#2b0f26');
    cg.addColorStop(0.86, '#7a102e');
    cg.addColorStop(1, '#ff2a55');
    gC.fillStyle = cg; gC.fillRect(0, 0, S, S);
    // Ornamental clan diamonds & crimson borders
    gC.fillStyle = '#d8204c';
    gC.fillRect(0, 0, 26, S); gC.fillRect(S - 26, 0, 26, S);
    gC.strokeStyle = '#ffd068'; gC.lineWidth = 5;
    gC.strokeRect(32, 16, S - 64, S - 32);
    for (let i = 0; i < 4; i++) {
      const cy = 90 + i * 105;
      gC.strokeStyle = 'rgba(255,80,120,0.68)'; gC.lineWidth = 4;
      gC.beginPath();
      gC.moveTo(S * 0.5, cy - 34); gC.lineTo(S * 0.5 + 34, cy);
      gC.lineTo(S * 0.5, cy + 34); gC.lineTo(S * 0.5 - 34, cy);
      gC.closePath(); gC.stroke();
    }

    return {
      map: reg(finalizeTexture(THREE, new THREE.CanvasTexture(cD.canvas), true, 2, 2, aniso)),
      bump: reg(finalizeTexture(THREE, new THREE.CanvasTexture(cB.canvas), false, 2, 2, aniso)),
      cloak: reg(finalizeTexture(THREE, new THREE.CanvasTexture(cC.canvas), true, 1, 1, aniso))
    };
  }

  // 2. Leviathan: Iridescent Glacial Sapphire Sea-Dragon Scales (512x512)
  function buildLeviathanSet() {
    const cD = makeCanvas2D(S), cB = makeCanvas2D(S);
    if (!cD || !cB) {
      const map = reg(makeFallbackDataTex(THREE, S, (u, v, o) => {
        const w = Math.sin(u * 24 + v * 18) * 0.5 + 0.5;
        o[0] = 28 + w * 70; o[1] = 148 + w * 88; o[2] = 212 + w * 40; o[3] = 255;
      }, true, 2, 2));
      const bump = reg(makeFallbackDataTex(THREE, S, (u, v, o) => {
        const h = 110 + Math.sin(u * 24) * Math.cos(v * 24) * 90;
        o[0] = o[1] = o[2] = h; o[3] = 255;
      }, false, 2, 2));
      return { map, bump };
    }
    const gD = cD.g, gB = cB.g;
    const r = seededRng(2083);
    gD.fillStyle = '#092d54'; gD.fillRect(0, 0, S, S);
    gB.fillStyle = '#181818'; gB.fillRect(0, 0, S, S);

    const cols = 10, rows = 12, cw = S / cols, ch = S / rows;
    for (let row = -1; row <= rows; row++) {
      for (let col = -1; col <= cols; col++) {
        const cx = (col + (row % 2) * 0.5 + 0.5) * cw;
        const cy = (row + 0.5) * ch;
        const tint = r();
        const trace = (ctx2) => {
          ctx2.beginPath();
          ctx2.moveTo(cx, cy - ch * 0.56);
          ctx2.bezierCurveTo(cx + cw * 0.58, cy - ch * 0.25, cx + cw * 0.52, cy + ch * 0.36, cx, cy + ch * 0.72);
          ctx2.bezierCurveTo(cx - cw * 0.52, cy + ch * 0.36, cx - cw * 0.58, cy - ch * 0.25, cx, cy - ch * 0.56);
          ctx2.closePath();
        };
        gD.save(); trace(gD);
        const gr = gD.createLinearGradient(cx, cy - ch * 0.5, cx, cy + ch * 0.7);
        gr.addColorStop(0, `hsl(${206 + (tint - 0.5) * 14}, 78%, 26%)`);
        gr.addColorStop(0.45, `hsl(${194 + (tint - 0.5) * 14}, 88%, 54%)`);
        gr.addColorStop(0.84, '#92f8ff');
        gr.addColorStop(1, '#ecffff');
        gD.fillStyle = gr; gD.fill();
        gD.strokeStyle = 'rgba(175,252,255,0.58)'; gD.lineWidth = 1.6; gD.stroke();
        gD.restore();

        gB.save(); trace(gB);
        const gb = gB.createLinearGradient(cx, cy - ch * 0.5, cx, cy + ch * 0.7);
        gb.addColorStop(0, '#444444'); gb.addColorStop(0.6, '#d6d6d6'); gb.addColorStop(1, '#ffffff');
        gB.fillStyle = gb; gB.fill(); gB.restore();
      }
    }
    // Bioluminescent ice veins
    gD.strokeStyle = 'rgba(130,248,255,0.45)'; gD.lineWidth = 2.5;
    for (let i = 0; i < 10; i++) {
      gD.beginPath();
      let x = r() * S, y = r() * S;
      gD.moveTo(x, y);
      for (let k = 0; k < 4; k++) { x += (r() - 0.5) * 120; y += (r() - 0.5) * 120; gD.lineTo(x, y); }
      gD.stroke();
    }
    return {
      map: reg(finalizeTexture(THREE, new THREE.CanvasTexture(cD.canvas), true, 2, 2, aniso)),
      bump: reg(finalizeTexture(THREE, new THREE.CanvasTexture(cB.canvas), false, 2, 2, aniso))
    };
  }

  // 3. Solaris Titan: Ancient Ruin Sun-Bronze & Glowing Solar Circuits (512x512)
  function buildTitanSet() {
    const cD = makeCanvas2D(S), cB = makeCanvas2D(S), cE = makeCanvas2D(S);
    if (!cD || !cB || !cE) {
      const map = reg(makeFallbackDataTex(THREE, S, (u, v, o) => {
        const g = (Math.abs(u - 0.5) < 0.04 || Math.abs(v - 0.5) < 0.04);
        o[0] = g ? 255 : 92; o[1] = g ? 210 : 82; o[2] = g ? 80 : 104; o[3] = 255;
      }, true, 2, 2));
      const bump = reg(makeFallbackDataTex(THREE, S, (u, v, o) => {
        o[0] = o[1] = o[2] = 140; o[3] = 255;
      }, false, 2, 2));
      const em = reg(makeFallbackDataTex(THREE, S, (u, v, o) => {
        const g = (Math.abs(u - 0.5) < 0.04 || Math.abs(v - 0.5) < 0.04);
        o[0] = g ? 255 : 0; o[1] = g ? 195 : 0; o[2] = g ? 60 : 0; o[3] = 255;
      }, true, 2, 2));
      return { map, bump, em };
    }
    const gD = cD.g, gB = cB.g, gE = cE.g;
    const r = seededRng(3319);

    gD.fillStyle = '#47435c'; gD.fillRect(0, 0, S, S);
    gB.fillStyle = '#a8a8a8'; gB.fillRect(0, 0, S, S);
    gE.fillStyle = '#000000'; gE.fillRect(0, 0, S, S);

    // Chiseled monolith stone slabs
    for (let i = 0; i < 160; i++) {
      const x = r() * S, y = r() * S, w = 24 + r() * 72, h = 18 + r() * 58;
      const v = Math.round(58 + r() * 44);
      gD.fillStyle = `rgb(${v + 12},${v + 6},${v + 24})`;
      gD.fillRect(x - w * 0.5, y - h * 0.5, w, h);
      const b = Math.round(118 + r() * 88);
      gB.fillStyle = `rgb(${b},${b},${b})`;
      gB.fillRect(x - w * 0.5, y - h * 0.5, w, h);
    }

    // Engraved bronze-gold architectural frames & solar rings
    const drawGlyph = (ctx2, col, lw) => {
      ctx2.strokeStyle = col; ctx2.lineWidth = lw;
      ctx2.strokeRect(18, 18, S - 36, S - 36);
      ctx2.strokeRect(42, 42, S - 84, S - 84);
      ctx2.beginPath(); ctx2.arc(S * 0.5, S * 0.5, 138, 0, Math.PI * 2); ctx2.stroke();
      ctx2.beginPath(); ctx2.arc(S * 0.5, S * 0.5, 86, 0, Math.PI * 2); ctx2.stroke();
      for (let k = 0; k < 8; k++) {
        const a = (k / 8) * Math.PI * 2;
        ctx2.beginPath();
        ctx2.moveTo(S * 0.5 + Math.cos(a) * 86, S * 0.5 + Math.sin(a) * 86);
        ctx2.lineTo(S * 0.5 + Math.cos(a) * 214, S * 0.5 + Math.sin(a) * 214);
        ctx2.stroke();
      }
    };
    drawGlyph(gB, '#181818', 11);
    drawGlyph(gD, '#241e32', 11);
    drawGlyph(gD, '#f2b838', 5);
    drawGlyph(gD, '#fff4b8', 2);
    drawGlyph(gE, '#ff9c18', 8);
    drawGlyph(gE, '#fff09a', 3);

    return {
      map: reg(finalizeTexture(THREE, new THREE.CanvasTexture(cD.canvas), true, 1, 1, aniso)),
      bump: reg(finalizeTexture(THREE, new THREE.CanvasTexture(cB.canvas), false, 1, 1, aniso)),
      em: reg(finalizeTexture(THREE, new THREE.CanvasTexture(cE.canvas), true, 1, 1, aniso))
    };
  }

  // 4. Fallback volcanic armor + incandescent magma veins (512x512)
  function buildIgnisSet() {
    const cD = makeCanvas2D(S), cB = makeCanvas2D(S), cE = makeCanvas2D(S);
    if (!cD || !cB || !cE) {
      const map = reg(makeFallbackDataTex(THREE, S, (u, v, o) => {
        const c = Math.abs(Math.sin(u * 14 + Math.cos(v * 12) * 2)) < 0.08;
        o[0] = c ? 255 : 32; o[1] = c ? 110 : 22; o[2] = c ? 22 : 28; o[3] = 255;
      }, true, 2, 2));
      const bump = reg(makeFallbackDataTex(THREE, S, (u, v, o) => {
        o[0] = o[1] = o[2] = 128; o[3] = 255;
      }, false, 2, 2));
      const em = reg(makeFallbackDataTex(THREE, S, (u, v, o) => {
        const c = Math.abs(Math.sin(u * 14 + Math.cos(v * 12) * 2)) < 0.08;
        o[0] = c ? 255 : 0; o[1] = c ? 96 : 0; o[2] = c ? 16 : 0; o[3] = 255;
      }, true, 2, 2));
      return { map, bump, em };
    }
    const gD = cD.g, gB = cB.g, gE = cE.g;
    const r = seededRng(4703);

    gD.fillStyle = '#1a1219'; gD.fillRect(0, 0, S, S);
    gB.fillStyle = '#9c9c9c'; gB.fillRect(0, 0, S, S);
    gE.fillStyle = '#000000'; gE.fillRect(0, 0, S, S);

    // Jagged charred basalt plates
    for (let i = 0; i < 200; i++) {
      const x = r() * S, y = r() * S, w = 18 + r() * 54, h = 14 + r() * 44;
      const v = Math.round(22 + r() * 28);
      gD.fillStyle = `rgb(${v + 8},${v},${v + 4})`;
      gD.fillRect(x - w * 0.5, y - h * 0.5, w, h);
      const b = Math.round(120 + r() * 105);
      gB.fillStyle = `rgb(${b},${b},${b})`;
      gB.fillRect(x - w * 0.5, y - h * 0.5, w, h);
    }

    // Incandescent branching magma fissures
    for (let i = 0; i < 22; i++) {
      let x = r() * S, y = r() * S, a = r() * Math.PI * 2;
      const pts = [[x, y]];
      for (let k = 0; k < 7; k++) {
        a += (r() - 0.5) * 1.1;
        x += Math.cos(a) * (24 + r() * 36);
        y += Math.sin(a) * (24 + r() * 36);
        pts.push([x, y]);
      }
      const strokePath = (ctx2, col, lw) => {
        ctx2.strokeStyle = col; ctx2.lineWidth = lw; ctx2.lineJoin = 'bevel';
        ctx2.beginPath(); ctx2.moveTo(pts[0][0], pts[0][1]);
        for (let k = 1; k < pts.length; k++) ctx2.lineTo(pts[k][0], pts[k][1]);
        ctx2.stroke();
      };
      strokePath(gB, '#101010', 10);
      strokePath(gD, '#a81c04', 9);
      strokePath(gD, '#ff6812', 5);
      strokePath(gD, '#fff29c', 2);
      strokePath(gE, '#d82204', 10);
      strokePath(gE, '#ff8018', 5);
      strokePath(gE, '#fff6b0', 2);
    }

    return {
      map: reg(finalizeTexture(THREE, new THREE.CanvasTexture(cD.canvas), true, 2, 2, aniso)),
      bump: reg(finalizeTexture(THREE, new THREE.CanvasTexture(cB.canvas), false, 2, 2, aniso)),
      em: reg(finalizeTexture(THREE, new THREE.CanvasTexture(cE.canvas), true, 2, 2, aniso))
    };
  }

  // 5. Aetherion: Abyssal Void Dragon Scales + Galaxy-Veined Wing Membrane (512x512)
  function buildAetherionSet() {
    const cD = makeCanvas2D(S), cB = makeCanvas2D(S), cW = makeCanvas2D(S);
    if (!cD || !cB || !cW) {
      const map = reg(makeFallbackDataTex(THREE, S, (u, v, o) => {
        const s = Math.sin(u * 26 + v * 20) * 0.5 + 0.5;
        o[0] = 36 + s * 86; o[1] = 16 + s * 42; o[2] = 74 + s * 138; o[3] = 255;
      }, true, 2, 2));
      const bump = reg(makeFallbackDataTex(THREE, S, (u, v, o) => {
        o[0] = o[1] = o[2] = 140; o[3] = 255;
      }, false, 2, 2));
      const wing = reg(makeFallbackDataTex(THREE, S, (u, v, o) => {
        const star = ((Math.floor(u * 32) * 37 + Math.floor(v * 32) * 17) % 29) === 0;
        o[0] = star ? 255 : 78 + v * 120;
        o[1] = star ? 225 : 22 + u * 64;
        o[2] = star ? 150 : 148 + (1 - v) * 95;
        o[3] = 235;
      }, true, 1, 1));
      return { map, bump, wing };
    }
    const gD = cD.g, gB = cB.g, gW = cW.g;
    const r = seededRng(5927);

    // Obsidian-Amethyst imperial dragon scales with golden stardust edges
    gD.fillStyle = '#120824'; gD.fillRect(0, 0, S, S);
    gB.fillStyle = '#141414'; gB.fillRect(0, 0, S, S);
    const cols = 10, rows = 12, cw = S / cols, ch = S / rows;
    for (let row = -1; row <= rows; row++) {
      for (let col = -1; col <= cols; col++) {
        const cx = (col + (row % 2) * 0.5 + 0.5) * cw;
        const cy = (row + 0.5) * ch;
        const trace = (ctx2) => {
          ctx2.beginPath();
          ctx2.moveTo(cx, cy - ch * 0.58);
          ctx2.lineTo(cx + cw * 0.52, cy);
          ctx2.lineTo(cx, cy + ch * 0.72);
          ctx2.lineTo(cx - cw * 0.52, cy);
          ctx2.closePath();
        };
        gD.save(); trace(gD);
        const gr = gD.createLinearGradient(cx, cy - ch * 0.5, cx, cy + ch * 0.7);
        gr.addColorStop(0, '#140826');
        gr.addColorStop(0.45, '#3b1566');
        gr.addColorStop(0.84, '#7e2bc4');
        gr.addColorStop(1, '#ffd468');
        gD.fillStyle = gr; gD.fill();
        gD.strokeStyle = 'rgba(255,212,110,0.45)'; gD.lineWidth = 1.4; gD.stroke();
        gD.restore();

        gB.save(); trace(gB);
        gB.fillStyle = '#d2d2d2'; gB.fill(); gB.restore();
      }
    }

    // Galaxy-veined radiant wing membrane (DoubleSide!)
    const wg = gW.createLinearGradient(0, 0, S, S);
    wg.addColorStop(0, '#12052b');
    wg.addColorStop(0.38, '#4a1288');
    wg.addColorStop(0.74, '#a622a8');
    wg.addColorStop(1, '#ff5c7a');
    gW.fillStyle = wg; gW.fillRect(0, 0, S, S);

    // Nebula clouds
    for (let i = 0; i < 16; i++) {
      const x = r() * S, y = r() * S, rad = 48 + r() * 110;
      const rg = gW.createRadialGradient(x, y, 4, x, y, rad);
      rg.addColorStop(0, i % 2 ? 'rgba(255,208,96,0.42)' : 'rgba(190,104,255,0.48)');
      rg.addColorStop(1, 'rgba(60,12,110,0)');
      gW.fillStyle = rg; gW.beginPath(); gW.arc(x, y, rad, 0, Math.PI * 2); gW.fill();
    }
    // Golden celestial wing veins radiating from shoulder origin (0, 0)
    for (let i = 0; i < 9; i++) {
      const a = (i / 8) * Math.PI * 0.48 + 0.04;
      gW.strokeStyle = i % 2 === 0 ? 'rgba(255,214,104,0.88)' : 'rgba(218,140,255,0.72)';
      gW.lineWidth = i % 2 === 0 ? 5 : 2.8;
      gW.beginPath();
      gW.moveTo(0, 0);
      gW.quadraticCurveTo(Math.cos(a) * 280, Math.sin(a) * 220, Math.cos(a) * 720, Math.sin(a) * 720);
      gW.stroke();
    }
    // Starfield sparkles
    for (let i = 0; i < 140; i++) {
      const x = r() * S, y = r() * S, sz = 1.2 + r() * 3.5;
      gW.fillStyle = r() < 0.35 ? '#ffe896' : '#f4e4ff';
      gW.beginPath(); gW.arc(x, y, sz, 0, Math.PI * 2); gW.fill();
    }

    return {
      map: reg(finalizeTexture(THREE, new THREE.CanvasTexture(cD.canvas), true, 2, 2, aniso)),
      bump: reg(finalizeTexture(THREE, new THREE.CanvasTexture(cB.canvas), false, 2, 2, aniso)),
      wing: reg(finalizeTexture(THREE, new THREE.CanvasTexture(cW.canvas), true, 1, 1, aniso))
    };
  }

  const kurogane = buildKuroganeSet();
  const leviathan = buildLeviathanSet();
  const titan = buildTitanSet();
  const ignis = buildIgnisSet();
  const aetherion = buildAetherionSet();

  return {
    kuroganeArmorMap: kurogane.map,
    kuroganeArmorBump: kurogane.bump,
    kuroganeCloakMap: kurogane.cloak,
    leviathanScaleMap: leviathan.map,
    leviathanScaleBump: leviathan.bump,
    titanRuneMap: titan.map,
    titanRuneBump: titan.bump,
    titanEmissiveMap: titan.em,
    ignisMagmaMap: ignis.map,
    ignisMagmaBump: ignis.bump,
    ignisEmissiveMap: ignis.em,
    aetherionScaleMap: aetherion.map,
    aetherionScaleBump: aetherion.bump,
    aetherionWingMap: aetherion.wing,
    dispose() {
      for (const t of all) if (t && t.dispose) t.dispose();
    }
  };
}

/* ===== MAIN RAID BOSS SYSTEM FACTORY ===== */
export function createBossSystem(ctx = {}) {
  const THREE = ctx.THREE || globalThis.THREE;
  if (!THREE) throw new Error('createBossSystem requires ctx.THREE');

  const scene = ctx.scene;
  const P = ctx.P || { pos: new THREE.Vector3(), vel: new THREE.Vector3(), vy: 0, face: 0, dead: false, inv: 0, hp: 120, maxHp: 120, atkBonus: 0, lvl: 1, combo: 0 };
  const G = ctx.G || { run: true, score: 0, kills: 0, crystals: 0, bossKills: 0 };
  const bossPortals = ctx.bossPortals || null;
  const heightAt = ctx.heightAt || (() => 0);
  const rawGroundY = typeof ctx.groundY === 'function'
    ? ctx.groundY
    : ((x, z) => Math.max(heightAt(x, z), (ctx.WATER_Y ?? -1.2) - 0.4));
  const groundY = (x, z) => {
    const pf = bossPortals?.floorAt?.(x, z);
    return pf != null ? pf : rawGroundY(x, z);
  };
  const WATER_Y = ctx.WATER_Y ?? -1.2;

  const hurtPlayer = ctx.hurtPlayer || (() => {});
  const burst = ctx.burst || (() => {});
  const spawnDmg = ctx.spawnDmg || (() => {});
  const addShake = ctx.addShake || (() => {});
  const addHitStop = ctx.addHitStop || (() => {});
  const addXp = ctx.addXp || (() => {});
  const spawnDrop = ctx.spawnDrop || (() => {});
  const logMsg = ctx.logMsg || (() => {});
  const toast = ctx.toast || (() => {});
  const onBossKill = ctx.onBossKill || (() => {});
  const updateTerrain = ctx.updateTerrain || null;
  const isStoryBusy = ctx.isStoryBusy || (() => false);

  const maxAniso = ctx.renderer && ctx.renderer.capabilities && ctx.renderer.capabilities.getMaxAnisotropy
    ? Math.min(8, ctx.renderer.capabilities.getMaxAnisotropy())
    : 4;

  // Fallback toon gradient & material helper
  const ownDisposables = [];
  const trackGeo = (g) => { sanitizeGeometry(THREE, g); ownDisposables.push(g); return g; };
  const trackMat = (m) => { ownDisposables.push(m); return m; };

  let fallbackGrad = null;
  if (!ctx.toonGrad) {
    const gData = new Uint8Array([92, 96, 138, 255, 156, 162, 206, 255, 224, 228, 255, 255, 255, 255, 255, 255]);
    fallbackGrad = new THREE.DataTexture(gData, 4, 1, THREE.RGBAFormat);
    fallbackGrad.minFilter = THREE.NearestFilter;
    fallbackGrad.magFilter = THREE.NearestFilter;
    fallbackGrad.needsUpdate = true;
    ownDisposables.push(fallbackGrad);
  }
  const toonGrad = ctx.toonGrad || fallbackGrad;
  const toon = ctx.toon
    ? (color, extra) => trackMat(ctx.toon(color, extra))
    : (color, extra) => trackMat(new THREE.MeshToonMaterial(Object.assign({ color, gradientMap: toonGrad }, extra || {})));

  const OUT_FINE = ctx.OUT_FINE || trackMat(new THREE.MeshBasicMaterial({ color: 0x1a1228, side: THREE.BackSide }));
  const OUT_THIN = ctx.OUT_THIN || OUT_FINE;
  const OUT_MID = ctx.OUT_MID || OUT_THIN;
  const OUT_THICK = ctx.OUT_THICK || OUT_MID;

  function makeMesh(geo, mat, x, y, z, parent, outline, castShadow = true) {
    sanitizeGeometry(THREE, geo);
    const m = new THREE.Mesh(geo, mat);
    m.position.set(x, y, z);
    m.castShadow = castShadow;
    m.receiveShadow = true;
    if (outline) {
      const o = new THREE.Mesh(geo, outline);
      o.castShadow = false;
      o.receiveShadow = false;
      m.add(o);
    }
    if (parent) parent.add(m);
    return m;
  }

  function makeJoint(parent, x, y, z) {
    const g = new THREE.Group();
    g.position.set(x, y, z);
    if (parent) parent.add(g);
    return g;
  }

  // Sculpted DoubleSide wing membrane geometry (guaranteed finite vertices, UVs, and unit normals)
  function makeWingMembraneGeo(pts, rows, cols) {
    const positions = [];
    const uvs = [];
    const indices = [];
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const p = pts[r * cols + c];
        positions.push(p[0], p[1], p[2]);
        uvs.push(c / Math.max(1, cols - 1), r / Math.max(1, rows - 1));
      }
    }
    for (let r = 0; r < rows - 1; r++) {
      for (let c = 0; c < cols - 1; c++) {
        const a = r * cols + c;
        const b = a + 1;
        const d = (r + 1) * cols + c;
        const e = d + 1;
        indices.push(a, b, e, a, e, d);
      }
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    geo.setIndex(indices);
    geo.computeVertexNormals();
    return trackGeo(geo);
  }

  // Resolve arena coordinates from ctx.BOSS_ARENAS (supports array OR keyed object) + safe fallback
  // When ctx.bossPortals is active, resolve combat arena from bossPortals while keeping overworld portal coords.
  function resolveArena(def) {
    const fallback = DEFAULT_BOSS_ARENAS[def.id] || { x: def.defaultPos.x, z: def.defaultPos.z, radius: def.arenaRadius };
    const src = ctx.BOSS_ARENAS;
    let found = null;
    if (Array.isArray(src)) {
      found = src.find((a) => a && (a.bossId === def.id || a.id === def.id));
    } else if (src && typeof src === 'object') {
      found = src[def.id] || Object.values(src).find((a) => a && (a.bossId === def.id || a.id === def.id));
    }
    const portalX = found && Number.isFinite(found.x) ? found.x : fallback.x;
    const portalZ = found && Number.isFinite(found.z) ? found.z : fallback.z;
    const owRadius = found && Number.isFinite(found.radius) ? found.radius : (fallback.radius || def.arenaRadius || 22);
    const owFloorY = found && Number.isFinite(found.floorY) ? found.floorY : null;
    const owBiome = found && Number.isFinite(found.biome) ? found.biome : def.biome;

    if (bossPortals && typeof bossPortals.getArenaDef === 'function') {
      const pa = bossPortals.getArenaDef(def.id);
      if (pa) {
        return {
          x: Number.isFinite(pa.x) ? pa.x : portalX,
          z: Number.isFinite(pa.z) ? pa.z : portalZ,
          radius: Number.isFinite(pa.radius) ? pa.radius : owRadius,
          floorY: Number.isFinite(pa.floorY) ? pa.floorY : owFloorY,
          biome: Number.isFinite(pa.biome) ? pa.biome : owBiome,
          portalX,
          portalZ,
          inPrivateArena: true,
          privateFloorY: Number.isFinite(pa.floorY) ? pa.floorY : null
        };
      }
    }
    return {
      x: portalX,
      z: portalZ,
      radius: owRadius,
      floorY: owFloorY,
      biome: owBiome,
      portalX,
      portalZ,
      inPrivateArena: false,
      privateFloorY: null
    };
  }

  function bossFloorY(b, x, z) {
    if (bossPortals && b && b.inPrivateArena) {
      const pf = bossPortals.floorAt?.(x, z);
      if (pf != null) return pf;
      if (Number.isFinite(b.privateFloorY)) return b.privateFloorY;
      return groundY(x, z);
    }
    const gy = groundY(x, z);
    if (b.id === 'leviathan') return Math.max(gy, WATER_Y + 0.05);
    return Math.max(gy, WATER_Y);
  }

  /* ===== SCRATCH VECTORS (ZERO PER-FRAME ALLOCATIONS!) ===== */
  const _vA = new THREE.Vector3();
  const _vB = new THREE.Vector3();
  const _vC = new THREE.Vector3();
  const _vTip = new THREE.Vector3();
  const _vBase = new THREE.Vector3();
  const _vStrike = new THREE.Vector3();
  const _upAxis = new THREE.Vector3(0, 1, 0);
  const _qTmp = new THREE.Quaternion();
  const _colA = new THREE.Color();
  const _steerOut = { vx: 0, vz: 0 };

  const textures = createBossTextures(THREE, maxAniso);
  let bossSkillVFX = null;
  let projSpawnCounter = 0;

  /* ===== POOLED 3D TELEGRAPHS, PROJECTILES & HAZARDS (ZERO PER-FRAME GC!) ===== */
  const fxRoot = new THREE.Group();
  fxRoot.name = 'RaidBossFXPool';
  let fxAdded = false;

  const sharedGeos = {
    ringOuter: trackGeo(new THREE.RingGeometry(0.90, 1.0, 32)),
    ringFill: trackGeo(new THREE.CircleGeometry(1.0, 32)),
    ringRune: trackGeo(new THREE.PlaneGeometry(2.08, 2.08)),
    ringWall: trackGeo(new THREE.CylinderGeometry(1.0, 1.0, 1.4, 28, 1, true)),
    shockTorus: trackGeo(new THREE.TorusGeometry(1.0, 0.22, 8, 36)),
    shockCurtain: trackGeo(new THREE.CylinderGeometry(1.0, 1.04, 0.88, 36, 1, true)),
    shockRim: trackGeo(new THREE.RingGeometry(0.84, 1.06, 36)),
    beamOuter: trackGeo(new THREE.CylinderGeometry(1.0, 0.72, 1.0, 12, 1, true)),
    beamHelix: trackGeo(new THREE.CylinderGeometry(1.26, 0.92, 1.0, 12, 1, true)),
    beamCore: trackGeo(new THREE.CylinderGeometry(0.42, 0.30, 1.0, 10, 1, true)),
    beamGuide: trackGeo(new THREE.PlaneGeometry(0.75, 1.0)),
    flarePlane: trackGeo(new THREE.PlaneGeometry(1.0, 1.0)),
    crescent: trackGeo(new THREE.RingGeometry(0.68, 1.48, 16, 1, -Math.PI * 0.44, Math.PI * 0.88)),
    projArc: trackGeo(new THREE.PlaneGeometry(3.15, 2.25)),
    projWake: trackGeo(new THREE.PlaneGeometry(2.35, 3.2)),
    meteorRock: trackGeo(new THREE.DodecahedronGeometry(1.0, 0)),
    meteorHalo: trackGeo(new THREE.SphereGeometry(1.28, 10, 8)),
    meteorTail: trackGeo(new THREE.ConeGeometry(1.08, 5.4, 10, 1, true)),
    domeShell: trackGeo(new THREE.IcosahedronGeometry(1.0, 1)),
    domeRing: trackGeo(new THREE.TorusGeometry(1.0, 0.05, 6, 24)),
    domeSlash: trackGeo(new THREE.PlaneGeometry(2.05, 0.38)),
    fissurePlane: trackGeo(new THREE.PlaneGeometry(1.0, 1.0)),
    fissureCrest: trackGeo(new THREE.PlaneGeometry(1.0, 1.15)),
    fissureSpike: trackGeo(new THREE.ConeGeometry(0.55, 2.8, 6)),
    hazardDisc: trackGeo(new THREE.PlaneGeometry(2.04, 2.04)),
    geyserCol: trackGeo(new THREE.CylinderGeometry(0.78, 1.15, 7.5, 12, 1, true)),
    geyserCore: trackGeo(new THREE.CylinderGeometry(0.35, 0.62, 8.2, 10, 1, true)),
    geyserCrown: trackGeo(new THREE.TorusGeometry(1.0, 0.14, 6, 24))
  };
  // Orient horizontal rings & beams cleanly around origin
  sharedGeos.ringOuter.rotateX(-Math.PI / 2);
  sharedGeos.ringFill.rotateX(-Math.PI / 2);
  sharedGeos.ringRune.rotateX(-Math.PI / 2);
  sharedGeos.shockTorus.rotateX(Math.PI / 2);
  sharedGeos.shockRim.rotateX(-Math.PI / 2);
  sharedGeos.beamOuter.rotateX(Math.PI / 2);
  sharedGeos.beamOuter.translate(0, 0, 0.5);
  sharedGeos.beamHelix.rotateX(Math.PI / 2);
  sharedGeos.beamHelix.translate(0, 0, 0.5);
  sharedGeos.beamCore.rotateX(Math.PI / 2);
  sharedGeos.beamCore.translate(0, 0, 0.5);
  sharedGeos.beamGuide.rotateX(-Math.PI / 2);
  sharedGeos.beamGuide.translate(0, 0, 0.5);
  sharedGeos.crescent.rotateX(-Math.PI / 2);
  sharedGeos.projArc.rotateX(-Math.PI / 2);
  sharedGeos.projWake.rotateX(-Math.PI / 2);
  sharedGeos.projWake.translate(0, 0, -1.25);
  sharedGeos.meteorTail.translate(0, 2.7, 0);
  sharedGeos.fissurePlane.rotateX(-Math.PI / 2);
  sharedGeos.fissurePlane.translate(0, 0, 0.5);
  sharedGeos.fissureCrest.rotateY(Math.PI / 2);
  sharedGeos.fissureCrest.translate(0, 0.55, 0.5);
  sharedGeos.hazardDisc.rotateX(-Math.PI / 2);
  sharedGeos.geyserCol.translate(0, 3.75, 0);
  sharedGeos.geyserCore.translate(0, 4.1, 0);
  sharedGeos.geyserCrown.rotateX(Math.PI / 2);

  // Re-sanitize after transforms
  for (const k in sharedGeos) sanitizeGeometry(THREE, sharedGeos[k]);

  const ringPool = [];
  const wavePool = [];
  const beamPool = [];
  const projPool = [];
  const meteorPool = [];
  const domePool = [];
  const fissurePool = [];
  const hazardPool = [];
  const geyserPool = [];
  const swordWavePool = [];

  function initPools() {
    if (ringPool.length > 0) return;
    const vfxTex = (bossSkillVFX && bossSkillVFX.textures) ? bossSkillVFX.textures : {};

    // 1. Ground Warning Rings (16) — Rotating arcane rune circle + progress fill + perimeter wall
    for (let i = 0; i < 16; i++) {
      const g = new THREE.Group(); g.visible = false;
      const outerMat = trackMat(new THREE.MeshBasicMaterial({ color: 0xff3b5c, transparent: true, opacity: 0.9, side: THREE.DoubleSide, depthWrite: false, blending: THREE.AdditiveBlending }));
      const runeMat = trackMat(new THREE.MeshBasicMaterial({ color: 0xff8096, map: vfxTex.magicCircleTex || null, transparent: true, opacity: 0.72, side: THREE.DoubleSide, depthWrite: false, blending: THREE.AdditiveBlending }));
      const fillMat = trackMat(new THREE.MeshBasicMaterial({ color: 0xff3b5c, transparent: true, opacity: 0.24, side: THREE.DoubleSide, depthWrite: false, blending: THREE.AdditiveBlending }));
      const wallMat = trackMat(new THREE.MeshBasicMaterial({ color: 0xff8096, map: vfxTex.beamScrollTex || null, transparent: true, opacity: 0.28, side: THREE.DoubleSide, depthWrite: false, blending: THREE.AdditiveBlending }));
      const outer = new THREE.Mesh(sharedGeos.ringOuter, outerMat);
      const rune = new THREE.Mesh(sharedGeos.ringRune, runeMat); rune.position.y = 0.03;
      const fill = new THREE.Mesh(sharedGeos.ringFill, fillMat); fill.position.y = 0.015;
      const wall = new THREE.Mesh(sharedGeos.ringWall, wallMat); wall.position.y = 0.7;
      g.add(outer, rune, fill, wall);
      fxRoot.add(g);
      ringPool.push({
        active: false, g, outer, rune, fill, wall, outerMat, runeMat, fillMat, wallMat,
        x: 0, y: 0, z: 0, r: 4, t: 0, dur: 1, dmg: 20, color: 0xff3b5c,
        dodged: false, onDetonate: null, burstT: 0, ownerId: ''
      });
    }

    // 2. Jumpable Expanding Shockwave Toruses (8) — Dual-curtain plasma shockwave (hAbove < 1.12m jumpable!)
    for (let i = 0; i < 8; i++) {
      const g = new THREE.Group(); g.visible = false;
      const mat = trackMat(new THREE.MeshBasicMaterial({ color: 0xffc842, transparent: true, opacity: 0.9, depthWrite: false, blending: THREE.AdditiveBlending }));
      const curtainMat = trackMat(new THREE.MeshBasicMaterial({ color: 0xffe488, map: vfxTex.beamScrollTex || null, transparent: true, opacity: 0.58, side: THREE.DoubleSide, depthWrite: false, blending: THREE.AdditiveBlending }));
      const rimMat = trackMat(new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.72, side: THREE.DoubleSide, depthWrite: false, blending: THREE.AdditiveBlending }));
      const torus = new THREE.Mesh(sharedGeos.shockTorus, mat);
      const curtain = new THREE.Mesh(sharedGeos.shockCurtain, curtainMat); curtain.position.y = 0.12;
      const rim = new THREE.Mesh(sharedGeos.shockRim, rimMat); rim.position.y = -0.34;
      g.add(torus, curtain, rim);
      fxRoot.add(g);
      wavePool.push({
        active: false, g, torus, curtain, rim, mat, curtainMat, rimMat,
        x: 0, y: 0, z: 0, r: 1, rMax: 21, speed: 14, dmg: 24, color: 0xffc842,
        hitPlayer: false, dodged: false, ownerId: ''
      });
    }

    // 3. Directional Sweeping Beams / Cross Lasers (6) — Dual-core + UV-scrolling helix + muzzle & end flares
    for (let i = 0; i < 6; i++) {
      const g = new THREE.Group(); g.visible = false;
      const guideMat = trackMat(new THREE.MeshBasicMaterial({ color: 0xff3b5c, map: vfxTex.beamScrollTex || null, transparent: true, opacity: 0.45, side: THREE.DoubleSide, depthWrite: false, blending: THREE.AdditiveBlending }));
      const outerMat = trackMat(new THREE.MeshBasicMaterial({ color: 0x4ae8ff, transparent: true, opacity: 0.72, side: THREE.DoubleSide, depthWrite: false, blending: THREE.AdditiveBlending }));
      const helixMat = trackMat(new THREE.MeshBasicMaterial({ color: 0xb8f6ff, map: vfxTex.beamScrollTex || null, transparent: true, opacity: 0.78, side: THREE.DoubleSide, depthWrite: false, blending: THREE.AdditiveBlending }));
      const coreMat = trackMat(new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.94, side: THREE.DoubleSide, depthWrite: false, blending: THREE.AdditiveBlending }));
      const flareMat = trackMat(new THREE.MeshBasicMaterial({ color: 0xffffff, map: vfxTex.flareTex || null, transparent: true, opacity: 0.92, side: THREE.DoubleSide, depthWrite: false, blending: THREE.AdditiveBlending }));
      const guide = new THREE.Mesh(sharedGeos.beamGuide, guideMat);
      const outer = new THREE.Mesh(sharedGeos.beamOuter, outerMat);
      const helix = new THREE.Mesh(sharedGeos.beamHelix, helixMat);
      const core = new THREE.Mesh(sharedGeos.beamCore, coreMat);
      const muzzleFlare = new THREE.Group();
      const mfA = new THREE.Mesh(sharedGeos.flarePlane, flareMat);
      const mfB = new THREE.Mesh(sharedGeos.flarePlane, flareMat); mfB.rotation.y = Math.PI * 0.5;
      const mfC = new THREE.Mesh(sharedGeos.flarePlane, flareMat); mfC.rotation.x = Math.PI * 0.5;
      muzzleFlare.add(mfA, mfB, mfC);
      muzzleFlare.position.set(0, 0, 0.35);
      const endFlare = new THREE.Group();
      const efA = new THREE.Mesh(sharedGeos.flarePlane, flareMat);
      const efB = new THREE.Mesh(sharedGeos.flarePlane, flareMat); efB.rotation.y = Math.PI * 0.5;
      const efC = new THREE.Mesh(sharedGeos.flarePlane, flareMat); efC.rotation.x = Math.PI * 0.5;
      endFlare.add(efA, efB, efC);
      g.add(guide, outer, helix, core, muzzleFlare, endFlare);
      fxRoot.add(g);
      beamPool.push({
        active: false, g, guide, outer, helix, core, muzzleFlare, endFlare,
        guideMat, outerMat, helixMat, coreMat, flareMat,
        x: 0, y: 0, z: 0, yaw: 0, pitch: 0, rotSpeed: 0, len: 24, width: 1.35,
        t: 0, chargeDur: 0.9, activeDur: 2.2, dmg: 26, tickT: 0, color: 0x4ae8ff,
        dodged: false, dodgeImmT: 0, ownerId: '', followBoss: null, followSwordTip: false, yawOffset: 0, yOff: 2.4
      });
    }

    // 4. Crescent Slash Waves / Projectiles (20) — Layered slashArcTex anime blade + white core + wake + dynamic roll tilt
    for (let i = 0; i < 20; i++) {
      const g = new THREE.Group(); g.visible = false;
      const bladeGroup = new THREE.Group();
      const mat = trackMat(new THREE.MeshBasicMaterial({ color: 0xff3264, map: vfxTex.slashArcTex || null, transparent: true, opacity: 0.92, side: THREE.DoubleSide, depthWrite: false, blending: THREE.AdditiveBlending }));
      const coreMat = trackMat(new THREE.MeshBasicMaterial({ color: 0xfff4fa, map: vfxTex.slashArcTex || null, transparent: true, opacity: 0.94, side: THREE.DoubleSide, depthWrite: false, blending: THREE.AdditiveBlending }));
      const wakeMat = trackMat(new THREE.MeshBasicMaterial({ color: 0xff3264, map: vfxTex.slashArcTex || null, transparent: true, opacity: 0.44, side: THREE.DoubleSide, depthWrite: false, blending: THREE.AdditiveBlending }));
      const m1 = new THREE.Mesh(sharedGeos.projArc, mat);
      const m2 = new THREE.Mesh(sharedGeos.projArc, coreMat); m2.scale.set(0.76, 1, 0.72); m2.position.set(0, 0.05, 0.14);
      const wake = new THREE.Mesh(sharedGeos.projWake, wakeMat); wake.position.y = -0.03;
      bladeGroup.add(m1, m2, wake);
      g.add(bladeGroup);
      fxRoot.add(g);
      projPool.push({
        active: false, g, bladeGroup, mat, coreMat, wakeMat, rollTilt: 0,
        x: 0, y: 0, z: 0, vx: 0, vz: 0, yaw: 0, scale: 1.6, hitR: 2.2,
        life: 0, maxLife: 2.2, dmg: 22, color: 0xff3264, hitDone: false, dodged: false, ownerId: ''
      });
    }

    // 5. Meteors / Boulders / Void Stars (14) — Faceted meteor + halo + velocity-aligned blazing comet-tail cone
    for (let i = 0; i < 14; i++) {
      const g = new THREE.Group(); g.visible = false;
      const rockMat = toon(0xff7838, { emissive: 0xff4210, emissiveIntensity: 1.3 });
      const haloMat = trackMat(new THREE.MeshBasicMaterial({ color: 0xffa838, transparent: true, opacity: 0.52, depthWrite: false, blending: THREE.AdditiveBlending }));
      const tailMat = trackMat(new THREE.MeshBasicMaterial({ color: 0xff7a28, map: vfxTex.beamScrollTex || null, transparent: true, opacity: 0.68, side: THREE.DoubleSide, depthWrite: false, blending: THREE.AdditiveBlending }));
      const rock = new THREE.Mesh(sharedGeos.meteorRock, rockMat);
      const halo = new THREE.Mesh(sharedGeos.meteorHalo, haloMat);
      const tail = new THREE.Mesh(sharedGeos.meteorTail, tailMat);
      g.add(rock, halo, tail);
      fxRoot.add(g);
      meteorPool.push({
        active: false, g, rock, halo, tail, rockMat, haloMat, tailMat,
        sx: 0, sy: 26, sz: 0, tx: 0, ty: 0, tz: 0,
        t: 0, dur: 1.0, r: 3.4, dmg: 30, color: 0xff6220, ring: null,
        dodged: false, leaveHazard: false, ownerId: ''
      });
    }

    // 6. Kurogane Judgment Cut Dimension Slash Domes (8) — Sphere + 3 orbit rings + 6 strobing slashArcTex katana planes
    const slashAngles = [
      [0.35, 0.25, 0.42], [-0.45, 1.05, -0.58], [0.82, -0.62, 0.22],
      [-0.72, -1.25, 0.95], [0.18, 1.85, -0.35], [-0.28, 0.68, 1.18]
    ];
    for (let i = 0; i < 8; i++) {
      const g = new THREE.Group(); g.visible = false;
      const shellMat = trackMat(new THREE.MeshBasicMaterial({ color: 0x9b2cff, transparent: true, opacity: 0.24, wireframe: true, depthWrite: false, blending: THREE.AdditiveBlending }));
      const r1Mat = trackMat(new THREE.MeshBasicMaterial({ color: 0xff2c64, transparent: true, opacity: 0.88, depthWrite: false, blending: THREE.AdditiveBlending }));
      const r2Mat = trackMat(new THREE.MeshBasicMaterial({ color: 0xd092ff, transparent: true, opacity: 0.85, depthWrite: false, blending: THREE.AdditiveBlending }));
      const shell = new THREE.Mesh(sharedGeos.domeShell, shellMat);
      const r1 = new THREE.Mesh(sharedGeos.domeRing, r1Mat); r1.rotation.set(0.7, 0.3, 0);
      const r2 = new THREE.Mesh(sharedGeos.domeRing, r2Mat); r2.rotation.set(-0.6, 0.9, 0.5);
      const r3 = new THREE.Mesh(sharedGeos.domeRing, r1Mat); r3.rotation.set(1.2, -0.5, 0.8);
      g.add(shell, r1, r2, r3);
      const slashes = [];
      for (let k = 0; k < 6; k++) {
        const sMat = trackMat(new THREE.MeshBasicMaterial({
          color: k % 2 === 0 ? 0xff407a : 0xdcb0ff,
          map: vfxTex.slashArcTex || null,
          transparent: true,
          opacity: 0.0,
          side: THREE.DoubleSide,
          depthWrite: false,
          blending: THREE.AdditiveBlending
        }));
        const sm = new THREE.Mesh(sharedGeos.domeSlash, sMat);
        sm.rotation.set(slashAngles[k][0], slashAngles[k][1], slashAngles[k][2]);
        sm.position.set(((k % 3) - 1) * 0.22, ((k % 2) - 0.5) * 0.38, (((k + 1) % 3) - 1) * 0.22);
        g.add(sm);
        slashes.push({ mesh: sm, mat: sMat, phase: k * 1.05 });
      }
      fxRoot.add(g);
      domePool.push({
        active: false, g, shell, r1, r2, r3, slashes, shellMat, r1Mat, r2Mat,
        x: 0, y: 0, z: 0, r: 3.4, t: 0, dur: 0.85, dmg: 26, burstT: 0,
        dodged: false, ownerId: ''
      });
    }

    // 7. Ignis Hellfire Ground Fissures (8) — Molten rift + crest glow + 7 staggered jagged lava spires
    for (let i = 0; i < 8; i++) {
      const g = new THREE.Group(); g.visible = false;
      const lineMat = trackMat(new THREE.MeshBasicMaterial({ color: 0xff4c18, map: vfxTex.beamScrollTex || null, transparent: true, opacity: 0.65, side: THREE.DoubleSide, depthWrite: false, blending: THREE.AdditiveBlending }));
      const crestMat = trackMat(new THREE.MeshBasicMaterial({ color: 0xffcc58, map: vfxTex.beamScrollTex || null, transparent: true, opacity: 0.0, side: THREE.DoubleSide, depthWrite: false, blending: THREE.AdditiveBlending }));
      const spikeMat = trackMat(new THREE.MeshBasicMaterial({ color: 0xffa832, transparent: true, opacity: 0.92, depthWrite: false, blending: THREE.AdditiveBlending }));
      const line = new THREE.Mesh(sharedGeos.fissurePlane, lineMat);
      const crest = new THREE.Mesh(sharedGeos.fissureCrest, crestMat);
      g.add(line, crest);
      const spikes = [];
      for (let k = 0; k < 7; k++) {
        const sp = new THREE.Mesh(sharedGeos.fissureSpike, spikeMat);
        const sideJitter = ((k % 2) * 2 - 1) * 0.34;
        sp.position.set(sideJitter, 1.15, 1.8 + k * 2.55);
        sp.rotation.set(((k % 3) - 1) * 0.14, k * 0.8, sideJitter * 0.42);
        sp.visible = false;
        g.add(sp);
        spikes.push(sp);
      }
      fxRoot.add(g);
      fissurePool.push({
        active: false, g, line, crest, spikes, lineMat, crestMat, spikeMat,
        x: 0, y: 0, z: 0, yaw: 0, len: 18, width: 2.2,
        t: 0, chargeDur: 0.82, eruptDur: 0.55, dmg: 32, hitDone: false,
        dodged: false, leaveHazard: false, ownerId: ''
      });
    }

    // 8. Persistent Burning Magma / Frost Hazard Pools (10) — Swirling vortexPoolTex + pulsing magicCircleTex rune rim
    for (let i = 0; i < 10; i++) {
      const g = new THREE.Group(); g.visible = false;
      const mat = trackMat(new THREE.MeshBasicMaterial({ color: 0xff4610, map: vfxTex.vortexPoolTex || null, transparent: true, opacity: 0.76, side: THREE.DoubleSide, depthWrite: false, blending: THREE.AdditiveBlending }));
      const rimMat = trackMat(new THREE.MeshBasicMaterial({ color: 0xffe066, map: vfxTex.magicCircleTex || null, transparent: true, opacity: 0.78, side: THREE.DoubleSide, depthWrite: false, blending: THREE.AdditiveBlending }));
      const disc = new THREE.Mesh(sharedGeos.hazardDisc, mat);
      const rim = new THREE.Mesh(sharedGeos.ringRune, rimMat); rim.position.y = 0.03;
      g.add(disc, rim);
      fxRoot.add(g);
      hazardPool.push({
        active: false, g, disc, rim, mat, rimMat,
        x: 0, y: 0, z: 0, r: 3.0, life: 0, maxLife: 11, dmg: 10, tickT: 0, color: 0xff4610, ownerId: ''
      });
    }

    // 9. Leviathan Tidal Geyser Pillars (6) — Spiraling beamScrollTex water vortex + foam core + 2 expanding splash crowns
    for (let i = 0; i < 6; i++) {
      const g = new THREE.Group(); g.visible = false;
      const colMat = trackMat(new THREE.MeshBasicMaterial({ color: 0x38d8ff, map: vfxTex.beamScrollTex || null, transparent: true, opacity: 0.78, side: THREE.DoubleSide, depthWrite: false, blending: THREE.AdditiveBlending }));
      const coreMat = trackMat(new THREE.MeshBasicMaterial({ color: 0xd8fcff, transparent: true, opacity: 0.9, side: THREE.DoubleSide, depthWrite: false, blending: THREE.AdditiveBlending }));
      const crownMat = trackMat(new THREE.MeshBasicMaterial({ color: 0xbef9ff, transparent: true, opacity: 0.8, depthWrite: false, blending: THREE.AdditiveBlending }));
      const col = new THREE.Mesh(sharedGeos.geyserCol, colMat);
      const core = new THREE.Mesh(sharedGeos.geyserCore, coreMat);
      const crown1 = new THREE.Mesh(sharedGeos.geyserCrown, crownMat); crown1.position.y = 0.45;
      const crown2 = new THREE.Mesh(sharedGeos.geyserCrown, crownMat); crown2.position.y = 1.65;
      g.add(col, core, crown1, crown2);
      fxRoot.add(g);
      geyserPool.push({
        active: false, g, col, core, crown1, crown2, colMat, coreMat, crownMat,
        x: 0, y: 0, z: 0, r: 2.9, t: 0, chargeDur: 0.85, eruptDur: 0.75,
        dmg: 26, hitDone: false, dodged: false, ring: null, ownerId: ''
      });
    }

    // 10. Damaging Traveling Sword-Wave Collision Pool (24, zero per-frame GC; visual rendered by bossSkillVFX.spawnSwordWave!)
    for (let i = 0; i < 24; i++) {
      swordWavePool.push({
        active: false,
        x: 0, y: 0, z: 0,
        vx: 0, vz: 0,
        yaw: 0, roll: 0,
        speed: 24, width: 3.5, range: 20,
        traveled: 0, life: 0, maxLife: 1.0,
        dmg: 24, color: 0xff5a18,
        hitDone: false, dodged: false,
        ownerId: ''
      });
    }
  }

  /* ===== POOL SPAWNERS ===== */
  function spawnRing(x, z, r, dur, dmg, color, ownerId, onDetonate = null) {
    const slot = ringPool.find((s) => !s.active) || ringPool[0];
    const gy = Math.max(groundY(x, z), WATER_Y) + 0.08;
    slot.active = true; slot.x = x; slot.y = gy; slot.z = z;
    slot.r = r; slot.t = 0; slot.dur = dur; slot.dmg = dmg; slot.color = color;
    slot.dodged = false; slot.onDetonate = onDetonate; slot.burstT = 0; slot.ownerId = ownerId || '';
    slot.outerMat.color.setHex(color);
    slot.runeMat.color.setHex(color);
    slot.fillMat.color.setHex(color);
    slot.wallMat.color.setHex(color);
    slot.g.position.set(x, gy, z);
    slot.outer.scale.setScalar(r);
    slot.rune.scale.setScalar(r);
    slot.fill.scale.setScalar(0.05);
    slot.wall.scale.set(r, 1, r);
    slot.g.visible = true;
    return slot;
  }

  function spawnShockwave(x, z, rMax, speed, dmg, color, ownerId) {
    const slot = wavePool.find((s) => !s.active) || wavePool[0];
    const gy = Math.max(groundY(x, z), WATER_Y) + 0.45;
    slot.active = true; slot.x = x; slot.y = gy; slot.z = z;
    slot.r = 1.4; slot.rMax = rMax; slot.speed = speed; slot.dmg = dmg; slot.color = color;
    slot.hitPlayer = false; slot.dodged = false; slot.ownerId = ownerId || '';
    slot.mat.color.setHex(color);
    slot.curtainMat.color.setHex(color);
    slot.g.position.set(x, gy, z);
    slot.g.scale.set(1.4, 1, 1.4);
    slot.g.visible = true;
    return slot;
  }

  function spawnBeam(x, y, z, yaw, len, width, chargeDur, activeDur, dmg, color, rotSpeed, ownerId, followBoss = null, yawOffset = 0, yOff = 2.4, followSwordTip = false) {
    const slot = beamPool.find((s) => !s.active) || beamPool[0];
    slot.active = true; slot.x = x; slot.y = y; slot.z = z;
    slot.yaw = yaw; slot.pitch = 0; slot.rotSpeed = rotSpeed;
    slot.len = len; slot.width = width; slot.t = 0;
    slot.chargeDur = chargeDur; slot.activeDur = activeDur;
    slot.dmg = dmg; slot.tickT = 0; slot.color = color;
    slot.dodged = false; slot.dodgeImmT = 0; slot.ownerId = ownerId || '';
    slot.followBoss = followBoss; slot.followSwordTip = !!followSwordTip; slot.yawOffset = yawOffset; slot.yOff = yOff;
    slot.guideMat.color.setHex(color);
    slot.outerMat.color.setHex(color);
    slot.helixMat.color.setHex(color);
    slot.flareMat.color.setHex(color);
    slot.g.position.set(x, y, z);
    slot.g.rotation.set(0, yaw, 0, 'YXZ');
    slot.guide.visible = true; slot.guide.scale.set(width * 1.15, 1, len);
    slot.outer.visible = false; slot.helix.visible = false; slot.core.visible = false;
    slot.muzzleFlare.visible = true; slot.muzzleFlare.scale.setScalar(0.6);
    slot.endFlare.visible = false; slot.endFlare.position.set(0, 0, len);
    slot.g.visible = true;
    return slot;
  }

  function spawnProjectile(x, y, z, yaw, speed, scale, dmg, color, ownerId) {
    const slot = projPool.find((s) => !s.active) || projPool[0];
    slot.active = true; slot.x = x; slot.y = y; slot.z = z;
    slot.yaw = yaw; slot.vx = Math.sin(yaw) * speed; slot.vz = Math.cos(yaw) * speed;
    slot.scale = scale; slot.hitR = scale * 1.35;
    slot.life = 0; slot.maxLife = 2.1; slot.dmg = dmg; slot.color = color;
    slot.hitDone = false; slot.dodged = false; slot.ownerId = ownerId || '';
    slot.rollTilt = ((projSpawnCounter++ % 2) === 0 ? 1 : -1) * 0.24;
    slot.mat.color.setHex(color);
    slot.wakeMat.color.setHex(color);
    slot.g.position.set(x, y, z);
    slot.g.rotation.set(0, yaw, 0);
    slot.bladeGroup.rotation.set(0, 0, slot.rollTilt);
    slot.g.scale.setScalar(scale);
    slot.g.visible = true;
    return slot;
  }

  function spawnMeteor(tx, tz, r, dur, dmg, color, ownerId, leaveHazard = false) {
    const slot = meteorPool.find((s) => !s.active) || meteorPool[0];
    const ty = Math.max(groundY(tx, tz), WATER_Y);
    slot.active = true;
    slot.sx = tx + rand(-4, 4); slot.sy = ty + 28; slot.sz = tz + rand(-4, 4);
    slot.tx = tx; slot.ty = ty; slot.tz = tz;
    slot.t = 0; slot.dur = dur; slot.r = r; slot.dmg = dmg; slot.color = color;
    slot.dodged = false; slot.leaveHazard = leaveHazard; slot.ownerId = ownerId || '';
    slot.rockMat.color.setHex(color);
    slot.rockMat.emissive.setHex(color);
    slot.haloMat.color.setHex(color);
    slot.tailMat.color.setHex(color);
    slot.g.scale.setScalar(r * 0.38);
    slot.g.position.set(slot.sx, slot.sy, slot.sz);
    // Align comet tail opposite initial descent direction
    _vA.set(slot.sx - slot.tx, slot.sy - slot.ty, slot.sz - slot.tz).normalize();
    _qTmp.setFromUnitVectors(_upAxis, _vA);
    slot.tail.quaternion.copy(_qTmp);
    slot.g.visible = true;
    slot.ring = spawnRing(tx, tz, r, dur, 0, color, ownerId); // meteor handles own damage/FX
    return slot;
  }

  function spawnDome(x, z, r, dur, dmg, ownerId) {
    const slot = domePool.find((s) => !s.active) || domePool[0];
    const gy = Math.max(groundY(x, z), WATER_Y) + 1.3;
    slot.active = true; slot.x = x; slot.y = gy; slot.z = z;
    slot.r = r; slot.t = 0; slot.dur = dur; slot.dmg = dmg; slot.burstT = 0;
    slot.dodged = false; slot.dodgeImmT = 0; slot.ownerId = ownerId || '';
    slot.g.position.set(x, gy, z);
    slot.g.scale.setScalar(r);
    for (let k = 0; k < slot.slashes.length; k++) slot.slashes[k].mat.opacity = 0;
    slot.g.visible = true;
    return slot;
  }

  function spawnFissure(x, z, yaw, len, width, chargeDur, dmg, ownerId, leaveHazard = false) {
    const slot = fissurePool.find((s) => !s.active) || fissurePool[0];
    const gy = Math.max(groundY(x, z), WATER_Y) + 0.1;
    slot.active = true; slot.x = x; slot.y = gy; slot.z = z;
    slot.yaw = yaw; slot.len = len; slot.width = width;
    slot.t = 0; slot.chargeDur = chargeDur; slot.eruptDur = 0.52;
    slot.dmg = dmg; slot.hitDone = false; slot.dodged = false;
    slot.leaveHazard = leaveHazard; slot.ownerId = ownerId || '';
    slot.g.position.set(x, gy, z);
    slot.g.rotation.set(0, yaw, 0);
    slot.line.scale.set(width, 1, len);
    slot.crest.scale.set(1, 0.25, len);
    slot.lineMat.opacity = 0.55;
    slot.crestMat.opacity = 0.0;
    for (let k = 0; k < slot.spikes.length; k++) {
      slot.spikes[k].visible = false;
      slot.spikes[k].scale.set(1, 0.1, 1);
    }
    slot.g.visible = true;
    return slot;
  }

  function spawnHazard(x, z, r, maxLife, dmg, color, ownerId) {
    const slot = hazardPool.find((s) => !s.active) || hazardPool[0];
    const gy = Math.max(groundY(x, z), WATER_Y) + 0.06;
    slot.active = true; slot.x = x; slot.y = gy; slot.z = z;
    slot.r = r; slot.life = 0; slot.maxLife = maxLife; slot.dmg = dmg;
    slot.tickT = 0.35; slot.color = color; slot.ownerId = ownerId || '';
    slot.mat.color.setHex(color);
    slot.rimMat.color.setHex(color);
    slot.g.position.set(x, gy, z);
    slot.g.scale.setScalar(r);
    slot.g.visible = true;
    return slot;
  }

  function spawnGeyser(x, z, r, chargeDur, dmg, ownerId) {
    const slot = geyserPool.find((s) => !s.active) || geyserPool[0];
    const gy = Math.max(groundY(x, z), WATER_Y);
    slot.active = true; slot.x = x; slot.y = gy; slot.z = z;
    slot.r = r; slot.t = 0; slot.chargeDur = chargeDur; slot.eruptDur = 0.72;
    slot.dmg = dmg; slot.hitDone = false; slot.dodged = false; slot.ownerId = ownerId || '';
    slot.g.position.set(x, gy, z);
    slot.crown1.scale.setScalar(0.5);
    slot.crown2.scale.setScalar(0.4);
    slot.g.visible = false; // hidden until eruption
    slot.ring = spawnRing(x, z, r, chargeDur, 0, 0x38d8ff, ownerId);
    return slot;
  }

  /* ===== WEAPON TIP / STRIKE ORIGIN HELPERS & DAMAGING TRAVELING SWORD-WAVE POOL ===== */
  function getBossWeaponWaveOrigin(b, rigHandle, out, minH = 1.1, maxH = 2.3, fwdFallback = 2.0) {
    const fy = bossFloorY(b, b.pos.x, b.pos.z);
    let got = false;
    if (rigHandle) {
      if (typeof rigHandle.getSwordTipWorldPos === 'function') {
        rigHandle.getSwordTipWorldPos(_vTip);
        if (Number.isFinite(_vTip.x) && Number.isFinite(_vTip.y) && Number.isFinite(_vTip.z)) {
          if (_vTip.distanceTo(b.pos) < Math.max(14, b.hitHeight + 7)) {
            out.set(_vTip.x, clamp(_vTip.y, fy + minH, fy + maxH), _vTip.z);
            got = true;
          }
        }
      } else if (typeof rigHandle.getWorldBladeTip === 'function') {
        rigHandle.getWorldBladeTip(_vTip);
        if (Number.isFinite(_vTip.x) && Number.isFinite(_vTip.y) && Number.isFinite(_vTip.z)) {
          if (_vTip.distanceTo(b.pos) < Math.max(14, b.hitHeight + 7)) {
            out.set(_vTip.x, clamp(_vTip.y, fy + minH, fy + maxH), _vTip.z);
            got = true;
          }
        }
      }
    }
    if (!got) {
      out.set(
        b.pos.x + Math.sin(b.yaw) * fwdFallback,
        fy + (minH + maxH) * 0.5,
        b.pos.z + Math.cos(b.yaw) * fwdFallback
      );
    }
    return out;
  }

  function getSeaKingStrikePos(b, out, fallbackY = 1.25, fallbackFwd = 1.2) {
    const fy = bossFloorY(b, b.pos.x, b.pos.z);
    if (b.rig.seaKing && typeof b.rig.seaKing.getStrikeWorldPos === 'function') {
      b.rig.seaKing.getStrikeWorldPos(_vStrike);
      if (Number.isFinite(_vStrike.x) && Number.isFinite(_vStrike.y) && Number.isFinite(_vStrike.z)) {
        if (_vStrike.distanceTo(b.pos) < 5.5) {
          out.set(_vStrike.x, clamp(_vStrike.y, fy + 0.65, fy + 2.35), _vStrike.z);
          return out;
        }
      }
    }
    out.set(
      b.pos.x + Math.sin(b.yaw) * fallbackFwd,
      b.pos.y + fallbackY,
      b.pos.z + Math.cos(b.yaw) * fallbackFwd
    );
    return out;
  }

  function launchBossSwordWave(b, x, y, z, yaw, roll, speed, width, range, dmg, primaryHex, coreHex) {
    const wx = Number.isFinite(x) ? x : b.pos.x;
    const wz = Number.isFinite(z) ? z : b.pos.z;
    const fy = bossFloorY(b, wx, wz);
    const wy = Number.isFinite(y) ? clamp(y, fy + 0.75, fy + 3.2) : (fy + 1.35);
    const wyaw = Number.isFinite(yaw) ? yaw : b.yaw;
    const wroll = Number.isFinite(roll) ? roll : 0;
    const spd = clamp(Number.isFinite(speed) ? speed : 24, 6, 48);
    const wid = clamp(Number.isFinite(width) ? width : 3.6, 1.2, 8.5);
    const rng = clamp(Number.isFinite(range) ? range : 22, 6, 36);
    const life = clamp(rng / spd, 0.25, 2.6);
    const pHex = primaryHex != null ? primaryHex : b.def.colorHex;
    const cHex = coreHex != null ? coreHex : b.def.secondaryHex;

    if (bossSkillVFX && typeof bossSkillVFX.spawnSwordWave === 'function') {
      bossSkillVFX.spawnSwordWave(wx, wy, wz, wyaw, wroll, spd, wid, rng, pHex, cHex, b.id, life);
    } else {
      // Defensive visual fallback if bossSkillVFX.spawnSwordWave is unavailable
      spawnProjectile(wx, wy, wz, wyaw, spd, clamp(wid * 0.45, 1.35, 2.35), dmg, pHex, b.id);
      return null;
    }

    const slot = swordWavePool.find((s) => !s.active) || swordWavePool[0];
    slot.active = true;
    slot.x = wx;
    slot.y = wy;
    slot.z = wz;
    slot.yaw = wyaw;
    slot.roll = wroll;
    slot.speed = spd;
    slot.vx = Math.sin(wyaw) * spd;
    slot.vz = Math.cos(wyaw) * spd;
    slot.width = wid;
    slot.range = rng;
    slot.traveled = 0;
    slot.life = 0;
    slot.maxLife = life;
    slot.dmg = Number.isFinite(dmg) ? dmg : 24;
    slot.color = pHex;
    slot.hitDone = false;
    slot.dodged = false;
    slot.ownerId = b.id;
    return slot;
  }

  function clearBossTelegraphs(bossId) {
    if (bossSkillVFX) {
      if (typeof bossSkillVFX.clearOwner === 'function') bossSkillVFX.clearOwner(bossId || null);
      else if (typeof bossSkillVFX.clear === 'function') bossSkillVFX.clear(bossId || null);
    }
    for (const b of bosses) {
      if (b.rig.seaKing && (!bossId || bossId === b.id)) {
        if (b.rig.seaKing.stream) b.rig.seaKing.stream.visible = false;
        b.rig.seaKing.clearAttackFX?.();
      }
      if (b.rig.sonarTitan && (!bossId || bossId === b.id)) b.rig.sonarTitan.clearAttackFX?.();
      if (b.rig.kurogane && (!bossId || bossId === b.id)) b.rig.kurogane.clearAttackFX?.();
      if (b.rig.nemesis && (!bossId || bossId === b.id)) b.rig.nemesis.clearAttackFX?.();
      if (b.rig.aldrich && (!bossId || bossId === b.id)) b.rig.aldrich.clearAttackFX?.();
    }
    const clearList = (arr) => {
      for (const s of arr) {
        if (s.active && (!bossId || s.ownerId === bossId)) {
          s.active = false;
          if (s.g) s.g.visible = false;
          if (s.ring) { s.ring.active = false; s.ring.g.visible = false; s.ring = null; }
        }
      }
    };
    clearList(ringPool); clearList(wavePool); clearList(beamPool);
    clearList(projPool); clearList(meteorPool); clearList(domePool);
    clearList(fissurePool); clearList(geyserPool); clearList(swordWavePool);
    if (!bossId) clearList(hazardPool);
  }

  /* ===== 5 HIGH-DETAIL ARTICULATED 3D ANIME BOSS RIGS ===== */

  // 1. KUROGANE — Dark Shadow Samurai Warlord (~3.4m tall, 3.5m glowing cursed Odachi!)
  function buildKuroganeRig() {
    const root = new THREE.Group();
    const armorMat = toon(0xffffff, { map: textures.kuroganeArmorMap, bumpMap: textures.kuroganeArmorBump, bumpScale: 0.14 });
    const darkMetal = toon(0x221b30, { emissive: 0x24081a, emissiveIntensity: 0.25 });
    const crimsonGold = toon(0xd83254, { emissive: 0x800e28, emissiveIntensity: 0.45 });
    const goldMat = toon(0xffcf64, { emissive: 0x704208, emissiveIntensity: 0.3 });
    const cloakMat = toon(0xffffff, { map: textures.kuroganeCloakMap, side: THREE.DoubleSide });
    const eyeMat = trackMat(new THREE.MeshBasicMaterial({ color: 0xff224e }));
    const bladeEdgeMat = trackMat(new THREE.MeshBasicMaterial({ color: 0xff2e62 }));
    const auraMat = trackMat(new THREE.MeshBasicMaterial({ color: 0xff1e4d, transparent: true, opacity: 0.45, side: THREE.DoubleSide, depthWrite: false, blending: THREE.AdditiveBlending }));

    const flashMats = [armorMat, darkMetal, crimsonGold];
    const baseEm = flashMats.map((m) => (m.emissive ? m.emissive.getHex() : 0));
    const baseEmI = flashMats.map((m) => (m.emissiveIntensity || 0));

    // Ground shadow aura ring
    const auraRing = makeMesh(trackGeo(new THREE.RingGeometry(1.5, 2.25, 28)), auraMat, 0, 0.08, 0, root, null, false);
    auraRing.rotation.x = -Math.PI / 2;

    const bodyRoot = new THREE.Group();
    root.add(bodyRoot);

    const pelvis = makeJoint(bodyRoot, 0, 1.58, 0);
    makeMesh(trackGeo(new THREE.BoxGeometry(0.95, 0.36, 0.62)), armorMat, 0, 0, 0, pelvis, OUT_THIN);

    // Flared Kusazuri Samurai Waist Armor Plates
    const skirtPlates = [];
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * Math.PI * 2;
      const sp = makeJoint(pelvis, Math.sin(a) * 0.48, -0.08, Math.cos(a) * 0.38);
      sp.rotation.y = a;
      makeMesh(trackGeo(new THREE.BoxGeometry(0.56, 0.72, 0.12)), armorMat, 0, -0.34, 0.06, sp, OUT_FINE, false);
      makeMesh(trackGeo(new THREE.BoxGeometry(0.58, 0.12, 0.14)), crimsonGold, 0, -0.66, 0.06, sp, null, false);
      skirtPlates.push(sp);
    }

    // Articulated Legs
    const legs = [-1, 1].map((s) => {
      const hip = makeJoint(pelvis, s * 0.32, -0.14, 0);
      makeMesh(trackGeo(new THREE.CylinderGeometry(0.24, 0.20, 0.76, 8)), darkMetal, 0, -0.36, 0, hip, OUT_THIN);
      const knee = makeJoint(hip, 0, -0.74, 0);
      makeMesh(trackGeo(new THREE.CylinderGeometry(0.21, 0.16, 0.72, 8)), armorMat, 0, -0.36, 0, knee, OUT_THIN);
      makeMesh(trackGeo(new THREE.BoxGeometry(0.26, 0.18, 0.44)), darkMetal, 0, -0.74, 0.08, knee, OUT_FINE, false);
      return { s, hip, knee };
    });

    // Torso Cuirass
    const torso = makeJoint(pelvis, 0, 0.22, 0);
    makeMesh(trackGeo(new THREE.CylinderGeometry(0.68, 0.48, 1.05, 10)), armorMat, 0, 0.52, 0, torso, OUT_MID);
    // Glowing cursed crimson chest emblem
    const chestCore = makeMesh(trackGeo(new THREE.OctahedronGeometry(0.24, 0)), bladeEdgeMat, 0, 0.62, 0.54, torso, null, false);
    chestCore.scale.set(0.8, 1.35, 0.4);

    // Tattered Animated Spectral Cloak (5 articulated banners!)
    const cloakSegs = [];
    for (let i = -2; i <= 2; i++) {
      const cg = makeJoint(torso, i * 0.28, 0.92, -0.44);
      const clothGeo = trackGeo(new THREE.PlaneGeometry(0.36, 2.05, 1, 3));
      const cp = clothGeo.attributes.position;
      for (let k = 0; k < cp.count; k++) {
        const y = cp.getY(k);
        if (y < -0.5) cp.setX(k, cp.getX(k) * (0.45 + ((i + 3) % 2) * 0.25));
      }
      sanitizeGeometry(THREE, clothGeo);
      const cm = makeMesh(clothGeo, cloakMat, 0, -1.0, -0.06, cg, null, false);
      cm.rotation.x = 0.16;
      cloakSegs.push({ g: cg, idx: i });
    }

    // Horned Crimson-Black Kabuto Helm & Glowing Crimson Visor Eyes
    const head = makeJoint(torso, 0, 1.18, 0);
    makeMesh(trackGeo(new THREE.SphereGeometry(0.38, 12, 10)), darkMetal, 0, 0.26, 0, head, OUT_THIN);
    // Menpō lower mask
    makeMesh(trackGeo(new THREE.BoxGeometry(0.46, 0.24, 0.36)), crimsonGold, 0, 0.14, 0.16, head, OUT_FINE, false);
    // Blazing crimson visor eyes
    const eyeL = makeMesh(trackGeo(new THREE.BoxGeometry(0.16, 0.055, 0.06)), eyeMat, -0.14, 0.30, 0.36, head, null, false);
    eyeL.rotation.z = -0.18;
    const eyeR = makeMesh(trackGeo(new THREE.BoxGeometry(0.16, 0.055, 0.06)), eyeMat, 0.14, 0.30, 0.36, head, null, false);
    eyeR.rotation.z = 0.18;
    // Kabuto helmet dome & flared shikoro neck guard
    const kabuto = makeMesh(trackGeo(new THREE.SphereGeometry(0.46, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.56)), armorMat, 0, 0.34, -0.02, head, OUT_THIN);
    kabuto.scale.set(1.06, 0.95, 1.12);
    const shikoro = makeMesh(trackGeo(new THREE.CylinderGeometry(0.46, 0.72, 0.38, 10, 1, true, Math.PI * 0.32, Math.PI * 1.36)), armorMat, 0, 0.20, -0.06, head, null, false);
    shikoro.material = trackMat(armorMat.clone()); shikoro.material.side = THREE.DoubleSide;
    // Iconic Crescent Golden-Crimson Kuwagata Horns
    [-1, 1].forEach((s) => {
      const horn = makeMesh(trackGeo(new THREE.ConeGeometry(0.11, 1.05, 6)), goldMat, s * 0.34, 0.78, 0.26, head, OUT_FINE, false);
      horn.rotation.set(0.18, 0, -s * 0.52);
      horn.scale.set(0.55, 1, 0.35);
    });
    makeMesh(trackGeo(new THREE.OctahedronGeometry(0.15, 0)), bladeEdgeMat, 0, 0.62, 0.42, head, null, false);

    // Left Arm + Curved Sheath (Saya) at hip
    const lSh = makeJoint(torso, -0.82, 0.88, 0);
    makeMesh(trackGeo(new THREE.BoxGeometry(0.48, 0.56, 0.56)), armorMat, -0.14, 0.05, 0, lSh, OUT_THIN);
    makeMesh(trackGeo(new THREE.CylinderGeometry(0.16, 0.14, 0.65, 8)), darkMetal, 0, -0.36, 0, lSh, OUT_FINE);
    const lEl = makeJoint(lSh, 0, -0.68, 0);
    makeMesh(trackGeo(new THREE.CylinderGeometry(0.15, 0.12, 0.62, 8)), armorMat, 0, -0.32, 0, lEl, OUT_FINE);

    // Scabbard at left hip
    const saya = makeMesh(trackGeo(new THREE.BoxGeometry(0.11, 0.14, 3.2)), darkMetal, -0.62, -0.05, -0.45, pelvis, OUT_FINE, false);
    saya.rotation.set(0.28, -0.18, 0);

    // Right Arm + 3.5m Cursed Glowing Odachi!
    const rSh = makeJoint(torso, 0.82, 0.88, 0);
    makeMesh(trackGeo(new THREE.BoxGeometry(0.48, 0.56, 0.56)), armorMat, 0.14, 0.05, 0, rSh, OUT_THIN);
    makeMesh(trackGeo(new THREE.CylinderGeometry(0.16, 0.14, 0.65, 8)), darkMetal, 0, -0.36, 0, rSh, OUT_FINE);
    const rEl = makeJoint(rSh, 0, -0.68, 0);
    makeMesh(trackGeo(new THREE.CylinderGeometry(0.15, 0.12, 0.62, 8)), armorMat, 0, -0.32, 0, rEl, OUT_FINE);
    const rWr = makeJoint(rEl, 0, -0.64, 0);

    const odachi = new THREE.Group();
    // Hilt + Tsuba
    makeMesh(trackGeo(new THREE.CylinderGeometry(0.055, 0.06, 0.85, 8)), crimsonGold, 0, 0, -0.36, odachi, OUT_FINE, false).rotation.x = Math.PI / 2;
    makeMesh(trackGeo(new THREE.CylinderGeometry(0.22, 0.22, 0.06, 10)), goldMat, 0, 0, 0.08, odachi, null, false).rotation.x = Math.PI / 2;
    // Curved 3.5m Odachi blade (dark steel spine + blazing crimson razor edge!)
    const bladeGeo = trackGeo(new THREE.BoxGeometry(0.055, 0.16, 3.5, 1, 1, 10));
    const bp = bladeGeo.attributes.position;
    for (let i = 0; i < bp.count; i++) {
      const z = bp.getZ(i); // -1.75 .. +1.75
      const f = (z + 1.75) / 3.5;
      bp.setY(i, bp.getY(i) * (1 - f * 0.42) + f * f * 0.32);
      if (f > 0.92) bp.setX(i, bp.getX(i) * 0.2);
    }
    sanitizeGeometry(THREE, bladeGeo);
    makeMesh(bladeGeo, darkMetal, 0, 0.02, 1.84, odachi, OUT_FINE, false);
    const edgeGeo = trackGeo(bladeGeo.clone());
    const bladeEdge = makeMesh(edgeGeo, bladeEdgeMat, 0, -0.04, 1.88, odachi, null, false);
    bladeEdge.scale.set(0.65, 0.55, 1.01);
    rWr.add(odachi);

    return {
      root, bodyRoot, pelvis, torso, head, legs, skirtPlates, cloakSegs,
      lSh, lEl, rSh, rEl, rWr, odachi, auraRing, auraMat, bladeEdgeMat, eyeMat, chestCore,
      flashMats, baseEm, baseEmI
    };
  }

  // 2. LEVIATHAN — 18m Sinuous Frost-Azure Sea Dragon (8 articulated undulating spine segments!)
  function buildLeviathanRig() {
    const root = new THREE.Group();
    const scaleMat = toon(0xffffff, { map: textures.leviathanScaleMap, bumpMap: textures.leviathanScaleBump, bumpScale: 0.14 });
    const bellyMat = toon(0xc8f6ff, { emissive: 0x186694, emissiveIntensity: 0.22 });
    const crystalMat = toon(0x78f4ff, { emissive: 0x22c8ff, emissiveIntensity: 0.95, side: THREE.DoubleSide });
    const finMat = trackMat(new THREE.MeshBasicMaterial({ color: 0x62ecff, transparent: true, opacity: 0.78, side: THREE.DoubleSide, depthWrite: false, blending: THREE.AdditiveBlending }));
    const eyeMat = trackMat(new THREE.MeshBasicMaterial({ color: 0xffe46b }));
    const throatMat = trackMat(new THREE.MeshBasicMaterial({ color: 0xa6fcff, transparent: true, opacity: 0.85, blending: THREE.AdditiveBlending, depthWrite: false }));

    const flashMats = [scaleMat, bellyMat, crystalMat];
    const baseEm = flashMats.map((m) => (m.emissive ? m.emissive.getHex() : 0));
    const baseEmI = flashMats.map((m) => (m.emissiveIntensity || 0));

    // Swirling Water Aura Ring at lagoon surface
    const auraRing = makeMesh(trackGeo(new THREE.RingGeometry(2.6, 4.4, 32)), finMat, 0, 0.12, 0, root, null, false);
    auraRing.rotation.x = -Math.PI / 2;

    const bodyRoot = makeJoint(root, 0, 2.8, 0);

    // 8 Articulated Undulating Spine Segments (total length ~15.8m + 2.6m head = 18.4m!)
    const spineSegs = [];
    let parentSeg = bodyRoot;
    const radii = [1.38, 1.32, 1.22, 1.08, 0.92, 0.76, 0.56, 0.36];
    const segLen = 1.98;
    for (let i = 0; i < 8; i++) {
      const seg = makeJoint(parentSeg, 0, 0, i === 0 ? 0.8 : -segLen);
      const rF = radii[i], rB = radii[Math.min(7, i + 1)] * 0.96;
      const bodyGeo = trackGeo(new THREE.CylinderGeometry(rB, rF, segLen * 1.12, 12));
      bodyGeo.rotateX(Math.PI / 2);
      sanitizeGeometry(THREE, bodyGeo);
      makeMesh(bodyGeo, scaleMat, 0, 0, -segLen * 0.45, seg, OUT_MID, i < 4);
      // Ice-pale belly plate
      makeMesh(trackGeo(new THREE.BoxGeometry(rF * 1.1, rF * 0.35, segLen * 0.92)), bellyMat, 0, -rF * 0.72, -segLen * 0.45, seg, null, false);
      // Glowing Crystal Dorsal Spine Fin
      const dFin = makeMesh(trackGeo(new THREE.ConeGeometry(rF * 0.24, rF * 1.55, 4)), crystalMat, 0, rF * 1.18, -segLen * 0.42, seg, null, false);
      dFin.rotation.x = -0.35;
      dFin.scale.set(0.32, 1, 1.25);

      // Sweeping Pectoral Frost-Wing Fins on segments 0 & 2
      if (i === 0 || i === 2) {
        const wScale = i === 0 ? 1.0 : 0.72;
        [-1, 1].forEach((s) => {
          const wg = makeJoint(seg, s * rF * 0.85, -0.1, -0.5);
          const wingGeo = makeWingMembraneGeo([
            [0, 0, 0], [s * 2.2 * wScale, 0.4, -0.3], [s * 4.2 * wScale, 0.2, -1.6],
            [0, -0.2, -1.5], [s * 1.8 * wScale, -0.1, -2.0], [s * 3.4 * wScale, -0.2, -2.8]
          ], 2, 3);
          makeMesh(wingGeo, finMat, 0, 0, 0, wg, null, false);
          seg.userData.fins = seg.userData.fins || [];
          seg.userData.fins.push({ g: wg, s });
        });
      }

      // Sweeping Crescent Caudal Tail Fin on segment 7
      if (i === 7) {
        const tailGeo = makeWingMembraneGeo([
          [0, 0, -0.4], [0, 1.9, -2.6], [0, 0.4, -3.4],
          [0, 0, -1.5], [0, -1.6, -2.6], [0, -0.3, -3.4]
        ], 2, 3);
        makeMesh(tailGeo, finMat, 0, 0, -0.8, seg, null, false);
      }

      spineSegs.push(seg);
      parentSeg = seg;
    }

    // Articulated Neck + Imperial Sea-Dragon Head & Crystal Crown Fins
    const neck = makeJoint(spineSegs[0], 0, 0.35, 0.55);
    const nGeo = trackGeo(new THREE.CylinderGeometry(0.95, 1.25, 1.8, 10));
    nGeo.rotateX(Math.PI / 2); sanitizeGeometry(THREE, nGeo);
    makeMesh(nGeo, scaleMat, 0, 0.22, 0.85, neck, OUT_MID);

    const head = makeJoint(neck, 0, 0.4, 1.65);
    makeMesh(trackGeo(new THREE.BoxGeometry(1.45, 0.92, 1.95)), scaleMat, 0, 0.22, 0.72, head, OUT_MID);
    makeMesh(trackGeo(new THREE.ConeGeometry(0.76, 1.45, 6)), scaleMat, 0, 0.14, 2.05, head, OUT_THIN, false).rotation.x = Math.PI / 2;

    // Crystal Crown Mane Fins (6 swept radial ice-crystal horns!)
    for (let k = 0; k < 6; k++) {
      const side = k % 2 === 0 ? -1 : 1;
      const tier = Math.floor(k / 2);
      const cf = makeMesh(trackGeo(new THREE.ConeGeometry(0.22, 2.3 - tier * 0.25, 5)), crystalMat, side * (0.55 + tier * 0.22), 0.72 + tier * 0.18, -0.25 - tier * 0.2, head, null, false);
      cf.rotation.set(-0.62 - tier * 0.12, side * 0.25, -side * (0.35 + tier * 0.22));
      cf.scale.set(0.42, 1, 1.2);
    }

    // Glowing golden-cyan eyes + ice whiskers
    [-1, 1].forEach((s) => {
      makeMesh(trackGeo(new THREE.SphereGeometry(0.18, 8, 6)), eyeMat, s * 0.66, 0.38, 1.12, head, null, false);
      const w = makeMesh(trackGeo(new THREE.CylinderGeometry(0.04, 0.015, 2.2, 6)), crystalMat, s * 0.85, 0.05, 1.4, head, null, false);
      w.rotation.set(0.4, s * 0.4, -s * 1.15);
    });

    // Hinged Glowing Ice-Blue Jaws + Throat Orb
    const jaw = makeJoint(head, 0, -0.18, 0.2);
    makeMesh(trackGeo(new THREE.BoxGeometry(1.18, 0.34, 1.95)), bellyMat, 0, -0.14, 0.95, jaw, OUT_FINE, false);
    for (let f = -2; f <= 2; f++) {
      makeMesh(trackGeo(new THREE.ConeGeometry(0.075, 0.32, 4)), crystalMat, f * 0.22, 0.08, 1.65 - Math.abs(f) * 0.15, jaw, null, false);
    }
    const throatGlow = makeMesh(trackGeo(new THREE.SphereGeometry(0.68, 10, 8)), throatMat, 0, 0.05, 1.25, head, null, false);
    throatGlow.visible = false;

    return {
      root, bodyRoot, spineSegs, neck, head, jaw, throatGlow, throatMat, auraRing, crystalMat,
      flashMats, baseEm, baseEmI
    };
  }

  // 3. SOLARIS TITAN — Towering 9m Ancient Ruin Colossus (4 Floating Rune Arms + Solar Core + Orbiting Shields!)
  function buildTitanRig() {
    const root = new THREE.Group();
    const stoneMat = toon(0xffffff, {
      map: textures.titanRuneMap,
      bumpMap: textures.titanRuneBump,
      bumpScale: 0.18,
      emissive: 0xffa822,
      emissiveMap: textures.titanEmissiveMap,
      emissiveIntensity: 0.85
    });
    const darkStone = toon(0x36324a);
    const goldMat = toon(0xffcf52, { emissive: 0x9e6208, emissiveIntensity: 0.55 });
    const coreMat = trackMat(new THREE.MeshBasicMaterial({ color: 0xfff09a }));
    const haloMat = trackMat(new THREE.MeshBasicMaterial({ color: 0xffc838, transparent: true, opacity: 0.82, side: THREE.DoubleSide, depthWrite: false, blending: THREE.AdditiveBlending }));
    const auraMat = trackMat(new THREE.MeshBasicMaterial({ color: 0xffc838, transparent: true, opacity: 0.42, side: THREE.DoubleSide, depthWrite: false, blending: THREE.AdditiveBlending }));

    const flashMats = [stoneMat, darkStone, goldMat];
    const baseEm = flashMats.map((m) => (m.emissive ? m.emissive.getHex() : 0));
    const baseEmI = flashMats.map((m) => (m.emissiveIntensity || 0));

    // Subtle Golden Solar Aura Ring directly on root
    const auraRing = makeMesh(trackGeo(new THREE.RingGeometry(3.2, 4.1, 32)), auraMat, 0, 0.08, 0, root, null, false);
    auraRing.rotation.x = -Math.PI / 2;

    const bodyRoot = new THREE.Group();
    root.add(bodyRoot);

    // Colossal Monolith Legs (y = 0 .. 3.5m)
    const legs = [-1, 1].map((s) => {
      const hip = makeJoint(bodyRoot, s * 1.28, 3.4, 0);
      makeMesh(trackGeo(new THREE.BoxGeometry(1.15, 1.8, 1.25)), stoneMat, 0, -0.9, 0, hip, OUT_MID);
      const knee = makeJoint(hip, 0, -1.8, 0);
      makeMesh(trackGeo(new THREE.BoxGeometry(1.32, 1.65, 1.48)), darkStone, 0, -0.82, 0.08, knee, OUT_MID);
      makeMesh(trackGeo(new THREE.BoxGeometry(1.42, 0.36, 1.95)), goldMat, 0, -1.56, 0.22, knee, OUT_FINE, false);
      return { s, hip, knee };
    });

    // Pelvis + Broad Monolith Torso (y = 3.5 .. 7.5m)
    const torso = makeJoint(bodyRoot, 0, 3.6, 0);
    makeMesh(trackGeo(new THREE.CylinderGeometry(1.65, 1.25, 0.9, 8)), darkStone, 0, 0.45, 0, torso, OUT_MID);
    // Split Left & Right Ruin Chest Pillars framing the Blazing Solar Furnace Core!
    makeMesh(trackGeo(new THREE.BoxGeometry(1.35, 2.75, 1.85)), stoneMat, -1.32, 2.25, 0, torso, OUT_THICK);
    makeMesh(trackGeo(new THREE.BoxGeometry(1.35, 2.75, 1.85)), stoneMat, 1.32, 2.25, 0, torso, OUT_THICK);
    makeMesh(trackGeo(new THREE.BoxGeometry(3.95, 0.72, 1.95)), stoneMat, 0, 3.55, 0, torso, OUT_MID);
    makeMesh(trackGeo(new THREE.BoxGeometry(1.65, 2.35, 0.9)), darkStone, 0, 2.25, -0.58, torso, null, false);

    // Blazing Golden Solar Furnace Core + Gyroscopic Rings
    const solarCore = makeJoint(torso, 0, 2.25, 0.35);
    makeMesh(trackGeo(new THREE.IcosahedronGeometry(0.76, 1)), coreMat, 0, 0, 0, solarCore, null, false);
    const coreRing1 = makeMesh(trackGeo(new THREE.TorusGeometry(1.06, 0.085, 8, 24)), goldMat, 0, 0, 0, solarCore, null, false);
    const coreRing2 = makeMesh(trackGeo(new THREE.TorusGeometry(1.26, 0.065, 8, 24)), haloMat, 0, 0, 0, solarCore, null, false);
    coreRing2.rotation.x = Math.PI / 2;

    // Horned Solar Crown Head (y = 7.7 .. 9.3m!)
    const head = makeJoint(torso, 0, 4.35, 0.12);
    makeMesh(trackGeo(new THREE.OctahedronGeometry(0.78, 0)), stoneMat, 0, 0.35, 0, head, OUT_MID);
    makeMesh(trackGeo(new THREE.BoxGeometry(0.92, 0.24, 0.32)), coreMat, 0, 0.38, 0.58, head, null, false);
    // Sunburst Solar Crown Spikes + Twin Solar Horns
    for (let k = 0; k < 7; k++) {
      const a = -1.2 + (k / 6) * 2.4;
      const ray = makeMesh(trackGeo(new THREE.ConeGeometry(0.14, 1.35 + (k === 3 ? 0.55 : 0), 4)), goldMat, Math.sin(a) * 0.95, 0.95 + Math.cos(a) * 0.45, -0.1, head, null, false);
      ray.rotation.z = -a * 0.85;
    }

    // 4 Articulated Floating Rune-Plated Arms (2 Lower Colossal + 2 Upper Ethereal Floating!)
    const arms = [];
    // Lower arms (0, 1)
    [-1, 1].forEach((s) => {
      const sh = makeJoint(torso, s * 2.65, 3.1, 0.1);
      makeMesh(trackGeo(new THREE.BoxGeometry(1.15, 1.15, 1.25)), goldMat, 0, 0, 0, sh, OUT_MID);
      const el = makeJoint(sh, s * 0.35, -1.65, 0.25);
      makeMesh(trackGeo(new THREE.BoxGeometry(1.25, 2.05, 1.35)), stoneMat, 0, -0.95, 0, el, OUT_MID);
      makeMesh(trackGeo(new THREE.BoxGeometry(1.42, 0.55, 1.48)), goldMat, 0, -1.95, 0, el, OUT_FINE, false);
      arms.push({ s, upper: false, sh, el });
    });
    // Upper floating rune arms (2, 3)
    [-1, 1].forEach((s) => {
      const sh = makeJoint(torso, s * 3.45, 4.45, -0.65);
      makeMesh(trackGeo(new THREE.OctahedronGeometry(0.55, 0)), coreMat, 0, 0, 0, sh, null, false);
      const el = makeJoint(sh, s * 0.45, -1.25, 0.55);
      makeMesh(trackGeo(new THREE.BoxGeometry(0.88, 2.1, 0.92)), stoneMat, 0, -0.85, 0, el, OUT_THIN, false);
      makeMesh(trackGeo(new THREE.ConeGeometry(0.56, 1.15, 4)), goldMat, 0, -2.25, 0, el, null, false).rotation.x = Math.PI;
      arms.push({ s, upper: true, sh, el });
    });

    // 4 Orbiting Monolithic Shield Plates
    const shieldOrbit = makeJoint(torso, 0, 1.85, 0);
    const shields = [];
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * Math.PI * 2;
      const sg = makeJoint(shieldOrbit, Math.cos(a) * 3.55, 0, Math.sin(a) * 3.55);
      sg.rotation.y = -a + Math.PI / 2;
      makeMesh(trackGeo(new THREE.BoxGeometry(1.45, 2.35, 0.28)), stoneMat, 0, 0, 0, sg, OUT_THIN, false);
      makeMesh(trackGeo(new THREE.BoxGeometry(1.56, 0.24, 0.34)), goldMat, 0, 1.05, 0, sg, null, false);
      makeMesh(trackGeo(new THREE.BoxGeometry(1.56, 0.24, 0.34)), goldMat, 0, -1.05, 0, sg, null, false);
      shields.push(sg);
    }

    return {
      root, bodyRoot, auraRing, legs, torso, head, solarCore, coreRing1, coreRing2, arms, shieldOrbit, shields,
      stoneMat, coreMat, goldMat, haloMat, flashMats, baseEm, baseEmI
    };
  }

  // 4. Procedural fallback until the local Dragon Nemesis mesh is ready.
  function buildIgnisRig() {
    const root = new THREE.Group();
    const magmaArmor = toon(0xffffff, {
      map: textures.ignisMagmaMap,
      bumpMap: textures.ignisMagmaBump,
      bumpScale: 0.2,
      emissive: 0xff4c12,
      emissiveMap: textures.ignisEmissiveMap,
      emissiveIntensity: 1.15
    });
    const obsidianMat = toon(0x1e1420, { emissive: 0x3b0b04, emissiveIntensity: 0.22 });
    const lavaGlowMat = trackMat(new THREE.MeshBasicMaterial({ color: 0xff8a1e }));
    const whiteLavaMat = trackMat(new THREE.MeshBasicMaterial({ color: 0xfff2a6 }));
    const wingFlameMat = trackMat(new THREE.MeshBasicMaterial({ color: 0xff5a18, transparent: true, opacity: 0.84, side: THREE.DoubleSide, depthWrite: false, blending: THREE.AdditiveBlending }));

    const flashMats = [magmaArmor, obsidianMat];
    const baseEm = flashMats.map((m) => (m.emissive ? m.emissive.getHex() : 0));
    const baseEmI = flashMats.map((m) => (m.emissiveIntensity || 0));

    // Clawed Volcanic Legs
    const legs = [-1, 1].map((s) => {
      const hip = makeJoint(root, s * 0.78, 2.35, 0);
      makeMesh(trackGeo(new THREE.CylinderGeometry(0.48, 0.38, 1.25, 8)), magmaArmor, 0, -0.58, 0, hip, OUT_MID);
      const knee = makeJoint(hip, 0, -1.18, 0.14);
      makeMesh(trackGeo(new THREE.CylinderGeometry(0.40, 0.28, 1.2, 8)), obsidianMat, 0, -0.58, -0.1, knee, OUT_MID);
      makeMesh(trackGeo(new THREE.BoxGeometry(0.58, 0.32, 0.92)), obsidianMat, 0, -1.16, 0.14, knee, OUT_FINE, false);
      return { s, hip, knee };
    });

    // Broad Demonic Volcanic Torso
    const torso = makeJoint(root, 0, 2.5, 0);
    makeMesh(trackGeo(new THREE.CylinderGeometry(1.38, 0.86, 2.35, 10)), magmaArmor, 0, 1.22, 0, torso, OUT_THICK);
    // Glowing Furnace Chest Core
    makeMesh(trackGeo(new THREE.OctahedronGeometry(0.55, 0)), lavaGlowMat, 0, 1.48, 0.96, torso, null, false).scale.set(1.1, 1.3, 0.55);

    // Horned Demon Lord Head
    const head = makeJoint(torso, 0, 2.55, 0.15);
    makeMesh(trackGeo(new THREE.BoxGeometry(0.95, 1.05, 1.05)), obsidianMat, 0, 0.52, 0, head, OUT_MID);
    // Blazing Hellfire Eyes & Jaw Glow
    [-1, 1].forEach((s) => {
      makeMesh(trackGeo(new THREE.BoxGeometry(0.28, 0.12, 0.12)), whiteLavaMat, s * 0.24, 0.62, 0.52, head, null, false);
      // Sweeping Colossal Demon Horns
      const h1 = makeMesh(trackGeo(new THREE.ConeGeometry(0.22, 1.75, 6)), obsidianMat, s * 0.56, 1.18, -0.05, head, OUT_FINE, false);
      h1.rotation.set(0.25, 0, -s * 0.68);
      const h2 = makeMesh(trackGeo(new THREE.ConeGeometry(0.14, 1.25, 6)), lavaGlowMat, s * 1.12, 1.82, 0.28, head, null, false);
      h2.rotation.set(0.55, 0, -s * 0.22);
    });
    makeMesh(trackGeo(new THREE.BoxGeometry(0.55, 0.16, 0.12)), lavaGlowMat, 0, 0.26, 0.52, head, null, false);

    // Articulated Blazing Magma Wings (~10.5m span!)
    const wings = [-1, 1].map((s) => {
      const sh = makeJoint(torso, s * 0.88, 2.05, -0.68);
      makeMesh(trackGeo(new THREE.CylinderGeometry(0.14, 0.18, 2.8, 7)), obsidianMat, s * 1.2, 0.85, -0.45, sh, OUT_FINE, false).rotation.z = -s * 0.95;
      const el = makeJoint(sh, s * 2.25, 1.55, -0.82);
      makeMesh(trackGeo(new THREE.CylinderGeometry(0.08, 0.14, 3.2, 7)), obsidianMat, s * 1.4, -0.25, -0.3, el, null, false).rotation.z = -s * 1.72;
      const memGeo = makeWingMembraneGeo([
        [0, 0, 0], [s * 1.6, 0.45, -0.2], [s * 3.2, -0.35, -0.5],
        [0, -1.65, 0.15], [s * 1.4, -1.85, -0.15], [s * 2.6, -2.55, -0.35]
      ], 2, 3);
      makeMesh(memGeo, wingFlameMat, 0, 0, 0, el, null, false);
      const innerMem = makeWingMembraneGeo([
        [0, 0, 0], [s * 1.2, 0.9, -0.3], [s * 2.25, 1.55, -0.82],
        [0, -1.6, 0.1], [s * 1.0, -1.35, -0.2], [s * 2.1, -0.55, -0.65]
      ], 2, 3);
      makeMesh(innerMem, wingFlameMat, 0, 0, 0, sh, null, false);
      return { s, sh, el };
    });

    // Left Clawed Arm
    const lSh = makeJoint(torso, -1.68, 2.02, 0);
    makeMesh(trackGeo(new THREE.ConeGeometry(0.68, 1.15, 6)), magmaArmor, -0.18, 0.25, 0, lSh, OUT_MID).rotation.z = 0.45;
    makeMesh(trackGeo(new THREE.CylinderGeometry(0.32, 0.26, 1.3, 8)), obsidianMat, 0, -0.65, 0, lSh, OUT_THIN);
    const lEl = makeJoint(lSh, 0, -1.25, 0);
    makeMesh(trackGeo(new THREE.CylinderGeometry(0.30, 0.24, 1.28, 8)), magmaArmor, 0, -0.62, 0, lEl, OUT_THIN);

    // Right Arm + Colossal 6m Molten Greatsword!
    const rSh = makeJoint(torso, 1.68, 2.02, 0);
    makeMesh(trackGeo(new THREE.ConeGeometry(0.68, 1.15, 6)), magmaArmor, 0.18, 0.25, 0, rSh, OUT_MID).rotation.z = -0.45;
    makeMesh(trackGeo(new THREE.CylinderGeometry(0.32, 0.26, 1.3, 8)), obsidianMat, 0, -0.65, 0, rSh, OUT_THIN);
    const rEl = makeJoint(rSh, 0, -1.25, 0);
    makeMesh(trackGeo(new THREE.CylinderGeometry(0.30, 0.24, 1.28, 8)), magmaArmor, 0, -0.62, 0, rEl, OUT_THIN);
    const rWr = makeJoint(rEl, 0, -1.25, 0);

    const sword = new THREE.Group();
    makeMesh(trackGeo(new THREE.CylinderGeometry(0.12, 0.14, 1.35, 8)), obsidianMat, 0, 0, -0.58, sword, OUT_FINE, false).rotation.x = Math.PI / 2;
    makeMesh(trackGeo(new THREE.BoxGeometry(1.38, 0.26, 0.28)), magmaArmor, 0, 0, 0.14, sword, OUT_FINE, false);
    // Broad serrated volcanic greatsword blade (5.6m blade + 0.6m hilt = 6.2m!)
    makeMesh(trackGeo(new THREE.BoxGeometry(0.18, 0.72, 4.9)), obsidianMat, 0, 0, 2.65, sword, OUT_THIN, false);
    makeMesh(trackGeo(new THREE.ConeGeometry(0.42, 1.15, 4)), lavaGlowMat, 0, 0, 5.45, sword, null, false).rotation.x = Math.PI / 2;
    makeMesh(trackGeo(new THREE.BoxGeometry(0.22, 0.26, 4.75)), whiteLavaMat, 0, 0, 2.65, sword, null, false);
    rWr.add(sword);

    const wrapper = new THREE.Group();
    wrapper.add(root);
    return {
      root: wrapper, bodyRoot: root, legs, torso, head, wings, lSh, lEl, rSh, rEl, rWr, sword,
      magmaArmor, lavaGlowMat, wingFlameMat, flashMats, baseEm, baseEmI
    };
  }

  // 5. AETHERION — Colossal 26m Abyssal Void Dragon Emperor (Double-Tiered Galaxy Wings + Triple Crown + 3 Orbiting Halos!)
  function buildAetherionRig() {
    const root = new THREE.Group();
    const scaleMat = toon(0xffffff, {
      map: textures.aetherionScaleMap,
      bumpMap: textures.aetherionScaleBump,
      bumpScale: 0.18,
      emissive: 0x3b106e,
      emissiveIntensity: 0.45
    });
    const goldMat = toon(0xffcf5e, { emissive: 0x9c5a08, emissiveIntensity: 0.58 });
    const wingMat = trackMat(new THREE.MeshBasicMaterial({
      map: textures.aetherionWingMap,
      color: 0xffffff,
      transparent: true,
      opacity: 0.92,
      side: THREE.DoubleSide,
      depthWrite: false
    }));
    const plasmaMat = trackMat(new THREE.MeshBasicMaterial({ color: 0xe688ff }));
    const haloMat = trackMat(new THREE.MeshBasicMaterial({ color: 0xffd25a, transparent: true, opacity: 0.88, side: THREE.DoubleSide, depthWrite: false, blending: THREE.AdditiveBlending }));
    const vortexMat = trackMat(new THREE.MeshBasicMaterial({ color: 0xa032ff, transparent: true, opacity: 0.0, side: THREE.DoubleSide, depthWrite: false, blending: THREE.AdditiveBlending }));

    const flashMats = [scaleMat, goldMat];
    const baseEm = flashMats.map((m) => (m.emissive ? m.emissive.getHex() : 0));
    const baseEmI = flashMats.map((m) => (m.emissiveIntensity || 0));

    // Gravity Vortex Ground Singularity Ring (only visible during Gravity Supernova!)
    const vortexRing = makeMesh(trackGeo(new THREE.RingGeometry(1.5, 11.5, 36)), vortexMat, 0, 0.12, 0, root, null, false);
    vortexRing.rotation.x = -Math.PI / 2;

    const body = makeJoint(root, 0, 3.6, 0);
    // Muscular Dragon Chest & Waist (~7.6m core torso)
    const chestGeo = trackGeo(new THREE.CylinderGeometry(1.85, 2.25, 4.4, 12));
    chestGeo.rotateX(Math.PI / 2); sanitizeGeometry(THREE, chestGeo);
    makeMesh(chestGeo, scaleMat, 0, 0.1, 1.0, body, OUT_THICK);
    const waistGeo = trackGeo(new THREE.CylinderGeometry(1.45, 1.85, 3.4, 10));
    waistGeo.rotateX(Math.PI / 2); sanitizeGeometry(THREE, waistGeo);
    makeMesh(waistGeo, scaleMat, 0, -0.08, -2.5, body, OUT_MID);

    // Cosmic Plasma Chest Core
    const chestCore = makeMesh(trackGeo(new THREE.IcosahedronGeometry(1.12, 1)), plasmaMat, 0, -0.25, 2.65, body, null, false);

    // 3 Orbiting Golden-Crimson Celestial Halo Rings behind shoulders/crown
    const haloGroup = makeJoint(body, 0, 2.6, 0.6);
    const halos = [3.2, 4.35, 5.45].map((rad, idx) => {
      const h = makeMesh(trackGeo(new THREE.TorusGeometry(rad, 0.095 - idx * 0.015, 8, 36)), haloMat, 0, 0, 0, haloGroup, null, false);
      h.rotation.set(idx * 0.24, idx * 0.4, 0);
      return h;
    });

    // Double-Tiered Galaxy-Veined Arched Wings!
    const upperWings = [-1, 1].map((s) => {
      const sh = makeJoint(body, s * 1.75, 1.1, 1.2);
      makeMesh(trackGeo(new THREE.CylinderGeometry(0.22, 0.30, 5.4, 8)), goldMat, s * 2.4, 1.8, -0.4, sh, OUT_FINE, false).rotation.z = -s * 0.92;
      const el = makeJoint(sh, s * 4.5, 3.4, -0.8);
      makeMesh(trackGeo(new THREE.CylinderGeometry(0.14, 0.22, 7.6, 8)), goldMat, s * 3.6, -0.4, -0.8, el, null, false).rotation.z = -s * 1.68;
      const innerGeo = makeWingMembraneGeo([
        [0, 0, 0], [s * 2.3, 1.7, -0.4], [s * 4.5, 3.4, -0.8],
        [0, -2.4, -2.2], [s * 2.0, -1.2, -3.2], [s * 4.1, 0.1, -3.8]
      ], 2, 3);
      makeMesh(innerGeo, wingMat, 0, 0, 0, sh, null, false);
      const outerGeo = makeWingMembraneGeo([
        [0, 0, 0], [s * 3.8, 0.2, -0.6], [s * 7.4, -0.8, -1.6],
        [0, -3.2, -3.0], [s * 3.4, -2.9, -4.4], [s * 6.5, -3.6, -4.9]
      ], 2, 3);
      makeMesh(outerGeo, wingMat, 0, 0, 0, el, null, false);
      return { s, sh, el };
    });

    const lowerWings = [-1, 1].map((s) => {
      const sh = makeJoint(body, s * 1.55, 0.35, -1.2);
      const lowGeo = makeWingMembraneGeo([
        [0, 0, 0], [s * 3.2, 0.85, -1.2], [s * 6.4, 0.1, -2.6],
        [0, -1.4, -2.0], [s * 2.8, -1.5, -3.4], [s * 5.2, -2.1, -4.5]
      ], 2, 3);
      makeMesh(lowGeo, wingMat, 0, 0, 0, sh, null, false);
      return { s, sh };
    });

    // 4-Segment Articulated Neck + Triple-Horned Imperial Dragon Crown Head
    const neckSegs = [];
    let np = body;
    for (let i = 0; i < 4; i++) {
      const seg = makeJoint(np, 0, i === 0 ? 0.65 : 0.28, i === 0 ? 3.1 : 1.18);
      const rN = 1.28 - i * 0.14;
      const ng = trackGeo(new THREE.CylinderGeometry(rN * 0.88, rN, 1.38, 10));
      ng.rotateX(Math.PI / 2); sanitizeGeometry(THREE, ng);
      makeMesh(ng, scaleMat, 0, 0, 0.62, seg, OUT_MID, i < 2);
      makeMesh(trackGeo(new THREE.ConeGeometry(0.18, 0.85, 4)), goldMat, 0, rN + 0.28, 0.58, seg, null, false).rotation.x = -0.35;
      neckSegs.push(seg);
      np = seg;
    }

    const head = makeJoint(neckSegs[3], 0, 0.18, 1.18);
    makeMesh(trackGeo(new THREE.BoxGeometry(1.75, 1.18, 2.45)), scaleMat, 0, 0.26, 1.05, head, OUT_MID);
    makeMesh(trackGeo(new THREE.ConeGeometry(0.88, 1.75, 6)), scaleMat, 0, 0.20, 2.65, head, OUT_THIN, false).rotation.x = Math.PI / 2;
    // Triple-Horned Imperial Dragon Crown!
    const cHorn = makeMesh(trackGeo(new THREE.ConeGeometry(0.28, 3.1, 6)), goldMat, 0, 1.55, -0.35, head, OUT_FINE, false);
    cHorn.rotation.x = -0.58;
    [-1, 1].forEach((s) => {
      const oHorn = makeMesh(trackGeo(new THREE.ConeGeometry(0.24, 3.4, 6)), goldMat, s * 0.78, 1.38, -0.45, head, OUT_FINE, false);
      oHorn.rotation.set(-0.68, s * 0.18, -s * 0.36);
      makeMesh(trackGeo(new THREE.SphereGeometry(0.22, 8, 6)), haloMat, s * 0.82, 0.48, 1.48, head, null, false);
    });
    const jaw = makeJoint(head, 0, -0.25, 0.35);
    makeMesh(trackGeo(new THREE.BoxGeometry(1.38, 0.42, 2.25)), scaleMat, 0, -0.18, 1.15, jaw, OUT_FINE, false);
    const throatGlow = makeMesh(trackGeo(new THREE.SphereGeometry(0.82, 10, 8)), plasmaMat, 0, 0.08, 1.55, head, null, false);
    throatGlow.visible = false;

    // 4 Muscular Dragon Limbs
    const limbs = [];
    [[1, 1], [-1, 1], [1, -1], [-1, -1]].forEach(([s, f]) => {
      const hip = makeJoint(body, s * 1.55, -0.75, f > 0 ? 1.85 : -2.25);
      makeMesh(trackGeo(new THREE.CylinderGeometry(0.42, 0.32, 1.6, 8)), scaleMat, 0, -0.75, 0, hip, OUT_THIN, false);
      const knee = makeJoint(hip, 0, -1.45, 0);
      makeMesh(trackGeo(new THREE.CylinderGeometry(0.32, 0.24, 1.45, 8)), goldMat, 0, -0.7, 0, knee, null, false);
      limbs.push({ s, front: f > 0, hip, knee });
    });

    // 7-Segment Articulated Cosmic Tail (~11.5m!) -> Total length ~26m!
    const tailSegs = [];
    let tp = body;
    for (let i = 0; i < 7; i++) {
      const rT = Math.max(0.22, 1.25 - i * 0.15);
      const seg = makeJoint(tp, 0, -0.05, i === 0 ? -3.9 : -1.55);
      const tg = trackGeo(new THREE.CylinderGeometry(rT * 0.84, rT, 1.72, 8));
      tg.rotateX(Math.PI / 2); sanitizeGeometry(THREE, tg);
      makeMesh(tg, scaleMat, 0, 0, -0.78, seg, OUT_THIN, false);
      makeMesh(trackGeo(new THREE.ConeGeometry(0.14, 0.72, 4)), goldMat, 0, rT + 0.24, -0.75, seg, null, false).rotation.x = -0.45;
      if (i === 6) {
        // Radiant Void-Halberd Tail Spear
        const spear = makeMesh(trackGeo(new THREE.OctahedronGeometry(0.75, 0)), plasmaMat, 0, 0, -2.0, seg, null, false);
        spear.scale.set(0.45, 0.85, 2.3);
      }
      tailSegs.push(seg);
      tp = seg;
    }

    return {
      root, body, chestCore, haloGroup, halos, upperWings, lowerWings,
      neckSegs, head, jaw, throatGlow, limbs, tailSegs, vortexRing, vortexMat,
      scaleMat, goldMat, wingMat, plasmaMat, haloMat, flashMats, baseEm, baseEmI
    };
  }

  function buildRigForId(id) {
    if (id === 'kurogane') return buildKuroganeRig();
    if (id === 'leviathan') return buildLeviathanRig();
    if (id === 'titan') return buildTitanRig();
    if (id === 'ignis') return buildIgnisRig();
    return buildAetherionRig();
  }

  /* ===== DEDICATED RAID BOSS HUD (ZERO-THRASH DOM INJECTION) ===== */
  const hud = {
    injected: false,
    styleEl: null,
    rootEl: null,
    starsEl: null,
    nameEl: null,
    titleEl: null,
    phaseEl: null,
    hpTextEl: null,
    hpFillEl: null,
    hpGhostEl: null,
    ticksEl: null,
    stagFillEl: null,
    stagTextEl: null,
    warnEl: null,
    ghostPct: 100,
    lastBossId: '',
    lastVisible: false,
    lastName: '',
    lastTitle: '',
    lastStars: '',
    lastPhaseText: '',
    lastPhaseCls: '',
    lastHpText: '',
    lastHpW: '',
    lastGhostW: '',
    lastStagW: '',
    lastStagText: '',
    lastStagBreak: false,
    lastWarn: ''
  };

  function injectHud() {
    if (hud.injected || typeof document === 'undefined' || !document.head || !document.body) return;
    hud.injected = true;

    const css = document.createElement('style');
    css.id = 'awRaidBossCss';
    css.textContent = `
#awRaidBossHud{position:fixed;left:50%;top:12px;transform:translateX(-50%);width:min(500px,calc(100vw - 560px));z-index:16;pointer-events:none;display:none;font-family:'Segoe UI',Tahoma,sans-serif;user-select:none}
#awRaidBossHud.show{display:block}
.awrb-head{display:flex;justify-content:space-between;align-items:flex-end;gap:8px;padding:0 4px 4px}
.awrb-left{display:flex;flex-direction:column;gap:2px;min-width:0;flex:1}
.awrb-topline{display:flex;align-items:center;gap:6px;flex-wrap:nowrap;min-width:0}
.awrb-stars{font-size:11px;letter-spacing:.04em;color:#ffe27a;text-shadow:0 2px 0 #101026,0 0 10px rgba(255,214,92,.85);white-space:nowrap;flex-shrink:0}
.awrb-name{font-size:13.5px;font-weight:900;letter-spacing:.1em;color:#fff6d6;text-shadow:0 2px 0 #101026,0 0 14px rgba(255,80,100,.85);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.awrb-sub{font-size:10.5px;letter-spacing:.12em;color:#dcd6ff;opacity:.92;text-shadow:0 2px 0 #101026;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.awrb-right{display:flex;flex-direction:column;align-items:flex-end;gap:3px;flex-shrink:0}
.awrb-phase{padding:2px 8px;border-radius:10px;border:1.5px solid #ffd77a;background:rgba(28,14,48,.88);font-size:9.5px;font-weight:800;letter-spacing:.12em;color:#ffe699;text-shadow:0 1px 2px #000;box-shadow:0 2px 0 #101026;white-space:nowrap}
.awrb-phase.p2{border-color:#ff6b54;background:rgba(76,14,24,.92);color:#ffd2b8;box-shadow:0 2px 0 #101026,0 0 12px rgba(255,72,56,.65)}
.awrb-phase.p3{border-color:#ff4ad8;background:rgba(68,8,72,.95);color:#fff0a8;animation:awrbPulse .7s infinite alternate;box-shadow:0 2px 0 #101026,0 0 16px rgba(255,64,200,.85)}
.awrb-hptxt{font-size:11.5px;font-weight:800;letter-spacing:.06em;color:#ffeaad;text-shadow:0 2px 0 #101026;white-space:nowrap}
.awrb-hptrack{position:relative;height:18px;border:2px solid #ffd77a;border-radius:11px;background:rgba(12,10,28,.88);overflow:hidden;box-shadow:0 4px 0 #101026,0 0 22px rgba(255,64,82,.45)}
.awrb-ghost{position:absolute;left:0;top:0;bottom:0;width:100%;background:rgba(255,244,205,.72);transition:width .08s linear}
.awrb-hpfill{position:absolute;left:0;top:0;bottom:0;width:100%;border-radius:9px;box-shadow:inset 0 2px 6px rgba(255,255,255,.42)}
.awrb-ticks{position:absolute;inset:0;pointer-events:none}
.awrb-tick{position:absolute;top:0;bottom:0;width:2px;background:rgba(255,250,210,.78);box-shadow:0 0 4px #000}
.awrb-stagwrap{display:flex;align-items:center;gap:8px;margin-top:4px;padding:0 4px}
.awrb-stagtrack{position:relative;flex:1;height:8px;border:1.5px solid rgba(255,218,120,.85);border-radius:6px;background:rgba(14,14,32,.84);overflow:hidden;box-shadow:0 2px 0 #101026}
.awrb-stagfill{position:absolute;left:0;top:0;bottom:0;width:0;background:linear-gradient(90deg,#f59e0b 0%,#ffd84d 60%,#fff8c2 100%);transition:width .08s}
.awrb-stagtrack.broken{border-color:#fff;box-shadow:0 0 14px rgba(255,224,96,.95)}
.awrb-stagtrack.broken .awrb-stagfill{background:linear-gradient(90deg,#fff6a8,#ffd038,#fff)}
.awrb-stagtxt{font-size:10px;font-weight:800;letter-spacing:.12em;color:#ffe28a;text-shadow:0 1.5px 0 #101026;white-space:nowrap}
.awrb-warn{margin:6px auto 0;width:fit-content;padding:3px 14px;border:2px solid #ff4a68;border-radius:16px;background:rgba(72,8,20,.88);color:#fff2cc;font-size:11.5px;font-weight:900;letter-spacing:.14em;text-shadow:0 2px 0 #18040a;box-shadow:0 3px 0 #18040a,0 0 18px rgba(255,54,84,.78);opacity:0;transform:scale(.94);transition:opacity .14s,transform .14s;white-space:nowrap}
.awrb-warn.show{opacity:1;transform:scale(1);animation:awrbPulse .42s infinite alternate}
@keyframes awrbPulse{from{filter:brightness(1)}to{filter:brightness(1.32)}}
`;
    document.head.appendChild(css);
    hud.styleEl = css;

    const root = document.createElement('div');
    root.id = 'awRaidBossHud';
    root.innerHTML = `
      <div class="awrb-head">
        <div class="awrb-left">
          <div class="awrb-topline"><span class="awrb-stars"></span><span class="awrb-name"></span></div>
          <div class="awrb-sub"></div>
        </div>
        <div class="awrb-right">
          <span class="awrb-phase">GIAI ĐOẠN I</span>
          <span class="awrb-hptxt">0 / 0</span>
        </div>
      </div>
      <div class="awrb-hptrack">
        <div class="awrb-ghost"></div>
        <div class="awrb-hpfill"></div>
        <div class="awrb-ticks"></div>
      </div>
      <div class="awrb-stagwrap">
        <div class="awrb-stagtrack"><div class="awrb-stagfill"></div></div>
        <span class="awrb-stagtxt">PHÁ GIÁP 0%</span>
      </div>
      <div class="awrb-warn"></div>
    `;
    document.body.appendChild(root);
    hud.rootEl = root;
    hud.starsEl = root.querySelector('.awrb-stars');
    hud.nameEl = root.querySelector('.awrb-name');
    hud.titleEl = root.querySelector('.awrb-sub');
    hud.phaseEl = root.querySelector('.awrb-phase');
    hud.hpTextEl = root.querySelector('.awrb-hptxt');
    hud.hpFillEl = root.querySelector('.awrb-hpfill');
    hud.hpGhostEl = root.querySelector('.awrb-ghost');
    hud.ticksEl = root.querySelector('.awrb-ticks');
    hud.stagTrackEl = root.querySelector('.awrb-stagtrack');
    hud.stagFillEl = root.querySelector('.awrb-stagfill');
    hud.stagTextEl = root.querySelector('.awrb-stagtxt');
    hud.warnEl = root.querySelector('.awrb-warn');
  }

  function updateHud(activeBoss, dt) {
    if (!hud.injected || !hud.rootEl) return;
    const show = !!(activeBoss && G.run !== false);
    if (show !== hud.lastVisible) {
      hud.lastVisible = show;
      hud.rootEl.classList.toggle('show', show);
    }
    if (!show) return;

    const b = activeBoss;
    const hpPct = clamp((b.hp / b.maxHp) * 100, 0, 100);
    if (hud.lastBossId !== b.id) {
      hud.lastBossId = b.id;
      hud.ghostPct = hpPct;
      hud.hpFillEl.style.background = b.def.barGradient;
      // Render phase tick markers once per boss switch
      let ticksHtml = '';
      for (const th of b.def.phaseThresholds) {
        ticksHtml += `<div class="awrb-tick" style="left:${(th * 100).toFixed(1)}%"></div>`;
      }
      hud.ticksEl.innerHTML = ticksHtml;
    }
    hud.ghostPct = hpPct < hud.ghostPct ? Math.max(hpPct, hud.ghostPct - dt * 24) : hpPct;

    if (hud.lastStars !== b.starText) { hud.lastStars = b.starText; hud.starsEl.textContent = b.starText; }
    if (hud.lastName !== b.name) { hud.lastName = b.name; hud.nameEl.textContent = b.name; }
    const subTxt = `${b.title} · ${b.def.location}`;
    if (hud.lastTitle !== subTxt) { hud.lastTitle = subTxt; hud.titleEl.textContent = subTxt; }

    const phaseTxt = b.phase === 3 ? 'GIAI ĐOẠN III · TUYỆT MỆNH'
      : b.phase === 2 ? 'GIAI ĐOẠN II · CUỒNG NỘ'
      : 'GIAI ĐOẠN I';
    const phaseCls = b.phase === 3 ? 'awrb-phase p3' : b.phase === 2 ? 'awrb-phase p2' : 'awrb-phase';
    if (hud.lastPhaseText !== phaseTxt) { hud.lastPhaseText = phaseTxt; hud.phaseEl.textContent = phaseTxt; }
    if (hud.lastPhaseCls !== phaseCls) { hud.lastPhaseCls = phaseCls; hud.phaseEl.className = phaseCls; }

    const hpTxt = `${Math.ceil(b.hp)} / ${b.maxHp}`;
    if (hud.lastHpText !== hpTxt) { hud.lastHpText = hpTxt; hud.hpTextEl.textContent = hpTxt; }
    const hpW = hpPct.toFixed(2) + '%';
    if (hud.lastHpW !== hpW) { hud.lastHpW = hpW; hud.hpFillEl.style.width = hpW; }
    const ghW = hud.ghostPct.toFixed(2) + '%';
    if (hud.lastGhostW !== ghW) { hud.lastGhostW = ghW; hud.hpGhostEl.style.width = ghW; }

    const broken = b.staggeredT > 0;
    const stagPct = broken ? clamp((b.staggeredT / 3.5) * 100, 0, 100) : clamp((b.stagger / b.staggerMax) * 100, 0, 100);
    const stagW = stagPct.toFixed(1) + '%';
    const stagTxt = broken
      ? `💥 CHOÁNG ${b.staggeredT.toFixed(1)}s · x1.6 SÁT THƯƠNG!`
      : `PHÁ GIÁP ${Math.round(stagPct)}%`;
    if (hud.lastStagW !== stagW) { hud.lastStagW = stagW; hud.stagFillEl.style.width = stagW; }
    if (hud.lastStagText !== stagTxt) { hud.lastStagText = stagTxt; hud.stagTextEl.textContent = stagTxt; }
    if (hud.lastStagBreak !== broken) { hud.lastStagBreak = broken; hud.stagTrackEl.classList.toggle('broken', broken); }

    const warn = b.castWarning || '';
    if (hud.lastWarn !== warn) {
      hud.lastWarn = warn;
      hud.warnEl.textContent = warn;
      hud.warnEl.classList.toggle('show', warn.length > 0);
    }
  }

  /* ===== BOSS INSTANCE CREATION & STATE MACHINE ===== */
  const bosses = [];
  let initialized = false;
  let disposed = false;
  let perfectDodgeCd = 0;
  let lastActiveArenaId = null;

  async function loadSeaKing(b) {
    let asset;
    try {
      ({scene:asset}=await new ctx.GLTFLoader().loadAsync(SEA_KING_URL));
      if(disposed){disposeSeaKingAsset(asset);return false;}
      const r=b.rig;
      const king=createSeaKing(THREE,asset,b);
      r.seaKing=king;
      r.bodyRoot.removeFromParent();
      const compact = SEA_KING_HEIGHT <= 4.0;
      r.auraRing.scale.setScalar(compact ? 0.34 : 1.25);
      r.flashMats=king.materials || [];
      r.baseEm=r.flashMats.map(m=>m.emissive ? m.emissive.getHex() : 0);
      r.baseEmI=r.flashMats.map(m=>m.emissiveIntensity || 0);
      b.hitHeight=SEA_KING_HEIGHT;
      b.hitRadius=compact ? 1.05 : 4.5;
      return true;
    } catch(error) {
      if(asset)disposeSeaKingAsset(asset);
      console.warn('Không nạp được Hải Long Vương, dùng mô hình dự phòng.',error);
      return false;
    }
  }

  async function loadSonarTitan(b) {
    let asset;
    try {
      ({ scene: asset } = await new ctx.GLTFLoader().loadAsync(SONAR_TITAN_URL));
      if (disposed) { disposeSonarTitanAsset(asset); return false; }
      const r = b.rig;
      const titan = createSonarTitan(THREE, asset, b, { renderer: ctx.renderer || null });
      r.sonarTitan = titan;
      r.bodyRoot.removeFromParent();
      r.flashMats = [];
      r.baseEm = [];
      r.baseEmI = [];
      b.hitHeight = SONAR_TITAN_HEIGHT;
      b.hitRadius = 3.8;
      return true;
    } catch (error) {
      if (asset) disposeSonarTitanAsset(asset);
      console.warn('Không nạp được Cự Thần Thái Cổ (Sonar Titan), dùng mô hình dự phòng.', error);
      return false;
    }
  }

  async function loadShadowflameSamurai(b) {
    let asset;
    try {
      ({ scene: asset } = await new ctx.GLTFLoader().loadAsync(KUROGANE_URL));
      if (disposed) { disposeKuroganeAsset(asset); return false; }
      const r = b.rig;
      const kurogane = createKurogane(THREE, asset, b, { renderer: ctx.renderer || null });
      r.kurogane = kurogane;
      r.bodyRoot.removeFromParent();
      r.auraRing.scale.setScalar(1.15);
      r.flashMats = [];
      r.baseEm = [];
      r.baseEmI = [];
      b.hitHeight = KUROGANE_HEIGHT;
      b.hitRadius = 2.55;
      return true;
    } catch (error) {
      if (asset) disposeKuroganeAsset(asset);
      console.warn('Không nạp được Kiếm Thánh Hắc Ám (Kurogane), dùng mô hình dự phòng.', error);
      return false;
    }
  }

  async function loadAldrich(b) {
    let asset;
    try {
      ({ scene: asset } = await new ctx.GLTFLoader().loadAsync(ALDRICH_URL));
      if (disposed) { disposeAldrichAsset(asset); return false; }
      const r = b.rig;
      const aldrich = createAldrich(THREE, asset, b, { renderer: ctx.renderer || null });
      r.aldrich = aldrich;
      r.body.removeFromParent();
      r.flashMats = [];
      r.baseEm = [];
      r.baseEmI = [];
      b.hitHeight = ALDRICH_HEIGHT;
      b.hitRadius = 4.4;
      return true;
    } catch (error) {
      if (asset) disposeAldrichAsset(asset);
      console.warn('Không nạp được Cổ Long Vực Thẳm · Aetherion (Aldrich), dùng mô hình dự phòng.', error);
      return false;
    }
  }

  async function loadNemesis(b) {
    let asset;
    try {
      ({scene:asset}=await new ctx.GLTFLoader().loadAsync(NEMESIS_URL));
      if(disposed){disposeNemesisAsset(asset);return false;}
      const r=b.rig;
      r.nemesis=createNemesis(THREE,asset,b);
      r.bodyRoot.removeFromParent();
      r.flashMats=[];
      r.baseEm=[];
      r.baseEmI=[];
      b.hitHeight=NEMESIS_HEIGHT;
      b.hitRadius=3.5;
      return true;
    } catch(error) {
      if(asset)disposeNemesisAsset(asset);
      console.warn('Không nạp được Dragon Nemesis, dùng mô hình dự phòng.',error);
      return false;
    }
  }

  function resetBossLoco(b) {
    const cfg = BOSS_LOCO_CFG[b.id] || BOSS_LOCO_CFG.leviathan;
    b.vx = 0;
    b.vz = 0;
    b.vy = 0;
    b.vxAcc = 0;
    b.vzAcc = 0;
    b.groundYVel = 0;
    b.moveSpeed = 0;
    b.maxSpeed = cfg.maxSpeed;
    b.speedNorm = 0;
    b.vFwd = 0;
    b.vRight = 0;
    b.yawVel = 0;
    b.turnRate = 0;
    b.turnLead = 0;
    b.strafeDir = b.strafeDir < 0 ? -1 : 1;
    b.strafeTimer = 3.5 + (b.biome % 3) * 0.85;
    b.lungeFactor = 0;
    b.airborne = 0;
    b.leapProgress = 0;
    b.castCharge = 0;
    b.blinkSlideT = 0;
    if (b.visPos) b.visPos.copy(b.pos);
    if (b.visPosVel) b.visPosVel.set(0, 0, 0);
    b.visYaw = b.yaw;
    b.visYawVel = 0;
  }

  function snapBossVisuals(b) {
    if (b.visPos) b.visPos.copy(b.pos);
    if (b.visPosVel) b.visPosVel.set(0, 0, 0);
    b.visYaw = b.yaw;
    b.visYawVel = 0;
    b.turnRate = 0;
    b.groundYVel = 0;
    b.root.position.copy(b.pos);
    b.root.rotation.set(0, b.yaw, 0, 'YXZ');
  }

  function updateBossGroundY(b, dt) {
    const fy = bossFloorY(b, b.pos.x, b.pos.z);
    if (b.inPrivateArena || dt <= 0) {
      b.pos.y = fy;
      b.groundYVel = 0;
    } else {
      // Critically-damped terrain height glide (zero micro-hopping over ground bumps!)
      springStep(b.pos.y, b.groundYVel || 0, fy, 16.0, dt, _spOut);
      b.pos.y = _spOut.v;
      b.groundYVel = _spOut.d;
    }
  }

  // Organic curved arena-boundary steering so bosses arc naturally along the rim instead of halting dead at a wall
  function steerInsideArena(b, vx, vz, pad = 2.4) {
    const hx = b.pos.x - b.homeX;
    const hz = b.pos.z - b.homeZ;
    const d = Math.hypot(hx, hz);
    const maxR = Math.max(4, b.arenaRadius - pad);
    const margin = 4.6;
    if (d <= maxR - margin || d < 1e-4) {
      _steerOut.vx = vx;
      _steerOut.vz = vz;
      return _steerOut;
    }
    const nx = hx / d;
    const nz = hz / d;
    const outComp = vx * nx + vz * nz;
    if (outComp <= 0) {
      _steerOut.vx = vx;
      _steerOut.vz = vz;
      return _steerOut;
    }
    const wallW = smoothstep(maxR - margin, maxR - 0.5, d);
    // Deflect outward component smoothly into tangential glide + gentle inward pull
    const tx = -nz * (b.strafeDir || 1);
    const tz = nx * (b.strafeDir || 1);
    const spd = Math.hypot(vx, vz);
    let sx = vx - nx * outComp * (wallW * 1.15) + tx * (outComp * wallW * 0.65);
    let sz = vz - nz * outComp * (wallW * 1.15) + tz * (outComp * wallW * 0.65);
    const newSpd = Math.hypot(sx, sz);
    if (newSpd > 1e-4 && spd > 1e-4) {
      const keep = lerp(newSpd, spd, 0.55) / newSpd;
      sx *= keep;
      sz *= keep;
    }
    _steerOut.vx = sx;
    _steerOut.vz = sz;
    return _steerOut;
  }

  // Critically-damped horizontal velocity steering helper (zero 1-frame velocity snaps!)
  function moveBossVel(b, targetVx, targetVz, dt, pad = 2.4) {
    if (dt <= 0) return;
    const cfg = BOSS_LOCO_CFG[b.id] || BOSS_LOCO_CFG.leviathan;
    const steered = steerInsideArena(b, targetVx, targetVz, pad);
    const targetMag = Math.hypot(steered.vx, steered.vz);
    const curMag = Math.hypot(b.vx, b.vz);
    const omega = targetMag >= curMag ? cfg.kAccel : cfg.kDecel;
    springStep(b.vx, b.vxAcc || 0, steered.vx, omega, dt, _spOut);
    b.vx = _spOut.v;
    b.vxAcc = _spOut.d;
    springStep(b.vz, b.vzAcc || 0, steered.vz, omega, dt, _spOut);
    b.vz = _spOut.v;
    b.vzAcc = _spOut.d;
  }

  function smoothTurnYaw(b, targetYaw, k, maxRate, dt) {
    if (dt <= 0 || b.dying > 0) return;
    const cfg = BOSS_LOCO_CFG[b.id] || BOSS_LOCO_CFG.leviathan;
    const lim = maxRate != null ? maxRate : cfg.maxYawRate;
    const diff = angDiff(b.yaw, targetYaw);
    const rawStep = diff * (1 - Math.exp(-k * dt));
    const maxStep = lim * dt;
    const step = clamp(rawStep, -maxStep, maxStep);
    b.yaw += step;
    b.yawVel = damp(b.yawVel, step / dt, 14, dt);
    b.turnRate = damp(b.turnRate, b.yawVel, 16, dt);
    b.turnLead = clamp(b.turnRate / Math.max(0.5, lim), -1, 1);
  }

  function addSmoothSpinYaw(b, targetSpinRate, dt) {
    if (dt <= 0 || b.dying > 0) return;
    const cfg = BOSS_LOCO_CFG[b.id] || BOSS_LOCO_CFG.leviathan;
    b.yawVel = damp(b.yawVel, targetSpinRate, 16, dt);
    b.yaw += b.yawVel * dt;
    b.turnRate = damp(b.turnRate, b.yawVel, 16, dt);
    b.turnLead = clamp(b.turnRate / Math.max(0.5, cfg.maxYawRate), -1, 1);
  }

  function brakeBossVel(b, dt, applyCarry = true) {
    if (dt <= 0) return;
    const cfg = BOSS_LOCO_CFG[b.id] || BOSS_LOCO_CFG.leviathan;
    springStep(b.vx, b.vxAcc || 0, 0, cfg.kDecel, dt, _spOut);
    b.vx = _spOut.v; b.vxAcc = _spOut.d;
    springStep(b.vz, b.vzAcc || 0, 0, cfg.kDecel, dt, _spOut);
    b.vz = _spOut.v; b.vzAcc = _spOut.d;
    if (Math.abs(b.vx) < 0.01 && Math.abs(b.vxAcc) < 0.05) { b.vx = 0; b.vxAcc = 0; }
    if (Math.abs(b.vz) < 0.01 && Math.abs(b.vzAcc) < 0.05) { b.vz = 0; b.vzAcc = 0; }
    if (applyCarry && (b.vx !== 0 || b.vz !== 0)) {
      const [nx, nz] = clampToArena(b, b.pos.x + b.vx * dt, b.pos.z + b.vz * dt, 2.5);
      b.pos.x = nx;
      b.pos.z = nz;
    }
  }

  function syncBossLocoTelemetry(b, dt) {
    const cfg = BOSS_LOCO_CFG[b.id] || BOSS_LOCO_CFG.leviathan;
    const topSpd = b.phase >= 2 ? cfg.p2Speed : cfg.maxSpeed;
    b.maxSpeed = topSpd;
    if (dt <= 0) return;
    const spd = Math.hypot(b.vx, b.vz);
    b.moveSpeed = damp(b.moveSpeed, spd, 16, dt);
    b.speedNorm = clamp(b.moveSpeed / Math.max(0.5, topSpd), 0, 1.5);
    const sinY = Math.sin(b.yaw);
    const cosY = Math.cos(b.yaw);
    b.vFwd = damp(b.vFwd, b.vx * sinY + b.vz * cosY, 16, dt);
    b.vRight = damp(b.vRight, b.vx * cosY - b.vz * sinY, 16, dt);
    b.turnRate = damp(b.turnRate, b.yawVel, 16, dt);
    if (b.state !== 'attack') {
      b.lungeFactor = damp(b.lungeFactor, 0, 12, dt);
      b.airborne = damp(b.airborne, 0, 12, dt);
      b.leapProgress = 0;
      b.castCharge = damp(b.castCharge, 0, 12, dt);
      b.vy = damp(b.vy, 0, 12, dt);
    }
    // Smooth critically-damped visual root pose (C1-continuous across leaps/hops; only snap on real teleports!)
    if (b.visPos) {
      const jumpDist = Math.hypot(b.pos.x - b.visPos.x, b.pos.z - b.visPos.z);
      if (jumpDist > 4.5) {
        b.visPos.copy(b.pos);
        b.visPosVel.set(0, 0, 0);
      } else {
        const isAir = b.airborne > 0.05;
        const omegaXZ = isAir ? 45.0 : 30.0;
        const omegaY = isAir ? 45.0 : 26.0;
        springStep(b.visPos.x, b.visPosVel.x, b.pos.x, omegaXZ, dt, _spOut);
        b.visPos.x = _spOut.v; b.visPosVel.x = _spOut.d;
        springStep(b.visPos.z, b.visPosVel.z, b.pos.z, omegaXZ, dt, _spOut);
        b.visPos.z = _spOut.v; b.visPosVel.z = _spOut.d;
        if (b.inPrivateArena && !isAir && Math.abs(b.pos.y - b.visPos.y) < 0.04) {
          b.visPos.y = b.pos.y;
          b.visPosVel.y = 0;
        } else {
          springStep(b.visPos.y, b.visPosVel.y, b.pos.y, omegaY, dt, _spOut);
          b.visPos.y = _spOut.v; b.visPosVel.y = _spOut.d;
        }
      }
    }
    const yDiff = angDiff(b.visYaw, b.yaw);
    if (Math.abs(yDiff) > 1.8) {
      b.visYaw = b.yaw;
      b.visYawVel = 0;
    } else {
      springStep(0, b.visYawVel || 0, yDiff, 28.0, dt, _spOut);
      b.visYaw += _spOut.v;
      b.visYawVel = _spOut.d;
    }
  }

  function createBossInstance(def) {
    const arena = resolveArena(def);
    const locoCfg = BOSS_LOCO_CFG[def.id] || BOSS_LOCO_CFG.leviathan;
    const rig = buildRigForId(def.id);
    const startHidden = !!(bossPortals && arena.inPrivateArena);
    const fy = arena.floorY !== null ? arena.floorY : bossFloorY({ id: def.id, inPrivateArena: arena.inPrivateArena, privateFloorY: arena.privateFloorY }, arena.x, arena.z);
    rig.root.position.set(arena.x, fy, arena.z);
    if (startHidden) rig.root.visible = false;
    if (scene) scene.add(rig.root);

    return {
      id: def.id,
      def,
      name: def.name,
      shortName: def.shortName,
      title: def.title,
      biome: arena.biome,
      stars: def.stars,
      starText: def.starText,
      homeX: arena.x,
      homeZ: arena.z,
      portalX: arena.portalX,
      portalZ: arena.portalZ,
      inPrivateArena: !!arena.inPrivateArena,
      privateFloorY: arena.privateFloorY ?? null,
      arenaRadius: arena.radius,
      hitRadius: def.hitRadius,
      hitHeight: def.hitHeight,
      pos: new THREE.Vector3(arena.x, fy, arena.z),
      visPos: new THREE.Vector3(arena.x, fy, arena.z),
      visPosVel: new THREE.Vector3(0, 0, 0),
      yaw: 0,
      visYaw: 0,
      visYawVel: 0,
      vx: 0,
      vz: 0,
      vy: 0,
      vxAcc: 0,
      vzAcc: 0,
      groundYVel: 0,
      moveSpeed: 0,
      maxSpeed: locoCfg.maxSpeed,
      speedNorm: 0,
      vFwd: 0,
      vRight: 0,
      yawVel: 0,
      turnRate: 0,
      turnLead: 0,
      testFrozen: false,
      strafeDir: 1,
      strafeTimer: 3.5 + (arena.biome % 3) * 0.85,
      lungeFactor: 0,
      airborne: 0,
      leapProgress: 0,
      castCharge: 0,
      locoVersion: 1,
      blinkSlideT: 0,
      blinkStartX: arena.x,
      blinkStartZ: arena.z,
      hp: def.maxHp,
      maxHp: def.maxHp,
      phase: 1,
      maxPhases: def.phases,
      stagger: 0,
      staggerMax: def.staggerMax,
      staggeredT: 0,
      active: true,
      alive: true,
      dead: false,
      defeated: false,
      dying: 0,
      respawnT: 0,
      engaged: false,
      engagedT: 0,
      lastHitT: 0,
      hurt: 0,
      invulnT: 0,
      state: 'idle',
      stateT: 0,
      attackId: '',
      attackStep: 0,
      attackSubT: 0,
      attackIdx: 0,
      cooldown: 1.2,
      castWarning: '',
      meleeTelegraphT: 0,
      meleeRadius: 4.5,
      meleeDmg: 22,
      meleeHitDone: false,
      meleeDodged: false,
      leapStart: new THREE.Vector3(),
      leapTarget: new THREE.Vector3(),
      blinkTarget: new THREE.Vector3(),
      vortexActive: false,
      defeatedCount: 0,
      blessingGranted: false,
      culled: startHidden,
      shadowsOn: true,
      root: rig.root,
      rig
    };
  }

  function ensureBossModel(b) {
    if (!b || !ctx.GLTFLoader || disposed) return Promise.resolve(false);
    if (b._modelLoadPromise) return b._modelLoadPromise;
    let p = null;
    if (b.id === 'leviathan') p = loadSeaKing(b);
    else if (b.id === 'titan') p = loadSonarTitan(b);
    else if (b.id === 'kurogane') p = loadShadowflameSamurai(b);
    else if (b.id === 'ignis') p = loadNemesis(b);
    else if (b.id === 'aetherion') p = loadAldrich(b);
    if (!p) return Promise.resolve(false);
    const wrapped = p.then((ok) => {
      if (!ok && b._modelLoadPromise === wrapped) b._modelLoadPromise = null;
      return ok;
    });
    b._modelLoadPromise = wrapped;
    b.modelReady = wrapped;
    return wrapped;
  }

  function init() {
    if (initialized) return bosses;
    initialized = true;
    if (!bossSkillVFX) {
      bossSkillVFX = createBossSkillVFX({ THREE, scene, maxAniso });
    }
    initPools();
    if (scene && !fxAdded) {
      scene.add(fxRoot);
      fxAdded = true;
    }
    for (const def of BOSS_DEFS) {
      const boss=createBossInstance(def);
      boss.modelReady = Promise.resolve(false);
      bosses.push(boss);
    }
    injectHud();
    return bosses;
  }

  function setBossShadows(b, enabled) {
    if (b.shadowsOn === enabled) return;
    b.shadowsOn = enabled;
    b.root.traverse((obj) => {
      if (obj.isMesh && obj.material && obj.material.side !== THREE.BackSide && !obj.material.transparent) {
        obj.castShadow = enabled;
      }
    });
  }

  function resetBossCombat(b, healFull = false) {
    b.engaged = false;
    b.engagedT = 0;
    b.state = 'idle';
    b.stateT = 0;
    b.attackId = '';
    b.attackStep = 0;
    b.castWarning = '';
    b.staggeredT = 0;
    b.meleeTelegraphT = 0;
    b.vortexActive = false;
    b.invulnT = 0;
    resetBossLoco(b);
    clearBossTelegraphs(b.id);
    if (healFull) {
      b.hp = b.maxHp;
      b.phase = 1;
      b.stagger = 0;
      const fy = bossFloorY(b, b.homeX, b.homeZ);
      b.pos.set(b.homeX, fy, b.homeZ);
      snapBossVisuals(b);
    }
  }

  function respawnBoss(id) {
    if (!initialized) init();
    const list = (!id || id === 'all')
      ? bosses
      : bosses.filter((x, idx) => x.id === id || String(idx) === String(id));
    for (const b of list) {
      b.active = true;
      b.alive = true;
      b.dead = false;
      b.defeated = false;
      b.dying = 0;
      b.respawnT = 0;
      b.hp = b.maxHp;
      b.phase = 1;
      b.stagger = 0;
      b.staggeredT = 0;
      b.hurt = 0;
      b.invulnT = 0;
      b.state = 'idle';
      b.stateT = 0;
      b.attackId = '';
      b.castWarning = '';
      b.engaged = false;
      b.engagedT = 0;
      b.cooldown = 1.1;
      b.vortexActive = false;
      b.meleeTelegraphT = 0;
      b.testFrozen = false;
      const fy = bossFloorY(b, b.homeX, b.homeZ);
      b.pos.set(b.homeX, fy, b.homeZ);
      resetBossLoco(b);
      b.root.scale.setScalar(1);
      snapBossVisuals(b);
      const keepHidden = !!(bossPortals && b.inPrivateArena && bossPortals.getActiveArena?.()?.id !== b.id);
      b.root.visible = !keepHidden;
      b.culled = keepHidden;
      clearBossTelegraphs(b.id);
      b.rig.seaKing?.resetPose?.();
      b.rig.sonarTitan?.resetPose?.();
      b.rig.kurogane?.resetPose?.();
      b.rig.nemesis?.resetPose?.();
      b.rig.aldrich?.resetPose?.();
      if (!keepHidden) burst(b.pos.x, b.pos.y + 2.2, b.pos.z, 36, b.def.colorHex, 10, 2.5);
    }
    return list[0] || null;
  }

  function findBossById(id) {
    if (typeof id === 'number') return bosses[clamp(id, 0, bosses.length - 1)] || null;
    if (id == null) return null;
    const key = String(id).toLowerCase();
    return bosses.find((x) => x.id === key || x.shortName.toLowerCase() === key) || null;
  }

  function onArenaEntered(bossId) {
    if (!initialized) init();
    const target = findBossById(bossId);
    lastActiveArenaId = target ? target.id : null;
    for (const other of bosses) {
      if (!other.inPrivateArena || (target && other.id === target.id)) continue;
      if (other.engaged) resetBossCombat(other, false);
      other.culled = true;
      other.root.visible = false;
    }
    if (!target) return null;
    ensureBossModel(target);
    if (!target.active || !target.alive || target.dying > 0) {
      respawnBoss(target.id);
    }
    const fy = bossFloorY(target, target.homeX, target.homeZ);
    target.pos.set(target.homeX, fy, target.homeZ);
    target.yaw = 0; // Face south (+Z) straight toward Kaito's arena entry point
    resetBossLoco(target);
    target.root.scale.setScalar(1);
    snapBossVisuals(target);
    target.culled = false;
    target.root.visible = true;
    return target;
  }

  function onArenaExited(bossId, opts = {}) {
    if (!initialized) init();
    lastActiveArenaId = null;
    clearBossTelegraphs(bossId || null);
    for (const b of bosses) {
      if (!b.inPrivateArena) continue;
      if (b.dying > 0) {
        b.dying = 0;
        b.active = false;
        b.respawnT = 90.0;
      }
      if (b.engaged || (bossId && b.id === bossId)) {
        resetBossCombat(b, !!(opts && opts.toVillage));
      }
      b.culled = true;
      b.root.visible = false;
    }
  }

  function enterBossArena(id) {
    if (!initialized) init();
    const b = findBossById(id);
    if (!b) return null;
    if (bossPortals && typeof bossPortals.enterArena === 'function') {
      bossPortals.enterArena(b.id);
      onArenaEntered(b.id);
      return b;
    }
    return teleportToBoss(b.id);
  }

  function exitBossArena(opts = {}) {
    if (!bossPortals || typeof bossPortals.exitArena !== 'function') return null;
    const prev = bossPortals.exitArena(opts);
    onArenaExited(prev, opts);
    return prev;
  }

  function teleportToBoss(id, opts = {}) {
    if (!initialized) init();
    const b = findBossById(id);
    if (!b) return null;
    ensureBossModel(b);

    if (bossPortals) {
      if (opts && opts.direct) {
        return enterBossArena(b.id);
      }
      if (typeof bossPortals.teleportToPortal === 'function') {
        bossPortals.teleportToPortal(b.id);
        onArenaExited(null, { silent: true });
        return b;
      }
    }

    if (!b.active || !b.alive || b.dying > 0) respawnBoss(b.id);
    const approach = Math.min(15.5, b.arenaRadius - 5);
    const sx = b.homeX + (b.id==='ignis' ? approach*Math.SQRT1_2 : 0);
    const sz = b.homeZ + (b.id==='ignis' ? -approach*Math.SQRT1_2 : approach);
    if (updateTerrain) updateTerrain(sx, sz, true);
    const sy = Math.max(groundY(sx, sz), WATER_Y + 0.15);
    P.pos.set(sx, sy, sz);
    if (P.vel) P.vel.set(0, 0, 0);
    P.vy = 0;
    P.swimming = false;
    P.wading = false;
    P.face = Math.atan2(b.homeX - sx, b.homeZ - sz);
    P.faceT = P.face;
    if (ctx.CAM && ctx.CAM.look) {
      ctx.CAM.look.set(sx, sy + 1.25, sz);
      ctx.CAM.yaw = P.face + Math.PI;
    }
    if (ctx.loco && typeof ctx.loco.reset === 'function') ctx.loco.reset();

    // Ensure boss is grounded accurately on refreshed arena terrain & visible!
    const by = bossFloorY(b, b.homeX, b.homeZ);
    b.pos.set(b.homeX, by, b.homeZ);
    if (b.id === 'ignis') b.yaw = Math.atan2(sx - b.homeX, sz - b.homeZ);
    resetBossLoco(b);
    snapBossVisuals(b);
    b.root.visible = true;
    b.culled = false;

    burst(sx, sy + 1.2, sz, 42, b.def.colorHex, 9, 2.6);
    toast(`⚔ ĐẤU TRƯỜNG BOSS: ${b.shortName.toUpperCase()}!`);
    logMsg(`Dịch chuyển tới ${b.def.location} — đối đầu ${b.name} (${b.starText})!`);
    return b;
  }

  /* ===== PHASE TRANSITIONS, STAGGER & DEATH REWARDS ===== */
  function checkPhaseTransition(b) {
    if (b.hp <= 0 || b.dying > 0) return;
    const ratio = b.hp / b.maxHp;
    const ths = b.def.phaseThresholds;
    let targetPhase = 1;
    for (let i = 0; i < ths.length; i++) {
      if (ratio <= ths[i]) targetPhase = i + 2;
    }
    if (targetPhase > b.phase) {
      b.phase = targetPhase;
      b.state = 'phase_shift';
      b.stateT = 0;
      b.invulnT = 1.25;
      b.staggeredT = 0;
      b.stagger = Math.min(b.stagger, b.staggerMax * 0.4);
      b.meleeTelegraphT = 0;
      b.vortexActive = false;
      clearBossTelegraphs(b.id);
      b.castWarning = b.phase === 3
        ? `☠ ${b.shortName.toUpperCase()} · GIAI ĐOẠN III TUYỆT MỆNH!`
        : `🔥 ${b.shortName.toUpperCase()} · GIAI ĐOẠN II CUỒNG NỘ!`;
      addShake(0.85);
      addHitStop(75);
      bossSkillVFX?.spawnCastCharge(b.pos.x, b.pos.y, b.pos.z, b.hitRadius * 1.75, 1.25, b.def.colorHex, b.def.secondaryHex, b.id, b);
      bossSkillVFX?.spawnImpactBurst(b.pos.x, b.pos.y + 0.3, b.pos.z, b.hitRadius * 1.65, b.def.colorHex, b.def.secondaryHex, b.id, 0.50);
      burst(b.pos.x, b.pos.y + 2.5, b.pos.z, 75, b.def.colorHex, 14, 3.6);
      burst(b.pos.x, b.pos.y + 3.0, b.pos.z, 45, b.def.secondaryHex, 12, 3.2);
      toast(b.castWarning);
      logMsg(`${b.name} bước vào GIAI ĐOẠN ${b.phase === 3 ? 'III — TUYỆT MỆNH' : 'II — CUỒNG NỘ'}!`);
    }
  }

  function triggerStagger(b) {
    b.stagger = b.staggerMax;
    b.staggeredT = 3.5;
    b.state = 'staggered';
    b.stateT = 0;
    b.castWarning = '';
    b.meleeTelegraphT = 0;
    b.vortexActive = false;
    clearBossTelegraphs(b.id);
    addHitStop(85);
    addShake(0.65);
    burst(b.pos.x, b.pos.y + 2.2, b.pos.z, 65, 0xffe26a, 13, 3.4);
    toast('💥 PHÁ GIÁP! Sát thương x1.6!');
    logMsg(`PHÁ GIÁP ${b.name}! Boss choáng 3.5s — sát thương x1.6!`);
  }

  function triggerBossDeath(b) {
    b.hp = 0;
    b.alive = false;
    b.dead = true;
    b.defeated = true;
    b.dying = 2.6;
    b.state = 'dead';
    b.stateT = 0;
    b.engaged = false;
    b.engagedT = 0;
    b.castWarning = '';
    b.staggeredT = 0;
    b.vortexActive = false;
    b.meleeTelegraphT = 0;
    b.defeatedCount++;
    clearBossTelegraphs(b.id);

    addShake(1.0);
    addHitStop(110);
    burst(b.pos.x, b.pos.y + 2.2, b.pos.z, 110, b.def.colorHex, 16, 4.2);
    burst(b.pos.x, b.pos.y + 2.8, b.pos.z, 85, 0xffe478, 13, 3.8);

    const rw = b.def.rewards;
    addXp(rw.xp);
    if (G) {
      G.kills = (G.kills || 0) + 1;
      G.bossKills = (G.bossKills || 0) + 1;
      G.crystals = (G.crystals || 0) + rw.crystals;
    }

    // Permanent Legendary Blessing on first defeat!
    if (!b.blessingGranted) {
      b.blessingGranted = true;
      P.atkBonus = (P.atkBonus || 0) + rw.atk;
      P.maxHp = (P.maxHp || 120) + rw.maxHp;
      P.hp = P.maxHp;
      toast(`🏆 HẠ GỤC ${b.shortName.toUpperCase()}! +${rw.atk} ATK · +${rw.maxHp} MAX HP!`);
      logMsg(`CHÚC PHÚC HUYỀN THOẠI [${rw.blessing}]: +${rw.atk} ATK, +${rw.maxHp} HP tối đa, +${rw.xp} XP & +${rw.crystals} Tinh thể Aether!`);
    } else {
      P.hp = P.maxHp;
      toast(`🏆 TÁI CHINH PHỤC ${b.shortName.toUpperCase()}! +${rw.xp} XP`);
      logMsg(`Hạ gục ${b.name} +${rw.xp} XP & +${rw.crystals} Tinh thể Aether!`);
    }
    P.joyT = 3.2;

    const gy = bossFloorY(b, b.pos.x, b.pos.z);
    for (let i = 0; i < rw.crystals; i++) {
      const a = (i / rw.crystals) * Math.PI * 2;
      spawnDrop(b.pos.x + Math.cos(a) * 2.4, gy + 0.8, b.pos.z + Math.sin(a) * 2.4);
    }
    onBossKill(b);
  }

  /* ===== PLAYER DAMAGE -> BOSS (WITH STAGGER 1.6x & PERFECT DODGE COUNTER 2.2x!) ===== */
  function damageBossesInSlash(pos, face, range, arc, dmg, pow = 10, full = false, isCounter = false) {
    let hits = 0;
    const fx = Math.sin(face || 0);
    const fz = Math.cos(face || 0);
    const cosArc = Math.cos(arc || 1.25);

    for (const b of bosses) {
      if (!b.active || !b.alive || b.dying > 0 || b.hp <= 0 || b.culled) continue;
      const dx = b.pos.x - pos.x;
      const dz = b.pos.z - pos.z;
      const dy = b.pos.y - pos.y;
      const hd = Math.hypot(dx, dz);

      const isTall = !!(b.rig.sonarTitan || b.rig.nemesis || b.rig.aldrich || (b.rig.seaKing && b.hitHeight > 5));
      if (isTall ? (dy > 2.5 || dy < -b.hitHeight) : (dy > b.hitHeight + 2.5 || dy < -4.5)) continue;
      if (hd > range + b.hitRadius) continue;

      if (!full && hd > b.hitRadius * 0.9) {
        const dot = (dx * fx + dz * fz) / (hd || 1);
        if (dot < cosArc) continue;
      }

      // Brief phase-shift invulnerability feedback
      if (b.invulnT > 0) {
        spawnDmg(b.pos.x, b.pos.y + 3.0, b.pos.z, 0, false, 'MIỄN NHIỄM');
        burst(b.pos.x, b.pos.y + 2.0, b.pos.z, 12, b.def.secondaryHex, 7, 2.0);
        continue;
      }

      const staggered = b.staggeredT > 0;
      const baseCrit = staggered || isCounter || Math.random() < 0.22;
      const mult = (isCounter ? 2.2 : 1.0) * (staggered ? 1.6 : (baseCrit ? 1.85 : 1.0));
      const finalDmg = Math.max(1, Math.round(dmg * (0.9 + Math.random() * 0.22) * mult));

      b.hp = Math.max(0, b.hp - finalDmg);
      b.hurt = 1.0;
      b.engaged = true;
      b.engagedT = 18.0;
      b.lastHitT = 0;
      if (G) G.score = (G.score || 0) + finalDmg;

      const label = isCounter
        ? `⚡ PHẢN CÔNG ${finalDmg}!`
        : staggered ? `💥 ${finalDmg}!` : null;
      const hitY = isTall ? clamp(pos.y - b.pos.y + 2, 2.5, b.hitHeight) : Math.min(4.6, b.hitHeight * 0.65);
      spawnDmg(b.pos.x, b.pos.y + hitY, b.pos.z, finalDmg, baseCrit, label);
      burst(
        b.pos.x, b.pos.y + (isTall ? hitY : 1.8), b.pos.z,
        isCounter ? 48 : baseCrit ? 34 : 18,
        isCounter ? 0xffe468 : staggered ? 0xffd048 : b.def.colorHex,
        isCounter ? 12 : 8.5,
        3.0
      );
      addHitStop(isCounter ? 55 : baseCrit ? 32 : 18);
      addShake(isCounter ? 0.52 : baseCrit ? 0.34 : 0.18);

      // Build Phá Giáp (Stagger) from combo finishers, skills & Perfect Dodge counters!
      if (!staggered && b.hp > 0) {
        const isFinisher = pow >= 12 || P.combo === 2;
        const stagGain = Math.max(5, pow * 0.9) * (isFinisher ? 1.4 : 1.0) * (full ? 1.45 : 1.0) * (isCounter ? 2.2 : 1.0);
        b.stagger = Math.min(b.staggerMax, b.stagger + stagGain);
        if (b.stagger >= b.staggerMax) {
          triggerStagger(b);
        }
      }

      if (b.hp <= 0) {
        triggerBossDeath(b);
      } else {
        checkPhaseTransition(b);
      }
      hits++;
    }
    return hits;
  }

  /* ===== PERFECT DODGE HOOK (<= 0.28s telegraph window OR active wave/proj/beam!) ===== */
  function checkPerfectDodge(playerPos) {
    if (perfectDodgeCd > 0) return false;
    const pp = playerPos || P.pos;
    if (!pp) return false;
    const px = pp.x, py = pp.y, pz = pp.z;
    const WINDOW = 0.28;
    let triggered = false;

    // 1. Ground Warning Rings (<= 0.28s before impact)
    for (const s of ringPool) {
      if (!s.active) continue;
      const rem = s.dur - s.t;
      if (rem <= WINDOW && rem >= -0.08 && Math.hypot(px - s.x, pz - s.z) <= s.r + 1.25) {
        s.dodged = true;
        triggered = true;
      }
    }

    // 2. Jumpable Expanding Shockwave Toruses (touching advancing ring!)
    for (const w of wavePool) {
      if (!w.active || w.hitPlayer) continue;
      const dist = Math.hypot(px - w.x, pz - w.z);
      if (Math.abs(dist - w.r) <= 2.35 && (py - w.y) < 1.6) {
        w.dodged = true;
        triggered = true;
      }
    }

    // 3. Crescent Slash Waves / Projectiles
    for (const pr of projPool) {
      if (!pr.active || pr.hitDone) continue;
      if (Math.hypot(px - pr.x, pz - pr.z) <= pr.hitR + 2.15) {
        pr.dodged = true;
        triggered = true;
      }
    }

    // 4. Judgment Cut Dimension Slash Domes (<= 0.28s before detonation)
    for (const dm of domePool) {
      if (!dm.active) continue;
      const rem = dm.dur - dm.t;
      if (rem <= WINDOW && rem >= -0.08 && Math.hypot(px - dm.x, pz - dm.z) <= dm.r + 1.15) {
        dm.dodged = true;
        triggered = true;
      }
    }

    // 5. Meteors (<= 0.28s before impact)
    for (const mt of meteorPool) {
      if (!mt.active) continue;
      const rem = mt.dur - mt.t;
      if (rem <= WINDOW && rem >= -0.08 && Math.hypot(px - mt.tx, pz - mt.tz) <= mt.r + 1.2) {
        mt.dodged = true;
        triggered = true;
      }
    }

    // 6. Hellfire Ground Fissures (<= 0.28s before eruption OR active)
    for (const fs of fissurePool) {
      if (!fs.active || fs.hitDone) continue;
      const rem = fs.chargeDur - fs.t;
      if (rem <= WINDOW) {
        const dx = px - fs.x, dz = pz - fs.z;
        const fx = Math.sin(fs.yaw), fz = Math.cos(fs.yaw);
        const along = dx * fx + dz * fz;
        const perp = Math.abs(dx * fz - dz * fx);
        if (along >= -1.0 && along <= fs.len + 1.0 && perp <= fs.width * 0.65 + 1.2) {
          fs.dodged = true;
          triggered = true;
        }
      }
    }

    // 7. Tidal Geysers (<= 0.28s before eruption OR active)
    for (const gy of geyserPool) {
      if (!gy.active || gy.hitDone) continue;
      const rem = gy.chargeDur - gy.t;
      if (rem <= WINDOW && Math.hypot(px - gy.x, pz - gy.z) <= gy.r + 1.2) {
        gy.dodged = true;
        triggered = true;
      }
    }

    // 8. Sweeping Beams / Cross Lasers
    for (const bm of beamPool) {
      if (!bm.active) continue;
      const rem = bm.chargeDur - bm.t;
      if (rem <= WINDOW) {
        const dx = px - bm.x, dz = pz - bm.z;
        const fx = Math.sin(bm.yaw), fz = Math.cos(bm.yaw);
        const along = dx * fx + dz * fz;
        const perp = Math.abs(dx * fz - dz * fx);
        if (along >= 0 && along <= bm.len + 1.0 && perp <= bm.width + 1.65) {
          bm.dodged = true;
          bm.dodgeImmT = 0.42;
          triggered = true;
        }
      }
    }

    // 9. Direct Boss Melee Swings (<= 0.28s before impact)
    for (const b of bosses) {
      if (!b.active || !b.alive || b.culled || b.meleeTelegraphT <= 0) continue;
      if (b.meleeTelegraphT <= WINDOW && Math.hypot(px - b.pos.x, pz - b.pos.z) <= b.meleeRadius + 1.4) {
        b.meleeDodged = true;
        triggered = true;
      }
    }

    // 10. Traveling Boss Sword / Kick Waves (0.28s arrival Perfect Dodge window ahead of wave!)
    for (const sw of swordWavePool) {
      if (!sw.active || sw.hitDone) continue;
      const dx = px - sw.x, dz = pz - sw.z;
      const fx = Math.sin(sw.yaw), fz = Math.cos(sw.yaw);
      const along = dx * fx + dz * fz;
      const lateral = Math.abs(dx * fz - dz * fx);
      const aheadWindow = Math.max(2.8, sw.speed * WINDOW);
      if (along >= -1.4 && along <= aheadWindow && lateral <= sw.width * 0.65 + 1.25) {
        sw.dodged = true;
        triggered = true;
      }
    }

    if (triggered) {
      perfectDodgeCd = 0.38;
      return true;
    }
    return false;
  }

  /* ===== BOSS ATTACK PATTERNS (5 DISTINCT ULTRA-HARD MOVESETS!) ===== */
  const BOSS_ATTACK_WARNINGS = {
    shadow_blink: '⚡ ẢNH BỘ TRẢM!',
    crescent_combo: '⚔ NGUYỆT ĐẠO LIÊN TRẢM!',
    judgment_cut: '⚠ NHẤT KIẾM ĐOẠN KHÔNG!',
    crimson_cyclone: '🔥 HUYẾT BÃO KIẾM VỰC!',
    tidal_geysers: '🌊 THỦY TRỤ BĂNG HÀ!',
    frost_breath: '❄ HƠI THỞ BĂNG GIÁ!',
    tidal_ring: '⚠ TRIỀU CƯỜNG PHÁ LÃNG! (NHẢY SPACE!)',
    ice_meteors: '❄ MƯA THIÊN THẠCH BĂNG TINH!',
    triple_slam: '💥 ĐỊA CHẤN TAM LIÊN! (NHẢY SPACE!)',
    solar_beam: '☀ QUANG HẠCH THIÊN ĐỈNH!',
    boulder_barrage: '☄ THIÊN THẠCH SAO ĐÁ!',
    solar_cross: '⚠ THẬP TỰ THÁI DƯƠNG HỦY DIỆT!',
    hellfire_fissures: '🔥 ĐỊA NGỤC TAM LIỆT!',
    meteor_leap: '☄ THIÊN GIÁNG HỎA NGỤC!',
    inferno_nova: '⚠ ĐẠI BẠO VIÊM HỦY DIỆT!',
    magma_cleave: '⚔ MA KIẾM LIÊN TRẢM!',
    void_starfall: '☄ TINH VỰC VẪN LẠC!',
    astral_breath: '⚡ LONG TỨC HƯ KHÔNG!',
    gravity_supernova: '⚠ HỐ ĐEN TRỌNG LỰC · SIÊU TÂN TINH!',
    dive_bomb: '🌌 THIÊN LONG GIÁNG THẾ!',
    void_cataclysm: '☠ TUYỆT MỆNH HƯ KHÔNG TRẢM!'
  };

  function pickNextAttack(b) {
    const p2 = b.phase >= 2;
    const p3 = b.phase >= 3;
    const seqs = {
      kurogane: p2
        ? ['shadow_blink', 'crescent_combo', 'judgment_cut', 'crimson_cyclone']
        : ['shadow_blink', 'crescent_combo', 'judgment_cut'],
      leviathan: ['tidal_ring', 'tidal_geysers', 'ice_meteors', 'frost_breath'],
      titan: p2
        ? ['triple_slam', 'solar_cross', 'boulder_barrage', 'solar_beam']
        : ['triple_slam', 'solar_beam', 'boulder_barrage'],
      ignis: p2
        ? ['hellfire_fissures', 'meteor_leap', 'magma_cleave', 'inferno_nova']
        : ['hellfire_fissures', 'meteor_leap', 'inferno_nova', 'magma_cleave'],
      aetherion: p3
        ? ['void_cataclysm', 'gravity_supernova', 'astral_breath', 'void_starfall', 'dive_bomb']
        : p2
          ? ['void_starfall', 'gravity_supernova', 'astral_breath', 'dive_bomb']
          : ['void_starfall', 'astral_breath', 'dive_bomb', 'gravity_supernova']
    };
    const list = seqs[b.id];
    const chosen = list[b.attackIdx % list.length];
    b.attackIdx++;
    b.state = 'attack';
    b.attackId = chosen;
    b.stateT = 0;
    b.attackStep = 0;
    b.attackSubT = 0;
    b.meleeTelegraphT = 0;
    b.meleeHitDone = false;
    b.meleeDodged = false;
    b.vortexActive = false;
    b.castWarning = BOSS_ATTACK_WARNINGS[chosen] || '';
  }

  function clampToArena(b, x, z, pad = 2.0) {
    const dx = x - b.homeX, dz = z - b.homeZ;
    const d = Math.hypot(dx, dz);
    const maxR = Math.max(4, b.arenaRadius - pad);
    if (d > maxR && d > 0.001) {
      return [b.homeX + (dx / d) * maxR, b.homeZ + (dz / d) * maxR];
    }
    return [x, z];
  }

  function finishAttack(b, cd) {
    b.state = 'pursue';
    b.stateT = 0;
    b.attackId = '';
    b.castWarning = '';
    b.vortexActive = false;
    b.meleeTelegraphT = 0;
    const speedScale = b.phase === 3 ? 0.62 : b.phase === 2 ? 0.78 : 1.0;
    b.cooldown = cd * speedScale;
  }

  function updateBossAttack(b, dt, t, distP, angToP) {
    const p2 = b.phase >= 2;
    const p3 = b.phase >= 3;
    const id = b.attackId;
    const cfg = BOSS_LOCO_CFG[b.id] || BOSS_LOCO_CFG.leviathan;

    /* --- 1. KUROGANE MOVESET --- */
    if (id === 'shadow_blink') {
      if (b.attackStep === 0) {
        // Vanish in shadow sparks + paint blink arrival ring behind Kaito!
        b.attackStep = 1;
        b.attackSubT = 0;
        b.leapStart.copy(b.pos);
        bossSkillVFX?.spawnAfterimage(b.pos.x, b.pos.y, b.pos.z, b.yaw, b.hitHeight, 0xff2a55, 0x9b30ff, b.id, 0.44);
        burst(b.pos.x, b.pos.y + 1.8, b.pos.z, 32, 0x9b30ff, 9, 2.2);
        const bx = P.pos.x - Math.sin(P.face) * 3.4;
        const bz = P.pos.z - Math.cos(P.face) * 3.4;
        const [cx, cz] = clampToArena(b, bx, bz, 2.5);
        b.blinkTarget.set(cx, bossFloorY(b, cx, cz), cz);
        spawnRing(cx, cz, 3.8, 0.52, 0, 0xff2a55, b.id);
        b.meleeTelegraphT = 0.68;
        b.meleeRadius = 4.6;
        b.meleeDmg = p2 ? 28 : 22;
      } else if (b.attackStep === 1) {
        brakeBossVel(b, dt, true);
        updateBossGroundY(b, dt);
        smoothTurnYaw(b, angToP, 9.0, cfg.maxYawRate, dt);
        b.castCharge = clamp(b.stateT / 0.42, 0, 1);
        if (b.attackSubT === 0 && b.stateT >= 0.20) {
          b.attackSubT = 1;
          bossSkillVFX?.spawnAfterimage(
            lerp(b.leapStart.x, b.blinkTarget.x, 0.5),
            lerp(b.leapStart.y, b.blinkTarget.y, 0.5),
            lerp(b.leapStart.z, b.blinkTarget.z, 0.5),
            b.yaw, b.hitHeight, 0x9b30ff, 0xff2a55, b.id, 0.36
          );
        }
        if (b.stateT >= 0.42) {
          // Materialize behind Kaito with smooth 0.14s cubic slide-in (no 1-frame yaw snap!)
          b.attackStep = 2;
          b.attackSubT = 0;
          const sdx = b.blinkTarget.x - b.leapStart.x;
          const sdz = b.blinkTarget.z - b.leapStart.z;
          const sLen = Math.hypot(sdx, sdz) || 1;
          const [sx, sz] = clampToArena(b, b.blinkTarget.x - (sdx / sLen) * 1.45, b.blinkTarget.z - (sdz / sLen) * 1.45, 2.2);
          b.blinkStartX = sx;
          b.blinkStartZ = sz;
          b.blinkSlideT = 0;
          b.pos.set(sx, bossFloorY(b, sx, sz), sz);
          b.vx = 0; b.vz = 0;
          bossSkillVFX?.spawnAfterimage(sx, b.pos.y, sz, b.yaw, b.hitHeight, 0xff2a55, 0x9b30ff, b.id, 0.34);
          burst(b.pos.x, b.pos.y + 1.8, b.pos.z, 36, 0xff2a55, 10, 2.4);
        }
      } else if (b.attackStep === 2) {
        if (b.blinkSlideT < 0.14) {
          const prevX = b.pos.x, prevZ = b.pos.z;
          b.blinkSlideT = Math.min(0.14, b.blinkSlideT + dt);
          const u = b.blinkSlideT / 0.14;
          const easeOut = 1 - (1 - u) * (1 - u) * (1 - u);
          const nx = lerp(b.blinkStartX, b.blinkTarget.x, easeOut);
          const nz = lerp(b.blinkStartZ, b.blinkTarget.z, easeOut);
          b.pos.x = nx; b.pos.z = nz;
          updateBossGroundY(b, dt);
          if (dt > 0) {
            b.vx = (nx - prevX) / dt;
            b.vz = (nz - prevZ) / dt;
          }
          b.lungeFactor = 1 - u * 0.65;
        } else {
          brakeBossVel(b, dt, true);
          updateBossGroundY(b, dt);
          b.lungeFactor = damp(b.lungeFactor, 0, 12, dt);
        }
        const postAng = Math.atan2(P.pos.x - b.pos.x, P.pos.z - b.pos.z);
        smoothTurnYaw(b, postAng, 14.0, cfg.maxYawRate, dt);
        b.castCharge = clamp((b.stateT - 0.42) / 0.26, 0, 1);
        if (b.stateT >= 0.68) {
          b.attackStep = 3;
          b.meleeTelegraphT = 0;
          b.castCharge = 0;
          addShake(0.42);
          if (!b.meleeDodged && !P.dead && Math.hypot(P.pos.x - b.pos.x, P.pos.z - b.pos.z) <= 4.6) {
            hurtPlayer(b.meleeDmg);
          }
          const orig = getBossWeaponWaveOrigin(b, b.rig.kurogane, _vTip, 1.05, 1.95, 1.7);
          launchBossSwordWave(b, orig.x, orig.y, orig.z, b.yaw, 0.24, 31, 3.8, 23, p2 ? 28 : 22, 0xff2a55, 0xd092ff);
          bossSkillVFX?.spawnSlashLine(
            orig.x, orig.y + 0.2, orig.z,
            b.yaw, 0.1, 0.42, 7.2, 1.35, 0xff2a55, 0x9b30ff, b.id, 0.28
          );
          bossSkillVFX?.spawnImpactBurst(
            b.pos.x + Math.sin(b.yaw) * 2.2, b.pos.y + 0.15, b.pos.z + Math.cos(b.yaw) * 2.2,
            3.6, 0xff2a55, 0x9b30ff, b.id, 0.42
          );
          burst(orig.x, orig.y, orig.z, 28, 0xff2a55, 11, 2.2);
        }
      } else {
        brakeBossVel(b, dt, true);
        updateBossGroundY(b, dt);
        smoothTurnYaw(b, angToP, 7.0, cfg.maxYawRate, dt);
        if (b.stateT >= 1.15) finishAttack(b, 1.35);
      }
    } else if (id === 'crescent_combo') {
      // Fluid 4-hit anime sword dance (0.42, 0.92, 1.42, 1.92s) with smooth forward step-in lunge (<= 14 m/s)
      // launching alternating diagonal / horizontal / vertical Crimson Crescent Sword Waves from katana tip!
      smoothTurnYaw(b, angToP, 8.8, cfg.maxYawRate, dt);
      const totalHits = 4;
      const stepDur = 0.50;
      const impact = 0.42 + b.attackStep * stepDur;
      const lungeLead = 0.18;
      if (b.attackStep < totalHits && b.stateT > impact - lungeLead) {
        const oldX = b.pos.x, oldZ = b.pos.z;
        const progress = clamp(1 + (b.stateT - impact) / lungeLead, 0, 1);
        const previous = clamp(1 + (b.stateT - dt - impact) / lungeLead, 0, 1);
        const rangeGate = smoothstep(2.1, 3.5, distP);
        const travel = 1.50 * rangeGate * (progress * progress * (3 - 2 * progress) - previous * previous * (3 - 2 * previous));
        const [nx, nz] = clampToArena(b, b.pos.x + Math.sin(b.yaw) * travel, b.pos.z + Math.cos(b.yaw) * travel, 2.2);
        b.pos.x = nx; b.pos.z = nz;
        updateBossGroundY(b, dt);
        if (dt > 0) {
          b.vx = (nx - oldX) / dt;
          b.vz = (nz - oldZ) / dt;
        }
        b.lungeFactor = Math.sin(progress * Math.PI) * (0.45 + 0.55 * rangeGate);
        if (b.attackSubT <= b.attackStep && progress >= 0.45 && (b.attackStep === 2 || b.attackStep === 3)) {
          b.attackSubT = b.attackStep + 1;
          bossSkillVFX?.spawnAfterimage(b.pos.x, b.pos.y, b.pos.z, b.yaw, b.hitHeight, 0xff2a55, 0x9b30ff, b.id, 0.30);
        }
        if (b.stateT >= impact) {
          const sIdx = b.attackStep++;
          addShake(sIdx === 3 ? 0.42 : 0.28);
          const waveRolls = [0.44, -0.46, 0.14, 0.04];
          const waveRoll = waveRolls[sIdx] ?? 0.36;
          const speed = (p2 ? 28 : 25) + sIdx;
          const width = 3.4 + sIdx * 0.32;
          const range = 20 + sIdx * 1.4;
          const dmg = (p2 ? 25 : 20) + (sIdx === 3 ? 6 : 0);
          const orig = getBossWeaponWaveOrigin(b, b.rig.kurogane, _vTip, 1.05, 1.95, 1.7);
          launchBossSwordWave(b, orig.x, orig.y, orig.z, b.yaw, waveRoll, speed, width, range, dmg, 0xff2a55, 0xd092ff);
          bossSkillVFX?.spawnSlashLine(
            orig.x, orig.y + 0.15, orig.z,
            b.yaw, sIdx === 3 ? 0.02 : 0.08, waveRoll, 6.4 + sIdx * 0.5, 1.15 + sIdx * 0.12, 0xff2a55, 0x9b30ff, b.id, 0.26
          );
          if (p2 && sIdx === 2) {
            launchBossSwordWave(b, orig.x, orig.y, orig.z, b.yaw - 0.32, 0.18, speed * 0.94, 3.4, 20, dmg, 0x9b30ff, 0xff6b96);
            launchBossSwordWave(b, orig.x, orig.y, orig.z, b.yaw + 0.32, -0.18, speed * 0.94, 3.4, 20, dmg, 0x9b30ff, 0xff6b96);
          }
          if (sIdx === 3) {
            bossSkillVFX?.spawnImpactBurst(
              b.pos.x + Math.sin(b.yaw) * 2.4, b.pos.y + 0.15, b.pos.z + Math.cos(b.yaw) * 2.4,
              4.2, 0xff2a55, 0xd092ff, b.id, 0.42
            );
            if (!P.dead && Math.hypot(P.pos.x - b.pos.x, P.pos.z - b.pos.z) <= 4.6) {
              hurtPlayer(p2 ? 30 : 24);
            }
          }
          burst(orig.x, orig.y, orig.z, 18, 0xff3b6b, 9, 1.8);
        }
      } else {
        brakeBossVel(b, dt, true);
        updateBossGroundY(b, dt);
        b.lungeFactor = damp(b.lungeFactor, 0, 12, dt);
      }
      if (b.stateT >= 2.46) finishAttack(b, 1.45);
    } else if (id === 'judgment_cut') {
      brakeBossVel(b, dt, true);
      updateBossGroundY(b, dt);
      smoothTurnYaw(b, angToP, 6.5, cfg.maxYawRate, dt);
      if (b.attackSubT === 0) {
        b.attackSubT = 1;
        bossSkillVFX?.spawnCastCharge(b.pos.x, b.pos.y, b.pos.z, 3.6, 0.55, 0xff2a55, 0x9b30ff, b.id, b);
      }
      b.castCharge = clamp(b.stateT / 0.55, 0, 1);
      const count = p2 ? 5 : 3;
      if (b.stateT >= 0.55 + b.attackStep * 0.24 && b.attackStep < count) {
        const idx = b.attackStep;
        b.attackStep++;
        const spread = idx === 0 ? 0 : (idx * 2.15);
        const ang = (idx * 1.9) + t;
        const tx = P.pos.x + (idx === 0 ? 0 : Math.cos(ang) * Math.min(5.5, spread));
        const tz = P.pos.z + (idx === 0 ? 0 : Math.sin(ang) * Math.min(5.5, spread));
        const [cx, cz] = clampToArena(b, tx, tz, 2.0);
        spawnDome(cx, cz, p2 ? 3.5 : 3.2, 0.85, p2 ? 32 : 25, b.id);
        bossSkillVFX?.spawnSlashLine(
          cx, bossFloorY(b, cx, cz) + 1.5, cz,
          b.yaw + idx * 0.7, 0.25, (idx % 2 ? 0.62 : -0.62), 6.4, 1.1, 0xff2a55, 0xd092ff, b.id, 0.28
        );
        addShake(0.22);
      }
      // Final blade-snap launching a 3-way dimensional crimson wave fan!
      const snapT = 0.55 + count * 0.24 + 0.16;
      if (b.attackSubT === 1 && b.stateT >= snapT) {
        b.attackSubT = 2;
        addShake(0.45);
        const orig = getBossWeaponWaveOrigin(b, b.rig.kurogane, _vTip, 1.1, 1.95, 1.8);
        const fanOffsets = [-0.36, 0, 0.36];
        const fanRolls = [-0.38, 0.06, 0.38];
        for (let k = 0; k < 3; k++) {
          launchBossSwordWave(
            b, orig.x, orig.y, orig.z, b.yaw + fanOffsets[k], fanRolls[k],
            28, 3.6, 22, p2 ? 28 : 22, k === 1 ? 0xff2a55 : 0x9b30ff, 0xf2c8ff
          );
        }
        bossSkillVFX?.spawnSlashLine(orig.x, orig.y + 0.1, orig.z, b.yaw, 0.05, 0.08, 7.6, 1.35, 0xff2a55, 0xffffff, b.id, 0.26);
        burst(orig.x, orig.y, orig.z, 26, 0xd092ff, 11, 2.2);
      }
      if (b.stateT >= 0.55 + count * 0.24 + 0.95) finishAttack(b, 1.6);
    } else if (id === 'crimson_cyclone') {
      // Phase 2 Ultimate: smooth-ramped spinning scarlet blade storm + shockwave + pulsing outward crimson slash waves!
      if (b.stateT < 0.72) {
        brakeBossVel(b, dt, true);
        updateBossGroundY(b, dt);
        smoothTurnYaw(b, angToP, 7.0, cfg.maxYawRate, dt);
        b.castCharge = clamp(b.stateT / 0.72, 0, 1);
        if (b.attackStep === 0) {
          b.attackStep = 1;
          b.attackSubT = 0;
          spawnRing(b.pos.x, b.pos.z, 5.5, 0.72, 26, 0xff2a55, b.id);
          bossSkillVFX?.spawnCastCharge(b.pos.x, b.pos.y, b.pos.z, 4.6, 0.72, 0xff2a55, 0x9b30ff, b.id, b);
        }
      } else if (b.stateT < 2.1) {
        b.castCharge = 0;
        const spinRamp = smoothstep(0.72, 0.96, b.stateT) * (1 - smoothstep(1.88, 2.1, b.stateT));
        addSmoothSpinYaw(b, 15.0 * spinRamp, dt);
        const chaseSpd = 8.2 * spinRamp;
        moveBossVel(b, Math.sin(angToP) * chaseSpd, Math.cos(angToP) * chaseSpd, dt, 2.2);
        const [nx, nz] = clampToArena(b, b.pos.x + b.vx * dt, b.pos.z + b.vz * dt, 2.2);
        b.pos.x = nx; b.pos.z = nz;
        updateBossGroundY(b, dt);
        b.lungeFactor = spinRamp;
        if (b.attackStep === 1) {
          b.attackStep = 2;
          addShake(0.6);
          spawnShockwave(b.pos.x, b.pos.z, 21, 14.5, 30, 0xff2a55, b.id);
          bossSkillVFX?.spawnImpactBurst(b.pos.x, b.pos.y + 0.2, b.pos.z, 5.8, 0xff2a55, 0x9b30ff, b.id, 0.48);
          for (let k = 0; k < 6; k++) {
            const ang = b.yaw + (k / 6) * Math.PI * 2;
            launchBossSwordWave(
              b, b.pos.x + Math.sin(ang) * 1.4, b.pos.y + 1.35, b.pos.z + Math.cos(ang) * 1.4,
              ang, 0.14, 23, 3.4, 20, 24, k % 2 ? 0x9b30ff : 0xff2a55, 0xffc4dc
            );
          }
        } else if (b.attackStep >= 2 && b.attackStep < 5 && b.stateT >= 0.72 + (b.attackStep - 1) * 0.36) {
          // Outward pulsing crimson slash waves during blade storm!
          b.attackStep++;
          for (let k = 0; k < 2; k++) {
            const ang = b.yaw + k * Math.PI;
            launchBossSwordWave(
              b, b.pos.x + Math.sin(ang) * 1.5, b.pos.y + 1.35, b.pos.z + Math.cos(ang) * 1.5,
              ang, k === 0 ? 0.16 : -0.16, 25, 3.5, 20, 22, 0xff2a55, 0xd092ff
            );
          }
        }
        b.attackSubT += dt;
        if (b.attackSubT >= 0.22) {
          b.attackSubT = 0;
          bossSkillVFX?.spawnAfterimage(b.pos.x, b.pos.y, b.pos.z, b.yaw, b.hitHeight, 0xff2a55, 0x9b30ff, b.id, 0.34);
        }
        if (Math.random() < 0.5) burst(b.pos.x, b.pos.y + 1.5, b.pos.z, 6, 0xff2a55, 9, 2.0);
      } else {
        b.lungeFactor = 0;
        finishAttack(b, 1.75);
      }

    /* --- 2. LEVIATHAN (COMPACT 2.35m DEEP SEA KING MARTIAL ARTIST) MOVESET --- */
    } else if (id === 'tidal_geysers') {
      // Advancing Martial Punch & High-Kick Barrage at compact 2.8..4.0m duel distance!
      smoothTurnYaw(b, angToP, 9.2, cfg.maxYawRate, dt);
      const count = p2 ? 5 : 3;
      const totalDur = 0.45 + count * 0.42 + 0.85;
      const stalkRamp = smoothstep(0.0, 0.22, b.stateT) * (1 - smoothstep(totalDur - 0.36, totalDur, b.stateT));
      const dirX = Math.sin(angToP), dirZ = Math.cos(angToP);
      const tanX = dirZ * b.strafeDir, tanZ = -dirX * b.strafeDir;
      const advanceBlend = smoothstep(2.8, 4.2, distP);
      const backBlend = 1 - smoothstep(1.9, 2.8, distP);
      const targetRad = ((p2 ? 5.2 : 4.4) * advanceBlend - 2.2 * backBlend) * stalkRamp;
      const targetTan = (p2 ? 3.8 : 3.0) * (0.35 + 0.65 * (1 - advanceBlend)) * stalkRamp;
      moveBossVel(b, dirX * targetRad + tanX * targetTan, dirZ * targetRad + tanZ * targetTan, dt, 2.2);
      const [gnx, gnz] = clampToArena(b, b.pos.x + b.vx * dt, b.pos.z + b.vz * dt, 2.2);
      if (dt > 0) {
        b.vx = (gnx - b.pos.x) / dt;
        b.vz = (gnz - b.pos.z) / dt;
      }
      b.pos.x = gnx; b.pos.z = gnz;

      // Phase 2 Beat 4 (Jumping Spinning Tornado Kick mini-hop 1.92..2.22s!)
      if (p2 && b.stateT >= 1.92 && b.stateT <= 2.24) {
        const hopF = clamp((b.stateT - 1.92) / 0.32, 0, 1);
        const hopArc = Math.sin(hopF * Math.PI);
        b.airborne = hopArc;
        b.leapProgress = hopF;
        b.pos.y = bossFloorY(b, b.pos.x, b.pos.z) + hopArc * 1.25;
      } else {
        b.airborne = damp(b.airborne, 0, 16, dt);
        updateBossGroundY(b, dt);
      }

      if (b.attackSubT === 0) {
        b.attackSubT = 1;
        bossSkillVFX?.spawnCastCharge(b.pos.x, b.pos.y, b.pos.z, 2.3, 0.48, 0x38d8ff, 0x9ef8ff, b.id, b);
      }
      b.castCharge = clamp(b.stateT / 0.45, 0, 1);
      if (b.stateT >= 0.45 + b.attackStep * 0.42 && b.attackStep < count) {
        const strikeIdx = b.attackStep++;
        const strikeRolls = [-0.22, 0.16, 0.08, 0.12, 0.18];
        const sRoll = strikeRolls[strikeIdx] ?? 0.14;
        const strikePos = getSeaKingStrikePos(b, _vStrike, 1.25, 1.15);
        bossSkillVFX?.spawnSlashLine(
          strikePos.x, strikePos.y, strikePos.z,
          b.yaw, strikeIdx === 2 ? 0.35 : 0.08, sRoll, 3.4, 0.78, 0x38d8ff, 0xd8fcff, b.id, 0.22
        );
        launchBossSwordWave(
          b, strikePos.x, clamp(strikePos.y, b.pos.y + 1.05, b.pos.y + 1.5), strikePos.z,
          b.yaw, sRoll, 25, 2.4, 13.5, p2 ? 22 : 17, 0x38d8ff, 0xd8fcff
        );
        burst(strikePos.x, strikePos.y, strikePos.z, 12, 0x78f4ff, 9, 1.5);
        if (!P.dead && distP <= 3.7) hurtPlayer(p2 ? 18 : 14);
        const [cx, cz] = clampToArena(b, P.pos.x + rand(-1.5, 1.5), P.pos.z + rand(-1.5, 1.5), 2.0);
        spawnGeyser(cx, cz, p2 ? 3.1 : 2.8, 0.82, p2 ? 30 : 24, b.id);
      }
      if (b.stateT >= totalDur) {
        b.airborne = 0;
        finishAttack(b, 1.35);
      }
    } else if (id === 'frost_breath') {
      // Low crouching sweeping frost beam at compact mouth height (y + 1.55m) -> Agile 0.35s back-hop (1.2m arc)!
      const rotSpd = p2 ? 0.92 : 0.72;
      if (b.attackStep === 0) {
        b.attackStep = 1;
        b.attackSubT = 0;
        const startYaw = angToP - 0.82;
        let height = b.rig.seaKing ? 1.55 : 2.8;
        if (b.rig.seaKing && typeof b.rig.seaKing.getMouthWorldPos === 'function') {
          b.rig.seaKing.getMouthWorldPos(_vStrike);
          if (Number.isFinite(_vStrike.y)) {
            height = clamp(_vStrike.y - b.pos.y, 1.35, 1.85);
          }
        }
        b.sweepYaw = startYaw;
        spawnBeam(
          b.pos.x, b.pos.y + height, b.pos.z, startYaw, 21, 1.25,
          0.92, 1.85, p2 ? 28 : 22, 0x38d8ff, rotSpd, b.id, b, -0.82, height
        );
        bossSkillVFX?.spawnCastCharge(b.pos.x, b.pos.y, b.pos.z, 2.5, 0.92, 0x38d8ff, 0x9ef8ff, b.id, b);
      }
      if (b.stateT < 0.92) {
        brakeBossVel(b, dt, true);
        updateBossGroundY(b, dt);
        b.castCharge = clamp(b.stateT / 0.92, 0, 1);
        smoothTurnYaw(b, b.sweepYaw, 7.0, cfg.maxYawRate, dt);
      } else if (b.stateT < 2.77) {
        brakeBossVel(b, dt, true);
        updateBossGroundY(b, dt);
        b.castCharge = 0;
        const sweep = b.sweepYaw + clamp(b.stateT - 0.92, 0, 1.85) * rotSpd;
        smoothTurnYaw(b, sweep, 9.5, cfg.maxYawRate, dt);
      } else if (b.stateT < 3.12) {
        // Agile 0.35s Back-Hop (1.2m hop arc) to reset duel spacing!
        if (b.attackStep === 1) {
          b.attackStep = 2;
          b.leapTakeoffT = b.stateT;
          if (b.rig.seaKing?.stream) b.rig.seaKing.stream.visible = false;
          b.leapStart.copy(b.pos);
          const backX = b.pos.x - Math.sin(angToP) * 4.2 + Math.cos(angToP) * b.strafeDir * 1.6;
          const backZ = b.pos.z - Math.cos(angToP) * 4.2 - Math.sin(angToP) * b.strafeDir * 1.6;
          const [bx, bz] = clampToArena(b, backX, backZ, 2.4);
          b.leapTarget.set(bx, bossFloorY(b, bx, bz), bz);
          burst(b.pos.x, b.pos.y + 0.25, b.pos.z, 14, 0x78f4ff, 8, 1.6);
        }
        const prevX = b.pos.x, prevY = b.pos.y, prevZ = b.pos.z;
        const hopStart = Number.isFinite(b.leapTakeoffT) ? b.leapTakeoffT : 2.77;
        const f = clamp((b.stateT - hopStart) / Math.max(0.08, 3.12 - hopStart), 0, 1);
        const fh = f * f * (3 - 2 * f);
        const arc = Math.sin(f * Math.PI);
        b.pos.x = lerp(b.leapStart.x, b.leapTarget.x, fh);
        b.pos.z = lerp(b.leapStart.z, b.leapTarget.z, fh);
        b.pos.y = lerp(b.leapStart.y, b.leapTarget.y, fh) + arc * 1.2;
        b.airborne = arc;
        b.leapProgress = f;
        if (dt > 0) {
          b.vx = (b.pos.x - prevX) / dt;
          b.vz = (b.pos.z - prevZ) / dt;
          b.vy = (b.pos.y - prevY) / dt;
        }
        smoothTurnYaw(b, angToP, 8.5, cfg.maxYawRate, dt);
        if (b.attackSubT === 0 && f >= 0.45) {
          b.attackSubT = 1;
          bossSkillVFX?.spawnAfterimage(b.pos.x, b.pos.y, b.pos.z, b.yaw, 2.2, 0x38d8ff, 0x9ef8ff, b.id, 0.32);
        }
      } else {
        b.airborne = 0;
        b.vy = 0;
        brakeBossVel(b, dt, true);
        updateBossGroundY(b, dt);
        smoothTurnYaw(b, angToP, 7.0, cfg.maxYawRate, dt);
        if (b.stateT >= 3.30) finishAttack(b, 1.45);
      }
    } else if (id === 'tidal_ring') {
      // Compact 2.35m Agile Martial Artist Combo:
      // Sprint-In (0..0.32s) -> Left Jab (0.38s) -> Right Haymaker (0.56s) -> Spinning Roundhouse Kick Wave (0.78s)
      // -> P2 Dash-Step -> Left Uppercut (1.22s) -> Jumping Axe-Kick Slam (1.55s, 1.8m hop) -> Curved Sprint-Out!
      const waves = p2 ? 2 : 1;
      const runOutStart = waves === 2 ? 1.72 : 0.98;
      const totalDur = waves === 2 ? 2.48 : 1.76;
      const dirX = Math.sin(angToP), dirZ = Math.cos(angToP);
      const tanX = dirZ * b.strafeDir, tanZ = -dirX * b.strafeDir;

      if (b.attackStep === 0) {
        b.attackStep = 1;
        b.attackSubT = 0;
        b.strafeDir = -b.strafeDir;
        b.meleeTelegraphT = 0.38;
        b.meleeRadius = 3.8;
        b.meleeDmg = p2 ? 24 : 18;
        spawnRing(b.pos.x, b.pos.z, 3.2, 0.78, 0, 0x38d8ff, b.id);
        bossSkillVFX?.spawnCastCharge(b.pos.x, b.pos.y, b.pos.z, 2.2, 0.42, 0x38d8ff, 0x9ef8ff, b.id, b);
      }

      let useHopY = false;
      let hopYVal = 0;

      if (b.stateT < 0.32) {
        // Phase A: Agile Sprint-In Rush up to 10.2 m/s, stopping cleanly at 2.3m duel distance!
        smoothTurnYaw(b, angToP, 10.0, cfg.maxYawRate, dt);
        const rushRamp = smoothstep(0.0, 0.10, b.stateT) * (1 - smoothstep(0.24, 0.32, b.stateT));
        const rangeGate = smoothstep(2.0, 3.3, distP);
        const rushSpd = 10.2 * rushRamp * rangeGate;
        moveBossVel(b, dirX * rushSpd, dirZ * rushSpd, dt, 2.2);
        b.lungeFactor = damp(b.lungeFactor, rushRamp * (0.35 + 0.65 * rangeGate), 16, dt);
        const curSpd = Math.hypot(b.vx, b.vz);
        if ((b.attackSubT & 1) === 0 && b.stateT >= 0.10 && curSpd > 2.4) {
          b.attackSubT |= 1;
          bossSkillVFX?.spawnAfterimage(b.pos.x, b.pos.y, b.pos.z, b.yaw, 2.2, 0x38d8ff, 0x9ef8ff, b.id, 0.34);
        }
        if ((b.attackSubT & 2) === 0 && b.stateT >= 0.22 && curSpd > 2.4) {
          b.attackSubT |= 2;
          bossSkillVFX?.spawnAfterimage(b.pos.x, b.pos.y, b.pos.z, b.yaw, 2.2, 0x38d8ff, 0xd8fcff, b.id, 0.32);
        }
      } else if (waves === 2 && b.stateT >= 0.98 && b.stateT < 1.72) {
        // Phase C (P2): Dash-Step -> Left Uppercut (1.22s) -> Jumping Axe-Kick Slam (1.55s, 1.8m mini-hop arc!)
        smoothTurnYaw(b, angToP, 9.5, cfg.maxYawRate, dt);
        if (b.stateT < 1.24) {
          const stepRamp = smoothstep(0.98, 1.08, b.stateT) * (1 - smoothstep(1.16, 1.24, b.stateT));
          const stepGate = smoothstep(2.0, 3.2, distP);
          const stepSpd = 8.4 * stepRamp * stepGate;
          moveBossVel(b, dirX * stepSpd, dirZ * stepSpd, dt, 2.2);
          b.lungeFactor = damp(b.lungeFactor, stepRamp * (0.3 + 0.7 * stepGate), 14, dt);
          if ((b.attackSubT & 8) === 0 && b.stateT >= 1.06 && Math.hypot(b.vx, b.vz) > 2.2) {
            b.attackSubT |= 8;
            bossSkillVFX?.spawnAfterimage(b.pos.x, b.pos.y, b.pos.z, b.yaw, 2.2, 0x9ef8ff, 0x38d8ff, b.id, 0.32);
          }
        } else if (b.stateT < 1.58) {
          // Smooth 1.8m Jumping Axe-Kick mini-hop arc!
          const hopU = clamp((b.stateT - 1.26) / 0.32, 0, 1);
          const hopArc = Math.sin(hopU * Math.PI);
          b.airborne = hopArc;
          b.leapProgress = hopU;
          useHopY = true;
          hopYVal = hopArc * 1.8;
          const carryGate = smoothstep(2.1, 3.4, distP);
          const carrySpd = 4.6 * carryGate * Math.sin(hopU * Math.PI);
          moveBossVel(b, dirX * carrySpd, dirZ * carrySpd, dt, 2.2);
          b.lungeFactor = damp(b.lungeFactor, hopArc * 0.7, 14, dt);
          if ((b.attackSubT & 64) === 0 && hopU >= 0.48) {
            b.attackSubT |= 64;
            bossSkillVFX?.spawnAfterimage(b.pos.x, b.pos.y, b.pos.z, b.yaw, 2.2, 0x9ef8ff, 0xffffff, b.id, 0.30);
          }
        } else {
          b.airborne = 0;
          brakeBossVel(b, dt, false);
          b.lungeFactor = damp(b.lungeFactor, 0, 14, dt);
        }
      } else if (b.stateT >= runOutStart) {
        // Phase D: Agile Hit-and-Run Curved Sprint-Out (7.8 m/s, arena-safe!)
        b.airborne = 0;
        const runOutRamp = smoothstep(runOutStart, runOutStart + 0.14, b.stateT) * (1 - smoothstep(totalDur - 0.16, totalDur, b.stateT));
        const hx = b.pos.x - b.homeX, hz = b.pos.z - b.homeZ;
        const distHomeNow = Math.hypot(hx, hz);
        const wallAvoid = smoothstep(b.arenaRadius - 7.5, b.arenaRadius - 2.4, distHomeNow);
        const inX = distHomeNow > 0.1 ? -hx / distHomeNow : 0;
        const inZ = distHomeNow > 0.1 ? -hz / distHomeNow : 0;
        let outX = tanX * 0.82 - dirX * 0.56 + inX * (wallAvoid * 1.2);
        let outZ = tanZ * 0.82 - dirZ * 0.56 + inZ * (wallAvoid * 1.2);
        const outLen = Math.hypot(outX, outZ) || 1;
        outX /= outLen;
        outZ /= outLen;
        const outSpd = 7.8 * runOutRamp;
        moveBossVel(b, outX * outSpd, outZ * outSpd, dt, 2.2);
        b.lungeFactor = damp(b.lungeFactor, 0.5 * runOutRamp, 12, dt);
        smoothTurnYaw(b, angToP + b.strafeDir * 0.52 * runOutRamp, 7.0, cfg.maxYawRate, dt);
        if ((b.attackSubT & 16) === 0 && b.stateT >= runOutStart + 0.16 && Math.hypot(b.vx, b.vz) > 3.2) {
          b.attackSubT |= 16;
          bossSkillVFX?.spawnAfterimage(b.pos.x, b.pos.y, b.pos.z, b.yaw, 2.2, 0x38d8ff, 0x9ef8ff, b.id, 0.34);
        }
      } else {
        // Planted martial combo beat (subtle step-in to maintain 2.4m boxing range)
        smoothTurnYaw(b, angToP, 9.5, cfg.maxYawRate, dt);
        const microGate = smoothstep(2.5, 4.0, distP);
        moveBossVel(b, dirX * (2.6 * microGate), dirZ * (2.6 * microGate), dt, 2.2);
        b.lungeFactor = damp(b.lungeFactor, 0, 14, dt);
      }

      const [tnx, tnz] = clampToArena(b, b.pos.x + b.vx * dt, b.pos.z + b.vz * dt, 2.2);
      if (dt > 0) {
        b.vx = (tnx - b.pos.x) / dt;
        b.vz = (tnz - b.pos.z) / dt;
      }
      b.pos.x = tnx; b.pos.z = tnz;
      if (useHopY) {
        const fy = bossFloorY(b, b.pos.x, b.pos.z);
        const prevY = b.pos.y;
        b.pos.y = fy + hopYVal;
        if (dt > 0) b.vy = (b.pos.y - prevY) / dt;
      } else {
        b.vy = damp(b.vy, 0, 14, dt);
        updateBossGroundY(b, dt);
      }

      // Beat 1 (0.38s): Left Jab — crisp cyan fist flash + sparks + close melee hit (r <= 3.6m)
      if ((b.attackSubT & 32) === 0 && b.stateT >= 0.38) {
        b.attackSubT |= 32;
        addShake(0.24);
        const sPos = getSeaKingStrikePos(b, _vStrike, 1.38, 1.15);
        bossSkillVFX?.spawnSlashLine(sPos.x, sPos.y, sPos.z, b.yaw, 0.04, -0.18, 2.9, 0.65, 0x38d8ff, 0xffffff, b.id, 0.20);
        burst(sPos.x, sPos.y, sPos.z, 14, 0x78f4ff, 9, 1.5);
        if (!b.meleeDodged && !P.dead && distP <= 3.6) hurtPlayer(p2 ? 18 : 14);
        b.meleeTelegraphT = 0.18;
        b.meleeDodged = false;
      }

      // Beat 2 (0.56s): Right Straight Haymaker — heavy sonic punch impact + forward shock burst (r <= 3.8m)
      if ((b.attackSubT & 4) === 0 && b.stateT >= 0.56) {
        b.attackSubT |= 4;
        addShake(0.40);
        const sPos = getSeaKingStrikePos(b, _vStrike, 1.32, 1.25);
        bossSkillVFX?.spawnSlashLine(sPos.x, sPos.y, sPos.z, b.yaw, 0.05, 0.24, 3.8, 0.88, 0x38d8ff, 0xffffff, b.id, 0.24);
        bossSkillVFX?.spawnImpactBurst(sPos.x, sPos.y, sPos.z, 2.2, 0x38d8ff, 0xd8fcff, b.id, 0.34);
        burst(sPos.x, sPos.y, sPos.z, 22, 0x78f4ff, 11, 1.9);
        if (!b.meleeDodged && !P.dead && distP <= 3.8) hurtPlayer(p2 ? 24 : 18);
        b.meleeTelegraphT = 0.22;
        b.meleeDodged = false;
      }

      // Beat 3 (0.78s): Explosive Spinning Roundhouse Kick — cyan crescent kick wave (roll: 0.12, y + 1.15m) + shockwave!
      if (b.attackStep === 1 && b.stateT >= 0.78) {
        b.attackStep = 2;
        b.meleeTelegraphT = 0;
        addShake(0.56);
        const sPos = getSeaKingStrikePos(b, _vStrike, 1.15, 1.3);
        launchBossSwordWave(b, sPos.x, b.pos.y + 1.15, sPos.z, b.yaw, 0.12, 24, 3.1, 18, p2 ? 26 : 20, 0x38d8ff, 0xd8fcff);
        bossSkillVFX?.spawnSlashLine(sPos.x, b.pos.y + 1.15, sPos.z, b.yaw, 0.04, 0.12, 4.4, 0.95, 0x38d8ff, 0xffffff, b.id, 0.24);
        spawnShockwave(b.pos.x, b.pos.z, 19, 13.5, p2 ? 28 : 22, 0x4ae8ff, b.id);
        bossSkillVFX?.spawnImpactBurst(b.pos.x, b.pos.y + 0.12, b.pos.z, 3.6, 0x4ae8ff, 0xd8fcff, b.id, 0.42);
        burst(sPos.x, b.pos.y + 1.15, sPos.z, 30, 0x78f4ff, 11, 2.2);
        if (!b.meleeDodged && !P.dead && distP <= 3.9) hurtPlayer(p2 ? 24 : 18);
      }

      // Phase 2 Beat 4 (1.22s): Left Rising Uppercut!
      if (waves === 2 && (b.attackSubT & 128) === 0 && b.stateT >= 1.22) {
        b.attackSubT |= 128;
        addShake(0.36);
        const sPos = getSeaKingStrikePos(b, _vStrike, 1.48, 1.2);
        bossSkillVFX?.spawnSlashLine(sPos.x, sPos.y, sPos.z, b.yaw, 0.48, 0.06, 3.5, 0.80, 0x9ef8ff, 0xffffff, b.id, 0.22);
        burst(sPos.x, sPos.y, sPos.z, 18, 0x9ef8ff, 10, 1.8);
        if (!P.dead && distP <= 3.7) hurtPlayer(24);
      }

      // Phase 2 Beat 5 (1.55s): Jumping Axe-Kick Slam — crushing shockwave + forward kick wave!
      if (waves === 2 && b.attackStep === 2 && b.stateT >= 1.55) {
        b.attackStep = 3;
        addShake(0.64);
        const sPos = getSeaKingStrikePos(b, _vStrike, 1.18, 1.25);
        launchBossSwordWave(b, sPos.x, b.pos.y + 1.18, sPos.z, b.yaw, 0.06, 26, 3.3, 20, 30, 0x9ef8ff, 0xffffff);
        bossSkillVFX?.spawnSlashLine(sPos.x, b.pos.y + 1.25, sPos.z, b.yaw, 0.06, 0.06, 4.6, 1.05, 0x9ef8ff, 0x38d8ff, b.id, 0.26);
        if (!P.dead && distP <= 4.0) hurtPlayer(28);
        spawnShockwave(b.pos.x, b.pos.z, 21, 15.0, 32, 0x9ef8ff, b.id);
        bossSkillVFX?.spawnImpactBurst(b.pos.x, b.pos.y + 0.12, b.pos.z, 4.4, 0x9ef8ff, 0x38d8ff, b.id, 0.46);
        burst(b.pos.x, b.pos.y + 0.6, b.pos.z, 34, 0x38d8ff, 12, 2.4);
      }

      b.castCharge = b.stateT < 0.38 ? clamp(b.stateT / 0.38, 0, 1) : 0;
      if (b.stateT >= totalDur) {
        b.airborne = 0;
        finishAttack(b, 1.35);
      }
    } else if (id === 'ice_meteors') {
      // Acrobatic High Leap (0.22..0.96s, 4.8m arc) -> Aerial Meteor Diving Heel-Kick Slam (0.96s) + 5-7 Ice Meteors!
      const totalMeteors = p2 ? 7 : 5;
      if (b.attackStep === 0) {
        b.attackStep = 1;
        b.attackSubT = 0;
        b.leapStart.copy(b.pos);
        const [cx, cz] = clampToArena(b, P.pos.x, P.pos.z, 2.4);
        b.leapTarget.set(cx, bossFloorY(b, cx, cz), cz);
        spawnRing(cx, cz, 4.2, 0.96, p2 ? 34 : 26, 0x52e6ff, b.id);
        bossSkillVFX?.spawnCastCharge(b.pos.x, b.pos.y, b.pos.z, 2.4, 0.30, 0x52e6ff, 0xd8fcff, b.id, b);
      }
      if (b.stateT < 0.22) {
        // Coiled spring crouch — keep leapStart synced to post-brake pos for 0 takeoff pop!
        brakeBossVel(b, dt, true);
        updateBossGroundY(b, dt);
        b.leapStart.copy(b.pos);
        smoothTurnYaw(b, angToP, 9.0, cfg.maxYawRate, dt);
        b.castCharge = clamp(b.stateT / 0.22, 0, 1);
        b.airborne = 0;
      } else if (b.attackStep === 1) {
        // Real Parabolic Anime Leap toward player (arc * 4.8m, mid-air 2.2m cyan afterimages!)
        b.castCharge = 0;
        if ((b.attackSubT & 16) === 0) {
          b.attackSubT |= 16;
          b.leapStart.copy(b.pos);
          b.leapTakeoffT = b.stateT;
        }
        const prevX = b.pos.x, prevY = b.pos.y, prevZ = b.pos.z;
        const leapStartT = Number.isFinite(b.leapTakeoffT) ? b.leapTakeoffT : 0.22;
        const f = clamp((b.stateT - leapStartT) / Math.max(0.10, 0.96 - leapStartT), 0, 1);
        const fh = f * f * (3 - 2 * f);
        const s = Math.sin(f * Math.PI);
        const arc = s * (0.78 + 0.22 * s);
        b.pos.x = lerp(b.leapStart.x, b.leapTarget.x, fh);
        b.pos.z = lerp(b.leapStart.z, b.leapTarget.z, fh);
        b.pos.y = lerp(b.leapStart.y, b.leapTarget.y, fh) + arc * 4.8;
        b.airborne = arc;
        b.leapProgress = f;
        if (dt > 0) {
          b.vx = (b.pos.x - prevX) / dt;
          b.vz = (b.pos.z - prevZ) / dt;
          b.vy = (b.pos.y - prevY) / dt;
        }
        smoothTurnYaw(b, angToP, 8.5, cfg.maxYawRate, dt);
        const imgCount = b.attackSubT & 15;
        if ((imgCount === 0 && f >= 0.24) || (imgCount === 1 && f >= 0.54) || (imgCount === 2 && f >= 0.80)) {
          b.attackSubT = (b.attackSubT & ~15) | (imgCount + 1);
          bossSkillVFX?.spawnAfterimage(b.pos.x, b.pos.y, b.pos.z, b.yaw, 2.2, 0x38d8ff, 0xd8fcff, b.id, 0.34);
        }
        if (f >= 1) {
          // 0.96s Meteor Diving Heel-Kick Slam!
          b.attackStep = 2;
          b.pos.y = b.leapTarget.y;
          b.airborne = 0;
          b.leapProgress = 1;
          b.vy = 0; b.vx = 0; b.vz = 0;
          addShake(0.76);
          const sPos = getSeaKingStrikePos(b, _vStrike, 1.12, 1.15);
          bossSkillVFX?.spawnSlashLine(sPos.x, b.pos.y + 1.2, sPos.z, b.yaw, 0.05, 0.08, 4.8, 1.1, 0x52e6ff, 0xffffff, b.id, 0.28);
          spawnShockwave(b.pos.x, b.pos.z, 20, 14.5, p2 ? 30 : 24, 0x52e6ff, b.id);
          bossSkillVFX?.spawnImpactBurst(b.pos.x, b.pos.y + 0.14, b.pos.z, 4.8, 0x52e6ff, 0xd8fcff, b.id, 0.48);
          burst(b.pos.x, b.pos.y + 0.7, b.pos.z, 46, 0x78f4ff, 13, 2.8);
        }
      } else {
        // Post-slam cascading 5-7 jagged ice meteors around arena!
        brakeBossVel(b, dt, true);
        updateBossGroundY(b, dt);
        smoothTurnYaw(b, angToP, 7.5, cfg.maxYawRate, dt);
        const spawned = b.attackStep - 2;
        if (spawned < totalMeteors && b.stateT >= 0.96 + spawned * 0.18) {
          const k = spawned;
          b.attackStep++;
          const ang = (k / totalMeteors) * Math.PI * 2 + b.yaw;
          const rad = 4.5 + (k % 3) * 3.4;
          const tx = k % 3 === 0 ? P.pos.x + rand(-1.5, 1.5) : b.pos.x + Math.sin(ang) * rad;
          const tz = k % 3 === 0 ? P.pos.z + rand(-1.5, 1.5) : b.pos.z + Math.cos(ang) * rad;
          const [cx, cz] = clampToArena(b, tx, tz, 2.2);
          spawnMeteor(cx, cz, 3.1, 0.88, p2 ? 32 : 26, 0x52e6ff, b.id, false);
        }
        if (b.stateT >= 0.96 + totalMeteors * 0.18 + 0.75) finishAttack(b, 1.55);
      }

    /* --- 3. SOLARIS TITAN (COLOSSAL SOLAR GREATSWORD) MOVESET --- */
    } else if (id === 'triple_slam') {
      // 3-Hit Colossal Solar Greatsword Cleave (0.65, +stepDur, +2*stepDur) with weighty 1.6m forward step-in!
      // Beat 0: Diagonal Right Cleave, Beat 1: Reverse Backhand Cleave, Beat 2: Two-Handed Overhead Slam!
      smoothTurnYaw(b, angToP, 4.8, cfg.maxYawRate, dt);
      const slams = 3;
      const stepDur = p2 ? 0.68 : 0.78;
      const impact = 0.65 + b.attackStep * stepDur;
      const stepLead = 0.26;
      b.castCharge = b.stateT < 0.65 ? clamp(b.stateT / 0.65, 0, 1) : 0;

      if (b.attackStep < slams && b.stateT > impact - stepLead) {
        const oldX = b.pos.x, oldZ = b.pos.z;
        const progress = clamp(1 + (b.stateT - impact) / stepLead, 0, 1);
        const previous = clamp(1 + (b.stateT - dt - impact) / stepLead, 0, 1);
        const stepGate = smoothstep(4.2, 6.2, distP);
        const travel = 1.6 * stepGate * (progress * progress * (3 - 2 * progress) - previous * previous * (3 - 2 * previous));
        const [nx, nz] = clampToArena(b, b.pos.x + Math.sin(b.yaw) * travel, b.pos.z + Math.cos(b.yaw) * travel, 2.5);
        b.pos.x = nx; b.pos.z = nz;
        updateBossGroundY(b, dt);
        if (dt > 0) {
          b.vx = (nx - oldX) / dt;
          b.vz = (nz - oldZ) / dt;
        }
        b.lungeFactor = Math.sin(progress * Math.PI) * (0.4 + 0.6 * stepGate);
        if (b.stateT >= impact) {
          const beat = b.attackStep++;
          addShake(beat === 2 ? 0.85 : 0.70);
          const rolls = [0.48, -0.22, 0.04];
          const wRoll = rolls[beat] ?? 0.04;
          const orig = getBossWeaponWaveOrigin(b, b.rig.sonarTitan, _vTip, 1.25, 2.45, 3.2);
          launchBossSwordWave(
            b, orig.x, orig.y, orig.z, b.yaw, wRoll,
            24 + beat * 2, 5.0 + beat * 0.55, 24, p2 ? 36 : 30, 0xffc838, 0xfff4b8
          );
          bossSkillVFX?.spawnSlashLine(
            orig.x, orig.y + 1.2, orig.z,
            b.yaw, beat === 2 ? 0.02 : 0.12, wRoll, 10.2 + beat * 1.1, 1.85 + beat * 0.2, 0xffc838, 0xfff4b8, b.id, 0.32
          );
          spawnShockwave(b.pos.x, b.pos.z, 22, p2 ? 15.0 : 13.0, p2 ? 36 : 30, 0xffc838, b.id);
          bossSkillVFX?.spawnImpactBurst(b.pos.x, b.pos.y + 0.15, b.pos.z, 5.8 + beat * 0.6, 0xffc838, 0xfff0a0, b.id, 0.48);
          burst(orig.x, orig.y, orig.z, 42, 0xffd858, 12, 2.6);
          if (Math.hypot(P.pos.x - b.pos.x, P.pos.z - b.pos.z) < 5.2 && !P.dead) {
            hurtPlayer(p2 ? 38 : 32);
          }
        }
      } else {
        brakeBossVel(b, dt, true);
        updateBossGroundY(b, dt);
        b.lungeFactor = damp(b.lungeFactor, 0, 12, dt);
      }
      if (b.stateT >= 0.65 + slams * stepDur + 0.75) finishAttack(b, 1.65);
    } else if (id === 'solar_beam') {
      brakeBossVel(b, dt, true);
      updateBossGroundY(b, dt);
      if (b.attackStep === 0) {
        b.attackStep = 1;
        const startYaw = angToP - 0.75;
        b.sweepYaw = startYaw;
        const hasSwordRig = !!(b.rig.sonarTitan && typeof b.rig.sonarTitan.getSwordTipWorldPos === 'function');
        let bx = b.pos.x, by = b.pos.y + 5.6, bz = b.pos.z;
        if (hasSwordRig) {
          b.rig.sonarTitan.getSwordTipWorldPos(_vTip);
          if (Number.isFinite(_vTip.x) && Number.isFinite(_vTip.y) && Number.isFinite(_vTip.z)) {
            bx = _vTip.x; by = _vTip.y; bz = _vTip.z;
          }
        }
        spawnBeam(
          bx, by, bz, startYaw, 24, 1.55,
          0.95, 2.3, p2 ? 38 : 30, 0xffd042, p2 ? 0.85 : 0.65, b.id, b, -0.75, 5.6, hasSwordRig
        );
        bossSkillVFX?.spawnCastCharge(b.pos.x, b.pos.y, b.pos.z, 5.6, 0.95, 0xffd042, 0xfff0a0, b.id, b);
      } else if (b.attackStep === 1 && b.stateT >= 0.95) {
        // Opening horizontal solar sword wave projected from raised greatsword!
        b.attackStep = 2;
        addShake(0.55);
        const orig = getBossWeaponWaveOrigin(b, b.rig.sonarTitan, _vTip, 1.35, 2.4, 3.2);
        launchBossSwordWave(b, orig.x, orig.y, orig.z, b.yaw, 0.10, 25, 5.6, 24, p2 ? 34 : 28, 0xffd042, 0xfff4b8);
        bossSkillVFX?.spawnSlashLine(orig.x, orig.y + 0.8, orig.z, b.yaw, 0.04, 0.12, 10.5, 1.85, 0xffd042, 0xffffff, b.id, 0.30);
      }
      if (b.stateT < 0.95) {
        b.castCharge = clamp(b.stateT / 0.95, 0, 1);
        smoothTurnYaw(b, b.sweepYaw, 5.5, cfg.maxYawRate, dt);
      } else if (b.stateT < 3.25) {
        b.castCharge = 0;
        const spinRamp = smoothstep(0.95, 1.22, b.stateT) * (1 - smoothstep(3.05, 3.25, b.stateT));
        addSmoothSpinYaw(b, (p2 ? 0.72 : 0.52) * spinRamp, dt);
      } else {
        smoothTurnYaw(b, angToP, 4.0, cfg.maxYawRate, dt);
      }
      if (b.stateT >= 3.45) finishAttack(b, 1.65);
    } else if (id === 'boulder_barrage') {
      brakeBossVel(b, dt, true);
      updateBossGroundY(b, dt);
      smoothTurnYaw(b, angToP, 4.2, cfg.maxYawRate, dt);
      if (b.attackSubT === 0) {
        b.attackSubT = 1;
        bossSkillVFX?.spawnCastCharge(b.pos.x, b.pos.y, b.pos.z, 5.4, 0.65, 0xffb838, 0xfff0a0, b.id, b);
      }
      b.castCharge = clamp(b.stateT / 0.45, 0, 1);
      const count = p2 ? 8 : 5;
      if (b.stateT >= 0.45 + b.attackStep * 0.30 && b.attackStep < count) {
        const k = b.attackStep++;
        const roll = k % 2 === 0 ? 0.42 : -0.42;
        const orig = getBossWeaponWaveOrigin(b, b.rig.sonarTitan, _vTip, 1.25, 2.4, 3.0);
        launchBossSwordWave(
          b, orig.x, orig.y, orig.z, b.yaw + (k % 2 === 0 ? -0.10 : 0.10), roll,
          25, 4.2, 22, p2 ? 32 : 26, 0xffc838, 0xfff0a0
        );
        bossSkillVFX?.spawnSlashLine(orig.x, orig.y + 1.0, orig.z, b.yaw, 0.18, roll, 8.8, 1.45, 0xffc838, 0xfff4b8, b.id, 0.24);
        const tx = k % 2 === 0 ? P.pos.x + rand(-2, 2) : b.homeX + rand(-14, 14);
        const tz = k % 2 === 0 ? P.pos.z + rand(-2, 2) : b.homeZ + rand(-14, 14);
        const [cx, cz] = clampToArena(b, tx, tz, 2.5);
        spawnMeteor(cx, cz, 3.6, 0.98, p2 ? 40 : 32, 0xffb838, b.id, false);
      }
      if (b.stateT >= 0.45 + count * 0.30 + 1.05) finishAttack(b, 1.6);
    } else if (id === 'solar_cross') {
      // Phase 2 Overdrive Ultimate: Giant Golden X Sword-Wave Cross -> Rotating 4-Beam Solar Whirlwind!
      brakeBossVel(b, dt, true);
      updateBossGroundY(b, dt);
      if (b.attackStep === 0) {
        b.attackStep = 1;
        addShake(0.75);
        bossSkillVFX?.spawnCastCharge(b.pos.x, b.pos.y, b.pos.z, 6.5, 1.05, 0xffd848, 0xfff4b8, b.id, b);
        for (let k = 0; k < 4; k++) {
          const baseYaw = b.yaw + (k * Math.PI) / 2;
          spawnBeam(
            b.pos.x, b.pos.y + 5.4, b.pos.z, baseYaw, 23, 1.35,
            1.05, 3.7, 40, 0xffd848, 0.56, b.id, b, (k * Math.PI) / 2, 5.4
          );
        }
      } else if (b.attackStep === 1 && b.stateT >= 1.05) {
        b.attackStep = 2;
        addShake(0.85);
        const orig = getBossWeaponWaveOrigin(b, b.rig.sonarTitan, _vTip, 1.35, 2.5, 3.2);
        // Giant Golden X Sword-Wave Cross!
        launchBossSwordWave(b, orig.x, orig.y, orig.z, b.yaw, 0.68, 26, 5.8, 25, 38, 0xffd848, 0xffffff);
        launchBossSwordWave(b, orig.x, orig.y, orig.z, b.yaw, -0.68, 26, 5.8, 25, 38, 0xffd848, 0xffffff);
        bossSkillVFX?.spawnSlashLine(orig.x, orig.y + 1.0, orig.z, b.yaw, 0.14, 0.68, 12.0, 2.0, 0xffd848, 0xffffff, b.id, 0.34);
        bossSkillVFX?.spawnSlashLine(orig.x, orig.y + 1.0, orig.z, b.yaw, -0.14, -0.68, 12.0, 2.0, 0xffd848, 0xffffff, b.id, 0.34);
        bossSkillVFX?.spawnImpactBurst(b.pos.x, b.pos.y + 0.2, b.pos.z, 6.8, 0xffd848, 0xffffff, b.id, 0.50);
      }
      b.castCharge = b.stateT < 1.05 ? clamp(b.stateT / 1.05, 0, 1) : 0;
      const spinRamp = smoothstep(0.85, 1.35, b.stateT) * (1 - smoothstep(4.55, 4.95, b.stateT));
      addSmoothSpinYaw(b, 0.56 * spinRamp, dt);
      if (b.stateT >= 4.95) finishAttack(b, 1.9);

    /* --- 4. DRAGON NEMESIS MOVESET --- */
    } else if (id === 'hellfire_fissures') {
      brakeBossVel(b, dt, true);
      updateBossGroundY(b, dt);
      smoothTurnYaw(b, angToP, 6.0, cfg.maxYawRate, dt);
      if (b.attackSubT === 0) {
        b.attackSubT = 1;
        bossSkillVFX?.spawnCastCharge(b.pos.x, b.pos.y, b.pos.z, 5.0, 0.45, 0xff5218, 0xffae2b, b.id, b);
      }
      b.castCharge = b.stateT < 0.38 ? clamp(b.stateT / 0.38, 0, 1) : 0;
      if (b.attackStep === 0 && b.stateT >= 0.38) {
        b.attackStep = 1;
        const fwdX = Math.sin(b.yaw), fwdZ = Math.cos(b.yaw);
        const hitX = b.pos.x + fwdX * 3.2;
        const hitZ = b.pos.z + fwdZ * 3.2;
        const orig = getBossWeaponWaveOrigin(b, b.rig.nemesis, _vTip, 1.25, 2.4, 3.0);
        // Blazing central vertical sword wave straight from blade tip + molten fissures!
        launchBossSwordWave(b, orig.x, orig.y, orig.z, b.yaw, 0.04, 27, 4.8, 24, p2 ? 40 : 32, 0xff5218, 0xffe478);
        bossSkillVFX?.spawnSlashLine(
          hitX, b.pos.y + 3.4, hitZ,
          b.yaw, 0.0, 0.05, 9.6, 1.85, 0xff5218, 0xffe478, b.id, 0.32
        );
        bossSkillVFX?.spawnImpactBurst(
          hitX, b.pos.y + 0.15, hitZ,
          5.2, 0xff5218, 0xffd25a, b.id, 0.48
        );
        burst(hitX, b.pos.y + 1.0, hitZ, 34, 0xff6418, 12, 2.8);
        const angles = p2 ? [-0.62, -0.31, 0, 0.31, 0.62] : [-0.46, 0, 0.46];
        for (let i = 0; i < angles.length; i++) {
          spawnFissure(b.pos.x, b.pos.z, b.yaw + angles[i], 19, 2.35, 0.78 + i * 0.1, p2 ? 42 : 34, b.id, p2);
        }
        addShake(0.45);
      }
      if (b.stateT >= 1.95) finishAttack(b, 1.5);
    } else if (id === 'meteor_leap') {
      if (b.attackStep === 0) {
        b.attackStep = 1;
        b.attackSubT = 0;
        b.leapStart.copy(b.pos);
        const [cx, cz] = clampToArena(b, P.pos.x, P.pos.z, 2.5);
        b.leapTarget.set(cx, bossFloorY(b, cx, cz), cz);
        spawnRing(cx, cz, 5.8, 1.05, p2 ? 48 : 38, 0xff5218, b.id);
        bossSkillVFX?.spawnAfterimage(b.pos.x, b.pos.y, b.pos.z, b.yaw, b.hitHeight, 0xff5218, 0xffae2b, b.id, 0.44);
        burst(b.pos.x, b.pos.y + 1.0, b.pos.z, 36, 0xff6418, 11, 3.2);
      } else if (b.attackStep === 1) {
        const prevX = b.pos.x, prevY = b.pos.y, prevZ = b.pos.z;
        const f = clamp(b.stateT / 1.05, 0, 1);
        const fh = f * f * (3 - 2 * f);
        const s = Math.sin(f * Math.PI);
        const arc = s * (0.72 + 0.28 * s);
        b.pos.x = lerp(b.leapStart.x, b.leapTarget.x, fh);
        b.pos.z = lerp(b.leapStart.z, b.leapTarget.z, fh);
        b.pos.y = lerp(b.leapStart.y, b.leapTarget.y, fh) + arc * 14.5;
        b.airborne = arc;
        b.leapProgress = f;
        if (dt > 0) {
          b.vx = (b.pos.x - prevX) / dt;
          b.vz = (b.pos.z - prevZ) / dt;
          b.vy = (b.pos.y - prevY) / dt;
        }
        smoothTurnYaw(b, angToP, 6.0, cfg.maxYawRate, dt);
        if ((b.attackSubT === 0 && f >= 0.22) || (b.attackSubT === 1 && f >= 0.50) || (b.attackSubT === 2 && f >= 0.78)) {
          b.attackSubT++;
          bossSkillVFX?.spawnAfterimage(b.pos.x, b.pos.y, b.pos.z, b.yaw, b.hitHeight, 0xff5218, 0xffae2b, b.id, 0.38);
        }
        if (f >= 1) {
          b.attackStep = 2;
          b.pos.y = b.leapTarget.y;
          b.airborne = 0;
          b.leapProgress = 1;
          b.vy = 0; b.vx = 0; b.vz = 0;
          addShake(0.88);
          const fwdX = Math.sin(b.yaw), fwdZ = Math.cos(b.yaw);
          const orig = getBossWeaponWaveOrigin(b, b.rig.nemesis, _vTip, 1.25, 2.35, 2.8);
          // Twin cross-fire molten sword waves on landing slam!
          launchBossSwordWave(b, orig.x, orig.y, orig.z, b.yaw - 0.24, 0.46, 25, 4.5, 22, p2 ? 38 : 30, 0xff5818, 0xffe478);
          launchBossSwordWave(b, orig.x, orig.y, orig.z, b.yaw + 0.24, -0.46, 25, 4.5, 22, p2 ? 38 : 30, 0xff5818, 0xffe478);
          bossSkillVFX?.spawnSlashLine(
            b.pos.x + fwdX * 2.8, b.pos.y + 3.2, b.pos.z + fwdZ * 2.8,
            b.yaw, 0.0, 0.04, 11.2, 2.1, 0xff5818, 0xffe478, b.id, 0.34
          );
          spawnShockwave(b.pos.x, b.pos.z, 21, 14.5, p2 ? 40 : 32, 0xff5818, b.id);
          bossSkillVFX?.spawnImpactBurst(b.pos.x, b.pos.y + 0.15, b.pos.z, 6.5, 0xff5818, 0xffd25a, b.id, 0.52);
          burst(b.pos.x, b.pos.y + 0.8, b.pos.z, 65, 0xff7020, 14, 3.5);
          if (p2) spawnHazard(b.pos.x, b.pos.z, 4.2, 12, 11, 0xff420a, b.id);
        }
      } else {
        brakeBossVel(b, dt, true);
        updateBossGroundY(b, dt);
        smoothTurnYaw(b, angToP, 5.0, cfg.maxYawRate, dt);
        if (b.stateT >= 1.75) finishAttack(b, 1.55);
      }
    } else if (id === 'inferno_nova') {
      // Synced cleanly to Nemesis's Sword-Plunge Awakening (0..0.92s hoist -> 0.92..1.35s plunge -> 1.35s detonation)!
      brakeBossVel(b, dt, true);
      updateBossGroundY(b, dt);
      smoothTurnYaw(b, angToP, 4.5, cfg.maxYawRate, dt);
      if (b.attackStep === 0) {
        b.attackStep = 1;
        const rad = p2 ? 15.0 : 13.0;
        bossSkillVFX?.spawnCastCharge(b.pos.x, b.pos.y, b.pos.z, 7.6, 1.35, 0xff320a, 0xffae2b, b.id, b);
        spawnRing(b.pos.x, b.pos.z, rad, 1.35, p2 ? 54 : 44, 0xff320a, b.id, () => {
          addShake(0.95);
          bossSkillVFX?.spawnImpactBurst(b.pos.x, b.pos.y + 0.2, b.pos.z, 9.2, 0xff5a18, 0xffe478, b.id, 0.55);
          burst(b.pos.x, b.pos.y + 2.0, b.pos.z, 85, 0xff5a18, 16, 4.0);
          // Radial blazing flame sword waves unleashed from the Sword-Plunge detonation!
          const waveCount = p2 ? 8 : 6;
          for (let k = 0; k < waveCount; k++) {
            const ang = b.yaw + (k / waveCount) * Math.PI * 2;
            launchBossSwordWave(
              b, b.pos.x + Math.sin(ang) * 1.8, b.pos.y + 1.35, b.pos.z + Math.cos(ang) * 1.8,
              ang, k % 2 === 0 ? 0.34 : -0.34, 23, 3.8, 20, p2 ? 36 : 28, 0xff5a18, 0xffe478
            );
          }
          if (p2) {
            spawnShockwave(b.pos.x, b.pos.z, 22, 15.5, 38, 0xff8822, b.id);
            spawnHazard(b.pos.x, b.pos.z, 4.8, 12, 12, 0xff3e08, b.id);
          }
        });
      }
      b.castCharge = b.stateT < 1.35 ? clamp(b.stateT / 1.35, 0, 1) : 0;
      if (b.stateT >= 2.0) finishAttack(b, 1.8);
    } else if (id === 'magma_cleave') {
      smoothTurnYaw(b, angToP, 7.0, cfg.maxYawRate, dt);
      const hits = p2 ? 3 : 2;
      const stepDur = 0.56;
      const impact = 0.42 + b.attackStep * stepDur;
      // Integrate the lunge over the downswing (<= 20.0 m/s cap at 30/60/120 FPS, > 2m lunge distance).
      if (b.attackStep < hits && b.stateT > impact - 0.24) {
        const oldX = b.pos.x, oldZ = b.pos.z;
        const progress = clamp(1 + (b.stateT - impact) / 0.24, 0, 1);
        const previous = clamp(1 + (b.stateT - dt - impact) / 0.24, 0, 1);
        const travel = 3.2 * (progress * progress * (3 - 2 * progress) - previous * previous * (3 - 2 * previous));
        const [nx, nz] = clampToArena(b, b.pos.x + Math.sin(b.yaw) * travel, b.pos.z + Math.cos(b.yaw) * travel, 2.5);
        b.pos.x = nx; b.pos.z = nz;
        updateBossGroundY(b, dt);
        if (dt > 0) {
          b.vx = (nx - oldX) / dt;
          b.vz = (nz - oldZ) / dt;
        }
        b.lungeFactor = Math.sin(progress * Math.PI);
        if (b.attackSubT <= b.attackStep && progress >= 0.45) {
          b.attackSubT = b.attackStep + 1;
          bossSkillVFX?.spawnAfterimage(b.pos.x, b.pos.y, b.pos.z, b.yaw, b.hitHeight, 0xff5218, 0xffae2b, b.id, 0.34);
        }
        if (b.stateT < impact) return;
        const hitIdx = b.attackStep++;
        addShake(0.45);
        const slashRoll = hitIdx === 0 ? 0.48 : hitIdx === 1 ? -0.52 : 0.04;
        const slashPitch = hitIdx === 2 ? 0.02 : 0.14;
        const slashLen = hitIdx === 2 ? 10.6 : 9.2;
        const slashWid = hitIdx === 2 ? 1.95 : 1.65;
        const slashY = hitIdx === 2 ? 3.2 : 2.3;
        const orig = getBossWeaponWaveOrigin(b, b.rig.nemesis, _vTip, 1.2, 2.4, 2.8);
        // Blazing molten Magma Sword Wave launched straight from Nemesis's sword tip!
        launchBossSwordWave(
          b, orig.x, orig.y, orig.z, b.yaw, slashRoll,
          25 + hitIdx * 1.5, 4.4 + hitIdx * 0.4, 22 + hitIdx * 1.5, p2 ? 38 : 30, 0xff5218, 0xffe478
        );
        bossSkillVFX?.spawnSlashLine(
          b.pos.x + Math.sin(b.yaw) * 2.4, b.pos.y + slashY, b.pos.z + Math.cos(b.yaw) * 2.4,
          b.yaw, slashPitch, slashRoll, slashLen, slashWid, 0xff5a18, 0xffd25a, b.id, 0.30
        );
        bossSkillVFX?.spawnImpactBurst(
          b.pos.x + Math.sin(b.yaw) * 3.2, b.pos.y + 0.15, b.pos.z + Math.cos(b.yaw) * 3.2,
          hitIdx === 2 ? 5.6 : 4.2, 0xff5a18, 0xffd25a, b.id, hitIdx === 2 ? 0.48 : 0.40
        );
        if (Math.hypot(P.pos.x - b.pos.x, P.pos.z - b.pos.z) < 5.4 && !P.dead) {
          hurtPlayer(p2 ? 42 : 34);
        }
        if (p2) spawnHazard(nx + Math.sin(b.yaw) * 3.5, nz + Math.cos(b.yaw) * 3.5, 3.0, 10, 10, 0xff440a, b.id);
      } else {
        brakeBossVel(b, dt, false);
        updateBossGroundY(b, dt);
        b.lungeFactor = damp(b.lungeFactor, 0, 12, dt);
      }
      if (b.stateT >= 0.42 + hits * stepDur + 0.55) finishAttack(b, 1.4);

    /* --- 5. AETHERION (FINAL SUPER-BOSS · 3 PHASES!) MOVESET --- */
    } else if (id === 'void_starfall') {
      brakeBossVel(b, dt, true);
      updateBossGroundY(b, dt);
      smoothTurnYaw(b, angToP, 4.5, cfg.maxYawRate, dt);
      if (b.attackSubT === 0) {
        b.attackSubT = 1;
        bossSkillVFX?.spawnCastCharge(b.pos.x, b.pos.y, b.pos.z, 6.0, 0.65, 0xb84aff, 0xffd25a, b.id, b);
      }
      b.castCharge = clamp(b.stateT / 0.42, 0, 1);
      const count = p3 ? 12 : p2 ? 9 : 6;
      const spacing = p3 ? 0.20 : 0.27;
      if (b.stateT >= 0.42 + b.attackStep * spacing && b.attackStep < count) {
        const k = b.attackStep++;
        const lock = (k % 2 === 0);
        const tx = lock ? P.pos.x + rand(-1.8, 1.8) : b.homeX + rand(-16, 16);
        const tz = lock ? P.pos.z + rand(-1.8, 1.8) : b.homeZ + rand(-16, 16);
        const [cx, cz] = clampToArena(b, tx, tz, 2.0);
        spawnMeteor(cx, cz, p3 ? 3.8 : 3.4, p3 ? 0.85 : 0.96, p3 ? 52 : p2 ? 44 : 36, 0xb84aff, b.id, p3 && k % 3 === 0);
      }
      if (b.stateT >= 0.42 + count * spacing + 1.0) finishAttack(b, 1.5);
    } else if (id === 'astral_breath') {
      brakeBossVel(b, dt, true);
      updateBossGroundY(b, dt);
      if (b.attackStep === 0) {
        b.attackStep = 1;
        const rot = p3 ? 0.96 : 0.78;
        b.sweepYaw = angToP - 0.95;
        spawnBeam(
          b.pos.x, b.pos.y + 3.8, b.pos.z, b.sweepYaw, 25, 1.7,
          0.92, 2.25, p3 ? 48 : p2 ? 40 : 34, 0xc84aff, rot, b.id, b, -0.95, 3.8
        );
        bossSkillVFX?.spawnCastCharge(b.pos.x, b.pos.y, b.pos.z, 6.2, 0.92, 0xc84aff, 0xffd25a, b.id, b);
      }
      if (b.stateT < 0.92) {
        b.castCharge = clamp(b.stateT / 0.92, 0, 1);
        smoothTurnYaw(b, b.sweepYaw, 5.5, cfg.maxYawRate, dt);
      } else if (b.stateT < 3.17) {
        b.castCharge = 0;
        const spinRamp = smoothstep(0.92, 1.18, b.stateT) * (1 - smoothstep(2.95, 3.17, b.stateT));
        addSmoothSpinYaw(b, (p3 ? 0.72 : 0.56) * spinRamp, dt);
      } else {
        smoothTurnYaw(b, angToP, 4.5, cfg.maxYawRate, dt);
      }
      if (b.stateT >= 3.35) finishAttack(b, 1.55);
    } else if (id === 'gravity_supernova') {
      // Gravity Vortex Pull (1.65s) -> Colossal Supernova Detonation + Cosmic Shockwave!
      brakeBossVel(b, dt, true);
      updateBossGroundY(b, dt);
      smoothTurnYaw(b, angToP, 4.0, cfg.maxYawRate, dt);
      if (b.attackStep === 0) {
        b.attackStep = 1;
        b.vortexActive = true;
        bossSkillVFX?.spawnCastCharge(b.pos.x, b.pos.y, b.pos.z, 8.8, 1.65, 0xc43aff, 0xffd25a, b.id, b);
        spawnRing(b.pos.x, b.pos.z, 12.2, 1.65, p3 ? 68 : p2 ? 58 : 48, 0xc43aff, b.id, () => {
          b.vortexActive = false;
          addShake(1.0);
          bossSkillVFX?.spawnImpactBurst(b.pos.x, b.pos.y + 0.2, b.pos.z, 10.5, 0xd45aff, 0xffe26a, b.id, 0.56);
          burst(b.pos.x, b.pos.y + 2.5, b.pos.z, 100, 0xd45aff, 17, 4.2);
          burst(b.pos.x, b.pos.y + 3.0, b.pos.z, 70, 0xffe26a, 14, 3.6);
          spawnShockwave(b.pos.x, b.pos.z, 23, p3 ? 16.5 : 14.5, p3 ? 50 : 40, 0xffd25a, b.id);
        });
      }
      b.castCharge = b.vortexActive ? clamp(b.stateT / 1.65, 0, 1) : 0;
      if (b.vortexActive && !P.dead && !isStoryBusy()) {
        // Physically pull Kaito toward the vortex core (player can Sprint/Shift out!)
        const dx = b.pos.x - P.pos.x;
        const dz = b.pos.z - P.pos.z;
        const d = Math.hypot(dx, dz);
        if (d > 2.2 && d < 24) {
          const pullSpd = (p3 ? 8.2 : 6.8) * (P.dash > 0 ? 0.18 : 1.0);
          P.pos.x += (dx / d) * pullSpd * dt;
          P.pos.z += (dz / d) * pullSpd * dt;
        }
        if (Math.random() < 0.6) {
          const a = Math.random() * Math.PI * 2;
          burst(b.pos.x + Math.cos(a) * 10, b.pos.y + 1.2, b.pos.z + Math.sin(a) * 10, 4, 0xc45aff, 6, 1.4);
        }
      }
      if (b.stateT >= 2.25) {
        b.vortexActive = false;
        finishAttack(b, 1.85);
      }
    } else if (id === 'dive_bomb') {
      if (b.attackStep === 0) {
        b.attackStep = 1;
        b.attackSubT = 0;
        b.leapStart.copy(b.pos);
        const [cx, cz] = clampToArena(b, P.pos.x, P.pos.z, 2.5);
        b.leapTarget.set(cx, bossFloorY(b, cx, cz), cz);
        spawnRing(cx, cz, 6.6, 1.05, p3 ? 58 : 44, 0xff428a, b.id);
        bossSkillVFX?.spawnAfterimage(b.pos.x, b.pos.y, b.pos.z, b.yaw, b.hitHeight, 0xb84aff, 0xffd25a, b.id, 0.44);
      } else if (b.attackStep === 1) {
        const prevX = b.pos.x, prevY = b.pos.y, prevZ = b.pos.z;
        const f = clamp(b.stateT / 1.05, 0, 1);
        const fh = f * f * (3 - 2 * f);
        const s = Math.sin(f * Math.PI);
        const arc = s * (0.72 + 0.28 * s);
        b.pos.x = lerp(b.leapStart.x, b.leapTarget.x, fh);
        b.pos.z = lerp(b.leapStart.z, b.leapTarget.z, fh);
        b.pos.y = lerp(b.leapStart.y, b.leapTarget.y, fh) + arc * 16.5;
        b.airborne = arc;
        b.leapProgress = f;
        if (dt > 0) {
          b.vx = (b.pos.x - prevX) / dt;
          b.vz = (b.pos.z - prevZ) / dt;
          b.vy = (b.pos.y - prevY) / dt;
        }
        smoothTurnYaw(b, angToP, 6.0, cfg.maxYawRate, dt);
        if ((b.attackSubT === 0 && f >= 0.24) || (b.attackSubT === 1 && f >= 0.52) || (b.attackSubT === 2 && f >= 0.80)) {
          b.attackSubT++;
          bossSkillVFX?.spawnAfterimage(b.pos.x, b.pos.y, b.pos.z, b.yaw, b.hitHeight, 0xd44aff, 0xff428a, b.id, 0.38);
        }
        if (f >= 1) {
          b.attackStep = 2;
          b.pos.y = b.leapTarget.y;
          b.airborne = 0;
          b.leapProgress = 1;
          b.vy = 0; b.vx = 0; b.vz = 0;
          addShake(0.95);
          spawnShockwave(b.pos.x, b.pos.z, 23, 15.5, p3 ? 48 : 38, 0xd45aff, b.id);
          bossSkillVFX?.spawnImpactBurst(b.pos.x, b.pos.y + 0.2, b.pos.z, 7.6, 0xd45aff, 0xffd25a, b.id, 0.54);
          burst(b.pos.x, b.pos.y + 1.0, b.pos.z, 75, 0xd05eff, 15, 3.8);
          if (p2) {
            for (let k = 0; k < 4; k++) {
              spawnProjectile(b.pos.x, b.pos.y + 1.5, b.pos.z, b.yaw + k * Math.PI * 0.5, 22, 2.0, 38, 0xff4a8a, b.id);
            }
          }
        }
      } else {
        brakeBossVel(b, dt, true);
        updateBossGroundY(b, dt);
        smoothTurnYaw(b, angToP, 5.0, cfg.maxYawRate, dt);
        if (b.stateT >= 1.8) finishAttack(b, 1.55);
      }
    } else if (id === 'void_cataclysm') {
      // Phase 3 Desperation: Smooth-ramped 4-Way / 8-Way Void Slash Waves + Non-Stop Meteors!
      brakeBossVel(b, dt, true);
      updateBossGroundY(b, dt);
      if (b.attackSubT === 0) {
        b.attackSubT = 1;
        bossSkillVFX?.spawnCastCharge(b.pos.x, b.pos.y, b.pos.z, 7.2, 0.85, 0xd44aff, 0xffd25a, b.id, b);
      }
      const spinRamp = smoothstep(0.0, 0.45, b.stateT) * (1 - smoothstep(2.75, 3.05, b.stateT));
      addSmoothSpinYaw(b, 1.4 * spinRamp, dt);
      if (b.stateT >= 0.45 + b.attackStep * 0.58 && b.attackStep < 4) {
        const step = b.attackStep++;
        addShake(0.55);
        const ways = step === 3 ? 8 : 4;
        const baseA = angToP + step * 0.39;
        for (let k = 0; k < ways; k++) {
          spawnProjectile(b.pos.x, b.pos.y + 1.55, b.pos.z, baseA + (k / ways) * Math.PI * 2, 24, 2.1, 46, k % 2 ? 0xffd25a : 0xd44aff, b.id);
        }
        bossSkillVFX?.spawnSlashLine(b.pos.x, b.pos.y + 2.4, b.pos.z, baseA, 0.12, 0.5, 10.5, 1.7, 0xd44aff, 0xffd25a, b.id, 0.30);
        bossSkillVFX?.spawnSlashLine(b.pos.x, b.pos.y + 2.4, b.pos.z, baseA + Math.PI * 0.5, -0.12, -0.5, 10.5, 1.7, 0xffd25a, 0xff428a, b.id, 0.30);
        const [cx, cz] = clampToArena(b, P.pos.x + rand(-2, 2), P.pos.z + rand(-2, 2), 2.0);
        spawnMeteor(cx, cz, 3.8, 0.88, 52, 0xff428a, b.id, false);
      }
      if (b.stateT >= 3.05) finishAttack(b, 1.35);
    } else {
      finishAttack(b, 1.2);
    }
  }

  /* ===== ARTICULATED RIG ANIMATION PER BOSS ===== */
  function animateBossRig(b, dt, t) {
    const r = b.rig;
    const p2 = b.phase >= 2;
    const p3 = b.phase >= 3;
    const stag = b.staggeredT > 0;
    const atk = b.state === 'attack';

    // Ground-pin boss auraRing & vortexRing to exact floor height so they NEVER float skyward during leaps!
    const floorNow = bossFloorY(b, b.pos.x, b.pos.z);
    const ringLocalY = (floorNow - b.visPos.y) + 0.10;
    if (r.auraRing) {
      r.auraRing.position.y = ringLocalY;
      if (b.id === 'leviathan' && r.auraRing.material && 'opacity' in r.auraRing.material) {
        const airFade = 1 - smoothstep(0.06, 0.40, b.airborne || 0);
        r.auraRing.material.opacity = 0.72 * airFade;
      }
    }
    if (r.vortexRing) {
      r.vortexRing.position.y = ringLocalY;
    }

    // Hit-flash + Phase intensity on materials
    for (let i = 0; i < r.flashMats.length; i++) {
      const fm = r.flashMats[i];
      if (!fm || !fm.emissive) continue;
      if (b.hurt > 0.02) {
        fm.emissive.setRGB(b.hurt * 0.95, b.hurt * 0.9, b.hurt * 0.92);
        fm.emissiveIntensity = 1.2;
      } else {
        fm.emissive.setHex(r.baseEm[i]);
        fm.emissiveIntensity = r.baseEmI[i] + (p3 ? 0.65 : p2 ? 0.38 : 0);
      }
    }

    if (b.id === 'kurogane') {
      if (r.kurogane) {
        r.kurogane.update(dt, t);
        r.auraRing.rotation.z += dt * (p2 ? 4.2 : 1.5);
        r.auraMat.opacity = p2 ? 0.72 + Math.sin(t * 10) * 0.16 : 0.34;
        return;
      }
      const crouch = stag ? 0.52 : (atk && b.attackId === 'judgment_cut' ? 0.25 : 0);
      r.pelvis.position.y = damp(r.pelvis.position.y, 1.58 - crouch, 10, dt);
      r.torso.rotation.x = damp(r.torso.rotation.x, stag ? 0.55 : (atk ? 0.16 : 0.05), 10, dt);
      r.head.rotation.x = damp(r.head.rotation.x, stag ? 0.45 : -0.05, 10, dt);
      // Odachi slashing arm articulation
      const swing = atk ? Math.sin(b.stateT * 16) * 1.35 : Math.sin(t * 2.2) * 0.08;
      r.rSh.rotation.x = damp(r.rSh.rotation.x, stag ? 0.3 : (atk ? -1.45 + swing : -0.42), 14, dt);
      r.rSh.rotation.z = damp(r.rSh.rotation.z, stag ? -0.35 : (atk ? -0.65 + swing * 0.5 : -0.22), 14, dt);
      r.rEl.rotation.x = damp(r.rEl.rotation.x, atk ? -0.45 : -0.58, 12, dt);
      r.lSh.rotation.x = damp(r.lSh.rotation.x, stag ? 0.4 : -0.3 + Math.sin(t * 2.5) * 0.08, 10, dt);
      // Flowing spectral cloak banners
      r.cloakPhase = (r.cloakPhase ?? 0) + dt * (p2 ? 9.5 : 5.2);
      r.cloakAmp = damp(r.cloakAmp ?? 0.22, p2 ? 0.42 : 0.22, 8, dt);
      for (const cs of r.cloakSegs) {
        cs.g.rotation.x = 0.22 + Math.sin(r.cloakPhase + cs.idx * 0.7) * r.cloakAmp;
      }
      r.auraRing.rotation.z += dt * (p2 ? 4.2 : 1.5);
      r.auraMat.opacity = p2 ? 0.72 + Math.sin(t * 10) * 0.16 : 0.34;
      r.bladeEdgeMat.color.setHex(p2 ? 0xff4892 : 0xff2e62);
    } else if (b.id === 'leviathan') {
      if (r.seaKing) {
        if (typeof r.seaKing.getStrikeWorldPos === 'function') r.seaKing.update(dt, t);
        else r.seaKing.update(dt);
        r.auraRing.rotation.z -= dt * (p2 ? 2.6 : 1.2);
        return;
      }
      const hoverY = stag ? 1.1 : (2.75 + Math.sin(t * 2.2) * 0.45);
      r.bodyRoot.position.y = damp(r.bodyRoot.position.y, hoverY, 6, dt);
      // Preserve the travelling wave through phase changes and stagger.
      r.waveFreq = damp(r.waveFreq ?? 3.2, p2 ? 5.2 : 3.2, 6, dt);
      r.wavePhase = (r.wavePhase ?? 0) + dt * r.waveFreq;
      r.waveAmp = damp(r.waveAmp ?? 0.24, stag ? 0.08 : (p2 ? 0.34 : 0.24), 8, dt);
      for (let i = 0; i < r.spineSegs.length; i++) {
        const seg = r.spineSegs[i];
        seg.rotation.y = Math.sin(r.wavePhase - i * 0.62) * r.waveAmp;
        seg.rotation.x = Math.cos(r.wavePhase * 0.7 - i * 0.5) * (r.waveAmp * 0.45);
        if (seg.userData.fins) {
          for (const f of seg.userData.fins) {
            f.g.rotation.z = f.s * (0.12 + Math.sin(r.wavePhase - i) * 0.35);
          }
        }
      }
      const breathOn = atk && b.attackId === 'frost_breath';
      r.jaw.rotation.x = damp(r.jaw.rotation.x, stag ? 0.12 : breathOn ? 0.78 : (atk ? 0.45 : 0.14), 10, dt);
      r.throatGlow.visible = breathOn;
      if (breathOn) r.throatGlow.scale.setScalar(0.95 + Math.sin(t * 24) * 0.22);
      r.auraRing.rotation.z -= dt * (p2 ? 2.6 : 1.2);
    } else if (b.id === 'titan') {
      if (r.sonarTitan) {
        r.sonarTitan.update(dt, t);
        if (r.auraRing) r.auraRing.rotation.z += dt * (p2 ? 2.2 : 0.9);
        return;
      }
      r.torso.position.y = damp(r.torso.position.y, stag ? 2.4 : (3.6 + Math.sin(t * 2.0) * 0.12), 8, dt);
      r.torso.rotation.x = damp(r.torso.rotation.x, stag ? 0.35 : 0, 8, dt);
      r.coreRing1.rotation.x += dt * (p2 ? 5.5 : 2.2);
      r.coreRing1.rotation.y += dt * (p2 ? 3.8 : 1.6);
      r.coreRing2.rotation.z -= dt * (p2 ? 6.2 : 2.6);
      r.shieldOrbit.rotation.y += dt * (p2 ? 2.4 : 0.95);
      if (r.auraRing) r.auraRing.rotation.z += dt * (p2 ? 2.2 : 0.9);
      const shieldRad = p2 ? 4.15 : 3.55;
      for (let i = 0; i < r.shields.length; i++) {
        const a = (i / 4) * Math.PI * 2;
        r.shields[i].position.set(Math.cos(a) * shieldRad, Math.sin(t * 3 + i) * 0.28, Math.sin(a) * shieldRad);
      }
      // 4 Articulated Arms
      for (const arm of r.arms) {
        const slamWave = (atk && b.attackId === 'triple_slam') ? Math.sin(b.stateT * 10 + (arm.s > 0 ? 0 : Math.PI)) * 1.15 : 0;
        const castRaise = (atk && (b.attackId === 'solar_cross' || b.attackId === 'boulder_barrage')) ? -1.45 : 0;
        const targetX = stag ? 0.65 : (castRaise || (-0.25 + slamWave + Math.sin(t * 2.4 + arm.s) * 0.14));
        arm.sh.rotation.x = damp(arm.sh.rotation.x, targetX, 10, dt);
        arm.sh.rotation.z = damp(arm.sh.rotation.z, arm.s * (arm.upper ? 0.38 : 0.14), 8, dt);
      }
      r.coreMat.color.setHex(p2 ? 0xffffff : 0xfff09a);
      r.stoneMat.emissiveIntensity = p2 ? 1.55 : 0.85;
    } else if (b.id === 'ignis') {
      if(r.nemesis){
        r.nemesis.update(dt);
        return;
      }
      r.torso.position.y = damp(r.torso.position.y, stag ? 1.65 : 2.5, 9, dt);
      r.torso.rotation.x = damp(r.torso.rotation.x, stag ? 0.48 : (atk ? 0.18 : 0.06), 9, dt);
      // Blazing Magma Wings flapping
      const wingRate = atk ? 7.5 : (p2 ? 4.5 : 2.8);
      r.wingPhase = (r.wingPhase ?? 0) + dt * wingRate;
      const flap = Math.sin(r.wingPhase);
      r.fold = damp(r.fold ?? 0, stag ? 1 : 0, 10, dt);
      for (const w of r.wings) {
        w.sh.rotation.y = -w.s * (0.35 + flap * 0.28);
        w.sh.rotation.z = w.s * lerp(0.15 + flap * 0.24, -0.35, r.fold);
      }
      // Molten Greatsword swing
      const cleave = atk ? Math.sin(b.stateT * 12) * 1.45 : Math.sin(t * 2.1) * 0.1;
      r.rSh.rotation.x = damp(r.rSh.rotation.x, stag ? 0.4 : (atk ? -1.3 + cleave : -0.35), 11, dt);
      r.rSh.rotation.z = damp(r.rSh.rotation.z, atk ? -0.45 : -0.18, 10, dt);
      r.magmaArmor.emissiveIntensity = p2 ? 1.75 : 1.15;
    } else if (b.id === 'aetherion') {
      if (r.aldrich) {
        r.aldrich.update(dt, t);
        if (r.vortexRing) {
          r.vortexRing.visible = b.vortexActive;
          if (b.vortexActive) {
            if (r.vortexMat) r.vortexMat.opacity = 0.78;
            r.vortexRing.rotation.z += dt * 6.5;
            const vp = 0.85 + Math.sin(t * 14) * 0.25;
            r.vortexRing.scale.setScalar(vp);
          } else if (r.vortexMat) {
            r.vortexMat.opacity = 0;
          }
        }
        return;
      }
      const targetBodyY = stag ? 1.35 : (3.4 + Math.sin(t * 2.1) * 0.45);
      r.body.position.y = damp(r.body.position.y, targetBodyY, 6, dt);
      r.body.rotation.x = damp(r.body.rotation.x, stag ? 0.32 : (atk ? 0.08 : 0), 7, dt);

      // Double-Tiered Galaxy Wings!
      const flapFreq = stag ? 1.0 : (p3 ? 6.2 : p2 ? 4.8 : 3.6);
      r.flapFreq = damp(r.flapFreq ?? 3.6, flapFreq, 6, dt);
      r.flapPhase = (r.flapPhase ?? 0) + dt * r.flapFreq;
      r.fold = damp(r.fold ?? 0, stag ? 1 : 0, 8, dt);
      const flap = Math.sin(r.flapPhase);
      for (const w of r.upperWings) {
        w.sh.rotation.z = w.s * lerp(0.14 + flap * 0.36, -0.32, r.fold);
        w.sh.rotation.y = -w.s * (0.28 - flap * 0.12);
        w.el.rotation.z = w.s * (0.08 + Math.sin(r.flapPhase - 0.7) * 0.24);
      }
      for (const lw of r.lowerWings) {
        lw.sh.rotation.z = lw.s * lerp(-0.08 + Math.sin(r.flapPhase - 1.1) * 0.30, -0.25, r.fold);
      }

      // 3 Orbiting Golden-Crimson Halo Rings
      const haloSpd = p3 ? 4.4 : p2 ? 2.6 : 1.3;
      r.halos[0].rotation.z += dt * haloSpd;
      r.halos[1].rotation.z -= dt * haloSpd * 0.85;
      r.halos[2].rotation.z += dt * haloSpd * 0.65;
      r.haloMat.color.setHex(p3 ? 0xff428a : p2 ? 0xff8a38 : 0xffd25a);

      // Sinuous 4-Segment Neck & 7-Segment Cosmic Tail
      for (let i = 0; i < r.neckSegs.length; i++) {
        r.neckSegs[i].rotation.x = lerp(-0.06, 0.14, r.fold) + Math.sin(t * 2.8 - i * 0.6) * 0.06;
        r.neckSegs[i].rotation.y = Math.sin(t * 2.0 - i * 0.5) * 0.08;
      }
      r.tailPhase = (r.tailPhase ?? 0) + dt * (p3 ? 5.2 : 3.2);
      for (let i = 0; i < r.tailSegs.length; i++) {
        r.tailSegs[i].rotation.y = Math.sin(r.tailPhase - i * 0.55) * 0.22;
        r.tailSegs[i].rotation.x = Math.cos(t * 2.4 - i * 0.5) * 0.08;
      }
      const breathOn = atk && b.attackId === 'astral_breath';
      r.jaw.rotation.x = damp(r.jaw.rotation.x, breathOn ? 0.78 : (atk ? 0.42 : 0.14), 10, dt);
      r.throatGlow.visible = breathOn || b.vortexActive;

      // Gravity Vortex Singularity Ring visual
      r.vortexMat.opacity = damp(r.vortexMat.opacity, b.vortexActive ? 0.78 : 0, 8, dt);
      if (r.vortexMat.opacity > 0.02) {
        r.vortexRing.visible = true;
        r.vortexRing.rotation.z -= dt * 4.5;
      } else {
        r.vortexRing.visible = false;
      }
    }
  }

  /* ===== POOLED TELEGRAPHS & PROJECTILES UPDATE ===== */
  function updatePools(dt, t) {
    const pAlive = !P.dead && !isStoryBusy();
    const scrollTex = bossSkillVFX && bossSkillVFX.textures ? bossSkillVFX.textures.beamScrollTex : null;
    if (scrollTex && dt > 0) {
      scrollTex.offset.y = (scrollTex.offset.y - dt * 2.4) % 1;
      scrollTex.offset.x = (scrollTex.offset.x + dt * 0.45) % 1;
    }

    // 1. Ground Warning Rings (rotating arcane magic-circle + fill + perimeter wall + impact burst)
    for (const s of ringPool) {
      if (!s.active) continue;
      s.t += dt;
      const f = clamp(s.t / s.dur, 0, 1);
      s.fill.scale.setScalar(Math.max(0.05, f * s.r));
      s.fillMat.opacity = 0.20 + f * 0.42;
      s.runeMat.opacity = 0.48 + f * 0.42;
      s.wallMat.opacity = (0.18 + f * 0.40) * (0.75 + 0.25 * Math.sin(t * 24));
      s.outer.rotation.y += dt * 1.4;
      s.rune.rotation.y -= dt * (1.8 + f * 2.4);
      if (s.t >= s.dur) {
        s.active = false;
        s.g.visible = false;
        if (s.dmg > 0) {
          bossSkillVFX?.spawnImpactBurst(s.x, s.y, s.z, Math.min(s.r, 8.5), s.color, 0xfff4d0, s.ownerId, 0.44);
          burst(s.x, s.y + 0.5, s.z, 34, s.color, 11, 3.0);
          addShake(0.45);
          if (pAlive && !s.dodged && Math.hypot(P.pos.x - s.x, P.pos.z - s.z) <= s.r) {
            hurtPlayer(s.dmg);
          }
        }
        if (s.onDetonate) s.onDetonate();
      }
    }

    // 2. Jumpable Expanding Shockwave Toruses (dual-curtain plasma wave; preserves hAbove < 1.12m jumpability)
    for (const w of wavePool) {
      if (!w.active) continue;
      w.r += w.speed * dt;
      const fade = clamp(1 - (w.r / w.rMax) * 0.75, 0.15, 1);
      w.g.scale.set(w.r, 1, w.r);
      w.mat.opacity = fade * 0.90;
      w.curtainMat.opacity = fade * 0.56;
      w.rimMat.opacity = fade * 0.68;
      w.curtain.rotation.y += dt * 2.2;
      if (pAlive && !w.hitPlayer && !w.dodged) {
        const d = Math.hypot(P.pos.x - w.x, P.pos.z - w.z);
        const hAbove = P.pos.y - (w.y - 0.45);
        // Jumpable! Jumping (Space) puts Kaito > 1.15m above floor cleanly over the shockwave!
        if (Math.abs(d - w.r) <= 1.05 && hAbove < 1.12) {
          w.hitPlayer = true;
          hurtPlayer(w.dmg);
        }
      }
      if (w.r >= w.rMax) {
        w.active = false;
        w.g.visible = false;
      }
    }

    // 3. Sweeping Beams / Cross Lasers (dual-core + UV-scrolling helix sheath + muzzle & target flares)
    for (const bm of beamPool) {
      if (!bm.active) continue;
      bm.t += dt;
      let swordDrivenYaw = false;
      if (bm.followBoss && bm.followBoss.alive) {
        const stRig = bm.followSwordTip ? bm.followBoss.rig?.sonarTitan : null;
        if (stRig && typeof stRig.getSwordTipWorldPos === 'function') {
          stRig.getSwordTipWorldPos(_vTip);
          if (Number.isFinite(_vTip.x) && Number.isFinite(_vTip.y) && Number.isFinite(_vTip.z)) {
            bm.x = _vTip.x;
            bm.y = _vTip.y;
            bm.z = _vTip.z;
          }
          // Lock beam aim directly to live sweeping greatsword axis (base -> tip) so laser blasts right out of blade!
          if (typeof stRig.getSwordBaseWorldPos === 'function') {
            stRig.getSwordBaseWorldPos(_vBase);
            const bdx = _vTip.x - _vBase.x;
            const bdz = _vTip.z - _vBase.z;
            if (Math.hypot(bdx, bdz) > 0.55) {
              const bladeYaw = Math.atan2(bdx, bdz);
              const dYaw = angDiff(bm.yaw, bladeYaw);
              bm.yaw = dt > 0 ? (bm.yaw + dYaw * (1 - Math.exp(-20 * dt))) : bladeYaw;
              swordDrivenYaw = true;
            }
          }
          const fy = bossFloorY(bm.followBoss, bm.followBoss.pos.x, bm.followBoss.pos.z);
          const drop = Math.max(0, bm.y - (fy + 1.4));
          const targetPitch = clamp(Math.atan2(drop, Math.max(8, bm.len * 0.78)), 0.0, 0.42);
          bm.pitch = dt > 0 ? damp(bm.pitch, targetPitch, 16, dt) : targetPitch;
        } else {
          bm.x = bm.followBoss.pos.x;
          bm.y = bm.followBoss.pos.y + bm.yOff;
          bm.z = bm.followBoss.pos.z;
          bm.pitch = 0;
        }
        bm.g.position.set(bm.x, bm.y, bm.z);
      }
      if (bm.t < bm.chargeDur) {
        const cf = bm.t / bm.chargeDur;
        bm.guide.visible = true;
        bm.outer.visible = false;
        bm.helix.visible = false;
        bm.core.visible = false;
        bm.muzzleFlare.visible = true;
        bm.muzzleFlare.scale.setScalar(0.55 + cf * 1.45 * bm.width);
        bm.muzzleFlare.rotation.z += dt * 6.0;
        bm.endFlare.visible = false;
        bm.guideMat.opacity = 0.25 + cf * 0.65;
        bm.g.rotation.set(bm.pitch, bm.yaw, 0, 'YXZ');
      } else if (bm.t < bm.chargeDur + bm.activeDur) {
        const activeT = bm.t - bm.chargeDur;
        const rotRamp = smoothstep(0, 0.16, activeT);
        if (!swordDrivenYaw) bm.yaw += bm.rotSpeed * rotRamp * dt;
        bm.g.rotation.set(bm.pitch, bm.yaw, 0, 'YXZ');
        bm.guide.visible = false;
        bm.outer.visible = true;
        bm.helix.visible = true;
        bm.core.visible = true;
        bm.muzzleFlare.visible = true;
        bm.endFlare.visible = true;
        const pulse = bm.width * (0.9 + 0.14 * Math.sin(t * 28));
        bm.outer.scale.set(pulse, pulse, bm.len);
        bm.helix.scale.set(pulse * 1.06, pulse * 1.06, bm.len);
        bm.helix.rotation.z += dt * 11.0;
        bm.core.scale.set(pulse, pulse, bm.len);
        const fScale = bm.width * (2.15 + 0.35 * Math.sin(t * 32));
        bm.muzzleFlare.scale.setScalar(fScale);
        bm.muzzleFlare.rotation.z -= dt * 9.0;
        bm.endFlare.position.set(0, 0, bm.len);
        bm.endFlare.scale.setScalar(fScale * 1.15);
        bm.endFlare.rotation.z += dt * 10.0;
        bm.tickT = Math.max(0, bm.tickT - dt);
        bm.dodgeImmT = Math.max(0, bm.dodgeImmT - dt);
        if (pAlive && bm.tickT <= 0 && bm.dodgeImmT <= 0) {
          const dx = P.pos.x - bm.x, dz = P.pos.z - bm.z;
          const fx = Math.sin(bm.yaw), fz = Math.cos(bm.yaw);
          const along = dx * fx + dz * fz;
          const perp = Math.abs(dx * fz - dz * fx);
          if (along > 0.4 && along < bm.len && perp < bm.width + 0.55) {
            bm.tickT = 0.42;
            hurtPlayer(bm.dmg);
          }
        }
      } else {
        bm.active = false;
        bm.g.visible = false;
      }
    }

    // 4. Crescent Slash Waves / Projectiles (layered slashArcTex anime blade + dynamic roll tilt)
    const activeArena = bossPortals?.getActiveArena?.() || null;
    for (const pr of projPool) {
      if (!pr.active) continue;
      pr.life += dt;
      pr.x += pr.vx * dt;
      pr.z += pr.vz * dt;
      if (activeArena && Math.hypot(pr.x - activeArena.x, pr.z - activeArena.z) > activeArena.radius) {
        burst(pr.x, pr.y, pr.z, 12, pr.color, 7, 1.8);
        pr.active = false;
        pr.g.visible = false;
        continue;
      }
      const gy = activeArena ? (activeArena.floorY + 1.15) : (Math.max(groundY(pr.x, pr.z), WATER_Y) + 1.15);
      pr.y = damp(pr.y, gy, 10, dt);
      pr.g.position.set(pr.x, pr.y, pr.z);
      const fade = clamp(1 - Math.max(0, pr.life - pr.maxLife * 0.72) / (pr.maxLife * 0.28), 0, 1);
      pr.mat.opacity = 0.92 * fade;
      pr.coreMat.opacity = 0.94 * fade;
      pr.wakeMat.opacity = 0.44 * fade;
      pr.bladeGroup.rotation.z = pr.rollTilt + Math.sin(pr.life * 8.0) * 0.08;
      if (pAlive && !pr.hitDone && !pr.dodged) {
        const d = Math.hypot(P.pos.x - pr.x, P.pos.z - pr.z);
        if (d <= pr.hitR && Math.abs((P.pos.y + 0.9) - pr.y) < 1.65) {
          pr.hitDone = true;
          hurtPlayer(pr.dmg);
          burst(pr.x, pr.y, pr.z, 22, pr.color, 9, 2.2);
        }
      }
      if (pr.life >= pr.maxLife) {
        pr.active = false;
        pr.g.visible = false;
      }
    }

    // 5. Meteors / Boulders / Void Stars (velocity-aligned blazing comet-tail + impact burst!)
    for (const mt of meteorPool) {
      if (!mt.active) continue;
      const prevX = mt.g.position.x, prevY = mt.g.position.y, prevZ = mt.g.position.z;
      mt.t += dt;
      const f = clamp(mt.t / mt.dur, 0, 1);
      const ease = f * f;
      const nx = lerp(mt.sx, mt.tx, f);
      const ny = lerp(mt.sy, mt.ty + 0.8, ease);
      const nz = lerp(mt.sz, mt.tz, f);
      mt.g.position.set(nx, ny, nz);
      // Orient comet-tail cone opposite instantaneous fall velocity (zero allocation!)
      _vA.set(prevX - nx, prevY - ny, prevZ - nz);
      const vLen = _vA.length();
      if (vLen > 1e-4) {
        _vA.multiplyScalar(1 / vLen);
        _qTmp.setFromUnitVectors(_upAxis, _vA);
        mt.tail.quaternion.copy(_qTmp);
      }
      mt.tail.scale.set(1.0 + f * 0.28, 0.85 + f * 0.65, 1.0 + f * 0.28);
      mt.rock.rotation.x += dt * 5;
      mt.rock.rotation.y += dt * 4;
      if (mt.t >= mt.dur) {
        mt.active = false;
        mt.g.visible = false;
        mt.ring = null;
        addShake(0.45);
        bossSkillVFX?.spawnImpactBurst(mt.tx, mt.ty + 0.12, mt.tz, mt.r * 1.15, mt.color, 0xfff0b0, mt.ownerId, 0.46);
        burst(mt.tx, mt.ty + 0.7, mt.tz, 38, mt.color, 12, 3.2);
        if (pAlive && !mt.dodged && Math.hypot(P.pos.x - mt.tx, P.pos.z - mt.tz) <= mt.r) {
          hurtPlayer(mt.dmg);
        }
        if (mt.leaveHazard) spawnHazard(mt.tx, mt.tz, 2.8, 10, 10, mt.color, mt.ownerId);
      }
    }

    // 6. Kurogane Judgment Cut Dimension Slash Domes (3 orbit rings + 6 strobing slashArcTex katana planes)
    for (const dm of domePool) {
      if (!dm.active) continue;
      dm.t += dt;
      const f = clamp(dm.t / dm.dur, 0, 1);
      dm.r1.rotation.z += dt * (6 + f * 18);
      dm.r2.rotation.x -= dt * (7 + f * 20);
      dm.r3.rotation.y += dt * (8 + f * 16);
      dm.shell.rotation.y += dt * 4;
      dm.shellMat.opacity = 0.18 + f * 0.44;
      for (let k = 0; k < dm.slashes.length; k++) {
        const sl = dm.slashes[k];
        const strobe = Math.sin((t * (26 + f * 18)) + sl.phase);
        const pulse = strobe > 0.15 ? (strobe - 0.15) / 0.85 : 0;
        sl.mat.opacity = pulse * (0.45 + f * 0.50);
        sl.mesh.scale.set(0.8 + pulse * 0.42, 0.55 + (1 - pulse) * 0.55, 1);
      }
      if (dm.t >= dm.dur) {
        dm.active = false;
        dm.g.visible = false;
        addShake(0.42);
        bossSkillVFX?.spawnImpactBurst(dm.x, dm.y - 0.9, dm.z, dm.r * 1.1, 0xff2a55, 0xb852ff, dm.ownerId, 0.44);
        bossSkillVFX?.spawnSlashLine(dm.x, dm.y, dm.z, t * 2.1, 0.28, 0.72, dm.r * 2.1, 0.95, 0xff2a55, 0xffffff, dm.ownerId, 0.24);
        bossSkillVFX?.spawnSlashLine(dm.x, dm.y, dm.z, t * 2.1 + 1.55, -0.25, -0.65, dm.r * 2.1, 0.95, 0xd092ff, 0xff2a55, dm.ownerId, 0.24);
        burst(dm.x, dm.y, dm.z, 38, 0xff2a55, 13, 2.8);
        burst(dm.x, dm.y, dm.z, 26, 0xb852ff, 11, 2.5);
        if (pAlive && !dm.dodged && Math.hypot(P.pos.x - dm.x, P.pos.z - dm.z) <= dm.r) {
          hurtPlayer(dm.dmg);
        }
      }
    }

    // 7. Ignis Hellfire Ground Fissures (molten rift + crest glow + 7 staggered jagged lava spires)
    for (const fs of fissurePool) {
      if (!fs.active) continue;
      fs.t += dt;
      if (fs.t < fs.chargeDur) {
        const cf = fs.t / fs.chargeDur;
        fs.lineMat.opacity = 0.25 + cf * 0.65;
        fs.crestMat.opacity = cf * 0.42;
        fs.crest.scale.set(1, 0.25 + cf * 0.55, fs.len);
      } else if (fs.t < fs.chargeDur + fs.eruptDur) {
        const ef = clamp((fs.t - fs.chargeDur) / fs.eruptDur, 0, 1);
        fs.crestMat.opacity = Math.sin(ef * Math.PI) * 0.85;
        fs.crest.scale.set(1, 0.8 + Math.sin(ef * Math.PI) * 1.4, fs.len);
        for (let k = 0; k < fs.spikes.length; k++) {
          const staggerF = clamp((ef * 1.35) - k * 0.06, 0, 1);
          const hScale = Math.sin(staggerF * Math.PI) * (1.28 + (k % 2) * 0.35);
          fs.spikes[k].visible = staggerF > 0.01;
          fs.spikes[k].scale.set(1.0 + (k % 2) * 0.22, Math.max(0.1, hScale), 1.0 + (k % 2) * 0.22);
        }
        if (!fs.hitDone) {
          fs.hitDone = true;
          addShake(0.42);
          const fx = Math.sin(fs.yaw), fz = Math.cos(fs.yaw);
          bossSkillVFX?.spawnImpactBurst(fs.x + fx * (fs.len * 0.45), fs.y + 0.1, fs.z + fz * (fs.len * 0.45), 4.4, 0xff5a18, 0xffd25a, fs.ownerId, 0.44);
          for (let k = 1; k <= 4; k++) {
            const px = fs.x + fx * (k * 4.2), pz = fs.z + fz * (k * 4.2);
            burst(px, fs.y + 1.0, pz, 12, 0xff5a18, 9, 2.8);
            if (fs.leaveHazard && k === 3) spawnHazard(px, pz, 2.8, 10, 10, 0xff4208, fs.ownerId);
          }
          if (pAlive && !fs.dodged) {
            const dx = P.pos.x - fs.x, dz = P.pos.z - fs.z;
            const along = dx * fx + dz * fz;
            const perp = Math.abs(dx * fz - dz * fx);
            if (along >= 0 && along <= fs.len && perp <= fs.width * 0.65) {
              hurtPlayer(fs.dmg);
            }
          }
        }
      } else {
        fs.active = false;
        fs.g.visible = false;
      }
    }

    // 8. Persistent Burning Magma / Void / Frost Hazard Pools (swirling vortexPoolTex + pulsing rune rim)
    for (const hz of hazardPool) {
      if (!hz.active) continue;
      hz.life += dt;
      const remain = hz.maxLife - hz.life;
      const fade = remain < 1.5 ? clamp(remain / 1.5, 0, 1) : 1;
      hz.disc.rotation.y += dt * 1.45;
      hz.rim.rotation.y -= dt * 0.95;
      hz.mat.opacity = (0.62 + 0.14 * Math.sin(t * 7 + hz.x)) * fade;
      hz.rimMat.opacity = (0.62 + 0.18 * Math.sin(t * 5 + hz.z)) * fade;
      hz.tickT -= dt;
      if (pAlive && hz.tickT <= 0 && Math.hypot(P.pos.x - hz.x, P.pos.z - hz.z) <= hz.r && (P.pos.y - hz.y) < 1.1) {
        hz.tickT = 0.75;
        hurtPlayer(hz.dmg);
      }
      if (hz.life >= hz.maxLife) {
        hz.active = false;
        hz.g.visible = false;
      }
    }

    // 9. Leviathan Tidal Geyser Pillars (spiraling beamScrollTex vortex + foam core + expanding splash crowns)
    for (const gy of geyserPool) {
      if (!gy.active) continue;
      gy.t += dt;
      if (gy.t >= gy.chargeDur && gy.t < gy.chargeDur + gy.eruptDur) {
        const ef = clamp((gy.t - gy.chargeDur) / gy.eruptDur, 0, 1);
        gy.g.visible = true;
        const sc = Math.sin(ef * Math.PI);
        gy.g.scale.set(gy.r * 0.55, Math.max(0.15, sc * 1.25), gy.r * 0.55);
        gy.col.rotation.y += dt * 7.5;
        gy.core.rotation.y -= dt * 9.5;
        const c1 = 0.85 + ef * 1.65;
        const c2 = 0.65 + ef * 2.15;
        gy.crown1.position.y = 0.35 + ef * 2.6;
        gy.crown1.scale.set(c1, c1, 1);
        gy.crown2.position.y = 1.2 + ef * 4.4;
        gy.crown2.scale.set(c2, c2, 1);
        gy.crownMat.opacity = Math.sin(ef * Math.PI) * 0.82;
        if (!gy.hitDone) {
          gy.hitDone = true;
          addShake(0.42);
          bossSkillVFX?.spawnImpactBurst(gy.x, gy.y + 0.15, gy.z, gy.r * 1.25, 0x38d8ff, 0xd8fcff, gy.ownerId, 0.48);
          burst(gy.x, gy.y + 1.5, gy.z, 32, 0x38d8ff, 11, 4.2);
          if (pAlive && !gy.dodged && Math.hypot(P.pos.x - gy.x, P.pos.z - gy.z) <= gy.r) {
            hurtPlayer(gy.dmg);
          }
        }
      } else if (gy.t >= gy.chargeDur + gy.eruptDur) {
        gy.active = false;
        gy.g.visible = false;
        gy.ring = null;
      }
    }

    // 10. Damaging Traveling Boss Sword / Kick Waves (Jump/Dash/Perfect-Dodgeable Oriented Collision!)
    for (const sw of swordWavePool) {
      if (!sw.active) continue;
      sw.life += dt;
      const stepDist = sw.speed * dt;
      sw.x += sw.vx * dt;
      sw.z += sw.vz * dt;
      sw.traveled += stepDist;
      if (activeArena && Math.hypot(sw.x - activeArena.x, sw.z - activeArena.z) > activeArena.radius + 0.5) {
        burst(sw.x, sw.y, sw.z, 12, sw.color, 7, 1.8);
        sw.active = false;
        continue;
      }
      if (pAlive && !sw.hitDone && !sw.dodged && !(P.dash > 0) && !(P.inv > 0)) {
        const dx = P.pos.x - sw.x;
        const dz = P.pos.z - sw.z;
        const fx = Math.sin(sw.yaw);
        const fz = Math.cos(sw.yaw);
        const along = dx * fx + dz * fz;
        const lateral = Math.abs(dx * fz - dz * fx);
        const halfThick = 1.15 + stepDist * 0.55;
        const halfWidth = sw.width * 0.52 + 0.45;
        if (Math.abs(along) <= halfThick && lateral <= halfWidth) {
          const floorY = activeArena ? activeArena.floorY : Math.max(groundY(P.pos.x, P.pos.z), WATER_Y);
          const hAbove = P.pos.y - floorY;
          const isHorizontalWave = Math.abs(sw.roll) < 0.30;
          // Horizontal kick/slash waves can be jumped cleanly (hAbove >= 1.28m); tall/diagonal waves check vertical band!
          const vertHit = isHorizontalWave
            ? (hAbove < 1.28)
            : (Math.abs((P.pos.y + 0.9) - sw.y) < 1.95);
          if (vertHit) {
            sw.hitDone = true;
            hurtPlayer(sw.dmg);
            burst(sw.x, sw.y, sw.z, 22, sw.color, 10, 2.2);
            addShake(0.32);
          }
        }
      }
      if (sw.life >= sw.maxLife || sw.traveled >= sw.range) {
        sw.active = false;
      }
    }
  }

  /* ===== MAIN UPDATE LOOP (STRICT >180m DISTANCE CULLING = 0 FPS COST!) ===== */
  function update(dt, t) {
    if (!initialized) init();
    const safeDt = clamp(dt || 0, 0, 0.08);
    const time = Number.isFinite(t) ? t : 0;
    if (perfectDodgeCd > 0) perfectDodgeCd = Math.max(0, perfectDodgeCd - safeDt);

    let activeBoss = null;
    let bestDist = Infinity;

    const activeArenaId = bossPortals ? (bossPortals.getActiveArena?.()?.id || null) : null;
    if (bossPortals && activeArenaId !== lastActiveArenaId) {
      const prevId = lastActiveArenaId;
      if (prevId) onArenaExited(prevId, {});
      if (activeArenaId) onArenaEntered(activeArenaId);
      lastActiveArenaId = activeArenaId;
    }

    for (const b of bosses) {
      const isolatedOutside = !!(bossPortals && b.inPrivateArena && activeArenaId !== b.id);

      // Lazy on-demand GLB trigger: only download a boss model after game starts and player nears its portal/arena
      if (G.run && !b._modelLoadPromise && ctx.GLTFLoader) {
        if (activeArenaId === b.id) {
          ensureBossModel(b);
        } else if (b.inPrivateArena && Number.isFinite(b.portalX) && Number.isFinite(b.portalZ)) {
          if (Math.hypot(P.pos.x - b.portalX, P.pos.z - b.portalZ) < 85) ensureBossModel(b);
        } else if (!isolatedOutside && Math.hypot(P.pos.x - b.homeX, P.pos.z - b.homeZ) < 180) {
          ensureBossModel(b);
        }
      }

      // Dying dissolve animation — freeze yaw & zero velocity immediately!
      if (b.dying > 0) {
        b.vx = 0; b.vz = 0; b.vy = 0;
        b.vxAcc = 0; b.vzAcc = 0; b.groundYVel = 0;
        b.moveSpeed = 0; b.speedNorm = 0;
        b.vFwd = 0; b.vRight = 0;
        b.yawVel = 0; b.turnRate = 0; b.turnLead = 0;
        b.lungeFactor = 0; b.airborne = 0; b.castCharge = 0;
        if (isolatedOutside) {
          b.dying = 0;
          b.active = false;
          b.root.visible = false;
          b.culled = true;
          b.respawnT = 90.0;
          continue;
        }
        b.dying = Math.max(0, b.dying - safeDt);
        const f = clamp(b.dying / 2.6, 0, 1);
        b.root.visible = true;
        if (b.rig.nemesis) {
          b.rig.nemesis.update(safeDt);
          if(safeDt>0 && Math.random()<0.46){
            burst(b.pos.x+rand(-2,2),b.pos.y+1+7*f,b.pos.z+rand(-1,1),9,0xff5e18,8,2.4);
          }
        } else if (b.rig.sonarTitan) {
          b.root.scale.setScalar(1);
          b.rig.sonarTitan.update(safeDt, time);
          if (b.dying > 0.55 && Math.random() < 0.45) {
            burst(
              b.pos.x + rand(-2.8, 2.8),
              b.pos.y + rand(1.0, 1.5 + 7.5 * f),
              b.pos.z + rand(-2.8, 2.8),
              10,
              Math.random() < 0.5 ? 0xffc838 : 0xff8c24,
              9,
              2.8
            );
          }
        } else if (b.rig.kurogane) {
          b.root.scale.setScalar(1);
          b.rig.kurogane.update(safeDt, time);
          if (b.dying > 0.55 && Math.random() < 0.45) {
            burst(
              b.pos.x + rand(-2.0, 2.0),
              b.pos.y + rand(0.6, 1.0 + 3.8 * f),
              b.pos.z + rand(-2.0, 2.0),
              10,
              Math.random() < 0.55 ? 0xff2a55 : 0x9b30ff,
              9,
              2.5
            );
          }
        } else if (b.rig.aldrich) {
          b.root.scale.setScalar(1);
          b.rig.aldrich.update(safeDt, time);
          if (b.dying > 0.55 && Math.random() < 0.45) {
            burst(
              b.pos.x + rand(-2.8, 2.8),
              b.pos.y + rand(1.0, 1.5 + 7.2 * f),
              b.pos.z + rand(-2.8, 2.8),
              10,
              Math.random() < 0.55 ? 0xb84aff : 0xffd25a,
              9,
              2.8
            );
          }
        } else {
          b.root.scale.setScalar(0.12 + 0.88 * f);
          b.root.rotation.y += safeDt * 3.0;
          if (Math.random() < 0.45) {
            burst(b.pos.x + rand(-2.5, 2.5), b.pos.y + rand(0.5, 4.0), b.pos.z + rand(-2.5, 2.5), 10, b.def.colorHex, 9, 2.8);
          }
        }
        if (b.dying <= 0) {
          b.active = false;
          b.root.visible = false;
          b.respawnT = 90.0;
        }
        continue;
      }

      // Respawn timer when dead
      if (!b.active || !b.alive) {
        b.respawnT -= safeDt;
        if (b.respawnT <= 0) respawnBoss(b.id);
        continue;
      }

      // STRICT VISIBILITY & COMBAT ISOLATION (Private Boss Arenas) OR >180m Distance Culling
      const distHome = Math.hypot(P.pos.x - b.homeX, P.pos.z - b.homeZ);
      const distP = Math.hypot(P.pos.x - b.pos.x, P.pos.z - b.pos.z);
      if (isolatedOutside || (!bossPortals && distHome > 180 && distP > 180)) {
        if (!b.culled || b.root.visible || b.engaged) {
          b.culled = true;
          b.root.visible = false;
          if (b.engaged) resetBossCombat(b, false);
        }
        continue;
      }

      if (b.culled) {
        b.culled = false;
        b.root.visible = true;
        if (b.inPrivateArena && !b.engaged) b.yaw = 0;
        else if (b.rig.nemesis && !b.engaged) b.yaw = Math.atan2(P.pos.x - b.pos.x, P.pos.z - b.pos.z);
        b.pos.y = bossFloorY(b, b.pos.x, b.pos.z);
        snapBossVisuals(b);
      }

      // Smart shadow culling: only cast shadows when within 55m
      setBossShadows(b, distP < 55);

      b.stateT += safeDt;
      b.lastHitT += safeDt;
      b.hurt = Math.max(0, b.hurt - safeDt * 4.5);
      if (b.invulnT > 0) b.invulnT = Math.max(0, b.invulnT - safeDt);
      if (b.engagedT > 0) b.engagedT = Math.max(0, b.engagedT - safeDt);
      if (b.meleeTelegraphT > 0) b.meleeTelegraphT = Math.max(0, b.meleeTelegraphT - safeDt);

      // Slow stagger decay if untouched for > 7s
      if (b.staggeredT <= 0 && b.lastHitT > 7.0 && b.stagger > 0) {
        b.stagger = Math.max(0, b.stagger - safeDt * 6.5);
      }

      const angToP = Math.atan2(P.pos.x - b.pos.x, P.pos.z - b.pos.z);
      const busy = isStoryBusy();

      // Track closest engaged / arena boss for Raid HUD
      if ((b.engaged || distHome < b.arenaRadius + 14) && distP < bestDist) {
        bestDist = distP;
        activeBoss = b;
      }

      // Reset cleanly if player died or fled far out of arena (> 52m)
      if ((P.dead || distHome > 54) && b.engaged) {
        resetBossCombat(b, P.dead);
      }

      const cfg = BOSS_LOCO_CFG[b.id] || BOSS_LOCO_CFG.leviathan;
      const prevYaw = b.yaw;

      if (b.testFrozen) {
        brakeBossVel(b, safeDt, false);
        updateBossGroundY(b, safeDt);
      } else if (b.state === 'idle') {
        brakeBossVel(b, safeDt, true);
        updateBossGroundY(b, safeDt);
        smoothTurnYaw(b, angToP, 2.2, cfg.maxYawRate * 0.6, safeDt);
        if (G.run !== false && !P.dead && !busy && distHome <= b.arenaRadius + 6) {
          b.engaged = true;
          b.engagedT = 18.0;
          b.state = 'pursue';
          b.stateT = 0;
          b.cooldown = 0.9;
          addShake(0.5);
          burst(b.pos.x, b.pos.y + 2.2, b.pos.z, 45, b.def.colorHex, 11, 2.8);
          toast(`⚔ ${b.name} XUẤT CHIẾN!`);
          logMsg(`Bước vào đấu trường ${b.def.location} — ${b.name} (${b.starText}) nổi giận!`);
        }
      } else if (b.state === 'phase_shift') {
        brakeBossVel(b, safeDt, true);
        updateBossGroundY(b, safeDt);
        smoothTurnYaw(b, angToP, 5.0, cfg.maxYawRate, safeDt);
        b.castCharge = clamp(b.stateT / 1.25, 0, 1);
        if (Math.random() < 0.55) {
          burst(b.pos.x + rand(-2.5, 2.5), b.pos.y + rand(0.5, 4.0), b.pos.z + rand(-2.5, 2.5), 8, b.def.colorHex, 10, 2.6);
        }
        if (b.stateT >= 1.25) {
          b.castWarning = '';
          b.castCharge = 0;
          b.state = 'pursue';
          b.stateT = 0;
          b.cooldown = 0.55;
        }
      } else if (b.state === 'staggered') {
        b.staggeredT -= safeDt;
        brakeBossVel(b, safeDt, true);
        updateBossGroundY(b, safeDt);
        if (Math.random() < 0.25) {
          burst(b.pos.x + rand(-1.5, 1.5), b.pos.y + 2.5, b.pos.z + rand(-1.5, 1.5), 3, 0xffe26a, 5, 1.6);
        }
        if (b.staggeredT <= 0) {
          b.staggeredT = 0;
          b.stagger = 0;
          b.state = 'pursue';
          b.stateT = 0;
          b.cooldown = 0.75;
          burst(b.pos.x, b.pos.y + 1.8, b.pos.z, 32, b.def.colorHex, 10, 2.4);
        }
      } else if (b.state === 'pursue') {
        if (busy || P.dead) {
          b.state = 'idle';
          b.stateT = 0;
        } else {
          b.engagedT = Math.max(b.engagedT, 10.0);
          smoothTurnYaw(b, angToP, 5.8, cfg.maxYawRate, safeDt);
          const moveSpd = b.phase >= 2 ? cfg.p2Speed : cfg.maxSpeed;
          const desiredDist = cfg.desiredDist;
          b.strafeTimer -= safeDt;
          if (b.strafeTimer <= 0) {
            b.strafeDir = -b.strafeDir;
            b.strafeTimer = rand(3.5, 6.5);
          }
          const dirX = Math.sin(angToP);
          const dirZ = Math.cos(angToP);
          const tanX = dirZ * b.strafeDir;
          const tanZ = -dirX * b.strafeDir;

          // C1-continuous hysteresis + organic combat circling (bosses NEVER dead-stop like statues!)
          const approachBlend = smoothstep(desiredDist + 0.1, desiredDist + 1.5, distP);
          const backstepBlend = 1 - smoothstep(desiredDist - 1.2, desiredDist - 0.1, distP);
          const radSpd = approachBlend * moveSpd - backstepBlend * (0.25 * moveSpd);
          const circleBlend = 1 - smoothstep(desiredDist + 1.2, desiredDist + 4.4, distP);
          const weave = Math.sin(time * 1.7 + b.biome) * 0.12 * moveSpd;
          const tanSpd = circleBlend * (moveSpd * cfg.strafeScale) + (1 - circleBlend) * weave;

          const targetVx = dirX * radSpd + tanX * tanSpd;
          const targetVz = dirZ * radSpd + tanZ * tanSpd;
          // Critically-damped spring acceleration + organic curved arena-boundary steering!
          moveBossVel(b, targetVx, targetVz, safeDt, 2.5);

          const [nx, nz] = clampToArena(
            b,
            b.pos.x + b.vx * safeDt,
            b.pos.z + b.vz * safeDt,
            2.5
          );
          if (safeDt > 0) {
            b.vx = (nx - b.pos.x) / safeDt;
            b.vz = (nz - b.pos.z) / safeDt;
          }
          b.pos.x = nx;
          b.pos.z = nz;
          updateBossGroundY(b, safeDt);

          b.cooldown -= safeDt;
          if (b.cooldown <= 0) {
            pickNextAttack(b);
          }
        }
      } else if (b.state === 'attack') {
        if (busy || P.dead) {
          resetBossCombat(b, false);
        } else {
          b.engagedT = Math.max(b.engagedT, 12.0);
          updateBossAttack(b, safeDt, time, distP, angToP);
        }
      }

      if (safeDt > 0 && Math.abs(b.yaw - prevYaw) < 1e-7) {
        b.yawVel = damp(b.yawVel, 0, 14, safeDt);
        b.turnRate = damp(b.turnRate, 0, 14, safeDt);
        b.turnLead = clamp(b.turnRate / Math.max(0.5, cfg.maxYawRate), -1, 1);
      }
      syncBossLocoTelemetry(b, safeDt);

      // Sync visual root BEFORE animating rigs so world-space BladeRibbons, weapon tips & floor pinning have 0 1-frame lag!
      b.root.position.copy(b.visPos);
      b.root.rotation.set(0, b.visYaw, 0, 'YXZ');
      animateBossRig(b, safeDt, time);
    }

    updatePools(safeDt, time);
    if (bossSkillVFX) bossSkillVFX.update(safeDt, time);
    updateHud(activeBoss, safeDt);
  }

  function getActiveBoss() {
    let best = null;
    let bestDist = Infinity;
    for (const b of bosses) {
      if (!b.active || !b.alive || b.dying > 0 || b.culled) continue;
      const distHome = Math.hypot(P.pos.x - b.homeX, P.pos.z - b.homeZ);
      const distP = Math.hypot(P.pos.x - b.pos.x, P.pos.z - b.pos.z);
      if ((b.engaged || distHome < b.arenaRadius + 14) && distP < bestDist) {
        bestDist = distP;
        best = b;
      }
    }
    if (!best) return null;
    return {
      id: best.id,
      name: best.name,
      shortName: best.shortName,
      title: best.title,
      stars: best.stars,
      starText: best.starText,
      hp: best.hp,
      maxHp: best.maxHp,
      phase: best.phase,
      maxPhases: best.maxPhases,
      stagger: best.stagger,
      staggerMax: best.staggerMax,
      staggered: best.staggeredT > 0,
      staggeredT: best.staggeredT,
      castWarning: best.castWarning,
      color: best.def.colorHex,
      accentColor: best.def.accentColor,
      pos: best.pos,
      boss: best
    };
  }

  function getBossMarkers() {
    if (!initialized) init();
    const activeArenaId = bossPortals ? (bossPortals.getActiveArena?.()?.id || null) : null;
    return bosses.map((b) => {
      const usePortal = !!(bossPortals && b.inPrivateArena && activeArenaId !== b.id);
      return {
        id: b.id,
        bossId: b.id,
        name: b.name,
        shortName: b.shortName,
        title: b.title,
        location: b.def.location,
        biome: b.biome,
        x: usePortal ? b.portalX : (b.alive ? b.pos.x : b.homeX),
        z: usePortal ? b.portalZ : (b.alive ? b.pos.z : b.homeZ),
        homeX: usePortal ? b.portalX : b.homeX,
        homeZ: usePortal ? b.portalZ : b.homeZ,
        portalX: b.portalX,
        portalZ: b.portalZ,
        alive: b.alive && b.active && b.dying <= 0,
        dead: !b.alive || b.dying > 0,
        defeated: !b.alive || b.dying > 0,
        engaged: b.engaged,
        hp: b.hp,
        maxHp: b.maxHp,
        phase: b.phase,
        maxPhases: b.maxPhases,
        stars: b.stars,
        starText: b.starText,
        color: b.def.colorHex,
        accentColor: b.def.accentColor,
        respawnT: Math.max(0, b.respawnT),
        defeatedCount: b.defeatedCount
      };
    });
  }

  function dispose() {
    disposed=true;
    clearBossTelegraphs(null);
    for (const b of bosses) {
      b.rig.seaKing?.dispose();
      b.rig.sonarTitan?.dispose();
      b.rig.kurogane?.dispose();
      b.rig.nemesis?.dispose();
      b.rig.aldrich?.dispose();
      if (scene && b.root.parent === scene) scene.remove(b.root);
    }
    if (scene && fxRoot.parent === scene) scene.remove(fxRoot);
    if (bossSkillVFX) {
      bossSkillVFX.dispose();
      bossSkillVFX = null;
    }
    textures.dispose();
    for (const d of ownDisposables) {
      if (d && d.dispose) d.dispose();
    }
    ownDisposables.length = 0;
    if (hud.rootEl && hud.rootEl.parentNode) hud.rootEl.parentNode.removeChild(hud.rootEl);
    if (hud.styleEl && hud.styleEl.parentNode) hud.styleEl.parentNode.removeChild(hud.styleEl);
    hud.injected = false;
  }

  /* ===== DETERMINISTIC MULTI-FRAME QA & VERIFICATION HOOKS ===== */
  function countActiveSwordWaves(bossId = null) {
    let n = 0;
    for (const sw of swordWavePool) {
      if (sw.active && (!bossId || sw.ownerId === bossId)) n++;
    }
    return n;
  }

  function getBossSlashIntensity(b) {
    if (b.rig.nemesis?.getSlashIntensity) return b.rig.nemesis.getSlashIntensity();
    if (b.rig.kurogane?.getSlashIntensity) return b.rig.kurogane.getSlashIntensity();
    if (b.rig.sonarTitan?.getSlashIntensity) return b.rig.sonarTitan.getSlashIntensity();
    return 0;
  }

  function forceAttack(bossId, attackId) {
    if (!initialized) init();
    const b = findBossById(bossId);
    if (!b) return null;
    ensureBossModel(b);
    if (!b.active || !b.alive || b.dying > 0) respawnBoss(b.id);
    b.culled = false;
    b.root.visible = true;
    b.testFrozen = false;
    b.engaged = true;
    b.engagedT = 20.0;
    b.staggeredT = 0;
    b.invulnT = 0;
    clearBossTelegraphs(b.id);
    if (attackId) {
      const atkKey = String(attackId);
      b.state = 'attack';
      b.attackId = atkKey;
      b.stateT = 0;
      b.attackStep = 0;
      b.attackSubT = 0;
      b.meleeTelegraphT = 0;
      b.meleeHitDone = false;
      b.meleeDodged = false;
      b.vortexActive = false;
      b.castWarning = BOSS_ATTACK_WARNINGS[atkKey] || '';
      b.cooldown = 10.0;
    } else {
      pickNextAttack(b);
    }
    return { ok: true, id: b.id, attackId: b.attackId, phase: b.phase, state: b.state };
  }

  function setTestMode(bossId, mode) {
    if (!initialized) init();
    const targets = (!bossId || bossId === 'all') ? bosses : [findBossById(bossId)].filter(Boolean);
    if (targets.length === 0) return null;
    for (const b of targets) {
      ensureBossModel(b);
      if (typeof mode === 'string') {
        const m = mode.toLowerCase();
        if (m === 'reset') {
          respawnBoss(b.id);
        } else if (m === 'freeze') {
          b.testFrozen = true;
        } else if (m === 'unfreeze') {
          b.testFrozen = false;
        } else if (m === 'pursue' || m === 'circle') {
          if (!b.active || !b.alive || b.dying > 0) respawnBoss(b.id);
          b.testFrozen = false;
          b.culled = false;
          b.root.visible = true;
          b.engaged = true;
          b.engagedT = 60.0;
          b.state = 'pursue';
          b.stateT = 0;
          b.attackId = '';
          b.cooldown = 999.0;
          clearBossTelegraphs(b.id);
        } else if (m === 'idle') {
          b.testFrozen = false;
          resetBossCombat(b, false);
        } else if (m === 'phase2') {
          b.phase = Math.min(b.maxPhases, 2);
          b.hp = Math.min(b.hp, Math.floor(b.maxHp * 0.48));
        } else if (m === 'phase3') {
          b.phase = b.maxPhases;
          b.hp = Math.min(b.hp, Math.floor(b.maxHp * 0.22));
        } else if (m === 'staggered') {
          triggerStagger(b);
        }
      } else if (mode && typeof mode === 'object') {
        if (mode.reset) respawnBoss(b.id);
        if (typeof mode.freeze === 'boolean') b.testFrozen = mode.freeze;
        if (Number.isFinite(mode.phase)) b.phase = clamp(mode.phase | 0, 1, b.maxPhases);
        if (Number.isFinite(mode.hp)) b.hp = clamp(mode.hp, 1, b.maxHp);
        if (Number.isFinite(mode.cooldown)) b.cooldown = mode.cooldown;
        if (typeof mode.state === 'string') {
          b.state = mode.state;
          b.stateT = 0;
          if (mode.state === 'pursue') { b.engaged = true; b.engagedT = 60; }
        }
        if (typeof mode.attackId === 'string') forceAttack(b.id, mode.attackId);
      }
    }
    return targets.length === 1 ? getBossMotionSnapshot(targets[0].id) : targets.map((b) => getBossMotionSnapshot(b.id));
  }

  function getBossMotionSnapshot(bossId) {
    if (!initialized) init();
    const buildSnap = (b) => ({
      id: b.id,
      name: b.name,
      alive: b.alive,
      culled: b.culled,
      state: b.state,
      attackId: b.attackId,
      attackStep: b.attackStep,
      stateT: b.stateT,
      phase: b.phase,
      hitHeight: b.hitHeight,
      hitRadius: b.hitRadius,
      pos: { x: b.pos.x, y: b.pos.y, z: b.pos.z },
      visPos: { x: b.visPos.x, y: b.visPos.y, z: b.visPos.z },
      vel: { x: b.vx, y: b.vy, z: b.vz },
      moveSpeed: b.moveSpeed,
      maxSpeed: b.maxSpeed,
      speedNorm: b.speedNorm,
      vFwd: b.vFwd,
      vRight: b.vRight,
      yaw: b.yaw,
      visYaw: b.visYaw,
      yawVel: b.yawVel,
      turnRate: b.turnRate,
      turnLead: b.turnLead,
      airborne: b.airborne,
      leapProgress: b.leapProgress,
      lungeFactor: b.lungeFactor,
      castCharge: b.castCharge,
      activeSwordWaves: countActiveSwordWaves(b.id),
      slashIntensity: getBossSlashIntensity(b),
      rigDebug: b.rig.seaKing?.getMotionDebug?.()
        || b.rig.sonarTitan?.getStats?.()
        || b.rig.kurogane?.getStats?.()
        || b.rig.nemesis?.getStats?.()
        || b.rig.aldrich?.getStats?.()
        || null
    });
    if (bossId == null) return bosses.map(buildSnap);
    const b = findBossById(bossId);
    return b ? buildSnap(b) : null;
  }

  return {
    bosses,
    BOSS_DEFS,
    init,
    ensureBossModel,
    update,
    damageBossesInSlash,
    checkPerfectDodge,
    getActiveBoss,
    teleportToBoss,
    enterBossArena,
    exitBossArena,
    onArenaEntered,
    onArenaExited,
    respawnBoss,
    getBossMarkers,
    forceAttack,
    setTestMode,
    getBossMotionSnapshot,
    getActiveSwordWaveCount: countActiveSwordWaves,
    getSkillVFXStats: () => (bossSkillVFX ? bossSkillVFX.getStats() : null),
    getBossSkillVFX: () => bossSkillVFX,
    dispose
  };
}
