// High-Definition 3D Anime Creatures & Boss Dragon System for Aether Hunters
// Owns: 512x512 procedural creature textures (diffuse + bump + emissive),
//       Colossal GLB SkinnedMesh Dragons (Velkhana / Red Dragon) with silky flight dynamics & breath FX,
//       and HD Upgraded Monster Rigs (Slime Aether, Shadow Wolf, Starstone Golem, Aether Wyvern).

import { createGLBDragonManager, DRAGON_GLB_CONFIGS, sampleBiteJaw, sampleDragonPant } from './dragon_rig.js';

export const HD_MONSTER_DEFS = [
  { n: 'Aether Slime', c: 0x6be3ff, hp: 30, d: 6, s: 3.4, r: 1.6, z: 0.95, x: 12 },
  { n: 'Shadow Wolf', c: 0x8a6cff, hp: 62, d: 11, s: 6.0, r: 1.9, z: 0.86, x: 26 },
  { n: 'Starstone Golem', c: 0xffa05a, hp: 150, d: 20, s: 2.8, r: 2.6, z: 1.28, x: 70 },
  { n: 'Aether Wyrmling', c: 0x52e6ff, hp: 115, d: 16, s: 5.5, r: 2.4, z: 1.08, x: 55 }
];

export const DRAGON_VARIANTS = {
  celestial: {
    id: 'celestial',
    name: 'AETHER CELESTIAL DRAGON',
    title: 'Frost Elder Velkhana',
    scale: 1.0,
    hitRadius: 7.4,
    maxHp: 520,
    breathDmg: 16,
    biteDmg: 20,
    xp: 250,
    drops: 4,
    homeX: 22,
    homeZ: 58,
    orbitR: 58,
    soarAlt: 32,
    startAngle: -1.75,
    primaryHex: 0x8ae0ff,
    bellyHex: 0xeaf8ff,
    hornHex: 0xd8f8ff,
    spineHex: 0x62ecff,
    spineEmissive: 0x22c8ff,
    eyeHex: 0xffe86b,
    wingHex: 0xffffff,
    wingEmissive: 0x1a78cc,
    breathOuter: 0x2cd8ff,
    breathCore: 0xaaf6ff,
    breathLight: 0x70f4ff,
    accentColor: '#62ecff',
    colorHex: 0x62ecff
  },
  crimson: {
    id: 'crimson',
    name: 'STARSTONE CRIMSON DRAGON',
    title: 'Volcanic Tyrant Dragon',
    scale: 1.12,
    hitRadius: 8.0,
    maxHp: 680,
    breathDmg: 22,
    biteDmg: 26,
    xp: 300,
    drops: 4,
    homeX: -115,
    homeZ: -155,
    orbitR: 66,
    soarAlt: 36,
    startAngle: 0.45,
    primaryHex: 0xb03a36,
    bellyHex: 0x6e3a32,
    hornHex: 0x261a24,
    spineHex: 0xff8c38,
    spineEmissive: 0xff4c12,
    eyeHex: 0xffc842,
    wingHex: 0xffffff,
    wingEmissive: 0xc8300c,
    breathOuter: 0xff3b08,
    breathCore: 0xffca48,
    breathLight: 0xff7020,
    accentColor: '#ff6e28',
    colorHex: 0xff5a1f
  }
};

/* ===== LOCAL MATH HELPERS ===== */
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
function seededRng(seed) {
  let a = seed | 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/* ===== CANVAS & FALLBACK TEXTURE GENERATOR (512x512) ===== */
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

function finalizeTexture(THREE, tex, isColor, repeatX = 1, repeatY = 1, maxAniso = 4) {
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  if (isColor && THREE.SRGBColorSpace) {
    tex.colorSpace = THREE.SRGBColorSpace;
  } else if (!isColor && THREE.NoColorSpace) {
    tex.colorSpace = THREE.NoColorSpace;
  }
  if (maxAniso > 1) tex.anisotropy = maxAniso;
  tex.needsUpdate = true;
  return tex;
}

function makeFallbackDataTex(THREE, size, fn, isColor, repeatX = 1, repeatY = 1) {
  const data = new Uint8Array(size * size * 4);
  const out = [0, 0, 0, 255];
  for (let y = 0; y < size; y++) {
    const v = y / size;
    for (let x = 0; x < size; x++) {
      const u = x / size;
      fn(u, v, out);
      const idx = (y * size + x) * 4;
      data[idx] = clamp(out[0] | 0, 0, 255);
      data[idx + 1] = clamp(out[1] | 0, 0, 255);
      data[idx + 2] = clamp(out[2] | 0, 0, 255);
      data[idx + 3] = clamp(out[3] | 0, 0, 255);
    }
  }
  const tex = new THREE.DataTexture(data, size, size, THREE.RGBAFormat);
  return finalizeTexture(THREE, tex, isColor, repeatX, repeatY, 1);
}

/**
 * Generate crisp 512x512 procedural CanvasTextures (diffuse + bump + emissive) for dragons & HD monsters.
 * Falls back cleanly to 512x512 DataTextures in headless Node environments lacking a 2D canvas.
 */
export function createCreatureTextures(THREE, maxAniso = 4) {
  const S = 512;
  const aniso = Math.max(1, Math.min(8, maxAniso | 0));

  // Helper to paint overlapping dragon scales seamlessly across tile borders
  function buildDragonScalePair(variant) {
    const isCel = variant === 'celestial';
    const cDiff = makeCanvas2D(S);
    const cBump = makeCanvas2D(S);
    if (!cDiff || !cBump) {
      const map = makeFallbackDataTex(THREE, S, (u, v, o) => {
        const cols = 10, rows = 12;
        const ry = v * rows;
        const row = Math.floor(ry);
        const rx = u * cols + (row % 2) * 0.5;
        const fx = (rx - Math.floor(rx)) * 2 - 1;
        const fy = (ry - row);
        const d = Math.hypot(fx * 0.85, (fy - 0.35) * 1.15);
        const rim = clamp(1 - d, 0, 1);
        const ridge = Math.exp(-fx * fx * 22) * (1 - fy * 0.4);
        if (isCel) {
          o[0] = 68 + rim * 125 + ridge * 55;
          o[1] = 160 + rim * 85 + ridge * 35;
          o[2] = 215 + rim * 38;
        } else {
          const crack = d > 0.86 ? 1 : 0;
          o[0] = crack ? 255 : 42 + rim * 128 + ridge * 45;
          o[1] = crack ? 110 : 20 + rim * 36 + ridge * 24;
          o[2] = crack ? 35 : 28 + rim * 30;
        }
        o[3] = 255;
      }, true, 2, 2);
      const bump = makeFallbackDataTex(THREE, S, (u, v, o) => {
        const cols = 10, rows = 12;
        const ry = v * rows;
        const row = Math.floor(ry);
        const rx = u * cols + (row % 2) * 0.5;
        const fx = (rx - Math.floor(rx)) * 2 - 1;
        const fy = (ry - row);
        const d = Math.hypot(fx * 0.85, (fy - 0.35) * 1.15);
        const h = clamp((1 - d * 0.95) * 195 + Math.exp(-fx * fx * 20) * 60, 0, 255);
        o[0] = o[1] = o[2] = h;
        o[3] = 255;
      }, false, 2, 2);
      return { map, bump };
    }

    const gD = cDiff.g;
    const gB = cBump.g;
    const r = seededRng(isCel ? 4109 : 9203);

    // Base under-skin (cool deep sapphire or glowing magma crevice)
    gD.fillStyle = isCel ? '#133a6b' : '#2a0d12';
    gD.fillRect(0, 0, S, S);
    gB.fillStyle = '#141414';
    gB.fillRect(0, 0, S, S);

    // Subtle magma under-veins for crimson variant
    if (!isCel) {
      gD.save();
      gD.strokeStyle = 'rgba(255, 118, 32, 0.78)';
      gD.lineWidth = 4;
      for (let i = 0; i < 16; i++) {
        gD.beginPath();
        let x = r() * S, y = r() * S;
        gD.moveTo(x, y);
        for (let s = 0; s < 5; s++) {
          x += (r() - 0.5) * 90;
          y += (r() - 0.5) * 90;
          gD.lineTo(x, y);
        }
        gD.stroke();
      }
      gD.restore();
    }

    const cols = 10;
    const rows = 12;
    const cw = S / cols;
    const ch = S / rows;

    function drawSingleScale(cx, cy, sw, sh, tint) {
      // Scale contour path (pointed diamond-teardrop armor scale)
      const trace = (ctx2) => {
        ctx2.beginPath();
        ctx2.moveTo(cx, cy - sh * 0.58);
        ctx2.bezierCurveTo(cx + sw * 0.58, cy - sh * 0.32, cx + sw * 0.54, cy + sh * 0.34, cx, cy + sh * 0.72);
        ctx2.bezierCurveTo(cx - sw * 0.54, cy + sh * 0.34, cx - sw * 0.58, cy - sh * 0.32, cx, cy - sh * 0.58);
        ctx2.closePath();
      };

      // Diffuse scale
      gD.save();
      trace(gD);
      const gr = gD.createLinearGradient(cx, cy - sh * 0.55, cx, cy + sh * 0.72);
      if (isCel) {
        const hueShift = Math.round((tint - 0.5) * 18);
        gr.addColorStop(0.0, `hsl(${208 + hueShift}, 72%, 34%)`);
        gr.addColorStop(0.38, `hsl(${196 + hueShift}, 82%, 62%)`);
        gr.addColorStop(0.76, `hsl(${186 + hueShift}, 92%, 82%)`);
        gr.addColorStop(1.0, '#f5feff');
      } else {
        const lum = Math.round((tint - 0.5) * 8);
        gr.addColorStop(0.0, '#180d16');
        gr.addColorStop(0.35, `hsl(${352}, 58%, ${22 + lum}%)`);
        gr.addColorStop(0.72, `hsl(${8}, 74%, ${36 + lum}%)`);
        gr.addColorStop(0.92, '#c8602a');
        gr.addColorStop(1.0, '#ffb454');
      }
      gD.fillStyle = gr;
      gD.fill();

      // Overlap shadow & sharp cel rim
      gD.lineWidth = isCel ? 2.4 : 2.8;
      gD.strokeStyle = isCel ? 'rgba(18, 48, 92, 0.75)' : 'rgba(255, 110, 32, 0.55)';
      gD.stroke();

      // Central raised dorsal keel highlight & pearlescent shimmer
      gD.beginPath();
      gD.moveTo(cx, cy - sh * 0.36);
      gD.lineTo(cx, cy + sh * 0.54);
      gD.lineWidth = 2.2;
      gD.strokeStyle = isCel ? 'rgba(255, 255, 240, 0.72)' : 'rgba(255, 200, 120, 0.52)';
      gD.stroke();

      // Fine radiating enamel striations
      gD.lineWidth = 1;
      gD.strokeStyle = isCel ? 'rgba(255, 255, 255, 0.24)' : 'rgba(255, 168, 90, 0.16)';
      for (let k = -2; k <= 2; k++) {
        if (k === 0) continue;
        gD.beginPath();
        gD.moveTo(cx + k * sw * 0.08, cy - sh * 0.12);
        gD.lineTo(cx + k * sw * 0.18, cy + sh * 0.34);
        gD.stroke();
      }
      gD.restore();

      // Matching bump height
      gB.save();
      trace(gB);
      const gb = gB.createRadialGradient(cx, cy + sh * 0.05, sw * 0.04, cx, cy + sh * 0.05, sw * 0.62);
      gb.addColorStop(0.0, '#f2f2f2');
      gb.addColorStop(0.58, '#a8a8a8');
      gb.addColorStop(0.90, '#444444');
      gb.addColorStop(1.0, '#121212');
      gB.fillStyle = gb;
      gB.fill();
      gB.strokeStyle = '#080808';
      gB.lineWidth = 2.5;
      gB.stroke();
      // Keel bump peak
      gB.beginPath();
      gB.moveTo(cx, cy - sh * 0.32);
      gB.lineTo(cx, cy + sh * 0.52);
      gB.strokeStyle = '#ffffff';
      gB.lineWidth = 2.6;
      gB.stroke();
      gB.restore();
    }

    for (let row = -1; row <= rows + 1; row++) {
      const offsetX = ((row & 1) ? 0.5 : 0) * cw;
      for (let col = -1; col <= cols + 1; col++) {
        const tint = r();
        const cx = col * cw + offsetX;
        const cy = row * ch;
        drawSingleScale(cx, cy, cw * 1.12, ch * 1.32, tint);
      }
    }

    const map = finalizeTexture(THREE, new THREE.CanvasTexture(cDiff.canvas), true, 2, 2, aniso);
    const bump = finalizeTexture(THREE, new THREE.CanvasTexture(cBump.canvas), false, 2, 2, aniso);
    return { map, bump };
  }

  // Veined dramatic dragon wing membrane (celestial sapphire-cyan-gold & crimson magma-gold + shared bump)
  // Note: CanvasTexture flipY=true -> canvas bottom (y=S) maps to UV v=0 (bone root), top (y=0) maps to v=1 (scalloped trailing edge)
  function buildWingMembraneSet() {
    const buildOne = (isCel) => {
      const c = makeCanvas2D(S);
      if (!c) {
        return makeFallbackDataTex(THREE, S, (u, v, o) => {
          const vein = Math.exp(-Math.pow(Math.sin((u * 7 + v * 1.4) * Math.PI), 2) * 38);
          const edge = v > 0.88 ? 1 : 0;
          if (isCel) {
            o[0] = edge ? 24 : 22 + v * 68 + vein * 155;
            o[1] = edge ? 74 : 96 + v * 118 + vein * 130;
            o[2] = edge ? 155 : 196 + v * 58 + vein * 45;
            o[3] = 244;
          } else {
            o[0] = edge ? 68 : 132 + v * 115 + vein * 65;
            o[1] = edge ? 20 : 28 + v * 102 + vein * 120;
            o[2] = edge ? 16 : 22 + vein * 55;
            o[3] = 246;
          }
        }, true, 1, 1);
      }
      const g = c.g;
      const r = seededRng(isCel ? 7711 : 7789);

      // Vertical gradient from canvas bottom (v=0 bone root) to canvas top (v=1 trailing edge)
      const grad = g.createLinearGradient(0, S, 0, 0);
      if (isCel) {
        grad.addColorStop(0.0, 'rgba(18, 62, 138, 0.98)');
        grad.addColorStop(0.32, 'rgba(26, 118, 214, 0.96)');
        grad.addColorStop(0.68, 'rgba(58, 194, 246, 0.93)');
        grad.addColorStop(0.90, 'rgba(154, 236, 255, 0.92)');
        grad.addColorStop(1.0, 'rgba(255, 224, 132, 0.95)');
      } else {
        grad.addColorStop(0.0, 'rgba(32, 10, 20, 0.98)');
        grad.addColorStop(0.34, 'rgba(128, 22, 24, 0.96)');
        grad.addColorStop(0.68, 'rgba(218, 68, 22, 0.94)');
        grad.addColorStop(0.90, 'rgba(255, 148, 42, 0.93)');
        grad.addColorStop(1.0, 'rgba(255, 224, 112, 0.96)');
      }
      g.fillStyle = grad;
      g.fillRect(0, 0, S, S);

      // Subtle darker side-edge shadow framing along bone boundaries (u=0 and u=1) for crisp cel depth
      const sideGradL = g.createLinearGradient(0, 0, S * 0.22, 0);
      sideGradL.addColorStop(0, isCel ? 'rgba(12, 36, 92, 0.62)' : 'rgba(22, 6, 14, 0.68)');
      sideGradL.addColorStop(1, 'rgba(0,0,0,0)');
      g.fillStyle = sideGradL;
      g.fillRect(0, 0, S * 0.22, S);
      const sideGradR = g.createLinearGradient(S, 0, S * 0.78, 0);
      sideGradR.addColorStop(0, isCel ? 'rgba(12, 36, 92, 0.62)' : 'rgba(22, 6, 14, 0.68)');
      sideGradR.addColorStop(1, 'rgba(0,0,0,0)');
      g.fillStyle = sideGradR;
      g.fillRect(S * 0.78, 0, S * 0.22, S);

      // Crisp dark scalloped outer trim band at top (v=1 trailing edge) so wing silhouette pops against bright sky
      g.fillStyle = isCel ? 'rgba(16, 46, 106, 0.75)' : 'rgba(38, 10, 14, 0.80)';
      g.fillRect(0, 0, S, 18);
      g.fillStyle = isCel ? 'rgba(255, 234, 152, 0.88)' : 'rgba(255, 210, 96, 0.92)';
      g.fillRect(0, 18, S, 7);

      // Dramatic glowing crystal/magma veins fanning upward from root center (S*0.5, S) toward trailing edge
      for (let i = 0; i < 15; i++) {
        const uTgt = (i + 0.5) / 15;
        const xEnd = uTgt * S;
        const xStart = S * 0.5 + (uTgt - 0.5) * S * 0.22;
        g.beginPath();
        g.moveTo(xStart, S);
        let px = xStart, py = S;
        for (let seg = 1; seg <= 6; seg++) {
          const f = seg / 6;
          px = lerp(xStart, xEnd, f) + (r() - 0.5) * 20;
          py = S * (1 - f);
          g.lineTo(px, py);
        }
        g.strokeStyle = isCel ? 'rgba(195, 250, 255, 0.78)' : 'rgba(255, 206, 92, 0.82)';
        g.lineWidth = i % 3 === 1 ? 4.4 : 2.6;
        g.stroke();

        // Cross-linking arcane capillary arches
        g.strokeStyle = isCel ? 'rgba(145, 238, 255, 0.44)' : 'rgba(255, 140, 48, 0.46)';
        g.lineWidth = 1.6;
        for (let sub = 1; sub <= 3; sub++) {
          const sy = S * (1 - sub * 0.24);
          const sx = lerp(xStart, xEnd, sub * 0.24);
          g.beginPath();
          g.moveTo(sx, sy);
          g.quadraticCurveTo(sx + (r() - 0.5) * 75, sy - 28, sx + (r() - 0.5) * 110, sy - 58);
          g.stroke();
        }
      }

      // Luminous starlight / ember runes near outer sail
      for (let i = 0; i < 85; i++) {
        const x = (0.08 + r() * 0.84) * S;
        const y = (0.08 + r() * 0.58) * S;
        const rad = 1.6 + r() * 3.8;
        g.fillStyle = isCel ? 'rgba(255, 252, 206, 0.82)' : 'rgba(255, 230, 134, 0.80)';
        g.beginPath();
        g.arc(x, y, rad, 0, Math.PI * 2);
        g.fill();
      }
      return finalizeTexture(THREE, new THREE.CanvasTexture(c.canvas), true, 1, 1, aniso);
    };

    const cB = makeCanvas2D(S);
    let wingBump;
    if (!cB) {
      wingBump = makeFallbackDataTex(THREE, S, (u, v, o) => {
        const vein = Math.exp(-Math.pow(Math.sin((u * 7 + v * 1.4) * Math.PI), 2) * 38);
        const h = clamp(96 + vein * 145 + Math.sin(u * 40) * 12, 0, 255);
        o[0] = o[1] = o[2] = h;
        o[3] = 255;
      }, false, 1, 1);
    } else {
      const g = cB.g;
      g.fillStyle = '#5c5c5c';
      g.fillRect(0, 0, S, S);
      for (let i = 0; i < 15; i++) {
        const uTgt = (i + 0.5) / 15;
        g.beginPath();
        g.moveTo(S * 0.5 + (uTgt - 0.5) * S * 0.22, S);
        g.lineTo(uTgt * S, 0);
        g.strokeStyle = '#f0f0f0';
        g.lineWidth = 4.5;
        g.stroke();
      }
      for (let y = 0; y < S; y += 16) {
        g.strokeStyle = 'rgba(210,210,210,0.18)';
        g.lineWidth = 1.6;
        g.beginPath();
        g.moveTo(0, y);
        g.bezierCurveTo(S * 0.33, y + 6, S * 0.66, y - 6, S, y);
        g.stroke();
      }
      wingBump = finalizeTexture(THREE, new THREE.CanvasTexture(cB.canvas), false, 1, 1, aniso);
    }

    return {
      wingCelestialMap: buildOne(true),
      wingCrimsonMap: buildOne(false),
      wingBump
    };
  }

  // Shadow Wolf fur strata + glowing arcane rune markings (512x512)
  function buildWolfFurPair() {
    const cD = makeCanvas2D(S);
    const cB = makeCanvas2D(S);
    if (!cD || !cB) {
      const map = makeFallbackDataTex(THREE, S, (u, v, o) => {
        const tuft = Math.sin(u * 64 + Math.sin(v * 24) * 1.5) * 0.5 + 0.5;
        const rune = Math.abs(v - 0.5) < 0.04 && Math.sin(u * 38) > 0.45 ? 1 : 0;
        o[0] = rune ? 185 : 32 + tuft * 36;
        o[1] = rune ? 120 : 28 + tuft * 30;
        o[2] = rune ? 255 : 64 + tuft * 54;
        o[3] = 255;
      }, true, 2, 2);
      const bump = makeFallbackDataTex(THREE, S, (u, v, o) => {
        const tuft = Math.sin(u * 64 + Math.sin(v * 24) * 1.5) * 0.5 + 0.5;
        const h = clamp(60 + tuft * 175, 0, 255);
        o[0] = o[1] = o[2] = h;
        o[3] = 255;
      }, false, 2, 2);
      return { map, bump };
    }

    const gD = cD.g;
    const gB = cB.g;
    const r = seededRng(5521);

    gD.fillStyle = '#1d1836';
    gD.fillRect(0, 0, S, S);
    gB.fillStyle = '#404040';
    gB.fillRect(0, 0, S, S);

    // Layered directional anime fur tufts (wrapped vertically for seamless tiling)
    for (let i = 0; i < 1400; i++) {
      const x = r() * S;
      const y = r() * S;
      const len = 18 + r() * 34;
      const wid = 3 + r() * 5.5;
      const drift = (r() - 0.5) * 8;
      const tone = r();
      const col = tone < 0.45 ? '#28224c' : tone < 0.80 ? '#3a336a' : '#645c9b';
      const bCol = tone < 0.45 ? '#7c7c7c' : tone < 0.80 ? '#b6b6b6' : '#efefef';

      for (const oy of [0, -S, S]) {
        const yy = y + oy;
        if (yy + len < -4 || yy > S + 4) continue;
        gD.beginPath();
        gD.moveTo(x - wid * 0.5, yy);
        gD.quadraticCurveTo(x + drift * 0.5, yy + len * 0.55, x + drift, yy + len);
        gD.quadraticCurveTo(x + wid * 0.5 + drift * 0.4, yy + len * 0.45, x + wid * 0.5, yy);
        gD.closePath();
        gD.fillStyle = col;
        gD.fill();

        gB.beginPath();
        gB.moveTo(x, yy);
        gB.lineTo(x + drift, yy + len);
        gB.strokeStyle = bCol;
        gB.lineWidth = wid * 0.55;
        gB.stroke();
      }
    }

    // Glowing arcane shadow-wolf rune stripe markings
    gD.save();
    gD.strokeStyle = 'rgba(176, 114, 255, 0.78)';
    gD.lineWidth = 3.2;
    for (let band = 0; band < 3; band++) {
      const bx = 85 + band * 170;
      gD.beginPath();
      gD.moveTo(bx, 0);
      for (let y = 0; y <= S; y += 32) {
        gD.lineTo(bx + Math.sin(y * 0.08 + band) * 14, y);
      }
      gD.stroke();
      // Diamond arcane glyphs along the band
      for (let y = 32; y < S; y += 96) {
        gD.fillStyle = 'rgba(214, 174, 255, 0.88)';
        gD.beginPath();
        gD.moveTo(bx, y - 10);
        gD.lineTo(bx + 7, y);
        gD.lineTo(bx, y + 10);
        gD.lineTo(bx - 7, y);
        gD.closePath();
        gD.fill();
      }
    }
    gD.restore();

    return {
      map: finalizeTexture(THREE, new THREE.CanvasTexture(cD.canvas), true, 2, 2, aniso),
      bump: finalizeTexture(THREE, new THREE.CanvasTexture(cB.canvas), false, 2, 2, aniso)
    };
  }

  // Starstone Golem cracked obsidian/granite basalt + molten rune seams + emissive map (512x512)
  function buildGolemBasaltSet() {
    const cD = makeCanvas2D(S);
    const cB = makeCanvas2D(S);
    const cE = makeCanvas2D(S);
    if (!cD || !cB || !cE) {
      const map = makeFallbackDataTex(THREE, S, (u, v, o) => {
        const crack = Math.abs(Math.sin(u * 14 + Math.cos(v * 12))) < 0.08 ? 1 : 0;
        const grain = (Math.sin(u * 90) * Math.cos(v * 90) * 0.5 + 0.5) * 28;
        o[0] = crack ? 255 : 64 + grain;
        o[1] = crack ? 168 : 66 + grain;
        o[2] = crack ? 64 : 88 + grain;
        o[3] = 255;
      }, true, 2, 2);
      const bump = makeFallbackDataTex(THREE, S, (u, v, o) => {
        const crack = Math.abs(Math.sin(u * 14 + Math.cos(v * 12))) < 0.08 ? 1 : 0;
        const h = crack ? 18 : 165 + Math.sin(u * 70) * Math.cos(v * 70) * 40;
        o[0] = o[1] = o[2] = clamp(h, 0, 255);
        o[3] = 255;
      }, false, 2, 2);
      const emissive = makeFallbackDataTex(THREE, S, (u, v, o) => {
        const crack = Math.abs(Math.sin(u * 14 + Math.cos(v * 12))) < 0.08 ? 1 : 0;
        o[0] = crack ? 255 : 0;
        o[1] = crack ? 140 : 0;
        o[2] = crack ? 28 : 0;
        o[3] = 255;
      }, true, 2, 2);
      return { map, bump, emissive };
    }

    const gD = cD.g;
    const gB = cB.g;
    const gE = cE.g;
    const r = seededRng(8842);

    gD.fillStyle = '#3c3f57';
    gD.fillRect(0, 0, S, S);
    gB.fillStyle = '#a4a4a4';
    gB.fillRect(0, 0, S, S);
    gE.fillStyle = '#000000';
    gE.fillRect(0, 0, S, S);

    // Chiseled granite/obsidian facets & mineral flecks
    for (let i = 0; i < 240; i++) {
      const x = r() * S, y = r() * S;
      const w = 18 + r() * 54, h = 14 + r() * 44;
      const lum = Math.round(42 + r() * 46);
      gD.fillStyle = `rgb(${lum}, ${lum + 3}, ${lum + 22})`;
      gD.fillRect(x - w * 0.5, y - h * 0.5, w, h);
      const bl = Math.round(115 + r() * 95);
      gB.fillStyle = `rgb(${bl},${bl},${bl})`;
      gB.fillRect(x - w * 0.5, y - h * 0.5, w, h);
    }

    // Fine stone pores & speckles
    for (let i = 0; i < 1600; i++) {
      const x = r() * S, y = r() * S, sz = 1 + r() * 2.5;
      gD.fillStyle = r() < 0.5 ? 'rgba(20,22,36,0.45)' : 'rgba(155,165,205,0.28)';
      gD.fillRect(x, y, sz, sz);
      gB.fillStyle = r() < 0.5 ? 'rgba(55,55,55,0.5)' : 'rgba(225,225,225,0.45)';
      gB.fillRect(x, y, sz, sz);
    }

    // Deep branching magma fracture seams & carved Starstone runes
    const drawCrack = (x0, y0, ang, steps, width, glow) => {
      let x = x0, y = y0, a = ang;
      const pts = [[x, y]];
      for (let i = 0; i < steps; i++) {
        a += (r() - 0.5) * 0.85;
        x += Math.cos(a) * (24 + r() * 34);
        y += Math.sin(a) * (24 + r() * 34);
        pts.push([x, y]);
      }
      const trace = (ctx2) => {
        ctx2.beginPath();
        ctx2.moveTo(pts[0][0], pts[0][1]);
        for (let i = 1; i < pts.length; i++) ctx2.lineTo(pts[i][0], pts[i][1]);
      };
      // Recessed bump groove
      gB.save();
      trace(gB);
      gB.strokeStyle = '#121212';
      gB.lineWidth = width + 4;
      gB.lineJoin = 'bevel';
      gB.stroke();
      gB.restore();

      // Dark charred crack edge on diffuse
      gD.save();
      trace(gD);
      gD.strokeStyle = '#141322';
      gD.lineWidth = width + 4;
      gD.lineJoin = 'bevel';
      gD.stroke();
      if (glow) {
        trace(gD);
        gD.strokeStyle = '#ff9c32';
        gD.lineWidth = width;
        gD.stroke();
        trace(gD);
        gD.strokeStyle = '#fff0a4';
        gD.lineWidth = Math.max(1.2, width * 0.42);
        gD.stroke();
      }
      gD.restore();

      if (glow) {
        gE.save();
        trace(gE);
        gE.strokeStyle = '#ff7b18';
        gE.lineWidth = width + 3;
        gE.lineJoin = 'bevel';
        gE.stroke();
        trace(gE);
        gE.strokeStyle = '#ffe88a';
        gE.lineWidth = Math.max(1.4, width * 0.55);
        gE.stroke();
        gE.restore();
      }
    };

    for (let i = 0; i < 14; i++) {
      drawCrack(r() * S, r() * S, r() * Math.PI * 2, 5 + (i % 4), 2.5 + r() * 2.5, i < 10);
    }

    // Carved ancient geometric Starstone sigil diamonds
    for (let i = 0; i < 6; i++) {
      const rx = 64 + (i % 3) * 190;
      const ry = 90 + Math.floor(i / 3) * 240;
      const drawSigil = (ctx2, col, lw) => {
        ctx2.save();
        ctx2.strokeStyle = col;
        ctx2.lineWidth = lw;
        ctx2.beginPath();
        ctx2.moveTo(rx, ry - 26);
        ctx2.lineTo(rx + 20, ry);
        ctx2.lineTo(rx, ry + 26);
        ctx2.lineTo(rx - 20, ry);
        ctx2.closePath();
        ctx2.stroke();
        ctx2.beginPath();
        ctx2.arc(rx, ry, 7, 0, Math.PI * 2);
        ctx2.stroke();
        ctx2.restore();
      };
      drawSigil(gB, '#181818', 5);
      drawSigil(gD, '#ffbe48', 2.8);
      drawSigil(gE, '#ff9d2e', 3.4);
    }

    return {
      map: finalizeTexture(THREE, new THREE.CanvasTexture(cD.canvas), true, 2, 2, aniso),
      bump: finalizeTexture(THREE, new THREE.CanvasTexture(cB.canvas), false, 2, 2, aniso),
      emissive: finalizeTexture(THREE, new THREE.CanvasTexture(cE.canvas), true, 2, 2, aniso)
    };
  }

  // Glossy Aether Slime starry shimmer texture (512x512)
  function buildSlimePair() {
    const cD = makeCanvas2D(S);
    const cB = makeCanvas2D(S);
    if (!cD || !cB) {
      const map = makeFallbackDataTex(THREE, S, (u, v, o) => {
        const wave = Math.sin(u * 18 + v * 12) * 0.5 + 0.5;
        o[0] = 90 + wave * 65;
        o[1] = 225 + wave * 28;
        o[2] = 255;
        o[3] = 255;
      }, true, 1, 1);
      const bump = makeFallbackDataTex(THREE, S, (u, v, o) => {
        const h = clamp(128 + Math.sin(u * 24) * Math.cos(v * 24) * 55, 0, 255);
        o[0] = o[1] = o[2] = h;
        o[3] = 255;
      }, false, 1, 1);
      return { map, bump };
    }

    const gD = cD.g;
    const gB = cB.g;
    const r = seededRng(3307);

    const grad = gD.createLinearGradient(0, 0, 0, S);
    grad.addColorStop(0.0, '#c8fcff');
    grad.addColorStop(0.35, '#68e8ff');
    grad.addColorStop(0.75, '#34c4f4');
    grad.addColorStop(1.0, '#4682e8');
    gD.fillStyle = grad;
    gD.fillRect(0, 0, S, S);

    // Swirling pastel aurora/nebula wisps inside the jelly
    for (let i = 0; i < 12; i++) {
      const x = r() * S, y = r() * S, rad = 45 + r() * 80;
      const rg = gD.createRadialGradient(x, y, 4, x, y, rad);
      rg.addColorStop(0, i % 2 ? 'rgba(215, 178, 255, 0.34)' : 'rgba(210, 255, 255, 0.38)');
      rg.addColorStop(1, 'rgba(90, 220, 255, 0)');
      gD.fillStyle = rg;
      gD.beginPath();
      gD.arc(x, y, rad, 0, Math.PI * 2);
      gD.fill();
    }

    // Translucent floating bubbles + crisp white specular crescents + 4-point anime sparkles
    for (let i = 0; i < 55; i++) {
      const x = r() * S, y = r() * S, rad = 4 + r() * 14;
      gD.strokeStyle = 'rgba(255,255,255,0.52)';
      gD.lineWidth = 1.6;
      gD.beginPath();
      gD.arc(x, y, rad, 0, Math.PI * 2);
      gD.stroke();
      gD.fillStyle = 'rgba(255,255,255,0.8)';
      gD.beginPath();
      gD.arc(x - rad * 0.32, y - rad * 0.32, rad * 0.24, 0, Math.PI * 2);
      gD.fill();
    }
    for (let i = 0; i < 42; i++) {
      const x = r() * S, y = r() * S, sz = 4 + r() * 8;
      gD.fillStyle = 'rgba(255,255,245,0.92)';
      gD.beginPath();
      gD.moveTo(x, y - sz);
      gD.lineTo(x + sz * 0.28, y - sz * 0.28);
      gD.lineTo(x + sz, y);
      gD.lineTo(x + sz * 0.28, y + sz * 0.28);
      gD.lineTo(x, y + sz);
      gD.lineTo(x - sz * 0.28, y + sz * 0.28);
      gD.lineTo(x - sz, y);
      gD.lineTo(x - sz * 0.28, y - sz * 0.28);
      gD.closePath();
      gD.fill();
    }

    // Soft watery ripple bump
    gB.fillStyle = '#808080';
    gB.fillRect(0, 0, S, S);
    for (let i = 0; i < 36; i++) {
      const x = r() * S, y = r() * S, rad = 18 + r() * 44;
      const rg = gB.createRadialGradient(x, y, 2, x, y, rad);
      rg.addColorStop(0, '#c8c8c8');
      rg.addColorStop(0.6, '#707070');
      rg.addColorStop(1, '#808080');
      gB.fillStyle = rg;
      gB.beginPath();
      gB.arc(x, y, rad, 0, Math.PI * 2);
      gB.fill();
    }

    return {
      map: finalizeTexture(THREE, new THREE.CanvasTexture(cD.canvas), true, 1, 1, aniso),
      bump: finalizeTexture(THREE, new THREE.CanvasTexture(cB.canvas), false, 1, 1, aniso)
    };
  }

  // Scrolling volumetric flame/plasma breath texture (512x512)
  function buildBreathTex() {
    const c = makeCanvas2D(S);
    if (!c) {
      return makeFallbackDataTex(THREE, S, (u, v, o) => {
        const streak = Math.pow(Math.sin(u * Math.PI * 10 + v * 6) * 0.5 + 0.5, 1.8);
        const fade = Math.sin(clamp(v, 0, 1) * Math.PI);
        const val = clamp(streak * fade * 255, 0, 255);
        o[0] = o[1] = o[2] = val;
        o[3] = val;
      }, true, 1, 1);
    }
    const g = c.g;
    const r = seededRng(6619);
    g.clearRect(0, 0, S, S);
    // Subtle translucent base veil so high-contrast plasma streaks stay crisp against bright daylight sky
    const bg = g.createLinearGradient(0, 0, 0, S);
    bg.addColorStop(0.0, 'rgba(255,255,255,0.0)');
    bg.addColorStop(0.14, 'rgba(255,255,255,0.26)');
    bg.addColorStop(0.68, 'rgba(255,255,255,0.18)');
    bg.addColorStop(1.0, 'rgba(255,255,255,0.0)');
    g.fillStyle = bg;
    g.fillRect(0, 0, S, S);

    // High-contrast turbulent longitudinal frost/magma plasma ribbons
    for (let i = 0; i < 54; i++) {
      const x = r() * S;
      const isFine = i >= 26;
      const w = isFine ? (3 + r() * 7) : (10 + r() * 18);
      const peakA = isFine ? 0.92 : 0.54;
      const lg = g.createLinearGradient(0, 0, 0, S);
      lg.addColorStop(0, 'rgba(255,255,255,0)');
      lg.addColorStop(0.18, `rgba(255,255,255,${peakA})`);
      lg.addColorStop(0.76, `rgba(255,255,255,${(peakA * 0.42).toFixed(2)})`);
      lg.addColorStop(1, 'rgba(255,255,255,0)');
      g.strokeStyle = lg;
      g.lineWidth = w;
      g.beginPath();
      g.moveTo(x, 0);
      g.bezierCurveTo(x + (r() - 0.5) * 65, S * 0.35, x + (r() - 0.5) * 65, S * 0.70, x + (r() - 0.5) * 36, S);
      g.stroke();
    }
    return finalizeTexture(THREE, new THREE.CanvasTexture(c.canvas), true, 2, 1, aniso);
  }

  const dragonCel = buildDragonScalePair('celestial');
  const dragonCrim = buildDragonScalePair('crimson');
  const wings = buildWingMembraneSet();
  const wolf = buildWolfFurPair();
  const golem = buildGolemBasaltSet();
  const slime = buildSlimePair();
  const breathMap = buildBreathTex();

  const all = [
    dragonCel.map, dragonCel.bump,
    dragonCrim.map, dragonCrim.bump,
    wings.wingCelestialMap, wings.wingCrimsonMap, wings.wingBump,
    wolf.map, wolf.bump,
    golem.map, golem.bump, golem.emissive,
    slime.map, slime.bump,
    breathMap
  ];

  return {
    dragonCelestialMap: dragonCel.map,
    dragonCelestialBump: dragonCel.bump,
    dragonCrimsonMap: dragonCrim.map,
    dragonCrimsonBump: dragonCrim.bump,
    wingCelestialMap: wings.wingCelestialMap,
    wingCrimsonMap: wings.wingCrimsonMap,
    wingBump: wings.wingBump,
    wolfFurMap: wolf.map,
    wolfFurBump: wolf.bump,
    golemBasaltMap: golem.map,
    golemBasaltBump: golem.bump,
    golemEmissiveMap: golem.emissive,
    slimeMap: slime.map,
    slimeBump: slime.bump,
    breathMap,
    dispose() {
      for (const tex of all) if (tex && tex.dispose) tex.dispose();
    }
  };
}

/* ===== MAIN CREATURE SYSTEM FACTORY ===== */
export function createCreatureSystem(ctx = {}) {
  const THREE = ctx.THREE || globalThis.THREE;
  if (!THREE) throw new Error('createCreatureSystem requires ctx.THREE');

  const scene = ctx.scene;
  const P = ctx.P || { pos: new THREE.Vector3(), face: 0, dead: false, inv: 0, lvl: 1, hp: 100, maxHp: 100 };
  const G = ctx.G || { run: true, score: 0, kills: 0, kk: [0, 0, 0, 0], crystals: 0 };
  const heightAt = ctx.heightAt || (() => 0);
  const groundY = ctx.groundY || ((x, z) => Math.max(heightAt(x, z), (ctx.WATER_Y ?? -1.2) - 0.4));
  const WATER_Y = ctx.WATER_Y ?? -1.2;
  const isBlockedGround = typeof ctx.isBlockedGround === 'function'
    ? ctx.isBlockedGround
    : ((x, z) => !Number.isFinite(x) || !Number.isFinite(z) || heightAt(x, z) <= WATER_Y + 0.5);

  const hurtPlayer = ctx.hurtPlayer || (() => {});
  const burst = ctx.burst || (() => {});
  const spawnDmg = ctx.spawnDmg || (() => {});
  const addShake = ctx.addShake || (() => {});
  const addHitStop = ctx.addHitStop || (() => {});
  const addXp = ctx.addXp || (() => {});
  const spawnDrop = ctx.spawnDrop || (() => {});
  const logMsg = ctx.logMsg || (() => {});
  const toast = ctx.toast || (() => {});
  const onDragonKill = ctx.onDragonKill || (() => {});

  const OUT_FINE = ctx.OUT_FINE || null;
  const OUT_THIN = ctx.OUT_THIN || null;
  const OUT_MID = ctx.OUT_MID || null;
  const OUT_THICK = ctx.OUT_THICK || OUT_MID || null;

  const maxAniso = ctx.renderer && ctx.renderer.capabilities && ctx.renderer.capabilities.getMaxAnisotropy
    ? Math.min(8, ctx.renderer.capabilities.getMaxAnisotropy())
    : (ctx.maxAnisotropy || 4);

  const toon = ctx.toon || ((color, extra) => new THREE.MeshToonMaterial(Object.assign({ color, gradientMap: ctx.toonGrad || null }, extra || {})));
  const joint = ctx.joint || ((parent, x, y, z) => {
    const g = new THREE.Group();
    g.position.set(x, y, z);
    if (parent) parent.add(g);
    return g;
  });
  const mesh = ctx.mesh || ((geo, mat, x, y, z, parent, outline) => {
    const m = new THREE.Mesh(geo, mat);
    m.position.set(x, y, z);
    m.castShadow = true;
    m.receiveShadow = true;
    if (outline) {
      const o = new THREE.Mesh(geo, outline);
      o.castShadow = false;
      o.receiveShadow = false;
      m.add(o);
    }
    if (parent) parent.add(m);
    return m;
  });

  // 512x512 Procedural Creature Textures
  const textures = createCreatureTextures(THREE, maxAniso);

  // Colossal GLB SkinnedMesh Dragon Manager (deferred until spawnDragon / proximity after start)
  const dragonMgr = createGLBDragonManager({
    THREE,
    GLTFLoader: ctx.GLTFLoader || null,
    renderer: ctx.renderer || null,
    prepareModel: ctx.prepareModel,
    scene,
    basePath: ctx.dragonBasePath || './models/dragons',
    autoLoad: false
  });

  function sanitizeNormals(g) {
    const n = g.attributes && g.attributes.normal;
    if (!n) return g;
    let fixed = false;
    for (let i = 0; i < n.count; i++) {
      const x = n.getX(i), y = n.getY(i), z = n.getZ(i);
      const len = Math.hypot(x, y, z);
      if (!Number.isFinite(len) || len < 1e-4) {
        n.setXYZ(i, 0, 1, 0);
        fixed = true;
      } else if (Math.abs(len - 1) > 1e-3) {
        n.setXYZ(i, x / len, y / len, z / len);
        fixed = true;
      }
    }
    if (fixed) n.needsUpdate = true;
    return g;
  }

  // Local UV-safe geometry sculptors
  function sculptGeo(r, det, seed, amp, sx = 1, sy = 1, sz = 1) {
    const g = new THREE.IcosahedronGeometry(r, det);
    const p = g.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
      const n = Math.sin(x * 4.3 + seed) * Math.cos(y * 3.7 - seed * 1.3) * Math.sin(z * 4.1 + seed * 0.7);
      const f = 1 + n * amp;
      p.setXYZ(i, x * f * sx, y * f * sy, z * f * sz);
    }
    p.needsUpdate = true;
    g.computeVertexNormals();
    sanitizeNormals(g);
    g.computeBoundingBox();
    g.computeBoundingSphere();
    return g;
  }

  function makeCrystal(r, h) {
    const g = new THREE.CylinderGeometry(0.018, r, h, 6, 2, false);
    const p = g.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const y = p.getY(i);
      if (Math.abs(y) < h * 0.18) {
        p.setX(i, p.getX(i) * 1.38);
        p.setZ(i, p.getZ(i) * 1.38);
        p.setY(i, h * 0.24);
      }
    }
    p.needsUpdate = true;
    g.computeVertexNormals();
    sanitizeNormals(g);
    g.computeBoundingBox();
    g.computeBoundingSphere();
    return g;
  }

  // Curved dragon horn geometry (tapered swept arc along +Y, curving back in -Z and slightly outward in X)
  function makeCurvedHornGeo(rBase, len, curveBack, curveOut, segs = 10) {
    const g = new THREE.CylinderGeometry(rBase * 0.06, rBase, len, 7, segs, false);
    g.translate(0, len * 0.5, 0);
    const p = g.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const y = p.getY(i);
      const f = clamp(y / len, 0, 1);
      const f2 = f * f;
      const x = p.getX(i) + curveOut * f2;
      const z = p.getZ(i) - curveBack * f2 + Math.sin(f * Math.PI) * curveBack * 0.15;
      p.setXYZ(i, x, y, z);
    }
    p.needsUpdate = true;
    g.computeVertexNormals();
    sanitizeNormals(g);
    g.computeBoundingBox();
    g.computeBoundingSphere();
    return g;
  }

  // Build scalloped curved dragon wing membrane panel between two 3D bone rays (root -> tipA and root -> tipB)
  // Uses a single apex vertex + 4x4 grid rings so every vertex has a valid non-zero normal and zero degeneracy.
  function makeWingPanelGeo(root, tipA, tipB, camber = 0.28, scallop = 0.22) {
    const Nu = 4, Nv = 4;
    const positions = [root[0], root[1], root[2]];
    const uvs = [0.5, 0.0];
    const indices = [];

    for (let iv = 1; iv <= Nv; iv++) {
      const v = iv / Nv; // >0 .. 1 = trailing edge
      for (let iu = 0; iu <= Nu; iu++) {
        const u = iu / Nu; // 0 = bone A, 1 = bone B
        const arch = Math.sin(u * Math.PI);
        const effV = v * (1 - scallop * arch * v);

        const ax = lerp(root[0], tipA[0], effV);
        const ay = lerp(root[1], tipA[1], effV);
        const az = lerp(root[2], tipA[2], effV);

        const bx = lerp(root[0], tipB[0], effV);
        const by = lerp(root[1], tipB[1], effV);
        const bz = lerp(root[2], tipB[2], effV);

        const px = lerp(ax, bx, u);
        const lift = camber * arch * Math.sin(v * Math.PI * 0.85);
        const py = lerp(ay, by, u) + lift;
        const pz = lerp(az, bz, u);

        positions.push(px, py, pz);
        uvs.push(u, v);
      }
    }

    const stride = Nu + 1;
    // Fan from single apex vertex (0) to first ring
    for (let iu = 0; iu < Nu; iu++) {
      indices.push(0, 1 + iu, 1 + iu + 1);
    }
    // Quads between subsequent rings
    for (let iv = 1; iv < Nv; iv++) {
      const r0 = 1 + (iv - 1) * stride;
      const r1 = 1 + iv * stride;
      for (let iu = 0; iu < Nu; iu++) {
        const a = r0 + iu;
        const b = a + 1;
        const c = r1 + iu;
        const d = c + 1;
        indices.push(a, c, b);
        indices.push(b, c, d);
      }
    }

    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    g.setIndex(indices);
    g.computeVertexNormals();
    sanitizeNormals(g);
    g.computeBoundingBox();
    g.computeBoundingSphere();
    return g;
  }

  // Shared basic accent materials
  const MAT_EYE_DARK = new THREE.MeshBasicMaterial({ color: 0x121026 });
  const MAT_WHITE = new THREE.MeshBasicMaterial({ color: 0xffffff });
  const MAT_BLUSH = new THREE.MeshBasicMaterial({ color: 0xff8ab8, transparent: true, opacity: 0.78 });
  const MAT_GOLD_GLOW = new THREE.MeshBasicMaterial({ color: 0xffe478 });
  const MAT_FANG = toon(0xf6f8ff, { emissive: 0x444866, emissiveIntensity: 0.15 });

  /* =========================================================================
   * PART 1: HIGH-DEFINITION ANIME MONSTER RIGS (Slime, Wolf, Golem, Wyvern)
   * ========================================================================= */

  // Shared HD geometries
  const HD_SLIME_DOME_GEO = (() => {
    const pts = [];
    for (let i = 0; i <= 22; i++) {
      const f = i / 22;
      const r = f < 0.10
        ? lerp(0.008, 0.56, f / 0.10)
        : Math.sin(Math.pow(f, 0.76) * Math.PI) * 0.80 * (1 + 0.14 * Math.sin(f * Math.PI * 2) * (1 - f));
      const y = f < 0.10 ? 0.0 : Math.pow(f, 0.90) * 1.14;
      pts.push(new THREE.Vector2(Math.max(0.004, r), y));
    }
    const g = new THREE.LatheGeometry(pts, 32);
    g.computeVertexNormals();
    sanitizeNormals(g);
    return g;
  })();

  const HD_SLIME_EAR_GEO = (() => {
    const g = new THREE.CylinderGeometry(0.008, 0.15, 0.46, 12, 5);
    g.translate(0, 0.20, 0);
    const p = g.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const y = p.getY(i);
      p.setZ(i, p.getZ(i) - y * y * 0.36);
    }
    p.needsUpdate = true;
    g.computeVertexNormals();
    sanitizeNormals(g);
    return g;
  })();

  const HD_SLIME_CROWN_GEO = (() => {
    const g = new THREE.TorusGeometry(0.21, 0.026, 8, 22);
    g.rotateX(Math.PI / 2);
    return g;
  })();

  const HD_RIPPLE_GEO = (() => {
    const g = new THREE.RingGeometry(0.42, 0.78, 28);
    g.rotateX(-Math.PI / 2);
    return g;
  })();

  // 1) Slime Aether HD
  function buildHDSlimeRig() {
    const root = new THREE.Group();
    const jellyMat = toon(0x8af0ff, {
      map: textures.slimeMap,
      bumpMap: textures.slimeBump,
      bumpScale: 0.035,
      emissive: 0x12669a,
      emissiveIntensity: 0.38,
      transparent: true,
      opacity: 0.80,
      depthWrite: false
    });
    const innerShellMat = new THREE.MeshBasicMaterial({
      color: 0x8ef7ff,
      transparent: true,
      opacity: 0.24,
      side: THREE.BackSide,
      depthWrite: false
    });
    const coreMat = toon(0xe6ffff, { emissive: 0x52e4ff, emissiveIntensity: 1.35 });
    const finMat = toon(0x88f2ff, { map: textures.slimeMap, emissive: 0x1d8ad0, emissiveIntensity: 0.48 });
    const crownMat = toon(0xffe885, { emissive: 0xffb838, emissiveIntensity: 0.95 });
    const rippleMat = new THREE.MeshBasicMaterial({
      color: 0x9cf6ff,
      transparent: true,
      opacity: 0.42,
      side: THREE.DoubleSide,
      depthWrite: false
    });

    const body = joint(root, 0, 0, 0);
    const dome = mesh(HD_SLIME_DOME_GEO, jellyMat, 0, 0, 0, body, OUT_MID);
    dome.renderOrder = 2;

    // Fresnel inner depth shell
    const inner = new THREE.Mesh(HD_SLIME_DOME_GEO, innerShellMat);
    inner.scale.set(0.90, 0.92, 0.90);
    inner.position.y = 0.04;
    inner.castShadow = false;
    inner.renderOrder = 1;
    body.add(inner);

    // Shimmering star-nebula core + rotating prism + halo + orbiting star motes
    const core = joint(body, 0, 0.48, 0);
    const cr = mesh(new THREE.OctahedronGeometry(0.24, 0), coreMat, 0, 0, 0, core);
    cr.scale.set(0.82, 1.35, 0.82);
    cr.castShadow = false;
    const coreRing = mesh(new THREE.TorusGeometry(0.34, 0.024, 8, 22), MAT_GOLD_GLOW, 0, 0, 0, core);
    coreRing.rotation.x = Math.PI / 3;
    coreRing.castShadow = false;
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * Math.PI * 2;
      const mote = mesh(new THREE.OctahedronGeometry(0.048, 0), MAT_WHITE, Math.cos(a) * 0.36, (i % 2 ? 0.12 : -0.10), Math.sin(a) * 0.36, core);
      mote.castShadow = false;
    }

    // Floating sculpted golden anime crown halo
    const crown = joint(body, 0, 1.24, -0.02);
    const crRing = mesh(HD_SLIME_CROWN_GEO, crownMat, 0, 0, 0, crown, OUT_FINE);
    crRing.castShadow = false;
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * Math.PI * 2;
      const tip = mesh(new THREE.ConeGeometry(0.036, 0.13, 5), crownMat, Math.cos(a) * 0.19, 0.06, Math.sin(a) * 0.19, crown);
      tip.castShadow = false;
    }

    // Bouncy gelatinous ears
    const ears = [];
    [-1, 1].forEach((s) => {
      const eg = joint(body, s * 0.28, 0.90, -0.02);
      eg.rotation.set(-0.22, 0, -s * 0.38);
      mesh(HD_SLIME_EAR_GEO, finMat, 0, 0, 0, eg, OUT_FINE);
      ears.push(eg);
    });

    // Expressive multi-layer anime eyes, blush & brows
    const brows = [];
    const irisMat = new THREE.MeshBasicMaterial({ color: 0x38d8ff });
    [-1, 1].forEach((s) => {
      const e = mesh(new THREE.SphereGeometry(0.122, 16, 12), MAT_EYE_DARK, s * 0.25, 0.49, 0.65, body);
      e.scale.set(0.84, 1.28, 0.42);
      e.rotation.y = s * 0.26;
      e.castShadow = false;
      const iris = mesh(new THREE.SphereGeometry(0.072, 10, 8), irisMat, 0, -0.036, 0.078, e);
      iris.scale.set(1.0, 0.72, 0.45);
      iris.castShadow = false;
      const h1 = mesh(new THREE.SphereGeometry(0.044, 8, 8), MAT_WHITE, -0.030, 0.048, 0.098, e);
      h1.castShadow = false;
      const h2 = mesh(new THREE.SphereGeometry(0.022, 6, 6), MAT_WHITE, 0.036, -0.044, 0.094, e);
      h2.castShadow = false;

      const bl = mesh(new THREE.SphereGeometry(0.076, 10, 8), MAT_BLUSH, s * 0.38, 0.35, 0.60, body);
      bl.scale.set(1.25, 0.58, 0.25);
      bl.rotation.y = s * 0.44;
      bl.castShadow = false;

      const br = mesh(new THREE.BoxGeometry(0.17, 0.036, 0.032), MAT_EYE_DARK, s * 0.25, 0.66, 0.62, body);
      br.rotation.set(0, s * 0.24, -s * 0.40);
      br.visible = false;
      br.castShadow = false;
      brows.push(br);
    });
    const mouth = mesh(new THREE.TorusGeometry(0.078, 0.020, 8, 16, Math.PI), MAT_EYE_DARK, 0, 0.35, 0.70, body);
    mouth.rotation.z = Math.PI;
    mouth.castShadow = false;

    // Watery ground ripple ring
    const ripple = new THREE.Mesh(HD_RIPPLE_GEO, rippleMat);
    ripple.position.y = 0.03;
    ripple.castShadow = false;
    ripple.receiveShadow = false;
    ripple.renderOrder = 1;
    root.add(ripple);

    return {
      root,
      kind: 0,
      body,
      core,
      coreRing,
      crown,
      ears,
      brows,
      ripple,
      rippleMat,
      flashMats: [jellyMat, finMat, crownMat],
      baseEm: [0x12669a, 0x1d8ad0, 0xffb838],
      baseEmI: [0.38, 0.48, 0.95]
    };
  }

  // 2) Sói Bóng Đêm HD (Shadow Wolf)
  function buildHDWolfRig() {
    const root = new THREE.Group();
    const furMat = toon(0x463d7a, {
      map: textures.wolfFurMap,
      bumpMap: textures.wolfFurBump,
      bumpScale: 0.055
    });
    const darkMat = toon(0x1b1634, {
      map: textures.wolfFurMap,
      bumpMap: textures.wolfFurBump,
      bumpScale: 0.045
    });
    const bellyMat = toon(0x7c74a8, { map: textures.wolfFurMap });
    const glowMat = toon(0xba7eff, { emissive: 0x8638ff, emissiveIntensity: 1.15 });
    const eyeMat = new THREE.MeshBasicMaterial({ color: 0xffd656 });

    const body = joint(root, 0, 0.80, 0);
    // Muscular chest, sleek waist, powerful rump
    const chest = mesh(new THREE.SphereGeometry(0.45, 20, 16), furMat, 0, 0.06, 0.26, body, OUT_THIN);
    chest.scale.set(0.86, 0.94, 1.18);
    const waist = mesh(new THREE.CylinderGeometry(0.28, 0.36, 0.72, 14), furMat, 0, 0.03, -0.16, body, OUT_THIN);
    waist.rotation.x = Math.PI / 2;
    waist.scale.x = 0.82;
    const rump = mesh(new THREE.SphereGeometry(0.34, 16, 14), furMat, 0, 0.05, -0.48, body, OUT_THIN);
    rump.scale.set(0.88, 0.90, 1.10);
    const belly = mesh(new THREE.SphereGeometry(0.30, 14, 10), bellyMat, 0, -0.12, 0.06, body);
    belly.scale.set(0.70, 0.58, 1.88);
    belly.castShadow = false;

    // Articulated shoulder blades
    const shoulders = [];
    [-1, 1].forEach((s) => {
      const sb = joint(body, s * 0.28, 0.12, 0.34);
      const blade = mesh(new THREE.SphereGeometry(0.19, 12, 10), darkMat, 0, 0, 0, sb, OUT_FINE);
      blade.scale.set(0.65, 1.25, 1.15);
      shoulders.push(sb);
    });

    // Jagged dorsal shadow spines along spine
    for (let i = 0; i < 5; i++) {
      const sp = mesh(new THREE.ConeGeometry(0.088 - i * 0.008, 0.38 - i * 0.03, 6), i % 2 ? glowMat : darkMat, 0, 0.38 - i * 0.03, 0.28 - i * 0.21, body, OUT_FINE);
      sp.rotation.x = -0.62;
    }

    // Neck + double-layered spiky shadow mane ruff
    const neck = joint(body, 0, 0.20, 0.54);
    mesh(new THREE.CylinderGeometry(0.22, 0.30, 0.40, 12), furMat, 0, 0.08, 0.08, neck, OUT_FINE).rotation.x = 0.46;
    for (let k = 0; k < 12; k++) {
      const a = (k / 12) * Math.PI * 2;
      const outer = k % 2 === 0;
      const rad = outer ? 0.27 : 0.22;
      const tuft = mesh(new THREE.ConeGeometry(outer ? 0.115 : 0.085, outer ? 0.48 : 0.38, 6), outer ? darkMat : glowMat, Math.cos(a) * rad, 0.08 + Math.sin(a) * (rad * 0.85), outer ? 0.02 : 0.09, neck, OUT_FINE);
      tuft.rotation.set(-0.98 + Math.sin(a) * 0.28, 0, -Math.cos(a) * 0.72);
    }

    // Sculpted angular anime wolf head, forehead rune scar, ears, eyes, snapping fanged jaw
    const head = joint(neck, 0, 0.26, 0.28);
    const skull = mesh(new THREE.SphereGeometry(0.24, 16, 14), furMat, 0, 0.03, 0.04, head, OUT_THIN);
    skull.scale.set(0.98, 0.88, 1.15);
    // Cheekbone fur ruffs
    [-1, 1].forEach((s) => {
      const cr = mesh(new THREE.ConeGeometry(0.08, 0.26, 5), darkMat, s * 0.22, -0.02, 0.05, head, OUT_FINE);
      cr.rotation.set(-0.55, 0, -s * 1.15);
    });
    // Tapered wolf snout & dark nose
    const snout = mesh(new THREE.CylinderGeometry(0.078, 0.15, 0.42, 8), furMat, 0, -0.01, 0.34, head, OUT_FINE);
    snout.rotation.x = Math.PI / 2;
    snout.scale.set(0.92, 1.0, 0.72);
    mesh(new THREE.SphereGeometry(0.058, 10, 8), darkMat, 0, 0.015, 0.55, head);

    // Glowing arcane rune scar on forehead
    const runeScar = mesh(new THREE.OctahedronGeometry(0.068, 0), glowMat, 0, 0.145, 0.23, head);
    runeScar.scale.set(0.55, 1.45, 0.30);
    runeScar.castShadow = false;

    // Articulated lower jaw with full upper & lower fang rows
    const jaw = joint(head, 0, -0.10, 0.16);
    mesh(new THREE.BoxGeometry(0.18, 0.072, 0.35), darkMat, 0, -0.02, 0.15, jaw, OUT_FINE);
    // Upper & lower canines + premolar fangs
    [[-0.072, 0.26, 0.095], [0.072, 0.26, 0.095], [-0.064, 0.16, 0.062], [0.064, 0.16, 0.062]].forEach(([sx, sz, h]) => {
      const lf = mesh(new THREE.ConeGeometry(0.022, h, 5), MAT_FANG, sx, 0.032, sz, jaw);
      lf.castShadow = false;
      const uf = mesh(new THREE.ConeGeometry(0.024, h * 1.1, 5), MAT_FANG, sx, -0.068, sz + 0.14, head);
      uf.rotation.x = Math.PI;
      uf.castShadow = false;
    });

    const ears = [];
    [-1, 1].forEach((s) => {
      const eg = joint(head, s * 0.15, 0.18, -0.03);
      eg.rotation.set(-0.18, s * 0.18, -s * 0.22);
      mesh(new THREE.ConeGeometry(0.105, 0.38, 6), darkMat, 0, 0.16, 0, eg, OUT_FINE);
      mesh(new THREE.ConeGeometry(0.058, 0.26, 5), glowMat, 0, 0.14, 0.04, eg).castShadow = false;
      ears.push(eg);

      // Slanted fierce amber wolf eye + brow ridge
      const ey = mesh(new THREE.BoxGeometry(0.105, 0.040, 0.032), eyeMat, s * 0.13, 0.078, 0.23, head);
      ey.rotation.set(0, s * 0.36, -s * 0.28);
      ey.castShadow = false;
      const brow = mesh(new THREE.BoxGeometry(0.13, 0.036, 0.06), darkMat, s * 0.13, 0.115, 0.22, head);
      brow.rotation.set(0, s * 0.36, -s * 0.28);
    });

    // 4 Articulated muscular quadruped legs with 3 glowing claws each
    const legs = [];
    [[-0.25, 0.38], [0.25, 0.38], [-0.24, -0.44], [0.24, -0.44]].forEach((q, idx) => {
      const hip = joint(body, q[0], -0.08, q[1]);
      mesh(new THREE.CylinderGeometry(0.105, 0.078, 0.40, 10), furMat, 0, -0.19, 0, hip, OUT_FINE);
      const knee = joint(hip, 0, -0.38, 0);
      mesh(new THREE.CylinderGeometry(0.074, 0.058, 0.38, 10), darkMat, 0, -0.18, 0, knee, OUT_FINE);
      mesh(new THREE.BoxGeometry(0.145, 0.080, 0.21), darkMat, 0, -0.36, 0.05, knee, OUT_FINE);
      [-0.042, 0, 0.042].forEach((cx) => {
        const cl = mesh(new THREE.ConeGeometry(0.018, 0.085, 4), glowMat, cx, -0.37, 0.17, knee);
        cl.rotation.x = Math.PI / 2;
        cl.castShadow = false;
      });
      legs.push({ hip, knee, front: idx < 2, side: idx % 2 ? 1 : -1 });
    });

    // 4-segment sinuous shadow-wisp tail plume
    const tail = [];
    let tp = joint(body, 0, 0.14, -0.70);
    for (let i = 0; i < 4; i++) {
      const seg = joint(tp, 0, 0, i ? -0.26 : 0);
      const rad = 0.155 - i * 0.022;
      const tm = mesh(new THREE.ConeGeometry(rad, 0.38, 8), i >= 2 ? glowMat : furMat, 0, 0, -0.16, seg, OUT_FINE);
      tm.rotation.x = -Math.PI / 2;
      if (i === 3) {
        // Billowing twin shadow wisps at tail tip
        [-0.08, 0.08].forEach((ox) => {
          const w = mesh(new THREE.ConeGeometry(0.07, 0.34, 5), glowMat, ox, 0.04, -0.22, seg);
          w.rotation.set(-Math.PI / 2 + 0.15, ox * 1.5, 0);
          w.castShadow = false;
        });
      }
      tail.push(seg);
      tp = seg;
    }

    return {
      root,
      kind: 1,
      body,
      shoulders,
      neck,
      head,
      jaw,
      ears,
      legs,
      tail,
      flashMats: [furMat, darkMat, glowMat],
      baseEm: [0x000000, 0x000000, 0x8638ff],
      baseEmI: [0, 0, 1.15]
    };
  }

  // 3) Golem Sao Đá HD (Starstone Golem)
  function buildHDGolemRig() {
    const root = new THREE.Group();
    const stoneMat = toon(0x7c82a2, {
      map: textures.golemBasaltMap,
      bumpMap: textures.golemBasaltBump,
      bumpScale: 0.08,
      emissive: 0xff8424,
      emissiveMap: textures.golemEmissiveMap,
      emissiveIntensity: 0.95
    });
    const lightStone = toon(0x9ca2c0, {
      map: textures.golemBasaltMap,
      bumpMap: textures.golemBasaltBump,
      bumpScale: 0.06
    });
    const darkStone = toon(0x3a3d56, {
      map: textures.golemBasaltMap,
      bumpMap: textures.golemBasaltBump,
      bumpScale: 0.07
    });
    const coreMat = toon(0xffd268, { emissive: 0xff7b1c, emissiveIntensity: 1.5 });
    const runeMat = new THREE.MeshBasicMaterial({ color: 0xffe27a });

    const body = joint(root, 0, 1.30, 0);
    // Sculpted basalt core torso + waist pedestal
    mesh(sculptGeo(0.76, 2, 2.2, 0.16, 1.18, 0.94, 0.84), stoneMat, 0, 0.46, 0, body, OUT_MID);
    mesh(new THREE.BoxGeometry(1.22, 0.36, 0.74), lightStone, 0, 0.92, -0.04, body, OUT_THIN);
    mesh(new THREE.CylinderGeometry(0.48, 0.38, 0.44, 8), darkStone, 0, -0.08, 0, body, OUT_THIN);

    // Multi-layered floating stone armor plates around the chest furnace
    const armorPlates = [];
    [
      [-0.56, 0.50, 0.48, 0.12, -0.42, 0.10],
      [0.56, 0.50, 0.48, 0.12, 0.42, -0.10],
      [-0.48, 0.56, -0.52, -0.14, 0.35, -0.12],
      [0.48, 0.56, -0.52, -0.14, -0.35, 0.12]
    ].forEach(([px, py, pz, rx, ry, rz]) => {
      const pl = joint(body, px, py, pz);
      pl.rotation.set(rx, ry, rz);
      mesh(new THREE.BoxGeometry(0.46, 0.58, 0.14), lightStone, 0, 0, 0, pl, OUT_FINE);
      mesh(new THREE.BoxGeometry(0.28, 0.08, 0.16), coreMat, 0, 0.08, 0.01, pl).castShadow = false;
      armorPlates.push({ g: pl, baseY: py });
    });

    // Pulsing Starstone furnace core + dual counter-rotating golden rune rings
    const core = joint(body, 0, 0.46, 0.48);
    const cGem = mesh(new THREE.OctahedronGeometry(0.30, 0), coreMat, 0, 0, 0, core);
    cGem.scale.set(0.95, 1.25, 0.78);
    cGem.castShadow = false;
    const halo = mesh(new THREE.TorusGeometry(0.42, 0.032, 8, 24), runeMat, 0, 0, 0.02, core);
    halo.castShadow = false;
    const haloInner = mesh(new THREE.TorusGeometry(0.30, 0.022, 6, 20), coreMat, 0, 0, 0.04, core);
    haloInner.rotation.x = Math.PI / 5;
    haloInner.castShadow = false;

    // Horned ancient stone visor helm
    const head = joint(body, 0, 1.16, 0.08);
    mesh(new THREE.BoxGeometry(0.58, 0.48, 0.52), stoneMat, 0, 0.14, 0, head, OUT_THIN);
    mesh(new THREE.BoxGeometry(0.48, 0.13, 0.12), darkStone, 0, 0.16, 0.24, head);
    const visor = mesh(new THREE.BoxGeometry(0.38, 0.075, 0.06), runeMat, 0, 0.16, 0.28, head);
    visor.castShadow = false;
    mesh(new THREE.OctahedronGeometry(0.07, 0), runeMat, 0, 0.30, 0.26, head).castShadow = false;
    [-1, 1].forEach((s) => {
      const horn = mesh(makeCurvedHornGeo(0.11, 0.52, 0.14, s * 0.16, 6), darkStone, s * 0.25, 0.34, -0.02, head, OUT_FINE);
      horn.rotation.set(-0.20, 0, -s * 0.34);
    });

    // Huge boulder pauldrons + erupting Starstone crystal clusters (shoulders + back)
    [-1, 1].forEach((s) => {
      mesh(sculptGeo(0.46, 2, s * 4.5, 0.20, 1.16, 0.88, 1.02), lightStone, s * 1.00, 0.80, 0, body, OUT_THIN);
      const sp1 = mesh(makeCrystal(0.15, 0.88), coreMat, s * 1.02, 1.18, -0.08, body, OUT_FINE);
      sp1.rotation.set(-0.22, 0, -s * 0.46);
      const sp2 = mesh(makeCrystal(0.11, 0.58), coreMat, s * 0.74, 1.16, -0.32, body, OUT_FINE);
      sp2.rotation.set(-0.48, 0, -s * 0.24);
      const sp3 = mesh(makeCrystal(0.10, 0.52), coreMat, s * 0.34, 1.12, -0.44, body, OUT_FINE);
      sp3.rotation.set(-0.68, 0, -s * 0.12);
    });

    // Orbiting satellite rocks & crystal fragments
    const orbit = joint(body, 0, 0.96, 0);
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * Math.PI * 2;
      const rad = i % 2 === 0 ? 1.56 : 1.38;
      if (i % 2 === 0) {
        const sh = mesh(new THREE.OctahedronGeometry(0.17, 0), coreMat, Math.cos(a) * rad, 0.18, Math.sin(a) * rad, orbit, OUT_FINE);
        sh.scale.set(0.65, 1.55, 0.65);
      } else {
        mesh(sculptGeo(0.19, 1, 3.1 + i, 0.22, 1.2, 0.85, 1.0), stoneMat, Math.cos(a) * rad, -0.06, Math.sin(a) * rad, orbit, OUT_FINE);
      }
    }

    // Massive articulated boulder arms & rune-knuckle gauntlets
    const arms = [];
    [-1, 1].forEach((s) => {
      const sh = joint(body, s * 1.08, 0.70, 0);
      mesh(new THREE.CylinderGeometry(0.24, 0.20, 0.70, 8), darkStone, 0, -0.35, 0, sh, OUT_THIN);
      const el = joint(sh, 0, -0.70, 0);
      mesh(new THREE.BoxGeometry(0.46, 0.76, 0.48), stoneMat, 0, -0.36, 0.04, el, OUT_MID);
      mesh(new THREE.BoxGeometry(0.50, 0.11, 0.52), coreMat, 0, -0.46, 0.04, el).castShadow = false;
      // Glowing knuckle runes + sculpted boulder fist
      mesh(sculptGeo(0.32, 2, s * 8.1, 0.18, 1.04, 0.96, 1.08), lightStone, 0, -0.78, 0.06, el, OUT_THIN);
      [-0.14, 0, 0.14].forEach((kx) => {
        mesh(new THREE.BoxGeometry(0.08, 0.08, 0.08), runeMat, kx, -0.82, 0.34, el).castShadow = false;
      });
      arms.push({ sh, el, s });
    });

    // Heavy stomping pillar legs
    const legs = [];
    [-1, 1].forEach((s) => {
      const hip = joint(root, s * 0.46, 1.12, 0);
      mesh(new THREE.CylinderGeometry(0.26, 0.21, 0.56, 8), darkStone, 0, -0.28, 0, hip, OUT_THIN);
      const knee = joint(hip, 0, -0.54, 0);
      mesh(new THREE.BoxGeometry(0.44, 0.58, 0.50), stoneMat, 0, -0.29, 0.04, knee, OUT_THIN);
      mesh(new THREE.BoxGeometry(0.48, 0.16, 0.58), lightStone, 0, -0.54, 0.08, knee, OUT_FINE);
      legs.push({ hip, knee, s });
    });

    return {
      root,
      kind: 2,
      body,
      core,
      halo,
      haloInner,
      armorPlates,
      head,
      orbit,
      arms,
      legs,
      flashMats: [stoneMat, lightStone, coreMat],
      baseEm: [0xff8424, 0x000000, 0xff7b1c],
      baseEmI: [0.95, 0, 1.5]
    };
  }

  // 4) Tiểu Long Aether (4th Elite Monster — Aether Wyvern / Drake)
  const WYVERN_PANEL_A = makeWingPanelGeo([0, 0, 0], [1.45, 0.18, 0.16], [1.15, -0.05, -0.78], 0.12, 0.18);
  const WYVERN_PANEL_B = makeWingPanelGeo([0, 0, 0], [1.15, -0.05, -0.78], [0.22, -0.08, -0.92], 0.10, 0.22);

  function buildHDWyvernRig() {
    const root = new THREE.Group();
    const scaleMat = toon(0x9ceeff, {
      map: textures.dragonCelestialMap,
      bumpMap: textures.dragonCelestialBump,
      bumpScale: 0.055,
      emissive: 0x0c426a,
      emissiveIntensity: 0.24
    });
    const wingMat = toon(0x98f2ff, {
      map: textures.wingCelestialMap,
      bumpMap: textures.wingBump,
      bumpScale: 0.03,
      emissive: 0x26b4e8,
      emissiveIntensity: 0.52,
      transparent: true,
      opacity: 0.86,
      side: THREE.DoubleSide
    });
    const crestMat = toon(0x7af4ff, { emissive: 0x36d4ff, emissiveIntensity: 1.15 });
    const eyeMat = new THREE.MeshBasicMaterial({ color: 0xfff07a });

    const body = joint(root, 0, 1.35, 0);
    const chest = mesh(new THREE.SphereGeometry(0.42, 16, 14), scaleMat, 0, 0, 0.18, body, OUT_THIN);
    chest.scale.set(0.84, 0.88, 1.48);
    const pelvis = mesh(new THREE.ConeGeometry(0.32, 0.85, 10), scaleMat, 0, -0.02, -0.58, body, OUT_FINE);
    pelvis.rotation.x = -Math.PI / 2;

    // Dorsal crystal fins
    for (let i = 0; i < 4; i++) {
      const f = mesh(makeCrystal(0.065, 0.34 - i * 0.04), crestMat, 0, 0.34 - i * 0.04, 0.25 - i * 0.28, body, OUT_FINE);
      f.rotation.x = -0.55;
    }

    // Sinuous 2-segment neck + horned drake skull & jaw
    const neck = joint(body, 0, 0.18, 0.62);
    mesh(new THREE.CylinderGeometry(0.16, 0.22, 0.56, 10), scaleMat, 0, 0.16, 0.18, neck, OUT_FINE).rotation.x = 0.72;
    const head = joint(neck, 0, 0.34, 0.38);
    const skull = mesh(new THREE.SphereGeometry(0.20, 14, 12), scaleMat, 0, 0.02, 0.06, head, OUT_THIN);
    skull.scale.set(0.88, 0.80, 1.30);
    const snout = mesh(new THREE.ConeGeometry(0.13, 0.44, 7), scaleMat, 0, 0.0, 0.36, head, OUT_FINE);
    snout.rotation.x = Math.PI / 2;
    snout.scale.set(0.90, 1.0, 0.68);
    const jaw = joint(head, 0, -0.08, 0.12);
    mesh(new THREE.BoxGeometry(0.16, 0.065, 0.34), scaleMat, 0, -0.02, 0.16, jaw, OUT_FINE);
    [-0.06, 0.06].forEach((sx) => {
      mesh(new THREE.ConeGeometry(0.02, 0.08, 4), MAT_FANG, sx, 0.03, 0.24, jaw).castShadow = false;
      mesh(new THREE.ConeGeometry(0.022, 0.09, 4), MAT_FANG, sx, -0.05, 0.38, head).rotation.x = Math.PI;
    });
    [-1, 1].forEach((s) => {
      const h = mesh(makeCurvedHornGeo(0.055, 0.42, 0.22, s * 0.14, 6), crestMat, s * 0.11, 0.10, -0.02, head, OUT_FINE);
      h.rotation.x = -0.78;
      const ey = mesh(new THREE.BoxGeometry(0.085, 0.036, 0.03), eyeMat, s * 0.125, 0.055, 0.20, head);
      ey.rotation.set(0, s * 0.38, -s * 0.22);
      ey.castShadow = false;
    });

    // Articulated flapping drake wings
    const wings = [];
    [-1, 1].forEach((s) => {
      const sh = joint(body, s * 0.32, 0.14, 0.22);
      const arm = mesh(new THREE.CylinderGeometry(0.055, 0.072, 0.85, 8), scaleMat, s * 0.42, 0.08, 0, sh, OUT_FINE);
      arm.rotation.z = -s * Math.PI / 2;
      const el = joint(sh, s * 0.82, 0.12, 0.02);
      const spar = mesh(new THREE.CylinderGeometry(0.028, 0.052, 1.48, 7), scaleMat, s * 0.72, 0.08, 0.08, el, OUT_FINE);
      spar.rotation.z = -s * (Math.PI / 2 - 0.12);
      const pA = new THREE.Mesh(WYVERN_PANEL_A, wingMat);
      const pB = new THREE.Mesh(WYVERN_PANEL_B, wingMat);
      pA.scale.x = s;
      pB.scale.x = s;
      pA.castShadow = true;
      pB.castShadow = true;
      el.add(pA, pB);
      wings.push({ sh, el, s });
    });

    // Clawed wyvern legs
    const legs = [];
    [-1, 1].forEach((s) => {
      const hip = joint(body, s * 0.24, -0.22, -0.18);
      mesh(new THREE.CylinderGeometry(0.075, 0.055, 0.42, 7), scaleMat, 0, -0.20, 0, hip, OUT_FINE);
      const foot = joint(hip, 0, -0.40, 0.04);
      [-0.05, 0, 0.05].forEach((cx) => {
        const t = mesh(new THREE.ConeGeometry(0.022, 0.14, 4), crestMat, cx, -0.05, 0.06, foot);
        t.rotation.x = 0.8;
      });
      legs.push({ hip, foot, s });
    });

    // 4-segment barbed crystal tail
    const tail = [];
    let tp = joint(body, 0, -0.02, -0.82);
    for (let i = 0; i < 4; i++) {
      const seg = joint(tp, 0, 0, i ? -0.34 : 0);
      const m = mesh(new THREE.CylinderGeometry(0.09 - i * 0.018, 0.12 - i * 0.02, 0.38, 7), scaleMat, 0, 0, -0.17, seg, OUT_FINE);
      m.rotation.x = Math.PI / 2;
      if (i === 3) {
        const sp = mesh(new THREE.OctahedronGeometry(0.18, 0), crestMat, 0, 0, -0.36, seg, OUT_FINE);
        sp.scale.set(1.15, 0.24, 1.65);
      }
      tail.push(seg);
      tp = seg;
    }

    return {
      root,
      kind: 3,
      body,
      neck,
      head,
      jaw,
      wings,
      legs,
      tail,
      flashMats: [scaleMat, wingMat, crestMat],
      baseEm: [0x0c426a, 0x26b4e8, 0x36d4ff],
      baseEmI: [0.24, 0.52, 1.15]
    };
  }

  function buildHDMonsterRig(kind) {
    if (kind === 0 || kind === 'slime') return buildHDSlimeRig();
    if (kind === 1 || kind === 'wolf') return buildHDWolfRig();
    if (kind === 2 || kind === 'golem') return buildHDGolemRig();
    if (kind === 3 || kind === 'wyvern' || kind === 'drake') return buildHDWyvernRig();
    return buildHDGolemRig();
  }

  function animateHDMonster(m, moving, dt, t) {
    const r = m && m.rig;
    if (!r) return;
    const safeDt = clamp(dt || 0, 0, 0.1);
    const time = Number.isFinite(t) ? t : 0;
    const ph = Number.isFinite(m.ph) ? m.ph : 0;
    const hurt = Number.isFinite(m.hurt) ? m.hurt : 0;
    // Coil and release before the damage tick. Both sides of the hit share one pose.
    const charge = m.st === 1 ? clamp(m.t / 0.5, 0, 1) : 0;
    const release = smoothstep(0.65, 1, charge);
    const wind = smoothstep(0, 0.65, charge) * (1 - release);
    const strike = release + (m.st === 2 ? 1 - smoothstep(0, 0.6, m.t) : 0);
    const targetMove = moving ? 1 : 0;
    const move = r.moveBlend = damp(r.moveBlend ?? targetMove, targetMove, 12, safeDt);
    const kind = r.kind != null ? r.kind : (m.k || 0);

    if (kind === 0) {
      // Slime Aether HD: bouncy jelly squash-stretch, bobbing crown, spinning star-core & landing water ripple
      const hop = Math.abs(Math.sin(ph)) * move;
      const bob = hop * 0.40 + Math.sin(time * 2.8 + ph) * 0.025;
      const bounce = 1 + hurt * 0.24 + (hop - 0.35 * move) * 0.45 + (1 - move) * Math.sin(time * 3.4 + ph) * 0.06;
      const sq = bounce * (1 - wind - strike) + 0.66 * wind + 1.38 * strike;
      const invSq = 1 / Math.sqrt(Math.max(0.42, sq));

      r.body.position.y = bob;
      r.body.position.z = strike * 0.46 - wind * 0.20;
      r.body.scale.set(invSq, sq, invSq);

      r.core.rotation.y = time * 2.6 + ph;
      r.core.rotation.x = Math.sin(time * 2.0 + ph) * 0.38;
      r.core.position.y = 0.48 + Math.sin(time * 3.6 + ph) * 0.06;
      if (r.coreRing) r.coreRing.rotation.z = -time * 3.2;

      if (r.crown) {
        r.crown.position.y = 1.24 + Math.sin(time * 4.2 + ph) * 0.055;
        r.crown.rotation.y = time * 1.4;
        r.crown.rotation.z = Math.sin(time * 2.6 + ph) * 0.10;
      }
      r.ears.forEach((e, i) => {
        e.rotation.x = -0.22 - hop * 0.48 - wind * 0.36;
        e.rotation.z = (i ? -1 : 1) * (0.38 + Math.sin(time * 4.2 + ph) * 0.10);
      });
      r.brows.forEach((b) => {
        b.visible = m.st === 1 || m.st === 2 || m.st === 3;
      });
      if (r.ripple) {
        const ripP = r.ripplePhase = ((r.ripplePhase ?? ph * 0.3) + safeDt * lerp(1, 2.4, move)) % 1;
        const sc = 0.72 + ripP * lerp(0.45, 1.15, move);
        r.ripple.scale.setScalar(sc);
        r.rippleMat.opacity = (1 - ripP) * lerp(0.24, 0.52, move);
      }
    } else if (kind === 1) {
      // Sói Bóng Đêm HD: fluid quadruped gallop, articulated shoulder blades, coiled pounce, snapping jaws
      const stride = ph * 1.38;
      const run = Math.sin(stride) * move;
      r.body.position.y = 0.80 + lerp(Math.sin(time * 2.5 + ph) * 0.025, Math.abs(Math.cos(stride)) * 0.12, move) - wind * 0.24 + strike * 0.16;
      r.body.position.z = strike * 0.62 - wind * 0.28;
      r.body.rotation.x = run * 0.11 + 0.24 * wind - 0.20 * strike;
      if (r.neck) r.neck.rotation.x = -0.06 + wind * 0.22 - strike * 0.24;
      r.head.rotation.x = -0.15 * wind + 0.16 * strike + Math.sin(time * 2.2 + ph) * 0.04;
      const jaw = m.st === 1 || m.st === 2 ? 0.54 + wind * 0.30 : m.st === 3 ? 0.24 : 0.05;
      r.jaw.rotation.x = damp(r.jaw.rotation.x, jaw, 16, safeDt);
      r.ears.forEach((e) => {
        e.rotation.x = -0.18 - wind * 0.72;
      });
      if (r.shoulders) {
        r.shoulders.forEach((sb, i) => {
          sb.position.y = 0.12 + Math.sin(stride + i * 0.5) * 0.055 * move;
        });
      }
      r.legs.forEach((lg) => {
        const lph = lg.front
          ? (lg.side > 0 ? stride : stride + 0.48)
          : (lg.side > 0 ? stride + Math.PI : stride + Math.PI + 0.48);
        const sw = Math.sin(lph) * 0.82 * move;
        lg.hip.rotation.x = sw + (lg.front ? -0.50 * wind + 0.76 * strike : 0.50 * wind - 0.64 * strike);
        lg.knee.rotation.x = Math.max(0, Math.cos(lph)) * 0.78 * move + 0.50 * wind;
      });
      r.tailPhase = (r.tailPhase ?? ph) + safeDt * lerp(3.6, 9.5, move);
      r.tail.forEach((sg, i) => {
        sg.rotation.y = Math.sin(r.tailPhase - i * 0.75) * lerp(0.22, 0.38, move);
        sg.rotation.x = 0.20 - wind * 0.18 + Math.cos(time * 4.2 - i) * 0.09;
      });
    } else if (kind === 2) {
      // Golem Sao Đá HD: heavy seismic march, floating armor breathe, dual counter-rotating rings, 2-handed slam!
      const stp = Math.sin(ph * 0.95) * move;
      r.body.position.y = 1.30 + Math.abs(stp) * 0.09 + (1 - move) * Math.sin(time * 1.8 + ph) * 0.03 + wind * 0.18 - strike * 0.26;
      r.body.rotation.z = stp * 0.075;
      r.body.rotation.x = -0.24 * wind + 0.46 * strike;

      r.core.rotation.z = time * 1.8 + ph;
      if (r.halo) r.halo.rotation.z = -time * 2.8;
      if (r.haloInner) {
        r.haloInner.rotation.z = time * 3.8;
        r.haloInner.rotation.y = time * 1.6;
      }
      if (r.armorPlates) {
        r.armorPlates.forEach((ap, i) => {
          ap.g.position.y = ap.baseY + Math.sin(time * 3.0 + i * 1.5 + ph) * 0.045 + wind * 0.06;
        });
      }
      r.orbit.rotation.y = time * 2.1 + ph;
      r.orbit.position.y = 0.96 + Math.sin(time * 2.6) * 0.09;
      r.head.rotation.y = Math.sin(time * 1.3 + ph) * 0.14;

      r.arms.forEach((a) => {
        const walkA = stp * a.s * 0.60;
        const slamX = walkA * (1 - wind - strike) - 2.55 * wind - 0.30 * strike;
        a.sh.rotation.set(slamX, 0, a.s * (0.16 + wind * 0.14));
        a.el.rotation.x = -0.40 - wind * 0.36 + 0.28 * strike;
      });
      r.legs.forEach((lg) => {
        const lw = -stp * lg.s * 0.54;
        lg.hip.rotation.x = lw;
        lg.knee.rotation.x = Math.max(0, -lw) * 0.68 + 0.08 * (1 - move);
      });

      // Footstep seismic dust burst
      if (moving && m.pos && safeDt > 0) {
        const sgn = stp >= 0 ? 1 : -1;
        if (m._golemStep !== undefined && m._golemStep !== sgn) {
          burst(m.pos.x, m.pos.y + 0.12, m.pos.z, 6, 0xc8bca8, 3.2, 0.8);
        }
        m._golemStep = sgn;
      }
      if (m.st === 2 && !m._golemSlammed && m.pos) {
        m._golemSlammed = true;
        burst(m.pos.x, m.pos.y + 0.25, m.pos.z, 18, 0xffaa44, 7.5, 1.4);
      } else if (m.st !== 2) {
        m._golemSlammed = false;
      }
    } else {
      // Tiểu Long Aether (Wyvern Drake HD): hovering wingbeat, fierce aerial swoop bite
      // m.ph advances with movement. Use it only as an initial phase: multiplying
      // elapsed time by a new flap speed would teleport the wings on every turn.
      const flapSpeed = m.st === 1 || m.st === 2 ? 9.5 : moving ? 6.8 : 4.8;
      r.flapSpeed = damp(r.flapSpeed ?? flapSpeed, flapSpeed, 8, safeDt);
      r.flapPhase = (r.flapPhase ?? ph) + safeDt * r.flapSpeed;
      r.idleTime = (r.idleTime ?? ph) + safeDt;
      const flap = Math.sin(r.flapPhase);
      // Carry the lunge through the windup/impact boundary; the hit is at 0.5 s.
      const coil = wind;
      const lunge = strike;
      const gape = smoothstep(0, 0.63, charge) * (1 - smoothstep(0.70, 1, charge));
      r.body.position.y = 1.38 + Math.sin(r.flapPhase - 0.6) * 0.18 + coil * 0.24 - lunge * 0.18;
      r.body.position.z = lunge * 0.72 - coil * 0.32;
      r.body.rotation.x = damp(r.body.rotation.x, (moving ? 0.16 : 0.06) - coil * 0.32 + lunge * 0.36, 16, safeDt);
      if (r.neck) r.neck.rotation.x = -coil * 0.34 + lunge * 0.30;
      if (r.head) r.head.rotation.x = coil * 0.12 + Math.sin(r.idleTime * 2.5) * 0.05;
      if (r.jaw) r.jaw.rotation.x = 0.80 * gape + (0.08 + 0.06 * Math.sin(r.idleTime * 2.5)) * (1 - lunge) * (1 - gape);
      if (r.wings) {
        r.wings.forEach((w) => {
          w.sh.rotation.z = w.s * (0.14 + flap * 0.62);
          w.sh.rotation.y = -w.s * (0.12 + coil * 0.22);
          w.el.rotation.z = w.s * (-0.18 + Math.sin(r.flapPhase - 0.7) * 0.42);
        });
      }
      if (r.legs) {
        r.legs.forEach((lg) => {
          lg.hip.rotation.x = -0.35 + lunge * 0.65;
        });
      }
      if (r.tail) {
        r.tail.forEach((sg, i) => {
          sg.rotation.y = Math.sin(r.idleTime * 4.8 - i * 0.7) * 0.26;
          sg.rotation.x = -0.10 + Math.cos(r.idleTime * 3.8 - i * 0.6) * 0.12;
        });
      }
    }

    // White-hot hit flash & attack telegraph emissive glow
    for (let i = 0; i < r.flashMats.length; i++) {
      const fm = r.flashMats[i];
      if (!fm || !fm.emissive) continue;
      if (hurt > 0.02) {
        fm.emissive.setRGB(hurt * 0.95, hurt * 0.88, hurt * 0.92);
        fm.emissiveIntensity = 1.05;
      } else {
        fm.emissive.setHex(r.baseEm[i]);
        fm.emissiveIntensity = r.baseEmI[i] + wind * 0.85;
      }
    }
  }

  /* =========================================================================
   * PART 2: COLOSSAL ARTICULATED 3D ANIME DRAGON SYSTEM
   * ========================================================================= */

  // Shared Dragon Wing Membrane Geometries (Right wing local coords; mirrored on X for Left wing)
  // Wing forearm spans from elbow (0,0,0) -> wrist (3.1, 0.25, 0.55)
  // 4 radiating wing fingers from wrist:
  //   F0 (leading spar): [4.8, 0.35, 0.35]
  //   F1 (upper mid):    [4.1, -0.05, -1.65]
  //   F2 (lower mid):    [2.55, -0.18, -2.95]
  // High-Arched Majestic Dragon Wing Skeleton & 6 Seamless Scalloped Sail Panels (Right wing local coords; mirrored on X for Left wing)
  // Humerus rises sharply UP & OUT from dorsal shoulder -> elbow (2.15, 1.45, -0.45)
  // Forearm rises FURTHER UP to a tall dramatic wrist apex -> wrist (2.95, 1.55, 0.25)
  // 4 radiating wing fingers fan outward, upward-tipped, and downward-back from wrist so huge veined sails face the camera cleanly!
  const DRAG_FINGERS = [
    [5.10, 1.25, -0.35],   // F0: towering leading wingtip spar
    [4.55, -0.65, -2.05],  // F1: wide upper-outer sail spar
    [2.65, -2.15, -3.15],  // F2: mid-lower sail spar
    [0.35, -2.75, -3.30]   // F3: inner trailing sail spar
  ];
  const DRAG_ELBOW_TRAIL_WR = [-2.95, -2.60, -2.95]; // Matches elbow trailing edge [0.0, -1.05, -2.70] in elbow space
  const DRAG_OUTER_PANELS = [
    makeWingPanelGeo([0, 0, 0], DRAG_FINGERS[0], DRAG_FINGERS[1], 0.42, 0.20),
    makeWingPanelGeo([0, 0, 0], DRAG_FINGERS[1], DRAG_FINGERS[2], 0.38, 0.24),
    makeWingPanelGeo([0, 0, 0], DRAG_FINGERS[2], DRAG_FINGERS[3], 0.34, 0.24),
    makeWingPanelGeo([0, 0, 0], DRAG_FINGERS[3], DRAG_ELBOW_TRAIL_WR, 0.30, 0.22)
  ];
  // Inner patagium sails connecting shoulder->elbow->flank and elbow->wrist->trailing edge seamlessly
  const DRAG_HUMERUS_PANEL = makeWingPanelGeo([0, 0, 0], [2.15, 1.45, -0.45], [0.10, -0.45, -3.05], 0.28, 0.16);
  const DRAG_INNER_PANEL = makeWingPanelGeo([0, 0, 0], [2.95, 1.55, 0.25], [0.0, -1.05, -2.70], 0.34, 0.20);

  // Sleek tapered angular anime dragon upper snout & pointed V-shaped lower mandible (zero boxy silhouettes!)
  const DRAG_SNOUT_GEO = (() => {
    const g = new THREE.CylinderGeometry(0.11, 0.50, 1.66, 8, 5, false);
    g.rotateX(Math.PI / 2);
    g.translate(0, 0.04, 0.84);
    const p = g.attributes.position;
    for (let i = 0; i < p.count; i++) {
      let x = p.getX(i), y = p.getY(i), z = p.getZ(i);
      const f = clamp(z / 1.66, 0, 1);
      // Sleek V-wedge horizontal taper toward sharp muzzle tip
      x *= lerp(1.06, 0.44, Math.pow(f, 0.82));
      // Chiseled dorsal bridge ridge & flat upper palate for clean fang seating
      if (y > 0) {
        y = y * lerp(0.84, 0.50, f) + (Math.abs(x) < 0.14 ? 0.065 * (1 - f * 0.35) : 0);
      } else {
        y *= 0.36;
      }
      // Fierce subtle hooked predator snout tip
      y -= f * f * f * 0.15;
      p.setXYZ(i, x, y, z);
    }
    p.needsUpdate = true;
    g.computeVertexNormals();
    sanitizeNormals(g);
    g.computeBoundingBox();
    g.computeBoundingSphere();
    return g;
  })();

  const DRAG_JAW_GEO = (() => {
    const g = new THREE.CylinderGeometry(0.08, 0.38, 1.38, 8, 4, false);
    g.rotateX(Math.PI / 2);
    g.translate(0, -0.04, 0.68);
    const p = g.attributes.position;
    for (let i = 0; i < p.count; i++) {
      let x = p.getX(i), y = p.getY(i), z = p.getZ(i);
      const f = clamp(z / 1.38, 0, 1);
      // Taper cleanly to a razor-sleek pointed dragon chin
      x *= lerp(1.04, 0.34, Math.pow(f, 0.78));
      if (y > 0) {
        y *= 0.24;
      } else {
        y *= lerp(0.56, 0.42, f);
      }
      // Subtle upward chin hook at tip
      y += f * f * 0.07;
      p.setXYZ(i, x, y, z);
    }
    p.needsUpdate = true;
    g.computeVertexNormals();
    sanitizeNormals(g);
    g.computeBoundingBox();
    g.computeBoundingSphere();
    return g;
  })();
  const DRAG_WIND_RING_GEO = (() => {
    const g = new THREE.RingGeometry(1.6, 5.2, 36);
    g.rotateX(-Math.PI / 2);
    return g;
  })();

  function buildBoneCylinder(a, b, rA, rB, mat, parent, outline) {
    const va = new THREE.Vector3(a[0], a[1], a[2]);
    const vb = new THREE.Vector3(b[0], b[1], b[2]);
    const dir = vb.clone().sub(va);
    const len = Math.max(0.05, dir.length());
    const geo = new THREE.CylinderGeometry(rB, rA, len, 8);
    const m = mesh(geo, mat, (a[0] + b[0]) * 0.5, (a[1] + b[1]) * 0.5, (a[2] + b[2]) * 0.5, parent, outline);
    m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize());
    return m;
  }

  function buildDragonRig(cfg) {
    const isCel = cfg.id === 'celestial';
    const root = new THREE.Group();

    const scaleMat = toon(cfg.primaryHex, {
      map: isCel ? textures.dragonCelestialMap : textures.dragonCrimsonMap,
      bumpMap: isCel ? textures.dragonCelestialBump : textures.dragonCrimsonBump,
      bumpScale: 0.085,
      emissive: isCel ? 0x0b365e : 0x2b0a08,
      emissiveIntensity: 0.26
    });
    const bellyMat = toon(cfg.bellyHex, {
      bumpMap: isCel ? textures.dragonCelestialBump : textures.dragonCrimsonBump,
      bumpScale: 0.04,
      emissive: isCel ? 0x164a72 : 0x32120a,
      emissiveIntensity: 0.16
    });
    const hornMat = toon(cfg.hornHex, {
      emissive: isCel ? 0x32a8e8 : 0x42120c,
      emissiveIntensity: isCel ? 0.55 : 0.28
    });
    const spineMat = toon(cfg.spineHex, {
      emissive: cfg.spineEmissive,
      emissiveIntensity: 1.15
    });
    const wingMemMat = toon(cfg.wingHex, {
      map: isCel ? textures.wingCelestialMap : textures.wingCrimsonMap,
      bumpMap: textures.wingBump,
      bumpScale: 0.045,
      emissive: cfg.wingEmissive,
      emissiveIntensity: 0.42,
      transparent: true,
      opacity: 0.94,
      depthWrite: true,
      side: THREE.DoubleSide
    });
    const eyeMat = new THREE.MeshBasicMaterial({ color: cfg.eyeHex });
    const throatMat = new THREE.MeshBasicMaterial({
      color: cfg.breathOuter,
      transparent: true,
      opacity: 0.0,
      blending: THREE.AdditiveBlending,
      depthWrite: false
    });

    const body = joint(root, 0, 0, 0);

    // 1. Armored Chest, Ribcage, Pelvis & Layered Belly Plates
    const chest = mesh(new THREE.SphereGeometry(1.18, 22, 18), scaleMat, 0, 0.12, 0.72, body, OUT_MID);
    chest.scale.set(0.95, 0.94, 1.56);
    const midTorso = mesh(new THREE.CylinderGeometry(0.84, 1.06, 1.95, 16), scaleMat, 0, 0.04, -0.78, body, OUT_MID);
    midTorso.rotation.x = Math.PI / 2;
    midTorso.scale.set(0.92, 1.0, 0.88);
    const pelvis = mesh(new THREE.SphereGeometry(0.92, 18, 14), scaleMat, 0, 0.0, -1.85, body, OUT_MID);
    pelvis.scale.set(0.90, 0.86, 1.24);

    // 6 Overlapping Sculpted Belly Armor Scutes (solid curved plates hugging ventral chest & abdomen)
    for (let i = 0; i < 6; i++) {
      const bz = 1.65 - i * 0.62;
      const bw = 0.88 - Math.abs(i - 2) * 0.10;
      const plate = mesh(new THREE.SphereGeometry(bw, 12, 8), bellyMat, 0, -0.78 + Math.abs(i - 2) * 0.05, bz, body, OUT_FINE);
      plate.scale.set(1.02, 0.34, 0.68);
      plate.rotation.x = 0.18;
    }

    // Shoulder armor pauldrons framing the wing roots
    [-1, 1].forEach((s) => {
      const p = mesh(new THREE.SphereGeometry(0.62, 12, 10), scaleMat, s * 0.96, 0.36, 0.88, body, OUT_THIN);
      p.scale.set(0.90, 0.76, 1.38);
      const sp = mesh(makeCurvedHornGeo(0.14, 0.95, 0.32, s * 0.25, 6), hornMat, s * 1.15, 0.56, 0.76, body, OUT_FINE);
      sp.rotation.set(-0.65, 0, -s * 0.52);
    });

    // 6 Glowing Crystal Dorsal Spine Ridges down the torso
    for (let i = 0; i < 6; i++) {
      const h = 1.08 - Math.abs(i - 1.5) * 0.12;
      const fin = mesh(makeCrystal(0.16 - i * 0.012, h), spineMat, 0, 0.98 - i * 0.04, 1.35 - i * 0.65, body, OUT_FINE);
      fin.rotation.x = -0.58;
    }

    // 2. Sinuous 4-Segment Articulated Neck (sleek overlapping curved armor plates)
    const neckSegs = [];
    let neckParent = joint(body, 0, 0.38, 2.02);
    for (let i = 0; i < 4; i++) {
      const seg = joint(neckParent, 0, i === 0 ? 0 : 0.24, i === 0 ? 0 : 0.84);
      const rBack = 0.64 - i * 0.095;
      const rFront = 0.53 - i * 0.085;
      const cyl = mesh(new THREE.CylinderGeometry(rFront, rBack, 1.02, 14), scaleMat, 0, 0.10, 0.42, seg, OUT_THIN);
      cyl.rotation.x = Math.PI / 2 - 0.22;
      // Sleek curved ventral throat scute (tapered shield, never boxy)
      const scute = mesh(new THREE.SphereGeometry(rBack * 0.82, 10, 8), bellyMat, 0, -rBack * 0.58, 0.44, seg, OUT_FINE);
      scute.scale.set(0.92, 0.34, 0.88);
      scute.rotation.x = -0.22;
      // Swept crystal dorsal neck crest blade
      const crest = mesh(makeCrystal(0.105 - i * 0.012, 0.78 - i * 0.07), spineMat, 0, rBack * 0.88, 0.36, seg, OUT_FINE);
      crest.rotation.x = -0.78;
      neckSegs.push(seg);
      neckParent = seg;
    }

    // 3. Sleek Angular Anime Dragon Skull, Tapered Wedge Snout, Fierce Slit Eyes & Pointed V-Jaw
    const head = joint(neckParent, 0, 0.20, 0.82);
    const cranium = mesh(new THREE.SphereGeometry(0.56, 16, 14), scaleMat, 0, 0.14, 0.22, head, OUT_THIN);
    cranium.scale.set(0.92, 0.78, 1.28);
    // Sleek sculpted angular snout wedge + slender dorsal crest + swept nasal blade
    mesh(DRAG_SNOUT_GEO, scaleMat, 0, 0.06, 0.34, head, OUT_THIN);
    const snoutCrest = mesh(makeCrystal(0.085, 0.72), bellyMat, 0, 0.30, 1.02, head, OUT_FINE);
    snoutCrest.rotation.x = Math.PI / 2 - 0.18;
    snoutCrest.scale.set(0.75, 1.0, 0.42);
    const noseHorn = mesh(makeCurvedHornGeo(0.065, 0.42, 0.22, 0, 6), hornMat, 0, 0.18, 1.72, head, OUT_FINE);
    noseHorn.rotation.x = -0.45;

    // Sweeping Twin Grand Horns + Swept Cheek Blades + Flared Anime Ear Frills + Fierce Glowing Eyes
    [-1, 1].forEach((s) => {
      // Main grand swept horn (long sleek aerodynamic arc!)
      const h1 = mesh(makeCurvedHornGeo(0.13, 2.25, 0.82, s * 0.56, 10), hornMat, s * 0.26, 0.36, 0.04, head, OUT_THIN);
      h1.rotation.set(-0.98, s * 0.16, -s * 0.22);
      // Secondary temple crystal horn
      const h2 = mesh(makeCurvedHornGeo(0.075, 1.22, 0.44, s * 0.36, 7), spineMat, s * 0.40, 0.14, -0.04, head, OUT_FINE);
      h2.rotation.set(-1.16, s * 0.24, -s * 0.42);
      // Sleek flared cheek/ear wing-frill
      const frill = mesh(new THREE.ConeGeometry(0.20, 0.92, 4), wingMemMat, s * 0.52, 0.06, 0.02, head, OUT_FINE);
      frill.scale.set(0.26, 1.0, 1.32);
      frill.rotation.set(-1.24, s * 0.34, -s * 0.64);
      // Sharp angled anime brow blade & glowing fierce dragon eye
      const brow = mesh(makeCrystal(0.095, 0.54), scaleMat, s * 0.38, 0.28, 0.64, head, OUT_FINE);
      brow.rotation.set(Math.PI / 2 - 0.15, s * 0.26, -s * 0.34);
      brow.scale.set(0.65, 1.0, 0.45);
      const socket = mesh(new THREE.SphereGeometry(0.135, 10, 8), MAT_EYE_DARK, s * 0.37, 0.17, 0.66, head);
      socket.scale.set(0.54, 0.54, 1.18);
      socket.castShadow = false;
      const eye = mesh(new THREE.SphereGeometry(0.11, 10, 8), eyeMat, s * 0.39, 0.17, 0.70, head);
      eye.scale.set(0.48, 0.46, 0.98);
      eye.castShadow = false;
      const pupil = mesh(new THREE.BoxGeometry(0.024, 0.10, 0.028), MAT_EYE_DARK, s * 0.435, 0.17, 0.74, head);
      pupil.rotation.y = s * 0.42;
      pupil.castShadow = false;
    });

    // Hinged Tapered V-Shaped Lower Jaw + Sharp White Fangs + Sleek Chin Spikes + Throat Furnace
    const jaw = joint(head, 0, -0.10, 0.38);
    mesh(DRAG_JAW_GEO, bellyMat, 0, -0.02, 0.04, jaw, OUT_FINE);
    // Sleek swept chin beard spikes
    [-0.12, 0, 0.12].forEach((cx, idx) => {
      const ch = mesh(makeCurvedHornGeo(0.045, idx === 1 ? 0.44 : 0.28, 0.16, cx * 0.5, 5), hornMat, cx, -0.16, 0.98 - Math.abs(cx) * 1.4, jaw, OUT_FINE);
      ch.rotation.x = Math.PI + 0.58;
    });
    // Tapered Upper & Lower Fang Rows (following the sleek V-wedge profile!)
    [
      [-0.15, 1.12, 0.24], [0.15, 1.12, 0.24],
      [-0.20, 0.84, 0.18], [0.20, 0.84, 0.18],
      [-0.24, 0.56, 0.15], [0.24, 0.56, 0.15]
    ].forEach(([fx, fz, fh]) => {
      const lf = mesh(new THREE.ConeGeometry(0.036, fh * 0.86, 5), MAT_FANG, fx, 0.03, fz, jaw);
      lf.castShadow = false;
      const uf = mesh(new THREE.ConeGeometry(0.042, fh * 1.06, 5), MAT_FANG, fx * 1.05, -0.10, fz + 0.36, head);
      uf.rotation.x = Math.PI;
      uf.castShadow = false;
    });

    // World-space FX container (detached from legacy body so GLB swap never hides throat glow / colossal breath!)
    const fxWorldGroup = new THREE.Group();

    // Compact glowing throat / mouth charge core (sits cleanly INSIDE open jaws without obscuring skull/fangs!)
    const throatGlow = new THREE.Group();
    throatGlow.visible = false;
    const throatOuter = new THREE.Mesh(new THREE.SphereGeometry(0.42, 14, 12), throatMat);
    throatOuter.castShadow = false;
    throatOuter.receiveShadow = false;
    throatOuter.frustumCulled = false;
    throatOuter.renderOrder = 6;
    const throatCoreMat = new THREE.MeshBasicMaterial({
      color: cfg.breathCore,
      transparent: true,
      opacity: 0.28,
      blending: THREE.AdditiveBlending,
      depthWrite: false
    });
    const throatCore = new THREE.Mesh(new THREE.OctahedronGeometry(0.24, 1), throatCoreMat);
    throatCore.castShadow = false;
    throatCore.receiveShadow = false;
    throatCore.frustumCulled = false;
    throatCore.renderOrder = 7;
    throatGlow.add(throatOuter, throatCore);
    fxWorldGroup.add(throatGlow);

    // 4. Colossal 3D Volumetric Frost / Volcanic Magma Breath Cone anchored to live Dragon Mouth
    // Outer sheath uses NormalBlending + FrontSide so saturated frost-cyan / volcanic-orange streaks pop crisply
    // against bright daylight skies without additive whiteout; inner core adds controlled luminous heart!
    const breathGroup = new THREE.Group();
    breathGroup.visible = false;
    const breathLen = 24.0;
    const outerConeGeo = new THREE.CylinderGeometry(2.55, 0.24, breathLen, 20, 8, true);
    outerConeGeo.translate(0, breathLen * 0.5, 0);
    outerConeGeo.rotateX(Math.PI / 2);
    const breathOuterMat = new THREE.MeshBasicMaterial({
      color: cfg.breathOuter,
      map: textures.breathMap,
      transparent: true,
      opacity: 0.42,
      side: THREE.FrontSide,
      depthWrite: false
    });
    const breathOuterMesh = new THREE.Mesh(outerConeGeo, breathOuterMat);
    breathOuterMesh.castShadow = false;
    breathOuterMesh.receiveShadow = false;
    breathOuterMesh.frustumCulled = false;
    breathOuterMesh.renderOrder = 6;
    breathGroup.add(breathOuterMesh);

    const coreConeGeo = new THREE.CylinderGeometry(1.15, 0.16, breathLen * 0.96, 16, 6, true);
    coreConeGeo.translate(0, breathLen * 0.48, 0);
    coreConeGeo.rotateX(Math.PI / 2);
    const breathCoreMat = new THREE.MeshBasicMaterial({
      color: cfg.breathCore,
      map: textures.breathMap,
      transparent: true,
      opacity: 0.36,
      blending: THREE.AdditiveBlending,
      side: THREE.FrontSide,
      depthWrite: false
    });
    const breathCoreMesh = new THREE.Mesh(coreConeGeo, breathCoreMat);
    breathCoreMesh.castShadow = false;
    breathCoreMesh.receiveShadow = false;
    breathCoreMesh.frustumCulled = false;
    breathCoreMesh.renderOrder = 7;
    breathGroup.add(breathCoreMesh);

    // Focused muzzle flare crystal nestled inside the open jaws (never eclipsing skull/eyes!)
    const breathFlareMat = new THREE.MeshBasicMaterial({
      color: cfg.breathCore,
      transparent: true,
      opacity: 0.30,
      blending: THREE.AdditiveBlending,
      depthWrite: false
    });
    const breathFlare = new THREE.Mesh(new THREE.OctahedronGeometry(0.36, 1), breathFlareMat);
    breathFlare.position.set(0, 0, 0.35);
    breathFlare.castShadow = false;
    breathFlare.receiveShadow = false;
    breathFlare.frustumCulled = false;
    breathFlare.renderOrder = 8;
    breathGroup.add(breathFlare);

    // 5 Crisp translucent expanding crystalline / magma shockwave rings rushing along the breath stream
    const breathRings = [];
    const ringMat = new THREE.MeshBasicMaterial({
      color: isCel ? 0x7ef4ff : 0xffb838,
      transparent: true,
      opacity: 0.58,
      depthWrite: false
    });
    const ringGeo = isCel
      ? new THREE.TorusGeometry(1.0, 0.082, 6, 6)
      : new THREE.TorusGeometry(1.0, 0.088, 8, 22);
    for (let i = 0; i < 5; i++) {
      const rg = new THREE.Mesh(ringGeo, ringMat);
      rg.castShadow = false;
      rg.receiveShadow = false;
      rg.frustumCulled = false;
      rg.renderOrder = 7;
      breathGroup.add(rg);
      breathRings.push(rg);
    }

    // Dynamic PointLight for colossal breath illumination
    const breathLight = new THREE.PointLight(cfg.breathLight, 0, 48, 2.0);
    breathLight.position.set(0, 0, 5.2);
    breathGroup.add(breathLight);
    fxWorldGroup.add(breathGroup);

    // 5. Two Colossal High-Arched Multi-Joint Dragon Wings (Dorsal Shoulder -> Elbow -> Wrist + 4 Fingers + 6 Seamless Sail Panels)
    const wings = [];
    [-1, 1].forEach((s) => {
      const sh = joint(body, s * 0.90, 0.65, 0.62);
      // Muscular upward-arching humerus bone + flank-attaching humerus sail
      buildBoneCylinder([0, 0, 0], [s * 2.15, 1.45, -0.45], 0.24, 0.18, scaleMat, sh, OUT_FINE);
      const humMem = new THREE.Mesh(DRAG_HUMERUS_PANEL, wingMemMat);
      humMem.scale.x = s;
      humMem.castShadow = true;
      humMem.receiveShadow = false;
      sh.add(humMem);

      // Wing Elbow joint (already +2.1m above spine!)
      const el = joint(sh, s * 2.15, 1.45, -0.45);
      // Rising forearm wing spar + wide inner patagium sail
      buildBoneCylinder([0, 0, 0], [s * 2.95, 1.55, 0.25], 0.18, 0.135, scaleMat, el, OUT_FINE);
      const innerMem = new THREE.Mesh(DRAG_INNER_PANEL, wingMemMat);
      innerMem.scale.x = s;
      innerMem.castShadow = true;
      innerMem.receiveShadow = false;
      el.add(innerMem);

      // Wing Wrist apex (+3.65m above spine!) + curved wing-thumb claw + 4 radiating finger bones + 4 seamless scalloped sails!
      const wr = joint(el, s * 2.95, 1.55, 0.25);
      const thumbClaw = mesh(makeCurvedHornGeo(0.095, 0.82, -0.22, s * 0.14, 6), hornMat, 0, 0.12, 0.16, wr, OUT_FINE);
      thumbClaw.rotation.set(0.38, 0, -s * 0.22);

      DRAG_FINGERS.forEach((tip, fi) => {
        const mirTip = [s * tip[0], tip[1], tip[2]];
        buildBoneCylinder([0, 0, 0], mirTip, 0.11 - fi * 0.014, 0.032, fi === 0 ? scaleMat : hornMat, wr, fi === 0 ? OUT_FINE : null);
      });
      DRAG_OUTER_PANELS.forEach((pGeo) => {
        const m = new THREE.Mesh(pGeo, wingMemMat);
        m.scale.x = s;
        m.castShadow = true;
        m.receiveShadow = false;
        wr.add(m);
      });

      wings.push({ sh, el, wr, s });
    });

    // 6. Four Muscular Digitigrade Clawed Limbs (sculpted haunch + bent shin + taloned paws)
    const limbs = [];
    [
      [-0.86, -0.32, 1.05, true, -1],
      [0.86, -0.32, 1.05, true, 1],
      [-0.84, -0.26, -1.62, false, -1],
      [0.84, -0.26, -1.62, false, 1]
    ].forEach(([lx, ly, lz, front, s]) => {
      const hip = joint(body, lx, ly, lz);
      const haunch = mesh(new THREE.SphereGeometry(front ? 0.38 : 0.46, 12, 10), scaleMat, 0, -0.20, 0, hip, OUT_FINE);
      haunch.scale.set(0.84, 1.22, 1.12);
      mesh(new THREE.CylinderGeometry(0.27, 0.19, 1.08, 10), scaleMat, 0, -0.58, 0, hip, OUT_FINE);
      const knee = joint(hip, 0, -1.04, 0);
      mesh(new THREE.CylinderGeometry(0.18, 0.135, 1.02, 9), scaleMat, 0, -0.50, 0.06, knee, OUT_FINE);
      const foot = joint(knee, 0, -1.00, 0.12);
      const paw = mesh(new THREE.SphereGeometry(0.24, 10, 8), bellyMat, 0, -0.02, 0.08, foot, OUT_FINE);
      paw.scale.set(1.15, 0.52, 1.28);
      [-0.14, 0, 0.14].forEach((tx) => {
        const talon = mesh(makeCurvedHornGeo(0.055, 0.44, -0.18, 0, 5), hornMat, tx, -0.06, 0.28, foot, OUT_FINE);
        talon.rotation.x = 1.45;
      });
      limbs.push({ hip, knee, foot, front, s });
    });

    // 7. Sinuous 6-Segment Whipping Tail ending in Glowing Crystal Spade Fluke
    const tailSegs = [];
    let tailParent = joint(body, 0, -0.02, -2.65);
    for (let i = 0; i < 6; i++) {
      const seg = joint(tailParent, 0, 0, i === 0 ? 0 : -1.10);
      const rA = 0.62 - i * 0.082;
      const rB = Math.max(0.10, 0.54 - i * 0.082);
      const cyl = mesh(new THREE.CylinderGeometry(rA, rB, 1.18, 12), scaleMat, 0, 0, -0.55, seg, OUT_FINE);
      cyl.rotation.x = Math.PI / 2;
      // Dorsal tail fin spine
      const fin = mesh(makeCrystal(0.095 - i * 0.011, 0.62 - i * 0.06), spineMat, 0, rA * 0.85, -0.52, seg, OUT_FINE);
      fin.rotation.x = -0.78;
      if (i === 5) {
        // Glowing Crystal Spade Fluke
        const spade = mesh(new THREE.OctahedronGeometry(0.86, 0), spineMat, 0, 0, -1.35, seg, OUT_THIN);
        spade.scale.set(1.22, 0.18, 1.85);
        [-1, 1].forEach((s) => {
          const barb = mesh(makeCrystal(0.12, 0.92), hornMat, s * 0.56, 0, -0.92, seg, OUT_FINE);
          barb.rotation.set(-Math.PI / 2, 0, -s * 0.42);
        });
      }
      tailSegs.push(seg);
      tailParent = seg;
    }

    // Ground wind dust ring beneath hovering/landing dragon (added to scene separately)
    const windRingMat = new THREE.MeshBasicMaterial({
      color: isCel ? 0xbef6ff : 0xffbd80,
      transparent: true,
      opacity: 0.0,
      side: THREE.DoubleSide,
      depthWrite: false
    });
    const windRing = new THREE.Mesh(DRAG_WIND_RING_GEO, windRingMat);
    windRing.visible = false;
    windRing.castShadow = false;
    windRing.receiveShadow = false;

    return {
      root,
      body,
      fxWorldGroup,
      neckSegs,
      head,
      jaw,
      throatGlow,
      throatMat,
      throatCore,
      breathGroup,
      breathOuterMesh,
      breathCoreMesh,
      breathOuterMat,
      breathCoreMat,
      breathFlare,
      breathRings,
      breathLight,
      breathLen,
      wings,
      limbs,
      tailSegs,
      windRing,
      windRingMat,
      flashMats: [scaleMat, bellyMat, spineMat, wingMemMat],
      baseEm: [isCel ? 0x0b365e : 0x2b0a08, isCel ? 0x164a72 : 0x32120a, cfg.spineEmissive, cfg.wingEmissive],
      baseEmI: [0.26, 0.16, 1.15, 0.45]
    };
  }

  /* ===== DRAGON INSTANCE MANAGEMENT, BIOMECHANICS, GROUND + AIR AI ===== */
  const dragons = [];
  const _vA = new THREE.Vector3();
  const _vB = new THREE.Vector3();
  const _vMouth = new THREE.Vector3();
  const _vMouthDir = new THREE.Vector3();
  const _vDir = new THREE.Vector3();
  const _vFootTmp = new THREE.Vector3();
  const _footPosOut = {
    frontLeft: new THREE.Vector3(),
    frontRight: new THREE.Vector3(),
    hindLeft: new THREE.Vector3(),
    hindRight: new THREE.Vector3()
  };
  const _slopeOut = { pitch: 0, roll: 0, mag: 0 };

  const VALID_DRAGON_MODES = new Set([
    'soar', 'swoop', 'hover', 'windup', 'breath',
    'land_flare', 'land', 'prowl', 'roar', 'bite', 'claw_swipe', 'tail_sweep', 'takeoff', 'dead'
  ]);
  const GROUNDED_DRAGON_MODES = new Set(['land', 'prowl', 'roar', 'bite', 'claw_swipe', 'tail_sweep']);
  const FALLBACK_LEG_OFFSETS = [
    ['frontLeft', 0.0, 0.5, 0.5],
    ['hindRight', 0.25, -0.5, -0.5],
    ['frontRight', 0.50, -0.5, 0.5],
    ['hindLeft', 0.75, 0.5, -0.5]
  ];

  function getDragonBioCfg(variant) {
    const glbCfg = DRAGON_GLB_CONFIGS && DRAGON_GLB_CONFIGS[variant];
    const isCel = variant === 'celestial';
    return {
      strideM: glbCfg?.strideM ?? (isCel ? 3.70 : 3.10),
      stanceFraction: glbCfg?.stanceFraction ?? 0.56,
      wheelbaseZ: (glbCfg && Number.isFinite(glbCfg.wheelbaseZ) && glbCfg.wheelbaseZ > 0.5) ? glbCfg.wheelbaseZ : (isCel ? 2.65 : 4.62),
      trackX: (glbCfg && Number.isFinite(glbCfg.trackX) && glbCfg.trackX > 0.3) ? glbCfg.trackX : (isCel ? 1.00 : 1.50),
      walkSpeed: isCel ? 4.2 : 4.1,
      breathLen: (glbCfg && Number.isFinite(glbCfg.breathLen) && glbCfg.breathLen > 5) ? glbCfg.breathLen : (isCel ? 36 : 40),
      closedJawDeg: 0,
      maxJawDeg: 0.82 * 180 / Math.PI
    };
  }

  /* ===== OPTIONAL GUARDED PROCEDURAL WEBAUDIO DRAGON SFX (ZERO EXTERNAL FILES) ===== */
  let dragonAudioCtx = null;
  let dragonNoiseBuf = null;
  let dragonAudioListenersBound = false;

  function unlockDragonAudio() {
    try {
      const AudioCtx = (typeof window !== 'undefined' && (window.AudioContext || window.webkitAudioContext))
        || (typeof AudioContext !== 'undefined' ? AudioContext : null);
      if (!AudioCtx) return;
      if (!dragonAudioCtx) {
        dragonAudioCtx = new AudioCtx();
      }
      if (dragonAudioCtx.state === 'suspended' && typeof dragonAudioCtx.resume === 'function') {
        const res = dragonAudioCtx.resume();
        if (res && typeof res.catch === 'function') res.catch(() => {});
      }
      if (dragonAudioCtx.state === 'running' && dragonAudioListenersBound && typeof window !== 'undefined' && window.removeEventListener) {
        window.removeEventListener('pointerdown', unlockDragonAudio);
        window.removeEventListener('keydown', unlockDragonAudio);
        dragonAudioListenersBound = false;
      }
    } catch (_) {
      // Headless or restricted audio policy — silently ignore
    }
  }

  if (typeof window !== 'undefined' && (window.AudioContext || window.webkitAudioContext) && typeof window.addEventListener === 'function') {
    window.addEventListener('pointerdown', unlockDragonAudio, { passive: true });
    window.addEventListener('keydown', unlockDragonAudio, { passive: true });
    dragonAudioListenersBound = true;
  }

  function getDragonNoiseBuffer(ac) {
    if (dragonNoiseBuf && dragonNoiseBuf.sampleRate === ac.sampleRate) return dragonNoiseBuf;
    const len = Math.max(1024, Math.floor(ac.sampleRate * 1.6));
    const buf = ac.createBuffer(1, len, ac.sampleRate);
    const ch = buf.getChannelData(0);
    for (let i = 0; i < len; i++) ch[i] = Math.random() * 2 - 1;
    dragonNoiseBuf = buf;
    return buf;
  }

  function playDragonSfx(kind, dist, variant) {
    if (!dragonAudioCtx || dragonAudioCtx.state !== 'running') return;
    const att = clamp(1 - (Number.isFinite(dist) ? dist : 100) / 96, 0, 1);
    if (att <= 0.02) return;
    try {
      const ac = dragonAudioCtx;
      const now = ac.currentTime;
      const isCel = variant === 'celestial';

      if (kind === 'stomp' || kind === 'land') {
        const isLand = kind === 'land';
        const dur = isLand ? 0.40 : 0.22;
        const osc = ac.createOscillator();
        const gain = ac.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(isLand ? (isCel ? 88 : 72) : (isCel ? 78 : 62), now);
        osc.frequency.exponentialRampToValueAtTime(isCel ? 30 : 23, now + dur);
        gain.gain.setValueAtTime(0.0001, now);
        gain.gain.linearRampToValueAtTime((isLand ? 0.26 : 0.15) * att, now + 0.015);
        gain.gain.exponentialRampToValueAtTime(0.0001, now + dur);
        osc.connect(gain);
        gain.connect(ac.destination);
        osc.start(now);
        osc.stop(now + dur + 0.02);

        const ns = ac.createBufferSource();
        ns.buffer = getDragonNoiseBuffer(ac);
        const flt = ac.createBiquadFilter();
        flt.type = 'lowpass';
        flt.frequency.setValueAtTime(isLand ? 240 : 180, now);
        const ng = ac.createGain();
        ng.gain.setValueAtTime((isLand ? 0.12 : 0.05) * att, now);
        ng.gain.exponentialRampToValueAtTime(0.0001, now + dur * 0.8);
        ns.connect(flt);
        flt.connect(ng);
        ng.connect(ac.destination);
        ns.start(now);
        ns.stop(now + dur);
      } else if (kind === 'roar') {
        const dur = 1.48;
        const ns = ac.createBufferSource();
        ns.buffer = getDragonNoiseBuffer(ac);
        const flt = ac.createBiquadFilter();
        flt.type = 'bandpass';
        flt.Q.setValueAtTime(isCel ? 3.2 : 2.1, now);
        flt.frequency.setValueAtTime(isCel ? 260 : 110, now);
        flt.frequency.exponentialRampToValueAtTime(isCel ? 680 : 285, now + 0.36);
        flt.frequency.exponentialRampToValueAtTime(isCel ? 220 : 92, now + dur);
        const ng = ac.createGain();
        ng.gain.setValueAtTime(0.0001, now);
        ng.gain.linearRampToValueAtTime(0.22 * att, now + 0.14);
        ng.gain.setValueAtTime(0.19 * att, now + 0.92);
        ng.gain.exponentialRampToValueAtTime(0.0001, now + dur);
        ns.connect(flt);
        flt.connect(ng);
        ng.connect(ac.destination);
        ns.start(now);
        ns.stop(now + dur + 0.04);

        const osc = ac.createOscillator();
        const og = ac.createGain();
        const oflt = ac.createBiquadFilter();
        osc.type = 'sawtooth';
        osc.frequency.setValueAtTime(isCel ? 195 : 88, now);
        osc.frequency.exponentialRampToValueAtTime(isCel ? 128 : 52, now + dur);
        oflt.type = 'lowpass';
        oflt.frequency.setValueAtTime(isCel ? 540 : 260, now);
        og.gain.setValueAtTime(0.0001, now);
        og.gain.linearRampToValueAtTime(0.11 * att, now + 0.18);
        og.gain.exponentialRampToValueAtTime(0.0001, now + dur);
        osc.connect(oflt);
        oflt.connect(og);
        og.connect(ac.destination);
        osc.start(now);
        osc.stop(now + dur + 0.04);
      } else if (kind === 'bite') {
        const dur = 0.15;
        const osc = ac.createOscillator();
        const gain = ac.createGain();
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(isCel ? 340 : 260, now);
        osc.frequency.exponentialRampToValueAtTime(70, now + dur);
        gain.gain.setValueAtTime(0.20 * att, now);
        gain.gain.exponentialRampToValueAtTime(0.0001, now + dur);
        osc.connect(gain);
        gain.connect(ac.destination);
        osc.start(now);
        osc.stop(now + dur + 0.02);
      } else if (kind === 'takeoff') {
        const dur = 0.42;
        const ns = ac.createBufferSource();
        ns.buffer = getDragonNoiseBuffer(ac);
        const flt = ac.createBiquadFilter();
        flt.type = 'lowpass';
        flt.frequency.setValueAtTime(320, now);
        flt.frequency.exponentialRampToValueAtTime(75, now + dur);
        const ng = ac.createGain();
        ng.gain.setValueAtTime(0.0001, now);
        ng.gain.linearRampToValueAtTime(0.18 * att, now + 0.06);
        ng.gain.exponentialRampToValueAtTime(0.0001, now + dur);
        ns.connect(flt);
        flt.connect(ng);
        ng.connect(ac.destination);
        ns.start(now);
        ns.stop(now + dur + 0.02);
      }
    } catch (_) {
      // Ignore WebAudio node scheduling errors
    }
  }

  function disposeDragonAudio() {
    if (dragonAudioListenersBound && typeof window !== 'undefined' && window.removeEventListener) {
      window.removeEventListener('pointerdown', unlockDragonAudio);
      window.removeEventListener('keydown', unlockDragonAudio);
      dragonAudioListenersBound = false;
    }
    if (dragonAudioCtx && typeof dragonAudioCtx.close === 'function') {
      try {
        const res = dragonAudioCtx.close();
        if (res && typeof res.catch === 'function') res.catch(() => {});
      } catch (_) {}
    }
    dragonAudioCtx = null;
    dragonNoiseBuf = null;
  }

  /* ===== TERRAIN SLOPE NORMAL ALIGNMENT & OPEN-MEADOW CLEAR GROUND FINDER ===== */
  function sampleTerrainSlope(x, z, yaw, wheelbaseZ, trackX, out = _slopeOut) {
    const wb = Math.max(1.0, Number.isFinite(wheelbaseZ) ? wheelbaseZ : 3.0);
    const tr = Math.max(0.6, Number.isFinite(trackX) ? trackX : 1.2);
    const hw = wb * 0.5;
    const ht = tr * 0.5;
    const sy = Math.sin(yaw || 0);
    const cy = Math.cos(yaw || 0);
    // Three.js YXZ frame: forward (+Z) = (sin(yaw), cos(yaw)), dragon left (+X) = (cos(yaw), -sin(yaw)), dragon right (-X) = (-cos(yaw), sin(yaw))
    const gyF = groundY(x + sy * hw, z + cy * hw);
    const gyH = groundY(x - sy * hw, z - cy * hw);
    const gyL = groundY(x + cy * ht, z - sy * ht);
    const gyR = groundY(x - cy * ht, z + sy * ht);
    const dFB = (Number.isFinite(gyF) && Number.isFinite(gyH)) ? (gyF - gyH) : 0;
    const dLR = (Number.isFinite(gyL) && Number.isFinite(gyR)) ? (gyL - gyR) : 0;
    const pitch = clamp(-Math.atan2(dFB, wb), -0.35, 0.35);
    const roll = clamp(Math.atan2(dLR, tr), -0.28, 0.28);
    out.pitch = Number.isFinite(pitch) ? pitch : 0;
    out.roll = Number.isFinite(roll) ? roll : 0;
    out.mag = Math.hypot(out.pitch, out.roll);
    return out;
  }

  function samplePointSlopeMag(x, z, span = 3.0) {
    const gx1 = groundY(x + span, z);
    const gx0 = groundY(x - span, z);
    const gz1 = groundY(x, z + span);
    const gz0 = groundY(x, z - span);
    const sx = (Number.isFinite(gx1) && Number.isFinite(gx0)) ? Math.atan2(gx1 - gx0, span * 2) : 0;
    const sz = (Number.isFinite(gz1) && Number.isFinite(gz0)) ? Math.atan2(gz1 - gz0, span * 2) : 0;
    return Math.hypot(sx, sz);
  }

  function isWalkableGround(x, z, radius = 10.5, maxSlope = 0.42) {
    if (!Number.isFinite(x) || !Number.isFinite(z)) return false;
    if (isBlockedGround(x, z, radius)) return false;
    const h = heightAt(x, z);
    if (!Number.isFinite(h) || h <= WATER_Y + 0.55) return false;
    if (samplePointSlopeMag(x, z, 3.0) > maxSlope) return false;
    return true;
  }

  function findClearGroundNear(cx, cz, minR = 8, maxR = 28, preferredYaw = null) {
    if (!Number.isFinite(cx) || !Number.isFinite(cz)) return null;
    const rMin = Math.max(0, Number.isFinite(minR) ? minR : 8);
    const rMax = Math.max(rMin + 1, Number.isFinite(maxR) ? maxR : 28);
    let best = null;
    let bestScore = Infinity;

    const evalCandidate = (x, z) => {
      if (isBlockedGround(x, z, 11.5)) return;
      const h = heightAt(x, z);
      if (!Number.isFinite(h) || h <= WATER_Y + 0.65) return;
      const slope = samplePointSlopeMag(x, z, 3.2);
      if (slope >= 0.36) return;
      // Ensure dragon footprint perimeter stays out of water and buildings
      const perimR = 6.2;
      if (
        heightAt(x + perimR, z) <= WATER_Y + 0.40 ||
        heightAt(x - perimR, z) <= WATER_Y + 0.40 ||
        heightAt(x, z + perimR) <= WATER_Y + 0.40 ||
        heightAt(x, z - perimR) <= WATER_Y + 0.40
      ) return;
      const dist = Math.hypot(x - cx, z - cz);
      let score = slope * 18.0 + Math.abs(dist - (rMin + rMax) * 0.45) * 0.14;
      if (preferredYaw != null && dist > 1.0) {
        const ang = Math.atan2(x - cx, z - cz);
        score += Math.abs(angDiff(preferredYaw, ang)) * 1.4;
      }
      if (score < bestScore) {
        bestScore = score;
        best = { x, z, y: groundY(x, z), slope };
      }
    };

    if (rMin <= 1.0) evalCandidate(cx, cz);
    const golden = 2.399963229728653;
    const samples = 32;
    const baseAngle = preferredYaw != null ? preferredYaw : 0;
    for (let i = 0; i < samples; i++) {
      const f = (i + 0.5) / samples;
      const r = lerp(rMin, rMax, Math.sqrt(f));
      const a = baseAngle + i * golden;
      evalCandidate(cx + Math.sin(a) * r, cz + Math.cos(a) * r);
    }
    return best;
  }

  function spawnRadialDustRing(cx, cy, cz, radius, count, primaryHex, dustHex) {
    const n = Math.max(4, count | 0);
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2 + rand(-0.18, 0.18);
      const px = cx + Math.cos(a) * radius;
      const pz = cz + Math.sin(a) * radius;
      const py = Math.max(groundY(px, pz), WATER_Y) + 0.18;
      burst(px, py, pz, 6, i % 2 === 0 ? primaryHex : dustHex, 6.2, 1.4);
    }
  }

  function emitDragonFootstep(d, pos, distP) {
    if (!pos || !Number.isFinite(pos.x) || !Number.isFinite(pos.z)) return;
    d.footstepsCount++;
    const isCel = d.variant === 'celestial';
    const gyFoot = Math.max(groundY(pos.x, pos.z), WATER_Y);
    if (isCel) {
      burst(pos.x, gyFoot + 0.14, pos.z, 8, 0xb8f4ff, 4.8, 1.15);
      burst(pos.x, gyFoot + 0.10, pos.z, 5, 0xe8f9ff, 3.6, 0.85);
    } else {
      burst(pos.x, gyFoot + 0.14, pos.z, 9, 0xff7824, 5.4, 1.25);
      burst(pos.x, gyFoot + 0.10, pos.z, 5, 0xb89678, 3.8, 0.90);
    }
    const stompShake = clamp((1 - distP / 52) * 0.16, 0, 0.16);
    if (stompShake > 0.015) addShake(stompShake);
    playDragonSfx('stomp', distP, d.variant);
  }

  function processDragonFootsteps(d, bio, distP) {
    if (d.glbRig && typeof d.glbRig.consumeFootsteps === 'function') {
      const steps = d.glbRig.consumeFootsteps();
      if (Array.isArray(steps) && steps.length > 0) {
        for (let i = 0; i < steps.length; i++) {
          const st = steps[i];
          if (st && st.pos) emitDragonFootstep(d, st.pos, distP);
        }
      }
      return;
    }
    // Lightweight fallback phase-wrap footplant detector (when GLB is not attached / headless tests)
    const activeWalk = GROUNDED_DRAGON_MODES.has(d.state) && d.walkBlend > 0.25;
    const baseCycle = d.walkPhase / (Math.PI * 2);
    const sy = Math.sin(d.yaw);
    const cy = Math.cos(d.yaw);
    for (let i = 0; i < FALLBACK_LEG_OFFSETS.length; i++) {
      const entry = FALLBACK_LEG_OFFSETS[i];
      const curU = (((baseCycle + entry[1]) % 1) + 1) % 1;
      const prevU = d._fallbackFootU[i];
      if (activeWalk && prevU > bio.stanceFraction && curU <= bio.stanceFraction) {
        const lat = entry[2] * bio.trackX;
        const lon = entry[3] * bio.wheelbaseZ;
        const fx = d.pos.x + sy * lon + cy * lat;
        const fz = d.pos.z + cy * lon - sy * lat;
        _vFootTmp.set(fx, groundY(fx, fz), fz);
        emitDragonFootstep(d, _vFootTmp, distP);
      }
      d._fallbackFootU[i] = curU;
    }
  }

  function sampleDragonMouthPos(d, outPos) {
    if (d.glbRig && typeof d.glbRig.getMouthWorldPos === 'function') {
      d.glbRig.getMouthWorldPos(outPos);
      if (typeof d.glbRig.getMouthWorldDir === 'function') {
        d.glbRig.getMouthWorldDir(_vMouthDir);
        outPos.addScaledVector(_vMouthDir, 0.8);
      }
      return outPos;
    }
    _vMouthDir.set(Math.sin(d.yaw), 0.12, Math.cos(d.yaw)).normalize();
    return d.rig.head.localToWorld(outPos.set(0, -0.04, 1.72));
  }
  const _vToP = new THREE.Vector3();
  const _vToTgt = new THREE.Vector3();
  const _vFwd = new THREE.Vector3(0, 0, 1);
  const _vUp = new THREE.Vector3(0, 1, 0);
  const _qBreath = new THREE.Quaternion();
  const _vLeftTip = new THREE.Vector3();
  const _vRightTip = new THREE.Vector3();

  // Parametric figure-8 / sweeping thermal sky orbit helper
  function evalDragonOrbit(cfg, u, outPos) {
    const R = cfg.orbitR;
    const x = cfg.homeX + Math.cos(u) * R + Math.sin(2 * u) * R * 0.24;
    const z = cfg.homeZ + Math.sin(u) * R * 0.86;
    const gy = Math.max(groundY(x, z), WATER_Y);
    const y = gy + cfg.soarAlt + Math.sin(u * 1.7) * 6.5;
    return outPos.set(x, y, z);
  }

  function evalDragonOrbitVel(cfg, u, orbitRate, outVel) {
    const R = cfg.orbitR;
    const dxdu = -Math.sin(u) * R + Math.cos(2 * u) * R * 0.48;
    const dzdu = Math.cos(u) * R * 0.86;
    const dydu = Math.cos(u * 1.7) * 6.5 * 1.7;
    return outVel.set(dxdu * orbitRate, dydu * orbitRate, dzdu * orbitRate);
  }

  function createDragonInstance(variantKey) {
    const cfg = DRAGON_VARIANTS[variantKey] || DRAGON_VARIANTS.celestial;
    const rig = buildDragonRig(cfg);
    rig.root.scale.setScalar(cfg.scale);
    if (scene) {
      scene.add(rig.root);
      scene.add(rig.windRing);
      scene.add(rig.fxWorldGroup);
    } else {
      rig.root.add(rig.fxWorldGroup);
    }

    const startPos = evalDragonOrbit(cfg, cfg.startAngle, new THREE.Vector3());
    const startVel = evalDragonOrbitVel(cfg, cfg.startAngle, 0.22, new THREE.Vector3());
    const startYaw = Math.atan2(startVel.x, startVel.z);

    const d = {
      id: cfg.id,
      variant: cfg.id,
      cfg,
      name: cfg.name,
      title: cfg.title,
      scale: cfg.scale,
      hitRadius: cfg.hitRadius || (3.9 * cfg.scale),
      rig,
      root: rig.root,
      glbRig: null,
      active: true,
      hp: cfg.maxHp,
      maxHp: cfg.maxHp,
      pos: startPos,
      vel: startVel,
      yaw: startYaw,
      pitch: 0,
      roll: 0,
      yawRate: 0,
      steeringRate: 0,
      curSpeed: startVel.length(),
      state: 'soar', // 'soar' | 'swoop' | 'hover' | 'windup' | 'breath' | 'land_flare' | 'land' | 'prowl' | 'roar' | 'bite' | 'claw_swipe' | 'tail_sweep' | 'takeoff' | 'dead'
      stateT: 0,
      orbitAngle: cfg.startAngle,
      orbitT: cfg.startAngle,
      curFlapFreq: 2.8,
      curTailFreq: 3.1,
      curNeckFreq: 2.0,
      flapPh: Math.random() * Math.PI * 2,
      tailPh: Math.random() * Math.PI * 2,
      neckPh: Math.random() * Math.PI * 2,
      glideWeight: 0.25,
      flapAmp: 0.88,
      jawOpen: 0.08,
      aimYaw: 0,
      aimPitch: 0,
      breathIntensity: 0,
      windupProgress: 0,
      dyingProgress: 0,
      hitT: 0,
      hurt: 0,
      dying: 0,
      respawnT: 0,
      bossEngagedT: 0,
      cycleCount: 0,
      breathTickT: 0,
      breathYaw: startYaw,
      breathPitch: -0.22,
      breathYawRate: 0,
      breathSweepSide: 1,
      attackSide: 1,
      nextCloseAttack: 'bite',
      swipeProgress: 0,
      swipeSide: 1,
      swipeHitDone: false,
      sweepProgress: 0,
      sweepSide: 1,
      sweepHitDone: false,
      sweepFxDone: false,
      swoopStartPos: startPos.clone(),
      swoopDur: 2.4,
      swoopHitDone: false,
      swoopToLand: false,
      landSnapDone: false,
      roared: false,
      // Wave 13 quadruped ground AI, roar, bite, land_flare & takeoff state
      walkPhase: 0,
      turnStride: 0,
      walkBlend: 0,
      roarIntensity: 0,
      biteProgress: 0,
      snarlIntensity: 0,
      slopePitch: 0,
      slopeRoll: 0,
      footstepsCount: 0,
      _fallbackFootU: [0.0, 0.25, 0.50, 0.75],
      skyRoarT: 0,
      nextSkyRoarT: rand(12, 18),
      soarWanderT: 0,
      nextScenicLandT: rand(16, 24),
      landStartPos: startPos.clone(),
      landStartVel: new THREE.Vector3(),
      landTargetPos: startPos.clone(),
      landDur: 1.15,
      landTouchdownDone: false,
      prowlTarget: new THREE.Vector3(cfg.homeX, 0, cfg.homeZ),
      prowlDur: 7.0,
      prowlStrafeDir: Math.random() < 0.5 ? 1 : -1,
      prowlMidActionDone: false,
      prowlEngaged: false,
      roarBurstDone: false,
      roarNextState: 'prowl',
      biteHitDone: false,
      takeoffStartPos: startPos.clone(),
      takeoffBurstStage: 0,
      takeoffNextState: 'soar',
      hasLandedOnce: false
    };
    rig.root.position.copy(d.pos);
    rig.root.rotation.set(0, d.yaw, 0, 'YXZ');

    // Attach colossal GLB SkinnedMesh dragon asynchronously (non-blocking)
    // Note: dragon_rig.js already compensates for d.scale on its internal wrapper, so keep d.root.scale === d.scale!
    if (dragonMgr && typeof dragonMgr.attachToDragon === 'function') {
      dragonMgr.attachToDragon(d, {
        deferLoad: true,
        onAttached(ctrl) {
          const glbCfg = DRAGON_GLB_CONFIGS && DRAGON_GLB_CONFIGS[d.variant];
          if (glbCfg && Number.isFinite(glbCfg.hitRadius)) d.hitRadius = glbCfg.hitRadius;
          if (d.rig && d.rig.body) d.rig.body.visible = false;
          if (ctrl && typeof ctrl.setVisible === 'function') {
            ctrl.setVisible(!!(d.active && d.root.visible));
          }
        }
      });
    }

    return d;
  }

  function initDragons() {
    if (dragons.length > 0) return dragons;
    dragons.push(createDragonInstance('celestial'));
    dragons.push(createDragonInstance('crimson'));
    return dragons;
  }

  function hideDragonBreathFX(d) {
    d.rig.breathGroup.visible = false;
    d.rig.breathLight.intensity = 0;
    d.rig.throatGlow.visible = false;
  }

  function resetDragonGroundSubState(d) {
    d.steeringRate = 0;
    d.turnStride = 0;
    d.resetPose = true;
    d.walkBlend = 0;
    d.roarIntensity = 0;
    d.biteProgress = 0;
    d.swipeProgress = 0;
    d.swipeHitDone = false;
    d.sweepProgress = 0;
    d.sweepHitDone = false;
    d.sweepFxDone = false;
    d.breathYawRate = 0;
    d.snarlIntensity = 0;
    d.slopePitch = 0;
    d.slopeRoll = 0;
    d.skyRoarT = 0;
    d.swoopToLand = false;
    d.landTouchdownDone = false;
    d.prowlMidActionDone = false;
    d.roarBurstDone = false;
    d.biteHitDone = false;
    d.takeoffBurstStage = 0;
  }

  function enterDragonProwl(d, engaged, durOverride = null) {
    d.state = 'prowl';
    d.stateT = 0;
    d.prowlEngaged = !!engaged;
    d.prowlDur = durOverride != null ? durOverride : rand(5.5, 8.5);
    d.prowlStrafeDir = Math.random() < 0.5 ? 1 : -1;
    d.prowlMidActionDone = false;
    d.biteProgress = 0;
    d.swipeProgress = 0;
    d.sweepProgress = 0;
    if (!engaged) {
      const spot = findClearGroundNear(d.cfg.homeX, d.cfg.homeZ, 10, d.cfg.orbitR * 0.82);
      if (spot) d.prowlTarget.set(spot.x, spot.y, spot.z);
      else d.prowlTarget.set(d.pos.x + Math.sin(d.yaw) * 18, groundY(d.pos.x, d.pos.z), d.pos.z + Math.cos(d.yaw) * 18);
    }
  }

  function enterDragonRoar(d, nextState = 'prowl') {
    d.state = 'roar';
    d.stateT = 0;
    d.roarBurstDone = false;
    d.roarNextState = nextState;
    d.biteProgress = 0;
    d.swipeProgress = 0;
    d.sweepProgress = 0;
  }

  function enterDragonBite(d) {
    d.state = 'bite';
    d.stateT = 0;
    d.biteProgress = 0;
    d.biteHitDone = false;
    d.biteStartJaw = d.jawOpen;
    d.swipeProgress = 0;
    d.sweepProgress = 0;
  }

  function enterDragonClawSwipe(d) {
    d.state = 'claw_swipe';
    d.stateT = 0;
    d.attackSide = -(d.attackSide || 1);
    d.swipeSide = d.attackSide;
    d.swipeProgress = 0;
    d.swipeHitDone = false;
    d.biteProgress = 0;
    d.sweepProgress = 0;
  }

  function enterDragonTailSweep(d, side = 1) {
    d.state = 'tail_sweep';
    d.stateT = 0;
    d.sweepSide = side >= 0 ? 1 : -1;
    d.sweepProgress = 0;
    d.sweepHitDone = false;
    d.sweepFxDone = false;
    d.biteProgress = 0;
    d.swipeProgress = 0;
  }

  function enterDragonTakeoff(d, nextState = 'soar') {
    d.state = 'takeoff';
    d.stateT = 0;
    d.takeoffStartPos.copy(d.pos);
    d.takeoffBurstStage = 0;
    d.takeoffNextState = nextState;
    d.biteProgress = 0;
    d.swipeProgress = 0;
    d.sweepProgress = 0;
  }

  function enterDragonLandFlare(d, spot, engaged) {
    d.state = 'land_flare';
    d.stateT = 0;
    d.prowlEngaged = !!engaged;
    d.landStartPos.copy(d.pos);
    d.landStartVel.copy(d.vel);
    const tx = spot ? spot.x : d.pos.x;
    const tz = spot ? spot.z : d.pos.z;
    const ty = spot ? spot.y : Math.max(groundY(tx, tz), WATER_Y);
    d.landTargetPos.set(tx, ty, tz);
    // Allow enough braking distance when the last dive ended far from the meadow.
    d.landDur = clamp(d.pos.distanceTo(d.landTargetPos) / 14, 1.15, 3.2);
    d.landTouchdownDone = false;
    d.swoopToLand = false;
  }

  function respawnDragon(d, nearPlayer = false) {
    const cfg = d.cfg;
    d.active = true;
    d.hp = d.maxHp;
    d.dying = 0;
    d.dyingProgress = 0;
    d.hitT = 0;
    d.hurt = 0;
    d.respawnT = 0;
    d.cycleCount = 0;
    d.breathIntensity = 0;
    d.windupProgress = 0;
    d.swoopHitDone = false;
    d.landSnapDone = false;
    d.hasLandedOnce = false;
    resetDragonGroundSubState(d);
    d.nextSkyRoarT = rand(12, 18);
    d.soarWanderT = 0;
    d.nextScenicLandT = rand(16, 24);
    d.root.visible = true;
    d.root.scale.setScalar(d.scale);
    hideDragonBreathFX(d);
    d.rig.windRing.visible = false;

    if (nearPlayer) {
      const fx = Math.sin(P.face || 0);
      const fz = Math.cos(P.face || 0);
      const sx = P.pos.x + fx * 32;
      const sz = P.pos.z + fz * 32;
      const gy = Math.max(groundY(sx, sz), WATER_Y);
      d.pos.set(sx, gy + 15.0, sz);
      d.yaw = Math.atan2(P.pos.x - sx, P.pos.z - sz);
      d.pitch = 0.12;
      d.roll = 0;
      d.yawRate = 0;
      // Smooth initial forward-descending flight velocity so it swoops majestically into view
      d.vel.set(Math.sin(d.yaw) * 13.5, -2.6, Math.cos(d.yaw) * 13.5);
      d.curSpeed = d.vel.length();
      d.glideWeight = 0.35;
      d.swoopStartPos.copy(d.pos);
      d.swoopDur = 2.25;
      d.state = 'swoop';
      d.stateT = 0;
      d.bossEngagedT = 18;
      d.prowlEngaged = true;
      d.roared = true;
      addShake(0.6);
      burst(d.pos.x, d.pos.y, d.pos.z, 44, cfg.colorHex, 12, 2.6);
      toast(cfg.name + ' DESCENDS!');
      logMsg(cfg.name + ' (' + cfg.title + ') dives down from the skies!');
    } else {
      d.orbitT = cfg.startAngle;
      d.orbitAngle = cfg.startAngle;
      evalDragonOrbit(cfg, d.orbitT, d.pos);
      evalDragonOrbitVel(cfg, d.orbitT, 0.22, d.vel);
      d.yaw = Math.atan2(d.vel.x, d.vel.z);
      d.pitch = 0;
      d.roll = 0;
      d.yawRate = 0;
      d.curSpeed = d.vel.length();
      d.glideWeight = 0.25;
      d.state = 'soar';
      d.stateT = 0;
      d.bossEngagedT = 0;
      d.prowlEngaged = false;
      d.roared = false;
    }
    d.root.position.copy(d.pos);
    d.root.rotation.set(d.pitch, d.yaw, d.roll, 'YXZ');
    d.root.updateMatrixWorld(true);
    if (d.glbRig && typeof d.glbRig.setVisible === 'function') {
      d.glbRig.setVisible(true);
    }
    return d;
  }

  function spawnDragonNearPlayer(variant = 'celestial') {
    const key = (variant === 1 || variant === 'crimson' || variant === 'red_dragon') ? 'crimson' : 'celestial';
    if (dragons.length === 0) initDragons();
    let d = dragons.find((x) => x.variant === key);
    if (!d) {
      d = createDragonInstance(key);
      dragons.push(d);
    }
    if (dragonMgr && typeof dragonMgr.ensureLoaded === 'function') {
      dragonMgr.ensureLoaded(key);
    }
    return respawnDragon(d, true);
  }

  function forceDragonState(variant = 'celestial', mode = 'prowl') {
    const key = (variant === 1 || variant === 'crimson' || variant === 'red_dragon') ? 'crimson' : 'celestial';
    const targetMode = VALID_DRAGON_MODES.has(mode) ? mode : 'prowl';
    if (dragons.length === 0) initDragons();
    let d = dragons.find((x) => x.variant === key);
    if (!d) {
      d = createDragonInstance(key);
      dragons.push(d);
    }
    if (dragonMgr && typeof dragonMgr.ensureLoaded === 'function') {
      dragonMgr.ensureLoaded(key);
    }

    const bio = getDragonBioCfg(d.variant);
    d.active = true;
    if (targetMode !== 'dead') {
      if (d.hp <= 0) d.hp = d.maxHp;
      d.dying = 0;
      d.dyingProgress = 0;
      d.respawnT = 0;
    }
    d.root.visible = true;
    d.root.scale.setScalar(d.scale);
    hideDragonBreathFX(d);
    d.rig.windRing.visible = false;
    resetDragonGroundSubState(d);

    const fx = Math.sin(P.face || 0);
    const fz = Math.cos(P.face || 0);
    const isGroundPlacement = targetMode === 'prowl' || targetMode === 'roar' || targetMode === 'bite' || targetMode === 'claw_swipe' || targetMode === 'tail_sweep' || targetMode === 'land' || targetMode === 'takeoff';

    if (targetMode === 'dead') {
      d.pos.set(P.pos.x + fx * 22, Math.max(groundY(P.pos.x + fx * 22, P.pos.z + fz * 22), WATER_Y) + 6, P.pos.z + fz * 22);
      d.yaw = Math.atan2(P.pos.x - d.pos.x, P.pos.z - d.pos.z);
      triggerDragonDeath(d);
    } else if (isGroundPlacement) {
      const aheadDist = (targetMode === 'bite' || targetMode === 'claw_swipe' || targetMode === 'tail_sweep') ? 13.5 : 21.0;
      const anchorX = P.pos.x + fx * aheadDist;
      const anchorZ = P.pos.z + fz * aheadDist;
      const clearSpot = findClearGroundNear(anchorX, anchorZ, 0, 18, P.face || 0);
      const gx = clearSpot ? clearSpot.x : anchorX;
      const gz = clearSpot ? clearSpot.z : anchorZ;
      const gy = clearSpot ? clearSpot.y : Math.max(groundY(gx, gz), WATER_Y);
      d.pos.set(gx, gy, gz);
      d.yaw = Math.atan2(P.pos.x - gx, P.pos.z - gz);
      const sl = sampleTerrainSlope(gx, gz, d.yaw, bio.wheelbaseZ, bio.trackX);
      d.slopePitch = sl.pitch;
      d.slopeRoll = sl.roll;
      d.pitch = sl.pitch;
      d.roll = sl.roll;
      d.yawRate = 0;
      d.glideWeight = 0;
      d.bossEngagedT = 16.0;
      d.prowlEngaged = true;

      if (targetMode === 'prowl') {
        enterDragonProwl(d, true, 8.0);
        d.vel.set(Math.sin(d.yaw) * bio.walkSpeed, 0, Math.cos(d.yaw) * bio.walkSpeed);
        d.curSpeed = bio.walkSpeed;
        d.walkBlend = 1.0;
      } else if (targetMode === 'roar') {
        enterDragonRoar(d, 'prowl');
        d.vel.set(0, 0, 0);
        d.curSpeed = 0;
      } else if (targetMode === 'bite') {
        enterDragonBite(d);
        d.vel.set(0, 0, 0);
        d.curSpeed = 0;
      } else if (targetMode === 'claw_swipe') {
        enterDragonClawSwipe(d);
        d.vel.set(0, 0, 0);
        d.curSpeed = 0;
      } else if (targetMode === 'tail_sweep') {
        enterDragonTailSweep(d, 1);
        d.vel.set(0, 0, 0);
        d.curSpeed = 0;
      } else if (targetMode === 'takeoff') {
        enterDragonTakeoff(d, 'hover');
        d.vel.set(0, 0, 0);
        d.curSpeed = 0;
      } else {
        d.state = 'land';
        d.stateT = 0;
        d.vel.set(0, 0, 0);
        d.curSpeed = 0;
        d.landSnapDone = false;
      }
    } else {
      const aheadDist = targetMode === 'land_flare' ? 22.0 : 26.0;
      const anchorX = P.pos.x + fx * aheadDist;
      const anchorZ = P.pos.z + fz * aheadDist;
      const clearSpot = targetMode === 'land_flare' ? findClearGroundNear(anchorX, anchorZ, 0, 18, P.face || 0) : null;
      const gx = clearSpot ? clearSpot.x : anchorX;
      const gz = clearSpot ? clearSpot.z : anchorZ;
      const gy = clearSpot ? clearSpot.y : Math.max(groundY(gx, gz), WATER_Y);
      const alt = targetMode === 'land_flare' ? 9.0 : 12.0;
      d.pos.set(gx, gy + alt, gz);
      d.yaw = Math.atan2(P.pos.x - gx, P.pos.z - gz);
      d.pitch = targetMode === 'land_flare' ? -0.24 : 0;
      d.roll = 0;
      d.yawRate = 0;
      d.state = targetMode;
      d.stateT = 0;
      d.bossEngagedT = targetMode === 'soar' ? 0 : 16.0;
      d.prowlEngaged = targetMode !== 'soar';

      if (targetMode === 'soar') {
        d.vel.set(Math.sin(d.yaw) * 14.0, 0, Math.cos(d.yaw) * 14.0);
        d.curSpeed = 14.0;
        d.glideWeight = 0.35;
      } else if (targetMode === 'swoop') {
        d.vel.set(Math.sin(d.yaw) * 13.5, -2.4, Math.cos(d.yaw) * 13.5);
        d.curSpeed = d.vel.length();
        d.swoopStartPos.copy(d.pos);
        d.swoopDur = 2.1;
        d.swoopHitDone = false;
      } else if (targetMode === 'land_flare') {
        d.vel.set(0, -3.5, 0);
        d.curSpeed = 3.5;
        enterDragonLandFlare(d, { x: gx, y: gy, z: gz }, true);
      } else if (targetMode === 'windup') {
        d.vel.set(0, 0, 0);
        d.curSpeed = 0;
        d.windupProgress = 0.25;
        d.jawOpen = 0.55;
      } else if (targetMode === 'breath') {
        d.vel.set(0, 0, 0);
        d.curSpeed = 0;
        d.breathTickT = 0;
        d.breathIntensity = 1.0;
        d.jawOpen = 0.95;
        const bdx = P.pos.x - d.pos.x;
        const bdz = P.pos.z - d.pos.z;
        d.breathYaw = Math.atan2(bdx, bdz);
        d.breathPitch = clamp(Math.atan2((P.pos.y + 0.95) - d.pos.y, Math.max(4.5, Math.hypot(bdx, bdz))), -0.68, 0.22);
      } else {
        // hover
        d.vel.set(0, 0, 0);
        d.curSpeed = 0;
      }
    }

    d.root.position.copy(d.pos);
    d.root.rotation.set(d.pitch, d.yaw, d.roll, 'YXZ');
    d.root.updateMatrixWorld(true);
    if (d.glbRig && typeof d.glbRig.setVisible === 'function') {
      d.glbRig.setVisible(true);
    }
    return d;
  }

  function triggerDragonDeath(d) {
    d.hp = 0;
    d.dying = 3.4;
    d.dyingProgress = 0;
    d.state = 'dead';
    d.stateT = 0;
    d.bossEngagedT = 0;
    d.prowlEngaged = false;
    d.breathIntensity = 0;
    d.windupProgress = 0;
    resetDragonGroundSubState(d);
    hideDragonBreathFX(d);
    d.rig.windRing.visible = false;

    const isCel = d.variant === 'celestial';
    addShake(1.0);
    addHitStop(95);
    burst(d.pos.x, d.pos.y + 1.5, d.pos.z, 95, isCel ? 0xbef9ff : 0xff5a1f, 16, 4.0);
    burst(d.pos.x, d.pos.y + 2.2, d.pos.z, 70, isCel ? 0xffffff : 0xffdf68, 13, 3.4);
    addXp(d.cfg.xp);
    if (G) {
      G.kills = (G.kills || 0) + 1;
      G.crystals = (G.crystals || 0) + d.cfg.drops;
      G.dragonKills = (G.dragonKills || 0) + 1;
    }
    const dropBaseY = groundY(d.pos.x, d.pos.z);
    for (let i = 0; i < d.cfg.drops; i++) {
      const a = (i / d.cfg.drops) * Math.PI * 2;
      spawnDrop(d.pos.x + Math.cos(a) * 2.4, Math.max(dropBaseY + 0.5, d.pos.y - 0.5), d.pos.z + Math.sin(a) * 2.4);
    }
    toast('DEFEATED ' + d.name + '! +' + d.cfg.xp + ' XP');
    logMsg('Defeated ' + d.name + ' +' + d.cfg.xp + ' XP & +' + d.cfg.drops + ' Aether Crystals!');
    onDragonKill(d);
  }

  function damageDragon(d, dmg, crit) {
    if (!d || !d.active || d.dying > 0 || d.hp <= 0) return false;
    d.hp = Math.max(0, d.hp - dmg);
    d.hitT = 0.16;
    d.hurt = 1.0;
    d.bossEngagedT = 14.0;
    d.prowlEngaged = true;
    if (G) G.score = (G.score || 0) + dmg;

    const dmgY = d.glbRig ? d.pos.y + 4.2 : d.pos.y + 2.6 * d.scale;
    spawnDmg(d.pos.x, dmgY, d.pos.z, dmg, crit);
    burst(d.pos.x, d.pos.y + (d.glbRig ? 1.8 : 1.1 * d.scale), d.pos.z, crit ? 40 : 22, crit ? 0xffd77a : d.cfg.colorHex, crit ? 11.5 : 8.0, 3.2);
    addHitStop(crit ? 65 : 40);
    addShake(crit ? 0.42 : 0.22);

    // Provoke soaring dragon into immediate curved swoop!
    if (d.state === 'soar') {
      d.state = 'swoop';
      d.stateT = 0;
      d.swoopStartPos.copy(d.pos);
      d.swoopDur = clamp(Math.hypot(P.pos.x - d.pos.x, P.pos.z - d.pos.z) / 16.0, 1.8, 3.0);
      d.swoopHitDone = false;
      d.swoopToLand = false;
      if (!d.roared) {
        d.roared = true;
        toast(d.name + ' ROARS!');
        logMsg(d.name + ' dives in fury to attack!');
      }
    }

    if (d.hp <= 0) {
      triggerDragonDeath(d);
    }
    return true;
  }

  function damageDragonsInSlash(pos, face, range, arc, dmg, pow, full) {
    let hits = 0;
    const fx = Math.sin(face || 0);
    const fz = Math.cos(face || 0);
    const cosArc = Math.cos(arc || 1.2);

    for (const d of dragons) {
      if (!d.active || d.dying > 0 || d.hp <= 0) continue;
      const dx = d.pos.x - pos.x;
      const dz = d.pos.z - pos.z;
      const absDy = Math.abs(d.pos.y - pos.y);
      const hd = Math.hypot(dx, dz);

      // Generous colossal vertical & horizontal reach for 30m-34m dragons (grounded, hovering, or aerial dogfighting)
      const maxVert = full ? 16.5 : 12.5;
      if (absDy > maxVert) continue;
      if (hd > d.hitRadius + range + 2.6) continue;

      if (!full && hd > d.hitRadius * 0.92) {
        const dot = (dx * fx + dz * fz) / (hd || 1);
        if (dot < cosArc) continue;
      }

      const crit = Math.random() < 0.22;
      const finalDmg = Math.max(1, Math.round(dmg * (0.88 + Math.random() * 0.28) * (crit ? 2 : 1)));
      if (damageDragon(d, finalDmg, crit)) hits++;
    }
    return hits;
  }

  function getActiveDragonBoss() {
    let best = null;
    let bestDist = Infinity;
    for (const d of dragons) {
      if (!d.active || d.dying > 0 || d.hp <= 0) continue;
      const dist = Math.hypot(d.pos.x - P.pos.x, d.pos.z - P.pos.z);
      const engaged = d.bossEngagedT > 0
        || (d.prowlEngaged && dist < 88)
        || ((d.state === 'hover' || d.state === 'windup' || d.state === 'breath' || d.state === 'bite' || d.state === 'claw_swipe' || d.state === 'tail_sweep') && dist < 95);
      if (!engaged) continue;
      if (dist < bestDist) {
        bestDist = dist;
        best = d;
      }
    }
    if (!best) return null;
    return {
      id: best.id,
      variant: best.variant,
      name: best.name,
      title: best.title,
      hp: best.hp,
      maxHp: best.maxHp,
      state: best.state,
      color: best.cfg.colorHex,
      accentColor: best.cfg.accentColor,
      pos: best.pos,
      dragon: best
    };
  }

  // Smooth zero-phase-jump legacy procedural fallback animator (only runs while GLB is not attached)
  function animateLegacyDragonRig(d, dt) {
    const r = d.rig;
    // Keep one continuous wingbeat through glide, dive, flare and launch.
    const flap = Math.sin(d.flapPh) + 0.15 * Math.sin(2 * d.flapPh - 0.65);
    const flapLag = Math.sin(d.flapPh - 0.72);
    const windP = d.windupProgress;
    const breathOn = d.state === 'breath';
    const landed = GROUNDED_DRAGON_MODES.has(d.state);
    const roaring = d.state === 'roar';
    const biting = d.state === 'bite';
    const swiping = d.state === 'claw_swipe';
    const sweeping = d.state === 'tail_sweep';
    const landFlare = d.state === 'land_flare';
    const takeoff = d.state === 'takeoff';
    const swooping = d.state === 'swoop';
    const gw = d.glideWeight;
    // Reach for the ground before touchdown; hold the feet through the launch crouch.
    const contact = landed ? 1 : landFlare ? smoothstep(0.04, 0.56, d.stateT / d.landDur)
      : takeoff ? 1 - smoothstep(0.35, 1.05, d.stateT) : 0;
    const ground = r.groundBlend = damp(r.groundBlend ?? contact, contact, 17, dt);
    const walkW = ground * clamp(d.walkBlend, 0, 1);
    const crouch = takeoff ? smoothstep(0, 0.32, d.stateT) * (1 - smoothstep(0.32, 0.56, d.stateT)) : 0;
    const bp = biting ? d.biteProgress : 0;
    const sp = swiping ? d.swipeProgress : 0;
    const tp = sweeping ? d.sweepProgress : 0;
    const swSide = d.swipeSide || 1;
    const swpSide = d.sweepSide || 1;
    const swipeRear = swiping ? smoothstep(0, 0.32, sp) * (1 - smoothstep(0.54, 0.92, sp)) : 0;
    const swipeSlash = swiping ? smoothstep(0.34, 0.50, sp) * (1 - smoothstep(0.56, 0.88, sp)) : 0;
    const sweepCrouch = sweeping ? smoothstep(0, 0.25, tp) * (1 - smoothstep(0.68, 1.0, tp)) : 0;
    const coil = smoothstep(0, 0.26, bp) * (1 - smoothstep(0.33, 0.46, bp));
    const strike = smoothstep(0.34, 0.48, bp) * (1 - smoothstep(0.54, 0.86, bp));
    const walkBob = walkW * Math.sin(d.walkPhase) ** 2 * 0.055;
    const groundPitch = 0.02 - 0.18 * d.roarIntensity - 0.18 * coil + 0.20 * strike - 0.20 * swipeRear + 0.08 * swipeSlash;
    const flare = landFlare ? smoothstep(0, 0.30, d.stateT) : 0;
    const flightPitch = landFlare ? -0.26 * flare : takeoff ? -0.20 : -0.22 * windP;
    r.body.rotation.x = damp(r.body.rotation.x, lerp(flightPitch, groundPitch, ground), 12, dt);
    r.body.rotation.y = damp(r.body.rotation.y, swiping ? (-0.22 * swipeRear + 0.28 * swipeSlash) * swSide : 0, 12, dt);
    // Body and leg offsets are local; the parent already applies the dragon's scale.
    const standY = 2.12 + walkBob - 0.22 * crouch - 0.18 * sweepCrouch - 1.15 * Math.abs(r.body.rotation.x);
    const heave = -flap * 0.23 * d.flapAmp * (1 - 0.8 * gw);
    r.body.position.y = lerp(heave, standY, ground);

    // 1. High-arched wings driven strictly by integrated d.flapPh & continuous d.glideWeight
    r.wings.forEach((w) => {
      let shZ, shY, shX, elZ, wrZ;
      if (landed) {
        const sp = d.roarIntensity;
        shZ = w.s * (0.28 + sp * 0.28 + flap * 0.04 + walkW * Math.sin(d.walkPhase) * 0.05);
        shY = -w.s * lerp(0.56, 0.14, sp);
        shX = lerp(-0.20, -0.05, sp);
        elZ = w.s * lerp(-0.10, 0.18, sp);
        wrZ = w.s * lerp(-0.08, 0.12, sp);
      } else if (landFlare) {
        shZ = w.s * (0.34 + flap * 0.18);
        shY = w.s * 0.22;
        shX = -0.45;
        elZ = w.s * 0.14;
        wrZ = w.s * 0.10;
      } else if (swooping) {
        shZ = w.s * (0.24 + flap * 0.18 * d.flapAmp);
        shY = -w.s * 0.62;
        shX = -0.12;
        elZ = -w.s * 0.10;
        wrZ = -w.s * 0.08;
      } else {
        const isCombatHover = d.state === 'hover' || d.state === 'windup' || breathOn || takeoff;
        const amp = (takeoff ? 0.52 : isCombatHover ? 0.34 : 0.44) * d.flapAmp;
        const activeShZ = w.s * ((isCombatHover ? 0.18 : 0.08) + flap * amp);
        const glideShZ = w.s * (0.06 + Math.sin(d.neckPh) * 0.04);
        shZ = lerp(activeShZ, glideShZ, gw);
        shY = -w.s * lerp((isCombatHover ? 0.34 : 0.22) - flap * 0.14 * d.flapAmp, 0.18, gw);
        shX = lerp((isCombatHover ? -0.24 : 0.02) + flap * 0.12 * d.flapAmp, 0.04, gw);
        elZ = w.s * lerp(0.04 + flapLag * 0.22 * d.flapAmp, -0.04, gw);
        wrZ = w.s * lerp(0.02 + Math.sin(d.flapPh - 1.2) * 0.18 * d.flapAmp, -0.03, gw);
      }
      w.sh.rotation.z = damp(w.sh.rotation.z, shZ, 9, dt);
      w.sh.rotation.y = damp(w.sh.rotation.y, shY, 9, dt);
      w.sh.rotation.x = damp(w.sh.rotation.x, shX, 9, dt);
      w.el.rotation.z = damp(w.el.rotation.z, elZ, 9, dt);
      w.wr.rotation.z = damp(w.wr.rotation.z, wrZ, 9, dt);
    });

    // 2. Sinuous neck & head (integrated d.neckPh — zero phase jumps!)
    const turnBias = clamp(d.roll * 0.45, -0.35, 0.35);
    const breathAimY = breathOn ? d.aimYaw : 0;
    const breathAimX = breathOn ? clamp(d.breathPitch, -0.55, 0.25) : 0;

    r.neckSegs.forEach((seg, i) => {
      let tx = 0, ty = 0;
      if (d.state === 'windup') {
        tx = (i < 2 ? -0.34 : 0.22) * windP;
        ty = Math.sin(d.neckPh * 2.0 + i) * 0.04 * windP;
      } else if (breathOn) {
        tx = -breathAimX * 0.15 + Math.sin(d.neckPh * 3.0 - i) * 0.018;
        ty = breathAimY * 0.17;
      } else if (roaring) {
        tx = -0.24 * d.roarIntensity;
        ty = Math.sin(d.neckPh * 3.8 + i) * 0.06 * d.roarIntensity;
      } else if (biting) {
        // Each of the four links contributes to the arc; keep the muzzle above the floor.
        tx = (i < 2 ? -0.18 : 0.14) - 0.10 * coil + 0.11 * strike;
        ty = d.aimYaw * 0.14;
      } else if (landed) {
        tx = i < 2 ? -0.18 : 0.14;
        ty = d.aimYaw * 0.14 + Math.sin(d.neckPh - i * 0.5) * 0.07;
      } else {
        tx = Math.sin(d.neckPh - i * 0.65) * 0.07 + (i < 2 ? -0.06 : 0.05);
        ty = -turnBias * 0.22 + Math.sin(d.neckPh * 0.85 - i * 0.7) * 0.06;
      }
      seg.rotation.x = damp(seg.rotation.x, tx, biting ? 22 : 8, dt);
      seg.rotation.y = damp(seg.rotation.y, ty, 8, dt);
    });

    const headPitch = d.state === 'windup' ? -0.26 * windP
      : breathOn ? -breathAimX * 0.40
      : roaring ? -0.34 * d.roarIntensity
      : biting ? 0.12 - 0.30 * coil + 0.16 * strike
      : landed ? 0.12
      : 0.08 + Math.sin(d.neckPh) * 0.05;
    r.head.rotation.x = damp(r.head.rotation.x, headPitch, biting ? 22 : 9, dt);
    r.head.rotation.y = damp(r.head.rotation.y, (breathOn || landed) ? d.aimYaw * 0.32 : -turnBias * 0.22, 9, dt);
    // The shared jaw envelope already eases to closure at the bite impact.
    r.jaw.rotation.x = d.jawOpen * 0.82;

    // 3. Solve the two rigid leg links to keep each paw planted during stance.
    const stride = DRAGON_GLB_CONFIGS[d.variant].strideM / d.scale;
    const stance = DRAGON_GLB_CONFIGS[d.variant].stanceFraction;
    const pitch = r.body.rotation.x;
    const sinPitch = Math.sin(pitch), cosPitch = Math.cos(pitch);
    const upper = 1.04, lower = Math.hypot(1, 0.12), shinOffset = Math.atan2(0.12, 1);
    r.limbs.forEach((lg) => {
      let hx, kx, fx;
      if (landFlare) {
        hx = lg.front ? -0.62 : -0.34;
        kx = lg.front ? 0.44 : -0.32;
        fx = -0.22;
      } else if (d.state === 'hover' || d.state === 'windup' || breathOn || takeoff) {
        hx = (lg.front ? -0.58 : 0.44) + Math.sin(d.flapPh + (lg.front ? 0 : 1)) * 0.14;
        kx = lg.front ? 0.88 : -0.82;
        fx = 0.32;
      } else {
        hx = 0.96;
        kx = -1.05;
        fx = 0.55;
      }
      const airRate = landFlare ? 10 * flare : 6;
      lg.airHip = damp(lg.airHip ?? hx, hx, airRate, dt);
      lg.airKnee = damp(lg.airKnee ?? kx, kx, airRate, dt);
      lg.airFoot = damp(lg.airFoot ?? fx, fx, airRate, dt);
      if (ground > 0.001) {
        if (swiping && lg.front && lg.s === swSide) {
          hx = -1.25 * swipeRear - 0.45 * swipeSlash;
          kx = 1.10 * swipeRear - 0.72 * swipeSlash;
          fx = 0.25 * swipeRear - 0.15 * swipeSlash;
        } else {
          const legOff = lg.front ? (lg.s > 0 ? 0 : 0.50) : (lg.s > 0 ? 0.75 : 0.25);
          const u = (d.walkPhase / (2 * Math.PI) + legOff) % 1;
          // Match the footstep event at u=0. Same velocity on either side of the wrap.
          const swing = clamp((u - stance) / (1 - stance), 0, 1);
          const lift = Math.sin(Math.PI * swing) ** 2 * walkW;
          const { y, z } = lg.hip.position;
          const down = standY + y * cosPitch - z * sinPitch - 0.145 - 0.36 * lift;
          const reach = (stance * 0.5 - u + smoothstep(0, 1, swing)) * stride * walkW
            + z * (1 - cosPitch) - y * sinPitch;
          const bend = (lg.front ? 1 : -1) * Math.acos(clamp(
            (down * down + reach * reach - upper * upper - lower * lower) / (2 * upper * lower), -1, 1));
          hx = Math.atan2(-reach, down) - Math.atan2(lower * Math.sin(bend), upper + lower * Math.cos(bend)) - pitch;
          kx = bend + shinOffset;
          fx = -pitch - hx - kx + 0.24 * lift;
        }
      }
      lg.hip.rotation.x = lerp(lg.airHip, hx, ground);
      lg.knee.rotation.x = lerp(lg.airKnee, kx, ground);
      lg.foot.rotation.x = lerp(lg.airFoot, fx, ground);
    });

    // 4. Tail (integrated d.tailPh — zero phase jumps!)
    const tailAmp = landed ? (0.14 + walkW * 0.08) : 0.22;
    r.tailSegs.forEach((seg, i) => {
      let ty = Math.sin(d.tailPh - i * 0.62) * tailAmp - turnBias * 0.22;
      let tx = (landed ? -0.05 : -0.04) + Math.cos(d.tailPh * 0.82 - i * 0.55) * 0.10;
      if (sweeping) {
        const lag = i * 0.04;
        const coilW = smoothstep(0.0, 0.32, tp - lag) * (1 - smoothstep(0.32, 0.44, tp - lag));
        const whipW = smoothstep(0.32, 0.50, tp - lag) * (1 - smoothstep(0.62, 0.96, tp - lag));
        ty = (0.18 * coilW - 0.34 * whipW) * swpSide;
        tx = -0.04;
      }
      seg.rotation.y = damp(seg.rotation.y, ty, sweeping ? 18 : 10, dt);
      seg.rotation.x = damp(seg.rotation.x, tx, 10, dt);
    });

    // 5. Hit-flash & windup/roar glow on legacy materials
    const hitF = clamp(d.hitT / 0.16, 0, 1);
    for (let i = 0; i < r.flashMats.length; i++) {
      const fm = r.flashMats[i];
      if (!fm || !fm.emissive) continue;
      if (hitF > 0.02) {
        fm.emissive.setRGB(hitF * 0.95, hitF * 0.90, hitF * 0.92);
        fm.emissiveIntensity = 1.1;
      } else {
        fm.emissive.setHex(r.baseEm[i]);
        fm.emissiveIntensity = r.baseEmI[i] + windP * 0.65 + d.roarIntensity * 0.45 + (breathOn ? 0.55 : 0);
      }
    }
  }

  // World-space mouth-anchored Breath FX, Roar Throat Glow & Ground Wind/Shockwave Ring sync
  function updateDragonWorldFX(d, time, hasBreathDir) {
    const r = d.rig;
    const fxVisible = !!(d.active && d.root.visible && d.dying <= 0);
    const windP = d.windupProgress;
    const breathOn = d.state === 'breath';
    const roaring = d.state === 'roar' && d.roarIntensity > 0.12;

    if (!fxVisible) {
      hideDragonBreathFX(d);
      r.windRing.visible = false;
      return;
    }

    // Obtain exact live open-jaw world position (+0.8m forward along mouthDir so beam emerges cleanly between teeth!)
    sampleDragonMouthPos(d, _vMouth);

    const glbBoost = d.glbRig ? 0.46 : 0.44;
    if (d.state === 'windup') {
      r.throatGlow.visible = true;
      r.throatGlow.position.copy(_vMouth);
      const sc = glbBoost * (0.45 + windP * 0.78 + Math.sin(time * 24) * 0.08);
      r.throatGlow.scale.setScalar(sc);
      r.throatCore.rotation.set(time * 4.2, time * 5.6, 0);
      r.throatMat.opacity = 0.10 + windP * 0.20;
      r.breathGroup.visible = false;
      r.breathLight.intensity = windP * 2.4;
    } else if (breathOn) {
      r.throatGlow.visible = true;
      r.throatGlow.position.copy(_vMouth);
      r.throatGlow.scale.setScalar(glbBoost * (0.94 + Math.sin(time * 28) * 0.10));
      r.throatCore.rotation.set(time * 6.0, time * 8.0, 0);
      r.throatMat.opacity = 0.30;

      r.breathGroup.visible = true;
      r.breathGroup.position.copy(_vMouth);
      if (hasBreathDir) {
        if (_vDir.z < -0.9995) {
          _qBreath.setFromAxisAngle(_vUp, Math.PI);
        } else {
          _qBreath.setFromUnitVectors(_vFwd, _vDir);
        }
        r.breathGroup.quaternion.copy(_qBreath);
      }
      const bio = getDragonBioCfg(d.variant);
      const activeBreathLen = d.glbRig ? bio.breathLen : (r.breathLen * d.scale);
      const lenScale = activeBreathLen / r.breathLen;
      const widthScale = d.glbRig ? 0.88 : d.scale;
      const ramp = smoothstep(0.0, 0.16, d.stateT) * (1 - smoothstep(2.10, 2.32, d.stateT));
      r.breathGroup.scale.set(
        widthScale * (0.42 + 0.58 * ramp),
        widthScale * (0.42 + 0.58 * ramp),
        lenScale * (0.28 + 0.72 * ramp)
      );
      r.breathLight.intensity = (3.6 + Math.sin(time * 28) * 0.65) * ramp;

      // Scroll volumetric frost/fire plasma texture & rush elemental rings outward (1.1m..2.4m radius)
      textures.breathMap.offset.y = -(time * 3.8) % 1;
      const pulse = 0.94 + Math.sin(time * 24) * 0.08;
      r.breathOuterMesh.scale.set(pulse, pulse, 1);
      r.breathOuterMesh.rotation.z = time * 4.5;
      // Inner core width 0.68 relative to outer 0.88 -> 0.773 local scale
      r.breathCoreMesh.scale.set(0.773, 0.773, 1);
      r.breathCoreMesh.rotation.z = -time * 6.2;
      r.breathFlare.rotation.set(time * 5.0, time * 7.2, 0);
      const ringCount = r.breathRings.length;
      const invW = widthScale > 0.01 ? 1 / widthScale : 1;
      for (let idx = 0; idx < ringCount; idx++) {
        const rg = r.breathRings[idx];
        const p = (time * 2.4 + idx / ringCount) % 1;
        rg.position.z = 1.2 + p * (r.breathLen - 2.0);
        rg.rotation.z = time * (idx % 2 === 0 ? 3.5 : -3.5) + idx;
        rg.scale.setScalar((1.1 + p * 1.3) * invW);
      }
    } else if (roaring) {
      r.throatGlow.visible = true;
      r.throatGlow.position.copy(_vMouth);
      const sc = glbBoost * (0.35 + d.roarIntensity * 0.62 + Math.sin(time * 26) * 0.06);
      r.throatGlow.scale.setScalar(sc);
      r.throatCore.rotation.set(time * 5.0, time * 6.8, 0);
      r.throatMat.opacity = 0.10 + d.roarIntensity * 0.20;
      r.breathGroup.visible = false;
      r.breathLight.intensity = d.roarIntensity * 1.6;
    } else {
      hideDragonBreathFX(d);
    }

    // Colossal Ground Wind Dust / Shockwave Ring beneath hovering, flaring, roaring, or launching dragon
    const gy = groundY(d.pos.x, d.pos.z);
    const alt = d.pos.y - gy;
    const maxWindAlt = d.glbRig ? 16.5 : 10.5;
    if (d.state === 'roar' && d.stateT >= 0.30 && d.stateT <= 1.55) {
      const rp = clamp((d.stateT - 0.30) / 1.25, 0, 1);
      r.windRing.visible = true;
      r.windRing.position.set(d.pos.x, gy + 0.14, d.pos.z);
      r.windRing.scale.setScalar((0.75 + rp * 2.45) * (d.glbRig ? 2.25 : d.scale));
      r.windRingMat.opacity = clamp((1 - rp) * 0.30, 0, 0.30);
    } else if (d.state === 'takeoff' && d.stateT >= 0.25) {
      const tp = ((d.stateT - 0.25) * 1.8) % 1;
      r.windRing.visible = true;
      r.windRing.position.set(d.pos.x, gy + 0.14, d.pos.z);
      r.windRing.scale.setScalar((0.70 + tp * 2.20) * (d.glbRig ? 2.30 : d.scale));
      r.windRingMat.opacity = clamp((1 - alt / (maxWindAlt + 4)) * (1 - tp) * 0.30, 0, 0.30);
    } else if (alt < maxWindAlt && d.state !== 'soar' && d.state !== 'prowl' && d.state !== 'bite' && d.state !== 'claw_swipe' && d.state !== 'tail_sweep') {
      r.windRing.visible = true;
      r.windRing.position.set(d.pos.x, gy + 0.10, d.pos.z);
      const wp = ((d.flapPh / (Math.PI * 2)) % 1 + 1) % 1;
      const ringScale = (0.65 + wp * 1.55) * (d.glbRig ? 2.15 : d.scale);
      r.windRing.scale.setScalar(ringScale);
      r.windRingMat.opacity = clamp((1 - alt / maxWindAlt) * (1 - wp) * 0.26, 0, 0.26);
    } else {
      r.windRing.visible = false;
    }
  }

  // Steer by easing angular velocity, not by snapping to a new heading on
  // mode changes. A wrapped error keeps turns short across the +/- PI seam.
  function steerDragon(d, error, response, limit, dt) {
    const desired = clamp(error * response, -limit, limit);
    d.steeringRate = damp(d.steeringRate, desired, 12, dt);
    d.yaw += d.steeringRate * dt;
  }

  // Finish the last step before planting for a roar or launch. Decaying
  // velocity without moving the root made the dragon stop in a single frame.
  function brakeStride(d, bio, dt) {
    d.vel.y = 0;
    d.vel.multiplyScalar(Math.exp(-8 * dt));
    const x = d.pos.x + d.vel.x * dt, z = d.pos.z + d.vel.z * dt;
    if (d.vel.lengthSq() < 0.0025 || !isWalkableGround(x, z, 9.5, 0.45)) {
      d.vel.set(0, 0, 0);
      return;
    }
    d.walkPhase += d.vel.length() * dt / bio.strideM * Math.PI * 2;
    d.pos.x = x;
    d.pos.z = z;
  }

  let dragonTime = 0;
  function updateDragons(dt, t, night = 0) {
    const safeDt = clamp(dt || 0, 0, 0.1);
    // G.time keeps running in menus and hit stop. Freeze the *whole* pose,
    // including the head, membrane, tongue, particles and trail history.
    if (!safeDt) return;
    dragonTime += safeDt;
    const time = dragonTime;
    const safeNight = Number.isFinite(night) ? clamp(night, 0, 1) : 0;
    const burstChance = (rate) => Math.random() < (1 - Math.exp(-rate * safeDt));

    for (const d of dragons) {
      const bio = getDragonBioCfg(d.variant);

      // Dramatic Colossal Death / Purification (Zero Toy Spin-Shrink!)
      if (d.dying > 0) {
        d.dying = Math.max(0, d.dying - safeDt);
        d.stateT += safeDt;
        const dyingProgress = clamp(1 - d.dying / 3.4, 0, 1);
        d.dyingProgress = dyingProgress;
        d.hitT = Math.max(0, d.hitT - safeDt);
        d.hurt = clamp(d.hitT / 0.16, 0, 1);
        d.vel.multiplyScalar(Math.exp(-2.8 * safeDt));
        d.pos.addScaledVector(d.vel, safeDt);

        const isCel = d.variant === 'celestial';
        if (isCel) {
          // Velkhana: graceful skyward purification ascension & icy-white crystal dissolution!
          d.pos.y += safeDt * lerp(1.6, 3.2, dyingProgress);
          d.pitch = damp(d.pitch, -0.26, 2.2, safeDt);
          d.roll = damp(d.roll, 0, 2.6, safeDt);
          if (burstChance(45)) {
            burst(
              d.pos.x + rand(-7.5, 7.5),
              d.pos.y + rand(-2.5, 4.5),
              d.pos.z + rand(-7.5, 7.5),
              10,
              Math.random() < 0.55 ? 0xf2ffff : 0x62ecff,
              7.5,
              4.2
            );
          }
        } else {
          // Hỏa Long: heavy blazing volcanic ember collapse!
          const gy = Math.max(groundY(d.pos.x, d.pos.z), WATER_Y);
          d.pos.y = damp(d.pos.y, gy + 0.4, 1.7, safeDt);
          d.pitch = damp(d.pitch, 0.22, 2.2, safeDt);
          d.roll = damp(d.roll, 0, 2.4, safeDt);
          if (burstChance(52)) {
            burst(
              d.pos.x + rand(-8.0, 8.0),
              d.pos.y + rand(0.2, 4.5),
              d.pos.z + rand(-8.0, 8.0),
              12,
              Math.random() < 0.55 ? 0xff5a1f : 0xffdf68,
              9.5,
              3.4
            );
          }
        }

        d.curFlapFreq = damp(d.curFlapFreq, 0.9, 3.5, safeDt);
        d.flapPh += safeDt * d.curFlapFreq;
        d.tailPh += safeDt * 1.4;
        d.neckPh += safeDt * 1.2;
        d.flapAmp = damp(d.flapAmp, 0.15, 3.0, safeDt);
        d.jawOpen = damp(d.jawOpen, 0.52 * (1 - dyingProgress), 5.0, safeDt);
        d.yawRate = damp(d.yawRate, 0, 4.0, safeDt);
        d.curSpeed = damp(d.curSpeed, d.vel.length(), 5.0, safeDt);
        d.walkBlend = damp(d.walkBlend, 0, 6.0, safeDt);
        d.roarIntensity = damp(d.roarIntensity, 0, 6.0, safeDt);
        d.biteProgress = 0;
        d.snarlIntensity = damp(d.snarlIntensity, 0, 6.0, safeDt);
        d.slopePitch = damp(d.slopePitch, 0, 5.0, safeDt);
        d.slopeRoll = damp(d.slopeRoll, 0, 5.0, safeDt);

        d.root.position.copy(d.pos);
        d.root.rotation.set(d.pitch, d.yaw, d.roll, 'YXZ');
        d.root.scale.setScalar(d.scale * lerp(1.0, 0.92, dyingProgress));
        d.root.updateMatrixWorld(true);

        if (d.glbRig) {
          d.glbRig.setVisible(d.root.visible);
          if (d.root.visible) {
            d.glbRig.update({
              mode: 'dead',
              stateT: d.stateT,
              glideWeight: 0,
              flapPh: d.flapPh,
              flapAmp: d.flapAmp,
              tailPh: d.tailPh,
              neckPh: d.neckPh,
              breathIntensity: 0,
              windupProgress: 0,
              jawOpen: d.jawOpen,
              aimYawOffset: 0,
              aimPitchOffset: isCel ? 0.25 : -0.20,
              turnRate: 0,
              hitFlash: d.hitT / 0.16,
              dyingProgress,
              speed: d.curSpeed,
              pos: d.pos,
              night: safeNight,
              walkPhase: d.walkPhase,
              walkBlend: 0,
              roarIntensity: 0,
              biteProgress: 0,
              swipeProgress: 0,
              swipeSide: 1,
              sweepProgress: 0,
              sweepSide: 1,
              snarlIntensity: 0,
              slopePitch: 0,
              slopeRoll: 0
            }, safeDt, time);
          }
        } else {
          animateLegacyDragonRig(d, safeDt);
        }
        hideDragonBreathFX(d);
        d.rig.windRing.visible = false;

        if (d.dying <= 0) {
          burst(d.pos.x, d.pos.y + 1.5, d.pos.z, 110, isCel ? 0xe8ffff : 0xff5a1f, 18, 4.6);
          burst(d.pos.x, d.pos.y + 2.0, d.pos.z, 75, isCel ? 0x62ecff : 0xffe478, 15, 3.8);
          d.active = false;
          d.root.visible = false;
          if (d.glbRig && typeof d.glbRig.setVisible === 'function') d.glbRig.setVisible(false);
          d.respawnT = 75.0;
        }
        continue;
      }

      if (!d.active) {
        d.respawnT -= safeDt;
        if (d.glbRig && typeof d.glbRig.setVisible === 'function') d.glbRig.setVisible(false);
        hideDragonBreathFX(d);
        d.rig.windRing.visible = false;
        if (d.respawnT <= 0) respawnDragon(d, false);
        continue;
      }

      d.stateT += safeDt;
      d.hitT = Math.max(0, d.hitT - safeDt);
      d.hurt = clamp(d.hitT / 0.16, 0, 1);
      d.dyingProgress = 0;
      if (d.bossEngagedT > 0) d.bossEngagedT = Math.max(0, d.bossEngagedT - safeDt);

      const isCel = d.variant === 'celestial';
      const prevYaw = d.yaw;
      const dxP = P.pos.x - d.pos.x;
      const dzP = P.pos.z - d.pos.z;
      const distP = Math.hypot(dxP, dzP) || 0.001;
      const angToP = Math.atan2(dxP, dzP);
      const distHomeP = Math.hypot(P.pos.x - d.cfg.homeX, P.pos.z - d.cfg.homeZ);
      const outsideSanctuary = Math.hypot(P.pos.x, P.pos.z) > 22;

      // Lazy on-demand dragon GLB download once player starts game and approaches dragon territory
      if (G && G.run && !d.glbRig && outsideSanctuary && dragonMgr && typeof dragonMgr.ensureLoaded === 'function') {
        if (distP < 160 || distHomeP < d.cfg.orbitR + 65) {
          dragonMgr.ensureLoaded(d.variant);
        }
      }

      let targetPitch = 0;
      let targetRoll = 0;
      let targetGlide = 0;
      let targetFlapFreq = 3.0;
      let targetFlapAmp = 0.9;
      let targetTailFreq = 3.2;
      let targetNeckFreq = 2.0;
      // Relax the lips together briefly between breaths instead of holding
      // a permanent gape. The integrated neck phase survives mode changes.
      const pant = sampleDragonPant(d.neckPh, d.variant);
      let targetJawOpen = 0.16 * pant;
      let targetJawRate = 10.0;
      let targetAimYaw = 0;
      let targetAimPitch = 0;
      let targetWalkBlend = 0;
      let targetTurnStride = 0;
      let targetRoarIntensity = 0;
      let targetSnarlIntensity = 0;
      let hasBreathDir = false;
      let useTerrainSlope = false;

      if (d.state === 'soar') {
        // Sweeping figure-8 / thermal sky orbit with true velocity steering & aerodynamic banking
        const orbitRate = 0.22;
        d.orbitT += orbitRate * safeDt;
        d.orbitAngle = d.orbitT;
        const uAhead = d.orbitT + 0.14;
        evalDragonOrbit(d.cfg, uAhead, _vA);

        _vToTgt.subVectors(_vA, d.pos);
        const distTgt = _vToTgt.length() || 0.001;
        const cruiseSpd = clamp(distTgt * 1.85, 11.5, 22.5);
        const desiredVx = (_vToTgt.x / distTgt) * cruiseSpd;
        const desiredVz = (_vToTgt.z / distTgt) * cruiseSpd;
        const desiredVy = clamp((_vA.y - d.pos.y) * 1.35, -9.5, 9.5);

        d.vel.x = damp(d.vel.x, desiredVx, 2.3, safeDt);
        d.vel.y = damp(d.vel.y, desiredVy, 2.1, safeDt);
        d.vel.z = damp(d.vel.z, desiredVz, 2.3, safeDt);
        d.pos.addScaledVector(d.vel, safeDt);

        // Soft terrain clearance cushion (never hard clamp snap)
        const minSoarY = Math.max(groundY(d.pos.x, d.pos.z), WATER_Y) + 12.0;
        if (d.pos.y < minSoarY) {
          d.pos.y = damp(d.pos.y, minSoarY, 4.5, safeDt);
          d.vel.y = Math.max(d.vel.y, 2.2);
        }

        const horizSpd = Math.hypot(d.vel.x, d.vel.z);
        if (horizSpd > 0.5) {
          const desiredYaw = Math.atan2(d.vel.x, d.vel.z);
          steerDragon(d, angDiff(d.yaw, desiredYaw), 3.4, 1.65, safeDt);
        }
        targetPitch = clamp(-Math.atan2(d.vel.y, Math.max(6.0, horizSpd)) * 0.72, -0.36, 0.36);

        // Continuous smooth thermal glideWeight: wings open wide on downward thermals, beat powerfully on climbs
        const thermalSignal = Math.sin(d.orbitT * 1.35) * 0.6 + (-d.vel.y / 12) * 0.4;
        targetGlide = smoothstep(0.15, 0.72, thermalSignal);
        targetFlapFreq = lerp(2.85, 0.78, d.glideWeight);
        targetFlapAmp = lerp(0.95, 0.16, d.glideWeight);
        targetTailFreq = lerp(3.1, 2.1, d.glideWeight);
        targetNeckFreq = 1.9;
        targetAimYaw = clamp(d.yawRate * 0.42, -0.35, 0.35);
        targetAimPitch = clamp(d.vel.y * 0.03, -0.22, 0.22);

        // Occasional majestic mid-air sky roar (~1.6s every 12-18s) with frost mist / ember puffs!
        d.nextSkyRoarT -= safeDt;
        if (d.nextSkyRoarT <= 0 && d.skyRoarT <= 0) {
          d.skyRoarT = 1.62;
          d.nextSkyRoarT = rand(12, 18);
          playDragonSfx('roar', distP, d.variant);
        }
        if (d.skyRoarT > 0) {
          d.skyRoarT = Math.max(0, d.skyRoarT - safeDt);
          const skyP = 1 - d.skyRoarT / 1.62;
          const skyCurve = Math.sin(clamp(skyP, 0, 1) * Math.PI);
          targetJawOpen = lerp(0.10, 0.88, skyCurve);
          targetRoarIntensity = 0.70 * skyCurve;
          targetSnarlIntensity = 0.60 * skyCurve;
          targetAimPitch = 0.20 * skyCurve;
          if (skyCurve > 0.35 && burstChance(32)) {
            sampleDragonMouthPos(d, _vMouth);
            burst(_vMouth.x, _vMouth.y, _vMouth.z, 4, isCel ? 0xc4f7ff : 0xff7c26, 6.5, 1.8);
          }
        }

        // Engage when Kaito leaves Sanctuary and approaches colossal dragon territory
        if (G.run && !P.dead && outsideSanctuary && ((distHomeP < d.cfg.orbitR + 22 && distP < 78) || distP < 52)) {
          const playerGy = Math.max(groundY(P.pos.x, P.pos.z), WATER_Y);
          const playerNearGround = P.pos.y < playerGy + 5.5;
          const landSpot = playerNearGround ? findClearGroundNear(P.pos.x, P.pos.z, 13, 26) : null;
          d.state = 'swoop';
          d.stateT = 0;
          d.swoopStartPos.copy(d.pos);
          d.swoopDur = clamp(distP / 16.0, 1.9, 3.0);
          d.swoopHitDone = false;
          d.bossEngagedT = 16.0;
          d.prowlEngaged = true;
          d.skyRoarT = 0;
          if (landSpot && (d.cycleCount % 2 === 0 || Math.random() < 0.55)) {
            d.swoopToLand = true;
            d.landTargetPos.set(landSpot.x, landSpot.y, landSpot.z);
          } else {
            d.swoopToLand = false;
          }
          if (!d.roared) {
            d.roared = true;
            addShake(0.48);
            toast(d.name + ' APPEARS!');
            logMsg(d.name + ' (' + d.title + ') spotted you and dives down!');
          }
        } else {
          // Wild living ecosystem: even unengaged dragons occasionally swoop down to an open meadow, prowl, roar, & take flight!
          d.soarWanderT += safeDt;
          if (d.soarWanderT >= d.nextScenicLandT) {
            d.soarWanderT = 0;
            d.nextScenicLandT = rand(16, 24);
            const meadow = findClearGroundNear(d.cfg.homeX, d.cfg.homeZ, 12, d.cfg.orbitR * 0.85);
            if (meadow) {
              const distSpot = Math.hypot(meadow.x - d.pos.x, meadow.z - d.pos.z);
              d.prowlEngaged = false;
              d.skyRoarT = 0;
              if (distSpot < 22 && d.pos.y - meadow.y < 18) {
                enterDragonLandFlare(d, meadow, false);
              } else {
                d.state = 'swoop';
                d.stateT = 0;
                d.swoopStartPos.copy(d.pos);
                d.swoopDur = clamp(distSpot / 17.5, 1.8, 3.2);
                d.swoopHitDone = false;
                d.swoopToLand = true;
                d.landTargetPos.set(meadow.x, meadow.y, meadow.z);
              }
            }
          }
        }
      } else if (d.state === 'swoop') {
        // Curved parabolic swoop-dive + majestic pull-up flare into hover OR land_flare!
        if (d.prowlEngaged) {
          d.bossEngagedT = Math.max(d.bossEngagedT, 10.0);
        } else if (G.run && !P.dead && outsideSanctuary && distP < 52) {
          d.prowlEngaged = true;
          d.bossEngagedT = 14.0;
        }
        const p = clamp(d.stateT / Math.max(1.2, d.swoopDur), 0, 1);
        const ease = smoothstep(0, 1, p);

        let goalX, goalY, goalZ;
        if (d.swoopToLand) {
          goalX = d.landTargetPos.x;
          goalZ = d.landTargetPos.z;
          const goalGy = Math.max(groundY(goalX, goalZ), WATER_Y);
          goalY = goalGy + 9.0;
        } else {
          const standOff = 16.0;
          const invDist = 1 / distP;
          goalX = P.pos.x - dxP * invDist * standOff;
          goalZ = P.pos.z - dzP * invDist * standOff;
          const goalGy = Math.max(groundY(goalX, goalZ), WATER_Y);
          goalY = Math.max(goalGy + 10.5, P.pos.y > goalGy + 4.0 ? P.pos.y + 2.5 : goalGy + 10.5);
        }

        const curveX = lerp(d.swoopStartPos.x, goalX, ease);
        const curveZ = lerp(d.swoopStartPos.z, goalZ, ease);
        const arcDip = Math.sin(p * Math.PI) * clamp((d.swoopStartPos.y - goalY) * 0.26, 1.0, 4.8);
        const localGy = Math.max(groundY(curveX, curveZ), WATER_Y);
        const curveY = Math.max(lerp(d.swoopStartPos.y, goalY, ease) - arcDip * (1 - p * 0.45), localGy + 6.8);

        // Smoothstep deceleration approaching flare point
        const maxSpd = lerp(23.0, 5.8, smoothstep(0.58, 1.0, p));
        const steerK = lerp(3.2, 5.0, p);
        const desiredVx = clamp((curveX - d.pos.x) * 3.0, -maxSpd, maxSpd);
        const desiredVy = clamp((curveY - d.pos.y) * 2.8, -16.0, 12.0);
        const desiredVz = clamp((curveZ - d.pos.z) * 3.0, -maxSpd, maxSpd);

        d.vel.x = damp(d.vel.x, desiredVx, steerK, safeDt);
        d.vel.y = damp(d.vel.y, desiredVy, steerK, safeDt);
        d.vel.z = damp(d.vel.z, desiredVz, steerK, safeDt);
        d.pos.addScaledVector(d.vel, safeDt);

        // Soft terrain cushion
        const curGy = Math.max(groundY(d.pos.x, d.pos.z), WATER_Y);
        const softFloor = curGy + 6.0;
        if (d.pos.y < softFloor) {
          d.vel.y = Math.max(d.vel.y, (softFloor - d.pos.y) * 4.0);
          d.pos.y = damp(d.pos.y, softFloor, 7.5, safeDt);
        }

        const lookAng = d.prowlEngaged ? angToP : Math.atan2(goalX - d.pos.x, goalZ - d.pos.z);
        const turnDelta = angDiff(d.yaw, lookAng);
        steerDragon(d, turnDelta, 4.4, 2.25, safeDt);

        const horizSpd = Math.hypot(d.vel.x, d.vel.z);
        const divePitch = clamp(-Math.atan2(d.vel.y, Math.max(5.5, horizSpd)) * 0.68, -0.34, 0.42);
        const flareW = smoothstep(0.56, 0.96, p);
        targetPitch = lerp(divePitch, -0.24, flareW);

        // Swept dive glide transitioning smoothly into power flare beats
        targetGlide = smoothstep(0.08, 0.32, p) * (1 - smoothstep(0.58, 0.90, p)) * 0.84;
        targetFlapFreq = lerp(2.4, 4.4, flareW);
        targetFlapAmp = lerp(0.40, 1.05, flareW);
        targetTailFreq = 3.4;
        targetJawOpen = 0.48 * smoothstep(0.15, 0.60, p);
        targetSnarlIntensity = d.prowlEngaged ? 0.45 * smoothstep(0.2, 0.7, p) : 0;
        targetAimYaw = clamp(turnDelta, -0.5, 0.5);
        targetAimPitch = d.prowlEngaged ? clamp(Math.atan2(P.pos.y - d.pos.y, distP), -0.45, 0.25) : -0.18;

        // Swoop graze bite if right on top of player
        if (d.prowlEngaged && !d.swoopHitDone && !P.dead && distP < 5.6 && Math.abs(d.pos.y - P.pos.y) < 6.0) {
          d.swoopHitDone = true;
          hurtPlayer(d.cfg.biteDmg);
          burst(P.pos.x, P.pos.y + 1.2, P.pos.z, 26, d.cfg.colorHex, 8.5, 2.5);
        }

        const remDist = Math.hypot(goalX - d.pos.x, goalY - d.pos.y, goalZ - d.pos.z);
        if (p >= 1.0 || (p > 0.68 && remDist < 4.8)) {
          if (d.swoopToLand) {
            enterDragonLandFlare(d, { x: goalX, y: Math.max(groundY(goalX, goalZ), WATER_Y), z: goalZ }, d.prowlEngaged);
          } else {
            d.state = 'hover';
            d.stateT = 0;
            addShake(0.36);
            burst(d.pos.x, groundY(d.pos.x, d.pos.z) + 0.35, d.pos.z, 34, d.cfg.colorHex, 10.5, 1.8);
          }
        }
      } else if (d.state === 'land_flare') {
        // Cubic Hermite approach: inherit the incoming velocity, then reach
        // the landing spot at rest, rather than switching to a fast ease-out.
        useTerrainSlope = true;
        if (d.prowlEngaged) d.bossEngagedT = Math.max(d.bossEngagedT, 10.0);
        const dur = Math.max(0.75, d.landDur || 1.15);
        const p = clamp(d.stateT / dur, 0, 1);
        const ease = smoothstep(0, 1, p);
        const momentum = dur * p * (1 - p) ** 2;
        const tx = d.landTargetPos.x;
        const tz = d.landTargetPos.z;
        const targetGy = Math.max(groundY(tx, tz), WATER_Y);
        const prevX = d.pos.x, prevY = d.pos.y, prevZ = d.pos.z;

        const nextX = lerp(d.landStartPos.x, tx, ease) + d.landStartVel.x * momentum;
        const nextZ = lerp(d.landStartPos.z, tz, ease) + d.landStartVel.z * momentum;
        const localGy = Math.max(groundY(nextX, nextZ), WATER_Y);
        const nextY = Math.max(localGy, lerp(d.landStartPos.y, targetGy, ease) + d.landStartVel.y * momentum);
        d.pos.set(nextX, nextY, nextZ);

        if (safeDt > 0.0005) {
          d.vel.set((d.pos.x - prevX) / safeDt, (d.pos.y - prevY) / safeDt, (d.pos.z - prevZ) / safeDt);
        }

        const faceAng = (d.prowlEngaged && !P.dead) ? angToP : d.yaw;
        const turnDelta = angDiff(d.yaw, faceAng);
        steerDragon(d, turnDelta, 4.0, 2.0, safeDt);

        const sl = sampleTerrainSlope(d.pos.x, d.pos.z, d.yaw, bio.wheelbaseZ, bio.trackX);
        d.slopePitch = damp(d.slopePitch, sl.pitch, 6.0, safeDt);
        d.slopeRoll = damp(d.slopeRoll, sl.roll, 6.0, safeDt);

        targetPitch = lerp(-0.24, d.slopePitch, smoothstep(0.30, 0.76, p));
        targetRoll = lerp(0, d.slopeRoll, smoothstep(0.30, 0.76, p));
        targetGlide = 0;
        targetFlapFreq = lerp(5.1, 2.0, p);
        targetFlapAmp = lerp(1.12, 0.34, p);
        targetTailFreq = 3.2;
        targetNeckFreq = 2.4;
        targetJawOpen = 0.24 + (1 - p) * 0.28;
        targetSnarlIntensity = d.prowlEngaged ? 0.45 : 0.15;
        targetAimYaw = clamp(turnDelta, -0.5, 0.5);
        targetAimPitch = lerp(-0.22, 0.06, p);

        if (d.pos.y - localGy < 6.5 && burstChance(44)) {
          burst(d.pos.x + rand(-4.0, 4.0), localGy + 0.16, d.pos.z + rand(-4.0, 4.0), 4, isCel ? 0xd8f8ff : 0xffb474, 6.0, 1.0);
        }

        // Touchdown!
        if (p >= 1.0) {
          d.pos.y = localGy;
          d.vel.set(0, 0, 0);
          if (!d.landTouchdownDone) {
            d.landTouchdownDone = true;
            const landShake = clamp((1 - distP / 88) * 0.48, 0.12, 0.48);
            addShake(d.prowlEngaged ? 0.48 : landShake);
            burst(d.pos.x, localGy + 0.25, d.pos.z, 34, isCel ? 0xb8f4ff : 0xff7824, 11.5, 1.9);
            spawnRadialDustRing(d.pos.x, localGy, d.pos.z, 4.8, 6, isCel ? 0xb8f4ff : 0xff7824, isCel ? 0xe8f9ff : 0xc4a488);
            playDragonSfx('land', distP, d.variant);
          }
          const doRoar = !d.hasLandedOnce || Math.random() < 0.65;
          d.hasLandedOnce = true;
          if (doRoar) {
            enterDragonRoar(d, 'prowl');
          } else {
            enterDragonProwl(d, d.prowlEngaged);
          }
        }
      } else if (d.state === 'prowl') {
        // Living Quadruped Ground Walking & Stalking on all 4 legs!
        useTerrainSlope = true;
        if (d.prowlEngaged) d.bossEngagedT = Math.max(d.bossEngagedT, 8.0);
        const gy = Math.max(groundY(d.pos.x, d.pos.z), WATER_Y);
        const sl = sampleTerrainSlope(d.pos.x, d.pos.z, d.yaw, bio.wheelbaseZ, bio.trackX);
        d.slopePitch = damp(d.slopePitch, sl.pitch, 6.0, safeDt);
        d.slopeRoll = damp(d.slopeRoll, sl.roll, 6.0, safeDt);

        // If unengaged and Kaito approaches nearby outside Sanctuary, aggro with a territorial roar!
        if (!d.prowlEngaged && G.run && !P.dead && outsideSanctuary && distP < 48) {
          d.prowlEngaged = true;
          d.bossEngagedT = 14.0;
          enterDragonRoar(d, 'prowl');
        } else if (d.prowlEngaged && !P.dead && P.pos.y > gy + 12.0) {
          // Kaito took to the skies — launch into pursuit!
          enterDragonTakeoff(d, 'hover');
        } else {
          // Determine desired prowl heading
          let desiredYaw = d.yaw;
          if (d.prowlEngaged && !P.dead && distP < 95) {
            // Menacing predatory arc around Kaito at 15-23m standoff
            const standoff = d.variant === 'crimson' ? 19.5 : 17.5;
            const radialErr = clamp((distP - standoff) / 14.0, -0.85, 0.85);
            const toPX = dxP / distP;
            const toPZ = dzP / distP;
            const tanX = -toPZ * d.prowlStrafeDir;
            const tanZ = toPX * d.prowlStrafeDir;
            const steerX = tanX * 0.78 + toPX * radialErr * 0.65;
            const steerZ = tanZ * 0.78 + toPZ * radialErr * 0.65;
            desiredYaw = Math.atan2(steerX, steerZ);
          } else {
            // Wild scenic meadow patrol between clear open waypoints
            d.prowlEngaged = false;
            const dtx = d.prowlTarget.x - d.pos.x;
            const dtz = d.prowlTarget.z - d.pos.z;
            const distWP = Math.hypot(dtx, dtz);
            if (distWP < 5.5 || !isWalkableGround(d.prowlTarget.x, d.prowlTarget.z, 10.0, 0.40)) {
              const nextSpot = findClearGroundNear(d.cfg.homeX, d.cfg.homeZ, 12, d.cfg.orbitR * 0.85, d.yaw);
              if (nextSpot) d.prowlTarget.set(nextSpot.x, nextSpot.y, nextSpot.z);
              else desiredYaw = d.yaw + 0.65;
            }
            const ndx = d.prowlTarget.x - d.pos.x;
            const ndz = d.prowlTarget.z - d.pos.z;
            if (Math.hypot(ndx, ndz) > 1.0) desiredYaw = Math.atan2(ndx, ndz);
          }

          // Obstacle, village, city, water & cliff lookahead (+9m) with smooth steering avoidance
          let steerYaw = desiredYaw;
          let foundPath = false;
          const probeOffsets = [0, 0.28, -0.28, 0.55, -0.55, 1.10, -1.10, 1.65, -1.65, 2.25, -2.25];
          for (let i = 0; i < probeOffsets.length; i++) {
            const candYaw = desiredYaw + probeOffsets[i];
            const px = d.pos.x + Math.sin(candYaw) * 9.0;
            const pz = d.pos.z + Math.cos(candYaw) * 9.0;
            const mx = d.pos.x + Math.sin(candYaw) * 4.5;
            const mz = d.pos.z + Math.cos(candYaw) * 4.5;
            if (isWalkableGround(px, pz, 10.5, 0.42) && isWalkableGround(mx, mz, 9.5, 0.42)
              && isWalkableGround(d.pos.x + Math.sin(candYaw), d.pos.z + Math.cos(candYaw), 9.5, 0.45)) {
              steerYaw = candYaw;
              foundPath = true;
              break;
            }
          }

          if (!foundPath) {
            // Cornered by obstacles/water/cliffs -> launch majestically back into the sky!
            enterDragonTakeoff(d, (d.prowlEngaged && !P.dead && distP < 90) ? 'hover' : 'soar');
          } else {
            // Colossal turn rate cap (<= 1.25 rad/s) so body curves smoothly instead of spinning in place!
            steerDragon(d, angDiff(d.yaw, steerYaw), 4.8, 1.25, safeDt);

            const align = clamp(Math.cos(angDiff(d.yaw, steerYaw)), 0.15, 1.0);
            const clearAhead = isWalkableGround(d.pos.x + Math.sin(d.yaw) * 1.3,
              d.pos.z + Math.cos(d.yaw) * 1.3, 9.5, 0.45);
            const tgtWalkSpd = clearAhead ? bio.walkSpeed * align : 0;
            // Heading is already eased. Damping X/Z again makes the paws skid
            // sideways through every bend; accelerate along the new tangent.
            const walkSpeed = damp(Math.hypot(d.vel.x, d.vel.z), tgtWalkSpd, 4.8, safeDt);
            d.vel.set(Math.sin(d.yaw) * walkSpeed, 0, Math.cos(d.yaw) * walkSpeed);

            const prevPosX = d.pos.x;
            const prevPosZ = d.pos.z;
            const nextX = prevPosX + d.vel.x * safeDt;
            const nextZ = prevPosZ + d.vel.z * safeDt;
            if (isWalkableGround(nextX, nextZ, 9.5, 0.45)) {
              d.pos.x = nextX;
              d.pos.z = nextZ;
            } else {
              // Keep turning toward the clear heading. Flipping strafe every
              // blocked frame cancels the turn and freezes the feet in place.
              d.vel.multiplyScalar(Math.exp(-14 * safeDt));
            }

            const newGy = Math.max(groundY(d.pos.x, d.pos.z), WATER_Y);
            d.pos.y = damp(d.pos.y, newGy, 12.0, safeDt);

            const actualStepDist = Math.hypot(d.pos.x - prevPosX, d.pos.z - prevPosZ);
            // During a pivot the shoulders and hips still travel an arc even
            // when the center of the body is stationary.
            const arc = angDiff(prevYaw, d.yaw) * bio.wheelbaseZ * 0.5;
            const strideDist = Math.hypot(actualStepDist, arc);
            targetWalkBlend = clamp(strideDist / (safeDt * 2.2), 0, 1);
            targetTurnStride = strideDist > 1e-6 ? arc / strideDist : 0;
            d.walkPhase += (strideDist / bio.strideM) * Math.PI * 2;

            targetPitch = d.slopePitch;
            targetRoll = d.slopeRoll;
            targetGlide = 0;
            targetFlapFreq = 1.25;
            targetFlapAmp = 0.20;
            targetTailFreq = 2.4;
            targetNeckFreq = 1.85;
            targetJawOpen = 0.26 * pant + (isCel && d.prowlEngaged ? 0.06 : 0);
            targetSnarlIntensity = d.prowlEngaged ? clamp(1 - distP / 38, 0.18, 0.65) : 0.06;
            targetAimYaw = d.prowlEngaged ? clamp(angDiff(d.yaw, angToP), -0.60, 0.60) : clamp(d.yawRate * 0.35, -0.35, 0.35);
            targetAimPitch = d.prowlEngaged ? clamp(Math.atan2((P.pos.y + 1.0) - (d.pos.y + 3.6), Math.max(4, distP)), -0.32, 0.25) : 0.04;

            // Combat & behavioral transitions during prowl
            const pAngDiff = angDiff(d.yaw, angToP);
            const absPAng = Math.abs(pAngDiff);
            if (
              d.prowlEngaged && !P.dead && d.stateT > 1.05 &&
              Math.abs(P.pos.y - d.pos.y) < 5.5 &&
              distP < 13.0 && absPAng > 1.25
            ) {
              // Kaito flanked or circled behind — sweeping tail whip!
              enterDragonTailSweep(d, pAngDiff >= 0 ? 1 : -1);
            } else if (
              d.prowlEngaged && !P.dead && d.stateT > 1.05 &&
              Math.abs(P.pos.y - d.pos.y) < 5.5 &&
              distP < 13.5 && absPAng < 0.95
            ) {
              // Alternate close-quarters fang lunge & diagonal claw swipe!
              if (distP < 12.5 && absPAng < 0.75 && d.nextCloseAttack !== 'claw_swipe') {
                d.nextCloseAttack = 'claw_swipe';
                enterDragonBite(d);
              } else {
                d.nextCloseAttack = 'bite';
                enterDragonClawSwipe(d);
              }
            } else if (!d.prowlMidActionDone && d.stateT >= 3.2) {
              d.prowlMidActionDone = true;
              if (d.prowlEngaged && !P.dead && distP >= 12.5 && distP < 44 && Math.random() < 0.42) {
                enterDragonTakeoff(d, 'windup');
              } else {
                enterDragonRoar(d, 'prowl');
              }
            } else if (d.stateT >= d.prowlDur) {
              enterDragonTakeoff(d, (d.prowlEngaged && !P.dead && distP < 90) ? 'hover' : 'soar');
            }
          }
        }
      } else if (d.state === 'roar') {
        // 1.85s Signature Jaw-Wide Dragon Bellow!
        useTerrainSlope = true;
        if (d.prowlEngaged) d.bossEngagedT = Math.max(d.bossEngagedT, 10.0);
        brakeStride(d, bio, safeDt);
        const gy = Math.max(groundY(d.pos.x, d.pos.z), WATER_Y);
        d.pos.y = damp(d.pos.y, gy, 10.0, safeDt);

        if (d.prowlEngaged && !P.dead) {
          steerDragon(d, angDiff(d.yaw, angToP), 4.0, 0.95, safeDt);
        }

        const sl = sampleTerrainSlope(d.pos.x, d.pos.z, d.yaw, bio.wheelbaseZ, bio.trackX);
        d.slopePitch = damp(d.slopePitch, sl.pitch, 6.0, safeDt);
        d.slopeRoll = damp(d.slopeRoll, sl.roll, 6.0, safeDt);

        // Bell curve peaking strongly across 0.25..1.45s
        const roarCurve = smoothstep(0.06, 0.28, d.stateT) * (1 - smoothstep(1.40, 1.82, d.stateT));
        targetRoarIntensity = roarCurve;
        targetSnarlIntensity = clamp(roarCurve * 1.15, 0, 1);
        targetWalkBlend = 0;
        targetPitch = d.slopePitch;
        targetRoll = d.slopeRoll;
        targetGlide = 0;
        targetFlapFreq = 1.9 + roarCurve * 1.5;
        targetFlapAmp = 0.35 + roarCurve * 0.48;
        targetTailFreq = 2.8 + roarCurve * 1.1;
        targetNeckFreq = 2.8;
        targetJawOpen = clamp(0.16 + roarCurve * 0.84, 0, 1);
        targetJawRate = 14.0;
        targetAimYaw = d.prowlEngaged ? clamp(angDiff(d.yaw, angToP), -0.45, 0.45) : 0;
        targetAimPitch = 0.32 * roarCurve;

        // Peak shockwave jet & roar audio at 0.45s!
        if (!d.roarBurstDone && d.stateT >= 0.45) {
          d.roarBurstDone = true;
          sampleDragonMouthPos(d, _vMouth);
          const jetSteps = [1.8, 4.4, 7.2, 10.2];
          for (let i = 0; i < jetSteps.length; i++) {
            _vA.copy(_vMouth).addScaledVector(_vMouthDir, jetSteps[i]);
            burst(_vA.x, _vA.y, _vA.z, 10, i % 2 === 0 ? (isCel ? 0xbef8ff : 0xff7824) : (isCel ? 0x62ecff : 0xffd25a), 9.5, 2.2);
          }
          spawnRadialDustRing(d.pos.x, gy, d.pos.z, 5.6, 8, isCel ? 0xb8f4ff : 0xff7824, isCel ? 0xe8f9ff : 0xc4a488);
          addShake(d.prowlEngaged ? 0.65 : clamp((1 - distP / 95) * 0.65, 0.14, 0.65));
          playDragonSfx('roar', distP, d.variant);
          if (d.prowlEngaged && !d.roared) {
            d.roared = true;
            toast(d.name + ' SHAKES THE HEAVENS!');
          }
        }
        if (d.stateT >= 0.32 && d.stateT <= 1.38 && burstChance(40)) {
          sampleDragonMouthPos(d, _vMouth);
          burst(_vMouth.x, _vMouth.y, _vMouth.z, 5, isCel ? 0xbef8ff : 0xff7422, 8.0, 2.0);
        }

        if (d.stateT >= 1.85) {
          const next = d.roarNextState || 'prowl';
          if (next === 'takeoff') {
            enterDragonTakeoff(d, (d.prowlEngaged && !P.dead && distP < 90) ? 'hover' : 'soar');
          } else if (next === 'windup') {
            enterDragonTakeoff(d, 'windup');
          } else {
            enterDragonProwl(d, d.prowlEngaged, rand(4.0, 5.8));
            d.prowlMidActionDone = true; // Walk cleanly then take off (no infinite roar loops)
          }
        }
      } else if (d.state === 'bite') {
        // 1.25s Snapping Fang Lunge!
        useTerrainSlope = true;
        d.bossEngagedT = Math.max(d.bossEngagedT, 10.0);
        const bp = clamp(d.stateT / 1.25, 0, 1);
        d.biteProgress = bp;
        const gy = Math.max(groundY(d.pos.x, d.pos.z), WATER_Y);

        const sl = sampleTerrainSlope(d.pos.x, d.pos.z, d.yaw, bio.wheelbaseZ, bio.trackX);
        d.slopePitch = damp(d.slopePitch, sl.pitch, 6.0, safeDt);
        d.slopeRoll = damp(d.slopeRoll, sl.roll, 6.0, safeDt);

        const coilEnv = smoothstep(0.0, 0.16, bp) * (1 - smoothstep(0.32, 0.44, bp));
        const lungeEnv = smoothstep(0.36, 0.48, bp) * (1 - smoothstep(0.56, 0.72, bp));
        const steerWeight = 1 - smoothstep(0.34, 0.45, bp);
        if (steerWeight > 0.001) {
          steerDragon(d, angDiff(d.yaw, angToP), 5.0 * steerWeight, 2.2 * steerWeight, safeDt);
        }
        const desiredFwd = -1.1 * coilEnv + 3.5 * lungeEnv;
        const velDamp = lerp(6.5, 12.0, lungeEnv);
        d.vel.x = damp(d.vel.x, Math.sin(d.yaw) * desiredFwd, velDamp, safeDt);
        d.vel.z = damp(d.vel.z, Math.cos(d.yaw) * desiredFwd, velDamp, safeDt);
        targetAimPitch = 0.14 * coilEnv - 0.18 * lungeEnv;
        targetSnarlIntensity = smoothstep(0.0, 0.12, bp) * (1 - smoothstep(0.58, 0.96, bp));
        if (bp >= 0.60) targetJawOpen = isCel ? 0.14 : 0;

        if (!d.biteHitDone && bp >= 0.50) {
          d.biteHitDone = true;
          sampleDragonMouthPos(d, _vMouth);
          burst(_vMouth.x, _vMouth.y, _vMouth.z, 24, isCel ? 0xbef8ff : 0xff7824, 9.5, 2.2);
          addShake(0.38);
          playDragonSfx('bite', distP, d.variant);
          if (!P.dead && Math.hypot(P.pos.x - _vMouth.x, P.pos.z - _vMouth.z) < 5.6 && Math.abs((P.pos.y + 1.0) - _vMouth.y) < 4.5) {
            hurtPlayer(d.cfg.biteDmg);
            burst(P.pos.x, P.pos.y + 1.2, P.pos.z, 22, 0xffd77a, 9.0, 2.0);
          }
        }

        const bx = d.pos.x + d.vel.x * safeDt;
        const bz = d.pos.z + d.vel.z * safeDt;
        if (isWalkableGround(bx, bz, 9.0, 0.45)) {
          d.pos.x = bx;
          d.pos.z = bz;
        }
        d.vel.y = 0;
        d.pos.y = damp(d.pos.y, Math.max(groundY(d.pos.x, d.pos.z), WATER_Y), 12.0, safeDt);

        targetWalkBlend = 0;
        targetPitch = d.slopePitch;
        targetRoll = d.slopeRoll;
        targetGlide = 0;
        targetFlapFreq = 2.0;
        targetFlapAmp = 0.34;
        targetTailFreq = 3.4;
        targetNeckFreq = 2.6;
        targetAimYaw = clamp(angDiff(d.yaw, angToP), -0.55, 0.55);

        if (d.stateT >= 1.25) {
          d.biteProgress = 0;
          enterDragonProwl(d, d.prowlEngaged, rand(3.2, 4.8));
          d.prowlMidActionDone = true;
        }
      } else if (d.state === 'claw_swipe') {
        // 1.15s Rearing Diagonal Foreclaw Slash!
        useTerrainSlope = true;
        d.bossEngagedT = Math.max(d.bossEngagedT, 10.0);
        const sp = clamp(d.stateT / 1.15, 0, 1);
        d.swipeProgress = sp;
        const side = d.swipeSide || 1;
        const gy = Math.max(groundY(d.pos.x, d.pos.z), WATER_Y);

        const sl = sampleTerrainSlope(d.pos.x, d.pos.z, d.yaw, bio.wheelbaseZ, bio.trackX);
        d.slopePitch = damp(d.slopePitch, sl.pitch, 6.0, safeDt);
        d.slopeRoll = damp(d.slopeRoll, sl.roll, 6.0, safeDt);

        const rearEnv = smoothstep(0.0, 0.24, sp) * (1 - smoothstep(0.32, 0.44, sp));
        const slashEnv = smoothstep(0.34, 0.48, sp) * (1 - smoothstep(0.54, 0.74, sp));
        const steerWeight = 1 - smoothstep(0.28, 0.40, sp);
        if (steerWeight > 0.001) {
          steerDragon(d, angDiff(d.yaw, angToP), 4.6 * steerWeight, 1.9 * steerWeight, safeDt);
        }
        const desiredFwd = -0.8 * rearEnv + 2.6 * slashEnv;
        const velDamp = lerp(6.5, 11.5, slashEnv);
        d.vel.x = damp(d.vel.x, Math.sin(d.yaw) * desiredFwd, velDamp, safeDt);
        d.vel.z = damp(d.vel.z, Math.cos(d.yaw) * desiredFwd, velDamp, safeDt);
        const sx = d.pos.x + d.vel.x * safeDt;
        const sz = d.pos.z + d.vel.z * safeDt;
        if (isWalkableGround(sx, sz, 9.0, 0.45)) {
          d.pos.x = sx;
          d.pos.z = sz;
        }
        d.vel.y = 0;
        d.pos.y = damp(d.pos.y, Math.max(groundY(d.pos.x, d.pos.z), WATER_Y), 12.0, safeDt);

        if (!d.swipeHitDone && sp >= 0.48) {
          d.swipeHitDone = true;
          const fx = Math.sin(d.yaw), fz = Math.cos(d.yaw);
          const rx = fz, rz = -fx;
          const slashCol = isCel ? 0xbef8ff : 0xff7c24;
          const accentCol = isCel ? 0x62ecff : 0xffd25a;
          for (let k = -1; k <= 1; k++) {
            const arcSide = side * (-k * 1.9);
            const px = d.pos.x + fx * (5.2 - Math.abs(k) * 0.6) + rx * arcSide;
            const pz = d.pos.z + fz * (5.2 - Math.abs(k) * 0.6) + rz * arcSide;
            const py = Math.max(groundY(px, pz), gy) + 1.8 - k * 0.35;
            burst(px, py, pz, 12, k === 0 ? accentCol : slashCol, 10.0, 2.0);
          }
          addShake(0.34);
          playDragonSfx('bite', distP, d.variant);
          if (
            !P.dead && distP < 11.5 &&
            Math.abs(angDiff(d.yaw, angToP)) < 1.15 &&
            Math.abs(P.pos.y - d.pos.y) < 4.5
          ) {
            hurtPlayer(Math.round(d.cfg.biteDmg * 1.15));
            burst(P.pos.x, P.pos.y + 1.2, P.pos.z, 22, slashCol, 9.5, 2.1);
          }
        }

        targetWalkBlend = 0;
        targetPitch = d.slopePitch;
        targetRoll = d.slopeRoll;
        targetGlide = 0;
        targetFlapFreq = 2.2 + slashEnv * 1.4;
        targetFlapAmp = 0.36 + rearEnv * 0.28 + slashEnv * 0.22;
        targetTailFreq = 3.2;
        targetNeckFreq = 2.5;
        targetJawOpen = clamp(0.16 * pant + 0.42 * rearEnv + 0.26 * slashEnv, 0, 0.85);
        targetSnarlIntensity = smoothstep(0.0, 0.16, sp) * (1 - smoothstep(0.58, 0.96, sp));
        targetAimYaw = clamp(angDiff(d.yaw, angToP) - side * 0.16 * rearEnv + side * 0.22 * slashEnv, -0.60, 0.60);
        targetAimPitch = 0.16 * rearEnv - 0.12 * slashEnv;

        if (d.stateT >= 1.15) {
          d.swipeProgress = 0;
          enterDragonProwl(d, d.prowlEngaged, rand(3.2, 4.8));
          d.prowlMidActionDone = true;
        }
      } else if (d.state === 'tail_sweep') {
        // 1.35s Braced Rear/Flank Whip Tail Sweep!
        useTerrainSlope = true;
        d.bossEngagedT = Math.max(d.bossEngagedT, 10.0);
        const tp = clamp(d.stateT / 1.35, 0, 1);
        d.sweepProgress = tp;
        const side = d.sweepSide || 1;
        brakeStride(d, bio, safeDt);
        const gy = Math.max(groundY(d.pos.x, d.pos.z), WATER_Y);
        d.pos.y = damp(d.pos.y, gy, 12.0, safeDt);

        const sl = sampleTerrainSlope(d.pos.x, d.pos.z, d.yaw, bio.wheelbaseZ, bio.trackX);
        d.slopePitch = damp(d.slopePitch, sl.pitch, 6.0, safeDt);
        d.slopeRoll = damp(d.slopeRoll, sl.roll, 6.0, safeDt);

        const coilEnv = smoothstep(0.0, 0.28, tp) * (1 - smoothstep(0.32, 0.44, tp));
        const whipEnv = smoothstep(0.35, 0.50, tp) * (1 - smoothstep(0.60, 0.88, tp));

        // Crisp dust & elemental arc trail along sweeping tail
        if (tp >= 0.36 && tp <= 0.62 && burstChance(36)) {
          const arcFrac = clamp((tp - 0.36) / 0.26, 0, 1);
          const sweepAng = d.yaw + Math.PI + side * lerp(1.25, -1.25, arcFrac);
          const tx = d.pos.x + Math.sin(sweepAng) * 7.8;
          const tz = d.pos.z + Math.cos(sweepAng) * 7.8;
          const tgy = Math.max(groundY(tx, tz), gy);
          burst(tx, tgy + 0.55, tz, 6, isCel ? 0xc2f6ff : 0xff9a44, 8.2, 1.5);
        }

        if (tp >= 0.46 && !d.sweepFxDone) {
          d.sweepFxDone = true;
          addShake(0.36);
          playDragonSfx('land', distP, d.variant);
          const tailCol = isCel ? 0xb8f4ff : 0xff7824;
          const dustCol = isCel ? 0xe8f9ff : 0xc4a488;
          for (let k = -1; k <= 1; k++) {
            const sweepAng = d.yaw + Math.PI + k * 0.72;
            const tx = d.pos.x + Math.sin(sweepAng) * 7.5;
            const tz = d.pos.z + Math.cos(sweepAng) * 7.5;
            burst(tx, Math.max(groundY(tx, tz), gy) + 0.45, tz, 10, k === 0 ? tailCol : dustCol, 9.0, 1.6);
          }
        }

        if (!d.sweepHitDone && tp >= 0.46 && tp <= 0.56) {
          const rearDiff = Math.abs(angDiff(d.yaw + Math.PI, angToP));
          const flankDiff = angDiff(d.yaw, angToP) * side;
          if (
            !P.dead && distP < 14.0 &&
            (rearDiff <= 1.40 || flankDiff > 0.90) &&
            Math.abs(P.pos.y - d.pos.y) < 4.5
          ) {
            d.sweepHitDone = true;
            hurtPlayer(Math.round(d.cfg.biteDmg * 1.05));
            burst(P.pos.x, P.pos.y + 1.2, P.pos.z, 22, isCel ? 0xbef8ff : 0xff8c32, 9.5, 2.0);
          }
        }

        targetWalkBlend = 0;
        targetPitch = d.slopePitch;
        targetRoll = d.slopeRoll;
        targetGlide = 0;
        targetFlapFreq = 2.0 + whipEnv * 1.2;
        targetFlapAmp = 0.30 + whipEnv * 0.24;
        targetTailFreq = 3.8;
        targetNeckFreq = 2.4;
        targetJawOpen = clamp(0.18 * pant + 0.28 * whipEnv, 0, 0.75);
        targetSnarlIntensity = smoothstep(0.0, 0.16, tp) * (1 - smoothstep(0.62, 0.96, tp));
        targetAimYaw = clamp(side * (0.35 * coilEnv - 0.32 * whipEnv), -0.55, 0.55);
        targetAimPitch = -0.06 * coilEnv;

        if (d.stateT >= 1.35) {
          d.sweepProgress = 0;
          enterDragonProwl(d, d.prowlEngaged, rand(3.2, 4.8));
          d.prowlMidActionDone = true;
        }
      } else if (d.state === 'takeoff') {
        // Keep ground contact through the crouch before pushing off.
        if (d.stateT < 0.35) brakeStride(d, bio, safeDt);
        const gy = Math.max(groundY(d.pos.x, d.pos.z), WATER_Y);
        targetWalkBlend = 0;
        targetGlide = 0;

        if (d.stateT < 0.35) {
          // Deep crouch & wing spread building pressure
          const crouchP = smoothstep(0, 0.35, d.stateT);
          d.pos.y = damp(d.pos.y, gy, 10.0, safeDt);
          targetPitch = lerp(d.slopePitch, -0.04, crouchP);
          targetRoll = lerp(d.slopeRoll, 0, crouchP);
          targetFlapFreq = 3.2;
          targetFlapAmp = 0.78;
          targetJawOpen = 0.24 + crouchP * 0.26;
          targetSnarlIntensity = 0.42;
        } else {
          // 3 thunderous power wingbeats launching smoothly upward (vy -> +15 m/s) & forward!
          const launchP = clamp((d.stateT - 0.35) / 1.15, 0, 1);
          if (d.takeoffBurstStage === 0) {
            d.takeoffBurstStage = 1;
            addShake(d.prowlEngaged ? 0.45 : clamp((1 - distP / 90) * 0.45, 0.12, 0.45));
            burst(d.pos.x, gy + 0.30, d.pos.z, 38, isCel ? 0xb8f4ff : 0xff7824, 12.5, 2.2);
            spawnRadialDustRing(d.pos.x, gy, d.pos.z, 5.5, 8, isCel ? 0xb8f4ff : 0xff7824, isCel ? 0xe8f9ff : 0xc4a488);
            playDragonSfx('takeoff', distP, d.variant);
          } else if (d.takeoffBurstStage === 1 && d.stateT >= 0.74) {
            d.takeoffBurstStage = 2;
            spawnRadialDustRing(d.pos.x, gy, d.pos.z, 6.4, 6, isCel ? 0xb8f4ff : 0xff8a32, isCel ? 0xe8f9ff : 0xc4a488);
          } else if (d.takeoffBurstStage === 2 && d.stateT >= 1.12) {
            d.takeoffBurstStage = 3;
            spawnRadialDustRing(d.pos.x, gy, d.pos.z, 7.2, 6, isCel ? 0xb8f4ff : 0xff8a32, isCel ? 0xe8f9ff : 0xc4a488);
          }

          const desiredVy = lerp(2.8, 15.0, smoothstep(0.0, 0.72, launchP)) * (1 - smoothstep(0.84, 1.0, launchP) * 0.32);
          const desiredFwd = lerp(4.2, 12.8, launchP);
          d.vel.x = damp(d.vel.x, Math.sin(d.yaw) * desiredFwd, 4.0, safeDt);
          d.vel.z = damp(d.vel.z, Math.cos(d.yaw) * desiredFwd, 4.0, safeDt);
          d.vel.y = damp(d.vel.y, desiredVy, 5.2, safeDt);
          d.pos.addScaledVector(d.vel, safeDt);
          if (d.pos.y < gy) d.pos.y = gy;

          targetPitch = -0.26 * (1 - launchP * 0.30);
          targetRoll = 0;
          targetFlapFreq = 5.6;
          targetFlapAmp = 1.24;
          targetTailFreq = 4.2;
          targetNeckFreq = 2.6;
          targetJawOpen = 0.44 * (1 - launchP * 0.55);
          targetSnarlIntensity = 0.35 * (1 - launchP);
        }

        if (d.stateT >= 1.50) {
          d.state = d.takeoffNextState || 'soar';
          d.stateT = 0;
          if (d.state === 'soar') {
            d.soarWanderT = 0;
            d.nextScenicLandT = rand(16, 24);
          } else if (d.state === 'windup') {
            addShake(0.28);
            logMsg(d.name + ' is charging dragon breath — Dash (Shift) to dodge!');
          }
        }
      } else if (d.state === 'hover') {
        // Regal aerial combat hover (keeps colossal wings clear of terrain while staying comfortably in slash/skill reach!)
        if (P.dead || distP > 115) {
          d.state = 'soar';
          d.stateT = 0;
          d.roared = false;
          d.prowlEngaged = false;
        } else {
          const desiredDist = d.glbRig ? (d.variant === 'crimson' ? 13.0 : 12.2) : 7.0;
          const strafeAng = angToP + Math.PI + Math.sin(d.stateT * 0.65 + d.orbitT) * 0.52;
          const goalX = P.pos.x + Math.sin(strafeAng) * desiredDist;
          const goalZ = P.pos.z + Math.cos(strafeAng) * desiredDist;
          const gy = Math.max(groundY(d.pos.x, d.pos.z), WATER_Y);
          const baseHoverAlt = d.glbRig ? 8.6 : 3.5;
          const playerAerialY = P.pos.y > gy + 4.0 ? P.pos.y + 1.5 : gy + baseHoverAlt;
          const goalY = Math.max(gy + baseHoverAlt, playerAerialY);

          d.vel.x = damp(d.vel.x, clamp((goalX - d.pos.x) * 1.85, -14, 14), 3.2, safeDt);
          d.vel.y = damp(d.vel.y, clamp((goalY - d.pos.y) * 2.2, -9, 9), 3.6, safeDt);
          d.vel.z = damp(d.vel.z, clamp((goalZ - d.pos.z) * 1.85, -14, 14), 3.2, safeDt);
          d.pos.addScaledVector(d.vel, safeDt);

          const turnDelta = angDiff(d.yaw, angToP);
          steerDragon(d, turnDelta, 4.2, 2.2, safeDt);
          targetPitch = -0.06;
          targetGlide = 0;
          targetFlapFreq = 4.35;
          targetFlapAmp = 1.0;
          targetTailFreq = 3.7;
          targetNeckFreq = 2.2;
          targetJawOpen = isCel ? 0.04 + 0.22 * pant : 0.26 * pant;
          targetSnarlIntensity = 0.25;
          targetAimYaw = clamp(turnDelta, -0.55, 0.55);
          targetAimPitch = clamp(Math.atan2((P.pos.y + 1.0) - d.pos.y, distP), -0.45, 0.25);

          // Downstroke ground wind sparks
          if (Math.sin(d.flapPh) < -0.88 && burstChance(22)) {
            burst(d.pos.x + rand(-4.5, 4.5), groundY(d.pos.x, d.pos.z) + 0.15, d.pos.z + rand(-4.5, 4.5), 4, isCel ? 0xd8f8ff : 0xffd09c, 5.2, 0.8);
          }

          if (d.stateT >= 3.2) {
            d.cycleCount++;
            if (d.cycleCount % 2 === 1) {
              d.state = 'windup';
              d.stateT = 0;
              addShake(0.28);
              logMsg(d.name + ' is charging dragon breath — Dash (Shift) to dodge!');
            } else {
              // Transition into dramatic land_flare -> prowl/roar/bite/takeoff if open ground exists!
              const clearSpot = findClearGroundNear(P.pos.x, P.pos.z, 12, 24);
              if (clearSpot && P.pos.y < clearSpot.y + 6.0) {
                enterDragonLandFlare(d, clearSpot, true);
              } else {
                d.state = 'windup';
                d.stateT = 0;
                addShake(0.28);
              }
            }
          }
        }
      } else if (d.state === 'windup') {
        // Clear 1.2s breath telegraph: rears neck proudly back, jaws open wide, throat blazes!
        d.windupProgress = clamp(d.stateT / 1.2, 0, 1);
        const gy = Math.max(groundY(d.pos.x, d.pos.z), WATER_Y);
        const baseWindAlt = d.glbRig ? 8.8 : 4.0;
        const goalY = Math.max(gy + baseWindAlt, P.pos.y > gy + 4.0 ? P.pos.y + 2.2 : gy + baseWindAlt);
        d.vel.x = damp(d.vel.x, 0, 3.5, safeDt);
        d.vel.z = damp(d.vel.z, 0, 3.5, safeDt);
        d.vel.y = damp(d.vel.y, (goalY - d.pos.y) * 2.6, 4.0, safeDt);
        d.pos.addScaledVector(d.vel, safeDt);

        const turnDelta = angDiff(d.yaw, angToP);
        steerDragon(d, turnDelta, 4.5, 2.65, safeDt);
        targetPitch = -0.18 * d.windupProgress;
        targetGlide = 0;
        targetFlapFreq = 4.95;
        targetFlapAmp = 1.08;
        targetTailFreq = 4.1;
        targetNeckFreq = 3.1;
        targetJawOpen = lerp(0.22, 0.97, smoothstep(0, 0.94, d.windupProgress));
        targetSnarlIntensity = 0.45 + d.windupProgress * 0.50;
        targetAimYaw = clamp(turnDelta, -0.55, 0.55);
        const dipPitch = clamp(Math.atan2((P.pos.y + 0.95) - (d.pos.y + 1.5), Math.max(4.5, distP)), -0.58, 0.22);
        const dipW = smoothstep(0.75, 1.0, d.windupProgress);
        targetAimPitch = lerp(0.24 * d.windupProgress, dipPitch, dipW);

        if (burstChance(48)) {
          sampleDragonMouthPos(d, _vA);
          burst(_vA.x, _vA.y, _vA.z, 5, d.cfg.colorHex, 6.2, 2.0);
        }

        if (d.stateT >= 1.2) {
          d.state = 'breath';
          d.stateT = 0;
          d.breathTickT = 0;
          sampleDragonMouthPos(d, _vMouth);
          const bdx = P.pos.x - _vMouth.x;
          const bdz = P.pos.z - _vMouth.z;
          d.breathSweepSide = -(d.breathSweepSide || 1);
          d.breathYaw = Math.atan2(bdx, bdz) + d.breathSweepSide * 0.38;
          d.breathYawRate = 0;
          d.breathPitch = clamp(d.aimPitch, -0.68, 0.22);
          addShake(0.5);
        }
      } else if (d.state === 'breath') {
        // 2.35s colossal volumetric Frost / Volcanic Magma Breath anchored to live open jaws!
        const gy = Math.max(groundY(d.pos.x, d.pos.z), WATER_Y);
        const baseBrAlt = d.glbRig ? 8.8 : 3.9;
        const goalY = Math.max(gy + baseBrAlt, P.pos.y > gy + 4.0 ? P.pos.y + 2.0 : gy + baseBrAlt);
        d.vel.x = damp(d.vel.x, 0, 3.5, safeDt);
        d.vel.z = damp(d.vel.z, 0, 3.5, safeDt);
        d.vel.y = damp(d.vel.y, (goalY - d.pos.y) * 2.4, 3.6, safeDt);
        d.pos.addScaledVector(d.vel, safeDt);

        sampleDragonMouthPos(d, _vMouth);

        const bdx = P.pos.x - _vMouth.x;
        const bdz = P.pos.z - _vMouth.z;
        const bHoriz = Math.hypot(bdx, bdz) || 0.001;
        const bAngToP = Math.atan2(bdx, bdz);

        // Smooth velocity-damped angular sweep across Kaito (alternating sweep side!)
        const sweepSide = d.breathSweepSide || 1;
        const sweepBias = sweepSide * lerp(0.38, -0.26, smoothstep(0.05, 1.95, d.stateT));
        const sweepGoalYaw = bAngToP + sweepBias;
        const desiredYawRate = clamp(angDiff(d.breathYaw, sweepGoalYaw) * 2.4, -0.92, 0.92);
        d.breathYawRate = damp(d.breathYawRate || 0, desiredYawRate, 5.5, safeDt);
        d.breathYaw += d.breathYawRate * safeDt;
        steerDragon(d, angDiff(d.yaw, d.breathYaw), 2.8, 1.4, safeDt);
        const tgtBreathPitch = clamp(Math.atan2((P.pos.y + 0.95) - _vMouth.y, Math.max(4.5, bHoriz)), -0.68, 0.22);
        d.breathPitch = damp(d.breathPitch, tgtBreathPitch, 3.6, safeDt);

        const cp = Math.cos(d.breathPitch);
        _vDir.set(Math.sin(d.breathYaw) * cp, Math.sin(d.breathPitch), Math.cos(d.breathYaw) * cp).normalize();
        hasBreathDir = true;

        targetPitch = -0.05;
        targetGlide = 0;
        targetFlapFreq = 4.25;
        targetFlapAmp = 0.94;
        targetTailFreq = 4.3;
        targetNeckFreq = 3.5;
        targetJawOpen = 0.96 + Math.sin(time * 9) * 0.03;
        targetSnarlIntensity = 0.95;
        targetAimYaw = clamp(angDiff(d.yaw, d.breathYaw), -0.65, 0.65);
        targetAimPitch = clamp(d.breathPitch, -0.58, 0.25);

        const activeBreathLen = d.glbRig ? bio.breathLen : (d.rig.breathLen * d.scale);

        // Blazing frost shards / magma embers & ground scorch sparks along live breath ray
        if (burstChance(65)) {
          const sampleDist = rand(2.5, Math.min(activeBreathLen - 2.0, 28.0));
          _vA.copy(_vMouth).addScaledVector(_vDir, sampleDist);
          const sgy = groundY(_vA.x, _vA.z);
          if (_vA.y < sgy + 0.45) _vA.y = sgy + 0.45;
          burst(_vA.x, _vA.y, _vA.z, 6, d.cfg.breathOuter, 8.5, 2.0);
        }

        // Cone hit test against Kaito (respects P.inv so Shift dodge grants crisp i-frames!)
        d.breathTickT -= safeDt;
        if (!P.dead && d.breathTickT <= 0) {
          _vToP.set(P.pos.x - _vMouth.x, (P.pos.y + 1.0) - _vMouth.y, P.pos.z - _vMouth.z);
          const along = _vToP.dot(_vDir);
          if (along > 0.5 && along < activeBreathLen) {
            _vB.copy(_vMouth).addScaledVector(_vDir, along);
            const perp = _vB.distanceTo(_vA.set(P.pos.x, P.pos.y + 1.0, P.pos.z));
            const coneRad = 1.05 + (along / Math.max(1, activeBreathLen)) * (d.glbRig ? 3.8 : 2.6);
            if (perp < coneRad) {
              d.breathTickT = 0.45;
              hurtPlayer(d.cfg.breathDmg);
            }
          }
        }

        if (d.stateT >= 2.35) {
          hideDragonBreathFX(d);
          const clearSpot = findClearGroundNear(d.pos.x, d.pos.z, 0, 18);
          if (clearSpot) {
            enterDragonLandFlare(d, clearSpot, true);
          } else {
            d.state = 'hover';
            d.stateT = 0;
          }
        }
      } else if (d.state === 'land') {
        // Legacy-compatible grounded state that smoothly routes into living prowl / roar / bite / takeoff cycle!
        useTerrainSlope = true;
        const gy = Math.max(groundY(d.pos.x, d.pos.z), WATER_Y);
        const prevY = d.pos.y;
        d.vel.x = damp(d.vel.x, 0, 4.2, safeDt);
        d.vel.z = damp(d.vel.z, 0, 4.2, safeDt);
        d.vel.y = damp(d.vel.y, (gy - d.pos.y) * 3.2, 4.4, safeDt);
        d.pos.x += d.vel.x * safeDt;
        d.pos.z += d.vel.z * safeDt;
        d.pos.y = damp(d.pos.y, gy, 4.4, safeDt);
        if (prevY > gy + 0.8 && d.pos.y <= gy + 0.8) {
          addShake(0.48);
          burst(d.pos.x, gy + 0.3, d.pos.z, 38, isCel ? 0xbef6ff : 0xffbd80, 12, 1.8);
          playDragonSfx('land', distP, d.variant);
        }

        const turnDelta = angDiff(d.yaw, angToP);
        steerDragon(d, turnDelta, 4.0, 1.6, safeDt);
        const sl = sampleTerrainSlope(d.pos.x, d.pos.z, d.yaw, bio.wheelbaseZ, bio.trackX);
        d.slopePitch = damp(d.slopePitch, sl.pitch, 6.0, safeDt);
        d.slopeRoll = damp(d.slopeRoll, sl.roll, 6.0, safeDt);

        targetPitch = d.slopePitch;
        targetRoll = d.slopeRoll;
        targetGlide = 0;
        targetFlapFreq = 1.15;
        targetFlapAmp = 0.22;
        targetTailFreq = 2.0;
        targetNeckFreq = 1.5;
        targetJawOpen = 0.26 * pant;
        targetSnarlIntensity = 0.28;
        targetAimYaw = clamp(turnDelta, -0.5, 0.5);
        targetAimPitch = clamp(Math.atan2((P.pos.y + 1.0) - (d.pos.y + 3.5), Math.max(3, distP)), -0.35, 0.25);

        // Route cleanly into active quadruped prowling once settled on terrain!
        if (d.stateT >= 1.35 && d.pos.y <= gy + 0.45) {
          if (isWalkableGround(d.pos.x, d.pos.z, 9.0, 0.45)) {
            enterDragonProwl(d, d.prowlEngaged || d.bossEngagedT > 0);
          } else {
            enterDragonTakeoff(d, 'hover');
          }
        }
      }

      if (d.state !== 'windup') d.windupProgress = damp(d.windupProgress, 0, 8.0, safeDt);
      if (d.state !== 'bite') d.biteProgress = damp(d.biteProgress, 0, 10.0, safeDt);
      if (d.state !== 'claw_swipe') d.swipeProgress = 0;
      if (d.state !== 'tail_sweep') d.sweepProgress = 0;

      // Compute true damped yawRate, speed & slope / aerodynamic banking roll!
      const rawYawRate = safeDt > 0.0005 ? angDiff(prevYaw, d.yaw) / safeDt : 0;
      if (prevYaw === d.yaw) d.steeringRate = 0;
      d.yawRate = damp(d.yawRate, clamp(rawYawRate, -2.5, 2.5), 5.0, safeDt);
      d.curSpeed = damp(d.curSpeed, d.vel.length(), 6.0, safeDt);

      if (!useTerrainSlope) {
        d.slopePitch = damp(d.slopePitch, 0, 5.0, safeDt);
        d.slopeRoll = damp(d.slopeRoll, 0, 5.0, safeDt);
        if (d.state === 'land_flare' || d.state === 'takeoff') {
          // Keep targetRoll computed by state
        } else if (d.state === 'hover' || d.state === 'windup' || d.state === 'breath') {
          targetRoll = clamp(-d.yawRate * 0.45, -0.30, 0.30);
        } else {
          targetRoll = clamp(-d.yawRate * 0.95, -0.62, 0.62);
        }
      }

      d.pitch = damp(d.pitch, targetPitch, 5.0, safeDt);
      d.roll = damp(d.roll, targetRoll, 5.0, safeDt);

      // Smooth zero-phase-jump frequency & biomechanical state integration
      d.glideWeight = damp(d.glideWeight, targetGlide, d.state === 'soar' ? 2.2 : 3.5, safeDt);
      d.curFlapFreq = damp(d.curFlapFreq, targetFlapFreq, 4.0, safeDt);
      d.curTailFreq = damp(d.curTailFreq, targetTailFreq, 3.8, safeDt);
      d.curNeckFreq = damp(d.curNeckFreq, targetNeckFreq, 3.8, safeDt);
      d.flapAmp = damp(d.flapAmp, targetFlapAmp, 3.6, safeDt);
      d.flapPh += safeDt * d.curFlapFreq;
      d.tailPh += safeDt * d.curTailFreq;
      d.neckPh += safeDt * d.curNeckFreq;

      d.walkBlend = damp(d.walkBlend, targetWalkBlend, 6.0, safeDt);
      d.turnStride = damp(d.turnStride, targetTurnStride, 10, safeDt);
      d.roarIntensity = damp(d.roarIntensity, targetRoarIntensity, 8.5, safeDt);
      d.snarlIntensity = damp(d.snarlIntensity, targetSnarlIntensity, 7.5, safeDt);
      d.jawOpen = d.state === 'bite'
        ? sampleBiteJaw(d.biteProgress, d.biteStartJaw, d.variant)
        : damp(d.jawOpen, targetJawOpen, targetJawRate, safeDt);
      d.aimYaw = damp(d.aimYaw, targetAimYaw, 6.0, safeDt);
      d.aimPitch = damp(d.aimPitch, targetAimPitch, 6.0, safeDt);
      d.breathIntensity = damp(
        d.breathIntensity,
        d.state === 'breath' ? 1.0 : d.state === 'windup' ? d.windupProgress * 0.28 : 0.0,
        d.state === 'breath' ? 10.0 : 6.0,
        safeDt
      );

      // Sync transform FIRST so GLB wingtip trails, foot world positions & mouth world anchors have zero 1-frame lag!
      d.root.position.copy(d.pos);
      d.root.rotation.set(d.pitch, d.yaw, d.roll, 'YXZ');

      if (d.glbRig) {
        if (typeof d.glbRig.setVisible === 'function') d.glbRig.setVisible(d.root.visible);
        if (d.root.visible) {
          d.glbRig.update({
            mode: d.state,
            resetPose: d.resetPose,
            clearance: d.pos.y - Math.max(groundY(d.pos.x, d.pos.z), WATER_Y),
            landProgress: d.state === 'land_flare' ? d.stateT / d.landDur : 0,
            stateT: d.stateT,
            glideWeight: d.glideWeight,
            flapPh: d.flapPh,
            flapAmp: d.flapAmp,
            tailPh: d.tailPh,
            neckPh: d.neckPh,
            breathIntensity: d.breathIntensity,
            windupProgress: d.windupProgress,
            jawOpen: d.jawOpen,
            aimYawOffset: d.aimYaw,
            aimPitchOffset: d.aimPitch,
            turnRate: d.yawRate,
            hitFlash: d.hitT / 0.16,
            dyingProgress: 0,
            speed: d.curSpeed,
            pos: d.pos,
            night: safeNight,
            walkPhase: d.walkPhase,
            walkBlend: d.walkBlend,
            turnStride: d.turnStride,
            roarIntensity: d.roarIntensity,
            biteProgress: d.biteProgress,
            swipeProgress: d.state === 'claw_swipe' ? d.swipeProgress : 0,
            swipeSide: d.swipeSide || 1,
            sweepProgress: d.state === 'tail_sweep' ? d.sweepProgress : 0,
            sweepSide: d.sweepSide || 1,
            snarlIntensity: d.snarlIntensity,
            slopePitch: d.slopePitch,
            slopeRoll: d.slopeRoll
          }, safeDt, time);
          d.resetPose = false;
        }
      } else {
        animateLegacyDragonRig(d, safeDt);
        if (d.root.visible) d.root.updateMatrixWorld(true);
      }

      // Synchronized Footstep Stomps (exact GLB paw touchdowns via consumeFootsteps() or fallback phase-wrap!)
      processDragonFootsteps(d, bio, distP);

      // Sync world-space mouth-anchored breath beam, roar throat glow & ground wind/shockwave ring
      updateDragonWorldFX(d, time, hasBreathDir);
    }
  }

  function formatFootPositions(fp) {
    if (!fp) return null;
    const fmt = (v) => (v && Number.isFinite(v.x))
      ? { x: Number(v.x.toFixed(2)), y: Number(v.y.toFixed(2)), z: Number(v.z.toFixed(2)) }
      : null;
    return {
      frontLeft: fmt(fp.frontLeft),
      frontRight: fmt(fp.frontRight),
      hindLeft: fmt(fp.hindLeft),
      hindRight: fmt(fp.hindRight)
    };
  }

  function getDragonStats() {
    const mgrStats = dragonMgr && typeof dragonMgr.getStats === 'function' ? dragonMgr.getStats() : null;
    return {
      manager: mgrStats,
      dragons: dragons.map((d) => {
        const bio = getDragonBioCfg(d.variant);
        const glbCfg = (DRAGON_GLB_CONFIGS && DRAGON_GLB_CONFIGS[d.variant]) || null;
        const ctrlStats = d.glbRig && typeof d.glbRig.getStats === 'function' ? d.glbRig.getStats() : null;
        let wingTipDeltaY = ctrlStats && ctrlStats.wingTipDeltaY != null ? ctrlStats.wingTipDeltaY : null;
        if (wingTipDeltaY == null && d.glbRig && typeof d.glbRig.getWingTipWorldPositions === 'function') {
          d.glbRig.getWingTipWorldPositions(_vLeftTip, _vRightTip);
          wingTipDeltaY = Number((((_vLeftTip.y + _vRightTip.y) * 0.5) - d.pos.y).toFixed(3));
        }
        let footPositions = null;
        if (d.glbRig && typeof d.glbRig.getFootWorldPositions === 'function') {
          const liveFP = d.glbRig.getFootWorldPositions(_footPosOut);
          footPositions = formatFootPositions(liveFP || _footPosOut);
        } else if (ctrlStats && ctrlStats.footPositions) {
          footPositions = formatFootPositions(ctrlStats.footPositions);
        }
        const mouthOpenDeg = (ctrlStats && Number.isFinite(ctrlStats.mouthOpenDeg))
          ? Number(ctrlStats.mouthOpenDeg.toFixed(1))
          : Number(lerp(bio.closedJawDeg, bio.maxJawDeg, clamp(d.jawOpen, 0, 1)).toFixed(1));

        return {
          id: d.id,
          variant: d.variant,
          name: d.name,
          title: d.title,
          active: d.active,
          visible: !!(d.root && d.root.visible),
          hp: d.hp,
          maxHp: d.maxHp,
          hitRadius: d.hitRadius,
          glbLoaded: !!d.glbRig,
          wingspanM: (ctrlStats && ctrlStats.wingspanM) || (glbCfg && glbCfg.targetWingspan) || 18,
          lengthM: (ctrlStats && ctrlStats.lengthM) || (glbCfg && glbCfg.targetLength) || 16,
          pos: {
            x: Number(d.pos.x.toFixed(2)),
            y: Number(d.pos.y.toFixed(2)),
            z: Number(d.pos.z.toFixed(2))
          },
          state: d.state,
          stateT: Number(d.stateT.toFixed(2)),
          glideWeight: Number(d.glideWeight.toFixed(3)),
          flapPh: Number(d.flapPh.toFixed(3)),
          wingTipDeltaY,
          jawOpen: Number(d.jawOpen.toFixed(3)),
          mouthOpenDeg,
          walkPhase: Number(d.walkPhase.toFixed(3)),
          walkBlend: Number(d.walkBlend.toFixed(3)),
          strideM: Number(bio.strideM.toFixed(3)),
          footstepsCount: d.footstepsCount,
          slopePitch: Number(d.slopePitch.toFixed(3)),
          slopeRoll: Number(d.slopeRoll.toFixed(3)),
          roarIntensity: Number(d.roarIntensity.toFixed(3)),
          biteProgress: Number(d.biteProgress.toFixed(3)),
          snarlIntensity: Number(d.snarlIntensity.toFixed(3)),
          footPositions,
          yaw: Number(d.yaw.toFixed(3)),
          pitch: Number(d.pitch.toFixed(3)),
          roll: Number(d.roll.toFixed(3)),
          speed: Number(d.curSpeed.toFixed(2)),
          rigStats: ctrlStats
        };
      })
    };
  }

  return {
    textures,
    dragonMgr,
    DRAGON_GLB_CONFIGS,
    HD_MONSTER_DEFS,
    DRAGON_VARIANTS,
    buildHDMonsterRig,
    animateHDMonster,
    initDragons,
    updateDragons,
    damageDragonsInSlash,
    getActiveDragonBoss,
    spawnDragonNearPlayer,
    forceDragonState,
    findClearGroundNear,
    sampleTerrainSlope,
    getDragonStats,
    dragons,
    dispose() {
      disposeDragonAudio();
      for (const d of dragons) {
        if (d.glbRig && typeof d.glbRig.dispose === 'function') d.glbRig.dispose();
        if (d.rig && d.rig.fxWorldGroup && d.rig.fxWorldGroup.parent) {
          d.rig.fxWorldGroup.parent.remove(d.rig.fxWorldGroup);
        }
        if (d.rig && d.rig.windRing && d.rig.windRing.parent) {
          d.rig.windRing.parent.remove(d.rig.windRing);
        }
      }
      if (dragonMgr && typeof dragonMgr.dispose === 'function') dragonMgr.dispose();
      textures.dispose();
    }
  };
}
